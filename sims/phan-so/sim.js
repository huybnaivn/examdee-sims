import { mount, clamp } from "../../kit/v1/kit.js";
import {
  MAX, PLATES, NAMES, CAKES, MISSIONS, GOALS, ORDERS,
  initialState, sanitize, setUp, read, plateOf, compare, simplify, split, toMixed, equivalents, mark, markMixed,
  onBoard, setCut, addPiece, takePiece, movePiece, clearPlate, recut, join, recutBoard,
  orderOf, orderText, served, met, verdict, canGuess, act, goOn, why, advice, status,
} from "./model.js";

const FONT = 'system-ui, -apple-system, "Segoe UI", Roboto, sans-serif';
const TAU = Math.PI * 2;
const TOP = -Math.PI / 2; // slices start at 12 o'clock and go clockwise
const COLOR = { A: "#d6336c", B: "#1971c2" };
const SOFT = { A: "#ffdce7", B: "#d3e8fd" };
const FLY = 0.38; // s, a piece gliding to its place
const SIGN = { "-1": "<", 0: "=", 1: ">" };
const plateNo = { A: 1, B: 2 };
const other = p => (p === "A" ? "B" : "A");

const LOOK = {
  strawberry: { glaze: ["#ffc2d4", "#f78fb0"], swirl: "#ffe3ec", cream: "#fffaf3", fruit: "#e03150", fruit2: "#ff8095", sponge: "#f3cd84", fill: "#fff4e4", crust: "#e58aa6" },
  choco: { glaze: ["#8a5638", "#643a24"], swirl: "#a9714d", cream: "#f6e4cf", fruit: "#d99a4e", fruit2: "#f4c98b", sponge: "#6d4029", fill: "#eed3b2", crust: "#4d2a19" },
  pandan: { glaze: ["#cfeb9c", "#9ccf62"], swirl: "#e9f8c9", cream: "#fffdf0", fruit: "#5c9e31", fruit2: "#a4d772", sponge: "#a9cf6b", fill: "#fbffe9", crust: "#7db147" },
  mango: { glaze: ["#ffe08a", "#ffc23d"], swirl: "#fff0be", cream: "#fffaf0", fruit: "#f4801f", fruit2: "#ffb566", sponge: "#f5d283", fill: "#fff6dd", crust: "#e6a52c" },
};

const rr = (ctx, x, y, w, h, r) => { ctx.beginPath(); ctx.roundRect(x, y, w, h, r); };
const easeOut = t => 1 - (1 - t) ** 3;
const turn = a => a - TAU * Math.round(a / TAU); // shortest way round

// ---------- text with stacked fractions: "{3/4}", "{1 1/2}" ----------

const setFont = (ctx, size, weight) => { ctx.font = `${weight} ${size}px ${FONT}`; };
const sets = new Map();

function typeset(ctx, text, size, maxW, weight) {
  const key = `${text}|${size}|${maxW}|${weight}`;
  if (sets.has(key)) return sets.get(key);
  if (sets.size > 400) sets.clear();
  setFont(ctx, size, weight);
  const space = ctx.measureText(" ").width;
  const lines = [];
  let line = null;
  for (const chunk of text.match(/\n|(?:\{[^}]*\}|[^\s{])+/g) ?? []) {
    if (chunk === "\n") { line = null; continue; }
    const parts = chunk.match(/\{[^}]*\}|[^{]+/g).map(p => {
      const f = p.match(/^\{(?:(\d+) )?(\d+)\/(\d+)\}$/);
      setFont(ctx, size, f ? 700 : weight);
      if (!f) return { text: p, w: ctx.measureText(p).width };
      const whole = f[1] ? ctx.measureText(f[1]).width + size * 0.12 : 0;
      return { whole: f[1], n: f[2], d: f[3], wholeW: whole, w: whole + Math.max(ctx.measureText(f[2]).width, ctx.measureText(f[3]).width) + size * 0.4 };
    });
    const w = parts.reduce((a, p) => a + p.w, 0);
    if (!line || line.w + space + w > maxW) lines.push((line = { parts: [], w: 0, h: size * 1.3 }));
    if (line.parts.length) { line.parts.push({ text: " ", w: space }); line.w += space; }
    line.parts.push(...parts);
    line.w += w;
    if (parts.some(p => p.n)) line.h = size * 2.3;
  }
  const out = { lines, h: lines.reduce((a, l) => a + l.h, 0), w: Math.max(0, ...lines.map(l => l.w)) };
  sets.set(key, out);
  return out;
}

/** Draw marked-up text around (x, y); shrinks until it fits maxW × maxH. Returns its height. */
function rich(ctx, text, x, y, { size = 14, maxW = 1e4, maxH = 1e4, align = "center", valign = "middle", color = "#3b2a20", fracColor = color, weight = 500 } = {}) {
  let set = typeset(ctx, text, size, maxW, weight);
  while ((set.h > maxH || set.w > maxW) && size > 7) set = typeset(ctx, text, (size -= 0.5), maxW, weight);
  let top = valign === "middle" ? y - set.h / 2 : y;
  ctx.save();
  ctx.textBaseline = "middle";
  for (const line of set.lines) {
    let px = align === "center" ? x - line.w / 2 : x;
    const mid = top + line.h / 2;
    for (const p of line.parts) {
      setFont(ctx, size, p.n ? 700 : weight);
      if (p.n) {
        ctx.fillStyle = ctx.strokeStyle = fracColor;
        ctx.textAlign = "left";
        if (p.whole) ctx.fillText(p.whole, px, mid);
        const x0 = px + p.wholeW, cx = x0 + (p.w - p.wholeW) / 2;
        ctx.textAlign = "center";
        ctx.fillText(p.n, cx, mid - size * 0.58);
        ctx.fillText(p.d, cx, mid + size * 0.66);
        ctx.lineWidth = Math.max(1.2, size / 11);
        ctx.beginPath(); ctx.moveTo(x0 + 1, mid); ctx.lineTo(x0 + p.w - p.wholeW - 1, mid); ctx.stroke();
      } else {
        ctx.fillStyle = color;
        ctx.textAlign = "left";
        ctx.fillText(p.text, px, mid);
      }
      px += p.w;
    }
    top += line.h;
  }
  ctx.restore();
  return set.h;
}

// ---------- layout: three columns (Thỏ's plates, the board, Gấu's plates) above the number line ----------

function layout(view) {
  const { w, h } = view;
  const tall = h >= 900 && h > 1.3 * w; // a tablet held upright: the board gets its own row
  const small = !tall && (w < 600 || h < 500);
  const ruler = small ? 80 : 138;
  const bottom = h - ruler; // where the number line begins
  const wall = tall ? 362 : small ? clamp(h * 0.245, 88, 130) : clamp(h * 0.28, 160, 230);
  const P = clamp(tall ? Math.min(w / 4 - 20, (bottom - wall) / 6 - 5) : Math.min(w / 6 - (small ? 6 : 18), (bottom - wall) / 4 - (small ? 1 : 3)), 22, 130);
  const y1 = wall + (bottom - wall - (tall ? 6 : 4) * P) / 2 + P - (tall ? 6 : 0);
  const cx = tall ? { A: w / 2 - P - 26, board: w / 2 - P - 26, B: w / 2 + P + 26 } : { A: w / 6, board: w / 2, B: (w * 5) / 6 };
  const yB = tall ? y1 + 4 * P + 12 : y1;
  const r = small ? clamp(P * 0.35, 15, 24) : 25;
  const step = { r, x: tall ? cx.B : cx.board, y: tall ? yB - P * 0.55 : y1 + P + r + (small ? 6 : 14), dx: small ? 40 : 82 };
  const toolTop = step.y + r + (small ? 7 : 16);
  const toolH = clamp(bottom - toolTop - 4, 26, small ? 56 : 92);
  const toolW = small ? 53 : 104;
  const headR = tall ? 36 : small ? Math.min(wall * 0.2, 20) : wall * 0.19;
  const chalkX = tall ? Math.max(14, (w - 520) / 2) : small ? 72 : clamp(w * 0.272, 222, 300);
  return {
    w, h, small, tall, wall, bottom, P, R: P * 0.86, T: P * 0.13, y1, y2: y1 + 2 * P, yB, cx, step, headR,
    charX: small ? { A: 35, B: w - 35 } : { A: cx.A, B: cx.B },
    noteW: Math.min(262, tall ? 2 * P + 42 : w / 3 - (small ? 7 : 22)),
    tools: ["knife", "cream"].map((kind, i) => ({ kind, x: step.x + (i ? 3 : -toolW - 3), y: toolTop, w: toolW, h: toolH })),
    chalk: { x: chalkX, y: small ? 2 : tall ? 16 : 28, w: w - 2 * chalkX, h: tall ? 152 : wall - (small ? 10 : 50) },
    card: { w: small ? 44 : 116, h: small ? 34 : 74 },
    line: { x0: small ? 22 : 52, x1: w - (small ? 26 : 62), y: bottom + ruler / 2 },
  };
}

const spot = (L, where, cake = 0) => ({ x: L.cx[where], y: (where === "board" ? L.yB : cake ? L.y2 : L.y1) - L.T * 0.45 });
const midAngle = (i, d) => TOP + ((i + 0.5) * TAU) / d;
/** From the tip of a slice to its centre of mass, in cake radii. */
const heart = d => (d === 1 ? 0 : (2 * Math.sin(Math.PI / d)) / ((3 * Math.PI) / d));

/** Where something dropped at p lands: a customer's whole column counts, not only the plate. */
function zoneAt(L, p) {
  const board = Math.hypot(p.x - L.cx.board, p.y - L.yB) < L.P * 1.12;
  if (p.y < L.wall * (L.tall ? 0.55 : 0.35) || p.y > (L.tall ? L.y2 + L.P + 4 : L.bottom + 4)) return board ? "board" : null;
  const reach = L.tall ? L.P + 26 : L.w / 6 - 2;
  for (const plate of PLATES) if (Math.abs(p.x - L.cx[plate]) < reach) return plate;
  return board ? "board" : null;
}

/** The present piece nearest to the finger: near the angle touched, so even 1/12 is easy to pick up. */
function nearestSlice(slots, d, x, y, R) {
  if (Math.hypot(x, y) < R * 0.12 && slots.length) return slots[0];
  const a = Math.atan2(y, x);
  let best = null, gap = Infinity;
  for (const i of slots) {
    const g = Math.abs(turn(midAngle(i, d) - a));
    if (g < gap) { gap = g; best = i; }
  }
  return best;
}

// ---------- transient view data (never saved) ----------

let L = layout({ w: 880, h: 750 });
let api = null;

function vis(s) {
  const { a, b } = read(s);
  return (s._v ??= {
    off: { A: [], B: [], board: [] }, // glide of each piece: { x, y (cake radii), rot, t }
    second: { A: +needsSecond(s, "A"), B: +needsSecond(s, "B") },
    flag: { A: a.n / a.d, B: b.n / b.d },
    pop: { A: 1, B: 1, board: 1 }, // 0 → 1 after a cut or a join: pieces jump apart and settle
    hop: { A: 1, B: 1 }, shake: { A: 1, B: 1 }, fresh: 1,
    fx: [], bits: [], tool: {}, say: null, equalSeen: {}, touched: false,
  });
}
const offsets = (s, where, count) => {
  const list = vis(s).off[where];
  while (list.length < count) list.push(null);
  list.length = count;
  return list;
};
const needsSecond = (s, p) => {
  const f = plateOf(s, p);
  if (f.n > f.d) return true;
  if (f.n < f.d) return false;
  const o = orderOf(s, p);
  return (!!o && compare(o, { n: 1, d: 1 }) > 0) || (s._drag?.kind === "piece" && s._drag.moved && s._drag.from !== p && s._drag.zone === p);
};
const say = (s, text, tone = "warn") => { if (text) vis(s).say = { text, tone, t: tone === "warn" ? 5.5 : 5 }; };

/** Where a slice is right now, as { x, y (its tip), a (turn from 12 o'clock slot 0) }. */
const slotPose = (where, i, d) => {
  const c = spot(L, where, where === "board" ? 0 : Math.floor(i / d));
  return { x: c.x, y: c.y, a: (i % d) * (TAU / d) };
};
function glide(s, where, index, count, d, from) {
  const to = slotPose(where, index, d);
  offsets(s, where, count)[index] = { x: (from.x - to.x) / L.R, y: (from.y - to.y) / L.R, rot: turn(from.a - to.a), t: 0 };
}
/** Slice `index` left a plate that held n: the ones after it close the gap. */
function closeGap(s, plate, index, n, d) {
  const list = offsets(s, plate, n);
  list.splice(index, 1);
  for (let i = index; i < n - 1; i++) {
    const from = slotPose(plate, i + 1, d), to = slotPose(plate, i, d);
    list[i] = { x: (from.x - to.x) / L.R, y: (from.y - to.y) / L.R, rot: turn(from.a - to.a), t: 0 };
  }
}

function confetti(s, x, y, n = 46) {
  const { bits } = vis(s);
  if (matchMedia("(prefers-reduced-motion: reduce)").matches) return;
  const colors = ["#ff6b9a", "#ffd43b", "#4dabf7", "#69db7c", "#ff922b"];
  for (let i = 0; i < n; i++) {
    const a = Math.random() * TAU, v = 90 + Math.random() * 230;
    bits.push({ x, y, vx: Math.cos(a) * v, vy: Math.sin(a) * v - 130, rot: a, t: 0, life: 1.3 + Math.random() * 0.7, color: colors[i % 5], size: L.small ? 4 : 7 });
  }
}

// ---------- learner actions: the scene and the panel both go through these ----------

/** `tell` reports the action itself, so the host hears what was done before what it achieved. */
function perform(s, change, tell) {
  const v = vis(s);
  v.touched = true;
  const r = act(s, change);
  if (!r.ok) say(s, r.text);
  else if (r.text) say(s, r.text, "info");
  else v.say = null;
  if (r.ok) tell?.();
  if (r.equal) {
    const { a, b } = read(s);
    const key = `${mark(a)}${mark(b)}`;
    if (!v.equalSeen[key]) {
      v.equalSeen[key] = true;
      api.emit("equal-fractions", { n1: a.n, d1: a.d, n2: b.n, d2: b.d }, "goal");
    }
  }
  if (r.solved) {
    const { a, b } = read(s);
    v.say = null;
    v.hop.A = v.hop.B = 0;
    confetti(s, L.w / 2, L.wall * 0.7);
    api.emit(
      "customers-served",
      { mission: GOALS.indexOf(s.mission) + 1, n1: a.n, d1: a.d, n2: b.n, d2: b.d, comparison: compare(a, b), guess: ["none", "A", "B", "equal"].indexOf(s.guess) },
      "result"
    );
    if (r.guess === "right") api.emit("prediction-correct", { comparison: compare(a, b) }, "goal");
    if (r.mission) api.emit("mission-done", { mission: r.mission }, "goal");
  }
  return r;
}

const moved = (s, plate, change) => {
  const f = plateOf(s, plate);
  api.emit("piece-moved", { plate: plateNo[plate], change, n: f.n, d: f.d }, "action");
};
const refused = (s, plate, pieceParts) =>
  api.emit("piece-refused", { plate: plateNo[plate], plateParts: plateOf(s, plate).d, pieceParts }, "action");

function serve(s, plate, slot, from) {
  const d = s.cut;
  const wasServed = served(s, plate);
  if (slot == null) slot = onBoard(s)[0];
  const last = onBoard(s).length === 1;
  s.sel = plateNo[plate];
  const r = perform(s, st => addPiece(st, plate, slot), () => moved(s, plate, 1));
  if (!r.ok) {
    if (r.text) { vis(s).shake[plate] = 0; refused(s, plate, d); }
    if (from) glide(s, "board", slot, d, d, from);
    return;
  }
  const { n } = plateOf(s, plate);
  glide(s, plate, n - 1, n, d, from ?? slotPose("board", slot, d));
  if (last) vis(s).fresh = 0;
  if (!wasServed && served(s, plate)) vis(s).hop[plate] = 0;
}

function takeOff(s, plate, index, from) {
  const { n, d } = plateOf(s, plate);
  const start = from ?? slotPose(plate, n - 1, d);
  const r = perform(s, st => takePiece(st, plate), () => moved(s, plate, -1));
  if (!r.ok) return;
  closeGap(s, plate, index ?? n - 1, n, d);
  if (r.slot >= 0) glide(s, "board", r.slot, d, d, start);
}

function useTool(s, kind, where) {
  const joining = kind === "cream";
  if (joining && where === "board") return say(s, "Túi kem dùng để gộp các miếng đã nằm trên đĩa của khách.");
  const tell = () => {
    const f = where === "board" ? { n: onBoard(s).length, d: s.cut } : plateOf(s, where);
    api.emit("pieces-recut", { plate: plateNo[where] ?? 0, factor: s.factor, joined: +joining, n: f.n, d: f.d }, "action");
  };
  const r = perform(s, st => (where === "board" ? recutBoard(st) : joining ? join(st, where) : recut(st, where)), tell);
  if (!r.ok) { if (where !== "board") vis(s).shake[where] = 0; return; }
  const v = vis(s);
  v.off[where] = [];
  v.pop[where] = 0;
  v.fx.push({ kind, where, t: 0 });
  if (where !== "board") s.sel = plateNo[where];
}

function freshCake(s) {
  const v = vis(s);
  v.touched = true;
  v.off.board = [];
  v.pop.board = 0;
  v.fx.push({ kind: "knife", where: "board", t: 0 });
}
function changeCut(s, by) {
  const r = setCut(s, s.cut + by);
  if (!r.ok) return say(s, r.text);
  freshCake(s);
  api.emit("param", { key: "cut", value: s.cut }, "param");
}
function newScene(s) {
  const done = s._v?.equalSeen;
  s._v = null;
  s._drag = null;
  vis(s).equalSeen = done ?? {};
  vis(s).fresh = 0;
}
const guess = (s, value) => {
  if (!canGuess(s)) return;
  s.guess = value;
  api.emit("param", { key: "guess", value }, "param");
};
const selected = s => PLATES[s.sel - 1];

// ---------- drawing: cake ----------

const textures = new Map();
/** The top of a whole cake, painted once per look and size. Decoration is even all round, so equal slices look equal. */
function cakeTop(look, R) {
  const k = window.devicePixelRatio || 1;
  const key = `${look}|${Math.round(R * k)}`;
  if (textures.has(key)) return textures.get(key);
  if (textures.size > 12) textures.clear();
  const c = document.createElement("canvas");
  const size = (c.width = c.height = Math.ceil(2 * R * k) + 2);
  const g = c.getContext("2d");
  const { glaze, swirl, cream, fruit, fruit2 } = LOOK[look];
  g.translate(size / 2, size / 2);
  g.scale((R * k) / 100, (R * k) / 100);
  const base = g.createRadialGradient(0, 0, 10, 0, 0, 102);
  base.addColorStop(0, glaze[0]); base.addColorStop(1, glaze[1]);
  g.fillStyle = base;
  g.beginPath(); g.arc(0, 0, 103, 0, TAU); g.fill();
  g.strokeStyle = swirl; g.globalAlpha = 0.75; g.lineWidth = 3;
  for (const r of [16, 30]) { g.beginPath(); g.arc(0, 0, r, 0, TAU); g.stroke(); }
  g.globalAlpha = 1;
  for (let i = 0; i < 24; i++) { // a ring of piped cream
    const a = TOP + ((i + 0.5) * TAU) / 24, x = Math.cos(a) * 88, y = Math.sin(a) * 88;
    g.fillStyle = "rgba(90,40,30,.18)"; g.beginPath(); g.arc(x * 0.985, y * 0.985 + 2.5, 11.5, 0, TAU); g.fill();
    g.fillStyle = cream; g.beginPath(); g.arc(x, y, 11, 0, TAU); g.fill();
    g.fillStyle = "rgba(150,90,60,.16)"; g.beginPath(); g.arc(x, y, 5, 0, TAU); g.fill();
    g.fillStyle = cream; g.beginPath(); g.arc(x - 1, y - 1.5, 3.6, 0, TAU); g.fill();
  }
  for (let i = 0; i < 12; i++) { // twelve bits of fruit
    const a = TOP + ((i + 0.5) * TAU) / 12, x = Math.cos(a) * 57, y = Math.sin(a) * 57;
    g.fillStyle = "rgba(90,30,30,.22)"; g.beginPath(); g.arc(x, y + 3, 9.5, 0, TAU); g.fill();
    g.fillStyle = fruit; g.beginPath(); g.arc(x, y, 9.5, 0, TAU); g.fill();
    g.fillStyle = fruit2; g.beginPath(); g.arc(x - 2.6, y - 3, 3.6, 0, TAU); g.fill();
  }
  textures.set(key, c);
  return c;
}

/** One slice: 1/d of a cake of radius L.R with its tip at (x, y), turned by `a` from slot 0. */
function drawSlice(ctx, look, x, y, a, d, gap = 0.018, lift = 0) {
  const { R, T } = L;
  const half = Math.PI / d;
  const mid = TOP + half + a;
  if (d > 1) { x += Math.cos(mid) * gap * R; y += Math.sin(mid) * gap * R; }
  y -= lift;
  const path = dy => {
    ctx.beginPath();
    if (d > 1) ctx.moveTo(x, y + dy);
    ctx.arc(x, y + dy, R, mid - half, mid + half);
    ctx.closePath();
  };
  const c = LOOK[look];
  if (lift) { ctx.fillStyle = "rgba(70,35,15,.22)"; path(T + lift + 3); ctx.fill(); }
  const step = Math.max(1, T / 9);
  for (let t = T; t > 0; t -= step) {
    const k = t / T;
    ctx.fillStyle = k < 0.24 ? c.crust : k < 0.5 ? c.sponge : k < 0.68 ? c.fill : c.sponge;
    path(t); ctx.fill();
  }
  ctx.save();
  path(0); ctx.clip();
  ctx.translate(x, y); ctx.rotate(a);
  ctx.drawImage(cakeTop(look, R), -R - 1, -R - 1, 2 * R + 2, 2 * R + 2);
  ctx.restore();
  path(0);
  ctx.strokeStyle = look === "choco" ? "rgba(255,232,205,.62)" : "rgba(110,50,30,.55)"; ctx.lineWidth = L.small ? 1 : 1.6; ctx.lineJoin = "round"; ctx.stroke();
}

/** All slices of one cake position, back to front, with the empty places of the cut cake outlined. */
function drawCake(ctx, s, where, cake, slots, d, { ghosts = true } = {}) {
  const v = vis(s);
  const c = spot(L, where, cake);
  const pop = 1 - v.pop[where];
  const gap = 0.018 + 0.11 * Math.sin(Math.PI * Math.min(1, pop)) * pop;
  if (ghosts) {
    ctx.strokeStyle = "rgba(120,80,50,.42)"; ctx.lineWidth = L.small ? 1 : 1.4;
    ctx.setLineDash(L.small ? [3, 3] : [5, 5]);
    ctx.beginPath(); ctx.arc(c.x, c.y, L.R, 0, TAU); ctx.stroke();
    if (d > 1) {
      ctx.beginPath();
      for (let i = 0; i < d; i++) { const a = TOP + (i * TAU) / d; ctx.moveTo(c.x, c.y); ctx.lineTo(c.x + Math.cos(a) * L.R, c.y + Math.sin(a) * L.R); }
      ctx.stroke();
    }
    ctx.setLineDash([]);
  }
  const list = v.off[where];
  const base = cake * d;
  const pieces = slots.map(i => {
    const o = list[base + i];
    const f = o ? 1 - easeOut(Math.min(1, o.t / FLY)) : 0;
    return { x: c.x + (o ? o.x * f * L.R : 0), y: c.y + (o ? o.y * f * L.R : 0), a: (i * TAU) / d + (o ? o.rot * f : 0), f, i };
  });
  pieces.sort((p, q) => (p.f > 0) - (q.f > 0) || Math.sin(TOP + Math.PI / d + p.a) - Math.sin(TOP + Math.PI / d + q.a));
  const hot = s._hover?.where === where && s._hover.index >= base && s._hover.index < base + d ? s._hover.index - base : -1;
  for (const p of pieces) drawSlice(ctx, s.cake, p.x, p.y, p.a, d, gap, p.i === hot && !p.f ? 4 : Math.sin(Math.PI * p.f) * 8);
}

// ---------- drawing: customers ----------

function face(ctx, who, x, y, r, { mood = "calm", look = null, clock = 0, mini = false } = {}) {
  ctx.save();
  ctx.translate(x, y);
  ctx.scale(r, r);
  const el = (cx, cy, rx, ry, color, rot = 0) => { ctx.fillStyle = color; ctx.beginPath(); ctx.ellipse(cx, cy, rx, ry, rot, 0, TAU); ctx.fill(); };
  const sway = mini ? 0 : Math.sin(clock * 1.7) * 0.05;
  if (who === "A") {
    for (const side of [-1, 1]) {
      ctx.save();
      ctx.translate(side * 0.42, -0.72); ctx.rotate(side * 0.16 + sway * side);
      el(0, -0.62, 0.27, 0.8, "#e9d3c6"); el(0, -0.62, 0.23, 0.76, "#fffaf6"); el(0, -0.58, 0.12, 0.56, "#ffb8c9");
      ctx.restore();
    }
    el(0, 0.03, 1.04, 0.96, "#e9d3c6"); el(0, 0, 1, 0.93, "#fffaf6");
  } else {
    for (const side of [-1, 1]) { el(side * 0.74, -0.68, 0.36, 0.36, "#9a6539"); el(side * 0.74, -0.68, 0.2, 0.2, "#e8c39a"); }
    el(0, 0.03, 1.04, 0.98, "#9a6539"); el(0, 0, 1, 0.95, "#c08a56"); el(0, 0.36, 0.46, 0.36, "#f3dcbc");
  }
  for (const side of [-1, 1]) el(side * 0.64, 0.3, 0.19, 0.13, "rgba(255,110,130,.45)");
  const dx = look ? clamp((look.x - x) / 300, -1, 1) * 0.07 : 0, dy = look ? clamp((look.y - y) / 300, -1, 1) * 0.07 : 0;
  ctx.strokeStyle = ctx.fillStyle = "#33211a";
  ctx.lineWidth = 0.09; ctx.lineCap = "round";
  const blink = !mini && (clock + (who === "A" ? 0 : 1.3)) % 4.1 < 0.12;
  for (const side of [-1, 1]) {
    const ex = side * 0.38;
    if (mood === "happy") { ctx.beginPath(); ctx.arc(ex, -0.02, 0.15, Math.PI * 1.12, Math.PI * 1.88); ctx.stroke(); }
    else if (blink) { ctx.beginPath(); ctx.moveTo(ex - 0.12, -0.05); ctx.lineTo(ex + 0.12, -0.05); ctx.stroke(); }
    else { el(ex + dx, -0.08 + dy, 0.125, 0.155, "#33211a"); el(ex + dx + 0.04, -0.14 + dy, 0.045, 0.05, "#fff"); }
  }
  el(0, 0.19, who === "A" ? 0.09 : 0.14, who === "A" ? 0.065 : 0.1, who === "A" ? "#f2748f" : "#33211a");
  ctx.strokeStyle = "#33211a"; ctx.lineWidth = 0.065;
  if (mood === "open" || mood === "happy") {
    ctx.fillStyle = "#8f2f3a";
    ctx.beginPath();
    if (mood === "open") ctx.ellipse(0, 0.52, 0.17, 0.19, 0, 0, TAU); else { ctx.arc(0, 0.38, 0.26, 0, Math.PI); ctx.closePath(); }
    ctx.fill();
    el(0, mood === "open" ? 0.62 : 0.55, 0.11, 0.07, "#ff8fa0");
  } else {
    ctx.beginPath(); ctx.arc(-0.12, 0.33, 0.12, 0.15, Math.PI * 0.95); ctx.moveTo(0.235, 0.345); ctx.arc(0.12, 0.33, 0.12, 0.15, Math.PI * 0.95); ctx.stroke();
  }
  ctx.restore();
}

function customer(ctx, s, p) {
  const v = vis(s);
  const r = L.headR, x = L.charX[p];
  const cardTop = L.wall - L.card.h + (L.small ? 3 : 8);
  const hop = v.hop[p] < 1 ? Math.abs(Math.sin(v.hop[p] * Math.PI * 3)) * (1 - v.hop[p]) * r * 0.7 : 0;
  const y = cardTop - r * (L.small ? 0.62 : 0.8) - hop;
  const d = s._drag;
  const wanting = d?.kind === "piece" && d.moved && d.zone === p;
  const happy = s.solved || served(s, p) || v.hop[p] < 1;
  // body
  ctx.fillStyle = p === "A" ? "#ff8fb1" : "#4c9be8";
  ctx.beginPath(); ctx.moveTo(x - r * 1.85, L.wall + 4);
  ctx.bezierCurveTo(x - r * 1.9, y + r * 1.25, x - r * 1.2, y + r * 0.8, x, y + r * 0.8);
  ctx.bezierCurveTo(x + r * 1.2, y + r * 0.8, x + r * 1.9, y + r * 1.25, x + r * 1.85, L.wall + 4);
  ctx.closePath(); ctx.fill();
  face(ctx, p, x, y, r, { mood: wanting ? "open" : happy ? "happy" : "calm", look: d ?? null, clock: s._clock ?? 0 });
  // scarf
  ctx.fillStyle = p === "A" ? "#e64980" : "#1c6fbf";
  rr(ctx, x - r * 0.72, y + r * 0.86, r * 1.44, r * 0.3, r * 0.15); ctx.fill();
}

/** The order each customer holds up over the counter. */
function orderCard(ctx, s, p) {
  const { w, h } = L.card;
  const x = L.charX[p] - w / 2, y = L.wall - h + (L.small ? 3 : 8);
  const paw = p === "A" ? "#fffaf6" : "#c08a56";
  if (s.mission === "free") { // no order: paws rest on the counter
    for (const side of [-1, 1]) { ctx.fillStyle = paw; ctx.beginPath(); ctx.ellipse(L.charX[p] + side * L.headR, L.wall, L.headR * 0.36, L.headR * 0.25, 0, 0, TAU); ctx.fill(); }
    return;
  }
  ctx.save();
  ctx.shadowColor = "rgba(80,40,20,.3)"; ctx.shadowBlur = L.small ? 4 : 9; ctx.shadowOffsetY = 2;
  ctx.fillStyle = "#fffdf7"; rr(ctx, x, y, w, h, L.small ? 6 : 10); ctx.fill();
  ctx.restore();
  ctx.strokeStyle = COLOR[p]; ctx.lineWidth = L.small ? 1.5 : 2.5; rr(ctx, x, y, w, h, L.small ? 6 : 10); ctx.stroke();
  const text = orderText(s, p);
  if (text) {
    if (!L.small) {
      rich(ctx, "Cho tớ", x + 38, y + h / 2 - 5, { size: 14, weight: 600 });
      rich(ctx, "cái bánh", x + 38, y + h / 2 + 13, { size: 12, color: "#8a6a55" });
      rich(ctx, text, x + w - 30, y + h / 2 + 2, { size: 23, color: COLOR[p], weight: 800, maxW: 52 });
    } else rich(ctx, text, x + w / 2, y + h / 2, { size: 13, color: COLOR[p], weight: 700 });
  } else {
    const wish = s.mission === "simplest" ? "Ít miếng nhất!" : p === "A" ? "Tớ có bánh rồi" : "Nhiều bằng Thỏ!";
    rich(ctx, wish, x + w / 2, y + h / 2, { size: L.small ? 10 : 15, maxW: w - 4, maxH: h - 4, color: COLOR[p], weight: 700 });
  }
  const pr = L.headR * 0.24;
  for (const k of [0.1, 0.9]) { ctx.fillStyle = paw; ctx.beginPath(); ctx.ellipse(x + k * w, y + pr * 0.2, pr * 1.1, pr, 0, 0, TAU); ctx.fill(); ctx.strokeStyle = "rgba(120,80,50,.4)"; ctx.lineWidth = 1; ctx.stroke(); }
  if (served(s, p) || (s.mission === "equal" && s.solved)) {
    const tx = x + w - 2, ty = y + h - (L.small ? 6 : 10), tr = L.small ? 7 : 12;
    ctx.fillStyle = "#2f9e44"; ctx.beginPath(); ctx.arc(tx, ty, tr, 0, TAU); ctx.fill();
    ctx.strokeStyle = "#fff"; ctx.lineWidth = tr * 0.26; ctx.lineCap = "round"; ctx.lineJoin = "round";
    ctx.beginPath(); ctx.moveTo(tx - tr * 0.45, ty); ctx.lineTo(tx - tr * 0.1, ty + tr * 0.38); ctx.lineTo(tx + tr * 0.48, ty - tr * 0.36); ctx.stroke();
  }
}

// ---------- drawing: the shop ----------

const stages = new Map();
function backdrop(name, paint) {
  const k = window.devicePixelRatio || 1;
  const key = `${name}|${L.w}x${L.h}|${k}`;
  if (!stages.has(key)) {
    if (stages.size > 6) stages.clear();
    const c = document.createElement("canvas");
    c.width = Math.round(L.w * k); c.height = Math.round(L.h * k);
    const g = c.getContext("2d");
    g.scale(k, k);
    paint(g);
    stages.set(key, c);
  }
  return stages.get(key);
}

function paintWall(ctx) {
  const { w, wall, small } = L;
  const bg = ctx.createLinearGradient(0, 0, 0, wall);
  bg.addColorStop(0, "#ffe9cf"); bg.addColorStop(1, "#ffd9b3");
  ctx.fillStyle = bg; ctx.fillRect(0, 0, w, wall + 10);
  ctx.fillStyle = "rgba(255,255,255,.35)";
  const sw = small ? 14 : 26;
  for (let x = 0; x < w; x += sw * 2) ctx.fillRect(x, 0, sw, wall + 10);
  if (!small) {
    // shelves of bread behind the customers
    for (const cx of [L.cx.A, L.cx.B]) {
      const y = L.tall ? wall - 74 : wall * 0.62;
      ctx.fillStyle = "#b97a48"; rr(ctx, cx - 128, y, 256, 9, 4); ctx.fill();
      ctx.fillStyle = "rgba(90,50,20,.16)"; ctx.fillRect(cx - 124, y + 9, 248, 5);
      const loaf = (x, rx, ry, a, b) => {
        ctx.fillStyle = a; ctx.beginPath(); ctx.ellipse(x, y - ry, rx, ry, 0, 0, TAU); ctx.fill();
        ctx.strokeStyle = b; ctx.lineWidth = 2.4; ctx.lineCap = "round";
        for (const o of [-0.45, 0, 0.45]) { ctx.beginPath(); ctx.moveTo(x + o * rx - 3, y - ry * 1.35); ctx.lineTo(x + o * rx + 4, y - ry * 0.8); ctx.stroke(); }
      };
      if (!L.tall) { loaf(cx - 96, 27, 14, "#d9954f", "#f6d19a"); loaf(cx + 98, 25, 15, "#c97f3c", "#f0c58a"); }
      else if (cx < w / 2) loaf(w / 2, 27, 14, "#d9954f", "#f6d19a");
    }
    // awning
    const n = Math.round(w / 44), aw = w / n;
    for (let i = 0; i < n; i++) {
      ctx.fillStyle = i % 2 ? "#fffaf3" : "#f0637f";
      ctx.beginPath(); ctx.moveTo(i * aw, 0); ctx.lineTo((i + 1) * aw, 0); ctx.lineTo((i + 1) * aw, 14); ctx.arc((i + 0.5) * aw, 14, aw / 2, 0, Math.PI); ctx.closePath(); ctx.fill();
    }
    ctx.fillStyle = "rgba(120,50,30,.10)"; ctx.fillRect(0, 0, w, 6);
  }
}

function paintCounter(ctx) {
  const { w, h, wall, bottom, small } = L;
  const wood = ctx.createLinearGradient(0, wall, 0, bottom);
  wood.addColorStop(0, "#e9bd86"); wood.addColorStop(1, "#dba769");
  ctx.fillStyle = wood; ctx.fillRect(0, wall, w, bottom - wall);
  ctx.fillStyle = "#f6d6a8"; ctx.fillRect(0, wall, w, small ? 3 : 6); // back edge catches the light
  ctx.strokeStyle = "rgba(150,95,45,.22)"; ctx.lineWidth = 1.2;
  const rows = small ? 4 : 6;
  for (let i = 1; i < rows; i++) { const y = wall + ((bottom - wall) * i) / rows; ctx.beginPath(); ctx.moveTo(0, y); ctx.bezierCurveTo(w * 0.3, y - 5, w * 0.6, y + 6, w, y - 2); ctx.stroke(); }
  // front of the counter, where the number line hangs
  const front = ctx.createLinearGradient(0, bottom, 0, h);
  front.addColorStop(0, "#fff6e8"); front.addColorStop(1, "#ffe8cd");
  ctx.fillStyle = front; ctx.fillRect(0, bottom, w, h - bottom);
  ctx.fillStyle = "#b97a48"; ctx.fillRect(0, bottom - (small ? 3 : 6), w, small ? 4 : 8);
  ctx.fillStyle = "rgba(110,60,20,.14)"; ctx.fillRect(0, bottom + (small ? 1 : 2), w, small ? 2 : 5);
  // cutting board
  const c = spot(L, "board");
  const y = c.y + L.T * 0.45;
  ctx.fillStyle = "rgba(90,50,20,.28)"; ctx.beginPath(); ctx.arc(c.x, y + (small ? 4 : 8), L.P, 0, TAU); ctx.fill();
  ctx.fillStyle = "#9c6232"; ctx.beginPath(); ctx.arc(c.x, y + (small ? 2 : 5), L.P, 0, TAU); ctx.fill();
  ctx.fillStyle = "#c98d55"; ctx.beginPath(); ctx.arc(c.x, y, L.P, 0, TAU); ctx.fill();
  ctx.strokeStyle = "rgba(120,70,30,.28)"; ctx.lineWidth = 1.2;
  for (const k of [0.95, 0.8, 0.62, 0.45, 0.28]) { ctx.beginPath(); ctx.arc(c.x, y, L.P * k, 0, TAU); ctx.stroke(); }
}

function drawPlate(ctx, p, cake, alpha, on, shake) {
  const c = spot(L, p, cake);
  const x = c.x + shake, y = c.y + L.T * 0.45, r = L.P;
  ctx.save();
  ctx.globalAlpha = alpha;
  ctx.fillStyle = "rgba(90,50,20,.25)"; ctx.beginPath(); ctx.arc(x, y + (L.small ? 3 : 6), r - 0.5, 0, TAU); ctx.fill();
  ctx.fillStyle = "#fff"; ctx.beginPath(); ctx.arc(x, y, r - 0.5, 0, TAU); ctx.fill();
  ctx.strokeStyle = on ? COLOR[p] : SOFT[p]; ctx.lineWidth = on ? (L.small ? 3 : 5) : L.small ? 2.5 : 4;
  ctx.beginPath(); ctx.arc(x, y, r - (L.small ? 2.5 : 4.5), 0, TAU); ctx.stroke();
  const well = ctx.createRadialGradient(x, y, r * 0.5, x, y, r * 0.86);
  well.addColorStop(0, "#fffdf9"); well.addColorStop(1, "#f3e9dd");
  ctx.fillStyle = well; ctx.beginPath(); ctx.arc(x, y, r * 0.86, 0, TAU); ctx.fill();
  ctx.restore();
}

function toolIcon(ctx, kind, x, y, k) {
  ctx.save();
  ctx.translate(x, y); ctx.scale(k, k);
  if (kind === "knife") {
    ctx.rotate(-0.62);
    ctx.fillStyle = "#8a5a33"; rr(ctx, 9, -4, 21, 9, 4); ctx.fill();
    ctx.fillStyle = "#d8dee6"; ctx.beginPath(); ctx.moveTo(10, -6); ctx.lineTo(-24, -6); ctx.quadraticCurveTo(-31, 2, -20, 8); ctx.lineTo(10, 8); ctx.closePath(); ctx.fill();
    ctx.fillStyle = "#fff"; ctx.beginPath(); ctx.moveTo(10, 3); ctx.lineTo(-25, 3); ctx.quadraticCurveTo(-24, 7, -20, 8); ctx.lineTo(10, 8); ctx.closePath(); ctx.fill();
    ctx.fillStyle = "#f4d9b8"; for (const px of [15, 23]) { ctx.beginPath(); ctx.arc(px, 0.5, 1.4, 0, TAU); ctx.fill(); }
  } else {
    ctx.rotate(0.5);
    ctx.fillStyle = "#fff"; ctx.strokeStyle = "#7aa5cf"; ctx.lineWidth = 1.6; ctx.lineJoin = "round";
    ctx.beginPath(); ctx.moveTo(-14, -20); ctx.quadraticCurveTo(0, -30, 14, -20); ctx.lineTo(4, 13); ctx.lineTo(-4, 13); ctx.closePath(); ctx.fill(); ctx.stroke();
    ctx.fillStyle = "#a9cdf0"; ctx.beginPath(); ctx.moveTo(-11.5, -12); ctx.lineTo(11.5, -12); ctx.lineTo(9, -4); ctx.lineTo(-9, -4); ctx.closePath(); ctx.fill();
    ctx.fillStyle = "#8d99a8"; ctx.beginPath(); ctx.moveTo(-4, 13); ctx.lineTo(4, 13); ctx.lineTo(1.5, 21); ctx.lineTo(-1.5, 21); ctx.closePath(); ctx.fill();
    ctx.fillStyle = "#ffd9e4"; ctx.beginPath(); ctx.arc(0, 23, 3.4, 0, TAU); ctx.fill();
  }
  ctx.restore();
}

/** The thing to touch next, when the scene is waiting for it. */
const nudge = s => (s._drag || s.solved ? null : s.mission === "simplest" ? (vis(s).touched ? null : "cream") : s.cut === 1 ? "plus" : null);
const pulse = s => 0.5 + 0.5 * Math.sin((s._clock ?? 0) * 5);

function boardControls(ctx, s) {
  const { step, small } = L;
  const next = nudge(s);
  if (next === "plus") {
    ctx.fillStyle = `rgba(255,250,215,${0.55 + 0.4 * pulse(s)})`;
    ctx.beginPath(); ctx.arc(step.x + step.dx, step.y, step.r + (small ? 3 : 6) + pulse(s) * (small ? 2 : 4), 0, TAU); ctx.fill();
  }
  for (const side of [-1, 1]) {
    const x = step.x + side * step.dx;
    const off = side < 0 ? s.cut <= 1 : s.cut >= MAX;
    const hot = s._hover?.where === "step" && s._hover.index === side && !off;
    ctx.globalAlpha = off ? 0.45 : 1;
    ctx.fillStyle = "rgba(90,50,20,.3)"; ctx.beginPath(); ctx.arc(x, step.y + (small ? 2 : 3), step.r, 0, TAU); ctx.fill();
    ctx.fillStyle = hot ? "#fff3d6" : "#fffdf7"; ctx.beginPath(); ctx.arc(x, step.y, step.r, 0, TAU); ctx.fill();
    ctx.strokeStyle = "#a15f2c"; ctx.lineWidth = small ? 1.5 : 2; ctx.stroke();
    ctx.lineWidth = small ? 3 : 4; ctx.lineCap = "round";
    const k = step.r * 0.42;
    ctx.beginPath(); ctx.moveTo(x - k, step.y); ctx.lineTo(x + k, step.y); if (side > 0) { ctx.moveTo(x, step.y - k); ctx.lineTo(x, step.y + k); } ctx.stroke();
    ctx.globalAlpha = 1;
  }
  rich(ctx, s.cut === 1 ? "1" : String(s.cut), step.x, step.y - (small ? 7 : 10), { size: small ? 19 : 30, weight: 800, color: "#6b3a14" });
  rich(ctx, small ? "phần" : s.cut === 1 ? "bánh để nguyên" : "phần bằng nhau", step.x, step.y + (small ? 10 : 16), { size: small ? 10.5 : 13.5, color: "#6b3a14", weight: 600 });
  for (const t of L.tools) {
    const held = s._drag?.kind === t.kind && s._drag.moved;
    const hot = s._hover?.where === "tool" && s._hover.index === t.kind;
    ctx.fillStyle = hot ? "rgba(255,255,255,.72)" : "rgba(255,250,240,.5)"; rr(ctx, t.x, t.y, t.w, t.h, small ? 9 : 14); ctx.fill();
    const wanted = next === t.kind;
    ctx.strokeStyle = wanted ? `rgba(255,250,215,${0.5 + 0.5 * pulse(s)})` : "rgba(150,95,45,.45)"; ctx.lineWidth = wanted ? (small ? 3 : 5) : 1.2; ctx.stroke();
    const textH = small ? 14 : 24;
    if (!held) toolIcon(ctx, t.kind, t.x + t.w / 2 - (small ? 4 : 8), t.y + (t.h - textH) / 2 + (small ? 1 : 3), Math.min((t.h - textH) / 48, t.w / 68));
    rich(ctx, t.kind === "knife" ? `Cắt làm ${s.factor}` : `Gộp ${s.factor}`, t.x + t.w / 2, t.y + t.h - textH / 2 - 1, { size: small ? 10.5 : 14, weight: 700, color: "#6b3a14", maxW: t.w - 3 });
    // small ⇄: tap to swap 2 and 3
    const bx = t.x + t.w - (small ? 9 : 16), by = t.y + (small ? 9 : 16), br = small ? 6.5 : 11;
    ctx.fillStyle = "#8a4f20"; ctx.beginPath(); ctx.arc(bx, by, br, 0, TAU); ctx.fill();
    rich(ctx, String(s.factor), bx, by + 0.5, { size: small ? 9.5 : 14, weight: 800, color: "#fff" });
  }
}

/** The note under a plate: the fraction it shows, with what each number counts. */
function plateNote(ctx, s, p) {
  const v = vis(s);
  const f = plateOf(s, p);
  const { small } = L;
  const second = v.second[p];
  const brief = small || L.tall; // narrow notes: shorter words
  const inner = p === "A" ? 1 : -1;
  if (second < 0.98) {
    const w = L.noteW, x = L.cx[p] - w / 2;
    const y = L.y1 + L.P + (small ? 7 : 16), h = Math.min((L.tall ? L.y2 + L.P : L.bottom) - y - (small ? 6 : 10), small ? 112 : 190);
    const tight = h < 80; // a very short stage: fewer words, same size
    ctx.save();
    ctx.globalAlpha = 1 - second;
    ctx.fillStyle = "rgba(90,50,20,.18)"; rr(ctx, x + 1, y + 3, w, h, small ? 8 : 12); ctx.fill();
    ctx.fillStyle = "#fffdf7"; rr(ctx, x, y, w, h, small ? 8 : 12); ctx.fill();
    ctx.fillStyle = COLOR[p]; rr(ctx, x, y, w, small ? 3 : 5, [small ? 8 : 12, small ? 8 : 12, 0, 0]); ctx.fill();
    const pad = small ? 5 : 14;
    if (f.n === 0) {
      rich(ctx, advice(s, p), x + w / 2, y + h / 2 + 2, { size: small ? 11 : 16, maxW: w - 2 * pad, maxH: h - 10 });
    } else {
      const st = status(s, p);
      const footH = !st.text ? 0 : tight ? 22 : small ? 27 : 44;
      const midY = y + (h - footH) / 2 + (small ? 2 : 3);
      const big = tight ? 16 : small ? 21 : L.tall ? 32 : 38, col = tight ? 23 : small ? 28 : L.tall ? 48 : 58;
      rich(ctx, mark(f), x + pad + col / 2 - (small ? 3 : 4), midY, { size: big, color: COLOR[p], weight: 800 });
      const tx = x + pad + col + (small ? 0 : 6), tw = x + w - pad - tx;
      const size = tight ? 9.5 : small ? 10.5 : L.tall ? 13.5 : 15;
      rich(ctx, brief ? `Tử số: ${f.n} miếng` : `Tử số: có ${f.n} miếng`, tx, midY - big * 0.62, { size, maxW: tw, maxH: big * 1.24, align: "left" });
      rich(ctx, f.d === 1 ? "Mẫu số: bánh để nguyên" : tight ? `Mẫu số: ${f.d} phần` : brief ? `Mẫu số: cắt ${f.d} phần bằng nhau` : `Mẫu số: cả bánh cắt thành ${f.d} phần bằng nhau`, tx, midY + big * 0.66, { size, maxW: tw, maxH: big * 1.4, align: "left" });
      if (st.text) {
        ctx.fillStyle = st.good ? "#d8f5dd" : "#fff0d9"; rr(ctx, x + 4, y + h - footH, w - 8, footH - 4, small ? 6 : 9); ctx.fill();
        rich(ctx, st.text, x + w / 2, y + h - footH / 2 - 2, { size: small ? 11 : 16, maxW: w - 12, maxH: footH - 5, weight: 700, color: st.good ? "#1e7a34" : "#8a4f10" });
      }
    }
    ctx.restore();
  }
  if (second > 0.02) {
    // two cakes: the note would be covered, so a tag sits between the plates
    const w = small ? 28 : L.tall ? 48 : 64, h = small ? 34 : L.tall ? 58 : 96;
    const x = (L.tall ? L.w / 2 : L.cx[p] + inner * (L.P + (small ? 0 : 24))) - w / 2;
    const y = L.y1 + L.P - (L.tall ? (p === "A" ? h + 2 : -2) : h / 2 + (small ? 1 : 0));
    const st = status(s, p);
    ctx.save();
    ctx.globalAlpha = second;
    ctx.fillStyle = st.good ? "#e6f9ea" : "#fffdf7"; rr(ctx, x, y, w, h, small ? 6 : 12); ctx.fill();
    ctx.strokeStyle = st.good ? "#2f9e44" : COLOR[p]; ctx.lineWidth = small ? 1.4 : 2.2; ctx.stroke();
    rich(ctx, mark(f), x + w / 2, brief ? y + h / 2 : y + 32, { size: small ? 13 : 23, color: COLOR[p], weight: 800 });
    if (!brief) rich(ctx, `= ${markMixed(split(f))}`, x + w / 2, y + 72, { size: 15, color: "#6b3a14", weight: 700 });
    ctx.restore();
  }
}

/** Dashed outline of the other customer's amount, once the plates may be compared. */
function drawOutline(ctx, s, p) {
  const f = plateOf(s, other(p));
  if (f.n === 0 || f.n > f.d || plateOf(s, p).n > plateOf(s, p).d) return;
  const c = spot(L, p);
  const end = TOP + (f.n / f.d) * TAU;
  ctx.strokeStyle = COLOR[other(p)]; ctx.lineWidth = L.small ? 2 : 3.2; ctx.lineCap = "round";
  ctx.setLineDash(L.small ? [1, 4] : [2, 7]);
  ctx.beginPath();
  ctx.moveTo(c.x, c.y);
  if (f.n < f.d) ctx.lineTo(c.x, c.y - L.R * 1.05);
  ctx.arc(c.x, c.y, L.R * 1.05, TOP, end);
  if (f.n < f.d) ctx.lineTo(c.x, c.y);
  ctx.stroke();
  ctx.setLineDash([]);
}

function numberLine(ctx, s) {
  const v = vis(s);
  const { small } = L;
  const { x0, x1, y } = L.line;
  const X = n => x0 + ((x1 - x0) * n) / 2;
  const bar = small ? 8 : 14;
  const { a, b } = read(s);
  const f = { A: a, B: b };
  ctx.fillStyle = "#fffdf8"; rr(ctx, x0 - 6, y - bar - 2, x1 - x0 + 12, 2 * bar + 4, 5); ctx.fill();
  for (const [p, side] of [["A", -1], ["B", 1]]) {
    const top = side < 0 ? y - bar - 1 : y + 1;
    ctx.fillStyle = p === "A" ? "#f48fb1" : "#74b3ee";
    const end = X(v.flag[p]);
    ctx.fillRect(x0, top, end - x0, bar);
    // one mark per piece: the line is cut the same way as the cakes on this plate
    ctx.lineWidth = small ? 1 : 1.4;
    for (let i = 1; i < 2 * f[p].d; i++) {
      const x = X(i / f[p].d);
      if (i % f[p].d === 0) continue;
      ctx.strokeStyle = f[p].n === 0 ? "transparent" : x < end + 0.5 ? "#fff" : p === "A" ? "#eab3c6" : "#a9cbea";
      ctx.beginPath(); ctx.moveTo(x, top + 0.5); ctx.lineTo(x, top + bar - 0.5); ctx.stroke();
    }
  }
  ctx.strokeStyle = "#5b3a22"; ctx.fillStyle = "#5b3a22"; ctx.lineWidth = small ? 2 : 2.6;
  const tip = x1 + (small ? 17 : 36);
  ctx.beginPath(); ctx.moveTo(x0, y); ctx.lineTo(tip - 6, y); ctx.stroke();
  ctx.beginPath(); ctx.moveTo(tip, y); ctx.lineTo(tip - 9, y - 5); ctx.lineTo(tip - 9, y + 5); ctx.closePath(); ctx.fill();
  const same = compare(a, b) === 0 && a.n > 0;
  if (same) {
    const x = X(a.n / a.d);
    ctx.strokeStyle = "rgba(255,196,0,.55)"; ctx.lineWidth = small ? 9 : 14; ctx.lineCap = "round";
    ctx.beginPath(); ctx.moveTo(x, y - bar - 4); ctx.lineTo(x, y + bar + 4); ctx.stroke();
  }
  for (const p of PLATES) {
    const side = p === "A" ? -1 : 1;
    const x = X(v.flag[p]);
    const m = split(f[p]);
    const text = f[p].n === 0 ? "0" : f[p].n >= f[p].d ? markMixed(m) : mark(f[p]);
    const size = small ? 11.5 : 17;
    const tw = typeset(ctx, text, size, 1e4, 800).w;
    const face0 = small ? 15 : 24;
    const w = tw + face0 + (small ? 10 : 18), h = small ? 26 : 40;
    const near = y + side * (bar + 1), tag = near + side * (small ? 3 : 6);
    const bx = clamp(x - w / 2, 2, L.w - w - 2), by = side < 0 ? tag - h : tag;
    ctx.fillStyle = COLOR[p];
    ctx.beginPath(); ctx.moveTo(x, near - side * 2); ctx.lineTo(x - (small ? 4 : 6), tag + side); ctx.lineTo(x + (small ? 4 : 6), tag + side); ctx.closePath(); ctx.fill();
    ctx.strokeStyle = COLOR[p]; ctx.lineWidth = small ? 2 : 2.6; ctx.beginPath(); ctx.moveTo(x, y); ctx.lineTo(x, near); ctx.stroke();
    ctx.fillStyle = "#fffdf8"; rr(ctx, bx, by, w, h, small ? 7 : 10); ctx.fill();
    ctx.lineWidth = small ? 1.6 : 2.4; ctx.stroke();
    face(ctx, p, bx + face0 / 2 + (small ? 3 : 6), by + h / 2 + (small ? 2.5 : 4), face0 * 0.4, { mini: true });
    rich(ctx, text, bx + face0 + (small ? 5 : 9) + tw / 2, by + h / 2, { size, color: COLOR[p], weight: 800 });
  }
  for (const i of [0, 1, 2]) {
    const r = small ? 7.5 : 12;
    ctx.fillStyle = "#5b3a22"; ctx.beginPath(); ctx.arc(X(i), y, r, 0, TAU); ctx.fill();
    rich(ctx, String(i), X(i), y + 0.5, { size: small ? 11 : 16, color: "#fff", weight: 800 });
  }
  if (L.w >= 640) {
    const busy = Math.max(X(v.flag.B), 0);
    const at = busy < L.w * 0.42 ? L.w - 20 : 20;
    ctx.textAlign = at === 20 ? "left" : "right"; ctx.textBaseline = "alphabetic"; setFont(ctx, 13, 500); ctx.fillStyle = "#8a6242";
    const dotted = (s.solved || s.mission === "free") && !needsSecond(s, "A") && !needsSecond(s, "B") && a.n > 0 && b.n > 0;
    ctx.fillText(dotted ? "Nét chấm trên đĩa là phần bánh của bạn bên kia." : "Tia số: từ 0 đến 1 là một cái bánh. Mọi cái bánh đều to bằng nhau.", at, L.h - 12);
  }
}

// ---------- drawing: the chalkboard ----------

function chalkButtons(s) {
  const v = vis(s);
  const { x, y, w, h } = L.chalk;
  const { small } = L;
  if (v.say) return [];
  if (canGuess(s) && s.guess === "none") {
    const gap = small ? 4 : 10, room = Math.min(460, w - (small ? 14 : 36)) - 2 * gap, bh = small ? 30 : 46;
    let bx = x + (w - room - 2 * gap) / 2;
    return [["A", "Thỏ", 0.31], ["equal", "Bằng nhau", 0.38], ["B", "Gấu", 0.31]].map(([id, text, k]) => {
      const b = { id, text, x: bx, y: y + h - bh - (small ? 9 : 20), w: room * k, h: bh };
      bx += b.w + gap;
      return b;
    });
  }
  if (s.solved) {
    const bw = small ? 62 : 128, bh = small ? 28 : 42;
    return [{ id: "next", text: small ? "Tiếp ▸" : "Làm tiếp ▸", x: x + w - bw - (small ? 8 : 20), y: y + (small ? 6 : 17), w: bw, h: bh }];
  }
  return [];
}

function chalkText(s) {
  const { a, b } = read(s);
  if (s.mission === "orders") {
    if (s.guess === "none") return "Em đoán xem: khi đủ đơn,\nai được nhiều bánh hơn?";
    const said = s.guess === "equal" ? "hai bạn bằng nhau" : `${NAMES[s.guess]} được nhiều hơn`;
    return `Em đoán ${said}. Giao đủ bánh để xem đúng không nhé!`;
  }
  if (s.mission === "equal") return "Gấu muốn nhiều bánh bằng Thỏ, nhưng miếng phải khác cỡ. Em chia thế nào?";
  if (s.mission === "simplest") return "Hai bạn thích miếng to. Kéo túi kem vào đĩa để gộp miếng, sao cho còn ít miếng nhất!";
  if (s.mission === "mixed") return `Một cái bánh không đủ rồi!\nThỏ xin ${orderText(s, "A")}, Gấu xin ${orderText(s, "B")} cái bánh.`;
  return a.n && b.n ? "" : "Cắt bánh, chia lên hai đĩa rồi so sánh xem đĩa nào nhiều hơn.";
}

/** What the finished mission showed: { head, body }. */
function lesson(s) {
  let { a, b } = read(s);
  // if the learner has gone on changing the plates, orders keep showing the pair that was ordered
  if (s.mission === "orders" && !met(s)) [a, b] = PLATES.map(p => orderOf(s, p));
  if (s.mission === "equal" && !met(s)) [a, b] = [{ n: 1, d: 2 }, { n: 2, d: 4 }];
  const versus = `${mark(a)} ${SIGN[compare(a, b)]} ${mark(b)}`;
  if (s.mission === "simplest") {
    const { A, B } = { A: orderOf(s, "A"), B: orderOf(s, "B") };
    return { head: `${mark(A)} = ${mark(B)} = ${mark(simplify(A))}`, body: `Gộp miếng như thế là rút gọn phân số. ${mark(simplify(A))} là phân số tối giản.` };
  }
  if (s.mission === "mixed") {
    const [A, B] = [orderOf(s, "A"), orderOf(s, "B")];
    return { head: `${mark(A)} = ${markMixed(toMixed(A))} , ${mark(B)} = ${markMixed(toMixed(B))}`, body: "Hơn một cái bánh thì viết thành cái bánh nguyên và phần lẻ. Cách viết đó là hỗn số." };
  }
  return { head: versus, body: why(a, b) };
}

function chalkboard(ctx, s) {
  const v = vis(s);
  const { x, y, w, h } = L.chalk;
  const { small } = L;
  const frame = small ? 3 : 9;
  if (!small) {
    ctx.strokeStyle = "#8a5a33"; ctx.lineWidth = 3;
    for (const k of [0.18, 0.82]) { ctx.beginPath(); ctx.moveTo(x + w * k, 0); ctx.lineTo(x + w * k, y); ctx.stroke(); }
  }
  ctx.fillStyle = "rgba(90,50,20,.25)"; rr(ctx, x + 2, y + (small ? 3 : 6), w, h, small ? 8 : 14); ctx.fill();
  ctx.fillStyle = "#a8683a"; rr(ctx, x, y, w, h, small ? 8 : 14); ctx.fill();
  const slate = ctx.createLinearGradient(0, y, 0, y + h);
  slate.addColorStop(0, "#31574b"); slate.addColorStop(1, "#274a3f");
  ctx.fillStyle = slate; rr(ctx, x + frame, y + frame, w - 2 * frame, h - 2 * frame, small ? 5 : 8); ctx.fill();

  const mid = x + w / 2, pad = frame + (small ? 5 : 14), iw = w - 2 * pad;
  const white = "#f8fbf4", yellow = "#ffe27a";
  const base = small ? 12.5 : 19;
  const buttons = chalkButtons(s);
  const free = s.mission === "free" && plateOf(s, "A").n && plateOf(s, "B").n;
  if (v.say) {
    rich(ctx, v.say.text, mid, y + h / 2, { size: base, maxW: iw, maxH: h - 2 * frame - 4, color: v.say.tone === "warn" ? yellow : white, fracColor: yellow, weight: 600 });
  } else if (s.solved || free) {
    const { head, body } = s.solved ? lesson(s) : { head: `${mark(plateOf(s, "A"))} ${SIGN[compare(plateOf(s, "A"), plateOf(s, "B"))]} ${mark(plateOf(s, "B"))}`, body: why(plateOf(s, "A"), plateOf(s, "B")) };
    const headH = small ? 33 : 58;
    const top = y + frame + (small ? 0 : 5);
    const right = buttons.length ? buttons[0].x - 6 : x + w - pad;
    const judged = verdict(s);
    const praise = { right: "Em đoán\nđúng!", wrong: "Chưa đúng,\nbất ngờ nhỉ!" }[judged] ?? "";
    const left = x + pad;
    let headSize = small ? 13.5 : 25, headW;
    while ((headW = typeset(ctx, head, headSize, 1e4, 800).w) > right - left && headSize > 8) headSize -= 0.5;
    const hx = praise || !buttons.length || !small ? left : left + Math.max(0, (right - left - headW) / 2);
    rich(ctx, head, buttons.length ? hx : mid - headW / 2, top + headH / 2, { size: headSize, color: yellow, weight: 800, align: "left" });
    if (praise) rich(ctx, praise, (left + headW + right) / 2, top + headH / 2, { size: small ? 11 : 17, maxW: Math.max(36, right - left - headW - 8), maxH: headH, color: judged === "right" ? "#9bf0a8" : "#ffc9a3", weight: 700 });
    rich(ctx, body, mid, (top + headH + y + h - frame - (small ? 3 : 8)) / 2, { size: small ? 11 : 16.5, maxW: iw, maxH: y + h - frame - top - headH - (small ? 4 : 12), color: white, fracColor: yellow });
  } else {
    const text = chalkText(s);
    const room = buttons.length ? buttons[0].y - y - frame : h - 2 * frame;
    rich(ctx, text, mid, y + frame + room / 2, { size: buttons.length && small ? 12 : base, maxW: iw, maxH: room - 2, color: white, fracColor: yellow, weight: 600 });
  }
  for (const b of buttons) {
    const next = b.id === "next";
    const hot = s._hover?.where === "chalk" && s._hover.index === b.id;
    ctx.fillStyle = next ? (hot ? "#ffe066" : "#ffd43b") : hot ? "rgba(255,255,255,.3)" : "rgba(255,255,255,.14)";
    rr(ctx, b.x, b.y, b.w, b.h, b.h / 2); ctx.fill();
    ctx.strokeStyle = next ? "#fff3bf" : "rgba(255,255,255,.75)"; ctx.lineWidth = small ? 1.3 : 2; ctx.stroke();
    const icon = !next && b.id !== "equal";
    const fr = small ? 8 : 13;
    if (icon) face(ctx, b.id, b.x + (small ? 14 : 28), b.y + b.h / 2 + (small ? 2.5 : 4), fr, { mini: true });
    rich(ctx, b.text, b.x + b.w / 2 + (icon ? (small ? 9 : 14) : 0), b.y + b.h / 2, { size: small ? 11.5 : 17, maxW: b.w - (icon ? 24 : 6), maxH: b.h, color: next ? "#5b3a00" : white, weight: 700 });
  }
  // a star for each finished mission
  const sr = small ? 6 : 12, sy = y + h - (small ? 1 : 2), gap = small ? 16 : 34;
  for (let i = 0; i < GOALS.length; i++) {
    const cx = mid + (i - (GOALS.length - 1) / 2) * gap, on = (s.done >> i) & 1;
    ctx.beginPath();
    for (let k = 0; k < 10; k++) { const a = TOP + (k * Math.PI) / 5, r = k % 2 ? sr * 0.5 : sr; ctx.lineTo(cx + Math.cos(a) * r, sy + Math.sin(a) * r); }
    ctx.closePath();
    ctx.fillStyle = on ? "#ffd43b" : "#e9d3b5"; ctx.fill();
    ctx.strokeStyle = on ? "#b7791f" : "#a8855a"; ctx.lineWidth = small ? 1 : 1.6; ctx.lineJoin = "round"; ctx.stroke();
  }
}

// ---------- drawing: things in motion ----------

function heldPose(d) {
  // the slice hangs a little above the finger, so the finger does not hide it
  const a = TOP + Math.PI / d.parts + d.a;
  const h = heart(d.parts) * L.R;
  return { x: d.x - Math.cos(a) * h, y: d.y - Math.sin(a) * h - (L.small ? 20 : 12), a: d.a };
}

function drawHint(ctx, s) {
  const v = vis(s);
  if (v.touched || s._drag || s.solved || s.mission !== "orders" || s.round !== 0) return;
  const from = spot(L, "board"), to = spot(L, "B");
  const slot = onBoard(s)[0];
  const d = s.cut;
  const am = midAngle(slot, d), h = heart(d) * L.R;
  const x0 = from.x + Math.cos(am) * h, y0 = from.y + Math.sin(am) * h;
  const x1 = to.x + L.R * 0.42, y1 = to.y - L.R * 0.05;
  const mx = (x0 + x1) / 2, my = Math.min(y0, y1) - L.P * 0.55;
  const at = t => ({ x: (1 - t) ** 2 * x0 + 2 * t * (1 - t) * mx + t * t * x1, y: (1 - t) ** 2 * y0 + 2 * t * (1 - t) * my + t * t * y1 });
  ctx.strokeStyle = "#7a3e12"; ctx.lineWidth = L.small ? 2.2 : 3.6; ctx.lineCap = "round";
  ctx.setLineDash(L.small ? [4, 5] : [8, 9]);
  ctx.beginPath(); ctx.moveTo(x0, y0); ctx.quadraticCurveTo(mx, my, x1, y1); ctx.stroke();
  ctx.setLineDash([]);
  const end = at(0.94), ang = Math.atan2(y1 - end.y, x1 - end.x), k = L.small ? 8 : 14;
  ctx.fillStyle = "#7a3e12";
  ctx.beginPath(); ctx.moveTo(x1 + Math.cos(ang) * 4, y1 + Math.sin(ang) * 4); ctx.lineTo(x1 - k * Math.cos(ang - 0.5), y1 - k * Math.sin(ang - 0.5)); ctx.lineTo(x1 - k * Math.cos(ang + 0.5), y1 - k * Math.sin(ang + 0.5)); ctx.closePath(); ctx.fill();
  const beat = ((s._clock ?? 0) + 0.55) % 2.9;
  const u = clamp((beat - 0.5) / 1.4, 0, 1), t = u * u * (3 - 2 * u);
  const p = at(t);
  ctx.save();
  ctx.globalAlpha = 0.9 * clamp((2.5 - beat) / 0.4, 0, 1);
  drawSlice(ctx, s.cake, p.x - Math.cos(am) * h, p.y - Math.sin(am) * h, (slot * TAU) / d, d, 0, L.small ? 3 : 6);
  ctx.fillStyle = "rgba(255,255,255,.55)"; ctx.strokeStyle = "#fff"; ctx.lineWidth = L.small ? 2 : 3; // where the finger goes
  ctx.beginPath(); ctx.arc(p.x, p.y, L.small ? 6 : 11, 0, TAU); ctx.fill(); ctx.stroke();
  ctx.restore();
}

function drawFx(ctx, s) {
  const v = vis(s);
  for (const fx of v.fx) {
    const k = fx.t / 0.55;
    const cakes = fx.where !== "board" && plateOf(s, fx.where).n > plateOf(s, fx.where).d ? [0, 1] : [0];
    for (const cake of cakes) {
      const c = spot(L, fx.where, cake);
      if (fx.kind === "knife") {
        const chop = Math.abs(Math.sin(k * Math.PI * 2)) * L.R * 0.35;
        ctx.globalAlpha = Math.min(1, (1 - k) * 3);
        toolIcon(ctx, "knife", c.x + L.R * 0.25, c.y - chop, L.R / 34);
      } else {
        ctx.globalAlpha = 1 - k;
        ctx.fillStyle = "#fff";
        for (let i = 0; i < 9; i++) { const a = (i * TAU) / 9 + k; const r = L.R * (0.3 + 0.75 * k); ctx.beginPath(); ctx.arc(c.x + Math.cos(a) * r, c.y + Math.sin(a) * r, L.R * 0.1 * (1 - k * 0.5), 0, TAU); ctx.fill(); }
        toolIcon(ctx, "cream", c.x, c.y - L.R * 0.5, L.R / 40);
      }
      ctx.globalAlpha = 1;
    }
  }
  for (const b of v.bits) {
    ctx.save();
    ctx.globalAlpha = clamp((b.life - b.t) * 2, 0, 1);
    ctx.translate(b.x, b.y); ctx.rotate(b.rot + b.t * 6);
    ctx.fillStyle = b.color; ctx.fillRect(-b.size / 2, -b.size / 4, b.size, b.size / 2);
    ctx.restore();
  }
}

// ---------- pointer ----------

const inside = (p, b, m = 0) => p.x >= b.x - m && p.x <= b.x + b.w + m && p.y >= b.y - m && p.y <= b.y + b.h + m;

/** What lies under the pointer: { where, index }. */
function pick(s, p) {
  const button = chalkButtons(s).find(b => inside(p, b, 6));
  if (button) return { where: "chalk", index: button.id };
  const R = L.P;
  const c = spot(L, "board");
  if (Math.hypot(p.x - c.x, p.y - c.y) < R) return { where: "board", index: nearestSlice(onBoard(s), s.cut, p.x - c.x, p.y - c.y, L.R) };
  for (const side of [-1, 1]) if (Math.hypot(p.x - L.step.x - side * L.step.dx, p.y - L.step.y) < L.step.r + 5) return { where: "step", index: side };
  const tool = L.tools.find(t => inside(p, t, 1));
  if (tool) return { where: "tool", index: tool.kind };
  for (const plate of PLATES) {
    const f = plateOf(s, plate);
    for (const cake of f.n > f.d ? [0, 1] : [0]) {
      const o = spot(L, plate, cake);
      if (Math.hypot(p.x - o.x, p.y - o.y) >= R) continue;
      const slots = Array.from({ length: Math.min(f.d, f.n - cake * f.d) }, (_, i) => i);
      const i = nearestSlice(slots, f.d, p.x - o.x, p.y - o.y, L.R);
      return { where: plate, index: i == null ? -1 : cake * f.d + i };
    }
    if (Math.abs(p.x - L.charX[plate]) < L.headR * 1.4 && p.y < L.wall) return { where: "customer", index: plate };
  }
  return null;
}
const cursor = style => { const c = document.querySelector(".stage canvas"); if (c) c.style.cursor = style; };

api = mount({
  slug: "phan-so",
  version: "1.0.0",
  title: "Phân số ở tiệm bánh",
  hint: "Cắt bánh bằng nút + và −, rồi kéo từng miếng vào đĩa của Thỏ và Gấu cho đúng đơn. Kéo dao vào đĩa để cắt nhỏ miếng, kéo túi kem để gộp miếng. Mọi cái bánh đều to bằng nhau.",
  initialState,
  sanitize,
  transport: false,
  step(s, dt) {
    const v = vis(s);
    s._clock = (s._clock ?? 0) + dt;
    for (const list of Object.values(v.off)) for (let i = 0; i < list.length; i++) if (list[i] && (list[i].t += dt) >= FLY) list[i] = null;
    for (const p of PLATES) {
      const f = plateOf(s, p);
      v.flag[p] += (f.n / f.d - v.flag[p]) * Math.min(1, dt * 9);
      v.second[p] = clamp(v.second[p] + (needsSecond(s, p) ? dt : -dt) * 4.5, 0, 1);
      v.hop[p] = Math.min(1, v.hop[p] + dt / 1.1);
      v.shake[p] = Math.min(1, v.shake[p] + dt / 0.5);
    }
    for (const k of Object.keys(v.pop)) v.pop[k] = Math.min(1, v.pop[k] + dt / 0.5);
    v.fresh = Math.min(1, v.fresh + dt / 0.45);
    for (const fx of v.fx) fx.t += dt;
    v.fx = v.fx.filter(fx => fx.t < 0.55);
    for (const b of v.bits) { b.t += dt; b.vy += 420 * dt; b.vx *= 1 - dt; b.x += b.vx * dt; b.y += b.vy * dt; }
    v.bits = v.bits.filter(b => b.t < b.life);
    if (v.say && (v.say.t -= dt) <= 0) v.say = null;
    const back = v.tool;
    if (back.t != null && (back.t += dt) > 0.25) v.tool = {};
  },
  controls: [
    {
      type: "select", key: "mission", label: "Việc của em",
      options: Object.entries(MISSIONS).map(([value, label]) => ({ value, label })),
      onChange: s => { setUp(s, s.mission, s.round); newScene(s); },
    },
    {
      type: "select", key: "guess", label: "Em đoán: ai được nhiều bánh hơn?",
      visible: s => s.mission === "orders", disabled: s => !canGuess(s),
      options: [
        { value: "none", label: "(chưa đoán)" },
        { value: "A", label: "Thỏ nhiều hơn" },
        { value: "equal", label: "Hai bạn bằng nhau" },
        { value: "B", label: "Gấu nhiều hơn" },
      ],
    },
    {
      type: "button", label: "Làm việc tiếp theo", primary: true, visible: s => s.solved,
      action: s => { goOn(s); newScene(s); },
      event: "next-customers",
    },
    { type: "heading", label: "Thớt bánh" },
    { type: "stepper", key: "cut", label: "Cắt cả bánh thành mấy phần?", min: 1, max: MAX, onChange: s => { setCut(s, s.cut); freshCake(s); } },
    { type: "heading", label: "Đĩa của khách" },
    { type: "select", key: "sel", label: "Đang phục vụ", options: [{ value: 1, label: "Thỏ" }, { value: 2, label: "Gấu" }] },
    { type: "button", label: "Đặt 1 miếng vào đĩa", action: s => serve(s, selected(s)) },
    { type: "button", label: "Lấy bớt 1 miếng", disabled: s => plateOf(s, selected(s)).n === 0, action: s => takeOff(s, selected(s)) },
    {
      type: "select", key: "factor", label: "Dao và túi kem: mỗi lần",
      options: [{ value: 2, label: "cắt làm 2, gộp 2 miếng" }, { value: 3, label: "cắt làm 3, gộp 3 miếng" }],
    },
    { type: "button", label: "Dao: cắt nhỏ mỗi miếng trên đĩa", action: s => useTool(s, "knife", selected(s)) },
    { type: "button", label: "Túi kem: gộp các miếng trên đĩa", action: s => useTool(s, "cream", selected(s)) },
    {
      type: "button", label: "Dọn sạch đĩa", disabled: s => plateOf(s, selected(s)).n === 0,
      action(s) {
        const plate = selected(s), { n } = plateOf(s, plate);
        perform(s, st => clearPlate(st, plate), () => moved(s, plate, -n));
      },
    },
    { type: "heading", label: "Trang trí" },
    { type: "select", key: "cake", label: "Loại bánh", options: Object.entries(CAKES).map(([value, label]) => ({ value, label })) },
    {
      type: "button", label: "Đổi khách khác", visible: s => s.mission === "orders",
      action: s => { setUp(s, "orders", (s.round + 1) % ORDERS.length); newScene(s); },
      event: "next-customers",
    },
  ],
  readouts: [
    ...PLATES.map(p => ({ label: `Đĩa của ${NAMES[p]}`, value: s => { const f = plateOf(s, p); return f.n ? `${f.n}/${f.d} cái bánh` : "đang trống"; } })),
    {
      label: "So sánh",
      value(s) {
        const { a, b } = read(s);
        if (!a.n || !b.n || (!s.solved && s.mission !== "free")) return "giao bánh xong sẽ rõ";
        return `${a.n}/${a.d} ${SIGN[compare(a, b)]} ${b.n}/${b.d}`;
      },
    },
    {
      label: "Các phân số bằng nhau",
      value(s) {
        const f = plateOf(s, selected(s));
        return f.n ? equivalents(f, 3).map(e => `${e.n}/${e.d}`).join(" = ") + " = …" : "–";
      },
    },
  ],
  pointer: {
    down(p, s, api) {
      s._hover = null;
      const hit = pick(s, p);
      if (!hit) return false;
      if (hit.where === "chalk") {
        if (hit.index === "next") {
          goOn(s);
          newScene(s);
          api.emit("next-customers", {}, "action");
        } else guess(s, hit.index);
        api.sync();
        return false;
      }
      if (hit.where === "step") {
        changeCut(s, hit.index);
        api.sync();
        return false;
      }
      if (hit.where === "customer" || hit.index === -1) {
        const plate = hit.where === "customer" ? hit.index : hit.where;
        s.sel = plateNo[plate];
        vis(s).hop[plate] = 0.45;
        api.sync();
        return false;
      }
      s._drag = { x: p.x, y: p.y, sx: p.x, sy: p.y, moved: false, zone: null };
      if (hit.where === "tool") s._drag.kind = hit.index;
      else {
        const parts = hit.where === "board" ? s.cut : plateOf(s, hit.where).d;
        Object.assign(s._drag, { kind: "piece", from: hit.where, index: hit.index, parts, a: ((hit.index % parts) * TAU) / parts });
      }
      cursor("grabbing");
      return true;
    },
    move(p, s) {
      const d = s._drag;
      if (!d) return;
      d.x = p.x; d.y = p.y;
      if (Math.hypot(p.x - d.sx, p.y - d.sy) > 8) d.moved = true;
      d.zone = zoneAt(L, p);
    },
    up(p, s) {
      const d = s._drag;
      s._drag = null;
      cursor("default");
      if (!d) return;
      const zone = zoneAt(L, p);
      if (d.kind !== "piece") {
        if (!d.moved) {
          s.factor = s.factor === 2 ? 3 : 2;
          vis(s).touched = true;
          api.emit("param", { key: "factor", value: s.factor }, "param");
        } else if (zone) useTool(s, d.kind, zone);
        else vis(s).tool = { kind: d.kind, x: p.x, y: p.y, t: 0 };
        return;
      }
      if (!d.moved) {
        if (d.from === "board") serve(s, selected(s), d.index);
        else s.sel = plateNo[d.from];
        return;
      }
      const pose = heldPose({ ...d, x: p.x, y: p.y });
      if (d.from === "board") {
        if (zone === "A" || zone === "B") serve(s, zone, d.index, pose);
        else glide(s, "board", d.index, s.cut, s.cut, pose); // dropped nowhere: back to the board
        return;
      }
      const { n } = plateOf(s, d.from);
      const back = () => glide(s, d.from, d.index, n, d.parts, pose);
      if (zone === "board") takeOff(s, d.from, d.index, pose);
      else if (zone && zone !== d.from) {
        const r = perform(s, st => movePiece(st, d.from, zone), () => moved(s, zone, 1));
        if (!r.ok) { vis(s).shake[zone] = 0; back(); return refused(s, zone, d.parts); }
        closeGap(s, d.from, d.index, n, d.parts);
        const now = plateOf(s, zone);
        glide(s, zone, now.n - 1, now.n, now.d, pose);
        s.sel = plateNo[zone];
      } else back();
    },
    hover(p, s) {
      s._hover = pick(s, p);
      cursor(!s._hover ? "default" : ["board", "tool", "A", "B"].includes(s._hover.where) && s._hover.index !== -1 ? "grab" : "pointer");
    },
  },
  draw(ctx, s, view) {
    L = layout(view);
    const v = vis(s);
    const d = s._drag;
    const held = d?.kind === "piece" ? d : null;

    ctx.drawImage(backdrop("wall", paintWall), 0, 0, L.w, L.h);
    for (const p of PLATES) customer(ctx, s, p);
    ctx.drawImage(backdrop("counter", paintCounter), 0, 0, L.w, L.h);
    for (const p of PLATES) orderCard(ctx, s, p);
    chalkboard(ctx, s);

    const reveal = s.solved || s.mission === "free";
    for (const p of PLATES) {
      const f = plateOf(s, p);
      const target = d?.moved && d.zone === p && d.from !== p;
      const on = target || (!d?.moved && selected(s) === p);
      const shake = v.shake[p] < 1 ? Math.sin(v.shake[p] * 30) * 7 * (1 - v.shake[p]) : 0;
      if (target) { const c = spot(L, p, f.n >= f.d && v.second[p] > 0 ? 1 : 0); ctx.fillStyle = "rgba(255,244,190,.75)"; ctx.beginPath(); ctx.arc(c.x, c.y + L.T * 0.45, L.P + (L.small ? 4 : 9), 0, TAU); ctx.fill(); }
      plateNote(ctx, s, p);
      if (v.second[p] > 0.02) drawPlate(ctx, p, 1, v.second[p], on, shake);
      drawPlate(ctx, p, 0, 1, on, shake);
      ctx.save();
      ctx.translate(shake, 0);
      for (const cake of v.second[p] > 0.02 ? [1, 0] : [0]) {
        const count = clamp(f.n - cake * f.d, 0, f.d);
        const slots = Array.from({ length: count }, (_, i) => i).filter(i => !(held?.moved && held.from === p && held.index === cake * f.d + i));
        ctx.globalAlpha = cake ? v.second[p] : 1;
        drawCake(ctx, s, p, cake, slots, f.n ? f.d : 1);
        ctx.globalAlpha = 1;
      }
      if (reveal && plateOf(s, "A").n && plateOf(s, "B").n && !d) drawOutline(ctx, s, p);
      ctx.restore();
    }

    // the cake on the board; a new one slides in when the last piece has gone
    ctx.save();
    if (v.fresh < 1) { const k = 1 - easeOut(v.fresh); ctx.translate(0, -L.P * 0.8 * k); ctx.globalAlpha = 1 - k; }
    drawCake(ctx, s, "board", 0, onBoard(s).filter(i => !(held?.moved && held.from === "board" && held.index === i)), s.cut);
    ctx.restore();
    if (d?.moved && d.zone === "board" && d.from !== "board" && d.kind !== "cream") { ctx.strokeStyle = "rgba(255,244,190,.9)"; ctx.lineWidth = 5; const c = spot(L, "board"); ctx.beginPath(); ctx.arc(c.x, c.y + L.T * 0.45, L.P, 0, TAU); ctx.stroke(); }
    boardControls(ctx, s);
    numberLine(ctx, s);
    drawHint(ctx, s);
    drawFx(ctx, s);

    if (held?.moved) {
      const pose = heldPose(held);
      drawSlice(ctx, s.cake, pose.x, pose.y, pose.a, held.parts, 0, L.small ? 5 : 9);
    } else if (d?.moved) toolIcon(ctx, d.kind, d.x, d.y - (L.small ? 16 : 10), L.small ? 1.25 : 1.9);
    else if (v.tool.kind) {
      const t = L.tools.find(b => b.kind === v.tool.kind), k = easeOut(clamp(v.tool.t / 0.25, 0, 1));
      toolIcon(ctx, v.tool.kind, v.tool.x + (t.x + t.w / 2 - v.tool.x) * k, v.tool.y + (t.y + t.h / 2 - v.tool.y) * k, L.small ? 1 : 1.5);
    }
  },
});
