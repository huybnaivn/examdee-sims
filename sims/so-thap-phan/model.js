// Decimal numbers in a snail garden. One idea behind every picture: each place to the right is ten
// times smaller, and the comma only shows where the ones are.
//
// Every value is a whole number of thousandths (0,45 is 450), so 0,1 + 0,2 is exactly 0,3 and every
// comparison, exchange and rounding is exact. The endless zoom has more places than that; there the
// digits themselves are kept, again as whole numbers. Everything the learner does goes through act(),
// from the scene and from the panel alike; it returns the list of things that happened.

export const ONE = 1000; // thousandths in one whole
export const PLACES = [
  { key: "u", name: "đơn vị", unit: 1000 },
  { key: "d", name: "phần mười", unit: 100 },
  { key: "c", name: "phần trăm", unit: 10 },
  { key: "m", name: "phần nghìn", unit: 1 },
];
export const MAX = 9999; // 9,999: the largest number on the free counter
export const LANE = 600; // the race track is 0,6 m long

export const MODES = ["cut", "zoom", "race", "ten", "zero", "comma", "free"];
export const JOBS = MODES.slice(0, 6);
export const ROUND_TO = [1000, 100, 10]; // ones, tenths, hundredths
export const SHELLS = ["swirl", "candy", "melon", "bee"];
export const TIMES = ["morning", "noon", "night"];
export const DEEP = "52718"; // the places the magnifying glass keeps finding after 0,453

/** Whole number in [lo, hi]; anything forged becomes `lo`. */
export const whole = (v, lo, hi) => {
  const r = typeof v === "number" ? Math.round(v) : NaN;
  return Number.isFinite(r) ? Math.min(hi, Math.max(lo, r)) : lo;
};

// ---------- numbers ----------

/** A value in thousandths with a decimal comma; as few places as it needs unless `places` says more. */
export function text(v, places) {
  const frac = String(v % ONE).padStart(3, "0");
  const need = frac.replace(/0+$/, "").length;
  const n = Math.max(places ?? 0, need);
  return n ? `${Math.floor(v / ONE)},${frac.padEnd(n, "0").slice(0, n)}` : String(Math.floor(v / ONE));
}
/** The digit of each place. */
export const digits = v => Object.fromEntries(PLACES.map(p => [p.key, Math.floor(v / p.unit) % 10]));
/** How many times larger one place is than the next: the whole idea. */
export const TIMES_SMALLER = 10;
/** A whole number of 10^-n parts of one, written with n places after the comma: (453, 3) → 0,453. */
export const deepText = (k, n) => {
  const t = String(k).padStart(n + 1, "0");
  return n ? `${t.slice(0, -n)},${t.slice(-n)}` : t;
};
/** The same as a number, only for the events sent to the host. */
export const num = t => Number(t.replace(",", "."));

/** Ten of a place become one of the next place up, lowest first. `into`: the places that got one. */
export function regroup(counts) {
  const out = Object.fromEntries(PLACES.map(p => [p.key, counts[p.key] ?? 0]));
  const into = [];
  for (let i = PLACES.length - 1; i > 0; i--) while (out[PLACES[i].key] >= 10) {
    out[PLACES[i].key] -= 10;
    out[PLACES[i - 1].key] += 1;
    into.push(PLACES[i - 1].key);
  }
  return { counts: out, into };
}
export const valueOf = counts => PLACES.reduce((sum, p) => sum + (counts[p.key] ?? 0) * p.unit, 0);

export const compare = (a, b) => Math.sign(a - b);
export const SIGN = { "-1": "<", 0: "=", 1: ">" };
/** The first place from the left where two numbers differ, or null. */
export const firstDifference = (a, b) => {
  const whole = Math.floor(a / ONE) - Math.floor(b / ONE);
  if (whole) return PLACES[0];
  const da = digits(a);
  const db = digits(b);
  return PLACES.slice(1).find(p => da[p.key] !== db[p.key]) ?? null;
};
/** Round half up, the textbook rule: the digit after decides, 5 goes up. */
export const round = (v, unit) => Math.floor((v + unit / 2) / unit) * unit;
export const placesFor = unit => ({ 1000: 0, 100: 1, 10: 2, 1: 3 })[unit];
export const roundName = unit => `hàng ${PLACES.find(p => p.unit === unit).name}`;

// ---------- reading aloud ----------

const D = ["không", "một", "hai", "ba", "bốn", "năm", "sáu", "bảy", "tám", "chín"];

/** Two digits: mười lăm, hai mươi mốt, linh năm. `higher`: hundreds were read before. */
function tens(n, higher) {
  const t = Math.floor(n / 10);
  const u = n % 10;
  if (t === 0) return u === 0 ? [] : higher ? ["linh", D[u]] : [D[u]];
  const out = t === 1 ? ["mười"] : [D[t], "mươi"];
  if (u === 1 && t > 1) out.push("mốt");
  else if (u === 5) out.push("lăm");
  else if (u > 0) out.push(D[u]);
  return out;
}

/** A whole number 0..9999 in words. */
export function readInt(n) {
  if (n === 0) return "không";
  const th = Math.floor(n / 1000);
  const rest = n % 1000;
  const out = th ? [D[th], "nghìn"] : [];
  if (rest) {
    const h = Math.floor(rest / 100);
    if (h || th) out.push(D[h], "trăm");
    out.push(...tens(rest % 100, h > 0 || th > 0));
  }
  return out.join(" ");
}

/**
 * A number read aloud from its digits, at most three after the comma. When only the last digit is not
 * zero the zeros are read one by one (0,005: không phẩy không không năm); otherwise the decimal part
 * is read as a group (0,405: bốn trăm linh năm; 0,035: không trăm ba mươi lăm).
 */
export function read(shown) {
  const [int, frac = ""] = shown.split(",");
  const head = readInt(Number(int));
  if (!frac) return head;
  let part;
  if (/^0*\d$/.test(frac)) part = [...frac].map(c => D[c]);
  else if (frac.length === 2) part = tens(Number(frac), false);
  else part = [D[frac[0]], "trăm", ...tens(Number(frac.slice(1)), true)];
  return `${head} phẩy ${part.join(" ")}`;
}
export const words = (v, places) => read(text(v, places));
/** Digit by digit: "2 đơn vị, 3 phần mười, 4 phần trăm". Zeros are left out unless all are. */
export function byPlace(v) {
  const d = digits(v);
  const out = PLACES.filter(p => d[p.key]).map(p => `${d[p.key]} ${p.name}`);
  return out.join(", ") || "0 đơn vị";
}

// ---------- the rounds ----------

export const RACERS = ["Ốc Tí", "Ốc Na"];
export const PIECES = { d: { name: "khúc", unit: 100, text: "0,1 m" }, c: { name: "mẩu", unit: 10, text: "0,01 m" } };

/** A pick: value, text, and for a wrong one the reason, told when the truth has been seen. */
const pick = (value, label, why = "") => ({ value, text: label, why, right: !why });

const DATA = {
  cut: [
    {
      ask: ["Que tre dài 1 m. Kiến cưa thành 10 khúc bằng nhau.", "Đoán xem: mỗi khúc dài mấy mét?"],
      do: "Kéo chú kiến dọc que tre. Qua mỗi vạch đỏ là cưa một nhát.",
      done: ["Mỗi khúc là một phần mười mét, viết là 0,1 m.", "Đó chính là 1 dm. 10 khúc ghép lại vừa đúng 1 m."],
      picks: [pick("10", "10 m", "10 m thì dài hơn cả que lúc đầu."), pick("0,1", "0,1 m"), pick("0,01", "0,01 m", "0,01 m bé hơn nữa: phải cưa 1 m thành 100 phần.")],
      sum: ["1 m : 10 = ?", "{1/10} m = 0,1 m"], unit: "khúc", size: 100, name: "không phẩy một",
    },
    {
      ask: ["Lấy một khúc 0,1 m, lại cưa thành 10 mẩu bằng nhau.", "Khúc nào cũng cưa như thế thì cả que được mấy mẩu?"],
      do: "Kính lúp soi khúc ấy to gấp 10. Em kéo kiến cưa tiếp nhé.",
      done: ["10 khúc, mỗi khúc 10 mẩu: tất cả 100 mẩu.", "Một mẩu là một phần trăm mét: 0,01 m, tức là 1 cm."],
      picks: [pick("20", "20 mẩu", "Không phải 10 + 10. Có 10 khúc, khúc nào cũng được 10 mẩu."), pick("1000", "1\u00a0000 mẩu", "Muốn có 1\u00a0000 mảnh thì phải cưa thêm một lần nữa."), pick("100", "100 mẩu")],
      sum: ["0,1 m : 10 = ?", "{1/100} m = 0,01 m"], unit: "mẩu", size: 10, name: "không phẩy không một",
    },
    {
      ask: ["Cưa tiếp một mẩu 0,01 m thành 10 lát mỏng.", "Đoán xem: mỗi lát dài mấy mét?"],
      do: "Soi to thêm 10 lần nữa. Kéo kiến cưa lần cuối nào!",
      done: ["Mỗi lát là một phần nghìn mét, viết là 0,001 m.", "1 → 0,1 → 0,01 → 0,001: mỗi bước sang phải lại bé đi 10 lần."],
      picks: [pick("0,001", "0,001 m"), pick("0,1", "0,1 m", "0,1 m là cả khúc lúc nãy, dài gấp 100 lần một lát."), pick("0,010", "0,010 m", "0,010 m vẫn là 0,01 m: bằng cả mẩu khi chưa cưa.")],
      sum: ["0,01 m : 10 = ?", "{1/1\u00a0000} m = 0,001 m"], unit: "lát", size: 1, name: "không phẩy không không một",
    },
  ],
  zoom: [
    {
      head: "", want: "45", start: 2,
      ask: ["Giữa 0,4 và 0,5 có số nào không?", "Đoán trước rồi mình lấy kính lúp ra soi."],
      gap: "0,4 … ? … 0,5",
      done: ["0,45 nằm giữa 0,4 và 0,5.", "Kính mở ra 9 số ở giữa, từ 0,41 đến 0,49. Soi nữa lại có thêm!"],
      picks: [pick("none", "Không có số nào", "Có chứ: kính vừa mở ra 9 số, từ 0,41 đến 0,49."), pick("one", "Có đúng 1 số", "Không chỉ có 0,45: còn 0,41; 0,42; … và nhiều số nữa."), pick("many", "Có rất nhiều số")],
    },
    {
      head: "", want: "07", start: 7,
      ask: ["Nhà Ốc Na mang số 0,07. Nhà ấy gần số nào nhất?", "Đoán trước rồi đi tìm nhà."],
      gap: "0,07",
      done: ["0,07 chỉ là 7 phần trăm, nằm giữa 0 và 0,1.", "Còn 0,7 là 7 phần mười, xa gấp 10 lần."],
      picks: [pick("7", "Gần 0,7", "0,7 là 7 phần mười. 0,07 chỉ là 7 phần trăm, ở sát số 0."), pick("0", "Gần 0"), pick("1", "Gần 1", "1 là 100 phần trăm, mà 0,07 chỉ có 7 phần trăm.")],
    },
    {
      head: "4", want: "453", start: 8,
      ask: ["Giữa 0,45 và 0,46 còn số nào nữa không?", "Hai số này đứng sát nhau rồi đấy!"],
      gap: "0,45 … ? … 0,46",
      done: ["0,453 nằm giữa 0,45 và 0,46!", "Bấm Soi nữa xem đã hết số chưa."],
      picks: [pick("none", "Hết rồi", "Vẫn còn! Kính lại mở ra 10 bước nhỏ, mỗi bước 0,001."), pick("many", "Vẫn còn")],
    },
  ],
  race: [
    {
      goal: [500, 450],
      done: "So hàng phần mười trước: 5 > 4 là biết ngay.",
      picks: [pick("a", "Ốc Tí"), pick("b", "Ốc Na", "45 lớn hơn 5, nhưng 45 mẩu bé vẫn ngắn hơn 5 khúc dài."), pick("same", "Bằng nhau", "5 khúc là 50 mẩu, còn 0,45 chỉ có 45 mẩu.")],
    },
    {
      goal: [300, 380],
      done: "Hàng phần mười bằng nhau: 3 = 3. So tiếp hàng phần trăm: 0 < 8.",
      picks: [pick("a", "Ốc Tí", "Ít chữ số hơn chưa chắc đã lớn hơn: 0,3 là 0,30, kém 0,38."), pick("b", "Ốc Na"), pick("same", "Bằng nhau", "Hàng phần mười bằng nhau, nhưng 0,38 còn thêm 8 phần trăm.")],
    },
    {
      goal: [90, 100],
      done: "So hàng phần mười trước: 0 < 1. Chín mẩu vẫn ngắn hơn một khúc.",
      picks: [pick("a", "Ốc Tí", "9 lớn hơn 1, nhưng đó là 9 mẩu. Một khúc bằng tận 10 mẩu."), pick("same", "Bằng nhau", "Suýt bằng: một khúc là 10 mẩu, hơn 9 mẩu đúng 1 mẩu."), pick("b", "Ốc Na")],
    },
  ],
  ten: [
    {
      start: { u: 0, d: 0, c: 9 }, add: 1, unit: "c",
      ask: ["Sân nhà ốc đã lát 0,09. Giờ lát thêm 0,01.", "Đoán xem: 0,09 + 0,01 bằng bao nhiêu?"],
      done: ["0,09 + 0,01 = 0,1.", "10 ô 0,01 ghép lại vừa đúng 1 thanh 0,1."],
      picks: [pick("0,010", "0,010", "0,010 chính là 0,01: bé hơn cả 0,09 lúc đầu."), pick("0,1", "0,1"), pick("0,9", "0,9", "0,9 là 9 thanh, mà ở đây chỉ được 1 thanh.")],
    },
    {
      start: { u: 0, d: 9, c: 0 }, add: 1, unit: "d",
      ask: ["Sân đã lát 0,9. Giờ lát thêm 0,1.", "Đoán xem: 0,9 + 0,1 bằng bao nhiêu?"],
      done: ["0,9 + 0,1 = 1.", "10 thanh 0,1 ghép thành 1 tấm, nhảy qua dấu phẩy sang hàng đơn vị."],
      picks: [pick("0,10", "0,10", "0,10 = 0,1: chỉ là 1 thanh, mà ta có những 10 thanh."), pick("0,91", "0,91", "0,91 là lát thêm 0,01. Ở đây thêm hẳn 0,1."), pick("1", "1")],
    },
    {
      start: { u: 0, d: 9, c: 5 }, add: 5, unit: "c",
      ask: ["Sân đã lát 0,95. Giờ lát thêm 0,05.", "Đoán xem: 0,95 + 0,05 bằng bao nhiêu?"],
      done: ["0,95 + 0,05 = 1.", "Đủ 10 ô thì đổi 1 thanh, đủ 10 thanh lại đổi 1 tấm."],
      picks: [pick("1", "1"), pick("0,100", "0,100", "0,100 = 0,1: bé hơn cả 0,95 lúc đầu."), pick("1,45", "1,45", "1,45 là lát thêm 0,5. Ở đây chỉ thêm 0,05.")],
    },
  ],
  zero: [
    {
      from: "5", to: "50",
      ask: ["Ốc đứng ở 0,5. Viết thêm số 0 vào cuối, thành 0,50.", "Đoán xem ốc sẽ thế nào?"],
      do: "Kéo thẻ 0 vào cuối số, sau chữ số 5.",
      done: ["0,50 = 0,5. Ốc đứng yên!", "5 khúc 0,1 m dài đúng bằng 50 mẩu 0,01 m."],
      picks: [pick("far", "Đi xa gấp 10", "50 nghe lớn hơn 5, nhưng đó là 50 mẩu bé, bằng đúng 5 khúc."), pick("stay", "Đứng yên"), pick("back", "Lùi lại", "Chữ số 5 vẫn ở hàng phần mười nên ốc không lùi.")],
    },
    {
      from: "5", to: "05",
      ask: ["Lần này chèn số 0 ngay sau dấu phẩy, thành 0,05.", "Đoán xem ốc sẽ thế nào?"],
      do: "Kéo thẻ 0 vào ngay sau dấu phẩy.",
      done: ["0,05 bé hơn 0,5 mười lần. Ốc phải lùi lại!", "Số 0 đẩy chữ số 5 từ hàng phần mười sang hàng phần trăm."],
      picks: [pick("stay", "Đứng yên", "Chữ số 5 đã bị đẩy sang hàng phần trăm, nên ốc phải lùi."), pick("far", "Đi xa gấp 10", "Chữ số 5 sang phải một hàng thì bé đi 10 lần, không lớn lên."), pick("back", "Lùi lại")],
    },
    {
      from: "060", to: "06",
      ask: ["Số 0,060 có ba chữ số 0.", "Bỏ số 0 nào thì ốc vẫn đứng yên?"],
      do: "Kéo một thẻ 0 ra ngoài để thử.",
      done: ["0,060 = 0,06. Ốc đứng yên!", "Bỏ số 0 ở tận cùng phần thập phân thì số không đổi."],
      picks: [pick("whole", "Số 0 trước dấu phẩy", "Phần nguyên phải có chữ số, nên số 0 ấy phải ở lại."), pick("last", "Số 0 cuối cùng"), pick("mid", "Số 0 ngay sau dấu phẩy", "Bỏ số 0 ấy thì chữ số 6 sang hàng phần mười, lớn gấp 10.")],
    },
  ],
  comma: [
    {
      digits: "0135", at: 3, to: 2, thing: "girl", who: "bé Mi", how: "cao",
      ask: ["Sổ ghi: bé Mi cao 13,5 m. Lạ quá!", "Cao 13,5 m thì bằng cái gì?"],
      like: ["chỉ bằng cây bút chì", "", "bằng ngôi nhà 4 tầng", "bằng tòa nhà 40 tầng"],
      picks: [pick("door", "Cái cửa", "Cái cửa chỉ cao 2 m thôi."), pick("house", "Nhà 4 tầng"), pick("pencil", "Cây bút chì", "Bút chì dài chưa tới 0,2 m.")],
    },
    {
      digits: "0175", at: 1, to: 2, thing: "flower", who: "hoa hướng dương", how: "cao",
      ask: ["Sổ ghi: hoa hướng dương cao 0,175 m.", "Cao 0,175 m thì bằng cái gì?"],
      like: ["chỉ bằng cây bút chì", "", "bằng ngôi nhà 5 tầng", "bằng tòa nhà 50 tầng"],
      picks: [pick("pencil", "Cây bút chì"), pick("door", "Cái cửa", "Cái cửa cao 2 m, hơn gấp 10 lần 0,175 m."), pick("house", "Nhà 4 tầng", "Nhà 4 tầng cao hơn 10 m.")],
    },
    {
      digits: "0035", at: 2, to: 1, thing: "snail", who: "Ốc Tí", how: "dài",
      ask: ["Sổ ghi: Ốc Tí dài 0,35 m.", "Dài 0,35 m thì bằng cái gì?"],
      like: ["", "bằng con mèo", "bằng chiếc ô tô", "bằng ba chiếc xe buýt nối nhau"],
      picks: [pick("bean", "Hạt đậu", "Hạt đậu chỉ dài chừng 0,01 m."), pick("car", "Chiếc ô tô", "Ô tô dài chừng 4 m."), pick("cat", "Con mèo")],
    },
  ],
};

export const ROUNDS = { ...Object.fromEntries(JOBS.map(j => [j, DATA[j].length])), free: 1 };
export const roundOf = s => (s.mode === "free" ? null : DATA[s.mode][s.round - 1]);

// ---------- state ----------

export const initialState = () => ({
  mode: "cut",
  round: 1,
  step: "guess", // "guess" | "act" | "done"
  guess: "",
  told: "", // what the last try showed; "" is nothing
  cuts: 0,
  at: 0, // the step the magnifying glass is on, 0..9
  open: false, // is the glass showing the next line?
  flag: 0, // tick of that line, 0..10
  deep: 0, // how many more places were opened after 0,453
  laid: [0, 0, 0, 0], // tenths and hundredths on Tí's lane, then on Na's
  lane: 0,
  u: 0, d: 0, c: 0, left: 0, // slabs, bars and tiles on the trays; pieces still to be laid
  cards: "5", // the digits after the comma on the cards
  comma: 1, // how many digits stand before the comma
  v: 2345, // the number of the free part, in thousandths
  place: 100, // rounding unit in thousandths
  lamps: "000000",
  shell: "swirl",
  time: "morning",
});

/** Open a round afresh. */
export function open(s, mode, n = 1) {
  s.mode = MODES.includes(mode) ? mode : "cut";
  s.round = whole(n, 1, ROUNDS[s.mode]);
  const fresh = initialState();
  for (const key of ["guess", "told", "cuts", "at", "open", "flag", "deep", "laid", "lane", "u", "d", "c", "left", "cards", "comma"]) s[key] = fresh[key];
  s.step = s.mode === "free" ? "act" : "guess";
  const r = roundOf(s);
  if (s.mode === "zoom") s.at = r.start;
  if (s.mode === "ten") Object.assign(s, r.start, { left: r.add });
  if (s.mode === "zero") s.cards = r.from;
  if (s.mode === "comma") s.comma = r.at;
}

/** After the panel changed the number or the rounding place: look at it afresh. */
export function setFree(s) {
  s.v = whole(s.v, 0, MAX);
  if (!ROUND_TO.includes(s.place)) s.place = 100;
  if (s.mode === "free") Object.assign(s, { step: "act", guess: "", told: "" });
}

// ---------- what the scene shows, as numbers ----------

/** The flag's number, as a whole number of 10^-n parts of one. */
export const flagAt = s => {
  const r = roundOf(s);
  return { k: (Number(r.head || 0) * 10 + s.at) * 10 + s.flag, n: r.head.length + 2 };
};
export const flagText = s => { const { k, n } = flagAt(s); return deepText(k, n); };
/** The digits found so far when the zoom goes on for ever. */
export const deepDigits = s => roundOf(s).want + (s.round === 3 ? DEEP.slice(0, s.deep) : "");

/** Length laid on a lane, in thousandths of a metre. */
export const laneValue = (s, i) => s.laid[2 * i] * 100 + s.laid[2 * i + 1] * 10;
export const trayValue = s => valueOf({ u: s.u, d: s.d, c: s.c });
export const cardsText = s => `0,${s.cards}`;
export const cardsValue = s => Number(s.cards.padEnd(3, "0"));
/** The number on the notebook, in thousandths, with its comma after `p` digits. */
export const commaValue = (s, p = s.comma) => Number(roundOf(s).digits) * 10 ** (p - 1);
export const commaText = (s, p = s.comma) => text(commaValue(s, p));

/** The two mushrooms the snail stands between. */
export const shelters = s => { const lo = Math.floor(s.v / s.place) * s.place; return { lo, hi: lo + s.place, home: s.v % s.place === 0 }; };
const roundText = (v, s) => text(v, placesFor(s.place));

// ---------- guesses ----------

export function picks(s) {
  if (s.step !== "guess") return [];
  if (s.mode === "free") { const { lo, hi } = shelters(s); return [{ value: "lo", text: `Nấm ${roundText(lo, s)}` }, { value: "hi", text: `Nấm ${roundText(hi, s)}` }]; }
  return roundOf(s).picks.map(({ value, text: t }) => ({ value, text: t }));
}
const chosen = s => (s.mode === "free" ? null : roundOf(s).picks.find(o => o.value === s.guess));
export function guessRight(s) {
  if (!s.guess) return null;
  if (s.mode === "free") return (s.guess === "hi") === round(s.v, s.place) > shelters(s).lo;
  return chosen(s).right;
}
export function guessText(s) {
  if (!s.guess) return "";
  if (s.mode === "free") return `Nấm ${roundText(shelters(s)[s.guess], s)}`;
  return chosen(s).text;
}
/** Has the picture already shown whether the guess was right? */
export const judged = s => s.step === "done" || (s.mode === "comma" && s.step === "act");

// ---------- the buttons of the moment ----------

/**
 * { id, text, main?, off?, quiet?, group? }. Scene and panel share this list; a quiet one is only in
 * the panel, because the scene has the thing itself to touch.
 */
export function moves(s) {
  const out = picks(s).map(o => ({ id: `pick:${o.value}`, text: o.text }));
  if (s.mode === "free") {
    if (s.step === "act") {
      out.push({ id: "rain", text: "Mưa rồi, về nấm!", main: true }, { id: "random", text: "Số khác" });
      for (const p of PLACES) {
        out.push({ id: `sub:${p.unit}`, text: `Bớt ${text(p.unit)}`, quiet: true, off: s.v < p.unit, group: `Hàng ${p.name}` });
        out.push({ id: `add:${p.unit}`, text: `Thêm ${text(p.unit)}`, quiet: true, off: s.v + p.unit > MAX, group: `Hàng ${p.name}` });
      }
    } else if (s.step === "done") out.push({ id: "dry", text: "Hết mưa rồi", main: true }, { id: "random", text: "Số khác" });
    return out;
  }
  if (s.step === "done") {
    if (s.mode === "zoom" && s.round === 3 && s.deep < DEEP.length) out.push({ id: "deeper", text: "Soi nữa" });
    out.push({ id: "again", text: "Làm lại", quiet: true });
    out.push({ id: "next", text: s.round < ROUNDS[s.mode] ? "Câu tiếp" : "Việc tiếp theo", main: true });
  }
  if (s.step !== "act") return out;
  if (s.mode === "cut") out.push({ id: "cut", text: "Cưa 1 nhát" }, { id: "cuts:9", text: "Cưa hết các vạch", main: true });
  if (s.mode === "zoom") {
    if (s.open) {
      out.push({ id: "flag-", text: "◀ Cờ", off: s.flag < 1 }, { id: "check", text: "Cắm cờ ở đây", main: true }, { id: "flag+", text: "Cờ ▶", off: s.flag > 9 });
      out.push({ id: "lens-", text: "Kính sang trái", quiet: true, off: s.at < 1 }, { id: "lens+", text: "Kính sang phải", quiet: true, off: s.at > 8 });
    } else out.push({ id: "lens-", text: "◀ Kính", off: s.at < 1 }, { id: "look", text: "Soi chỗ này", main: true }, { id: "lens+", text: "Kính ▶", off: s.at > 8 });
  }
  if (s.mode === "race") {
    out.push({ id: "send", text: "Thả ốc!", main: true, off: !s.laid.some(Boolean) });
    RACERS.forEach((name, i) => {
      for (const k of ["d", "c"]) {
        out.push({ id: `lay:${i}:${k}`, text: `Thêm ${PIECES[k].text}`, quiet: true, off: laneValue(s, i) + PIECES[k].unit > LANE || (k === "c" && s.laid[2 * i + 1] >= 10), group: `Đường của ${name}` });
        out.push({ id: `lift:${i}:${k}`, text: `Bớt ${PIECES[k].text}`, quiet: true, off: s.laid[2 * i + (k === "c" ? 1 : 0)] < 1, group: `Đường của ${name}` });
      }
    });
  }
  if (s.mode === "ten") {
    const { unit } = roundOf(s);
    if (s.c === 10) out.push({ id: "trade:c", text: "Đổi 10 ô lấy 1 thanh", main: true });
    else if (s.d === 10) out.push({ id: "trade:d", text: "Đổi 10 thanh lấy 1 tấm", main: true });
    else out.push({ id: "put", text: unit === "c" ? "Lát 1 ô 0,01" : "Lát 1 thanh 0,1", main: true, off: s.left < 1 });
  }
  if (s.mode === "zero") {
    const r = roundOf(s);
    if (s.cards !== r.from) out.push({ id: "undo", text: "Trả thẻ về chỗ cũ", main: true });
    else if (s.round < 3) for (let k = 0; k <= s.cards.length; k++) out.push({ id: `ins:${k}`, text: k ? "Thẻ 0 vào cuối" : "Thẻ 0 vào sau dấu phẩy", quiet: true });
    else out.push({ id: "del:whole", text: "Bỏ số 0 trước dấu phẩy", quiet: true }, { id: "del:0", text: "Bỏ số 0 sau dấu phẩy", quiet: true }, { id: "del:2", text: "Bỏ số 0 cuối cùng", quiet: true });
  }
  if (s.mode === "comma") out.push({ id: "comma-", text: "◀ Dấu phẩy", off: s.comma < 2 }, { id: "check", text: "Đúng cỡ rồi!", main: true }, { id: "comma+", text: "Dấu phẩy ▶", off: s.comma > 3 });
  return out;
}

// ---------- doing things ----------

const jobNo = s => MODES.indexOf(s.mode) + 1;
const metres = v => v / ONE;

function complete(s, out) {
  s.step = "done";
  s.told = "";
  const right = guessRight(s);
  out.push({ name: "round-done", data: { job: jobNo(s), round: s.round, guessRight: Number(!!right) } });
  const i = JOBS.indexOf(s.mode);
  if (s.round === ROUNDS[s.mode] && s.lamps[i] === "0") {
    s.lamps = s.lamps.slice(0, i) + "1" + s.lamps.slice(i + 1);
    out.push({ name: "job-done", data: { job: i + 1 } });
  }
  return out;
}

/** One action. Returns what happened: [{ name, data }], [] when it was not possible. */
export function act(s, id) {
  const [verb, arg = "", more = ""] = id.split(":");
  const opened = () => [{ name: "job-opened", data: { job: jobNo(s), round: s.round } }];
  if (verb === "mode") { if (!MODES.includes(arg)) return []; open(s, arg); return opened(); }

  // places the scene can reach at once, where the panel has a step to the left or to the right
  if (s.step === "act" && s.mode === "cut" && verb === "cuts") {
    const n = whole(Number(arg), 0, 9);
    if (n <= s.cuts) return [];
    s.cuts = n;
    const out = [{ name: "cut-made", data: { cuts: n, pieces: n + 1 } }];
    return n === 9 ? complete(s, out) : out;
  }
  if (s.step === "act" && s.mode === "zoom" && verb === "look") {
    if (arg) s.at = whole(Number(arg), 0, 9);
    s.open = true;
    s.told = "";
    const n = roundOf(s).head.length + 1;
    const from = Number(roundOf(s).head || 0) * 10 + s.at;
    return [{ name: "lens-moved", data: { from: num(deepText(from, n)), to: num(deepText(from + 1, n)) } }];
  }
  if (s.step === "act" && s.mode === "zoom" && verb === "flag") {
    const k = whole(Number(arg), 0, 10);
    if (!s.open || k === s.flag) return [];
    s.flag = k; s.told = "";
    return [{ name: "flag-moved", data: { tick: k } }];
  }
  if (s.step === "act" && s.mode === "comma" && verb === "comma") {
    const p = whole(Number(arg), 1, 4);
    if (p === s.comma) return [];
    s.told = p < s.comma ? "left" : "right";
    if (Math.abs(p - s.comma) > 1) s.told += "s";
    s.comma = p;
    return [{ name: "comma-moved", data: { value: metres(commaValue(s)) } }];
  }

  const move = moves(s).find(m => m.id === id);
  if (!move || move.off) return [];
  const r = roundOf(s);
  switch (verb) {
    case "next":
      if (s.round < ROUNDS[s.mode]) open(s, s.mode, s.round + 1);
      else open(s, MODES[MODES.indexOf(s.mode) + 1]);
      return opened();
    case "again": open(s, s.mode, s.round); return opened();
    case "pick": {
      s.guess = arg;
      s.step = s.mode === "free" ? "done" : "act";
      const out = [{ name: "guess-made", data: { job: jobNo(s), round: s.round, guess: move.text } }];
      if (s.mode === "free") out.push({ name: "rounded", data: { value: metres(s.v), place: metres(s.place), rounded: metres(round(s.v, s.place)), right: Number(guessRight(s)) } });
      return out;
    }
    case "cut": return act(s, `cuts:${s.cuts + 1}`);
    case "lens-": case "lens+": {
      const at = s.at + (verb === "lens+" ? 1 : -1);
      if (s.open) return act(s, `look:${at}`);
      s.at = at;
      return [{ name: "lens-moved", data: { from: num(deepText(Number(r.head || 0) * 10 + at, r.head.length + 1)), to: num(deepText(Number(r.head || 0) * 10 + at + 1, r.head.length + 1)) } }];
    }
    case "flag-": return act(s, `flag:${s.flag - 1}`);
    case "flag+": return act(s, `flag:${s.flag + 1}`);
    case "deeper": s.deep += 1; return [{ name: "zoomed-on", data: { places: 3 + s.deep } }];
    case "lay": case "lift": {
      const i = Number(arg);
      s.laid = s.laid.map((k, j) => k + (j === 2 * i + (more === "c" ? 1 : 0) ? (verb === "lay" ? 1 : -1) : 0));
      s.lane = i; s.told = "";
      return [{ name: "stick-laid", data: { lane: i + 1, tenths: s.laid[2 * i], hundredths: s.laid[2 * i + 1] } }];
    }
    case "send": {
      const wrong = [0, 1].filter(i => laneValue(s, i) !== r.goal[i]);
      const out = [{ name: "snails-sent", data: { first: metres(laneValue(s, 0)), second: metres(laneValue(s, 1)), right: Number(!wrong.length) } }];
      if (!wrong.length) return complete(s, out);
      s.told = `lane${wrong[0]}`; s.lane = wrong[0];
      return out;
    }
    case "put": {
      s[r.unit] += 1; s.left -= 1;
      return [{ name: "tile-laid", data: { size: r.unit === "c" ? 0.01 : 0.1, value: metres(trayValue(s)) } }];
    }
    case "trade": {
      const up = arg === "c" ? "d" : "u";
      s[arg] -= 10; s[up] += 1;
      const out = [{ name: "ten-traded", data: { into: up === "d" ? 0.1 : 1, value: metres(trayValue(s)) } }];
      return !s.left && s.d < 10 && s.c < 10 ? complete(s, out) : out;
    }
    case "ins": case "del": {
      if (arg === "whole") { s.told = "whole"; return [{ name: "card-moved", data: { value: metres(cardsValue(s)) } }]; }
      const k = Number(arg);
      s.cards = verb === "ins" ? s.cards.slice(0, k) + "0" + s.cards.slice(k) : s.cards.slice(0, k) + s.cards.slice(k + 1);
      s.told = "";
      const out = [{ name: "card-moved", data: { value: metres(cardsValue(s)) } }];
      return s.cards === r.to ? complete(s, out) : out;
    }
    case "undo": s.cards = r.from; s.told = ""; return [{ name: "card-moved", data: { value: metres(cardsValue(s)) } }];
    case "comma-": return act(s, `comma:${s.comma - 1}`);
    case "comma+": return act(s, `comma:${s.comma + 1}`);
    case "check": {
      if (s.mode === "zoom") {
        const right = flagText(s) === `0,${r.want}`;
        const out = [{ name: "flag-checked", data: { value: num(flagText(s)), target: num(`0,${r.want}`), right: Number(right) } }];
        if (right) return complete(s, out);
        s.told = "flag";
        return out;
      }
      const right = s.comma === r.to;
      const out = [{ name: "size-checked", data: { value: metres(commaValue(s)), right: Number(right) } }];
      if (right) return complete(s, out);
      s.told = "size";
      return out;
    }
    case "rain": {
      const { home } = shelters(s);
      Object.assign(s, { step: home ? "done" : "guess", guess: "", told: home ? "home" : "" });
      return [{ name: "rain-started", data: { value: metres(s.v), place: metres(s.place) } }];
    }
    case "dry": setFree(s); return [{ name: "rain-stopped", data: { value: metres(s.v) } }];
    case "add": case "sub": s.v += (verb === "add" ? 1 : -1) * Number(arg); return [{ name: "number-changed", data: { value: metres(s.v) } }];
    case "random": {
      let v = s.v;
      while (v === s.v) v = Math.floor(Math.random() * (MAX + 1));
      s.v = v; setFree(s);
      return [{ name: "number-changed", data: { value: metres(s.v) } }];
    }
  }
  return [];
}

// ---------- words on screen ----------

const count = (d, c) => [d && `${d} khúc 0,1 m`, c && `${c} mẩu 0,01 m`].filter(Boolean).join(" và ") || "chưa có que nào";
const parts = v => { const { d, c } = digits(v); return [d && `${d} phần mười`, c && `${c} phần trăm`].filter(Boolean).join(" và "); };

/** What Sâu Đo says: { say, sub, mood }. mood is "ask" | "tell" | "ok" | "no". */
export function talk(s) {
  const r = roundOf(s);
  const say = (a, b = "", mood = "tell") => ({ say: a, sub: b, mood });
  const why = chosen(s)?.why ?? "";
  if (s.mode === "free") {
    const { lo, hi } = shelters(s);
    const shown = text(s.v);
    if (s.step === "guess") return say(`Mưa! Ốc đang ở ${shown}. Làm tròn thì chạy về nấm nào?`, `Các cây nấm mọc ở ${roundName(s.place)}.`, "ask");
    if (s.step === "done") {
      if (!s.guess) return say(`Ốc đang ở ngay dưới nấm ${roundText(s.v, s)}, khỏi phải chạy.`, `Số ${shown} đã tròn đến ${roundName(s.place)}.`, "ok");
      const to = round(s.v, s.place);
      const half = (s.v - lo) * 2 === s.place;
      const reason = half ? "Ốc ở chính giữa. Ta quy ước: gặp số 5 thì làm tròn lên." : `Cách nấm ${roundText(lo, s)} là ${text(s.v - lo)}, cách nấm ${roundText(hi, s)} là ${text(hi - s.v)}.`;
      return say(`${shown} làm tròn đến ${roundName(s.place)} là ${roundText(to, s)}.`, reason, guessRight(s) ? "ok" : "no");
    }
    return say(`Đọc là: ${words(s.v)}.`, `Gồm ${byPlace(s.v)}. Chạm bánh xe số để đổi.`);
  }
  if (s.step === "guess") return s.mode === "race"
    ? say(`Ốc Tí bò được ${text(r.goal[0])} m, Ốc Na bò được ${text(r.goal[1])} m.`, "Đoán xem: ai bò xa hơn?", "ask")
    : say(r.ask[0], r.ask[1], "ask");
  if (s.mode === "cut") {
    if (s.step === "done") return say(r.done[0], why || r.done[1], "ok");
    return say(r.do, s.cuts ? `Đã cưa ${s.cuts} nhát, được ${s.cuts + 1} mảnh.` : "Các vạch chia que thành 10 phần bằng nhau.");
  }
  if (s.mode === "zoom") {
    const want = `0,${r.want}`;
    if (s.step === "done") {
      if (s.deep) {
        const t = deepDigits(s);
        const near = Number(t.slice(0, -1));
        const between = `Giữa ${deepText(near, t.length - 1)} và ${deepText(near + 1, t.length - 1)} lại có 0,${t}.`;
        return say(between, s.deep < DEEP.length ? "Vì thế số thập phân không có số liền sau. Soi nữa không?" : "Hình dừng ở đây cho đỡ mỏi mắt, còn số thì không bao giờ hết.", "ok");
      }
      return say(r.done[0], why || r.done[1], "ok");
    }
    if (s.told === "flag") {
      const { d, c, m } = digits(Number(r.want.padEnd(3, "0")));
      const need = r.want.length === 3 ? `${d} phần mười, ${c} phần trăm, ${m} phần nghìn` : `${d} phần mười, ${c} phần trăm`;
      return say(`Cờ đang ở số ${flagText(s)}, chưa phải ${want}.`, `${want} là ${need}. ${wrongGap(s) ? "Dời kính lúp sang chỗ khác nhé." : "Dời cờ một chút nhé."}`, "no");
    }
    if (!s.open) return say(`Tìm nhà số ${want}. Kéo kính lúp đến chỗ cần soi.`, s.round === 3 ? "Que này đã được soi to 10 lần rồi." : "Kính soi một khoảng, từ vạch này đến vạch kế tiếp.");
    return say(`Kính mở ra 10 bước nhỏ. Kéo cờ đến số ${want}.`, `Mỗi bước nhỏ là ${r.want.length === 3 ? "0,001" : "0,01"}. Sai chỗ thì dời kính.`);
  }
  if (s.mode === "race") {
    const [a, b] = r.goal;
    if (s.step === "done") return say(`${text(a)} m ${SIGN[compare(a, b)]} ${text(b)} m: ${RACERS[a > b ? 0 : 1]} bò xa hơn!`, why || r.done, "ok");
    if (/^lane/.test(s.told)) {
      const i = Number(s.told[4]);
      const goal = r.goal[i];
      return say(`Đường của ${RACERS[i]} mới dài ${text(laneValue(s, i))} m, phải là ${text(goal)} m.`, `Em xếp ${count(s.laid[2 * i], s.laid[2 * i + 1])}. ${text(goal)} là ${parts(goal)}.`, "no");
    }
    return say(`Xếp que cho đúng: Tí ${text(a)} m, Na ${text(b)} m. Rồi thả ốc.`, "Khúc dài 0,1 m, mẩu ngắn 0,01 m. Kéo vào đường đua.");
  }
  if (s.mode === "ten") {
    if (s.step === "done") return say(r.done[0], why || r.done[1], "ok");
    if (s.c === 10) return say("Hàng phần trăm đủ 10 ô rồi! Kéo cột ấy sang hàng phần mười.", "Mỗi hàng chỉ viết được một chữ số từ 0 đến 9, nên phải đổi.");
    if (s.d === 10) return say("Hàng phần mười đủ 10 thanh rồi! Kéo cả sang hàng đơn vị.", "10 thanh ghép lại vừa khít 1 tấm.");
    return s.left === r.add ? say(r.unit === "c" ? "Kéo ô 0,01 vào hàng phần trăm." : "Kéo thanh 0,1 vào hàng phần mười.", `Còn ${s.left} ${r.unit === "c" ? "ô" : "thanh"} phải lát thêm.`) : say(`Lát tiếp nhé, còn ${s.left} ô nữa.`, `Sân đang là ${text(trayValue(s), 2)}.`);
  }
  if (s.mode === "zero") {
    if (s.step === "done") return say(r.done[0], why || r.done[1], "ok");
    if (s.told === "whole") return say("Không viết ,060 được: phần nguyên phải có chữ số.", "Thử bỏ một số 0 khác nhé.", "no");
    if (s.cards !== r.from) {
      const now = cardsText(s);
      if (s.round === 3) return say(`Thành ${now}: ốc vọt đi xa gấp 10!`, "Số 0 ấy giữ chỗ cho hàng phần mười. Trả thẻ về rồi thử số 0 khác.", "no");
      return say(`Thẻ đang ở chỗ khác: em viết thành ${now}.`, `Ta cần ${text(cardsValue({ cards: r.to }), r.to.length)}. Trả thẻ về rồi thử lại.`, "no");
    }
    return say(r.do, `Ốc đang đứng ở ${cardsText(s)} m.`);
  }
  // the comma
  const now = commaText(s);
  if (s.step === "done") return say(`Đúng cỡ rồi: ${r.who} ${r.how} ${now} m.`, s.round === 3 ? "0,035 m là 3,5 cm. Chữ số 3 nằm ở hàng phần trăm của mét." : "Dấu phẩy chỉ cho biết đâu là hàng đơn vị. Đặt lệch một chữ số là sai 10 lần!", "ok");
  const like = r.like[s.comma - 1];
  if (s.told === "size") return say(`${r.who[0].toUpperCase()}${r.who.slice(1)} ${r.how} ${now} m thì ${like} đấy!`, s.comma > r.to ? "To quá: dời dấu phẩy sang trái." : "Bé quá: dời dấu phẩy sang phải.", "no");
  if (/^(left|right)/.test(s.told)) {
    const left = s.told.startsWith("left");
    return say(`Giờ là ${now} m. Trông đã hợp lí chưa?`, s.told.endsWith("s") ? `Dấu phẩy sang ${left ? "trái" : "phải"} mấy chữ số là số ${left ? "bé đi" : "lớn lên"} bấy nhiêu lần 10.` : `Dấu phẩy sang ${left ? "trái" : "phải"} một chữ số: số ${left ? "bé đi" : "lớn lên"} 10 lần.`);
  }
  return say(`${now} m thì ${like} mất rồi! Kéo dấu phẩy về đúng chỗ.`, why || "Đoán giỏi lắm! Dấu phẩy đi lạc nên số bị sai.");
}
/** Is the glass over the wrong step of the line? (a flag at the very end of a gap already belongs to the next) */
export const wrongGap = s => String(s.at) !== roundOf(s).want.at(-2);

/**
 * The tag with the number: { title, big, note }. {1/10} is a fraction. Before the guess, and until the
 * learner has done the work, the answer stays a question mark.
 */
export function board(s) {
  const r = roundOf(s);
  const done = s.step === "done";
  const aloud = t => `đọc: ${read(t)}`;
  if (s.mode === "free") {
    const t = text(s.v);
    if (s.step === "guess") return { title: `Tròn đến ${roundName(s.place)}`, big: `${t} ≈ ?`, note: "" };
    if (s.step === "done") return { title: `Tròn đến ${roundName(s.place)}`, big: `${t} ${shelters(s).home ? "=" : "≈"} ${roundText(round(s.v, s.place), s)}`, note: "" };
    return { title: "Số của em", big: t, note: words(s.v).includes("linh") ? "“linh” cũng đọc là “lẻ”" : "" };
  }
  if (s.mode === "cut") return { title: `Cưa lần ${s.round}`, big: r.sum[Number(done)], note: done ? `đọc: ${r.name} mét` : "" };
  if (s.mode === "zoom") {
    if (s.step === "guess") return { title: s.round === 2 ? "Nhà số" : "Có gì ở giữa?", big: r.gap, note: "" };
    const t = `0,${done ? deepDigits(s) : r.want}`;
    return { title: done && s.deep ? "Lại một số nữa" : "Nhà số", big: t, note: t.length < 6 ? aloud(t) : `${t.length - 2} chữ số sau dấu phẩy` };
  }
  if (s.mode === "race") {
    const [a, b] = r.goal;
    return { title: "Ai xa hơn?", big: `${text(a)} ${done ? SIGN[compare(a, b)] : "?"} ${text(b)}`, note: done ? `hơn nhau ${text(Math.abs(a - b))} m` : "" };
  }
  if (s.mode === "ten") {
    const from = text(valueOf(r.start));
    const add = text(r.add * (r.unit === "c" ? 10 : 100));
    return { title: "Lát thêm", big: `${from} + ${add} = ${done ? text(trayValue(s)) : "?"}`, note: "" };
  }
  if (s.mode === "zero") {
    const [a, b] = [`0,${r.from}`, `0,${r.to}`];
    if (s.round === 3) return { title: "Bỏ số 0 nào?", big: done ? `${a} = ${b}` : `${a} = ?`, note: done ? aloud(b) : "" };
    const sign = SIGN[compare(Number(r.from.padEnd(3, "0")), Number(r.to.padEnd(3, "0")))];
    return { title: "Thêm số 0", big: `${a} ${done ? sign : "?"} ${b}`, note: done ? aloud(b) : "" };
  }
  return { title: done ? "Sổ đã sửa" : "Sổ ghi", big: `${commaText(s)} m`, note: done ? `${aloud(commaText(s))} mét` : "" };
}

// ---------- state from outside ----------

/** The finished picture of a round, so that the words about it are true. */
export function solve(s) {
  const r = roundOf(s);
  if (s.mode === "cut") s.cuts = 9;
  if (s.mode === "zoom") Object.assign(s, { at: Number(r.want.at(-2)), flag: Number(r.want.at(-1)), open: true });
  if (s.mode === "race") s.laid = r.goal.flatMap(g => [digits(g).d, digits(g).c]);
  if (s.mode === "ten") {
    const { counts } = regroup({ ...r.start, [r.unit]: r.start[r.unit] + r.add });
    Object.assign(s, { u: counts.u, d: counts.d, c: counts.c, left: 0 });
  }
  if (s.mode === "zero") s.cards = r.to;
  if (s.mode === "comma") s.comma = r.to;
  s.step = "done";
  s.told = "";
}

/** Untrusted state from the host: only what a learner could have reached comes through. */
export function sanitize(incoming) {
  const v = incoming && typeof incoming === "object" ? incoming : {};
  const s = initialState();
  if (SHELLS.includes(v.shell)) s.shell = v.shell;
  if (TIMES.includes(v.time)) s.time = v.time;
  if (typeof v.lamps === "string" && /^[01]{6}$/.test(v.lamps)) s.lamps = v.lamps;
  if (typeof v.v === "number" && Number.isFinite(v.v)) s.v = whole(v.v, 0, MAX);
  if (ROUND_TO.includes(v.place)) s.place = v.place;
  open(s, v.mode, v.round);
  if (s.mode === "free") {
    const { home } = shelters(s);
    if (v.step === "guess" && !home) s.step = "guess";
    if (v.step === "done" && home) Object.assign(s, { step: "done", told: "home" });
    if (v.step === "done" && !home && ["lo", "hi"].includes(v.guess)) Object.assign(s, { step: "done", guess: v.guess });
    return s;
  }
  const r = roundOf(s);
  if (!["act", "done"].includes(v.step) || !r.picks.some(o => o.value === v.guess)) return s;
  Object.assign(s, { step: "act", guess: v.guess });
  if (v.step === "done") {
    const laid = Array.isArray(v.laid) && v.laid.length === 4 && v.laid.every(k => Number.isInteger(k) && k >= 0 && k <= 10) ? [...v.laid] : null;
    solve(s);
    if (laid && s.mode === "race" && [0, 1].every(i => laid[2 * i] * 100 + laid[2 * i + 1] * 10 === r.goal[i])) s.laid = laid; // ten small ones in place of a long one will do
    if (s.mode === "zoom" && s.round === 3) s.deep = whole(v.deep, 0, DEEP.length);
    return s;
  }
  if (s.mode === "cut") s.cuts = whole(v.cuts, 0, 8);
  if (s.mode === "zoom") {
    if (v.at !== undefined) s.at = whole(v.at, 0, 9);
    s.open = v.open === true;
    s.flag = s.open ? whole(v.flag, 0, 10) : 0;
    if (v.told === "flag" && s.open && flagText(s) !== `0,${r.want}`) s.told = "flag";
  }
  if (s.mode === "race") {
    const a = Array.isArray(v.laid) ? v.laid : [];
    for (const i of [0, 1]) {
      const d = whole(a[2 * i], 0, 6);
      s.laid[2 * i] = d;
      s.laid[2 * i + 1] = Math.min(whole(a[2 * i + 1], 0, 10), (LANE - d * 100) / 10);
    }
    s.lane = v.lane === 1 ? 1 : 0;
    const bad = [0, 1].find(i => laneValue(s, i) !== r.goal[i]);
    if (/^lane[01]$/.test(v.told) && bad !== undefined && s.laid.some(Boolean)) s.told = `lane${bad}`;
  }
  if (s.mode === "ten") {
    // replay: lay so many pieces, then make the exchanges that were made
    const laid = r.add - whole(v.left ?? r.add, 0, r.add);
    for (let i = 0; i < laid; i++) act(s, "put");
    if (s.c === 10 && v.c === 0) act(s, "trade:c");
    if (s.step === "done") { open(s, s.mode, s.round); Object.assign(s, { step: "act", guess: v.guess }); s.lamps = typeof v.lamps === "string" && /^[01]{6}$/.test(v.lamps) ? v.lamps : "000000"; }
  }
  if (s.mode === "zero") {
    const n = r.from.length;
    const near = s.round < 3 ? Array.from({ length: n + 1 }, (_, k) => r.from.slice(0, k) + "0" + r.from.slice(k)) : ["60"];
    if (near.includes(v.cards) && v.cards !== r.to) s.cards = v.cards;
    else if (v.told === "whole" && s.round === 3) s.told = "whole";
  }
  if (s.mode === "comma") {
    if (v.comma !== undefined) s.comma = whole(v.comma, 1, 4);
    if (v.told === "size" && s.comma !== r.to) s.told = "size";
    // "moved left by one (s: by more)" only where the comma can have come from
    const from = { left: s.comma < 4, lefts: s.comma < 3, right: s.comma > 1, rights: s.comma > 2 };
    if (typeof v.told === "string" && Object.hasOwn(from, v.told) && from[v.told]) s.told = v.told;
  }
  return s;
}
