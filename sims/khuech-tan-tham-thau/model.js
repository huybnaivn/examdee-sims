// Water crossing living membranes, in three places that share one rule.
//
//   lab      a drop of liquid on a glass slide with a red blood cell and a plant cell in it;
//   kitchen  a wilted vegetable put into a basin;
//   ward     a sample of blood that a drip bag runs into (a test tube, never a patient).
//
// Units: 1 = the water in one healthy cell. Salt is counted in "% × that unit", so salt / water is a
// concentration in % directly. The salt outside and the solutes inside a cell cannot cross the membrane;
// water can, both ways, all the time. What a learner sees is the difference of the two directions:
//
//   dV/dt = KC · (c_in − c_out − P),   c_in = 0,9 / V,   V = water in the cell (1 when healthy)
//
// P is the push of the plant cell wall once the cell fills it (P = WALL · (V − 1) for V > 1, in the same
// % units). A red blood cell has no wall: it bursts at V = BURST, and that cannot be undone.
// Plasmolysis can be undone, unless the cell has stayed below DRY for DRY_TIME seconds.
//
// 0,9 % NaCl being isotonic for red blood cells, and bursting near 0,5 %, are textbook figures.
// KC, WALL, DRY, DRY_TIME, the drop size and the traffic numbers are illustrative.

export const C_NORMAL = 0.9; // %
export const ISO_TOL = 0.05; // %, closer than this counts as isotonic (volume stays within about 5 %)
export const KC = 0.5; // 1/(s·%)
export const WALL = 8; // % per unit of volume above 1
export const BURST = 1.8; // volume at which a red blood cell bursts: 0,9 / 1,8 = 0,5 %
export const DRY = 0.4; // volume below which a plant cell is in danger
export const DRY_TIME = 30; // s it survives there
export const V_MIN = 0.25;
export const MIX = { min: 0, max: 3.5, step: 0.1 }; // %, the bottle the learner mixes; 3,5 % is sea water

export const POOL = 10; // water the slide holds; paper soaks up what is more
export const DROP = 1; // water in one drop
export const GAS_K = 0.35; // 1/s, how easily oxygen slips through a membrane
export const GAS_DROP = 1; // oxygen in one drop of the oxygen bottle (arbitrary units)

export const TRAFFIC = 9; // water molecules per second drawn crossing each way when nothing is dissolved
export const FREE = 0.2; // share of the free water that each 1 % of solute ties up (exaggerated)

export const BAG_DROPS = 20; // drops of one bag test
export const BAG_EVERY = 0.35; // s between them
export const CRISP = 0.6; // firmness at which the vegetable counts as rescued
const STILL = 0.02; // |dV/dt| below which a cell counts as settled

export const LIQUIDS = ["fresh", "iso", "mix", "gas"];
export const PLACES = ["lab", "kitchen", "ward"];
export const RESULTS = ["none", "ok", "burst", "shrink", "swell"];
export const WHYS = ["none", "burst", "shrink", "food"];
const ENUM = {
  place: PLACES,
  liquid: LIQUIDS,
  lens: ["rbc", "plant"],
  guessFlow: ["none", "in", "out", "stay"],
  guessBurst: ["none", "rbc", "plant", "both"],
  basin: ["board", "fresh", "iso", "mix"],
  bag: ["none", "fresh", "iso", "mix"],
  resFresh: RESULTS, resIso: RESULTS, resMix: RESULTS,
  why: WHYS,
};

const SPILL = 1.8; // %, the slide somebody spilled salt on
/** Two cells on a slide. "salty": the accident, both have already lost half their water. "healthy": 0,9 %. */
export const sample = kind => {
  const c = kind === "salty" ? SPILL : C_NORMAL;
  const v = C_NORMAL / c;
  return {
    water: POOL, salt: POOL * c, gas: 0,
    rbc: v, rbcBurst: false, rbcGas: 0,
    plant: v, plantDry: 0, plantDead: false, plantGas: 0,
  };
};
export const wiltedLeaf = () => ({ basin: "board", leaf: 0.6, leafDry: 0, leafDead: false });
export const bloodSample = () => ({ bagClock: 0, bagDrops: 0, bloodWater: POOL, bloodSalt: POOL * C_NORMAL, blood: 1, bloodBurst: false });

export const initialState = () => ({
  place: "lab",
  liquid: "fresh", // bottle chosen in the panel
  mix: 3, // %
  lens: "rbc", // which membrane the magnifier looks at
  faces: true,
  guessFlow: "none",
  guessBurst: "none",
  ...sample("salty"),
  ...wiltedLeaf(),
  bag: "none",
  ...bloodSample(),
  resFresh: "none", resIso: "none", resMix: "none",
  why: "none",
  knowHypo: false, knowIso: false, knowHyper: false, // words the learner has met after seeing the effect
});

/** Untrusted state in, safe known keys out. */
export function sanitize(incoming, base = initialState()) {
  const out = {};
  const src = incoming && typeof incoming === "object" ? incoming : {};
  const num = (key, lo, hi) => {
    const v = src[key];
    out[key] = typeof v === "number" && Number.isFinite(v) ? Math.min(hi, Math.max(lo, v)) : base[key];
  };
  for (const [key, list] of Object.entries(ENUM)) out[key] = list.includes(src[key]) ? src[key] : base[key];
  for (const key of Object.keys(base)) if (typeof base[key] === "boolean") out[key] = typeof src[key] === "boolean" ? src[key] : base[key];
  num("mix", MIX.min, MIX.max);
  out.mix = Math.round(out.mix * 10) / 10;
  num("water", POOL * 0.6, POOL * 1.4);
  num("salt", 0, MIX.max * out.water);
  num("gas", 0, GAS_DROP * out.water);
  num("rbc", V_MIN, BURST);
  num("plant", V_MIN, 1.3);
  num("rbcGas", 0, out.rbc);
  num("plantGas", 0, out.plant);
  num("plantDry", 0, DRY_TIME);
  num("leaf", V_MIN, 1.3);
  num("leafDry", 0, DRY_TIME);
  num("bloodWater", POOL * 0.6, POOL * 1.4);
  num("bloodSalt", 0, MIX.max * out.bloodWater);
  num("blood", V_MIN, BURST);
  num("bagClock", 0, 1e6);
  num("bagDrops", 0, BAG_DROPS);
  out.bagDrops = Math.floor(out.bagDrops);
  // what a bag does to blood is never taken on trust: a stored result is worked out again
  for (const [bag, key] of Object.entries(RES_KEY)) {
    if (out[key] === "none") continue;
    const end = trial(out, bag);
    out[key] = end[key];
    if (out.bag === bag && look(out.blood, out.bloodBurst) !== end[key]) for (const k of Object.keys(bloodSample())) out[k] = end[k];
  }
  return out;
}

// ---------- one cell and the liquid around it ----------
/** Concentration inside a cell, %: the solutes stay, so less water means a stronger solution. */
export const inside = v => C_NORMAL / v;
/** How hard the plant cell wall pushes back, in the same % units; 0 until the cell fills its wall. */
export const wallPush = (kind, v) => (kind === "plant" && v > 1 ? WALL * (v - 1) : 0);
/** What drives the water, %: above 0 it goes in, below 0 it goes out. */
export const drive = (kind, v, cOut) => inside(v) - cOut - wallPush(kind, v);
export const netFlow = (kind, v, cOut) => KC * drive(kind, v, cOut);
/** Water molecules drawn crossing per second in each direction. in − out is always proportional to netFlow. */
export const traffic = (kind, v, cOut) => ({
  in: TRAFFIC * (1 - FREE * cOut),
  out: TRAFFIC * (1 - FREE * (inside(v) - wallPush(kind, v))),
});

/** The outside solution compared with a healthy cell: "hypo" | "iso" | "hyper". */
export const tonicity = c => (Math.abs(c - C_NORMAL) <= ISO_TOL + 1e-9 ? "iso" : c < C_NORMAL ? "hypo" : "hyper");

/** Volume at which the flow stops, without a burst: 0,9 / V − c = P(V). */
export function restVolume(kind, c) {
  if (kind !== "plant" || c >= C_NORMAL) return Math.max(V_MIN, C_NORMAL / Math.max(c, 1e-9));
  // WALL·V² + (c − WALL)·V − 0,9 = 0
  const b = c - WALL;
  return (-b + Math.sqrt(b * b + 4 * WALL * C_NORMAL)) / (2 * WALL);
}
const PUSH_MAX = wallPush("plant", restVolume("plant", 0));
/** 0 = limp, 1 = as firm as pure water can make it. */
export const firmness = v => Math.min(1, wallPush("plant", v) / PUSH_MAX);
/** What a red blood cell looks like: "ok" | "burst" | "shrink" | "swell". */
export const look = (v, burst) => (burst ? "burst" : v < 0.95 ? "shrink" : v > 1.05 ? "swell" : "ok");

export const strength = (s, liquid) => (liquid === "fresh" ? 0 : liquid === "mix" ? s.mix : C_NORMAL);

/** Drying clock of a plant cell: runs while it is far too dry, falls back quickly otherwise. */
function dryClock(t, v, dt) {
  return v < DRY ? Math.min(DRY_TIME, t + dt) : Math.max(0, t - 4 * dt);
}

// ---------- the slide ----------
export const outside = s => s.salt / s.water; // %
export const gasOutside = s => s.gas / s.water;
/** Oxygen has spread evenly: every cell holds the same concentration as the liquid, within 6 %. */
export const gasEven = s => {
  const c = gasOutside(s);
  return c > 0.01 && [s.rbcBurst ? null : s.rbcGas / s.rbc, s.plantGas / s.plant].every(q => q === null || Math.abs(q - c) < 0.06 * c);
};
export const labFlow = (s, kind) => {
  if (kind === "rbc") return s.rbcBurst ? 0 : netFlow("rbc", s.rbc, outside(s));
  return s.plantDead ? 0 : netFlow("plant", s.plant, outside(s));
};

/** Everything on the slide, cells included: only drops and the paper change these sums. */
export function totals(s) {
  const n = s.rbcBurst ? 0 : 1;
  return {
    water: s.water + n * s.rbc + s.plant,
    salt: s.salt + C_NORMAL * (n + 1),
    gas: s.gas + n * s.rbcGas + s.plantGas,
  };
}

/** One drop falls in and mixes; the paper takes what the slide cannot hold. Returns what went out with the paper. */
export function addDrop(s, liquid) {
  if (!LIQUIDS.includes(liquid)) return { water: 0, salt: 0, gas: 0 };
  s.water += DROP;
  s.salt += DROP * strength(s, liquid);
  if (liquid === "gas") s.gas += GAS_DROP;
  const share = Math.max(0, s.water - POOL) / s.water;
  const gone = { water: s.water * share, salt: s.salt * share, gas: s.gas * share };
  s.water -= gone.water;
  s.salt -= gone.salt;
  s.gas -= gone.gas;
  return gone;
}

/** Advance the slide. Returns "burst" or "dead" on the step it happens, else "". */
export function stepLab(s, dt) {
  let news = "";
  const c = outside(s);
  if (!s.rbcBurst) {
    const v = Math.max(V_MIN, s.rbc + netFlow("rbc", s.rbc, c) * dt);
    s.water -= v - s.rbc;
    s.rbc = v;
    const g = GAS_K * (gasOutside(s) - s.rbcGas / s.rbc) * dt;
    s.gas -= g;
    s.rbcGas += g;
    if (s.rbc >= BURST) { // the membrane is torn: all it held is now part of the liquid
      s.rbcBurst = true;
      s.water += s.rbc;
      s.salt += C_NORMAL;
      s.gas += s.rbcGas;
      s.rbcGas = 0;
      s.rbc = BURST;
      news = "burst";
    }
  }
  if (!s.plantDead) {
    const v = Math.max(V_MIN, s.plant + netFlow("plant", s.plant, c) * dt);
    s.water -= v - s.plant;
    s.plant = v;
    s.plantDry = dryClock(s.plantDry, v, dt);
    if (s.plantDry >= DRY_TIME) { s.plantDead = true; news = news || "dead"; }
  }
  const g = GAS_K * (gasOutside(s) - s.plantGas / s.plant) * dt;
  s.gas -= g;
  s.plantGas += g;
  return news;
}

export const labStill = s => Math.abs(labFlow(s, "rbc")) < STILL && Math.abs(labFlow(s, "plant")) < STILL;
/** Mission 1: both cells back to their healthy size, alive and settled, in a liquid that keeps them so. */
export const labMet = s => !s.rbcBurst && !s.plantDead && labStill(s) && tonicity(outside(s)) === "iso" && look(s.rbc) === "ok" && s.plant >= 0.95;

/** What really happens to the water of the blood cell right now: "in" | "out" | "stay". */
export const flowNow = s => {
  const f = labFlow(s, "rbc");
  return Math.abs(f) < STILL ? "stay" : f > 0 ? "in" : "out";
};

// ---------- the kitchen ----------
/** Concentration around the leaf, or null on the board (drying in the air is left out). A basin is so large that it stays the same. */
export const basinStrength = s => (s.basin === "board" ? null : strength(s, s.basin));
export const leafFlow = s => (s.leafDead || s.basin === "board" ? 0 : netFlow("plant", s.leaf, basinStrength(s)));
export function stepKitchen(s, dt) {
  if (s.leafDead) return "";
  s.leaf = Math.max(V_MIN, s.leaf + leafFlow(s) * dt);
  if (s.basin === "board") return "";
  s.leafDry = dryClock(s.leafDry, s.leaf, dt);
  if (s.leafDry < DRY_TIME) return "";
  s.leafDead = true;
  return "dead";
}
export const leafStill = s => Math.abs(leafFlow(s)) < STILL;
/** 1 = hanging down, 0 = standing up. A cell that merely fills its wall (V = 1) is still a little limp. */
export const droop = v => (v < 1 ? 0.4 + 0.6 * Math.min(1, (1 - v) / 0.55) : 0.4 * (1 - firmness(v)));
/** Mission 2: the vegetable is firm again. */
export const kitchenMet = s => !s.leafDead && firmness(s.leaf) >= CRISP;

// ---------- the ward ----------
export const bloodOutside = s => s.bloodSalt / s.bloodWater;
export const bloodFlow = s => (s.bloodBurst ? 0 : netFlow("rbc", s.blood, bloodOutside(s)));
const RES_KEY = { fresh: "resFresh", iso: "resIso", mix: "resMix" };
export const resultOf = (s, bag) => s[RES_KEY[bag]] ?? "none";
export const bagRunning = s => s.bag !== "none" && resultOf(s, s.bag) === "none";

/** Hang a bag: always on a fresh sample. */
export function hangBag(s, bag) {
  s.bag = ENUM.bag.includes(bag) ? bag : "none";
  Object.assign(s, bloodSample());
  if (s.bag !== "none") s[RES_KEY[s.bag]] = "none";
}
/** Advance the test. Returns "burst" when the cells burst, "done" when the bag has shown what it does. */
export function stepWard(s, dt) {
  if (!bagRunning(s)) return "";
  s.bagClock += dt;
  while (s.bagDrops < BAG_DROPS && s.bagClock >= (s.bagDrops + 1) * BAG_EVERY) {
    s.bagDrops++;
    s.bloodWater += DROP;
    s.bloodSalt += DROP * strength(s, s.bag);
    const share = Math.max(0, s.bloodWater - POOL) / s.bloodWater;
    s.bloodWater *= 1 - share;
    s.bloodSalt *= 1 - share;
  }
  if (!s.bloodBurst) {
    const v = Math.max(V_MIN, s.blood + bloodFlow(s) * dt);
    s.bloodWater -= v - s.blood;
    s.blood = v;
    if (v >= BURST) {
      s.bloodBurst = true;
      s.bloodWater += v;
      s.bloodSalt += C_NORMAL;
      s.blood = BURST;
      return "burst";
    }
  }
  if (s.bagDrops >= BAG_DROPS && Math.abs(bloodFlow(s)) < STILL) {
    s[RES_KEY[s.bag]] = look(s.blood, s.bloodBurst);
    return "done";
  }
  return "";
}
/** A whole bag test at once, on a copy. */
export function trial(s, bag) {
  const t = { ...s };
  hangBag(t, bag);
  for (let k = 0; k < 6000 && bagRunning(t); k++) stepWard(t, 1 / 60);
  return t;
}
/** The bag that kept the cells as they were, or null. */
export const goodBag = s => (s.resIso === "ok" ? "iso" : s.resMix === "ok" ? "mix" : null);
/** Mission 3: a safe bag was found by testing, and the learner knows why pure water must never be used. */
export const wardMet = s => goodBag(s) !== null && s.why === "burst";

// ---------- words ----------
const pct = c => `${c.toLocaleString("vi-VN", { maximumFractionDigits: 1 })} %`;
const TERM = {
  hypo: "Nước ngoài nhạt hơn tế bào như thế gọi là nhược trương.",
  iso: "Nước ngoài như thế gọi là đẳng trương.",
  hyper: "Nước ngoài mặn hơn tế bào như thế gọi là ưu trương.",
};
const KNOW = { hypo: "knowHypo", iso: "knowIso", hyper: "knowHyper" };
/** Remember the word for an effect the learner has just seen. Returns true when it is new. */
export function learn(s, t) {
  const fresh = !s[KNOW[t]];
  s[KNOW[t]] = true;
  return fresh;
}

/** Water leaves a firm plant cell although the liquid outside is the weaker one: the wall squeezes it out. */
const squeezed = (v, cOut) => netFlow("plant", v, cOut) < 0 && cOut <= inside(v);

/** Why the cells on the slide look the way they do. */
export function explainLab(s) {
  if (s.rbcBurst) return "Hồng cầu vỡ rồi! Nước vào quá nhiều mà nó chỉ có lớp màng mỏng. Tế bào thực vật có thêm thành cứng giữ lại nên không vỡ.";
  if (s.plantDead) return "Tế bào thực vật thiếu nước quá lâu nên đã chết. Nhỏ thêm nước lúc này cũng không cứu được nữa.";
  const f = labFlow(s, "rbc");
  const p = labFlow(s, "plant");
  const main = Math.abs(f) >= STILL ? f : p;
  if (Math.abs(main) >= STILL) {
    if (main === p && squeezed(s.plant, outside(s))) return "Tế bào thực vật đang căng: thành cứng ép vào, đẩy bớt nước ra ngoài cho tới khi nước vào và ra bằng nhau.";
    return main > 0
      ? "Nước ngoài nhạt hơn trong tế bào nên nước vào nhiều hơn ra: tế bào phồng dần lên."
      : "Nước ngoài mặn hơn trong tế bào nên nước ra nhiều hơn vào: tế bào teo dần lại.";
  }
  const t = tonicity(outside(s));
  const term = s[KNOW[t]] ? ` ${TERM[t]}` : "";
  if (t === "iso") return `Nước vào và ra bằng nhau nên hai tế bào giữ nguyên cỡ.${term}`;
  if (t === "hyper") return `Hồng cầu nhăn lại, còn màng tế bào thực vật tách khỏi thành: co nguyên sinh.${term}`;
  return `Hồng cầu phồng hơn lúc khỏe. Tế bào thực vật cũng hút nước, nhưng có thành giữ lại nên chỉ căng lên.${term}`;
}

export function explainKitchen(s) {
  if (s.leafDead) return "Rau nhũn hẳn: tế bào mất nước quá lâu nên đã chết, ngâm lại cũng không tươi được.";
  const c = basinStrength(s);
  if (c === null) {
    if (kitchenMet(s)) return "Rau đã cứng giòn. Thử thả nó vào chậu nước muối xem sao.";
    return "Rau héo vì tế bào mất nước, không còn căng để đỡ lá. Thả bó rau vào chậu nào thì tươi lại?";
  }
  const f = leafFlow(s);
  if (Math.abs(f) >= STILL) {
    if (squeezed(s.leaf, c)) return "Nước trong chậu không còn nhạt như trước, nên thành cứng của tế bào đẩy bớt nước ra ngoài. Lá bớt căng một chút.";
    return f > 0
      ? "Nước trong chậu nhạt hơn trong tế bào lá nên nước vào nhiều hơn ra. Lá đang căng dần."
      : "Nước trong chậu mặn hơn trong tế bào lá nên nước bị kéo ra ngoài. Lá mềm dần.";
  }
  if (firmness(s.leaf) >= CRISP) return "Tế bào nào cũng căng nước và tựa vào thành cứng, nên lá đứng lên, giòn trở lại.";
  if (s.leaf >= 0.95) return `Tế bào đủ nước nhưng chưa căng, vì chậu ${pct(c)} ${c >= 0.8 ? "mặn gần bằng" : "chỉ nhạt hơn một chút so với"} trong tế bào. Rau vẫn hơi mềm.`;
  return "Nước muối kéo nước ra khỏi lá: tế bào co nguyên sinh, rau càng héo. Trộn nộm với muối ra nước cũng vì thế.";
}

export function explainWard(s) {
  if (s.bag === "none") return "Bác sĩ nhờ em thử trên ống máu mô phỏng: túi nào giữ hồng cầu nguyên vẹn? Kéo một túi lên móc.";
  const c = pct(strength(s, s.bag));
  if (s.bloodBurst) return `Dịch ${c} nhạt hơn hồng cầu nhiều: nước tràn vào, hồng cầu phồng lên rồi vỡ. Không bao giờ được truyền nước cất!`;
  if (bagRunning(s)) {
    const f = bloodFlow(s);
    if (Math.abs(f) < STILL) return `Dịch ${c} đang chảy vào ống máu mô phỏng. Nhìn các hồng cầu xem có đổi hình dạng không.`;
    return f > 0 ? "Máu bị pha nhạt đi nên nước đi vào hồng cầu: chúng đang phồng lên." : "Máu mặn lên nên nước bị kéo ra: hồng cầu đang nhăn lại.";
  }
  const r = look(s.blood, false);
  if (r === "ok") return `Hồng cầu giữ nguyên: dịch ${c} đẳng trương với máu, nước vào và ra bằng nhau.`;
  if (r === "shrink") return `Dịch ${c} ưu trương: hồng cầu mất nước, nhăn lại. Thử túi khác nhé.`;
  return `Dịch ${c} nhược trương: hồng cầu phồng lên, dễ vỡ. Thử túi khác nhé.`;
}
export const explain = s => ({ lab: explainLab, kitchen: explainKitchen, ward: explainWard })[s.place](s);
