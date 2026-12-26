// Phases of the Moon (KHTN 6). The Moon goes once round its orbit in one synodic month of 29,5 days.
// θ is the Sun–Earth–Moon elongation measured from new moon: θ = 360°·day / 29,5.
// Seen from Earth, the lit fraction of the disc is k = (1 − cos θ) / 2.
//
// Two pictures of one situation:
//  - from space, above the North Pole: sunlight comes from the left, the Moon moves anticlockwise;
//  - from a yard in the northern hemisphere, facing south: east on the left, west on the right.
// Both are computed from θ alone, so they cannot disagree. The disc is drawn upright (north up);
// near the tropics the real Moon also lies tilted, which the sim says on screen.
//
// Clock times assume the Sun rises at 6 h and sets at 18 h and the Moon is up for 12 h: "about".

export const PERIOD = 29.5; // days, synodic month
const RAD = Math.PI / 180;

// Grade 6 textbook names (from memory); each covers 45° of θ, centred on 0°, 45°, …, 315°.
export const PHASES = [
  "Không trăng (trăng non)",
  "Trăng lưỡi liềm đầu tháng",
  "Trăng bán nguyệt đầu tháng",
  "Trăng khuyết đầu tháng",
  "Trăng tròn",
  "Trăng khuyết cuối tháng",
  "Trăng bán nguyệt cuối tháng",
  "Trăng lưỡi liềm cuối tháng",
];

export const SPEED = { min: 1, max: 8, step: 1 }; // days per second when the month runs by itself
export const LANTERNS = { star: "Đèn ông sao", carp: "Đèn cá chép", paper: "Đèn giấy xếp" };
export const FULL_MOONS = 12; // full moons in the shadow experiment, about one year

export const initialState = () => ({
  day: 3.9, // days since new moon
  speed: 4, // days per second while the month runs
  quiz: true, // a place on the orbit is marked "?": guess the shape before going there
  target: 4, // the marked place / asked phase, 0–7
  solved: false, // the asked place has been reached
  guess: "none", // "none" or "0" … "7": the phase the learner expects there
  mission: "none",
  photo: 6, // phase on the photo of mission "photo"
  shadow: false, // show the Earth's shadow and the view from the side
  month: 1, // which full moon of the shadow experiment, 1–12
  sun: true, // false = the imaginary switched-off Sun
  seen: 2, // bit i set: phase i is already on the learner's Moon calendar
  lantern: "star",
});

const mod = (x, m) => ((x % m) + m) % m;
const clamp = (v, lo, hi) => Math.min(hi, Math.max(lo, v));
const whole = (v, lo, hi, other) => (Number.isFinite(v) ? clamp(Math.round(v), lo, hi) : other);

/** Day folded into [0, 29,5); a forged NaN becomes 0. */
export const wrapDay = day => (Number.isFinite(day) ? mod(day, PERIOD) : 0);

/** Elongation θ in degrees, 0 ≤ θ < 360. */
export const angleOf = day => (360 * wrapDay(day)) / PERIOD;

/** Day of the month at elongation θ (degrees). */
export const dayOf = deg => (mod(deg, 360) / 360) * PERIOD;

/** Signed shortest way from angle b to angle a, −180 < result ≤ 180. */
export const turn = (a, b) => { const d = mod(a - b, 360); return d > 180 ? d - 360 : d; };

/** Fraction of the disc seen lit from Earth, 0 (new) to 1 (full). */
export const litFraction = deg => (1 - Math.cos(deg * RAD)) / 2;

/** What is really seen: nothing is lit when the Sun is switched off. */
export const seenLit = s => (s.sun === false ? 0 : litFraction(angleOf(s.day)));

/** Index into PHASES for elongation θ (degrees). */
export const phaseIndex = deg => Math.floor(mod(deg + 22.5, 360) / 45) % 8;
export const phaseOf = s => phaseIndex(angleOf(s.day));

/**
 * Which side of the disc is lit for an observer in the northern hemisphere:
 * "right" while waxing (0° < θ < 180°), "left" while waning, "none" at new moon, "all" at full moon.
 */
export function litSide(deg) {
  const a = mod(deg, 360);
  if (a < 1e-9 || 360 - a < 1e-9) return "none";
  if (Math.abs(a - 180) < 1e-9) return "all";
  return a < 180 ? "right" : "left";
}

// ---------- the view from space ----------
/** Where the Moon is, as a unit vector from the Earth: x to the right, y DOWN (canvas). The Sun is far to the left. */
export const moonDir = deg => ({ x: -Math.cos(deg * RAD), y: Math.sin(deg * RAD) });

/** Elongation of a canvas point seen from the Earth (dx to the right, dy down). */
export const angleAt = (dx, dy) => mod(Math.atan2(dy, -dx) / RAD, 360);

/** Degrees of the Moon's edge, seen from above, that are both sunlit and turned to the Earth: 0 (new) … 180 (full). */
export const sharedArc = deg => 180 - Math.abs(180 - mod(deg, 360));

// ---------- the view from the yard ----------
/**
 * Sunlight on the disc seen from Earth: > 0 where the Sun shines, 0 on the terminator.
 * x to the right and y up in units of the Moon's radius. Plain geometry of a ball: the Sun stands in the
 * direction (sin θ, 0, −cos θ), z towards the observer. The terminator x = cos θ·√(1 − y²) is half an ellipse.
 */
export function sunOn(x, y, deg) {
  const z = Math.sqrt(Math.max(0, 1 - x * x - y * y));
  return x * Math.sin(deg * RAD) - z * Math.cos(deg * RAD);
}

const hour = h => mod(h, 24);
export const moonRise = deg => hour(6 + mod(deg, 360) / 15); // h, about
export const moonTop = deg => hour(12 + mod(deg, 360) / 15); // highest
export const moonSet = deg => hour(18 + mod(deg, 360) / 15);

export const DUSK = 18.5; // h, dark enough after sunset
export const DAWN = 29.5; // 5 h 30 of the next morning
const LOW = 20; // degrees; closer to the Sun than this the Moon is lost at night

/**
 * The hour (18,5 … 29,5; 24 = midnight) at which the yard is shown: the dark hour when the Moon stands highest.
 * Around new moon there is no such hour, and the yard is shown at midnight.
 */
export function viewHour(deg) {
  const a = mod(deg, 360);
  if (a < LOW) return 24 - ((24 - DUSK) * a) / LOW;
  if (a > 360 - LOW) return 24 + ((DAWN - 24) * (360 - a)) / LOW;
  return clamp(12 + a / 15, DUSK, DAWN);
}

/** Hour angle of the Moon at that hour, degrees: 0 = highest, > 0 = to the west (right), < 0 = to the east. */
export const skyAngle = deg => turn(15 * (viewHour(deg) - 12), mod(deg, 360));

/** Height above the horizon, degrees (90 = highest). Below 0 the Moon has set or not risen yet. */
export const altitude = deg => 90 - Math.abs(skyAngle(deg));
export const moonUp = deg => altitude(deg) > 0;

// ---------- lunar calendar ----------
/** Lunar calendar date: mùng 1 at new moon, so full moon (day 14,75) falls on ngày 15. */
export const lunarDate = day => Math.floor(wrapDay(day)) + 1;

export const lunarLabel = day => {
  const d = lunarDate(day);
  return d <= 10 ? `mùng ${d}` : `ngày ${d}`;
};

// ---------- the Earth's shadow ----------
// Real angles seen from the Earth: the Moon's radius 0,26°, the shadow's radius at the Moon 0,70°,
// the orbit is tilted 5,1°. From one full moon to the next the Moon moves on by 30,67° against the
// line where its orbit crosses the Sun's plane (29,53 days out of an eclipse year of 346,6 days).
export const MOON_R = 0.26;
export const SHADOW_R = 0.7;
export const TILT = 5.1;
const STEP = (360 * 29.53) / 346.62;
const NODE_MONTH = 4; // the full moon that falls exactly on the crossing line in this made-up year
const SPREAD = 5.2; // drawing choice: along the orbit the shadow is stretched, so that the bite can be watched

export const monthOf = s => whole(s.month, 1, FULL_MOONS, 1);

/** How far above (+) or below (−) the middle of the shadow the full moon of this month passes, degrees. */
export const latitude = month => TILT * Math.sin((month - NODE_MONTH) * STEP * RAD);

/** 0 = outside the shadow, 1 = partly covered, 2 = completely in the shadow, at the moment of full moon. */
export function eclipseAt(month) {
  const b = Math.abs(latitude(month));
  return b < SHADOW_R - MOON_R ? 2 : b < SHADOW_R + MOON_R ? 1 : 0;
}

/**
 * The Earth's shadow on the disc seen from the yard, in Moon radii: centre (x right, y up) and radius r.
 * Null when it does not touch the Moon. Only in the shadow experiment; the other months are kept free of it.
 */
export function shadowOnDisc(s) {
  if (!s.shadow || s.sun === false) return null;
  const x = turn(angleOf(s.day), 180) / SPREAD;
  const y = -latitude(monthOf(s)) / MOON_R;
  const r = SHADOW_R / MOON_R;
  return Math.hypot(x, y) < r + 1 ? { x, y, r, total: Math.hypot(x, y) <= r - 1 } : null;
}

/** In the drawing from above: does the Moon stand in the strip behind the Earth? */
export const behindEarth = deg => Math.abs(turn(deg, 180)) <= 19.5;
export const inEclipse = s => s.shadow === true && s.sun !== false && isFull(s) && eclipseAt(monthOf(s)) > 0;

/** Next or previous full moon of the experiment, round and round. */
export const shiftMonth = (s, by) => (s.month = mod(monthOf(s) - 1 + by, FULL_MOONS) + 1);

export function setShadow(s, on) {
  s.shadow = on === true;
  if (!s.shadow) s.month = 1; // without the experiment no month has an eclipse
}

// ---------- guess first ----------
/** Asked phase index, safe against a forged state. */
export const targetOf = s => Math.min(7, Math.max(0, Math.floor(s.target) || 0));

export const matches = s => phaseIndex(angleOf(s.day)) === targetOf(s);
export const asking = s => s.quiz === true && s.solved !== true;
export const guessOf = s => (/^[0-7]$/.test(s.guess) ? Number(s.guess) : -1);

// The right shape, its mirror image, and what learners often expect instead.
const CHOICES = [[0, 1, 2, 4], [1, 2, 3, 7], [0, 2, 4, 6], [1, 3, 4, 5], [0, 2, 4, 6], [3, 4, 5, 7], [0, 2, 4, 6], [1, 5, 6, 7]];
export const choicesFor = target => CHOICES[target];

/** The month runs by itself: `dt` seconds at `speed` days per second. */
export function step(s, dt) {
  s.day = wrapDay(s.day + dt * s.speed);
}

/** A new asked phase, different from the current one; `random` returns numbers in [0, 1). */
export function newQuestion(s, random = Math.random) {
  const now = targetOf(s);
  s.target = (now + 1 + Math.floor(random() * 7)) % 8;
  s.solved = false;
  s.guess = "none";
  s.quiz = true;
  s.mission = "none";
  s.sun = true;
  setShadow(s, false);
  return s.target;
}

// ---------- the learner's calendar ----------
export const seenBits = s => whole(s.seen, 0, 255, 0);
export const hasSeen = (s, i) => (seenBits(s) >> i) % 2 === 1;
/** Put every phase met on the way from one angle by `by` degrees on the calendar. */
export function collect(s, from, by = 0) {
  let bits = seenBits(s);
  const n = Math.max(1, Math.ceil(Math.abs(by) / 10));
  for (let i = 0; i <= n; i++) bits |= 1 << phaseIndex(from + (by * i) / n);
  s.seen = bits;
  return bits;
}

// ---------- missions ----------
export const MISSIONS = {
  none: { label: "Chơi tự do", short: "" },
  lantern: { label: "1. Đêm Trung thu cần trăng tròn", short: "Rước đèn đêm rằm cần trăng tròn" },
  boat: { label: "2. Thuyền câu mực cần đêm tối", short: "Thuyền câu mực cần đêm không trăng" },
  photo: { label: "3. Tìm đêm chụp tấm ảnh", short: "Đặt Mặt Trăng để trăng trong sân giống tấm ảnh" },
  shadow: { label: "4. Bóng Trái Đất che trăng khi nào?", short: "Tìm một đêm bóng Trái Đất che được Mặt Trăng" },
};
const known = (table, key) => (typeof key === "string" && Object.hasOwn(table, key) ? key : "none");

const PHOTOS = [6, 1, 3, 7, 2, 5]; // every shape that has a lit side
export const PHOTO_ROOM = 12; // degrees
export const photoOf = s => (PHOTOS.includes(s.photo) ? s.photo : PHOTOS[0]);
export const nextPhoto = s => (s.photo = PHOTOS[(PHOTOS.indexOf(photoOf(s)) + 1) % PHOTOS.length]);

/** Rằm: the 15th or 16th, when at least 98 % of the disc is lit. */
export const isFull = s => { const d = lunarDate(s.day); return d === 15 || d === 16; };

/** Set the stage for a mission. "none" only leaves the mission. */
export function startMission(s, id) {
  s.mission = known(MISSIONS, id);
  s.quiz = false;
  s.guess = "none";
  if (s.mission === "none") return;
  s.sun = true;
  setShadow(s, s.mission === "shadow");
  s.day = { lantern: dayOf(45), boat: dayOf(135), photo: dayOf(180), shadow: dayOf(90) }[s.mission];
}

export function missionMet(s, id) {
  if (s.sun === false) return false;
  const deg = angleOf(s.day);
  if (id === "lantern") return isFull(s) && !shadowOnDisc(s);
  if (id === "boat") return !moonUp(deg);
  if (id === "photo") return Math.abs(turn(deg, 45 * photoOf(s))) <= PHOTO_ROOM;
  if (id === "shadow") return inEclipse(s);
  return false;
}

// ---------- words ----------
const num = n => n.toLocaleString("vi-VN", { maximumFractionDigits: 0 });
export const percent = k => `${num(k * 100)} %`;
export const clock = h => `${num(mod(Math.round(h), 24))} giờ`;
const SIDE = { right: "bên phải", left: "bên trái" };

/** When the Moon can be seen, in words. */
export function whenUp(deg) {
  if (!moonUp(deg)) return "Trăng mọc và lặn gần như cùng Mặt Trời, nên ban đêm không thấy.";
  return `Trăng mọc khoảng ${clock(moonRise(deg))}, lặn khoảng ${clock(moonSet(deg))}.`;
}

/** Where the Moon stands in the yard picture, and at what time. */
export function whereUp(deg) {
  const h = viewHour(deg);
  if (!moonUp(deg)) return "Suốt đêm không thấy trăng";
  const a = skyAngle(deg);
  const when = h < 20 ? "Chập tối" : h > 28 ? "Gần sáng" : Math.abs(h - 24) < 1 ? "Nửa đêm" : `Khoảng ${clock(h)}`;
  return `${when}, trăng ${a > 25 ? "ở phía tây" : a < -25 ? "ở phía đông" : "ở trên cao"}`;
}

/** Why the Moon has this shape: one or two short sentences. */
export function explain(s) {
  if (s.sun === false) return "Mặt Trời tắt thì trăng tối đen. Trăng không tự phát sáng, nó chỉ phản chiếu ánh sáng Mặt Trời.";
  const deg = angleOf(s.day);
  const i = phaseIndex(deg);
  if (s.shadow) return explainShadow(s);
  const side = SIDE[litSide(deg)];
  if (i === 0) return "Không trăng: nửa sáng quay về phía Mặt Trời. Nửa quay về phía ta là nửa tối.";
  if (i === 4) return "Trăng tròn: cả nửa sáng đang quay về phía ta.";
  if (i === 1 || i === 7) return `Trăng lưỡi liềm: ta chỉ thấy một dải mỏng của nửa sáng, ở ${side}.`;
  if (i === 2 || i === 6) return `Trăng bán nguyệt: ta nhìn từ phía bên, nên thấy sáng ${side}, tối bên kia.`;
  return `Trăng khuyết: gần hết nửa sáng quay về phía ta, sáng nhiều ở ${side}.`;
}

/** Why the asked place shows this shape, with an answer to the commonest wrong idea about it. */
export function afterGuess(s) {
  if (targetOf(s) === 4 && guessOf(s) === 0 && phaseOf(s) === 4) return "Trăng tròn: cả nửa sáng quay về phía ta. Sao Trái Đất không che mất nắng? Nhiệm vụ 4 sẽ trả lời.";
  return explain(s);
}

function explainShadow(s) {
  const deg = angleOf(s.day);
  if (!behindEarth(deg)) {
    const k = litFraction(deg);
    return `Mặt Trăng ở ngoài bóng Trái Đất mà ta vẫn ${k < 0.03 ? "không thấy trăng" : `chỉ thấy sáng ${percent(k)}`}. Vậy trăng khuyết không phải do bóng này.`;
  }
  if (!isFull(s) && shadowOnDisc(s)) return "Bóng Trái Đất đang che dần Mặt Trăng. Đưa nó tới đúng chỗ trăng tròn.";
  if (!isFull(s)) return "Mặt Trăng đang tới gần bóng Trái Đất. Đưa nó tới đúng chỗ trăng tròn xem sao.";
  const e = eclipseAt(monthOf(s));
  if (e) return `Nguyệt thực! Kỳ này Mặt Trăng đi ${e === 2 ? "lọt hẳn" : "một phần"} vào bóng Trái Đất nên tối đi, có màu đỏ sẫm.`;
  return `Nhìn từ bên cạnh: kỳ này Mặt Trăng đi phía ${latitude(monthOf(s)) > 0 ? "trên" : "dưới"} bóng, nên vẫn sáng tròn.`;
}

/** Mission not met yet: what the learner sees now, and which way to go. */
export function advise(s) {
  const deg = angleOf(s.day);
  const k = litFraction(deg);
  const waxing = deg < 180;
  if (s.sun === false) return "Mặt Trời đang tắt. Bật lại rồi làm tiếp nhé.";
  if (s.mission === "lantern") {
    if (phaseIndex(deg) === 0) return "Tối quá! Mặt Trăng ở phía Mặt Trời thì nửa sáng quay lưng lại với ta.";
    return `Trăng mới sáng ${percent(k)}. ${waxing ? "Kéo tiếp cho cả nửa sáng quay về phía Trái Đất." : "Đã qua rằm rồi, kéo lùi lại một chút."}`;
  }
  if (s.mission === "boat") {
    if (phaseIndex(deg) === 4) return "Trăng sáng suốt đêm nên mực không tìm đến đèn. Cần đêm tối hẳn.";
    return waxing
      ? `Đầu đêm còn trăng, tới khoảng ${clock(moonSet(deg))} mới lặn. Cần đêm tối hẳn.`
      : `Từ khoảng ${clock(moonRise(deg))} trăng mọc, trời lại sáng. Cần đêm tối hẳn.`;
  }
  if (s.mission === "photo") {
    const goal = 45 * photoOf(s);
    const want = SIDE[litSide(goal)];
    if (!moonUp(deg)) return `Đêm nay không thấy trăng. Trong ảnh, trăng sáng ${want}.`;
    if (Math.abs(turn(deg, 180)) < 9) return `Đang là trăng tròn. Trong ảnh, trăng chỉ sáng nhiều ở ${want}.`;
    if (litSide(deg) !== litSide(goal)) return `Trong sân trăng sáng ${SIDE[litSide(deg)]}, còn trong ảnh sáng ${want}. Thử phía bên kia Trái Đất.`;
    return `Đúng bên rồi, nhưng trong ảnh trăng sáng ${litFraction(goal) > k ? "nhiều" : "ít"} hơn. Kéo thêm một chút.`;
  }
  if (s.mission === "shadow" && isFull(s)) return `${explain(s)} Bấm › để thử kỳ trăng tròn khác.`;
  return explain(s);
}

/** The mission has just been met. */
export function praise(s) {
  if (s.mission === "lantern") return "Trăng tròn rồi, rước đèn thôi! Cả nửa sáng quay về phía ta.";
  if (s.mission === "boat") return "Trời tối hẳn, thuyền lên đèn câu mực! Mặt Trăng ở phía Mặt Trời nên quay nửa tối về phía ta.";
  if (s.mission === "photo") return `Giống tấm ảnh! Đó là ${PHASES[photoOf(s)].toLowerCase()}, khoảng ${lunarLabel(dayOf(45 * photoOf(s)))} âm lịch.`;
  if (s.mission === "shadow") return "Nguyệt thực! Bóng Trái Đất chỉ che được lúc trăng tròn, và hiếm khi trúng. Trăng khuyết hằng tháng không phải do bóng này.";
  return explain(s);
}

// ---------- true sizes, for whoever asks ----------
export const REAL = { earth: 12742, moon: 3474, distance: 384400 }; // km
/** If the Earth were a ball of `cm` centimetres: the Moon's diameter (cm) and distance (m). */
export const scaleModel = cm => ({ moon: (cm * REAL.moon) / REAL.earth, distance: (cm * REAL.distance) / REAL.earth / 100 });

// ---------- untrusted state ----------
export function sanitize(incoming, base = initialState()) {
  const flag = key => (typeof incoming[key] === "boolean" ? incoming[key] : base[key]);
  const n = (key, lo, hi) => (typeof incoming[key] === "number" ? whole(incoming[key], lo, hi, base[key]) : base[key]);
  const out = {
    day: typeof incoming.day === "number" && Number.isFinite(incoming.day) ? wrapDay(incoming.day) : base.day,
    speed: n("speed", SPEED.min, SPEED.max),
    quiz: flag("quiz"),
    target: n("target", 0, 7),
    solved: flag("solved"),
    guess: typeof incoming.guess === "string" && /^[0-7]$/.test(incoming.guess) ? incoming.guess : "none",
    mission: known(MISSIONS, incoming.mission),
    photo: PHOTOS.includes(incoming.photo) ? incoming.photo : base.photo,
    shadow: flag("shadow"),
    month: n("month", 1, FULL_MOONS),
    sun: flag("sun"),
    seen: n("seen", 0, 255),
    lantern: typeof incoming.lantern === "string" && Object.hasOwn(LANTERNS, incoming.lantern) ? incoming.lantern : base.lantern,
  };
  if (out.mission !== "none") out.quiz = false; // one task at a time
  if (!asking(out)) out.guess = "none";
  if (!out.shadow) out.month = 1;
  return out;
}
