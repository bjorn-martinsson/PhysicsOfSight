// Built-in test pictures, all drawn in code. Each returns {canvas, ...} plus
// what is needed to know how big one pixel is in the real world.
//
// Sizes and default viewing distances (see TARGETS in app.js) are typical real
// ones: a book page read at 40 cm, a price tag at 50 cm, a whiteboard from the
// middle of a lecture hall, and so on.

const Targets = (() => {
  "use strict";
  const ARCMIN = Math.PI / 180 / 60;
  const SANS = "Helvetica, Arial, sans-serif";
  const blank = (w, h, color = "#fff") => {
    const c = document.createElement("canvas"); c.width = Math.round(w); c.height = Math.round(h);
    const g = c.getContext("2d"); g.fillStyle = color; g.fillRect(0, 0, c.width, c.height);
    return [c, g];
  };
  const capHeight = (g, font) => { g.font = font.replace("{px}", "100px"); return (g.measureText("H").actualBoundingBoxAscent || 72) / 100; };
  function roundRect(g, x, y, w, h, r) {
    g.beginPath(); g.moveTo(x + r, y); g.arcTo(x + w, y, x + w, y + h, r); g.arcTo(x + w, y + h, x, y + h, r);
    g.arcTo(x, y + h, x, y, r); g.arcTo(x, y, x + w, y, r); g.closePath();
  }
  function wrap(g, text, maxW) {
    const lines = []; let line = "";
    for (const word of text.split(" ")) {
      const t = line ? line + " " + word : word;
      if (g.measureText(t).width > maxW && line) { lines.push(line); line = word; } else line = t;
    }
    if (line) lines.push(line);
    return lines;
  }

  // ---------------------------------------------------------------- spokes --
  function spokes(size) {
    const [c, g] = blank(size, size), n = 36, r = size * 0.475;
    g.fillStyle = "#000";
    for (let i = 0; i < 2 * n; i += 2) {
      g.beginPath(); g.moveTo(size / 2, size / 2);
      g.arc(size / 2, size / 2, r, i * Math.PI / n, (i + 1) * Math.PI / n); g.closePath(); g.fill();
    }
    return { canvas: c };
  }

  // ---------------------------------------------- contrast inversion lines --
  // Groups of parallel dark lines in three directions (like the sketch the
  // project started from). Defocus blur passes stripes slightly finer than
  // the blur with dark and light swapped, so N lines can be seen as N - 1.
  // Line width 45 % of the spacing gave the strongest swap in a scan of
  // widths (and the widest range of blur sizes where it happens).
  function lines(size, n = 4) {
    const [c, g] = blank(size, size);
    const p = size * 0.042, w = 0.45 * p, L = size * 0.66;
    g.strokeStyle = "#000"; g.lineWidth = w; g.lineCap = "round";
    const group = (x0, y0, ang) => {
      const ux = Math.cos(ang), uy = Math.sin(ang), nx = -uy, ny = ux;
      for (let i = 0; i < n; i++) {
        const o = (i - (n - 1) / 2) * p;
        g.beginPath();
        g.moveTo(x0 + nx * o - ux * L / 2, y0 + ny * o - uy * L / 2);
        g.lineTo(x0 + nx * o + ux * L / 2, y0 + ny * o + uy * L / 2);
        g.stroke();
      }
    };
    group(size * 0.6, size * 0.12, 0);                 // horizontal, top right
    group(size * 0.12, size * 0.6, Math.PI / 2);       // vertical, left
    group(size * 0.62, size * 0.62, -Math.PI / 4);     // diagonal, bottom right
    return { canvas: c };
  }

  // ------------------------------------------------------- Snellen chart ----
  // Classic Snellen optotypes: each letter fits a 5 x 5 grid with strokes one
  // unit thick. A "20/20" letter is 5 arcminutes tall.
  const R = (g, x, y, w, h) => g.rect(x, y, w, h);
  const ring = (g, cx, cy, ro, ri, a0, a1) => { g.moveTo(cx + ro * Math.cos(a0), cy + ro * Math.sin(a0)); g.arc(cx, cy, ro, a0, a1); g.arc(cx, cy, ri, a1, a0, true); g.closePath(); };
  const LETTERS = {
    E: g => { R(g, 0, 0, 5, 1); R(g, 0, 4, 5, 1); R(g, 1, 0, 1, 5); R(g, 1, 2, 2.6, 1); R(g, 4.4, 0, 0.6, 1.7); R(g, 4.4, 3.3, 0.6, 1.7); R(g, 3.2, 1.6, 0.6, 1.8); },
    F: g => { R(g, 0, 0, 5, 1); R(g, 1, 0, 1, 5); R(g, 0, 4, 3, 1); R(g, 1, 2, 2.6, 1); R(g, 4.4, 0, 0.6, 1.7); R(g, 3.2, 1.6, 0.6, 1.8); },
    P: g => { R(g, 1, 0, 1, 5); R(g, 0, 4, 3, 1); R(g, 0, 0, 3.25, 1); R(g, 1, 2, 2.25, 1); ring(g, 3.25, 1.5, 1.5, 0.5, -Math.PI / 2, Math.PI / 2); },
    T: g => { R(g, 0, 0, 5, 1); R(g, 0, 0, 0.6, 1.8); R(g, 4.4, 0, 0.6, 1.8); R(g, 2, 0, 1, 5); R(g, 1, 4, 3, 1); },
    O: g => { ring(g, 2.5, 2.5, 2.5, 1.5, 0, 2 * Math.PI); },
    Z: g => { R(g, 0, 0, 5, 1); R(g, 0, 4, 5, 1); g.moveTo(3.6, 1); g.lineTo(5, 1); g.lineTo(1.4, 4); g.lineTo(0, 4); g.closePath(); R(g, 0, 0, 0.6, 1.7); R(g, 4.4, 3.3, 0.6, 1.7); },
    L: g => { R(g, 1, 0, 1, 5); R(g, 0, 0, 3, 1); R(g, 0, 4, 5, 1); R(g, 4.4, 3.2, 0.6, 1.8); },
    D: g => { R(g, 1, 0, 1, 5); R(g, 0, 0, 2.5, 1); R(g, 0, 4, 2.5, 1); ring(g, 2.5, 2.5, 2.5, 1.5, -Math.PI / 2, Math.PI / 2); },
    C: g => { ring(g, 2.5, 2.5, 2.5, 1.5, 0.62, 2 * Math.PI - 0.62); R(g, 4.15, 0.45, 0.85, 1.35); R(g, 4.15, 3.2, 0.85, 1.35); },
  };
  function drawLetter(g, ch, x, y, h) {
    g.save(); g.translate(x, y); g.scale(h / 5, h / 5); g.beginPath(); LETTERS[ch](g); g.fill("nonzero"); g.restore();
  }
  const SNELLEN = [[200, "E"], [100, "FP"], [70, "TOZ"], [50, "LPED"], [40, "PECFD"], [30, "EDFCZP"],
                   [25, "FELOPZD"], [20, "DEFPOTEC"], [15, "LEFODPCT"], [13, "FDPLTCEO"], [10, "PEZOLCFTD"]];
  function chart(maxPx) {
    const rows = maxPx >= 800 ? SNELLEN : SNELLEN.slice(0, 9);   // the tiniest rows need pixels
    const minGap = 0.034 * maxPx;
    const total = apx => rows.reduce((s, [d]) => s + Math.max(1.75 * 5 * d / 20 / apx, minGap), 0) + 0.7 * 5 * 10 / apx;
    let lo = 0.01, hi = 100;
    for (let i = 0; i < 60; i++) { const mid = Math.sqrt(lo * hi); if (total(mid) > maxPx) lo = mid; else hi = mid; }
    const apx = hi;                                     // arcmin per pixel at 6 m
    const hs = rows.map(([d]) => 5 * d / 20 / apx);
    const W = Math.round(Math.max(...rows.map(([, t], i) => (t.length * 1.9 - 0.9) * hs[i])) + 1.2 * hs[0]);
    const [c, g] = blank(W, maxPx);
    g.fillStyle = "#000";
    let y = 0.7 * hs[0];
    const rowInfo = [];
    // like the classic chart: a green bar under 20/30 and a red bar under 20/20.
    // They stay visible as coloured smudges even when the letters can't be read.
    const BARS = { 30: "#21b33b", 20: "#cf3533" };
    rows.forEach(([d, text], i) => {
      const h = hs[i], width = (text.length * 1.9 - 0.9) * h;
      let x = (W - width) / 2;
      g.fillStyle = "#000";
      for (const ch of text) { drawLetter(g, ch, x, y, h); x += 1.9 * h; }
      rowInfo.push({ design: 20 / d, yFrac: (y + h / 2) / maxPx });
      const step = Math.max(1.75 * h, minGap);
      if (BARS[d]) {
        const t = Math.max(3, 0.012 * maxPx), free = step - h;     // bar thickness, space below the row
        const bw = Math.max(width * 1.05, 0.5 * W);
        g.fillStyle = BARS[d]; g.fillRect((W - bw) / 2, y + h + (free - t) / 2, bw, t);
      }
      y += step;
    });
    return { canvas: c, rows: rowInfo, heightAt100: maxPx * apx * ARCMIN * 6 };
  }

  // --------------------------------------------------------- traffic sign ---
  // Green guide sign, white condensed letters. pxPerLetter = capital height in px.
  function sign(text, maxPx) {
    const lines = text.split("\n").map(l => l.trim()).filter(Boolean);
    if (!lines.length) lines.push(" ");
    // capital height in px: as big as possible while the whole sign stays within about maxPx
    const g1 = document.createElement("canvas").getContext("2d"), ch1 = capHeight(g1, `bold {px} ${SANS}`);
    g1.font = `bold ${100 / ch1}px ${SANS}`;
    const w100 = Math.max(...lines.map(l => g1.measureText(l).width)) * 0.8 + 250, h100 = (lines.length - 1) * 155 + 410;
    const cap = Math.max(24, Math.round(100 * Math.min(maxPx / 9 / 100, 1.15 * maxPx / Math.max(w100, h100))));
    const font = `bold {px} ${SANS}`, squeeze = 0.8;     // condensed, like road-sign lettering
    const g0 = document.createElement("canvas").getContext("2d"), ch = capHeight(g0, font);
    g0.font = font.replace("{px}", `${cap / ch}px`);
    const tw = Math.max(...lines.map(l => g0.measureText(l).width)) * squeeze;
    const pad = 0.75 * cap, lh = 1.55 * cap;
    const sw = tw + 2 * pad, sh = (lines.length - 1) * lh + cap + 2 * pad;
    const m = 0.5 * cap, post = 1.6 * cap;
    const [c, g] = blank(sw + 2 * m, sh + 2 * m + post);
    const sky = g.createLinearGradient(0, 0, 0, c.height);
    sky.addColorStop(0, "#9cc6ea"); sky.addColorStop(1, "#d9ecf8");
    g.fillStyle = sky; g.fillRect(0, 0, c.width, c.height);
    g.fillStyle = "#8d9399"; // posts
    g.fillRect(m + sw * 0.22 - 0.12 * cap, m + sh - 2, 0.24 * cap, post + m + 2);
    g.fillRect(m + sw * 0.78 - 0.12 * cap, m + sh - 2, 0.24 * cap, post + m + 2);
    const r = 0.28 * cap, b = 0.09 * cap;
    roundRect(g, m, m, sw, sh, r); g.fillStyle = "#f4f4f4"; g.fill();
    roundRect(g, m + b, m + b, sw - 2 * b, sh - 2 * b, r - b); g.fillStyle = "#006b3f"; g.fill();
    roundRect(g, m + 2.2 * b, m + 2.2 * b, sw - 4.4 * b, sh - 4.4 * b, r - 2 * b); g.strokeStyle = "#f4f4f4"; g.lineWidth = b; g.stroke();
    g.fillStyle = "#f8f8f8"; g.font = font.replace("{px}", `${cap / ch}px`); g.textAlign = "center";
    lines.forEach((l, i) => {
      g.save(); g.translate(c.width / 2, m + pad + cap + i * lh); g.scale(squeeze, 1); g.fillText(l, 0, 0); g.restore();
    });
    return { canvas: c, pxPerLetter: cap };
  }

  // ---------------------------------------------------------------- book -----
  // A paperback page, 21 cm tall, ordinary 10.5 pt text.
  const BOOK_TEXT = [
    "The eye is a camera that never stops adjusting. A clear window in front, the cornea, does most of the bending of light, and a soft lens behind it fine-tunes the focus by changing shape. When everything is right, every point of the world ends up as a point on the retina.",
    "When the eye is a little too long, light from far away comes to a focus too early, somewhere inside the eye, and has spread out again by the time it reaches the back. Each point becomes a small disc of light, and the discs overlap. That overlap is what we call blur.",
    "Close things are different. Their light arrives spreading out, so it focuses later, and a near-sighted eye sees them perfectly. This is why someone without their glasses can read a book held close but cannot recognise a friend across the street.",
    "With age the lens stiffens and can no longer bulge enough to focus on nearby text. The book is moved further and further away, until the arms are simply too short. Reading glasses add the missing power, and the letters snap back into focus.",
    "A small pupil helps in every case. In bright sunlight the pupil narrows, the cone of light becomes thinner, and the blur disc shrinks with it. Squinting does the same trick with the eyelids, which is why people narrow their eyes when they try to read something far away.",
    "Astigmatism is a different kind of error. The front of the eye is curved more steeply in one direction than in the other, a little like the back of a spoon. Lines running one way are sharp while lines running the other way are smeared, and on a chart of spokes some of them look darker than the rest.",
    "None of this happens in the brain. The picture that lands on the retina is already blurred before a single nerve has fired, which means the blur can be worked out from the shape of the eye alone, with nothing more than the physics of waves of light.",
    "Glasses fix the problem by adding the bending power that is missing, or taking away what is too much. Contact lenses do the same job sitting right on the eye, which is why their numbers are a little different, and why the world looks slightly larger through them.",
    "In the dark everything gets worse. The pupil opens wide to catch more light, the cone of light grows, and every small error in the eye is blown up into a large blur. Street lights grow halos, and signs that were easy to read at noon become a smudge.",
  ];
  function book(maxPx) {
    const H = maxPx, W = Math.round(maxPx * 14 / 21), pxPerMm = H / 210;
    const [c, g] = blank(W, H, "#f6f1e6");
    const shade = g.createLinearGradient(0, 0, W * 0.08, 0);
    shade.addColorStop(0, "rgba(0,0,0,.10)"); shade.addColorStop(1, "rgba(0,0,0,0)");
    g.fillStyle = shade; g.fillRect(0, 0, W * 0.08, H);
    const serif = "Georgia, 'Times New Roman', serif";
    const body = 3.7 * pxPerMm;                          // 10.5 pt font size
    const mx = 16 * pxPerMm, top = 20 * pxPerMm;
    g.fillStyle = "#2a2723"; g.textAlign = "center";
    g.font = `${body * 0.8}px ${serif}`; g.fillText("CHAPTER THREE  ·  LIGHT AND FOCUS", W / 2, top - 6 * pxPerMm);
    g.textAlign = "left"; g.font = `${body}px ${serif}`;
    let y = top + 4 * pxPerMm;
    const lh = body * 1.38;
    for (const [i, p] of BOOK_TEXT.entries()) {
      const lines = wrap(g, (i ? "    " : "") + p, W - 2 * mx);
      for (const l of lines) { if (y > H - 22 * pxPerMm) break; g.fillText(l, mx, y); y += lh; }
      y += lh * 0.25;
    }
    g.textAlign = "center"; g.font = `${body * 0.85}px ${serif}`; g.fillText("47", W / 2, H - 11 * pxPerMm);
    return { canvas: c };
  }

  // ---------------------------------------------------------------- face -----
  // An illustrated head and shoulders (not a real person), about 45 cm tall.
  function face(maxPx) {
    const H = maxPx, W = Math.round(maxPx * 0.8), u = H / 100; // u = 4.5 mm
    const [c, g] = blank(W, H);
    const bg = g.createLinearGradient(0, 0, 0, H); bg.addColorStop(0, "#c9d6de"); bg.addColorStop(1, "#e8edf0");
    g.fillStyle = bg; g.fillRect(0, 0, W, H);
    const cx = W / 2;
    // shoulders and shirt
    g.fillStyle = "#3d5a80"; g.beginPath(); g.ellipse(cx, H + 8 * u, 46 * u, 30 * u, 0, Math.PI, 2 * Math.PI); g.fill();
    g.fillStyle = "#f2f2f2"; g.beginPath(); g.moveTo(cx - 8 * u, 79 * u); g.lineTo(cx, 90 * u); g.lineTo(cx + 8 * u, 79 * u); g.closePath(); g.fill();
    // neck
    g.fillStyle = "#d9a585"; g.fillRect(cx - 7 * u, 64 * u, 14 * u, 17 * u);
    g.fillStyle = "rgba(120,70,50,.25)"; g.fillRect(cx - 7 * u, 64 * u, 14 * u, 4 * u);
    // ears
    g.fillStyle = "#d69f80";
    g.beginPath(); g.ellipse(cx - 17.5 * u, 45 * u, 3 * u, 5 * u, 0, 0, 2 * Math.PI); g.fill();
    g.beginPath(); g.ellipse(cx + 17.5 * u, 45 * u, 3 * u, 5 * u, 0, 0, 2 * Math.PI); g.fill();
    // head
    const skin = g.createRadialGradient(cx - 4 * u, 38 * u, 3 * u, cx, 44 * u, 24 * u);
    skin.addColorStop(0, "#f1c6a8"); skin.addColorStop(1, "#d49a78");
    g.fillStyle = skin; g.beginPath(); g.ellipse(cx, 44 * u, 17.5 * u, 23 * u, 0, 0, 2 * Math.PI); g.fill();
    // hair
    g.fillStyle = "#4a2f20"; g.beginPath();
    g.moveTo(cx - 18.5 * u, 44 * u);
    g.bezierCurveTo(cx - 21 * u, 14 * u, cx + 21 * u, 12 * u, cx + 18.5 * u, 44 * u);
    g.bezierCurveTo(cx + 17 * u, 34 * u, cx + 13 * u, 27 * u, cx + 4 * u, 26 * u);
    g.bezierCurveTo(cx - 4 * u, 30 * u, cx - 14 * u, 29 * u, cx - 18.5 * u, 44 * u);
    g.fill();
    // eyebrows
    g.strokeStyle = "#3b2418"; g.lineWidth = 1.6 * u; g.lineCap = "round";
    for (const s of [-1, 1]) { g.beginPath(); g.moveTo(cx + s * 4 * u, 35.5 * u); g.quadraticCurveTo(cx + s * 8 * u, 33 * u, cx + s * 12 * u, 35 * u); g.stroke(); }
    // eyes
    for (const s of [-1, 1]) {
      const ex = cx + s * 8 * u, ey = 41 * u;
      g.fillStyle = "#fbfbf8"; g.beginPath(); g.ellipse(ex, ey, 3.8 * u, 2.1 * u, 0, 0, 2 * Math.PI); g.fill();
      g.fillStyle = "#5b7a4a"; g.beginPath(); g.arc(ex, ey, 1.7 * u, 0, 2 * Math.PI); g.fill();
      g.fillStyle = "#111"; g.beginPath(); g.arc(ex, ey, 0.8 * u, 0, 2 * Math.PI); g.fill();
      g.fillStyle = "#fff"; g.beginPath(); g.arc(ex + 0.5 * u, ey - 0.6 * u, 0.35 * u, 0, 2 * Math.PI); g.fill();
      g.strokeStyle = "#3b2418"; g.lineWidth = 0.7 * u;
      g.beginPath(); g.ellipse(ex, ey, 3.8 * u, 2.1 * u, 0, Math.PI * 1.05, Math.PI * 1.95); g.stroke();
    }
    // nose
    g.strokeStyle = "rgba(140,80,55,.75)"; g.lineWidth = 0.8 * u;
    g.beginPath(); g.moveTo(cx - 1 * u, 41 * u); g.quadraticCurveTo(cx - 2.5 * u, 49 * u, cx - 3 * u, 51 * u); g.quadraticCurveTo(cx, 53 * u, cx + 3 * u, 51 * u); g.stroke();
    // mouth
    g.fillStyle = "#b5524d"; g.beginPath();
    g.moveTo(cx - 6 * u, 57 * u); g.quadraticCurveTo(cx, 61.5 * u, cx + 6 * u, 57 * u); g.quadraticCurveTo(cx, 58.5 * u, cx - 6 * u, 57 * u); g.fill();
    g.strokeStyle = "#7d322e"; g.lineWidth = 0.5 * u; g.beginPath(); g.moveTo(cx - 6 * u, 57 * u); g.quadraticCurveTo(cx, 58.6 * u, cx + 6 * u, 57 * u); g.stroke();
    return { canvas: c };
  }

  // ------------------------------------------------------------ whiteboard ---
  // A lecture-hall whiteboard, 1.2 m tall and 2.4 m wide, with handwriting.
  function whiteboard(maxPx) {
    const W = maxPx, H = Math.round(maxPx / 2), u = H / 120;  // u = 1 cm
    const [c, g] = blank(W, H, "#e9e6df");
    g.fillStyle = "#b9bdc2"; g.fillRect(0, 0, W, H);                       // aluminium frame
    const board = g.createLinearGradient(0, 0, W, H); board.addColorStop(0, "#fbfbfa"); board.addColorStop(1, "#eeefee");
    g.fillStyle = board; g.fillRect(2.5 * u, 2.5 * u, W - 5 * u, H - 9 * u);
    g.fillStyle = "#9aa0a6"; g.fillRect(2 * u, H - 6.5 * u, W - 4 * u, 4 * u);                   // tray
    [["#1f4fb4", 30], ["#c62828", 45], ["#222", 58]].forEach(([col, x]) => { g.fillStyle = col; g.fillRect(x * u, H - 7.5 * u, 11 * u, 1.6 * u); });
    const hand = "'Segoe Print', 'Bradley Hand', 'Comic Sans MS', 'Chalkboard SE', cursive";
    const write = (t, x, y, capCm, col) => {
      g.font = `${capCm * u / 0.72}px ${hand}`; g.fillStyle = col; g.fillText(t, x * u, y * u);
    };
    write("Lecture 7: Fourier optics", 10, 18, 7, "#1f4fb4");
    g.strokeStyle = "#1f4fb4"; g.lineWidth = 0.6 * u; g.beginPath(); g.moveTo(10 * u, 21 * u); g.lineTo(122 * u, 21 * u); g.stroke();
    write("PSF(θ) = | F{ P(x) · exp(−ik W(x)) } |²", 10, 40, 4.5, "#222");
    write("W(x) = ½ Δ x²      (defocus, Δ in dioptres)", 10, 55, 4.5, "#222");
    write("blur ≈ Δ · pupil diameter", 10, 70, 4.5, "#222");
    write("image = object ∗ PSF", 10, 85, 4.5, "#c62828");
    write("Exam: Friday 13:15, room HA2", 10, 103, 3.5, "#1f4fb4");
    // sketch: lens focusing light
    const lx = 175, ly = 55;
    g.strokeStyle = "#222"; g.lineWidth = 0.5 * u;
    g.beginPath(); g.ellipse(lx * u, ly * u, 3 * u, 22 * u, 0, 0, 2 * Math.PI); g.stroke();
    g.strokeStyle = "#c62828";
    for (const y0 of [-16, -8, 0, 8, 16]) {
      g.beginPath(); g.moveTo(140 * u, (ly + y0) * u); g.lineTo(lx * u, (ly + y0) * u); g.lineTo(220 * u, (ly - y0 * 0.45) * u); g.stroke();
    }
    g.strokeStyle = "#222"; g.beginPath(); g.moveTo(205 * u, 30 * u); g.lineTo(205 * u, 80 * u); g.stroke();
    write("retina", 199, 88, 3, "#222");
    write("f", 188, 51, 3.5, "#1f4fb4");
    return { canvas: c };
  }

  // ------------------------------------------------------------ price tag ---
  // A supermarket shelf label, 4.5 cm tall: a big price and a tiny unit price.
  function priceTag(maxPx) {
    const W = maxPx, H = Math.round(maxPx * 0.5), u = H / 45;  // u = 1 mm
    const [c, g] = blank(W, H, "#d7d9db");
    g.fillStyle = "#c4c7ca"; g.fillRect(0, 0, W, H);                                 // shelf edge
    g.fillStyle = "#fffdf4"; g.fillRect(3 * u, 3 * u, W - 6 * u, H - 6 * u);
    g.fillStyle = "#ffd21f"; g.fillRect(3 * u, 3 * u, W - 6 * u, 7 * u);
    const font = (mm, w = "bold") => `${w} ${mm * u / 0.72}px ${SANS}`;
    g.fillStyle = "#222"; g.font = font(3.2); g.fillText("OAT DRINK  Organic, 1 L", 6 * u, 8.6 * u);
    g.font = font(2.0, "normal"); g.fillStyle = "#333";
    g.fillText("Oat base (water, oats 10%), rapeseed oil, sea salt", 6 * u, 15 * u);
    g.fillText("Store in a cool place. Shake before use.", 6 * u, 19 * u);
    g.font = font(15); g.fillStyle = "#111"; g.textAlign = "right"; g.fillText("2,49", W - 12 * u, 37 * u);
    g.font = font(5); g.fillText("€", W - 6 * u, 37 * u);
    g.textAlign = "left"; g.font = font(1.7, "normal"); g.fillStyle = "#333";
    g.fillText("Unit price 2,49 €/L   ·   Art. 401173", 6 * u, 40 * u);
    for (let i = 0, x = 6 * u; i < 34; i++) { // barcode
      const w = (1 + ((i * 7) % 3)) * 0.25 * u; if (i % 2 === 0) { g.fillStyle = "#111"; g.fillRect(x, 23 * u, w, 11 * u); } x += w + 0.3 * u;
    }
    return { canvas: c };
  }

  function picture(img, maxPx) {
    const s = Math.min(1, maxPx / Math.max(img.width, img.height));
    const [c, g] = blank(img.width * s, img.height * s);
    g.drawImage(img, 0, 0, c.width, c.height);
    return { canvas: c };
  }

  return { spokes, lines, chart, sign, book, face, whiteboard, priceTag, picture, ARCMIN };
})();
