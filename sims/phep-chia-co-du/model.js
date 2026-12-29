// Sharing out, and what is left over. One idea behind every picture: n things, a divisor d, and
// containers. In a "share" the containers are d squirrels and every squirrel must hold the same;
// in a "pack" each container takes d things. Both are the same division, n = d × q + r with 0 ≤ r < d.
//
// What lies on the pile is never stored: it is n minus what the containers hold, so nothing can be
// lost. Everything the learner does goes through act(), from the scene and from the panel alike; it
// returns the list of things that happened.

export const MAX_A = 60; // things on the stump in the free part
export const MAX_B = 10;
export const MAX_BIG = 9999; // column division
export const MAX_BIG_B = 99;
export const MAX_BOATS = 6;

export const MODES = ["share", "pack", "fix", "boat", "ring", "lost", "column", "free"];
export const JOBS = MODES.slice(0, 7);
export const KINDS = ["share", "pack", "column"]; // what the free part can do
export const ITEMS = {
  chestnut: { name: "hạt dẻ", unit: "hạt" },
  berry: { name: "quả dâu", unit: "quả" },
  candy: { name: "viên kẹo", unit: "viên" },
};
export const SEASONS = ["autumn", "spring", "winter"];

// ---------- division ----------

/** Whole number in [lo, hi]; anything forged becomes lo. */
export const whole = (v, lo, hi) => {
  const r = typeof v === "number" || typeof v === "string" ? Math.round(Number(v)) : NaN;
  return Number.isFinite(r) ? Math.min(hi, Math.max(lo, r)) : lo;
};

/** Quotient and remainder, or null when the division is not defined (b = 0, negatives, non-integers). */
export function divide(a, b) {
  if (!Number.isInteger(a) || !Number.isInteger(b) || a < 0 || b <= 0) return null;
  const quotient = Math.floor(a / b);
  return { quotient, remainder: a - b * quotient };
}

/** a ⋮ b: the remainder is 0. False when the division is not defined. */
export const divisible = (a, b) => divide(a, b)?.remainder === 0;

/**
 * Long division (đặt tính) digit by digit. Each step: bring down a digit to get `partial`,
 * partial : b = q (one quotient digit), product = q × b, remainder = partial − product.
 * Leading steps whose quotient digit would be 0 are merged into the first step, as on paper
 * (765 : 9 starts with 76, not 7). `col` is the index of the last dividend digit used.
 */
export function longDivision(a, b) {
  if (!divide(a, b)) return null;
  let rem = 0;
  const all = String(a)
    .split("")
    .map((ch, col) => {
      const digit = Number(ch);
      const partial = rem * 10 + digit;
      const q = Math.floor(partial / b);
      rem = partial - q * b;
      return { col, digit, partial, q, product: q * b, remainder: rem };
    });
  let first = all.findIndex(s => s.q > 0);
  if (first < 0) first = all.length - 1; // a < b: one step, quotient 0
  const steps = all.slice(first);
  return { steps, quotient: Number(steps.map(s => s.q).join("")), remainder: rem };
}

/** Judge a written answer: "correct", "remainder-too-big" (a = b·q + r but r ≥ b) or "wrong". */
export function check(a, b, q, r) {
  const d = divide(a, b);
  if (!d) return "wrong";
  if (q === d.quotient && r === d.remainder) return "correct";
  if (Number.isInteger(q) && Number.isInteger(r) && q >= 0 && r >= b && b * q + r === a) return "remainder-too-big";
  return "wrong";
}

/** The sentence as the textbook writes it; a remainder of 0 is not written. */
export const sentence = (n, d, q, r) => `${n} : ${d} = ${q}${r ? ` (dư ${r})` : ""}`;

const mix = (...v) => v.reduce((h, x) => { h = Math.imul(h ^ (x + 0x9e37), 0x45d9f3b); return (h ^ (h >>> 13)) >>> 0; }, 0x2f6f);

/** Three written answers [q, r], one right; the others are mistakes children make. `wrong` picks them by hand. */
export function choices(n, d, wrong = []) {
  const { quotient: q, remainder: r } = divide(n, d);
  const out = [[q, r]];
  const add = (a, b) => { if (out.length < 3 && a >= 0 && b >= 0 && !out.some(([x, y]) => x === a && y === b)) out.push([a, b]); };
  for (const w of wrong) add(...w);
  if (r) add(q, 0); // forgot what is left over
  if (q) add(q - 1, r + d); // stopped one round too early
  add(q + 1, r);
  add(q, r + 1);
  const turn = mix(n, d) % 3; // where the right one stands changes from question to question
  return [...out.slice(turn), ...out.slice(0, turn)];
}

/** A new division for the free part: divisor 2..9 in the tables, at most 60 things, not the one on show. */
export function newQuestion(rand, current = {}) {
  for (;;) {
    const b = 2 + Math.floor(rand() * 8);
    const a = b * (1 + Math.floor(rand() * 9)) + Math.floor(rand() * b);
    if (a <= MAX_A && (a !== current.a || b !== current.b)) return { a, b };
  }
}

/** A new long division: 3 or 4 digit dividend, divisor 2..9 (mostly) or two digits. */
export function newLong(rand) {
  const bigB = rand() < 0.7 ? 2 + Math.floor(rand() * 8) : 11 + Math.floor(rand() * 25);
  return { bigA: 100 + Math.floor(rand() * 9900), bigB };
}

// ---------- the jobs ----------
// picks: answers to guess from. ask: a last question after the work is done.

const DATA = {
  share: [
    { n: 13, d: 4, ask: "write", wrong: [[3, 0], [1, 3]] },
    { n: 12, d: 4, ask: "name" },
    { n: 23, d: 5, picks: [3, 4, 5], ask: "write", wrong: [[4, 0], [3, 8]] },
  ],
  pack: [
    { n: 13, d: 4, picks: [2, 3, 4], ask: "unit" },
    { n: 20, d: 5, picks: [3, 4, 5], ask: "write", wrong: [[3, 5], [5, 4]] },
    { n: 22, d: 6, picks: [3, 4, 5], ask: "write", wrong: [[3, 0], [2, 10]] },
  ],
  // what Sóc Con wrote: q each and r on the pile
  fix: [
    { n: 17, d: 5, q: 2, r: 7, ask: "write", wrong: [[2, 7], [3, 7]] },
    { n: 12, d: 3, q: 3, r: 3, ask: "most" },
    { n: 14, d: 4, q: 3, r: 2 },
  ],
  boat: [
    { n: 17, d: 5, picks: [3, 4, 5] },
    { n: 15, d: 5, picks: [2, 3, 4] },
    { n: 17, d: 5, picks: [2, 3, 4], sell: true },
  ],
  // from n to n + one more lap; `stones`: the learner decides how many stones the ring needs
  ring: [
    { d: 4, from: 11, to: 16, picks: [0, 1, 4], ask: "all" },
    { d: 5, from: 5, to: 10, picks: [4, 5, 6], stones: true },
    { d: 6, from: 15, to: 21, picks: [0, 3, 9], lap: true },
  ],
  lost: [
    { d: 4, q: 5, r: 3, picks: [12, 20, 23], ask: "calc" },
    { d: 5, q: 3, r: 4, picks: [18, 19, 20], most: true },
  ],
  column: [{ n: 52, d: 4 }, { n: 97, d: 4 }, { n: 613, d: 6 }],
};
export const ROUNDS = { ...Object.fromEntries(JOBS.map(j => [j, DATA[j].length])), free: 1 };
export const LOST_MAX = 45;

export const roundOf = s => (s.mode === "free" ? null : DATA[s.mode][s.round - 1]);
/** Which kind of work is on the clearing right now. */
export const workOf = s => (s.mode === "free" ? s.kind : s.mode === "fix" ? "share" : s.mode === "boat" && roundOf(s).sell ? "pack" : s.mode);
export const itemOf = s => ITEMS[s.item] ?? ITEMS.chestnut;
export const target = r => r.d * r.q + r.r;
const sum = list => list.reduce((x, y) => x + y, 0);

// ---------- state ----------

export const initialState = () => ({
  mode: "share",
  round: 1,
  step: "guess", // "guess" | "act" | "ask" | "done"
  guess: "", // what was picked before seeing, "" = nothing yet
  tried: [], // wrong answers already pressed in this question
  told: "", // what the last try showed, see talk()
  n: 13, // how many things there are = số bị chia
  d: 4, // squirrels, or places in one box or boat = số chia
  got: [0, 0, 0, 0], // things held by each squirrel, box or boat
  stones: 0, // stones laid in the ring
  digits: [], // digits of the quotient found so far in the column division
  kind: "share", // free part: what to do
  a: 25, // free part: the numbers chosen
  b: 4,
  bigA: 765,
  bigB: 4,
  letters: false, // free part: also write a = b × q + r (grade 6)
  lamps: "0000000", // jobs finished
  item: "chestnut",
  season: "autumn",
});

/** Start a round. What the learner has earned and chosen is kept. */
export function open(s, mode, round = 1) {
  s.mode = MODES.includes(mode) ? mode : "share";
  s.round = Number.isInteger(round) && round >= 1 && round <= ROUNDS[s.mode] ? round : 1;
  const r = roundOf(s);
  Object.assign(s, { step: "guess", guess: "", tried: [], told: "", got: [], stones: 0, digits: [] });
  if (s.mode === "free") Object.assign(s, { step: "act", n: s.kind === "column" ? s.bigA : s.a, d: s.kind === "column" ? s.bigB : s.b });
  else Object.assign(s, { n: r.n ?? r.from ?? 0, d: r.d });
  const work = workOf(s);
  if (work === "share") s.got = Array(s.d).fill(s.mode === "fix" ? r.q : 0);
  if (work === "ring" && !r.stones) s.stones = s.d;
  if (work === "column") s.step = "act";
}

/** The free part's own controls were moved: take the numbers and begin again. */
export function setFree(s) {
  if (!KINDS.includes(s.kind)) s.kind = "share";
  Object.assign(s, { a: whole(s.a, 0, MAX_A), b: whole(s.b, 0, MAX_B), bigA: whole(s.bigA, 0, MAX_BIG), bigB: whole(s.bigB, 2, MAX_BIG_B) });
  if (s.mode === "free") open(s, "free");
}

/** What still lies on the pile. */
export const leftOf = s => s.n - sum(s.got);

/** Everything there is, by place: what is drawn must be exactly this. */
export function heaps(s) {
  const work = workOf(s);
  if (work === "column") return { got: [], left: 0 };
  if (work === "ring" || work === "lost") { const { quotient: q, remainder: r } = divide(s.n, s.d); return { got: Array(q).fill(s.d), left: r }; }
  return { got: s.got, left: leftOf(s) };
}

/**
 * Which container each drawn thing sits in (-1 = the pile). Things stay where they are; the one in
 * the learner's hand goes first, then the last ones of the pile.
 */
export function place(loc, n, got, hand = -1) {
  const out = Array.from({ length: n }, (_, i) => (Number.isInteger(loc[i]) && loc[i] >= 0 && loc[i] < got.length ? loc[i] : -1));
  const count = got.map((_, c) => out.filter(v => v === c).length);
  const move = (i, to) => { if (out[i] >= 0) count[out[i]]--; out[i] = to; if (to >= 0) count[to]++; };
  got.forEach((want, c) => {
    if (count[c] > want && out[hand] === c) move(hand, -1);
    for (let i = n - 1; i >= 0 && count[c] > want; i--) if (out[i] === c) move(i, -1);
  });
  got.forEach((want, c) => {
    if (count[c] < want && hand >= 0 && hand < n && out[hand] === -1) move(hand, c);
    for (let i = n - 1; i >= 0 && count[c] < want; i--) if (out[i] === -1) move(i, c);
  });
  return out;
}

// ---------- questions and answers ----------

const list = (...v) => v.map(([value, text]) => ({ value: String(value), text }));
const each = (values, text = String) => values.map(v => ({ value: String(v), text: text(v) }));
const upTo = (lo, hi) => Array.from({ length: hi - lo + 1 }, (_, i) => lo + i).join(", ");

function guessPicks(s) {
  const r = roundOf(s);
  const { unit } = itemOf(s);
  if (!r || s.mode === "column") return [];
  if (s.mode === "share") return r.picks ? each(r.picks, v => `${v} ${unit}`) : list(["even", "Vừa hết"], ["rest", "Còn thừa"]);
  if (s.mode === "fix") return list(["yes", "Đúng rồi"], ["no", "Chưa đúng"]);
  if (workOf(s) === "pack") return each(r.picks, v => `${v} hộp`);
  if (s.mode === "boat") return each(r.picks, v => `${v} thuyền`);
  if (s.mode === "ring") return each(r.picks, v => (r.stones ? `${v} hòn đá` : `Dư ${v}`));
  return each(r.picks, v => `${v} ${unit}`);
}

/** The question after the work: its right answer and the choices. */
function askPicks(s) {
  const r = roundOf(s);
  const kind = s.mode === "free" ? "write" : r.ask;
  const { quotient: q } = divide(s.n, s.d) ?? {};
  const { unit } = itemOf(s);
  if (kind === "write") return choices(s.n, s.d, r?.wrong).map(([a, b]) => ({ value: `${a},${b}`, text: sentence(s.n, s.d, a, b), right: check(s.n, s.d, a, b) === "correct" }));
  if (kind === "name") return list(["even", "Phép chia hết"], ["rest", "Phép chia có dư"]).map(o => ({ ...o, right: (o.value === "even") === divisible(s.n, s.d) }));
  if (kind === "unit") return list(["friend", `${q} bạn`], ["box", `${q} hộp`], ["thing", `${q} ${unit}`]).map(o => ({ ...o, right: o.value === "box" }));
  if (kind === "most") return each([s.d - 2, s.d - 1, s.d]).map(o => ({ ...o, right: Number(o.value) === s.d - 1 }));
  if (kind === "all") return list(["from1", upTo(1, s.d)], ["right", upTo(0, s.d - 1)], ["both", upTo(0, s.d)]).map(o => ({ ...o, right: o.value === "right" }));
  if (kind === "calc") return list(["sum", `${r.d} + ${r.q} + ${r.r}`], ["swap", `${r.d} × ${r.r} + ${r.q}`], ["right", `${r.d} × ${r.q} + ${r.r}`]).map(o => ({ ...o, right: o.value === "right" }));
  return [];
}

/** The answers to pick from now: [{ value, text }], [] when there is nothing to pick. */
export const picks = s => (s.step === "guess" ? guessPicks(s) : s.step === "ask" ? askPicks(s).map(({ value, text }) => ({ value, text })) : []);
export const rightAnswer = s => askPicks(s).find(o => o.right)?.value ?? "";

/** Did the guess turn out right? null when nothing was guessed. */
export function guessRight(s) {
  if (!s.guess) return null;
  const r = roundOf(s);
  const { quotient: q, remainder } = divide(r.n ?? r.from, r.d) ?? {};
  if (s.mode === "share") return r.picks ? Number(s.guess) === q : (s.guess === "rest") === remainder > 0;
  if (s.mode === "fix") return (s.guess === "yes") === (check(r.n, r.d, r.q, r.r) === "correct");
  if (workOf(s) === "pack") return Number(s.guess) === q;
  if (s.mode === "boat") return Number(s.guess) === boatsFor(r.n, r.d);
  if (s.mode === "ring") return Number(s.guess) === (r.stones ? r.d : r.lap ? remainder : (r.from + 1) % r.d);
  return Number(s.guess) === target(r);
}
export const guessText = s => guessPicks(s).find(o => o.value === s.guess)?.text ?? "";

/** The fewest boats that carry everybody: one more than the full ones as soon as anybody is left. */
export const boatsFor = (n, d) => Math.ceil(n / d);

/**
 * Every button of the moment: { id, text, main?, off?, quiet?, group? }. Scene and panel share this
 * list; a quiet one is only in the panel, because the scene has the thing itself to touch.
 */
export function moves(s) {
  const out = picks(s).map(o => ({ id: `pick:${o.value}`, text: o.text, off: s.tried.includes(o.value) }));
  const { unit } = itemOf(s);
  if (s.step === "done") {
    if (s.mode === "free") out.push({ id: "again", text: "Chia lại" }, { id: "random", text: "Số khác", main: true });
    else out.push({ id: "again", text: "Làm lại", quiet: true }, { id: "next", text: s.round < ROUNDS[s.mode] ? "Câu tiếp" : "Việc tiếp theo", main: true });
  }
  if (s.step !== "act") return out;
  const work = workOf(s);
  const left = leftOf(s);
  const hands = (who, most) => {
    s.got.forEach((k, i) => out.push({ id: `give:${i}`, text: String(i + 1), group: `${who} thứ mấy?`, quiet: true, off: left < 1 || k >= most }));
    s.got.forEach((k, i) => out.push({ id: `take:${i}`, text: String(i + 1), group: `Lấy lại 1 ${work === "boat" ? "bạn từ thuyền" : `${unit} của bạn`} thứ mấy?`, quiet: true, off: k < 1 }));
  };
  if (work === "share" && s.d > 0) {
    out.push({ id: "each", text: `Phát mỗi bạn 1 ${unit}` }, { id: "finish", text: "Chia xong", main: true });
    out.push({ id: "one", text: `Chia tiếp 1 ${unit}`, quiet: true, off: left < 1 });
    hands(`Đưa 1 ${unit} cho bạn`, Infinity);
  } else if (work === "pack" && s.d > 0) {
    out.push({ id: "each", text: "Xếp đầy 1 hộp" }, { id: "finish", text: "Xếp xong", main: true });
    out.push({ id: "one", text: `Bỏ 1 ${unit} vào hộp`, quiet: true, off: left < 1 }, { id: "back", text: `Lấy ra 1 ${unit}`, quiet: true, off: !s.got.length });
  } else if (work === "boat") {
    out.push({ id: "each", text: "Lên 1 thuyền" }, { id: "boat+", text: "Thêm thuyền", off: s.got.length >= MAX_BOATS }, { id: "boat-", text: "Bớt thuyền", off: s.got.length < 2 }, { id: "finish", text: "Xuất phát!", main: true });
    out.push({ id: "one", text: "1 bạn lên thuyền", quiet: true, off: left < 1 });
    hands("Đưa 1 bạn lên thuyền", s.d);
  } else if (work === "ring") {
    if (s.told === "splash") out.push({ id: "stone+", text: "Thêm 1 hòn đá", main: true });
    else if (s.told === "idle") out.push({ id: "stone-", text: `Cất hòn đá số ${s.stones - 1}`, main: true });
    else out.push({ id: "add", text: `Thêm 1 ${unit}`, main: true });
  } else if (work === "lost") {
    out.push({ id: "box+", text: `Thêm 1 hộp ${s.d} ${unit}`, off: s.n + s.d > LOST_MAX }, { id: "nut+", text: `Thêm 1 ${unit} lẻ`, off: s.n >= LOST_MAX }, { id: "finish", text: "Giống nhãn rồi", main: true });
    out.push({ id: "box-", text: "Bớt 1 hộp", quiet: true, off: s.n < s.d }, { id: "nut-", text: `Bớt 1 ${unit} lẻ`, quiet: true, off: s.n < 1 });
  } else if (work === "column") for (let v = 0; v <= 9; v++) out.push({ id: `digit:${v}`, text: String(v), off: s.tried.includes(String(v)) });
  if (s.mode === "free") out.push({ id: "random", text: "Số khác", quiet: true });
  return out;
}

// ---------- doing things ----------

const jobNo = s => MODES.indexOf(s.mode) + 1;

function light(s, out) {
  const i = JOBS.indexOf(s.mode);
  if (i < 0 || s.lamps[i] !== "0") return;
  s.lamps = s.lamps.slice(0, i) + "1" + s.lamps.slice(i + 1);
  out.push({ name: "job-done", data: { job: i + 1 } });
}

function complete(s, out) {
  Object.assign(s, { step: "done", tried: [], told: "" });
  const { quotient, remainder } = divide(s.n, s.d);
  const right = guessRight(s);
  out.push({ name: "divided", data: { job: jobNo(s), round: s.round, dividend: s.n, divisor: s.d, quotient, remainder, guessRight: right == null ? -1 : Number(right) } });
  if (s.round === ROUNDS[s.mode]) light(s, out);
}

/** The work is right: one last question, or done. */
function arrive(s, out) {
  Object.assign(s, { tried: [], told: "" });
  if (s.mode === "free" || roundOf(s).ask) s.step = "ask";
  else complete(s, out);
}

/** Is a box still being filled? Then it is the last one. */
const partial = s => (s.got.length && s.got.at(-1) < s.d ? s.got.at(-1) : 0);
export const openBox = s => (partial(s) ? s.got.length - 1 : s.got.length);

function put(s, i, k = 1) {
  if (workOf(s) === "pack") { i = openBox(s); if (i === s.got.length) s.got.push(0); }
  s.got[i] += k;
  s.told = "";
  return [{ name: "thing-moved", data: { to: i + 1, count: s.got[i], left: leftOf(s) } }];
}
function takeBack(s, i) {
  s.got[i] -= 1;
  if (workOf(s) === "pack" && s.got[i] === 0) s.got.pop();
  s.told = "";
  return [{ name: "thing-moved", data: { to: 0, count: s.got[i] ?? 0, left: leftOf(s) } }];
}

/** Whose turn it is when a thing is only tapped: the one with the fewest, or the first with room. */
export function nextFor(s) {
  const work = workOf(s);
  if (work === "pack") return openBox(s);
  if (work === "boat") return s.got.findIndex(k => k < s.d);
  return s.got.indexOf(Math.min(...s.got));
}

/** What a claim "it is finished" runs into, "" when it is right. */
export function problem(s) {
  const work = workOf(s);
  const left = leftOf(s);
  if (work === "share") return Math.max(...s.got) !== Math.min(...s.got) ? "uneven" : left >= s.d ? "more" : "";
  if (work === "pack") return left + partial(s) >= s.d ? "more" : "";
  if (work === "boat") return left > 0 ? "bank" : s.got.some(k => k === 0) ? "empty" : s.got.length > boatsFor(s.n, s.d) ? "spare" : "";
  if (work === "lost") return s.n === target(roundOf(s)) ? "" : "mismatch";
  return "";
}

/** One learner action. Returns what happened: [{ name, data }], [] when it was not possible now. */
export function act(s, id) {
  const [verb, arg = ""] = id.split(":");
  const out = [];
  if (verb === "mode") {
    if (!MODES.includes(arg)) return [];
    open(s, arg);
    return [{ name: "job-opened", data: { job: jobNo(s), round: 1 } }];
  }
  const move = moves(s).find(m => m.id === id);
  if (!move || move.off) return [];
  const work = workOf(s);
  const left = leftOf(s);

  if (verb === "next") {
    if (s.round < ROUNDS[s.mode]) open(s, s.mode, s.round + 1);
    else open(s, MODES[MODES.indexOf(s.mode) + 1]);
    return [{ name: "job-opened", data: { job: jobNo(s), round: s.round } }];
  }
  if (verb === "again") { open(s, s.mode, s.round); return [{ name: "job-opened", data: { job: jobNo(s), round: s.round } }]; }
  if (verb === "random") {
    if (s.kind === "column") Object.assign(s, newLong(Math.random));
    else Object.assign(s, newQuestion(Math.random, s));
    open(s, "free");
    return [{ name: "numbers-changed", data: { dividend: s.n, divisor: s.d } }];
  }
  if (verb === "pick" && s.step === "guess") {
    Object.assign(s, { guess: arg, step: "act" });
    if (work === "boat") s.got = Array(Number(arg)).fill(0);
    if (work === "ring" && roundOf(s).stones) s.stones = Number(arg);
    return [{ name: "guess-made", data: { job: jobNo(s), round: s.round, guess: arg } }];
  }
  if (verb === "pick") {
    const right = arg === rightAnswer(s);
    out.push({ name: "answer-checked", data: { job: jobNo(s), round: s.round, answer: move.text, right: Number(right), wrongTries: s.tried.length } });
    if (right) complete(s, out);
    else s.tried = [...s.tried, arg];
    return out;
  }
  if (verb === "digit") {
    const { steps } = longDivision(s.n, s.d);
    const now = steps[s.digits.length];
    const right = Number(arg) === now.q;
    out.push({ name: "digit-tried", data: { partial: now.partial, divisor: s.d, digit: Number(arg), right: Number(right) } });
    if (!right) { s.tried = [...s.tried, arg]; return out; }
    s.digits = [...s.digits, now.q];
    s.tried = [];
    if (s.digits.length === steps.length) complete(s, out);
    return out;
  }
  if (verb === "one") { const i = nextFor(s); if (i < 0) { s.told = "full"; return [{ name: "round-dealt", data: { given: 0, left } }]; } return put(s, i); }
  if (verb === "give") return put(s, Number(arg));
  if (verb === "take") return takeBack(s, Number(arg));
  if (verb === "back") return takeBack(s, s.got.length - 1);
  if (verb === "each") {
    let given = 0;
    if (work === "share") {
      if (left >= s.d) { s.got = s.got.map(k => k + 1); given = s.d; }
    } else if (work === "pack") {
      const need = s.d - partial(s);
      if (left >= need) { put(s, 0, need); given = need; }
    } else {
      const i = nextFor(s);
      if (i >= 0 && left) { given = Math.min(left, s.d - s.got[i]); s.got[i] += given; }
    }
    s.told = given ? "" : work === "boat" ? (left ? "full" : "") : "short";
    return [{ name: "round-dealt", data: { given, left: leftOf(s) } }];
  }
  if (verb === "boat+" || verb === "boat-") {
    if (verb === "boat+") s.got = [...s.got, 0];
    else { const empty = s.got.lastIndexOf(0); s.got = s.got.filter((_, i) => i !== (empty < 0 ? s.got.length - 1 : empty)); }
    s.told = "";
    return [{ name: "boats-changed", data: { boats: s.got.length, left: leftOf(s) } }];
  }
  if (verb === "add") {
    s.n += 1;
    const { quotient, remainder } = divide(s.n, s.d);
    out.push({ name: "thing-added", data: { dividend: s.n, divisor: s.d, quotient, remainder } });
    if (remainder >= s.stones) s.told = "splash"; // nowhere to stand
    else if (s.n >= roundOf(s).to) { if (s.stones > s.d) s.told = "idle"; else arrive(s, out); }
    return out;
  }
  if (verb === "stone+" || verb === "stone-") {
    s.stones += verb === "stone+" ? 1 : -1;
    s.told = "";
    out.push({ name: "stones-changed", data: { stones: s.stones } });
    if (s.n >= roundOf(s).to) { if (s.stones > s.d) s.told = "idle"; else arrive(s, out); }
    return out;
  }
  if (["box+", "box-", "nut+", "nut-"].includes(verb)) {
    s.n += (verb.startsWith("box") ? s.d : 1) * (verb.endsWith("+") ? 1 : -1);
    s.told = "";
    const { quotient, remainder } = divide(s.n, s.d);
    return [{ name: "pile-built", data: { boxes: quotient, loose: remainder } }];
  }
  if (verb === "finish") {
    s.told = problem(s);
    out.push({ name: "work-checked", data: { job: jobNo(s), dividend: s.n, divisor: s.d, left: work === "lost" ? s.n % s.d : left, right: Number(!s.told) } });
    if (!s.told) { if (work === "pack" && partial(s)) s.got.pop(); arrive(s, out); } // a box that is not full does not count
    return out;
  }
  return out;
}

/**
 * The column division as sacks of ten and crates of a hundred: what each of the d squirrels has got
 * so far, and what is still to be shared (the part being divided now comes first).
 */
export function bundles(s) {
  const { steps, remainder } = longDivision(s.n, s.d);
  const digits = [...String(s.n)].map(Number);
  const size = col => 10 ** (digits.length - 1 - col);
  const now = steps[s.digits.length];
  return {
    each: steps.slice(0, s.digits.length).map(x => ({ size: size(x.col), count: x.q })),
    pile: now ? [{ size: size(now.col), count: now.partial }, ...digits.map((count, col) => ({ size: size(col), count })).slice(now.col + 1)] : [{ size: 1, count: remainder }],
  };
}

// ---------- the written division on the bark ----------

/** { n, d, q, r }: "?" where the learner has not found it yet; r null = nothing said about a remainder. */
export function board(s) {
  const r = roundOf(s);
  const { quotient, remainder } = divide(s.n, s.d) ?? {};
  const full = { n: s.n, d: s.d, q: quotient, r: remainder };
  const open = { n: s.n, d: s.d, q: "?", r: null };
  if (s.step === "done") return full;
  if (s.mode === "fix" && !(s.step === "ask" && r.ask === "most")) return { ...full, q: r.q, r: r.r, by: "Sóc Con viết" };
  if (s.mode === "ring") return full;
  if (s.mode === "lost") return { n: "?", d: r.d, q: r.q, r: r.most ? "?" : r.r, by: "Nhãn bị lem" };
  if (s.step === "ask" && ["unit", "most"].includes(r?.ask)) return full;
  return open;
}
export const boardText = b => `${b.n} : ${b.d} = ${b.q}${b.r ? ` (dư ${b.r})` : ""}`;

/** For older pupils: the general equation with this division's numbers. */
export const lettersText = s => {
  const { quotient: q, remainder: r } = divide(s.n, s.d);
  return `${s.n} = ${s.d} × ${q} + ${r}, 0 ≤ ${r} < ${s.d}`;
};

// ---------- what the owl says ----------

function whyWrong(s) {
  const r = roundOf(s);
  const { unit } = itemOf(s);
  const last = s.tried.at(-1);
  const kind = s.mode === "free" ? "write" : r.ask;
  const { quotient: q, remainder } = divide(s.n, s.d);
  if (kind === "write") {
    const [a, b] = last.split(",").map(Number);
    const total = s.d * a + b;
    if (check(s.n, s.d, a, b) === "remainder-too-big") return `Số dư ${b} không bé hơn số chia ${s.d}. Vẫn chia tiếp được.`;
    if (a === q && b === 0) return `Em quên ${remainder} ${unit} còn thừa rồi.`;
    if (a === remainder && b === q) return workOf(s) === "pack" ? `Viết số hộp trước: ${q} hộp. Rồi mới đến số dư.` : `Viết số ${unit} mỗi bạn trước: ${q} ${unit}. Rồi mới đến số dư.`;
    return `${s.d} × ${a}${b ? ` + ${b}` : ""} = ${total}, không phải ${s.n}.`;
  }
  if (kind === "name") return "Nhìn trên gốc cây xem: không thừa gì cả.";
  if (kind === "unit") return last === "thing" ? `Mỗi hộp có ${s.d} ${unit}. Đếm xem có mấy hộp đầy.` : "Ở đây không chia cho bạn nào. Đếm xem có mấy hộp đầy.";
  if (kind === "most") return Number(last) >= s.d ? `Dư ${last} ${unit} thì vẫn đủ cho ${s.d} bạn mỗi bạn 1 ${unit}.` : `Còn dư nhiều hơn được. Thử ${s.d * 3 + s.d - 1} ${unit} chia cho ${s.d} bạn xem.`;
  if (kind === "all") return last === "from1" ? `Lúc có ${s.d * 3} ${unit} thì số dư là 0. Còn dư ${s.d} thì đầy thêm một hộp rồi.` : `Dư ${s.d} thì đầy thêm một hộp rồi. Không có số dư ${s.d}.`;
  return last === "sum" ? `Cộng thế chỉ được ${r.d + r.q + r.r}. Riêng ${r.q} hộp đã có ${r.d * r.q} ${unit}.` : `Có ${r.q} hộp, mỗi hộp ${r.d} ${unit}. Số ${unit} lẻ là ${r.r}.`;
}

/** What is said aloud at step k (1-based) of the column, in the words of the textbook. */
export function sayStep(steps, k, b) {
  const s = steps[k - 1];
  return `${s.partial} chia ${b} được ${s.q}, viết ${s.q}. ${s.q} nhân ${b} bằng ${s.product}; ${s.partial} trừ ${s.product} bằng ${s.remainder}.`;
}

function talkColumn(s, line) {
  const { steps, quotient: q, remainder: r } = longDivision(s.n, s.d);
  const k = s.digits.length;
  if (s.step === "done") return line("ok", `${sentence(s.n, s.d, q, r)}.`, `Thử lại: ${s.d} × ${q}${r ? ` + ${r}` : ""} = ${s.n}. ${r ? `Số dư ${r} bé hơn số chia ${s.d}.` : "Số dư bằng 0: phép chia hết."}`);
  const now = steps[k];
  const ask = k ? `Hạ ${now.digit}, được ${now.partial}. ${now.partial} chia ${s.d} được mấy?` : `Lấy ${now.partial} chia cho ${s.d}. Được mấy?`;
  if (s.tried.length) {
    const v = Number(s.tried.at(-1));
    const p = v * s.d;
    if (p > now.partial) return line("no", `${v} × ${s.d} = ${p}, lớn hơn ${now.partial}. Chọn số bé hơn nhé.`, ask);
    return line("no", `${v} × ${s.d} = ${p}, còn ${now.partial - p}. Vẫn đủ chia cho ${s.d}. Chọn số lớn hơn nhé.`, ask);
  }
  if (k) return line("ask", ask, sayStep(steps, k, s.d));
  return line("ask", ask, now.col ? `${String(s.n).slice(0, now.col)} bé hơn ${s.d} nên lấy ${now.partial}.` : "Chọn một số ở dưới.");
}

/** { mood, say, sub }: one short sentence and one helping line. mood: "ask" | "tell" | "no" | "ok". */
export function talk(s) {
  const r = roundOf(s);
  const work = workOf(s);
  const { name, unit } = itemOf(s);
  const { n, d } = s;
  const line = (mood, say, sub = "") => ({ mood, say, sub });
  if (work === "column") return talkColumn(s, line);
  const { quotient: q, remainder: rest } = divide(n, d) ?? { quotient: 0, remainder: 0 };
  const left = leftOf(s);

  if (d === 0) return line("no", "Không có phép chia cho số 0.", work === "share" ? "Không có bạn nào thì chia cho ai? Hãy tăng số bạn." : `Hộp không có chỗ thì xếp mãi vẫn còn. Hãy tăng số ${unit} một hộp.`);
  if (s.step === "ask" && s.tried.length) return line("no", whyWrong(s), "Em chọn lại nhé.");

  if (s.mode === "fix") {
    if (s.step === "guess") return line("ask", `Sóc Con viết ${sentence(r.n, r.d, r.q, r.r)}. Em thấy đúng chưa?`, `Mỗi bạn đang có ${r.q} ${unit}. Trên gốc cây còn ${r.r} ${unit}.`);
    if (s.step === "ask") return r.ask === "write" ? line("ask", "Sửa xong rồi! Viết lại cho đúng nhé.", "Phép chia nào đúng?") : line("ask", `Chia cho ${d} bạn. Số dư lớn nhất có thể là mấy?`, `Bây giờ là ${sentence(n, d, q, rest)}.`);
    if (s.step === "done") {
      if (r.r < d) return line("ok", `Sóc Con viết đúng! Có dư không phải là chia sai.`, `Số dư ${rest} bé hơn số chia ${d}, không chia thêm được nữa.`);
      return line("ok", `Đúng là ${sentence(n, d, q, rest)}. Số dư phải bé hơn số chia.`, r.r === d ? `Lúc trước dư ${r.r}, bằng số chia ${d}: còn chia thêm được 1 lượt.` : `Lúc trước dư ${r.r}, lớn hơn số chia ${d}: còn chia thêm được 1 lượt.`);
    }
  }
  if (work === "share") {
    if (s.step === "guess") return r.picks ? line("ask", `${n} ${name}, ${d} bạn sóc. Chia đều, mỗi bạn được mấy ${unit}?`, "Em đoán trước nhé.") : line("ask", s.round === 1 ? `${n} ${name}, ${d} bạn sóc. Chia đều thì có vừa hết không?` : `Bây giờ có ${n} ${name}, vẫn ${d} bạn. Chia đều thì có vừa hết không?`, "Em đoán trước nhé.");
    if (s.step === "ask") return s.mode !== "free" && r.ask === "name" ? line("ask", `Mỗi bạn ${q} ${unit}, số dư là 0. Đó là phép chia gì?`) : line("ask", "Chia xong rồi! Phép chia nào đúng?", "Nhìn các bạn sóc và gốc cây nhé.");
    if (s.step === "done") return rest ? line("ok", `Mỗi bạn ${q} ${unit}, dư ${rest} ${unit}.`, `Đó là phép chia có dư. Số dư ${rest} bé hơn số chia ${d}.`) : line("ok", `Mỗi bạn ${q} ${unit}, không thừa ${unit} nào.`, "Đó là phép chia hết. Số dư bằng 0.");
    if (s.told === "uneven") return line("no", `Chưa đều! Có bạn ${Math.max(...s.got)} ${unit}, có bạn ${Math.min(...s.got)} ${unit}.`, left ? "Cho thêm bạn ít, hoặc kéo bớt về gốc cây." : "Kéo bớt về gốc cây nhé.");
    if (s.told === "more") return line("no", `Còn ${left} ${unit}. Đủ cho mỗi bạn thêm 1 ${unit}.`, "Chia tiếp nhé!");
    if (s.told === "short") return left ? line("no", `Còn ${left} ${unit} mà có ${d} bạn. Không đủ mỗi bạn 1 ${unit}.`, `Để ${left} ${unit} này lại trên gốc cây.`) : line("no", `Hết rồi, không còn ${unit} nào để phát.`);
    if (s.mode === "fix" && !left) return line("tell", `Trên gốc cây hết ${unit} rồi.`, "Chia đều hết rồi thì bấm Chia xong.");
    if (s.mode === "fix") return line("tell", `Cùng thử nhé. Trên gốc cây còn ${left} ${unit}. Chia tiếp được không?`, "Không chia được nữa thì bấm Chia xong.");
    if (!n) return line("tell", `Có 0 ${unit}: không có gì để chia.`, "Bấm Chia xong, xem mỗi bạn được mấy nhé.");
    if (s.mode === "free") return line("tell", `${n} ${name}, ${d} bạn sóc. Em chia đi nào!`, "Chia đều hết mức thì bấm Chia xong.");
    return line("tell", `Kéo từng ${unit} cho các bạn. Ai cũng phải bằng nhau!`, "Không chia đều được nữa thì bấm Chia xong.");
  }
  if (work === "pack") {
    const sell = !!r?.sell;
    if (s.step === "guess") return line("ask", sell ? `Bán ${n} ${name}, hộp nào cũng đầy ${d} ${unit}. Bán được mấy hộp?` : `Có ${n} ${name}, xếp ${d} ${unit} vào một hộp. Được mấy hộp đầy?`, sell ? "Hộp chưa đầy thì không bán được." : "Em đoán trước nhé.");
    if (s.step === "ask") return r?.ask === "unit" ? line("ask", `Đã có ${sentence(n, d, q, rest)}. Số ${q} ở đây là gì?`, "Nhìn những thứ em vừa xếp nhé.") : line("ask", "Xếp xong rồi! Phép chia nào đúng?", "Đếm số hộp đầy và số còn lẻ.");
    if (s.step === "done") {
      const got = q ? `${q} hộp đầy` : "Chưa đầy hộp nào";
      if (sell) return line("ok", `Bán được ${q} hộp. Dư ${rest} ${unit} lẻ, không bán được.`, `Cùng là ${sentence(n, d, q, rest)}: đi thuyền thì thêm 1 chiếc, bán hộp thì bỏ phần lẻ ra.`);
      if (r?.ask === "unit") return line("ok", `${got}, dư ${rest} ${unit}.`, `Chia cho ${d} bạn: mỗi bạn ${q} ${unit}. Xếp mỗi hộp ${d} ${unit}: ${q} hộp. Cùng một phép chia!`);
      return rest ? line("ok", `${got}, dư ${rest} ${unit}.`, `${rest} ${unit} lẻ chưa đủ một hộp ${d} ${unit}.`) : line("ok", `${got}, không thừa ${unit} nào.`, "Đó là phép chia hết. Số dư bằng 0.");
    }
    if (s.told === "more") return line("no", `Còn ${left + partial(s)} ${unit} chưa vào hộp đầy. Đủ thêm 1 hộp nữa!`, "Xếp tiếp nhé.");
    if (s.told === "short") return left + partial(s) ? line("no", `Chỉ còn ${left + partial(s)} ${unit}. Không đủ một hộp ${d} ${unit}.`, "Phần lẻ này là phần dư.") : line("no", `Hết rồi, không còn ${unit} nào để xếp.`);
    if (!n) return line("tell", `Có 0 ${unit}: không có gì để xếp.`, "Bấm Xếp xong, xem được mấy hộp nhé.");
    return line("tell", `Kéo hộp qua gốc cây để xúc. Mỗi hộp phải đủ ${d} ${unit}.`, "Hết hộp đầy thì bấm Xếp xong.");
  }
  if (work === "boat") {
    if (s.step === "guess") return line("ask", `${n} bạn sóc qua suối. Mỗi thuyền chở nhiều nhất ${d} bạn. Cần ít nhất mấy thuyền?`, "Bạn nào cũng phải sang được bờ bên kia.");
    if (s.step === "done") return rest ? line("ok", `Cần ${boatsFor(n, d)} thuyền!`, `${q} thuyền chở được ${q * d} bạn, còn ${rest} bạn. Dư ${rest} bạn thì phải thêm 1 thuyền.`) : line("ok", `Cần ${q} thuyền, vừa đủ!`, `${q} thuyền chở đúng ${n} bạn. Không dư bạn nào nên không cần thêm thuyền.`);
    if (s.told === "bank") return line("no", `Còn ${left} bạn trên bờ! Đừng bỏ lại bạn nào.`, s.got.some(k => k < d) ? "Trên thuyền vẫn còn chỗ." : "Thuyền đầy hết rồi. Gọi thêm thuyền nhé.");
    if (s.told === "full") return line("no", `Thuyền đầy hết rồi mà còn ${left} bạn trên bờ.`, "Gọi thêm thuyền nhé.");
    if (s.told === "empty") return line("no", "Có thuyền không chở ai cả.", "Bớt thuyền ấy đi nhé.");
    if (s.told === "spare") return line("no", `Ai cũng có chỗ, nhưng ${s.got.length} thuyền thì nhiều quá.`, "Bớt 1 thuyền rồi xếp lại xem.");
    return line("tell", `Có ${s.got.length} thuyền. Kéo các bạn lên thuyền nhé!`, `Mỗi thuyền nhiều nhất ${d} bạn.`);
  }
  if (work === "ring") {
    if (s.step === "guess") {
      if (r.stones) return line("ask", `Bây giờ chia cho ${d}. Vòng số dư cần mấy hòn đá?`, `Mỗi số dư một hòn đá, tính cả số 0.`);
      if (r.lap) return line("ask", `${n} ${unit}, mỗi hộp ${d} ${unit}: dư ${rest}. Thêm ${r.to - r.from} ${unit} nữa thì dư mấy?`, "Em đoán trước nhé.");
      return line("ask", `${n} ${unit}, mỗi hộp ${d} ${unit}: dư ${rest}. Thêm 1 ${unit} nữa thì dư mấy?`, "Sóc luôn đứng ở hòn đá ghi số dư.");
    }
    if (s.step === "ask") return line("ask", `Chia cho ${d} thì số dư có thể là những số nào?`, "Nhìn các hòn đá Sóc đã đứng.");
    if (s.step === "done") {
      if (r.stones) return line("ok", `Chia cho ${d} có ${d} số dư: ${upTo(0, d - 1)}.`, `Số dư lớn nhất là ${d - 1}. Thêm 1 ${unit} nữa là đầy hộp, dư 0.`);
      if (r.lap) return line("ok", `Vẫn dư ${rest}!`, `Thêm ${d} ${unit} là thêm đúng 1 hộp. Sóc chạy hết một vòng, về chỗ cũ.`);
      return line("ok", `Số dư chạy vòng tròn: ${upTo(0, d - 1)} rồi lại 0.`, `Không có số dư ${d}, vì đủ ${d} ${unit} là đầy thêm một hộp.`);
    }
    if (s.told === "splash") return line("no", `Ùm! Dư ${rest} mà không có hòn đá số ${rest}.`, "Thêm 1 hòn đá nhé.");
    if (s.told === "idle") return line("no", `Đi hết một vòng rồi. Không ai đứng ở hòn đá số ${s.stones - 1}.`, "Cất hòn đá ấy đi nhé.");
    const more = r.to - n;
    const go = more === 1 ? `Thêm 1 ${unit} nữa nhé.` : `Thêm ${more} ${unit} nữa, từng ${unit} một.`;
    if (n === r.from) return line("tell", `Thử xem! Thêm ${more} ${unit}, từng ${unit} một.`, `Đủ ${d} ${unit} thì hộp đầy.`);
    return rest ? line("tell", `${n} ${unit}: dư ${rest}.`, go) : line("tell", `Đủ ${d} ${unit}, đầy thêm một hộp. Số dư về 0!`, go);
  }
  // the lost number
  if (s.step === "guess") return r.most ? line("ask", `${r.q} hộp đầy, mỗi hộp ${d} ${unit}. Số ${unit} lẻ nhiều nhất có thể. Tất cả mấy ${unit}?`, "Em đoán trước nhé.") : line("ask", `Nhãn bị lem mất số bị chia. Lúc đầu có mấy ${unit}?`, `Mỗi hộp ${d} ${unit}, được ${r.q} hộp, dư ${r.r} ${unit}.`);
  if (s.step === "ask") return line("ask", `Đúng như nhãn rồi! Tính số ${unit} bằng phép tính nào?`, `${r.q} hộp, mỗi hộp ${d} ${unit}, và ${r.r} ${unit} lẻ.`);
  if (s.step === "done") return r.most ? line("ok", `Nhiều nhất là ${n} ${unit}.`, `Số dư lớn nhất là ${rest}. Thêm 1 ${unit} nữa là đầy hộp thứ ${q + 1 === 4 ? "tư" : q + 1}.`) : line("ok", `Lúc đầu có ${n} ${unit}: ${d} × ${q} + ${rest} = ${n}.`, "Lấy số chia nhân với thương, rồi cộng số dư.");
  const have = `${q} hộp và ${rest} ${unit} lẻ`;
  if (s.told === "mismatch") return r.most && q === r.q ? line("no", `Đang có ${have}. Chưa phải nhiều nhất đâu.`, `Thêm ${unit} lẻ nữa được không?`) : line("no", `Đang có ${have}. Chưa giống nhãn.`, r.most ? `Nhãn ghi ${r.q} hộp, số ${unit} lẻ nhiều nhất có thể.` : `Nhãn ghi ${r.q} hộp, dư ${r.r} ${unit}.`);
  return line("tell", r.most ? `Xếp ${r.q} hộp lên khăn, rồi thêm ${unit} lẻ cho tới lúc nhiều nhất.` : "Dựng lại xem nào! Kéo hộp và " + unit + " lẻ lên khăn.", `Cứ đủ ${d} ${unit} lẻ là thành một hộp.`);
}

// ---------- untrusted state ----------

/** The finished picture of a round: what an "ask" or "done" state must look like. */
function solved(s) {
  const r = roundOf(s);
  const work = workOf(s);
  const { quotient: q, remainder: rest } = divide(s.n, s.d) ?? {};
  if (work === "share") s.got = Array(s.d).fill(q);
  if (work === "pack") s.got = Array(q).fill(s.d);
  if (work === "boat") s.got = [...Array(q).fill(s.d), ...(rest ? [rest] : [])];
  if (work === "ring") Object.assign(s, { n: r.to, stones: s.d });
  if (work === "lost") s.n = target(r);
  if (work === "column") s.digits = longDivision(s.n, s.d).steps.map(x => x.q);
}

const TOLD = { share: ["uneven", "more", "short"], pack: ["more", "short"], boat: ["bank", "full", "empty", "spare"], ring: ["splash", "idle"], lost: ["mismatch"], column: [] };

export function sanitize(incoming) {
  const v = incoming && typeof incoming === "object" ? incoming : {};
  const s = initialState();
  if (Object.hasOwn(ITEMS, v.item)) s.item = v.item;
  if (SEASONS.includes(v.season)) s.season = v.season;
  if (KINDS.includes(v.kind)) s.kind = v.kind;
  s.letters = v.letters === true;
  if (typeof v.lamps === "string" && /^[01]{7}$/.test(v.lamps)) s.lamps = v.lamps;
  for (const key of ["a", "b", "bigA", "bigB"]) if (typeof v[key] === "number" && Number.isFinite(v[key])) s[key] = v[key];
  setFree(s);
  open(s, v.mode, v.round);
  const work = workOf(s);
  const r = roundOf(s);
  const need = guessPicks(s).map(o => o.value);
  if (need.length) {
    if (!need.includes(v.guess) || !["act", "ask", "done"].includes(v.step)) return s;
    act(s, `pick:${v.guess}`);
  }
  const strings = Array.isArray(v.tried) ? [...new Set(v.tried.filter(x => typeof x === "string"))] : [];
  if (s.d === 0) return s;
  if (v.step === "done" || (v.step === "ask" && (s.mode === "free" ? work !== "column" : r.ask))) {
    const boats = work === "boat" && Array.isArray(v.got) && v.got.length === boatsFor(s.n, s.d) && v.got.every(k => Number.isInteger(k) && k > 0 && k <= s.d) && sum(v.got) === s.n ? [...v.got] : null;
    solved(s);
    if (boats) s.got = boats; // any full crossing will do
    s.step = v.step;
    if (s.step === "ask") s.tried = strings.filter(x => askPicks(s).some(o => o.value === x && !o.right));
    return s;
  }
  // in the middle of the work: take only what could have been reached
  if (["share", "pack", "boat"].includes(work) && Array.isArray(v.got)) {
    let free = s.n;
    const most = work === "share" ? s.n : s.d;
    const size = work === "share" ? s.d : work === "boat" ? Math.min(MAX_BOATS, Math.max(1, v.got.length)) : Math.min(v.got.length, s.n);
    const got = Array.from({ length: size }, (_, i) => { const k = Math.min(free, whole(v.got[i], 0, most)); free -= k; return k; });
    s.got = work === "pack" ? [] : got;
    if (work === "pack") { const all = sum(got); s.got = [...Array(Math.floor(all / s.d)).fill(s.d), ...(all % s.d ? [all % s.d] : [])]; }
  }
  if (work === "ring") {
    s.n = whole(v.n, r.from, r.to - 1);
    if (r.stones) s.stones = whole(v.stones, 4, 6);
    if (s.n % s.d >= s.stones) s.told = "splash";
    if (v.told === "idle" && s.stones > s.d) Object.assign(s, { n: r.to, told: "idle" });
    return s;
  }
  if (work === "lost") s.n = whole(v.n, 0, LOST_MAX);
  if (work === "column") {
    const { steps } = longDivision(s.n, s.d);
    const digits = Array.isArray(v.digits) ? v.digits : [];
    while (s.digits.length < steps.length - 1 && digits[s.digits.length] === steps[s.digits.length].q) s.digits.push(steps[s.digits.length].q);
    s.tried = strings.filter(x => /^\d$/.test(x) && Number(x) !== steps[s.digits.length].q);
  }
  const why = v.told;
  if (TOLD[work].includes(why) && (why === problem(s) || (why === "short" && moreIsShort(s)) || (why === "full" && nextFor(s) < 0 && leftOf(s) > 0))) s.told = why;
  return s;
}
const moreIsShort = s => (workOf(s) === "share" ? leftOf(s) < s.d : leftOf(s) + partial(s) < s.d);
