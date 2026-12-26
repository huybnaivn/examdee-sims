import { mount, clamp } from "../../kit/v1/kit.js";
import {
  COLS, ROWS, ROUNDS, GUESSES, GUESS_TEXT, STARS, CHALLENGES, TARGETS, ORDERS, MODES, ANIMALS, GROUNDS, FENCES, REASONS,
  initialState, sanitize, has, bounds, cellsOf, pieces, sides, measure, pieceKey, splitRects,
  shiftPen, moveSide, moveCorner, resizeTo, editBlock, fenceMoves, fenceSum, areaSum, changeText,
  roundBefore, roundAfter, roundAnswer, roundText, wishText, wishOf, judge, orderChoices,
  groundOf, canEdit, canTile, setPen, startMode,
} from "./model.js";

const FONT = 'system-ui, -apple-system, "Segoe UI", Roboto, sans-serif';
const TAU = Math.PI * 2;
const INK = "#3b2414";
const FENCE = "#b4500f"; // everything about length
const GRASS = "#2d7a2f"; // everything about area
const RED = "#d8352c";
const BLUE = "#1f6fe0";
const MODE_NAME = {
  guess: ["Đoán", "Đoán xem"], rabbit: ["Thỏ", "Chuồng thỏ"], duck: ["Vịt", "Ao vịt"],
  chick: ["Gà", "Gà đậu rào"], order: ["Đo", "Đo chuồng"], free: ["Tự do", "Tự do"],
};
const HOST = { guess: "sheep", rabbit: "rabbit", duck: "duck", chick: "chick", order: "pig" };
const rnd = (a, b) => { const v = Math.sin(a * 12.9898 + b * 78.233) * 43758.5453; return v - Math.floor(v); };
const easeOut = t => 1 - (1 - t) ** 3;
const hostOf = s => HOST[s.mode] ?? s.animal;

// Everything read off a pen, worked out once per pen.
let memo = {};
function info(pen) {
  if (memo.pen !== pen) memo = { pen, m: measure(pen), sides: sides(pen), pieces: pieces(pen), cells: cellsOf(pen), rects: splitRects(pen), box: bounds(pen) };
  return memo;
}

// ---------- layout ----------
function geo(view) {
  const { w, h } = view;
  const small = w < 620 || h < 540;
  const roof = small ? 77 : 146;
  const foot = small ? 9 : 18;
  const bench = small ? 61 : 104;
  const top = roof + (small ? 10 : 24); // the far fence stands up above the first row
  const cell = Math.max(10, Math.floor(Math.min((w - (small ? 8 : 120)) / COLS, (h - top - bench - foot - (small ? 3 : 14)) / ROWS)));
  const x0 = Math.round((w - cell * COLS) / 2);
  const y0 = Math.round(top + Math.max(0, h - top - bench - foot - cell * ROWS - 4) * 0.4);
  return { w, h, small, roof, foot, bench, cell, x0, y0, H: cell * 0.36, benchY: h - foot - bench };
}
const px = (g, x) => g.x0 + x * g.cell;
const py = (g, y) => g.y0 + y * g.cell;

const PARK = { x: 9.4, y: 4 }; // where the loose block of turf waits in the guessing game
const parkOf = s => (blockOf(s).h > 2 ? { x: 10, y: 2 } : PARK);
const roundNow = s => ROUNDS[s.round - 1];
const blockOf = s => roundNow(s).block;

/** Buttons drawn in the scene; each one also exists in the panel. */
function buttons(s, g) {
  const out = [];
  const gap = g.small ? 3 : 8;
  const side = g.small ? 4 : 12;
  const tw = Math.min(146, (g.w - 2 * side - gap * (MODES.length - 1)) / MODES.length);
  const tx = (g.w - tw * MODES.length - gap * (MODES.length - 1)) / 2;
  MODES.forEach((mode, i) => out.push({ id: `mode-${mode}`, kind: "tab", mode, x: tx + i * (tw + gap), y: g.small ? 3 : 10, w: tw, h: g.small ? 27 : 44 }));

  const bw = g.small ? Math.min(92, g.w * 0.25) : 240;
  const by = g.benchY + (g.small ? 3 : 8);
  const bh = g.bench - (g.small ? 5 : 12);
  const wide = Math.min(g.w - 2 * side, 1040);
  const left = (g.w - wide) / 2;
  out.push({ id: "walk", kind: "board", what: "fence", x: left, y: by, w: bw, h: bh });
  out.push({ id: "count", kind: "board", what: "grass", x: left + wide - bw, y: by, w: bw, h: bh });

  const list = [];
  const add = (id, text, more = {}) => list.push({ id, kind: "push", text, ...more });
  if (s.mode === "guess") {
    if (!s.cut) for (const [value, text] of Object.entries(GUESS_TEXT)) add(`guess-${value}`, text, { guess: value, glyph: value, on: s.guess === value });
    else if (!s._busy) add("next-round", "Câu tiếp", { main: true, glyph: "next" });
  } else if (s.mode === "order") {
    const what = asking(s);
    if (what) for (const o of orderChoices(s.orderNo, what)) add(`answer-${o.id}`, `${o.value} ${o.unit}`, { answer: o.id, what, off: !!s._crossed?.[`${what}-${o.id}`] || s[`${what}Answer`] === o.id });
    else if (!s._busy) add("next-order", "Đo chuồng khác", { main: true, glyph: "next" });
  } else {
    if (canTile(s)) {
      add("tool-pull", g.small ? "Kéo rào" : "Kéo rào", { tool: "pull", glyph: "pull", on: s.tool === "pull" });
      add("tool-tiles", g.small ? "Thêm bớt" : "Thêm, bớt ô", { tool: "tiles", glyph: "tiles", on: s.tool === "tiles" });
    }
    if (s.mode === "free") add("split", "Chia hình", { split: true, glyph: "split", on: s.showSplit });
    else if (s._happy) add("next-wish", "Đề khác", { main: true, glyph: "next" });
    else add("invite", { rabbit: "Mời thỏ vào", duck: "Mời vịt xuống ao", chick: g.small ? "Mời gà" : "Mời gà đậu" }[s.mode], { main: true, glyph: "invite" });
  }
  const room = wide - 2 * bw - 2 * (g.small ? 5 : 16);
  const n = list.length;
  const each = Math.min(n === 1 ? (g.small ? 150 : 260) : g.small ? 80 : 150, (room - gap * (n - 1)) / Math.max(1, n));
  const lh = g.small ? bh - 2 : Math.min(bh, 76);
  list.forEach((b, i) => out.push({ ...b, x: g.w / 2 - (n * each + (n - 1) * gap) / 2 + i * (each + gap), y: by + (bh - lh) / 2, w: each, h: lh }));
  return out;
}
const hit = (b, p) => p.x >= b.x - 2 && p.x <= b.x + b.w + 2 && p.y >= b.y - 3 && p.y <= b.y + b.h + 3;

// ---------- what may be shown ----------
/** Which question of the order is open: "fence", then "grass", then none. */
const asking = s => (s.mode !== "order" ? "" : s.fenceAnswer !== "right" ? "fence" : s.grassAnswer !== "right" ? "grass" : "");
const known = s => ({
  fence: s.mode === "order" ? s.fenceAnswer === "right" : !s._secret,
  grass: s.mode === "order" ? s.grassAnswer === "right" : true,
});

// ---------- what the learner does ----------
// A state that arrives from the host shows its end position at once and reports nothing.
function wake(s) {
  if (s._t !== undefined) return;
  s._t = 0;
  s._tile = {};
  for (const [x, y] of cellsOf(s.pen)) s._tile[`${x},${y}`] = 1;
  s._won = {};
  s._log = [];
  s._critters = [];
  s._touched = false; // a pen that was handed over ready-made is no achievement
  note(s);
  if (s.mode === "guess" && s.cut) tell(s, roundText(s.round, s.guess).text, roundText(s.round, s.guess).right ? "good" : "warn");
  if (s.mode === "guess" && s.cut) paintMoves(s);
}
const tell = (s, text, tone = "") => { s._msg = text; s._tone = tone; };

/** Forget everything that belonged to the pen as it was. */
function still(s) {
  s._walk = s._count = s._trail = s._slide = s._mark = s._party = s._blink = s._then = null;
  s._happy = s._busy = s._secret = s._fast = false;
  tell(s, "");
}

function note(s) {
  const wish = CHALLENGES[wishOf(s)];
  const m = measure(s.pen);
  if (!wish.optimize || !m.rect || (wish.area ? m.area !== wish.area : m.perimeter !== wish.perimeter)) return;
  if (!s._log.some(l => Math.max(l.m.w, l.m.h) === Math.max(m.w, m.h))) s._log.push({ pen: s.pen, m });
}

function openMode(s, mode) {
  wake(s);
  still(s);
  startMode(s, mode);
  s._log = [];
  s._crossed = {};
  s._critters = [];
  s._touched = false;
  note(s);
}

/** A finished change of the pen by hand or from the panel. */
function commit(s, api, before, how, block) {
  wake(s);
  const m = measure(s.pen);
  if (before === s.pen || before.join() === s.pen.join()) return;
  still(s);
  tell(s, changeText(before, s.pen, groundOf(s)), "info");
  if (!s._msg) return api.emit("pen-moved", {}, "action");
  s._touched = true;
  note(s);
  if (block) glide(s, before, block, 0.45);
  const data = { width: m.w, height: m.h, area: m.area, perimeter: m.perimeter };
  if (how === "tiles") api.emit("tiles-changed", data, "action");
  else api.emit("resize", data, "action");
}

function applyBlock(s, api, block, on) {
  const before = s.pen;
  const r = editBlock(before, block, on);
  if (r.why) { still(s); tell(s, REASONS[r.why], "warn"); s._shake = 0.5; return; }
  setPen(s, r.pen);
  commit(s, api, before, "tiles", block);
}

function glide(s, before, block, time) {
  s._slide = { ...fenceMoves(before, s.pen, block), t: 0, time };
}
function paintMoves(s) {
  const moves = fenceMoves(roundBefore(s.round), roundAfter(s.round), blockOf(s));
  s._mark = { slide: new Set(moves.slide.map(m => pieceKey(m.to))), come: new Set(moves.come.map(pieceKey)) };
}

function choose(s, api, value) {
  if (s.cut) return;
  s.guess = value;
  tell(s, "");
  api.sync();
}

/** Guessing game: the block goes out or in, the fence follows, the snail counts, then the verdict. */
function doCut(s, api, from) {
  wake(s);
  if (s.mode !== "guess" || s.cut) return false;
  if (s.guess === "none") { tell(s, "Đoán trước đã nhé! Hàng rào sẽ ngắn đi, như cũ hay dài ra?", "warn"); s._ask = 1.2; return false; }
  const before = s.pen;
  const start = from ?? (roundNow(s).on ? parkOf(s) : blockOf(s));
  still(s);
  s.cut = true;
  setPen(s, roundAfter(s.round));
  s._fly = { from: start, t: 0 };
  s._busy = s._secret = true;
  glide(s, before, blockOf(s), 1.1);
  paintMoves(s);
  tell(s, "Ốc sên đi một vòng để đếm rào nhé…");
  api.emit("block-moved", { round: s.round, guess: GUESSES[s.guess] }, "action");
  s._then = () => walk(s, api, () => verdict(s, api));
  api.sync();
  return true;
}

function verdict(s, api) {
  const r = roundText(s.round, s.guess);
  s._busy = s._secret = false;
  tell(s, r.text, r.right ? "good" : "warn");
  api.emit("guessed", { round: s.round, guess: GUESSES[s.guess], answer: roundAnswer(s.round), correct: r.right ? 1 : 0 }, "result");
  if (r.right) {
    s._party = { t: 0, big: false };
    if (!s._won[`guess-${s.round}`]) {
      s._won[`guess-${s.round}`] = true;
      const [p, q] = [measure(roundBefore(s.round)), measure(roundAfter(s.round))];
      api.emit("guess-right", { round: s.round, perimeterBefore: p.perimeter, perimeterAfter: q.perimeter }, "goal");
      if (!s._won.guess && wins(s, "guess-") >= STARS) {
        s._won.guess = true;
        s._party.big = true;
        api.emit("guesses-done", { right: STARS }, "goal");
      }
    }
  }
  api.sync();
}
const wins = (s, start) => Object.keys(s._won ?? {}).filter(k => k.startsWith(start)).length;

function nextRound(s, api) {
  s.round = (s.round % ROUNDS.length) + 1;
  openMode(s, "guess");
  api.sync();
  api.emit("next-round", { round: s.round }, "action");
}

function invite(s, api) {
  wake(s);
  const id = wishOf(s);
  if (id === "free") return;
  const r = judge(id, s.pen);
  const m = measure(s.pen);
  still(s);
  tell(s, r.text, r.ok ? "good" : "warn");
  s._happy = r.ok;
  if (r.ok) s._party = { t: 0, big: true };
  else s._shake = 0.5;
  api.emit("invited", { area: m.area, perimeter: m.perimeter, ok: r.ok ? 1 : 0 }, "result");
  if (r.ok && s._touched && !s._won[id]) {
    s._won[id] = s._won[s.mode] = true;
    api.emit("target-met", { target: id, width: m.w, height: m.h, area: m.area, perimeter: m.perimeter }, "goal");
  }
  api.sync();
}

function nextWish(s, api) {
  const list = TARGETS[s.mode];
  const key = `${s.mode}Wish`;
  s[key] = list[(list.indexOf(s[key]) + 1) % list.length];
  openMode(s, s.mode);
  api.sync();
  api.emit("param", { key, value: s[key] }, "param");
}

function answer(s, api, what, id) {
  wake(s);
  if (asking(s) !== what) return;
  const o = orderChoices(s.orderNo, what).find(c => c.id === id);
  if (!o) return;
  const right = id === "right";
  still(s);
  s[`${what}Answer`] = id;
  (s._crossed ??= {})[`${what}-${id}`] = !right;
  s._tries = (s._tries ?? 0) + 1;
  tell(s, o.text, right ? "good" : "warn");
  api.emit("order-answer", { order: s.orderNo, question: what === "fence" ? 1 : 2, correct: right ? 1 : 0 }, "result");
  if (!right) s._blink = { id, t: 0 };
  else if (what === "fence") walk(s, api, () => tell(s, `${o.text} Giờ đến cỏ nhé!`, "good"));
  else {
    count(s, api, () => tell(s, o.text, "good"));
    s._party = { t: 0, big: false };
    if (!s._won[`order-${s.orderNo}`]) {
      s._won[`order-${s.orderNo}`] = true;
      const m = measure(s.pen);
      api.emit("order-filled", { order: s.orderNo, perimeter: m.perimeter, area: m.area, tries: s._tries }, "goal");
      if (!s._won.order && wins(s, "order-") >= STARS) {
        s._won.order = true;
        s._party.big = true;
        api.emit("orders-done", { orders: STARS }, "goal");
      }
    }
    s._tries = 0;
  }
  api.sync();
}

function nextOrder(s, api) {
  s.orderNo = (s.orderNo % ORDERS.length) + 1;
  s._tries = 0;
  openMode(s, "order");
  api.sync();
  api.emit("next-order", { order: s.orderNo }, "action");
}

/** The snail walks once round the fence; `then` runs when it is back. */
function walk(s, api, then) {
  const P = measure(s.pen).perimeter;
  s._count = null;
  s._trail = null;
  s._walk = { f: 0, n: P, per: clamp(4.6 / P, 0.1, 0.3), then };
}
/** Light up the squares one by one, rectangle by rectangle, row by row. */
function count(s, api, then) {
  const list = info(s.pen).rects.flatMap((r, k) => Array.from({ length: r.w * r.h }, (_, i) => ({ x: r.x + (i % r.w), y: r.y + Math.floor(i / r.w), k })));
  s._walk = null;
  s._trail = null;
  s._count = { f: 0, n: list.length, per: clamp(3.6 / list.length, 0.05, 0.26), list, then };
}

function askWalk(s, api) {
  wake(s);
  if (s._busy) { s._fast = true; return; }
  if (!known(s).fence) { tell(s, "Em tính trước đi, rồi ốc sên sẽ đi kiểm tra!", "warn"); return; }
  const p = s.pen;
  const m = measure(p);
  still(s);
  api.emit("snail-sent", {}, "action");
  walk(s, api, () => {
    const all = sides(p).map(q => q.len);
    tell(s, m.rect ? `Hết một vòng: ${all.join(" + ")} = ${m.perimeter} m. Viết gọn: ${fenceSum(p)}` : all.length <= 12 ? `Hết một vòng: ${fenceSum(p)}` : `Hết một vòng: cộng ${all.length} cạnh được ${m.perimeter} m.`, "info");
    s.showMath = true;
    api.sync();
    api.emit("walked", { perimeter: m.perimeter, sides: all.length }, "result");
  });
}
function askCount(s, api) {
  wake(s);
  if (s._busy) { s._fast = true; return; }
  if (!known(s).grass) { tell(s, "Em tính trước đi, rồi mình đếm lại từng ô!", "warn"); return; }
  const p = s.pen;
  const m = measure(p);
  still(s);
  api.emit("count-started", {}, "action");
  count(s, api, () => {
    const n = splitRects(p).length;
    tell(s, m.rect ? `${m.h} hàng, mỗi hàng ${m.w} ô: ${areaSum(p)}` : n <= 4 ? `Chia thành ${n} hình chữ nhật: ${areaSum(p)}` : `Đếm từng ô được ${m.area} m².`, "info");
    s.showMath = true;
    api.sync();
    api.emit("counted", { area: m.area, rectangles: n }, "result");
  });
}

function press(s, api, b) {
  if (b.mode) {
    if (b.mode === s.mode) return;
    openMode(s, b.mode);
    api.sync();
    api.emit("param", { key: "mode", value: s.mode }, "param");
  } else if (b.id === "walk") askWalk(s, api);
  else if (b.id === "count") askCount(s, api);
  else if (b.guess) {
    choose(s, api, b.guess);
    api.emit("param", { key: "guess", value: s.guess }, "param");
  } else if (b.id === "next-round") nextRound(s, api);
  else if (b.id === "next-order") nextOrder(s, api);
  else if (b.id === "next-wish") nextWish(s, api);
  else if (b.id === "invite") invite(s, api);
  else if (b.answer) { if (!b.off) answer(s, api, b.what, b.answer); }
  else if (b.tool) {
    s.tool = b.tool;
    api.sync();
    api.emit("param", { key: "tool", value: s.tool }, "param");
  } else if (b.split) {
    s.showSplit = !s.showSplit;
    api.sync();
    api.emit("param", { key: "showSplit", value: s.showSplit }, "param");
  }
}

// ---------- grabbing the fence ----------
/** What a finger at p takes hold of: a corner first, then a side, then the whole pen. */
function grabAt(s, g, p) {
  const all = info(s.pen).sides;
  const reach = Math.max(g.small ? 20 : 26, g.cell * 0.42);
  // aim at the ground line or at the rail above it, whichever the finger is nearer to
  const far = (x, y) => Math.min(Math.hypot(p.x - x, p.y - y), Math.hypot(p.x - x, p.y - y + g.H * 0.8));
  let found = null;
  let near = reach;
  all.forEach((w, i) => {
    const d = far(px(g, w.x), py(g, w.y));
    if (d < near) { near = d; found = { corner: i, x: w.x, y: w.y }; }
  });
  if (found) return found;
  near = reach;
  all.forEach((w, i) => {
    const [xa, xb] = [w.x, w.x + w.dx * w.len].sort((q, r) => q - r);
    const [ya, yb] = [w.y, w.y + w.dy * w.len].sort((q, r) => q - r);
    const d = far(clamp(p.x, px(g, xa), px(g, xb)), clamp(p.y, py(g, ya), py(g, yb)));
    if (d < near) { near = d; found = { side: i }; }
  });
  if (found) return found;
  return has(s.pen, Math.floor((p.x - g.x0) / g.cell), Math.floor((p.y - g.y0) / g.cell)) ? { all: true } : null;
}

const cellAt = (g, p) => ({ x: Math.floor((p.x - g.x0) / g.cell), y: Math.floor((p.y - g.y0) / g.cell) });
const inYard = c => c.x >= 0 && c.y >= 0 && c.x < COLS && c.y < ROWS;

function blockSpot(s) {
  if (s.mode !== "guess" || s.cut) return null;
  const b = blockOf(s);
  const at = roundNow(s).on ? parkOf(s) : b;
  return { x: at.x, y: at.y, w: b.w, h: b.h };
}

const pointer = {
  down(p, s, api, view) {
    wake(s);
    const g = geo(view);
    const b = buttons(s, g).find(q => hit(q, p));
    if (b) { s._down = b.id; press(s, api, b); return true; }
    if (s._walk || s._count || s._slide) s._fast = true;
    s._down = null;
    const spot = blockSpot(s);
    if (spot) {
      const pad = g.small ? 6 : 4;
      if (p.x < px(g, spot.x) - pad || p.x > px(g, spot.x + spot.w) + pad || p.y < py(g, spot.y) - pad || p.y > py(g, spot.y + spot.h) + pad) return false;
      if (s.guess === "none") { doCut(s, api); return true; }
      s._piece = { x: spot.x, y: spot.y, gx: p.x, gy: p.y, sx: spot.x, sy: spot.y };
      return true;
    }
    if (!canEdit(s)) return false;
    if (s.tool === "tiles") {
      const c = cellAt(g, p);
      if (!inYard(c)) return false;
      still(s);
      s._band = { ...c, x1: c.x, y1: c.y, on: !has(s.pen, c.x, c.y) };
      return true;
    }
    const grab = grabAt(s, g, p);
    if (!grab) return false;
    s._walk = s._count = s._trail = s._mark = null;
    s._grab = { ...grab, from: s.pen, px: p.x, py: p.y, last: "" };
    return true;
  },
  move(p, s, api, view) {
    const g = geo(view);
    if (s._piece) {
      s._piece.x = s._piece.sx + (p.x - s._piece.gx) / g.cell;
      s._piece.y = s._piece.sy + (p.y - s._piece.gy) / g.cell;
    } else if (s._band) {
      const c = cellAt(g, p);
      s._band.x1 = clamp(c.x, 0, COLS - 1);
      s._band.y1 = clamp(c.y, 0, ROWS - 1);
    } else if (s._grab) {
      const q = s._grab;
      const dx = Math.round((p.x - q.px) / g.cell);
      const dy = Math.round((p.y - q.py) / g.cell);
      q.x1 = (p.x - q.px) / g.cell;
      q.y1 = (p.y - q.py) / g.cell;
      if (q.last === `${dx},${dy}`) return;
      q.last = `${dx},${dy}`;
      const all = sides(q.from);
      const r = q.all ? { pen: shiftPen(q.from, dx, dy), why: "" }
        : q.corner !== undefined ? moveCorner(q.from, q.corner, dx, dy)
          : moveSide(q.from, all[q.side], all[q.side].nx * dx + all[q.side].ny * dy);
      if (q.all) { // the animals ride along
        const [p0, p1] = [bounds(s.pen), bounds(r.pen)];
        for (const c of s._critters) { c.x += p1.x - p0.x; c.cx += p1.x - p0.x; c.y += p1.y - p0.y; c.cy += p1.y - p0.y; }
      }
      setPen(s, r.pen.join() === s.pen.join() ? s.pen : r.pen);
      s._happy = false;
      tell(s, changeText(q.from, s.pen, groundOf(s)) || (r.why && r.why !== "empty" ? REASONS[r.why] : ""), r.why ? "" : "info");
      api.sync();
    }
  },
  up(p, s, api, view) {
    const g = geo(view);
    s._down = null;
    if (s._piece) {
      const q = s._piece;
      const moved = Math.hypot(q.x - q.sx, q.y - q.sy);
      const b = blockOf(s);
      s._piece = null;
      const home = roundNow(s).on ? Math.hypot(q.x - b.x, q.y - b.y) < 1.1 : moved > 0.9;
      if (moved < 0.15 || home) doCut(s, api, { x: q.x, y: q.y });
      else {
        s._fly = { from: { x: q.x, y: q.y }, t: 0 };
        tell(s, roundNow(s).on ? "Thả mảnh cỏ đúng vào chỗ viền đứt nhé!" : "Kéo mảnh cỏ ra xa hơn một chút nhé!", "warn");
      }
    } else if (s._band) {
      const r = bandRect(s._band);
      const on = s._band.on;
      s._band = null;
      applyBlock(s, api, r, on);
    } else if (s._grab) {
      const from = s._grab.from;
      s._grab = null;
      commit(s, api, from, "pull");
    }
  },
  hover(p, s, api, view) {
    const g = geo(view);
    s._over = buttons(s, g).find(q => hit(q, p))?.id ?? "";
    s._near = !s._over && canEdit(s) && s.tool === "pull" ? grabAt(s, g, p) : null;
    s._cell = !s._over && canEdit(s) && s.tool === "tiles" && inYard(cellAt(g, p)) ? cellAt(g, p) : null;
  },
};
const bandRect = b => ({ x: Math.min(b.x, b.x1), y: Math.min(b.y, b.y1), w: Math.abs(b.x1 - b.x) + 1, h: Math.abs(b.y1 - b.y) + 1 });

// ---------- time ----------
function step(s, dt, api) {
  wake(s);
  s._t += dt;
  const fast = s._fast ? 7 : 1;
  for (const key of ["_shake", "_ask", "_cursor"]) if (s[key] > 0) s[key] -= dt;
  if (s._fly && (s._fly.t += dt * 2.2) >= 1) s._fly = null;
  if (s._blink && (s._blink.t += dt) > 4) s._blink = null;
  if (s._party && (s._party.t += dt) > 4) s._party = null;
  if (s._trail && (s._trail.t += dt) > 6) s._trail = null;
  if (s._slide && (s._slide.t += (dt * fast) / s._slide.time) >= 1) {
    s._slide = null;
    const then = s._then;
    s._then = null;
    then?.();
  }
  for (const key of ["_walk", "_count"]) {
    const w = s[key];
    if (!w || s._slide) continue;
    w.f += (dt * fast) / w.per;
    if (w.f < w.n + 1.2) continue;
    s[key] = null;
    s._fast = false;
    s._trail = { kind: key, list: w.list, t: 0 };
    w.then?.();
  }
  const shown = s._band ? previewOf(s).pen : s.pen;
  if (s._tileFor !== shown || !s._tileDone) { // squares pop in and out
    s._tileFor = shown;
    s._tileDone = true;
    for (let y = 0; y < ROWS; y++) for (let x = 0; x < COLS; x++) {
      const k = `${x},${y}`;
      const now = s._tile[k] ?? 0;
      const want = has(shown, x, y) ? 1 : 0;
      if (now === want) continue;
      s._tile[k] = want ? Math.min(1, now + dt * 5) : Math.max(0, now - dt * 6);
      s._tileDone = false;
    }
  }
  critters(s, dt);
}

function previewOf(s) {
  const b = s._band;
  const key = `${b.x1},${b.y1}`;
  if (b.key !== key) { b.key = key; b.got = editBlock(s.pen, bandRect(b), b.on); }
  return b.got;
}

/** Animals in the pen: they hop from square to square and never stand outside the fence. */
function critters(s, dt) {
  const block = blockSpot(s);
  const out = (x, y) => block && !roundNow(s).on && x >= block.x && x < block.x + block.w && y >= block.y && y < block.y + block.h;
  const cells = info(s.pen).cells.filter(([x, y]) => !out(x, y));
  const live = s.mode === "guess" || s.mode === "order" || s.mode === "free" || (s._happy && s.mode !== "chick");
  const want = live ? Math.min(3, cells.length) : 0;
  const list = s._critters;
  if (list.length > want) list.length = want;
  while (list.length < want) {
    const i = list.length;
    const room = q => Math.min(...list.map(o => Math.hypot(o.cx - q[0], o.cy - q[1]))); // keep apart
    const c = i ? cells.reduce((p, q) => (room(q) > room(p) ? q : p)) : cells[Math.floor(cells.length * 0.4)];
    const arrives = s._happy;
    list.push({ i, cx: c[0], cy: c[1], x: arrives ? -0.6 : c[0] + 0.5, y: arrives ? ROWS : c[1] + 0.8, hop: 0, wait: 1.5 + rnd(i, 7) * 4, face: 1 });
  }
  for (const c of list) {
    c.wait -= dt;
    if (!cells.some(q => q[0] === c.cx && q[1] === c.cy)) {
      const near = [...cells].sort((p, q) => Math.hypot(p[0] - c.cx, p[1] - c.cy) - Math.hypot(q[0] - c.cx, q[1] - c.cy));
      const free = near.find(q => !list.some(o => o !== c && o.cx === q[0] && o.cy === q[1])) ?? near[0];
      [c.cx, c.cy] = free;
      c.run = true;
    } else if (c.wait < 0) {
      c.wait = 2.5 + rnd(s._t, c.i) * 5;
      const near = cells.filter(q => Math.abs(q[0] - c.cx) + Math.abs(q[1] - c.cy) === 1 && !list.some(o => o.cx === q[0] && o.cy === q[1]));
      if (near.length) [c.cx, c.cy] = near[Math.floor(rnd(s._t, c.i + 3) * near.length)];
    }
    const [tx, ty] = [c.cx + 0.5, c.cy + 0.8];
    const d = Math.hypot(tx - c.x, ty - c.y);
    if (d > 0.02) {
      const v = Math.min(d, dt * (c.run || d > 1.6 ? 6 : 1.6));
      if (Math.abs(tx - c.x) > 0.05) c.face = Math.sign(tx - c.x);
      c.x += ((tx - c.x) / d) * v;
      c.y += ((ty - c.y) / d) * v;
      c.hop += dt * 11;
    } else { c.hop = 0; c.run = false; }
  }
}

// ---------- drawing helpers ----------
const rr = (ctx, x, y, w, h, r) => { ctx.beginPath(); ctx.roundRect(x, y, w, h, Math.min(r, w / 2, h / 2)); };
const oval = (ctx, x, y, a, b = a, rot = 0) => { ctx.beginPath(); ctx.ellipse(x, y, a, b, rot, 0, TAU); ctx.fill(); };
const line = (ctx, color, width, ...p) => {
  ctx.strokeStyle = color; ctx.lineWidth = width; ctx.lineCap = "round"; ctx.lineJoin = "round";
  ctx.beginPath(); ctx.moveTo(p[0], p[1]);
  for (let i = 2; i < p.length; i += 2) ctx.lineTo(p[i], p[i + 1]);
  ctx.stroke();
};
function txt(ctx, text, x, y, { size = 14, weight = 600, color = INK, align = "left", max = 0 } = {}) {
  ctx.font = `${weight} ${size}px ${FONT}`;
  if (max && ctx.measureText(text).width > max) { size *= max / ctx.measureText(text).width; ctx.font = `${weight} ${size}px ${FONT}`; }
  ctx.fillStyle = color; ctx.textAlign = align; ctx.textBaseline = "middle";
  ctx.fillText(text, x, y);
}
/** Wrapped text, centred on y, shrunk until it fits maxH. Returns its height. */
function block(ctx, text, x, y, maxW, maxH, { size = 14, weight = 600, color = INK } = {}) {
  let lines = [];
  for (; ; size -= 0.5) {
    ctx.font = `${weight} ${size}px ${FONT}`;
    lines = [""];
    for (const word of text.replace(/ (m²|m|ô)(?![\p{L}²])/gu, "\u00a0$1").split(" ")) {
      const next = lines[lines.length - 1] ? `${lines[lines.length - 1]} ${word}` : word;
      if (ctx.measureText(next).width > maxW && lines[lines.length - 1]) lines.push(word);
      else lines[lines.length - 1] = next;
    }
    if (lines.length * size * 1.27 <= maxH || size <= 8) break;
  }
  const lh = size * 1.27;
  ctx.fillStyle = color; ctx.textAlign = "left"; ctx.textBaseline = "middle";
  lines.forEach((l, i) => ctx.fillText(l, x, y + (i - (lines.length - 1) / 2) * lh));
  return lines.length * lh;
}
const layers = new Map();
/** Something that does not change is painted once and kept as a picture. */
function layer(key, w, h, paint) {
  const dpr = window.devicePixelRatio || 1;
  const id = `${key}@${dpr}`;
  if (!layers.has(id)) {
    if (layers.size > 60) layers.clear();
    const c = document.createElement("canvas");
    c.width = Math.max(1, Math.ceil(w * dpr)); c.height = Math.max(1, Math.ceil(h * dpr));
    const q = c.getContext("2d");
    q.scale(dpr, dpr);
    paint(q);
    layers.set(id, c);
  }
  return layers.get(id);
}

// ---------- the yard ----------
function veg(ctx, kind, x, y, r) {
  ctx.fillStyle = "rgba(50,25,8,.28)"; oval(ctx, x + r * 0.12, y + r * 0.2, r, r * 0.95);
  if (kind === "cabbage") {
    [["#3f8f46", 1], ["#5cae55", 0.78], ["#86c96a", 0.55], ["#c0e59a", 0.32]].forEach(([c, k], n) => {
      ctx.fillStyle = c;
      for (let i = 0; i < 7; i++) { const a = (i / 7) * TAU + n * 0.45; oval(ctx, x + Math.cos(a) * r * k * 0.52, y + Math.sin(a) * r * k * 0.52, r * k * 0.5, r * k * 0.38, a); }
    });
  } else if (kind === "pumpkin") {
    ctx.fillStyle = "#4b8a3a"; oval(ctx, x - r * 0.75, y - r * 0.45, r * 0.5, r * 0.36, 0.6); oval(ctx, x + r * 0.7, y + r * 0.5, r * 0.45, r * 0.32, 0.5);
    for (let i = -2; i <= 2; i++) { ctx.fillStyle = i % 2 ? "#e87a1d" : "#f6983a"; oval(ctx, x + i * r * 0.3, y, r * 0.34, r * (0.82 - Math.abs(i) * 0.12)); }
    ctx.fillStyle = "#5a7a2c"; oval(ctx, x, y - r * 0.1, r * 0.16, r * 0.2);
  } else {
    ctx.fillStyle = "#f5b81f";
    for (let i = 0; i < 14; i++) { const a = (i / 14) * TAU; oval(ctx, x + Math.cos(a) * r * 0.66, y + Math.sin(a) * r * 0.66, r * 0.34, r * 0.15, a); }
    ctx.fillStyle = "#7a4417"; oval(ctx, x, y, r * 0.46); ctx.fillStyle = "#5c300e"; oval(ctx, x, y, r * 0.28);
  }
}

function paintYard(ctx, g) {
  const { w, h, cell, x0, y0, small } = g;
  const base = ctx.createLinearGradient(0, g.roof, 0, h);
  base.addColorStop(0, "#efcf98"); base.addColorStop(1, "#e2b577");
  ctx.fillStyle = base; ctx.fillRect(0, 0, w, h);
  for (let i = 0; i < (w * h) / 900; i++) { // grains and pebbles
    ctx.fillStyle = i % 3 ? "rgba(150,95,40,.13)" : "rgba(255,245,215,.4)";
    oval(ctx, rnd(i, 1) * w, rnd(i, 2) * h, 0.8 + rnd(i, 3) * 1.9, 0.6 + rnd(i, 4) * 1.2);
  }
  // vegetable beds in the margins
  const free = x0 - (small ? 3 : 12);
  if (free > 26) {
    const bed = Math.min(free - 6, 104);
    for (const bx of [x0 - (small ? 3 : 12) - bed, x0 + cell * COLS + (small ? 3 : 12)]) {
      const top = y0 - 4;
      const deep = cell * ROWS + 8;
      ctx.fillStyle = "#6f4221"; rr(ctx, bx, top, bed, deep, 12); ctx.fill();
      ctx.fillStyle = "#8a5630"; rr(ctx, bx + 3, top + 2, bed - 6, deep - 7, 10); ctx.fill();
      const lanes = Math.max(1, Math.floor(bed / 52));
      const pace = bed / lanes;
      const n = Math.floor(deep / Math.max(34, pace));
      for (let l = 0; l < lanes; l++) for (let i = 0; i < n; i++) {
        ctx.fillStyle = "rgba(60,30,10,.25)"; oval(ctx, bx + pace * (l + 0.5), top + ((i + 0.5) * deep) / n + 4, pace * 0.42, 8);
        veg(ctx, ["cabbage", "pumpkin", "sunflower"][(i + l + (bx > w / 2 ? 1 : 0)) % 3], bx + pace * (l + 0.5), top + ((i + 0.5) * deep) / n, Math.min(pace * 0.33, deep / n / 2.5));
      }
    }
  }
  // the measured yard: squares of 1 m
  ctx.fillStyle = "#f8e4b8"; rr(ctx, x0 - 3, y0 - 3, cell * COLS + 6, cell * ROWS + 6, 6); ctx.fill();
  for (let y = 0; y < ROWS; y++) for (let x = 0; x < COLS; x++) {
    ctx.fillStyle = (x + y) % 2 ? "rgba(214,164,92,.17)" : "rgba(255,255,255,.18)";
    ctx.fillRect(px(g, x), py(g, y), cell, cell);
    if (rnd(x, y + 9) > 0.72) { ctx.fillStyle = "rgba(170,115,55,.28)"; oval(ctx, px(g, x + 0.2 + rnd(x, y) * 0.6), py(g, y + 0.2 + rnd(y, x) * 0.6), cell * 0.05, cell * 0.035); }
  }
  ctx.strokeStyle = "rgba(160,105,45,.42)"; ctx.lineWidth = 1; ctx.setLineDash([Math.max(2, cell * 0.09), Math.max(2, cell * 0.09)]);
  ctx.beginPath();
  for (let x = 0; x <= COLS; x++) { ctx.moveTo(px(g, x) + 0.5, y0); ctx.lineTo(px(g, x) + 0.5, y0 + cell * ROWS); }
  for (let y = 0; y <= ROWS; y++) { ctx.moveTo(x0, py(g, y) + 0.5); ctx.lineTo(x0 + cell * COLS, py(g, y) + 0.5); }
  ctx.stroke(); ctx.setLineDash([]);
  // the tiled roof of the farmhouse, seen from above
  ctx.fillStyle = "rgba(80,40,10,.22)"; ctx.fillRect(0, g.roof, w, small ? 5 : 10);
  ctx.fillStyle = "#a83c22"; ctx.fillRect(0, 0, w, g.roof);
  const tw = small ? 15 : 25;
  const th = small ? 12 : 20;
  for (let r = 0; r * th < g.roof + 1; r++) for (let i = -1; i < w / tw + 1; i++) {
    const x = (i + (r % 2) / 2) * tw;
    const y = r * th;
    const tone = rnd(i, r);
    ctx.fillStyle = tone > 0.8 ? "#d9694a" : tone < 0.2 ? "#b94a2d" : "#c9573a";
    ctx.save(); ctx.beginPath(); ctx.rect(0, 0, w, g.roof); ctx.clip();
    ctx.beginPath(); ctx.moveTo(x, y - 2); ctx.lineTo(x + tw - 1, y - 2); ctx.lineTo(x + tw - 1, y + th * 0.45); ctx.arc(x + (tw - 1) / 2, y + th * 0.45, (tw - 1) / 2, 0, Math.PI); ctx.closePath(); ctx.fill();
    ctx.restore();
  }
  ctx.fillStyle = "#7d2a16"; ctx.fillRect(0, g.roof - (small ? 3 : 5), w, small ? 3 : 5);
  // the bench in front
  const by = g.benchY - (small ? 1 : 2);
  ctx.fillStyle = "rgba(80,40,10,.25)"; ctx.fillRect(0, by - (small ? 3 : 6), w, small ? 3 : 6);
  ctx.fillStyle = "#8f5a30"; ctx.fillRect(0, by, w, h - by);
  for (let i = 0, y = by; y < h; i++, y += small ? 16 : 27) {
    ctx.fillStyle = i % 2 ? "#9a6236" : "#a46b3d"; ctx.fillRect(0, y, w, (small ? 16 : 27) - 1.5);
    ctx.strokeStyle = "rgba(90,50,20,.25)"; ctx.lineWidth = 1;
    ctx.beginPath(); ctx.moveTo(0, y + 8); ctx.bezierCurveTo(w * 0.3, y + 3 + rnd(i, 1) * 8, w * 0.6, y + 12, w, y + 6); ctx.stroke();
  }
}

function paintTile(ctx, kind, v, c) {
  if (kind === "water") {
    ctx.fillStyle = v % 2 ? "#5bb9e8" : "#66c3ee"; ctx.fillRect(0, 0, c, c);
    ctx.strokeStyle = "rgba(255,255,255,.55)"; ctx.lineWidth = Math.max(1, c * 0.035); ctx.lineCap = "round";
    for (let i = 0; i < 2; i++) { const x = c * (0.15 + rnd(v, i) * 0.4), y = c * (0.3 + i * 0.36); ctx.beginPath(); ctx.moveTo(x, y); ctx.quadraticCurveTo(x + c * 0.1, y - c * 0.08, x + c * 0.2, y); ctx.quadraticCurveTo(x + c * 0.3, y + c * 0.08, x + c * 0.38, y); ctx.stroke(); }
  } else if (kind === "brick") {
    ctx.fillStyle = "#d9b08c"; ctx.fillRect(0, 0, c, c);
    for (let j = 0; j < 2; j++) for (let i = 0; i < 2; i++) { ctx.fillStyle = ["#d8785a", "#e08a68", "#cd6b4f", "#dc8261"][(i + j * 2 + v) % 4]; rr(ctx, i * c * 0.5 + c * 0.03, j * c * 0.5 + c * 0.03, c * 0.44, c * 0.44, c * 0.05); ctx.fill(); }
  } else {
    ctx.fillStyle = v % 2 ? "#7cc653" : "#8bd160"; ctx.fillRect(0, 0, c, c);
    ctx.lineCap = "round"; ctx.lineWidth = Math.max(1, c * 0.035);
    for (let i = 0; i < 4; i++) {
      const x = c * (0.14 + rnd(v, i) * 0.72), y = c * (0.25 + rnd(i, v + 5) * 0.62), k = c * 0.1;
      ctx.strokeStyle = i % 2 ? "#5aa83a" : "#a9e27e";
      ctx.beginPath(); ctx.moveTo(x - k * 0.7, y - k); ctx.lineTo(x, y); ctx.lineTo(x + k * 0.1, y - k * 1.3); ctx.moveTo(x, y); ctx.lineTo(x + k * 0.8, y - k * 0.9); ctx.stroke();
    }
    if (v % 5 === 3) { ctx.fillStyle = "#fff"; for (let i = 0; i < 5; i++) oval(ctx, c * 0.7 + Math.cos((i * TAU) / 5) * c * 0.05, c * 0.35 + Math.sin((i * TAU) / 5) * c * 0.05, c * 0.035); ctx.fillStyle = "#f7c52b"; oval(ctx, c * 0.7, c * 0.35, c * 0.032); }
  }
  ctx.strokeStyle = kind === "water" ? "rgba(255,255,255,.5)" : "rgba(40,90,20,.28)"; ctx.lineWidth = 1; ctx.strokeRect(0.5, 0.5, c - 1, c - 1);
}
function drawTile(ctx, g, kind, x, y, k, seed) {
  const v = (((Math.round(seed[0]) + Math.round(seed[1])) % 2) + 2 * Math.floor(rnd(seed[0], seed[1]) * 5)) % 10;
  const c = g.cell;
  const img = layer(`tile-${kind}-${v}-${c}`, c, c, q => paintTile(q, kind, v, c));
  const d = c * k;
  ctx.drawImage(img, px(g, x) + (c - d) / 2, py(g, y) + (c - d) / 2, d, d);
}

// ---------- the fence ----------
const PAINT = {
  wood: { post: "#7d4c26", cap: "#a8713e", rail: ["#b67b47", "#c78c55"] },
  white: { post: "#b9c4cf", cap: "#ffffff", rail: ["#f3f6f9", "#ffffff"] },
  candy: { post: "#6a45b8", cap: "#ffd23e", rail: ["#ef5a7a", "#35b0c9"] },
};
const TINT = { slide: ["#1f6fe0", "#3f8bf5"], come: ["#e0362c", "#f25a4c"], gone: ["#a08a78", "#b5a08d"] };

/** One metre of fence from grid point (x, y) in direction (dx, dy), risen to `up` of its height. */
function drawPiece(ctx, g, q, paint, up = 1, tint = null) {
  const [x1, y1] = [px(g, q.x), py(g, q.y)];
  const [x2, y2] = [px(g, q.x + q.dx), py(g, q.y + q.dy)];
  const H = g.H * up;
  const t = Math.max(2.4, g.cell * 0.085);
  const colors = tint ? TINT[tint] : paint.rail;
  const color = colors[Math.abs(Math.round(Math.min(q.x, q.x + q.dx)) + Math.round(Math.min(q.y, q.y + q.dy))) % 2];
  ctx.lineCap = "butt";
  if (q.dx) {
    for (const k of [0.42, 0.86]) {
      ctx.fillStyle = "rgba(60,30,10,.35)"; ctx.fillRect(Math.min(x1, x2), y1 - H * k + t * 0.35, Math.abs(x2 - x1), t);
      ctx.fillStyle = color; ctx.fillRect(Math.min(x1, x2), y1 - H * k - t / 2, Math.abs(x2 - x1), t);
    }
  } else {
    const top = Math.min(y1, y2);
    ctx.fillStyle = "rgba(60,30,10,.3)"; ctx.fillRect(x1 + t * 0.5, top - H * 0.42, t * 0.9, g.cell);
    ctx.fillStyle = color; ctx.fillRect(x1 - t * 0.8, top - H * 0.86 - t / 2, t * 1.6, g.cell);
    ctx.fillStyle = "rgba(255,255,255,.3)"; ctx.fillRect(x1 - t * 0.8, top - H * 0.86 - t / 2, t * 0.5, g.cell);
  }
}
function drawPost(ctx, g, x, y, paint, up = 1) {
  const w = Math.max(3, g.cell * 0.1);
  const H = g.H * up * 1.08;
  ctx.fillStyle = "rgba(60,30,10,.3)"; oval(ctx, x + w * 0.5, y + 1, w * 0.9, w * 0.4);
  ctx.fillStyle = paint.post; rr(ctx, x - w / 2, y - H, w, H + 1.5, w * 0.3); ctx.fill();
  ctx.fillStyle = paint.cap; oval(ctx, x, y - H, w * 0.62, w * 0.4);
}

/** Every piece and post standing in the yard now, as { y, draw } so that near things cover far ones. */
function fenceParts(ctx, s, g, pen) {
  const paint = PAINT[s.fence];
  const parts = [];
  const list = info(pen).pieces;
  const limit = s.mode === "rabbit" ? CHALLENGES[s.rabbitWish].perimeter : Infinity;
  const slide = s._slide;
  const moving = new Set(slide ? [...slide.slide.map(m => pieceKey(m.to)), ...slide.come.map(pieceKey)] : []);
  const e = slide ? 1 - (1 - clamp(slide.t, 0, 1)) ** 2 : 1;
  const post = (x, y, up = 1) => parts.push({ y: py(g, y) + 0.2, draw: () => drawPost(ctx, g, px(g, x), py(g, y), paint, up) });
  const piece = (q, up, tint) => parts.push({ y: py(g, Math.max(q.y, q.y + q.dy)) + (q.dx ? 0 : -1), draw: () => drawPiece(ctx, g, q, paint, up, tint) });
  list.forEach((q, i) => {
    const key = pieceKey(q);
    if (moving.has(key)) return;
    if (i >= limit) { // the fence has run out here
      parts.push({ y: py(g, Math.max(q.y, q.y + q.dy)), draw: () => {
        ctx.setLineDash([g.cell * 0.14, g.cell * 0.12]);
        line(ctx, RED, Math.max(2.5, g.cell * 0.07), px(g, q.x), py(g, q.y), px(g, q.x + q.dx), py(g, q.y + q.dy));
        ctx.setLineDash([]);
      } });
      return;
    }
    piece(q, 1, s._mark?.slide.has(key) ? "slide" : s._mark?.come.has(key) ? "come" : null);
    post(q.x, q.y);
    if (i === limit - 1) post(q.x + q.dx, q.y + q.dy);
  });
  if (slide) {
    for (const m of slide.slide) {
      const q = { ...m.from, x: m.from.x + (m.to.x - m.from.x) * e, y: m.from.y + (m.to.y - m.from.y) * e };
      piece(q, 1, "slide"); post(q.x, q.y); post(q.x + q.dx, q.y + q.dy);
    }
    for (const q of slide.come) piece(q, e, "come");
    if (e < 0.95) for (const q of slide.gone) piece(q, 1 - e, "gone");
  }
  return parts;
}

// ---------- animals: front view, standing; origin between the feet, about 100 units tall ----------
const eyes = (ctx, x, y, d, r = 4) => { ctx.fillStyle = "#2a1a12"; oval(ctx, x - d, y, r, r * 1.15); oval(ctx, x + d, y, r, r * 1.15); ctx.fillStyle = "#fff"; oval(ctx, x - d + r * 0.35, y - r * 0.4, r * 0.36); oval(ctx, x + d + r * 0.35, y - r * 0.4, r * 0.36); };
const blush = (ctx, x, y, d) => { ctx.fillStyle = "rgba(255,120,120,.45)"; oval(ctx, x - d, y, 5, 3.4); oval(ctx, x + d, y, 5, 3.4); };
const ART = {
  rabbit(ctx, t) {
    for (const k of [-1, 1]) {
      ctx.save(); ctx.translate(k * 10, -66); ctx.rotate(k * (0.14 + 0.05 * Math.sin(t * 2.3)));
      ctx.fillStyle = "#e9e2dc"; oval(ctx, 0, -20, 8.5, 23); ctx.fillStyle = "#f6a9b4"; oval(ctx, 0, -18, 4.4, 16); ctx.restore();
    }
    ctx.fillStyle = "#e4dcd4"; oval(ctx, 0, -20, 25, 22); ctx.fillStyle = "#fffdfa"; oval(ctx, 0, -22, 23, 21); ctx.fillStyle = "#f6eee6"; oval(ctx, 0, -15, 13, 13);
    ctx.fillStyle = "#fffdfa"; oval(ctx, -13, -4, 10, 5.5); oval(ctx, 13, -4, 10, 5.5); oval(ctx, 0, -52, 22, 19);
    eyes(ctx, 0, -54, 9); blush(ctx, 0, -46, 14);
    ctx.fillStyle = "#f07f93"; oval(ctx, 0, -48, 3.2, 2.3); line(ctx, "#8a6a5a", 1.6, -4, -43, 0, -45, 4, -43);
    ctx.fillStyle = "#fff"; ctx.fillRect(-2.6, -43, 5.2, 5);
  },
  duck(ctx, t, swim) {
    if (swim) { ctx.strokeStyle = "rgba(255,255,255,.8)"; ctx.lineWidth = 3; ctx.beginPath(); ctx.ellipse(0, -6, 40 + 3 * Math.sin(t * 3), 10, 0, 0, TAU); ctx.stroke(); }
    else { ctx.fillStyle = "#f08a24"; oval(ctx, -8, -2, 9, 4); oval(ctx, 10, -2, 9, 4); }
    ctx.fillStyle = "#e7e2d2"; oval(ctx, -2, -22, 34, 20); ctx.fillStyle = "#fffef6"; oval(ctx, -2, -24, 32, 19);
    ctx.beginPath(); ctx.moveTo(-28, -28); ctx.lineTo(-44, -42); ctx.lineTo(-22, -40); ctx.fill();
    ctx.fillStyle = "#efe8d4"; oval(ctx, -8, -24, 17, 10, -0.15);
    ctx.fillStyle = "#fffef6"; oval(ctx, 18, -42, 10, 17, 0.15); oval(ctx, 20, -58, 16, 15);
    ctx.fillStyle = "#f59a23"; ctx.beginPath(); ctx.moveTo(32, -62); ctx.quadraticCurveTo(52, -58, 50, -52); ctx.quadraticCurveTo(40, -48, 31, -51); ctx.fill();
    ctx.fillStyle = "#2a1a12"; oval(ctx, 24, -62, 3.6, 4.2); ctx.fillStyle = "#fff"; oval(ctx, 25.2, -63.6, 1.3);
  },
  chick(ctx, t) {
    line(ctx, "#f08a24", 4, -8, -8, -8, 0); line(ctx, "#f08a24", 4, 8, -8, 8, 0);
    const flap = Math.sin(t * 5) * 0.12;
    ctx.fillStyle = "#f0b91c"; oval(ctx, 0, -36, 30, 29); ctx.fillStyle = "#ffd840"; oval(ctx, 0, -38, 28, 28); ctx.fillStyle = "#ffe87e"; oval(ctx, 0, -28, 16, 14);
    ctx.fillStyle = "#f3bd22"; oval(ctx, -26, -32, 7, 13, 0.4 + flap); oval(ctx, 26, -32, 7, 13, -0.4 - flap);
    line(ctx, "#f0b91c", 4, -4, -74, 0, -64, 5, -75);
    eyes(ctx, 0, -46, 11, 4.6); blush(ctx, 0, -38, 17);
    ctx.fillStyle = "#f07a1c"; ctx.beginPath(); ctx.moveTo(-6, -40); ctx.lineTo(6, -40); ctx.lineTo(0, -31); ctx.fill();
  },
  sheep(ctx, t) {
    for (const x of [-15, 15]) line(ctx, "#4c3a34", 7, x, -14, x, -2);
    ctx.fillStyle = "#e3d9c8"; oval(ctx, 0, -34, 36, 26);
    ctx.fillStyle = "#fffaf0";
    for (let i = 0; i < 11; i++) { const a = (i / 11) * TAU; oval(ctx, Math.cos(a) * 25, -36 + Math.sin(a) * 16, 12.5); }
    oval(ctx, 0, -36, 28, 20);
    ctx.fillStyle = "#5b463e"; oval(ctx, -22, -62, 11, 5, -0.35 + 0.08 * Math.sin(t * 2)); oval(ctx, 22, -62, 11, 5, 0.35 - 0.08 * Math.sin(t * 2));
    ctx.fillStyle = "#6e564c"; oval(ctx, 0, -55, 17, 20);
    ctx.fillStyle = "#fffaf0"; for (const x of [-11, 0, 11]) oval(ctx, x, -74 - (x ? 0 : 3), 9);
    ctx.fillStyle = "#fff"; oval(ctx, -7, -58, 5.4, 6); oval(ctx, 7, -58, 5.4, 6); ctx.fillStyle = "#241510"; oval(ctx, -6.4, -57.4, 3, 3.8); oval(ctx, 7.6, -57.4, 3, 3.8);
    ctx.fillStyle = "#e9a9a0"; oval(ctx, 0, -43, 7, 4.6);
  },
  pig(ctx, t) {
    ctx.fillStyle = "#e58f9f"; oval(ctx, -14, -4, 8, 5); oval(ctx, 14, -4, 8, 5);
    ctx.fillStyle = "#e996a6"; oval(ctx, 0, -28, 33, 27); ctx.fillStyle = "#f8b4c0"; oval(ctx, 0, -30, 31, 26);
    for (const k of [-1, 1]) { ctx.fillStyle = "#e58f9f"; ctx.beginPath(); ctx.moveTo(k * 8, -72); ctx.lineTo(k * (28 + Math.sin(t * 2)), -80); ctx.lineTo(k * 24, -58); ctx.fill(); }
    ctx.fillStyle = "#fbc3cd"; oval(ctx, 0, -56, 25, 21); eyes(ctx, 0, -61, 12, 3.8); blush(ctx, 0, -50, 19);
    ctx.fillStyle = "#ee8799"; oval(ctx, 0, -50, 10.5, 7.5); ctx.fillStyle = "#b8536a"; oval(ctx, -3.8, -50, 2, 3); oval(ctx, 3.8, -50, 2, 3);
  },
  snail(ctx, t) {
    ctx.fillStyle = "#f3cf9b"; ctx.beginPath(); ctx.moveTo(-40, 0); ctx.quadraticCurveTo(-30, -14, 0, -12); ctx.quadraticCurveTo(24, -12, 26, -38); ctx.quadraticCurveTo(36, -52, 46, -38); ctx.quadraticCurveTo(50, -6, 34, 0); ctx.closePath(); ctx.fill();
    line(ctx, "#f3cf9b", 4.5, 33, -42, 28 + 2 * Math.sin(t * 3), -62); line(ctx, "#f3cf9b", 4.5, 41, -42, 46 + 2 * Math.sin(t * 3 + 1), -62);
    ctx.fillStyle = "#2a1a12"; oval(ctx, 28 + 2 * Math.sin(t * 3), -64, 5); oval(ctx, 46 + 2 * Math.sin(t * 3 + 1), -64, 5);
    line(ctx, "#a8552a", 2.4, 36, -22, 40, -19, 45, -23);
    ctx.fillStyle = "#8e3fb5"; oval(ctx, -7, -32, 29, 27); ctx.fillStyle = "#b566d9"; oval(ctx, -8, -34, 26, 24);
    ctx.strokeStyle = "#ffe08a"; ctx.lineWidth = 5; ctx.beginPath(); for (let i = 0; i <= 40; i++) { const a = i * 0.27, r = 1 + i * 0.52; ctx.lineTo(-7 + Math.cos(a) * r, -33 + Math.sin(a) * r * 0.93); } ctx.stroke();
  },
};
function animal(ctx, kind, x, y, size, t, { face = 1, hop = 0, swim = false, shadow = true } = {}) {
  ctx.save(); ctx.translate(x, y);
  if (shadow && !swim) { ctx.fillStyle = "rgba(50,40,10,.22)"; oval(ctx, 0, 0, size * 0.32, size * 0.09); }
  ctx.translate(0, -Math.abs(Math.sin(hop)) * size * 0.16);
  const breath = 1 + 0.018 * Math.sin(t * 2.6);
  ctx.scale((size / 100) * (kind === "duck" || kind === "snail" ? face : 1), (size / 100) * breath);
  ART[kind](ctx, t, swim);
  ctx.restore();
}

// ---------- the scene ----------
function pill(ctx, text, x, y, { size, color, bg = "rgba(255,255,255,.94)", edge = color }) {
  ctx.font = `800 ${size}px ${FONT}`;
  const w = ctx.measureText(text).width + size * 0.8;
  const h = size * 1.45;
  ctx.fillStyle = bg; rr(ctx, x - w / 2, y - h / 2, w, h, h / 2); ctx.fill();
  if (edge) { ctx.strokeStyle = edge; ctx.lineWidth = 1.3; ctx.stroke(); }
  txt(ctx, text, x, y + 0.5, { size, weight: 800, color, align: "center" });
}

/** Side lengths next to the fence, wherever there is room; a side is skipped rather than printed over. */
function drawSides(ctx, s, g, pen) {
  const size = g.small ? 10.5 : 15;
  const nail = snailAt(s, g, pen);
  const taken = [{ x: px(g, nail.x), y: py(g, nail.y) - g.cell * 0.3, w: g.cell * 0.6, h: g.cell * 0.6 }];
  const birds = s.mode === "chick"; // a chick on every metre already shows the short sides
  const free = (x, y, w, h) => x - w / 2 > 1 && x + w / 2 < g.w - 1 && y - h / 2 > g.roof - (g.small ? 4 : 0) && y + h / 2 < g.benchY && !taken.some(o => Math.abs(o.x - x) < (o.w + w) / 2 && Math.abs(o.y - y) < (o.h + h) / 2);
  const hide = s.mode === "order" && !known(s).fence ? ORDERS[s.orderNo - 1].hide : [];
  const all = info(pen).sides.map((q, i) => ({ ...q, i })).sort((a, b) => b.len - a.len);
  for (const q of all) {
    if (birds && q.len < 2) continue;
    const secret = hide.includes(q.i);
    const text = secret ? "?" : `${q.len} m`;
    ctx.font = `800 ${size}px ${FONT}`;
    const w = ctx.measureText(text).width + size;
    const h = size * 1.6;
    const mx = px(g, q.x + (q.dx * q.len) / 2);
    const my = py(g, q.y + (q.dy * q.len) / 2);
    const grip = canEdit(s) && s.tool === "pull" ? (g.small ? 4 : 8) : 0; // keep clear of the grips
    const off = (q.dx ? h * 0.62 : w * 0.62) + grip + (birds ? g.cell * (q.ny < 0 ? 0.42 : q.nx ? 0.2 : 0) : 0);
    // the far fence stands up, so labels beyond it move higher
    const spots = [
      [mx + q.nx * off, my + q.ny * off - (q.ny < 0 ? g.H : 0)],
      [mx - q.nx * off, my - q.ny * off - (q.ny > 0 ? g.H * 0.9 : 0)],
      [mx, my - g.H * 0.4],
    ];
    const at = spots.find(([x, y]) => free(x, y, w, h));
    if (!at) continue;
    taken.push({ x: at[0], y: at[1], w, h });
    const flash = secret && s._blink?.id === "hidden" && Math.sin(s._blink.t * 9) > 0;
    pill(ctx, text, at[0], at[1], { size: size * (flash ? 1.25 : 1), color: secret ? "#fff" : FENCE, bg: secret ? (flash ? RED : "#7a4bd0") : undefined, edge: secret ? "#fff" : "#e6b98c" });
  }
}

const countingOf = s => s._count ?? (s._trail?.kind === "_count" ? { ...s._trail, f: 1e9 } : null);
function drawPen(ctx, s, g, pen) {
  const ground = groundOf(s);
  const spot = blockSpot(s);
  const lifted = s._piece && spot && !roundNow(s).on;
  for (let y = 0; y < ROWS; y++) for (let x = 0; x < COLS; x++) {
    const k = s._tile[`${x},${y}`] ?? 0;
    if (k <= 0) continue;
    if (lifted && x >= spot.x && x < spot.x + spot.w && y >= spot.y && y < spot.y + spot.h) continue;
    drawTile(ctx, g, ground, x, y, easeOut(k), [x, y]);
  }
  // rectangles the pen can be cut into, or those being counted
  const counting = countingOf(s);
  if ((s.showSplit || counting) && info(pen).rects.length > 1 && !s._band) {
    const tint = ["rgba(255,214,64,.42)", "rgba(80,150,255,.36)", "rgba(255,120,170,.38)", "rgba(150,110,240,.36)", "rgba(255,150,60,.4)", "rgba(60,200,190,.4)"];
    info(pen).rects.forEach((r, i) => {
      ctx.fillStyle = tint[i % tint.length]; ctx.fillRect(px(g, r.x), py(g, r.y), r.w * g.cell, r.h * g.cell);
      ctx.strokeStyle = "rgba(255,255,255,.95)"; ctx.lineWidth = g.small ? 1.5 : 2.5; ctx.setLineDash([6, 4]); ctx.strokeRect(px(g, r.x) + 1.5, py(g, r.y) + 1.5, r.w * g.cell - 3, r.h * g.cell - 3); ctx.setLineDash([]);
    });
  }
  if (s._blink) {
    const on = Math.sin(s._blink.t * 9) > -0.2;
    const box = info(pen).box;
    if (on && (s._blink.id === "border" || s._blink.id === "box")) for (let y = box.y; y < box.y + box.h; y++) for (let x = box.x; x < box.x + box.w; x++) {
      const isIn = has(pen, x, y);
      const edge = isIn && !(has(pen, x - 1, y) && has(pen, x + 1, y) && has(pen, x, y - 1) && has(pen, x, y + 1));
      if (s._blink.id === "border" ? edge : !isIn) { ctx.fillStyle = "rgba(230,50,40,.42)"; ctx.fillRect(px(g, x) + 2, py(g, y) + 2, g.cell - 4, g.cell - 4); }
    }
  }
  if (spot && !lifted) { // where the block goes out, or comes in
    const b = blockOf(s);
    const glow = 0.5 + 0.5 * Math.sin(s._t * 4);
    ctx.fillStyle = roundNow(s).on ? "rgba(90,170,60,.25)" : `rgba(255,255,255,${0.16 + 0.14 * glow})`;
    ctx.fillRect(px(g, b.x), py(g, b.y), b.w * g.cell, b.h * g.cell);
  }
}

/** Numbers on the squares, printed over fence and animals so that every one can be read. */
function drawNumbers(ctx, s, g, pen) {
  const counting = countingOf(s);
  const num = (x, y, n, on) => {
    if (on) { ctx.fillStyle = "rgba(255,255,255,.55)"; rr(ctx, px(g, x) + 2, py(g, y) + 2, g.cell - 4, g.cell - 4, g.cell * 0.16); ctx.fill(); }
    txt(ctx, String(n), px(g, x + 0.5), py(g, y + 0.5) + 1, { size: g.cell * 0.4, weight: 800, color: groundOf(s) === "grass" ? (on ? "#1c5c1e" : "rgba(20,70,20,.8)") : groundOf(s) === "water" ? "#0d3d66" : "#5c1f0e", align: "center" });
  };
  if (counting) counting.list.forEach((c, i) => { if (i < counting.f) num(c.x, c.y, i + 1, true); });
  else if (s.showCount && !s._band && known(s).grass) info(pen).cells.forEach(([x, y], i) => num(x, y, i + 1, false));
}

/** The loose block of turf of the guessing game: waiting, flying or in the learner's hand. */
function drawBlock(ctx, s, g) {
  if (s.mode !== "guess") return;
  const b = blockOf(s);
  const on = roundNow(s).on;
  const home = on ? parkOf(s) : s.cut ? parkOf(s) : null;
  let at = on && s.cut ? null : home;
  if (s._piece) at = s._piece;
  else if (s._fly && !(on && s.cut)) {
    const e = easeOut(s._fly.t);
    const to = home ?? { x: b.x, y: b.y };
    at = { x: s._fly.from.x + (to.x - s._fly.from.x) * e, y: s._fly.from.y + (to.y - s._fly.from.y) * e };
  }
  if (!s.cut) { // scissors along the dashed line, or the empty place to fill
    ctx.setLineDash([g.cell * 0.17, g.cell * 0.12]); ctx.lineDashOffset = -s._t * 8;
    ctx.strokeStyle = on ? GRASS : "#fff"; ctx.lineWidth = g.small ? 2.5 : 4;
    ctx.strokeRect(px(g, b.x) + 2, py(g, b.y) + 2, b.w * g.cell - 4, b.h * g.cell - 4);
    ctx.setLineDash([]);
  }
  if (!at) return;
  const held = !!s._piece;
  const lift = held ? g.cell * 0.12 : 0;
  ctx.fillStyle = "rgba(70,40,10,.3)"; rr(ctx, px(g, at.x) + 3 + lift, py(g, at.y) + 5 + lift * 1.6, b.w * g.cell, b.h * g.cell, 5); ctx.fill();
  ctx.save(); ctx.translate(0, -lift);
  ctx.fillStyle = "#7a4a24"; rr(ctx, px(g, at.x), py(g, at.y) + 4, b.w * g.cell, b.h * g.cell, 4); ctx.fill();
  for (let y = 0; y < b.h; y++) for (let x = 0; x < b.w; x++) drawTile(ctx, g, "grass", at.x + x, at.y + y, 1, [b.x + x, b.y + y]);
  if (s.cut || on || held) pill(ctx, `${b.w * b.h} m² cỏ`, px(g, at.x + b.w / 2), py(g, at.y + b.h / 2), { size: g.small ? (b.w > 1 ? 10.5 : 8) : b.w > 1 ? 15 : 12.5, color: GRASS, edge: "#a9d49b" });
  ctx.restore();
}
function drawHand(ctx, x, y, k) {
  ctx.save(); ctx.translate(x, y); ctx.scale(k, k); ctx.rotate(-0.25);
  ctx.fillStyle = "#fff"; ctx.strokeStyle = "#4a2d1a"; ctx.lineWidth = 2.2; ctx.lineJoin = "round";
  ctx.beginPath(); ctx.moveTo(-4, 2); ctx.arc(0, 0, 4.4, Math.PI, 0); ctx.lineTo(4.4, 12); ctx.quadraticCurveTo(17, 13, 17, 19); ctx.quadraticCurveTo(17, 32, 8, 34); ctx.lineTo(-3, 34); ctx.quadraticCurveTo(-11, 28, -14, 20); ctx.quadraticCurveTo(-10, 15, -4.4, 20); ctx.closePath();
  ctx.fill(); ctx.stroke(); ctx.restore();
}

/** Knobs on the corners and grips on the sides while the fence can be pulled. */
function drawHandles(ctx, s, g, pen) {
  if (!canEdit(s) || s.tool !== "pull" || s._walk || s._count || s._trail?.kind === "_walk") return;
  const all = info(pen).sides;
  const r = g.small ? 6 : 9.5;
  const beat = 1 + 0.12 * Math.sin(s._t * 4);
  all.forEach((q, i) => {
    if (q.len >= (g.small ? 3 : 2)) {
      const near = s._near?.side === i || s._grab?.side === i;
      const x = px(g, q.x + (q.dx * q.len) / 2 + (q.dx ? 0.0 : 0));
      const y = py(g, q.y + (q.dy * q.len) / 2) - (q.dx ? g.H * 0.45 : 0);
      ctx.save(); ctx.translate(x, y); if (q.dx) ctx.rotate(Math.PI / 2);
      const k = near ? 1.25 : 1;
      ctx.fillStyle = "rgba(60,30,10,.3)"; rr(ctx, -r * 1.25 * k + 1, -r * 0.8 * k + 2, r * 2.5 * k, r * 1.6 * k, r); ctx.fill();
      ctx.fillStyle = near ? "#ffd23e" : "#fff3d2"; rr(ctx, -r * 1.25 * k, -r * 0.8 * k, r * 2.5 * k, r * 1.6 * k, r); ctx.fill(); ctx.strokeStyle = FENCE; ctx.lineWidth = 1.5; ctx.stroke();
      for (const d of [-1, 1]) line(ctx, FENCE, 1.8, d * r * 0.35, -r * 0.36, d * r * 0.8, 0, d * r * 0.35, r * 0.36);
      ctx.restore();
    }
  });
  all.forEach((q, i) => {
    const near = s._near?.corner === i || s._grab?.corner === i;
    const [x, y] = [px(g, q.x), py(g, q.y) - g.H * 0.45];
    const k = r * (near ? 1.35 : beat);
    ctx.fillStyle = "rgba(60,30,10,.3)"; oval(ctx, x + 1, y + 2.5, k);
    ctx.fillStyle = near ? "#ff8a1f" : "#ffc52e"; oval(ctx, x, y, k); ctx.strokeStyle = "#fff"; ctx.lineWidth = g.small ? 1.6 : 2.4; ctx.stroke();
    ctx.fillStyle = "rgba(255,255,255,.7)"; oval(ctx, x - k * 0.3, y - k * 0.35, k * 0.28);
  });
}

/** The snail outside the fence: it rests at the near left corner and counts metres on its way round. */
function snailAt(s, g, pen) {
  const list = info(pen).pieces;
  const f = s._walk ? Math.min(s._walk.f, list.length - 0.001) : 0;
  const q = list[Math.floor(f)];
  const k = f - Math.floor(f);
  const off = 0.34;
  const x = q.x + q.dx * k + q.dy * off;
  const y = q.y + q.dy * k - q.dx * off;
  return s._walk ? { x, y, face: q.dx ? q.dx : q.dy > 0 ? -1 : 1 } : { x: q.x - 0.42, y: q.y + 0.18, face: 1 };
}
function drawWalk(ctx, s, g, pen) {
  const f = s._walk ? s._walk.f : s._trail?.kind === "_walk" ? 1e9 : -1;
  if (f < 0) return;
  const r = g.small ? 6.5 : 11.5;
  info(pen).pieces.forEach((q, i) => {
    if (i + 0.6 > f) return;
    const [x, y] = [px(g, q.x + q.dx / 2), py(g, q.y + q.dy / 2) - g.H * 0.45];
    ctx.fillStyle = "#fff"; oval(ctx, x, y, r + 1.5); ctx.fillStyle = FENCE; oval(ctx, x, y, r);
    txt(ctx, String(i + 1), x, y + 0.5, { size: r * 1.15, weight: 800, color: "#fff", align: "center" });
  });
}

function drawWoodSign(ctx, x, y, w, h, on, hover, r = 9) {
  ctx.fillStyle = "rgba(60,20,8,.4)"; rr(ctx, x, y + 3, w, h, r); ctx.fill();
  ctx.fillStyle = on ? "#fff6dd" : hover ? "#f7d9a4" : "#efc584"; rr(ctx, x, y, w, h, r); ctx.fill();
  ctx.strokeStyle = on ? "#ffb21e" : "#a5682f"; ctx.lineWidth = on ? 3 : 1.5; ctx.stroke();
}

function glyph(ctx, kind, x, y, r, color) {
  const w = Math.max(1.8, r * 0.2);
  if (kind === "shorter" || kind === "longer") {
    const d = kind === "longer" ? 1 : -1;
    for (const k of [-1, 1]) {
      const [a, b] = d > 0 ? [k * r * 0.2, k * r * 1.15] : [k * r * 1.2, k * r * 0.28];
      line(ctx, color, w, x + a, y, x + b, y);
      const back = Math.sign(a - b) * r * 0.36;
      line(ctx, color, w, x + b + back, y - r * 0.36, x + b, y, x + b + back, y + r * 0.36);
    }
  } else if (kind === "same") { line(ctx, color, w * 1.2, x - r * 0.65, y - r * 0.28, x + r * 0.65, y - r * 0.28); line(ctx, color, w * 1.2, x - r * 0.65, y + r * 0.28, x + r * 0.65, y + r * 0.28); }
  else if (kind === "next") line(ctx, color, w * 1.2, x - r * 0.3, y - r * 0.5, x + r * 0.3, y, x - r * 0.3, y + r * 0.5);
  else if (kind === "pull") { line(ctx, color, w, x - r * 0.9, y, x + r * 0.9, y); line(ctx, color, w, x, y - r * 0.9, x, y + r * 0.9); for (const [a, b] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) line(ctx, color, w, x + a * r * 0.6 - b * r * 0.3, y + b * r * 0.6 - a * r * 0.3, x + a * r * 0.95, y + b * r * 0.95, x + a * r * 0.6 + b * r * 0.3, y + b * r * 0.6 + a * r * 0.3); }
  else if (kind === "tiles" || kind === "split") {
    ctx.fillStyle = kind === "tiles" ? "#7cc653" : "#ffd640"; ctx.fillRect(x - r * 0.8, y - r * 0.8, r * 0.75, r * 1.6); ctx.fillStyle = kind === "tiles" ? "#7cc653" : "#6ea8ff"; ctx.fillRect(x + r * 0.05, y + r * 0.05, r * 0.75, r * 0.75);
    if (kind === "tiles") { ctx.setLineDash([2, 2]); ctx.strokeStyle = color; ctx.lineWidth = 1.4; ctx.strokeRect(x + r * 0.08, y - r * 0.78, r * 0.7, r * 0.7); ctx.setLineDash([]); }
  } else { line(ctx, color, w, x - r * 0.6, y - r * 0.8, x + r * 0.6, y - r * 0.8, x + r * 0.6, y + r * 0.8, x - r * 0.6, y + r * 0.8); line(ctx, color, w, x - r * 1.1, y, x + r * 0.1, y); line(ctx, color, w, x - r * 0.25, y - r * 0.35, x + r * 0.12, y, x - r * 0.25, y + r * 0.35); }
}

/** Fence board: a length in metres, unrolled as a row of pieces. Grass board: a number of squares. */
function drawBoard(ctx, s, g, b, pen) {
  const fence = b.what === "fence";
  const m = info(pen).m;
  const see = known(s)[b.what];
  const color = fence ? FENCE : GRASS;
  const wish = CHALLENGES[wishOf(s)];
  const open = asking(s) === b.what;
  ctx.fillStyle = "rgba(50,20,5,.4)"; rr(ctx, b.x, b.y + 3, b.w, b.h, 10); ctx.fill();
  ctx.fillStyle = s._over === b.id ? "#fffdf4" : fence ? "#fff1dc" : "#eef9e3"; rr(ctx, b.x, b.y, b.w, b.h, 10); ctx.fill();
  ctx.strokeStyle = open ? "#ffb21e" : color; ctx.lineWidth = open ? 3.5 : 2; ctx.stroke();
  let value = see ? `${fence ? m.perimeter : m.area} ${fence ? "m" : "m²"}` : fence ? "? m" : "? m²";
  if (s._walk && fence) value = `${Math.min(s._walk.n, Math.floor(s._walk.f))} m`;
  if (s._count && !fence) value = `${Math.min(s._count.n, Math.floor(s._count.f))} m²`;
  const inner = { grass: ["Cỏ", "Cỏ (diện tích)"], water: ["Ao", "Mặt ao (diện tích)"], brick: ["Gạch", "Nền gạch (diện tích)"] }[groundOf(s)];
  const need = fence ? wish.perimeter : wish.area;
  const word = fence && s.mode === "rabbit" ? "có" : "cần";
  const bad = need !== undefined && (fence && s.mode === "rabbit" ? m.perimeter > need : (fence ? m.perimeter : m.area) !== need);
  const math = see && s.showMath && !s._walk && !s._count;
  const sum = fence ? fenceSum(pen) : areaSum(pen);
  const busy = fence ? s._walk : s._count;
  const icon = (x, y, k) => {
    if (fence) animal(ctx, "snail", x, y, k, s._t, { shadow: false });
    else { const c = k * 0.32; [[0, 0], [1, 0], [0, 1], [1, 1]].forEach(([i, j]) => { ctx.drawImage(layer(`tile-${groundOf(s)}-${(i + j) % 2}-${g.cell}`, g.cell, g.cell, q => paintTile(q, groundOf(s), (i + j) % 2, g.cell)), x - c + i * c, y - c * 2 + j * c, c - 1, c - 1); }); }
  };
  if (g.small) {
    icon(b.x + 14, b.y + 20, fence ? 21 : 24);
    txt(ctx, fence ? "Rào" : inner[0], b.x + 27, b.y + 11, { size: 11, weight: 700, color, max: b.w - 30 });
    txt(ctx, value, b.x + b.w / 2, b.y + 28, { size: 18, weight: 800, color: bad ? RED : INK, align: "center", max: b.w - 8 });
    const under = busy ? "đang đếm…" : need !== undefined ? `${word} ${need} ${fence ? "m" : "m²"}` : math && sum.length < 24 ? sum.split(" = ")[0] : see ? "chạm để đếm" : open ? "em tính nhé!" : "";
    txt(ctx, under, b.x + b.w / 2, b.y + 46, { size: 9.5, weight: 700, color: need !== undefined ? (bad ? RED : GRASS) : "#7a5638", align: "center", max: b.w - 8 });
    return;
  }
  icon(b.x + 32, b.y + 46, fence ? 46 : 58);
  txt(ctx, `${fence ? "Rào (chu vi)" : inner[1]}${need === undefined ? "" : `, ${word} ${need} ${fence ? "m" : "m²"}`}`, b.x + 66, b.y + 16, { size: 13.5, weight: 700, color, max: b.w - 74 });
  txt(ctx, value, b.x + 66, b.y + 41, { size: 25, weight: 800, color: bad ? RED : INK });
  // the same quantity as things to look at: a row of 1 m pieces, or a heap of squares
  const n = !see && !busy ? 0 : busy ? Math.min(busy.n, Math.floor(busy.f)) : fence ? m.perimeter : m.area;
  const [bx, by, bw] = [b.x + 10, b.y + 62, b.w - 20];
  if (fence) {
    const u = Math.min(9, bw / Math.max(1, n));
    for (let i = 0; i < n; i++) { ctx.fillStyle = PAINT[s.fence].rail[i % 2]; ctx.fillRect(bx + i * u, by + 1, u - 0.6, 3); ctx.fillStyle = PAINT[s.fence].post; ctx.fillRect(bx + i * u, by - 3, 1.6, 9); }
  } else {
    const row = 10; // rows of ten, so that a heap never looks like a length
    const u = Math.min(7.6, 47 / Math.ceil(n / row));
    for (let i = 0; i < n; i++) { ctx.fillStyle = { grass: ["#5fae3a", "#83cc57"], water: ["#4fb0e2", "#7accf2"], brick: ["#cd6b4f", "#e08a68"] }[groundOf(s)][(i + Math.floor(i / row)) % 2]; ctx.fillRect(b.x + b.w - 10 - row * u + (i % row) * u, b.y + 27 + Math.floor(i / row) * u, u - 1, u - 1); }
  }
  txt(ctx, math ? sum : busy ? "đang đếm…" : see ? (fence ? "Chạm: ốc sên đi một vòng, đếm mét" : "Chạm: đếm từng ô 1 m²") : open ? "Em tính xem!" : "", b.x + 10, b.y + b.h - 10, { size: 12.5, weight: math ? 800 : 600, color: math ? color : "#7a5638", max: b.w - 20 });
}

function drawPush(ctx, s, g, b) {
  const over = s._over === b.id && !b.off;
  const down = s._down === b.id;
  const beg = s._ask > 0 && b.guess ? Math.sin(s._t * 22) * 2 : 0;
  ctx.save(); ctx.translate(beg, down ? 2 : 0);
  if (b.off) ctx.globalAlpha = 0.45;
  ctx.fillStyle = b.main ? "#b5520a" : "#a5682f"; rr(ctx, b.x, b.y + 4, b.w, b.h, 12); ctx.fill();
  const fill = ctx.createLinearGradient(0, b.y, 0, b.y + b.h);
  if (b.main) { fill.addColorStop(0, over ? "#ffb347" : "#ffa52b"); fill.addColorStop(1, "#f28212"); }
  else if (b.on) { fill.addColorStop(0, "#fff3b8"); fill.addColorStop(1, "#ffd95a"); }
  else { fill.addColorStop(0, "#ffffff"); fill.addColorStop(1, over ? "#fff1cf" : "#fdf3df"); }
  ctx.fillStyle = fill; rr(ctx, b.x, b.y, b.w, b.h, 12); ctx.fill();
  ctx.strokeStyle = b.main ? "#d76a08" : b.on ? "#e59a00" : "#d9a566"; ctx.lineWidth = b.on ? 3 : 1.5; ctx.stroke();
  const color = b.main ? "#fff" : INK;
  const cx = b.x + b.w / 2;
  if (b.answer) txt(ctx, b.text, cx, b.y + b.h / 2 + 1, { size: g.small ? 14 : 20, weight: 800, color, align: "center", max: b.w - 6 });
  else if (b.w > 170) { // icon beside the words
    glyph(ctx, b.glyph, b.x + 34, b.y + b.h / 2, 15, color);
    txt(ctx, b.text, b.x + 60, b.y + b.h / 2 + 1, { size: 20, weight: 800, color, max: b.w - 70 });
  } else {
    glyph(ctx, b.glyph, cx, b.y + b.h * 0.34, g.small ? 9 : 14, color);
    txt(ctx, b.text, cx, b.y + b.h * 0.76, { size: g.small ? 12.5 : 16, weight: 800, color, align: "center", max: b.w - 6 });
  }
  if (b.off) line(ctx, RED, 3, b.x + 10, b.y + b.h - 10, b.x + b.w - 10, b.y + 10);
  ctx.restore();
}

function star(ctx, x, y, r) {
  ctx.beginPath(); for (let i = 0; i < 10; i++) { const a = -Math.PI / 2 + (i * Math.PI) / 5; ctx.lineTo(x + Math.cos(a) * r * (i % 2 ? 0.45 : 1), y + Math.sin(a) * r * (i % 2 ? 0.45 : 1)); }
  ctx.closePath(); ctx.fillStyle = "#ffc52e"; ctx.fill(); ctx.strokeStyle = "#b87700"; ctx.lineWidth = 1.2; ctx.stroke();
}

/** Small pictures of the pens seen so far, at the end of the speech bubble. */
function cards(s) {
  if (s.mode === "guess") return ROUNDS.map((r, i) => {
    const seen = s._won?.[`guess-${i + 1}`] || (s.cut && s.round === i + 1 && !s._secret);
    return { pen: seen ? roundAfter(i + 1) : null, text: seen ? `${measure(roundAfter(i + 1)).perimeter} m` : "?", on: s.round === i + 1, done: !!s._won?.[`guess-${i + 1}`] };
  });
  if (s.mode === "order") return ORDERS.map((o, i) => ({ pen: o.pen, text: s._won?.[`order-${i + 1}`] ? "xong" : `${i + 1}`, on: s.orderNo === i + 1, done: !!s._won?.[`order-${i + 1}`] }));
  const wish = CHALLENGES[wishOf(s)];
  if (!wish.optimize) return [];
  const now = measure(s.pen);
  return s._log.slice(-5).map(l => ({ pen: l.pen, text: wish.area ? `${l.m.perimeter} m` : `${l.m.area} m²`, on: now.rect && now.w === l.m.w && now.h === l.m.h }));
}

const THREE = `Cùng cắt 4 m² cỏ mà rào lúc ${[1, 2, 3].map(n => `${measure(roundAfter(n)).perimeter} m`).join(", lúc ")}!`;
function hintOf(s) {
  if (s.mode === "guess") return s.guess === "none" ? (s.round === 4 ? THREE : "Chọn câu trả lời ở dưới trước đã.") : `Em đoán: ${GUESS_TEXT[s.guess].toLowerCase()}. Giờ kéo mảnh cỏ ${roundNow(s).on ? "vào chỗ viền đứt" : "ra ngoài"} xem!`;
  if (s.mode === "order") return asking(s) === "fence" ? "Cạnh có dấu ? thì em tự tìm ra nhé." : "Mỗi ô vuông là 1 m².";
  if (s.mode === "chick") return s.tool === "tiles" ? "Chạm một ô để thêm hoặc bớt cỏ. Thử bớt một ô ở góc xem!" : "Kéo góc hoặc cạnh của hàng rào.";
  if (s.mode === "free") return s.tool === "tiles" ? "Chạm hoặc kéo qua các ô để thêm, bớt." : "Kéo góc hoặc cạnh của hàng rào. Mỗi ô là 1 m².";
  return `Kéo góc hoặc cạnh của rào. Ưng rồi thì ${s.mode === "rabbit" ? "mời thỏ vào" : "mời vịt xuống ao"}.`;
}
function askOf(s) {
  if (s.mode === "guess") return s.cut && s.round === 3 && !s._secret ? THREE : `${s.round}. ${roundNow(s).ask}`;
  if (s.mode === "order") return asking(s) === "grass" ? `Chuồng ${ORDERS[s.orderNo - 1].name} này cần mấy mét vuông cỏ?` : asking(s) === "fence" ? `Chuồng ${ORDERS[s.orderNo - 1].name} này cần mua mấy mét rào?` : `Đo xong chuồng ${ORDERS[s.orderNo - 1].name}!`;
  return s.mode === "free" ? "Nông trại của em, em muốn làm chuồng thế nào?" : wishText(wishOf(s));
}

function drawStrip(ctx, s, g, pen) {
  const y = g.small ? 33 : 62;
  const h = g.small ? 41 : 76;
  const pad = g.small ? 4 : 12;
  const wide = Math.min(g.w - 2 * pad, 1040);
  const x = (g.w - wide) / 2;
  ctx.fillStyle = "rgba(60,20,8,.4)"; rr(ctx, x, y + 3, wide, h, 14); ctx.fill();
  ctx.fillStyle = "#fffaf0"; rr(ctx, x, y, wide, h, 14); ctx.fill();
  const face = g.small ? 34 : 66;
  ctx.fillStyle = "#cfeeb4"; oval(ctx, x + face * 0.62, y + h / 2, face / 2);
  ctx.save(); ctx.beginPath(); ctx.arc(x + face * 0.62, y + h / 2, face / 2, 0, TAU); ctx.clip();
  const shake = s._shake > 0 ? Math.sin(s._t * 40) * 3 : 0;
  animal(ctx, hostOf(s), x + face * 0.62 + shake, y + h / 2 + face * 0.42, face * (hostOf(s) === "rabbit" ? 0.8 : 0.95), s._t, { shadow: false, hop: s._party ? s._t * 9 : 0 });
  ctx.restore();
  const tx = x + face * 1.24 + (g.small ? 3 : 8);
  const list = g.small ? [] : cards(s);
  const cw = 52;
  const left = !g.small && s.mode === "chick" ? Math.max(0, CHALLENGES[s.chickWish].perimeter - info(pen).m.perimeter) : 0;
  const right = list.length ? list.length * (cw + 5) + 14 : s.mode === "chick" && !g.small ? 250 : 10;
  const tw = wide - (tx - x) - right;
  const color = { good: "#1c7a33", warn: "#b4371d", info: "#1b57b0" }[s._tone] ?? "#5c4030";
  const msg = s._msg || "";
  if (g.small) {
    if (msg || (s.mode === "guess" && s.guess !== "none")) block(ctx, msg || hintOf(s), tx, y + h / 2, tw, h - 4, { size: 12.5, weight: 700, color: msg ? color : INK });
    else {
      block(ctx, askOf(s), tx, y + 12.5, tw, 21, { size: 12.5, weight: 800 });
      txt(ctx, hintOf(s), tx, y + 31.5, { size: 10.5, weight: 500, color: "#6b4c36", max: tw });
    }
  } else {
    txt(ctx, askOf(s), tx, y + 20, { size: 18, weight: 800, max: tw });
    block(ctx, msg || hintOf(s), tx, y + 50, tw, 42, { size: 15.5, weight: msg ? 700 : 500, color: msg ? color : "#6b4c36" });
  }
  if (left) { // chicks that have no place on the fence yet
    const n = Math.min(left, 16);
    for (let i = 0; i < n; i++) animal(ctx, "chick", x + wide - 30 - (i % 8) * 27, y + (n > 8 ? 32 : 40) + Math.floor(i / 8) * 25, 27, s._t * 1.3 + i, { shadow: false, hop: i % 3 === 0 ? s._t * 3 + i : 0 });
    txt(ctx, `${left} chú chưa có chỗ đậu`, x + wide - 18, y + h - 11, { size: 13, weight: 700, color: RED, align: "right" });
  }
  list.forEach((c, i) => {
    const bx = x + wide - 12 - (list.length - i) * (cw + 5) + 5;
    ctx.fillStyle = c.on ? "#ffe9ae" : "#f3e6cc"; rr(ctx, bx, y + 7, cw, h - 14, 8); ctx.fill();
    ctx.strokeStyle = c.on ? "#f0a516" : "#dcc49a"; ctx.lineWidth = c.on ? 2.2 : 1.2; ctx.stroke();
    if (c.pen) {
      const box = bounds(c.pen);
      const u = Math.min((cw - 10) / Math.max(box.w, 7), 30 / Math.max(box.h, 5));
      ctx.fillStyle = s.mode === "duck" ? "#5bb9e8" : "#7cc653";
      for (const [cx, cy] of cellsOf(c.pen)) ctx.fillRect(bx + cw / 2 + (cx - box.x - box.w / 2) * u, y + 26 + (cy - box.y - box.h / 2) * u, u - 0.5, u - 0.5);
    }
    txt(ctx, c.text, bx + cw / 2, c.pen ? y + h - 16 : y + h / 2, { size: c.pen ? 13 : 20, weight: 800, color: c.pen ? INK : "#b99a6a", align: "center", max: cw - 4 });
    if (c.done) star(ctx, bx + cw - 6, y + 10, 8);
  });
}

function drawTab(ctx, s, g, b) {
  const on = s.mode === b.mode;
  drawWoodSign(ctx, b.x, b.y, b.w, b.h, on, s._over === b.id, g.small ? 7 : 11);
  const k = g.small ? 21 : 36;
  const full = MODE_NAME[b.mode][g.small || b.w < 118 ? 0 : 1];
  const icon = HOST[b.mode];
  const cx = b.x + (g.small ? 13 : 24);
  const base = b.y + b.h - (g.small ? 4 : 7);
  if (b.mode === "guess") txt(ctx, "?", cx, b.y + b.h / 2 + 1, { size: k * 0.95, weight: 800, color: RED, align: "center" });
  else if (b.mode === "order") { ctx.save(); ctx.translate(cx, b.y + b.h / 2); ctx.rotate(-0.4); ctx.fillStyle = "#ffd23e"; rr(ctx, -k * 0.5, -k * 0.2, k, k * 0.4, 2); ctx.fill(); ctx.strokeStyle = "#8a5a10"; ctx.lineWidth = 1.2; ctx.stroke(); for (let i = -3; i <= 3; i++) line(ctx, "#8a5a10", 1.1, i * k * 0.13, -k * 0.18, i * k * 0.13, i % 2 ? -k * 0.06 : k * 0.02); ctx.restore(); }
  else if (b.mode === "free") glyph(ctx, "tiles", cx, b.y + b.h / 2, k * 0.42, INK);
  else animal(ctx, icon, cx, base, k * (icon === "rabbit" ? 0.95 : 1), 0, { shadow: false });
  const tx = b.x + (g.small ? 25 : 46);
  txt(ctx, full, tx, b.y + b.h / 2 + 1, { size: g.small ? 11.5 : 14.5, weight: 800, color: on ? INK : "#5d3818", max: b.x + b.w - tx - 4 });
  if (s._won?.[b.mode]) star(ctx, b.x + b.w - (g.small ? 5 : 9), b.y + (g.small ? 4 : 7), g.small ? 6 : 10);
}

function draw(ctx, s, view) {
  wake(s);
  const g = geo(view);
  const { cell } = g;
  ctx.drawImage(layer(`yard-${g.w}x${g.h}`, g.w, g.h, q => paintYard(q, g)), 0, 0, g.w, g.h);
  const got = s._band ? previewOf(s) : null;
  const pen = got ? got.pen : s.pen;
  drawPen(ctx, s, g, pen);

  // fence, animals and perching chicks, far to near
  const parts = fenceParts(ctx, s, g, pen);
  const faint = countingOf(s) || s.showCount ? 0.35 : 1;
  for (const c of s._critters) parts.push({ y: py(g, c.y), draw: () => { ctx.globalAlpha = faint; animal(ctx, hostOf(s), px(g, c.x), py(g, c.y), cell * 0.92, s._t + c.i, { face: c.face, hop: c.hop + (s._party?.big ? s._t * 8 + c.i : 0), swim: groundOf(s) === "water" && has(pen, Math.floor(c.x), Math.floor(c.y)) }); ctx.globalAlpha = 1; } });
  if (s.mode === "chick") {
    const birds = CHALLENGES[s.chickWish].perimeter;
    info(pen).pieces.forEach((q, i) => {
      if (i >= birds) return;
      const hop = s._party ? s._t * 8 + i : 0;
      parts.push({ y: py(g, Math.max(q.y, q.y + q.dy)) + 0.5, draw: () => animal(ctx, "chick", px(g, q.x + q.dx / 2), py(g, q.y + q.dy / 2) - g.H * 0.8, cell * 0.62, s._t + i * 1.7, { shadow: false, hop }) });
    });
  }
  parts.sort((a, b) => a.y - b.y).forEach(q => q.draw());
  drawNumbers(ctx, s, g, pen);
  drawHandles(ctx, s, g, pen);
  if (s.showSides && !s._walk && s._trail?.kind !== "_walk" && !s._slide) drawSides(ctx, s, g, pen);
  drawBlock(ctx, s, g);
  drawWalk(ctx, s, g, pen);
  if (!s._grab && !s._band) { const q = snailAt(s, g, pen); animal(ctx, "snail", clamp(px(g, q.x), g.small ? 13 : 24, g.w - 13), py(g, q.y), g.small ? 24 : 42, s._t, { face: q.face, hop: 0 }); }

  // squares under the finger, or picked in the panel
  const mark = s._band ? bandRect(s._band) : s._cursor > 0 && canTile(s) ? { x: s.col - 1, y: s.row - 1, w: 1, h: 1 } : s._cell ? { ...s._cell, w: 1, h: 1 } : null;
  if (mark) {
    const bad = got && got.why;
    if (bad) { ctx.fillStyle = "rgba(230,50,40,.35)"; ctx.fillRect(px(g, mark.x), py(g, mark.y), mark.w * cell, mark.h * cell); }
    ctx.strokeStyle = bad ? RED : "#fff"; ctx.lineWidth = g.small ? 3 : 4; rr(ctx, px(g, mark.x) + 1, py(g, mark.y) + 1, mark.w * cell - 2, mark.h * cell - 2, 5); ctx.stroke();
    ctx.strokeStyle = INK; ctx.lineWidth = 1; ctx.stroke();
  }
  if (s.mode === "guess" && !s.cut && s.guess !== "none" && !s._piece && !s._fly) { // show how: a hand pulls the block
    const spot = blockSpot(s);
    const b = blockOf(s);
    const to = roundNow(s).on ? b : parkOf(s);
    const k = easeOut(clamp(((s._t * 0.55) % 1) * 1.3, 0, 1));
    drawHand(ctx, px(g, spot.x + b.w / 2 + (to.x - spot.x) * k), py(g, spot.y + b.h / 2 + (to.y - spot.y) * k), g.small ? 0.75 : 1.2);
  }

  if (s._party) {
    const t = s._party.t;
    for (let i = 0; i < (s._party.big ? 60 : 22); i++) {
      ctx.save(); ctx.globalAlpha = clamp(3.2 - t, 0, 1); ctx.fillStyle = ["#ff6b81", "#ffd23e", "#5ec8f2", "#8bd160", "#ff9a3c"][i % 5];
      ctx.translate(rnd(i, 1) * g.w + Math.sin(t * 3 + i) * 12, g.roof - 20 + (t * (0.3 + rnd(i, 2) * 0.35) - rnd(i, 3) * 0.2) * g.h); ctx.rotate(t * 4 + i);
      const r = g.small ? 4 : 7; oval(ctx, 0, 0, r, r * 0.5); ctx.restore();
    }
  }

  // roof and bench again where flying things may have crossed them
  const list = buttons(s, g);
  for (const b of list) if (b.kind === "tab") drawTab(ctx, s, g, b);
  if (s._band) { const was = s._msg; const tone = s._tone; tell(s, got.why ? REASONS[got.why] : changeText(s.pen, pen, groundOf(s)), got.why ? "warn" : "info"); drawStrip(ctx, s, g, pen); tell(s, was, tone); } else drawStrip(ctx, s, g, pen);
  for (const b of list) if (b.kind === "board") drawBoard(ctx, s, g, b, pen); else if (b.kind === "push") drawPush(ctx, s, g, b);
  ctx.fillStyle = "rgba(255,246,224,.9)"; ctx.fillRect(0, g.h - g.foot, g.w, g.foot);
  txt(ctx, "Mỗi ô vuông có cạnh 1 m, diện tích 1 m². Con vật và hàng rào vẽ không theo tỉ lệ.", g.w / 2, g.h - g.foot / 2 + 0.5, { size: g.small ? 8.5 : 12, weight: 500, color: "#6b4c36", align: "center", max: g.w - 10 });
}

// ---------- the panel ----------
const wishName = id => { const c = CHALLENGES[id]; return c.area && c.perimeter ? `Cỏ ${c.area} m², rào ${c.perimeter} m` : c.area ? `Ao ${c.area} m², rào ngắn nhất` : `${c.perimeter} m rào, nhiều cỏ nhất`; };
const wishSelect = (mode, label) => ({
  type: "select", key: `${mode}Wish`, label, options: TARGETS[mode].map(value => ({ value, label: wishName(value) })),
  visible: s => s.mode === mode, onChange: s => openMode(s, mode),
});
const resized = (s, api) => {
  const before = s.pen;
  const r = resizeTo(before, s.a, s.b);
  setPen(s, r.pen);
  commit(s, api, before, "pull");
  if (r.why) tell(s, REASONS[r.why], "warn");
};

/** Four answer buttons for the open question of an order, for the keyboard. */
function answerButtons(box, api) {
  const head = document.createElement("span");
  const row = document.createElement("div");
  row.style.cssText = "display:grid;grid-template-columns:1fr 1fr;gap:8px";
  box.append(head, row);
  let shown = "";
  return () => {
    const s = api.state;
    const what = asking(s);
    box.hidden = s.mode !== "order" || !what;
    const key = `${s.orderNo}-${what}`;
    if (key !== shown && what) {
      shown = key;
      head.textContent = what === "fence" ? "Cần mua mấy mét rào?" : "Cần mấy mét vuông cỏ?";
      row.replaceChildren(...orderChoices(s.orderNo, what).map(o => {
        const b = document.createElement("button");
        b.type = "button"; b.textContent = `${o.value} ${o.unit}`; b.dataset.id = o.id;
        b.addEventListener("click", () => answer(api.state, api, what, o.id));
        return b;
      }));
    }
    for (const b of row.children) b.disabled = !!s._crossed?.[`${what}-${b.dataset.id}`] || s[`${what}Answer`] === b.dataset.id;
  };
}

mount({
  slug: "dien-tich-chu-vi",
  version: "1.0.0",
  title: "Diện tích và chu vi",
  hint: "Hàng rào đi vòng quanh chuồng: đó là chu vi, đo bằng mét (m). Cỏ phủ kín bên trong: đó là diện tích, đếm bằng mét vuông (m²).",
  initialState,
  sanitize,
  transport: false,
  step,
  draw,
  pointer,
  controls: [
    { type: "select", key: "mode", label: "Trò chơi", options: MODES.map(value => ({ value, label: MODE_NAME[value][1] })), onChange: s => openMode(s, s.mode) },

    { type: "select", key: "guess", label: "Em đoán: hàng rào sẽ thế nào?", options: Object.keys(GUESSES).map(value => ({ value, label: GUESS_TEXT[value] ?? "(chưa đoán)" })), visible: s => s.mode === "guess" && !s.cut, onChange: s => tell(s, "") },
    { type: "button", label: "Cắt hoặc lắp mảnh cỏ rồi xem", primary: true, visible: s => s.mode === "guess" && !s.cut, disabled: s => s.guess === "none", action: (s, api) => doCut(s, api) },
    { type: "button", label: "Câu tiếp", primary: true, visible: s => s.mode === "guess" && s.cut, disabled: s => !!s._busy, action: (s, api) => nextRound(s, api) },

    wishSelect("rabbit", "Thỏ muốn"),
    wishSelect("duck", "Vịt muốn"),
    wishSelect("chick", "Gà muốn"),
    { type: "custom", render: answerButtons },
    { type: "button", label: "Đo chuồng khác", visible: s => s.mode === "order", action: (s, api) => nextOrder(s, api) },

    { type: "stepper", key: "a", label: "Chiều ngang (m)", min: 1, max: COLS, visible: canEdit, onChange: resized },
    { type: "stepper", key: "b", label: "Chiều dọc (m)", min: 1, max: ROWS, visible: canEdit, onChange: resized },
    { type: "button", label: "Mời con vật vào chuồng", primary: true, visible: s => ["rabbit", "duck", "chick"].includes(s.mode), action: (s, api) => invite(s, api) },
    { type: "button", label: "Làm lại chuồng này", visible: canEdit, action: s => openMode(s, s.mode), event: "pen-restarted" },

    { type: "heading", label: "Thêm, bớt từng ô", visible: canTile },
    { type: "select", key: "tool", label: "Khi kéo trên hình", options: [{ value: "pull", label: "Kéo hàng rào" }, { value: "tiles", label: "Thêm, bớt ô" }], visible: canTile },
    { type: "stepper", key: "col", label: "Ô ở cột", min: 1, max: COLS, visible: canTile, onChange: s => { s._cursor = 5; } },
    { type: "stepper", key: "row", label: "Ô ở hàng", min: 1, max: ROWS, visible: canTile, onChange: s => { s._cursor = 5; } },
    { type: "button", label: "Thêm hoặc bớt ô này", visible: canTile, action: (s, api) => { s._cursor = 5; applyBlock(s, api, { x: s.col - 1, y: s.row - 1, w: 1, h: 1 }, !has(s.pen, s.col - 1, s.row - 1)); } },

    { type: "heading", label: "Đếm" },
    { type: "button", label: "Ốc sên đi một vòng, đếm rào", action: (s, api) => askWalk(s, api) },
    { type: "button", label: "Đếm từng ô bên trong", action: (s, api) => askCount(s, api) },
    { type: "checkbox", key: "showSides", label: "Ghi độ dài các cạnh" },
    { type: "checkbox", key: "showCount", label: "Đánh số các ô" },
    { type: "checkbox", key: "showSplit", label: "Chia thành hình chữ nhật" },
    { type: "checkbox", key: "showMath", label: "Hiện phép tính" },

    { type: "heading", label: "Trang trí" },
    { type: "select", key: "fence", label: "Hàng rào", options: Object.entries(FENCES).map(([value, label]) => ({ value, label })) },
    { type: "select", key: "animal", label: "Con vật (Tự do)", options: Object.entries(ANIMALS).map(([value, label]) => ({ value, label })), visible: s => s.mode === "free" },
    { type: "select", key: "ground", label: "Nền chuồng (Tự do)", options: Object.entries(GROUNDS).map(([value, label]) => ({ value, label })), visible: s => s.mode === "free" },
  ],
  readouts: [
    { label: "Rào (chu vi)", value: s => (known(s).fence ? `${measure(s.pen).perimeter} m` : "? m") },
    { label: "Bên trong (diện tích)", value: s => (known(s).grass ? `${measure(s.pen).area} m²` : "? m²") },
    { label: "Cách tính chu vi", value: s => (known(s).fence && s.showMath ? fenceSum(s.pen) : "đếm trước đã") },
    { label: "Cách tính diện tích", value: s => (known(s).grass && s.showMath ? areaSum(s.pen) : "đếm trước đã") },
  ],
});
