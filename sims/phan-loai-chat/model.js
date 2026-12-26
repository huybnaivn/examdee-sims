// An airport customs desk that sorts things by what they ARE, judged from their particles.
//   one substance, one element          -> đơn chất (kim loại / phi kim)
//   one substance, several elements     -> hợp chất (chemically bound, fixed ratio)
//   several substances, evenly mixed    -> hỗn hợp đồng nhất
//   several substances, in clumps       -> hỗn hợp không đồng nhất
// The class of every thing is worked out from its particle picture data, never typed in by hand.

// ---------- atoms and substances ----------
// Colour is a drawing convention; r is the drawn radius in units of U (not to scale).
export const ATOMS = {
  H: { color: "#ffffff", r: 0.62 }, O: { color: "#e5484d", r: 1 }, N: { color: "#3f77f0", r: 1 }, C: { color: "#4a5166", r: 0.95 },
  Ar: { color: "#2fb8ac", r: 1.15 }, S: { color: "#f4df3a", r: 1.05 }, Fe: { color: "#8b93a6", r: 1.1 }, Cu: { color: "#e07b3c", r: 1.1 },
  Zn: { color: "#7f9fd6", r: 1.1 }, Au: { color: "#f3b61f", r: 1.2 }, Na: { color: "#a98bf2", r: 0.85 }, Cl: { color: "#43c088", r: 1.3 },
  Ca: { color: "#c86bd6", r: 1 }, Si: { color: "#d9a55c", r: 0.95 },
};
const METALS = ["Fe", "Cu", "Zn", "Au", "Na", "Ca"];
export const MASS = { N2: 28, O2: 32, Ar: 40, CO2: 44 }; // g/mol, for the speed of the gas particles

const ring = (n, r, turn = 0) => Array.from({ length: n }, (_, i) => [r * Math.cos(turn + (i * 2 * Math.PI) / n), r * Math.sin(turn + (i * 2 * Math.PI) / n)]);
const HOH = (104.5 / 2) * (Math.PI / 180); // half the H–O–H angle
const hexagon = ring(6, 1.3, Math.PI / 6);
const pentagon = ring(5, 1.15, Math.PI);

// `atoms`: the formula. `shape`: atoms of one molecule, in units of U. `ions`: an ionic solid or its
// ions in water, no molecule exists. `net`: atoms joined in one endless network. `simple`: the shape
// is a shortened drawing, so its atom count is not the formula (said on screen).
export const SUBSTANCES = {
  N2: { name: "nitrogen", formula: "N₂", atoms: { N: 2 }, shape: [["N", -0.8, 0], ["N", 0.8, 0]] },
  O2: { name: "oxygen", formula: "O₂", atoms: { O: 2 }, shape: [["O", -0.8, 0], ["O", 0.8, 0]] },
  Ar: { name: "argon", formula: "Ar", atoms: { Ar: 1 }, shape: [["Ar", 0, 0]] },
  CO2: { name: "carbon dioxide", formula: "CO₂", atoms: { C: 1, O: 2 }, shape: [["O", -1.45, 0], ["O", 1.45, 0], ["C", 0, 0]] },
  H2O: { name: "nước", formula: "H₂O", atoms: { H: 2, O: 1 }, shape: [["O", 0, 0], ["H", -1.15 * Math.sin(HOH), 1.15 * Math.cos(HOH)], ["H", 1.15 * Math.sin(HOH), 1.15 * Math.cos(HOH)]] },
  NaCl: { name: "muối", formula: "Na⁺ và Cl⁻", atoms: { Na: 1, Cl: 1 }, ions: [["Na", "⁺"], ["Cl", "⁻"]] },
  khoang: { name: "chất khoáng", formula: "Ca²⁺ và HCO₃⁻", atoms: { Ca: 1, H: 2, C: 2, O: 6 }, ions: [["Ca", "²⁺"], ["HCO3", ""], ["HCO3", ""]] },
  duong: { name: "đường", formula: "C₁₂H₂₂O₁₁", atoms: { C: 12, H: 22, O: 11 }, simple: true, shape: [
    ...hexagon.map(([x, y], i) => [i === 4 ? "O" : "C", x - 1.75, y]), ...pentagon.map(([x, y], i) => [i === 2 ? "O" : "C", x + 1.75, y]), ["O", 0.1, 0.25],
    ["H", -3.5, 1.1], ["H", -1.75, 2.1], ["H", -3.5, -1.1], ["H", 2.6, 1.95], ["H", 3.3, -0.55], ["H", 1.3, -1.95]] },
  beo: { name: "chất béo", formula: "vẽ gọn", atoms: { C: 55, H: 98, O: 6 }, simple: true, shape: [-1.85, 0, 1.85].flatMap(y => [["C", -2.3, y * 0.75], ["O", -1.25, y], ...[0, 1, 2].map(i => ["C", -0.1 + i * 1.1, y + (i % 2 ? 0.3 : -0.2)]), ["H", 3, y + 0.25]]) },
  SiO2: { name: "cát", formula: "SiO₂", atoms: { Si: 1, O: 2 }, net: true },
  Fe: { name: "sắt", formula: "Fe", atoms: { Fe: 1 }, shape: [["Fe", 0, 0]] },
  Cu: { name: "đồng", formula: "Cu", atoms: { Cu: 1 }, shape: [["Cu", 0, 0]] },
  Zn: { name: "kẽm", formula: "Zn", atoms: { Zn: 1 }, shape: [["Zn", 0, 0]] },
  Au: { name: "vàng", formula: "Au", atoms: { Au: 1 }, shape: [["Au", 0, 0]] },
  S8: { name: "lưu huỳnh", formula: "S₈", atoms: { S: 8 }, shape: ring(8, 2, Math.PI / 8).map(([x, y]) => ["S", x, y]) },
  FeS: { name: "iron(II) sulfide", formula: "FeS", atoms: { Fe: 1, S: 1 }, net: true },
};
export const HCO3 = [["C", 0, 0], ["O", 1.2, 0], ["O", -0.6, 1.04], ["O", -0.6, -1.04], ["H", 2, 0.55]];

export const elementsOf = sub => Object.keys(SUBSTANCES[sub].atoms);
const isMetal = sub => elementsOf(sub).length === 1 && METALS.includes(elementsOf(sub)[0]);

// ---------- things on the belt ----------
// `claim`: what the owner wrote on the declaration; `honest`: whether it is true.
// `parts`: the substances drawn. `grains`: they sit in separate lumps or drops.
const ITEM_LIST = [
  { id: "khongkhi", stage: 1, name: "Lọ không khí", phase: "gas", parts: ["N2", "O2", "Ar"], honest: false, claim: "Chẳng thấy gì trong lọ: không khí chỉ có một chất.", ask: "Lọ trông trống trơn. Vậy mà trong đó có mấy chất?",
    why: "Nitrogen, oxygen và argon bay lẫn vào nhau. Ba chất thì là hỗn hợp, dù mắt chẳng thấy gì.", note: "Không khí khô: cứ 100 hạt có khoảng 78 N₂, 21 O₂, 1 Ar. Không vẽ CO₂, hơi nước." },
  { id: "vang", stage: 1, name: "Nhẫn vàng 9999", phase: "solid", parts: ["Au"], honest: true, claim: "Vàng 9999: trong nhẫn chỉ có vàng.",
    why: "Chỉ có nguyên tử vàng, xếp khít nhau. Một chất thì là chất tinh khiết.", note: "9999 nghĩa là 99,99 % vàng: coi như tinh khiết." },
  { id: "dongthau", stage: 1, name: "Chìa khoá đồng thau", phase: "solid", parts: ["Cu", "Zn"], honest: false, claim: "Vàng óng, đều tăm tắp: chìa khoá chỉ có một chất.",
    why: "Nguyên tử đồng và nguyên tử kẽm xếp lẫn nhau. Hợp kim là hỗn hợp, dù nhìn rất đều.", note: "Đồng thau này có khoảng 70 % đồng và 30 % kẽm." },
  { id: "nuoc", stage: 1, name: "Nước cất", phase: "liquid", parts: ["H2O"], honest: true, claim: "Nước cất: trong bình chỉ có nước.",
    why: "Mọi hạt đều là H₂O. Một chất thì là chất tinh khiết.", note: "Mỗi hạt nước gồm 1 nguyên tử O và 2 nguyên tử H." },
  { id: "nuockhoang", stage: 1, name: "Nước khoáng", phase: "liquid", parts: ["H2O", "khoang"], honest: false, claim: "Nước thiên nhiên, trong vắt: chỉ có nước.",
    why: "Giữa các hạt nước có lẫn chất khoáng. Trong vắt, thiên nhiên mà vẫn là hỗn hợp.", note: "Chất khoáng vẽ nhiều hơn thật rất nhiều cho dễ thấy." },

  { id: "nuocbien", stage: 2, name: "Nước biển đã lọc", phase: "liquid", parts: ["H2O", "NaCl"], honest: true, claim: "Múc chỗ nào trong cốc cũng mặn như nhau.",
    why: "Dời kính đi đâu cũng gặp nước lẫn muối như nhau: hỗn hợp đồng nhất.", note: "Muối vẽ nhiều hơn thật. Nước biển còn vài chất khác, không vẽ." },
  { id: "nuoccat", stage: 2, name: "Nước lẫn cát", phase: "liquid", parts: ["H2O", "SiO2"], grains: true, honest: false, claim: "Lắc mạnh thì nước với cát thành đồng nhất.",
    why: "Có chỗ là hạt cát, có chỗ chỉ toàn nước: hỗn hợp không đồng nhất. Để yên là cát lắng xuống.", note: "Hạt cát thật to gấp khoảng một triệu lần phân tử nước." },
  { id: "sua", stage: 2, name: "Cốc sữa", phase: "liquid", parts: ["H2O", "beo"], grains: true, honest: false, claim: "Sữa trắng mịn, nên chỗ nào cũng như nhau.",
    why: "Soi mới thấy giọt chất béo nằm rải rác trong nước: hỗn hợp không đồng nhất, loại này gọi là nhũ tương.", note: "Vẽ gọn: giọt béo thật to hơn nhiều. Sữa còn chất đạm, đường, khoáng." },
  { id: "nuocduong", stage: 2, name: "Nước đường", phase: "liquid", parts: ["H2O", "duong"], honest: true, claim: "Đường tan hết rồi: chỗ nào cũng ngọt như nhau.",
    why: "Hạt đường rải đều giữa các hạt nước, chỗ nào cũng vậy: hỗn hợp đồng nhất.", note: "Đường vẽ nhiều hơn thật. Hạt đường vẽ gọn, thật ra có 45 nguyên tử." },
  { id: "catsat", stage: 2, name: "Cát lẫn bột sắt", phase: "solid", parts: ["SiO2", "Fe"], grains: true, honest: false, claim: "Trộn thật kĩ thì cát và sắt hoà thành một.",
    why: "Cụm này là cát, cụm kia là sắt, nằm cạnh nhau: hỗn hợp không đồng nhất.", note: "Mỗi hạt cát, hạt sắt thật có vô số nguyên tử, ở đây chỉ vẽ một ít." },

  { id: "dong", stage: 3, name: "Cuộn dây đồng", phase: "solid", parts: ["Cu"], honest: true, claim: "Dây đồng tinh khiết: chỉ có nguyên tử đồng.",
    why: "Toàn nguyên tử đồng, xếp khít nhau: một nguyên tố, lại là kim loại. Đó là đơn chất kim loại.", note: "Dây điện thường chứa hơn 99,9 % đồng: coi như tinh khiết." },
  { id: "oxygen", stage: 3, name: "Bình khí oxygen", phase: "gas", parts: ["O2"], honest: false, claim: "Mỗi hạt có 2 nguyên tử, nên oxygen là hợp chất.",
    why: "Hạt O₂ có 2 nguyên tử, nhưng cùng là nguyên tố O. Một nguyên tố thì là đơn chất, ở đây là phi kim.", note: "Hạt khí ở rất xa nhau, thật ra còn xa hơn trong hình." },
  { id: "nuocda", stage: 3, name: "Viên nước đá", phase: "solid", parts: ["H2O"], honest: false, claim: "Có cả H lẫn O, nên nước đá là hỗn hợp.",
    why: "H và O đã liên kết thành một loại hạt là H₂O. Một chất, hai nguyên tố: hợp chất.", note: "Hạt nước trong đá xếp trật tự, có khe trống. Hình vẽ gọn." },
  { id: "dakho", stage: 3, name: "Đá khô", phase: "solid", parts: ["CO2"], honest: false, claim: "Đá khô là nước đông lại, thật lạnh.",
    why: "Hạt ở đây là CO₂, không phải nước. C và O liên kết với nhau: hợp chất.", note: "Đá khô là carbon dioxide ở thể rắn. Đừng cầm tay trần: bỏng lạnh." },
  { id: "muoi", stage: 3, name: "Muối tinh khiết", phase: "solid", parts: ["NaCl"], honest: true, claim: "Có Na và Cl, nhưng vẫn là một chất.",
    why: "Na và Cl liên kết thành một khối, luôn xen kẽ 1 : 1. Một chất, hai nguyên tố: hợp chất.", note: "Muối là cả khối Na⁺ và Cl⁻ xen kẽ, không có từng hạt NaCl rời. Muối i-ốt thì là hỗn hợp." },
  { id: "duong", stage: 3, name: "Đường tinh luyện", phase: "solid", parts: ["duong"], honest: false, claim: "Đường chỉ có một loại hạt, nên là đơn chất.",
    why: "Đúng là một loại hạt, nhưng mỗi hạt có C, H và O liên kết với nhau. Ba nguyên tố: hợp chất.", note: "Hạt đường C₁₂H₂₂O₁₁ vẽ gọn, thật ra có 45 nguyên tử." },

  { id: "sat", stage: 4, name: "Bột sắt", phase: "solid", parts: ["Fe"], honest: true, claim: "Bột sắt tinh khiết: nam châm hút được.",
    why: "Chỉ có nguyên tử sắt, xếp khít nhau: đơn chất kim loại.", note: "Đinh sắt ngoài đời thường là thép: sắt có pha thêm carbon." },
  { id: "luuhuynh", stage: 4, name: "Bột lưu huỳnh", phase: "solid", parts: ["S8"], honest: false, claim: "Mỗi hạt có tới 8 nguyên tử, nên là hợp chất.",
    why: "8 nguyên tử nối thành vòng, nhưng đều là S. Một nguyên tố: đơn chất phi kim.", note: "Mỗi hạt lưu huỳnh là một vòng 8 nguyên tử S." },
  { id: "tron", stage: 4, name: "Sắt trộn lưu huỳnh", phase: "solid", parts: ["Fe", "S8"], grains: true, honest: false, claim: "Trộn sắt với lưu huỳnh là có ngay chất mới.",
    why: "Cụm sắt nằm cạnh cụm lưu huỳnh, chưa liên kết với nhau: hỗn hợp không đồng nhất.", note: "Trong hình: 192 nguyên tử Fe và 192 nguyên tử S." },
  { id: "nung", stage: 4, name: "Hộp đã nung", phase: "solid", parts: ["FeS"], honest: false, claim: "Nung rồi vẫn chỉ là sắt lẫn lưu huỳnh.",
    why: "Fe và S đã liên kết xen kẽ, thành chất mới tên là iron(II) sulfide (FeS): hợp chất.", note: "Vẫn 192 Fe và 192 S như trước khi nung, chỉ khác cách liên kết." },
];
export const ITEMS = Object.fromEntries(ITEM_LIST.map(i => [i.id, i]));
export const ORDER = ITEM_LIST.map(i => i.id);
export const JAR = "jar"; // the learner's own gas jar (stage 5)
export const itemNo = id => (id === JAR ? ORDER.length + 1 : ORDER.indexOf(id) + 1);

/** Class of a set of substances. */
export function classOf(parts, grains = false) {
  if (parts.length > 1) return grains ? "khong-dong-nhat" : "dong-nhat";
  if (elementsOf(parts[0]).length > 1) return "hop-chat";
  return isMetal(parts[0]) ? "kim-loai" : "phi-kim";
}
export const classify = id => classOf(ITEMS[id].parts, ITEMS[id].grains);

// ---------- drawers and shipments ----------
const PURE = ["kim-loai", "phi-kim", "hop-chat"];
const MIXED = ["dong-nhat", "khong-dong-nhat"];
export const BINS = [
  { id: "tinh-khiet", label: "Chất tinh khiết", def: "chỉ có một chất", side: "pure", takes: PURE },
  { id: "hon-hop", label: "Hỗn hợp", def: "hai chất trở lên trộn vào nhau", side: "mixed", takes: MIXED },
  { id: "kim-loai", label: "Đơn chất kim loại", def: "một nguyên tố, là kim loại", side: "pure", takes: ["kim-loai"] },
  { id: "phi-kim", label: "Đơn chất phi kim", def: "một nguyên tố, là phi kim", side: "pure", takes: ["phi-kim"] },
  { id: "hop-chat", label: "Hợp chất", def: "nhiều nguyên tố đã liên kết", side: "pure", takes: ["hop-chat"] },
  { id: "dong-nhat", label: "Hỗn hợp đồng nhất", short: "Đồng nhất", def: "chỗ nào cũng như nhau", side: "mixed", takes: ["dong-nhat"] },
  { id: "khong-dong-nhat", label: "Hỗn hợp không đồng nhất", short: "Không đồng nhất", def: "chỗ này khác chỗ kia", side: "mixed", takes: ["khong-dong-nhat"] },
];
export const binOf = id => BINS.find(b => b.id === id);
export const binNo = id => BINS.findIndex(b => b.id === id) + 1;
export const fits = (cls, bin) => !!binOf(bin)?.takes.includes(cls);

export const STAGES = [
  { no: 1, title: "Một chất hay nhiều chất?", by: "một chất hay nhiều chất?", bins: ["tinh-khiet", "hon-hop"], ask: "Trong kính có mấy chất?", how: "Đếm số chất, rồi kéo món này xuống ngăn đúng.",
    lesson: "Trong vắt, sạch, đều màu chưa chắc đã tinh khiết. Phải xem bên trong có mấy chất." },
  { no: 2, title: "Trộn đều hay không đều?", by: "trộn đều hay không đều?", bins: ["dong-nhat", "khong-dong-nhat"], ask: "Soi chỗ khác có thấy giống vậy không?", how: "Kéo ngang trong kính để dời chỗ soi, rồi xếp vào ngăn.",
    lesson: "Đồng nhất: soi chỗ nào cũng như nhau. Không đồng nhất: chỗ này khác chỗ kia." },
  { no: 3, title: "Một hay nhiều nguyên tố?", by: "một hay nhiều nguyên tố?", bins: ["kim-loai", "phi-kim", "hop-chat"], ask: "Các nguyên tử thuộc mấy nguyên tố?", how: "Mỗi màu, mỗi kí hiệu là một nguyên tố. Đếm rồi xếp vào ngăn.",
    lesson: "Đơn chất có một nguyên tố. Hợp chất có nhiều nguyên tố đã liên kết. Cả hai đều là chất tinh khiết." },
  { no: 4, title: "Vụ án sắt và lưu huỳnh", by: "mấy chất, đã liên kết chưa?", bins: ["kim-loai", "phi-kim", "hop-chat", "dong-nhat", "khong-dong-nhat"], ask: "Mấy chất? Đã liên kết với nhau chưa?", how: "Thử cả nam châm nữa, rồi xếp vào ngăn.",
    lesson: "Trộn thì chất nào vẫn là chất nấy. Phản ứng xong mới có chất mới." },
  { no: 5, title: "Xưởng pha khí", by: "", bins: ["phi-kim", "hop-chat", "dong-nhat"], ask: "", how: "",
    lesson: "Trộn các đơn chất chỉ được hỗn hợp. Trong hợp chất, các nguyên tố nằm chung trong từng hạt." },
];
export const stageOf = s => STAGES.find(k => k.no === s.stage) ?? STAGES[0];
export const stageItems = no => ITEM_LIST.filter(i => i.stage === no).map(i => i.id);
/** Things that exist now: the heated box appears only after the learner has had it heated. */
export const itemsOf = s => stageItems(s.stage).filter(id => id !== "nung" || s.burnt);

// ---------- the learner's own gas jar ----------
export const GASES = [{ key: "n2", sub: "N2" }, { key: "o2", sub: "O2" }, { key: "co2", sub: "CO2" }];
export const MAX_PUFFS = 4; // of each gas
export const PER_PUFF = 3; // molecules drawn for one puff
const puffs = v => (Number.isFinite(v) ? Math.min(MAX_PUFFS, Math.max(0, Math.round(v))) : 0);
export const jarParts = s => GASES.filter(g => puffs(s[g.key]) > 0).map(g => g.sub);
export const jarCount = s => GASES.reduce((n, g) => n + puffs(s[g.key]) * PER_PUFF, 0);
/** The workshop's orders: what each drawer wants. The mixture has to be made of elements only. */
export const ORDERS = { "phi-kim": "Bình đơn chất", "hop-chat": "Bình hợp chất", "dong-nhat": "Hỗn hợp chỉ gồm các đơn chất" };
const JAR_DEF = { "phi-kim": "một chất, một nguyên tố", "hop-chat": "một chất, nhiều nguyên tố", "dong-nhat": "không lẫn hợp chất nào" };
/** Words on the front of a drawer; "Hỗn hợp" is already printed above the two mixture drawers. */
export const drawerText = (stage, bin) => (stage === 5 ? { label: ORDERS[bin], def: JAR_DEF[bin] } : { label: binOf(bin).short ?? binOf(bin).label, def: binOf(bin).def });

export function jarFits(parts, bin) {
  if (!parts.length || !ORDERS[bin]) return false;
  return fits(classOf(parts), bin) && (bin !== "dong-nhat" || parts.every(p => elementsOf(p).length === 1));
}

// ---------- state ----------
export const VIEWS = ["hat", "nhiet", "nam-cham"];
export const SKIES = ["sang", "chieu", "dem"];
export const SEEN_AT = 60; // zoom (%) from which the particles can be read

export const initialState = () => ({
  stage: 1, // which shipment, 1…5
  item: "khongkhi", // thing on the inspection stand, "none" when it is empty
  zoom: 100, // 0 = naked eye, 100 = particles
  pan: 50, // where on the sample the magnifier looks, 0…100
  view: "hat", // what the notebook shows: hat | nhiet | nam-cham
  at: {}, // id -> drawer
  believe: {}, // id -> "yes" | "no": what the learner thought of the owner's claim before looking
  seen: ["khongkhi"], // things whose particles or tests have been seen
  miss: {}, // shipment -> number of wrong drops
  burnt: false, // the iron + sulfur mixture has been heated
  cleared: [], // shipments cleared, each reported once
  n2: 0, o2: 0, co2: 0, // puffs of gas in the learner's jar
  made: {}, // stage 5: drawer -> [n2, o2, co2] of the jar delivered there
  sky: "sang",
  letters: true,
});

const isObj = v => v !== null && typeof v === "object" && !Array.isArray(v);
/** Host state is untrusted: keep only what this sim could have written itself. */
export function sanitize(input, base) {
  const src = isObj(input) ? input : {};
  const own = k => (Object.hasOwn(src, k) ? src[k] : undefined);
  const num = (k, lo, hi) => (typeof own(k) === "number" && Number.isFinite(own(k)) ? Math.min(hi, Math.max(lo, Math.round(own(k)))) : base[k]);
  const pick = (k, list) => (list.includes(own(k)) ? own(k) : base[k]);
  const pairs = (k, okKey, okValue) => {
    const from = own(k);
    if (!isObj(from)) return {};
    return Object.fromEntries(Object.entries(from).filter(([a, b]) => okKey(a) && okValue(b, a)).slice(0, 40));
  };
  const list = (k, ok) => (Array.isArray(own(k)) ? [...new Set(own(k).slice(0, 60).filter(ok))] : [...base[k]]);
  const known = id => typeof id === "string" && Object.hasOwn(ITEMS, id);
  const out = {
    stage: num("stage", 1, STAGES.length), zoom: num("zoom", 0, 100), pan: num("pan", 0, 100), view: pick("view", VIEWS),
    at: pairs("at", known, (bin, id) => STAGES[ITEMS[id].stage - 1].bins.includes(bin)),
    believe: pairs("believe", known, v => v === "yes" || v === "no"),
    seen: list("seen", known),
    miss: pairs("miss", k => /^[1-5]$/.test(k), v => Number.isInteger(v) && v >= 0 && v < 1000),
    burnt: own("burnt") === true,
    cleared: list("cleared", n => Number.isInteger(n) && n >= 1 && n <= STAGES.length),
    n2: num("n2", 0, MAX_PUFFS), o2: num("o2", 0, MAX_PUFFS), co2: num("co2", 0, MAX_PUFFS),
    made: pairs("made", k => Object.hasOwn(ORDERS, k), (v, k) => Array.isArray(v) && v.length === 3 && v.every(n => Number.isInteger(n) && n >= 0 && n <= MAX_PUFFS) && jarFits(jarParts({ n2: v[0], o2: v[1], co2: v[2] }), k)),
    sky: pick("sky", SKIES), letters: own("letters") !== false,
  };
  if (!out.burnt) delete out.at.nung;
  const want = own("item") === undefined ? base.item : own("item");
  out.item = out.stage === 5 ? JAR : itemsOf(out).includes(want) ? want : "none";
  if (out.item !== "none") delete out.at[out.item]; // a thing is in one place only
  if (out.item === JAR) { out.zoom = 100; out.view = "hat"; }
  if (out.zoom >= SEEN_AT && ITEMS[out.item] && !out.seen.includes(out.item)) out.seen.push(out.item);
  return out;
}

// ---------- what the learner can do ----------
export const placedIn = (s, id) => (stageOf(s).bins.includes(s.at[id]) ? s.at[id] : "");
export const isRight = (s, id) => !!placedIn(s, id) && fits(classify(id), s.at[id]);
export const hasSeen = (s, id = s.item) => s.seen.includes(id);
export const canJudge = s => !!ITEMS[s.item] && !hasSeen(s);

export function chooseStage(s, no) {
  s.stage = STAGES.some(k => k.no === no) ? no : 1;
  s.item = s.stage === 5 ? JAR : "none";
  s.zoom = s.stage === 5 ? 100 : 0;
  s.pan = 50;
  s.view = "hat";
}
/** Put a thing on the stand (out of its drawer); the one that was there goes back to the belt. */
export function lift(s, id) {
  if (s.stage === 5 || !itemsOf(s).includes(id)) return false;
  delete s.at[id];
  s.item = id;
  s.zoom = 0;
  s.pan = 50;
  s.view = "hat";
  return true;
}
/** Send a thing back to the belt, from the stand or from a drawer. */
export function toBelt(s, id) {
  delete s.at[id];
  if (s.item === id) clearStand(s);
}
export function clearStand(s) {
  if (s.stage === 5) return;
  s.item = "none";
  s.zoom = 0;
}
/** Do this shipment again from the start. What was cleared stays cleared. */
export function redo(s) {
  for (const id of stageItems(s.stage)) { delete s.at[id]; delete s.believe[id]; }
  s.seen = s.seen.filter(id => ITEMS[id].stage !== s.stage);
  delete s.miss[s.stage];
  if (s.stage === 4) s.burnt = false;
  if (s.stage === 5) { s.made = {}; s.n2 = s.o2 = s.co2 = 0; }
  chooseStage(s, s.stage);
}
/** Run a test: the notebook turns to it, and guessing about the claim is over. */
export function probe(s, kind) {
  if (!ITEMS[s.item] || !["nhiet", "nam-cham"].includes(kind)) return false;
  s.view = kind;
  if (!hasSeen(s)) s.seen.push(s.item);
  return true;
}
/** Turn the zoom lever. Returns true the first time the particles of this thing become visible. */
export function look(s, zoom) {
  if (s.stage === 5) return false; // the jar is always seen as particles
  s.zoom = Math.min(100, Math.max(0, Number.isFinite(zoom) ? zoom : 0));
  s.view = "hat";
  if (!ITEMS[s.item] || s.zoom < SEEN_AT || hasSeen(s)) return false;
  s.seen.push(s.item);
  return true;
}
export function judge(s, id, yes) {
  if (!ITEMS[id] || hasSeen(s, id)) return false;
  s.believe[id] = yes ? "yes" : "no";
  return true;
}
/** true / false once the learner has answered, null before. */
export const guessedRight = (s, id) => (s.believe[id] ? (s.believe[id] === "yes") === ITEMS[id].honest : null);

/** Heat the iron + sulfur mixture: half of the box becomes a new thing, which goes on the stand. */
export function burn(s) {
  if (s.stage !== 4 || s.burnt || s.item !== "tron") return false;
  if (!hasSeen(s)) s.seen.push("tron");
  s.burnt = true;
  s.item = "nung";
  s.seen.push("nung");
  s.zoom = 100;
  s.view = "hat";
  return true;
}

/** Drop a thing in a drawer. Wrong drops stay there, marked, until the learner moves them. */
export function sort(s, id, bin) {
  const stage = stageOf(s);
  if (!stage.bins.includes(bin)) return null;
  let said;
  if (id === JAR) {
    if (s.stage !== 5) return null;
    const parts = jarParts(s);
    said = jarVerdict(parts, bin);
    if (!parts.length) return { ...said, moved: false, done: false, fresh: false };
    if (said.ok) { s.made[bin] = [puffs(s.n2), puffs(s.o2), puffs(s.co2)]; s.n2 = s.o2 = s.co2 = 0; }
  } else {
    if (!itemsOf(s).includes(id) || placedIn(s, id) === bin) return null;
    s.at[id] = bin;
    if (s.item === id) clearStand(s);
    said = verdict(id, bin);
  }
  if (!said.ok) s.miss[s.stage] = (s.miss[s.stage] ?? 0) + 1;
  const done = said.ok && score(s).done;
  const fresh = done && !s.cleared.includes(s.stage);
  if (fresh) s.cleared.push(s.stage);
  return { ...said, moved: true, done, fresh };
}

export function score(s) {
  if (s.stage === 5) {
    const right = Object.keys(ORDERS).filter(b => s.made[b]).length;
    return { total: 3, placed: right, right, done: right === 3 };
  }
  const ids = stageItems(s.stage);
  const right = ids.filter(id => itemsOf(s).includes(id) && isRight(s, id)).length;
  return { total: ids.length, placed: itemsOf(s).filter(id => placedIn(s, id)).length, right, done: right === ids.length };
}
/** Claims of this shipment the learner has answered, and how many answers were right. */
export function claims(s) {
  const asked = s.stage === 5 ? [] : stageItems(s.stage).filter(id => s.believe[id]);
  return { answered: asked.length, right: asked.filter(id => guessedRight(s, id)).length };
}

// ---------- words ----------
const vi = (n, d = 1) => { const v = Math.abs(n) < 0.5 * 10 ** -d ? 0 : n; return v.toLocaleString("vi-VN", { minimumFractionDigits: Number.isInteger(+v.toFixed(d)) ? 0 : d, maximumFractionDigits: d }).replace("-", "−"); };
const cap = t => t[0].toUpperCase() + t.slice(1);
export const listOf = a => (a.length < 2 ? (a[0] ?? "") : `${a.slice(0, -1).join(", ")} và ${a.at(-1)}`);
const namesOf = parts => listOf(parts.map(p => SUBSTANCES[p].name));

/** Why a thing does or does not belong in a drawer, told from its particles. */
export function verdict(id, bin) {
  const item = ITEMS[id];
  const cls = classify(id);
  if (fits(cls, bin)) return { ok: true, head: "Đúng ngăn!", why: item.why };
  const head = "Khoan, soi lại hạt nhé.";
  const say = why => ({ ok: false, head, why });
  const [p] = item.parts;
  if (item.parts.length > 1) {
    const names = namesOf(item.parts);
    if (bin === "hop-chat") return say(`Có ${names}, nhưng chúng chỉ nằm lẫn nhau. Hợp chất là một chất, trong đó các nguyên tố đã liên kết.`);
    if (PURE.includes(bin)) return say(`Có ${names}. Đơn chất chỉ gồm một chất, tạo từ một nguyên tố.`);
    if (bin === "tinh-khiet") return say(`Trong kính có ${item.parts.length} chất: ${names}. Chất tinh khiết chỉ có một chất.`);
    if (cls === "khong-dong-nhat") return say(`Dời kính sang bên: có chỗ gặp ${SUBSTANCES[item.parts[0]].name}, có chỗ gặp ${SUBSTANCES[item.parts[1]].name}. Vậy đã đều chưa?`);
    return say(`Dời kính đi đâu cũng thấy ${names} lẫn vào nhau như nhau. Có chỗ nào khác chỗ nào không?`);
  }
  const els = elementsOf(p);
  if (!PURE.includes(bin)) return say(`Soi chỗ nào cũng chỉ gặp một chất là ${SUBSTANCES[p].name}. ${els.length > 1 ? `${listOf(els)} ở đây đã liên kết, không phải trộn lẫn.` : "Một chất thì không phải hỗn hợp."}`);
  if (els.length > 1) return say(`Có ${els.length} nguyên tố liên kết với nhau: ${listOf(els)}. Đơn chất chỉ có một nguyên tố.`);
  if (bin === "hop-chat") return say(`Đếm lại nhé: mọi nguyên tử đều là ${els[0]}. Hợp chất phải có từ hai nguyên tố trở lên.`);
  if (cls === "kim-loai") return say(`Đúng là một nguyên tố. Nhưng ${SUBSTANCES[p].name} có ánh kim và dẫn điện tốt: đó là kim loại.`);
  return say(`Đúng là một nguyên tố. Nhưng ${SUBSTANCES[p].name} không có ánh kim, không dẫn điện: đó là phi kim.`);
}

export function jarVerdict(parts, bin) {
  if (!parts.length) return { ok: false, head: "Bình còn trống.", why: "Mở vòi khí để cho hạt vào bình trước đã." };
  const names = listOf(parts.map(p => SUBSTANCES[p].formula));
  if (jarFits(parts, bin)) {
    return { ok: true, head: "Đúng đơn hàng!", why: {
      "phi-kim": `Bình chỉ có ${names}: một chất, một nguyên tố, nên là đơn chất.`,
      "hop-chat": `Bình chỉ có ${names}: C và O nằm chung trong từng hạt, nên là hợp chất.`,
      "dong-nhat": `${names} bay lẫn nhau, hạt nào vẫn là hạt nấy. Trộn đơn chất chỉ được hỗn hợp, không ra hợp chất.` }[bin] };
  }
  const say = why => ({ ok: false, head: "Chưa đúng đơn hàng.", why });
  if (bin !== "dong-nhat") {
    if (parts.length > 1) return say(`Bình có ${parts.length} chất: ${names}. ${bin === "hop-chat" ? "Trộn lẫn chưa phải là hợp chất" : "Đơn chất chỉ có một chất"}. Xả bình rồi pha lại nhé.`);
    return say(bin === "phi-kim" ? "Hạt CO₂ có C và O: hai nguyên tố, nên đây là hợp chất." : `Mọi nguyên tử trong bình đều là ${elementsOf(parts[0])[0]}: một nguyên tố, nên đây là đơn chất.`);
  }
  if (parts.length === 1) return say(`Bình chỉ có ${names}: một chất thì chưa phải hỗn hợp. Thêm một khí nữa xem.`);
  return say("Đúng là hỗn hợp, nhưng CO₂ là hợp chất. Đơn này chỉ nhận toàn đơn chất.");
}

/** What the inspector says when nothing has just happened. */
export function coach(s) {
  const stage = stageOf(s);
  const sc = score(s);
  if (sc.done && (s.stage === 5 ? !jarCount(s) : s.item === "none")) return { head: s.cleared.length === STAGES.length ? "Cả 5 chuyến đã thông quan! Em là thanh tra trưởng." : `Chuyến ${s.stage} đã thông quan!`, sub: stage.lesson, next: true };
  if (s.stage === 5) {
    const parts = jarParts(s);
    if (!parts.length) return { head: "Mở vòi khí để pha một bình.", sub: "Pha đủ ba đơn hàng ở ba ngăn. Kéo hoặc chạm vào bình khí." };
    return { head: `Bình đang có ${listOf(parts.map(p => SUBSTANCES[p].formula))}.`, sub: "Đây là loại nào? Kéo bình của em vào ngăn đúng đơn hàng." };
  }
  const item = ITEMS[s.item];
  if (!item) {
    if (itemsOf(s).some(id => placedIn(s, id) && !isRight(s, id))) return { head: "Món có dấu ? đang nằm sai ngăn.", sub: "Kéo nó sang ngăn khác, hoặc kéo lên bàn để soi lại." };
    if (s.stage === 4 && !s.burnt && sc.right === 3) return { head: "Còn thiếu một hộp: hộp đã nung.", sub: "Kéo hộp sắt trộn lưu huỳnh lên bàn, rồi chạm vào đèn để nung." };
    return { head: stage.title, sub: "Kéo một món trên băng chuyền lên bàn soi." };
  }
  if (!hasSeen(s)) {
    const b = s.believe[s.item];
    if (!b) return { head: `Chủ hàng khai: “${item.claim}”`, sub: "Mới nhìn bằng mắt thường, em có tin không?", judge: true };
    return { head: b === "yes" ? "Em tin lời khai. Kiểm tra thôi!" : "Em không tin. Tìm bằng chứng nào!", sub: "Đẩy cần bên trái kính lên trên để soi tới hạt.", judge: true };
  }
  if (s.zoom < SEEN_AT) return { head: `${item.name}: nhìn bằng mắt thường.`, sub: "Đẩy cần lên để soi hạt, hoặc kéo món này vào ngăn." };
  return { head: item.ask ?? stage.ask, sub: stage.how };
}

// ---------- heat test (all at 1 atm) ----------
export const KB = 0.512; // °C·kg/mol, boiling-point constant of water
/** Boiling-point rise of brine; m in mol NaCl per kg of water. 0,6 °C for sea water, 8,7 °C when saturated. */
export const brineRise = m => 0.92 * m + 0.056 * m * m;
/** Boiling-point rise of sugar water; m in mol sucrose per kg of water (1,8 °C at 50 % sugar). */
export const sugarRise = m => KB * m + 0.04 * m * m;
const SEA = 35 / 58.44 / 0.965; // 35 g of salt in 1 kg of sea water
const SWEET = 100 / 342.3 / 0.9; // 10 % sugar
const SPRING = (0.5 / 162.1) * 3; // about 0,5 g of dissolved mineral per litre, three ions per unit
export const GONE = 0.75; // share of the water boiled away when the chart ends

/** Temperature (°C) at which liquid air with a mole fraction x of nitrogen boils (ideal mixture). */
export function airBoil(x) {
  let lo = 77.36, hi = 90.19;
  for (let i = 0; i < 50; i++) {
    const T = (lo + hi) / 2;
    const p = x * Math.exp(670.8 * (1 / 77.36 - 1 / T)) + (1 - x) * Math.exp(820.3 * (1 / 90.19 - 1 / T));
    if (p > 1) hi = T; else lo = T;
  }
  return lo - 273.15;
}
/** Nitrogen left in the liquid when a share f of liquid air has boiled off (nitrogen leaves about 4 times as easily). */
export function airLeft(f) {
  let x = 0.79, L = 1;
  const n = 400;
  for (let i = 0; i < n; i++) { const y = (4 * x) / (1 + 3 * x); const d = f / n; x = Math.max(0, (x * L - y * d) / (L - d)); L -= d; }
  return x;
}

const WATERY = [96, 104];
const HEAT = {
  vang: { act: "nóng chảy", T: 1064, range: [900, 1200] }, dong: { act: "nóng chảy", T: 1085, range: [900, 1200] }, sat: { act: "nóng chảy", T: 1538, range: [1400, 1650] },
  muoi: { act: "nóng chảy", T: 801, range: [650, 950] }, luuhuynh: { act: "nóng chảy", T: 115, range: [60, 160] }, nuocda: { act: "nóng chảy", T: 0, range: [-10, 10] },
  dongthau: { act: "nóng chảy", T: 915, T1: 955, range: [850, 1000] },
  dakho: { act: "thăng hoa", T: -78.5, range: [-100, -60] },
  oxygen: { act: "sôi", T: -183, range: [-200, -175], pre: "Làm lạnh cho hoá lỏng rồi để sôi. " },
  khongkhi: { act: "sôi", at: f => airBoil(airLeft(f * 0.9)), range: [-200, -175], pre: "Làm lạnh cho hoá lỏng rồi để sôi. " },
  nuoc: { act: "sôi", T: 100, range: WATERY }, nuoccat: { act: "sôi", T: 100, range: WATERY, left: "cát" },
  nuockhoang: { act: "sôi", at: f => 100 + KB * (SPRING / (1 - f * GONE)), range: WATERY, left: "một lớp cặn trắng" },
  nuocbien: { act: "sôi", at: f => 100 + brineRise(SEA / (1 - f * GONE)), range: WATERY, left: "muối" },
  nuocduong: { act: "sôi", at: f => 100 + sugarRise(SWEET / (1 - f * GONE)), range: WATERY, left: "đường" },
};
const NO_CHART = {
  sua: { head: "Sữa sôi thì sủi bọt trào ra, khó đọc nhiệt kế.", why: "Đun cạn nước thì còn chất béo, chất đạm, đường: rõ ràng có nhiều chất." },
  duong: { head: "Đường chảy ra, ngả nâu rồi khét.", why: "Nóng quá thì đường biến thành chất khác. Phép thử này không hợp với đường, hãy soi hạt." },
  catsat: { head: "Cát và sắt đều phải trên 1.500 °C mới nóng chảy.", why: "Khỏi cần nung: dùng nam châm nhanh hơn nhiều." },
  nung: { head: "Chất này nóng chảy ở khoảng 1.190 °C.", why: "Khác hẳn sắt (1.538 °C) và lưu huỳnh (115 °C): nó là một chất khác." },
  tron: { head: "Nóng lên, sắt và lưu huỳnh phản ứng với nhau.", why: "Nung trong tủ hút, có người lớn làm cùng." },
};
const BEGIN = 0.28, END = 0.82; // of the chart's width: when the change starts, and when melting ends

/** The heating curve of a thing: temperature at u in 0…1 of the test (time is squeezed), or null. */
export function heatCurve(id) {
  const h = HEAT[id];
  if (!h) return null;
  const at = h.at ?? (h.T1 ? f => h.T + (h.T1 - h.T) * f : () => h.T);
  const melts = h.act === "nóng chảy";
  const stop = melts ? END : 1;
  const from = at(0), to = at(1), [lo, hi] = h.range;
  const start = lo + (from - lo) * 0.12;
  const T = u => (u < BEGIN ? start + ((from - start) * u) / BEGIN : u <= stop ? at((u - BEGIN) / (stop - BEGIN)) : to + ((hi - to) * 0.8 * (u - stop)) / (1 - stop));
  return { act: h.act, T, from, to, flat: Math.abs(to - from) < 0.05, left: h.left ?? "", range: h.range, begin: BEGIN, stop };
}
/** What the heat test says, in words that follow from the curve. */
export function heatWords(id) {
  const c = heatCurve(id);
  if (!c) return { ...NO_CHART[id], verdict: "none" };
  const pre = HEAT[id].pre ?? "";
  if (!c.flat) return { head: `${pre}Vừa ${c.act} vừa nóng lên: ${vi(c.from)} → ${vi(c.to)} °C.`, why: "Nhiệt độ không đứng yên: đây là hỗn hợp, không phải một chất.", verdict: "mixed" };
  if (c.left) return { head: `Sôi ở ${vi(c.from)} °C. Nhưng cạn nước thì còn lại ${c.left}.`, why: "Nhiệt kế chưa đủ để kết luận. Còn thứ khác ở lại, vậy có hơn một chất.", verdict: "mixed" };
  return { head: `${pre}${cap(c.act)} ở ${vi(c.from)} °C, nhiệt độ đứng yên.`, why: `Đứng yên cho tới khi ${{ sôi: "cạn hết", "nóng chảy": "chảy hết", "thăng hoa": "bay hơi hết" }[c.act]}: dấu hiệu của chất tinh khiết.`, verdict: "pure" };
}

// ---------- magnet test ----------
/** "all": the whole thing is pulled; "part": only the iron is; "none". */
export const magnetPull = id => (!ITEMS[id]?.parts.includes("Fe") ? "none" : ITEMS[id].parts.length > 1 ? "part" : "all");
export function magnetWords(id) {
  const pull = magnetPull(id);
  if (pull === "all") return { head: "Nam châm hút sạch, không sót lại gì.", why: "Bột nào cũng là sắt." };
  if (pull === "part") return { head: `Nam châm kéo sắt ra, để lại ${SUBSTANCES[ITEMS[id].parts.find(p => p !== "Fe")].name}.`, why: "Tách được dễ vậy là vì hai chất chỉ nằm cạnh nhau, chưa liên kết." };
  if (id === "nung") return { head: "Nam châm không hút được nữa!", why: "Không còn sắt riêng. Fe đã liên kết với S thành chất mới, tính chất khác hẳn." };
  return { head: "Nam châm không hút.", why: "Chỉ biết là không có bột sắt. Muốn biết có mấy chất thì phải soi hạt." };
}

// ---------- the particle pictures ----------
// A picture is a sheet W × H in units of the lens radius; the lens looks at a disc of radius 1 whose
// centre moves along the middle of the sheet. y runs from −H/2 to H/2.
export const U = 0.075; // atom radius unit, in lens radii
const SHEET = { W: 6, H: 2.4 };
export const GAS = { W: 10, H: 2.6 };
export const JAR_BOX = { W: 2.7, H: 2.7 };
const AIR = [["N2", 78], ["O2", 21], ["Ar", 1]]; // out of 100 particles of dry air

function lottery(seed) {
  let v = seed;
  return () => (v = (v * 1103515245 + 12345) & 0x7fffffff) / 0x7fffffff;
}
const one = (sub, x, y, extra) => ({ sub, x, y, rot: 0, atoms: SUBSTANCES[sub].shape, charge: "", move: "solid", ...extra });
const atomAt = (sub, el, x, y, charge = "") => ({ sub, x, y, rot: 0, atoms: [[el, 0, 0]], charge, move: "solid" });

function hexSites(d, W, H) {
  const out = [];
  const rows = Math.floor(H / (d * 0.866));
  for (let j = 0; j < rows; j++) for (let i = 0; (i + 0.5 + (j % 2) / 2) * d < W; i++) out.push([(i + 0.5 + (j % 2) / 2) * d, (j - (rows - 1) / 2) * d * 0.866]);
  return out;
}
function squareSites(d, cols, rows, W) {
  const out = [];
  for (let j = 0; j < rows; j++) for (let i = 0; i < cols; i++) out.push([W / 2 + (i - (cols - 1) / 2) * d, (j - (rows - 1) / 2) * d, (i + j) % 2]);
  return out;
}
/** The n sites nearest to a centre, measured so that the lump looks like a rounded, slightly rough grain a × b. */
function lump(sites, n, cx, cy, a, b) {
  const far = ([x, y]) => (Math.abs((x - cx) / a) ** 2.6 + Math.abs((y - cy) / b) ** 2.6) * (1 + 0.16 * Math.sin(3 * Math.atan2(y - cy, x - cx) + cx * 5));
  return sites.slice().sort((p, q) => far(p) - far(q)).slice(0, n);
}
const metalStep = el => 2 * ATOMS[el].r * U;
const metalSites = el => hexSites(metalStep(el), SHEET.W, SHEET.H);
const SAND_STEP = 2 * (ATOMS.Si.r + ATOMS.O.r) * 0.93 * U;
/** Sand: Si on the nodes of a net, one O in the middle of every link, so there are two O for each Si. */
const sandUnits = sites => sites.flatMap(([x, y]) => [atomAt("SiO2", "Si", x, y), atomAt("SiO2", "O", x + SAND_STEP / 2, y), atomAt("SiO2", "O", x, y + SAND_STEP / 2)]);
const sandSites = () => squareSites(SAND_STEP, 24, 9, SHEET.W);

/** Water filling the sheet, except where `keep(x, y)` says no. */
function water(rnd, keep = () => true) {
  return hexSites(0.3, SHEET.W, SHEET.H + 0.1).filter(([x, y]) => keep(x, y)).map(([x, y]) => one("H2O", x + (rnd() - 0.5) * 0.09, y + (rnd() - 0.5) * 0.07, { rot: rnd() * 6.283, move: "liquid" }));
}
/** Swap water particles for other ones, evenly along the sheet: one in each of `guests.length` strips. */
function dissolve(parts, guests, rnd) {
  const pool = parts.filter(p => Math.abs(p.y) < 0.85).sort((a, b) => a.x - b.x);
  guests.forEach((guest, i) => {
    const a = Math.floor((i * pool.length) / guests.length), b = Math.floor(((i + 1) * pool.length) / guests.length);
    const spot = pool[a + Math.floor(rnd() * (b - a))];
    Object.assign(spot, guest, { rot: guest.atoms.length > 1 ? rnd() * 6.283 : 0 });
  });
  return parts;
}
const gasSpeed = sub => 0.5 * Math.sqrt(28 / MASS[sub]); // lens radii per second (slowed down a lot), light particles faster
function gas(mix, box, rnd) {
  const all = mix.flatMap(([sub, n]) => Array(n).fill(sub));
  for (let i = all.length - 1; i > 0; i--) { const j = Math.floor(rnd() * (i + 1)); [all[i], all[j]] = [all[j], all[i]]; }
  const rows = Math.max(1, Math.round(Math.sqrt((all.length * box.H) / box.W)));
  const cols = Math.ceil(all.length / rows);
  return all.map((sub, i) => {
    const way = rnd() * 6.283;
    const v = gasSpeed(sub);
    return one(sub, ((i % cols) + 0.5 + (rnd() - 0.5) * 0.4) * (box.W / cols), (Math.floor(i / cols) + 0.5 + (rnd() - 0.5) * 0.4) * (box.H / rows) - box.H / 2,
      { rot: rnd() * 6.283, move: "gas", vx: v * Math.cos(way), vy: v * Math.sin(way), spin: (rnd() - 0.5) * 3 });
  });
}

const DRAW = {
  khongkhi: rnd => ({ box: GAS, parts: gas(AIR, GAS, rnd) }),
  oxygen: rnd => ({ box: GAS, parts: gas([["O2", 100]], GAS, rnd) }),
  vang: () => ({ parts: metalSites("Au").map(([x, y]) => one("Au", x, y)) }),
  dong: () => ({ parts: metalSites("Cu").map(([x, y]) => one("Cu", x, y)) }),
  sat: () => ({ parts: metalSites("Fe").map(([x, y]) => one("Fe", x, y)) }),
  dongthau: rnd => {
    // seven Cu and three Zn in every ten neighbours along a row
    const sites = metalSites("Cu");
    const parts = [];
    for (let i = 0; i < sites.length; i += 10) {
      const ten = sites.slice(i, i + 10);
      const zinc = new Set();
      while (zinc.size < Math.round(ten.length * 0.3)) zinc.add(Math.floor(rnd() * ten.length));
      ten.forEach(([x, y], k) => parts.push(one(zinc.has(k) ? "Zn" : "Cu", x, y)));
    }
    return { parts };
  },
  nuoc: rnd => ({ parts: water(rnd) }),
  nuockhoang: rnd => ({ parts: dissolve(water(rnd), Array.from({ length: 15 }, (_, i) => (i % 3 === 1 ? { sub: "khoang", atoms: [["Ca", 0, 0]], charge: "²⁺" } : { sub: "khoang", atoms: HCO3, charge: "" })), rnd) }),
  nuocbien: rnd => ({ parts: dissolve(water(rnd), Array.from({ length: 24 }, (_, i) => (i % 2 ? { sub: "NaCl", atoms: [["Cl", 0, 0]], charge: "⁻" } : { sub: "NaCl", atoms: [["Na", 0, 0]], charge: "⁺" })), rnd) }),
  nuocduong: rnd => {
    const sugar = Array.from({ length: 9 }, (_, i) => one("duong", (i + 0.5) * (SHEET.W / 9), (i % 2 ? 0.5 : -0.5) + (rnd() - 0.5) * 0.2, { rot: rnd() * 6.283, move: "liquid" }));
    return { parts: [...water(rnd, (x, y) => sugar.every(m => Math.hypot(m.x - x, m.y - y) > 0.4)), ...sugar] };
  },
  nuoccat: rnd => {
    const grains = [lump(sandSites(), 42, 1.1, 0.1, 0.8, 1), lump(sandSites(), 12, 4.95, 0.65, 0.6, 0.45)].map(sandUnits);
    const solid = grains.flat();
    return { parts: [...water(rnd, (x, y) => solid.every(a => Math.hypot(a.x - x, a.y - y) > 0.2)), ...solid] };
  },
  sua: rnd => {
    const drops = [{ x: 1.15, y: 0.05, r: 0.78 }, { x: 3.1, y: -0.5, r: 0.5 }, { x: 4.75, y: 0.3, r: 0.68 }];
    const fat = drops.flatMap(d => {
      const out = [];
      for (let j = -2; j <= 2; j++) for (let i = -2; i <= 2; i++) { const dx = (i + (j % 2 ? 0.5 : 0) + (d.r < 0.6 ? 0.5 : 0)) * 0.49, dy = j * 0.45; if (Math.hypot(dx, dy) <= d.r - 0.24) out.push(one("beo", d.x + dx, d.y + dy, { rot: (rnd() - 0.5) * 0.5 + (rnd() < 0.5 ? Math.PI : 0), move: "liquid" })); }
      return out;
    });
    return { drops, parts: [...water(rnd, (x, y) => drops.every(d => Math.hypot(d.x - x, d.y - y) > d.r + 0.13)), ...fat] };
  },
  catsat: () => ({ parts: [
    ...[[0.8, 28], [3.75, 28]].flatMap(([x, n]) => sandUnits(lump(sandSites(), n, x, 0, 0.62, 0.95))),
    ...[[2.25, 88], [5.25, 88]].flatMap(([x, n]) => lump(metalSites("Fe"), n, x, 0, 0.6, 0.95).map(([a, b]) => one("Fe", a, b)))] }),
  nuocda: () => {
    // open six-sided rings, as in real ice: every particle has three neighbours in the plane
    const b = 0.262, parts = [];
    for (let j = -3; j <= 3; j++) for (let i = 0; i * b * Math.sqrt(3) < SHEET.W; i++) {
      const x = (i + 0.5 + (j & 1) / 2) * b * Math.sqrt(3), y = j * 1.5 * b;
      if (x < SHEET.W) parts.push(one("H2O", x, y - b / 2, { rot: Math.PI }), one("H2O", x, y + b / 2, { rot: Math.PI }));
    }
    return { parts };
  },
  dakho: () => ({ parts: squareSites(0.36, 16, 7, SHEET.W).map(([x, y, odd]) => one("CO2", x, y, { rot: odd ? 0.62 : Math.PI - 0.62 })) }),
  muoi: () => ({ parts: squareSites((ATOMS.Na.r + ATOMS.Cl.r) * U, 36, 14, SHEET.W).map(([x, y, odd]) => (odd ? atomAt("NaCl", "Cl", x, y, "⁻") : atomAt("NaCl", "Na", x, y, "⁺"))) }),
  duong: () => ({ parts: Array.from({ length: 50 }, (_, k) => one("duong", ((k % 10) + 0.5) * 0.6, (Math.floor(k / 10) - 2) * 0.46, { rot: k % 20 < 10 ? 0.32 : -0.32 })) }),
  luuhuynh: () => ({ parts: squareSites(0.47, 12, 5, SHEET.W).map(([x, y]) => one("S8", x, y)) }),
  tron: () => ({ parts: [
    ...[0.72, 3.72].flatMap(x => lump(metalSites("Fe"), 96, x, 0, 0.6, 0.95).map(([a, b]) => one("Fe", a, b))),
    ...[2.2, 5.2].flatMap(x => Array.from({ length: 12 }, (_, k) => one("S8", x + ((k % 3) - 1) * 0.47, (Math.floor(k / 3) - 1.5) * 0.47)))] }),
  nung: () => ({ parts: squareSites((ATOMS.Fe.r + ATOMS.S.r) * U, 32, 12, SHEET.W).map(([x, y, odd]) => atomAt("FeS", odd ? "S" : "Fe", x, y)) }),
};
const cache = {};
/** The particles of a thing: { W, H, parts, drops }. Always the same for the same thing. */
export function picture(id) {
  if (!cache[id]) {
    const { box = SHEET, parts, drops = [] } = DRAW[id](lottery(11 + 37 * ORDER.indexOf(id)));
    cache[id] = { ...box, parts, drops };
  }
  return cache[id];
}
/** Fresh particles for the learner's jar. */
export const jarPicture = s => ({ ...JAR_BOX, drops: [], parts: gas(GASES.map(g => [g.sub, puffs(s[g.key]) * PER_PUFF]), JAR_BOX, lottery(5 + puffs(s.n2) + 7 * puffs(s.o2) + 41 * puffs(s.co2))) });

/** Sheet position of the lens centre for pan 0…100. */
export const panX = (pic, pan) => (pic.W <= 3 ? pic.W / 2 : 1 + (pic.W - 2) * Math.min(1, Math.max(0, pan / 100)));

/** How much of each substance is drawn: atoms under the lens, or particles in the whole sheet of a gas. */
export function shareAt(id, pan) {
  const pic = picture(id);
  const x = panX(pic, pan);
  const out = Object.fromEntries(ITEMS[id].parts.map(p => [p, 0]));
  for (const p of pic.parts) if (ITEMS[id].phase === "gas") out[p.sub]++; else if (Math.hypot(p.x - x, p.y) <= 1) out[p.sub] += p.atoms.length;
  return out;
}

/** Let gas particles fly for dt seconds: walls outside the lens, elastic bumps between particles. */
export function flyGas(parts, box, dt) {
  const D = 0.27; // distance at which two of them bounce
  for (const p of parts) {
    p.x += p.vx * dt; p.y += p.vy * dt; p.rot += p.spin * dt;
    if (p.x < 0.1 && p.vx < 0) p.vx = -p.vx; else if (p.x > box.W - 0.1 && p.vx > 0) p.vx = -p.vx;
    if (p.y < 0.1 - box.H / 2 && p.vy < 0) p.vy = -p.vy; else if (p.y > box.H / 2 - 0.1 && p.vy > 0) p.vy = -p.vy;
  }
  for (let i = 0; i < parts.length; i++) for (let j = i + 1; j < parts.length; j++) {
    const a = parts[i], b = parts[j], dx = b.x - a.x, dy = b.y - a.y;
    if (dx > D || dx < -D || dy > D || dy < -D) continue;
    const r = Math.hypot(dx, dy);
    if (r >= D || r < 1e-9) continue;
    const nx = dx / r, ny = dy / r, close = (a.vx - b.vx) * nx + (a.vy - b.vy) * ny;
    if (close <= 0) continue;
    const ma = MASS[a.sub], mb = MASS[b.sub], k = (2 * close) / (ma + mb);
    a.vx -= k * mb * nx; a.vy -= k * mb * ny; b.vx += k * ma * nx; b.vy += k * ma * ny;
  }
}

/** Where every atom of the iron + sulfur picture goes when it is heated: the same atoms, new neighbours. */
export function reaction() {
  if (cache._react) return cache._react;
  const loose = id => picture(id).parts.flatMap(p => p.atoms.map(([el, dx, dy]) => ({ el, x: p.x + (dx * Math.cos(p.rot) - dy * Math.sin(p.rot)) * U, y: p.y + (dx * Math.sin(p.rot) + dy * Math.cos(p.rot)) * U })));
  const before = loose("tron"), after = loose("nung");
  const order = (a, b) => a.x - b.x || a.y - b.y;
  return (cache._react = ["Fe", "S"].flatMap(el => {
    const to = after.filter(a => a.el === el).sort(order);
    return before.filter(a => a.el === el).sort(order).map((a, i) => ({ el, x0: a.x, y0: a.y, x1: to[i].x, y1: to[i].y }));
  }));
}
