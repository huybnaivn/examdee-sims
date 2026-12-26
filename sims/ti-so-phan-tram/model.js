// A silk workshop where every job is about percentages.
// A percentage is "how many out of each 100", and it always belongs to a whole: the elastic tape in
// the scene carries 100 equal parts, and whatever its 100% clip is fastened to is the whole.
//
// Everything on screen is a whole number of metres (or flowers, or thousands of đồng) or a product
// of two whole numbers divided by 100, so every comparison below is made with integers and is exact.
// A percentage that does not come out even is rounded to two decimals and marked "khoảng" or "≈".

// ---------- the arithmetic of the textbook ----------
/** p % of a. */
export const percentOf = (a, p) => (a * p) / 100;

/** The number whose p % is `part`; null when p = 0 (cannot divide by zero). */
export const wholeFrom = (part, p) => (p === 0 ? null : (part * 100) / p);

/** What percentage `part` is of `whole`; null when whole = 0. */
export const percentRatio = (part, whole) => (whole === 0 ? null : (part / whole) * 100);

export const increase = (a, p) => a * (1 + p / 100);
export const decrease = (a, p) => a * (1 - p / 100);

const gcd = (a, b) => (b ? gcd(b, a % b) : Math.abs(a));

/** Fraction n/d in lowest terms as [n, d] with d > 0; null when d = 0. Whole numbers only. */
export function simplify(n, d) {
  if (d === 0 || !Number.isInteger(n) || !Number.isInteger(d)) return null;
  const g = gcd(n, d) * Math.sign(d);
  return [n / g, d / g];
}

/** A percentage as a decimal number: 25 % = 0,25. */
export const toDecimal = p => p / 100;

// ---------- how numbers are written ----------
const formats = {}; // making a formatter is slow, and the scene writes dozens of numbers per frame
const format = (n, digits, least = 0) => (formats[`${digits} ${least}`] ??= new Intl.NumberFormat("vi-VN", { maximumFractionDigits: digits, minimumFractionDigits: least })).format(n);
export const vi = (n, digits = 2) => format(n, digits).replace("-", "−");
const cap = t => t[0].toUpperCase() + t.slice(1);

/** Percentage of two whole numbers, at most two decimals: { text: "33,33%", exact: false }. */
export function percentText(part, whole) {
  if (!(whole > 0)) return { text: "–", exact: false };
  const exact = (part * 10000) % whole === 0, p = Math.round((part * 10000) / whole) / 100;
  return { text: `${exact ? vi(p) : format(p, 2, 2)}%`, exact };
}
/** "35%" or "khoảng 33,33%", for sentences; "= 35%" or "≈ 33,33%", for calculations. */
export const said = (part, whole) => { const p = percentText(part, whole); return p.exact ? p.text : `khoảng ${p.text}`; };
const signed = (part, whole) => { const p = percentText(part, whole); return `${p.exact ? "=" : "≈"} ${p.text}`; };
/** Short form for a tag in the scene. */
export const tagText = (part, whole) => { const p = percentText(part, whole); return p.exact ? p.text : `≈ ${p.text}`; };

/** "14 : 40 = 0,35 = 35%"; an endless quotient is cut after four decimals and gets an ellipsis. */
export function divisionText(part, whole) {
  const exact = (part * 10000) % whole === 0;
  const q = exact ? vi(part / whole, 4) : `${vi(Math.floor((part * 10000) / whole) / 10000, 4)}…`;
  return `${vi(part)} : ${vi(whole)} = ${q} ${signed(part, whole)}`;
}

// ---------- the jobs ----------
export const JOBS = ["skill", "same", "order", "roll", "wash", "sale", "free"];
export const ROUNDS = 30; // questions per job
export const NAMES = { a: "Nhện", b: "Bướm" };
export const DYES = ["indigo", "red", "green", "purple"];
export const MOTIFS = ["lotus", "wave", "leaf", "dot"];
export const THINGS = ["silk", "money"];
export const KEEPS = ["percent", "amount"];
export const MONEY_STEP = 10000; // đồng: one unit of the bar when the whole is money (free play)
export const ITEMS = ["khăn lụa", "áo lụa", "áo dài", "túi thêu", "đèn lồng lụa"];

const seeded = seed => () => {
  seed = (seed + 0x6d2b79f5) | 0;
  let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
  t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
};
const pickFrom = (list, rnd) => list[Math.floor(rnd() * list.length)];
const range2 = (a, b, step = 1) => Array.from({ length: Math.floor((b - a) / step) + 1 }, (_, i) => a + i * step);
const tens = n => Math.ceil(n / 10) * 10;

// Job 1: out of so many flowers, so many came out well. The group repeats up to exactly 100 flowers.
const crafts = [];
for (let all = 10; all <= 80; all++) for (let good = 1; good < all; good++) {
  const [g, d] = simplify(good, all);
  if (100 % d === 0 && good * 100 >= all * 15) crafts.push({ good, all, g, d, per: (100 / d) * g });
}
const craft = (good, all) => crafts.find(c => c.good === good && c.all === all);
const SKILL = [[18, 24, 30, 50], [8, 25, 14, 40], [12, 20, 45, 75], [9, 10, 40, 50]];
function makeSkill(n, rnd) {
  let a, b;
  if (SKILL[n - 1]) { const q = SKILL[n - 1]; a = craft(q[0], q[1]); b = craft(q[2], q[3]); }
  else do { a = pickFrom(crafts, rnd); b = pickFrom(crafts, rnd); } while (Math.abs(a.all - b.all) < 5 || (n % 4 ? a.per === b.per || Math.abs(a.per - b.per) > 30 : a.per !== b.per));
  return { a, b, answer: a.per > b.per ? "a" : a.per < b.per ? "b" : "same" };
}

// Job 2: a percentage of one piece against a percentage of another. Then the lower piece is pulled
// until its dyed part is k times the upper one (k = 2 when they were equal from the start).
const SAME = [[80, 20, 20, 50], [40, 25, 60, 25], [90, 10, 20, 45], [30, 60, 90, 30]];
const SHARES = [10, 15, 20, 25, 30, 40, 45, 50, 60, 75];
export const PULL = { min: 5, max: 100 }; // m
function sameOf(wa, pa, wb, pb) {
  const answer = wa * pa > wb * pb ? "a" : wa * pa < wb * pb ? "b" : "same";
  const k = answer === "same" ? 2 : 1;
  return { a: { whole: wa, p: pa }, b: { whole: wb, p: pb }, answer, k, goal: (k * wa * pa) / pb };
}
function makeSame(n, rnd) {
  if (SAME[n - 1]) return sameOf(...SAME[n - 1]);
  for (;;) {
    const q = sameOf(pickFrom(range2(30, 100, 10), rnd), pickFrom(SHARES, rnd), pickFrom(range2(20, 90, 5), rnd), pickFrom(SHARES, rnd));
    if (q.a.whole !== q.b.whole && Number.isInteger(q.goal) && q.goal >= 10 && q.goal <= PULL.max && Math.abs(q.goal - q.b.whole) >= 6 && (q.answer === "same") === (n % 5 === 0)) return q;
  }
}

// Job 3: find the percentage, or find the part.
const ORDER = [["percent", 40, 14], ["part", 60, 15], ["part", 40, 5], ["percent", 36, 27], ["percent", 30, 10], ["part", 80, 35]];
function orderOf(kind, whole, x) {
  const part = kind === "percent" ? x : percentOf(whole, x);
  const p = kind === "part" ? x : (part * 100) % whole === 0 ? (part * 100) / whole : null; // null: not a whole percentage
  const start = kind === "percent" ? Math.round((part + whole) / 2) : Math.round(whole * 0.6);
  return { kind, whole, part, p, start, axis: Math.max(tens(whole * 1.1), whole + 4) };
}
function makeOrder(n, rnd) {
  if (ORDER[n - 1]) return orderOf(...ORDER[n - 1]);
  for (;;) {
    const whole = pickFrom(range2(20, 90, 5), rnd);
    if (n % 2) {
      const part = pickFrom(range2(3, whole - 3), rnd);
      // now and then a quotient that does not end, most of the time one that does
      if (part * 2 !== whole && ((part * 100) % whole === 0) === (n % 3 !== 0)) return orderOf("percent", whole, part);
    } else {
      const p = pickFrom([5, 8, 10, 12, 15, 20, 24, 30, 35, 40, 45, 60, 65, 70, 80, 90], rnd);
      if (Number.isInteger(percentOf(whole, p))) return orderOf("part", whole, p);
    }
  }
}

// Job 4: a piece is p % of a roll nobody can see. How long is the roll?
const ROLL = [[30, 12], [5, 4], [75, 36], [40, 26]];
const rollOf = (p, part) => ({ p, part, whole: (part * 100) / p, axis: 100, start: 20 });
function makeRoll(n, rnd) {
  if (ROLL[n - 1]) return rollOf(...ROLL[n - 1]);
  for (;;) {
    const p = pickFrom([5, 10, 15, 20, 25, 35, 45, 50, 60, 65, 70, 80, 90], rnd);
    const whole = pickFrom(range2(30, 95), rnd);
    if (Number.isInteger(percentOf(whole, p)) && percentOf(whole, p) >= 3) return rollOf(p, percentOf(whole, p));
  }
}

// Job 5: two changes in a row, the second one taken of the new length.
const WASH = [[100, 20, -20], [80, 25, -20], [100, -20, 20], [60, 50, -50], [50, -20, 30], [100, -50, 50]];
function washOf(base, c1, c2) {
  const l1 = (base * (100 + c1)) / 100, l2 = (l1 * (100 + c2)) / 100;
  return { base, change: [c1, c2], len: [base, l1, l2], axis: tens(Math.max(base, l1, l2) * 1.12), answer: l2 < base ? "shorter" : l2 > base ? "longer" : "same" };
}
function makeWash(n, rnd) {
  if (WASH[n - 1]) return washOf(...WASH[n - 1]);
  for (;;) {
    const size = [10, 20, 25, 30, 40, 50];
    const up = pickFrom(size, rnd), down = -pickFrom(size, rnd);
    const q = washOf(pickFrom(range2(40, 100, 10), rnd), ...(rnd() < 0.5 ? [up, down] : [down, up]));
    if (q.len.every(Number.isInteger)) return q;
  }
}

// Job 6: two vouchers, the second one taken of the price after the first.
const SALE = [[200000, 50, 20, 0], [400000, 50, 50, 1], [800000, 20, 10, 2], [250000, 30, 20, 3]];
function saleOf(price, a, b, item) {
  const total = a + b - (a * b) / 100; // % off the first price
  return { price, off: [a, b], item: ITEMS[item], itemNo: item, total, left: 100 - total, pay: percentOf(price, 100 - total) };
}
function makeSale(n, rnd) {
  if (SALE[n - 1]) return saleOf(...SALE[n - 1]);
  for (;;) {
    const item = Math.floor(rnd() * ITEMS.length);
    const price = pickFrom([[150, 180, 200, 250], [300, 350, 400, 450], [600, 700, 800, 900], [120, 150, 180, 200], [100, 120, 150, 160]][item], rnd) * 1000;
    const [a, b] = [pickFrom([10, 20, 25, 30, 40, 50], rnd), pickFrom([10, 20, 25, 30, 40, 50], rnd)];
    const q = saleOf(price, a, b, item);
    const all = [percentOf(price, 100 - a), percentOf(price, 100 - b), q.pay];
    if (Number.isInteger(q.total) && all.every(v => Number.isInteger(v / 1000))) return q;
  }
}

const MAKERS = { skill: makeSkill, same: makeSame, order: makeOrder, roll: makeRoll, wash: makeWash, sale: makeSale };
const memo = new Map();
/** Question `n` (1…ROUNDS) of a job: the first few are hand-picked, the rest are generated, always the same. */
export function puzzle(job, n) {
  if (!Object.hasOwn(MAKERS, job)) return null;
  const key = `${job}${n}`;
  if (!memo.has(key)) memo.set(key, MAKERS[job](n, seeded(JOBS.indexOf(job) * 1000 + n * 7)));
  return memo.get(key);
}
const ask = s => puzzle(s.job, s.round);

// ---------- the guess ----------
/**
 * What the learner may guess: [{ id, text, right, why }]. The wrong ones are the usual slips, and
 * `why` answers that very slip. A slip that happens to give the right number is left out.
 */
const guessMemo = new Map();
export function choices(job, n) {
  const key = `${job}${n}`;
  if (!guessMemo.has(key)) guessMemo.set(key, buildChoices(job, n));
  return guessMemo.get(key);
}

/** The right answer and the first three slips that are positive, different and printed differently. */
function pickSlips(right, slips) {
  const out = [{ ...right, id: "right", right: true, why: "" }];
  for (const c of slips) {
    if (out.length === 4) break;
    if (c && c.value > 0 && !out.some(o => o.text === c.text || Math.abs(o.value - c.value) < 1e-9)) out.push({ ...c, right: false });
  }
  return out.sort((a, b) => a.value - b.value);
}

function buildChoices(job, n) {
  const q = puzzle(job, n);
  if (!q) return [];
  const pct = (id, part, whole, why) => ({ id, value: (part * 100) / whole, text: tagText(part, whole), why });
  const m = (id, value, why) => ({ id, value, text: `${vi(value)} m`, why });
  const three = (a, same, b) => [["a", a], ["same", same], ["b", b]].map(([id, text]) => ({ id, text, right: id === q.answer }));

  if (job === "skill") {
    const { a, b } = q;
    const [A, B] = [NAMES.a, NAMES.b];
    return three(A, "Như nhau", B).map(c => {
      let why = "";
      if (!c.right && c.id === "same") why = "Số bông thêu khác nhau, phải đưa về cùng 100 bông mới so được.";
      else if (!c.right) {
        const [me, he] = c.id === "a" ? [a, b] : [b, a];
        if (me.good > he.good) why = `${me.good} bông đẹp nhiều hơn ${he.good}, nhưng là trong ${me.all} bông.`;
        else if (me.all - me.good < he.all - he.good) why = `${c.text} ít bông hỏng hơn, vì thêu ít hơn.`;
      }
      return { ...c, why };
    });
  }
  if (job === "same") return three(`${q.a.p}% của ${q.a.whole} m`, "Bằng nhau", `${q.b.p}% của ${q.b.whole} m`).map(c => ({ ...c, why: "" }));
  if (job === "wash") return [["shorter", "Ngắn hơn"], ["same", "Dài như cũ"], ["longer", "Dài hơn"]].map(([id, text]) => ({ id, text, right: id === q.answer, why: "" }));

  if (job === "order" && q.kind === "percent") {
    const { whole, part } = q;
    const rest = whole - part;
    return pickSlips(pct("right", part, whole), [
      pct("unit", part, 100, `${part} là số mét, không phải số phần trăm.`),
      n % 2 ? pct("inverse", whole, part, `Em chia ngược: lấy ${whole} : ${part}. Phần nhuộm không thể hơn 100% cả tấm.`) : null,
      pct("rest", rest, whole, `${tagText(rest, whole)} là phần chưa nhuộm.`),
      pct("rest-unit", rest, 100, `${rest} là số mét chưa nhuộm, không phải số phần trăm.`),
      pct("inverse", whole, part, `Em chia ngược: lấy ${whole} : ${part}. Phần nhuộm không thể hơn 100% cả tấm.`),
    ]);
  }
  if (job === "order") {
    const { whole, part, p } = q;
    return pickSlips(m("right", part), [
      p < 10 ? m("tenth", (whole * p) / 10, `${p}% là 0,0${p}, không phải 0,${p}.`) : null,
      p < whole ? m("unit", p, `Khách đặt ${p}%, không phải ${p} m.`) : null,
      Number.isInteger((whole * 100) / p) ? m("divide", whole / p, `Không lấy ${whole} chia ${p}: ${p}% là ${p} phần trong 100 phần bằng nhau.`) : null,
      m("rest", whole - part, `${vi(whole - part)} m là ${100 - p}% của ${whole} m, là phần không nhuộm.`),
      m("minus", whole - p, `Không lấy ${whole} trừ ${p}: ${p}% không phải ${p} m.`),
      m("half", whole / 2, `${vi(whole / 2)} m là 50% của ${whole} m.`),
      m("tenth-more", whole / 10, `${vi(whole / 10)} m là 10% của ${whole} m.`),
      m("one", whole / 100, `${vi(whole / 100)} m là 1% của ${whole} m.`),
    ]);
  }
  if (job === "roll") {
    const { part, p, whole } = q;
    return pickSlips(m("right", whole), [
      m("of-part", percentOf(part, p), `${vi(percentOf(part, p))} m là ${p}% của ${part} m: cả cuộn không thể ngắn hơn khúc lụa này.`),
      m("plus", part + p, `Không cộng ${part} với ${p}: ${p} là số phần trăm, không phải số mét.`),
      m("plus-rest", part + 100 - p, `Phần còn lại là ${100 - p}% cuộn lụa, không phải ${100 - p} m.`),
      m("double", part * 2, `${part} m là 50% của ${part * 2} m, không phải ${p}%.`),
      m("triple", part * 3, `${p}% của ${part * 3} m là ${vi(percentOf(part * 3, p))} m, không phải ${part} m.`),
    ]);
  }
  // sale: how many per cent off altogether
  const [a, b] = q.off;
  const off = (id, value, why) => ({ id, value, text: `Giảm ${vi(value)}%`, why });
  return pickSlips(off("right", q.total), [
    off("sum", a + b, `Không cộng ${a}% với ${b}%: hai số này tính trên hai giá khác nhau.`),
    off("left", q.left, `${vi(q.left)}% là phần còn phải trả.`),
    off("one", Math.max(a, b), "Cả hai phiếu đều được dùng."),
    off("mean", (a + b) / 2, "Không lấy trung bình: phiếu sau giảm tiếp giá đã giảm."),
    off("minus", Math.abs(a - b), "Cả hai phiếu đều làm giá giảm, không trừ cho nhau."),
  ]);
}
export const choiceOf = s => choices(s.job, s.round).find(c => c.id === s.guess) ?? null;

// ---------- state ----------
export const initialState = () => {
  const s = {
    job: "skill", round: 1, guess: "none", solved: false, done: 0,
    left: 0, right: 0, // the two pieces of jobs 1 and 2: flowers, or metres
    tape: 0, // m, where the 100% clip is fastened
    whole: 80, // the piece: m (free play: units of 10.000 đồng for money)
    part: 0, // m, the dyed edge
    percent: 25, // free play, when the percentage is what stays
    stage: 0, // job 5: how many of the two changes are finished
    used: 0, first: 0, // job 6: vouchers used, and which one went first
    keep: "percent", thing: "silk", dye: "indigo", motif: "lotus",
  };
  return openRound(s, "skill", 1);
};

/** Lay out question `n` of a job. Looks (dye, motif) and finished jobs stay as they are. */
export function openRound(s, job, n = 1) {
  const free = { whole: 80, part: 20, percent: 25 };
  Object.assign(s, { job: JOBS.includes(job) ? job : "skill", round: Math.min(ROUNDS, Math.max(1, Math.round(n) || 1)), guess: "none", solved: false, left: 0, right: 0, tape: 0, stage: 0, used: 0, first: 0, ...free });
  const q = ask(s);
  if (s.job === "free") s.round = 1;
  if (s.job === "skill") { s.left = q.a.all; s.right = q.b.all; }
  if (s.job === "same") { s.left = q.a.whole; s.right = q.b.whole; }
  if (s.job === "order") Object.assign(s, { whole: q.whole, part: q.kind === "percent" ? q.part : 0, tape: q.start });
  if (s.job === "roll") Object.assign(s, { whole: q.whole, part: q.part, tape: q.start });
  if (s.job === "wash") Object.assign(s, { whole: q.base, part: 0, tape: q.base });
  if (s.job === "sale") Object.assign(s, { whole: 0, part: 0 });
  return s;
}

export function makeGuess(s, id) {
  if (s.job === "free" || s.guess !== "none" || !choices(s.job, s.round).some(c => c.id === id)) return false;
  s.guess = id;
  return true;
}

// ---------- what the hand can move ----------
/** The handles that answer now. Before the guess, and once a question is finished, none does. */
export function handles(s) {
  if (s.job === "free") return ["whole", "part"];
  if (s.guess === "none" || s.solved) return [];
  if (s.job === "skill") return ["left", "right"];
  if (s.job === "same") return ["right"];
  if (s.job === "order") return ask(s).kind === "part" ? ["tape", "part"] : ["tape"];
  if (s.job === "roll") return ["tape"];
  if (s.job === "wash") return s.stage ? ["tape", "whole"] : ["whole"];
  return [];
}

/** Lengths a handle can take, and the few it likes to stop at. */
export function range(s, handle) {
  const q = ask(s);
  if (s.job === "skill") { const c = handle === "left" ? q.a : q.b; return { min: c.all, max: 100, step: c.d, stops: [100] }; }
  if (s.job === "same") return { ...PULL, step: 1, stops: [q.goal] };
  if (s.job === "order") return handle === "tape" ? { min: 5, max: q.axis, step: 1, stops: [q.whole] } : { min: 0, max: q.whole, step: 1, stops: s.tape === q.whole ? [q.part] : [] };
  if (s.job === "roll") return { min: 5, max: q.axis, step: 1, stops: [q.whole] };
  if (s.job === "wash") {
    const l = q.len;
    return handle === "tape" ? { min: 5, max: q.axis, step: 1, stops: [l[0], l[1]] } : { min: 5, max: q.axis, step: 1, stops: s.stage === 0 ? [l[1]] : s.tape === l[1] ? [l[2]] : [] };
  }
  if (handle === "whole") return { min: s.keep === "amount" ? Math.max(5, s.part) : 5, max: 100, step: 1, stops: [] };
  return { min: 0, max: s.whole, step: 1, stops: [] };
}

/** Move a handle to `value`; within `pull` of a stop it goes there. Returns true if anything changed. */
export function drag(s, handle, value, pull = 0) {
  if (!handles(s).includes(handle) || !Number.isFinite(value)) return false;
  const r = range(s, handle);
  const near = r.stops.filter(v => Math.abs(v - value) <= pull).sort((a, b) => Math.abs(a - value) - Math.abs(b - value))[0];
  const before = [s[handle], s.percent];
  if (s.job === "free" && handle === "part" && s.keep === "percent") {
    s.percent = Math.min(100, Math.max(0, Math.round((value / s.whole) * 100)));
  } else s[handle] = near ?? Math.min(r.max, Math.max(r.min, Math.round(value / r.step) * r.step));
  if (s.job === "free") { // keep the number that is not in charge close to the one that is
    if (s.keep === "percent") s.part = Math.round(percentOf(s.whole, s.percent));
    else s.percent = Math.round(percentRatio(s.part, s.whole));
  }
  return s[handle] !== before[0] || s.percent !== before[1];
}

/** Free play: switch between "the percentage stays" and "the amount stays". Both are whole numbers. */
export function setKeep(s, keep) {
  if (!KEEPS.includes(keep) || keep === s.keep) return false;
  s.keep = keep; // drag() has kept the other number rounded to match
  return true;
}

/** The question is answered by how things lie now. */
export function met(s) {
  const q = ask(s);
  if (!q || s.guess === "none") return false;
  if (s.job === "skill") return s.left === 100 && s.right === 100;
  if (s.job === "same") return s.right === q.goal;
  if (s.job === "order") return s.tape === q.whole && s.part === q.part;
  if (s.job === "roll") return s.tape * q.p === q.part * 100;
  if (s.job === "wash") return s.stage === 1 && s.whole === q.len[2];
  return s.used === 2;
}

function finish(s) {
  s.solved = true;
  s.done |= 1 << JOBS.indexOf(s.job);
  if (s.job === "wash") s.tape = ask(s).base; // the tape goes back to the first length, to read the end result
  return "solved";
}

/** The hand let go: "solved", "stage" (first change of job 5 finished) or "". */
export function settle(s) {
  if (s.solved || s.job === "free") return "";
  if (met(s)) return finish(s);
  if (s.job === "wash" && s.guess !== "none" && s.stage === 0 && s.whole === ask(s).len[1]) { s.stage = 1; return "stage"; }
  return "";
}

/** Job 6: put voucher i (0 or 1) on the price. Returns "", "used" or "solved". */
export function useCoupon(s, i) {
  if (s.job !== "sale" || s.guess === "none" || s.used >= 2 || (i !== 0 && i !== 1) || (s.used === 1 && i === s.first)) return "";
  if (s.used === 0) s.first = i;
  s.used++;
  return met(s) ? finish(s) : "used";
}
/** Prices in đồng: before, after the first voucher, after the second. */
export function prices(s) {
  const q = ask(s);
  const off = s.first ? [q.off[1], q.off[0]] : q.off;
  const after = percentOf(q.price, 100 - off[0]);
  return { off, price: [q.price, after, percentOf(after, 100 - off[1])] };
}
export const couponLeft = (s, i) => s.job === "sale" && (s.used === 0 || (s.used === 1 && i !== s.first));

/** Free play: whole, part and their percentage, as whole numbers n / d. */
export function freeFacts(s) {
  const unit = s.thing === "money" ? MONEY_STEP : 1;
  const whole = s.whole * unit;
  const part = s.keep === "percent" ? percentOf(whole, s.percent) : s.part * unit;
  return { whole, part, ratio: s.keep === "percent" ? [s.percent, 100] : [s.part, s.whole], bar: s.keep === "percent" ? percentOf(s.whole, s.percent) : s.part };
}
export const measureText = (s, v) => (s.job === "free" ? s.thing === "money" : s.job === "sale") ? `${vi(v, 0)} đồng` : `${vi(v)} m`;

// ---------- words ----------
const wet = c => (c > 0 ? `nhúng nước thì dãn thêm ${c}%` : `phơi khô thì co lại ${-c}%`);
const compare = (a, b, more, same, less) => (a > b ? more : a < b ? less : same);

/** The one sentence that is always true of the tape as it lies now: "14 m là 35% của 40 m". */
export function reading(s) {
  if (s.job === "free") { const f = freeFacts(s); return `${measureText(s, f.part)} là ${said(...f.ratio)} của ${measureText(s, f.whole)}`; }
  if (s.guess === "none") return "";
  const q = ask(s);
  if (s.job === "skill") return "";
  if (s.job === "same") return `${q.b.p}% của ${s.right} m là ${vi(percentOf(s.right, q.b.p))} m, cần ${vi(q.k * percentOf(q.a.whole, q.a.p))} m`;
  if (s.job === "order") return `${s.part} m là ${said(s.part, s.tape)} của ${s.tape} m`;
  if (s.job === "roll") return `${q.p}% của ${s.tape} m là ${vi(percentOf(s.tape, q.p))} m`;
  if (s.job === "wash") return `${s.whole} m là ${said(s.whole, s.tape)} của ${s.tape} m`;
  const { price } = prices(s);
  const now = price[s.used];
  return `${vi(now)} đồng là ${said(now, price[0])} của ${vi(price[0])} đồng`;
}

/** What the silkworm says: { text, tone: "ask" | "do" | "warn" | "good" }. */
export function story(s) {
  const say = (text, tone = "do") => ({ text, tone });
  if (s.job === "free") {
    const f = freeFacts(s), [all, some] = s.thing === "money" ? ["cả số tiền", "phần tô màu"] : ["cả tấm", "phần nhuộm"];
    return say(s.keep === "percent"
      ? `Kéo cuộn lụa để đổi ${all}: số phần trăm đứng yên ở ${s.percent}%, còn ${some} đổi theo.`
      : `Kéo cuộn lụa để đổi ${all}: ${some} vẫn là ${measureText(s, f.part)}, còn số phần trăm đổi theo.`);
  }
  const q = ask(s);
  const c = choiceOf(s);
  const lead = !c ? "" : c.right ? "Em đoán đúng! " : "Khác với em đoán. ";
  const why = c && !c.right && c.why ? ` ${c.why}` : "";
  const end = text => say(lead + text + why, "good");

  if (s.job === "skill") {
    const { a, b } = q, [A, B] = [NAMES.a, NAMES.b];
    if (!c) return say(`${A} thêu ${a.all} bông hoa, đẹp ${a.good} bông. ${B} thêu ${b.all} bông, đẹp ${b.good} bông. Ai khéo tay hơn?`, "ask");
    if (s.solved) return end(`Cùng 100 bông thì ${A} đẹp ${a.per}, ${B} đẹp ${b.per}. ${compare(a.per, b.per, `${a.per}% lớn hơn ${b.per}%: ${A} khéo hơn.`, `Đều là ${a.per}%: hai bạn khéo như nhau.`, `${b.per}% lớn hơn ${a.per}%: ${B} khéo hơn.`)}`);
    if (s.left === a.all && s.right === b.all) return say("Hai bạn thêu số bông khác nhau nên khó so. Kéo đầu mỗi tấm tới 100 bông, tay nghề vẫn giữ nguyên.");
    const [me, name, n] = s.left < 100 && (s.right === 100 || s.right === b.all) ? [a, A, s.left] : [b, B, s.right];
    if (n === 100 || n === me.all) return say(`${name === A ? B : A} đủ 100 bông rồi. Kéo tiếp tấm của ${name}.`);
    return say(`${name}: cứ ${me.d} bông thì đẹp ${me.g}, nên ${n} bông thì đẹp ${(n / me.d) * me.g}. Kéo tiếp tới 100 bông.`);
  }

  if (s.job === "same") {
    const { a, b, k, goal } = q;
    const pa = percentOf(a.whole, a.p), pb = percentOf(b.whole, b.p), now = percentOf(s.right, b.p), aim = k * pa;
    if (!c) return say(`Tấm trên dài ${a.whole} m, nhuộm ${a.p}%. Tấm dưới dài ${b.whole} m, nhuộm ${b.p}%. Phần nhuộm nào dài hơn?`, "ask");
    if (s.solved) return say(k === 1
      ? `${b.p}% của ${goal} m là ${vi(aim)} m, bằng phần nhuộm ở tấm trên. Số phần trăm vẫn là ${b.p}%, chỉ có cả tấm ${compare(goal, b.whole, "dài ra", "", "ngắn lại")}.`
      : `${b.p}% của ${goal} m là ${vi(aim)} m, gấp đôi ${vi(pa)} m. Số phần trăm không đổi: cả tấm gấp đôi thì phần nhuộm gấp đôi.`, "good");
    if (s.right === b.whole) return say(`${lead}${a.p}% của ${a.whole} m là ${vi(pa)} m, ${b.p}% của ${b.whole} m ${pa === pb ? "cũng là" : "là"} ${vi(pb)} m. ${k === 1 ? "Giờ kéo cuộn của tấm dưới cho hai phần nhuộm dài bằng nhau." : `Giờ kéo cuộn của tấm dưới cho phần nhuộm dài gấp đôi, là ${vi(aim)} m.`}`, c.right ? "do" : "warn");
    return say(`${b.p}% của ${s.right} m là ${vi(now)} m, còn ${now < aim ? "ngắn hơn" : "dài hơn"} ${vi(aim)} m. Kéo cuộn cho cả tấm ${now < aim ? "dài thêm" : "ngắn lại"}.`);
  }

  if (s.job === "order") {
    const { whole, part, p, kind, start } = q;
    if (kind === "percent") {
      if (!c) return say(`Tấm lụa dài ${whole} m, đã nhuộm ${part} m. Đã nhuộm bao nhiêu phần trăm tấm lụa?`, "ask");
      if (s.solved) return end(`${part} m là ${said(part, whole)} của ${whole} m.`);
      if (s.tape === start) return say("Thước co dãn chia đều từ 0% đến 100%. Kéo kẹp 100% tới chỗ hết tấm lụa, rồi đọc số ở mép nhuộm.");
      return say(`Kẹp ở ${s.tape} m thì ${part} m là ${said(part, s.tape)} của ${s.tape} m. Nhưng cả tấm lụa dài ${whole} m: kẹp 100% phải ở đó.`, "warn");
    }
    if (!c) return say(`Khách đặt nhuộm ${p}% của tấm lụa dài ${whole} m. Phải nhuộm mấy mét?`, "ask");
    if (s.solved) return end(`${p}% của ${whole} m là ${part} m.`);
    if (s.tape !== whole) {
      if (s.part === 0 && s.tape === start) return say(`Kéo kẹp 100% tới chỗ hết tấm lụa, rồi kéo chổi nhuộm tới vạch ${p}%.`);
      if (s.part * 100 === p * s.tape && s.part) return say(`Đúng vạch ${p}%, nhưng đó là ${p}% của ${s.tape} m. Khách đặt ${p}% của cả tấm ${whole} m.`, "warn");
      return say(`Kẹp 100% đang ở ${s.tape} m, mà cả tấm lụa dài ${whole} m. Kéo kẹp tới chỗ hết tấm lụa.`, "warn");
    }
    if (s.part === 0) return say(`Kẹp đúng rồi: 100% là cả tấm ${whole} m. Giờ kéo chổi nhuộm tới vạch ${p}%.`);
    return say(`${s.part} m là ${said(s.part, whole)} của ${whole} m, ${s.part < part ? "chưa tới" : "quá"} ${p}%. Kéo chổi ${s.part < part ? "thêm" : "lùi lại"} tới vạch ${p}%.`, "warn");
  }

  if (s.job === "roll") {
    const { p, part, whole, start } = q;
    if (!c) return say(`Khúc lụa ${part} m này là ${p}% của cả cuộn. Cả cuộn dài bao nhiêu mét?`, "ask");
    if (s.solved) return end(`Cả cuộn dài ${whole} m, vì ${p}% của ${whole} m là ${part} m.`);
    if (s.tape === start) return say(`Kéo kẹp để thước dãn ra, tới khi vạch ${p}% trùng mép khúc lụa ${part} m. Khi đó kẹp 100% chỉ chỗ hết cuộn.`);
    const now = percentOf(s.tape, p);
    return say(`Nếu cả cuộn dài ${s.tape} m thì ${p}% là ${vi(now)} m, ${now < part ? "ngắn hơn" : "dài hơn"} khúc ${part} m. ${now < part ? "Kéo thước dãn thêm." : "Thu thước bớt lại."}`, "warn");
  }

  if (s.job === "wash") {
    const { len: [l0, l1, l2], change: [c1, c2] } = q;
    const d1 = Math.abs(l1 - l0), d2 = Math.abs(l2 - l1), verb = x => (x > 0 ? "thêm" : "bớt");
    if (!c) return say(`Tấm lụa dài ${l0} m. ${cap(wet(c1))}, rồi ${wet(c2)}. Cuối cùng nó thế nào so với lúc đầu?`, "ask");
    if (s.solved) return end(`Lần đầu ${verb(c1)} ${d1} m (${Math.abs(c1)}% của ${l0} m). Lần sau ${verb(c2)} ${d2} m (${Math.abs(c2)}% của ${l1} m). Còn lại ${l2} m, ${compare(l2, l0, "dài hơn", "đúng bằng", "ngắn hơn")} lúc đầu.`.replace("Còn lại", l2 > l0 ? "Thành" : "Còn"));
    const goal = 100 + (s.stage ? c2 : c1);
    const step = s.stage ? c2 : c1, size = Math.abs(step);
    if (s.stage === 0) {
      if (s.whole === l0) return say(`${step > 0 ? `Nhúng nước: kéo cuộn cho lụa dài thêm ${size}%, tức là tới vạch ${goal}%.` : `Phơi khô: kéo cuộn cho lụa co lại ${size}%, tức là còn ${goal}%.`}`);
      if (s.whole * 100 === size * l0) return say(`Đó là bằng ${size}% lúc đầu. ${step > 0 ? "Dãn thêm" : "Co lại"} ${size}% thì phải bằng ${goal}% lúc đầu.`, "warn");
      return say(`Lụa đang dài bằng ${said(s.whole, l0)} lúc đầu. ${step > 0 ? "Dãn thêm" : "Co lại"} ${size}% thì phải bằng ${goal}%.`, "warn");
    }
    if (s.whole === l1 && s.tape !== l1) return say(`Giờ lụa dài ${l1} m. ${step > 0 ? "Nhúng nước" : "Phơi khô"}, nó ${step > 0 ? "dãn thêm" : "co lại"} ${size}% của chính nó. Kéo kẹp 100% tới ${l1} m trước.`);
    if (s.whole === l1) return say(`Bây giờ 100% là ${l1} m. Kéo cuộn cho lụa ${step > 0 ? "dãn tới" : "co về"} vạch ${goal}%.`);
    if (s.tape !== l1 && s.whole - l1 === (step * l0) / 100) return say(`Em vừa ${verb(step)} ${Math.abs(s.whole - l1)} m, là ${size}% của ${l0} m lúc đầu. Nhưng ${size}% phải tính trên ${l1} m. Kéo kẹp 100% tới ${l1} m.`, "warn");
    if (s.tape !== l1) return say(`Kẹp 100% đang ở ${s.tape} m. Trước khi ${step > 0 ? "nhúng nước" : "phơi"}, lụa dài ${l1} m: kéo kẹp tới đó.`, "warn");
    return say(`${s.whole} m là ${said(s.whole, l1)} của ${l1} m. ${step > 0 ? "Dãn thêm" : "Co lại"} ${size}% thì phải là ${goal}%: kéo cuộn tới đó.`, "warn");
  }

  const { off, price } = prices(s);
  const [a, b] = q.off;
  if (!c) return say(`${cap(q.item)} giá ${vi(q.price)} đồng. Giảm ${a}%, rồi giảm tiếp ${b}% trên giá mới. Tất cả là giảm bao nhiêu phần trăm?`, "ask");
  if (s.used === 0) return say("Kéo từng phiếu thả lên dải lụa giá tiền, hoặc chạm vào phiếu.");
  if (s.used === 1) return say(`Phiếu ${off[0]}% cắt đi ${vi(price[0] - price[1])} đồng. Bây giờ ${vi(price[1])} đồng mới là 100%. Dán tiếp phiếu ${off[1]}%.`);
  return end(`Phiếu ${off[1]}% chỉ tính trên ${vi(price[1])} đồng. Còn ${vi(price[2])} đồng, là ${vi(q.left)}% giá đầu: giảm ${vi(q.total)}%.`);
}

/** The calculation as written in class; shown once the learner has found the answer by hand. */
export function mathOf(s) {
  if (s.job === "free") {
    const f = freeFacts(s), [n, d] = f.ratio, r = simplify(n, d), dec = (n * 10000) % d === 0;
    const list = [tagText(n, d)];
    if (s.keep === "percent") list.push(`${n}/100`);
    if (!list.includes(`${r[0]}/${r[1]}`) && r[1] > 1) list.push(`${r[0]}/${r[1]}`);
    if (dec) list.push(vi(n / d, 4));
    return { rule: `1% của ${measureText(s, f.whole)} là ${measureText(s, f.whole / 100)}`, lines: [list[0].startsWith("≈") ? `${list.slice(1).join(" = ")} ${list[0]}` : list.join(" = ")] };
  }
  if (!s.solved) return null;
  const q = ask(s);
  if (s.job === "skill") return { rule: "Tỉ số phần trăm của số bông đẹp và số bông đã thêu", lines: [`${NAMES.a}: ${divisionText(q.a.good, q.a.all)}`, `${NAMES.b}: ${divisionText(q.b.good, q.b.all)}`] };
  const times = (whole, p) => `${vi(whole)} × ${p} : 100 = ${vi(percentOf(whole, p))}`;
  if (s.job === "same") return { rule: "Giá trị phần trăm của một số", lines: [`${times(q.a.whole, q.a.p)} (m)`, `${times(q.goal, q.b.p)} (m)`] };
  if (s.job === "order" && q.kind === "percent") return { rule: `Tỉ số phần trăm của ${q.part} và ${q.whole}`, lines: [divisionText(q.part, q.whole)] };
  if (s.job === "order") return { rule: `Tìm ${q.p}% của ${q.whole}`, lines: [`${times(q.whole, q.p)} (m)`] };
  if (s.job === "roll") return { rule: `Tìm một số, biết ${q.p}% của số đó là ${q.part}`, lines: [`${q.part} × 100 : ${q.p} = ${q.whole} (m)`] };
  if (s.job === "wash") return { rule: `Hai lần tính trên hai số khác nhau: ${q.len[0]} rồi ${q.len[1]}`, lines: [`${times(q.len[0], 100 + q.change[0])} (m)`, `${times(q.len[1], 100 + q.change[1])} (m)`] };
  const { off, price } = prices(s);
  return { rule: "Phần còn phải trả", lines: [`${times(price[0], 100 - off[0])} (đồng)`, `${times(price[1], 100 - off[1])} (đồng)`] };
}

/** For the panel: what counts as 100 %, the part in question, their ratio, and the same ratio written otherwise. */
export function board(s) {
  const ratio = (part, whole, unit) => {
    const r = simplify(part, whole);
    return [unit(whole), unit(part), tagText(part, whole), `${r[1] === 1 ? r[0] : `${r[0]}/${r[1]}`}${(part * 10000) % whole === 0 ? ` = ${vi(part / whole, 4)}` : ""}`];
  };
  const metre = v => `${vi(v)} m`;
  const q = ask(s);
  if (s.job === "free") { const f = freeFacts(s), out = ratio(...f.ratio, String); return [measureText(s, f.whole), measureText(s, f.part), out[2], out[3]]; }
  if (s.guess === "none") return ["?", "?", "?", "?"];
  if (s.job === "skill") return [`100 bông`, s.solved ? `${q.a.per} và ${q.b.per} bông` : "?", s.solved ? `${q.a.per}% và ${q.b.per}%` : "?", s.solved ? [q.a, q.b].map(c => `${c.g}/${c.d}`).join(" và ") : "?"];
  if (s.job === "same") { const r = ratio(q.b.p, 100, String); return [metre(s.right), metre(percentOf(s.right, q.b.p)), r[2], r[3]]; }
  if (s.job === "order") return ratio(s.part, s.tape, metre);
  if (s.job === "roll") { const r = ratio(q.p, 100, String); return [metre(s.tape), metre(percentOf(s.tape, q.p)), r[2], r[3]]; }
  if (s.job === "wash") return ratio(s.whole, s.tape, metre);
  const { price } = prices(s);
  return ratio(price[s.used], price[0], v => `${vi(v)} đồng`);
}

// ---------- untrusted state ----------
/** Rebuild a saved state step by step from what a learner could have done; anything else is dropped. */
export function sanitize(incoming, base = initialState()) {
  const out = { ...base };
  if (!incoming || typeof incoming !== "object") return out;
  const own = key => (Object.hasOwn(incoming, key) ? incoming[key] : undefined);
  const oneOf = (list, key) => (list.includes(own(key)) ? own(key) : base[key]);
  const whole = key => (Number.isFinite(own(key)) ? Math.round(own(key)) : NaN);
  openRound(out, oneOf(JOBS, "job"), whole("round") || 1);
  const done = Number.isFinite(own("done")) ? Math.min(63, Math.max(0, whole("done"))) : 0;
  out.done = done;
  out.keep = oneOf(KEEPS, "keep");
  out.thing = oneOf(THINGS, "thing");
  out.dye = oneOf(DYES, "dye");
  out.motif = oneOf(MOTIFS, "motif");
  if (out.job === "free") {
    const n = (key, lo, hi, dflt) => (Number.isFinite(whole(key)) ? Math.min(hi, Math.max(lo, whole(key))) : dflt);
    out.whole = n("whole", 5, 100, out.whole);
    out.part = n("part", 0, out.whole, Math.min(out.part, out.whole));
    out.percent = n("percent", 0, 100, out.percent);
    return out;
  }
  if (typeof own("guess") !== "string" || !makeGuess(out, own("guess"))) return out;
  const solved = own("solved") === true;
  if (out.job === "sale") {
    const first = own("first") === 1 ? 1 : 0;
    const used = Math.min(2, Math.max(0, whole("used") || 0));
    if (used > 0) useCoupon(out, first);
    if (used > 1) useCoupon(out, 1 - first);
    return out;
  }
  if (solved) {
    putAnswer(out);
    settle(out);
    return out;
  }
  if (out.job === "wash" && own("stage") === 1) { drag(out, "whole", ask(out).len[1]); settle(out); }
  for (const h of handles(out)) drag(out, h, whole(h));
  settle(out); // a first change of job 5 that was reached but not let go
  if (out.solved) { // lies like the answer but was never let go: back to the start of the question
    openRound(out, out.job, out.round);
    makeGuess(out, own("guess"));
    out.done = done;
  }
  return out;
}

/** The solved picture of a question. */
function putAnswer(s) {
  const q = ask(s);
  if (s.job === "skill") s.left = s.right = 100;
  if (s.job === "same") s.right = q.goal;
  if (s.job === "order") Object.assign(s, { tape: q.whole, part: q.part });
  if (s.job === "roll") s.tape = q.whole;
  if (s.job === "wash") Object.assign(s, { stage: 1, whole: q.len[2] });
}

/** The answer of a solved question as one number (see the event "round-solved" in the manifest). */
export function answerValue(s) {
  const q = ask(s);
  if (s.job === "skill") return Math.max(q.a.per, q.b.per);
  if (s.job === "same") return q.goal;
  if (s.job === "order") return q.kind === "percent" ? Math.round((q.part * 10000) / q.whole) / 100 : q.part;
  if (s.job === "roll") return q.whole;
  if (s.job === "wash") return q.len[2];
  return s.job === "sale" ? q.total : 0;
}
