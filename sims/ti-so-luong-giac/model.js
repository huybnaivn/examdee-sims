// A kite on a taut string makes a right triangle: B is the peg, C the kite, A the point on the
// ground straight below the kite (right angle). For the angle α at B: AC is the opposite side,
// AB the adjacent side and the string BC the hypotenuse. Seen from C, AC and AB change places.
//
// One idea runs through every job: the angle alone fixes the ratios of the sides.
// The string is taken as straight and the eye or the hand as being at ground level (B).

export const rad = deg => (deg * Math.PI) / 180;
export const deg = r => (r * 180) / Math.PI;

/** Side lengths for angle B = alpha (deg) and hypotenuse bc. */
export function sides(alpha, bc) {
  return { ab: bc * Math.cos(rad(alpha)), ac: bc * Math.sin(rad(alpha)), bc };
}

/** The four ratios computed from the side lengths, for angle B (or C when atC). */
export function ratios(alpha, bc = 1, atC = false) {
  const { ab, ac } = sides(alpha, bc);
  const opp = atC ? ab : ac;
  const adj = atC ? ac : ab;
  return { opp, adj, hyp: bc, sin: opp / bc, cos: adj / bc, tan: opp / adj, cot: adj / opp };
}

// Exact values from the textbook table.
export const EXACT = {
  30: { sin: "1/2", cos: "√3/2", tan: "√3/3", cot: "√3" },
  45: { sin: "√2/2", cos: "√2/2", tan: "1", cot: "1" },
  60: { sin: "√3/2", cos: "1/2", tan: "√3", cot: "√3/3" },
};
const S2 = Math.SQRT2 / 2;
const S3 = Math.sqrt(3);
export const EXACT_VALUES = {
  30: { sin: 0.5, cos: S3 / 2, tan: S3 / 3, cot: S3 },
  45: { sin: S2, cos: S2, tan: 1, cot: 1 },
  60: { sin: S3 / 2, cos: 0.5, tan: S3, cot: S3 / 3 },
};

// Free flying: find α (angle B) from a ratio. 0 is "no task".
export const TASKS = [
  null,
  { fn: "sin", value: 0.5, text: "sin α = 0,5" },
  { fn: "cos", value: 0.5, text: "cos α = 0,5" },
  { fn: "tan", value: 1, text: "tan α = 1" },
  { fn: "sin", value: 0.8, text: "sin α = 0,8" },
  { fn: "tan", value: 2, text: "tan α = 2" },
  { fn: "cos", value: 0.9, text: "cos α = 0,9" },
  { fn: "cot", value: 3, text: "cot α = 3" },
];

/** The requested angle in degrees, exact (before rounding). */
export function taskAngle(t) {
  const inv = { sin: Math.asin, cos: Math.acos, tan: Math.atan, cot: v => Math.atan(1 / v) };
  return deg(inv[t.fn](t.value));
}

/** True when alpha is the requested angle rounded to the nearest degree. */
export const taskMet = (alpha, task) => !!TASKS[task] && Math.round(alpha) === Math.round(taskAngle(TASKS[task]));

// ---------- numbers as text ----------
export const num = (n, digits = 1) => {
  const r = Math.round(n * 10 ** digits) / 10 ** digits;
  return (Object.is(r, -0) ? 0 : r).toLocaleString("vi-VN", { maximumFractionDigits: digits }).replace("-", "−");
};
/** Does n end after `digits` decimals? Then it may be written with "=", otherwise with "≈". */
export const exact = (n, digits = 1) => Math.abs(n * 10 ** digits - Math.round(n * 10 ** digits)) < 1e-6;
export const eq = (n, digits = 1) => `${exact(n, digits) ? "=" : "≈"} ${num(n, digits)}`;
/** A length for a label: "9" when it is exact, "≈ 17,3" when it has been rounded. */
export const about = (n, digits = 1) => `${exact(n, digits) ? "" : "≈ "}${num(n, digits)}`;
/** "{đối|huyền}" is a stacked fraction on the canvas and "đối/huyền" everywhere else. */
export const plain = text => text.replace(/\{([^|}]*)\|([^}]*)\}/g, "$1/$2");

// ---------- jobs ----------
export const JOBS = ["size", "sides", "reel", "slope", "double", "paper", "free"];
export const WORK = JOBS.slice(0, 6); // the ones with rounds to solve
export const JOB_NAMES = { size: "Thả thêm dây", sides: "Đối hay kề?", reel: "Thả mấy mét?", slope: "Dốc mấy độ?", double: "Góc gấp đôi", paper: "Gấp giấy", free: "Tự do" };
export const ROUNDS = { size: 3, sides: 4, reel: 3, slope: 3, double: 3, paper: 3, free: 1 };
export const KITES = ["sao", "thoi", "ca", "buom"];
export const COLORS_OF = ["son", "cham", "nghe", "la"];
export const FN = ["sin", "cos", "tan"];
export const DEF = { sin: ["đối", "huyền"], cos: ["kề", "huyền"], tan: ["đối", "kề"], cot: ["kề", "đối"] };
export const SIDE_KEY = { "đối": "opp", "kề": "adj", "huyền": "hyp" };

export const A345 = deg(Math.atan2(3, 4)); // the 3-4-5 angle, about 36,9°: every sixth of the string is exact
export const LEN = { min: 5, max: 30, step: 1 }; // m
export const ANGLE = { min: 15, max: 75, step: 5 }; // degrees
export const RISE = { min: 0, max: 120, step: 1 }; // m above the start for 100 m along the ground
export const TILT = { min: 5, max: 45, step: 1 }; // degrees
export const SET = { min: 1, max: 36, step: 1 }; // m, what the learner sets in job 3
export const FREE_MIN = 14; // m, shortest string in free flying: shorter ones are too small to read
export const RUN = 100; // m, the ground distance a slope sign speaks of
export const MAST = 13; // m from the peg to the festival pole
export const PARTNER = 35; // degrees
export const ROWS = 3; // measurements needed before the first job can be judged
export const MIN_STEP = 3; // m, two measurements of the string must differ by this much

const SIZE = [{ alpha: A345, len: 15 }, { alpha: 30, len: 20 }, { alpha: 30, len: 10 }];
export const REEL = [
  { angle: 30, fn: "sin", known: "opp", value: 12, ask: "hyp" },
  { angle: 40, fn: "cos", known: "hyp", value: 25, ask: "adj" },
  { angle: 50, fn: "tan", known: "adj", value: 15, ask: "opp" },
];
export const SLOPE = [{ rise: 10, max: 40 }, { rise: 100, max: 120 }, { height: 3.4, road: 10, tilt: 20, fn: "sin" }];
// Paper: squares and equilateral triangles folded in half. side[k] is a length in units of the paper.
export const PAPER = [
  { angle: 45, fn: "sin", at: "B", opp: 1, adj: 1, hyp: Math.SQRT2 },
  { angle: 60, fn: "sin", at: "B", opp: S3, adj: 1, hyp: 2 },
  { angle: 30, fn: "tan", at: "C", opp: 1, adj: S3, hyp: 2 },
];
/** The three number tiles of a paper round, by side: AB, AC, BC. */
export const TILES = [
  [{ side: "AB", text: "1", v: 1 }, { side: "AC", text: "1", v: 1 }, { side: "BC", text: "√2", v: Math.SQRT2 }],
  [{ side: "AB", text: "1", v: 1 }, { side: "AC", text: "√3", v: S3 }, { side: "BC", text: "2", v: 2 }],
  [{ side: "AB", text: "1", v: 1 }, { side: "AC", text: "√3", v: S3 }, { side: "BC", text: "2", v: 2 }],
];

export const initialState = () => ({
  job: "size",
  round: 0,
  pick: -1, // the learner's answer, -1 = none yet
  alpha: 30, // degrees at the peg (or the line of sight) where it can be changed
  len: 15, // m of string where it can be changed
  rows: [15], // job 1: what has been measured (string lengths, then angles)
  found: false, // the experiment has shown what it is meant to show
  tags: [-1, -1, -1], // job 2: the side (0 = AC, 1 = AB, 2 = BC) under the tags đối, kề, huyền
  lit: false, // job 2: the lamp has been switched on for these tags
  set: 15, // job 3: metres the learner sets
  thrown: false, // job 3: tried with this number
  rise: 0, // job 4: m
  tilt: 10, // job 4: degrees
  folded: false, // job 6
  slots: [-1, -1], // job 6: tile in the numerator and in the denominator
  atC: false, // free: look from the kite instead of from the peg
  task: 0, // free: see TASKS
  won: [0, 0, 0, 0, 0, 0], // one bit for each solved round
  kite: "sao",
  color: "son",
});

const within = (v, lo, hi, step = 1) => {
  const n = Number.isFinite(v) ? v : lo;
  return Math.min(hi, Math.max(lo, lo + Math.round((n - lo) / step) * step));
};
const has = (list, v, other) => (list.includes(v) ? v : other);
const jobNo = job => WORK.indexOf(job);

export const inRound = (s, job, ...rounds) => s.job === job && (!rounds.length || rounds.includes(s.round));
export const isWon = (s, job = s.job, round = s.round) => jobNo(job) >= 0 && !!(s.won[jobNo(job)] & (1 << round));
export const wonCount = (s, job = s.job) => Array.from({ length: ROUNDS[job] }, (_, i) => isWon(s, job, i)).filter(Boolean).length;
export const jobDone = (s, job = s.job) => jobNo(job) >= 0 && wonCount(s, job) === ROUNDS[job];

/** Highest angle the scene allows: the festival pole ends just above the 60° line. */
export const maxAngle = s => (inRound(s, "double", 1) ? 60 : ANGLE.max);
export const setAngle = (s, a) => (s.alpha = s.job === "free" ? within(a, ANGLE.min, ANGLE.max) : within(a, ANGLE.min, maxAngle(s), ANGLE.step));
export const setLen = (s, l) => (s.len = within(l, s.job === "free" ? FREE_MIN : LEN.min, LEN.max));
/** Longest number that can be set: the ground and the pole of rounds 2 and 3 end at 26 m. */
export const maxSet = s => (s.round ? 26 : SET.max);
export const setRise = (s, r) => (s.rise = within(r, 0, SLOPE[s.round === 1 ? 1 : 0].max));
export const setTilt = (s, t) => (s.tilt = within(t, TILT.min, TILT.max));
export function setNumber(s, n) {
  const v = within(n, SET.min, maxSet(s));
  if (isSolved(s)) return s.set;
  if (v !== s.set) { s.set = v; s.thrown = false; }
  return v;
}
/** The panel writes s.set by itself, so the old try no longer belongs to the number that is set now. */
export function panelNumber(s) {
  s.thrown = false;
  return setNumber(s, s.set);
}

export function startRound(s, job, round = 0) {
  const base = initialState();
  s.job = has(JOBS, job, "size");
  s.round = within(round, 0, ROUNDS[s.job] - 1);
  for (const key of ["pick", "found", "tags", "lit", "set", "thrown", "rise", "tilt", "folded", "slots", "atC", "task"]) s[key] = base[key];
  s.alpha = 30;
  s.len = 20;
  s.rows = [];
  if (s.job === "size") { s.len = SIZE[s.round].len; s.rows = [s.round ? s.alpha : s.len]; }
  if (inRound(s, "sides", 3)) s.alpha = PARTNER;
  if (inRound(s, "reel")) s.set = [15, 10, 10][s.round];
  if (inRound(s, "slope")) s.rise = [25, 10, 10][s.round];
  if (inRound(s, "paper", 2)) s.folded = true; // the paper of the round before
  if (s.job === "free") { s.alpha = 50; s.len = 22; }
}

/** Take a find-the-angle challenge. If the kite happens to stand at its angle already, it goes back down (or up), so the angle still has to be found. */
export function startTask(s, task) {
  s.task = within(task, 0, TASKS.length - 1);
  if (taskMet(s.alpha, s.task)) s.alpha = s.alpha > 45 ? ANGLE.min : ANGLE.max;
}

/** The round after this one, or the first of the next job. */
export function nextOf(s) {
  if (s.round + 1 < ROUNDS[s.job]) return [s.job, s.round + 1];
  return [JOBS[(JOBS.indexOf(s.job) + 1) % JOBS.length], 0];
}

/** The right triangle in the scene right now, seen from the angle being studied. */
export function triangle(s) {
  let alpha = s.alpha, bc = s.len, atC = false;
  if (inRound(s, "size", 0)) alpha = A345;
  if (inRound(s, "size", 2)) bc = SIZE[2].len;
  if (inRound(s, "sides", 0, 1, 2)) { alpha = 35; bc = 20; atC = s.round === 1; }
  if (inRound(s, "sides", 3) || inRound(s, "double", 0, 2) || inRound(s, "size", 1)) bc = 20;
  if (inRound(s, "double", 1)) bc = MAST / Math.cos(rad(alpha));
  if (s.job === "reel") { const q = reel(s); alpha = q.angle; bc = q.hyp; }
  if (inRound(s, "slope", 0, 1)) { alpha = deg(Math.atan2(s.rise, RUN)); bc = Math.hypot(s.rise, RUN); }
  if (inRound(s, "slope", 2)) { alpha = s.tilt; bc = SLOPE[2].road; }
  if (s.job === "free") atC = s.atC;
  const r = ratios(alpha, bc, atC);
  return { alpha, angle: atC ? 90 - alpha : alpha, atC, bc, ab: bc * Math.cos(rad(alpha)), ac: bc * Math.sin(rad(alpha)), ...r };
}

// ---------- job 2: names of the sides ----------
export const SIDES = s => (inRound(s, "sides", 2) ? ["DF", "DE", "EF"] : ["AC", "AB", "BC"]);
export const TAGS = ["đối", "kề", "huyền"];
/** The right side for each tag: seen from C, đối and kề change places. */
export const tagGoal = s => (inRound(s, "sides", 1) ? [1, 0, 2] : [0, 1, 2]);
export const tagsFull = s => s.tags.every(t => t >= 0);
export const tagsRight = s => tagsFull(s) && tagGoal(s).every((side, tag) => s.tags[tag] === side);
/** Put a tag on a side (or back in the tray with -1). A tag that lies there already makes room. */
export function placeTag(s, tag, side) {
  if (!inRound(s, "sides", 0, 1, 2) || isSolved(s) || !TAGS[tag] || side < -1 || side > 2) return false;
  if (s.tags[tag] === side) return false;
  const old = s.tags.indexOf(side);
  if (side >= 0 && old >= 0) s.tags[old] = -1;
  s.tags[tag] = side;
  s.lit = false;
  return true;
}

// ---------- job 3: one angle and one side give the rest ----------
export function reel(s) {
  const q = REEL[s.round] ?? REEL[0];
  const one = ratios(q.angle); // the triangle whose hypotenuse is 1
  const t = ratios(q.angle, q.value / one[q.known]); // enlarged until the known side fits
  return { ...q, ...t, need: t[q.ask] };
}
/** The set number is right when it is the exact length rounded to the metre. */
export const hits = s => s.set === Math.round(reel(s).need);

/** Which slip gives exactly this number? null when it matches none (or is right). */
export function slip(s) {
  const q = reel(s);
  if (hits(s)) return null;
  const right = q.ask === "hyp" ? "chia" : "nhân"; // opp = 12 is known and hyp asked, or hyp or adj known
  for (const fn of [q.fn, ...FN.filter(f => f !== q.fn)]) for (const op of ["nhân", "chia"]) {
    if (fn === q.fn && op === right) continue;
    const v = ratios(q.angle)[fn];
    if (Math.round(op === "nhân" ? q.value * v : q.value / v) === s.set) return { fn, op, right };
  }
  return null;
}

// ---------- job 6: paper ----------
export function fractionRight(s) {
  const q = PAPER[s.round], t = TILES[s.round];
  const [a, b] = s.slots;
  if (a < 0 || b < 0) return false;
  const [top, bottom] = DEF[q.fn].map(n => q[SIDE_KEY[n]]);
  return t[a].v === top && t[b].v === bottom;
}
/** Put a tile in a slot (0 numerator, 1 denominator) or take it away with slot -1. */
export function placeTile(s, tile, slot) {
  if (s.job !== "paper" || !s.folded || isSolved(s) || !TILES[0][tile] || slot < -1 || slot > 1) return false;
  if (slot >= 0 && s.slots[slot] === tile) return false;
  const was = s.slots.indexOf(tile);
  if (was < 0 && slot < 0) return false;
  if (was >= 0) s.slots[was] = -1;
  if (slot >= 0) s.slots[slot] = tile;
  return true;
}

// ---------- answers ----------
const RATIO_OPTIONS = ["sin", "cos", "tan"];
const CHOICES = {
  size: [
    { labels: ["Gấp đôi", "Vẫn là 0,6", "Còn một nửa"], right: 1 },
    { labels: ["Cả hai lớn lên", "sin lớn, cos nhỏ", "Không đổi"], right: 1 },
    { labels: ["sin α", "cos α", "tan α"], right: 2 },
  ],
  sides: [null, null, null, { labels: ["cos 35°", "cos 55°", "cos 70°"], right: 1 }],
  reel: [{ labels: RATIO_OPTIONS, right: 0, method: true }, { labels: RATIO_OPTIONS, right: 1, method: true }, { labels: RATIO_OPTIONS, right: 2, method: true }],
  slope: [
    { labels: ["Đúng 10°", "Nhỏ hơn 10°", "Lớn hơn 10°"], right: 1 },
    { labels: ["45°", "57°", "90°"], right: 0 },
    { labels: RATIO_OPTIONS, right: 0, method: true },
  ],
  double: [
    { labels: ["Đúng 20 m", "Chưa tới 20 m", "Hơn 20 m"], right: 1 },
    { labels: ["Gấp đôi", "Gấp ba", "Gấp rưỡi"], right: 1 },
    { labels: ["Còn một nửa", "Còn hơn một nửa", "Không đổi"], right: 1 },
  ],
  paper: [null, null, null],
  free: [null],
};
/** The answers of this round, or null when it is solved with tiles. `method`: a ratio to calculate with. */
export const choices = s => CHOICES[s.job]?.[s.round] ?? null;
export const pickRight = s => !!choices(s) && s.pick === choices(s).right;

/** The experiment has been done: only now is a guess judged. */
export function proved(s) {
  if (inRound(s, "size", 0, 1)) return s.rows.length >= ROWS;
  if (s.job === "reel") return s.thrown && hits(s);
  return s.found;
}
export function isSolved(s) {
  if (inRound(s, "sides", 0, 1, 2)) return s.lit && tagsRight(s);
  if (s.job === "paper") return s.folded && fractionRight(s);
  if (s.job === "free") return false;
  return pickRight(s) && proved(s);
}
/** May an answer be given now? A guess stands until the test is done; a wrong method may be changed at once. */
export function canPick(s) {
  const c = choices(s);
  if (!c || isSolved(s)) return false;
  return s.pick < 0 || !pickRight(s) && (c.method || proved(s));
}
export function choose(s, i) {
  if (!canPick(s) || !choices(s).labels[i] || i === s.pick) return false;
  s.pick = i;
  return true;
}
/** May the scene be tried out? Never before the learner has guessed. */
export function canTry(s) {
  const c = choices(s);
  if (s.job === "free") return true;
  if (!c) return !isSolved(s);
  if (s.job === "double" && s.found) return false; // it stays at 60° among the marks that have appeared
  return c.method ? pickRight(s) : s.pick >= 0;
}

/** The kite, lantern or road has been let go. Returns true when something new was measured or shown. */
export function drop(s) {
  if (!canTry(s) || s.job === "free") return false;
  if (inRound(s, "size", 0, 1)) {
    const v = s.round ? s.alpha : s.len;
    const gap = s.round ? ANGLE.step : MIN_STEP;
    if (s.rows.length >= ROWS || s.rows.some(r => Math.abs(r - v) < gap)) return false;
    s.rows = [...s.rows, v];
    return true;
  }
  if (s.found) return false;
  s.found =
    inRound(s, "size", 2) ? s.alpha > 45
    : inRound(s, "sides", 3) ? s.alpha === 90 - PARTNER
    : inRound(s, "slope", 0, 1) ? s.rise === SLOPE[s.round].rise
    : inRound(s, "slope", 2) ? s.tilt === SLOPE[2].tilt
    : s.job === "double" ? s.alpha === 60
    : false;
  return s.found;
}
/** Why letting go here measured nothing new in job 1, "" when that is not so. */
export function dropWords(s) {
  if (!inRound(s, "size", 0, 1) || !canTry(s) || s.rows.length >= ROWS) return "";
  if (s.round) return s.rows.some(r => Math.abs(r - s.alpha) < ANGLE.step) ? `Góc ${s.alpha}° đo rồi, kéo tới góc khác nhé` : "";
  return s.rows.some(r => Math.abs(r - s.len) < MIN_STEP) ? `Gần chỗ đã đo quá, kéo cách ít nhất ${MIN_STEP} m nhé` : "";
}
/** Write the win down. Returns true the first time only. */
export function book(s) {
  if (!isSolved(s) || isWon(s)) return false;
  s.won = s.won.map((m, i) => (i === jobNo(s.job) ? m | (1 << s.round) : m));
  return true;
}

// ---------- words ----------
const CARD = {
  size: [
    ["Thả dài gấp đôi thì sao?", "Dây 15 m, diều cao 9 m: {đối|huyền} = {9|15} = 0,6. Giữ nguyên góc α, thả dây dài gấp đôi. Tỉ số này thế nào?"],
    ["Gió mạnh, diều lên cao", "Dây vẫn 20 m nhưng góc α lớn dần. Khi đó sin α = {đối|huyền} và cos α = {kề|huyền} thay đổi thế nào?"],
    ["Số nào vượt qua 1?", "Dây 10 m, diều bay cao thấp tùy ý. Trong ba tỉ số sin α, cos α, tan α = {đối|kề}, số nào có lúc lớn hơn 1?"],
  ],
  sides: [
    ["Gọi tên theo góc B", "Kéo ba thẻ lên ba cạnh của tam giác vuông, gọi tên theo góc B ở cọc. Rồi bật đèn đặt ở B để kiểm tra."],
    ["Giờ nhìn từ góc C", "Vẫn tam giác ấy, nhưng gọi tên theo góc C ở diều. Thẻ nào phải đổi chỗ? Đặt lại cả ba thẻ rồi bật đèn."],
    ["Khung diều nằm ngả", "Tam giác DEF vuông tại D, cạnh dài nằm dưới cỏ. Đặt ba thẻ theo góc E rồi bật đèn."],
    ["Hai góc phụ nhau", "sin 35° ≈ 0,574. Có góc nào mà cos của nó đúng bằng sin 35° không? Đoán, rồi kéo diều đi tìm."],
  ],
  reel: [
    ["Chạm chuông gió", "Gió giữ dây ở góc 30°. Chuông treo cao 12 m, ngay trên đường dây. Thả mấy mét dây thì diều chạm chuông? Tính bằng tỉ số nào?"],
    ["Diều chui vào mây", "Dây thả hết 25 m, góc 40°. Diều khuất trong mây sắp thả quà rơi thẳng xuống. Tí đứng cách cọc mấy mét để hứng? Dùng tỉ số nào?"],
    ["Diều mắc ngọn tre", "Từ cọc tới gốc tre 15 m, ngắm lên diều theo góc 50°. Cần sào dài mấy mét để với tới diều? Dùng tỉ số nào?"],
  ],
  slope: [
    ["Biển báo dốc 10%", "Dốc 10% nghĩa là: cứ đi ngang 100 m thì lên cao 10 m. Con dốc ấy nghiêng bao nhiêu độ? (Dốc trong hình đang đắp sai, lát nữa em sửa.)"],
    ["Biển báo dốc 100%", "Dốc 10% chỉ nghiêng khoảng 5,7°. Vậy dốc 100%, đi ngang 100 m lên cao 100 m, nghiêng bao nhiêu độ? (Dốc trong hình mới là dốc 10%.)"],
    ["Đo góc bằng thước dây", "Chỉ có thước dây: dốc cao 3,4 m, mặt dốc dài 10 m. Muốn tìm góc α thì tính tỉ số nào?"],
  ],
  double: [
    ["Góc gấp đôi, cao gấp đôi?", "Dây 20 m, góc 30° thì diều cao 10 m. Gió mạnh lên, góc gấp đôi thành 60°. Diều cao bao nhiêu?"],
    ["Lồng đèn trên cây nêu", "Cọc cách cây nêu 13 m. Ngắm góc 30° thấy đèn cao khoảng 7,5 m. Kéo đèn lên tới khi góc ngắm là 60° thì độ cao gấp mấy?"],
    ["Chỗ ngay dưới diều", "Dây 20 m, góc 30°: chỗ ngay dưới diều cách cọc khoảng 17,3 m. Góc gấp đôi thành 60° thì khoảng cách này còn bao nhiêu?"],
  ],
  paper: [
    ["Nửa hình vuông", "Tờ giấy vuông cạnh 1. Kéo góc giấy gấp theo đường chéo, rồi kéo số vào hai ô để có sin 45°."],
    ["Nửa tam giác đều", "Tờ giấy tam giác đều cạnh 2. Kéo góc giấy gấp đôi lại, rồi kéo số vào hai ô để có sin 60°."],
    ["Vẫn tờ giấy ấy, góc kia", "Vẫn tam giác vừa gấp nhưng xét góc 30° ở đỉnh C. Kéo số vào hai ô để có tan 30°."],
  ],
  free: [["Bầu trời của em", "Kéo diều đi đâu cũng được, chạm vào diều để đổi kiểu. Thả dài hay ngắn, bốn tỉ số chỉ đổi khi góc đổi."]],
};
export const card = s => CARD[s.job][s.round];

const list = a => `${a.slice(0, -1).join(", ")} và ${a.at(-1)}`;
const sideOf = { opp: "đối", adj: "kề", hyp: "huyền" };
const askName = ["dây", "khoảng cách", "sào"];

function methodWords(s, q) { // about the ratio picked in job 3
  const fn = FN[s.pick], [a, b] = DEF[fn];
  if (fn !== q.fn) {
    const known = sideOf[q.known], ask = sideOf[q.ask];
    return `${fn} ${q.angle}° = {${a}|${b}}, chưa hợp. Em đã biết cạnh ${known} và cần tìm cạnh ${ask}: chọn tỉ số có đúng hai cạnh ấy.`;
  }
  const v = ratios(q.angle)[fn];
  const val = `${num(q.value, 0)}`;
  const frac = q.ask === sideKey(a) ? `{${askName[s.round]}|${val}}` : `{${val}|${askName[s.round]}}`;
  return `Đúng tỉ số rồi: ${fn} ${q.angle}° = {${a}|${b}} = ${frac} ${eq(v, 3)}. Tính ${askName[s.round]}, làm tròn đến mét, đặt số rồi thử.`;
}
const sideKey = name => SIDE_KEY[name];

/** What happened with the number the learner set in job 3. */
export function throwWords(s) {
  const q = reel(s), n = s.set;
  if (hits(s)) {
    const v = ratios(q.angle)[q.fn];
    if (s.round === 0) return `Coong! Dây = 12 : sin 30° = 12 : 0,5 = 24 m. Biết một góc và một cạnh là tính được các cạnh kia.`;
    return `Trúng! ${s.round === 1 ? "Khoảng cách" : "Sào"} = ${q.value} · ${q.fn} ${q.angle}° ≈ ${q.value} · ${num(v, 3)} = ${num(q.value * (Math.round(v * 1000) / 1000), 2)}, làm tròn thành ${n} m.`;
  }
  let out;
  if (s.round === 0) {
    const h = n * ratios(30).sin;
    out = `Dây ${n} m thì diều cao ${num(h)} m, ${n < q.need ? "chưa tới" : "vượt quá"} chuông.`;
  } else if (s.round === 1) out = `Quà rơi ${n < q.need ? "xa" : "gần"} cọc hơn chỗ Tí đứng.`;
  else out = `Sào ${n} m ${n < q.need ? "chưa tới" : "vượt quá"} diều.`;
  const e = slip(s);
  if (!e) return `${out} Tính lại rồi thử tiếp nhé.`;
  if (e.fn !== q.fn) return `${out} Có phải em lấy ${q.value} ${e.op === "nhân" ? "·" : ":"} ${e.fn} ${q.angle}°? Tỉ số hợp ở đây là ${q.fn}.`;
  if (q.ask === "hyp") return `${out} Em nhân mất rồi: dây là cạnh huyền, phải dài hơn 12 m. Từ {12|dây} = 0,5 suy ra dây = 12 : 0,5.`;
  return `${out} Em chia mất rồi: từ {${askName[s.round]}|${q.value}} ${eq(ratios(q.angle)[q.fn], 3)} thì phải nhân.`;
}

/** Job 2: why the lamp is, or is not, happy with the tags. */
export function lampWords(s) {
  const names = SIDES(s), goal = tagGoal(s);
  const v = ["B", "C", "E"][s.round];
  if (tagsRight(s)) return [
    "Đúng cả ba! Đèn ở B chiếu sang AC: cạnh đối. AB chạm vào góc B: cạnh kề. BC đối diện góc vuông: cạnh huyền.",
    "Đúng! Đổi góc thì đối và kề đổi chỗ, huyền vẫn là BC. Nên {AB|BC} vừa là cos B, vừa là sin C.",
    "Đúng! Cạnh nằm dưới ở đây là cạnh huyền, không phải cạnh kề. Đừng nhìn trên hay dưới, hãy nhìn góc đang xét.",
  ][s.round];
  if (s.tags[2] !== goal[2]) return `Thẻ huyền chưa đúng chỗ. Cạnh huyền đối diện góc vuông ${s.round === 2 ? "D" : "A"} và là cạnh dài nhất. Đổi thẻ rồi bật đèn lại.`;
  return `Đèn ở góc ${v} chiếu sang cạnh ${names[goal[0]]}: đó mới là cạnh đối. Cạnh kề là cạnh góc vuông chạm vào ${v}. Đổi thẻ rồi bật đèn lại.`;
}

/** Job 6: judge the fraction that has just been put together. */
export function paperWords(s) {
  const q = PAPER[s.round], t = TILES[s.round];
  if (!s.folded) return "";
  const [a, b] = s.slots;
  if (a < 0 || b < 0) return [
    "Hai cạnh góc vuông bằng 1. Cạnh huyền là đường chéo: √(1² + 1²) = √2. Kéo số vào ô để có sin 45°.",
    "Cạnh huyền 2, cạnh đáy còn một nửa là 1, nên AC = √(2² − 1²) = √3. Kéo số vào ô để có sin 60°.",
    CARD.paper[2][1],
  ][s.round];
  if (fractionRight(s)) return [
    "Đúng! sin 45° = {1|√2} = {√2|2} ≈ 0,707. Hai cạnh góc vuông bằng nhau nên tan 45° = 1. Quên thì gấp lại là ra.",
    "Đúng! sin 60° = {√3|2} ≈ 0,866 và cos 60° = {1|2}. Không cần học thuộc: quên thì gấp giấy.",
    "Đúng! tan 30° = {1|√3} = {√3|3} ≈ 0,577. Cũng tờ giấy ấy: sin 30° = cos 60° = {1|2}, vì 30° + 60° = 90°.",
  ][s.round];
  const [va, vb] = [t[a].v, t[b].v];
  if (q.fn === "sin") {
    if (va >= vb) return `Phân số này ${va === vb ? "bằng" : "lớn hơn"} 1. sin luôn nhỏ hơn 1, vì mẫu số là cạnh huyền, cạnh dài nhất.`;
    if (vb !== q.hyp) return "Mẫu số của sin phải là cạnh huyền, cạnh đối diện góc vuông.";
    return `Đây là {kề|huyền}, tức cos ${q.angle}°. sin cần cạnh đối: cạnh không chạm vào góc ${q.angle}°.`;
  }
  if (va === q.hyp || vb === q.hyp) return "tan không dùng cạnh huyền, chỉ dùng hai cạnh góc vuông: {đối|kề}.";
  return "Ngược mất rồi: đây là {kề|đối}, tức cot 30°. Nhìn từ đỉnh C, cạnh đối là AB.";
}

const RIGHT = {
  size: [
    s => `Đúng! Dây ${list(s.rows.map(r => num(r, 0)))} m: tam giác to nhỏ khác nhau mà {đối|huyền} đều bằng 0,6. Chỉ góc quyết định, nên tỉ số có tên riêng: sin α.`,
    () => "Đúng! Góc đổi thì tỉ số mới đổi: α lớn lên thì cạnh đối dài ra, cạnh kề ngắn lại, nên sin α tăng còn cos α giảm.",
    () => "Đúng! Góc lớn hơn 45° thì cạnh đối dài hơn cạnh kề nên tan α > 1. Còn sin α, cos α luôn nhỏ hơn 1 vì cạnh huyền dài nhất.",
  ],
  sides: [null, null, null, () => "Đúng! cos 55° = sin 35°, vì 35° + 55° = 90°. Hai góc phụ nhau: sin góc này bằng cos góc kia. Cùng cạnh ấy, chỗ này là đối, chỗ kia là kề."],
  slope: [
    () => "Đúng! tan α = {10|100} = 0,1 nên α ≈ 5,7°. Số phần trăm trên biển là tan của góc, không phải số độ.",
    () => "Đúng! Cạnh đối bằng cạnh kề nên tan α = 1 và α = 45°. Phần trăm gấp 10 lần nhưng góc không gấp 10 lần.",
    () => "Đúng! sin α = {3,4|10} = 0,34. Trong bảng, sin 20° ≈ 0,342 gần nhất nên α ≈ 20°. Hai cạnh là đủ tìm ra góc.",
  ],
  double: [
    () => "Đúng! Diều chỉ cao khoảng 17,3 m. Cứ thêm 15° thì lên thêm ít dần, chừng 5,2; 4,8; 4,1; 3,2 m. Vậy sin 60° không bằng 2 · sin 30°.",
    () => "Đúng! Đèn lên khoảng 22,5 m, cao gấp ba: tan 60° = √3 gấp ba lần tan 30° = {√3|3}. Góc gấp đôi, tỉ số không gấp đôi.",
    () => "Đúng! Còn 10 m, hơn một nửa của khoảng 17,3 m. Góc gấp đôi nhưng cos 60° = 0,5 không phải một nửa cos 30° ≈ 0,87.",
  ],
};
const WRONG = {
  size: [
    s => `Đo rồi: dây ${list(s.rows.map(r => num(r, 0)))} m, cả ba lần đều 0,6. Dây dài gấp mấy lần thì độ cao cũng gấp bấy nhiêu lần. Em chọn lại nhé.`,
    () => "Xem bảng đo: góc α lớn hơn thì {đối|huyền} lớn hơn còn {kề|huyền} nhỏ hơn. Em chọn lại nhé.",
    () => "Khi góc lớn hơn 45°, chỉ có một cột vượt vạch 1. Cạnh huyền dài nhất nên chia cho nó luôn được số nhỏ hơn 1. Em chọn lại nhé.",
  ],
  sides: [null, null, null, () => "Tìm ra rồi: ở góc 55°, cos mới đúng bằng sin 35°. Em chọn lại nhé."],
  slope: [
    () => "Lên cao 10 m khi đi ngang 100 m, thước đo góc chỉ khoảng 5,7°. Em chọn lại nhé.",
    () => "Lên cao 100 m khi đi ngang 100 m, thước đo góc chỉ đúng 45°. Em chọn lại nhé.",
  ],
  double: [
    () => "Thử rồi: ở góc 60° diều cao khoảng 17,3 m. Muốn cao 20 m thì dây 20 m phải thẳng đứng. Em chọn lại nhé.",
    () => "Đo rồi: từ khoảng 7,5 m lên khoảng 22,5 m. Em chọn lại nhé.",
    () => "Đo rồi: từ khoảng 17,3 m còn 10 m, mà một nửa của 17,3 m chỉ khoảng 8,7 m. Em chọn lại nhé.",
  ],
};

function goOn(s) { // guessed, now try it out
  const said = `Em đoán “${choices(s).labels[s.pick]}”.`;
  if (inRound(s, "size", 0)) {
    const more = ROWS - s.rows.length;
    return `${said} Kéo diều ra xa hoặc lại gần, thả ở ${more === 2 ? "hai chỗ khác nhau" : "một chỗ nữa"} để đo.`;
  }
  if (inRound(s, "size", 1)) return `${said} Kéo diều lên cao, xuống thấp, thả ở ${ROWS - s.rows.length === 2 ? "hai góc khác nhau" : "một góc nữa"} để đo.`;
  if (inRound(s, "size", 2)) return `${said} Kéo diều lên xuống và nhìn ba cột: cột nào vượt được vạch 1?`;
  if (inRound(s, "sides", 3)) {
    const v = ratios(s.alpha).cos;
    if (s.alpha === 90 - PARTNER) return `${said} Ở góc ${s.alpha}°: cos ${s.alpha}° ≈ 0,574, bằng rồi! Thả diều ra.`;
    return `${said} Ở góc ${s.alpha}°: cos ${s.alpha}° ${eq(v, 3)}, ${v > ratios(PARTNER).sin ? "lớn hơn" : "nhỏ hơn"} 0,574. Kéo diều ${v > ratios(PARTNER).sin ? "lên cao hơn" : "xuống thấp hơn"} xem.`;
  }
  if (inRound(s, "slope", 0, 1)) return `${said} Kéo đỉnh dốc C cho tới khi lên cao đúng ${SLOPE[s.round].rise} m rồi thả, xem thước đo góc.`;
  if (inRound(s, "double", 0)) return `${said} Kéo diều lên tới góc 60° rồi thả để xem.`;
  if (inRound(s, "double", 1)) return `${said} Kéo đèn lên tới khi góc ngắm là 60° rồi thả.`;
  return `${said} Kéo diều lên góc 60° rồi nhìn chỗ ngay dưới diều.`;
}

/** The message of the moment: tone is "ask" | "go" | "good" | "bad". */
export function verdict(s) {
  const ask = { tone: "ask", text: card(s)[1] };
  if (s.job === "free") {
    const t = TASKS[s.task];
    if (!t) return ask;
    const now = ratios(s.alpha)[t.fn];
    if (taskMet(s.alpha, s.task)) return { tone: "good", text: `Tìm được rồi: ${t.text} khi α ${exact(taskAngle(t), 0) ? "=" : "≈"} ${num(taskAngle(t), 0)}°.` };
    return { tone: "go", text: `Thử thách: kéo diều tới góc α có ${t.text}. Bây giờ ${t.fn} α ${eq(now, 3)}. Tìm góc tới từng độ.` };
  }
  if (inRound(s, "sides", 0, 1, 2)) return s.lit ? { tone: tagsRight(s) ? "good" : "bad", text: lampWords(s) } : ask;
  if (s.job === "paper") {
    if (!s.folded || (s.round === 2 && s.slots.every(t => t < 0))) return ask;
    const full = s.slots.every(t => t >= 0);
    return { tone: !full ? "go" : fractionRight(s) ? "good" : "bad", text: paperWords(s) };
  }
  if (s.pick < 0) return ask;
  if (s.job === "reel") {
    if (!pickRight(s)) return { tone: "bad", text: methodWords(s, reel(s)) };
    if (!s.thrown) return { tone: "go", text: methodWords(s, reel(s)) };
    return { tone: hits(s) ? "good" : "bad", text: throwWords(s) };
  }
  if (inRound(s, "slope", 2)) {
    if (!pickRight(s)) return { tone: "bad", text: `${FN[s.pick]} α = {${DEF[FN[s.pick]].join("|")}}, chưa hợp. Độ cao 3,4 m là cạnh đối của α, mặt dốc 10 m là cạnh huyền.` };
    if (!s.found) return { tone: "go", text: "Đúng tỉ số: sin α = {đối|huyền} = {3,4|10} = 0,34. Kéo cây thước nghiêng tới góc có sin gần 0,34 nhất rồi thả." };
  }
  if (!proved(s)) return { tone: "go", text: goOn(s) };
  return pickRight(s) ? { tone: "good", text: RIGHT[s.job][s.round](s) } : { tone: "bad", text: WRONG[s.job][s.round](s) };
}

/** What is assumed, and what is only a drawing. */
export function footnote(s) {
  if (s.job === "paper") return "Tờ giấy và các góc vẽ đúng tỉ lệ. Nét vẽ, cảnh vật chỉ để minh họa.";
  if (s.job === "slope") return "Tam giác vẽ đúng tỉ lệ, góc vẽ là góc thật. Trâu, cây và biển báo vẽ to hơn thật.";
  if (inRound(s, "sides", 2)) return "Tam giác vẽ đúng tỉ lệ, góc vẽ là góc thật.";
  if (inRound(s, "double", 1) || inRound(s, "reel", 2)) return "Tam giác vẽ đúng tỉ lệ. Coi mắt ngắm đặt sát đất tại B. Người và diều vẽ to hơn thật.";
  return "Tam giác vẽ đúng tỉ lệ. Coi dây căng thẳng và buộc sát đất tại B. Người và diều vẽ to hơn thật.";
}

/** Job 5: what each 15° adds, up to 60°. */
export function marks(s) {
  const val = a => (s.round === 0 ? 20 * ratios(a).sin : s.round === 1 ? MAST * ratios(a).tan : 20 * ratios(a).cos);
  return [0, 15, 30, 45, 60].map((a, i, all) => ({ a, v: val(a), step: i ? val(a) - val(all[i - 1]) : 0 }));
}

// ---------- untrusted state ----------
/** Keep only known keys with usable values; the result is always a state the sim itself can reach. */
export function sanitize(incoming, base = initialState()) {
  const src = incoming && typeof incoming === "object" ? incoming : {};
  const int = (v, lo, hi, other) => (Number.isInteger(v) && v >= lo && v <= hi ? v : other);
  const out = { ...base };
  out.kite = has(KITES, src.kite, base.kite);
  out.color = has(COLORS_OF, src.color, base.color);
  out.won = base.won.map((_, i) => int(Array.isArray(src.won) ? src.won[i] : 0, 0, (1 << ROUNDS[WORK[i]]) - 1, 0));
  startRound(out, has(JOBS, src.job, base.job), int(src.round, 0, 9, 0));
  if (Number.isFinite(src.alpha)) setAngle(out, src.alpha);
  if (Number.isFinite(src.len)) setLen(out, src.len);
  if (Number.isFinite(src.rise)) setRise(out, src.rise);
  if (Number.isFinite(src.tilt)) setTilt(out, src.tilt);
  out.set = int(src.set, SET.min, maxSet(out), out.set);
  out.atC = out.job === "free" && src.atC === true;
  out.task = out.job === "free" ? int(src.task, 0, TASKS.length - 1, 0) : 0;
  const c = choices(out);
  if (c) out.pick = int(src.pick, -1, c.labels.length - 1, -1);
  const tried = canTry(out);
  if (inRound(out, "size", 0, 1)) {
    if (!tried) { const v = out.rows[0]; if (out.round) out.alpha = v; else out.len = v; }
    else if (Array.isArray(src.rows)) {
      const [lo, hi, gap] = out.round ? [ANGLE.min, ANGLE.max, ANGLE.step] : [LEN.min, LEN.max, MIN_STEP];
      for (const v of src.rows.slice(0, 8)) {
        if (out.rows.length < ROWS && Number.isInteger(v) && v >= lo && v <= hi && (!out.round || v % 5 === 0) && out.rows.every(r => Math.abs(r - v) >= gap)) out.rows.push(v);
      }
    }
  } else if (c && !tried) { // nothing can have been moved before the guess
    const fresh = { ...out };
    startRound(fresh, out.job, out.round);
    for (const key of ["alpha", "rise", "tilt", "set"]) out[key] = fresh[key];
  }
  out.found = tried && !!c && out.job !== "reel" && !inRound(out, "size", 0, 1) && src.found === true;
  if (out.job === "double" && out.found) out.alpha = 60;
  out.thrown = out.job === "reel" && tried && src.thrown === true;
  if (inRound(out, "sides", 0, 1, 2) && Array.isArray(src.tags)) {
    const seen = new Set();
    out.tags = [0, 1, 2].map(i => { const v = int(src.tags[i], -1, 2, -1); if (v < 0 || seen.has(v)) return -1; seen.add(v); return v; });
    out.lit = src.lit === true && tagsFull(out);
  }
  if (out.job === "paper") {
    out.folded = out.round === 2 || src.folded === true;
    if (out.folded && Array.isArray(src.slots)) {
      out.slots = [0, 1].map(i => int(src.slots[i], -1, 2, -1));
      if (out.slots[0] === out.slots[1]) out.slots = [-1, -1];
    }
  }
  return out;
}
