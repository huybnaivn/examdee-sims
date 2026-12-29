// How one enzyme works: the fit, the turnover, and what slows it down or ruins it.
//
//   v   = V_max · [S] / (K_m + [S])                     chains cut per minute
//   V_max = k · E · f_T(T) · f_pH(pH) · a               k = 40 chains a minute per enzyme molecule
//   f_T  = 2^((T − 37)/10) up to the optimum 37 °C (Q10 = 2), then 1 − (T − 37)/30 above it
//   f_pH = exp(−((pH − pH_opt)/1,5)²)                   pH_opt per enzyme, taken as reversible
//   K_m grows to K_m·(1 + [I]/K_i) when a competitive inhibitor shares the groove with the substrate
//   a    = fraction of the enzyme molecules still folded. Above 45 °C they unfold for good, at a rate
//          that grows steeply with the temperature: da/dt = −k_d(T)·a. Cooling down never brings one back.
// Relative activity ("hoạt tính") = f_T · f_pH · a, 100 % at the optimum.
// K_m, k, k_d and the widths are illustrative, not measured constants of these enzymes; the optima
// (37 °C; pH 6,8 / 2 / 8) are the usual textbook values.
//
// Everything the learner does goes through act(s, id): the scene and the panel offer the same list,
// actions(s). It returns the events to report, or null when that action is not possible now.

export const T_OPT = 37; // °C, human enzymes
export const T_DENATURE = 45; // °C, irreversible unfolding starts here
export const K_CAT = 40; // chains per minute per busy enzyme
export const ENZYMES = {
  amylase: { name: "amylase", pH: 6.8, Km: 4, home: "miệng" },
  pepsin: { name: "pepsin", pH: 2, Km: 2, home: "dạ dày" },
  trypsin: { name: "trypsin", pH: 8, Km: 1, home: "ruột non" },
};
export const DOUGH = { jade: "Xanh ngọc", lotus: "Hồng sen", violet: "Tím", sky: "Xanh lam" };
export const RANGE = { setT: { min: 0, max: 80, step: 1 }, pH: { min: 1, max: 12, step: 0.2 }, flag: { min: 0, max: 300, step: 10 } };

const clamp = (v, lo, hi) => Math.min(hi, Math.max(lo, Number.isFinite(v) ? v : lo));
const own = (table, key, other) => (typeof key === "string" && Object.hasOwn(table, key) ? key : other);
export const snap = (v, { min, max, step }) => clamp(+(min + Math.round((clamp(v, min, max) - min) / step) * step).toFixed(6), min, max);

// ---------- numbers in words ----------
export const vn = (v, d = 0) => {
  const f = 10 ** d, r = Math.round(v * f) / f;
  return String(Object.is(r, -0) ? 0 : r).replace(".", ",").replace("-", "−");
};
/** A share as a percentage that never rounds something to nothing or almost all to all. */
export const pct = x => (x <= 0 ? "0 %" : x < 0.01 ? "dưới 1 %" : x < 1 && x >= 0.995 ? "gần 100 %" : `${vn(x * 100)} %`);

// ---------- the science ----------
export const enzymeOf = c => ENZYMES[own(ENZYMES, c.enzyme, "amylase")];
export const tempFactor = T => (T <= T_OPT ? 2 ** ((T - T_OPT) / 10) : Math.max(0, 1 - (T - T_OPT) / 30));
export const pHFactor = (pH, opt) => Math.exp(-(((pH - opt) / 1.5) ** 2));
/** Rate of irreversible unfolding, per minute. */
export const lossRate = T => (T <= T_DENATURE ? 0 : 0.01 * (Math.exp(0.3 * (Math.min(T, 110) - T_DENATURE)) - 1));
/** Fraction still folded after t minutes at T. */
export const survive = (T, t) => Math.exp(-lossRate(T) * Math.max(0, t));
export const activity = c => tempFactor(clamp(c.temp, 0, 100)) * pHFactor(clamp(c.pH, 0, 14), enzymeOf(c).pH) * clamp(c.alive, 0, 1);
export const vmax = c => K_CAT * clamp(c.E, 0, 24) * activity(c);
/** Apparent K_m: a competitive inhibitor (I, in units of its K_i) takes the groove without being cut. */
export const kmNow = c => enzymeOf(c).Km * (1 + clamp(c.I ?? 0, 0, 100));
/** v / V_max = [S] / (K_m + [S]): the fraction of enzyme molecules holding a substrate. */
export const saturation = (c, S = c.S) => clamp(S, 0, 1e6) / (kmNow(c) + clamp(S, 0, 1e6));
/** The fraction of enzyme molecules whose groove holds an inhibitor. */
export const blocked = c => (kmNow(c) - enzymeOf(c).Km) / (kmNow(c) + clamp(c.S, 0, 1e6));
export const rate = (c, S = c.S) => vmax(c) * saturation(c, S);
/** Relative activity of a fresh tube at T, averaged over the first five minutes. */
export const ASSAY = 5; // minutes
export const assay = T => { const x = lossRate(T) * ASSAY; return tempFactor(T) * (x < 1e-9 ? 1 : (1 - Math.exp(-x)) / x); };

/** Substrate left after a run in a closed tube, from K_m·ln([S]₀/[S]) + [S]₀ − [S] = V_max·t. */
export function digest(S0, Vt, Km) {
  if (!(S0 > 0) || !(Vt > 0)) return Math.max(0, S0 || 0);
  let lo = -800, hi = Math.log(S0); // bisection on ln[S], which stays exact when almost nothing is left
  const F = x => Km * (Math.log(S0) - x) + S0 - Math.exp(x) - Vt;
  for (let i = 0; i < 80; i++) { const m = (lo + hi) / 2; if (F(m) > 0) lo = m; else hi = m; }
  return Math.exp((lo + hi) / 2);
}

// ---------- the jobs ----------
export const STARCH = { S0: 10, V: 3, wait: 10 }; // mmol/L, mmol/L/min, minutes: the tubes of the iodine test
export const PIECES = {
  S: { name: "Tinh bột", note: "Khớp! Enzyme ôm lại một chút cho vừa (khớp cảm ứng), thành phức hợp enzyme – cơ chất, rồi cắt chuỗi thành 2 maltose." },
  C: { name: "Cellulose", note: "Không khớp. Cellulose cũng gồm các glucose nhưng nối kiểu khác: trên hình, các tai quay so le nên vướng." },
  P: { name: "Protein", note: "Không khớp. Protein là chuỗi amino acid, hình dạng khác hẳn nên không lọt vào trung tâm hoạt động." },
};
export const BATHS = {
  ice: { name: "Nước đá", T: 0, letter: "I" },
  warm: { name: "Nước ấm", T: 37, letter: "W" },
  boil: { name: "Nước sôi", T: 100, letter: "B" },
};
const BATH_OF = { I: "ice", W: "warm", B: "boil" };
export const FILLS = { none: "chưa đổ", water: "nước cất", amylase: "amylase" };
export const FRUITS = {
  fresh: { name: "Dứa tươi", mid: "dứa tươi", active: 1 },
  ice: { name: "Dứa ướp đá", mid: "dứa ướp đá", active: 1 },
  boiled: { name: "Dứa đun sôi", mid: "dứa đun sôi để nguội", active: survive(100, 5) },
};
export const POWDERS = {
  gelatin: { name: "Gelatin", mid: "gelatin", dose: 1, protein: true },
  double: { name: "Gelatin × 2", mid: "gelatin gấp đôi", dose: 2, protein: true },
  agar: { name: "Agar (rau câu)", mid: "agar", dose: 1, protein: false },
};
const HOMES = ["Miệng, pH 6,8", "Dạ dày, pH 2", "Ruột non, pH 8"], HOME_PH = [6.8, 2, 8];

export const JOBS = {
  1: {
    name: "Vừa khớp", steps: [
      { ask: "Đây là amylase, enzyme có trong nước bọt. Trong ba chuỗi trên khay, nó cắt được những chuỗi nào? Em đoán trước nhé.", options: ["Chỉ tinh bột", "Tinh bột và cellulose", "Cả ba chuỗi"], answer: 1 },
      { ask: "Amylase cắt xong một chuỗi rồi. Cho nó cắt 100 chuỗi tinh bột thì phân tử enzyme này sẽ ra sao?", options: ["Mòn dần rồi hết", "Còn khoảng một nửa", "Vẫn còn nguyên"], answer: 3 },
    ],
  },
  2: {
    name: "Lạnh và sôi", steps: [
      { ask: "Amylase đang cắt tinh bột ở 37 °C. Nếu ngâm ống vào nước đá 0 °C, rồi đưa về 37 °C, enzyme sẽ thế nào?", options: ["Làm việc lại như cũ", "Chỉ lại được một nửa", "Hỏng hẳn vì lạnh"], answer: 1 },
      { ask: "Vẫn ống đó. Bây giờ đun sôi ở 100 °C, rồi để nguội về 37 °C. Lần này enzyme sẽ thế nào?", options: ["Làm việc lại như cũ", "Chỉ lại được một nửa", "Hỏng hẳn, nguội cũng không lại"], answer: 3 },
      { ask: "37 °C chạy tốt. Nóng hơn một chút, khoảng 50 °C, thì amylase nước bọt cắt nhanh hơn hay chậm hơn?", options: ["Nhanh hơn: càng nóng càng nhanh", "Nhanh bằng ở 37 °C", "Chậm hơn ở 37 °C"], answer: 3 },
    ],
  },
  3: {
    name: "Chua hay kiềm", steps: [
      { ask: "Amylase làm việc tốt trong miệng, pH khoảng 6,8. Theo thức ăn xuống dạ dày, pH khoảng 2, nó sẽ thế nào?", options: ["Nhanh hơn nhờ acid", "Gần như ngừng", "Vẫn như trong miệng"], answer: 2 },
      { ask: "Enzyme X cắt protein. Kéo ống dọc thước pH, tìm nơi X chạy nhanh nhất. X làm việc ở đâu trong ống tiêu hoá?", options: HOMES, answer: 2, puzzle: "pepsin" },
      { ask: "Enzyme Y cũng cắt protein nhưng không phải pepsin. Tìm nơi Y chạy nhanh nhất. Y làm việc ở đâu?", options: HOMES, answer: 3, puzzle: "trypsin" },
    ],
  },
  4: {
    name: "Thêm cơ chất", steps: [
      { ask: "6 enzyme và 4 phần cơ chất: mỗi phút cắt 120 chuỗi. Đổ gấp đôi cơ chất thì được bao nhiêu? Kéo lá cờ trên đồ thị tới chỗ em đoán.", options: ["Chốt lá cờ ở đây"], answer: 1, flag: true },
      { ask: "Mỗi muôi cơ chất giờ chỉ giúp thêm rất ít. Muốn cắt nhanh gấp đôi thì làm gì?", options: ["Đổ thật nhiều cơ chất", "Thêm gấp đôi enzyme", "Cách nào cũng như nhau"], answer: 2 },
      { ask: "Một chất lạ lẫn vào khay: vừa khít trung tâm hoạt động nhưng enzyme không cắt được. Đó là chất ức chế. Tốc độ sẽ thế nào?", options: ["Ngừng hẳn vì enzyme hỏng", "Chậm lại vì bị chiếm chỗ", "Không đổi"], answer: 2 },
    ],
  },
  5: {
    name: "Thử iodine", steps: [
      { ask: "Nhiệt độ ảnh hưởng tới amylase thế nào? Ống 1, 2, 3 có tinh bột và amylase. Kéo bốn ống vào ba chậu, và chọn chất đổ vào ống 4 để làm đối chứng.", options: [], answer: 0 },
      { ask: "Đã đợi 10 phút, lấy mỗi ống một giọt ra khay sứ và để nguội. Iodine gặp tinh bột thì xanh đen. Giọt nào sẽ xanh đen?", options: ["Chỉ ống đối chứng", "Ống đá, ống sôi và ống đối chứng", "Chỉ ống ở 37 °C"], answer: 2 },
      { ask: "Ống đá và ống sôi đều còn tinh bột. Đưa cả hai về nước ấm 37 °C, đợi thêm 10 phút rồi thử lại: ống nào sẽ hết xanh đen?", options: ["Cả hai ống", "Chỉ ống từng ngâm đá", "Chỉ ống từng đun sôi"], answer: 2 },
    ],
  },
  6: {
    name: "Thạch dứa", steps: [
      { ask: "Thạch dứa tươi làm bằng gelatin cứ lỏng mãi! Dứa có enzyme bromelain cắt protein, mà gelatin là protein. Cứu mẻ thạch bằng cách nào?", options: ["Ướp đá dứa trước", "Đun sôi dứa, để nguội rồi trộn", "Cho gấp đôi gelatin"], answer: 2 },
      { ask: "Khách kế tiếp muốn dứa còn tươi, không đun. Có cách nào cho thạch đông không?", options: ["Ướp đá dứa cho kĩ", "Đổi gelatin sang agar (rau câu)", "Không có cách nào"], answer: 2 },
    ],
  },
};
export const JOB_IDS = Object.keys(JOBS).map(Number);
export const stepOf = s => JOBS[s.job].steps[s.step];
export const lastStep = s => s.step === JOBS[s.job].steps.length - 1;

export const START_S = 4, SCOOP = 4, MAX_S = 40, FLAT_S = 20, START_E = 6, MORE_E = 12, MORE_I = 4, BACK_S = 32;

export const initialState = () => ({
  job: 1, step: 0,
  guess: 0, // 1…3 once the learner has committed; 0 = not yet
  judged: false, // the experiment of this step is finished and its answer is on the board
  finished: "", // jobs done, for example "13"
  last: "", // what the learner did last, for the comment on it
  dough: "jade",
  tried: "", fed: 0, // job 1
  bath: "warm", temp: 37, alive: 1, log: "37:100", // job 2: one tube
  setT: 37, pts: "", // the ruler of temperature and the places measured
  enzyme: "amylase", pH: 6.8, // job 3
  S: START_S, E: START_E, I: 0, flag: 120, // job 4
  bath1: "rack", bath2: "rack", bath3: "rack", bath4: "rack", fill: "none", runs: "", read: "", // job 5
  fruit: "none", powder: "none", served: false, tested: "", // job 6
});

/** Put the bench of one step in order. What earlier steps left on it stays where the story needs it. */
function setup(s, step) {
  const clean = initialState();
  s.step = step; s.guess = 0; s.judged = false; s.last = "";
  if (!step) for (const k of Object.keys(clean)) if (!["job", "step", "finished", "dough", "guess", "judged", "last"].includes(k)) s[k] = clean[k];
  if (s.job === 1 && step === 1) { s.fed = 0; s.tried = "SCP"; }
  if (s.job === 2) { s.bath = "warm"; s.temp = 37; s.alive = 1; s.log = "37:100"; s.setT = 37; s.pts = step === 2 ? "37" : ""; }
  if (s.job === 3) { s.enzyme = stepOf(s).puzzle ?? "amylase"; s.pH = step ? 5 : 6.8; s.pts = step ? "" : "6.8"; }
  if (s.job === 4) { s.S = step ? FLAT_S : START_S; s.E = START_E; s.I = 0; s.pts = "4/6"; if (step) for (let S = 8; S <= FLAT_S; S += SCOOP) s.pts += `,${S}/6`; }
  if (s.job === 6) { s.fruit = "none"; s.powder = "none"; s.served = false; }
}
export function begin(s, job) { s.job = JOBS[job] ? Number(job) : 1; setup(s, 0); }

// ---------- job 2: the tube and its log ----------
export const logOf = s => s.log.split(",").filter(Boolean).map(e => { const [T, a] = e.split(":").map(Number); return { T, alive: a / 100, activity: tempFactor(T) * (a / 100) }; });
/** One second on screen is one minute for the tube: it warms or cools, and what is too hot unfolds. */
export function heat(s, dt) {
  if (s.job !== 2 || s.step === 2) return false;
  const goal = BATHS[s.bath].T;
  if (s.temp !== goal) {
    s.temp += (goal - s.temp) * (1 - Math.exp(-2.4 * dt));
    if (Math.abs(s.temp - goal) < 0.6) s.temp = goal;
  }
  if (s.alive > 0) { s.alive *= survive(s.temp, dt); if (s.alive < 0.005) s.alive = 0; }
  if (s.temp !== goal) return false;
  const list = logOf(s), end = list.at(-1), a = Math.round(s.alive * 100) / 100;
  if (end && end.T === goal && (goal > T_DENATURE || Math.abs(end.alive - a) < 1e-9)) return false;
  if (goal > T_DENATURE && s.alive > 0) return false; // the log waits until the tube has boiled through
  s.log = [...s.log.split(","), `${goal}:${Math.round(a * 100)}`].slice(-8).join(",");
  return true;
}

// ---------- measured points ----------
export const points = s => {
  const list = s.pts.split(",").filter(Boolean);
  if (s.job === 4) return list.map(p => { const [S, E, I = 0] = p.split("/").map(Number); return { x: S, E, I, y: rate({ ...bench, S, E, I }) }; });
  return list.map(Number).map(x => ({ x, y: reading(s, x) }));
};
const bench = { enzyme: "amylase", temp: 37, pH: 6.8, alive: 1 };
/** What the instrument shows for a tube placed at x on the ruler of this step (relative activity). */
export const reading = (s, x) => (s.job === 3 ? pHFactor(x, enzymeOf(s).pH) : assay(x));
export const canMeasure = s => (s.job === 2 && s.step === 2 && s.guess > 0) || (s.job === 3 && (s.guess > 0 || !!stepOf(s).puzzle));
/** The tube is let go on the ruler: note the reading. Returns the events. */
export function measure(s) {
  if (!canMeasure(s)) return null;
  const key = s.job === 3 ? "pH" : "setT", x = (s[key] = snap(s[key], RANGE[key]));
  const list = s.pts.split(",").filter(Boolean).filter(p => Number(p) !== x);
  list.push(String(x));
  s.pts = list.join(",");
  // a full page drops its oldest point, but never the one that answers the question
  while (list.length > 24) { list.splice(Math.max(0, list.findIndex((_, i) => evidence({ ...s, pts: list.filter((_, j) => j !== i).join(",") }) === evidence(s))), 1); s.pts = list.join(","); }
  s.last = "measure";
  return settle(s, [{ name: "rate-measured", data: { activity: round(reading(s, x) * 100), temperature: s.job === 3 ? 37 : x, pH: s.job === 3 ? x : 6.8 }, kind: "result" }]);
}
/** Job 4: chains a minute with what is in the tray now. */
const rateNow = (s, o) => rate({ ...bench, S: s.S, E: s.E, I: s.I, ...o });
const round = (v, d = 1) => Math.round(v * 10 ** d) / 10 ** d;

// ---------- job 5: four tubes ----------
export const MAX_RUNS = 2; // the plan, then once more with the cold and the boiled tube warm
const runsOf = s => s.runs.split(",").filter(Boolean);
export const fillOf = (s, i) => (i < 4 ? "amylase" : s.fill);
/** Everything about tube i follows from where it stood in each 10-minute run. */
export function tube(s, i) {
  let alive = 1, S = STARCH.S0;
  const runs = runsOf(s);
  for (const r of runs) {
    const T = BATHS[BATH_OF[r[i - 1]]]?.T ?? 37;
    alive *= survive(T, STARCH.wait); if (alive < 0.005) alive = 0;
    if (fillOf(s, i) === "amylase") S = digest(S, STARCH.V * tempFactor(T) * alive * STARCH.wait, ENZYMES.amylase.Km);
  }
  return { starch: S / STARCH.S0, alive, first: BATH_OF[runs[0]?.[i - 1]], now: BATH_OF[runs.at(-1)?.[i - 1]], runs: runs.length };
}
/** Colour of the drop with iodine, in words. */
export const iodine = f => (f >= 0.3 ? "xanh đen" : f >= 0.05 ? "tím nâu" : "vàng nâu");
/** Why this plan could not answer the question, or "" when it can. */
export function planProblem(s) {
  const placed = [1, 2, 3, 4].map(i => s[`bath${i}`]);
  if (placed.includes("rack")) return "Còn ống trên giá. Kéo cả bốn ống vào chậu đã nhé.";
  for (const id of ["ice", "warm", "boil"]) if (!placed.slice(0, 3).includes(id)) return `Chưa có ống nào trong ba ống 1, 2, 3 ở ${BATHS[id].T} °C. Ba ống này giống hệt nhau, hãy để mỗi ống một chậu: chỉ khác nhau ở nhiệt độ.`;
  if (s.fill === "none") return "Ống 4 chưa có gì ngoài tinh bột. Chọn chất đổ thêm vào ống 4 đã nhé.";
  if (s.fill === "amylase") return "Cả bốn ống đều có amylase. Nếu tinh bột tự mất đi thì sao biết được? Cần một ống không có amylase để đối chứng: đổ nước cất.";
  if (s.bath4 !== "warm") return `Ống 4 khác ống 37 °C tới hai thứ: vừa không có amylase, vừa khác nhiệt độ. Đặt ống 4 vào nước ấm để chỉ khác một thứ.`;
  return "";
}
/** What stops the ten minutes from starting, or "". */
export const waitProblem = s => (!s.step ? planProblem(s) : [1, 2, 3, 4].some(i => s[`bath${i}`] === "rack") ? "Còn ống trên giá." : pairOf(s).some(i => s[`bath${i}`] !== "warm") ? "Hai ống kia chưa về nước ấm." : "");
export const canMove = s => s.job === 5 && (s.step === 0 || (s.step === 2 && s.guess > 0 && !s.runs.includes(",")));
const pairOf = s => [1, 2, 3].filter(i => tube(s, i).first && tube(s, i).first !== "warm");

// ---------- job 6: jelly ----------
export const JELLY = { cut: 3, need: 0.6 }; // k·t of four hours, and the uncut dose that still sets
export function jelly(fruit, powder) {
  const f = FRUITS[fruit], p = POWDERS[powder];
  if (!f || !p) return null;
  const left = p.protein ? p.dose * Math.exp(-JELLY.cut * f.active) : p.dose;
  return { left, set: left >= JELLY.need };
}
const combos = s => s.tested.split(",").filter(Boolean);
export const powdersOf = s => (s.step ? ["gelatin", "double", "agar"] : ["gelatin", "double"]);

// ---------- judging ----------
/** Has the learner done and seen what answers the question of this step? */
export function evidence(s) {
  const key = `${s.job}.${s.step}`, seq = logOf(s).map(e => e.T), xs = s.job === 4 ? [] : s.pts.split(",").filter(Boolean).map(Number);
  const back = T => { const i = seq.indexOf(T); return i >= 0 && seq.indexOf(37, i) > i; };
  if (key === "5.0") return s.runs !== "";
  if (!s.guess) return false;
  if (key === "1.0") return ["S", "C", "P"].every(p => s.tried.includes(p));
  if (key === "1.1") return s.fed >= 100;
  if (key === "2.0") return back(0);
  if (key === "2.1") return back(100);
  if (key === "2.2") return xs.some(x => x <= 30) && xs.some(x => x >= 45 && x <= 55);
  if (key === "3.0") return xs.some(x => x <= 3);
  if (s.job === 3) return s.guess === stepOf(s).answer;
  if (key === "4.0") return s.S >= FLAT_S;
  if (key === "4.1") return s.E === MORE_E;
  if (key === "4.2") return s.I > 0 && s.S >= BACK_S;
  if (key === "5.1") return s.read.length === 4;
  if (key === "5.2") return s.runs.includes(",") && pairOf(s).every(i => tube(s, i).now === "warm" && s.read.includes(i));
  return combos(s).some(c => solves(s, c));
}
/** Does this jelly set and suit the customer of this step? The first wants gelatin, the second raw pineapple. */
const solves = (s, c) => (s.step ? ["fresh+agar", "ice+agar"] : ["boiled+gelatin", "boiled+double"]).includes(c);
export const TRUE_FLAG = rate({ ...bench, S: 2 * START_S, E: START_E }); // 160 chains a minute
export const guessedRight = s => (stepOf(s).flag ? Math.abs(s.flag - TRUE_FLAG) <= 15 : s.guess === stepOf(s).answer);

function settle(s, events) {
  if (s.judged || !evidence(s)) return events;
  s.judged = true;
  if (stepOf(s).options.length && !stepOf(s).puzzle) events.push({ name: "guess-checked", data: { job: s.job, step: s.step + 1, choice: stepOf(s).flag ? s.flag : s.guess, correct: guessedRight(s) ? 1 : 0 }, kind: "result" });
  if (lastStep(s) && !s.finished.includes(s.job)) {
    s.finished = [...s.finished, String(s.job)].sort().join("");
    events.push({ name: "job-done", data: { job: s.job, finished: s.finished.length }, kind: "goal" });
    if (s.finished.length === JOB_IDS.length) events.push({ name: "all-done", data: {}, kind: "goal" });
  }
  return events;
}
/** After heat() has written a line: does it answer the question? */
export function afterLog(s) {
  const e = logOf(s).at(-1);
  s.last = "log";
  const events = [{ name: "rate-measured", data: { activity: round(e.activity * 100), temperature: e.T, pH: 6.8 }, kind: "result" }];
  if (e.T === 100) events.push({ name: "denatured", data: { temperature: 100, active: e.alive }, kind: "action" });
  return settle(s, events);
}

// ---------- what can be done now ----------
export function actions(s) {
  const step = stepOf(s), out = [], add = (id, label, group = "do", primary = false) => out.push({ id, label, group, primary });
  const open = s.guess > 0 || !step.options.length;
  if (step.flag ? !s.guess : !open || (step.puzzle && !s.judged)) step.options.forEach((o, i) => add(`g${i + 1}`, o, "guess", !!step.flag));
  if (s.judged) {
    if (!lastStep(s)) add("next", "Tiếp", "flow", true);
    else if (s.job < 6) add("next", "Việc tiếp theo", "flow", true);
  }
  if (!open) return out;
  if (s.job === 1 && s.step === 0) for (const p of ["S", "C", "P"]) add(`try-${p}`, `Đưa ${PIECES[p].name.toLowerCase()} vào enzyme`);
  if (s.job === 1 && s.step === 1 && s.fed < 100) { add("feed", "Đưa 1 chuỗi tinh bột vào"); if (s.fed >= 2) add("auto", "Chạy tới 100 chuỗi", "do", true); }
  if (s.job === 2 && s.step < 2) {
    for (const [id, b] of Object.entries(BATHS)) if (id !== s.bath && (id !== "boil" || s.step === 1)) add(id, `Đưa ống vào ${b.name.toLowerCase()} ${b.T} °C`);
    if (s.alive < 1 && !s.judged) add("fresh", "Lấy ống enzyme mới");
  }
  if (s.job === 4) {
    if (s.step === 2 && !s.I) add("inhibit", "Thả chất ức chế vào khay");
    else if (s.S < MAX_S) add("scoop", `Đổ thêm ${SCOOP} phần cơ chất`);
    if (s.step === 1 && s.E < MORE_E) add("jar", "Thêm 6 enzyme");
  }
  if (s.job === 5) {
    if (canMove(s)) {
      if (s.step === 0) for (const f of ["water", "amylase"]) if (s.fill !== f) add(`fill-${f}`, `Đổ ${FILLS[f]} vào ống 4`);
      add("wait", "Đợi 10 phút", "do", true);
    }
    if (s.step && s.guess && !(s.step === 2 && !s.runs.includes(","))) for (const i of [1, 2, 3, 4]) if (!s.read.includes(i)) add(`drop${i}`, `Nhỏ iodine vào giọt của ống ${i}`);
  }
  if (s.job === 6) {
    if (!s.served) {
      for (const f of Object.keys(FRUITS)) if (s.fruit !== f) add(`fruit-${f}`, `Cho ${FRUITS[f].mid} vào khuôn`);
      for (const p of powdersOf(s)) if (s.powder !== p) add(`powder-${p}`, `Cho ${POWDERS[p].mid} vào khuôn`);
      if (s.fruit !== "none" && s.powder !== "none") add("chill", "Cất tủ lạnh 4 giờ", "do", true);
    } else add("empty", "Rửa khuôn, làm mẻ khác");
  }
  return out;
}

const NUM = { S: 1, C: 2, P: 3, ice: 0, warm: 37, boil: 100, fresh: 1, boiled: 3, gelatin: 1, double: 2, agar: 3 };
/** Do one thing. Returns the events to report, or null when it is not possible now. */
export function act(s, id) {
  if (!actions(s).some(a => a.id === id)) return null;
  const ev = [], say = (name, data, kind = "action") => ev.push({ name, data, kind }), [head, tail] = id.split("-");
  s.last = id;
  if (/^g\d$/.test(id)) {
    const k = Number(id[1]), step = stepOf(s);
    if (step.puzzle) {
      if (!points(s).some(p => p.y >= 0.8)) { s.last = "few"; return ev; }
      const right = k === step.answer;
      say("guess-checked", { job: 3, step: s.step + 1, choice: k, correct: right ? 1 : 0 }, "result");
      if (!right) return ev;
      s.guess = k;
      return settle(s, ev);
    }
    s.guess = k;
    say("guessed", { job: s.job, step: s.step + 1, choice: step.flag ? s.flag : k });
  } else if (id === "next") {
    if (lastStep(s)) begin(s, s.job + 1); else setup(s, s.step + 1);
  } else if (head === "try") {
    if (!s.tried.includes(tail)) s.tried += tail;
    say("piece-offered", { piece: NUM[tail], fits: tail === "S" ? 1 : 0 });
  } else if (id === "feed") {
    s.fed += 1;
    say("piece-offered", { piece: 1, fits: 1 });
  } else if (id === "auto") s.fed = 100;
  else if (BATHS[id]) { s.bath = id; say("tube-moved", { temperature: BATHS[id].T }); }
  else if (id === "fresh") { s.bath = "warm"; s.temp = 37; s.alive = 1; s.log = "37:100"; say("new-enzyme", {}); }
  else if (id === "scoop" || id === "jar" || id === "inhibit") {
    if (id === "jar") s.E = MORE_E; else if (id === "inhibit") s.I = MORE_I; else s.S = Math.min(MAX_S, s.S + SCOOP);
    const p = `${s.S}/${s.E}${s.I ? `/${s.I}` : ""}`;
    if (!s.pts.split(",").includes(p)) s.pts = `${s.pts},${p}`;
    say("rate-measured", { rate: round(rateNow(s)), substrate: s.S, enzyme: s.E, inhibitor: s.I ? 1 : 0 }, "result");
  } else if (head === "fill") { s.fill = tail; say("control-filled", { amylase: tail === "amylase" ? 1 : 0 }); }
  else if (id === "wait") {
    if (waitProblem(s)) { s.last = "plan"; if (!s.step) say("plan-checked", { fair: 0 }, "result"); return ev; }
    s.runs = [...runsOf(s), [1, 2, 3, 4].map(i => BATHS[s[`bath${i}`]].letter).join("")].join(",");
    s.read = "";
    if (!s.step) { say("plan-checked", { fair: 1 }, "result"); setup(s, 1); }
  } else if (head.startsWith("drop")) {
    const i = Number(id[4]), t = tube(s, i);
    s.read += i;
    say("iodine-read", { tube: i, starchLeft: round(t.starch * 100), enzymeIntact: round(t.alive * 100) }, "result");
  } else if (head === "fruit") s.fruit = tail;
  else if (head === "powder") s.powder = tail;
  else if (id === "chill") {
    const c = `${s.fruit}+${s.powder}`, r = jelly(s.fruit, s.powder);
    s.served = true;
    if (!combos(s).includes(c)) s.tested = [...combos(s), c].join(",");
    say("jelly-checked", { fruit: { fresh: 1, ice: 2, boiled: 3 }[s.fruit], powder: NUM[s.powder], set: r.set ? 1 : 0 }, "result");
  } else if (id === "empty") { s.fruit = "none"; s.powder = "none"; s.served = false; }
  return settle(s, ev);
}

// ---------- what the seller says ----------
const listGains = s => { const p = points(s).filter(q => q.E === START_E && q.x <= FLAT_S).sort((a, b) => a.x - b.x); return p.slice(1).map((q, i) => `+${vn(q.y - p[i].y)}`).join(", "); };
function verdict(s) {
  const near = a => points(s).filter(p => a(p.x)).at(-1);
  switch (`${s.job}.${s.step}`) {
    case "1.0": return "Chỉ tinh bột khớp và bị cắt. Đó là tính đặc hiệu: mỗi enzyme thường chỉ tác động lên một hoặc vài cơ chất giống nhau. Cơ thể ta không tạo ra enzyme cắt cellulose trong rau.";
    case "1.1": return "100 chuỗi thành 200 maltose, enzyme trước là 1, sau vẫn là 1. Nó hạ năng lượng hoạt hoá nên phản ứng nhanh hơn; không bị dùng mất, cũng không đổi lượng sản phẩm cuối cùng.";
    case "2.0": return "Về 37 °C, hoạt tính lại đủ 100 %. Lạnh chỉ làm enzyme chậm đi chứ không phá nó. Vì vậy tủ lạnh chỉ giữ cho thức ăn lâu hỏng hơn.";
    case "2.1": return "Nguội rồi vẫn 0 %. Nước sôi làm chuỗi protein bung ra, trung tâm hoạt động mất hình dạng: enzyme bị biến tính. Enzyme là phân tử, không sống, nên không nói là nó “chết”.";
    case "2.2": { const h = near(x => x >= 45 && x <= 55); return `Ở ${vn(h.x)} °C chỉ được ${pct(h.y)}. Amylase nước bọt nhanh nhất quanh 37 °C: nhiệt độ tối ưu của nó. Enzyme khác thì khác: ở vi khuẩn suối nước nóng có thể trên 70 °C.`; }
    case "3.0": { const h = near(x => x <= 3); return `Ở pH ${vn(h.x, 1)}, hoạt tính ${pct(h.y)}. Quá acid thì trung tâm hoạt động đổi hình, cơ chất không khớp nữa. pH lệch nhiều còn có thể làm enzyme biến tính luôn.`; }
    case "3.1": return "X là pepsin của dạ dày, pH tối ưu khoảng 2. Đổi chỗ cho nhau, pepsin lên miệng hay amylase xuống dạ dày, thì cả hai đều gần như ngừng.";
    case "3.2": return "Y là trypsin của ruột non, pH tối ưu khoảng 8. Mỗi enzyme có pH tối ưu riêng, thường hợp với nơi nó làm việc.";
    case "4.0": return `Em đoán ${vn(s.flag)}, đo được ${vn(TRUE_FLAG)}. Muôi nào cũng như nhau mà tốc độ tăng ít dần: ${listGains(s)}. Trung tâm hoạt động đã bận gần hết, cơ chất thừa phải chờ.`;
    case "4.1": { const a = rate({ ...bench, S: s.S, E: START_E }), b = rate({ ...bench, S: s.S, E: MORE_E }); return `Từ ${vn(a, 1)} lên ${vn(b, 1)} chuỗi mỗi phút: gấp đôi enzyme thì nhanh gấp đôi. Còn chỉ đổ cơ chất, 6 enzyme không bao giờ vượt được ${vn(K_CAT * START_E)}.`; }
    case "4.2": return `Từ ${vn(rateNow(s, { S: FLAT_S, I: 0 }))} tụt còn ${vn(rateNow(s, { S: FLAT_S }))}: chất ức chế chiếm trung tâm hoạt động. Thêm cơ chất thì lên lại ${vn(rateNow(s))}, vậy enzyme không hỏng, chỉ bị tranh chỗ. Chất hoạt hoá thì ngược lại: giúp enzyme nhanh hơn.`;
    case "5.1": return "Chỉ ống 37 °C có amylase chuyển vàng nâu: tinh bột gần như hết. Ống đối chứng cũng ấm mà vẫn xanh đen, vậy chính amylase đã cắt tinh bột.";
    case "5.2": return "Ống từng ngâm đá hết xanh đen: enzyme chỉ chậm lại, ấm lên là làm tiếp. Ống từng đun sôi vẫn xanh đen: enzyme đã biến tính, về ấm cũng không lại.";
    case "6.0": return "Đông rồi! Đun sôi làm bromelain biến tính nên gelatin còn nguyên. Dứa hộp đã qua đun nóng nên cũng đông được với gelatin.";
    default: return "Đông rồi mà dứa vẫn tươi! Agar là polysaccharide, không phải protein, nên bromelain không cắt được. Lại là tính đặc hiệu.";
  }
}
const ON_JELLY = {
  liquid: { fresh: "Lỏng như nước: bromelain trong dứa tươi đã cắt gần hết gelatin.", ice: "Vẫn lỏng. Ướp đá chỉ làm bromelain chậm lại, trộn vào hỗn hợp ấm là nó lại cắt gelatin.", double: "Gấp đôi gelatin vẫn lỏng: bromelain cắt xong chỗ này lại cắt chỗ khác, không hao đi." },
  set: { protein: "Đông rồi! Bromelain đã biến tính khi đun sôi nên gelatin còn nguyên.", agar: "Đông rồi! Agar không phải protein, bromelain không cắt được." },
};
/** The line the learner reads now: { text, tone }. tone: ask, do, good, warn. */
export function message(s) {
  const step = stepOf(s), key = `${s.job}.${s.step}`, line = (text, tone = "do") => ({ text, tone });
  if (s.judged && (s.job !== 6 || (s.served && solves(s, `${s.fruit}+${s.powder}`)))) {
    const right = guessedRight(s), lead = step.puzzle ? "Đúng rồi! " : step.flag ? (right ? "Sát lắm! " : "") : right ? "Em đoán đúng! " : "Không như em đoán. ";
    return line(lead + verdict(s), right ? "good" : "warn");
  }
  if (step.puzzle) {
    const p = points(s).at(-1), name = s.step === 1 ? "X" : "Y";
    if (s.last === "few") return line("Chưa đủ số đo: chưa có ống nào đạt từ 80 %. Kéo ống sang pH khác đo thêm rồi hãy trả lời.", "warn");
    if (/^g\d$/.test(s.last)) { const h = HOME_PH[Number(s.last[1]) - 1]; return line(`Chưa đúng: ở pH ${vn(h, 1)}, ${name} chỉ đạt ${pct(reading(s, h))}. Nhìn lại xem ống nào chạy nhanh nhất.`, "warn"); }
    if (p && s.last === "measure") return line(p.y >= 0.8 ? `pH ${vn(p.x, 1)}: ${pct(p.y)}, nhanh đấy! ${name} làm việc ở đâu? Chọn một nơi bên dưới.` : `pH ${vn(p.x, 1)}: ${pct(p.y)}. ${p.y < 0.2 ? `Ở đây ${name} chạy rất chậm` : "Còn nơi nhanh hơn"}, thử pH khác xem.`);
    return line(step.ask, "ask");
  }
  if (step.options.length && !s.guess) return line(step.ask, "ask");
  const p = s.last;
  switch (key) {
    case "1.0": return p.startsWith("try-") ? line(PIECES[p[4]].note) : line("Kéo từng chuỗi thả vào chỗ lõm của enzyme (trung tâm hoạt động), xem chuỗi nào khớp.");
    case "1.1": return line(s.fed < 2 ? "Kéo chuỗi tinh bột vào enzyme. Đếm xem: cơ chất vào, sản phẩm ra, còn enzyme thì sao?" : `Đã cắt ${s.fed} chuỗi, vẫn phân tử enzyme ấy. Kéo tiếp, hoặc bấm Chạy tới 100 chuỗi.`);
    case "2.0": { const cold = logOf(s).some(e => e.T === 0);
      return line(cold ? `Ở 0 °C hoạt tính chỉ còn ${pct(tempFactor(0))}: phân tử chuyển động chậm, ít gặp nhau. Giờ kéo ống về nước ấm xem sao.` : "Kéo ống nghiệm từ nước ấm sang chậu nước đá, đợi ống lạnh hẳn."); }
    case "2.1": {
      if (logOf(s).some(e => e.T === 100)) return line("Hoạt tính 0 %: các chuỗi protein bung ra hết. Giờ kéo ống về nước ấm, xem enzyme có cuộn lại không.");
      if (s.alive < 1 && s.bath !== "boil") return line(`Ống chưa kịp nóng hẳn: còn ${pct(s.alive)} enzyme nguyên dạng. Càng nóng, càng lâu thì hỏng càng nhiều. Đun lại cho sôi hẳn nhé.`);
      return line(s.bath === "boil" ? "Đang nóng lên… nhìn các enzyme trong khay kìa." : "Kéo ống nghiệm sang nồi nước sôi. Người lớn làm phần này khi thí nghiệm thật."); }
    case "2.2": { const q = points(s).at(-1), xs = points(s).map(o => o.x), lack = [!xs.some(x => x <= 30) && "một chỗ mát, dưới 30 °C", !xs.some(x => x >= 45 && x <= 55) && "một chỗ quanh 50 °C"].filter(Boolean).join(" và ");
      return line(p === "measure" ? `${vn(q.x)} °C: ${pct(q.y)}.${q.x > T_DENATURE ? ` Sau 5 phút còn ${pct(survive(q.x, ASSAY))} enzyme nguyên dạng.` : ""} Đo thêm ${lack} nhé.` : `Kéo ống dọc thước nhiệt độ. Mỗi lần thả là một ống mới, đo trong 5 phút đầu. Hãy đo ${lack}.`); }
    case "3.0": { const q = points(s).at(-1); return line(p === "measure" ? `pH ${vn(q.x, 1)}: ${pct(q.y)}. Kéo tiếp về phía acid, tới khoảng pH 2 của dạ dày.` : "Kéo ống nghiệm dọc thước pH về phía acid, tới khoảng pH 2 của dạ dày."); }
    case "4.0": { const q = points(s).at(-1); return line(p === "scoop" ? `${vn(q.x)} phần cơ chất: ${vn(q.y)} chuỗi mỗi phút.${q.x === 8 ? ` Em đoán ${vn(s.flag)}.` : ""} Đổ thêm xem tốc độ có tăng mãi không.` : "Múc cơ chất đổ vào khay. Muôi nào cũng 4 phần như nhau."); }
    case "4.1": return p === "scoop" ? line(`${vn(s.S)} phần cơ chất: ${vn(rateNow(s), 1)} chuỗi mỗi phút, còn xa mới gấp đôi. Thử thả thêm enzyme.`) : line("Thử đi: đổ thêm cơ chất, hoặc thả thêm 6 enzyme vào khay.");
    case "4.2": return line(!s.I ? "Kéo bát chất ức chế thả vào khay, nhìn xem nó chui vào đâu." : p === "scoop" ? `${vn(s.S)} phần cơ chất: ${vn(rateNow(s))} chuỗi mỗi phút, đang lên lại. Đổ thêm nữa nhé.` : `Tụt còn ${vn(rateNow(s))} chuỗi mỗi phút: chất ức chế ngồi trong trung tâm hoạt động. Giờ đổ thêm cơ chất, tốc độ có lên lại không?`);
    case "5.0": return p === "plan" ? line(planProblem(s) || step.ask, "warn") : line(planProblem(s) ? step.ask : "Ba ống amylase chỉ khác nhau nhiệt độ, ống 4 chỉ khác ống 37 °C ở chỗ không có amylase: so sánh được rồi. Bấm Đợi 10 phút.");
    case "5.1": { const i = Number(p[4]); return p.startsWith("drop") ? line(`Giọt của ống ${i}: ${iodine(tube(s, i).starch)}. ${tube(s, i).starch >= 0.3 ? "Còn nhiều tinh bột." : "Tinh bột gần như hết."} Thử nốt các giọt khác.`) : line("Kéo ống nhỏ giọt iodine tới từng giọt trên khay sứ, hoặc chạm vào giọt."); }
    case "5.2": { const pair = pairOf(s), away = pair.filter(i => s[`bath${i}`] !== "warm");
      if (s.runs.includes(",")) return line(`Nhỏ iodine vào giọt mới của ống ${pair.filter(i => !s.read.includes(i)).join(" và ống ")}.`);
      if ([1, 2, 3, 4].some(i => s[`bath${i}`] === "rack")) return line("Còn ống trên giá. Đặt cả bốn ống vào chậu, hai ống kia về nước ấm 37 °C.", "warn");
      if (away.length) return line(`Kéo ống ${away.join(" và ống ")} về chậu nước ấm 37 °C rồi bấm Đợi 10 phút.`, p === "plan" ? "warn" : "do");
      return line("Cả hai ống đã về 37 °C. Bấm Đợi 10 phút."); }
    default: {
      const raw = s.step && s.fruit === "boiled";
      if (s.served) { const r = jelly(s.fruit, s.powder); return r.set ? line(ON_JELLY.set[POWDERS[s.powder].protein ? "protein" : "agar"] + (raw ? " Nhưng khách này muốn dứa không đun: rửa khuôn, thử cách khác." : "")) : line(`${ON_JELLY.liquid[s.powder === "double" ? "double" : s.fruit]} Rửa khuôn, thử cách khác.`, "warn"); }
      const t = s.fruit === "none" ? (s.powder === "none" ? "Kéo một loại dứa và một loại bột vào khuôn, rồi cất tủ lạnh." : "Thêm một loại dứa vào khuôn.") : s.powder === "none" ? "Thêm một loại bột làm đông vào khuôn." : "Đủ rồi! Bấm Cất tủ lạnh 4 giờ, xem có đông không.";
      return line(t + (raw ? " Nhớ là khách này muốn dứa tươi, không đun." : ""));
    }
  }
}
/** The number that matters now, for the panel. */
export function readout(s) {
  if (s.job === 1) return s.step ? `${s.fed} chuỗi đã cắt, 1 enzyme` : `${s.tried.length}/3 chuỗi đã thử`;
  if (s.job === 2) return s.step < 2 ? `${vn(s.temp)} °C, hoạt tính ${pct(tempFactor(s.temp) * s.alive)}` : s.guess ? `${vn(s.setT)} °C, hoạt tính ${pct(assay(s.setT))}` : "đoán trước đã";
  if (s.job === 3) return canMeasure(s) ? `pH ${vn(s.pH, 1)}, hoạt tính ${pct(reading(s, s.pH))}` : "đoán trước đã";
  if (s.job === 4) return `${vn(rateNow(s), 1)} chuỗi mỗi phút`;
  if (s.job === 5) return s.runs ? `${s.runs.split(",").length * STARCH.wait} phút, đã thử ${s.read.length}/4 giọt` : "chưa đợi";
  return s.served ? (jelly(s.fruit, s.powder).set ? "thạch đông" : "thạch lỏng") : "chưa cất tủ lạnh";
}

// ---------- state from the host ----------
/** Rebuild a state from untrusted input: whatever does not fit together falls back to the start of its step. */
export function sanitize(inc, base = initialState()) {
  const s = base, int = (v, lo, hi) => (Number.isInteger(v) && v >= lo && v <= hi ? v : lo), str = v => (typeof v === "string" ? v.slice(0, 400) : "");
  const uniq = (v, ok) => [...new Set(str(v))].filter(c => ok.includes(c)).join("");
  s.finished = [...uniq(inc.finished, "123456")].sort().join("");
  s.dough = own(DOUGH, inc.dough, "jade");
  begin(s, int(inc.job, 1, 6));
  setup(s, int(inc.step, 0, JOBS[s.job].steps.length - 1));
  if (s.job === 5) {
    const runs = str(inc.runs).split(",").filter(r => /^[IWB]{4}$/.test(r)).slice(0, MAX_RUNS);
    const place = r => [1, 2, 3, 4].forEach(i => (s[`bath${i}`] = BATH_OF[r[i - 1]]));
    s.fill = "water";
    if (runs.length) place(runs[0]);
    if (!s.step || !runs.length || planProblem(s)) {
      setup(s, 0); s.fill = own(FILLS, inc.fill, "none");
      for (const i of [1, 2, 3, 4]) s[`bath${i}`] = own({ rack: 1, ...BATHS }, inc[`bath${i}`], "rack");
      if (inc.last === "plan") s.last = "plan";
      return s;
    }
    s.runs = runs[0];
    if (s.step === 2 && int(inc.guess, 0, 3) && runs[1] && pairOf(s).every(i => runs[1][i - 1] === "W")) { s.runs = `${runs[0]},${runs[1]}`; place(runs[1]); }
  }
  s.guess = int(inc.guess, 0, Math.max(0, stepOf(s).options.length));
  const step = stepOf(s), list = str(inc.pts).split(",").filter(Boolean).map(Number).filter(Number.isFinite);
  if (step.puzzle && s.guess !== step.answer) s.guess = 0;
  if (s.job === 5 && s.step === 2 && !s.runs.includes(",")) s.read = "1234"; // the drops of the first run are still on the tile
  if (s.job === 4) s.flag = snap(inc.flag, RANGE.flag);
  if (s.job === 6 && (s.guess || s.step)) { // the notebook; before the second guess it holds only what the first step had to offer
    const known = c => { const [f, p, more] = c.split("+"); return more === undefined && Object.hasOwn(FRUITS, f) && powdersOf({ step: s.guess ? s.step : 0 }).includes(p); };
    s.tested = [...new Set(str(inc.tested).split(",").filter(known))].join(",");
  }
  if (s.guess || step.puzzle) {
    if (s.job === 1) { if (s.step) s.fed = int(inc.fed, 0, 100); else s.tried = uniq(inc.tried, "SCP"); }
    if (s.job === 2 && s.step < 2) {
      let top = 100;
      const log = str(inc.log).split(",").filter(e => /^(0|37|100):\d{1,3}$/.test(e) && (s.step || !e.startsWith("100"))).slice(-8).map(e => e.split(":").map(Number));
      const ok = log.filter(([T, a]) => { if (a > top || (T === 100 && a) || (!s.step && a < 100)) return false; top = a; return true; });
      if (ok.length) { s.log = ok.map(e => e.join(":")).join(","); s.alive = top / 100; const T = ok.at(-1)[0]; s.temp = T; s.bath = Object.keys(BATHS).find(b => BATHS[b].T === T); }
      // on the way between two baths: no hotter than this step allows, and never more intact than the last line of the log
      const bath = own(BATHS, inc.bath, s.bath), hot = s.step ? 100 : 37;
      if (BATHS[bath].T <= hot) { s.bath = bath; if (Number.isFinite(inc.temp)) s.temp = clamp(inc.temp, 0, hot); }
      if (s.step && Number.isFinite(inc.alive)) s.alive = clamp(inc.alive, 0, top ? Math.min(1, (top + 0.5) / 100) : 0);
    }
    if (s.job === 3 || (s.job === 2 && s.step === 2)) {
      const key = s.job === 3 ? "pH" : "setT", r = RANGE[key];
      const ok = [...new Set(list.filter(x => x >= r.min && x <= r.max).map(x => snap(x, r)))].slice(-24);
      if (ok.length) s.pts = ok.join(",");
      if (Number.isFinite(inc[key])) s[key] = snap(inc[key], r);
      if (step.puzzle && s.guess && !points(s).some(p => p.y >= 0.8)) s.guess = 0;
    }
    if (s.job === 4) {
      if (s.step === 2 && inc.I === MORE_I) s.I = MORE_I;
      if (s.step === 1 && inc.E === MORE_E) s.E = MORE_E;
      if (s.step < 2 || s.I) s.S = Math.round(clamp(inc.S, s.S, MAX_S) / SCOOP) * SCOOP;
      // the points measured so far, as far as they could have been
      const could = p => /^\d+\/(6|12)(\/4)?$/.test(p) && (([S, E, I]) => S >= SCOOP && S <= s.S && S % SCOOP === 0 && E <= s.E && (I === undefined || (s.I && S >= FLAT_S && E === START_E)) && (S <= FLAT_S || E === MORE_E || I || s.step < 2))(p.split("/").map(Number));
      s.pts = [...new Set([...s.pts.split(","), ...str(inc.pts).split(",").filter(could), `${s.S}/${s.E}${s.I ? `/${s.I}` : ""}`])].join(",");
    }
    if (s.job === 5) {
      if (canMove(s)) for (const i of [1, 2, 3, 4]) s[`bath${i}`] = own({ rack: 1, ...BATHS }, inc[`bath${i}`], s[`bath${i}`]);
      if (s.step === 1 || s.runs.includes(",")) s.read = uniq(inc.read, "1234");
    }
    if (s.job === 6) {
      s.fruit = own(FRUITS, inc.fruit, "none"); s.powder = powdersOf(s).includes(inc.powder) ? inc.powder : "none";
      s.served = inc.served === true && combos(s).includes(`${s.fruit}+${s.powder}`);
    }
  }
  if (typeof inc.last === "string" && /^(try-[SCP]|measure|scoop|jar|inhibit|drop[1-4]|log|few|plan)$/.test(inc.last)) s.last = inc.last;
  if (s.last.startsWith("try-") && !s.tried.includes(s.last[4])) s.last = "";
  if (s.last.startsWith("drop") && !s.read.includes(s.last[4])) s.last = "";
  if (s.last === "measure" && !canMeasure(s)) s.last = "";
  s.judged = evidence(s);
  if (s.judged && lastStep(s) && !s.finished.includes(s.job)) s.finished = [...s.finished, String(s.job)].sort().join("");
  return s;
}
