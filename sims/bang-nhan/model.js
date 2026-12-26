// A bakery that thinks in equal groups. There is one picture everywhere: a tray with `b` rows and
// `a` cakes in every row. Textbook order (lớp 2): a × b means "a được lấy b lần", a + a + … (b times).
// The wooden mould holds `a` cakes, and every print adds one row, so the mould is the first factor
// and the number of prints is the second one.
//
// Everything the learner can do goes through act() or, for the panel's steppers, settle(). Both
// return the list of things that happened, so the scene and the panel cannot disagree.

export const MAX = 10; // tables go up to × 10
export const MODES = ["order", "turn", "cut", "hide", "more", "drill", "free"];
export const JOBS = MODES.slice(0, 6); // each job has one lantern; "free" has none

const whole = v => (typeof v === "number" && Number.isFinite(v) ? Math.round(v) : NaN);
const within = (v, lo, hi, other) => { const n = whole(v); return n >= lo && n <= hi ? n : other; };

// ---------- multiplication ----------

/** A side of the tray: a whole number 0..10; anything forged becomes 0. */
export const side = v => { const n = whole(v); return Number.isNaN(n) ? 0 : Math.min(MAX, Math.max(0, n)); };

export const product = (a, b) => side(a) * side(b);

/** The multiplication sentence in textbook order: the repeated group first. */
export const sentence = (a, b) => ({ a: side(a), b: side(b), p: product(a, b) });

/** Repeated addition: `a` written `b` times. */
export const addends = (a, b) => Array(side(b)).fill(side(a));

/** Counting aloud in groups, one number for each row: 5, 10, 15 … */
export const running = (a, b) => addends(a, b).map((v, i) => v * (i + 1));

/** Division undoes multiplication: product : a = b and product : b = a (never by 0). */
export const divisions = (a, b) =>
  [[side(a), side(b)], [side(b), side(a)]].filter(([d]) => d > 0).map(([divisor, quotient]) => ({ dividend: product(a, b), divisor, quotient }));

/** Turning the tray swaps the two factors; no cake is added or lost. */
export const turned = (a, b) => ({ a: side(b), b: side(a) });

/** Facts a child of grade 3 can lean on: tables 1, 2, 5 and 10 (and 0). */
const EASY = [0, 1, 2, 5, 10];
export const isEasy = (a, b) => EASY.includes(a) || EASY.includes(b);

/** Cut between two rows ("row", after row `at`) or between two columns ("col"). null: no such cut. */
export function cutParts(a, b, dir, at) {
  const n = dir === "row" ? b : dir === "col" ? a : 0;
  if (!(Number.isInteger(at) && at > 0 && at < n)) return null;
  const parts = dir === "row" ? [[a, at], [a, b - at]] : [[at, b], [a - at, b]];
  return parts.map(([x, y]) => ({ a: x, b: y, p: x * y, easy: isEasy(x, y) }));
}

/** A cut that leaves at least one easy part, or null when nothing can be cut. */
export function smartCut(a, b) {
  for (const at of [5, 2, 1]) {
    if (b > at) return { dir: "row", at };
    if (a > at) return { dir: "col", at };
  }
  return null;
}

// ---------- what a wrong number tells ----------

export function mistakeOf(a, b, n) {
  const p = a * b;
  if (n === p) return "right";
  if (p === 0) return "zero";
  if (n === a + b) return "sum";
  if (n === p - a) return "fewRow";
  if (n === p + a) return "moreRow";
  if (n === p - b) return "fewCol";
  if (n === p + b) return "moreCol";
  return n < p ? "less" : "more";
}

/** Why n is not a × b, said about the tray and without giving the product away. */
export function explainWrong(a, b, n, group = "hàng") {
  switch (mistakeOf(a, b, n)) {
    case "right": return "";
    case "zero": return a === 0 ? `Mỗi ${group} 0 cái thì ${b} ${group} vẫn không có cái nào.` : `Không có ${group} nào thì chưa có cái bánh nào.`;
    case "sum": return `${n} là ${a} + ${b}. Ở đây mỗi ${group} ${a} cái, có ${b} ${group}.`;
    case "fewRow": return `${n} cái mới đủ ${b - 1} ${group}. Ở đây có ${b} ${group}.`;
    case "moreRow": return `${n} cái đủ cho ${b + 1} ${group}. Ở đây chỉ có ${b} ${group}.`;
    case "fewCol": return `${n} cái là mỗi ${group} ${a - 1} cái. Ở đây mỗi ${group} ${a} cái.`;
    case "moreCol": return `${n} cái là mỗi ${group} ${a + 1} cái. Ở đây mỗi ${group} ${a} cái.`;
    case "less": {
      const full = Math.floor(n / a);
      const rest = n % a;
      if (!full) return `${n} cái chưa đủ một ${group}. Ở đây có ${b} ${group}.`;
      return `${n} cái mới được ${full} ${group}${rest ? ` và ${rest} cái lẻ` : ""}. Ở đây có ${b} ${group}.`;
    }
    default: return `${n} cái thì xếp đủ ${b} ${group} rồi vẫn còn thừa.`;
  }
}

/**
 * The learner's number laid on the tray, for the picture beside the words.
 * by "row": the first `full` rows and `rest` more cakes are covered; by "col": `full` whole columns.
 * extraRows / extraCols: ghost cakes outside the tray; `over`: cakes that do not fit at all.
 */
export function tally(a, b, n) {
  const kind = mistakeOf(a, b, n);
  if (kind === "fewCol") return { by: "col", full: a - 1, rest: 0, extraRows: 0, extraCols: 0, over: 0 };
  if (kind === "moreCol") return { by: "col", full: a, rest: 0, extraRows: 0, extraCols: 1, over: 0 };
  if (kind === "moreRow") return { by: "row", full: b, rest: 0, extraRows: 1, extraCols: 0, over: 0 };
  if (n > a * b) return { by: "row", full: b, rest: 0, extraRows: 0, extraCols: 0, over: n - a * b };
  return { by: "row", full: a ? Math.floor(n / a) : 0, rest: a ? n % a : 0, extraRows: 0, extraCols: 0, over: 0 };
}

/** Same question, same number: a small steady mixer, not a random source. */
const mix = (...v) => v.reduce((h, x) => { h = Math.imul(h ^ (x + 0x9e37), 0x45d9f3b); return (h ^ (h >>> 13)) >>> 0; }, 0x2f6f);

/**
 * Four answers, smallest first: the product and mistakes children really make. How many of them are
 * smaller than the product changes from question to question, so its place among them is no clue.
 */
export function choices(a, b) {
  const p = a * b;
  const seed = mix(a, b);
  const list = (...v) => [...new Set(v)].filter(n => Number.isInteger(n) && n >= 0 && n !== p);
  const near = k => (seed & 1 ? [p + k * a, p + k * b] : [p + k * b, p + k * a]); // one group off
  const low = list(...near(-1), ...near(-2), p - 1, p - 2, p - 3).filter(n => n > 0 && n < p);
  const high = list(...near(1), ...near(2), p + 1, p + 2, p + 10).filter(n => n > p);
  const sum = p <= 24 && a + b !== p ? [a + b] : []; // adding instead of multiplying
  if (sum[0] < p) low.unshift(...sum); else high.unshift(...sum);
  const min = sum[0] < p ? 1 : 0;
  const max = sum[0] > p ? 2 : 3;
  const below = Math.min(low.length, min + ((seed >>> 3) % (max - min + 1)));
  return [p, ...list(...low).slice(0, below), ...list(...high).slice(0, 3 - below)].sort((x, y) => x - y);
}

/** Answers for adding the two parts back together: a forgotten or an extra ten, or one off. */
export function sumChoices(x, y) {
  const p = x + y;
  const sets = [[p - 10, p + 1], [p - 1, p + 10], [p - 10, p - 1], [p + 1, p + 10]];
  const ok = sets.filter(set => set.every(v => v > Math.max(x, y)));
  return [p, ...ok[mix(x, y) % ok.length]].sort((u, v) => u - v);
}

// ---------- the jobs ----------

export const ORDERS = [{ a: 5, b: 4, mould: 5, start: 2 }, { a: 2, b: 5, mould: 4, start: 0 }, { a: 1, b: 6, mould: 3, start: 0 }, { a: 0, b: 5, mould: 2, start: 0 }];
export const TURNS = [{ a: 5, b: 3, ask: "count" }, { a: 6, b: 2, ask: "read" }, { a: 9, b: 2, ask: "use" }];
export const CUTS = [{ a: 7, b: 8 }, { a: 7, b: 8, again: true }, { a: 9, b: 6 }];
export const HIDES = [{ a: 6, b: 4, ask: "b" }, { a: 5, b: 7, ask: "b" }, { a: 8, b: 4, ask: "a" }];
export const MORES = [{ a: 6, b: 6, to: 7, picks: [37, 42, 43] }, { a: 7, b: 10, to: 9, picks: [60, 63, 69] }, { a: 8, b: 5, to: 7, picks: [42, 48, 56] }];
export const ROUNDS = { order: ORDERS.length, turn: TURNS.length, cut: CUTS.length, hide: HIDES.length, more: MORES.length, drill: 1, free: 1 };
const DATA = { order: ORDERS, turn: TURNS, cut: CUTS, hide: HIDES, more: MORES };
export const roundOf = s => DATA[s.mode]?.[s.round - 1] ?? null;

// ---------- practice: which facts, and when each comes back ----------

/** Tables in the order the programme brings them in; "rule": facts one short rule covers. */
export const TABLES = { g2: [2, 5], t34: [3, 4], t67: [6, 7], t89: [8, 9], all: [2, 5, 3, 4, 6, 7, 8, 9], rule: [0, 1, 10] };
export const TABLE_NAMES = {
  g2: "Lớp 2: bảng 2 và 5", t34: "Lớp 3: bảng 3 và 4", t67: "Lớp 3: bảng 6 và 7", t89: "Lớp 3: bảng 8 và 9",
  all: "Tất cả bảng 2 đến 9", rule: "Nhân với 0, 1 và 10",
};
/** A fact and its turned partner share one card. */
export const pairKey = (a, b) => (a <= b ? `${a}x${b}` : `${b}x${a}`);
const parse = key => { const m = /^(\d{1,2})x(\d{1,2})$/.exec(typeof key === "string" ? key : ""); return m ? [Number(m[1]), Number(m[2])] : null; };

export function pool(table) {
  const out = new Set();
  for (const t of TABLES[table] ?? TABLES.g2) for (let n = 1; n <= MAX; n++) out.add(pairKey(t, n));
  return [...out];
}

/** Questions to wait before a fact comes back, by level. Level 1 = was wrong last time. */
export const GAP = { 1: 3, 2: 6, 3: 15, 4: 40, 5: 80 };

/** A card is { level, due, best }. best: 0 not yet right at the first try, 1 right once, 2 right again later. */
const card = (s, key) => s.cards[key] ?? { level: 0, due: 0, best: 0 };

function schedule(s, key, right) {
  const c = card(s, key);
  const level = right ? Math.min(5, Math.max(1, c.level) + 1) : 1;
  s.cards[key] = { level, due: s.asked + GAP[level], best: right ? Math.max(c.best, level >= 3 ? 2 : 1) : c.best };
}

/** The next question "axb" (in the order it is asked), never the one just answered. */
export function pickNext(s) {
  const keys = pool(s.table).filter(k => k !== (s.q && pairKey(...parse(s.q))));
  const due = keys.filter(k => card(s, k).level && card(s, k).due <= s.asked);
  const fresh = keys.filter(k => !card(s, k).level);
  const by = (list, f) => list.reduce((x, y) => { const [u, v] = [f(x), f(y)]; for (let i = 0; i < u.length; i++) if (u[i] !== v[i]) return u[i] < v[i] ? x : y; return x; });
  const wrong = due.filter(k => card(s, k).level === 1);
  let key;
  // a fact that went wrong comes first; after that, old and new facts take turns
  if (wrong.length) key = by(wrong, k => [card(s, k).due]);
  else if (due.length && (s.asked % 2 === 0 || !fresh.length)) key = by(due, k => [card(s, k).level, card(s, k).due]);
  else if (fresh.length) key = by(fresh, k => [mix(s.asked, ...parse(k))]);
  else key = by(keys, k => [card(s, k).due - GAP[card(s, k).level], card(s, k).level]); // nothing is due: the one not seen for longest
  let [a, b] = parse(key);
  const mine = TABLES[s.table];
  // ask it as its own table first (7 × 3 in table 7), and turned round the next time
  if (!mine.includes(a) || (mine.includes(b) && mix(a, b) % 2)) [a, b] = [b, a];
  return [2, 4].includes(card(s, key).level) ? `${b}x${a}` : `${a}x${b}`;
}

/** 0 = plain tile, 1 = right once, 2 = right again later. A pair always shares its value. */
export const tileOf = (s, a, b) => card(s, pairKey(a, b)).best;
export const LAMP_PAIRS = 10;
export function litPairs(s) {
  let n = 0;
  for (let i = 1; i <= 9; i++) for (let j = i; j <= 9; j++) if (tileOf(s, i, j)) n++;
  return n;
}
export const litTiles = s => {
  let n = 0;
  for (let i = 1; i <= 9; i++) for (let j = 1; j <= 9; j++) if (tileOf(s, i, j)) n++;
  return n;
};

/** Folding the wall along its diagonal, then putting tables 1, 2 and 5 away: 81, 45, 21 tiles. */
export function wallCells(wall) {
  const out = [];
  for (let a = 1; a <= 9; a++) for (let b = 1; b <= 9; b++) {
    if (wall >= 1 && b > a) continue;
    if (wall >= 2 && [a, b].some(v => v === 1 || v === 2 || v === 5)) continue;
    out.push([a, b]);
  }
  return out;
}

// ---------- state ----------

export const SHAPES = ["hoa", "vuong", "ca", "heo"];
export const FLAVOURS = ["nuong", "deo", "tra", "khoai"];

export const initialState = () => ({
  mode: "order",
  round: 1,
  step: "guess", // "guess" | "act" | "done"
  guess: "", // what was picked before seeing, "" = nothing yet
  a: 5, // cakes in a row = first factor
  b: 2, // rows on the tray = second factor
  checked: false, // the tray (or the guess under the cloth) was handed in and is not right yet
  cutDir: "none", // "none" | "row" | "col"
  cutAt: 5,
  one: false, // the first / second part of a cut tray has been counted
  two: false,
  oldCut: "", // the cut used in the round before, "row5"
  tried: [], // wrong numbers already pressed in this question
  helped: false, // practice: asked to see the tray
  q: "", // practice question, "7x8"
  asked: 0,
  cards: {},
  table: "g2",
  wall: 0, // 0 all 81 tiles, 1 folded, 2 easy tables put away, 3 practice
  full: "", // sets of tables whose facts have all been answered
  lamps: "000000",
  shape: "hoa",
  flavour: "nuong",
  counts: true,
});

const blank = s => Object.assign(s, { guess: "", checked: false, cutDir: "none", cutAt: 5, one: false, two: false, tried: [], helped: false });

/** Start a round of a job. Progress (lanterns, cards, wall) is kept. */
export function open(s, mode, round = 1) {
  const old = s.mode === "cut" && s.cutDir !== "none" ? `${s.cutDir}${s.cutAt}` : "";
  blank(s);
  s.mode = MODES.includes(mode) ? mode : "order";
  s.round = within(round, 1, ROUNDS[s.mode], 1);
  s.step = "guess";
  const r = roundOf(s);
  if (s.mode === "order") Object.assign(s, { a: r.mould, b: r.start });
  else if (s.mode === "turn" || s.mode === "more") Object.assign(s, { a: r.a, b: r.b });
  else if (s.mode === "cut") Object.assign(s, { a: r.a, b: r.b, oldCut: r.again ? old || "row5" : "" });
  else if (s.mode === "hide") Object.assign(s, { step: "act", a: r.ask === "a" ? 1 : r.a, b: r.ask === "b" ? 1 : r.b });
  else if (s.mode === "drill") {
    if (s.wall >= 3) ask(s, parse(s.q) && pool(s.table).includes(pairKey(...parse(s.q))) ? s.q : pickNext(s));
    else Object.assign(s, { step: s.wall ? "done" : "guess", a: 7, b: 8 });
  } else Object.assign(s, { step: "act", a: 5, b: 4 });
  if (s.mode !== "cut") s.oldCut = "";
}

function ask(s, q) {
  blank(s);
  const [a, b] = parse(q);
  Object.assign(s, { q, a, b, step: "guess" });
}

export const partsOf = s => cutParts(s.a, s.b, s.cutDir, s.cutAt);
/** The parts whose product is on show: easy ones at once, the others after counting. */
export const known = s => { const p = partsOf(s); return p ? [p[0].easy || s.one, p[1].easy || s.two] : [false, false]; };
const reused = s => s.mode === "cut" && !!roundOf(s).again && `${s.cutDir}${s.cutAt}` === s.oldCut;
export const isReused = reused;
export const canCut = s => (s.mode === "cut" && s.step === "act") || (s.mode === "drill" && s.wall === 3 && s.step === "act") || s.mode === "free";

/** Is the product still something the learner is being asked for? Then nothing may show it. */
export const isSecret = s =>
  (s.mode === "drill" && s.wall === 3 && s.step !== "done") ||
  (s.mode === "cut" && s.step !== "done" && !roundOf(s).again) ||
  (s.mode === "turn" && s.step !== "done" && roundOf(s).ask === "use") ||
  (s.mode === "hide" && s.step !== "done" && !s.checked);

/** The two factors the learner is asked about; the tray may hold something else on the way. */
export function askedPair(s) {
  const r = roundOf(s);
  if (!r) return [s.a, s.b];
  return s.mode === "more" ? [r.a, r.to] : [r.a, r.b];
}

/** The answers to pick from in the open question; [] when there is nothing to pick. */
export function picks(s) {
  const r = roundOf(s);
  const nums = list => list.map(n => ({ value: String(n), text: String(n) }));
  if (s.mode === "order" && s.step === "guess") return nums(choices(r.a, r.b));
  if (s.mode === "turn" && s.step === "guess") {
    if (r.ask === "count") return [["less", "Ít đi"], ["same", "Như cũ"], ["more", "Nhiều lên"]].map(([value, text]) => ({ value, text }));
    if (r.ask === "read") return [`${r.b} × ${r.a}`, `${r.a} × ${r.b}`, `${r.b} + ${r.a}`].map(v => ({ value: v, text: v }));
    return nums(choices(r.a, r.b));
  }
  if (s.mode === "cut" && s.step === "guess") {
    if (r.again) return [["change", "Có đổi"], ["keep", "Không đổi"]].map(([value, text]) => ({ value, text }));
    return [...nums(choices(r.a, r.b)), { value: "forgot", text: "Em quên" }];
  }
  if (s.mode === "more" && s.step === "guess") return nums(r.picks);
  if (s.mode === "drill" && s.wall === 0 && s.step === "guess") return [["all", "Cả 81 ô"], ["half", "Chừng nửa"], ["few", "Ít hơn nữa"]].map(([value, text]) => ({ value, text }));
  if (s.mode === "drill" && s.wall === 3 && s.step !== "done") return nums(choices(s.a, s.b));
  return [];
}
const guessValues = s => picks({ ...s, step: "guess" }).map(o => o.value);

/** What the learner's first pick says about the total: true, false, or null when it cannot be judged. */
export function guessRight(s) {
  if (!s.guess || s.guess === "forgot") return null;
  const r = roundOf(s);
  if (s.mode === "turn" && r.ask === "count") return s.guess === "same";
  if (s.mode === "turn" && r.ask === "read") return s.guess === `${r.b} × ${r.a}`;
  if (s.mode === "cut" && r.again) return s.guess === "keep";
  if (s.mode === "drill" && s.wall < 3) return s.guess !== "all";
  const [a, b] = askedPair(s);
  return Number(s.guess) === a * b;
}

/** One "count this part" button for each part not known yet. In the scene the part itself is tapped. */
const uncounted = s => (partsOf(s) ?? []).map((q, i) => ({ id: `tally:${i + 1}`, text: `Đếm ${q.a} × ${q.b}`, quiet: true })).filter((m, i) => !known(s)[i]);

/**
 * Every button of the moment: { id, text, main?, off?, quiet? }. The scene and the panel both use this
 * list; a quiet one is only in the panel, because the scene has the thing itself to touch.
 */
export function moves(s) {
  const out = picks(s).map(o => ({ id: `pick:${o.value}`, text: o.text, off: s.tried.includes(Number(o.value)) }));
  const r = roundOf(s);
  if (s.mode === "free") {
    out.push({ id: "turn", text: "Xoay mâm", main: true });
    if (s.cutDir !== "none") out.push({ id: "uncut", text: "Gộp lại" });
    else if (smartCut(s.a, s.b)) out.push({ id: "smart", text: "Cắt mâm" });
    return [...out, ...uncounted(s)];
  }
  if (s.step === "done") {
    const last = s.round >= ROUNDS[s.mode];
    const text = s.mode === "drill" ? (s.wall === 1 ? "Cất ô dễ" : s.wall === 2 ? "Luyện nào" : "Câu tiếp") : !last ? (s.mode === "order" ? "Đơn tiếp" : "Tiếp") : "Việc tiếp theo";
    return [{ id: "next", text, main: true }];
  }
  if (s.mode === "drill" && s.wall === 3 && s.step === "guess") out.push({ id: "see", text: "Xem mâm" });
  if (s.mode === "drill" && s.wall === 0) out.push({ id: "skip", text: "Bỏ qua, luyện ngay", quiet: true });
  if (s.step !== "act") return out;
  if (s.mode === "order") out.push({ id: "deliver", text: "Giao bánh", main: true });
  if (s.mode === "turn") out.push({ id: "turn", text: "Xoay mâm", main: true });
  if (s.mode === "hide") out.push({ id: "reveal", text: "Mở khăn", main: true });
  if (s.mode === "more") out.push(r.to > s.b ? { id: "add-row", text: "Thêm 1 hàng", main: true, quiet: true } : { id: "drop-row", text: "Bớt 1 hàng", main: true });
  if (s.mode === "drill" && s.wall === 0) out.push({ id: "fold", text: "Gấp tường", main: true });
  if (s.mode === "drill" && s.wall === 3) out.push(...(partsOf(s) || !smartCut(s.a, s.b) ? uncounted(s) : [{ id: "smart", text: "Cắt mâm", quiet: true }]));
  if (s.mode === "cut") {
    const parts = partsOf(s);
    if (!parts) out.push({ id: "smart", text: "Cắt mâm", main: true, quiet: true });
    else if (reused(s)) out.push({ id: "uncut", text: "Gộp lại, cắt chỗ khác" });
    else if (!known(s).every(Boolean)) out.push(...uncounted(s).map(m => ({ ...m, quiet: false, main: true })));
    else if (!r.again) for (const n of sumChoices(parts[0].p, parts[1].p)) out.push({ id: `sum:${n}`, text: String(n), off: s.tried.includes(n) });
  }
  return out;
}

// ---------- doing things ----------

const trayData = s => ({ a: s.a, b: s.b, product: s.a * s.b });
const jobNo = s => JOBS.indexOf(s.mode) + 1;

function light(s, out) {
  const i = JOBS.indexOf(s.mode);
  if (s.lamps[i] !== "0") return;
  s.lamps = s.lamps.slice(0, i) + "1" + s.lamps.slice(i + 1);
  out.push({ name: "job-done", data: { job: i + 1 } });
}

function finish(s, out) {
  s.step = "done";
  s.checked = false;
  s.tried = [];
  if (partsOf(s)) s.one = s.two = true;
  const [a, b] = askedPair(s);
  const right = guessRight(s);
  out.push({ name: "round-done", data: { job: jobNo(s), round: s.round, a, b, product: a * b, guessRight: right == null ? -1 : Number(right) } });
  if (s.round === ROUNDS[s.mode]) light(s, out);
}

/** Put the state right after a, b or the cut was changed by hand, and finish what is finished. */
export function settle(s) {
  const out = [];
  s.a = side(s.a);
  s.b = side(s.b);
  s.checked = false;
  const r = roundOf(s);
  if (s.mode === "hide") { if (r.ask === "a") { s.a = Math.max(1, s.a); s.b = r.b; } else { s.b = Math.max(1, s.b); s.a = r.a; } }
  if (s.cutDir !== "none") {
    const n = (s.cutDir === "row" ? s.b : s.a) - 1;
    if (n < 1 || !canCut(s)) s.cutDir = "none";
    else s.cutAt = within(s.cutAt, 1, 9, 5) > n ? n : within(s.cutAt, 1, 9, 5);
  }
  if (s.mode === "cut" && s.step === "act" && r.again && partsOf(s) && !reused(s) && known(s).every(Boolean)) finish(s, out);
  if (s.mode === "more" && s.step === "act" && s.b === r.to) finish(s, out);
  return out;
}

/** The panel wrote a new a or b into the state (steppers): bring the rest in line and report it. */
export function trayChanged(s) {
  if (s.mode === "free") Object.assign(s, { one: false, two: false });
  const after = settle(s);
  return [{ name: "tray-changed", data: trayData(s) }, ...after];
}

function changeTray(s, a, b) {
  if (side(a) === s.a && side(b) === s.b) return [];
  s.a = side(a);
  s.b = side(b);
  return trayChanged(s);
}

/** Which sides of the tray may be changed by hand right now. */
export const canSet = (s, key) => {
  if (s.mode === "free") return true;
  if (s.step !== "act") return false;
  if (s.mode === "order") return true;
  if (s.mode === "more") return key === "b";
  return s.mode === "hide" && roundOf(s).ask === key;
};

export function setCut(s, dir, at) {
  const parts = canCut(s) && cutParts(s.a, s.b, dir, at);
  if (!parts || (s.cutDir === dir && s.cutAt === at)) return [];
  Object.assign(s, { cutDir: dir, cutAt: at, one: false, two: false });
  if (s.mode === "cut") s.tried = [];
  const after = settle(s);
  return [{ name: "tray-cut", data: { a: s.a, b: s.b, at, betweenRows: Number(dir === "row"), part1: parts[0].p, part2: parts[1].p } }, ...after];
}

/** The panel wrote a new cutDir or cutAt into the state: make it a real cut, or none. */
export function cutChanged(s) {
  const { cutDir: dir, cutAt: at } = s;
  Object.assign(s, { cutDir: "none", one: false, two: false });
  if (s.mode === "cut") s.tried = [];
  if (dir === "none") return [{ name: "tray-joined", data: trayData(s) }];
  const n = (dir === "row" ? s.b : s.a) - 1;
  return n < 1 ? [] : setCut(s, dir, Math.min(n, Math.max(1, whole(at) || 1)));
}

/** One learner action. Returns what happened: [{ name, data }], [] when it was not possible now. */
export function act(s, id) {
  const cutAt = id.indexOf(":");
  const verb = cutAt < 0 ? id : id.slice(0, cutAt);
  const arg = cutAt < 0 ? "" : id.slice(cutAt + 1);
  const r = roundOf(s);
  const out = [];
  if (verb === "mode") { if (!MODES.includes(arg)) return []; open(s, arg, 1); return [{ name: "job-opened", data: { job: MODES.indexOf(arg) + 1 } }]; }
  if (verb === "set-a") return canSet(s, "a") ? changeTray(s, Number(arg), s.b) : [];
  if (verb === "set-b") return canSet(s, "b") ? changeTray(s, s.a, Number(arg)) : [];
  if (verb === "add-row") return canSet(s, "b") && s.b < MAX ? changeTray(s, s.a, s.b + 1) : [];
  if (verb === "drop-row") return canSet(s, "b") && s.b > 0 ? changeTray(s, s.a, s.b - 1) : [];
  if (verb === "cut") { const [dir, at] = arg.split(":"); return setCut(s, dir, Number(at)); }
  if (verb === "refold") { // look at the folding wall again
    if (s.mode !== "drill" || s.wall !== 3) return [];
    s.wall = 0;
    open(s, "drill");
    return [{ name: "wall-folded", data: { left: wallCells(0).length } }];
  }
  if (verb === "tile") { // practice: the learner chooses a tile of the wall
    const pair = parse(arg);
    if (s.mode !== "drill" || s.wall !== 3 || s.step === "act" || !pair || pair.some(v => v < 1 || v > 9)) return [];
    ask(s, arg);
    return [{ name: "tile-chosen", data: { a: s.a, b: s.b } }];
  }
  const move = moves(s).find(m => m.id === id);
  if (!move || move.off) return [];

  if (verb === "smart") { const c = smartCut(s.a, s.b); return c ? setCut(s, c.dir, c.dir + c.at === s.oldCut ? c.at - 1 : c.at) : []; }
  if (verb === "uncut") { Object.assign(s, { cutDir: "none", one: false, two: false, tried: [] }); return [{ name: "tray-joined", data: trayData(s) }]; }
  if (verb === "tally") {
    s[arg === "1" ? "one" : "two"] = true;
    const part = partsOf(s)[Number(arg) - 1];
    out.push({ name: "part-counted", data: { a: part.a, b: part.b, product: part.p } });
    return [...out, ...settle(s)];
  }
  if (verb === "turn") {
    Object.assign(s, turned(s.a, s.b));
    if (s.cutDir !== "none") s.cutDir = s.cutDir === "row" ? "col" : "row";
    out.push({ name: "tray-turned", data: trayData(s) });
    if (s.mode === "turn") finish(s, out);
    return out;
  }
  if (verb === "deliver") {
    const right = s.a === r.a && s.b === r.b;
    out.push({ name: "order-checked", data: { a: s.a, b: s.b, wantA: r.a, wantB: r.b, right: Number(right) } });
    if (right) finish(s, out);
    else s.checked = true;
    return out;
  }
  if (verb === "reveal") {
    const right = s.a === r.a && s.b === r.b;
    out.push({ name: "cloth-checked", data: { a: s.a, b: s.b, product: s.a * s.b, total: r.a * r.b, right: Number(right) } });
    if (right) finish(s, out);
    else s.checked = true;
    return out;
  }
  if (verb === "sum") {
    const n = Number(arg);
    const right = n === s.a * s.b;
    out.push({ name: "sum-answered", data: { answer: n, sum: s.a * s.b, right: Number(right) } });
    if (right) finish(s, out);
    else s.tried = [...s.tried, n];
    return out;
  }
  if (verb === "skip") {
    s.wall = 3;
    ask(s, pickNext(s));
    return [{ name: "question-asked", data: { a: s.a, b: s.b } }];
  }
  if (verb === "fold") {
    s.wall = 1;
    s.step = "done";
    return [{ name: "wall-folded", data: { left: wallCells(1).length } }];
  }
  if (verb === "see") {
    s.helped = true;
    s.step = "act";
    schedule(s, pairKey(s.a, s.b), false);
    return [{ name: "help-asked", data: trayData(s) }];
  }
  if (verb === "pick") {
    if (s.mode === "drill" && s.wall === 3) return answer(s, Number(arg));
    s.guess = arg;
    s.step = "act";
    out.push({ name: "guess-made", data: { job: jobNo(s), round: s.round, guess: arg } });
    return out;
  }
  if (verb === "next") {
    if (s.mode === "drill") {
      if (s.wall === 1) { s.wall = 2; s.step = "done"; return [{ name: "wall-folded", data: { left: wallCells(2).length } }]; }
      s.wall = 3;
      ask(s, pickNext(s));
      return [{ name: "question-asked", data: { a: s.a, b: s.b } }];
    }
    if (s.round < ROUNDS[s.mode]) open(s, s.mode, s.round + 1);
    else open(s, MODES[MODES.indexOf(s.mode) + 1], 1);
    return [{ name: "job-opened", data: { job: MODES.indexOf(s.mode) + 1 } }];
  }
  return out;
}

function answer(s, n) {
  const key = pairKey(s.a, s.b);
  const clean = !s.tried.length && !s.helped;
  const right = n === s.a * s.b;
  const out = [{ name: "fact-answered", data: { a: s.a, b: s.b, answer: n, right: Number(right), firstTry: Number(clean) } }];
  if (!right) {
    s.tried = [...s.tried, n];
    s.step = "act";
    s.cutDir = "none"; // the picture now shows the learner's number instead
    s.one = s.two = false;
    schedule(s, key, false);
    return out;
  }
  const lit = tileOf(s, s.a, s.b);
  s.asked++;
  s.step = "done";
  if (!clean) { s.cards[key] = { ...card(s, key), level: 1, due: s.asked + GAP[1] }; return out; }
  s.cutDir = "none"; // the wall comes back: the tray is done with
  s.one = s.two = false;
  schedule(s, key, true);
  if (!lit && s.a >= 1 && s.b >= 1 && s.a <= 9 && s.b <= 9) out.push({ name: "pair-lit", data: { a: s.a, b: s.b, product: n, pairs: litPairs(s) } });
  if (litPairs(s) >= LAMP_PAIRS) light(s, out);
  const done = s.full.split(",").filter(Boolean);
  if (!done.includes(s.table) && pool(s.table).every(k => card(s, k).best)) {
    s.full = [...done, s.table].join(",");
    out.push({ name: "table-full", data: { set: Object.keys(TABLES).indexOf(s.table) + 1, facts: pool(s.table).length } });
  }
  return out;
}

/** The set of tables was changed in the panel. */
export function setTable(s) {
  if (!TABLES[s.table]) s.table = "g2";
  if (s.mode === "drill" && s.wall === 3) ask(s, pickNext(s));
}

// ---------- what is on the paper: lines of [text, role] ----------
// Roles: a (cakes in a row), b (rows), p (product), one / two (the parts), op, dim.

const eq = (a, b, p = a * b) => [[a, "a"], ["×", "op"], [b, "b"], ["=", "op"], [p, "p"]];
const taken = (a, b) => [[a, "a"], ["được lấy", "dim"], [b, "b"], ["lần", "dim"]];
const adding = (a, b) => (b >= 2 ? [...addends(a, b).flatMap((v, i) => (i ? [["+", "op"], [v, "a"]] : [[v, "a"]])), ["=", "op"], [a * b, "p"]] : null);

export function note(s) {
  const r = roundOf(s);
  const out = [];
  const big = tokens => out.push({ tokens, big: true });
  const small = tokens => { if (tokens) out.push({ tokens }); };
  const text = (t, role = "dim") => out.push({ tokens: [[t, role]] });
  const group = s.mode === "order" ? "hộp" : "hàng";
  const guessed = () => { const o = picks({ ...s, step: "guess" }).find(x => x.value === s.guess); if (o && s.guess !== "forgot") text(`Em đoán: ${o.text}`, "guess"); };
  const partLines = (open = false) => {
    const parts = partsOf(s);
    const k = known(s);
    if (!parts) return;
    parts.forEach((q, i) => out.push({ tokens: [[`${q.a} × ${q.b}`, i ? "two" : "one"], ["=", "op"], [k[i] ? q.p : "?", i ? "two" : "one"]], mid: true }));
    if (k.every(Boolean)) out.push({ tokens: [[parts[0].p, "one"], ["+", "op"], [parts[1].p, "two"], ["=", "op"], [open ? "?" : parts[0].p + parts[1].p, "p"]], mid: true });
  };

  if (s.mode === "order") {
    if (s.step === "guess") { big(eq(r.a, r.b, "?")); small(taken(r.a, r.b)); return out; }
    big(eq(s.a, s.b));
    small(taken(s.a, s.b));
    small(adding(s.a, s.b));
    guessed();
  } else if (s.mode === "turn") {
    if (s.step !== "done") {
      if (r.ask === "use") { big(eq(r.a, r.b, "?")); small(taken(r.a, r.b)); small(eq(r.b, r.a)); }
      else { big(eq(s.a, s.b)); small(taken(s.a, s.b)); text(`${s.b} ${group}, mỗi ${group} ${s.a} cái`); }
      guessed();
      return out;
    }
    text("Trước khi xoay");
    out.push({ tokens: eq(r.a, r.b), mid: true });
    small(taken(r.a, r.b));
    text("Sau khi xoay");
    out.push({ tokens: eq(s.a, s.b), mid: true });
    small(taken(s.a, s.b));
  } else if (s.mode === "cut") {
    const open = s.step !== "done" && !r.again;
    big(eq(s.a, s.b, open ? "?" : s.a * s.b));
    if (r.again && s.oldCut && s.step !== "done") {
      const old = cutParts(r.a, r.b, s.oldCut.slice(0, 3), Number(s.oldCut.slice(3)));
      if (old && !reused(s)) small([["lần trước:", "dim"], [old[0].p, "dim"], ["+", "op"], [old[1].p, "dim"]]);
    }
    if (s.step === "guess") small(taken(s.a, s.b));
    partLines(open);
    if (!partsOf(s)) guessed();
  } else if (s.mode === "hide") {
    const total = r.a * r.b;
    if (s.step === "done") {
      big(eq(r.a, r.b));
      small(taken(r.a, r.b));
      out.push({ tokens: r.ask === "b" ? [[total, "p"], [":", "op"], [r.a, "a"], ["=", "op"], [r.b, "b"]] : [[total, "p"], [":", "op"], [r.b, "b"], ["=", "op"], [r.a, "a"]], mid: true });
      return out;
    }
    big(r.ask === "b" ? [[r.a, "a"], ["×", "op"], ["?", "b"], ["=", "op"], [total, "p"]] : [["?", "a"], ["×", "op"], [r.b, "b"], ["=", "op"], [total, "p"]]);
    text(r.ask === "b" ? `Em xếp ${s.b} hàng` : `Em xếp mỗi hàng ${s.a} cái`, "guess");
    if (s.checked) { out.push({ tokens: eq(s.a, s.b), mid: true }); small(adding(s.a, s.b)); }
  } else if (s.mode === "more") {
    if (s.step !== "done") { big(eq(r.a, r.b)); big(eq(r.a, r.to, "?")); guessed(); return out; }
    const diff = (r.to - r.b) * r.a;
    out.push({ tokens: eq(r.a, r.b), mid: true });
    out.push({ tokens: [[r.a * r.b, "p"], [diff > 0 ? "+" : "−", "op"], [Math.abs(diff), "a"], ["=", "op"], [r.a * r.to, "p"]], mid: true });
    big(eq(r.a, r.to));
    guessed();
  } else if (s.mode === "drill") {
    if (s.wall < 3) {
      const steps = [81, 45, 21].slice(0, s.wall + 1);
      out.push({ tokens: [[`${steps.at(-1)} ô`, "p"]], big: true });
      if (s.wall) small(steps.flatMap((n, i) => (i ? [["→", "op"], [n, "dim"]] : [[n, "dim"]])));
      return out;
    }
    big(eq(s.a, s.b, s.step === "done" ? s.a * s.b : "?"));
    if (s.step === "done" && s.a !== s.b) out.push({ tokens: eq(s.b, s.a), mid: true });
    if (s.step === "act") { small(taken(s.a, s.b)); partLines(true); }
    if (s.step === "act" && s.tried.length && !partsOf(s)) text(`Em chọn: ${s.tried.at(-1)}`, "guess");
  } else {
    big(eq(s.a, s.b));
    small(taken(s.a, s.b));
    if (partsOf(s)) { partLines(); return out; }
    small(adding(s.a, s.b));
    for (const d of divisions(s.a, s.b)) small([[d.dividend, "p"], [":", "op"], [d.divisor, d.divisor === s.a ? "a" : "b"], ["=", "op"], [d.quotient, d.divisor === s.a ? "b" : "a"]]);
  }
  return out;
}

/** Numbers said beside the rows (counting in groups), "" where one must not or cannot be shown. */
export function rowCounts(s) {
  const none = Array(s.b).fill("");
  if (!s.counts) return none;
  if (s.mode === "drill" && s.step === "act" && s.tried.length && !partsOf(s)) {
    const n = s.tried.at(-1);
    const t = tally(s.a, s.b, n);
    if (t.by === "col" || n > s.a * s.b) return none;
    return running(s.a, s.b).map((v, i) => (i < t.full ? String(v) : ""));
  }
  if (s.mode === "drill" && s.step === "act" && !partsOf(s)) return running(s.a, s.b).map((v, i) => (i < s.b - 1 ? String(v) : "?"));
  if (partsOf(s)) return none; // each part carries its own counting, see partCounts
  if (isSecret(s)) return none;
  return running(s.a, s.b).map(String);
}

/** Counting inside one part (0 or 1) of a cut tray, shown once that part has been counted. */
export function partCounts(s, i) {
  const parts = partsOf(s);
  if (!parts) return [];
  return s.counts && known(s)[i] ? running(parts[i].a, parts[i].b).map(String) : Array(parts[i].b).fill("");
}

// ---------- what grandma says ----------

function guessNote(s, group = "hàng") {
  const right = guessRight(s);
  if (right == null) return "";
  if (right) return "Em đoán đúng rồi!";
  const [a, b] = askedPair(s);
  return explainWrong(a, b, Number(s.guess), group);
}

/** { say, sub, mood }: one short sentence and one helping line. mood: "ask" | "tell" | "hmm" | "ok". */
export function talk(s) {
  const r = roundOf(s);
  const line = (mood, say, sub = "") => ({ mood, say, sub });
  if (s.mode === "order") {
    const want = `${r.b} hộp, mỗi hộp ${r.a} cái`;
    if (s.step === "guess") return r.a === 0 ? line("ask", `Mèo Mướp đặt ${want} bánh.`, "Đoán xem: tất cả bao nhiêu cái bánh?") : line("ask", `Khách đặt ${want} bánh.`, "Đoán xem: tất cả bao nhiêu cái bánh?");
    if (s.step === "done") return line("ok", r.a === 0 ? `${r.a} được lấy ${r.b} lần vẫn là 0.` : `${r.a} được lấy ${r.b} lần là ${r.a * r.b}.`, guessNote(s, "hộp"));
    if (!s.checked) return line("tell", `In đủ ${want} nhé.`, s.round === 1 ? "Kéo khuôn lên mâm: mỗi lần in được một hộp." : "Kéo nút tròn để đổi số cái trong khuôn.");
    if (s.b === 0) return line("hmm", "Mâm chưa có hộp nào.", `Khách cần ${want}.`);
    if (s.a === r.b && s.b === r.a) return line("hmm", `Cũng ${s.a * s.b} cái, nhưng đây là ${s.b} hộp, mỗi hộp ${s.a} cái.`, `Khách cần ${want}.`);
    if (s.a !== r.a) return line("hmm", `Mỗi hộp đang có ${s.a} cái. Khách cần mỗi hộp ${r.a} cái.`, "Kéo nút tròn trên khuôn nhé.");
    if (s.b < r.b) return line("hmm", `Mới có ${s.b} hộp. Khách cần ${r.b} hộp.`, `In thêm ${r.b - s.b} hộp nữa nhé.`);
    return line("hmm", `Có ${s.b} hộp, nhiều hơn ${r.b} hộp.`, `Kéo ${s.b - r.b} hộp ra khỏi mâm nhé.`);
  }
  if (s.mode === "turn") {
    if (s.step === "guess") {
      if (r.ask === "count") return line("ask", "Nếu xoay ngang mâm này, số bánh thế nào?", "Đoán trước rồi mình xoay.");
      if (r.ask === "read") return line("ask", `Mâm này là ${r.a} × ${r.b}. Xoay xong là phép tính nào?`, "Số cái trong một hàng đứng trước.");
      return line("ask", `Em đã thuộc ${r.b} × ${r.a} = ${r.a * r.b}. Vậy ${r.a} × ${r.b} bằng mấy?`, "Nghĩ tới cái mâm xoay ngang nhé.");
    }
    if (s.step === "act") return line("tell", "Xoay thử xem!", "Nắm góc mâm kéo cho quay ngang ra.");
    if (r.ask === "count") return line("ok", `Vẫn ${s.a * s.b} cái. Nhưng ${r.b} hàng ${r.a} cái thành ${s.b} hàng ${s.a} cái.`, s.guess === "same" ? "Em đoán đúng rồi! Đổi chỗ hai thừa số, tích không đổi." : "Không ai thêm, không ai bớt: đổi chỗ hai thừa số, tích không đổi.");
    if (r.ask === "read") {
      const sub = guessRight(s) !== false ? "Hai phép nhân cùng một tích." : s.guess.includes("+") ? `${s.guess} = ${r.a + r.b}, mà mâm có ${r.a * r.b} cái.` : `${s.guess} là lúc chưa xoay: ${r.a} được lấy ${r.b} lần.`;
      return line("ok", `${s.b} hàng, mỗi hàng ${s.a} cái: ${s.a} được lấy ${s.b} lần, là ${s.a} × ${s.b}.`, sub);
    }
    return line("ok", `Nhớ ${r.b} × ${r.a} là biết luôn ${r.a} × ${r.b} = ${r.a * r.b}.`, guessNote(s));
  }
  if (s.mode === "cut") {
    const parts = partsOf(s);
    if (s.step === "guess") {
      if (r.again) return line("ask", "Nếu cắt mâm ở chỗ khác, tổng có đổi không?", "Đoán trước rồi mình cắt thử.");
      return s.round === 1 ? line("ask", `Bà quên ${r.a} × ${r.b} mất rồi! Em có nhớ không?`, "Quên cũng không sao đâu.") : line("ask", `Thêm một phép nhân khó: ${r.a} × ${r.b} bằng mấy?`, "Quên cũng không sao đâu.");
    }
    if (s.step === "done") {
      const sum = `${parts[0].p} + ${parts[1].p} = ${s.a * s.b}`;
      if (r.again) return line("ok", `${sum}. Vẫn là ${s.a * s.b}!`, guessRight(s) !== false ? "Cắt chỗ nào cũng được, không cái bánh nào mất đi." : "Cắt ra thôi, không cái bánh nào mất đi.");
      return line("ok", `${s.a} × ${s.b} = ${sum}.`, s.guess === "forgot" || !s.guess ? "Quên mà vẫn tự tìm ra được!" : guessRight(s) ? "Em nhớ đúng rồi!" : guessNote(s));
    }
    if (!parts) return line("tell", r.again ? "Cắt thử một chỗ khác xem." : s.guess === "forgot" || !s.guess ? "Cắt mâm thành hai phần dễ hơn nhé." : "Thử lại cho chắc: cắt mâm thành hai phần dễ hơn.", "Vuốt qua mâm, hoặc kéo nút có cái kéo.");
    if (reused(s)) return line("hmm", "Chỗ này lần trước cắt rồi.", "Kéo sang chỗ khác nhé.");
    const k = known(s);
    const open = parts.findIndex((q, i) => !k[i]);
    if (open >= 0) return line("tell", `${parts[open].a} × ${parts[open].b} bằng mấy? Chạm vào đó để đếm.`, !parts[0].easy && !parts[1].easy ? "Mẹo: cắt chỗ số 5 thì được một phần dễ." : "");
    if (s.tried.length) return line("hmm", `${s.tried.at(-1)} chưa phải ${parts[0].p} + ${parts[1].p}.`, "Cộng chục với chục, đơn vị với đơn vị.");
    return line("ask", `${parts[0].p} và ${parts[1].p}, gộp lại được bao nhiêu?`, "");
  }
  if (s.mode === "hide") {
    const total = r.a * r.b;
    const now = s.a * s.b;
    if (s.step === "done") return line("ok", r.ask === "b" ? `${r.a} × ${r.b} = ${total}, nên ${total} : ${r.a} = ${r.b}.` : `${r.a} × ${r.b} = ${total}, nên ${total} : ${r.b} = ${r.a}.`, "Nhớ phép nhân là làm được phép chia.");
    if (s.checked) return now < total ? line("hmm", `${s.a} × ${s.b} = ${now}, chưa đủ ${total}.`, `Còn thiếu ${total - now} cái.`) : line("hmm", `${s.a} × ${s.b} = ${now}, nhiều hơn ${total}.`, `Thừa ${now - total} cái.`);
    return r.ask === "b"
      ? line("ask", `Mâm có ${total} cái, mỗi hàng ${r.a} cái. Có mấy hàng?`, "Mèo trùm khăn rồi! Kéo thanh gỗ xuống để đoán.")
      : line("ask", `Mâm có ${total} cái, xếp đều ${r.b} hàng. Mỗi hàng mấy cái?`, "Kéo thanh gỗ sang phải để đoán.");
  }
  if (s.mode === "more") {
    const k = Math.abs(r.to - r.b);
    const add = r.to > r.b;
    const base = r.a * r.b;
    const total = r.a * r.to;
    if (s.step === "guess") return line("ask", `${r.a} × ${r.b} = ${base}. ${add ? "Thêm" : "Bớt"} ${k} hàng thì ${r.a} × ${r.to} bằng mấy?`, "");
    if (s.step === "act") {
      const left = r.to - s.b;
      return line("tell", left > 0 ? `Thêm ${left} hàng nữa xem.` : `Bớt ${-left} hàng xem.`, left > 0 ? "Kéo khuôn lên mâm." : "Kéo một hàng ra khỏi mâm.");
    }
    const moved = Math.abs(Number(s.guess) - base);
    const sub = guessRight(s) !== false ? (s.guess ? "Em đoán đúng rồi!" : "") : `Em đoán ${s.guess} là ${Number(s.guess) > base ? "thêm" : "bớt"} ${moved} cái, mà ${k} hàng có ${k * r.a} cái.`;
    return line("ok", `${add ? "Thêm" : "Bớt"} ${k} hàng là ${add ? "thêm" : "bớt"} ${k * r.a} cái: ${base} ${add ? "+" : "−"} ${k * r.a} = ${total}.`, sub);
  }
  if (s.mode === "drill") {
    if (s.wall === 0) return s.step === "guess" ? line("ask", "Bảng nhân có 81 ô. Phải nhớ hết cả 81 ô sao?", "Em đoán cần nhớ bao nhiêu ô?") : line("tell", "Gấp bức tường lại xem.", "Kéo góc trên bên phải xuống góc dưới bên trái.");
    if (s.wall === 1) return line("ok", "Ô 7 × 8 úp đúng lên ô 8 × 7. Chỉ còn 45 ô!", "Nhớ một ô là biết luôn ô xoay ngang của nó.");
    if (s.wall === 2) return line("ok", "Bảng 1, 2 và 5 dễ rồi, cất đi. Chỉ còn 21 ô!", "Lỡ quên ô nào thì cắt mâm ra phần dễ hơn.");
    if (s.step === "guess") return line("ask", `${s.a} × ${s.b} bằng mấy?`, "Quên thì bấm Xem mâm.");
    if (s.step === "act") {
      if (partsOf(s)) {
        const k = known(s);
        const q = partsOf(s)[k.indexOf(false)];
        return q ? line("tell", `Chạm vào phần ${q.a} × ${q.b} để đếm.`) : line("ask", `${partsOf(s)[0].p} và ${partsOf(s)[1].p}, gộp lại được bao nhiêu?`);
      }
      if (s.tried.length) return line("hmm", explainWrong(s.a, s.b, s.tried.at(-1)), "Em chọn lại nhé.");
      if (s.a === 0 || s.b < 2) return line("tell", "Nhìn mâm rồi chọn nhé.");
      return isEasy(s.a, s.b) ? line("tell", `Đếm thêm ${s.a} sau mỗi hàng nhé.`, "Rồi chọn câu trả lời.") : line("tell", "Vuốt qua mâm để cắt ra phần dễ hơn.", "Rồi chọn câu trả lời.");
    }
    const c = card(s, pairKey(s.a, s.b));
    const twin = s.a === s.b ? "" : ` ${s.b} × ${s.a} cũng vậy.`;
    const rule = s.a === 0 || s.b === 0 ? "Nhân với 0 thì luôn được 0." : s.a === 1 || s.b === 1 ? "Nhân với 1 thì được chính số đó." : s.a === 10 || s.b === 10 ? "Nhân với 10: viết thêm một chữ số 0." : "";
    if (c.level === 1) return line("ok", `Ra rồi: ${s.a} × ${s.b} = ${s.a * s.b}.${twin}`, "Lát nữa mình gặp lại câu này.");
    return line("ok", `Đúng rồi! ${s.a} × ${s.b} = ${s.a * s.b}.${twin}`, rule || (c.level >= 4 ? "Câu này em thuộc rồi, lâu lâu mới hỏi lại." : ""));
  }
  if (partsOf(s)) return line("tell", `Cắt ra hay gộp lại thì vẫn ${s.a * s.b} cái.`, known(s).every(Boolean) ? "Vuốt chỗ khác để cắt lại." : "Chạm vào từng phần để đếm.");
  return line("tell", s.a * s.b === 0 ? `${s.a} được lấy ${s.b} lần là 0: mâm không có cái bánh nào.` : `${s.a} được lấy ${s.b} lần là ${s.a * s.b}.`, "Kéo góc mâm để đổi. Vuốt qua mâm để cắt.");
}

// ---------- untrusted state ----------

const object = v => (v && typeof v === "object" && !Array.isArray(v) ? v : {});
const flag = v => v === true;

export function sanitize(incoming) {
  const v = object(incoming);
  const s = initialState();
  if (SHAPES.includes(v.shape)) s.shape = v.shape;
  if (FLAVOURS.includes(v.flavour)) s.flavour = v.flavour;
  if (typeof v.counts === "boolean") s.counts = v.counts;
  if (typeof v.lamps === "string" && /^[01]{6}$/.test(v.lamps)) s.lamps = v.lamps;
  if (Object.hasOwn(TABLES, v.table)) s.table = v.table;
  if (typeof v.full === "string") s.full = Object.keys(TABLES).filter(t => v.full.split(",").includes(t)).join(",");
  s.asked = within(v.asked, 0, 1e6, 0);
  s.wall = within(v.wall, 0, 3, 0);
  for (const [key, c] of Object.entries(object(v.cards)).slice(0, 100)) {
    const pair = parse(key);
    if (!pair || pair[0] > pair[1] || pair[1] > MAX || pair[1] === 0 || !c || typeof c !== "object") continue;
    const level = within(c.level, 1, 5, 0);
    if (level) s.cards[pairKey(...pair)] = { level, due: Math.min(within(c.due, 0, 2e6, s.asked), s.asked + GAP[level]), best: Math.max(within(c.best, 0, 2, 0), level >= 3 ? 2 : level === 2 ? 1 : 0) };
  }
  const mode = MODES.includes(v.mode) ? v.mode : "order";
  if (parse(v.q)) { const [a, b] = parse(v.q); if (a <= MAX && b <= MAX && a + b > 0) s.q = `${a}x${b}`; }
  const q = s.q;
  open(s, mode, v.round);
  if (mode === "drill" && s.wall === 3 && q) ask(s, q); // also a tile chosen outside the current tables
  const step = ["guess", "act", "done"].includes(v.step) ? v.step : s.step;
  const r = roundOf(s);
  const takeCut = () => {
    if (!cutParts(s.a, s.b, v.cutDir, v.cutAt)) { s.cutAt = within(v.cutAt, 1, 9, 5); return false; }
    Object.assign(s, { cutDir: v.cutDir, cutAt: v.cutAt, one: flag(v.one), two: flag(v.two) });
    return true;
  };
  const wrong = (list, right) => (Array.isArray(v.tried) ? [...new Set(v.tried)].filter(n => n !== right && list.includes(n)) : []);

  if (mode === "free") {
    Object.assign(s, { a: side(v.a ?? 5), b: side(v.b ?? 4) });
    takeCut();
    return s;
  }
  if (mode === "drill") {
    if (s.wall < 3) {
      if (s.wall === 0 && step !== "guess") s.step = "act";
      if (s.step !== "guess" && guessValues({ ...s, wall: 0 }).includes(v.guess)) s.guess = v.guess;
      return s;
    }
    if (step === "guess") return s;
    const key = pairKey(s.a, s.b);
    s.helped = flag(v.helped);
    s.tried = wrong(choices(s.a, s.b), s.a * s.b);
    if (!s.cards[key]) s.cards[key] = { level: 1, due: s.asked + GAP[1], best: 0 };
    s.step = step;
    if (step === "act" && !s.tried.length) s.helped = true;
    if (step === "act" || s.tried.length || s.helped) takeCut();
    return s;
  }
  if (mode === "cut" && r.again && typeof v.oldCut === "string" && cutParts(r.a, r.b, v.oldCut.slice(0, 3), Number(v.oldCut.slice(3)))) s.oldCut = `${v.oldCut.slice(0, 3)}${Number(v.oldCut.slice(3))}`;
  if (step === "guess" && mode !== "hide") return s;
  if (mode !== "hide") s.guess = guessValues(s).includes(v.guess) ? v.guess : "";
  s.step = "act";
  if (step === "act") {
    if (mode === "order") Object.assign(s, { a: side(v.a), b: side(v.b), checked: flag(v.checked) });
    if (mode === "more" && within(v.b, 0, MAX, r.b) !== r.to) s.b = within(v.b, 0, MAX, r.b);
    if (mode === "hide") { if (r.ask === "a") s.a = Math.max(1, side(v.a)); else s.b = Math.max(1, side(v.b)); s.checked = flag(v.checked); }
    if (["order", "hide"].includes(mode) && s.a === r.a && s.b === r.b) s.checked = false;
    if (mode === "cut" && takeCut()) {
      if (known(s).every(Boolean) && !r.again) s.tried = wrong(sumChoices(...partsOf(s).map(q => q.p)), s.a * s.b);
      if (r.again && !reused(s) && known(s).every(Boolean)) s.step = "done";
    }
    return s;
  }
  s.step = "done";
  if (mode === "turn") Object.assign(s, turned(r.a, r.b));
  if (mode === "order" || mode === "hide") Object.assign(s, { a: r.a, b: r.b });
  if (mode === "more") s.b = r.to;
  if (mode === "cut") {
    if (!takeCut() || reused(s)) { const at = s.oldCut === "row5" ? 4 : 5; Object.assign(s, { cutDir: "row", cutAt: at }); }
    s.one = s.two = true;
  }
  return s;
}
