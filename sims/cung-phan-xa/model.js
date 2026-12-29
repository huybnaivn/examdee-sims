// How does the body answer before you have thought about it, and how long does that take?
//
// Signals. A nerve impulse runs along a fibre at the conduction speed v (m/s), so a path takes
//   t = L / v + (time at the synapses or in the brain).
// Path lengths are for an adult arm: fingertip → spinal cord 0,9 m, spinal cord → arm muscle 0,6 m,
// spinal cord ↔ brain 0,5 m. Myelinated fibres carry 50–120 m/s, thin pain fibres 5–30 m/s, bare ones 0,5–2 m/s.
// One synapse costs 0,5–1 ms; noticing and deciding in the brain is taken as 0,15 s. All of these are typical
// values chosen for the picture, not measurements of one person. The time the skin needs to heat up and the
// muscle needs to pull is left out.
//
// Reaction time. A ruler falls freely, d = g t² / 2, so t = √(2d / g). Catching it is NOT a reflex:
// the eye tells the brain, the brain decides, and only then the hand moves.

export const G = 9.8; // m/s², as in the textbooks
export const MIN_RT = 100; // ms; a tap sooner than this after the signal is a lucky guess, not a reaction
export const RULER = 1; // m, length of the ruler
export const MAX_RT = 4000; // ms; the lamp and the bell wait this long
export const HOLD = 1500; // ms; how long the square is shown when the learner must not press
export const SETS = { min: 3, max: 10, step: 1 };
export const MAX_TRIALS = SETS.max;

export const clamp = (v, lo, hi) => Math.min(hi, Math.max(lo, v));
/** Number in Vietnamese notation with a fixed number of decimals. */
export const vn = (n, digits = 2) => n.toFixed(digits).replace(".", ",").replace("-", "−");
export const sec = (ms, digits = 3) => `${vn(ms / 1000, digits)} s`;

// ---------- the reflex arc ----------
export const COMPONENTS = ["receptor", "afferent", "centre", "efferent", "effector"];
export const NAMES = {
  receptor: "Cơ quan thụ cảm",
  afferent: "Nơron hướng tâm",
  centre: "Trung ương thần kinh",
  efferent: "Nơron li tâm",
  effector: "Cơ quan phản ứng",
};

/** Stages of each path when every fibre has the same speed v. Conduction takes len / v, a delay does not depend on v. */
export const PATHS = {
  spinal: [
    { id: "aff", part: "afferent", len: 0.9, delay: 0 },
    { id: "cord", part: "centre", len: 0, delay: 0.002 }, // two synapses in the spinal cord
    { id: "eff", part: "efferent", len: 0.6, delay: 0 },
  ],
  conscious: [
    { id: "aff", part: "afferent", len: 0.9, delay: 0 },
    { id: "up", part: "centre", len: 0.5, delay: 0 }, // spinal cord → brain
    { id: "brain", part: "centre", len: 0, delay: 0.15 }, // perceiving and deciding
    { id: "down", part: "centre", len: 0.5, delay: 0 }, // brain → spinal cord
    { id: "eff", part: "efferent", len: 0.6, delay: 0 },
  ],
};

export const PAIN_V = 15; // m/s, thin fibres that report heat and pain
export const FAST_V = 60; // m/s, thick fibres that carry orders to muscles
const at = (stage, v) => ({ ...stage, v });
const [AFF, UP, BRAIN, DOWN, EFF] = PATHS.conscious;
/** The hot pot, with the right fibre on each leg. reflex and hurt happen together; asked = the brain gives the order. */
export const STORY = {
  reflex: [at(AFF, PAIN_V), PATHS.spinal[1], at(EFF, FAST_V)],
  hurt: [at(AFF, PAIN_V), at(UP, PAIN_V), BRAIN],
  asked: [at(AFF, PAIN_V), at(UP, PAIN_V), BRAIN, at(DOWN, FAST_V), at(EFF, FAST_V)],
};

const path = kind => (Array.isArray(kind) ? kind : Object.hasOwn(PATHS, kind) ? PATHS[kind] : PATHS.spinal);
const speed = v => clamp(Number(v) || 0.1, 0.1, 150);
/** Seconds spent on one stage; a stage with its own speed ignores the common speed v. */
export const stageTime = (stage, v) => stage.len / speed(stage.v ?? v) + stage.delay;
export const pathLength = kind => path(kind).reduce((a, st) => a + st.len, 0);
export const conductionTime = (kind, v) => path(kind).reduce((a, st) => a + st.len / speed(st.v ?? v), 0);
export const centralDelay = kind => path(kind).reduce((a, st) => a + st.delay, 0);
export const totalTime = (kind, v) => path(kind).reduce((a, st) => a + stageTime(st, v), 0);

/** Where the impulse is at time t (s) after the stimulus: stage index and fraction along it. */
export function signalAt(kind, v, t) {
  const stages = path(kind);
  let start = 0;
  for (let i = 0; i < stages.length; i++) {
    const d = stageTime(stages[i], v);
    if (t < start + d) return { index: i, frac: Math.max(0, (t - start) / d), done: false };
    start += d;
  }
  return { index: stages.length - 1, frac: 1, done: true };
}

/** Moments of the hot-pot story, in seconds. */
export const T = {
  cord: stageTime(STORY.reflex[0]),
  pull: totalTime(STORY.reflex),
  hurt: totalTime(STORY.hurt),
  asked: totalTime(STORY.asked),
};
export const PULL_FOR = 0.06; // s, how long the hand takes to swing away (drawing only)
export const runEnd = road => (road === "asked" ? T.asked + PULL_FOR + 0.02 : T.hurt + 0.06);
/** 0 = on the pot, 1 = pulled away. */
export function handAway(road, t) {
  const f = clamp((t - (road === "asked" ? T.asked : T.pull)) / PULL_FOR, 0, 1);
  return 1 - (1 - f) ** 2;
}

/** True when the list names the five components in the order the impulse passes them. */
export const checkOrder = list => list.length === COMPONENTS.length && list.every((c, i) => c === COMPONENTS[i]);
export const socketsOf = s => [s.o1, s.o2, s.o3, s.o4, s.o5];

/** Put a part into socket 1..5 (0 = back to the tray). A part that was there moves to where the new one came from. */
export function place(s, part, socket) {
  if (!COMPONENTS.includes(part) || !Number.isInteger(socket) || socket < 0 || socket > 5) return false;
  const from = socketsOf(s).indexOf(part) + 1;
  if (from === socket) return false;
  const there = socket ? s[`o${socket}`] : "";
  if (from) s[`o${from}`] = there;
  if (socket) s[`o${socket}`] = part;
  return true;
}

const EMPTY = [
  "Chỗ da chạm nồi chưa có gì nhận ra cái nóng, nên không có tin nào được gửi đi.",
  "Da đã báo nóng, nhưng chưa có dây dẫn tin về, nên tin kẹt lại ở ngón tay.",
  "Tin về tới nơi mà chưa có ai nhận để ra lệnh.",
  "Lệnh đã có, nhưng chưa có dây dẫn lệnh ra cơ.",
  "Lệnh ra tới nơi mà chưa có gì để co lại kéo tay về.",
];
const NEED = [
  "Chỗ da chạm nồi cần bộ phận nhận ra cái nóng.",
  "Chặng này cần dây dẫn tin từ da về tủy sống.",
  "Chặng này cần nơi nhận tin và ra lệnh.",
  "Chặng này cần dây dẫn lệnh từ tủy sống ra cơ.",
  "Chặng cuối cần bộ phận làm theo lệnh, kéo tay về.",
];
const CANNOT = {
  receptor: "Cơ quan thụ cảm chỉ nhận kích thích từ bên ngoài.",
  afferent: "Nơron hướng tâm chỉ đưa tin từ ngoài về trung ương.",
  centre: "Trung ương thần kinh nhận tin rồi ra lệnh, không làm thay việc này được.",
  efferent: "Nơron li tâm chỉ đưa lệnh từ trung ương ra ngoài.",
  effector: "Cơ quan phản ứng chỉ biết làm theo lệnh.",
};

/** Send one signal down the line as it is wired now. passed = how many sockets it gets through. */
export function runArc(s) {
  const sockets = socketsOf(s);
  let passed = 0;
  while (passed < 5 && sockets[passed] === COMPONENTS[passed]) passed++;
  const ok = passed === 5;
  const part = ok ? "" : sockets[passed];
  const empty = sockets.filter(q => !q).length;
  const others = sockets.every((q, i) => !q || q === COMPONENTS[i]);
  const gap = !ok && empty === 1 && others ? COMPONENTS[passed] : ""; // everything right, one part missing
  const text = ok ? "Vút! Tin đi đủ năm chặng và tay rụt lại." : part ? `Kẹt ở chặng ${passed + 1}! ${CANNOT[part]} ${NEED[passed]}` : `Kẹt ở chặng ${passed + 1}! ${EMPTY[passed]}`;
  return { ok, passed, stop: ok ? 0 : passed + 1, part, gap, text };
}

/** Note what one run has shown. Returns true when the job is finished by this run. */
export function noteArc(s, r) {
  s.orderAttempts = Math.min(999, s.orderAttempts + 1);
  if (r.ok) s.sawWorks = true;
  if (r.gap && r.gap !== "centre") s.sawGap = true;
  return s.sawWorks && s.sawGap;
}

// ---------- where is the line cut? ----------
export const SITES = ["afferent", "efferent", "link", "muscle"];
export const SITE_INFO = {
  afferent: { tag: "A", name: "nơron hướng tâm ở chân" },
  efferent: { tag: "B", name: "nơron li tâm ở chân" },
  link: { tag: "C", name: "đường nối tủy sống với não" },
  muscle: { tag: "D", name: "cơ đùi" },
};
/** What each test needs in order to work. The leg part of the spinal cord and the brain are healthy in every case. */
export const TESTS = {
  feel: { needs: ["afferent", "link"], name: "Chạm bông", yes: "thấy nhột", no: "không thấy gì", when: "chạm bông" },
  move: { needs: ["link", "efferent", "muscle"], name: "Nhờ duỗi chân", yes: "duỗi được", no: "không duỗi được", when: "được nhờ duỗi chân" },
  reflex: { needs: ["afferent", "efferent", "muscle"], name: "Gõ gối", yes: "chân hất lên", no: "chân đứng yên", when: "gõ gối" },
  shock: { needs: ["muscle"], name: "Kích cơ", yes: "cơ giật nhẹ", no: "cơ không co", when: "kích điện nhẹ vào cơ" },
};
export const TEST_IDS = Object.keys(TESTS);
export const PATIENTS = [
  { name: "Chú Tư", site: "efferent", say: "Chân phải của tôi hôm nay lạ lắm, bác sĩ xem giúp!" },
  { name: "Cô Lan", site: "link", say: "Tới lượt cô rồi à? Chân cô cũng có chuyện." },
  { name: "Anh Bình", site: "afferent", say: "Em xem giúp anh cái chân này với!" },
  { name: "Bà Sáu", site: "muscle", say: "Bà đi lại khó quá, cháu tìm giúp bà nhé!" },
];
export const patientOf = s => PATIENTS[s.patient - 1];
export const works = (site, test) => !TESTS[test].needs.includes(site);
const TEST_KEY = { feel: "tFeel", move: "tMove", reflex: "tReflex", shock: "tShock" };
export const tested = s => TEST_IDS.filter(id => s[TEST_KEY[id]]);
export const curedKey = n => `c${n}`;
export const cured = s => !!s[curedKey(s.patient)];
export const curedCount = s => [1, 2, 3].filter(n => s[curedKey(n)]).length;

/** Do one test on the patient in the chair: true = it works. */
export function examine(s, test) {
  s[TEST_KEY[test]] = true;
  return works(patientOf(s).site, test);
}
export const suspects = s => SITES.filter(site => tested(s).every(id => works(site, id) === works(patientOf(s).site, id)));

/** Point at the broken place. The evidence decides, not luck: a right hit without proof is not accepted yet. */
export function accuse(s, site) {
  const done = tested(s), truth = patientOf(s).site, left = suspects(s);
  const who = SITE_INFO[site];
  if (!done.length) return { verdict: "early", text: "Chưa thử gì cả thì chưa kết luận được. Kéo một dụng cụ lên người bệnh đã nhé." };
  const clash = done.find(id => works(site, id) !== works(truth, id));
  if (clash) {
    const t = TESTS[clash];
    return { verdict: "clash", text: `Không khớp! Nếu hỏng ở ${who.tag} (${who.name}) thì khi ${t.when}, kết quả là: ${works(site, clash) ? t.yes : t.no}. Còn ${low(patientOf(s).name)} thì: ${works(truth, clash) ? t.yes : t.no}.` };
  }
  if (left.length > 1) {
    const rest = left.filter(q => q !== site).map(q => SITE_INFO[q].tag);
    return { verdict: "unsure", text: `${who.tag} cũng hợp lí, nhưng hỏng ở ${rest.join(" hay ")} thì kết quả tới giờ vẫn y như vậy. Thử thêm để tách chúng ra.` };
  }
  s[curedKey(s.patient)] = true;
  return { verdict: "solved", text: `Đúng rồi, hỏng ở ${who.tag}: ${who.name}! ${WHY[site]}` };
}
/** A name in the middle of a sentence: "chú Tư". */
export const low = name => name[0].toLowerCase() + name.slice(1);
const WHY = {
  afferent: "Tin từ chân không về được tủy sống nên không có cảm giác, cũng không có phản xạ. Lệnh từ não vẫn xuống cơ nên chân vẫn duỗi được.",
  efferent: "Tin vẫn lên não nên vẫn thấy nhột. Nhưng lệnh của não hay của tủy sống đều không ra tới cơ được.",
  link: "Não không nhận được tin và không gửi được lệnh. Vậy mà gõ gối chân vẫn hất: phản xạ này do tủy sống lo.",
  muscle: "Dây thần kinh còn tốt, nhưng cơ không co được, dù ai ra lệnh.",
};
export function pickPatient(s, n) {
  s.patient = clamp(Math.round(Number(n) || 1), 1, PATIENTS.length);
  const all = cured(s);
  for (const key of Object.values(TEST_KEY)) s[key] = all;
}

// ---------- your own reaction time ----------
export const CUES = {
  ruler: { name: "Thước rơi", of: "thước rơi" },
  light: { name: "Đèn sáng", of: "đèn sáng" },
  sound: { name: "Tiếng chuông", of: "tiếng chuông" },
  choice: { name: "Phải chọn hình", of: "phải chọn hình" },
};
export const CUE_IDS = Object.keys(CUES);

export const rulerDistance = (t, g = G) => (g * t * t) / 2; // m, t in s
export const rulerTime = (d, g = G) => Math.sqrt((2 * Math.max(0, d)) / g); // s, d in m
export const readRuler = d => Math.round(d * 1000) / 1000; // read to the nearest millimetre

/** Mean and sample standard deviation (divide by n − 1). */
export function stats(xs) {
  const n = xs.length;
  if (!n) return { n: 0, mean: 0, sd: 0 };
  const mean = xs.reduce((a, b) => a + b, 0) / n;
  const sd = n > 1 ? Math.sqrt(xs.reduce((a, x) => a + (x - mean) ** 2, 0) / (n - 1)) : 0;
  return { n, mean, sd };
}

/** "false-start" for a tap before the signal or sooner than MIN_RT after it, "valid" otherwise. */
export function classifyTap(phase, rtMs) {
  if (phase === "waiting") return "false-start";
  if (phase === "hold") return "fooled";
  if (phase !== "go") return "ignore";
  return rtMs < MIN_RT ? "false-start" : "valid";
}

/** Seedable generator (mulberry32): numbers in [0, 1). */
export function rng(seed) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
/** Random waiting time before the signal, 1,5–4 s, so the learner cannot foresee it. */
export const waitFor = seed => 1.5 + 2.5 * rng(seed)();
/** In "choose" trials about one signal in three is a square: do not press. */
export const isDecoy = seed => rng((seed ^ 0x5bd1e995) >>> 0)() < 0.34;

export const busy = s => s.phase === "waiting" || s.phase === "go" || s.phase === "hold";

/** Start a trial: wait a random time, then give the signal. */
export function startTrial(s) {
  if (s.phase === "set" || s.trials.length >= s.setSize) s.trials = [];
  s.seed = (s.seed + 1) >>> 0;
  s.waitUntil = waitFor(s.seed);
  s.decoy = s.mode === "choice" && isDecoy(s.seed);
  s.phase = "waiting";
}
/** The waiting time is over: the signal is given now. */
export const signal = s => { s.phase = s.decoy ? "hold" : "go"; };

/** Record a tap `rtMs` after the signal (any value while waiting). Returns what it was. */
export function tap(s, rtMs) {
  const kind = classifyTap(s.phase, rtMs);
  if (kind === "false-start") {
    s.falseStarts = Math.min(999, s.falseStarts + 1);
    s.phase = "false";
  } else if (kind === "fooled") {
    s.phase = "fooled";
  } else if (kind === "valid") {
    if (timeout(s, rtMs)) return "missed";
    let rt = rtMs;
    if (s.mode === "ruler") {
      s.lastDistance = readRuler(rulerDistance(rtMs / 1000));
      rt = rulerTime(s.lastDistance) * 1000; // the time the learner computes from the reading
    }
    s.lastRt = rt;
    s.trials.push(rt);
    s.phase = s.trials.length >= s.setSize ? "set" : "trial";
    if (s.phase === "set") finishSet(s);
  }
  return kind;
}

/** End the trial when the learner waits too long (or the ruler has fallen through, or the square was left alone). */
export function timeout(s, elapsedMs) {
  if (s.phase === "hold" && elapsedMs > HOLD) { s.phase = "kept"; return true; }
  if (s.phase !== "go") return false;
  const limit = s.mode === "ruler" ? rulerTime(RULER) * 1000 : MAX_RT;
  if (elapsedMs <= limit) return false;
  s.phase = s.mode === "ruler" ? "missed" : "slow";
  return true;
}

function finishSet(s) {
  s.sets = { ...s.sets, [s.mode]: [...s.trials] };
  if (s.part === 1 || !s.base) { s.base = s.mode; if (s.other === s.base) s.other = ""; } // the set to compare with
  else if (s.mode !== s.base) s.other = s.mode;
}
/** Change the signal. Unfinished tries belong to the old one, so they are dropped. */
export function setCue(s, mode) {
  s.mode = Object.hasOwn(CUES, mode) ? mode : "ruler";
  s.trials = [];
  s.phase = "idle";
  s.lastRt = s.lastDistance = 0;
}

/** Compare two finished sets, in whole milliseconds as they are shown. diff > 0: b is slower. */
export function versus(a, b) {
  const p = stats(a), q = stats(b);
  const A = Math.round(p.mean), B = Math.round(q.mean), spread = Math.round(Math.max(p.sd, q.sd));
  const diff = B - A;
  return { a: A, b: B, diff, spread, clear: Math.abs(diff) > spread, way: Math.abs(diff) <= spread ? "same" : diff < 0 ? "faster" : "slower" };
}

// ---------- born with it or learned? ----------
export const LEARN = 0.2, FADE = 0.45, FOOD_DROPS = 10, TRAINED = 5, READY = 0.76;
export const dropsOf = bond => Math.round(FOOD_DROPS * clamp(bond, 0, 1)); // illustrative
const bondKey = s => (s.part === 2 ? "bondB" : "bondA");
export const logKey = s => (s.part === 2 ? "logB" : "logA");
export const bondOf = s => s[bondKey(s)];
/** The bell alone tells at once how much the dog has learned. */
export const bellDrops = s => dropsOf(bondOf(s));
/**
 * One trial with the dog. "pair" = bell, then food; "bell" = bell, no food; "food" = food, no bell.
 * Returns the drops the bell brought and the drops the food brought.
 */
export function dogTrial(s, kind) {
  const drops = kind === "food" ? 0 : bellDrops(s);
  if (kind === "pair") s[bondKey(s)] = Math.min(1, bondOf(s) + LEARN * (1 - bondOf(s)));
  if (kind === "bell") s[bondKey(s)] = bondOf(s) * (1 - FADE);
  if (kind !== "food") s[logKey(s)] = [...s[logKey(s)], kind === "pair" ? drops : -1 - drops].slice(-12); // bell alone is stored below zero
  if (s.part === 1) {
    if (kind !== "food" && drops === 0) s.sawQuiet = true;
    if (kind === "bell" && drops >= TRAINED && s.sawQuiet) s.sawTrained = true;
  }
  if (s.part === 2 && kind === "bell" && drops === 0) s.sawFade = true;
  return { bell: drops, food: kind === "bell" ? 0 : FOOD_DROPS };
}
export const readLog = v => (v < 0 ? { drops: -1 - v, fed: false } : { drops: v, fed: true });

export const CARDS = [
  { id: "blink", inborn: true, text: "Bụi bay vào mắt, mắt nhắm lại", why: "Em bé mới sinh cũng làm được, không ai phải dạy." },
  { id: "lemon", inborn: false, text: "Mới nhìn quả chanh đã ứa nước bọt", why: "Phải từng nếm chanh mới có. Người chưa ăn chanh bao giờ thì nhìn không ứa nước bọt." },
  { id: "knee", inborn: true, text: "Gõ dưới đầu gối, chân hất lên", why: "Không cần tập lần nào chân cũng hất." },
  { id: "redlight", inborn: false, text: "Thấy đèn đỏ là dừng lại", why: "Phải được dạy đèn đỏ nghĩa là gì, rồi lặp lại nhiều lần." },
  { id: "cold", inborn: true, text: "Trời rét, người run lên", why: "Cơ thể tự làm để giữ ấm, không cần học." },
  { id: "drum", inborn: false, text: "Nghe trống trường, chân bước về lớp", why: "Phải đi học, nghe trống nhiều lần mới thành quen." },
];
/** Put the next card in a basket. A wrong card comes back; the basket is told why. */
export function sortCard(s, inborn) {
  const card = CARDS[s.sorted];
  if (!card) return null;
  const right = card.inborn === inborn;
  if (right) s.sorted += 1;
  return { card, right };
}

// ---------- short road or fast road? ----------
export const LONG = { len: 1.5, v: FAST_V }; // m, m/s: a wrapped (myelinated) fibre
export const BARE_V = 1; // m/s
export const SHORT = { min: 0.01, max: 0.3, step: 0.01 };
export const fibreTime = (len, v) => len / speed(v); // s
export const longTime = () => fibreTime(LONG.len, LONG.v);
export const shortTime = s => fibreTime(s.shortLen, BARE_V);
/** Which fibre delivers first. On the 1 cm steps of SHORT the two never arrive together. */
export const fibreWinner = s => (shortTime(s) < longTime() ? "short" : "long");
export const GIRAFFE = { len: 4, limit: 0.1 }; // m there and back, s
export const MOUSE_LEN = 0.1;
export const SPEED = { min: 1, max: 120, step: 1 };
export const SYNAPSES = centralDelay("spinal");
export const pullTime = (len, v) => fibreTime(len, v) + SYNAPSES;
export const inTime = v => pullTime(GIRAFFE.len, v) <= GIRAFFE.limit + 1e-9;

// ---------- jobs, questions, progress ----------
export const JOBS = {
  1: { title: "Ối!", long: "Ối, nóng!", parts: 2 },
  2: { title: "Nối dây", long: "Nối đường dây", parts: 1 },
  3: { title: "Đứt ở đâu?", long: "Dây đứt ở đâu?", parts: 1 },
  4: { title: "Chụp thước", long: "Em nhanh cỡ nào?", parts: 2 },
  5: { title: "Mực và chuông", long: "Sinh ra đã có hay phải học?", parts: 3 },
  6: { title: "Dây nào nhanh?", long: "Đường ngắn hay đường nhanh?", parts: 2 },
};
export const QUESTIONS = {
  11: { ask: "Na sắp chạm vào quai nồi nóng. Việc nào xảy ra trước?", options: ["Thấy đau rồi mới rụt tay", "Tay rụt trước, đau sau", "Cả hai cùng một lúc"], right: 2 },
  12: { ask: "Giả sử tủy sống không được tự ra lệnh, việc gì cũng phải chờ não. Tay Na nằm trên nồi lâu gấp mấy lần?", options: ["Vẫn như cũ", "Gấp 3 đến 4 lần", "Gấp khoảng 30 lần"], right: 2 },
  21: { ask: "Năm bộ phận nối thành một đường dây thì tay rụt được. Thiếu một bộ phận, phản xạ này còn không?", options: ["Còn, chỉ chậm hơn", "Chỉ mất nếu thiếu trung ương", "Thiếu chỗ nào cũng mất"], right: 3 },
  31: { ask: "Ba người này não đều khỏe, nhưng mỗi người hỏng một chỗ trên đường dây của chân. Họ sẽ thế nào?", options: ["Não khỏe thì chân vẫn ổn", "Hỏng đâu cũng mất hết", "Mất gì là tùy chỗ hỏng"], right: 3 },
  41: { ask: "Tới lượt em! Thước rơi, em nhìn thấy rồi chụp lại. So với tay Na rụt khỏi nồi, em nhanh hay chậm hơn?", options: ["Em nhanh hơn", "Ngang nhau", "Em chậm hơn"], right: 3 },
  51: { ask: "Rung chuông mà chưa cho ăn. Khi nào thì chó Mực chảy nước bọt?", options: ["Ngay từ lần đầu", "Sau vài lần rung chuông rồi cho ăn", "Không bao giờ"], right: 2 },
  52: { ask: "Mực đã quen: nghe chuông là chảy nước bọt. Từ nay chỉ rung chuông, không cho ăn nữa thì sao?", options: ["Mực nhớ mãi", "Nước bọt ít dần rồi hết", "Nước bọt càng nhiều"], right: 2 },
  61: { ask: "Hai sợi thần kinh cùng đưa một tin. Sợi nào đưa tin tới trước?", options: ["Sợi trần, ngắn 0,15 m", "Sợi có vỏ bọc, dài 1,5 m", "Như nhau, tin nào cũng tức thì"], right: 2 },
  62: { ask: "Hươu cao cổ giẫm phải sỏi nhọn. Tin đi về hết 4 m. Muốn cơ nhận lệnh trong 0,1 s, sợi thần kinh phải dẫn nhanh cỡ nào?", options: ["Khoảng 4 m/s", "Khoảng 40 m/s", "Khoảng 400 m/s"], right: 2 },
};
const CUE_ASK = {
  ruler: "Lần này là thước rơi.",
  light: "Lần này là đèn: đèn sáng thì bấm.",
  sound: "Lần này là chuông: nghe chuông thì bấm.",
  choice: "Lần này phải chọn: hiện hình tròn thì bấm, hiện hình vuông thì để yên.",
};
/** Is the comparison of two finished sets what is on the page? (A third signal opens a new question.) */
export const compared = s => !!s.sets[s.base] && !!s.sets[s.other] && (s.mode === s.other || s.mode === s.base);
export const questionKey = s => `${s.job}${s.part}`;
export function questionOf(s) {
  const key = questionKey(s);
  if (key === "42") return { ask: `${CUE_ASK[s.mode]} So với ${CUES[s.base || "ruler"].of} lúc nãy, em sẽ bấm nhanh hay chậm hơn?`, options: ["Nhanh hơn", "Gần như cũ", "Chậm hơn"], right: rightOf42(s) };
  return Object.hasOwn(QUESTIONS, key) ? QUESTIONS[key] : null;
}
/** The learner's own two sets decide; 0 while the second set is not finished. */
function rightOf42(s) {
  if (!compared(s)) return 0;
  return { faster: 1, same: 2, slower: 3 }[versus(s.sets[s.base], s.sets[s.other]).way];
}
export const guessKey = s => `g${questionKey(s)}`;
export const guessOf = s => s[guessKey(s)] ?? 0;
export const mustGuess = s => !!questionOf(s) && !guessOf(s);

/** Has this part shown what it had to show? */
export function partDone(s, job = s.job, part = s.part) {
  switch (`${job}${part}`) {
    case "11": return s.sawReal;
    case "12": return s.sawAsked;
    case "21": return s.sawWorks && s.sawGap;
    case "31": return curedCount(s) === 3;
    case "41": return !!s.base;
    case "42": return !!s.other;
    case "51": return s.sawTrained;
    case "52": return s.sawFade;
    case "53": return s.sorted >= CARDS.length;
    case "61": return s.sawRace;
    case "62": return s.sawInTime;
    default: return false;
  }
}
export const jobDone = (s, job) => Array.from({ length: JOBS[job].parts }, (_, i) => partDone(s, job, i + 1)).every(Boolean);
export const jobsDone = s => [1, 2, 3, 4, 5, 6].filter(j => jobDone(s, j)).length;
/** The guess is fixed once the learner has started to see the answer. */
export function guessLocked(s) {
  if (partDone(s)) return true;
  switch (questionKey(s)) {
    case "21": return s.orderAttempts > 0;
    case "31": return curedCount(s) > 0 || tested(s).length > 0;
    case "41": case "42": return busy(s) || s.trials.length > 0;
    case "51": return s.logA.length > 0;
    case "52": return s.logB.length > 0;
    case "62": return s.tried > 0;
    default: return false;
  }
}

/** Go to a job. What was done there stays; a trial that is still running is dropped. */
export function goTo(s, job, part = 1) {
  if (busy(s)) s.phase = s.trials.length ? "trial" : "idle";
  s.job = clamp(Math.round(Number(job) || 1), 1, 6);
  s.part = clamp(Math.round(Number(part) || 1), 1, JOBS[s.job].parts);
  if (questionKey(s) === "42") {
    if (!s.base) s.part = 1; // nothing to compare with yet
    else if (!s.other && s.mode === s.base) setCue(s, s.base === "choice" ? "light" : "choice");
  }
}
export function nextStop(s) {
  if (s.part < JOBS[s.job].parts) return [s.job, s.part + 1];
  return s.job < 6 ? [s.job + 1, 1] : null;
}
/** What each part has shown so far, apart from the guess. */
const SHOWN = {
  11: ["sawReal"], 12: ["sawAsked"],
  21: ["o1", "o2", "o3", "o4", "o5", "orderAttempts", "sawWorks", "sawGap"],
  31: ["patient", "tFeel", "tMove", "tReflex", "tShock", "c1", "c2", "c3", "c4"],
  41: ["phase", "trials", "sets", "base", "other", "falseStarts", "lastRt", "lastDistance"],
  42: ["other"],
  51: ["bondA", "logA", "sawQuiet", "sawTrained"], 52: ["bondB", "logB", "sawFade"], 53: ["sorted"],
  61: ["shortLen", "sawRace"], 62: ["speedV", "tried", "sawInTime"],
};
/** Forget what was done in the present part (and in the part that builds on it). */
export function redo(s) {
  const fresh = initialState(), key = questionKey(s);
  for (const q of SHOWN[key]) s[q] = fresh[q];
  if (guessKey(s) in fresh) s[guessKey(s)] = 0;
  if (key === "41") { s.g42 = 0; setCue(s, "ruler"); }
  if (key === "42") { s.sets = { [s.base]: s.sets[s.base] }; setCue(s, s.base); goTo(s, 4, 2); }
}

// ---------- what the sim says ----------
const pick = (s, ok, no) => (guessOf(s) === questionOf(s).right ? `Đoán đúng! ${ok}` : no ?? ok);
/** The explanation after a part is done; every number in it comes from the model. */
export function verdict(s) {
  switch (questionKey(s)) {
    case "11": return pick(s, `Tay rụt lúc ${vn(T.pull)} s, tới ${vn(T.hurt)} s não mới thấy đau. Tủy sống ra lệnh ngay, đồng thời gửi một bản tin lên não.`,
      `Khác với em đoán: tay rụt lúc ${vn(T.pull)} s, tới ${vn(T.hurt)} s não mới thấy đau. Tủy sống ra lệnh ngay, không chờ não; não chỉ nhận một bản tin.`);
    case "12": return pick(s, `Chờ não thì tới ${vn(T.asked, 3)} s cơ mới nhận lệnh, thay vì ${vn(T.pull, 3)} s: gấp ${vn(T.asked / T.pull, 1)} lần. Việc gấp thì tủy sống lo. Não vẫn được báo, và kìm bớt được nhiều phản xạ: khi lấy máu đầu ngón tay, biết trước nên em giữ yên được.`);
    case "21": return pick(s, "Phản xạ cần đủ cả năm bộ phận, thiếu bộ phận nào cũng mất. Não khỏe cũng không nối lại được đường dây bị thiếu.");
    case "31": return pick(s, "Não của cả ba đều khỏe, vậy mà mỗi người mất một thứ khác nhau. Mất cảm giác, mất cử động hay mất phản xạ là tùy chỗ hỏng.");
    case "41": {
      const m = Math.round(stats(s.sets[s.base] ?? []).mean), na = Math.round(T.pull * 1000);
      return pick(s, `Em mất trung bình ${sec(m)}, gấp ${vn(m / na, 1)} lần tay Na (${sec(na)}). ${s.base === "sound" ? "Tai" : "Mắt"} phải báo lên não, não nhận ra, quyết định rồi mới ra lệnh. Đó là phản ứng có ý thức, không phải phản xạ như rụt tay.`);
    }
    case "42": {
      if (!compared(s)) return "";
      const v = versus(s.sets[s.base], s.sets[s.other]);
      const head = `${CUES[s.other].name}: ${sec(v.b)}. ${CUES[s.base].name}: ${sec(v.a)}.`;
      if (!v.clear) return pick(s, `${head} Chênh ${sec(Math.abs(v.diff))}, không lớn hơn mức dao động giữa các lần đo (${sec(v.spread)}), nên chưa thể nói bên nào nhanh hơn. Muốn chắc hơn thì đo nhiều lần hơn.`);
      return pick(s, `${head} ${v.diff > 0 ? "Chậm" : "Nhanh"} hơn ${sec(Math.abs(v.diff))}, lớn hơn mức dao động giữa các lần đo (${sec(v.spread)}). ${whyCue(s, v)}`);
    }
    case "51": return pick(s, "Lúc đầu chuông chẳng có nghĩa gì. Nhiều lần chuông rồi có ăn, Mực học được: chuông báo thức ăn. Đó là phản xạ có điều kiện. Còn chảy nước bọt khi ăn thì sinh ra đã có: phản xạ không điều kiện.");
    case "52": return pick(s, "Chuông không còn báo thức ăn nữa nên nước bọt ít dần. Phản xạ có điều kiện phải được củng cố, không thì mất. Phản xạ không điều kiện thì không mất như vậy.");
    case "53": return "Xếp xong sáu thẻ! Phản xạ không điều kiện: sinh ra đã có, ai cũng giống nhau. Phản xạ có điều kiện: phải học, phải lặp lại, không củng cố thì mất.";
    case "61": return raceText(s);
    case "62": return pick(s, `Kịp! ${giraffeSum(s)}. Chuột chỉ có 0,1 m đường dây nên cùng sợi đó chỉ mất ${vn(pullTime(MOUSE_LEN, s.speedV), 3)} s. Thân càng to, phản xạ càng phải chờ lâu.`);
    default: return "";
  }
}
function whyCue(s, v) {
  const slower = v.diff > 0 ? s.other : s.base;
  if ([s.base, s.other].includes("choice")) return slower === "choice" ? "Não phải phân biệt hình rồi mới quyết định, nên tốn thêm thời gian." : "Phải chọn thường làm người ta chậm lại, lần này em thì không.";
  if ([s.base, s.other].includes("sound")) return slower === "sound" ? "Thường thì nghe nhanh hơn nhìn một chút; loa hay tai nghe không dây phát trễ có thể làm số của em lớn lên." : "Tin từ tai thường được não nhận ra sớm hơn tin từ mắt một chút.";
  return "Cả hai đều phải đi từ mắt lên não rồi mới xuống tay.";
}
export const kmh = v => Math.round(v * 3.6);
export function raceText(s) {
  const a = vn(longTime() * 1000, 0), b = vn(shortTime(s) * 1000, 0), w = fibreWinner(s);
  const sums = `Sợi có vỏ: 1,5 m : ${LONG.v} m/s = ${a} ms. Sợi trần: ${vn(s.shortLen)} m : ${BARE_V} m/s = ${b} ms.`;
  if (w === "short") return `Lần này sợi trần thắng! ${sums} Quãng thật ngắn thì sợi trần đủ nhanh.`;
  const tail = "Tin thần kinh chạy nhanh, nhưng không tức thì.";
  if (s.shortLen !== 0.15) return `Sợi có vỏ vẫn thắng. ${sums}`;
  return guessOf(s) === 2 ? `Đoán đúng! ${sums} ${tail}` : `Sợi dài lại thắng! ${sums} ${tail}`;
}
export const giraffeSum = s => `4 m : ${s.speedV} m/s + ${vn(SYNAPSES, 3)} s ở tủy sống = ${vn(pullTime(GIRAFFE.len, s.speedV), 3)} s`;
export function giraffeText(s) {
  if (inTime(s.speedV)) return verdict(s);
  const late = pullTime(GIRAFFE.len, s.speedV) - GIRAFFE.limit;
  return `Trễ ${vn(late, 3)} s! ${giraffeSum(s)}. ${late < SYNAPSES + 1e-9 ? "Em quên cộng thời gian tin đi qua tủy sống rồi. Tăng tốc độ thêm một chút." : "Kéo tốc độ lên rồi thử lại."}`;
}

// ---------- state ----------
export const PACES = [0.04, 0.02, 0.1, 1]; // playback speeds

export const initialState = () => ({
  job: 1,
  part: 1,
  g11: 0, g12: 0, g21: 0, g31: 0, g41: 0, g42: 0, g51: 0, g52: 0, g61: 0, g62: 0, // guesses, 0 = none
  slow: 0.04, // playback speed of signals (1/25)
  sawReal: false,
  sawAsked: false,
  o1: "", o2: "", o3: "", o4: "", o5: "",
  orderAttempts: 0,
  sawWorks: false,
  sawGap: false,
  patient: 1,
  tFeel: false, tMove: false, tReflex: false, tShock: false,
  c1: false, c2: false, c3: false, c4: false,
  mode: "ruler",
  setSize: 5,
  phase: "idle", // idle | waiting | go | hold | false | fooled | kept | slow | missed | trial | set
  waitUntil: 2, // s, when the signal comes
  decoy: false,
  seed: 7,
  trials: [], // reaction times of the current set, ms
  sets: {}, // the last finished set of each signal, ms
  base: "", // signal of the first finished set
  other: "", // signal of the set compared with it
  falseStarts: 0,
  lastRt: 0, // ms
  lastDistance: 0, // m
  sound: false, // the bell of job 5 may be heard
  bondA: 0, bondB: READY, // how strongly the bell means food, 0–1
  logA: [], logB: [],
  sawQuiet: false, sawTrained: false, sawFade: false,
  sorted: 0,
  shortLen: 0.15, // m
  sawRace: false,
  speedV: 20, // m/s, fibre of the giraffe
  tried: 0,
  sawInTime: false,
});

/** Host state is untrusted: keep only values the sim itself can reach. */
export function sanitize(q, base = initialState()) {
  const out = {};
  const own = key => (Object.hasOwn(q, key) ? q[key] : undefined);
  const int = (key, lo, hi) => { const v = own(key); if (typeof v === "number" && Number.isFinite(v)) out[key] = clamp(Math.round(v), lo, hi); };
  const num = (key, lo, hi) => { const v = own(key); if (typeof v === "number" && Number.isFinite(v)) out[key] = clamp(v, lo, hi); };
  const one = (key, list) => { const v = own(key); if (typeof v === typeof list[0] && list.includes(v)) out[key] = v; };
  const flag = key => { if (typeof own(key) === "boolean") out[key] = own(key); };
  const get = key => out[key] ?? base[key];
  int("job", 1, 6);
  int("part", 1, JOBS[get("job")].parts);
  if (get("part") > JOBS[get("job")].parts) out.part = 1;
  for (const key of Object.keys(base)) {
    if (/^g\d\d$/.test(key)) int(key, 0, 3);
    else if (typeof base[key] === "boolean") flag(key);
  }
  one("slow", PACES);
  const used = [];
  for (let i = 1; i <= 5; i++) {
    const v = own(`o${i}`);
    if (typeof v === "string" && COMPONENTS.includes(v) && !used.includes(v)) { used.push(v); out[`o${i}`] = v; }
  }
  int("orderAttempts", 0, 999);
  int("patient", 1, PATIENTS.length);
  one("mode", CUE_IDS);
  int("setSize", SETS.min, SETS.max);
  int("seed", 0, 4294967295);
  int("falseStarts", 0, 999);
  const longest = id => (id === "ruler" ? rulerTime(RULER) * 1000 + 1 : MAX_RT);
  const times = (v, id, lo, hi) => (Array.isArray(v) && v.length >= lo && v.length <= hi && v.every(x => typeof x === "number" && x >= MIN_RT - 1 && x <= longest(id)) ? [...v] : null);
  const trials = times(own("trials"), get("mode"), 0, get("setSize"));
  if (trials) out.trials = trials;
  const sets = own("sets");
  if (sets && typeof sets === "object") {
    out.sets = {};
    for (const id of CUE_IDS) { const v = Object.hasOwn(sets, id) ? times(sets[id], id, SETS.min, SETS.max) : null; if (v) out.sets[id] = v; }
  }
  const has = id => typeof id === "string" && id !== "" && Object.hasOwn(get("sets"), id);
  if (has(own("base"))) out.base = own("base");
  if (get("base") && has(own("other")) && own("other") !== out.base) out.other = own("other");
  const n = get("trials").length;
  out.phase = n >= get("setSize") ? "set" : n ? "trial" : "idle"; // a running trial is not restored
  if (n) out.lastRt = get("trials")[n - 1];
  if (n && get("mode") === "ruler") out.lastDistance = readRuler(rulerDistance(out.lastRt / 1000));
  num("bondA", 0, 1);
  num("bondB", 0, 1);
  for (const key of ["logA", "logB"]) {
    const v = own(key);
    if (Array.isArray(v) && v.length <= 12 && v.every(x => Number.isInteger(x) && x >= -1 - FOOD_DROPS && x <= FOOD_DROPS)) out[key] = [...v];
  }
  int("sorted", 0, CARDS.length);
  const len = own("shortLen");
  if (typeof len === "number" && Number.isFinite(len)) out.shortLen = clamp(Math.round(len * 100) / 100, SHORT.min, SHORT.max);
  int("speedV", SPEED.min, SPEED.max);
  int("tried", 0, 999);
  // Nothing may be shown before it was guessed.
  for (const key of Object.keys(SHOWN)) if (base[`g${key}`] === 0 && !get(`g${key}`)) for (const q of SHOWN[key]) out[q] = base[q];
  if (get("job") === 4 && get("part") === 2 && !get("base")) out.part = 1;
  return out;
}
