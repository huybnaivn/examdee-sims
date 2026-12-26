import { mount, fmt, clamp } from "../../kit/v1/kit.js";
import {
  ELEMENTS, MAX_Z, MAX_N, KINDS, KEY, LIMIT, STADIUM, FRAME, SPECK, JOBS, JOB_IDS, STAR_JOBS, PLATES, SKIES, SPECIMENS, ORDERS,
  initialState, sanitize, describe, chargeText, chargeFull, FATE_LABEL, balanceMass, ELECTRON_AMU, magnification, maxZoom, atomDiameter, nucleusDiameter, nucleusInStadium,
  sci, lengthText, roughly, veiled, atStart, specimenOf, startJob, change, changed, advance, talk, deliver, nextOrder, currentOrder,
} from "./model.js";

const FONT = 'system-ui, -apple-system, "Segoe UI", Roboto, sans-serif';
const TAU = Math.PI * 2;
const HUE = { proton: "#ff7a55", neutron: "#c9c5e6", electron: "#46cbff" };
const ROLE = { proton: "đổi tên", neutron: "chỉ thêm nặng", electron: "đổi điện tích" }; // what each part decides, filled in when discovered
const ROLE_JOB = { proton: "proton", neutron: "neutron", electron: "electron" };
const INK = "#1c2146", CREAM = "#fff5dd", AMBER = "#ffb52e", TEAL = "#63e6d4", GOOD = "#15794f", WARN = "#b4480f";
const SKY_NAMES = { earth: "Trái Đất về đêm", ringed: "Hành tinh có vành", nebula: "Tinh vân" };
const SHELL = [0.44, 0.63, 0.81, 0.98]; // shell radii as fractions of the atom's radius: a drawing convention
const DIAL_MAX = 50; // amu
const easeOut = t => 1 - (1 - t) ** 3;
const rnd = (a, b = 1) => { const v = Math.sin(a * 12.9898 + b * 78.233) * 43758.5453; return v - Math.floor(v); };

// ---------- layout ----------
function geo(view, s) {
  const { w, h } = view;
  const small = w < 620 || h < 540;
  const foot = small ? 13 : 22;
  const tabsH = small ? 33 : 58;
  const say = { x: small ? 4 : 14, y: tabsH, w: w - (small ? 8 : 28), h: small ? 76 : 100 };
  const benchH = small ? 58 : 116;
  const bench = { y: h - foot - benchH, h: benchH };
  const top = say.y + say.h + (small ? 4 : 10), bottom = bench.y - (small ? 4 : 10);
  const zoom = s.job === "zoom";
  const leftW = small ? 100 : 214, plateW = small ? 26 : 60;
  const pan = small ? 9 : 20; // weighing pan below the ring
  const sway = small ? 18 : 62;
  const thick = small ? 5 : 14;
  const ring = Math.max(50, Math.min((w - leftW - plateW) / 2 - (small ? 6 : 19) - 2, (bottom - top - pan) / 2 - 1, small ? 150 : 260));
  const R = ring - thick;
  const cx = leftW + (w - leftW - plateW) / 2, cy = top + ring + Math.max(0, (bottom - top - pan - 2 * ring) / 2);
  const er = clamp(R * 0.042, 3.6, 8.5);
  const dialR = small ? 31 : 72;
  // the badge and the balance stand next to the ring, whatever the height of the stage
  const dial = { x: (leftW - (small ? 8 : 22)) / 2 + (small ? 5 : 16), y: Math.min(bottom, cy + ring + pan + 1) - dialR - (small ? 16 : 32), r: dialR };
  const badgeH = Math.min(small ? 122 : 236, dial.y - dialR - (small ? 4 : 8) - top);
  const badge = { x: small ? 5 : 16, y: dial.y - dialR - (small ? 4 : 8) - badgeH, w: leftW - (small ? 8 : 22), h: badgeH };
  const plate = { x: w - (small ? 13 : 32), y: cy, h: ring * (small ? 1.1 : 1.05), w: small ? 13 : 26, r: small ? 11.5 : 19 };
  const port = Math.min((w - (small ? 18 : 70)) / 4, (bottom - top - (small ? 32 : 58)) / 2);
  const ports = { r: port, y: top + port + (small ? 3 : 6) + Math.max(0, (bottom - top - 2 * port - (small ? 32 : 58)) / 2), x: [w / 2 - port - (small ? 4 : 14), w / 2 + port + (small ? 4 : 14)] };
  const lever = { x0: small ? 40 : 90, x1: w - (small ? 40 : 90), y: bench.y + benchH * (small ? 0.5 : 0.46) };
  return { w, h, small, foot, tabsH, say, bench, top, bottom, zoom, leftW, plateW, pan, sway, ring, R, thick, cx, cy, er, badge, dial, plate, ports, lever };
}

const cellOf = (g, kind) => {
  const pad = g.small ? 4 : 12, gap = g.small ? 4 : 12;
  const w = (g.w - 2 * pad - 2 * gap) / 3, i = KINDS.indexOf(kind);
  const c = { x: pad + i * (w + gap), y: g.bench.y + (g.small ? 2 : 6), w, h: g.bench.h - (g.small ? 4 : 12) };
  c.r = g.small ? 11.5 : 18; // round buttons
  c.plus = { x: c.x + w - c.r - (g.small ? 4 : 12), y: c.y + c.r + (g.small ? 3 : 9) };
  c.minus = { x: c.plus.x, y: c.y + c.h - c.r - (g.small ? 3 : 9) };
  c.mouth = { x: c.x + (g.small ? 15 : 58), y: c.y + (g.small ? 14 : 30) };
  return c;
};
const tabAt = (g, i) => ({ x: (g.w / JOB_IDS.length) * (i + 0.5), y: (g.small ? 11.5 : 21) + (i % 2 ? 1 : -1) * (g.small ? 1 : 2.5) });

/** Buttons drawn in the scene. Each also exists in the panel. */
function buttons(s, g) {
  const out = [];
  JOB_IDS.forEach((id, i) => { const p = tabAt(g, i); out.push({ id: `tab-${id}`, kind: "tab", job: id, i, x: p.x, y: p.y, w: g.w / JOB_IDS.length, h: g.tabsH }); });
  const line = s._line ?? talk(s);
  const row = [];
  if (line.choices) for (const [id, text] of JOBS[s.job].choices) row.push({ id: `guess-${id}`, text, guess: id });
  else if (s.job === "orders") {
    if (s.sent === "yes") row.push({ id: "next-order", text: "Đơn tiếp theo", main: true });
    else row.push({ id: "deliver", text: "Giao cho khách", main: true });
    if (s.done.includes("orders") && s.sent === "yes") row.push({ id: "next-job", text: "Việc tiếp theo" });
  } else if (s.step === 2) {
    if (g.zoom) for (const k of Object.keys(SPECIMENS)) row.push({ id: `atom-${k}`, text: ELEMENTS[SPECIMENS[k][0] - 1].name.toLowerCase(), atom: k, on: specimenOf(s) === k });
    row.push({ id: "next-job", text: g.zoom && g.small ? "Tiếp" : "Việc tiếp theo", main: true });
  }
  const left = g.say.x + (g.small ? 40 : 104), room = g.say.x + g.say.w - left - (g.small ? 6 : 14);
  const gap = g.small ? 4 : 10, bw = Math.min(g.small ? 150 : 236, (room - gap * (row.length - 1)) / Math.max(1, row.length)), bh = g.small ? 24 : 34;
  row.forEach((b, i) => out.push({ ...b, kind: "pill", x: left + i * (bw + gap), y: g.say.y + g.say.h - bh - (g.small ? 4 : 9), w: bw, h: bh }));
  if (g.zoom) {
    const r = g.small ? 13 : 19, y = g.lever.y;
    out.push({ id: "zoom-out", kind: "round", text: "−", by: -8, x: g.lever.x0 - (g.small ? 24 : 48), y, r }, { id: "zoom-in", kind: "round", text: "+", by: 8, x: g.lever.x1 + (g.small ? 24 : 48), y, r });
    return out;
  }
  out.push({ id: "badge", kind: "badge", ...g.badge });
  for (const sign of ["plus", "minus"]) out.push({ id: `plate-${sign}`, kind: "sign", sign, x: g.plate.x, y: g.plate.y + (sign === "plus" ? -1 : 1) * (g.plate.h / 2 + g.plate.r + (g.small ? 3 : 7)), r: g.plate.r });
  for (const kind of KINDS) { const c = cellOf(g, kind); out.push({ id: `take-${kind}`, kind: "round", take: kind, text: "−", x: c.minus.x, y: c.minus.y, r: c.r }); }
  return out;
}
const isDisc = b => b.r != null;
const inButton = (b, p, pad = 0) =>
  isDisc(b) ? Math.hypot(p.x - b.x, p.y - b.y) <= b.r + pad + 1
  : b.kind === "tab" ? Math.abs(p.x - b.x) <= b.w / 2 && p.y <= b.h
  : p.x >= b.x - pad && p.x <= b.x + b.w + pad && p.y >= b.y - pad && p.y <= b.y + b.h + pad;
const cellAt = (g, p) => (g.zoom ? null : KINDS.find(k => { const c = cellOf(g, k); return p.x >= c.x && p.x <= c.x + c.w && p.y >= c.y - 4 && p.y <= c.y + c.h + 4; }));
const atomX = (s, g) => g.cx + (s._sway ?? 0) * g.sway;

/** Where `n` equal balls settle when pulled to one point, in ball radii from it: found once by letting them roll, then kept. */
const packs = [];
function pack(n) {
  if (packs[n]) return packs[n];
  const at = Array.from({ length: n }, (_, i) => ({ x: 1.5 * Math.sqrt(i) * Math.cos(i * 2.39996 + 0.4), y: 1.5 * Math.sqrt(i) * Math.sin(i * 2.39996 + 0.4) }));
  for (let k = 0; k < 260; k++) {
    for (const a of at) { a.x *= 0.985; a.y *= 0.985; }
    for (let i = 0; i < n; i++) for (let j = 0; j < i; j++) {
      const a = at[i], b = at[j], x = a.x - b.x, y = a.y - b.y, d = Math.hypot(x, y) || 0.01, push = (1.86 - d) / 2;
      if (push > 0) { a.x += (x / d) * push; a.y += (y / d) * push; b.x -= (x / d) * push; b.y -= (y / d) * push; }
    }
  }
  const mx = at.reduce((q, a) => q + a.x, 0) / Math.max(1, n), my = at.reduce((q, a) => q + a.y, 0) / Math.max(1, n);
  for (const a of at) { a.x -= mx; a.y -= my; a.r = Math.hypot(a.x, a.y); }
  at.sort((a, b) => a.r - b.r);
  // the order in which protons take these places: each time the place with the fewest protons around it
  const near = i => at.reduce((q, b) => q + (b.turn != null ? 1 / (0.2 + Math.hypot(b.x - at[i].x, b.y - at[i].y) ** 2) : 0), 0);
  for (let turn = 0; turn < n; turn++) {
    let best = -1, least = Infinity;
    for (let i = 0; i < n; i++) if (at[i].turn == null) { const q = near(i); if (q < least - 1e-9) { least = q; best = i; } }
    at[best].turn = turn;
  }
  return (packs[n] = at);
}
const packRadius = n => (pack(n).at(-1)?.r ?? 0) + 1;

// ---------- the particles: springs that hold them, positions are relative to the atom's centre in px ----------
function slots(s, g) {
  const z = s._bits.proton.length, n = s._bits.neutron.length, e = s._bits.electron.length;
  const fate = describe(seen(s)).fate, loose = fate === "none" || fate === "flash";
  const total = z + n;
  const core = g.R * SHELL[0] - g.er - (g.small ? 2 : 5);
  const pr = Math.min(g.small ? 7 : 17, core / packRadius(total)), place = pack(total);
  const list = { proton: [], neutron: [], electron: [] };
  for (let i = 0; i < total; i++) {
    const spread = loose ? pr * Math.min(1.5, core / (pr * packRadius(total)) + 0.12) : pr, r = place[i].r * spread;
    const a = Math.atan2(place[i].y, place[i].x);
    const shake = loose ? Math.sin(s._clock * 9 + i * 2.1) * pr * 0.18 : fate === "radio" || fate === "unsure" ? Math.sin(s._clock * 13 + i * 1.7) * pr * 0.06 : 0;
    list[place[i].turn < z ? "proton" : "neutron"].push({ x: (r + shake) * Math.cos(a), y: (r + shake) * Math.sin(a), i });
  }
  let k = 0;
  for (let left = e; left > 0; k++) {
    const count = Math.min([2, 8, 8, 2][k], left);
    left -= count;
    for (let j = 0; j < count; j++) {
      const a = -Math.PI / 2 + (j * TAU) / count + (k % 2 ? -1 : 1) * s._clock * (0.16 - k * 0.025) + k * 0.4;
      list.electron.push({ x: g.R * SHELL[k] * Math.cos(a), y: g.R * SHELL[k] * Math.sin(a), k });
    }
  }
  return { ...list, pr, loose, fate, core };
}
/** The composition that has really arrived in the ring: what the badge, the balance and the plate react to. */
const seen = s => {
  if (!s._bits) return s;
  const n = kind => s._bits[kind].filter(b => b.in).length;
  return { protons: clamp(n("proton"), 1, MAX_Z), neutrons: n("neutron"), electrons: n("electron") };
};

function wake(s, g) {
  if (s._bits) return;
  s._clock ??= 0;
  s._bits = { proton: [], neutron: [], electron: [] };
  s._out = [];
  s._sparks = [];
  s._sway = pull(s, s);
  s._swayV = 0;
  s._needle = s.protons + s.neutrons;
  s._needleV = 0;
  s._zoomed = s.zoom;
  s._line = talk(s);
  for (const kind of KINDS) for (let i = 0; i < s[KEY[kind]]; i++) s._bits[kind].push({ x: 0, y: 0, vx: 0, vy: 0, in: true });
  settle(s, g);
}
/** Put every particle that is in the ring straight onto its place (first frame, new stage size). */
function settle(s, g) {
  const at = slots(s, g);
  s._size = `${g.w}|${g.h}`;
  for (const kind of KINDS) s._bits[kind].forEach((b, i) => { if (b.in) Object.assign(b, { x: at[kind][i].x, y: at[kind][i].y, vx: 0, vy: 0 }); });
}

/** Direction and size of the pull towards the plate: +1 fully towards it (it stands on the right), −1 away. */
function pull(s, c) {
  const sign = { off: 0, plus: 1, minus: -1 }[s.plate], q = c.protons - c.electrons;
  return -sign * Math.sign(q) * (1 - Math.exp(-Math.abs(q) / 1.6));
}

/** Make the particles in flight agree with the counts in the state. */
function reconcile(s, g, from) {
  if (!s._bits) return;
  for (const kind of KINDS) {
    const list = s._bits[kind], want = s[KEY[kind]], c = cellOf(g, kind);
    let delay = 0;
    while (list.length < want) {
      const p = from?.kind === kind ? from : c.mouth;
      list.push({ x: p.x - atomX(s, g), y: p.y - g.cy, vx: 0, vy: from ? 0 : -260, in: false, wait: delay });
      delay += 0.045;
      from = null;
    }
    while (list.length > want) drop(s, g, kind, list.length - 1);
  }
}
/** Particle i leaves the ring and flies back to its tray. */
function drop(s, g, kind, i) {
  weigh(s, kind, -1);
  const [b] = s._bits[kind].splice(i, 1);
  if (s._near === b) s._near = null;
  s._out.push({ kind, x: b.x + atomX(s, g), y: b.y + g.cy, t: 0 });
}

/** A tag over the balance: what this one particle did to the reading. */
const weigh = (s, kind, sign) => { s._gain = { t: 1.7, text: `${sign > 0 ? "+" : "−"}${kind === "electron" ? fmt(ELECTRON_AMU, 5) : "1"} amu` }; };

// ---------- what the learner does ----------
let G = null; // the last layout, for changes that come from the panel

/** Something changed by the learner's hand: let it come to rest, then judge. */
function disturb(s) {
  s._pending = true;
  s._wait = 0.3;
  s._note = null;
}
const reported = (s, api, kind) => api.emit("particle-change", { particle: kind, protons: s.protons, neutrons: s.neutrons, electrons: s.electrons });

function put(s, api, kind, by, from) {
  const moved = change(s, kind, by);
  if (!moved) {
    s._note = by > 0
      ? (kind === "neutron" ? `Khay đã hết neutron: lò chỉ chứa ${MAX_N} hạt.` : `Lò này chỉ chứa tối đa ${MAX_Z} ${kind}.`)
      : kind === "proton" ? "Phải còn ít nhất 1 proton: không có proton thì không thành nguyên tố nào cả." : `Trong lò không còn ${kind} nào.`;
    s._noteT = 3.4;
    return 0;
  }
  s._last = kind;
  reconcile(s, G, from);
  disturb(s);
  return moved;
}

function guess(s, api, id) {
  s.guess = id;
  s._last = "";
  disturb(s);
  s._wait = 0.05;
  s._line = talk(s);
  api.emit("guess", { job: JOB_IDS.indexOf(s.job) + 1, choice: JOBS[s.job].choices.findIndex(c => c[0] === id) + 1 }, "action");
}
function setPlate(s, api, value) {
  s.plate = value;
  disturb(s);
  s._wait = 0.7; // let it swing first
}
function pickJob(s, api, id) {
  startJob(s, id);
  s._last = "";
  s._pending = false;
  s._note = s._party = null;
  s._quiet = 1.2; // a new job sets out its atom without fireworks
  if (G) reconcile(s, G);
  s._line = talk(s);
}
const nextJob = s => JOB_IDS[(JOB_IDS.indexOf(s.job) + 1) % JOB_IDS.length];

function handOver(s, api) {
  const d = describe(s), outcome = deliver(s);
  s._line = talk(s);
  api.emit("delivered", { order: currentOrder(s).no, correct: outcome === "wrong" ? 0 : 1, protons: d.z, neutrons: d.n, electrons: d.e }, "result");
  if (outcome === "wrong") { s._shake = 0.5; return; }
  s._rocket = 0;
  if (outcome === "correct") api.emit("target-built", { target: currentOrder(s).id }, "goal");
  judge(s, api);
}

/** The change has come to rest: move the job on and report what has been achieved. */
function judge(s, api) {
  s._pending = false;
  for (const r of advance(s)) {
    if (r.type === "guess") api.emit("guess-checked", { job: JOB_IDS.indexOf(s.job) + 1, correct: r.correct ? 1 : 0 }, "result");
    if (r.type === "element") { api.emit("element-made", { protons: r.z }, "goal"); s._party = { t: 0, z: r.z }; }
    if (r.type === "job") { api.emit("job-done", { job: JOB_IDS.indexOf(s.job) + 1 }, "goal"); s._party = { t: 0, job: s.job }; }
  }
  s._line = talk(s, s._last);
  api.sync();
}

function pressButton(s, api, b) {
  if (b.job) { pickJob(s, api, b.job); api.sync(); api.emit("param", { key: "job", value: s.job }, "param"); }
  else if (b.guess) guess(s, api, b.guess);
  else if (b.id === "next-job") { pickJob(s, api, nextJob(s)); api.sync(); api.emit("param", { key: "job", value: s.job }, "param"); }
  else if (b.id === "deliver") handOver(s, api);
  else if (b.id === "next-order") { nextOrder(s); s._line = talk(s); api.emit("param", { key: "order", value: s.order }, "param"); }
  else if (b.atom) pickAtom(s, api, b.atom);
  else if (b.sign) { setPlate(s, api, s.plate === b.sign ? "off" : b.sign); api.emit("param", { key: "plate", value: s.plate }, "param"); }
  else if (b.id === "badge") { s.detail = !s.detail; turned(s); api.emit("param", { key: "detail", value: s.detail }, "param"); }
  else if (b.by) { s.zoom = clamp(s.zoom + b.by, 0, 100); disturb(s); api.emit("param", { key: "zoom", value: s.zoom }, "param"); }
  api.sync();
}
/** The badge has been turned over: the wording of an order depends on the side. */
function turned(s) { s._turn = 1; if (!s._pending) s._line = talk(s, s._last); }
function pickAtom(s, api, k) {
  [s.protons, s.neutrons] = SPECIMENS[k];
  s.electrons = s.protons;
  if (G) reconcile(s, G);
  s._line = talk(s);
  api.emit("atom-picked", { protons: s.protons, neutrons: s.neutrons }, "action");
}

// ---------- drawing helpers ----------
const rr = (ctx, x, y, w, h, r) => { ctx.beginPath(); ctx.roundRect(x, y, w, h, r); };
const disc = (ctx, x, y, r) => { ctx.beginPath(); ctx.arc(x, y, r, 0, TAU); };
const oval = (ctx, x, y, a, b, rot = 0) => { ctx.beginPath(); ctx.ellipse(x, y, a, b, rot, 0, TAU); ctx.fill(); };
const ramp = (ctx, x0, y0, x1, y1, ...stops) => { const g = ctx.createLinearGradient(x0, y0, x1, y1); stops.forEach((c, i) => g.addColorStop(i / (stops.length - 1), c)); return g; };
const glow = (ctx, x, y, r, ...stops) => { const g = ctx.createRadialGradient(x, y, 0, x, y, r); stops.forEach((c, i) => g.addColorStop(i / (stops.length - 1), c)); return g; };
const setFont = (ctx, size, weight = 500) => { ctx.font = `${weight} ${size}px ${FONT}`; };
function txt(ctx, text, x, y, { size = 13, weight = 500, color = CREAM, align = "left", max = 0 } = {}) {
  setFont(ctx, size, weight);
  if (max) { const w = ctx.measureText(text).width; if (w > max) setFont(ctx, (size * max) / w, weight); }
  ctx.fillStyle = color; ctx.textAlign = align; ctx.textBaseline = "middle";
  ctx.fillText(text, x, y);
}
const wrapCache = new Map();
function wrap(ctx, text, width, size, weight) {
  const key = `${width | 0}|${size}|${weight}|${text}`;
  if (wrapCache.has(key)) return wrapCache.get(key);
  setFont(ctx, size, weight);
  const lines = [];
  let line = "";
  for (const word of text.split(" ")) {
    const next = line ? `${line} ${word}` : word;
    if (line && ctx.measureText(next).width > width) { lines.push(line); line = word; } else line = next;
  }
  lines.push(line);
  if (wrapCache.size > 300) wrapCache.clear();
  wrapCache.set(key, lines);
  return lines;
}
/** Text in a box, set smaller until it fits, centred vertically. */
function block(ctx, text, x, y, w, h, { size, min = 9, weight = 600, color, leading = 1.24 }) {
  let lines;
  for (;; size -= 0.5) { lines = wrap(ctx, text, w, size, weight); if (lines.length * size * leading <= h || size <= min) break; }
  const y0 = y + h / 2 - ((lines.length - 1) * size * leading) / 2;
  lines.forEach((l, i) => txt(ctx, l, x, y0 + i * size * leading, { size, weight, color }));
}

// Glossy balls are drawn once per size and reused.
const sprites = new Map();
let DPR = 1;
function ball(ctx, kind, x, y, r) {
  const rq = Math.max(1, Math.round(r * 2) / 2), key = `${kind}|${rq}|${DPR}`;
  let sp = sprites.get(key);
  if (!sp) {
    const pad = kind === "electron" ? rq * 1.1 + 2 : 2, size = (rq + pad) * 2;
    sp = { c: document.createElement("canvas"), half: rq + pad };
    sp.c.width = sp.c.height = Math.ceil(size * DPR);
    const q = sp.c.getContext("2d");
    q.scale(DPR, DPR); q.translate(sp.half, sp.half);
    if (kind === "electron") { q.fillStyle = glow(q, 0, 0, sp.half, "rgba(90,215,255,.75)", "rgba(60,180,255,.3)", "rgba(60,180,255,0)"); disc(q, 0, 0, sp.half); q.fill(); }
    const tone = { proton: ["#ffd9c2", "#ff7a4d", "#c0341d"], neutron: ["#ffffff", "#bdb8dc", "#6d6896"], electron: ["#eafcff", "#3cc4ff", "#0c62c9"] }[kind];
    const gr = q.createRadialGradient(-rq * 0.35, -rq * 0.4, rq * 0.1, 0, 0, rq);
    tone.forEach((c, i) => gr.addColorStop(i / 2, c));
    q.fillStyle = gr; disc(q, 0, 0, rq); q.fill();
    q.strokeStyle = { proton: "rgba(90,16,8,.55)", neutron: "rgba(45,42,80,.55)", electron: "rgba(4,40,100,.6)" }[kind]; q.lineWidth = Math.max(0.6, rq * 0.07); q.stroke();
    if (kind !== "neutron" && rq >= 3) {
      q.strokeStyle = "#fff"; q.lineWidth = Math.max(1.1, rq * 0.24); q.lineCap = "round";
      const a = rq * 0.46;
      q.beginPath(); q.moveTo(-a, 0); q.lineTo(a, 0); if (kind === "proton") { q.moveTo(0, -a); q.lineTo(0, a); } q.stroke();
    }
    if (sprites.size > 200) sprites.clear();
    sprites.set(key, sp);
  }
  const k = r / rq;
  ctx.drawImage(sp.c, x - sp.half * k, y - sp.half * k, sp.half * 2 * k, sp.half * 2 * k);
}

// ---------- the hall: painted once per size, sky and scene ----------
let hall = { key: "" };
function paintHall(ctx, s, g) {
  const key = `${g.w}|${g.h}|${s.sky}|${g.zoom}|${DPR}`;
  if (hall.key !== key) {
    const c = document.createElement("canvas");
    c.width = Math.round(g.w * DPR); c.height = Math.round(g.h * DPR);
    const q = c.getContext("2d");
    q.scale(DPR, DPR);
    paintSky(q, s.sky, g);
    paintFrame(q, g);
    hall = { key, c };
  }
  ctx.drawImage(hall.c, 0, 0, g.w, g.h);
}
function paintSky(q, sky, g) {
  const y0 = g.tabsH, y1 = g.bench.y, H = y1 - y0;
  q.fillStyle = ramp(q, 0, 0, 0, y1, "#060a22", "#0b1138", "#1b1a55", "#3a2468"); q.fillRect(0, 0, g.w, g.h);
  // the milky band
  q.save(); q.translate(g.w * 0.62, y0 + H * 0.36); q.rotate(-0.5);
  for (let i = 0; i < 26; i++) {
    const x = (rnd(i, 3) - 0.5) * g.w * 1.1, y = (rnd(i, 4) - 0.5) * H * 0.2, r = (0.08 + rnd(i, 5) * 0.16) * g.w;
    q.fillStyle = glow(q, x, y, r, sky === "nebula" ? ["rgba(255,92,150,.2)", "rgba(92,140,255,.2)", "rgba(110,240,210,.15)"][i % 3] : "rgba(150,150,255,.085)", "rgba(80,80,200,0)");
    disc(q, x, y, r); q.fill();
  }
  q.restore();
  const many = g.small ? 90 : 260;
  for (let i = 0; i < many; i++) {
    const r = 0.4 + rnd(i, 7) ** 4 * (g.small ? 1.1 : 1.7);
    q.fillStyle = `rgba(${i % 7 ? "235,238,255" : "255,214,160"},${0.35 + rnd(i, 8) * 0.6})`;
    disc(q, rnd(i, 1) * g.w, rnd(i, 2) * y1, r); q.fill();
  }
  if (sky === "earth") {
    // the night side of the Earth, seen from orbit: thin blue air and city lights
    const R = g.w * 1.25, x = g.w * 0.56, y = y1 + R - H * 0.27;
    q.fillStyle = glow(q, x, y, R * 1.09, "rgba(80,190,255,0)", "rgba(80,190,255,0)", "rgba(80,190,255,0)", "rgba(80,190,255,0)", "rgba(80,190,255,0)", "rgba(80,190,255,0)", "rgba(80,190,255,0)", "rgba(80,190,255,0)", "rgba(80,190,255,0)", "rgba(80,190,255,0)", "rgba(110,205,255,.62)", "rgba(80,150,255,0)");
    disc(q, x, y, R * 1.09); q.fill();
    q.save(); disc(q, x, y, R); q.clip();
    q.fillStyle = ramp(q, 0, y - R, 0, y - R + H * 0.4, "#1d5a92", "#0d2a5c", "#081638"); q.fillRect(0, y - R, g.w, H);
    for (let i = 0; i < 5; i++) { // towns seen through thin cloud
      const a = g.w * (0.1 + i * 0.22), b = y - R + H * (0.12 + rnd(i, 6) * 0.14), r = g.w * 0.1;
      q.fillStyle = glow(q, a, b, r, "rgba(255,180,90,.2)", "rgba(255,170,90,.07)", "rgba(255,170,90,0)"); disc(q, a, b, r); q.fill();
    }
    for (let i = 0; i < (g.small ? 60 : 170); i++) {
      const k = Math.floor(rnd(i, 11) * 5), a = rnd(i, 12) * TAU, r = rnd(i, 13) ** 1.5;
      q.fillStyle = `rgba(255,${190 + rnd(i, 15) * 50},110,${0.35 + rnd(i, 14) * 0.6})`;
      disc(q, g.w * (0.1 + k * 0.22) + Math.cos(a) * r * g.w * 0.09, y - R + H * (0.12 + rnd(k, 6) * 0.14) + Math.sin(a) * r * H * 0.045, 0.5 + rnd(i, 16) * (g.small ? 0.6 : 1)); q.fill();
    }
    q.restore();
  } else if (sky === "ringed") {
    const r = Math.min(g.w * 0.17, H * 0.3), x = g.w * 0.87, y = y0 + H * 0.36;
    const band = (from, to) => { for (const [k, c, w] of [[1.5, "rgba(255,226,180,.55)", 0.13], [1.78, "rgba(235,190,150,.42)", 0.18], [2.06, "rgba(255,235,205,.3)", 0.07]]) { q.strokeStyle = c; q.lineWidth = r * w; q.beginPath(); q.ellipse(x, y, r * k, r * k * 0.27, -0.32, from, to); q.stroke(); } };
    band(Math.PI, TAU);
    q.save(); disc(q, x, y, r); q.clip();
    q.fillStyle = ramp(q, x - r, y - r, x + r, y + r, "#ffe6b8", "#e8a76a", "#8d4a5e", "#33204d"); q.fillRect(x - r, y - r, 2 * r, 2 * r);
    for (let i = 0; i < 6; i++) { q.fillStyle = i % 2 ? "rgba(255,240,210,.16)" : "rgba(120,50,60,.16)"; oval(q, x, y - r * 0.8 + i * r * 0.32, r * 1.3, r * 0.1, -0.32); }
    q.restore();
    band(0, Math.PI);
  } else {
    for (let i = 0; i < 9; i++) {
      const x = g.w * (0.3 + rnd(i, 21) * 0.7), y = y0 + H * (0.1 + rnd(i, 22) * 0.75), r = H * (0.12 + rnd(i, 23) * 0.26);
      q.fillStyle = glow(q, x, y, r, ["rgba(255,110,140,.26)", "rgba(90,150,255,.24)", "rgba(255,190,110,.18)"][i % 3], "rgba(40,30,120,0)"); disc(q, x, y, r); q.fill();
    }
    for (let i = 0; i < 6; i++) { const x = g.w * (0.35 + rnd(i, 31) * 0.6), y = y0 + H * rnd(i, 32) * 0.8, r = g.small ? 5 : 11; q.fillStyle = glow(q, x, y, r, "#fff", "rgba(190,215,255,.4)", "rgba(190,215,255,0)"); disc(q, x, y, r); q.fill(); }
  }
}
function paintFrame(q, g) {
  const u = g.small ? 0.5 : 1, y0 = g.tabsH, y1 = g.bench.y;
  const metal = (x, y, w, h, r) => { q.fillStyle = ramp(q, x, y, x + w, y + h, "#3b4374", "#262c56", "#1a1f42"); rr(q, x, y, w, h, r); q.fill(); q.strokeStyle = "rgba(160,176,240,.22)"; q.lineWidth = 1; q.stroke(); };
  // window mullions and the wall panel behind the left column
  if (!g.zoom) {
    q.fillStyle = "rgba(14,18,48,.62)"; q.fillRect(0, y0, g.leftW - 4 * u, y1 - y0);
    metal(g.leftW - 8 * u, y0 - 4, 9 * u, y1 - y0 + 8, 3);
    q.fillStyle = "rgba(14,18,48,.5)"; q.fillRect(g.w - g.plateW + 2 * u, y0, g.plateW, y1 - y0);
    metal(g.w - g.plateW - 4 * u, y0 - 4, 6 * u, y1 - y0 + 8, 2);
  } else { q.fillStyle = "rgba(10,13,40,.55)"; q.fillRect(0, y0, g.w, y1 - y0); }
  // the bench
  q.fillStyle = ramp(q, 0, y1, 0, g.h, "#4a3560", "#2b2147", "#191434"); q.fillRect(0, y1, g.w, g.h - y1);
  q.fillStyle = ramp(q, 0, y1 - 3 * u, 0, y1 + 3 * u, "#ffcf7d", "#c5713a"); q.fillRect(0, y1 - 2 * u, g.w, 4 * u);
  if (g.zoom) return;
  // the forge ring: a brass hoop with magnet coils, embers at its foot
  const { cx, cy, ring, thick } = g;
  q.fillStyle = glow(q, cx, cy, ring, "rgba(16,20,62,.86)", "rgba(12,16,52,.8)", "rgba(9,12,42,.72)"); disc(q, cx, cy, ring - thick / 2); q.fill();
  q.save(); disc(q, cx, cy, ring - thick / 2); q.clip();
  q.fillStyle = glow(q, cx, cy + ring, ring * 0.95, "rgba(255,140,60,.36)", "rgba(255,110,60,.1)", "rgba(255,110,60,0)"); q.fillRect(cx - ring, cy - ring, 2 * ring, 2 * ring); q.restore();
  q.lineWidth = thick; q.strokeStyle = ramp(q, cx - ring, cy - ring, cx + ring, cy + ring, "#ffe1a1", "#c98a3e", "#6d4326", "#e2a558"); disc(q, cx, cy, ring - thick / 2); q.stroke();
  q.lineWidth = Math.max(0.8, 1.2 * u); q.strokeStyle = "rgba(60,28,16,.6)"; disc(q, cx, cy, ring - thick); q.stroke();
  if (!g.small) for (let i = 0; i < 12; i++) {
    q.save(); q.translate(cx, cy); q.rotate((i / 12) * TAU + TAU / 24); q.translate(0, -ring + thick / 2);
    q.fillStyle = ramp(q, -13, 0, 13, 0, "#57407a", "#8f74b8", "#4a3569"); rr(q, -13, -thick / 2 - 3, 26, thick + 6, 4); q.fill();
    q.strokeStyle = "rgba(20,10,40,.55)"; q.lineWidth = 1; for (const x of [-7, -2, 3, 8]) { q.beginPath(); q.moveTo(x, -thick / 2 - 3); q.lineTo(x, thick / 2 + 3); q.stroke(); }
    q.restore();
  }
  // the pipe from the weighing pan to the dial
  const py = cy + ring + g.pan * 0.62;
  q.strokeStyle = "#6f7bb8"; q.lineWidth = g.small ? 4 : 9; q.lineCap = "round"; q.beginPath(); q.moveTo(g.dial.x, py); q.lineTo(cx, py); q.stroke();
  q.strokeStyle = "rgba(210,220,255,.45)"; q.lineWidth = g.small ? 1 : 2; q.beginPath(); q.moveTo(g.dial.x, py - (g.small ? 1 : 2.5)); q.lineTo(cx, py - (g.small ? 1 : 2.5)); q.stroke();
}

// ---------- Đốm the smith: a firefly in a space helmet; origin at the chest ----------
function drawDom(ctx, x, y, u, tone, clock, hop) {
  ctx.save();
  ctx.translate(x, y - Math.abs(Math.sin(hop * 9)) * hop * 7 * u + Math.sin(clock * 2) * u); ctx.scale(u, u);
  const beat = 0.75 + 0.25 * Math.sin(clock * 3.4), flap = Math.sin(clock * 17) * 0.12;
  ctx.fillStyle = glow(ctx, 0, 24, 30, `rgba(230,255,120,${0.6 * beat})`, "rgba(210,255,90,0)"); disc(ctx, 0, 24, 30); ctx.fill();
  for (const k of [-1, 1]) { ctx.save(); ctx.translate(k * 8, 2); ctx.rotate(k * (0.7 + flap)); ctx.fillStyle = "rgba(190,235,255,.55)"; oval(ctx, k * 14, 0, 16, 7); ctx.strokeStyle = "rgba(255,255,255,.7)"; ctx.lineWidth = 0.8; ctx.stroke(); ctx.restore(); }
  ctx.fillStyle = ramp(ctx, 0, 14, 0, 36, "#fff7a8", "#e4f25a", "#a8c92e"); oval(ctx, 0, 23, 10, 13);
  ctx.strokeStyle = "rgba(110,130,20,.5)"; ctx.lineWidth = 1.1; for (const q of [19, 25, 30]) { ctx.beginPath(); ctx.moveTo(-8.5, q); ctx.quadraticCurveTo(0, q + 3, 8.5, q); ctx.stroke(); }
  ctx.fillStyle = ramp(ctx, 0, -2, 0, 17, "#ffb14d", "#e0632f"); oval(ctx, 0, 8, 11.5, 10.5);
  ctx.fillStyle = CREAM; oval(ctx, 0, 9, 4.6, 4.6); ctx.fillStyle = "#e0632f"; oval(ctx, 0, 9, 1.7, 1.7);
  // hammer arm
  ctx.save(); ctx.translate(10, 6); ctx.rotate(tone === "good" ? -0.5 + Math.sin(clock * 10) * 0.35 : 0.1 + Math.sin(clock * 2) * 0.05);
  ctx.strokeStyle = "#5b3524"; ctx.lineCap = "round"; ctx.lineWidth = 3.4; ctx.beginPath(); ctx.moveTo(0, 0); ctx.lineTo(9, -1); ctx.stroke();
  ctx.strokeStyle = "#c79a63"; ctx.lineWidth = 2.6; ctx.beginPath(); ctx.moveTo(9, 6); ctx.lineTo(9, -11); ctx.stroke();
  ctx.fillStyle = ramp(ctx, 0, -17, 0, -9, "#eef1ff", "#8a93bd"); rr(ctx, 2.5, -17, 13, 7.5, 2); ctx.fill(); ctx.restore();
  ctx.strokeStyle = "#5b3524"; ctx.lineWidth = 3.4; ctx.lineCap = "round"; ctx.beginPath(); ctx.moveTo(-10, 6); ctx.lineTo(-15, tone === "good" ? -1 : 13); ctx.stroke();
  // antennae, head, helmet
  for (const k of [-1, 1]) { ctx.strokeStyle = "#5b3524"; ctx.lineWidth = 1.8; ctx.beginPath(); ctx.moveTo(k * 5, -28); ctx.quadraticCurveTo(k * 8, -38, k * 13, -39 + Math.sin(clock * 3 + k) * 1.2); ctx.stroke(); ctx.fillStyle = "#f4ff8e"; oval(ctx, k * 13.4, -39 + Math.sin(clock * 3 + k) * 1.2, 2.7, 2.7); }
  ctx.fillStyle = ramp(ctx, 0, -28, 0, -2, "#8a5a3c", "#643c28"); oval(ctx, 0, -14, 13.5, 12.5);
  const blink = Math.sin(clock * 0.9) > 0.985 ? 0.15 : 1;
  for (const k of [-1, 1]) {
    ctx.fillStyle = "#fff"; oval(ctx, k * 5.6, -15.5, 4.3, 5 * blink);
    ctx.fillStyle = "#1d1533"; oval(ctx, k * 5.6 + 1, -15 + (tone === "ask" ? -0.6 : 0), 2.4, 2.9 * blink); ctx.fillStyle = "#fff"; oval(ctx, k * 5.6 + 1.8, -16.4, 0.9, 0.9 * blink);
    ctx.fillStyle = "rgba(255,130,110,.6)"; oval(ctx, k * 9.4, -9.6, 2.2, 1.4);
  }
  ctx.strokeStyle = "#2a1420"; ctx.lineWidth = 1.5; ctx.beginPath();
  if (tone === "good") { ctx.fillStyle = "#8f2638"; ctx.arc(0, -9.6, 3.6, 0, Math.PI); ctx.closePath(); ctx.fill(); } else if (tone === "warn") ctx.arc(0, -5.6, 2.8, Math.PI * 1.15, Math.PI * 1.85); else ctx.arc(0, -10.4, 3, 0.2 * Math.PI, 0.8 * Math.PI);
  ctx.stroke();
  ctx.fillStyle = "rgba(170,225,255,.16)"; disc(ctx, 0, -14, 18); ctx.fill(); ctx.strokeStyle = "rgba(225,244,255,.85)"; ctx.lineWidth = 1.7; ctx.stroke();
  ctx.strokeStyle = "rgba(255,255,255,.85)"; ctx.lineWidth = 2; ctx.beginPath(); ctx.arc(0, -14, 14.6, Math.PI * 1.08, Math.PI * 1.36); ctx.stroke();
  ctx.fillStyle = "#dfe5ff"; rr(ctx, -10, 1, 20, 4, 2); ctx.fill();
  ctx.restore();
}

// ---------- top: the constellation of jobs and the smith's bubble ----------
function drawTabs(ctx, s, g) {
  ctx.fillStyle = "rgba(5,8,28,.62)"; ctx.fillRect(0, 0, g.w, g.tabsH);
  const pts = JOB_IDS.map((_, i) => tabAt(g, i));
  for (let i = 0; i < pts.length - 1; i++) {
    const lit = s.done.includes(JOB_IDS[i]) && s.done.includes(JOB_IDS[i + 1]);
    ctx.strokeStyle = lit ? "rgba(255,214,120,.9)" : "rgba(160,176,255,.3)"; ctx.lineWidth = lit ? 2 : 1; ctx.setLineDash(lit ? [] : [2, 4]);
    ctx.beginPath(); ctx.moveTo(pts[i].x, pts[i].y); ctx.lineTo(pts[i + 1].x, pts[i + 1].y); ctx.stroke();
  }
  ctx.setLineDash([]);
  JOB_IDS.forEach((id, i) => {
    const { x, y } = pts[i], on = s.job === id, lit = s.done.includes(id) || (id === "free" && s.shelf.length === ELEMENTS.length), r = (g.small ? 9 : 15) * (on ? 1.12 : 1) * (s._hover === `tab-${id}` ? 1.1 : 1);
    if (lit || on) { ctx.fillStyle = glow(ctx, x, y, r * 2.3, lit ? "rgba(255,205,90,.6)" : "rgba(120,220,255,.4)", "rgba(255,205,90,0)"); disc(ctx, x, y, r * 2.3); ctx.fill(); }
    ctx.beginPath();
    for (let j = 0; j < 10; j++) { const a = -Math.PI / 2 + (j * Math.PI) / 5, q = j % 2 ? r * 0.62 : r * 1.12; ctx.lineTo(x + q * Math.cos(a), y + q * Math.sin(a)); }
    ctx.closePath(); ctx.lineJoin = "round";
    ctx.fillStyle = lit ? "#ffcb4a" : on ? "#e9f3ff" : "#2c3568"; ctx.fill();
    ctx.strokeStyle = on ? "#fff" : lit ? "#fff0be" : "rgba(170,186,255,.7)"; ctx.lineWidth = on ? 2 : 1.2; ctx.stroke();
    txt(ctx, id === "free" ? "✦" : String(i + 1), x, y + 1, { size: g.small ? 9.5 : 14, weight: 800, align: "center", color: lit || on ? INK : "#dfe6ff" });
    txt(ctx, JOBS[id].tab, x, g.small ? 26 : 46, { size: g.small ? 9.5 : 13, weight: on ? 800 : 600, align: "center", color: on ? "#fff" : "#b9c4f5", max: g.w / JOB_IDS.length - 3 });
  });
}
function drawSay(ctx, s, g) {
  const b = g.say, line = s._note ? { text: s._note, tone: "warn" } : s._line;
  const left = b.x + (g.small ? 34 : 92);
  drawDom(ctx, b.x + (g.small ? 16 : 44), b.y + b.h * (g.small ? 0.58 : 0.57), g.small ? 0.68 : 1.22, line.tone, s._clock, s._hop ?? 0);
  ctx.save(); ctx.shadowColor = "rgba(0,0,20,.45)"; ctx.shadowBlur = g.small ? 5 : 12; ctx.shadowOffsetY = 2;
  ctx.fillStyle = CREAM; rr(ctx, left, b.y, b.x + b.w - left, b.h, g.small ? 9 : 16); ctx.fill(); ctx.restore();
  ctx.fillStyle = CREAM; ctx.beginPath(); ctx.moveTo(left + 1, b.y + b.h * 0.4); ctx.lineTo(left - (g.small ? 6 : 13), b.y + b.h * 0.5); ctx.lineTo(left + 1, b.y + b.h * 0.6); ctx.fill();
  const color = { good: GOOD, warn: WARN }[line.tone] ?? INK;
  if (line.tone !== "ask") { ctx.fillStyle = color; rr(ctx, left + (g.small ? 3 : 6), b.y + (g.small ? 6 : 12), g.small ? 2.5 : 4, b.h - (g.small ? 12 : 24), 2); ctx.fill(); }
  const list = buttons(s, g).filter(q => q.kind === "pill");
  const free = s.job === "free", foot = list.length || free ? (g.small ? 28 : 43) : g.small ? 3 : 8;
  const x = left + (g.small ? 9 : 20);
  block(ctx, line.text, x, b.y + (g.small ? 3 : 8), b.x + b.w - x - (g.small ? 7 : 16), b.h - foot - (g.small ? 4 : 10), { size: g.small ? 12.5 : 18, min: g.small ? 10 : 13, weight: 650, color });
  for (const q of list) {
    const on = q.guess ? s.guess === q.guess : q.on, main = q.main, hot = s._hover === q.id;
    ctx.fillStyle = on ? AMBER : main ? "#2b4fd0" : hot ? "#fff" : "#fffdf6"; rr(ctx, q.x, q.y, q.w, q.h, q.h / 2); ctx.fill();
    ctx.strokeStyle = on ? "#a55f06" : main ? "#1b3494" : hot ? "#2b4fd0" : "#8f97c4"; ctx.lineWidth = hot || on ? 2 : 1.4; ctx.stroke();
    txt(ctx, q.text, q.x + q.w / 2, q.y + q.h / 2 + 0.5, { size: g.small ? 11.5 : 15, weight: 700, align: "center", color: main && !on ? "#fff" : INK, max: q.w - (g.small ? 8 : 16) });
  }
  if (free) { // the twenty stars to light
    const x0 = left + (g.small ? 6 : 18), step = (b.x + b.w - x0 - (g.small ? 5 : 14)) / ELEMENTS.length, y = b.y + b.h - (g.small ? 25 : 38), h = g.small ? 21 : 29;
    for (const el of ELEMENTS) {
      const lit = s.shelf.includes(el.z), here = s.protons === el.z, x = x0 + (el.z - 1) * step;
      ctx.fillStyle = lit ? "#ffcb4a" : "#e6e2d6"; rr(ctx, x, y, step - (g.small ? 1.5 : 3), h, g.small ? 3 : 6); ctx.fill();
      if (here) { ctx.strokeStyle = "#2b4fd0"; ctx.lineWidth = 2; ctx.stroke(); }
      txt(ctx, el.symbol, x + (step - (g.small ? 1.5 : 3)) / 2, y + h / 2 + 0.5, { size: g.small ? 9 : 14, weight: 800, align: "center", color: lit ? INK : "#8b8799", max: step - (g.small ? 2 : 6) });
    }
  }
}

// ---------- left column: name badge and balance ----------
/** ᴬ_Z X with the charge at the top right, kept inside `room`. The letters are centred on x, or, with A and Z, the whole symbol is. */
function drawSymbol(ctx, d, x, y, size, full, room) {
  const wide = (text, k, weight) => { setFont(ctx, size * k, weight); return ctx.measureText(text).width; };
  let w = wide(d.symbol, 1, 800);
  const left = full ? wide(String(d.a), 0.4, 700) + size * 0.06 : 0, right = d.charge ? wide(chargeText(d.charge), 0.4, 800) + size * 0.06 : 0;
  const k = Math.min(1, room / (full ? left + w + right : w + 2 * right));
  size *= k; w *= k;
  if (full) x += (left - right) * k / 2;
  const small = size * 0.4;
  txt(ctx, d.symbol, x, y, { size, weight: 800, align: "center", color: "#fff" });
  if (full) {
    txt(ctx, String(d.a), x - w / 2 - size * 0.06, y - size * 0.33, { size: small, weight: 700, align: "right", color: "#ffe08a" });
    txt(ctx, String(d.z), x - w / 2 - size * 0.06, y + size * 0.34, { size: small, weight: 700, align: "right", color: HUE.proton });
  }
  if (d.charge) txt(ctx, chargeText(d.charge), x + w / 2 + size * 0.06, y - size * 0.33, { size: small, weight: 800, color: d.charge > 0 ? "#ffa07f" : "#7adcff" });
}
const TINT = { stable: "#7df0ae", slow: "#d8f07d", radio: "#ffc14d", unsure: "#ffc14d", flash: "#ff8a7a", none: "#ff8a7a" };
function drawBadge(ctx, s, g, d) {
  const { x, y, w, h } = g.badge, mid = x + w / 2, m = g.small;
  const covered = veiled(s);
  const turn = s._turn ?? 0, sx = Math.max(0.03, Math.abs(Math.cos(turn * Math.PI)));
  ctx.save(); ctx.translate(mid, 0); ctx.scale(sx, 1); ctx.translate(-mid, 0);
  ctx.shadowColor = "rgba(80,230,220,.5)"; ctx.shadowBlur = (m ? 6 : 14) + (s._pulse ?? 0) * 20;
  ctx.fillStyle = ramp(ctx, 0, y, 0, y + h, "rgba(20,76,104,.95)", "rgba(14,40,78,.95)"); rr(ctx, x, y, w, h, m ? 8 : 14); ctx.fill(); ctx.shadowBlur = 0;
  ctx.strokeStyle = s._hover === "badge" ? "#fff" : TEAL; ctx.lineWidth = m ? 1.2 : 2; ctx.stroke();
  if (covered) {
    txt(ctx, "?", mid, y + h * 0.42, { size: m ? 48 : 104, weight: 800, align: "center", color: TEAL });
    txt(ctx, "đoán trước đã", mid, y + h * 0.82, { size: m ? 11 : 16, weight: 600, align: "center", color: "#d9fbf6" });
    ctx.restore(); return;
  }
  const row = (text, k, color, weight = 600, size = m ? 10.5 : 15) => txt(ctx, text, mid, k, { size, weight, color, align: "center", max: w - (m ? 6 : 18) });
  const name = d.name.toLowerCase();
  const q = Math.min(1, h / (m ? 116 : 226)); // a low stage: rows closer together
  if (!s.detail) {
    drawSymbol(ctx, d, mid, y + (m ? 23 : 52) * q, (m ? 35 : 74) * q, false, w - (m ? 12 : 24));
    row(name, y + (m ? 49 : 104) * q, "#fff", 800, m ? 13 : 22);
    row(d.charge ? `ion ${d.charge > 0 ? "dương" : "âm"} ${chargeFull(d.charge)}` : "không mang điện", y + (m ? 63 : 130) * q, d.charge > 0 ? "#ffa98a" : d.charge < 0 ? "#8ae0ff" : "#cfe4f2", 700);
    row(`● ${FATE_LABEL[d.fate]}`, y + (m ? 77 : 153) * q, TINT[d.fate]);
    if (q > 0.9) drawPairs(ctx, d, x + (m ? 5 : 14), y + h - (m ? 23 : 64), w - (m ? 10 : 28), m);
  } else {
    drawSymbol(ctx, d, mid, y + (m ? 22 : 48) * q, (m ? 33 : 66) * q, true, w - (m ? 12 : 24));
    const lines = [[name, "#fff"], [`Z = ${d.z} · N = ${d.n}`, "#ffb39c"], [`A = ${d.z} + ${d.n} = ${d.a}`, "#ffe08a"], [`điện tích ${d.z} − ${d.e} = ${chargeFull(d.charge)}`, "#8ae0ff"], [`lớp e: ${d.shells.length ? d.shells.join(", ") : "trống"}`, "#d9e6ff"], [`● ${FATE_LABEL[d.fate]}`, TINT[d.fate]]].filter((_, i) => q > 0.9 || i !== 1); // a low stage: Z and A already stand beside the symbol
    const y0 = y + (m ? 46 : 98) * q, step = Math.min(m ? 13 : 24, (y + h - y0 - (m ? 8 : 14)) / (lines.length - 1));
    lines.forEach(([text, color], i) => row(text, y0 + i * step, color, i ? 650 : 800, i ? (m ? 10.5 : 15.5) : m ? 12 : 19));
  }
  ctx.restore();
}
/** Protons above, electrons below: every pair cancels, what is left over is the charge. */
function drawPairs(ctx, d, x, y, w, m) {
  const most = Math.max(d.z, d.e, 10), step = w / most, r = Math.min(m ? 3.6 : 7, step * 0.44), gap = m ? 9 : 18, off = Math.min(d.z, d.e);
  const x0 = x + (w - step * Math.max(d.z, d.e, 1)) / 2;
  if (d.charge) { ctx.fillStyle = "rgba(255,240,150,.24)"; rr(ctx, x0 + off * step, y - gap * 0.6, Math.abs(d.charge) * step, gap * 2.2, 3); ctx.fill(); }
  for (const [n, color, dy] of [[d.z, HUE.proton, 0], [d.e, HUE.electron, gap]]) for (let i = 0; i < n; i++) {
    const cx = x0 + (i + 0.5) * step; ctx.fillStyle = color; ctx.globalAlpha = i < off ? 0.62 : 1; disc(ctx, cx, y + dy, r); ctx.fill();
    ctx.strokeStyle = "#fff"; ctx.lineWidth = m ? 0.9 : 1.5; const a = r * 0.55; ctx.beginPath(); ctx.moveTo(cx - a, y + dy); ctx.lineTo(cx + a, y + dy); if (!dy) { ctx.moveTo(cx, y - a); ctx.lineTo(cx, y + a); } ctx.stroke();
  }
  ctx.globalAlpha = 1;
  if (!m) txt(ctx, d.charge ? `${d.z} proton, ${d.e} electron: dư ${chargeFull(d.charge)}` : `${d.z} proton, ${d.e} electron: bù hết nhau`, x + w / 2, y + gap + 19, { size: 12.5, weight: 600, align: "center", color: "#d9e6ff", max: w });
}
const dialAngle = m => Math.PI * 0.75 + (clamp(m, 0, DIAL_MAX) / DIAL_MAX) * Math.PI * 1.5;
function drawDial(ctx, s, g, d) {
  const { x, y, r } = g.dial, m = g.small, covered = veiled(s);
  ctx.fillStyle = ramp(ctx, x - r, y - r, x + r, y + r, "#ffe1a1", "#b5762f", "#6b4023"); disc(ctx, x, y, r); ctx.fill();
  ctx.fillStyle = glow(ctx, x, y - r * 0.2, r, "#fffaf0", "#f4e8cf"); disc(ctx, x, y, r * 0.88); ctx.fill();
  for (let v = 0; v <= DIAL_MAX; v += m ? 5 : 1) {
    const a = dialAngle(v), big = v % 10 === 0, mid = v % 5 === 0;
    ctx.strokeStyle = big ? INK : "#7a7391"; ctx.lineWidth = big ? (m ? 1.3 : 2.2) : m ? 0.8 : 1;
    ctx.beginPath(); ctx.moveTo(x + r * 0.84 * Math.cos(a), y + r * 0.84 * Math.sin(a)); ctx.lineTo(x + r * (big ? 0.7 : mid ? 0.74 : 0.78) * Math.cos(a), y + r * (big ? 0.7 : mid ? 0.74 : 0.78) * Math.sin(a)); ctx.stroke();
    if (big && !m) txt(ctx, String(v), x + r * 0.56 * Math.cos(a), y + r * 0.56 * Math.sin(a), { size: 12.5, weight: 700, align: "center", color: INK });
  }
  if (!m) txt(ctx, "amu", x, y + r * 0.38, { size: 12, weight: 600, align: "center", color: "#6d6684" });
  if (covered) { ctx.fillStyle = "rgba(24,62,92,.94)"; disc(ctx, x, y, r * 0.88); ctx.fill(); txt(ctx, "?", x, y, { size: r, weight: 800, align: "center", color: TEAL }); }
  else {
    const a = dialAngle(s._needle);
    ctx.strokeStyle = "#d6331d"; ctx.lineWidth = m ? 2 : 3.6; ctx.lineCap = "round"; ctx.beginPath(); ctx.moveTo(x - r * 0.16 * Math.cos(a), y - r * 0.16 * Math.sin(a)); ctx.lineTo(x + r * 0.72 * Math.cos(a), y + r * 0.72 * Math.sin(a)); ctx.stroke();
    ctx.fillStyle = INK; disc(ctx, x, y, m ? 2.6 : 6); ctx.fill();
  }
  if (s._gain && !covered) {
    const q = 1.7 - s._gain.t, size = m ? 10.5 : 15, gy = y - r * (0.1 + 0.55 * easeOut(clamp(q / 0.6, 0, 1)));
    setFont(ctx, size, 800); const gw = ctx.measureText(s._gain.text).width + (m ? 8 : 16), gh = size + (m ? 4 : 9);
    ctx.globalAlpha = clamp(s._gain.t * 3, 0, 1); ctx.fillStyle = "#15794f"; rr(ctx, x - gw / 2, gy - gh / 2, gw, gh, gh / 2); ctx.fill(); txt(ctx, s._gain.text, x, gy + 0.5, { size, weight: 800, align: "center", color: "#fff" }); ctx.globalAlpha = 1;
  }
  const bw = m ? 68 : 130, bh = m ? 15 : 27, by = y + r - (m ? 1 : 4);
  ctx.fillStyle = "#101634"; rr(ctx, x - bw / 2, by, bw, bh, 5); ctx.fill(); ctx.strokeStyle = "#c98a3e"; ctx.lineWidth = 1.2; ctx.stroke();
  txt(ctx, covered ? "? amu" : `≈ ${d.a} amu`, x, by + bh / 2 + 0.5, { size: m ? 11 : 17, weight: 800, align: "center", color: "#ffe08a" });
}

// ---------- the atom ----------
function drawAtom(ctx, s, g, at, d) {
  const x = atomX(s, g), y = g.cy, shown = d.shells.length;
  ctx.lineWidth = g.small ? 1 : 1.6;
  SHELL.forEach((f, k) => {
    if (k > shown || (k === shown && s._drag?.kind !== "electron")) return;
    ctx.strokeStyle = k < shown ? "rgba(150,205,255,.55)" : "rgba(150,205,255,.35)"; ctx.setLineDash(k < shown ? [] : [4, 5]);
    disc(ctx, x, y, g.R * f); ctx.stroke();
  });
  ctx.setLineDash([]);
  const shaky = at.fate === "radio" || at.fate === "unsure";
  const halo = at.loose ? "255,90,80" : shaky ? "255,176,60" : at.fate === "slow" ? "225,240,120" : "255,150,110";
  const r = at.pr * (packRadius(d.a) + 2.4), beat = shaky ? 0.6 + 0.25 * Math.sin(s._clock * 5) : 0.34;
  ctx.fillStyle = glow(ctx, x, y, r, `rgba(${halo},${beat})`, `rgba(${halo},${beat * 0.5})`, `rgba(${halo},0)`); disc(ctx, x, y, r); ctx.fill();
  const held = s._drag?.bit;
  const core = [];
  for (const kind of ["proton", "neutron"]) s._bits[kind].forEach((b, i) => core.push([kind, b, at[kind][i].i]));
  core.sort((a, b) => b[2] - a[2]);
  for (const [kind, b] of core) if (b !== held && !(b.wait > 0)) ball(ctx, kind, x + b.x, y + b.y, b.in ? at.pr : at.pr + (g.small ? 3 : 6) * clamp(Math.hypot(b.x, b.y) / 220, 0, 1));
  for (const b of s._bits.electron) if (b !== held && !(b.wait > 0)) ball(ctx, "electron", x + b.x, y + b.y, g.er);
}
function drawPan(ctx, s, g) {
  const y = g.cy + g.ring + (g.small ? 1 : 3) + Math.min(g.small ? 1.5 : 4, s._needle * 0.08), w = g.ring * 0.72, h = g.small ? 6 : 13;
  ctx.fillStyle = ramp(ctx, g.cx - w, 0, g.cx + w, 0, "#7d89c9", "#dfe6ff", "#6f7bb8"); rr(ctx, g.cx - w, y, 2 * w, h, h / 2); ctx.fill();
  ctx.strokeStyle = "rgba(20,24,60,.6)"; ctx.lineWidth = 1; ctx.stroke();
}
function drawPlate(ctx, s, g, d) {
  const { x, y, w, h, r } = g.plate, sign = { off: 0, plus: 1, minus: -1 }[s.plate], m = g.small;
  const tone = sign > 0 ? ["#ffb199", "#ef5733", "#8f2412"] : sign < 0 ? ["#a5ebff", "#2aa6ee", "#0b4d9e"] : ["#a9aecb", "#6b7199", "#3a3f63"];
  if (sign) { ctx.fillStyle = glow(ctx, x, y, h * 0.62, sign > 0 ? "rgba(255,110,70,.42)" : "rgba(70,190,255,.42)", "rgba(80,120,255,0)"); disc(ctx, x, y, h * 0.62); ctx.fill(); }
  ctx.fillStyle = ramp(ctx, x - w / 2, 0, x + w / 2, 0, ...tone); rr(ctx, x - w / 2, y - h / 2, w, h, m ? 4 : 8); ctx.fill(); ctx.strokeStyle = "rgba(255,255,255,.5)"; ctx.lineWidth = 1; ctx.stroke();
  const count = m ? 5 : 7;
  for (let i = 0; i < count; i++) {
    const cy = y + ((i + 0.5) / count - 0.5) * h * 0.92, a = m ? 3.4 : 6;
    ctx.strokeStyle = sign ? "#fff" : "rgba(255,255,255,.25)"; ctx.lineWidth = m ? 1.6 : 2.8; ctx.lineCap = "round";
    ctx.beginPath(); if (sign) { ctx.moveTo(x - a, cy); ctx.lineTo(x + a, cy); if (sign > 0) { ctx.moveTo(x, cy - a); ctx.lineTo(x, cy + a); } } else ctx.arc(x, cy, 1.2, 0, TAU); ctx.stroke();
  }
  for (const b of buttons(s, g).filter(q => q.kind === "sign")) {
    const on = s.plate === b.sign, plus = b.sign === "plus", pulse = s.job === "electron" && s.step === 1 && s.plate !== "minus" ? 1 + 0.07 * Math.sin(s._clock * 6) : 1;
    ctx.fillStyle = on ? "#fff" : plus ? "#d9482a" : "#1c84cf"; disc(ctx, b.x, b.y, r * pulse * (s._hover === b.id ? 1.08 : 1)); ctx.fill();
    ctx.strokeStyle = on ? AMBER : "rgba(255,255,255,.85)"; ctx.lineWidth = on ? (m ? 2 : 3) : 1.5; ctx.stroke();
    txt(ctx, plus ? "+" : "−", b.x, b.y + (m ? 0.5 : 1), { size: r * 1.55, weight: 800, align: "center", color: on ? INK : "#fff" });
  }
  if (!m) ["tấm", "tích điện"].forEach((word, i) => txt(ctx, word, x, y + h / 2 + 2 * r + 24 + i * 15, { size: 12, weight: 600, align: "center", color: "#cfd8ff" }));
  const q = d.charge;
  if (!sign || !q || veiled(s)) return;
  ctx.strokeStyle = "rgba(255,226,122,.45)"; ctx.lineWidth = m ? 1 : 1.6; ctx.setLineDash([3, 5]); // where it would float without a charge
  ctx.beginPath(); ctx.moveTo(g.cx, y - g.ring + g.thick); ctx.lineTo(g.cx, y + g.ring - g.thick); ctx.stroke(); ctx.setLineDash([]);
  // the force on the ion: only its direction is meant
  const toward = q * sign < 0, dir = toward ? 1 : -1, len = (m ? 16 : 40) + Math.min(3, Math.abs(q)) * (m ? 3 : 9);
  const x0 = g.w - g.plateW - (m ? 5 : 16) - (toward ? len + (m ? 7 : 14) : 0), ay = g.cy - g.ring * (m ? 0.9 : 0.86), x1 = x0 + dir * len;
  ctx.strokeStyle = ctx.fillStyle = "#ffe27a"; ctx.lineWidth = m ? 3.5 : 7; ctx.lineCap = "butt";
  ctx.beginPath(); ctx.moveTo(x0, ay); ctx.lineTo(x1, ay); ctx.stroke();
  ctx.beginPath(); ctx.moveTo(x1 + dir * (m ? 7 : 14), ay); ctx.lineTo(x1 - dir, ay - (m ? 6 : 12)); ctx.lineTo(x1 - dir, ay + (m ? 6 : 12)); ctx.fill();
  txt(ctx, toward ? "bị hút" : "bị đẩy", g.w - g.plateW - (m ? 5 : 16), ay + (m ? 13 : 27), { size: m ? 11 : 17, weight: 800, align: "right", color: "#ffe27a" });
}

// ---------- trays ----------
function drawTrays(ctx, s, g) {
  for (const kind of KINDS) {
    const c = cellOf(g, kind), m = g.small, hot = s._hover === kind || s._drag?.kind === kind, n = s._bits[kind].length;
    const known = s.done.includes(ROLE_JOB[kind]) || (s.job === kind && s.step > 0);
    ctx.fillStyle = ramp(ctx, 0, c.y, 0, c.y + c.h, hot ? "#5b4c86" : "#473a70", "#2a2350"); rr(ctx, c.x, c.y, c.w, c.h, m ? 9 : 16); ctx.fill();
    ctx.strokeStyle = HUE[kind]; ctx.globalAlpha = hot ? 1 : 0.6; ctx.lineWidth = hot ? 2.4 : 1.5; ctx.stroke(); ctx.globalAlpha = 1;
    if (m) ball(ctx, kind, c.mouth.x, c.mouth.y + (hot ? -1.5 : 0), kind === "electron" ? 6.5 : 9.5);
    else {
      // a glass jar of particles
      const jx = c.x + 16, jw = 84, jy = c.y + 12, jh = c.h - 24;
      ctx.fillStyle = "rgba(160,190,255,.13)"; rr(ctx, jx, jy, jw, jh, 14); ctx.fill();
      const r = kind === "electron" ? 8 : 13, per = kind === "electron" ? 4 : 3, gapX = (jw - 14) / per;
      for (let i = 0; i < per * 3; i++) { const row = Math.floor(i / per); ball(ctx, kind, jx + 7 + gapX * ((i % per) + 0.5) + (row % 2 ? 3 : -3), jy + jh - r - 4 - row * r * 1.65 - (hot && row === 2 ? 4 * Math.abs(Math.sin(s._clock * 5 + i)) : 0), r); }
      ctx.strokeStyle = "rgba(220,232,255,.6)"; ctx.lineWidth = 2; rr(ctx, jx, jy, jw, jh, 14); ctx.stroke();
      ctx.strokeStyle = "rgba(255,255,255,.5)"; ctx.lineWidth = 3; ctx.beginPath(); ctx.moveTo(jx + 9, jy + 16); ctx.lineTo(jx + 9, jy + jh - 20); ctx.stroke();
    }
    const tx = m ? c.x + 28 : c.x + 114, room = c.plus.x - c.r - tx - (m ? 2 : 8);
    txt(ctx, kind, tx, c.y + (m ? 14 : 24), { size: m ? 12.5 : 20, weight: 800, color: "#fff", max: room });
    txt(ctx, `trong lò: ${n}`, m ? c.x + 7 : tx, c.y + (m ? 31 : 50), { size: m ? 10.5 : 15, weight: 650, color: HUE[kind], max: c.plus.x - c.r - (m ? c.x + 9 : tx) });
    txt(ctx, `→ ${known ? ROLE[kind] : "đổi gì?"}`, m ? c.x + 7 : tx, c.y + (m ? 44 : 76), { size: m ? 10.5 : 14.5, weight: known ? 750 : 600, color: known ? "#ffe08a" : "#b7addb", max: c.minus.x - c.r - (m ? c.x + 10 : tx + 7) });
    for (const [p, sign, id] of [[c.plus, "+", kind], [c.minus, "−", `take-${kind}`]]) {
      const off = sign === "+" ? s[KEY[kind]] >= LIMIT[kind][1] : s[KEY[kind]] <= LIMIT[kind][0], h2 = s._hover === id;
      ctx.globalAlpha = off ? 0.35 : 1; ctx.fillStyle = h2 && sign === "−" ? "#fff" : sign === "+" ? HUE[kind] : "rgba(255,255,255,.14)"; disc(ctx, p.x, p.y, c.r); ctx.fill();
      ctx.strokeStyle = "rgba(255,255,255,.7)"; ctx.lineWidth = 1.2; ctx.stroke();
      txt(ctx, sign, p.x, p.y + 1, { size: c.r * 1.5, weight: 800, align: "center", color: sign === "+" || h2 ? INK : "#fff" }); ctx.globalAlpha = 1;
    }
  }
}

// ---------- the zoom scene: two portholes at one magnification, everything to scale ----------
function drawPorts(ctx, s, g) {
  const { r, y, x } = g.ports, m = g.small, z = s.protons, n = s.neutrons, d = describe(s);
  const times = magnification(s._zoomed, z, n), hidden = s.guess === "none";
  const D = atomDiameter(z), dn = nucleusDiameter(z + n), pea = nucleusInStadium(z, n);
  const pxA = (2 * r * times) / (FRAME * D), pxS = (2 * r * times) / (FRAME * STADIUM); // px per metre in each frame
  const nucleus = dn * pxA; // the same number of px as the pea
  for (const k of [0, 1]) {
    const cx = x[k];
    ctx.save(); disc(ctx, cx, y, r); ctx.clip();
    if (k === 0) drawInsideAtom(ctx, s, g, cx, y, r, pxA, d, nucleus); else drawStadium(ctx, cx, y, r, pxS, pea);
    ctx.restore();
    // where to look, and whether there is anything to see yet
    const box = Math.max(m ? 9 : 15, nucleus / 2 + (m ? 5 : 9)), arm = m ? 5 : 9;
    ctx.strokeStyle = AMBER; ctx.lineWidth = m ? 1.5 : 2.4;
    if (hidden) { ctx.fillStyle = "rgba(24,62,92,.96)"; const q = m ? 17 : 34; disc(ctx, cx, y, q); ctx.fill(); ctx.stroke(); txt(ctx, "?", cx, y + 1, { size: q * 1.3, weight: 800, align: "center", color: TEAL }); }
    else if (box < r * 0.8) for (const [a, b] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) { ctx.beginPath(); ctx.moveTo(cx + a * (box - arm), y + b * box); ctx.lineTo(cx + a * box, y + b * box); ctx.lineTo(cx + a * box, y + b * (box - arm)); ctx.stroke(); }
    if (!hidden && nucleus < r * 0.9) {
      const words = k === 0 ? (nucleus * SPECK < 2 * r ? "hạt nhân: nhỏ quá, chưa thấy" : "hạt nhân") : nucleus * SPECK < 2 * r ? "ở giữa: chưa thấy gì" : "hạt đậu";
      setFont(ctx, m ? 10.5 : 15, 700); const w = ctx.measureText(words).width + (m ? 10 : 18), h = m ? 15 : 24, ly = y + box + (m ? 11 : 20);
      ctx.fillStyle = "rgba(10,13,40,.82)"; rr(ctx, cx - w / 2, ly - h / 2, w, h, h / 2); ctx.fill(); txt(ctx, words, cx, ly + 0.5, { size: m ? 10.5 : 15, weight: 700, align: "center", color: "#ffe08a" });
    }
    ctx.lineWidth = m ? 5 : 13; ctx.strokeStyle = ramp(ctx, cx - r, y - r, cx + r, y + r, "#ffe1a1", "#c98a3e", "#6d4326", "#e2a558"); disc(ctx, cx, y, r); ctx.stroke();
    const wide = FRAME / times;
    txt(ctx, k === 0 ? `Nguyên tử ${d.name.toLowerCase()}` : "Sân vận động", cx, y + r + (m ? 12 : 23), { size: m ? 12 : 17, weight: 800, align: "center", color: "#fff" });
    txt(ctx, k === 0 ? `khung rộng ${sci(wide * D)} m` : `khung rộng ${lengthText(wide * STADIUM)}`, cx, y + r + (m ? 25 : 44), { size: m ? 10.5 : 14, weight: 600, align: "center", color: "#cfd8ff" });
  }
  // the lever
  const L = g.lever, top = Math.log10(maxZoom(z, n)), kx = L.x0 + ((L.x1 - L.x0) * s.zoom) / 100, hh = m ? 6 : 12;
  txt(ctx, `Cả hai khung cùng phóng to ${s._zoomed < 0.5 ? "1" : roughly(times)} lần`, g.w / 2, g.bench.y + (m ? 11 : 20), { size: m ? 12 : 17, weight: 750, align: "center", color: "#ffe08a" });
  ctx.fillStyle = "#120e2b"; rr(ctx, L.x0 - 4, L.y - hh / 2, L.x1 - L.x0 + 8, hh, hh / 2); ctx.fill();
  ctx.fillStyle = ramp(ctx, L.x0, 0, L.x1, 0, "#46cbff", "#ffb52e", "#ff7a55"); rr(ctx, L.x0 - 4, L.y - hh / 2, kx - L.x0 + 8, hh, hh / 2); ctx.fill();
  for (let p = 0; p <= top; p++) {
    const tx = L.x0 + ((L.x1 - L.x0) * p) / top; ctx.fillStyle = "#cfc6ee"; ctx.fillRect(tx - 0.7, L.y + hh / 2 + (m ? 3 : 6), 1.4, m ? 4 : 8);
    txt(ctx, `×${fmt(10 ** p, 0)}`, tx, L.y + hh / 2 + (m ? 14 : 27), { size: m ? 10 : 14, weight: 600, align: "center", color: "#cfc6ee" });
  }
  const kr = m ? 12 : 18; ctx.save(); ctx.shadowColor = "rgba(0,0,0,.5)"; ctx.shadowBlur = 6; ctx.fillStyle = glow(ctx, kx - 3, L.y - 4, kr * 1.4, "#fff", "#ffd277", "#c5713a"); disc(ctx, kx, L.y, kr * (s._drag?.lever || s._hover === "lever" ? 1.12 : 1)); ctx.fill(); ctx.restore();
  ctx.strokeStyle = "#7a4218"; ctx.lineWidth = 2; ctx.beginPath(); for (const q of [-4, 0, 4]) { ctx.moveTo(kx + q * (m ? 0.8 : 1.1), L.y - kr * 0.4); ctx.lineTo(kx + q * (m ? 0.8 : 1.1), L.y + kr * 0.4); } ctx.stroke();
  for (const b of buttons(s, g).filter(q => q.kind === "round")) { ctx.fillStyle = s._hover === b.id ? "#fff" : "#cfd8ff"; disc(ctx, b.x, b.y, b.r); ctx.fill(); txt(ctx, b.text, b.x, b.y + 1, { size: b.r * 1.5, weight: 800, align: "center", color: INK }); }
}
function drawInsideAtom(ctx, s, g, cx, cy, r, px, d, nucleus) {
  ctx.fillStyle = "#060a24"; ctx.fillRect(cx - r, cy - r, 2 * r, 2 * r);
  // the cloud where the electrons are, out to the atom's radius
  const R = (atomDiameter(d.z) / 2) * px;
  if (R < r * 6) { ctx.fillStyle = glow(ctx, cx, cy, R, "rgba(70,140,255,.42)", "rgba(70,150,255,.36)", "rgba(60,150,255,.26)", "rgba(60,150,255,0)"); disc(ctx, cx, cy, R); ctx.fill(); }
  else { ctx.fillStyle = "rgba(70,140,255,.13)"; ctx.fillRect(cx - r, cy - r, 2 * r, 2 * r); }
  for (let i = 0; i < d.e; i++) { // electrons turn up here and there; their dots are not to scale
    const t = s._clock * 0.55 + rnd(i, 41), n = Math.floor(t), a = rnd(i + n * 31, 42) * TAU, q = (0.18 + 0.72 * Math.sqrt(rnd(i + n * 31, 43))) * R;
    const x = cx + q * Math.cos(a), y = cy + q * Math.sin(a);
    if (Math.hypot(x - cx, y - cy) > r + 10) continue;
    ctx.globalAlpha = Math.sin((t - n) * Math.PI); ball(ctx, "electron", x, y, g.small ? 3 : 5); ctx.globalAlpha = 1;
  }
  if (nucleus * SPECK < 2 * r || s.guess === "none") return; // too small to see in a frame this wide, which is the point
  if (nucleus < (g.small ? 16 : 24)) { ctx.fillStyle = "#ff8a5c"; disc(ctx, cx, cy, nucleus / 2); ctx.fill(); return; }
  const a = d.a, pr = nucleus / 2 / packRadius(a), place = pack(a);
  for (let i = a - 1; i >= 0; i--) { ball(ctx, place[i].turn < d.z ? "proton" : "neutron", cx + place[i].x * pr, cy + place[i].y * pr, pr); }
}
function drawStadium(ctx, cx, cy, r, px, pea) {
  const wide = (2 * r) / px; // metres across the frame
  const X = m => cx + m * px, Y = m => cy + m * px;
  ctx.fillStyle = "#161c3f"; ctx.fillRect(cx - r, cy - r, 2 * r, 2 * r);
  if (wide > 60) {
    ctx.fillStyle = "#8d97c4"; disc(ctx, cx, cy, (STADIUM / 2) * px); ctx.fill();
    for (let i = 0; i < 4; i++) { ctx.strokeStyle = ["#e0633f", "#f0a13c", "#3f7fd6", "#d9e0ff"][i]; ctx.lineWidth = 6 * px; ctx.setLineDash([5.2 * px, 0.9 * px]); disc(ctx, cx, cy, (95 - i * 7.4) * px); ctx.stroke(); }
    ctx.setLineDash([]);
    ctx.fillStyle = "#b9552f"; disc(ctx, cx, cy, 66 * px); ctx.fill();
  }
  // the pitch, 105 m × 68 m, with real line widths
  const line = Math.max(0.12 * px, wide > 40 ? 1 : 0);
  ctx.fillStyle = "#3f9a45"; ctx.fillRect(Math.max(cx - r, X(-54.5)), Math.max(cy - r, Y(-36)), Math.min(2 * r, 109 * px), Math.min(2 * r, 72 * px));
  if (wide > 8) for (let i = -10; i < 10; i += 2) { ctx.fillStyle = "rgba(255,255,255,.09)"; ctx.fillRect(X(i * 5.25), Math.max(cy - r, Y(-34)), 5.25 * px, Math.min(2 * r, 68 * px)); }
  ctx.strokeStyle = "#f3fbef"; ctx.lineWidth = line;
  if (wide > 25) { ctx.strokeRect(X(-52.5), Y(-34), 105 * px, 68 * px); for (const k of [-1, 1]) ctx.strokeRect(k < 0 ? X(-52.5) : X(36), Y(-20.15), 16.5 * px, 40.3 * px); }
  if (wide > 10) { disc(ctx, cx, cy, 9.15 * px); ctx.stroke(); }
  ctx.fillStyle = "#f3fbef"; ctx.fillRect(cx - line / 2, Math.max(cy - r, Y(-34)), line, Math.min(2 * r, 68 * px)); // halfway line, 12 cm wide
  // blades of grass, 3 mm wide, painted white on the line
  const fade = clamp((0.7 - wide) / 0.35, 0, 1);
  if (fade > 0) {
    const cell = 0.011, half = wide / 2 + 0.03, m = Math.ceil(half / cell);
    ctx.lineCap = "round"; ctx.lineWidth = 0.003 * px; ctx.globalAlpha = fade;
    for (const tone of [0, 1]) for (const white of [true, false]) {
      ctx.strokeStyle = white ? ["#dfeedd", "#c9e0c6"][tone] : ["#57b557", "#2f8438"][tone]; ctx.beginPath();
      for (let i = -m; i <= m; i++) for (let j = -m; j <= m; j++) {
        const q = rnd(i * 57 + j, 51); if ((q > 0.5 ? 1 : 0) !== tone) continue;
        const x = (i + rnd(i * 91 + j, 52)) * cell, y = (j + rnd(i + j * 73, 53)) * cell; if ((Math.abs(x) < 0.06) !== white) continue;
        const a = rnd(i * 13 + j * 7, 54) * TAU, l = 0.012 + 0.014 * q; ctx.moveTo(X(x), Y(y)); ctx.lineTo(X(x + l * Math.cos(a)), Y(y + l * Math.sin(a)));
      }
      ctx.stroke();
    }
    ctx.globalAlpha = 1;
  }
  // two players from above and a football, for scale
  if (wide > 1.2 && wide < 90) for (const [x, y, c, a] of [[-2.1, 1.1, "#e5484d", 0.5], [2.6, -1.7, "#2f6fed", -0.7]]) {
    ctx.save(); ctx.translate(X(x), Y(y)); ctx.rotate(a); ctx.fillStyle = "rgba(10,40,20,.3)"; oval(ctx, 0.08 * px, 0.08 * px, 0.26 * px, 0.16 * px); ctx.fillStyle = c; oval(ctx, 0, 0, 0.25 * px, 0.14 * px); ctx.fillStyle = "#3b2418"; oval(ctx, 0, 0, 0.1 * px, 0.11 * px); ctx.restore();
  }
  if (wide > 0.15 && wide < 30) {
    const bx = X(0.42), by = Y(-0.26), q = 0.11 * px; ctx.fillStyle = "rgba(10,40,20,.3)"; oval(ctx, bx + q * 0.25, by + q * 0.3, q, q); ctx.fillStyle = "#fff"; disc(ctx, bx, by, q); ctx.fill();
    ctx.fillStyle = "#22263f"; for (let i = 0; i < 6; i++) { const a = i ? (i * TAU) / 5 : 0, e = i ? q * 0.72 : 0; disc(ctx, bx + e * Math.cos(a), by + e * Math.sin(a), q * (i ? 0.2 : 0.26)); ctx.fill(); }
  }
  if (wide < 0.5) { // a 7 mm ladybird near the pea
    const bx = X(0.021), by = Y(-0.013), q = 0.0035 * px; ctx.fillStyle = "#1c1420"; oval(ctx, bx, by - q * 0.9, q * 0.55, q * 0.5); ctx.fillStyle = "#e03a2c"; oval(ctx, bx, by, q * 0.92, q); ctx.fillStyle = "#1c1420"; ctx.fillRect(bx - q * 0.05, by - q, q * 0.1, 2 * q); for (const [a, b] of [[-0.45, -0.3], [0.45, -0.3], [-0.4, 0.4], [0.4, 0.4]]) oval(ctx, bx + a * q, by + b * q, q * 0.18, q * 0.18);
  }
  if (pea * SPECK >= wide) { const q = (pea / 2) * px, gr = ctx.createRadialGradient(cx - q * 0.35, cy - q * 0.4, q * 0.1, cx, cy, q); gr.addColorStop(0, "#eaff9a"); gr.addColorStop(0.5, "#9ccc35"); gr.addColorStop(1, "#4f8420"); if (q > 5) { ctx.fillStyle = "rgba(20,50,20,.35)"; oval(ctx, cx + q * 0.2, cy + q * 0.25, q, q); } ctx.fillStyle = gr; disc(ctx, cx, cy, q); ctx.fill(); }
}

// ---------- the panel's copy of the bubble ----------
function bubble(box, api) {
  const p = document.createElement("p"), row = document.createElement("div");
  p.className = "hint"; p.style.margin = "0"; p.setAttribute("aria-live", "polite");
  row.style.cssText = "display:flex;flex-direction:column;gap:6px";
  const pills = [0, 1, 2].map(i => {
    const b = document.createElement("button");
    b.type = "button";
    b.addEventListener("click", () => { const c = JOBS[api.state.job].choices?.[i]; if (c) { guess(api.state, api, c[0]); api.sync(); } });
    row.append(b);
    return b;
  });
  box.append(p, row);
  return () => {
    const s = api.state, line = s._line ?? talk(s);
    if (p.textContent !== line.text) p.textContent = line.text;
    row.hidden = !line.choices;
    pills.forEach((b, i) => {
      const c = JOBS[s.job].choices?.[i];
      b.textContent = c ? `Đoán: ${c[1]}` : "";
      b.setAttribute("aria-pressed", String(!!c && s.guess === c[0]));
      b.style.borderColor = c && s.guess === c[0] ? "#2f6fed" : "";
    });
  };
}
const slider = (kind, label) => ({
  type: "slider", key: KEY[kind], label, min: LIMIT[kind][0], max: LIMIT[kind][1], step: 1, digits: 0,
  visible: s => s.job !== "zoom",
  onChange(s) { changed(s, kind); s._last = kind; if (G && s._bits) reconcile(s, G); disturb(s); },
  onCommit: (s, api) => reported(s, api, kind),
});
const hiddenUntilGuessed = (s, text) => (veiled(s) ? "? (đoán trước)" : text);

mount({
  slug: "cau-tao-nguyen-tu",
  version: "1.0.0",
  title: "Cấu tạo nguyên tử",
  hint: "Kéo hạt từ khay thả vào lò; kéo hạt ra ngoài để lấy bớt. Giữ tay trên khay để đổ nhiều hạt. Chạm biển tên để lật mặt sau.",
  initialState,
  sanitize,
  transport: false,
  controls: [
    { type: "select", key: "job", label: "Việc đang làm", options: JOB_IDS.map(id => ({ value: id, label: JOBS[id].label })), onChange: (s, api) => pickJob(s, api, s.job) },
    { type: "custom", render: bubble },
    { type: "button", label: "Giao cho khách", primary: true, visible: s => s.job === "orders" && s.sent !== "yes", action: (s, api) => handOver(s, api) },
    { type: "select", key: "order", label: "Đơn hàng", visible: s => s.job === "orders", options: ORDERS.map((o, i) => ({ value: i, label: `Đơn ${o.no}${o.mystery ? ": món bí ẩn" : ""}` })), onChange(s) { s.sent = ""; s._line = talk(s); } },
    { type: "button", label: "Việc tiếp theo", primary: true, visible: s => s.step === 2 || (s.job === "orders" && s.sent === "yes" && s.done.includes("orders")), action(s, api) { pickJob(s, api, nextJob(s)); api.emit("param", { key: "job", value: s.job }, "param"); } },
    { type: "heading", label: "Trong lò" },
    slider("proton", "Proton (+)"),
    slider("neutron", "Neutron (không mang điện)"),
    slider("electron", "Electron (−)"),
    { type: "select", key: "plate", label: "Tấm tích điện", visible: s => s.job !== "zoom", options: [{ value: "off", label: "Tắt" }, { value: "minus", label: "Âm (−)" }, { value: "plus", label: "Dương (+)" }], onChange: (s, api) => setPlate(s, api, s.plate) },
    { type: "slider", key: "zoom", label: "Cần phóng to", min: 0, max: 100, step: 1, visible: s => s.job === "zoom", format: (v, s) => `×${roughly(magnification(v, s.protons, s.neutrons))}`, onChange(s) { disturb(s); s._line = talk(s); } },
    ...Object.keys(SPECIMENS).map(k => ({ type: "button", label: `Xem nguyên tử ${ELEMENTS[SPECIMENS[k][0] - 1].name.toLowerCase()}`, visible: s => s.job === "zoom" && s.step === 2 && specimenOf(s) !== k, action: (s, api) => pickAtom(s, api, k) })),
    { type: "heading", label: "Tuỳ chỉnh" },
    { type: "checkbox", key: "detail", label: "Biển tên lớp 10: Z, A, kí hiệu, lớp electron", onChange: turned },
    { type: "select", key: "sky", label: "Ngoài cửa sổ", options: SKIES.map(id => ({ value: id, label: SKY_NAMES[id] })) },
  ],
  readouts: [
    { label: "Đang có trong lò", value: s => hiddenUntilGuessed(s, s.job === "zoom" ? describe(s).kindLabel : describe(s).charge ? `Ion ${describe(s).species}` : describe(s).kindLabel) },
    { label: "Khối lượng", value: s => (s.job === "zoom" || !veiled(s) ? `≈ ${describe(s).a} amu` : "?") },
    { label: "Điện tích (số p − số e)", value: s => (s.job === "zoom" || !veiled(s) ? `${describe(s).z} − ${describe(s).e} = ${chargeFull(describe(s).charge)}` : "?") },
    { label: "Hạt nhân", value: s => (s.job === "zoom" || !veiled(s) ? FATE_LABEL[describe(s).fate] : "?") },
  ],
  step(s, dt, api) {
    s._clock = (s._clock ?? 0) + dt;
    if (!G || !s._bits) return;
    const g = G;
    // pouring: a tray (or its − button) held down
    const d = s._drag;
    if (d?.pour && !d.moved && (d.t += dt) > 0.42) { d.t -= Math.max(0.08, 0.18 - d.n * 0.009); d.n += 1; d.sum += Math.abs(put(s, api, d.kind, d.pour)); }
    // particles
    const at = slots(s, g);
    let flying = 0;
    for (const kind of KINDS) {
      const k = { proton: 62, neutron: 58, electron: 120 }[kind], c = 2 * 0.62 * Math.sqrt(k);
      s._bits[kind].forEach((b, i) => {
        if (b === d?.bit) return;
        if (b.wait > 0) { b.wait -= dt; flying += 1; return; }
        const t = at[kind][i], hard = b.in ? (kind === "electron" ? 1.6 : 5) : 1;
        b.vx += ((t.x - b.x) * k * hard - b.vx * c * Math.sqrt(hard)) * dt; b.vy += ((t.y - b.y) * k * hard - b.vy * c * Math.sqrt(hard)) * dt;
        b.x += b.vx * dt; b.y += b.vy * dt;
        if (b.in) return;
        if (Math.hypot(b.x - t.x, b.y - t.y) > (g.small ? 6 : 12)) { flying += 1; return; }
        b.in = true;
        land(s, g, kind, b);
      });
    }
    for (const o of s._out) o.t += dt / 0.45;
    s._out = s._out.filter(o => o.t < 1);
    for (const p of s._sparks) { p.t += dt; p.vy += 260 * dt; p.x += p.vx * dt; p.y += p.vy * dt; }
    s._sparks = s._sparks.filter(p => p.t < p.life);
    // the pull of the plate and the needle
    const here = seen(s), want = veiled(s) ? 0 : pull(s, here);
    s._swayV += ((want - s._sway) * 26 - s._swayV * 5.2) * dt; s._sway += s._swayV * dt;
    const mass = balanceMass(here.protons, here.neutrons, here.electrons);
    s._needleV += ((mass - s._needle) * 90 - s._needleV * 8) * dt; s._needle += s._needleV * dt;
    s._zoomed += (s.zoom - s._zoomed) * (1 - Math.exp(-9 * dt));
    for (const key of ["_turn", "_pulse", "_hop", "_shake", "_quiet"]) if (s[key] > 0) s[key] = Math.max(0, s[key] - dt * (key === "_turn" ? 3.2 : 1.4));
    if (s._gain && ((s._gain.t -= dt) <= 0 || s._quiet > 0)) s._gain = null;
    if (s._party && (s._party.t += dt) > 2.6) s._party = null;
    if (s._rocket != null && (s._rocket += dt / 1.8) > 1) s._rocket = null;
    if (s._note && (s._noteT -= dt) <= 0) s._note = null;
    if (s._wait > 0) s._wait -= dt;
    else if (s._pending && !flying && !d && Math.abs(s._zoomed - s.zoom) < 1.5) { judge(s, api); if (s._line.tone === "good") s._hop = 1; }
  },
  pointer: {
    down(p, s, api, view) {
      const g = (G = geo(view, s)); wake(s, g);
      const b = buttons(s, g).find(q => inButton(q, p, q.kind === "pill" ? 2 : g.small ? 3 : 2));
      if (b?.take) { s._drag = { kind: b.take, pour: -1, t: 0, n: 0, sum: 0, sx: p.x, sy: p.y, button: true }; return true; }
      if (b) { s._press = b.id; return true; }
      if (g.zoom) {
        if (Math.abs(p.y - g.lever.y) > (g.small ? 24 : 40) || p.y < g.bench.y) return false;
        s._drag = { lever: true }; this.move(p, s, api, view); return true;
      }
      const tray = cellAt(g, p);
      if (tray) { s._drag = { kind: tray, pour: 1, t: 0, n: 0, sum: 0, sx: p.x, sy: p.y, x: p.x, y: p.y, moved: false }; return true; }
      const hit = grab(s, g, p);
      if (!hit) return false;
      s._drag = { ...hit, sx: p.x, sy: p.y, x: p.x, y: p.y, moved: false };
      return true;
    },
    move(p, s, api, view) {
      const d = s._drag, g = geo(view, s);
      if (!d) return;
      if (d.lever) { s.zoom = Math.round(clamp((p.x - g.lever.x0) / (g.lever.x1 - g.lever.x0), 0, 1) * 100); s._line = talk(s); return; }
      d.x = p.x; d.y = p.y;
      if (!d.moved && !d.button && !d.sum && Math.hypot(p.x - d.sx, p.y - d.sy) > 7) d.moved = true;
      if (d.bit && d.moved) { d.bit.x = p.x - atomX(s, g); d.bit.y = p.y - g.cy; d.bit.vx = d.bit.vy = 0; }
    },
    up(p, s, api, view) {
      const g = (G = geo(view, s)), d = s._drag;
      s._drag = null;
      if (s._press) {
        const b = buttons(s, g).find(q => q.id === s._press);
        s._press = null;
        if (b && inButton(b, p, 6)) pressButton(s, api, b);
        return;
      }
      if (!d) return;
      if (d.lever) { disturb(s); s._wait = 0.05; api.emit("param", { key: "zoom", value: s.zoom }, "param"); return; }
      const inside = Math.hypot(p.x - atomX(s, g), p.y - g.cy) < g.ring * 1.08;
      let moved = d.sum ?? 0;
      if (d.bit) {
        if (!d.moved || inside) return; // springs back to its place
        const i = s._bits[d.kind].indexOf(d.bit);
        if (s[KEY[d.kind]] <= LIMIT[d.kind][0]) { put(s, api, d.kind, -1); return; }
        if (i >= 0) { drop(s, g, d.kind, i); moved = put(s, api, d.kind, -1); }
      } else if (d.button) moved ||= inButton(buttons(s, g).find(q => q.take === d.kind), p, 8) ? put(s, api, d.kind, -1) : 0;
      else if (!d.moved) moved ||= put(s, api, d.kind, 1);
      else if (inside) moved = put(s, api, d.kind, 1, { kind: d.kind, x: p.x, y: p.y });
      else s._out.push({ kind: d.kind, x: p.x, y: p.y, t: 0 });
      if (moved) reported(s, api, d.kind);
    },
    hover(p, s, api, view) {
      const g = geo(view, s);
      const b = buttons(s, g).find(q => inButton(q, p, 2));
      const tray = cellAt(g, p), lever = g.zoom && p.y > g.bench.y && Math.abs(p.y - g.lever.y) < 40;
      s._hover = b?.id ?? tray ?? (lever ? "lever" : null);
      const near = !s._hover && !g.zoom && s._bits && grab(s, g, p);
      s._near = near ? near.bit : null;
      document.querySelector("canvas").style.cursor = b ? "pointer" : tray || near || lever ? "grab" : "";
    },
  },
  draw(ctx, s, view) {
    DPR = ctx.getTransform().a || 1;
    const g = (G = geo(view, s));
    wake(s, g);
    if (s._size !== `${g.w}|${g.h}`) settle(s, g);
    paintHall(ctx, s, g);
    for (let i = 0; i < 14; i++) { // a few stars twinkle
      const a = 0.35 + 0.65 * Math.abs(Math.sin(s._clock * (0.5 + rnd(i, 61)) + i)), x = g.leftW + rnd(i, 62) * (g.w - g.leftW), y = g.top + rnd(i, 63) * (g.bottom - g.top) * 0.6;
      if (!g.zoom && Math.hypot(x - g.cx, y - g.cy) > g.ring + 4) { ctx.fillStyle = `rgba(255,255,255,${a})`; disc(ctx, x, y, g.small ? 0.9 : 1.6); ctx.fill(); }
    }
    if (g.zoom) drawPorts(ctx, s, g);
    else {
      const c = seen(s), d = describe(c), at = slots(s, g), drag = s._drag;
      drawPan(ctx, s, g);
      if (drag?.moved) { // where to let go
        const inside = Math.hypot(drag.x - atomX(s, g), drag.y - g.cy) < g.ring * 1.08;
        ctx.strokeStyle = inside ? "rgba(255,226,122,.95)" : "rgba(255,226,122,.45)"; ctx.lineWidth = g.small ? 3 : 5; ctx.setLineDash([10, 8]); ctx.lineDashOffset = -s._clock * 30; disc(ctx, g.cx, g.cy, g.ring - g.thick / 2); ctx.stroke(); ctx.setLineDash([]);
      }
      drawPlate(ctx, s, g, d);
      drawAtom(ctx, s, g, at, d);
      if (s._near && !drag) { ctx.strokeStyle = "rgba(255,255,255,.85)"; ctx.lineWidth = 2; disc(ctx, atomX(s, g) + s._near.x, g.cy + s._near.y, (s._bits.electron.includes(s._near) ? g.er : at.pr) + 3); ctx.stroke(); }
      drawBadge(ctx, s, g, d);
      drawDial(ctx, s, g, d);
      drawTrays(ctx, s, g);
      drawFlights(ctx, s, g, at);
      drawHand(ctx, s, g);
    }
    drawParty(ctx, s, g);
    drawTabs(ctx, s, g);
    drawSay(ctx, s, g);
    drawNewStar(ctx, s, g);
    ctx.fillStyle = "rgba(6,8,26,.9)"; ctx.fillRect(0, g.h - g.foot, g.w, g.foot);
    const note = g.zoom
      ? (g.small ? "Đúng tỉ lệ (trừ chấm electron). Nguyên tử không có vỏ cứng." : `Vẽ đúng tỉ lệ, trừ các chấm electron. Bán kính nguyên tử ${ELEMENTS[s.protons - 1].radius} pm (tính toán), hạt nhân r = 1,2 fm × ∛A. Đám mây electron không có vỏ cứng.`)
      : g.small ? "Mô hình, không theo tỉ lệ: hạt nhân vẽ to gấp hàng nghìn lần; vỏ không phải vòng phẳng." : "Đây là mô hình, không theo tỉ lệ: hạt nhân vẽ to hơn thật hàng nghìn lần; các lớp electron không phải là đường đi hình tròn trên một mặt phẳng.";
    txt(ctx, note, g.w / 2, g.h - g.foot / 2 + 0.5, { size: g.small ? 9.5 : 12.5, weight: 500, align: "center", color: "#c3cbf3", max: g.w - 8 });
  },
});

/** The particle under the pointer: electrons first, then the nearest nucleon. */
function grab(s, g, p) {
  const at = slots(s, g), x = p.x - atomX(s, g), y = p.y - g.cy;
  let best = null;
  for (const kind of ["electron", "proton", "neutron"]) for (const bit of s._bits[kind]) {
    const q = Math.hypot(bit.x - x, bit.y - y), reach = (kind === "electron" ? g.er : at.pr) + (kind === "electron" ? (g.small ? 9 : 7) : 4);
    if (q < reach && (!best || q < best.q)) best = { kind, bit, q };
  }
  return best && { kind: best.kind, bit: best.bit };
}
function land(s, g, kind, b) {
  s._pulse = 1;
  if (s._quiet > 0) return;
  weigh(s, kind, 1);
  const x = atomX(s, g) + b.x, y = g.cy + b.y;
  for (let i = 0; i < (kind === "electron" ? 5 : 10); i++) { const a = rnd(i + s._clock, 71) * TAU, v = 40 + rnd(i + s._clock, 72) * (g.small ? 60 : 150); s._sparks.push({ x, y, vx: Math.cos(a) * v, vy: Math.sin(a) * v - 60, t: 0, life: 0.35 + rnd(i, 73) * 0.4, c: kind === "electron" ? "#9fe8ff" : "#ffd277" }); }
  if (kind !== "electron") for (const k of ["proton", "neutron"]) for (const o of s._bits[k]) if (o !== b && o.in) { const q = Math.hypot(o.x, o.y) || 1; o.vx += (o.x / q) * (g.small ? 25 : 60); o.vy += (o.y / q) * (g.small ? 25 : 60); }
}
function drawFlights(ctx, s, g, at) {
  for (const o of s._out) {
    const c = cellOf(g, o.kind).mouth, e = easeOut(o.t), x = o.x + (c.x - o.x) * e, y = o.y + (c.y - o.y) * e - Math.sin(Math.PI * o.t) * (g.small ? 18 : 46);
    ctx.globalAlpha = 1 - o.t ** 4; ball(ctx, o.kind, x, y, o.kind === "electron" ? g.er : Math.max(at.pr, g.small ? 6 : 11)); ctx.globalAlpha = 1;
  }
  const d = s._drag;
  if (d?.moved && d.kind) { const r = d.kind === "electron" ? (g.small ? 8 : 12) : g.small ? 11 : 17; ctx.fillStyle = "rgba(0,0,20,.35)"; oval(ctx, d.x + 3, d.y + (g.small ? 9 : 14), r, r * 0.5); ball(ctx, d.kind, d.x, d.y - 3, r); }
  for (const p of s._sparks) { ctx.globalAlpha = 1 - p.t / p.life; ctx.fillStyle = p.c; disc(ctx, p.x, p.y, g.small ? 1.3 : 2.4); ctx.fill(); }
  ctx.globalAlpha = 1;
}
/** Before the first move: a ghost shows what to drag where. */
function drawHand(ctx, s, g) {
  const kind = JOBS[s.job].kind;
  if (!kind || s.step || !atStart(s) || s._drag || s._pending) return;
  const c = cellOf(g, kind).mouth, away = s.job === "electron", x = atomX(s, g);
  const e = away ? s._bits.electron.at(-1) : null, a = away ? { x: x + e.x, y: g.cy + e.y } : c, b = away ? { x: g.cx + g.ring * 0.75, y: g.cy + g.ring * 0.98 } : { x: x + (c.x < x ? -1 : 1) * g.R * 0.16, y: g.cy + g.R * 0.24 };
  const bend = away ? 0 : g.small ? 14 : 46, mx = (a.x + b.x) / 2 - bend, my = (a.y + b.y) / 2 - bend * 0.4;
  ctx.strokeStyle = "rgba(255,226,122,.9)"; ctx.lineWidth = g.small ? 1.8 : 3; ctx.setLineDash([g.small ? 4 : 8, g.small ? 5 : 8]); ctx.lineDashOffset = -s._clock * 22; ctx.beginPath(); ctx.moveTo(a.x, a.y - (away ? 0 : g.small ? 8 : 18)); ctx.quadraticCurveTo(mx, my, b.x, b.y); ctx.stroke(); ctx.setLineDash([]);
  const t = clamp(((s._clock * 0.45 + 0.55) % 1.35), 0, 1), q = 1 - t, px = q * q * a.x + 2 * q * t * mx + t * t * b.x, py = q * q * a.y + 2 * q * t * my + t * t * b.y;
  ctx.globalAlpha = 0.85; ball(ctx, kind, px, py, kind === "electron" ? (g.small ? 6 : 10) : g.small ? 8 : 14); ctx.globalAlpha = 1;
}
function drawParty(ctx, s, g) {
  if (s._rocket != null) { // the customer's pod leaves with the goods
    const t = s._rocket, x = g.w * (0.42 + 0.5 * t), y = g.bottom - (g.bottom - g.tabsH) * t ** 1.6 * 1.25, k = g.small ? 0.55 : 1.1;
    ctx.save(); ctx.translate(x, y); ctx.rotate(0.45); ctx.scale(k, k);
    ctx.fillStyle = ramp(ctx, 0, 24, 0, 74, "#fff2a8", "rgba(255,140,50,.8)", "rgba(255,90,40,0)"); ctx.beginPath(); ctx.moveTo(-9, 24); ctx.lineTo(9, 24); ctx.lineTo(Math.sin(t * 90) * 4, 74); ctx.fill();
    ctx.fillStyle = "#e0633f"; for (const q of [-1, 1]) { ctx.beginPath(); ctx.moveTo(q * 13, 4); ctx.lineTo(q * 25, 28); ctx.lineTo(q * 10, 22); ctx.fill(); }
    ctx.fillStyle = ramp(ctx, -15, 0, 15, 0, "#fff", "#c3cbf3"); ctx.beginPath(); ctx.moveTo(0, -36); ctx.quadraticCurveTo(20, -8, 13, 25); ctx.lineTo(-13, 25); ctx.quadraticCurveTo(-20, -8, 0, -36); ctx.fill();
    ctx.fillStyle = "#123b57"; disc(ctx, 0, -4, 8); ctx.fill(); ctx.strokeStyle = "#c98a3e"; ctx.lineWidth = 2.5; ctx.stroke(); ctx.restore();
  }
  const f = s._party;
  if (!f) return;
  const t = f.t, k = g.small ? 0.55 : 1;
  for (let i = 0; i < 60; i++) {
    const a = rnd(i, 81) * TAU, v = (0.35 + rnd(i, 82)) * (g.small ? 130 : 330), q = 1 - Math.exp(-2.2 * t), x = g.cx + Math.cos(a) * v * q, y = g.cy + Math.sin(a) * v * q + 60 * k * t * t;
    ctx.globalAlpha = clamp(2.2 - t, 0, 1); ctx.fillStyle = ["#ffcb4a", "#ff7a55", "#63e6d4", "#46cbff", "#fff5dd"][i % 5];
    const r = (3 + rnd(i, 83) * 4) * k; ctx.beginPath(); for (let j = 0; j < 8; j++) { const an = (j * Math.PI) / 4 + t * 2, z = j % 2 ? r * 0.4 : r * 1.5; ctx.lineTo(x + z * Math.cos(an), y + z * Math.sin(an)); } ctx.fill();
  }
  ctx.globalAlpha = 1;
}
/** The star just earned travels to its place in the constellation. */
function drawNewStar(ctx, s, g) {
  const f = s._party;
  if (!f?.job || f.t > 1.25) return;
  const p = tabAt(g, JOB_IDS.indexOf(f.job)), e = easeOut(clamp(f.t / 1.1, 0, 1)), x = g.cx + (p.x - g.cx) * e, y = g.cy + (p.y - g.cy) * e, r = (g.small ? 26 : 56) * (1 - 0.6 * e);
  ctx.fillStyle = glow(ctx, x, y, r, "#fff", "rgba(255,210,90,.8)", "rgba(255,190,60,0)"); disc(ctx, x, y, r); ctx.fill();
}
