// A repair bench: one part between two crocodile clips, a 0–12 V supply, an ammeter in the lead and
// graph paper that collects the points (U; I). Volts, ohms, amperes, watts, kelvins.
//
// Leads, clips and the ammeter have no resistance worth counting, so the supply voltage is the voltage
// across the part. Swapping the clips turns the part round: U and I across the part both change sign
// (measured from its end 1 to its end 2), while the ammeter in the lead still reads the same way.

export const U_MAX = 12;
export const U_STEP = 0.5;

/** Ohm's law for a resistor. R belongs to the part: it is an input here, never a result of U. */
export const ohmCurrent = (U, R) => U / R;
/** P = U·I */
export const power = (U, I) => U * I;

// ---------- the filament lamp, a model ----------
// Tungsten: R grows as T^1.2. In a steady glow the electric power leaves as radiation, k·(T⁴ − T₀⁴).
// The rated point (12 V; 0.5 A) at 2700 K fixes both constants. Cold, the filament has 1/14 of its hot R.
export const LAMP = { U: 12, I: 0.5, T: 2700, T0: 300, a: 1.2 };
const LAMP_K = (LAMP.U * LAMP.I) / (LAMP.T ** 4 - LAMP.T0 ** 4);
export const lampR = T => (LAMP.U / LAMP.I) * (T / LAMP.T) ** LAMP.a;
export function lampTemp(U) {
  const u = Math.min(Math.abs(U), 2 * U_MAX);
  if (!(u > 0)) return LAMP.T0;
  let lo = LAMP.T0, hi = 2 * LAMP.T;
  for (let i = 0; i < 60; i++) {
    const T = (lo + hi) / 2;
    if ((u * u) / lampR(T) > LAMP_K * (T ** 4 - LAMP.T0 ** 4)) lo = T; else hi = T;
  }
  return (lo + hi) / 2;
}
export const lampCurrent = U => U / lampR(lampTemp(U));

// An indicator LED with its own series resistor (sold as "LED 12 V"): nothing below 2 V, nothing backwards.
export const LED = { U0: 2, r: 500 };
export const ledCurrent = U => Math.max(0, U - LED.U0) / LED.r;

// ---------- what lies in the shop ----------
export const OHMS = [10, 20, 30, 40, 60, 100, 220, 470, 1000, 2200]; // the resistor you may choose yourself
export const PAIRS = [[20, 60], [48, 24], [30, 80], [60, 40]]; // two resistors that lost their labels: [A, B]
export const BOXES = [ // mystery boxes: what is inside, and the four values offered as answers
  { R: 47, offer: [33, 47, 56, 82] },
  { R: 68, offer: [47, 56, 68, 82] },
  { R: 82, offer: [56, 68, 82, 100] },
  { R: 56, offer: [39, 47, 56, 68] },
];
// The incubator: either the voltage is given and the heating wire is chosen, or the other way round.
// `limit` is the rated current of the wire: above it, it burns through.
export const ORDERS = [
  { eggs: "trứng gà", U: 12, I: 0.4, limit: 0.6, wires: [15, 20, 30, 60], full: 0.6 },
  { eggs: "trứng vịt", R: 40, I: 0.2, limit: 0.25, wires: [40], full: 0.3 },
  { eggs: "trứng cút", U: 9, I: 0.15, limit: 0.25, wires: [30, 45, 60, 90], full: 0.3 },
  { eggs: "trứng ngỗng", R: 15, I: 0.3, limit: 0.4, wires: [15], full: 0.6 },
];
export const COARSE = 0.01; // A, the smallest division of the old ammeter used on the mystery box
export const NEED = { pair: 2, box: 3 }; // readings needed before the question comes

export const JOBS = [
  { id: 0, name: "Bàn thử tự do", owner: "", start: { part: "r1", voltage: 6 } },
  { id: 1, name: "Vặn gấp đôi", owner: "Quạt của bà Tư", start: { part: "r1", voltage: 4 }, from: 4, to: 8 },
  { id: 2, name: "Dòng điện có hao đi?", owner: "Rô-bốt của anh Khoa", start: { part: "r1", voltage: 6 } },
  { id: 3, name: "Hai điện trở mất nhãn", owner: "Đèn ông sao của cô Hạnh", start: { part: "a", voltage: 6 } },
  { id: 4, name: "Cứu ổ trứng", owner: "Máy ấp của bé Na", start: { part: "none", voltage: 12 } },
  { id: 5, name: "Hộp bí ẩn", owner: "Radio của ông Năm", start: { part: "box", voltage: 2 } },
  { id: 6, name: "Đèn có theo định luật Ohm?", owner: "Đèn bàn của chị Lan", start: { part: "lamp", voltage: 6 }, from: 6, to: 12 },
];
const FIXED = { r1: 20, r24: 24 };
export const PART_IDS = ["none", "r1", "r24", "res", "a", "b", "wire", "box", "lamp", "led"];
const MAX_NOTES = 200;

const pick = (list, n) => list[Math.min(list.length, Math.max(1, Math.round(n) || 1)) - 1];
export const pairOf = s => pick(PAIRS, s.pair);
export const boxOf = s => pick(BOXES, s.box);
export const orderOf = s => pick(ORDERS, s.order);

/** The constant resistance of a part, or null when it has none (lamp, LED, nothing). */
export function fixedR(s, p, r) {
  if (p === "a" || p === "b") return pairOf(s)[p === "a" ? 0 : 1];
  if (p === "box") return boxOf(s).R;
  if (p === "wire" || p === "res") return r > 0 ? r : null;
  return FIXED[p] ?? null;
}
/** Signed current through a part for a signed voltage across it. */
export function currentOf(s, p, u, r) {
  const R = fixedR(s, p, r);
  if (R) return ohmCurrent(u, R);
  return p === "lamp" ? lampCurrent(u) : p === "led" ? ledCurrent(u) : 0;
}
/** The value that tells two parts of the same id apart (heating wires, the resistor of your choice). */
export const variantR = s => (s.part === "wire" ? s.wire : s.part === "res" ? s.ohm : 0);

/** What the tray offers in the present job. */
export function tray(s) {
  switch (s.job) {
    case 1: case 2: return [{ p: "r1", r: 0 }];
    case 3: return [{ p: "a", r: 0 }, { p: "b", r: 0 }];
    case 4: return orderOf(s).wires.map(r => ({ p: "wire", r }));
    case 5: return [{ p: "box", r: 0 }];
    case 6: return [{ p: "lamp", r: 0 }, { p: "r24", r: 0 }];
    default: return [{ p: "r1", r: 0 }, { p: "res", r: s.ohm }, { p: "lamp", r: 0 }, { p: "led", r: 0 }];
  }
}
export const inTray = (s, p, r) => tray(s).some(t => t.p === p && t.r === r);

const FULLS = [0.006, 0.012, 0.03, 0.06, 0.12, 0.3, 0.6, 1.2]; // A, scales of the ammeter and of the paper
/** Full scale of the ammeter; the I axis of the paper uses the same one. */
export function fullScale(s) {
  if (s.job === 4) return orderOf(s).full;
  if (s.job === 5) return 0.3;
  if (s.job === 6) return 0.8;
  if (s.job) return 0.6;
  if (s.part === "led") return 0.03;
  const R = fixedR(s, s.part, variantR(s));
  return R ? FULLS.find(f => f >= U_MAX / R - 1e-12) : 0.6;
}

/** Everything the bench shows now, from one place. `lifted` = a clip is off the part. */
export function live(s, lifted = false) {
  const U = s.voltage;
  const powered = s.job !== 4 || s.on;
  const open = s.part === "none" || lifted || s.burnt || !powered;
  const u = open ? 0 : s.flip && U ? -U : U; // no "−0"
  const i = open ? 0 : currentOf(s, s.part, u, variantR(s));
  return { open, powered, u, i, R: i ? u / i : null, P: power(u, i), T: s.part === "lamp" ? lampTemp(u) : null };
}
/** How fast the drawn electrons drift, in dot spacings per second: proportional to the current. */
export const FLOW = 3;
export const drift = (i, full) => FLOW * Math.min(1.5, Math.abs(i) / full);

// ---------- readings ----------
/** What the learner can read off the ammeter: the old one of job 5 shows whole divisions only. */
export const readI = (s, i) => (s.job === 5 ? Math.round(i / COARSE) * COARSE : i);
/** With a reading rounded to one division, R lies between these two values. */
export const rangeOfR = (u, read, step = COARSE) => [Math.abs(u) / (Math.abs(read) + step / 2), Math.abs(u) / (Math.abs(read) - step / 2)];

export function reading(s, n) {
  const i = currentOf(s, n.p, n.u, n.r);
  const read = readI(s, i);
  return { ...n, i, read, R: read ? n.u / read : null };
}
export const readings = s => s.notes.map(n => reading(s, n));
/** Mean of U/I over the readings that have one. */
export function meanR(s) {
  const rs = readings(s).map(q => q.R).filter(R => R !== null);
  return rs.length ? rs.reduce((a, b) => a + b, 0) / rs.length : null;
}
/** The pen marks the present point. Returns the new note, or null (open circuit, or already there). */
export function note(s) {
  if (live(s).open) return null;
  const n = { p: s.part, u: s.flip && s.voltage ? -s.voltage : s.voltage, r: variantR(s) };
  if (s.notes.some(o => o.p === n.p && o.u === n.u && o.r === n.r)) return null;
  s.notes = [...s.notes, n].slice(-MAX_NOTES);
  return n;
}
/** Different voltages above zero at which part p has been measured. */
export const levels = (s, p) => new Set(s.notes.filter(n => n.p === p && n.u !== 0).map(n => Math.abs(n.u))).size;

// ---------- the jobs ----------
const cleanJob = job => ({
  job, part: JOBS[job].start.part, voltage: JOBS[job].start.voltage, flip: false, side: job === 2 ? "before" : "after",
  guess: "none", answer: "none", seen: false, solved: false, notes: [], on: false, burnt: false, last: "none",
});
export function startJob(s, job) {
  const id = JOBS[job] ? job : 0;
  Object.assign(s, cleanJob(id));
  if (id === 4) {
    const o = orderOf(s);
    s.voltage = o.U ?? 6;
    s.wire = o.wires[0];
    s.part = o.R ? "wire" : "none";
  }
  note(s);
  return s;
}
export const initialState = () => startJob({ pair: 1, order: 1, box: 1, ohm: 100, wire: 15, curve: false, won: [] }, 1);

/** Has the experiment shown what the guess was about? */
export function evidence(s) {
  const at = u => s.notes.some(n => Math.abs(n.u) === u && n.p === JOBS[s.job].start.part);
  switch (s.job) {
    case 1: case 6: return at(JOBS[s.job].from) && at(JOBS[s.job].to);
    case 2: return s.side === "after" && s.voltage > 0 && s.part === "r1";
    case 3: return levels(s, "a") >= NEED.pair && levels(s, "b") >= NEED.pair;
    case 5: return levels(s, "box") >= NEED.box;
    default: return false;
  }
}
/** guess → do → answer → done; free play and the incubator only know "do" and "done". */
export function phase(s) {
  if (s.solved) return "done";
  if (s.seen) return "answer";
  return [1, 2, 5, 6].includes(s.job) && s.guess === "none" ? "guess" : "do";
}
export const RIGHT_GUESS = { 1: "double", 2: "same", 5: "high", 6: "less" };
export const rightAnswer = s =>
  ({ 1: "same", 2: "same", 3: pairOf(s)[0] > pairOf(s)[1] ? "a" : "b", 5: String(boxOf(s).R), 6: "up" })[s.job] ?? "none";

const GUESSES = {
  1: [["double", "Tăng gấp đôi"], ["same", "Không đổi"], ["half", "Còn một nửa"]],
  2: [["less", "Nhỏ hơn"], ["same", "Vẫn như cũ"], ["more", "Lớn hơn"]],
  5: [["low", "U nhỏ, cỡ 2 V"], ["any", "U nào cũng vậy"], ["high", "U lớn, cỡ 12 V"]],
  6: [["double", "Tăng gấp đôi"], ["less", "Tăng ít hơn"], ["more", "Tăng nhiều hơn"]],
};
const ANSWERS = {
  1: [["double", "R gấp đôi"], ["same", "R không đổi"], ["half", "R còn một nửa"]],
  2: GUESSES[2],
  3: [["a", "A lớn hơn"], ["b", "B lớn hơn"], ["equal", "Bằng nhau"]],
  6: [["up", "U : I tăng"], ["same", "U : I không đổi"], ["down", "U : I giảm"]],
};
const asOptions = list => (list ?? []).map(([value, label]) => ({ value, label }));
export const guessOptions = s => asOptions(GUESSES[s.job]);
export const answerOptions = s => (s.job === 5 ? boxOf(s).offer.map(R => ({ value: String(R), label: `${num(R)} Ω` })) : asOptions(ANSWERS[s.job]));
/** The choices waiting for the learner now. In job 2 there is nothing to compare without a current. */
export function options(s) {
  if (s.job === 2 && !live(s).i) return [];
  return phase(s) === "guess" ? guessOptions(s) : phase(s) === "answer" ? answerOptions(s) : [];
}
/** U : I of a part stays covered until the question about it is settled. */
export const hidesR = (s, p = s.part) => !s.solved && ({ 1: ["r1"], 3: ["a", "b"], 6: ["lamp"] })[s.job]?.includes(p) === true;

const win = s => { s.solved = true; if (!s.won.includes(s.job)) s.won = [...s.won, s.job].sort(); };

/** Judge the bench after a change. Returns what has just become true: seen, hit (guess was right), solved. */
export function advance(s) {
  const out = { seen: false, hit: false, solved: false };
  if (s.solved || s.seen || !evidence(s)) return out;
  s.seen = out.seen = true;
  if (s.job !== 5) out.hit = s.guess === RIGHT_GUESS[s.job];
  if (s.job === 2 && s.guess !== "none") { win(s); out.solved = true; }
  return out;
}
/** Take one of `options(s)`. Returns null if it is not on offer. */
export function choose(s, value) {
  const now = phase(s);
  if (!options(s).some(o => o.value === value)) return null;
  if (now === "guess") { s.guess = value; return { kind: "guess", correct: false, solved: false, hit: false }; }
  s.answer = value;
  const correct = value === rightAnswer(s);
  if (correct) win(s);
  return { kind: "answer", correct, solved: correct, hit: correct && s.job === 5 && s.guess === RIGHT_GUESS[5] };
}

/** The incubator, switched on: what the present voltage and wire would do. */
export function trial(s) {
  const o = orderOf(s);
  const I = s.part === "wire" ? ohmCurrent(s.voltage, s.wire) : 0;
  const off = I - o.I;
  return { I, need: o.I, limit: o.limit, outcome: I > o.limit + 1e-9 ? "burnt" : off > 1e-9 ? "hot" : off < -1e-9 ? "cold" : "right" };
}
export const canSwitch = s => s.job === 4 && s.part === "wire" && !s.burnt && !s.on && !s.solved;
/** The end of a try: the wire burns, the machine cuts out, or the eggs hatch. Returns the trial. */
export function finishTrial(s) {
  const t = trial(s);
  s.on = true;
  note(s);
  s.last = t.outcome;
  s.on = t.outcome === "right";
  s.burnt = t.outcome === "burnt";
  if (s.on) win(s);
  return t;
}

// ---------- the learner's hands ----------
/** In the incubator job with a given voltage the knob is taped down; a hatched nest is left alone. */
export const knobLocked = s => s.job === 4 && (!!orderOf(s).U || s.on || s.solved);
export const traySealed = s => s.job === 4 && (s.on || s.solved);
export function setVoltage(s, u) {
  if (knobLocked(s) || !Number.isFinite(u)) return false;
  const v = Math.min(U_MAX, Math.max(0, Math.round(u / U_STEP) * U_STEP));
  if (v === s.voltage) return false;
  s.voltage = v;
  if (s.job === 4) s.last = "none";
  return true;
}
/** Clip a part from the tray in ("none" takes it out). A burnt wire is replaced by a fresh one. */
export function clip(s, p, r = 0) {
  if (traySealed(s)) return false;
  if (p !== "none" && !inTray(s, p, r)) return false;
  if (p === s.part && r === variantR(s) && !s.burnt) return false;
  s.part = p;
  if (p === "wire") s.wire = r;
  s.burnt = false;
  if (s.job === 4) s.last = "none";
  return true;
}
export function swapClips(s) {
  s.flip = !s.flip;
  return true;
}
export function moveMeter(s, side) {
  if (!["before", "after"].includes(side) || side === s.side) return false;
  s.side = side;
  return true;
}
export function setOhm(s, R) {
  if (!OHMS.includes(R)) return false;
  s.ohm = R;
  return true;
}
/** Fresh paper; the question already asked stays asked. */
export function tearPaper(s) {
  s.notes = [];
}
export const hasVariant = s => [3, 4, 5].includes(s.job);
export function nextVariant(s) {
  if (s.job === 3) s.pair = (s.pair % PAIRS.length) + 1;
  if (s.job === 4) s.order = (s.order % ORDERS.length) + 1;
  if (s.job === 5) s.box = (s.box % BOXES.length) + 1;
  return startJob(s, s.job);
}

// ---------- words and numbers ----------
/** Vietnamese number: decimal comma, at most `digits` decimals. */
export function num(n, digits = 2) {
  if (!Number.isFinite(n)) return "–";
  if (Math.abs(n) < 0.5 * 10 ** -digits) n = 0;
  return n.toLocaleString("vi-VN", { maximumFractionDigits: digits }).replace("-", "−");
}
const isRound = (n, digits) => Math.abs(n * 10 ** digits - Math.round(n * 10 ** digits)) < 1e-6;
/** A current as printed: mA on the fine scales, A otherwise. `eq` is "=" only if nothing was rounded away. */
export function amps(i, full = 0.6) {
  const milli = full <= 0.12;
  const digits = !milli ? 3 : full <= 0.012 ? 2 : 1;
  const v = milli ? i * 1000 : i;
  const unit = milli ? "mA" : "A";
  return { v, unit, value: num(v, digits), text: `${num(v, digits)} ${unit}`, eq: isRound(v, digits) ? "=" : "≈" };
}
export function ohms(R) {
  if (R === null || !Number.isFinite(R)) return { text: "–", eq: "=" };
  const kilo = Math.abs(R) >= 1000;
  const v = kilo ? R / 1000 : R;
  const digits = kilo ? 2 : 1;
  return { text: `${num(v, digits)} ${kilo ? "kΩ" : "Ω"}`, eq: isRound(v, digits) ? "=" : "≈" };
}
/** "4 V : 0,2 A = 20 Ω", with ≈ as soon as a printed number is rounded. */
export function division(u, i, full = 0.6) {
  const a = amps(Math.abs(i), full);
  const R = ohms(Math.abs(u / i));
  return `${num(Math.abs(u))} V : ${a.text} ${a.eq === "=" && R.eq === "=" ? "=" : "≈"} ${R.text}`;
}

export function partName(s, p = s.part, r = variantR(s)) {
  const R = ohms(fixedR(s, p, r)).text;
  switch (p) {
    case "r1": return hidesR(s, p) ? "Điện trở R₁" : `Điện trở ${R}`;
    case "r24": case "res": return `Điện trở ${R}`;
    case "a": return hidesR(s, p) ? "Điện trở A" : `A: ${R}`;
    case "b": return hidesR(s, p) ? "Điện trở B" : `B: ${R}`;
    case "wire": return `Dây nóng ${R}`;
    case "box": return s.solved ? `Hộp: ${R}` : "Hộp bí ẩn";
    case "lamp": return "Đèn sợi đốt";
    case "led": return "LED 12 V";
    default: return "Chưa kẹp gì";
  }
}

const A = (s, u, p = s.part) => amps(Math.abs(readI(s, currentOf(s, p, u, 0))), fullScale(s)).text;
const lower = t => t.charAt(0).toLowerCase() + t.slice(1);
const label = (list, value) => list.find(o => o.value === value)?.label ?? "";

/** What the job sheet says now: { text, tone: ask | do | good | warn }. */
export function say(s) {
  const now = phase(s);
  const job = JOBS[s.job];
  const guessed = s.guess !== "none";
  const hit = s.guess === RIGHT_GUESS[s.job];
  const verdict = !guessed ? "" : hit ? "Em đoán đúng! " : "Khác với em đoán: ";
  if (s.job === 1 || s.job === 6) {
    const [u1, u2] = [job.from, job.to];
    const [i1, i2] = [currentOf(s, job.start.part, u1, 0), currentOf(s, job.start.part, u2, 0)];
    const both = `${num(u1)} V cho ${A(s, u1, job.start.part)}, ${num(u2)} V cho ${A(s, u2, job.start.part)}`;
    const sums = `${division(u1, i1)}; ${division(u2, i2)}`;
    const lamp = s.job === 6;
    if (now === "guess") return { tone: "ask", text: `${lamp ? "Đèn sợi đốt: " : ""}${num(u1)} V cho ${A(s, u1, job.start.part)}. Nếu vặn lên ${num(u2)} V, gấp đôi, thì cường độ dòng điện I thế nào?` };
    if (now === "do") return { tone: "do", text: `Em đoán: ${lower(label(guessOptions(s), s.guess))}. ${s.part === job.start.part ? "" : `Kẹp lại ${lamp ? "đèn" : "điện trở"}. `}Xoay núm tới ${num(u2)} V rồi thả tay để bút chấm điểm.` };
    if (now === "answer" && s.answer !== "none") return { tone: "warn", text: `Tính thử xem: ${sums}. Vậy ${lamp ? "U : I" : "R"} thế nào? Chọn lại nhé.` };
    if (now === "answer") return lamp
      ? { tone: "ask", text: `${verdict}${both}, chỉ gấp ${num(i2 / i1)} lần. Vậy điện trở U : I của đèn thay đổi thế nào?` }
      : { tone: "ask", text: `${verdict}${both}. Còn điện trở R của nó có đổi theo không?` };
    return lamp
      ? { tone: "good", text: `Sợi đốt nóng lên nên điện trở tăng: ${sums}. Đường cong đi, đèn không theo định luật Ohm như điện trở.` }
      : { tone: "good", text: `U tăng bao nhiêu lần thì I tăng bấy nhiêu lần, còn U : I vẫn là ${ohms(i1 && u1 / i1).text}. R là của điện trở, vặn U không đổi được R.` };
  }
  if (s.job === 2) {
    const I = amps(Math.abs(live(s).i)).text;
    if (now === "done") return { tone: "good", text: `${verdict}${guessed && !hit ? "trước" : "Trước"} và sau điện trở, I bằng nhau. Bao nhiêu electron vào thì bấy nhiêu electron ra. Điện trở chỉ lấy năng lượng để nóng lên.` };
    if (s.part === "none") return { tone: "do", text: "Kẹp điện trở vào lại đã nhé: mạch hở thì không có dòng điện." };
    if (!s.voltage) return { tone: "do", text: "U = 0 V thì không có dòng điện để đo. Xoay núm lên đã nhé." };
    if (now === "guess") return { tone: "ask", text: `Anh Khoa bảo điện trở “ăn” bớt dòng điện. Ampe kế ở trước điện trở chỉ ${I}. Dời ra sau thì số chỉ thế nào?` };
    if (now === "do") return { tone: "do", text: `Em đoán: ${lower(label(guessOptions(s), s.guess))}. Kéo ampe kế sang chỗ trống ở dây bên kia để kiểm tra.` };
    if (s.answer !== "none") return { tone: "warn", text: "Kéo ampe kế qua lại hai bên và đọc số chỉ lần nữa. Số ở sau so với ở trước thế nào?" };
    return { tone: "ask", text: `Ampe kế đang ở sau điện trở và chỉ ${I}. So với khi ở trước thì số chỉ thế nào?` };
  }
  if (s.job === 3) {
    const [Ra, Rb] = pairOf(s);
    const [steep, flat] = Ra < Rb ? ["A", "B"] : ["B", "A"];
    if (now === "do") {
      const left = [["A", levels(s, "a")], ["B", levels(s, "b")]].map(([n, k]) => `${n} ${Math.min(k, NEED.pair)}/${NEED.pair}`).join(", ");
      return { tone: "do", text: `Kẹp lần lượt A và B, xoay núm để mỗi cái có ${NEED.pair} điểm đo khác 0 V (${left}). Rồi so hai đường trên giấy.` };
    }
    if (now === "answer" && s.answer === "equal") return { tone: "warn", text: `Hai đường tách nhau: cùng 6 V mà A cho ${A(s, 6, "a")}, B cho ${A(s, 6, "b")}. Vậy R không thể bằng nhau. Chọn lại nhé.` };
    if (now === "answer" && s.answer !== "none") return { tone: "warn", text: `Đường ${steep} dốc hơn: cùng 6 V, ${steep} cho ${A(s, 6, steep.toLowerCase())}, ${flat} chỉ cho ${A(s, 6, flat.toLowerCase())}. Cái nào cản dòng điện mạnh hơn?` };
    if (now === "answer") return { tone: "ask", text: `Đường ${steep} dốc hơn đường ${flat}. Vậy cái nào có điện trở LỚN hơn?` };
    return { tone: "good", text: `Đúng rồi: A là ${ohms(Ra).text}, B là ${ohms(Rb).text}. Đường càng dốc thì điện trở càng NHỎ, vì cùng một U mà dòng điện qua được nhiều hơn.` };
  }
  if (s.job === 4) {
    const o = orderOf(s), t = trial(s);
    const [I, need, limit] = [t.I, t.need, t.limit].map(i => amps(i).text);
    if (now === "done") return { tone: "good", text: `${num(s.voltage)} V : ${ohms(s.wire).text} = ${I}, đúng số cần. Ổ trứng đủ ấm và nở rồi!` };
    if (s.on) return { tone: "do", text: `Đang chạy thử với I = U : R = ${num(s.voltage)} V : ${ohms(s.wire).text}…` };
    if (s.last === "burnt") return { tone: "warn", text: `${num(s.voltage)} V : ${ohms(s.wire).text} ${amps(t.I).eq} ${I}, quá mức ${limit} nên dây đứt. Trứng vẫn an toàn. Kẹp một cuộn mới vào nhé.` };
    if (s.burnt) return { tone: "do", text: "Dây đã đứt, mạch hở nên không còn dòng điện. Kẹp một cuộn mới vào rồi bật lại." };
    if (s.last === "hot") return { tone: "warn", text: `Dòng ${I} lớn hơn ${need}: nóng quá, máy đã tự ngắt. Muốn I nhỏ đi thì ${o.U ? "chọn R lớn hơn" : "vặn U nhỏ đi"}.` };
    if (s.last === "cold") return { tone: "warn", text: `${t.I ? `Dòng ${I} nhỏ hơn ${need}` : "U = 0 V nên không có dòng điện"}: trứng còn lạnh. Muốn I lớn lên thì ${o.U ? "chọn R nhỏ hơn" : "vặn U lớn lên"}.` };
    return o.U
      ? { tone: "ask", text: `Máy ấp ${o.eggs} chạy ${num(o.U)} V, cần đúng ${need}. Tính xem kẹp cuộn dây nào, rồi bật điện. Quá ${limit} là dây đứt.` }
      : { tone: "ask", text: `Máy ấp ${o.eggs} có dây nóng ${ohms(o.R).text}, cần đúng ${need}. Tính xem vặn U bao nhiêu, rồi bật điện. Quá ${limit} là dây đứt.` };
  }
  if (s.job === 5) {
    const mean = ohms(meanR(s));
    if (now === "guess") return { tone: "ask", text: `Ampe kế cũ chỉ đọc được tới ${num(COARSE)} A nên số đo có sai số. Đo ở U nào thì tính R sát hơn?` };
    if (now === "do") return { tone: "do", text: `${s.part === "box" ? "" : "Kẹp hộp vào lại. "}Xoay núm rồi thả tay để ghi số đo. Cần ${NEED.box} mức U khác nhau, đang có ${levels(s, "box")}.` };
    if (now === "answer" && s.answer !== "none") return { tone: "warn", text: against(s, Number(s.answer)) };
    if (now === "answer") return { tone: "ask", text: meanR(s) === null ? "Giấy mới còn trống. Xoay núm đo lại vài mức U, rồi chọn điện trở trong hộp." : `Trung bình các giá trị U : I là khoảng ${mean.text}. Trong hộp là điện trở nào?` };
    return { tone: "good", text: `Mở hộp: đúng là ${ohms(boxOf(s).R).text}! ${guessed ? (hit ? "Em cũng đoán đúng: đo" : "Còn chỗ em đoán: nên đo") : "Nên đo"} ở U lớn, vì I lớn thì sai số khi đọc chiếm phần nhỏ hơn.` };
  }
  const q = live(s);
  if (s.part === "none") return { tone: "do", text: "Kéo một linh kiện trong khay vào giữa hai kẹp cá sấu." };
  if (s.part === "led") return { tone: "do", text: s.flip ? "LED chỉ cho dòng điện đi một chiều, chiều này bị chặn. Đổi chỗ hai kẹp để LED sáng." : q.i ? `LED sáng, I = ${amps(q.i, fullScale(s)).text}. U : I của LED thay đổi theo U nên LED không theo định luật Ohm.` : `LED này cần U lớn hơn ${num(LED.U0)} V mới cho dòng điện đi qua.` };
  if (!s.voltage) return { tone: "do", text: "U = 0 V thì I = 0. Xoay núm, rồi so các đường trên giấy. Kéo một kẹp sang đầu kia để đảo chiều." };
  if (s.part === "lamp") return { tone: "do", text: `Đèn sợi đốt: ${division(q.u, q.i, fullScale(s))}. U càng lớn, sợi đốt càng nóng thì điện trở càng lớn.` };
  return { tone: "do", text: `${division(q.u, q.i, fullScale(s))}. Vặn U tới đâu thì U : I vẫn không đổi.` };
}

/** Why a wrong value cannot be what is in the mystery box, argued from the learner's own readings. */
export function against(s, R) {
  const seen = readings(s).filter(q => q.u && readI(s, Math.abs(q.u) / R).toFixed(2) !== Math.abs(q.read).toFixed(2)).sort((a, b) => Math.abs(b.u) - Math.abs(a.u))[0];
  if (!seen) return `Với các số đo đang có thì ${num(R)} Ω cũng khớp nên chưa chắc được. Đo thêm ở U lớn rồi chọn lại nhé.`;
  return `Nếu là ${num(R)} Ω thì ở ${num(Math.abs(seen.u))} V kim phải chỉ ${num(readI(s, Math.abs(seen.u) / R))} A, còn em đọc được ${num(Math.abs(seen.read))} A. Chọn lại nhé.`;
}

/** A short remark next to the part, true of the present moment. */
export function aside(s, lifted = false) {
  if (s.part === "none") return "Kẹp linh kiện vào đây";
  if (lifted) return "Mạch hở: I = 0";
  if (s.burnt) return "Dây đứt: I = 0";
  if (s.job === 4 && !s.on) return "Chưa bật điện";
  if (!s.voltage) return "U = 0 thì I = 0";
  if (s.flip) return s.part === "led" ? "LED chặn chiều này" : "Đảo chiều, I vẫn lớn như cũ";
  return "";
}

// ---------- state from outside ----------
const flag = (v, base) => (typeof v === "boolean" ? v : base);
const index = (v, list, base) => (Number.isInteger(v) && v >= 1 && v <= list.length ? v : base);
/** Host state is untrusted: keep only what a learner could have reached. */
export function sanitize(incoming, base = initialState()) {
  const q = incoming && typeof incoming === "object" ? incoming : {};
  const s = {
    pair: index(q.pair, PAIRS, base.pair), order: index(q.order, ORDERS, base.order), box: index(q.box, BOXES, base.box),
    ohm: OHMS.includes(q.ohm) ? q.ohm : base.ohm, wire: ORDERS.some(o => o.wires.includes(q.wire)) ? q.wire : base.wire, curve: flag(q.curve, base.curve),
    won: Array.isArray(q.won) ? [...new Set(q.won.filter(n => Number.isInteger(n) && n >= 1 && n < JOBS.length))].sort() : [],
  };
  startJob(s, Number.isInteger(q.job) && JOBS[q.job] ? q.job : base.job);
  const o = orderOf(s);
  if (s.job === 4 && o.wires.includes(q.wire)) s.wire = q.wire;
  if (q.part === "none" || tray(s).some(t => t.p === q.part)) s.part = q.part;
  if (typeof q.voltage === "number") setVoltage(s, q.voltage);
  s.flip = flag(q.flip, false);
  if (q.side === "before" || q.side === "after") s.side = q.side;
  if (guessOptions(s).some(g => g.value === q.guess)) s.guess = q.guess;
  s.seen = [1, 2, 3, 5, 6].includes(s.job) && q.seen === true;
  if (s.seen && answerOptions(s).some(a => a.value === q.answer)) s.answer = q.answer;
  if (Array.isArray(q.notes)) {
    s.notes = [];
    for (const n of q.notes.slice(-MAX_NOTES)) {
      if (!n || typeof n !== "object" || !PART_IDS.includes(n.p) || n.p === "none") continue;
      if (typeof n.u !== "number" || !(Math.abs(n.u) <= U_MAX) || n.u % U_STEP !== 0) continue;
      const r = n.p === "res" ? (OHMS.includes(n.r) ? n.r : null) : n.p === "wire" ? (o.wires.includes(n.r) ? n.r : null) : 0;
      if (r === null || !(n.p === "res" ? s.job === 0 : inTray(s, n.p, r))) continue;
      const u = n.u || 0;
      if (!s.notes.some(k => k.p === n.p && k.u === u && k.r === r)) s.notes.push({ p: n.p, u, r });
    }
  }
  if (s.job === 4) {
    const t = trial(s).outcome;
    if (q.solved === true && t === "right") { win(s); s.on = true; s.last = "right"; }
    else if (s.part === "wire") {
      s.burnt = q.burnt === true;
      if (q.last === t && (s.burnt ? t === "burnt" : t === "hot" || t === "cold")) s.last = t;
    }
  } else if (q.solved === true && s.job) {
    s.solved = s.seen = true;
    if (!s.won.includes(s.job)) s.won = [...s.won, s.job].sort();
    if (s.job !== 2 || s.guess === "none") s.answer = rightAnswer(s);
  } else if (s.answer === rightAnswer(s)) s.answer = "none";
  return s;
}
