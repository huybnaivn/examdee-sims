// A meal made of countable pieces goes down the human digestive tract; the learner does each organ's work.
//
//   1 mouth      chew + saliva: part of the starch becomes maltose           (why bread turns sweet)
//   2 oesophagus a ring of muscle squeezes behind the bite                    (swallowing upside down)
//   3 stomach    HCl + pepsin cut part of the protein into short chains       (what the stomach really does)
//   4 duodenum   bile splits fat into droplets, lipase cuts it                (bile is no enzyme)
//   5 small int. villi: products go through the wall into blood or lymph      (why it is folded)
//   6 the whole  choose a meal, switch one organ off, see what arrives uncut  (does the stomach do it all?)
//
// Everything is counted in "hạt" (beads): one starch = 4 sugar beads, one protein = 4 amino acid beads,
// one fat = 1 glycerol + 3 fatty acid beads. Real molecules are far longer. Cutting never changes the
// number of beads, and every bead is in the gut, in the blood, in the lymph or out: the sum is constant.
// Shares, times and pH are typical textbook values or illustrative; nothing here is a measurement.

// ---------- pieces ----------
/** beads = how many beads one piece holds. */
export const PIECES = {
  T: { name: "tinh bột", beads: 4 },
  M: { name: "maltose", beads: 2 },
  S: { name: "đường sữa", beads: 2 },
  G: { name: "đường đơn", beads: 1 },
  P: { name: "protein", beads: 4 },
  K: { name: "chuỗi ngắn", beads: 2 },
  A: { name: "amino acid", beads: 1 },
  L: { name: "mỡ", beads: 4 },
  Y: { name: "glycerol", beads: 1 },
  F: { name: "acid béo", beads: 1 },
  N: { name: "nước", beads: 1 },
  V: { name: "vitamin, khoáng", beads: 1 },
  X: { name: "chất xơ", beads: 1 },
};
export const KINDS = Object.keys(PIECES);
const none = () => Object.fromEntries(KINDS.map(k => [k, 0]));
export const beads = c => KINDS.reduce((sum, k) => sum + (c[k] ?? 0) * PIECES[k].beads, 0);
const has = (table, key) => Object.prototype.hasOwnProperty.call(table, key);

// ---------- organs and enzymes ----------
export const ORGANS = [
  { id: "mieng", name: "Khoang miệng", pH: 7.2, hours: 1 / 60, time: "khoảng 1 phút" },
  { id: "da-day", name: "Dạ dày", pH: 2, hours: 4, time: "khoảng 4 giờ" },
  { id: "ruot-non", name: "Ruột non", pH: 8, hours: 4, time: "khoảng 4 giờ" },
  { id: "ruot-gia", name: "Ruột già", pH: 6.5, hours: 15, time: "khoảng 15 giờ" },
];
const ENDS = ORGANS.map((_, i) => ORGANS.slice(0, i + 1).reduce((sum, o) => sum + o.hours, 0));
export const TOTAL = ENDS[ENDS.length - 1]; // hours from the first bite to the end of the large intestine

const all = n => n;
/** share(n): how many of n reachable pieces are cut during a normal stay. */
export const ENZYMES = [
  { id: "amylase-nuoc-bot", name: "Amylase nước bọt", from: "T", into: { M: 2 }, organ: "mieng", gland: "tuyến nước bọt", pH: [6, 8], share: n => Math.floor(n / 3) },
  { id: "pepsin", name: "Pepsin", from: "P", into: { K: 2 }, organ: "da-day", gland: "tuyến vị", pH: [1, 3.5], share: n => Math.floor(n / 2) },
  { id: "amylase-tuy", name: "Amylase tụy", from: "T", into: { M: 2 }, organ: "ruot-non", gland: "tuyến tụy", pH: [7, 9], share: all },
  { id: "trypsin", name: "Trypsin", from: "P", into: { K: 2 }, organ: "ruot-non", gland: "tuyến tụy", pH: [7, 9], share: all },
  { id: "lipase", name: "Lipase", from: "L", into: { Y: 1, F: 3 }, organ: "ruot-non", gland: "tuyến tụy", pH: [7, 9], share: all },
  { id: "maltase", name: "Maltase", from: "M", into: { G: 2 }, organ: "ruot-non", gland: "tuyến ruột", pH: [7, 9], share: all },
  { id: "peptidase", name: "Peptidase", from: "K", into: { A: 2 }, organ: "ruot-non", gland: "tuyến ruột", pH: [7, 9], share: all },
  { id: "lactase", name: "Lactase", from: "S", into: { G: 2 }, organ: "ruot-non", gland: "tuyến ruột", pH: [7, 9], share: all },
];
/** An enzyme only works where the pH suits it. */
export const worksAt = (enzyme, organ) => organ.pH >= enzyme.pH[0] && organ.pH <= enzyme.pH[1];

function cut(c, enzyme, count) {
  const n = Math.max(0, Math.min(c[enzyme.from], Math.floor(count)));
  c[enzyme.from] -= n;
  for (const [k, m] of Object.entries(enzyme.into)) c[k] += n * m;
  return n;
}
const move = (from, to, k, n = from[k]) => { from[k] -= n; to[k] += n; };

// ---------- the jobs and the guess asked before each ----------
export const JOBS = [
  { organ: "Khoang miệng", short: "Miệng", title: "Bánh mì hóa ngọt", time: "khoảng 1 phút",
    ask: "Nhai một miếng bánh mì thật lâu thì thấy ngọt. Vị ngọt từ đâu ra?",
    options: ["Răng nghiền ra", "Nước bọt tạo ra", "Có sẵn trong bánh"], right: 2 },
  { organ: "Thực quản", short: "Thực quản", title: "Nuốt khi trồng cây chuối", time: "khoảng 10 giây",
    ask: "Bạn Bo trồng cây chuối rồi nuốt một miếng bánh. Miếng bánh đi đâu?",
    options: ["Vẫn tới dạ dày", "Rơi ngược ra miệng", "Kẹt giữa đường"], right: 1 },
  { organ: "Dạ dày", short: "Dạ dày", title: "Dạ dày làm được gì?", time: "khoảng 4 giờ",
    ask: "Bánh mì trứng nằm trong dạ dày khoảng 4 giờ. Thứ nào bị cắt ngắn ở đây?",
    options: ["Mọi thứ", "Chỉ protein", "Chỉ tinh bột"], right: 2 },
  { organ: "Tá tràng", short: "Tá tràng", title: "Dịch mật làm gì?", time: "đoạn đầu của ruột non",
    ask: "Gan làm ra dịch mật rồi gửi xuống ruột. Dịch mật làm gì với mỡ?",
    options: ["Cắt mỡ thành acid béo", "Tách thành giọt nhỏ", "Không làm gì cả"], right: 2 },
  { organ: "Ruột non", short: "Ruột non", title: "Vì sao ruột non có lông?", time: "khoảng 4 giờ",
    ask: "Nếu ép phẳng hết lông ruột thì bao nhiêu chất dinh dưỡng vào được cơ thể?",
    options: ["Vẫn gần hết", "Khoảng một nửa", "Chỉ một ít"], right: 3 },
  { organ: "Cả ống tiêu hóa", short: "Cả bữa ăn", title: "Bữa ăn của em", time: "khoảng một ngày",
    ask: "Ngoài chất xơ, thứ gì sẽ lọt tới ruột già?" },
];
export const jobOf = s => JOBS[s.job - 1] ?? JOBS[0];
export const guessOf = (s, j) => (j >= 1 && j <= 5 ? s[`g${j}`] : 0);

// ---------- 1. mouth ----------
export const BITE = { ...none(), T: 6 }; // a bite of plain bread, only its starch is counted here
export const WET_CHEWS = 6; // chews with a liquid before the tongue tastes the result
export const CHEW_MAX = 12;
export const crumbs = s => Math.min(24, 1 + s.chews * 2); // drawn lumps: chewing only makes them smaller

/** What the bite holds now: water never cuts a chain, salivary amylase cuts part of them. */
export function biteNow(s) {
  const c = { ...BITE };
  if (s.liquid === "saliva") cut(c, ENZYMES[0], Math.floor((ENZYMES[0].share(BITE.T) * s.wet) / WET_CHEWS));
  return c;
}
export const tasted = s => s.liquid !== "none" && s.wet >= WET_CHEWS;
export const isSweet = s => biteNow(s).M > 0;

export function pour(s, liquid) {
  if (!s.g1 || s.liquid !== "none" || !["water", "saliva"].includes(liquid)) return false;
  s.liquid = liquid;
  s.wet = 0;
  return true;
}
export function chew(s) {
  if (!s.g1 || tasted(s) || (s.liquid === "none" && s.chews >= WET_CHEWS)) return false;
  s.chews = Math.min(CHEW_MAX, s.chews + 1);
  if (s.liquid !== "none") s.wet = Math.min(WET_CHEWS, s.wet + 1);
  if (tasted(s)) s[s.liquid === "water" ? "sawWater" : "sawSaliva"] = true;
  return true;
}
export function newBite(s) { s.liquid = "none"; s.chews = 0; s.wet = 0; }

// ---------- 2. oesophagus ----------
export const RING = 0.07; // half the length of the squeezing ring, as a share of the tube

/**
 * The learner drags the ring from r0 to r1 (0 = throat, 1 = stomach). Behind the bite it pushes it on,
 * in front of it it pushes it back. Gravity never enters: that is the point, for solid food.
 */
export function squeeze(s, r0, r1) {
  if (!s.g2 || s.bolus >= 1) return "";
  r0 = Math.min(1, Math.max(0, Number(r0) || 0));
  r1 = Math.min(1, Math.max(0, Number(r1) || 0));
  if (r1 > r0 && r0 <= s.bolus && r1 + RING > s.bolus) {
    if (!s.lid) { s.coughs = Math.min(99, s.coughs + 1); return "cough"; }
    s.bolus = Math.min(1, r1 + RING);
    if (s.bolus >= 1) { s[s.upside ? "sawFlip" : "sawUp"] = true; return "arrived"; }
    return "push";
  }
  if (r1 < r0 && r0 >= s.bolus && r1 - RING < s.bolus) {
    s.bolus = Math.max(0, r1 - RING);
    return "back";
  }
  return "";
}
export function newBolus(s) { s.bolus = 0; s.lid = false; }
/** Turning the child over starts a fresh bite, so every swallow is made in one posture. */
export function flip(s) {
  if (!s.g2) return false;
  s.upside = !s.upside;
  newBolus(s);
  return true;
}
export function closeLid(s) {
  if (!s.g2 || s.lid) return false;
  return (s.lid = true);
}

// ---------- 3. stomach ----------
export const MIX = 6; // churns needed
/** The chewed egg bread as it arrives in the stomach. */
export const CHYME = (() => { const c = { ...none(), T: 4, P: 4, L: 3, X: 2, N: 4, V: 2 }; cut(c, ENZYMES[0], ENZYMES[0].share(c.T)); return c; })();
export const PEPSIN_CUTS = ENZYMES[1].share(CHYME.P);

export function stomachNow(s) {
  const c = { ...CHYME };
  if (s.acid && s.pepsin) cut(c, ENZYMES[1], Math.floor((PEPSIN_CUTS * s.mix) / MIX));
  return c;
}
export function addToStomach(s, what) {
  if (!s.g3 || !["acid", "pepsin"].includes(what) || s[what]) return false;
  s[what] = true;
  return true;
}
/** One squeeze of the stomach wall. Without both HCl and pepsin it only mixes. */
export function churn(s) {
  if (!s.g3 || s.mix >= MIX) return "";
  if (!s.acid || !s.pepsin) return s.acid ? "noPepsin" : s.pepsin ? "noAcid" : "noJuice";
  s.mix += 1;
  if (s.mix >= MIX) { s.sawMix = true; return "mixed"; }
  return "churned";
}
export function tryStomachWall(s) {
  if (!s.g3) return false;
  s.sawWall = true;
  return true;
}
export function newChyme(s) { s.acid = false; s.pepsin = false; s.mix = 0; }

// ---------- 4. duodenum ----------
export const FAT = 8; // fat molecules drawn in one tube
export const SQUEEZES = 4;
const CUT_RATE = 0.07; // share cut per squeeze per unit of surface, illustrative
/** With bile each squeeze halves the droplets; same volume, half the diameter: twice the surface. */
export const surface = s => (s.bile ? 2 ** s.squeezes : 1);
/** Number of droplets of that size. */
export const droplets = s => (s.bile ? 8 ** s.squeezes : 1);
export function fatCut(s) {
  if (!s.lipase) return 0;
  let area = 0;
  for (let i = 1; i <= s.squeezes; i++) area += s.bile ? 2 ** i : 1;
  return Math.floor(FAT * (1 - Math.exp(-CUT_RATE * area)));
}
export const tubeKind = s => (s.bile && s.lipase ? "both" : s.bile ? "bile" : s.lipase ? "lipase" : "none");
export const tubeDone = s => s.squeezes >= SQUEEZES;
export const TUBES = [
  { id: "bile", name: "Chỉ dịch mật", seen: "sawBile" },
  { id: "lipase", name: "Chỉ lipase", seen: "sawLipase" },
  { id: "both", name: "Mật + lipase", seen: "sawBoth" },
];
export const tubesSeen = s => TUBES.every(t => s[t.seen]);
export const tubeResult = kind => fatCut({ bile: kind !== "lipase", lipase: kind !== "bile", squeezes: SQUEEZES });

/** A juice added to a tube that was already squeezed means a fresh tube with the juices so far plus this one. */
export function addToTube(s, what) {
  if (!s.g4 || !["bile", "lipase"].includes(what) || s[what]) return "";
  s[what] = true;
  if (!s.squeezes) return "added";
  s.squeezes = 0;
  return "fresh";
}
export function squeezeTube(s) {
  if (!s.g4 || tubeDone(s)) return false;
  s.squeezes += 1;
  const tube = TUBES.find(t => t.id === tubeKind(s));
  if (tubeDone(s) && tube) s[tube.seen] = true;
  return true;
}
/** Food pushed up towards the liver or the pancreas: their ducts only lead down. */
export function tryDuct(s) {
  if (!s.g4) return false;
  s.sawDuct = true;
  return true;
}
export function newTube(s) { s.bile = false; s.lipase = false; s.squeezes = 0; }

// ---------- 5. villi ----------
// Textbook factors: circular folds × 3, villi × 10, microvilli × 20, together about × 600 of a smooth tube.
export const FOLD = { folds: 3, villi: 10, micro: 20 };
export const SENT = 24; // small pieces that float past in one wave
const AREA0 = 190; // illustrative: how quickly absorption saturates with surface
/** fold 0 = wall pressed flat (microvilli stay), 100 = folds and villi fully up. */
export const area = fold => FOLD.micro * (1 + ((FOLD.folds * FOLD.villi - 1) * Math.min(100, Math.max(0, fold))) / 100);
export const absorbedOf = fold => Math.round(SENT * (1 - Math.exp(-area(fold) / AREA0)));
export const isFlat = fold => fold <= 0;
export const isFull = fold => fold >= 100;

/** Where a small piece belongs. Starch and fibre cannot pass the wall at all. */
export const DOOR = { G: "blood", A: "blood", F: "lymph" };
export function pull(s, kind, door) {
  if (!s.g5) return "";
  if (!DOOR[kind]) return kind === "X" ? "fibre" : "tooBig";
  if (door !== DOOR[kind]) return kind === "F" ? "fatNotBlood" : "notLymph";
  s[`in${kind}`] = true;
  return "in";
}
export const pulledAll = s => s.inG && s.inA && s.inF;
export function sendWave(s) {
  if (!s.g5) return null;
  s.waveFold = s.fold;
  if (isFlat(s.fold)) s.sawFlat = true;
  if (isFull(s.fold)) s.sawFull = true;
  return { fold: s.fold, surface: area(s.fold), absorbed: absorbedOf(s.fold), sent: SENT };
}

// ---------- 6. the whole meal ----------
/** solid: pieces hidden inside lumps when the food is swallowed without chewing. */
export const DISHES = {
  banhmi: { name: "Bánh mì", T: 4, solid: true },
  com: { name: "Cơm", T: 4, solid: true },
  trung: { name: "Trứng", P: 2, L: 1, V: 1, solid: true },
  ca: { name: "Cá rán", P: 3, L: 1, V: 1, solid: true },
  lac: { name: "Lạc rang", short: "Lạc", P: 2, L: 3, X: 1, solid: true },
  rau: { name: "Rau muống", short: "Rau", X: 3, V: 2, N: 2 },
  dua: { name: "Dưa hấu", G: 3, X: 1, V: 1, N: 4 },
  sua: { name: "Sữa", S: 3, P: 2, L: 1, V: 1, N: 4 },
};
export const DISH_IDS = Object.keys(DISHES);
export const PLATE_MAX = 3;
export const GLASS = 10; // drops of water that always come with the meal
export const TROUBLES = {
  none: { name: "Không có sự cố", chip: "" },
  gulp: { name: "Nuốt chửng, không nhai", chip: "không nhai", organ: "Răng" },
  stomach: { name: "Không có dạ dày", chip: "bỏ ra", organ: "Dạ dày" },
  bile: { name: "Ống mật bị tắc", chip: "bị tắc", organ: "Ống mật" },
  pancreas: { name: "Tụy không tiết dịch", chip: "nghỉ", organ: "Tụy" },
  lactase: { name: "Ruột thiếu lactase", chip: "thiếu", organ: "Lactase" },
};
/** What the learner may answer. "many" = two kinds or more. */
export const LEFT_OPTIONS = [
  { value: "none", label: "Không gì", kind: "" },
  { value: "T", label: "Tinh bột", kind: "T" },
  { value: "P", label: "Protein", kind: "P" },
  { value: "L", label: "Mỡ", kind: "L" },
  { value: "S", label: "Đường sữa", kind: "S" },
  { value: "many", label: "Từ hai thứ", kind: "" },
];
export const plateOf = s => String(s.plate).split(",").filter((id, i, a) => has(DISHES, id) && a.indexOf(id) === i).slice(0, PLATE_MAX);
export function togglePlate(s, id, on) {
  if (s.phase !== "set" || !has(DISHES, id)) return "";
  const list = plateOf(s);
  const there = list.includes(id);
  if (on === undefined) on = !there;
  if (on === there) return "";
  if (on && list.length >= PLATE_MAX) return "full";
  s.plate = (on ? [...list, id] : list.filter(d => d !== id)).join(",");
  return on ? "on" : "off";
}

export function mealOf(ids) {
  const c = { ...none(), N: GLASS };
  for (const id of ids) for (const k of KINDS) c[k] += DISHES[id]?.[k] ?? 0;
  return c;
}
/** Pieces no enzyme can reach, inside lumps that were never chewed. */
export function hidden(ids) {
  const solid = mealOf(ids.filter(id => DISHES[id]?.solid));
  return { T: Math.ceil(solid.T / 4), P: Math.ceil(solid.P / 4), L: Math.floor(solid.L / 3) };
}

export const STOPS = ["an", "mieng", "thuc-quan", "da-day", "ta-trang", "ruot-non", "ruot-gia", "ra"];
/**
 * The whole journey: after each stop, what is in the gut, the blood, the lymph and outside.
 * The same enzyme table drives every stop; a trouble only takes one worker away.
 */
export function trip(ids, trouble = "none") {
  const gut = mealOf(ids), blood = none(), lymph = none(), out = none();
  const locked = trouble === "gulp" ? hidden(ids) : {};
  const drunk = gut.N;
  const steps = [];
  const note = (id, extra = {}) => steps.push({ id, gut: { ...gut }, blood: { ...blood }, lymph: { ...lymph }, out: { ...out }, ...extra });
  const work = (organId, filter) => {
    const organ = ORGANS.find(o => o.id === organId);
    const done = {};
    for (const e of ENZYMES) {
      if (e.organ !== organId || !worksAt(e, organ) || !filter(e)) continue;
      const reach = Math.max(0, gut[e.from] - (locked[e.from] ?? 0));
      // without bile the fat stays in big drops and lipase reaches only the outside
      done[e.id] = cut(gut, e, e.id === "lipase" && trouble === "bile" ? Math.floor(reach / 3) : e.share(reach));
    }
    return done;
  };
  note("an");
  note("mieng", { done: work("mieng", () => trouble !== "gulp") });
  note("thuc-quan");
  note("da-day", { done: work("da-day", () => trouble !== "stomach") });
  note("ta-trang", { done: work("ruot-non", e => !(trouble === "pancreas" && e.gland === "tuyến tụy") && !(trouble === "lactase" && e.id === "lactase")) });
  for (const k of ["G", "A", "Y", "V"]) move(gut, blood, k);
  move(gut, lymph, "F");
  move(gut, blood, "N", Math.round(drunk * 0.8));
  note("ruot-non");
  const wet = Math.min(gut.N, Math.max(1, Math.round(drunk * 0.1)));
  move(gut, blood, "N", gut.N - wet);
  note("ruot-gia");
  const left = { T: gut.T, P: gut.P, L: gut.L, S: gut.S };
  for (const k of KINDS) move(gut, out, k);
  note("ra");
  return { steps, left, total: beads(steps[0].gut), end: steps[steps.length - 1], waterLarge: drunk - Math.round(drunk * 0.8) - wet };
}
export const leftKinds = left => ["T", "P", "L", "S"].filter(k => left[k] > 0);
export function answerOf(ids, trouble) {
  const kinds = leftKinds(trip(ids, trouble).left);
  return kinds.length === 0 ? "none" : kinds.length === 1 ? kinds[0] : "many";
}
export function eat(s) {
  if (s.g6 === "?" || !plateOf(s).length || !["set", "ask"].includes(s.phase)) return false;
  s.phase = "run";
  return true;
}
/** The meal has reached the end: remember which experiment was seen. */
export function finishMeal(s) {
  if (s.phase !== "run") return null;
  s.phase = "end";
  s[s.trouble === "none" ? "sawNormal" : s.trouble === "stomach" ? "sawNoStomach" : "sawOther"] = true;
  return trip(plateOf(s), s.trouble);
}
export function newMeal(s) { s.phase = "set"; s.g6 = "?"; }

const list = names => (names.length < 2 ? names.join("") : `${names.slice(0, -1).join(", ")} và ${names[names.length - 1]}`);

/** What happens at stop i, in one sentence that is true for this meal and this trouble. */
export function caption(ids, trouble, i) {
  const { steps, waterLarge } = trip(ids, trouble);
  const before = steps[Math.max(0, i - 1)], now = steps[i];
  switch (STOPS[i]) {
    case "an": return "Bữa ăn vào miệng. Đếm nhé: không hạt nào được biến mất dọc đường!";
    case "mieng":
      if (trouble === "gulp") return "Khoang miệng: nuốt chửng! Thức ăn còn nguyên cục, nước bọt chưa kịp làm gì.";
      return now.done["amylase-nuoc-bot"] > 0
        ? `Khoang miệng: răng nghiền nhỏ, amylase cắt được ${now.done["amylase-nuoc-bot"]}/${before.gut.T} chuỗi tinh bột thành maltose.`
        : "Khoang miệng: răng nghiền nhỏ, nước bọt làm mềm. Bữa này không có tinh bột.";
    case "thuc-quan": return "Thực quản: nhu động đẩy từng viên thức ăn xuống, chưa có gì bị cắt.";
    case "da-day":
      if (trouble === "stomach") return "Không có dạ dày: thức ăn xuống thẳng ruột non, chưa có protein nào bị cắt.";
      return now.done.pepsin > 0
        ? `Dạ dày: nhào trộn, pepsin cắt được ${now.done.pepsin}/${before.gut.P} chuỗi protein thành chuỗi ngắn.`
        : before.gut.P > 0
          ? "Dạ dày: nhào trộn, nhưng protein nằm kín trong cục thức ăn nên pepsin chưa cắt được chuỗi nào."
          : "Dạ dày: nhào trộn với dịch vị. Bữa này không có protein.";
    case "ta-trang": {
      const who = trouble === "pancreas" ? "Ruột non: có dịch mật, dịch ruột nhưng không có dịch tụy." : trouble === "bile" ? "Ruột non: dịch tụy, dịch ruột tới đủ, nhưng không có dịch mật." : trouble === "lactase" ? "Ruột non: đủ dịch mật, dịch tụy, chỉ thiếu enzyme lactase." : "Ruột non: dịch mật, dịch tụy, dịch ruột cùng làm việc.";
      const stuck = leftKinds(now.gut).map(k => PIECES[k].name);
      return `${who} ${stuck.length ? `Còn chưa cắt xong: ${list(stuck)}.` : "Mọi chuỗi enzyme cắt được đã thành mảnh nhỏ."}`;
    }
    case "ruot-non": {
      const doors = now.lymph.F ? "phần lớn sản phẩm của mỡ vào bạch huyết, các mảnh nhỏ khác vào máu tới gan trước" : "các mảnh nhỏ vào máu và tới gan trước";
      return `Ruột non: qua lông ruột, ${doors}. Phần lớn nước cũng vào máu ở đây.`;
    }
    case "ruot-gia": return `Ruột già: hút lại thêm ${waterLarge} giọt nước. Người không có enzyme nào ở đây, chỉ có vi khuẩn sống nhờ đồ thừa.`;
    default: return "Trực tràng, hậu môn: phần còn lại ra ngoài thành phân.";
  }
}

/** Why this meal ended the way it did. */
export function mealWhy(ids, trouble) {
  const { left, steps } = trip(ids, trouble);
  const kinds = leftKinds(left);
  const names = list(kinds.map(k => `${left[k]}/${steps[0].gut[k]} ${PIECES[k].name}`));
  const fibre = steps[0].gut.X;
  const rest = fibre ? "Ra ngoài chủ yếu là chất xơ, ít nước và vi khuẩn." : "Ra ngoài chủ yếu là ít nước và vi khuẩn.";
  switch (trouble) {
    case "gulp": return kinds.length
      ? `Nuốt chửng: enzyme không chui được vào giữa cục thức ăn, nên ${names} lọt xuống ruột già.`
      : `Bữa này không có cục đặc nào giấu tinh bột hay protein, nên không nhai cũng không lọt gì. ${rest}`;
    case "stomach": return `Bỏ dạ dày mà không gì lọt: ruột non mới làm phần việc chính! Nhưng mất chỗ chứa nên phải ăn từng ít một.`;
    case "bile": return kinds.length
      ? `Thiếu dịch mật, mỡ nằm thành giọt to nên lipase chỉ bám được mặt ngoài: ${names} lọt xuống ruột già.`
      : `Bữa này không có mỡ nên tắc ống mật cũng không lọt gì. Thêm trứng hoặc lạc rồi thử lại xem.`;
    case "pancreas": return kinds.length
      ? `Thiếu dịch tụy là mất cả amylase, trypsin, lipase của tụy: ${names} lọt xuống ruột già.`
      : `Bữa này không có gì cần tới dịch tụy, nên không lọt gì. Thêm cơm, cá hoặc trứng rồi thử lại xem.`;
    case "lactase": return kinds.length
      ? `Thiếu lactase, ${names} còn nguyên xuống ruột già. Vi khuẩn lên men nó, sinh ra khí.`
      : `Bữa này không có sữa nên thiếu lactase cũng không sao. Thêm ly sữa rồi thử lại xem.`;
    default: return `Không gì lọt cả: mọi thứ enzyme cắt được đều thành mảnh nhỏ và được hấp thụ ở ruột non. ${rest}`;
  }
}

// ---------- state ----------
export const initialState = () => ({
  job: 1,
  g1: 0, g2: 0, g3: 0, g4: 0, g5: 0, // guesses: 0 = none yet, 1..3 = option
  // 1
  liquid: "none", chews: 0, wet: 0, sawWater: false, sawSaliva: false,
  // 2
  upside: false, lid: false, bolus: 0, coughs: 0, sawUp: false, sawFlip: false,
  // 3
  acid: false, pepsin: false, mix: 0, sawMix: false, sawWall: false,
  // 4
  bile: false, lipase: false, squeezes: 0, sawBile: false, sawLipase: false, sawBoth: false, sawDuct: false,
  // 5
  fold: 100, waveFold: -1, inG: false, inA: false, inF: false, sawFull: false, sawFlat: false,
  // 6
  plate: "banhmi,trung,rau", trouble: "none", g6: "?", phase: "set", sawNormal: false, sawNoStomach: false, sawOther: false,
});
const PROGRESS = [
  ["liquid", "chews", "wet", "sawWater", "sawSaliva"],
  ["upside", "lid", "bolus", "coughs", "sawUp", "sawFlip"],
  ["acid", "pepsin", "mix", "sawMix", "sawWall"],
  ["bile", "lipase", "squeezes", "sawBile", "sawLipase", "sawBoth", "sawDuct"],
  ["fold", "waveFold", "inG", "inA", "inF", "sawFull", "sawFlat"],
];
/** The learner has begun to see the answer: the guess is locked. */
export function started(s, j) {
  const fresh = initialState();
  return j >= 1 && j <= 5 && PROGRESS[j - 1].some(k => s[k] !== fresh[k]);
}
export function guess(s, j, n) {
  if (!(j >= 1 && j <= 5) || !Number.isInteger(n) || n < 0 || n > 3 || started(s, j)) return false;
  s[`g${j}`] = n;
  return true;
}

/** The learner has seen what settles the guess of job j. */
export function evidence(s, j) {
  return !!{ 1: s.sawWater && s.sawSaliva, 2: s.sawFlip, 3: s.sawMix, 4: s.sawBile, 5: s.sawFlat }[j];
}
export const verdict = (s, j) => (!evidence(s, j) ? 0 : guessOf(s, j) === JOBS[j - 1].right ? 1 : -1);
export function missionMet(s, j) {
  return !!{
    1: s.sawWater && s.sawSaliva,
    2: s.sawUp && s.sawFlip,
    3: s.sawMix && s.sawWall,
    4: tubesSeen(s) && s.sawDuct,
    5: pulledAll(s) && s.sawFull && s.sawFlat,
    6: s.sawNormal && s.sawNoStomach && s.sawOther,
  }[j];
}

/** Host state is untrusted: keep only known keys, whole numbers in range and combinations that can really occur. */
export function sanitize(raw) {
  const s = initialState();
  if (!raw || typeof raw !== "object") return s;
  const int = (k, lo, hi) => { const v = raw[k]; if (typeof v === "number" && Number.isFinite(v)) s[k] = Math.min(hi, Math.max(lo, Math.round(v))); };
  const one = (k, values) => { if (typeof raw[k] === "string" && values.includes(raw[k])) s[k] = raw[k]; };
  int("job", 1, JOBS.length);
  for (let j = 1; j <= 5; j++) int(`g${j}`, 0, 3);
  one("liquid", ["none", "water", "saliva"]);
  int("chews", 0, CHEW_MAX); int("wet", 0, WET_CHEWS); int("coughs", 0, 99);
  int("mix", 0, MIX); int("squeezes", 0, SQUEEZES); int("fold", 0, 100); int("waveFold", -1, 100);
  if (typeof raw.bolus === "number" && Number.isFinite(raw.bolus)) s.bolus = Math.min(1, Math.max(0, raw.bolus));
  for (const k of Object.keys(s)) if (typeof s[k] === "boolean") s[k] = raw[k] === true;
  if (typeof raw.plate === "string") s.plate = plateOf({ plate: raw.plate.slice(0, 200) }).join(",");
  one("trouble", Object.keys(TROUBLES));
  one("g6", LEFT_OPTIONS.map(o => o.value));
  one("phase", ["set", "ask", "end"]); // a meal under way is not resumed: the learner starts it again
  // no result without a guess, and no half-states that play cannot reach
  const fresh = initialState();
  for (let j = 1; j <= 5; j++) if (!s[`g${j}`]) for (const k of PROGRESS[j - 1]) s[k] = fresh[k];
  if (s.liquid === "none") { s.wet = 0; s.chews = Math.min(s.chews, WET_CHEWS); }
  s.chews = Math.max(s.chews, s.wet);
  if (s.bolus > 0) s.lid = true;
  if (!s.acid || !s.pepsin) s.mix = 0;
  if (!s.plate) s.phase = "set";
  if (s.phase === "end" && s.g6 === "?") s.phase = "set";
  if (s.phase === "ask") s.g6 = "?";
  return s;
}

// ---------- what the banner says ----------
export const MESSAGES = {
  guessFirst: "Đoán trước đã nhé! Chọn một câu trả lời ở bên dưới.",
  cough: "Khụ khụ! Nắp thanh quản còn mở nên vụn bánh lọt vào đường thở. Đậy nắp lại rồi nuốt. (Vì thế đừng nói cười khi nuốt.)",
  back: "Bóp ở phía trước thì miếng bánh lùi lại. Nhu động phải co ở phía sau miếng bánh.",
  noJuice: "Mới chỉ nhào trộn: thức ăn nhuyễn hơn, nhưng chưa chuỗi nào bị cắt. Cho HCl và pepsin vào đi.",
  noAcid: "Có pepsin mà chưa chuỗi nào bị cắt: pepsin chỉ làm việc trong môi trường acid. Thêm HCl vào.",
  noPepsin: "HCl tạo môi trường acid và diệt bớt vi khuẩn, nhưng chưa có enzyme nào để cắt. Thêm pepsin vào.",
  stomachWall: "Không qua được! Thành dạ dày hầu như không hấp thụ chất dinh dưỡng. Phải đợi tới ruột non.",
  duct: "Thức ăn không đi vào gan hay tụy. Hai cơ quan này chỉ gửi dịch xuống ruột qua ống dẫn.",
  freshTube: "Mỡ mới, giữ dịch cũ và thêm dịch này vào. Bóp ruột 4 lần rồi so với ống trước.",
  fibre: "Chất xơ không có enzyme nào của người cắt được, nên không qua được thành ruột.",
  tooBig: "Tinh bột là chuỗi dài, to quá, không lọt qua thành ruột. Phải cắt thành đường đơn trước.",
  fatNotBlood: "Sản phẩm của mỡ phần lớn không vào mao mạch máu mà đi đường bạch huyết. Thử ống bên kia.",
  notLymph: "Mảnh này tan trong nước nên đi đường máu. Thử thả xuống mạch máu.",
  choosePipe: "Mảnh này chui qua lông ruột được. Thả hẳn xuống một trong hai ống: máu hay bạch huyết?",
  plateFull: "Mâm đủ 3 món rồi. Chạm một món trên mâm để cất bớt.",
  plateEmpty: "Mâm còn trống. Kéo ít nhất một món lên nhé.",
};

const WHY = {
  1: "Răng chỉ làm bánh vụn ra (cơ học). Amylase trong nước bọt cắt một phần tinh bột thành đường maltose (hóa học), nên thấy ngọt.",
  2: "Vòng cơ co ngay phía sau và đẩy miếng bánh đi: đó là nhu động, không cần trọng lực. Nhưng đừng thử thật nhé, rất dễ sặc!",
  3: "Thành dạ dày hầu như không hấp thụ chất dinh dưỡng. Dạ dày chứa, nhào trộn và cắt một phần protein; phần lớn việc còn lại ở ruột non.",
  4: "Dịch mật không có enzyme, nó tách mỡ thành giọt nhỏ để lipase của tụy cắt nhanh hơn. Gan và tụy chỉ gửi dịch xuống, thức ăn không đi qua.",
  5: "Nếp gấp và lông ruột làm bề mặt rộng ra. Ép phẳng thì thức ăn trôi qua mà thành ruột không kịp hấp thụ.",
};
const LEAD = { 1: "Em đoán đúng! ", 0: "", "-1": "Khác với em đoán. " };

/** The one sentence shown above the scene. Pure: the same state always says the same thing. */
export function talk(s) {
  const j = s.job, job = jobOf(s);
  if (has(MESSAGES, s._msg ?? "")) return { text: MESSAGES[s._msg], tone: "warn" };
  if (j <= 5 && !guessOf(s, j)) return { text: job.ask, tone: "ask" };
  const lead = LEAD[verdict(s, j)];
  const why = { text: lead + WHY[j], tone: "good" };
  const say = (text, tone = "do") => ({ text, tone });
  if (j === 1) {
    if (tasted(s)) {
      if (missionMet(s, 1)) return why;
      return s.liquid === "water"
        ? say("Nhai với nước lọc: bánh vụn ra mà vẫn nhạt, cả 6 chuỗi tinh bột còn nguyên. Lấy miếng mới, thử với nước bọt.")
        : say("Hơi ngọt rồi! Kính lúp cho thấy 2 trong 6 chuỗi đã thành maltose. Lấy miếng mới, thử với nước lọc để so sánh.");
    }
    if (s.liquid !== "none") return say(`Nhai tiếp ${WET_CHEWS - s.wet} lần nữa rồi nếm.`);
    if (s.chews >= WET_CHEWS) return say("Bánh vụn nhưng khô khốc. Kéo nước lọc hoặc nước bọt vào miệng rồi nhai tiếp.");
    if (s.sawWater !== s.sawSaliva) return say(`Miếng mới đây. Lần này cho ${s.sawWater ? "nước bọt" : "nước lọc"} vào rồi nhai.`);
    return say("Kéo nước lọc hoặc nước bọt vào miệng, rồi nắm cằm kéo lên kéo xuống để nhai. Thử cả hai loại nhé.");
  }
  if (j === 2) {
    if (s.bolus >= 1) {
      if (missionMet(s, 2)) return why;
      return s.sawFlip
        ? say(`${lead}Lộn ngược mà bánh vẫn tới dạ dày! Lấy miếng mới, thử lúc đứng thẳng xem có khác không.`, "good")
        : say("Tới dạ dày rồi! Giờ xoay bạn Bo lại: trồng cây chuối thì nuốt được không?");
    }
    if (!s.lid) return say("Chạm nắp thanh quản để đậy đường thở, rồi nắm vòng cơ kéo dọc ống, đẩy miếng bánh đi.");
    if (s.bolus <= 0) return say("Đường thở đã đậy. Nắm vòng cơ ở sau miếng bánh, kéo dọc theo thực quản.");
    return s.upside
      ? say("Lộn ngược mà bánh không rơi lại: thành ống đang ôm lấy nó. Bóp tiếp ở phía sau.")
      : say("Buông tay thì miếng bánh nằm yên: thành ống ôm lấy nó, nó không tự rơi. Bóp tiếp ở phía sau.");
  }
  if (j === 3) {
    if (s.mix >= MIX) {
      if (missionMet(s, 3)) return why;
      return say(`${lead}Chỉ protein bị cắt, ${PEPSIN_CUTS} trong ${CHYME.P} chuỗi. Tinh bột, mỡ còn nguyên. Thử kéo một mảnh qua thành dạ dày vào máu xem.`, "good");
    }
    if (s.acid && s.pepsin) return say(`Đủ dịch vị rồi. Nắm thành dạ dày kéo qua kéo lại: nhào thêm ${MIX - s.mix} lần.`);
    if (s.acid || s.pepsin) return say(`Mới có ${s.acid ? "HCl" : "pepsin"}. Nhào thử xem, hoặc kéo thêm ${s.acid ? "pepsin" : "HCl"} vào.`);
    return say("Kéo HCl và pepsin từ tuyến vị vào dạ dày, rồi nắm thành dạ dày kéo qua kéo lại để nhào.");
  }
  if (j === 4) {
    const kind = tubeKind(s);
    if (missionMet(s, 4) && (tubeDone(s) || kind === "none")) return why;
    if (tubesSeen(s) && !s.sawDuct) return say(`${tubeDone(s) && kind === "both" ? `Có cả hai: cắt được ${tubeResult("both")}/${FAT} phần mỡ! ` : ""}Còn một điều: thức ăn có đi qua gan không? Nắm mỡ kéo lên gan thử xem.`, "good");
    if (tubeDone(s)) {
      if (kind === "none") return say("Chỉ bóp suông: mỡ tách ra rồi lại gom về một giọt to. Thêm dịch mật hoặc dịch tụy vào.");
      const next = !s.sawBile ? "Giờ thử ống chỉ có dịch mật." : !s.sawLipase ? "Giờ lấy ống mới, thử chỉ có lipase." : "Giờ thử cho cả hai.";
      if (kind === "bile") return say(`${lead}Giọt mỡ to vỡ thành rất nhiều giọt nhỏ, nhưng 0/${FAT} phần mỡ bị cắt. ${next}`, "good");
      return kind === "lipase"
        ? say(`Lipase chỉ bám được mặt ngoài giọt mỡ to: mới cắt ${tubeResult("lipase")}/${FAT} phần. ${next}`)
        : say(`Mật tách nhỏ, lipase bám khắp nơi: cắt được ${tubeResult("both")}/${FAT} phần mỡ. ${next}`);
    }
    if (kind === "none" && !s.squeezes) return say("Kéo dịch mật hoặc dịch tụy vào ruột, rồi nắm thành ruột bóp 4 lần. Thử đủ ba ống: chỉ mật, chỉ lipase, cả hai.");
    return say(`Nắm thành ruột kéo lên kéo xuống: bóp thêm ${SQUEEZES - s.squeezes} lần.`);
  }
  if (j === 5) {
    if (s._wave) return say("Nhìn kìa: mảnh nào chạm được thành ruột thì vào được cơ thể, mảnh nào không thì trôi đi mất.");
    const fresh = s.waveFold >= 0 && s.waveFold === s.fold; // the last wave went over the wall as it stands now
    const seen = !fresh ? "" : `${isFlat(s.fold) ? `${lead}Ép phẳng` : isFull(s.fold) ? "Lông dựng hết" : `Lông dựng ${s.fold} %`}: ${absorbedOf(s.fold)}/${SENT} mảnh vào được. `;
    if (missionMet(s, 5)) return !fresh || isFlat(s.fold) || isFull(s.fold) ? why : say(`${seen}Bề mặt càng rộng, hấp thụ càng nhiều.`);
    if (!s.sawFull && !s.sawFlat && !pulledAll(s)) return say(`${seen}Kéo đường đơn, amino acid, acid béo qua thành ruột. Thứ nào vào máu, thứ nào vào bạch huyết?`);
    if (!s.sawFull) return say(isFull(s.fold) ? "Giờ bấm Cho trôi qua để cả đợt thức ăn chảy qua lông ruột." : `${seen}Kéo lông ruột dựng hết lên, rồi bấm Cho trôi qua.`);
    if (!s.sawFlat) return say(isFlat(s.fold) ? "Lông ruột đã bẹp. Bấm Cho trôi qua xem còn hấp thụ được bao nhiêu." : `${seen}Giờ ấn đầu lông ruột xuống cho phẳng rồi thử lại.`);
    return say(`${seen}Giờ kéo nốt các mảnh ở trên qua thành ruột: thứ nào vào máu, thứ nào vào bạch huyết?`);
  }
  // 6
  const ids = plateOf(s);
  if (s.phase === "ask") return { text: job.ask, tone: "ask" };
  if (s.phase === "run") return say(caption(ids, s.trouble, Math.min(STOPS.length - 1, Math.max(0, s._stop ?? 0))));
  if (s.phase === "end") return { text: `${s.g6 === answerOf(ids, s.trouble) ? "Em đoán đúng! " : "Khác với em đoán. "}${mealWhy(ids, s.trouble)}`, tone: "good" };
  if (!ids.length) return say(MESSAGES.plateEmpty);
  if (!s.sawNormal) return say("Bày mâm: kéo tối đa 3 món. Lần đầu cứ để mọi cơ quan làm việc, rồi bấm Dọn xong.");
  if (!s.sawNoStomach) return say("Dạ dày làm hết mọi việc? Chạm nhãn Dạ dày để bỏ nó ra, rồi cho ăn lại.");
  if (!s.sawOther) return say("Giờ cho một nơi khác nghỉ: chạm một nhãn quanh hình, rồi cho ăn lại.");
  return say("Đổi món, đổi sự cố tùy ý rồi đoán thứ sẽ lọt xuống ruột già.");
}
