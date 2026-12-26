// A clockmaker's workshop where the learner finds out what sets the period of a simple pendulum.
//
// The motion is the full equation θ'' = −(g/l)·sin θ, never the small-angle one, so a wide swing
// really is slower. Mass appears in the energy, the string tension and the air drag, and nowhere
// else: with no air it drops out of the motion. Angles are from the vertical, in radians inside a
// body and in degrees in the saved state; l runs from the pivot to the centre of the bob.

export const DEG = Math.PI / 180;
export const WORLDS = {
  moon: { name: "Mặt Trăng", g: 1.62 },
  mars: { name: "Sao Hỏa", g: 3.71 },
  venus: { name: "Sao Kim", g: 8.87 },
  earth: { name: "Trái Đất", g: 9.8 },
  jupiter: { name: "Sao Mộc", g: 24.79 },
};
export const G = WORLDS.earth.g; // m/s²
export const MYSTERY = ["mars", "venus", "moon", "jupiter"]; // the unknown worlds, in order

// ---------- one pendulum ----------
export const BOB_RADIUS = 0.04; // m; every bob has the same size, only the filling differs
const DRAG = 0.5 * 1.2 * 0.47 * Math.PI * BOB_RADIUS ** 2; // N/(m/s)², a ball in air at sea level
const MAX_MARKS = 60;

/** A pendulum hanging at rest. */
export const pendulum = ({ length = 1, mass = 1, gravity = G, air = false } = {}) => ({
  length, mass, gravity, air,
  angle: 0, omega: 0, time: 0,
  start: 0, // rad, where it was let go
  marks: [], // times at which full swings were completed
  halves: [], // times at which it turned round on the far side
  measuredPeriod: 0, // s, the last full swing; 0 before the first
});

const accel = (b, angle, omega) =>
  -(b.gravity / b.length) * Math.sin(angle) - (b.air ? ((DRAG * b.length) / b.mass) * Math.abs(omega) * omega : 0);

/** Advance by dt seconds. Mutates and returns the pendulum. A short string under strong gravity takes finer steps. */
export function step(b, dt) {
  const n = Math.max(1, Math.ceil((dt * Math.sqrt(b.gravity / b.length)) / 0.04));
  for (let i = 0; i < n; i++) rk4(b, dt / n);
  return b;
}

function rk4(b, dt) {
  const { angle: a, omega: w } = b;
  const k1w = accel(b, a, w);
  const k2a = w + (dt / 2) * k1w;
  const k2w = accel(b, a + (dt / 2) * w, k2a);
  const k3a = w + (dt / 2) * k2w;
  const k3w = accel(b, a + (dt / 2) * k2a, k3a);
  const k4a = w + dt * k3w;
  const k4w = accel(b, a + dt * k3a, k4a);
  b.angle = a + (dt / 6) * (w + 2 * k2a + 2 * k3a + k4a);
  b.omega = w + (dt / 6) * (k1w + 2 * k2w + 2 * k3w + k4w);
  // It turns round where ω changes sign: on the far side after half a swing, back home after a whole one.
  const side = Math.sign(b.start);
  if (side && w * b.omega <= 0 && w !== 0) {
    const at = b.time + (dt * w) / (w - b.omega);
    if (w * side > 0 && b.halves.length > b.marks.length) {
      b.measuredPeriod = at - (b.marks.at(-1) ?? 0);
      if (b.marks.length < MAX_MARKS) b.marks.push(at);
    } else if (w * side < 0 && b.halves.length === b.marks.length && b.halves.length < MAX_MARKS) b.halves.push(at);
  }
  b.time += dt;
}

/** Hold the bob at `angle` (rad) and let go from rest. */
export function release(b, angle) {
  return Object.assign(b, { angle, start: angle, omega: 0, time: 0, marks: [], halves: [], measuredPeriod: 0 });
}

/** The textbook formula T = 2π√(l/g), for small angles only. */
export const smallAnglePeriod = b => 2 * Math.PI * Math.sqrt(b.length / b.gravity);

/** The exact period at any amplitude below 180° (complete elliptic integral, by the arithmetic-geometric mean). */
export function exactPeriod(length, gravity, amplitude) {
  let x = 1;
  let y = Math.cos(amplitude / 2);
  for (let i = 0; i < 12; i++) [x, y] = [(x + y) / 2, Math.sqrt(x * y)];
  return (2 * Math.PI * Math.sqrt(length / gravity)) / x;
}

export function energy(b) {
  const kinetic = 0.5 * b.mass * (b.length * b.omega) ** 2;
  const potential = b.mass * b.gravity * b.length * (1 - Math.cos(b.angle));
  return { kinetic, potential, total: kinetic + potential };
}

/** Pull of the string, N: it holds the weight's share along the string and bends the path. */
export const tension = b => b.mass * (b.gravity * Math.cos(b.angle) + b.length * b.omega ** 2);

// ---------- the jobs ----------
export const ANGLE = { min: 5, max: 80, step: 1 }; // degrees; past 90° a string would go slack
export const LENGTH = { min: 0.2, max: 1.2, step: 0.01 }; // m
export const MASSES = [0.05, 0.1, 0.2, 0.4, 0.8]; // kg
export const NUT = { min: -6, max: 6, step: 0.1 }; // mm the bob is raised by the nut
export const COUNTS = [1, 10]; // full swings timed by one pair of presses
export const GUESSES = ["none", "a", "b", "c"];

// `set` is how the clockmaker hands it over; `open` lists what the learner may change.
export const JOBS = {
  mass: {
    n: 1, title: "Nặng gấp bốn", right: "c", swings: 3, maxAngle: 40, open: ["massA", "massB", "angleA", "air"],
    set: { lenA: 0.6, lenB: 0.6, massA: 0.1, massB: 0.4, angleA: 30, angleB: 30 },
    ask: "Quả B nặng gấp 4 lần quả A. Dây dài như nhau, thả cùng góc. Quả nào lắc nhanh hơn?",
    options: ["Quả nặng nhanh hơn", "Quả nhẹ nhanh hơn", "Cùng nhịp"],
  },
  amp: {
    n: 2, title: "Kéo ra xa hơn", right: "c", swings: 5, maxAngle: 80, open: ["angleB"],
    set: { lenA: 0.6, lenB: 0.6, massA: 0.2, massB: 0.2, angleA: 10, angleB: 20 },
    ask: "A thả ở 10°, B thả ở 20° nên B phải đi quãng đường dài gấp đôi. B lắc một lần mất bao lâu so với A?",
    options: ["Lâu gấp đôi", "Lâu hơn thấy rõ", "Gần như bằng A"],
  },
  length: {
    n: 3, title: "Lắc chậm gấp đôi", right: "c", swings: 2, maxAngle: 30, open: ["lenB", "angleA"],
    set: { lenA: 0.25, lenB: 0.25, massA: 0.2, massB: 0.2, angleA: 20, angleB: 20 },
    ask: "A lắc một lần mất 1 giây. Muốn B lắc một lần mất 2 giây thì dây B phải dài bằng mấy lần dây A?",
    options: ["2 lần (0,50 m)", "3 lần (0,75 m)", "4 lần (1,00 m)"],
  },
  timing: {
    n: 4, title: "Ngón tay bấm giờ", right: "b", swings: 0, maxAngle: 30, open: ["lenA", "angleA"],
    set: { lenA: 0.7, massA: 0.2, angleA: 15 },
    ask: "Đo chu kì bằng đồng hồ bấm giây: cách nào ra kết quả sát hơn?",
    options: ["Bấm 1 dao động", "Bấm 10 rồi chia 10", "Như nhau"],
  },
  clock: {
    n: 5, title: "Đồng hồ chạy sai", right: "a", swings: 0, maxAngle: 30, open: ["nut"],
    set: {},
    options: ["Nâng quả lắc lên", "Hạ quả lắc xuống", "Thay quả nặng hơn"],
  },
  planet: {
    n: 6, title: "Hành tinh nào đây?", right: "a", swings: 0, maxAngle: 80, open: ["lenA", "angleA"],
    set: { lenA: 0.5, massA: 0.2, angleA: 15 },
    options: ["Yếu hơn hẳn", "Gần như Trái Đất", "Mạnh hơn hẳn"],
  },
  thread: {
    n: 7, title: "Sợi chỉ sắp đứt", right: "b", swings: 1, maxAngle: 80, open: ["angleA"],
    set: { lenA: 0.6, massA: 0.4, angleA: 30, energy: true },
    ask: "Sợi chỉ này chỉ chịu được 7,5 N. Khi quả nặng lắc qua lắc lại, dây căng nhất ở đâu?",
    options: ["Ở hai biên", "Ở giữa, chỗ thấp nhất", "Đâu cũng như nhau"],
  },
  free: {
    n: 0, title: "Xưởng tự do", right: "", swings: 3, maxAngle: 80,
    open: ["lenA", "lenB", "massA", "massB", "angleA", "angleB", "world", "two", "air"],
    set: { lenA: 0.4, lenB: 0.9, massA: 0.1, massB: 0.4, angleA: 25, angleB: 25 },
    options: [],
  },
};
export const JOB_IDS = Object.keys(JOBS).filter(id => id !== "free");
const COMMON = {
  lenA: 0.6, lenB: 0.6, massA: 0.1, massB: 0.4, angleA: 30, angleB: 30, side: 1,
  world: "earth", two: true, air: false, count: 1, time1: 0, time10: 0, nut: 0, running: false,
  energy: false, // show the energy bars
};

export const initialState = () => ({
  job: "mass",
  guess: "none", // "a" | "b" | "c": which of the job's three answers the learner picked
  ...COMMON, ...JOBS.mass.set,
  clockNo: 1, // which clock is on the bench, 1…CLOCKS.length
  planetNo: 1, // which unknown world, 1…MYSTERY.length
  planetSolved: false,
});

const has = (table, key) => typeof key === "string" && Object.hasOwn(table, key);
const jobOf = s => JOBS[s.job] ?? JOBS.free;
export const snap = (v, { min, max, step }) => {
  const n = Number.isFinite(v) ? v : min;
  return Math.min(max, Math.max(min, Number((min + Math.round((n - min) / step) * step).toFixed(4))));
};

/** Pick one of the three answers. In the length job the clockmaker then hangs exactly that string. */
export function choose(s, letter) {
  if (!GUESSES.includes(letter) || s.job === "free") return;
  s.guess = letter;
  if (s.job === "length" && letter !== "none") s.lenB = { a: 0.5, b: 0.75, c: 1 }[letter];
}

/** Put a job on the bench the way the clockmaker hands it over. */
export function startJob(s, id) {
  s.job = has(JOBS, id) ? id : "free";
  Object.assign(s, COMMON, jobOf(s).set, { guess: "none" });
  if (id === "planet") s.planetSolved = false;
  return s;
}

/** The set-up stays as handed over until the learner has guessed. (An unknown world must be tried out first.) */
export const locked = s => s.job !== "free" && s.job !== "planet" && s.guess === "none";
/** The drag is worked out for the air of the Earth, so it is not on offer anywhere else. */
export const airHere = s => s.job !== "free" || s.world === "earth";
export const canChange = (s, key) => jobOf(s).open.includes(key) && !locked(s) && (key !== "air" || airHere(s));

export const angleRange = (s, key) => ({ ...ANGLE, min: s.job === "amp" && key === "angleB" ? 15 : ANGLE.min, max: jobOf(s).maxAngle });

export const lengthRange = s => ({ ...LENGTH, max: s.job === "timing" || s.job === "planet" ? 1 : LENGTH.max });

export function gravityOf(s) {
  if (s.job === "planet") return WORLDS[MYSTERY[(s.planetNo - 1) % MYSTERY.length] ?? "mars"].g;
  return s.job === "free" ? (WORLDS[s.world] ?? WORLDS.earth).g : G;
}

/** The pendulums on the beam, with everything that decides how they move. Angles in rad, signed. */
export function rig(s) {
  if (s.job === "clock") return [];
  const shared = { gravity: gravityOf(s), air: s.air === true && airHere(s) };
  const side = s.side < 0 ? -1 : 1;
  const a = { id: "A", length: s.lenA, mass: s.massA, angle: side * s.angleA * DEG, ...shared };
  const b = { id: "B", length: s.lenB, mass: s.massB, angle: side * s.angleB * DEG, ...shared };
  if (s.job === "mass" || s.job === "length") b.angle = a.angle; // let go together, from the same angle
  if (s.job === "mass" || s.job === "amp") b.length = a.length;
  const pair = ["mass", "amp", "length"].includes(s.job) || (s.job === "free" && s.two);
  return pair ? [a, b] : [a];
}

// ---------- one release ----------
export const THREAD_LIMIT = 7.5; // N

/** Let go of everything on the beam at the same moment. */
export const newRun = s => ({
  job: s.job,
  bodies: rig(s).map(p => Object.assign(release(pendulum(p), p.angle), { id: p.id })),
  need: jobOf(s).swings,
  time: 0,
  done: false, // enough swings to compare
  broken: null, // the thread job: where and how the thread broke
  pulls: [], // the thread job: string tension along the way
});

/** Advance a run. Returns true at the step in which it has just seen enough. */
export function stepRun(run, dt) {
  run.time += dt;
  if (run.broken) {
    const f = run.broken;
    if (!f.landed) { f.x += f.vx * dt; f.y += f.vy * dt - 0.5 * run.bodies[0].gravity * dt * dt; f.vy -= run.bodies[0].gravity * dt; }
    return false;
  }
  if (run.job !== "thread") for (const b of run.bodies) step(b, dt);
  else {
    // fine steps, so that the thread breaks at its limit and not a little above it
    const [b] = run.bodies;
    for (let i = 0; i < 20 && tension(b) < THREAD_LIMIT; i++) step(b, dt / 20);
    const pull = tension(b);
    if (!run.done) run.pulls.push({ angle: b.angle, pull });
    if (pull >= THREAD_LIMIT) {
      const v = b.length * b.omega;
      run.broken = {
        angle: b.angle, pull, landed: false, speed: Math.abs(v),
        x: b.length * Math.sin(b.angle), y: -b.length * Math.cos(b.angle), vx: v * Math.cos(b.angle), vy: v * Math.sin(b.angle),
      };
      run.done = true;
      return true;
    }
  }
  if (run.done || !run.need || run.bodies.some(b => b.marks.length < run.need)) return false;
  run.done = true;
  return true;
}

/** Mean period over the swings this run was asked to watch, s. */
export const meanPeriod = (run, i) => run.bodies[i].marks[run.need - 1] / run.need;

/** Release angle (degrees) from which the thread first breaks, exactly at the bottom: T = P(3 − 2cos θ₀). */
export const breakingAngle = (mass, gravity = G) => Math.acos((3 - THREAD_LIMIT / (mass * gravity)) / 2) / DEG;

// ---------- the stopwatch ----------
/**
 * What two presses `time` apart were really worth. period = the true period.
 * swings is the count to the nearest half; ok only if it is the count that was asked for.
 */
export function judgeTiming(time, count, period) {
  const turns = time / period;
  const swings = Math.round(turns * 2) / 2;
  if (Math.abs(turns - count) <= 0.25) return { ok: true, kind: "ok", swings: count };
  if (Math.abs(turns - count / 2) <= 0.25) return { ok: false, kind: "half", swings: count / 2 };
  if (turns < 0.25) return { ok: false, kind: "short", swings: 0 };
  return { ok: false, kind: Number.isInteger(swings) ? "miscount" : "offbeat", swings };
}
/** A stopwatch shows hundredths of a second; everything after that uses the number on its face. */
export const watchReading = time => Math.round(time * 100) / 100;
export const truePeriod = s => exactPeriod(s.lenA, gravityOf(s), s.angleA * DEG);
export const gFrom = (length, period) => (4 * Math.PI ** 2 * length) / period ** 2;
export const THUMB = 0.1; // s, how far off a pair of presses usually is

/** The best timing so far, or null. */
export function bestTiming(s) {
  if (s.time10 > 0) return { count: 10, time: s.time10, period: s.time10 / 10 };
  return s.time1 > 0 ? { count: 1, time: s.time1, period: s.time1 } : null;
}

/** g worked out from the learner's own numbers, with the spread a thumb leaves: Δg/g = 2·Δt/t. */
export function gEstimate(s) {
  const m = bestTiming(s);
  if (!m) return null;
  const g = gFrom(s.lenA, m.period);
  return { ...m, g, spread: Math.max(0.1, Math.ceil(((2 * THUMB) / m.time) * g * 10 - 1e-9) / 10) };
}

// ---------- the pendulum clock ----------
export const DAY = 86400; // s
export const CLOCKS = [-120, 90, -45, 200]; // s a day, how wrong each clock is when it comes in (− = slow)
export const CLOCK_OK = 10; // s a day
/** The clock is right when its pendulum takes exactly 2 s: l₀ = g/π². */
export const CLOCK_LENGTH = G / Math.PI ** 2; // m
const clockIndex = s => (Number.isInteger(s.clockNo) ? Math.min(CLOCKS.length, Math.max(1, s.clockNo)) - 1 : 0);
/** Pendulum length of the clock on the bench after raising the bob by s.nut mm. */
export const clockLength = s => CLOCK_LENGTH / (1 + CLOCKS[clockIndex(s)] / DAY) ** 2 - s.nut / 1000;
/** Seconds gained (+) or lost (−) in 24 h: it counts swings, and calls every one of them 2 s. */
export const dayError = length => DAY * (2 / (2 * Math.PI * Math.sqrt(length / G)) - 1);

// ---------- words ----------
/** Vietnamese number with exactly `d` decimals. */
export const fx = (n, d = 2) => {
  const t = Math.abs(n).toFixed(d);
  return (n < 0 && Number(t) !== 0 ? "−" : "") + t.replace(".", ",");
};
const short = (n, d = 2) => fx(n, d).replace(/,?0+$/, "") || "0";
/** A measured period with the digits its stopwatch reading really gives: ten swings give one more. */
export const periodText = m => fx(m.period, m.count === 10 ? 3 : 2);
export const grams = kg => `${Math.round(kg * 1000)} g`;
const whole = n => String(Math.round(Math.abs(n)));

export function question(s) {
  const slow = CLOCKS[clockIndex(s)] < 0;
  if (s.job === "clock") return `Đồng hồ này mỗi ngày chạy ${slow ? "chậm" : "nhanh"} ${whole(CLOCKS[clockIndex(s)])} giây. Muốn nó chạy ${slow ? "nhanh lên" : "chậm lại"} thì làm gì với quả lắc?`;
  if (s.job === "planet") return `Trọng lực ở nơi lạ này mạnh hay yếu so với Trái Đất? Ở nhà, dây ${fx(s.lenA)} m lắc một lần mất ${fx(exactPeriod(s.lenA, G, s.angleA * DEG))} s.`;
  return jobOf(s).ask ?? "";
}

/** The right answer to the job's question ("" in the free workshop). */
export function rightGuess(s) {
  if (s.job === "clock") return CLOCKS[clockIndex(s)] < 0 ? "a" : "b";
  if (s.job === "planet") { const r = gravityOf(s) / G; return r < 0.8 ? "a" : r > 1.25 ? "c" : "b"; }
  return jobOf(s).right;
}

/**
 * What one finished run shows. `seen` collects what earlier runs of this job already showed.
 * met = the job is finished.
 */
export function outcome(s, run, seen = {}) {
  const [a, b] = run.bodies;
  if (s.job === "thread") return threadOutcome(run);
  const [ta, tb] = run.bodies.map((_, i) => meanPeriod(run, i));
  if (s.job === "mass") {
    if (a.mass === b.mass) return { met: false, tone: "info", text: "Hai quả nặng bằng nhau thì chưa so được gì. Chạm một quả để đổi khối lượng rồi thả lại." };
    const k = Math.round(Math.max(a.mass, b.mass) / Math.min(a.mass, b.mass));
    if (s.air) return { met: true, tone: "good", text: `Vẫn gần như cùng nhịp. Không khí cản hai quả cùng cỡ như nhau, nên quả ${a.mass < b.mass ? "A" : "B"} nhẹ hơn thì tắt dần nhanh hơn, chứ không lắc nhanh hơn.` };
    return { met: true, tone: "good", text: `Cùng nhịp! Nặng gấp ${k} thì lực kéo về gấp ${k}, nhưng quả nặng cũng khó tăng tốc gấp ${k}. Hai điều đó bù nhau, chu kì không đổi.` };
  }
  if (s.job === "amp") {
    const late = (tb - ta) * run.need;
    const more = `${fx(late)} s sau ${run.need} dao động (${fx((tb / ta - 1) * 100, 1)}%)`;
    if (s.angleB <= 25) seen.near = true;
    if (s.angleB >= 60) seen.far = true;
    const met = !!(seen.near && seen.far);
    if (s.angleB >= 60) return { met, tone: "good", text: `Lần này B trễ hẳn ${more}. Góc lớn thì chu kì dài ra; T\u00a0=\u00a02π√(l/g) chỉ đúng khi góc nhỏ.${met ? "" : " Giờ thả B ở 20° để so."}` };
    if (s.angleB <= 25) return { met, tone: "good", text: `B chỉ trễ ${more}: đường dài hơn nhưng B cũng chạy nhanh hơn, nên gần như cùng nhịp.${met ? "" : " Giờ kéo B ra tới 60° hoặc hơn!"}` };
    return { met: false, tone: "info", text: `B trễ ${more}. ${seen.far ? "Giờ thả B ở 20° để so." : "Kéo B ra xa nữa, tới 60° hoặc hơn, xem có còn cùng nhịp không."}` };
  }
  if (s.job === "length") {
    const [kl, kt] = [b.length / a.length, tb / ta];
    const facts = `Dây B dài gấp ${short(kl)}, B lắc chậm gấp ${short(kt)}`;
    if (Math.abs(kt - 2) <= 0.021) return { met: true, tone: "good", text: `Đúng gấp đôi rồi! Dây phải dài gấp 4, không phải gấp 2: chu kì đi theo căn bậc hai của chiều dài, √4\u00a0=\u00a02.` };
    if (Math.abs(kl - 1) < 1e-6) return { met: false, tone: "info", text: "Hai dây dài bằng nhau nên lắc cùng nhịp. Kéo con trượt trên thước xuống cho dây B dài ra." };
    if (kl < 1) return { met: false, tone: "info", text: "Dây B ngắn hơn dây A nên B lắc nhanh hơn. Kéo con trượt trên thước xuống cho dây B dài ra." };
    return kt < 2
      ? { met: false, tone: "warn", text: `${facts}: chưa đủ gấp đôi. Kéo con trượt trên thước xuống cho dây B dài thêm rồi thả lại.` }
      : { met: false, tone: "warn", text: `${facts}: quá mức rồi. Đẩy con trượt lên cho dây B ngắn bớt rồi thả lại.` };
  }
  const line = (body, t) => `${body.id}: đo được ${fx(t)} s, công thức cho ${fx(smallAnglePeriod(body))} s`;
  const wide = run.bodies.some((body, i) => meanPeriod(run, i) / smallAnglePeriod(body) > 1.01 && fx(meanPeriod(run, i)) !== fx(smallAnglePeriod(body)));
  const why = wide ? " Góc thả lớn nên chu kì thật dài hơn công thức." : "";
  return { met: false, tone: "info", text: `${run.bodies.map((body, i) => line(body, meanPeriod(run, i))).join(". ")}.${why}` };
}

function threadOutcome(run) {
  const [b] = run.bodies;
  const weight = b.mass * b.gravity;
  const end = `${fx(weight * Math.cos(b.start))} N`;
  const from = `${whole(b.start / DEG)}°`;
  if (run.broken) {
    const left = Math.round(Math.abs(run.broken.angle) / DEG);
    return { met: true, tone: "good", text: `Đứt ${left ? `trên đường xuống, còn cách đáy ${left}°` : "ngay ở chỗ thấp nhất"}! Lúc thả ở biên ${from}, dây chỉ kéo ${end}. Càng xuống càng nhanh, dây càng phải kéo mạnh để bẻ cong đường đi.` };
  }
  return { met: false, tone: "info", text: `Ở biên dây kéo ${end}, ở chỗ thấp nhất kéo ${fx(weight * (3 - 2 * Math.cos(b.start)))} N: căng nhất ở giữa, lúc chạy nhanh nhất. Kéo ra xa hơn nữa để làm đứt chỉ!` };
}

/** Something wrong with the two presses, said without giving the period away. */
export function timingWords(j, count) {
  if (j.kind === "half") return count === 1
    ? "Đó mới là nửa dao động: quả nặng đi sang bên kia mà chưa về. Phải đợi nó quay lại đúng chỗ cũ, đi đúng chiều cũ."
    : "Đó mới là 5 dao động toàn phần: em đếm mỗi lượt sang là một. Có đi có về mới tính là một.";
  if (j.kind === "short") return "Hai lần bấm sát nhau quá. Bấm lúc quả nặng qua một chỗ, đợi nó quay lại đúng chỗ đó rồi mới bấm nữa.";
  if (j.kind === "offbeat") return `Em bấm sau ${short(j.swings, 1)} dao động: lúc dừng, quả nặng đang ở chỗ khác hoặc đi ngược chiều. Bấm lại nhé.`;
  if (count === 1) return `Em bấm sau ${j.swings} dao động, việc này chỉ cần 1. Bấm lại nhé.`;
  return `Em bấm sau ${j.swings} dao động chứ không phải 10.${j.swings === 9 ? " Lúc bấm bắt đầu phải đếm là “không”, chưa phải “một”." : " Đếm lại nhé."}`;
}

/** Compare one-swing and ten-swing timings. singles = the valid one-swing times. */
export function timingOutcome(s, singles) {
  const period = Math.round(truePeriod(s) * 1000) / 1000; // as printed, so that the differences below can be checked by hand
  if (singles.length < 2) return { met: false, tone: "info", text: s.time10 > 0 ? "Có số đo 10 dao động rồi. Giờ chọn 1 dao động, bấm ít nhất hai lần để so." : "Được một số đo. Bấm 1 dao động lần nữa xem có ra đúng số cũ không." };
  const spread = Math.max(...singles) - Math.min(...singles);
  if (!(s.time10 > 0)) return { met: false, tone: "info", text: `${spread >= 0.005 ? `Cùng một con lắc mà các lần bấm lệch nhau ${fx(spread)} s.` : "Hai lần bấm trùng nhau, khéo quá!"} Giờ chọn 10 dao động, bấm một lần rồi chia cho 10.` };
  const e1 = Math.max(...singles.map(t => Math.abs(t - period)));
  const e10 = Math.abs(s.time10 / 10 - period);
  const facts = `Chu kì thật ${fx(period, 3)} s. Bấm 1 dao động lệch tới ${fx(e1, 3)} s, bấm 10 rồi chia 10 lệch ${fx(e10, 3)} s.`;
  return {
    met: true, tone: "good",
    text: e10 < e1 && fx(e10, 3) !== fx(e1, 3)
      ? `${facts} Ngón tay vẫn lệch, nhưng cái lệch ấy được chia cho 10.`
      : `${facts} Lần này bấm 1 dao động trúng nhờ may; bấm thêm vài lần nữa mới thấy các số nhảy ra sao.`,
  };
}

/** The clock after 24 h with the present nut. */
export function clockOutcome(s) {
  const e = dayError(clockLength(s));
  const say = Math.round(Math.abs(e)) === 0 ? "đúng tới từng giây" : `${e < 0 ? "chậm" : "nhanh"} ${whole(e)} s`;
  const moved = `${s.nut > 0 ? "Nâng" : "Hạ"} ${fx(Math.abs(s.nut), 1)} mm`;
  const change = Math.round(e) - CLOCKS[clockIndex(s)]; // from the printed seconds
  const fix = CLOCKS[clockIndex(s)] < 0 ? "a" : "b";
  if (Math.abs(e) <= CLOCK_OK) return { met: s.nut !== 0, tone: "good", error: e, text: `Sau một ngày đồng hồ ${say}: sửa xong! Dây chỉ đổi ${fx(Math.abs(s.nut), 1)} mm trên gần 1 m mà mỗi ngày lệch ${whole(change)} s: 86.400 giây dồn cái sai rất nhỏ lại.` };
  if (Math.abs(s.nut) < 0.05) return { met: false, tone: "info", error: e, text: `Ốc chưa vặn nên sau một ngày đồng hồ vẫn ${say}. Kéo ốc trong kính lúp ${fix === "a" ? "lên" : "xuống"} thử.` };
  const better = Math.abs(e) < Math.abs(CLOCKS[clockIndex(s)]);
  const past = better || Math.sign(e) !== Math.sign(CLOCKS[clockIndex(s)]);
  return { met: false, tone: "warn", error: e, text: past
    ? `${moved} làm đồng hồ ${change > 0 ? "nhanh" : "chậm"} thêm ${whole(change)} s mỗi ngày. Giờ nó chạy ${say}: tính xem phải vặn tới bao nhiêu mm.`
    : `${moved} thì đồng hồ còn sai hơn: ${say} mỗi ngày. Dây ${s.nut > 0 ? "ngắn lại thì lắc nhanh lên" : "dài ra thì lắc chậm lại"}. Vặn ngược chiều nhé.` };
}

/** The learner names the unknown world. */
export function planetOutcome(s, id) {
  const real = MYSTERY[(s.planetNo - 1) % MYSTERY.length];
  const m = gEstimate(s);
  if (!m || !has(WORLDS, id)) return { met: false, right: false, tone: "info", text: "Bấm giờ trước đã, rồi mới có số để so." };
  const got = `g đo được ${fx(m.g, 1)} m/s²`;
  if (id === real) return { met: true, right: true, tone: "good", text: `Đúng, đây là ${WORLDS[id].name}! ${got}, bảng ghi ${short(WORLDS[id].g)}${s.angleA > 20 ? " (góc thả lớn nên số đo bị nhỏ đi)" : ""}. Trọng lực ${WORLDS[id].g < G ? "yếu hơn thì kéo quả nặng về chậm hơn, chu kì dài ra" : "mạnh hơn thì kéo quả nặng về nhanh hơn, chu kì ngắn lại"}.` };
  const would = exactPeriod(s.lenA, WORLDS[id].g, s.angleA * DEG);
  if (Math.abs(would / m.period - 1) < 0.03) return { met: false, right: false, tone: "warn", text: `Chưa đúng, nhưng số đo này chưa đủ sắc để phân biệt. ${s.angleA > 20 ? "Thả ở góc nhỏ dưới 20° rồi đo lại." : "Đo 10 dao động rồi so lại với bảng."}` };
  return { met: false, right: false, tone: "warn", text: `Chưa đúng: ở ${WORLDS[id].name} sợi dây này lắc một lần mất ${fx(would)} s, còn em đo được ${periodText(m)} s.` };
}

// ---------- untrusted state ----------
/** Keep only known keys with usable values, and only set-ups the job allows. */
export function sanitize(incoming, base = initialState()) {
  const src = incoming && typeof incoming === "object" ? incoming : {};
  const out = { ...base };
  startJob(out, has(JOBS, src.job) ? src.job : base.job);
  if (out.job !== "free" && GUESSES.includes(src.guess)) out.guess = src.guess;
  if (typeof src.energy === "boolean") out.energy = src.energy;
  out.side = src.side === -1 ? -1 : 1;
  const pick = (v, n) => (Number.isInteger(v) && v >= 1 && v <= n ? v : 1);
  out.clockNo = pick(src.clockNo, CLOCKS.length);
  out.planetNo = pick(src.planetNo, MYSTERY.length);
  const take = (key, value) => { if (canChange(out, key) && value !== undefined) out[key] = value; };
  const num = (key, range) => take(key, typeof src[key] === "number" && Number.isFinite(src[key]) ? snap(src[key], range) : undefined);
  for (const key of ["lenA", "lenB"]) num(key, lengthRange(out));
  for (const key of ["angleA", "angleB"]) num(key, angleRange(out, key));
  num("nut", NUT);
  for (const key of ["massA", "massB"]) take(key, MASSES.includes(src[key]) ? src[key] : undefined);
  take("world", has(WORLDS, src.world) ? src.world : undefined);
  take("two", typeof src.two === "boolean" ? src.two : undefined);
  take("air", typeof src.air === "boolean" ? src.air : undefined);
  if (out.job === "timing" || out.job === "planet") {
    if (COUNTS.includes(src.count)) out.count = src.count;
    // a stored timing must be one the stopwatch could have accepted
    if (out.guess !== "none") for (const n of COUNTS) {
      const t = src[`time${n}`];
      if (typeof t === "number" && Number.isFinite(t) && t > 0 && judgeTiming(t, n, truePeriod(out)).ok) out[`time${n}`] = t;
    }
  }
  out.planetSolved = out.job === "planet" && src.planetSolved === true && out.guess !== "none";
  out.running = false; // a restored bob waits at its release angle
  return out;
}
