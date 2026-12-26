// Separating mixtures at a seaside science camp.
//
// A mixture is { substance id: mass in g }. Every substance always sits somewhere: in the mixture
// beaker (jar), in the tool (work), in the receiver or on the magnet (out), set aside from step 1
// (aside), splashed on the bench (spill) or gone into the air (air). Nothing is created or lost: the
// functions below only move grams between those places, using the documented properties of the
// substances. `apply` gives the end result of a method at once; `advance` plays it out in time and
// ends in the same place (the tests compare the two).

// Boiling points in °C at 1 atm; densities in g/mL near 20 °C (solids: the grain itself; bulk: a loose pile).
// Cooking oil is itself a mixture with no sharp boiling point: 300 °C stands for "far above water".
export const COMPONENTS = {
  nuoc: { name: "nước", kind: "liquid", bp: 100, density: 1.0 },
  ethanol: { name: "rượu", kind: "liquid", bp: 78.3, density: 0.789 },
  dau: { name: "dầu", kind: "liquid", bp: 300, density: 0.92 },
  cat: { name: "cát", kind: "solid", bp: 2230, density: 2.65, bulk: 1.6 },
  muoi: { name: "muối", kind: "solid", bp: 1465, density: 2.16, bulk: 1.2 },
  sat: { name: "sắt", kind: "solid", bp: 2862, density: 7.87, bulk: 2.6, magnetic: true },
  luuhuynh: { name: "lưu huỳnh", kind: "solid", bp: 444.6, density: 2.07, bulk: 1.0 },
};
export const IDS = Object.keys(COMPONENTS);
export const BOILING = Object.fromEntries(Object.entries(COMPONENTS).map(([id, c]) => [id, c.bp]));

const SOLUBLE = { muoi: ["nuoc"] }; // solid -> liquids that dissolve it
export const SALT_LIMIT = 0.36; // g of salt that 1 g of water can dissolve near 20 °C
const SALT_ROOM = 0.3; // mL that 1 g of dissolved salt adds to the water
const MISCIBLE = [["nuoc", "ethanol"]]; // pairs of liquids that mix completely
const VOLATILE_BELOW = 150; // °C: liquids that boil away when heated here
export const SPLASH = 0.1; // g of oil thrown out of an open dish per g of water boiling under it (illustrative)
export const CARRY = 0.06; // g of oil carried into the receiver per g of water distilled from under it (illustrative)

// ---------- the learner's jobs ----------
// `want`: what has to be collected on its own. `parts`: the state keys that set the amounts.
export const JOBS = [
  { id: "cat-nuoc", name: "Cát + nước", parts: { cat: "gCat", nuoc: "gNuoc" }, want: ["nuoc"], ask: "nước trong",
    story: "Nước bị lẫn cát. Cô cần nước trong để rửa rau.",
    fact: "Nhà máy nước cũng cho nước chảy qua lớp cát để giữ bụi bẩn lại. Nước lọc xong trong hơn, nhưng chưa chắc đã uống được." },
  { id: "muoi-nuoc", name: "Muối + nước", parts: { muoi: "gMuoi", nuoc: "gNuoc" }, want: ["muoi"], ask: "muối",
    story: "Muối rơi vào nước rồi tan mất. Cô cần muối để nấu canh.",
    fact: "Ở ruộng muối, nắng và gió làm nước biển bay hơi, để lại muối." },
  { id: "dau-nuoc", name: "Dầu + nước", parts: { dau: "gDau", nuoc: "gNuoc" }, want: ["dau", "nuoc"], ask: "cả dầu lẫn nước",
    story: "Dầu ăn đổ lẫn vào nước. Cô cần lấy lại cả dầu lẫn nước, để riêng.",
    fact: "Dầu tràn trên biển cũng nổi lên mặt nước, nên người ta quây phao rồi hút lớp dầu ở trên." },
  { id: "sat-luuhuynh", name: "Sắt + lưu huỳnh", parts: { sat: "gSat", luuhuynh: "gLuuhuynh" }, want: ["sat", "luuhuynh"], ask: "riêng từng loại bột",
    story: "Bột sắt lẫn vào bột lưu huỳnh. Cô cần để riêng từng loại.",
    fact: "Bãi phế liệu dùng nam châm rất lớn để nhặt sắt thép ra khỏi rác." },
  { id: "ruou-nuoc", name: "Rượu + nước", parts: { ethanol: "gRuou" }, want: ["ethanol"], ask: "rượu đậm hơn",
    story: "Rượu bị pha loãng, đèn cồn cháy rất yếu. Cô cần rượu đậm hơn.",
    fact: "Tinh dầu sả, tinh dầu bưởi cũng được lấy ra bằng cách chưng cất." },
  { id: "cat-muoi-nuoc", name: "Cát + muối + nước", parts: { cat: "gCat", muoi: "gMuoi", nuoc: "gNuoc" }, want: ["cat", "muoi"], ask: "cát và muối, để riêng",
    story: "Thử thách: lấy riêng cát và muối khô. Chỉ được dùng 2 dụng cụ!",
    fact: "Muối thô thường lẫn cát. Người ta hoà tan muối, lọc bỏ cát rồi mới làm khô để có muối sạch." },
];
export const CHALLENGE_ID = "cat-muoi-nuoc";
export const RICH = { grams: 25, percent: 65 }; // what counts as "rượu đậm hơn"
export const TOLERANCE = 3; // g of something else that may stay with a collected substance

export const METHODS = [
  { id: "loc", name: "lọc", tool: "Giấy lọc", key: "kích thước hạt" },
  { id: "co-can", name: "cô cạn", tool: "Đèn và bát sứ", key: "nhiệt độ sôi" },
  { id: "chiet", name: "chiết", tool: "Phễu chiết", key: "khối lượng riêng" },
  { id: "nam-cham", name: "dùng nam châm", tool: "Nam châm", key: "từ tính" },
  { id: "chung-cat", name: "chưng cất", tool: "Bộ chưng cất", key: "nhiệt độ sôi" },
];

// The method the grade 6 textbook uses for each two-substance mixture.
export const RECOMMENDED = { "cat-nuoc": "loc", "muoi-nuoc": "co-can", "dau-nuoc": "chiet", "sat-luuhuynh": "nam-cham", "ruou-nuoc": "chung-cat" };

export const PLACES = {
  "giay-loc": "trên giấy lọc",
  "nuoc-loc": "trong cốc hứng",
  hoi: "bay vào không khí",
  bat: "trong bát sứ",
  "van-ra": "văng ra bàn",
  pheu: "trong phễu chiết",
  "lop-tren": "trong phễu chiết (lớp trên)",
  "lop-duoi": "trong cốc hứng (lớp dưới)",
  "nam-cham": "trên nam châm",
  giay: "trong khay",
  "binh-hung": "trong cốc hứng",
  "binh-cau": "trong bình cầu",
};

/** Amounts the learner may choose, g. Kept so that every mixture fits every tool and all the salt dissolves. */
export const AMOUNTS = {
  gCat: { min: 10, max: 30, step: 5 },
  gMuoi: { min: 5, max: 25, step: 5 },
  gNuoc: { min: 80, max: 120, step: 10 },
  gDau: { min: 20, max: 60, step: 10 },
  gSat: { min: 5, max: 20, step: 5 },
  gLuuhuynh: { min: 5, max: 20, step: 5 },
  gRuou: { min: 35, max: 60, step: 5 }, // in 100 g of mixture
};
export const SPIRIT_TOTAL = 100; // g of alcohol + water

export const jobOf = id => JOBS.find(j => j.id === id) ?? JOBS[0];
export const methodOf = id => METHODS.find(m => m.id === id) ?? null;
export const indexOf = (list, id) => list.findIndex(x => x.id === id) + 1; // 0 = none
export const isChallenge = s => jobOf(s.mix).id === CHALLENGE_ID;

export const initialState = () => ({
  mix: "cat-nuoc",
  tool: "loc", // the first job starts with the tool already on the bench, so pouring is all there is to learn
  step1: "none", // challenge: the tool used in the first step once that step is over
  guess: "none", // "yes" | "no": will this tool do the job?
  flame: false, // burner or hotplate on
  tap: 0, // %, how far the tap of the separating funnel is open
  temp: 25, // °C, what is being heated
  settle: 0, // 0…1, how far two layers have parted after pouring
  done: false, // the tool has done all it can with this mixture
  jar: { cat: 20, nuoc: 100 }, // g, see the header
  work: {}, out: {}, aside: {}, spill: {}, air: {},
  solved: [], // jobs finished
  focus: "auto", // where the magnifier looks
  sky: "chieu",
  gCat: 20, gMuoi: 10, gNuoc: 100, gDau: 40, gSat: 10, gLuuhuynh: 10, gRuou: 40,
});
export const HELD = ["jar", "work", "out", "aside", "spill", "air"]; // every place grams can be
export const FOCUS = ["auto", "jar", "work", "out"];
export const SKIES = { chieu: "Hoàng hôn", trua: "Buổi trưa", dem: "Đêm trăng" };

// ---------- small helpers ----------
export const clampTo = (v, { min, max, step }) => {
  const n = Number.isFinite(v) ? v : min;
  return Math.min(max, Math.max(min, min + Math.round((n - min) / step) * step));
};
export const sum = comps => Object.values(comps).reduce((a, b) => a + b, 0);
const EMPTY = 0.02; // g: less than this counts as nothing left
const pick = (comps, ids) => Object.fromEntries(ids.filter(id => comps[id] > 0).map(id => [id, comps[id]]));
export const miscible = (a, b) => MISCIBLE.some(pair => pair.includes(a) && pair.includes(b));
const num = (n, digits = 0) => (Math.abs(n) < 0.5 * 10 ** -digits ? 0 : n).toLocaleString("vi-VN", { maximumFractionDigits: digits });
export const cap = t => t[0].toUpperCase() + t.slice(1);

/** Move grams from one place to another; a trace left behind goes along, so nothing is ever lost. */
function move(from, to, ids, grams) {
  const have = ids.filter(id => from[id] > 0);
  const total = have.reduce((m, id) => m + from[id], 0);
  if (!total) return 0;
  const share = total - grams < EMPTY ? 1 : grams / total;
  for (const id of have) {
    const g = share === 1 ? from[id] : from[id] * share;
    to[id] = (to[id] ?? 0) + g;
    if (share === 1) delete from[id];
    else from[id] -= g;
  }
  return total * share;
}

/** What the current job starts from, g. */
export function recipe(s) {
  const job = jobOf(s.mix);
  const out = Object.fromEntries(Object.entries(job.parts).map(([id, key]) => [id, clampTo(s[key], AMOUNTS[key])]));
  if (job.id === "ruou-nuoc") out.nuoc = SPIRIT_TOTAL - out.ethanol;
  return out;
}

/** Sort the components of a mixture by how they sit in it. */
export function analyse(comps) {
  const ids = Object.keys(comps).filter(id => comps[id] > 0);
  const liquids = ids.filter(id => COMPONENTS[id].kind === "liquid");
  const solids = ids.filter(id => COMPONENTS[id].kind === "solid");
  const solvent = id => liquids.find(l => SOLUBLE[id]?.includes(l));
  return { ids, liquids, solids, dissolved: solids.filter(solvent), undissolved: solids.filter(id => !solvent(id)), solvent };
}

/** The liquid layers from the bottom up (denser below), each with what is dissolved in it: { ids, mass, ml }. */
export function layers(comps) {
  const a = analyse(comps);
  const out = [];
  for (const id of [...a.liquids].sort((p, q) => COMPONENTS[q].density - COMPONENTS[p].density)) {
    const salts = a.dissolved.filter(d => a.solvent(d) === id);
    const mass = comps[id] + salts.reduce((m, d) => m + comps[d], 0);
    const ml = comps[id] / COMPONENTS[id].density + salts.reduce((m, d) => m + comps[d] * SALT_ROOM, 0);
    const mate = out.find(layer => layer.ids.some(other => miscible(other, id)));
    if (mate) Object.assign(mate, { ids: [...mate.ids, id, ...salts], mass: mate.mass + mass, ml: mate.ml + ml });
    else out.push({ ids: [id, ...salts], mass, ml });
  }
  return out;
}
/** Percent of alcohol by mass, or 0. */
export const percent = comps => (comps.ethanol > 0 ? (100 * comps.ethanol) / (comps.ethanol + (comps.nuoc ?? 0)) : 0);

// ---------- vessels: inner radius (cm) at a height (cm) above the inner bottom ----------
const sphere = (R, y) => Math.sqrt(Math.max(0, 2 * R * y - y * y));
const DISH_R = (5.8 ** 2 + 3.4 ** 2) / 6.8;
export const FLASK_R = 4;
const curve = (h, f, n = 24) => Array.from({ length: n + 1 }, (_, i) => [(h * i) / n, f((h * i) / n)]);
/** A smooth outline through a few [height, radius] points. */
const rounded = points => points.flatMap(([y1, r1], i) => {
  if (i === points.length - 1) return [[y1, r1]];
  const [y0, r0] = points[Math.max(0, i - 1)];
  const [y2, r2] = points[i + 1];
  const [y3, r3] = points[Math.min(points.length - 1, i + 2)];
  const [m1, m2] = [((r2 - r0) / (y2 - y0)) * (y2 - y1), ((r3 - r1) / (y3 - y1)) * (y2 - y1)];
  return Array.from({ length: 6 }, (_, k) => {
    const t = k / 6;
    return [y1 + (y2 - y1) * t, (2 * t ** 3 - 3 * t * t + 1) * r1 + (t ** 3 - 2 * t * t + t) * m1 + (3 * t * t - 2 * t ** 3) * r2 + (t ** 3 - t * t) * m2];
  });
});
export const VESSELS = {
  beaker: [[0, 3], [8, 3]],
  funnel: [[0, 0.02], [7.5, 7.5 * Math.tan(Math.PI / 6)]], // a folded filter paper opens to a 60° cone
  dish: curve(3.4, y => sphere(DISH_R, y)),
  separator: rounded([[0, 0.32], [1.4, 1.3], [4.6, 3.95], [5.8, 4.4], [6.9, 4.05], [7.9, 2.5], [8.7, 1.5], [9.6, 1.4]]),
  tray: [[0, 5.8], [2, 5.8]],
  flask: curve(2 * FLASK_R - 0.25, y => sphere(FLASK_R, y)),
};
export const VESSEL_OF = { loc: "funnel", "co-can": "dish", chiet: "separator", "nam-cham": "tray", "chung-cat": "flask" };

/** Volume in mL below a height: the profile turned round its axis, cone slice by cone slice. */
export function volumeBelow(profile, y) {
  let v = 0;
  for (let i = 1; i < profile.length; i++) {
    const [y0, r0] = profile[i - 1];
    const [y1, r1] = profile[i];
    if (y <= y0) break;
    const t = Math.min(1, (y - y0) / (y1 - y0));
    const r = r0 + (r1 - r0) * t;
    v += (Math.PI * (y1 - y0) * t * (r0 * r0 + r0 * r + r * r)) / 3;
  }
  return v;
}
export const topOf = profile => profile[profile.length - 1][0];
export const capacity = vessel => volumeBelow(VESSELS[vessel], topOf(VESSELS[vessel]));
/** Height in cm that a volume in mL reaches. */
export function levelFor(profile, ml) {
  let lo = 0;
  let hi = topOf(profile);
  if (ml <= 0) return 0;
  if (ml >= volumeBelow(profile, hi)) return hi;
  for (let i = 0; i < 26; i++) {
    const mid = (lo + hi) / 2;
    if (volumeBelow(profile, mid) < ml) lo = mid;
    else hi = mid;
  }
  return (lo + hi) / 2;
}
/** Room taken by a mixture, mL: liquids and the grains in them, or a loose pile when dry. */
export function volumeOf(comps) {
  const a = analyse(comps);
  const liquid = layers(comps).reduce((v, l) => v + l.ml, 0);
  return liquid + a.undissolved.reduce((v, id) => v + comps[id] / (liquid > 1 ? COMPONENTS[id].density : COMPONENTS[id].bulk), 0);
}
/** Heights for drawing: top of the pile of grains (what is lying there: g) and of each liquid layer, cm. */
export function fill(vessel, comps) {
  const profile = VESSELS[vessel];
  const a = analyse(comps);
  const grains = a.undissolved.reduce((v, id) => v + comps[id] / COMPONENTS[id].density, 0);
  let ml = grains;
  let from = 0;
  const levels = layers(comps).map(l => {
    ml += l.ml;
    const to = levelFor(profile, ml);
    const level = { ids: l.ids, mass: l.mass, from, to };
    from = to;
    return level;
  });
  const lying = [...a.undissolved.map(id => [id, comps[id]]), ...(crystals(comps) && !a.undissolved.includes("muoi") ? [["muoi", crystals(comps)]] : [])];
  return { pile: levelFor(profile, lying.reduce((v, [id, g]) => v + g / COMPONENTS[id].bulk, 0)), lying: Object.fromEntries(lying), levels, top: from };
}
/** Salt that the water left can no longer keep dissolved, g: it falls out as crystals while the dish dries. */
export const crystals = comps => Math.max(0, (comps.muoi ?? 0) - SALT_LIMIT * (comps.nuoc ?? 0));

// ---------- boiling ----------
// Ethanol–water at 1 atm: mole fraction of ethanol in the liquid, in the vapour above it, boiling point °C.
const VLE_X = [0, 0.019, 0.0721, 0.0966, 0.1238, 0.1661, 0.2337, 0.2608, 0.3273, 0.3965, 0.5079, 0.5198, 0.5732, 0.6763, 0.7472, 0.8943];
const VLE_Y = [0, 0.17, 0.3891, 0.4375, 0.4704, 0.5089, 0.5445, 0.558, 0.5826, 0.6122, 0.6564, 0.6599, 0.6841, 0.7385, 0.7815, 0.8943];
const VLE_T = [100, 95.5, 89, 86.7, 85.3, 84.1, 82.7, 82.3, 81.5, 80.7, 79.8, 79.7, 79.3, 78.74, 78.41, 78.15];
const M_ETHANOL = 46.07;
const M_WATER = 18.015;
const lookup = (x, table) => {
  let i = 1;
  while (i < VLE_X.length - 1 && VLE_X[i] < x) i++;
  const t = Math.min(1, Math.max(0, (x - VLE_X[i - 1]) / (VLE_X[i] - VLE_X[i - 1])));
  return table[i - 1] + t * (table[i] - table[i - 1]);
};
const molShare = comps => {
  const e = (comps.ethanol ?? 0) / M_ETHANOL;
  const w = (comps.nuoc ?? 0) / M_WATER;
  return e + w ? e / (e + w) : 0;
};
/** Share of alcohol, by mass, in the vapour over a boiling mixture of alcohol and water. */
export function vapourShare(comps) {
  if (!(comps.nuoc > 0)) return comps.ethanol > 0 ? 1 : 0;
  const y = lookup(molShare(comps), VLE_Y);
  return (y * M_ETHANOL) / (y * M_ETHANOL + (1 - y) * M_WATER);
}
/** Temperature at which a mixture boils, °C (what the thermometer shows), or null if nothing here will boil. */
export function boilTemp(comps) {
  const { liquids } = analyse(comps);
  if (liquids.includes("nuoc") && liquids.includes("ethanol")) return lookup(molShare(comps), VLE_T);
  const bp = Math.min(...liquids.map(id => COMPONENTS[id].bp));
  return bp < VOLATILE_BELOW ? bp : null;
}

/** Let `grams` boil off from a mixture. Vapour goes to `to`, droplets of oil thrown up by the steam to `oily`. */
function boilOff(from, to, oily, rate, grams) {
  const gone = analyse(from).liquids.filter(id => COMPONENTS[id].bp < VOLATILE_BELOW);
  if (!gone.length) return 0;
  let g = Math.min(grams, gone.reduce((m, id) => m + from[id], 0));
  const out = g;
  if (gone.length === 2) {
    const e = Math.min(from.ethanol, g * vapourShare(from));
    move(from, to, ["ethanol"], e);
    if (from.nuoc > 0) move(from, to, ["nuoc"], g - e);
  } else move(from, to, gone, g);
  if (from.dau > 0) move(from, oily, ["dau"], Math.min(from.dau, out * rate));
  return out;
}

export const STOP_AT = 90; // °C: a good moment to stop distilling alcohol

// ---------- the end result of a method ----------
/** Apply one method to a mixture: { fractions: [{ place, comps }] }. Masses are conserved. */
export function apply(method, comps) {
  const a = analyse(comps);
  const all = place => ({ fractions: [{ place, comps: pick(comps, a.ids) }] });
  const split = parts => ({ fractions: parts.map(([place, c]) => ({ place, comps: c })).filter(f => sum(f.comps) > 0) });
  const by = parts => split(parts.map(([place, ids]) => [place, pick(comps, ids)]));
  switch (method) {
    case "loc":
      if (!a.liquids.length) return all("giay-loc");
      return by([["giay-loc", a.undissolved], ["nuoc-loc", [...a.liquids, ...a.dissolved]]]);
    case "co-can": {
      const [left, air, spill] = [{ ...comps }, {}, {}];
      while (boilOff(left, air, spill, SPLASH, 0.5));
      return split([["hoi", air], ["bat", left], ["van-ra", spill]]);
    }
    case "chiet": {
      const ls = layers(comps);
      if (!ls.length || a.undissolved.length || ls.length < 2) return all("pheu");
      return by([["lop-duoi", ls[0].ids], ["lop-tren", ls.slice(1).flatMap(l => l.ids)]]);
    }
    case "nam-cham": {
      const pulled = a.ids.filter(id => COMPONENTS[id].magnetic);
      return by([["nam-cham", pulled], ["giay", a.ids.filter(id => !pulled.includes(id))]]);
    }
    case "chung-cat": {
      const [left, over] = [{ ...comps }, {}];
      const spirits = comps.ethanol > 0 && comps.nuoc > 0;
      while ((!spirits || boilTemp(left) < STOP_AT) && boilOff(left, over, over, CARRY, 0.25));
      return split([["binh-hung", over], ["binh-cau", left]]);
    }
    default:
      return all("giay");
  }
}

const pure = f => f.place !== "hoi" && f.place !== "van-ra" && Object.keys(f.comps).length === 1;
/** A separation works when it gives at least two fractions and at least one collected fraction is a single substance. */
export const works = fractions => fractions.length >= 2 && fractions.some(pure);

/** One method on one job's mixture, in the default amounts. */
export function outcome(mix, method) {
  const input = recipe({ ...initialState(), mix });
  const { fractions } = apply(method, input);
  return { input, fractions, works: works(fractions), recommended: RECOMMENDED[mix] === method };
}

/** Challenge: what the second step starts from: the part that is still a mixture, what was set aside, what has gone. */
export function afterStep1(step1, comps) {
  const { fractions } = apply(step1, comps);
  const mixed = fractions.find(f => f.place !== "hoi" && Object.keys(f.comps).length > 1);
  const aside = {};
  for (const f of fractions) if (f !== mixed && f.place !== "hoi") move({ ...f.comps }, aside, Object.keys(f.comps), sum(f.comps));
  return { fractions, input: mixed?.comps ?? {}, aside, air: { ...(fractions.find(f => f.place === "hoi")?.comps ?? {}) } };
}

/** The challenge: two methods in a row. Success: sand and salt each end up alone and dry. */
export function runSequence(step1, step2, comps = recipe({ ...initialState(), mix: CHALLENGE_ID })) {
  const first = afterStep1(step1, comps);
  const second = apply(step2, first.input);
  const kept = first.fractions.filter(f => f.place === "hoi" || Object.keys(f.comps).length === 1);
  const final = [...kept, ...second.fractions].filter(f => sum(f.comps) > 0);
  return { input2: first.input, final, success: jobOf(CHALLENGE_ID).want.every(id => final.some(f => pure(f) && f.comps[id] > 0)) };
}

// ---------- the bench ----------
export const stepNo = s => (isChallenge(s) && s.step1 !== "none" ? 2 : 1);
/** Grams of everything, everywhere. Always equals the grams of the recipe. */
export const totalNow = s => HELD.reduce((m, place) => m + sum(s[place]), 0);
/** The state of a batch before anything has been poured: step 1 or, in the challenge, step 2. */
export function restart(s) {
  Object.assign(s, { jar: recipe(s), work: {}, out: {}, aside: {}, spill: {}, air: {}, flame: false, tap: 0, temp: 25, settle: 0, done: false, guess: "none" });
  for (const key of ["_open", "_swept", "_zones", "_dry", "_refused", "_boiled"]) delete s[key];
  if (stepNo(s) === 1) return void (s.step1 = "none");
  const { input, aside, air } = afterStep1(s.step1, recipe(s));
  Object.assign(s, { jar: { ...input }, aside, air });
}
/** A fresh batch of the same job, back to its first step. */
export function newBatch(s) {
  s.step1 = "none";
  restart(s);
}
export function chooseJob(s, id) {
  s.mix = jobOf(id).id;
  s.tool = "none";
  newBatch(s);
}
/** The learner puts a tool on the bench. In the challenge a finished first step makes way for the second. */
export function setTool(s, id) {
  if (isChallenge(s) && s.done) {
    if (s.step1 === "none" && id !== "none") s.step1 = s.tool;
    else s.step1 = "none";
  }
  s.tool = methodOf(id) ? id : "none";
  restart(s);
}
/** Will the next tool be the second step of the challenge? */
export const readyForStep2 = s => isChallenge(s) && s.done && s.step1 === "none";
export const begun = s => sum(s.work) + sum(s.out) > 0;

export const canPour = (s, from) => s.tool !== "none" && (from === "jar" ? !s.done : from === "out" && canPourBack(s)) && sum(s[from]) > 0 && !s.flame && s.tap === 0;
/** The receiver may be poured back while the job is still open: that repairs a tap closed too late. */
export const canPourBack = s => ["chiet", "chung-cat"].includes(s.tool) && !s.done && sum(s.out) > 0;
export const roomLeft = s => (s.tool === "none" ? 0 : 0.985 * capacity(VESSEL_OF[s.tool]) - volumeOf(s.work));

/** Pour up to `grams` from the mixture beaker (or the receiver) into the tool. Returns the grams moved. */
export function pour(s, from, grams) {
  if (!canPour(s, from)) return 0;
  const density = sum(s[from]) / volumeOf(s[from]);
  const g = Math.min(grams, Math.max(0, roomLeft(s)) * density);
  if (g <= 0) return 0;
  const moved = move(s[from], s.work, Object.keys(s[from]), g);
  s.settle = 0;
  s._zones = null;
  s._boiled = false;
  return moved;
}

/** Why a flame is not allowed here, or null. */
export function danger(s) {
  const has = id => s.work[id] > 0 || s.jar[id] > 0;
  if (has("sat") && has("luuhuynh")) return "react";
  if (has("ethanol") && s.tool === "co-can") return "fire";
  return null;
}
/** Switch the burner or hotplate. Returns "on", "off", "react", "fire", "empty" or "dry". */
export function toggleHeat(s) {
  if (!["co-can", "chung-cat"].includes(s.tool)) return "empty";
  if (s.flame) {
    s.flame = false;
    return "off";
  }
  const why = danger(s);
  if (why) {
    s._refused = why;
    s.done = sum(s.jar) === 0;
    return why;
  }
  if (!sum(s.work)) return "empty";
  if (boilTemp(s.work) == null) {
    s._dry = true;
    s.done = sum(s.jar) === 0;
    return "dry";
  }
  if (s.done) return "empty";
  s.flame = true;
  return "on";
}

const ZONES = 10; // strips of the tray under the magnet
const CRUMB = 0.07; // g of iron in one strip
export const zones = s => {
  const iron = s.work.sat ?? 0;
  if (!s._zones || Math.abs(sum(s._zones) - iron) > 1e-6) s._zones = Array(ZONES).fill(iron / ZONES);
  return s._zones;
};
/** Hold the magnet over the tray at u (0 left end … 1 right end), `gap` cm above the powder, for dt seconds. */
export function sweep(s, u, gap, dt) {
  if (s.tool !== "nam-cham" || !sum(s.work) || !(u > -0.1 && u < 1.1) || gap > 4.5) return 0;
  s._swept ??= Array(ZONES).fill(false);
  const pull = Math.min(1, Math.max(0, 1 - (gap - 0.6) / 4));
  const z = zones(s);
  let taken = 0;
  z.forEach((grams, k) => {
    const away = Math.abs((k + 0.5) / ZONES - u) * ZONES;
    if (away > 1.6) return;
    s._swept[k] = true;
    if (!grams) return;
    let g = grams * (1 - Math.exp(-9 * pull * (1 - away / 2.4) * dt));
    if (grams - g < CRUMB) g = grams; // the last few grains go along
    z[k] -= g;
    taken += g;
  });
  if (taken) taken = move(s.work, s.out, ["sat"], taken);
  if (!s.work.sat) z.fill(0);
  return taken;
}

export const HEAT_RATE = 30; // °C per second of play (time is speeded up)
export const BOIL_RATE = 12; // g per second of play
export const SETTLE_TIME = 2.2; // s for oil and water to part
const FLOW = 14; // mL per second through a wide-open tap
const FILTER_FLOW = 26;

/** Can this tool do anything more with what it holds? (Also decides whether a stored `done` is believable.) */
export function atEnd(s) {
  if (s.tool === "none" || sum(s.jar) > 0 || !begun(s)) return false;
  const a = analyse(s.work);
  if (s.tool === "loc") return !a.liquids.length;
  if (s.tool === "nam-cham") return !(s.work.sat > 0);
  if (s.tool === "chiet") return jobOf(s.mix).id === "dau-nuoc" ? s.tap === 0 && gets(s) : true;
  if (danger(s)) return true;
  return boilTemp(s.work) == null ? !(s.mix === "ruou-nuoc") || gets(s) : s.mix === "ruou-nuoc" && s.tool === "chung-cat" && gets(s);
}

/**
 * Let time run for dt seconds. Returns what happened, in order: "settled", "boiling", "tap-closed", "done".
 * Everything here moves grams between places; nothing else changes the masses.
 */
export function advance(s, dt) {
  const events = [];
  const finish = () => {
    if (s.done) return;
    s.done = true;
    events.push("done");
  };
  const a = analyse(s.work);
  const jarEmpty = sum(s.jar) === 0;
  const heated = s.tool === "co-can" || s.tool === "chung-cat";
  if (!heated) s.flame = false;
  if (s.tool !== "chiet") s.tap = 0;

  if (s.tool === "loc" && begun(s)) {
    if (a.liquids.length) {
      const full = volumeOf(s.work) / capacity("funnel");
      move(s.work, s.out, [...a.liquids, ...a.dissolved], FILTER_FLOW * (0.12 + Math.sqrt(full)) * dt);
    } else if (jarEmpty) finish();
  }

  if (heated) {
    const bp = boilTemp(s.work);
    if (s.flame && bp == null) s.flame = false;
    if (s.flame) {
      s.temp = s.temp < bp ? Math.min(bp, s.temp + HEAT_RATE * dt) : s.temp + (bp - s.temp) * Math.min(1, 8 * dt);
      if (s.temp >= bp - 0.3) {
        if (!s._boiled) events.push("boiling");
        s._boiled = true;
        const still = s.tool === "chung-cat";
        boilOff(s.work, still ? s.out : s.air, still ? s.out : s.spill, still ? CARRY : SPLASH, BOIL_RATE * (still ? 0.75 : 1) * dt);
      }
    } else s.temp += (25 - s.temp) * Math.min(1, 0.35 * dt);
    if (begun(s) && jarEmpty && boilTemp(s.work) == null && (s._boiled || s.temp > 60)) {
      s.flame = false;
      if (s.mix !== "ruou-nuoc") finish();
    }
    if (!s.flame && s.mix === "ruou-nuoc" && s.tool === "chung-cat" && gets(s)) finish();
  }

  if (s.tool === "chiet" && sum(s.work)) {
    const ls = layers(s.work);
    if (s.settle < 1) {
      s.settle = Math.min(1, s.settle + dt / SETTLE_TIME);
      if (s.settle === 1) events.push("settled");
    }
    const oily = jobOf(s.mix).id === "dau-nuoc"; // judged when the tap is closed, not before
    if (s.settle === 1 && jarEmpty && !oily) finish();
    if (oily && s.done) s.tap = 0;
    if (s.tap > 0) {
      s._open = true;
      if (ls.length && !a.undissolved.length) {
        const q = (s.tap / 100) * FLOW * (0.35 + 0.65 * Math.sqrt(volumeOf(s.work) / capacity("separator"))) * dt; // mL
        const low = s.settle === 1 ? ls[0] : { ids: a.ids, mass: sum(s.work), ml: volumeOf(s.work) };
        const moved = move(s.work, s.out, low.ids, Math.min(low.mass, (q * low.mass) / low.ml));
        const rest = q - (moved * low.ml) / low.mass;
        if (rest > 1e-9 && s.settle === 1 && ls[1]) move(s.work, s.out, ls[1].ids, (rest * ls[1].mass) / ls[1].ml);
      }
    }
  }
  if (s._open && (s.tap === 0 || !sum(s.work))) {
    s._open = false;
    s.tap = 0;
    events.push("tap-closed");
    if (atEnd(s)) finish();
  }
  if (s.tool === "nam-cham" && jarEmpty && sum(s.work) && !(s.work.sat > 0) && (s.out.sat > 0 || s._swept?.every(Boolean))) finish();
  return events;
}

// ---------- judging ----------
/** Is a substance held on its own somewhere, nearly all of it and nearly clean? */
export function alone(s, id) {
  const all = recipe(s)[id] ?? 0;
  return ["work", "out", "aside"].some(place => (s[place][id] ?? 0) >= all - TOLERANCE - 1e-6 && all > 0 && sum(s[place]) - s[place][id] <= TOLERANCE + 1e-6);
}
/** Has the learner got what the job asked for? */
export function gets(s) {
  const job = jobOf(s.mix);
  if (job.id === "ruou-nuoc") return sum(s.out) >= RICH.grams && percent(s.out) >= RICH.percent;
  return job.want.every(id => alone(s, id));
}
/** Can this tool do the job when used well? (Used to check a guess before anything is poured.) */
export function canDo(mix, tool) {
  const s = { ...initialState(), mix, tool };
  const at = { "giay-loc": "work", "nuoc-loc": "out", hoi: "air", bat: "work", "van-ra": "spill", pheu: "work", "lop-tren": "work", "lop-duoi": "out", "nam-cham": "out", giay: "work", "binh-hung": "out", "binh-cau": "work" };
  Object.assign(s, { jar: {}, work: {}, out: {}, air: {}, spill: {} });
  for (const f of apply(tool, recipe(s)).fractions) s[at[f.place]] = f.comps;
  return gets(s);
}
/** Record a finished job. True only the first time. */
export function markSolved(s) {
  const id = jobOf(s.mix).id;
  if (!s.done || !gets(s) || s.solved.includes(id)) return false;
  s.solved = [...s.solved, id];
  return true;
}

/** Tap of the separating funnel: how good was the moment it was closed? */
export function tapVerdict(s) {
  const waterLeft = s.work.nuoc ?? 0;
  const oilThrough = s.out.dau ?? 0;
  return { waterLeft, oilThrough, verdict: oilThrough > TOLERANCE ? "late" : waterLeft > TOLERANCE ? "early" : "clean" };
}

// ---------- what cô Lam says ----------
const G = n => `${num(n, 1)} g`;
export const listOf = comps => IDS.filter(id => comps[id] >= 0.05).map(id => `${COMPONENTS[id].name} ${G(comps[id])}`).join(" + ");
const differ = id => `Khác nhau về: ${methodOf(id).key}`;

/** The result of a finished tool: { ok, head, why, tag }. */
export function verdict(s) {
  const ok = gets(s);
  const { tool, mix } = s;
  const say = (head, why, tag = differ(tool)) => ({ ok, head, why, tag });
  if (mix === CHALLENGE_ID) return challengeVerdict(s, say);
  if (tool === "loc") {
    if (mix === "cat-nuoc") return say("Nước trong ở cốc, cát ở lại trên giấy!", "Hạt cát to hơn lỗ giấy nên bị giữ lại. Hạt nước rất nhỏ nên lọt qua. Cách này gọi là lọc.");
    if (mix === "muoi-nuoc") return say("Nước muối chảy thẳng qua giấy lọc!", "Muối đã tan: hạt muối nhỏ xíu, lọt qua lỗ giấy cùng với nước. Trong cốc vẫn là nước muối.", "Vì sao? Muối tan trong nước");
    if (mix === "dau-nuoc") return say("Cả dầu lẫn nước đều chảy qua giấy.", "Dầu và nước đều là chất lỏng, hạt của chúng đều nhỏ hơn lỗ giấy nên lọt qua cùng nhau.", "Vì sao? Hạt nào cũng nhỏ hơn lỗ giấy");
    if (mix === "sat-luuhuynh") return say("Hai loại bột cùng nằm lại trên giấy.", "Hạt sắt và hạt lưu huỳnh đều to hơn lỗ giấy nên không hạt nào lọt qua.", "Vì sao? Hạt nào cũng to hơn lỗ giấy");
    return say("Rượu và nước cùng chảy qua giấy.", "Rượu tan trong nước. Hạt nào cũng nhỏ hơn lỗ giấy nên lọt qua hết.", "Vì sao? Rượu tan trong nước");
  }
  if (tool === "nam-cham") {
    if (ok) return say("Sắt bám vào nam châm, lưu huỳnh nằm lại!", "Nam châm hút được sắt nhưng không hút lưu huỳnh. Tính chất đó gọi là từ tính.");
    return say("Nam châm không hút gì cả.", "Nam châm hút được sắt. Trong hỗn hợp này không có chất nào bị nam châm hút.", "Vì sao? Không chất nào có từ tính");
  }
  if (tool === "chiet") {
    if (ok) return say("Khéo lắm! Dầu ở lại phễu, nước ở trong cốc.", `Cùng một cốc đầy thì dầu nhẹ hơn nước, nên dầu nổi lên trên. Em đóng khoá đúng lúc, chỉ còn lẫn ${G((s.work.nuoc ?? 0) + (s.out.dau ?? 0))}. Cách này gọi là chiết.`, "Khác nhau về: khối lượng riêng");
    if (mix === "cat-nuoc") return say("Cát chìm xuống, làm tắc khoá phễu.", "Phễu chiết chỉ dùng cho hai chất lỏng không tan vào nhau. Cát là chất rắn.", "Vì sao? Cát là chất rắn");
    if (mix === "sat-luuhuynh") return say("Bột khô không chảy qua khoá được.", "Phễu chiết chỉ dùng cho hai chất lỏng không tan vào nhau. Ở đây toàn chất rắn.", "Vì sao? Cả hai đều là chất rắn");
    const [a, b] = mix === "muoi-nuoc" ? ["Muối", "nước"] : ["Rượu", "nước"];
    return say("Chỉ có một lớp, không có lớp nào để tách.", `${a} đã tan đều trong ${b}. Mở khoá thì chảy ra vẫn là hỗn hợp cũ.`, `Vì sao? ${a} tan trong ${b}`);
  }
  if (danger(s) === "react") return say("Dừng lại! Không đun sắt với lưu huỳnh.", "Đun nóng thì sắt và lưu huỳnh phản ứng, tạo ra chất mới. Khi đó không còn sắt để lấy lại nữa.", "An toàn: hai chất này phản ứng khi đun");
  if (danger(s) === "fire") return say("Cô không châm lửa: hơi rượu rất dễ cháy!", "Mà nếu làm cạn được thì cả rượu lẫn nước đều bay hơi hết, trong bát chẳng còn gì.", "An toàn: hơi rượu bắt lửa");
  if (tool === "co-can") {
    if (mix === "cat-nuoc") return say("Nước bay hết vào không khí rồi!", "Đun thì nước sôi và bay hơi, trong bát chỉ còn cát khô. Nhưng cô cần nước cơ mà!", "Nhớ: cô cạn làm mất nước");
    if (mix === "muoi-nuoc") return say("Muối hiện ra trong bát!", "Nước sôi ở 100 °C rồi bay hơi hết. Muối phải trên 1.400 °C mới sôi nên ở lại. Cách này gọi là cô cạn.");
    return say("Dầu bắn tung toé, nước thì bay mất!", "Nước nằm dưới dầu. Nước sôi hất dầu văng ra ngoài. Không lấy lại được nước, dầu cũng hao đi.", "Nguy hiểm: không đun nước lẫn dầu");
  }
  if (mix === "cat-nuoc") return say("Được nước sạch, nhưng hơi lâu!", "Nước sôi thành hơi, gặp ống lạnh lại thành nước lỏng. Cát không sôi nên ở lại. Dùng giấy lọc thì nhanh hơn nhiều.");
  if (mix === "muoi-nuoc") return say("Lấy lại được cả muối lẫn nước!", "Nước thành hơi, gặp ống lạnh lại thành nước lỏng. Muối không bay hơi nên ở lại bình. Cách này gọi là chưng cất.");
  if (mix === "dau-nuoc") return say("Nước hứng được còn lẫn váng dầu.", "Nước sôi ở dưới lớp dầu nên bắn mạnh, kéo theo giọt dầu. Dầu đã nổi sẵn lên trên, có cách dễ hơn nhiều.", "Vì sao? Nước sôi hất dầu theo");
  return say(`Rượu đậm hơn rồi: ${num(percent(s.out))}% (lúc đầu ${num(percent(recipe(s)))}%).`, "Rượu dễ sôi hơn nước nên bay hơi nhiều hơn. Vẫn có nước bay theo, nên đây chưa phải rượu nguyên chất. Cách này gọi là chưng cất.", "Khác nhau về: nhiệt độ sôi (78 °C và 100 °C)");
}

function challengeVerdict(s, say) {
  const heat = ["co-can", "chung-cat"];
  if (stepNo(s) === 1) {
    if (s.tool === "loc") return say("Cát ở lại trên giấy. Còn cốc nước muối.", "Cát không tan nên bị giữ lại, muối đã tan nên lọt qua. Chọn dụng cụ thứ hai để lấy muối.");
    if (s.tool === "co-can") return say("Nước bay hết. Cát và muối khô lẫn vào nhau.", "Nước sôi rồi bay hơi, còn cát và muối thì không. Chọn dụng cụ thứ hai xem có tách được không.", "Còn một dụng cụ nữa");
    if (s.tool === "chung-cat") return say("Lấy được nước. Cát và muối khô lẫn vào nhau.", "Chỉ có nước bay hơi. Chọn dụng cụ thứ hai xem có tách được cát với muối không.", "Còn một dụng cụ nữa");
    if (s.tool === "chiet") return say("Cát làm tắc khoá phễu, chưa tách được gì.", "Phễu chiết chỉ dùng cho hai chất lỏng không tan vào nhau. Em còn một dụng cụ nữa.", "Vì sao? Cát là chất rắn");
    return say("Nam châm không hút gì cả.", "Cát, muối và nước đều không bị nam châm hút. Em còn một dụng cụ nữa.", "Vì sao? Không chất nào có từ tính");
  }
  if (gets(s)) return say("Giỏi quá! Muối khô riêng, cát riêng.", `Lọc trước để giữ cát, vì cát không tan. Rồi ${s.tool === "co-can" ? "cô cạn để nước bay đi" : "chưng cất để lấy nước ra"}, muối ở lại. Cát còn ướt thì tráng nước sạch rồi đem phơi.`, "Đúng thứ tự: tính tan trước, nhiệt độ sôi sau");
  if (heat.includes(s.step1)) return say(s.tool === "loc" ? "Cát và muối khô cùng nằm lại trên giấy." : "Cát và muối vẫn lẫn vào nhau.", "Đun cạn trước thì muối thành hạt rắn như cát, không còn nước để cuốn muối qua giấy. Phải dùng lúc muối đang tan!", "Sai thứ tự: hết nước thì muối không tan nữa");
  if (s.step1 === "loc") return say("Cát đã riêng, nhưng muối vẫn còn trong nước.", "Muối tan đều trong nước nên cách này không tách được. Muốn có muối khô thì phải làm nước bay hơi.", "Còn thiếu: làm nước bay hơi");
  return say("Vẫn chưa tách riêng được cát và muối khô.", "Dụng cụ đầu tiên không tách được gì nên em mất một lượt. Hãy nghĩ: chất nào tan trong nước, chất nào không?", "Gợi ý: tính tan");
}

/** What to say right now: { head, sub, tag?, tone }. tone: story, ask, work, good, bad. */
export function coach(s) {
  const job = jobOf(s.mix);
  const say = (head, sub, tone = "work", tag) => ({ head, sub, tone, tag });
  if (s.done) {
    const v = verdict(s);
    return say(v.head, v.why, v.ok || readyForStep2(s) && s.tool === "loc" ? "good" : "bad", v.tag);
  }
  if (s.tool === "none") return say(job.story, "Chọn một dụng cụ ở dưới rồi kéo lên bàn.", "story");
  const left = sum(s.jar) > 0;
  if (!begun(s)) {
    const how = "Kéo cốc hỗn hợp tới dụng cụ để đổ vào.";
    if (stepNo(s) === 2) return say(`Bước 2: ${methodOf(s.tool).name} phần còn lại.`, how, "ask");
    if (isChallenge(s)) return say(`Bước 1: ${methodOf(s.tool).name} trước. Rồi sao nữa nhỉ?`, how, "ask");
    return say(`Đoán xem: ${methodOf(s.tool).tool.toLowerCase()} lấy lại được ${job.ask} không?`, how, "ask");
  }
  if (s.tool === "loc") return analyse(s.work).liquids.length
    ? say("Đang chảy qua giấy lọc…", "Nhìn vào kính lúp: hạt nào to hơn lỗ giấy?")
    : say("Trong cốc vẫn còn hỗn hợp.", "Kéo cốc lại phễu để đổ nốt.");
  if (s.tool === "nam-cham") return left
    ? say("Trong cốc vẫn còn hỗn hợp.", "Đổ nốt vào khay rồi hãy dùng nam châm.")
    : say(s.out.sat > 0 ? `Đã hút được ${G(s.out.sat)} sắt.` : "Cầm nam châm rà qua lại trên khay.", s.out.sat > 0 ? "Rà tiếp cho tới khi hết những hạt sắt màu xám." : "Đưa sát mặt khay, đi hết từ đầu này sang đầu kia.");
  if (s.tool === "chiet") {
    if (s.settle < 1) return s.tap > 0
      ? say("Ối, hai lớp chưa tách ra mà!", "Đóng khoá lại và chờ dầu nổi hẳn lên trên.", "bad")
      : say("Chờ một chút cho lắng xuống…", s.mix === "dau-nuoc" ? "Dầu nhẹ hơn nước nên đang nổi dần lên." : "Xem có tách thành hai lớp không nhé.");
    if (left) return say("Trong cốc vẫn còn hỗn hợp.", "Đổ nốt vào phễu trước khi mở khoá.");
    const t = tapVerdict(s);
    if (s.tap > 0) return t.verdict === "late"
      ? say("Đóng khoá lại! Dầu đang chảy ra rồi.", `Đã có ${G(t.oilThrough)} dầu rơi vào cốc nước.`, "bad")
      : say(t.waterLeft > 25 ? "Nước ở lớp dưới đang chảy ra." : "Sắp hết nước! Vặn nhỏ khoá lại.", "Canh vạch giữa hai lớp. Đóng khoá khi dầu vừa xuống tới khoá.");
    if (t.verdict === "late") return say(`Đóng hơi muộn: ${G(t.oilThrough)} dầu lẫn vào nước.`, "Kéo cốc hứng đổ trở lại phễu, chờ tách lớp rồi thử lại.", "bad");
    if (sum(s.out) > 0) return say(`Đóng hơi sớm: còn ${G(t.waterLeft)} nước dưới lớp dầu.`, "Mở khoá thêm một chút nữa, vặn nhỏ thôi.", "bad");
    return say("Dầu nổi lên trên, nước ở dưới.", "Kéo khoá để nước chảy ra. Đóng lại khi dầu vừa xuống tới khoá!");
  }
  // the two heated tools
  const still = s.tool === "chung-cat";
  if (s._refused === "react" || s._refused === "fire") { const v = verdict(s); return say(v.head, v.why, "bad", v.tag); }
  if (s.flame) {
    if (!s._boiled) return say(`Đang nóng dần lên: ${num(s.temp)} °C`, s.mix === "ruou-nuoc" ? "Rượu sôi ở khoảng 78 °C, nước sôi ở 100 °C. Chất nào bay hơi nhiều hơn?" : "Nước sôi ở 100 °C. Thời gian ở đây được tua nhanh.");
    if (s.mix === "ruou-nuoc") return boilTemp(s.work) > STOP_AT
      ? say(`Nhiệt kế ${num(s.temp)} °C: nước bay sang nhiều rồi!`, `Trong cốc: ${num(percent(s.out))}% rượu. Tắt bếp trước khi rượu bị loãng lại.`, "bad")
      : say(`Rượu bay sang nhiều hơn nước: cốc hứng ${num(percent(s.out))}% rượu.`, "Để ý nhiệt kế. Khi nó tăng nhanh thì nước bay sang nhiều: tắt bếp!");
    return say(still ? "Hơi nước đi qua ống lạnh, thành nước lỏng." : s.work.dau > 0 ? "Coi chừng! Dầu bắn tung toé." : "Nước đang sôi và bay hơi.", still ? "Nước chảy vào cốc hứng, không mất đi đâu cả." : "Nước bay vào không khí, không lấy lại được. Thời gian được tua nhanh.", !still && s.work.dau > 0 ? "bad" : "work");
  }
  if (left) return say("Trong cốc vẫn còn hỗn hợp.", "Đổ nốt vào rồi hãy đun.");
  if (s.mix === "ruou-nuoc" && sum(s.out) > 0) {
    if (sum(s.out) < RICH.grams && percent(s.out) >= RICH.percent) return say(`Mới được ${G(sum(s.out))}, cô cần ít nhất ${RICH.grams} g.`, "Chạm vào bếp để đun tiếp.");
    return say(`Đun lâu quá: chỉ còn ${num(percent(s.out))}% rượu.`, `Nước cũng bay sang cốc rồi. Cô cần từ ${RICH.percent}%. Kéo cốc hứng đổ lại bình và thử lại.`, "bad");
  }
  if (sum(s.out) + sum(s.air) - (stepNo(s) === 2 ? sum(restoreAir(s)) : 0) > 0.5) return say("Bếp đã tắt, vẫn còn nước.", "Chạm vào bếp để đun tiếp.");
  return still
    ? say("Chạm vào bếp điện để cô Lam bật.", "Bếp nóng và rượu do người lớn làm. Em đứng xa và quan sát nhé.")
    : say("Chạm vào đèn để cô Lam châm lửa.", "Lửa do người lớn châm. Em đứng xa và quan sát nhé.");
}
const restoreAir = s => afterStep1(s.step1, recipe(s)).air;

/** Where the grams are, for the mass bar: [{ place, name, comps, mass }]. The masses add up to the recipe. */
export function ledger(s) {
  const work = { loc: "trên giấy lọc", "co-can": "trong bát", chiet: "trong phễu", "nam-cham": "trong khay", "chung-cat": "trong bình" }[s.tool] ?? "";
  const names = { jar: "cốc hỗn hợp", work, out: s.tool === "nam-cham" ? "trên nam châm" : "cốc hứng", aside: "để riêng", spill: "văng ra bàn", air: "bay vào không khí" };
  return HELD.map(place => ({ place, name: names[place], comps: s[place], mass: sum(s[place]) })).filter(e => e.mass >= 0.05);
}

// ---------- untrusted state ----------
const known = (list, value, other) => (typeof value === "string" && list.includes(value) ? value : other);

/** Keep only known keys with usable values. Grams that do not add up are put back in proportion. */
export function sanitize(incoming, base = initialState()) {
  const s = { ...base };
  s.mix = known(JOBS.map(j => j.id), incoming.mix, base.mix);
  const methods = METHODS.map(m => m.id);
  s.tool = known([...methods, "none"], incoming.tool, s.mix === base.mix ? base.tool : "none");
  s.step1 = s.mix === CHALLENGE_ID && s.tool !== "none" ? known(methods, incoming.step1, "none") : "none";
  for (const key of Object.keys(AMOUNTS)) s[key] = clampTo(typeof incoming[key] === "number" ? incoming[key] : base[key], AMOUNTS[key]);
  s.sky = known(Object.keys(SKIES), incoming.sky, base.sky);
  s.focus = known(FOCUS, incoming.focus, base.focus);
  s.solved = Array.isArray(incoming.solved) ? JOBS.map(j => j.id).filter(id => incoming.solved.includes(id)) : [];
  restart(s);
  s.guess = known(["none", "yes", "no"], incoming.guess, "none");
  if (s.tool === "none") return s; // nothing can have been poured yet
  const all = recipe(s);
  const next = Object.fromEntries(HELD.map(place => [place, {}]));
  const given = HELD.some(place => incoming[place] && typeof incoming[place] === "object" && Object.keys(incoming[place]).length);
  for (const id of Object.keys(all)) {
    const has = HELD.map(place => { const v = Object.hasOwn(Object(incoming[place]), id) ? incoming[place][id] : 0; return typeof v === "number" && v > 0 && v <= 1e6 ? v : 0; });
    const total = has.reduce((a, b) => a + b, 0);
    HELD.forEach((place, i) => {
      const g = total ? (has[i] * all[id]) / total : 0;
      if (g > 0) next[place][id] = g;
    });
    if (!total) next.jar[id] = all[id];
  }
  if (given) Object.assign(s, next);
  // Heat and tap are always off after a restore: only the learner's hand sets things going.
  s.temp = typeof incoming.temp === "number" && Number.isFinite(incoming.temp) ? Math.min(100, Math.max(25, incoming.temp)) : 25;
  s.settle = typeof incoming.settle === "number" && Number.isFinite(incoming.settle) ? Math.min(1, Math.max(0, incoming.settle)) : 0;
  s.done = incoming.done === true && atEnd(s);
  if (s.done && danger(s) && ["co-can", "chung-cat"].includes(s.tool)) s._refused = danger(s);
  return s;
}
