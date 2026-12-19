// Background worker: blurs the target with the eye's PSF.
// Runs as  (workerMain)(eyePhysicsFactory())  inside a Web Worker (see app.js).
//
// Speed tricks:
//  * the target's FFT is cached and only recomputed when the picture changes,
//  * two colour channels share one complex FFT (R + iG),
//  * grayscale targets skip the blue channel,
//  * a small preview copy of the target is used while sliders are dragged.

function workerMain(P) {
  "use strict";

  // sRGB <-> linear light (blurring must happen in linear light)
  const toLinear = new Float32Array(256);
  for (let i = 0; i < 256; i++) { const c = i / 255; toLinear[i] = c <= 0.04045 ? c / 12.92 : Math.pow((c + 0.055) / 1.055, 2.4); }
  const LUT = 4096, toSRGB = new Uint8ClampedArray(LUT + 1);
  for (let i = 0; i <= LUT; i++) { const l = i / LUT; toSRGB[i] = Math.round(255 * (l <= 0.0031308 ? l * 12.92 : 1.055 * Math.pow(l, 1 / 2.4) - 0.055)); }
  const encode = v => toSRGB[v <= 0 ? 0 : v >= 1 ? LUT : Math.round(v * LUT)];

  let levels = []; // [full, preview]: {w, h, factor, ch: [R, G, B], gray, spec}
  let coarse = new Map(); // extra downsampled copies for very blurry cases, by factor

  function downsample(ch, w, h, f) {
    const w2 = Math.floor(w / f), h2 = Math.floor(h / f), out = new Float32Array(w2 * h2);
    for (let y = 0; y < h2; y++) for (let x = 0; x < w2; x++) {
      let s = 0;
      for (let dy = 0; dy < f; dy++) for (let dx = 0; dx < f; dx++) s += ch[(y * f + dy) * w + x * f + dx];
      out[y * w2 + x] = s / (f * f);
    }
    return out;
  }

  function setImage(w, h, rgba, previewMax) {
    const ch = [0, 1, 2].map(() => new Float32Array(w * h));
    let gray = true;
    for (let i = 0; i < w * h; i++) {
      ch[0][i] = toLinear[rgba[4 * i]]; ch[1][i] = toLinear[rgba[4 * i + 1]]; ch[2][i] = toLinear[rgba[4 * i + 2]];
      if (gray && (rgba[4 * i] !== rgba[4 * i + 1] || rgba[4 * i + 1] !== rgba[4 * i + 2])) gray = false;
    }
    const f = Math.max(2, Math.ceil(Math.max(w, h) / previewMax));
    coarse = new Map();
    levels = [
      { w, h, factor: 1, ch, gray, spec: null },
      { w: Math.floor(w / f), h: Math.floor(h / f), factor: f, ch: ch.map(c => downsample(c, w, h, f)), gray, spec: null },
    ];
  }

  // FFT of the target, placed in the middle of an Mx x My array with its edges extended.
  function spectrum(L, Mx, My) {
    if (L.spec && L.spec.Mx === Mx && L.spec.My === My) return L.spec;
    const ox = (Mx - L.w) >> 1, oy = (My - L.h) >> 1;
    const fill = (re, im, a, b) => {
      for (let y = 0; y < My; y++) {
        const sy = Math.min(Math.max(y - oy, 0), L.h - 1) * L.w;
        for (let x = 0; x < Mx; x++) {
          const i = sy + Math.min(Math.max(x - ox, 0), L.w - 1);
          re[y * Mx + x] = a[i]; if (b) im[y * Mx + x] = b[i];
        }
      }
    };
    L.spec = null; // free the old one first
    const zr = new Float32Array(Mx * My), zi = new Float32Array(Mx * My);
    fill(zr, zi, L.ch[0], L.ch[1]); P.fft2(zr, zi, Mx, My, false);
    let br = null, bi = null;
    if (!L.gray) { br = new Float32Array(Mx * My); bi = new Float32Array(Mx * My); fill(br, bi, L.ch[2], null); P.fft2(br, bi, Mx, My, false); }
    return (L.spec = { Mx, My, ox, oy, zr, zi, br, bi });
  }

  function kernelSpectrum(k, Mx, My) { // kernel centred on the origin (wrapped)
    const re = new Float32Array(Mx * My), im = new Float32Array(Mx * My), n = 2 * k.K + 1;
    for (let u = -k.K; u <= k.K; u++) {
      const row = ((u + My) % My) * Mx;
      for (let v = -k.K; v <= k.K; v++) re[row + ((v + Mx) % Mx)] = k.ker[(u + k.K) * n + (v + k.K)];
    }
    P.fft2(re, im, Mx, My, false);
    return [re, im];
  }

  // A copy of the full picture averaged over f x f pixels.
  function coarseLevel(f) {
    if (!coarse.has(f)) {
      const F = levels[0];
      coarse.set(f, { w: Math.floor(F.w / f), h: Math.floor(F.h / f), factor: f, ch: F.ch.map(c => downsample(c, F.w, F.h, f)), gray: F.gray, spec: null });
    }
    return coarse.get(f);
  }

  function render(p) {
    const t0 = performance.now();
    let L = levels[p.level];
    if (!L) return null;
    const { delta, acc } = P.residual(p);
    const lams = p.chroma ? [610e-9, 550e-9, 465e-9] : [555e-9];
    const maxFFT = p.level ? 256 : (p.quality > 1200 ? 2048 : 1024);
    const makeKernels = Lv => lams.map(l => {
      const d = p.chroma ? [delta[0] + P.chromaticDefocus(l), delta[1], delta[2] + P.chromaticDefocus(l)] : delta;
      return P.psf(p, d, l, p.pixAng * Lv.factor, maxFFT);
    });
    // Very blurry: details finer than ~1/20 of the blur can't survive it, so
    // work on a smaller copy of the picture (the page scales the result back up).
    // The blur size is estimated first, so the PSF is only computed once.
    const Kest = Math.ceil(Math.max(...lams.map(l => P.psfExtent(p, delta, l))) / (p.pixAng * L.factor));
    if (Kest > 40) {
      const f = L.factor * Math.min(16, Math.floor(Kest / 20));
      if (f > L.factor && Math.floor(levels[0].w / f) >= 16 && Math.floor(levels[0].h / f) >= 16) L = coarseLevel(f);
    }
    const kernels = makeKernels(L);
    const pixAng = p.pixAng * L.factor;
    const tPsf = performance.now() - t0;

    const Kmax = Math.max(...kernels.map(k => k.K));
    const Mx = P.pow2(L.w + 2 * Kmax), My = P.pow2(L.h + 2 * Kmax), n = Mx * My;
    const S = spectrum(L, Mx, My);
    const s1r = new Float32Array(n), s1i = new Float32Array(n);
    let s2r = null, s2i = null;
    const needBlue = !(kernels.length === 1 && L.gray);
    if (needBlue) { s2r = new Float32Array(n); s2i = new Float32Array(n); }

    if (kernels.length === 1) {
      const [kr, ki] = kernelSpectrum(kernels[0], Mx, My);
      for (let i = 0; i < n; i++) {
        s1r[i] = S.zr[i] * kr[i] - S.zi[i] * ki[i]; s1i[i] = S.zr[i] * ki[i] + S.zi[i] * kr[i];
        if (needBlue) { s2r[i] = S.br[i] * kr[i] - S.bi[i] * ki[i]; s2i[i] = S.br[i] * ki[i] + S.bi[i] * kr[i]; }
      }
    } else {
      const [ar, ai] = kernelSpectrum(kernels[0], Mx, My);
      const [gr, gi] = kernelSpectrum(kernels[1], Mx, My);
      const [br, bi] = kernelSpectrum(kernels[2], Mx, My);
      for (let y = 0; y < My; y++) {
        const ym = ((My - y) % My) * Mx;
        for (let x = 0; x < Mx; x++) {
          const i = y * Mx + x, j = ym + ((Mx - x) % Mx);
          // separate R and G from the packed spectrum Z = R + iG (Hermitian symmetry)
          const Rr = (S.zr[i] + S.zr[j]) / 2, Ri = (S.zi[i] - S.zi[j]) / 2;
          const Gr = (S.zi[i] + S.zi[j]) / 2, Gi = -(S.zr[i] - S.zr[j]) / 2;
          const pr = Rr * ar[i] - Ri * ai[i], pi = Rr * ai[i] + Ri * ar[i];
          const qr = Gr * gr[i] - Gi * gi[i], qi = Gr * gi[i] + Gi * gr[i];
          s1r[i] = pr - qi; s1i[i] = pi + qr;                       // R' + i G'
          const Br = S.br ? S.br[i] : Rr, Bi = S.br ? S.bi[i] : Ri; // gray: B = R
          s2r[i] = Br * br[i] - Bi * bi[i]; s2i[i] = Br * bi[i] + Bi * br[i];
        }
      }
    }
    P.fft2(s1r, s1i, Mx, My, true);
    if (needBlue) P.fft2(s2r, s2i, Mx, My, true);

    const out = new Uint8ClampedArray(L.w * L.h * 4);
    for (let y = 0; y < L.h; y++) for (let x = 0; x < L.w; x++) {
      const i = (y + S.oy) * Mx + x + S.ox, o = 4 * (y * L.w + x);
      out[o] = encode(s1r[i]); out[o + 1] = encode(s1i[i]);
      out[o + 2] = needBlue ? encode(s2r[i]) : out[o]; out[o + 3] = 255;
    }
    const main = kernels[kernels.length > 1 ? 1 : 0];
    // A separate, finely sampled PSF just for looking at: the whole blur spans
    // about 300 samples, whatever the size of the picture's pixels.
    // (only computed while the "zoomed in" view is open: up to ~1000 samples across)
    let disp = null, dAng = 0;
    if (p.psfHi) {
      const samples = p.level ? 300 : 1000;
      dAng = 2.2 * P.psfExtent(p, delta, 555e-9) / samples;
      disp = P.psf(p, delta, 555e-9, dAng, p.level ? 512 : 2048);
    }
    return {
      dispKer: disp ? Float32Array.from(disp.ker) : new Float32Array(0), dispK: disp ? disp.K : -1, dispAng: dAng,
      out, w: L.w, h: L.h, level: p.level, pixAng,
      ker: Float32Array.from(main.ker), K: main.K, q: main.q, N: main.N, m: main.m,
      delta, acc, ee50: P.encircled(main.ker, main.K, 0.5), Mx, My,
      tPsf, tAll: performance.now() - t0,
    };
  }

  self.onmessage = e => {
    const d = e.data;
    if (d.type === "image") { setImage(d.w, d.h, d.rgba, d.previewMax); return; }
    if (d.type === "render") {
      const r = render(d.p);
      if (!r) { self.postMessage({ type: "none", id: d.id }); return; }
      self.postMessage({ type: "result", id: d.id, ...r }, [r.out.buffer, r.ker.buffer, r.dispKer.buffer]);
    }
  };
}
