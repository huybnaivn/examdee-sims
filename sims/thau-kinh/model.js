// A tiny cinema with one thin lens. A glowing film, the lens and a cloth screen stand on a 100 cm bench.
// Lengths in cm, x along the bench, light travels to +x, y up from the principal axis.
//
// Sign convention of the Vietnamese textbook: f > 0 converging, f < 0 diverging; d > 0 real object;
// d′ > 0 real image, d′ < 0 virtual image; k = −d′/d. In grade 9 the signs are left out and the image is
// described in words (thật/ảo, cùng chiều/ngược chiều, lớn hơn/nhỏ hơn), see `signs`.
//
// Ideal thin lens: no aberration, and light that passes outside the lens is ignored.

export const BENCH = { length: 100, gap: 5 }; // gap: the stands never come closer than this
export const RANGE = {
  film: { min: 0, max: 75, step: 0.5 },
  lens: { min: 20, max: 80, step: 0.5 },
  screen: { min: 25, max: 100, step: 0.1 },
  focal: { min: 8, max: 20, step: 1 }, // |f|
  diameter: { min: 5, max: 10, step: 1 }, // of the lens
  cover: { min: 0, max: 1, step: 0.05 }, // share of the lens diameter hidden by the blind, from the top
  point: { min: -1, max: 1, step: 0.1 }, // where on the film the drawn rays start: 1 top edge, −1 bottom edge
  probe: { min: 1, max: 60, step: 0.5 }, // how far behind the lens the rays are extended by hand
  answer: { min: 5, max: 40, step: 0.5 },
};
export const FILM = { w: 16 / 3, h: 4 };
export const CLOTH = { w: 16, h: 12 };
export const FAR_ANGLE = 0.25; // rad, height of the view outside the window as seen from the lens
export const EYE_X = 100; // the eye looks along the axis from the right end of the bench
export const PUPIL = 0.4; // cm
export const NEAR = 12; // cm, closest distance at which a young eye still sees clearly
export const BLUR_OK = 0.25; // cm, a picture whose blur circle is no wider than this counts as sharp
export const MAGNET = 0.8; // cm, a dragged screen settles on the sharp place when it is this close
export const SAME = 0.05; // sizes within 5 % count as the wanted size
export const PROBE_OK = 0.75; // cm

const EPS = 1e-9;
const clamp = (v, lo, hi) => Math.min(hi, Math.max(lo, v));
const tidy = v => Math.round(v * 1000) / 1000; // positions are multiples of 0,1 cm: no floating-point dust in d
export const within = (v, { min, max, step }) => {
  const n = Number.isFinite(v) ? v : min;
  return tidy(clamp(min + Math.round((clamp(n, min, max) - min) / step) * step, min, max));
};
const known = (table, key, other) => (typeof key === "string" && Object.hasOwn(table, key) ? key : other);

export const PICTURES = { rooster: "Gà trống gọi nắng", carp: "Cá chép vờn trăng", hello: "Chữ XIN CHÀO" };
export const LENS_TYPES = { converging: "Thấu kính hội tụ", diverging: "Thấu kính phân kì" };
const SOURCES = { slide: 1, far: 1 };
const RAYS = { both: 1, beam: 1, three: 1, none: 1 };
const GUESSES = { none: 0, a: 1, b: 2, c: 3 };

export const MISSIONS = {
  rumour: { label: "1. Tin đồn ở rạp: đúng hay sai?", short: "Tin đồn ở rạp" },
  twin: { label: "2. Chiếu ảnh to đúng bằng phim", short: "Ảnh to đúng bằng phim" },
  double: { label: "3. Phóng to gấp đôi, đúng chiều", short: "Phóng to gấp đôi, đúng chiều" },
  ghost: { label: "4. Ảnh trốn ở đâu?", short: "Ảnh trốn ở đâu?" },
  mystery: { label: "5. Thấu kính bí ẩn: tìm tiêu cự", short: "Thấu kính bí ẩn" },
  none: { label: "Chiếu tự do", short: "Chiếu tự do" },
};
export const MISSION_IDS = Object.keys(MISSIONS).filter(id => id !== "none");

// Focal lengths of the unknown lenses, cm. Never put one in a text, an event or a readout before it is found.
const MYSTERY = [12, 9, 16, 14, 18];
export const MYSTERY_COUNT = MYSTERY.length;

export const initialState = () => ({
  mission: "rumour",
  film: 20, lens: 38, screen: 74, // positions on the bench, cm
  screenOn: true, // false: the screen is put away and we look through the lens instead
  source: "slide", // "far": the view outside the window, very far away
  picture: "rooster",
  turned: false, // the film is turned half a turn in its holder
  lensType: "converging",
  focal: 12, // |f|, cm
  diameter: 10, // cm
  cover: 0,
  point: 1,
  rays: "both",
  signs: false, // grade 11: show signed d′ and k
  rumourNo: 1,
  guess: "none",
  busted: 0, // bit n−1: rumour n has been tested
  probe: 4,
  mysteryNo: 1,
  answer: 20,
  solved: false,
  done: 0, // bit n−1: mission n has been finished
});

// ---------- the lens ----------
export const lensHidden = s => s.mission === "mystery" && !s.solved;

/** Signed focal length f. */
export const focalLength = s =>
  s.mission === "mystery" ? MYSTERY[within(s.mysteryNo, { min: 1, max: MYSTERY.length, step: 1 }) - 1]
  : s.lensType === "diverging" ? -s.focal : s.focal;

// the unknown lens is always used fully open, so that a sharp picture gives f to better than 0,5 cm
export const diameterOf = s => (s.mission === "mystery" ? 10 : s.diameter);
export const coverOf = s => (s.mission === "mystery" ? 0 : s.cover);

/** d, object to lens. Infinity for the view outside the window. */
export const objectDistance = s => (s.source === "far" ? Infinity : tidy(s.lens - s.film));
/** Lens to screen. It equals d′ only when the picture is sharp. */
export const screenDistance = s => tidy(s.screen - s.lens);

/** d′ from 1/f = 1/d + 1/d′. Infinity when the object sits on the focal point. */
export function imageDistance(s) {
  const f = focalLength(s);
  const d = objectDistance(s);
  if (d === Infinity) return f;
  return d === f ? Infinity : (d * f) / (d - f);
}

/** 1/d′, the vergence of the light leaving the lens (1/cm). No singularity: 0 when the image is at infinity. */
export const outgoing = s => 1 / focalLength(s) - 1 / objectDistance(s);

/** k = −d′/d = f/(f − d). Positive: upright image. */
export function magnification(s) {
  const f = focalLength(s);
  const d = objectDistance(s);
  if (d === Infinity) return f > 0 ? -0 : 0;
  return d === f ? -Infinity : f / (f - d);
}

/** Signed height of the whole image, cm. */
export const imageHeight = s =>
  s.source === "far" ? -focalLength(s) * FAR_ANGLE : magnification(s) * FILM.h;

export function describe(s) {
  const di = imageDistance(s);
  if (!Number.isFinite(di)) return { atInfinity: true };
  const k = Math.abs(magnification(s));
  const size = Math.abs(k - 1) < EPS ? "equal" : k > 1 ? "larger" : "smaller";
  return { atInfinity: false, real: di > 0, upright: di < 0, size };
}

/** Height of the drawn object point above the axis (the direction angle × 1 cm for the far view). */
export const pointHeight = s => (s.point * FILM.h) / 2;
const farSlope = s => (s.point * FAR_ANGLE) / 2;
/** Image of the drawn point: { x, y } from the lens centre. Null when it is at infinity. */
export function imagePoint(s) {
  const x = imageDistance(s);
  if (!Number.isFinite(x)) return null;
  return { x, y: s.source === "far" ? -farSlope(s) * x : magnification(s) * pointHeight(s) };
}

/** The ray from the drawn point (height `from`) that meets the lens at height u: slopes before and after. */
export function rayAt(s, u, from = pointHeight(s)) {
  const before = s.source === "far" ? -(from / (FILM.h / 2)) * (FAR_ANGLE / 2) : (u - from) / objectDistance(s);
  return { y: u, before, slope: before - u / focalLength(s) };
}

/**
 * The three special rays from the drawn point. Each is { n, y, before, slope, hits, open }: y is where it
 * meets the plane of the lens, slope is its slope afterwards.
 *  1. parallel to the axis, then through (or away from) the image focus F′
 *  2. through the optical centre, undeviated
 *  3. through (or towards) the object focus F, then parallel to the axis
 * `hits` false: it passes beside the lens, so it only serves the construction. `open` false: the blind stops it.
 * Ray 3 does not exist when the object is on the focal point; ray 1 does not exist for the far view.
 */
export function principalRays(s) {
  const f = focalLength(s);
  const y = pointHeight(s);
  const list = [];
  if (s.source === "far") list.push([2, 0], [3, -farSlope(s) * f]);
  else {
    list.push([1, y], [2, 0]);
    if (objectDistance(s) !== f) list.push([3, (y * f) / (f - objectDistance(s))]);
  }
  return list.map(([n, u]) => ({ n, ...rayAt(s, u), hits: Math.abs(u) <= diameterOf(s) / 2 + EPS, open: isOpen(s, 0, u) }));
}

// ---------- the part of the lens that is in use ----------
/** Upper edge of the uncovered part. */
export const openTop = s => diameterOf(s) * (0.5 - coverOf(s));
/** Is this spot of the lens (across, up) inside the rim and not covered? */
export const isOpen = (s, across, up) =>
  coverOf(s) < 1 && Math.hypot(across, up) <= diameterOf(s) / 2 + EPS && up <= openTop(s) + EPS;

/** Uncovered share of the lens area, 0…1 (a circular segment). */
export function openShare(s) {
  const c = clamp(coverOf(s), 0, 1);
  return clamp(1 - (Math.acos(1 - 2 * c) - (1 - 2 * c) * 2 * Math.sqrt(c * (1 - c))) / Math.PI, 0, 1);
}
/** Widest extent of the uncovered part, cm: the diameter itself until more than half is covered. */
export function openWidth(s) {
  const c = coverOf(s);
  return c <= 0.5 ? diameterOf(s) : 2 * diameterOf(s) * Math.sqrt(Math.max(0, c * (1 - c)));
}
/** Light through the lens compared with a fully open 10 cm lens (1 = the same). */
export const gathered = s => openShare(s) * (diameterOf(s) / 10) ** 2;
const GOLDEN = Math.PI * (3 - Math.sqrt(5));
/** Up to `n` spots spread evenly over the uncovered part: { across, up }. Empty when all is covered. */
export function openSpots(s, n = 40) {
  if (openShare(s) < 1e-6) return [];
  const total = Math.ceil(n / Math.max(openShare(s), 0.02));
  const R = diameterOf(s) / 2;
  const out = [];
  for (let i = 0; i < total; i++) {
    const r = R * Math.sqrt((i + 0.5) / total);
    const spot = { across: r * Math.cos(i * GOLDEN), up: r * Math.sin(i * GOLDEN) };
    if (isOpen(s, spot.across, spot.up)) out.push(spot);
  }
  return out;
}

// ---------- what falls on the screen ----------
/**
 * Every spot of the lens throws the whole picture, scaled by −(lens–screen)/d. The pictures of two spots a
 * distance u apart are shifted by u·shift on the screen; they coincide (shift = 0) only at the image.
 */
export function onScreen(s) {
  const x = screenDistance(s);
  const shift = 1 - x * outgoing(s);
  const blur = openWidth(s) * Math.abs(shift); // = aperture · |screen − image| / image distance
  const lit = openShare(s) > 1e-6;
  return {
    scale: s.source === "far" ? (FAR_ANGLE * x) / FILM.h : x / objectDistance(s),
    shift, blur, lit,
    sharp: s.screenOn && lit && outgoing(s) > 0 && blur <= BLUR_OK + EPS,
  };
}
export const isSharp = s => onScreen(s).sharp;

/** Light per cm² on the screen compared with a fully open 10 cm lens and a screen 30 cm away: area / distance². */
export const lightLevel = s => gathered(s) / (screenDistance(s) / 30) ** 2;
/** How bright the picture is drawn, 0…1. Compressed so that faint pictures stay visible: only an illustration. */
export const glow = s => clamp(0.82 * openShare(s) ** 0.8 * (diameterOf(s) / 10) ** 0.8 * (30 / screenDistance(s)) ** 0.35, 0, 1);

// ---------- looking through the lens from the end of the bench ----------
/** scale: size of the film as it appears in the plane of the lens (+ upright); clear: the eye can focus on it. */
export function look(s) {
  const E = EYE_X - s.lens;
  const di = imageDistance(s);
  const toImage = Number.isFinite(di) ? E - di : Infinity; // distance from the eye, negative: behind the eye
  const v = toImage === Infinity ? 0 : 1 / (toImage || 1e-6);
  const off = Math.max(0, v - 1 / NEAR, -v);
  const scale = s.source === "far"
    ? (FAR_ANGLE * E) / (1 - E / focalLength(s) || 1e-6) / FILM.h
    : E / (objectDistance(s) + E - (E * objectDistance(s)) / focalLength(s) || 1e-6);
  return { scale, clear: off < EPS, blur: PUPIL * E * off, eye: E };
}

// ---------- extending the rays backwards ----------
/** Distance between the extended rays `back` cm behind the lens. 0 where they all meet: at the virtual image. */
export function rayGap(s, back) {
  const at = principalRays(s).map(r => r.y - r.slope * back);
  return Math.max(...at) - Math.min(...at);
}
export const isVirtual = s => imageDistance(s) < 0;
export const probeHits = s => isVirtual(s) && Math.abs(s.probe + imageDistance(s)) <= PROBE_OK + EPS;

// ---------- moving the stands ----------
/** Move a stand, respecting the bench and its neighbours. A dragged screen settles on a sharp place nearby. */
export function moveTo(s, part, x, magnet = false) {
  const film = s.source === "slide";
  if (part === "film") s.film = within(Math.min(x, s.lens - BENCH.gap), RANGE.film);
  if (part === "lens") {
    const lo = Math.max(RANGE.lens.min, film ? s.film + BENCH.gap : 0);
    const hi = Math.min(RANGE.lens.max, s.screenOn ? s.screen - BENCH.gap : RANGE.lens.max);
    // the screen moves by 0,1 cm, so its limit may fall between two marks of the lens
    s.lens = within(Math.floor(clamp(x, lo, hi) / 0.5 + 0.5) * 0.5, RANGE.lens);
    if (s.lens > hi) s.lens = tidy(s.lens - 0.5);
    if (!film) s.film = within(Math.min(s.film, s.lens - BENCH.gap), RANGE.film);
    if (!s.screenOn) s.screen = within(Math.max(s.screen, s.lens + BENCH.gap), RANGE.screen);
    s.probe = within(Math.min(s.probe, s.lens), RANGE.probe);
  }
  if (part === "screen") {
    const best = s.lens + imageDistance(s);
    if (magnet && Math.abs(x - best) <= MAGNET) x = best;
    s.screen = within(clamp(x, s.lens + BENCH.gap, BENCH.length), RANGE.screen);
  }
  return s[part];
}
export const setProbe = (s, back) => (s.probe = within(Math.min(back, s.lens), RANGE.probe));

// ---------- words ----------
const num = (n, digits = 1) => (Math.abs(n) < 0.5 * 10 ** -digits ? 0 : n).toLocaleString("vi-VN", { maximumFractionDigits: digits }).replace("-", "−");
/** A length for reading: centimetres, and metres when it is far off the bench. */
export const len = v => (!Number.isFinite(v) ? "vô cực" : Math.abs(v) >= 100 ? `${num(v / 100)} m` : `${num(v)} cm`);

/** What is wrong with the picture on the screen, or "sharp". */
export function where(s) {
  if (openShare(s) < 1e-6) return "dark";
  if (!s.screenOn) return "stowed";
  if (isSharp(s)) return "sharp";
  const di = imageDistance(s);
  if (di === Infinity) return "infinity";
  if (di < 0) return "virtual";
  if (s.lens + di > BENCH.length) return "off";
  return di < screenDistance(s) ? "before" : "after";
}

const DARK = "Che kín thấu kính rồi: không còn ánh sáng nào tới màn. Mở bớt tấm che ra.";
const SIZE = { larger: "lớn hơn vật", smaller: "nhỏ hơn vật", equal: "bằng vật" };

/** How to get a sharp picture from here. Not for the unknown lens: it says on which side the image is. */
function focusHelp(s) {
  switch (where(s)) {
    case "dark": return DARK;
    case "stowed": return "Dựng màn lên để hứng ảnh.";
    case "infinity": return "Phim ở đúng tiêu điểm F: tia ló song song, không gặp nhau. Kéo phim ra xa kính hơn.";
    case "virtual": return focalLength(s) < 0
      ? "Thấu kính phân kì làm tia ló loe ra: không có ảnh trên màn."
      : "Phim ở gần kính hơn tiêu điểm F: tia ló loe ra, không có ảnh trên màn. Kéo phim ra xa kính hơn.";
    case "off": return "Chỗ các tia gặp nhau ở ngoài đầu ray. Kéo phim ra xa thấu kính hơn.";
    case "before": return "Ảnh nhòe: các tia gặp nhau trước màn rồi loe ra. Kéo màn lại gần thấu kính hơn.";
    case "after": return "Ảnh nhòe: tới màn mà các tia chưa gặp nhau. Kéo màn ra xa thấu kính hơn.";
    default: return "";
  }
}

/** What we see when the screen is put away. */
function lookHelp(s) {
  if (openShare(s) < 1e-6) return "Che kín thấu kính rồi nên không nhìn qua được. Mở bớt tấm che ra.";
  const o = describe(s);
  if (o.atInfinity) return "Vật ở đúng tiêu điểm F: tia ló song song, ảnh ở vô cực. Nhìn qua kính vẫn thấy rõ.";
  const di = imageDistance(s);
  if (!o.real) return `Nhìn qua kính thấy ảnh ảo: cùng chiều, ${s.source === "far" ? "nhỏ hơn vật" : SIZE[o.size]}. Ảnh ở cùng phía với vật, cách kính ${len(-di)}.`;
  return look(s).clear
    ? `Không có màn, ảnh thật vẫn ở đó: treo giữa không khí, cách kính ${len(di)}, ngược chiều với vật.`
    : `Ảnh thật vẫn ở cách kính ${len(di)}, nhưng quá gần mắt hoặc ở sau mắt nên mắt nhìn không rõ.`;
}

/** The free scene: kind of image and why. */
function plain(s) {
  if (!s.screenOn) return lookHelp(s);
  if (where(s) !== "sharp") {
    if (where(s) !== "virtual") return s.source === "far" && where(s) !== "dark" ? "Vật ở rất xa: chùm tia tới song song, gặp nhau ngay tại F′. Kéo màn tới F′." : focusHelp(s);
    return focalLength(s) < 0
      ? "Thấu kính phân kì: tia ló loe ra nên không có ảnh trên màn. Cất màn, nhìn qua kính sẽ thấy ảnh ảo nhỏ hơn vật."
      : "Vật ở trong khoảng tiêu cự (d < f): không có ảnh trên màn. Cất màn, nhìn qua kính sẽ thấy ảnh ảo lớn hơn vật.";
  }
  if (s.source === "far") return `Vật ở rất xa: ảnh thật, ngược chiều, rất nhỏ so với vật và nằm ngay tại F′, cách kính ${len(imageDistance(s))}.`;
  const o = describe(s);
  const why = { larger: "d nằm giữa f và 2f", smaller: "d lớn hơn 2f", equal: "d = 2f" }[o.size];
  return `Rõ nét! Ảnh thật, ngược chiều, ${SIZE[o.size]} vì ${why}. Ảnh cao ${num(Math.abs(imageHeight(s)))} cm, phim cao ${num(FILM.h)} cm.`;
}

// ---------- mission 1: rumours ----------
// truth: number of the right option. how: what to do. why: the lesson, true whatever the learner does next.
export const RUMOURS = [
  {
    ask: "Nghe đồn: “Che nửa thấu kính thì mất nửa ảnh.” Em đoán xem?",
    options: ["Mất nửa ảnh", "Còn đủ ảnh, tối hơn", "Không đổi gì"], truth: 2,
    how: "Thử ngay: nắm vòng vàng trên đỉnh kính, kéo tấm che xuống khoảng một nửa.",
    why: "Vẫn đủ ảnh, chỉ tối hơn: mỗi điểm của phim chiếu sáng khắp mặt kính, nên phần kính còn lại vẫn tạo được cả ảnh.",
    go: "Che nửa kính", set: {},
    met: s => isSharp(s) && s.cover >= 0.4 && s.cover <= 0.9,
  },
  {
    ask: "Nghe đồn: “Thấu kính to hơn thì cho ảnh to hơn.” Hai kính có cùng tiêu cự, em đoán xem?",
    options: ["Ảnh to hơn", "Ảnh nhỏ hơn", "Vẫn cỡ cũ, sáng hơn"], truth: 3,
    how: "Thử ngay: thay chiếc kính nhỏ này bằng kính to hơn, cùng tiêu cự, rồi so với khung vàng.",
    why: "Ảnh vẫn cỡ cũ: d và f không đổi thì cỡ ảnh không đổi. Kính to hứng nhiều ánh sáng hơn nên ảnh sáng hơn.",
    go: "Thay kính to hơn", set: { diameter: 5 },
    met: s => isSharp(s) && s.diameter >= 9,
  },
  {
    ask: "Nghe đồn: “Cất màn đi thì không còn ảnh.” Em đoán xem?",
    options: ["Ảnh vẫn ở chỗ cũ", "Không còn ảnh nữa", "Ảnh lùi về thấu kính"], truth: 1,
    how: "Thử ngay: cất màn đi, rồi ghé mắt từ cuối ray nhìn về phía thấu kính.",
    why: "Ảnh thật vẫn ở chỗ cũ: các tia vẫn gặp nhau ở đó. Màn chỉ hắt ánh sáng ra để cả rạp cùng xem.",
    go: "Cất màn", set: { film: 18, lens: 38, screen: 58, focal: 10 },
    met: s => !s.screenOn && imageDistance(s) > 0 && Number.isFinite(imageDistance(s)) && openShare(s) > 0.05 && look(s).clear,
  },
  {
    ask: "Nghe đồn: “Ảnh rõ lúc nào cũng nằm ở F′.” Đẩy phim lại gần kính hơn thì chỗ ảnh rõ sẽ thế nào?",
    options: ["Chạy tới đúng F′", "Lùi ra xa kính", "Lại gần kính hơn"], truth: 2,
    how: "Thử ngay: kéo phim vào sát mốc 2F, rồi kéo màn tìm lại chỗ ảnh rõ.",
    why: "Phim càng lại gần F, ảnh thật càng lùi ra xa kính. Ảnh chỉ nằm ngay tại F′ khi vật ở rất xa.",
    go: "", set: { film: 5, lens: 55, screen: 70.8, focal: 12 },
    met: s => isSharp(s) && s.source === "slide" && objectDistance(s) <= 2.2 * focalLength(s),
  },
  {
    ask: "Nghe đồn: “Thấu kính phân kì cũng chiếu được phim lên màn.” Em đoán xem?",
    options: ["Được, nếu màn đúng chỗ", "Chỉ khi phim ở xa", "Không bao giờ"], truth: 3,
    how: "Thử ngay: kéo màn tới ba chỗ cách xa nhau để tìm ảnh rõ.",
    why: "Tia ló của thấu kính phân kì luôn loe ra, không gặp nhau: màn không hứng được ảnh. Chỉ nhìn qua kính mới thấy ảnh ảo.",
    go: "", set: { lensType: "diverging", film: 20, lens: 44, screen: 78 },
    met: (s, tries = 0) => s.lensType === "diverging" && s.source === "slide" && tries >= 3,
  },
];
export const TRY_APART = 8; // cm between two places of the screen that count as different tries

const rumourOf = s => RUMOURS[within(s.rumourNo, { min: 1, max: RUMOURS.length, step: 1 }) - 1];
export const rumourTold = s => (s.busted & (1 << (s.rumourNo - 1))) !== 0;
export const rumourPhase = s => (rumourTold(s) ? "told" : s.guess === "none" ? "ask" : "test");
export const guessNo = s => GUESSES[known(GUESSES, s.guess, "none")];
export const allRumours = s => s.busted === (1 << RUMOURS.length) - 1;

const TABLE = { source: "slide", screenOn: true, turned: false, lensType: "converging", focal: 12, diameter: 10, cover: 0, point: 1, probe: 4 };
export function setRumour(s, no) {
  s.rumourNo = within(no, { min: 1, max: RUMOURS.length, step: 1 });
  Object.assign(s, TABLE, { film: 20, lens: 38, screen: 74 }, rumourOf(s).set);
  s.guess = "none";
}
/** Remember three places of the screen that are far enough apart. Returns how many there are now. */
export function countTry(tries, x) {
  if (tries.length < 3 && tries.every(t => Math.abs(t - x) >= TRY_APART - EPS)) tries.push(x);
  return tries.length;
}

// ---------- mission 5: the unknown lens ----------
export const canAnswer = s => s.mission === "mystery" && !s.solved && isSharp(s);
/** f worked out from what the learner can read on the bench, with a sharp picture. */
export const measuredFocal = s => {
  const [d, x] = [objectDistance(s), screenDistance(s)];
  return d === Infinity ? x : (d * x) / (d + x);
};
/** Four answers, smallest first: the right one and the usual slips. */
export function focalChoices(s) {
  const f = focalLength(s);
  const [d, x] = [objectDistance(s), screenDistance(s)];
  const lower = [[f - 3, f - 6], [f - 3], []][s.mysteryNo % 3]; // so that the right one is not always the first in the row
  const slips = [...(d === Infinity ? [x * 2, ...lower, x / 2, x + 5] : [x, ...lower, x / 2, (d + x) / 2, d / 2, d, d + x]), f + 4, f - 3, f + 8, f + 11];
  const out = [f];
  for (const v of slips.map(Math.round)) if (out.length < 4 && v >= RANGE.answer.min && v <= RANGE.answer.max && out.every(o => Math.abs(o - v) >= 2)) out.push(v);
  return out.sort((a, b) => a - b);
}
/** Check an answer: any method that reads the bench correctly lands within 0,5 cm. */
export function answerFocal(s, v) {
  if (!canAnswer(s) || !(Math.abs(v - focalLength(s)) <= 0.5 + EPS)) return false;
  s.solved = true;
  return true;
}
/** After a wrong answer: which slip it looks like, or a method. Never the number itself. */
export function answerHint(s, v) {
  const [d, x] = [objectDistance(s), screenDistance(s)];
  if (d === Infinity) return "Chưa đúng. Vật ở rất xa thì ảnh rõ nằm ngay tại F′. Vậy khoảng nào trên ray chính là f?";
  if (Math.abs(v - x) <= 0.75) return `Chưa đúng: ${num(x)} cm là khoảng từ kính tới ảnh (d′). Nó chỉ bằng f khi vật ở rất xa.`;
  if (Math.abs(v - d) <= 0.75) return `Chưa đúng: ${num(d)} cm là khoảng từ phim tới kính (d), chưa phải f.`;
  if (Math.abs(Math.abs(x / d) - 1) <= SAME) return "Chưa đúng. Ảnh to bằng phim nghĩa là d = d′ = 2f. Vậy f là bao nhiêu?";
  return "Chưa đúng. Dùng 1/f = 1/d + 1/d′, hoặc chiếu cảnh ở xa: khi đó kính–màn chính là f.";
}
export function nextMystery(s) {
  s.mysteryNo = (s.mysteryNo % MYSTERY.length) + 1;
  s.solved = false;
  s.answer = initialState().answer;
  Object.assign(s, TABLE, { film: 10, lens: 45, screen: 85 });
}
function solvedText(s) {
  const f = num(focalLength(s));
  if (!isSharp(s)) return `Đúng, f = ${f} cm. Bây giờ kính hết bí ẩn: F, F′ và các tia đã hiện ra.`;
  if (s.source === "far") return `Đúng, f = ${f} cm! Vật ở rất xa thì ảnh nằm ngay tại F′, nên khoảng kính–màn chính là tiêu cự.`;
  const [d, x] = [objectDistance(s), screenDistance(s)];
  if (Math.abs(x / d - 1) <= SAME) return `Đúng, f = ${f} cm! Ảnh to bằng phim khi d = d′ = 2f, nên tiêu cự bằng nửa khoảng đó.`;
  return `Đúng, f = ${f} cm! Từ 1/f = 1/d + 1/d′ suy ra f = ${num(d)} × ${num(x)} : (${num(d)} + ${num(x)}) ≈ ${num(measuredFocal(s))} cm.`;
}

// ---------- missions ----------
const SETUP = {
  twin: { film: 9, lens: 45, screen: 77 },
  double: { film: 12, lens: 40, screen: 84, focal: 10 },
  ghost: { film: 37, lens: 45, screen: 75, focal: 15 },
  mystery: { film: 10, lens: 45, screen: 85 },
};
/** Lay the bench out for a mission. "none" leaves everything where it is. */
export function startMission(s, id) {
  s.mission = known(MISSIONS, id, "none");
  if (s.mission === "none") return;
  if (s.mission === "rumour") {
    if (allRumours(s)) s.busted = 0;
    let no = 1;
    while (s.busted & (1 << (no - 1))) no++;
    return setRumour(s, no);
  }
  if (s.mission === "mystery" && s.solved) return nextMystery(s);
  Object.assign(s, TABLE, SETUP[s.mission]);
}

const sized = (s, want) => Math.abs(Math.abs(magnification(s)) / want - 1) <= SAME + EPS;
/** Is the mission achieved with the bench as it stands? */
export function missionMet(s, id = s.mission) {
  switch (id) {
    case "rumour": return allRumours(s);
    case "twin": return s.source === "slide" && isSharp(s) && sized(s, 1);
    case "double": return s.source === "slide" && isSharp(s) && sized(s, 2) && s.turned;
    case "ghost": return s.source === "slide" && !s.screenOn && focalLength(s) > 0 && probeHits(s);
    case "mystery": return s.mission === "mystery" && s.solved;
    default: return false;
  }
}

function sizeHelp(s, want) {
  if (!isSharp(s)) return { text: focusHelp(s), tone: "hint" };
  const h = `${num(Math.abs(imageHeight(s)))} cm`;
  const k = Math.abs(magnification(s));
  const goal = want === 1 ? `phim cao ${num(FILM.h)} cm` : `cần cao ${num(FILM.h * want)} cm`;
  if (k < want) return { text: `Rõ nét! Nhưng ảnh cao ${h}, ${goal}: còn nhỏ. Kéo phim lại gần kính hơn, rồi chỉnh màn.`, tone: "hint" };
  return { text: `Rõ nét! Nhưng ảnh cao ${h}, ${goal}: to quá. Kéo phim ra xa kính hơn, rồi chỉnh màn.`, tone: "hint" };
}

/**
 * The line above the stage: { text, tone } with tone "ask" | "hint" | "good" | "bad".
 * live = { tries, wrong }: places tried with the diverging lens, the last wrong answer about the unknown lens.
 */
export function tell(s, live = {}) {
  if (s.mission === "rumour") {
    const r = rumourOf(s);
    const phase = rumourPhase(s);
    if (phase === "told") {
      const g = guessNo(s);
      return { text: (g === 0 ? "" : g === r.truth ? "Em đoán đúng! " : "Khác điều em đoán! ") + r.why, tone: "good" };
    }
    if (phase === "ask") return { text: r.ask, tone: "ask" };
    if (s.rumourNo === 5 && live.tries) return { text: `Đã thử ${live.tries}/3 chỗ, chỗ nào cũng chỉ có ánh sáng mờ. Kéo màn tới chỗ khác, cách xa hơn.`, tone: "hint" };
    if (s.rumourNo === 4 && objectDistance(s) <= 2.2 * focalLength(s) && !isSharp(s)) return { text: focusHelp(s), tone: "hint" };
    if (s.rumourNo <= 2 && s.screenOn && !isSharp(s)) return { text: focusHelp(s), tone: "hint" };
    if (s.rumourNo === 3 && !s.screenOn) return { text: lookHelp(s), tone: "hint" };
    if (!s.screenOn) return { text: "Dựng màn lên để thử.", tone: "hint" };
    return { text: r.how, tone: "hint" };
  }
  if (s.mission === "twin") {
    if (missionMet(s)) return { text: `Ảnh cao ${num(Math.abs(imageHeight(s)))} cm, ${describe(s).size === "equal" ? "" : "xấp xỉ "}bằng phim. Ảnh to bằng vật khi phim và màn cùng cách kính 2f = ${num(2 * focalLength(s))} cm.`, tone: "good" };
    return sizeHelp(s, 1);
  }
  if (s.mission === "double") {
    if (missionMet(s)) return { text: `Cao ${num(Math.abs(imageHeight(s)))} cm và đứng thẳng! Ảnh thật luôn ngược chiều vật, nên quay ngược phim thì ảnh thành đúng chiều.`, tone: "good" };
    if (isSharp(s) && sized(s, 2)) return { text: "Đủ to rồi, nhưng lộn ngược: tia từ trên phim đi xuống dưới, tia từ dưới đi lên trên. Quay phim nửa vòng nhé!", tone: "hint" };
    return sizeHelp(s, 2);
  }
  if (s.mission === "ghost") {
    const di = imageDistance(s);
    if (di > 0) return { text: `Bây giờ không có ảnh ảo. Kéo phim lại gần kính, trong khoảng tiêu cự f = ${num(focalLength(s))} cm.`, tone: "hint" };
    if (s.screenOn) return { text: "Trên màn chỉ có vệt sáng, kéo màn tới đâu cũng không rõ. Cất màn, ghé mắt nhìn qua kính xem!", tone: "ask" };
    if (probeHits(s)) return { text: `Ảnh ảo ở đây: cùng phía với phim, cách kính ${len(-di)}. Không tia nào thật sự đi qua đó nên màn không hứng được.`, tone: "good" };
    if (-di > Math.min(s.lens, RANGE.probe.max)) return { text: "Ảnh ảo ở quá xa, ngoài đầu ray. Kéo phim lại gần kính hơn một chút.", tone: "hint" };
    if (s.probe > -di) return { text: `Kéo dài quá rồi: các đường đã cắt nhau, giờ lại cách nhau ${num(rayGap(s, s.probe))} cm. Lùi vòng tím về phía kính.`, tone: "hint" };
    return { text: `Ảnh to hơn phim! Nó ở đâu? Kéo vòng tím sang trái để kéo dài các tia, tới chỗ chúng gặp nhau (còn cách ${num(rayGap(s, s.probe))} cm).`, tone: "ask" };
  }
  if (s.mission === "mystery") {
    if (s.solved) return { text: solvedText(s), tone: "good" };
    if (live.wrong != null) return { text: answerHint(s, live.wrong), tone: "bad" };
    if (!s.screenOn) return { text: "Dựng màn lên để hứng ảnh và đo.", tone: "hint" };
    if (!isSharp(s)) return s.source === "far"
      ? { text: "Cảnh ngoài cửa sổ ở rất xa. Kéo màn tới khi ảnh rõ nhất, rồi đọc khoảng cách.", tone: "hint" }
      : { text: "Kính này có tiêu cự bao nhiêu? Kéo màn tới khi ảnh rõ nhất rồi đo. Chưa thấy ảnh rõ thì kéo phim ra xa kính.", tone: "ask" };
    if (s.source === "far") return { text: `Rõ nét! Vật ở rất xa, màn cách kính ${len(screenDistance(s))}. Vậy tiêu cự f bằng bao nhiêu?`, tone: "ask" };
    const same = Math.abs(screenDistance(s) / objectDistance(s) - 1) <= SAME ? "Ảnh to bằng phim! " : "";
    return { text: `Rõ nét! ${same}Phim cách kính d = ${len(objectDistance(s))}, ảnh cách kính d′ = ${len(screenDistance(s))}. Vậy f bằng bao nhiêu?`, tone: "ask" };
  }
  return { text: plain(s), tone: isSharp(s) ? "good" : "hint" };
}

/** What the image is, in words; null while the unknown lens still hides it. */
export function kindText(s) {
  if (lensHidden(s) && !isSharp(s)) return null;
  const o = describe(s);
  if (o.atInfinity) return ["Ảnh ở vô cực"];
  const k = lensHidden(s) ? onScreen(s).scale : Math.abs(magnification(s)); // the unknown lens: only what is measured
  const size = s.source === "far" ? "rất nhỏ so với vật" : num(k, 2) === "1" ? "bằng vật" : k < 1 ? `cao bằng ${num(k, 2)} lần vật` : `cao gấp ${num(k, 2)} lần vật`;
  return [o.real ? "Ảnh thật" : "Ảnh ảo", o.upright ? "cùng chiều" : "ngược chiều", size];
}

/** The rule with the numbers of this bench. Signed for grade 11, a plain ratio for grade 9. Null when there is none. */
export function formula(s) {
  if (lensHidden(s) || s.source === "far") return null;
  const [f, d, di] = [focalLength(s), objectDistance(s), imageDistance(s)];
  if (!Number.isFinite(di)) return s.signs ? "1/d′ = 1/f − 1/d = 0" : "d = f";
  const eq = (v, digits) => Math.abs(v - Math.round(v * 10 ** digits) / 10 ** digits) < EPS;
  const neg = v => (v < 0 ? `(${num(v)})` : num(v));
  if (s.signs) return `1/${neg(f)} ${eq(di, 1) ? "=" : "≈"} 1/${num(d)} + 1/${neg(di)}`;
  return `d′ : d = ${num(Math.abs(di))} : ${num(d)} ${eq(di, 1) && eq(di / d, 2) ? "=" : "≈"} ${num(Math.abs(di) / d, 2)}`;
}

/** Data of the "image" event: flat numbers, and nothing that gives the unknown lens away. */
export function imageData(s) {
  const o = onScreen(s);
  const d = objectDistance(s);
  const di = imageDistance(s);
  const far = !Number.isFinite(di);
  return {
    screenDistance: s.screenOn ? screenDistance(s) : 0,
    sharp: o.sharp ? 1 : 0,
    light: tidy(openShare(s)),
    ...(Number.isFinite(d) && { objectDistance: d }),
    ...(!lensHidden(s) && {
      focalLength: focalLength(s),
      real: !far && di > 0 ? 1 : 0,
      atInfinity: far ? 1 : 0,
      ...(!far && { imageDistance: tidy(di), magnification: tidy(magnification(s)) + 0 }),
    }),
  };
}

// ---------- untrusted state ----------
/** Keep only known keys with usable values, on the bench and in the right order: film, lens, screen. */
export function sanitize(incoming, base = initialState()) {
  const out = {};
  const number = (key, range) => (out[key] = within(typeof incoming[key] === "number" && Number.isFinite(incoming[key]) ? incoming[key] : base[key], range));
  for (const key of Object.keys(RANGE)) number(key, RANGE[key]);
  number("rumourNo", { min: 1, max: RUMOURS.length, step: 1 });
  number("mysteryNo", { min: 1, max: MYSTERY.length, step: 1 });
  number("busted", { min: 0, max: (1 << RUMOURS.length) - 1, step: 1 });
  number("done", { min: 0, max: (1 << MISSION_IDS.length) - 1, step: 1 });
  for (const key of ["screenOn", "turned", "signs", "solved"]) out[key] = typeof incoming[key] === "boolean" ? incoming[key] : base[key];
  for (const [key, table] of [["mission", MISSIONS], ["source", SOURCES], ["picture", PICTURES], ["lensType", LENS_TYPES], ["rays", RAYS], ["guess", GUESSES]]) out[key] = known(table, incoming[key], base[key]);
  // a mission fixes what the learner cannot change there, or a forged value could never be undone
  if (!["none", "mystery"].includes(out.mission)) {
    const { focal, lensType, diameter, cover, point } = { ...TABLE, ...(out.mission === "rumour" ? rumourOf(out).set : SETUP[out.mission]) };
    Object.assign(out, { source: "slide", focal, lensType });
    if (!(out.mission === "rumour" && out.rumourNo === 1)) out.cover = cover;
    if (!(out.mission === "rumour" && out.rumourNo === 2)) out.diameter = diameter;
    if (out.mission === "ghost") out.point = point;
  }
  out.film = within(Math.min(out.film, out.lens - BENCH.gap), RANGE.film);
  out.screen = within(Math.max(out.screen, out.lens + BENCH.gap), RANGE.screen);
  out.probe = within(Math.min(out.probe, out.lens), RANGE.probe);
  return out;
}
