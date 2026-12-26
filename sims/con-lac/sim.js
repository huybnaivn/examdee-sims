import { mount, fmt, clamp } from "../../kit/v1/kit.js";
import {
  DEG, WORLDS, MYSTERY, ANGLE, LENGTH, MASSES, NUT, COUNTS, JOBS, JOB_IDS, CLOCKS, THREAD_LIMIT, THUMB, initialState, sanitize, snap,
  pendulum, step, release, smallAnglePeriod, exactPeriod, energy, tension, startJob, choose, locked, canChange, airHere, periodText, angleRange, lengthRange, gravityOf,
  rig, newRun, stepRun, meanPeriod, judgeTiming, watchReading, truePeriod, bestTiming, gEstimate, clockLength, question, rightGuess,
  outcome, timingWords, timingOutcome, clockOutcome, planetOutcome, fx, grams,
} from "./model.js";

const FONT = 'system-ui, -apple-system, "Segoe UI", Roboto, sans-serif';
const TAU = Math.PI * 2;
const INK = "#2c2a35";
const HUE = { A: "#1b66a8", B: "#b8480f" };
const PALE = { A: "#dcebf8", B: "#fce6d6" };
const GREEN = "#157a52";
const BRASS = ["#f6dc8d", "#c9962f"];
const LETTERS = ["a", "b", "c"];
const FILL = { 0.05: "#f3ead6", 0.1: "#e3b877", 0.2: "#b97b45", 0.4: "#8d8f99", 0.8: "#4c5260" }; // foam, cork, wood, stone, iron
const TIMED = ["timing", "planet"]; // jobs with a stopwatch
const DAY_SHOW = 2.6; // s, how long the 24 h test is shown
const easeOut = t => 1 - (1 - t) ** 3;
const rnd = (a, b) => { const v = Math.sin(a * 12.9898 + b * 78.233) * 43758.5453; return v - Math.floor(v); };

// ---------- layout ----------
const FRACTION = { mass: [0.31, 0.69], amp: [0.5, 0.5], length: [0.25, 0.6] };
const longest = s => (s.job === "free" ? Math.max(0.45, s.lenA, s.two ? s.lenB : 0) : { mass: 0.6, amp: 0.6, length: LENGTH.max, thread: 0.6 }[s.job] ?? 1);

function geo(view, s) {
  const { w, h } = view;
  const small = w < 560 || h < 470;
  const foot = small ? 12 : 18;
  const headH = small ? 88 : 150;
  const benchH = TIMED.includes(s.job) ? (small ? 84 : 132) : small ? 64 : 126;
  const benchY = h - foot - benchH;
  const beam = { y: headH + (small ? 4 : 10), h: small ? 15 : 24 };
  const pivotY = beam.y + beam.h + (small ? 3 : 6);
  const r = small ? 14 : 25;
  const zone = benchY - pivotY - r - (small ? 4 : 12);
  const off = r + (small ? 4 : 8);
  const px = FRACTION[s.job]?.map(f => f * w) ?? (s.job === "free" && s.two ? [w / 2 - off, w / 2 + off] : [w / 2]);
  let S = zone / longest(s);
  const reach = Math.sin(JOBS[s.job].maxAngle * DEG);
  px.forEach((x, i) => { S = Math.min(S, (Math.min(x, w - x) - r - 3) / ((s.job === "length" && i === 0 ? 0.25 : longest(s)) * reach)); });
  if (s._S && s.job === "free") S = s._S; // eased in step(), so that a string being pulled does not rescale the scene
  const clock = s.job === "clock";
  const win = clock ? { x: w * 0.43, y: pivotY + zone * (small ? 0.3 : 0.36), r: small ? 30 : Math.min(84, w * 0.09) }
    : { x: w / 2, y: pivotY + zone * (small ? 0.52 : 0.5), r: Math.min(zone * (small ? 0.55 : 0.52), w * 0.3) };
  const main = { x: small ? 6 : 16, y: benchY + (small ? 7 : 18), w: TIMED.includes(s.job) ? (small ? 104 : 190) : small ? 58 : 118, h: benchH - (small ? 14 : 36) };
  if (clock) main.w = small ? 92 : 170;
  const R = small ? 76 : Math.min(158, zone * 0.4);
  return {
    small, w, h, foot, headH, benchY, benchH, beam, pivotY, r, zone, px, S, win, main,
    loupe: { x: w * (small ? 0.74 : 0.72), y: pivotY + zone * 0.52, r: R, mm: R * 0.118 },
    paper: { x: main.x + main.w + (small ? 6 : 16), y: benchY + (small ? 5 : 14), w: w - main.x - main.w - (small ? 12 : 32), h: benchH - (small ? 10 : 28) },
  };
}

/** The unscaled target of the free workshop, whose strings vary most. */
const freeScale = (view, s) => geo(view, { ...s, _S: 0 }).S;

const targets = s => rig(s).map(p => p.angle);
const bobAt = (g, i, length, angle) => ({ x: g.px[i] + length * g.S * Math.sin(angle), y: g.pivotY + length * g.S * Math.cos(angle) });

/** Which strings have a ruler with a slide on it. */
const rulers = (s, g) => ({ length: [["lenB", 1]], timing: [["lenA", 1]], planet: [["lenA", 1]], free: s.two ? [["lenA", -1], ["lenB", 1]] : [["lenA", 1]] }[s.job] ?? [])
  .map(([key, side]) => ({ key, x: side > 0 ? g.w - (g.small ? 15 : 30) : g.small ? 15 : 30, y: g.pivotY + s[key] * g.S, half: g.small ? 11 : 17 }));

/** Buttons drawn in the scene. Each also exists in the panel. */
function buttons(s, g) {
  const out = [];
  const br = g.small ? 9.5 : 14;
  const pitch = br * 2 + (g.small ? 3.5 : 8);
  JOB_IDS.forEach((id, i) => out.push({ kind: "badge", id: `job-${id}`, job: id, n: JOBS[id].n, x: g.w - (g.small ? 5 : 16) - br - (JOB_IDS.length - i) * pitch, y: g.small ? 13 : 24, r: br }));
  out.push({ kind: "badge", id: "job-free", job: "free", n: 0, x: g.w - (g.small ? 5 : 16) - br, y: g.small ? 13 : 24, r: br });
  if (s._met && nextJob(s)) out.push({ kind: "next", id: "next", x: g.small ? 30 : 150, y: g.small ? 2 : 8, w: g.small ? 134 : 230, h: g.small ? 21 : 32 });
  const row = (list, cap) => {
    const gap = g.small ? 4 : 10;
    const x0 = g.small ? 6 : 158;
    const bw = Math.min(cap, (g.w - x0 - (g.small ? 6 : 30) - gap * (list.length - 1)) / list.length);
    const start = g.small ? (g.w - bw * list.length - gap * (list.length - 1)) / 2 : x0;
    list.forEach((b, i) => out.push({ kind: "pill", x: start + i * (bw + gap), y: g.small ? 58 : 104, w: bw, h: g.small ? 27 : 36, ...b }));
  };
  if (asking(s)) row(LETTERS.map((letter, i) => ({ id: `guess-${letter}`, letter, text: JOBS[s.job].options[i] })), g.small ? 118 : 236);
  else if (s.job === "planet" && !s.planetSolved && gEstimate(s)) row(Object.entries(WORLDS).map(([id, o]) => ({ id: `planet-${id}`, planet: id, text: o.name, sub: fmt(o.g) })), g.small ? 70 : 136);
  out.push({ kind: "main", id: "main", ...g.main, ...mainButton(s) });
  if (TIMED.includes(s.job)) COUNTS.forEach((n, i) => {
    const cw = (g.paper.w - (g.small ? 4 : 12)) / 2;
    out.push({ kind: "chip", id: `count-${n}`, count: n, text: `${n} dao động`, x: g.paper.x + i * (cw + (g.small ? 4 : 12)), y: g.paper.y, w: cw, h: g.small ? 28 : 34 });
  });
  if (s.job === "clock") for (const dir of [1, -1]) out.push({ kind: "turn", id: `nut-${dir}`, dir, x: g.loupe.x + g.loupe.r * 0.62, y: g.loupe.y - dir * g.loupe.r * 0.24, r: g.small ? 14 : 20 });
  return out;
}

/** The big button on the bench does the next sensible thing. */
function mainButton(s) {
  if (s.job === "clock") return s._met && !s._day ? { act: "other", text: "Đồng hồ khác", icon: "▸" } : { act: "day", text: "Chờ 1 ngày", icon: "☾", off: !!s._day || locked(s) };
  if (s.job === "planet" && s.planetSolved) return { act: "other", text: "Nơi khác", icon: "▸" };
  if (!s.running) return { act: "release", text: "Thả ra", icon: "▶", off: locked(s) };
  if (TIMED.includes(s.job)) return s._watch ? { act: "press", text: "Dừng", icon: "■", hot: true } : { act: "press", text: "Bấm giờ", icon: "●", off: asking(s) };
  return s._run?.broken ? { act: "hold", text: "Thay chỉ", icon: "↺" } : { act: "hold", text: "Giữ lại", icon: "❚❚" };
}

const inButton = (b, p, pad) => (b.r ? Math.hypot(p.x - b.x, p.y - b.y) <= b.r + pad : p.x >= b.x - pad && p.x <= b.x + b.w + pad && p.y >= b.y - pad && p.y <= b.y + b.h + pad);

// ---------- what the learner does ----------
const nextJob = s => JOB_IDS[JOB_IDS.indexOf(s.job) + 1] ?? (s.job === "free" ? null : "free");
/** The three answers are on offer: before anything moves, or (unknown world) once it has been seen swinging. */
const asking = s => s.guess === "none" && s.job !== "free" && (s.job !== "planet" || s.running);

// A state that arrives from the host waits at its release angle and reports nothing.
function wake(s) {
  if (s._ready) return;
  s._ready = true;
  s.running = false;
  s._clock = 0;
  s._won ??= {};
  fresh(s);
  if (s.time1 > 0) s._singles = [s.time1];
  if (s.time10 > 0 || s.time1 > 0) s._judged = true; // its guess was settled before it was stored
  s._shutter = s.job === "planet" && !s.planetSolved ? 0 : 1;
  s._met = s.planetSolved;
}

/** Forget what this job has shown so far. */
function fresh(s) {
  Object.assign(s, { _run: null, _tape: null, _watch: null, _singles: [], _seen: {}, _judged: false, _met: false, _msg: "", _tone: "", _mark: "", _day: null, _tests: [], _shownError: null, _hit: "", _drag: null, _party: null, _dragged: false });
  s._th = targets(s);
  s._pend = release(pendulum({ length: clockLength(s) }), 4 * DEG);
}

const tell = (s, text, tone = "info") => { s._msg = text; s._tone = tone; };

function pickJob(s, id) {
  const from = s._th;
  startJob(s, id);
  fresh(s);
  s._th = s._th.map((a, i) => from?.[i] ?? 0); // the bobs glide to their new places
}

function guessed(s, letter) {
  choose(s, letter);
  s._msg = "";
  s._pulse = 0;
}

function mustGuess(s) {
  s._pulse = 1.2;
  if (s.job === "planet") return;
  tell(s, "");
}

/** Everything back to its release angle, at rest. */
function hold(s) {
  s.running = false;
  s._run = null;
  s._watch = null;
}

function letGo(s, api) {
  wake(s);
  if (s.job === "clock" || s.running) return;
  if (locked(s)) return mustGuess(s);
  s._run = newRun(s);
  s._th = targets(s);
  s.running = true;
  if (!s._met || !TIMED.includes(s.job)) tell(s, "");
  s._mark = "";
  const span = s._run.need ? Math.max(...s._run.bodies.map(b => exactPeriod(b.length, b.gravity, Math.abs(b.start)))) * s._run.need * 1.1 : 4;
  s._inkAt = 0;
  s._tape = { run: s._run, span, ink: s._run.bodies.map(() => []), t: 0, done: false };
  api.sync();
  const [a, b] = s._run.bodies;
  api.emit("release", { angle: a.start, angleB: b ? b.start : 0, length: a.length, lengthB: b ? b.length : 0, mass: a.mass, massB: b ? b.mass : 0, gravity: a.gravity }, "action");
}

/** Compare the guess with what the job has just shown; once per job. */
function settleGuess(s, api) {
  if (s._judged || s.guess === "none" || s.job === "free") return;
  s._judged = true;
  const right = s.guess === rightGuess(s);
  s._mark = right ? "right" : "wrong";
  if (s._msg) s._msg = `${right ? "Em đoán đúng." : "Khác em đoán."} ${s._msg}`;
  const which = `${s.job}${s.job === "clock" ? s.clockNo : s.job === "planet" ? s.planetNo : ""}`;
  if (!right) return;
  s._party = { t: 0, big: false };
  if (!s._won[`guess ${which}`]) { s._won[`guess ${which}`] = true; api.emit("prediction-correct", { mission: JOBS[s.job].n }, "goal"); }
}

function finishJob(s, api) {
  s._met = true;
  if (s._won[s.job]) return;
  s._won[s.job] = true;
  s._party = { t: 0, big: true };
  api.emit("mission-done", { mission: JOBS[s.job].n }, "goal");
}

/** The run has shown enough swings (or the thread broke). */
function finishRun(s, api) {
  const run = s._run;
  s._tape.done = true;
  const o = outcome(s, run, s._seen);
  tell(s, o.text, o.tone);
  if (run.broken) {
    const f = run.broken;
    api.emit("thread-broken", { releaseAngle: Math.abs(run.bodies[0].start), angle: Math.abs(f.angle), tension: f.pull, speed: f.speed }, "result");
  } else {
    const [a, b] = run.bodies;
    api.emit("period-measured", {
      period: meanPeriod(run, 0), theory: smallAnglePeriod(a), length: a.length, gravity: a.gravity,
      periodB: b ? meanPeriod(run, 1) : 0, theoryB: b ? smallAnglePeriod(b) : 0, lengthB: b ? b.length : 0,
    }, "result");
  }
  if (s.job !== "mass" || o.met) settleGuess(s, api); // equal bobs settle nothing
  if (o.met) finishJob(s, api);
  api.sync();
}

/** The learner's thumb. Time is the pendulum's own, read between two frames. */
function press(s, api) {
  if (!s.running || !TIMED.includes(s.job)) return;
  if (asking(s)) return mustGuess(s);
  const now = s._run.time + clamp((performance.now() - (s._stamp ?? 0)) / 1000, 0, 0.04);
  if (!s._watch) { s._watch = { from: now }; tell(s, ""); s._mark = ""; api.sync(); return; }
  const time = watchReading(now - s._watch.from);
  s._watch = null;
  const j = judgeTiming(time, s.count, truePeriod(s));
  api.emit("stopwatch", { time, asked: s.count, swings: j.swings, period: time / s.count }, "result");
  if (!j.ok) tell(s, timingWords(j, s.count), "warn");
  else {
    if (s.count === 10) s.time10 = time;
    else { s.time1 = time; s._singles = [...s._singles, time].slice(-4); }
    if (s.job === "timing") {
      const o = timingOutcome(s, s._singles);
      tell(s, o.text, o.tone);
      if (o.met) { settleGuess(s, api); finishJob(s, api); }
    } else {
      tell(s, "");
      if (!s._judged) { settleGuess(s, api); s._hit = s._mark === "right" ? "Đoán đúng! " : "Không như em đoán. "; }
      s._mark = "";
    }
  }
  api.sync();
}

function namePlanet(s, api, id) {
  if (s.job !== "planet" || s.planetSolved || !gEstimate(s)) return;
  const o = planetOutcome(s, id);
  tell(s, o.text, o.tone);
  s._mark = o.right ? "right" : "wrong";
  api.emit("planet-answered", { answer: Object.keys(WORLDS).indexOf(id) + 1, measured: gEstimate(s).g, correct: o.right ? 1 : 0 }, "result");
  if (o.met) { s.planetSolved = true; finishJob(s, api); s._party = { t: 0, big: true }; }
  api.sync();
}

function waitDay(s, api) {
  if (s.job !== "clock" || s._day) return;
  if (locked(s)) return mustGuess(s);
  s._day = { t: 0 };
  tell(s, "");
  s._mark = "";
  api.sync();
}

function dayOver(s, api) {
  s._day = null;
  const o = clockOutcome(s);
  s._tests = [...s._tests.filter(t => t.nut !== s.nut), { nut: s.nut, error: o.error }].slice(-6);
  s._shownError = o.error;
  tell(s, o.text, o.tone);
  api.emit("clock-tested", { raised: s.nut, error: o.error }, "result");
  if (s.nut !== 0) settleGuess(s, api);
  if (o.met) finishJob(s, api);
  api.sync();
}

/** Another clock comes in, or the workshop lands somewhere else. */
function another(s, api) {
  if (s.job === "clock") s.clockNo = (s.clockNo % CLOCKS.length) + 1;
  else if (s.job === "planet") s.planetNo = (s.planetNo % MYSTERY.length) + 1;
  else return;
  pickJob(s, s.job);
  api.sync();
  if (s.job === "clock") api.emit("clock-changed", { clock: s.clockNo }, "action");
  else api.emit("planet-changed", { planet: s.planetNo }, "action");
}

/** A setting was changed by hand: the pendulums are caught and wait for the next release. */
function changed(s, key) {
  if (key === "energy") return;
  if (key === "nut") { s._met = false; s._shownError = null; tell(s, ""); s._mark = ""; s._pend.length = clockLength(s); return; }
  if (s.running || s._run) hold(s);
  if (!airHere(s)) s.air = false;
  s._tape = null;
  if (TIMED.includes(s.job) && (key === "lenA" || key === "angleA")) { s.time1 = s.time10 = 0; s._singles = []; if (!s.planetSolved) { s._met = false; tell(s, ""); s._mark = ""; } }
}

function setBy(s, api, key, value) {
  if (s[key] === value) return;
  s[key] = value;
  changed(s, key);
  api.sync();
  api.emit("param", { key, value }, "param");
}

function nextMass(s, api, i) {
  const key = i ? "massB" : "massA";
  if (!canChange(s, key)) return locked(s) ? mustGuess(s) : undefined;
  setBy(s, api, key, MASSES[(MASSES.indexOf(s[key]) + 1) % MASSES.length]);
}

function pressButton(s, api, b) {
  if (b.kind === "badge") { pickJob(s, b.job); api.sync(); api.emit("param", { key: "job", value: s.job }, "param"); }
  else if (b.id === "next") { pickJob(s, nextJob(s)); api.sync(); api.emit("param", { key: "job", value: s.job }, "param"); }
  else if (b.letter) { guessed(s, b.letter); api.sync(); api.emit("param", { key: "guess", value: b.letter }, "param"); }
  else if (b.planet) namePlanet(s, api, b.planet);
  else if (b.count) { if (asking(s)) return mustGuess(s); if (!s._watch) setCount(s, api, b.count); }
  else if (b.dir) { if (locked(s)) return mustGuess(s); if (!s._day) setBy(s, api, "nut", snap(s.nut + b.dir * NUT.step, NUT)); }
  else if (b.act === "release") letGo(s, api);
  else if (b.act === "hold") { hold(s); api.sync(); }
  else if (b.act === "press") press(s, api);
  else if (b.act === "day") waitDay(s, api);
  else if (b.act === "other") another(s, api);
}
function setCount(s, api, n) {
  if (s.count === n) return;
  s.count = n;
  api.sync();
  api.emit("param", { key: "count", value: n }, "param");
}

// ---------- drawing helpers ----------
const rr = (ctx, x, y, w, h, r) => { ctx.beginPath(); ctx.roundRect(x, y, w, h, r); };
const oval = (ctx, x, y, a, b = a, rot = 0) => { ctx.beginPath(); ctx.ellipse(x, y, Math.max(0, a), Math.max(0, b), rot, 0, TAU); ctx.fill(); };
const line = (ctx, color, width, ...pts) => {
  ctx.strokeStyle = color; ctx.lineWidth = width; ctx.lineCap = "round"; ctx.lineJoin = "round";
  ctx.beginPath(); ctx.moveTo(pts[0], pts[1]);
  if (pts.length === 6) ctx.quadraticCurveTo(...pts.slice(2)); else for (let i = 2; i < pts.length; i += 2) ctx.lineTo(pts[i], pts[i + 1]);
  ctx.stroke();
};
const down = (ctx, y0, y1, ...colors) => { const g = ctx.createLinearGradient(0, y0, 0, y1); colors.forEach((c, i) => g.addColorStop(i / (colors.length - 1), c)); return g; };
const ball = (ctx, x, y, r, light, dark) => { const g = ctx.createRadialGradient(x - r * 0.35, y - r * 0.4, r * 0.1, x, y, r); g.addColorStop(0, light); g.addColorStop(1, dark); return g; };

function txt(ctx, text, x, y, { size = 13, color = INK, align = "left", weight = 600, halo } = {}) {
  ctx.font = `${weight} ${size}px ${FONT}`; ctx.textAlign = align; ctx.textBaseline = "middle";
  if (halo) { ctx.strokeStyle = halo; ctx.lineWidth = Math.max(3, size * 0.3); ctx.lineJoin = "round"; ctx.strokeText(text, x, y); }
  ctx.fillStyle = color; ctx.fillText(text, x, y);
}
const width = (ctx, text, size, weight = 600) => { ctx.font = `${weight} ${size}px ${FONT}`; return ctx.measureText(text).width; };
const fitSize = (ctx, text, maxW, size, min, weight = 600) => { while (size > min && width(ctx, text, size, weight) > maxW) size -= 0.5; return size; };

/** Wrapped text in a box, shrunk until it fits, centred vertically. */
function block(ctx, text, x, y, w, h, { size, min = 9, lead = 1.24, weight = 600, color = INK, align = "left" }) {
  let lines;
  for (; ; size -= 0.5) {
    lines = [];
    let cur = "";
    ctx.font = `${weight} ${size}px ${FONT}`;
    for (const word of text.split(" ")) {
      const next = cur ? `${cur} ${word}` : word;
      if (cur && ctx.measureText(next).width > w) { lines.push(cur); cur = word; } else cur = next;
    }
    lines.push(cur);
    if (lines.length * size * lead <= h || size <= min) break;
  }
  const y0 = y + h / 2 - ((lines.length - 1) * size * lead) / 2;
  lines.forEach((l, i) => txt(ctx, l, align === "center" ? x + w / 2 : x, y0 + i * size * lead, { size, weight, color, align }));
}

function tag(ctx, text, x, y, { size, color = INK, fill = "rgba(255,253,246,.94)", edge = "rgba(44,42,53,.25)", align = "center" }) {
  const w = width(ctx, text, size, 700) + size;
  const left = align === "center" ? x - w / 2 : align === "right" ? x - w : x;
  ctx.fillStyle = fill; ctx.strokeStyle = edge; ctx.lineWidth = 1;
  rr(ctx, left, y - size * 0.82, w, size * 1.64, size * 0.5); ctx.fill(); ctx.stroke();
  txt(ctx, text, left + w / 2, y + 0.5, { size, color, align: "center", weight: 700 });
  return { left, w };
}

function gear(ctx, x, y, r, teeth, color, rot = 0) {
  ctx.fillStyle = color; ctx.beginPath();
  for (let i = 0; i < teeth * 4; i++) { const a = rot + (i / (teeth * 4)) * TAU, q = i % 4 < 2 ? r : r * 0.8; ctx.lineTo(x + q * Math.cos(a), y + q * Math.sin(a)); }
  ctx.closePath(); ctx.moveTo(x + r * 0.32, y); ctx.arc(x, y, r * 0.32, 0, TAU, true); ctx.fill("evenodd");
}

// ---------- the world outside the window ----------
function drawWorld(ctx, id, x, y, r) {
  ctx.save();
  ctx.beginPath(); ctx.arc(x, y, r, 0, TAU); ctx.clip();
  const box = (y0, y1, ...c) => { ctx.fillStyle = down(ctx, y + y0 * r, y + y1 * r, ...c); ctx.fillRect(x - r, y + y0 * r, 2 * r, (y1 - y0) * r + 1); };
  const hill = (color, ...q) => { ctx.fillStyle = color; ctx.beginPath(); ctx.moveTo(x - r, y + r); q.forEach(([a, b], i) => (i ? ctx.quadraticCurveTo(x + (q[i - 1][0] + a) * 0.5 * r, y + (Math.min(q[i - 1][1], b) - 0.1) * r, x + a * r, y + b * r) : ctx.lineTo(x + a * r, y + b * r))); ctx.lineTo(x + r, y + r); ctx.fill(); };
  if (id === "earth") {
    box(-1, 0.45, "#8fd0ee", "#d8f0ee", "#ffeccb");
    ctx.fillStyle = "#fff3b8"; oval(ctx, x - 0.42 * r, y - 0.42 * r, 0.15 * r);
    ctx.fillStyle = "rgba(255,255,255,.85)"; for (const [a, b, c] of [[0.35, -0.6, 0.2], [0.52, -0.54, 0.16], [-0.1, -0.3, 0.12], [0.02, -0.26, 0.1]]) oval(ctx, x + a * r, y + b * r, c * r, c * 0.36 * r);
    hill("#a9d6b4", [-1, 0.12], [-0.45, 0.02], [0.1, 0.16], [0.6, 0], [1, 0.14]);
    hill("#7dbb8d", [-1, 0.28], [-0.3, 0.22], [0.4, 0.3], [1, 0.2]);
    // an old riverside town
    const walls = ["#f3c65a", "#f7d98b", "#eab14a", "#f6cf73", "#f0bd59", "#f8dd98"];
    for (let i = 0; i < 6; i++) {
      const a = x + (-0.98 + i * 0.335) * r, b = y + (0.24 + (i % 3) * 0.045) * r, ww = 0.31 * r, hh = 0.52 * r;
      ctx.fillStyle = walls[i]; ctx.fillRect(a, b, ww, hh);
      ctx.fillStyle = "#a3512f"; ctx.beginPath(); ctx.moveTo(a - 0.035 * r, b + 0.02 * r); ctx.lineTo(a + 0.05 * r, b - 0.13 * r); ctx.lineTo(a + ww - 0.05 * r, b - 0.13 * r); ctx.lineTo(a + ww + 0.035 * r, b + 0.02 * r); ctx.fill();
      ctx.fillStyle = "#5b7f6b"; for (const k of [0.17, 0.62]) { ctx.fillRect(a + k * ww, b + 0.08 * r, 0.07 * r, 0.11 * r); }
      ctx.fillStyle = "#7b4a2b"; ctx.fillRect(a + 0.36 * ww, b + 0.27 * r, 0.09 * r, 0.2 * r);
    }
    line(ctx, "#8b5a3a", Math.max(1, 0.008 * r), x - r, y + 0.36 * r, x, y + 0.54 * r, x + r, y + 0.36 * r);
    ["#e2493b", "#f2a53a", "#3a8fc4", "#e2493b", "#7ab648", "#f2a53a"].forEach((c, i) => { const t = (i + 0.6) / 6.2, yy = 0.36 + 0.36 * t * (1 - t); ctx.fillStyle = c; oval(ctx, x + (-1 + 2 * t) * r, y + (yy + 0.06) * r, 0.045 * r, 0.05 * r); });
    box(0.68, 1, "#6fb5c4", "#3f8b9e");
    for (let i = 0; i < 7; i++) line(ctx, "rgba(255,255,255,.5)", Math.max(1, 0.01 * r), x + (-0.6 + rnd(i, 1) * 1.1) * r, y + (0.72 + rnd(i, 2) * 0.24) * r, x + (-0.5 + rnd(i, 1) * 1.1) * r, y + (0.72 + rnd(i, 2) * 0.24) * r);
  } else if (id === "moon") {
    box(-1, 1, "#0c1024", "#1b2244");
    ctx.fillStyle = "#fff"; for (let i = 0; i < 60; i++) oval(ctx, x + (rnd(i, 1) * 2 - 1) * r, y + (rnd(i, 2) * 1.3 - 1) * r, 0.004 * r + rnd(i, 3) * 0.008 * r + 0.3);
    ctx.fillStyle = "#3f8fd6"; oval(ctx, x + 0.42 * r, y - 0.42 * r, 0.17 * r);
    ctx.fillStyle = "#6fbf7a"; oval(ctx, x + 0.37 * r, y - 0.46 * r, 0.07 * r, 0.05 * r, 0.6); oval(ctx, x + 0.47 * r, y - 0.35 * r, 0.05 * r, 0.035 * r);
    ctx.fillStyle = "rgba(255,255,255,.8)"; oval(ctx, x + 0.42 * r, y - 0.53 * r, 0.08 * r, 0.022 * r, 0.1); oval(ctx, x + 0.44 * r, y - 0.4 * r, 0.09 * r, 0.02 * r, -0.3);
    ctx.fillStyle = "rgba(8,10,28,.72)"; oval(ctx, x + 0.52 * r, y - 0.44 * r, 0.16 * r, 0.18 * r);
    hill("#8c8f9c", [-1, 0.24], [-0.5, 0.1], [0.1, 0.26], [0.6, 0.12], [1, 0.3]);
    hill("#b9bbc6", [-1, 0.42], [-0.2, 0.34], [0.5, 0.4], [1, 0.36]);
    for (const [a, b, c] of [[-0.45, 0.6, 0.18], [0.3, 0.55, 0.11], [0.5, 0.78, 0.16], [-0.1, 0.84, 0.1]]) { ctx.fillStyle = "#8f92a0"; oval(ctx, x + a * r, y + b * r, c * r, c * 0.34 * r); ctx.fillStyle = "#d8dae2"; oval(ctx, x + a * r, y + (b + 0.022) * r, c * 0.84 * r, c * 0.22 * r); }
  } else if (id === "mars") {
    box(-1, 0.5, "#c98a63", "#e7b48c", "#f6d9b5");
    ctx.fillStyle = "#fff7e6"; oval(ctx, x - 0.4 * r, y - 0.36 * r, 0.07 * r); ctx.fillStyle = "rgba(255,255,255,.3)"; oval(ctx, x - 0.4 * r, y - 0.36 * r, 0.14 * r);
    ctx.fillStyle = "#8d6a5a"; oval(ctx, x + 0.4 * r, y - 0.58 * r, 0.035 * r, 0.028 * r); oval(ctx, x + 0.6 * r, y - 0.36 * r, 0.02 * r);
    hill("#c4693f", [-1, 0.16], [-0.55, -0.06], [-0.1, 0.2], [0.5, 0.02], [1, 0.2]);
    hill("#a94f2c", [-1, 0.36], [-0.3, 0.3], [0.4, 0.4], [1, 0.26]);
    hill("#8f3f22", [-1, 0.62], [0, 0.52], [1, 0.66]);
    ctx.fillStyle = "#6f2f1a"; for (const [a, b, c] of [[-0.5, 0.7, 0.09], [0.2, 0.66, 0.06], [0.48, 0.8, 0.1], [-0.12, 0.84, 0.07]]) { oval(ctx, x + a * r, y + b * r, c * r, c * 0.6 * r); }
  } else if (id === "venus") {
    box(-1, 0.5, "#e0a037", "#f3c65c", "#fbe39a");
    for (let i = 0; i < 9; i++) { ctx.fillStyle = `rgba(${i % 2 ? "255,240,190" : "197,120,34"},.35)`; oval(ctx, x + (rnd(i, 5) * 1.6 - 0.8) * r, y + (-0.9 + i * 0.13) * r, (0.5 + rnd(i, 6) * 0.5) * r, 0.055 * r); }
    hill("#b8691f", [-1, 0.3], [-0.6, 0.26], [-0.28, -0.06], [-0.16, -0.05], [0.2, 0.3], [1, 0.24]);
    ctx.fillStyle = "#ff7a2e"; oval(ctx, x - 0.22 * r, y - 0.11 * r, 0.06 * r, 0.02 * r);
    line(ctx, "#ff8d3a", 0.02 * r, x - 0.2 * r, y - 0.08 * r, x - 0.12 * r, y + 0.1 * r, x - 0.16 * r, y + 0.3 * r);
    hill("#7d4115", [-1, 0.46], [0, 0.4], [1, 0.5]);
    for (let i = 0; i < 6; i++) line(ctx, "#5a2c0d", 0.012 * r, x + (rnd(i, 7) * 1.5 - 0.9) * r, y + (0.56 + rnd(i, 8) * 0.36) * r, x + (rnd(i, 7) * 1.5 - 0.7) * r, y + (0.58 + rnd(i, 8) * 0.36) * r);
  } else {
    ["#e9d3ac", "#c99a68", "#f1e0c2", "#b9794a", "#efd9b4", "#d9ac79", "#a7643b", "#ecd2a6", "#c08a58"].forEach((c, i) => { ctx.fillStyle = c; ctx.beginPath(); const t = y + (-1 + i * 0.223) * r; ctx.moveTo(x - r, t); ctx.bezierCurveTo(x - 0.4 * r, t + 0.07 * r, x + 0.3 * r, t - 0.07 * r, x + r, t + 0.03 * r); ctx.lineTo(x + r, y + r); ctx.lineTo(x - r, y + r); ctx.fill(); });
    ctx.fillStyle = "#f3dcbc"; oval(ctx, x + 0.42 * r, y + 0.36 * r, 0.27 * r, 0.15 * r); ctx.fillStyle = "#b5472a"; oval(ctx, x + 0.42 * r, y + 0.36 * r, 0.21 * r, 0.11 * r); ctx.fillStyle = "#d3704c"; oval(ctx, x + 0.42 * r, y + 0.36 * r, 0.11 * r, 0.05 * r);
  }
  // glass
  ctx.fillStyle = "rgba(255,255,255,.13)"; ctx.beginPath(); ctx.moveTo(x - 0.75 * r, y + r); ctx.lineTo(x + 0.05 * r, y - r); ctx.lineTo(x + 0.4 * r, y - r); ctx.lineTo(x - 0.4 * r, y + r); ctx.fill();
  ctx.restore();
}

/** Round wooden shutters in front of an unknown world. open 0…1. */
function drawShutter(ctx, g, open, small) {
  const { x, y, r } = g.win;
  if (open >= 0.995) return;
  ctx.save();
  ctx.beginPath(); ctx.arc(x, y, r, 0, TAU); ctx.clip();
  for (const side of [-1, 1]) {
    const w = r * (1 - open);
    const x0 = side < 0 ? x - r : x + r - w;
    ctx.fillStyle = down(ctx, y - r, y + r, "#a96a3c", "#7f4a26"); ctx.fillRect(x0, y - r, w, 2 * r);
    for (let i = 1; i < 4; i++) line(ctx, "rgba(60,30,12,.45)", 1.5, x0 + (w * i) / 4, y - r, x0 + (w * i) / 4, y + r);
    for (const yy of [-0.45, 0.45]) { ctx.fillStyle = "#6b3d1f"; ctx.fillRect(x0, y + (yy - 0.06) * r, w, 0.12 * r); }
  }
  if (open < 0.1) txt(ctx, "?", x, y - r * 0.02, { size: r * (small ? 0.7 : 0.75), color: "rgba(255,226,160,.5)", align: "center", weight: 800 });
  ctx.restore();
}

function drawFrame(ctx, g) {
  const { x, y, r } = g.win;
  const t = Math.max(5, r * 0.075);
  ctx.strokeStyle = "rgba(40,60,50,.2)"; ctx.lineWidth = t; ctx.beginPath(); ctx.arc(x + 2, y + 5, r + t / 2, 0, TAU); ctx.stroke();
  ctx.strokeStyle = down(ctx, y - r, y + r, "#c98a4e", "#8a5228"); ctx.beginPath(); ctx.arc(x, y, r + t / 2, 0, TAU); ctx.stroke();
  ctx.strokeStyle = "rgba(255,235,200,.55)"; ctx.lineWidth = 1.2; ctx.beginPath(); ctx.arc(x, y, r + t - 1, 0, TAU); ctx.stroke();
  ctx.strokeStyle = "rgba(70,35,12,.6)"; ctx.beginPath(); ctx.arc(x, y, r, 0, TAU); ctx.stroke();
  for (let i = 0; i < 12; i++) { const a = (i / 12) * TAU; ctx.fillStyle = "#f1d284"; oval(ctx, x + (r + t / 2) * Math.cos(a), y + (r + t / 2) * Math.sin(a), Math.max(1.2, t * 0.16)); }
}

// ---------- the workshop (everything that stands still, drawn once per size and job) ----------
let room = { key: "", canvas: null };
function drawRoom(ctx, g, s) {
  const dpr = ctx.getTransform().a;
  const world = s.job === "planet" ? MYSTERY[s.planetNo - 1] : s.job === "free" ? s.world : "earth";
  const key = [g.w, g.h, dpr, g.benchY, s.job, world, Math.round(g.win.r), Math.round(g.win.y)].join();
  if (room.key !== key) {
    const canvas = room.canvas ?? document.createElement("canvas");
    canvas.width = Math.round(g.w * dpr); canvas.height = Math.round(g.h * dpr);
    const c = canvas.getContext("2d");
    c.setTransform(dpr, 0, 0, dpr, 0, 0);
    paintRoom(c, g, s, world);
    room = { key, canvas };
  }
  ctx.drawImage(room.canvas, 0, 0, g.w, g.h);
}

function paintRoom(ctx, g, s, world) {
  const { w, h, small, benchY } = g;
  ctx.fillStyle = down(ctx, 0, benchY, "#cfe8dd", "#b4d6c8"); ctx.fillRect(0, 0, w, h);
  const step = small ? 26 : 44;
  for (let x = step / 2; x < w; x += step) { ctx.fillStyle = "rgba(255,255,255,.16)"; ctx.fillRect(x, 0, step * 0.42, benchY); }
  for (let j = 0, y = g.headH; y < benchY; y += step, j++) for (let i = 0, x = (j % 2) * step * 0.5 + step * 0.22; x < w; x += step, i++) gear(ctx, x, y, small ? 3 : 5, 6, "rgba(90,140,120,.14)", i);
  // light from the window
  const { x: wx, y: wy, r: wr } = g.win;
  const glow = ctx.createRadialGradient(wx, wy, wr * 0.8, wx, wy, wr * 1.9);
  const hue = { earth: "255,240,200", moon: "120,130,190", mars: "240,170,120", venus: "250,205,110", jupiter: "235,200,150" }[s.job === "planet" ? "earth" : world];
  glow.addColorStop(0, `rgba(${hue},.55)`); glow.addColorStop(1, `rgba(${hue},0)`);
  ctx.fillStyle = glow; ctx.fillRect(0, 0, w, benchY);
  drawWorld(ctx, world, wx, wy, wr);
  if (!small) paintDecor(ctx, g, s);
  // skirting and bench
  const edge = small ? 5 : 10;
  ctx.fillStyle = "rgba(60,40,20,.2)"; ctx.fillRect(0, benchY - 3, w, 3);
  ctx.fillStyle = down(ctx, benchY, h, "#a8683a", "#7c4722", "#65371a"); ctx.fillRect(0, benchY, w, h - benchY);
  ctx.fillStyle = "#d79a5e"; ctx.fillRect(0, benchY, w, edge * 0.55); ctx.fillStyle = "rgba(40,20,8,.25)"; ctx.fillRect(0, benchY + edge * 0.55, w, 1.5);
  for (let i = 0; i < 7; i++) line(ctx, "rgba(50,24,8,.16)", 1.4, 0, benchY + 14 + i * ((h - benchY) / 7), w * 0.5, benchY + 8 + i * ((h - benchY) / 7) + rnd(i, 3) * 12, w, benchY + 14 + i * ((h - benchY) / 7));
}

function paintDecor(ctx, g, s) {
  const top = g.pivotY;
  const left = g.w * 0.085;
  const right = s.job === "length" || TIMED.includes(s.job) || s.job === "free" ? g.w * 0.865 : g.w * 0.905;
  if (s.job !== "clock" && s.job !== "thread") {
    // tool board
    const y = top + 176;
    ctx.fillStyle = "rgba(50,60,50,.14)"; rr(ctx, left - 40, y + 5, 86, 128, 8); ctx.fill();
    ctx.fillStyle = "#c98f58"; rr(ctx, left - 43, y, 86, 128, 8); ctx.fill(); ctx.strokeStyle = "#94602f"; ctx.lineWidth = 2; ctx.stroke();
    ctx.fillStyle = "rgba(70,35,10,.3)"; for (let i = 0; i < 6; i++) for (let j = 0; j < 9; j++) oval(ctx, left - 32 + i * 13, y + 12 + j * 13, 1.2);
    line(ctx, "#5c6370", 4, left - 24, y + 48, left - 24, y + 92); ctx.fillStyle = "#c33f33"; rr(ctx, left - 29, y + 18, 10, 32, 4); ctx.fill();
    line(ctx, "#5c6370", 3, left - 6, y + 48, left - 6, y + 82); ctx.fillStyle = "#e0a62e"; rr(ctx, left - 10, y + 22, 8, 28, 4); ctx.fill();
    line(ctx, "#4d5562", 4, left + 12, y + 22, left + 20, y + 52, left + 14, y + 84); line(ctx, "#4d5562", 4, left + 30, y + 22, left + 20, y + 52, left + 27, y + 84);
    gear(ctx, left + 22, y + 106, 11, 9, "#b98a2c"); gear(ctx, left - 4, y + 108, 8, 8, "#8f98a6", 0.3);
  }
  if (s.job !== "clock" && s.job !== "free") {
    // cuckoo clock
    const [x, y] = [right, top + 34];
    ctx.fillStyle = "rgba(50,60,50,.16)"; ctx.fillRect(x - 32, y + 26, 72, 78);
    ctx.fillStyle = "#8a4f27"; ctx.fillRect(x - 34, y + 22, 68, 78);
    ctx.fillStyle = "#5f3216"; ctx.beginPath(); ctx.moveTo(x - 48, y + 28); ctx.lineTo(x, y - 12); ctx.lineTo(x + 48, y + 28); ctx.lineTo(x + 38, y + 34); ctx.lineTo(x, y + 4); ctx.lineTo(x - 38, y + 34); ctx.fill();
    ctx.fillStyle = "#3b1d0b"; rr(ctx, x - 9, y + 14, 18, 18, [9, 9, 0, 0]); ctx.fill();
    ctx.fillStyle = "#f7d25b"; oval(ctx, x, y + 25, 5, 5.5); ctx.fillStyle = "#e07a2a"; ctx.beginPath(); ctx.moveTo(x + 4, y + 24); ctx.lineTo(x + 11, y + 26); ctx.lineTo(x + 4, y + 28); ctx.fill(); ctx.fillStyle = INK; oval(ctx, x + 1.5, y + 23, 1);
    ctx.fillStyle = "#fbf3dd"; oval(ctx, x, y + 62, 22); ctx.strokeStyle = "#c9962f"; ctx.lineWidth = 3; ctx.stroke();
    for (let i = 0; i < 12; i++) { const a = (i / 12) * TAU; line(ctx, INK, i % 3 ? 1 : 2, x + 17 * Math.cos(a), y + 62 + 17 * Math.sin(a), x + 19.5 * Math.cos(a), y + 62 + 19.5 * Math.sin(a)); }
    line(ctx, INK, 2.4, x, y + 62, x - 7, y + 53); line(ctx, INK, 1.8, x, y + 62, x + 9, y + 49);
    for (const k of [-14, 14]) { line(ctx, "#8d99a8", 1.4, x + k, y + 100, x + k, y + (k < 0 ? 132 : 146)); ctx.fillStyle = "#7a5a34"; oval(ctx, x + k, y + (k < 0 ? 139 : 153), 5, 9); }
  }
  if (s.job !== "clock") {
    // shelf with a plant and jars
    const [x, y] = [right, g.benchY - 76];
    ctx.fillStyle = "#b07240"; ctx.fillRect(x - 56, y, 112, 9); ctx.fillStyle = "#7c4722"; ctx.fillRect(x - 56, y + 9, 112, 3);
    ctx.fillStyle = "rgba(255,255,255,.55)"; rr(ctx, x - 48, y - 34, 26, 34, 5); ctx.fill(); ctx.fillStyle = "#c9962f"; for (let i = 0; i < 9; i++) oval(ctx, x - 43 + (i % 3) * 8, y - 5 - Math.floor(i / 3) * 6, 3); ctx.fillStyle = "#7a8a96"; rr(ctx, x - 49, y - 39, 28, 7, 2); ctx.fill();
    ctx.fillStyle = "#cf5f3f"; ctx.beginPath(); ctx.moveTo(x + 6, y - 24); ctx.lineTo(x + 40, y - 24); ctx.lineTo(x + 35, y); ctx.lineTo(x + 11, y); ctx.fill();
    for (let i = 0; i < 7; i++) { const a = -Math.PI / 2 + (i - 3) * 0.34; line(ctx, "#4d8f55", 1.6, x + 23, y - 24, x + 23 + 14 * Math.cos(a), y - 24 + 14 * Math.sin(a)); ctx.fillStyle = i % 2 ? "#5fae66" : "#3f8f52"; oval(ctx, x + 23 + 24 * Math.cos(a), y - 24 + 24 * Math.sin(a), 11, 5, a); }
  }
}

// ---------- the clockmaker: a tokay gecko with a loupe ----------
/** Origin at the chin's bottom centre of the body; 100 units tall. look = unit vector towards the bob. */
function drawGecko(ctx, x, y, k, look, mood, clock, headOnly = false) {
  ctx.save(); ctx.translate(x, y); ctx.scale(k, k);
  const T = ["#58b8b4", "#2f8a8e"], SPOT = "#f0813a";
  const bob = Math.sin(clock * 2.2) * 1.2;
  if (!headOnly) {
    ctx.strokeStyle = T[1]; ctx.lineCap = "round";
    for (const [q, c] of [[13, T[1]], [9, T[0]]]) { ctx.strokeStyle = c; ctx.lineWidth = q; ctx.beginPath(); ctx.moveTo(-18, -8); ctx.bezierCurveTo(-56, -4, -50, 44, -34, 54); ctx.bezierCurveTo(-22, 62, -14, 50, -22, 44); ctx.stroke(); }
    ctx.fillStyle = SPOT; for (const [a, b] of [[-38, 4], [-45, 18], [-44, 33], [-36, 47]]) oval(ctx, a, b, 2.6);
    // feet
    for (const f of [-1, 1]) { ctx.fillStyle = T[1]; oval(ctx, f * 17, -3, 13, 6); ctx.fillStyle = "#bfe6df"; for (let i = -1; i < 2; i++) oval(ctx, f * 17 + i * 7.5, 0, 3.6, 3); }
    ctx.fillStyle = down(ctx, -52, 0, T[0], T[1]); ctx.beginPath(); ctx.moveTo(-15, -52); ctx.bezierCurveTo(-34, -28, -28, -2, 0, -2); ctx.bezierCurveTo(28, -2, 34, -28, 15, -52); ctx.fill();
    // leather apron
    ctx.fillStyle = "#a45b2e"; ctx.beginPath(); ctx.moveTo(-10, -48); ctx.lineTo(10, -48); ctx.lineTo(19, -26); ctx.quadraticCurveTo(20, -4, 0, -4); ctx.quadraticCurveTo(-20, -4, -19, -26); ctx.fill();
    ctx.fillStyle = "#7f4220"; rr(ctx, -10, -25, 20, 13, 3); ctx.fill(); line(ctx, "#d9dee6", 2.4, -4, -25, -4, -33); ctx.fillStyle = "#e0a62e"; ctx.fillRect(1.5, -34, 4, 10);
    // arms
    const up = mood === "good" ? -26 + Math.sin(clock * 12) * 4 : 0;
    line(ctx, T[1], 7, -17, -42, -30, -34 + up * 0.5, -31, -24 + up); line(ctx, T[1], 7, 17, -42, 31, -36 + up * 0.5, 30, -24 + up);
    ctx.fillStyle = "#bfe6df"; oval(ctx, -31, -23 + up, 4.6); oval(ctx, 30, -23 + up, 4.6);
    if (mood !== "good") { ctx.fillStyle = "#e6bd55"; oval(ctx, 31, -15, 9); ctx.fillStyle = "#fffaf0"; oval(ctx, 31, -15, 6.6); line(ctx, INK, 1.2, 31, -15, 31 + 4.6 * Math.sin(clock * 1.05), -15 - 4.6 * Math.cos(clock * 1.05)); }
  }
  // head
  ctx.translate(0, headOnly ? -14 : -66 + bob);
  ctx.fillStyle = T[1]; for (const f of [-1, 1]) oval(ctx, f * 17, -14, 12);
  ctx.fillStyle = down(ctx, -22, 20, "#6cc8c2", T[1]); ctx.beginPath(); ctx.moveTo(-30, -6); ctx.bezierCurveTo(-30, -26, 30, -26, 30, -6); ctx.bezierCurveTo(36, 12, 16, 20, 0, 20); ctx.bezierCurveTo(-16, 20, -36, 12, -30, -6); ctx.fill();
  ctx.fillStyle = "#d5f0e6"; ctx.beginPath(); ctx.moveTo(-26, 9); ctx.quadraticCurveTo(0, 4, 26, 9); ctx.quadraticCurveTo(14, 20, 0, 20); ctx.quadraticCurveTo(-14, 20, -26, 9); ctx.fill();
  ctx.fillStyle = SPOT; for (const [a, b, c] of [[0, -17, 2.6], [-6, -11, 1.8], [7, -10, 2], [-27, 0, 2], [27, 1, 2]]) oval(ctx, a, b, c);
  line(ctx, "#1f5c60", 2, -21, 8.5, 0, mood === "warn" ? 6 : 15, 21, 8.5);
  if (mood === "good") { ctx.fillStyle = "#b64a4a"; ctx.beginPath(); ctx.moveTo(-14, 10.5); ctx.quadraticCurveTo(0, 13, 14, 10.5); ctx.quadraticCurveTo(0, 24, -14, 10.5); ctx.fill(); }
  ctx.fillStyle = "#1f5c60"; oval(ctx, -3.6, 1.5, 1.1); oval(ctx, 3.6, 1.5, 1.1);
  const blink = clock % 4.3 > 4.18 ? 0.12 : 1;
  for (const f of [-1, 1]) {
    ctx.fillStyle = "#fffdf0"; oval(ctx, f * 17, -14, 9.6, 9.6 * blink);
    ctx.fillStyle = "#f2b632"; oval(ctx, f * 17 + look.x * 3, -14 + look.y * 3, 6.6, 6.6 * blink);
    ctx.fillStyle = INK; oval(ctx, f * 17 + look.x * 4, -14 + look.y * 4, 2.3, 5 * blink);
    ctx.fillStyle = "#fff"; oval(ctx, f * 17 + look.x * 4 - 1.6, -17 + look.y * 3, 1.3 * blink);
  }
  ctx.strokeStyle = "#c9962f"; ctx.lineWidth = 3; ctx.beginPath(); ctx.arc(17, -14, 11.6, 0, TAU); ctx.stroke();
  line(ctx, "#7a4a22", 2, 27, -20, 33, -24);
  ctx.restore();
}

// ---------- the beam, strings and bobs ----------
function plates(s, g) {
  const list = rig(s);
  const text = p => ({
    mass: `${p.id}: ${grams(p.mass)}`,
    amp: `${p.id}: thả ${Math.round(Math.abs(p.angle) / DEG)}°`,
    length: `${p.id}: dây ${fx(p.length)} m`,
    thread: s.running && !s._run?.broken ? `lực căng ${fx(tension(s._run.bodies[0]), 1)} N` : "lực căng",
    free: `${p.id}: ${fx(p.length)} m · ${grams(p.mass)}`,
  })[s.job] ?? `dây ${fx(p.length)} m`;
  const size = g.small ? 10 : 13;
  return list.map((p, i) => {
    const shared = list.length > 1 && s.job !== "mass" && s.job !== "length";
    return { i, text: text(p), size, x: shared ? g.w / 2 + (i ? 1 : -1) * (g.small ? 10 : 18) : g.px[i], y: g.beam.y + g.beam.h / 2, align: shared ? (i ? "left" : "right") : "center", hue: list.length > 1 ? HUE[p.id] : INK, tap: s.job === "mass" || s.job === "free" };
  });
}

function drawBeam(ctx, s, g) {
  const { y, h } = g.beam;
  ctx.fillStyle = "rgba(40,50,40,.18)"; ctx.fillRect(0, y + h, g.w, g.small ? 4 : 8);
  ctx.fillStyle = down(ctx, y, y + h, "#e3a869", "#b87436"); ctx.fillRect(0, y, g.w, h);
  ctx.fillStyle = "rgba(255,240,210,.5)"; ctx.fillRect(0, y, g.w, 1.5); ctx.fillStyle = "rgba(80,40,10,.45)"; ctx.fillRect(0, y + h - 1.5, g.w, 1.5);
  for (let i = 0; i < 4; i++) line(ctx, "rgba(110,60,20,.22)", 1, g.w * i * 0.27, y + h * (0.3 + rnd(i, 4) * 0.4), g.w * (i * 0.27 + 0.1), y + h * 0.4, g.w * (i * 0.27 + 0.2), y + h * (0.3 + rnd(i, 5) * 0.4));
}

function drawHooks(ctx, s, g) {
  const q = g.small ? 4 : 6;
  for (const x of new Set(g.px)) {
    ctx.fillStyle = down(ctx, g.pivotY - q * 2, g.pivotY, ...BRASS); rr(ctx, x - q * 1.5, g.beam.y + g.beam.h - 1, q * 3, g.pivotY - g.beam.y - g.beam.h + 1, 2); ctx.fill();
    ctx.fillStyle = ball(ctx, x, g.pivotY, q, "#fff2c4", "#a87617"); oval(ctx, x, g.pivotY, q);
  }
  for (const p of plates(s, g)) tag(ctx, p.text, p.x, p.y, { size: p.size, color: p.hue, align: p.align, fill: "#fff6de", edge: p.hue });
}

/** The vertical, a brass arc with a mark every 10°, and the opening angle of a waiting bob. */
function drawProtractor(ctx, s, g) {
  const list = rig(s);
  const max = JOBS[s.job].maxAngle;
  g.px.forEach((x, i) => {
    if (i && g.px[1] === g.px[0]) return;
    const len = (s.job === "length" ? (i ? s.lenB : s.lenA) : list[i].length) * g.S;
    const deep = g.pivotY + Math.max(len + g.r * 1.7, 30);
    ctx.setLineDash([5, 5]); line(ctx, "rgba(255,255,255,.75)", 3.4, x, g.pivotY, x, deep); line(ctx, "rgba(44,42,53,.6)", 1.3, x, g.pivotY, x, deep); ctx.setLineDash([]);
    if (s.job === "length" && i === 0) return;
    const R = Math.max(g.small ? 34 : 70, Math.min(len * (s.job === "mass" ? 0.5 : 0.62), g.small ? 90 : 210));
    ctx.strokeStyle = "rgba(255,250,235,.8)"; ctx.lineWidth = g.small ? 7 : 12; ctx.beginPath(); ctx.arc(x, g.pivotY, R, (90 - max) * DEG, (90 + max) * DEG); ctx.stroke();
    for (let d = -max; d <= max; d += 10) {
      const a = d * DEG, big = d % 30 === 0, u = g.small ? 3.5 : 6;
      line(ctx, "rgba(120,80,20,.85)", big ? 1.8 : 1, x + (R - u) * Math.sin(a), g.pivotY + (R - u) * Math.cos(a), x + (R + (big ? u : 0)) * Math.sin(a), g.pivotY + (R + (big ? u : 0)) * Math.cos(a));
      if (big && d && !g.small) txt(ctx, `${Math.abs(d)}°`, x + (R + 17) * Math.sin(a), g.pivotY + (R + 17) * Math.cos(a), { size: 11, color: "#6b4712", align: "center", weight: 700, halo: "rgba(255,250,235,.8)" });
    }
  });
}

/** Release angle and string length of the waiting pendulums, measured to the middle of the bob. */
function drawMeasures(ctx, s, g, list) {
  if (s.running) return;
  list.forEach((p, i) => {
    const a = s._th[i];
    if (Math.abs(a) < 0.02) return;
    const x = g.px[i], side = Math.sign(a);
    const at = bobAt(g, i, p.length, a);
    const shared = s.job === "amp";
    if (!shared || i) {
      const R = Math.min(p.length * g.S * 0.42, g.small ? 44 : 92);
      ctx.fillStyle = "rgba(240,176,60,.35)"; ctx.beginPath(); ctx.moveTo(x, g.pivotY); ctx.arc(x, g.pivotY, R, Math.PI / 2 - Math.max(a, 0), Math.PI / 2 - Math.min(a, 0)); ctx.fill();
    }
    // the angle is written just outside the bob, away from everything else
    const text = `${Math.round(Math.abs(a) / DEG)}°`;
    if (!(s.job === "length" && i === 0)) {
      const d = g.r + (g.small ? 12 : 18);
      const lx = at.x + side * d * Math.cos(a * 0.4);
      const under = (shared && !i) || lx < 18 || lx > g.w - 18; // no room beside the bob
      tag(ctx, text, under ? clamp(at.x, 18, g.w - 18) : lx, under ? at.y + d : at.y + (g.small ? 9 : 14), { size: g.small ? 10.5 : 14, color: g.px.length > 1 ? HUE[p.id] : INK });
    }
    // the length, from the pivot to the centre of the bob
    if (list.length > 1 && (g.small || s.job === "free")) return; // the ruler and the plate say it
    if (s.job === "amp" || (s.job === "mass" && i) || p.length * g.S < 50) return;
    const off = g.small ? 9 : 15;
    const n = { x: Math.cos(a) * side * off, y: -Math.sin(a) * side * off };
    const d = { x: Math.sin(a), y: Math.cos(a) };
    line(ctx, "rgba(255,255,255,.8)", 3.5, x + n.x, g.pivotY + n.y, at.x + n.x, at.y + n.y);
    line(ctx, "#a3560f", 1.6, x + n.x, g.pivotY + n.y, at.x + n.x, at.y + n.y);
    for (const e of [{ x, y: g.pivotY }, at]) line(ctx, "#a3560f", 1.6, e.x + n.x * 0.1, e.y + n.y * 0.1, e.x + n.x * 1.35, e.y + n.y * 1.35);
    const m = 0.52 * p.length * g.S;
    tag(ctx, `l = ${fx(p.length)} m`, x + d.x * m + n.x * 1.1 + side * (g.small ? 26 : 38), g.pivotY + d.y * m + n.y * 1.4 - (g.small ? 5 : 8), { size: g.small ? 10 : 13, color: "#8a4408" });
  });
}

function drawBob(ctx, g, p, at, { letter, number, glow }) {
  const { r } = g;
  ctx.fillStyle = "rgba(30,40,40,.18)"; oval(ctx, at.x + r * 0.16, at.y + r * 0.24, r);
  if (glow > 0) { ctx.strokeStyle = `rgba(255,214,90,${0.85 * glow})`; ctx.lineWidth = r * 0.28; ctx.beginPath(); ctx.arc(at.x, at.y, r * (1.2 + 0.12 * Math.sin(glow * 9)), 0, TAU); ctx.stroke(); }
  const base = FILL[p.mass] ?? "#8d8f99";
  ctx.fillStyle = ball(ctx, at.x, at.y, r, "#ffffff", base); oval(ctx, at.x, at.y, r);
  ctx.save(); ctx.beginPath(); ctx.arc(at.x, at.y, r, 0, TAU); ctx.clip();
  if (p.mass <= 0.05) { ctx.fillStyle = "rgba(150,130,90,.35)"; for (let i = 0; i < 16; i++) oval(ctx, at.x + (rnd(i, 1) * 2 - 1) * r, at.y + (rnd(i, 2) * 2 - 1) * r, r * 0.06); }
  else if (p.mass <= 0.2) for (let i = 0; i < 4; i++) { ctx.strokeStyle = "rgba(90,50,15,.3)"; ctx.lineWidth = r * 0.05; ctx.beginPath(); ctx.ellipse(at.x + r * 0.5, at.y - r * 0.5, r * (0.4 + i * 0.36), r * (0.3 + i * 0.4), 0.5, 0, TAU); ctx.stroke(); }
  else if (p.mass <= 0.4) { ctx.fillStyle = "rgba(60,62,72,.3)"; for (let i = 0; i < 11; i++) oval(ctx, at.x + (rnd(i, 3) * 2 - 1) * r, at.y + (rnd(i, 4) * 2 - 1) * r, r * (0.05 + rnd(i, 5) * 0.09), r * 0.06, i); }
  else { ctx.fillStyle = "rgba(255,255,255,.28)"; oval(ctx, at.x - r * 0.35, at.y - r * 0.45, r * 0.34, r * 0.16, -0.6); }
  ctx.restore();
  ctx.strokeStyle = letter ? HUE[letter] : "#5b3a1c"; ctx.lineWidth = g.small ? 2.2 : 3; ctx.beginPath(); ctx.arc(at.x, at.y, r, 0, TAU); ctx.stroke();
  const big = !g.small && number;
  if (letter) txt(ctx, letter, at.x, at.y - (big ? r * 0.3 : -0.5), { size: g.small ? 13 : big ? 16 : 19, align: "center", weight: 800, color: HUE[letter], halo: "rgba(255,255,255,.85)" });
  if (big) txt(ctx, grams(p.mass), at.x, at.y + (letter ? r * 0.4 : 1), { size: 11.5, align: "center", weight: 800, color: INK, halo: "rgba(255,255,255,.8)" });
}

function drawPendulums(ctx, s, g) {
  const list = rig(s);
  const run = s._run;
  const pair = list.length > 1;
  if (s.job === "thread") drawPulls(ctx, s, g);
  drawMeasures(ctx, s, g, list);
  const ready = !s.running && !locked(s) && !s._drag;
  list.forEach((p, i) => {
    const x = g.px[i];
    if (run?.broken) {
      const f = run.broken, len = p.length * g.S;
      // the thread snaps back, the bob flies on
      const q = clamp((s._clock - (s._snapAt ?? s._clock)) * 3, 0, 1);
      line(ctx, "#b03a2e", g.small ? 1.4 : 2, x, g.pivotY, x + Math.sin(f.angle) * len * 0.3 + Math.sin(s._clock * 9) * 8 * (1 - q), g.pivotY + len * 0.24, x + Math.sin(f.angle) * len * (0.45 - 0.25 * q), g.pivotY + len * (0.8 - 0.3 * q));
      const at = { x: clamp(x + f.x * g.S, g.r + 2, g.w - g.r - 2), y: Math.min(g.pivotY - f.y * g.S, g.benchY - g.r + 3) };
      drawBob(ctx, g, p, at, {});
      s._look = at;
      return;
    }
    const at = bobAt(g, i, p.length, s._th[i]);
    line(ctx, "rgba(255,255,255,.7)", g.small ? 3.4 : 5, x, g.pivotY, at.x, at.y);
    line(ctx, s.job === "thread" ? "#b03a2e" : INK, s.job === "thread" ? (g.small ? 1.2 : 1.8) : g.small ? 1.6 : 2.4, x, g.pivotY, at.x, at.y);
    const held = s._drag?.kind === "bob";
    drawBob(ctx, g, p, at, { letter: pair ? p.id : null, number: true, glow: held && (s._drag.i === i || s.job === "mass" || s.job === "length") ? 1 : ready ? 0.35 + 0.3 * Math.sin(s._clock * 4) : 0 });
    if (i === (pair ? 1 : 0)) s._look = at;
    if (ready && !s._run && i === list.length - 1 && !s._tape) drawPullHint(ctx, s, g, i, p);
  });
}

/** A little arrow along the path: "pull me". */
function drawPullHint(ctx, s, g, i, p) {
  if (s._dragged) return;
  const a = s._th[i], side = Math.sign(a) || 1;
  const R = p.length * g.S;
  const t = (s._clock * 0.8) % 1.4;
  const from = Math.abs(a) + ((g.r * 1.35) / R), to = from + Math.min(0.22, (g.small ? 26 : 54) / R) * Math.min(1, t);
  ctx.strokeStyle = GREEN; ctx.lineWidth = g.small ? 3 : 5; ctx.lineCap = "round"; ctx.globalAlpha = 0.9 * Math.min(1, 1.6 - t);
  ctx.beginPath(); for (let k = 0; k <= 8; k++) { const q = side * (from + ((to - from) * k) / 8); ctx.lineTo(g.px[i] + R * Math.sin(q), g.pivotY + R * Math.cos(q)); } ctx.stroke();
  const e = side * to, ex = g.px[i] + R * Math.sin(e), ey = g.pivotY + R * Math.cos(e), z = g.small ? 6 : 10;
  ctx.fillStyle = GREEN; ctx.save(); ctx.translate(ex, ey); ctx.rotate(side > 0 ? -e : Math.PI - e); ctx.beginPath(); ctx.moveTo(z * 1.3, 0); ctx.lineTo(-z * 0.3, -z * 0.8); ctx.lineTo(-z * 0.3, z * 0.8); ctx.fill(); ctx.restore();
  ctx.globalAlpha = 1;
}

/** String tension along the way, as spokes outside the path: long = hard pull. */
function drawPulls(ctx, s, g) {
  const run = s._run;
  if (!run?.pulls.length) return;
  const x = g.px[0], R = run.bodies[0].length * g.S + g.r + 3;
  const k = (g.small ? 24 : 58) / THREAD_LIMIT;
  const pt = (a, q) => [x + q * Math.sin(a), g.pivotY + q * Math.cos(a)];
  const P = run.bodies[0].mass * run.bodies[0].gravity;
  for (const { angle, pull } of run.pulls) line(ctx, pull > P ? "rgba(196,54,40,.5)" : "rgba(60,110,180,.5)", 1.6, ...pt(angle, R), ...pt(angle, R + pull * k));
  if (!run.done || run.broken) return;
  const low = run.pulls.reduce((a, b) => (b.pull > a.pull ? b : a));
  const end = run.pulls[0]; // at the release angle
  const size = g.small ? 10 : 13;
  const [lx, ly] = pt(low.angle, R + low.pull * k + size);
  tag(ctx, `${fx(low.pull, 1)} N`, lx, Math.min(ly, g.benchY - size), { size, color: "#a32c20" });
  const [ex, ey] = pt(end.angle, R + end.pull * k + size * 1.6);
  tag(ctx, `${fx(end.pull, 1)} N`, clamp(ex, 22, g.w - 22), ey - size, { size, color: "#24528f" });
}

function drawRulers(ctx, s, g) {
  for (const q of rulers(s, g)) {
    const w = g.small ? 17 : 30, x = q.x - w / 2;
    const max = lengthRange(s).max;
    const end = Math.min(g.pivotY + max * g.S + 6, g.benchY - 4);
    ctx.fillStyle = "rgba(40,50,40,.2)"; rr(ctx, x + 2, g.pivotY - 2, w, end - g.pivotY + 5, 3); ctx.fill();
    ctx.fillStyle = "#fbe7b0"; rr(ctx, x, g.pivotY - 5, w, end - g.pivotY + 5, 3); ctx.fill(); ctx.strokeStyle = "#a87c2c"; ctx.lineWidth = 1; ctx.stroke();
    for (let cm = 0; cm <= max * 100 + 0.01; cm += g.S > 260 ? 2 : 5) {
      const y = g.pivotY + (cm / 100) * g.S;
      if (y > end - 1) break;
      const big = cm % 10 === 0;
      line(ctx, "#7a5518", big ? 1.2 : 0.8, x + 1, y, x + (big ? w * 0.42 : w * 0.24), y);
      if (cm % (g.S > 230 ? 10 : g.S > 120 ? 20 : 50) === 0 && cm) txt(ctx, `${cm}`, x + w - 1.5, y, { size: g.small ? 7.5 : 10, align: "right", color: "#6b4712", weight: 700 });
    }
    if (!g.small) txt(ctx, "cm", q.x, g.pivotY - 1 + 4, { size: 9, align: "center", color: "#6b4712" });
    // the slide sits level with the middle of the hanging bob
    const i = q.key === "lenB" ? 1 : 0;
    const on = s._drag?.key === q.key;
    if (!s.running) { ctx.setLineDash([3, 4]); line(ctx, "rgba(160,60,20,.75)", 1.3, q.x, q.y, g.px[i], q.y); ctx.setLineDash([]); ctx.strokeStyle = "rgba(44,42,53,.45)"; ctx.setLineDash([3, 3]); ctx.beginPath(); ctx.arc(g.px[i], q.y, g.r, 0, TAU); ctx.stroke(); ctx.setLineDash([]); }
    const hw = g.small ? 15 : 24, hh = g.small ? 11 : 15;
    ctx.fillStyle = "rgba(40,30,20,.3)"; rr(ctx, q.x - hw + 1, q.y - hh + 2, hw * 2, hh * 2, 6); ctx.fill();
    ctx.fillStyle = on ? "#ffd45e" : down(ctx, q.y - hh, q.y + hh, ...BRASS); rr(ctx, q.x - hw, q.y - hh, hw * 2, hh * 2, 6); ctx.fill(); ctx.strokeStyle = "#6e4c10"; ctx.lineWidth = 1.4; ctx.stroke();
    line(ctx, "#6e4c10", 1.4, q.x - hw + 4, q.y, q.x + hw - 4, q.y);
    ctx.fillStyle = "#5a3c08"; const z = g.small ? 4 : 5.5; for (const d of [-1, 1]) { ctx.beginPath(); ctx.moveTo(q.x - z, q.y + d * hh * 0.34); ctx.lineTo(q.x + z, q.y + d * hh * 0.34); ctx.lineTo(q.x, q.y + d * hh * 0.8); ctx.fill(); }
    if (on || (g.small && s._drag?.kind === "slide")) tag(ctx, `${fx(s[q.key])} m`, q.x + (q.x > g.w / 2 ? -1 : 1) * (hw + 4), q.y, { size: g.small ? 11 : 15, color: HUE[q.key === "lenB" ? "B" : "A"], align: q.x > g.w / 2 ? "right" : "left" });
  }
}

function drawEnergy(ctx, s, g) {
  if (!s.energy || s.job === "clock" || s._run?.broken) return;
  const p = rig(s)[0];
  const b = s.running ? s._run.bodies[0] : { ...p, angle: s._th[0], omega: 0 };
  const top = p.mass * p.gravity * p.length * (1 - Math.cos(p.angle));
  const e = energy(b);
  const bw = g.small ? 12 : 22, gap = g.small ? 5 : 10, H = g.small ? 44 : 110;
  const x0 = (g.small ? 8 : 24) + (s.job === "free" && s.two ? (g.small ? 24 : 44) : 0), y0 = g.benchY - (g.small ? 16 : 26);
  const W = bw * 3 + gap * 2;
  ctx.fillStyle = "rgba(255,253,246,.9)"; rr(ctx, x0 - 5, y0 - H - (g.small ? 14 : 24), W + 10, H + (g.small ? 28 : 46), 7); ctx.fill(); ctx.strokeStyle = "rgba(44,42,53,.25)"; ctx.lineWidth = 1; ctx.stroke();
  txt(ctx, g.px.length > 1 ? "của A" : g.small ? "J" : "Năng lượng", x0 + W / 2, y0 - H - (g.small ? 7 : 12), { size: g.small ? 8 : 11, align: "center" });
  [["Wđ", e.kinetic, GREEN], ["Wt", e.potential, "#2b67b1"], ["W", e.total, "#b46a10"]].forEach(([name, v, c], i) => {
    const x = x0 + i * (bw + gap), hh = clamp(v / top, 0, 1) * H;
    ctx.fillStyle = "rgba(44,42,53,.1)"; ctx.fillRect(x, y0 - H, bw, H); ctx.fillStyle = c; ctx.fillRect(x, y0 - hh, bw, hh);
    txt(ctx, name, x + bw / 2, y0 + (g.small ? 6 : 10), { size: g.small ? 8.5 : 12, align: "center", color: c, weight: 800 });
  });
}

// ---------- the pendulum clock and the loupe ----------
function dial(ctx, x, y, r, seconds, small) {
  ctx.fillStyle = "#c9962f"; oval(ctx, x, y, r * 1.12); ctx.fillStyle = "#fffaf0"; oval(ctx, x, y, r);
  for (let i = 0; i < 12; i++) { const a = (i / 12) * TAU; if (small || i % 3) line(ctx, INK, i % 3 ? 1.2 : 2.2, x + r * 0.84 * Math.cos(a), y + r * 0.84 * Math.sin(a), x + r * 0.95 * Math.cos(a), y + r * 0.95 * Math.sin(a)); else txt(ctx, `${((i + 2) % 12) + 1}`, x + r * 0.8 * Math.cos(a), y + r * 0.8 * Math.sin(a), { size: r * 0.24, align: "center", weight: 700 }); }
  const hand = (turn, len, w, c) => { const a = turn * TAU; line(ctx, c, w, x - Math.sin(a) * r * 0.12, y + Math.cos(a) * r * 0.12, x + Math.sin(a) * len * r, y - Math.cos(a) * len * r); };
  hand(seconds / 43200, 0.5, r * 0.09, INK); hand(seconds / 3600, 0.72, r * 0.06, INK); hand(seconds / 60, 0.8, Math.max(1, r * 0.025), "#c0392b");
  ctx.fillStyle = "#c9962f"; oval(ctx, x, y, r * 0.08);
}

function drawClock(ctx, s, g) {
  const small = g.small;
  const cx = g.w * (small ? 0.165 : 0.19), half = small ? 46 : 96;
  const top = g.pivotY + (small ? 4 : 14), bottom = g.benchY;
  const r = small ? 28 : 62;
  const day = s._day ? easeOut(clamp(s._day.t / DAY_SHOW, 0, 1)) : 0;
  // case
  ctx.fillStyle = "rgba(40,50,40,.2)"; ctx.fillRect(cx - half + 6, top + 10, half * 2, bottom - top - 10);
  ctx.fillStyle = down(ctx, top, bottom, "#93552b", "#6b3818"); rr(ctx, cx - half, top + 8, half * 2, bottom - top - 8, [half * 0.5, half * 0.5, 0, 0]); ctx.fill();
  ctx.strokeStyle = "rgba(255,220,170,.4)"; ctx.lineWidth = 1.4; rr(ctx, cx - half + 4, top + 12, half * 2 - 8, bottom - top - 14, [half * 0.46, half * 0.46, 0, 0]); ctx.stroke();
  const dy = top + (small ? 40 : 86);
  dial(ctx, cx, dy, r, day * 2 * 43200 + (s._shownError ?? 0) * (s._day ? day : 1), small);
  // glass door with the pendulum: real 2 s beat, length not to scale
  const y0 = dy + r * 1.2 + (small ? 4 : 12), y1 = bottom - (small ? 6 : 16);
  ctx.fillStyle = "#3a1e0d"; rr(ctx, cx - half * 0.62, y0, half * 1.24, y1 - y0, 6); ctx.fill();
  ctx.save(); rr(ctx, cx - half * 0.62, y0, half * 1.24, y1 - y0, 6); ctx.clip();
  const L = y1 - y0 - (small ? 22 : 52), a = s._pend.angle, R = small ? 11 : 26;
  const bx = cx + L * Math.sin(a), by = y0 + L * Math.cos(a);
  line(ctx, "#e6bd55", small ? 2 : 4, cx, y0, cx + (L + R * 1.5) * Math.sin(a), y0 + (L + R * 1.5) * Math.cos(a));
  ctx.fillStyle = ball(ctx, bx, by, R, "#fff3c4", "#a87617"); oval(ctx, bx, by, R);
  ctx.fillStyle = "#7d5710"; ctx.save(); ctx.translate(cx + (L + R * 1.25) * Math.sin(a), y0 + (L + R * 1.25) * Math.cos(a)); ctx.rotate(-a); ctx.fillRect(-R * 0.35, -R * 0.14, R * 0.7, R * 0.28); ctx.restore();
  ctx.fillStyle = "rgba(255,255,255,.12)"; ctx.beginPath(); ctx.moveTo(cx - half * 0.6, y1); ctx.lineTo(cx, y0); ctx.lineTo(cx + half * 0.3, y0); ctx.lineTo(cx - half * 0.3, y1); ctx.fill();
  ctx.restore();
  // line of sight to the loupe
  const { x, y, r: q } = g.loupe;
  ctx.setLineDash([4, 5]); line(ctx, "rgba(110,76,16,.6)", 1.5, cx + R, y0 + L + R, x - q * 0.7, y - q * 0.75); line(ctx, "rgba(110,76,16,.6)", 1.5, cx + R, y0 + L + R * 1.4, x - q * 0.7, y + q * 0.75); ctx.setLineDash([]);
}

function drawLoupe(ctx, s, g) {
  const { x, y, r, mm } = g.loupe;
  const small = g.small;
  line(ctx, "#5f3216", small ? 11 : 20, x + r * 0.74, y + r * 0.74, x + r * 1.12, y + r * 1.12);
  ctx.fillStyle = "rgba(40,50,40,.22)"; oval(ctx, x + 4, y + 7, r + 5);
  ctx.save(); ctx.beginPath(); ctx.arc(x, y, r, 0, TAU); ctx.clip();
  ctx.fillStyle = down(ctx, y - r, y + r, "#fffef8", "#f3ead2"); ctx.fillRect(x - r, y - r, 2 * r, 2 * r);
  const cx = x + r * 0.08, ny = y - s._nutView * mm, nh = r * 0.17;
  // rod with its thread, bob resting on the nut
  ctx.fillStyle = "#d8b04a"; ctx.fillRect(cx - r * 0.06, y - r, r * 0.12, 2 * r);
  for (let k = -r; k < r; k += mm * 0.5) line(ctx, "rgba(110,76,16,.55)", 1, cx - r * 0.06, y + k, cx + r * 0.06, y + k + 1.5);
  ctx.fillStyle = ball(ctx, cx, ny - nh - r * 0.86, r * 0.86, "#fff3c4", "#c08e2a"); oval(ctx, cx, ny - nh - r * 0.86, r * 0.86);
  txt(ctx, "quả lắc", cx, ny - nh - r * 0.26, { size: small ? 10 : 15, align: "center", color: "#6b4712", weight: 700 });
  const on = s._drag?.kind === "nut";
  ctx.fillStyle = on ? "#ffd45e" : down(ctx, ny - nh, ny + nh, "#f1cf73", "#b98324"); rr(ctx, cx - r * 0.32, ny - nh, r * 0.64, nh * 2, 4); ctx.fill(); ctx.strokeStyle = "#6e4c10"; ctx.lineWidth = 1.5; ctx.stroke();
  for (let i = -4; i <= 4; i++) line(ctx, "rgba(90,60,8,.5)", 1.4, cx + i * r * 0.068, ny - nh + 3, cx + i * r * 0.068, ny + nh - 3);
  tag(ctx, "ốc", cx, ny, { size: small ? 10 : 14, color: "#5a3c08" });
  // millimetre scale: 0 is where the clock came in
  const sx = x - r * 0.62;
  line(ctx, INK, 1.4, sx, y - r, sx, y + r);
  for (let m = -7; m <= 7; m++) { const yy = y - m * mm; line(ctx, INK, m % 2 ? 1 : 1.6, sx, yy, sx + (m % 2 ? r * 0.06 : r * 0.11), yy); if (m % 2 === 0 && Math.abs(m) <= 6) txt(ctx, `${Math.abs(m)}`, sx - 4, yy, { size: small ? 8.5 : 12, align: "right", weight: m ? 600 : 800 }); }
  line(ctx, "#c0392b", 2, sx + r * 0.02, ny, cx - r * 0.32, ny);
  ctx.fillStyle = "#c0392b"; ctx.beginPath(); ctx.moveTo(sx + 1, ny); ctx.lineTo(sx + r * 0.1, ny - r * 0.05); ctx.lineTo(sx + r * 0.1, ny + r * 0.05); ctx.fill();
  ctx.fillStyle = "rgba(255,255,255,.35)"; ctx.beginPath(); ctx.ellipse(x - r * 0.4, y - r * 0.62, r * 0.34, r * 0.13, -0.6, 0, TAU); ctx.fill();
  ctx.restore();
  ctx.strokeStyle = down(ctx, y - r, y + r, ...BRASS); ctx.lineWidth = small ? 6 : 11; ctx.beginPath(); ctx.arc(x, y, r + (small ? 2 : 4), 0, TAU); ctx.stroke();
  ctx.strokeStyle = "#6e4c10"; ctx.lineWidth = 1.2; ctx.beginPath(); ctx.arc(x, y, r + (small ? 5 : 9.5), 0, TAU); ctx.stroke();
  const word = Math.abs(s.nut) < 0.05 ? "ốc ở vạch 0" : `${s.nut > 0 ? "nâng" : "hạ"} ${fx(Math.abs(s.nut), 1)} mm`;
  tag(ctx, word, x, y - r - (small ? 3 : 6), { size: small ? 11 : 15, color: "#a32c20" });
  if (!small) txt(ctx, "Kính lúp: mỗi vạch 1 mm", x, y + r + 24, { size: 13, align: "center", color: "#3f4a45" });
}

/** Noon by the time signal, and what this clock says at that moment. */
function drawNoon(ctx, s, g) {
  if (s._shownError == null || s._day) return;
  const { x, y, r } = g.win;
  const sec = 43200 + Math.round(s._shownError);
  const hms = [Math.floor(sec / 3600), Math.floor(sec / 60) % 60, sec % 60].map(v => String(v).padStart(2, "0")).join(":");
  const size = g.small ? 9.5 : 14, y0 = y + r + (g.small ? 18 : 34);
  [["giờ chuẩn", "12:00:00", INK], ["đồng hồ", hms, "#a32c20"]].forEach(([name, v, color], i) => {
    txt(ctx, name, x, y0 + i * size * 3.1, { size, align: "center", color: "#33473f" });
    tag(ctx, v, x, y0 + i * size * 3.1 + size * 1.45, { size: size * 1.12, color });
  });
}

// ---------- the bench ----------
function drawMain(ctx, s, g, b) {
  const r = Math.min(b.h, g.small ? 16 : 22) * 0.7;
  const press = s._press === "main" ? 2 : 0;
  const face = b.off ? ["#d9cbb6", "#bba98e"] : b.hot ? ["#f0705c", "#c43628"] : b.act === "hold" ? ["#fff6de", "#ecd6a4"] : ["#2fa673", "#157a52"];
  ctx.fillStyle = "rgba(30,14,4,.45)"; rr(ctx, b.x, b.y + 4, b.w, b.h, r); ctx.fill();
  ctx.fillStyle = down(ctx, b.y, b.y + b.h, ...face); rr(ctx, b.x, b.y + press, b.w, b.h, r); ctx.fill();
  ctx.strokeStyle = "rgba(255,255,255,.4)"; ctx.lineWidth = 1.4; rr(ctx, b.x + 1.5, b.y + press + 1.5, b.w - 3, b.h - 3, r - 1); ctx.stroke();
  const color = b.off ? "#6c5c45" : b.act === "hold" ? "#5a3c08" : "#fff";
  const size = fitSize(ctx, b.text, b.w - 8, g.small ? 13 : 20, 9, 800);
  const cy = b.y + press + b.h / 2;
  if (g.small && b.h < 40) txt(ctx, `${b.icon} ${b.text}`, b.x + b.w / 2, cy, { size, color, align: "center", weight: 800 });
  else { txt(ctx, b.icon, b.x + b.w / 2, cy - size * 0.72, { size: size * 1.05, color, align: "center", weight: 800 }); txt(ctx, b.text, b.x + b.w / 2, cy + size * 0.72, { size, color, align: "center", weight: 800 }); }
}

function drawPaper(ctx, g, p = g.paper) {
  ctx.fillStyle = "rgba(30,14,4,.35)"; ctx.fillRect(p.x + 2, p.y + 4, p.w, p.h);
  ctx.fillStyle = down(ctx, p.y, p.y + p.h, "#fffdf3", "#f5ecd3"); ctx.fillRect(p.x, p.y, p.w, p.h);
}

/** A strip of paper on which each pendulum draws its own swing; a flag marks every full one. */
function drawTape(ctx, s, g) {
  const p = g.paper, small = g.small;
  drawPaper(ctx, g);
  const list = rig(s);
  const tape = s._tape;
  const right = small ? 60 : 118;
  const x0 = p.x + (small ? 16 : 30), x1 = p.x + p.w - right;
  const foot = small ? 11 : 20;
  const row = (p.h - foot - (small ? 1 : 4)) / list.length;
  const t = tape ? tape.t : 0;
  const span = tape ? Math.max(tape.span, t * 1.02) : 6;
  const X = q => x0 + (q / span) * (x1 - x0);
  const axis = p.y + p.h - foot;
  line(ctx, "#8a7a5a", 1, x0, axis, x1, axis);
  const unit = span > 40 ? 10 : span > 14 ? 5 : span > 7 && small ? 2 : 1;
  for (let q = 0; q <= span; q += unit) { line(ctx, "#8a7a5a", 1, X(q), axis, X(q), axis + 3); txt(ctx, `${q}`, X(q), axis + (small ? 7 : 11), { size: small ? 7.5 : 11, align: "center", color: "#6b5a38" }); }
  txt(ctx, "giây", x1 + (small ? 6 : 9), axis + (small ? 6 : 10), { size: small ? 8 : 11, color: "#6b5a38" });
  list.forEach((b, i) => {
    const y = p.y + (small ? 1 : 4) + row * (i + 0.5);
    const amp = Math.min(row * 0.36, small ? 9 : 22);
    line(ctx, "rgba(138,122,90,.35)", 1, x0, y, x1, y);
    if (list.length > 1) { ctx.fillStyle = HUE[b.id]; oval(ctx, p.x + (small ? 8 : 15), y, small ? 6 : 10); txt(ctx, b.id, p.x + (small ? 8 : 15), y + 0.5, { size: small ? 9 : 14, align: "center", color: "#fff", weight: 800 }); }
    if (!tape) return;
    const body = tape.run.bodies[i];
    const most = Math.max(...tape.run.bodies.map(q => Math.abs(q.start)));
    ctx.strokeStyle = list.length > 1 ? HUE[b.id] : INK; ctx.lineWidth = small ? 1.4 : 2; ctx.lineJoin = "round"; ctx.beginPath();
    for (const [q, a] of tape.ink[i]) ctx.lineTo(X(q), y - (a / most) * amp * Math.sign(body.start));
    ctx.stroke();
    body.marks.filter(q => q <= t).forEach((q, k) => {
      const xx = X(q);
      line(ctx, "#2c2a35", small ? 1.4 : 2, xx, y - row * 0.44, xx, y + row * 0.44);
      if (small ? X(body.marks[1] ?? 9) - X(body.marks[0]) > 13 : true) { ctx.fillStyle = "#fffdf3"; ctx.fillRect(xx - (small ? 4 : 7), y + row * 0.44 - (small ? 8 : 13), small ? 8 : 14, small ? 8 : 13); txt(ctx, `${k + 1}`, xx, y + row * 0.44 - (small ? 4 : 6), { size: small ? 8.5 : 13, align: "center", weight: 800 }); }
    });
    if (tape.done && !tape.run.broken) {
      txt(ctx, small ? `T ${fx(meanPeriod(tape.run, i))} s` : `T = ${fx(meanPeriod(tape.run, i))} s`, p.x + p.w - (small ? 3 : 10), y, { size: small ? 10.5 : 17, align: "right", weight: 800, color: list.length > 1 ? HUE[b.id] : INK });
    }
  });
  if (tape?.done && s.job === "amp") {
    // how far B has fallen behind
    const [a, b] = tape.run.bodies.map(q => q.marks[tape.run.need - 1]);
    const y = p.y + (small ? 1 : 4) + row;
    if (X(b) - X(a) > 2) { ctx.fillStyle = "rgba(196,54,40,.28)"; ctx.fillRect(X(a), p.y + 2, X(b) - X(a), row * 2 - 2); line(ctx, "#a32c20", 1.6, X(a), y, X(b), y); }
  }
  if (!tape) {
    const say = locked(s) ? "Băng giấy sẽ tự ghi mỗi lần lắc" : "Kéo quả nặng sang bên rồi thả tay";
    const size = fitSize(ctx, say, x1 - x0 - 8, small ? 11 : 16, 8);
    ctx.fillStyle = "#fbf5e2"; ctx.fillRect((x0 + x1) / 2 - width(ctx, say, size) / 2 - 6, p.y + (p.h - foot) / 2 - size * 0.8, width(ctx, say, size) + 12, size * 1.6);
    txt(ctx, say, (x0 + x1) / 2, p.y + (p.h - foot) / 2, { size, align: "center", color: "#6b5a38" });
  }
}

/** Stopwatch card: what the learner's own thumb measured. */
function drawCard(ctx, s, g, list) {
  const p = g.paper, small = g.small;
  drawPaper(ctx, g);
  for (const b of list.filter(q => q.kind === "chip")) {
    const on = s.count === b.count;
    ctx.fillStyle = on ? "#2c2a35" : "#efe3c4"; rr(ctx, b.x + 2, b.y + 3, b.w - 4, b.h - 6, 6); ctx.fill(); ctx.strokeStyle = "#8a7a5a"; ctx.lineWidth = 1; ctx.stroke();
    txt(ctx, `${on ? "✓ " : ""}${b.text}`, b.x + b.w / 2, b.y + b.h / 2, { size: small ? 11 : 15, align: "center", weight: 700, color: on ? "#fff" : INK });
  }
  const y = p.y + (small ? 28 : 34), H = p.h - (small ? 28 : 34);
  const half = p.w / 2;
  line(ctx, "rgba(138,122,90,.5)", 1, p.x + half, y + 2, p.x + half, p.y + p.h - 4);
  if (s._watch) {
    const a = ((s._run.time - s._watch.from) / 60) * TAU, r = H * 0.36, cx = p.x + half * (s.count === 1 ? 0.5 : 1.5), cy = y + H / 2;
    ctx.fillStyle = "#fff"; oval(ctx, cx, cy, r); ctx.strokeStyle = "#c43628"; ctx.lineWidth = small ? 2 : 3; ctx.stroke(); line(ctx, "#c43628", 2, cx, cy, cx + r * 0.8 * Math.sin(a * 6), cy - r * 0.8 * Math.cos(a * 6));
    return;
  }
  const size = small ? 12 : 18, low = small ? 10 : 14;
  const singles = s._singles;
  const mute = { color: "#8a7a5a", align: "center" };
  const cx1 = p.x + half / 2, cx2 = p.x + half * 1.5;
  if (singles.length) {
    const text = singles.map(t => fx(t)).join("; ");
    txt(ctx, `${text} s`, cx1, y + H * 0.34, { size: fitSize(ctx, `${text} s`, half - 8, size, 8, 800), align: "center", weight: 800 });
    txt(ctx, singles.length > 1 ? `lệch nhau ${fx(Math.max(...singles) - Math.min(...singles))} s` : "T = số đo", cx1, y + H * 0.74, { size: low, ...mute });
  } else { txt(ctx, "chưa đo", cx1, y + H / 2, { size: low, ...mute }); }
  if (s.time10 > 0) {
    txt(ctx, `${fx(s.time10)} s`, cx2, y + H * 0.34, { size, align: "center", weight: 800 });
    txt(ctx, `: 10 = ${fx(s.time10 / 10, 3)} s`, cx2, y + H * 0.74, { size: low, align: "center", weight: 700 });
  } else { txt(ctx, "chưa đo", cx2, y + H / 2, { size: low, ...mute }); }
}

/** The thread job: a force scale that keeps the largest pull. */
function drawForce(ctx, s, g) {
  const p = g.paper, small = g.small;
  drawPaper(ctx, g);
  const body = s._run?.bodies[0];
  const P = rig(s)[0].mass * rig(s)[0].gravity;
  const top = 9, x0 = p.x + (small ? 10 : 20), x1 = p.x + p.w - (small ? 10 : 24), X = f => x0 + (Math.min(f, top) / top) * (x1 - x0);
  const y = p.y + p.h * 0.4, hh = small ? 14 : 26;
  const live = body ? (s._run.broken ? 0 : tension(body)) : P * Math.cos(s._th[0]);
  const max = s._run ? Math.max(0, ...s._run.pulls.map(q => q.pull)) : 0;
  txt(ctx, "Lực căng dây", x0, p.y + (small ? 7 : 14), { size: small ? 9.5 : 13, color: "#6b5a38" });
  ctx.fillStyle = "#e6dabb"; rr(ctx, x0, y - hh / 2, x1 - x0, hh, 4); ctx.fill();
  ctx.fillStyle = "rgba(196,54,40,.2)"; ctx.fillRect(X(THREAD_LIMIT), y - hh / 2, x1 - X(THREAD_LIMIT), hh);
  ctx.fillStyle = live > P ? "#c43628" : "#2b67b1"; rr(ctx, x0, y - hh / 2, Math.max(1, X(live) - x0), hh, 4); ctx.fill();
  const mark = (f, text, color, row = 0) => { line(ctx, color, 2, X(f), y - hh / 2 - 3, X(f), y + hh / 2 + 4); txt(ctx, text, clamp(X(f), x0 + 20, x1 - 24), y + hh / 2 + (small ? 10 : 15) + row * (small ? 10 : 17), { size: small ? 9 : 13, align: "center", color, weight: 700 }); };
  mark(P, `P = ${fx(P)} N`, "#2c2a35");
  mark(THREAD_LIMIT, small ? "đứt 7,5 N" : "chỉ đứt ở 7,5 N", "#a32c20");
  if (max > 0 && !s._run.broken) mark(max, `lớn nhất ${fx(max)} N`, "#7a4a10", 1);
}

/** The clock job: every day-long test so far, on a scale of seconds gained or lost. */
function drawTests(ctx, s, g) {
  const p = g.paper, small = g.small;
  drawPaper(ctx, g);
  const cx = p.x + p.w / 2, x1 = p.x + p.w - (small ? 14 : 34), y = p.y + p.h * (small ? 0.56 : 0.56);
  const X = e => cx + (clamp(e, -300, 300) / 300) * (x1 - cx);
  txt(ctx, "◀ chậm", p.x + (small ? 5 : 14), p.y + (small ? 8 : 16), { size: small ? 9.5 : 13, color: "#24528f", weight: 700 });
  txt(ctx, "nhanh ▶", p.x + p.w - (small ? 5 : 14), p.y + (small ? 8 : 16), { size: small ? 9.5 : 13, color: "#a32c20", align: "right", weight: 700 });
  txt(ctx, small ? "giây mỗi ngày" : "Sai bao nhiêu giây mỗi ngày", cx, p.y + (small ? 8 : 16), { size: small ? 9 : 13, align: "center", color: "#6b5a38" });
  ctx.fillStyle = "rgba(21,122,82,.25)"; ctx.fillRect(X(-10), y - (small ? 9 : 16), X(10) - X(-10), small ? 18 : 32);
  line(ctx, "#8a7a5a", 1.4, X(-300), y, x1, y);
  for (const e of [-300, -200, -100, 0, 100, 200, 300]) { line(ctx, "#8a7a5a", 1.2, X(e), y - 3, X(e), y + 3); txt(ctx, `${Math.abs(e)}`, X(e), y + (small ? 19 : 32), { size: small ? 8 : 12, align: "center", color: "#6b5a38" }); }
  const start = { nut: 0, error: CLOCKS[s.clockNo - 1] };
  const all = [start, ...s._tests.filter(t => t.nut !== 0)];
  all.forEach((t, i) => {
    const last = i === all.length - 1, r = last ? (small ? 5.5 : 9) : small ? 3.5 : 6;
    ctx.fillStyle = last ? "#c43628" : "rgba(196,54,40,.4)"; oval(ctx, X(t.error), y, r);
    if (last) txt(ctx, `${fmt(Math.abs(t.error), 0)} s`, clamp(X(t.error), p.x + 20, p.x + p.w - 20), y - (small ? 12 : 21), { size: small ? 11 : 15, align: "center", weight: 800, color: "#a32c20", halo: "#fffdf3" });
  });
}

// ---------- the clockmaker's words ----------
function headline(s) {
  if (s._msg) return s._msg;
  if (s.job === "clock") {
    if (locked(s)) return question(s);
    return s._day ? "Để đồng hồ chạy trọn một ngày đêm rồi so với giờ chuẩn…" : `Kéo ốc trong kính lúp lên hoặc xuống, rồi cho đồng hồ chạy một ngày để so với giờ chuẩn. Ban đầu nó ${CLOCKS[s.clockNo - 1] < 0 ? "chậm" : "nhanh"} ${Math.abs(CLOCKS[s.clockNo - 1])} s mỗi ngày.`;
  }
  if (s.job === "planet") {
    const m = gEstimate(s);
    if (s._watch) return s.count === 1 ? "Dừng khi quả nặng quay lại đúng chỗ cũ, đi đúng chiều cũ." : "Đếm đủ 10 dao động toàn phần rồi bấm Dừng. Lúc bắt đầu đếm là “không”.";
    if (m) return `${s._hit}l = ${fx(s.lenA)} m, T = ${periodText(m)} s nên g = 4π²l/T² = ${fx(m.g, 1)} ± ${fx(m.spread, 1)} m/s². Đây là đâu? ${m.count === 1 ? "Đo 10 dao động thì ± nhỏ hơn." : `(± vì tay bấm có thể lệch ${fx(THUMB, 1)} s)`}`;
    if (!s.running) return "Xưởng vừa đáp xuống một nơi lạ, cửa sổ còn đóng. Kéo quả nặng rồi thả, xem nó lắc nhanh hay chậm.";
    if (asking(s)) return question(s);
    return "Bấm giờ khi quả nặng đi qua vạch giữa. Biết chu kì và chiều dài dây là tính được g.";
  }
  if (locked(s)) return question(s);
  if (s.job === "timing") {
    if (!s.running) return "Kéo quả nặng sang bên rồi thả cho nó lắc, rồi bấm giờ.";
    if (s._watch) return s.count === 1 ? "Dừng khi quả nặng quay lại đúng chỗ cũ, đi đúng chiều cũ: đủ 1 dao động toàn phần." : "Đếm đủ 10 dao động toàn phần rồi bấm Dừng. Lúc bắt đầu đếm là “không”.";
    return "Bấm giờ khi quả nặng đi qua vạch giữa: chỗ đó nó chạy nhanh nhất nên dễ thấy đúng lúc.";
  }
  if (s.running) return s.job === "thread" ? "Nhìn các nan quạt ngoài đường đi: nan càng dài, dây kéo càng mạnh." : "Đếm cùng bác Tắc Kè: có đi có về, về đúng chỗ thả mới là 1 dao động toàn phần.";
  return {
    mass: "Kéo một quả sang bên rồi thả tay: hai quả luôn được thả cùng lúc, cùng góc.",
    amp: "A luôn thả ở 10°. Kéo quả B rồi thả tay: hai quả được thả cùng lúc.",
    length: `Bác đã treo dây B dài ${fx(s.lenB)} m, dây A dài 0,25 m. Kéo một quả rồi thả tay xem B có chậm gấp đôi không.`,
    thread: "Kéo quả nặng sang bên rồi thả tay. Mỗi lần kéo xa thêm một chút, xem sợi chỉ đứt ở đâu.",
    free: "Xưởng là của em: kéo con trượt đổi dây, chạm quả nặng đổi khối lượng, rồi kéo và thả.",
  }[s.job];
}

function drawHeader(ctx, s, g, list) {
  const { small, w } = g;
  const good = s._tone === "good" || s._party;
  const from = small ? { x: 17, y: 12 } : { x: 74, y: g.beam.y - 66 };
  const at = s.job === "clock" ? g.loupe : s._look ?? { x: w / 2, y: g.h / 2 };
  const n = Math.hypot(at.x - from.x, at.y - from.y) || 1;
  const look = { x: (at.x - from.x) / n, y: (at.y - from.y) / n };
  const mood = s._tone === "warn" ? "warn" : good ? "good" : "";
  // speech bubble
  const box = small ? { x: 4, y: 25, w: w - 8, h: 62 } : { x: 146, y: 45, w: w - 162, h: 102 };
  const nag = s._pulse > 0 ? Math.sin(s._pulse * 20) * 3 : 0;
  ctx.fillStyle = "rgba(40,60,50,.18)"; rr(ctx, box.x + 2, box.y + 4, box.w, box.h, small ? 9 : 16); ctx.fill();
  ctx.fillStyle = "#fffdf6"; rr(ctx, box.x, box.y, box.w, box.h, small ? 9 : 16); ctx.fill();
  ctx.beginPath(); if (small) { ctx.moveTo(20, 27); ctx.lineTo(24, 20); ctx.lineTo(34, 27); } else { ctx.moveTo(box.x + 1, box.y + 34); ctx.lineTo(box.x - 20, box.y + 46); ctx.lineTo(box.x + 1, box.y + 56); } ctx.fill();
  const pills = list.filter(b => b.kind === "pill");
  const tx = box.x + (small ? 8 : 16) + (s._mark ? (small ? 21 : 38) : 0);
  const tw = box.x + box.w - (small ? 7 : 16) - tx;
  if (s._mark) {
    const r = small ? 8.5 : 14, mx = box.x + (small ? 14 : 30), my = box.y + (pills.length ? (small ? 16 : 28) : box.h / 2), right = s._mark === "right";
    ctx.fillStyle = right ? GREEN : "#c05a14"; oval(ctx, mx, my, r);
    if (right) line(ctx, "#fff", r * 0.26, mx - r * 0.42, my + r * 0.02, mx - r * 0.1, my + r * 0.36, mx - r * 0.1, my + r * 0.36), line(ctx, "#fff", r * 0.26, mx - r * 0.1, my + r * 0.36, mx + r * 0.46, my - r * 0.34);
    else { line(ctx, "#fff", r * 0.26, mx - r * 0.34, my - r * 0.34, mx + r * 0.34, my + r * 0.34); line(ctx, "#fff", r * 0.26, mx + r * 0.34, my - r * 0.34, mx - r * 0.34, my + r * 0.34); }
  }
  block(ctx, headline(s), tx, box.y + (small ? 2 : 5), tw, pills.length ? (small ? 30 : 49) : box.h - (small ? 4 : 10), { size: small ? 12.5 : 19, min: small ? 9.5 : 13, weight: 700 });
  for (const b of pills) {
    const x = b.x + (b.letter ? nag : 0), hot = s._hover === b.id;
    ctx.fillStyle = "rgba(40,40,40,.2)"; rr(ctx, x, b.y + 2.5, b.w, b.h, b.h * 0.4); ctx.fill();
    ctx.fillStyle = hot ? "#ffeab0" : "#fff3d0"; rr(ctx, x, b.y, b.w, b.h, b.h * 0.4); ctx.fill(); ctx.strokeStyle = "#b98a2c"; ctx.lineWidth = small ? 1.4 : 2; ctx.stroke();
    if (b.planet) {
      const c = { moon: "#b9bbc6", mars: "#c4693f", venus: "#e8b548", earth: "#3f8fd6", jupiter: "#c99a68" }[b.planet];
      if (!small) { ctx.fillStyle = ball(ctx, x + 17, b.y + b.h / 2, 10, "#fff", c); oval(ctx, x + 17, b.y + b.h / 2, 10); }
      txt(ctx, b.text, x + b.w / 2 + (small ? 0 : 11), b.y + b.h * 0.3, { size: small ? 9.5 : 13, align: "center", weight: 800 });
      txt(ctx, `g = ${b.sub}`, x + b.w / 2 + (small ? 0 : 11), b.y + b.h * 0.74, { size: small ? 9 : 12, align: "center", color: "#6b4712" });
    } else txt(ctx, b.text, x + b.w / 2, b.y + b.h / 2 + 0.5, { size: fitSize(ctx, b.text, b.w - 8, small ? 11.5 : 16, 8, 700), align: "center", weight: 700 });
  }
  // title or the way on
  const next = list.find(b => b.kind === "next");
  if (next) {
    ctx.fillStyle = "rgba(20,60,40,.3)"; rr(ctx, next.x, next.y + 2, next.w, next.h, next.h / 2); ctx.fill();
    ctx.fillStyle = down(ctx, next.y, next.y + next.h, "#2fa673", "#157a52"); rr(ctx, next.x, next.y, next.w, next.h, next.h / 2); ctx.fill();
    const id = nextJob(s);
    txt(ctx, id === "free" ? "Xong! Vào xưởng tự do ▸" : small ? `Xong! Sang việc ${JOBS[id].n} ▸` : `Xong rồi! Sang việc ${JOBS[id].n} ▸`, next.x + next.w / 2, next.y + next.h / 2 + 0.5, { size: fitSize(ctx, id === "free" ? "Xong! Vào xưởng tự do ▸" : "Xong rồi! Sang việc 7 ▸", next.w - 12, small ? 11 : 16, 8, 800), align: "center", color: "#fff", weight: 800 });
  } else {
    const title = `${JOBS[s.job].n ? `${JOBS[s.job].n}. ` : ""}${JOBS[s.job].title}`;
    const room = list.find(b => b.kind === "badge").x - (small ? 48 : 180);
    txt(ctx, title, small ? 34 : 152, small ? 13 : 24, { size: fitSize(ctx, title, room, small ? 12.5 : 20, 8, 800), weight: 800, color: "#24443a" });
  }
  for (const b of list.filter(q => q.kind === "badge")) {
    const on = s.job === b.job, won = s._won[b.job];
    ctx.fillStyle = "rgba(40,60,50,.25)"; oval(ctx, b.x, b.y + 2, b.r);
    ctx.fillStyle = on ? "#f3bf4a" : won ? GREEN : "#fffdf6"; oval(ctx, b.x, b.y, b.r);
    ctx.strokeStyle = on ? "#7a4a10" : won ? "#0f5c3d" : "#8a7a5a"; ctx.lineWidth = on ? 2.2 : 1.4; ctx.beginPath(); ctx.arc(b.x, b.y, b.r, 0, TAU); ctx.stroke();
    if (b.n) txt(ctx, won && !on ? "✓" : `${b.n}`, b.x, b.y + 0.5, { size: b.r * 1.15, align: "center", weight: 800, color: won && !on ? "#fff" : INK });
    else gear(ctx, b.x, b.y, b.r * 0.62, 8, INK, s._clock * 0.3);
  }
  if (small) drawGecko(ctx, 17, 22, 0.42, look, mood, s._clock, true);
  else drawGecko(ctx, 72, g.beam.y + 2, 1.06, look, mood, s._clock);
}

function drawParty(ctx, s, g) {
  if (!s._party) return;
  const { t, big } = s._party;
  for (let i = 0; i < (big ? 34 : 12); i++) {
    const x = g.w * rnd(i, 11) + Math.sin(t * 3 + i) * 14, y = g.headH - 20 + (t * (0.4 + rnd(i, 12) * 0.5) - rnd(i, 13) * 0.3) * g.h * 0.8;
    if (y < g.headH) continue;
    ctx.globalAlpha = clamp(2.6 - t, 0, 1);
    gear(ctx, x, y, (g.small ? 5 : 9) * (0.6 + rnd(i, 14) * 0.7), 8, ["#e0a62e", "#c96a3a", "#2f8a8e", "#d84f4f", "#7a5aa8"][i % 5], t * 3 + i);
  }
  ctx.globalAlpha = 1;
}

/** Sun and moon pass the window while the clock is left to run for a day. */
function drawDay(ctx, s, g) {
  if (!s._day) return;
  const q = clamp(s._day.t / DAY_SHOW, 0, 1);
  const { x, y, r } = g.win;
  const night = Math.sin(Math.PI * clamp((q - 0.2) / 0.6, 0, 1));
  ctx.fillStyle = `rgba(16,22,60,${0.42 * night})`; ctx.fillRect(0, g.headH, g.w, g.benchY - g.headH);
  ctx.save(); ctx.beginPath(); ctx.arc(x, y, r, 0, TAU); ctx.clip();
  ctx.fillStyle = `rgba(12,18,56,${0.75 * night})`; ctx.fillRect(x - r, y - r, 2 * r, 2 * r);
  const a = q * TAU - Math.PI / 2, u = r * 0.72;
  ctx.fillStyle = "#ffd75e"; oval(ctx, x + u * Math.cos(a), y + u * Math.sin(a) + r * 0.3, r * 0.16);
  ctx.fillStyle = "#eef1ff"; oval(ctx, x - u * Math.cos(a), y - u * Math.sin(a) + r * 0.3, r * 0.13);
  ctx.restore();
}

const FOOT = {
  clock: ["Coi quả lắc như con lắc đơn, lấy g = 9,8 m/s². Đồng hồ vẽ không theo tỉ lệ; một ngày được tua nhanh.", "Coi như con lắc đơn, g = 9,8 m/s². Hình không theo tỉ lệ, 1 ngày tua nhanh"],
  free: ["Nhịp lắc đúng thời gian thật; dây và góc đúng tỉ lệ, quả nặng thì không. l đo từ chỗ treo tới tâm quả nặng.", "Nhịp thật; dây và góc đúng tỉ lệ, quả nặng thì không. l tính tới tâm quả"],
  planet: ["Nhịp lắc đúng thời gian thật; dây và góc đúng tỉ lệ, quả nặng thì không. Không có lực cản. Cảnh ngoài cửa sổ chỉ minh họa.", "Nhịp thật; dây và góc đúng tỉ lệ, quả nặng thì không. Không có lực cản"],
  thread: ["Nhịp lắc đúng thời gian thật; dây và góc đúng tỉ lệ. Lấy g = 9,8 m/s², không có lực cản. Nan quạt càng dài, lực căng càng lớn.", "Nhịp thật; dây, góc đúng tỉ lệ. g = 9,8 m/s², không có lực cản"],
};
const FOOT_BASE = ["Nhịp lắc đúng thời gian thật; dây và góc đúng tỉ lệ, quả nặng thì không. l đo từ chỗ treo tới tâm quả nặng. Lấy g = 9,8 m/s², không có lực cản.", "Nhịp thật; dây, góc đúng tỉ lệ, quả nặng thì không. g = 9,8 m/s², không lực cản"];

// ---------- hit test ----------
function bobHit(s, g, p) {
  if (s.job === "clock" || s._run?.broken) return s._run?.broken && Math.hypot(p.x - (s._look?.x ?? -99), p.y - (s._look?.y ?? -99)) < g.r + 18 ? 0 : -1;
  let best = -1, dist = g.r + (g.small ? 15 : 14) + (s.running ? 8 : 0);
  rig(s).forEach((q, i) => { const at = bobAt(g, i, q.length, s._th[i]); const d = Math.hypot(p.x - at.x, p.y - at.y); if (d <= dist) { dist = d; best = i; } });
  return best;
}
const slideHit = (s, g, p) => rulers(s, g).find(q => Math.abs(p.x - q.x) < (g.small ? 24 : 32) && Math.abs(p.y - q.y) < (g.small ? 21 : 24));
const nutHit = (s, g, p) => s.job === "clock" && Math.abs(p.x - g.loupe.x) < g.loupe.r * 0.5 && Math.abs(p.y - (g.loupe.y - s.nut * g.loupe.mm)) < Math.max(22, g.loupe.r * 0.22);

const only = (...jobs) => s => jobs.includes(s.job);
const guessPicker = id => ({
  type: "select", key: "guess", label: `Em đoán (việc ${JOBS[id].n})`, visible: only(id), disabled: s => !!s._judged || (id === "planet" ? !s.running && s.guess === "none" : !!s._tape),
  options: [{ value: "none", label: "(chưa đoán)" }, ...LETTERS.map((value, i) => ({ value, label: JOBS[id].options[i] }))],
  onChange: s => { const v = s.guess; wake(s); s.guess = "none"; guessed(s, v); },
});
const setting = (key, more) => ({ visible: s => JOBS[s.job].open.includes(key) && (key !== "lenB" && key !== "angleB" && key !== "massB" || s.job !== "free" || s.two), disabled: s => locked(s) || !!s._day, onChange: s => { wake(s); changed(s, key); }, key, ...more });
const angleSlider = (key, label, jobs) => setting(key, {
  type: "slider", label, ...ANGLE, unit: "°", digits: 0, visible: s => jobs.includes(s.job) && (key !== "angleB" || s.job !== "free" || s.two),
  onChange: s => { wake(s); s[key] = snap(s[key], angleRange(s, key)); changed(s, key); },
});
const lengthSlider = (key, label, jobs) => setting(key, {
  type: "slider", label, ...LENGTH, unit: "m", visible: s => jobs.includes(s.job) && (key !== "lenB" || s.job !== "free" || s.two), format: v => `${fx(v)} m`,
  onChange: s => { wake(s); s[key] = snap(s[key], lengthRange(s)); changed(s, key); },
});
/** The formula's value is shown only once the learner has measured or finished. */
const revealed = s => (s.job === "free" || s.job === "mass" || s.job === "amp" || s.job === "length" ? !!s._tape?.done : s._met) && s.job !== "clock" && s.job !== "thread";

mount({
  slug: "con-lac",
  version: "1.0.0",
  title: "Con lắc đơn",
  hint: "Trong xưởng đồng hồ của bác Tắc Kè: đoán trước, kéo quả nặng sang bên, thả tay rồi đếm. Điều gì quyết định con lắc lắc nhanh hay chậm?",
  initialState,
  sanitize,
  transport: false,
  step(s, dt, api) {
    wake(s);
    s._clock += dt;
    s._stamp = performance.now();
    const ease = 1 - Math.exp(-11 * dt);
    if (s.running && s._run) {
      const first = stepRun(s._run, dt);
      const { bodies, broken } = s._run;
      s._th = bodies.map(b => b.angle);
      if (broken && !broken.landed && broken.y < -(s._floor ?? 9)) broken.landed = true;
      if (!s._tape.done) {
        s._tape.t = s._run.time;
        if (s._run.need && s._run.time >= s._inkAt) { s._inkAt = s._run.time + 0.02; bodies.forEach((b, i) => s._tape.ink[i].push([s._run.time, b.angle])); }
      }
      if (first) { if (broken) s._snapAt = s._clock; finishRun(s, api); }
    } else {
      const want = targets(s);
      if (s._th.length !== want.length) s._th = want.map((a, i) => s._th[i] ?? a);
      const d = s._drag?.kind === "bob" && s._drag.moved ? s._drag : null;
      s._th = s._th.map((a, i) => {
        if (d && (i === d.i || s.job === "mass" || s.job === "length")) return d.angle;
        return a + (want[i] - a) * ease;
      });
    }
    if (s.job === "clock") {
      step(s._pend, dt);
      s._nutView = (s._nutView ?? s.nut) + (s.nut - (s._nutView ?? s.nut)) * (1 - Math.exp(-18 * dt));
      if (s._day && (s._day.t += dt) >= DAY_SHOW) dayOver(s, api);
    }
    s._shutter += ((s.job === "planet" && !s.planetSolved ? 0 : 1) - s._shutter) * (1 - Math.exp(-4 * dt));
    if (s._Swant && s._drag?.kind !== "slide") s._S += (s._Swant - s._S) * ease;
    if (s._pulse > 0) s._pulse -= dt;
    if (s._party && (s._party.t += dt) > 2.8) s._party = null;
  },
  controls: [
    { type: "select", key: "job", label: "Việc đang làm", options: [...JOB_IDS, "free"].map(value => ({ value, label: `${JOBS[value].n ? `${JOBS[value].n}. ` : ""}${JOBS[value].title}` })), onChange: s => { wake(s); pickJob(s, s.job); } },
    ...JOB_IDS.map(guessPicker),
    { type: "button", label: "Thả ra", primary: true, visible: s => s.job !== "clock" && !s.running, disabled: locked, action: (s, api) => letGo(s, api) },
    { type: "select", key: "count", label: "Bấm giờ cho", visible: only(...TIMED), disabled: s => !!s._watch || asking(s), options: COUNTS.map(value => ({ value, label: `${value} dao động toàn phần` })) },
    { type: "button", label: "Bấm giờ: bắt đầu / dừng", primary: true, visible: s => TIMED.includes(s.job) && s.running, disabled: asking, action: (s, api) => press(s, api) },
    { type: "button", label: "Giữ lại", visible: s => s.running, action: s => hold(s) },
    setting("nut", { type: "slider", label: "Vặn ốc (+ là nâng quả lắc)", ...NUT, digits: 1, visible: only("clock"), format: v => `${v > 0 ? "+" : ""}${fx(v, 1)} mm` }),
    { type: "button", label: "Chờ 1 ngày rồi so giờ chuẩn", primary: true, visible: only("clock"), disabled: s => locked(s) || !!s._day, action: (s, api) => waitDay(s, api) },
    ...Object.entries(WORLDS).map(([id, o]) => ({ type: "button", label: `Đây là ${o.name} (g = ${fmt(o.g)} m/s²)`, visible: s => s.job === "planet" && !s.planetSolved && !!gEstimate(s), action: (s, api) => namePlanet(s, api, id) })),
    { type: "button", label: "Bay tới nơi khác", visible: s => s.job === "planet" && s.planetSolved, action: (s, api) => another(s, api) },
    { type: "button", label: "Lấy đồng hồ khác", visible: s => s.job === "clock" && !!s._met, action: (s, api) => another(s, api) },
    { type: "button", label: "Sang việc tiếp theo", visible: s => !!s._met && !!nextJob(s), action: (s, api) => { pickJob(s, nextJob(s)); api.emit("param", { key: "job", value: s.job }, "param"); } },
    { type: "heading", label: "Tùy chỉnh", visible: s => s.job !== "clock" },
    setting("world", { type: "select", label: "Đặt xưởng ở", options: Object.entries(WORLDS).sort((a, b) => (b[0] === "earth") - (a[0] === "earth")).map(([value, o]) => ({ value, label: `${o.name} (g = ${fmt(o.g)} m/s²)` })) }),
    setting("two", { type: "checkbox", label: "Treo hai con lắc để so" }),
    lengthSlider("lenA", "Chiều dài dây treo", TIMED),
    lengthSlider("lenA", "Chiều dài dây treo A", ["free"]),
    lengthSlider("lenB", "Chiều dài dây treo B", ["length", "free"]),
    angleSlider("angleA", "Góc thả", ["mass", "length", "timing", "planet", "thread"]),
    angleSlider("angleA", "Góc thả A", ["free"]),
    angleSlider("angleB", "Góc thả B", ["amp", "free"]),
    setting("massA", { type: "select", label: "Khối lượng quả A", options: MASSES.map(value => ({ value, label: grams(value) })) }),
    setting("massB", { type: "select", label: "Khối lượng quả B", options: MASSES.map(value => ({ value, label: grams(value) })) }),
    setting("air", { type: "checkbox", label: "Có lực cản của không khí (ở Trái Đất)", disabled: s => !canChange(s, "air") }),
    { type: "checkbox", key: "energy", label: "Hiện động năng, thế năng, cơ năng", visible: s => s.job !== "clock" },
  ],
  readouts: [
    { label: "Gia tốc trọng trường g", value: s => (s.job === "planet" && !s.planetSolved ? "?" : `${fmt(gravityOf(s))} m/s²`) },
    { label: "Chu kì em đo được", value: s => {
      if (TIMED.includes(s.job)) { const m = bestTiming(s); return m ? `${periodText(m)} s` : "?"; }
      const run = s._tape?.run;
      if (!s._tape?.done || s.job === "thread") return "?";
      return run.bodies.map((b, i) => `${run.bodies.length > 1 ? `${b.id}: ` : ""}${fx(meanPeriod(run, i))} s`).join(" · ");
    } },
    { label: "Công thức T = 2π√(l/g)", value: s => (revealed(s) ? rig(s).map((b, i, all) => `${all.length > 1 ? `${b.id}: ` : ""}${fx(smallAnglePeriod(b))} s`).join(" · ") : "?") },
  ],
  pointer: {
    down(p, s, api, view) {
      wake(s);
      const g = geo(view, s);
      const b = buttons(s, g).find(q => inButton(q, p, q.r ? (g.small ? 2 : 4) : 2));
      if (b) { s._press = b.id; pressButton(s, api, b); return true; }
      if (s._day) return false;
      if (nutHit(s, g, p)) {
        if (locked(s)) { mustGuess(s); return true; }
        s._drag = { kind: "nut", y: p.y, from: s.nut };
        return true;
      }
      const i = bobHit(s, g, p);
      const slide = slideHit(s, g, p);
      if (slide && (i < 0 || Math.abs(p.x - slide.x) < g.r)) {
        if (locked(s)) { mustGuess(s); return true; }
        s._drag = { kind: "slide", key: slide.key, from: s[slide.key], off: p.y - slide.y };
        return true;
      }
      if (i < 0) return false;
      if (s.job === "amp" && i === 0) {
        // the bobs may touch: a drag that starts on A is meant for B unless B is well apart
        const q = bobAt(g, 1, s.lenA, s._th[1]);
        if (Math.hypot(p.x - q.x, p.y - q.y) > g.r * 1.6 && !locked(s)) { tell(s, "A là con lắc chuẩn, lúc nào cũng thả ở 10°. Kéo quả B nhé."); return true; }
      }
      const which = s.job === "amp" ? 1 : i;
      const ran = s.running;
      if (ran || s._run) { hold(s); s._tape = null; api.sync(); }
      const at = bobAt(g, which, rig(s)[which].length, s._th[which]);
      s._drag = { kind: "bob", i: which, x: p.x, y: p.y, ox: at.x - p.x, oy: at.y - p.y, angle: s._th[which], moved: ran, ran };
      return true;
    },
    move(p, s, api, view) {
      const d = s._drag;
      if (!d) return;
      const g = geo(view, s);
      if (d.kind === "nut") { s.nut = snap(d.from - (p.y - d.y) / g.loupe.mm, NUT); if (s.nut !== d.last) { d.last = s.nut; changed(s, "nut"); api.sync(); } return; }
      if (d.kind === "slide") {
        const v = snap((p.y - d.off - g.pivotY) / g.S, lengthRange(s));
        if (v !== s[d.key]) { s[d.key] = v; changed(s, d.key); api.sync(); }
        return;
      }
      if (!d.moved && Math.hypot(p.x - d.x, p.y - d.y) < 5) return;
      d.moved = true;
      const keep = Math.max(0, 1 - Math.hypot(p.x - d.x, p.y - d.y) / 40); // the grip slides to the middle of the bob
      const max = JOBS[s.job].maxAngle * DEG;
      const dx = p.x + d.ox * keep - g.px[d.i], dy = p.y + d.oy * keep - g.pivotY;
      d.raw = Math.atan2(dx, Math.max(dy, dy < 0 ? 0 : 1e-3));
      d.angle = clamp(d.raw, -max, max);
      if (locked(s)) return;
      const key = s.job === "amp" || (s.job === "free" && d.i) ? "angleB" : "angleA";
      const to = snap(Math.abs(d.angle) / DEG, angleRange(s, key));
      if (Math.abs(d.angle) > 0.02) s.side = d.angle < 0 ? -1 : 1;
      if (to !== s[key]) { s[key] = to; api.sync(); }
      if (TIMED.includes(s.job)) { if (d.was !== undefined && d.was !== s[key]) changed(s, key); d.was = s[key]; }
      s._dragged = true;
    },
    up(p, s, api) {
      s._press = "";
      const d = s._drag;
      s._drag = null;
      if (!d) return;
      if (d.kind === "nut") { if (s.nut !== d.from) api.emit("param", { key: "nut", value: s.nut }, "param"); return; }
      if (d.kind === "slide") { if (s[d.key] !== d.from) api.emit("param", { key: d.key, value: s[d.key] }, "param"); return; }
      if (!d.moved || d.raw === undefined) {
        if (d.ran) return; // a tap on a moving bob only catches it
        if (s.job === "mass" || s.job === "free") return nextMass(s, api, d.i);
        return locked(s) ? mustGuess(s) : tell(s, "Giữ quả nặng, kéo nó sang bên rồi thả tay.");
      }
      if (locked(s)) return mustGuess(s);
      const min = angleRange(s, s.job === "amp" ? "angleB" : "angleA").min;
      if (Math.abs(d.angle) < (min - 1.5) * DEG) return tell(s, `Kéo ra xa hơn một chút, ít nhất ${min}°, rồi thả.`);
      letGo(s, api);
    },
    hover(p, s, api, view) {
      if (!s._ready) return;
      const g = geo(view, s);
      const b = buttons(s, g).find(q => inButton(q, p, 2));
      s._hover = b?.id ?? "";
      const grab = !b && (nutHit(s, g, p) || slideHit(s, g, p) || bobHit(s, g, p) >= 0);
      document.querySelector("canvas").style.cursor = b ? "pointer" : grab ? "grab" : "default";
    },
  },
  draw(ctx, s, view) {
    wake(s);
    if (s.job === "free") { s._Swant = freeScale(view, s); s._S = s._S || s._Swant; } else s._S = s._Swant = 0;
    const g = geo(view, s);
    s._floor = (g.benchY - g.r - g.pivotY) / g.S;
    const list = buttons(s, g);
    drawRoom(ctx, g, s);
    drawShutter(ctx, g, s._shutter, g.small);
    drawFrame(ctx, g);
    drawDay(ctx, s, g);
    drawBeam(ctx, s, g);
    if (s.job === "clock") {
      s._nutView ??= s.nut;
      drawClock(ctx, s, g);
      drawNoon(ctx, s, g);
      drawLoupe(ctx, s, g);
      for (const b of list.filter(q => q.kind === "turn")) {
        ctx.fillStyle = "rgba(40,30,20,.3)"; oval(ctx, b.x + 1, b.y + 2, b.r); ctx.fillStyle = s._hover === b.id ? "#ffeab0" : "#fff3d0"; oval(ctx, b.x, b.y, b.r); ctx.strokeStyle = "#6e4c10"; ctx.lineWidth = 1.6; ctx.stroke();
        const z = b.r * 0.5; ctx.fillStyle = "#5a3c08"; ctx.beginPath(); ctx.moveTo(b.x - z, b.y + b.dir * z * 0.5); ctx.lineTo(b.x + z, b.y + b.dir * z * 0.5); ctx.lineTo(b.x, b.y - b.dir * z * 0.8); ctx.fill();
      }
    } else {
      drawProtractor(ctx, s, g);
      drawRulers(ctx, s, g);
      drawEnergy(ctx, s, g);
      drawPendulums(ctx, s, g);
      drawHooks(ctx, s, g);
    }
    if (s.job === "clock") drawTests(ctx, s, g);
    else if (s.job === "thread") drawForce(ctx, s, g);
    else if (TIMED.includes(s.job)) drawCard(ctx, s, g, list);
    else drawTape(ctx, s, g);
    drawMain(ctx, s, g, list.find(b => b.kind === "main"));
    drawParty(ctx, s, g);
    drawHeader(ctx, s, g, list);
    // what is assumed and what is only a drawing
    const [long, brief] = s.air ? ["Nhịp lắc đúng thời gian thật; dây và góc đúng tỉ lệ, quả nặng thì không. Lực cản tính cho quả cầu đường kính 8 cm trong không khí như ở Trái Đất.", "Nhịp thật. Lực cản tính cho quả cầu 8 cm trong không khí ở Trái Đất"] : FOOT[s.job] ?? FOOT_BASE;
    const text = g.small ? brief : long;
    ctx.fillStyle = "rgba(255,250,238,.92)"; ctx.fillRect(0, g.h - g.foot, g.w, g.foot);
    txt(ctx, text, g.w / 2, g.h - g.foot / 2 + 0.5, { size: fitSize(ctx, text, g.w - 10, g.small ? 9 : 11.5, 6.5, 500), align: "center", weight: 500, color: "#4a4238" });
  },
});
