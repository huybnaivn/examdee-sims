// Ném còn on a river bank: an oblique throw, x to the right, y up, the field at y = 0.
// Angles are in degrees above the horizontal, everything else in SI units.
//
// The ball is a point for the flight. Without air x = v₀cosα·t and y = h + v₀sinα·t − ½gt² are used as
// they stand, so every number on screen is exact. With air the acceleration also has −k·|v|·v, and the
// flight is integrated in steps of DT (see `step`).

export const DT = 1 / 120;
export const G = 9.81; // m/s²
export const MASS = 0.3; // kg, a ball filled with rice husk and seeds
export const DRAG_K = 0.02; // 1/m for the 0,3 kg ball with its streamers; the acceleration is −k·|v|·v
export const HAND = 1.5; // m, the hand above the ground under the feet
export const RING = { R: 0.5 }; // m, inner radius
export const BALL_R = 0.06; // m
export const TOL = RING.R - BALL_R; // m: the ball's centre may cross this far from the ring's centre
export const CATCH = 0.35; // m, radius of the basket's mouth
export const APEX_NEAR = 0.08; // s, how close to the top a dropped ball counts as "at the top"

export const RANGE = {
  speed: { min: 4, max: 20, step: 0.5 },
  angle: { min: 0, max: 90, step: 1 },
  height: { min: 0, max: 10, step: 0.5 },
  poleX: { min: 6, max: 20, step: 0.5 },
  ringY: { min: 6, max: 15, step: 0.5 },
};
export const PLACES = [9.81, 1.62, 3.71, 24.79];
export const MASSES = [0.15, 0.3, 0.6]; // kg
export const PARTNERS = ["none", "complement", "heavy"];
export const RIBBONS = ["five", "warm", "cool"];
export const POLES = [{ x: 10, y: 7 }, { x: 12, y: 9 }, { x: 8, y: 10 }, { x: 14, y: 8 }];
export const FRUITS = [{ x: 10, y: 8 }, { x: 12, y: 7 }, { x: 8, y: 9 }];
export const PAIR_A = [20, 25, 35, 15]; // the first ball's angle in the puzzle, one after another
export const DEMO = { speed: 12, angle: 60 }; // somebody else's try, drawn before the learner has thrown

export const within = (v, { min, max, step }) => {
  const n = Number.isFinite(v) ? v : min;
  return Math.min(max, Math.max(min, min + Math.round((n - min) / step) * step));
};
const rad = deg => (deg * Math.PI) / 180;
const cosOf = deg => (deg === 90 ? 0 : Math.cos(rad(deg)));

// ---------- one body in flight ----------
/** Put the ball in the hand, not moving yet. */
export function ready(s) {
  Object.assign(s, {
    phase: "ready",
    x: 0,
    y: s.height,
    vx: s.speed * cosOf(s.angle),
    vy: s.speed * Math.sin(rad(s.angle)),
    time: 0,
    maxHeight: s.height,
  });
  return s;
}

export function launch(s) {
  ready(s).phase = "flying";
  return s;
}

/** The same cloth and streamers catch the same air, so a heavier ball is slowed less. */
const dragOf = s => (s.drag ? (DRAG_K * MASS) / (s.mass > 0 ? s.mass : MASS) : 0);

const accel = (s, vx, vy) => {
  const k = dragOf(s) * Math.hypot(vx, vy);
  return [-k * vx, -s.gravity - k * vy];
};

/**
 * Advance by dt. The acceleration at the midpoint is held constant over the step, so without
 * drag the step, the apex and the landing point are exact; with drag the error is O(dt²).
 */
export function step(s, dt) {
  if (s.phase !== "flying") return s;
  const { x, y, vx, vy } = s;
  const [hx, hy] = accel(s, vx, vy);
  const [ax, ay] = accel(s, vx + (hx * dt) / 2, vy + (hy * dt) / 2);
  let tau = dt;
  const landed = y + vy * dt + (ay * dt * dt) / 2 <= 0;
  if (landed) {
    // root of y + vy·τ + ay·τ²/2 = 0 inside this step
    const d = Math.sqrt(Math.max(0, vy * vy - 2 * ay * y)) - vy;
    tau = d > 0 ? Math.min(dt, Math.max(0, (2 * y) / d)) : 0;
  }
  const apexInStep = vy > 0 && ay < 0 && vy + ay * tau <= 0;
  s.x = x + vx * tau + (ax * tau * tau) / 2;
  s.y = landed ? 0 : y + vy * tau + (ay * tau * tau) / 2;
  s.vx = vx + ax * tau;
  s.vy = vy + ay * tau;
  s.time += tau;
  s.maxHeight = Math.max(s.maxHeight, apexInStep ? y + (vy * vy) / (-2 * ay) : s.y);
  if (landed) s.phase = "landed";
  return s;
}

/** Launch and run to the landing. On return x is the range and time the flight time. */
export function fly(s) {
  launch(s);
  for (let i = 0; i < 50000 && s.phase === "flying"; i++) step(s, DT);
  return s;
}

/** Textbook results without air drag. */
export function ideal(s) {
  const vy = s.speed * Math.sin(rad(s.angle));
  const flightTime = (vy + Math.sqrt(vy * vy + 2 * s.gravity * s.height)) / s.gravity;
  return {
    flightTime,
    range: s.speed * cosOf(s.angle) * flightTime,
    maxHeight: s.height + (vy * vy) / (2 * s.gravity),
  };
}

/** Points [x, y] of the current shot from launch up to time `until` (default: the landing). */
export function trajectory(s, until = Infinity) {
  const p = launch({ ...s });
  const points = [[p.x, p.y]];
  for (let i = 0; i < 50000 && p.phase === "flying" && p.time < until - 1e-9; i++) {
    step(p, DT);
    points.push([p.x, p.y]);
  }
  return points;
}

/** The angle (degrees) that throws farthest without air, and that distance: tanα = v₀ / √(v₀² + 2gh). */
export function farthest({ speed, height, gravity }) {
  const root = Math.sqrt(speed * speed + 2 * gravity * height);
  return { angle: (Math.atan2(speed, root) * 180) / Math.PI, range: (speed * root) / gravity };
}

const paramsOf = (s, more) => ({ speed: s.speed, angle: s.angle, height: s.height, gravity: s.gravity, drag: s.drag, mass: s.mass, ...more });

/**
 * A whole flight as a function of time. Straight up (90°) the ball comes back to the hand and is
 * caught there: x never changes, so it cannot reach the field.
 */
export function flight(p) {
  const caught = p.angle === 90;
  const lift = caught ? p.height : 0; // straight up, the flight ends at the height of the hand
  const q = { ...p, height: p.height - lift };
  const f = { p: q, lift, caught, samples: null };
  if (!p.drag) {
    const id = ideal(q);
    const up = Math.max(0, (q.speed * Math.sin(rad(q.angle))) / q.gravity);
    return Object.assign(f, { time: id.flightTime, range: id.range, maxHeight: id.maxHeight + lift, apexTime: Math.min(up, id.flightTime) });
  }
  const b = launch({ ...q });
  f.samples = [{ x: b.x, y: b.y, vx: b.vx, vy: b.vy }];
  let apexTime = 0;
  for (let i = 0; i < 50000 && b.phase === "flying"; i++) {
    const vy = b.vy, t = b.time;
    step(b, DT);
    if (vy > 0) apexTime = b.vy <= 0 ? t + ((b.time - t) * vy) / (vy - b.vy) : b.time;
    f.samples.push({ x: b.x, y: b.y, vx: b.vx, vy: b.vy });
  }
  return Object.assign(f, { time: b.time, range: b.x, maxHeight: b.maxHeight + lift, apexTime });
}

/** Position and velocity at time t, held at the landing point afterwards. */
export function at(f, t) {
  const time = Math.min(f.time, Math.max(0, t));
  const { p, lift } = f;
  if (!f.samples) {
    const vx = p.speed * cosOf(p.angle);
    const v0y = p.speed * Math.sin(rad(p.angle));
    const y = p.height + v0y * time - (p.gravity * time * time) / 2;
    return { x: vx * time, y: (time === f.time ? 0 : Math.max(0, y)) + lift, vx, vy: v0y - p.gravity * time };
  }
  const i = Math.min(f.samples.length - 1, Math.floor(time / DT + 1e-9));
  const b = { ...p, ...f.samples[i], phase: "flying", time: 0, maxHeight: 0 };
  const rest = time - i * DT;
  if (rest > 1e-9 && i < f.samples.length - 1) step(b, rest);
  return { x: b.x, y: b.y + lift, vx: b.vx, vy: b.vy };
}

/** When the ball is above x = d: { t, x, y, vx, vy }, or null if it has come down before. */
export function crossAt(f, d) {
  if (f.range < d || f.range <= 0) return null;
  if (!f.samples) {
    const t = d / (f.p.speed * cosOf(f.p.angle));
    return { t, ...at(f, t) };
  }
  let lo = 0, hi = f.time;
  for (let i = 0; i < 50; i++) {
    const mid = (lo + hi) / 2;
    if (at(f, mid).x < d) lo = mid;
    else hi = mid;
  }
  return { t: hi, ...at(f, hi) };
}

/** Height of the path above x = d as if there were no ground (so it can be negative); null if it never gets there. */
export function heightAt(p, d) {
  if (p.angle === 90) return null;
  if (!p.drag) {
    const c = cosOf(p.angle);
    return p.height + d * Math.tan(rad(p.angle)) - (p.gravity * d * d) / (2 * p.speed * p.speed * c * c);
  }
  const high = 1000; // drag does not depend on height: throw from far up, then take it off again
  const c = crossAt(flight({ ...p, height: p.height + high }), d);
  return c && c.y - high;
}

/**
 * What happens at the ring, read from the path itself: the centre of the ball crosses the plane of the
 * ring at height y. Within TOL of the centre it goes through, within R + r it touches the rim.
 */
export function ringOutcome(f, pole) {
  const c = crossAt(f, pole.x);
  if (!c) return { kind: "short", t: f.time, off: null, y: null, vy: null, land: f.range };
  const off = c.y - pole.y;
  const far = Math.abs(off);
  const kind = far <= TOL + 1e-9 ? "pass" : far <= RING.R + BALL_R ? "rim" : off < 0 ? "low" : "high";
  return { kind, t: c.t, off, y: c.y, vy: c.vy, rising: c.vy > 0, land: f.range };
}

/**
 * Basket and falling fruit, let go at the same instant. Both lose ½gt², so one seen from the other
 * moves in a straight line at v₀: the closest approach has a closed form.
 */
export function meet(p, fruit) {
  const vx = p.speed * cosOf(p.angle), vy = p.speed * Math.sin(rad(p.angle));
  const dx = fruit.x, dy = fruit.y - p.height;
  const v2 = p.speed * p.speed;
  const pass = (dy * vx - dx * vy) / p.speed; // > 0: the basket's line runs below the fruit
  const t = (dx * vx + dy * vy) / v2;
  const down = Math.sqrt((2 * fruit.y) / p.gravity); // the fruit is on the ground
  // Aimed at the fruit from below, the basket always lands before it: too late, unless the fruit is already in its mouth.
  const over = Math.min(down, ideal(p).flightTime);
  const early = t < over;
  const off = early ? Math.abs(pass) : Math.hypot(pass, p.speed * (t - over));
  const when = Math.min(t, over); // nothing is compared after one of them has landed
  const kind = off <= CATCH ? "catch" : Math.abs(pass) <= CATCH ? "late" : pass > 0 ? "under" : "over";
  return { kind, t: when, off: kind === "catch" ? off : Math.abs(pass), drop: (p.gravity * when * when) / 2, down, over };
}
export const fruitHeight = (s, t) => Math.max(0, fruitOf(s).y - (s.gravity * t * t) / 2);

// ---------- the jobs ----------
export const MISSIONS = {
  ring: "1. Ném qua vòng còn",
  far: "2. Ném xa nhất",
  pair: "3. 30° hay 60° xa hơn?",
  fruit: "4. Hứng quả đang rơi",
  top: "5. Hai cái bóng",
  mass: "6. Nặng, nhẹ và không khí",
  none: "Chơi tự do",
};
export const MISSION_IDS = Object.keys(MISSIONS).filter(id => id !== "none");
const TWO_PARTS = ["far", "pair", "top", "mass"];

/** The question before each part, its answers, and the right one. */
export const QUESTIONS = {
  ring: [{ text: "Muốn còn lọt vòng, phải ngắm vào đâu?", right: "above", options: [["at", "Đúng tâm vòng"], ["above", "Cao hơn vòng"], ["below", "Thấp hơn vòng"]] }],
  far: [
    { text: "Cùng v₀ = 12 m/s, tay ngang mặt bãi: góc nào ném xa nhất?", right: "a45", options: [["a30", "30°"], ["a45", "45°"], ["a60", "60°"], ["a75", "75°"]] },
    { text: "Lên ruộng bậc thang, tay cao 8 m: góc xa nhất còn là 45° không?", right: "less", options: [["less", "Nhỏ hơn 45°"], ["same", "Vẫn 45°"], ["more", "Lớn hơn 45°"]] },
  ],
  pair: [{ text: "Cùng v₀ = 15 m/s: quả ném góc 30° hay 60° rơi xa hơn?", right: "same", options: [["flat", "Quả 30°"], ["steep", "Quả 60°"], ["same", "Xa bằng nhau"]] }],
  fruit: [{ text: "Sóc buông quả đúng lúc em ném giỏ. Ngắm vào đâu để hứng được?", right: "at", options: [["above", "Cao hơn quả"], ["at", "Thẳng vào quả"], ["below", "Thấp hơn quả"]] }],
  top: [{ text: "Khi còn lên tới đỉnh, bóng của nó trên mặt đất sẽ thế nào?", right: "even", options: [["stop", "Dừng lại"], ["slow", "Chạy chậm lại"], ["even", "Vẫn chạy đều"]] }],
  mass: [
    { text: "Cùng v₀, cùng góc: còn nặng gấp đôi sẽ rơi ở đâu?", right: "same", options: [["near", "Gần hơn"], ["same", "Cùng chỗ"], ["far", "Xa hơn"]] },
    { text: "Giờ có lực cản không khí. Quả nào bay xa hơn?", right: "heavy", options: [["light", "Quả nhẹ 0,3 kg"], ["same", "Vẫn như nhau"], ["heavy", "Quả nặng 0,6 kg"]] },
  ],
};
const GUESSES = new Set(Object.values(QUESTIONS).flat().flatMap(q => q.options.map(o => o[0])));
export const question = s => QUESTIONS[s.mission]?.[s.part] ?? null;
/** The first throw is itself the answer in every job but the ring, so there the guess comes first. */
export const mustGuess = s => s.guess === "none" && !!question(s) && s.mission !== "ring" && !s.ok;

const SETUP = {
  ring: [{ height: HAND, speed: 14, angle: 35 }],
  far: [{ height: 0, speed: 12, angle: 25 }, { height: 8, speed: 12, angle: 60 }],
  pair: [{ height: 0, speed: 15, angle: 60 }, { height: 0, speed: 15, angle: 45 }],
  fruit: [{ height: HAND, speed: 12, angle: 50 }],
  top: [{ height: HAND, speed: 15, angle: 60, slow: true, shadows: true, showVectors: true }],
  mass: [{ height: 0, speed: 18, angle: 45 }, { height: 0, speed: 18, angle: 45, drag: true }],
  none: [{ height: HAND, speed: 14, angle: 45 }],
};

/** What the learner may choose in this job. A range with equal ends is locked. */
export function limits(s) {
  const all = { speed: [RANGE.speed.min, RANGE.speed.max], angle: [RANGE.angle.min, RANGE.angle.max] };
  const lock = v => [v, v];
  if (s.mission === "far") return { ...all, speed: lock(12) };
  if (s.mission === "pair") return { speed: lock(15), angle: s.part ? all.angle : lock(60) };
  if (s.mission === "top") return { speed: lock(15), angle: [30, 75] };
  if (s.mission === "mass") return { speed: lock(18), angle: [20, 70] };
  return all;
}
export const locked = (s, key) => limits(s)[key][0] === limits(s)[key][1];

/** Set speed and angle, kept inside what the job allows. */
export function aim(s, speed, angle) {
  const l = limits(s);
  s.speed = Math.min(l.speed[1], Math.max(l.speed[0], within(speed, RANGE.speed)));
  s.angle = Math.min(l.angle[1], Math.max(l.angle[0], within(angle, RANGE.angle)));
}

export const poleOf = s => ({ x: s.poleX, y: s.ringY });
export const fruitOf = s => FRUITS[s.fruitNo];
export const hasRing = s => s.mission === "ring" || s.mission === "none";

/** The balls in the air: one, or two thrown at the same instant. */
export function shotsOf(s) {
  if (s.mission === "pair") return [paramsOf(s, { angle: s.part ? PAIR_A[s.pairNo] : 30 }), paramsOf(s)];
  if (s.mission === "mass") return [paramsOf(s, { mass: 0.3 }), paramsOf(s, { mass: 0.6 })];
  if (s.mission === "none" && s.partner === "complement") return [paramsOf(s), paramsOf(s, { angle: 90 - s.angle })];
  if (s.mission === "none" && s.partner === "heavy") return [paramsOf(s), paramsOf(s, { mass: s.mass * 2 })];
  return [paramsOf(s)];
}
const mainOf = s => (s.mission === "pair" ? 1 : 0); // the ball the learner aims

/** Flights are asked for many times per frame; the same throw is worked out once. */
const known = new Map();
function flightOf(p) {
  const key = [p.speed, p.angle, p.height, p.gravity, p.drag ? 1 : 0, p.mass].join("|");
  let f = known.get(key);
  if (!f) {
    if (known.size > 400) known.clear();
    known.set(key, (f = flight(p)));
  }
  return f;
}

/** Each ball's whole way, with the fall from the rim if it touches it. */
export function tracksOf(s) {
  return shotsOf(s).map(p => {
    const f = flightOf(p);
    const track = { p, f, ring: null, fall: null, time: f.time, range: f.range, maxHeight: f.maxHeight };
    if (s.mission === "fruit") {
      const m = meet(p, fruitOf(s));
      if (m.kind === "catch") { // what happens to basket and fruit together is not computed: the clock stops there
        const q = at(f, m.t);
        Object.assign(track, { time: m.t, range: q.x, maxHeight: f.apexTime < m.t ? f.maxHeight : q.y });
      }
      return track;
    }
    if (!hasRing(s)) return track;
    track.ring = ringOutcome(f, poleOf(s));
    if (track.ring.kind === "rim") {
      track.fall = flightOf({ ...p, speed: 0, angle: 0, height: track.ring.y }); // it loses its speed and drops
      track.time = track.ring.t + track.fall.time;
      track.range = s.poleX;
      if (f.apexTime > track.ring.t) track.maxHeight = track.ring.y;
    }
    return track;
  });
}
export function trackAt(track, t) {
  if (!track.fall || t <= track.ring.t) return at(track.f, Math.min(t, track.time));
  const q = at(track.fall, t - track.ring.t);
  return { ...q, x: track.range };
}
/** The clock stops when the last ball is down. */
export const lastTime = s => Math.max(...tracksOf(s).map(t => t.time));

/** Write the ball the learner aimed, at time s.time, into the state. */
export function place(s) {
  const track = tracksOf(s)[mainOf(s)];
  const now = trackAt(track, s.time);
  const top = track.f.apexTime <= s.time ? track.maxHeight : now.y;
  Object.assign(s, { ...now, maxHeight: s.phase === "ready" ? s.height : top });
  return s;
}
export function toss(s) {
  s.phase = "flying";
  s.time = 0;
  return place(s);
}
/** Run the clock; true when the last ball has just come down. */
export function advance(s, dt) {
  if (s.phase !== "flying") return false;
  const end = lastTime(s);
  s.time = Math.min(end, s.time + dt);
  if (s.time >= end) s.phase = "landed";
  place(s);
  return s.phase === "landed";
}
/** Look at another moment of a finished throw. */
export function look(s, t) {
  if (s.phase !== "landed") return;
  s.time = Math.min(lastTime(s), Math.max(0, Number.isFinite(t) ? t : 0));
  place(s);
}
export function rearm(s) {
  s.phase = "ready";
  s.time = 0;
  return place(s);
}

/** Seconds between two marks of the shadows: few enough to count. */
export const tickOf = time => [0.1, 0.25, 0.5, 1, 2, 5].find(d => time / d <= 13) ?? 10;

/** Farthest whole-degree angle for this throw, air included. */
export function bestAngle(p) {
  let best = { angle: 0, range: -1 };
  for (let angle = 0; angle <= 90; angle++) {
    const range = p.drag ? flightOf({ ...p, angle }).range : ideal({ ...p, angle }).range;
    if (range > best.range) best = { angle, range };
  }
  return best;
}
/** The flag of job 2 stands a hand's width short of the best that is possible. */
export const flagOf = s => Math.floor((farthest(s).range - 0.05) * 10) / 10;

// ---------- the flow of a job ----------
export const initialState = () =>
  ready({
    speed: 14, // m/s
    angle: 35, // degrees
    height: HAND, // m, the hand above the field
    gravity: G, // m/s²
    drag: false,
    mass: MASS, // kg
    showVectors: true,
    shadows: false,
    slow: false,
    phase: "ready", // "ready" | "flying" | "landed"
    x: 0, // m
    y: 0, // m
    vx: 0, // m/s
    vy: 0, // m/s
    time: 0, // s since the throw
    maxHeight: 0, // m, highest point so far
    poleX: POLES[0].x, // m
    ringY: POLES[0].y, // m
    poleNo: 0,
    fruitNo: 0,
    pairNo: 0,
    partner: "none",
    ribbon: "five",
    mission: "ring",
    part: 0,
    guess: "none",
    ok: false, // this part has given its answer
    finished: false, // the whole job is done
    rose: false, // been through the ring on the way up
    fell: false, // … and on the way down
    caughtAt: 0, // m/s, speed of the first catch
  });

export function startMission(s, id, part = 0) {
  s.mission = Object.hasOwn(MISSIONS, id) ? id : "none";
  s.part = part && TWO_PARTS.includes(s.mission) ? 1 : 0;
  Object.assign(s, { guess: "none", ok: false, finished: false, rose: false, fell: false, caughtAt: 0 });
  Object.assign(s, { gravity: G, drag: false, mass: MASS, partner: "none", slow: false, shadows: false }, SETUP[s.mission][s.part] ?? SETUP[s.mission][0]);
  if (s.mission === "ring") Object.assign(s, { poleX: POLES[s.poleNo].x, ringY: POLES[s.poleNo].y });
  aim(s, s.speed, s.angle);
  return rearm(s);
}
export const canGoOn = s => s.ok && !s.finished && s.part === 0 && ["far", "pair", "mass"].includes(s.mission);
/** The same job with another pole, fruit or pair of angles. */
export const hasOther = s => ["ring", "fruit"].includes(s.mission) || (s.mission === "pair" && s.part === 1);
export function another(s) {
  if (!hasOther(s)) return false;
  if (s.mission === "ring") s.poleNo = (s.poleNo + 1) % POLES.length;
  if (s.mission === "fruit") s.fruitNo = (s.fruitNo + 1) % FRUITS.length;
  if (s.mission === "pair") s.pairNo = (s.pairNo + 1) % PAIR_A.length;
  const guess = s.guess;
  startMission(s, s.mission, s.part);
  s.guess = guess;
  return true;
}

/** What the throw did, in the terms of the job. */
export function outcome(s) {
  const tracks = tracksOf(s);
  const [a, b] = tracks;
  if (s.mission === "ring" || s.mission === "none") return { ...a.ring, a, b };
  // measured to the centimetre, as it is shown
  if (s.mission === "far") return { L: a.range, flag: flagOf(s), reached: Math.round(a.range * 100) >= Math.round(flagOf(s) * 100), best: farthest(s) };
  if (s.mission === "pair") return { a, b, gap: b.range - a.range };
  if (s.mission === "fruit") return meet(a.p, fruitOf(s));
  if (s.mission === "mass") return { a, b, gap: b.range - a.range };
  return { a };
}
const samePlace = o => Math.abs(o.gap) <= 0.1; // m
const isTwin = s => { const a = PAIR_A[s.pairNo]; return Math.abs(s.angle - a) > 5; };

/**
 * A throw has ended: record what it achieved. Returns { part: this part has just given its answer,
 * guess: true | false | null, done: the job has just been finished, ring: a new way through the ring }.
 */
export function judge(s) {
  const news = { part: false, guess: null, done: false, ring: false };
  if (s.mission === "none" || s.phase !== "landed") return news;
  const o = outcome(s);
  const was = s.ok;
  if (s.mission === "ring" && o.kind === "pass") {
    const way = o.rising ? "rose" : "fell";
    news.ring = !s[way];
    s[way] = s.ok = true;
    news.done = s.rose && s.fell;
  }
  if (s.mission === "far" && o.reached) { s.ok = true; news.done = s.part === 1; }
  if (s.mission === "pair" && (s.part === 0 || (samePlace(o) && isTwin(s)))) { s.ok = true; news.done = s.part === 1; }
  if (s.mission === "fruit" && o.kind === "catch") {
    if (!s.caughtAt) s.caughtAt = s.speed;
    else news.done = Math.abs(s.speed - s.caughtAt) >= 2;
    s.ok = true;
  }
  if (s.mission === "top" && s.part === 0) s.ok = true;
  if (s.mission === "mass") { s.ok = true; news.done = s.part === 1; }
  news.part = s.ok && !was;
  if (news.part && question(s) && s.guess !== "none") news.guess = s.guess === question(s).right;
  if (s.finished) news.done = false;
  if (news.done) s.finished = true;
  if (s.mission === "top" && s.part === 0) Object.assign(s, { part: 1, ok: false, guess: "none" });
  return news;
}

/** Job 5, second part: the ball has been put down somewhere on its path. True when that finishes the job. */
export function judgeTop(s) {
  if (s.mission !== "top" || s.part !== 1 || s.phase !== "landed") return false;
  const f = tracksOf(s)[0].f;
  if (Math.abs(s.time - f.apexTime) > APEX_NEAR) return false;
  look(s, f.apexTime);
  if (s.finished) return false;
  s.ok = s.finished = true;
  return true;
}

/** Two steps of every job, for the chips: what they are and whether they are done. */
export function steps(s) {
  const at0 = s.part === 0;
  const done0 = at0 ? s.ok : true;
  const done1 = s.finished;
  if (s.mission === "ring") return [{ text: "Lọt lúc đang lên", done: s.rose }, { text: "Lọt lúc đang xuống", done: s.fell }];
  if (s.mission === "far") return [{ text: "Tay ngang mặt bãi", done: done0 }, { text: "Trên ruộng cao 8 m", done: done1 }];
  if (s.mission === "pair") return [{ text: "30° và 60°", done: done0 }, { text: `${PAIR_A[s.pairNo]}° và ${done1 ? 90 - PAIR_A[s.pairNo] : "?"}${done1 ? "°" : ""}`, done: done1 }];
  if (s.mission === "fruit") return [{ text: s.caughtAt ? `Hứng ở ${num(s.caughtAt)} m/s` : "Hứng được quả", done: s.caughtAt > 0 }, { text: "Hứng lại, đổi v₀", done: done1 }];
  if (s.mission === "top") return [{ text: "Ném, nhìn hai bóng", done: done0 }, { text: "Tìm chỗ chậm nhất", done: done1 }];
  if (s.mission === "mass") return [{ text: "Bỏ qua không khí", done: done0 }, { text: "Có không khí", done: done1 }];
  return [];
}

// ---------- words ----------
export const num = (n, digits = 1) => {
  if (Math.abs(n) < 0.5 * 10 ** -digits) n = 0;
  return n.toLocaleString("vi-VN", { maximumFractionDigits: digits }).replace("-", "−");
};
const list = t => (t.length > 1 ? `${t[0]} hoặc ${t[1]}` : t[0]);

/** Changes of one notch that bring the ball nearer the ring's centre; each one is tried on the model first. */
export function ringTips(s) {
  const p = shotsOf(s)[0];
  const gap = q => { const y = heightAt(q, s.poleX); return y === null ? -Infinity : y - s.ringY; };
  const now = gap(p);
  const nearer = q => { const g = gap(q); return now === -Infinity ? g > -Infinity : Math.abs(g) < Math.abs(now); };
  const tips = [];
  if (p.angle < 89 && nearer({ ...p, angle: p.angle + 1 })) tips.push("nâng góc lên");
  else if (p.angle > 0 && nearer({ ...p, angle: p.angle - 1 })) tips.push("hạ góc xuống");
  if (p.speed < RANGE.speed.max && nearer({ ...p, speed: p.speed + RANGE.speed.step })) tips.push("ném mạnh hơn");
  else if (p.speed > RANGE.speed.min && nearer({ ...p, speed: p.speed - RANGE.speed.step })) tips.push("ném nhẹ hơn");
  return tips;
}
function ringWords(s, o) {
  const tips = ringTips(s);
  // very steep throws jump past the ring from one degree to the next
  const tip = tips.length ? ` Thử ${list(tips)}.` : " Góc dốc thế này, lệch 1° đã trượt xa: thử giảm cả góc lẫn sức ném.";
  if (s.angle === 90) return ["Còn rơi lại đúng tay người ném.", "Ném thẳng đứng thì vₓ = 0, còn không đi tới phía cột. Hạ góc xuống."];
  if (o.kind === "short") return [num(o.land) === num(s.poleX) ? "Rơi ngay trước chân cột." : `Chưa tới cột: rơi ở ${num(o.land)} m, cột cách ${num(s.poleX)} m.`, tip.trim()];
  if (o.kind === "low") return [`Thấp quá: còn đi dưới tâm vòng ${num(-o.off, 2)} m.`, tip.trim()];
  if (o.kind === "high") return [`Cao quá: còn đi trên tâm vòng ${num(o.off, 2)} m.`, tip.trim()];
  const cm = Math.round(Math.abs(o.off) * 100), max = Math.round(TOL * 100);
  return ["Chạm vành rồi rơi xuống!", `Tâm quả còn lệch tâm vòng ${cm > max ? `${cm} cm` : `hơn ${max} cm một chút`}, phải trong ${max} cm mới lọt.${tip}`];
}
const wayWords = o => (Math.abs(o.vy) < 0.05 ? "gần như đúng lúc ở đỉnh" : o.rising ? "khi đang bay lên" : "khi đang rơi xuống");

/** Headline and reason for a finished throw. `news` is what judge() returned for it, if it has just ended. */
export function explain(s, news = {}) {
  const o = outcome(s);
  const main = tracksOf(s)[mainOf(s)];
  const T = main.time;
  const told = news.guess === true ? "Em đoán đúng! " : news.guess === false ? "Bất ngờ chưa? " : "";

  if (s.mission === "ring") {
    if (o.kind !== "pass") return ringWords(s, o);
    const drop = (s.gravity * o.t * o.t) / 2;
    const why = `Phải ngắm cao hơn vòng: sau ${num(o.t, 2)} s bay, còn đã thấp hơn đường ngắm ½gt² = ${num(drop)} m.`;
    if (s.finished) return [`${told}Lọt vòng ${wayWords(o)}. Đủ cả hai cách!`, `${why} Ném căng hay ném bổng đều tới được vòng.`];
    return [`${told}Lọt vòng ${wayWords(o)}!`, `${why} Giờ tìm cách kia: lọt lúc còn đang ${o.rising ? "rơi xuống" : "bay lên"}.`];
  }

  if (s.mission === "far") {
    const best = o.best;
    const own = `${num(s.angle, 0)}° cho L = ${num(o.L, 2)} m`;
    if (s.angle === 90) return ["Dốc nhất nhưng tầm xa bằng 0.", "Ném thẳng đứng, còn rơi lại đúng tay: vₓ = 0. Thử góc nhỏ hơn."];
    if (o.L === 0) return ["Còn chạm bãi ngay khi rời tay.", "Tay ngang mặt bãi mà ném ngang thì không bay được đoạn nào. Thử góc lớn hơn."];
    if (!o.reached) return [`${own}, còn thiếu ${num(o.flag - o.L, 2)} m tới cờ.`, `Thử góc ${s.angle < best.angle ? "lớn" : "nhỏ"} hơn. Mỗi cú ném để lại một chấm trên đồ thị.`];
    if (s.part === 0) return [`${told}Tới cờ! ${own}.`, "Xa nhất là 45°: L = v₀²·sin2α/g lớn nhất khi sin2α = 1. Góc bé thì chạm đất quá sớm, góc dốc thì đi ngang quá chậm."];
    return [`${told}Tới cờ! ${own}.`, `Từ trên cao, góc xa nhất chỉ khoảng ${num(best.angle, 0)}°. Còn có thêm thời gian rơi, nên vₓ lớn lợi hơn. 45° chỉ xa nhất khi nơi rơi ngang tầm tay ném.`];
  }

  if (s.mission === "pair") {
    const A = o.a.p.angle;
    if (s.part === 0) return [`${told}Xa bằng nhau: ${num(o.a.range)} m.`, `Quả 60° bay lâu hơn (${num(o.b.time, 2)} s so với ${num(o.a.time, 2)} s) nhưng đi ngang chậm hơn (vₓ ${num(o.b.p.speed * 0.5)} so với ${num(o.a.p.speed * cosOf(30))} m/s). Hai điều bù nhau vừa khít.`];
    if (samePlace(o) && isTwin(s)) return [`${A}° và ${s.angle}° rơi cùng một chỗ!`, `Hai góc cộng lại đúng 90° thì tầm xa bằng nhau, vì sin2α bằng nhau (khi nơi rơi ngang tầm tay ném).`];
    if (s.angle === 90) return ["Ném thẳng đứng thì rơi lại vào tay.", "vₓ = 0 nên tầm xa bằng 0. Thử góc nhỏ hơn."];
    if (!isTwin(s)) return [`Góc này gần như trùng ${A}°.`, `Hãy tìm một góc khác hẳn mà vẫn rơi đúng chỗ quả đỏ.`];
    const beyond = o.gap > 0;
    return [`Quả xanh rơi ${beyond ? "xa" : "gần"} hơn quả đỏ ${num(Math.abs(o.gap))} m.`, `Thử góc ${beyond || s.angle < A ? "lớn" : "nhỏ"} hơn ${s.angle}°.`];
  }

  if (s.mission === "fruit") {
    if (s.angle === 90) return ["Giỏ rơi lại đúng tay người ném.", "Ném thẳng đứng thì vₓ = 0, giỏ không đi tới phía cây. Hạ góc xuống."];
    if ((o.kind === "over" || o.kind === "under") && o.t >= o.over) return [
      o.over === o.down ? "Quả chạm bãi trước khi giỏ tới nơi." : "Giỏ chạm bãi trước khi tới chỗ quả.",
      `Em cũng ngắm ${o.kind === "over" ? "cao" : "thấp"} hơn quả: thử ${o.kind === "over" ? "hạ" : "nâng"} góc và ném mạnh hơn.`,
    ];
    if (o.kind === "over" || o.kind === "under") return [`Giỏ đi phía ${o.kind === "over" ? "trên" : "dưới"} quả, gần nhất cũng cách ${num(o.off)} m.`, `Em đã ngắm ${o.kind === "over" ? "cao" : "thấp"} hơn quả. Quả rơi, giỏ cũng rơi: thử ${o.kind === "over" ? "hạ" : "nâng"} góc.`];
    if (o.kind === "late") return ["Ngắm đúng, nhưng giỏ chạm bãi trước khi tới nơi.", "Giỏ bay chậm quá. Giữ nguyên góc, ném mạnh hơn."];
    const why = `Tới lúc gặp nhau (${num(o.t, 2)} s), giỏ và quả cùng rơi ½gt² = ${num(o.drop)} m so với đường ngắm.`;
    if (s.finished) return [`${told}Hứng được, v₀ = ${num(s.speed)} m/s!`, `${why} Vì thế cứ ngắm thẳng vào quả; v₀ chỉ đổi chỗ gặp nhau.`];
    const again = Math.abs(s.speed - s.caughtAt) < 2 && !news.part ? `Vẫn gần sức cũ (${num(s.caughtAt)} m/s): đổi v₀ ít nhất 2 m/s xem còn trúng không.` : "Giữ góc, đổi v₀ ít nhất 2 m/s: còn trúng không?";
    return [`${told}Hứng được quả rồi!`, `${why} ${again}`];
  }

  if (s.mission === "top") {
    const vx = main.f.p.speed * cosOf(main.f.p.angle);
    const tick = tickOf(T);
    if (s.finished) {
      const here = Math.abs(s.time - main.f.apexTime) < 1e-6;
      return [here ? `Chậm nhất ở đỉnh, nhưng không dừng: v = ${num(vx)} m/s.` : `Ở đây vₓ vẫn là ${num(vx)} m/s, vᵧ = ${num(s.vy)} m/s.`,
        `${here ? "Chỉ vᵧ = 0" : "Chỉ vᵧ thay đổi"}. Gia tốc luôn là g hướng xuống, cả lúc lên lẫn ở đỉnh. Ném xiên là hai chuyển động cùng lúc: chạy đều theo phương ngang và ném thẳng đứng.`];
    }
    if (Math.abs(s.time - main.f.apexTime) <= APEX_NEAR) return [`Ở đây v = ${num(Math.hypot(s.vx, s.vy))} m/s: vₓ = ${num(s.vx)}, vᵧ = ${num(s.vy)} m/s.`, "vᵧ gần bằng 0 rồi. Thả tay để chốt chỗ chậm nhất."];
    if (s.time < T) return [`Ở đây v = ${num(Math.hypot(s.vx, s.vy))} m/s: vₓ = ${num(s.vx)}, vᵧ = ${num(s.vy)} m/s.`, `Còn chỗ khác chậm hơn. vₓ không đổi, nên hãy tìm nơi vᵧ gần 0 nhất: kéo ${s.vy > 0 ? "tới" : "lùi"} thêm.`];
    return [`${told}Bóng chạy đều: cứ ${num(tick, 2)} s đi ${num(vx * tick, 2)} m.`, "Lúc còn ở đỉnh cũng vậy. Không lực nào đẩy nó tới trước nữa, chỉ có trọng lực kéo xuống. Giờ kéo quả còn dọc đường bay tới chỗ nó chậm nhất."];
  }

  if (s.mission === "mass") {
    if (s.part === 0) return [`${told}Rơi cùng chỗ, cùng lúc: ${num(o.a.range)} m, ${num(o.a.time, 2)} s.`, "Khi bỏ qua không khí, khối lượng không có mặt trong công thức nào của đường bay. Còn nặng chỉ khiến tay phải đẩy mạnh hơn mới đạt cùng v₀."];
    const best = bestAngle(o.a.p);
    return [`${told}Quả nặng xa hơn: ${num(o.b.range)} m so với ${num(o.a.range)} m.`, `Ở cùng tốc độ, lực cản như nhau nhưng quả nặng ít bị chậm lại hơn. Đường bay không còn là parabol: quả nhẹ bay xa nhất ở khoảng ${best.angle}°, không phải 45°.`];
  }

  // free play
  if (T === 0) return ["Còn chạm bãi ngay khi rời tay.", "Tay ngang mặt bãi mà ném ngang thì không bay được đoạn nào. Thử nâng góc hoặc nâng độ cao tay."];
  const way = o.kind === "pass" ? `Lọt vòng ${wayWords(o)}!` : s.angle === 90 ? "Còn rơi lại đúng tay người ném." : o.kind === "rim" ? "Chạm vành rồi rơi xuống!" : `Rơi cách chỗ ném ${num(main.range, 2)} m sau ${num(T, 2)} s.`;
  if (s.drag && s.angle < 90 && o.kind !== "rim") {
    const free = ideal(main.p);
    return [way, `Lực cản làm tầm xa ngắn đi ${num(free.range - main.range, 2)} m so với đường chấm (không có không khí). Công thức L, H, T không dùng được nữa.`];
  }
  if (o.b && s.partner === "complement" && o.kind !== "rim" && o.b.ring.kind !== "rim") {
    const sum = `${num(o.a.p.angle, 0)}° được ${num(o.a.range, 2)} m, ${num(o.b.p.angle, 0)}° được ${num(o.b.range, 2)} m.`;
    return [way, s.height === 0 ? `${sum} Tay ngang mặt bãi nên hai góc phụ nhau xa bằng nhau.` : s.angle === 45 ? `${sum} Hai góc này là một.` : `${sum} Tay cao hơn bãi nên hai góc phụ nhau không còn xa bằng nhau.`];
  }
  if (o.b && s.partner === "heavy" && o.kind !== "rim") return [way, "Quả nặng gấp đôi bay trùng khít: bỏ qua không khí thì khối lượng không ảnh hưởng."];
  if (o.kind === "rim") return [way, ringWords(s, o)[1]];
  return [way, `Lên cao nhất ${num(main.maxHeight, 2)} m. ${s.angle === 90 ? "vₓ = 0 nên tầm xa bằng 0." : `Suốt lúc bay vₓ = ${num(s.speed * cosOf(s.angle), 2)} m/s không đổi, chỉ vᵧ thay đổi.`}`];
}

// ---------- untrusted state ----------
const pick = (v, allowed, other) => (allowed.includes(v) ? v : other);
/** Keep only known keys with usable values, and work the ball's position out again from them. */
export function sanitize(incoming, base = initialState()) {
  const s = { ...base };
  const from = incoming && typeof incoming === "object" ? incoming : {};
  s.mission = pick(from.mission, Object.keys(MISSIONS), base.mission);
  s.part = from.part === 1 && TWO_PARTS.includes(s.mission) ? 1 : 0;
  for (const key of Object.keys(RANGE)) s[key] = within(typeof from[key] === "number" ? from[key] : base[key], RANGE[key]);
  const whole = (v, n) => (Number.isInteger(v) && v >= 0 && v < n ? v : 0);
  s.poleNo = whole(from.poleNo, POLES.length);
  s.fruitNo = whole(from.fruitNo, FRUITS.length);
  s.pairNo = whole(from.pairNo, PAIR_A.length);
  for (const key of ["showVectors", "shadows", "slow"]) if (typeof from[key] === "boolean") s[key] = from[key];
  s.ribbon = pick(from.ribbon, RIBBONS, base.ribbon);
  if (s.mission === "none") {
    s.gravity = pick(from.gravity, PLACES, base.gravity);
    s.mass = pick(from.mass, MASSES, base.mass);
    s.partner = pick(from.partner, PARTNERS, base.partner);
    s.drag = from.drag === true && s.gravity === G; // the drag figure is for our air
  } else {
    // a job fixes these; only what the learner may choose comes from outside
    Object.assign(s, { gravity: G, mass: MASS, partner: "none", height: (SETUP[s.mission][s.part] ?? SETUP[s.mission][0]).height, drag: s.mission === "mass" && s.part === 1 });
    if (s.mission === "ring") Object.assign(s, { poleX: POLES[s.poleNo].x, ringY: POLES[s.poleNo].y });
  }
  aim(s, s.speed, s.angle);
  s.ok = s.finished = s.rose = s.fell = false;
  s.caughtAt = 0;
  s.guess = "none";
  if (s.mission !== "none") {
    s.rose = s.mission === "ring" && from.rose === true;
    s.fell = s.mission === "ring" && from.fell === true;
    if (s.mission === "fruit" && typeof from.caughtAt === "number" && from.caughtAt > 0) s.caughtAt = within(from.caughtAt, RANGE.speed);
    s.ok = s.mission === "ring" ? s.rose || s.fell : s.mission === "fruit" ? s.caughtAt > 0 : from.ok === true;
    s.finished = s.mission === "ring" ? s.rose && s.fell : from.finished === true && s.ok && (s.mission === "fruit" || s.part === 1);
    if (s.mission !== "ring" && s.mission !== "fruit" && s.part === 1) s.ok = s.finished = from.finished === true && s.ok;
    if (GUESSES.has(from.guess) && question(s)?.options.some(o => o[0] === from.guess)) s.guess = from.guess;
  }
  // a throw caught in mid-air by the host has not been judged yet: it goes back into the hand
  s.phase = from.phase === "landed" ? "landed" : "ready";
  if (s.mission === "top" && s.part === 1) s.phase = "landed";
  s.time = s.phase === "ready" ? 0 : from.phase === "landed" && Number.isFinite(from.time) ? Math.min(lastTime(s), Math.max(0, from.time)) : lastTime(s);
  return place(s);
}

export { GUESSES };
