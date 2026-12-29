import { mount, clamp } from "../../kit/v1/kit.js";
import {
  MODES, JOBS, ROUNDS, PLACES, PIECES, LANE, MAX, RACERS, ONE,
  initialState, sanitize, setFree, act, moves, talk, board, text, digits, deepText, deepDigits, flagText, laneValue, cardsValue, commaValue, commaText, shelters, placesFor, round, roundOf, guessText, guessRight, judged,
} from "./model.js";

// A garden seen from the height of a snail. The things on the ground are measured in metres and drawn
// to one scale inside each picture; what the magnifying glass shows is ten times larger and says so.

const TAU = Math.PI * 2;
const FONT = 'system-ui, -apple-system, "Segoe UI", Roboto, sans-serif';
const INK = "#22332a";
const SOFT = "#586b5d";
const PLACE_INK = { u: "#1f57a8", d: "#b8371f", c: "#17704f", m: "#6b3fa3" };
const MODE_NAMES = { cut: "1. Cưa mười phần", zoom: "2. Kính lúp", race: "3. Ốc đua", ten: "4. Đủ mười đổi một", zero: "5. Số 0 đứng đâu?", comma: "6. Dấu phẩy đi lạc", free: "Tự do" };
const TAB = { cut: "Cưa mười", zoom: "Kính lúp", race: "Ốc đua", ten: "Đủ mười", zero: "Số 0", comma: "Dấu phẩy", free: "Tự do" };
const SHELL_NAMES = { swirl: "Vỏ nâu xoắn", candy: "Vỏ kẹo hồng", melon: "Vỏ dưa hấu", bee: "Vỏ ong vàng" };
const TIME_NAMES = { morning: "Sớm mai", noon: "Nắng trưa", night: "Đêm đom đóm" };
const LOOK = {
  morning: { sky: ["#fdf6d3", "#d3ebb4", "#86bf8b"], glow: "#fff6c4", far: "#a9d39c", near: "#4e9a63", moss: ["#7fb85a", "#3f7d43"], bokeh: ["#fffbe0", "#e6f6bf", "#ffe7a8"], day: true },
  noon: { sky: ["#c9ecf7", "#c6ecd0", "#7cc58c"], glow: "#ffffff", far: "#93d1a6", near: "#3f9b66", moss: ["#8fca55", "#40894a"], bokeh: ["#ffffff", "#e4fbe4", "#d5f2ff"], day: true },
  night: { sky: ["#1b2b52", "#1f4a5e", "#1d5a53"], glow: "#8fd0d8", far: "#1f5558", near: "#143f41", moss: ["#2f6d55", "#1a4638"], bokeh: ["#f7e88a", "#c9f08e", "#8fe0d0"], day: false },
};

const lerp = (a, b, t) => a + (b - a) * t;
const ease = t => (t < 0.5 ? 2 * t * t : 1 - (2 - 2 * t) ** 2 / 2);
const backOut = t => 1 + 2.4 * (t - 1) ** 3 + 1.4 * (t - 1) ** 2;
const rnd = (a, b = 0) => { const v = Math.sin(a * 12.9898 + b * 78.233) * 43758.5453; return v - Math.floor(v); };
const inside = (r, p, pad = 0) => !!r && p.x >= r.x - pad && p.x <= r.x + r.w + pad && p.y >= r.y - pad && p.y <= r.y + r.h + pad;

// ---------- small drawing tools ----------

function box(ctx, x, y, w, h, r = 0) {
  ctx.beginPath();
  if (w > 0 && h > 0) ctx.roundRect(x, y, w, h, clamp(r, 0, Math.min(w, h) / 2));
}
function blob(ctx, x, y, rx, ry, color, turn = 0) {
  ctx.beginPath();
  ctx.ellipse(x, y, Math.max(0, rx), Math.max(0, ry), turn, 0, TAU);
  if (color) { ctx.fillStyle = color; ctx.fill(); }
}
function line(ctx, pts, color, width) {
  ctx.beginPath();
  pts.forEach(([x, y], i) => (i ? ctx.lineTo(x, y) : ctx.moveTo(x, y)));
  ctx.strokeStyle = color; ctx.lineWidth = width; ctx.lineCap = ctx.lineJoin = "round"; ctx.stroke();
}
const slope = (ctx, x0, y0, x1, y1, ...stops) => { const q = ctx.createLinearGradient(x0, y0, x1, y1); stops.forEach((c, i) => q.addColorStop(i / (stops.length - 1), c)); return q; };

const font = (ctx, size, weight = 700) => { ctx.font = `${weight} ${Math.max(1, size)}px ${FONT}`; };
const widthOf = (ctx, t, size, weight = 700) => { font(ctx, size, weight); return ctx.measureText(t).width; };

function write(ctx, t, x, y, size, color, { align = "center", weight = 700, max = 0, halo = "" } = {}) {
  font(ctx, size, weight);
  if (max) { const w = ctx.measureText(t).width; if (w > max) font(ctx, Math.max(7, (size * max) / w), weight); }
  ctx.textAlign = align;
  ctx.textBaseline = "middle";
  if (halo) { ctx.strokeStyle = halo; ctx.lineWidth = Math.max(2.5, size * 0.26); ctx.lineJoin = "round"; ctx.strokeText(t, x, y); }
  ctx.fillStyle = color;
  ctx.fillText(t, x, y);
}

/** Text on a small rounded plate, kept inside [lo, hi] when these are given. */
function plate(ctx, t, x, y, size, { fill = "#fffdf4", color = INK, edge = "", lo = -Infinity, hi = Infinity, weight = 700 } = {}) {
  const w = widthOf(ctx, t, size, weight) + size * 1.1;
  const h = size * 1.6;
  x = Math.max(lo + w / 2, Math.min(hi - w / 2, x));
  ctx.fillStyle = "rgba(20,40,25,.22)"; box(ctx, x - w / 2, y - h / 2 + 1.5, w, h, h / 2); ctx.fill();
  ctx.fillStyle = fill; box(ctx, x - w / 2, y - h / 2, w, h, h / 2); ctx.fill();
  if (edge) { ctx.strokeStyle = edge; ctx.lineWidth = Math.max(1.2, size * 0.12); ctx.stroke(); }
  write(ctx, t, x, y + size * 0.04, size, color, { weight });
  return { x: x - w / 2, y: y - h / 2, w, h };
}

function wrap(ctx, t, maxW) {
  const lines = [];
  let now = "";
  for (const word of t.split(" ")) {
    const next = now ? `${now} ${word}` : word;
    if (now && ctx.measureText(next).width > maxW) { lines.push(now); now = word; } else now = next;
  }
  if (now) lines.push(now);
  return lines;
}

/** A sentence and a helping line, as large as fits; the helping line goes first when there is no room. */
function speech(ctx, say, sub, r, max, min, color) {
  const keep = t => t.replace(/(\d) (?=[\p{L}(]{1,6})/gu, "$1\u00a0"); // a number stays with its word
  say = keep(say); sub = keep(sub);
  for (let size = max; ; size -= 0.5) {
    font(ctx, size, 800);
    const a = wrap(ctx, say, r.w);
    const little = Math.max(min - 0.5, size * 0.82);
    font(ctx, little, 600);
    const b = sub ? wrap(ctx, sub, r.w) : [];
    const h = a.length * size * 1.2 + (b.length ? b.length * little * 1.22 + size * 0.2 : 0);
    if (h > r.h && size > min) continue;
    if (h > r.h && sub) return speech(ctx, say, "", r, max, min, color);
    let y = r.y + (r.h - h) / 2;
    for (const t of a) { write(ctx, t, r.x, y + size * 0.6, size, color, { align: "left", weight: 800 }); y += size * 1.2; }
    y += size * 0.2;
    for (const t of b) { write(ctx, t, r.x, y + little * 0.61, little, SOFT, { align: "left", weight: 600 }); y += little * 1.22; }
    return;
  }
}

/** Heavy still pictures are painted once and kept. */
const kept = new Map();
function sprite(key, w, h, paint) {
  const k = Math.min(3, window.devicePixelRatio || 1);
  const id = `${key}|${Math.round(w)}x${Math.round(h)}@${k}`;
  let pic = kept.get(id);
  if (!pic) {
    if (kept.size > 60) kept.clear();
    pic = document.createElement("canvas");
    pic.width = Math.max(1, Math.round(w * k)); pic.height = Math.max(1, Math.round(h * k));
    const c = pic.getContext("2d");
    c.scale(k, k);
    paint(c, w, h);
    kept.set(id, pic);
  }
  return pic;
}

// ---------- layout ----------

function geo({ w, h }) {
  const small = w < 640 || h < 520;
  const tabH = small ? 36 : 58;
  const headH = small ? clamp(h * 0.245, 86, 112) : 112;
  const foot = small ? 13 : 22;
  const barH = small ? 45 : 74;
  const S = { x: 0, y: tabH + headH, w, h: Math.max(60, h - tabH - headH - barH - foot) };
  const strip = small ? 30 : 0;
  const bubble = small ? { x: 47, y: tabH + 4, w: w - 52, h: headH - strip - 9 } : { x: 122, y: tabH + 10, w: w - 122 - 306, h: headH - 20 };
  const tag = small ? { x: 6, y: tabH + headH - strip - 1, w: w - 12, h: strip } : { x: w - 290, y: tabH + 8, w: 276, h: headH - 14 };
  const m = small ? 18 : 54;
  const tw = w / MODES.length;
  return {
    w, h, small, tabH, headH, foot, S, bubble, tag, bar: { x: 6, y: S.y + S.h, w: w - 12, h: barH }, tab: i => ({ x: i * tw, y: 0, w: tw, h: tabH }),
    line: { x: m, w: w - 2 * m }, // one step of the picture, 0 to 1, lies here
    k: small ? 0.5 : 1,
  };
}

function buttons(s, g) {
  const { bar, small } = g;
  const list = moves(s).filter(m => !m.quiet);
  if (!list.length) return [];
  const gap = small ? 6 : 16;
  const w = Math.min(small ? 176 : list.length === 1 ? 320 : 250, (bar.w - gap * (list.length - 1)) / list.length);
  const x = bar.x + (bar.w - w * list.length - gap * (list.length - 1)) / 2;
  const h = small ? 38 : 58;
  return list.map((m, i) => ({ ...m, x: x + i * (w + gap), y: bar.y + (bar.h - h) / 2, w, h }));
}

/** Heights of n lines under each other. */
const rowsY = (g, n) => (n === 1 ? [g.small ? 0.6 : 0.47] : n === 2 ? [g.small ? 0.23 : 0.25, g.small ? 0.8 : 0.76] : [g.small ? 0.13 : 0.14, g.small ? 0.47 : 0.47, g.small ? 0.85 : 0.84]).map(f => g.S.y + g.S.h * f);

const cutLay = (s, g) => {
  const h = s.round === 1 ? (g.small ? 24 : 62) : g.small ? 19 : 42;
  return { rows: rowsY(g, s.round).map(y => ({ x: g.line.x, w: g.line.w, y: y - h / 2, h })) };
};

function zoomLay(s, g) {
  const far = s.round === 3;
  const n = far ? 3 : 2;
  const h = g.small ? 27 : 48;
  const rows = rowsY(g, n).map(y => ({ x: g.line.x, w: g.line.w, y: y - h / 2, h }));
  return { rows, lens: rows[n - 2], last: rows[n - 1] };
}

function raceLay(s, g) {
  const { S, small } = g;
  const box0 = small ? 50 : 104;
  const lh = (S.h - box0) / 2;
  const x = small ? 48 : 118;
  const w = S.w - x - (small ? 17 : 46);
  const stick = small ? 14 : 28;
  const rule = small ? 13 : 24;
  const lanes = [0, 1].map(i => { const y = S.y + i * lh; const ground = y + lh - rule - (small ? 3 : 8); return { x, w, y, h: lh, ground, top: ground - stick, stick, rule }; });
  const by = S.y + S.h - box0 + (small ? 2 : 8);
  const bh = box0 - (small ? 5 : 16);
  const gap = small ? 8 : 24;
  const bw = Math.min(small ? 168 : 330, (S.w - 3 * gap) / 2);
  const bx = (S.w - 2 * bw - gap) / 2;
  return { lanes, px: w / LANE, boxes: { d: { x: bx, y: by, w: bw, h: bh }, c: { x: bx + bw + gap, y: by, w: bw, h: bh } } };
}

function tenLay(s, g) {
  const { S, small } = g;
  const gap = small ? 9 : 26;
  const head = small ? 42 : 104;
  const foot = small ? 6 : 24;
  const narrow = small ? 50 : 118;
  const A = Math.min(S.h - head - foot - (small ? 8 : 20), (S.w - gap * 5 - narrow * 2) / 2);
  const x0 = (S.w - 2 * A - 2 * narrow - 3 * gap) / 2;
  const y = S.y + head + (S.h - head - foot - A) / 2;
  const u = { x: x0, y, w: A, h: A };
  const d = { x: x0 + A + gap, y, w: A, h: A };
  const c = { x: d.x + A + gap, y, w: narrow, h: A };
  const wait = { x: c.x + narrow + gap, y, w: narrow, h: A };
  const t = A / 10;
  return {
    A, t, u, d, c, wait, head: { y: S.y + (small ? 2 : 8), h: head - (small ? 5 : 16) },
    tile: k => ({ x: c.x + narrow / 2 - t / 2, y: c.y + A - (k + 1) * t, w: t, h: t }),
    bar: k => ({ x: d.x + k * t, y: d.y, w: t, h: A }),
    slab: () => ({ x: u.x, y: u.y, w: A, h: A }),
    spare: k => (roundOf(s)?.unit === "d" ? { x: wait.x + narrow / 2 - t / 2, y, w: t, h: A } : { x: wait.x + narrow / 2 - t / 2 + (k % 2 ? 1 : -1) * (roundOf(s)?.add > 1 ? t * 0.8 : 0), y: y + A * 0.5 + (Math.floor(k / 2) - 1) * t * 1.7, w: t, h: t }),
  };
}

function zeroLay(s, g) {
  const { S, small } = g;
  const cw = small ? 42 : 84;
  const ch = small ? 50 : 104;
  const pitch = cw + (small ? 13 : 20);
  const comma = small ? 13 : 26;
  const slots = 4;
  const all = slots * pitch + comma;
  const spare = small ? 66 : 150;
  const x0 = (S.w - all - spare) / 2;
  const y = S.y + (small ? 5 : 18);
  const h = small ? 26 : 46;
  const rule = { x: g.line.x + (small ? 6 : 10), w: g.line.w - (small ? 12 : 20), y: S.y + S.h - h - (small ? 5 : 26), h };
  return { cw, ch, pitch, y, x0, at: i => ({ x: x0 + i * pitch + (i > 0 ? comma : 0), y, w: cw, h: ch }), comma: { x: x0 + pitch + comma * 0.25, y: y + ch }, spare: { x: x0 + all + (spare - cw) / 2 + (small ? 6 : 14), y, w: cw, h: ch }, row: { x: x0 - 8, y: y - 8, w: all + 16, h: ch + 16 }, rule };
}

function commaLay(s, g) {
  const { S, small } = g;
  const zone = small ? 62 : 128;
  const ch = small ? 42 : 88;
  const cw = small ? 36 : 72;
  const pitch = cw + (small ? 18 : 36);
  const x0 = S.w / 2 - (pitch * 4 - (pitch - cw)) / 2 - (small ? 14 : 30);
  const y = S.y + S.h - zone + (zone - ch) / 2 - (small ? 2 : 4);
  return { world: { x: 0, y: S.y, w: S.w, h: S.h - zone }, book: { x: 0, y: S.y + S.h - zone, w: S.w, h: zone }, cw, ch, y, at: i => ({ x: x0 + i * pitch, y, w: cw, h: ch }), gapX: p => x0 + p * pitch - (pitch - cw) / 2, unitX: x0 + 4 * pitch };
}

function freeLay(s, g) {
  const { S, small } = g;
  const cw = small ? 58 : 108;
  const ch = small ? 62 : 128;
  const gap = small ? 8 : 18;
  const comma = small ? 10 : 22;
  const x0 = (S.w - 4 * cw - 3 * gap - comma) / 2;
  const y = S.y + (small ? 15 : 34);
  const below = y + ch + (small ? 2 : 8);
  const h = small ? 24 : 44;
  const room = S.y + S.h - below;
  const rows = [0.33, 0.83].map(f => ({ x: g.line.x, w: g.line.w, y: below + room * f - h / 2, h }));
  return { at: i => ({ x: x0 + i * (cw + gap) + (i ? comma : 0), y, w: cw, h: ch }), comma: { x: x0 + cw + (gap + comma) / 2, y: y + ch }, rows, below, room, rain: { x: g.line.x + (small ? 22 : 40), w: g.line.w - (small ? 44 : 80), y: S.y + S.h - h - (small ? 6 : 26), h } };
}

// ---------- what moves ----------

function wake(s) {
  if (s._t != null) return;
  Object.assign(s, { _t: 0, _dt: 0, _was: 0, _v: {}, _lampT: {}, _stepT: 0, _stepWas: s.step, _sig: `${s.mode}${s.round}`, _shakeT: -9, _happyT: -9, _flashT: -9, _landT: -9, _cutT: Array(10).fill(-9), _run: [0, 1].map(i => (s.mode === "race" && (s.step === "done" || s.told) ? laneValue(s, i) : 0)), _bits: [], _shiftT: -9, _touched: false, _fly: null, _drag: null, _hint: null });
}
/** Glide a number towards its target, frame by frame. */
function to(s, key, target, rate = 11) {
  const v = s._v[key];
  if (!Number.isFinite(v)) return (s._v[key] = target);
  return (s._v[key] = Math.abs(target - v) < 1e-4 ? target : v + (target - v) * (1 - Math.exp(-rate * s._dt)));
}

function react(s, events) {
  for (const e of events) {
    if (e.name === "job-done") s._lampT[e.data.job - 1] = s._t;
    if (e.name === "round-done") { s._happyT = s._t + (s.mode === "race" ? 1.6 : s.mode === "ten" ? 0.7 : 0.25); if (s.mode === "race") s._flashT = s._t + 1.55; }
    if ((e.name === "flag-checked" || e.name === "size-checked" || e.name === "snails-sent") && !e.data.right) s._shakeT = s._t;
    if (e.name === "card-moved" && s.step !== "done" && s.told === "whole") s._shakeT = s._t;
    if (e.name === "rounded") s._happyT = e.data.right ? s._t + 0.9 : -9;
    if (e.name === "zoomed-on") s._shiftT = s._t;
    if (e.name === "tile-laid") s._landT = s._t;
  }
  const sig = `${s.mode}${s.round}`;
  if (sig !== s._sig || events.some(e => e.name === "job-opened")) Object.assign(s, { _sig: sig, _v: {}, _run: [0, 0], _cutT: Array(10).fill(-9), _bits: [], _fly: null, _drag: null, _held: null, _touched: false, _shakeT: -9, _flashT: -9, _shiftT: -9, _happyT: -9 });
  if (s._stepWas !== s.step) { s._stepWas = s.step; s._stepT = s._t; }
}

function report(api, { name, data }) {
  switch (name) {
    case "job-opened": return api.emit("job-opened", data, "action");
    case "guess-made": return api.emit("guess-made", data, "action");
    case "cut-made": return api.emit("cut-made", data, "action");
    case "lens-moved": return api.emit("lens-moved", data, "action");
    case "flag-moved": return api.emit("flag-moved", data, "action");
    case "zoomed-on": return api.emit("zoomed-on", data, "action");
    case "stick-laid": return api.emit("stick-laid", data, "action");
    case "tile-laid": return api.emit("tile-laid", data, "action");
    case "card-moved": return api.emit("card-moved", data, "action");
    case "comma-moved": return api.emit("comma-moved", data, "action");
    case "number-changed": return api.emit("number-changed", data, "action");
    case "rain-started": return api.emit("rain-started", data, "action");
    case "rain-stopped": return api.emit("rain-stopped", data, "action");
    case "flag-checked": return api.emit("flag-checked", data, "result");
    case "snails-sent": return api.emit("snails-sent", data, "result");
    case "ten-traded": return api.emit("ten-traded", data, "result");
    case "size-checked": return api.emit("size-checked", data, "result");
    case "rounded": return api.emit("rounded", data, "result");
    case "round-done": return api.emit("round-done", data, "result");
    case "job-done": return api.emit("job-done", data, "goal");
  }
}

/**
 * One learner action, from the scene or from the panel. While a finger is still down (`holding`) small
 * steps of the same drag are kept back, so that the host hears of one drag, not of every notch.
 */
function run(s, api, id, { holding = false } = {}) {
  wake(s);
  const cuts = s.cuts;
  const events = act(s, id);
  react(s, events);
  if (s.mode === "cut") for (let i = cuts + 1; i <= s.cuts; i++) s._cutT[i] = s._t + (holding ? 0 : (i - cuts - 1) * 0.1);
  for (const e of events) {
    if (holding && ["cut-made", "comma-moved", "number-changed"].includes(e.name)) s._held = e;
    else { if (e.name === "round-done") drop(s, api); report(api, e); }
  }
  if (events.length) { s._hint = null; api.sync(); }
  return events.length > 0;
}
function drop(s, api) { if (s._held) { report(api, s._held); s._held = null; } }
const hint = (s, t) => { s._hint = { t, at: s._t }; };

/** Pieces that become one: where they came from, where the new one lands. */
function trade(s, api, which, from) {
  if (!run(s, api, `trade:${which}`)) return false;
  s._fly = { which, t0: s._t, x: from?.x ?? 0, y: from?.y ?? 0 };
  return true;
}

function step(s, dt) {
  wake(s);
  s._t += dt;
  if (s._hint && s._t - s._hint.at > 3.4) s._hint = null;
  if (s.mode === "race") for (const i of [0, 1]) {
    const goal = s.step === "done" || s.told ? laneValue(s, i) : 0;
    const v = goal ? 340 : 1400; // thousandths a second
    s._run[i] += clamp(goal - s._run[i], -v * dt, v * dt);
  }
  if (s._bits.length) {
    for (const b of s._bits) { b.t += dt; b.vy += b.g * dt; b.x += b.vx * dt; b.y += b.vy * dt; }
    s._bits = s._bits.filter(b => b.t < b.life);
  }
}
const spray = (s, x, y, n, colors, v, g) => { for (let i = 0; i < n && s._bits.length < 140; i++) { const a = -Math.PI * (0.1 + 0.8 * Math.random()); const u = v * (0.4 + Math.random() * 0.8); s._bits.push({ x, y, vx: Math.cos(a) * u, vy: Math.sin(a) * u, g, t: 0, life: 0.5 + Math.random() * 0.5, r: (g / 260) * (0.7 + Math.random()), color: colors[i % colors.length] }); } };

// ---------- who lives here ----------

const SHELL = {
  swirl: { base: "#c98445", dark: "#8a4f22", mark: "#f3d3a0" },
  candy: { base: "#ef7fa5", dark: "#b13a68", mark: "#ffe6ee" },
  melon: { base: "#6cb356", dark: "#2f6b34", mark: "#d9f0a8" },
  bee: { base: "#f3bd32", dark: "#8d5a08", mark: "#fff3c0" },
};
const NEXT = { swirl: "candy", candy: "melon", melon: "bee", bee: "swirl" };

/** A snail 100 units long, its nose at x = 50, its foot on y = 0. */
function snailArt(c, shell, hat, mood, blink) {
  const p = SHELL[shell];
  const skin = "#e9c99a"; const edge = "#a87c4c";
  c.lineJoin = c.lineCap = "round";
  // foot and neck
  c.beginPath(); c.moveTo(-50, -1); c.quadraticCurveTo(-34, -14, -12, -13); c.quadraticCurveTo(14, -12, 23, -28); c.quadraticCurveTo(29, -40, 40, -38); c.quadraticCurveTo(52, -35, 50, -24); c.quadraticCurveTo(48, -14, 43, -9); c.quadraticCurveTo(39, 0, 28, 0); c.closePath();
  c.fillStyle = slope(c, 0, -40, 0, 0, "#f7dfb6", skin); c.fill(); c.strokeStyle = edge; c.lineWidth = 1.8; c.stroke();
  // eyes on their stalks
  for (const [x, y, x1] of [[33, -58, 35], [46, -57, 43]]) {
    line(c, [[x1, -36], [x, y + 5]], edge, 5.4); line(c, [[x1, -36], [x, y + 5]], skin, 3);
    blob(c, x, y, 6, 6.4, "#ffffff"); c.strokeStyle = edge; c.lineWidth = 1.3; c.stroke();
    if (blink) line(c, [[x - 4, y], [x + 4, y]], "#3a2a1c", 1.8); else { blob(c, x + 1.8, y + (mood === "sad" ? 1.6 : 0), 3, 3.4, "#2c2018"); blob(c, x + 2.8, y - 1.2, 1, 1, "#fff"); }
  }
  blob(c, 38, -22, 4, 2.4, "rgba(240,120,110,.45)");
  c.beginPath(); if (mood === "sad") c.arc(45.5, -17, 3.4, Math.PI * 1.15, Math.PI * 1.85); else c.arc(44, -25, mood === "happy" ? 5 : 3.8, 0.15, Math.PI * 0.72);
  c.strokeStyle = "#7a4a2a"; c.lineWidth = 1.8; c.stroke();
  // shell
  c.save(); c.translate(-8, -33);
  blob(c, 0, 0, 31, 29, slope(c, -20, -28, 18, 28, p.mark, p.base, p.dark));
  c.save(); c.clip();
  if (shell === "melon") for (let i = -3; i <= 3; i++) { c.strokeStyle = p.dark; c.lineWidth = 5; c.beginPath(); c.moveTo(i * 11 - 8, -32); c.quadraticCurveTo(i * 15 + 4, 0, i * 11 - 8, 32); c.stroke(); }
  if (shell === "bee") for (let i = -2; i <= 2; i++) { c.strokeStyle = "rgba(80,46,6,.8)"; c.lineWidth = 7; c.beginPath(); c.moveTo(i * 15 - 8, -34); c.lineTo(i * 15 + 6, 34); c.stroke(); }
  if (shell === "candy") for (let i = 0; i < 9; i++) blob(c, Math.cos(i * 2.4) * (6 + i * 2.6), Math.sin(i * 2.4) * (6 + i * 2.4), 3.6, 3.6, "rgba(255,240,246,.85)");
  c.restore();
  c.beginPath(); for (let i = 0; i <= 60; i++) { const a = i * 0.19; const r = 2 + i * 0.4; const x = 3 + Math.cos(a) * r; const y = 1 + Math.sin(a) * r * 0.94; if (i) c.lineTo(x, y); else c.moveTo(x, y); }
  c.strokeStyle = shell === "swirl" ? "rgba(110,58,20,.75)" : "rgba(255,255,255,.55)"; c.lineWidth = 3; c.stroke();
  blob(c, 0, 0, 31, 29); c.strokeStyle = p.dark; c.lineWidth = 2.2; c.stroke();
  blob(c, -11, -16, 8, 4.4, "rgba(255,255,255,.55)", -0.6);
  c.restore();
  if (hat === "cap") { c.save(); c.translate(39, -39); c.rotate(-0.1); c.beginPath(); c.moveTo(-9, 1); c.quadraticCurveTo(-8, -11, 1, -11); c.quadraticCurveTo(10, -11, 10, 1); c.closePath(); c.fillStyle = "#d8392c"; c.fill(); box(c, 6, -2, 14, 4, 2); c.fillStyle = "#a9241a"; c.fill(); blob(c, 1, -11, 2, 2, "#fff3d0"); c.restore(); }
  if (hat === "bow") { c.save(); c.translate(27, -39); c.rotate(-0.35); c.fillStyle = "#5b49c9"; for (const k of [-1, 1]) { c.beginPath(); c.moveTo(0, 0); c.quadraticCurveTo(k * 6, -9, k * 12, -6); c.quadraticCurveTo(k * 13, 3, k * 11, 6); c.quadraticCurveTo(k * 5, 5, 0, 0); c.fill(); } blob(c, 0, 0, 3, 3, "#8f82f0"); c.restore(); }
}
/** size: length in px; (x, y): the middle of the foot, or the nose with `nose`. */
function snail(ctx, s, who, x, y, size, { mood = "calm", nose = false, crawl = 0, back = false, ghost = 1, live = false } = {}) {
  const blink = Math.sin(s._t * 1.3 + who * 2) > 0.985;
  const shell = who ? NEXT[s.shell] : s.shell;
  const hat = who ? "bow" : "cap";
  if (live) { ctx.save(); ctx.translate(x, y); ctx.scale(size / 100, size / 100); snailArt(ctx, shell, hat, mood, blink); ctx.restore(); return; } // its size changes from frame to frame
  const pic = sprite(`snail-${shell}-${who}-${mood}-${blink}`, size * 1.16, size * 0.84, (c, w) => { const k = w / 116; c.translate(58 * k, 78 * k); c.scale(k, k); snailArt(c, shell, hat, mood, blink); });
  const stretch = 1 + 0.05 * Math.sin(crawl);
  ctx.save();
  if (ghost < 1) ctx.globalAlpha *= ghost;
  ctx.translate(nose ? x - size * 0.5 : x, y);
  ctx.scale(back ? -stretch : stretch, 2 - stretch);
  ctx.drawImage(pic, -size * 0.58, -size * 0.78, size * 1.16, size * 0.84);
  ctx.restore();
}

/** Sâu Đo, the inchworm who measures things: 100 units wide, standing on y = 0. */
function inchworm(c, t, mood) {
  const up = 40 + 9 * Math.sin(t * 1.6) + (mood === "ok" ? 6 * Math.abs(Math.sin(t * 5)) : 0);
  const at = u => { const v = 1 - u; const [ax, ay, bx, by, cx, cy, dx, dy] = [-40, -7, -34, -7 - up * 1.5, 14, -9 - up * 1.5, 14, -24]; return { x: v ** 3 * ax + 3 * v * v * u * bx + 3 * v * u * u * cx + u ** 3 * dx, y: v ** 3 * ay + 3 * v * v * u * by + 3 * v * u * u * cy + u ** 3 * dy }; };
  for (const x of [-46, -38, -30]) line(c, [[x + 4, -4], [x + 3, 1]], "#3c7d2c", 4);
  for (let i = 0; i <= 13; i++) { const q = at(i / 13); blob(c, q.x, q.y, 11, 11, "#3f8f33"); }
  for (let i = 0; i <= 13; i++) { const q = at(i / 13); blob(c, q.x - 0.6, q.y - 1, 9, 9, i % 2 ? "#8fd153" : "#a8e066"); if (i % 2) blob(c, q.x - 2, q.y - 4.5, 2.4, 1.8, "rgba(255,255,255,.5)"); }
  // head with round glasses and a pencil behind the ear
  c.save(); c.translate(24, -30); c.rotate(mood === "no" ? 0.16 : -0.04 + 0.04 * Math.sin(t * 2));
  blob(c, 0, 0, 18, 17, "#3f8f33"); blob(c, 0, -0.6, 16, 15, "#b4e874");
  line(c, [[-6, -15], [-10, -26]], "#3f8f33", 2.4); blob(c, -10, -27, 3, 3, "#f0b429"); line(c, [[5, -16], [8, -26]], "#3f8f33", 2.4); blob(c, 8.5, -27, 3, 3, "#f0b429");
  c.save(); c.rotate(-0.4); box(c, -25, -10, 24, 5, 1.5); c.fillStyle = "#f2b632"; c.fill(); box(c, -29, -10, 5, 5, 1); c.fillStyle = "#e5737c"; c.fill(); c.restore();
  const wink = Math.sin(t * 1.1) > 0.985;
  for (const x of [-4, 10]) { blob(c, x, -2, 7.4, 7.4, "#ffffff"); c.strokeStyle = "#2b3f6b"; c.lineWidth = 2.4; c.stroke(); if (wink) line(c, [[x - 3, -2], [x + 3, -2]], "#22301e", 2); else { blob(c, x + 1.4, -1.6, 3, 3.4, "#22301e"); blob(c, x + 2.4, -3, 1, 1, "#fff"); } }
  line(c, [[2.6, -3], [3.6, -3]], "#2b3f6b", 2.4);
  c.beginPath(); if (mood === "no") c.arc(5, 12.5, 4, Math.PI * 1.1, Math.PI * 1.9); else if (mood === "ok") { c.arc(4, 6.5, 5, 0, Math.PI); c.closePath(); c.fillStyle = "#a83a2c"; c.fill(); } else c.arc(4, 5.5, 4.6, 0.2, Math.PI - 0.2);
  c.strokeStyle = "#2f5a22"; c.lineWidth = 2; c.stroke();
  c.restore();
}

/** The ant on top of the stick, her saw through it at x = 0; y = 0 is the top of the stick. */
function antWithSaw(c, t, busy, thick) {
  const v = busy ? Math.sin(t * 26) * 9 : Math.sin(t * 1.8) * 1.5;
  // blade
  c.save(); c.translate(0, v);
  c.fillStyle = slope(c, -7, 0, 9, 0, "#f4f8fb", "#a9bac6"); c.strokeStyle = "#5d6f7c"; c.lineWidth = 1.6;
  c.beginPath(); c.moveTo(-6, -40); c.lineTo(9, -46); c.lineTo(9, thick + 7); c.lineTo(-4, thick + 7);
  for (let y = thick + 3; y > -40; y -= 7) { c.lineTo(-10, y - 1); c.lineTo(-5, y - 5); }
  c.closePath(); c.fill(); c.stroke();
  box(c, 4, -58, 17, 22, 7); c.fillStyle = "#b9552a"; c.fill(); c.strokeStyle = "#7c3314"; c.stroke(); box(c, 9, -52, 7, 10, 3); c.fillStyle = "#ffe9c9"; c.fill();
  c.restore();
  // ant, leaning on the handle
  c.save(); c.translate(48, 0);
  const lean = v * 0.12;
  for (const [x, a] of [[-4, -8], [4, 2], [12, 12]]) line(c, [[x, -22], [x + a, -11], [x + a * 1.2, -1]], "#51241a", 3);
  blob(c, 27, -26, 17, 13, slope(c, 0, -40, 0, -12, "#c4573a", "#7c2b1a"), 0.18); blob(c, 23, -31, 5, 2.6, "rgba(255,255,255,.45)");
  blob(c, 5, -27, 9.5, 8.5, "#9b3a24");
  blob(c, -10 + lean, -39, 13.5, 12.5, slope(c, 0, -52, 0, -26, "#cf6242", "#8f3420"));
  for (const x of [-15, -5]) { blob(c, x + lean, -41, 4.6, 5.2, "#fff"); blob(c, x - 1.6 + lean, -40.4, 2.3, 2.8, "#23130d"); }
  c.beginPath(); c.arc(-11 + lean, -34.5, 3.6, 0.2, Math.PI - 0.2); c.strokeStyle = "#4a160c"; c.lineWidth = 1.8; c.stroke();
  for (const [x, x2] of [[-14, -20], [-6, -3]]) { line(c, [[x + lean, -50], [x2 + lean, -61]], "#51241a", 2); blob(c, x2 + lean, -62, 2.2, 2.2, "#51241a"); }
  c.beginPath(); c.moveTo(-23 + lean, -45); c.quadraticCurveTo(-10 + lean, -57, 3 + lean, -46); c.lineTo(3 + lean, -43); c.quadraticCurveTo(-10 + lean, -50, -23 + lean, -42); c.closePath(); c.fillStyle = "#f2b632"; c.fill();
  line(c, [[1, -29], [-14, -30], [-32, -46 + v]], "#51241a", 3.4); line(c, [[3, -24], [-12, -22], [-32, -41 + v]], "#51241a", 3.4);
  c.restore();
}

function mushroom(c, x, y, size, color = "#d8392c", face = false) {
  c.save(); c.translate(x, y); c.scale(size / 100, size / 100);
  c.beginPath(); c.moveTo(-15, 0); c.quadraticCurveTo(-11, -30, -14, -52); c.lineTo(14, -52); c.quadraticCurveTo(11, -30, 16, 0); c.closePath(); c.fillStyle = slope(c, -16, 0, 16, 0, "#fffaf0", "#d9ccb0"); c.fill();
  c.beginPath(); c.moveTo(-50, -48); c.quadraticCurveTo(-46, -100, 0, -101); c.quadraticCurveTo(46, -100, 50, -48); c.quadraticCurveTo(0, -36, -50, -48); c.fillStyle = slope(c, -20, -100, 20, -40, "#f2705c", color, "#8f1d15"); c.fill();
  for (const [a, b, r] of [[-25, -70, 7.5], [2, -86, 7], [25, -66, 8.5], [0, -60, 5.5], [-38, -56, 4.5]]) blob(c, a, b, r, r * 0.86, "#fff6ea");
  if (face) { blob(c, -5, -30, 2, 2.6, "#3a2a1c"); blob(c, 5, -30, 2, 2.6, "#3a2a1c"); c.beginPath(); c.arc(0, -25, 3.4, 0.2, Math.PI - 0.2); c.strokeStyle = "#3a2a1c"; c.lineWidth = 1.6; c.stroke(); }
  c.restore();
}

// ---------- the garden ----------

function garden(ctx, s, g) {
  const p = LOOK[s.time];
  const pic = sprite(`garden-${s.time}`, g.w, g.h, (c, w, h) => {
    const { S, small } = g;
    c.fillStyle = slope(c, 0, 0, w * 0.25, h, ...p.sky); c.fillRect(0, 0, w, h);
    const sun = c.createRadialGradient(w * 0.8, S.y, 0, w * 0.8, S.y, w * 0.62); sun.addColorStop(0, p.glow); sun.addColorStop(1, "rgba(255,255,255,0)");
    c.globalAlpha = p.day ? 0.85 : 0.3; c.fillStyle = sun; c.fillRect(0, 0, w, h); c.globalAlpha = 1;
    // light falling through the leaves, out of focus
    for (let i = 0; i < 26; i++) { const r = (small ? 9 : 22) * (0.5 + rnd(i, 1) * 1.6); c.globalAlpha = (p.day ? 0.12 : 0.07) + rnd(i, 2) * 0.16; blob(c, rnd(i, 3) * w, S.y + rnd(i, 4) * S.h * 0.8, r, r, p.bokeh[i % 3]); }
    c.globalAlpha = 1;
    // giant blades of grass and clover, far and near
    const blade = (x, y, tall, lean, wide, color, a) => { c.globalAlpha = a; c.fillStyle = color; c.beginPath(); c.moveTo(x - wide, y); c.quadraticCurveTo(x - wide * 0.4 + lean * 0.3, y - tall * 0.6, x + lean, y - tall); c.quadraticCurveTo(x + wide * 0.8 + lean * 0.4, y - tall * 0.5, x + wide, y); c.closePath(); c.fill(); c.globalAlpha = 1; };
    const floor = S.y + S.h;
    for (let i = 0; i < 26; i++) blade((i + rnd(i, 5)) * (w / 25), floor, S.h * (0.5 + rnd(i, 6) * 0.65), (rnd(i, 7) - 0.5) * w * 0.14, w * 0.012 + 3, p.far, 0.42);
    const clover = (x, y, r, a) => { c.globalAlpha = a; line(c, [[x, y], [x + r * 0.2, floor]], p.near, Math.max(2, r * 0.12)); for (let k = 0; k < 3; k++) { c.save(); c.translate(x, y); c.rotate(-Math.PI / 2 + (k * TAU) / 3); blob(c, r * 0.55, -r * 0.24, r * 0.5, r * 0.42, p.near); blob(c, r * 0.55, r * 0.24, r * 0.5, r * 0.42, p.near); line(c, [[r * 0.1, 0], [r * 0.7, 0]], "rgba(255,255,255,.35)", Math.max(1, r * 0.05)); c.restore(); } c.globalAlpha = 1; };
    clover(w * 0.06, S.y + S.h * 0.3, S.h * 0.12, 0.4); clover(w * 0.95, S.y + S.h * 0.2, S.h * 0.14, 0.38); clover(w * 0.88, S.y + S.h * 0.52, S.h * 0.09, 0.45);
    for (let i = 0; i < 12; i++) { const left = i % 2; blade(left ? rnd(i, 8) * w * 0.07 : w - rnd(i, 8) * w * 0.07, floor, S.h * (0.35 + rnd(i, 9) * 0.55), (left ? 1 : -1) * w * (0.01 + rnd(i, 10) * 0.05), w * 0.008 + 2, p.near, 0.6); }
    // moss on the ground
    const top = floor - S.h * 0.2;
    c.fillStyle = slope(c, 0, top, 0, floor, ...p.moss); c.beginPath(); c.moveTo(0, h); c.lineTo(0, top + S.h * 0.05); for (let i = 0; i <= 12; i++) c.quadraticCurveTo(((i - 0.5) * w) / 12, top + (rnd(i, 11) - 0.3) * S.h * 0.06, (i * w) / 12, top + rnd(i, 12) * S.h * 0.05); c.lineTo(w, h); c.closePath(); c.fill();
    for (let i = 0; i < (small ? 160 : 520); i++) { const x = rnd(i, 13) * w; const y = top + S.h * 0.05 + rnd(i, 14) * S.h * 0.2; const l = (small ? 3 : 7) * (0.5 + rnd(i, 15)); line(c, [[x, y], [x + (rnd(i, 16) - 0.5) * l, y - l]], i % 3 ? "rgba(255,255,210,.13)" : "rgba(10,50,25,.2)", small ? 0.8 : 1.3); }
    // dew
    for (let i = 0; i < 16; i++) { const x = rnd(i, 17) * w; const y = top + S.h * 0.06 + rnd(i, 18) * S.h * 0.15; const r = (small ? 1.6 : 4) * (0.6 + rnd(i, 19) * 0.7); blob(c, x, y, r, r * 0.92, "rgba(235,255,250,.55)"); blob(c, x - r * 0.3, y - r * 0.35, r * 0.3, r * 0.26, "#fff"); }
  });
  ctx.drawImage(pic, 0, 0, g.w, g.h);
}

/** Motes by day, fireflies by night. */
function motes(ctx, s, g) {
  const night = s.time === "night";
  for (let i = 0; i < (g.small ? 8 : 18); i++) {
    const x = ((rnd(i, 21) + s._t * 0.006 * (1 + rnd(i, 22))) % 1) * g.w;
    const y = g.S.y + (0.06 + 0.66 * rnd(i, 23)) * g.S.h + Math.sin(s._t * 0.7 + i) * 9;
    const a = 0.5 + 0.5 * Math.sin(s._t * (night ? 1.8 : 0.9) + i * 1.7);
    ctx.globalAlpha = a * (night ? 0.95 : 0.4);
    if (night) blob(ctx, x, y, g.small ? 5 : 10, g.small ? 5 : 10, "rgba(230,255,120,.22)");
    blob(ctx, x, y, g.small ? 1.3 : 2.6, g.small ? 1.3 : 2.6, night ? "#f4ff9d" : "#ffffff");
  }
  ctx.globalAlpha = 1;
}

// ---------- things to measure with ----------

/** A yellow wooden rule: one step of the picture from 0 to 1, cut in ten; labels sit under the ticks. */
function rule(ctx, r, labels, { small, fine = 0, focus = -1, steps = 10 } = {}) {
  const pad = small ? 13 : 30;
  const b = { x: r.x - pad, y: r.y, w: r.w + 2 * pad, h: r.h };
  ctx.fillStyle = "rgba(20,40,20,.3)"; box(ctx, b.x + 1, b.y + (small ? 2.5 : 5), b.w, b.h, small ? 5 : 9); ctx.fill();
  ctx.fillStyle = slope(ctx, 0, b.y, 0, b.y + b.h, "#ffe588", "#fbc940", "#e9a92a"); box(ctx, b.x, b.y, b.w, b.h, small ? 5 : 9); ctx.fill(); ctx.strokeStyle = "#8f5f0c"; ctx.lineWidth = small ? 1 : 1.8; ctx.stroke();
  ctx.strokeStyle = "rgba(150,95,10,.22)"; ctx.lineWidth = 1; for (const f of [0.34, 0.62, 0.86]) { ctx.beginPath(); ctx.moveTo(b.x + 6, b.y + b.h * f); ctx.bezierCurveTo(b.x + b.w * 0.3, b.y + b.h * (f - 0.07), b.x + b.w * 0.6, b.y + b.h * (f + 0.09), b.x + b.w - 6, b.y + b.h * f); ctx.stroke(); }
  if (focus >= 0) { ctx.fillStyle = "rgba(255,255,255,.62)"; ctx.fillRect(r.x + (focus * r.w) / steps, r.y + 1, r.w / steps, r.h - 2); }
  const tick = (x, l, w) => { ctx.beginPath(); ctx.moveTo(x, r.y); ctx.lineTo(x, r.y + r.h * l); ctx.lineWidth = w; ctx.strokeStyle = "#43310f"; ctx.lineCap = "butt"; ctx.stroke(); };
  if (fine) for (let i = 0; i <= steps * fine; i++) if (i % fine) tick(r.x + (i * r.w) / (steps * fine), i % fine === fine / 2 ? 0.27 : 0.18, small ? 0.6 : 1);
  for (let i = 0; i <= steps; i++) tick(r.x + (i * r.w) / steps, i % 5 ? 0.36 : 0.46, small ? 1.4 : 2.4);
  const max = small ? 11 : 17;
  labels.forEach((t, i) => {
    if (t == null) return;
    const crowded = (labels[i - 1] ?? labels[i + 1]) != null;
    const size = crowded ? Math.min(max, (max * (r.w / steps) * 0.86) / widthOf(ctx, t, max, 800)) : max;
    const w = widthOf(ctx, t, size, 800);
    write(ctx, t, clamp(r.x + (i * r.w) / steps, b.x + 3 + w / 2, b.x + b.w - 3 - w / 2), r.y + r.h * 0.73, size, "#3a2a08", { weight: 800 });
  });
}

/** A piece of the bamboo stick, true to the length it is given. */
function bamboo(ctx, x, y, w, h, tone = 0) {
  if (w <= 0) return;
  const q = ctx.createLinearGradient(0, y, 0, y + h);
  const [a, b, c] = tone ? ["#fff0b8", "#eebf58", "#b98326"] : ["#f2f7b4", "#c3d667", "#7f9b2e"];
  q.addColorStop(0, a); q.addColorStop(0.42, b); q.addColorStop(1, c);
  ctx.fillStyle = q; box(ctx, x, y, w, h, Math.min(w * 0.3, h * 0.22)); ctx.fill();
  ctx.strokeStyle = tone ? "#80570f" : "#53691a"; ctx.lineWidth = clamp(h * 0.05, 0.7, 1.8); ctx.stroke();
  if (w > h * 0.8) { ctx.strokeStyle = "rgba(255,255,255,.5)"; ctx.lineWidth = Math.max(1, h * 0.07); ctx.beginPath(); ctx.moveTo(x + h * 0.22, y + h * 0.22); ctx.lineTo(x + w - h * 0.22, y + h * 0.22); ctx.stroke(); }
}

/** Light going from a small thing to its enlarged picture. */
function beam(ctx, x1, w1, y1, r, y2) {
  ctx.beginPath(); ctx.moveTo(x1, y1); ctx.lineTo(x1 + w1, y1); ctx.lineTo(r.x + r.w, y2); ctx.lineTo(r.x, y2); ctx.closePath();
  const q = ctx.createLinearGradient(0, y1, 0, y2); q.addColorStop(0, "rgba(255,252,214,.78)"); q.addColorStop(1, "rgba(255,252,214,.2)");
  ctx.fillStyle = q; ctx.fill(); ctx.strokeStyle = "rgba(255,255,255,.75)"; ctx.lineWidth = 1.4; ctx.setLineDash([5, 5]); ctx.stroke(); ctx.setLineDash([]);
}

/** The magnifying glass: a brass ring around one step, with a handle. */
function lens(ctx, x, y, w, h, small, lift = 0) {
  const t = small ? 3.6 : 7;
  ctx.save(); ctx.translate(0, -lift);
  const hx = x + w - (small ? 2 : 4); const hy = y + 2;
  const len = small ? 20 : 48;
  line(ctx, [[hx, hy], [hx + len * 0.72, hy - len * 0.72]], "#5f3214", small ? 8 : 15); line(ctx, [[hx + len * 0.2, hy - len * 0.2], [hx + len * 0.7, hy - len * 0.7]], "#b0632b", small ? 5 : 10); line(ctx, [[hx, hy], [hx + len * 0.16, hy - len * 0.16]], "#f5cf62", small ? 6 : 11);
  ctx.fillStyle = "rgba(214,244,255,.32)"; box(ctx, x - t / 2, y - t / 2, w + t, h + t, small ? 9 : 17); ctx.fill();
  ctx.strokeStyle = "rgba(60,30,0,.4)"; ctx.lineWidth = t + 2.4; ctx.stroke(); ctx.strokeStyle = slope(ctx, x, y, x + w, y + h, "#ffeaa0", "#d59a24", "#fbdc7c", "#b9791a"); ctx.lineWidth = t; ctx.stroke();
  line(ctx, [[x + w * 0.2, y + h * 0.28], [x + w * 0.42, y + h * 0.13]], "rgba(255,255,255,.85)", small ? 2 : 4);
  ctx.restore();
}

/** On a rule the glass covers the ticks and leaves the numbers under them free. */
const lensOnRule = (ctx, x, r, small, lift = 0) => lens(ctx, x, r.y - r.h * 0.42, r.w / 10, r.h * 0.86, small, lift);

const stone = (ctx, x, y, rx, ry) => { blob(ctx, x, y + ry * 0.25, rx * 1.04, ry, "rgba(20,40,20,.3)"); blob(ctx, x, y, rx, ry, slope(ctx, x, y - ry, x, y + ry, "#dfe3d8", "#a3aca0", "#737d74")); blob(ctx, x - rx * 0.35, y - ry * 0.45, rx * 0.3, ry * 0.18, "rgba(255,255,255,.5)"); };

// ---------- scene 1: cut in ten ----------

const PICKED = 4; // the piece that goes under the glass
const sawAt = (s, L) => { const r = L.rows.at(-1); return s._drag?.kind === "saw" ? clamp(s._drag.x, r.x, r.x + r.w * 0.95) : null; };

function drawCut(ctx, s, g, L) {
  const { small, S } = g;
  const n = s.round;
  const last = L.rows[n - 1];
  if (n === 1) { // the stick rests on two stones, the neighbours have come to look
    const base = S.y + S.h * (small ? 0.95 : 0.9);
    for (const f of [0.1, 0.9]) stone(ctx, last.x + last.w * f, last.y + last.h + (small ? 9 : 26), small ? 24 : 62, small ? 11 : 30);
    const z = small ? 44 : 146;
    const mood = s.step === "done" ? "happy" : "calm";
    snail(ctx, s, 0, S.w * (small ? 0.36 : 0.34), base, z, { mood }); snail(ctx, s, 1, S.w * (small ? 0.65 : 0.67), base, z * 0.9, { mood, back: true });
    mushroom(ctx, S.w * 0.5, base + 2, small ? 30 : 92); mushroom(ctx, S.w * (small ? 0.545 : 0.555), base + 3, small ? 18 : 54, "#e2822b");
  }
  for (let k = 0; k + 1 < n; k++) beam(ctx, L.rows[k].x + (PICKED * L.rows[k].w) / 10, L.rows[k].w / 10, L.rows[k].y + L.rows[k].h, L.rows[k + 1], L.rows[k + 1].y);
  L.rows.forEach((r, k) => {
    const now = k === n - 1;
    const cuts = now ? s.cuts : 9;
    const known = !now || s.step === "done";
    const step1 = r.w / 10;
    const gap = small ? 1.6 : 3.4;
    ctx.fillStyle = "rgba(20,40,20,.22)"; box(ctx, r.x + 2, r.y + (small ? 3 : 7), r.w, r.h, 5); ctx.fill();
    for (let i = 0; i < 10;) {
      let j = i + 1;
      while (j < 10 && j > cuts) j++;
      const age = now ? s._t - Math.max(s._cutT[i] ?? -9, s._cutT[j] ?? -9) : 9;
      const hop = age >= 0 && age < 0.45 ? -Math.sin((age / 0.45) * Math.PI) * (small ? 4 : 10) : 0;
      const wave = now && s.step === "done" ? -Math.max(0, Math.sin((s._t - s._stepT - 0.2) * 7 - i * 0.55)) * clamp(1.6 - (s._t - s._stepT), 0, 1) * (small ? 4 : 10) : 0;
      bamboo(ctx, r.x + i * step1 + (i ? gap / 2 : 0), r.y + hop + wave, (j - i) * step1 - (i ? gap / 2 : 0) - (j < 10 ? gap / 2 : 0), r.h);
      if (known) write(ctx, text(100 / 10 ** k), r.x + (i + 0.5) * step1, r.y + r.h * 0.53 + hop + wave, small ? 10.5 : 17, "#3b4a10", { weight: 800, max: step1 * 0.86 });
      i = j;
    }
    if (now) for (let i = cuts + 1; i < 10; i++) line(ctx, [[r.x + i * step1, r.y - (small ? 3 : 7)], [r.x + i * step1, r.y + r.h + (small ? 3 : 7)]], "#d23a22", small ? 1.6 : 3);
    if (!now) { // the same cuts, at the size they have on this line
      const x = r.x + PICKED * step1;
      const inner = k === n - 2 ? s.cuts : 9;
      for (let i = 1; i <= inner; i++) line(ctx, [[x + (i * step1) / 10, r.y + r.h * 0.74], [x + (i * step1) / 10, r.y + r.h]], "#3b4a10", small ? 0.6 : 1.2);
      lens(ctx, x, r.y - (small ? 2 : 4), step1, r.h + (small ? 4 : 8), small);
    }
    const label = k === 0 ? "Cả que dài 1 m" : k === 1 ? "Khúc 0,1 m, soi to 10 lần" : "Mẩu 0,01 m, soi to 100 lần";
    if (n === 1) plate(ctx, label, r.x + r.w / 2, r.y + r.h + (small ? 18 : 36), small ? 11 : 17);
    else plate(ctx, label, r.x + (small ? 60 : 110), now ? r.y + r.h + (small ? 11 : 25) : r.y - (small ? 10 : 24), small ? 10 : 15, { lo: r.x - (small ? 8 : 20) }); // the ant walks above the last line
  });
  if (s.step === "done") return;
  // the saw waits at the next mark
  const x = sawAt(s, L) ?? to(s, "saw", last.x + (Math.min(9, s.cuts + (s.step === "guess" ? 1 : 0.55)) * last.w) / 10, 8);
  s._v.saw = x;
  const busy = s._drag?.kind === "saw" || (s._t - Math.max(...s._cutT) < 0.3);
  ctx.save(); ctx.translate(x, last.y); const z = (small ? 0.55 : 1.12) * (n === 1 ? 1.28 : 1); ctx.scale(z, z); antWithSaw(ctx, s._t, busy, last.h / z); ctx.restore();
}

// ---------- scene 2: the magnifying glass ----------

/** The lines on show: { x, w, y, h, from (whole number of its steps), n places of a step }. */
function zoomRows(s, g, L) {
  const D = deepDigits(s);
  if (s.step === "done" && s.deep) { // three deepest lines
    const all = D.length;
    return [0, 1, 2].map(i => { const lv = all - 3 + i; return { ...L.rows[Math.min(i, L.rows.length - 1)], head: D.slice(0, lv), pick: Number(D[lv]), last: i === 2 }; });
  }
  const head = roundOf(s).head;
  const out = [];
  if (head) out.push({ ...L.rows[0], head: "", pick: Number(head) });
  out.push({ ...L.lens, head, pick: s.at, lens: true });
  out.push({ ...L.last, head: head + String(s.at), pick: s.flag, last: true, closed: !s.open });
  return out;
}
const tickText = (head, i) => { const n = head.length + 1; const k = Number(head || 0) * 10 + i; return i % 10 ? deepText(k, n) : deepText(k / 10, n - 1).replace(/,?0+$/, "") || "0"; };

function drawFlag(ctx, x, y, size, t, plateText, color = "#d8392c", lift = 0) {
  ctx.save(); ctx.translate(x, y - lift);
  if (lift) blob(ctx, 0, lift, size * 0.14, size * 0.05, "rgba(20,40,20,.35)");
  line(ctx, [[0, 0], [0, -size]], "#6b4322", size * 0.055);
  ctx.beginPath(); ctx.moveTo(0, -size); const w = size * 0.98; const sway = Math.sin(t * 3) * size * 0.03;
  ctx.quadraticCurveTo(w * 0.5, -size * 1.02 + sway, w, -size * 0.93 - sway); ctx.lineTo(w * 0.88, -size * 0.75); ctx.lineTo(w, -size * 0.56 - sway); ctx.quadraticCurveTo(w * 0.5, -size * 0.62 + sway, 0, -size * 0.56); ctx.closePath();
  ctx.fillStyle = color; ctx.fill(); ctx.strokeStyle = "rgba(60,10,5,.5)"; ctx.lineWidth = Math.max(1, size * 0.02); ctx.stroke();
  write(ctx, plateText, w * 0.46, -size * 0.77, size * 0.25, "#fff", { weight: 800, max: w * 0.76 });
  blob(ctx, 0, 0, size * 0.06, size * 0.045, "#3a2412");
  ctx.restore();
}

function drawZoom(ctx, s, g, L) {
  const { small, S } = g;
  const rows = zoomRows(s, g, L);
  const done = s.step === "done";
  const shift = clamp(1 - (s._t - s._shiftT) / 0.75, 0, 1);
  const slide = done && s.deep ? ease(shift) * (L.rows.at(-1).y - L.rows.at(-2).y) : 0;
  ctx.save();
  ctx.beginPath(); ctx.rect(0, S.y, S.w, S.h); ctx.clip();
  ctx.translate(0, slide);
  const lensX = s._drag?.kind === "lens" ? clamp(s._drag.x - L.lens.w / 20, L.lens.x, L.lens.x + L.lens.w * 0.9) : to(s, "lens", L.lens.x + (s.at * L.lens.w) / 10);
  s._v.lens = lensX;
  const grown = to(s, "open", s.open ? 1 : 0, 9);
  rows.forEach((r, i) => {
    const next = rows[i + 1];
    if (!next) return;
    const w = r.w / 10;
    if (next.closed) return;
    const x = r.lens ? lensX : r.x + r.pick * w;
    ctx.save(); if (r.lens && !done) ctx.globalAlpha = grown; beam(ctx, x, w, r.y + r.h, next, next.y); ctx.restore();
  });
  rows.forEach(r => {
    if (r.closed) {
      ctx.setLineDash([7, 7]); ctx.strokeStyle = "rgba(255,255,255,.75)"; ctx.lineWidth = small ? 1.5 : 2.5; box(ctx, r.x - 12, r.y, r.w + 24, r.h, 8); ctx.stroke(); ctx.setLineDash([]);
      write(ctx, "Kính soi vào đâu, chỗ ấy sẽ mở to ra ở đây", r.x + r.w / 2, r.y + r.h / 2, small ? 11 : 18, "#fffdf0", { max: r.w * 0.95, halo: "rgba(30,70,45,.75)" });
      return;
    }
    const all = r.head === "" || (done && !s.deep && r.last);
    const labels = Array.from({ length: 11 }, (_, i) => (all || i % 10 === 0 || (s.round === 3 && r.head === "4" && !s.deep) ? tickText(r.head, i) : null));
    ctx.save(); if (r.last && !done) ctx.globalAlpha = 0.25 + 0.75 * grown;
    rule(ctx, r, labels, { small, focus: !r.last && !r.lens ? r.pick : -1 });
    ctx.restore();
    if (r.head && !(small && done && s.deep && r === rows[0])) { const z = 10 ** r.head.length; plate(ctx, `Soi to ${z >= 1000 ? z.toLocaleString("vi-VN").replaceAll(".", "\u00a0") : z} lần`, r.pick < (r.last ? 5 : 4) ? r.x + r.w - (small ? 34 : 60) : r.x + (small ? 34 : 60), r.y - (small ? 9 : 22), small ? 9.5 : 15, { lo: r.x - (small ? 10 : 24), hi: r.x + r.w + (small ? 10 : 24) }); }
  });
  if (s.step === "guess" && s.round !== 2) { // what might be hidden in there?
    const r = rows[s.round === 3 ? 1 : 0]; const w = r.w / 10; const at = s.round === 3 ? 5 : 4;
    const x = r.x + (at + 0.5) * w; const y = r.y - (small ? 14 : 38) + Math.sin(s._t * 3) * (small ? 1.5 : 4);
    ctx.fillStyle = "rgba(255,255,255,.6)"; ctx.fillRect(r.x + at * w, r.y + 1, w, r.h - 2);
    blob(ctx, x, y, small ? 11 : 25, small ? 11 : 25, "#d8392c"); write(ctx, "?", x, y + 1, small ? 16 : 34, "#fff", { weight: 800 });
  }
  const last = rows.at(-1);
  const lr = rows.find(r => r.lens);
  if (lr) lensOnRule(ctx, lensX, lr, small, s._drag?.kind === "lens" ? (small ? 3 : 6) : 0);
  else rows.slice(0, 2).forEach(r => lensOnRule(ctx, r.x + (r.pick * r.w) / 10, r, small));
  if (!last.closed) {
    const drag = s._drag?.kind === "flag";
    const x = drag ? clamp(s._drag.x, last.x, last.x + last.w) : to(s, "flag", last.x + (last.pick * last.w) / 10);
    s._v.flag = x;
    const size = small ? 40 : 96;
    const shake = clamp(1 - (s._t - s._shakeT) / 0.5, 0, 1) * Math.sin(s._t * 40) * (small ? 3 : 6);
    const num = done ? `0,${deepDigits(s)}` : `0,${roundOf(s).want}`;
    if (!done || !s.deep) drawFlag(ctx, x + shake, last.y, size, s._t, num, done ? "#2b8a4b" : "#d8392c", drag ? (small ? 5 : 10) : 0);
    else { blob(ctx, x, last.y, small ? 4 : 7, small ? 4 : 7, "#2b8a4b"); plate(ctx, num, x, last.y - (small ? 13 : 30), small ? 12 : 22, { fill: "#2b8a4b", color: "#fff", lo: last.x - 10, hi: last.x + last.w + 10 }); }
    if (done && !s.deep) snail(ctx, s, s.round === 2 ? 1 : 0, clamp(x - (small ? 26 : 62), S.x + 24, S.w), last.y, small ? 40 : 96, { mood: "happy" });
    if (s.told === "flag") plate(ctx, `đây là ${flagText(s)}`, x, last.y - size - (small ? 10 : 17), small ? 11 : 17, { fill: "#fff3ea", color: "#a8330d", edge: "#d9622b", lo: 4, hi: S.w - 4 });
  }
  if (!small && s.step !== "done" && s.round < 3) snail(ctx, s, s.round === 2 ? 1 : 0, S.w * 0.5 + Math.sin(s._t * 0.25) * 150, S.y + S.h - 6, 92, { crawl: s._t * 5, back: Math.cos(s._t * 0.25) < 0 });
  ctx.restore();
}

// ---------- scene 3: the race ----------

function drawSticks(ctx, x, top, h, px, tenths, bits, pops = 1) {
  for (let i = 0; i < tenths; i++) { bamboo(ctx, x, top, 100 * px - 1, h); x += 100 * px; }
  for (let i = 0; i < bits; i++) { bamboo(ctx, x, top, 10 * px - 0.6, h, 1 + (i % 2)); x += 10 * px; }
}

function drawRace(ctx, s, g, L) {
  const { small, S } = g;
  const goal = roundOf(s).goal;
  const done = s.step === "done";
  L.lanes.forEach((q, i) => {
    const on = s.step === "act" && s.lane === i;
    const over = s._drag?.kind === "stick" && inside({ x: 0, y: q.y, w: S.w, h: q.h }, s._drag);
    ctx.fillStyle = slope(ctx, 0, q.y, 0, q.y + q.h, "rgba(255,250,225,.5)", "rgba(222,190,140,.72)"); box(ctx, small ? 3 : 14, q.y + (small ? 2 : 6), S.w - (small ? 6 : 28), q.h - (small ? 4 : 10), small ? 9 : 18); ctx.fill();
    if (on || over) { ctx.strokeStyle = over ? "#ffffff" : "rgba(216,57,44,.75)"; ctx.lineWidth = over ? 4 : 2; ctx.stroke(); }
    rule(ctx, { x: q.x, y: q.ground, w: q.w, h: q.rule }, [], { small, steps: 6, fine: 10 });
    if (!small || done) for (let k = 0; k <= 6; k++) if (done || k === 0) write(ctx, text(k * 100), q.x + (k * q.w) / 6 , q.ground + q.rule * 0.72, small ? 8 : 13, "#3a2a08", { weight: 800 });
    drawSticks(ctx, q.x, q.top, q.stick, L.px, s.laid[2 * i], s.laid[2 * i + 1]);
    const at = s._run[i];
    const goalAt = done || s.told ? laneValue(s, i) : 0;
    const moving = Math.abs(goalAt - at) > 0.5;
    const size = small ? 44 : 102;
    const nose = q.x + at * L.px;
    const feet = q.top;
    const win = done && !moving && goal[i] === Math.max(...goal);
    const hop = win ? -Math.abs(Math.sin((s._t - s._stepT) * 6)) * clamp(3.4 - (s._t - s._stepT), 0, 1) * (small ? 5 : 12) : 0;
    ctx.save(); if (!at) ctx.translate(0, q.stick); snail(ctx, s, i, nose, feet + hop, size, { nose: true, crawl: moving ? s._t * 16 : 0, mood: win ? "happy" : "calm" }); ctx.restore();
    const right = Math.max(...goal) <= 400; // the names stand where no snail will stop
    const name = plate(ctx, `${RACERS[i]}: ${text(goal[i])} m`, right ? S.w : q.x, q.y + (small ? 13 : 30), small ? 12 : 20, { fill: i ? "#efeaff" : "#ffece6", color: i ? "#43349b" : "#9c2416", edge: i ? "#8576dd" : "#e0705c", lo: q.x + 4, hi: S.w - (small ? 8 : 28), weight: 800 });
    const [d, c] = [s.laid[2 * i], s.laid[2 * i + 1]];
    if (s.step !== "guess" && (d || c)) write(ctx, `${d} khúc, ${c} mẩu`, name.x + name.w / 2, q.y + (small ? 29 : 59), small ? 10.5 : 16, INK, { halo: "rgba(255,252,235,.7)" });
  });
  for (const k of ["d", "c"]) {
    const r = L.boxes[k];
    const hot = s._hover === `box-${k}` || (s._drag?.kind === "stick" && s._drag.piece === k && s._drag.lane < 0);
    ctx.save(); if (s.step !== "act") ctx.globalAlpha = 0.55;
    ctx.fillStyle = "rgba(20,35,15,.35)"; box(ctx, r.x, r.y + 4, r.w, r.h, small ? 8 : 14); ctx.fill();
    ctx.fillStyle = slope(ctx, 0, r.y, 0, r.y + r.h, "#a86a38", "#6f3f1c"); box(ctx, r.x, r.y, r.w, r.h, small ? 8 : 14); ctx.fill(); ctx.strokeStyle = hot ? "#fff2b0" : "#4b2810"; ctx.lineWidth = hot ? 3 : 1.6; ctx.stroke();
    line(ctx, [[r.x + 6, r.y + r.h * 0.6], [r.x + r.w - 6, r.y + r.h * 0.6]], "rgba(40,18,4,.35)", 1.4);
    const w = PIECES[k].unit * L.px; const n = k === "d" ? 1 : 5; const h = small ? 13 : 24;
    const y0 = r.y + (small ? 7 : 14);
    if (k === "d") for (let i = 0; i < 2; i++) bamboo(ctx, r.x + r.w / 2 - w / 2 + (i - 0.5) * (small ? 8 : 20), y0 + i * (small ? 3 : 8), w - 1, h);
    else for (let i = 0; i < 9; i++) bamboo(ctx, r.x + r.w / 2 + (i - 4.5) * w * 1.75, y0 + ((i * 5) % 3) * (small ? 2 : 5), w - 0.6, h, 1);
    write(ctx, k === "d" ? "khúc 0,1 m" : "mẩu 0,01 m", r.x + r.w / 2, r.y + r.h - (small ? 9 : 17), small ? 12 : 18, "#fff3d6", { weight: 800 });
    ctx.restore();
  }
  if (done && !L.lanes.some((_, i) => Math.abs(laneValue(s, i) - s._run[i]) > 0.5)) { // the photo finish
    const [a, b] = goal; const lo = Math.min(a, b); const hi = Math.max(a, b);
    const x1 = L.lanes[0].x + lo * L.px; const x2 = L.lanes[0].x + hi * L.px;
    const y1 = L.lanes[0].top - (small ? 12 : 26); const y2 = L.lanes[1].ground;
    const q = L.lanes[0];
    for (const [a1, a2] of [[y1, q.ground], [q.ground + q.rule, y2]]) { // not over the numbers of the upper rule
      ctx.fillStyle = "rgba(255,236,120,.5)"; ctx.fillRect(x1, a1, x2 - x1, a2 - a1);
      ctx.setLineDash([5, 4]); for (const x of [x1, x2]) line(ctx, [[x, a1], [x, a2]], "#b8371f", small ? 1.4 : 2.4); ctx.setLineDash([]);
    }
    plate(ctx, `hơn nhau ${text(hi - lo)} m`, (x1 + x2) / 2, L.lanes[1].y + L.lanes[1].h + (small ? 8 : 16), small ? 12 : 19, { fill: "#d8392c", color: "#fff", lo: 6, hi: S.w - 8, weight: 800 });
  }
  const d = s._drag;
  if (d?.kind === "stick") { const w = PIECES[d.piece].unit * L.px; const h = small ? 15 : 28; ctx.save(); ctx.shadowColor = "rgba(20,30,10,.4)"; ctx.shadowBlur = 9; ctx.shadowOffsetY = 6; bamboo(ctx, d.x - w / 2, d.y - h - (small ? 12 : 4), w, h, d.piece === "c" ? 1 : 0); ctx.restore(); }
}

// ---------- scene 4: ten make one ----------

/** One glazed tile, a bar of ten, a slab of a hundred: all of the same clay, at one scale. */
function clay(ctx, r, cols, rows, hot = false) {
  if (r.w <= 0 || r.h <= 0) return;
  const pic = sprite(`clay-${cols}x${rows}`, r.w, r.h, (c, w, h) => {
    const t = w / cols;
    c.fillStyle = "#8d4a22"; box(c, 0, 0, w, h, t * 0.12); c.fill();
    for (let i = 0; i < cols; i++) for (let j = 0; j < rows; j++) {
      const x = i * t; const y = j * t; const pad = Math.max(0.35, t * 0.035);
      c.fillStyle = slope(c, x, y, x + t, y + t, "#f6a55c", "#e27a35", "#c75f22"); box(c, x + pad, y + pad, t - 2 * pad, t - 2 * pad, t * 0.14); c.fill();
      if (t > 8) { c.save(); c.translate(x + t / 2, y + t / 2); for (let k = 0; k < 4; k++) { c.rotate(Math.PI / 2); blob(c, t * 0.17, 0, t * 0.13, t * 0.075, "rgba(255,240,205,.72)"); } blob(c, 0, 0, t * 0.06, t * 0.06, "#8d2f16"); c.restore(); }
      if (t > 12) line(c, [[x + t * 0.16, y + t * 0.14], [x + t * 0.6, y + t * 0.14]], "rgba(255,255,255,.35)", t * 0.05);
    }
    c.strokeStyle = "#7b3a14"; c.lineWidth = Math.max(1, t * 0.09); box(c, c.lineWidth / 2, c.lineWidth / 2, w - c.lineWidth, h - c.lineWidth, t * 0.14); c.stroke();
  });
  ctx.drawImage(pic, r.x, r.y, r.w, r.h);
  if (hot) { ctx.strokeStyle = "#fff6bd"; ctx.lineWidth = 3; box(ctx, r.x, r.y, r.w, r.h, 3); ctx.stroke(); }
}

/** A digit card. */
function card(ctx, r, t, { color = INK, bg = ["#fffef6", "#efe6cc"], edge = "#a98f5b", dim = false, hot = false, lift = 0 } = {}) {
  ctx.save(); ctx.translate(0, -lift);
  if (dim) ctx.globalAlpha *= 0.42;
  const q = Math.min(r.w, r.h);
  ctx.fillStyle = "rgba(20,40,20,.32)"; box(ctx, r.x + 1, r.y + q * 0.07 + lift, r.w, r.h, q * 0.18); ctx.fill();
  ctx.fillStyle = slope(ctx, 0, r.y, 0, r.y + r.h, ...bg); box(ctx, r.x, r.y, r.w, r.h, q * 0.18); ctx.fill(); ctx.strokeStyle = hot ? "#e0a21b" : edge; ctx.lineWidth = hot ? 3 : Math.max(1, q * 0.03); ctx.stroke();
  write(ctx, t, r.x + r.w / 2, r.y + r.h * 0.53, Math.min(r.h * 0.74, (r.w * 1.18) / Math.max(1, t.length * 0.72)), color, { weight: 800 });
  ctx.restore();
}
/** The comma: a little red tadpole, with eyes when it can be moved. */
function commaMark(ctx, x, y, size, alive = false, t = 0) {
  ctx.save(); ctx.translate(x, y); ctx.scale(size / 40, size / 40);
  if (alive) ctx.rotate(0.06 * Math.sin(t * 4));
  ctx.beginPath(); ctx.arc(0, -10, 10, Math.PI * 0.72, Math.PI * 2.12); ctx.quadraticCurveTo(12, 8, -7, 18); ctx.quadraticCurveTo(-9, 18, -8, 15); ctx.quadraticCurveTo(0, 8, -2, 0); ctx.closePath();
  ctx.fillStyle = "#d8291c"; ctx.fill(); ctx.strokeStyle = "#fff8ec"; ctx.lineWidth = 2.4; ctx.stroke();
  if (alive) for (const k of [-4, 4]) { blob(ctx, k, -12, 3.6, 4, "#fff"); blob(ctx, k + 0.7, -11.4, 1.8, 2.2, "#22130f"); }
  ctx.restore();
}

function drawTen(ctx, s, g, L) {
  const { small, S } = g;
  const { A, t } = L;
  const trays = [["u", L.u, "đơn vị"], ["d", L.d, "phần mười"], ["c", L.c, "phần trăm"]];
  const fly = s._fly && s._t - s._fly.t0 < 0.75 ? s._fly : null;
  const drag = s._drag;
  // before the last pieces are in, the cards count what lies there
  for (const [k, r, name] of trays) {
    const full = s[k] === 10;
    const over = drag && ((drag.kind === "piece" && inside(r, drag, small ? 6 : 14)) || (drag.kind === "ten" && ((drag.which === "c" && k === "d") || (drag.which === "d" && k === "u"))));
    ctx.fillStyle = "rgba(20,35,25,.3)"; const e = small ? 3 : 5; box(ctx, r.x - e, r.y - e + 2, r.w + 2 * e, r.h + 2 * e + 2, small ? 6 : 14); ctx.fill();
    ctx.fillStyle = slope(ctx, 0, r.y, 0, r.y + r.h, "#dfd8c4", "#bdb399"); box(ctx, r.x - e, r.y - e, r.w + 2 * e, r.h + 2 * e, small ? 6 : 14); ctx.fill(); ctx.strokeStyle = over ? "#fff6a8" : full ? "#d8392c" : "#8c8066"; ctx.lineWidth = over || full ? (small ? 2.4 : 3.4) : 1.6; ctx.stroke();
    // empty places, so that "how many more" can be seen
    ctx.strokeStyle = "rgba(90,75,45,.34)"; ctx.lineWidth = small ? 0.8 : 1.2;
    ctx.beginPath();
    if (k === "u") ctx.rect(r.x, r.y, A, A);
    for (let i = 0; i < 10; i++) { const q = k === "d" ? L.bar(i) : k === "c" ? L.tile(i) : null; if (q) ctx.rect(q.x, q.y, q.w, q.h); }
    ctx.stroke();
    // the digit above
    const size = small ? 27 : 60;
    const wide = Math.min(r.w, small ? 34 : 66);
    const shake = full ? Math.sin(s._t * 18) * (small ? 1 : 2.4) : 0;
    write(ctx, name, r.x + r.w / 2, L.head.y + (small ? 5 : 11), small ? 10 : 17, s.time === "night" ? "#fdf6d8" : PLACE_INK[k], { weight: 800, halo: s.time === "night" ? "rgba(10,30,30,.6)" : "rgba(255,255,240,.8)" });
    card(ctx, { x: r.x + r.w / 2 - wide / 2 + shake, y: L.head.y + (small ? 11 : 24), w: wide, h: size }, String(s[k] - (fly && ((fly.which === "c" && k === "d") || (fly.which === "d" && k === "u")) ? 1 : 0)), full ? { color: "#fff", bg: ["#e8503d", "#b92a1b"], edge: "#fff" } : { color: PLACE_INK[k] });
  }
  commaMark(ctx, (L.u.x + L.u.w + L.d.x) / 2, L.head.y + (small ? 34 : 76), small ? 24 : 50);
  // what lies on the trays; a carried ten is drawn at the finger
  const off = which => (drag?.kind === "ten" && drag.which === which && drag.moved ? { x: drag.x - drag.x0, y: drag.y - drag.y0 } : { x: 0, y: 0 });
  if (s.u) { if (!(fly?.which === "d")) clay(ctx, L.slab(), 10, 10); }
  const od = off("d");
  for (let i = 0; i < s.d - (fly?.which === "c" ? 1 : 0); i++) { const q = L.bar(i); clay(ctx, { ...q, x: q.x + od.x, y: q.y + od.y }, 1, 10, s.d === 10 && s._hover === "ten-d"); }
  const oc = off("c");
  for (let i = 0; i < s.c; i++) {
    const q = L.tile(i);
    const fall = i === s.c - 1 && roundOf(s).unit === "c" ? clamp((s._t - s._landT) / 0.3, 0, 1) : 1;
    clay(ctx, { ...q, x: q.x + oc.x, y: q.y + oc.y - (1 - backOut(fall)) * t }, 1, 1, s.c === 10 && s._hover === "ten-c");
  }
  if (fly) { // ten of them glide over and close up into one
    const u = ease(clamp((s._t - fly.t0) / 0.7, 0, 1));
    const c = fly.which === "c";
    const end = c ? L.bar(s.d - 1) : L.slab();
    const x0 = fly.x || (c ? L.tile(0).x : L.d.x); const y0 = fly.y || L.d.y;
    const x = lerp(x0, end.x, u); const y = lerp(y0, end.y, u) - Math.sin(u * Math.PI) * A * 0.12;
    clay(ctx, { x, y, w: end.w, h: end.h }, c ? 1 : 10, 10, true);
  }
  // pieces that wait
  const spare = s.left - (drag?.kind === "piece" ? 1 : 0);
  const wait = { x: L.wait.x, y: L.wait.y, w: L.wait.w, h: L.wait.h };
  const unit = roundOf(s).unit;
  if (s.left) write(ctx, "lát thêm", wait.x + wait.w / 2, wait.y - (small ? 5 : 14), small ? 10 : 16, s.time === "night" ? "#fdf6d8" : INK, { halo: s.time === "night" ? "rgba(10,30,30,.6)" : "rgba(255,255,240,.8)" });
  for (let i = 0; i < spare; i++) clay(ctx, L.spare(i), 1, unit === "d" ? 10 : 1, s._hover === "spare" && i === spare - 1);
  if (drag?.kind === "piece") { const h = unit === "d" ? A : t; ctx.save(); ctx.shadowColor = "rgba(20,30,10,.45)"; ctx.shadowBlur = 9; ctx.shadowOffsetY = 6; clay(ctx, { x: drag.x - t / 2, y: drag.y - h / 2 - (small ? 14 : 6), w: t, h }, 1, unit === "d" ? 10 : 1); ctx.restore(); }
  if (!small) { const mood = s.step === "done" ? "happy" : "calm"; snail(ctx, s, 0, L.u.x + 52, L.u.y - 5, 92, { mood }); snail(ctx, s, 1, L.d.x + L.d.w - 52, L.d.y - 5, 84, { mood, back: true }); }
  // what the pieces are worth
  const names = [["u", "1 tấm = 1"], ["d", "1 thanh = 0,1"], ["c", "1 ô = 0,01"]];
  for (const [k, name] of names) { const r = L[k]; write(ctx, name, r.x + r.w / 2, r.y + r.h + (small ? 12 : 22), small ? 9.5 : 15.5, "#fffef0", { halo: "rgba(25,60,35,.75)", max: r.w + 16 }); }
}

// ---------- scene 5: where does the zero stand ----------

const SLOT = ["đơn vị", "phần mười", "phần trăm", "phần nghìn"];

function drawZero(ctx, s, g, L) {
  const { small, S } = g;
  const d = s._drag;
  const held = d?.kind === "card";
  const spareCard = s.round < 3 && s.cards === roundOf(s).from;
  // the row the cards lie on
  ctx.fillStyle = "rgba(20,40,25,.28)"; box(ctx, L.row.x, L.row.y + 4, L.row.w, L.row.h, 14); ctx.fill();
  ctx.fillStyle = "rgba(255,252,236,.72)"; box(ctx, L.row.x, L.row.y, L.row.w, L.row.h, 14); ctx.fill(); ctx.strokeStyle = held && d.from == null ? "#e0a21b" : "rgba(120,100,50,.45)"; ctx.lineWidth = 2; ctx.stroke();
  const gapAt = held && d.from == null && inside(L.row, d, small ? 16 : 30) ? insertAt(s, L, d) : -1;
  for (let i = 0; i < 4; i++) {
    const r = L.at(i);
    ctx.setLineDash([5, 5]); ctx.strokeStyle = "rgba(90,80,45,.4)"; ctx.lineWidth = 1.4; box(ctx, r.x, r.y, r.w, r.h, 8); ctx.stroke(); ctx.setLineDash([]);
    write(ctx, SLOT[i], r.x + r.w / 2, r.y + r.h + (small ? 15 : 24), small ? 9.5 : 16, Object.values(PLACE_INK)[i], { weight: 800, max: L.pitch - 1, halo: "rgba(255,255,240,.85)" });
  }
  const shake = s.told === "whole" ? clamp(1 - (s._t - s._shakeT) / 0.6, 0, 1) * Math.sin(s._t * 38) * 6 : 0;
  const zero = { color: "#8a4b00", bg: ["#fff3cf", "#f3cf7c"], edge: "#b07a1d" };
  if (!(held && d.from === "whole")) card(ctx, { ...L.at(0), x: L.at(0).x + shake }, "0", s.round === 3 ? { ...zero, hot: s._hover === "card-whole" } : {});
  [...s.cards].forEach((ch, i) => {
    if (held && d.from === i) return;
    const slot = i + 1 + (gapAt >= 0 && i >= gapAt ? 1 : 0);
    const r = L.at(Math.min(3, slot));
    const x = to(s, `card-${s.cards.length}-${i}`, r.x, 14);
    const mine = ch === "0";
    card(ctx, { ...r, x }, ch, mine ? { ...zero, hot: s._hover === `card-${i}` } : { color: "#fff", bg: ["#3f8f5c", "#22633a"], edge: "#174a2a" });
  });
  commaMark(ctx, L.comma.x, L.comma.y - (small ? 6 : 12), small ? 26 : 52);
  if (spareCard && !held) {
    card(ctx, L.spare, "0", { ...zero, hot: s._hover === "spare", lift: s.step === "act" ? Math.abs(Math.sin(s._t * 2.6)) * (small ? 2 : 5) : 0, dim: s.step !== "act" });
    write(ctx, "thẻ 0", L.spare.x + L.spare.w / 2, L.spare.y + L.spare.h + (small ? 15 : 24), small ? 10 : 16, INK, { halo: "rgba(255,255,240,.85)" });
  }
  // the snail stands where the number is
  const r = L.rule;
  const labels = Array.from({ length: 11 }, (_, i) => text(i * 100));
  rule(ctx, r, labels, { small, fine: 10 });
  const from = Number(roundOf(s).from.padEnd(3, "0"));
  const v = cardsValue(s);
  const at = to(s, "snail", r.x + (v / ONE) * r.w, 5);
  const home = r.x + (from / ONE) * r.w;
  const size = small ? 46 : 112;
  if (v !== from) { snail(ctx, s, 0, home, r.y, size, { ghost: 0.35 }); blob(ctx, home, r.y + 1, small ? 3 : 5, small ? 3 : 5, "rgba(90,60,30,.55)"); }
  const go = r.x + (v / ONE) * r.w - at;
  snail(ctx, s, 0, at, r.y, size, { crawl: Math.abs(go) > 2 ? s._t * 20 : 0, back: go < -2, mood: s.step === "done" ? "happy" : s.told === "whole" ? "sad" : "calm" });
  line(ctx, [[at, r.y + r.h * 0.4], [at, r.y]], "#d8291c", small ? 2.4 : 4); blob(ctx, at, r.y + 1, small ? 3.4 : 6, small ? 3.4 : 6, "#d8291c");
  if (s.step === "done") { // the two numbers as lengths, on the scale of the rule below
    const y0 = L.row.y + L.row.h + (small ? 22 : 46); const room = r.y - size * 0.72 - y0; const h = Math.min(small ? 12 : 26, room * 0.36);
    [roundOf(s).from, roundOf(s).to].forEach((cards, i) => {
      const y = y0 + i * (h + room * 0.12); const n = Number(cards); const u = 10 ** (3 - cards.length); const w = u * (r.w / ONE);
      for (let k = 0; k < n; k++) if (w > 1.5) bamboo(ctx, r.x + k * w, y, w - (w > 20 ? 1 : 0.5), h, cards.length === 1 ? 0 : 1 + (k % 2));
      if (w <= 1.5) bamboo(ctx, r.x, y, n * w, h, 1);
      const name = `0,${cards} m = ${n} ${{ 100: "khúc", 10: "mẩu", 1: "lát" }[u]} ${text(u)} m`;
      write(ctx, name, r.x + n * w + (small ? 6 : 12), y + h / 2, small ? 10.5 : 18, INK, { align: "left", halo: "rgba(255,255,240,.85)" });
    });
  }
  if (held) { ctx.save(); ctx.shadowColor = "rgba(20,30,10,.45)"; ctx.shadowBlur = 10; ctx.shadowOffsetY = 7; card(ctx, { x: d.x - L.cw / 2, y: d.y - L.ch / 2 - (small ? 12 : 4), w: L.cw, h: L.ch }, "0", zero); ctx.restore(); }
}
/** Where a zero card dropped at p goes: 0 is right after the comma. */
function insertAt(s, L, p) { let k = 0; for (let i = 0; i < s.cards.length; i++) if (p.x > L.at(i + 1).x + L.cw / 2) k = i + 1; return k; }

// ---------- scene 6: the comma has slipped ----------

/** Pictures one unit high (or long), foot on y = 0, to be scaled to their size in metres. */
function girlArt(c) {
  const skin = "#f6cba2";
  for (const x of [-0.055, 0.055]) { box(c, x - 0.03, -0.24, 0.06, 0.2, 0.03); c.fillStyle = skin; c.fill(); box(c, x - 0.045, -0.055, 0.1, 0.055, 0.025); c.fillStyle = "#d8392c"; c.fill(); }
  line(c, [[-0.1, -0.56], [-0.19, -0.42]], skin, 0.045); line(c, [[0.1, -0.56], [0.2, -0.66]], skin, 0.045);
  c.beginPath(); c.moveTo(-0.09, -0.62); c.lineTo(0.09, -0.62); c.lineTo(0.17, -0.22); c.quadraticCurveTo(0, -0.18, -0.17, -0.22); c.closePath(); c.fillStyle = slope(c, 0, -0.62, 0, -0.2, "#ffd34d", "#f29d2b"); c.fill();
  for (const [x, y] of [[-0.07, -0.33], [0.05, -0.4], [0.08, -0.27], [-0.03, -0.47]]) blob(c, x, y, 0.014, 0.014, "#fff7da");
  for (const x of [-0.17, 0.17]) { blob(c, x, -0.74, 0.045, 0.075, "#3b2418"); blob(c, x * 0.86, -0.8, 0.022, 0.022, "#d8392c"); }
  blob(c, 0, -0.83, 0.15, 0.16, "#3b2418"); blob(c, 0, -0.8, 0.125, 0.125, skin);
  c.beginPath(); c.moveTo(-0.13, -0.81); c.quadraticCurveTo(-0.1, -0.95, 0.02, -0.93); c.quadraticCurveTo(0.13, -0.93, 0.13, -0.81); c.quadraticCurveTo(0.03, -0.9, -0.13, -0.81); c.fillStyle = "#3b2418"; c.fill();
  for (const x of [-0.045, 0.05]) { blob(c, x, -0.795, 0.015, 0.02, "#2b1a12"); blob(c, x + 0.005, -0.802, 0.005, 0.006, "#fff"); }
  for (const x of [-0.08, 0.085]) blob(c, x, -0.757, 0.02, 0.013, "rgba(240,110,100,.5)");
  c.beginPath(); c.arc(0.003, -0.765, 0.03, 0.2, Math.PI - 0.2); c.strokeStyle = "#a5482e"; c.lineWidth = 0.011; c.stroke();
}
function flowerArt(c) {
  line(c, [[0, 0], [0.012, -0.4], [0, -0.84]], "#4c8f35", 0.03);
  for (const [y, k] of [[-0.25, 1], [-0.4, -1], [-0.55, 1]]) { c.beginPath(); c.moveTo(0, y); c.quadraticCurveTo(k * 0.1, y - 0.12, k * 0.22, y - 0.04); c.quadraticCurveTo(k * 0.12, y + 0.05, 0, y); c.fillStyle = "#5fa83f"; c.fill(); }
  c.save(); c.translate(0, -0.85); for (let i = 0; i < 16; i++) { c.save(); c.rotate((i * TAU) / 16); blob(c, 0.108, 0, 0.045, 0.02, i % 2 ? "#ffc928" : "#f6ab17"); c.restore(); } blob(c, 0, 0, 0.082, 0.082, slope(c, -0.06, -0.06, 0.06, 0.06, "#8d5a28", "#4f2d10"));
  for (const x of [-0.025, 0.028]) blob(c, x, -0.012, 0.01, 0.013, "#fff"), blob(c, x + 0.002, -0.01, 0.005, 0.008, "#22130f"); c.beginPath(); c.arc(0, 0.01, 0.024, 0.2, Math.PI - 0.2); c.strokeStyle = "#ffe0a8"; c.lineWidth = 0.008; c.stroke(); c.restore();
}
function pencilArt(c) {
  box(c, -0.024, -0.86, 0.048, 0.86, 0.006); c.fillStyle = slope(c, -0.024, 0, 0.024, 0, "#ffd75a", "#e0951d"); c.fill(); box(c, -0.024, -0.06, 0.048, 0.06, 0.012); c.fillStyle = "#ee7f86"; c.fill(); c.fillStyle = "#c9d2d8"; c.fillRect(-0.024, -0.09, 0.048, 0.035);
  c.beginPath(); c.moveTo(-0.024, -0.86); c.lineTo(0.024, -0.86); c.lineTo(0, -1); c.closePath(); c.fillStyle = "#f7dcb0"; c.fill(); c.beginPath(); c.moveTo(-0.009, -0.95); c.lineTo(0.009, -0.95); c.lineTo(0, -1); c.closePath(); c.fillStyle = "#333"; c.fill();
}
/** One unit long, 0.62 high. */
function catArt(c) {
  const f = "#8d93a5"; const d = "#666c80";
  c.beginPath(); c.moveTo(-0.38, -0.2); c.quadraticCurveTo(-0.55, -0.34, -0.45, -0.55); c.strokeStyle = d; c.lineWidth = 0.065; c.lineCap = "round"; c.stroke();
  for (const x of [-0.3, -0.18, 0.12, 0.24]) line(c, [[x, -0.2], [x, -0.03]], x > 0 ? f : d, 0.08);
  blob(c, -0.03, -0.29, 0.36, 0.155, f); for (const x of [-0.2, -0.08, 0.04]) line(c, [[x, -0.43], [x + 0.02, -0.33]], d, 0.028);
  c.beginPath(); c.moveTo(0.2, -0.54); c.lineTo(0.23, -0.68); c.lineTo(0.32, -0.58); c.lineTo(0.4, -0.68); c.lineTo(0.46, -0.53); c.closePath(); c.fillStyle = f; c.fill();
  blob(c, 0.33, -0.47, 0.155, 0.135, f); for (const x of [0.28, 0.4]) { blob(c, x, -0.49, 0.026, 0.032, "#f4ec8a"); blob(c, x + 0.004, -0.488, 0.01, 0.024, "#1d1d22"); } blob(c, 0.345, -0.435, 0.014, 0.01, "#ee8f95");
}
/** Height 1 is `floors` storeys of 3.3 m; width in the same unit. */
function houseArt(c, floors, wide, wall, hue) {
  const f = 1 / floors;
  c.fillStyle = slope(c, 0, 0, wide, 0, wall, hue); c.fillRect(0, -1, wide, 1);
  c.fillStyle = "rgba(60,40,30,.22)"; for (let i = 1; i < floors; i++) c.fillRect(0, -i * f - f * 0.03, wide, f * 0.06);
  const n = Math.max(2, Math.round(wide / (f * 0.95)));
  for (let i = 0; i < floors; i++) for (let j = 0; j < n; j++) {
    if (!i && !j) continue;
    const w = wide / n; c.fillStyle = "#fdf6e6"; c.fillRect(j * w + w * 0.22, -i * f - f * 0.78, w * 0.56, f * 0.48); c.fillStyle = "#79b7d6"; c.fillRect(j * w + w * 0.27, -i * f - f * 0.74, w * 0.46, f * 0.4); c.fillStyle = "rgba(255,255,255,.5)"; c.fillRect(j * w + w * 0.3, -i * f - f * 0.72, w * 0.1, f * 0.36);
  }
  c.fillStyle = "#b8442c"; c.fillRect(-0.02 * wide, -1 - f * 0.09, wide * 1.04, f * 0.12);
}
function doorArt(c) { c.fillStyle = "#6d3a1a"; c.fillRect(-0.23, -1.03, 0.46, 1.03); c.fillStyle = slope(c, -0.2, 0, 0.2, 0, "#2f8f86", "#1f6a66"); c.fillRect(-0.2, -1, 0.4, 1); c.fillStyle = "rgba(255,255,255,.2)"; for (const y of [-0.92, -0.46]) for (const x of [-0.16, 0.02]) c.fillRect(x, y, 0.14, 0.38); blob(c, 0.155, -0.48, 0.018, 0.018, "#ffd75a"); }
function carArt(c) { // one unit long
  c.beginPath(); c.moveTo(-0.5, -0.1); c.lineTo(-0.49, -0.23); c.quadraticCurveTo(-0.36, -0.26, -0.28, -0.27); c.quadraticCurveTo(-0.16, -0.4, 0.04, -0.4); c.quadraticCurveTo(0.2, -0.4, 0.3, -0.26); c.quadraticCurveTo(0.48, -0.24, 0.5, -0.1); c.closePath(); c.fillStyle = slope(c, 0, -0.4, 0, -0.1, "#f0634f", "#b92a1b"); c.fill();
  c.beginPath(); c.moveTo(-0.23, -0.27); c.quadraticCurveTo(-0.14, -0.365, -0.02, -0.365); c.lineTo(-0.02, -0.27); c.closePath(); c.moveTo(0.02, -0.365); c.quadraticCurveTo(0.16, -0.365, 0.24, -0.27); c.lineTo(0.02, -0.27); c.closePath(); c.fillStyle = "#cfeaf6"; c.fill();
  for (const x of [-0.29, 0.3]) { blob(c, x, -0.08, 0.08, 0.08, "#2b2b33"); blob(c, x, -0.08, 0.036, 0.036, "#d6dbe2"); }
}
function busArt(c) { // one unit long
  box(c, -0.49, -0.27, 0.98, 0.23, 0.02); c.fillStyle = slope(c, 0, -0.27, 0, -0.04, "#ffd44f", "#eda21f"); c.fill(); for (let i = 0; i < 8; i++) { c.fillStyle = "#bfe3f1"; c.fillRect(-0.46 + i * 0.115, -0.235, 0.095, 0.085); }
  for (const x of [-0.33, 0.31]) { blob(c, x, -0.04, 0.04, 0.04, "#2b2b33"); blob(c, x, -0.04, 0.018, 0.018, "#d6dbe2"); }
}
function beanArt(c) { blob(c, 0, -0.33, 0.5, 0.33, slope(c, -0.3, -0.6, 0.3, 0, "#a8d86a", "#5b9a34")); blob(c, -0.12, -0.45, 0.16, 0.07, "rgba(255,255,255,.55)"); }

/** Things of known size to compare with: w and h in metres; side 1 is to the right of the measured thing. */
const REFS = {
  girl: [
    { side: -1, name: "mèo", w: 0.42, h: 0.26, size: 0.42, art: catArt }, { side: -1, name: "bút chì", w: 0.03, h: 0.175, size: 0.175, art: pencilArt },
    { side: 1, name: "cửa cao 2 m", w: 0.95, h: 2, size: 2, art: doorArt, on: 1, label: 2 }, { side: 1, name: "nhà 4 tầng", w: 8, h: 13.2, size: 13.2, art: c => houseArt(c, 4, 8 / 13.2, "#ffe3ae", "#f3c277"), left: true }, { side: 1, name: "tòa nhà 40 tầng", w: 34, h: 132, size: 132, art: c => houseArt(c, 40, 34 / 132, "#cfe0ea", "#9fbccd"), left: true },
  ],
  flower: [
    { side: -1, name: "bút chì", w: 0.03, h: 0.175, size: 0.175, art: pencilArt }, { side: -1, name: "bé Mi", w: 0.5, h: 1.35, size: 1.35, art: girlArt },
    { side: 1, name: "cửa cao 2 m", w: 0.95, h: 2, size: 2, art: doorArt, on: 1, label: 2 }, { side: 1, name: "nhà 4 tầng", w: 8, h: 13.2, size: 13.2, art: c => houseArt(c, 4, 8 / 13.2, "#ffe3ae", "#f3c277"), left: true }, { side: 1, name: "tòa nhà 50 tầng", w: 40, h: 165, size: 165, art: c => houseArt(c, 50, 40 / 165, "#cfe0ea", "#9fbccd"), left: true },
  ],
  snail: [
    { side: -1, name: "hạt đậu", w: 0.01, h: 0.0066, size: 0.01, art: beanArt }, { side: -1, name: "bút chì", w: 0.03, h: 0.175, size: 0.175, art: pencilArt }, { side: -1, name: "bé Mi", w: 0.5, h: 1.35, size: 1.35, art: girlArt },
    { side: 1, name: "mèo", w: 0.42, h: 0.26, size: 0.42, art: catArt }, { side: 1, name: "ô tô", w: 4, h: 1.6, size: 4, art: carArt }, { side: 1, name: "ba xe buýt", w: 36.5, h: 3.2, size: 12, art: c => { for (const x of [-1.01, 0, 1.01]) { c.save(); c.translate(x, 0); busArt(c); c.restore(); } } },
  ],
};
const HALF = { girl: 0.21, flower: 0.22, snail: 0.5 }; // half the width of the thing, in its own size
const HIGH = { girl: 1, flower: 1, snail: 0.72 };

function drawComma(ctx, s, g, L) {
  const { small } = g;
  const { world: W, book: B } = L;
  const r = roundOf(s);
  const p = LOOK[s.time];
  const guess = s.step === "guess";
  const ground = W.y + W.h * (small ? (r.thing === "snail" ? 0.8 : 0.86) : r.thing === "snail" ? 0.83 : 0.88);
  const tall = ground - W.y - (small ? 12 : 26);
  // everything here is in metres; the camera steps back until the thing fits
  const wantSize = guess ? { girl: 1.35, flower: 1.35, snail: 0.35 }[r.thing] : commaValue(s) / ONE;
  const size = Math.exp(to(s, "size", Math.log(wantSize), 5));
  const viewH = Math.max(size * HIGH[r.thing] * (r.thing === "snail" ? 1.7 : 1.16), r.thing === "snail" ? 0.03 : 0.19);
  const px = tall / Math.exp(to(s, "cam", Math.log(guess && r.thing !== "snail" ? 2.35 : viewH), 5));
  const cx = W.w * (small ? 0.42 : 0.44);
  ctx.save(); ctx.beginPath(); ctx.rect(W.x, W.y, W.w, W.h); ctx.clip();
  ctx.fillStyle = slope(ctx, 0, W.y, 0, ground, ...(p.day ? ["#bfe6f5", "#eaf6dc"] : ["#16244a", "#2d5a72"])); ctx.fillRect(W.x, W.y, W.w, W.h);
  blob(ctx, W.w * 0.1, W.y + W.h * 0.2, small ? 11 : 30, small ? 11 : 30, p.day ? "#fff1a8" : "#f2f4d6");
  for (let i = 0; i < 4; i++) { const x = ((rnd(i, 31) + s._t * 0.004) % 1.2) * W.w; const y = W.y + W.h * (0.12 + 0.3 * rnd(i, 32)); const z = (small ? 9 : 24) * (0.7 + rnd(i, 33) * 0.6); for (const [a, b] of [[-1, 1], [0, 1.4], [1.2, 1]]) blob(ctx, x + a * z, y - (b - 1) * z * 0.5, z * b, z * b * 0.62, p.day ? "rgba(255,255,255,.8)" : "rgba(200,220,240,.18)"); }
  ctx.fillStyle = slope(ctx, 0, ground, 0, W.y + W.h, ...p.moss); ctx.fillRect(W.x, ground, W.w, W.h);
  // tufts of grass 5 cm high stand every 13 cm: they show how near we are
  if (0.05 * px > 2.2) { const from = Math.floor(-cx / px / 0.13); const upto = Math.min(from + 90, Math.ceil((W.w - cx) / px / 0.13)); for (let i = from; i <= upto; i++) { const x = cx + (i + rnd(i, 41) * 0.6) * 0.13 * px; const q = 0.05 * px * (0.6 + 0.5 * rnd(i, 42)); for (const a of [-0.4, 0, 0.45]) line(ctx, [[x, ground + 1], [x + a * q, ground - q * (a ? 0.72 : 1)]], p.near, clamp(q * 0.13, 1, 16)); } }
  const edge = { "-1": -HALF[r.thing] * size, 1: HALF[r.thing] * size };
  const air = 0.09 * tall / px;
  const names = [];
  for (const q of REFS[r.thing]) {
    const door = q.on ? edge[q.side] : 0;
    const x = q.left ? (q.behind = edge[q.side] + air) : edge[q.side] + q.side * (air + q.w / 2);
    if (q.on) edge.door = door; // the door belongs to the house behind it
    if (q.name === "nhà 4 tầng") { const d = REFS[r.thing].find(o => o.on); const xh = edge.door + air - 0.35; draw(q, xh); paintDoor(d, edge.door + air + d.w / 2); edge[1] = xh + q.w; continue; }
    if (q.on) continue;
    draw(q, x);
    edge[q.side] = q.left ? x + q.w : x + (q.side * q.w) / 2;
  }
  function draw(q, x) {
    const X = cx + x * px; const w = q.w * px; const h = q.h * px;
    const left = q.left ? X : X - w / 2;
    if (h < 3.5 || left > W.w || left + w < 0 || h > 60 * W.h) return;
    ctx.save(); ctx.translate(X, ground); const k = (q.h === q.size ? q.h : q.size) * px; ctx.scale(k, k); q.art(ctx); ctx.restore();
    names.push({ name: q.name, x: clamp(left + w / 2, 0, W.w), lo: left, hi: left + w, size: q.size });
  }
  function paintDoor(q, x) {
    const h = q.h * px; if (h < 7) return;
    ctx.save(); ctx.translate(cx + x * px, ground); ctx.scale(h, h); q.art(ctx); ctx.restore();
    if (cx + (x - q.w / 2) * px < W.w) names.push({ name: q.name, x: cx + x * px, lo: cx + (x - q.w / 2) * px, hi: cx + (x + q.w / 2) * px, size: q.size });
  }
  // the thing itself
  if (guess) {
    const y = ground - tall * 0.42; const z = tall * 0.3;
    for (const [a, b, c] of [[-0.7, 0.2, 0.62], [0.72, 0.16, 0.66], [0, -0.25, 0.85], [0, 0.35, 0.8]]) blob(ctx, cx + a * z, y + b * z + Math.sin(s._t * 2) * 2, c * z, c * z * 0.86, "rgba(255,255,255,.93)");
    write(ctx, "?", cx, y + 2, z * 0.95, "#d8392c", { weight: 800 });
    plate(ctx, r.who, cx, ground - tall * 0.06, small ? 11 : 18, { fill: "#fff8e2" });
  } else {
    const shake = clamp(1 - (s._t - s._shakeT) / 0.5, 0, 1) * Math.sin(s._t * 40) * (small ? 3 : 7);
    const hop = s.step === "done" ? -Math.abs(Math.sin((s._t - s._stepT) * 5)) * clamp(2.2 - (s._t - s._stepT), 0, 1) * tall * 0.05 : 0;
    if (r.thing === "snail") snail(ctx, s, 0, cx + shake, ground + hop, size * px, { live: true, mood: s.step === "done" ? "happy" : "calm" });
    else { ctx.save(); ctx.translate(cx + shake, ground + hop); ctx.scale(size * px, size * px); (r.thing === "girl" ? girlArt : flowerArt)(ctx); ctx.restore(); }
    // a measuring line beside it
    const t = small ? 11.5 : 20;
    if (r.thing === "snail") { const y = ground + (small ? 6 : 12); const x1 = cx - (size * px) / 2; const x2 = cx + (size * px) / 2; line(ctx, [[x1, y], [x2, y]], "#fff", small ? 2 : 3.4); for (const x of [x1, x2]) line(ctx, [[x, y - 4], [x, y + 4]], "#fff", small ? 2 : 3.4); }
    else { const x = cx - HALF[r.thing] * size * px - (small ? 5 : 12); line(ctx, [[x, ground], [x, ground - size * px]], "#d8291c", small ? 2 : 3.4); for (const y of [ground, ground - size * px]) line(ctx, [[x - 4, y], [x + 4, y]], "#d8291c", small ? 2 : 3.4); }
    const size1 = `${r.how} ${commaText(s)} m`;
    if (r.thing === "snail") plate(ctx, size1, cx, ground - size * px * 0.72 - (small ? 12 : 26), t, { fill: "#d8291c", color: "#fff", weight: 800 });
    else plate(ctx, size1, cx - HALF[r.thing] * size * px - (small ? 5 : 12), Math.max(W.y + t, ground - size * px - (small ? 10 : 19)), t, { fill: "#d8291c", color: "#fff", lo: 4, weight: 800 });
  }
  // names of the things around, on the ground, never over each other
  let taken = -1e9;
  const z = small ? 10 : 15;
  const y = ground + (W.y + W.h - ground) * 0.55;
  for (const n of names.sort((a, b) => a.x - b.x)) {
    const w = widthOf(ctx, n.name, z) + z * 1.1;
    const seen = Math.min(W.w, n.hi) - Math.max(0, n.lo);
    if (seen < Math.min(small ? 14 : 34, (n.hi - n.lo) * 0.6)) continue;
    const x = clamp(n.x, w / 2 + 3, W.w - w / 2 - 3);
    if (x - w / 2 < taken + 4 || x < n.lo - w || x > n.hi + w) continue;
    plate(ctx, n.name, x, y + (r.thing === "snail" && !guess ? (small ? 4 : 10) : 0), z, { fill: "rgba(255,253,240,.94)" });
    taken = x + w / 2;
  }
  ctx.restore();

  // the notebook with the digits
  ctx.fillStyle = "#7b4a24"; ctx.fillRect(B.x, B.y, B.w, B.h + 2);
  const m = small ? 8 : 90;
  ctx.fillStyle = "rgba(30,15,5,.4)"; box(ctx, m, B.y + 7, B.w - 2 * m, B.h - 8, 8); ctx.fill(); ctx.fillStyle = "#fffdf3"; box(ctx, m, B.y + 4, B.w - 2 * m, B.h - 9, 8); ctx.fill();
  ctx.strokeStyle = "rgba(90,140,200,.25)"; ctx.lineWidth = 1; for (let q = B.y + 18; q < B.y + B.h - 10; q += small ? 11 : 20) { ctx.beginPath(); ctx.moveTo(m + 4, q); ctx.lineTo(B.w - m - 4, q); ctx.stroke(); }
  line(ctx, [[m + (small ? 12 : 26), B.y + 6], [m + (small ? 12 : 26), B.y + B.h - 8]], "rgba(216,60,50,.45)", 1.4);
  const drag = s._drag?.kind === "comma" ? s._drag : null;
  [...r.digits].forEach((ch, i) => {
    const lead = i < s.comma - 1 && /^0*$/.test(r.digits.slice(0, i + 1)); // zeros nobody writes
    const places = PLACES[i - s.comma + 1]; // the place this digit stands on now
    const q = L.at(i);
    card(ctx, { ...q, h: q.h - (small ? 9 : 18) }, ch, { dim: lead, color: places && !lead ? PLACE_INK[places.key] : INK });
    if (!lead) write(ctx, i < s.comma ? ["đơn vị", "chục", "trăm", "nghìn"][s.comma - 1 - i] : places.name, q.x + q.w / 2, q.y + q.h - (small ? 3 : 6), small ? 8.5 : 14, SOFT, { max: q.w + (small ? 16 : 32) });
  });
  write(ctx, "m", L.unitX + (small ? 2 : 6), L.y + L.ch * 0.42, small ? 24 : 46, INK, { align: "left", weight: 800 });
  for (let i = 1; i <= 4; i++) if (i !== s.comma) blob(ctx, L.gapX(i), L.y + L.ch * (small ? 0.66 : 0.68), small ? 3 : 6, small ? 3 : 6, "rgba(216,41,28,.28)");
  const x = drag ? clamp(drag.x, L.gapX(1) - 14, L.gapX(4) + 14) : to(s, "comma", L.gapX(s.comma), 14);
  s._v.comma = x;
  commaMark(ctx, x, L.y + L.ch * 0.66 - (drag ? (small ? 9 : 14) : 0), (small ? 32 : 62) * (s._hover === "comma" || drag ? 1.14 : 1), !guess, s._t);
}

// ---------- the free part ----------

function drawFree(ctx, s, g, L) {
  const { small, S } = g;
  const d = digits(s.v);
  PLACES.forEach((p, i) => { // four wheels of an odometer
    const r = L.at(i);
    write(ctx, p.name, r.x + r.w / 2, r.y - (small ? 7 : 15), small ? 10.5 : 18, s.time === "night" ? "#fdf6d8" : PLACE_INK[p.key], { weight: 800, halo: s.time === "night" ? "rgba(10,30,30,.6)" : "rgba(255,255,240,.85)" });
    ctx.fillStyle = "rgba(20,35,20,.35)"; box(ctx, r.x + 1, r.y + 4, r.w, r.h, small ? 9 : 16); ctx.fill(); ctx.fillStyle = "#4a3722"; box(ctx, r.x, r.y, r.w, r.h, small ? 9 : 16); ctx.fill();
    ctx.save(); const b = small ? 3 : 6; box(ctx, r.x + b, r.y + b, r.w - 2 * b, r.h - 2 * b, small ? 6 : 11); ctx.clip();
    ctx.fillStyle = "#fffdf2"; ctx.fillRect(r.x, r.y, r.w, r.h);
    // the wheel turns the short way round
    let now = s._v[`w${i}`] ?? d[p.key];
    const diff = ((d[p.key] - now + 5) % 10 + 10) % 10 - 5;
    now += diff * (1 - Math.exp(-12 * s._dt)); if (Math.abs(diff) < 0.002) now = d[p.key];
    s._v[`w${i}`] = now;
    const mid = r.y + r.h / 2; const step1 = r.h * 0.6;
    const base = Math.floor(now);
    for (const k of [-1, 0, 1, 2]) write(ctx, String((((base + k) % 10) + 10) % 10), r.x + r.w / 2, mid + (base + k - now) * -step1, r.h * 0.6, PLACE_INK[p.key], { weight: 800 });
    ctx.fillStyle = slope(ctx, 0, r.y, 0, r.y + r.h, "rgba(70,50,25,.62)", "rgba(70,50,25,.06)", "rgba(255,255,255,0)", "rgba(70,50,25,.06)", "rgba(70,50,25,.62)"); ctx.fillRect(r.x, r.y, r.w, r.h);
    ctx.restore();
    const live = s.step === "act";
    for (const k of [1, -1]) { const y = k > 0 ? r.y + (small ? 11 : 20) : r.y + r.h - (small ? 11 : 20); const z = small ? 6 : 11; const can = live && s.v + k * p.unit >= 0 && s.v + k * p.unit <= MAX; ctx.fillStyle = can ? (s._hover === `wheel-${i}${k}` ? "#fff6a8" : "#ffffff") : "rgba(255,255,255,.3)"; ctx.beginPath(); ctx.moveTo(r.x + r.w / 2 - z * 1.3, y + k * z * 0.5); ctx.lineTo(r.x + r.w / 2 + z * 1.3, y + k * z * 0.5); ctx.lineTo(r.x + r.w / 2, y - k * z * 0.7); ctx.closePath(); ctx.fill(); }
  });
  commaMark(ctx, L.comma.x, L.comma.y - (small ? 12 : 26), small ? 26 : 52);
  if (s.step !== "act") return drawRain(ctx, s, g, L);
  const [a, b] = L.rows;
  const whole1 = Math.floor(s.v / ONE);
  const x = to(s, "free-a", (s.v % ONE) / ONE, 10);
  const y = to(s, "free-b", (s.v % 100) / 100, 10);
  const lensX = to(s, "free-lens", d.d / 10, 12);
  beam(ctx, a.x + lensX * a.w, a.w / 10, a.y + a.h, b, b.y);
  rule(ctx, a, Array.from({ length: 11 }, (_, i) => text(whole1 * ONE + i * 100)), { small, fine: 10 });
  lensOnRule(ctx, a.x + lensX * a.w, a, small);
  const from = Math.floor(s.v / 100) * 100;
  rule(ctx, b, Array.from({ length: 11 }, (_, i) => (small && i % 5 ? null : text(from + i * 10))), { small, fine: 10 });
  plate(ctx, "Soi to 10 lần", b.x + (small ? 34 : 60), b.y - (small ? 9 : 22), small ? 9.5 : 15, { lo: b.x - (small ? 10 : 24) });
  for (const [r, u] of [[a, x], [b, y]]) { line(ctx, [[r.x + u * r.w, r.y + r.h * 0.45], [r.x + u * r.w, r.y]], "#d8291c", small ? 2.2 : 4); blob(ctx, r.x + u * r.w, r.y, small ? 3 : 6, small ? 3 : 6, "#d8291c"); }
  snail(ctx, s, 0, b.x + y * b.w, b.y, small ? 34 : 84, { crawl: s._t * 2 });
}

/** Rain: the snail runs to the nearer mushroom. */
function drawRain(ctx, s, g, L) {
  const { small, S } = g;
  const { lo, hi, home } = shelters(s);
  const n = placesFor(s.place);
  const r = L.rain;
  const top = L.below;
  ctx.fillStyle = "rgba(40,70,100,.3)"; ctx.fillRect(0, S.y, S.w, S.h);
  for (let i = 0; i < (small ? 40 : 110); i++) { const x = rnd(i, 51) * S.w; const y = S.y + ((rnd(i, 52) + s._t * (1 + rnd(i, 53) * 0.5)) % 1) * S.h; line(ctx, [[x, y], [x - 2, y + (small ? 8 : 18)]], "rgba(225,240,255,.55)", small ? 1 : 1.6); }
  const u = (s.v - lo) / s.place;
  const labels = Array.from({ length: 11 }, (_, i) => (i === 0 ? text(lo, n) : i === 10 ? text(hi, n) : null));
  rule(ctx, r, labels, { small, fine: s.place > 10 ? 10 : 0 });
  const size = Math.min(small ? 62 : 150, (r.y - top) * 0.92);
  const to1 = s.step === "done" ? (home ? 0 : round(s.v, s.place) > lo ? 1 : 0) : u;
  for (const [v, k] of [[lo, 0], [hi, 1]]) if (!home || k === 0) { const mine = s.guess === (k ? "hi" : "lo"); mushroom(ctx, r.x + k * r.w, r.y + 2, size * (s._hover === `cap-${k}` ? 1.06 : 1)); if (mine) plate(ctx, "em chọn", r.x + k * r.w, r.y - size - (small ? 3 : 8), small ? 10 : 16, { fill: "#fff8e2", lo: 4, hi: S.w - 4 }); }
  const mid = r.x + r.w / 2;
  if (!home) { ctx.setLineDash([5, 5]); line(ctx, [[mid, r.y - size * 0.8], [mid, r.y]], "#ffffff", small ? 1.4 : 2.4); ctx.setLineDash([]); plate(ctx, "chính giữa", mid, r.y - size * 0.8, small ? 10 : 15); }
  const here = r.x + u * r.w;
  blob(ctx, here, r.y, small ? 3.4 : 6, small ? 3.4 : 6, "#d8291c"); line(ctx, [[here, r.y], [here, r.y + r.h * 0.42]], "#d8291c", small ? 2.4 : 4);
  const target = r.x + clamp(to(s, "rain", to1, 2.4), 0, 1) * r.w;
  snail(ctx, s, 0, target, r.y, small ? 40 : 96, { crawl: Math.abs(target - (r.x + to1 * r.w)) > 2 ? s._t * 22 : 0, back: s.step === "done" && to1 < u, mood: s.step === "done" ? "happy" : "sad" });
  if (s.step !== "done" || !home) plate(ctx, text(s.v), here, r.y + r.h + (small ? -4 : 12), small ? 10.5 : 17, { fill: "#d8291c", color: "#fff", lo: 4, hi: S.w - 4 });
}

// ---------- drawing: the guide, the number tag, tabs, buttons ----------

/** A line with stacked fractions: "{1/10} m = 0,1 m". */
function rich(ctx, t, x, y, size, color, max) {
  const cut = t.split(/(\{[^}]+\})/).filter(Boolean).map(q => (q[0] === "{" ? q.slice(1, -1).split("/") : q));
  const width = z => cut.reduce((sum, q) => sum + (Array.isArray(q) ? Math.max(...q.map(n => widthOf(ctx, n, z * 0.62, 800))) + z * 0.2 : widthOf(ctx, q, z, 800)), 0);
  const w0 = width(size);
  if (w0 > max) size *= max / w0;
  let at = x - width(size) / 2;
  for (const q of cut) {
    if (!Array.isArray(q)) { write(ctx, q, at, y, size, color, { align: "left", weight: 800 }); at += widthOf(ctx, q, size, 800); continue; }
    const w = Math.max(...q.map(n => widthOf(ctx, n, size * 0.62, 800)));
    write(ctx, q[0], at + w / 2 + size * 0.05, y - size * 0.37, size * 0.62, color, { weight: 800 }); write(ctx, q[1], at + w / 2 + size * 0.05, y + size * 0.4, size * 0.62, color, { weight: 800 });
    line(ctx, [[at, y], [at + w + size * 0.1, y]], color, Math.max(1.3, size * 0.06));
    at += w + size * 0.2;
  }
}

function drawTalk(ctx, s, g) {
  const { small, bubble: b, tag: r } = g;
  const q = talk(s);
  const tip = s._hint?.t || q.sub;
  ctx.save();
  const y = small ? b.y + b.h + 1 : g.tabH + g.headH - 10;
  line(ctx, [[-6, y + 2], [small ? 22 : 60, y - 2], [small ? 43 : 116, y + 2]], "#6b4a26", small ? 5 : 10); blob(ctx, small ? 38 : 104, y - (small ? 3 : 6), small ? 5 : 11, small ? 2.6 : 5, "#6fb548", -0.5);
  ctx.translate(small ? 23 : 62, y - (small ? 1 : 3)); const k = small ? 0.42 : 1.06; ctx.scale(k, k); inchworm(ctx, s._t, q.mood);
  ctx.restore();
  ctx.save(); ctx.shadowColor = "rgba(20,50,30,.3)"; ctx.shadowBlur = small ? 5 : 12; ctx.shadowOffsetY = small ? 2 : 4; ctx.fillStyle = "#fffff8"; box(ctx, b.x, b.y, b.w, b.h, small ? 11 : 20); ctx.fill(); ctx.restore();
  ctx.fillStyle = "#fffff8"; ctx.beginPath(); ctx.moveTo(b.x + 3, b.y + b.h * 0.34); ctx.lineTo(b.x - (small ? 7 : 15), b.y + b.h * 0.5); ctx.lineTo(b.x + 3, b.y + b.h * 0.62); ctx.fill();
  const rounds = ROUNDS[s.mode];
  const color = q.mood === "no" ? "#a8330d" : q.mood === "ok" ? "#1d6a3a" : INK;
  const note = rounds > 1 && !small ? 54 : 0;
  speech(ctx, q.say, tip, { x: b.x + (small ? 9 : 20), y: b.y + 3, w: b.w - (small ? 15 : 34) - note, h: b.h - 6 }, small ? 15 : 23, small ? 11 : 14.5, color);
  if (note) { write(ctx, `Câu ${s.round}/${rounds}`, b.x + b.w - 34, b.y + 20, 14, SOFT); for (let i = 0; i < rounds; i++) blob(ctx, b.x + b.w - 34 + (i - (rounds - 1) / 2) * 14, b.y + 38, 4.6, 4.6, i < s.round - 1 || (i === s.round - 1 && s.step === "done") ? "#2b8a4b" : i === s.round - 1 ? "#e9a21c" : "#d9dccb"); }

  // the enamel tag with the number
  const tag = board(s);
  ctx.save(); ctx.shadowColor = "rgba(20,50,30,.35)"; ctx.shadowBlur = small ? 4 : 10; ctx.shadowOffsetY = small ? 2 : 4; ctx.fillStyle = "#ffffff"; box(ctx, r.x, r.y, r.w, r.h, small ? 8 : 14); ctx.fill(); ctx.restore();
  ctx.strokeStyle = "#1f57a8"; ctx.lineWidth = small ? 1.6 : 3; box(ctx, r.x + (small ? 2 : 4), r.y + (small ? 2 : 4), r.w - (small ? 4 : 8), r.h - (small ? 4 : 8), small ? 6 : 11); ctx.stroke();
  const guess = guessText(s);
  const right = guess && judged(s) ? guessRight(s) : null;
  const chip = guess ? `Em đoán: ${guess}${right == null ? "" : right ? " ✓" : " ✗"}` : "";
  const chipInk = right == null ? SOFT : right ? "#1d6a3a" : "#a8330d";
  const blue = "#17438a";
  if (small) {
    const side = [chip, tag.note].filter(Boolean);
    const wide = side.length ? r.w * 0.52 : r.w - 16;
    rich(ctx, tag.big, r.x + 7 + wide / 2, r.y + r.h / 2 + 0.5, /\{/.test(tag.big) ? 16 : 19, blue, wide - 8);
    side.forEach((t, i) => write(ctx, t.replace(/^đọc: (.*?)( mét)?$/, "“$1”"), r.x + r.w - 7 - (r.w * 0.45) / 2, r.y + r.h / 2 + (i - (side.length - 1) / 2) * 11, side.length > 1 ? 9.5 : 11.5, t === chip ? chipInk : SOFT, { max: r.w * 0.44 }));
    return;
  }
  write(ctx, tag.title, r.x + r.w / 2, r.y + 17, 13.5, SOFT);
  const stacked = /\{/.test(tag.big);
  const under = [tag.note, chip].filter(Boolean);
  rich(ctx, tag.big, r.x + r.w / 2, r.y + (stacked || under.length > 1 ? 42 : 47), stacked ? 26 : under.length > 1 ? 29 : 33, blue, r.w - 28);
  under.forEach((t, i) => write(ctx, t, r.x + r.w / 2, r.y + r.h - 14 - (under.length - 1 - i) * 16, 13.5, t === chip ? chipInk : SOFT, { max: r.w - 24 }));
}

function glyph(c, mode, r) {
  c.lineCap = c.lineJoin = "round"; c.lineWidth = r * 0.17;
  const dot = (x, y, z) => blob(c, x * r, y * r, z * r, z * r, c.fillStyle);
  const path = (...p) => { c.beginPath(); p.forEach(([x, y], i) => (i ? c.lineTo(x * r, y * r) : c.moveTo(x * r, y * r))); c.stroke(); };
  if (mode === "cut") { box(c, -0.9 * r, -0.24 * r, 1.8 * r, 0.56 * r, 0.1 * r); c.stroke(); for (const x of [-0.5, -0.17, 0.17, 0.5]) path([x, -0.24], [x, 0.3]); path([0.17, -0.8], [0.17, 0.62]); }
  else if (mode === "zoom") { c.beginPath(); c.arc(-0.16 * r, -0.16 * r, 0.54 * r, 0, TAU); c.stroke(); c.lineWidth = r * 0.27; path([0.28, 0.28], [0.78, 0.78]); }
  else if (mode === "race") { c.beginPath(); c.arc(-0.12 * r, -0.08 * r, 0.44 * r, 0, TAU); c.stroke(); c.beginPath(); c.arc(-0.1 * r, -0.06 * r, 0.17 * r, 0, Math.PI * 1.6); c.stroke(); path([-0.85, 0.5], [0.55, 0.5], [0.72, -0.1], [0.62, -0.5]); path([0.72, -0.1], [0.92, -0.46]); }
  else if (mode === "ten") { for (let i = 0; i < 5; i++) dot(-0.62, -0.68 + i * 0.34, 0.12); path([-0.28, 0], [0.24, 0]); path([0.04, -0.2], [0.26, 0], [0.04, 0.2]); box(c, 0.46 * r, -0.76 * r, 0.32 * r, 1.52 * r, 0.08 * r); c.fill(); }
  else if (mode === "zero") { c.beginPath(); c.ellipse(0, 0, 0.42 * r, 0.68 * r, 0, 0, TAU); c.lineWidth = r * 0.24; c.stroke(); }
  else if (mode === "comma") { dot(0, -0.16, 0.36); c.lineWidth = r * 0.24; c.beginPath(); c.moveTo(0.26 * r, -0.1 * r); c.quadraticCurveTo(0.3 * r, 0.44 * r, -0.2 * r, 0.76 * r); c.stroke(); }
  else { for (let i = 0; i < 4; i++) { c.save(); c.rotate((i * Math.PI) / 2); path([0, -0.12], [0, -0.75]); path([-0.2, -0.52], [0, -0.78], [0.2, -0.52]); c.restore(); } }
}

/** The tabs are the ten-centimetre links of a yellow folding rule. */
function drawTabs(ctx, s, g) {
  const { small, tabH, w } = g;
  ctx.drawImage(sprite("rule-tabs", w, tabH + 5, (c, W, H) => {
    const h = H - 5; c.fillStyle = "rgba(20,40,20,.35)"; c.fillRect(0, 4, W, h); c.fillStyle = slope(c, 0, 0, 0, h, "#ffe07a", "#f7bf33", "#dd9a1e"); c.fillRect(0, 0, W, h); c.strokeStyle = "#7f530a"; c.lineWidth = 1.5; c.beginPath(); c.moveTo(0, h); c.lineTo(W, h); c.stroke();
    const n = MODES.length * 10; for (let i = 0; i <= n; i++) { c.lineWidth = small ? 0.7 : 1.3; c.strokeStyle = "rgba(60,40,5,.75)"; const l = i % 10 ? (i % 5 ? 0.1 : 0.16) : 0; if (l) { c.beginPath(); c.moveTo((i * W) / n, h); c.lineTo((i * W) / n, h * (1 - l)); c.stroke(); } }
    for (let i = 1; i < MODES.length; i++) { const x = (i * W) / MODES.length; c.lineWidth = 1.4; c.strokeStyle = "#7f530a"; c.beginPath(); c.moveTo(x, 0); c.lineTo(x, h); c.stroke(); blob(c, x, h * 0.5, small ? 2 : 4, small ? 2 : 4, "#c9cdd2"); c.strokeStyle = "#5c6166"; c.lineWidth = 0.8; c.stroke(); }
  }), 0, 0, w, tabH + 5);
  MODES.forEach((m, i) => {
    const r = g.tab(i); const on = s.mode === m; const pad = small ? 2 : 5;
    if (on || s._hoverTab === i) { ctx.fillStyle = on ? "#fffff6" : "rgba(255,255,240,.45)"; box(ctx, r.x + pad, pad, r.w - 2 * pad, tabH - 2 * pad, small ? 6 : 11); ctx.fill(); if (on) { ctx.strokeStyle = "#d8291c"; ctx.lineWidth = small ? 1.8 : 3; ctx.stroke(); } }
    ctx.save(); ctx.translate(r.x + r.w / 2, small ? 13 : 20); ctx.fillStyle = ctx.strokeStyle = on ? "#c0281a" : "#54390a"; glyph(ctx, m, small ? 7.5 : 12); ctx.restore();
    write(ctx, TAB[m], r.x + r.w / 2, small ? 27 : 43, small ? 9.6 : 14.5, on ? "#8c1a10" : "#3b2806", { weight: 800, max: r.w - (small ? 6 : 12) });
    if (i < JOBS.length && s.lamps[i] === "1") { // a golden shell for every finished job
      const age = clamp((s._t - (s._lampT[i] ?? -9)) / 0.8, 0, 1); const z = (small ? 5 : 8.5) * (age < 1 ? 1 + 1.7 * Math.sin(age * Math.PI) : 1);
      const x = r.x + r.w - (small ? 8 : 17); const y = small ? 8.5 : 16;
      blob(ctx, x, y, z, z, "#2b8a4b"); ctx.strokeStyle = "#fff"; ctx.lineWidth = z * 0.2; ctx.stroke(); line(ctx, [[x - z * 0.42, y + z * 0.04], [x - z * 0.1, y + z * 0.38], [x + z * 0.46, y - z * 0.34]], "#fff", z * 0.3);
    }
  });
}

const FOOT = {
  cut: "Trong mỗi hàng, các mảnh dài đúng tỉ lệ. Hàng dưới là hình soi to 10 lần.",
  zoom: "Mỗi lần soi, hình to gấp 10. Trong một hàng, các bước đều nhau.",
  race: "Que và đường đua vẽ đúng tỉ lệ. Ốc và nhân vật chỉ để minh họa.",
  ten: "Ô, thanh và tấm vẽ đúng tỉ lệ: 10 ô bằng 1 thanh, 10 thanh bằng 1 tấm.",
  zero: "Thước dài 1 m vẽ đúng tỉ lệ. Chấm đỏ là chỗ của số, ốc chỉ để minh họa.",
  comma: "Các vật trong khung vẽ đúng tỉ lệ với nhau. Cỡ thật của chúng là số gần đúng.",
  free: "Chấm đỏ trên thước là chỗ của số. Ốc và nấm chỉ để minh họa.",
};

function drawBar(ctx, s, g) {
  const { bar, small, w, h, foot } = g;
  ctx.fillStyle = slope(ctx, 0, bar.y, 0, h, "#3f6f45", "#274a30"); ctx.fillRect(0, bar.y, w, h - bar.y); ctx.fillStyle = "rgba(220,255,190,.35)"; ctx.fillRect(0, bar.y, w, small ? 1.5 : 3);
  const list = buttons(s, g);
  if (!list.length) write(ctx, s.mode === "zero" && s.round === 3 ? "Kéo một thẻ 0 ra khỏi hàng" : "Kéo thẻ 0 lên hàng thẻ", w / 2, bar.y + bar.h / 2, small ? 14 : 21, "#eaf7d8", { weight: 700 });
  for (const b of list) {
    const hot = s._hover === b.id && !b.off;
    const r = b.h * 0.42;
    ctx.save();
    if (b.off) ctx.globalAlpha = 0.42;
    if (hot) ctx.translate(0, -1.5);
    ctx.fillStyle = b.main ? "#7d170f" : "#8e8f74"; box(ctx, b.x, b.y + (small ? 3 : 5), b.w, b.h, r); ctx.fill();
    ctx.fillStyle = b.main ? slope(ctx, 0, b.y, 0, b.y + b.h, "#f0654f", "#d6331f", "#b52415") : slope(ctx, 0, b.y, 0, b.y + b.h, "#fffef4", "#e9e6cf"); box(ctx, b.x, b.y, b.w, b.h, r); ctx.fill();
    if (b.main) { ctx.save(); ctx.clip(); for (const [fx, fy, z] of [[0.05, 0.3, 0.17], [0.12, 0.85, 0.13], [0.93, 0.7, 0.18], [0.87, 0.14, 0.12], [0.985, 0.18, 0.1]]) blob(ctx, b.x + fx * b.w, b.y + fy * b.h, z * b.h, z * b.h * 0.85, "rgba(255,246,234,.9)"); ctx.restore(); }
    if (hot) { ctx.strokeStyle = "#fff2a6"; ctx.lineWidth = 3; box(ctx, b.x, b.y, b.w, b.h, r); ctx.stroke(); }
    const size = small ? 15 : 21;
    const room = b.w - (b.main ? (small ? 26 : 62) : small ? 10 : 24);
    const color = b.main ? "#ffffff" : INK;
    if (small && widthOf(ctx, b.text, size, 800) > room + 6 && b.text.includes(" ")) { font(ctx, 12.5, 800); const lines = wrap(ctx, b.text, room + 6).slice(0, 2); if (lines.join(" ") === b.text) lines.forEach((t, i) => write(ctx, t, b.x + b.w / 2, b.y + b.h / 2 + (i - (lines.length - 1) / 2) * 14, 12.5, color, { weight: 800, max: b.w - 8 })); else write(ctx, b.text, b.x + b.w / 2, b.y + b.h / 2, size, color, { weight: 800, max: b.w - 8 }); }
    else write(ctx, b.text, b.x + b.w / 2, b.y + b.h / 2 + 0.5, size, color, { weight: 800, max: room });
    ctx.restore();
  }
  write(ctx, FOOT[s.mode], w / 2, h - foot / 2 - 0.5, small ? 9.5 : 12.5, "#d5ecc4", { weight: 600, max: w - 8 });
}

/** A finger that shows the movement, until the learner has tried it. */
function drawFinger(ctx, s, g, L) {
  if (s._touched || s._drag || s.step !== "act" || s._t - s._stepT < 1 || s.told) return;
  const u0 = ((s._t - s._stepT - 1) % 3) / 1.8;
  if (u0 > 1.15) return;
  let a; let b;
  if (s.mode === "cut" && !s.cuts) { const r = L.rows.at(-1); a = [r.x + r.w * 0.06, r.y + r.h * 0.3]; b = [r.x + r.w * 0.42, r.y + r.h * 0.3]; }
  if (s.mode === "zoom") { const r = s.open ? L.last : L.lens; const x = s.open ? r.x + (s.flag * r.w) / 10 : r.x + ((s.at + 0.5) * r.w) / 10; a = [x, r.y + (s.open ? -r.h * 0.4 : r.h * 0.5)]; b = [clamp(x + (s.at > 5 && !s.open ? -1 : 1) * r.w * 0.22, r.x, r.x + r.w), a[1]]; }
  if (s.mode === "race") { const r = L.boxes.d; a = [r.x + r.w / 2, r.y + r.h * 0.3]; b = [L.lanes[0].x + 60 * L.px, L.lanes[0].top]; }
  if (s.mode === "ten") { if (s.c === 10) { a = [L.c.x + L.c.w / 2, L.c.y + L.A / 2]; b = [L.d.x + L.A / 2, L.d.y + L.A / 2]; } else if (s.d === 10) { a = [L.d.x + L.A / 2, L.d.y + L.A / 2]; b = [L.u.x + L.A / 2, L.u.y + L.A / 2]; } else { const q = L.spare(s.left - 1); a = [q.x + q.w / 2, q.y + q.h / 2]; const to1 = roundOf(s).unit === "c" ? L.c : L.d; b = [to1.x + to1.w / 2, to1.y + to1.h * 0.4]; } }
  if (s.mode === "zero" && s.cards === roundOf(s).from && s.round < 3) { a = [L.spare.x + L.cw / 2, L.spare.y + L.ch / 2]; b = [L.at(s.round === 1 ? 2 : 1).x + L.cw / 2, L.spare.y + L.ch / 2]; }
  if (s.mode === "comma") { a = [L.gapX(s.comma), L.y + L.ch * 0.6]; b = [L.gapX(s.comma === 1 ? 2 : s.comma - 1), L.y + L.ch * 0.6]; }
  if (!a) return;
  const u = ease(clamp(u0, 0, 1)); const k = g.small ? 0.6 : 1;
  ctx.save(); ctx.globalAlpha = clamp(Math.min(u0 * 6, (1.15 - u0) * 7), 0, 1) * 0.95; ctx.translate(lerp(a[0], b[0], u), lerp(a[1], b[1], u)); ctx.scale(k, k);
  ctx.strokeStyle = "rgba(255,255,255,.95)"; ctx.lineWidth = 3; ctx.beginPath(); ctx.arc(0, 0, 14, 0, TAU); ctx.stroke();
  ctx.rotate(-0.35); ctx.fillStyle = "#ffe2c2"; ctx.strokeStyle = "#6e4326"; ctx.lineWidth = 2.4; ctx.lineJoin = "round";
  ctx.beginPath(); ctx.moveTo(-6, 0); ctx.arc(0, 0, 6, Math.PI, 0); ctx.lineTo(6, 20); ctx.quadraticCurveTo(26, 20, 25, 34); ctx.lineTo(21, 50); ctx.lineTo(-5, 50); ctx.quadraticCurveTo(-18, 38, -15, 29); ctx.quadraticCurveTo(-10, 27, -6, 32); ctx.closePath(); ctx.fill(); ctx.stroke();
  ctx.restore();
}

function drawCheer(ctx, s, g) {
  for (const b of s._bits) { ctx.globalAlpha = clamp((b.life - b.t) * 4, 0, 1); blob(ctx, b.x, b.y, b.r, b.r, b.color); }
  ctx.globalAlpha = 1;
  const f = s._t - s._flashT;
  if (f > 0 && f < 0.35) { ctx.fillStyle = `rgba(255,255,255,${0.75 * (1 - f / 0.35)})`; ctx.fillRect(0, g.S.y, g.w, g.S.h); }
  const t = s._t - s._happyT;
  if (t < 0 || t > 2) return;
  for (let i = 0; i < 30; i++) { // petals and dew thrown up
    const a = -Math.PI / 2 + (rnd(i, 61) - 0.5) * 2.4; const v = (g.small ? 180 : 400) * (0.5 + rnd(i, 62) * 0.6);
    const x = g.w * (0.25 + 0.5 * rnd(i, 63)) + Math.cos(a) * v * t * 0.8; const y = g.S.y + g.S.h * 0.62 + Math.sin(a) * v * t + (g.small ? 135 : 285) * t * t; const z = g.small ? 4 : 9;
    ctx.save(); ctx.globalAlpha = clamp((2 - t) * 1.6, 0, 1); ctx.translate(x, y); ctx.rotate(t * (2 + rnd(i, 64) * 5) + i); blob(ctx, 0, 0, z, z * 0.5, ["#ffd23f", "#f06a55", "#ffffff", "#8fd153", "#f5a3c4"][i % 5]); ctx.restore();
  }
}

// ---------- pointer ----------

const LAYS = { cut: cutLay, zoom: zoomLay, race: raceLay, ten: tenLay, zero: zeroLay, comma: commaLay, free: freeLay };
const layout = (s, g) => LAYS[s.mode](s, g);
/** Which of the cards on the row is a zero under the finger: a digit's index, "whole", or -1. */
function zeroCard(s, L, p) {
  if (s.round < 3 || s.cards !== roundOf(s).from) return -1;
  if (inside(L.at(0), p, 4)) return "whole";
  for (let i = 0; i < s.cards.length; i++) if (s.cards[i] === "0" && inside(L.at(i + 1), p, 4)) return i;
  return -1;
}

const pointer = {
  down(p, s, api, view) {
    wake(s);
    const g = geo(view);
    for (let i = 0; i < MODES.length; i++) if (inside(g.tab(i), p)) { run(s, api, `mode:${MODES[i]}`); return true; }
    const b = buttons(s, g).find(q => inside(q, p, g.small ? 3 : 5));
    if (b) { run(s, api, b.id); return true; }
    if (s._drag || !inside(g.S, p)) return false;
    const L = layout(s, g);
    const start = (kind, more = {}) => { s._drag = { kind, x: p.x, y: p.y, x0: p.x, y0: p.y, moved: false, ...more }; s._touched = true; return true; };
    if (s.mode === "race" && s.step === "guess") { const i = L.lanes.findIndex(q => p.y >= q.y && p.y < q.y + q.h); if (i >= 0) { run(s, api, `pick:${"ab"[i]}`); return true; } }
    if (s.mode === "free" && s.step === "guess") { const r = L.rain; if (p.y > L.below) { const u = (p.x - r.x) / r.w; if (u < 0.22 || u > 0.78) { run(s, api, u < 0.5 ? "pick:lo" : "pick:hi"); return true; } } }
    if (s.step === "guess") { hint(s, "Đoán trước đã nhé: chọn một nút ở dưới."); return true; }
    if (s.step === "done") return false;
    const near = g.small ? 24 : 34;
    switch (s.mode) {
      case "cut": { const r = L.rows.at(-1); if (p.y > r.y - (g.small ? 50 : 110) && p.y < r.y + r.h + near) { start("saw"); pointer.move(p, s, api, view); return true; } return false; }
      case "zoom":
        if (s.open && p.y > L.last.y - (g.small ? 44 : 104)) return start("flag");
        if (Math.abs(p.y - L.lens.y - L.lens.h / 2) < L.lens.h / 2 + near) return start("lens");
        return false;
      case "race": {
        for (const k of ["d", "c"]) if (inside(L.boxes[k], p, 3)) return start("stick", { piece: k, lane: -1 });
        const i = L.lanes.findIndex(q => p.y >= q.y && p.y < q.y + q.h);
        if (i < 0) return false;
        const q = L.lanes[i]; const [d, c] = [s.laid[2 * i], s.laid[2 * i + 1]];
        const v = (p.x - q.x) / L.px;
        if (p.y > q.top - 10 && v >= 0 && v < d * 100 + c * 10 + 8) return start("stick", { piece: v < d * 100 || !c ? "d" : "c", lane: i, on: true });
        s.lane = i; api.sync();
        return true;
      }
      case "ten": {
        const unit = roundOf(s).unit;
        s._fly = null; // a piece still on its way has arrived, so that all ten are taken
        if (s.c === 10 && inside(L.c, p, 8)) return start("ten", { which: "c" });
        if (s.d === 10 && s.c < 10 && inside(L.d, p, 4)) return start("ten", { which: "d" });
        if (s.left && s.c < 10 && s.d < 10 && inside(L.wait, p, 12)) return start("piece", { unit });
        return false;
      }
      case "zero": {
        const one = zeroCard(s, L, p);
        if (one !== -1) return start("card", { from: one });
        if (s.round < 3 && s.cards === roundOf(s).from && inside(L.spare, p, 14)) return start("card", { from: null });
        return false;
      }
      case "comma": if (inside(L.book, p)) return start("comma"); return false;
      case "free": for (let i = 0; i < 4; i++) { const r = L.at(i); if (inside(r, p, 4)) { const up = p.y < r.y + r.h / 2; if (!run(s, api, `${up ? "add" : "sub"}:${PLACES[i].unit}`)) hint(s, up ? "Máy chỉ đếm đến 9,999 thôi." : "Không bớt được nữa: số không thể bé hơn 0 ở đây."); s._touched = true; return true; } }
    }
    return false;
  },
  move(p, s, api, view) {
    const d = s._drag;
    if (!d) return;
    Object.assign(d, { x: p.x, y: p.y });
    if (Math.hypot(p.x - d.x0, p.y - d.y0) > 6) d.moved = true;
    const g = geo(view); const L = layout(s, g);
    if (d.kind === "saw") {
      const r = L.rows.at(-1);
      const n = clamp(Math.floor(((p.x - r.x) / r.w) * 10 + 0.12), 0, 9);
      if (n > s.cuts) {
        for (let i = s.cuts + 1; i <= n; i++) spray(s, r.x + (i * r.w) / 10, r.y, 7, ["#f3e3a2", "#d9c26a", "#fff6cf"], g.small ? 90 : 190, g.small ? 420 : 760);
        run(s, api, `cuts:${n}`, { holding: true });
        if (s.step === "done") s._drag = null;
      }
    }
    if (d.kind === "comma" && d.moved) {
      let near = 1; for (let i = 2; i <= 4; i++) if (Math.abs(p.x - L.gapX(i)) < Math.abs(p.x - L.gapX(near))) near = i;
      if (near !== s.comma) run(s, api, `comma:${near}`, { holding: true });
    }
  },
  up(p, s, api, view) {
    const d = s._drag;
    s._drag = null;
    drop(s, api);
    if (!d) return;
    const g = geo(view); const L = layout(s, g);
    if (s.step !== "act") return;
    if (d.kind === "lens") { const at = clamp(Math.floor(((p.x - L.lens.x) / L.lens.w) * 10), 0, 9); s._v.lens = clamp(p.x - L.lens.w / 20, L.lens.x, L.lens.x + L.lens.w * 0.9); run(s, api, `look:${at}`); }
    if (d.kind === "flag") { const k = clamp(Math.round(((p.x - L.last.x) / L.last.w) * 10), 0, 10); s._v.flag = clamp(p.x, L.last.x, L.last.x + L.last.w); run(s, api, `flag:${k}`); }
    if (d.kind === "stick") {
      const lane = L.lanes.findIndex(q => p.y - (g.small ? 10 : 0) >= q.y && p.y - (g.small ? 10 : 0) < q.y + q.h);
      if (!d.on) {
        const at = d.moved ? lane : s.lane;
        if (at < 0) hint(s, "Thả que lên đường đua của Tí hoặc của Na nhé.");
        else if (!run(s, api, `lay:${at}:${d.piece}`)) hint(s, "Đường đua hết chỗ rồi. Bớt que đi nhé.");
      } else if (!d.moved) { s.lane = d.lane; hint(s, "Muốn bỏ que nào thì kéo que ấy ra ngoài."); api.sync(); }
      else if (lane !== d.lane) { run(s, api, `lift:${d.lane}:${d.piece}`); if (lane >= 0) run(s, api, `lay:${lane}:${d.piece}`); }
    }
    if (d.kind === "piece") {
      const want = d.unit === "c" ? L.c : L.d;
      if (!d.moved || inside(want, p, g.small ? 12 : 26)) { run(s, api, "put"); if (d.moved) s._landT = -9; }
      else if (inside(L.u, p, 8) || inside(L.d, p, 8) || inside(L.c, p, 8)) hint(s, d.unit === "c" ? "Ô bé là 0,01: để ở hàng phần trăm nhé." : "Thanh dài là 0,1: để ở hàng phần mười nhé.");
      else hint(s, `Thả vào khay ${d.unit === "c" ? "phần trăm" : "phần mười"} nhé.`);
    }
    if (d.kind === "ten") {
      const left = d.which === "c" ? L.d : L.u;
      const from = d.which === "c" ? L.tile(9) : L.d;
      if (!d.moved) trade(s, api, d.which);
      else if (inside(left, p, g.small ? 10 : 20) || (d.which === "c" ? p.x < L.c.x - 4 : p.x < L.d.x - 4)) trade(s, api, d.which, { x: from.x + p.x - d.x0, y: from.y + p.y - d.y0 });
      else hint(s, d.which === "c" ? "Kéo 10 ô sang khay phần mười, ở bên trái." : "Kéo 10 thanh sang khay đơn vị, ở bên trái.");
    }
    if (d.kind === "card") {
      if (d.from == null) {
        if (!d.moved) hint(s, "Kéo thẻ 0 lên hàng thẻ nhé.");
        else if (inside(L.row, p, g.small ? 16 : 30)) { if (p.x < L.at(0).x + L.cw) hint(s, "Không viết thêm số 0 trước phần nguyên nhé."); else run(s, api, `ins:${insertAt(s, L, p)}`); }
      } else if (!d.moved || !inside(L.row, p, g.small ? 2 : 6)) run(s, api, `del:${d.from}`);
    }
    if (d.kind === "comma" && !d.moved) { let near = 1; for (let i = 2; i <= 4; i++) if (Math.abs(p.x - L.gapX(i)) < Math.abs(p.x - L.gapX(near))) near = i; run(s, api, `comma:${near}`); }
  },
  hover(p, s, api, view) {
    wake(s);
    const g = geo(view); const L = layout(s, g);
    s._hoverTab = MODES.findIndex((_, i) => inside(g.tab(i), p));
    let on = buttons(s, g).find(b => inside(b, p, 4))?.id ?? "";
    let grab = false;
    if (!on && inside(g.S, p)) {
      if (s.mode === "race") for (const k of ["d", "c"]) if (inside(L.boxes[k], p)) on = `box-${k}`;
      if (s.mode === "ten" && s.step === "act") { if (s.c === 10 && inside(L.c, p, 8)) on = "ten-c"; else if (s.d === 10 && inside(L.d, p, 4)) on = "ten-d"; else if (s.left && inside(L.wait, p, 12)) on = "spare"; }
      if (s.mode === "zero") { const i = zeroCard(s, L, p); if (i !== -1) on = `card-${i}`; else if (s.round < 3 && inside(L.spare, p, 10)) on = "spare"; }
      if (s.mode === "comma" && Math.hypot(p.x - L.gapX(s.comma), p.y - L.y - L.ch * 0.6) < 40) on = "comma";
      if (s.mode === "free") { if (s.step === "guess" && p.y > L.below) { const u = (p.x - L.rain.x) / L.rain.w; if (u < 0.22) on = "cap-0"; if (u > 0.78) on = "cap-1"; } else for (let i = 0; i < 4; i++) { const r = L.at(i); if (inside(r, p, 4)) on = `wheel-${i}${p.y < r.y + r.h / 2 ? 1 : -1}`; } }
      grab = s.step === "act" && ((s.mode === "cut" && Math.abs(p.y - L.rows.at(-1).y) < 90) || (s.mode === "zoom" && Math.abs(p.y - L.lens.y) < 70) || (s.mode === "zoom" && s.open && p.y > L.last.y - 90));
    }
    s._hover = on;
    document.querySelector("canvas").style.cursor = on || s._hoverTab >= 0 ? "pointer" : grab ? "grab" : "default";
  },
};

// ---------- the panel ----------

/** The question of the moment and its buttons, for the keyboard and for screen readers. */
function movesControl(node, api) {
  const say = document.createElement("p");
  say.style.cssText = "margin:0;font-size:14px;line-height:1.45;font-weight:600";
  say.setAttribute("aria-live", "polite");
  const rows = document.createElement("div");
  rows.style.cssText = "display:flex;flex-direction:column;gap:8px";
  node.append(say, rows);
  let shown = "";
  const button = m => {
    const b = document.createElement("button");
    b.type = "button"; b.textContent = m.text; b.dataset.id = m.id; b.disabled = !!m.off;
    if (m.main) b.className = "primary";
    if (m.group) { b.setAttribute("aria-label", `${m.group}: ${m.text}`); b.style.padding = "6px 4px"; }
    b.addEventListener("click", () => run(api.state, api, m.id));
    return b;
  };
  return () => {
    const s = api.state;
    const q = talk(s);
    const t = q.sub ? `${q.say} ${q.sub}` : q.say;
    if (say.textContent !== t) say.textContent = t;
    const list = moves(s);
    const key = JSON.stringify(list);
    if (key === shown) return;
    shown = key;
    const focused = rows.contains(document.activeElement) ? document.activeElement.dataset.id : "";
    const grid = () => { const e = document.createElement("div"); e.style.cssText = "display:grid;grid-template-columns:1fr 1fr;gap:8px"; return e; };
    const plain = grid();
    for (const m of list.filter(o => !o.group)) { const b = button(m); if (m.main || m.text.length > 15) b.style.gridColumn = "1 / -1"; plain.append(b); }
    const out = [plain];
    for (const name of new Set(list.filter(o => o.group).map(o => o.group))) {
      const head = document.createElement("span"); head.textContent = name; head.style.cssText = "font-size:13px;color:#64718a;font-weight:600";
      const e = grid(); for (const m of list.filter(o => o.group === name)) e.append(button(m));
      out.push(head, e);
    }
    rows.replaceChildren(...out);
    if (focused) (rows.querySelector(`[data-id="${CSS.escape(focused)}"]:not(:disabled)`) ?? rows.querySelector("button:not(:disabled)"))?.focus();
  };
}

const options = names => Object.entries(names).map(([value, label]) => ({ value, label }));
const refresh = (s, api) => { setFree(s); wake(s); react(s, []); api.redraw(); };

mount({
  slug: "so-thap-phan",
  version: "1.0.0",
  title: "Giá trị theo vị trí và số thập phân",
  hint: "Mỗi hàng bên phải bé hơn 10 lần. Đoán trước, rồi tự tay cưa, soi, xếp và dời dấu phẩy.",
  initialState,
  sanitize,
  step,
  transport: false,
  controls: [
    { type: "custom", render: movesControl },
    { type: "select", key: "mode", label: "Việc của em", options: options(MODE_NAMES), onChange: (s, api) => run(s, api, `mode:${s.mode}`) },
    { type: "slider", key: "v", label: "Kéo để đổi số", min: 0, max: MAX, step: 1, format: v => text(v), visible: s => s.mode === "free", onChange: refresh },
    { type: "select", key: "place", label: "Khi mưa, nấm mọc ở", options: [{ value: 1000, label: "hàng đơn vị" }, { value: 100, label: "hàng phần mười" }, { value: 10, label: "hàng phần trăm" }], visible: s => s.mode === "free", onChange: refresh },
    { type: "heading", label: "Khu vườn của em" },
    { type: "select", key: "shell", label: "Vỏ của Ốc Tí", options: options(SHELL_NAMES) },
    { type: "select", key: "time", label: "Lúc nào trong ngày?", options: options(TIME_NAMES) },
  ],
  readouts: [
    { label: "Trên tấm biển", value: s => board(s).big.replace(/[{}]/g, "") },
    { label: "Việc đã xong", value: s => `${[...s.lamps].filter(c => c === "1").length} trong ${JOBS.length}` },
  ],
  pointer,
  draw(ctx, s, view) {
    wake(s);
    s._dt = clamp(s._t - s._was, 0, 0.1); s._was = s._t;
    const g = geo(view);
    if (s._size !== `${g.w}x${g.h}`) { s._size = `${g.w}x${g.h}`; s._v = {}; s._bits = []; } // no gliding when the stage changes size
    const L = layout(s, g);
    garden(ctx, s, g);
    motes(ctx, s, g);
    ctx.save();
    ({ cut: drawCut, zoom: drawZoom, race: drawRace, ten: drawTen, zero: drawZero, comma: drawComma, free: drawFree })[s.mode](ctx, s, g, L);
    ctx.restore();
    drawCheer(ctx, s, g);
    drawFinger(ctx, s, g, L);
    drawBar(ctx, s, g);
    drawTabs(ctx, s, g);
    drawTalk(ctx, s, g);
  },
});
