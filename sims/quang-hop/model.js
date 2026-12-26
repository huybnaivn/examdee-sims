// The pondweed bench: a cut sprig of rong đuôi chó gives off bubbles rich in O₂; bubbles per minute
// is the measure of its rate of photosynthesis.
//
// Model: Blackman's law of limiting factors. Each factor sets a ceiling on the rate and the
// rate is the lowest ceiling:
//   light:       R_L = 0,6 × I × e(colour)        I in % of the brightest setting (0–100)
//   CO₂:         R_C = 80 × C                     C = NaHCO₃ concentration in the water, % (0–1)
//   temperature: R_T = 70 × g(T)                  g = 1 at the optimum 30 °C, asymmetric bell:
//                g(T) = exp(−((T − 30)/14)²) for T ≤ 30, exp(−((T − 30)/7)²) above
//                (slow rise, sharp drop-off as enzymes lose their shape)
//   rate = min(R_L, R_C, R_T)   in bubbles per minute
// e(colour) is the relative effectiveness of lights of EQUAL intensity, from the absorption of
// chlorophyll: red 1,00; blue-violet 0,90; white 0,80; green 0,25 (green is mostly reflected).
// That is why the bench has four LED bulbs of equal intensity and not colour filters: a filter only
// takes light away, so red-filtered light could never beat the unfiltered lamp.
// The constants are illustrative, chosen so a bench experiment gives tens of bubbles per minute.
//
// Light from distance: the lamp is small and the room is dark, so I ∝ 1/d². I = 100 % at 20 cm.
// Counting: bubbles are whole, so one minute gives the rate rounded to a whole number. No other
// noise is added: the same setting always gives the same count.
// Left out: the O₂ the plant itself uses up in respiration, which goes on day and night.

export const T_OPT = 30; // °C
export const COLOURS = {
  white: { label: "Trắng", mid: "trắng", eff: 0.8 },
  red: { label: "Đỏ", mid: "đỏ", eff: 1.0 },
  blue: { label: "Xanh tím", mid: "xanh tím", eff: 0.9 },
  green: { label: "Xanh lục", mid: "xanh lục", eff: 0.25 },
};
export const COLOUR_IDS = Object.keys(COLOURS);
export const FACTORS = ["ánh sáng", "nồng độ CO₂", "nhiệt độ"];
export const RANGES = { light: [0, 100], co2: [0, 1], temp: [0, 50] };

const num = (v, [lo, hi]) => Math.min(hi, Math.max(lo, Number.isFinite(v) ? v : lo));
const own = (table, key) => typeof key === "string" && Object.hasOwn(table, key);
export const efficiency = colour => (own(COLOURS, colour) ? COLOURS[colour] : COLOURS.white).eff;
export const tempFactor = T => Math.exp(-(((T - T_OPT) / (T <= T_OPT ? 14 : 7)) ** 2));

/** From this temperature on the sprig is damaged for good: cooling does not bring it back. */
export const T_DAMAGE = 45; // °C

/** The three ceilings [light, CO₂, temperature], bubbles/min, for { light, co2, temp, colour, damaged? }. */
export const ceilings = s => [
  0.6 * num(s.light, RANGES.light) * efficiency(s.colour),
  80 * num(s.co2, RANGES.co2),
  70 * Math.min(tempFactor(num(s.temp, RANGES.temp)), s.damaged ? tempFactor(T_DAMAGE) : 1),
];

/** Rate of photosynthesis (bubbles per minute) and the index of the limiting factor. */
export function rate(s) {
  const c = ceilings(s);
  const limiting = c.indexOf(Math.min(...c));
  return { rate: c[limiting], limiting };
}

/** Rate as `key` sweeps its range with the other settings held: [[x, rate], ...]. */
export function curve(s, key, n = 120) {
  const [lo, hi] = RANGES[key];
  return Array.from({ length: n + 1 }, (_, i) => {
    const x = lo + ((hi - lo) * i) / n;
    return [x, rate({ ...s, [key]: x }).rate];
  });
}

// ---------- the bench ----------
export const DIST = { min: 20, max: 60, step: 1 }; // cm, bulb to stem
export const CO2 = { min: 0, max: 1, step: 0.1 }; // %, one spoon = one step
export const TEMP = { min: 5, max: 50, step: 5 }; // °C, one jug or one scoop of ice = one step
export const SPEEDS = [5, 10, 20]; // how many times faster than real time the bench runs
export const MAX_POINTS = 40;

/** Light on the plant, % of its value at 20 cm. Inverse-square law; d = 0 stands for "lamp off". */
export const lightAt = d => (d > 0 ? 100 * (DIST.min / num(d, [DIST.min, DIST.max])) ** 2 : 0);

const snap = (v, { min, max, step }, fallback = min) => {
  const n = Number.isFinite(v) ? v : fallback;
  const k = Math.round((Math.min(max, Math.max(min, n)) - min) / step);
  return Math.round((min + k * step) * 1000) / 1000; // 0,3 and not 0,30000000000000004
};

// A setting (also: a point in the notebook) is { d, co2, temp, colour }. The count is never stored:
// it always follows from the setting, so the notebook cannot disagree with the model.
export const settingOf = s => ({ d: s.lamp ? s.distance : 0, co2: s.co2, temp: s.temp, colour: s.colour });
export const conditions = (p, damaged = false) => ({ light: lightAt(p.d), co2: p.co2, temp: p.temp, colour: p.colour, damaged });
export const rateNow = s => rate(conditions(settingOf(s), s.damaged));
/** What a learner counts in one minute: whole bubbles. */
export const countOf = p => Math.round(rate(conditions(p)).rate);
/** Bubbles that have left the stem after t seconds of a minute that will give n. */
export const countedBy = (n, t) => Math.min(n, Math.max(0, Math.floor((n * t) / 60 + 0.5)));

// ---------- comparing two settings ----------
export const KEYS = ["light", "co2", "temp", "colour"];
export const KEY_NAMES = { light: "đèn", co2: "CO₂", temp: "nhiệt độ", colour: "màu đèn" };
const read = (p, key) => (key === "light" ? p.d : p[key]);

/** Which of the four conditions differ between two settings. */
export const changes = (a, b) => KEYS.filter(k => read(a, k) !== read(b, k));

/** Position of a setting on an axis of the notebook. */
export const axisValue = (p, axis) => (axis === "light" ? lightAt(p.d) : axis === "colour" ? COLOUR_IDS.indexOf(p.colour) : p[axis]);

/** The fair series: points that differ from `ref` in nothing but the axis quantity, left to right. */
export const series = (points, ref, axis) =>
  points.filter(p => changes(p, ref).every(k => k === axis)).sort((a, b) => axisValue(a, axis) - axisValue(b, axis));

/** Write the present setting down. A repeat replaces the older entry. Returns what it was compared with. */
export function record(s) {
  const now = settingOf(s);
  const prev = s.points.at(-1) ?? null;
  const again = s.points.some(p => !changes(p, now).length);
  s.points = [...s.points.filter(p => changes(p, now).length), now].slice(-MAX_POINTS);
  const changed = prev ? changes(prev, now) : [];
  if (changed.length === 1) s.axis = changed[0]; // the page that shows this comparison
  return { now, prev, again, changed };
}

export const GUESSES = { none: null, up: 1, same: 0, down: -1 };

// ---------- things done to the beaker ----------
export const TOOLS = {
  soda: { key: "co2", by: 1 },
  warm: { key: "temp", by: 1 },
  ice: { key: "temp", by: -1 },
  water: { key: "co2", to: 0 }, // boiled and cooled: its CO₂ has been driven off
};

/** Use a tool once. False when it cannot change anything any more. */
export function applyTool(s, id) {
  if (!own(TOOLS, id)) return false;
  const { key, by, to } = TOOLS[id];
  const range = key === "co2" ? CO2 : TEMP;
  const before = s[key];
  s[key] = snap(to ?? before + by * range.step, range);
  heat(s);
  return s[key] !== before;
}

/** Water of 45 °C or more damages the sprig for good. */
export function heat(s) {
  if (s.temp >= T_DAMAGE) s.damaged = true;
}
export function newSprig(s) {
  s.damaged = s.temp >= T_DAMAGE;
}
/** A damaged sprig back in cooler water tells nothing about the new setting, so it is not counted. */
export const canCount = s => !(s.damaged && s.temp < T_DAMAGE);

// ---------- missions ----------
export const TARGET = 55; // bubbles/min, only within reach of the red bulb
export const CURVE_POINTS = 5;
export const CURVE_FALL = 10; // bubbles/min the curve must rise and fall by
export const CASE_GAIN = 3; // bubbles/min above the start of the case
export const MISSIONS = {
  none: { label: "Thí nghiệm tự do", short: "Đổi một thứ trên bàn, đoán, rồi bấm đồng hồ để đếm." },
  case: { label: "1. Tìm thứ đang kìm cây lại", short: "Tìm thứ đang kìm cây lại và làm bọt khí tăng lên." },
  record: { label: `2. Lập kỉ lục ${TARGET} bọt khí/phút`, short: `Làm cây nhả ít nhất ${TARGET} bọt khí mỗi phút.` },
  curve: { label: "3. Tìm nhiệt độ cây thích nhất", short: `Chỉ đổi nhiệt độ, đếm ${CURVE_POINTS} lần từ lạnh tới nóng.` },
};
const MISSION_KEYS = { case: "doneCase", record: "doneRecord", curve: "doneCurve" };
export const doneKey = id => MISSION_KEYS[id];

// Beakers where something different holds the plant back; `far` = distances already counted.
export const CASES = [
  { d: 35, co2: 0.2, temp: 25, colour: "white", far: [60, 45] },
  { d: 22, co2: 0.8, temp: 15, colour: "white", far: [] },
  { d: 20, co2: 0.6, temp: 25, colour: "green", far: [] },
  { d: 24, co2: 0.7, temp: 40, colour: "white", far: [] },
];
const caseOf = s => CASES[snap(s.caseNo, { min: 1, max: CASES.length, step: 1 }) - 1];
const START = {
  record: { d: 35, co2: 0.3, temp: 20, colour: "white" },
  curve: { d: 20, co2: 0.8, temp: 10, colour: "white" },
};

function layOut(s, { d, co2, temp, colour }) {
  Object.assign(s, { lamp: true, distance: d, co2, temp, colour, damaged: false, guess: "none" });
}

/** Set the bench for a mission. "none" keeps everything as it is. */
export function startMission(s, id) {
  s.mission = own(MISSIONS, id) ? id : "none";
  if (s.mission === "none") return;
  if (id === "case") {
    const c = caseOf(s);
    layOut(s, c);
    s.caseSolved = false;
    s.points = [...c.far, c.d].map(d => ({ d, co2: c.co2, temp: c.temp, colour: c.colour }));
    s.axis = "light";
  } else {
    layOut(s, START[id]);
    s.points = id === "record" ? [settingOf(s)] : [];
    s.axis = id === "record" ? "light" : "temp";
  }
}
export function nextCase(s) {
  s.caseNo = (CASES.indexOf(caseOf(s)) + 1) % CASES.length + 1;
  startMission(s, "case");
}
export const caseStart = s => countOf(caseOf(s));

/** Is the mission achieved by the points in the notebook, the last one being the newest? */
export function missionMet(s, id) {
  const q = s.points.at(-1);
  if (!q) return false;
  if (id === "case") {
    const p = s.points.at(-2);
    // one change only, and it lifted the plant above where this beaker started
    return !!p && changes(p, q).length === 1 && countOf(q) > countOf(p) && countOf(q) >= caseStart(s) + CASE_GAIN;
  }
  if (id === "record") return countOf(q) >= TARGET;
  if (id === "curve") {
    const line = series(s.points, q, "temp").map(countOf);
    const top = Math.max(...line);
    return line.length >= CURVE_POINTS && top - line[0] >= CURVE_FALL && top - line.at(-1) >= CURVE_FALL;
  }
  return false;
}

/** Temperatures of the fair series that gave the most bubbles: [lowest, highest]. */
export function bestTemps(s) {
  const line = series(s.points, s.points.at(-1), "temp");
  const top = Math.max(...line.map(countOf));
  const best = line.filter(p => countOf(p) === top).map(p => p.temp);
  return [Math.min(...best), Math.max(...best)];
}

// ---------- words ----------
const vi = (n, digits = 1) => n.toLocaleString("vi-VN", { maximumFractionDigits: digits });

/** What has been changed since the last count, before the learner counts again. */
export function describeChange(prev, now) {
  const list = changes(prev, now);
  if (!list.length) return "";
  if (list.length > 1) {
    return `Em đổi ${list.length} thứ cùng lúc (${list.map(k => KEY_NAMES[k]).join(", ")}). Nếu số bọt khác đi, khó biết nhờ thứ nào. Đổi từng thứ sẽ rõ hơn.`;
  }
  const ask = "Em đoán số bọt khí sẽ thế nào?";
  const [k] = list;
  if (k === "light") {
    if (!now.d) return `Tắt đèn, phòng tối hẳn. ${ask}`;
    if (!prev.d) return `Bật đèn, cách cây ${now.d} cm. ${ask}`;
    const x = lightAt(now.d) / lightAt(prev.d);
    return `Đèn ${prev.d} → ${now.d} cm, ánh sáng ${x > 1 ? `mạnh gấp ${vi(x)} lần` : `yếu đi ${vi(1 / x)} lần`}. ${ask}`;
  }
  if (k === "co2") return `NaHCO₃ ${vi(prev.co2)} → ${vi(now.co2)} %: ${now.co2 > prev.co2 ? "thêm" : "bớt"} CO₂ cho cây. ${ask}`;
  if (k === "temp") return `Nước ${prev.temp} → ${now.temp} °C${now.temp >= T_DAMAGE ? ": quá nóng, cành rong đang hỏng" : ""}. ${ask}`;
  return `Bóng ${COLOURS[prev.colour].mid} → ${COLOURS[now.colour].mid}, cường độ như nhau. ${ask}`;
}

/** Why this count, compared with the one before. Never names a limiting factor not yet tested. */
export function explain(prev, now) {
  const n = countOf(now);
  if (!now.d) return "Không có ánh sáng thì cây không quang hợp, nên hết bọt khí. Cây vẫn sống và vẫn hô hấp, cả ngày lẫn đêm.";
  if (now.co2 === 0) return "Nước đun sôi để nguội hầu như hết CO₂. Thiếu nguyên liệu này, cây không quang hợp được dù có đèn.";
  if (now.temp >= T_DAMAGE) return `${now.temp} °C là quá nóng: enzyme bị hỏng, cây gần như ngừng quang hợp.`;
  if (!prev) return `${n} bọt khí trong 1 phút. Đổi một thứ rồi đếm lại để so sánh.`;
  const m = countOf(prev);
  const list = changes(prev, now);
  if (!list.length) return `Đếm lại vẫn được ${n}: cùng điều kiện thì cùng kết quả.`;
  if (list.length > 1) {
    return n === m
      ? `Vẫn ${n} bọt. Em đổi ${list.length} thứ (${list.map(k => KEY_NAMES[k]).join(", ")}) nên khó nói từng thứ có tác dụng gì.`
      : `Từ ${m} thành ${n} bọt, nhưng em đổi ${list.length} thứ (${list.map(k => KEY_NAMES[k]).join(", ")}) nên chưa biết nhờ thứ nào. Lần tới đổi một thứ nhé.`;
  }
  const [k] = list;
  const from = `từ ${m} ${n > m ? "lên" : "còn"} ${n}`;
  if (n === m) {
    const slot = k === "co2" ? 1 : k === "temp" ? 2 : 0;
    if (rate(conditions(now)).limiting === slot && rate(conditions(prev)).limiting === slot) {
      if (k === "colour") return `Vẫn ${n} bọt: đèn ở xa thế này thì hai bóng cho kết quả gần như nhau. Đưa đèn lại gần rồi thử lại.`;
      return k === "temp" && prev.temp < T_OPT && now.temp > T_OPT
        ? `Vẫn ${n} bọt: ${prev.temp} °C hơi lạnh, ${now.temp} °C hơi nóng, kìm cây như nhau. Thử nhiệt độ ở giữa.`
        : `Vẫn ${n} bọt: em đổi ít quá nên chưa thấy khác. Đổi nhiều hơn rồi đếm lại.`;
    }
    // this factor has only just become the lowest ceiling, by less than one whole bubble: not "plenty"
    if (rate(conditions(now)).limiting === slot) {
      if (k === "co2") return `Bớt CO₂ mà vẫn ${n} bọt: CO₂ bây giờ chỉ vừa đủ. Bớt nữa thì bọt khí sẽ giảm.`;
      if (k === "temp") return `Vẫn ${n} bọt: nhiệt độ này chỉ vừa đủ. ${now.temp < T_OPT ? "Lạnh" : "Nóng"} hơn nữa thì bọt khí sẽ giảm.`;
      return `Vẫn ${n} bọt: ánh sáng bây giờ chỉ vừa đủ. Đưa đèn ra xa nữa thì bọt khí sẽ giảm.`;
    }
    if (k === "light") {
      return lightAt(now.d) > lightAt(prev.d)
        ? `Đèn sáng hơn mà vẫn ${n} bọt: cây không thiếu ánh sáng nữa. Vậy thứ gì đang kìm cây lại?`
        : `Đèn yếu đi mà vẫn ${n} bọt: ánh sáng đang thừa. Thứ khác đang kìm cây lại.`;
    }
    if (k === "co2") return `${now.co2 > prev.co2 ? "Thêm" : "Bớt"} CO₂ mà vẫn ${n} bọt: CO₂ đang đủ dùng. Thứ khác đang kìm cây lại.`;
    if (k === "temp") return `Đổi nhiệt độ mà vẫn ${n} bọt: nhiệt độ này đang ổn. Thứ khác đang kìm cây lại.`;
    return `Đổi màu đèn mà vẫn ${n} bọt: cây đang có đủ ánh sáng. Thứ khác đang kìm cây lại.`;
  }
  if (k === "light") {
    return n > m
      ? `Ánh sáng mạnh hơn, bọt khí tăng ${from}: lúc nãy cây đang thiếu ánh sáng.`
      : `Ánh sáng yếu đi, bọt khí giảm ${from}: bây giờ cây thiếu ánh sáng.`;
  }
  if (k === "co2") {
    return n > m
      ? `Thêm CO₂, bọt khí tăng ${from}: lúc nãy cây đang thiếu CO₂.`
      : `Bớt CO₂, bọt khí giảm ${from}: bây giờ cây thiếu CO₂.`;
  }
  if (k === "temp") {
    if (n > m) return now.temp > prev.temp ? `Nước ấm hơn, bọt khí tăng ${from}: lúc nãy lạnh quá, enzyme làm việc chậm.` : `Nước bớt nóng, bọt khí tăng ${from}: lúc nãy nóng quá, enzyme làm việc kém.`;
    return now.temp > prev.temp ? `Nóng quá! Enzyme bắt đầu hỏng nên bọt khí tụt ${from}.` : `Nước lạnh đi, enzyme làm việc chậm lại nên bọt khí giảm ${from}.`;
  }
  const c = COLOURS[now.colour].mid;
  if (now.colour === "green") return `Lá hấp thụ ít, phản xạ nhiều ánh sáng xanh lục nên bọt khí giảm ${from}: kém nhất, nhưng không phải bằng 0.`;
  if (prev.colour === "green") return `Đổi sang bóng ${c}, bọt khí tăng ${from}: lá hấp thụ ánh sáng này tốt hơn hẳn ánh sáng xanh lục.`;
  if (n > m && now.colour !== "white") return `Lá hấp thụ mạnh ánh sáng ${c} (nên trông sẫm lại), bọt khí tăng ${from}. Bốn bóng có cùng cường độ.`;
  return `Cùng cường độ, bóng ${c} giúp cây quang hợp ${n > m ? "mạnh" : "yếu"} hơn bóng ${COLOURS[prev.colour].mid}: ${from} bọt.`;
}

// ---------- state ----------
export function initialState() {
  const s = {
    lamp: true, // switched on
    distance: 35, // cm, bulb to stem
    colour: "white", // which LED bulb is in the lamp
    co2: 0.2, // % NaHCO₃
    temp: 25, // °C
    damaged: false, // this sprig has been in water of 45 °C or more
    points: [], // the notebook: settings that have been counted, oldest first
    guess: "none", // "up" | "same" | "down" compared with the last count
    mission: "case",
    caseNo: 1, // which beaker of mission 1
    caseSolved: false,
    doneCase: false,
    doneRecord: false,
    doneCurve: false,
    axis: "light", // page of the notebook: "light" | "co2" | "temp" | "colour"
    theory: false, // draw the model's curve and ceilings
    speed: 10, // times faster than real time
  };
  startMission(s, "case");
  return s;
}

/** Keep only known keys with usable values. Counts are not accepted: they are worked out again. */
export function sanitize(incoming, base = initialState()) {
  const out = {};
  for (const key of ["lamp", "damaged", "caseSolved", "doneCase", "doneRecord", "doneCurve", "theory"]) {
    out[key] = typeof incoming[key] === "boolean" ? incoming[key] : base[key];
  }
  const colour = v => (own(COLOURS, v) ? v : null);
  const number = v => (typeof v === "number" ? v : NaN);
  out.distance = snap(number(incoming.distance), DIST, base.distance);
  out.co2 = snap(number(incoming.co2), CO2, base.co2);
  out.temp = snap(number(incoming.temp), TEMP, base.temp);
  out.colour = colour(incoming.colour) ?? base.colour;
  out.guess = own(GUESSES, incoming.guess) ? incoming.guess : "none";
  out.mission = own(MISSIONS, incoming.mission) ? incoming.mission : base.mission;
  out.axis = KEYS.includes(incoming.axis) ? incoming.axis : base.axis;
  out.caseNo = snap(number(incoming.caseNo), { min: 1, max: CASES.length, step: 1 }, base.caseNo);
  out.speed = SPEEDS.includes(incoming.speed) ? incoming.speed : base.speed;
  out.points = base.points;
  if (Array.isArray(incoming.points)) {
    out.points = [];
    for (const p of incoming.points.slice(-MAX_POINTS)) {
      if (!p || typeof p !== "object" || ![p.d, p.co2, p.temp].every(Number.isFinite) || !colour(p.colour)) continue;
      const q = { d: p.d > 0 ? snap(p.d, DIST) : 0, co2: snap(p.co2, CO2), temp: snap(p.temp, TEMP), colour: p.colour };
      if (out.points.every(o => changes(o, q).length)) out.points.push(q);
    }
  }
  heat(out);
  return out;
}
