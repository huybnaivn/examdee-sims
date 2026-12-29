import { mount, clamp } from "../../kit/v1/kit.js";
import {
  MODES, JOBS, ROUNDS, ITEMS, MAX_A, MAX_B, MAX_BIG, MAX_BIG_B,
  initialState, sanitize, setFree, act, moves, talk, board, boardText, lettersText, place, leftOf, openBox, workOf, roundOf, itemOf, divide, longDivision, bundles, guessText, guessRight,
} from "./model.js";

// Autumn in the squirrels' forest. A flat stump holds what is to be shared; the squirrels, the
// boxes or the boats take it. The model knows only numbers; here every thing is a small object that
// flies from one place to the next, so what is drawn always adds up to the dividend.

const TAU = Math.PI * 2;
const FONT = 'system-ui, -apple-system, "Segoe UI", Roboto, sans-serif';
const INK = "#3b2415";
const SOFT = "#7a5c43";
const ROLE = { n: "#8a3d0c", d: "#0b6470", q: "#2a6b2c", r: "#c02f1d" };
const NAMES = { n: "số bị chia", d: "số chia", q: "thương", r: "số dư" };
const MODE_NAMES = { share: "1. Chia đều", pack: "2. Đóng hộp", fix: "3. Sửa bài cho Sóc Con", boat: "4. Qua suối", ring: "5. Vòng số dư", lost: "6. Số bị lem", column: "7. Đặt tính", free: "Tự do" };
const TAB = { share: "Chia đều", pack: "Đóng hộp", fix: "Sửa bài", boat: "Qua suối", ring: "Vòng dư", lost: "Số bị lem", column: "Đặt tính", free: "Tự do" };
const SEASON_NAMES = { autumn: "Thu vàng", spring: "Xuân xanh", winter: "Đông tuyết" };
const LOOK = {
  autumn: { sky: ["#fdf0cc", "#f8d79b"], sun: "#fff6cf", far: ["#ecc27c", "#e3ab66", "#c9bd7c"], mid: ["#d07a3a", "#dd9a3f", "#8d9e55", "#b9562f"], trunk: "#6e5138", ground: ["#93b061", "#55834a"], leaf: ["#dd5a2c", "#eda12e", "#f4c642", "#b9432a"] },
  spring: { sky: ["#e2f6f1", "#f6f4cf"], sun: "#fffbe0", far: ["#b5dfb8", "#cfe6a8", "#f6c6d3"], mid: ["#72b86f", "#97cb68", "#f2a1ba", "#5aa27a"], trunk: "#75604a", ground: ["#a3d36e", "#5fa24d"], leaf: ["#f59ab6", "#fbc3d2", "#ffffff", "#f27fa3"] },
  winter: { sky: ["#dbeaf7", "#f6efe6"], sun: "#ffffff", far: ["#c3d7e6", "#d3e2ec", "#b4cbdc"], mid: ["#8db0c2", "#a9c6d3", "#e6f1f7", "#7199ac"], trunk: "#5f5a63", ground: ["#f2f8fc", "#c4d9e8"], leaf: ["#ffffff", "#eaf4fb", "#ffffff", "#dcebf5"] },
};
const COATS = [
  { fur: "#dd6a2d", dark: "#b34b1b", belly: "#ffe7c8", scarf: "#1f7f86" },
  { fur: "#8f97a9", dark: "#687188", belly: "#f3f4f8", scarf: "#d8443a" },
  { fur: "#e9ae45", dark: "#c1801f", belly: "#fff3d6", scarf: "#5a4bb0" },
  { fur: "#95593a", dark: "#6c3c22", belly: "#f4dec5", scarf: "#e9b01f" },
  { fur: "#eed6ac", dark: "#cba974", belly: "#fffaf0", scarf: "#c23b6b" },
  { fur: "#564b59", dark: "#39303d", belly: "#e0d6dd", scarf: "#6fae3a" },
];

const lerp = (a, b, t) => a + (b - a) * t;
const ease = t => (t < 0.5 ? 2 * t * t : 1 - (2 - 2 * t) ** 2 / 2);
const backOut = t => 1 + 2.4 * (t - 1) ** 3 + 1.4 * (t - 1) ** 2;
const rnd = (a, b = 0) => { const v = Math.sin(a * 12.9898 + b * 78.233) * 43758.5453; return v - Math.floor(v); };
const inside = (r, p, pad = 0) => p.x >= r.x - pad && p.x <= r.x + r.w + pad && p.y >= r.y - pad && p.y <= r.y + r.h + pad;
const canvasOf = (w, h) => { const c = document.createElement("canvas"); c.width = Math.max(1, Math.round(w)); c.height = Math.max(1, Math.round(h)); return c; };
const dpr = () => window.devicePixelRatio || 1;

// ---------- text ----------

const font = (ctx, size, weight = 700) => { ctx.font = `${weight} ${size}px ${FONT}`; };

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

/** A sentence and a helping line, as large as they fit; the helping line goes first when space is short. */
function speech(ctx, say, sub, r, max, min, color) {
  const keep = text => text.replace(/(\d+) (?=\p{L})/gu, "$1\u00a0"); // a number stays with its word
  say = keep(say); sub = keep(sub);
  for (let size = max; ; size -= 0.5) {
    font(ctx, size, 800);
    const a = wrap(ctx, say, r.w);
    const little = Math.max(min - 1, size * 0.8);
    font(ctx, little, 600);
    const b = sub ? wrap(ctx, sub, r.w) : [];
    const h = a.length * size * 1.22 + (b.length ? b.length * little * 1.24 + size * 0.2 : 0);
    if (h > r.h && size > min) continue;
    if (h > r.h && sub) return speech(ctx, say, "", r, max, min, color);
    let y = r.y + (r.h - h) / 2;
    for (const line of a) { write(ctx, line, r.x, y + size * 0.61, size, color, { align: "left", weight: 800 }); y += size * 1.22; }
    y += size * 0.2;
    for (const line of b) { write(ctx, line, r.x, y + little * 0.62, little, SOFT, { align: "left", weight: 600 }); y += little * 1.24; }
    return;
  }
}

// ---------- layout ----------

function geo({ w, h }) {
  const small = w < 640 || h < 520;
  const tabH = small ? 38 : 64;
  const headH = small ? clamp(h * 0.245, 84, 112) : 116;
  const foot = small ? 13 : 22;
  const barH = small ? 46 : 78;
  const S = { x: 0, y: tabH + headH, w, h: h - tabH - headH - barH - foot };
  const head = { x: 0, y: tabH, w, h: headH };
  const strip = small ? 32 : 0;
  const bubble = small ? { x: 46, y: head.y + 3, w: w - 52, h: headH - strip - 7 } : { x: 112, y: head.y + 10, w: w - 112 - 322, h: headH - 20 };
  const bark = small ? { x: 6, y: head.y + headH - strip - 1, w: w - 12, h: strip } : { x: w - 306, y: head.y + 6, w: 292, h: headH - 8 };
  const tw = (w - (small ? 4 : 16)) / MODES.length;
  return { w, h, small, tabH, S, head, bubble, bark, foot, bar: { x: small ? 4 : 14, y: S.y + S.h, w: w - (small ? 8 : 28), h: barH - (small ? 4 : 8) }, tab: i => ({ x: (small ? 2 : 8) + i * tw, y: 0, w: tw, h: tabH }) };
}

/** The largest square cells that let n things fit into w × h. */
function grid(n, w, h, max) {
  let best = { c: 0, cols: 1, rows: 1 };
  for (let cols = 1; cols <= Math.max(1, n); cols++) {
    const rows = Math.max(1, Math.ceil(n / cols));
    const c = Math.min(w / cols, h / rows, max);
    if (c > best.c + 0.01) best = { c, cols, rows };
  }
  return best;
}
/** Place k of m in a grid centred on (cx, cy); a short last row is centred too. */
function cellAt(k, m, q, cx, cy) {
  const row = Math.floor(k / q.cols);
  const inRow = Math.min(q.cols, m - row * q.cols);
  const rows = Math.max(1, Math.ceil(m / q.cols));
  return { x: cx + (k - row * q.cols - (inRow - 1) / 2) * q.c, y: cy + (row - (rows - 1) / 2) * q.c, c: q.c };
}

/** Things waiting to be shared: rows of ten (or of twenty) with a gap after every five, so that they can be counted. */
function pileLay(n, g, top, wide = 0.94, bottom = g.S.y + g.S.h) {
  const w = Math.min(g.S.w * wide, 760);
  const h = bottom - top;
  const fit = per => {
    const rows = Math.max(1, Math.ceil(n / per));
    const cols = clamp(n, 1, per);
    const units = cols + 0.55 * Math.floor((cols - 1) / 5);
    return { per, rows, units, c: Math.min(g.small ? 30 : 50, (w * 0.9) / units, (h - (g.small ? 21 : 50)) / rows) };
  };
  const ten = fit(10);
  const twenty = fit(20);
  const { per, rows, units, c } = n > 20 && twenty.c > ten.c * 1.25 ? twenty : ten;
  const cx = g.S.x + g.S.w / 2;
  const cy = top + (h - (g.small ? 14 : 24)) / 2;
  return {
    rect: { x: cx - w / 2, y: top, w, h }, c, cx, cy, rows,
    slot: j => { const col = j % per; return { x: cx + (col + 0.55 * Math.floor(col / 5) + 0.5 - units / 2) * c, y: cy + (Math.floor(j / per) + 0.5 - rows / 2) * c, c }; },
  };
}
/** While sharing, the places on the stump stay put; what is left over at the end comes to the middle, large. */
const pileSize = s => (s.step === "ask" || s.step === "done" ? Math.max(1, leftOf(s)) : s.n);

function shareLay(s, g) {
  const { S, small } = g;
  const d = s.got.length;
  const rows = small && d > 5 ? 2 : 1;
  const cols = Math.max(1, Math.ceil(d / rows));
  const zone = S.h * (rows === 2 ? 0.66 : small ? 0.585 : 0.62);
  const cw = Math.min((S.w * 0.985) / cols, d <= 2 ? S.w * 0.46 : small ? 140 : 215);
  const rh = zone / rows;
  const tag = small ? 12 : 22;
  const most = Math.max(1, Math.ceil(s.n / Math.max(1, d)), ...s.got);
  const pw = cw * 0.93;
  const ph = Math.min(rh * (small && rows === 1 ? 0.45 : 0.38), pw * 0.72);
  const q = grid(most, pw * 0.8, ph * 0.86, small ? 24 : 40);
  const cells = s.got.map((k, i) => {
    const row = Math.floor(i / cols);
    const inRow = row === rows - 1 ? d - row * cols : cols;
    const cx = S.x + S.w / 2 + (i - row * cols - (inRow - 1) / 2) * cw;
    const y = S.y + row * rh;
    const py = y + rh - tag - ph / 2;
    const feet = py - ph * 0.26;
    return { x: cx - cw / 2, y, w: cw, h: rh, cx, py, pw, ph, feet, tall: Math.min(cw * 0.98, feet - y - 2), tag: y + rh - tag / 2, slot: (j, m = k) => cellAt(j, m, q, cx, py - ph * 0.04) };
  });
  return { cells, pile: pileLay(pileSize(s), g, S.y + zone + (small ? 2 : 8)) };
}

const boxCols = d => (d <= 3 ? d : d === 4 ? 2 : d <= 6 ? 3 : d <= 8 ? 4 : 5);
/** Boxes of d places, as large as `most` of them allow, `count` of them centred in the rectangle. */
function boxesLay(r, d, count, most, max) {
  const bc = Math.max(1, boxCols(d));
  const br = Math.max(1, Math.ceil(d / bc));
  let best = null;
  for (let cols = 1; cols <= Math.max(1, most); cols++) {
    const rows = Math.ceil(Math.max(1, most) / cols);
    const c = Math.min(r.w / (cols * (bc + 0.75)), r.h / (rows * (br + 0.85)), max);
    if (!best || c > best.c + 0.01) best = { c, cols, rows };
  }
  const { c, cols } = best;
  const w = (bc + 0.35) * c;
  const h = (br + 0.35) * c;
  return Array.from({ length: count }, (_, i) => {
    const row = Math.floor(i / cols);
    const inRow = Math.min(cols, count - row * cols);
    const rows = Math.ceil(count / cols);
    const cx = r.x + r.w / 2 + (i - row * cols - (inRow - 1) / 2) * (bc + 0.75) * c;
    const cy = r.y + r.h / 2 + (row - (rows - 1) / 2) * (br + 0.85) * c;
    return { x: cx - w / 2, y: cy - h / 2, w, h, cx, cy, c, hole: j => ({ x: ((j % bc) - (bc - 1) / 2) * c, y: (Math.floor(j / bc) - (br - 1) / 2) * c, c }) };
  });
}
const withSlots = cells => cells.map(b => ({ ...b, slot: j => { const o = b.hole(j); return { x: b.cx + o.x, y: b.cy + o.y, c: b.c }; } }));

function packLay(s, g) {
  const { S, small } = g;
  const zone = S.h * 0.56;
  const open = s.step === "guess" ? 0 : s.step === "act" && (leftOf(s) > 0 || openBox(s) < s.got.length) ? openBox(s) : -1;
  const count = Math.max(s.got.length, open + 1, s.step === "guess" ? 1 : 0);
  const r = { x: S.x + S.w * 0.03, y: S.y + (small ? 4 : 14), w: S.w * 0.94, h: zone - (small ? 6 : 20) };
  const row = boxesLay(r, s.d, count, Math.max(Math.min(3, Math.ceil(s.n / s.d)), count), small ? 30 : 52);
  if (s._box && row[open]) { const b = row[open]; row[open] = { ...b, x: s._box.x - b.w / 2, y: s._box.y - b.h / 2, cx: s._box.x, cy: s._box.y }; }
  const cells = withSlots(row);
  return { cells, open, pile: pileLay(pileSize(s), g, S.y + zone + (small ? 2 : 6)) };
}

function boatLay(s, g) {
  const { S, small } = g;
  const k = Math.max(3, s.got.length);
  const water = { x: S.x, y: S.y + S.h * (small ? 0.1 : 0.15), w: S.w, h: S.h * 0.5 };
  const cw = (S.w * 0.98) / k;
  const br = Math.ceil(s.d / 3);
  const c = Math.min(cw / 3.75, (water.h * (small ? 0.64 : 0.7)) / (br + 0.45), small ? 32 : 56);
  const cells = s.got.map((_, i) => {
    const cx = S.x + S.w / 2 + (i - (s.got.length - 1) / 2) * cw;
    const cy = water.y + water.h * (small ? 0.46 : 0.62) - (s._sail ?? 0) * water.h * (small ? 0.18 : 0.42) + Math.sin((s._t ?? 0) * 1.5 + i) * (small ? 1 : 2);
    const slot = j => { const row = Math.floor(j / 3); const inRow = Math.min(3, s.d - row * 3); return { x: cx + (j - row * 3 - (inRow - 1) / 2) * c, y: cy + (row - (br - 1) / 2) * c * 0.86 - c * 0.12, c: c * 0.98 }; };
    return { x: cx - cw / 2, y: water.y, w: cw, h: water.h, cx, cy, c, br, bw: 3.5 * c, bh: (br + 0.35) * c, slot };
  });
  return { cells, water, pile: pileLay(s.n, g, water.y + water.h + (small ? 2 : 10)) };
}

function ringLay(s, g) {
  const { S, small } = g;
  const r = roundOf(s);
  const table = { x: S.x + (small ? 4 : 18), y: S.y + S.h - (small ? 35 : 78), w: S.w - (small ? 8 : 36), h: small ? 33 : 70 };
  const free = table.y - S.y;
  const cx = S.x + S.w * (small ? 0.31 : 0.35);
  const cy = S.y + free * (small ? 0.52 : 0.53);
  const rx = small ? S.w * 0.245 : 218;
  const ry = free * (small ? 0.36 : 0.345);
  const R = small ? 16 : 34;
  const count = Math.max(1, s.stones);
  const stone = i => { const a = -Math.PI / 2 + (i * TAU) / count; return { x: cx + Math.cos(a) * rx, y: cy + Math.sin(a) * ry, r: R }; };
  const { quotient: q } = divide(s.n, s.d);
  const middle = withSlots(boxesLay({ x: cx - rx * 0.55, y: cy - ry * 0.55, w: rx * 1.1, h: ry * 1.1 }, s.d, 1, 1, small ? 19 : 40))[0];
  const stack = { x: S.x + S.w * (small ? 0.625 : 0.665), y: S.y + (small ? 16 : 34), w: S.w * (small ? 0.365 : 0.31), h: free * (small ? 0.52 : 0.56) };
  const full = withSlots(boxesLay(stack, s.d, q, Math.max(q, Math.floor(r.to / s.d)), small ? 18 : 32));
  const bag = { x: S.x + S.w * (small ? 0.72 : 0.755), y: stack.y + stack.h + (small ? 0 : 6), w: small ? 74 : 124, h: free - stack.h - (small ? 31 : 68) };
  return { cells: [...full, middle], middle, full, stone, table, bag, stack, cx, cy, rx, ry, count };
}

function lostLay(s, g) {
  const { S, small } = g;
  const r = roundOf(s);
  const { quotient: q } = divide(s.n, s.d);
  const cloth = { x: S.x + S.w * 0.02, y: S.y + 3, w: S.w * 0.96, h: S.h * 0.61 };
  const boxes = { x: cloth.x + cloth.w * 0.02, y: cloth.y + (small ? 6 : 14), w: cloth.w * 0.68, h: cloth.h - (small ? 22 : 48) };
  const loose = { x: cloth.x + cloth.w * 0.72, y: boxes.y, w: cloth.w * 0.26, h: boxes.h };
  const lc = grid(Math.max(1, s.d - 1), loose.w, loose.h, small ? 26 : 46);
  const y = S.y + S.h * 0.655;
  const h = S.h * 0.345;
  const srcBox = withSlots(boxesLay({ x: S.x + S.w * 0.1, y, w: S.w * 0.4, h: h - (small ? 13 : 26) }, s.d, 1, 1, small ? 21 : 42))[0];
  const srcNut = { x: S.x + S.w * 0.73, y: y + (h - (small ? 13 : 26)) / 2, c: small ? 26 : 46, r: small ? 24 : 46 };
  return { cells: withSlots(boxesLay(boxes, s.d, q, Math.max(6, r.q, q), small ? 24 : 44)), cloth, boxes, loose, looseAt: (j, m) => cellAt(j, m, lc, loose.x + loose.w / 2, loose.y + loose.h / 2), srcBox, srcNut };
}

function layout(s, g) {
  const work = workOf(s);
  if (work === "share") return shareLay(s, g);
  if (work === "pack") return s.d ? packLay(s, g) : { cells: [], open: -1, pile: pileLay(s.n, g, g.S.y + g.S.h * 0.56) };
  if (work === "boat") return boatLay(s, g);
  if (work === "ring") return ringLay(s, g);
  if (work === "lost") return lostLay(s, g);
  return { cells: [] };
}

/** Where every thing belongs now: exactly n of them. zone -1 is the pile or the loose place. */
function targets(s, L) {
  const work = workOf(s);
  const out = [];
  if (work === "column") return out;
  if (work === "ring" || work === "lost") {
    const { quotient: q, remainder: r } = divide(s.n, s.d);
    for (let i = 0; i < s.n; i++) {
      const b = Math.floor(i / s.d);
      if (work === "ring" && b === q - 1 && s._t < (s._packT ?? -9)) out.push({ ...L.middle.slot(i % s.d), zone: -1 }); // seen full before it flies off
      else if (b < q) out.push({ ...L.cells[b].slot(i % s.d), zone: b });
      else out.push(work === "ring" ? { ...L.middle.slot(i % s.d), zone: -1 } : { ...L.looseAt(i % s.d, r), zone: -1 });
    }
    return out;
  }
  s._loc = place(s._loc ?? [], s.n, s.got, s._hand ?? -1);
  s._hand = -1;
  const seat = Array(s.got.length).fill(0);
  let j = 0;
  for (let i = 0; i < s.n; i++) {
    const c = s._loc[i];
    const at = c < 0 ? L.pile.slot(j++) : L.cells[c].slot(seat[c]++);
    out.push({ x: at.x, y: at.y, c: at.c, zone: c });
  }
  return out;
}

/** The buttons on the bench under the scene. */
function buttons(s, g) {
  const { bar, small } = g;
  const list = moves(s).filter(m => !m.quiet);
  if (!list.length) return [];
  const gap = small ? 5 : 14;
  const most = list.length > 6 ? 68 : list.length === 1 ? 300 : 270;
  const w = Math.min(small ? 170 : most, (bar.w - gap * (list.length - 1)) / list.length);
  const x = bar.x + (bar.w - w * list.length - gap * (list.length - 1)) / 2;
  const h = Math.min(bar.h - (small ? 2 : 6), 62);
  return list.map((m, i) => ({ ...m, x: x + i * (w + gap), y: bar.y + (bar.h - h) / 2 + (small ? 1 : 2), w, h }));
}

// ---------- what moves ----------

function wake(s) {
  if (s._t != null) return;
  Object.assign(s, { _t: 0, _things: [], _loc: null, _hand: -1, _stepT: 0, _lampT: {}, _sail: s.mode === "boat" && s.step === "done" ? 1 : 0, _shakeT: -9, _happyT: -9, _hopT: -9, _touched: false, _sig: `${s.mode}${s.round}${s.kind}`, _stepWas: s.step, _digitT: s.digits.map(() => -9) });
}

function react(s, events) {
  for (const e of events) {
    if (e.name === "job-done") s._lampT[e.data.job - 1] = s._t;
    if (e.name === "divided") { s._happyT = s._t; }
    if (e.name === "round-dealt" && !e.data.given) s._shakeT = s._t;
    if (e.name === "work-checked" && !e.data.right) s._shakeT = s._t;
    if (e.name === "thing-added") { if (s.n % s.d === 0) s._packT = s._t + 0.75; s._hopT = s._t; }
    if (e.name === "digit-tried" && e.data.right) s._digitT[s.digits.length - 1] = s._t;
    if (e.name === "digit-tried" && !e.data.right) s._shakeT = s._t;
  }
  const sig = `${s.mode}${s.round}${s.kind}`;
  if (sig !== s._sig || (s.step === "guess" && s._stepWas !== "guess") || events.some(e => e.name === "job-opened" || e.name === "numbers-changed")) {
    if (sig !== s._sig) s._touched = false;
    Object.assign(s, { _sig: sig, _things: [], _loc: null, _sail: 0, _digitT: [], _fresh: true, _drag: null, _box: null, _held: null, _edits: null, _packT: -9 });
  }
  if (s._stepWas !== s.step) { s._stepT = s._t; s._stepWas = s.step; s._hint = null; }
}

function report(api, { name, data }) {
  switch (name) {
    case "job-opened": return api.emit("job-opened", data, "action");
    case "guess-made": return api.emit("guess-made", data, "action");
    case "thing-moved": return api.emit("thing-moved", data, "action");
    case "round-dealt": return api.emit("round-dealt", data, "action");
    case "boats-changed": return api.emit("boats-changed", data, "action");
    case "thing-added": return api.emit("thing-added", data, "action");
    case "stones-changed": return api.emit("stones-changed", data, "action");
    case "pile-built": return api.emit("pile-built", data, "action");
    case "numbers-changed": return api.emit("numbers-changed", data, "action");
    case "work-checked": return api.emit("work-checked", data, "result");
    case "answer-checked": return api.emit("answer-checked", data, "result");
    case "digit-tried": return api.emit("digit-tried", data, "result");
    case "divided": return api.emit("divided", data, "result");
    case "job-done": return api.emit("job-done", data, "goal");
  }
}

/** One learner action, from the scene or the panel. `hand`: the thing being carried. */
function run(s, api, id, { hand = -1, holding = false } = {}) {
  wake(s);
  s._hand = hand;
  const was = s.n;
  const events = act(s, id);
  // a whole box comes or goes: keep the other things where they are
  if (id === "box+" && events.length) (s._edits ??= []).push({ at: Math.floor(was / s.d) * s.d, add: s.d });
  if (id === "box-" && events.length) (s._edits ??= []).push({ at: (s._drag?.cell ?? Math.floor(was / s.d) - 1) * s.d, cut: s.d });
  react(s, events);
  for (const e of events) if (holding && e.name === "thing-moved") s._held = e; else report(api, e);
  if (events.length) { s._hint = null; api.sync(); }
  return events.length > 0;
}
const hint = (s, text) => { s._hint = { text, t: s._t }; };

/** Things glide to where they belong; when they change place they fly there in an arc, one after another. */
function step(s, dt) {
  wake(s);
  s._t += dt;
  s._sail += ((s.mode === "boat" && workOf(s) === "boat" && s.step === "done" ? 1 : 0) - s._sail) * (1 - Math.exp(-1.6 * dt));
  for (const o of s._things) {
    if (o.fly) {
      if ((o.fly.wait -= dt) > 0) continue;
      o.fly.t = Math.min(1, o.fly.t + dt / o.fly.dur);
      const u = ease(o.fly.t);
      o.x = lerp(o.fly.x, o.tx, u);
      o.y = lerp(o.fly.y, o.ty, u) - Math.sin(Math.PI * u) * o.fly.up;
      o.c = lerp(o.fly.c, o.tc, u);
      if (o.fly.t >= 1) { o.fly = null; o.land = s._t; }
    } else if (!o.held) {
      const k = 1 - Math.exp(-13 * dt);
      o.x += (o.tx - o.x) * k; o.y += (o.ty - o.y) * k; o.c += (o.tc - o.c) * k;
    }
  }
  if (s._box) for (const k of ["x", "y"]) s._box[k] += (s._box[`t${k}`] - s._box[k]) * (1 - Math.exp(-12 * dt));
  if (s._hint && s._t - s._hint.t > 3.2) s._hint = null;
}

/** Give every thing its place; new ones appear at `s._born`, moved ones start flying. */
function settle(s, g, L) {
  const want = targets(s, L);
  const size = `${g.w}x${g.h}`;
  const snap = s._size !== size || (!s._things.length && !s._fresh);
  s._size = size;
  let order = 0;
  if (!snap) for (const e of s._edits ?? []) {
    if (e.cut) { s._things.splice(e.at, e.cut); continue; }
    const at = s._born ?? { x: L.srcBox.cx, y: L.srcBox.cy };
    s._things.splice(e.at, 0, ...Array.from({ length: e.add }, (_, j) => { const o = L.srcBox.hole(j); return { x: at.x + o.x, y: at.y + o.y, c: o.c, zone: Math.floor(e.at / s.d), coat: 0, land: -9 }; }));
    s._born = null;
  }
  s._edits = null;
  const source = L.bag ? { x: L.bag.x + L.bag.w / 2, y: L.bag.y + L.bag.h / 2, c: L.middle.c } : L.srcNut;
  const things = want.map((to, i) => {
    let o = s._things[i];
    if (!o) {
      const from = !snap && !s._fresh ? s._born ?? source : null;
      o = { x: from ? from.x + (i % 3) * 4 : to.x, y: from ? from.y : to.y, c: from ? from.c ?? to.c : to.c, zone: to.zone, coat: i % COATS.length, land: s._fresh ? s._t + i * 0.012 : -9 };
      if (from) o.fly = { t: 0, wait: order++ * 0.05, dur: 0.42, x: o.x, y: o.y, c: o.c, up: g.small ? 22 : 50 };
    } else if (snap) Object.assign(o, { x: to.x, y: to.y, c: to.c, fly: null });
    else if (o.zone !== to.zone && !o.held) o.fly = { t: 0, wait: order++ * (s.n > 30 ? 0.03 : 0.06), dur: 0.42, x: o.x, y: o.y, c: o.c, up: Math.min(g.small ? 26 : 60, Math.hypot(to.x - o.x, to.y - o.y) * 0.3) };
    Object.assign(o, { zone: to.zone, tx: to.x, ty: to.y, tc: to.c });
    return o;
  });
  s._things = things;
  s._fresh = false;
  s._born = null;
}

// ---------- pointer ----------

const near = (list, p, reach) => {
  let best = -1;
  let far = reach;
  list.forEach((o, i) => { const k = o ? Math.hypot(o.x - p.x, o.y - p.y) : Infinity; if (k < far) { far = k; best = i; } });
  return best;
};
const cellUnder = (L, p, pad = 0) => L.cells.findIndex(c => inside(c, p, pad));

const pointer = {
  down(p, s, api, view) {
    wake(s);
    const g = geo(view);
    for (let i = 0; i < MODES.length; i++) if (inside(g.tab(i), p)) { run(s, api, `mode:${MODES[i]}`); return true; }
    const b = buttons(s, g).find(q => inside(q, p, g.small ? 2 : 4));
    if (b) { run(s, api, b.id); return true; }
    if (s._drag || !inside(g.S, p, 6)) return false;
    if (s.step === "guess") { hint(s, "Đoán trước đã nhé: bấm một nút ở dưới."); return true; }
    if (s.step !== "act") return false;
    const work = workOf(s);
    const L = layout(s, g);
    const reach = g.small ? 26 : 38;
    s._touched = true;
    if (work === "ring") {
      const d = L.bag;
      if (inside(d, p, 12) || inside(L.middle, p, 10)) { s._drag = { kind: "add", x: p.x, y: p.y, x0: p.x, y0: p.y, home: inside(d, p, 12) }; return true; }
      return false;
    }
    if (work === "lost") {
      if (inside(L.srcBox, p, 12)) { s._drag = { kind: "box+", x: p.x, y: p.y, x0: p.x, y0: p.y }; return true; }
      if (Math.hypot(p.x - L.srcNut.x, p.y - L.srcNut.y) < L.srcNut.r + 10) { s._drag = { kind: "nut+", x: p.x, y: p.y, x0: p.x, y0: p.y }; return true; }
      const k = cellUnder(L, p, 3);
      if (k >= 0) { s._drag = { kind: "box-", cell: k, x: p.x, y: p.y, x0: p.x, y0: p.y }; return true; }
      if (inside(L.loose, p, 8) && s.n % s.d) { s._drag = { kind: "nut-", x: p.x, y: p.y, x0: p.x, y0: p.y }; return true; }
      return false;
    }
    if (work === "column" || !s.d) return false;
    const things = s._things;
    if (work === "pack" && L.open >= 0) {
      const b = L.cells[L.open];
      if (inside(b, p, 8)) { s._drag = { kind: "scoop", dx: b.cx - p.x, dy: b.cy - p.y, x: p.x, y: p.y, x0: p.x, y0: p.y, took: 0 }; s._box = { x: b.cx, y: b.cy, tx: b.cx, ty: b.cy }; return true; }
    }
    let i = near(things.map(o => (o.zone < 0 ? o : null)), p, inside(L.pile.rect, p) ? 999 : reach);
    if (i < 0) {
      i = near(things.map(o => (o.zone >= 0 ? o : null)), p, work === "boat" ? reach * 0.8 : Math.max(18, things[0]?.c ?? 18) * 0.75);
      if (i >= 0 && work === "pack" && s.got[things[i].zone] === s.d && things[i].zone !== s.got.length - 1) { hint(s, "Hộp này đầy rồi, để yên nhé."); return true; }
    }
    if (i >= 0) { const o = things[i]; s._drag = { kind: "thing", i, from: o.zone, x: p.x, y: p.y, x0: p.x, y0: p.y }; o.held = true; o.fly = null; return true; }
    const k = cellUnder(L, p);
    if (k >= 0) {
      if (!leftOf(s)) hint(s, work === "boat" ? "Trên bờ hết bạn rồi." : `Trên gốc cây hết ${itemOf(s).unit} rồi.`);
      else if (work === "boat" && s.got[k] >= s.d) hint(s, `Thuyền này đủ ${s.d} bạn rồi.`);
      else run(s, api, work === "pack" ? "one" : `give:${k}`);
      return true;
    }
    return false;
  },
  move(p, s, api, view) {
    const d = s._drag;
    if (!d) return;
    Object.assign(d, { x: p.x, y: p.y });
    if (Math.hypot(p.x - d.x0, p.y - d.y0) > 7) d.moved = true;
    const g = geo(view);
    if (d.kind === "thing") { const o = s._things[d.i]; if (o) Object.assign(o, { x: p.x, y: p.y - (g.small ? 14 : 8), c: Math.max(o.tc * 1.18, g.small ? 26 : 42) }); return; }
    if (d.kind !== "scoop" || !d.moved) return;
    // the box runs over the stump and takes what it touches, until it is full
    Object.assign(s._box, { tx: p.x + d.dx, ty: p.y + d.dy, x: p.x + d.dx, y: p.y + d.dy });
    const L = layout(s, g);
    const b = L.cells[L.open];
    if (!b) return;
    const i = near(s._things.map(o => (o.zone < 0 && !o.fly ? o : null)), { x: s._box.x, y: s._box.y }, Math.max(b.w, b.h) * 0.62);
    if (i < 0 || s._t - (d.last ?? -1) < 0.07) return;
    d.last = s._t;
    const k = L.open;
    run(s, api, "one", { hand: i, holding: true });
    d.took++;
    if (s.got[k] === s.d) { s._drag = null; s._box = null; finishHold(s, api); }
  },
  up(p, s, api, view) {
    const d = s._drag;
    if (!d) return;
    const g = geo(view);
    const L = layout(s, g);
    const tap = !d.moved;
    const work = workOf(s);
    if (d.kind === "scoop") {
      s._box = null;
      if (tap) run(s, api, "one");
      else if (!d.took) hint(s, `Kéo hộp chạm vào ${itemOf(s).unit} trên gốc cây nhé.`);
      finishHold(s, api);
    } else if (d.kind === "add") {
      s._born = tap || !d.home ? { x: L.bag.x + L.bag.w / 2, y: L.bag.y + L.bag.h / 2, c: L.middle.c } : { x: p.x, y: p.y, c: L.middle.c };
      if (tap || Math.hypot((p.x - L.cx) / L.rx, (p.y - L.cy) / L.ry) < 1.25) { if (!run(s, api, "add")) hint(s, s.told === "splash" ? "Thêm hòn đá cho Sóc đã nhé." : "Cất hòn đá thừa đã nhé."); }
      else hint(s, "Thả vào chiếc hộp ở giữa nhé.");
      if (!s._things.length) s._born = null;
    } else if (d.kind === "box+" || d.kind === "nut+") {
      const over = tap || inside(L.cloth, p, 12);
      const at = d.kind === "box+" ? { x: L.srcBox.cx, y: L.srcBox.cy, c: L.srcBox.c } : L.srcNut;
      s._born = tap ? { x: at.x, y: at.y, c: at.c } : { x: p.x, y: p.y, c: at.c };
      if (!over) hint(s, "Thả lên khăn nhé.");
      else if (!run(s, api, d.kind)) hint(s, "Khăn đầy rồi, bớt đi nhé.");
    } else if (d.kind === "box-" || d.kind === "nut-") {
      if (tap || !inside(L.cloth, p, 6)) run(s, api, d.kind);
    } else if (d.kind === "thing") {
      const o = s._things[d.i];
      if (o) o.held = false;
      const back = () => { if (o) o.fly = { t: 0, wait: 0, dur: 0.3, x: o.x, y: o.y, c: o.c, up: 14 }; };
      const k = cellUnder(L, p, 4);
      if (tap) {
        if (d.from < 0) { if (!run(s, api, "one", { hand: d.i })) back(); }
        else if (!run(s, api, work === "pack" ? "back" : `take:${d.from}`, { hand: d.i })) back();
      } else if (k >= 0 && k !== d.from) {
        if (work === "boat" && s.got[k] >= s.d) { back(); hint(s, `Thuyền này đủ ${s.d} bạn rồi.`); }
        else if (work === "pack") { if (d.from >= 0 || !run(s, api, "one", { hand: d.i })) back(); }
        else {
          if (d.from >= 0) run(s, api, `take:${d.from}`, { hand: d.i });
          if (!run(s, api, `give:${k}`, { hand: d.i })) back();
        }
      } else if (d.from >= 0 && k < 0 && inside({ ...L.pile.rect, x: g.S.x, w: g.S.w }, p, 6)) run(s, api, work === "pack" ? "back" : `take:${d.from}`, { hand: d.i });
      else { back(); if (k < 0 && d.from < 0 && !inside(L.pile.rect, p)) hint(s, work === "boat" ? "Thả lên một chiếc thuyền nhé." : work === "pack" ? "Thả vào hộp nhé." : "Thả vào lá của một bạn sóc nhé."); }
    }
    s._drag = null;
    api.sync();
  },
  hover(p, s, api, view) {
    wake(s);
    const g = geo(view);
    s._hover = buttons(s, g).find(q => inside(q, p))?.id ?? null;
    s._hoverTab = MODES.findIndex((m, i) => inside(g.tab(i), p));
    let hot = !!s._hover || s._hoverTab >= 0;
    s._hot = -1;
    if (!hot && s.step === "act" && inside(g.S, p)) {
      const work = workOf(s);
      const L = layout(s, g);
      if (L.pile) { s._hot = near(s._things, p, 36); hot = s._hot >= 0 || cellUnder(L, p) >= 0; }
      else if (work === "ring") hot = inside(L.bag, p, 8) || inside(L.middle, p, 8);
      else if (work === "lost") hot = inside(L.srcBox, p, 8) || Math.hypot(p.x - L.srcNut.x, p.y - L.srcNut.y) < L.srcNut.r + 8 || cellUnder(L, p) >= 0;
    }
    document.querySelector("canvas").style.cursor = hot ? "pointer" : "default";
  },
};
function finishHold(s, api) { if (s._held) { report(api, s._held); s._held = null; } }

// ---------- drawing: things kept as pictures ----------

const kept = new Map();
/** A picture painted once at this size and reused. paint(c, w, h) works in CSS px. */
function sprite(key, w, h, paint) {
  const k = `${key}|${Math.round(w)}x${Math.round(h)}|${dpr()}`;
  let c = kept.get(k);
  if (!c) {
    if (kept.size > 260) kept.clear();
    c = canvasOf(w * dpr(), h * dpr());
    const x = c.getContext("2d");
    x.scale(dpr(), dpr());
    x.lineCap = x.lineJoin = "round";
    paint(x, w, h);
    kept.set(k, c);
  }
  return c;
}
const box = (c, x, y, w, h, r) => { c.beginPath(); c.roundRect(x, y, w, h, Math.max(0, Math.min(r, w / 2, h / 2))); };
const oval = (c, x, y, rx, ry, rot = 0) => { c.beginPath(); c.ellipse(x, y, Math.max(0, rx), Math.max(0, ry), rot, 0, TAU); };
const blob = (c, x, y, rx, ry, color, rot = 0) => { c.fillStyle = color; oval(c, x, y, rx, ry, rot); c.fill(); };

/** One thing to share, drawn in a circle of radius 50. */
const PAINT = {
  chestnut(c) {
    const g = c.createRadialGradient(-14, -14, 4, 0, 4, 52);
    g.addColorStop(0, "#c8733a"); g.addColorStop(0.45, "#98481f"); g.addColorStop(1, "#5c2410");
    c.fillStyle = g;
    c.beginPath(); c.moveTo(0, -46); c.bezierCurveTo(14, -34, 45, -30, 45, 6); c.bezierCurveTo(45, 32, 22, 42, 0, 42); c.bezierCurveTo(-22, 42, -45, 32, -45, 6); c.bezierCurveTo(-45, -30, -14, -34, 0, -46); c.fill();
    c.strokeStyle = "#4a1c0b"; c.lineWidth = 3; c.stroke();
    c.save(); c.clip(); blob(c, 0, 43, 40, 17, "#e8c492"); c.strokeStyle = "rgba(120,60,20,.5)"; c.lineWidth = 2; oval(c, 0, 43, 40, 17); c.stroke(); c.restore();
    c.strokeStyle = "rgba(255,225,185,.75)"; c.lineWidth = 6; c.beginPath(); c.arc(0, 2, 31, Math.PI * 1.08, Math.PI * 1.38); c.stroke();
    c.strokeStyle = "rgba(60,20,5,.35)"; c.lineWidth = 2; for (const k of [-1, 1]) { c.beginPath(); c.moveTo(0, -42); c.quadraticCurveTo(k * 18, -14, k * 15, 24); c.stroke(); }
  },
  berry(c) {
    const g = c.createRadialGradient(-12, -12, 4, 0, 2, 54);
    g.addColorStop(0, "#ff7a6b"); g.addColorStop(0.5, "#e2322f"); g.addColorStop(1, "#a01322");
    c.fillStyle = g;
    c.beginPath(); c.moveTo(0, 46); c.bezierCurveTo(-24, 34, -46, 0, -36, -20); c.bezierCurveTo(-26, -38, -8, -32, 0, -28); c.bezierCurveTo(8, -32, 26, -38, 36, -20); c.bezierCurveTo(46, 0, 24, 34, 0, 46); c.fill();
    c.strokeStyle = "#8c1020"; c.lineWidth = 3; c.stroke();
    for (const [x, y] of [[-20, -8], [0, -10], [20, -8], [-11, 8], [11, 8], [0, 24]]) blob(c, x, y, 2.6, 4, "#ffe08a");
    c.fillStyle = "#3f8f3c"; c.beginPath(); for (let i = 0; i < 5; i++) { const a = -Math.PI * 0.95 + i * Math.PI * 0.225; c.moveTo(0, -26); c.quadraticCurveTo(Math.cos(a - 0.2) * 20, -28 + Math.sin(a - 0.2) * 12, Math.cos(a) * 32, -26 + Math.sin(a) * 18); c.quadraticCurveTo(Math.cos(a + 0.3) * 16, -24 + Math.sin(a + 0.3) * 8, 0, -22); } c.fill();
    c.strokeStyle = "#3f8f3c"; c.lineWidth = 5; c.beginPath(); c.moveTo(0, -28); c.lineTo(4, -46); c.stroke();
  },
  candy(c) {
    c.fillStyle = "#f7b733"; c.strokeStyle = "#a8641a"; c.lineWidth = 3;
    for (const k of [-1, 1]) { c.beginPath(); c.moveTo(k * 24, 0); c.lineTo(k * 47, -20); c.quadraticCurveTo(k * 39, 0, k * 47, 20); c.closePath(); c.fill(); c.stroke(); }
    const g = c.createRadialGradient(-10, -12, 3, 0, 0, 32); g.addColorStop(0, "#ffd9ea"); g.addColorStop(0.5, "#ee5f96"); g.addColorStop(1, "#b52f68");
    blob(c, 0, 0, 30, 30, g);
    c.save(); oval(c, 0, 0, 30, 30); c.clip(); c.strokeStyle = "rgba(255,255,255,.75)"; c.lineWidth = 6; for (const k of [-24, 0, 24]) { c.beginPath(); c.moveTo(k - 10, 32); c.quadraticCurveTo(k + 8, 0, k + 14, -32); c.stroke(); } c.restore();
    c.strokeStyle = "#8d2350"; c.lineWidth = 3; oval(c, 0, 0, 30, 30); c.stroke();
  },
};
function drawThing(ctx, s, x, y, c, k = 1) {
  if (c < 1) return;
  const size = Math.ceil(c / 4) * 4; // a few sizes only, however the thing grows on its way
  const pic = sprite(s.item, size, size, (q, w) => { q.translate(w / 2, w / 2); q.scale(w / 104, w / 104); PAINT[s.item](q); });
  pic.thing = true;
  const z = c * k;
  ctx.fillStyle = "rgba(40,20,5,.22)"; oval(ctx, x + c * 0.03, y + c * 0.36, c * 0.36, c * 0.13); ctx.fill();
  ctx.drawImage(pic, x - z / 2, y - z / 2, z, z);
}

/** A squirrel seen from the front, feet at (0, 0), 100 high. mood: "calm" | "happy" | "sad" | "ask". */
function squirrel(c, coat, mood = "calm", t = 0, head = false) {
  const { fur, dark, belly, scarf } = COATS[coat % COATS.length];
  const blink = (t * 0.7 + coat * 1.7) % 4 < 0.12;
  c.lineCap = c.lineJoin = "round";
  if (!head) {
    c.save(); c.translate(12, -8); c.rotate(Math.sin(t * 1.7 + coat) * 0.05);
    c.fillStyle = dark; c.beginPath(); c.moveTo(-6, 2); c.bezierCurveTo(44, 10, 58, -28, 42, -58); c.bezierCurveTo(32, -84, 2, -80, 6, -62); c.bezierCurveTo(10, -50, 25, -56, 23, -42); c.bezierCurveTo(20, -28, 0, -24, -10, -10); c.closePath(); c.fill();
    c.strokeStyle = fur; c.lineWidth = 9; c.beginPath(); c.moveTo(12, -8); c.bezierCurveTo(36, -14, 40, -38, 30, -58); c.stroke();
    c.restore();
    blob(c, -11, -3, 11, 5.5, dark); blob(c, 11, -3, 11, 5.5, dark);
    blob(c, 0, -26, 22, 26, fur); blob(c, 0, -21, 13.5, 19, belly);
    const up = mood === "happy" ? 1 : mood === "ask" ? 0.6 : 0;
    c.strokeStyle = fur; c.lineWidth = 9;
    for (const k of [-1, 1]) { c.beginPath(); c.moveTo(k * 17, -36); c.quadraticCurveTo(k * 28, -30 - up * 12, k * (14 + up * 15), -22 - up * (34 + Math.sin(t * 9 + coat) * 4)); c.stroke(); }
  }
  else { c.fillStyle = dark; c.beginPath(); c.moveTo(14, -42); c.bezierCurveTo(46, -38, 50, -70, 41, -84); c.bezierCurveTo(33, -98, 14, -92, 21, -80); c.bezierCurveTo(28, -72, 32, -52, 14, -46); c.closePath(); c.fill(); c.strokeStyle = fur; c.lineWidth = 5; c.beginPath(); c.moveTo(27, -47); c.bezierCurveTo(41, -52, 41, -72, 34, -83); c.stroke(); }
  // ears with tufts, then the round head
  for (const k of [-1, 1]) {
    c.strokeStyle = dark; c.lineWidth = 2.6; c.beginPath(); for (const q of [-3, 0, 3]) { c.moveTo(k * 18, -90); c.lineTo(k * (19.5 + q * 0.9), -100 + Math.abs(q)); } c.stroke();
    blob(c, k * 17.5, -83, 7.6, 10.5, fur, k * 0.25); blob(c, k * 17.5, -82, 4.2, 6.8, "#f3b7a0", k * 0.25);
  }
  blob(c, 0, -65, 27, 22.5, fur);
  blob(c, -11, -57, 12.5, 10.5, belly); blob(c, 11, -57, 12.5, 10.5, belly);
  blob(c, -20, -57, 4.5, 3.2, "rgba(240,110,90,.45)"); blob(c, 20, -57, 4.5, 3.2, "rgba(240,110,90,.45)");
  c.strokeStyle = c.fillStyle = "#2a1710";
  c.lineWidth = 2.6;
  if (mood === "happy") for (const k of [-1, 1]) { c.beginPath(); c.arc(k * 10.5, -67, 4.6, Math.PI * 1.1, Math.PI * 1.9); c.stroke(); }
  else if (blink) for (const k of [-1, 1]) { c.beginPath(); c.moveTo(k * 10.5 - 4, -68); c.lineTo(k * 10.5 + 4, -68); c.stroke(); }
  else for (const k of [-1, 1]) { blob(c, k * 10.5, -68, 4.6, 5.6, "#2a1710"); blob(c, k * 10.5 + 1.6, -70.2, 1.8, 2, "#fff"); }
  if (mood === "sad" || mood === "ask") { c.strokeStyle = dark; c.lineWidth = 2.4; for (const k of [-1, 1]) { c.beginPath(); c.moveTo(k * 6, -79); c.lineTo(k * 15, -75.5); c.stroke(); } }
  blob(c, 0, -61, 4, 3, "#5a2a1c");
  c.strokeStyle = "#5a2a1c"; c.lineWidth = 2;
  c.beginPath();
  if (mood === "sad") c.arc(0, -47, 5, Math.PI * 1.2, Math.PI * 1.8); else { c.arc(-4, -56, 4, 0.1, Math.PI * 0.85); c.moveTo(8, -56); c.arc(4, -56, 4, 0.1, Math.PI * 0.85); }
  c.stroke();
  if (mood !== "sad") { c.fillStyle = "#fff"; box(c, -3, -53, 6, 5.5, 1.5); c.fill(); }
  c.fillStyle = scarf; box(c, -19, -46, 38, 8.5, 4); c.fill();
  c.fillStyle = "rgba(255,255,255,.6)"; for (let i = 0; i < 5; i++) { if (coat % 2) blob(c, -14 + i * 7, -41.8, 1.7, 1.7, "rgba(255,255,255,.75)"); else c.fillRect(-15 + i * 7, -46, 2.4, 8.5); }
  if (!head) { c.fillStyle = scarf; box(c, 6, -42, 9, 18, 3); c.fill(); }
}
/** Head and scarf only, for the bank and the boats. */
function drawHead(ctx, coat, x, y, c, mood = "calm") {
  const size = Math.ceil(c / 4) * 4;
  const pic = sprite(`head${coat % COATS.length}${mood}`, size, size, (q, w) => { q.translate(w * 0.44, w * 1.33); q.scale(w / 74, w / 74); squirrel(q, coat, mood, 1, true); });
  pic.thing = true;
  ctx.fillStyle = "rgba(20,30,20,.2)"; oval(ctx, x, y + c * 0.42, c * 0.36, c * 0.11); ctx.fill();
  ctx.drawImage(pic, x - (c * 1.1) / 2, y - (c * 1.1) / 2, c * 1.1, c * 1.1);
}
function drawSquirrel(ctx, x, feet, tall, coat, mood, t) {
  const k = tall / 100;
  const hop = mood === "happy" ? Math.abs(Math.sin(t * 6 + coat)) * 5 : 0;
  ctx.fillStyle = "rgba(30,40,15,.25)"; oval(ctx, x, feet, 30 * k, 6 * k); ctx.fill();
  ctx.save(); ctx.translate(x, feet - hop * k); ctx.scale(k, k * (1 + Math.sin(t * 2.4 + coat) * 0.008)); squirrel(ctx, coat, mood, t); ctx.restore();
}

/** The owl who asks: claws at (0, 0), 100 high. */
function owl(c, t, mood) {
  const tilt = mood === "ask" ? Math.sin(t * 1.3) * 0.09 : mood === "no" ? Math.sin(t * 5) * 0.03 : 0;
  const flap = mood === "ok" ? 0.35 + Math.abs(Math.sin(t * 6)) * 0.5 : 0;
  c.lineCap = c.lineJoin = "round";
  for (const k of [-1, 1]) { c.save(); c.translate(k * 27, -50); c.rotate(k * -flap * 1.4); c.fillStyle = "#6d5037"; c.beginPath(); c.moveTo(0, -8); c.quadraticCurveTo(k * 18, 18, k * 2, 40); c.quadraticCurveTo(k * -12, 22, 0, -8); c.fill(); c.restore(); }
  blob(c, 0, -36, 31, 37, "#8c6a4a"); blob(c, 0, -29, 21, 28, "#f0dcb8");
  c.strokeStyle = "#b08a5d"; c.lineWidth = 2.6; for (let r = 0; r < 3; r++) for (let i = -1; i <= 1; i++) { c.beginPath(); c.arc(i * 11 + (r % 2 ? 5 : 0) - (r % 2 ? 2 : 0), -40 + r * 12, 4.5, 0.2, Math.PI - 0.2); c.stroke(); }
  c.fillStyle = "#e39a2d"; for (const k of [-1, 1]) { box(c, k * 12 - 7, -3, 14, 6, 3); c.fill(); }
  c.save(); c.translate(0, -66); c.rotate(tilt);
  c.fillStyle = "#6d5037"; c.beginPath(); c.moveTo(-31, -30); c.quadraticCurveTo(-12, -24, 0, -24); c.quadraticCurveTo(12, -24, 31, -30); c.quadraticCurveTo(38, 2, 24, 14); c.quadraticCurveTo(0, 24, -24, 14); c.quadraticCurveTo(-38, 2, -31, -30); c.fill();
  blob(c, -13, -4, 14, 14.5, "#f7e9cd"); blob(c, 13, -4, 14, 14.5, "#f7e9cd");
  const shut = (t * 0.6) % 5 < 0.13;
  for (const k of [-1, 1]) {
    if (mood === "ok" || shut) { c.strokeStyle = "#2a1710"; c.lineWidth = 3; c.beginPath(); if (shut) { c.moveTo(k * 13 - 6, -4); c.lineTo(k * 13 + 6, -4); } else c.arc(k * 13, -1, 6.5, Math.PI * 1.1, Math.PI * 1.9); c.stroke(); }
    else { blob(c, k * 13, -4, 8.5, 8.5, "#2a1710"); blob(c, k * 13 + 3, -7, 2.8, 2.8, "#fff"); }
    c.strokeStyle = "#c9972c"; c.lineWidth = 2.6; oval(c, k * 13, -4, 14, 14); c.stroke();
  }
  c.fillStyle = "#e39a2d"; c.beginPath(); c.moveTo(-5, 3); c.lineTo(5, 3); c.lineTo(0, 13); c.closePath(); c.fill();
  c.restore();
}

// ---------- drawing: the forest ----------

function tree(c, x, base, h, tone, trunk, seed) {
  c.fillStyle = trunk; c.beginPath(); c.moveTo(x - h * 0.045, base); c.quadraticCurveTo(x - h * 0.02, base - h * 0.3, x - h * 0.018, base - h * 0.62); c.lineTo(x + h * 0.018, base - h * 0.62); c.quadraticCurveTo(x + h * 0.02, base - h * 0.3, x + h * 0.045, base); c.fill();
  for (let i = 0; i < 11; i++) {
    const a = rnd(seed, i) * TAU; const r = Math.sqrt(rnd(seed, i + 40)) * h * 0.24;
    blob(c, x + Math.cos(a) * r * 1.05, base - h * 0.7 + Math.sin(a) * r * 0.9, h * (0.12 + 0.07 * rnd(seed, i + 80)), h * (0.11 + 0.06 * rnd(seed, i + 90)), tone);
  }
  c.globalAlpha *= 0.35;
  for (let i = 0; i < 7; i++) { const a = rnd(seed + 5, i) * TAU; const r = Math.sqrt(rnd(seed + 5, i + 40)) * h * 0.2; blob(c, x - h * 0.05 + Math.cos(a) * r, base - h * 0.77 + Math.sin(a) * r * 0.8, h * 0.075, h * 0.06, "#fff3c4"); }
  c.globalAlpha /= 0.35;
}
function birch(c, x, top, base, w, seed) {
  const g = c.createLinearGradient(x - w / 2, 0, x + w / 2, 0); g.addColorStop(0, "#cfc9bd"); g.addColorStop(0.35, "#fbf8f0"); g.addColorStop(1, "#b9b1a3");
  c.fillStyle = g; c.beginPath(); c.moveTo(x - w * 0.5, top); c.lineTo(x + w * 0.5, top); c.lineTo(x + w * 0.56, base - w * 0.4); c.quadraticCurveTo(x + w * 0.65, base, x + w * 1.05, base + w * 0.08); c.lineTo(x - w * 1.05, base + w * 0.08); c.quadraticCurveTo(x - w * 0.65, base, x - w * 0.56, base - w * 0.4); c.closePath(); c.fill();
  c.fillStyle = "rgba(60,48,40,.72)";
  for (let i = 0; i < (base - top) / (w * 0.75); i++) { const y = top + i * w * 0.75 + rnd(seed, i) * w * 0.4; const l = w * (0.2 + 0.4 * rnd(seed + 3, i)); const left = rnd(seed + 9, i) < 0.5; box(c, left ? x - w * 0.48 : x + w * 0.48 - l, y, l, w * 0.09, 2); c.fill(); }
}
const LEAF = (c, r, color) => { c.fillStyle = color; c.beginPath(); c.moveTo(-r, 0); c.quadraticCurveTo(-r * 0.2, -r * 0.9, r, 0); c.quadraticCurveTo(-r * 0.2, r * 0.9, -r, 0); c.fill(); c.strokeStyle = "rgba(80,30,5,.35)"; c.lineWidth = Math.max(0.6, r * 0.1); c.beginPath(); c.moveTo(-r * 1.3, 0); c.lineTo(r * 0.7, 0); c.stroke(); };

function backdrop(s, g) {
  return sprite(`wood-${s.season}`, g.w, g.h, (c, w, h) => {
    const L = LOOK[s.season];
    const { S, small } = g;
    const line = S.y + S.h * 0.27; // where the grass begins
    const sky = c.createLinearGradient(0, 0, 0, line); sky.addColorStop(0, L.sky[0]); sky.addColorStop(1, L.sky[1]);
    c.fillStyle = sky; c.fillRect(0, 0, w, h);
    const sun = c.createRadialGradient(w * 0.72, S.y, 4, w * 0.72, S.y, w * 0.45); sun.addColorStop(0, L.sun); sun.addColorStop(1, "rgba(255,255,255,0)");
    c.fillStyle = sun; c.fillRect(0, 0, w, line);
    const u = Math.max(S.h * 0.8, 150);
    for (let i = 0; i < 15; i++) { c.globalAlpha = 0.75; tree(c, ((i + rnd(i, 1) * 0.7) / 15) * w * 1.04, line - S.h * 0.02, u * (0.62 + 0.25 * rnd(i, 2)), L.far[i % 3], L.far[(i + 1) % 3], i + 3); }
    c.globalAlpha = 1;
    for (let i = 0; i < 10; i++) { const x = (i / 9) * w * 1.06 - w * 0.03; if (Math.abs(x / w - 0.55) < 0.07) continue; tree(c, x, line + S.h * 0.015, u * (0.75 + 0.3 * rnd(i, 7)), L.mid[Math.floor(rnd(i, 9) * 4)], L.trunk, i + 60); }
    // light through the crowns
    for (let i = 0; i < 5; i++) { const x = w * (0.52 + i * 0.1); const q = c.createLinearGradient(x, 0, x - w * 0.25, S.y + S.h); q.addColorStop(0, "rgba(255,250,215,.34)"); q.addColorStop(1, "rgba(255,250,215,0)"); c.fillStyle = q; c.beginPath(); c.moveTo(x, 0); c.lineTo(x + w * 0.035, 0); c.lineTo(x - w * 0.16, S.y + S.h); c.lineTo(x - w * 0.27, S.y + S.h); c.fill(); }
    const grass = c.createLinearGradient(0, line, 0, h); grass.addColorStop(0, L.ground[0]); grass.addColorStop(1, L.ground[1]);
    c.fillStyle = grass; c.beginPath(); c.moveTo(0, line + 4); for (let i = 0; i <= 12; i++) c.quadraticCurveTo(((i - 0.5) / 12) * w, line - 6 + 8 * rnd(i, 21), (i / 12) * w, line + 2 + 4 * rnd(i, 22)); c.lineTo(w, h); c.lineTo(0, h); c.fill();
    birch(c, w * 0.015, 0, line + S.h * 0.1, small ? 18 : 42, 4); birch(c, w * 0.985, 0, line + S.h * 0.08, small ? 16 : 38, 8);
    c.lineWidth = small ? 1 : 1.8;
    for (let i = 0; i < 110; i++) {
      const y = line + 8 + rnd(i, 31) ** 0.8 * (h - line); const x = rnd(i, 32) * w; const z = (small ? 3.4 : 7) * (0.6 + (y - line) / (h - line));
      if (i % 3) { c.strokeStyle = s.season === "winter" ? "rgba(120,150,170,.35)" : "rgba(40,80,30,.3)"; c.beginPath(); for (const k of [-1, 0, 1]) { c.moveTo(x, y); c.quadraticCurveTo(x + k * z * 0.4, y - z * 0.8, x + k * z, y - z * 1.3); } c.stroke(); }
      else { c.save(); c.translate(x, y); c.rotate(rnd(i, 33) * TAU); c.globalAlpha = 0.85; LEAF(c, z * 0.8, L.leaf[i % 4]); c.restore(); }
    }
  });
}

/** Leaves, petals or snow drifting down in front of the trees. */
function drift(ctx, s, g) {
  const { leaf } = LOOK[s.season];
  for (let i = 0; i < (g.small ? 7 : 13); i++) {
    const u = (rnd(i, 51) + s._t * (0.035 + 0.02 * rnd(i, 52))) % 1;
    const x = (rnd(i, 53) + Math.sin(s._t * 0.6 + i) * 0.025) * g.w;
    const y = g.tabH + u * (g.S.y + g.S.h * 0.45 - g.tabH);
    ctx.save(); ctx.globalAlpha = 0.9 * Math.min(1, (1 - u) * 5); ctx.translate(x, y);
    if (s.season === "winter") blob(ctx, 0, 0, g.small ? 1.8 : 3.4, g.small ? 1.8 : 3.4, "#fff"); else { ctx.rotate(s._t * (0.6 + rnd(i, 54)) + i); LEAF(ctx, g.small ? 4 : 8, leaf[i % 4]); }
    ctx.restore();
  }
}

// ---------- drawing: stump, leaves, boxes, boats ----------

function drawStump(ctx, s, g, P) {
  const { rect: r } = P;
  const lip = g.small ? 9 : 18;
  const pic = sprite("stump", r.w + 8, r.h + 8, (c, W, H) => {
    const w = W - 8; const h = H - 8 - lip;
    const shape = dy => { c.beginPath(); for (let i = 0; i <= 60; i++) { const a = (i / 60) * TAU; const k = 1 / (Math.abs(Math.cos(a)) ** 3.4 + Math.abs(Math.sin(a)) ** 3.4) ** (1 / 3.4); const wob = 1 + 0.012 * Math.sin(a * 7) + 0.008 * Math.sin(a * 13); c.lineTo(W / 2 + (Math.cos(a) * k * wob * w) / 2, 4 + dy + h / 2 + (Math.sin(a) * k * wob * h) / 2); } c.closePath(); };
    c.fillStyle = "rgba(30,30,10,.25)"; oval(c, W / 2, H - lip * 0.4, w * 0.5, lip * 0.8); c.fill();
    c.fillStyle = "#6e4626"; shape(lip); c.fill();
    const g2 = c.createRadialGradient(W / 2, h / 2, 5, W / 2, h / 2, w * 0.55); g2.addColorStop(0, "#f6dcab"); g2.addColorStop(0.75, "#e9c388"); g2.addColorStop(1, "#cf9f60");
    c.fillStyle = "#8b5a31"; shape(0); c.fill();
    c.save(); c.translate(W / 2, 4 + h / 2); c.scale((w - lip) / w, (h - lip * 0.9) / h); c.translate(-W / 2, -4 - h / 2); c.fillStyle = g2; shape(0); c.fill(); c.restore();
    c.strokeStyle = "rgba(150,95,45,.24)"; c.lineWidth = 1.5; for (let k = 0.14; k < 0.9; k += 0.13) { oval(c, W * 0.47, 4 + h * 0.5, w * 0.46 * k, h * 0.45 * k); c.stroke(); }
  });
  ctx.drawImage(pic, r.x - 4, r.y - 4, r.w + 8, r.h + 8);
}

/** The sign on the stump: how much is left, and after the work, that this is the remainder. */
function pileSign(ctx, s, g, P) {
  const { small } = g;
  const left = leftOf(s);
  const done = s.step === "done" || s.step === "ask";
  if (s.step === "guess" && s.mode !== "fix") return;
  const work = workOf(s);
  const unit = work === "boat" ? "bạn" : itemOf(s).unit;
  const text = done ? (left ? `Dư ${left} ${unit}` : work === "boat" ? "" : "Không dư") : work === "boat" ? (left ? `Trên bờ còn ${left} bạn` : "Trên bờ hết bạn") : `Còn ${left} ${unit}`;
  if (!text) return;
  const size = small ? 11.5 : 17;
  font(ctx, size, 800);
  const w = ctx.measureText(text).width + size * 1.6;
  const h = size * 1.55;
  const x = P.cx - w / 2;
  const y = P.rect.y + P.rect.h - h * (small ? 0.98 : 1.02);
  ctx.fillStyle = "rgba(40,20,5,.3)"; box(ctx, x, y + 2, w, h, h / 2); ctx.fill();
  ctx.fillStyle = done && left ? ROLE.r : done ? ROLE.q : "#5b3a20"; box(ctx, x, y, w, h, h / 2); ctx.fill();
  write(ctx, text, P.cx, y + h / 2 + 0.5, size, "#fff6dc", { weight: 800 });
  if (done && left && work !== "boat") { // a dashed ring round what is left over
    const a = P.slot(0); const b = P.slot(Math.min(left, 10) - 1); const low = P.slot(left - 1);
    const m = a.c * 0.62;
    ctx.save(); ctx.setLineDash([small ? 5 : 9, small ? 4 : 7]); ctx.lineDashOffset = -s._t * 14; ctx.strokeStyle = ROLE.r; ctx.lineWidth = small ? 2 : 3.4;
    box(ctx, a.x - m, a.y - m, b.x - a.x + 2 * m, low.y - a.y + 2 * m, m); ctx.stroke(); ctx.restore();
  }
}

function drawLeafPlate(ctx, x, y, w, h, hot) {
  const pic = sprite("leafplate", w, h, (c, W, H) => {
    c.translate(W / 2, H / 2);
    c.fillStyle = "rgba(20,40,10,.28)"; oval(c, 0, H * 0.08, W * 0.47, H * 0.41); c.fill();
    const q = c.createLinearGradient(0, -H / 2, 0, H / 2); q.addColorStop(0, "#8fcf5d"); q.addColorStop(1, "#3f9247");
    c.fillStyle = q; c.beginPath(); c.moveTo(-W * 0.49, H * 0.02); c.bezierCurveTo(-W * 0.36, -H * 0.56, W * 0.3, -H * 0.56, W * 0.49, -H * 0.06); c.bezierCurveTo(W * 0.32, H * 0.52, -W * 0.34, H * 0.52, -W * 0.49, H * 0.02); c.fill();
    c.strokeStyle = "#2d6f35"; c.lineWidth = Math.max(1.2, H * 0.03); c.stroke();
    c.strokeStyle = "rgba(230,255,200,.5)"; c.lineWidth = Math.max(1, H * 0.022); c.beginPath(); c.moveTo(-W * 0.46, H * 0.02); c.quadraticCurveTo(0, -H * 0.05, W * 0.45, -H * 0.05);
    for (let i = -3; i <= 3; i++) for (const k of [-1, 1]) { c.moveTo(i * W * 0.11, -H * 0.02); c.lineTo(i * W * 0.11 + W * 0.07, k * H * 0.3 - H * 0.02); } c.stroke();
  });
  ctx.save(); if (hot) { ctx.shadowColor = "#fff3a0"; ctx.shadowBlur = 18; } ctx.drawImage(pic, x - w / 2, y - h / 2, w, h); ctx.restore();
}

/** A wooden tray with one hole for each thing; a full one gets a ribbon. */
function drawBox(ctx, b, d, { full = false, hot = false, small = false, bow = true } = {}) {
  const pic = sprite(`box${d}`, b.w + 6, b.h + 10, c => {
    c.translate(3, 2);
    c.fillStyle = "rgba(40,20,5,.3)"; box(c, 1, 6, b.w, b.h, b.c * 0.24); c.fill();
    c.fillStyle = "#94602f"; box(c, 0, 3.5, b.w, b.h, b.c * 0.24); c.fill();
    const q = c.createLinearGradient(0, 0, 0, b.h); q.addColorStop(0, "#f0cd90"); q.addColorStop(1, "#d8a963");
    c.fillStyle = q; box(c, 0, 0, b.w, b.h, b.c * 0.24); c.fill(); c.strokeStyle = "#8a5727"; c.lineWidth = Math.max(1, b.c * 0.045); c.stroke();
    for (let j = 0; j < d; j++) { const o = b.hole(j); const x = b.w / 2 + o.x; const y = b.h / 2 + o.y; blob(c, x, y, b.c * 0.43, b.c * 0.43, "#a9743c"); blob(c, x, y + b.c * 0.05, b.c * 0.38, b.c * 0.37, "#7f4f25"); }
  });
  ctx.save(); if (hot) { ctx.shadowColor = "#fff3a0"; ctx.shadowBlur = 20; } ctx.drawImage(pic, b.x - 3, b.y - 2, b.w + 6, b.h + 10); ctx.restore();
  if (!full || !bow) return;
  return () => { // drawn over the things
    const r = small ? 3.6 : Math.max(5, b.c * 0.17);
    ctx.strokeStyle = "#d23b3b"; ctx.lineWidth = r * 0.9; box(ctx, b.x + 1, b.y + 1, b.w - 2, b.h - 2, b.c * 0.24); ctx.stroke();
    const x = b.cx; const y = b.y + 1;
    ctx.fillStyle = "#d23b3b"; for (const k of [-1, 1]) { ctx.beginPath(); ctx.moveTo(x, y); ctx.quadraticCurveTo(x + k * r * 1.6, y - r * 2.6, x + k * r * 3, y - r * 0.8); ctx.quadraticCurveTo(x + k * r * 2, y + r * 1.2, x, y); ctx.fill(); }
    blob(ctx, x, y, r * 0.75, r * 0.75, "#ffd45c");
  };
}

function drawBoat(ctx, b, t, small) {
  const { cx, cy, bw, bh, c } = b;
  ctx.strokeStyle = "rgba(255,255,255,.65)"; ctx.lineWidth = small ? 1.2 : 2.2;
  oval(ctx, cx, cy + bh * 0.5 + c * 0.1, bw * 0.53 + Math.sin(t * 2) * 2, c * 0.22); ctx.stroke();
  const hull = k => {
    const w = (bw / 2) * k; const h = bh * 0.5 * k;
    ctx.beginPath(); ctx.moveTo(cx - w * 1.1, cy - h * 1.12);
    ctx.quadraticCurveTo(cx - w * 0.9, cy - h * 0.86, cx - w * 0.6, cy - h * 0.92); ctx.lineTo(cx + w * 0.6, cy - h * 0.92); ctx.quadraticCurveTo(cx + w * 0.9, cy - h * 0.86, cx + w * 1.1, cy - h * 1.12);
    ctx.bezierCurveTo(cx + w * 1.12, cy + h * 0.2, cx + w * 0.92, cy + h * 1.12, cx + w * 0.52, cy + h * 1.12); ctx.lineTo(cx - w * 0.52, cy + h * 1.12);
    ctx.bezierCurveTo(cx - w * 0.92, cy + h * 1.12, cx - w * 1.12, cy + h * 0.2, cx - w * 1.1, cy - h * 1.12); ctx.closePath();
  };
  ctx.fillStyle = "rgba(10,60,70,.3)"; ctx.save(); ctx.translate(0, c * 0.14); hull(1.02); ctx.fill(); ctx.restore();
  ctx.fillStyle = "#7a431c"; hull(1); ctx.fill(); ctx.fillStyle = "#c98644"; hull(0.93); ctx.fill(); ctx.fillStyle = "#a86a33"; hull(0.85); ctx.fill();
  ctx.strokeStyle = "rgba(110,60,20,.4)"; ctx.lineWidth = small ? 1 : 1.8; ctx.beginPath(); for (const k of [-0.18, 0.42]) { ctx.moveTo(cx - bw * 0.42, cy + bh * k); ctx.lineTo(cx + bw * 0.42, cy + bh * k); } ctx.stroke();
}

function drawWater(ctx, s, g, L) {
  const { water: r } = L;
  const { small } = g;
  const pic = sprite(`stream-${s.season}`, r.w, r.h + 16, (c, w, h) => {
    const edge = (y, k) => { for (let i = 0; i <= 14; i++) c.lineTo(k > 0 ? (i / 14) * w : w - (i / 14) * w, y + Math.sin(i * 1.7 + y) * (small ? 1.5 : 4)); };
    c.fillStyle = s.season === "winter" ? "#d7e4ee" : "#d8bd83"; c.beginPath(); edge(2, 1); edge(h - 2, -1); c.closePath(); c.fill();
    const q = c.createLinearGradient(0, 0, 0, h); q.addColorStop(0, "#6cc6c8"); q.addColorStop(0.5, "#3ba3b4"); q.addColorStop(1, "#2a8499");
    c.fillStyle = q; c.beginPath(); edge(8, 1); edge(h - 9, -1); c.closePath(); c.fill();
    for (let i = 0; i < 18; i++) { const x = rnd(i, 61) * w; const y = i % 2 ? 6 : h - 7; const z = (small ? 4 : 9) * (0.7 + rnd(i, 62)); blob(c, x, y, z, z * 0.6, ["#a9a396", "#8f897d", "#c0b9aa"][i % 3]); blob(c, x - z * 0.2, y - z * 0.2, z * 0.5, z * 0.22, "rgba(255,255,255,.35)"); }
  });
  ctx.drawImage(pic, r.x, r.y - 8, r.w, r.h + 16);
  ctx.strokeStyle = "rgba(255,255,255,.4)"; ctx.lineWidth = small ? 1.2 : 2.4; ctx.beginPath();
  for (let i = 0; i < 16; i++) { const y = r.y + 10 + rnd(i, 71) * (r.h - 20); const x = ((rnd(i, 72) + s._t * 0.018) % 1.1) * r.w - 20; const l = (small ? 9 : 22) * (0.6 + rnd(i, 73)); ctx.moveTo(x, y); ctx.quadraticCurveTo(x + l / 2, y - 3, x + l, y); }
  ctx.stroke();
}

/** A small sign: text on a rounded plate. */
function pill(ctx, text, x, y, size, back, ink = "#fff6dc", max = 0) {
  font(ctx, size, 800);
  let w = ctx.measureText(text).width + size * 1.3;
  if (max && w > max) { size *= max / w; w = max; }
  const h = size * 1.5;
  ctx.fillStyle = back; box(ctx, x - w / 2, y - h / 2, w, h, h / 2); ctx.fill();
  write(ctx, text, x, y + 0.5, size, ink, { weight: 800 });
}

function drawThings(ctx, s, g) {
  const heads = workOf(s) === "boat";
  const mood = s.step === "done" ? "happy" : "calm";
  const one = (o, k = 1) => {
    const pop = clamp((s._t - o.land) / 0.28, 0, 1);
    const wob = pop < 1 ? 1 + 0.16 * Math.sin(pop * Math.PI) : 1;
    if (heads) drawHead(ctx, o.coat, o.x, o.y, o.c * k * wob, mood); else drawThing(ctx, s, o.x, o.y, o.c, k * wob);
  };
  const list = s._things.map((o, i) => [o, i]);
  for (const [o, i] of list) if (!o.fly && !o.held) one(o, i === s._hot && s.step === "act" ? 1.1 : 1);
  for (const [o] of list) if (o.fly && !o.held) one(o);
  for (const [o] of list) if (o.held) { ctx.save(); ctx.shadowColor = "rgba(30,15,0,.45)"; ctx.shadowBlur = 14; ctx.shadowOffsetY = g.small ? 7 : 12; one(o, 1.06); ctx.restore(); }
}

/** Which container would take what the learner is holding. */
const dropCell = (s, L) => (s._drag?.moved && s._drag.kind === "thing" ? cellUnder(L, s._drag, 4) : -1);

function drawShare(ctx, s, g, L) {
  const { small } = g;
  const most = Math.max(0, ...s.got);
  const shake = s._t - s._shakeT < 1.3;
  const over = dropCell(s, L);
  L.cells.forEach((b, i) => {
    const k = s.got[i];
    const mood = s.step === "done" ? "happy" : s.step !== "act" ? "calm" : (s.told === "uneven" && k < most) || most - k >= 2 ? "sad" : ["short", "more"].includes(s.told) && leftOf(s) ? "ask" : "calm";
    const dx = shake && mood !== "calm" ? Math.sin(s._t * 26 + i) * (small ? 1.2 : 2.5) : 0;
    drawSquirrel(ctx, b.cx + dx, b.feet, b.tall, i, mood, s._t);
    drawLeafPlate(ctx, b.cx, b.py, b.pw, b.ph, over === i);
  });
  drawStump(ctx, s, g, L.pile);
  drawThings(ctx, s, g);
  if (s.step !== "guess" || s.mode === "fix") L.cells.forEach((b, i) => pill(ctx, `${s.got[i]} ${itemOf(s).unit}`, b.cx, b.tag, small ? 10.5 : 15, s.told === "uneven" && s.got[i] < most ? ROLE.r : "rgba(59,36,21,.82)", "#fff6dc", b.w - 4));
  pileSign(ctx, s, g, L.pile);
  if (!s.d) { write(ctx, "0 bạn", g.w / 2, g.S.y + g.S.h * 0.3, small ? 24 : 46, "rgba(59,36,21,.75)", { weight: 800 }); }
}

function drawPack(ctx, s, g, L) {
  const { small } = g;
  drawStump(ctx, s, g, L.pile);
  const front = [];
  s._bpos ??= [];
  const held = s._drag?.kind === "scoop";
  const boxes = L.cells.map((b, i) => {
    const o = (s._bpos[i] ??= { x: b.cx, y: b.cy });
    const near1 = held && i === L.open ? 1 : 0.2;
    o.x += (b.cx - o.x) * near1; o.y += (b.cy - o.y) * near1;
    return { ...b, cx: o.x, cy: o.y, x: o.x - b.w / 2, y: o.y - b.h / 2 };
  });
  s._bpos.length = L.cells.length;
  const over = dropCell(s, L);
  boxes.forEach((b, i) => { const r = drawBox(ctx, b, s.d, { full: s.got[i] === s.d, small, hot: (i === L.open && (held || over === i)) }); if (r) front.push(r); });
  drawThings(ctx, s, g);
  front.forEach(f => f());
  if (!s.d) return;
  boxes.forEach((b, i) => { if (b.c > (small ? 12 : 20)) { const k = s.got[i] ?? 0; if (k < s.d && s.step !== "guess" && !(held && i === L.open)) pill(ctx, `${k}/${s.d}`, b.cx, b.y + b.h + (small ? 5 : 11), small ? 10 : 15, "rgba(59,36,21,.8)"); } });
  if (s.step === "guess") pill(ctx, `1 hộp ${s.d} ${itemOf(s).unit}`, boxes[0].cx, boxes[0].y + boxes[0].h + (small ? 9 : 22), small ? 11.5 : 17, "rgba(59,36,21,.85)");
  pileSign(ctx, s, g, L.pile);
}

function drawBoats(ctx, s, g, L) {
  const { small } = g;
  drawWater(ctx, s, g, L);
  if (!s.got.length) { // before the guess: one empty boat shows how many it carries
    const fake = boatLay({ ...s, got: [0], _t: s._t }, g).cells[0];
    drawBoat(ctx, fake, s._t, small);
    for (let j = 0; j < s.d; j++) { const o = fake.slot(j); ctx.fillStyle = "rgba(60,30,10,.4)"; oval(ctx, o.x, o.y + o.c * 0.1, o.c * 0.34, o.c * 0.3); ctx.fill(); }
    pill(ctx, `1 thuyền nhiều nhất ${s.d} bạn`, fake.cx, L.water.y + (small ? 13 : 30), small ? 11.5 : 17, "rgba(8,60,72,.85)");
  }
  const over = dropCell(s, L);
  L.cells.forEach((b, i) => {
    ctx.save(); if (over === i && s.got[i] < s.d) { ctx.shadowColor = "#fff3a0"; ctx.shadowBlur = 20; }
    drawBoat(ctx, b, s._t, small); ctx.restore();
    for (let j = s.got[i]; j < s.d; j++) { const o = b.slot(j); ctx.fillStyle = "rgba(60,30,10,.4)"; oval(ctx, o.x, o.y + o.c * 0.1, o.c * 0.34, o.c * 0.3); ctx.fill(); }
  });
  drawThings(ctx, s, g);
  L.cells.forEach((b, i) => pill(ctx, s.step === "done" ? `Thuyền ${i + 1}` : `${s.got[i]}/${s.d}`, b.cx, b.cy + b.bh * 0.62 + (small ? 5 : 12), small ? 10 : 15, !s.got[i] && s.told === "empty" ? ROLE.r : "rgba(8,60,72,.85)", "#fff6dc", b.w - 4));
  pileSign(ctx, s, g, L.pile);
}

function drawRing(ctx, s, g, L) {
  const { small } = g;
  const { unit } = itemOf(s);
  const r = roundOf(s);
  const rest = s.n % s.d;
  const pond = sprite(`pond-${s.season}`, L.rx * 2.75, L.ry * 3.05, (c, w, h) => {
    blob(c, w / 2, h / 2, w * 0.5, h * 0.5, s.season === "winter" ? "#d5e3ee" : "#d9c188");
    const q = c.createRadialGradient(w / 2, h / 2, 5, w / 2, h / 2, w * 0.5); q.addColorStop(0, "#8ad6d2"); q.addColorStop(1, "#2f8ea3");
    blob(c, w / 2, h / 2, w * 0.475, h * 0.465, q);
    c.strokeStyle = "rgba(255,255,255,.4)"; c.lineWidth = small ? 1 : 2; for (let i = 0; i < 9; i++) { const a = rnd(i, 81) * TAU; const x = w / 2 + Math.cos(a) * w * 0.42 * rnd(i, 82); const y = h / 2 + Math.sin(a) * h * 0.42 * rnd(i, 83); c.beginPath(); c.moveTo(x - 10, y); c.quadraticCurveTo(x, y - 3, x + 10, y); c.stroke(); }
    for (const [x, y, z] of [[0.1, 0.72, 0.055], [0.9, 0.3, 0.05]]) { c.fillStyle = "#4fa257"; c.beginPath(); c.moveTo(w * x, h * y); c.ellipse(w * x, h * y, w * z, w * z * 0.6, 0, 0.3, TAU - 0.2); c.fill(); }
  });
  ctx.drawImage(pond, L.cx - L.rx * 1.375, L.cy - L.ry * 1.525, L.rx * 2.75, L.ry * 3.05);
  ctx.save(); ctx.setLineDash([3, small ? 5 : 9]); ctx.strokeStyle = "rgba(255,255,255,.75)"; ctx.lineWidth = small ? 1.5 : 3; oval(ctx, L.cx, L.cy, L.rx, L.ry); ctx.stroke(); ctx.restore();
  const seen = new Set(Array.from({ length: s.n - r.from + 1 }, (_, i) => (r.from + i) % s.d));
  const laid = s.stones || 1;
  for (let i = 0; i < laid; i++) {
    const p = L.stone(i);
    blob(ctx, p.x, p.y + p.r * 0.2, p.r * 1.12, p.r * 0.86, "rgba(10,60,70,.35)");
    blob(ctx, p.x, p.y + p.r * 0.1, p.r * 1.06, p.r * 0.8, "#8c8679"); blob(ctx, p.x, p.y - p.r * 0.04, p.r * 1.02, p.r * 0.74, "#d9d3c5");
    if (seen.has(i) && s.step !== "guess") { ctx.strokeStyle = "#e79a1f"; ctx.lineWidth = small ? 2 : 3.5; oval(ctx, p.x, p.y - p.r * 0.04, p.r * 0.92, p.r * 0.64); ctx.stroke(); }
    if (s.told === "idle" && i === s.stones - 1) { ctx.strokeStyle = ROLE.r; ctx.setLineDash([5, 4]); ctx.lineWidth = small ? 2 : 3.5; oval(ctx, p.x, p.y, p.r * 1.25, p.r * 0.98); ctx.stroke(); ctx.setLineDash([]); }
  }
  if (!s.stones) for (let i = 1; i < 6; i++) { const a = -Math.PI / 2 + (i * TAU) / 6; write(ctx, "?", L.cx + Math.cos(a) * L.rx, L.cy + Math.sin(a) * L.ry, small ? 18 : 34, "rgba(255,255,255,.9)", { weight: 800 }); }
  // the box in the middle, on a small float
  const m = L.middle;
  blob(ctx, m.cx, m.cy + m.h * 0.14, m.w * 0.68, m.h * 0.72, "rgba(10,60,70,.3)");
  const front = L.full.map(b => drawBox(ctx, b, s.d, { full: true, small })).filter(Boolean);
  drawBox(ctx, m, s.d, { small, hot: s._drag?.kind === "add" });
  // the numbers of the stones and Sóc on the stone of the remainder
  const u = clamp((s._t - s._hopT) / 0.55, 0, 1);
  const at = i => { if (i < laid) return L.stone(i); const a = -Math.PI / 2 + ((laid - 0.5) * TAU) / laid; return { x: L.cx + Math.cos(a) * L.rx, y: L.cy + Math.sin(a) * L.ry, r: L.stone(0).r }; };
  const to = at(rest);
  const from = u < 1 ? at((s.n - 1) % s.d) : to;
  const tall = small ? 36 : 74;
  const x = lerp(from.x, to.x, ease(u));
  const y = lerp(from.y, to.y, ease(u)) - Math.sin(Math.PI * u) * (small ? 22 : 52);
  const wet = s.told === "splash" && u >= 1;
  for (let i = 0; i < laid; i++) { const p = L.stone(i); const here = i === rest && u >= 1; write(ctx, String(i), here ? p.x + p.r * 0.62 : p.x, p.y, small ? 14 : 27, here ? ROLE.r : "#4a4438", { weight: 800 }); }
  ctx.save();
  if (wet) { ctx.beginPath(); ctx.rect(x - tall, y - tall * 2, tall * 2, tall * 2 - tall * 0.02); ctx.clip(); }
  drawSquirrel(ctx, x - (wet ? 0 : to.r * 0.28), y + (wet ? tall * 0.42 + Math.sin(s._t * 3) * 2 : to.r * 0.05), tall, 0, wet ? "ask" : s.step === "done" ? "happy" : "calm", s._t);
  ctx.restore();
  if (wet) { ctx.strokeStyle = "rgba(255,255,255,.85)"; ctx.lineWidth = 2; for (let i = 0; i < 2; i++) { const k = (s._t * 0.8 + i * 0.5) % 1; ctx.globalAlpha = 1 - k; oval(ctx, x, y, tall * (0.25 + 0.35 * k), tall * (0.09 + 0.12 * k)); ctx.stroke(); } ctx.globalAlpha = 1; }
  drawThings(ctx, s, g);
  front.forEach(f => f());
  // the stack of full boxes, the bag and the list of what has happened
  pill(ctx, `Hộp đầy: ${L.full.length}`, L.stack.x + L.stack.w / 2, L.stack.y - (small ? 7 : 14), small ? 11 : 17, "rgba(59,36,21,.85)");
  const b = L.bag;
  sack(ctx, b, small);
  for (let i = 0; i < 3; i++) drawThing(ctx, s, b.x + b.w * (0.32 + i * 0.18), b.y + b.h * (0.2 - (i % 2) * 0.08), small ? 17 : 34);
  pill(ctx, `Thêm ${unit}`, b.x + b.w / 2, b.y + b.h + (small ? 6 : 12), small ? 10 : 15, "rgba(59,36,21,.85)");
  if (s._drag?.kind === "add" && s._drag.moved && s._drag.home) drawThing(ctx, s, s._drag.x, s._drag.y - (small ? 12 : 6), m.c * 1.25);
  const q = L.table;
  const cols = r.to - r.from + 1;
  const first = small ? 62 : 128;
  const cw = (q.w - first) / cols;
  ctx.fillStyle = "rgba(255,248,230,.94)"; box(ctx, q.x, q.y, q.w, q.h, small ? 7 : 12); ctx.fill();
  ctx.fillStyle = "rgba(138,61,12,.1)"; ctx.fillRect(q.x + 2, q.y + q.h / 2, q.w - 4, q.h / 2 - 2);
  const row = [q.y + q.h * 0.27, q.y + q.h * 0.75];
  const size = small ? 12.5 : 21;
  write(ctx, `Số ${unit}`, q.x + (small ? 6 : 14), row[0], small ? 11 : 17, ROLE.n, { align: "left", weight: 800 });
  write(ctx, "Số dư", q.x + (small ? 6 : 14), row[1], small ? 11 : 17, ROLE.r, { align: "left", weight: 800 });
  for (let i = 0; i < cols; i++) {
    const v = r.from + i;
    const cx = q.x + first + (i + 0.5) * cw;
    const known = v <= s.n;
    if (!known && !(v === s.n + 1)) continue;
    write(ctx, String(v), cx, row[0], size, known ? ROLE.n : "rgba(138,61,12,.45)", { weight: 800 });
    if (known && v % s.d === 0) { ctx.strokeStyle = ROLE.r; ctx.lineWidth = small ? 1.5 : 2.5; ctx.beginPath(); ctx.arc(cx, row[1], size * 0.62, 0, TAU); ctx.stroke(); }
    write(ctx, known ? String(v % s.d) : "?", cx, row[1], size, known ? ROLE.r : "rgba(192,47,29,.45)", { weight: 800 });
  }
}

function sack(ctx, b, small, text = "") {
  const pic = sprite(`sack${text}`, b.w, b.h, (c, w, h) => {
    blob(c, w / 2, h * 0.94, w * 0.42, h * 0.07, "rgba(30,20,5,.28)");
    const q = c.createLinearGradient(0, 0, w, 0); q.addColorStop(0, "#cda468"); q.addColorStop(0.45, "#ecd09b"); q.addColorStop(1, "#b58a4e");
    c.fillStyle = q; c.beginPath(); c.moveTo(w * 0.2, h * 0.24); c.bezierCurveTo(-w * 0.04, h * 0.5, w * 0.02, h * 0.97, w * 0.24, h * 0.96); c.lineTo(w * 0.76, h * 0.96); c.bezierCurveTo(w * 0.98, h * 0.97, w * 1.04, h * 0.5, w * 0.8, h * 0.24); c.closePath(); c.fill();
    c.strokeStyle = "#8d6430"; c.lineWidth = small ? 1.3 : 2; c.stroke();
    blob(c, w / 2, h * 0.24, w * 0.31, h * 0.075, "#7b5227");
    if (text) write(c, text, w / 2, h * 0.63, Math.min(w * 0.44, h * 0.5), "#5a3511", { weight: 800, max: w * 0.7 });
    else { c.strokeStyle = "rgba(120,80,35,.4)"; c.lineWidth = 1.2; for (let i = 0; i < 4; i++) { c.beginPath(); c.moveTo(w * 0.14, h * (0.48 + i * 0.12)); c.quadraticCurveTo(w * 0.5, h * (0.53 + i * 0.12), w * 0.86, h * (0.48 + i * 0.12)); c.stroke(); } }
  });
  ctx.drawImage(pic, b.x, b.y, b.w, b.h);
}

function drawLost(ctx, s, g, L) {
  const { small } = g;
  const { unit } = itemOf(s);
  const r = L.cloth;
  const cloth = sprite("cloth", r.w, r.h + 6, (c, w, h) => {
    c.fillStyle = "rgba(30,30,10,.25)"; box(c, 3, 6, w - 6, h - 7, 16); c.fill();
    c.fillStyle = "#f7ead0"; box(c, 0, 0, w, h - 7, 16); c.fill(); c.clip();
    c.strokeStyle = "#2f8a86"; c.lineWidth = small ? 3 : 7; box(c, small ? 5 : 11, small ? 5 : 11, w - (small ? 10 : 22), h - 7 - (small ? 10 : 22), 10); c.stroke();
    c.fillStyle = "#d9742f"; const k = small ? 13 : 26; for (let x = k; x < w; x += k) for (const y of [small ? 5 : 11, h - 7 - (small ? 5 : 11)]) { c.beginPath(); c.moveTo(x, y - k * 0.18); c.lineTo(x + k * 0.18, y); c.lineTo(x, y + k * 0.18); c.lineTo(x - k * 0.18, y); c.fill(); }
  });
  ctx.drawImage(cloth, r.x, r.y, r.w, r.h + 6);
  const { quotient: q, remainder: rest } = divide(s.n, s.d);
  ctx.save(); ctx.setLineDash([5, 5]); ctx.strokeStyle = "rgba(59,36,21,.35)"; ctx.lineWidth = 1.5; box(ctx, L.loose.x, L.loose.y, L.loose.w, L.loose.h, 10); ctx.stroke(); ctx.restore();
  const front = L.cells.map(b => drawBox(ctx, b, s.d, { full: true, small })).filter(Boolean);
  if (s.step === "act" || s.step === "guess") {
    const plus = (x, y) => { const z = small ? 7 : 13; blob(ctx, x, y, z, z, "#2f7d43"); ctx.strokeStyle = "#fff"; ctx.lineWidth = small ? 2 : 3.5; ctx.beginPath(); ctx.moveTo(x - z * 0.5, y); ctx.lineTo(x + z * 0.5, y); ctx.moveTo(x, y - z * 0.5); ctx.lineTo(x, y + z * 0.5); ctx.stroke(); };
    const b = L.srcBox;
    const full = (dx, dy) => { const c = { ...b, x: b.x + dx, y: b.y + dy, cx: b.cx + dx, cy: b.cy + dy }; const f = drawBox(ctx, c, s.d, { full: true, small }); for (let j = 0; j < s.d; j++) { const o = b.hole(j); drawThing(ctx, s, c.cx + o.x, c.cy + o.y, b.c); } f?.(); };
    if (small) full(0, 0); else { full(-10, -8); full(0, 0); }
    plus(b.x + b.w, b.y);
    pill(ctx, `Hộp ${s.d} ${unit}`, b.cx, g.S.y + g.S.h - (small ? 8 : 13), small ? 11 : 16, "rgba(59,36,21,.85)");
    const n = L.srcNut;
    const bk = { x: n.x - n.r, y: n.y - n.r * 0.95, w: n.r * 2, h: n.r * 1.9 };
    sack(ctx, bk, small);
    for (let i = 0; i < 3; i++) drawThing(ctx, s, bk.x + bk.w * (0.32 + i * 0.18), bk.y + bk.h * (0.2 - (i % 2) * 0.08), n.c * 0.8);
    plus(bk.x + bk.w * 0.98, bk.y + bk.h * 0.16);
    pill(ctx, `1 ${unit} lẻ`, n.x, g.S.y + g.S.h - (small ? 8 : 13), small ? 11 : 16, "rgba(59,36,21,.85)");
  } else { // the friends come to look
    const tall = g.S.h * 0.27;
    for (let i = 0; i < 4; i++) drawSquirrel(ctx, g.S.x + g.S.w * (0.2 + i * 0.2), g.S.y + g.S.h * 0.965, tall, i, s.step === "done" ? "happy" : "calm", s._t);
  }
  drawThings(ctx, s, g);
  front.forEach(f => f());
  const y = r.y + r.h - (small ? 8 : 18);
  if (s.step !== "guess") {
    pill(ctx, `${q} hộp`, L.boxes.x + L.boxes.w / 2, y, small ? 11.5 : 18, ROLE.q);
    pill(ctx, `${rest} ${unit} lẻ`, L.loose.x + L.loose.w / 2, y, small ? 11.5 : 18, ROLE.r);
  } else write(ctx, "?", r.x + r.w * 0.36, r.y + r.h * 0.46, small ? 52 : 110, "rgba(59,36,21,.28)", { weight: 800 });
  const d = s._drag;
  if (d?.moved && d.kind === "box+") { const b = L.srcBox; const c = { ...b, x: d.x - b.w / 2, y: d.y - b.h / 2, cx: d.x, cy: d.y }; const f = drawBox(ctx, c, s.d, { full: true, small }); for (let j = 0; j < s.d; j++) { const o = b.hole(j); drawThing(ctx, s, d.x + o.x, d.y + o.y, b.c); } f?.(); }
  if (d?.moved && (d.kind === "nut+" || d.kind === "nut-")) drawThing(ctx, s, d.x, d.y - (small ? 12 : 6), L.srcNut.c * 1.1);
}

// ---------- drawing: the column division ----------

const PLACE = { 100: "trăm", 10: "chục", 1: "đơn vị" };

function bundleIcon(ctx, s, size, x, y, c) {
  if (size === 1) return drawThing(ctx, s, x, y, c);
  if (size === 10) return sack(ctx, { x: x - c * 0.45, y: y - c * 0.5, w: c * 0.9, h: c }, c < 26, "10");
  const pic = sprite("crate", c, c, (q, w) => { q.fillStyle = "#8d5a2b"; box(q, w * 0.04, w * 0.1, w * 0.92, w * 0.84, w * 0.08); q.fill(); q.fillStyle = "#d9a55e"; for (let i = 0; i < 3; i++) { box(q, w * 0.08, w * (0.14 + i * 0.265), w * 0.84, w * 0.225, w * 0.04); q.fill(); } q.fillStyle = "#fff3d8"; box(q, w * 0.14, w * 0.32, w * 0.72, w * 0.38, w * 0.06); q.fill(); write(q, "100", w / 2, w * 0.52, w * 0.32, "#5a3511", { weight: 800, max: w * 0.66 }); });
  ctx.drawImage(pic, x - c / 2, y - c / 2, c, c);
}

function drawColumn(ctx, s, g) {
  const { S, small } = g;
  const picture = s.mode === "column";
  const { steps } = longDivision(s.n, s.d);
  const k = s.digits.length;
  const sheet = picture ? { x: S.x + S.w * (small ? 0.53 : 0.51), y: S.y + 3, w: S.w * (small ? 0.455 : 0.47), h: S.h - 6 } : { x: S.x + S.w * (small ? 0.12 : 0.2), y: S.y + 3, w: S.w * (small ? 0.76 : 0.6), h: S.h - 6 };
  bark(ctx, sheet, "sheet");
  // the sum as on paper
  const A = String(s.n);
  const right = Math.max(String(s.d).length, steps.length) + 0.8;
  const rows = 1 + 2 * steps.length;
  const rowH = Math.min(small ? 27 : 52, (sheet.h - (small ? 10 : 40)) / rows);
  const cw = Math.min(rowH * 0.78, (sheet.w - (small ? 16 : 60)) / (A.length + right + 0.6));
  const size = Math.min(rowH * 0.84, cw * 1.36);
  const left = sheet.x + (sheet.w - cw * (A.length + right + 0.5)) / 2;
  const top = sheet.y + (sheet.h - rows * rowH) / 2;
  const cx = col => left + (col + 0.5) * cw;
  const ry = row => top + (row + 0.5) * rowH;
  const put = (text, col, row, color, z = size) => [...text].forEach((ch, j) => write(ctx, ch, cx(col - (text.length - 1 - j)), ry(row), z, color, { weight: 800 }));
  if (k < steps.length) { // the number being divided now
    const now = steps[k];
    const len = k ? String(steps[k - 1].remainder).length + 1 : now.col + 1;
    const row = k ? 2 * k : 0;
    ctx.fillStyle = "rgba(255,205,70,.6)"; box(ctx, cx(now.col - len + 1) - cw * 0.55, ry(row) - rowH * 0.46, cw * (len + 0.1), rowH * 0.92, 7); ctx.fill();
  }
  put(A, A.length - 1, 0, ROLE.n);
  const bar = left + (A.length + 0.35) * cw;
  ctx.strokeStyle = INK; ctx.lineWidth = small ? 2 : 3; ctx.lineCap = "round"; ctx.beginPath(); ctx.moveTo(bar, top + 2); ctx.lineTo(bar, top + 2 * rowH - 2); ctx.moveTo(bar, top + rowH); ctx.lineTo(bar + (right + 0.05) * cw, top + rowH); ctx.stroke();
  [...String(s.d)].forEach((ch, j) => write(ctx, ch, bar + (j + 0.75) * cw, ry(0), size, ROLE.d, { weight: 800 }));
  s.digits.forEach((v, j) => { const pop = backOut(clamp((s._t - (s._digitT[j] ?? -9)) / 0.35, 0, 1)); write(ctx, String(v), bar + (j + 0.75) * cw, ry(1), Math.max(1, size * pop), ROLE.q, { weight: 800 }); });
  if (k < steps.length) write(ctx, "?", bar + (k + 0.75) * cw, ry(1), size * (1 + 0.08 * Math.sin(s._t * 4)), "rgba(42,107,44,.55)", { weight: 800 });
  steps.slice(0, k).forEach((q, i) => {
    const age = clamp((s._t - (s._digitT[i] ?? -9)) / 0.9, 0, 1);
    const len = Math.max(String(q.partial).length, String(q.product).length);
    ctx.save();
    ctx.globalAlpha = clamp(age * 3, 0, 1); put(String(q.product), q.col, 1 + 2 * i, "#6a5442");
    ctx.globalAlpha = clamp(age * 3 - 0.8, 0, 1); ctx.strokeStyle = INK; ctx.lineWidth = small ? 1.4 : 2.2; ctx.beginPath(); ctx.moveTo(cx(q.col - len + 1) - cw / 2, top + (2 + 2 * i) * rowH); ctx.lineTo(cx(q.col) + cw / 2, top + (2 + 2 * i) * rowH); ctx.stroke();
    ctx.globalAlpha = clamp(age * 3 - 1.4, 0, 1); put(String(q.remainder), q.col, 2 + 2 * i, i === steps.length - 1 ? ROLE.r : INK);
    if (i + 1 < steps.length) put(String(steps[i + 1].digit), q.col + 1, 2 + 2 * i, ROLE.n);
    ctx.restore();
  });
  if (!picture) return;
  // the same division with sacks of ten and crates of a hundred
  const R = { x: S.x + S.w * 0.01, y: S.y + 2, w: S.w * 0.5, h: S.h - 4 };
  const { each, pile } = bundles(s);
  const cols = s.d <= 4 ? 2 : 3;
  const lines = Math.ceil(s.d / cols);
  const zone = R.h * 0.6;
  const w = R.w / cols;
  const h = zone / lines;
  const icons = each.flatMap(e => Array(e.count).fill(e.size));
  const { steps: all } = longDivision(s.n, s.d);
  const cap = grid(Math.max(3, all.reduce((x, q) => x + q.q, 0)), w * 0.82, h * 0.4, small ? 20 : 38);
  for (let i = 0; i < s.d; i++) {
    const x = R.x + ((i % cols) + 0.5) * w;
    const y = R.y + Math.floor(i / cols) * h;
    drawSquirrel(ctx, x, y + h * 0.6, h * 0.58, i, s.step === "done" ? "happy" : "calm", s._t);
    drawLeafPlate(ctx, x, y + h * 0.76, w * 0.92, h * 0.44, false);
    icons.forEach((z, j) => { const at = cellAt(j, icons.length, cap, x, y + h * 0.74); bundleIcon(ctx, s, z, at.x, at.y, at.c * 0.95); });
  }
  const P = pileLay(1, { ...g, S: { ...R } }, R.y + zone + 2, 0.98);
  drawStump(ctx, s, g, P);
  const things = pile.flatMap((e, i) => Array(e.count).fill([e.size, i === 0]));
  const room = grid(Math.max(8, things.length), P.rect.w * 0.86, P.rect.h * (small ? 0.62 : 0.66), small ? 24 : 42);
  things.forEach(([z, now], j) => { const at = cellAt(j, things.length, room, P.cx, P.rect.y + P.rect.h * 0.42); ctx.save(); if (!now) ctx.globalAlpha = 0.45; bundleIcon(ctx, s, z, at.x, at.y, at.c * 0.95); ctx.restore(); });
  const first = pile[0];
  pill(ctx, k < steps.length ? `Đang chia ${first.count} ${PLACE[first.size]}` : first.count ? `Dư ${first.count} ${itemOf(s).unit}` : "Không dư", P.cx, P.rect.y + P.rect.h - (small ? 8 : 14), small ? 11 : 17, k < steps.length ? "#5b3a20" : first.count ? ROLE.r : ROLE.q);
}

// ---------- drawing: owl, bubble, bark sign, tabs, buttons ----------

/** A sheet of birch bark. */
function bark(ctx, r, key) {
  const pic = sprite(`bark-${key}`, r.w + 8, r.h + 10, (c, W, H) => {
    const w = W - 8; const h = H - 10; const round = Math.min(12, h * 0.25);
    c.translate(4, 2);
    c.fillStyle = "rgba(40,25,10,.3)"; box(c, 1, 5, w, h, round); c.fill();
    const q = c.createLinearGradient(0, 0, w, h); q.addColorStop(0, "#fffdf6"); q.addColorStop(1, "#efe6d4");
    c.fillStyle = q; box(c, 0, 0, w, h, round); c.fill(); c.strokeStyle = "#b59a78"; c.lineWidth = 1.6; c.stroke();
    c.clip(); c.fillStyle = "rgba(90,70,55,.4)";
    for (let i = 0; i < 12; i++) { const y = rnd(i, 91) * h; const l = Math.min(w * 0.12, key === "sign" ? 9 : 34) * (0.4 + rnd(i, 92)); box(c, i % 2 ? w - l * 0.8 : -l * 0.2, y, l, 2.4, 1.2); c.fill(); }
  });
  ctx.drawImage(pic, r.x - 4, r.y - 2, r.w + 8, r.h + 10);
}

function drawTalk(ctx, s, g) {
  const { small, bubble: b, bark: r } = g;
  const t = talk(s);
  // the owl on her branch
  ctx.save();
  const y = small ? b.y + b.h - 2 : g.head.y + g.head.h - 12;
  ctx.strokeStyle = "#6e5138"; ctx.lineCap = "round"; ctx.lineWidth = small ? 5 : 10; ctx.beginPath(); ctx.moveTo(-5, y + 3); ctx.quadraticCurveTo(small ? 20 : 50, y - 1, small ? 42 : 104, y + 3); ctx.stroke();
  ctx.translate(small ? 23 : 56, y); const k = small ? Math.min(0.5, (b.h + 2) / 104) : 0.98; ctx.scale(k, k); owl(ctx, s._t, t.mood === "tell" ? "calm" : t.mood);
  ctx.restore();
  ctx.save(); ctx.shadowColor = "rgba(50,30,10,.28)"; ctx.shadowBlur = small ? 5 : 12; ctx.shadowOffsetY = small ? 2 : 4;
  ctx.fillStyle = "#fffaf0"; box(ctx, b.x, b.y, b.w, b.h, small ? 11 : 18); ctx.fill(); ctx.restore();
  ctx.fillStyle = "#fffaf0"; ctx.beginPath(); ctx.moveTo(b.x + 3, b.y + b.h * 0.4); ctx.lineTo(b.x - (small ? 7 : 14), b.y + b.h * 0.56); ctx.lineTo(b.x + 3, b.y + b.h * 0.7); ctx.fill();
  const color = t.mood === "no" ? "#a8330d" : t.mood === "ok" ? "#24642c" : INK;
  const rounds = ROUNDS[s.mode];
  const note = rounds > 1 ? (small ? 0 : 58) : 0;
  speech(ctx, t.say, s._hint ? s._hint.text : t.sub, { x: b.x + (small ? 9 : 20), y: b.y + 3, w: b.w - (small ? 16 : 38) - note, h: b.h - 6 }, small ? 15 : 24, small ? 11.5 : 15, color);
  if (note) { write(ctx, `Câu ${s.round}/${rounds}`, b.x + b.w - 34, b.y + 20, 14, SOFT, { weight: 700 }); for (let i = 0; i < rounds; i++) blob(ctx, b.x + b.w - 34 + (i - (rounds - 1) / 2) * 14, b.y + 38, 4.5, 4.5, i < s.round - 1 || s.step === "done" && i === s.round - 1 ? "#2f7d43" : i === s.round - 1 ? "#e08a24" : "#dccdb4"); }

  // the written division
  bark(ctx, r, "sign");
  const e = board(s);
  const done = s.step === "done";
  const guess = guessText(s);
  const right = done ? guessRight(s) : null;
  const chip = small && e.by && !done ? e.by : guess ? `Em đoán: ${guess}${right == null ? "" : right ? " ✓" : " ✗"}` : "";
  const letters = s.mode === "free" && s.letters && done;
  // number, sign, number …: the names under the numbers must not run into each other
  const nums = [["n", e.n, ":"], ["d", e.d, "="], ["q", e.q, ""]];
  if (e.r === "?" || e.r > 0) { nums[2][2] = "(dư"; nums.push(["r", e.r, ")"]); }
  const labelled = !small || !chip || done;
  const wide = small && chip ? r.w * 0.64 : r.w - (small ? 10 : 30);
  const under = small ? 8.5 : 12.5;
  const width = (text, size, weight = 800) => { font(ctx, size, weight); return ctx.measureText(String(text)).width; };
  const names = nums.map(([role]) => (labelled ? width(NAMES[role], under, 700) : 0));
  let size = small ? 19 : 36;
  let at;
  let total;
  for (; ; size -= 1) {
    const gap = size * 0.24;
    const w = nums.map(([, v]) => width(v, size));
    at = [Math.max(w[0], names[0]) / 2];
    for (let i = 1; i < nums.length; i++) at.push(at[i - 1] + Math.max(w[i - 1] / 2 + w[i] / 2 + width(nums[i - 1][2], size) + 2 * gap, names[i - 1] / 2 + names[i] / 2 + (small ? 4 : 7)));
    const end = w.at(-1) / 2 + (nums.at(-1)[2] ? width(")", size) + gap * 0.3 : 0);
    total = at.at(-1) + Math.max(end, names.at(-1) / 2);
    if (total <= wide || size < 10) { nums.forEach((q, i) => q.push(w[i], gap)); break; }
  }
  const x0 = small && chip ? r.x + 7 + (wide - total) / 2 : r.x + (r.w - total) / 2;
  const mid = small ? r.y + (labelled ? 11.5 : r.h / 2) : r.y + 47;
  if (!small && (e.by || !letters)) write(ctx, e.by ?? "Phép chia", r.x + r.w / 2, r.y + 15, 13, SOFT, { weight: 700 });
  if (e.n === "?") { const w = nums[0][3]; blob(ctx, x0 + at[0], mid, w * 0.95, size * 0.56, "rgba(110,80,55,.35)"); blob(ctx, x0 + at[0] + w, mid + size * 0.34, size * 0.2, size * 0.16, "rgba(110,80,55,.3)"); }
  nums.forEach(([role, v, sign, w, gap], i) => {
    const x = x0 + at[i];
    write(ctx, String(v), x, mid, size, ROLE[role], { weight: 800 });
    if (labelled) write(ctx, NAMES[role], x, mid + size * 0.5 + under * (small ? 0.55 : 0.75), under, ROLE[role], { weight: 700 });
    if (sign === ")") write(ctx, sign, x + w / 2 + gap * 0.3, mid, size, INK, { weight: 800, align: "left" });
    else if (sign) write(ctx, sign, (x + w / 2 + x0 + at[i + 1] - nums[i + 1][3] / 2) / 2, mid, size, INK, { weight: 800 });
  });
  if (small && chip) write(ctx, chip, r.x + r.w - 6 - r.w * 0.17, r.y + r.h / 2, 11, right == null ? SOFT : right ? ROLE.q : ROLE.r, { weight: 700, max: r.w * 0.34 });
  if (!small && chip) write(ctx, chip, r.x + r.w / 2, r.y + r.h - 14, 15, right == null ? SOFT : right ? ROLE.q : ROLE.r, { weight: 700, max: r.w - 20 });
  if (letters) {
    if (!small) { write(ctx, "a = b × q + r, 0 ≤ r < b", r.x + r.w / 2, r.y + 14, 13.5, SOFT, { weight: 700 }); write(ctx, lettersText(s), r.x + r.w / 2, r.y + r.h - 13, 14.5, INK, { weight: 700, max: r.w - 20 }); }
  }
}

function glyph(c, mode, r) {
  c.lineCap = c.lineJoin = "round"; c.lineWidth = r * 0.16;
  const dot = (x, y, z = 0.2) => { oval(c, x * r, y * r, z * r, z * r); c.fill(); };
  c.beginPath();
  if (mode === "share") { dot(0, -0.62, 0.24); for (const k of [-1, 0, 1]) { dot(k * 0.66, 0.5, 0.2); c.beginPath(); c.moveTo(k * 0.2, -0.24 * r); c.lineTo(k * 0.46 * r, 0.16 * r); c.stroke(); } }
  else if (mode === "pack") { box(c, -0.72 * r, -0.72 * r, 1.44 * r, 1.44 * r, 0.24 * r); c.stroke(); for (const x of [-0.3, 0.3]) for (const y of [-0.3, 0.3]) dot(x, y, 0.19); }
  else if (mode === "fix") { c.save(); c.rotate(Math.PI / 4); box(c, -0.2 * r, -0.85 * r, 0.4 * r, 1.2 * r, 0.08 * r); c.stroke(); c.beginPath(); c.moveTo(-0.2 * r, 0.35 * r); c.lineTo(0, 0.85 * r); c.lineTo(0.2 * r, 0.35 * r); c.stroke(); c.restore(); }
  else if (mode === "boat") { c.moveTo(-0.85 * r, 0.12 * r); c.lineTo(0.85 * r, 0.12 * r); c.lineTo(0.5 * r, 0.62 * r); c.lineTo(-0.5 * r, 0.62 * r); c.closePath(); c.stroke(); for (const k of [-0.42, 0, 0.42]) dot(k, -0.22, 0.2); }
  else if (mode === "ring") { for (let i = 0; i < 6; i++) { const a = (i / 6) * TAU - Math.PI / 2; dot(Math.cos(a) * 0.62, Math.sin(a) * 0.62, i ? 0.15 : 0.26); } }
  else if (mode === "lost") { box(c, -0.75 * r, -0.55 * r, 1.5 * r, 1.1 * r, 0.2 * r); c.stroke(); write(c, "?", 0, 0.05 * r, r * 1, c.strokeStyle, { weight: 800 }); }
  else if (mode === "column") { c.moveTo(0.02 * r, -0.75 * r); c.lineTo(0.02 * r, 0.62 * r); c.moveTo(0.02 * r, -0.06 * r); c.lineTo(0.8 * r, -0.06 * r); c.stroke(); dot(-0.42, -0.42, 0.17); dot(0.42, -0.45, 0.17); dot(0.42, 0.36, 0.17); }
  else { for (let i = 0; i < 4; i++) { c.save(); c.rotate((i * Math.PI) / 2); c.beginPath(); c.moveTo(0, -0.12 * r); c.lineTo(0, -0.75 * r); c.moveTo(-0.2 * r, -0.52 * r); c.lineTo(0, -0.78 * r); c.lineTo(0.2 * r, -0.52 * r); c.stroke(); c.restore(); } }
}

function drawTabs(ctx, s, g) {
  const { small, tabH, w } = g;
  const plank = sprite("plank", w, tabH + 6, (c, W, H) => { const q = c.createLinearGradient(0, 0, 0, H - 6); q.addColorStop(0, "#5a3a22"); q.addColorStop(1, "#3f2614"); c.fillStyle = "rgba(40,20,5,.3)"; c.fillRect(0, 4, W, H - 4); c.fillStyle = q; c.fillRect(0, 0, W, H - 6); c.strokeStyle = "rgba(255,220,170,.09)"; c.lineWidth = 1.5; for (let i = 0; i < 6; i++) { c.beginPath(); c.moveTo(0, (i + 0.5) * (H / 6)); c.bezierCurveTo(W * 0.3, (i + 0.2) * (H / 6), W * 0.6, (i + 0.9) * (H / 6), W, (i + 0.4) * (H / 6)); c.stroke(); } });
  ctx.drawImage(plank, 0, 0, w, tabH + 6);
  MODES.forEach((m, i) => {
    const r = g.tab(i);
    const on = s.mode === m;
    const m2 = small ? 1.5 : 4;
    if (on || s._hoverTab === i) { ctx.fillStyle = on ? "#fff3d6" : "rgba(255,243,214,.16)"; box(ctx, r.x + m2, m2 + 1, r.w - 2 * m2, tabH - 2 * m2 - 1, small ? 7 : 12); ctx.fill(); }
    ctx.save(); ctx.translate(r.x + r.w / 2, small ? 14 : 23); ctx.fillStyle = ctx.strokeStyle = on ? "#b4501a" : "#f3d9a8"; glyph(ctx, m, small ? 8.5 : 14); ctx.restore();
    write(ctx, TAB[m], r.x + r.w / 2, small ? 30 : 49, small ? 9.2 : 14, on ? INK : "#fbe9c6", { weight: 800, max: r.w - (small ? 5 : 8) });
    if (i < JOBS.length && s.lamps[i] === "1") { // an acorn for every finished job
      const age = clamp((s._t - (s._lampT[i] ?? -9)) / 0.7, 0, 1);
      const z = (small ? 5.4 : 9) * (age < 1 ? 1 + 1.6 * Math.sin(age * Math.PI) : 1);
      const x = r.x + r.w - (small ? 7 : 15); const y = small ? 8 : 15;
      blob(ctx, x, y + z * 0.35, z * 0.72, z * 0.9, "#f2b632"); blob(ctx, x, y - z * 0.28, z * 0.86, z * 0.46, "#2f7d43"); ctx.strokeStyle = "#fff"; ctx.lineWidth = z * 0.22; ctx.beginPath(); ctx.moveTo(x - z * 0.3, y + z * 0.4); ctx.lineTo(x - z * 0.05, y + z * 0.66); ctx.lineTo(x + z * 0.36, y + z * 0.12); ctx.stroke();
    }
  });
}

function drawBar(ctx, s, g) {
  const { bar, small, w, h, foot } = g;
  ctx.fillStyle = "#4a2d18"; ctx.fillRect(0, bar.y - (small ? 1 : 2), w, h - bar.y + 4);
  ctx.fillStyle = "rgba(255,220,170,.16)"; ctx.fillRect(0, bar.y - (small ? 1 : 2), w, small ? 1.5 : 3);
  for (const b of buttons(s, g)) {
    const hot = s._hover === b.id && !b.off;
    const r = Math.min(16, b.h * 0.32);
    ctx.save();
    if (b.off) ctx.globalAlpha = 0.42;
    ctx.translate(0, hot ? -1 : 0);
    ctx.fillStyle = b.main ? "#164a26" : "#b98b4c"; box(ctx, b.x, b.y + (small ? 2.5 : 4), b.w, b.h - (small ? 1 : 0), r); ctx.fill();
    const q = ctx.createLinearGradient(0, b.y, 0, b.y + b.h); q.addColorStop(0, b.main ? "#46a05c" : "#fffaf0"); q.addColorStop(1, b.main ? "#2b7a42" : "#f6e0b4");
    ctx.fillStyle = q; box(ctx, b.x, b.y, b.w, b.h - (small ? 1 : 0), r); ctx.fill();
    if (hot) { ctx.strokeStyle = "#ffd45c"; ctx.lineWidth = 3; ctx.stroke(); }
    const digit = /^\d$/.test(b.text);
    const size = digit ? (small ? 22 : 32) : small ? 15 : 21;
    font(ctx, size, 800);
    const color = b.main ? "#ffffff" : INK;
    if (small && !digit && ctx.measureText(b.text).width > b.w - 8 && b.text.includes(" ")) { // two short lines rather than one tiny one
      const z = 12.5; font(ctx, z, 800);
      const lines = wrap(ctx, b.text, b.w - 6).slice(0, 2);
      if (lines.join(" ") === b.text) lines.forEach((t, i) => write(ctx, t, b.x + b.w / 2, b.y + b.h / 2 + (i - (lines.length - 1) / 2) * z * 1.12, z, color, { weight: 800, max: b.w - 5 }));
      else write(ctx, b.text, b.x + b.w / 2, b.y + b.h / 2, size, color, { weight: 800, max: b.w - 6 });
    } else write(ctx, b.text, b.x + b.w / 2, b.y + b.h / 2 + 0.5, size, color, { weight: 800, max: b.w - (small ? 8 : 22) });
    if (b.off) { ctx.strokeStyle = "#8a3a1a"; ctx.lineWidth = 2.5; ctx.beginPath(); ctx.moveTo(b.x + b.w * 0.28, b.y + b.h * 0.72); ctx.lineTo(b.x + b.w * 0.72, b.y + b.h * 0.28); ctx.stroke(); }
    ctx.restore();
  }
  const work = workOf(s);
  const { unit } = itemOf(s);
  write(ctx, work === "column" ? (s.mode === "column" ? `1 túi là 10 ${unit}, 1 thùng là 100 ${unit}. Hình không theo tỉ lệ.` : "Chia lần lượt từ trái sang phải.") : work === "boat" ? "Tranh minh họa: mỗi đầu sóc là đúng 1 bạn." : `Tranh minh họa: mỗi hình nhỏ là đúng 1 ${unit}.`, w / 2, h - foot / 2 - 0.5, small ? 9.5 : 12.5, "#e9cf9f", { weight: 600, max: w - 8 });
}

/** A finger that shows the movement, until the learner has tried it. */
function drawFinger(ctx, s, g, L) {
  if (s._touched || s._drag || s.step !== "act" || s._t - s._stepT < 0.8 || !s.d) return;
  const u0 = ((s._t - s._stepT - 0.8) % 2.8) / 1.7;
  if (u0 > 1.15) return;
  const u = ease(clamp(u0, 0, 1));
  const work = workOf(s);
  let a = null; let b = null;
  if (work === "share" || work === "boat") { const o = s._things.findLast(q => q.zone < 0); const c = L.cells[0]; if (o && c) { a = [o.x, o.y]; b = work === "share" ? [c.cx, c.py] : [c.cx, c.cy]; } }
  else if (work === "pack" && L.open >= 0) { const c = L.cells[L.open]; const o = L.pile.slot(Math.max(0, leftOf(s) - 1)); a = [c.cx, c.cy]; b = [o.x, o.y]; }
  else if (work === "ring") { a = [L.bag.x + L.bag.w / 2, L.bag.y + L.bag.h * 0.3]; b = [L.cx, L.cy]; }
  else if (work === "lost") { a = [L.srcBox.cx, L.srcBox.cy]; b = [L.boxes.x + L.boxes.w / 2, L.boxes.y + L.boxes.h / 2]; }
  if (!a) return;
  const k = g.small ? 0.6 : 0.95;
  ctx.save();
  ctx.globalAlpha = clamp(Math.min(u0 * 6, (1.15 - u0) * 7), 0, 1) * 0.95;
  ctx.translate(lerp(a[0], b[0], u), lerp(a[1], b[1], u) - Math.sin(Math.PI * u) * 12); ctx.scale(k, k);
  ctx.strokeStyle = "rgba(255,255,255,.9)"; ctx.lineWidth = 3; ctx.beginPath(); ctx.arc(0, 0, 14, 0, TAU); ctx.stroke();
  ctx.rotate(-0.35); ctx.fillStyle = "#ffe0bd"; ctx.strokeStyle = "#7a4a2a"; ctx.lineWidth = 2.4; ctx.lineJoin = "round";
  ctx.beginPath(); ctx.moveTo(-6, 0); ctx.arc(0, 0, 6, Math.PI, 0); ctx.lineTo(6, 20); ctx.quadraticCurveTo(26, 20, 25, 34); ctx.lineTo(21, 50); ctx.lineTo(-5, 50); ctx.quadraticCurveTo(-18, 38, -15, 29); ctx.quadraticCurveTo(-10, 27, -6, 32); ctx.closePath(); ctx.fill(); ctx.stroke();
  ctx.restore();
}

/** Leaves thrown into the air when a round is right. */
function drawCheer(ctx, s, g) {
  const t = s._t - s._happyT;
  if (t < 0 || t > 1.9) return;
  for (let i = 0; i < 26; i++) {
    const a = -Math.PI / 2 + (rnd(i, 101) - 0.5) * 2.4; const v = (g.small ? 170 : 380) * (0.5 + rnd(i, 102) * 0.6);
    const x = g.w * (0.3 + 0.4 * rnd(i, 103)) + Math.cos(a) * v * t * 0.8; const y = g.S.y + g.S.h * 0.6 + Math.sin(a) * v * t + (g.small ? 130 : 270) * t * t;
    ctx.save(); ctx.globalAlpha = clamp((1.9 - t) * 1.6, 0, 1); ctx.translate(x, y); ctx.rotate(t * (3 + rnd(i, 104) * 5) + i); LEAF(ctx, g.small ? 5 : 10, ["#f4c642", "#dd5a2c", "#4f9a48", "#eda12e"][i % 4]); ctx.restore();
  }
}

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
    b.type = "button";
    b.textContent = m.text;
    b.dataset.id = m.id;
    b.disabled = !!m.off;
    if (m.main) b.className = "primary";
    if (m.group) b.setAttribute("aria-label", `${m.group} ${m.text}`);
    b.addEventListener("click", () => run(api.state, api, m.id));
    return b;
  };
  return () => {
    const s = api.state;
    const t = talk(s);
    say.textContent = t.sub ? `${t.say} ${t.sub}` : t.say;
    const list = moves(s);
    const key = JSON.stringify(list);
    if (key === shown) return;
    shown = key;
    const focused = rows.contains(document.activeElement) ? document.activeElement.dataset.id : "";
    const digits = list.length > 8 && list[0].id.startsWith("digit");
    const out = [];
    const plain = document.createElement("div");
    plain.style.cssText = `display:grid;grid-template-columns:repeat(${digits ? 5 : 2},1fr);gap:8px`;
    for (const m of list.filter(q => !q.group)) { const b = button(m); if (!digits && (m.main || m.text.length > 15)) b.style.gridColumn = "1 / -1"; if (digits && m.id === "random") b.style.gridColumn = "1 / -1"; plain.append(b); }
    out.push(plain);
    for (const name of new Set(list.filter(q => q.group).map(q => q.group))) {
      const head = document.createElement("span"); head.textContent = name; head.style.cssText = "font-size:13px;color:#64718a;font-weight:600";
      const line = document.createElement("div"); line.style.cssText = "display:grid;grid-template-columns:repeat(5,1fr);gap:6px";
      for (const m of list.filter(q => q.group === name)) { const b = button(m); b.style.padding = "4px 0"; line.append(b); }
      out.push(head, line);
    }
    rows.replaceChildren(...out);
    if (focused) (rows.querySelector(`[data-id="${CSS.escape(focused)}"]:not(:disabled)`) ?? rows.querySelector("button:not(:disabled)"))?.focus();
  };
}

const options = names => Object.entries(names).map(([value, label]) => ({ value, label }));
const free = (...kinds) => s => s.mode === "free" && kinds.includes(s.kind);
const refresh = (s, api) => { setFree(s); wake(s); react(s, []); s._loc = null; api.redraw(); };

mount({
  slug: "phep-chia-co-du",
  version: "1.0.0",
  title: "Phép chia hết và phép chia có dư",
  hint: "Chia đều cho các bạn sóc, xếp vào hộp, chở qua suối. Đoán trước, rồi tự tay làm thử.",
  initialState,
  sanitize,
  step,
  transport: false,
  controls: [
    { type: "custom", render: movesControl },
    { type: "select", key: "mode", label: "Việc của em", options: options(MODE_NAMES), onChange: (s, api) => run(s, api, `mode:${s.mode}`) },
    { type: "select", key: "kind", label: "Em muốn", options: options({ share: "Chia đều cho các bạn", pack: "Xếp vào hộp", column: "Đặt tính rồi tính" }), visible: s => s.mode === "free", onChange: refresh },
    { type: "slider", key: "a", label: "Số bị chia", min: 0, max: MAX_A, step: 1, digits: 0, visible: free("share", "pack"), format: (v, s) => `${v} ${itemOf(s).unit}`, onChange: refresh },
    { type: "stepper", key: "b", label: "Số chia", min: 0, max: MAX_B, visible: free("share", "pack"), format: (v, s) => (s.kind === "share" ? `${v} bạn` : `${v} ${itemOf(s).unit} một hộp`), onChange: refresh },
    { type: "slider", key: "bigA", label: "Số bị chia", min: 0, max: MAX_BIG, step: 1, digits: 0, visible: free("column"), format: v => String(v), onChange: refresh },
    { type: "stepper", key: "bigA", label: "Chỉnh từng đơn vị", min: 0, max: MAX_BIG, visible: free("column"), format: v => String(v), onChange: refresh },
    { type: "slider", key: "bigB", label: "Số chia", min: 2, max: MAX_BIG_B, step: 1, digits: 0, visible: free("column"), onChange: refresh },
    { type: "checkbox", key: "letters", label: "Lớp 6: viết a = b × q + r", visible: s => s.mode === "free" },
    { type: "heading", label: "Khu rừng của em" },
    { type: "select", key: "item", label: "Chia thứ gì?", options: Object.entries(ITEMS).map(([value, v]) => ({ value, label: v.name[0].toUpperCase() + v.name.slice(1) })) },
    { type: "select", key: "season", label: "Mùa", options: options(SEASON_NAMES) },
  ],
  readouts: [
    { label: "Phép chia", value: s => (s.d ? boardText(board(s)) : "Không chia được cho 0") },
    { label: "Việc đã xong", value: s => `${[...s.lamps].filter(c => c === "1").length} trong ${JOBS.length}` },
  ],
  pointer,
  draw(ctx, s, view) {
    wake(s);
    const g = geo(view);
    const L = layout(s, g);
    settle(s, g, L);
    ctx.drawImage(backdrop(s, g), 0, 0, g.w, g.h);
    drift(ctx, s, g);
    const work = workOf(s);
    if (work === "share") drawShare(ctx, s, g, L);
    else if (work === "pack") drawPack(ctx, s, g, L);
    else if (work === "boat") drawBoats(ctx, s, g, L);
    else if (work === "ring") drawRing(ctx, s, g, L);
    else if (work === "lost") drawLost(ctx, s, g, L);
    else drawColumn(ctx, s, g);
    drawCheer(ctx, s, g);
    drawFinger(ctx, s, g, L);
    drawBar(ctx, s, g);
    drawTabs(ctx, s, g);
    drawTalk(ctx, s, g);
  },
});
