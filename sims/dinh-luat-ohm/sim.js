import { mount, clamp } from "../../kit/v1/kit.js";
import {
  U_MAX, U_STEP, OHMS, JOBS, LAMP,
  initialState, sanitize, startJob, live, drift, fullScale, fixedR, variantR, currentOf, readI, rangeOfR, readings, meanR, tray,
  phase, options, choose, advance, hidesR, note, trial, canSwitch, finishTrial, setVoltage, clip, swapClips, moveMeter, setOhm,
  tearPaper, hasVariant, nextVariant, knobLocked, traySealed, orderOf, num, amps, ohms, partName, say, aside, COARSE,
} from "./model.js";

const FONT = 'system-ui, -apple-system, "Segoe UI", Roboto, sans-serif';
const TAU = Math.PI * 2;
const INK = "#2a2320", RED = "#d5372f", LEAD = "#20242e", CREAM = "#fff6e3", GOOD = "#1c7a4a", WARN = "#b23a12", RUST = "#a8481a";
const INKS = { r1: "#3a49c9", r24: "#3a49c9", a: "#c93a55", b: "#1874b8", wire: "#c2571a", box: "#6b3fb8", lamp: "#d97a06", led: "#c2203a" };
const RES_INKS = ["#0f766e", "#7a3fb0", "#b03a8a", "#be123c", "#9a5b10", "#3a7d1e", "#b8412c", "#0891b2", "#8a6d00", "#5b6b80"];
const inkOf = (p, r) => (p === "res" ? RES_INKS[Math.max(0, OHMS.indexOf(r))] : INKS[p] ?? INK);
const NOTE_PAPER = ["#ffe17a", "#ffc4c9", "#bfe8c4", "#c6def8"]; // sticky notes: the choices
const rnd = (a, b) => { const v = Math.sin(a * 12.9898 + b * 78.233) * 43758.5453; return v - Math.floor(v); };
const mix = (a, b, t) => a + (b - a) * t;
const ease = t => t * t * (3 - 2 * t);
const keyOf = n => `${n.p}/${n.r}/${n.u}`;

// ---------- drawing helpers ----------
const rr = (ctx, x, y, w, h, r) => { ctx.beginPath(); ctx.roundRect(x, y, w, h, r); };
const disc = (ctx, x, y, r, ry = r) => { ctx.beginPath(); ctx.ellipse(x, y, r, ry, 0, 0, TAU); };
const lin = (ctx, x0, y0, x1, y1, ...stops) => { const g = ctx.createLinearGradient(x0, y0, x1, y1); stops.forEach((c, i) => g.addColorStop(i / (stops.length - 1), c)); return g; };
const rad = (ctx, x, y, r0, r1, ...stops) => { const g = ctx.createRadialGradient(x, y, r0, x, y, r1); stops.forEach((c, i) => g.addColorStop(i / (stops.length - 1), c)); return g; };
const cast = (ctx, color, blur, dy) => { ctx.shadowColor = color; ctx.shadowBlur = blur; ctx.shadowOffsetY = dy; };
const line = (ctx, color, width, pts, dash) => {
  ctx.strokeStyle = color; ctx.lineWidth = width; ctx.lineCap = "round"; ctx.lineJoin = "round";
  if (dash) ctx.setLineDash(dash);
  ctx.beginPath(); pts.forEach(([x, y], i) => (i ? ctx.lineTo(x, y) : ctx.moveTo(x, y))); ctx.stroke();
  if (dash) ctx.setLineDash([]);
};
const font = (ctx, size, weight) => { ctx.font = `${weight} ${size}px ${FONT}`; };
function txt(ctx, text, x, y, { size = 14, weight = 600, color = INK, align = "left", halo } = {}) {
  font(ctx, size, weight); ctx.textAlign = align; ctx.textBaseline = "middle";
  if (halo) { ctx.strokeStyle = halo; ctx.lineWidth = size * 0.28; ctx.lineJoin = "round"; ctx.strokeText(text, x, y); }
  ctx.fillStyle = color; ctx.fillText(text, x, y);
}
/** One line, shrunk until it fits. */
function fit(ctx, text, x, y, width, o = {}) {
  let size = o.size ?? 14;
  for (font(ctx, size, o.weight ?? 600); size > 6 && ctx.measureText(text).width > width; font(ctx, size, o.weight ?? 600)) size -= 0.5;
  txt(ctx, text, x, y, { ...o, size });
}
const glue = t => t.replace(/([\d,]) (V|A|mA|Ω|kΩ|lần)(?![\p{L}])/gu, "$1\u00a0$2").replace(/ : /g, "\u00a0: ").replace(/ I /g, " I\u00a0"); // a number keeps its unit
function wrap(ctx, text, width) {
  const out = [""];
  for (const word of glue(text).split(" ")) {
    const next = out.at(-1) ? `${out.at(-1)} ${word}` : word;
    if (ctx.measureText(next).width > width && out.at(-1)) out.push(word); else out[out.length - 1] = next;
  }
  return out;
}
/** Several lines inside a box: the largest of the given [size, lines] steps that fits. */
function block(ctx, text, x, y, width, steps, o = {}) {
  for (const [i, [size, max, lh]] of steps.entries()) {
    font(ctx, size, o.weight ?? 600);
    const lines = wrap(ctx, text, width);
    if (lines.length > max && i < steps.length - 1) continue;
    lines.forEach((t, k) => txt(ctx, t, x, y + lh * (k + 0.5), { ...o, size }));
    return lines.length * lh;
  }
  return 0;
}

// ---------- layout ----------
function geo(view) {
  const { w, h } = view;
  const small = w < 600 || h < 480;
  const m = small ? 4 : 16, gap = small ? 4 : 14;
  const foot = small ? 21 : 20, head = small ? 52 : 102;
  const trayH = small ? 46 : 96;
  const box = { x: m, y: h - foot - trayH - (small ? 1 : 4), w: w - 2 * m, h: trayH };
  const top = head + (small ? 4 : 12), bottom = box.y - (small ? 4 : 11);
  const tall = small && h > 1.5 * w; // a tablet held upright: the paper goes below the mat
  const matW = tall ? w - 2 * m : Math.round((w - 2 * m - gap) * (small ? 0.525 : 0.55));
  const matH = tall ? Math.round((bottom - top - gap) * 0.52) : bottom - top;
  const mat = { x: m, y: top, w: matW, h: matH };
  const paper = tall ? { x: m, y: top + matH + gap, w: matW, h: bottom - top - gap - matH } : { x: m + matW + gap, y: top, w: w - 2 * m - gap - matW, h: matH };
  const k = small ? Math.min(mat.w / 372, mat.h / 500) : Math.min(mat.w / 460, mat.h / 480, 1.3); // scale of the part
  const cx = mat.x + mat.w / 2, cy = mat.y + mat.h * (small ? 0.17 : 0.2);
  const mw = small ? Math.min(mat.w * 0.43, 130) : Math.min(mat.w * 0.32, 170), mh = Math.min(mw * (small ? 0.68 : 0.78), mat.h * (small ? 0.22 : 0.24));
  const my = mat.y + mat.h * (small ? 0.41 : 0.468);
  const slot = { before: { x: mat.x + mw / 2 + (small ? 3 : 10), y: my }, after: { x: mat.x + mat.w - mw / 2 - (small ? 3 : 10), y: my } };
  const sy = my + mh / 2 + (small ? 5 : 22);
  const supply = { x: mat.x + (small ? 4 : 12), y: sy, w: mat.w - (small ? 8 : 24), h: mat.y + mat.h - sy - (small ? 4 : 12) };
  const knob = { x: cx, y: supply.y + supply.h * (small ? 0.53 : 0.545), ring: Math.min(supply.h * (small ? 0.4 : 0.375), supply.w * 0.27) };
  knob.r = knob.ring * 0.72;
  const posts = { before: { x: slot.before.x, y: supply.y + (small ? 12 : 24) }, after: { x: slot.after.x, y: supply.y + (small ? 12 : 24) } };
  const sw = small ? { w: 37, h: 24 } : { w: 82, h: 38 };
  const swich = { x: supply.x + supply.w - sw.w - (small ? 2 : 12), y: supply.y + supply.h - sw.h - (small ? 4 : 13), ...sw };
  const ml = small ? 25 : 46, mt = small ? 17 : 38, mb = small ? 13 : 26;
  const low = small ? 106 : 150;
  const plot = { x: paper.x + ml, y: paper.y + mt, w: paper.w - ml - (small ? 9 : 22), h: paper.h - mt - mb - low };
  const lower = { x: paper.x + (small ? 5 : 16), y: plot.y + plot.h + mb, w: paper.w - (small ? 10 : 32), h: low - (small ? 4 : 10) };
  return { small, w, h, foot, head, box, mat, paper, k, cx, cy, mw, mh, slot, supply, knob, posts, swich, plot, lower };
}

const LEG = 108; // the part's ends, in its own units
const CLIP = 58; // length of a crocodile clip
const DIAL = Math.PI * 0.75; // the knob turns ±135°
const knobAngle = u => -DIAL + (u / U_MAX) * 2 * DIAL; // 0 = straight up, clockwise positive

/** Tray cells: what may be clipped in, then the customer's own device. */
function cells(s, g) {
  const list = tray(s);
  const dev = g.small ? 74 : 156, warn = g.small ? 0 : 196;
  const room = g.box.w - dev - warn - (g.small ? 4 : 12);
  const cw = Math.min(room / list.length, g.small ? 96 : 150);
  const x0 = g.box.x + (g.small ? 2 : 6);
  return {
    parts: list.map((t, i) => ({ ...t, x: x0 + i * cw, y: g.box.y, w: cw, h: g.box.h, cx: x0 + (i + 0.5) * cw, cy: g.box.y + g.box.h * (g.small ? 0.38 : 0.42) })),
    free: { x: x0 + list.length * cw, w: room - list.length * cw },
    device: { x: g.box.x + g.box.w - dev - warn, y: g.box.y, w: dev, h: g.box.h },
    warn: { x: g.box.x + g.box.w - warn, y: g.box.y, w: warn, h: g.box.h },
  };
}

/** Everything that is pressed rather than dragged. Each also exists in the panel. */
function buttons(s, g) {
  const out = [];
  const tw = g.small ? 17 : 34, th = g.small ? 20 : 50, tg = g.small ? 2.4 : 5;
  const order = [1, 2, 3, 4, 5, 6, 0];
  const x0 = g.w - (g.small ? 5 : 18) - order.length * tw - (order.length - 1) * tg;
  order.forEach((job, i) => out.push({ id: `job-${job}`, kind: "tag", job, x: x0 + i * (tw + tg), y: g.small ? 4 : 22, w: tw, h: th }));
  const list = options(s).map((o, i) => ({ id: `opt-${o.value}`, kind: "note", value: o.value, text: o.label, tint: i }));
  if (!list.length && s.solved) {
    if (hasVariant(s)) list.push({ id: "variant", kind: "note", text: { 3: "Cặp khác", 4: "Đơn khác", 5: "Hộp khác" }[s.job], tint: 1 });
    list.push({ id: "next", kind: "note", text: s.job < 6 ? "Phiếu tiếp theo" : "Bàn thử tự do", tint: 2, next: true });
  } else if (!s.job && s.part === "res") {
    list.push({ id: "ohm-down", kind: "note", text: "R nhỏ hơn", tint: 3, off: s.ohm === OHMS[0] }, { id: "ohm-up", kind: "note", text: "R lớn hơn", tint: 0, off: s.ohm === OHMS.at(-1) });
  }
  const L = g.lower, two = list.length === 4 || list.length === 2;
  const cols = g.small ? (two ? 2 : 1) : list.length;
  const rows = Math.ceil(list.length / Math.max(1, cols));
  const bh = g.small ? 24 : 42, bg = g.small ? 2.5 : 8;
  const bw = (L.w - (cols - 1) * bg) / Math.max(1, cols);
  list.forEach((b, i) => out.push({ ...b, x: L.x + (i % cols) * (bw + bg), y: L.y + L.h - (rows - Math.floor(i / cols)) * (bh + bg) + bg, w: bw, h: bh }));
  if (s.notes.length > 1) { const w = g.small ? 50 : 84; out.push({ id: "tear", kind: "tear", x: g.paper.x + g.paper.w - w - (g.small ? 2 : 8), y: g.paper.y + (g.small ? 1 : 7), w, h: g.small ? 14 : 24 }); }
  if (s.job === 4) out.push({ id: "switch", kind: "switch", ...g.swich });
  return out;
}
const inside = (b, p, pad = 0) => p.x >= b.x - pad && p.x <= b.x + b.w + pad && p.y >= b.y - pad && p.y <= b.y + b.h + pad;

/** Where the two clips are: { x, y } of the jaw tip and the direction they point in. */
function clipAt(s, g, who) {
  const d = s._drag;
  if (d?.what === who && d.moved) {
    const left = d.x + d.ox < g.cx;
    return { x: d.x + d.ox, y: d.y + d.oy, a: left ? 0 : Math.PI };
  }
  const e = ease(clamp(s._swap ?? (s.flip ? 1 : 0), 0, 1)); // 0 = red clip on end 1 (left)
  const t = who === "red" ? e : 1 - e;
  const side = who === "red" ? -1 : 1;
  return { x: g.cx + mix(-LEG, LEG, t) * g.k, y: g.cy + side * Math.sin(Math.PI * t) * 34 * g.k, a: side * Math.PI * t * -1 };
}
const clipTail = (c, g) => ({ x: c.x - Math.cos(c.a) * CLIP * g.k, y: c.y - Math.sin(c.a) * CLIP * g.k });

const bez = (p0, p1, p2, p3, n = 16) => Array.from({ length: n + 1 }, (_, i) => {
  const t = i / n, q = 1 - t;
  return [0, 1].map(d => q ** 3 * p0[d] + 3 * q * q * t * p1[d] + 3 * q * t * t * p2[d] + t ** 3 * p3[d]);
});
/** A lead from its post on the supply, through or past the ammeter, to its clip. */
function leadPath(s, g, side) {
  const c = clipAt(s, g, side === "before" ? "red" : "black"), tail = clipTail(c, g);
  const holds = s.side === side && !(s._drag?.what === "meter" && s._drag.moved);
  const edge = side === "before" ? g.mat.x + (g.small ? 5 : 14) : g.mat.x + g.mat.w - (g.small ? 5 : 14);
  const post = g.posts[side], q = g.slot[side];
  const x = holds ? q.x : edge;
  const y1 = q.y + g.mh / 2, y0 = q.y - g.mh / 2;
  const reach = 46 * g.k;
  return [
    ...bez([post.x, post.y], [post.x, post.y - (g.small ? 8 : 22)], [x, y1 + (g.small ? 8 : 18)], [x, y1], 10),
    ...bez([x, y1], [x, q.y], [x, q.y], [x, y0], 4).slice(1),
    ...bez([x, y0], [mix(x, tail.x - Math.cos(c.a) * reach, 0.35), mix(y0, tail.y, 0.5)], [tail.x - Math.cos(c.a) * reach, tail.y - Math.sin(c.a) * reach], [tail.x, tail.y], 16).slice(1),
  ];
}
/** The conductor inside the part, from end 1 to end 2, in the part's own units. */
function innerPath(p) {
  if (p === "wire") return [[-LEG, 0], [-66, 0], ...Array.from({ length: 13 }, (_, i) => [-60 + i * 10, i % 2 ? 8 : -8]), [66, 0], [LEG, 0]];
  if (p === "lamp") return [[-LEG, 0], [-30, 0], ...Array.from({ length: 9 }, (_, i) => [-24 + i * 6, i % 2 ? 6 : -6]), [30, 0], [LEG, 0]];
  return [[-LEG, 0], [LEG, 0]];
}

function walk(pts, gap, phase, visit) {
  let d = phase * gap;
  for (let i = 1; i < pts.length; i++) {
    const [ax, ay] = pts[i - 1], [bx, by] = pts[i];
    const len = Math.hypot(bx - ax, by - ay);
    for (; d < len; d += gap) visit(ax + ((bx - ax) * d) / len, ay + ((by - ay) * d) / len);
    d -= len;
  }
}
const lengthOf = pts => pts.reduce((sum, p, i) => (i ? sum + Math.hypot(p[0] - pts[i - 1][0], p[1] - pts[i - 1][1]) : 0), 0);

// ---------- the learner's hands ----------
const lifted = s => !!s._drag?.moved && ["red", "black", "meter", "part"].includes(s._drag.what);
const now = s => live(s, lifted(s));

// A state from the host is shown as it is: nothing moves in, nothing is reported.
function wake(s) {
  if (s._clock !== undefined) return;
  const q = live(s);
  Object.assign(s, { _clock: 0, _phase: 0, _needle: Math.abs(q.i) / fullScale(s), _pen: { u: q.u, i: readI(s, q.i) }, _knob: s.voltage, _swap: s.flip ? 1 : 0, _side: s.side === "before" ? 0 : 1, _full: fullScale(s), _quad: quads(s) ? 1 : 0, _heat: null, _warm: s.solved && s.job === 4 ? 1 : 0, _hatch: s.solved && s.job === 4 ? 1 : 0, _glow: glowOf(s, q), _born: {}, _fired: {}, _bite: 1 });
}
const showsCurve = s => s.curve && (!s.job || s.solved);
const quads = s => showsCurve(s) || s.flip || s.notes.some(n => n.u < 0);
const glowOf = (s, q) => (s.part === "lamp" ? q.P / (LAMP.U * LAMP.I) : s.part === "led" ? q.P / 0.24 : 0); // brightness follows the power

const variantOf = s => ({ 3: s.pair, 4: s.order, 5: s.box })[s.job] ?? 0;
function report(s, api, r) {
  const id = `${s.job}-${variantOf(s)}`;
  if (r.hit && !s._fired[`${id}-hit`]) { s._fired[`${id}-hit`] = true; api.emit("prediction-correct", { job: s.job }, "goal"); }
  if (!r.solved) return;
  s._party = 0;
  if (!s._fired[id]) { s._fired[id] = true; api.emit("job-done", { job: s.job, variant: variantOf(s) }, "goal"); }
}
function tellPoint(s, api, n) {
  const i = readI(s, currentOf(s, n.p, n.u, n.r));
  s._born[keyOf(n)] = s._clock;
  api.emit("measure", { voltage: n.u, current: i, ratio: i ? n.u / i : 0 }, "result");
}
/** After any change by hand or by panel: the pen marks the point, then the job sheet is judged. */
function settle(s, api) {
  wake(s);
  const n = note(s);
  if (n) tellPoint(s, api, n);
  report(s, api, advance(s));
  api.sync();
}
const param = (s, api, key) => api.emit("param", { key, value: s[key] }, "param");

function toJob(s, job) {
  wake(s);
  startJob(s, job);
  s._heat = null; s._hatch = 0; s._party = null; s._born = {}; s._toast = null; s._fly = null; s._bite = 0;
}
function take(s, api, value) {
  wake(s);
  const kind = phase(s);
  const list = options(s);
  const r = choose(s, value);
  if (!r) return;
  const nth = list.findIndex(o => o.value === value) + 1;
  if (kind === "guess") api.emit("guessed", { job: s.job, choice: nth }, "action");
  else api.emit("answered", { job: s.job, choice: nth, correct: r.correct ? 1 : 0 }, "result");
  if (r.kind === "answer" && !r.correct) s._shake = 1;
  report(s, api, r);
  api.sync();
}
function attach(s, api, p, r, from) {
  wake(s);
  if (!clip(s, p, r)) return false;
  s._heat = null; s._hatch = 0; s._bite = 0;
  if (from) s._fly = { ...from, t: 0 };
  api.emit("clipped", { ohms: fixedR(s, p, r) && !hidesR(s, p) && p !== "box" ? fixedR(s, p, r) : 0, in: p === "none" ? 0 : 1 }, "action");
  settle(s, api);
  return true;
}
function reverse(s, api) {
  api.emit("reversed", { flipped: s.flip ? 1 : 0 }, "action");
  settle(s, api);
}
function meterMoved(s, api) {
  api.emit("ammeter-moved", { side: s.side === "before" ? 0 : 1 }, "action");
  settle(s, api);
}
function powerOn(s, api) {
  wake(s);
  if (!canSwitch(s)) return;
  s.on = true;
  s._heat = 0;
  s.last = "none";
  api.sync();
}
function powerOff(s, api) { s.on = false; s._heat = null; api.sync(); }
function endTrial(s, api) {
  s._heat = null;
  const before = s.notes.length;
  const t = finishTrial(s);
  if (s.notes.length > before) tellPoint(s, api, s.notes.at(-1));
  api.emit("heater-tested", { voltage: s.voltage, resistance: s.wire, current: t.I, needed: t.need, outcome: ["right", "cold", "hot", "burnt"].indexOf(t.outcome) }, "result");
  if (t.outcome === "burnt") s._smoke = 0;
  if (t.outcome !== "right") s._shake = 1;
  report(s, api, { solved: t.outcome === "right", hit: false });
  api.sync();
}
function freshPaper(s, api) { wake(s); tearPaper(s); s._born = {}; api.emit("paper-cleared", {}, "action"); const n = note(s); if (n) s._born[keyOf(n)] = s._clock; api.sync(); }
function stepOhm(s, api, by) {
  if (setOhm(s, OHMS[clamp(OHMS.indexOf(s.ohm) + by, 0, OHMS.length - 1)])) { settle(s, api); param(s, api, "ohm"); }
}
function press(s, api, b) {
  if (b.kind === "tag") { toJob(s, b.job); api.sync(); param(s, api, "job"); }
  else if (b.value) take(s, api, b.value);
  else if (b.id === "next") { toJob(s, s.job < 6 ? s.job + 1 : 0); api.sync(); param(s, api, "job"); }
  else if (b.id === "variant") another(s, api);
  else if (b.id === "tear") freshPaper(s, api);
  else if (b.id === "ohm-up") stepOhm(s, api, 1);
  else if (b.id === "ohm-down") stepOhm(s, api, -1);
  else if (b.id === "switch") { if (s._heat !== null) powerOff(s, api); else if (canSwitch(s)) powerOn(s, api); else toast(s, s.burnt ? "Dây đứt rồi, kẹp cuộn mới đã" : s.solved ? "Trứng nở rồi, xong việc!" : "Kẹp cuộn dây vào đã"); }
}
function another(s, api) {
  wake(s);
  toJob(s, s.job);
  nextVariant(s);
  api.sync();
  api.emit("variant-changed", { job: s.job, variant: variantOf(s) }, "action");
}
const toast = (s, text) => { s._toast = { text, t: 2.4 }; };

/** What lies under the pointer, small things first. */
function grab(s, g, p) {
  const r = g.small ? 21 : 34;
  const clips = ["red", "black"].map(who => { const c = clipAt(s, g, who), t = clipTail(c, g); return { what: who, d: Math.hypot(p.x - mix(c.x, t.x, 0.55), p.y - mix(c.y, t.y, 0.55)) }; }).sort((a, b) => a.d - b.d);
  if (s.part !== "none" && clips[0].d < r) return { what: clips[0].what };
  const q = g.slot[s.side];
  if (Math.abs(p.x - q.x) < g.mw / 2 + 2 && Math.abs(p.y - q.y) < g.mh / 2 + 2) return { what: "meter" };
  if (Math.hypot(p.x - g.knob.x, p.y - g.knob.y) < g.knob.ring * 1.22) return { what: "knob" };
  if (s.part !== "none" && !traySealed(s) && Math.abs(p.x - g.cx) < 66 * g.k && Math.abs(p.y - g.cy) < 52 * g.k + 4) return { what: "part", p: s.part, r: variantR(s) };
  const c = cells(s, g).parts.find(b => inside(b, p));
  if (c && !(c.p === s.part && c.r === variantR(s) && !s.burnt)) return { what: "new", p: c.p, r: c.r, cell: c };
  return null;
}
const nearBench = (g, p) => Math.abs(p.x - g.cx) < 150 * g.k + 14 && p.y > g.mat.y - 24 && p.y < g.cy + 92 * g.k + 10;

// ---------- the shop: wall, bench, mat, paper, parts drawer (drawn once per size) ----------
let still = null;
function backdrop(g) {
  const dpr = window.devicePixelRatio || 1;
  const key = `${g.w}x${g.h}x${dpr}`;
  if (still?.key === key) return still.canvas;
  const canvas = document.createElement("canvas");
  canvas.width = Math.round(g.w * dpr); canvas.height = Math.round(g.h * dpr);
  const ctx = canvas.getContext("2d");
  ctx.scale(dpr, dpr);
  const S = g.small, { w, h } = g;
  // wall: pegboard with tools, a window onto the street in the evening
  ctx.fillStyle = lin(ctx, 0, 0, 0, g.head, "#4a3a2c", "#33271d"); ctx.fillRect(0, 0, w, g.head);
  ctx.fillStyle = "rgba(0,0,0,.28)";
  for (let y = 9; y < g.head - 6; y += 13) for (let x = 7; x < w; x += 13) { disc(ctx, x, y, 1.1); ctx.fill(); }
  if (!S) { // the window onto the street, behind the row of job tags
    const x = w - 296, y = -8, ww = 288, hh = 90;
    ctx.save(); rr(ctx, x, y, ww, hh, 4); ctx.fillStyle = lin(ctx, 0, 0, 0, hh, "#1d2b57", "#5a3f72", "#d97b58", "#f3b36a"); ctx.fill(); ctx.clip();
    ctx.fillStyle = "#fff0c8"; disc(ctx, x + 252, 14, 7); ctx.fill();
    for (let i = 0, a = 0; a < ww; i++) {
      const bw = 20 + rnd(i, 1) * 22, top = 40 + rnd(i, 2) * 24;
      ctx.fillStyle = i % 2 ? "#221d38" : "#2b2342"; ctx.fillRect(x + a, top, bw, 60);
      ctx.fillStyle = "#ffd98a"; for (let k = 0; k < 6; k++) if (rnd(i, k + 5) > 0.45) ctx.fillRect(x + a + 4 + (k % 3) * (bw / 3.4), top + 5 + Math.floor(k / 3) * 11, 3.5, 4.5);
      a += bw;
    }
    line(ctx, "#15132a", 1.2, [[x, 34], [x + 90, 40], [x + 190, 37], [x + ww, 31]]); // power lines
    ctx.restore();
    ctx.strokeStyle = "#6b4a2c"; ctx.lineWidth = 7; rr(ctx, x, y, ww, hh, 4); ctx.stroke(); line(ctx, "#6b4a2c", 4, [[x + ww / 2, 0], [x + ww / 2, hh + y]]);
  }
  // bench
  const y0 = g.head;
  ctx.fillStyle = lin(ctx, 0, y0, 0, h, "#9a6236", "#7d4b27", "#5f371c"); ctx.fillRect(0, y0, w, h - y0);
  const plank = S ? 58 : 118;
  for (let y = y0, i = 0; y < h; y += plank, i++) {
    ctx.fillStyle = i % 2 ? "rgba(255,210,150,.05)" : "rgba(40,15,0,.07)"; ctx.fillRect(0, y, w, plank);
    ctx.fillStyle = "rgba(35,14,2,.5)"; ctx.fillRect(0, y - 1, w, 1.6);
    for (let k = 0; k < 9; k++) {
      const q = y + 6 + rnd(i, k) * (plank - 12), a = rnd(k, i) * w * 0.6;
      ctx.strokeStyle = `rgba(50,22,4,${0.1 + rnd(k, 4) * 0.13})`; ctx.lineWidth = 0.8 + rnd(k, 9);
      ctx.beginPath(); ctx.moveTo(a, q); ctx.bezierCurveTo(a + 80, q + 5 * rnd(k, 2), a + 160, q - 5, a + 180 + rnd(k, 7) * 300, q + 2); ctx.stroke();
    }
  }
  ctx.fillStyle = lin(ctx, 0, y0, 0, y0 + 16, "rgba(20,8,0,.55)", "rgba(20,8,0,0)"); ctx.fillRect(0, y0, w, 16); // the wall's shadow
  // lamplight falling from the upper left
  ctx.fillStyle = rad(ctx, w * 0.3, h * 0.36, 0, Math.max(w, h) * 0.75, "rgba(255,214,140,.42)", "rgba(255,190,110,.12)", "rgba(20,6,0,.42)"); ctx.fillRect(0, y0, w, h - y0);
  if (!S) { ctx.strokeStyle = "rgba(60,25,5,.4)"; ctx.lineWidth = 4; disc(ctx, g.paper.x - 2, g.mat.y + g.mat.h + 2, 30); ctx.stroke(); } // a coffee ring
  // soldering mat
  const M = g.mat;
  ctx.save(); cast(ctx, "rgba(20,8,0,.55)", S ? 5 : 14, S ? 2 : 6);
  ctx.fillStyle = lin(ctx, M.x, M.y, M.x + M.w, M.y + M.h, "#4b9a83", "#2f7a68", "#235f52"); rr(ctx, M.x, M.y, M.w, M.h, S ? 7 : 14); ctx.fill(); ctx.restore();
  ctx.save(); rr(ctx, M.x, M.y, M.w, M.h, S ? 7 : 14); ctx.clip();
  ctx.strokeStyle = "rgba(226,255,240,.13)"; ctx.lineWidth = 1;
  const step = S ? 13 : 24;
  ctx.beginPath(); for (let x = M.x + step; x < M.x + M.w; x += step) { ctx.moveTo(x, M.y); ctx.lineTo(x, M.y + M.h); } for (let y = M.y + step; y < M.y + M.h; y += step) { ctx.moveTo(M.x, y); ctx.lineTo(M.x + M.w, y); } ctx.stroke();
  ctx.fillStyle = rad(ctx, M.x + M.w * 0.42, M.y + M.h * 0.24, 0, M.w * 0.8, "rgba(255,240,190,.34)", "rgba(255,230,170,0)"); ctx.fillRect(M.x, M.y, M.w, M.h);
  ctx.restore();
  ctx.strokeStyle = "rgba(230,255,244,.35)"; ctx.lineWidth = S ? 1 : 1.6; rr(ctx, M.x + (S ? 2 : 5), M.y + (S ? 2 : 5), M.w - (S ? 4 : 10), M.h - (S ? 4 : 10), S ? 5 : 10); ctx.stroke();
  drawSupplyBox(ctx, g);
  // notebook page
  const P = g.paper;
  ctx.save(); cast(ctx, "rgba(20,8,0,.55)", S ? 5 : 14, S ? 2 : 6); ctx.fillStyle = "#efe2c4"; rr(ctx, P.x + (S ? 1 : 3), P.y + (S ? 1 : 3), P.w, P.h, 4); ctx.fill(); ctx.restore();
  ctx.fillStyle = lin(ctx, P.x, P.y, P.x + P.w, P.y + P.h, "#fffdf5", "#fbf1da"); rr(ctx, P.x, P.y, P.w, P.h, 4); ctx.fill();
  for (let x = P.x + (S ? 9 : 20); x < P.x + P.w - 6 && !S; x += 24) { ctx.fillStyle = "#6b4424"; disc(ctx, x, P.y + 1, 3.4); ctx.fill(); line(ctx, "#c9ced6", 2, [[x, P.y + 2], [x + 1, P.y - 7]]); }
  // parts drawer
  const B = g.box;
  ctx.save(); cast(ctx, "rgba(15,5,0,.6)", S ? 4 : 12, S ? 2 : 5); ctx.fillStyle = "#4b2c16"; rr(ctx, B.x, B.y, B.w, B.h, S ? 5 : 10); ctx.fill(); ctx.restore();
  ctx.fillStyle = lin(ctx, 0, B.y, 0, B.y + B.h, "#2f1a0c", "#55341c"); rr(ctx, B.x + (S ? 2 : 6), B.y + (S ? 2 : 6), B.w - (S ? 4 : 12), B.h - (S ? 4 : 12), S ? 4 : 7); ctx.fill();
  still = { key, canvas };
  return canvas;
}

/** The fixed face of the supply; the knob turns on top of it. */
function drawSupplyBox(ctx, g) {
  const b = g.supply, S = g.small, K = g.knob;
  ctx.save(); cast(ctx, "rgba(5,25,20,.6)", S ? 4 : 12, S ? 2 : 5);
  ctx.fillStyle = "#b9501f"; rr(ctx, b.x, b.y, b.w, b.h, S ? 7 : 14); ctx.fill(); ctx.restore();
  const q = S ? 3 : 7;
  ctx.fillStyle = lin(ctx, b.x, b.y, b.x, b.y + b.h, "#fff3d8", "#ecd5a8"); rr(ctx, b.x + q, b.y + q, b.w - 2 * q, b.h - 2 * q, S ? 5 : 9); ctx.fill();
  ctx.fillStyle = "#8b6b45"; for (const [i, j] of [[0, 1], [1, 1]]) { if (S && i) continue; disc(ctx, b.x + (i ? b.w - q * 2 : q * 2) + (S ? 1 : 0), b.y + (j ? b.h - q * 2 : q * 2), S ? 1.6 : 3); ctx.fill(); }
  if (!S) { txt(ctx, "NGUỒN ĐIỆN", b.x + 22, b.y + b.h - 47, { size: 12, weight: 800, color: "#8a4a1e" }); txt(ctx, "0 – 12 V", b.x + 22, b.y + b.h - 30, { size: 12, weight: 700, color: "#8a4a1e" }); }
  // dial
  for (let u = 0; u <= U_MAX; u += U_STEP) {
    const a = knobAngle(u) - Math.PI / 2, big = u % 2 === 0, r0 = K.ring * 0.86, r1 = K.ring * (big ? 1 : 0.94);
    if (S && u % 1) continue;
    line(ctx, "#6d4a28", big ? (S ? 1.2 : 2) : 1, [[K.x + Math.cos(a) * r0, K.y + Math.sin(a) * r0], [K.x + Math.cos(a) * r1, K.y + Math.sin(a) * r1]]);
    if (big) txt(ctx, String(u), K.x + Math.cos(a) * K.ring * (S ? 1.17 : 1.16), K.y + Math.sin(a) * K.ring * (S ? 1.17 : 1.16), { size: S ? 8.5 : 14, weight: 800, color: "#5a3a1c", align: "center" });
  }
  for (const [side, color, sign] of [["before", RED, "+"], ["after", LEAD, "−"]]) {
    const p = g.posts[side], r = S ? 6.5 : 13;
    ctx.fillStyle = "rgba(90,50,20,.3)"; disc(ctx, p.x, p.y + 1.5, r * 1.25); ctx.fill();
    ctx.fillStyle = color; disc(ctx, p.x, p.y, r); ctx.fill();
    ctx.fillStyle = "rgba(255,255,255,.22)"; disc(ctx, p.x - r * 0.25, p.y - r * 0.3, r * 0.5); ctx.fill();
    txt(ctx, sign, p.x + (side === "before" ? -1 : 1) * r * (S ? 1.9 : 2), p.y + 0.5, { size: S ? 13 : 24, weight: 800, color, align: "center" });
  }
}

function drawKnob(ctx, s, g, clock) {
  const K = g.knob, S = g.small, locked = knobLocked(s);
  const hot = s._hover === "knob" || s._drag?.what === "knob";
  const u = s._knob, a = knobAngle(u);
  ctx.lineCap = "round"; ctx.lineWidth = S ? 2.6 : 5;
  ctx.strokeStyle = "rgba(120,80,40,.25)"; ctx.beginPath(); ctx.arc(K.x, K.y, K.ring * 0.8, -DIAL - Math.PI / 2, DIAL - Math.PI / 2); ctx.stroke();
  if (u > 0.02) { ctx.strokeStyle = "#e8641b"; ctx.beginPath(); ctx.arc(K.x, K.y, K.ring * 0.8, -DIAL - Math.PI / 2, a - Math.PI / 2); ctx.stroke(); }
  ctx.save(); ctx.translate(K.x, K.y);
  ctx.save(); cast(ctx, "rgba(40,20,5,.55)", hot ? (S ? 8 : 16) : S ? 4 : 9, hot ? (S ? 3 : 7) : S ? 2 : 4);
  ctx.fillStyle = "#26282f"; disc(ctx, 0, 0, K.r); ctx.fill(); ctx.restore();
  ctx.rotate(a);
  ctx.fillStyle = "#3a3d47"; // grips
  for (let i = 0; i < 18; i++) { ctx.save(); ctx.rotate((i * TAU) / 18); rr(ctx, -K.r * 0.075, -K.r, K.r * 0.15, K.r * 0.2, 1.5); ctx.fill(); ctx.restore(); }
  ctx.rotate(-a); ctx.fillStyle = lin(ctx, -K.r, -K.r, K.r, K.r, "#6b707e", "#2b2e37"); disc(ctx, 0, 0, K.r * 0.8); ctx.fill(); ctx.rotate(a);
  ctx.fillStyle = "#ffd24a"; rr(ctx, -K.r * 0.06, -K.r * 0.97, K.r * 0.12, K.r * 0.34, 2); ctx.fill();
  ctx.restore();
  ctx.fillStyle = lin(ctx, 0, K.y - K.r * 0.6, 0, K.y + K.r * 0.6, "#17181d", "#2c2f38"); disc(ctx, K.x, K.y, K.r * 0.6); ctx.fill();
  fit(ctx, `${num(s.voltage, 1)} V`, K.x, K.y + 0.5, K.r * 1.08, { size: S ? 13 : 21, weight: 800, color: "#ffd98a", align: "center" });
  if (locked && s.job === 4 && orderOf(s).U) { // masking tape over the knob
    ctx.save(); ctx.translate(K.x, K.y + K.r * 0.82); ctx.rotate(-0.05); ctx.fillStyle = "rgba(247,232,180,.95)"; const w = S ? 50 : 92, h = S ? 11 : 20; ctx.fillRect(-w / 2, -h / 2, w, h);
    txt(ctx, `giữ ${num(orderOf(s).U)} V`, 0, 0.5, { size: S ? 8.5 : 13, weight: 800, color: "#7a3f12", align: "center" }); ctx.restore();
  }
  // where to turn it, until the learner has
  if (!locked && !s._turned && s._drag?.what !== "knob" && phase(s) !== "guess") {
    const q = clock % 2, r = K.r + (S ? 4 : 8), a0 = a - Math.PI / 2 + 0.25;
    if (s.voltage < U_MAX) { ctx.globalAlpha = 0.9 * Math.sin((Math.PI * q) / 2); const a1 = a0 + 0.3 + q * 0.35; ctx.strokeStyle = "#1c7a4a"; ctx.lineWidth = S ? 2.4 : 4; ctx.beginPath(); ctx.arc(K.x, K.y, r, a0, a1); ctx.stroke();
      ctx.save(); ctx.translate(K.x + Math.cos(a1) * r, K.y + Math.sin(a1) * r); ctx.rotate(a1 + Math.PI / 2); ctx.fillStyle = "#1c7a4a"; const z = S ? 4 : 7; ctx.beginPath(); ctx.moveTo(z * 1.3, 0); ctx.lineTo(-z * 0.4, -z); ctx.lineTo(-z * 0.4, z); ctx.closePath(); ctx.fill(); ctx.restore(); ctx.globalAlpha = 1; }
  }
}

function drawSwitch(ctx, s, b, S) {
  const heat = s._heat !== null, on = s.on || heat, ready = canSwitch(s) || heat;
  ctx.save(); cast(ctx, "rgba(60,20,0,.5)", S ? 3 : 7, on ? 1 : S ? 2 : 4);
  ctx.fillStyle = on ? "#1c7a4a" : ready ? "#d5372f" : "#a58f78"; rr(ctx, b.x, b.y, b.w, b.h, S ? 5 : 9); ctx.fill(); ctx.restore();
  ctx.fillStyle = "rgba(255,255,255,.2)"; rr(ctx, b.x + 2, b.y + 2, b.w - 4, b.h * 0.42, S ? 4 : 7); ctx.fill();
  fit(ctx, on ? "Đang chạy" : "Bật điện", b.x + b.w / 2, b.y + b.h / 2 + 0.5, b.w - 6, { size: S ? 9 : 15, weight: 800, color: "#fff", align: "center" });
}

// ---------- the ammeter ----------
const TICKS = full => (Math.abs(full - 0.8) < 1e-9 ? 4 : 3);
function drawMeter(ctx, s, g, x, y, q, float) {
  const w = g.mw, h = g.mh, S = g.small, full = fullScale(s);
  ctx.save(); cast(ctx, "rgba(5,20,16,.6)", float ? 18 : S ? 4 : 10, float ? 9 : S ? 2 : 4);
  ctx.fillStyle = "#1d1f26"; rr(ctx, x - w / 2, y - h / 2, w, h, S ? 6 : 12); ctx.fill(); ctx.restore();
  if (s._hover === "meter" || float || (s.job === 2 && !s.solved && s.guess !== "none")) { ctx.strokeStyle = "#ffd24a"; ctx.lineWidth = S ? 1.6 : 3; rr(ctx, x - w / 2, y - h / 2, w, h, S ? 6 : 12); ctx.stroke(); }
  const fx = x - w / 2 + (S ? 4 : 8), fy = y - h / 2 + (S ? 4 : 8), fw = w - (S ? 8 : 16), fh = h * (S ? 0.6 : 0.66);
  ctx.save(); rr(ctx, fx, fy, fw, fh, S ? 4 : 7); ctx.fillStyle = lin(ctx, 0, fy, 0, fy + fh, "#fffbea", "#f3e6c2"); ctx.fill(); ctx.clip();
  const ox = x, oy = fy + fh + (S ? 6 : 10), R = fh + (S ? -4 : -8), span = Math.min(0.98, Math.asin(Math.min(0.97, (fw / 2 - (S ? 4 : 9)) / R)));
  const at = (f, r) => { const a = -Math.PI / 2 - span + 2 * span * f; return [ox + Math.cos(a) * r, oy + Math.sin(a) * r]; };
  const n = TICKS(full), sub = s.job === 5 ? 10 : S ? 2 : 5;
  for (let i = 0; i <= n * sub; i++) {
    const f = i / (n * sub), big = i % sub === 0;
    line(ctx, "#3a2c1c", big ? (S ? 1.1 : 2) : S ? 0.5 : 1, [at(f, R), at(f, R - (big ? (S ? 5 : 10) : S ? 3 : 5))]);
    if (big && (!S || i === 0 || i === n * sub)) { const [a, b] = at(f, R - (S ? 11 : 18)); txt(ctx, amps((full * i) / (n * sub), full).value, a + (S ? (i ? -3 : 2) : 0), b, { size: S ? 7.5 : 11, weight: 700, color: "#4a3722", align: "center" }); }
  }
  txt(ctx, amps(full, full).unit, fx + (S ? 4 : 9), fy + (S ? 6 : 13), { size: S ? 8.5 : 15, weight: 800, color: "#8a5a2a" });
  const f = clamp(s._needle, -0.03, 1.05);
  line(ctx, "#c9281f", S ? 1.3 : 2.4, [at(f, R * 0.12), at(f, R - (S ? 2 : 4))]);
  ctx.restore();
  ctx.fillStyle = "#3a3d47"; disc(ctx, ox, fy + fh, S ? 3.4 : 7); ctx.fill();
  const read = amps(Math.abs(readI(s, q.i)), full);
  const over = Math.abs(q.i) > full + 1e-9;
  fit(ctx, over ? "quá thang đo" : `I ${s.job === 5 ? "≈" : read.eq} ${read.text}`, x, (fy + fh + y + h / 2) / 2 + (S ? 0.8 : 1), w - (S ? 8 : 18), { size: S ? 12 : 18, weight: 800, color: over ? "#ff9a7a" : "#ffe2a0", align: "center" });
}

// ---------- the parts, in their own units: ends at ±108, current along y = 0 ----------
const legs = (ctx, a) => { for (const k of [-1, 1]) { line(ctx, "#8d929c", 6, [[k * a, 0], [k * LEG, 0]]); line(ctx, "#dfe3ea", 2.4, [[k * a, -1.4], [k * LEG, -1.4]]); } };
const channel = (ctx, a, h = 17) => { ctx.fillStyle = "rgba(38,26,18,.88)"; rr(ctx, -a, -h / 2, 2 * a, h, h / 2); ctx.fill(); };

function drawResistor(ctx, name, tone, size) {
  legs(ctx, 64);
  ctx.save(); cast(ctx, "rgba(10,20,15,.45)", 8, 4); ctx.fillStyle = lin(ctx, 0, -40, 0, 20, ...tone); rr(ctx, -68, -40, 136, 60, 7); ctx.fill(); ctx.restore();
  ctx.fillStyle = "rgba(255,255,255,.4)"; rr(ctx, -64, -37, 128, 5, 2.5); ctx.fill();
  channel(ctx, 60);
  fit(ctx, name, 0, -22.5, 122, { size, weight: 800, color: "#33261a", align: "center" });
}
const TONES = { plain: ["#fbf6ea", "#e6dac0", "#cdbd9b"], a: ["#ffb3a6", "#ef7f70", "#d35f52"], b: ["#a9d8f7", "#74b4e4", "#4f92c8"] };

function drawBulb(ctx, glow, T) {
  const lit = clamp(glow, 0, 1.2), r = 47;
  const hue = clamp((T - 600) / 2100, 0, 1), color = `rgb(255,${Math.round(mix(70, 232, hue))},${Math.round(mix(20, 170, hue))})`;
  legs(ctx, 40);
  ctx.fillStyle = "#6d4a2a"; rr(ctx, -52, 20, 104, 24, 6); ctx.fill(); ctx.fillStyle = "#8a6038"; rr(ctx, -52, 20, 104, 8, 4); ctx.fill();
  ctx.fillStyle = lin(ctx, -16, 0, 16, 0, "#8d8f97", "#e4e6ea", "#7b7d86"); rr(ctx, -17, 12, 34, 20, 4); ctx.fill();
  ctx.fillStyle = lit > 0.02 ? rad(ctx, 0, -8, 2, r, `rgba(255,250,215,${0.35 + 0.6 * lit})`, `rgba(255,214,120,${0.25 + 0.45 * lit})`) : "rgba(225,240,245,.5)";
  disc(ctx, 0, -10, r); ctx.fill(); ctx.strokeStyle = "rgba(255,255,255,.75)"; ctx.lineWidth = 2; ctx.stroke();
  ctx.strokeStyle = "rgba(255,255,255,.75)"; ctx.lineWidth = 4; ctx.beginPath(); ctx.arc(0, -10, r - 8, Math.PI * 1.08, Math.PI * 1.36); ctx.stroke();
  line(ctx, "#7d828c", 2.4, [[-40, 0], [-30, 0]]); line(ctx, "#7d828c", 2.4, [[30, 0], [40, 0]]);
  if (T > 640) { ctx.save(); ctx.shadowColor = color; ctx.shadowBlur = 8 + 14 * lit; line(ctx, color, 5, innerPath("lamp").slice(1, -1)); ctx.restore(); }
  else line(ctx, "#5b5146", 4, innerPath("lamp").slice(1, -1));
}
function drawLed(ctx, glow) {
  legs(ctx, 40);
  ctx.save(); cast(ctx, "rgba(10,20,15,.45)", 8, 4); ctx.fillStyle = lin(ctx, 0, -42, 0, 42, "#f1f3f6", "#9da3ad"); disc(ctx, 0, 0, 44); ctx.fill(); ctx.restore();
  ctx.fillStyle = rad(ctx, -6, -8, 2, 36, glow > 0.02 ? `rgba(255,${Math.round(230 * glow)},${Math.round(210 * glow)},1)` : "#a34a4a", glow > 0.02 ? "#ff2b2b" : "#6b1f22"); disc(ctx, 0, 0, 34); ctx.fill();
  ctx.fillStyle = "rgba(255,255,255,.92)"; ctx.beginPath(); ctx.moveTo(-15, -13); ctx.lineTo(9, 0); ctx.lineTo(-15, 13); ctx.closePath(); ctx.fill(); line(ctx, "rgba(255,255,255,.92)", 4, [[11, -13], [11, 13]]);
}
function drawBox(ctx, open, name) {
  legs(ctx, 60);
  ctx.save(); cast(ctx, "rgba(10,20,15,.5)", 8, 4); ctx.fillStyle = "#3c2a5e"; rr(ctx, -66, -44, 132, 74, 8); ctx.fill(); ctx.restore();
  if (open > 0.01) { ctx.save(); ctx.translate(0, 0); ctx.scale(0.86, 0.92); drawResistor(ctx, name, TONES.plain, 27); ctx.restore(); }
  ctx.save(); ctx.translate(0, -open * 58); ctx.rotate(-open * 0.16); ctx.globalAlpha *= 1 - open;
  ctx.fillStyle = lin(ctx, 0, -44, 0, 30, "#8d6bd0", "#5a3d9c"); rr(ctx, -66, -44, 132, 74, 8); ctx.fill();
  ctx.strokeStyle = "rgba(255,255,255,.35)"; ctx.lineWidth = 2; rr(ctx, -60, -38, 120, 62, 5); ctx.stroke();
  for (const [x, y] of [[-54, -32], [54, -32], [-54, 18], [54, 18]]) { ctx.fillStyle = "#d9c9ff"; disc(ctx, x, y, 3); ctx.fill(); }
  txt(ctx, "?", 0, -6, { size: 50, weight: 800, color: "#ffe17a", align: "center" });
  ctx.restore();
}
function drawSpool(ctx, name, size) {
  legs(ctx, 50);
  ctx.fillStyle = lin(ctx, 0, -30, 0, 30, "#e08a4a", "#a85422"); rr(ctx, -44, -24, 88, 48, 6); ctx.fill();
  for (let i = -38; i <= 38; i += 7) line(ctx, "rgba(90,35,10,.55)", 1.8, [[i, -23], [i + 3, 23]]);
  for (const k of [-1, 1]) { ctx.fillStyle = "#c79b62"; rr(ctx, k * 50 - 8, -33, 16, 66, 5); ctx.fill(); }
  ctx.fillStyle = "#fffbe8"; rr(ctx, -40, -16, 80, 32, 5); ctx.fill();
  fit(ctx, name, 0, 1, 74, { size, weight: 800, color: "#7a2f0c", align: "center" });
}
const EGG = [["#f6dcc0", "#d9ab82"], ["#dfeef0", "#9fc4c9"], ["#f3ead2", "#b9a274"], ["#ffffff", "#c9ccd2"]];
/** The little incubator of job 4: heating wire below, three eggs above. */
function drawNest(ctx, s, g, clock) {
  const o = orderOf(s), warm = s._warm, S = g.small;
  legs(ctx, 78);
  ctx.save(); cast(ctx, "rgba(10,20,15,.5)", 9, 4); ctx.fillStyle = lin(ctx, 0, -70, 0, 26, "#f2c98f", "#c98f4c"); rr(ctx, -84, -66, 168, 92, 12); ctx.fill(); ctx.restore();
  ctx.fillStyle = `rgb(${Math.round(mix(74, 150, clamp(warm, 0, 1)))},${Math.round(mix(48, 62, clamp(warm, 0, 1)))},34)`; rr(ctx, -76, -59, 152, 78, 9); ctx.fill();
  const path = innerPath("wire").slice(1, -1);
  if (s.part === "wire") {
    const c = warm > 1.55 ? "#fff2c0" : `rgb(255,${Math.round(mix(110, 190, clamp(warm - 0.4, 0, 1)))},${Math.round(60 * clamp(warm, 0, 1))})`;
    ctx.save(); if (warm > 0.05) { ctx.shadowColor = "#ff7a2a"; ctx.shadowBlur = 18 * clamp(warm, 0, 1.6); }
    const color = warm > 0.05 ? c : "#b9aca0";
    if (s.burnt) { line(ctx, "#3a322d", 4, path.slice(0, 6)); line(ctx, "#3a322d", 4, path.slice(9)); ctx.shadowBlur = 0; } else line(ctx, color, 4, path);
    ctx.restore();
  } else line(ctx, "rgba(255,240,210,.6)", 2, [[-66, 0], [66, 0]], [6, 6]);
  ctx.fillStyle = "#e8c678"; rr(ctx, -70, -17, 140, 7, 3); ctx.fill(); // straw
  for (let i = 0; i < 16; i++) line(ctx, i % 2 ? "#c79a45" : "#f7dd9a", 1.8, [[-68 + i * 9, -11], [-63 + i * 9 + rnd(i, 3) * 6, -19 - rnd(i, 5) * 5]]);
  const cold = s.last === "cold", hot = s.last === "hot" || s.last === "burnt";
  for (let i = 0; i < 3; i++) {
    const x = (i - 1) * 42, hatch = ease(clamp(s._hatch * 1.6 - i * 0.3, 0, 1));
    ctx.save(); ctx.translate(x + (cold ? Math.sin(clock * 30 + i) * 0.8 : 0), -18); ctx.rotate(hatch > 0 && hatch < 1 ? Math.sin(clock * 24 + i) * 0.12 : (i - 1) * 0.06);
    if (hatch > 0.5) drawChick(ctx, clock + i, o);
    ctx.fillStyle = lin(ctx, 0, -40, 0, 4, ...(hot ? ["#ffc3a8", "#d9775a"] : cold ? ["#e2f0fb", "#9dbfdd"] : EGG[s.order - 1]));
    if (hatch > 0.5) { ctx.beginPath(); ctx.moveTo(-15, -14); for (let k = 1; k <= 6; k++) ctx.lineTo(-15 + k * 5, -14 + (k % 2 ? -6 : 1)); ctx.ellipse(0, -13, 15, 16, 0, 0, Math.PI); ctx.closePath(); ctx.fill(); }
    else {
      ctx.beginPath(); ctx.moveTo(-15, -13); ctx.bezierCurveTo(-15, -46, 15, -46, 15, -13); ctx.bezierCurveTo(15, 7, -15, 7, -15, -13); ctx.fill();
      ctx.fillStyle = "rgba(255,255,255,.55)"; disc(ctx, -5, -25, 3, 6); ctx.fill();
      if (s.order === 3) { ctx.fillStyle = "rgba(80,55,30,.6)"; for (let k = 0; k < 7; k++) { disc(ctx, (rnd(k, i) - 0.5) * 20, -30 + rnd(i, k) * 26, 1.8); ctx.fill(); } }
      if (hatch > 0.05) line(ctx, "#5a4030", 1.6, [[-12, -18], [-5, -14], [0, -20], [6, -14], [12, -19]]);
    }
    ctx.restore();
  }
  if (!S && s.part === "wire") { ctx.fillStyle = "#fffbe8"; rr(ctx, -30, 23, 60, 21, 5); ctx.fill(); fit(ctx, ohms(s.wire).text, 0, 34, 54, { size: 15, weight: 800, color: "#7a2f0c", align: "center" }); }
}
function drawChick(ctx, t, o) {
  const y = -24 + Math.sin(t * 7) * 1.6;
  ctx.fillStyle = o === undefined ? "#ffd84a" : ["#ffd84a", "#f4e27a", "#d8a860", "#efe9d2"][Math.max(0, ["trứng gà", "trứng vịt", "trứng cút", "trứng ngỗng"].indexOf(o.eggs))];
  disc(ctx, 0, y, 13); ctx.fill(); disc(ctx, 0, y + 10, 14, 11); ctx.fill();
  ctx.fillStyle = "#2a2320"; for (const k of [-5, 5]) { disc(ctx, k, y - 2, 1.9); ctx.fill(); }
  ctx.fillStyle = "#f08a24"; ctx.beginPath(); ctx.moveTo(-3.5, y + 2.5); ctx.lineTo(3.5, y + 2.5); ctx.lineTo(0, y + 7.5); ctx.closePath(); ctx.fill();
}
/** A part in the mat or in a tray cell. */
function drawPart(ctx, s, p, r, g, { T = LAMP.T0, glow = 0, tray: boxed = false, clock = 0 } = {}) {
  const big = g.small ? 31 : 25;
  if (p === "wire") return boxed ? drawSpool(ctx, ohms(r).text, big) : drawNest(ctx, s, g, clock);
  if (p === "lamp") return drawBulb(ctx, glow, T);
  if (p === "led") return drawLed(ctx, glow);
  if (p === "box") return drawBox(ctx, boxed ? 0 : ease(clamp(s._lid ?? (s.solved ? 1 : 0), 0, 1)), ohms(fixedR(s, p, r)).text);
  const name = p === "a" || p === "b" ? (hidesR(s, p) ? p.toUpperCase() : `${p.toUpperCase()} = ${ohms(fixedR(s, p, r)).text}`) : p === "r1" && hidesR(s, p) ? "R₁ = ?" : ohms(fixedR(s, p, r)).text;
  drawResistor(ctx, name, TONES[p] ?? TONES.plain, big);
}

function drawClip(ctx, c, color, g, bite, hot) {
  ctx.save(); ctx.translate(c.x, c.y); ctx.rotate(c.a); ctx.scale(g.k, g.k);
  cast(ctx, "rgba(5,20,15,.55)", hot ? 14 : 6, hot ? 7 : 3);
  const gape = (1 - bite) * 0.35;
  for (const k of [-1, 1]) {
    ctx.save(); ctx.translate(-30, 0); ctx.rotate(k * (0.05 + gape));
    ctx.fillStyle = k < 0 ? "#dfe3ea" : "#a9afba"; ctx.beginPath(); ctx.moveTo(-6, k * 9); ctx.lineTo(30, k * 6); for (let i = 0; i < 5; i++) ctx.lineTo(32 - i * 6, k * (i % 2 ? 4.4 : 0.6)); ctx.lineTo(-6, 0); ctx.closePath(); ctx.fill(); ctx.restore();
  }
  ctx.shadowColor = "transparent";
  ctx.fillStyle = color === "red" ? lin(ctx, 0, -13, 0, 13, "#ff6a5e", "#b8241d") : lin(ctx, 0, -13, 0, 13, "#5b6272", "#15181f");
  rr(ctx, -CLIP - 2, -12.5, 36, 25, 9); ctx.fill();
  ctx.fillStyle = "rgba(255,255,255,.28)"; rr(ctx, -CLIP + 3, -9, 25, 5, 2.5); ctx.fill();
  if (hot) { ctx.strokeStyle = "#ffe17a"; ctx.lineWidth = 3; rr(ctx, -CLIP - 4, -15, 40, 30, 11); ctx.stroke(); }
  ctx.restore();
}

function electron(ctx, x, y, r) {
  ctx.fillStyle = "#0c3c66"; disc(ctx, x, y, r + (r > 3 ? 1.3 : 0.9)); ctx.fill();
  ctx.fillStyle = "#8fdcff"; disc(ctx, x, y, r); ctx.fill();
  ctx.fillStyle = "#0c3c66"; ctx.fillRect(x - r * 0.55, y - r * 0.17, r * 1.1, Math.max(0.9, r * 0.34));
}

/** The electrons' whole way round: − post, black clip, part, red clip, + post. */
function drawCharges(ctx, s, g, where) {
  const black = leadPath(s, g, "after"), red = leadPath(s, g, "before");
  const cb = clipAt(s, g, "black"), cr = clipAt(s, g, "red");
  const inner = innerPath(s.part).map(([x, y]) => [g.cx + x * g.k, g.cy + y * g.k]);
  const legsOn = s.part !== "none" && s._swap % 1 === 0 && !["red", "black", "part"].includes(s._drag?.moved && s._drag.what);
  // with a clip off the part the way is cut in two: nothing is drawn across the gap
  const parts = legsOn
    ? [[...black, [cb.x, cb.y], ...(s.flip ? inner : [...inner].reverse()), [cr.x, cr.y], ...[...red].reverse()]]
    : [[...black, [cb.x, cb.y]], [[cr.x, cr.y], ...[...red].reverse()]];
  const lo = g.cx - 66 * g.k, hi = g.cx + 66 * g.k;
  const r = g.small ? 2.5 : 5, gapOf = all => { const total = lengthOf(all); return total / Math.max(1, Math.round(total / (g.small ? 15 : 27))); };
  for (const all of parts) walk(all, gapOf(all), s._phase, (x, y) => {
    const inPart = legsOn && x > lo && x < hi && Math.abs(y - g.cy) < 12 * g.k;
    if (inPart !== (where === "part")) return;
    if (inPart && (s.burnt || (s.part === "box" && !s.solved))) return;
    if (!inPart && (Math.hypot(x - cb.x, y - cb.y) < CLIP * g.k || Math.hypot(x - cr.x, y - cr.y) < CLIP * g.k)) return; // under a clip
    electron(ctx, x, y, inPart ? r * 0.92 : r);
  });
}

/** A magnifier over the part: ions that shake with the heat, electrons that drift between them. */
function drawLens(ctx, s, g, q, clock) {
  const x = g.cx, y = g.slot.before.y, r = Math.min(52, (g.slot.after.x - g.slot.before.x - g.mw) / 2 - 12);
  if (r < 34 || (s._drag?.what === "meter" && s._drag.moved)) return;
  if (s.job === 4) { // no room for the glass below the nest: the rule on a strip of tape instead
    ctx.save(); ctx.translate(x, y + 26); ctx.rotate(-0.04); cast(ctx, "rgba(5,20,15,.4)", 5, 2); ctx.fillStyle = "#f7e8b4"; ctx.fillRect(-58, -19, 116, 38); ctx.restore();
    ctx.save(); ctx.translate(x, y + 26); ctx.rotate(-0.04); txt(ctx, "I = U : R", 0, 1, { size: 21, weight: 800, color: "#7a3f12", align: "center" }); ctx.restore();
    return;
  }
  const secret = s.part === "box" && !s.solved, none = s.part === "none" || (s.part === "wire" && s.burnt) || s.part === "led";
  ctx.save(); cast(ctx, "rgba(5,20,15,.6)", 12, 6); line(ctx, "#6b3d1c", 11, [[x + r * 0.76, y + r * 0.76], [x + r * 1.18, y + r * 1.18]]); ctx.fillStyle = "#d9b45c"; disc(ctx, x, y, r + 6); ctx.fill(); ctx.restore();
  ctx.save(); disc(ctx, x, y, r); ctx.clip();
  const heat = s.part === "lamp" ? (q.T - LAMP.T0) / (LAMP.T - LAMP.T0) : s.part === "wire" ? clamp(s._warm, 0, 1.4) * 0.3 : clamp(q.P / 60, 0, 0.12);
  ctx.fillStyle = rad(ctx, x, y, 0, r, `rgb(${Math.round(mix(60, 150, heat))},${Math.round(mix(52, 62, heat))},${Math.round(mix(60, 40, heat))})`, "#241d22"); ctx.fillRect(x - r, y - r, 2 * r, 2 * r);
  if (secret) txt(ctx, "?", x, y, { size: 46, weight: 800, color: "#ffe17a", align: "center" });
  else if (none) txt(ctx, s.part === "led" ? "một chiều" : "trống", x, y, { size: 13, weight: 700, color: "#e8d9c0", align: "center" });
  else {
    const amp = 1 + heat * 8.5;
    for (let j = -1; j <= 1; j++) for (let i = -2; i <= 2; i++) {
      const a = clock * (17 + rnd(i, j) * 8) + rnd(j, i) * 9, b = clock * (19 + rnd(j, i + 5) * 8);
      const px = x + (i + (j & 1 ? 0.5 : 0)) * 27 + Math.sin(a) * amp * 0.6, py = y + j * 27 + Math.cos(b) * amp * 0.6;
      ctx.fillStyle = rad(ctx, px - 2, py - 3, 1, 9, "#ffd59a", heat > 0.4 ? "#e8602a" : "#c08a4a"); disc(ctx, px, py, 8); ctx.fill();
      txt(ctx, "+", px, py + 0.5, { size: 11, weight: 800, color: "#5a2c0c", align: "center" });
    }
    const dir = s.flip ? 1 : -1; // towards the red clip
    for (let i = 0; i < 6; i++) {
      const lane = (i % 2 ? 1 : -1) * 13.5 + (i > 3 ? 27 * (i % 2 ? 1 : -1) : 0);
      const run = (rnd(i, 1) + (s._travel ?? 0) * 0.27) % 1, px = x + dir * (run * 2 - 1) * (r + 8);
      electron(ctx, px, y + lane + Math.sin(run * 22 + i) * 2.5, 4.4);
    }
  }
  ctx.restore();
  ctx.strokeStyle = "rgba(255,255,255,.5)"; ctx.lineWidth = 3; ctx.beginPath(); ctx.arc(x, y, r - 5, Math.PI * 1.1, Math.PI * 1.42); ctx.stroke();
  txt(ctx, "soi bên trong (minh họa)", x - 8, y + r + 14, { size: 11.5, weight: 700, color: "#eafff5", align: "center" });
}

// ---------- the bench: leads, ammeter, part, clips ----------
function drawBench(ctx, s, g, q, clock) {
  const S = g.small, k = g.k;
  drawKnob(ctx, s, g, clock);
  if (s.job === 4) drawSwitch(ctx, s, g.swich, S);
  // glow of a lamp on the mat
  if (s._glow > 0.02) { const c = s.part === "led" ? "255,60,60" : "255,214,120"; ctx.fillStyle = rad(ctx, g.cx, g.cy - 8 * k, 0, (90 + 90 * s._glow) * k * (S ? 1.1 : 1), `rgba(${c},${0.75 * clamp(s._glow, 0, 1)})`, `rgba(${c},0)`); ctx.fillRect(g.mat.x, g.mat.y, g.mat.w, g.mat.h * 0.5); }
  const moving = s._drag?.what === "meter" && s._drag.moved;
  // the empty place for the ammeter, or what the moving dots mean
  const other = s.side === "before" ? "after" : "before", e = g.slot[other];
  if (moving || (s.job === 2 && !s.solved)) {
    for (const side of moving ? ["before", "after"] : [other]) {
      const z = g.slot[side], near = moving && Math.abs(s._drag.x - z.x) < g.mat.w / 4;
      ctx.strokeStyle = near ? "#ffe17a" : "rgba(255,245,215,.85)"; ctx.lineWidth = S ? 1.4 : 2.4; ctx.setLineDash(S ? [4, 3] : [8, 6]); rr(ctx, z.x - g.mw / 2 + 1, z.y - g.mh / 2 + 1, g.mw - 2, g.mh - 2, S ? 6 : 12); ctx.stroke(); ctx.setLineDash([]);
      if (!near) { txt(ctx, side === "before" ? "trước" : "sau", z.x + (S ? 3 : 6) * (side === "before" ? 1 : -1), z.y - (S ? 5 : 9), { size: S ? 10 : 15, weight: 800, color: CREAM, align: "center" }); txt(ctx, "điện trở", z.x + (S ? 3 : 6) * (side === "before" ? 1 : -1), z.y + (S ? 7 : 10), { size: S ? 10 : 15, weight: 800, color: CREAM, align: "center" }); }
    }
  } else {
    const left = other === "before", x = left ? e.x - g.mw / 2 + (S ? 9 : 20) : e.x - g.mw / 2 + (S ? 0 : 2), wd = g.mw - (S ? 8 : 20);
    electron(ctx, x + (S ? 3 : 7), e.y - (S ? 8 : 16), S ? 2.8 : 5.5);
    if (S && s.job === 4) { txt(ctx, "I = U : R", x + 2, e.y - 22, { size: 12.5, weight: 800, color: "#ffe17a" }); }
    fit(ctx, "electron", x + (S ? 10 : 20), e.y - (S ? 8 : 16), wd - 12, { size: S ? 10 : 14, weight: 700, color: CREAM });
    arrowOn(ctx, x, e.y + (S ? 7 : 10), S ? 9 : 17, 1, S);
    fit(ctx, "dòng điện I", x + (S ? 13 : 24), e.y + (S ? 7 : 10), wd - (S ? 13 : 24), { size: S ? 10 : 14, weight: 700, color: "#ffc9bd" });
    if (!S) txt(ctx, "ngược chiều nhau", x, e.y + 34, { size: 12, weight: 600, color: "#d6f2e6" });
  }
  // leads
  for (const side of ["before", "after"]) {
    const p = leadPath(s, g, side), red = side === "before";
    line(ctx, "rgba(5,25,20,.35)", S ? 5 : 10, p.map(([x, y]) => [x + 1, y + (S ? 1.5 : 4)]));
    line(ctx, red ? "#a8221b" : "#0f1218", S ? 4.6 : 9, p); line(ctx, red ? RED : "#3b414f", S ? 3 : 6, p);
  }
  drawCharges(ctx, s, g, "lead");
  if (!S) drawLens(ctx, s, g, q, clock);
  if (moving) drawMeter(ctx, s, g, s._drag.x + s._drag.ox, s._drag.y + s._drag.oy, q, true);
  else drawMeter(ctx, s, g, mix(g.slot.before.x, g.slot.after.x, s._side), g.slot.before.y - Math.sin(Math.PI * s._side) * 14, q, false);

  // the part between the clips
  const held = s._drag?.what === "part" && s._drag.moved;
  if (s.part === "none" || held) {
    if (s.job === 4) { ctx.save(); ctx.translate(g.cx, g.cy); ctx.scale(k, k); drawNest(ctx, { ...s, part: "none" }, g, clock); ctx.restore(); }
    else { ctx.strokeStyle = "rgba(255,245,215,.8)"; ctx.lineWidth = S ? 1.4 : 2.4; ctx.setLineDash(S ? [4, 3] : [8, 6]); rr(ctx, g.cx - 68 * k, g.cy - 40 * k, 136 * k, 62 * k, 8 * k); ctx.stroke(); ctx.setLineDash([]); }
  } else {
    let [x, y, z] = [g.cx, g.cy, k];
    const f = s._fly;
    if (f && f.t < 1 && s.part !== "wire") { const t = ease(f.t); x = mix(f.x, x, t); y = mix(f.y, y, t) - Math.sin(Math.PI * t) * 20 * k; z = mix(f.k, k, t); }
    ctx.save(); ctx.translate(x + (s._shake > 0 ? Math.sin(s._shake * 34) * 4 * s._shake * k : 0), y); ctx.scale(z, z);
    drawPart(ctx, s, s.part, variantR(s), g, { T: q.T ?? LAMP.T0, glow: s._glow, clock }); ctx.restore();
    if (z === k) drawCharges(ctx, s, g, "part");
  }
  const over = s._drag?.what === "new" && s._drag.moved && nearBench(g, s._drag);
  if (over) { ctx.strokeStyle = "#ffe17a"; ctx.lineWidth = S ? 2 : 3.5; rr(ctx, g.cx - 92 * k, g.cy - 72 * k, 184 * k, 108 * k, 10 * k); ctx.stroke(); }
  for (const who of ["black", "red"]) drawClip(ctx, clipAt(s, g, who), who, g, s._drag?.what === who && s._drag.moved ? 0.2 : s.part === "none" ? 0.25 : s._bite, s._hover === who || s._drag?.what === who);

  // I and U written on the part
  if (Math.abs(q.i) > 0 && s._swap % 1 === 0) {
    const dir = s.flip ? -1 : 1, y = g.cy - (s.job === 4 ? 82 : 66) * k, L = (S ? 62 : 46) * k;
    arrowOn(ctx, g.cx - dir * L, y, 2 * L, dir, S); txt(ctx, "I", g.cx - dir * (L + (S ? 7 : 13)), y, { size: S ? 12 : 19, weight: 800, color: "#ffc9bd", align: "center" });
  }
  const remark = aside(s, lifted(s)), uy = g.cy + (s.job === 4 ? (S ? 40 : 60) : 48) * k + (S ? 5 : 5);
  if (!(S && remark)) {
    const w = (S ? 26 : 38);
    if (s.part !== "none") for (const n of [-1, 1]) { const x0 = g.cx + n * w, x1 = g.cx + n * LEG * k * 0.86; line(ctx, "rgba(255,246,227,.75)", S ? 1 : 1.6, [[x0, uy], [x1, uy], [x1, uy - (S ? 4 : 8)]]); }
    txt(ctx, `U = ${num(s.voltage)} V`, g.cx, uy, { size: S ? 11 : 17, weight: 800, color: CREAM, align: "center", halo: s.flip ? "rgba(18,60,50,.85)" : undefined });
  }
  if (remark) fit(ctx, remark, g.cx, S ? uy : uy + 21, S ? g.mat.w - 14 : 260, { size: S ? 10 : 14, weight: 700, color: "#ffe17a", align: "center", halo: "rgba(18,60,50,.85)" });
  if (s._smoke != null) for (let i = 0; i < 9; i++) { const t = clamp(s._smoke * 0.8 - i * 0.06, 0, 1); if (t <= 0 || t >= 1) continue; ctx.fillStyle = `rgba(70,64,62,${0.55 * (1 - t)})`; disc(ctx, g.cx + Math.sin(i * 2 + t * 4) * 16 * k, g.cy - t * 95 * k, (8 + 20 * t) * k); ctx.fill(); }
}
function arrowOn(ctx, x, y, len, dir, S) {
  const h = S ? 4 : 8, x1 = x + dir * len;
  line(ctx, "#ff7565", S ? 1.8 : 3.4, [[x, y], [x1 - dir * h, y]]);
  ctx.fillStyle = "#ff7565"; ctx.beginPath(); ctx.moveTo(x1, y); ctx.lineTo(x1 - dir * h * 1.3, y - h * 0.8); ctx.lineTo(x1 - dir * h * 1.3, y + h * 0.8); ctx.closePath(); ctx.fill();
}

// ---------- the graph paper, the pen and the table ----------
function drawPaper(ctx, s, g, q, clock) {
  const P = g.plot, S = g.small, full = s._full, shown = fullScale(s), z = ease(s._quad);
  const uMin = -U_MAX * z, iMin = -full * z;
  const X = u => P.x + ((u - uMin) / (U_MAX - uMin)) * P.w, Y = i => P.y + P.h - ((i - iMin) / (full - iMin)) * P.h;
  const n = TICKS(shown), mA = amps(1, shown);
  txt(ctx, `I (${mA.unit})`, S ? g.paper.x + 4 : P.x - 34, P.y - (S ? 9 : 17), { size: S ? 9.5 : 14, weight: 800, color: "#6a3d18" });
  if (!S) fit(ctx, showsCurve(s) ? "Đường đặc trưng vôn–ampe" : "Đồ thị I theo U", P.x + 14, P.y - 17, P.w - 80, { size: 14, weight: 700, color: "#8a6a48" });
  // millimetre paper
  ctx.lineWidth = 1;
  const cols = 12 * (S ? 1 : 2), sub = S ? 2 : s.job === 5 ? 10 : 5;
  for (let i = -cols; i <= cols; i++) { const x = X((i * U_MAX) / cols); if (x < P.x - 0.5) continue; ctx.strokeStyle = i % (cols / 6) ? "rgba(224,132,84,.2)" : "rgba(214,110,60,.5)"; ctx.beginPath(); ctx.moveTo(x, P.y); ctx.lineTo(x, P.y + P.h); ctx.stroke(); }
  for (let i = -n * sub; i <= n * sub; i++) { const y = Y((i * full) / (n * sub)); if (y > P.y + P.h + 0.5) continue; ctx.strokeStyle = i % sub ? "rgba(224,132,84,.2)" : "rgba(214,110,60,.5)"; ctx.beginPath(); ctx.moveTo(P.x, y); ctx.lineTo(P.x + P.w, y); ctx.stroke(); }
  const x0 = X(0), y0 = Y(0), ts = S ? 8.5 : 12.5;
  line(ctx, INK, S ? 1.3 : 2, [[P.x, y0], [P.x + P.w + (S ? 5 : 10), y0]]); line(ctx, INK, S ? 1.3 : 2, [[x0, P.y + P.h], [x0, P.y - (S ? 4 : 8)]]);
  ctx.fillStyle = INK; const ah = S ? 3 : 5;
  ctx.beginPath(); ctx.moveTo(P.x + P.w + ah * 2.6, y0); ctx.lineTo(P.x + P.w + ah * 0.8, y0 - ah); ctx.lineTo(P.x + P.w + ah * 0.8, y0 + ah); ctx.closePath(); ctx.fill();
  ctx.beginPath(); ctx.moveTo(x0, P.y - ah * 2.6); ctx.lineTo(x0 - ah, P.y - ah * 0.8); ctx.lineTo(x0 + ah, P.y - ah * 0.8); ctx.closePath(); ctx.fill();
  const wide = z > 0.5, stepU = S ? (wide ? 6 : 4) : wide ? 4 : 2;
  for (let u = -12; u <= 12; u += stepU) if (X(u) >= P.x - 1 && (u || !wide)) txt(ctx, num(u), X(u), y0 + (S ? 7 : 13), { size: ts, weight: 700, color: "#5a4632", align: "center" });
  for (let i = -n; i <= n; i++) if (i && !(S && wide && Math.abs(i) < n) && Y((i * full) / n) <= P.y + P.h + 1) txt(ctx, amps((i * shown) / n, shown).value, x0 - (S ? 3 : 7), Y((i * full) / n), { size: ts, weight: 700, color: "#5a4632", align: "right" });
  txt(ctx, "U (V)", P.x + P.w + (S ? 6 : 12), y0 - (S ? 8 : 13), { size: S ? 9 : 13, weight: 800, color: "#6a3d18", align: "right", halo: "rgba(255,250,236,.9)" });

  ctx.save(); ctx.beginPath(); ctx.rect(P.x - 6, P.y - 5, P.w + 14, P.h + 11); ctx.clip();
  const curve = (p, r, a, b, color, width, dash) => { const pts = []; for (let i = 0; i <= 40; i++) { const u = mix(a, b, i / 40); pts.push([X(u), Y(currentOf(s, p, u, r))]); } line(ctx, color, width, pts, dash); };
  if (showsCurve(s) && s.part !== "none") { curve(s.part, variantR(s), -U_MAX, U_MAX, "rgba(255,206,84,.75)", S ? 5 : 10); }
  const dots = readings(s), blind = s.job === 5 && !s.solved;
  // what the pen has drawn so far for each part
  const groups = {};
  for (const d of dots) (groups[`${d.p}/${d.r}`] ??= { p: d.p, r: d.r, us: [] }).us.push(d.u);
  for (const c of Object.values(groups)) {
    const here = c.p === s.part && c.r === variantR(s), color = inkOf(c.p, c.r);
    const us = here && !q.open && !blind ? [...c.us, s._pen.u] : c.us;
    const a = Math.min(...us), b = Math.max(...us);
    if (!blind) curve(c.p, c.r, a, b, color, S ? 1.8 : 3);
    if (!blind && s.job === 6 && c.p === "lamp" && s.seen) { // where a resistor would have gone
      const u1 = JOBS[6].from, slope = currentOf(s, "lamp", u1, 0) / u1, w = U_MAX * Math.sign(b || 1);
      line(ctx, "rgba(90,70,50,.55)", S ? 1 : 1.6, [[x0, y0], [X(w), Y(slope * w)]], S ? [2, 3] : [3, 6]);
    }
    if (!blind && (fixedR(s, c.p, c.r) || s.seen) && new Set(c.us).size > 1) curve(c.p, c.r, Math.min(0, a), Math.max(U_MAX * Math.sign(b || 1), b), color, S ? 0.9 : 1.4, S ? [3, 3] : [6, 6]);
    if (["a", "b", "r24", "lamp"].includes(c.p) || !s.job) { // name of the line at its far end
      const u = (b > 0 ? b : a) * 0.78, i = currentOf(s, c.p, u, c.r), name = { a: "A", b: "B", lamp: "đèn", led: "LED" }[c.p] ?? ohms(fixedR(s, c.p, c.r)).text;
      if (Math.abs(i) <= full && c.us.length > 1) txt(ctx, name, clamp(X(u) + (S ? 4 : 8), P.x + (S ? 10 : 18), P.x + P.w - (S ? 6 : 14)), clamp(Y(i) + (S ? 9 : 17), P.y + 8, P.y + P.h - 8), { size: S ? 10 : 15, weight: 800, color, align: "center", halo: "rgba(255,250,236,.95)" });
    }
  }
  drawGuessMarks(ctx, s, g, X, Y, clock);
  // the target of the incubator
  if (s.job === 4) {
    const o = orderOf(s), y = Y(o.I), top = Y(o.limit);
    ctx.fillStyle = "rgba(213,55,47,.13)"; ctx.fillRect(P.x, P.y, P.w, Math.max(0, top - P.y));
    line(ctx, GOOD, S ? 1.6 : 3, [[P.x, y], [P.x + P.w, y]], S ? [4, 3] : [9, 6]);
    txt(ctx, `cần ${amps(o.I).text}`, P.x + (S ? 4 : 8), y - (S ? 7 : 12), { size: S ? 9.5 : 14, weight: 800, color: GOOD, halo: "rgba(255,250,236,.95)" });
    if (top - P.y > (S ? 10 : 16)) txt(ctx, "đứt dây", P.x + (S ? 4 : 8), P.y + (S ? 7 : 11), { size: S ? 9 : 13, weight: 800, color: "#b8322a" });
    if (o.U) line(ctx, "rgba(28,122,74,.55)", S ? 1 : 1.6, [[X(o.U), P.y], [X(o.U), y0]], [4, 4]);
  }
  for (const d of dots) {
    const x = X(d.u), y = Y(clamp(d.read, -full * 1.02, full * 1.02)), color = inkOf(d.p, d.r);
    const age = s._born[keyOf(d)] === undefined ? 1 : clamp((clock - s._born[keyOf(d)]) * 3 - 0.25, 0, 1), r = (S ? 2.7 : 5) * (age < 1 ? age * (1.8 - 0.8 * age) : 1);
    if (s.job === 5 && age > 0) { const e = (COARSE / 2) * age; for (const k of [-1, 1]) line(ctx, color, S ? 1 : 1.6, [[x, y], [x, Y(d.read + k * e)], [x - (S ? 2 : 4), Y(d.read + k * e)], [x + (S ? 2 : 4), Y(d.read + k * e)]]); }
    if (Math.abs(d.read) > full * 1.02) { const z = S ? 4 : 7; ctx.fillStyle = color; const [edge, v] = d.read > 0 ? [P.y, 1] : [P.y + P.h, -1]; ctx.beginPath(); ctx.moveTo(x, edge - v * z * 0.4); ctx.lineTo(x - z, edge + v * z); ctx.lineTo(x + z, edge + v * z); ctx.closePath(); ctx.fill(); continue; } // off the paper
    ctx.fillStyle = "#fffdf5"; disc(ctx, x, y, r + (S ? 0.9 : 1.6)); ctx.fill(); ctx.fillStyle = color; disc(ctx, x, y, r); ctx.fill();
  }
  // guides and the pen itself
  const px = X(s._pen.u), py = Y(clamp(s._pen.i, -full * 1.02, full * 1.02));
  if (!q.open && q.u) {
    line(ctx, "rgba(168,72,26,.8)", S ? 1 : 1.5, [[px, y0], [px, py], [x0, py]], S ? [2, 2.5] : [4, 4]);
    if (showsCurve(s)) { line(ctx, "rgba(28,122,74,.9)", S ? 1.4 : 2.4, [[x0, y0], [px, py]]); }
  }
  ctx.restore();
  if (showsCurve(s) && q.R) { // in the empty quarter, clear of every curve
    const R = ohms(q.R), x = P.x + P.w * 0.77, y = P.y + P.h * 0.72;
    fit(ctx, `U : I ${R.eq} ${R.text}`, x, y, P.w * 0.42, { size: S ? 10 : 16, weight: 800, color: GOOD, align: "center" });
    if (!S) fit(ctx, "đường xanh dốc I : U = 1/R", x, y + (S ? 11 : 20), P.w * 0.44, { size: S ? 7.5 : 11.5, weight: 700, color: "#5a4632", align: "center" });
  }
  // plotter arm: a rail that follows U, a carriage that follows I
  ctx.save(); ctx.globalAlpha = q.open ? 0.35 : 1;
  ctx.fillStyle = "rgba(96,104,120,.28)"; ctx.fillRect(px - (S ? 1.2 : 2.5), P.y - (S ? 3 : 6), S ? 2.4 : 5, P.h + (S ? 6 : 12));
  const nib = S ? 0.52 : 1;
  ctx.translate(px, py); ctx.rotate(px > P.x + P.w * 0.8 ? -0.62 : 0.62); ctx.scale(nib, nib);
  cast(ctx, "rgba(60,30,10,.4)", 5, 3);
  ctx.fillStyle = "#e9b04a"; ctx.beginPath(); ctx.moveTo(0, -1); ctx.lineTo(-5, -13); ctx.lineTo(5, -13); ctx.closePath(); ctx.fill();
  ctx.fillStyle = inkOf(s.part, variantR(s)); rr(ctx, -5.5, -46, 11, 34, 3); ctx.fill(); ctx.fillStyle = "rgba(255,255,255,.35)"; rr(ctx, -3.5, -44, 3, 29, 1.5); ctx.fill(); ctx.fillStyle = "#2a2320"; ctx.beginPath(); ctx.moveTo(0, 0); ctx.lineTo(-2, -5); ctx.lineTo(2, -5); ctx.closePath(); ctx.fill();
  ctx.restore();
}

/** The choices of jobs 1 and 6 drawn where the pen would land. */
function drawGuessMarks(ctx, s, g, X, Y, clock) {
  const job = JOBS[s.job], S = g.small;
  if (!job.to || s._quad > 0.01) return;
  const i1 = currentOf(s, job.start.part, job.from, 0), top = fullScale(s), u = job.to;
  const marks = s.job === 1 ? { double: [2 * i1], same: [i1], half: [i1 / 2] } : { double: [2 * i1], less: [i1 * 1.06, 1.93 * i1], more: [2.08 * i1, top] };
  Object.entries(marks).forEach(([value, [lo, hi]], n) => {
    const chosen = s.guess === value, open = phase(s) === "guess";
    if (!open && !chosen) return;
    const hot = s._hover === `opt-${value}`, r = (S ? 5.5 : 10) * (open ? 1 + 0.08 * Math.sin(clock * 4 + n) : 1) * (hot ? 1.3 : 1), x = X(u);
    ctx.fillStyle = NOTE_PAPER[n]; ctx.strokeStyle = "#7a4a22"; ctx.lineWidth = S ? 1 : 1.8; ctx.setLineDash(S ? [2, 2] : [4, 3]);
    if (hi) { const w = r * 1.5; rr(ctx, x - w / 2, Y(hi), w, Y(lo) - Y(hi), w / 2); } else disc(ctx, x, Y(lo), r);
    ctx.fill(); ctx.stroke(); ctx.setLineDash([]);
    if (open) txt(ctx, "?", x, hi ? (Y(lo) + Y(hi)) / 2 : Y(lo) + 0.5, { size: S ? 9 : 15, weight: 800, color: "#7a4a22", align: "center" });
    if (chosen && !open) txt(ctx, "em đoán", x - (S ? 8 : 14) * (hi ? 2.1 : 1), (hi ? (Y(lo) + Y(hi)) / 2 : Y(lo)) - (S ? 7 : 12), { size: S ? 8.5 : 13, weight: 800, color: "#7a4a22", align: "right", halo: "rgba(255,250,236,.95)" });
  });
}

function drawTable(ctx, s, g, list) {
  const L = g.lower, S = g.small, notes = readings(s);
  const top = Math.min(L.y + L.h, ...list.filter(b => b.kind === "note").map(b => b.y)) - (S ? 1 : 5);
  const rh = S ? 11.5 : 21, y0 = L.y + (S ? 5 : 11);
  const mean = s.job === 5 && notes.length > 1 ? meanR(s) : null;
  const room = Math.floor((top - y0 - rh * 0.5) / rh) - (mean ? 1 : 0);
  if (room < 1) return;
  const col = [L.x + L.w * 0.2, L.x + L.w * 0.5, L.x + L.w * 0.82], fs = S ? 9.5 : 14, full = fullScale(s);
  const lastOnes = notes.slice(-room), cur = `${s.part}/${variantR(s)}/${s.flip && s.voltage ? -s.voltage : s.voltage}`;
  ["U (V)", `I (${amps(1, full).unit})`, "U : I"].forEach((t, i) => txt(ctx, t, col[i], y0, { size: fs, weight: 800, color: RUST, align: "center" }));
  line(ctx, "rgba(168,72,26,.5)", 1, [[L.x, y0 + rh * 0.5], [L.x + L.w, y0 + rh * 0.5]]);
  lastOnes.forEach((d, i) => {
    const y = y0 + rh * (i + 1), here = keyOf(d) === cur;
    if (here) { ctx.fillStyle = "rgba(255,214,90,.38)"; rr(ctx, L.x, y - rh / 2 + 0.5, L.w, rh - 1, 3); ctx.fill(); }
    ctx.fillStyle = inkOf(d.p, d.r); disc(ctx, L.x + (S ? 5 : 9), y, S ? 2.6 : 5); ctx.fill();
    txt(ctx, num(d.u), col[0], y, { size: fs, weight: 700, align: "center" });
    const over = s.job === 4 && Math.abs(d.read) > fullScale(s) + 1e-9; // the needle was against its stop: no reading to divide by
    txt(ctx, over ? `trên ${amps(full, full).value}` : amps(d.read, full).value, col[1], y, { size: fs, weight: 700, align: "center" });
    const R = ohms(d.R);
    let t = d.R === null || over ? "–" : hidesR(s, d.p) ? "?" : `${s.job !== 5 && amps(d.read, full).eq === "=" ? R.eq : "≈"} ${R.text}`;
    if (s.job === 5 && !S && d.R !== null) { const [a, b] = rangeOfR(d.u, d.read); t = `≈ ${ohms(d.R).text} (${num(a, 0)}–${num(b, 0)})`; }
    fit(ctx, t, col[2], y, L.w * 0.36, { size: fs, weight: 800, color: t === "?" ? "#b08a5a" : inkOf(d.p, d.r), align: "center" });
  });
  if (mean) { const y = y0 + rh * (lastOnes.length + 1); line(ctx, "rgba(168,72,26,.5)", 1, [[L.x, y - rh * 0.5], [L.x + L.w, y - rh * 0.5]]); txt(ctx, "Trung bình", L.x + (S ? 2 : 4), y, { size: fs, weight: 800, color: RUST }); txt(ctx, `≈ ${ohms(mean).text}`, col[2], y, { size: fs, weight: 800, color: GOOD, align: "center" }); }
}

function drawNote(ctx, s, g, b, i) {
  const S = g.small, hot = s._hover === b.id && !b.off, back = phase(s) === "answer" && s.answer === b.value;
  ctx.save(); ctx.translate(b.x + b.w / 2, b.y + b.h / 2); if (!S) ctx.rotate((i % 2 ? 0.012 : -0.012) * (hot ? 0 : 1)); if (hot) ctx.scale(1.03, 1.06);
  ctx.globalAlpha = b.off || back ? 0.5 : 1;
  cast(ctx, "rgba(90,50,15,.45)", hot ? 10 : S ? 3 : 6, hot ? 5 : S ? 1.5 : 3);
  ctx.fillStyle = b.next ? "#1c7a4a" : NOTE_PAPER[b.tint % 4]; rr(ctx, -b.w / 2, -b.h / 2, b.w, b.h, S ? 4 : 5); ctx.fill(); ctx.shadowColor = "transparent";
  ctx.strokeStyle = b.next ? "#0f5a34" : "rgba(122,74,34,.55)"; ctx.lineWidth = 1; ctx.stroke();
  fit(ctx, b.text, 0, 0.5, b.w - (S ? 8 : 12), { size: S ? 11.5 : 15, weight: 800, color: b.next ? "#fff" : "#4a2c10", align: "center" });
  ctx.restore();
}

// ---------- drawer, customers' things, job sheet ----------
function drawDevice(ctx, s, c, S, clock) {
  const won = s.solved, k = S ? 0.36 : 0.72;
  ctx.save(); ctx.translate(c.x + c.w / 2, c.y + c.h * (S ? 0.39 : 0.4)); ctx.scale(k, k);
  const j = s.job;
  if (j === 1) { // table fan
    line(ctx, "#7fb8b0", 7, [[0, 10], [0, 34]]); ctx.fillStyle = "#4f958b"; rr(ctx, -20, 30, 40, 9, 4); ctx.fill();
    ctx.save(); ctx.translate(0, -4); ctx.rotate(won ? clock * 16 : 0.4); ctx.fillStyle = won ? "rgba(150,226,214,.75)" : "#8fd6ca"; for (let i = 0; i < 3; i++) { ctx.rotate(TAU / 3); disc(ctx, 0, -13, 7, 13); ctx.fill(); } ctx.restore();
    ctx.strokeStyle = "#dff5ef"; ctx.lineWidth = 1.6; for (const r of [30, 20, 10]) { disc(ctx, 0, -4, r); ctx.stroke(); } for (let i = 0; i < 8; i++) { const a = (i * TAU) / 8; line(ctx, "rgba(223,245,239,.6)", 1, [[Math.cos(a) * 7, -4 + Math.sin(a) * 7], [Math.cos(a) * 30, -4 + Math.sin(a) * 30]]); }
    ctx.fillStyle = "#ffd24a"; disc(ctx, 0, -4, 5); ctx.fill();
  } else if (j === 2) { // tin robot
    const hop = won ? Math.abs(Math.sin(clock * 6)) * 5 : 0, w = won ? Math.sin(clock * 12) * 0.5 : 0; ctx.translate(0, -hop);
    for (const n of [-1, 1]) { ctx.save(); ctx.translate(n * 19, 2); ctx.rotate(n * (0.3 + (won ? 0.9 + w : 0))); ctx.fillStyle = "#c94f3b"; rr(ctx, -4, 0, 8, 20, 4); ctx.fill(); ctx.restore(); ctx.fillStyle = "#6d7b8c"; rr(ctx, n * 9 - 6, 24, 12, 13 , 3); ctx.fill(); }
    ctx.fillStyle = "#e0654f"; rr(ctx, -17, -2, 34, 29, 5); ctx.fill(); ctx.fillStyle = "#f7d774"; disc(ctx, 0, 12, 7); ctx.fill();
    ctx.fillStyle = "#9fb2c4"; rr(ctx, -15, -29, 30, 24, 6); ctx.fill(); line(ctx, "#6d7b8c", 2, [[0, -29], [0, -37]]); ctx.fillStyle = won ? "#ffef7a" : "#c94f3b"; disc(ctx, 0, -38, 3.5); ctx.fill();
    ctx.fillStyle = won ? "#fff6b0" : "#33465a"; for (const n of [-6, 6]) { disc(ctx, n, -19, 3.6); ctx.fill(); } line(ctx, "#33465a", 2, won ? [[-6, -11], [0, -8], [6, -11]] : [[-5, -10], [5, -10]]);
  } else if (j === 3) { // star lantern
    if (won) { ctx.fillStyle = rad(ctx, 0, 0, 4, 52, "rgba(255,214,110,.85)", "rgba(255,160,60,0)"); ctx.fillRect(-52, -52, 104, 104); }
    for (const [r, c1] of [[36, won ? "#ffb52e" : "#a83a34"], [28, won ? "#ff5a3c" : "#7d2a2a"]]) { ctx.fillStyle = c1; ctx.beginPath(); for (let i = 0; i < 10; i++) { const a = -Math.PI / 2 + (i * Math.PI) / 5, q = i % 2 ? r * 0.42 : r; ctx.lineTo(Math.cos(a) * q, 1 + Math.sin(a) * q); } ctx.closePath(); ctx.fill(); }
    ctx.strokeStyle = "#ffe17a"; ctx.lineWidth = 2; disc(ctx, 0, 1, 37); ctx.stroke(); ctx.fillStyle = "#ffe17a"; disc(ctx, 0, 1, 5); ctx.fill();
  } else if (j === 4) { // the mother hen waits
    const nod = Math.sin(clock * (won ? 9 : 2)) * (won ? 4 : 1.2);
    ctx.fillStyle = "#c46a35"; ctx.beginPath(); ctx.moveTo(-30, -14); ctx.quadraticCurveTo(-34, 30, 4, 30); ctx.quadraticCurveTo(30, 28, 22, -2); ctx.quadraticCurveTo(0, 12, -30, -14); ctx.fill();
    ctx.fillStyle = "#a9552a"; disc(ctx, -3, 13, 14, 8); ctx.fill(); line(ctx, "#f0a030", 3, [[-4, 29], [-4, 38]]); line(ctx, "#f0a030", 3, [[8, 29], [8, 38]]);
    ctx.save(); ctx.translate(0, nod); ctx.fillStyle = "#d67a40"; disc(ctx, 17, -14, 13, 15); ctx.fill(); ctx.fillStyle = "#e03a30"; for (const [a, b] of [[10, -29], [17, -32], [24, -28]]) { disc(ctx, a, b, 4.5); ctx.fill(); } disc(ctx, 27, -5, 3, 5); ctx.fill(); ctx.fillStyle = "#f5b53a"; ctx.beginPath(); ctx.moveTo(28, -17); ctx.lineTo(39, -12); ctx.lineTo(28, -9); ctx.closePath(); ctx.fill(); ctx.fillStyle = "#2a2320"; disc(ctx, 21, -16, 2.2); ctx.fill(); ctx.restore();
  } else if (j === 5) { // old radio
    ctx.fillStyle = "#8a4a24"; rr(ctx, -40, -22, 80, 54, 8); ctx.fill(); ctx.fillStyle = "#d9b27a"; rr(ctx, -35, -17, 40, 44, 4); ctx.fill(); for (let i = 0; i < 7; i++) line(ctx, "#8a5a2c", 2, [[-31 + i * 5.4, -13], [-31 + i * 5.4, 23]]);
    ctx.fillStyle = won ? "#ffe9a0" : "#cbbf9d"; rr(ctx, 9, -17, 26, 16, 3); ctx.fill(); ctx.fillStyle = "#2a2320"; disc(ctx, 22, 14, 9); ctx.fill(); ctx.fillStyle = "#ffd24a"; disc(ctx, 22, 8, 2); ctx.fill(); line(ctx, "#c9ced6", 2, [[26, -22], [44, -44]]);
    if (won) for (let i = 0; i < 3; i++) { const t = (clock * 0.6 + i / 3) % 1; ctx.globalAlpha = 1 - t; txt(ctx, "♪", -30 + i * 22 + Math.sin(t * 6) * 5, -24 - t * 26, { size: 22, weight: 800, color: "#ffe17a" }); ctx.globalAlpha = 1; }
  } else if (j === 6) { // desk lamp
    if (won) { ctx.fillStyle = "rgba(255,226,130,.45)"; ctx.beginPath(); ctx.moveTo(4, -18); ctx.lineTo(-10, 34); ctx.lineTo(46, 34); ctx.lineTo(28, -12); ctx.closePath(); ctx.fill(); }
    ctx.fillStyle = "#3f6fa8"; rr(ctx, -34, 29, 34, 8, 4); ctx.fill(); line(ctx, "#7ea6d4", 4, [[-18, 30], [-26, 0], [2, -28]]); ctx.fillStyle = "#4f86c6"; ctx.beginPath(); ctx.moveTo(-4, -34); ctx.lineTo(12, -38); ctx.lineTo(34, -12); ctx.lineTo(0, -14); ctx.closePath(); ctx.fill(); ctx.fillStyle = won ? "#fff3b0" : "#b9b39f"; disc(ctx, 17, -11, 9, 5); ctx.fill();
  } else { // iced milk coffee
    ctx.fillStyle = "rgba(235,245,250,.35)"; ctx.beginPath(); ctx.moveTo(-20, -30); ctx.lineTo(20, -30); ctx.lineTo(15, 34); ctx.lineTo(-15, 34); ctx.closePath(); ctx.fill(); ctx.fillStyle = lin(ctx, 0, -18, 0, 32, "#5a3216", "#b98552", "#f0dcb8"); ctx.beginPath(); ctx.moveTo(-18.5, -18); ctx.lineTo(18.5, -18); ctx.lineTo(14.5, 32); ctx.lineTo(-14.5, 32); ctx.closePath(); ctx.fill();
    ctx.fillStyle = "rgba(255,255,255,.4)"; for (const [a, b, r] of [[-7, -10, 0.3], [6, -13, -0.2], [2, 0, 0.5]]) { ctx.save(); ctx.translate(a, b); ctx.rotate(r); rr(ctx, -6, -6, 12, 12, 2); ctx.fill(); ctx.restore(); } line(ctx, "#e8505a", 3.4, [[6, 20], [16, -44]]);
  }
  ctx.restore();
}

function drawDrawer(ctx, s, g, clock) {
  const S = g.small, c = cells(s, g);
  for (const b of c.parts) {
    const here = b.p === s.part && b.r === variantR(s) && !s.burnt, held = s._drag?.what === "new" && s._drag.moved && s._drag.p === b.p && s._drag.r === b.r;
    ctx.fillStyle = "rgba(255,226,170,.1)"; rr(ctx, b.x + (S ? 2 : 4), b.y + (S ? 4 : 11), b.w - (S ? 4 : 8), b.h - (S ? 8 : 22), S ? 3 : 6); ctx.fill();
    const hot = s._hover === `cell-${b.p}-${b.r}` && !here;
    if (hot) { ctx.strokeStyle = "#ffd24a"; ctx.lineWidth = S ? 1.5 : 2.5; ctx.stroke(); }
    const z = Math.min((b.w - (S ? 8 : 20)) / 220, (b.h * 0.5) / 80) * (S ? 1.12 : 1);
    ctx.save(); ctx.translate(b.cx, b.cy - (hot ? 3 : s.part === "none" && !s._drag ? (S ? 1.5 : 4) * Math.abs(Math.sin(clock * 2.6 - b.cx * 0.02)) : 0)); ctx.scale(z, z); ctx.globalAlpha = here || held ? 0.22 : 1;
    if (!here && !held) cast(ctx, "rgba(0,0,0,.4)", 5, 3);
    drawPart(ctx, s, b.p, b.r, g, { tray: true, clock }); ctx.restore();
    fit(ctx, here ? "đang kẹp" : partName(s, b.p, b.r), b.cx, b.y + b.h - (S ? 9.5 : 22), b.w - (S ? 6 : 14), { size: S ? 9 : 13, weight: 700, color: here ? "#c9a777" : CREAM, align: "center" });
  }
  // odds and ends in the unused part of the drawer
  if (c.free.w > 40) for (let i = 0; i < Math.floor(c.free.w / (S ? 24 : 34)); i++) {
    const x = c.free.x + (S ? 14 : 24) + i * (S ? 24 : 34) + rnd(i, 1) * 8, y = g.box.y + g.box.h * (0.3 + rnd(i, 2) * 0.4), z = S ? 0.5 : 1;
    ctx.save(); ctx.translate(x, y); ctx.rotate(rnd(i, 3) * 6); ctx.scale(z, z); ctx.globalAlpha = 0.75;
    if (i % 3 === 0) { line(ctx, "#aab0ba", 4, [[0, 0], [0, 16]]); ctx.fillStyle = "#ced3da"; disc(ctx, 0, 0, 6); ctx.fill(); line(ctx, "#5e646e", 1.6, [[-4, 0], [4, 0]]); }
    else if (i % 3 === 1) { line(ctx, "#9aa0a8", 1.6, [[-20, 0], [20, 0]]); ctx.fillStyle = "rgba(210,232,240,.6)"; rr(ctx, -10, -4.5, 20, 9, 4); ctx.fill(); ctx.fillStyle = "#c9ced6"; rr(ctx, -13, -5, 6, 10, 2); ctx.fill(); rr(ctx, 7, -5, 6, 10, 2); ctx.fill(); }
    else { ctx.strokeStyle = "#c9a13c"; ctx.lineWidth = 3.4; disc(ctx, 0, 0, 7); ctx.stroke(); }
    ctx.restore();
  }
  const d = c.device;
  ctx.fillStyle = "rgba(255,226,170,.16)"; rr(ctx, d.x + (S ? 2 : 6), d.y + (S ? 4 : 11), d.w - (S ? 4 : 12), d.h - (S ? 8 : 22), S ? 3 : 6); ctx.fill();
  drawDevice(ctx, s, d, S, clock);
  const owner = JOBS[s.job].owner || "Cà phê của em";
  fit(ctx, S ? owner.split(" của ")[0] : owner, d.x + d.w / 2, d.y + d.h - (S ? 9.5 : 22), d.w - (S ? 6 : 18), { size: S ? 9 : 12.5, weight: 700, color: s.solved ? "#ffe17a" : CREAM, align: "center" });
  if (c.warn.w) {
    const b = c.warn; ctx.save(); ctx.translate(b.x + b.w / 2 - 2, b.y + b.h / 2); ctx.rotate(-0.015); cast(ctx, "rgba(0,0,0,.4)", 6, 3); ctx.fillStyle = "#ffd23e"; rr(ctx, -b.w / 2 + 8, -34, b.w - 16, 68, 5); ctx.fill(); ctx.restore();
    ctx.fillStyle = "#2a2320"; ctx.beginPath(); ctx.moveTo(b.x + 28, b.y + 31); ctx.lineTo(b.x + 43, b.y + 58); ctx.lineTo(b.x + 13, b.y + 58); ctx.closePath(); ctx.fill(); txt(ctx, "!", b.x + 28, b.y + 49, { size: 17, weight: 800, color: "#ffd23e", align: "center" });
    block(ctx, "Chỉ dùng pin, nguồn tới 12 V. Không bao giờ thử với ổ điện: chết người!", b.x + 50, b.y + 19, b.w - 66, [[12.5, 4, 15], [11.5, 4, 14.5], [10.5, 5, 12.5]], { weight: 800, color: "#2a2320" });
  }
}

const GLYPH = ["★", "1", "2", "3", "4", "5", "6"];
function drawTag(ctx, s, b, S) {
  const on = s.job === b.job, won = s.won.includes(b.job), hot = s._hover === b.id;
  ctx.save(); ctx.translate(b.x + b.w / 2, b.y); if (!S) { ctx.rotate(on ? 0 : (b.job % 2 ? 0.05 : -0.05)); line(ctx, "#cbb48a", 1.6, [[0, 7], [0, -24]]); }
  cast(ctx, "rgba(0,0,0,.45)", S ? 2 : 6, S ? 1 : 3);
  const w = b.w, h = b.h + (on && !S ? 6 : 0), c = S ? 4 : 8;
  ctx.fillStyle = on ? "#ffd24a" : won ? "#bfe3bf" : hot ? "#fff1cf" : "#e4cf9f"; ctx.beginPath(); ctx.moveTo(-w / 2 + c, 0); ctx.lineTo(w / 2 - c, 0); ctx.lineTo(w / 2, c); ctx.lineTo(w / 2, h); ctx.lineTo(-w / 2, h); ctx.lineTo(-w / 2, c); ctx.closePath(); ctx.fill(); ctx.shadowColor = "transparent";
  if (!S) { ctx.fillStyle = "#3a2a1c"; disc(ctx, 0, 7, 2.6); ctx.fill(); }
  txt(ctx, GLYPH[b.job], 0, S ? h / 2 + 0.5 : h * 0.58, { size: S ? 12 : 20, weight: 800, color: "#4a2c10", align: "center" });
  if (won) { ctx.fillStyle = GOOD; disc(ctx, w / 2 - (S ? 2 : 3), h - (S ? 2 : 3), S ? 4.4 : 8.5); ctx.fill(); line(ctx, "#fff", S ? 1.2 : 2.2, S ? [[w / 2 - 4, h - 2], [w / 2 - 2.6, h - 0.6], [w / 2, h - 3.6]] : [[w / 2 - 7, h - 3], [w / 2 - 4, h], [w / 2 + 1, h - 7]]); }
  ctx.restore();
}
function drawSheet(ctx, s, g, list) {
  const S = g.small, tags = list.filter(b => b.kind === "tag"), line1 = lifted(s) ? { tone: "do", text: "Mạch hở: chỉ cần rời ra ở một chỗ là dòng điện ngừng trong cả mạch, I = 0." } : say(s);
  const color = { ask: "#33210f", do: "#33210f", good: GOOD, warn: WARN }[line1.tone];
  const title = s.job ? `Phiếu ${s.job}: ${JOBS[s.job].name}` : JOBS[0].name;
  if (S) {
    ctx.fillStyle = "#f6e6c0"; ctx.fillRect(0, 0, g.w, g.head); ctx.fillStyle = "#4a3324"; ctx.fillRect(tags[0].x - 5, 0, g.w, 27); ctx.fillStyle = "rgba(60,30,8,.4)"; ctx.fillRect(0, g.head, g.w, 1.5);
    fit(ctx, title, 6, 9, tags[0].x - 14, { size: 11, weight: 800, color: RUST });
    // the first line runs beside the tags, so the text starts under them when it is long
    block(ctx, line1.text, 6, 26, g.w - 12, [[11.5, 2, 13], [10.5, 2, 12.5], [9.6, 2, 12], [8.8, 3, 9.4]], { weight: 700, color });
  } else {
    const w = Math.min(tags[0].x - 34, 590);
    ctx.save(); cast(ctx, "rgba(0,0,0,.5)", 10, 5); ctx.fillStyle = lin(ctx, 0, 6, 0, 96, "#fbeecb", "#edd9a8"); rr(ctx, 16, 7, w, g.head - 13, 5); ctx.fill(); ctx.restore();
    ctx.fillStyle = "rgba(213,55,47,.85)"; disc(ctx, 28, 17, 5); ctx.fill(); ctx.fillStyle = "rgba(255,255,255,.5)"; disc(ctx, 26.5, 15.5, 1.6); ctx.fill();
    txt(ctx, title, 42, 22, { size: 15, weight: 800, color: RUST });
    block(ctx, line1.text, 30, 34, w - 30, [[17, 2, 23], [16, 2, 22], [15, 3, 18.5], [14, 3, 17.5]], { weight: 700, color });
  }
  for (const b of tags) drawTag(ctx, s, b, S);
}

/** What is assumed, what is only a drawing, and the safety rule. */
function footer(s, S) {
  const model = tray(s).some(c => c.p === "lamp");
  if (S) return ["⚠ Chỉ dùng pin, nguồn tới 12 V. Không bao giờ thử với ổ điện: chết người!", model ? "Đèn, LED tính theo mô hình đơn giản. Electron vẽ nhanh hơn thật rất nhiều." : "Electron thật trong dây nối trôi chậm hơn 1 mm/s. Hình không theo tỉ lệ."];
  return [model
    ? "Đèn và LED tính theo mô hình đơn giản, đo khi đã ổn định. Trong dây nối, electron thật trôi chưa tới 1 mm mỗi giây; ở đây phóng đại, chỉ so được khi cùng thang đo."
    : "Trong dây nối, electron thật trôi chưa tới 1 mm mỗi giây; ở đây phóng đại, chỉ so được khi cùng thang đo. Bỏ qua điện trở của dây nối và ampe kế. Hình không theo tỉ lệ."];
}

// ---------- mount ----------
const near = (now, want, rate, dt) => (Math.abs(want - now) < 1e-4 ? want : now + (want - now) * (1 - Math.exp(-rate * dt)));
const slide = (now, want, speed, dt) => (now < want ? Math.min(want, now + speed * dt) : Math.max(want, now - speed * dt));

const PANEL_PARTS = s => [{ p: "none", r: 0 }, ...tray(s)];
/** The job sheet again, as text and buttons: the whole job can be done from the keyboard. */
function sheetControl(box, api) {
  const p = document.createElement("p"), row = document.createElement("div");
  p.setAttribute("aria-live", "polite");
  p.style.cssText = "margin:0;padding:10px 12px;font-size:14px;line-height:1.45;font-weight:600;background:#fdf3d9;border:1px solid #ecd6a4;border-radius:10px;color:#4a2c10";
  row.style.cssText = "display:flex;flex-direction:column;gap:6px";
  box.append(p, row);
  let shown = "";
  return () => {
    const s = api.state, list = options(s);
    p.textContent = glue(say(s).text);
    const key = `${s.job}${phase(s)}${s.solved}${variantOf(s)}${list.map(o => o.value)}`;
    if (key === shown) return;
    shown = key;
    row.replaceChildren(...list.map(o => { const b = document.createElement("button"); b.type = "button"; b.textContent = o.label; b.addEventListener("click", () => take(api.state, api, o.value)); return b; }));
  };
}
function partControl(box, api) {
  const label = document.createElement("label"), head = document.createElement("span"), select = document.createElement("select");
  label.className = "row"; head.className = "row-head"; head.textContent = "Linh kiện giữa hai kẹp"; label.append(head, select); box.append(label);
  const idOf = t => `${t.p}/${t.r}`;
  select.addEventListener("change", () => { const t = PANEL_PARTS(api.state).find(q => idOf(q) === select.value); if (t && attach(api.state, api, t.p, t.r)) param(api.state, api, "part"); });
  return () => {
    const s = api.state;
    select.replaceChildren(...PANEL_PARTS(s).map(t => { const o = document.createElement("option"); o.value = idOf(t); o.textContent = partName(s, t.p, t.r); return o; }));
    select.value = s.part === "none" ? "none/0" : `${s.part}/${variantR(s)}`;
    select.disabled = traySealed(s);
  };
}

mount({
  slug: "dinh-luat-ohm",
  version: "1.0.0",
  title: "Định luật Ohm",
  hint: "Buổi tối ở tiệm sửa đồ điện, có 6 phiếu việc. Kéo linh kiện vào giữa hai kẹp cá sấu, xoay núm nguồn, xem electron trôi, kim ampe kế quay và bút chấm điểm lên giấy.",
  initialState,
  sanitize,
  transport: false,
  step(s, dt, api) {
    wake(s);
    s._clock += dt;
    const q = now(s), full = fullScale(s);
    const flow = drift(q.i, full) * dt;
    s._phase = (s._phase + flow) % 1;
    s._travel = (s._travel ?? 0) + flow;
    s._needle = near(s._needle, Math.min(1.05, Math.abs(q.i) / full), 9, dt);
    s._pen.u = near(s._pen.u, q.u, 16, dt); s._pen.i = near(s._pen.i, readI(s, q.i), 16, dt);
    if (s._drag?.what !== "knob") s._knob = near(s._knob, s.voltage, 14, dt);
    s._swap = slide(s._swap, s.flip ? 1 : 0, 1.9, dt);
    s._side = slide(s._side, s.side === "before" ? 0 : 1, 3.2, dt);
    s._full = near(s._full, full, 9, dt);
    s._quad = slide(s._quad, quads(s) ? 1 : 0, 2.4, dt);
    s._bite = Math.min(1, s._bite + dt * 3.4);
    s._glow = near(s._glow, glowOf(s, q), 7, dt);
    s._lid = slide(s._lid ?? (s.solved ? 1 : 0), s.solved && s.job === 5 ? 1 : 0, 1.4, dt);
    s._shake = Math.max(0, (s._shake ?? 0) - dt * 2.2);
    if (s._fly && (s._fly.t += dt * 3.4) >= 1) s._fly = null;
    if (s._heat !== null && (s._heat += dt) > 1.7) endTrial(s, api);
    s._warm = near(s._warm, s.job === 4 && !q.open ? trial(s).I / trial(s).need : 0, s._heat !== null ? 2.6 : 1.6, dt);
    s._hatch = s.job === 4 && s.solved ? Math.min(1, s._hatch + dt * 0.7) : 0;
    if (s._smoke != null && (s._smoke += dt) > 2.2) s._smoke = null;
    if (s._party != null && (s._party += dt) > 2.8) s._party = null;
    if (s._toast && (s._toast.t -= dt) <= 0) s._toast = null;
  },
  controls: [
    { type: "custom", render: sheetControl },
    {
      type: "select", key: "job", label: "Phiếu việc",
      options: [1, 2, 3, 4, 5, 6, 0].map(value => ({ value, label: value ? `${value}. ${JOBS[value].name}` : JOBS[0].name })),
      onChange: s => toJob(s, s.job),
    },
    { type: "button", label: "Đổi cặp, đơn hoặc hộp khác", visible: hasVariant, action: another },
    { type: "heading", label: "Trên bàn" },
    {
      type: "slider", key: "voltage", label: "Hiệu điện thế U", min: 0, max: U_MAX, step: U_STEP, unit: "V", digits: 1, disabled: knobLocked,
      onChange(s) { s._turned = true; if (s.job === 4) s.last = "none"; }, onCommit: settle,
    },
    { type: "custom", render: partControl },
    { type: "button", label: "Bật điện", primary: true, visible: s => s.job === 4, disabled: s => !canSwitch(s), action: powerOn },
    { type: "checkbox", key: "flip", label: "Đổi chỗ hai kẹp (đảo chiều)", onChange: reverse },
    { type: "select", key: "side", label: "Ampe kế đặt ở", options: [{ value: "before", label: "Trước linh kiện (phía cực +)" }, { value: "after", label: "Sau linh kiện (phía cực −)" }], onChange: meterMoved },
    { type: "button", label: "Lấy giấy mới", disabled: s => s.notes.length < 2, action: freshPaper },
    { type: "heading", label: "Tùy chỉnh" },
    { type: "select", key: "ohm", label: "Điện trở tự chọn (loại chịu 20 W)", options: OHMS.map(value => ({ value, label: ohms(value).text })), visible: s => !s.job, onChange: settle },
    { type: "checkbox", key: "curve", label: "Đường đặc trưng vôn–ampe (lớp 11)", disabled: s => !!s.job && !s.solved },
  ],
  readouts: [
    { label: "U giữa hai đầu linh kiện", value: s => { const q = now(s); return q.open ? "–" : `${num(q.u)} V`; } },
    { label: "I qua linh kiện", value: s => { const q = now(s), a = amps(readI(s, q.i), fullScale(s)); return `${s.job === 5 && q.i ? "≈ " : ""}${a.text}`; } },
    { label: "Tỉ số U : I", value: s => { const q = now(s), i = readI(s, q.i); return !i ? "–" : hidesR(s) ? "? (trả lời đã)" : ohms(q.u / i).text; } },
    { label: "Công suất P = U·I", value: s => { const q = now(s); return q.open ? "–" : `${num(q.u * readI(s, q.i), fullScale(s) <= 0.12 ? 3 : 2)} W`; } },
  ],
  pointer: {
    down(p, s, api, view) {
      wake(s);
      const g = geo(view);
      const b = buttons(s, g).find(q => !q.off && inside(q, p, g.small ? 1 : 3));
      if (b) { s._press = b.id; return true; }
      const hit = grab(s, g, p);
      if (!hit) return false;
      if (hit.what === "knob" && knobLocked(s)) { toast(s, s._heat !== null ? "Đang chạy thử, chờ chút nhé" : s.solved ? "Trứng nở rồi, xong việc!" : `Máy này luôn chạy ${num(orderOf(s).U)} V, chỉ chọn dây thôi`); return false; }
      if (hit.what === "new" && traySealed(s)) { toast(s, s.solved ? "Trứng nở rồi, xong việc!" : "Đang chạy thử, chờ chút nhé"); return false; }
      const q = g.slot[s.side];
      const at = hit.what === "meter" ? q : hit.what === "red" || hit.what === "black" ? clipAt(s, g, hit.what) : hit.what === "part" ? { x: g.cx, y: g.cy } : p;
      s._drag = { ...hit, sx: p.x, sy: p.y, x: p.x, y: p.y, ox: at.x - p.x, oy: at.y - p.y, moved: false };
      if (hit.what === "knob") Object.assign(s._drag, { a: Math.atan2(p.y - g.knob.y, p.x - g.knob.x), acc: s.voltage, start: s.voltage });
      return true;
    },
    move(p, s, api, view) {
      const d = s._drag;
      if (!d) return;
      const g = geo(view);
      d.x = p.x; d.y = p.y;
      if (!d.moved && Math.hypot(p.x - d.sx, p.y - d.sy) > (d.what === "knob" ? 3 : 6)) {
        d.moved = true;
        if (s._heat !== null && ["red", "black", "meter", "part"].includes(d.what)) powerOff(s, api);
      }
      if (d.what !== "knob" || !d.moved) return;
      const dx = p.x - g.knob.x, dy = p.y - g.knob.y;
      if (Math.hypot(dx, dy) < g.knob.r * 0.22) return; // over the axle an angle means nothing
      const a = Math.atan2(dy, dx);
      const turn = Math.atan2(Math.sin(a - d.a), Math.cos(a - d.a));
      d.a = a;
      d.acc = clamp(d.acc + (turn / (2 * DIAL)) * U_MAX, 0, U_MAX);
      s._knob = d.acc;
      s._turned = true;
      if (setVoltage(s, d.acc)) api.sync();
    },
    up(p, s, api, view) {
      const g = geo(view);
      if (s._press) {
        const b = buttons(s, g).find(q => q.id === s._press);
        s._press = null;
        if (b && inside(b, p, 5)) press(s, api, b);
        return;
      }
      const d = s._drag;
      s._drag = null;
      if (!d) return;
      const x = d.x + d.ox, y = d.y + d.oy;
      if (d.what === "knob") {
        if (!d.moved) {
          const r = Math.hypot(p.x - g.knob.x, p.y - g.knob.y), a = Math.atan2(p.x - g.knob.x, g.knob.y - p.y);
          if (r < g.knob.r * 0.95 || Math.abs(a) > DIAL + 0.25) return toast(s, "Giữ mép núm rồi xoay theo vòng");
          s._turned = true;
          setVoltage(s, ((clamp(a, -DIAL, DIAL) + DIAL) / (2 * DIAL)) * U_MAX); // a tap on the scale
        }
        if (s.voltage !== d.start) { settle(s, api); param(s, api, "voltage"); }
      } else if (d.what === "red" || d.what === "black") {
        if (!d.moved) return toast(s, "Kéo kẹp này sang đầu kia để đảo chiều");
        const right = (d.what === "red") === s.flip; // the end this clip bites now
        if (x > g.cx !== right && Math.abs(x - g.cx) > 20 * g.k && Math.abs(y - g.cy) < 130 * g.k + 14) {
          swapClips(s);
          s._swap = s.flip ? 0.72 : 0.28;
          s._bite = 0.2;
          reverse(s, api);
          param(s, api, "flip");
        } else s._bite = 0.2;
      } else if (d.what === "meter") {
        if (!d.moved) return toast(s, "Kéo ampe kế sang dây bên kia thử xem");
        s._side = clamp((x - g.slot.before.x) / (g.slot.after.x - g.slot.before.x), 0, 1);
        if (moveMeter(s, x < g.cx ? "before" : "after")) { meterMoved(s, api); param(s, api, "side"); }
      } else if (d.what === "part") {
        if (!d.moved) return;
        if (nearBench(g, p)) { s._fly = { x, y, k: g.k, t: 0 }; s._bite = 0; } else if (attach(s, api, "none", 0)) param(s, api, "part");
      } else if (d.what === "new") {
        if (d.moved && !nearBench(g, p)) return;
        if (attach(s, api, d.p, d.r, { x: d.moved ? p.x : d.cell.cx, y: d.moved ? p.y : d.cell.cy, k: g.k * (d.moved ? 0.9 : 0.4) })) param(s, api, "part");
      }
    },
    hover(p, s, api, view) {
      if (s._clock === undefined) return;
      const g = geo(view);
      const b = buttons(s, g).find(q => !q.off && inside(q, p, 2));
      const hit = b ? null : grab(s, g, p);
      s._hover = b ? b.id : !hit ? null : hit.what === "new" ? `cell-${hit.p}-${hit.r}` : hit.what;
      document.querySelector("canvas").style.cursor = b ? "pointer" : hit ? "grab" : "";
    },
  },
  draw(ctx, s, view) {
    wake(s);
    const g = geo(view), S = g.small, clock = s._clock, q = now(s);
    const list = buttons(s, g);
    ctx.drawImage(backdrop(g), 0, 0, g.w, g.h);
    drawDrawer(ctx, s, g, clock);
    drawPaper(ctx, s, g, q, clock);
    drawTable(ctx, s, g, list);
    list.filter(b => b.kind === "note").forEach((b, i) => drawNote(ctx, s, g, b, i));
    const tear = list.find(b => b.kind === "tear");
    if (tear) { const hot = s._hover === "tear"; ctx.fillStyle = hot ? "#f3dcae" : "#f7ead0"; rr(ctx, tear.x, tear.y, tear.w, tear.h, S ? 3 : 5); ctx.fill(); ctx.strokeStyle = "rgba(122,74,34,.5)"; ctx.lineWidth = 1; ctx.stroke(); fit(ctx, "Giấy mới", tear.x + tear.w / 2, tear.y + tear.h / 2 + 0.5, tear.w - 6, { size: S ? 9 : 13, weight: 700, color: "#7a4a22", align: "center" }); }
    drawBench(ctx, s, g, q, clock);
    drawSheet(ctx, s, g, list);
    // a part in the hand
    const d = s._drag;
    if (d?.moved && (d.what === "new" || d.what === "part")) {
      ctx.save(); ctx.translate(d.x + d.ox, d.y + d.oy - (S ? 8 : 6)); ctx.scale(g.k, g.k); cast(ctx, "rgba(0,0,0,.45)", 16, 12);
      drawPart(ctx, s, d.p, d.r, g, { tray: true, clock }); ctx.restore();
    }
    if (s._toast) {
      const size = S ? 11 : 15; font(ctx, size, 700);
      const w = Math.min(g.mat.w - 8, ctx.measureText(s._toast.text).width + (S ? 16 : 28)), h = S ? 22 : 34, y = g.supply.y - (S ? 14 : 20);
      ctx.save(); ctx.globalAlpha = Math.min(1, s._toast.t * 3); cast(ctx, "rgba(0,0,0,.5)", 10, 4); ctx.fillStyle = "#33210f"; rr(ctx, g.cx - w / 2, y - h / 2, w, h, h / 2); ctx.fill(); ctx.shadowColor = "transparent";
      fit(ctx, s._toast.text, g.cx, y + 0.5, w - (S ? 10 : 18), { size, weight: 700, color: "#ffe9b8", align: "center" }); ctx.restore();
    }
    if (s._party != null) for (let i = 0; i < 64; i++) {
      const t = s._party, z = S ? 0.55 : 1;
      ctx.save(); ctx.globalAlpha = clamp(2.8 - t, 0, 1); ctx.fillStyle = ["#ffd24a", "#e8641b", "#4bb393", "#e0584e", "#6fb7ea"][i % 5];
      ctx.translate(rnd(i, 1) * g.w + Math.sin(t * 3 + i) * 14, -20 + (t * (0.35 + rnd(i, 2) * 0.4) - rnd(i, 3) * 0.25) * g.h); ctx.rotate(t * 5 + i); ctx.fillRect(-4 * z, -2.5 * z, 8 * z, 5 * z); ctx.restore();
    }
    ctx.fillStyle = "rgba(38,20,8,.92)"; ctx.fillRect(0, g.h - g.foot, g.w, g.foot);
    footer(s, S).forEach((t, i) => fit(ctx, t, g.w / 2, g.h - g.foot + (S ? 6 + i * 9.5 : g.foot / 2), g.w - (S ? 8 : 24), { size: S ? 9 : 12, weight: 600, color: i || !S ? "#ecd9b8" : "#ffe17a", align: "center" }));
  },
});
