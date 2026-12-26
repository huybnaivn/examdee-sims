// Whole numbers as a place: a small submarine that can also fly, beside a depth gauge whose 0 is
// the surface of the sea. Every balloon tied on is +1, every weight hung on is −1, and the boat
// stands exactly at (balloons) − (weights). Adding is putting things on, subtracting is taking
// things off. So taking a weight off, a − (−1), lifts the boat.
//
// It is a counting model, not a buoyancy model: one thing is one step, whatever the depth.
//
// Only the load and the last kind of move are stored. The number the calculation started from is
// worked out from them, so the expression on screen cannot disagree with where the boat is.

export const MIN = -10;
export const MAX = 10;
export const HOOKS = 10; // for balloons, and as many for weights: this is what bounds the gauge

const int = (v, lo, hi) => Math.min(hi, Math.max(lo, Math.round(Number.isFinite(v) ? v : 0))) || 0; // never −0
const sign = op => (op === "sub" || op === -1 ? -1 : 1);
const known = (table, key, other) => (typeof key === "string" && Object.hasOwn(table, key) ? key : other);

// ---------- the arithmetic ----------
/** a ± b. `op` is "add"/"sub" or 1/−1. `move` is the signed step taken from a. */
export function compute(a, b, op) {
  a = int(a, MIN, MAX);
  b = int(b, MIN, MAX);
  const s = sign(op);
  const move = s * b || 0; // never −0
  return { a, b, sign: s, move, result: a + move };
}

/** The two arrows on the textbook number line: 0 → a, then a → a + move. */
export function arrows(a, b, op) {
  const c = compute(a, b, op);
  return [
    { from: 0, to: c.a },
    { from: c.a, to: c.a + c.move },
  ];
}

/** Counters: one per unit of a and of the move, + or −. A + and a − cancel as a pair. */
export function counters(a, b, op) {
  const c = compute(a, b, op);
  const positive = Math.max(c.a, 0) + Math.max(c.move, 0);
  const negative = Math.max(-c.a, 0) + Math.max(-c.move, 0);
  const pairs = Math.min(positive, negative);
  return { positive, negative, pairs, leftPositive: positive - pairs, leftNegative: negative - pairs };
}

/** Negative numbers are written in brackets inside a calculation: 3 + (−5). */
export const term = n => (n < 0 ? `(−${-n})` : `${n}`);
export const plain = n => (n < 0 ? `−${-n}` : `${n}`);

/** Left-hand side(s) of the calculation, without the result. */
export function expression(a, b, op) {
  const c = compute(a, b, op);
  return c.sign === 1 ? `${term(c.a)} + ${term(c.b)}` : `${term(c.a)} − ${term(c.b)} = ${term(c.a)} + ${term(-c.b)}`;
}
/** Just the calculation as it is asked: 2 − (−4). */
export const asked = (a, b, op) => expression(a, b, op).split(" = ")[0];

// ---------- the boat ----------
export const KINDS = { balloon: { unit: 1, key: "balloons", name: "bóng" }, weight: { unit: -1, key: "weights", name: "vật nặng" } };
// What the hand did last. unit: the number one thing stands for; op: putting on adds, taking off subtracts.
export const ACTS = {
  none: null,
  "balloon-on": { kind: "balloon", unit: 1, op: 1 },
  "weight-on": { kind: "weight", unit: -1, op: 1 },
  "balloon-off": { kind: "balloon", unit: 1, op: -1 },
  "weight-off": { kind: "weight", unit: -1, op: -1 },
  zero: { kind: "pair", unit: 0, op: 1 }, // a balloon and a weight together: + 0
};
export const MISSIONS = {
  quiz: { label: "Đoán rồi làm thử" },
  deeper: { label: "1. Rương vàng ở số nhỏ hơn", home: 0, spare: 0 },
  opposite: { label: "2. Tìm hải âu ở số đối", home: -5, spare: 0 },
  nobuoy: { label: "3. Nổi lên khi hết bóng", home: -4, spare: 1 },
  twoways: { label: "4. Hai cách tới cùng một chỗ", home: 2, spare: 0 },
  none: { label: "Chơi tự do" },
};
export const GOALS = ["deeper", "opposite", "nobuoy", "twoways"]; // the missions that can be finished
export const LOOKS = {
  captain: { otter: "Rái cá", cat: "Mèo", penguin: "Chim cánh cụt" },
  hull: { yellow: "Vàng", mint: "Xanh bạc hà", pink: "Hồng" },
  sky: { day: "Ban ngày", sunset: "Hoàng hôn", night: "Đêm trăng" },
};
export const MAX_GRAB = 5;

export const initialState = () => ({
  balloons: 2,
  weights: 5, // the boat is at 2 − 5 = −3
  act: "none", // key of ACTS: what the running calculation does
  n: 0, // how many things it has moved so far
  home: -3, // where this round starts
  spare: 2, // zero pairs already on board at the start
  grab: 1, // how many things the hand takes at once
  mission: "quiz",
  qa: -3, // the question: qa (qop) qb
  qb: -5,
  qop: -1, // 1 = add, −1 = subtract
  answer: 0, // the number the learner's flag stands at
  status: "", // "" no guess yet | "set" flag planted | "right" | "wrong" | "seen" done without a guess
  solved: 0, // questions guessed right
  wayAdd: false, // mission twoways: 2 + 4 done
  wayTake: false, // mission twoways: 2 − (−4) done
  won: [], // missions finished
  cases: [], // kinds of calculation met so far
  showDist: true,
  captain: "otter",
  hull: "yellow",
  sky: "day",
});

export const height = s => s.balloons - s.weights;

/** The calculation the hands have just made, or null. a is worked back from where the boat is. */
export function run(s) {
  const act = ACTS[s.act];
  if (!act) return null;
  const b = act.unit * s.n || 0;
  return compute(height(s) - act.op * b, b, act.op);
}

/** The calculation that matters now: the question while guessing, else what the hands did. */
export const current = s => (s.mission === "quiz" ? compute(s.qa, s.qb, s.qop) : run(s) ?? compute(height(s), 0, 1));

function record(s, act, m) {
  if (s.act === act && s.n + m <= MAX) s.n += m; // the same move again: 2 + 3 grows into 2 + 4
  else { s.act = act; s.n = m; }
}

/** In mission 3 the pier has run out of balloons. */
export const inStock = (s, kind) => s.mission !== "nobuoy" || kind === "weight";

/** Hang up to n things on. Returns { moved, why }: why = "stock" | "full" when nothing or less went on. */
export function putOn(s, kind, n = 1) {
  if (!inStock(s, kind)) return { moved: 0, why: "stock" };
  const { key } = KINDS[kind];
  const want = int(n, 1, MAX_GRAB);
  const moved = Math.min(want, HOOKS - s[key]);
  if (moved > 0) { s[key] += moved; record(s, `${kind}-on`, moved); }
  return { moved, why: moved < want ? "full" : "" };
}

/** Take up to n things off. why = "none" when there is nothing of that kind to take. */
export function takeOff(s, kind, n = 1) {
  const { key } = KINDS[kind];
  const want = int(n, 1, MAX_GRAB);
  const moved = Math.min(want, s[key]);
  if (moved > 0) { s[key] -= moved; record(s, `${kind}-off`, moved); }
  return { moved, why: moved < want ? "none" : "" };
}

/**
 * Bring in zero pairs, one balloon and one weight each. The boat does not move.
 * During a subtraction they do not end it: fetching what is missing is part of doing 2 − (−4).
 */
export function addPairs(s, n = 1) {
  if (!inStock(s, "balloon")) return { moved: 0, why: "stock" };
  const want = int(n, 1, MAX_GRAB);
  const moved = Math.min(want, HOOKS - s.balloons, HOOKS - s.weights);
  if (moved > 0) {
    s.balloons += moved;
    s.weights += moved;
    if (ACTS[s.act]?.op !== -1) { s.act = "zero"; s.n = 0; }
  }
  return { moved, why: moved < want ? "full" : "" };
}

/** Let zero pairs go: the boat does not move, and hooks become free. */
export function dropPairs(s, n = 1) {
  const want = int(n, 1, MAX_GRAB);
  const moved = Math.min(want, s.balloons, s.weights);
  s.balloons -= moved;
  s.weights -= moved;
  return { moved, why: moved < want ? "none" : "" };
}

/** Load for a start at `home` with `spare` zero pairs on board. */
export function loadFor(home, spare = 0) {
  const h = int(home, MIN, MAX);
  const extra = int(spare, 0, HOOKS - Math.abs(h));
  return { balloons: Math.max(h, 0) + extra, weights: Math.max(-h, 0) + extra };
}
export function goHome(s) {
  Object.assign(s, loadFor(s.home, s.spare));
  s.act = "none";
  s.n = 0;
}
export function setHome(s, home, spare = s.spare) {
  s.home = int(home, MIN, MAX);
  s.spare = int(spare, 0, HOOKS - Math.abs(s.home));
  goHome(s);
}
export const atHome = s => {
  const l = loadFor(s.home, s.spare);
  return s.act === "none" && l.balloons === s.balloons && l.weights === s.weights;
};

// ---------- the kinds of calculation, named in plain words ----------
export const CASES = {
  same: "Cộng hai số cùng dấu",
  mixed: "Cộng hai số khác dấu",
  opposite: "Cộng hai số đối nhau",
  zero: "Cộng với số 0",
  takePos: "Trừ một số dương",
  takeNeg: "Trừ một số âm",
};
export const CASE_IDS = Object.keys(CASES);

export function caseOf({ a, b, sign: op }) {
  if (op === -1 && b !== 0) return b < 0 ? "takeNeg" : "takePos";
  if (a === 0 || b === 0) return "zero";
  if (a === -b) return "opposite";
  return a > 0 === b > 0 ? "same" : "mixed";
}

/** One or two short sentences: why the boat stops where it does. */
export function explain(r) {
  const { a, b, result } = r;
  const n = Math.abs(b);
  const left = Math.abs(result);
  switch (caseOf(r)) {
    case "takeNeg": return `Bỏ ${n} vật nặng, tàu nhẹ đi nên nổi lên ${n} bậc. Giống như buộc thêm ${n} bóng!`;
    case "takePos": return `Bỏ ${n} bóng, bớt sức kéo lên nên tàu xuống ${n} bậc. Giống như treo thêm ${n} vật nặng!`;
    case "zero":
      if (b === 0) return "Thêm bóng và vật nặng bằng nhau: kéo lên, kéo xuống vừa hết nên tàu đứng yên.";
      return `Xuất phát từ mặt nước: ${b > 0 ? "lên" : "xuống"} ${n} bậc thì tới đúng số ${plain(b)}.`;
    case "opposite": return `Cách mặt nước ${n} bậc, lại đi ${b > 0 ? "lên" : "xuống"} đúng ${n} bậc: về đúng mặt nước, số 0.`;
    case "same":
      return b > 0
        ? `Đang ở trên mặt nước, buộc thêm ${n} bóng: cùng kéo lên nên càng cao.`
        : `Đang ở dưới nước, treo thêm ${n} vật nặng: cùng kéo xuống nên càng sâu.`;
    default: {
      const crossed = result > 0 === b > 0 && result !== 0;
      if (b > 0) return crossed
        ? `Lên ${n} bậc: ${-a} bậc đầu mới tới mặt nước, còn ${left} bậc vượt lên trên.`
        : `Lên ${n} bậc nhưng chưa tới mặt nước: vẫn sâu ${left} bậc nên kết quả âm.`;
      return crossed
        ? `Xuống ${n} bậc: ${a} bậc đầu mới tới mặt nước, còn ${left} bậc chìm sâu xuống.`
        : `Xuống ${n} bậc nhưng chưa chạm mặt nước: vẫn cao ${left} bậc nên kết quả dương.`;
    }
  }
}

/** The load read as a sum: 2 bóng và 5 vật nặng is 2 + (−5). */
export const loadText = s => {
  if (!s.balloons && !s.weights) return "Tàu không mang gì: 0, ngay mặt nước.";
  return `${s.balloons} bóng, ${s.weights} vật nặng: ${s.balloons} + ${term(-s.weights || 0)} = ${plain(height(s))}`;
};

/** Friendly words for a move that could not be made, or was made only in part. */
export function refusal(s, action, kind, r) {
  if (r.why === "stock") return kind === "pair" ? "Hết bóng nên không ghép được cặp 0. Trên tàu còn vật nặng, thử với chúng xem!" : "Kệ hết bóng rồi! Tàu muốn nổi lên thì còn cách nào khác?";
  if (r.why === "none") {
    if (action === "drop") return "Trên tàu không có đủ một bóng và một vật nặng để gỡ thành cặp 0.";
    const { name } = KINDS[kind];
    if (r.moved) return `Trên tàu chỉ có ${r.moved} ${name} để bỏ. Muốn bỏ thêm thì mang cặp 0 vào.`;
    if (!inStock(s, "balloon")) return `Trên tàu không còn ${name} nào để bỏ.`;
    return `Không có ${name} nào để bỏ! Mang cặp 0 vào trước: tàu đứng yên mà lại có ${name}.`;
  }
  if (r.why === "full") {
    if (height(s) === MAX && kind !== "weight") return "Số 10 là cao nhất trên cột đo. Muốn đi tiếp thì đi xuống nhé!";
    if (height(s) === MIN && kind !== "balloon") return "Số −10 là đáy của cột đo. Muốn đi tiếp thì đi lên nhé!";
    return "Hết móc treo rồi (mỗi loại 10 móc). Gỡ bớt cặp 0: tàu vẫn đứng yên mà có thêm móc trống.";
  }
  return "";
}

// ---------- guess, then try ----------
export const isCorrect = s => Number.isInteger(s.answer) && s.answer === compute(s.qa, s.qb, s.qop).result;

// Every question whose answer is on the gauge, by kind: add or subtract, a positive or a negative.
const QUESTIONS = [[1, 1], [1, -1], [-1, 1], [-1, -1]].map(([op, unit]) => {
  const list = [];
  for (let a = -8; a <= 8; a++)
    for (let k = 2; k <= 6; k++)
      if (Math.abs(a + op * unit * k) <= MAX) list.push([a, unit * k, op]);
  return list;
});
const pickFrom = (list, rnd) => list[Math.min(list.length - 1, Math.max(0, Math.floor(rnd() * list.length) || 0))];

/** Pose a new question. `rnd` returns a number in [0, 1). */
export function newQuestion(s, rnd = Math.random) {
  const same = q => q[0] === s.qa && q[1] === s.qb && q[2] === s.qop;
  [s.qa, s.qb, s.qop] = pickFrom(pickFrom(QUESTIONS, rnd).filter(q => !same(q)), rnd);
  s.answer = 0;
  s.status = "";
  return s;
}

const kindOf = b => (b > 0 ? "balloon" : "weight");

/** Put the boat where the question starts. For half of the "take off" questions what must come off
 * is already there; for the other half the learner has to fetch zero pairs first. */
export function setUpQuestion(s) {
  const { a, b, sign: op } = compute(s.qa, s.qb, s.qop);
  const have = Math.max(0, Math.sign(b) * a);
  const ready = op === -1 && (Math.abs(a) + Math.abs(b)) % 2 === 0;
  setHome(s, a, ready ? Math.max(0, Math.abs(b) - have) : 0);
}

/** What the question asks the hands to do: "bỏ 5 vật nặng". */
export function orderText(s) {
  const { b, sign: op } = compute(s.qa, s.qb, s.qop);
  const what = `${Math.abs(b)} ${KINDS[kindOf(b)].name}`;
  return op === 1 ? `${b > 0 ? "buộc" : "treo"} thêm ${what}` : `bỏ ${what}`;
}

/** Has the calculation asked for just been done by hand? */
export const questionDone = s => {
  const r = run(s);
  return !!r && r.a === s.qa && r.b === s.qb && r.sign === s.qop;
};
/** Same start, same end, but by the other move: 2 + 4 where 2 − (−4) was asked. */
export const otherWay = s => {
  const r = run(s);
  return !!r && r.a === s.qa && r.b === -s.qb && r.sign === -s.qop && r.b !== 0;
};
/** Is the question still waiting to be done? */
export const isOpen = s => s.mission === "quiz" && (s.status === "" || s.status === "set");

/** The question has been done by hand: check the flag, if there is one. False if there is nothing to close. */
export function closeQuestion(s) {
  if (!isOpen(s) || !questionDone(s)) return false;
  s.status = s.status !== "set" ? "seen" : isCorrect(s) ? "right" : "wrong";
  return true;
}

export function plantFlag(s, value) {
  if (!isOpen(s)) return false;
  s.answer = int(value, MIN, MAX);
  s.status = "set";
  return true;
}

/** Four answers to pick from, smallest first: the right one and the usual slips. */
export function guessChoices(s) {
  const { a, b, result } = compute(s.qa, s.qb, s.qop);
  const n = Math.abs(b);
  const out = [result];
  for (const v of [a - n, a + n, -result, n - Math.abs(a), -Math.abs(a) - n, Math.abs(a) + n, result + 2, result - 2, result + 1, result - 1])
    if (out.length < 4 && Math.abs(v) <= MAX && !out.includes(v || 0)) out.push(v || 0);
  return out.sort((x, y) => x - y);
}

/** Why the flag was in the wrong place, in one sentence. */
export function whyWrong(s) {
  const { a, b, move, result } = compute(s.qa, s.qb, s.qop);
  const [thing, n] = [KINDS[kindOf(b)].name, Math.abs(b)];
  if ((s.answer - a) * move <= 0) {
    return `${s.qop === 1 ? "Thêm" : "Bỏ"} ${thing} thì tàu ${move > 0 ? "nổi lên" : "đi xuống"}, không phải ${s.answer === a ? "đứng yên" : move > 0 ? "chìm xuống" : "nổi lên"}.`;
  }
  if (s.answer === -result) return `Đúng khoảng cách nhưng nhầm phía: ${result > 0 ? "trên" : "dưới"} mặt nước là số ${result > 0 ? "dương" : "âm"}.`;
  return `Đúng chiều rồi, nhưng từ ${plain(a)} phải đếm đủ ${n} bậc.`;
}

// ---------- missions ----------
export const TREASURE = { real: -7, decoy: -3 };
export const GULL = 5; // the opposite of −5
export const STAR = { nobuoy: 1, twoways: 6 };

export function startMission(s, id) {
  s.mission = known(MISSIONS, id, "none");
  s.wayAdd = s.wayTake = false;
  if (s.mission === "none") return setHome(s, height(s), 0);
  if (s.mission === "quiz") {
    s.answer = 0;
    s.status = "";
    return setUpQuestion(s);
  }
  setHome(s, MISSIONS[s.mission].home, MISSIONS[s.mission].spare);
}

/** Note which of the two ways from 2 to 6 has just been done. Returns true if it is a new one. */
export function noteWay(s) {
  const r = run(s);
  if (s.mission !== "twoways" || !r || r.a !== 2 || r.result !== STAR.twoways) return false;
  const key = r.sign === 1 ? "wayAdd" : "wayTake";
  if (s[key]) return false;
  s[key] = true;
  return true;
}

/** Is the mission achieved by a boat that has come to rest like this? */
export function missionMet(s, id = s.mission) {
  const v = height(s);
  if (id === "deeper") return v === TREASURE.real;
  if (id === "opposite") return v === GULL;
  if (id === "nobuoy") return v === STAR.nobuoy && s.balloons === 1; // the one balloon it came with
  if (id === "twoways") return s.wayAdd === true && s.wayTake === true;
  return false;
}

// ---------- untrusted state ----------
const pickList = (v, allowed) => (Array.isArray(v) ? allowed.filter(id => v.includes(id)) : []);

/** Keep only known keys with usable values that agree with one another. */
export function sanitize(incoming, base = initialState()) {
  const src = incoming && typeof incoming === "object" ? incoming : {};
  const num = (key, lo, hi) => int(typeof src[key] === "number" && Number.isFinite(src[key]) ? src[key] : base[key], lo, hi);
  const out = {
    balloons: num("balloons", 0, HOOKS),
    weights: num("weights", 0, HOOKS),
    act: known(ACTS, src.act, "none"),
    n: num("n", 0, MAX),
    home: num("home", MIN, MAX),
    spare: 0,
    grab: num("grab", 1, MAX_GRAB),
    mission: known(MISSIONS, src.mission, base.mission),
    qa: num("qa", MIN, MAX),
    qb: num("qb", MIN, MAX),
    qop: src.qop === 1 || src.qop === -1 ? src.qop : base.qop,
    answer: num("answer", MIN, MAX),
    status: ["", "set", "right", "wrong", "seen"].includes(src.status) ? src.status : base.status,
    solved: num("solved", 0, 9999),
    wayAdd: src.wayAdd === true,
    wayTake: src.wayTake === true,
    won: pickList(src.won, GOALS),
    cases: pickList(src.cases, CASE_IDS),
    showDist: typeof src.showDist === "boolean" ? src.showDist : base.showDist,
  };
  for (const key of Object.keys(LOOKS)) out[key] = known(LOOKS[key], src[key], base[key]);
  out.spare = num("spare", 0, HOOKS - Math.abs(out.home));
  // the running calculation must have started somewhere on the gauge
  const act = ACTS[out.act];
  const start = act ? height(out) - act.op * act.unit * out.n : 0;
  if (!act || (out.act === "zero") !== (out.n === 0) || Math.abs(start) > MAX) { out.act = "none"; out.n = 0; }
  // a question needs something to move and an answer on the gauge
  if (out.qb === 0 || Math.abs(out.qa + out.qop * out.qb) > MAX) {
    Object.assign(out, { qa: base.qa, qb: base.qb, qop: base.qop, answer: 0, status: "" });
  }
  if (out.status === "right" || out.status === "wrong") out.status = isCorrect(out) ? "right" : "wrong";
  closeQuestion(out); // saved in the second between the last move and the verdict
  // a mission that arrives finished is not finished again by the next move
  if (out.mission !== "twoways") out.wayAdd = out.wayTake = false;
  if (missionMet(out) && !out.won.includes(out.mission)) out.won = GOALS.filter(id => id === out.mission || out.won.includes(id));
  return out;
}
