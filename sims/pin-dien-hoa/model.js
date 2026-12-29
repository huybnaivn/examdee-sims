// Galvanic cells for a storm-bound island: the two halves of a redox reaction are kept in two beakers, so the
// electrons have to walk through the learner's wire (Hóa học 12).
//
// Each half-cell is a metal strip in a 1 M solution of its own ions; a KNO₃ salt bridge joins the beakers.
// The metal with the more negative standard electrode potential is the anode (oxidised, negative pole), the
// other is the cathode (positive pole, its ions are reduced):  E°pin = E°cathode − E°anode ≥ 0.
// Internal resistance and concentration changes are neglected for these cells: I = E°pin / R, and after t
// seconds n(e) = I·t/F, so a strip changes by m = A·I·t/(z·F).
// The lemon cells are the exception: their internal resistance is what limits the current, so it is modelled.
//
// Units: E in V, R in Ω, t in s, I in A, charge in C, masses in g, temperature in °C.

export const F = 96485; // C/mol

// Standard electrode potentials at 25 °C (V), one consistent set as printed in the 2018-programme tables:
// Mg −2,356; Zn −0,763; Fe −0,440; Ni −0,257; Cu +0,340; Ag +0,799. Molar masses are school values.
export const METALS = [
  { id: "Mg", name: "magnesium", vi: "", E: -2.356, z: 2, M: 24, ion: "Mg²⁺", salt: "MgSO₄" }, // reacts with water: never on the bench
  { id: "Zn", name: "zinc", vi: "kẽm", E: -0.763, z: 2, M: 65, ion: "Zn²⁺", salt: "ZnSO₄" },
  { id: "Fe", name: "iron", vi: "sắt", E: -0.44, z: 2, M: 56, ion: "Fe²⁺", salt: "FeSO₄" },
  { id: "Cu", name: "copper", vi: "đồng", E: 0.34, z: 2, M: 64, ion: "Cu²⁺", salt: "CuSO₄" },
  { id: "Ag", name: "silver", vi: "bạc", E: 0.799, z: 1, M: 108, ion: "Ag⁺", salt: "AgNO₃" },
  { id: "Ni", name: "nickel", vi: "", E: -0.257, z: 2, M: 59, ion: "Ni²⁺", salt: "NiSO₄" },
];
export const BENCH = ["Zn", "Fe", "Ni", "Cu", "Ag"]; // on the bench, from the lowest E° up
export const metal = id => METALS.find(m => m.id === id) ?? METALS[1];
export const metalIndex = id => METALS.indexOf(metal(id));
export const clamp = (v, lo, hi) => Math.min(hi, Math.max(lo, v));

// ---------- the science ----------
/** Roles and emf. With identical electrodes there is no anode or cathode and E = 0. */
export function cell(s) {
  const L = metal(s.left), R = metal(s.right);
  const same = L.id === R.id, leftIsAnode = L.E <= R.E;
  const anode = leftIsAnode ? L : R, cathode = leftIsAnode ? R : L;
  const emf = same ? 0 : cathode.E - anode.E;
  return { anode, cathode, emf, same, anodeSide: leftIsAnode ? "left" : "right", current: emf / Math.max(1e-9, s.R) };
}
const e = z => (z === 1 ? "e" : `${z}e`);
const k = n => (n === 1 ? "" : `${n}`);
export const anodeHalf = m => `${m.id} → ${m.ion} + ${e(m.z)}`;
export const cathodeHalf = m => `${m.ion} + ${e(m.z)} → ${m.id}`;
const gcd = (a, b) => (b ? gcd(b, a % b) : a);
/** Overall reaction balanced on electrons, e.g. "Zn + 2Ag⁺ → Zn²⁺ + 2Ag". */
export function overall(a, c) {
  const l = (a.z * c.z) / gcd(a.z, c.z), na = l / a.z, nc = l / c.z;
  return `${k(na)}${a.id} + ${k(nc)}${c.ion} → ${k(na)}${a.ion} + ${k(nc)}${c.id}`;
}
/** What has happened after t seconds of current. */
export function run(s, t) {
  const c = cell(s), time = clamp(Number.isFinite(t) ? t : 0, 0, 1e6);
  const q = c.current * time, ne = q / F;
  return { ...c, q, ne, anodeLoss: c.same ? 0 : (ne / c.anode.z) * c.anode.M, cathodeGain: c.same ? 0 : (ne / c.cathode.z) * c.cathode.M };
}
/** Particles that take part when two electrons go over the wire: one beat of the animation. */
export function beat(a, c) {
  return { electrons: 2, anodeIons: 2 / a.z, cathodeIons: 2 / c.z, nitrate: 2, potassium: 2 };
}
/** Net charge (in e) of the anode and cathode beakers after n beats; the bridge feeds NO₃⁻ to one and K⁺ to the other. */
export function charges(a, c, n, bridged) {
  const b = beat(a, c);
  return { anode: n * (b.anodeIons * a.z - (bridged ? b.nitrate : 0)), cathode: n * ((bridged ? b.potassium : 0) - b.cathodeIons * c.z) };
}

// Job 1: excess zinc in 100 mL of 0,2 M CuSO₄; the heat stays in the water.
export const DIP = { volume: 100, conc: 0.2, dH: -218.7, t0: 25 }; // mL, mol/L, kJ/mol from ΔfH°(Zn²⁺) − ΔfH°(Cu²⁺) = −153,9 − 64,8, °C
export function dip(x) {
  const n = (DIP.volume / 1000) * DIP.conc * clamp(x, 0, 1);
  return { n, T: DIP.t0 + (-DIP.dH * 1000 * n) / (DIP.volume * 4.18), zinc: n * 65, copper: n * 64, blue: 1 - clamp(x, 0, 1) };
}

// Job 5: illustrative numbers for zinc and copper in a lemon, and for a red LED.
export const LEMON = { emf: 0.95, r: 1000, max: 4 }; // V, Ω
export const LED = 1.7; // V
export function led(n, nail = "Zn") {
  const emf = nail === "Zn" ? n * LEMON.emf : 0;
  const mA = (Math.max(0, emf - LED) / (n * LEMON.r)) * 1000;
  return { emf, mA, lit: mA > 0 };
}

export const NIGHT = 8, STRIP = 20, RADIO = 1.5; // h, g, V

// ---------- words ----------
/** Vietnamese number with a fixed number of decimals and a real minus sign. */
export const vn = (x, d = 2) => { const t = Math.abs(x).toFixed(d); return (x < 0 && Number(t) ? "−" : "") + t.replace(".", ","); };
export const signed = (x, d = 3) => (x > 0 ? "+" : "") + vn(x, d);
const par = x => (x < 0 ? `(${vn(x, 3)})` : vn(x, 3));
export const emfWords = c => `E°pin = ${vn(c.cathode.E, 3)} − ${par(c.anode.E)} = ${vn(c.emf, 3)} V`;
export const both = m => (m.vi ? `${m.name} (${m.vi})` : m.name);
const cap = t => t[0].toUpperCase() + t.slice(1);

export const JOBS = {
  dip: { tab: "Nhúng thẳng", last: 4 },
  bridge: { tab: "Còn thiếu gì?", last: 4 },
  pole: { tab: "Cực nào âm?", last: 3 },
  radio: { tab: "Gọi thuyền", last: 2 },
  lemon: { tab: "Đèn chanh", last: 4 },
  weigh: { tab: "Ai gầy đi?", last: 6 },
  free: { tab: "Tự lắp", last: 0 },
};
export const JOB_IDS = Object.keys(JOBS);
export const jobNumber = id => JOB_IDS.indexOf(id) + 1;

/** Questions of a job: at which step they are asked, what can be answered, which answer is right. */
export const QUESTIONS = {
  dip1: { step: 0, right: "heat", options: [["on", "Đèn sáng"], ["heat", "Đèn tối, cốc ấm lên"], ["none", "Chẳng có gì xảy ra"]] },
  dip2: { step: 3, right: "split", options: [["more", "Thêm zinc"], ["stir", "Khuấy thật mạnh"], ["split", "Tách Zn và Cu²⁺ ra hai cốc"]] },
  bridge1: { step: 0, right: "salt", options: [["wire", "Dây copper"], ["glass", "Que thủy tinh"], ["salt", "Cầu muối KNO₃"]] },
  bridge2: { step: 2, right: "toCu", options: [["e", "Electron"], ["toZn", "K⁺ về zinc, NO₃⁻ về copper"], ["toCu", "K⁺ về copper, NO₃⁻ về zinc"]] },
  pole1: { step: 0, right: "Zn", options: [["Cu", "Cắm cờ − lên copper"], ["Zn", "Cắm cờ − lên zinc"]] },
  pole2: { step: 2, right: "Cu-", options: [["Cu-", "Thanh copper, cực âm"], ["Cu+", "Thanh copper, cực dương"], ["Ag+", "Thanh silver, cực dương"]] },
  radio1: { step: 0, right: "swap", options: [["big", "Dùng thanh to hơn"], ["full", "Rót đầy cốc hơn"], ["swap", "Đổi cặp kim loại"]] },
  lemon1: { step: 0, right: "2", options: [["1", "1 quả"], ["2", "2 quả"], ["3", "3 quả"]] },
  lemon2: { step: 2, right: "zinc", options: [["juice", "Nước chanh chứa sẵn điện"], ["zinc", "Phản ứng làm zinc tan ra"], ["copper", "Lá copper tan ra"]] },
  weigh1: { step: 0, right: "swap", options: [["both", "Cả hai thanh đều mòn"], ["swap", "Zinc mòn, copper dày lên"], ["same", "Y nguyên, chỉ vơi điện"]] },
  weigh2: { step: 3, right: "2", options: [["1", "1 nguyên tử Ag"], ["2", "2 nguyên tử Ag"], ["3", "3 nguyên tử Ag"]] },
};
export const GUESS_IDS = Object.keys(QUESTIONS);
const DEVICES = ["dip", "bridge", "pole", "radio", "lemon", "weigh"]; // the six jobs that count
/** The question on the table now, or null. */
export const question = s => { const id = [1, 2].map(n => `${s.job}${n}`).find(q => QUESTIONS[q]?.step === s.step); return id ? { id, n: Number(id.at(-1)), ...QUESTIONS[id] } : null; };
const answered = (s, n) => s[`g${n}`] === QUESTIONS[`${s.job}${n}`].right;
const verdict = (s, n) => (answered(s, n) ? "Đúng rồi! " : "Chưa đúng. ");

// ---------- state ----------
export const KINDS = { // relatives of the galvanic cell, for the reading card
  none: { label: "(chọn để đọc)", text: "" },
  dry: { label: "Pin khô (con thỏ, đèn pin)", text: "Vỏ hoặc bột zinc là anode, MnO₂ nhận electron, chất điện li là bột nhão nên không chảy. Dùng hết thì bỏ vào điểm thu gom, không sạc lại." },
  lead: { label: "Acquy chì (xe máy, ô tô)", text: "Anode Pb, cathode PbO₂, dung dịch H₂SO₄, mỗi ngăn khoảng 2 V. Khi dùng nó là pin điện hóa; khi sạc, dòng điện ngoài đẩy phản ứng chạy ngược lại, nó thành bình điện phân." },
  fuel: { label: "Pin nhiên liệu hydrogen", text: "H₂ bị oxi hóa ở anode, O₂ bị khử ở cathode: 2H₂ + O₂ → 2H₂O. Chất phản ứng được bơm vào liên tục nên còn nhiên liệu là còn điện." },
};
const START = {
  dip: { left: "Zn", right: "Cu", bridge: "none" }, bridge: { left: "Zn", right: "Cu", bridge: "none" }, pole: { left: "Cu", right: "Zn", bridge: "salt" },
  radio: { left: "Zn", right: "Cu", bridge: "salt", closed: true }, lemon: {}, weigh: { left: "Zn", right: "Cu", bridge: "salt" }, free: { left: "Fe", right: "Cu", bridge: "salt" },
};
const FRESH = { step: 0, g1: "", g2: "", react: 0, left: "Zn", right: "Cu", bridge: "none", closed: false, big: false, full: false, lemons: 1, nail: "Zn", hours: 0, weighed: "", R: 10 };
export function begin(s, job) {
  return Object.assign(s, FRESH, START[job] ? { job, ...START[job] } : { job: "dip", ...START.dip });
}
export const initialState = () => begin({ done: "", correct: "", ions: true, current: false, kin: "none" }, "dip");
const list = text => (text ? text.split(",") : []);
export const doneJobs = s => list(s.done);

/** Host state is untrusted: keep known values only, then rebuild a state this sim could really be in. */
export function sanitize(incoming, base) {
  const s = { ...base }, get = key => incoming?.[key];
  const pick = (key, ok, otherwise) => (ok.includes(get(key)) ? get(key) : otherwise);
  begin(s, pick("job", JOB_IDS, "dip"));
  const words = (key, ok) => (typeof get(key) === "string" ? [...new Set(get(key).slice(0, 400).split(","))].filter(x => ok.includes(x)).join(",") : "");
  s.done = words("done", DEVICES);
  s.correct = words("correct", GUESS_IDS);
  s.ions = get("ions") !== false;
  s.current = get("current") === true;
  s.kin = pick("kin", Object.keys(KINDS), "none");
  const num = (key, lo, hi, d) => (typeof get(key) === "number" && Number.isFinite(get(key)) ? clamp(get(key), lo, hi) : d);
  const ask = n => QUESTIONS[`${s.job}${n}`], opts = n => ask(n)?.options.map(o => o[0]) ?? [];
  s.g1 = pick("g1", opts(1), ""); s.g2 = pick("g2", opts(2), "");
  let step = Math.round(num("step", 0, JOBS[s.job].last, 0));
  if (ask(1) && step > ask(1).step && !s.g1) step = ask(1).step;
  if (ask(2) && s.job !== "dip" && step > ask(2).step && !s.g2) step = ask(2).step;
  if (step <= (ask(1)?.step ?? 0)) s.g1 = "";
  const g = key => pick(key, BENCH, s[key]);
  if (s.job === "dip") {
    if (step === 2) step = 3; // a run that was under way is shown finished: nothing is reported for it
    if (step === 4) s.g2 = "split"; else if (step < 3 || s.g2 === "split") s.g2 = "";
    s.react = step >= 3 ? 1 : 0;
  } else if (ask(2) && step <= ask(2).step) s.g2 = "";
  if (s.job === "bridge") s.bridge = step === 0 ? "none" : step === 1 ? pick("bridge", ["none", "wire", "glass"], "none") : step < 4 ? "salt" : pick("bridge", ["none", "wire", "glass", "salt"], "none");
  if (s.job === "pole") s.right = step === 0 ? "Zn" : step === 1 ? pick("right", ["Zn", "Fe", "Ni"], "Zn") : step === 2 ? "Ag" : pick("right", ["Zn", "Fe", "Ni", "Ag"], "Ag");
  if (s.job === "radio" && step > 0 || s.job === "free") {
    s.left = g("left"); s.right = g("right"); s.big = get("big") === true; s.full = get("full") === true; s.closed = get("closed") === true;
  }
  if (s.job === "radio" && step === 1 && s.closed && voltage(s) >= RADIO) s.closed = false; // the winning press belongs to the learner
  if (s.job === "lemon" && step > 1) s.lemons = Math.round(num("lemons", 2, LEMON.max, 2));
  if (s.job === "lemon" && step === 4) s.nail = pick("nail", ["Zn", "Cu"], "Cu");
  if (s.job === "weigh") {
    s.right = step < 4 ? "Cu" : "Ag";
    s.hours = [2, 3, 5, 6].includes(step) ? NIGHT : step ? Math.min(num("hours", 0, NIGHT, 0), NIGHT - 0.25) : 0;
    s.weighed = step === 2 ? pick("weighed", ["", "L", "R"], "") : [3, 6].includes(step) ? "LR" : "";
  }
  if (s.job === "free") { s.bridge = pick("bridge", ["none", "salt"], "salt"); s.hours = num("hours", 0, NIGHT, 0); s.R = Math.round(num("R", 5, 50, 10)); }
  s.step = step;
  return s;
}

// ---------- what the bench does ----------
/** Is there an unbroken metal path from strip to strip outside the beakers? */
export const wired = s => ({ dip: false, bridge: true, pole: s.step > 0, radio: s.closed, lemon: true, weigh: [0, 1, 4].includes(s.step), free: s.closed })[s.job];
/** Reading of a meter whose + terminal is on the right strip; internal resistance neglected. */
export const voltage = s => { const c = cell(s); return s.bridge === "salt" ? (c.anodeSide === "left" ? c.emf : -c.emf) : 0; };
/** Which way the electrons run in the wire now: 1 left to right, −1 right to left, 0 not at all. */
export function flow(s) {
  if (s.job === "lemon") return led(s.lemons, s.nail).lit ? 1 : 0;
  return wired(s) ? Math.sign(voltage(s)) : 0;
}
export const ampere = s => (s.job === "lemon" ? led(s.lemons, s.nail).mA / 1000 : flow(s) ? cell(s).current : 0);
export const enough = s => s.job === "radio" && wired(s) && voltage(s) >= RADIO;
/** Mass of the two strips (g) after the hours that have passed. */
export function masses(s) {
  const m0 = STRIP * (s.big ? 2 : 1), on = s.bridge === "salt" && (s.job === "weigh" || (s.job === "free" && s.closed));
  const r = run(s, on ? s.hours * 3600 : 0), left = r.anodeSide === "left";
  return { before: m0, L: m0 + (left ? -r.anodeLoss : r.cathodeGain), R: m0 + (left ? r.cathodeGain : -r.anodeLoss), ...r };
}
/** What may be written about the poles without giving a guess away: "" nothing, "sign" only − and +, "half" also the half-reactions, "full" also anode and cathode. */
export function roles(s) {
  if (s.job === "dip" || s.job === "lemon" || cell(s).same) return "";
  if (s.job === "bridge") return s.step >= 2 && s.bridge === "salt" ? "half" : "";
  if (s.job === "pole") return s.step === 0 ? "" : s.step < 3 ? "sign" : "full";
  if (s.job === "weigh") return s.step < 3 ? "sign" : "full";
  return wired(s) && s.bridge === "salt" ? "full" : "";
}
export const hasLadder = s => s.job === "radio" || s.job === "free";
/** What lies in the drawer: things the learner can drag into the scene. */
export function tray(s) {
  if (s.job === "bridge") return ["wire", "glass", "salt"];
  if (s.job === "pole") return s.step === 0 ? ["flag"] : s.step === 2 ? [] : ["Zn", "Fe", "Ni", "Ag"];
  if (s.job === "radio") return s.step === 0 ? [] : [...BENCH, "big", "full"];
  if (s.job === "lemon") return s.step === 0 ? [] : s.step < 3 ? ["lemon"] : ["lemon", s.nail === "Zn" ? "nailCu" : "nailZn"];
  if (s.job === "free") return [...BENCH, "salt", "big"];
  return [];
}

// ---------- what the learner does ----------
export const ACTS = ["guess", "dip", "bridge", "lift", "put", "switch", "big", "full", "lemons", "nail", "hours", "weigh", "next", "redo", "job"];
/** One learner action, from the scene or from the panel. Changes s and returns the events to report; null when it does not apply. */
export function act(s, id) {
  const ev = [], [verb, a = "", b = ""] = String(id).split(":");
  const say = (name, data = {}) => ev.push([name, data]);
  const praise = n => {
    const code = `${s.job}${n}`;
    if (!answered(s, n) || list(s.correct).includes(code)) return;
    s.correct = [...list(s.correct), code].join(",");
    say("prediction-correct", { job: jobNumber(s.job), question: n });
  };
  const finish = () => {
    if (doneJobs(s).includes(s.job)) return;
    s.done = [...doneJobs(s), s.job].join(",");
    say("job-done", { job: jobNumber(s.job) });
    if (doneJobs(s).length === DEVICES.length) say("storm-over", { jobs: DEVICES.length });
  };
  const measured = () => say("cell-measured", { left: metalIndex(s.left), right: metalIndex(s.right), voltage: Number(voltage(s).toFixed(3)), flowing: flow(s) ? 1 : 0 });
  const ledTested = () => { const q = led(s.lemons, s.nail); say("led-tested", { lemons: s.lemons, zinc: s.nail === "Zn" ? 1 : 0, voltage: Number(q.emf.toFixed(2)), current: Number(q.mA.toFixed(3)), lit: q.lit ? 1 : 0 }); };

  if (verb === "job") { if (!JOBS[a]) return null; begin(s, a); return ev; }
  if (verb === "redo") { begin(s, s.job); say("job-restarted", { job: jobNumber(s.job) }); return ev; }
  if (verb === "next") {
    const n = JOB_IDS.indexOf(s.job) + 1;
    if (n >= JOB_IDS.length || s.step < JOBS[s.job].last) return null;
    begin(s, JOB_IDS[n]);
    say("job-opened", { job: n + 1 });
    return ev;
  }
  if (verb === "guess") {
    const q = question(s), i = q ? q.options.findIndex(o => o[0] === a) : -1;
    if (i < 0) return null;
    const first = !s[`g${q.n}`];
    s[`g${q.n}`] = a;
    say("guessed", { job: jobNumber(s.job), question: q.n, option: i + 1 });
    if (q.id === "dip2") { // each idea is tried out with a fresh beaker
      if (a === "split") { s.step = 4; if (first) praise(2); finish(); } else { s.step = 2; s.react = 0; }
      return ev;
    }
    s.step++;
    if (q.id === "bridge2") praise(2);
    if (q.id === "pole1") { measured(); praise(1); }
    if (q.id === "pole2") { praise(2); finish(); }
    if (q.id === "radio1") s.closed = false;
    if (q.id === "weigh2") { s.right = "Ag"; s.hours = 0; s.weighed = ""; }
    return ev;
  }
  if (verb === "dip") {
    if (s.job !== "dip" || s.step !== 1) return null;
    s.step = 2; s.react = 0;
    say("zinc-dropped");
    return ev;
  }
  if (verb === "bridge") {
    if (s.job === "free") { if (!["salt", "none"].includes(a) || s.bridge === a) return null; s.bridge = a; s.hours = 0; say("bridge-tried", { bridge: a === "salt" ? 3 : 0, flowing: flow(s) ? 1 : 0 }); return ev; }
    if (s.job !== "bridge" || !["wire", "glass", "salt"].includes(a) || ![1, 4].includes(s.step)) return null;
    s.bridge = a;
    say("bridge-tried", { bridge: ["wire", "glass", "salt"].indexOf(a) + 1, flowing: flow(s) ? 1 : 0 });
    if (s.step === 1 && a === "salt") { s.step = 2; praise(1); }
    return ev;
  }
  if (verb === "lift") {
    if (s.job === "free") return act(s, "bridge:none");
    if (s.job !== "bridge" || s.bridge === "none" || ![1, 3, 4].includes(s.step)) return null;
    s.bridge = "none";
    say("bridge-lifted");
    if (s.step === 3) { s.step = 4; finish(); }
    return ev;
  }
  if (verb === "put") {
    const side = a === "L" ? "left" : a === "R" ? "right" : null;
    if (!side || !BENCH.includes(b)) return null;
    if (s.job === "pole") {
      if (side !== "right" || b === "Cu" || ![1, 3].includes(s.step)) return null;
      s.right = b;
    } else if ((s.job === "radio" && s.step > 0) || s.job === "free") { s[side] = b; s.closed = false; s.hours = 0; } else return null;
    say("half-cell-placed", { side: side === "left" ? 1 : 2, metal: metalIndex(b) });
    if (s.job === "pole") { measured(); if (s.step === 1 && voltage(s) > 0) s.step = 2; }
    return ev;
  }
  if (verb === "switch") {
    if (!((s.job === "radio" && s.step > 0) || s.job === "free")) return null;
    s.closed = !s.closed; s.hours = 0; // another set-up, another night
    say("switched", { closed: s.closed ? 1 : 0 });
    if (s.closed) measured();
    if (s.job === "radio" && s.step === 1 && enough(s)) { s.step = 2; praise(1); finish(); }
    return ev;
  }
  if (verb === "big" || verb === "full") {
    if (!((s.job === "radio" && s.step > 0) || (s.job === "free" && verb === "big"))) return null;
    s[verb] = !s[verb]; s.closed = false; s.hours = 0;
    return ev;
  }
  if (verb === "lemons") {
    const n = clamp(Math.round(Number(a)) || 1, s.step >= 2 ? 2 : 1, LEMON.max);
    if (s.job !== "lemon" || s.step === 0 || n === s.lemons) return null;
    s.lemons = n;
    ledTested();
    if (s.step === 1 && led(n, s.nail).lit) { s.step = 2; praise(1); }
    return ev;
  }
  if (verb === "nail") {
    if (s.job !== "lemon" || s.step < 3 || !["Zn", "Cu"].includes(a) || a === s.nail) return null;
    s.nail = a;
    ledTested();
    if (s.step === 3) { s.step = 4; praise(2); finish(); }
    return ev;
  }
  if (verb === "hours") {
    const h = clamp(Number(a) || 0, 0, NIGHT);
    if (s.job === "free") { s.hours = h; return ev; }
    if (s.job !== "weigh" || ![1, 4].includes(s.step)) return null;
    s.hours = h;
    if (h >= NIGHT) { s.step++; say("night-passed", { hours: NIGHT, charge: Math.round(masses(s).q) }); }
    return ev;
  }
  if (verb === "weigh") {
    if (s.job !== "weigh" || !["L", "R"].includes(a) || ![2, 5].includes(s.step) || s.weighed.includes(a)) return null;
    s.weighed = s.weighed || (s.step === 5 && a === "R") ? "LR" : a;
    const m = masses(s);
    say("strip-weighed", { side: a === "L" ? 1 : 2, metal: metalIndex(a === "L" ? s.left : s.right), before: m.before, after: Number(m[a].toFixed(2)) });
    if (s.weighed === "LR") { const n = s.step === 2 ? 1 : 2; s.step++; praise(n); if (n === 2) finish(); }
    return ev;
  }
  return null;
}
/** Time for the reaction in the single beaker. Returns events like act(). */
export function tick(s, dt) {
  if (s.job !== "dip" || s.step !== 2) return [];
  s.react = Math.min(1, s.react + dt / (s.g2 ? 3.6 : 6));
  if (s.react < 1) return [];
  s.step = 3;
  const d = dip(1), ev = [["dip-finished", { temperature: Number(d.T.toFixed(1)), zincLoss: Number(d.zinc.toFixed(2)), copperGain: Number(d.copper.toFixed(2)), lamp: 0 }]];
  if (!s.g2 && answered(s, 1) && !list(s.correct).includes("dip1")) { s.correct = [...list(s.correct), "dip1"].join(","); ev.push(["prediction-correct", { job: 1, question: 1 }]); }
  return ev;
}

// ---------- what the keeper says ----------
const change = (name, x) => `${name} ${x < 0 ? "nhẹ đi" : "nặng thêm"} ${vn(Math.abs(x))} g`;
/** Text in the bubble; tone: ask, go (something to do), good, warn. */
export function message(s) {
  const at = (tone, text) => ({ tone, text }), c = cell(s), R = metal(s.right), v = voltage(s);
  if (s.job === "dip") return [
    at("ask", "Bão làm đảo Đèn mất điện. Thả thẳng thanh zinc (kẽm) vào cốc copper sulfate thì bóng đèn có sáng không?"),
    at("go", "Cháu kéo thanh zinc xuống cốc dung dịch xanh rồi thả tay ra."),
    at("go", s.g2 === "more" ? "Cốc mới, hai thanh zinc. Nhìn bóng đèn và nhiệt kế nào." : s.g2 === "stir" ? "Cốc mới, khuấy thật mạnh. Nhìn bóng đèn và nhiệt kế nào." : "Nhìn mặt thanh zinc, bóng đèn và nhiệt kế nào."),
    s.g2 ? at("ask", `${s.g2 === "more" ? "Thêm zinc" : "Khuấy mạnh"} thì phản ứng nhanh hơn, đèn vẫn tối. Zn còn chạm Cu²⁺ thì electron còn nhảy thẳng sang. Thử cách khác?`)
      : at("ask", `${verdict(s, 1)}Đèn tối, cốc ấm thêm ${vn(dip(1).T - DIP.t0, 1)} °C. Electron nhảy thẳng từ Zn sang Cu²⁺ ngay trên mặt thanh. Làm sao bắt electron đi qua đèn?`),
    at("good", "Phải tách ra! Zn một cốc, Cu²⁺ một cốc: muốn sang bên kia, electron phải đi theo dây. Nhưng đèn vẫn tối, còn thiếu gì đó…"),
  ][s.step];
  if (s.job === "bridge") {
    if (s.step === 0) return at("ask", "Zn và Cu²⁺ đã ở hai cốc. Dây và đèn đã nối mà đèn vẫn tối. Bắc thêm thứ gì qua hai cốc thì đèn sáng?");
    if (s.step === 2) return at("ask", "Đèn sáng! Zn và Cu²⁺ chưa hề gặp nhau mà vẫn phản ứng với nhau, nhờ sợi dây của cháu. Thứ gì đang chạy trong cầu muối?");
    if (s.step === 3) return at("go", `${verdict(s, 2)}Trong cầu muối chỉ có ion chạy, electron thì không: K⁺ về cốc copper, NO₃⁻ về cốc zinc. Để làm gì nhỉ? Kéo cầu muối ra xem!`);
    if (s.bridge === "wire") return at("warn", "Đèn tối. Dây kim loại chỉ cho electron đi, còn ion trong dung dịch không chui vào dây được. Thử thứ khác.");
    if (s.bridge === "glass") return at("warn", "Đèn tối. Thủy tinh không cho electron đi, cũng không cho ion đi. Thử thứ khác.");
    if (s.step === 1) return at("go", "Thử luôn cho biết: kéo từng thứ dưới ngăn kéo lên, bắc qua hai cốc.");
    if (s.bridge === "salt") return at("good", "Có cầu muối, đèn lại sáng: NO₃⁻ và K⁺ giữ cho hai cốc luôn trung hòa điện, nên electron đi tiếp được.");
    return at("good", "Đèn tắt! Cốc zinc thừa điện dương vì có thêm Zn²⁺, cốc copper thừa điện âm vì mất Cu²⁺: electron bị giữ lại. Ion của cầu muối bù đúng chỗ đó.");
  }
  if (s.job === "pole") {
    if (s.step === 0) return at("ask", "Cực âm là thanh mà electron đi ra dây. Kéo cờ − cắm lên thanh cháu đoán, rồi xem kim vôn kế.");
    if (s.step === 1) return R.id === "Zn"
      ? at("go", `${verdict(s, 1)}Electron đi ra từ zinc: zinc là cực âm. Giờ đố cháu làm copper thành cực âm: thay zinc bằng kim loại nào?`)
      : at("warn", `Electron vẫn đi ra từ ${R.name}, copper vẫn là cực dương. Thử kim loại khác xem.`);
    if (s.step === 2) return at("ask", "Kim quay ngược! Gặp zinc, copper là cực dương; gặp silver, copper là cực âm. Anode là nơi xảy ra sự oxi hóa. Vậy anode của pin này là…");
    if (R.id === "Ag") return at("good", `${verdict(s, 2)}Copper nhường electron, tức là bị oxi hóa: anode, cực âm. Silver là cathode, cực dương. (Bình điện phân thì ngược dấu.)`);
    return at("good", `Với ${R.name}, copper lại nhận phần cathode, cực dương; ${R.name} là anode, cực âm. Tất cả tùy bạn cùng cặp.`);
  }
  if (s.job === "radio") {
    if (s.step === 0) return at("ask", `Radio cần ít nhất ${vn(RADIO, 1)} V mới gọi được thuyền. Pin zinc – copper này chỉ được ${vn(v)} V. Muốn tăng số vôn thì làm gì?`);
    if (!s.closed) return c.same ? at("go", `Hai cốc đang cùng là ${R.name}. Bật radio xem được mấy vôn.`)
      : s.step === 1 && s.left === "Zn" && R.id === "Cu" && !s.big && !s.full ? at("go", "Thử ý của cháu đi. Thước bên phải ghi E° của từng kim loại. Đổi cốc xong thì bật radio.")
      : at("go", `Trên thước, ${s.left} và ${s.right} cách nhau bao nhiêu vôn? Nhẩm xong thì bật radio.`);
    if (c.same) return at("warn", "0 V. Hai thanh giống nhau thì chẳng bên nào đẩy được electron sang bên nào.");
    if (enough(s)) return at("good", `${vn(c.cathode.E, 3)} − ${par(c.anode.E)} = ${vn(c.emf, 3)} V. “Thuyền Sao Biển nghe rõ!” Số vôn là khoảng cách giữa hai vạch E°.`);
    if (v < 0) return at("warn", `${vn(v)} V: kim quay ngược vì cực âm đang ở bên phải. ${-v >= RADIO ? "Đúng cặp rồi, đổi chỗ hai cốc thôi." : "Đổi chỗ thì cũng chưa đủ, tìm cặp khác nhé."}`);
    if (s.big || s.full) return at("warn", `Được ${vn(v)} V, y như ${s.big ? "thanh nhỏ" : "cốc vơi"}. ${s.big && s.full ? "Thanh to, cốc đầy" : s.big ? "Thanh to" : "Cốc đầy"} giúp pin dùng lâu hơn, không thêm vôn. Số vôn do cặp kim loại.`);
    return at("warn", `${vn(v)} V, chưa tới ${vn(RADIO, 1)} V. Tìm cặp cách nhau xa hơn trên thước E°.`);
  }
  if (s.job === "lemon") {
    const q = led(s.lemons, s.nail);
    if (s.step === 0) return at("ask", `Đèn hiệu LED ngoài bến cần khoảng ${vn(LED, 1)} V. Một quả chanh cắm đinh zinc và lá copper được ${vn(LEMON.emf)} V. Cần ít nhất mấy quả nối tiếp?`);
    if (s.step === 1) return at("go", `Một quả được ${vn(q.emf)} V, LED tối. Kéo thêm chanh từ ngăn kéo lên bàn.`);
    if (s.step === 2) return at("ask", `${s.lemons} quả: ${vn(q.emf)} V, LED sáng! Dòng điện rất nhỏ, chỉ khoảng ${vn(q.mA, 1)} mA. Điện này ở đâu ra?`);
    if (s.step === 3) return at("go", "Kiểm tra nhé: chanh để nguyên, kéo đinh copper lên thay đinh zinc.");
    return s.nail === "Cu"
      ? at("good", `${verdict(s, 2)}LED tắt dù chanh vẫn chua. Điện có nhờ phản ứng: zinc tan ra thành Zn²⁺, H⁺ của chanh nhận electron. Lá copper không mòn.`)
      : at("good", "Có zinc lại có điện. Zinc mòn dần, hết zinc là hết điện. Chanh góp H⁺ và dung dịch cho ion chạy.");
  }
  if (s.job === "weigh") {
    const m = masses(s);
    if (s.step === 0) return at("ask", `Bão tan rồi. Cho pin thắp đèn suốt ${NIGHT} giờ, mỗi thanh lúc đầu nặng ${vn(STRIP)} g. Sáng ra, hai thanh thế nào?`);
    if (s.step === 1 || s.step === 4) return at("go", s.hours > 0 ? `Đã qua ${vn(s.hours, 1)} giờ. Kéo mặt trăng tiếp cho tới sáng.` : `${s.step === 4 ? "Thanh mới, silver thay copper. " : ""}Kéo mặt trăng sang phải để đêm trôi qua.`);
    if (s.step === 2) return at("go", s.weighed ? `${s.weighed === "L" ? change("Zinc", m.L - m.before) : change("Copper", m.R - m.before)}. Giờ cân thanh còn lại.` : "Trời sáng rồi! Kéo từng thanh đặt lên cân.");
    if (s.step === 3) return at("ask", `${verdict(s, 1)}${{ same: "Pin không chứa sẵn điện: ", both: "Chỉ một thanh mòn: " }[s.g1] ?? ""}${change(s.g1 === "swap" ? "Zinc" : "zinc", m.L - m.before)}, ${change("copper", m.R - m.before)}. Thay copper bằng silver: 1 nguyên tử Zn tan ra thì mấy nguyên tử Ag bám vào?`);
    if (s.step === 5) return at("go", "Trời sáng rồi! Kéo thanh silver đặt lên cân.");
    return at("good", `${verdict(s, 2)}Zn nhường 2 electron, mỗi Ag⁺ chỉ nhận 1, nên được 2 Ag. ${change("Zinc", m.L - m.before)} mà ${change("silver", m.R - m.before)}!`);
  }
  if (c.same) return at("go", s.closed ? "0 V. Hai thanh giống nhau thì không có dòng điện." : "Kéo kim loại vào hai cốc để lắp pin của riêng cháu.");
  if (!s.closed) return at("go", `${cap(metal(s.left).name)} gặp ${R.name}: cực nào âm, được bao nhiêu vôn? Đoán xong thì chạm vào đèn để đóng mạch.`);
  if (s.bridge !== "salt") return at("warn", "Đèn tối: thiếu cầu muối, ion không có đường đi giữa hai cốc.");
  return at("good", `${cap(c.anode.name)} là anode (cực âm), ${c.cathode.name} là cathode (cực dương). ${emfWords(c)}.${s.hours ? "" : " Kéo mặt trăng để pin chạy lâu hơn."}`);
}
/** Buttons for the present step; `scene` ones are also drawn in the bubble. */
export function actions(s) {
  const q = question(s), out = [];
  if (q) for (const [id, label] of q.options) out.push({ id: `guess:${id}`, label, guess: true, scene: s.job !== "pole" || s.step !== 0 });
  const add = (id, label, more) => out.push({ id, label, ...more });
  if (s.job === "dip" && s.step === 1) add("dip", "Thả thanh zinc vào cốc");
  if (s.job === "bridge" && [1, 4].includes(s.step)) for (const [id, label] of QUESTIONS.bridge1.options) if (s.bridge !== id) add(`bridge:${id}`, `Bắc ${label[0].toLowerCase()}${label.slice(1)}`);
  if (s.job === "bridge" && s.bridge !== "none" && [3, 4].includes(s.step)) add("lift", s.bridge === "salt" ? "Nhấc cầu muối ra" : "Bỏ ra");
  if ((s.job === "radio" && s.step > 0) || s.job === "free") add("switch", s.job === "radio" ? (s.closed ? "Tắt radio" : "Bật radio") : s.closed ? "Ngắt mạch" : "Đóng mạch", { main: !s.closed, scene: !s.closed });
  if (s.job === "free") add(s.bridge === "salt" ? "lift" : "bridge:salt", s.bridge === "salt" ? "Nhấc cầu muối ra" : "Bắc cầu muối");
  if (s.job === "lemon" && s.step >= 3) add(s.nail === "Zn" ? "nail:Cu" : "nail:Zn", s.nail === "Zn" ? "Thay đinh zinc bằng đinh copper" : "Cắm lại đinh zinc");
  if (s.job === "weigh" && [2, 5].includes(s.step)) for (const x of ["L", "R"]) if (!s.weighed.includes(x) && !(s.step === 5 && x === "L")) add(`weigh:${x}`, `Cân thanh ${metal(x === "L" ? s.left : s.right).name}`);
  if (s.job !== "free" && s.step >= JOBS[s.job].last) {
    const n = JOB_IDS.indexOf(s.job) + 1;
    add("next", n === 6 ? "Ra bàn tự lắp" : `Sang việc ${n + 1}`, { main: true, scene: true });
  }
  return out;
}
export const NOTES = {
  dip: "Nếu cắm thêm một thanh copper vào cùng cốc rồi nối đèn thì cũng có một ít điện, nhưng phần lớn zinc vẫn phản ứng thẳng với Cu²⁺ và hao đi vô ích.",
  bridge: "Cầu muối là ống chữ U chứa thạch trộn KNO₃ đậm đặc. Mỗi khi 2 electron qua dây, 2 NO₃⁻ sang cốc zinc và 2 K⁺ sang cốc copper (vẽ đơn giản hóa). Không dùng KCl khi có Ag⁺ vì tạo kết tủa AgCl.",
  pole: "Dòng điện quy ước ngược chiều electron: ở mạch ngoài, dòng điện đi từ cực dương sang cực âm.",
  radio: "E° là thế điện cực chuẩn: đo ở 25 °C, ion 1 M, so với điện cực hydrogen chuẩn (0 V). E° càng nhỏ, kim loại càng dễ nhường electron. Khay không có magnesium và sodium vì chúng phản ứng với nước.",
  lemon: "0,95 V và 1000 Ω cho mỗi quả là số minh họa; quả thật thường được 0,9 đến 1 V. Ở lá copper, H⁺ (và một ít oxygen hòa tan) nhận electron. Không ăn chanh đã cắm kim loại.",
  weigh: "Khối lượng thay đổi: m = A·I·t/(n·F), F = 96 485 C/mol. Đèn 10 Ω, I = E°pin/R. Độ mòn trong hình được phóng đại.",
  free: "Bỏ qua điện trở trong và sự thay đổi nồng độ, nên pin thật cho số vôn thấp hơn khi thắp đèn.",
};
export const SAFETY = "Copper sulfate và muối nickel độc, silver nitrate làm đen da: chỉ làm khi có giáo viên, đeo kính và găng tay. Không mở, không nối tắt hai cực của pin và acquy mua ở tiệm.";
