// A playground seesaw: a uniform plank on a pivot at its exact middle, four seats on each side.
// Friends of very different mass sit on it; what counts is the moment of each weight, M = F·d.
//
// The plank's own weight acts at its middle, which is the pivot, so it has no moment there: it is
// left out of every sum, and that is exact, not an approximation. d is measured along the plank.
// With the plank tilted by θ every lever arm shrinks by the same cos θ, so which side wins never
// changes; the numbers shown are those of the level plank.
//
// Sides: seat −4…−1 is left of the pivot, 1…4 is right, 0 means waiting on the mat.

export const G = 10; // N/kg, the textbook's P = 10·m
export const SEATS = 4; // per side
export const SEAT_STEP = 0.5; // m between seats
export const SEAT_ROOM = 2; // how many can share a seat, one on top of the other
export const BEAM_HALF = 2.2; // m, half the plank
export const PIVOT_H = 0.5; // m, height of the pivot
export const MAX_TILT = Math.asin(PIVOT_H / BEAM_HALF); // rad, one end on the ground
const EPS = 1e-6;

// `mid` is the name inside a sentence.
export const THINGS = {
  cat: { name: "Mèo", mid: "mèo" },
  sand: { name: "Xô cát", mid: "xô cát" },
  child: { name: "Bạn An", mid: "bạn An" },
  dad: { name: "Bố", mid: "bố" },
  elephant: { name: "Voi con", mid: "voi con" },
  gift: { name: "Hộp quà", mid: "hộp quà" },
};
export const ORDER = Object.keys(THINGS);

export const CAT = 5; // kg
export const DAD = 60; // kg
// Every mass is a multiple of 5 kg, so the seats can always reach an exact balance.
export const RANGE = {
  sandMass: { min: 5, max: 20, step: 5 },
  childMass: { min: 20, max: 50, step: 5 },
  elephantMass: { min: 80, max: 200, step: 10 },
};
export const GIFTS = [40, 15, 90, 25, 45]; // kg, the mystery boxes in the order they are handed out
export const ANSWER = { min: 5, max: 120, step: 5 }; // kg, what the learner may answer

export const GUESSES = { none: 0, left: -1, level: 0, right: 1 };

export const initialState = () => ({
  cat: 0, sand: 0, child: 4, dad: 0, elephant: -1, gift: 0, // seats
  sandMass: 10, // kg
  childMass: 30, // kg
  elephantMass: 120, // kg
  giftNo: 1, // which mystery box, 1…GIFTS.length
  giftAnswer: 20, // kg, the answer being prepared in the panel
  giftSolved: false, // this box has been weighed correctly
  held: true, // props under the plank keep it level
  guess: "none", // "left" | "level" | "right": what the learner thinks will happen
  mission: "none",
});

const within = (v, { min, max, step }) => {
  const n = Number.isFinite(v) ? v : min;
  return Math.min(max, Math.max(min, min + Math.round((n - min) / step) * step));
};

const known = (table, key) => (typeof key === "string" && Object.hasOwn(table, key) ? key : "none");

/** Seat of one friend as a whole number −4…4; anything unusable counts as waiting (0). */
export function seatOf(s, item) {
  const v = s[item];
  return Number.isInteger(v) && Math.abs(v) <= SEATS ? v : 0;
}

export function massOf(s, item) {
  if (item === "cat") return CAT;
  if (item === "dad") return DAD;
  if (item === "sand") return within(s.sandMass, RANGE.sandMass);
  if (item === "child") return within(s.childMass, RANGE.childMass);
  if (item === "elephant") return within(s.elephantMass, RANGE.elephantMass);
  if (item === "gift") return GIFTS[within(s.giftNo, { min: 1, max: GIFTS.length, step: 1 }) - 1];
  return 0;
}

export const weight = m => G * m; // N
export const distance = seat => Math.abs(seat) * SEAT_STEP; // m
export const moment = (force, d) => force * d; // N·m

/** Everybody on the plank, with force, distance and moment, and the sums of both sides. */
export function solve(s) {
  const side = () => ({ items: [], mass: 0, moment: 0 });
  const left = side();
  const right = side();
  for (const item of ORDER) {
    const seat = seatOf(s, item);
    if (!seat) continue;
    const mass = massOf(s, item);
    const force = weight(mass);
    const d = distance(seat);
    const to = seat < 0 ? left : right;
    to.items.push({ item, seat, mass, force, d, moment: moment(force, d) });
    to.mass += mass;
    to.moment += moment(force, d);
  }
  const net = right.moment - left.moment; // > 0 turns the plank clockwise: right end down
  return { left, right, net, lean: Math.abs(net) < EPS ? 0 : Math.sign(net), count: left.items.length + right.items.length };
}

/** Level because both sides turn it equally hard (an empty plank does not count). */
export const isBalanced = s => {
  const r = solve(s);
  return r.lean === 0 && r.count > 0;
};

/** The load on one seat: the two who share it press on the same spot, so their weights add. */
export function seatLoad(s, seat) {
  const items = ORDER.filter(item => seatOf(s, item) === seat);
  const force = items.reduce((sum, item) => sum + weight(massOf(s, item)), 0);
  return { items, force, d: distance(seat), moment: moment(force, distance(seat)), hidden: items.includes("gift") && !s.giftSolved };
}

/** The seat closest to `want` that still has room for `item` (it does not count itself). */
export function roomNear(s, item, want) {
  const goal = Math.min(SEATS, Math.max(-SEATS, Math.round(want))) || (want < 0 ? -1 : 1);
  const taken = seat => ORDER.filter(o => o !== item && seatOf(s, o) === seat).length;
  const seats = [];
  for (let k = 1; k <= SEATS; k++) seats.push(-k, k);
  return seats
    .filter(seat => taken(seat) < SEAT_ROOM)
    .sort((a, b) => Math.abs(a - goal) - Math.abs(b - goal) || Math.sign(b * goal) - Math.sign(a * goal))[0];
}

/** Sit an item on the wanted seat, or the nearest one with room; 0 sends it back to the mat. */
export function sit(s, item, want) {
  if (!ORDER.includes(item)) return 0;
  s[item] = want === 0 || !Number.isFinite(want) ? 0 : roomNear(s, item, want);
  return s[item];
}

// ---------- the motion ----------
const PLANK_INERTIA = 32; // kg·m², a 20 kg plank 4,4 m long: it has no moment, but it is slow to turn
const LEVEL_RATE = 3.4; // 1/s, how briskly a balanced plank swings back to level
const BOUNCE = 0.28;

/** Moment of inertia about the pivot, kg·m². */
export function inertia(s) {
  const r = solve(s);
  return [...r.left.items, ...r.right.items].reduce((sum, i) => sum + i.mass * i.d * i.d, PLANK_INERTIA);
}

/** Angle where the plank ends up, rad; positive = right end down. */
export const restAngle = s => (s.held ? 0 : solve(s).lean * MAX_TILT);

/**
 * Advance the plank. body = { angle, omega, rest }. Returns the speed (rad/s) at which an end has
 * just hit the ground, or 0.
 * Out of balance it is the real thing: angular acceleration = net moment / moment of inertia.
 * In balance an ideal lever would stay at any angle; here it swings back to level, as if the pivot
 * had a soft spring. That is a display choice so that "balanced" always looks level.
 */
export function swing(body, s, dt) {
  const r = solve(s);
  if (s.held || r.lean === 0) {
    const w = s.held ? 9 : LEVEL_RATE;
    const damp = s.held ? 1 : 0.32;
    body.omega += (-w * w * body.angle - 2 * damp * w * body.omega) * dt;
    body.angle += body.omega * dt;
    body.rest = Math.abs(body.angle) < 0.0015 && Math.abs(body.omega) < 0.006;
    if (body.rest) body.angle = body.omega = 0;
    if (Math.abs(body.angle) <= MAX_TILT) return 0;
  } else {
    const pull = (r.net * Math.cos(body.angle)) / inertia(s);
    body.omega += (Math.sign(pull) * Math.max(0.22, Math.abs(pull)) - 0.5 * body.omega) * dt;
    body.angle += body.omega * dt;
    body.rest = false;
    if (Math.abs(body.angle) < MAX_TILT) return 0;
  }
  const end = Math.sign(body.angle);
  const hit = Math.max(0, body.omega * end);
  body.angle = end * MAX_TILT;
  body.omega = hit > 0.12 ? -BOUNCE * hit * end : 0;
  body.rest = body.omega === 0 && r.lean === end && !s.held;
  return hit > 0.12 ? hit : 0;
}

// ---------- words ----------
const num = (n, digits = 1) => n.toLocaleString("vi-VN", { maximumFractionDigits: digits });
const cap = t => t[0].toUpperCase() + t.slice(1);
const SIDE = { "-1": "trái", 1: "phải" };

/** One or two short sentences: why the plank rests the way it does. */
export function explain(s) {
  const r = solve(s);
  if (!r.count) return "Bập bênh đang trống. Kéo một bạn trên thảm lên ngồi nhé.";
  const hidden = seatOf(s, "gift") !== 0 && !s.giftSolved;
  if (!r.left.items.length || !r.right.items.length) {
    if (hidden && r.count === 1) return "Chỉ có hộp quà nên bên đó xuống. Mời bạn khác sang bên kia để cân hộp.";
    return `Chỉ bên ${SIDE[r.lean]} có sức nặng đè lên nên bên ${SIDE[r.lean]} xuống.`;
  }
  if (hidden) {
    if (r.lean === 0) return `Nằm ngang: mômen lực hai bên bằng nhau, đều là ${num(r.left.moment)} N·m. Vậy hộp quà nặng bao nhiêu?`;
    const giftDown = Math.sign(seatOf(s, "gift")) === r.lean;
    return `Bên có hộp quà ${giftDown ? "xuống" : "bị nhấc lên"}: mômen bên đó ${giftDown ? "lớn" : "nhỏ"} hơn. Đổi chỗ tới khi thanh nằm ngang.`;
  }
  const arm = side => side.moment / side.mass; // m, average distance weighted by mass
  if (r.lean === 0) {
    if (Math.abs(r.left.mass - r.right.mass) < EPS) return "Thăng bằng: hai bên nặng bằng nhau và ở cách trục như nhau.";
    const [heavy, light, name] = r.left.mass > r.right.mass ? [r.left, r.right, "trái"] : [r.right, r.left, "phải"];
    if (r.count === 2) {
      const k = num(heavy.mass / light.mass, 2);
      const [h, l] = [THINGS[heavy.items[0].item].mid, THINGS[light.items[0].item].mid];
      return `Thăng bằng! ${cap(h)} nặng gấp ${k} lần ${l}, nhưng ${l} ở xa trục gấp ${k} lần.`;
    }
    return `Thăng bằng! Bên ${name} nặng hơn (${num(heavy.mass)} kg so với ${num(light.mass)} kg) nhưng ở gần trục hơn.`;
  }
  const [down, up] = r.lean > 0 ? [r.right, r.left] : [r.left, r.right];
  const nums = `${num(down.moment)} > ${num(up.moment)} N·m`;
  const dn = SIDE[r.lean];
  const un = SIDE[-r.lean];
  if (down.mass < up.mass - EPS) return `Bên ${dn} nhẹ hơn mà vẫn xuống: ở xa trục hơn nên làm quay mạnh hơn (${nums}).`;
  if (down.mass < up.mass + EPS) return `Hai bên nặng bằng nhau, nhưng bên ${dn} ở xa trục hơn nên xuống (${nums}).`;
  if (arm(up) > arm(down) + EPS) return `Bên ${un} ở xa trục hơn nhưng chưa đủ bù: bên ${dn} vẫn làm quay mạnh hơn (${nums}).`;
  if (arm(up) > arm(down) - EPS) return `Hai bên cách trục như nhau, bên ${dn} nặng hơn nên xuống (${nums}).`;
  return `Bên ${dn} vừa nặng hơn vừa ở xa trục hơn nên xuống (${nums}).`;
}

// ---------- the mystery box ----------
/** The box can be worked out: it is on a released plank that is level, and not solved yet. */
export const canWeigh = s => !s.held && !s.giftSolved && seatOf(s, "gift") !== 0 && isBalanced(s);

/** Mass of the box from the rule of moments alone, using only what the learner can see. */
export function weighGift(s) {
  const r = solve(s);
  const seat = seatOf(s, "gift");
  if (!seat || r.lean !== 0) return null;
  const [mine, other] = seat < 0 ? [r.left, r.right] : [r.right, r.left];
  const known = mine.items.filter(i => i.item !== "gift").reduce((sum, i) => sum + i.moment, 0);
  return (other.moment - known) / distance(seat) / G;
}

/** Four answers to pick from, smallest first: the right one and typical slips. */
export function giftChoices(s) {
  const right = massOf(s, "gift");
  const r = solve(s);
  const seat = seatOf(s, "gift");
  const [mine, other] = seat < 0 ? [r.left, r.right] : [r.right, r.left];
  const slips = [
    other.mass - (mine.mass - right), // "level, so both sides must weigh the same"
    (other.moment - (mine.moment - weight(right) * distance(seat))) / G, // forgot to divide by d
    right + 10, right * 2, right - 5, right + 20, right + 5,
  ];
  const out = [right];
  for (const m of slips) {
    const v = Math.round(m / 5) * 5;
    if (v >= ANSWER.min && v <= ANSWER.max && !out.includes(v) && out.length < 4) out.push(v);
  }
  return out.sort((a, b) => a - b);
}

/** Check an answer. True when right; the box is then opened. */
export function answerGift(s, kg) {
  if (!canWeigh(s)) return false;
  if (Math.abs(kg - massOf(s, "gift")) > EPS) return false;
  s.giftSolved = true;
  return true;
}

export function nextGift(s) {
  s.giftNo = ((GIFTS.indexOf(massOf(s, "gift")) + 1) % GIFTS.length) + 1;
  s.giftSolved = false;
  s.giftAnswer = initialState().giftAnswer;
}

// ---------- missions ----------
export const MISSIONS = {
  none: { label: "Chơi tự do", short: "" },
  lift: { label: "1. Nhấc voi con lên, dù bên kia nhẹ hơn", short: "Nhấc voi con lên, dù bên kia nhẹ hơn" },
  trio: { label: "2. Nằm ngang với 3 bạn, hai bên nặng khác nhau", short: "Nằm ngang với 3 bạn trở lên, hai bên nặng khác nhau" },
  gift: { label: "3. Tìm khối lượng hộp quà bí ẩn", short: "Tìm khối lượng hộp quà bí ẩn" },
};

/** Set the stage for a mission: who already sits where, plank held. "none" changes nothing. */
export function startMission(s, id) {
  s.mission = known(MISSIONS, id);
  if (s.mission === "none") return;
  for (const item of ORDER) s[item] = 0;
  if (id === "lift") s.elephant = -2;
  if (id === "trio") { s.dad = -2; s.child = 2; }
  if (id === "gift") { if (s.giftSolved) nextGift(s); s.gift = -2; }
  s.held = true;
  s.guess = "none";
}

/** Is the mission achieved by a released plank that has come to rest like this? */
export function missionMet(s, id) {
  const r = solve(s);
  if (id === "lift") {
    const side = Math.sign(seatOf(s, "elephant"));
    if (!side || r.lean !== -side) return false;
    const [his, other] = side < 0 ? [r.left, r.right] : [r.right, r.left];
    return other.mass < his.mass;
  }
  if (id === "trio") return r.lean === 0 && r.count >= 3 && Math.abs(r.left.mass - r.right.mass) > EPS;
  if (id === "gift") return s.giftSolved === true && seatOf(s, "gift") !== 0 && r.lean === 0;
  return false;
}

// ---------- untrusted state ----------
/** Keep only known keys with usable values. At most SEAT_ROOM friends stay on one seat. */
export function sanitize(incoming, base = initialState()) {
  const out = {};
  for (const item of ORDER) out[item] = 0;
  for (const item of ORDER) {
    const v = incoming[item] === undefined ? base[item] : incoming[item];
    const seat = seatOf({ [item]: v }, item);
    if (seat && ORDER.filter(o => out[o] === seat).length < SEAT_ROOM) out[item] = seat;
  }
  for (const key of Object.keys(RANGE)) out[key] = within(typeof incoming[key] === "number" ? incoming[key] : base[key], RANGE[key]);
  out.giftNo = within(typeof incoming.giftNo === "number" ? incoming.giftNo : base.giftNo, { min: 1, max: GIFTS.length, step: 1 });
  out.giftAnswer = within(typeof incoming.giftAnswer === "number" ? incoming.giftAnswer : base.giftAnswer, ANSWER);
  for (const key of ["giftSolved", "held"]) out[key] = typeof incoming[key] === "boolean" ? incoming[key] : base[key];
  out.guess = known(GUESSES, incoming.guess);
  out.mission = known(MISSIONS, incoming.mission);
  return out;
}
