// The body as a delivery town: blood is the canal, a red blood cell is a small raft.
//
//   ride   steer one red blood cell round the whole circuit (order of the ten stations, valves)
//   pump   squeeze the heart by hand (cardiac cycle, stroke volume, both sides pump the same)
//   day    a family's day: running, giving blood, a narrowed artery (output = rate × stroke volume)
//   river  ride along the vessels with a gauge (pressure, speed, total cross-section; grade 11)
//
// Resting figures are the usual textbook averages for an adult: 75 nhịp/phút, 70 mL, 5 L of blood, 120/80 mmHg.
//
// Exercise level e (0..1) raises both:
//   heart rate      f  = f₀ + (190 − f₀)·e            (nhịp/phút; 190 is a typical maximum)
//   stroke volume   V  = V₀·(1 + 0,4·e)               (mL)
//   cardiac output  Q  = f·V                          (mL/phút, shown in L/phút)
//   cycle duration  T  = 60 / f                       (s)
// Cardiac cycle: the three textbook phases keep their 0,1 : 0,3 : 0,4 s proportions
// (pha co tâm nhĩ, pha co tâm thất, pha dãn chung) at every heart rate.
// Blood pressure:  mean pressure  P = Q·R, with R = R₀/(1 + 2e) (vessels in muscles widen),
//   pulse pressure ΔP = k·V, systolic = P + ⅔ΔP, diastolic = P − ⅓ΔP (so P = diastolic + ΔP/3).
//   R₀ and k are chosen so that rest (75 nhịp/phút, 70 mL) gives about 120/80 mmHg.

export const MAX_RATE = 190;
export const R0 = 93 / 5.25; // mmHg·phút/L, mean pressure 93 mmHg at Q = 5,25 L/phút
export const K_PULSE = 40 / 70; // mmHg per mL of stroke volume
export const BLOOD = 5000; // mL of blood in the body
export const REST = { rate: 75, sv: 70 };

// The loop a red blood cell follows, starting in the right atrium. After the last comes the first.
// kind says what it is; "artery" and "vein" say only which way it leads: away from the heart or back to it.
export const STATIONS = [
  { name: "Tâm nhĩ phải", short: "Nhĩ phải", kind: "atrium", side: "right" },
  { name: "Tâm thất phải", short: "Thất phải", kind: "ventricle", side: "right" },
  { name: "Động mạch phổi", short: "ĐM phổi", kind: "artery" },
  { name: "Mao mạch phổi", short: "MM phổi", kind: "capillary" },
  { name: "Tĩnh mạch phổi", short: "TM phổi", kind: "vein" },
  { name: "Tâm nhĩ trái", short: "Nhĩ trái", kind: "atrium", side: "left" },
  { name: "Tâm thất trái", short: "Thất trái", kind: "ventricle", side: "left" },
  { name: "Động mạch chủ", short: "ĐM chủ", kind: "artery" },
  { name: "Mao mạch các cơ quan", short: "MM cơ quan", kind: "capillary" },
  { name: "Tĩnh mạch chủ", short: "TM chủ", kind: "vein" },
];
const N = STATIONS.length;
export const [RA, RV, PA, LUNG, PV, LA, LV, AO, BODY, VC] = STATIONS.map((_, i) => i);
export const HOME = VC; // where a delivery starts: on the way back to the heart, short of oxygen

// av: van nhĩ – thất (van ba lá, van hai lá); sl: van động mạch (van động mạch phổi, van động mạch chủ).
export const PHASES = [
  { name: "Pha co tâm nhĩ", share: 0.1 / 0.8, av: true, sl: false },
  { name: "Pha co tâm thất", share: 0.3 / 0.8, av: false, sl: true },
  { name: "Pha dãn chung", share: 0.4 / 0.8, av: true, sl: false },
];

// The customers. rest and run: blood they need each minute at rest and at full exercise (mL/phút).
// The muscles take whatever is left of the total, so the needs always add up to the cardiac output.
export const ORGANS = [
  { id: "brain", name: "Não", mid: "não", rest: 750, run: 750 },
  { id: "muscle", name: "Cơ bắp", mid: "cơ bắp" },
  { id: "gut", name: "Ruột", mid: "ruột", rest: 1350, run: 600 },
  { id: "kidney", name: "Thận", mid: "thận", rest: 1100, run: 600 },
  { id: "other", name: "Nơi khác", mid: "da và nơi khác", rest: 1050, run: 1500 },
];
export const MUSCLE = 1;

export const PLACES = ["ride", "pump", "day", "river"];
export const SCENES = ["run", "give", "narrow"];
export const GUESS_KEY = { run: "guessRun", give: "guessGive", narrow: "guessNarrow" };
export const DONE_KEY = { run: "doneRun", give: "doneGive", narrow: "doneNarrow" };
const ENUM = {
  place: PLACES,
  driver: ["ti", "na", "bo"],
  guessPass: ["none", "one", "two", "four"],
  guessA: ["none", "artery", "vein"],
  guessHeart: ["none", "right", "middle", "left"],
  guessSide: ["none", "right", "same", "left"],
  guessBlood: ["none", "new", "same"],
  beat: ["rest", "atria", "vent"],
  scene: SCENES,
  guessRun: ["none", "faster", "same", "slower"],
  guessGive: ["none", "faster", "same", "slower"],
  guessNarrow: ["none", "enough", "short"],
  guessSlow: ["none", "aorta", "cap", "cava"],
  whySlow: ["none", "far", "tiny", "area"],
};
/** The answer to each question asked before the learner tries. */
export const ANSWERS = {
  guessPass: "two", guessA: "artery", guessHeart: "middle", guessSide: "same", guessBlood: "same",
  guessRun: "faster", guessGive: "faster", guessNarrow: "short", guessSlow: "cap", whySlow: "area",
};

/** Numbered from 1 in the "prediction-correct" event. */
export const QUESTIONS = ["guessPass", "guessA", "guessSide", "guessBlood", "guessRun", "guessGive", "guessNarrow", "guessSlow", "guessHeart"];
/** Guesses that can no longer be changed, because the learner has begun to see the answer. */
export const locked = s => ({
  guessPass: s.rounds > 0 || passes(s) >= 2,
  guessA: s.namedA,
  guessSide: s.beats > 0,
  guessBlood: s.minute,
  guessRun: s.doneRun || (s.scene === "run" && started(s) && s.rate !== REST.rate),
  guessGive: s.doneGive || (s.scene === "give" && started(s) && s.rate !== REST.rate),
  guessNarrow: s.doneNarrow || (s.scene === "narrow" && started(s) && (s.rate !== REST.rate || s.lumen !== LUMEN.min)),
  guessSlow: seenCount(s) >= 3,
  guessHeart: s.guessHeart !== "none",
});

export const RATE = { min: 50, max: 200 };
export const TOP_RATE = { run: 200, give: 120, narrow: 110 }; // nhịp/phút, how far the learner can push each scene
export const LUMEN = { min: 40, max: 100, step: 5 }; // %, radius left open in the narrowed artery

export const initialState = () => ({
  place: "ride",
  driver: "ti",
  // ride
  organ: MUSCLE, // who ordered the oxygen
  traceStart: -1, // station where this trip began, −1 while the raft has not left HOME yet
  traceLen: 0, // stations visited in order, the starting one included (0..10)
  traceMistakes: 0,
  rounds: 0, // deliveries finished
  namedA: false, // the learner has been through the pulmonary artery ("Mạch A") and knows its name
  namedB: false, // the same for the pulmonary vein ("Mạch B")
  guessPass: "none",
  guessA: "none",
  pick: -1, // keyboard picker, −1 = nothing chosen
  // pump
  guessHeart: "none", // where in the chest the learner thinks the heart sits
  guessSide: "none",
  beat: "rest", // what the hand-squeezed heart is doing
  beatT: 0, // s of heart time into that phase
  fill: 100, // mL in each ventricle
  atr: 70, // mL in each atrium
  kicked: false, // the atria have been squeezed since the last beat
  streak: 0, // full beats in a row
  beats: 0,
  pumped: 0, // mL pushed out by EACH side
  lastStroke: 0, // mL
  guessBlood: "none",
  minute: false, // the heart has been left to beat for a whole minute
  // day
  scene: "run",
  guessRun: "none", guessGive: "none", guessNarrow: "none",
  doneRun: false, doneGive: false, doneNarrow: false,
  rate: REST.rate, // nhịp/phút, the learner's hand on the heart
  lumen: LUMEN.min, // %
  // river
  guessSlow: "none",
  probe: 0, // 0..100, how far the measuring raft has gone
  seen: 0, // bit i = stretch i has been measured
  whySlow: "none",
  // clocks, for drawing
  t: 0, // s into the current cardiac cycle
  flow: 0, // 0..1
});

const num = (v, lo, hi, d) => (Number.isFinite(v) ? Math.min(hi, Math.max(lo, v)) : d);
const say = (n, digits = 1) => {
  const v = Math.abs(n) < 0.5 * 10 ** -digits ? 0 : n;
  return v.toLocaleString("vi-VN", { maximumFractionDigits: digits }).replace("-", "−");
};

/** Effective values at the current exercise level. */
export function heart(s) {
  const e = num(s.exercise, 0, 100, 0) / 100;
  const rest = num(s.restRate, 30, MAX_RATE, REST.rate);
  const rate = rest + (MAX_RATE - rest) * e;
  const sv = num(s.restSV, 20, 150, REST.sv) * (1 + 0.4 * e);
  const output = (rate * sv) / 1000; // L/phút
  const mean = output * (R0 / (1 + 2 * e));
  const pulse = K_PULSE * sv;
  return { e, rate, sv, output, period: 60 / rate, mean, pulse, systolic: mean + (2 / 3) * pulse, diastolic: mean - pulse / 3 };
}

/** Phase index (0..2) and progress within it (0..1) at fraction x (0..1) of the cycle. */
export function phaseAt(x) {
  x = ((x % 1) + 1) % 1;
  let start = 0;
  for (let i = 0; i < PHASES.length; i++) {
    if (x < start + PHASES[i].share || i === PHASES.length - 1) return { index: i, progress: (x - start) / PHASES[i].share };
    start += PHASES[i].share;
  }
}

/** Which valves are open in a phase. */
export const valves = index => {
  const p = PHASES[index];
  return { tricuspid: p.av, mitral: p.av, pulmonary: p.sl, aortic: p.sl };
};

// ---------- ride: the trip of one red blood cell ----------
export const next = i => (i + 1) % N;
const prev = i => (i + N - 1) % N;
/** The valve at the exit of a station, or null: atria lead into ventricles, ventricles into arteries. */
export const VALVE = { [RA]: "tricuspid", [RV]: "pulmonary", [LA]: "mitral", [LV]: "aortic" };
export const VALVE_NAME = { tricuspid: "Van ba lá", pulmonary: "Van động mạch phổi", mitral: "Van hai lá", aortic: "Van động mạch chủ" };
/** Can a cell leave station i at fraction x of the cycle? Where there is no valve, always. */
export const gateOpen = (i, x) => !VALVE[i] || valves(phaseAt(x).index)[VALVE[i]];
/** Oxygen-rich between the lungs and the organs, whatever the vessel is called. */
export const rich = i => i >= LUNG && i <= AO;

/**
 * The learner taps station i while tracing a red blood cell. The trace may start at any station
 * and must then follow STATIONS in order (wrapping round). Returns { correct, done }.
 */
export function tap(s, i) {
  const n = N;
  if (!Number.isInteger(i) || i < 0 || i >= n) return { correct: false, done: false };
  const len = num(Math.floor(s.traceLen), 0, n, 0);
  if (len === 0 || len >= n || !(Number.isInteger(s.traceStart) && s.traceStart >= 0 && s.traceStart < n)) {
    Object.assign(s, { traceStart: i, traceLen: 1, traceMistakes: 0 });
    return { correct: true, done: false };
  }
  if (i !== (s.traceStart + len) % n) {
    s.traceMistakes = num(s.traceMistakes, 0, 1e6, 0) + 1;
    return { correct: false, done: false };
  }
  s.traceLen = len + 1;
  return { correct: true, done: s.traceLen === n };
}

/** Stations already traced, in order. */
export function traced(s) {
  const n = N;
  if (!(Number.isInteger(s.traceStart) && s.traceStart >= 0 && s.traceStart < n)) return [];
  const len = num(Math.floor(s.traceLen), 0, n, 0);
  return Array.from({ length: len }, (_, k) => (s.traceStart + k) % n);
}

/** Where the raft is now. */
export const here = s => traced(s).at(-1) ?? HOME;
/** How many times this trip has been through the heart (a pass counts once the ventricle is reached). */
export const passes = s => traced(s).filter(i => i === RV || i === LV).length;
/** Name on the signpost: two vessels keep a riddle name until the learner has been through them. */
export const nameOf = (s, i) => (i === PA && !s.namedA ? "Mạch A" : i === PV && !s.namedB ? "Mạch B" : STATIONS[i].name);
export const midName = (s, i) => { const n = nameOf(s, i); return n.startsWith("Mạch") ? n.replace("Mạch", "mạch") : n[0].toLowerCase() + n.slice(1); };

/** Steer the raft to a station. It only ever moves to the next one; anything else stays put with a reason. */
export function drive(s, to) {
  const from = here(s);
  if (!Number.isInteger(to) || to < 0 || to >= N || to === from) return { ok: false, same: true, from, to: from, done: false };
  if (to !== next(from)) {
    s.traceMistakes = num(s.traceMistakes, 0, 1e6, 0) + 1;
    return { ok: false, from, to, done: false, why: whyNot(s, from, to) };
  }
  if (!traced(s).length) Object.assign(s, { traceStart: HOME, traceLen: 1 }); // the raft leaves home
  const { done } = tap(s, to); // after a finished round the same call starts a new one
  if (to === PA) s.namedA = true;
  if (to === PV) s.namedB = true;
  if (done) s.rounds = num(s.rounds, 0, 1e6, 0) + 1;
  return { ok: true, from, to, done };
}

/** A new order, always starting on the way back to the heart. */
export function newOrder(s, organ = (s.organ + 1) % ORGANS.length) {
  Object.assign(s, { organ, traceStart: -1, traceLen: 0, traceMistakes: 0 });
}

const SKIP = {
  [RA]: "tâm nhĩ không đẩy máu ra khỏi tim. Phải xuống tâm thất trước.",
  [RV]: "phải qua mạch nối tim với phổi trước.",
  [PA]: "phải qua mao mạch phổi để đổi khí trước.",
  [LUNG]: "phải qua mạch đưa máu từ phổi về tim trước.",
  [PV]: "máu vào tâm nhĩ trước, rồi mới xuống tâm thất.",
  [LA]: "tâm nhĩ không đẩy máu ra khỏi tim. Phải xuống tâm thất trước.",
  [LV]: "phải qua động mạch chủ trước.",
  [AO]: "phải qua mao mạch của cơ quan để giao O₂ trước.",
  [BODY]: "máu phải gom vào tĩnh mạch chủ trước.",
  [VC]: "máu vào tâm nhĩ trước, rồi mới xuống tâm thất.",
};
const RIGHT = [RA, RV];
const LEFT = [LA, LV];
/** Why a red blood cell cannot go from one station straight to another. */
export function whyNot(s, from, to) {
  if (to === prev(from)) {
    if (VALVE[to]) return `${VALVE_NAME[VALVE[to]]} chỉ mở một chiều nên máu không chảy ngược lại được.`;
    return `Máu chỉ chảy một chiều. Từ ${midName(s, from)} không quay lại ${midName(s, to)} được.`;
  }
  if (to === next(next(from))) return `Đúng hướng, nhưng bỏ sót một chặng: ${SKIP[from]}`;
  if ((from === LUNG || from === PV) && (to === AO || to === BODY)) return "Không có đường từ phổi tới thẳng cơ quan. Máu phải về tim để được đẩy mạnh thêm lần nữa.";
  if ((from === BODY || from === VC) && (to === PA || to === LUNG)) return "Máu từ cơ quan không lên thẳng phổi. Nó phải về tim để được đẩy đi.";
  if (RIGHT.includes(from) && LEFT.includes(to)) return "Hai nửa tim có vách ngăn. Muốn sang nửa trái, máu phải lên phổi đã.";
  if (LEFT.includes(from) && RIGHT.includes(to)) return "Hai nửa tim có vách ngăn. Muốn sang nửa phải, máu phải đi qua cơ quan đã.";
  if (from === RV) return "Tâm thất phải chỉ đẩy máu lên phổi, không đẩy đi nơi khác.";
  if (from === LV) return "Tâm thất trái chỉ đẩy máu vào động mạch chủ, không đẩy lên phổi.";
  if (from === RA || from === LA) return "Tâm nhĩ chỉ mở xuống tâm thất cùng bên. Tâm thất mới đẩy máu ra khỏi tim.";
  if (from === PA) return "Mạch này rời tim và chỉ dẫn lên phổi.";
  if (from === LUNG) return "Rời phổi, máu gom vào mạch dẫn về nửa trái của tim.";
  if (from === PV) return "Mạch này chỉ dẫn từ phổi về nửa trái của tim.";
  if (from === AO) return "Động mạch chủ rời tim và dẫn tới các cơ quan. Bè phải ghé cơ quan trước.";
  if (from === BODY) return "Rời cơ quan, máu gom vào tĩnh mạch chủ rồi mới về tim.";
  return "Tĩnh mạch chủ chỉ đổ vào nửa phải của tim, qua tâm nhĩ phải.";
}

/** What the driver says on arriving at a station. */
export function arrive(s, i) {
  const organ = ORGANS[s.organ].mid;
  return [
    "Vào tim lần thứ nhất: nửa phải. Máu đang nghèo O₂ nên đỏ thẫm. Tim không làm ra O₂.",
    "Tâm thất phải co là đẩy bè đi. Van ba lá đóng lại, không lùi được nữa.",
    "Mạch rời tim luôn gọi là động mạch. Đây là động mạch phổi: vẫn là động mạch, dù máu nghèo O₂!",
    "Tới phổi: CO₂ ra, O₂ vào. Máu đổi sang đỏ tươi. Đây mới là nơi nạp O₂.",
    "Mạch dẫn về tim gọi là tĩnh mạch. Đây là tĩnh mạch phổi: là tĩnh mạch mà máu lại giàu O₂!",
    "Vào tim lần thứ hai: nửa trái. Vách ngăn giữ cho máu hai nửa không trộn vào nhau.",
    "Thành tâm thất trái dày hơn thành tâm thất phải: nó phải đẩy máu đi khắp cơ thể.",
    `Động mạch chủ có nhánh tới mọi cơ quan. Tìm nhà đang gọi: ${organ}.`,
    `Đã giao O₂ cho ${organ} và nhận CO₂ về. Trọn một vòng, bè qua tim 2 lần: nửa phải rồi nửa trái.`,
    "Tĩnh mạch chủ (thật ra có hai: trên và dưới) đưa máu nghèo O₂ về tim.",
  ][i];
}

// ---------- pump: the heart in the learner's hands ----------
// Volumes of ONE side; the other side does exactly the same at the same moment.
export const ESV = 50; // mL left in a ventricle after it has squeezed
export const PASSIVE = 100; // mL it holds once it has filled by itself
export const KICK = 20; // mL the squeezing atrium adds: 100 + 20 = 120, and 120 − 50 = 70 mL per beat
export const T_ATRIA = 0.1; // s
export const T_VENT = 0.3; // s
export const T_REST = 0.4; // s
const FILL_RATE = (PASSIVE - ESV) / T_REST; // mL/s from atrium to ventricle while everything relaxes
export const ATR = { min: 20, max: 70 }; // mL
// mL/s flowing back from the veins: enough for the quickest full beat a hand can make, and it stops when the atria are full
const VEIN_RATE = REST.sv / (T_VENT + T_REST);
export const STREAK = 5; // full beats in a row that finish the mission
export const SLOW = 4; // the hand-squeezed heart is shown this many times slower
export const LUNG_BLOOD = 450; // mL in the vessels of the lungs, between beats
const kick = (s, part) => Math.min(KICK * part, Math.max(0, s.atr - ATR.min)); // atria cannot give what they do not hold
const sideTotal = s => s.fill + s.atr;
const SIDE0 = PASSIVE + ATR.max;

/** Where the blood is, mL. What the heart takes in, lungs and body give, so the total never changes. */
export function bloodMap(s) {
  const moved = SIDE0 - sideTotal(s);
  const lungs = LUNG_BLOOD + moved;
  const body = BLOOD - LUNG_BLOOD - 2 * SIDE0 + moved;
  return { ra: s.atr, rv: s.fill, la: s.atr, lv: s.fill, lungs, body, total: 2 * sideTotal(s) + lungs + body };
}

/** Squeeze both atria or both ventricles. Returns { ok, why }. */
export function squeeze(s, part) {
  if (s.beat === "vent") return { ok: false, why: "busy" };
  if (part === "atria") {
    if (s.beat === "atria") return { ok: false, why: "busy" };
    if (s.kicked) return { ok: false, why: "empty" };
    Object.assign(s, { beat: "atria", beatT: 0, kicked: true });
    return { ok: true };
  }
  if (part !== "vent") return { ok: false, why: "busy" };
  if (s.beat === "atria") { // the atria finish first
    const add = kick(s, 1 - s.beatT / T_ATRIA);
    s.fill += add;
    s.atr -= add;
    Object.assign(s, { beat: "rest", beatT: 0 });
  }
  if (s.fill - ESV < 10) return { ok: false, why: "dry" };
  Object.assign(s, { beat: "vent", beatT: 0, lastStroke: s.fill - ESV });
  return { ok: true };
}

/**
 * Let the hand-squeezed heart run for dt seconds of heart time.
 * Returns { out, back, ended }: mL pushed out and mL taken in by each side, and what the beat was worth.
 */
export function stepPump(s, dt) {
  let out = 0;
  let ended = null;
  if (s.beat === "atria") {
    const d = Math.min(dt, T_ATRIA - s.beatT);
    s.beatT += d;
    const add = kick(s, d / T_ATRIA);
    s.fill += add;
    s.atr -= add;
    if (s.beatT >= T_ATRIA - 1e-9) Object.assign(s, { beat: "rest", beatT: 0 });
  } else if (s.beat === "vent") {
    const d = Math.min(dt, T_VENT - s.beatT);
    s.beatT += d;
    out = (s.lastStroke * d) / T_VENT;
    s.fill -= out;
    s.pumped += out;
    if (s.beatT >= T_VENT - 1e-9) {
      const full = s.kicked && s.lastStroke > REST.sv - 0.5;
      ended = { stroke: s.lastStroke, full, kicked: s.kicked };
      s.streak = full ? s.streak + 1 : 0;
      s.beats += 1;
      Object.assign(s, { beat: "rest", beatT: 0, fill: ESV, kicked: false });
    }
  } else if (s.fill < PASSIVE) {
    const add = Math.min(FILL_RATE * dt, PASSIVE - s.fill, Math.max(0, s.atr - ATR.min));
    s.fill += add;
    s.atr -= add;
  }
  const back = Math.min(VEIN_RATE * dt, ATR.max - s.atr);
  s.atr += back;
  return { out, back, ended };
}

/** Ready for the atria: the ventricles have filled by themselves. */
export const isFull = s => s.beat === "rest" && s.fill >= PASSIVE - 0.5;
/** How long one average red blood cell needs for a whole round, s. */
export const lapTime = (blood, output) => (blood / 1000 / output) * 60;
/** A resting heart left alone for one minute. */
export const oneMinute = () => {
  const h = heart({});
  return { beats: h.rate, each: h.output, lap: lapTime(BLOOD, h.output) };
};
/** Extra mL one side would shift in an hour if it pumped just 1 mL more per beat than the other: 4,5 L. */
export const HOUR_GAP = (REST.rate * 60) / 1000;

export function pumpText(s, last) {
  if (last?.why === "busy") return "Cơ tim đang co. Chờ nó dãn ra đã.";
  if (last?.why === "empty") return "Tâm nhĩ vừa bóp rồi. Giờ bóp hai tâm thất.";
  if (last?.why === "dry") return "Tâm thất gần như trống. Chờ nó dãn ra để nhận máu đã.";
  if (last?.ended) {
    const { stroke, full, kicked } = last.ended;
    if (full) {
      if (s.streak >= STREAK) return `${STREAK} nhịp đầy liên tiếp! Hai bên luôn bơm bằng nhau. Lệch 1 mL mỗi nhịp thì sau một giờ đã dồn ${say(HOUR_GAP)} L về một phía.`;
      if (s.streak === 1) return `Hai ống bằng nhau: mỗi bên ${say(stroke)} mL! Thành trái dày để đẩy máu đi xa hơn, không phải để đẩy nhiều hơn.`;
      return `Một nhịp đầy: mỗi bên đẩy ${say(stroke)} mL. Chờ tâm thất đầy lại rồi bóp tiếp.`;
    }
    if (!kicked) return `Chỉ được ${say(stroke, 0)} mL vì chưa bóp tâm nhĩ. Đúng thứ tự: nhĩ co, rồi thất co, rồi dãn.`;
    return `Chỉ được ${say(stroke, 0)} mL vì bóp sớm quá. Tâm thất cần lúc dãn để nhận đủ máu.`;
  }
  if (s.beat === "atria") return "Tâm nhĩ co: van nhĩ – thất mở, máu dồn thêm xuống tâm thất.";
  if (s.beat === "vent") return "Tâm thất co: van nhĩ – thất đóng, van động mạch mở, máu phóng ra hai động mạch.";
  if (s.kicked) return "Tâm thất đã nhận thêm máu. Bóp hai tâm thất ngay!";
  if (!isFull(s)) return "Tim dãn: máu từ tĩnh mạch về tâm nhĩ rồi xuống tâm thất. Chờ đầy đã.";
  return "Em là trái tim! Bóp hai tâm nhĩ trước, rồi bóp hai tâm thất. Hai bên co cùng lúc.";
}

// ---------- day: rate × stroke volume against what the body needs ----------
export const RUN = 80; // %, exercise level of running for the bus
export const DONATED = 350; // mL
const NARROW_SHARE = 0.1; // share of the branch's resistance that sits in the narrowed stretch when healthy
const THROTTLE = 0.2; // the muscles' small arteries can close down to this share when the heart falls short

export const started = s => s[GUESS_KEY[s.scene]] !== "none";
export const topRate = s => TOP_RATE[s.scene];

/** Blood each organ needs per minute at exercise level e (0..1), mL. */
export function needs(e) {
  const total = heart({ exercise: e * 100 }).output * 1000;
  const list = ORGANS.map(o => (o.id === "muscle" ? 0 : o.rest + (o.run - o.rest) * e));
  list[MUSCLE] = total - list.reduce((a, b) => a + b, 0);
  return list;
}

/**
 * The circulation in the scene being played. The organs hang side by side between aorta and vena cava,
 * each with a conductance g = need / normal mean pressure. Then mean pressure P = Q / Σg and each organ
 * gets P·g, so what the organs receive always adds up to the cardiac output.
 * While the heart pumps too little, the body protects the pressure: the small arteries of the muscles
 * narrow, so the muscles go short first and brain, kidneys and the rest keep their share.
 * A narrowed artery sits in series with the leg muscles; its resistance grows as 1/radius⁴.
 */
export function day(s) {
  const on = started(s);
  const e = on && s.scene === "run" ? RUN / 100 : 0;
  const normal = heart({ exercise: e * 100 });
  const blood = on && s.scene === "give" ? BLOOD - DONATED : BLOOD;
  const rate = on ? num(s.rate, RATE.min, topRate(s), REST.rate) : REST.rate;
  const sv = (normal.sv * blood) / BLOOD; // less blood coming back fills the ventricles a little less
  const output = (rate * sv) / 1000;
  const need = needs(e);
  const lumen = on && s.scene === "narrow" ? num(s.lumen, LUMEN.min, LUMEN.max, LUMEN.min) / 100 : 1;
  const g = need.map((q, i) => q / normal.mean / (i === MUSCLE ? 1 + NARROW_SHARE * (1 / lumen ** 4 - 1) : 1));
  const others = g.reduce((a, b, i) => (i === MUSCLE ? a : a + b), 0);
  if (lumen === 1) g[MUSCLE] = num((output * 1000) / normal.mean - others, THROTTLE * g[MUSCLE], g[MUSCLE], g[MUSCLE]);
  const mean = (output * 1000) / (others + g[MUSCLE]);
  const flows = g.map(c => c * mean);
  const pulse = K_PULSE * sv;
  const target = need.reduce((a, b) => a + b, 0) / 1000;
  return {
    e, rate, sv, output, period: 60 / rate, blood, lumen, need, flows, target, mean, pulse,
    ratio: output / target, muscle: flows[MUSCLE] / need[MUSCLE],
    systolic: mean + (2 / 3) * pulse, diastolic: mean - pulse / 3,
  };
}
/** "low" | "ok" | "high" for one organ. */
export const supply = ratio => (ratio < 0.9 ? "low" : ratio > 1.2 ? "high" : "ok");

/** The scene is settled: everyone gets what they need without the heart working harder than necessary. */
export function daySolved(s) {
  if (!started(s)) return false;
  const d = day(s);
  if (s.scene === "narrow") return share(d) >= 90 && Math.abs(d.ratio - 1) <= 0.1;
  return Math.abs(d.ratio - 1) <= 0.05;
}
export const dayDone = s => SCENES.every(k => s[DONE_KEY[k]]);

const share = d => Math.round(d.muscle * 100); // %, compared as shown on screen
const work = d => `${say(d.rate, 0)} nhịp × ${say(d.sv)} mL ≈ ${say(d.output, 2)} L/phút`;
export function dayText(s) {
  const d = day(s);
  if (!started(s)) {
    return {
      run: "Minh đang đứng chờ, xe buýt sắp chạy mất! Minh sẽ phải chạy đuổi theo. Tim sẽ đập thế nào?",
      give: `Bố Minh hiến ${DONATED} mL máu rồi ngồi nghỉ. Mỗi nhịp tim đẩy được ít máu hơn một chút. Tim bố sẽ đập thế nào?`,
      narrow: `Động mạch tới chân ông nội bị hẹp, lòng mạch chỉ còn ${LUMEN.min} %. Tim đập nhanh hơn thì cơ chân có đủ máu không?`,
    }[s.scene];
  }
  if (s.scene === "narrow") {
    const part = share(d);
    if (daySolved(s)) return `Mạch rộng ra: cơ chân nhận ${part >= 100 ? "đủ" : `${part} %`} lượng máu cần, tim không phải gắng sức. Người bị hẹp mạch cần hỏi bác sĩ.`;
    if (part >= 90) return `Cơ chân đủ máu rồi, nhưng tim đang đập ${d.rate > REST.rate ? "nhanh" : "chậm"} quá. Đưa nhịp tim về gần ${REST.rate}.`;
    if (d.rate < REST.rate - 5) return `Tim đang đập chậm quá, cơ chân mới nhận ${part} % lượng máu cần. Đưa nhịp tim về gần ${REST.rate}.`;
    if (d.rate > REST.rate + 10) return `Tim đập nhanh, huyết áp tăng, mà cơ chân mới nhận ${part} % lượng máu cần. Thử mở rộng chỗ hẹp.`;
    return `Cơ chân chỉ nhận ${part} % lượng máu cần. Thử cho tim đập nhanh hơn, rồi thử mở rộng chỗ hẹp.`;
  }
  const who = s.scene === "run" ? "Cơ bắp" : "Các cơ quan";
  const [got, want] = s.scene === "run" ? [d.flows[MUSCLE] / 1000, d.need[MUSCLE] / 1000] : [d.output, d.target];
  if (daySolved(s)) {
    if (s.scene === "run") return `Đủ rồi! ${work(d)}, gấp ${say(d.output / heart({}).output)} lần lúc nghỉ. Tim vừa đập nhanh hơn, vừa đẩy mạnh hơn.`;
    return `Đủ rồi! ${work(d)}. Mỗi nhịp ít máu hơn nên tim đập nhanh hơn một chút. Vài tuần nữa cơ thể tạo bù xong.`;
  }
  if (d.ratio < 1) return `${who} mới nhận ${say(got)} L máu mỗi phút, cần khoảng ${say(want)} L. Kéo nhịp tim lên.`;
  return `Tim đang bơm ${say(d.output)} L mỗi phút, nhiều hơn mức cần là ${say(d.target)} L. Giảm nhịp tim cho đỡ tốn sức.`;
}

// ---------- river: pressure, speed and total cross-section along the vessels ----------
// area: cross-section of all vessels of that kind together, cm². p: mean pressure on entering, mmHg.
// pulse: difference between systolic and diastolic pressure on entering, mmHg. Rounded averages at rest.
export const VESSELS = [
  { name: "Động mạch chủ", short: "ĐM chủ", area: 3, p: 93, pulse: 40 },
  { name: "Động mạch", short: "Động mạch", area: 20, p: 91, pulse: 38 },
  { name: "Tiểu động mạch", short: "Tiểu ĐM", area: 40, p: 80, pulse: 32 },
  { name: "Mao mạch", short: "Mao mạch", area: 2500, p: 32, pulse: 5 },
  { name: "Tiểu tĩnh mạch", short: "Tiểu TM", area: 250, p: 14, pulse: 0 },
  { name: "Tĩnh mạch", short: "Tĩnh mạch", area: 80, p: 9, pulse: 0 },
  { name: "Tĩnh mạch chủ", short: "TM chủ", area: 8, p: 5, pulse: 0 },
];
const END = { p: 2, pulse: 0 }; // at the right atrium
export const CAP = 3;
export const ALL_SEEN = 2 ** VESSELS.length - 1;
export const FLOW = (REST.rate * REST.sv) / 60; // cm³/s, the same through every cross-section

const between = (list, x) => { // straight line through values at 0, 1, 2 …
  const i = Math.min(list.length - 2, Math.max(0, Math.floor(x)));
  return list[i] + (list[i + 1] - list[i]) * (x - i);
};
/** Everything the gauge reads at distance x (0..7, one unit per kind of vessel). */
export function river(x) {
  x = num(x, 0, VESSELS.length, 0);
  const stage = Math.min(VESSELS.length - 1, Math.floor(x));
  const c = num(x - 0.5, 0, VESSELS.length - 1, 0); // areas hold in the middle of each stretch and blend between
  const area = Math.exp(between(VESSELS.map(v => Math.log(v.area)), c));
  const mean = between([...VESSELS, END].map(v => v.p), x);
  const pulse = between([...VESSELS, END].map(v => v.pulse), x);
  return { stage, area, speed: (FLOW / area) * 10, mean, pulse, systolic: mean + (2 / 3) * pulse, diastolic: mean - pulse / 3 };
}
export const probeAt = s => (num(s.probe, 0, 100, 0) / 100) * VESSELS.length;
/** The stretch being measured: the raft has to be near its middle, not on the border between two. */
export const measuring = s => {
  const x = probeAt(s);
  const i = Math.min(VESSELS.length - 1, Math.floor(x));
  return Math.abs(x - i - 0.5) <= 0.4 ? i : -1;
};
export const seenCount = s => VESSELS.filter((_, i) => (s.seen >> i) & 1).length;
export const riverDone = s => s.seen === ALL_SEEN && s.whySlow === ANSWERS.whySlow;

/** Speed as text: enough digits that two different stretches never look equal. */
export const speedText = v => `${say(v, v < 1 ? 2 : v < 20 ? 1 : 0)} mm/giây`;
export function riverText(s) {
  if (s.guessSlow === "none" && !s.seen) return "Bè này có đồng hồ đo. Đoán trước: từ động mạch chủ về tĩnh mạch chủ, máu chảy chậm nhất ở đâu?";
  if (s.seen !== ALL_SEEN) {
    const left = VESSELS.length - seenCount(s);
    return `Kéo bè xuôi dòng để đo. Còn ${left} đoạn chưa đo. Để ý huyết áp và tốc độ đổi ra sao.`;
  }
  const v = i => speedText(river(i + 0.5).speed);
  if (s.whySlow === "area") return `Đúng! Ở mao mạch, cùng lượng máu chia ra tổng tiết diện lớn nhất nên chảy chậm nhất, ${v(CAP)}: đủ lâu để trao đổi khí.`;
  if (s.whySlow === "far") return `Không phải vì xa tim: tĩnh mạch chủ ở cuối đường mà máu lại nhanh hơn, ${v(6)}. Xem lại dòng “tổng tiết diện”.`;
  if (s.whySlow === "tiny") return "Một mao mạch thì bé, nhưng có hàng tỉ mao mạch. Cộng lại, đường đi rộng hơn hay hẹp hơn? Xem “tổng tiết diện”.";
  return `Đo xong! Huyết áp giảm dần suốt đường đi, còn tốc độ chậm nhất ở mao mạch (${v(CAP)}) rồi tăng lại. Vì sao?`;
}

// ---------- everything else ----------
/** Heart figures shown in the panel for whatever the learner is doing. */
export function vitals(s) {
  if (s.place === "day") return day(s);
  const h = heart(s);
  return { ...h, blood: BLOOD, ratio: 1 };
}

/** Clocks of the self-beating heart. */
export function step(s, dt) {
  const h = vitals(s);
  s.t = (num(s.t, 0, 1e9, 0) + dt) % h.period;
  s.flow = (num(s.flow, 0, 1, 0) + dt * 0.04 * h.output) % 1; // illustrative speed ∝ Q
  return s;
}

/** Untrusted state in, safe known keys out. */
export function sanitize(incoming, base = initialState()) {
  const src = incoming && typeof incoming === "object" ? incoming : {};
  const out = {};
  for (const [key, list] of Object.entries(ENUM)) out[key] = list.includes(src[key]) ? src[key] : base[key];
  for (const key of Object.keys(base)) if (typeof base[key] === "boolean") out[key] = typeof src[key] === "boolean" ? src[key] : base[key];
  const n = (key, lo, hi, whole = false) => {
    const v = num(src[key], lo, hi, base[key]);
    out[key] = whole ? Math.floor(v) : v;
  };
  n("organ", 0, ORGANS.length - 1, true);
  n("traceLen", 0, N, true);
  out.traceStart = out.traceLen ? HOME : -1; // a trip always starts there
  n("traceMistakes", 0, 1e6, true);
  n("rounds", 0, 1e6, true);
  if (out.traceLen === N) out.rounds = Math.max(1, out.rounds);
  const been = traced(out);
  if (out.rounds > 0 || been.includes(PA)) out.namedA = true;
  if (out.rounds > 0 || been.includes(PV)) out.namedB = true;
  out.pick = -1;
  // the heart in the hand: volumes must be possible for the phase it is in
  n("fill", ESV, PASSIVE + KICK);
  n("atr", ATR.min + KICK, ATR.max);
  n("streak", 0, 1e6, true);
  n("beats", 0, 1e6, true);
  n("pumped", 0, 1e9);
  n("lastStroke", 0, PASSIVE + KICK - ESV);
  // a beat that was under way is dropped, not finished: a restored state must not complete a mission by itself
  if (out.beat !== "rest") out.kicked = false;
  Object.assign(out, { beat: "rest", beatT: 0 });
  if (!out.kicked) out.fill = Math.min(out.fill, PASSIVE);
  if (out.guessBlood === "none") out.minute = false; // the minute only runs after that guess
  n("rate", RATE.min, RATE.max, true);
  out.rate = Math.min(out.rate, TOP_RATE[out.scene]);
  n("lumen", LUMEN.min, LUMEN.max);
  out.lumen = Math.round(out.lumen / LUMEN.step) * LUMEN.step;
  n("probe", 0, 100);
  n("seen", 0, ALL_SEEN, true);
  if (out.seen !== ALL_SEEN) out.whySlow = "none"; // that question comes only after everything has been measured
  n("t", 0, 60 / RATE.min);
  n("flow", 0, 1);
  return out;
}
