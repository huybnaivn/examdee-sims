import { mount, fmt, clamp } from "../../kit/v1/kit.js";
import {
  WORLDS, OBJECTS, SHELF, JOBS, JOB_IDS, LIFT, FLAG, CART, CARTSPEED, TUBE, STROKES, SHAFT, BELL, BELL_KEYS, ROPE, JUMP, CANOPY,
  INTERVALS, RANGES, WELLS, G, SOUND, RHO, initialState, sanitize, startJob, partOf, locked, canChange, choose, hang, place, env, snap,
  airLeft, airText, watch, tryRope, depthOf, FALLING_SPEED, newRun, stepRun, openChute, pace, paceText, cartAt, missText, rhythm, compare,
  motion, strobe, fall, fallTime, outcome, settles, fx, nice, massText,
} from "./model.js";

const FONT = 'system-ui, -apple-system, "Segoe UI", Roboto, sans-serif';
const TAU = Math.PI * 2;
const INK = "#17303a", CREAM = "#fdf6e3", CORAL = "#d9482b", BRASS = "#e3aa3f", CHALK = "#eef5ef";
const LANE = ["#ffb84d", "#6cc5ff"]; // the two things that fall, wherever they are written about
const easeOut = t => 1 - (1 - t) ** 3;
const rnd = (a, b) => { const v = Math.sin(a * 12.9898 + b * 78.233) * 43758.5453; return v - Math.floor(v); };
const near = (now, want, dt, rate) => now + (want - now) * (1 - Math.exp(-rate * dt));

// ---------- layout ----------
const SCENE = { race: "tower", free: "tower", pump: "tower", bells: "tower", well: "well", cart: "cart", chute: "chute" };
const LIFTED = ["race", "free"]; // jobs where the platform can be hoisted

function geo(view, s) {
  const { w, h } = view;
  const small = w < 560 || h < 470;
  const foot = small ? 14 : 24, strip = small ? 54 : 102, head = small ? 92 : 138;
  const g = { w, h, small, foot, strip, head, top: head, bottom: h - foot - strip, scene: SCENE[s.job], pad: small ? 6 : 16 };
  g.stripY = g.bottom;
  const H = env(s).height;
  if (g.scene === "tower") {
    g.land = LIFTED.includes(s.job) ? (small ? 54 : 172) : small ? 0 : 172; // the view of the town, with the whole tower in it
    g.wall = small ? 8 : 20;
    const bw = small ? 118 : 244;
    g.board = { x: w - g.wall - bw - (small ? 2 : 14), y: g.top + (small ? 6 : 16), w: bw };
    g.left = g.land + g.wall + (small ? 30 : 50); // the ruler lives left of this
    g.right = g.board.x - (small ? 34 : 78); // and the rope right of that
    const mid = (g.left + g.right) / 2, step = (g.right - g.left) / 4;
    g.lanes = s.job === "bells" ? [mid] : [mid - step, mid + step];
    g.platform = g.top + (small ? 52 : 116);
    g.floor = g.bottom - (small ? 13 : 26);
    g.S = (g.floor - g.platform) / (s._H ?? H);
    g.rope = { x: g.board.x - (small ? 19 : 42), y: g.platform + (small ? 32 : 62), r: small ? 15 : 21, travel: small ? 20 : 34 };
    g.tower = { x: g.land / 2 + (small ? -3 : 6), base: g.bottom - (small ? 16 : 34), top: g.top + (small ? 34 : 70), half: small ? 11 : 24 };
    g.liftX = g.tower.x + g.tower.half + (small ? 4 : 10);
    g.liftY = v => g.tower.base + ((g.tower.top - g.tower.base) * v) / LIFT.max;
    if (s.job === "pump") {
      const y = g.board.y + (small ? 104 : 196);
      g.pump = { x: g.board.x + bw * 0.62, y, h: g.floor - y, travel: small ? 32 : 84, w: small ? 30 : 52 };
    }
  } else if (g.scene === "well") {
    g.ground = g.top + (small ? 62 : 150);
    g.S = (g.bottom - (small ? 10 : 22) - g.ground) / (s.part ? 41 : 25);
    g.half = small ? 19 : 42;
    g.x = w * (small ? 0.4 : 0.42);
    g.rulerX = g.x + g.half + (small ? 16 : 34);
  } else if (g.scene === "cart") {
    g.ground = g.bottom - (small ? 34 : 64);
    g.S = Math.min((g.ground - g.top - (small ? 42 : 100)) / RANGES.window.max, (w * 0.6) / (CART.start + 1));
    g.x = small ? w * 0.68 : w * 0.66; // where the melon comes down
  } else {
    g.alti = { x: small ? 26 : 62, top: g.top + (small ? 16 : 36), base: g.bottom - (small ? 10 : 26) };
    g.altiY = v => g.alti.base + ((g.alti.top - g.alti.base) * v) / JUMP.height;
    const bw = small ? 122 : 272;
    g.board = { x: w - bw - (small ? 5 : 18), y: g.top + (small ? 6 : 16), w: bw };
    g.cat = { x: (g.alti.x + (small ? 26 : 60) + g.board.x) / 2, y: g.top + (g.bottom - g.top) * 0.56 };
    g.S = small ? 3 : 6.5; // px per metre around the cat
  }
  return g;
}

// ---------- what can be pressed ----------
const question = s => partOf(s);
const nextStop = s => {
  if (JOBS[s.job].parts[s.part + 1]) return [s.job, s.part + 1];
  const id = JOB_IDS[JOB_IDS.indexOf(s.job) + 1];
  return s.job === "free" ? null : [id ?? "free", 0];
};
const falling = s => !!s._run && !s._run.done;

function mainButton(s) {
  if (s.job === "well") return s.timed ? { id: "bucket", text: "Thả gàu", off: falling(s) || !!s._bucket } : { id: "main", text: "Thả đá", off: falling(s) };
  if (s.job === "cart") return { id: "main", text: "Cho xe chạy", off: falling(s) };
  if (s.job === "chute") return falling(s) ? { id: "chute", text: "BUNG DÙ", off: s._run.jump.openAt !== null, hot: true } : { id: "main", text: "Nhảy!" };
  return null;
}

function buttons(s, g) {
  const out = [];
  const r = g.small ? 10 : 15;
  const ids = [...JOB_IDS, "free"];
  ids.forEach((id, i) => out.push({ id: `job-${id}`, job: id, n: JOBS[id].n, x: g.w - g.pad - r - (ids.length - 1 - i) * (r * 2 + (g.small ? 3 : 8)), y: g.small ? 14 : 27, r }));
  if (locked(s)) {
    const gap = g.small ? 5 : 12;
    const w = Math.min(g.small ? 130 : 270, (g.w - g.pad * 2 - gap * 2) / 3);
    const h = g.small ? 29 : 40;
    question(s).options.forEach((text, i) => out.push({ id: `guess-${"abc"[i]}`, guess: "abc"[i], text, x: g.w / 2 + (i - 1) * (w + gap) - w / 2, y: g.head - h - (g.small ? 5 : 11), w, h }));
  }
  if (s._passed && nextStop(s)) {
    const w = g.small ? 86 : 150, h = g.small ? 24 : 36;
    out.push({ id: "next", text: nextStop(s)[1] ? "Câu tiếp ▸" : nextStop(s)[0] === "free" ? "Tháp tự do ▸" : "Việc tiếp ▸", x: g.w - g.pad - w, y: g.head - h - (g.small ? 5 : 11), w, h });
  }
  const m = mainButton(s);
  if (m) out.push({ ...m, main: true, x: g.pad, y: g.stripY + (g.small ? 8 : 18), w: g.small ? 100 : 190, h: g.strip - (g.small ? 16 : 36) });
  if (s.job === "bells") out.push({ id: "sound", x: g.board.x + g.board.w - (g.small ? 15 : 24), y: g.board.y + (g.small ? 15 : 24), r: g.small ? 11 : 15 });
  if (s.job === "free") out.push({ id: "graph", text: s.graph === "v" ? "v – t" : "h – t", x: g.board.x + g.board.w - (g.small ? 46 : 74), y: g.board.y + (g.small ? 57 : 146), w: g.small ? 42 : 66, h: g.small ? 19 : 28 });
  if (s.job === "free") {
    const h = g.small ? 23 : 34, y = g.head - h - (g.small ? 5 : 11), w1 = g.small ? 92 : 156, w2 = g.small ? 118 : 200;
    const here = s.place === "earth";
    out.push({ id: "place", text: `${WORLDS[s.place].name} ▸`, off: falling(s), x: g.w - g.pad - w1, y, w: w1, h });
    out.push({ id: "air", text: !here ? "Ống chân không" : s.air ? "Có không khí" : "Không có không khí", off: !here || falling(s), x: g.w - g.pad - w1 - w2 - (g.small ? 5 : 10), y, w: w2, h });
  }
  if (s.job === "pump" && s.strokes > 0) out.push({ id: "valve", text: "Mở van", x: g.board.x, y: g.floor - (g.small ? 25 : 38), w: g.small ? 48 : 88, h: g.small ? 24 : 34 });
  return out;
}
const inButton = (b, p, pad) => (b.r ? Math.hypot(p.x - b.x, p.y - b.y) <= b.r + pad : p.x >= b.x - pad && p.x <= b.x + b.w + pad && p.y >= b.y - pad && p.y <= b.y + b.h + pad);
const shelfSlot = (g, i) => { const cw = (g.w - g.pad * 2) / SHELF.length; return { x: g.pad + cw * i, y: g.stripY, w: cw, h: g.strip, cx: g.pad + cw * (i + 0.5) }; };
const canopyKnob = (s, g) => {
  const x0 = g.pad + (g.small ? 116 : 226), x1 = g.w - g.pad - (g.small ? 16 : 36);
  return { x0, x1, y: g.stripY + g.strip * 0.62, x: x0 + ((x1 - x0) * (s.canopy - CANOPY.min)) / (CANOPY.max - CANOPY.min) };
};

// ---------- what the learner does ----------
function wake(s) {
  if (s._ready) return;
  s._ready = true;
  s._clock = 0;
  s._seen = {};
  s._won = {};
  s._tries = {};
  s._look = { x: 0, y: 1 };
  s._H = env(s).height;
  s._open = 0; // how far the trapdoors have swung
  s._pull = 0; // how far the rope is drawn
  s._handle = 0; // how far the pump handle is up
  s._ring = [];
}
const tell = (s, text, tone = "info") => { s._msg = text; s._tone = tone; };
const mustGuess = s => { tell(s, ""); s._nudge = 1; };

/** Whatever was seen no longer belongs to what is on the stage now. */
function stale(s) {
  s._run = null;
  s._met = false;
  s._msg = "";
  s._verdict = "";
  s._open = 0;
  s._bucket = null;
  s._ring = [];
  s._party = null;
}

function pickJob(s, id, part = 0) {
  wake(s);
  startJob(s, id, part);
  stale(s);
  s._ran = false;
  s._tries = {};
  s._H = env(s).height;
  s._answered = s._passed = false;
}

function guessed(s, letter) {
  choose(s, letter);
  stale(s);
  s._ran = false;
  s._answered = s._passed = false;
}

/** The learner changed the set-up. */
function changed(s) {
  wake(s);
  stale(s);
}

function start(s, api) {
  wake(s);
  if (locked(s)) return mustGuess(s);
  if (falling(s) && !(s._run.times && s._run.t > Math.min(...s._run.times))) return;
  stale(s);
  if (s.job === "well") s.timed = false;
  s._run = newRun(s);
  s._ran = true;
  s._H = env(s).height;
  const e = env(s);
  api.sync();
  api.emit("release", { height: s.job === "chute" ? JUMP.height : s.job === "well" ? 0 : e.height, gravity: e.g, air: e.rho / RHO, objects: s._run.ids?.length ?? 1 }, "action");
}

function settle(s, api, result, decides) {
  s._tone = result.met ? "good" : "info";
  s._msg = result.text;
  if (decides && s.job !== "free" && !s._answered) {
    s._answered = true;
    const right = s.guess === question(s).right;
    s._verdict = right ? "right" : "wrong";
    const key = `${s.job}${s.part}`;
    if (right && !s._seen[key]) {
      s._seen[key] = true;
      api.emit("prediction-correct", { mission: JOBS[s.job].n, part: s.part + 1 }, "goal");
    }
  }
  if (!result.met) return;
  s._met = s._passed = true; // passed: stays true while the learner plays on with the same question
  s._party = { t: 0 };
  if (s.part < JOBS[s.job].parts.length - 1 || s._won[s.job]) return;
  s._won[s.job] = true;
  api.emit("mission-done", { mission: JOBS[s.job].n }, "goal");
}

function happen(s, api, e) {
  const run = s._run;
  if (e.kind === "landed") {
    thud(s, e.i);
    const T = run.times[e.i];
    api.emit("landed", { object: e.i + 1, time: T, speed: motion(run.env, run.ids[e.i], T).v, height: run.env.height, gravity: run.env.g }, "result");
  }
  if (e.kind === "ring") { s._ring[e.i] = s._clock; ding(s, e.i); }
  if (e.kind === "heard") { plop(s); s.timed = true; s._boom = s._clock; api.emit("splash-heard", { time: watch(run.env.height) }, "result"); }
  if (e.kind === "touchdown") thud(s);
  if (e.kind === "touchdown") api.emit("touchdown", { time: e.t, speed: run.jump.landing.v, canopy: run.jump.canopy, opened: run.jump.openAt ?? -1 }, "result");
  if (e.kind === "melon") { thud(s); s._splat = s._clock; }
}

function finish(s, api) {
  const run = s._run;
  const result = outcome(s, run);
  if (s.job === "pump") s._tries[s.strokes] = compare(run);
  if (s.job === "bells") {
    const r = rhythm(s, run);
    api.emit("bells-rung", { beat1: r.beats[0], beat2: r.beats[1], beat3: r.beats[2], beat4: r.beats[3] }, "result");
  }
  if (s.job === "cart") api.emit("cart-tested", { flag: run.flag, time: run.T, offset: run.flag - run.speed * run.T, hit: result.met ? 1 : 0 }, "result");
  if (s.job === "well") { s._tone = "info"; s._msg = result.text; } else settle(s, api, result, settles(s, run, result));
  api.sync();
}

function dropBucket(s, api) {
  if (locked(s)) return mustGuess(s);
  if (!s.timed || s._bucket) return;
  s._met = false;
  s._bucket = { t: 0, to: s.rope, done: false };
  api.sync();
}

function bucketDown(s, api) {
  const r = tryRope(s);
  s._bucket.done = true;
  s._bucket.met = r.met;
  s._bucket.sunk = !r.met && r.diff > 0;
  api.emit("rope-tested", { rope: s.rope, error: r.diff, ok: r.met ? 1 : 0 }, "result");
  settle(s, api, r, r.met);
  api.sync();
}

function pullCord(s, api) {
  if (!falling(s) || !s._run.jump) return;
  const at = s._run.jump.at(s._run.t);
  if (!openChute(s._run)) return;
  api.sync();
  api.emit("chute-opened", { altitude: at.h, speed: at.v, time: s._run.t }, "action");
}

function pumpStroke(s, api) {
  if (locked(s)) return mustGuess(s);
  if (falling(s) || s.strokes >= STROKES) return;
  s.strokes += 1;
  changed(s);
  s._puff = 1;
  api.sync();
  api.emit("pumped", { strokes: s.strokes, left: 100 * airLeft(s.strokes) }, "action");
}

function openValve(s, api) {
  if (locked(s)) return mustGuess(s);
  if (falling(s)) return;
  s.strokes = 0;
  changed(s);
  api.sync();
  api.emit("pumped", { strokes: 0, left: 100 }, "action");
}

function put(s, api, slot, id) {
  if (locked(s)) return mustGuess(s);
  if (!place(s, slot, id)) return;
  changed(s);
  s._bump = { slot, t: 0 };
  api.sync();
  api.emit("object-placed", { slot, object: SHELF.indexOf(id) + 1 }, "action");
}

function report(s, api, key) { api.sync(); api.emit("param", { key, value: s[key] }, "param"); }

function press(s, api, b) {
  if (b.job) { pickJob(s, b.job); return report(s, api, "job"); }
  if (b.guess) { guessed(s, b.guess); return report(s, api, "guess"); }
  if (b.id === "next") { pickJob(s, ...nextStop(s)); return report(s, api, "job"); }
  if (b.id === "sound") { s.sound = !s.sound; if (s.sound) ding(s, 0); return report(s, api, "sound"); }
  if (b.id === "graph") { s.graph = s.graph === "v" ? "h" : "v"; return report(s, api, "graph"); }
  if (b.id === "valve") return openValve(s, api);
  if (b.off) return;
  if (b.id === "place") { const ids = Object.keys(WORLDS); s.place = ids[(ids.indexOf(s.place) + 1) % ids.length]; changed(s); return report(s, api, "place"); }
  if (b.id === "air") { s.air = !s.air; changed(s); return report(s, api, "air"); }
  if (b.id === "main") return start(s, api);
  if (b.id === "bucket") return dropBucket(s, api);
  if (b.id === "chute") return pullCord(s, api);
}

let audio = null;
/** One short tone gliding from f0 to f1 (Hz) and dying away within `long` seconds. */
function tone(f0, f1, loud, long) {
  const Ctx = window.AudioContext || window.webkitAudioContext;
  if (!Ctx) return;
  audio ??= new Ctx();
  audio.resume?.();
  const now = audio.currentTime, osc = audio.createOscillator(), gain = audio.createGain();
  osc.frequency.setValueAtTime(f0, now);
  osc.frequency.exponentialRampToValueAtTime(f1, now + long * 0.6);
  gain.gain.setValueAtTime(loud, now);
  gain.gain.exponentialRampToValueAtTime(0.0001, now + long);
  osc.connect(gain).connect(audio.destination);
  osc.start(now);
  osc.stop(now + long + 0.05);
}
function ding(s, i) {
  if (!s.sound) return;
  for (const [k, loud] of [[1, 0.16], [2.76, 0.05], [5.4, 0.02]]) { const f = [523, 659, 784, 1047][i] * k; tone(f, f, loud, 1.2 / k); } // a bell's overtones are not whole multiples
}
const thud = (s, i = 0) => { if (s.sound) tone(150 + i * 40, 55, 0.25, 0.2); };
const plop = s => { if (s.sound) tone(260, 760, 0.2, 0.22); };

// ---------- drawing primitives ----------
const rr = (ctx, x, y, w, h, r) => { ctx.beginPath(); ctx.roundRect(x, y, w, h, r); };
const oval = (ctx, x, y, a, b = a, rot = 0) => { ctx.beginPath(); ctx.ellipse(x, y, Math.max(0, a), Math.max(0, b), rot, 0, TAU); ctx.fill(); };
const poly = (ctx, ...p) => { ctx.beginPath(); ctx.moveTo(p[0], p[1]); for (let i = 2; i < p.length; i += 2) ctx.lineTo(p[i], p[i + 1]); ctx.closePath(); };
const line = (ctx, color, width, ...p) => {
  ctx.strokeStyle = color; ctx.lineWidth = width; ctx.lineCap = "round"; ctx.lineJoin = "round";
  ctx.beginPath(); ctx.moveTo(p[0], p[1]);
  if (p.length === 6) ctx.quadraticCurveTo(p[2], p[3], p[4], p[5]); else for (let i = 2; i < p.length; i += 2) ctx.lineTo(p[i], p[i + 1]);
  ctx.stroke();
};
const down = (ctx, y0, y1, ...colors) => { const q = ctx.createLinearGradient(0, y0, 0, y1); colors.forEach((c, i) => q.addColorStop(i / (colors.length - 1), c)); return q; };
const across = (ctx, x0, x1, ...colors) => { const q = ctx.createLinearGradient(x0, 0, x1, 0); colors.forEach((c, i) => q.addColorStop(i / (colors.length - 1), c)); return q; };
const glow = (ctx, x, y, r, color) => { const q = ctx.createRadialGradient(x, y, 0, x, y, r); q.addColorStop(0, color); q.addColorStop(1, color.replace(/[\d.]+\)$/, "0)")); ctx.fillStyle = q; ctx.fillRect(x - r, y - r, r * 2, r * 2); };
const sphere = (ctx, x, y, r, light, dark) => { const q = ctx.createRadialGradient(x - r * 0.35, y - r * 0.4, r * 0.1, x, y, r); q.addColorStop(0, light); q.addColorStop(1, dark); ctx.fillStyle = q; oval(ctx, x, y, r); };

function txt(ctx, text, x, y, { size = 13, color = INK, align = "left", weight = 600, halo } = {}) {
  ctx.font = `${weight} ${size}px ${FONT}`; ctx.textAlign = align; ctx.textBaseline = "middle";
  if (halo) { ctx.strokeStyle = halo; ctx.lineWidth = Math.max(3, size * 0.3); ctx.lineJoin = "round"; ctx.strokeText(text, x, y); }
  ctx.fillStyle = color; ctx.fillText(text, x, y);
}
const width = (ctx, text, size, weight = 600) => { ctx.font = `${weight} ${size}px ${FONT}`; return ctx.measureText(text).width; };
const fitSize = (ctx, text, maxW, size, min, weight = 600) => { while (size > min && width(ctx, text, size, weight) > maxW) size -= 0.5; return size; };
function wrap(ctx, text, w, size, weight) {
  const lines = [];
  let cur = "";
  // a number stays on one line with its unit, and a small sum stays whole
  const glued = text.replace(/(\d) (?=(m\/s²?|m|s|N|kg|g|cm|mm)([\s.,;:!?)”]|$))/g, "$1\u00a0").replace(/ : (?=\d)/g, "\u00a0:\u00a0").replace(/ ([×=≈]) /g, "\u00a0$1\u00a0");
  for (const word of glued.split(" ")) {
    const next = cur ? `${cur} ${word}` : word;
    if (cur && width(ctx, next, size, weight) > w) { lines.push(cur); cur = word; } else cur = next;
  }
  if (cur) lines.push(cur);
  return lines;
}
/** Text in a box, made smaller until it fits. Returns the height used. */
function block(ctx, text, x, y, w, h, { size, min = 9, lead = 1.27, weight = 600, color = INK, align = "left", middle = false }) {
  let lines = wrap(ctx, text, w, size, weight);
  while (size > min && lines.length * size * lead > h + 1) { size -= 0.5; lines = wrap(ctx, text, w, size, weight); }
  const used = lines.length * size * lead;
  const y0 = y + (middle ? Math.max(0, (h - used) / 2) : 0) + (size * lead) / 2;
  lines.forEach((l, i) => txt(ctx, l, align === "center" ? x + w / 2 : x, y0 + i * size * lead, { size, color, weight, align }));
  return used;
}
function tag(ctx, text, x, y, { size, color = INK, fill = "rgba(253,246,227,.95)", edge = "rgba(23,48,58,.3)", align = "center", w, h }) {
  const tw = Math.max(w ?? 0, width(ctx, text, size, 700) + size * 0.9), th = h ?? size * 1.5;
  const x0 = align === "center" ? x - tw / 2 : align === "right" ? x - tw : x;
  ctx.fillStyle = fill; rr(ctx, x0, y - th / 2, tw, th, th * 0.32); ctx.fill();
  if (edge) { ctx.strokeStyle = edge; ctx.lineWidth = 1; ctx.stroke(); }
  txt(ctx, text, x0 + tw / 2, y + 0.5, { size, color, align: "center", weight: 700 });
  return { x: x0, w: tw };
}
const pin = (ctx, x, y, k, f) => { ctx.save(); ctx.translate(x, y); ctx.scale(k, k); f(ctx); ctx.restore(); };

// Heavy pictures that do not move are painted once per size.
const still = new Map();
function picture(ctx, g, key, x, y, w, h, paint) {
  if (w < 1 || h < 1) return;
  const dpr = ctx.getTransform().a || 1;
  const id = `${Math.round(w)}x${Math.round(h)}@${dpr}`;
  let p = still.get(key);
  if (p?.id !== id) {
    const c = document.createElement("canvas");
    c.width = Math.ceil(w * dpr); c.height = Math.ceil(h * dpr);
    const q = c.getContext("2d");
    q.scale(dpr, dpr);
    paint(q, w, h);
    p = { id, c };
    still.set(key, p);
  }
  ctx.drawImage(p.c, x, y, w, h);
}

// ---------- things that fall: drawn with their lowest point at (x, y) ----------
const BIG = { steel: 13, wood: 13, pong: 13, crumple: 15, stone: 13, melon: 15 }; // drawn radius, before scaling
const TALL = { feather: 15, paper: 9 };
const tallOf = id => (BIG[id] ? BIG[id] * 2 : TALL[id]);

function drawThing(ctx, id, x, y, k, rot = 0, alpha = 1) {
  ctx.save();
  ctx.globalAlpha *= alpha;
  ctx.translate(x, y - (tallOf(id) * k) / 2);
  ctx.rotate(rot);
  ctx.scale(k, k);
  const r = BIG[id];
  if (id === "steel") {
    sphere(ctx, 0, 0, r, "#f4f8fb", "#5d7183");
    ctx.fillStyle = "rgba(30,50,66,.25)"; ctx.beginPath(); ctx.arc(0, 0, r, 0.3, 2.6); ctx.quadraticCurveTo(0, r * 0.6, r * 0.95, r * 0.3); ctx.fill();
    ctx.fillStyle = "rgba(255,255,255,.95)"; oval(ctx, -r * 0.4, -r * 0.45, r * 0.24, r * 0.15, -0.7);
  } else if (id === "wood") {
    sphere(ctx, 0, 0, r, "#f3c98b", "#a8662c");
    ctx.save(); ctx.beginPath(); ctx.arc(0, 0, r, 0, TAU); ctx.clip();
    for (const q of [4, 8, 12, 16]) { ctx.strokeStyle = "rgba(120,66,24,.45)"; ctx.lineWidth = 1.1; ctx.beginPath(); ctx.ellipse(-3, 4, q * 0.7, q, 0.5, 0, TAU); ctx.stroke(); }
    ctx.restore();
  } else if (id === "pong") {
    sphere(ctx, 0, 0, r, "#fffdf6", "#e9b45c");
    ctx.strokeStyle = "rgba(170,110,30,.5)"; ctx.lineWidth = 1; ctx.beginPath(); ctx.ellipse(0, 0, r * 0.95, r * 0.35, -0.5, 0, Math.PI); ctx.stroke();
  } else if (id === "crumple") {
    ctx.fillStyle = "#f6f2e6";
    poly(ctx, -14, -3, -10, -11, -2, -15, 8, -12, 14, -4, 12, 6, 6, 14, -5, 15, -13, 8); ctx.fill();
    ctx.fillStyle = "#cfcbbd"; poly(ctx, 12, 6, 6, 14, -5, 15, -13, 8, -4, 5, 4, 7); ctx.fill();
    ctx.fillStyle = "#e4e0d2"; poly(ctx, 8, -12, 14, -4, 12, 6, 4, 0); ctx.fill();
    line(ctx, "rgba(110,106,92,.6)", 1, -10, -11, -3, -3, 4, 0, 14, -4); line(ctx, "rgba(110,106,92,.6)", 1, -14, -3, -3, -3, -4, 5, 4, 7);
    line(ctx, "rgba(70,110,190,.5)", 1, -8, -7, -4, -8);
  } else if (id === "paper") {
    ctx.fillStyle = "#c9c4b4"; poly(ctx, -32, 1, 26, 1, 33, -3, 33, -1, 27, 4.5, -32, 4.5); ctx.fill();
    ctx.fillStyle = "#fffdf4"; poly(ctx, -32, 2, -25, -4.5, 33, -4.5, 27, 2); ctx.fill();
    for (const q of [-2.7, -0.9, 0.8]) line(ctx, "rgba(70,110,190,.5)", 0.8, -24 - q * 1.1, q, 26 - q * 1.1, q);
  } else if (id === "feather") {
    ctx.rotate(-0.12);
    ctx.fillStyle = across(ctx, -24, 26, "#dff1f7", "#7fb6cf");
    ctx.beginPath(); ctx.moveTo(-18, 3); ctx.bezierCurveTo(-8, -10, 14, -11, 28, -5); ctx.bezierCurveTo(16, 6, -4, 9, -18, 3); ctx.fill();
    for (const [a, b] of [[-6, -5], [3, -7], [12, -7]]) line(ctx, "rgba(40,90,115,.45)", 1, a, 1, a + 5, b);
    line(ctx, "#f7fbff", 1.6, -28, 6, -6, 1, 27, -5);
  } else if (id === "stone") {
    ctx.fillStyle = down(ctx, -13, 13, "#c4cbd0", "#6d7880"); poly(ctx, -13, 2, -9, -9, 1, -13, 10, -8, 13, 3, 7, 12, -6, 13); ctx.fill();
    line(ctx, "rgba(255,255,255,.5)", 1.3, -8, -7, 1, -10, 7, -6);
  } else if (id === "melon") {
    sphere(ctx, 0, 0, r, "#8fd06a", "#1f6b35");
    ctx.save(); ctx.beginPath(); ctx.arc(0, 0, r, 0, TAU); ctx.clip();
    for (const q of [-11, -5.5, 0, 5.5, 11]) { ctx.strokeStyle = "rgba(14,66,32,.75)"; ctx.lineWidth = 2; ctx.beginPath(); for (let i = -4; i <= 4; i++) ctx.lineTo(q * Math.cos(i * 0.36) + (i % 2) * 0.9, i * 4); ctx.stroke(); }
    ctx.restore();
    line(ctx, "#6a4a22", 2, 0, -r, 3, -r - 4);
  }
  ctx.restore();
}

// ---------- Miu, the calico cat: sits, origin at the bottom centre, about 100 units tall ----------
/** look = direction of the eyes; mood: calm, happy, wow. */
function drawCat(ctx, x, y, k, { look = { x: 0, y: 0 }, mood = "calm", clock = 0, reach = 0, flip = 1 } = {}) {
  ctx.save();
  ctx.translate(x, y);
  ctx.scale(k * flip, k);
  const wag = Math.sin(clock * 1.7) * 9;
  line(ctx, "#2f2d36", 10, 16, -8, 44, -2, 40 + wag, 24);
  line(ctx, "#f0933b", 10, 41 + wag * 0.8, 14, 41 + wag, 20, 40 + wag, 26);
  ctx.fillStyle = down(ctx, -62, 0, "#fffaf0", "#e8ddca"); // body
  ctx.beginPath(); ctx.moveTo(-15, -58); ctx.bezierCurveTo(-32, -34, -30, -2, -18, 0); ctx.lineTo(20, 0); ctx.bezierCurveTo(33, -4, 30, -36, 15, -58); ctx.closePath(); ctx.fill();
  ctx.save(); ctx.clip();
  ctx.fillStyle = "#f0933b"; oval(ctx, 25, -28, 14, 18, 0.3);
  ctx.fillStyle = "#2f2d36"; oval(ctx, -26, -14, 11, 15, -0.2);
  ctx.restore();
  ctx.fillStyle = "#fffaf0"; oval(ctx, -9, -3.5, 9, 5); oval(ctx, 11, -3.5, 9, 5);
  line(ctx, "rgba(120,96,70,.4)", 1.3, -11, -3, -11, 0); line(ctx, "rgba(120,96,70,.4)", 1.3, 9, -3, 9, 0);
  line(ctx, "#fffaf0", 9, 14, -44, 26, -40 + reach * 14, 32, -30 + reach * 26); // the paw on the rope
  ctx.fillStyle = "#fffaf0"; oval(ctx, 32, -29 + reach * 26, 6, 5.4);
  ctx.save();
  ctx.translate(look.x * 2.5, -72 + look.y * 3);
  for (const q of [-1, 1]) {
    ctx.fillStyle = q < 0 ? "#2f2d36" : "#f0933b"; poly(ctx, q * 25, 0, q * 23, -34, q * 5, -20); ctx.fill();
    ctx.fillStyle = "#f6b9ab"; poly(ctx, q * 20.5, -8, q * 20.5, -26, q * 10.5, -18); ctx.fill();
  }
  ctx.fillStyle = down(ctx, -24, 22, "#fffdf6", "#efe5d3"); oval(ctx, 0, 0, 27, 23.5);
  ctx.save(); ctx.beginPath(); ctx.ellipse(0, 0, 27, 23.5, 0, 0, TAU); ctx.clip();
  ctx.fillStyle = "#2f2d36"; oval(ctx, -22, -15, 17, 14, 0.5);
  ctx.fillStyle = "#f0933b"; oval(ctx, 21, -15, 16, 13, -0.4);
  ctx.restore();
  for (const q of [-1, 1]) {
    if (mood === "happy") { ctx.strokeStyle = "#26303a"; ctx.lineWidth = 2.6; ctx.lineCap = "round"; ctx.beginPath(); ctx.arc(q * 11, 2, 5, Math.PI * 1.1, Math.PI * 1.9); ctx.stroke(); continue; }
    ctx.fillStyle = "#ffe27a"; oval(ctx, q * 11, 0, 7, mood === "wow" ? 8 : 6.6);
    ctx.fillStyle = "#1c2430"; oval(ctx, q * 11 + look.x * 2.6, look.y * 2.4, mood === "wow" ? 4.4 : 3, 5);
    ctx.fillStyle = "#fff"; oval(ctx, q * 11 + look.x * 2.6 + 1.2, look.y * 2.4 - 2, 1.4);
  }
  ctx.fillStyle = "#e27d74"; poly(ctx, -3, 7, 3, 7, 0, 10.4); ctx.fill();
  if (mood === "wow") { ctx.fillStyle = "#a63d48"; oval(ctx, 0, 15, 3.4, 4); }
  else { line(ctx, "#5b4a45", 1.6, 0, 10.4, -1, 15, -7, 13.4); line(ctx, "#5b4a45", 1.6, 0, 10.4, 1, 15, 7, 13.4); }
  for (const q of [-1, 1]) { line(ctx, "rgba(90,80,75,.45)", 1, q * 13, 8, q * 32, 5); line(ctx, "rgba(90,80,75,.45)", 1, q * 13, 11, q * 31, 13); }
  ctx.restore();
  ctx.fillStyle = CORAL; rr(ctx, -19, -54, 38, 9, 4.5); ctx.fill(); // scarf
  poly(ctx, 6, -48, 17, -47, 15, -28, 7, -30); ctx.fill();
  ctx.fillStyle = "rgba(255,255,255,.35)"; ctx.fillRect(-15, -52, 28, 2);
  ctx.restore();
}

/** Miu in the air, seen from the front, limbs spread. Origin at the harness. */
function drawFlyer(ctx, x, y, k, { rush, open, clock }) {
  ctx.save();
  ctx.translate(x, y);
  ctx.scale(k, k);
  const f = Math.sin(clock * 26) * 1.6 * rush * (1 - open);
  for (const q of [-1, 1]) {
    line(ctx, "#fffaf0", 9, q * 10, -8, q * (25 - open * 8), -14 - open * 12, q * (37 - open * 18), -24 - open * 14 + f);
    line(ctx, q < 0 ? "#2f2d36" : "#f0933b", 9, q * 9, 13, q * (20 - open * 8), 20 + open * 6, q * (29 - open * 15), 15 + open * 20 - f);
  }
  line(ctx, "#2f2d36", 7, 3, 18, 16, 6 + open * 20, 22 + f * 2, -6 + open * 34);
  ctx.fillStyle = down(ctx, -14, 22, "#fffaf0", "#e8ddca"); oval(ctx, 0, 4, 15, 18);
  line(ctx, "#35506b", 3.6, -9, -9, 0, 6, 9, -9); line(ctx, "#35506b", 3.6, -13, 9, 13, 9);
  ctx.fillStyle = CORAL; rr(ctx, -13, -14, 26, 7, 3.5); ctx.fill();
  line(ctx, CORAL, 5, 8, -12, 17, -20 + open * 16 + f, 15 + rush * 5, -31 + open * 34 + f * 2);
  ctx.translate(0, -27);
  for (const q of [-1, 1]) { ctx.fillStyle = q < 0 ? "#2f2d36" : "#f0933b"; poly(ctx, q * 17, -2, q * 17, -24, q * 4, -14); ctx.fill(); }
  ctx.fillStyle = "#fffdf6"; oval(ctx, 0, 0, 19, 16.5);
  ctx.save(); ctx.beginPath(); ctx.ellipse(0, 0, 19, 16.5, 0, 0, TAU); ctx.clip(); ctx.fillStyle = "#2f2d36"; oval(ctx, -16, -11, 12, 10, 0.5); ctx.fillStyle = "#f0933b"; oval(ctx, 15, -11, 11, 9, -0.4); ctx.restore();
  ctx.fillStyle = "#35506b"; rr(ctx, -16, -7, 32, 13, 6); ctx.fill(); // goggles
  for (const q of [-1, 1]) { ctx.fillStyle = "#cdeefa"; oval(ctx, q * 7.5, -0.6, 6, 5); ctx.fillStyle = "#1c2430"; oval(ctx, q * 7.5, 1, 2.3, 3.2); }
  ctx.fillStyle = "#e27d74"; poly(ctx, -2, 7, 2, 7, 0, 9.4); ctx.fill();
  if (rush > 0.6 && open < 0.5) { ctx.fillStyle = "#a63d48"; oval(ctx, 0, 12, 3, 3); } else line(ctx, "#5b4a45", 1.4, -4, 11, 0, 14, 4, 11);
  ctx.restore();
}

function drawMouse(ctx, x, y, k, step) {
  ctx.save();
  ctx.translate(x, y);
  ctx.scale(k, k);
  line(ctx, "#b98f8a", 2, -8, -8, -22, -2, -24, -14);
  const a = Math.sin(step) * 5;
  line(ctx, "#6f6a78", 4.5, -2, -8, -2 + a, 0); line(ctx, "#8b8695", 4.5, 3, -8, 3 - a, 0);
  ctx.fillStyle = "#9a95a5"; oval(ctx, 0, -15, 9, 11, 0.25);
  ctx.fillStyle = "#4a7fb0"; rr(ctx, -8, -19, 16, 10, 4); ctx.fill();
  line(ctx, "#9a95a5", 4, 3, -18, 12, -16, 19, -18);
  ctx.fillStyle = "#9a95a5"; oval(ctx, 5, -29, 10, 8.5);
  ctx.fillStyle = "#9a95a5"; oval(ctx, -3, -36, 6.5); ctx.fillStyle = "#e9b3b0"; oval(ctx, -3, -36, 4);
  ctx.fillStyle = "#1c2430"; oval(ctx, 9, -31, 1.7); ctx.fillStyle = "#e27d74"; oval(ctx, 15.5, -28, 2);
  ctx.fillStyle = "#e8c56a"; poly(ctx, -8, -35, 5, -47, 15, -35); ctx.fill(); // a conical hat
  ctx.restore();
}

// ---------- the town and the tower outside ----------
function paintTown(ctx, w, h) {
  ctx.fillStyle = down(ctx, 0, h, "#5fa3b5", "#a9d3cd", "#f3e6bd", "#f7d49a"); ctx.fillRect(0, 0, w, h);
  glow(ctx, w * 0.3, h * 0.5, h * 0.42, "rgba(255,240,190,.75)");
  ctx.fillStyle = "rgba(255,250,225,.95)"; oval(ctx, w * 0.3, h * 0.5, Math.min(24, h * 0.05));
  const range = (base, amp, color, seed) => {
    ctx.fillStyle = color; ctx.beginPath(); ctx.moveTo(0, h);
    for (let x = 0; x <= w + 6; x += 6) ctx.lineTo(x, h * base - amp * (Math.sin(x / 47 + seed) + 0.6 * Math.sin(x / 21 + seed * 2.3)) - amp);
    ctx.lineTo(w, h); ctx.fill();
  };
  range(0.68, h * 0.035, "#8fbdb8", 1); range(0.76, h * 0.03, "#5f9a96", 4); range(0.86, h * 0.022, "#3a7770", 7);
  ctx.fillStyle = "rgba(255,248,225,.28)"; ctx.fillRect(0, h * 0.7, w, h * 0.05);
  for (let i = 0; i < w / 9; i++) { // pines
    const x = rnd(i, 2) * w, t = 8 + rnd(i, 3) * 11, y = h * 0.89 + rnd(i, 4) * h * 0.02;
    ctx.fillStyle = i % 2 ? "#2b6059" : "#347067"; poly(ctx, x - t * 0.32, y, x, y - t, x + t * 0.32, y); ctx.fill();
  }
  ctx.fillStyle = down(ctx, h * 0.88, h, "#4f8a5f", "#2f6148"); ctx.beginPath(); ctx.moveTo(0, h); ctx.lineTo(0, h * 0.9); ctx.quadraticCurveTo(w * 0.5, h * 0.86, w, h * 0.905); ctx.lineTo(w, h); ctx.fill();
  const n = Math.max(3, Math.round(w / 46));
  for (let i = 0; i < n; i++) { // tiled roofs
    const x = ((i + 0.5) / n) * w + (rnd(i, 7) - 0.5) * 14, q = Math.min(26, w / n) * (0.75 + rnd(i, 8) * 0.3), y = h * (0.93 + (i % 2) * 0.03);
    ctx.fillStyle = ["#f1dcb7", "#f7e9cf", "#e9cfa6"][i % 3]; ctx.fillRect(x - q * 0.42, y - q * 0.5, q * 0.84, q * 0.55);
    ctx.fillStyle = ["#c9553b", "#b34a35", "#d5694a"][i % 3]; poly(ctx, x - q * 0.55, y - q * 0.45, x, y - q * 0.95, x + q * 0.55, y - q * 0.45); ctx.fill();
    ctx.fillStyle = "#5a4636"; ctx.fillRect(x - q * 0.08, y - q * 0.22, q * 0.16, q * 0.27);
  }
}

/** The same tower carried somewhere else. Colours are only a hint of the place. */
function paintPlace(ctx, w, h, id) {
  if (id === "earth") return paintTown(ctx, w, h);
  const sky = { moon: ["#0b1020", "#1b2338"], mars: ["#b98a68", "#e9c79c"], venus: ["#d9a441", "#f3dc9a"], jupiter: ["#c98f5e", "#f2dfc2"] }[id];
  const soil = { moon: ["#a9adb5", "#6f747e"], mars: ["#b9603a", "#7f3a22"], venus: ["#a8702c", "#6b431a"], jupiter: null }[id];
  ctx.fillStyle = down(ctx, 0, h, ...sky); ctx.fillRect(0, 0, w, h);
  if (id === "moon") {
    for (let i = 0; i < 60; i++) { ctx.fillStyle = `rgba(255,255,255,${0.3 + rnd(i, 1) * 0.7})`; oval(ctx, rnd(i, 2) * w, rnd(i, 3) * h * 0.8, 0.6 + rnd(i, 4)); }
    const r = Math.min(26, w * 0.16); sphere(ctx, w * 0.24, h * 0.3, r, "#8fd0f2", "#1f5f9e"); ctx.fillStyle = "rgba(255,255,255,.7)"; oval(ctx, w * 0.24 - r * 0.2, h * 0.3 - r * 0.3, r * 0.5, r * 0.16, 0.4); ctx.fillStyle = "rgba(76,150,90,.8)"; oval(ctx, w * 0.24 + r * 0.3, h * 0.3 + r * 0.25, r * 0.35, r * 0.25, 0.6);
  }
  if (id === "jupiter") for (let i = 0; i < 13; i++) { // no ground there: a platform among the clouds
    ctx.fillStyle = ["rgba(170,96,54,.5)", "rgba(255,246,228,.55)", "rgba(208,150,100,.5)"][i % 3];
    ctx.beginPath(); ctx.moveTo(0, h * (i / 13)); for (let x = 0; x <= w + 8; x += 8) ctx.lineTo(x, h * (i / 13) + Math.sin(x / 26 + i * 1.7) * 5); ctx.lineTo(w, h * ((i + 0.7) / 13)); ctx.lineTo(0, h * ((i + 0.7) / 13)); ctx.fill();
  }
  if (!soil) { ctx.fillStyle = "#6a5340"; ctx.fillRect(0, h * 0.94, w, h * 0.06); return; }
  ctx.fillStyle = soil[1]; ctx.beginPath(); ctx.moveTo(0, h); for (let x = 0; x <= w + 6; x += 6) ctx.lineTo(x, h * 0.84 - Math.abs(Math.sin(x / 34 + 1)) * h * 0.06); ctx.lineTo(w, h); ctx.fill();
  ctx.fillStyle = down(ctx, h * 0.88, h, ...soil); ctx.fillRect(0, h * 0.9, w, h * 0.1);
  for (let i = 0; i < 9; i++) { ctx.fillStyle = "rgba(0,0,0,.16)"; oval(ctx, rnd(i, 6) * w, h * (0.92 + rnd(i, 7) * 0.07), 5 + rnd(i, 8) * 9, 2.2); }
}
const worldOf = s => (s.job === "free" ? s.place : "earth");

/** The whole tower from outside: centre x, foot, trapdoor height, half its width. */
function drawTower(ctx, x, base, top, half, small) {
  ctx.fillStyle = across(ctx, x - half, x + half, "#d9c7a4", "#efe2c4", "#a8916d");
  poly(ctx, x - half * 1.12, base, x - half, top - half * 0.3, x + half, top - half * 0.3, x + half * 1.12, base); ctx.fill();
  ctx.fillStyle = "rgba(110,84,52,.22)";
  const rows = Math.round((base - top) / (small ? 9 : 15));
  for (let i = 1; i < rows; i++) for (let q = 0; q < 3; q++) if (rnd(i, q + 11) > 0.4) ctx.fillRect(x - half + 2 + rnd(i, q) * (half * 1.6), top + ((base - top) * i) / rows, half * 0.34, small ? 1 : 1.6);
  ctx.fillStyle = "#3b4a55";
  for (const f of [0.28, 0.52, 0.76]) { const y = base + (top - base) * f; ctx.beginPath(); ctx.arc(x, y, half * 0.22, Math.PI, 0); ctx.rect(x - half * 0.22, y, half * 0.44, half * 0.42); ctx.fill(); }
  ctx.beginPath(); ctx.arc(x, base - half * 0.6, half * 0.3, Math.PI, 0); ctx.rect(x - half * 0.3, base - half * 0.6, half * 0.6, half * 0.6); ctx.fill();
  const y = top - half * 0.3; // the open belfry
  ctx.fillStyle = "#8f7a59"; ctx.fillRect(x - half * 1.15, y - 2, half * 2.3, small ? 3 : 5);
  ctx.fillStyle = "#2f4a50"; ctx.fillRect(x - half * 0.8, y - half * 0.95, half * 1.6, half * 0.95);
  ctx.fillStyle = BRASS; ctx.beginPath(); ctx.moveTo(x - half * 0.32, y - half * 0.2); ctx.quadraticCurveTo(x - half * 0.2, y - half * 0.85, x, y - half * 0.85); ctx.quadraticCurveTo(x + half * 0.2, y - half * 0.85, x + half * 0.32, y - half * 0.2); ctx.fill();
  ctx.fillStyle = "#e6d6b5"; for (const q of [-0.9, 0.62]) ctx.fillRect(x + half * q, y - half, half * 0.28, half);
  ctx.fillStyle = across(ctx, x - half, x + half, "#d9603f", "#a53c28"); poly(ctx, x - half * 1.25, y - half * 0.95, x, y - half * 2.1, x + half * 1.25, y - half * 0.95); ctx.fill();
  line(ctx, "#6a4a22", small ? 1 : 2, x, y - half * 2.1, x, y - half * 2.5);
}

// ---------- inside the tower ----------
const TICKS = [0.1, 0.2, 0.5, 1, 2, 5, 10];
function drawInterior(ctx, s, g) {
  const x0 = g.land, w = g.w - g.land, y0 = g.top, h = g.bottom - g.top;
  ctx.save(); ctx.beginPath(); ctx.rect(x0, y0, w, h); ctx.clip();
  ctx.fillStyle = down(ctx, y0, g.bottom, "#3f747a", "#2a525a"); ctx.fillRect(x0, y0, w, h);
  let course = 1;
  while (course * g.S > (g.small ? 34 : 64)) course /= 2;
  while (course * g.S < (g.small ? 17 : 32)) course *= 2;
  const bh = course * g.S, bw = bh * 2.2;
  for (let r = 0, y = g.floor; y > y0 - bh; r++, y -= bh) { // rows of stone are counted from the floor, so they stay put
    for (let c = -1; c * bw < w; c++) {
      const v = rnd(r, c + 9);
      if (v > 0.45) { ctx.fillStyle = `rgba(${v > 0.74 ? "255,240,205" : "5,20,26"},${0.035 + 0.06 * rnd(c, r)})`; rr(ctx, x0 + c * bw + (r % 2) * bw * 0.5 + 1.5, y - bh + 1.5, bw - 3, bh - 3, 3); ctx.fill(); }
    }
    line(ctx, "rgba(6,26,32,.32)", 1, x0, y, g.w, y);
  }
  // windows every 2,5 m up the wall, drawn to the scale of the ruler
  const wx = g.board.x + g.board.w * (s.job === "pump" ? 0.16 : 0.5), ww = 0.72 * g.S, sill = 0.32;
  for (let m = 0; m < 24; m += 2.5) {
    const y = g.floor - (m + sill) * g.S, wh = 1.05 * g.S;
    if (y < y0 || s.job === "pump") break;
    const arch = () => { ctx.beginPath(); ctx.arc(wx, y - wh + ww / 2, ww / 2, Math.PI, 0); ctx.lineTo(wx + ww / 2, y); ctx.lineTo(wx - ww / 2, y); ctx.closePath(); };
    const f = Math.min(g.small ? 5 : 11, ww * 0.12);
    ctx.save(); arch(); ctx.lineWidth = f * 2; ctx.strokeStyle = "#b79e75"; ctx.stroke(); ctx.clip();
    picture(ctx, g, `pane-${worldOf(s)}`, wx - ww / 2, y - wh, ww, wh, (q, w, h) => paintPlace(q, w, h, worldOf(s)));
    ctx.restore();
    line(ctx, "#7a5a36", Math.max(1, f * 0.45), wx, y - wh, wx, y); line(ctx, "#7a5a36", Math.max(1, f * 0.45), wx - ww / 2, y - wh * 0.5, wx + ww / 2, y - wh * 0.5);
    ctx.fillStyle = "#d5c19a"; rr(ctx, wx - ww / 2 - f * 1.6, y, ww + f * 3.2, f * 1.1, 2); ctx.fill();
    ctx.fillStyle = "rgba(255,240,200,.07)"; poly(ctx, wx - ww / 2, y - wh * 0.8, wx - ww / 2, y, wx - ww * 2.6, y + sill * g.S, wx - ww * 1.7, y + sill * g.S); ctx.fill();
    if (ww > 40) { // a pot of flowers on the sill
      const q = ww / 130, px = wx + ww * 0.24;
      for (let i = 0; i < 7; i++) { const a = -Math.PI * (0.15 + 0.7 * (i / 6)), r = (24 + (i % 2) * 8) * q; line(ctx, "#3f8a56", 2 * q, px, y - 16 * q, px + Math.cos(a) * r, y - 16 * q + Math.sin(a) * r); ctx.fillStyle = i % 2 ? "#ffd36e" : "#ef6b45"; oval(ctx, px + Math.cos(a) * r, y - 16 * q + Math.sin(a) * r, 5.4 * q); }
      ctx.fillStyle = "#b5552f"; poly(ctx, px - 13 * q, y - 19 * q, px + 13 * q, y - 19 * q, px + 9 * q, y, px - 9 * q, y); ctx.fill();
    }
  }
  const lx = (g.lanes[0] + g.lanes[g.lanes.length - 1]) / 2;
  glow(ctx, lx, g.platform - (g.small ? 8 : 20), g.small ? 120 : 270, "rgba(255,206,120,.42)");
  ctx.fillStyle = across(ctx, 0, g.w, "rgba(0,0,0,0)", "rgba(0,0,0,0)", "rgba(4,18,24,.35)"); ctx.fillRect(x0, y0, w, h);
  for (const q of [0, 1]) { // the cut-through walls
    const x = q ? g.w - g.wall : x0;
    ctx.fillStyle = across(ctx, x, x + g.wall, "#d5c19a", "#b79e75"); ctx.fillRect(x, y0, g.wall, h);
    const n = Math.ceil(h / (g.small ? 13 : 24));
    for (let i = 0; i < n; i++) { const y = y0 + (i * h) / n; line(ctx, "rgba(94,70,40,.4)", 1, x, y, x + g.wall, y); if (i % 2) line(ctx, "rgba(94,70,40,.25)", 1, x + g.wall * 0.55, y, x + g.wall * 0.55, y + h / n); }
  }
  ctx.fillStyle = down(ctx, g.floor, g.bottom, "#a87843", "#6f4a26"); ctx.fillRect(x0, g.floor, w, g.bottom - g.floor);
  ctx.fillStyle = "rgba(255,230,180,.4)"; ctx.fillRect(x0, g.floor, w, 1.5);
  const cx = lx, cy = y0 + (g.small ? 11 : 26), r = g.small ? 5 : 10; // the lantern above the trapdoors
  line(ctx, "#1d2f33", g.small ? 1.4 : 2.4, cx, y0, cx, cy - r);
  glow(ctx, cx, cy + r * 0.4, r * 4, "rgba(255,222,140,.75)");
  ctx.fillStyle = "#ffe9a8"; rr(ctx, cx - r * 0.8, cy - r, r * 1.6, r * 2.2, r * 0.4); ctx.fill();
  ctx.fillStyle = "#6a4a12"; rr(ctx, cx - r, cy - r * 1.3, r * 2, r * 0.45, 2); ctx.fill(); rr(ctx, cx - r, cy + r * 1.05, r * 2, r * 0.4, 2); ctx.fill();
  ctx.restore();
}

/** Distance fallen, measured down the wall from the trapdoor. */
function drawRuler(ctx, s, g) {
  const H = env(s).height, x = g.left - (g.small ? 6 : 12);
  const gap = g.small ? 20 : 30;
  const step = TICKS.find(t => t * g.S >= gap) ?? 10;
  const shown = s._H ?? H;
  line(ctx, "rgba(253,246,227,.8)", g.small ? 1.4 : 2, x, g.platform, x, g.floor);
  const size = g.small ? 9 : 12;
  const digits = step < 1 ? 1 : 0;
  for (let k = 0; k * step <= shown + 1e-6; k++) {
    const y = g.platform + k * step * g.S;
    const last = Math.abs(shown - k * step) < 1e-3;
    if (!last && g.floor - y < gap * 0.8 && Math.abs(shown / step - Math.round(shown / step)) > 1e-3) continue;
    line(ctx, "rgba(253,246,227,.8)", 1.4, x - (g.small ? 4 : 7), y, x, y);
    if (k) txt(ctx, fx(k * step, digits), x - (g.small ? 6 : 11), y, { size, color: CREAM, align: "right", weight: 600 });
  }
  if (Math.abs(shown / step - Math.round(shown / step)) > 1e-3) { line(ctx, "rgba(253,246,227,.8)", 1.4, x - 6, g.floor, x, g.floor); txt(ctx, nice(H), x - (g.small ? 6 : 11), g.floor - 2, { size, color: CREAM, align: "right", weight: 800 }); }
  txt(ctx, "0 m", x, g.platform - (g.small ? 7 : 11), { size, color: CREAM, align: "right", weight: 700 });
}

const laneIds = s => (s.job === "bells" ? ["steel"] : [s.obj1, s.obj2]);
const thingScale = g => (g.small ? 0.62 : 1);

function drawPlatform(ctx, s, g) {
  const y = g.platform, t = g.small ? 6 : 11;
  const half = g.small ? 22 : 44;
  const end = g.rope.x + (g.small ? 17 : 36);
  const holes = g.lanes.map(x => [x - half, x + half]);
  let x = g.land + g.wall;
  ctx.fillStyle = down(ctx, y, y + t, "#c98f4d", "#7f5226");
  for (const [a, b] of [...holes, [end, end]]) { ctx.fillStyle = down(ctx, y, y + t, "#d49b58", "#80532a"); if (a > x) ctx.fillRect(x, y, a - x, t); x = b; }
  for (const [a, b] of holes) { // two leaves that drop open
    const swing = s._open * 1.45;
    for (const q of [-1, 1]) {
      ctx.save(); ctx.translate(q < 0 ? a : b, y + 1); ctx.rotate(-q * swing);
      ctx.fillStyle = "#b97b3a"; rr(ctx, q < 0 ? 0 : -half + 1, 0, half - 1, t * 0.6, 1.5); ctx.fill();
      ctx.fillStyle = "rgba(255,240,205,.35)"; ctx.fillRect(q < 0 ? 0 : -half + 1, 0, half - 1, 1.3);
      ctx.fillStyle = BRASS; oval(ctx, 0, t * 0.3, t * 0.28);
      ctx.restore();
    }
  }
}

function drawRope(ctx, s, g) {
  const r = g.rope, dy = s._pull * r.travel;
  const y = r.y + dy;
  const idle = !falling(s) && !locked(s) && !s._drag;
  if (idle) glow(ctx, r.x, y, r.r * (2.1 + 0.25 * Math.sin(s._clock * 4)), "rgba(255,214,120,.6)");
  line(ctx, "#e8d5a6", g.small ? 2 : 3, r.x, g.platform - (g.small ? 12 : 24), r.x, y - r.r);
  ctx.lineWidth = g.small ? 4.5 : 6.5; ctx.strokeStyle = down(ctx, y - r.r, y + r.r, "#ffd982", "#b57b22");
  ctx.beginPath(); ctx.arc(r.x, y, r.r, 0, TAU); ctx.stroke();
  const size = g.small ? 9.5 : 13;
  txt(ctx, falling(s) ? "…" : "Thả", r.x, y, { size, color: "#ffe9b5", align: "center", weight: 800 });
  if (idle && !s._run) { const b = (Math.sin(s._clock * 4) + 1) * 2; const q = y + r.r + (g.small ? 7 : 11) + b, a = g.small ? 4 : 6; line(ctx, "#ffe9b5", g.small ? 2 : 3, r.x - a, q, r.x, q + a); line(ctx, "#ffe9b5", g.small ? 2 : 3, r.x + a, q, r.x, q + a); }
}

const shotStep = (s, run) => (s.job === "free" ? s.interval : [0.05, 0.1, 0.2, 0.25, 0.5, 1].find(d => Math.min(...(run.times ?? [run.end])) / d <= 8.5) ?? 1);

/** The falling bodies, and where they were at equal moments. */
function drawFall(ctx, s, g) {
  const run = s._run, k = thingScale(g);
  const ids = run ? run.ids : laneIds(s);
  if (run) {
    const dt = shotStep(s, run);
    ids.forEach((id, i) => {
      const x = g.lanes[i];
      let was = -99;
      const marks = strobe(run.env, id, dt, run.t);
      if (run.times ? run.t >= run.times[i] : run.done) marks.push(run.env.height);
      marks.forEach((y, n) => {
        const py = g.platform + y * g.S;
        if (n === marks.length - 1 && run.done) return;
        if (py - was >= (g.small ? 5 : 8)) { was = py; drawThing(ctx, id, x, py, k * 0.8, 0, 0.3); } // the dots mark every shot
        ctx.fillStyle = LANE[i]; oval(ctx, x, py, g.small ? 1.5 : 2.2);
      });
    });
  }
  ids.forEach((id, i) => {
    const x = g.lanes[i];
    const m = run ? motion(run.env, id, run.t) : { fallen: 0, v: 0, landed: false };
    const bump = s._bump?.slot === i + 1 ? Math.sin(Math.min(1, s._bump.t * 3) * Math.PI) * (g.small ? 8 : 16) : 0;
    const y = g.platform + m.fallen * g.S;
    const soft = id === "paper" || id === "feather";
    const airy = run && run.env.rho > 0.2;
    if (!run || run.t > 0) { ctx.fillStyle = "rgba(0,12,18,.28)"; oval(ctx, x, m.landed ? g.floor + 2 : run ? g.floor + 2 : g.platform + 1, 16 * k, 3 * k); }
    drawThing(ctx, id, x, y - bump, k, soft && airy && !m.landed && run.t > 0 ? Math.sin(s._clock * 5 + i) * 0.07 : 0);
  });
}

/** Letters and names above the two trapdoors would hide the things: they go on the floor. */
function drawPads(ctx, s, g) {
  const w = g.small ? 44 : 84;
  g.lanes.forEach((x, i) => {
    ctx.fillStyle = "#2c4046"; rr(ctx, x - w / 2, g.floor - 1, w, g.small ? 4 : 7, 2); ctx.fill();
    ctx.fillStyle = LANE[i]; ctx.fillRect(x - w / 2, g.floor - 1, w, g.small ? 1.6 : 2.4);
  });
  if (s.job === "bells") return;
  laneIds(s).forEach((id, i) => {
    const size = fitSize(ctx, OBJECTS[id].name, (g.right - g.left) / 2 - 2, g.small ? 9.5 : 13, 7.5, 700);
    txt(ctx, OBJECTS[id].name, g.lanes[i], g.floor + (g.small ? 8.5 : 16), { size, color: CREAM, align: "center", weight: 700 });
  });
}

function drawLift(ctx, s, g) {
  picture(ctx, g, `land-${worldOf(s)}`, 0, g.top, g.land, g.bottom - g.top, (q, w, h) => paintPlace(q, w, h, worldOf(s)));
  const t = g.tower;
  drawTower(ctx, t.x, t.base, t.top, t.half, g.small);
  if (!LIFTED.includes(s.job)) {
    if (s.job === "bells") { ctx.strokeStyle = CORAL; ctx.lineWidth = 2.5; rr(ctx, t.x - t.half - 5, t.top - 4, t.half * 2 + 10, t.base - t.top + 8, 6); ctx.stroke(); }
    else { ctx.strokeStyle = CORAL; ctx.lineWidth = 2.5; rr(ctx, t.x - t.half - 5, g.liftY(TUBE) - 4, t.half * 2 + 10, t.base - g.liftY(TUBE) + 8, 6); ctx.stroke(); }
    tag(ctx, s.job === "bells" ? "Cả lòng tháp" : "Tầng dưới cùng", g.land / 2, g.top + 18, { size: 12.5 });
    return;
  }
  const y = g.liftY(s.height), x = g.liftX;
  line(ctx, "#4c3a26", g.small ? 1.6 : 3, x, g.liftY(20) - 6, x, t.base);
  // light beams: this stretch of the tower is what the big picture shows
  ctx.fillStyle = "rgba(255,240,190,.22)"; poly(ctx, x + 6, y, g.land, g.platform, g.land, g.floor, x + 6, t.base); ctx.fill();
  const q = g.small ? 9 : 16, on = canChange(s, "height") && !falling(s);
  if (on && !s._drag) glow(ctx, x, y, q * (2.4 + 0.2 * Math.sin(s._clock * 4)), "rgba(255,190,80,.75)");
  ctx.fillStyle = down(ctx, y - q, y + q, "#ffd982", "#c98a2b"); rr(ctx, x - q * 0.75, y - q, q * 1.5, q * 2, q * 0.4); ctx.fill();
  ctx.strokeStyle = "#7a5316"; ctx.lineWidth = 1.4; ctx.stroke();
  for (const d of [-1, 1]) { poly(ctx, x - q * 0.36, y + d * q * 0.25, x + q * 0.36, y + d * q * 0.25, x, y + d * q * 0.68); ctx.fillStyle = "#5e3f0e"; ctx.fill(); }
  tag(ctx, `${nice(s.height)} m`, g.small ? g.land / 2 : x - q * 1.2, y - (g.small ? q + 9 : q + 14), { size: g.small ? 10.5 : 14, fill: CREAM });
}

// ---------- the slate with the clocks ----------
function slate(ctx, g, x, y, w, h) {
  ctx.fillStyle = "rgba(0,12,18,.3)"; rr(ctx, x + 2, y + 4, w, h, 6); ctx.fill();
  ctx.fillStyle = down(ctx, y, y + h, "#c08a4c", "#8b5c2c"); rr(ctx, x, y, w, h, g.small ? 5 : 8); ctx.fill();
  const b = g.small ? 3 : 6;
  ctx.fillStyle = down(ctx, y, y + h, "#2b3d3b", "#1f2e2d"); rr(ctx, x + b, y + b, w - b * 2, h - b * 2, 3); ctx.fill();
}

/** Speed or height against time for the two bodies; the dashed line is the same fall without air. */
function drawGraph(ctx, s, g, x, y, w, h, run) {
  const e = run.env, T = run.end, tNow = run.t;
  const speed = s.graph === "v";
  const small = g.small, size = small ? 8.5 : 11;
  const idealT = Math.sqrt((2 * e.height) / e.g);
  const vMax = e.g * Math.min(idealT, T);
  const top = speed ? vMax * 1.06 : e.height * 1.05;
  const X = t => x + (t / T) * w, Y = v => y + h - (v / top) * h;
  line(ctx, "rgba(238,245,239,.75)", 1.3, x, y - 3, x, y + h, x + w + 3, y + h, x + w + 3, y + h);
  txt(ctx, speed ? "v (m/s)" : "h (m)", x + 4, y - (small ? 1 : 2), { size, color: CHALK });
  const topMark = speed ? vMax : e.height;
  txt(ctx, nice(topMark, 1), x - 3, Y(topMark), { size, color: CHALK, align: "right" });
  txt(ctx, "0", x - 3, y + h, { size, color: CHALK, align: "right" });
  txt(ctx, `${fx(T, T < 10 ? 2 : 1)} s`, x + w, y + h + size * 0.8, { size, color: CHALK, align: "right" });
  if (e.rho > 0) {
    ctx.setLineDash([4, 4]);
    const pts = [];
    for (let i = 0; i <= 30; i++) { const t = (Math.min(idealT, T) * i) / 30; if (t > tNow) break; const f = fall(e.g, Infinity, t); pts.push(X(t), speed ? Y(f.v) : Y(Math.max(0, e.height - f.y))); }
    if (pts.length > 3) line(ctx, "rgba(238,245,239,.75)", 1.3, ...(pts.length === 6 ? [...pts, pts[4], pts[5]] : pts));
    ctx.setLineDash([]);
  }
  run.ids.forEach((id, i) => {
    const end = Math.min(tNow, run.times[i]);
    const pts = [];
    for (let k = 0; k <= 40; k++) { const m = motion(e, id, (end * k) / 40); pts.push(X((end * k) / 40), Y(speed ? m.v : m.h)); }
    if (i && run.times[0] === run.times[1]) ctx.setLineDash([small ? 5 : 8, small ? 7 : 11]); // both curves on one line: show both colours
    line(ctx, LANE[i], small ? 1.8 : 2.6, ...pts);
    ctx.setLineDash([]);
    ctx.fillStyle = LANE[i]; oval(ctx, pts[80], pts[81], small ? 2.4 : 3.6);
  });
}

function drawClocks(ctx, s, g) {
  const b = g.board, sm = g.small, run = s._run;
  const free = s.job === "free";
  const h = free ? (sm ? 176 : 372) : s.job === "pump" ? (sm ? 84 : 182) : sm ? 118 : 226;
  slate(ctx, g, b.x, b.y, b.w, h);
  const x = b.x + (sm ? 9 : 18), r = b.x + b.w - (sm ? 9 : 18);
  txt(ctx, sm ? "Đồng hồ (s)" : "Đồng hồ cổng quang", x, b.y + (sm ? 13 : 24), { size: sm ? 9.5 : 13, color: "#ffe2a0", weight: 700 });
  const now = run ? run.t : 0;
  txt(ctx, `${fx(now, 3)}${sm ? "" : " s"}`, sm ? r : r, b.y + (sm ? 13 : 52), { size: sm ? 12 : 27, color: CHALK, align: "right", weight: 800 });
  laneIds(s).forEach((id, i) => {
    const y = b.y + (sm ? 31 + i * 16 : 86 + i * 28), size = sm ? 10 : 14.5;
    ctx.fillStyle = LANE[i]; oval(ctx, x + 3, y, sm ? 3 : 5);
    txt(ctx, OBJECTS[id].name, x + (sm ? 9 : 15), y, { size: fitSize(ctx, OBJECTS[id].name, sm ? 54 : 110, size, 8), color: LANE[i] });
    const T = run?.times?.[i];
    txt(ctx, T !== undefined && run.t >= T ? `${fx(T, 3)}${sm ? "" : " s"}` : "?", r, y, { size: sm ? 10.5 : 15.5, color: CHALK, align: "right", weight: 800 });
  });
  if (!free) {
    const y = b.y + (sm ? 66 : 146);
    line(ctx, "rgba(238,245,239,.3)", 1, x, y - (sm ? 6 : 12), r, y - (sm ? 6 : 12));
    const c = run?.done ? compare(run) : null;
    txt(ctx, sm ? "Chênh nhau" : "Hai vật chênh nhau", x, y + (sm ? 3 : 4), { size: sm ? 9.5 : 13, color: CHALK });
    if (sm) txt(ctx, c ? (c.gap > 0 ? fx(c.gap, 3) : c.exact > 0 ? "< 0,001" : "0") : "?", r, y + 3, { size: 10.5, color: "#ffe2a0", align: "right", weight: 800 });
    else txt(ctx, c ? (c.exact > 0 ? c.gapText : "0 s") : "?", r, y + 4, { size: 15, color: "#ffe2a0", align: "right", weight: 800 });
    if (s.job === "race") {
      const ideal = c ? `${fx(Math.sqrt((2 * run.env.height) / run.env.g), 3)}` : "?";
      if (sm) { txt(ctx, "Không có", x, y + 20, { size: 9.5, color: "rgba(238,245,239,.85)" }); txt(ctx, "không khí", x, y + 32, { size: 9.5, color: "rgba(238,245,239,.85)" }); txt(ctx, ideal, r, y + 26, { size: 10.5, color: CHALK, align: "right", weight: 800 }); }
      else { txt(ctx, "Nếu không có không khí:", x, y + 34, { size: 13, color: "rgba(238,245,239,.85)" }); txt(ctx, `t = √(2h/g) = ${ideal} s`, r, y + 57, { size: 14, color: CHALK, align: "right", weight: 700 }); }
    }
  } else {
    const gx = x + (sm ? 13 : 22), gy = b.y + (sm ? 85 : 192), gw = r - gx - 2, gh = sm ? 75 : 146; // below the button that switches the graph
    const bt = { y: b.y + (sm ? 92 : 150) };
    if (run) drawGraph(ctx, s, g, gx, gy + (sm ? 0 : 2), gw, gh, run);
    else block(ctx, "Thả rồi xem đồ thị vẽ dần ở đây.", x, bt.y + (sm ? 26 : 50), r - x, 60, { size: sm ? 10 : 14, color: "rgba(238,245,239,.8)", align: "center" });
  }
  if (run) {
    const k = pace(run), text = run.done ? "" : paceText(k);
    if (text) tag(ctx, text, b.x + b.w / 2, b.y + h + (sm ? 10 : 18), { size: sm ? 9.5 : 13, fill: k === 1 ? "rgba(253,246,227,.92)" : "#ffd36e" });
  }
}

// ---------- the pump ----------
function drawTube(ctx, s, g) {
  const x0 = g.left - 2, x1 = g.right + 2, y0 = g.platform - (g.small ? 26 : 44), y1 = g.floor + 1;
  ctx.fillStyle = across(ctx, x0, x1, "rgba(214,244,250,.34)", "rgba(214,244,250,.05)", "rgba(214,244,250,.05)", "rgba(214,244,250,.26)");
  rr(ctx, x0, y0, x1 - x0, y1 - y0, [g.small ? 14 : 26, g.small ? 14 : 26, 3, 3]); ctx.fill();
  ctx.strokeStyle = "rgba(226,248,252,.75)"; ctx.lineWidth = g.small ? 1.6 : 2.6; ctx.stroke();
  line(ctx, "rgba(255,255,255,.5)", g.small ? 1.6 : 3, x0 + (g.small ? 5 : 10), y0 + 24, x0 + (g.small ? 5 : 10), y1 - 30);
  // what is left of the air, as drifting specks: one dot stands for the same share every time
  const n = Math.round(110 * airLeft(s.strokes)), all = Math.max(airLeft(s.strokes) > 0 && s.strokes < STROKES ? 1 : 0, n);
  ctx.fillStyle = "rgba(190,236,255,.75)";
  for (let i = 0; i < all; i++) {
    const a = s._clock * (0.25 + rnd(i, 1) * 0.35) + i;
    oval(ctx, x0 + 6 + (x1 - x0 - 12) * (0.5 + 0.5 * Math.sin(a * 0.9 + rnd(i, 5) * 9)), y0 + 10 + (y1 - y0 - 18) * (0.5 + 0.5 * Math.sin(a * 0.63 + rnd(i, 6) * 17)), g.small ? 1 : 1.7);
  }
}

function drawPump(ctx, s, g) {
  const p = g.pump, sm = g.small, up = s._handle * p.travel;
  const cylTop = g.floor - (sm ? 46 : 104), cx = p.x;
  // hose from the foot of the tube
  line(ctx, "#5a3a22", sm ? 4 : 7, g.right, g.floor - (sm ? 6 : 12), (g.right + cx) / 2, g.floor - (sm ? 2 : 4), cx - p.w / 2, g.floor - (sm ? 10 : 20));
  const idle = !locked(s) && !falling(s) && s.strokes < STROKES && !s._drag;
  const hy = cylTop - (sm ? 14 : 26) - up;
  if (idle) glow(ctx, cx, hy, (sm ? 34 : 62) * (1 + 0.08 * Math.sin(s._clock * 4)), "rgba(255,206,110,.5)");
  line(ctx, "#c9d3d8", sm ? 4 : 7, cx, hy, cx, cylTop + 6);
  ctx.fillStyle = across(ctx, cx - p.w / 2, cx + p.w / 2, "#8c5e1b", "#ffe09a", "#a8752a"); rr(ctx, cx - p.w / 2, cylTop, p.w, g.floor - cylTop, 4); ctx.fill();
  ctx.fillStyle = "rgba(90,56,14,.5)"; for (const f of [0.12, 0.86]) ctx.fillRect(cx - p.w / 2, cylTop + (g.floor - cylTop) * f, p.w, sm ? 2 : 4);
  ctx.fillStyle = down(ctx, hy - 8, hy + 8, "#ef7a56", "#b5371d"); rr(ctx, cx - (sm ? 27 : 50), hy - (sm ? 6 : 10), sm ? 54 : 100, sm ? 12 : 20, sm ? 6 : 10); ctx.fill();
  if (idle) for (const q of [-1, 1]) { const a = sm ? 4 : 7, y = hy + q * (sm ? 12 : 21); line(ctx, "#ffe9b5", sm ? 2 : 3, cx - a, y, cx, y + q * a); line(ctx, "#ffe9b5", sm ? 2 : 3, cx + a, y, cx, y + q * a); }
  if (s._puff > 0) { ctx.fillStyle = `rgba(230,246,250,${s._puff * 0.5})`; for (let i = 0; i < 5; i++) oval(ctx, cx + p.w / 2 + (1 - s._puff) * (10 + i * 6), cylTop + 8 - i * 3 * (1 - s._puff), (3 + i) * (sm ? 0.7 : 1.4)); }
}

/** What earlier drops in the tube showed: the less air, the smaller the gap. */
function drawTries(ctx, s, g) {
  const n = STROKES + 1, x0 = g.pad, cw = (g.w - g.pad * 2) / n, sm = g.small, y0 = g.stripY;
  txt(ctx, "Lông chim tới sau bi thép bao lâu, khi trong ống còn từng này không khí?", x0, y0 + (sm ? 9 : 16), { size: sm ? 9 : 13, color: CREAM });
  for (let i = 0; i < n; i++) {
    const x = x0 + cw * i, y = y0 + (sm ? 17 : 28), h = g.strip - (sm ? 21 : 38), on = i === s.strokes;
    ctx.fillStyle = on ? "#ffe2a0" : "rgba(253,246,227,.16)"; rr(ctx, x + 1.5, y, cw - 3, h, sm ? 4 : 8); ctx.fill();
    const c = s._tries[i];
    txt(ctx, c ? (c.gap > 0 ? `${fx(c.gap, 3)} s` : "< 0,001 s") : "?", x + cw / 2, y + h * 0.33, { size: fitSize(ctx, "0,000 s", cw - 8, sm ? 10.5 : 16, 8, 800), color: on ? INK : CREAM, align: "center", weight: 800 });
    txt(ctx, airText(i), x + cw / 2, y + h * 0.74, { size: sm ? 9 : 12.5, color: on ? "#6a4a12" : "rgba(253,246,227,.85)", align: "center" });
  }
}

// ---------- the bells ----------
const bellY = (s, g, i) => g.platform + (i < 3 ? s[BELL_KEYS[i]] : SHAFT) * g.S;
const bellX = g => g.lanes[0] + (g.small ? 34 : 74);
function bellAt(s, g, p) {
  const d = BELL_KEYS.map((_, i) => Math.hypot((p.x - bellX(g)) * 0.7, p.y - bellY(s, g, i)));
  const i = d.indexOf(Math.min(...d));
  return d[i] < (g.small ? 22 : 34) && p.x > g.left - 4 && p.x < g.right + 22 ? i : -1;
}
function drawBell(ctx, x, y, r, swing, hue) {
  ctx.save(); ctx.translate(x, y - r); ctx.rotate(swing);
  ctx.fillStyle = "#6a4a12"; oval(ctx, 0, r * 1.95, r * 0.24);
  ctx.fillStyle = across(ctx, -r, r, "#a8752a", hue, "#9a6a1c");
  ctx.beginPath(); ctx.moveTo(-r, r * 1.75); ctx.quadraticCurveTo(-r * 0.62, r * 1.3, -r * 0.6, r * 0.7); ctx.quadraticCurveTo(-r * 0.5, 0, 0, 0); ctx.quadraticCurveTo(r * 0.5, 0, r * 0.6, r * 0.7); ctx.quadraticCurveTo(r * 0.62, r * 1.3, r, r * 1.75); ctx.closePath(); ctx.fill();
  ctx.fillStyle = "rgba(90,56,14,.45)"; ctx.fillRect(-r * 0.7, r * 1.25, r * 1.4, r * 0.13);
  ctx.fillStyle = "rgba(255,255,255,.55)"; oval(ctx, -r * 0.24, r * 0.75, r * 0.1, r * 0.4, 0.12);
  ctx.restore();
}
function drawBells(ctx, s, g) {
  const x = bellX(g), lane = g.lanes[0], sm = g.small;
  const r = sm ? 8.5 : 17;
  const spots = [0, ...BELL_KEYS.map(k => s[k]), SHAFT];
  const free = !locked(s) && !falling(s);
  for (let i = 0; i < 4; i++) {
    const y = bellY(s, g, i), since = s._clock - (s._ring[i] ?? -99);
    const swing = Math.sin(since * 14) * 0.5 * Math.exp(-since * 1.8);
    const rung = s._ring[i] !== undefined;
    line(ctx, rung ? "rgba(255,226,160,.5)" : "rgba(255,240,205,.85)", 1.2, lane - (sm ? 13 : 24), y, x, y);
    ctx.fillStyle = "#6a4a2a"; if (i < 3) ctx.fillRect(x - 1, y - (sm ? 11 : 20), g.right + (sm ? 8 : 20) - x, sm ? 2.5 : 4);
    if (since < 0.7) { ctx.strokeStyle = `rgba(255,226,160,${0.8 - since})`; ctx.lineWidth = 2; for (const q of [1, 1.7]) { ctx.beginPath(); ctx.arc(x, y, r * (1 + since * 3 * q), 0, TAU); ctx.stroke(); } }
    if (free && i < 3 && !s._drag) glow(ctx, x, y, r * 2, "rgba(255,206,110,.4)");
    drawBell(ctx, x, i === 3 ? y - r * 1.1 : y + (sm ? 1 : 2), i === s._drag?.i && s._drag.kind === "bell" ? r * 1.15 : r, swing, i < 3 ? "#ffe09a" : "#f3b48a");
    txt(ctx, String(i + 1), x, (i === 3 ? y - r * 1.1 : y) + (sm ? 3 : 6), { size: sm ? 9 : 14, color: "#5e3f0e", align: "center", weight: 800 });
  }
  // the gaps between neighbours
  for (let i = 0; i < 4; i++) {
    const y0 = g.platform + spots[i] * g.S, y1 = g.platform + spots[i + 1] * g.S;
    const bx = lane - (sm ? 30 : 60);
    line(ctx, "rgba(255,226,160,.85)", 1.3, bx + 3, y0 + 1.5, bx, y0 + 1.5, bx, y1 - 1.5, bx + 3, y1 - 1.5);
    const size = sm ? 9 : 13;
    if (y1 - y0 > size * 0.9 || !i) txt(ctx, `${fx(spots[i + 1] - spots[i], 1)}${sm ? "" : " m"}`, bx - 3, i ? (y0 + y1) / 2 : Math.max((y0 + y1) / 2, y0 + (sm ? 10 : 19)), { size, color: "#ffe2a0", align: "right", weight: 700, halo: "rgba(31,63,71,.9)" });
  }
}

function drawBellBoard(ctx, s, g, list) {
  const b = g.board, sm = g.small, run = s._run, h = sm ? 128 : 236;
  slate(ctx, g, b.x, b.y, b.w, h);
  const x = b.x + (sm ? 9 : 18), r = b.x + b.w - (sm ? 9 : 18);
  txt(ctx, sm ? "Các nhịp" : "Mỗi nhịp dài bao lâu?", x, b.y + (sm ? 15 : 24), { size: sm ? 10 : 14, color: "#ffe2a0", weight: 700 });
  const q = list.find(v => v.id === "sound");
  ctx.fillStyle = s.sound ? BRASS : "rgba(238,245,239,.2)"; oval(ctx, q.x, q.y, q.r);
  const u = q.r / 11, c = s.sound ? INK : CHALK;
  ctx.fillStyle = c; poly(ctx, q.x - 6 * u, q.y - 2 * u, q.x - 3 * u, q.y - 2 * u, q.x + 1 * u, q.y - 5.5 * u, q.x + 1 * u, q.y + 5.5 * u, q.x - 3 * u, q.y + 2 * u, q.x - 6 * u, q.y + 2 * u); ctx.fill();
  if (s.sound) { ctx.strokeStyle = c; ctx.lineWidth = 1.4; for (const z of [3, 6]) { ctx.beginPath(); ctx.arc(q.x + u, q.y, z * u, -0.8, 0.8); ctx.stroke(); } } else line(ctx, c, 1.5, q.x + 3.5 * u, q.y - 3 * u, q.x + 7 * u, q.y + 3 * u);
  const from = ["thả → 1", "1 → 2", "2 → 3", "3 → 4"];
  const beats = run ? run.rings.map((t, i) => (run.t >= t - 1e-9 ? t - (run.rings[i - 1] ?? 0) : null)) : [];
  const long = Math.max(1, ...beats.filter(Boolean));
  from.forEach((name, i) => {
    const y = b.y + (sm ? 36 + i * 17 : 62 + i * 34), v = beats[i];
    txt(ctx, name, x, y, { size: sm ? 9.5 : 13.5, color: CHALK });
    if (v && !sm) { ctx.fillStyle = "rgba(255,184,77,.75)"; rr(ctx, x + 60, y - 6, ((r - x - 122) * v) / long, 12, 3); ctx.fill(); }
    txt(ctx, v ? `${fx(v)} s` : "?", r, y, { size: sm ? 11 : 15, color: v ? CHALK : "rgba(238,245,239,.6)", align: "right", weight: 800 });
  });
  const done = run?.done ? rhythm(s, run) : null;
  txt(ctx, done ? (done.ok ? "Đều nhịp!" : "Chưa đều") : sm ? "Dưới đáy: chuông 4" : "Chuông 4 nằm cố định dưới đáy.", x, b.y + h - (sm ? 15 : 24), { size: sm ? 9.5 : 13, color: done?.ok ? "#9ff0c0" : "#ffe2a0", weight: 700 });
}

/** The rings written on a stave: the even beat is ruled in, the notes fall where the bells really rang. */
function drawStave(ctx, s, g) {
  const sm = g.small, x0 = g.pad, y0 = g.stripY + (sm ? 5 : 10), w = g.w - g.pad * 2, h = g.strip - (sm ? 9 : 20);
  ctx.fillStyle = "#fbf3dc"; rr(ctx, x0, y0, w, h, 6); ctx.fill();
  const a = x0 + (sm ? 62 : 128), b = x0 + w - (sm ? 14 : 36);
  const T = fallTime(env(s), "steel"), X = t => a + ((b - a) * t) / (T * 1.02);
  for (let i = 0; i < 5; i++) line(ctx, "rgba(70,56,40,.35)", 1, x0 + 6, y0 + h * (0.2 + i * 0.12), x0 + w - 6, y0 + h * (0.2 + i * 0.12));
  block(ctx, sm ? "Khuông nhạc" : "Khuông nhạc tự ghi lúc chuông kêu", x0 + 6, y0 + 2, sm ? 48 : 104, h - 4, { size: sm ? 9 : 13, color: "#6b4a2a", middle: true });
  for (let i = 0; i <= 4; i++) {
    const x = X((T * i) / 4);
    ctx.setLineDash([3, 3]); line(ctx, i ? "#2f8a72" : "#6b4a2a", 1.4, x, y0 + 4, x, y0 + h * 0.76); ctx.setLineDash([]);
    txt(ctx, i ? `${sm ? "" : "nhịp "}${i}` : "thả", x, y0 + h - (sm ? 6 : 9), { size: sm ? 9 : 12, color: i ? "#1f6b57" : "#6b4a2a", align: "center" });
  }
  s._run?.rings?.forEach((t, i) => {
    if (s._run.t < t - 1e-9) return;
    const x = X(t), y = y0 + h * (0.68 - i * 0.1), k = sm ? 0.62 : 1;
    ctx.fillStyle = CORAL; oval(ctx, x, y, 8 * k, 6 * k, -0.35);
    line(ctx, CORAL, 2.2 * k, x + 7 * k, y - 2, x + 7 * k, y - 22 * k);
    txt(ctx, String(i + 1), x, y + 0.5, { size: sm ? 8 : 10, color: "#fff", align: "center", weight: 800 });
  });
}

// ---------- the shelf ----------
function drawShelf(ctx, s, g) {
  const sm = g.small;
  SHELF.forEach((id, i) => {
    const q = shelfSlot(g, i), o = OBJECTS[id];
    const used = laneIds(s).indexOf(id);
    ctx.fillStyle = "rgba(253,246,227,.14)"; rr(ctx, q.x + 2, q.y + (sm ? 4 : 8), q.w - 4, q.h - (sm ? 8 : 16), sm ? 5 : 10); ctx.fill();
    if (used >= 0) { ctx.strokeStyle = LANE[used]; ctx.lineWidth = sm ? 1.6 : 2.4; ctx.stroke(); }
    if (!(s._drag?.kind === "thing" && s._drag.id === id)) drawThing(ctx, id, q.cx, q.y + g.strip * (sm ? 0.52 : 0.55), sm ? 0.62 : 1.05);
    txt(ctx, o.name, q.cx, q.y + g.strip * (sm ? 0.66 : 0.69), { size: fitSize(ctx, o.name, q.w - 6, sm ? 9.5 : 13, 7.5, 700), color: CREAM, align: "center", weight: 700 });
    txt(ctx, massText(o.mass), q.cx, q.y + g.strip * 0.84, { size: sm ? 9 : 12, color: "#ffe2a0", align: "center" });
  });
  if (locked(s)) { ctx.fillStyle = "rgba(18,46,53,.45)"; ctx.fillRect(0, g.stripY, g.w, g.strip); }
}

function towerScene(ctx, s, g, list) {
  if (g.land) drawLift(ctx, s, g);
  drawInterior(ctx, s, g);
  drawRuler(ctx, s, g);
  drawPads(ctx, s, g);
  if (s.job === "pump") drawTube(ctx, s, g);
  if (s.job === "bells") drawBells(ctx, s, g);
  drawFall(ctx, s, g);
  drawPlatform(ctx, s, g);
  if (s.job === "bells") drawBellBoard(ctx, s, g, list); else drawClocks(ctx, s, g);
  if (s.job === "pump") drawPump(ctx, s, g);
  drawCat(ctx, g.rope.x - (g.small ? 9 : 20), g.platform + 1, g.small ? 0.4 : 0.92, { look: s._look, mood: catMood(s), clock: s._clock, reach: s._pull });
  drawRope(ctx, s, g);
  if (s._drag?.kind === "thing") {
    const d = s._drag;
    const slot = slotUnder(g, d);
    if (slot) { const x = g.lanes[slot - 1]; ctx.strokeStyle = "#ffe2a0"; ctx.setLineDash([5, 4]); ctx.lineWidth = 2; rr(ctx, x - (g.small ? 24 : 46), g.platform - (g.small ? 30 : 54), g.small ? 48 : 92, g.small ? 34 : 60, 8); ctx.stroke(); ctx.setLineDash([]); }
  }
  ctx.fillStyle = down(ctx, g.stripY, g.h, "#1d434b", "#122e35"); ctx.fillRect(0, g.stripY, g.w, g.h - g.stripY);
  ctx.fillStyle = BRASS; ctx.fillRect(0, g.stripY, g.w, g.small ? 1.5 : 2.5);
  if (s.job === "pump") drawTries(ctx, s, g); else if (s.job === "bells") drawStave(ctx, s, g); else drawShelf(ctx, s, g);
  if (s._drag?.kind === "thing") drawThing(ctx, s._drag.id, s._drag.x, s._drag.y + tallOf(s._drag.id) * 0.5, thingScale(g) * 1.2);
}
const slotUnder = (g, d) => {
  if (d.y > g.floor || d.x < g.left - 30 || d.x > g.right + 30) return 0;
  return Math.abs(d.x - g.lanes[0]) <= Math.abs(d.x - g.lanes[1]) ? 1 : 2;
};
const catMood = s => (s._met ? "happy" : falling(s) && !s._run.jump && s._run.t > 0.05 ? "wow" : "calm");

// ---------- the well ----------
function paintSoil(ctx, w, h) {
  const bands = [["#6b8f4a", 0, 0.03], ["#8a5a33", 0.03, 0.2], ["#a06f42", 0.2, 0.44], ["#8b6a52", 0.44, 0.7], ["#6c5a55", 0.7, 1.01]];
  bands.forEach(([c, a, b], n) => {
    ctx.fillStyle = c; ctx.beginPath(); ctx.moveTo(0, h * b + 30); ctx.lineTo(0, h * a);
    for (let x = 0; x <= w + 10; x += 10) ctx.lineTo(x, h * a + (n > 1 ? Math.sin(x / 60 + n * 2) * h * 0.012 : 0));
    ctx.lineTo(w, h * b + 30); ctx.fill();
  });
  for (let i = 0; i < (w * h) / 1500; i++) {
    const x = rnd(i, 1) * w, y = h * (0.06 + rnd(i, 2) * 0.93), q = 1.5 + rnd(i, 3) * 6;
    ctx.fillStyle = i % 3 ? "rgba(50,30,20,.16)" : "rgba(255,230,190,.14)"; oval(ctx, x, y, q * 1.4, q, rnd(i, 4) * 3);
  }
  ctx.strokeStyle = "rgba(60,36,20,.5)"; ctx.lineWidth = 2; // roots
  for (let i = 0; i < w / 70; i++) { const x = rnd(i, 31) * w; ctx.lineWidth = 2; ctx.beginPath(); ctx.moveTo(x, h * 0.02); ctx.quadraticCurveTo(x + 10, h * 0.07, x + (rnd(i, 32) - 0.5) * 40, h * (0.08 + rnd(i, 33) * 0.06)); ctx.stroke(); }
}

/** Things buried beside the well: an ammonite, an old jar, a mole asleep in its burrow. */
function paintBuried(ctx, w, h, small) {
  const u = small ? 0.42 : 1;
  pin(ctx, w * (small ? 0.12 : 0.14), h * 0.8, u, c => {
    c.fillStyle = "#c9b48f"; oval(c, 0, 0, 34); c.strokeStyle = "#7d674a"; c.lineWidth = 4; c.beginPath();
    for (let a = 0; a < 17; a += 0.2) { const r = 32 * Math.exp(-a * 0.14); c.lineTo(Math.cos(a) * r, Math.sin(a) * r); } c.stroke();
    for (let i = 0; i < 15; i++) { const a = i * 0.42; line(c, "rgba(125,103,74,.6)", 2, Math.cos(a) * 22, Math.sin(a) * 22, Math.cos(a) * 31, Math.sin(a) * 31); }
  });
  pin(ctx, w * (small ? 0.13 : 0.2), h * 0.34, u, c => {
    c.rotate(0.3); c.fillStyle = "#5f86a6"; oval(c, 0, 0, 24, 28); rr(c, -13, -38, 26, 14, 4); c.fill(); c.fillStyle = "#4b6d8a"; rr(c, -17, -42, 34, 7, 3); c.fill();
    c.strokeStyle = "#dcebf5"; c.lineWidth = 2.4; c.beginPath(); for (let i = -20; i <= 20; i += 2) c.lineTo(i, 2 + Math.sin(i / 3) * 4); c.stroke();
    c.fillStyle = "#ffd36e"; oval(c, -4, -40, 5, 3); oval(c, 5, -42, 5, 3);
  });
  if (small) return;
  pin(ctx, w * 0.82, h * 0.52, 1, c => {
    c.fillStyle = "#4d3527"; oval(c, 0, 0, 74, 40); c.beginPath(); c.moveTo(50, -26); c.quadraticCurveTo(120, -60, 150, -40); c.lineTo(150, -10); c.quadraticCurveTo(110, -20, 60, 10); c.fill();
    c.fillStyle = "#c99a3c"; oval(c, -6, 28, 52, 9);
    c.fillStyle = "#4a4657"; oval(c, 0, 10, 40, 22); oval(c, -34, 14, 19, 15); c.fillStyle = "#e9a7a0"; oval(c, -53, 16, 5, 4); oval(c, -28, 28, 8, 4); oval(c, 6, 30, 8, 4);
    c.strokeStyle = "#e8e2f2"; c.lineWidth = 2; c.beginPath(); c.arc(-38, 10, 4, 0.2, Math.PI - 0.2); c.stroke();
    txt(c, "z", -58, -8, { size: 13, color: "#ffe2a0", weight: 800 }); txt(c, "z", -48, -20, { size: 17, color: "#ffe2a0", weight: 800 });
  });
}

const ropeY = (s, g) => g.ground + s.rope * g.S;
function wellScene(ctx, s, g) {
  const sm = g.small, x = g.x, w = g.half, run = s._run, depth = depthOf(s);
  picture(ctx, g, "sky", 0, g.top, g.w, g.ground - g.top + 4, paintTown);
  const th = sm ? 40 : 100; // the foot of the tower
  const tx = g.w * (sm ? 0.14 : 0.13), tw = sm ? 30 : 74;
  ctx.fillStyle = across(ctx, tx - tw, tx + tw, "#d9c7a4", "#efe2c4", "#a8916d"); ctx.fillRect(tx - tw, g.top, tw * 2, g.ground - g.top);
  for (let i = 0; i < 16; i++) { ctx.fillStyle = "rgba(110,84,52,.2)"; ctx.fillRect(tx - tw + rnd(i, 3) * tw * 1.7, g.top + rnd(i, 4) * (th + 20), tw * 0.3, sm ? 1.4 : 3); }
  ctx.fillStyle = "#5a3d24"; ctx.beginPath(); ctx.arc(tx, g.ground - th * 0.55, tw * 0.38, Math.PI, 0); ctx.rect(tx - tw * 0.38, g.ground - th * 0.55, tw * 0.76, th * 0.55 + 2); ctx.fill();
  ctx.fillStyle = BRASS; oval(ctx, tx + tw * 0.22, g.ground - th * 0.3, sm ? 1.6 : 3.4);
  picture(ctx, g, "soil", 0, g.ground, g.w, g.bottom - g.ground, (q, W, H) => { paintSoil(q, W, H); paintBuried(q, W, H, sm); });

  // the shaft: lined with stone, and dark below the first metres
  ctx.fillStyle = "#b7a27d"; ctx.fillRect(x - w - (sm ? 5 : 10), g.ground, (w + (sm ? 5 : 10)) * 2, g.bottom - g.ground);
  for (let y = g.ground, i = 0; y < g.bottom; y += sm ? 9 : 17, i++) for (const q of [-1, 1]) line(ctx, "rgba(80,58,34,.5)", 1, x + q * w, y, x + q * (w + (sm ? 5 : 10)), y);
  ctx.fillStyle = "#39525a"; ctx.fillRect(x - w, g.ground, w * 2, g.bottom - g.ground);
  for (let y = g.ground + 4, i = 0; y < g.bottom; y += sm ? 9 : 17, i++) line(ctx, "rgba(10,24,30,.45)", 1, x - w, y, x + w, y);
  const solved = s._bucket?.done && s._bucket.met;
  if (!solved) { const q = 4 * g.S; ctx.fillStyle = down(ctx, g.ground, g.ground + q, "rgba(5,14,20,.1)", "rgba(5,14,20,1)"); ctx.fillRect(x - w, g.ground, w * 2, q + 1); ctx.fillStyle = "rgb(5,14,20)"; ctx.fillRect(x - w, g.ground + q, w * 2, g.bottom - g.ground - q); }
  else {
    const wy = g.ground + depth * g.S;
    ctx.fillStyle = down(ctx, wy, g.bottom, "#3fa3c9", "#114a6b"); ctx.fillRect(x - w, wy, w * 2, g.bottom - wy);
    line(ctx, "rgba(220,246,255,.9)", 1.6, x - w, wy + Math.sin(s._clock * 2), x, wy - Math.sin(s._clock * 2) * 2, x + w, wy + Math.sin(s._clock * 2));
    const lx = x - w - (sm ? 14 : 28);
    line(ctx, "#ffe2a0", 1.6, lx - 4, g.ground, lx + 4, g.ground); line(ctx, "#ffe2a0", 1.6, lx, g.ground, lx, wy); line(ctx, "#ffe2a0", 1.6, lx - 4, wy, lx + 4, wy);
    tag(ctx, `sâu ${fx(depth, 1)} m`, lx, (g.ground + wy) / 2, { size: sm ? 10 : 14, fill: "#ffe2a0" });
  }

  // the tape beside the well
  const rx = g.rulerX, step = sm ? (s.part ? 10 : 5) : 5, size = sm ? 9 : 12;
  line(ctx, CREAM, sm ? 1.6 : 2.4, rx, g.ground, rx, g.bottom - 4);
  for (let d = 0; g.ground + d * g.S < g.bottom - 5; d += step / 5) {
    const main = Math.abs(d / step - Math.round(d / step)) < 1e-6, y = g.ground + d * g.S;
    line(ctx, CREAM, main ? 1.8 : 0.8, rx, y, rx + (main ? (sm ? 7 : 12) : sm ? 3 : 6), y);
    if (main && !(Math.abs(y - ropeY(s, g)) < (sm ? 18 : 25) && s.timed && !s._bucket?.met)) txt(ctx, `${d} m`, rx + (sm ? 10 : 17), y + (d ? 0 : size * 0.7), { size, color: CREAM, halo: "rgba(80,50,30,.75)" });
  }
  // the bucket on its rope
  const b = s._bucket, low = b ? easeOut(Math.min(1, b.t)) * b.to : 0;
  const top = g.ground - (sm ? 44 : 104);
  const by = solved ? g.ground + (depth + 0.4) * g.S : b ? g.ground + low * g.S : g.ground - (sm ? 6 : 16);
  if (b && !solved) glow(ctx, x, Math.min(by, g.bottom - 10), sm ? 34 : 74, b.sunk ? "rgba(60,150,200,.55)" : "rgba(255,206,110,.6)");
  if (run && !run.done) {
    const m = motion(run.env, "stone", run.t);
    if (m.fallen * g.S < 5 * g.S) drawThing(ctx, "stone", x, g.ground - (sm ? 8 : 20) + m.fallen * g.S, sm ? 0.6 : 1, s._clock * 2, clamp(1.3 - m.fallen / 4, 0, 1));
  }
  // well head: rim, posts, roof
  ctx.fillStyle = down(ctx, g.ground - (sm ? 12 : 28), g.ground + 3, "#d8c8a6", "#96825e"); 
  for (const q of [-1, 1]) { rr(ctx, q < 0 ? x - w - (sm ? 9 : 20) : x + w - 1, g.ground - (sm ? 12 : 28), sm ? 10 : 21, sm ? 14 : 31, 3); ctx.fill(); }
  ctx.fillStyle = down(ctx, g.ground - (sm ? 8 : 20), g.ground, "#7d7059", solved ? "#39525a" : "#1c2a2e"); ctx.fillRect(x - w, g.ground - (sm ? 8 : 20), w * 2, sm ? 8 : 20); // the far side of the rim
  for (const q of [-1, 1]) line(ctx, "#7a5228", sm ? 3 : 6, x + q * (w + (sm ? 3 : 8)), g.ground - (sm ? 11 : 26), x + q * (w + (sm ? 3 : 8)), top);
  line(ctx, "#8c6032", sm ? 3 : 6, x - w - (sm ? 5 : 12), top + (sm ? 6 : 12), x + w + (sm ? 5 : 12), top + (sm ? 6 : 12));
  ctx.fillStyle = down(ctx, top - (sm ? 14 : 34), top + 4, "#d9603f", "#a53c28"); poly(ctx, x - w - (sm ? 16 : 34), top + (sm ? 3 : 6), x, top - (sm ? 14 : 34), x + w + (sm ? 16 : 34), top + (sm ? 3 : 6)); ctx.fill();
  const bx = x + (b ? 0 : w * 0.45);
  line(ctx, "#e8d5a6", sm ? 1.2 : 2, bx, top + (sm ? 6 : 12), bx, by - (sm ? 9 : 18));
  if (by < g.bottom - 2) { ctx.fillStyle = across(ctx, bx - 10, bx + 10, "#a87843", "#7a5228"); const k = sm ? 0.55 : 1; poly(ctx, bx - 10 * k, by - 16 * k, bx + 10 * k, by - 16 * k, bx + 7.5 * k, by, bx - 7.5 * k, by); ctx.fill(); line(ctx, "#ffd36e", 1.4, bx - 9 * k, by - 10 * k, bx + 9 * k, by - 10 * k); }
  if (!s.timed && !falling(s)) drawThing(ctx, "stone", x - w - (sm ? 4 : 9), g.ground - (sm ? 12 : 28), sm ? 0.62 : 1.05);
  drawCat(ctx, x - w - (sm ? 26 : 58), g.ground + 1, sm ? 0.42 : 0.98, { look: s._look, mood: catMood(s), clock: s._clock, reach: run && !run.done ? 1 : 0 });
  const boom = s._clock - (s._boom ?? -99);
  if (boom < 2.6 && !b) {
    const a = clamp(2.6 - boom, 0, 1);
    ctx.save(); ctx.globalAlpha = a;
    for (const q of [0, 0.35, 0.7]) { ctx.strokeStyle = "#dff3ff"; ctx.lineWidth = 2; ctx.beginPath(); ctx.arc(x, g.ground + 6, w * (0.4 + ((boom * 1.6 + q) % 1) * 1.1), Math.PI * 1.15, Math.PI * 1.85); ctx.stroke(); }
    tag(ctx, "Tõm!", x, top - (sm ? 5 : 4), { size: (sm ? 13 : 24) * (1 + 0.25 * Math.exp(-boom * 6)), fill: "#dff3ff", color: "#135a7d" });
    ctx.restore();
  }
  // the pointer on the tape: this is what the learner drags
  if (s.timed && !b?.met) {
    const y = ropeY(s, g), h = sm ? 22 : 34, tw2 = sm ? 78 : 136, on = !b || b.done;
    if (on && !s._drag) glow(ctx, rx + tw2 * 0.4, y, tw2 * 0.62, "rgba(255,206,110,.45)");
    ctx.fillStyle = down(ctx, y - h / 2, y + h / 2, "#ffd982", "#d99a35"); poly(ctx, rx - 2, y, rx + (sm ? 9 : 14), y - h / 2, rx + tw2, y - h / 2, rx + tw2, y + h / 2, rx + (sm ? 9 : 14), y + h / 2); ctx.fill(); ctx.strokeStyle = "#7a5316"; ctx.lineWidth = 1.3; ctx.stroke();
    txt(ctx, `${sm ? "" : "dây "}${fx(s.rope, 1)} m`, rx + (sm ? 12 : 20), y + 0.5, { size: sm ? 11.5 : 16, weight: 800 });
    const ax = rx + tw2 - (sm ? 9 : 14), a = sm ? 3.4 : 5;
    for (const q of [-1, 1]) { poly(ctx, ax - a, y + q * a * 0.5, ax + a, y + q * a * 0.5, ax, y + q * a * 1.9); ctx.fillStyle = "#5e3f0e"; ctx.fill(); }
  }
}

function drawWellStrip(ctx, s, g) {
  const sm = g.small, x0 = g.pad + (sm ? 108 : 206), y0 = g.stripY + (sm ? 8 : 18), h = g.strip - (sm ? 16 : 36);
  const w = sm ? 74 : 150, run = s._run;
  ctx.fillStyle = "#0c2026"; rr(ctx, x0, y0, w, h, sm ? 7 : 12); ctx.fill(); ctx.strokeStyle = BRASS; ctx.lineWidth = sm ? 1.6 : 2.6; ctx.stroke();
  const t = s.timed ? watch(depthOf(s)) : run ? run.t : 0;
  txt(ctx, `${fx(t)} s`, x0 + w / 2, y0 + h * 0.4, { size: sm ? 17 : 32, color: "#9ff0c0", align: "center", weight: 800 });
  txt(ctx, "lúc nghe “tõm”", x0 + w / 2, y0 + h * 0.8, { size: sm ? 8.5 : 12, color: "rgba(238,245,239,.8)", align: "center" });
  const x = x0 + w + (sm ? 9 : 22), rw = g.w - g.pad - x;
  const lines = s.part === 0
    ? ["Rơi trong 1 s: 4,9 m", `Rơi trong 2 s: ${s._bucket?.met ? "19,6 m" : "? m"}`]
    : ["Quãng đường rơi = 4,9 × t × t", `Tiếng đi ${SOUND} m mỗi giây`];
  lines.forEach((l, i) => txt(ctx, l, x, y0 + h * (0.28 + i * 0.46), { size: fitSize(ctx, l, rw, sm ? 11 : 19, 8.5, 700), color: i ? "#ffe2a0" : CREAM, weight: 700 }));
}

// ---------- the cart ----------
function cartScene(ctx, s, g) {
  const sm = g.small, run = s._run, X = d => g.x - d * g.S;
  picture(ctx, g, "town", 0, g.top, g.w, g.ground - g.top + 4, paintTown);
  // the tower stands to the right of the landing spot
  const face = g.x + (sm ? 26 : 54), wy = g.ground - s.window * g.S;
  ctx.fillStyle = across(ctx, face, g.w, "#efe2c4", "#cdb88f", "#a8916d"); ctx.fillRect(face, g.top, g.w - face, g.ground - g.top);
  const bh = sm ? 11 : 24;
  for (let y = g.ground, r = 0; y > g.top; y -= bh, r++) { line(ctx, "rgba(110,84,52,.22)", 1, face, y, g.w, y); for (let c = 0; c < 6; c++) if (rnd(r, c) > 0.5) line(ctx, "rgba(110,84,52,.22)", 1, face + rnd(r, c + 7) * (g.w - face), y, face + rnd(r, c + 7) * (g.w - face), y - bh); }
  for (let i = 0; i < 3; i++) cloud(ctx, ((rnd(i, 5) * face + s._clock * (4 + i * 2)) % (face + 160)) - 80, g.top + (g.ground - g.top) * (0.12 + i * 0.15), (sm ? 15 : 40) * (1 - i * 0.2), 0.6);
  if (s.window > 16 && !(run?.done && cartAt(run, run.t) < -2)) { // the lower window that the question compares with, unless the cart has stopped in front of it
    const q = sm ? 10 : 22, lx = face + (sm ? 24 : 52), ly = g.ground - 4.9 * g.S;
    ctx.fillStyle = "#3b4a55"; ctx.beginPath(); ctx.arc(lx, ly - q, q * 0.7, Math.PI, 0); ctx.rect(lx - q * 0.7, ly - q, q * 1.4, q); ctx.fill();
    ctx.fillStyle = "#d5c19a"; ctx.fillRect(lx - q, ly, q * 2, sm ? 2 : 4);
    txt(ctx, "4,9 m", lx, ly + (sm ? 9 : 16), { size: sm ? 9.5 : 13, color: "#6b4a2a", align: "center", weight: 700 });
  }
  // the window with its ledge, where Miu waits
  const ww = sm ? 34 : 78, whh = sm ? 34 : 80;
  ctx.fillStyle = "#2f4a50"; ctx.beginPath(); ctx.arc(face + ww * 0.62, wy - whh * 0.62, ww * 0.42, Math.PI, 0); ctx.rect(face + ww * 0.2, wy - whh * 0.62, ww * 0.84, whh * 0.62); ctx.fill();
  glow(ctx, face + ww * 0.62, wy - whh * 0.4, ww * 0.6, "rgba(255,206,120,.5)");
  ctx.save(); ctx.beginPath(); ctx.rect(0, g.top, g.w, wy - g.top); ctx.clip();
  drawCat(ctx, face + ww * 0.55, wy + 1, sm ? 0.36 : 0.86, { look: s._look, mood: catMood(s), clock: s._clock, flip: -1, reach: run ? 0 : 0.2 });
  ctx.restore();
  ctx.fillStyle = down(ctx, wy, wy + (sm ? 5 : 10), "#c98f4d", "#7f5226"); rr(ctx, g.x - (sm ? 4 : 8), wy, face + ww - g.x, sm ? 5 : 10, 2); ctx.fill();
  poly(ctx, face, wy + (sm ? 5 : 10), face, wy + (sm ? 16 : 36), g.x + (sm ? 8 : 16), wy + (sm ? 5 : 10)); ctx.fillStyle = "#7f5226"; ctx.fill();
  // how high
  const hx = Math.min(g.w - (sm ? 9 : 20), face + ww * 1.05 + (sm ? 14 : 40));
  line(ctx, CORAL, 1.6, hx - 4, wy, hx + 4, wy); line(ctx, CORAL, 1.6, hx, wy, hx, g.ground); line(ctx, CORAL, 1.6, hx - 4, g.ground, hx + 4, g.ground);
  tag(ctx, `${fx(s.window, 1)} m`, Math.min(hx, g.w - (sm ? 24 : 44)), (wy + g.ground) / 2, { size: sm ? 10.5 : 15, fill: CREAM, color: "#a5321a" });
  // the road
  ctx.fillStyle = down(ctx, g.ground, g.bottom, "#c9a56b", "#8c6a3c"); ctx.fillRect(0, g.ground, g.w, g.bottom - g.ground);
  ctx.fillStyle = "rgba(255,244,214,.5)"; ctx.fillRect(0, g.ground, g.w, 1.5);
  for (let i = 0; i < 26; i++) { ctx.fillStyle = "rgba(90,60,30,.2)"; oval(ctx, rnd(i, 1) * g.w, g.ground + 6 + rnd(i, 2) * (g.bottom - g.ground - 8), 4, 1.6); }
  for (let d = 0; d <= CART.start - 1; d++) line(ctx, "rgba(80,50,24,.65)", 1, X(d), g.ground, X(d), g.ground + (d % 5 ? 4 : 8));
  // where it comes down
  ctx.fillStyle = CORAL; const q = sm ? 4 : 7; poly(ctx, g.x - q, g.ground + q * 1.7, g.x + q, g.ground + q * 1.7, g.x, g.ground + 1); ctx.fill();
  ctx.setLineDash([3, 5]); line(ctx, "rgba(217,72,43,.55)", 1.2, g.x, wy + 4, g.x, g.ground); ctx.setLineDash([]);
  // the cart and its driver
  const t = run ? run.t : 0, over = run?.done ? s._clock - s._splat : 0;
  const caught = run?.done && s._met;
  const d = run ? cartAt(run, t) : CART.start; // it stops where it was when the melon landed, so that the miss can be seen
  const cx = X(d), L = CART.half * g.S, moving = falling(s);
  const k = sm ? 0.62 : 1.15;
  {
    const bob = moving ? Math.abs(Math.sin(s._clock * 9)) * (sm ? 0.7 : 1.4) : 0;
    drawMouse(ctx, cx - L - 19 * k, g.ground, k, moving ? s._clock * 13 : 0);
    const wh = sm ? 5 : 10, box = sm ? 8 : 16;
    ctx.fillStyle = "#e7c25a"; ctx.beginPath(); ctx.moveTo(cx - L, g.ground - wh - box + 1 - bob);
    ctx.quadraticCurveTo(cx - L * 0.7, g.ground - wh - box - (sm ? 9 : 19) - bob, cx, g.ground - wh - box - (sm ? 8 : 17) - bob); ctx.quadraticCurveTo(cx + L * 0.7, g.ground - wh - box - (sm ? 9 : 19) - bob, cx + L, g.ground - wh - box + 1 - bob); ctx.fill();
    for (let i = 0; i < 12; i++) { const sx = cx - L * 0.85 + rnd(i, 1) * L * 1.6, sy = g.ground - wh - box - 2 - rnd(i, 2) * (sm ? 5 : 11); line(ctx, i % 2 ? "#b78a2c" : "#fff0b0", 1, sx, sy, sx + (rnd(i, 3) - 0.5) * 12, sy - 4); }
    if (caught) drawThing(ctx, "melon", X(0), g.ground - wh - box - (sm ? 2 : 6), thingScale(g));
    ctx.fillStyle = down(ctx, g.ground - wh - box, g.ground - wh, "#b2602f", "#7c3d1a"); rr(ctx, cx - L, g.ground - wh - box - bob, L * 2, box, 2); ctx.fill();
    for (const z of [-0.55, 0.55]) { ctx.fillStyle = "#4c2f18"; oval(ctx, cx + L * z, g.ground - wh, wh); ctx.fillStyle = BRASS; oval(ctx, cx + L * z, g.ground - wh, wh * 0.36); line(ctx, "#c98f4d", 1, cx + L * z - Math.cos(cx / wh) * wh * 0.8, g.ground - wh - Math.sin(cx / wh) * wh * 0.8, cx + L * z + Math.cos(cx / wh) * wh * 0.8, g.ground - wh + Math.sin(cx / wh) * wh * 0.8); }
  }
  // the melon
  if (!run || t < run.go) drawThing(ctx, "melon", g.x, wy, thingScale(g));
  else if (!run.done) {
    for (const y of strobe(run.env, "melon", 0.25, t - run.go)) drawThing(ctx, "melon", g.x, wy + y * g.S, thingScale(g) * 0.8, 0, 0.28);
    drawThing(ctx, "melon", g.x, wy + motion(run.env, "melon", t - run.go).fallen * g.S, thingScale(g), (t - run.go) * 2);
  } else if (!caught) {
    const e = Math.min(1, over * 4), z = sm ? 0.6 : 1;
    ctx.fillStyle = "#e0475a"; oval(ctx, g.x, g.ground + 1, 30 * z * e, 7 * z * e);
    for (let i = 0; i < 9; i++) { const a = Math.PI + (i / 8) * Math.PI, r = (18 + rnd(i, 4) * 26) * z * e; ctx.fillStyle = i % 3 ? "#e0475a" : "#2f8a42"; oval(ctx, g.x + Math.cos(a) * r, g.ground + Math.sin(a) * r * 0.5 * (1 - Math.min(1, over * 0.8) * 0.8), 4.5 * z, 3 * z, a); }
  }
  // the flag, and how far it stands from the landing spot
  const fxx = X(s.flag), tall = sm ? 34 : 70, on = !locked(s) && !falling(s);
  if (on && !s._drag) glow(ctx, fxx, g.ground - tall * 0.75, sm ? 22 : 42, "rgba(255,206,110,.7)");
  line(ctx, "#5a3d24", sm ? 2 : 3.6, fxx, g.ground + 2, fxx, g.ground - tall);
  const wv = Math.sin(s._clock * 3) * (sm ? 1.5 : 3), fw = sm ? 17 : 34, fh = sm ? 13 : 26;
  ctx.fillStyle = CORAL; ctx.beginPath(); ctx.moveTo(fxx, g.ground - tall); ctx.quadraticCurveTo(fxx - fw * 0.5, g.ground - tall - wv, fxx - fw, g.ground - tall + 2 + wv); ctx.lineTo(fxx - fw * 0.75, g.ground - tall + fh / 2 + wv); ctx.lineTo(fxx - fw, g.ground - tall + fh + wv); ctx.quadraticCurveTo(fxx - fw * 0.5, g.ground - tall + fh - wv, fxx, g.ground - tall + fh); ctx.fill();
  const dy = g.ground + (sm ? 20 : 37);
  line(ctx, INK, 1.6, fxx, dy - 5, fxx, dy + 5); line(ctx, INK, 1.6, g.x, dy - 5, g.x, dy + 5); line(ctx, INK, 1.6, fxx, dy, g.x, dy);
  tag(ctx, locked(s) ? "cách ? m" : `cách ${fx(s.flag, 1)} m`, clamp((fxx + g.x) / 2, sm ? 40 : 70, g.w), dy, { size: sm ? 10.5 : 15 });
  if (run?.done && !caught) tag(ctx, `${d > 0 ? "còn" : "đã qua"} ${missText(run)}`, clamp(cx, sm ? 40 : 80, g.w - (sm ? 40 : 80)), g.ground - (sm ? 43 : 88), { size: sm ? 10.5 : 15, color: "#a5321a" });
  const v = `${nice(s.cartSpeed)} m/s`;
  if (!run) { const ax = X(CART.start) + L + (sm ? 3 : 8), ay = g.ground - (sm ? 10 : 20); line(ctx, "#135a7d", sm ? 2.4 : 4, ax, ay, ax + (sm ? 16 : 40), ay); poly(ctx, ax + (sm ? 22 : 52), ay, ax + (sm ? 14 : 38), ay - (sm ? 4 : 8), ax + (sm ? 14 : 38), ay + (sm ? 4 : 8)); ctx.fillStyle = "#135a7d"; ctx.fill(); tag(ctx, v, X(CART.start) + (sm ? 8 : 10), g.ground - (sm ? 50 : 96), { size: sm ? 10.5 : 15, color: "#135a7d", align: "center" }); }
}

function drawCartStrip(ctx, s, g) {
  const sm = g.small, x0 = g.pad + (sm ? 108 : 206), w = g.w - g.pad - x0, cw = (w - (sm ? 5 : 12)) / 2, y = g.stripY + (sm ? 6 : 12), h = g.strip - (sm ? 12 : 24);
  const run = s._run, T = run && run.t > run.go ? Math.min(run.t - run.go, run.T) : null;
  const card = (x, on, head, a, b) => {
    ctx.fillStyle = on ? "#fdf6e3" : "rgba(253,246,227,.16)"; rr(ctx, x, y, cw, h, sm ? 6 : 10); ctx.fill();
    const c = on ? INK : CREAM;
    [head, a, b].forEach((t, i) => txt(ctx, t, x + (sm ? 6 : 14), y + h * (0.2 + i * 0.31), { size: fitSize(ctx, t, cw - (sm ? 9 : 22), sm ? 10.5 : 16, 8, i ? 600 : 800), color: i ? c : on ? "#a5321a" : "#ffe2a0", weight: i ? 600 : 800 }));
  };
  card(x0, false, "Cửa sổ 4,9 m, xe 3 m/s", "rơi mất 1,00 s", "thả khi xe cách 3 m");
  card(x0 + cw + (sm ? 5 : 12), true, `Cửa sổ ${fx(s.window, 1)} m, xe ${nice(s.cartSpeed)} m/s`, `rơi mất ${T === null ? "?" : fx(T)} s`, s._met ? `thả khi xe cách ${fx(s.flag, 1)} m: trúng` : "thả khi xe cách ? m");
}

// ---------- the jump ----------
function cloud(ctx, x, y, r, alpha) {
  ctx.fillStyle = `rgba(255,255,255,${alpha})`;
  oval(ctx, x, y, r, r * 0.42); oval(ctx, x - r * 0.5, y + r * 0.1, r * 0.55, r * 0.34); oval(ctx, x + r * 0.45, y + r * 0.06, r * 0.62, r * 0.38); oval(ctx, x + r * 0.05, y - r * 0.26, r * 0.5, r * 0.4);
}
function drawBalloon(ctx, x, y, k, front) { // origin: under the basket; the basket is drawn apart, so that Miu can stand in it
  ctx.save(); ctx.translate(x, y); ctx.scale(k, k);
  if (front) { ctx.fillStyle = down(ctx, -28, 0, "#c98f4d", "#7f5226"); rr(ctx, -20, -28, 40, 28, 4); ctx.fill(); for (const q of [-20, -13, -6]) line(ctx, "rgba(80,48,20,.4)", 1, -19, q, 19, q); line(ctx, "#ffe2a0", 3.4, -20, -27, 20, -27); ctx.restore(); return; }
  for (const q of [-1, 1]) line(ctx, "#6b4a2a", 1.6, q * 15, -26, q * 24, -58);
  const R = 62;
  ctx.save();
  ctx.beginPath(); ctx.arc(0, -120, R, Math.PI * 0.86, Math.PI * 0.14); ctx.quadraticCurveTo(34, -72, 20, -56); ctx.lineTo(-20, -56); ctx.quadraticCurveTo(-34, -72, -58, -98); ctx.closePath(); ctx.clip();
  ["#e4572e", "#ffd36e", "#2f8a72", "#ffd36e", "#e4572e"].forEach((c, i) => { ctx.fillStyle = c; ctx.beginPath(); ctx.ellipse(0, -120, R * (1.02 - i * 0.21), R * 1.12, 0, 0, TAU); ctx.fill(); ctx.fillRect(-R * (1.02 - i * 0.21) * 0.9, -100, R * (1.02 - i * 0.21) * 1.8, 50); });
  ctx.fillStyle = "rgba(255,255,255,.25)"; oval(ctx, -26, -146, 13, 26, 0.4);
  ctx.restore();
  ctx.restore();
}

function force(ctx, x, y, len, color, text, sm, side) { // len > 0 points down
  if (Math.abs(len) < 3) return;
  const q = Math.sign(len), a = sm ? 5 : 9;
  line(ctx, color, sm ? 3 : 5, x, y, x, y + len - q * a);
  poly(ctx, x, y + len, x - a, y + len - q * a * 1.5, x + a, y + len - q * a * 1.5); ctx.fillStyle = color; ctx.fill();
  tag(ctx, text, x + side * (sm ? 7 : 12), y + len - q * (sm ? 3 : 4), { size: sm ? 10 : 14.5, color, align: side > 0 ? "left" : "right" });
}

function chuteScene(ctx, s, g) {
  const sm = g.small, run = s._run, t = run ? run.t : 0;
  const m = run ? run.jump.at(t) : { v: 0, h: JUMP.height, y: 0, drag: 0, acc: G };
  const { x, y } = g.cat;
  const openT = run?.jump.openAt ?? null;
  const open = openT === null ? 0 : clamp((t - openT) / JUMP.opening, 0, 1);
  const k = sm ? 0.62 : 1.3, feet = 36 * k;
  const up = v => y + feet + (m.h - v) * g.S; // height above the ground → px; heights are those of Miu's feet
  ctx.fillStyle = down(ctx, g.top, g.bottom, "#4f9cc4", "#9ed0dd", "#dcefe4"); ctx.fillRect(0, g.top, g.w, g.bottom - g.top);
  glow(ctx, g.w * 0.2, g.top + 30, sm ? 80 : 200, "rgba(255,246,200,.8)");
  const span = (g.bottom - g.top) * 1.3;
  for (let i = 0; i < 9; i++) { // clouds slide past at a third of the speed: they are far away
    const cy = g.top + ((((rnd(i, 1) * span - m.y * g.S * 0.33) % span) + span) % span) - span * 0.12;
    const over = m.h < 60 ? clamp(m.h / 60, 0, 1) : 1;
    cloud(ctx, g.alti.x + rnd(i, 2) * (g.w - g.alti.x), cy, (sm ? 18 : 42) * (0.6 + rnd(i, 3) * 0.8), 0.65 * over);
  }
  const gy = up(0);
  if (gy < g.bottom + 160) { // the ground comes up
    const h0 = sm ? 60 : 150;
    if (gy - h0 < g.bottom) picture(ctx, g, "field", 0, gy - h0, g.w, h0 + (sm ? 90 : 220), (q, w, h) => {
      const f = h0 / h;
      const hill = (b, a, c, n) => { q.fillStyle = c; q.beginPath(); q.moveTo(0, h); for (let i = 0; i <= w + 8; i += 8) q.lineTo(i, h * b - a * Math.sin(i / 70 + n) - a); q.lineTo(w, h); q.fill(); };
      hill(f * 0.55, h0 * 0.12, "#8fbdb8", 1); hill(f * 0.8, h0 * 0.09, "#5f9a96", 3); hill(f * 0.97, 2, "#4f8a5f", 2);
      q.fillStyle = down(q, h0 - 4, h, "#6da45c", "#3f7a48"); q.fillRect(0, h0 - 3, w, h);
      for (let i = 0; i < 40; i++) { q.fillStyle = "rgba(255,255,255,.14)"; oval(q, rnd(i, 1) * w, h0 + 5 + rnd(i, 2) * (h - h0), 8, 2); }
    });
    const T = g.w > 640 ? g.w * 0.2 : g.alti.x + 34;
    if (!sm) drawTower(ctx, T + 60, gy, gy - 20 * g.S, 22, false);
    const hw = sm ? 26 : 56; // a stack of straw, so that nobody gets hurt
    ctx.fillStyle = down(ctx, gy - hw * 0.5, gy, "#f3d67a", "#c99a3c"); ctx.beginPath(); ctx.moveTo(x - hw, gy + 2); ctx.quadraticCurveTo(x - hw * 0.8, gy - hw * 0.42, x, gy - hw * 0.45); ctx.quadraticCurveTo(x + hw * 0.8, gy - hw * 0.42, x + hw, gy + 2); ctx.fill();
    for (let i = 0; i < 16; i++) line(ctx, i % 2 ? "#b78a2c" : "#fff0b0", 1, x - hw * 0.8 + rnd(i, 1) * hw * 1.6, gy - rnd(i, 2) * hw * 0.3, x - hw * 0.8 + rnd(i, 1) * hw * 1.6 + 7, gy - rnd(i, 2) * hw * 0.3 - 5);
  }
  const by = up(JUMP.height);
  const bx = x - (run ? (sm ? 26 : 60) * easeOut(clamp(t * 2, 0, 1)) : 0), bk = sm ? 0.75 : 1.6;
  if (by > g.top - 40) drawBalloon(ctx, bx, by, bk, false);
  const rush = clamp(m.v / FALLING_SPEED, 0, 1);
  ctx.save(); ctx.beginPath(); ctx.rect(0, g.top, g.w, g.bottom - g.top); ctx.clip();
  if (run && !run.done) for (let i = 0; i < 16; i++) { // the wind, longer the faster
    const lx = x + (rnd(i, 1) - 0.5) * (sm ? 130 : 330), ly = g.top + ((((rnd(i, 2) * 900 - m.y * g.S * 1.6) % span) + span) % span);
    line(ctx, `rgba(255,255,255,${0.55 * rush})`, sm ? 1 : 1.6, lx, ly, lx, ly - (sm ? 26 : 60) * rush);
  }
  if (open > 0) { // the canopy, to scale with the others: 26 px (54 px) per metre across
    const half = (s.canopy / 2) * (sm ? 21 : 46) * (0.18 + 0.82 * open), cy = y - (sm ? 46 : 104), sink = run.done ? (sm ? 8 : 18) : 0;
    ctx.strokeStyle = "rgba(40,50,60,.65)"; ctx.lineWidth = 1;
    for (const q of [-1, -0.5, 0, 0.5, 1]) { ctx.beginPath(); ctx.moveTo(x + q * half, cy + sink); ctx.lineTo(x + q * 5 * k, y - 8 * k); ctx.stroke(); }
    const hh = (sm ? 24 : 54) * (0.4 + 0.6 * open);
    ctx.save(); ctx.beginPath(); ctx.moveTo(x - half, cy + sink); ctx.bezierCurveTo(x - half, cy - hh * 1.3 + sink, x + half, cy - hh * 1.3 + sink, x + half, cy + sink);
    for (let i = 4; i > 0; i--) ctx.quadraticCurveTo(x - half + (half * 2 * (i - 0.5)) / 4, cy - hh * 0.22 + sink, x - half + (half * 2 * (i - 1)) / 4, cy + sink);
    ctx.closePath(); ctx.clip();
    ["#e4572e", "#fff3cf", "#2f8a72", "#fff3cf"].forEach((c, i) => { ctx.fillStyle = c; ctx.fillRect(x - half + (i * half) / 2, cy - hh * 1.5 + sink, half / 2 + 1, hh * 3); });
    ctx.fillStyle = "rgba(255,255,255,.22)"; oval(ctx, x - half * 0.4, cy - hh * 0.65 + sink, half * 0.3, hh * 0.2, -0.4);
    ctx.restore();
  }
  drawFlyer(ctx, x, y, k, { rush: run?.done ? 0 : rush, open: run ? open : 1, clock: s._clock });
  if (by > g.top - 40) drawBalloon(ctx, bx, by, bk, true);
  if (run && !run.done) {
    const P = JUMP.mass * G, unit = (sm ? 42 : 92) / P;
    force(ctx, x + (sm ? 12 : 26), y + (sm ? 8 : 16), P * unit, CORAL, `P = ${fx(P, 0)} N`, sm, 1);
    const L = m.drag * unit, cap = (sm ? 62 : 150);
    force(ctx, x - (sm ? 12 : 26), y - (sm ? 6 : 12), -Math.min(L, cap), "#1d6fb8", `Fc = ${fx(m.drag, 0)} N`, sm, -1);
  }
  ctx.restore();
  drawAltimeter(ctx, s, g, m, run);
  drawSpeed(ctx, s, g, m, run);
}

function drawAltimeter(ctx, s, g, m, run) {
  const sm = g.small, a = g.alti;
  ctx.fillStyle = "rgba(18,46,53,.72)"; rr(ctx, sm ? 3 : 10, g.top + (sm ? 4 : 12), sm ? 50 : 112, g.bottom - g.top - (sm ? 8 : 22), sm ? 6 : 12); ctx.fill();
  const x = a.x + (sm ? 4 : 10);
  line(ctx, CREAM, sm ? 1.6 : 2.4, x, a.top, x, a.base);
  for (let v = 0; v <= 300; v += 25) { const main = v % 100 === 0; line(ctx, CREAM, main ? 1.6 : 0.8, x - (main ? (sm ? 5 : 9) : sm ? 3 : 5), g.altiY(v), x, g.altiY(v)); if (main) txt(ctx, `${v}${v === 300 && !sm ? " m" : ""}`, x - (sm ? 6 : 12), g.altiY(v), { size: sm ? 9 : 12.5, color: CREAM, align: "right" }); }
  const run2 = run?.jump;
  if (run2 && run2.openAt !== null) { const y = g.altiY(run2.at(run2.openAt).h); line(ctx, "#ffd36e", 2, x, y, x + (sm ? 8 : 16), y); }
  const y = g.altiY(m.h);
  ctx.fillStyle = "#ffd36e"; poly(ctx, x + 1, y, x + (sm ? 9 : 16), y - (sm ? 5 : 9), x + (sm ? 9 : 16), y + (sm ? 5 : 9)); ctx.fill();
  if (run) tag(ctx, `${fx(m.h, 0)}${sm ? "" : " m"}`, x + (sm ? 9 : 17), y, { size: sm ? 9.5 : 14, align: "left", fill: "#ffd36e" });
}

function drawSpeed(ctx, s, g, m, run) {
  const b = g.board, sm = g.small, h = sm ? 158 : 344;
  slate(ctx, g, b.x, b.y, b.w, h);
  const x = b.x + (sm ? 9 : 18), r = b.x + b.w - (sm ? 9 : 18);
  const show = run ? [`${fx(m.v, 1)} m/s`, `${fx(run.done ? 0 : m.acc, 1)} m/s²`, `${fx(run.t, 1)} s`] : ["?", "?", "0,0 s"];
  [["Tốc độ", show[0]], ["Gia tốc", show[1]], ["Thời gian", show[2]]].forEach(([n, v], i) => {
    if (run?.done && i === 0) { n = sm ? "Chạm đất" : "Lúc chạm đất"; v = `${fx(run.jump.landing.v, 1)} m/s`; }
    if (run?.done && i === 1) { n = "Tối đa được"; v = `${JUMP.safe} m/s`; }
    if (run?.done && i === 2) v = `${fx(run.jump.landing.t, 1)} s`;
    const y = b.y + (sm ? 15 + i * 15 : 30 + i * 30);
    txt(ctx, n, x, y, { size: sm ? 9.5 : 14, color: CHALK });
    txt(ctx, v, r, y, { size: sm ? 11 : i ? 16 : 20, color: i ? CHALK : "#ffd36e", align: "right", weight: 800 });
  });
  const gx = x + (sm ? 13 : 24), gy = b.y + (sm ? 68 : 142), gw = r - gx, gh = sm ? 72 : 164, vMax = 36;
  const T = Math.max(15, run ? run.t : 0), X = t => gx + (t / T) * gw, Y = v => gy + gh - (Math.min(v, vMax) / vMax) * gh;
  for (const v of [10, 20, 30]) { line(ctx, "rgba(238,245,239,.16)", 1, gx, Y(v), r, Y(v)); txt(ctx, String(v), gx - 3, Y(v), { size: sm ? 8.5 : 11.5, color: CHALK, align: "right" }); }
  line(ctx, "rgba(238,245,239,.8)", 1.3, gx, gy - 4, gx, gy + gh, r, gy + gh, r, gy + gh);
  txt(ctx, "v (m/s)", gx + 4, gy - (sm ? 3 : 4), { size: sm ? 8.5 : 12, color: CHALK });
  txt(ctx, `${fx(T, 0)} s`, r, gy + gh + (sm ? 7 : 12), { size: sm ? 8.5 : 12, color: CHALK, align: "right" });
  if (!run) { block(ctx, "Đồ thị sẽ vẽ lúc Miu rơi", gx + 6, gy, gw - 12, gh, { size: sm ? 9.5 : 14, color: "rgba(238,245,239,.75)", align: "center", middle: true }); return; }
  const tI = Math.min(run.t, vMax / G);
  ctx.setLineDash([4, 4]); line(ctx, "rgba(238,245,239,.8)", 1.3, X(0), Y(0), X(tI), Y(G * tI)); ctx.setLineDash([]);
  if (tI > 2.2) txt(ctx, sm ? "v = g·t" : "không có không khí", X(vMax / G) + 3, Y(33), { size: sm ? 8.5 : 11.5, color: "rgba(238,245,239,.9)" });
  const pts = [];
  for (let i = 0; i <= 160; i++) { const t = (run.t * i) / 160; pts.push(X(t), Y(run.jump.at(t).v)); }
  if (run.jump.openAt !== null) pts.push(X(run.t), Y(m.v));
  line(ctx, "#ffd36e", sm ? 2 : 3, ...pts);
  const kk = pace(run);
  if (!run.done) tag(ctx, paceText(kk), b.x + b.w / 2, b.y + h + (sm ? 10 : 18), { size: sm ? 9.5 : 13, fill: kk === 1 ? "rgba(253,246,227,.92)" : "#ffd36e" });
}

function drawCanopyStrip(ctx, s, g) {
  const k = canopyKnob(s, g), sm = g.small, on = canChange(s, "canopy") && !falling(s);
  txt(ctx, `Dù rộng ${fx(s.canopy, 1)} m`, k.x0 - (sm ? 2 : 0), g.stripY + (sm ? 14 : 26), { size: sm ? 11 : 16, color: CREAM, weight: 700 });
  txt(ctx, sm ? `≤ ${JUMP.safe} m/s, ≤ ${JUMP.limit} s` : `Hạ cánh không quá ${JUMP.safe} m/s, cả chuyến không quá ${JUMP.limit} s`, k.x1 + (sm ? 8 : 14), g.stripY + (sm ? 14 : 26), { size: sm ? 10 : 14, color: "#ffe2a0", align: "right" });
  line(ctx, "rgba(253,246,227,.35)", sm ? 4 : 7, k.x0, k.y, k.x1, k.y);
  line(ctx, on ? BRASS : "rgba(227,170,63,.45)", sm ? 4 : 7, k.x0, k.y, k.x, k.y);
  const r = (sm ? 7 : 12) * (0.7 + s.canopy / 5);
  ctx.save(); if (!on) ctx.globalAlpha = 0.5;
  if (on && !s._drag) glow(ctx, k.x, k.y, r * 2.4, "rgba(255,214,120,.6)");
  ctx.fillStyle = CORAL; ctx.beginPath(); ctx.arc(k.x, k.y + r * 0.3, r, Math.PI, 0); ctx.closePath(); ctx.fill();
  ctx.fillStyle = "#fff3cf"; ctx.beginPath(); ctx.ellipse(k.x, k.y + r * 0.3, r * 0.42, r, 0, Math.PI, 0); ctx.closePath(); ctx.fill();
  line(ctx, "#fdf6e3", 1.2, k.x - r, k.y + r * 0.3, k.x, k.y + r * 1.3, k.x + r + 0.01, k.y + r * 0.3, k.x + r, k.y + r * 0.3);
  ctx.restore();
}

// ---------- the banner ----------
const TODO = {
  race: s => s._ran ? "Kéo vòng dây để thả lại." : "Kéo vòng dây xuống (hoặc chạm vào) để mở cửa sập: hai vật rời tay cùng lúc.",
  pump: s => (s.strokes ? `Trong ống còn ${airText(s.strokes)} không khí. Thả để so, hoặc kéo cần bơm lên xuống thêm vài nhịp nữa.` : "Thả thử lúc ống còn đầy không khí. Rồi kéo cần bơm lên xuống mấy nhịp và thả lại."),
  bells: s => s._ran ? "Chuông đã đổi chỗ. Thả bi để nghe lại nhịp chuông." : `Miu đã treo chuông ${{ a: "cách đều nhau", b: "thưa dần", c: "dày dần" }[s.guess]} như em đoán. Thả bi, nghe nhịp, rồi kéo từng quả chuông cho đều.`,
  well: s => (s.timed ? (s.part ? "Tính xem giếng sâu bao nhiêu, kéo thước dây tới số đó, rồi bấm Thả gàu." : `Thước dây ${fx(s.rope, 1)} m. Bấm Thả gàu xem có vừa chạm nước không.`) : s.part ? "Đây là một cái giếng khác, sâu hơn. Thả đá và đọc đồng hồ." : "Nhìn xuống chỉ thấy tối om. Thả hòn đá xuống và chờ nghe tiếng “tõm”."),
  cart: s => `Cờ ${s._ran ? "cắm" : "đã cắm"} cách ${fx(s.flag, 1)} m${s._ran ? "" : " như em đoán"}. Bấm Cho xe chạy: giữa xe vừa tới cờ là Miu thả dưa.`,
  chute: () => `Bấm Nhảy, rồi bấm Bung dù đúng lúc. Chạm đất không nhanh quá ${JUMP.safe} m/s, cả chuyến không quá ${JUMP.limit} s.`,
  free: () => "Kéo đồ từ khay lên cửa sập, kéo thang máy để đổi độ cao, rồi kéo vòng dây.",
};

/** What to look at while something is falling. */
function live(s) {
  const run = s._run;
  if (run.jump) {
    const m = run.jump.at(run.t);
    if (run.jump.openAt === null) return m.v < 0.9 * FALLING_SPEED ? "Nhìn đồ thị và hai mũi tên lực. Bấm Bung dù khi em thấy đúng lúc." : "Lực cản Fc đã gần bằng trọng lượng P, tốc độ gần như thôi tăng. Bao giờ thì bung dù?";
    return m.acc < -1 ? "Dù căng ra, lực cản vọt lên lớn hơn trọng lượng nên Miu chậm lại." : "Hai lực lại gần bằng nhau: tốc độ gần như không đổi nữa.";
  }
  if (s.job === "well") return "Đá đang rơi trong bóng tối. Chờ nghe tiếng “tõm”…";
  if (s.job === "cart") return run.t < run.go ? "Giữa xe vừa tới cờ là Miu thả dưa…" : "Dưa đang rơi, xe vẫn chạy đều!";
  if (s.job === "bells") return "Nghe các nhịp dài ngắn thế nào. Chuông nào kêu thì khuông nhạc ghi một nốt.";
  return `Đang rơi. Ảnh mờ ghi lại vị trí sau mỗi ${nice(shotStep(s, run), 2)} s.`;
}

function drawHeader(ctx, s, g, list) {
  const sm = g.small, h = g.head;
  ctx.fillStyle = down(ctx, 0, h, "#1d4a53", "#12343b"); ctx.fillRect(0, 0, g.w, h);
  ctx.fillStyle = BRASS; ctx.fillRect(0, h - (sm ? 1.5 : 2.5), g.w, sm ? 1.5 : 2.5);
  const j = JOBS[s.job], parts = j.parts.length;
  const badges = list.filter(b => b.job);
  const title = `${j.n ? `${j.n}. ` : ""}${j.title}${parts > 1 ? ` (${s.part + 1}/${parts})` : ""}`;
  const room = badges[0].x - badges[0].r - g.pad - 8;
  txt(ctx, title, g.pad, sm ? 14 : 27, { size: fitSize(ctx, title, room, sm ? 13 : 20, 9, 800), color: "#ffd982", weight: 800 });
  for (const b of badges) {
    const on = b.job === s.job, won = s._won[b.job];
    ctx.fillStyle = on ? "#ffd982" : won ? "#2f8a72" : "rgba(253,246,227,.16)"; oval(ctx, b.x, b.y, b.r);
    ctx.strokeStyle = on ? "#fff3cf" : "rgba(253,246,227,.4)"; ctx.lineWidth = 1.3; ctx.beginPath(); ctx.arc(b.x, b.y, b.r, 0, TAU); ctx.stroke();
    if (b.n) txt(ctx, String(b.n), b.x, b.y + 0.5, { size: sm ? 10.5 : 15, color: on ? INK : CREAM, align: "center", weight: 800 });
    else { const p = []; for (let i = 0; i < 10; i++) { const a = -Math.PI / 2 + (i * Math.PI) / 5, q = b.r * (i % 2 ? 0.28 : 0.66); p.push(b.x + Math.cos(a) * q, b.y + Math.sin(a) * q); } poly(ctx, ...p); ctx.fillStyle = on ? INK : CREAM; ctx.fill(); }
    if (won && !on) { ctx.fillStyle = "#9ff0c0"; oval(ctx, b.x + b.r * 0.72, b.y - b.r * 0.72, b.r * 0.32); }
  }
  const y0 = sm ? 26 : 48, w = g.w - g.pad * 2, pills = list.filter(b => b.guess), next = list.find(b => b.id === "next");
  const size = sm ? 11.5 : 17;
  if (pills.length) {
    const nud = s._nudge > 0 ? Math.sin(s._nudge * 26) * 5 * s._nudge : 0;
    block(ctx, question(s).ask, g.pad, y0, w, pills[0].y - y0 - 2, { size, color: CREAM, weight: 600, min: 9 });
    for (const b of pills) {
      const hot = s._hover === b.id;
      ctx.fillStyle = "rgba(0,0,0,.25)"; rr(ctx, b.x + nud, b.y + 2, b.w, b.h, b.h / 2.6); ctx.fill();
      ctx.fillStyle = hot ? "#fff6dc" : down(ctx, b.y, b.y + b.h, "#ffe5a8", "#f4c667"); rr(ctx, b.x + nud, b.y, b.w, b.h, b.h / 2.6); ctx.fill();
      block(ctx, b.text, b.x + 6 + nud, b.y + 1, b.w - 12, b.h - 2, { size: sm ? 11 : 15.5, min: 8.5, lead: 1.14, weight: 700, align: "center", middle: true });
    }
    return;
  }
  const verdict = s._verdict && s._msg ? (s._verdict === "right" ? "Em đoán đúng! " : `Em đoán “${question(s).options["abc".indexOf(s.guess)].toLowerCase()}” chưa đúng. `) : "";
  const text = falling(s) ? live(s) : s._msg ? verdict + s._msg : (["race", "pump", "well", "chute"].includes(s.job) && !s._ran && !s.timed ? `Em đoán: ${question(s).options["abc".indexOf(s.guess)]}. ` : "") + TODO[s.job](s);
  const wide = next ? w - next.w - 10 : w;
  const low = s.job === "free" ? list.find(b => b.id === "place").y - 3 : h - (sm ? 4 : 10);
  block(ctx, text, g.pad, y0, wide, low - y0, { size, min: sm ? 9.5 : 12, color: s._tone === "good" && s._msg ? "#c9f7da" : CREAM, weight: 600, middle: !sm });
  for (const b of list) if (["next", "place", "air"].includes(b.id)) drawPill(ctx, s, g, b);
}

/** The small buttons of the scene. */
function drawPill(ctx, s, g, b) {
  ctx.save(); if (b.off) ctx.globalAlpha = 0.6;
  ctx.fillStyle = "rgba(0,0,0,.25)"; rr(ctx, b.x, b.y + 2, b.w, b.h, b.h / 2.6); ctx.fill();
  ctx.fillStyle = s._hover === b.id ? "#fff6dc" : down(ctx, b.y, b.y + b.h, "#ffe5a8", "#f4c667"); rr(ctx, b.x, b.y, b.w, b.h, b.h / 2.6); ctx.fill();
  txt(ctx, b.text, b.x + b.w / 2, b.y + b.h / 2 + 0.5, { size: fitSize(ctx, b.text, b.w - 10, g.small ? 11 : 16, 8, 800), align: "center", weight: 800 });
  ctx.restore();
}

function drawMain(ctx, s, g, b) {
  const sm = g.small, off = b.off || locked(s);
  const pulse = b.hot && !b.off ? 1 + 0.03 * Math.sin(s._clock * 9) : 1;
  const w = b.w * pulse, h = b.h * pulse, x = b.x - (w - b.w) / 2, y = b.y - (h - b.h) / 2;
  ctx.save(); if (off) ctx.globalAlpha = 0.55;
  ctx.fillStyle = "rgba(0,0,0,.35)"; rr(ctx, x, y + 3, w, h, sm ? 9 : 14); ctx.fill();
  ctx.fillStyle = down(ctx, y, y + h, s._hover === b.id && !off ? "#ff8a66" : "#ef6b45", "#c23f22"); rr(ctx, x, y, w, h, sm ? 9 : 14); ctx.fill();
  ctx.strokeStyle = "rgba(255,236,214,.6)"; ctx.lineWidth = 1.4; ctx.stroke();
  txt(ctx, b.text, x + w / 2, y + h / 2 + 0.5, { size: fitSize(ctx, b.text, w - 12, sm ? 14 : 22, 9, 800), color: "#fff8ea", align: "center", weight: 800 });
  ctx.restore();
}

/** What is not to scale, and what the clocks can read. */
function footnote(s, g) {
  const sm = g.small;
  if (g.scene === "tower") {
    const real = 0.02 * g.S, big = Math.max(2, Math.round((13 * thingScale(g)) / real));
    const what = s.job === "bells" ? "Bi" : "Đồ vật";
    const shots = s._run ? `Ảnh mờ: chụp mỗi ${nice(shotStep(s, s._run), 2)} s. ` : "";
    return sm ? `${shots}Số trên thước là quãng đường rơi. ${what} vẽ to hơn thật.`
      : `${shots}Số trên thước là quãng đường rơi, tính từ cửa sập. ${what} vẽ to hơn thật (bi to gấp khoảng ${big} lần). Ngoài đời đừng bao giờ thả đồ từ trên cao xuống.`;
  }
  if (g.scene === "well") return sm ? "Lấy g = 9,8 m/s². Đá và gàu vẽ to hơn thật. Đừng ném đá xuống giếng thật!" : "Lấy g = 9,8 m/s² (quãng đường trong giây đầu: ½ × 9,8 × 1² = 4,9 m). Đá, gàu và miệng giếng vẽ to hơn thật. Đừng ném gì xuống giếng thật nhé.";
  if (g.scene === "cart") return sm ? "Mỗi vạch trên đường là 1 m. Miu, dưa vẽ to hơn thật. Đừng thả đồ từ trên cao!" : "Mỗi vạch trên đường là 1 m; độ cao và quãng đường cùng một tỉ lệ. Miu, chuột và dưa vẽ to hơn thật. Ngoài đời đừng bao giờ thả đồ từ trên cao xuống.";
  return sm ? "Miu và đồ bay nặng 5 kg. Miu, dù vẽ to hơn thật. Mũi tên lực dài quá thì vẽ ngắn lại." : "Miu và đồ bay nặng 5 kg. Miu, dù, khinh khí cầu vẽ to hơn thật nhiều lần; mũi tên lực dài quá khung thì vẽ ngắn lại, đọc số bên cạnh.";
}

function drawParty(ctx, s, g) {
  const p = s._party;
  if (!p || p.t > 2.4) return;
  const cx = g.w * 0.45;
  for (let i = 0; i < 46; i++) {
    const a = -Math.PI * (0.1 + 0.8 * rnd(i, 1)), v = (g.small ? 130 : 280) * (0.5 + rnd(i, 2));
    const x = cx + Math.cos(a) * v * p.t, y = g.top + (g.small ? 90 : 220) + Math.sin(a) * v * p.t + 260 * p.t * p.t * (g.small ? 0.5 : 1);
    if (y < g.top) continue;
    ctx.save(); ctx.globalAlpha = clamp(2.4 - p.t, 0, 1); ctx.translate(x, y); ctx.rotate(p.t * 5 + i);
    ctx.fillStyle = [CORAL, "#ffd36e", "#9ff0c0", "#6cc5ff", "#fff"][i % 5]; ctx.fillRect(-3, -2, g.small ? 5 : 8, g.small ? 3 : 5); ctx.restore();
  }
}

function drawScene(ctx, s, g, list) {
  if (g.scene === "tower") return towerScene(ctx, s, g, list);
  if (g.scene === "well") wellScene(ctx, s, g); else if (g.scene === "cart") cartScene(ctx, s, g); else chuteScene(ctx, s, g);
  ctx.fillStyle = down(ctx, g.stripY, g.h, "#1d434b", "#122e35"); ctx.fillRect(0, g.stripY, g.w, g.h - g.stripY);
  ctx.fillStyle = BRASS; ctx.fillRect(0, g.stripY, g.w, g.small ? 1.5 : 2.5);
  if (g.scene === "well") drawWellStrip(ctx, s, g); else if (g.scene === "cart") drawCartStrip(ctx, s, g); else drawCanopyStrip(ctx, s, g);
}

// ---------- hands ----------
const only = (...jobs) => s => jobs.includes(s.job);
const free = (s, key) => canChange(s, key) && !falling(s);

/** What a press at p takes hold of; null = nothing. */
function grab(s, g, p) {
  const near = (x, y, rx, ry = rx) => Math.abs(p.x - x) <= rx && Math.abs(p.y - y) <= ry;
  const sm = g.small;
  if (g.scene === "tower") {
    if (near(g.rope.x, g.rope.y, g.rope.r + 8, g.rope.r + 12)) return { kind: "rope" };
    if (s.job === "pump" && p.x > g.pump.x - g.pump.w && p.x < g.pump.x + g.pump.w && p.y > g.floor - (sm ? 46 : 104) - (sm ? 32 : 60) - g.pump.travel) return { kind: "pump" };
    if (s.job === "bells") { const i = bellAt(s, g, p); if (i >= 0) return { kind: "bell", i, key: BELL_KEYS[i], off: p.y - bellY(s, g, i) }; }
    if (LIFTED.includes(s.job)) {
      if (p.x < g.land && p.y > g.top && p.y < g.bottom) return { kind: "lift", key: "height" };
      if (p.y > g.stripY && p.y < g.stripY + g.strip) { const i = SHELF.findIndex((_, n) => { const q = shelfSlot(g, n); return p.x >= q.x && p.x < q.x + q.w; }); if (i >= 0) return { kind: "thing", id: SHELF[i] }; }
      const lane = g.lanes.findIndex(x => near(x, g.platform - (sm ? 10 : 18), sm ? 24 : 42, sm ? 18 : 30));
      if (lane >= 0 && !s._run) return { kind: "thing", id: laneIds(s)[lane], from: lane + 1 };
    }
  }
  if (g.scene === "well") {
    if (s.timed && s._bucket?.met !== true && near(g.rulerX + (sm ? 38 : 66), ropeY(s, g), sm ? 48 : 80, sm ? 18 : 24)) return { kind: "tape", key: "rope", off: p.y - ropeY(s, g) };
    if (!s.timed && near(g.x - g.half * 0.5, g.ground - (sm ? 24 : 50), g.half * 1.1 + (sm ? 18 : 40), sm ? 26 : 56)) return { kind: "stone" };
  }
  if (g.scene === "cart") {
    const fx0 = g.x - s.flag * g.S;
    if (near(fx0 - (sm ? 5 : 10), g.ground - (sm ? 10 : 24), sm ? 26 : 40, sm ? 34 : 62)) return { kind: "flag", key: "flag", off: p.x - fx0 };
    const wy = g.ground - s.window * g.S;
    if (p.x > g.x - 6 && near(g.x + (sm ? 40 : 90), wy, sm ? 50 : 100, sm ? 20 : 34)) return { kind: "window", key: "window", off: p.y - wy };
  }
  if (g.scene === "chute") { const k = canopyKnob(s, g); if (p.x > k.x0 - 14 && p.x < k.x1 + 14 && Math.abs(p.y - k.y) < (sm ? 17 : 28)) return { kind: "canopy", key: "canopy" }; }
  return null;
}

function drag(s, api, g, p) {
  const d = s._drag;
  const set = (key, value) => { if (value === s[key]) return; s[key] = value; changed(s); api.sync(); };
  if (d.kind === "rope") s._pull = clamp((p.y - d.y0) / g.rope.travel, 0, 1);
  if (d.kind === "pump") {
    s._handle = clamp((d.y0 - p.y) / g.pump.travel + d.h0, 0, 1);
    if (s._handle > 0.75) s._armed = true;
  }
  if (d.kind === "thing") { d.x = p.x; d.y = p.y; }
  if (d.kind === "lift") set("height", snap(((g.tower.base - p.y) / (g.tower.base - g.tower.top)) * LIFT.max, LIFT));
  if (d.kind === "bell") { const was = s[d.key]; hang(s, d.i, (p.y - d.off - g.platform) / g.S); if (s[d.key] !== was) { changed(s); api.sync(); } }
  if (d.kind === "tape") set("rope", snap((p.y - d.off - g.ground) / g.S, ROPE));
  if (d.kind === "flag") set("flag", snap((g.x - (p.x - d.off)) / g.S, FLAG));
  if (d.kind === "window") set("window", snap((g.ground - (p.y - d.off)) / g.S, RANGES.window));
  if (d.kind === "canopy") { const k = canopyKnob(s, g); set("canopy", snap(CANOPY.min + ((p.x - k.x0) / (k.x1 - k.x0)) * (CANOPY.max - CANOPY.min), CANOPY)); }
}

const guessPickers = JOB_IDS.flatMap(id => JOBS[id].parts.map((part, i) => ({
  type: "select", key: "guess", label: `Em đoán (việc ${JOBS[id].n}${JOBS[id].parts.length > 1 ? `, câu ${i + 1}` : ""})`,
  options: [{ value: "none", label: "(chưa đoán)" }, ...part.options.map((label, k) => ({ value: "abc"[k], label }))],
  visible: s => s.job === id && s.part === i, disabled: s => !!s._ran || falling(s),
  onChange: s => { wake(s); guessed(s, s.guess); },
})));
const setting = (key, more) => ({ key, visible: s => JOBS[s.job].open.includes(key), disabled: s => !canChange(s, key) || falling(s), onChange: s => changed(s), ...more });
const say = (id, text, visible, action, more = {}) => ({ type: "button", label: text, visible, action, ...more });
const finished = s => !!s._run?.done;

mount({
  slug: "roi-tu-do",
  version: "1.0.0",
  title: "Sự rơi tự do",
  hint: "Mèo Miu canh tháp chuông và rất hay thả đồ xuống. Vật nào rơi nhanh hơn, và càng rơi thì càng nhanh tới mức nào? Đoán trước, rồi tự tay thả thử.",
  initialState,
  sanitize,
  transport: false,
  controls: [
    { type: "select", key: "job", label: "Việc đang làm", options: [...JOB_IDS, "free"].map(value => ({ value, label: `${JOBS[value].n ? `${JOBS[value].n}. ` : ""}${JOBS[value].title}` })), onChange: s => pickJob(s, s.job) },
    ...guessPickers,
    say("drop", "Mở cửa sập, thả rơi", s => SCENE[s.job] === "tower", (s, api) => start(s, api), { primary: true, disabled: s => locked(s) || falling(s) }),
    say("stone", "Thả hòn đá", s => s.job === "well" && !s.timed, (s, api) => start(s, api), { primary: true, disabled: s => locked(s) || falling(s) }),
    say("bucket", "Thả gàu xuống theo thước dây", s => s.job === "well" && s.timed, (s, api) => dropBucket(s, api), { primary: true, disabled: s => !!s._bucket }),
    say("cart", "Cho xe rơm chạy", only("cart"), (s, api) => start(s, api), { primary: true, disabled: s => locked(s) || falling(s) }),
    say("jump", "Nhảy khỏi khinh khí cầu", s => s.job === "chute" && !falling(s), (s, api) => start(s, api), { primary: true, disabled: locked }),
    say("chute", "Bung dù", s => s.job === "chute" && falling(s), (s, api) => pullCord(s, api), { primary: true, disabled: s => s._run?.jump?.openAt != null }),
    say("stroke", "Bơm một nhịp (rút bớt không khí)", only("pump"), (s, api) => pumpStroke(s, api), { disabled: s => locked(s) || falling(s) || s.strokes >= STROKES }),
    say("valve", "Mở van cho không khí vào lại", only("pump"), (s, api) => openValve(s, api), { disabled: s => locked(s) || falling(s) || !s.strokes }),
    say("next", "Sang câu tiếp theo", s => !!s._passed && !!nextStop(s), (s, api) => { pickJob(s, ...nextStop(s)); api.emit("param", { key: "job", value: s.job }, "param"); }),
    say("well", "Đổi sang giếng khác", s => s.job === "well" && s.part === 1 && !!s._passed, (s, api) => { const n = (s.wellNo % WELLS[1].length) + 1, letter = s.guess; pickJob(s, "well", 1); s.wellNo = n; choose(s, letter); s._answered = true; api.emit("param", { key: "wellNo", value: n }, "param"); }),
    { type: "checkbox", key: "sound", label: "Bật âm thanh (chuông, tiếng rơi, tiếng “tõm”)", onChange: s => ding(s, 0) },
    { type: "heading", label: "Tùy chỉnh", visible: s => s.job !== "pump" },
    setting("height", { type: "slider", label: "Độ cao thả (thang máy)", ...LIFT, digits: 1, unit: "m" }),
    setting("obj1", { type: "select", label: "Vật trên cửa sập trái", options: SHELF.map(value => ({ value, label: `${OBJECTS[value].name} (${massText(OBJECTS[value].mass)})` })), onChange: (s, api) => put(s, api, 1, s.obj1) }),
    setting("obj2", { type: "select", label: "Vật trên cửa sập phải", options: SHELF.map(value => ({ value, label: `${OBJECTS[value].name} (${massText(OBJECTS[value].mass)})` })), onChange: (s, api) => put(s, api, 2, s.obj2) }),
    setting("place", { type: "select", label: "Thả ở đâu", options: Object.entries(WORLDS).map(([value, o]) => ({ value, label: `${o.name}, g = ${fmt(o.g)} m/s²${value === "earth" ? "" : " (ống chân không)"}` })) }),
    setting("air", { type: "checkbox", label: "Có không khí (chỉ ở Trái Đất)" }),
    setting("interval", { type: "select", label: "Chụp ảnh mờ mỗi", options: INTERVALS.map(value => ({ value, label: `${fmt(value)} s` })), onChange: () => {} }),
    setting("graph", { type: "select", label: "Đồ thị trên bảng", options: [{ value: "v", label: "Tốc độ – thời gian (v – t)" }, { value: "h", label: "Độ cao – thời gian (h – t)" }], disabled: () => false, onChange: () => {} }),
    ...BELL_KEYS.map((key, i) => setting(key, { type: "slider", label: `Chuông ${i + 1}, cách cửa sập`, ...BELL, digits: 1, unit: "m", onChange: s => { hang(s, i, s[key]); changed(s); } })),
    setting("rope", { type: "slider", label: "Thước dây", ...ROPE, digits: 1, unit: "m" }),
    setting("flag", { type: "slider", label: "Cắm cờ, cách chỗ dưa rơi", ...FLAG, digits: 1, format: (v, s) => (locked(s) ? "? m" : `${fx(v, 1)} m`) }),
    setting("window", { type: "slider", label: "Cửa sổ của Miu cao", ...RANGES.window, digits: 1, unit: "m" }),
    setting("cartSpeed", { type: "slider", label: "Tốc độ xe rơm", ...CARTSPEED, digits: 1, unit: "m/s" }),
    setting("canopy", { type: "slider", label: "Bề rộng của dù", ...CANOPY, digits: 1, unit: "m" }),
  ],
  readouts: [
    { label: "Gia tốc rơi tự do g", value: s => `${fmt(env(s).g)} m/s²` },
    { label: "Thời gian rơi", value: s => {
      if (s.job === "well") return s._bucket?.met ? `${fx(fallTime(env(s), "stone"))} s` : "?";
      if (!finished(s)) return "?";
      const run = s._run;
      if (run.jump) return `${fx(run.jump.landing.t, 1)} s`;
      return run.times ? run.times.map(t => `${fx(t, 3)} s`).join(" · ") : `${fx(run.T ?? run.end)} s`;
    } },
    { label: "Vận tốc lúc chạm đất", value: s => {
      if (s.job === "well") return s._bucket?.met ? `${fx(motion(env(s), "stone", 99).v, 1)} m/s` : "?";
      if (!finished(s)) return "?";
      const run = s._run;
      return run.jump ? `${fx(run.jump.landing.v, 1)} m/s` : run.ids.map(id => `${fx(motion(run.env, id, Infinity).v, 2)} m/s`).join(" · ");
    } },
  ],
  pointer: {
    down(p, s, api, view) {
      wake(s);
      const g = geo(view, s);
      const b = buttons(s, g).find(q => inButton(q, p, q.r ? (g.small ? 1.5 : 4) : 3));
      if (b) { press(s, api, b); return true; }
      const d = grab(s, g, p);
      if (!d) return false;
      if (locked(s)) { mustGuess(s); return true; }
      if (d.key && !free(s, d.key)) return false;
      if (d.kind === "thing" && !free(s, "obj1")) return false;
      if (d.kind === "tape" && s._bucket && !s._bucket.done) return false;
      if (d.kind === "pump" && (falling(s) || s.strokes >= STROKES)) { if (s.strokes >= STROKES && !falling(s)) tell(s, "Bơm này chỉ rút được tới đây: mỗi nhịp lấy đi ba phần tư chỗ không khí còn lại, nên không bao giờ hết sạch."); return true; }
      s._drag = { ...d, x: p.x, y: p.y, x0: p.x, y0: p.y, h0: s._handle, was: d.key ? s[d.key] : 0, moved: false };
      if (d.kind === "lift") drag(s, api, g, p);
      return true;
    },
    move(p, s, api, view) {
      const d = s._drag;
      if (!d) return;
      if (!d.moved && Math.hypot(p.x - d.x0, p.y - d.y0) < 4) return;
      d.moved = true;
      drag(s, api, geo(view, s), p);
    },
    up(p, s, api, view) {
      const d = s._drag;
      s._drag = null;
      if (!d) return;
      const g = geo(view, s);
      if (d.kind === "rope") { if (!d.moved || s._pull > 0.5) { s._pull = 1; start(s, api); } return; }
      if (d.kind === "stone") return start(s, api);
      if (d.kind === "pump") { if (!d.moved) { s._handle = 1; s._armed = true; } return; } // the handle sinks back by itself
      if (d.kind === "thing") {
        if (d.moved) { const slot = slotUnder(g, d); if (slot && slot !== d.from) put(s, api, slot, d.id); return; }
        if (d.from) return;
        s._slot = s._slot === 1 ? 2 : 1; // a tap fills left and right in turn
        return put(s, api, s._slot, d.id);
      }
      if (d.key && s[d.key] !== d.was) report(s, api, d.key);
    },
    hover(p, s, api, view) {
      if (!s._ready) return;
      const g = geo(view, s);
      const b = buttons(s, g).find(q => inButton(q, p, 2));
      s._hover = b && !b.off ? b.id : "";
      s._eye = p;
      document.querySelector("canvas").style.cursor = s._hover ? "pointer" : !b && !locked(s) && grab(s, g, p) ? "grab" : "default";
    },
  },
  step(s, dt, api) {
    wake(s);
    s._clock += dt;
    s._nudge = Math.max(0, (s._nudge ?? 0) - dt * 2);
    s._puff = Math.max(0, (s._puff ?? 0) - dt * 1.6);
    if (s._party) s._party.t += dt;
    if (s._bump) s._bump.t += dt;
    s._H = near(s._H, env(s).height, dt, 11);
    if (Math.abs(s._H - env(s).height) < 0.002) s._H = env(s).height;
    if (falling(s)) {
      const run = s._run;
      for (const e of stepRun(run, dt * pace(run))) happen(s, api, e);
      if (run.done) finish(s, api);
    }
    s._open = near(s._open, s._run && SCENE[s.job] === "tower" ? 1 : 0, dt, 22);
    if (s._drag?.kind !== "rope") s._pull = near(s._pull, 0, dt, 9);
    if (s._drag?.kind !== "pump") s._handle = Math.max(0, s._handle - dt * 3.2);
    if (s._armed && s._handle < 0.2) { s._armed = false; pumpStroke(s, api); }
    const b = s._bucket;
    if (b && !b.done) { b.t += dt / 1.4; if (b.t >= 1) bucketDown(s, api); }
    const v = s._lookAt ?? { x: 0, y: 0.3 };
    s._look = { x: near(s._look.x, v.x, dt, 8), y: near(s._look.y, v.y, dt, 8) };
  },
  draw(ctx, s, view) {
    wake(s);
    const g = geo(view, s);
    const list = buttons(s, g);
    s._lookAt = gaze(s, g);
    ctx.save();
    drawScene(ctx, s, g, list);
    ctx.restore();
    const m = list.find(b => b.main);
    if (m) drawMain(ctx, s, g, m);
    for (const b of list) if (b.id === "valve" || b.id === "graph") drawPill(ctx, s, g, b);
    drawHeader(ctx, s, g, list);
    const note = footnote(s, g);
    const y = g.h - g.foot / 2 - (g.small ? 0.5 : 2);
    txt(ctx, note, g.w / 2, y, { size: fitSize(ctx, note, g.w - 10, g.small ? 9.5 : 12, 7.5, 500), color: "rgba(253,246,227,.82)", align: "center", weight: 500 });
    drawParty(ctx, s, g);
  },
});

/** Miu watches what is falling, or else the learner's hand. */
function gaze(s, g) {
  const eye = g.scene === "tower" ? { x: g.rope.x - (g.small ? 9 : 20), y: g.platform - (g.small ? 28 : 66) }
    : g.scene === "well" ? { x: g.x - g.half - (g.small ? 26 : 58), y: g.ground - (g.small ? 30 : 70) }
      : g.scene === "cart" ? { x: g.x + (g.small ? 45 : 97), y: g.ground - s.window * g.S - (g.small ? 26 : 62) } : null;
  if (!eye) return { x: 0, y: 0 };
  const run = s._run;
  let to = s._drag ? { x: s._drag.x, y: s._drag.y } : s._eye;
  if (run && g.scene === "tower") { const i = run.times && run.times[1] > run.times[0] ? 1 : 0; to = { x: g.lanes[i] ?? g.lanes[0], y: g.platform + motion(run.env, run.ids[i], run.t).fallen * g.S }; }
  if (run && g.scene === "well") to = { x: g.x, y: g.ground + 90 };
  if (run && g.scene === "cart") to = run.t > run.go ? { x: g.x, y: g.ground } : { x: g.x - cartAt(run, run.t) * g.S, y: g.ground };
  if (!to) return { x: g.scene === "cart" ? 0.4 : -0.5, y: 0.5 };
  const dx = to.x - eye.x, dy = to.y - eye.y, d = Math.hypot(dx, dy) || 1;
  return { x: ((g.scene === "cart" ? -1 : 1) * dx) / Math.max(d, 60), y: dy / Math.max(d, 60) };
}
