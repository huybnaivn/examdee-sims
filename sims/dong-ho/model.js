// One day in a child's life, told by an analog clock. Time of day is kept as hour (0–23) and
// minute (0–59), always whole; angles are in degrees, clockwise from 12 o'clock.
// "t" is minutes since midnight, 0 … 1439.

export const DAY = 24 * 60;
const HALF = DAY / 2;

export const initialState = () => ({
  mission: "day", // "day" turn the clock | "read" say the time | "span" how long | "free"
  level: 1, // 1: giờ đúng, 15, 30 phút · 2: every 5 minutes · 3: every minute
  step: 0, // task of the mission being done; equal to the number of tasks when it is finished
  ok: false, // read, span: this task is solved and waits for "Tiếp"
  guess: -1, // read: answer picked last; span: the guess. 0…2, −1 = none
  round: 0, // read: which set of questions
  hour: 6,
  minute: 0,
  counting: false, // free play: count the time passed since `start`
  start: 360,
  done: 0, // finished missions as bits, see bitOf()
  friend: "na",
  look: "rooster",
  minuteNumbers: true, // 5, 10, 15 … on the rim
});

// ---------- the clock itself ----------
const wrap = (v, n) => ((v % n) + n) % n;
const int = (v, lo, hi) => Math.min(hi, Math.max(lo, Math.round(Number.isFinite(v) ? v : lo)));

/** Minutes since midnight, made whole and wrapped into one day. */
export const total = (h, m) => wrap(int(h, -1e6, 1e6) * 60 + int(m, -1e6, 1e6), DAY);
export const split = t => ({ hour: Math.floor(wrap(t, DAY) / 60), minute: wrap(t, DAY) % 60 });
export const at = (h, m = 0) => h * 60 + m;
export const now = s => total(s.hour, s.minute);
export const setTime = (s, t) => Object.assign(s, split(t));

export const minuteAngle = m => wrap(m, 60) * 6;
/** The hour hand turns 30° an hour and 0,5° a minute. */
export const hourAngle = (h, m) => wrap(h, 12) * 30 + wrap(m, 60) * 0.5;

/**
 * Part of the day as in the Vietnamese primary textbook's table of the 24 hours:
 * 1–10 giờ sáng, 11–12 giờ trưa, 1–6 giờ chiều (13–18), 7–9 giờ tối (19–21), 10–12 giờ đêm (22–24).
 * It changes when the hour changes: 10:59 is still sáng, 11:00 is trưa.
 */
export function period(h24) {
  if (h24 === 0 || h24 >= 22) return "đêm";
  if (h24 <= 10) return "sáng";
  if (h24 <= 12) return "trưa";
  if (h24 <= 18) return "chiều";
  return "tối";
}
export const periodAt = t => period(split(t).hour);
const partOf = t => (periodAt(t) === "đêm" ? "ban đêm" : `buổi ${periodAt(t)}`);

/** The same table as stretches of the day, [from, to) in minutes, for the ribbon. */
export const PERIODS = (() => {
  const out = [];
  for (let h = 0; h < 24; h++) {
    const name = period(h);
    if (out.at(-1)?.name === name) out.at(-1).to += 60;
    else out.push({ name, from: h * 60, to: (h + 1) * 60 });
  }
  return out;
})();

/** 24-hour → 12-hour with the part of the day: 19 → { hour: 7, period: "tối" }. */
export const to12 = h24 => ({ hour: wrap(h24, 12) || 12, period: period(wrap(h24, 24)) });

/** 12-hour with the part of the day → 24-hour: 7 "tối" → 19, 12 "đêm" → 0. */
export function to24(h12, p) {
  const base = wrap(h12, 12);
  return [base, base + 12].find(h => period(h) === p) ?? base;
}

/** Reading in words: "7 giờ 15 phút"; at the half hour "7 giờ rưỡi", past it "8 giờ kém 15 phút". */
export function words(h24, m) {
  const h = wrap(h24, 12) || 12;
  const main = m === 0 ? `${h} giờ` : `${h} giờ ${m} phút`;
  const half = m === 30 ? `${h} giờ rưỡi` : null;
  const before = m > 30 ? `${(h % 12) + 1} giờ kém ${60 - m} phút` : null;
  return { main, alt: half ?? before };
}

export const pad = n => String(n).padStart(2, "0");
export const digital = t => `${pad(split(t).hour)}:${pad(split(t).minute)}`;

/**
 * A time of day the way it is said. form: "main" 7 giờ 45 phút tối · "alt" 8 giờ kém 15 phút tối ·
 * "h24" 19 giờ 45 phút · "digital" 19:45. "giờ kém" names the next hour, so the part of the day is
 * added only when both hours share it: 10:45 is just "11 giờ kém 15 phút".
 */
export function spoken(t, form = "main") {
  const { hour, minute } = split(t);
  if (form === "digital") return digital(t);
  if (form === "h24") return minute ? `${hour} giờ ${minute} phút` : `${hour} giờ`;
  const w = words(hour, minute);
  if (form === "alt" && w.alt) {
    const same = minute <= 30 || period(hour) === period((hour + 1) % 24);
    return same ? `${w.alt} ${period(hour)}` : w.alt;
  }
  return `${w.main} ${period(hour)}`;
}

/** An analog face cannot tell morning from evening: compare on 12 hours. */
export const matches = (h, m, th, tm) => wrap(h, 12) === wrap(th, 12) && m === tm;

// ---------- elapsed time ----------
/** Elapsed time from start to end, going forward (through noon or midnight if needed). */
export const elapsed = (sh, sm, eh, em) => wrap(total(eh, em) - total(sh, sm), DAY);
export const between = (from, to) => wrap(to - from, DAY);

export const duration = t => {
  const h = Math.floor(t / 60);
  const m = t % 60;
  if (!h) return `${m} phút`;
  return m ? `${h} giờ ${m} phút` : `${h} giờ`;
};

/**
 * What both hands sweep in d minutes from `start`. The long hand makes one round an hour and then
 * `minuteSweep`; the short hand moves 30° an hour. The words come from the same d.
 */
export const sweep = (start, d) => ({
  rounds: Math.floor(d / 60),
  minuteFrom: minuteAngle(split(start).minute),
  minuteSweep: (d % 60) * 6,
  hourFrom: hourAngle(split(start).hour, split(start).minute),
  hourSweep: d * 0.5,
});

/** The two stretches a pupil adds up: up to 12 giờ (trưa or đêm), or up to the next full hour. */
export function parts(from, d) {
  const toTwelve = HALF - (from % HALF);
  if (toTwelve < d) return { via: from < HALF ? "12 giờ trưa" : "12 giờ đêm", a: toTwelve, b: d - toTwelve };
  const toHour = 60 - (from % 60);
  if (d < 60 && from % 60 && toHour < d) return { via: words(split(from + toHour).hour, 0).main, a: toHour, b: d - toHour };
  return null;
}

/** One sentence: where the duration comes from. */
export function explainSpan(from, d) {
  const p = parts(from, d);
  if (p) return `${duration(p.a)} thì tới ${p.via}, thêm ${duration(p.b)} nữa: tất cả ${duration(d)}.`;
  if (d < 60) return `Kim dài đi thêm ${d} phút, chưa hết một vòng.`;
  const h = Math.floor(d / 60);
  return `Kim dài quay ${h} vòng là ${h} giờ${d % 60 ? `, thêm ${d % 60} phút` : ""}.`;
}

// ---------- turning the hands ----------
/**
 * Turn the minute hand to `deg`. Passing 12 carries the hour forward or back,
 * since a real clock's hands are geared together. Returns the new total minutes.
 */
export function dragMinute(t, deg) {
  const m = wrap(Math.round(deg / 6), 60);
  let d = m - wrap(t, 60);
  if (d > 30) d -= 60;
  if (d <= -30) d += 60;
  return wrap(t + d, DAY);
}

/** Turn the hour hand to `deg`; the minute hand follows. Crossing 12 moves on to the next half day. */
export function dragHour(t, deg) {
  const k = wrap(Math.round(deg * 2), 720); // minutes into the 12-hour round
  let d = k - wrap(t, 720);
  if (d > 360) d -= 720;
  if (d <= -360) d += 720;
  return wrap(t + d, DAY);
}

/** Shortest way from t to u, −719…720 minutes. */
export const shortest = (t, u) => {
  const d = wrap(u - t, DAY);
  return d > HALF ? d - DAY : d;
};

/** While time is being measured the clock cannot go back before the start, nor a whole day on. */
export function holdAfter(start, t, u) {
  const e = between(start, t) + shortest(t, u);
  return wrap(start + Math.min(DAY - 1, Math.max(0, e)), DAY);
}

/** Where a hand comes to rest when let go: on 5 minutes at levels 1 and 2, on the minute at level 3. */
export const settle = (t, level) => (level >= 3 ? wrap(Math.round(t), DAY) : wrap(Math.round(t / 5) * 5, DAY));

/** The number of the face a minute stands at: 15 → 3, 0 → 12. */
export const faceNumber = m => m / 5 || 12;

// ---------- the child's day ----------
export const LEVELS = {
  1: "Lớp 2: giờ đúng, 15 phút, 30 phút",
  2: "Lớp 3: từng 5 phút, có giờ kém",
  3: "Lớp 3: từng phút, gọi 24 giờ",
};
export const FRIENDS = { na: "Na", bin: "Bin" };
export const LOOKS = { rooster: "Gà trống", cat: "Mèo", bear: "Gấu" };

// title: on the card · does: "Na … lúc 7 giờ" · doing: "Na …" right now
export const ACTS = {
  wake: { title: "Ngủ dậy", does: "ngủ dậy", doing: "vừa ngủ dậy" },
  breakfast: { title: "Ăn sáng", does: "ăn sáng", doing: "đang ăn sáng" },
  school: { title: "Vào lớp", does: "vào lớp", doing: "đang học ở lớp" },
  lunch: { title: "Ăn trưa", does: "ăn trưa", doing: "đang ăn trưa" },
  nap: { title: "Ngủ trưa", does: "ngủ trưa", doing: "đang ngủ trưa" },
  play: { title: "Đá bóng", does: "đá bóng", doing: "đang đá bóng" },
  bath: { title: "Tắm", does: "đi tắm", doing: "đang tắm" },
  dinner: { title: "Ăn tối", does: "ăn tối", doing: "đang ăn tối" },
  read: { title: "Đọc sách", does: "đọc sách", doing: "đang đọc sách" },
  sleep: { title: "Đi ngủ", does: "đi ngủ", doing: "đang ngủ" },
};

// [what, when, how the card says it]. No form = part of the day, but not a task.
const LIVES = {
  1: [
    ["wake", at(6)], ["breakfast", at(6, 30), "main"], ["school", at(7, 15), "main"], ["lunch", at(11), "main"], ["nap", at(12)],
    ["school", at(14)], ["play", at(16, 30), "main"], ["bath", at(17, 30)], ["dinner", at(19), "main"], ["read", at(20)], ["sleep", at(21), "main"],
  ],
  2: [
    ["wake", at(6, 5)], ["breakfast", at(6, 20), "main"], ["school", at(6, 55), "alt"], ["lunch", at(11, 10), "main"], ["nap", at(11, 45)],
    ["school", at(13, 50)], ["play", at(16, 35), "main"], ["bath", at(17, 50), "alt"], ["dinner", at(18, 40)], ["read", at(19, 25), "main"], ["sleep", at(20, 45), "alt"],
  ],
  3: [
    ["wake", at(6, 2)], ["breakfast", at(6, 18), "main"], ["school", at(6, 57), "alt"], ["lunch", at(11, 12), "main"], ["nap", at(11, 58)],
    ["school", at(13, 45)], ["play", at(16, 26), "h24"], ["bath", at(17, 41), "alt"], ["dinner", at(18, 34), "digital"], ["read", at(19, 52), "h24"], ["sleep", at(21, 8), "digital"],
  ],
};
const lifeOf = level => LIVES[LIVES[level] ? level : 1].map(([act, t, form]) => ({ act, t, form }));
export const life = lifeOf;
/** The tasks of the "day" mission: set the clock for each of these, in order. */
export const stops = level => lifeOf(level).filter(a => a.form);

/** What the child is doing at time t: the last thing that began, sleeping before the first. */
export function actAt(level, t) {
  let act = "sleep";
  for (const a of lifeOf(level)) if (t >= a.t) act = a.act;
  return act;
}

/** How the learner's clock differs from the wanted time. */
export function compareTime(t, stop) {
  if (t === stop.t) return "ok";
  if (t % HALF === stop.t % HALF) return "half"; // the face is right, the part of the day is not
  const n = split(t);
  const g = split(stop.t);
  if (stop.form === "alt" && g.minute > 30 && matches(n.hour, n.minute, g.hour + 1, g.minute)) return "kem";
  if (n.hour === g.hour) return "minute";
  const swapped = wrap(n.hour, 12) === wrap(Math.round(g.minute / 5), 12) && Math.abs(n.minute - (g.hour % 12) * 5) <= 4;
  if (swapped) return "swap";
  return t < stop.t ? "early" : "late";
}

/** Where the long hand must point, in words. */
function pointMinute(m) {
  if (m % 5 === 0) return `Kim dài phải chỉ số ${faceNumber(m)}`;
  return `Kim dài phải qua số ${faceNumber(m - (m % 5))} thêm ${m % 5} vạch nhỏ`;
}

/** What the learner is told after letting go. */
export function sayDay(t, stop, name = FRIENDS.na) {
  const g = split(stop.t);
  const next = (wrap(g.hour, 12) % 12) + 1;
  switch (compareTime(t, stop)) {
    case "ok": return `Đúng rồi! ${spoken(t)}: ${name} ${ACTS[stop.act].does}.`;
    case "half": return `Hai kim đúng rồi, nhưng bây giờ là ${partOf(t)}. Quay kim ngắn ${t < stop.t ? "thêm" : "lùi"} một vòng để tới ${partOf(stop.t)}.`;
    case "kem": return `${words(g.hour, g.minute).alt} là chưa tới ${next} giờ. Kim ngắn phải ở ngay trước số ${next}.`;
    case "minute":
      if (stop.form === "alt" && g.minute > 30) return `${pointMinute(g.minute)}: còn ${60 - g.minute} phút nữa là ${next} giờ.`;
      if (!g.minute) return `Đúng ${words(g.hour, 0).main} thì kim dài phải chỉ số 12.`;
      return `Kim ngắn đúng rồi. ${pointMinute(g.minute)}, là ${g.minute} phút.`;
    case "swap": return "Nhầm hai kim rồi. Kim ngắn chỉ giờ, kim dài chỉ phút.";
    case "early": return `Mới ${spoken(t)}. Còn sớm, quay tiếp nhé!`;
    default: return `Đã ${spoken(t)}. Quá giờ rồi, quay lùi lại nhé!`;
  }
}

// ---------- "Mấy giờ rồi?" ----------
/** A new target: hour 1–12 and a minute from the list, different from `avoid`. */
const FIVES = Array.from({ length: 12 }, (_, i) => 5 * i);
export function newTarget(rand = Math.random, avoid, minutes = FIVES) {
  for (;;) {
    const hour = 1 + Math.floor(rand() * 12);
    const minute = minutes[Math.floor(rand() * minutes.length)];
    if (!avoid || !matches(hour, minute, avoid.hour, avoid.minute)) return { hour, minute };
  }
}

export const READS = 5; // questions in one go
const SMALL = Array.from({ length: 60 }, (_, i) => i).filter(m => m % 5);
const early = list => list.filter(m => m > 0 && m < 30);
const lateM = list => list.filter(m => m > 30);
// per question: which minutes may come up, and how the answers are worded
const PLAN = {
  1: [[[0]], [[30]], [[15]], [[15, 30]], [[0, 15, 30]]],
  2: [[early(FIVES)], [lateM(FIVES)], [lateM(FIVES), "alt"], [early(FIVES)], [lateM(FIVES), "alt"]],
  3: [[early(SMALL)], [lateM(SMALL)], [lateM(SMALL), "alt"], [early(SMALL)], [lateM(SMALL), "alt"]],
};

// A small repeatable random source, so that a saved question comes back as it was.
function dice(seed) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let x = Math.imul(a ^ (a >>> 15), 1 | a);
    x = (x + Math.imul(x ^ (x >>> 7), 61 | x)) ^ x;
    return ((x ^ (x >>> 14)) >>> 0) / 4294967296;
  };
}

/** Wrong readings that pupils really give, each with the reason it is wrong. */
function slips(h, m, form) {
  const h12 = wrap(h, 12) || 12;
  const next = (h12 % 12) + 1;
  const n = faceNumber(m - (m % 5));
  const main = (hh, mm) => ({ hour: hh, minute: mm, text: words(hh, mm).main });
  if (form === "alt") {
    return [
      { ...main(next, m), why: `Kim ngắn chưa tới số ${next}. Còn ${60 - m} phút nữa mới tới ${next} giờ.` },
      { hour: h12 - 1 || 12, minute: m, text: `${h12} giờ kém ${60 - m} phút`, why: `Kim ngắn đã qua số ${h12}, sắp tới số ${next}. Nên nói ${next} giờ kém.` },
    ];
  }
  const out = [{ ...main(Math.round(m / 5) % 12 || 12, (h12 % 12) * 5), why: "Nhầm hai kim rồi. Kim ngắn chỉ giờ, kim dài chỉ phút." }];
  if (m === 0) {
    out.push({ ...main(h12, 12), why: `Kim dài chỉ số 12 là đúng ${h12} giờ, chưa thêm phút nào.` });
    out.push({ ...main(next, 0), why: `Kim ngắn chỉ đúng số ${h12}, nên là ${h12} giờ.` });
  }
  else if (m % 5 === 0) out.push({ ...main(h12, n), why: `Kim dài chỉ số ${n} là ${m} phút, vì mỗi số là 5 phút.` });
  if (m >= 30) out.push({ ...main(next, m), why: `Kim ngắn chưa tới số ${next}, nên vẫn là ${h12} giờ.` });
  const count = m % 5 ? `Kim dài qua số ${n} thêm ${m % 5} vạch nhỏ, là ${m} phút.` : `Kim dài chỉ số ${n}. Đếm 5, 10, 15… tới đó là ${m} phút.`;
  if (m) out.push({ ...main(h12, m > 30 ? m - 5 : m + 5), why: count });
  return out;
}

/** The time on the clock and three ways to read it, one of them right. */
export function readQuestion(level, round, step) {
  const lv = PLAN[level] ? level : 1;
  const i = int(step, 0, READS - 1);
  const rand = dice(lv * 1e6 + int(round, 0, 9999) * 97 + i * 7919);
  const [minutes, form = "main"] = PLAN[lv][i];
  // no time twice in one go
  const used = Array.from({ length: i }, (_, k) => split(readQuestion(lv, round, k).t));
  let pick = newTarget(rand, null, minutes);
  while (used.some(u => matches(u.hour, u.minute, pick.hour, pick.minute))) pick = newTarget(rand, null, minutes);
  const { hour: h12, minute } = pick;
  // between 6 giờ sáng and 10 giờ tối, when a child looks at a clock
  const hour = h12 === 12 ? 12 : h12 < 6 ? h12 + 12 : h12 < 10 && rand() < 0.5 ? h12 + 12 : h12;
  const right = { hour: h12, minute, text: form === "alt" ? words(hour, minute).alt : words(hour, minute).main, why: "" };
  const pool = slips(hour, minute, form);
  const wrong = [];
  while (wrong.length < 2 && pool.length) {
    const [o] = pool.splice(Math.floor(rand() * pool.length), 1);
    if (![right, ...wrong].some(q => matches(q.hour, q.minute, o.hour, o.minute))) wrong.push(o);
  }
  const options = [...wrong];
  const place = Math.floor(rand() * 3);
  options.splice(place, 0, right);
  return { t: at(hour, minute), form, options, right: place };
}

/** Why the reading is what it is, said after a right answer. */
export function sayReading(t, form = "main") {
  const { hour, minute } = split(t);
  const h12 = wrap(hour, 12) || 12;
  const next = (h12 % 12) + 1;
  if (minute === 0) return `Kim ngắn chỉ số ${h12}, kim dài chỉ số 12: đúng ${h12} giờ.`;
  if (form === "alt") return `Còn ${60 - minute} phút nữa là ${next} giờ, nên nói ${words(hour, minute).alt}.`;
  const long = minute % 5 ? `kim dài qua số ${faceNumber(minute - (minute % 5))} thêm ${minute % 5} vạch` : `kim dài chỉ số ${faceNumber(minute)}`;
  return `Kim ngắn đã qua số ${h12}, ${long}: ${words(hour, minute).main}.`;
}

// ---------- "Bao lâu?" ----------
const SPANS = {
  1: [["breakfast", at(6, 30), at(7), "ăn sáng"], ["play", at(16, 30), at(17, 30), "đá bóng"], ["lunch", at(11, 30), at(13), "nghỉ trưa"], ["sleep", at(21), at(6), "ngủ"]],
  2: [["bath", at(17, 50), at(18, 15), "tắm"], ["play", at(16, 35), at(17, 20), "đá bóng"], ["lunch", at(11, 10), at(13, 50), "nghỉ trưa"], ["sleep", at(20, 45), at(6, 5), "ngủ"]],
  3: [["breakfast", at(6, 18), at(6, 41), "ăn sáng"], ["read", at(19, 52), at(20, 39), "đọc sách"], ["lunch", at(11, 12), at(13, 45), "nghỉ trưa"], ["sleep", at(21, 8), at(6, 2), "ngủ"]],
};

/** From when to when, and three durations to guess from. */
export function spanQuestion(level, step) {
  const lv = SPANS[level] ? level : 1;
  const i = int(step, 0, SPANS[lv].length - 1);
  const [act, from, to, does] = SPANS[lv][i];
  const d = between(from, to);
  const [a, b] = [split(from), split(to)];
  const m = Math.abs(b.minute - a.minute);
  const wrong = [];
  // subtracting the numbers without thinking of 60 minutes, of 12 giờ, or of midnight
  for (const v of [Math.abs(b.hour - a.hour) * 60 + m, Math.abs((b.hour % 12) - (a.hour % 12)) * 60 + m, d + 60, d - 60, d + 30, d + 15]) {
    if (v > 0 && v < DAY && v !== d && !wrong.includes(v) && wrong.length < 2) wrong.push(v);
  }
  const options = [...wrong, d].sort((x, y) => x - y);
  return { act, does, from, to, d, options, right: options.indexOf(d) };
}

/** What the learner is told while the clock is not yet at the end time. */
export function saySpan(t, q) {
  if (t === q.to) return "ok";
  if (t % HALF === q.to % HALF) return `Hai kim đúng rồi, nhưng bây giờ là ${partOf(t)}. Quay tiếp tới ${spoken(q.to)}.`;
  const d = between(q.from, t);
  if (!d) return `Quay kim từ ${spoken(q.from)} tới ${spoken(q.to)}.`;
  return d < q.d ? `Đã qua ${duration(d)}. Chưa tới ${spoken(q.to)}, quay tiếp nhé!` : `Đã qua ${duration(d)}. Quá ${spoken(q.to)} rồi, quay lùi lại nhé!`;
}

// ---------- missions ----------
export const MISSIONS = {
  day: { label: "1. Quay kim cho đúng giờ", short: "Một ngày" },
  read: { label: "2. Mấy giờ rồi?", short: "Mấy giờ?" },
  span: { label: "3. Bao lâu?", short: "Bao lâu?" },
  free: { label: "Chơi tự do", short: "Tự do" },
};
export const GAMES = ["day", "read", "span"];

export const tasks = (mission, level) => (mission === "day" ? stops(level).length : mission === "read" ? READS : mission === "span" ? SPANS[level].length : 0);
export const finished = s => s.mission !== "free" && s.step >= tasks(s.mission, s.level);
/** One bit for each mission at each level. */
export const bitOf = (mission, level) => (GAMES.includes(mission) ? 1 << ((level - 1) * 3 + GAMES.indexOf(mission)) : 0);

/** The task on the card right now, or null in free play and after the last one. */
export function task(s) {
  if (s.mission === "free" || finished(s)) return null;
  if (s.mission === "day") return stops(s.level)[s.step];
  return s.mission === "read" ? readQuestion(s.level, s.round, s.step) : spanQuestion(s.level, s.step);
}

/** Put the clock where the current task begins. */
function place(s) {
  const q = task(s);
  if (s.mission === "day" && s.step === 0) setTime(s, lifeOf(s.level)[0].t);
  if (s.mission === "read" && q) setTime(s, q.t);
  if (s.mission === "span" && q) setTime(s, q.from);
}

/** Start a mission from its first task. Free play keeps the clock as it is. */
export function begin(s, mission, level = s.level) {
  s.mission = Object.hasOwn(MISSIONS, mission) ? mission : "free";
  s.level = LIVES[level] ? level : 1;
  s.step = 0;
  s.ok = false;
  s.guess = -1;
  if (s.mission === "read") s.round = (s.round + 1) % 1000;
  place(s);
}

/** On to the next task; sets the clock for it (in "day" the clock simply goes on). */
export function advance(s) {
  if (finished(s) || s.mission === "free") return;
  s.step++;
  s.ok = false;
  s.guess = -1;
  place(s);
}

/** Has the learner's clock solved the task at hand? Reading is solved by an answer, not by the clock. */
export function solvedByClock(s) {
  const q = task(s);
  if (!q || s.ok) return false;
  return (s.mission === "day" && now(s) === q.t) || (s.mission === "span" && now(s) === q.to);
}

/** Where counting starts, or null when no time is being measured. */
export function countFrom(s) {
  if (s.mission === "span") return task(s)?.from ?? null;
  return s.mission === "free" && s.counting ? s.start : null;
}

// ---------- untrusted state ----------
const known = (table, v, fallback) => (typeof v === "string" && Object.hasOwn(table, v) ? v : fallback);

/** Keep only known keys with usable values, and make them agree with each other. */
export function sanitize(incoming, base = initialState()) {
  const num = (key, lo, hi) => int(typeof incoming[key] === "number" && Number.isFinite(incoming[key]) ? incoming[key] : base[key], lo, hi);
  const bool = key => (typeof incoming[key] === "boolean" ? incoming[key] : base[key]);
  const s = {
    mission: known(MISSIONS, incoming.mission, base.mission),
    level: num("level", 1, 3),
    round: num("round", 0, 999),
    hour: num("hour", 0, 23),
    minute: num("minute", 0, 59),
    counting: bool("counting"),
    start: num("start", 0, DAY - 1),
    done: num("done", 0, 511),
    friend: known(FRIENDS, incoming.friend, base.friend),
    look: known(LOOKS, incoming.look, base.look),
    minuteNumbers: bool("minuteNumbers"),
    guess: num("guess", -1, 2),
    ok: bool("ok"),
  };
  s.step = num("step", 0, tasks(s.mission, s.level));
  const q = task(s);
  if (s.mission === "read" && q) {
    setTime(s, q.t); // the clock is the question
    if (s.ok) s.guess = q.right;
    else if (s.guess === q.right) s.guess = -1;
  } else if (s.mission === "span" && q) {
    s.ok = s.ok && now(s) === q.to;
  } else {
    s.ok = false;
    s.guess = -1;
  }
  return s;
}
