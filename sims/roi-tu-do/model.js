// Things let go from rest in and around an old bell tower.
//
// Only two forces act: the weight m·g and, where there is air, the drag F = ½·ρ·C·A·v². Buoyancy is
// left out, so nothing here may be a balloon. The equation dv/dt = g·(1 − v²/v_t²) has an exact
// solution for any starting speed, so every time and place below is a formula of the time and not
// a sum over frames: the frame rate cannot change a result. The only exception is the half-open
// parachute, whose area changes; that stretch is integrated once, in fine fixed steps.
// Distances are measured downwards from where the thing was let go. SI units throughout.

export const WORLDS = {
  earth: { name: "Trái Đất", g: 9.8 },
  moon: { name: "Mặt Trăng", g: 1.62 },
  mars: { name: "Sao Hỏa", g: 3.71 },
  venus: { name: "Sao Kim", g: 8.87 },
  jupiter: { name: "Sao Mộc", g: 24.79 },
};
export const G = WORLDS.earth.g; // m/s²
export const RHO = 1.2; // density of air, kg/m³
export const SOUND = 340; // m/s

const disc = r => Math.PI * r * r;
// mass (kg), cross-section facing the motion (m²), drag coefficient. `mid` is the name inside a sentence.
export const OBJECTS = {
  steel: { name: "Bi thép", mid: "bi thép", mass: 0.264, area: disc(0.02), drag: 0.47 }, // the three balls
  wood: { name: "Bi gỗ", mid: "bi gỗ", mass: 0.024, area: disc(0.02), drag: 0.47 }, // are all 4 cm across
  pong: { name: "Bóng bàn", mid: "quả bóng bàn", mass: 0.0027, area: disc(0.02), drag: 0.47 },
  feather: { name: "Lông chim", mid: "lông chim", mass: 1e-4, area: 2e-3, drag: 1.2 },
  paper: { name: "Giấy phẳng", mid: "tờ giấy phẳng", mass: 5e-3, area: 0.0624, drag: 1.2 }, // a flat A4 sheet, face down
  crumple: { name: "Giấy vo", mid: "tờ giấy vo tròn", mass: 5e-3, area: disc(0.03), drag: 0.5 }, // the same sheet
  stone: { name: "Hòn đá", mid: "hòn đá", mass: 2.4, area: disc(0.06), drag: 0.47 },
  melon: { name: "Dưa hấu", mid: "quả dưa", mass: 3, area: disc(0.09), drag: 0.47 },
};
export const SHELF = ["steel", "wood", "pong", "crumple", "paper", "feather"]; // what may be put on the trapdoors

// ---------- falling ----------
/** √(2mg/(ρCA)), the speed at which the drag equals the weight; Infinity without air. env = { g, rho }. */
export function terminalSpeed(env, name) {
  const o = OBJECTS[name];
  return env.rho > 0 ? Math.sqrt((2 * o.mass * env.g) / (env.rho * o.drag * o.area)) : Infinity;
}

/** Speed and distance after t seconds of falling, starting with speed v0 downwards. vt may be Infinity. */
export function fall(g, vt, t, v0 = 0) {
  if (vt === Infinity) return { v: v0 + g * t, y: v0 * t + 0.5 * g * t * t };
  const x = (g * t) / vt;
  const r = v0 / vt;
  const th = Math.tanh(x);
  // y = (vt²/g)·ln(cosh x + r·sinh x), written so that it cannot overflow
  return { v: (vt * (r + th)) / (1 + r * th), y: ((vt * vt) / g) * (x + Math.log1p(((r - 1) * -Math.expm1(-2 * x)) / 2)) };
}

/** Time to fall h metres, starting with speed v0. From rest and without air: √(2h/g). */
export function timeToFall(g, vt, h, v0 = 0) {
  if (!(h > 0)) return 0;
  if (vt === Infinity) return (2 * h) / (v0 + Math.sqrt(v0 * v0 + 2 * g * h));
  const k = (g * h) / (vt * vt);
  const r = v0 / vt;
  return (vt / g) * (k + Math.log((1 + Math.sqrt(Math.max(0, r * r - (r * r - 1) * -Math.expm1(-2 * k)))) / (1 + r)));
}

export const fallTime = (env, name, h = env.height) => timeToFall(env.g, terminalSpeed(env, name), h);

/** Where a body let go at height env.height is after t seconds; it stays on the ground once landed. */
export function motion(env, name, t) {
  const T = fallTime(env, name);
  const landed = t >= T;
  const { v, y } = fall(env.g, terminalSpeed(env, name), Math.min(Math.max(0, t), T));
  const fallen = landed ? env.height : Math.min(y, env.height);
  return { fallen, h: env.height - fallen, v, landed };
}

/** Distances fallen at 0, Δt, 2Δt, … up to `until`, never past the landing. */
export function strobe(env, name, interval, until = Infinity) {
  const stop = Math.min(until, fallTime(env, name)) + 1e-9;
  const marks = [];
  for (let k = 0; k * interval <= stop && k < 400; k++) marks.push(motion(env, name, k * interval).fallen);
  return marks;
}

// ---------- the jobs ----------
export const GUESSES = ["none", "a", "b", "c"];
export const LIFT = { min: 1, max: 20, step: 0.5 }; // m, how high the platform may be hoisted
export const FLAG = { min: 0, max: 13, step: 0.1 }; // m, from the landing spot
export const CART = { start: 14, half: 1.2 }; // m: where the cart sets off, half the length of its straw
export const CARTSPEED = { min: 1, max: 5, step: 0.5 }; // m/s
export const TUBE = 3; // m, the glass tube
export const STROKES = 7;
export const SHAFT = 19.6; // m, from the trapdoor to the floor bell
export const BELL = { min: 0.4, max: 19.2, step: 0.1 }; // m below the trapdoor
export const BELL_GAP = 1; // m between neighbours, so that they can be told apart and grabbed
export const BELL_KEYS = ["bell1", "bell2", "bell3"];
export const EVEN = 0.035; // s, how far a beat may be off
export const ROPE = { min: 1, max: 40, step: 0.1 }; // m
export const WELLS = [[18.4], [30, 26, 35]]; // m, for each half of the job
export const WELL_OK = [1.5, 1]; // m
export const JUMP = { height: 300, mass: 5, body: 0.112, dragC: 1.3, opening: 1.5, safe: 5, limit: 35 }; // m, kg, m², –, s, m/s, s
export const CANOPY = { min: 1, max: 4, step: 0.1 }; // m across
export const INTERVALS = [0.05, 0.1, 0.2, 0.5]; // s

// `set` is what is on the stage when the job starts; `open` is what the learner may change.
export const JOBS = {
  race: {
    n: 1, title: "Ai chạm đất trước?", open: ["obj1", "obj2", "height"],
    parts: [
      {
        ask: "Hai viên bi to bằng nhau, nhưng bi thép nặng gấp 11 lần bi gỗ. Thả cùng lúc từ độ cao 2 m, viên nào chạm đất trước?",
        options: ["Bi thép, thấy rõ", "Bi gỗ", "Gần như cùng lúc"], right: "c", set: { obj1: "steel", obj2: "wood", height: 2 },
      },
      {
        ask: "Hai tờ giấy A4 giống hệt nhau, một tờ vo tròn, một tờ để phẳng. Thả cùng lúc từ độ cao 2 m, tờ nào chạm đất trước?",
        options: ["Tờ vo tròn", "Tờ để phẳng", "Cùng lúc"], right: "a", set: { obj1: "crumple", obj2: "paper", height: 2 },
      },
    ],
  },
  pump: {
    n: 2, title: "Rút hết không khí", open: ["strokes"],
    parts: [{
      ask: "Rút gần hết không khí trong ống thủy tinh rồi thả bi thép và lông chim cùng lúc. Lông chim sẽ thế nào?",
      options: ["Lơ lửng, không rơi", "Vẫn rơi chậm hẳn", "Rơi nhanh như bi"], right: "c", set: { obj1: "steel", obj2: "feather", height: TUBE, strokes: 0 },
    }],
  },
  bells: {
    n: 3, title: "Chuông ngân đều nhịp", open: BELL_KEYS,
    parts: [{
      ask: "Bi rơi dọc tháp, chạm dây là chuông kêu. Muốn chuông kêu đều nhịp thì phải treo 3 quả chuông thế nào?",
      options: ["Cách đều nhau", "Càng xuống càng thưa", "Càng xuống càng dày"], right: "b", set: { obj1: "steel", bell1: 4.9, bell2: 9.8, bell3: 14.7 },
    }],
  },
  well: {
    n: 4, title: "Giếng sâu bao nhiêu?", open: ["rope"],
    parts: [
      {
        ask: "Thả một hòn đá, trong 1 giây đầu nó rơi được 4,9 m. Nếu rơi suốt 2 giây thì nó rơi được bao nhiêu mét?",
        options: ["9,8 m", "14,7 m", "19,6 m"], right: "c", set: { rope: 5 },
      },
      {
        ask: "Lúc nãy tính ra 19,6 m mà giếng chỉ sâu 18,4 m. Trong 2,00 giây đồng hồ đếm được, có lúc nào hòn đá không rơi?",
        options: ["Lúc tiếng “tõm” chạy lên", "Lúc đá vừa rời tay", "Không có lúc nào"], right: "a", set: { rope: 5 },
      },
    ],
  },
  cart: {
    n: 5, title: "Thả dưa trúng xe rơm", open: ["flag", "cartSpeed", "window"],
    parts: [{
      ask: "Xe rơm chạy đều 3 m/s. Từ cửa sổ cao 4,9 m, thả khi xe còn cách 3 m thì trúng. Từ cửa sổ cao gấp 4 (19,6 m), phải thả khi xe còn cách bao xa?",
      options: ["3 m", "6 m", "12 m"], right: "b", set: { flag: 3, cartSpeed: 3, window: 19.6 },
    }],
  },
  chute: {
    n: 6, title: "Bung dù lúc nào?", open: ["canopy"],
    parts: [{
      ask: "Miu nhảy từ khinh khí cầu ở độ cao 300 m và chưa bung dù. Tốc độ rơi của Miu sẽ thế nào?",
      options: ["Tăng đều mãi", "Tăng chậm dần rồi gần như thôi tăng", "Không đổi ngay từ đầu"], right: "b", set: { canopy: 2.4 },
    }],
  },
  free: { n: 0, title: "Tháp thả tự do", open: ["obj1", "obj2", "height", "air", "place", "interval", "graph"], parts: [{ ask: "", options: [], right: "", set: {} }] },
};
export const JOB_IDS = Object.keys(JOBS).filter(id => id !== "free");
const COMMON = {
  obj1: "steel", obj2: "wood", height: 2, strokes: 0, bell1: 4.9, bell2: 9.8, bell3: 14.7, rope: 5, timed: false,
  flag: 3, cartSpeed: 3, window: 19.6, canopy: 2.4, air: true, place: "earth", interval: 0.1, graph: "v",
};

export const initialState = () => ({
  job: "race",
  part: 0, // which question of the job, 0 or 1
  guess: "none", // "a" | "b" | "c"
  ...COMMON, ...JOBS.race.parts[0].set,
  wellNo: 1, // which well of the second half is being measured
  sound: false, // bells, thuds and the splash
});

const has = (table, key) => typeof key === "string" && Object.hasOwn(table, key);
export const snap = (v, { min, max, step }) => {
  const n = Number.isFinite(v) ? v : min;
  return Math.min(max, Math.max(min, Number((min + Math.round((n - min) / step) * step).toFixed(4))));
};
const jobOf = s => JOBS[s.job] ?? JOBS.free;
export const partOf = s => jobOf(s).parts[s.part] ?? jobOf(s).parts[0];

/** Put a question on the stage. */
export function startJob(s, id, part = 0) {
  s.job = has(JOBS, id) ? id : "free";
  s.part = jobOf(s).parts[part] ? part : 0;
  Object.assign(s, COMMON, partOf(s).set, { guess: "none" });
  if (s.job === "free") s.height = 5;
  return s;
}

/** Nothing can be touched before the learner has guessed. */
export const locked = s => s.job !== "free" && s.guess === "none";
export const canChange = (s, key) => jobOf(s).open.includes(key) && !locked(s) && (key !== "air" || s.place === "earth") && (key !== "rope" || s.timed);

const ROPE_GUESS = { a: 9.8, b: 14.7, c: 19.6 }; // m, as in the answers of the well
/** Pick an answer. Where the answer is a place, the stage is then set up exactly that way, to be tried out. */
export function choose(s, letter) {
  if (!GUESSES.includes(letter) || s.job === "free") return;
  s.guess = letter;
  if (letter === "none") return;
  if (s.job === "bells") Object.assign(s, { a: { bell1: 4.9, bell2: 9.8, bell3: 14.7 }, b: { bell1: 3, bell2: 7.5, bell3: 13 }, c: { bell1: 7.6, bell2: 13.1, bell3: 17 } }[letter]);
  if (s.job === "cart") s.flag = { a: 3, b: 6, c: 12 }[letter];
  if (s.job === "well" && s.part === 0) s.rope = ROPE_GUESS[letter];
}

/** Move one bell; it cannot jump over its neighbours. */
export function hang(s, i, d) {
  const lo = i ? s[BELL_KEYS[i - 1]] + BELL_GAP : BELL.min;
  const hi = i < 2 ? s[BELL_KEYS[i + 1]] - BELL_GAP : BELL.max;
  const v = snap(d, BELL);
  return (s[BELL_KEYS[i]] = Number(Math.min(hi, Math.max(lo, v)).toFixed(4)));
}

/** Put a thing on trapdoor 1 or 2. */
export function place(s, slot, id) {
  if (!SHELF.includes(id)) return false;
  s[slot === 2 ? "obj2" : "obj1"] = id;
  return true;
}

// ---------- the pump ----------
export const airLeft = n => 0.25 ** n; // each stroke takes away three quarters of what is still there

/** Gravity, air and height of the drop that is set up now. */
export function env(s) {
  if (s.job === "pump") return { g: G, rho: RHO * airLeft(s.strokes), height: TUBE };
  if (s.job === "bells") return { g: G, rho: RHO, height: SHAFT };
  if (s.job === "cart") return { g: G, rho: RHO, height: s.window };
  if (s.job === "well") return { g: G, rho: RHO, height: depthOf(s) };
  if (s.job === "free") return { g: (WORLDS[s.place] ?? WORLDS.earth).g, rho: s.air && s.place === "earth" ? RHO : 0, height: s.height };
  return { g: G, rho: RHO, height: s.height };
}

// ---------- the well ----------
export const depthOf = s => { const list = WELLS[s.part] ?? WELLS[0]; return list[(s.wellNo - 1) % list.length] ?? list[0]; };
/** From letting go to hearing the splash: the fall, then the sound on its way up. */
export const splashTimes = depth => {
  const down = fallTime({ g: G, rho: RHO, height: depth }, "stone");
  return { down, up: depth / SOUND, heard: down + depth / SOUND };
};
/** The face of the stopwatch: hundredths of a second. Everything the learner works out starts from this number. */
export const watch = depth => Math.round(splashTimes(depth).heard * 100) / 100;
export const distanceIn = (t, g = G) => 0.5 * g * t * t;

// ---------- the parachute ----------
const canopyArea = d => JUMP.body + JUMP.dragC * Math.PI * (d / 2) ** 2; // C·A, m²
export const chuteSpeed = cda => Math.sqrt((2 * JUMP.mass * G) / (RHO * cda)); // terminal speed for a given C·A
export const FALLING_SPEED = chuteSpeed(JUMP.body); // without the parachute
export const canopySpeed = d => chuteSpeed(canopyArea(d));

/**
 * One jump. openAt = the moment the cord is pulled, or null. Returns at(t) and the landing.
 * The canopy fills evenly over JUMP.opening seconds; that stretch is worked out in steps of 1 ms.
 */
export function jump(canopy, openAt = null) {
  const free = t => ({ ...fall(G, FALLING_SPEED, t), cda: JUMP.body });
  const area = canopyArea(canopy);
  const H = JUMP.height;
  const T0 = timeToFall(G, FALLING_SPEED, H);
  const land = (t, v, cda) => ({ t, v, cda });
  let path = free;
  let landing = land(T0, free(T0).v, JUMP.body);
  if (openAt !== null && openAt < T0) {
    const from = free(openAt);
    const step = 0.001;
    const n = Math.round(JUMP.opening / step);
    const cdaAt = u => JUMP.body + (area - JUMP.body) * Math.min(1, u / JUMP.opening);
    const acc = (v, u) => G - (RHO * cdaAt(u) * v * v) / (2 * JUMP.mass);
    const table = [{ v: from.v, y: from.y }];
    for (let i = 0; i < n; i++) {
      const { v, y } = table[i];
      const u = i * step;
      const k1 = acc(v, u), k2 = acc(v + (k1 * step) / 2, u + step / 2), k3 = acc(v + (k2 * step) / 2, u + step / 2), k4 = acc(v + k3 * step, u + step);
      table.push({ v: v + (step * (k1 + 2 * k2 + 2 * k3 + k4)) / 6, y: y + step * v + (step * step * (k1 + k2 + k3)) / 6 });
    }
    const vt = chuteSpeed(area);
    const end = table[n];
    path = t => {
      if (t <= openAt) return free(t);
      const u = t - openAt;
      if (u >= JUMP.opening) { const f = fall(G, vt, u - JUMP.opening, end.v); return { v: f.v, y: end.y + f.y, cda: area }; }
      const i = Math.min(n - 1, Math.floor(u / step));
      const w = u / step - i;
      return { v: table[i].v * (1 - w) + table[i + 1].v * w, y: table[i].y * (1 - w) + table[i + 1].y * w, cda: cdaAt(u) };
    };
    if (end.y <= H) {
      const t = openAt + JUMP.opening + timeToFall(G, vt, H - end.y, end.v);
      landing = land(t, path(t).v, area);
    } else {
      const i = table.findIndex(p => p.y > H);
      const w = (H - table[i - 1].y) / (table[i].y - table[i - 1].y);
      const t = openAt + (i - 1 + w) * step;
      landing = land(t, path(t).v, cdaAt(t - openAt));
    }
  }
  const at = t => {
    const c = Math.min(Math.max(0, t), landing.t);
    const p = path(c);
    const drag = 0.5 * RHO * p.cda * p.v * p.v;
    return { t: c, v: p.v, y: Math.min(p.y, H), h: Math.max(0, H - p.y), drag, acc: G - drag / JUMP.mass, landed: t >= landing.t };
  };
  return { canopy, openAt, landing, at };
}

// ---------- one drop ----------
/** Everything let go together, with the exact moment of every thing that is going to happen. */
export function newRun(s) {
  const e = env(s);
  const base = { job: s.job, part: s.part, env: e, t: 0, events: [], done: false };
  const add = (t, kind, i = 0) => base.events.push({ t, kind, i });
  if (s.job === "chute") {
    base.jump = jump(s.canopy);
    add(base.jump.landing.t, "touchdown");
    base.end = base.jump.landing.t;
    return base;
  }
  if (s.job === "bells") {
    base.ids = ["steel"];
    base.rings = [...BELL_KEYS.map(key => s[key]), SHAFT].map(d => fallTime(e, "steel", d));
    base.rings.forEach((t, i) => add(t, "ring", i));
    base.end = base.rings[3];
  } else if (s.job === "well") {
    base.ids = ["stone"];
    base.splash = splashTimes(e.height);
    add(base.splash.down, "splash");
    add(base.splash.heard, "heard");
    base.end = base.splash.heard;
  } else if (s.job === "cart") {
    base.ids = ["melon"];
    base.go = (CART.start - s.flag) / s.cartSpeed; // the cart passes the flag, and only then the melon is let go
    base.T = fallTime(e, "melon");
    base.speed = s.cartSpeed;
    base.flag = s.flag;
    add(base.go, "drop");
    add(base.go + base.T, "melon");
    base.end = base.go + base.T;
  } else {
    base.ids = [s.obj1, s.obj2];
    base.times = base.ids.map(id => fallTime(e, id));
    base.times.forEach((t, i) => add(t, "landed", i));
    base.end = Math.max(...base.times);
  }
  base.events.sort((a, b) => a.t - b.t);
  return base;
}

/** Pull the cord during a jump. */
export function openChute(run) {
  if (!run.jump || run.jump.openAt !== null || run.done) return false;
  run.jump = jump(run.jump.canopy, run.t);
  run.events = [{ t: run.jump.landing.t, kind: "touchdown", i: 0 }];
  run.end = run.jump.landing.t;
  return true;
}

/** Advance the clock and return what has just happened, with the exact moments. */
export function stepRun(run, dt) {
  if (run.done) return [];
  run.t = Math.min(run.t + dt, run.end);
  const out = [];
  while (run.events.length && run.events[0].t <= run.t + 1e-12) out.push(run.events.shift());
  if (!run.events.length) run.done = true;
  return out;
}

/** Playing speed: short drops in slow motion, long waits speeded up. Always named on the stage. */
export function pace(run) {
  if (run.jump) return run.jump.openAt === null || run.t <= run.jump.openAt + JUMP.opening + 0.5 ? 1 : run.t > JUMP.limit ? 8 : 3;
  if (!run.times) return 1;
  const first = Math.min(...run.times);
  if (run.t < first - 1e-9 || run.end - first < 0.15) return first < 1 ? 0.25 : 1;
  return run.end - first > 4 ? 4 : 1;
}
export const paceText = k => (k < 1 ? `Quay chậm ${Math.round(1 / k)} lần` : k > 1 ? `Tua nhanh ${k} lần` : "Đúng tốc độ thật");

/** How far the cart's middle still is from the landing spot when the melon arrives (minus = it has passed). */
export const cartOffset = run => run.flag - run.speed * run.T;
export const cartAt = (run, t) => CART.start - run.speed * t; // m left of the landing spot

// ---------- words ----------
/** Vietnamese number with exactly `d` decimals. */
export const fx = (n, d = 2) => {
  const t = Math.abs(n).toFixed(d);
  return (n < 0 && Number(t) !== 0 ? "−" : "") + t.replace(".", ",");
};
/** The same without trailing zeros. */
export const nice = (n, d = 1) => { const t = fx(n, d); return t.includes(",") ? t.replace(/,?0+$/, "") : t; };
const cap = t => t[0].toUpperCase() + t.slice(1);
export const massText = kg => (kg >= 1 ? `${nice(kg)} kg` : `${nice(kg * 1000, 1)} g`);
export const airText = n => { const p = 100 * airLeft(n); return `${nice(p, p >= 1 ? 1 : p >= 0.1 ? 1 : p >= 0.01 ? 2 : 3)}%`; };
const cm = m => (m >= 1 ? `${fx(m, 1)} m` : m >= 0.01 ? `${fx(m * 100, m >= 0.1 ? 0 : 1)} cm` : `${fx(m * 1000, 1)} mm`);
const ms = t => Math.round(t * 1000) / 1000; // a light gate reads thousandths of a second

/** Compare the two things of a finished drop, from the numbers on the clocks. */
export function compare(run) {
  const [a, b] = run.ids;
  const [ta, tb] = run.times.map(ms);
  const exact = Math.abs(run.times[0] - run.times[1]);
  const slow = run.times[0] > run.times[1] ? 0 : 1;
  const first = 1 - slow;
  const [q, l] = [run.ids[first], run.ids[slow]].map(id => OBJECTS[id].mid);
  const gap = Math.abs(ta - tb);
  const left = exact > 0 ? motion(run.env, run.ids[slow], run.times[first]).h : 0; // m still to go
  return { same: a === b, exact, gap, first, slow, quick: q, late: l, left, leftText: cm(left), gapText: gap > 0 ? `${fx(gap, 3)} s` : "chưa tới 0,001 s" };
}

const heavier = run => { const [a, b] = run.ids.map(id => OBJECTS[id].mass); return a === b ? 0 : Math.max(a, b) / Math.min(a, b); };

function raceWords(s, run) {
  const c = compare(run);
  const h = `${nice(run.env.height)} m`;
  const head = c.same ? "Hai vật giống hệt nhau nên chạm đất cùng lúc. Kéo một vật khác từ khay lên để so."
    : c.exact < 1e-9 ? `${run.env.g === G ? "Không có không khí" : `Ở ${WORLDS[s.place].name}, trong ống chân không`}: hai vật chạm đất cùng lúc sau ${fx(run.times[0], 3)} s, nặng nhẹ gì cũng vậy. Tính ngược lại từ số đo: g = 2h/t² ≈ ${nice((2 * run.env.height) / ms(run.times[0]) ** 2, 2)} m/s².`
      : `${cap(c.quick)} chạm đất trước ${c.gapText}; lúc đó ${c.late} còn cách đất ${c.leftText}.`;
  const why = c.same || c.exact < 1e-9 ? "" : ` So với trọng lượng, không khí cản ${c.late} nhiều hơn.`;
  if (s.job === "free") return { met: false, text: head + why };
  const asked = JOBS.race.parts[s.part].set;
  const same = run.env.height === asked.height && [asked.obj1, asked.obj2].every(id => run.ids.includes(id));
  if (!same) return { met: false, text: `Từ ${h}: ${head[0].toLowerCase()}${head.slice(1)}${why}` };
  if (s.part === 0) return { met: true, text: `Bi thép tới trước, nhưng chỉ ${c.gapText}! Nặng gấp 11 thì bị kéo mạnh gấp 11, mà cũng khó tăng tốc gấp 11. Chút chênh lệch là do không khí: kéo thang máy lên 20 m để thấy nó lớn dần.` };
  return { met: true, text: `Tờ vo tròn tới trước ${c.gapText}, dù hai tờ nặng như nhau. Tờ phẳng hứng nhiều không khí nên bị cản nhiều. Vậy vật rơi chậm là vì không khí, không phải vì nhẹ.` };
}

function pumpWords(s, run) {
  const c = compare(run);
  const left = airText(s.strokes);
  if (s.strokes === 0) return { met: false, text: `Ống còn đầy không khí: lông chim tới sau bi thép ${c.gapText}. Giờ kéo cần bơm lên xuống để rút không khí ra rồi thả lại.` };
  if (c.gap > 0.01 + 1e-9) return { met: false, text: `Còn ${left} không khí: lông chim chỉ còn tới sau ${c.gapText}. Càng ít không khí, lông chim càng bám sát viên bi. Bơm tiếp!` };
  return { met: true, text: `Còn ${left} không khí: hai vật chỉ chênh nhau ${c.gapText}. Không có không khí thì vật không lơ lửng: trọng lực vẫn kéo, và mọi vật rơi nhanh như nhau. Đó là rơi tự do.` };
}

/** The four beats, how far each ring is from an even rhythm, and the distances between the bells. */
export function rhythm(s, run) {
  const spots = [...BELL_KEYS.map(key => s[key]), SHAFT];
  const gaps = spots.map((d, i) => d - (spots[i - 1] ?? 0));
  const beats = run.rings.map((t, i) => t - (run.rings[i - 1] ?? 0));
  const even = run.rings[3] / 4;
  const off = run.rings.slice(0, 3).map((t, i) => t - even * (i + 1)); // + = rings too late
  return { spots, gaps, beats, even, off, ok: beats.every(b => Math.abs(b - even) <= EVEN) };
}

function bellWords(s, run) {
  const r = rhythm(s, run);
  const beats = r.beats.map(b => fx(b)).join(" – ");
  if (r.ok) return { met: true, text: `Đều nhịp rồi: ${beats} s! Các quãng dài ${r.gaps.map(d => fx(d, 1)).join(" – ")} m, gần đúng 1 : 3 : 5 : 7. Thời gian bằng nhau nhưng quãng đường dài dần, vì mỗi giây bi nhanh thêm gần 9,8 m/s.` };
  const worst = r.off.reduce((k, x, i) => (Math.abs(x) > Math.abs(r.off[k]) ? i : k), 0);
  const long = Math.max(...r.beats), short = Math.min(...r.beats);
  const shape = r.beats.every((b, i) => !i || b < r.beats[i - 1]) ? "Chuông kêu dồn dập dần, vì bi càng rơi càng nhanh" : "Chuông kêu chưa đều";
  return { met: false, text: `${shape}: nhịp dài nhất ${fx(long)} s, ngắn nhất ${fx(short)} s. Chuông ${worst + 1} kêu ${r.off[worst] > 0 ? "muộn: kéo nó lên" : "sớm: kéo nó xuống"} rồi thả lại.` };
}

/** What the bucket finds at the end of the rope. diff > 0 = the rope is too long. */
export function tryRope(s) {
  const depth = depthOf(s);
  const diff = s.rope - depth;
  const t = watch(depth);
  const up = splashTimes(depth).up;
  const met = Math.abs(diff) <= WELL_OK[s.part] + 1e-9;
  if (met && s.part === 0) return { met, diff, text: `Gàu chạm nước! Rơi lâu gấp 2 thì được quãng đường gấp 4: 4,9 × 2² = 19,6 m, vì càng rơi càng nhanh. Đo lại bằng dây thì giếng sâu ${fx(depth, 1)} m, ngắn hơn một chút. Vì sao nhỉ?` };
  if (met) return { met, diff, text: `Giỏi lắm, giếng sâu ${fx(depth, 1)} m! Nếu tính cả ${fx(t)} s thì ra tới ${fx(distanceIn(t), 1)} m. Phải bớt ${fx(up)} s tiếng “tõm” chạy lên, vì lúc ấy đá đã nằm dưới nước rồi.` };
  const far = Math.abs(diff);
  if (diff < 0) return { met, diff, text: `Gàu còn treo trên mặt nước, dây thiếu ${far >= 5 ? "nhiều" : "một đoạn"}. ${s.part === 0 ? "Đá rơi mỗi lúc một nhanh, nên giây thứ hai đi được nhiều hơn hẳn 4,9 m. Kéo thước dài thêm rồi thả gàu lại." : "Tính lại với quãng đường = 4,9 × t × t, kéo thước rồi thả gàu lại."}` };
  if (s.part === 1 && Math.abs(s.rope - distanceIn(t)) <= 1) return { met, diff, text: `Gàu chìm, dây dài quá! Em tính đúng công thức, nhưng ${fx(t)} s gồm cả lúc tiếng “tõm” chạy lên. Tiếng đi 340 m mỗi giây: bớt thời gian ấy ra rồi tính lại.` };
  return { met, diff, text: `Gàu chìm, dây dư ${far >= 5 ? "nhiều" : "một đoạn"}. Tính lại: quãng đường = 4,9 × t × t${s.part === 1 ? ", với t đã bớt lúc tiếng “tõm” chạy lên" : ""}.` };
}

/** By how much the cart's middle missed, as worked out by hand from the clock. */
export const missText = run => `${fx(Math.abs(run.flag - run.speed * (Math.round(run.T * 100) / 100)), 1)} m`;

function cartWords(s, run) {
  const off = cartOffset(run);
  const T = Math.round(run.T * 100) / 100; // what the clock shows; the rest is worked out from that, so that it can be checked by hand
  const way = run.speed * T;
  const trip = `xe đi ${nice(run.speed)} × ${fx(T)} = ${nice(way, 2)} m`;
  if (Math.abs(off) <= CART.half + 1e-9) {
    const why = run.env.height === 19.6 ? `Cao gấp 4 mà rơi chỉ lâu gấp 2: ${fx(T)} s` : `Rơi từ ${nice(run.env.height)} m mất ${fx(T)} s`;
    return { met: true, text: `Trúng xe rơm! ${why} (không có không khí: √(2h/g) = ${fx(Math.sqrt((2 * run.env.height) / run.env.g))} s). Trong lúc đó ${trip}, nên phải thả sớm chừng ấy.` };
  }
  const gap = missText(run);
  return { met: false, text: off > 0
    ? `Thả sớm quá: dưa chạm đất mà xe còn cách ${gap}. Dưa chỉ rơi ${fx(T)} s, trong lúc đó ${trip}. Kéo cờ lại gần tháp hơn.`
    : `Thả muộn quá: dưa chạm đất thì xe đã qua ${gap}. Dưa rơi mất ${fx(T)} s, trong lúc đó ${trip}. Kéo cờ ra xa tháp hơn.` };
}

function chuteWords(s, run) {
  const { landing, openAt, canopy } = run.jump;
  const v = `${fx(landing.v, 1)} m/s`;
  const flat = `Không bung dù thì tốc độ chỉ lên tới gần ${fx(FALLING_SPEED, 0)} m/s: lực cản lúc ấy gần bằng trọng lượng.`;
  if (openAt === null) return { met: false, text: `Miu rơi xuống đống rơm với ${v}! ${flat} Lần sau bung dù trước khi tới đất nhé.` };
  if (landing.v > JUMP.safe) return { met: false, text: canopySpeed(canopy) > JUMP.safe - 0.05 ? `Tới đất với ${v}: dù nhỏ quá, lực cản chưa đủ. Chọn dù rộng hơn.` : `Tới đất với ${v}: bung dù muộn quá, chưa kịp chậm lại. Lần sau bung ở độ cao lớn hơn.` };
  if (landing.t > JUMP.limit) return { met: false, text: `Êm đấy, ${v}, nhưng mất ${fx(landing.t, 0)} s, quá ${JUMP.limit} s rồi. ${canopySpeed(canopy) < 3 ? "Dù nhỏ hơn hoặc bung" : "Bung"} muộn hơn để rơi nhanh ở đoạn đầu.` };
  return { met: true, text: `Hạ cánh êm: ${v} sau ${fx(landing.t, 0)} s! Càng rơi nhanh, lực cản càng lớn. Khi lực cản gần bằng trọng lượng, tốc độ gần như thôi tăng. Dù rộng làm chuyện đó xảy ra ở tốc độ nhỏ.` };
}

/** What a finished drop shows: { met, text }. The well is judged by its rope, not by the stone. */
export function outcome(s, run) {
  if (s.job === "pump") return pumpWords(s, run);
  if (s.job === "bells") return bellWords(s, run);
  if (s.job === "cart") return cartWords(s, run);
  if (s.job === "chute") return chuteWords(s, run);
  if (s.job === "well") return { met: false, text: `Nghe “tõm” sau ${fx(watch(run.env.height))} s. ${s.part ? "Tính xem giếng sâu bao nhiêu, kéo thước dây tới số đó, rồi bấm Thả gàu." : `Thước dây đang để ${fx(s.rope, 1)} m${s.rope === ROPE_GUESS[s.guess] ? " như em đoán" : ""}. Bấm Thả gàu xem có vừa chạm nước không.`}` };
  return raceWords(s, run);
}

/** Is the guess settled by this drop? Only by the set-up the question asked about, or by a finished job. */
export function settles(s, run, result) {
  if (s.job === "chute") return result.met || run.jump.openAt === null;
  if (s.job === "cart") return run.env.height === 19.6 && run.speed === 3 && result.met;
  return result.met;
}

// ---------- untrusted state ----------
/** Keep only known keys with usable values, and only set-ups that the job allows. */
export function sanitize(incoming, base = initialState()) {
  const src = incoming && typeof incoming === "object" ? incoming : {};
  const out = { ...base };
  startJob(out, has(JOBS, src.job) ? src.job : base.job, src.part === 1 ? 1 : 0);
  out.wellNo = Number.isInteger(src.wellNo) && src.wellNo >= 1 && src.wellNo <= WELLS[1].length ? src.wellNo : 1;
  out.sound = src.sound === true;
  if (out.job !== "free" && GUESSES.includes(src.guess)) choose(out, src.guess);
  if (out.job === "well" && !locked(out)) out.timed = src.timed === true;
  if (out.job === "free" && has(WORLDS, src.place)) out.place = src.place;
  const take = (key, ok) => { if (canChange(out, key) && ok(src[key])) out[key] = src[key]; };
  for (const key of ["obj1", "obj2"]) take(key, v => SHELF.includes(v));
  take("air", v => typeof v === "boolean");
  take("interval", v => INTERVALS.includes(v));
  take("graph", v => v === "v" || v === "h");
  take("strokes", v => Number.isInteger(v) && v >= 0 && v <= STROKES);
  for (const [key, range] of Object.entries(RANGES)) if (canChange(out, key) && Number.isFinite(src[key])) out[key] = snap(src[key], range);
  const bells = BELL_KEYS.map(key => src[key]);
  if (canChange(out, "bell1") && bells.every(Number.isFinite)) {
    const d = bells.map(v => snap(v, BELL));
    if (d[1] - d[0] >= BELL_GAP - 1e-9 && d[2] - d[1] >= BELL_GAP - 1e-9) BELL_KEYS.forEach((key, i) => { out[key] = d[i]; });
  }
  return out;
}
export const RANGES = { height: LIFT, rope: ROPE, flag: FLAG, cartSpeed: CARTSPEED, window: { min: 5, max: 20, step: 0.1 }, canopy: CANOPY };
