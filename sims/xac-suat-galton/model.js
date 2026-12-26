// A peg board at the school fair. Each ball meets `rows` pegs and turns right with probability p at each one,
// independently of every other peg and of every other ball. Its slot is the number of right turns: X ~ B(rows, p).
//
// Four jobs share the board: guess one ball (luck), pour many (law), trace the paths by hand (paths), and
// set the prizes of the stall (stall). Everything counted here is in points, never money.

export const MAX_ROWS = 12;
export const MAX_BALLS = 10000; // what the slots hold
export const TICKET = 10; // points a guest pays for one ball
export const TRIES = 5; // guesses in the first job
export const MARKS = [10, 100, 1000]; // pours are photographed at these numbers of balls
export const GAP_GOAL = 0.02; // job 2: every slot within 2 percentage points of the theory…
export const GAP_BALLS = 500; // …with at least this many balls
const CLOSE = 0.03; // two pours whose shares differ by no more than this look the same
export const FAIR = 0.2; // points: how close the average payout must be to the ticket
export const FAIR_PRIZE = 50;
export const FAIR_BALLS = 300;
export const FRIENDS = 9; // balls already on the board when the learner arrives
export const RANGE = {
  rows: { min: 3, max: MAX_ROWS, step: 1 },
  p: { min: 0.1, max: 0.9, step: 0.05 },
  traceRows: { min: 2, max: 5, step: 1 },
  prize: { min: 0, max: 200, step: 5 },
};
export const TASKS = ["luck", "law", "paths", "stall"];
export const SHAPES = ["none", "flat", "bell", "random"];
export const QUIZ = ["none", "hot", "due", "same"];
export const STALL_GUESSES = ["none", "gain", "even", "loss"];

const SEED = 347; // chosen so that the friends' nine balls look as patternless as nine balls often do
const clamp = (v, lo, hi) => Math.min(hi, Math.max(lo, v));
const zeros = rows => Array(rows + 1).fill(0);
const sum = a => a.reduce((x, y) => x + y, 0);

// ---------- probability ----------
export function choose(n, k) {
  let c = 1;
  for (let i = 1; i <= k; i++) c = (c * (n - k + i)) / i;
  return Math.round(c);
}

/** P(X = k) for X ~ B(n, p). */
export const binomial = (n, k, p) => choose(n, k) * p ** k * (1 - p) ** (n - k);
export const distribution = (n, p) => Array.from({ length: n + 1 }, (_, k) => binomial(n, k, p));

/** Mean np and standard deviation √(np(1 − p)) of B(n, p). */
export const theory = (n, p) => ({ mean: n * p, sd: Math.sqrt(n * p * (1 - p)) });

/** Number of balls, sample mean and standard deviation (dividing by N, as in the school formula). */
export function stats(bins) {
  const n = sum(bins);
  if (!n) return { n: 0, mean: 0, sd: 0 };
  const mean = bins.reduce((a, c, k) => a + c * k, 0) / n;
  const variance = bins.reduce((a, c, k) => a + c * (k - mean) ** 2, 0) / n;
  return { n, mean, sd: Math.sqrt(variance) };
}

/** The slot furthest from the theory: its gap in balls, and the same gap as a share of all N balls. */
export function maxGap(bins, p) {
  const n = sum(bins);
  let slot = 0;
  let count = 0;
  if (n) bins.forEach((c, k) => {
    const gap = Math.abs(c - n * binomial(bins.length - 1, k, p));
    if (gap > count) { count = gap; slot = k; }
  });
  return { n, slot, count, share: n ? count / n : 0 };
}

// ---------- balls ----------
/** Seedable generator (mulberry32). Advances s.seed and returns a number in [0, 1). */
export function random(s) {
  s.seed = (s.seed + 0x6d2b79f5) >>> 0;
  let t = s.seed;
  t = Math.imul(t ^ (t >>> 15), t | 1);
  t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
}

/** Drop one ball: returns its path (1 = right, 0 = left at each row) and counts it in its slot. */
export function dropBall(s) {
  const path = [];
  let k = 0;
  for (let i = 0; i < s.rows; i++) {
    const right = random(s) < s.p ? 1 : 0;
    path.push(right);
    k += right;
  }
  if (s.last === k) s.again[k]++; // two in a row in the same slot, to check that balls have no memory
  s.last = k;
  s.bins[k]++;
  const m = MARKS.indexOf(sum(s.bins));
  if (m >= 0) s.marks[m] = [...s.bins];
  return path;
}

/** Empty the slots. The seed keeps going, so the next balls are new ones. */
export function clear(s) {
  s.bins = zeros(s.rows);
  s.again = zeros(s.rows);
  s.last = -1;
  s.marks = [];
  s.pending = 0;
  s._balls = [];
}

/** Tip the balls out but remember their heights, to lay the next pour over them. */
export function empty(s) {
  finishPour(s);
  if (sum(s.bins) >= 100) { s.prev = s.bins; s.prevP = s.p; }
  clear(s);
}

/** After the ball in slot k, how often did the next one go to k again? (null: no such ball yet) */
export function afterSame(s, k) {
  const followed = s.bins[k] - (s.last === k ? 1 : 0);
  return followed > 0 ? { followed, again: s.again[k], share: s.again[k] / followed } : null;
}

/** Ask for `count` more balls; returns how many still fit. */
export function pour(s, count) {
  const fits = clamp(Math.floor(count), 0, MAX_BALLS - sum(s.bins) - s.pending);
  s.pending += fits;
  return fits;
}

/** Let every waiting ball fall at once: exactly the balls the learner would have watched. */
export function finishPour(s) {
  while (s.pending > 0) { s.pending--; dropBall(s); }
}

export const busy = s => s.pending > 0 || (s._balls?.length ?? 0) > 0;
/** Slots as they look right now: balls still in the air are not in their slot yet. */
export function landed(s) {
  const bins = [...s.bins];
  for (const b of s._balls ?? []) bins[b.slot]--;
  return bins;
}

export const FLY = 0.085; // s a poured ball takes from one row of pegs to the next
export const FLY_HAND = 0.3; // the ball the learner drops by hand is slow enough to follow
/** Balls leave the funnel faster when many are waiting: 100 take about 2 s, 1000 about 7 s. */
export const rate = pending => clamp(pending / 2.5, 40, 170);

/** Drop one ball by hand; its path is decided peg by peg by the generator and is the path it is drawn on. */
export function dropByHand(s) {
  if (sum(s.bins) + s.pending >= MAX_BALLS) return null;
  const path = dropBall(s);
  const ball = { path, slot: sum(path), t: -0.8, pace: FLY_HAND, hand: true };
  (s._balls ??= []).push(ball);
  return ball;
}

/** Release waiting balls and move those in the air. Returns the balls that reached their slot in this step. */
export function advance(s, dt) {
  s._balls ??= [];
  s._due = (s._due ?? 0) + dt * (s._rate ?? 40);
  if (s.pending > 0) {
    s._rate = Math.max(s._rate ?? 0, rate(s.pending));
    while (s._due >= 1 && s.pending > 0) {
      s._due -= 1;
      s.pending--;
      const path = dropBall(s);
      s._balls.push({ path, slot: sum(path), t: -0.8, pace: FLY });
    }
  }
  if (!s.pending) { s._due = 1; s._rate = 0; } // the next ball asked for leaves at once
  const down = [];
  // the last leg, from the last peg to the bottom of the slot, is longer than the way between two rows
  for (const b of s._balls) b.t += (dt / b.pace) * (b.t >= b.path.length ? (b.hand ? 0.7 : 0.4) : 1);
  s._balls = s._balls.filter(b => (b.t < b.path.length + 1 ? true : (down.push(b), false)));
  return down;
}

// ---------- the board ----------
export function initialState() {
  const s = {
    task: "luck",
    rows: 8,
    p: 0.5,
    seed: SEED, // state of the random generator: the same seed replays the same balls
    bins: zeros(8), // bins[k] = balls that turned right k times
    again: zeros(8), // again[k] = balls in slot k that came straight after another ball in slot k
    last: -1, // slot of the latest ball
    marks: [], // the slots when the pour passed 10, 100 and 1000 balls
    prev: [], // the slots of the pour before this one
    prevP: 0.5, // and the p it was poured with
    pending: 0, // balls still waiting to be released
    pick: -1, // the slot the learner points at (-1: none)
    showTheory: false,
    showPascal: false,
    tries: [], // guesses of job 1, each as 100 × guessed slot + slot reached
    quiz: "none",
    shapeGuess: "none",
    traceRows: 4,
    target: 2,
    trace: [], // the path being traced: 1 = right, 0 = left
    found: [], // finished paths, as binary numbers with bit i = turn at row i
    pathGuess: 0,
    prizes: defaultPrizes(8),
    prize: 0, // prize of the slot the learner points at
    stallGuess: "none",
    revealed: false, // the average payout is shown once the learner has seen a crowd play
    done: [false, false, false, false], // jobs finished
    right: [false, false, false, false], // guesses that came true, so that each is reported once
  };
  for (let i = 0; i < FRIENDS; i++) dropBall(s);
  return s;
}

/** The number of rows or p has changed: old balls belong to another board. A tilt (from the
 * old value `p`) keeps their outline to compare. */
export function newBoard(s, p = s.p) {
  s.rows = clamp(Math.round(s.rows), RANGE.rows.min, RANGE.rows.max);
  if (sum(s.bins) >= 100) { s.prev = s.bins; s.prevP = p; }
  clear(s);
  if (s.prev.length !== s.rows + 1) s.prev = [];
  s.tries = [];
  s.quiz = "none";
  if (s.pick > s.rows) s.pick = -1;
  if (s.prizes.length !== s.rows + 1) s.prizes = defaultPrizes(s.rows);
  s.prize = s.pick < 0 ? 0 : s.prizes[s.pick];
}

export function pickSlot(s, k) {
  s.pick = clamp(Math.round(k), -1, s.rows);
  s.prize = s.pick < 0 ? 0 : s.prizes[s.pick];
}

export function startTask(s, task) {
  s.task = TASKS.includes(task) ? task : "luck";
  s.pending = 0;
  s._balls = [];
  if (s.task === "paths") {
    newTrace(s);
    s.showPascal = false;
    return;
  }
  clear(s);
  s.prev = [];
  pickSlot(s, -1);
  s.showTheory = s.task !== "luck";
  s.showPascal = false;
  if (s.task === "luck") { s.tries = []; s.quiz = "none"; }
  if (s.task === "law") s.shapeGuess = "none";
  if (s.task === "stall") { s.stallGuess = "none"; s.revealed = false; }
}

// ---------- job 1: one ball ----------
export const readTry = code => ({ pick: Math.floor(code / 100), slot: code % 100 });
export const hits = s => s.tries.filter(t => readTry(t).pick === readTry(t).slot).length;
/** Write a guessed ball on the card (`pick` was fixed when it left the hand); true if it is one of the five. */
export function noteTry(s, slot, pick = s.pick) {
  if (s.task !== "luck" || pick < 0 || s.tries.length >= TRIES) return false;
  s.tries.push(pick * 100 + slot);
  return true;
}
export const quizOpen = s => s.task === "luck" && s.tries.length >= TRIES;

// ---------- job 3: paths ----------
export const slotOf = code => { let k = 0; for (let c = code; c; c >>= 1) k += c & 1; return k; };
export const turns = (code, n) => Array.from({ length: n }, (_, i) => (code >> i) & 1);
export const spell = path => path.map(t => (t ? "P" : "T")).join("");
export const foundIn = (s, k) => s.found.filter(code => slotOf(code) === k);
/** Every path of an n-row board, in slot order. */
export const allPaths = n => Array.from({ length: 2 ** n }, (_, code) => code).sort((a, b) => slotOf(a) - slotOf(b) || a - b);

export function newTrace(s) {
  s.traceRows = clamp(Math.round(s.traceRows), RANGE.traceRows.min, RANGE.traceRows.max);
  s.trace = [];
  s.found = [];
  s.pathGuess = 0;
  s.target = Math.floor(s.traceRows / 2);
}

/** One turn at the next peg. At the bottom: { slot, code, fresh } and the ball goes back to the top. */
export function turn(s, right) {
  s.trace.push(right ? 1 : 0);
  if (s.trace.length < s.traceRows) return null;
  const code = s.trace.reduce((a, t, i) => a + (t << i), 0);
  const fresh = !s.found.includes(code);
  if (fresh) s.found.push(code);
  s.trace = [];
  return { slot: slotOf(code), code, fresh };
}
export const targetDone = s => foundIn(s, s.target).length === choose(s.traceRows, s.target);
export const allFound = s => s.found.length === 2 ** s.traceRows;
export function fillPaths(s) {
  for (const code of allPaths(s.traceRows)) if (!s.found.includes(code)) s.found.push(code);
  s.trace = [];
}

// ---------- job 4: prizes ----------
// Half of a symmetric table, from the end slot to the middle. Every table looks generous, yet pays back less
// than the ticket on a level board.
const TABLES = {
  3: [20, 5], 4: [50, 5, 0], 5: [60, 15, 0], 6: [100, 20, 5, 0], 7: [100, 40, 10, 0], 8: [100, 40, 15, 5, 0],
  9: [150, 60, 25, 10, 0], 10: [200, 80, 30, 10, 5, 0], 11: [200, 100, 50, 20, 5, 0], 12: [200, 150, 60, 20, 10, 5, 0],
};
export const defaultPrizes = n => Array.from({ length: n + 1 }, (_, k) => TABLES[n][Math.min(k, n - k)]);
/** What the stall pays per ball in the long run: Σ P(X = k)·prize(k). */
export const averagePrize = s => s.prizes.reduce((a, z, k) => a + z * binomial(s.rows, k, s.p), 0);
/** What it has really taken and paid for the balls in the slots. */
export function till(s, bins = s.bins) {
  const guests = sum(bins);
  const paid = bins.reduce((a, c, k) => a + c * s.prizes[k], 0);
  return { guests, taken: guests * TICKET, paid, profit: guests * TICKET - paid, average: guests ? paid / guests : 0 };
}
export const isFair = s => Math.abs(averagePrize(s) - TICKET) <= FAIR + 1e-9;
/** Set the prize of a slot; new prizes mean new guests, so the slots are emptied. */
export function setPrize(s, k, value) {
  if (!(k >= 0 && k <= s.rows)) return;
  const { min, max, step } = RANGE.prize;
  s.prizes[k] = clamp(Math.round(value / step) * step, min, max);
  if (k === s.pick) s.prize = s.prizes[k];
  if (sum(s.bins) || s.pending) { clear(s); s.prev = []; }
}
/** Did the crowd leave the stall with more points (gain), about even, or fewer (loss)? */
export function stallOutcome(s, bins = s.bins) {
  const t = till(s, bins);
  if (!t.guests) return "none";
  return Math.abs(t.average - TICKET) <= FAIR ? "even" : t.profit > 0 ? "gain" : "loss";
}

// ---------- words ----------
// Every sentence is chosen from the numbers, so that it stays true on every board. `fmt(x, digits)` writes a number.
/** A share as a percentage; a rare thing never reads as "0%". */
export function percent(x, fmt, digits = 1) {
  const least = 10 ** -digits;
  return x > 0 && x * 100 < least / 2 ? `dưới ${fmt(least, digits)}%` : `${fmt(x * 100, digits)}%`;
}

/** A gap in percentage points; one just above the goal does not read as the goal. */
export function points(share, fmt) {
  const v = share * 100, goal = GAP_GOAL * 100;
  if (v > 0 && v < 0.05) return `dưới ${fmt(0.1, 1)}`;
  return share > GAP_GOAL && v < goal + 0.05 ? fmt(Math.max(goal + 0.01, Math.ceil(v * 100) / 100), 2) : fmt(v, 1);
}

/** The slot where two pours differ most, as shares of each pour. */
export function apart(a, b) {
  const A = sum(a), B = sum(b);
  let slot = 0;
  const d = k => Math.abs(a[k] / A - b[k] / B);
  for (let k = 1; k < a.length; k++) if (d(k) > d(slot)) slot = k;
  return { slot, before: a[slot] / A, now: b[slot] / B, share: d(slot) };
}

/** A pile with its top inside the board looks like a bell; on a steep board the top sits against the edge. */
export function isBell(n, p) {
  const q = distribution(n, p);
  return Math.max(...q.slice(1, n)) > Math.max(q[0], q[n]) + 1e-9;
}

export function slotStory(s, k, fmt) {
  const n = sum(s.bins), m = afterSame(s, k), share = s.bins[k] / n;
  const all = `Ô ${k} có ${fmt(s.bins[k], 0)} trong ${fmt(n, 0)} viên, tức ${percent(share, fmt)}`;
  if (m?.followed >= 80) return `${all}. Xét riêng ${fmt(m.followed, 0)} viên rơi ngay sau một viên ô ${k}: ${percent(m.share, fmt)} lại vào ô ${k}, ${Math.abs(m.share - share) <= Math.min(0.05, share / 3) ? "cũng cỡ ấy thôi" : "lệch vì mới có ít viên như thế"}. Bi không nhớ viên trước.`;
  return `${all}. Lí thuyết là ${percent(binomial(s.rows, k, s.p), fmt, 2)}: có ${choose(s.rows, k)} đường tới ô này.`;
}

function lawWords(s, fmt, lead) {
  const n = sum(s.bins), g = maxGap(s.bins, s.p), gap = `${points(g.share, fmt)} điểm %`, met = missionMet(s, "law");
  if (n < 100) return { text: `Mới có ${fmt(n, 0)} viên nên hình còn dễ lộn xộn, ô ${g.slot} lệch lí thuyết ${gap}. Đổ thêm nhiều vào!` };
  if (s.prev.length && n >= GAP_BALLS && s.prevP !== s.p) {
    const a = stats(s.prev).mean, b = stats(s.bins).mean, tilt = `p đổi từ ${fmt(s.prevP)} thành ${fmt(s.p)}`;
    return (b - a) * (s.p - s.prevP) > 0 && fmt(a) !== fmt(b)
      ? { text: `${lead}Nghiêng bảng làm ${tilt}, cả đống bi dời sang ${b > a ? "phải" : "trái"}: trung bình số lần rẽ phải mẻ trước là ${fmt(a)}, mẻ này là ${fmt(b)}.`, tone: "good" }
      : { text: `${lead}Bảng chỉ nghiêng thêm chút ít (${tilt}) nên may rủi của từng mẻ che mất. Nghiêng nhiều hơn xem sao!` };
  }
  if (s.prev.length && n >= GAP_BALLS) {
    const d = apart(s.prev, s.bins);
    if (d.share > CLOSE) return { text: `${lead}So với nét đứt của mẻ trước, lệch nhiều nhất ở ô ${d.slot}: ${percent(d.before, fmt)} và ${percent(d.now, fmt)}. Mẻ càng đông bi thì các hình thường càng khớp nhau.`, tone: met ? "good" : "" };
    return met ? { text: `${lead}Bi khác, đường rơi khác, vậy mà hình gần như chồng khít nét đứt của mẻ trước. Một viên thì may rủi, cả đống thì có quy luật.`, tone: "good" }
      : { text: `${lead}Hình lại giống nét đứt của mẻ trước! Ô ${g.slot} còn lệch ${gap}, đổ thêm vào mẻ này thì độ lệch so với cả đống thường nhỏ dần.` };
  }
  if (met) return { text: `${lead}${s.p === 0.5 ? "Bi dồn thành quả chuông vì có nhiều đường dẫn tới các ô giữa" : `Bi dồn quanh số lần rẽ phải trung bình np = ${fmt(s.rows * s.p)}`}. Lệch nhiều nhất chỉ ${gap}. Dốc bi ra, đổ mẻ khác xem có giống không!`, tone: "good" };
  if (g.share <= GAP_GOAL) return { text: `${lead}Lệch nhiều nhất chỉ ${gap}, nhưng mới có ${fmt(n, 0)} viên. Đổ cho đủ ${GAP_BALLS} viên xem có giữ được không!` };
  return { text: `${lead}Ô ${g.slot} còn lệch ${gap}, vì từng viên vẫn may rủi. Đổ thêm: số viên lệch có thể tăng, nhưng so với cả đống thì thường nhỏ dần.` };
}

function pathWords(s, fmt, lead) {
  const { traceRows: r, target: k } = s, c = choose(r, k), have = foundIn(s, k).length;
  if (allFound(s)) return { text: `Cả thảy ${s.found.length} đường, chia về các ô: ${Array.from({ length: r + 1 }, (_, i) => choose(r, i)).join(", ")}. Khi p = 0,5 đường nào cũng dễ như nhau, nên ô ${k} có xác suất ${c}/${2 ** r} = ${fmt((c / 2 ** r) * 100, 3)}%.`, tone: "good" };
  if (have === c) return { text: c === 1 ? `Ô ${k} chỉ có đúng 1 đường: hàng nào cũng phải rẽ ${k ? "phải" : "trái"}.` : `${lead}Ô ${k} có ${c} đường, ô 0 chỉ có 1. Bảng để thẳng thì ô ${k} dễ trúng gấp ${c} lần ô 0, vì nhiều đường dẫn tới chứ không phải vì bi thích nó.`, tone: "good" };
  if (s.trace.length) return { text: `Đã rẽ phải ${sum(s.trace)} lần, còn ${r - s.trace.length} hàng đinh. Cần đúng ${k} lần rẽ phải để tới ô ${k}.` };
  if (!s.pathGuess && !s.found.length) return { text: c === 1 ? `Hàng nào cũng rẽ ${k ? "phải" : "trái"} thì mới tới ô ${k}. Đoán xem ô ${k} có mấy đường?` : `Bảng để thẳng thì ô giữa hay trúng nhất, vì sao nhỉ? Ô 0 chỉ có 1 đường tới. Đoán xem ô ${k} có mấy đường?` };
  return { text: `Kéo viên bi luồn qua đinh xuống ô ${k}. ${have ? `Đã có ${have} đường, tìm tiếp đường khác.` : "Mỗi đường phải khác nhau ở ít nhất một chỗ rẽ."}` };
}

function stallWords(s, fmt, lead) {
  const avg = averagePrize(s), m = till(s), fair = isFair(s), big = s.prizes.some(z => z >= FAIR_PRIZE);
  const result = v => { const x = Math.round(v); return !x ? "hòa vốn" : `${x > 0 ? "lãi" : "lỗ"} ${fmt(Math.abs(x), 0)} điểm`; };
  const price = fmt(avg, !fair && Math.abs(Math.abs(avg - TICKET) - FAIR) < 0.005 ? 3 : 2);
  const dull = { text: `Trung bình trả ${price} điểm, sát giá vé rồi. Nhưng chưa ô nào có giải từ ${FAIR_PRIZE} điểm nên khách chê kém vui. Đặt một giải to đi!` };
  if (!m.guests) {
    if (!s.revealed) return { text: s.stallGuess === "none" ? `Vé ${TICKET} điểm một viên, ${s.prizes.filter(z => z > 0).length} trong ${s.rows + 1} ô có giải! Mời 1.000 khách thì quầy lãi hay lỗ? Đoán đi!` : "Chú ghi lời đoán rồi. Kéo xô bi vào phễu: mỗi viên là một khách!" };
    if (fair) return big ? { text: `Trung bình trả ${price} điểm, sát giá vé rồi. Mời ${FAIR_BALLS} khách trở lên vào thử đi!`, tone: "good" } : dull;
    const change = 5 * binomial(s.rows, s.pick, s.p);
    return { text: `Trung bình trả ${price} điểm mỗi lượt, ${avg < TICKET ? "còn thiếu" : "thừa"} ${fmt(Math.abs(TICKET - avg))}. ${s.pick < 0 ? "Chạm vào thẻ giải của một ô để sửa." : `Sửa giải ô ${s.pick} đi 5 điểm thì trung bình đổi ${change < 0.005 ? "chưa tới 0,01" : fmt(change)} điểm. Ô nào làm đổi nhiều nhất?`}` };
  }
  const guests = `${fmt(m.guests, 0)} khách`, got = result(m.profit);
  if (missionMet(s, "stall")) {
    const due = result(m.guests * (TICKET - avg));
    return { text: `${lead}Giải đã công bằng: trung bình trả ${price} điểm, sát giá vé. Tính trước thì ${guests} làm quầy ${due}, ${due === got ? "thật ra cũng đúng thế." : `thật ra quầy ${got}: chênh nhau là do may rủi.`}`, tone: "good" };
  }
  if (m.guests < 100) return { text: `Mới ${guests}, quầy ${got}. Ít khách thì kết quả còn may rủi, mời cả xô xem sao.` };
  if (fair) return big ? { text: `${lead}Trung bình trả ${price} điểm, sát giá vé rồi. Mới có ${guests}, mời cho đủ ${FAIR_BALLS} khách nhé!` } : dull;
  const rare = distribution(s.rows, s.p).reduce((a, q, k) => a + (s.prizes[k] > TICKET ? q : 0), 0);
  const why = avg > TICKET ? `Tính ra trung bình trả ${price} điểm mỗi lượt, hơn giá vé`
    : rare > 0 && rare < 0.5 ? `Các ô trả hơn giá vé chỉ có xác suất ${percent(rare, fmt)}, nên tính ra trung bình trả ${price} điểm, kém giá vé`
      : `Tính ra trung bình chỉ trả ${price} điểm mỗi lượt, kém giá vé`;
  const luck = m.profit < 0 && avg < TICKET ? " Lần này khách gặp may thôi." : m.profit > 0 && avg > TICKET ? " Lần này quầy gặp may thôi." : "";
  return { text: `${lead}Sau ${guests}, quầy ${got}. ${why}.${luck}` };
}

/** What the host of the stall says when no message of the moment is on. */
export function speech(s, fmt) {
  const lead = s._verdict ?? "", n = sum(s.bins), many = busy(s) && s._batch;
  if (s.task === "paths") return pathWords(s, fmt, lead);
  if (s.task === "stall") return many ? { text: `Khách vào đông quá! Mỗi khách trả ${TICKET} điểm, thả một viên, nhận giải của ô bi rơi vào…` } : stallWords(s, fmt, lead);
  if (s.task === "law") {
    if (many) return { text: "Từng viên vẫn rẽ lung tung. Đừng nhìn một viên, hãy nhìn cả đống…" };
    if (n) return lawWords(s, fmt, lead);
    return { text: s.prev.length ? "Bi mới, đường rơi mới. Liệu hình có khác nét đứt của mẻ trước không? Kéo xô vào phễu!"
      : s.shapeGuess === "none" ? "Đổ cả nghìn viên thì đống bi trong các ô cao thấp ra sao? Đoán trước đi!" : "Được, chú ghi lại rồi. Giờ kéo cả xô bi thả vào phễu!" };
  }
  if (many) return { text: "Ồ, cả đống bi đang rơi! Muốn xem kĩ cả đống thì mở vé 2 nhé." };
  if (s._trail && busy(s)) return { text: "Gặp mỗi chiếc đinh, bi rẽ trái hay rẽ phải là do may rủi…" };
  if (quizOpen(s)) {
    const slot = s.last >= 0 ? s.last : readTry(s.tries.at(-1)).slot;
    if (s.quiz === "same") return { text: `Đúng! Bi và đinh không nhớ viên trước, ô ${slot} vẫn có xác suất ${percent(binomial(s.rows, slot, s.p), fmt)}. Một viên thì may rủi, còn nghìn viên thì sao? Mở vé 2!`, tone: "good" };
    if (s.quiz !== "none") return { text: "Chưa đúng. Viên mới bắt đầu lại từ đầu trên cùng tấm bảng ấy, viên trước không đổi được gì. Em chọn lại nhé.", tone: "warn" };
    return { text: `Em trúng ${hits(s)} trong ${TRIES} lượt. Viên vừa rồi vào ô ${slot}. Vậy viên tiếp theo thì sao?` };
  }
  if (s.pick < 0) return { text: n === FRIENDS && !s.tries.length ? `${FRIENDS} bạn vừa chơi, bi rơi lung tung. Em đoán viên bi của em rơi vào ô nào? Chạm vào ô đó!` : "Em đoán viên bi rơi vào ô nào? Chạm vào ô đó!" };
  return { text: `Em đoán ô ${s.pick}. Kéo viên bi thả vào phễu đồng nhé!` };
}

// ---------- jobs ----------
export function missionMet(s, task) {
  if (task === "luck") return s.tries.length >= TRIES && s.quiz === "same";
  if (task === "law") { const g = maxGap(s.bins, s.p); return g.n >= GAP_BALLS && g.share <= GAP_GOAL; }
  if (task === "paths") return choose(s.traceRows, s.target) >= 6 && targetDone(s);
  if (task === "stall") return isFair(s) && Math.max(...s.prizes) >= FAIR_PRIZE && sum(s.bins) >= FAIR_BALLS;
  return false;
}

/** Keep only a well-formed saved state. Balls that were still waiting land at once, as they would have. */
export function sanitize(incoming, base) {
  const int = (v, lo, hi, d) => (Number.isFinite(v) ? clamp(Math.round(v), lo, hi) : d);
  const list = (v, ok, max) => (Array.isArray(v) && v.length <= max && v.every(ok) ? [...v] : null);
  const flags = v => TASKS.map((_, i) => Array.isArray(v) && v[i] === true);
  const count = c => Number.isInteger(c) && c >= 0 && c <= MAX_BALLS;
  const slots = v => (Array.isArray(v) && v.length === rows + 1 && v.every(count) && sum(v) <= MAX_BALLS ? [...v] : null);
  const angle = v => (Number.isFinite(v) ? Math.round(clamp(v, RANGE.p.min, RANGE.p.max) * 20) / 20 : base.p);
  const one = (v, options, d) => (options.includes(v) ? v : d);
  const rows = int(incoming.rows, RANGE.rows.min, RANGE.rows.max, base.rows);
  const traceRows = int(incoming.traceRows, RANGE.traceRows.min, RANGE.traceRows.max, base.traceRows);
  const bins = slots(incoming.bins) ?? zeros(rows);
  const last = int(incoming.last, -1, rows, -1);
  const again = slots(incoming.again);
  const prizes = Array.isArray(incoming.prizes) && incoming.prizes.length === rows + 1 && incoming.prizes.every(Number.isFinite)
    ? incoming.prizes.map(z => clamp(Math.round(z / RANGE.prize.step) * RANGE.prize.step, RANGE.prize.min, RANGE.prize.max))
    : defaultPrizes(rows);
  const pick = int(incoming.pick, -1, rows, -1);
  const total = sum(bins);
  const marks = [];
  if (Array.isArray(incoming.marks)) for (let m = 0; m < MARKS.length; m++) {
    const at = slots(incoming.marks[m]);
    if (!at || sum(at) !== MARKS[m] || total < MARKS[m] || at.some((c, k) => c > bins[k])) break;
    marks.push(at);
  }
  const s = {
    task: one(incoming.task, TASKS, base.task),
    rows,
    p: angle(incoming.p),
    seed: int(incoming.seed, 0, 0xffffffff, base.seed),
    bins,
    again: again && again.every((c, k) => c <= Math.max(0, bins[k] - 1)) ? again : zeros(rows),
    last: last >= 0 && bins[last] ? last : -1,
    marks,
    prev: (at => (at && sum(at) >= 100 ? at : []))(slots(incoming.prev)),
    prevP: angle(incoming.prevP),
    pending: int(incoming.pending, 0, MAX_BALLS - total, 0),
    pick,
    showTheory: incoming.showTheory === true,
    showPascal: incoming.showPascal === true,
    tries: list(incoming.tries, c => Number.isInteger(c) && c >= 0 && readTry(c).pick <= rows && readTry(c).slot <= rows, TRIES) ?? [],
    quiz: one(incoming.quiz, QUIZ, "none"),
    shapeGuess: one(incoming.shapeGuess, SHAPES, "none"),
    traceRows,
    target: int(incoming.target, 0, traceRows, Math.floor(traceRows / 2)),
    trace: list(incoming.trace, t => t === 0 || t === 1, traceRows - 1) ?? [],
    found: [...new Set(list(incoming.found, c => Number.isInteger(c) && c >= 0 && c < 2 ** traceRows, 2 ** traceRows) ?? [])],
    pathGuess: int(incoming.pathGuess, 0, 20, 0),
    prizes,
    prize: pick < 0 ? 0 : prizes[pick],
    stallGuess: one(incoming.stallGuess, STALL_GUESSES, "none"),
    revealed: incoming.revealed === true,
    done: flags(incoming.done),
    right: flags(incoming.right),
  };
  if (s.tries.length < TRIES) s.quiz = "none";
  finishPour(s);
  return s;
}
