// A little cake shop. Every cake is the same size. A plate holds n pieces, each 1/d of one whole cake,
// so what is on a plate is the fraction n/d. Integers only: amounts are compared by cross-multiplication.
// In messages, "{3/4}" and "{1 1/2}" mark a fraction and a mixed number the view draws stacked.

export const MAX = 12; // a cake can be cut into at most 12 equal pieces
export const MAX_CAKES = 2; // a plate set holds at most 2 whole cakes
export const PLATES = ["A", "B"];
export const NAMES = { A: "Thỏ", B: "Gấu" };
export const CAKES = { strawberry: "Bánh dâu", choco: "Bánh sô-cô-la", pandan: "Bánh lá dứa", mango: "Bánh xoài" };
export const GUESSES = ["none", "A", "equal", "B"];

export const MISSIONS = {
  orders: "Giao bánh đúng đơn",
  equal: "Nhiều bằng nhau, miếng khác cỡ",
  simplest: "Gộp thành ít miếng nhất",
  mixed: "Hơn một cái bánh",
  free: "Tự do chia bánh",
};
export const GOALS = ["orders", "equal", "simplest", "mixed"]; // missions with a finish; bit i of state.done

/** Pairs of customers. Each pair makes one comparison worth guessing. */
export const ORDERS = [
  { A: [1, 2], B: [3, 8] }, // more pieces, yet less cake
  { A: [1, 4], B: [1, 3] }, // same numerator
  { A: [3, 5], B: [2, 5] }, // same denominator
  { A: [2, 3], B: [4, 6] }, // equal
  { A: [5, 6], B: [3, 4] },
  { A: [3, 4], B: [7, 8] },
];
const MIXED_ORDER = { A: [5, 4], B: [3, 2] };
const SIMPLEST_START = { A: [6, 8], B: [9, 12] }; // both are 3/4

// ---------- fractions ----------

const int = (v, lo, hi) => {
  const r = Math.round(Number(v));
  return Number.isFinite(r) ? Math.min(hi, Math.max(lo, r)) : lo;
};

/** A safe fraction: 1 <= d <= MAX (never 0 below) and 0 <= n <= MAX_CAKES wholes. */
export const fraction = (n, d) => {
  const safe = int(d, 1, MAX);
  return { n: int(n, 0, MAX_CAKES * safe), d: safe };
};

/** What is on the two plates, sanitised. */
export const read = s => ({ a: fraction(s.nA, s.dA), b: fraction(s.nB, s.dB) });
export const plateOf = (s, plate) => fraction(s["n" + plate], s["d" + plate]);

export const gcd = (a, b) => {
  a = Math.abs(a);
  b = Math.abs(b);
  while (b) [a, b] = [b, a % b];
  return a;
};
export const lcm = (a, b) => (a / gcd(a, b)) * b;

/** Cross-multiplication: -1 if p < q, 0 if equal, 1 if p > q. Denominators must be positive. */
export const compare = (p, q) => Math.sign(p.n * q.d - q.n * p.d);

/** Lowest terms: divide both by their gcd. 0/d becomes 0/1. */
export const simplify = ({ n, d }) => {
  const g = gcd(n, d) || 1;
  return { n: n / g, d: d / g };
};
export const isSimplest = f => f.n > 0 && gcd(f.n, f.d) === 1;

/** Whole cakes and the pieces left over, pieces unchanged: 6/4 is 1 and 2/4. */
export const split = f => ({ whole: Math.floor(f.n / f.d), n: f.n % f.d, d: f.d });

/** Mixed number of the simplified fraction: whole + n/d with 0 <= n < d. */
export const toMixed = f => split(simplify(f));

/** The first `count` fractions equal to f: the lowest terms times 1, 2, 3, ... */
export const equivalents = (f, count = 4) => {
  const s = simplify(f);
  return Array.from({ length: count }, (_, i) => ({ n: s.n * (i + 1), d: s.d * (i + 1) }));
};

export const mark = f => `{${f.n}/${f.d}}`;
/** Marked-up mixed number: "{1 1/2}", or "2" for whole cakes, or "{3/4}" below one cake. */
export const markMixed = m => (m.n === 0 ? String(m.whole) : m.whole ? `{${m.whole} ${m.n}/${m.d}}` : `{${m.n}/${m.d}}`);

// ---------- state ----------

/** What each customer wants, or null when the current mission has no fixed amount for them. */
export const orderOf = (s, plate) => {
  const pair =
    s.mission === "orders" ? ORDERS[int(s.round, 0, ORDERS.length - 1)]
    : s.mission === "mixed" ? MIXED_ORDER
    : s.mission === "simplest" ? SIMPLEST_START
    : null;
  return pair && { n: pair[plate][0], d: pair[plate][1] };
};

/** Set the shop up for a mission. Keeps the learner's cake, tools and finished missions. */
export function setUp(s, mission = s.mission, round = s.round) {
  Object.assign(s, { mission, round, gone: 0, cut: 1, nA: 0, dA: 1, nB: 0, dB: 1, sel: 1, guess: "none", solved: false });
  if (mission === "orders" && round === 0) {
    // the first order is half served, so one more drag already means something
    Object.assign(s, { cut: 8, gone: 1, nA: 1, dA: 2, nB: 1, dB: 8, sel: 2 });
  } else if (mission === "equal") {
    Object.assign(s, { nA: 1, dA: 2, sel: 2 });
  } else if (mission === "simplest") {
    const { A, B } = SIMPLEST_START;
    Object.assign(s, { nA: A[0], dA: A[1], nB: B[0], dB: B[1], factor: 2 });
  } else if (mission === "free") {
    s.cut = 4;
  }
  return s;
}

export const initialState = () =>
  setUp({
    cake: "strawberry",
    cut: 1, // equal pieces the cake on the board is cut into
    gone: 0, // bit i set: piece i of the board cake has been taken
    nA: 0, dA: 1, // plate of A: n pieces of 1/d cake
    nB: 0, dB: 1,
    sel: 1, // customer served by a tap or by the panel: 1 = A, 2 = B
    factor: 2, // the knife cuts each piece into this many; the cream joins this many
    mission: "orders",
    round: 0,
    guess: "none",
    solved: false,
    done: 0, // bit i set: GOALS[i] finished
  });

/** Keep only known keys with safe values; host state is untrusted. */
export function sanitize(incoming, base) {
  const num = (key, lo, hi) => (typeof incoming[key] === "number" ? int(incoming[key], lo, hi) : base[key]);
  const one = (key, list) => (list.includes(incoming[key]) ? incoming[key] : base[key]);
  const s = {
    cake: one("cake", Object.keys(CAKES)),
    cut: num("cut", 1, MAX),
    sel: num("sel", 1, 2),
    factor: num("factor", 2, 3),
    mission: one("mission", Object.keys(MISSIONS)),
    round: num("round", 0, ORDERS.length - 1),
    guess: one("guess", GUESSES),
    done: num("done", 0, 2 ** GOALS.length - 1),
  };
  s.gone = num("gone", 0, 2 ** s.cut - 1);
  if (s.gone === 2 ** s.cut - 1) s.gone = 0; // an empty board always gets a new cake
  for (const p of PLATES) {
    const f = fraction(num("n" + p, 0, 2 * MAX), num("d" + p, 1, MAX));
    s["n" + p] = f.n;
    s["d" + p] = f.d;
  }
  // A restored finished scene stays finished, silently: its goal was reported when it was reached.
  s.solved = met(s) || (incoming.solved === true && s.mission !== "free");
  return s;
}

// ---------- the board ----------

export const onBoard = s => Array.from({ length: s.cut }, (_, i) => i).filter(i => !((s.gone >> i) & 1));

/** A fresh cake cut into n equal pieces. */
export function setCut(s, n) {
  const next = int(n, 1, MAX);
  if (next === s.cut && n !== next) return { ok: false, text: n < 1 ? "Bánh đang để nguyên rồi." : `Cắt thành ${MAX} phần là nhỏ lắm rồi!` };
  s.cut = next;
  s.gone = 0;
  return { ok: true, text: "" };
}

const no = text => ({ ok: false, text });
const yes = (text = "") => ({ ok: true, text });

/** Why a piece of 1/d may not join plate p, or "" when it may. A plate never mixes piece sizes. */
export function refusal(s, plate, d) {
  const f = plateOf(s, plate);
  if (f.n === 0) return "";
  if (f.d !== d) {
    const how = d < f.d ? "to hơn" : "nhỏ hơn";
    const fix = [2, 3].some(k => f.d * k === d) ? "Dùng dao cắt nhỏ bánh trên đĩa nhé!" : (f.d === 1 ? "Để nguyên bánh trên thớt nhé!" : `Cắt bánh trên thớt thành ${f.d} phần nhé!`);
    const piece = k => (k === 1 ? "cái bánh nguyên" : `miếng ${mark({ n: 1, d: k })}`);
    const text = `${piece(d)} ${how} ${piece(f.d)} trên đĩa, khó đếm lắm. ${fix}`;
    return text[0].toUpperCase() + text.slice(1);
  }
  if (f.n >= MAX_CAKES * f.d) return `Đĩa của ${NAMES[plate]} đầy rồi: đã có ${MAX_CAKES} cái bánh.`;
  return "";
}

/** One piece from the board (slot i, or the next one) onto a plate. */
export function addPiece(s, plate, slot = onBoard(s)[0]) {
  if (!onBoard(s).includes(slot)) return no("");
  const why = refusal(s, plate, s.cut);
  if (why) return no(why);
  s["n" + plate] = plateOf(s, plate).n + 1;
  s["d" + plate] = s.cut;
  s.gone |= 1 << slot;
  if (s.gone === 2 ** s.cut - 1) s.gone = 0; // all taken: the next cake, same size, cut the same way
  return yes();
}

/** One piece off a plate: back into a gap on the board if it fits (`slot`), else away to the kitchen (slot -1). */
export function takePiece(s, plate) {
  const f = plateOf(s, plate);
  if (f.n === 0) return no(`Đĩa của ${NAMES[plate]} đang trống.`);
  s["n" + plate] = f.n - 1;
  if (f.d !== s.cut || !s.gone) return { ...yes("Miếng bánh được cất vào bếp."), slot: -1 };
  const slot = Array.from({ length: s.cut }, (_, i) => i).findLast(i => (s.gone >> i) & 1);
  s.gone &= ~(1 << slot);
  return { ...yes(), slot };
}

export function movePiece(s, from, to) {
  const f = plateOf(s, from);
  if (from === to || f.n === 0) return no("");
  const why = refusal(s, to, f.d);
  if (why) return no(why);
  s["n" + from] = f.n - 1;
  s["n" + to] = plateOf(s, to).n + 1;
  s["d" + to] = f.d;
  return yes();
}

export function clearPlate(s, plate) {
  if (plateOf(s, plate).n === 0) return no(`Đĩa của ${NAMES[plate]} đang trống.`);
  s["n" + plate] = 0;
  return yes();
}

/** Knife: cut every piece on a plate into k. n/d becomes kn/kd, the same amount of cake. */
export function recut(s, plate, k = s.factor) {
  const f = plateOf(s, plate);
  if (f.n === 0) return no("Đĩa đang trống, chưa có gì để cắt.");
  if (f.d * k > MAX) return no(`Miếng ${mark({ n: 1, d: f.d })} mà cắt làm ${k} thì nhỏ quá, vụn hết bánh mất!`);
  s["n" + plate] = f.n * k;
  s["d" + plate] = f.d * k;
  return yes(`${mark(f)} = ${mark(plateOf(s, plate))}. Miếng nhỏ đi, số miếng gấp ${k}, lượng bánh không đổi.`);
}

/** Cream: join every k pieces on a plate into one. n/d becomes (n/k)/(d/k), only when both divide exactly. */
export function join(s, plate, k = s.factor) {
  const f = plateOf(s, plate);
  if (f.n === 0) return no("Đĩa đang trống, chưa có gì để gộp.");
  if (f.n % k || f.d % k) {
    if (gcd(f.n, f.d) === 1) return no(`${mark(f)} là phân số tối giản rồi, không gộp thêm được.`);
    const other = k === 2 ? 3 : 2;
    const bad = f.n % k ? `${f.n} miếng không chia hết cho ${k}.` : `Mẫu số ${f.d} không chia hết cho ${k}.`;
    return no(f.n % other || f.d % other ? bad : `${bad} Chạm vào túi kem để đổi sang gộp ${other} nhé!`);
  }
  s["n" + plate] = f.n / k;
  s["d" + plate] = f.d / k;
  return yes(`${mark(f)} = ${mark(plateOf(s, plate))}. Gộp ${k} miếng làm 1: ít miếng hơn, lượng bánh không đổi.`);
}

/** Knife on the board: cut every piece of the board cake into k; holes stay where they are. */
export function recutBoard(s, k = s.factor) {
  if (s.cut * k > MAX) return no(`Cắt nữa thì hơn ${MAX} phần, miếng nhỏ quá!`);
  let gone = 0;
  for (let i = 0; i < s.cut; i++) if ((s.gone >> i) & 1) gone |= (2 ** k - 1) << (i * k);
  s.cut *= k;
  s.gone = gone;
  return yes();
}

// ---------- missions ----------

/** Equal amounts in pieces of different sizes. */
export const equalButDifferent = s => {
  const { a, b } = read(s);
  return a.n > 0 && a.d !== b.d && compare(a, b) === 0;
};

/** Does this plate hold what its customer ordered? Any equal fraction counts. */
export const served = (s, plate) => {
  const order = orderOf(s, plate);
  if (!order) return false;
  const f = plateOf(s, plate);
  return compare(f, order) === 0 && (s.mission !== "simplest" || isSimplest(f));
};

export const met = s => (s.mission === "equal" ? equalButDifferent(s) : PLATES.every(p => served(s, p)));

/** The answer to the guess: who ordered more. */
export const moreCake = s => {
  const c = compare(orderOf(s, "A"), orderOf(s, "B"));
  return c > 0 ? "A" : c < 0 ? "B" : "equal";
};
/** "right" | "wrong" once the pair is served, "" when nothing was guessed. */
export const verdict = s => (s.mission !== "orders" || !s.solved || s.guess === "none" ? "" : s.guess === moreCake(s) ? "right" : "wrong");
export const canGuess = s => s.mission === "orders" && !s.solved;

/**
 * Do one learner action and report what it achieved. Goals come only from here, so a restored or
 * freshly set up scene never fires one.
 * `solved`: the mission was just completed; `mission`: its number if finished for the first time, else 0;
 * `guess`: "right" | "wrong" | "" once an order pair is served; `equal`: the plates just became equal
 * with pieces of different sizes.
 */
export function act(s, change) {
  const wasMet = met(s);
  const wasEqual = equalButDifferent(s);
  const result = { solved: false, mission: 0, guess: "", ...change(s) };
  result.equal = result.ok && !wasEqual && equalButDifferent(s);
  if (result.ok && !s.solved && !wasMet && met(s)) {
    s.solved = true;
    result.solved = true;
    const i = GOALS.indexOf(s.mission);
    if (!((s.done >> i) & 1)) {
      s.done |= 1 << i;
      result.mission = i + 1;
    }
    result.guess = verdict(s);
  }
  return result;
}

/** Where "Tiếp" leads: the first unfinished mission, then ever new customers. */
export function goOn(s) {
  const i = GOALS.findIndex((_, k) => !((s.done >> k) & 1));
  const mission = i < 0 ? "orders" : GOALS[i];
  const round = i < 0 ? (s.round + 1) % ORDERS.length : s.round;
  return setUp(s, mission, round);
}

// ---------- words ----------

/** Why one amount is more than the other, in pieces a pupil can count. */
export function why(a, b) {
  const c = compare(a, b);
  if (c === 0) return a.d === b.d ? "Hai đĩa giống hệt nhau." : "Khác số miếng mà cùng lượng bánh: đó là hai phân số bằng nhau.";
  const [big, small] = c > 0 ? [a, b] : [b, a];
  if (a.d === b.d) return `Miếng to như nhau, ${big.n} miếng nhiều hơn ${small.n} miếng.`;
  if (a.n === b.n) return `Cùng ${a.n} miếng, nhưng miếng ${mark({ n: 1, d: big.d })} to hơn miếng ${mark({ n: 1, d: small.d })}.`;
  const d = lcm(a.d, b.d);
  const same = f => (f.d === d ? "" : `${mark(f)} = ${mark({ n: f.n * (d / f.d), d })}`);
  return `${[same(a), same(b)].filter(Boolean).join(", ")}.\n${big.n * (d / big.d)} miếng nhiều hơn ${small.n * (d / small.d)} miếng cùng cỡ.`;
}

/** How a customer writes the order: Gấu writes an order above one cake as a mixed number. */
export const orderText = (s, plate) => {
  const order = orderOf(s, plate);
  if (!order || s.mission === "simplest") return "";
  return plate === "B" && order.n > order.d ? markMixed(toMixed(order)) : mark(order);
};

/** What to do for a customer whose plate is still empty, or "". */
export function advice(s, plate) {
  const order = orderOf(s, plate);
  const name = NAMES[plate];
  if (!order || s.mission === "simplest") return s.cut === 1 ? `Cắt bánh trên thớt, rồi kéo miếng vào đĩa của ${name}.` : `Kéo miếng bánh trên thớt vào đĩa của ${name}.`;
  if (s.cut !== order.d) return `${name} xin ${orderText(s, plate)}. Mẫu số ${order.d}: cắt bánh thành ${order.d} phần bằng nhau.`;
  const { whole, n } = split(order);
  if (plate === "B" && whole && n) return `${name} xin ${orderText(s, plate)}: ${whole} cái bánh là ${whole * order.d} miếng, thêm ${n} miếng nữa.`;
  return `${name} xin ${orderText(s, plate)}. Tử số ${order.n}: kéo ${order.n} miếng vào đĩa.`;
}

/** One short line about a plate that has cake on it: { text, good }. */
export function status(s, plate) {
  const f = plateOf(s, plate);
  if (f.n === 0) return { text: "", good: false };
  if (s.mission === "equal") {
    if (plate === "A") return { text: "", good: false };
    const c = compare(f, plateOf(s, "A"));
    if (c) return { text: c < 0 ? "Còn ít hơn Thỏ" : "Nhiều hơn Thỏ rồi", good: false };
    return equalButDifferent(s) ? { text: "Nhiều bằng Thỏ!", good: true } : { text: "Bằng Thỏ, mà miếng cùng cỡ", good: false };
  }
  const order = orderOf(s, plate);
  if (!order) {
    if (f.n >= f.d && f.d > 1) return { text: `${mark(f)} = ${markMixed(split(f))}`, good: false };
    return isSimplest(f) ? { text: "Phân số tối giản", good: false } : { text: `Rút gọn: ${mark(simplify(f))}`, good: false };
  }
  const c = compare(f, order);
  if (s.mission === "simplest") {
    if (c) return { text: "Lượng bánh khác lúc đầu", good: false };
    return isSimplest(f) ? { text: "Ít miếng nhất rồi!", good: true } : { text: "Còn gộp được nữa", good: false };
  }
  if (c === 0) return { text: f.d === order.d ? "Đúng đơn rồi!" : `Đúng: ${mark(f)} = ${mark(order)}`, good: true };
  if (f.d === order.d) return { text: c < 0 ? `Còn thiếu ${order.n - f.n} miếng` : `Thừa ${f.n - order.n} miếng`, good: false };
  return { text: c < 0 ? "Còn ít hơn đơn" : "Nhiều hơn đơn rồi", good: false };
}
