// Optics of the eye: prescriptions, focus error and the point-spread function.
//
// Everything is wrapped in a factory function so the exact same code can run
// both on the page and inside the Web Worker (the worker is built from this
// function's source text, which also works when index.html is opened from disk).
//
// Coordinates: x to the right, y up, as seen by the person. Angles in degrees.
// A power matrix [xx, xy, yy] is in diopters.

function eyePhysicsFactory() {
  "use strict";

  // ---------------------------------------------------------------- FFT ----
  // Iterative radix-2 FFT, in place, on contiguous (re, im) arrays.
  const plans = {};
  function plan(n) {
    if (plans[n]) return plans[n];
    const rev = new Uint32Array(n), bits = Math.log2(n) | 0;
    for (let i = 0; i < n; i++) {
      let r = 0, x = i;
      for (let b = 0; b < bits; b++) { r = (r << 1) | (x & 1); x >>= 1; }
      rev[i] = r;
    }
    const cos = new Float64Array(n / 2), sin = new Float64Array(n / 2);
    for (let i = 0; i < n / 2; i++) { cos[i] = Math.cos(2 * Math.PI * i / n); sin[i] = Math.sin(2 * Math.PI * i / n); }
    return (plans[n] = { rev, cos, sin });
  }

  function fft1(re, im, off, n, inverse) {
    const { rev, cos, sin } = plan(n);
    for (let i = 0; i < n; i++) {
      const j = rev[i];
      if (j > i) {
        let t = re[off + i]; re[off + i] = re[off + j]; re[off + j] = t;
        t = im[off + i]; im[off + i] = im[off + j]; im[off + j] = t;
      }
    }
    const sign = inverse ? 1 : -1;
    for (let size = 2; size <= n; size <<= 1) {
      const half = size >> 1, step = n / size;
      for (let i = 0; i < n; i += size) {
        for (let j = 0, k = 0; j < half; j++, k += step) {
          const wr = cos[k], wi = sign * sin[k], a = off + i + j, b = a + half;
          const tr = re[b] * wr - im[b] * wi, ti = re[b] * wi + im[b] * wr;
          re[b] = re[a] - tr; im[b] = im[a] - ti; re[a] += tr; im[a] += ti;
        }
      }
    }
  }

  // 2D FFT of a w x h array (row-major). Inverse includes the 1/(w h) factor.
  function fft2(re, im, w, h, inverse) {
    for (let y = 0; y < h; y++) fft1(re, im, y * w, w, inverse);
    const cr = new Float64Array(h), ci = new Float64Array(h);
    for (let x = 0; x < w; x++) {
      for (let y = 0; y < h; y++) { cr[y] = re[y * w + x]; ci[y] = im[y * w + x]; }
      fft1(cr, ci, 0, h, inverse);
      for (let y = 0; y < h; y++) { re[y * w + x] = cr[y]; im[y * w + x] = ci[y]; }
    }
    if (inverse) { const s = 1 / (w * h); for (let i = 0; i < w * h; i++) { re[i] *= s; im[i] *= s; } }
  }

  const pow2 = n => { let p = 1; while (p < n) p <<= 1; return p; };
  const odd = q => { q = Math.max(1, Math.ceil(q - 1e-9)); return q % 2 ? q : q + 1; };

  // -------------------------------------------------------- prescriptions ----
  // Sphere / cylinder / axis -> power matrix. A cylinder has no power along its
  // axis and full power perpendicular to it.
  function powerMatrix(S, C, axisDeg) {
    const a = axisDeg * Math.PI / 180, nx = -Math.sin(a), ny = Math.cos(a);
    return [S + C * nx * nx, C * nx * ny, S + C * ny * ny];
  }
  const add = (a, b) => [a[0] + b[0], a[1] + b[1], a[2] + b[2]];
  const scale = (a, s) => [a[0] * s, a[1] * s, a[2] * s];
  const sphere = s => [s, 0, s];

  // Principal meridians: [{power, angle}], strongest first. "angle" is the
  // direction across the pupil in which that power acts.
  function meridians(m) {
    const t = (m[0] + m[2]) / 2, d = Math.hypot((m[0] - m[2]) / 2, m[1]);
    const hi = t + d, lo = t - d;
    let ang = 0.5 * Math.atan2(2 * m[1], m[0] - m[2]) * 180 / Math.PI; // direction of `hi`
    ang = ((ang % 180) + 180) % 180;
    return [{ power: hi, angle: ang }, { power: lo, angle: (ang + 90) % 180 }];
  }
  function fromMeridians(p1, a1, p2) { // power p1 along a1, p2 perpendicular
    const a = a1 * Math.PI / 180, c = Math.cos(a), s = Math.sin(a);
    return [p2 + (p1 - p2) * c * c, (p1 - p2) * c * s, p2 + (p1 - p2) * s * s];
  }
  // Matrix -> minus-cylinder prescription [S, C, axis]
  function toRx(m) {
    const [a, b] = meridians(m);          // a = strongest
    if (Math.abs(a.power - b.power) < 1e-6) return [a.power, 0, 180];
    let axis = a.angle; if (axis < 0.5) axis = 180;
    return [a.power, b.power - a.power, axis];
  }
  // A lens at distance v in front of the eye acts like p/(1 - v p) at the eye.
  function vertexShift(m, v) {
    if (!v) return m.slice();
    const [a, b] = meridians(m);
    return fromMeridians(a.power / (1 - v * a.power), a.angle, b.power / (1 - v * b.power));
  }

  // Longitudinal chromatic aberration of the eye (Thibos et al. 1992), relative to 555 nm.
  const thibos = l => 1.68524 - 633.46 / (l * 1e9 - 214.102);
  const chromaticDefocus = l => -(thibos(l) - thibos(555e-9));

  const EYE_MODELS = {
    reduced: { n: 1.336, d: 1.336 / 60 }, // 60 D eye, vitreous index 1.336
    hupp: { n: 1.0, d: 0.020 },           // the simpler air-filled 20 mm eye from the original homework
  };
  const RX_VERTEX = 0.012; // prescriptions are written for glasses 12 mm from the eye

  // Extra power of the eye itself (positive = too strong = near-sighted).
  function eyeExcess(p) {
    const { n, d } = EYE_MODELS[p.model] || EYE_MODELS.reduced;
    const axial = n * (1 / d - 1 / (d + p.axial * 1e-3));
    // p.rxVertex: 0 = numbers are the error at the eye, 0.012 = a glasses prescription
    const v = p.rxVertex ?? RX_VERTEX;
    return add(scale(vertexShift(powerMatrix(p.sph, p.cyl, p.axis), v), -1), sphere(axial));
  }

  // Focus error at the retina. Positive = focus in front of the retina.
  // The eye accommodates (up to p.acc) to its best average focus.
  function residual(p) {
    let m = add(eyeExcess(p), sphere(-1 / p.dist));
    if (p.gon) m = add(m, vertexShift(powerMatrix(p.gsph, p.gcyl, p.gaxis), p.vertex * 1e-3));
    const mean = (m[0] + m[2]) / 2;
    const acc = Math.min(Math.max(-mean, 0), p.acc);
    return { delta: add(m, sphere(acc)), acc };
  }

  // Glasses (at vertex v) that cancel the eye's error for far away objects.
  // sphereOnly: best glasses without astigmatism correction (spherical equivalent).
  // forDist: make them for that distance instead of far away (reading glasses):
  // add whatever the eye's own focusing range (p.acc) can't cover.
  function perfectGlasses(p, sphereOnly, forDist) {
    let need = scale(eyeExcess(p), -1);                 // needed at the eye
    if (forDist) need = add(need, sphere(Math.max(0, 1 / forDist - p.acc)));
    if (sphereOnly) need = sphere((need[0] + need[2]) / 2);
    // move from the eye to the glasses plane: inverse of p -> p/(1 - v p) is p -> p/(1 + v p)
    return toRx(vertexShift(need, -p.vertex * 1e-3));
  }

  // ---------------------------------------------------------------- PSF ----
  // One FFT of the generalized pupil function, binned to image pixels.
  //   p      : pupil, squint, sa (spherical aberration, um at 6 mm)
  //   delta  : focus error matrix
  //   pixAng : angle of one image pixel [rad]
  // Angular radius [rad] the PSF can reach: geometric blur plus diffraction rings.
  function psfExtent(p, delta, lam) {
    const D = p.pupil * 1e-3, R = D / 2;
    const sa = p.sa * 1e-6 * 6 * Math.sqrt(5) / Math.pow(3e-3, 4);
    const slit = p.squint ? Math.min(p.slit, p.pupil) * 1e-3 : 0;
    const [m1, m2] = meridians(delta);
    const lmax = Math.max(Math.abs(m1.power), Math.abs(m2.power));
    const geom = lmax * R + 4 * Math.abs(sa) * R * R * R;          // geometric blur radius
    return 1.25 * geom + 8 * lam / (slit ? Math.min(D, slit) : D);
  }

  function psf(p, delta, lam, pixAng, maxFFT) {
    const D = p.pupil * 1e-3, R = D / 2;
    const sa = p.sa * 1e-6 * 6 * Math.sqrt(5) / Math.pow(3e-3, 4);
    const slit = p.squint ? Math.min(p.slit, p.pupil) * 1e-3 : 0;
    const half = psfExtent(p, delta, lam);

    // Blur smaller than half a pixel: all light stays in its own pixel.
    if (half < 0.5 * pixAng) return { ker: new Float64Array([1]), K: 0, q: 1, N: 0, m: 1 };

    // q x q sub-samples per pixel (pupil window >= 2D ideally, >= 1.1D at least).
    // The FFT needs about 2.2 D * half / lambda points whatever we do, so:
    //  * shrink q towards its minimum to fit the budget,
    //  * if q is already 1, use an m-times coarser grid and upsample afterwards,
    //  * otherwise accept a bigger FFT (up to 4096).
    let m = 1, K, npix, q, N, ang, qMin;
    for (;; m += 2) {
      ang = pixAng * m;
      K = Math.ceil(half / ang) + 1; npix = 2 * K + 1;
      const qIdeal = odd(2 * D * ang / lam);
      qMin = odd(1.1 * D * ang / lam);
      q = qIdeal;
      while (q > qMin && pow2(q * npix) > maxFFT) q -= 2;
      N = pow2(q * npix);
      if (N <= maxFFT || qMin > 1 || m > 40) break;
    }
    if (N > 4096) { K = Math.floor((4096 / q - 1) / 2); npix = 2 * K + 1; N = 4096; } // extreme blur: crop
    const dx = lam / (ang / q) / N, k = 2 * Math.PI / lam;
    const re = new Float64Array(N * N), im = new Float64Array(N * N);
    const st = Math.sin(p.slitang * Math.PI / 180), ct = Math.cos(p.slitang * Math.PI / 180);
    const lim = Math.ceil(R / dx) + 2;
    const clamp01 = v => v < 0 ? 0 : v > 1 ? 1 : v;
    for (let a = -lim; a <= lim; a++) {              // rows, downwards
      const y = -a * dx, row = (((a % N) + N) % N) * N;
      for (let b = -lim; b <= lim; b++) {            // columns, to the right
        const x = b * dx;
        let A = clamp01((R - Math.hypot(x, y)) / dx + 0.5);   // anti-aliased pupil edge
        if (slit && A > 0) A *= clamp01((slit / 2 - Math.abs(-st * x + ct * y)) / dx + 0.5);
        if (A <= 0) continue;
        const r2 = x * x + y * y;
        const W = 0.5 * (delta[0] * x * x + 2 * delta[1] * x * y + delta[2] * y * y) + sa * r2 * r2;
        const i = row + (((b % N) + N) % N);
        re[i] = A * Math.cos(-k * W); im[i] = A * Math.sin(-k * W);
      }
    }
    fft2(re, im, N, N, false);

    const ker = new Float64Array(npix * npix), hq = (q - 1) / 2;
    let sum = 0;
    for (let u = -K; u <= K; u++) for (let v = -K; v <= K; v++) {
      let s = 0;
      for (let t = -hq; t <= hq; t++) {
        const rr = ((((u * q + t) % N) + N) % N) * N;
        for (let w = -hq; w <= hq; w++) { const i = rr + ((((v * q + w) % N) + N) % N); s += re[i] * re[i] + im[i] * im[i]; }
      }
      ker[(u + K) * npix + (v + K)] = s; sum += s;
    }
    for (let i = 0; i < ker.length; i++) ker[i] /= sum;
    if (m === 1) return { ker, K, q, N, m };

    // coarse grid -> bilinear upsampling to image pixels
    const K2 = K * m + (m - 1) / 2, n2 = 2 * K2 + 1, out = new Float64Array(n2 * n2);
    const g = (i, j) => (i < 0 || j < 0 || i >= npix || j >= npix) ? 0 : ker[i * npix + j];
    let s2 = 0;
    for (let u = 0; u < n2; u++) {
      const fu = (u - K2) / m + K, u0 = Math.floor(fu), tu = fu - u0;
      for (let v = 0; v < n2; v++) {
        const fv = (v - K2) / m + K, v0 = Math.floor(fv), tv = fv - v0;
        const val = (1 - tu) * ((1 - tv) * g(u0, v0) + tv * g(u0, v0 + 1)) + tu * ((1 - tv) * g(u0 + 1, v0) + tv * g(u0 + 1, v0 + 1));
        out[u * n2 + v] = val; s2 += val;
      }
    }
    for (let i = 0; i < out.length; i++) out[i] /= s2;
    return { ker: out, K: K2, q, N, m };
  }

  // Diameter (in pixels) of the circle holding `frac` of the light.
  function encircled(ker, K, frac) {
    const n = 2 * K + 1, rs = [];
    for (let u = 0; u < n; u++) for (let v = 0; v < n; v++) rs.push([Math.hypot(u - K, v - K), ker[u * n + v]]);
    rs.sort((a, b) => a[0] - b[0]);
    let c = 0;
    for (const [r, w] of rs) { c += w; if (c >= frac) return 2 * r + 1; }
    return n;
  }

  return { fft2, pow2, powerMatrix, meridians, toRx, vertexShift, eyeExcess, residual, perfectGlasses,
           chromaticDefocus, psf, psfExtent, encircled, EYE_MODELS };
}
