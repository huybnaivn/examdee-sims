// Build an atom or ion from protons, neutrons and electrons, up to Z = 20.
// Element names follow the 2018 Vietnamese programme (IUPAC English names).
// Protons decide which element it is, neutrons only how heavy it is (and whether the nucleus lasts), electrons only the charge.

// [symbol, name, mass numbers of the stable isotopes, calculated radius of the neutral atom in pm]
export const ELEMENTS = [
  ["H", "Hydrogen", [1, 2], 53],
  ["He", "Helium", [3, 4], 31],
  ["Li", "Lithium", [6, 7], 167],
  ["Be", "Beryllium", [9], 112],
  ["B", "Boron", [10, 11], 87],
  ["C", "Carbon", [12, 13], 67],
  ["N", "Nitrogen", [14, 15], 56],
  ["O", "Oxygen", [16, 17, 18], 48],
  ["F", "Fluorine", [19], 42],
  ["Ne", "Neon", [20, 21, 22], 38],
  ["Na", "Sodium", [23], 190],
  ["Mg", "Magnesium", [24, 25, 26], 145],
  ["Al", "Aluminium", [27], 118],
  ["Si", "Silicon", [28, 29, 30], 111],
  ["P", "Phosphorus", [31], 98],
  ["S", "Sulfur", [32, 33, 34, 36], 88],
  ["Cl", "Chlorine", [35, 37], 79],
  ["Ar", "Argon", [36, 38, 40], 71],
  ["K", "Potassium", [39, 41], 243], // ⁴⁰K is radioactive
  ["Ca", "Calcium", [40, 42, 43, 44, 46], 194], // ⁴⁸Ca decays, extremely slowly
].map(([symbol, name, stable, radius], i) => ({ z: i + 1, symbol, name, stable, radius }));

export const MAX_Z = 20;
export const MAX_N = 28;
export const SHELL_CAPACITY = [2, 8, 8, 2]; // filling order used at school for Z ≤ 20
export const KINDS = ["proton", "neutron", "electron"];
export const KEY = { proton: "protons", neutron: "neutrons", electron: "electrons" };
export const LIMIT = { proton: [1, MAX_Z], neutron: [0, MAX_N], electron: [0, MAX_Z] };

// ---------- masses and sizes ----------
export const ELECTRON_AMU = 0.00055; // a proton and a neutron are taken as 1 amu each
export const MASS_RATIO = 1836; // proton mass / electron mass
const R0 = 1.2e-15; // m, nucleus radius = r₀·∛A
export const STADIUM = 200; // m, the stadium that stands for the atom

/** Mass on the balance in amu: protons and neutrons 1 each, electrons 0.00055 each. */
export const balanceMass = (z, n, e) => z + n + e * ELECTRON_AMU;
/** Share of the atom's mass that sits in the nucleus (0…1). */
export const nucleusShare = (z, n, e) => (z + n) / balanceMass(z, n, e);
export const nucleusDiameter = a => 2 * R0 * Math.cbrt(a);
export const atomDiameter = z => 2 * elementByZ(z).radius * 1e-12;
/** How many times wider the atom is than its nucleus. */
export const emptiness = (z, n) => atomDiameter(z) / nucleusDiameter(z + n);
/** Width of the nucleus (m) if the atom were as wide as the stadium. */
export const nucleusInStadium = (z, n) => STADIUM / emptiness(z, n);
/** Magnification of the zoom lever, 0…100: equal steps multiply; at 100 the nucleus fills 60 % of the frame. */
export const maxZoom = (z, n) => 0.6 * FRAME * emptiness(z, n);
export const magnification = (zoom, z, n) => maxZoom(z, n) ** (zoom / 100);
export const SPECK = 160; // a nucleus narrower than 1/160 of the frame is too small to be seen on a phone
export const FRAME = 1.1; // at magnification 1 the frame is this many atoms (or stadiums) wide

// ---------- which nuclei exist ----------
// Known nuclei that hold together for a while (from the chart of nuclides), as mass numbers; includes the stable ones.
// Only what is certain is listed. Anything not covered below gets a sentence that claims no more than "not stable".
const run = (a, b) => Array.from({ length: b - a + 1 }, (_, i) => a + i);
const HELD = [
  run(1, 3), [3, 4, 6, 8], [6, 7, 8, 9, 11], [7, 9, 10, 11, 12, 14], [8, ...run(10, 15), 17, 19], [...run(9, 20), 22], run(12, 23), run(13, 24),
  [...run(17, 27), 29, 31], [...run(17, 32), 34], [...run(20, 35), 37], [...run(20, 38), 40], run(22, 41), run(22, 42), run(26, 43), run(27, 44),
  run(31, 45), run(31, 46), run(35, 47), run(35, 48),
];
// Seen only as a fleeting contact: the particles part again at once.
const FLEETING = [[4, 5, 6, 7], [5, 7, 9, 10], [4, 5, 10, 12, 13], [6, 8, 13, 15, 16], [7, 9, 16, 18], [8, 21], [10, 11], [12, 25, 26], [15, 16, 28], [16], [19]];
// Outside these mass numbers nobody has ever observed such a nucleus (a safety margin is left on both sides).
const UNSEEN = [[0, 9], [2, 12], [3, 15], [4, 18], [5, 23], [6, 25], [7, 27], [9, 30], [11, 34], [13, 37], [15, 99], [16, 99], [18, 99], [19, 99], [22, 99], [23, 99], [25, 99], [26, 99], [29, 99], [31, 99]];
const VERY_SLOW = { 19: 40, 20: 48 }; // ⁴⁰K (about 1.25·10⁹ years) and ⁴⁸Ca (over 10¹⁹ years)

const int = (v, lo, hi) => Math.min(hi, Math.max(lo, Math.round(Number(v) || 0)));

export const elementByZ = z => ELEMENTS[z - 1] ?? null;
export const massNumber = (z, n) => z + n; // A = Z + N
export const netCharge = (z, e) => z - e; // in units of e
export const isStable = (z, n) => !!elementByZ(z)?.stable.includes(z + n);

/**
 * What becomes of a nucleus: "stable", "slow" (radioactive, but takes billions of years), "radio" (radioactive),
 * "flash" (parts at once), "none" (never observed), "unsure" (not stable; nothing more is claimed).
 */
export function nucleusFate(z, n) {
  const a = z + n;
  if (isStable(z, n)) return "stable";
  if (VERY_SLOW[z] === a) return "slow";
  if (HELD[z - 1].includes(a)) return "radio";
  if (FLEETING[z - 1]?.includes(a)) return "flash";
  if (a <= UNSEEN[z - 1][0] || a >= UNSEEN[z - 1][1]) return "none";
  return "unsure";
}
/** "ít" when it has fewer neutrons than every stable isotope, "nhiều" when it has more than every one, else "". */
export function neutronBalance(z, n) {
  const { stable } = elementByZ(z);
  return z + n < stable[0] ? "ít" : z + n > stable.at(-1) ? "nhiều" : "";
}
export const FATE_LABEL = { stable: "hạt nhân bền", slow: "gần như bền", radio: "phóng xạ", flash: "không dính nhau", none: "không dính nhau", unsure: "không bền" };

/** One sentence about the nucleus. */
export function fateText(z, n) {
  const fate = nucleusFate(z, n);
  const why = { "ít": "Quá ít neutron", "nhiều": "Quá nhiều neutron" }[neutronBalance(z, n)] ?? "";
  if (fate === "stable") return z + n === 1 ? "Hạt nhân bền: một proton đứng một mình thì không cần neutron." : "Hạt nhân này bền.";
  if (fate === "slow") return "Hạt nhân này phóng xạ nhưng cực kì chậm: phải hơn một tỉ năm, một đám hạt như thế mới vơi đi một nửa.";
  if (fate === "radio") return "Hạt nhân này phóng xạ: sau một thời gian nó tự biến đổi thành hạt nhân khác.";
  if (fate === "flash") return "Các hạt này không giữ được nhau: vừa chạm vào đã tách ra ngay.";
  if (fate === "none") return n === 0 ? "Toàn proton thì chỉ đẩy nhau. Chưa ai thấy hạt nhân như thế này." : `${why}: chưa ai thấy hạt nhân như thế này.`;
  return why ? `${why} nên hạt nhân này không bền.` : "Hạt nhân này không bền.";
}

// ---------- ions ----------
const COMMON_IONS = { 1: [1], 3: [1], 4: [2], 7: [-3], 8: [-2], 9: [-1], 11: [1], 12: [2], 13: [3], 15: [-3], 16: [-2], 17: [-1], 19: [1], 20: [2] };
export const isCommonIon = (z, e) => !!COMMON_IONS[z]?.includes(z - e);

/** A warning for ions that are hardly ever met, "" for neutral atoms and the well-known ions. */
export function ionNote(z, e) {
  const q = z - e;
  if (q === 0 || isCommonIon(z, e)) return "";
  if (e === 0) return "Không còn electron nào: đây là hạt nhân trần, không phải ion thường gặp.";
  const usual = COMMON_IONS[z]?.[0] ?? 0;
  if (usual * q > 0 && Math.abs(q) < Math.abs(usual)) return `Ion này hiếm gặp: khi thành ion, ${ELEMENTS[z - 1].name.toLowerCase()} thường ${q > 0 ? "mất" : "nhận"} đủ ${Math.abs(usual)} electron.`;
  if (q > 1) return "Ion này hiếm gặp: phải tốn rất nhiều năng lượng mới gỡ được ngần ấy electron.";
  if (Math.abs(q) === 1) return "Ion này ghép được trong lò, nhưng ngoài đời hiếm gặp.";
  return "Đây không phải ion thường gặp: hạt nhân rất khó giữ thêm ngần ấy electron.";
}

/** Electrons per shell, innermost first, e.g. 11 → [2, 8, 1]. */
export function shells(electrons) {
  const out = [];
  let left = electrons;
  for (const cap of SHELL_CAPACITY) {
    if (left <= 0) break;
    out.push(Math.min(cap, left));
    left -= cap;
  }
  return out;
}

// ---------- notation ----------
const SUP = { 0: "⁰", 1: "¹", 2: "²", 3: "³", 4: "⁴", 5: "⁵", 6: "⁶", 7: "⁷", 8: "⁸", 9: "⁹", "-": "⁻" };
export const sup = n => String(n).replace(/[-\d]/g, d => SUP[d]);

/** Charge as written on an ion: "" for 0, "+", "2+", "3−". */
export const chargeText = q => (q === 0 ? "" : `${Math.abs(q) > 1 ? Math.abs(q) : ""}${q > 0 ? "+" : "−"}`);
/** Charge as a quantity: "0", "1+", "3−". */
export const chargeFull = q => (q === 0 ? "0" : `${Math.abs(q)}${q > 0 ? "+" : "−"}`);

/** "Na", "Na⁺", "O²⁻". */
export const speciesSymbol = (symbol, q) =>
  q === 0 ? symbol : `${symbol}${Math.abs(q) > 1 ? sup(Math.abs(q)) : ""}${q > 0 ? "⁺" : "⁻"}`;

/** "atom" (neutral), "cation" (positive ion) or "anion" (negative ion). */
export const speciesKind = q => (q === 0 ? "atom" : q > 0 ? "cation" : "anion");

const vn = (x, digits) => x.toFixed(digits).replace(".", ",");
/** Two significant digits and a power of ten: 1.34e-10 → "1,3·10⁻¹⁰". */
export function sci(x) {
  let p = Math.floor(Math.log10(x));
  let m = Math.round(x / 10 ** (p - 1)) / 10;
  if (m >= 10) { m /= 10; p += 1; }
  return `${vn(m, 1)}·10${sup(p)}`;
}
/** A length in an everyday unit: "200 m", "18 cm", "8,2 mm". */
export function lengthText(m) {
  const show = (v, unit) => `${v >= 9.95 ? String(Math.round(v)) : vn(v, 1).replace(/,0$/, "")} ${unit}`;
  return m >= 0.995 ? show(m, "m") : m >= 0.00995 ? show(m * 100, "cm") : show(m * 1000, "mm");
}
/** Rounded to two significant digits, thousands grouped: 24390 → "24.000", 1.13 → "1,1". */
export function roughly(x) {
  if (x < 9.95) return vn(x, 1).replace(/,0$/, "");
  const p = 10 ** Math.max(0, Math.floor(Math.log10(x)) - 1);
  return String(Math.round(x / p) * p).replace(/\B(?=(\d{3})+$)/g, ".");
}

/** Everything the screen shows about the particle that has been built. */
export function describe(s) {
  const z = int(s.protons, 1, MAX_Z);
  const n = int(s.neutrons, 0, MAX_N);
  const e = int(s.electrons, 0, MAX_Z);
  const el = elementByZ(z);
  const charge = netCharge(z, e);
  const kind = speciesKind(charge);
  const species = speciesSymbol(el.symbol, charge);
  return {
    z, n, e,
    a: massNumber(z, n),
    symbol: el.symbol,
    name: el.name,
    charge, kind, species,
    kindLabel: kind === "atom" ? `Nguyên tử ${el.name.toLowerCase()}` : `${kind === "cation" ? "Cation" : "Anion"} ${species}`,
    shells: shells(e),
    stable: isStable(z, n),
    fate: nucleusFate(z, n),
    mass: balanceMass(z, n, e),
  };
}

// ---------- the customer's orders ----------
// What an order asks for: exactly this many protons, neutrons and electrons.
export const TARGETS = [
  { id: "na-23-cation", label: "ion ²³Na⁺", z: 11, n: 12, e: 10 },
  { id: "c-12", label: "nguyên tử ¹²C", z: 6, n: 6, e: 6 },
  { id: "o-16-anion", label: "ion ¹⁶O²⁻", z: 8, n: 8, e: 10 },
  { id: "he-4", label: "nguyên tử ⁴He", z: 2, n: 2, e: 2 },
  { id: "mg-24-cation", label: "ion ²⁴Mg²⁺", z: 12, n: 12, e: 10 },
  { id: "cl-35-anion", label: "ion ³⁵Cl⁻", z: 17, n: 18, e: 18 },
  { id: "h-2", label: "nguyên tử ²H (deuterium)", z: 1, n: 1, e: 1 },
  { id: "al-27-cation", label: "ion ²⁷Al³⁺", z: 13, n: 14, e: 10 },
  { id: "c-14", label: "nguyên tử ¹⁴C (đồng vị phóng xạ)", z: 6, n: 8, e: 6 },
  { id: "ca-40-cation", label: "ion ⁴⁰Ca²⁺", z: 20, n: 20, e: 18 },
];
// The order in which the orders arrive. mystery: the customer cannot name it, only give three readings.
export const ORDERS = [
  ["na-23-cation"], ["cl-35-anion"], ["o-16-anion", true], ["he-4"], ["c-14", true], ["mg-24-cation"], ["ca-40-cation", true], ["h-2"], ["al-27-cation", true], ["c-12"],
].map(([id, mystery = false], i) => ({ no: i + 1, mystery, ...TARGETS.find(t => t.id === id) }));
export const ORDERS_FOR_STAR = 3;

export const currentOrder = s => ORDERS[int(s.order, 0, ORDERS.length - 1)];
export const matchesTarget = (s, t = currentOrder(s)) => {
  const d = describe(s);
  return d.z === t.z && d.n === t.n && d.e === t.e;
};

/** The customer's words. detail: use the symbol with A and the charge (grade 10) instead of plain words. */
export function orderText(t, detail) {
  const q = t.z - t.e;
  if (t.mystery) return `món không rõ tên: cân báo ${t.z + t.n} amu, điện tích ${chargeFull(q)}, có ${t.e} electron. Rèn một cái y hệt!`;
  if (detail) return `${t.label}.`;
  return `${q ? "ion" : "nguyên tử"} ${ELEMENTS[t.z - 1].name.toLowerCase()} nặng ${t.z + t.n} amu, ${q ? `điện tích ${chargeFull(q)}` : "không mang điện"}.`;
}

/** Why the thing on the balance is not what was ordered; "" if it is. */
export function mismatch(s, t = currentOrder(s)) {
  const d = describe(s), q = t.z - t.e;
  const name = d.name.toLowerCase();
  if (d.z !== t.z) {
    if (!t.mystery) return `Món trong lò có ${d.z} proton nên là ${name}, chưa phải ${ELEMENTS[t.z - 1].name.toLowerCase()}. Sửa số proton nhé.`;
    const rule = q > 0 ? "điện tích dương thì proton phải nhiều hơn electron" : q < 0 ? "điện tích âm thì proton phải ít hơn electron" : "không mang điện thì proton bằng electron";
    return `Số proton chưa đúng. Khách có ${t.e} electron; ${rule}${q ? ` ${Math.abs(q)} hạt` : ""}.`;
  }
  if (d.n !== t.n) return `Đúng nguyên tố rồi, nhưng món này nặng ${d.a} amu, khách cần ${t.z + t.n} amu. Sửa số neutron nhé.`;
  if (d.e !== t.e) return `Đúng tên, đúng khối lượng. Nhưng điện tích đang là ${chargeFull(d.charge)}, khách cần ${chargeFull(q)}. Sửa số electron nhé.`;
  return "";
}

/** Hand over what is on the balance. Returns "correct" the first time an order is met, "again" later, "wrong" otherwise. */
export function deliver(s) {
  if (s.job !== "orders") return "";
  const t = currentOrder(s);
  if (!matchesTarget(s, t)) { s.sent = "no"; return "wrong"; }
  s.sent = "yes";
  if (s.filled.includes(t.id)) return "again";
  s.filled.push(t.id);
  return "correct";
}
export function nextOrder(s) {
  s.order = (int(s.order, 0, ORDERS.length - 1) + 1) % ORDERS.length;
  s.sent = "";
  return s;
}

// ---------- the jobs ----------
const three = name => [["other", "Nguyên tố khác"], ["heavier", `${name} nặng hơn`], ["charged", `${name} mang điện`]];
export const JOBS = {
  neutron: {
    tab: "Neutron", label: "1. Thêm neutron vào carbon", start: [6, 6, 6], plate: "off", kind: "neutron",
    ask: "Thả thêm 1 neutron vào nguyên tử carbon thì được gì?", choices: three("Carbon"), answer: "heavier",
  },
  electron: {
    tab: "Electron", label: "2. Lấy electron của sodium", start: [11, 12, 11], plate: "off", kind: "electron",
    ask: "Lấy đi 1 electron của nguyên tử sodium thì được gì?", choices: [["other", "Nguyên tố khác"], ["plus", "Sodium mang điện +"], ["minus", "Sodium mang điện −"]], answer: "plus",
  },
  proton: {
    tab: "Proton", label: "3. Thêm proton vào carbon", start: [6, 6, 6], plate: "minus", kind: "proton",
    ask: "Thả thêm 1 proton vào nguyên tử carbon thì được gì?", choices: three("Carbon"), answer: "other",
  },
  balance: {
    tab: "Cái cân", label: "4. Hạt nào làm kim cân đứng yên?", start: [6, 6, 6], plate: "off", kind: "",
    ask: "Thả thêm 1 hạt nào thì kim cân đứng yên?", choices: [["proton", "Proton"], ["neutron", "Neutron"], ["electron", "Electron"]], answer: "electron",
  },
  orders: { tab: "Đơn hàng", label: "5. Đơn hàng của khách", start: [6, 6, 6], plate: "minus", kind: "" },
  zoom: {
    tab: "Phóng to", label: "6. Hạt nhân to cỡ nào?", start: [6, 6, 6], plate: "off", kind: "",
    ask: "Nếu nguyên tử rộng bằng cả sân vận động thì hạt nhân to cỡ nào?", choices: [["circle", "Vòng tròn giữa sân"], ["ball", "Quả bóng đá"], ["pea", "Hạt đậu"]], answer: "pea",
  },
  free: { tab: "Tự rèn", label: "Tự rèn: thắp đủ 20 nguyên tố", start: [1, 0, 1], plate: "minus", kind: "" },
};
export const JOB_IDS = Object.keys(JOBS);
export const STAR_JOBS = JOB_IDS.filter(id => id !== "free");
export const PLATES = ["off", "minus", "plus"];
export const SKIES = ["earth", "ringed", "nebula"];
// Atoms offered under the zoom, all neutral: symbol → [Z, N]
export const SPECIMENS = { C: [6, 6], Na: [11, 12], Cl: [17, 18], Ca: [20, 20] };

export const initialState = () => ({
  job: "neutron",
  protons: 6,
  neutrons: 6,
  electrons: 6,
  guess: "none", // choice id of the current job
  step: 0, // 0 asked, 1 the guess has been tested, 2 this run of the job is finished
  tried: [], // job "balance": kinds whose effect on the needle has been watched
  plate: "off", // charged plate: off | minus | plus
  order: 0, // index into ORDERS
  sent: "", // result of the last delivery: "" | "yes" | "no"
  filled: [], // ids of the orders met
  zoom: 0, // zoom lever, 0…100
  done: [], // jobs finished at least once (the lit stars)
  shelf: [1], // Z of the neutral, stable atoms made in "free"; hydrogen comes with the workshop
  detail: false, // back of the name badge: Z, A, charge, shells
  sky: "earth",
});

const pick = (v, list, other) => (list.includes(v) ? v : other);
const subset = (v, list) => (Array.isArray(v) ? list.filter(x => v.includes(x)) : []);

/** Host state is untrusted: every key is checked, and contradictions are resolved. */
export function sanitize(incoming, base = initialState()) {
  const src = incoming && typeof incoming === "object" ? incoming : {};
  const num = (key, lo, hi) => (typeof src[key] === "number" && Number.isFinite(src[key]) ? int(src[key], lo, hi) : base[key]);
  const out = {
    job: pick(src.job, JOB_IDS, base.job),
    protons: num("protons", 1, MAX_Z),
    neutrons: num("neutrons", 0, MAX_N),
    electrons: num("electrons", 0, MAX_Z),
    plate: pick(src.plate, PLATES, base.plate),
    order: num("order", 0, ORDERS.length - 1),
    zoom: num("zoom", 0, 100),
    filled: subset(src.filled, ORDERS.map(o => o.id)),
    done: subset(src.done, STAR_JOBS),
    shelf: subset(src.shelf, ELEMENTS.map(el => el.z)),
    detail: src.detail === true,
    sky: pick(src.sky, SKIES, base.sky),
  };
  if (!out.shelf.includes(1)) out.shelf.unshift(1);
  const choices = JOBS[out.job].choices?.map(c => c[0]) ?? [];
  out.guess = pick(src.guess, choices, "none");
  out.tried = out.job === "balance" && out.guess !== "none" ? subset(src.tried, KINDS) : [];
  out.sent = out.job === "orders" ? pick(src.sent, ["", "yes", "no"], "") : "";
  if (out.sent === "yes" && !(matchesTarget(out, currentOrder(out)) && out.filled.includes(currentOrder(out).id))) out.sent = "";
  if (out.sent === "no" && matchesTarget(out, currentOrder(out))) out.sent = "";
  if (out.job === "zoom" && !specimenOf(out)) [out.protons, out.neutrons, out.electrons] = JOBS.zoom.start;
  // progress must agree with the rest of the state
  const step = out.guess === "none" ? 0 : num("step", 0, 2);
  out.step = out.guess === "none" ? 0 : finishMet(out) ? 2 : out.job === "zoom" ? (step === 2 ? 2 : 0) : out.job === "balance" ? 0 : testMet(out) || step ? 1 : 0;
  return out;
}

const is = (s, p, n, e) => s.protons === p && s.neutrons === n && s.electrons === e;
export const atStart = s => is(s, ...JOBS[s.job].start);
export const specimenOf = s => Object.keys(SPECIMENS).find(k => is(s, SPECIMENS[k][0], SPECIMENS[k][1], SPECIMENS[k][0]));

/** The change the question asked about has been made. */
export function testMet(s) {
  if (s.job === "neutron") return s.protons === 6 && s.electrons === 6 && s.neutrons > 6;
  if (s.job === "electron") return is(s, 11, 12, 10);
  if (s.job === "proton") return is(s, 7, 6, 6);
  if (s.job === "balance") return s.tried.length === KINDS.length;
  if (s.job === "zoom") return s.zoom >= ZOOM_GOAL;
  return false;
}
export const ZOOM_GOAL = 94;

/** The second half of the job: use what has just been seen. */
export function finishMet(s) {
  if (s.job === "neutron") return testMet(s) && nucleusFate(6, s.neutrons) === "radio";
  if (s.job === "electron") return testMet(s) && s.plate === "minus";
  if (s.job === "proton") return s.protons === 7 && s.electrons === 7 && isStable(7, s.neutrons);
  return testMet(s);
}

/** The name badge or the pointer stays covered while the learner has changed something without guessing first. */
export const veiled = s => !!JOBS[s.job].choices && s.guess === "none" && s.step === 0 && (s.job === "zoom" || !atStart(s));

export function startJob(s, job) {
  const j = JOBS[job] ?? JOBS.neutron;
  s.job = JOBS[job] ? job : "neutron";
  [s.protons, s.neutrons, s.electrons] = j.start;
  Object.assign(s, { guess: "none", step: 0, tried: [], plate: j.plate, sent: "", zoom: 0 });
  if (s.job === "orders") {
    // carry on with the first order that has not been met
    const next = ORDERS.findIndex(o => !s.filled.includes(o.id));
    s.order = next < 0 ? 0 : next;
  }
  return s;
}

/** Add or take particles of one kind. Returns the number really added (0 at a limit). */
export function change(s, kind, by) {
  const [lo, hi] = LIMIT[kind];
  const before = s[KEY[kind]];
  s[KEY[kind]] = int(before + by, lo, hi);
  const moved = s[KEY[kind]] - before;
  if (moved) changed(s, kind);
  return moved;
}
/** Bookkeeping after a count has changed. */
export function changed(s, kind) {
  s.sent = "";
  if (s.job === "balance" && s.guess !== "none" && !s.tried.includes(kind)) s.tried.push(kind);
}

/**
 * Call when a change has come to rest. Moves the job on and returns what has just been achieved:
 * { type: "guess", correct } once per run, { type: "job" } once per job, { type: "element", z } once per element.
 */
export function advance(s) {
  const out = [];
  if (s.job === "free") {
    const d = describe(s);
    if (d.charge === 0 && d.stable && !s.shelf.includes(d.z)) { s.shelf.push(d.z); out.push({ type: "element", z: d.z }); }
    return out;
  }
  if (s.job === "orders") {
    if (s.filled.length >= ORDERS_FOR_STAR && !s.done.includes("orders")) { s.done.push("orders"); out.push({ type: "job" }); }
    return out;
  }
  if (s.guess === "none") return out;
  if (s.step === 0 && testMet(s)) { s.step = 1; out.push({ type: "guess", correct: s.guess === JOBS[s.job].answer }); }
  if (s.step === 1 && finishMet(s)) {
    s.step = 2;
    if (!s.done.includes(s.job)) { s.done.push(s.job); out.push({ type: "job" }); }
  }
  return out;
}

// ---------- what the smith says ----------
/** What to add or take to get from the present thing to [p, n, e]: "thêm 1 proton, bớt 2 neutron". */
export function recipe(s, [p, n, e]) {
  const parts = [[p - s.protons, "proton"], [n - s.neutrons, "neutron"], [e - s.electrons, "electron"]].filter(([k]) => k);
  return parts.map(([k, kind]) => `${k > 0 ? "thêm" : "bớt"} ${Math.abs(k)} ${kind}`).join(", ");
}

/** A remark on any thing in the forge, most important first. True for every reachable composition. */
export function remark(s) {
  const d = describe(s), name = d.name.toLowerCase();
  if (d.fate === "none" || d.fate === "flash") return fateText(d.z, d.n);
  const ion = ionNote(d.z, d.e);
  const what = d.charge ? `${d.charge > 0 ? "Ion dương" : "Ion âm"} của ${name}, điện tích ${chargeFull(d.charge)}.` : `Nguyên tử ${name}, không mang điện.`;
  return `${what} ${ion || fateText(d.z, d.n)}`;
}

/** Just what it is, for a job that has gone astray. */
function brief(d) {
  if (d.fate === "none" || d.fate === "flash") return fateText(d.z, d.n);
  return `Đây là ${d.charge ? `ion ${d.charge > 0 ? "dương" : "âm"} của ` : ""}${d.name.toLowerCase()}, hạt nhân ${FATE_LABEL[d.fate].replace("hạt nhân ", "")}.`;
}

/**
 * The smith's words for a state: { text, tone, choices }. tone: ask | info | good | warn.
 * last: the kind moved most recently (job "balance").
 */
export function talk(s, last = "") {
  const j = JOBS[s.job];
  const d = describe(s), name = d.name.toLowerCase();
  const say = (text, tone = "info", choices = false) => ({ text, tone, choices });
  if (s.job === "free") {
    if (s.shelf.length === ELEMENTS.length) return say(`Cả 20 ô đều sáng! ${remark(s)}`, "good");
    if (atStart(s)) return say("Rèn nguyên tử bền, không mang điện để thắp sáng đủ 20 ô. Hydrogen thì có sẵn rồi!", "ask");
    return say(remark(s), d.charge === 0 && d.stable ? "good" : "info");
  }
  if (s.job === "orders") return ordersTalk(s, say);
  // the verdict on the guess is given once: while the job is at step 1, or at the end of the one-step jobs
  const verdict = s.guess === j.answer ? "Đoán đúng! " : "Chưa đúng như em đoán. ";
  const right = s.step === 1 ? verdict : "";
  const mine = j.choices.find(c => c[0] === s.guess)?.[1];

  if (s.step === 0 && s.guess === "none") {
    return veiled(s) && s.job !== "zoom" ? say("Khoan, đoán trước đã, rồi Đốm mở tấm che cho xem kết quả!", "ask", true) : say(j.ask, "ask", true);
  }

  // the change has been made and is still coming to rest
  if (s.step === 0 && testMet(s)) return say("Xem nào…", "ask");

  if (s.job === "neutron") {
    if (s.step === 0) return s.protons === 6 && s.electrons === 6 && s.neutrons <= 6
      ? say(`Em đoán: ${mine}. Kéo neutron thả vào lò để kiểm tra nào!`, "ask", true)
      : say(`Việc này chỉ thêm neutron thôi. Hãy ${recipe(s, [6, 7, 6])}.`, "warn", true);
    if (finishMet(s)) return say(`${right}Vẫn 6 proton nên vẫn là carbon, nặng ${d.a} amu. Nhưng hạt nhân này phóng xạ: sau một thời gian nó tự biến đổi.`, "good");
    if (testMet(s) && d.stable) return say(`${right}Vẫn 6 proton nên vẫn là carbon, chỉ nặng hơn: ${d.a} amu. Thả thêm 1 neutron nữa xem hạt nhân còn bền không!`, s.guess === j.answer ? "good" : "warn");
    return say(`${brief(d)} Muốn có carbon nặng 14 amu: ${recipe(s, [6, 8, 6])}.`);
  }

  if (s.job === "electron") {
    if (s.step === 0) return atStart(s) ? say(`Em đoán: ${mine}. Kéo 1 electron ra khỏi lò để kiểm tra nào!`, "ask", true) : say(`Việc này chỉ lấy đi đúng 1 electron. Hãy ${recipe(s, [11, 12, 10])}.`, "warn", true);
    if (!testMet(s)) return say(`${brief(d)} Muốn có lại ion Na⁺: ${recipe(s, [11, 12, 10])}.`);
    if (s.plate === "minus") return say("Trái dấu thì hút: tấm âm kéo ion Na⁺ lại gần. Nó vẫn là sodium vì vẫn đủ 11 proton, không hề thêm proton nào.", "good");
    if (s.plate === "plus") return say("Cùng dấu + thì đẩy nhau: ion bị đẩy ra xa tấm. Chạm vào tấm để đổi dấu xem!", "warn");
    return say(`${right}Vẫn 11 proton nên vẫn là sodium. 11 điện tích + mà chỉ có 10 điện tích −, nên dư 1+. Chạm tấm kim loại bên phải, chọn dấu để hút nó!`, s.guess === j.answer ? "good" : "warn");
  }

  if (s.job === "proton") {
    if (s.step === 0) return atStart(s) ? say(`Em đoán: ${mine}. Kéo 1 proton thả vào lò để kiểm tra nào!`, "ask", true) : say(`Việc này chỉ thêm đúng 1 proton. Hãy ${recipe(s, [7, 6, 6])}.`, "warn", true);
    if (finishMet(s)) return say("Nguyên tử nitrogen bền! Phản ứng hoá học không đổi được số proton; chỉ phản ứng hạt nhân, như trong lòng ngôi sao, mới làm được.", "good");
    if (testMet(s)) return say(`${right}7 proton là nitrogen, không còn là carbon! Giờ làm cho nó hết mang điện và có hạt nhân bền nhé.`, s.guess === j.answer ? "good" : "warn");
    if (d.z !== 7) return say(`${d.z} proton là ${name}. Muốn có lại nitrogen, hãy ${d.z < 7 ? "thêm" : "bớt"} ${Math.abs(7 - d.z)} proton.`, "warn");
    const todo = [];
    if (!d.stable) todo.push(d.n < 7 ? "thêm neutron cho hạt nhân bền" : "bớt neutron cho hạt nhân bền");
    if (d.charge) todo.push(`${d.charge > 0 ? "thêm" : "bớt"} ${Math.abs(d.charge)} electron cho hết mang điện`);
    return say(`Vẫn là nitrogen vì có 7 proton. Còn thiếu: ${todo.join(", ")}.`);
  }

  if (s.job === "balance") {
    if (s.step === 0) {
      if (!s.tried.length) return say(`Em đoán: ${mine}. Thả từng loại hạt vào lò và nhìn kim cân!`, "ask", true);
      const seen = !last || !s.tried.includes(last) ? "" : last === "electron" ? "Thêm hay bớt electron, kim đứng yên! " : `Mỗi ${last} làm kim đi 1 amu. `;
      return say(`${seen}Còn phải thử: ${KINDS.filter(k => !s.tried.includes(k)).join(", ")}.`, "info");
    }
    return say(`${verdict}Proton và neutron nặng khoảng 1 amu mỗi hạt. Electron chỉ khoảng 0,00055 amu, nhẹ hơn proton khoảng 1.836 lần, nên kim đứng yên.`, s.guess === j.answer ? "good" : "warn");
  }

  // zoom
  const width = magnification(s.zoom, d.z, d.n);
  if (s.step === 2 && testMet(s)) {
    const share = Math.floor(nucleusShare(d.z, d.n, d.e) * 10000) / 100;
    return say(`${verdict}Hạt nhân chỉ như hạt đậu ${lengthText(nucleusInStadium(d.z, d.n))} giữa sân ${STADIUM} m! Nguyên tử rộng gấp ${roughly(emptiness(d.z, d.n))} lần nó, gần như trống rỗng, mà ${vn(share, 2)} % khối lượng nằm trong đó.`, s.guess === j.answer ? "good" : "warn");
  }
  const seen = FRAME * emptiness(d.z, d.n) / width; // frame width measured in nuclei
  const text = s.zoom === 0 && s.step === 2 ? "Nguyên tử và sân vận động luôn được phóng to như nhau. Kéo cần để xem lại!"
    : s.zoom === 0 ? `Em đoán: ${mine}. Kéo cần phóng to, hai khung cùng phóng như nhau, tới khi thấy hạt nhân!`
    : seen > SPECK ? `Phóng to ${roughly(width)} lần rồi mà chính giữa vẫn chưa thấy gì. Kéo tiếp!`
    : seen > 12 ? "Có chấm bé xíu ở chính giữa rồi! Kéo cần tới cùng."
    : "Hạt nhân đây rồi! Kéo cần tới cùng để xem rõ.";
  return say(text, "ask", s.zoom === 0 && s.step === 0);
}

function ordersTalk(s, say) {
  const t = currentOrder(s);
  if (s.sent === "yes") {
    const how = t.mystery ? ` ${t.z} proton, đó là ${t.label}.` : "";
    const left = ORDERS_FOR_STAR - s.filled.length;
    const more = left > 0 ? ` Còn ${left} đơn nữa là thắp sáng ngôi sao này.` : s.filled.length === ORDERS.length ? " Em đã giao đủ cả 10 đơn!" : " Muốn thử sức thì nhận đơn tiếp nhé.";
    return say(`Đúng món khách đặt!${how}${more}`, "good");
  }
  if (s.sent === "no") return say(mismatch(s, t), "warn");
  return say(`Đơn ${t.no}: ${t.mystery ? "" : "rèn giúp khách "}${orderText(t, s.detail)}${s.order === 0 && atStart(s) ? " Giữ tay trên khay để đổ nhiều hạt." : ""}`, "ask");
}
