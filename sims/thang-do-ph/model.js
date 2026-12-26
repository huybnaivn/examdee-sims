// The pH detective: what the pH number means and how it moves. Everything at 25 °C. Pure logic, no DOM.
//
// One computation gives every pH on screen: the charge balance of the water,
//   [H⁺] + net = [OH⁻] + [CH₃COO⁻] + [HCO₃⁻] + 2[CO₃²⁻],   [OH⁻] = Kw / [H⁺],
// where `net` is the charge of the strong ions left over (Na⁺, Ca²⁺ positive; Cl⁻, SO₄²⁻ negative).
// Water's own ions are always in it, so an acid diluted for ever ends at 7 and never crosses it.
// A solution is { net, acetic, carbonate } in mol/L; mixing adds amounts of substance and volumes.
// Activity coefficients are 1 and volumes are additive, as in the textbook.

export const KW = 1e-14; // [H⁺]·[OH⁻], (mol/L)²
export const KA_ACETIC = 1.75e-5;
export const KA_CARBONIC = [10 ** -6.35, 10 ** -10.33];

const clamp = (v, lo, hi) => Math.min(hi, Math.max(lo, v));
const round = (v, digits) => Math.round(v * 10 ** digits) / 10 ** digits;
const vn = (n, digits = 1) => n.toFixed(digits).replace(".", ",").replace("-", "−");
const cap = t => t[0].toUpperCase() + t.slice(1);
const known = (table, key, fallback) => (typeof key === "string" && Object.hasOwn(table, key) ? key : fallback);

/** [H⁺] (mol/L) when strong solutes contribute `c` mol/L net H⁺ and water stays in equilibrium: h − Kw/h = c. */
export function hydronium(c) {
  const root = Math.sqrt(c * c + 4 * KW);
  return c >= 0 ? (c + root) / 2 : KW / ((root - c) / 2); // avoid cancellation on the base side
}

/** Mean charge (negative) carried by one dissolved carbonate at this [H⁺]. */
const carbonateCharge = h => {
  const [k1, k2] = KA_CARBONIC;
  return (k1 * h + 2 * k1 * k2) / (h * h + k1 * h + k1 * k2);
};

/** { pH, h, oh } of a solution, concentrations in mol/L. */
export function ions({ net = 0, acetic = 0, carbonate = 0 }) {
  let h;
  if (!acetic && !carbonate) h = hydronium(-net);
  else {
    // charge imbalance, rising with [H⁺]; its zero is the answer
    const f = x => x + net - KW / x - (acetic * KA_ACETIC) / (KA_ACETIC + x) - carbonate * carbonateCharge(x);
    let [lo, hi] = [-2, 16]; // bounds in pH
    for (let i = 0; i < 60; i++) {
      const mid = (lo + hi) / 2;
      if (f(10 ** -mid) > 0) lo = mid; // too much H⁺: the pH is higher
      else hi = mid;
    }
    h = 10 ** -((lo + hi) / 2);
  }
  return { pH: -Math.log10(h), h, oh: KW / h };
}

/** Pour [solution, volume] portions together: amounts of substance add, so do volumes. */
export function mix(portions) {
  const total = portions.reduce((sum, [, v]) => sum + v, 0);
  const out = {};
  for (const key of ["net", "acetic", "carbonate"]) out[key] = portions.reduce((sum, [sol, v]) => sum + (sol[key] ?? 0) * v, 0) / total;
  return out;
}

export const WATER = { net: 0 };
/** One part of the solution made up to `times` parts with pure water. */
export const dilute = (sol, times) => mix([[sol, 1], [WATER, times - 1]]);

/** "acid" | "neutral" | "base". Neutral means 7 to the two decimals shown on screen. */
export const classify = pH => (Math.abs(pH - 7) < 0.005 ? "neutral" : pH < 7 ? "acid" : "base");
export const SIDES = ["acid", "neutral", "base"]; // tray 1, 2, 3
export const SIDE_NAMES = { acid: "acid", neutral: "trung tính", base: "base" };

// ---------- ways to look at a pH ----------
// Bands are [from, to, colour name]. A colour only gives a range; the meter gives a number to 0,1.
const CABBAGE_BANDS = [[0, 3, "đỏ"], [3, 5, "hồng"], [5, 7.5, "tím"], [7.5, 9, "xanh lam"], [9, 11.5, "xanh ngọc"], [11.5, 13, "xanh lục"], [13, 14, "vàng"]];
const PAPER_NAMES = ["đỏ", "đỏ", "đỏ cam", "da cam", "da cam", "vàng cam", "vàng", "xanh lục", "xanh lục đậm", "xanh lam lục", "xanh lam", "xanh lam", "chàm", "tím", "tím"];
const STOPS = {
  cabbage: [[0, [206, 24, 48]], [2, [216, 40, 78]], [3.6, [218, 86, 148]], [5, [178, 84, 172]], [6.4, [136, 80, 178]], [7, [110, 82, 186]], [8, [58, 104, 192]], [9.2, [32, 134, 166]], [10.6, [26, 146, 120]], [12, [78, 160, 70]], [13, [172, 184, 48]], [14, [232, 202, 50]]],
  paper: [[0, [200, 28, 40]], [2, [222, 62, 40]], [3.5, [236, 124, 38]], [5, [244, 176, 40]], [6, [234, 204, 52]], [7, [98, 166, 66]], [8, [42, 140, 92]], [9, [34, 126, 142]], [10.5, [42, 98, 180]], [12, [70, 70, 164]], [14, [96, 40, 128]]],
  litmus: [[0, [210, 54, 70]], [5, [210, 54, 70]], [6.5, [132, 84, 168]], [8, [52, 92, 200]], [14, [52, 92, 200]]],
  phenol: [[0, [236, 240, 244]], [8.2, [236, 240, 244]], [10, [226, 58, 146]], [14, [206, 36, 126]]],
};
export const TOOLS = {
  cabbage: { name: "Nước bắp cải tím", mid: "nước bắp cải tím", bit: 1 },
  paper: { name: "Giấy pH", mid: "giấy pH", bit: 2 },
  litmus: { name: "Quỳ tím", mid: "quỳ tím", bit: 4 },
  phenol: { name: "Phenolphthalein", mid: "phenolphthalein", bit: 8 },
  meter: { name: "Máy đo pH", mid: "máy đo pH", bit: 16 },
};
export const TOOL_IDS = Object.keys(TOOLS);
const ALL_TOOLS = 31;

/** [r, g, b] of an indicator at a pH; the meter has no colour of its own and borrows the cabbage scale. */
export function colorAt(tool, pH) {
  const stops = STOPS[tool] ?? STOPS.cabbage;
  const p = clamp(pH, 0, 14);
  const i = Math.max(1, stops.findIndex(([at]) => at >= p));
  const [[p0, c0], [p1, c1]] = [stops[i - 1], stops[i]];
  return c0.map((v, k) => Math.round(v + ((c1[k] - v) * (p - p0)) / (p1 - p0)));
}

/** What a tool tells: { lo, hi, exact, colour }. The true pH always lies in [lo, hi] (±0,05 for the meter). */
export function reading(tool, pH) {
  if (tool === "meter") return { lo: round(pH, 1), hi: round(pH, 1), exact: true, colour: "" };
  if (tool === "paper") {
    const n = clamp(Math.round(pH), 0, 14);
    return { lo: Math.max(0, n - 0.5), hi: Math.min(14, n + 0.5), exact: false, colour: PAPER_NAMES[n] };
  }
  let bands = CABBAGE_BANDS;
  if (tool === "litmus") bands = [[0, 5, "đỏ"], [5, 8, "tím"], [8, 14, "xanh"]];
  if (tool === "phenol") bands = [[0, 8.2, "không màu"], [8.2, 10, pH < 8.65 ? "hồng rất nhạt" : "hồng"], [10, 14, "hồng đậm"]];
  const [lo, hi, colour] = bands.find(b => pH <= b[1]) ?? bands.at(-1);
  return { lo, hi, exact: false, colour };
}

/** Everything known about a pH after the tools in `mask` (bits) were used: ranges overlap to a narrower one. */
export function evidence(mask, pH) {
  const used = TOOL_IDS.filter(id => mask & TOOLS[id].bit).map(id => reading(id, pH));
  if (!used.length) return null;
  const exact = used.find(r => r.exact);
  if (exact) return exact;
  return { lo: Math.max(...used.map(r => r.lo)), hi: Math.min(...used.map(r => r.hi)), exact: false };
}

/** "acid" | "neutral" | "base", or null while the evidence still allows more than one. */
export function sideOf(e) {
  if (!e) return null;
  if (e.exact) return Math.abs(e.lo - 7) < 0.05 ? "neutral" : e.lo < 7 ? "acid" : "base";
  return e.hi <= 7 ? "acid" : e.lo >= 7 ? "base" : null;
}

export const evidenceText = e => (e.exact ? `pH ${vn(e.lo)}` : `pH khoảng ${vn(e.lo, e.lo % 1 ? 1 : 0)}–${vn(e.hi, e.hi % 1 ? 1 : 0)}`);

// ---------- job 1: the kitchen shelf ----------
// Typical values; each home's bottle differs (see `range`). Those with a `mix` are computed from it.
export const JARS = [
  { id: "lemon", name: "Nước chanh", short: "chanh", pH: 2.3, range: "2–3", why: "Trong chanh có citric acid." },
  { id: "vinegar", name: "Giấm ăn", short: "giấm", mix: { acetic: 0.5 }, range: "2,5–3", why: "Trong giấm có acetic acid." },
  { id: "rain", name: "Nước mưa", short: "mưa", pH: 5.6, range: "khoảng 5,6", why: "Mưa hòa tan khí CO₂ của không khí nên hơi acid." },
  { id: "milk", name: "Sữa tươi", short: "sữa", pH: 6.6, range: "6,5–6,7", why: "Sữa gần trung tính nhưng vẫn hơi acid." },
  { id: "water", name: "Nước tinh khiết", short: "nước", mix: WATER, range: "7", why: "H⁺ và OH⁻ trong nước tinh khiết bằng nhau." },
  { id: "soda", name: "Nước baking soda", short: "soda", mix: { net: 0.1, carbonate: 0.1 }, range: "8–8,5", why: "Baking soda (NaHCO₃) tan trong nước cho môi trường base yếu." },
  { id: "soap", name: "Nước xà phòng", short: "xà phòng", pH: 9.8, range: "9–10", why: "Nước xà phòng là môi trường base." },
  { id: "lime", name: "Nước vôi trong", short: "vôi trong", mix: { net: 0.025 }, range: "khoảng 12,4", why: "Nước vôi trong có Ca(OH)₂, base mạnh, ăn da." },
];
export const jarPH = i => JARS[i].pH ?? ions(JARS[i].mix).pH;
export const jarSide = i => classify(jarPH(i));

/** Test a jar with a tool. Returns the reading. The tray it stood in at the first test is the guess. */
export function testJar(s, i, tool) {
  if (!s.tests[i]) s.firsts[i] = s.trays[i];
  s.tests[i] |= TOOLS[tool].bit;
  return reading(tool, jarPH(i));
}
export const jarEvidence = (s, i) => evidence(s.tests[i], jarPH(i));
export const jarSettled = (s, i) => sideOf(jarEvidence(s, i)) !== null && SIDES[s.trays[i] - 1] === jarSide(i);
/** How many trays were guessed right before the first test, among the jars the learner tested (the two examples do not count). */
export const firstRight = s => JARS.filter((j, i) => !EXAMPLES.includes(i) && s.tests[i] && SIDES[s.firsts[i] - 1] === jarSide(i)).length;
export const EXAMPLES = [0, 6]; // lemon and soap are already done when the sim opens

/** What the detective says after testing jar i with a tool (the test is already recorded in s). */
export function testWords(s, i, tool) {
  const jar = JARS[i];
  const r = reading(tool, jarPH(i));
  const e = jarEvidence(s, i);
  const side = sideOf(e);
  const seen = r.exact ? `máy đo chỉ ${vn(r.lo)}` : `${TOOLS[tool].mid} ${r.colour === "không màu" ? "không đổi màu" : `cho màu ${r.colour}`}, ${evidenceText(r)}`;
  if (!side) return `${jar.name}: ${seen}. Khoảng này chứa cả 7 nên chưa kết luận được. ${tool === "phenol" ? "Không màu không có nghĩa là trung tính!" : "Màu chỉ để ước lượng: thử thêm máy đo."}`;
  const compare = side === "neutral" ? "đúng bằng 7: trung tính" : side === "acid" ? "nhỏ hơn 7: acid" : "lớn hơn 7: base";
  const tray = SIDES[s.trays[i] - 1];
  const next = tray === side ? jar.why : tray ? `Chưa đúng khay, kéo sang khay ${SIDE_NAMES[side].toUpperCase()}.` : `Kéo vào khay ${SIDE_NAMES[side].toUpperCase()}.`;
  // an earlier meter reading may already have decided what this colour alone leaves open
  return `${jar.name}: ${seen}${r.exact || sideOf(r) ? "" : `; máy đo đã chỉ ${vn(e.lo)}`}, ${compare}. ${next}`;
}

// ---------- jobs 2 to 4: the dilution bench ----------
// Glass 0 holds the original; each next glass holds 9 parts of water and takes 1 part of the glass before it.
export const SOURCES = {
  hcl: { name: "Hydrochloric acid HCl 0,01 mol/L", short: "HCl", key: "dilHcl", mix: { net: -0.01 } },
  vinegar: { name: "Giấm (acetic acid 0,5 mol/L)", short: "Giấm", key: "dilVinegar", mix: { acetic: 0.5 } },
  naoh: { name: "Sodium hydroxide NaOH 0,01 mol/L", short: "NaOH", key: "dilNaoh", mix: { net: 0.01 } },
};
export const MAX_DIL = 6;
export const WATER_GLASS = 7; // the glass of pure water at the end of the row
export const dilutions = (s, source = s.source) => s[SOURCES[source].key];
export const glass = (source, k) => ions(k === WATER_GLASS ? WATER : dilute(SOURCES[source].mix, 10 ** k));
export const filled = (s, k) => k === WATER_GLASS || (k >= 0 && k <= dilutions(s));

/** Carry one part from the last glass to the next one. Returns the new glass number, or 0. */
export function diluteNext(s) {
  if (dilutions(s) >= MAX_DIL) return 0;
  return ++s[SOURCES[s.source].key];
}
export function rinse(s) {
  s[SOURCES[s.source].key] = 0;
  for (const key of ["lensA", "lensB"]) if (!filled(s, s[key])) s[key] = 0;
}

/** What happened to the pH in the k-th tenfold dilution. */
export function stepWords(source, k) {
  const [a, b] = [glass(source, k - 1), glass(source, k)];
  const d = Math.abs(b.pH - a.pH);
  const from = `${SOURCES[source].short} từ pH ${vn(a.pH, 2)} ${b.pH > a.pH ? "lên" : "xuống"} ${vn(b.pH, 2)}: `;
  const ion = source === "naoh" ? "OH⁻" : "H⁺";
  if (source === "vinegar") {
    if (d < 0.65) return `${from}chỉ chừng nửa nấc! Giấm là acid yếu: thêm nước thì nó tách thêm H⁺ ra, bù lại một phần.`;
    return `${from}${vn(d, 1)} nấc. Rất loãng thì acid yếu cũng tách gần hết, nên mỗi lần pha lại đi gần đủ 1 nấc hơn.`;
  }
  if (d > 0.99) return `${from}đúng 1 nấc! Loãng 10 lần thì ${ion} còn 1/10. Mỗi nấc trên thang là 10 lần.`;
  if (d > 0.5) return `${from}chỉ ${vn(d, 1)} nấc. Dung dịch loãng tới mức ${ion} của chính nước bắt đầu đáng kể.`;
  return `${from}chỉ nhích ${vn(d, 1)} nấc. ${ion} giờ hầu hết là của chính nước, nên pH chỉ tới gần 7, không vượt qua.`;
}

/** 95 -> "95", 3162 -> "3.200": a ratio to two significant figures. */
export function times(x) {
  if (x < 9.95) return vn(x, 1).replace(/,0$/, "");
  if (x > 9.95e5) return `${vn(x / 1e6, 1).replace(/,0$/, "")} triệu`;
  const e = 10 ** (Math.floor(Math.log10(x) + 1e-6) - 1);
  return (Math.round(x / e) * e).toLocaleString("vi-VN", { maximumFractionDigits: 0 });
}

export const MAX_DOTS = 1000; // no more dots than this are drawn in one lens
/** The same tiny volume of several solutions seen through a lens: how many H⁺ and OH⁻ dots to show in each. */
export function lens(list) {
  const main = i => Math.max(i.h, i.oh);
  const unit = list.some(i => Math.abs(i.pH - 7) < 1) ? 1e-8 : Math.min(...list.map(main));
  return list.map(i => ({ h: Math.round(i.h / unit), oh: Math.round(i.oh / unit), unit }));
}

/** Two glasses compared by the ion that rules in them. */
export function compareWords(s) {
  const [a, b] = [glass(s.source, s.lensA), glass(s.source, s.lensB)];
  const [na, nb] = [vn(a.pH, 2), vn(b.pH, 2)];
  if (s.lensA === s.lensB) return "Hai kính đang soi cùng một cốc. Kéo một kính sang cốc khác.";
  const base = s.source === "naoh";
  const [hi, lo] = (base ? a.oh > b.oh : a.h > b.h) ? [a, b] : [b, a];
  const ratio = base ? hi.oh / lo.oh : hi.h / lo.h;
  const gap = Math.abs(a.pH - b.pH);
  const steps = Math.abs(gap - Math.round(gap)) < 0.001 && gap > 0.9 ? `Cách nhau ${Math.round(gap)} nấc: ${Array(Math.round(gap)).fill("10").join(" × ")}${gap > 1.5 ? ` = ${times(10 ** Math.round(gap))}` : ""} lần. ` : "";
  return `Cốc pH ${hi === a ? na : nb} có nhiều ${base ? "OH⁻" : "H⁺"} gấp ${ratio < 1.05 ? "gần 1" : times(ratio)} lần cốc pH ${hi === a ? nb : na}. ${steps}`.trim();
}

/** A number on the scale against pure water. */
export function scaleWords(n) {
  const x = times(10 ** Math.abs(7 - n));
  if (n === 7) return "pH 7, trung tính: không phải hết H⁺, mà H⁺ và OH⁻ vừa bằng nhau. Vì thế nước tinh khiết nằm giữa thang.";
  if (n === 0) return `pH 0 không phải là "không có acid": H⁺ ở đây nhiều gấp ${x} lần trong nước tinh khiết, acid rất mạnh.`;
  if (n < 7) return `pH ${n}, acid: H⁺ nhiều gấp ${x} lần trong nước tinh khiết. Bớt 1 nấc nữa là thêm 10 lần.`;
  return `pH ${n}, base: OH⁻ nhiều gấp ${x} lần trong nước tinh khiết, còn H⁺ ít đi ${x} lần (nhưng không hết).`;
}

// ---------- job 5: the shrimp pond ----------
// The pond holds dissolved carbonate, closed to the air for the few hours of the rescue. Lime Ca(OH)₂ adds 2 OH⁻ each.
export const POND = { carbonate: 1e-3, lo: 7.5, hi: 8.5, river: 0.9, swap: 1 / 3, maxAlk: 4 };
export const M_LIME = 74.1; // g/mol, Ca(OH)₂
export const RAINS = { light: { name: "Mưa nhỏ", alk: 0.1 }, medium: { name: "Mưa vừa", alk: -0.01 }, heavy: { name: "Mưa to", alk: -0.05 } }; // net strong charge, mmol/L
export const POND_SIZES = [500, 1000, 1500]; // m³
/** pH of the pond for a net charge of strong ions given in mmol/L. */
export const pondPH = alk => ions({ net: alk * 1e-3, carbonate: POND.carbonate }).pH;

export function newPond(s) {
  s.alk = RAINS[s.rain].alk;
  s.lime = 0;
  s.crossed = false;
}
/** Scatter `kg` of slaked lime. Returns the kilograms that went in. */
export function addLime(s, kg) {
  const dose = (2 * kg * 1000) / M_LIME / s.pond; // mol/m³ = mmol/L
  if (!(kg > 0) || s.alk + dose > POND.maxAlk) return 0;
  s.alk += dose;
  s.lime = round(s.lime + kg, 1);
  if (pondPH(s.alk) > 7.05) s.crossed = true;
  return kg;
}
/** Let a third of the pond out and river water in: mixing by amounts. */
export function swapWater(s) {
  s.alk = mix([[{ net: s.alk }, 1 - POND.swap], [{ net: POND.river }, POND.swap]]).net;
  if (pondPH(s.alk) > 7.05) s.crossed = true;
}
/** Judged on the two decimals the learner reads. */
export function pondZone(alk) {
  const p = round(pondPH(alk), 2);
  return p < POND.lo ? "low" : p > POND.hi ? "high" : "good";
}
export function pondWords(s) {
  const p = pondPH(s.alk);
  const zone = pondZone(s.alk);
  const now = `pH ${vn(p, 2)}`;
  if (zone === "good") return `${now}: tôm khỏe lại rồi! Vôi là base, OH⁻ của vôi đã trung hòa phần acid dư. Gần đích, mỗi kg vôi làm pH nhảy xa hơn nên phải rắc ít một.`;
  if (zone === "high") return `Quá tay, ${now}! Vôi dư làm nước thành base mạnh quá, tôm cũng yếu. Mở cống thay bớt nước.`;
  if (round(p, 2) > 7) return `${now}: đã qua 7, hơi base nhưng tôm cần từ 7,5. Rắc từng gáo 1 kg thôi.`;
  if (s.lime > 0) return `${now}: vẫn chưa tới mức tôm cần. OH⁻ của vôi đang trung hòa acid trong ao. Rắc tiếp, để ý pH.`;
  return `Mưa rửa phèn từ bờ xuống, ao còn ${now}, quá acid! Tôm cần 7,5–8,5. Kéo bao vôi ra giữa ao và giữ để rắc.`;
}

// ---------- job 6: the garden ----------
export const GARDENS = [[6.3, 7.3, 4.8], [4.7, 6.2, 7.2], [7.4, 4.9, 6.1], [6.4, 4.6, 7.2], [5.0, 7.4, 6.3], [7.3, 6.2, 5.1]]; // pH of the water that soaked each soil
export const PLANTS = {
  tea: { name: "Cây chè", lo: 4.5, hi: 5.5, want: "ưa pH 4,5–5,5" },
  tomato: { name: "Cà chua", lo: 6.0, hi: 6.8, want: "ưa pH 6,0–6,8" },
  hydrangea: { name: "Cẩm tú cầu", lo: 6.5, hi: 7.5, want: "bác Ba đặt hoa hồng" },
};
export const PLANT_IDS = Object.keys(PLANTS); // beds store 0 = empty, 1… = index + 1
export const soils = s => GARDENS[s.garden - 1];
export const plantIn = (s, bed) => PLANT_IDS[s.beds[bed] - 1] ?? null;
export const suits = (plant, pH) => pH >= PLANTS[plant].lo && pH <= PLANTS[plant].hi;
/** Hydrangea flowers: blue in acidic soil, pink from about 6,5 up, purple between. */
export const bloom = pH => (pH <= 5.5 ? "xanh" : pH < 6.5 ? "tím" : "hồng");

/** Does the hydrangea stand where its colour answers the question? Purple lies between the two and answers nothing. */
const hydrangeaTells = s => s.beds.some((v, i) => PLANT_IDS[v - 1] === "hydrangea" && bloom(soils(s)[i]) !== "tím");

/** Plant in a bed (each plant exists once, so it leaves its old bed; whoever was there goes back). */
export function plantAt(s, plant, bed) {
  const n = PLANT_IDS.indexOf(plant) + 1;
  s.beds = s.beds.map((v, i) => (i === bed ? n : v === n ? 0 : v));
  if (hydrangeaTells(s)) s.bloomed = true;
}
export function newGarden(s, n = (s.garden % GARDENS.length) + 1) {
  s.garden = n;
  s.beds = [0, 0, 0];
  s.soilTests = [0, 0, 0];
  s.bloomed = false;
}
export function testSoil(s, bed, tool) {
  s.soilTests[bed] |= TOOLS[tool].bit;
  return reading(tool, soils(s)[bed]);
}
export const soilEvidence = (s, bed) => evidence(s.soilTests[bed], soils(s)[bed]);

export function soilWords(s, bed, tool) {
  const r = reading(tool, soils(s)[bed]);
  const e = soilEvidence(s, bed);
  const side = sideOf(e);
  const kind = side === "acid" ? "đất chua (acid)" : side === "base" ? "đất kiềm (base)" : side ? "đất trung tính" : "chưa rõ chua hay kiềm, đo kĩ hơn nhé";
  return `Nước ngâm đất luống ${bed + 1}: ${r.exact ? "máy đo chỉ" : `màu ${r.colour},`} ${evidenceText(r)}${!r.exact && e.exact ? ` (máy đo đã chỉ ${vn(e.lo)})` : ""}: ${kind}.`;
}
export function plantWords(s, bed) {
  const plant = plantIn(s, bed);
  if (!plant) return "";
  const pH = soils(s)[bed];
  const e = soilEvidence(s, bed);
  const soil = e ? `đất ${evidenceText(e)}` : "đất chưa đo";
  if (plant === "hydrangea") {
    const c = bloom(pH);
    if (c === "xanh") return `Luống ${bed + 1}, ${soil}: hoa nở XANH! Ngược với quỳ tím: đất chua giúp cây hút ion nhôm, hoa hóa xanh. Bác Ba đặt hoa hồng, thử luống khác.`;
    if (c === "tím") return `Luống ${bed + 1}, ${soil}: hoa nở TÍM, lưng chừng giữa xanh và hồng. Bác Ba đặt hoa hồng, thử luống ít chua hơn.`;
    return `Luống ${bed + 1}, ${soil}: hoa nở HỒNG đúng ý bác Ba. Ở đất chua thì cây này nở hoa xanh, ngược với quỳ tím.${e ? "" : " Đo đất để kiểm chứng nhé."}`;
  }
  const { name, want, lo, hi } = PLANTS[plant];
  if (suits(plant, pH)) {
    const why = !e ? "Đo đất để chắc là không chỉ gặp may." : e.hi - e.lo > 1.01 ? "Khoảng đo còn rộng, đo thêm bằng giấy pH hoặc máy cho chắc." : plant === "tea" ? "Đất chua không xấu, chỉ cần đúng cây." : "Chọn cây theo đất là đúng.";
    return `${name} ${want}, ${soil}: xanh tốt! ${why}`;
  }
  // name the reason only when what was measured really shows it
  const reason = !e ? "" : e.hi < lo ? " thì quá chua" : e.lo > hi ? " thì không đủ chua" : "";
  return `${name} ${want}, mà ${soil}${reason}: lá vàng, kém lớn. ${!e ? "Đo đất trước đã." : reason ? "Thử luống khác." : "Đo kĩ hơn để biết vì sao."}`;
}

// ---------- questions before seeing ----------
export const QUESTIONS = {
  strong: { text: "HCl đang ở pH 2. Pha loãng 10 lần thì pH thành bao nhiêu?", options: ["pH 3", "pH 12", "pH 7 ngay"], right: 1 },
  weak: { text: "Đến lượt giấm. Pha loãng 10 lần thì pH tăng bao nhiêu?", options: ["Đúng 1 nấc", "Chừng nửa nấc", "Không tăng"], right: 2 },
  hundred: { text: "Cốc pH 3 có nhiều H⁺ gấp mấy lần cốc pH 5?", options: ["2 lần", "20 lần", "100 lần"], right: 3 },
  endless: { text: "Cứ pha loãng mãi, acid có thành base không?", options: ["Có, vượt qua 7", "Không, chỉ tới gần 7"], right: 2 },
  pond: { text: "Rắc mãi vôi (base) vào ao đang acid thì pH sẽ thế nào?", options: ["Tăng, dừng ở 7", "Tăng, vượt qua 7", "Giảm đi"], right: 2 },
  garden: { text: "Quỳ tím gặp acid hóa đỏ. Cẩm tú cầu ở đất chua nở hoa màu gì?", options: ["Hồng", "Xanh lam"], right: 2 },
};
export const QUESTION_IDS = Object.keys(QUESTIONS);

// ---------- the six jobs ----------
export const JOBS = {
  shelf: { name: "Kệ bếp", brief: "Kệ bếp", goal: "Xếp kệ bếp: lọ nào acid, trung tính, base?" },
  tenfold: { name: "Loãng 10 lần", brief: "10 lần", goal: "Pha loãng 10 lần: pH đi được mấy nấc?" },
  hundred: { name: "pH 3 và 5", brief: "3 và 5", goal: "Cốc pH 3 nhiều H⁺ gấp mấy lần cốc pH 5?" },
  endless: { name: "Loãng mãi", brief: "Mãi mãi", goal: "Pha loãng mãi: acid có thành base không?" },
  pond: { name: "Ao tôm", brief: "Ao tôm", goal: "Cứu ao tôm: đưa pH về 7,5–8,5" },
  garden: { name: "Vườn", brief: "Vườn", goal: "Trồng đúng cây cho ba luống đất" },
};
export const JOB_IDS = Object.keys(JOBS);
export const isBench = job => job === "tenfold" || job === "hundred" || job === "endless";

export const initialState = () => ({
  job: "shelf",
  advanced: false, // the grade 11 layer: [H⁺], logarithm, Kw
  tool: "cabbage", // tool in hand; its colours paint the scale
  jar: 1, // jar chosen in the panel
  trays: [1, 0, 0, 0, 0, 0, 3, 0], // per jar: 0 on the shelf, 1 acid, 2 neutral, 3 base
  tests: [1, 0, 0, 0, 0, 0, 1, 0], // per jar: sum of the bits of the tools used on it
  firsts: [1, 0, 0, 0, 0, 0, 3, 0], // per jar: its tray at the first test = the guess
  source: "hcl",
  dilHcl: 0, dilVinegar: 0, dilNaoh: 0, // tenfold dilutions made so far
  lensA: 0, lensB: 0, // glass under each lens, 0…6, 7 = pure water
  rain: "medium",
  pond: 1000, // m³
  alk: RAINS.medium.alk, // mmol/L, strong positive minus strong negative charge in the pond
  lime: 0, // kg scattered so far
  crossed: false, // this pond has been above 7
  garden: 1,
  bed: 0, // bed chosen in the panel
  beds: [0, 0, 0], // plant in each bed: 0 none, 1 tea, 2 tomato, 3 hydrangea
  soilTests: [0, 0, 0],
  bloomed: false, // the hydrangea has bloomed blue or pink in this garden
  probe: 7, // number read off on the scale
  guessStrong: 0, guessWeak: 0, guessHundred: 0, guessEndless: 0, guessPond: 0, guessGarden: 0, // 0 none, 1… = option
});
export const guessKey = q => `guess${cap(q)}`;

/** Has the scene already shown the answer to this question? */
export function answered(s, q) {
  if (q === "strong") return s.dilHcl > 0;
  if (q === "weak") return s.dilVinegar > 0;
  if (q === "pond") return s.crossed;
  if (q === "garden") return s.bloomed;
  return missionMet(s, q); // "hundred", "endless"
}
/** The question waiting for a guess, or null once the scene has answered it. */
export function question(s) {
  const asked = s.job === "tenfold" ? ["strong", "weak"] : [s.job];
  return asked.find(q => Object.hasOwn(QUESTIONS, q) && !answered(s, q)) ?? null;
}

/** Open a job. The bench is laid out afresh each time; the kitchen, pond and garden stay as they were left. */
export function startJob(s, id) {
  s.job = known(JOBS, id, "shelf");
  if (!isBench(s.job)) return;
  s.source = "hcl";
  s.dilHcl = { tenfold: 0, hundred: 1, endless: 3 }[s.job];
  s.dilVinegar = s.dilNaoh = 0;
  s.lensA = { tenfold: 0, hundred: 0, endless: 3 }[s.job];
  s.lensB = s.job === "endless" ? WATER_GLASS : s.job === "hundred" ? 1 : 0;
  for (const q of ["strong", "weak"]) if (s.job === "tenfold") s[guessKey(q)] = 0;
  if (s.job !== "tenfold") s[guessKey(s.job)] = 0;
}

export function missionMet(s, id) {
  if (id === "shelf") return JARS.every((_, i) => jarSettled(s, i));
  if (id === "tenfold") return s.dilHcl >= 1 && s.dilVinegar >= 1;
  if (id === "hundred") {
    if (s.source !== "hcl" || !filled(s, s.lensA) || !filled(s, s.lensB)) return false;
    return [s.lensA, s.lensB].map(k => round(glass("hcl", k).pH, 2)).sort().join() === "3,5";
  }
  if (id === "endless") return s.dilHcl === MAX_DIL;
  if (id === "pond") return s.lime > 0 && pondZone(s.alk) === "good";
  if (id === "garden") return s.beds.every((v, i) => v && suits(PLANT_IDS[v - 1], soils(s)[i]) && s.soilTests[i]);
  return false;
}

export const DONE_WORDS = {
  shelf: "Kệ bếp gọn rồi! Chanh, giấm, sữa có tính acid mà vẫn ăn uống được; nước vôi là base lại ăn da. Acid không có nghĩa là nguy hiểm, base không có nghĩa là an toàn.",
  tenfold: "HCl đi 1 nấc, giấm chỉ chừng nửa nấc. HCl là acid mạnh, đã tách hết H⁺ từ đầu. Giấm là acid yếu, thêm nước lại tách thêm H⁺ nên pH đổi ít hơn.",
  hundred: "100 lần, không phải 2 lần! Từ 3 đến 5 là 2 nấc, mỗi nấc 10 lần: 10 × 10 = 100. Đếm chấm trong hai kính mà xem.",
  endless: "pH 6,98: sát 7 nhưng vẫn là acid. Nước tự có H⁺ và OH⁻ bằng nhau; thêm một chút acid thì H⁺ luôn nhiều hơn, nên không bao giờ thành base.",
  garden: "Ba luống đúng ba cây! Đất chua hay kiềm đều có cây hợp, miễn là đo trước khi trồng.",
};

// ---------- the grade 11 layer ----------
const SUP = "⁰¹²³⁴⁵⁶⁷⁸⁹";
/** 0.00295 -> "2,95·10⁻³" */
export function sci(x) {
  let e = Math.floor(Math.log10(x) + 1e-9);
  if (Number((x / 10 ** e).toFixed(2)) >= 10) e++;
  return `${vn(x / 10 ** e, 2)}·10${e < 0 ? "⁻" : ""}${String(Math.abs(e)).replace(/\d/g, d => SUP[d])}`;
}
export const formula = i => `pH = −lg[H⁺] = −lg(${sci(i.h)}) ≈ ${vn(i.pH, 2)}   ·   [OH⁻] = 10⁻¹⁴ : [H⁺] ≈ ${sci(i.oh)} mol/L`;

// ---------- untrusted state ----------
export function sanitize(incoming, base = initialState()) {
  const s = { ...base };
  const int = (v, lo, hi, fallback) => (Number.isInteger(v) && v >= lo && v <= hi ? v : fallback);
  const list = (key, lo, hi) => { if (Array.isArray(incoming[key])) s[key] = base[key].map((d, i) => int(incoming[key][i], lo, hi, d)); };
  s.job = known(JOBS, incoming.job, base.job);
  s.tool = known(TOOLS, incoming.tool, base.tool);
  s.source = known(SOURCES, incoming.source, base.source);
  s.rain = known(RAINS, incoming.rain, base.rain);
  if (POND_SIZES.includes(incoming.pond)) s.pond = incoming.pond;
  for (const key of ["advanced", "crossed", "bloomed"]) if (typeof incoming[key] === "boolean") s[key] = incoming[key];
  s.jar = int(incoming.jar, 0, JARS.length - 1, base.jar);
  list("trays", 0, 3);
  list("firsts", 0, 3);
  list("tests", 0, ALL_TOOLS);
  for (const key of ["dilHcl", "dilVinegar", "dilNaoh"]) s[key] = int(incoming[key], 0, MAX_DIL, base[key]);
  for (const key of ["lensA", "lensB"]) {
    s[key] = int(incoming[key], 0, WATER_GLASS, base[key]);
    if (!filled(s, s[key])) s[key] = 0;
  }
  if (typeof incoming.alk === "number" && Number.isFinite(incoming.alk)) s.alk = clamp(incoming.alk, RAINS.heavy.alk, POND.maxAlk);
  else s.alk = RAINS[s.rain].alk;
  if (typeof incoming.lime === "number" && Number.isFinite(incoming.lime)) s.lime = round(clamp(incoming.lime, 0, 999), 1);
  if (pondPH(s.alk) > 7.05) s.crossed = true;
  s.garden = int(incoming.garden, 1, GARDENS.length, base.garden);
  s.bed = int(incoming.bed, 0, 2, base.bed);
  list("beds", 0, PLANT_IDS.length);
  s.beds = s.beds.map((v, i) => (v && s.beds.indexOf(v) !== i ? 0 : v)); // each plant exists once
  list("soilTests", 0, ALL_TOOLS);
  if (hydrangeaTells(s)) s.bloomed = true;
  s.probe = int(incoming.probe, 0, 14, base.probe);
  for (const q of QUESTION_IDS) s[guessKey(q)] = int(incoming[guessKey(q)], 0, QUESTIONS[q].options.length, 0);
  return s;
}
