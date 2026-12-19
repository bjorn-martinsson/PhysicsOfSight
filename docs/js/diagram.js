// The three explanation pictures:
//   drawEye   - side view of the eye with the light beam(s), not to scale
//   drawPupil - front view of the pupil (size, squint, astigmatism directions)
//   drawPSF   - the blur of one point, with a scale bar in real units

const Diagram = (() => {
  "use strict";
  const COLORS = { a: "#f08a4b", b: "#5aa9e6", one: "#cfcac1" };
  const ARCMIN = Math.PI / 180 / 60;

  function setup(canvas, W, H) {
    const dpr = window.devicePixelRatio || 1;
    if (canvas.width !== Math.round(W * dpr)) { canvas.width = Math.round(W * dpr); canvas.height = Math.round(H * dpr); }
    const g = canvas.getContext("2d");
    g.setTransform(dpr, 0, 0, dpr, 0, 0);
    g.clearRect(0, 0, W, H);
    return g;
  }
  const rgba = (hex, a) => { const n = parseInt(hex.slice(1), 16); return `rgba(${n >> 16},${(n >> 8) & 255},${n & 255},${a})`; };

  // ------------------------------------------------------------ side view --
  // A schematic side view (not to scale) with the real distances written on it.
  // info: {dist, targetSize, targetLabel, beams:[{power, apertureMm, color, label}],
  //        glasses: null | mean power, contact, vertexMm, eyeLenMm, axialMm, axialD, accUsed, pupil}
  // beam.power = focus error in diopters (positive: light meets in front of the retina)
  const INK = "#d9d5cd", DIM = "#9a968e", FAINT = "#5c5f68";

  function arrowHead(g, x, y, dir, vertical) {
    g.beginPath();
    if (vertical) { g.moveTo(x, y); g.lineTo(x - 3.5, y - 7 * dir); g.lineTo(x + 3.5, y - 7 * dir); }
    else { g.moveTo(x, y); g.lineTo(x - 7 * dir, y - 3.5); g.lineTo(x - 7 * dir, y + 3.5); }
    g.closePath(); g.fill();
  }
  // horizontal dimension line with arrows and a centred label above it
  function hDim(g, x1, x2, y, label, breakAt) {
    g.strokeStyle = DIM; g.fillStyle = DIM; g.lineWidth = 1;
    g.beginPath(); g.moveTo(x1, y - 6); g.lineTo(x1, y + 6); g.moveTo(x2, y - 6); g.lineTo(x2, y + 6); g.stroke();
    g.beginPath(); g.moveTo(x1 + 1, y); g.lineTo(x2 - 1, y); g.stroke();
    arrowHead(g, x1 + 1, y, -1); arrowHead(g, x2 - 1, y, 1);
    if (breakAt) { // "distance not to scale" break
      g.fillStyle = "#16171a"; g.fillRect(breakAt - 5, y - 4, 10, 8);
      g.strokeStyle = DIM; g.beginPath();
      g.moveTo(breakAt - 6, y + 6); g.lineTo(breakAt - 2, y - 6); g.moveTo(breakAt + 2, y + 6); g.lineTo(breakAt + 6, y - 6); g.stroke();
    }
    g.fillStyle = INK; g.font = "600 13px system-ui, sans-serif"; g.textAlign = "center";
    const tx = breakAt ? (breakAt + x2) / 2 : (x1 + x2) / 2;
    g.fillText(label, tx, y - 6);
  }

  function drawEye(canvas, info) {
    const W = 450, H = 300, g = setup(canvas, W, H), cy = 140;
    g.fillStyle = "#16171a"; g.fillRect(0, 0, W, H);
    const K = 9;                                   // px per diopter (focus shift exaggerated)
    const xT = 40, xP = xT + 8;                    // target, and the point on it we follow
    const xBreak = 100;                            // the long distance is cut here
    const xC = 222, xE = 228, xL = xE + 26;        // cornea apex, eyeball front, lens
    const shift = Math.max(-30, Math.min(36, K * info.axialD));
    const hl = 88 + shift / 2, xR0 = xE + 2 * 88 - 6, xR = xR0 + shift, ry = 88;
    const a0 = Math.min(50, info.pupil * 6.5);      // pupil half-height in px (wide, for clarity)
    const xG = 186;

    // --- target with its size
    g.fillStyle = "#f4f1ea"; g.fillRect(xT, cy - 58, 8, 116);
    g.fillStyle = "#222"; for (let i = 0; i < 7; i++) g.fillRect(xT + 2, cy - 50 + i * 15, 4, 6 - i * 0.6);
    g.strokeStyle = DIM; g.fillStyle = DIM; g.lineWidth = 1;
    g.beginPath(); g.moveTo(22, cy - 58); g.lineTo(22, cy + 58); g.stroke();
    g.beginPath(); g.moveTo(16, cy - 58); g.lineTo(28, cy - 58); g.moveTo(16, cy + 58); g.lineTo(28, cy + 58); g.stroke();
    arrowHead(g, 22, cy - 57, -1, true); arrowHead(g, 22, cy + 57, 1, true);
    g.save(); g.translate(10, cy); g.rotate(-Math.PI / 2); g.fillStyle = INK; g.font = "600 13px system-ui, sans-serif"; g.textAlign = "center";
    g.fillText(info.targetLabel, 0, 0); g.restore();
    g.fillStyle = "#ffd36b"; g.beginPath(); g.arc(xP, cy, 3.2, 0, 2 * Math.PI); g.fill();
    g.fillStyle = DIM; g.font = "11px system-ui, sans-serif"; g.textAlign = "left";
    g.fillText("one point", xP + 6, cy - 6);

    // --- eyeball
    g.fillStyle = "#1e2836"; g.strokeStyle = "#4d6585"; g.lineWidth = 1.5;
    g.beginPath(); g.ellipse(xE + hl, cy, hl, ry, 0, 0, 2 * Math.PI); g.fill(); g.stroke();
    g.strokeStyle = "#e0564a"; g.lineWidth = 3.5;
    g.beginPath(); g.ellipse(xE + hl, cy, hl - 3, ry - 3, 0, -1.1, 1.1); g.stroke();
    g.fillStyle = "#29364a"; g.strokeStyle = "#4d6585"; g.lineWidth = 1.5;
    g.beginPath(); g.ellipse(xE + 4, cy, 12, 50, 0, Math.PI / 2, 3 * Math.PI / 2); g.fill(); g.stroke(); // cornea
    if (Math.abs(shift) > 3) {
      g.strokeStyle = "rgba(224,86,74,.55)"; g.lineWidth = 1; g.setLineDash([4, 4]);
      g.beginPath(); g.moveTo(xR0, cy - 62); g.lineTo(xR0, cy + 62); g.stroke(); g.setLineDash([]);
      g.fillStyle = "#c9786f"; g.font = "11px system-ui, sans-serif"; g.textAlign = "center";
      g.fillText("normal", xR0, cy + 76);
    }

    // --- light from the point to the pupil (through glasses if worn)
    const gp = info.contact ? null : info.glasses;
    const hS = a0 * (xG - xP) / (xL - xP);                               // straight line at the glasses
    const hG = gp == null ? hS : Math.max(0.35 * a0, Math.min(a0, hS * (1 + 0.035 * gp)));
    g.fillStyle = "rgba(255, 220, 140, .13)"; g.strokeStyle = "rgba(255, 220, 140, .55)"; g.lineWidth = 1;
    g.beginPath(); g.moveTo(xP, cy);
    if (gp != null) { g.lineTo(xG, cy - hG); g.lineTo(xL, cy - a0); g.lineTo(xL, cy + a0); g.lineTo(xG, cy + hG); }
    else { g.lineTo(xL, cy - a0); g.lineTo(xL, cy + a0); }
    g.closePath(); g.fill(); g.stroke();
    // break marks on the beam (the real distance is much longer)
    g.strokeStyle = "#8b8780"; g.lineWidth = 1.2;
    const hb = a0 * (xBreak - xP) / (xL - xP) + 8;
    g.beginPath(); g.moveTo(xBreak - 7, cy + hb); g.lineTo(xBreak - 1, cy - hb); g.moveTo(xBreak + 1, cy + hb); g.lineTo(xBreak + 7, cy - hb); g.stroke();

    // --- glasses / contact lens
    g.font = "12px system-ui, sans-serif"; g.textAlign = "center";
    if (gp != null) {
      const t = Math.max(-1, Math.min(1, gp / 6)), edge = 3 + Math.max(0, -t) * 8, mid = 3 + Math.max(0, t) * 8;
      g.fillStyle = "rgba(120,190,240,.30)"; g.strokeStyle = "#78b4e6"; g.lineWidth = 1.4;
      g.beginPath();
      g.moveTo(xG - edge, cy - 64); g.lineTo(xG + edge, cy - 64);
      g.quadraticCurveTo(xG + 2 * mid - edge, cy, xG + edge, cy + 64);
      g.lineTo(xG - edge, cy + 64);
      g.quadraticCurveTo(xG - 2 * mid + edge, cy, xG - edge, cy - 64);
      g.closePath(); g.fill(); g.stroke();
      g.fillStyle = "#8cc3ee"; g.fillText("glasses", xG, cy - 70);
    }
    if (info.glasses != null && info.contact) {
      g.strokeStyle = "#78b4e6"; g.lineWidth = 3.5;
      g.beginPath(); g.ellipse(xE + 4, cy, 15, 52, 0, Math.PI / 2 + 0.3, 3 * Math.PI / 2 - 0.3); g.stroke();
      g.fillStyle = "#8cc3ee"; g.fillText("contact lens", xE - 34, cy - 70);
    }

    // --- iris (its opening is the pupil) and lens
    g.fillStyle = "#7f93ad";
    g.fillRect(xL - 14, cy - 58, 4, 58 - a0); g.fillRect(xL - 14, cy + a0, 4, 58 - a0);
    g.fillStyle = "rgba(110,170,230,.35)"; g.strokeStyle = "#6f9cc9"; g.lineWidth = 1.4;
    g.beginPath(); g.ellipse(xL, cy, 9 + 1.6 * info.accUsed, 52, 0, 0, 2 * Math.PI); g.fill(); g.stroke();

    // --- light inside the eye, one beam per astigmatism direction
    info.beams.forEach((b, i) => {
      const a = Math.min(a0, b.apertureMm * 6.5);
      const xf = Math.max(xL + 22, Math.min(xR + 80, xR - K * b.power));
      const yR = a * (xR - xf) / (xf - xL);          // half height at the retina (signed)
      g.fillStyle = rgba(b.color, info.beams.length > 1 ? 0.18 : 0.24);
      g.strokeStyle = rgba(b.color, 0.95); g.lineWidth = 1.3;
      g.beginPath();
      if (xf <= xR) {
        g.moveTo(xL, cy - a); g.lineTo(xf, cy); g.lineTo(xR, cy - yR); g.lineTo(xR, cy + yR); g.lineTo(xf, cy); g.lineTo(xL, cy + a);
      } else {
        g.moveTo(xL, cy - a); g.lineTo(xR, cy + yR); g.lineTo(xR, cy - yR); g.lineTo(xL, cy + a);
      }
      g.closePath(); g.fill();
      g.beginPath();
      if (xf <= xR) { g.moveTo(xL, cy - a); g.lineTo(xf, cy); g.lineTo(xR, cy - yR); g.moveTo(xL, cy + a); g.lineTo(xf, cy); g.lineTo(xR, cy + yR); }
      else { g.moveTo(xL, cy - a); g.lineTo(xR, cy + yR); g.moveTo(xL, cy + a); g.lineTo(xR, cy - yR); }
      g.stroke();
      if (xf > xR) { // where it would have met, behind the retina
        g.setLineDash([3, 3]); g.beginPath(); g.moveTo(xR, cy + yR); g.lineTo(xf, cy); g.lineTo(xR, cy - yR); g.stroke(); g.setLineDash([]);
      }
      g.fillStyle = b.color; g.beginPath(); g.arc(xf, cy, 3.2, 0, 2 * Math.PI); g.fill();
      // blur spot on the retina
      g.strokeStyle = b.color; g.lineWidth = 5;
      const h = Math.max(2, Math.abs(yR));
      g.beginPath(); g.moveTo(xR + 5 + i * 7, cy - h); g.lineTo(xR + 5 + i * 7, cy + h); g.stroke();
    });

    // --- labels
    g.font = "12px system-ui, sans-serif"; g.textAlign = "center";
    g.fillStyle = "#9fb3cc"; g.fillText("pupil", xL - 12, cy + 76); g.fillText("lens", xL + 4, cy - 62);
    g.fillStyle = "#ef7b70"; g.fillText("retina", Math.min(W - 22, xR + 14), cy - 84);
    const fx = Math.max(xL + 22, Math.min(xR + 80, xR - K * info.beams[0].power));
    const meetTxt = Math.abs(fx - xR) < 4 ? "light meets on the retina" : "light meets here";
    const tw = g.measureText(meetTxt).width;                      // keep the label inside the picture
    g.fillStyle = INK; g.fillText(meetTxt, Math.min(W - tw / 2 - 6, Math.max(xL + tw / 2 + 6, fx)), cy + 22);

    // --- dimensions
    const eyeTxt = `eye length ${info.eyeLenMm.toFixed(1)} mm` + (info.axialMm ? ` (${info.axialMm > 0 ? "+" : "−"}${Math.abs(info.axialMm).toFixed(1)} mm)` : "");
    hDim(g, xC, xR, 22, eyeTxt);
    hDim(g, xP, xC, H - 22, fmtDist(info.dist), xBreak);
    if (gp != null && info.vertexMm > 0) hDim(g, xG, xC, cy + 92, `${info.vertexMm.toFixed(0)} mm`);

    // --- legend for two directions, and the scale warning
    g.textAlign = "left"; g.font = "12px system-ui, sans-serif";
    if (info.beams.length > 1) info.beams.forEach((b, i) => {   // top left, above the incoming light
      const y = 22 + i * 18;
      g.fillStyle = b.color; g.fillRect(36, y - 5, 16, 4);
      g.fillStyle = INK; g.fillText(b.label, 58, y);
    });
    g.fillStyle = FAINT; g.font = "11px system-ui, sans-serif"; g.textAlign = "right";
    g.fillText("not to scale", W - 8, H - 6);
  }
  const fmtDist = v => v < 1 ? `${Math.round(v * 100)} cm away` : `${v < 10 ? +v.toFixed(2) : +v.toFixed(1)} m away`;

  // ----------------------------------------------------------- front view --
  // info: {pupil, squint, slit, slitang, lines:[{angle, label, color}]}
  function drawPupil(canvas, info) {
    const W = 200, H = 170, g = setup(canvas, W, H), cx = W / 2, cy = H / 2 - 4;
    const s = 13; // px per mm
    g.fillStyle = "#16171a"; g.fillRect(0, 0, W, H);
    g.fillStyle = "#cbc4b9"; g.beginPath(); g.ellipse(cx, cy, 7.4 * s, 6.3 * s, 0, 0, 2 * Math.PI); g.fill(); // white of the eye
    // iris
    const grad = g.createRadialGradient(cx, cy, 0, cx, cy, 5.8 * s);
    grad.addColorStop(0, "#5f7f9c"); grad.addColorStop(0.75, "#4b6a88"); grad.addColorStop(1, "#2f4458");
    g.fillStyle = grad; g.beginPath(); g.arc(cx, cy, 5.8 * s, 0, 2 * Math.PI); g.fill();
    g.strokeStyle = "rgba(255,255,255,.12)";
    for (let i = 0; i < 48; i++) {
      const a = i / 48 * 2 * Math.PI;
      g.beginPath(); g.moveTo(cx + Math.cos(a) * info.pupil / 2 * s, cy + Math.sin(a) * info.pupil / 2 * s);
      g.lineTo(cx + Math.cos(a) * 5.6 * s, cy + Math.sin(a) * 5.6 * s); g.stroke();
    }
    // pupil
    g.fillStyle = "#0d0d0f"; g.beginPath(); g.arc(cx, cy, info.pupil / 2 * s, 0, 2 * Math.PI); g.fill();
    // eyelids
    if (info.squint) {
      g.save(); g.translate(cx, cy); g.rotate(-info.slitang * Math.PI / 180);
      const h = info.slit / 2 * s;
      g.fillStyle = "#e3bc9c";
      g.fillRect(-W, -H, 2 * W, H - h); g.fillRect(-W, h, 2 * W, H);
      g.strokeStyle = "#6b4a36"; g.lineWidth = 2;
      g.beginPath(); g.moveTo(-W, -h); g.lineTo(W, -h); g.moveTo(-W, h); g.lineTo(W, h); g.stroke();
      g.restore();
    }
    // astigmatism directions
    g.font = "bold 10px system-ui, sans-serif"; g.textAlign = "center"; g.textBaseline = "middle";
    for (const l of info.lines) {
      const a = l.angle * Math.PI / 180, dx = Math.cos(a), dy = -Math.sin(a), r = 4.7 * s;
      g.strokeStyle = l.color; g.lineWidth = 2; g.setLineDash([5, 3]);
      g.beginPath(); g.moveTo(cx - dx * r, cy - dy * r); g.lineTo(cx + dx * r, cy + dy * r); g.stroke(); g.setLineDash([]);
      const lx = cx + dx * (r + 2), ly = cy + dy * (r + 2);
      const tw = g.measureText(l.label).width + 6;
      g.fillStyle = "rgba(22,23,26,.9)"; g.fillRect(Math.min(W - tw, Math.max(0, lx - tw / 2)), ly - 7, tw, 14);
      g.fillStyle = l.color; g.fillText(l.label, Math.min(W - tw / 2, Math.max(tw / 2, lx)), ly);
    }
    g.textBaseline = "alphabetic";
    // scale bar
    g.fillStyle = "rgba(22,23,26,.85)"; g.fillRect(0, H - 30, W, 30);   // keep labels readable over eyelids
    g.fillStyle = "#a9a59d"; g.fillRect(8, H - 14, 2 * s, 2);
    g.font = "10px system-ui, sans-serif"; g.textAlign = "left"; g.fillText("2 mm", 8, H - 18);
    g.textAlign = "right";
    g.fillText(info.squint ? `pupil ${info.pupil.toFixed(1)} mm, slit ${Math.min(info.slit, info.pupil).toFixed(1)} mm` : `pupil ${info.pupil.toFixed(1)} mm`, W - 6, H - 8);
  }

  // ------------------------------------------------------------------ PSF --
  const CMAP = [[0, 0, 4], [40, 11, 84], [101, 21, 110], [159, 42, 99], [212, 72, 66], [245, 125, 21], [250, 193, 39], [252, 255, 164]];
  function cmap(t) {
    t = Math.min(1, Math.max(0, t)) * (CMAP.length - 1);
    const i = Math.min(CMAP.length - 2, Math.floor(t)), f = t - i;
    return CMAP[i].map((c, j) => c + (CMAP[i + 1][j] - c) * f);
  }
  function niceLength(m) { // round down to 1, 2, 5 x 10^n
    const p = Math.pow(10, Math.floor(Math.log10(m))), f = m / p;
    return (f >= 5 ? 5 : f >= 2 ? 2 : 1) * p;
  }
  const fmtLen = m => m >= 1 ? `${+m.toFixed(2)} m` : m >= 0.01 ? `${+(m * 100).toFixed(1)} cm` : m >= 0.001 ? `${+(m * 1000).toFixed(1)} mm` : `${+(m * 1e6).toFixed(0)} µm`;

  // r: worker result. opts: {dist, zoom: px per image pixel or null (= fit), log}
  // Work that only depends on the kernel itself (how far out the light reaches,
  // the coloured picture) is done once per kernel and cached.
  const psfCache = new WeakMap();
  function prepared(r, log) {
    let c = psfCache.get(r.ker);
    if (!c) {
      const n = 2 * r.K + 1, ring = new Float64Array(r.K + 1);
      let mx = 0;
      for (let u = 0; u < n; u++) for (let v = 0; v < n; v++) {
        const w = r.ker[u * n + v]; mx = Math.max(mx, w);
        ring[Math.max(Math.abs(u - r.K), Math.abs(v - r.K))] += w;   // light per square ring
      }
      let acc = 0, c995 = r.K;
      for (let d = 0; d <= r.K; d++) { acc += ring[d]; if (acc > 0.995) { c995 = d; break; } }
      c = { n, mx, c995, pics: {} };
      psfCache.set(r.ker, c);
    }
    const key = log ? "log" : "lin";
    if (!c.pics[key]) {
      const img = new ImageData(c.n, c.n);
      for (let i = 0; i < c.n * c.n; i++) {
        const v = r.ker[i] / c.mx, t = log ? 1 + Math.log10(Math.max(v, 1e-4)) / 4 : v, col = cmap(t);
        img.data[4 * i] = col[0]; img.data[4 * i + 1] = col[1]; img.data[4 * i + 2] = col[2]; img.data[4 * i + 3] = 255;
      }
      const tmp = document.createElement("canvas"); tmp.width = tmp.height = c.n; tmp.getContext("2d").putImageData(img, 0, 0);
      c.pics[key] = tmp;
    }
    return { ...c, pic: c.pics[key] };
  }

  function drawPSF(canvas, r, opts) {
    const W = opts.size || 280, H = W, g = setup(canvas, W, H);
    g.fillStyle = "#000"; g.fillRect(0, 0, W, H);
    const c = prepared(r, opts.log), n = c.n;
    // how far out to show: 99.5 % of the light (zoomed), or same zoom as the picture
    const s = opts.zoom || W / (2 * Math.max(c.c995 + 2, 4) + 1);
    g.imageSmoothingEnabled = s < 3;
    g.drawImage(c.pic, W / 2 - n * s / 2, H / 2 - n * s / 2, n * s, n * s);

    // 20/20 letter for comparison (5 arcmin tall)
    const e = 5 * ARCMIN / r.pixAng * s;
    if (e > 5 && e < W * 0.3) {    // outline only, so it never hides the pattern
      const x0 = 10, y0 = H - 34 - e, u = e / 5;
      g.strokeStyle = "rgba(255,255,255,.7)"; g.lineWidth = 1.2;
      g.beginPath();
      g.moveTo(x0, y0); g.lineTo(x0 + 5 * u, y0); g.lineTo(x0 + 5 * u, y0 + u); g.lineTo(x0 + u, y0 + u); g.lineTo(x0 + u, y0 + 2 * u);
      g.lineTo(x0 + 5 * u, y0 + 2 * u); g.lineTo(x0 + 5 * u, y0 + 3 * u); g.lineTo(x0 + u, y0 + 3 * u); g.lineTo(x0 + u, y0 + 4 * u);
      g.lineTo(x0 + 5 * u, y0 + 4 * u); g.lineTo(x0 + 5 * u, y0 + 5 * u); g.lineTo(x0, y0 + 5 * u); g.closePath(); g.stroke();
      g.fillStyle = "rgba(255,255,255,.85)";
      g.font = "10px system-ui, sans-serif"; g.textAlign = "left";
      g.fillText("20/20 letter", x0 + 5 * u + 6, y0 + e / 2 + 3);
    }
    // scale bar in real units on the target
    const perPx = r.pixAng * opts.dist;                 // metres on the target per image pixel
    const len = niceLength(0.4 * W / s * perPx), px = len / perPx * s;
    g.fillStyle = "#fff"; g.fillRect(W - 12 - px, H - 18, px, 3);
    g.font = "11px system-ui, sans-serif"; g.textAlign = "right";
    const am = len / opts.dist / ARCMIN;
    g.fillText(`${fmtLen(len)} on the target  (${am < 10 ? am.toFixed(1) : am.toFixed(0)}′)`, W - 10, H - 24);
  }

  return { drawEye, drawPupil, drawPSF, COLORS, fmtLen };
})();
