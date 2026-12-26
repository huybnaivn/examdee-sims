import { mount, clamp } from "../../kit/v1/kit.js";
import {
  MAX, MODES, JOBS, ROUNDS, TABLES, TABLE_NAMES, SHAPES, FLAVOURS,
  initialState, sanitize, roundOf, partsOf, known, canCut, canSet, moves, act, trayChanged, cutChanged, setTable,
  note, talk, rowCounts, partCounts, tally, tileOf, litTiles, wallCells, pairKey,
} from "./model.js";

const FONT = 'system-ui, -apple-system, "Segoe UI", Roboto, sans-serif';
const TAU = Math.PI * 2;
const TABS = { order: "Xếp", turn: "Xoay", cut: "Cắt", hide: "Giấu", more: "Thêm", drill: "Luyện", free: "Tự do" };
const MODE_NAMES = {
  order: "1. Xếp bánh theo đơn", turn: "2. Xoay mâm", cut: "3. Quên thì cắt mâm", hide: "4. Ai giấu bánh?",
  more: "5. Thêm một hàng", drill: "6. Luyện bảng nhân", free: "Tự do",
};
const SHAPE_NAMES = { hoa: "Bánh tròn", vuong: "Bánh vuông", ca: "Cá chép", heo: "Heo con" };
const FLAVOUR_NAMES = { nuong: "Bánh nướng", deo: "Bánh dẻo", tra: "Trà xanh", khoai: "Khoai môn" };
const LAMP = { order: "#d8403a", turn: "#e8892b", cut: "#2f9c95", hide: "#8a55b8", more: "#d65a86", drill: "#3f78c9", free: "#5f9b3c" };
const FLAVOUR = {
  nuong: { base: "#e3a349", light: "#fbdc93", dark: "#a9651d", line: "#8d4f12" },
  deo: { base: "#f8efdb", light: "#ffffff", dark: "#cdb789", line: "#a98f5c" },
  tra: { base: "#94bb5c", light: "#cde8a4", dark: "#5b822e", line: "#446620" },
  khoai: { base: "#b193da", light: "#ddcbf4", dark: "#70509f", line: "#593b88" },
};
const INK = "#4a2a14";
const ROLE = { a: "#b4480a", b: "#0b6b66", p: "#7a2468", one: "#a32d2d", two: "#33478f", op: "#5b4632", dim: "#6a5442", guess: "#7a5a22" };
const BOX = [["#a83232", "#7d1f22"], ["#46599f", "#2f3d78"]]; // the paper boxes: part one, part two
const TILE = [["#1f7f79", "#f3c65a"], ["#c8553a", "#f5dfae"], ["#33538f", "#f0a24a"], ["#5c8a3a", "#f7e2a0"], ["#8a4a86", "#f4c9a0"]];

const lerp = (a, b, t) => a + (b - a) * t;
const easeOut = t => 1 - (1 - t) ** 3;
const backOut = t => 1 + 2.4 * (t - 1) ** 3 + 1.4 * (t - 1) ** 2;
const rnd = (a, b = 0) => { const v = Math.sin(a * 12.9898 + b * 78.233) * 43758.5453; return v - Math.floor(v); };
const inside = (r, p, pad = 0) => p.x >= r.x - pad && p.x <= r.x + r.w + pad && p.y >= r.y - pad && p.y <= r.y + r.h + pad;
const canvasOf = (w, h) => { const c = document.createElement("canvas"); c.width = Math.max(1, Math.round(w)); c.height = Math.max(1, Math.round(h)); return c; };
const dpr = () => window.devicePixelRatio || 1;

// ---------- text ----------

function font(ctx, size, weight = 700) { ctx.font = `${weight} ${size}px ${FONT}`; }

function write(ctx, text, x, y, size, color, { align = "center", weight = 700, max = 0 } = {}) {
  font(ctx, size, weight);
  if (max) { const w = ctx.measureText(text).width; if (w > max) font(ctx, Math.max(7, (size * max) / w), weight); }
  ctx.fillStyle = color;
  ctx.textAlign = align;
  ctx.textBaseline = "middle";
  ctx.fillText(text, x, y);
}

function wrap(ctx, text, maxW) {
  const lines = [];
  let line = "";
  for (const word of text.split(" ")) {
    const next = line ? `${line} ${word}` : word;
    if (line && ctx.measureText(next).width > maxW) { lines.push(line); line = word; } else line = next;
  }
  if (line) lines.push(line);
  return lines;
}

/** A sentence and a helping line, as large as they fit in the box. */
function speech(ctx, say, sub, box, max, min, color) {
  for (let size = max; ; size -= 0.5) {
    font(ctx, size, 800);
    const a = wrap(ctx, say, box.w);
    const small = Math.max(min - 1, size * 0.8);
    font(ctx, small, 600);
    const b = sub ? wrap(ctx, sub, box.w) : [];
    const h = a.length * size * 1.22 + (b.length ? b.length * small * 1.25 + size * 0.2 : 0);
    if (h > box.h && size > min) continue;
    let y = box.y + (box.h - h) / 2;
    for (const line of a) { write(ctx, line, box.x, y + size * 0.61, size, color, { align: "left", weight: 800 }); y += size * 1.22; }
    y += size * 0.2;
    for (const line of b) { write(ctx, line, box.x, y + small * 0.62, small, "#6a5442", { align: "left", weight: 600 }); y += small * 1.25; }
    return;
  }
}

// ---------- layout ----------

function geo(view) {
  const { w, h } = view;
  const small = w < 640 || h < 520;
  const W = Math.min(w, 1060);
  const x0 = (w - W) / 2;
  const tabH = small ? 46 : 92;
  const talkH = small ? 48 : 112;
  const foot = small ? 13 : 20;
  const barH = small ? 48 : 74;
  const pad = small ? 4 : 14;
  const bar = { x: x0 + pad, y: h - foot - barH, w: W - 2 * pad, h: barH };
  const top = tabH + talkH;
  const body = { y: top + (small ? 3 : 14), h: bar.y - top - (small ? 6 : 24) };
  const noteW = small ? Math.min(150, Math.max(102, W * 0.28)) : 224;
  const side = small ? 0 : 178;
  const A = { x: x0 + pad + side, y: body.y, w: W - 2 * pad - side - noteW - (small ? 4 : 14), h: body.h };
  const B = { x: x0 + W - pad - noteW, y: body.y, w: noteW, h: body.h };
  const L = side ? { x: x0 + pad, y: body.y, w: side - 14, h: body.h } : null;
  const tab = i => ({ x: x0 + (W / MODES.length) * i, y: 0, w: W / MODES.length, h: tabH });
  return { w, h, W, x0, small, tabH, talkH, foot, pad, bar, A, B, L, tab, table: top - (small ? 4 : 2), maxCell: small ? 42 : 62 };
}

/** How many columns and rows the picture must have room for, and how large the bamboo tray is. */
function room(s) {
  const r = roundOf(s);
  const a = Math.max(1, s.a);
  const b = Math.max(1, s.b);
  if (s.mode === "order") { const C = Math.max(5, s.a); const R = Math.min(MAX, Math.max(r.b + 2, s.b + 1)); return { C, R, fc: C, fr: R }; }
  if (s.mode === "turn") return { C: Math.max(a, b), R: Math.max(a, b), fc: a, fr: b };
  if (s.mode === "hide") return r.ask === "b" ? { C: r.a, R: MAX, fc: r.a, fr: MAX } : { C: MAX, R: r.b, fc: MAX, fr: r.b };
  if (s.mode === "more") { const R = Math.max(r.b, r.to, s.b); return { C: a, R, fc: a, fr: R }; }
  if (s.mode === "drill") { const t = wrongTally(s); return { C: a + (t?.extraCols ?? 0), R: b + (t?.extraRows ?? 0), fc: a, fr: b }; }
  if (s.mode === "free") return { C: MAX, R: MAX, fc: a, fr: b };
  return { C: a, R: b, fc: a, fr: b };
}

const wrongTally = s => (s.mode === "drill" && s.wall === 3 && s.step === "act" && s.tried.length && !partsOf(s) ? tally(s.a, s.b, s.tried.at(-1)) : null);
/** The big wall of tiles is on the table, not a tray. */
const showsWall = s => s.mode === "drill" && (s.wall < 3 || s.step === "guess" || (s.step === "done" && !s.tried.length && !s.helped));

function trayOf(s, g) {
  const { C, R, fc, fr } = room(s);
  const { A, small } = g;
  const rim = small ? 5 : 11;
  const cuts = canCut(s) || s.cutDir !== "none";
  const gap = cuts ? (small ? 15 : 32) : 0;
  const ml = small ? (cuts ? 22 : 8) : cuts ? 38 : 44;
  const mr = small ? 25 : 50;
  const mt = cuts ? (small ? 16 : 30) : small ? 1 : 26;
  const cell = Math.min(g.maxCell, (A.h - mt - 2 * rim - gap) / R, (A.w - ml - mr - 2 * rim - gap) / C);
  const ox = A.x + ml + rim + gap / 2 + (A.w - ml - mr - 2 * rim - gap - C * cell) / 2;
  const oy = A.y + mt + rim + gap / 2 + (A.h - mt - 2 * rim - gap - R * cell) / 2;
  const mid = s.mode === "turn";
  const frame = { x: mid ? ox + ((C - fc) * cell) / 2 : ox, y: mid ? oy + ((R - fr) * cell) / 2 : oy, w: fc * cell, h: fr * cell };
  const a = Math.max(1, s.a);
  const left = s.mode === "order" ? frame.x + ((fc - a) * cell) / 2 : frame.x;
  const half = (gap / 2) * (s._gap ?? 0);
  const parts = partsOf(s);
  const plates = parts
    ? parts.map((q, i) => {
      const row = s.cutDir === "row";
      const d = i ? half : -half;
      return { part: i, cols: q.a, rows: q.b, i0: row && i ? parts[0].b : 0, j0: !row && i ? parts[0].a : 0, x: left + (!row && i ? parts[0].a * cell : 0) + (row ? 0 : d), y: frame.y + (row && i ? parts[0].b * cell : 0) + (row ? d : 0) };
    })
    : [{ part: 0, cols: s.a, rows: s.b, i0: 0, j0: 0, x: left, y: frame.y }];
  return { cell, rim, gap, frame, left, top: frame.y, plates, parts, w: a * cell, h: Math.max(1, s.b) * cell, cx: frame.x + frame.w / 2, cy: frame.y + frame.h / 2, grid: { x: ox, y: oy, C, R } };
}

function wallOf(g) {
  const { A, small } = g;
  const head = 0.72;
  const t = Math.min(A.w / (9 + head), A.h / (9 + head), 46);
  const x = A.x + (A.w - t * (9 + head)) / 2 + t * head;
  const y = A.y + (A.h - t * (9 + head)) / 2 + t * head;
  return { t, x, y, size: 9 * t, gap: small ? 1.5 : 2.5 };
}

const hasMould = s => s.step === "act" && (s.mode === "order" || (s.mode === "more" && roundOf(s).to > s.b));

function mouldOf(s, g) {
  const { bar, small } = g;
  const cv = small ? 19 : 33;
  const grip = small ? 40 : 84;
  const h = small ? 38 : 58;
  const x = bar.x + (small ? 0 : 60);
  const bx = x + grip;
  const w = grip + Math.max(0.55, s.a) * cv + (small ? 10 : 18);
  return { x, y: bar.y + (bar.h - h) / 2, w, h, bx, cv, grip, pad: small ? 5 : 9, knob: { x: x + w + (small ? 4 : 6), y: bar.y + bar.h / 2, r: small ? 11 : 15 }, fixed: s.mode !== "order" };
}

/** Buttons of the moment, drawn on the bench. Same list as the panel (model.moves). */
function buttons(s, g) {
  const list = moves(s).filter(m => !m.quiet);
  if (!list.length || s._busy) return [];
  const { bar, small } = g;
  const h = bar.h - (small ? 6 : 14);
  const y = bar.y + (bar.h - h) / 2;
  if (hasMould(s)) {
    const w = small ? 92 : 170;
    return list.map((m, i) => ({ ...m, x: bar.x + bar.w - (list.length - i) * (w + 6) + 6, y, w, h }));
  }
  const gap = small ? 6 : 14;
  const room = bar.w - gap * (list.length - 1);
  const width = m => (m.main || m.text.length > 5 ? (small ? 124 : 230) : small ? 62 : 118);
  const total = list.reduce((sum, m) => sum + width(m), 0);
  const k = Math.min(1, room / total);
  let x = bar.x + (bar.w - total * k - gap * (list.length - 1)) / 2;
  return list.map(m => { const w = width(m) * k; const out = { ...m, x, y, w, h }; x += w + gap; return out; });
}

const cutLine = (s, tr) => {
  const d = s._drag;
  if (d?.kind === "cut") return { dir: d.dir, at: d.at };
  return s.cutDir === "none" ? null : { dir: s.cutDir, at: s.cutAt };
};
function knobs(s, g, tr) {
  if (!canCut(s)) return [];
  const line = cutLine(s, tr);
  const r = g.small ? 10 : 15;
  const out = [];
  // once cut, only that cut keeps its handle; a new swipe still cuts anywhere
  if (s.b > 1 && line?.dir !== "col") { const at = line?.dir === "row" ? line.at : Math.floor(s.b / 2); out.push({ dir: "row", at, r, x: tr.left - tr.rim - r - (g.small ? 1 : 6), y: tr.top + at * tr.cell }); }
  if (s.a > 1 && line?.dir !== "row" && wrongTally(s)?.by !== "col") { const at = line?.dir === "col" ? line.at : Math.floor(s.a / 2); out.push({ dir: "col", at, r, x: tr.left + at * tr.cell, y: tr.top - tr.rim - r - (g.small ? 1 : 3) }); }
  return out;
}
const cornerOf = tr => { const q = tr.plates.at(-1); return { x: q.x + Math.max(1, q.cols) * tr.cell + tr.rim + 2, y: q.y + Math.max(1, q.rows) * tr.cell + tr.rim + 2 }; };

// ---------- what happens ----------

/** The state as the learner left it, compared after an action to decide what to animate. */
const shot = s => ({ mode: s.mode, round: s.round, step: s.step, a: s.a, b: s.b, q: s.q, lamps: s.lamps, wall: s.wall, one: s.one, two: s.two, cut: `${s.cutDir}${s.cutAt}` });

function wake(s) {
  if (s._t != null) return;
  Object.assign(s, { _t: 0, _angle: 0, _strip: 1, _gap: s.cutDir === "none" ? 0 : 1, _fold: s.wall === 1 || s.wall === 2 ? 1 : 0, _away: s.wall === 2 ? 1 : 0, _cloth: 0, _born: {}, _lampT: {}, _tileT: {}, _count: [-9, -9], _stepT: 0, _touched: false });
  s._sig = `${s.mode}${s.round}${s.q}`;
  s._was = shot(s);
  for (let i = 0; i < s.b; i++) for (let j = 0; j < s.a; j++) s._born[`${i},${j}`] = -9;
}

function react(s, events) {
  const was = s._was;
  for (const e of events) {
    if (e.name === "tray-turned") {
      const from = s._drag?.kind === "spin" ? s._angle : 0;
      s._angle = from > 0 ? from - Math.PI / 2 : from < 0 ? from + Math.PI / 2 : s.mode === "free" ? Math.PI / 2 : -Math.PI / 2;
      s._strip = 0;
      s._born = {};
      for (let i = 0; i < s.b; i++) for (let j = 0; j < s.a; j++) s._born[`${i},${j}`] = -9;
      s._shift = { a: was.a, b: was.b };
    } else if (e.name === "job-done") s._lampT[e.data.job - 1] = s._t;
    else if (e.name === "round-done") { s._sweep = s._t + 0.45; s._happyT = s._t; }
    else if (e.name === "pair-lit") { s._tileT[pairKey(e.data.a, e.data.b)] = s._t; s._happyT = s._t; }
    else if (e.name === "tray-cut") { s._gap = 0; s._count = [-9, -9]; }
    else if (e.name === "part-counted") s._count[s.one && !was.one ? 0 : 1] = s._t;
  }
  if (was.step !== s.step || was.mode !== s.mode || was.round !== s.round || was.q !== s.q) { s._stepT = s._t; s._hint = null; if (was.mode !== s.mode) s._touched = false; }
  s._was = shot(s);
}

function report(api, { name, data }) {
  switch (name) {
    case "job-opened": return api.emit("job-opened", data, "action");
    case "guess-made": return api.emit("guess-made", data, "action");
    case "tray-changed": return api.emit("tray-changed", data, "action");
    case "tray-turned": return api.emit("tray-turned", data, "action");
    case "tray-cut": return api.emit("tray-cut", data, "action");
    case "tray-joined": return api.emit("tray-joined", data, "action");
    case "part-counted": return api.emit("part-counted", data, "action");
    case "tile-chosen": return api.emit("tile-chosen", data, "action");
    case "help-asked": return api.emit("help-asked", data, "action");
    case "wall-folded": return api.emit("wall-folded", data, "action");
    case "question-asked": return api.emit("question-asked", data, "action");
    case "order-checked": return api.emit("order-checked", data, "result");
    case "cloth-checked": return api.emit("cloth-checked", data, "result");
    case "sum-answered": return api.emit("sum-answered", data, "result");
    case "fact-answered": return api.emit("fact-answered", data, "result");
    case "round-done": return api.emit("round-done", data, "result");
    case "pair-lit": return api.emit("pair-lit", data, "goal");
    case "table-full": return api.emit("table-full", data, "goal");
    case "job-done": return api.emit("job-done", data, "goal");
  }
}

/** Events of one action, from the scene or the panel. While a handle is dragged, only the end is reported. */
function after(s, api, events, holding = false) {
  react(s, events);
  for (const e of events) {
    if (holding && e.name === "tray-changed") s._held = e;
    else report(api, e);
  }
}
function run(s, api, id, holding = false) {
  wake(s);
  const events = act(s, id);
  after(s, api, events, holding);
  if (events.length) api.sync();
  return events.length > 0;
}
const hint = (s, text) => { s._hint = { text, t: s._t }; };

function step(s, dt) {
  wake(s);
  s._t += dt;
  const go = (key, want, speed) => { s[key] = Math.abs(want - s[key]) < 0.002 ? want : s[key] + (want - s[key]) * (1 - Math.exp(-speed * dt)); };
  const sig = `${s.mode}${s.round}${s.q}`;
  if (sig !== s._sig) {
    s._sig = sig;
    Object.assign(s, { _born: {}, _angle: 0, _strip: 1, _sweep: null, _count: [-9, -9], _shift: null, _new: true });
  }
  for (let i = 0; i < s.b; i++) for (let j = 0; j < s.a; j++) s._born[`${i},${j}`] ??= s._t + (s._new ? i * 0.03 : 0) + j * 0.035;
  s._new = false;
  for (const key in s._born) { const [i, j] = key.split(",").map(Number); if (i >= s.b || j >= s.a) delete s._born[key]; }
  if (s._drag?.kind !== "spin") {
    go("_angle", 0, 6);
    if (Math.abs(s._angle) < 0.03) { s._angle = 0; s._shift = null; s._strip = Math.min(1, s._strip + dt * 1.8); }
  }
  go("_gap", s.cutDir === "none" ? 0 : 1, 9);
  if (s._drag?.kind !== "fold") go("_fold", s.wall === 1 || s.wall === 2 ? 1 : 0, 3.2);
  go("_away", s.wall === 2 ? 1 : 0, 3);
  go("_cloth", s.mode === "hide" && s.step === "done" ? 1 : 0, s.mode === "hide" ? 3.5 : 60);
  if (s._fly && (s._fly.t += dt / 0.32) >= 1) s._fly = null;
  if (s._hint && s._t - s._hint.t > 3) s._hint = null;
}

// ---------- pointer ----------

const angleAt = (tr, p) => Math.atan2(p.y - tr.cy, p.x - tr.cx);
const mouldHome = (s, g) => { const m = mouldOf(s, g); return { x: m.x + m.w / 2, y: m.y + m.h / 2 }; };

function press(s, api, g, from) {
  if (s.b >= MAX) return hint(s, "Mâm đầy rồi, nhiều nhất là 10 hàng.");
  if (run(s, api, "add-row")) s._fly = { t: 0, from, row: s.b - 1 };
}

const pointer = {
  down(p, s, api, view) {
    wake(s);
    const g = geo(view);
    for (let i = 0; i < MODES.length; i++) if (inside(g.tab(i), p)) { run(s, api, `mode:${MODES[i]}`); return true; }
    const b = buttons(s, g).find(q => inside(q, p, g.small ? 2 : 4));
    if (b) { s._down = b.id; run(s, api, b.id); return true; }
    if (g.L && s.mode !== "drill" && inside(miniOf(g), p)) { run(s, api, "mode:drill"); return true; }
    if (s._drag) return false;
    if (hasMould(s)) {
      const m = mouldOf(s, g);
      if (inside(m, p, 14)) s._touched = true;
      if (!m.fixed && Math.hypot(p.x - m.knob.x, p.y - m.knob.y) < m.knob.r + 9) { s._drag = { kind: "knob", dx: p.x - m.knob.x }; return true; }
      if (inside(m, p, 4)) { s._drag = { kind: "mould", x: p.x, y: p.y, x0: p.x, y0: p.y }; return true; }
    }
    if (showsWall(s)) {
      const w = wallOf(g);
      if (s.wall === 0 && s.step === "act" && inside({ x: w.x, y: w.y, w: w.size, h: w.size }, p, 14)) { s._touched = true; s._drag = { kind: "fold", x0: p.x, y0: p.y }; return true; }
      const col = Math.floor((p.x - w.x) / w.t) + 1;
      const row = Math.floor((p.y - w.y) / w.t) + 1;
      if (s.wall === 3 && row >= 1 && row <= 9 && col >= 1 && col <= 9) { run(s, api, `tile:${row}x${col}`); return true; }
      return false;
    }
    const tr = trayOf(s, g);
    if (s.mode === "turn" && s.step === "act" && Math.hypot(p.x - tr.cx, p.y - tr.cy) < Math.hypot(tr.w, tr.h) / 2 + 30) {
      s._touched = true;
      s._drag = { kind: "spin", from: angleAt(tr, p), x0: p.x, y0: p.y };
      return true;
    }
    if (s.mode === "hide" && s.step === "act" && inside(tr.frame, p, 26)) { s._touched = true; s._drag = { kind: "ruler" }; pointer.move(p, s, api, view); return true; }
    if (canSet(s, "b") && (s.mode === "order" || s.mode === "more")) {
      const row = Math.floor((p.y - tr.top) / tr.cell);
      if (row >= 0 && row < s.b && p.x > tr.left - 8 && p.x < tr.left + tr.w + 8) { s._drag = { kind: "row", row, x: p.x, y: p.y, x0: p.x, y0: p.y }; return true; }
    }
    if (s.mode === "free") {
      const c = cornerOf(tr);
      if (Math.hypot(p.x - c.x, p.y - c.y) < (g.small ? 20 : 26)) { s._touched = true; s._drag = { kind: "corner", x0: p.x, y0: p.y, a: Math.max(1, s.a), b: Math.max(1, s.b) }; return true; }
    }
    if (canCut(s)) {
      const k = knobs(s, g, tr).find(q => Math.hypot(p.x - q.x, p.y - q.y) < q.r + 9);
      if (k) { s._touched = true; s._drag = { kind: "cut", dir: k.dir, at: k.at }; return true; }
      if (inside({ x: tr.left, y: tr.top, w: tr.w, h: tr.h }, p, tr.gap / 2 + tr.rim + 14)) { s._touched = true; s._drag = { kind: "swipe", x0: p.x, y0: p.y, x: p.x, y: p.y }; return true; }
    }
    return false;
  },
  move(p, s, api, view) {
    const d = s._drag;
    if (!d) return;
    const g = geo(view);
    const tr = trayOf(s, g);
    if (d.kind === "knob") { const m = mouldOf(s, g); const a = clamp(Math.round((p.x - d.dx - (m.knob.x - m.w) - m.grip - (g.small ? 10 : 18)) / m.cv), 0, MAX); if (a !== s.a) run(s, api, `set-a:${a}`, true); }
    else if (d.kind === "ruler") {
      const byRow = roundOf(s).ask === "b";
      const n = clamp(Math.round(byRow ? (p.y - tr.top) / tr.cell : (p.x - tr.left) / tr.cell), 1, MAX);
      if (n !== (byRow ? s.b : s.a)) run(s, api, `${byRow ? "set-b" : "set-a"}:${n}`, true);
    } else if (d.kind === "corner") {
      const a = clamp(d.a + Math.round((p.x - d.x0) / tr.cell), 0, MAX);
      const b = clamp(d.b + Math.round((p.y - d.y0) / tr.cell), 0, MAX);
      if (a !== s.a) run(s, api, `set-a:${a}`, true);
      if (b !== s.b) run(s, api, `set-b:${b}`, true);
    } else if (d.kind === "spin") {
      let da = angleAt(tr, p) - d.from;
      da = Math.atan2(Math.sin(da), Math.cos(da));
      s._angle = clamp(da, -Math.PI / 2, Math.PI / 2);
    } else if (d.kind === "cut") {
      const n = d.dir === "row" ? s.b : s.a;
      d.at = clamp(Math.round(d.dir === "row" ? (p.y - tr.top) / tr.cell : (p.x - tr.left) / tr.cell), 1, n - 1);
    } else if (d.kind === "fold") {
      const w = wallOf(g);
      s._fold = clamp((d.x0 - p.x + p.y - d.y0) / (w.size * 1.3), 0, 1);
    }
    Object.assign(d, { x: p.x, y: p.y });
  },
  up(p, s, api, view) {
    const d = s._drag;
    s._down = null;
    if (!d) return;
    const g = geo(view);
    const tr = trayOf(s, g);
    const moved = Math.hypot(p.x - (d.x0 ?? p.x), p.y - (d.y0 ?? p.y));
    if (d.kind === "spin") {
      if (moved < 6 || Math.abs(s._angle) > 0.7) { if (moved < 6) s._drag = null; run(s, api, "turn"); }
      else hint(s, "Quay thêm chút nữa cho nằm ngang hẳn nhé.");
    } else if (d.kind === "fold") { if (moved < 6 || s._fold > 0.4) run(s, api, "fold"); }
    else if (d.kind === "mould") {
      if (moved < 7) press(s, api, g, mouldHome(s, g));
      else if (p.y < g.bar.y - 4 && p.y > g.tabH && p.x < g.B.x) press(s, api, g, { x: p.x, y: p.y });
      else hint(s, "Thả khuôn lên mâm nhé.");
    } else if (d.kind === "row") {
      const out = p.x < tr.frame.x - tr.rim - 4 || p.x > tr.frame.x + tr.frame.w + tr.rim + 4 || p.y > tr.frame.y + tr.frame.h + tr.rim + 4 || p.y < tr.frame.y - tr.rim - 4;
      if (out) run(s, api, "drop-row");
      else if (moved > 8) hint(s, "Kéo hẳn ra ngoài mâm thì mới bớt được hàng.");
    } else if (d.kind === "cut") run(s, api, `cut:${d.dir}:${d.at}`);
    else if (d.kind === "swipe") swipe(s, api, tr, d, p, moved);
    s._drag = null;
    if (s._held) { report(api, s._held); s._held = null; }
    api.sync();
  },
  hover(p, s, api, view) {
    wake(s);
    const g = geo(view);
    const b = buttons(s, g).find(q => inside(q, p));
    s._hover = b?.id ?? null;
    s._hoverTab = MODES.findIndex((m, i) => inside(g.tab(i), p));
    let hot = !!b || s._hoverTab >= 0;
    if (!hot && hasMould(s)) { const m = mouldOf(s, g); hot = inside(m, p, 4) || Math.hypot(p.x - m.knob.x, p.y - m.knob.y) < m.knob.r + 6; s._hoverMould = hot; } else s._hoverMould = false;
    if (!hot) hot = !!p && inside(g.A, p) && s.step !== "guess";
    document.querySelector("canvas").style.cursor = hot ? "pointer" : "default";
  },
};

function swipe(s, api, tr, d, p, moved) {
  const mx = (d.x0 + p.x) / 2;
  const my = (d.y0 + p.y) / 2;
  if (moved < 9) { // a tap: count a part that was cut off, or cut at the nearest line
    const i = tr.parts && tr.plates.findIndex(q => inside({ x: q.x, y: q.y, w: q.cols * tr.cell, h: q.rows * tr.cell }, p, 4));
    if (tr.parts) { if (i >= 0 && !known(s)[i]) run(s, api, `tally:${i + 1}`); return; }
    if (s.b > 1) run(s, api, `cut:row:${clamp(Math.round((p.y - tr.top) / tr.cell), 1, s.b - 1)}`);
    else if (s.a > 1) run(s, api, `cut:col:${clamp(Math.round((p.x - tr.left) / tr.cell), 1, s.a - 1)}`);
    return;
  }
  const flat = Math.abs(p.x - d.x0) >= Math.abs(p.y - d.y0);
  const n = flat ? s.b : s.a;
  const pos = flat ? (my - tr.top) / tr.cell : (mx - tr.left) / tr.cell;
  if (n < 2) return hint(s, flat ? "Chỉ có 1 hàng, vuốt dọc để cắt nhé." : "Mỗi hàng chỉ có 1 cái, vuốt ngang để cắt nhé.");
  if (pos < -0.4 || pos > n + 0.4) return;
  run(s, api, `cut:${flat ? "row" : "col"}:${clamp(Math.round(pos), 1, n - 1)}`);
}

// ---------- drawing: things kept as pictures ----------

const kept = new Map();
/** Draw once at this size, then reuse the picture. */
function sprite(key, w, h, paint) {
  const k = `${key}|${w.toFixed(1)}|${h.toFixed(1)}|${dpr()}`;
  let c = kept.get(k);
  if (!c) {
    if (kept.size > 400) kept.clear();
    c = canvasOf(w * dpr(), h * dpr());
    const x = c.getContext("2d");
    x.scale(dpr(), dpr());
    paint(x, w, h);
    kept.set(k, c);
  }
  return c;
}

function box(ctx, x, y, w, h, r) { ctx.beginPath(); ctx.roundRect(x, y, w, h, Math.max(0, Math.min(r, w / 2, h / 2))); }

function scallop(ctx, R, n, depth) {
  ctx.beginPath();
  for (let i = 0; i <= n * 8; i++) {
    const a = (i / (n * 8)) * TAU;
    const r = R * (1 - depth + depth * Math.abs(Math.cos((a * n) / 2)));
    ctx.lineTo(Math.cos(a) * r, Math.sin(a) * r);
  }
  ctx.closePath();
}

/** One cake of radius about R around (0, 0). */
function cake(ctx, shape, c, R) {
  const fill = ctx.createRadialGradient(-R * 0.35, -R * 0.45, R * 0.1, 0, 0, R * 1.15);
  fill.addColorStop(0, c.light);
  fill.addColorStop(0.55, c.base);
  fill.addColorStop(1, c.dark);
  ctx.lineJoin = ctx.lineCap = "round";
  ctx.strokeStyle = c.line;
  const edge = Math.max(0.8, R * 0.08);
  const body = () => { ctx.fillStyle = fill; ctx.fill(); ctx.lineWidth = edge; ctx.stroke(); };
  if (shape === "ca") {
    ctx.beginPath(); ctx.moveTo(R * 0.45, 0); ctx.quadraticCurveTo(R * 0.9, -R * 0.75, R * 0.98, -R * 0.55); ctx.quadraticCurveTo(R * 0.8, 0, R * 0.98, R * 0.55); ctx.quadraticCurveTo(R * 0.9, R * 0.75, R * 0.45, 0); body();
    ctx.beginPath(); ctx.ellipse(-R * 0.18, 0, R * 0.78, R * 0.6, 0, 0, TAU); body();
    ctx.lineWidth = edge * 0.8;
    for (const [x, y] of [[0, -0.2], [0, 0.2], [0.28, 0]]) { ctx.beginPath(); ctx.arc(R * x, R * y, R * 0.2, -1.4, 1.4); ctx.stroke(); }
    ctx.beginPath(); ctx.arc(-R * 0.36, 0, R * 0.42, -1, 1); ctx.stroke();
    ctx.fillStyle = "#3a2210"; ctx.beginPath(); ctx.arc(-R * 0.6, -R * 0.14, R * 0.1, 0, TAU); ctx.fill();
    return;
  }
  if (shape === "heo") {
    for (const k of [-1, 1]) { ctx.beginPath(); ctx.moveTo(k * R * 0.3, -R * 0.62); ctx.lineTo(k * R * 0.78, -R * 0.92); ctx.lineTo(k * R * 0.76, -R * 0.3); ctx.closePath(); body(); }
    ctx.beginPath(); ctx.ellipse(0, R * 0.08, R * 0.88, R * 0.8, 0, 0, TAU); body();
    ctx.beginPath(); ctx.ellipse(0, R * 0.26, R * 0.36, R * 0.27, 0, 0, TAU); ctx.fillStyle = c.light; ctx.fill(); ctx.stroke();
    ctx.fillStyle = c.line;
    for (const k of [-1, 1]) { ctx.beginPath(); ctx.ellipse(k * R * 0.13, R * 0.26, R * 0.06, R * 0.1, 0, 0, TAU); ctx.fill(); ctx.beginPath(); ctx.arc(k * R * 0.4, -R * 0.12, R * 0.1, 0, TAU); ctx.fill(); }
    return;
  }
  if (shape === "vuong") {
    ctx.beginPath();
    const r = R * 0.86;
    const n = 4;
    for (let sideNo = 0; sideNo < 4; sideNo++) for (let i = 0; i < n * 6; i++) {
      const u = (i / (n * 6)) * 2 - 1;
      const v = r * (1 + 0.1 * Math.abs(Math.sin(((u + 1) / 2) * n * Math.PI)));
      const [x, y] = [[u * r, -v], [v, u * r], [-u * r, v], [-v, -u * r]][sideNo];
      ctx.lineTo(x, y);
    }
    ctx.closePath(); body();
    ctx.lineWidth = edge * 0.8;
    box(ctx, -R * 0.62, -R * 0.62, R * 1.24, R * 1.24, R * 0.12); ctx.stroke();
    ctx.beginPath(); for (let i = 0; i < 4; i++) { const a = (i * TAU) / 4; ctx.lineTo(Math.cos(a) * R * 0.5, Math.sin(a) * R * 0.5); } ctx.closePath(); ctx.stroke();
    ctx.beginPath(); ctx.arc(0, 0, R * 0.18, 0, TAU); ctx.fillStyle = c.line; ctx.fill();
    return;
  }
  scallop(ctx, R * 0.98, 12, 0.13); body();
  ctx.lineWidth = edge * 0.8;
  ctx.beginPath(); ctx.arc(0, 0, R * 0.68, 0, TAU); ctx.stroke();
  for (let i = 0; i < 6; i++) { const a = (i * TAU) / 6; ctx.beginPath(); ctx.ellipse(Math.cos(a) * R * 0.33, Math.sin(a) * R * 0.33, R * 0.2, R * 0.13, a, 0, TAU); ctx.stroke(); }
  ctx.fillStyle = c.line; ctx.beginPath(); ctx.arc(0, 0, R * 0.12, 0, TAU); ctx.fill();
}

function drawCake(ctx, s, x, y, cell, k = 1, alpha = 1, look = "") {
  if (k <= 0.02) return;
  const size = Math.max(4, cell);
  const pic = sprite(`cake-${s.shape}-${s.flavour}-${look}`, size, size, (c, w) => {
    c.translate(w / 2, w / 2);
    if (look === "chalk") { c.setLineDash([w * 0.09, w * 0.07]); c.lineWidth = Math.max(1.2, w * 0.05); c.strokeStyle = "#fffdf4"; c.fillStyle = "rgba(255,255,255,.35)"; c.beginPath(); c.arc(0, 0, w * 0.37, 0, TAU); c.fill(); c.stroke(); return; }
    if (look === "ghost") { c.setLineDash([w * 0.1, w * 0.08]); c.lineWidth = Math.max(1.2, w * 0.05); c.strokeStyle = "#ffe9a8"; c.beginPath(); c.arc(0, 0, w * 0.36, 0, TAU); c.stroke(); return; }
    c.fillStyle = "rgba(50,15,5,.32)"; c.beginPath(); c.ellipse(0, w * 0.09, w * 0.41, w * 0.38, 0, 0, TAU); c.fill();
    cake(c, s.shape, FLAVOUR[s.flavour], w * 0.415);
  });
  ctx.save();
  ctx.globalAlpha *= alpha;
  ctx.drawImage(pic, x - (size * k) / 2, y - (size * k) / 2, size * k, size * k);
  ctx.restore();
}

/** Cement tile: plain clay, washed-out pattern, or full pattern. The same for a pair and its partner. */
function tilePic(a, b, level, size) {
  const kind = Math.abs(a - b) % 5;
  const odd = Math.min(a, b) % 2;
  return sprite(`tile-${kind}-${odd}-${level}`, size, size, (c, w) => {
    const [main, soft] = TILE[kind];
    if (!level) {
      c.fillStyle = "#d8c6a4"; box(c, 0, 0, w, w, w * 0.1); c.fill();
      c.strokeStyle = "rgba(120,90,50,.35)"; c.lineWidth = Math.max(0.6, w * 0.03); c.beginPath(); c.moveTo(w * 0.2, w * 0.5); c.lineTo(w * 0.8, w * 0.5); c.moveTo(w * 0.5, w * 0.2); c.lineTo(w * 0.5, w * 0.8); c.stroke();
      return;
    }
    box(c, 0, 0, w, w, w * 0.1); c.clip();
    c.fillStyle = "#fff8e6"; c.fillRect(0, 0, w, w);
    c.globalAlpha = level === 1 ? 0.34 : 1;
    for (const [x, y] of [[0, 0], [w, 0], [w, w], [0, w]]) {
      c.fillStyle = main; c.beginPath(); c.arc(x, y, w * 0.42, 0, TAU); c.fill();
      c.fillStyle = soft; c.beginPath(); c.arc(x, y, w * 0.27, 0, TAU); c.fill();
      c.fillStyle = main; c.beginPath(); c.arc(x, y, w * 0.12, 0, TAU); c.fill();
    }
    c.fillStyle = main;
    for (const [x, y] of [[0.5, 0], [1, 0.5], [0.5, 1], [0, 0.5]]) { c.save(); c.translate(x * w, y * w); c.rotate(Math.PI / 4); const q = w * (odd ? 0.13 : 0.09); c.fillRect(-q / 2, -q / 2, q, q); c.restore(); }
    c.globalAlpha = 1;
  });
}

// ---------- drawing: people and place ----------

function backdrop(g) {
  return sprite("place", g.w, g.h, (c, w, h) => {
    // Hội An wall in the late afternoon
    const wall = c.createLinearGradient(0, 0, w, g.table);
    wall.addColorStop(0, "#f3c05c"); wall.addColorStop(0.55, "#ecab45"); wall.addColorStop(1, "#d98f31");
    c.fillStyle = wall; c.fillRect(0, 0, w, g.table);
    for (let i = 0; i < 70; i++) { c.fillStyle = i % 2 ? "rgba(255,240,200,.10)" : "rgba(130,70,15,.06)"; c.beginPath(); c.ellipse(rnd(i, 1) * w, rnd(i, 2) * g.table, 14 + rnd(i, 3) * 60, 5 + rnd(i, 4) * 16, 0, 0, TAU); c.fill(); }
    if (!g.small) {
      // the shop door behind grandma, and a shuttered window at the far end
      const shutter = (x, y, sw, sh, slats = 9) => {
        c.fillStyle = "#1d6e69"; c.fillRect(x, y, sw, sh);
        c.fillStyle = "#2a8b84"; c.fillRect(x + 4, y + 5, sw - 8, sh - 10);
        c.fillStyle = "#175b57"; for (let i = 0; i < slats; i++) c.fillRect(x + 8, y + 11 + (i * (sh - 20)) / slats, sw - 16, 3);
      };
      const y = g.tabH + 6;
      const dark = c.createLinearGradient(0, y, 0, g.table); dark.addColorStop(0, "#5a3018"); dark.addColorStop(1, "#8a5226");
      c.fillStyle = dark; c.fillRect(g.x0 + 32, y, 128, g.table - y);
      shutter(g.x0 + 6, y, 28, g.table - y); shutter(g.x0 + 158, y, 28, g.table - y);
      c.fillStyle = "#6b3a1a"; c.fillRect(g.x0 + 2, y - 7, 188, 8);
    }
    // the bench
    const wood = c.createLinearGradient(0, g.table, 0, h);
    wood.addColorStop(0, "#8f5a34"); wood.addColorStop(0.12, "#7a4a2a"); wood.addColorStop(1, "#5d351d");
    c.fillStyle = wood; c.fillRect(0, g.table, w, h - g.table);
    c.fillStyle = "rgba(255,225,170,.35)"; c.fillRect(0, g.table, w, 2);
    const plank = g.small ? 44 : 86;
    for (let y = g.table + plank; y < h; y += plank) { c.fillStyle = "rgba(40,18,8,.35)"; c.fillRect(0, y, w, 1.5); }
    c.strokeStyle = "rgba(50,22,8,.16)"; c.lineWidth = 1;
    for (let i = 0; i < (g.small ? 20 : 54); i++) { const y = g.table + 6 + rnd(i, 7) * (h - g.table); const x = rnd(i, 8) * w; const l = 40 + rnd(i, 9) * 160; c.beginPath(); c.moveTo(x, y); c.bezierCurveTo(x + l * 0.3, y + 3, x + l * 0.6, y - 3, x + l, y + 1); c.stroke(); }
    // flour left on the bench
    for (let i = 0; i < (g.small ? 26 : 90); i++) { c.fillStyle = `rgba(255,245,225,${0.05 + rnd(i, 5) * 0.12})`; c.beginPath(); c.arc(g.A.x + rnd(i, 1) * g.A.w, g.A.y + rnd(i, 2) * g.A.h, 0.8 + rnd(i, 3) * 2.4, 0, TAU); c.fill(); }
    // roof tiles at the very top and the line the lanterns hang from
    const rt = g.small ? 5 : 11;
    c.fillStyle = "#6f3a22"; c.fillRect(0, 0, w, rt * 0.5);
    for (let x = 0; x < w + rt; x += rt * 1.6) { c.fillStyle = "#a3512e"; c.beginPath(); c.arc(x, 0, rt * 0.8, 0, Math.PI); c.fill(); c.fillStyle = "rgba(255,220,170,.25)"; c.beginPath(); c.arc(x - 1, 0, rt * 0.4, 0, Math.PI); c.fill(); }
  });
}

/** Grandma's head and shoulders in a 150 × 150 box around (0, 0) = middle of the bottom edge. */
function grandma(c, t, mood) {
  const blink = (t * 0.27) % 1 > 0.965;
  c.save();
  c.translate(0, Math.sin(t * 1.6) * 1);
  c.lineJoin = c.lineCap = "round";
  // shoulders: plum blouse, apron straps
  c.fillStyle = "#7c4a86"; c.beginPath(); c.moveTo(-66, 4); c.bezierCurveTo(-64, -40, -36, -50, 0, -50); c.bezierCurveTo(36, -50, 64, -40, 66, 4); c.closePath(); c.fill();
  c.fillStyle = "#f7edd8"; c.beginPath(); c.moveTo(-34, 4); c.lineTo(-27, -24); c.quadraticCurveTo(0, -14, 27, -24); c.lineTo(34, 4); c.closePath(); c.fill();
  c.strokeStyle = "#f7edd8"; c.lineWidth = 6; c.beginPath(); c.moveTo(-27, -22); c.lineTo(-32, -46); c.moveTo(27, -22); c.lineTo(32, -46); c.stroke();
  // checked scarf (khăn rằn)
  c.fillStyle = "#e2b48c"; c.fillRect(-11, -62, 22, 16);
  c.save(); c.beginPath(); c.moveTo(-28, -50); c.quadraticCurveTo(0, -30, 28, -50); c.quadraticCurveTo(22, -62, 0, -52); c.quadraticCurveTo(-22, -62, -28, -50); c.closePath(); c.fillStyle = "#fdfaf2"; c.fill(); c.clip();
  c.strokeStyle = "rgba(35,40,50,.8)"; c.lineWidth = 2.4; for (let i = -8; i < 9; i++) { c.beginPath(); c.moveTo(i * 6 - 20, -70); c.lineTo(i * 6 + 20, -26); c.moveTo(i * 6 + 20, -70); c.lineTo(i * 6 - 20, -26); c.stroke(); }
  c.restore();
  // hair with a bun
  c.fillStyle = "#c9c5c2"; c.beginPath(); c.arc(0, -138, 15, 0, TAU); c.fill();
  c.beginPath(); c.ellipse(0, -94, 41, 42, 0, 0, TAU); c.fill();
  c.strokeStyle = "#d34a3a"; c.lineWidth = 4; c.beginPath(); c.arc(0, -134, 13, 0.5, Math.PI - 0.5); c.stroke();
  // face
  c.fillStyle = "#eec39b"; for (const k of [-1, 1]) { c.beginPath(); c.ellipse(k * 36, -88, 7, 10, 0, 0, TAU); c.fill(); }
  c.fillStyle = "#f3cda6"; c.beginPath(); c.ellipse(0, -86, 35, 37, 0, 0, TAU); c.fill();
  c.fillStyle = "#c9c5c2"; c.beginPath(); c.moveTo(-36, -92); c.bezierCurveTo(-34, -128, 34, -128, 36, -92); c.bezierCurveTo(24, -112, 6, -114, 0, -114); c.bezierCurveTo(-6, -114, -24, -112, -36, -92); c.fill();
  c.strokeStyle = "rgba(255,255,255,.5)"; c.lineWidth = 1.5; for (const k of [-1, 1]) { c.beginPath(); c.moveTo(0, -114); c.quadraticCurveTo(k * 22, -116, k * 33, -98); c.stroke(); }
  c.fillStyle = "rgba(226,110,90,.35)"; for (const k of [-1, 1]) { c.beginPath(); c.ellipse(k * 22, -72, 8, 5.5, 0, 0, TAU); c.fill(); }
  // eyes, glasses
  c.strokeStyle = c.fillStyle = "#4a2a14"; c.lineWidth = 2.4;
  for (const k of [-1, 1]) {
    if (blink || mood === "ok") { c.beginPath(); c.arc(k * 14, -84, 5, Math.PI + 0.3, -0.3); c.stroke(); } else { c.beginPath(); c.arc(k * 14, -86, 3.4, 0, TAU); c.fill(); }
    c.lineWidth = 1.8; c.beginPath(); c.arc(k * 14, -86, 10.5, 0, TAU); c.stroke(); c.lineWidth = 2.4;
    c.strokeStyle = "#8d8480"; c.beginPath(); c.moveTo(k * 7, -101 - (mood === "hmm" ? k * 0 + 2 : 0)); c.quadraticCurveTo(k * 14, -106, k * 21, -100); c.stroke(); c.strokeStyle = "#4a2a14";
  }
  c.lineWidth = 1.8; c.beginPath(); c.moveTo(-3.5, -87); c.quadraticCurveTo(0, -89, 3.5, -87); c.stroke();
  // nose, laugh lines, mouth
  c.strokeStyle = "rgba(150,90,50,.6)"; c.beginPath(); c.moveTo(-4, -75); c.quadraticCurveTo(0, -72, 4, -75); c.moveTo(-19, -70); c.quadraticCurveTo(-21, -62, -16, -57); c.moveTo(19, -70); c.quadraticCurveTo(21, -62, 16, -57); c.stroke();
  if (mood === "ok") { c.fillStyle = "#a33b2e"; c.beginPath(); c.moveTo(-12, -66); c.quadraticCurveTo(0, -70, 12, -66); c.quadraticCurveTo(8, -53, 0, -53); c.quadraticCurveTo(-8, -53, -12, -66); c.fill(); }
  else { c.strokeStyle = "#a33b2e"; c.lineWidth = 2.6; c.beginPath(); c.moveTo(-10, -64); c.quadraticCurveTo(0, mood === "hmm" ? -60 : -56, 10, -64); c.stroke(); }
  c.restore();
}

/** A ginger cat sitting, about 100 wide and 110 high, (0, 0) = middle of its base. */
function cat(c, t, happy) {
  const fur = "#e69138";
  const dark = "#b8651c";
  c.save();
  c.lineCap = c.lineJoin = "round";
  c.strokeStyle = fur; c.lineWidth = 11; c.beginPath(); c.moveTo(26, -10); c.bezierCurveTo(62, -8, 58, -44, 46 + Math.sin(t * 1.4) * 8, -56); c.stroke();
  c.strokeStyle = dark; c.lineWidth = 11; c.beginPath(); c.moveTo(48 + Math.sin(t * 1.4) * 7, -50); c.lineTo(46 + Math.sin(t * 1.4) * 8, -56); c.stroke();
  c.fillStyle = fur; c.beginPath(); c.moveTo(-32, 0); c.bezierCurveTo(-40, -44, -22, -64, 0, -64); c.bezierCurveTo(22, -64, 40, -44, 32, 0); c.closePath(); c.fill();
  c.fillStyle = "#fbe8cc"; c.beginPath(); c.ellipse(0, -22, 15, 22, 0, 0, TAU); c.fill();
  for (const k of [-1, 1]) { c.fillStyle = "#fbe8cc"; c.beginPath(); c.ellipse(k * 13, -3, 10, 6, 0, 0, TAU); c.fill(); }
  c.translate(0, -76 + Math.sin(t * 2) * 0.8);
  c.rotate(Math.sin(t * 0.7) * 0.05);
  for (const k of [-1, 1]) { c.fillStyle = fur; c.beginPath(); c.moveTo(k * 31, -6); c.lineTo(k * 28, -38); c.lineTo(k * 6, -24); c.closePath(); c.fill(); c.fillStyle = "#f3b6a0"; c.beginPath(); c.moveTo(k * 25, -14); c.lineTo(k * 24.5, -30); c.lineTo(k * 13, -22); c.closePath(); c.fill(); }
  c.fillStyle = fur; c.beginPath(); c.ellipse(0, 0, 33, 28, 0, 0, TAU); c.fill();
  c.strokeStyle = dark; c.lineWidth = 3.4; c.beginPath(); c.moveTo(0, -26); c.lineTo(0, -16); c.moveTo(-8, -25); c.lineTo(-7, -18); c.moveTo(8, -25); c.lineTo(7, -18); c.moveTo(-32, -2); c.lineTo(-24, -1); c.moveTo(32, -2); c.lineTo(24, -1); c.stroke();
  c.fillStyle = "#fbe8cc"; c.beginPath(); c.ellipse(-6, 11, 9, 7, 0, 0, TAU); c.ellipse(6, 11, 9, 7, 0, 0, TAU); c.fill();
  c.strokeStyle = c.fillStyle = "#3b2010"; c.lineWidth = 2.4;
  for (const k of [-1, 1]) { if (happy || (t * 0.31) % 1 > 0.96) { c.beginPath(); c.arc(k * 13, -1, 5, Math.PI + 0.3, -0.3); c.stroke(); } else { c.beginPath(); c.ellipse(k * 13, -3, 3.6, 4.8, 0, 0, TAU); c.fill(); } }
  c.fillStyle = "#d4604c"; c.beginPath(); c.moveTo(-3.5, 5); c.lineTo(3.5, 5); c.lineTo(0, 9); c.closePath(); c.fill();
  c.lineWidth = 1.6; c.beginPath(); c.moveTo(-6, 12); c.quadraticCurveTo(-3, 16, 0, 12); c.quadraticCurveTo(3, 16, 6, 12); c.stroke();
  c.strokeStyle = "rgba(80,45,20,.6)"; c.lineWidth = 1.1; for (const k of [-1, 1]) for (const d of [-3, 3]) { c.beginPath(); c.moveTo(k * 16, 9 + d * 0.4); c.lineTo(k * 38, 7 + d * 1.6); c.stroke(); }
  c.restore();
}

// ---------- drawing: lanterns ----------

function glyph(c, mode, r) {
  c.strokeStyle = c.fillStyle = "#fff6dc";
  c.lineWidth = Math.max(1.4, r * 0.17);
  c.lineCap = c.lineJoin = "round";
  if (mode === "order") { for (let i = -1; i <= 1; i++) for (let j = -1; j <= 1; j++) { c.beginPath(); c.arc(j * r * 0.42, i * r * 0.42, r * 0.14, 0, TAU); c.fill(); } }
  else if (mode === "turn") { c.beginPath(); c.arc(0, 0, r * 0.48, -0.5, 4); c.stroke(); c.beginPath(); c.moveTo(r * 0.62, -r * 0.62); c.lineTo(r * 0.46, -r * 0.16); c.lineTo(r * 0.02, -r * 0.34); c.stroke(); }
  else if (mode === "cut") scissors(c, r * 0.62);
  else if (mode === "hide") { c.beginPath(); c.moveTo(-r * 0.5, -r * 0.55); c.lineTo(-r * 0.42, -r * 0.02); c.arc(0, r * 0.1, r * 0.45, Math.PI, 0, true); c.lineTo(r * 0.5, -r * 0.55); c.lineTo(r * 0.16, -r * 0.3); c.lineTo(-r * 0.16, -r * 0.3); c.closePath(); c.stroke(); for (const k of [-1, 1]) { c.beginPath(); c.arc(k * r * 0.18, r * 0.05, r * 0.08, 0, TAU); c.fill(); } }
  else if (mode === "more") { c.beginPath(); c.moveTo(-r * 0.45, 0); c.lineTo(r * 0.45, 0); c.moveTo(0, -r * 0.45); c.lineTo(0, r * 0.45); c.stroke(); }
  else if (mode === "drill") { const q = r * 0.46; c.strokeRect(-q, -q, 2 * q, 2 * q); c.beginPath(); c.moveTo(-q, 0); c.lineTo(q, 0); c.moveTo(0, -q); c.lineTo(0, q); c.stroke(); }
  else { c.beginPath(); for (let i = 0; i < 10; i++) { const a = -Math.PI / 2 + (i * TAU) / 10; const q = r * (i % 2 ? 0.26 : 0.6); c.lineTo(Math.cos(a) * q, Math.sin(a) * q); } c.closePath(); c.fill(); }
}

function scissors(c, r) {
  c.save();
  c.lineWidth = Math.max(1.3, r * 0.24);
  c.beginPath(); c.moveTo(-r * 0.35, r * 0.4); c.lineTo(r * 0.75, -r * 0.6); c.moveTo(-r * 0.35, -r * 0.4); c.lineTo(r * 0.75, r * 0.6); c.stroke();
  for (const k of [-1, 1]) { c.beginPath(); c.arc(-r * 0.62, k * r * 0.5, r * 0.32, 0, TAU); c.stroke(); }
  c.restore();
}

function lanterns(ctx, s, g) {
  const { small } = g;
  const r = small ? 12.5 : 23;
  const sag = i => { const u = (i + 0.5) / MODES.length; return (small ? 3 : 8) + Math.sin(u * Math.PI) * (small ? 2 : 7); };
  ctx.strokeStyle = "#5c3216"; ctx.lineWidth = small ? 1 : 2;
  ctx.beginPath(); ctx.moveTo(g.x0, small ? 2 : 5); for (let i = 0; i < MODES.length; i++) { const q = g.tab(i); ctx.lineTo(q.x + q.w / 2, sag(i)); } ctx.lineTo(g.x0 + g.W, small ? 2 : 5); ctx.stroke();
  MODES.forEach((mode, i) => {
    const q = g.tab(i);
    const on = s.mode === mode;
    const job = JOBS.indexOf(mode);
    const lit = job >= 0 && s.lamps[job] === "1";
    const since = s._t - (s._lampT[job] ?? -99);
    const x = q.x + q.w / 2;
    const y = sag(i) + r + (small ? 3 : 9);
    ctx.save();
    ctx.translate(x, sag(i));
    ctx.rotate(Math.sin(s._t * 1.3 + i) * (on ? 0.05 : 0.02));
    ctx.translate(0, y - sag(i));
    if (lit) {
      const power = 0.75 + 0.1 * Math.sin(s._t * 3 + i) + Math.max(0, 1 - since / 1.6) * 0.9;
      const R = r * (small ? 1.7 : 2.1) * (0.9 + power * 0.2);
      const halo = ctx.createRadialGradient(0, 0, r * 0.4, 0, 0, R);
      halo.addColorStop(0, `rgba(255,250,200,${Math.min(1, power)})`); halo.addColorStop(1, "rgba(255,240,170,0)");
      ctx.fillStyle = halo; ctx.fillRect(-R, -R, 2 * R, 2 * R);
      if (since < 1.6) for (let k = 0; k < 12; k++) { const a = (k * TAU) / 12; const d = r * (1 + easeOut(since / 1.6) * 1.9); ctx.fillStyle = `rgba(255,236,150,${1 - since / 1.6})`; ctx.beginPath(); ctx.arc(Math.cos(a) * d, Math.sin(a) * d, r * 0.13, 0, TAU); ctx.fill(); }
    }
    const color = LAMP[mode];
    ctx.strokeStyle = "#5c3216"; ctx.lineWidth = 1.2; ctx.beginPath(); ctx.moveTo(0, -r - 6); ctx.lineTo(0, -r * 0.8); ctx.stroke();
    const silk = ctx.createRadialGradient(0, 0, r * 0.1, 0, 0, r * 1.15);
    if (lit) { silk.addColorStop(0, "#fff3b0"); silk.addColorStop(0.45, color); silk.addColorStop(1, color); } else { silk.addColorStop(0, color); silk.addColorStop(1, color); }
    ctx.fillStyle = silk; ctx.beginPath(); ctx.ellipse(0, 0, r * 1.08, r * 0.92, 0, 0, TAU); ctx.fill();
    if (!lit) { ctx.fillStyle = "rgba(70,45,30,.42)"; ctx.fill(); }
    ctx.strokeStyle = "rgba(255,245,210,.32)"; ctx.lineWidth = 1; for (const k of [0.35, 0.75]) { ctx.beginPath(); ctx.ellipse(0, 0, r * 1.08 * k, r * 0.92, 0, 0, TAU); ctx.stroke(); }
    ctx.fillStyle = "#e8b94a"; box(ctx, -r * 0.42, -r * 1.02, r * 0.84, r * 0.2, 2); ctx.fill(); box(ctx, -r * 0.42, r * 0.82, r * 0.84, r * 0.2, 2); ctx.fill();
    glyph(ctx, mode, r * (lit ? 0.9 : 0.86));
    ctx.restore();
    const ty = g.tabH - (small ? 6.5 : 13);
    const size = small ? 11 : 14;
    if (on) { font(ctx, size, 800); const tw = ctx.measureText(TABS[mode]).width + (small ? 10 : 20); ctx.fillStyle = "#145551"; box(ctx, x - tw / 2, ty - size * 0.72, tw, size * 1.44, size); ctx.fill(); }
    else if (s._hoverTab === i) { ctx.fillStyle = "rgba(255,250,230,.55)"; box(ctx, x - q.w * 0.36, ty - size * 0.72, q.w * 0.72, size * 1.44, size); ctx.fill(); }
    write(ctx, TABS[mode], x, ty, size, on ? "#fff6dc" : INK, { weight: 800, max: q.w - 2 });
  });
}

function bubble(ctx, s, g) {
  const t = talk(s);
  const { small } = g;
  const said = s._hint ? { ...t, sub: s._hint.text } : t;
  const y = g.tabH + (small ? 1 : 4);
  const h = g.talkH - (small ? 5 : 20);
  const x = g.x0 + (small ? 44 : 196);
  const w = g.x0 + g.W - x - (small ? 4 : 14);
  ctx.save();
  if (small) {
    ctx.beginPath(); ctx.arc(g.x0 + 22, y + h / 2, 18.5, 0, TAU); ctx.fillStyle = "#8a5226"; ctx.fill(); ctx.save(); ctx.clip();
    ctx.translate(g.x0 + 22, y + h / 2 + 32); ctx.scale(0.37, 0.37); grandma(ctx, s._t, t.mood); ctx.restore(); ctx.strokeStyle = "#6b3a1a"; ctx.lineWidth = 2; ctx.stroke();
  } else { ctx.save(); ctx.beginPath(); ctx.rect(g.x0, 0, 200, g.table); ctx.clip(); ctx.translate(g.x0 + 96, g.table + 4); ctx.scale(0.7, 0.7); grandma(ctx, s._t, t.mood); ctx.restore(); }
  ctx.shadowColor = "rgba(80,40,10,.28)"; ctx.shadowBlur = small ? 4 : 12; ctx.shadowOffsetY = small ? 1 : 4;
  ctx.fillStyle = "#fffaf0"; box(ctx, x, y, w, h, small ? 11 : 20); ctx.fill();
  ctx.beginPath(); const ty = y + h * (small ? 0.5 : 0.62); ctx.moveTo(x + 3, ty - 8); ctx.lineTo(x - (small ? 6 : 16), ty + 1); ctx.lineTo(x + 3, ty + 8); ctx.fill();
  ctx.shadowColor = "transparent";
  if (t.mood === "ok") { ctx.strokeStyle = "#2f8f5b"; ctx.lineWidth = small ? 1.8 : 3; box(ctx, x + 1, y + 1, w - 2, h - 2, small ? 10 : 19); ctx.stroke(); }
  speech(ctx, said.say, said.sub, { x: x + (small ? 9 : 24), y: y + (small ? 2 : 6), w: w - (small ? 16 : 44), h: h - (small ? 4 : 12) }, small ? 14 : 25, small ? 11 : 15, INK);
  ctx.restore();
}

// ---------- drawing: the tray ----------

function plate(ctx, x, y, w, h, rim, small) {
  ctx.save();
  ctx.shadowColor = "rgba(20,8,2,.45)"; ctx.shadowBlur = small ? 5 : 14; ctx.shadowOffsetY = small ? 2 : 6;
  ctx.fillStyle = "#b07c34"; box(ctx, x - rim, y - rim, w + 2 * rim, h + 2 * rim, rim * 1.6); ctx.fill();
  ctx.restore();
  ctx.strokeStyle = "#e6bd72"; ctx.lineWidth = rim * 0.28; box(ctx, x - rim * 0.62, y - rim * 0.62, w + rim * 1.24, h + rim * 1.24, rim * 1.2); ctx.stroke();
  const weave = sprite("weave", 12, 12, c => { c.fillStyle = "#e2c284"; c.fillRect(0, 0, 12, 12); c.fillStyle = "#d3ae69"; c.fillRect(0, 0, 6, 6); c.fillRect(6, 6, 6, 6); c.strokeStyle = "rgba(120,80,25,.25)"; c.lineWidth = 0.8; for (const q of [2, 4]) { c.beginPath(); c.moveTo(0, q); c.lineTo(6, q); c.moveTo(6, q + 6); c.lineTo(12, q + 6); c.moveTo(q + 6, 0); c.lineTo(q + 6, 6); c.moveTo(q, 6); c.lineTo(q, 12); c.stroke(); } });
  ctx.save();
  box(ctx, x - rim * 0.3, y - rim * 0.3, w + rim * 0.6, h + rim * 0.6, rim * 0.6); ctx.clip();
  const p = ctx.createPattern(weave, "repeat");
  p.setTransform(new DOMMatrix().scale(1 / dpr()));
  ctx.fillStyle = p; ctx.fillRect(x - rim, y - rim, w + 2 * rim, h + 2 * rim);
  ctx.restore();
}

/** One paper box holding a whole group. */
function carton(ctx, x, y, w, h, part, alpha = 1, empty = false) {
  if (alpha <= 0.01) return;
  const m = Math.max(1, Math.min(w, h) * 0.035);
  ctx.save();
  ctx.globalAlpha *= alpha;
  const [top, low] = BOX[part];
  const f = ctx.createLinearGradient(0, y, 0, y + h); f.addColorStop(0, low); f.addColorStop(0.25, top); f.addColorStop(1, low);
  ctx.fillStyle = f; box(ctx, x + m, y + m, w - 2 * m, h - 2 * m, Math.min(w, h) * 0.2); ctx.fill();
  ctx.strokeStyle = "#eec25a"; ctx.lineWidth = Math.max(1, m * 0.9); ctx.stroke();
  if (empty) { const q = Math.min(w, h) * 0.18; ctx.fillStyle = "rgba(40,8,8,.55)"; box(ctx, x + q, y + q, w - 2 * q, h - 2 * q, q * 0.6); ctx.fill(); ctx.fillStyle = "rgba(255,235,200,.75)"; box(ctx, x + q * 1.5, y + h - q * 2, w - 3 * q, q * 0.7, 2); ctx.fill(); }
  ctx.restore();
}

const bump = u => (u > 0 && u < 1 ? Math.sin(u * Math.PI) : 0);

function drawTray(ctx, s, g) {
  const tr = trayOf(s, g);
  const { cell, rim } = tr;
  const { small } = g;
  const d = s._drag;
  const wrong = wrongTally(s);
  const chalky = s.mode === "hide" && s.step === "act";
  ctx.save();
  if (s._angle) {
    const [cx, cy] = [tr.left + tr.w / 2, tr.top + tr.h / 2];
    if (s._shift && s.mode === "free") { const k = Math.abs(s._angle) / (Math.PI / 2); ctx.translate(((s._shift.a - s.a) * cell * k) / 2, ((s._shift.b - s.b) * cell * k) / 2); }
    ctx.translate(cx, cy); ctx.rotate(s._angle); ctx.translate(-cx, -cy);
  }

  if (s.mode === "free" && !s._angle) {
    ctx.fillStyle = "rgba(255,232,185,.22)";
    for (let i = 0; i < MAX; i++) for (let j = 0; j < MAX; j++) if (i >= s.b || j >= s.a) { ctx.beginPath(); ctx.arc(tr.left + (j + 0.5) * cell, tr.top + (i + 0.5) * cell, cell * 0.08, 0, TAU); ctx.fill(); }
  }

  if (tr.parts) for (const q of tr.plates) plate(ctx, q.x, q.y, q.cols * cell, q.rows * cell, rim, small);
  else plate(ctx, tr.frame.x, tr.frame.y, tr.frame.w, tr.frame.h, rim, small);

  // room for a group that is still to come
  const slot = (row, strong) => { ctx.save(); ctx.setLineDash([5, 4]); ctx.strokeStyle = strong ? "#fff3c4" : "rgba(120,60,15,.55)"; ctx.lineWidth = strong ? 3 : 1.5; box(ctx, tr.left + 2, tr.top + row * cell + 2, tr.w - 4, cell - 4, cell * 0.2); if (strong) { ctx.fillStyle = "rgba(255,240,190,.5)"; ctx.fill(); } ctx.stroke(); ctx.restore(); };
  if (hasMould(s) && s.b < MAX) {
    const over = d?.kind === "mould" && d.y < g.bar.y - 4;
    if (s.mode === "more") for (let i = s.b; i < roundOf(s).to; i++) slot(i, over && i === s.b);
    else if (over && (s.b + 1) * cell <= tr.frame.h + 1) slot(s.b, true);
  }

  // the groups, and the cakes in them
  const rowShift = i => (d?.kind === "row" && d.row === i ? [d.x - d.x0, d.y - d.y0] : [0, 0]);
  const paintRow = (q, r) => {
    const i = q.i0 + r;
    if (chalky && i > 0 && roundOf(s).ask === "b") return;
    const [dx, dy] = rowShift(i);
    const y = q.y + r * cell + dy;
    const birth = clamp((s._t - (s._born[`${i},0`] ?? (s.a ? -9 : s._stepT))) / 0.25, 0, 1);
    carton(ctx, q.x + dx, y, Math.max(1, chalky && roundOf(s).ask === "a" ? 1 : q.cols) * cell, cell, q.part, s._strip * birth * (wrong && wrong.by === "row" && i >= wrong.full + (wrong.rest ? 1 : 0) ? 0.45 : 1), !q.cols);
    for (let j = q.j0; j < q.j0 + q.cols; j++) {
      if (chalky && roundOf(s).ask === "a" && j > 0) continue;
      const age = s._t - (s._born[`${i},${j}`] ?? s._t);
      const sweep = s._sweep != null ? bump((s._t - s._sweep - i * 0.24) / 0.4) : 0;
      const count = tr.parts ? bump((s._t - s._count[q.part] - r * 0.22) / 0.36) : 0;
      const k = (age >= 0.28 ? 1 : age <= 0 ? 0 : backOut(age / 0.28)) * (1 + 0.16 * Math.max(sweep, count));
      const has = !wrong || (wrong.by === "col" ? j < wrong.full : i < wrong.full || (i === wrong.full && j < wrong.rest));
      const x = q.x + (j - q.j0 + 0.5) * cell + dx;
      if (s._angle) { ctx.save(); ctx.translate(x, y + cell / 2); ctx.rotate(-s._angle); drawCake(ctx, s, 0, 0, cell, k); ctx.restore(); }
      else drawCake(ctx, s, x, y + cell / 2, cell, k, has ? 1 : 0.28);
    }
  };
  if (s._strip < 1) for (const q of tr.plates) for (let j = 0; j < q.cols; j++) carton(ctx, q.x + j * cell, q.y, cell, q.rows * cell, q.part, 1 - s._strip);
  for (const q of tr.plates) for (let r = 0; r < q.rows; r++) if (!(d?.kind === "row" && d.row === q.i0 + r)) paintRow(q, r);

  // the learner's number is larger than the tray: ghost cakes outside it
  if (wrong?.extraRows) for (let j = 0; j < s.a; j++) drawCake(ctx, s, tr.left + (j + 0.5) * cell, tr.top + (s.b + 0.5) * cell + rim, cell, 1, 1, "ghost");
  if (wrong?.extraCols) for (let i = 0; i < s.b; i++) drawCake(ctx, s, tr.left + (s.a + 0.5) * cell + rim, tr.top + (i + 0.5) * cell, cell, 1, 1, "ghost");
  ctx.restore();

  if (s.mode === "hide") drawCloth(ctx, s, g, tr);
  tr.pulled = d?.kind === "row" ? () => { ctx.save(); ctx.shadowColor = "rgba(0,0,0,.4)"; ctx.shadowBlur = 12; paintRow(tr.plates[0], d.row); ctx.restore(); } : null;

  drawCounts(ctx, s, g, tr, wrong);
  if (!small) drawBrackets(ctx, s, tr);
  drawCutTools(ctx, s, g, tr);
  if (s.mode === "free" && !s._angle) {
    const c = cornerOf(tr);
    handle(ctx, c.x, c.y, small ? 10 : 14, d?.kind === "corner", k => { k.rotate(Math.PI / 4); arrows(k, small ? 6 : 8); });
  }
  return tr;
}

function handle(ctx, x, y, r, held, paint, color = "#145551") {
  ctx.save();
  ctx.translate(x, y);
  ctx.shadowColor = "rgba(0,0,0,.4)"; ctx.shadowBlur = held ? 10 : 4; ctx.shadowOffsetY = 2;
  if (held) ctx.scale(1.15, 1.15);
  ctx.fillStyle = color; ctx.beginPath(); ctx.arc(0, 0, r, 0, TAU); ctx.fill();
  ctx.shadowColor = "transparent"; ctx.strokeStyle = "#fff6dc"; ctx.lineWidth = 2; ctx.stroke();
  ctx.lineCap = ctx.lineJoin = "round"; ctx.fillStyle = "#fff6dc";
  paint(ctx);
  ctx.restore();
}
/** ◂ ▸ along x. */
function arrows(c, l) { c.beginPath(); for (const k of [-1, 1]) { c.moveTo(k * l, 0); c.lineTo(k * l * 0.3, -l * 0.55); c.lineTo(k * l * 0.3, l * 0.55); c.closePath(); } c.fill(); }

function drawCounts(ctx, s, g, tr, wrong) {
  if (Math.abs(s._angle) > 0.04 || s._strip < 0.85) return;
  const { cell, rim } = tr;
  const size = g.small ? Math.min(13, cell * 0.62) : Math.min(24, cell * 0.52);
  const put = (text, x, y, align, t0) => {
    if (!text) return;
    const u = clamp((s._t - t0) / 0.2, 0, 1);
    if (!u) return;
    font(ctx, size * lerp(1.7, 1, u), 800);
    ctx.textAlign = align; ctx.textBaseline = "middle"; ctx.lineJoin = "round";
    ctx.strokeStyle = "rgba(50,22,8,.75)"; ctx.lineWidth = size * 0.3; ctx.strokeText(text, x, y);
    ctx.fillStyle = "#ffe9a6"; ctx.fillText(text, x, y);
  };
  if (tr.parts) {
    if (s._gap < 0.9) return;
    tr.plates.forEach((q, p) => {
      const leftSide = s.cutDir === "col" && !p;
      partCounts(s, p).forEach((v, r) => put(v, leftSide ? q.x - rim - 4 : q.x + q.cols * cell + rim + 4, q.y + (r + 0.5) * cell, leftSide ? "right" : "left", s._count[p] + r * 0.22));
    });
    return;
  }
  if (s.mode === "hide" && s.step === "done" && s._cloth < 0.9) return;
  const d = s._drag;
  const edge = (tr.frame.x + tr.frame.w) + rim + (g.small ? 4 : 8);
  rowCounts(s).forEach((v, i) => { if (d?.kind !== "row" || i < d.row) put(v, edge, tr.top + (i + 0.5) * cell, "left", Math.max(s._born[`${i},0`] ?? -9, s._sweep != null ? s._sweep + i * 0.24 : -9)); });
  if (!wrong) return;
  // the number the learner gave, beside the cakes it reaches
  const n = String(s.tried.at(-1));
  const tag = (x, y, text) => { font(ctx, size, 800); const w = ctx.measureText(text).width + size * 0.8; const cx = Math.min(x + w / 2, g.B.x - w / 2 - 1); ctx.fillStyle = "#fff6df"; box(ctx, cx - w / 2, y - size * 0.75, w, size * 1.5, size * 0.5); ctx.fill(); ctx.strokeStyle = "#c2572a"; ctx.lineWidth = 2; ctx.stroke(); write(ctx, text, cx, y + 0.5, size, "#a8431c", { weight: 800 }); };
  if (wrong.by === "col") tag(tr.left + wrong.full * cell + (wrong.extraCols ? cell + rim : 0) - size, tr.top - (g.small ? 2 : 14), n);
  else if (wrong.extraRows) tag(edge - 2, tr.top + (s.b + 0.5) * cell + rim, n);
  else if (wrong.over) tag(edge - 2, tr.top + (s.b - 0.5) * cell, n);
  else if (s.a && (wrong.full || wrong.rest)) tag(edge - 2, tr.top + (wrong.full + (wrong.rest ? 0.5 : -0.5)) * cell, n);
}

/** "mỗi hàng 5 cái" above and "4 hàng" at the side: the two factors, in their own colours. */
function drawBrackets(ctx, s, tr) {
  if (s._angle || s._strip < 0.9 || canCut(s) || s.cutDir !== "none") return;
  const hidden = s.mode === "hide" && s.step === "act" ? roundOf(s).ask : "";
  const group = s.mode === "order" ? "hộp" : "hàng";
  const line = (pts, color) => { ctx.strokeStyle = color; ctx.lineWidth = 2.5; ctx.beginPath(); pts.forEach(([x, y], i) => (i ? ctx.lineTo(x, y) : ctx.moveTo(x, y))); ctx.stroke(); };
  const chip = (text, x, y, color) => { font(ctx, 14, 800); const w = ctx.measureText(text).width + 16; ctx.fillStyle = "#fff6df"; box(ctx, x - w / 2, y - 11, w, 22, 11); ctx.fill(); write(ctx, text, x, y, 14, color, { weight: 800 }); };
  if (s.b && s.a && hidden !== "a") { const y = tr.top - tr.rim - 5; line([[tr.left + 3, y], [tr.left + 3, y - 6], [tr.left + tr.w - 3, y - 6], [tr.left + tr.w - 3, y]], "#ffbf73"); chip(`mỗi ${group} ${s.a} cái`, tr.left + tr.w / 2, y - 10, ROLE.a); }
  if (s.b && hidden !== "b") { const x = tr.frame.x - tr.rim - 6; line([[x, tr.top + 3], [x - 6, tr.top + 3], [x - 6, tr.top + tr.h - 3], [x, tr.top + tr.h - 3]], "#7fd6cd"); ctx.save(); ctx.translate(x - 14, tr.top + tr.h / 2); ctx.rotate(-Math.PI / 2); chip(`${s.b} ${group}`, 0, 0, ROLE.b); ctx.restore(); }
}

function drawCutTools(ctx, s, g, tr) {
  if (!canCut(s) || s._angle) return;
  const d = s._drag;
  const pull = d?.kind === "cut";
  let show = pull ? { dir: d.dir, at: d.at } : null;
  if (d?.kind === "swipe" && Math.hypot(d.x - d.x0, d.y - d.y0) > 9) {
    const flat = Math.abs(d.x - d.x0) >= Math.abs(d.y - d.y0);
    const n = flat ? s.b : s.a;
    if (n > 1) show = { dir: flat ? "row" : "col", at: clamp(Math.round(flat ? ((d.y + d.y0) / 2 - tr.top) / tr.cell : ((d.x + d.x0) / 2 - tr.left) / tr.cell), 1, n - 1) };
    ctx.strokeStyle = "rgba(255,255,255,.8)"; ctx.lineWidth = 3; ctx.lineCap = "round"; ctx.beginPath(); ctx.moveTo(d.x0, d.y0); ctx.lineTo(d.x, d.y); ctx.stroke();
  }
  if (show) {
    const row = show.dir === "row";
    const v = (row ? tr.top : tr.left) + show.at * tr.cell;
    ctx.strokeStyle = "#f6ffe0"; ctx.lineWidth = g.small ? 3 : 5; ctx.lineCap = "round"; ctx.beginPath();
    if (row) { ctx.moveTo(tr.left - tr.rim, v); ctx.lineTo(tr.left + tr.w + tr.rim, v); } else { ctx.moveTo(v, tr.top - tr.rim); ctx.lineTo(v, tr.top + tr.h + tr.rim); }
    ctx.stroke();
    // how the side is shared out: 5 + 3
    const n = row ? s.b : s.a;
    const text = `${show.at} + ${n - show.at}`;
    const size = g.small ? 14 : 20;
    font(ctx, size, 800); const w = ctx.measureText(text).width + 14;
    const x = tr.left + tr.w / 2; const y = tr.top + tr.h / 2;
    ctx.fillStyle = "#fff6df"; box(ctx, x - w / 2, y - size * 0.8, w, size * 1.6, size * 0.6); ctx.fill(); write(ctx, text, x, y, size, row ? ROLE.b : ROLE.a, { weight: 800 });
  }
  for (const k of knobs(s, g, tr)) {
    const idle = s.cutDir === "none" && !d ? 0.5 + 0.5 * Math.sin(s._t * 4) : 0;
    if (idle) { ctx.strokeStyle = `rgba(255,246,220,${0.5 * idle})`; ctx.lineWidth = 3; ctx.beginPath(); ctx.arc(k.x, k.y, k.r + 2 + 3 * idle, 0, TAU); ctx.stroke(); }
    handle(ctx, k.x, k.y, k.r, pull && d.dir === k.dir, c => { c.strokeStyle = "#fff6dc"; if (k.dir === "col") c.rotate(Math.PI / 2); scissors(c, k.r * 0.6); });
  }
}

function drawCloth(ctx, s, g, tr) {
  const r = roundOf(s);
  const { cell, rim } = tr;
  const byRow = r.ask === "b";
  const f = tr.frame;
  const gone = easeOut(s._cloth);
  const w = byRow ? f.w + rim * 1.2 : f.w - cell + rim * 0.8;
  const h = byRow ? f.h - cell + rim * 0.8 : f.h + rim * 1.2;
  const x = byRow ? f.x - rim * 0.6 : f.x + cell;
  const y = byRow ? f.y + cell : f.y - rim * 0.6;
  if (gone < 0.99) {
    ctx.save();
    ctx.globalAlpha = 1 - gone;
    ctx.translate(byRow ? 0 : gone * cell * 3, byRow ? gone * cell * 3 : 0);
    // the cat gave itself away
    const wag = Math.sin(s._t * 3) * cell * 0.25;
    ctx.strokeStyle = "#e69138"; ctx.lineCap = "round"; ctx.lineWidth = cell * 0.34; ctx.beginPath(); 
    if (byRow) { ctx.moveTo(x + w - 4, y + h - cell * 0.9); ctx.quadraticCurveTo(x + w + cell * 0.75, y + h - cell * 0.7, x + w + cell * 0.55 + wag * 0.4, y + h - cell * 2 + wag); } else { ctx.moveTo(x + w * 0.72, y + h - 6); ctx.quadraticCurveTo(x + w * 0.74, y + h + cell * 0.9, x + w * 0.9 + wag, y + h + cell * 0.8 + wag * 0.4); }
    ctx.stroke();
    const pic = sprite(`cloth-${byRow}`, w, h, (c, cw, ch) => {
      c.beginPath();
      const n = Math.max(4, Math.round(cw / 26));
      c.moveTo(0, 0); c.lineTo(cw, 0); c.lineTo(cw, ch - 5);
      for (let i = n; i > 0; i--) c.quadraticCurveTo(((i - 0.5) * cw) / n, i % 2 ? ch + 3 : ch - 9, ((i - 1) * cw) / n, ch - 5);
      c.closePath(); c.clip();
      c.fillStyle = "#3f7f86"; c.fillRect(0, 0, cw, ch);
      const q = Math.max(9, cell * 0.5);
      c.fillStyle = "rgba(255,250,235,.20)"; for (let i = 0; i * q * 2 < cw; i++) c.fillRect(i * q * 2, 0, q, ch); for (let i = 0; i * q * 2 < ch; i++) c.fillRect(0, i * q * 2, cw, q);
      c.fillStyle = "rgba(255,255,255,.10)"; for (let i = 0; i < 4; i++) { c.beginPath(); c.ellipse(cw * (0.2 + i * 0.2), ch * (0.3 + (i % 2) * 0.35), cw * 0.05, ch * 0.22, 0.3, 0, TAU); c.fill(); }
    });
    ctx.save(); ctx.shadowColor = "rgba(20,8,2,.4)"; ctx.shadowBlur = 8; ctx.shadowOffsetY = 3; ctx.drawImage(pic, x, y, w, h); ctx.restore();
    // two ears under the cloth
    const [ex, ey] = byRow ? [x + w * 0.74, y + h - cell * 0.9] : [x + w - cell * 1.4, y + h - cell * 0.8];
    ctx.fillStyle = "rgba(20,50,55,.28)"; ctx.beginPath(); ctx.moveTo(ex - cell * 0.6, ey + cell * 0.5); ctx.lineTo(ex - cell * 0.55, ey - cell * 0.5); ctx.lineTo(ex - cell * 0.15, ey - cell * 0.15); ctx.lineTo(ex + cell * 0.15, ey - cell * 0.15); ctx.lineTo(ex + cell * 0.55, ey - cell * 0.5); ctx.lineTo(ex + cell * 0.6, ey + cell * 0.5); ctx.closePath(); ctx.fill();
    ctx.restore();
  }
  if (s.step === "act") {
    // the learner's own rows, laid out on top of the cloth
    for (let i = 0; i < s.b; i++) for (let j = 0; j < s.a; j++) if (byRow ? i : j) { const age = s._t - (s._born[`${i},${j}`] ?? s._t); drawCake(ctx, s, tr.left + (j + 0.5) * cell, tr.top + (i + 0.5) * cell, cell, clamp(age / 0.12, 0, 1), s.checked ? 1 : 0.95, s.checked ? "" : "chalk"); }
    const held = s._drag?.kind === "ruler";
    const p = byRow ? tr.top + s.b * cell : tr.left + s.a * cell;
    ctx.save(); ctx.shadowColor = "rgba(0,0,0,.4)"; ctx.shadowBlur = 6; ctx.shadowOffsetY = 2; ctx.fillStyle = "#e8b765";
    const t = g.small ? 6 : 9;
    if (byRow) box(ctx, f.x - rim, p - t / 2, f.w + 2 * rim, t, t / 2); else box(ctx, p - t / 2, f.y - rim, t, f.h + 2 * rim, t / 2);
    ctx.fill(); ctx.restore();
    handle(ctx, byRow ? f.x - (g.small ? 2 : 12) : p, byRow ? p : f.y + f.h + (g.small ? 6 : 14), g.small ? 11 : 16, held, c => { if (byRow) c.rotate(Math.PI / 2); arrows(c, g.small ? 7 : 10); });
  } else if (s._cloth > 0.4) {
    const free = byRow ? MAX - r.b : MAX - r.a;
    const size = byRow ? Math.min(free * cell, 3.4 * cell) : Math.min(free * cell, f.h * 0.8);
    ctx.save(); ctx.globalAlpha = clamp((s._cloth - 0.4) * 2.5, 0, 1);
    if (byRow) ctx.translate(f.x + f.w * 0.55, f.y + f.h - cell * 0.1); else ctx.translate(f.x + f.w - (free * cell) / 2, f.y + f.h * 0.82);
    ctx.scale(size / 122, size / 122); cat(ctx, s._t, true); ctx.restore();
  }
}

// ---------- drawing: the wall of tiles ----------

const miniOf = g => { const t = Math.min((g.L.w - 8) / 9, 18); return { x: g.L.x + (g.L.w - 9 * t) / 2, y: g.L.y + 34, w: 9 * t, h: 9 * t, t }; };

function drawWall(ctx, s, g) {
  const w = wallOf(g);
  const { t, gap } = w;
  const small = g.small;
  const intro = s.wall < 3;
  const asking = s.wall === 3 && s.step === "guess";
  ctx.save();
  ctx.shadowColor = "rgba(20,8,2,.45)"; ctx.shadowBlur = small ? 5 : 14; ctx.shadowOffsetY = small ? 2 : 5;
  ctx.fillStyle = "#f3e2bd"; box(ctx, w.x - 0.72 * t - 3, w.y - 0.72 * t - 3, w.size + 0.72 * t + 8, w.size + 0.72 * t + 8, small ? 6 : 12); ctx.fill();
  ctx.restore();
  const headSize = small ? Math.max(10.5, t * 0.46) : t * 0.42;
  for (let n = 1; n <= 9; n++) {
    const onA = asking && s.a === n;
    const onB = asking && s.b === n;
    for (const [hot, x, y, color] of [[onB, w.x + (n - 0.5) * t, w.y - 0.37 * t, ROLE.b], [onA, w.x - 0.37 * t, w.y + (n - 0.5) * t, ROLE.a]]) {
      if (hot) { ctx.fillStyle = color; ctx.beginPath(); ctx.arc(x, y, headSize * 0.72, 0, TAU); ctx.fill(); }
      write(ctx, String(n), x, y + 0.5, headSize, hot ? "#fff6dc" : color, { weight: 800 });
    }
  }
  write(ctx, "×", w.x - 0.37 * t, w.y - 0.37 * t, headSize, ROLE.op, { weight: 800 });

  const q = t - gap;
  const face = (a, b, level, x, y, { text = "", k = 1, alpha = 1, ask = false, due = false } = {}) => {
    ctx.save();
    ctx.globalAlpha *= alpha;
    ctx.translate(x + t / 2, y + t / 2); ctx.scale(k, k);
    if (ask) { ctx.fillStyle = "#ffd45c"; box(ctx, -q / 2, -q / 2, q, q, q * 0.14); ctx.fill(); ctx.strokeStyle = "#c2572a"; ctx.lineWidth = small ? 1.6 : 2.6; ctx.stroke(); write(ctx, "?", 0, 0.5, q * 0.66, "#a8431c", { weight: 800 }); }
    else {
      ctx.drawImage(tilePic(a, b, level, q), -q / 2, -q / 2, q, q);
      if (text) {
        if (level === 2) { ctx.fillStyle = "rgba(255,251,240,.94)"; ctx.beginPath(); ctx.arc(0, 0, q * 0.36, 0, TAU); ctx.fill(); }
        write(ctx, text, 0, 0.5, Math.max(small ? 10.5 : 11, q * 0.44), "#3b2010", { weight: 800, max: q * 0.8 });
      }
      if (due) { ctx.fillStyle = "#c2572a"; ctx.beginPath(); ctx.arc(q * 0.36, -q * 0.36, q * 0.1, 0, TAU); ctx.fill(); }
    }
    ctx.restore();
  };

  if (intro || s._fold > 0) {
    const number = (a, b) => (intro ? String(a * b) : ""); // unfolding for practice: the first question is already open
    const easy = (a, b) => [1, 2, 5].includes(a) || [1, 2, 5].includes(b);
    const c = Math.cos(Math.PI * s._fold);
    for (let a = 1; a <= 9; a++) for (let b = 1; b <= a; b++) {
      const gone = easy(a, b) ? s._away : 0;
      const hot = s.wall === 1 && a === 8 && b === 7 ? 0.5 + 0.5 * Math.sin(s._t * 5) : 0;
      face(a, b, 2, w.x + (b - 1) * t, w.y + (a - 1) * t + gone * t * 1.2, { text: number(a, b), alpha: 1 - gone, k: 1 - gone * 0.4 + hot * 0.12 });
    }
    if (s._fold < 0.995) {
      // the upper right half turns over the diagonal; past the middle its back lies on the lower half
      const k = (1 - Math.abs(c)) / 2;
      ctx.save();
      ctx.translate(w.x, w.y); ctx.transform(1 - k, k, k, 1 - k, 0, 0); ctx.translate(-w.x, -w.y);
      for (let a = 1; a <= 9; a++) for (let b = a + 1; b <= 9; b++) {
        const [row, col] = c >= 0 ? [a, b] : [b, a];
        face(a, b, 2, w.x + (col - 1) * t, w.y + (row - 1) * t, { text: number(a, b) });
      }
      ctx.fillStyle = `rgba(60,25,5,${0.35 * (1 - Math.abs(c))})`; ctx.beginPath(); ctx.moveTo(w.x, w.y);
      if (c >= 0) { ctx.lineTo(w.x + w.size, w.y); ctx.lineTo(w.x + w.size, w.y + w.size); } else { ctx.lineTo(w.x, w.y + w.size); ctx.lineTo(w.x + w.size, w.y + w.size); }
      ctx.fill();
      ctx.restore();
    }
    if (s.wall === 0 && s.step === "act" && s._drag?.kind !== "fold") handle(ctx, w.x + w.size - 2, w.y + 2, small ? 11 : 15, false, k => { k.rotate(-Math.PI / 4); arrows(k, small ? 6 : 9); });
    return;
  }

  for (let a = 1; a <= 9; a++) for (let b = 1; b <= 9; b++) {
    const mine = pairKey(a, b) === pairKey(s.a, s.b);
    const level = tileOf(s, a, b);
    const pop = clamp(1 - (s._t - (s._tileT[pairKey(a, b)] ?? -9)) / 0.9, 0, 1);
    const ask = asking && mine;
    const c = s.cards[pairKey(a, b)];
    if (pop > 0) { ctx.save(); ctx.fillStyle = `rgba(255,245,180,${pop})`; ctx.beginPath(); ctx.arc(w.x + (b - 0.5) * t, w.y + (a - 0.5) * t, t * (0.6 + 0.7 * pop), 0, TAU); ctx.fill(); ctx.restore(); }
    face(a, b, level, w.x + (b - 1) * t, w.y + (a - 1) * t, { text: level && !ask ? String(a * b) : "", ask, due: c?.level === 1, k: 1 + 0.35 * bump(1 - pop) * (pop > 0 ? 1 : 0) + (ask ? 0.05 * Math.sin(s._t * 4) : 0) });
  }
  if (s.step === "done") for (const [a, b] of [[s.a, s.b], [s.b, s.a]]) if (a >= 1 && a <= 9 && b >= 1 && b <= 9) { ctx.strokeStyle = "#ffd45c"; ctx.lineWidth = small ? 2 : 3.5; box(ctx, w.x + (b - 1) * t, w.y + (a - 1) * t, t, t, t * 0.16); ctx.stroke(); }
}

/** Left of the tray on a wide stage: the learner's own wall, small, and the cat. */
function drawSide(ctx, s, g) {
  if (!g.L) return;
  const m = miniOf(g);
  ctx.fillStyle = "rgba(40,18,6,.35)"; box(ctx, g.L.x, g.L.y, g.L.w, m.h + 74, 14); ctx.fill();
  if (s.mode === "drill" && s.wall === 3 && showsWall(s)) { // the wall itself is on the table: say how to read it
    write(ctx, `Sáng ${litTiles(s)} trong 81 ô`, g.L.x + g.L.w / 2, g.L.y + 20, 14, "#ffe9b8", { weight: 800, max: g.L.w - 14 });
    [[0, "chưa trả lời"], [1, "đúng 1 lần"], [2, "đúng nhiều lần"], [0, "sắp hỏi lại"]].forEach(([level, text], i) => {
      const y = g.L.y + 56 + i * 42;
      ctx.drawImage(tilePic(1, 2, level, 30), g.L.x + 12, y - 15, 30, 30);
      if (i === 3) { ctx.fillStyle = "#c2572a"; ctx.beginPath(); ctx.arc(g.L.x + 38, y - 11, 4, 0, TAU); ctx.fill(); }
      write(ctx, text, g.L.x + 50, y, 13.5, "#ffe9b8", { align: "left", weight: 700, max: g.L.w - 58 });
    });
  } else {
  write(ctx, "Tường gạch của em", g.L.x + g.L.w / 2, g.L.y + 18, 14, "#ffe9b8", { weight: 800, max: g.L.w - 14 });
  for (let a = 1; a <= 9; a++) for (let b = 1; b <= 9; b++) ctx.drawImage(tilePic(a, b, tileOf(s, a, b), m.t - 1), m.x + (b - 1) * m.t, m.y + (a - 1) * m.t, m.t - 1, m.t - 1);
  write(ctx, `Sáng ${litTiles(s)} trong 81 ô`, g.L.x + g.L.w / 2, m.y + m.h + 14, 13, "#ffe9b8", { weight: 700, max: g.L.w - 14 });
  }
  const y = g.L.y + g.L.h - 6;
  const x = g.L.x + g.L.w / 2;
  const k = clamp((g.L.h - m.h - 96) / 130, 0, 1.15);
  if (k < 0.45) return;
  ctx.fillStyle = "rgba(20,8,2,.3)"; ctx.beginPath(); ctx.ellipse(x, y, 62 * k, 13 * k, 0, 0, TAU); ctx.fill();
  ctx.fillStyle = "#a6394a"; ctx.beginPath(); ctx.ellipse(x, y - 5 * k, 58 * k, 13 * k, 0, 0, TAU); ctx.fill();
  ctx.fillStyle = "#c65a68"; ctx.beginPath(); ctx.ellipse(x, y - 9 * k, 50 * k, 9 * k, 0, 0, TAU); ctx.fill();
  if (s.mode === "hide") s.step === "act" && write(ctx, "?", x, y - 38 * k, 34 * k, "rgba(255,233,184,.7)", { weight: 800 });
  else { ctx.save(); ctx.translate(x, y - 8 * k); ctx.scale(k, k); cat(ctx, s._t, s._t - (s._happyT ?? -9) < 3); ctx.restore(); }
}

// ---------- drawing: the paper with the sums ----------

/** A pot of tea and a cup, (x, y) = middle of the tray they stand on. */
function teaTray(ctx, x, y, t) {
  ctx.save();
  ctx.translate(x, y);
  ctx.lineCap = ctx.lineJoin = "round";
  ctx.fillStyle = "rgba(20,8,2,.3)"; ctx.beginPath(); ctx.ellipse(0, 4, 96, 15, 0, 0, TAU); ctx.fill();
  ctx.fillStyle = "#5a2417"; ctx.beginPath(); ctx.ellipse(0, -2, 92, 14, 0, 0, TAU); ctx.fill();
  ctx.strokeStyle = "#e8b94a"; ctx.lineWidth = 1.5; ctx.beginPath(); ctx.ellipse(0, -4, 84, 11, 0, 0, TAU); ctx.stroke();
  // pot
  ctx.strokeStyle = "#e9f1ee"; ctx.lineWidth = 7; ctx.beginPath(); ctx.arc(-70, -36, 15, 0.9, 5.3, false); ctx.stroke();
  ctx.fillStyle = "#e9f1ee"; ctx.beginPath(); ctx.moveTo(6, -30); ctx.quadraticCurveTo(26, -34, 30, -58); ctx.lineTo(38, -56); ctx.quadraticCurveTo(34, -20, 4, -14); ctx.closePath(); ctx.fill();
  ctx.beginPath(); ctx.ellipse(-28, -33, 38, 28, 0, 0, TAU); ctx.fill();
  ctx.fillStyle = "#cfdcd8"; ctx.beginPath(); ctx.ellipse(-28, -57, 20, 6, 0, 0, TAU); ctx.fill(); ctx.beginPath(); ctx.arc(-28, -65, 5, 0, TAU); ctx.fill();
  ctx.strokeStyle = "#2f6f9d"; ctx.lineWidth = 2.2; for (let i = 0; i < 5; i++) { const a = (i * TAU) / 5; ctx.beginPath(); ctx.ellipse(-28 + Math.cos(a) * 9, -32 + Math.sin(a) * 9, 6, 3.6, a, 0, TAU); ctx.stroke(); }
  // cup and steam
  ctx.fillStyle = "#e9f1ee"; ctx.beginPath(); ctx.moveTo(44, -26); ctx.lineTo(78, -26); ctx.quadraticCurveTo(76, -4, 61, -4); ctx.quadraticCurveTo(46, -4, 44, -26); ctx.fill();
  ctx.fillStyle = "#b98a2e"; ctx.beginPath(); ctx.ellipse(61, -26, 15, 3.6, 0, 0, TAU); ctx.fill();
  ctx.strokeStyle = "rgba(255,250,235,.4)"; ctx.lineWidth = 3; for (const k of [-1, 1]) { ctx.beginPath(); for (let i = 0; i <= 10; i++) ctx.lineTo(61 + k * 6 + Math.sin(i * 0.8 + t * 1.8 + k) * 3.5, -34 - i * 3.4); ctx.stroke(); }
  ctx.restore();
}

function drawNote(ctx, s, g) {
  const { small } = g;
  let { B } = g;
  const lines = note(s);
  const maxW = B.w - (small ? 8 : 24);
  const labelled = !small && lines[0]?.big && lines[0].tokens.length === 5 && lines[0].tokens[1][0] === "×";
  const foot = s.mode === "drill" && s.wall === 3 && small ? 26 : 0;
  // shrink everything together until the paper holds it
  let rows;
  let total;
  let k = 1;
  for (; ; k -= 0.06) {
    rows = [];
    total = 0;
    lines.forEach((line, n) => {
      let size = (line.big ? (small ? 21 : 38) : line.mid ? (small ? 16 : 26) : small ? 12.5 : 18) * k;
      const weight = line.big || line.mid ? 800 : 650;
      const measure = () => { font(ctx, size, weight); return line.tokens.map(([t]) => ctx.measureText(String(t)).width); };
      let ws = measure();
      const space = () => size * (line.big || line.mid ? 0.2 : 0.24);
      if (line.big || line.mid) { const w = ws.reduce((x, y) => x + y, 0) + space() * (ws.length - 1); if (w > maxW) { size *= maxW / w; ws = measure(); } }
      else { const w = ws.reduce((x, y) => x + y, 0) + space() * (ws.length - 1); if (w > maxW && w < maxW * 1.2) { size *= maxW / w; ws = measure(); } }
      let row = { items: [], w: 0, size, weight, after: 0 };
      const push = () => { rows.push(row); total += size * 1.3; row = { items: [], w: 0, size, weight, after: 0 }; };
      const words = [];
      line.tokens.forEach(([t, role], i) => { const text = String(t); if (ws[i] > maxW) for (const word of text.split(" ")) words.push([word, role, ctx.measureText(word).width]); else words.push([text, role, ws[i]]); });
      for (const [text, role, w] of words) {
        if (row.items.length && row.w + space() + w > maxW) push();
        row.w += (row.items.length ? space() : 0) + w;
        row.items.push([text, role, w]);
      }
      push();
      if (n === 0 && labelled) { rows.at(-1).labels = true; total += 18; }
      rows.at(-1).after = (line.big ? 8 : 6) * (small ? 0.7 : 1.3) * k; total += rows.at(-1).after;
    });
    if (total <= B.h - (small ? 12 : 40) - foot || k < 0.5) break;
  }
  if (!small) { // the paper is as long as what is written on it; tea stands on the free bench
    const want = clamp(total + 74, 190, B.h);
    s._paper = s._paper == null || Math.abs(want - s._paper) < 1 ? want : lerp(s._paper, want, 0.18);
    if (B.h - want > 150) teaTray(ctx, B.x + B.w / 2, B.y + B.h - 16, s._t);
    B = { ...B, h: s._paper };
  }
  ctx.save();
  ctx.shadowColor = "rgba(20,8,2,.4)"; ctx.shadowBlur = small ? 4 : 12; ctx.shadowOffsetY = small ? 1 : 5;
  ctx.fillStyle = "#fff6df"; box(ctx, B.x, B.y, B.w, B.h, small ? 6 : 10); ctx.fill();
  ctx.restore();
  if (!small) { ctx.strokeStyle = "rgba(190,120,60,.16)"; ctx.lineWidth = 1; for (let y = B.y + 44; y < B.y + B.h - 8; y += 30) { ctx.beginPath(); ctx.moveTo(B.x + 12, y); ctx.lineTo(B.x + B.w - 12, y); ctx.stroke(); } }
  ctx.fillStyle = "#c8443a"; box(ctx, B.x + B.w / 2 - (small ? 13 : 26), B.y - (small ? 2 : 6), small ? 26 : 52, small ? 5 : 13, 3); ctx.fill();
  let y = B.y + (small ? 7 : 22) + Math.max(0, (B.h - (small ? 12 : 40) - foot - total) * (small ? 0.35 : 0.3));
  for (const row of rows) {
    const space = row.size * (row.weight === 800 ? 0.2 : 0.24);
    let x = B.x + (B.w - row.w) / 2;
    row.items.forEach(([text, role, w], i) => {
      write(ctx, text, x, y + row.size * 0.65, row.size, ROLE[role] ?? INK, { align: "left", weight: row.weight });
      if (row.labels && i % 2 === 0) write(ctx, i === 4 ? "tích" : "thừa số", x + w / 2, y + row.size * 1.3 + 8, 12.5, ROLE[role], { weight: 700 });
      x += w + space;
    });
    y += row.size * 1.3 + (row.labels ? 18 : 0) + row.after;
  }
  if (foot) write(ctx, `Sáng ${litTiles(s)}/81 ô`, B.x + B.w / 2, B.y + B.h - 13, 12, ROLE.op, { weight: 700, max: maxW });
}

// ---------- drawing: the bench ----------

function drawMould(ctx, s, g) {
  const m = mouldOf(s, g);
  const { small } = g;
  const tr = trayOf(s, g);
  const paint = (x, y, k, alpha) => {
    ctx.save();
    ctx.globalAlpha = alpha;
    ctx.translate(x, y); ctx.scale(k, k); ctx.translate(-m.w / 2, -m.h / 2);
    ctx.shadowColor = "rgba(20,8,2,.5)"; ctx.shadowBlur = k > 1.02 ? 16 : 6; ctx.shadowOffsetY = 3;
    const wood = ctx.createLinearGradient(0, 0, 0, m.h); wood.addColorStop(0, "#d79a55"); wood.addColorStop(0.5, "#c07f3b"); wood.addColorStop(1, "#97592a");
    ctx.fillStyle = wood;
    box(ctx, 0, m.h * 0.2, m.grip + 8, m.h * 0.6, m.h * 0.3); ctx.fill();
    box(ctx, m.grip - 4, 0, m.w - m.grip + 4, m.h, m.h * 0.22); ctx.fill();
    ctx.shadowColor = "transparent"; ctx.strokeStyle = "rgba(90,45,15,.6)"; ctx.lineWidth = 1.5; ctx.stroke();
    ctx.strokeStyle = "rgba(255,225,170,.35)"; ctx.beginPath(); ctx.moveTo(8, m.h * 0.34); ctx.lineTo(m.grip - 8, m.h * 0.34); ctx.stroke();
    write(ctx, String(s.a), m.grip * 0.46, m.h * 0.52, small ? 18 : 27, "#fff6dc", { weight: 800 });
    for (let j = 0; j < s.a; j++) {
      const cx = m.grip + (small ? 3 : 6) + (j + 0.5) * m.cv;
      ctx.save(); ctx.translate(cx, m.h / 2);
      ctx.fillStyle = "#6d3b19"; scallop(ctx, m.cv * 0.45, 12, 0.13); ctx.fill();
      ctx.strokeStyle = "rgba(255,215,150,.45)"; ctx.lineWidth = 1; ctx.beginPath(); ctx.arc(0, 0, m.cv * 0.27, 0, TAU); ctx.stroke();
      ctx.restore();
    }
    ctx.restore();
  };
  const d = s._drag;
  const home = { x: m.x + m.w / 2, y: m.y + m.h / 2 };
  if (d?.kind === "mould") { const up = clamp((g.bar.y - d.y + 30) / 80, 0, 1); paint(home.x, home.y, 1, 0.25); paint(home.x + d.x - d.x0, home.y + d.y - d.y0, lerp(1.04, Math.max(0.8, Math.min(1.5, tr.cell / m.cv)), up), 0.95); }
  else if (s._fly) {
    const u = easeOut(s._fly.t);
    const to = { x: tr.left + tr.w / 2 - m.grip / 2, y: tr.top + (s._fly.row + 0.5) * tr.cell };
    paint(home.x, home.y, 1, clamp(s._fly.t * 1.6 - 0.6, 0.2, 1));
    paint(lerp(s._fly.from.x, to.x, u), lerp(s._fly.from.y, to.y, u), lerp(1, Math.min(1.5, tr.cell / m.cv), u), 1 - s._fly.t * 0.85);
  } else paint(home.x, home.y, s._hoverMould ? 1.03 : 1, 1);
  if (!m.fixed && d?.kind !== "mould") handle(ctx, m.knob.x, m.knob.y, m.knob.r, d?.kind === "knob", c => arrows(c, small ? 7 : 10));
  if (!small && d?.kind !== "mould") { write(ctx, "một lần in", m.x - 32, m.y + m.h * 0.34, 12, "#f6deb0", { weight: 700, max: 58 }); write(ctx, `một ${group(s)}`, m.x - 32, m.y + m.h * 0.34 + 16, 12, "#f6deb0", { weight: 700, max: 58 }); }
}

function drawBar(ctx, s, g) {
  const { bar, small } = g;
  ctx.fillStyle = "rgba(35,15,5,.28)"; box(ctx, bar.x, bar.y, bar.w, bar.h, small ? 8 : 16); ctx.fill();
  if (hasMould(s)) drawMould(ctx, s, g);
  const list = buttons(s, g);
  for (const b of list) {
    const down = s._down === b.id;
    const hot = s._hover === b.id && !b.off;
    ctx.save();
    if (b.off) ctx.globalAlpha = 0.4;
    ctx.translate(0, down ? 2 : hot ? -1 : 0);
    const r = b.h * 0.32;
    ctx.fillStyle = b.main ? "#0c3f3c" : "#c39a58"; box(ctx, b.x, b.y + (down ? 1 : 4), b.w, b.h, r); ctx.fill();
    const f = ctx.createLinearGradient(0, b.y, 0, b.y + b.h);
    if (b.main) { f.addColorStop(0, "#2a8b84"); f.addColorStop(1, "#1a6661"); } else { f.addColorStop(0, "#fffaf0"); f.addColorStop(1, "#f9e6bd"); }
    ctx.fillStyle = f; box(ctx, b.x, b.y, b.w, b.h, r); ctx.fill();
    if (hot) { ctx.strokeStyle = "#ffd45c"; ctx.lineWidth = 2.5; ctx.stroke(); }
    const num = /^\d+$/.test(b.text);
    write(ctx, b.text, b.x + b.w / 2, b.y + b.h / 2 + 1, num ? (small ? 22 : 31) : small ? 15 : 20, b.main ? "#fff6dc" : INK, { weight: 800, max: b.w - (small ? 8 : 20) });
    if (b.off) { ctx.strokeStyle = "#8a4a2a"; ctx.lineWidth = 2.5; ctx.beginPath(); ctx.moveTo(b.x + b.w * 0.25, b.y + b.h * 0.72); ctx.lineTo(b.x + b.w * 0.75, b.y + b.h * 0.28); ctx.stroke(); }
    ctx.restore();
  }
  if (!list.length && !hasMould(s)) { // a rolling pin waits on the empty bench
    const cx = bar.x + bar.w / 2; const cy = bar.y + bar.h / 2; const k = small ? 0.62 : 1;
    ctx.save(); ctx.translate(cx, cy); ctx.scale(k, k);
    const wood = ctx.createLinearGradient(0, -14, 0, 14); wood.addColorStop(0, "#e2ad6b"); wood.addColorStop(1, "#a4662f");
    ctx.fillStyle = "#8a4f22"; box(ctx, -150, -6, 300, 12, 6); ctx.fill(); ctx.fillStyle = wood; box(ctx, -112, -15, 224, 30, 13); ctx.fill();
    ctx.restore();
  }
}

/** A finger that shows the movement once, until the learner has tried it. */
function drawFinger(ctx, s, g, tr) {
  if (s._touched || s._drag || s.step !== "act" || s._t - s._stepT < 0.9) return;
  const u0 = ((s._t - s._stepT - 0.9) % 2.8) / 1.7;
  if (u0 > 1.15) return;
  const u = 0.5 - 0.5 * Math.cos(Math.PI * clamp(u0, 0, 1));
  let p = null;
  if (hasMould(s)) { const m = mouldOf(s, g); p = [lerp(m.x + m.w * 0.6, tr.left + tr.w / 2, u), lerp(m.y + m.h * 0.6, tr.top + (Math.min(s.b, 8) + 0.6) * tr.cell, u)]; }
  else if (s.mode === "more") p = [lerp(tr.left + tr.w * 0.7, tr.left + tr.w + tr.rim + 30, u), tr.top + (s.b - 0.5) * tr.cell];
  else if (s.mode === "turn") { const R = Math.hypot(tr.w, tr.h) / 2; const a = -Math.atan2(tr.h, tr.w) + u * Math.PI * 0.5; p = [tr.cx + Math.cos(a) * R, tr.cy + Math.sin(a) * R]; }
  else if (canCut(s) && s.b > 1 && s.cutDir === "none" && s.mode !== "free" && !(s.mode === "drill" && s.tried.length)) p = [lerp(tr.left - 4, tr.left + tr.w + 8, u), tr.top + Math.ceil(s.b / 2) * tr.cell];
  else if (s.mode === "hide") p = roundOf(s).ask === "b" ? [tr.left + tr.w * 0.5, tr.top + (1 + u * 2) * tr.cell] : [tr.left + (1 + u * 2) * tr.cell, tr.top + tr.h * 0.5];
  else if (s.mode === "drill" && s.wall === 0) { const w = wallOf(g); p = [lerp(w.x + w.size, w.x + w.size * 0.12, u), lerp(w.y, w.y + w.size * 0.88, u)]; }
  if (!p) return;
  const k = g.small ? 0.62 : 0.95;
  ctx.save();
  ctx.globalAlpha = clamp(Math.min(u0 * 6, (1.15 - u0) * 7), 0, 1) * 0.95;
  ctx.translate(...p); ctx.scale(k, k);
  ctx.strokeStyle = "rgba(255,255,255,.85)"; ctx.lineWidth = 3; ctx.beginPath(); ctx.arc(0, 0, 13, 0, TAU); ctx.stroke();
  ctx.rotate(-0.35); ctx.fillStyle = "#ffe0bd"; ctx.strokeStyle = "#7a4a2a"; ctx.lineWidth = 2.4; ctx.lineJoin = "round";
  ctx.beginPath(); ctx.moveTo(-6, 0); ctx.arc(0, 0, 6, Math.PI, 0); ctx.lineTo(6, 20); ctx.quadraticCurveTo(26, 20, 25, 34); ctx.lineTo(21, 50); ctx.lineTo(-5, 50); ctx.quadraticCurveTo(-18, 38, -15, 29); ctx.quadraticCurveTo(-10, 27, -6, 32); ctx.closePath(); ctx.fill(); ctx.stroke();
  ctx.restore();
}

// ---------- the panel ----------

/** The question of the moment and its buttons, for the keyboard and for screen readers. */
function movesControl(node, api) {
  const say = document.createElement("p");
  say.style.cssText = "margin:0;font-size:14px;line-height:1.45;font-weight:600";
  say.setAttribute("aria-live", "polite");
  const grid = document.createElement("div");
  grid.style.cssText = "display:grid;grid-template-columns:repeat(2,1fr);gap:8px";
  node.append(say, grid);
  let shown = "";
  return () => {
    const s = api.state;
    const t = talk(s);
    say.textContent = t.sub ? `${t.say} ${t.sub}` : t.say;
    const list = moves(s);
    const key = JSON.stringify(list);
    if (key === shown) return;
    shown = key;
    const focused = grid.contains(document.activeElement) ? document.activeElement.dataset.id : "";
    grid.replaceChildren(...list.map(m => {
      const b = document.createElement("button");
      b.type = "button";
      b.textContent = m.text;
      b.dataset.id = m.id;
      b.disabled = !!m.off;
      if (m.main) b.className = "primary";
      if (m.main || m.text.length > 14) b.style.gridColumn = "1 / -1";
      b.addEventListener("click", () => run(api.state, api, m.id));
      return b;
    }));
    if (focused) (grid.querySelector(`[data-id="${CSS.escape(focused)}"]:not(:disabled)`) ?? grid.querySelector("button:not(:disabled)"))?.focus();
  };
}

const tellTray = (s, api) => { wake(s); after(s, api, trayChanged(s)); };
const tellCut = (s, api) => { wake(s); after(s, api, cutChanged(s)); };
const options = names => Object.entries(names).map(([value, label]) => ({ value, label }));
const group = s => (s.mode === "order" ? "hộp" : "hàng");

mount({
  slug: "bang-nhan",
  version: "1.0.0",
  title: "Bảng nhân ở tiệm bánh",
  hint: "In bánh, xoay mâm, cắt mâm. 3 × 2 nghĩa là 3 được lấy 2 lần.",
  initialState,
  sanitize,
  step,
  transport: false,
  controls: [
    { type: "custom", render: movesControl },
    { type: "select", key: "mode", label: "Việc của em", options: options(MODE_NAMES), onChange: (s, api) => run(s, api, `mode:${s.mode}`) },
    { type: "stepper", key: "a", label: "Số bánh mỗi hàng", min: 0, max: MAX, visible: s => canSet(s, "a"), onCommit: tellTray },
    { type: "stepper", key: "b", label: "Số hàng", min: 0, max: MAX, visible: s => canSet(s, "b"), format: (v, s) => `${v} ${group(s)}`, onCommit: tellTray },
    { type: "select", key: "cutDir", label: "Chỗ cắt", options: [{ value: "none", label: "Chưa cắt" }, { value: "row", label: "Giữa hai hàng" }, { value: "col", label: "Giữa hai cột" }], visible: canCut, onCommit: tellCut },
    { type: "stepper", key: "cutAt", label: "Cắt sau số", min: 1, max: 9, visible: s => canCut(s) && s.cutDir !== "none", onCommit: tellCut },
    { type: "select", key: "table", label: "Luyện bảng nào?", options: options(TABLE_NAMES), visible: s => s.mode === "drill", onChange: s => setTable(s) },
    { type: "button", label: "Gấp lại bức tường 81 ô", visible: s => s.mode === "drill" && s.wall === 3, action: (s, api) => run(s, api, "refold") },
    { type: "heading", label: "Bánh của em" },
    { type: "select", key: "shape", label: "Hình bánh", options: options(SHAPE_NAMES) },
    { type: "select", key: "flavour", label: "Vị bánh", options: options(FLAVOUR_NAMES) },
    { type: "checkbox", key: "counts", label: "Đếm theo từng hàng" },
  ],
  readouts: [
    { label: "Phép nhân", value: s => note(s)[0].tokens.map(t => t[0]).join(" ") },
    { label: "Đèn đã thắp", value: s => `${[...s.lamps].filter(c => c === "1").length} trong ${JOBS.length}` },
    { label: "Ô gạch đã sáng", value: s => `${litTiles(s)} trong 81` },
  ],
  pointer,
  draw(ctx, s, view) {
    wake(s);
    const g = geo(view);
    ctx.drawImage(backdrop(g), 0, 0, g.w, g.h);
    bubble(ctx, s, g);
    lanterns(ctx, s, g);
    drawSide(ctx, s, g);
    const wall = showsWall(s);
    let tr = trayOf(s, g);
    if (wall) drawWall(ctx, s, g); else tr = drawTray(ctx, s, g);
    drawNote(ctx, s, g);
    drawBar(ctx, s, g);
    // whatever is in the hand is in front of everything
    tr.pulled?.();
    if (s._drag?.kind === "mould") drawMould(ctx, s, g);
    drawFinger(ctx, s, g, tr);
    ctx.fillStyle = "rgba(30,12,4,.55)"; ctx.fillRect(0, g.h - g.foot, g.w, g.foot);
    write(ctx, g.small ? "Cách đọc: 3 × 2 là 3 được lấy 2 lần. Số bánh một hàng đứng trước." : "Cách đọc: 3 × 2 là 3 được lấy 2 lần. Số bánh trong một hàng là thừa số đứng trước, số hàng là thừa số đứng sau.", g.w / 2, g.h - g.foot / 2, g.small ? 10 : 12.5, "#f6deb0", { weight: 600, max: g.w - 8 });
  },
});
