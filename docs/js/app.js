// User interface: settings, controls, layout and render scheduling.
"use strict";

const P = eyePhysicsFactory();
const $ = id => document.getElementById(id);
const $$ = sel => [...document.querySelectorAll(sel)];

// The worker is built from the source of two functions, which works on a web
// server and when index.html is opened straight from disk.
const worker = new Worker(URL.createObjectURL(new Blob(
  [`(${workerMain})((${eyePhysicsFactory})());`], { type: "text/javascript" })));

// ------------------------------------------------------------- settings ----
const DEFAULTS = {
  target: "chart", dist: 6, chartScale: 1, height: 0.6, letter: 0.15, signtext: "Main Street\nCity Centre 2",
  sph: -1.5, rxRef: "eye", astig: false, cyl: -1, axis: 180, long: false, axial: 1,
  pupil: 4, squint: false, slit: 1.6, slitang: 0,
  gon: false, gkind: "glasses", gfor: "near", gsph: -1.5, gastig: false, gcyl: -1, gaxis: 180,
  presby: false, acc: 1.5, vertex: 12, sa: 0.1, chroma: false, model: "reduced", quality: "900",
};
// Focusing range when "presbyopia" is off: a young adult eye (about age 25).
const YOUNG_ACC = 10;
let LINES_N = 4;   // lines per group in the contrast-inversion card
let S = { ...DEFAULTS };

const signed = v => (v > 0 ? "+" : v < 0 ? "−" : "") + Math.abs(v).toFixed(2);
const dioptre = v => signed(v) + " D";
const fmtDist = v => v < 1 ? `${(v * 100).toFixed(0)} cm` : v < 10 ? `${v.toFixed(2)} m` : `${v.toFixed(0)} m`;
const fmtSize = v => v < 0.01 ? `${(v * 1000).toFixed(1)} mm` : v < 1 ? `${(v * 100).toFixed(v < 0.1 ? 1 : 0)} cm` : `${v.toFixed(2)} m`;
// Sliders move in fixed steps; click the number to type any value.
// `values`: list of allowed slider positions (for wide ranges), else min/max/step.
// `edit`: unit and scale used when typing, and the allowed range.
const steps = (...parts) => {
  const out = [];
  for (const [a, b, st] of parts) for (let v = a; v <= b + 1e-9; v += st) out.push(+v.toFixed(6));
  return [...new Set(out)];
};
const SLIDERS = {
  dist:       { values: steps([0.2, 1, 0.05], [1, 3, 0.1], [3, 10, 0.5], [10, 30, 1], [30, 100, 5]), fmt: fmtDist, edit: { unit: "m", scale: 1, lo: 0.05, hi: 10000 } },
  chartScale: { values: steps([0.25, 2, 0.05], [2, 4, 0.25]), fmt: v => `${Math.round(v * 100)} %`, edit: { unit: "%", scale: 100, lo: 1, hi: 10000 } },
  height:     { values: steps([0.01, 0.1, 0.01], [0.1, 1, 0.05], [1, 3, 0.1], [3, 10, 0.5], [10, 30, 1]), fmt: fmtSize, edit: { unit: "m", scale: 1, lo: 0.001, hi: 1000 } },
  letter:     { values: steps([0.001, 0.01, 0.0005], [0.01, 0.1, 0.005], [0.1, 0.5, 0.01], [0.5, 1, 0.05]), fmt: fmtSize, edit: { unit: "cm", scale: 100, lo: 0.01, hi: 1000 } },
  sph:        { min: -10, max: 6, step: 0.25, fmt: dioptre, nudge: true, edit: { unit: "D", lo: -30, hi: 20 } },
  cyl:        { min: -4, max: 0, step: 0.25, fmt: dioptre, nudge: true, edit: { unit: "D", lo: -10, hi: 0 } },
  axis:       { min: 1, max: 180, step: 1, fmt: v => `${v.toFixed(0)}°`, edit: { unit: "°", lo: 0, hi: 180 } },
  axial:      { min: -2, max: 3, step: 0.1, fmt: v => `${signed(v)} mm`, edit: { unit: "mm", lo: -5, hi: 8 } },
  pupil:      { min: 1, max: 8, step: 0.5, fmt: v => `${v.toFixed(1)} mm`, edit: { unit: "mm", lo: 0.3, hi: 9 } },
  slit:       { min: 0.25, max: 8, step: 0.25, fmt: v => `${v.toFixed(2)} mm`, edit: { unit: "mm", lo: 0.1, hi: 9 } },
  slitang:    { min: 0, max: 180, step: 5, fmt: v => `${v.toFixed(0)}°`, edit: { unit: "°", lo: 0, hi: 180 } },
  gsph:       { min: -10, max: 6, step: 0.25, fmt: dioptre, nudge: true, edit: { unit: "D", lo: -30, hi: 20 } },
  gcyl:       { min: -4, max: 0, step: 0.25, fmt: dioptre, nudge: true, edit: { unit: "D", lo: -10, hi: 0 } },
  gaxis:      { min: 1, max: 180, step: 1, fmt: v => `${v.toFixed(0)}°`, edit: { unit: "°", lo: 0, hi: 180 } },
  acc:        { min: 0, max: 6, step: 0.25, fmt: v => `${v.toFixed(2)} D`, nudge: true, edit: { unit: "D", lo: 0, hi: 15 } },
  vertex:     { min: 0, max: 20, step: 1, fmt: v => `${v.toFixed(0)} mm`, edit: { unit: "mm", lo: 0, hi: 40 } },
  sa:         { min: 0, max: 0.5, step: 0.01, fmt: v => `${v.toFixed(2)} µm`, edit: { unit: "µm", lo: 0, hi: 2 } },
};
// Typical real-world size and viewing distance for each built-in picture.
const TARGETS = {
  chart:   { dist: 6 },                   // standard chart distance (20 ft)
  sign:    { dist: 60, letter: 0.15 },    // street sign, 15 cm letters
  book:    { dist: 0.4, height: 0.21 },   // paperback page held in the hands
  price:   { dist: 0.5, height: 0.045 },  // shelf label while shopping
  face:    { dist: 5, height: 0.38 },     // someone across the room (head and shoulders)
  board:   { dist: 8, height: 1.2 },      // middle of a lecture hall
  spokes:  { dist: 5, height: 0.6 },      // as in the original homework
  lines:   { dist: 5, height: 0.4 },      // tuned so the default eye (−1.50, 4 mm pupil) shows 4 lines as 3
  picture: {},
};
const NOUN = { book: "page", price: "label", face: "head", board: "board", spokes: "target", lines: "card", picture: "picture" };

// Each preset describes the eye completely, so the menu can tell which one is
// showing (any other eye is "Custom").
const EYE_KEYS = ["sph", "astig", "cyl", "axis", "long", "axial", "presby", "acc"];
const eye = o => ({ sph: 0, astig: false, long: false, presby: false, ...o });
const PRESETS = [
  ["Near-sighted (−1.50)", eye({ sph: -1.5 })],        // the default eye, so it comes first
  ["Perfect eye", eye({})],
  ["Slightly near-sighted (−0.75)", eye({ sph: -0.75 })],
  ["Quite near-sighted (−4.00)", eye({ sph: -4 })],
  ["Strong myopia + astigmatism (−8.25 −1.25 × 10)", eye({ sph: -8.25, astig: true, cyl: -1.25, axis: 10 })],
  ["Astigmatism only (−1.50 × 180)", eye({ astig: true, cyl: -1.5, axis: 180 })],
  ["Mild myopia + astigmatism (−1.00 −1.00 × 45)", eye({ sph: -1, astig: true, cyl: -1, axis: 45 })],
  ["Eyeball 1 mm too long", eye({ long: true, axial: 1 })],
  ["Far-sighted, young (+2.00)", eye({ sph: 2 })],
  ["Far-sighted, age 60 (+2.00)", eye({ sph: 2, presby: true, acc: 0.75 })],
  ["Normal eye, age 50", eye({ presby: true, acc: 2 })],
];
// which preset the current eye is (or -1)
function currentPreset() {
  const same = (a, b) => typeof a === "number" ? Math.abs(a - b) < 1e-6 : a === b;
  return PRESETS.findIndex(([, p]) => EYE_KEYS.every(k => {
    if ((k === "cyl" || k === "axis") && !p.astig) return true;   // hidden settings don't count
    if (k === "axial" && !p.long) return true;
    if (k === "acc" && !p.presby) return true;
    return k in p ? same(S[k], p[k]) : true;
  }));
}

// Settings as the physics code wants them (switched-off options count as zero).
function physicsParams() {
  return {
    sph: S.sph, cyl: S.astig ? S.cyl : 0, axis: S.axis, rxVertex: S.rxRef === "glasses" ? 0.012 : 0, axial: S.long ? S.axial : 0, model: S.model,
    dist: S.dist, acc: S.presby ? S.acc : YOUNG_ACC,
    gon: S.gon, gsph: S.gsph, gcyl: S.gastig ? S.gcyl : 0, gaxis: S.gaxis, vertex: S.gkind === "contacts" ? 0 : S.vertex,
    pupil: S.pupil, squint: S.squint, slit: Math.min(S.slit, S.pupil), slitang: S.slitang,
    sa: S.sa, chroma: S.chroma, quality: +S.quality,
  };
}

// ------------------------------------------------------------- controls ----
for (const el of $$("[data-slider]")) {
  const key = el.dataset.slider, cfg = SLIDERS[key];
  el.classList.add("slider");
  el.innerHTML = `<label>${el.dataset.label}</label><span class="val" title="Click to type a value"></span>` +
    `<div class="track"><input type="range"><span class="tick"></span></div>` +
    (cfg.nudge ? `<span class="nudge"><button tabindex="-1" data-d="-1" aria-label="Less">−</button><button tabindex="-1" data-d="1" aria-label="More">+</button></span>` : "");
  if (cfg.nudge) el.classList.add("hasnudge");
  const input = el.querySelector("input");
  // − / + buttons: one step at a time (hold to repeat)
  for (const nb of el.querySelectorAll(".nudge button")) {
    let rep = null;
    const step = () => {
      const st = cfg.step, v = Math.round((S[key] + st * +nb.dataset.d) / st) * st;
      S[key] = Math.min(cfg.edit.hi, Math.max(cfg.edit.lo, +v.toFixed(4))); changed(key);
    };
    const stop = () => { clearTimeout(rep); clearInterval(rep); rep = null; };
    nb.addEventListener("pointerdown", e => { e.preventDefault(); step(); stop(); rep = setTimeout(() => { rep = setInterval(step, 90); }, 400); });
    for (const ev of ["pointerup", "pointerleave", "pointercancel"]) nb.addEventListener(ev, stop);
    nb.addEventListener("contextmenu", e => e.preventDefault());
  }
  Object.assign(input, cfg.values ? { min: 0, max: cfg.values.length - 1, step: 1 } : { min: cfg.min, max: cfg.max, step: cfg.step });
  input.addEventListener("input", () => {
    S[key] = cfg.values ? cfg.values[+input.value] : +input.value;
    changed(key);
  });
  const reset = () => { S[key] = DEFAULTS[key]; changed(key); };
  input.addEventListener("dblclick", reset);
  el.querySelector("label").addEventListener("dblclick", reset);
  el.querySelector("label").title = "Double-click to reset. The small mark on the slider shows the default.";
  el.querySelector(".val").addEventListener("click", () => editValue(el, key));
}
// Click a value to type it (any number, not only the slider steps).
function editValue(el, key) {
  const cfg = SLIDERS[key], e = cfg.edit, box = el.querySelector(".val");
  if (box.querySelector("input")) return;
  const scale = e.scale || 1;
  box.innerHTML = `<input type="text" value="${+(S[key] * scale).toFixed(4)}">`;
  const inp = box.querySelector("input");
  inp.focus(); inp.select();
  let done = false;
  const finish = ok => {
    if (done) return; done = true;
    if (ok) {
      // number plus an optional unit: "35 cm", "1,5 m", "-2.25", "120 %"
      const m = inp.value.trim().replace(",", ".").replace("−", "-").match(/^([-+]?\d*\.?\d+)\s*([a-zµ%°]*)$/i);
      const v = m ? parseFloat(m[1]) : NaN, unit = m ? m[2].toLowerCase() : "";
      const LEN = { mm: 0.001, cm: 0.01, m: 1, km: 1000 };            // in metres
      let base = NaN;                       // value in the unit the setting is stored in (metres, mm, D, ...)
      if (Number.isFinite(v)) {
        if (unit && LEN[unit] && (LEN[e.unit] || e.unit === "mm")) base = v * LEN[unit] * (e.unit === "mm" ? 1000 : 1);
        else base = v / scale;              // no unit: the unit shown next to the box
      }
      if (Number.isFinite(base)) {
        let x = Math.min(e.hi / scale, Math.max(e.lo / scale, base));
        if (key === "axis" || key === "gaxis") x = x % 180 || 180;
        S[key] = x;
      }
    }
    box.innerHTML = "";
    changed(key);
  };
  inp.addEventListener("keydown", ev => { if (ev.key === "Enter") finish(true); if (ev.key === "Escape") finish(false); });
  inp.addEventListener("blur", () => finish(true));
}
const nearestIndex = (list, v) => { let b = 0; for (let i = 1; i < list.length; i++) if (Math.abs(list[i] - v) < Math.abs(list[b] - v)) b = i; return b; };
const sliderPos = (key, v, max) => { const c = SLIDERS[key]; return c.values ? nearestIndex(c.values, v) / (c.values.length - 1) : (v - c.min) / ((max ?? c.max) - c.min); };

for (const el of $$("[data-bool]")) el.addEventListener("change", () => {
  const key = el.dataset.bool;
  S[key] = el.checked;
  changed(key);
});
for (const el of $$("[data-select]")) el.addEventListener("change", () => {
  S[el.dataset.select] = el.value;
  if (el.dataset.select === "target") { Object.assign(S, TARGETS[S.target] || {}); zoomReset(); }
  if (el.dataset.select === "target" && S.target === "picture" && !uploaded) $("file").click();
  changed(el.dataset.select);
});
for (const el of $$("[data-text]")) el.addEventListener("input", () => { S[el.dataset.text] = el.value; changed(el.dataset.text); });
for (const el of $$("[data-reset]")) el.addEventListener("click", () => {
  for (const k of el.dataset.reset.split(" ")) S[k] = DEFAULTS[k];
  changed("reset");
});
$("resetAll").onclick = () => { S = { ...DEFAULTS }; changed("reset"); };

// "Custom" is only in the menu while the eye matches no preset; it can't be picked.
let presetMenuCustom = null;
function presetMenu(custom) {
  if (custom === presetMenuCustom) return;
  presetMenuCustom = custom;
  $("preset").innerHTML = (custom ? `<option value="custom" disabled>Custom</option>` : "") +
    PRESETS.map(([n], i) => `<option value="${i}">${n}</option>`).join("");
}
$("preset").onchange = () => {
  const p = PRESETS[+$("preset").value];
  if (p) { Object.assign(S, p[1], { gon: false }); changed("preset"); }
  else writeUI();
};
$("light").onclick = e => {
  const b = e.target.closest("button"); if (!b) return;
  S.pupil = +b.dataset.p;
  S.slit = Math.max(0.25, Math.round(S.pupil * 0.4 * 4) / 4);   // squinting eyelid gap goes with the light
  changed("pupil");
};
function prescribe(sphereOnly, kind) {
  if (kind) S.gkind = kind;
  const [s, c, a] = P.perfectGlasses(physicsParams(), sphereOnly, forDist());
  Object.assign(S, { gon: true, gsph: s, gcyl: Math.abs(c) < 0.01 ? DEFAULTS.gcyl : c, gastig: Math.abs(c) >= 0.01, gaxis: a });
  changed("glasses");
}
for (const b of $$("[data-fix]")) b.onclick = () => prescribe(b.hasAttribute("data-sphere"), b.dataset.fix);
for (const b of $$("[data-kind]")) b.onclick = () => { S.gkind = b.dataset.kind; changed("gkind"); };
// glasses made for far away (a normal prescription) or for the current distance (reading glasses)
const forDist = () => S.gfor === "near" ? S.dist : null;
// The eye's error can be written at the eye or as a glasses prescription (12 mm in
// front). Switching converts the numbers so the eye stays physically the same.
for (const b of $$("[data-ref]")) b.onclick = () => {
  if (b.dataset.ref === S.rxRef) return;
  const v = b.dataset.ref === "eye" ? 0.012 : -0.012;      // glasses -> eye, or eye -> glasses
  const [s, c, a] = P.toRx(P.vertexShift(P.powerMatrix(S.sph, S.astig ? S.cyl : 0, S.axis), v));
  S.sph = s; if (S.astig) { S.cyl = c; S.axis = Math.abs(c) > 0.005 ? a : S.axis; }
  S.rxRef = b.dataset.ref;
  changed("rxRef");
};
// Far away / this distance works in either order: if a perfect button is
// selected, switching re-applies it for the new choice.
for (const b of $$("[data-for]")) b.onclick = () => {
  const act = activeFix();
  S.gfor = b.dataset.for;
  if (act) prescribe(act.sphereOnly, act.kind); else changed("gfor");
};

// Glasses sit a distance d in front of the eye, which changes two things:
//  * the power needed:  F_contact = F_glasses / (1 - d F_glasses)
//  * the image size:    M = 1 / (1 - d F)   (minus glasses shrink, plus glasses enlarge)
// Returns the 2x2 magnification matrix in screen coordinates (y down).
function magnification() {
  const pp = physicsParams();
  if (!pp.gon || !pp.vertex) return [1, 0, 0, 1];
  const d = pp.vertex * 1e-3, G = P.powerMatrix(pp.gsph, pp.gcyl, pp.gaxis);
  const a = 1 - d * G[0], b = -d * G[1], c = 1 - d * G[2], det = a * c - b * b; // I - dG
  // inverse of [[a, b], [b, c]] is [[c, -b], [-b, a]] / det; flipping y (screen) negates the off-diagonal again
  return [c / det, b / det, b / det, a / det];
}
const magIso = m => Math.sqrt(Math.abs(m[0] * m[3] - m[1] * m[2]));
const rxText = ([s, c, a]) => Math.abs(c) < 0.005 ? dioptre(s) : `${signed(s)} ${signed(c)} × ${a.toFixed(0)}°`;
// Which of the four "perfect" buttons matches what is worn now (or null).
function activeFix() {
  if (!S.gon) return null;
  const base = physicsParams(), astigEye = S.astig && Math.abs(S.cyl) > 0.005;
  const same = (a, b) => Math.abs(a - b) < 0.006, wornC = S.gastig ? S.gcyl : 0;
  for (const sphereOnly of astigEye ? [false, true] : [false]) {
    const [fs, fc, fa] = P.perfectGlasses({ ...base, vertex: S.gkind === "contacts" ? 0 : S.vertex }, sphereOnly, forDist());
    const c = Math.abs(fc) < 0.005 ? 0 : fc;
    if (same(S.gsph, fs) && same(wornC, c) && (c === 0 || same(S.gaxis % 180, fa % 180))) return { kind: S.gkind, sphereOnly };
  }
  return null;
}

function explainCorrection() {
  const base = { ...physicsParams() };
  const g = P.perfectGlasses({ ...base, vertex: S.vertex }, false, forDist()), c = P.perfectGlasses({ ...base, vertex: 0 }, false, forDist());
  const nothing = Math.abs(g[0]) < 0.005 && Math.abs(g[1]) < 0.005;
  const m = 100 * (1 / (1 - S.vertex * 1e-3 * (g[0] + g[1] / 2)) - 1);
  const ex = Math.abs(g[0]) >= 1 ? g[0] : -5, exC = ex / (1 - 0.012 * ex), exM = 100 * (1 / (1 - 0.012 * ex) - 1);
  $("needs").innerHTML = nothing ? "This eye needs no correction for far away." : `
    <div class="head">This eye needs${S.gfor === "near" ? ` (for ${fmtDist(S.dist)})` : " (for far away)"}</div><table><tr><td>Glasses</td><td class="v">${rxText(g)}</td></tr>
    <tr><td>Contact lenses <span class="info" tabindex="0">i<span class="bubble">
      <p><b>Why are the numbers different?</b> Glasses sit about ${S.vertex.toFixed(0)} mm in front of the eye, contact lenses right on it.
      A lens only does the same job from further away if it is a bit different: weaker for minus lenses, stronger for plus lenses.</p>
      <p><code>F_contact = F_glasses / (1 − d·F_glasses)</code><br>with d = distance in metres. Example: ${dioptre(ex)} glasses → ${dioptre(exC)} contacts.</p>
      <p>Below about ±4 D the difference rounds away, so most people use the same number for both.
      With astigmatism, each direction is converted on its own, so the cylinder changes too.</p>
      <p><b>Glasses also change the size of things:</b> <code>M = 1 / (1 − d·F)</code>. ${dioptre(ex)} glasses make everything ${Math.abs(exM).toFixed(0)} % ${exM < 0 ? "smaller" : "bigger"}; contact lenses barely change the size. The simulation includes this: compare the two buttons.</p>
    </span></span></td><td class="v">${rxText(c)}</td></tr></table>
    ${Math.abs(m) >= 0.5 ? `<div class="hint" style="margin:4px 0 0">Those glasses would make things look ${Math.abs(m).toFixed(1)} % ${m < 0 ? "smaller" : "bigger"}; contacts keep the size.</div>` : ""}`;
  // the four buttons: grey out "no astigmatism correction" when there is no astigmatism,
  // and outline the one that matches what is worn now
  const astigEye = S.astig && Math.abs(S.cyl) > 0.005;
  const same = (a, b) => Math.abs(a - b) < 0.006;
  const act = activeFix();
  for (const btn of $$("[data-fix]")) {
    btn.disabled = btn.hasAttribute("data-sphere") && !astigEye;
    btn.classList.toggle("active", !!act && act.kind === btn.dataset.fix && act.sphereOnly === btn.hasAttribute("data-sphere"));
  }
  $("fixHint").textContent = astigEye
    ? "Without astigmatism correction, the lens has the average power (sphere + cylinder / 2). Many people with small astigmatism use this."
    : "The lower two only differ when the eye has astigmatism.";

  const M = magnification(), mi = magIso(M);
  $("magText").textContent = S.gon && S.gkind === "glasses" && Math.abs(mi - 1) > 0.002
    ? `These glasses make the world look ${Math.abs(100 * (mi - 1)).toFixed(1)} % ${mi < 1 ? "smaller" : "bigger"}${Math.abs(M[0] - M[3]) > 0.004 || Math.abs(M[1]) > 0.002 ? ", and slightly stretched (astigmatism correction)" : ""}.`
    : S.gon && S.gkind === "contacts" ? "Contact lenses sit on the eye, so things keep their size." : "";
}

// write the settings into the controls and update all texts
function writeUI() {
  if (S.slit > S.pupil) S.slit = S.pupil;
  for (const el of $$("[data-slider]")) {
    const key = el.dataset.slider, cfg = SLIDERS[key], input = el.querySelector("input[type=range]");
    const max = key === "slit" ? S.pupil : cfg.max;
    if (key === "slit") input.max = S.pupil;
    input.value = cfg.values ? nearestIndex(cfg.values, S[key]) : S[key];
    const val = el.querySelector(".val");
    if (!val.querySelector("input")) val.textContent = cfg.fmt(S[key]);
    const pos = sliderPos(key, DEFAULTS[key], max);
    const tick = el.querySelector(".tick");
    tick.style.display = pos >= 0 && pos <= 1 ? "" : "none";
    tick.style.left = `calc(${pos * 100}% + ${(0.5 - pos) * 14}px - 1px)`; // thumb is ~14 px wide
  }
  for (const el of $$("[data-bool]")) el.checked = S[el.dataset.bool];
  for (const el of $$("[data-select]")) el.value = S[el.dataset.select];
  for (const el of $$("[data-text]")) if (el.value !== S[el.dataset.text]) el.value = S[el.dataset.text];
  const pi = currentPreset();
  presetMenu(pi < 0);
  $("preset").value = pi >= 0 ? String(pi) : "custom";
  for (const el of $$("[data-show]")) {
    const rule = el.dataset.show;
    const show = rule.includes("=") ? rule.split("=")[1].split("|").includes(S[rule.split("=")[0]]) : !!S[rule];
    el.classList.toggle("hidden", !show);
  }
  for (const b of $$("[data-kind]")) b.classList.toggle("on", b.dataset.kind === S.gkind);
  for (const b of $$("[data-for]")) b.classList.toggle("on", b.dataset.for === S.gfor);
  for (const b of $$("[data-ref]")) b.classList.toggle("on", b.dataset.ref === S.rxRef);
  explainEye();
  explainCorrection();
}

// --------------------------------------------------------------- texts -----
function axialDiopters() {
  const { n, d } = P.EYE_MODELS[S.model];
  return S.long ? n * (1 / d - 1 / (d + S.axial * 1e-3)) : 0;
}
function explainEye() {
  const pp = physicsParams();
  const excess = P.eyeExcess(pp), mean = (excess[0] + excess[2]) / 2;
  let t;
  if (Math.abs(mean) < 0.13) t = "Average focus is right: far things would be sharp.";
  else if (mean > 0) t = `Near-sighted: far things are blurry. Without glasses, things are sharp up to about ${fmtDist(1 / mean)} away.`;
  else t = "Far-sighted: the eye has to refocus (accommodate) even for far things. Young eyes manage, older eyes can't.";
  $("sphText").textContent = t;

  if (S.astig) {
    const p1 = S.sph, p2 = S.sph + S.cyl, a2 = (S.axis + 90) % 180 || 180;
    $("astigText").innerHTML = `Two focus strengths: <b>${dioptre(p1)}</b> in the ${S.axis.toFixed(0)}° direction and <b>${dioptre(p2)}</b> in the ${a2.toFixed(0)}° direction. ` +
      `The average is ${dioptre(S.sph + S.cyl / 2)} = sphere + cylinder / 2.`;
  }
  if (S.presby) {
    const age = Math.round(Math.min(75, Math.max(40, (18.5 - S.acc) / 0.3)));
    $("accText").textContent = `How much the eye can still refocus for close things. Typical around age ${S.acc <= 0.5 ? "65+" : age}. ` +
      `With ${S.acc.toFixed(2)} D, things closer than ${S.acc > 0.01 ? fmtDist(1 / S.acc) : "infinity"} can't be made sharp (with perfect distance glasses).`;
  }
  if (S.long) $("axialText").textContent = `${S.axial >= 0 ? "Longer" : "Shorter"} by ${Math.abs(S.axial).toFixed(2)} mm = ${dioptre(-axialDiopters())} of ${S.axial >= 0 ? "near" : "far"}-sightedness. This is the usual cause of myopia.`;

  // side view + front view
  const { delta, acc } = P.residual(pp);
  const [m1, m2] = P.meridians(delta);
  const aperture = angle => { // pupil extent along a direction (squint cuts it)
    if (!pp.squint) return pp.pupil;
    const s = Math.abs(Math.sin((angle - pp.slitang) * Math.PI / 180));
    return s < 1e-6 ? pp.pupil : Math.min(pp.pupil, pp.slit / s);
  };
  const two = Math.abs(m1.power - m2.power) > 0.12;
  const beams = two
    ? [{ power: m1.power, apertureMm: aperture(m1.angle), color: Diagram.COLORS.a, label: `light spreading at ${m1.angle.toFixed(0)}°` },
       { power: m2.power, apertureMm: aperture(m2.angle), color: Diagram.COLORS.b, label: `light spreading at ${m2.angle.toFixed(0)}°` }]
    : [{ power: (m1.power + m2.power) / 2, apertureMm: aperture(90), color: Diagram.COLORS.one }];
  const { n, d } = P.EYE_MODELS[S.model];
  let targetLabel;
  if (target.kind === "chart") targetLabel = `chart ${Diagram.fmtLen(target.heightAt100 * S.chartScale)}`;
  else if (target.kind === "sign") targetLabel = `letters ${Diagram.fmtLen(S.letter)}`;
  else targetLabel = `${NOUN[target.kind] || ""} ${Diagram.fmtLen(S.height)}`.trim();
  Diagram.drawEye($("eye"), {
    dist: S.dist, targetLabel, beams,
    glasses: pp.gon ? pp.gsph + pp.gcyl / 2 : null, contact: S.gkind === "contacts", vertexMm: pp.vertex,
    eyeLenMm: (S.model === "hupp" ? 20 : 22.3) + (S.long ? S.axial : 0), axialMm: S.long ? S.axial : 0,
    axialD: axialDiopters(), accUsed: acc, pupil: S.pupil,
  });

  // --- plain-language explanation
  const worst = Math.max(Math.abs(m1.power), Math.abs(m2.power));
  const status = $("eyeStatus");
  if (worst < 0.25) { status.className = "status ok"; status.textContent = "In focus: sharp"; }
  else if (worst < 0.6) { status.className = "status meh"; status.textContent = "Slightly out of focus"; }
  else { status.className = "status bad"; status.textContent = "Out of focus: blurry"; }

  const shiftMm = pw => Math.abs((d - n / (n / d + pw)) * 1000);
  const where = pw => Math.abs(pw) < 0.25 ? "on the retina" : `${shiftMm(pw).toFixed(2)} mm ${pw > 0 ? "in front of" : "behind"} the retina`;
  const parts = [];
  // 1. the eye
  let eye;
  if (mean > 0.12) eye = `On its own, this eye is <b>near-sighted</b>: it bends light too strongly, so light from far away meets <i>in front of</i> the retina.`;
  else if (mean < -0.12) eye = `On its own, this eye is <b>far-sighted</b>: it bends light too weakly, so the light would meet <i>behind</i> the retina unless the eye refocuses.`;
  else eye = `On its own, this eye has <b>no near- or far-sightedness</b>.`;
  if (S.long && Math.abs(S.axial) > 0.01) eye += ` The cause is the eyeball being ${Math.abs(S.axial).toFixed(1)} mm ${S.axial > 0 ? "longer" : "shorter"} than normal.`;
  if (S.astig) eye += ` It also has <b>astigmatism</b>: light spreading in different directions is focused at different depths.`;
  parts.push(eye);
  // 2. correction
  if (!pp.gon) parts.push("No glasses or contact lenses.");
  else {
    const kind = S.gkind === "contacts" ? "contact lenses" : "glasses";
    const gm = pp.gsph + pp.gcyl / 2;
    parts.push(`Wearing <b>${kind}</b> (${rxText([pp.gsph, pp.gcyl, pp.gaxis])}). ` +
      (gm < -0.1 ? "They spread the light out a little, so the eye's focus moves back." : gm > 0.1 ? "They bend the light a little more, so the eye's focus moves forward." : ""));
  }
  // 3. result
  if (!two) parts.push(worst < 0.25 ? "Light from each point of the target meets in one point on the retina, so the picture is sharp."
    : `Light from one point meets ${where(beams[0].power)}. When it reaches the retina it has spread into a blurry spot, so the picture is blurry.`);
  else parts.push(`Light spreading in the <span class="a">${m1.angle.toFixed(0)}°</span> direction meets ${where(m1.power)}, and in the <span class="b">${m2.angle.toFixed(0)}°</span> direction ${where(m2.power)}. ` +
    (worst < 0.25 ? "Both are close enough to look sharp." : "The blur spot is stretched, so lines in some directions look sharper than others."));
  const resMean = (delta[0] + delta[2]) / 2;
  if (worst >= 0.25 && resMean < -0.12 && acc >= pp.acc - 0.01)
    parts.push(`The eye is already refocusing as much as it can (${pp.acc.toFixed(2)} D), but that is not enough${S.dist < 1 ? ": the target is too close" : ""}.` +
      (pp.gon && S.gfor === "far" ? ` These ${S.gkind === "contacts" ? "contact lenses are" : "glasses are"} made for far away. Up close this eye needs about ${dioptre(-resMean)} more, like reading glasses: choose "Made for: this distance".` : ""));
  else if (acc > 0.2) parts.push(`The eye refocuses by ${acc.toFixed(2)} D to help${S.dist < 1 ? " (the target is close)" : ""}.`);
  $("eyeText").innerHTML = parts.map(t => `<p>${t}</p>`).join("");

  Diagram.drawPupil($("pupilmap"), {
    pupil: S.pupil, squint: S.squint, slit: Math.min(S.slit, S.pupil), slitang: S.slitang,
    lines: two ? [{ angle: m1.angle, label: dioptre(-m1.power), color: Diagram.COLORS.a },
                  { angle: m2.angle, label: dioptre(-m2.power), color: Diagram.COLORS.b }] : [],
  });
  $("pupilText").innerHTML = (two ? "Dashed lines: the two astigmatism directions, with the correction each one still needs. " : "") +
    (S.squint ? (worst < 0.25
      ? "Squinting doesn't help an eye that is already in focus: the blur then comes from diffraction, and a narrower opening spreads the light <i>more</i> (in the narrow direction)."
      : "The eyelids cover part of the pupil. Light is only cut along the narrow direction, so blur shrinks in that direction only.") :
      "A smaller pupil (bright light) lets through a thinner cone of light, so the blur gets smaller.");
}

// ------------------------------------------------------------- targets -----
let uploaded = null, target = { key: null };
$("sizes").onclick = e => { const b = e.target.closest("button"); if (b) { S.height = +b.dataset.h; changed("height"); } };
addEventListener("paste", e => {
  const f = [...(e.clipboardData || {}).files || []].find(f => f.type.startsWith("image/"));
  if (f) { e.preventDefault(); loadFile(f); }
});
$("file").onchange = () => { const f = $("file").files[0]; if (f) loadFile(f); };
function loadFile(f) {
  const img = new Image();
  img.onload = () => { uploaded = img; S.target = "picture"; target.key = null; zoom = 1; zx = zy = 0.5; changed("target"); };
  img.src = URL.createObjectURL(f);
}
const view = $("view"), out = $("out");
// Drag & drop a picture anywhere on the page. The whole window accepts the drop
// (so the browser never opens the file itself), and a counter keeps the overlay
// steady while the pointer moves between elements.
let dragDepth = 0;
const carriesFiles = e => [...((e.dataTransfer && e.dataTransfer.types) || [])].includes("Files");
const dropOverlay = on => { $("drop").style.display = on ? "flex" : "none"; };
addEventListener("dragenter", e => { if (!carriesFiles(e)) return; e.preventDefault(); dragDepth++; dropOverlay(true); });
addEventListener("dragover", e => { if (!carriesFiles(e)) return; e.preventDefault(); e.dataTransfer.dropEffect = "copy"; });
addEventListener("dragleave", e => { if (!carriesFiles(e)) return; dragDepth = Math.max(0, dragDepth - 1); if (!dragDepth) dropOverlay(false); });
addEventListener("drop", e => {
  if (!carriesFiles(e)) return;
  e.preventDefault(); dragDepth = 0; dropOverlay(false);
  const f = [...e.dataTransfer.files].find(f => f.type.startsWith("image/"));
  if (f) loadFile(f);
});

// A real face photo can be dropped in with tools/embed_face.py (it writes js/face_photo.js).
// Without one, an illustrated face is used.
let facePhoto = null;
if (window.FACE_PHOTO) {
  const im = new Image();
  im.onload = () => { facePhoto = im; if (S.target === "face") { target.key = null; changed("face"); } };
  im.src = window.FACE_PHOTO;
}

function makeTarget() {
  const Q = +S.quality;
  const key = [S.target, Q, S.target === "sign" ? S.signtext : "", S.target === "picture" && uploaded ? uploaded.src : "", S.target === "face" && facePhoto ? "photo" : ""].join("|");
  if (key === target.key) return false;
  let t;
  if (S.target === "chart") t = Targets.chart(Q);
  else if (S.target === "spokes") t = Targets.spokes(Q);
  else if (S.target === "lines") t = Targets.lines(Q, LINES_N);
  else if (S.target === "sign") t = Targets.sign(S.signtext || " ", Q);
  else if (S.target === "book") t = Targets.book(Q);
  else if (S.target === "price") t = Targets.priceTag(Q);
  else if (S.target === "face") t = facePhoto ? Targets.picture(facePhoto, Q) : Targets.face(Q);
  else if (S.target === "board") t = Targets.whiteboard(Q);
  else if (uploaded) t = Targets.picture(uploaded, Q);
  else return false;
  target = { key, kind: S.target, ...t };
  t.canvas.id = "orig"; t.canvas.className = "origlayer";        // shown by "hold to see the original"
  const old = $("orig"); if (old) old.replaceWith(t.canvas); else $("stage").appendChild(t.canvas);
  const d = t.canvas.getContext("2d").getImageData(0, 0, t.canvas.width, t.canvas.height);
  worker.postMessage({ type: "image", w: d.width, h: d.height, rgba: d.data, previewMax: 420 }, [d.data.buffer]);
  $("out").width = t.canvas.width; $("out").height = t.canvas.height;
  lastResult = null;
  layout();
  return true;
}
// angle of one picture pixel [rad]
function pixelAngle() {
  const h = target.canvas.height;
  if (target.kind === "chart") return target.heightAt100 * S.chartScale / h / S.dist;
  if (target.kind === "sign") return S.letter / target.pxPerLetter / S.dist;
  return S.height / h / S.dist;
}

// --------------------------------------------------------------- layout ----
// Two ways to show the picture:
//  * "real": the picture covers the same angle in your eye as the real thing
//    would (a face 20 m away looks tiny). Assumes a normal screen seen from about
//    60 cm (1 CSS pixel = 0.26 mm), or a phone held about 35 cm away.
//  * "fit": the whole picture fills the view.
// In both, click to zoom in at a point, drag to move, scroll to zoom.
const RAD_PER_CSS_PX = 0.2646 / 600;
let sizeMode = "fit", zoom = 1, zx = 0.5, zy = 0.5;   // zoom relative to the mode, and the picture point at the view centre
function physicalSize() {                  // real width and height of the whole picture [m]
  const c = target.canvas, h = pixelAngle() * S.dist * c.height;
  return [h * c.width / c.height, h];
}
function viewArea() {
  const labelW = target.kind === "chart" ? 92 : 0, dimL = 34, dimB = 30, top = $("viewbar").offsetHeight + 18;
  return { labelW, dimL, dimB, top, W: view.clientWidth - 24 - dimL - labelW, H: view.clientHeight - top - dimB - 12 };
}
// CSS pixels per picture pixel for "fit" and for "real size"
function baseScales() {
  const c = target.canvas, { W, H } = viewArea();
  return { fit: Math.max(1e-6, Math.min(W / c.width, H / c.height)), real: pixelAngle() / RAD_PER_CSS_PX };
}
function scaleNow() { const b = baseScales(); return b[sizeMode] * zoom; }
// where the picture sits in the view (view coordinates), for a given zoom
function geometry(z = zoom) {
  const { labelW, dimL, dimB, top, W, H } = viewArea();
  const c = target.canvas, s = baseScales()[sizeMode] * z;
  const w = Math.max(1, c.width * s), h = Math.max(1, c.height * s);
  const fitsW = w <= W + 1, fitsH = h <= H + 1;
  // center while it fits, else show the chosen point at the centre
  const left = fitsW ? (view.clientWidth - w - labelW + dimL) / 2 : view.clientWidth / 2 - zx * w;
  const topPx = fitsH ? top + (view.clientHeight - top - dimB - h) / 2 : (view.clientHeight + top) / 2 - zy * h;
  return { left, top: topPx, w, h, s, W, H, viewTop: top, fitsW, fitsH };
}
function layout() {
  if (!target.canvas) return;
  const { W, H } = viewArea();
  const { left, top: topPx, w, h, s } = geometry();
  Object.assign(out.style, { width: w + "px", height: h + "px" });
  Object.assign($("stage").style, { left: Math.round(left) + "px", top: Math.round(topPx) + "px" });
  const pans = w > W + 1 || h > H + 1;
  out.classList.toggle("zoomed", pans);
  const wheel = pageScrolls() ? "Ctrl + scroll to zoom" : "scroll to zoom";
  const rel = s / baseScales().real;
  const relTxt = Math.abs(rel - 1) < 0.01 ? "real size" : rel >= 1 ? `${+rel.toFixed(rel < 10 ? 1 : 0)}× real size` : `${Math.round(rel * 100)} % of real size`;
  $("zoomPill").textContent = `🔍 ${relTxt}`;
  $("zoomPill").title = `Click the picture to zoom in (Shift-click or right-click to zoom out), drag to move, ${wheel}. On a touch screen: pinch to zoom, drag to move, double-tap to zoom in.`;
  $("zoomReset").classList.toggle("hidden", Math.abs(zoom - 1) < 1e-6);
  $("realSize").classList.toggle("on", sizeMode === "real" && Math.abs(zoom - 1) < 1e-6);
  $("fitSize").classList.toggle("on", sizeMode === "fit" && Math.abs(zoom - 1) < 1e-6);
  const o = $("orig"); if (o) Object.assign(o.style, { width: w + "px", height: h + "px" });
  const [pw, ph] = physicalSize();
  $("dimW").querySelector("span").textContent = Diagram.fmtLen(pw);
  $("dimH").querySelector("span").textContent = Diagram.fmtLen(ph);
  $("stage").classList.toggle("tiny", w < 120 || h < 80);
  // "as in picture" depends on how big the picture is shown; the cached PSF is just redrawn
  if (lastResult && psfZoom === "true" && Math.abs(w - lastLayoutW) > 0.5) drawPSF(lastResult, true);
  if (Math.abs(w - lastLayoutW) > 0.5) rowLabels();
  lastLayoutW = w;
}
let lastLayoutW = 0, layoutQueued = false;
function layoutSoon() {           // for mouse moves and wheel: at most once per screen frame
  if (layoutQueued) return;
  layoutQueued = true;
  requestAnimationFrame(() => { layoutQueued = false; layout(); });
}
addEventListener("resize", layout);
new ResizeObserver(() => layoutSoon()).observe(view);

function zoomAt(factor, clientX, clientY) {
  const v = view.getBoundingClientRect(), g = geometry();
  const px = clientX - v.left, py = clientY - v.top;
  const fx = (px - g.left) / g.w, fy = (py - g.top) / g.h;     // picture point under the finger / mouse
  const b = baseScales(), base = b[sizeMode];
  const lo = 0.5 * Math.min(b.fit, b.real) / base, hi = 16 * Math.max(b.fit, b.real) / base;
  const nz = Math.min(hi, Math.max(lo, zoom * factor));
  if (nz === zoom) return;
  const w = g.w / zoom * nz, h = g.h / zoom * nz;
  // keep that point where it is
  zx = (v.width / 2 - px) / w + fx;
  zy = ((v.height + g.viewTop) / 2 - py) / h + fy;
  zoom = nz;
  clampPan(); layoutSoon();
}
function panBy(dx, dy) {          // move the picture by dx, dy screen pixels
  const g = geometry();
  if (!g.fitsW) zx -= dx / g.w;
  if (!g.fitsH) zy -= dy / g.h;
  clampPan(); layoutSoon();
}
// never push the picture's centre out of view
function clampPan() { zx = Math.min(1, Math.max(0, zx)); zy = Math.min(1, Math.max(0, zy)); }
function zoomReset() { zoom = 1; zx = zy = 0.5; layout(); }
function setSizeMode(m) { sizeMode = m; zoomReset(); }
$("realSize").onclick = () => setSizeMode("real");
$("fitSize").onclick = () => setSizeMode("fit");
// Mouse: click to zoom in (Shift-click or right-click: out), drag to move.
// Touch (like a map): pinch to zoom, one finger to move, double-tap to zoom in.
// The view has touch-action: none, so the browser never zooms the whole page.
const pts = new Map();            // pointers currently down on the view
let drag = null, pinch = null, lastTap = { t: 0, x: 0, y: 0 };
const fromBar = e => e.target.closest("#viewbar");
function startDrag(e) { drag = { x: e.clientX, y: e.clientY, moved: false, mouse: e.pointerType === "mouse" }; }
function startPinch() {
  const [a, b] = [...pts.values()];
  pinch = { d: Math.hypot(a.x - b.x, a.y - b.y), x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 };
  drag = null;
}
view.addEventListener("pointerdown", e => {
  if (fromBar(e) || (e.pointerType === "mouse" && e.button !== 0)) return;
  pts.set(e.pointerId, { x: e.clientX, y: e.clientY });
  view.setPointerCapture(e.pointerId);
  if (pts.size === 1) startDrag(e);
  else if (pts.size === 2) startPinch();
});
view.addEventListener("pointermove", e => {
  if (!pts.has(e.pointerId)) return;
  pts.set(e.pointerId, { x: e.clientX, y: e.clientY });
  if (pinch && pts.size >= 2) {
    const [a, b] = [...pts.values()];
    const d = Math.hypot(a.x - b.x, a.y - b.y), x = (a.x + b.x) / 2, y = (a.y + b.y) / 2;
    panBy(x - pinch.x, y - pinch.y);
    if (pinch.d > 0) zoomAt(d / pinch.d, x, y);
    Object.assign(pinch, { d, x, y });
  } else if (drag) {
    const dx = e.clientX - drag.x, dy = e.clientY - drag.y;
    if (!drag.moved && Math.hypot(dx, dy) > 5) drag.moved = true;
    if (drag.moved) {
      out.classList.add("dragging");
      panBy(dx, dy); drag.x = e.clientX; drag.y = e.clientY;
    }
  }
});
function endPointer(e) {
  if (!pts.has(e.pointerId)) return;
  pts.delete(e.pointerId);
  if (pinch) {
    pinch = null;
    if (pts.size === 1) {          // one finger still down: keep moving with it
      const [p] = pts.values();
      drag = { x: p.x, y: p.y, moved: true, mouse: false };
    }
    return;
  }
  if (drag && !drag.moved && e.type === "pointerup") {
    if (drag.mouse) {
      if (e.target === out) zoomAt(e.shiftKey ? 0.5 : 2, e.clientX, e.clientY);
    } else {                       // double-tap zooms in
      const now = performance.now();
      if (now - lastTap.t < 320 && Math.hypot(e.clientX - lastTap.x, e.clientY - lastTap.y) < 30) {
        zoomAt(2, e.clientX, e.clientY); lastTap.t = 0;
      } else lastTap = { t: now, x: e.clientX, y: e.clientY };
    }
  }
  if (!pts.size) { drag = null; out.classList.remove("dragging"); }
}
view.addEventListener("pointerup", endPointer);
view.addEventListener("pointercancel", endPointer);
// Safari's own pinch gesture events
for (const ev of ["gesturestart", "gesturechange"]) view.addEventListener(ev, e => e.preventDefault());
out.addEventListener("contextmenu", e => { e.preventDefault(); zoomAt(0.5, e.clientX, e.clientY); });
// Scroll wheel zooms the picture. On small windows the page itself scrolls, so
// there the wheel scrolls the page and Ctrl/Cmd + wheel zooms.
const pageScrolls = () => document.scrollingElement.scrollHeight > innerHeight + 2;
view.addEventListener("wheel", e => {
  if (pageScrolls() && !(e.ctrlKey || e.metaKey)) return;
  e.preventDefault(); zoomAt(e.deltaY < 0 ? 1.25 : 0.8, e.clientX, e.clientY);
}, { passive: false });
$("zoomReset").onclick = zoomReset;
addEventListener("keydown", e => { if (e.key === "Escape") zoomReset(); });

// ------------------------------------------------------------------ tabs ----
let openTabName = "eye";
function openTab(name) {
  openTabName = name;
  for (const b of $$(".tabs button")) b.setAttribute("aria-selected", b.dataset.tab === name ? "true" : "false");
  for (const p of $$(".pane")) p.classList.toggle("open", p.dataset.pane === name);
  document.querySelector("#controls .panes").scrollTop = 0;
}
for (const b of $$(".tabs button")) b.onclick = () => openTab(b.dataset.tab);
// Smaller screens have no room for the explanation column, so it becomes a tab.
const narrow = matchMedia("(max-width: 1100px)");
function placeExplain() {
  const ex = $("explain");
  if (narrow.matches) {
    document.querySelector('.pane[data-pane="explain"]').appendChild(ex);
    document.body.classList.add("explain-tab");
  } else {
    document.querySelector("main").appendChild(ex);
    document.body.classList.remove("explain-tab");
    if (openTabName === "explain") openTab("eye");
  }
  layoutSoon();
}
narrow.addEventListener("change", placeExplain);
placeExplain();
openTab(openTabName);

function rowLabels() {
  const box = $("rowlabels");
  if (target.kind !== "chart") { box.innerHTML = ""; return; }
  // when the chart is shown small, skip labels that would overlap
  const hPx = out.clientHeight || 1;
  let lastY = -1e9;
  box.innerHTML = target.rows.map(r => {
    const acuity = r.design * (S.dist / 6) / S.chartScale;       // what reading this row means here
    const dec = acuity >= 1 ? acuity.toFixed(1) : acuity.toFixed(2);
    const y = 0.5 + (r.yFrac - 0.5) * magnification()[3];
    if ((y - lastY) * hPx < 13) return "";
    lastY = y;
    return `<div style="top:${y * 100}%"><b>${dec}</b> 20/${Math.round(20 / acuity)}</div>`;
  }).join("");
}

// ------------------------------------------------------------ rendering ----
// A quick low-resolution preview while sliders move, the full picture when idle.
let busyTimer = null;
function doneBusy() { clearTimeout(busyTimer); $("busy").classList.remove("show"); }
let reqId = 0, busy = false, queued = null, idleTimer = null, lastResult = null;
function changed() {
  const fresh = makeTarget();
  writeUI(); saveHash();
  if (!fresh) layout();             // distance and size change the real-size view
  rowLabels();
  if (!target.canvas) return;
  request(1);
  clearTimeout(idleTimer); idleTimer = setTimeout(() => request(0), fresh ? 0 : 200);
}
function request(level) {
  // glasses change the angular size of everything the eye sees
  queued = { type: "render", id: ++reqId, p: { ...physicsParams(), pixAng: pixelAngle() * magIso(magnification()), level,
    psfHi: psfZoom === "fit" || !$("psfModal").classList.contains("hidden") } };
  pump();
}
function pump() {
  if (busy || !queued) return;
  busy = true;
  clearTimeout(busyTimer); busyTimer = setTimeout(() => $("busy").classList.add("show"), 150); // only if it takes a moment
  worker.postMessage(queued); queued = null;
}
worker.onerror = e => { // never leave the page waiting
  console.error("render worker:", e.message); busy = false; doneBusy(); pump();
};
worker.onmessage = e => {
  busy = false;
  const r = e.data;
  if (r.type === "result") show(r);
  if (queued) pump(); else doneBusy();
};

const octx = out.getContext("2d");
function show(r) {
  lastResult = r;
  const img = new ImageData(new Uint8ClampedArray(r.out), r.w, r.h);
  const M = magnification();
  if (r.w === out.width && r.h === out.height && M[0] === 1 && M[3] === 1 && M[1] === 0) octx.putImageData(img, 0, 0);
  else {
    const c = document.createElement("canvas"); c.width = r.w; c.height = r.h; c.getContext("2d").putImageData(img, 0, 0);
    const cx = out.width / 2, cy = out.height / 2;
    octx.setTransform(1, 0, 0, 1, 0, 0); octx.fillStyle = "#fff"; octx.fillRect(0, 0, out.width, out.height);
    // magnify/shrink around the centre (glasses)
    octx.setTransform(M[0], M[2], M[1], M[3], cx - M[0] * cx - M[1] * cy, cy - M[2] * cx - M[3] * cy);
    octx.imageSmoothingEnabled = true; octx.drawImage(c, 0, 0, out.width, out.height);
    octx.setTransform(1, 0, 0, 1, 0, 0);
  }
  rowLabels();
  drawPSF(r); stats(r);
}

let psfZoom = "fit", psfLog = false;
$("psfLog").onclick = $("psfLog2").onclick = () => {
  psfLog = !psfLog;
  for (const id of ["psfLog", "psfLog2"]) $(id).classList.toggle("on", psfLog);
  if (lastResult) drawPSF(lastResult);
};
$$("[data-zoom]").forEach(b => b.onclick = () => {
  psfZoom = b.dataset.zoom;
  $$("[data-zoom]").forEach(x => x.classList.toggle("on", x === b));
  if (psfZoom === "fit" && lastResult && lastResult.dispK < 0) request(0);  // fetch the detailed pattern
  if (lastResult) drawPSF(lastResult);
});
function drawPSF(r) {
  // "as in picture": one picture pixel takes as many screen pixels as in the big view
  const cssPerPixel = out.clientWidth / out.width * (out.width / r.w);
  // zoomed in: the finely sampled PSF; as in picture: the one actually used for the image
  const hi = r.dispK >= 0 ? { ker: r.dispKer, K: r.dispK, pixAng: r.dispAng } : r;
  const shown = psfZoom === "fit" ? hi : r;
  if (!$("psfModal").classList.contains("hidden")) drawBig(hi);
  Diagram.drawPSF($("psf"), shown, { dist: S.dist, zoom: psfZoom === "true" ? cssPerPixel : null, log: psfLog });
  const spot = r.ee50 * r.pixAng;
  $("psfText").innerHTML = `Light from one point of the target is smeared out: half of it lands within <b>${Diagram.fmtLen(spot * S.dist)}</b> on the target ` +
    `(${(spot / Targets.ARCMIN).toFixed(1)}′ of view). A 20/20 letter is 5′ tall; letters much smaller than the blur can't be read.`;
}
// enlarged view: click the blur picture
function drawBig(hi) {
  const size = Math.floor(Math.min(innerWidth * 0.85, innerHeight * 0.8, 900));
  $("psfBig").style.width = $("psfBig").style.height = size + "px";
  Diagram.drawPSF($("psfBig"), hi, { dist: S.dist, zoom: null, log: psfLog, size });
  $("psfModalNote").textContent = psfLog ? "Faint light shown (log brightness)." : "Turn on \"faint light\" to see the weak outer pattern.";
}
function openBig() {
  $("psfModal").classList.remove("hidden");
  if (lastResult && lastResult.dispK >= 0) drawBig({ ker: lastResult.dispKer, K: lastResult.dispK, pixAng: lastResult.dispAng });
  else request(0);
}
$("psf").onclick = openBig;
$("psfModal").onclick = e => { if (e.target.id === "psfModal" || e.target.id === "psfModalClose") $("psfModal").classList.add("hidden"); };
addEventListener("keydown", e => { if (e.key === "Escape") $("psfModal").classList.add("hidden"); });

function stats(r) {
  const rx = P.toRx(r.delta.map(v => -v));
  const rows = [
    ["Still needs (at the eye)", Math.abs(rx[1]) < 0.01 ? (Math.abs(rx[0]) < 0.005 ? "nothing" : dioptre(rx[0])) : `${signed(rx[0])} ${signed(rx[1])} × ${rx[2].toFixed(0)}°`],
    ["Accommodation used", r.acc.toFixed(2) + " D"],
    ["Image size from glasses", `${(100 * magIso(magnification())).toFixed(1)} %`],
    ["One picture pixel", (r.pixAng / Targets.ARCMIN).toFixed(2) + "′"],
    ["PSF grid", `${r.N}² FFT, ${r.q}×${r.q} sub-pixels${r.m > 1 ? `, coarse ×${r.m}` : ""}`],
    ["Picture FFT", `${r.Mx} × ${r.My}`],
    ["Time", `${r.tAll.toFixed(0)} ms${r.level ? " (preview)" : ""}, PSF ${r.tPsf.toFixed(0)} ms`],
  ];
  $("stats").innerHTML = rows.map(([k, v]) => `<tr><td>${k}</td><td>${v}</td></tr>`).join("");
}

// hold to compare with the original
function showOriginal(on) {   // just shows/hides the original layer: nothing is recomputed
  const o = $("orig"); if (o) o.classList.toggle("shown", on);
  $("compare").classList.toggle("on", on);
}
// On phones a long press would select the text or open a menu, so touches are
// handled directly and their default action is cancelled.
const cmp = $("compare");
cmp.addEventListener("pointerdown", e => { e.preventDefault(); showOriginal(true); });
cmp.addEventListener("touchstart", e => { e.preventDefault(); showOriginal(true); }, { passive: false });
for (const ev of ["touchend", "touchcancel"]) cmp.addEventListener(ev, e => { e.preventDefault(); showOriginal(false); }, { passive: false });
cmp.addEventListener("contextmenu", e => e.preventDefault());
for (const ev of ["pointerup", "pointercancel", "blur"]) addEventListener(ev, () => { if (cmp.classList.contains("on")) showOriginal(false); });
addEventListener("keydown", e => { if (e.code === "Space" && !/INPUT|TEXTAREA|SELECT/.test(e.target.tagName)) { e.preventDefault(); if (!e.repeat) showOriginal(true); } });
addEventListener("keyup", e => { if (e.code === "Space" && $("compare").classList.contains("on")) showOriginal(false); });
$("save").onclick = () => { const a = document.createElement("a"); a.download = "eyesim.png"; a.href = out.toDataURL("image/png"); a.click(); };

// ------------------------------------------------- shareable link (#...) ----
function saveHash() {
  const o = {};
  for (const k in S) if (S[k] !== DEFAULTS[k]) o[k] = typeof S[k] === "number" ? +S[k].toFixed(4) : S[k];
  try { history.replaceState(null, "", "#" + new URLSearchParams(o)); } catch (e) { /* file:// in some browsers */ }
}
function loadHash() {
  for (const [k, v] of new URLSearchParams(location.hash.slice(1))) {
    if (!(k in DEFAULTS)) continue;
    S[k] = typeof DEFAULTS[k] === "number" ? +v : typeof DEFAULTS[k] === "boolean" ? v === "true" : v;
  }
  if (S.target === "picture") S.target = DEFAULTS.target; // pictures are not in the link
}
$("share").onclick = async () => {
  try { await navigator.clipboard.writeText(location.href); $("share").textContent = "Copied ✓"; }
  catch (e) { $("share").textContent = "Copy the address bar"; }
  setTimeout(() => { $("share").textContent = "Copy link"; }, 1800);
};

// Info bubbles: placed next to their "i", but always inside the window.
for (const info of $$(".info")) {
  const bubble = info.querySelector(".bubble");
  const place = () => {
    bubble.classList.add("placed");
    const r = info.getBoundingClientRect(), bw = bubble.offsetWidth, bh = bubble.offsetHeight;
    const left = Math.min(innerWidth - bw - 8, Math.max(8, r.left + r.width / 2 - bw / 2));
    const top = r.bottom + 8 + bh < innerHeight ? r.bottom + 8 : Math.max(8, r.top - 8 - bh);
    Object.assign(bubble.style, { left: left + "px", top: top + "px" });
  };
  info.addEventListener("mouseenter", place); info.addEventListener("focus", place);
}

loadHash();
changed();
