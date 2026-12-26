import { mount, fmt, clamp } from "../../kit/v1/kit.js";
import {
  SOLUTES, STATUS, BENCH, TANK, SPOONS, JUG, FAN, HANGS, LIMITS, MISSIONS, ORDERS, WANT, JARS, QUESTIONS, DOMES,
  initialState, sanitize, solubility, airOxygen, nowSolubility, soluteKey, saltName, traceKey, solidOf, looseOf, capOf, strength,
  isStill, isSettled, statusOf, isWaiting, isTraced, isKnown, advance, speed, waterLocked, addSalt, changeWater, setTarget, setTank,
  canSwapHang, hangUp, dropSeed, freshBeaker, pickSalt, canHarvest, harvest, startMission, advanceTank, fishMood, missionMet,
  questionText, tip, setGuess, jarsCompared, judge, num, grams, verdictText, explain, harvestText, safety, clock, hydrateMass,
} from "./model.js";

const FONT = 'system-ui, -apple-system, "Segoe UI", Roboto, sans-serif';
const TAU = Math.PI * 2;
const INK = "#3b2430"; // on paper
const CREAM = "#ffeed4"; // on wood and wall
const AMBER = "#ffbd3f";
const RED = "#c23b2c";
const GREEN = "#1c7f5b";
const ICE = "#dff2ff";
const LOOK = {
  KNO3: { hi: "#ffffff", mid: "#dbeaf7", lo: "#a6c4de", edge: "#6f97bb", curve: "#ff9680", label: "#d8503c" },
  NaCl: { hi: "#ffffff", mid: "#e4eef5", lo: "#b3c8d8", edge: "#7d9cb4", curve: "#86e8ae", label: "#1f8a58" },
  KCl: { hi: "#ffffff", mid: "#e9e6f7", lo: "#b9b6dc", edge: "#8481b4", curve: "#dcb0ff", label: "#7d4fc0" },
  CuSO4: { hi: "#a9dcff", mid: "#4b9bf3", lo: "#1f63cb", edge: "#123f8c", curve: "#7fbcff", label: "#1f63cb" },
};
const JAR_LOOK = { A: { curve: "#7fe6d8", label: "#157f78" }, B: { curve: "#ffa3cb", label: "#b83a77" }, C: { curve: "#e2ee7c", label: "#7b7a14" } };
const S_MAX = 180; // g / 100 g water on the graph
const O_MAX = 1.6; // mg / 100 g water on the fish-tank graph
const CODE = { KNO3: 1, NaCl: 2, KCl: 3, CuSO4: 4 };
const rnd = (a, b = 0) => { const v = Math.sin(a * 12.9898 + b * 78.233) * 43758.5453; return v - Math.floor(v); };
const mix = (a, b, t) => a + (b - a) * t;
const easeOut = t => 1 - (1 - t) ** 3;
const isFish = s => s.mission === "fish";

// ---------- layout ----------
function geo(view) {
  const { w, h } = view;
  const small = w < 600 || h < 500;
  const W = small ? w : Math.min(w, h * 1.45);
  const x0 = (w - W) / 2;
  const foot = small ? 11 : 20;
  const shelfH = small ? clamp(h * 0.165, 54, 66) : clamp(h * 0.16, 96, 124);
  const tick = small ? { x: x0 + 5, y: 4, w: W - 10 - 88, h: 41 } : { x: x0 + 14, y: 12, w: W - 28 - 196, h: 78 };
  const strip = { x: x0 + (small ? 5 : 14), y: tick.y + tick.h + (small ? 4 : 9), w: W - (small ? 10 : 28), h: small ? 21 : 36 };
  const top = strip.y + strip.h + (small ? 3 : 8);
  const shelf = { x: 0, y: h - foot - shelfH, w, h: shelfH };
  const mh = shelf.y - top;
  const leftW = small ? Math.min(150, W * 0.42) : W * 0.455;
  const head = small ? 25 : 52, base = small ? 36 : 74, sw = small ? 17 : 30, led = small ? 27 : 50;
  const bh = Math.max(40, mh - head - base - sw - led - (small ? 4 : 10));
  const bw = small ? Math.min(88, leftW - 60) : Math.min(230, leftW - 152, bh * 1.1);
  const bx = small ? x0 + 54 + (leftW - 60 - bw) / 2 : x0 + 118 + (leftW - 118 - bw) * 0.42;
  const cup = { x: bx, y: top + head, w: bw, h: bh, cx: bx + bw / 2, floor: top + head + bh };
  const tube = { x: x0 + (small ? 13 : 40), top: top + (small ? 27 : 50), bottom: cup.floor + base * (small ? 0.45 : 0.55), r: small ? 4 : 8 };
  const px = x0 + leftW, pw = W - leftW - (small ? 5 : 14);
  const dh = small ? Math.max(36, mh * 0.2) : Math.max(84, mh * 0.23);
  const pane = { x: px, y: top, w: pw, h: mh - dh - (small ? 4 : 8) };
  const shop = { x: px, y: top + mh - dh, w: pw, h: dh - (small ? 2 : 4) };
  const plot = small
    ? { x: px + 24, y: pane.y + 27, w: pw - 24 - 9, h: pane.h - 27 - 17 }
    : { x: px + 46, y: pane.y + 56, w: pw - 46 - 22, h: pane.h - 56 - 36 };
  return { w, h, small, W, x0, foot, tick, strip, top, shelf, mh, cup, tube, pane, shop, plot, base, sw, led, stand: cup.floor };
}
const level = g => (0.34 + 0.26 * (g / 100)); // share of the cup's height filled by g grams of water (not to scale)
const hangAt = g => ({ x: g.cup.cx, y: g.cup.floor - Math.min(g.cup.h * 0.29, g.cup.w * 0.4), r: Math.min(g.cup.w * 0.2, g.cup.h * 0.16) });
const span = s => (isFish(s) ? [TANK.min, TANK.max, TANK.step] : [BENCH.min, BENCH.max, BENCH.step]);
const tubeY = (g, s, t) => { const [lo, hi] = span(s); return mix(g.tube.bottom - (g.small ? 11 : 22), g.tube.top + (g.small ? 4 : 8), (t - lo) / (hi - lo)); };
const tubeT = (g, s, y) => { const [lo, hi] = span(s); return lo + ((g.tube.bottom - (g.small ? 11 : 22) - y) / (g.tube.bottom - g.tube.top - (g.small ? 15 : 30))) * (hi - lo); };
const T_AXIS = s => (isFish(s) ? 50 : 80);
const PX = (g, s, t) => g.plot.x + (g.plot.w * t) / T_AXIS(s);
const PY = (g, s, v) => g.plot.y + g.plot.h - (g.plot.h * clamp(v, 0, isFish(s) ? O_MAX : S_MAX)) / (isFish(s) ? O_MAX : S_MAX);
const inside = (r, p, pad = 0) => p.x >= r.x - pad && p.x <= r.x + r.w + pad && p.y >= r.y - pad && p.y <= r.y + r.h + pad;

/** What stands on the shelf in this mission. */
function cells(s, g) {
  const list = [];
  if (isFish(s)) list.push(["ice", 1], ["sun", 1]);
  else {
    if (s.mission === "jars") for (const j of JARS) list.push([`jar-${j}`, 1]);
    else if (s.mission === "clear") list.push(["jar-KNO3", 1.2]);
    else for (const k of Object.keys(SOLUTES)) list.push([`jar-${k}`, 0.94]);
    list.push(["rod", 1.1]);
    if (!waterLocked(s)) list.push(["jug", 1.2], ["fan", 1.1]);
    list.push(["seed", 1.1], ["hang", 1.1]);
  }
  const total = list.reduce((a, c) => a + c[1], 0);
  const unit = Math.min((g.W - (g.small ? 6 : 24)) / total, g.small ? 74 : 124);
  let x = g.x0 + (g.W - unit * total) / 2;
  return list.map(([id, k]) => { const c = { id, x: x + 1.5, y: g.shelf.y + (g.small ? 4 : 10), w: unit * k - 3, h: g.shelf.h - (g.small ? 7 : 18) }; x += unit * k; return c; });
}

/** Everything that can be tapped apart from the shelf, the thermometer and the beaker. */
function buttons(s, g) {
  const out = [];
  const r = g.small ? 9.5 : 16;
  ORDERS.forEach((id, i) => out.push({ id: `order-${id}`, order: id, n: i + 1, round: true, r, cx: g.x0 + g.W - (g.small ? 7 : 20) - r - (ORDERS.length - 1 - i) * (r * 2 + (g.small ? 3 : 10)), cy: g.small ? 15 : 34 }));
  if (asking(s)) {
    const opts = Object.entries(QUESTIONS[s.mission].options);
    const gap = g.small ? 5 : 12;
    const lead = g.small ? 50 : 104;
    const w = Math.min(g.small ? 112 : 200, (g.strip.w - lead - gap * (opts.length - 1)) / opts.length);
    opts.forEach(([value, text], i) => out.push({ id: `guess-${value}`, guess: value, text, x: g.strip.x + lead + i * (w + gap), y: g.strip.y, w, h: g.strip.h }));
  }
  if (!isFish(s)) {
    const y = g.stand + g.base + (g.small ? 2 : 4);
    const w = g.small ? 100 : 236;
    const x = clamp(g.cup.cx - w / 2, g.x0 + (g.small ? 28 : 60), g.pane.x - w - (g.small ? 6 : 16));
    out.push({ id: "cool", cool: true, x, y, w, h: g.sw - (g.small ? 3 : 4) });
    const br = g.small ? 11 : 19;
    out.push({ id: "fresh", fresh: true, round: true, r: br, cx: g.pane.x - br - (g.small ? 4 : 18), cy: g.stand + g.base - br - (g.small ? 8 : 20) });
  }
  const cw = g.small ? 60 : 128, ch = g.small ? 14 : 24;
  out.push({ id: "curve", curve: true, x: g.pane.x + g.pane.w - cw - (g.small ? 4 : 12), y: g.pane.y + (g.small ? 3 : 8), w: cw, h: ch });
  return out;
}
const hit = (b, p, pad = 3) => (b.round ? Math.hypot(p.x - b.cx, p.y - b.cy) <= b.r + pad + 1 : inside(b, p, pad));
/** A question is open: not answered yet, or answered and waiting to be put to the test. */
const open = s => s.verdict === "none" && (s.guess !== "none" ? !s.done[s.mission] : questionText(s) !== null && !s.told[s.mission] && !s._saw);
/** Its answers hang under the ticket until the learner sets to work with a guess. */
const asking = s => open(s) && !(s.guess !== "none" && s._tried);

// ---------- what the learner does ----------
/** A state from the host is shown as it is and reports nothing. */
function wake(s) {
  if (s._clock !== undefined) return;
  s._clock = 0;
  s._stir = 0; s._auto = 0; s._stirred = 0; s._stirTime = 0;
  s._level = level(s.water); s._heap = looseOf(s); s._water = s.water;
  s._grains = []; s._flakes = []; s._puffs = [];
  s._acted = false; // nothing is judged before the learner has touched something
  s._watch = false;
}
/** The learner changed the beaker or the tank: watch it until it comes to rest, then report. */
function touch(s) {
  wake(s);
  s._acted = s._tried = true;
  s._watch = true;
  s._calm = 0;
  s._msg = null;
}
const tell = (s, text, tone = "", t = 8) => { s._msg = { text, tone, t }; };
const nope = (s, text) => tell(s, text, "warn", 4);

function putSalt(s, api, key, from) {
  wake(s);
  const own = key ?? (s.mission === "jars" ? s.jar : s.solute);
  if (pickSalt(s, own)) { api.emit("param", { key: s.mission === "jars" ? "jar" : "solute", value: own }, "param"); s._heap = 0; s._level = level(100); s._water = 100; }
  const m = addSalt(s, s.spoon);
  if (!m) return nope(s, `Cốc đã có ${fmt(s.added, 0)} g muối, nhiều lắm rồi. Đổ đi làm cốc mới nhé.`), api.sync();
  touch(s);
  for (let i = 0; i < 26; i++) s._grains.push({ i, t: -rnd(i, s._clock) * 0.35, x: from ?? 0 });
  api.sync();
  api.emit("salt-added", { mass: m, added: s.added, solute: s.mission === "jars" ? 0 : CODE[soluteKey(s)], temp: s.temp }, "action");
}
function pourWater(s, api, dir) {
  wake(s);
  if (waterLocked(s)) return nope(s, "Đơn này so sánh công bằng: lọ nào cũng dùng 100 g nước.");
  const real = changeWater(s, dir > 0 ? JUG : -FAN);
  if (!real) return nope(s, dir > 0 ? "Cốc đầy rồi: nhiều nhất 200 g nước." : "Còn 50 g nước thôi, đừng để cạn thêm.");
  touch(s);
  s._pour = dir > 0 ? 0.9 : 0;
  api.sync();
  api.emit("water-changed", { change: real, water: s.water }, "action");
}
function stirFor(s) {
  touch(s);
  s._auto = 3;
}
function seedIt(s, api) {
  touch(s);
  const extra = Math.max(0, s.dissolved - capOf(s));
  const waiting = isWaiting(s);
  const stays = dropSeed(s);
  s._seedDrop = 0;
  if (!stays) tell(s, "Hạt mầm tan mất: dung dịch chưa bão hòa nên không giữ nổi tinh thể nào.", "", 6);
  else if (waiting) s._burst = 0;
  api.sync();
  api.emit("seed-dropped", { excess: extra }, "action");
}
function liftOut(s, api) {
  wake(s);
  if (!canHarvest(s)) return nope(s, "Chưa có tinh thể nào đủ lớn để vớt.");
  const crystal = harvest(s);
  touch(s);
  s._landed = { i: s.shelf.length - 1, t: 0 };
  const met = missionMet(s, crystal);
  const text = harvestText(s, crystal);
  api.emit("harvested", { mass: crystal.mass, solute: s.mission === "jars" && !met ? 0 : CODE[crystal.solute], left: s.dissolved, temp: s.temp, water: s.water }, "result");
  if (s.mission === "star" || (s.mission === "jars" && met)) test(s, api, true);
  tell(s, text, met ? "good" : s.mission === "free" ? "" : "warn", 14);
  if (met) finish(s, api);
  api.sync();
}
function emptyCup(s, api) {
  touch(s);
  freshBeaker(s);
  s._watch = false; s._grains = []; s._flakes = [];
  if (s.mission === "clear") { startAgain(s, "clear"); tell(s, "Chai mới: 60 g KNO₃ đã tan hết trong 100 g nước ở 60 °C.", "", 5); }
  api.sync();
  api.emit("beaker-emptied", {}, "action");
}
/** Put order 2 back to its start but keep the guess. */
function startAgain(s, id) { const { guess, verdict } = s; startMission(s, id); s.guess = guess; s.verdict = verdict; }

function chooseMission(s) {
  startMission(s, s.mission);
  for (const k of Object.keys(s)) if (k.startsWith("_") && k !== "_level" && k !== "_heap") delete s[k];
  const lv = s._level;
  wake(s);
  s._level = lv ?? s._level;
}
function pressOrder(s, api, id) {
  s.mission = s.mission === id ? "free" : id;
  chooseMission(s);
  api.sync();
  api.emit("param", { key: "mission", value: s.mission }, "param");
}
function guess(s, api, value) {
  wake(s);
  setGuess(s, value);
  s._msg = null;
  s._tried = false;
  api.sync();
  api.emit("param", { key: "guess", value: s.guess }, "param");
}
function finish(s, api) {
  if (s.mission === "free" || s.done[s.mission]) return;
  s.done[s.mission] = true;
  s._party = 0;
  api.emit("mission-done", { mission: MISSIONS[s.mission].n }, "goal");
}
/** The scene has just shown the answer to the question: compare it with the guess. */
function test(s, api, quiet = false) {
  const verdict = judge(s);
  if (!verdict) return;
  if (!quiet) tell(s, verdictText(s), verdict === "right" ? "good" : "warn", 11);
  s._joy = verdict === "right" ? 2 : 0;
  const n = QUESTIONS[s.mission].n;
  api.emit("prediction-checked", { question: n, correct: verdict === "right" ? 1 : 0 }, "result");
  if (verdict === "right" && !s.told[s.mission]) {
    s.told[s.mission] = true;
    api.emit("prediction-correct", { question: n }, "goal");
  }
  api.sync();
}

function step(s, dt, api) {
  wake(s);
  s._clock += dt;
  const fish = isFish(s);
  if (s._msg && (s._msg.t -= dt) <= 0) s._msg = null;
  for (const k of ["_party", "_seedDrop", "_burst", "_joyT"]) if (s[k] !== undefined) s[k] += dt;
  if (s._landed) s._landed.t += dt;
  if (s._pour > 0) s._pour -= dt;
  if (s._joy > 0) s._joy -= dt;
  // stirring: the rod in the learner's hand, or the button that stirs for 3 s
  if (s._auto > 0) { s._auto -= dt; s._stir = Math.min(1, s._stir + dt * 6); } else s._stir = Math.max(0, s._stir - dt * (s._drag?.rod ? 2 : 1.6));
  const stirring = s._stir > 0.15 && !fish;
  if (stirring) s._stirTime += dt;
  else if (s._stirTime > 0.3 && !s._drag?.rod) {
    api.emit("stirred", { seconds: Math.round(s._stirTime * 10) / 10, dissolved: s.dissolved, solid: solidOf(s) }, "action");
    s._stirTime = 0;
  }
  if (!fish) {
    if (s.water < s._water) { s.minutes += 18 * (s._water - s.water); s._puff = 1.4; }
    s._water = s.water;
    const covers = k => s.traced[k].some(([a, b]) => a <= 20.3 && b >= 59.7);
    const key = traceKey(s);
    const had = covers(key);
    const looseWas = looseOf(s), dissolvedWas = s.dissolved;
    advance(s, dt, stirring ? s._stir : 0);
    if (!had && covers(key) && s._acted) api.emit("curve-found", { solute: s.mission === "jars" ? 0 : CODE[key], from: Math.round(s.traced[key][0][0]), to: Math.round(s.traced[key][s.traced[key].length - 1][1]) }, "goal");
    if (looseOf(s) > looseWas && s.dissolved < dissolvedWas && s._flakes.length < 70 && rnd(s._clock * 97) < 0.35) s._flakes.push({ x: rnd(s._clock * 31), y: rnd(s._clock * 57) * 0.7, v: 0.35 + rnd(s._clock * 13) * 0.4, a: rnd(s._clock) * 6 });
    s._puff = Math.max(0, (s._puff ?? 0) - dt);
  } else advanceTank(s, dt);
  s._growing = !fish && s.grown > (s._grownWas ?? s.grown) + 1e-9;
  s._grownWas = s.grown;
  const k = 1 - Math.exp(-7 * dt);
  s._level += (level(s.water) - s._level) * k;
  s._heap += (looseOf(s) - s._heap) * (1 - Math.exp(-5 * dt));
  for (const f of s._flakes) { f.y += f.v * dt; f.a += dt * 2; }
  s._flakes = s._flakes.filter(f => f.y < 1);
  for (const q of s._grains) q.t += dt;
  s._grains = s._grains.filter(q => q.t < 0.9);
  // panel buttons that depend on the beaker (lift out, change the hanger, guess) follow it too
  s._tick = ((s._tick ?? 0) + 1) % 12;
  if (!s._tick) { const flags = `${canHarvest(s)}${canSwapHang(s)}${open(s)}${s.guess}`; if (flags !== s._flags) { s._flags = flags; api.sync(); } }
  if (!s._acted) return;

  // the guess about stirring: stirred for 2 s in a full solution, and the solid is still there
  if (s.mission === "free" && s.verdict === "none" && stirring && isSettled(s) && solidOf(s) > 0.9) {
    s._stirred += dt;
    if (s._stirred > 2) { if (s.guess === "none") s._saw = true; else test(s, api); }
  }
  if (s.mission === "clear") {
    // a clear bottle that holds too much does not survive the ride
    if (isWaiting(s) && isStill(s)) { s._ride = (s._ride ?? 0) + dt; if (s._ride > 1.4) { s.seed = true; s._shake = 0.7; s._burst = 0; s._ride = 0; } }
    if (s._shake > 0) s._shake -= dt;
    if (s.fell) test(s, api);
  }
  if (s.mission === "jars" && jarsCompared(s)) test(s, api);
  if (!s._watch) return;
  if (!(fish ? s.tank === s.tankTarget : isSettled(s) && !(s.mission === "clear" && isWaiting(s)))) { s._calm = 0; return; }
  s._calm += dt;
  if (s._calm < 0.35) return;
  s._watch = false;
  if (fish) {
    api.emit("tank-settled", { temp: s.tank, oxygen: airOxygen(s.tank) }, "result");
    if (s.tank <= TANK.start - 10) test(s, api);
    if (missionMet(s)) { finish(s, api); s._joy = 2; }
    return;
  }
  const now = [s.temp, s.water, s.added, s.dissolved].map(v => Math.round(v * 100)).join("|");
  if (s.added > 0 && now !== s._reported) api.emit("settled", { temp: s.temp, water: s.water, added: s.added, dissolved: s.dissolved, solid: solidOf(s), solubility: nowSolubility(s), status: statusOf(s) }, "result");
  s._reported = now;
  if (s.mission === "star" && s.grown >= 0.5) test(s, api);
  if (s.mission === "clear" && missionMet(s)) {
    const was = s.verdict;
    test(s, api, true);
    tell(s, `Trong suốt! ${fmt(s.water, 0)} g nước ở ${fmt(s.temp, 0)} °C giữ được tới ${num(capOf(s), 2)} g, nên ${num(s.dissolved, 2)} g vẫn tan hết.${was === "none" && s.verdict === "right" ? " Em đoán đúng!" : ""}`, "good", 12);
    finish(s, api);
  }
}

// ---------- drawing helpers ----------
const rr = (ctx, x, y, w, h, r) => { ctx.beginPath(); ctx.roundRect(x, y, Math.max(0, w), Math.max(0, h), r); };
const oval = (ctx, x, y, a, b, rot = 0) => { ctx.beginPath(); ctx.ellipse(x, y, Math.max(0, a), Math.max(0, b), rot, 0, TAU); };
const poly = (ctx, ...p) => { ctx.beginPath(); ctx.moveTo(p[0], p[1]); for (let i = 2; i < p.length; i += 2) ctx.lineTo(p[i], p[i + 1]); ctx.closePath(); };
const down = (ctx, y0, y1, ...stops) => { const g = ctx.createLinearGradient(0, y0, 0, y1); stops.forEach((c, i) => g.addColorStop(i / (stops.length - 1), c)); return g; };
const across = (ctx, x0, x1, ...stops) => { const g = ctx.createLinearGradient(x0, 0, x1, 0); stops.forEach((c, i) => g.addColorStop(i / (stops.length - 1), c)); return g; };
const glow = (ctx, x, y, r, color, a = 1) => { const g = ctx.createRadialGradient(x, y, 0, x, y, r); g.addColorStop(0, color); g.addColorStop(1, "rgba(255,255,255,0)"); ctx.save(); ctx.globalAlpha *= a; ctx.fillStyle = g; ctx.fillRect(x - r, y - r, r * 2, r * 2); ctx.restore(); };
const font = (size, weight) => `${weight} ${size}px ${FONT}`;
function txt(ctx, text, x, y, { size = 13, weight = 600, color = INK, align = "left", max = 0, halo } = {}) {
  ctx.font = font(size, weight);
  if (max) { const w = ctx.measureText(text).width; if (w > max) { size = Math.max(6.5, (size * max) / w); ctx.font = font(size, weight); } }
  ctx.textAlign = align; ctx.textBaseline = "middle";
  if (halo) { ctx.strokeStyle = halo; ctx.lineWidth = 3; ctx.lineJoin = "round"; ctx.strokeText(text, x, y); }
  ctx.fillStyle = color; ctx.fillText(text, x, y);
}
function wrap(ctx, text, max) {
  const lines = [""];
  for (const word of text.split(" ")) {
    const next = lines[lines.length - 1] ? `${lines[lines.length - 1]} ${word}` : word;
    if (ctx.measureText(next).width <= max || !lines[lines.length - 1]) lines[lines.length - 1] = next; else lines.push(word);
  }
  return lines;
}
function block(ctx, text, x, cy, max, { size, min = 8, lines = 2, weight = 600, color = INK, lead = 1.24 }) {
  let rows;
  for (;; size -= 0.5) { ctx.font = font(size, weight); rows = wrap(ctx, text, max); if (rows.length <= lines || size <= min) break; }
  rows.forEach((r, i) => txt(ctx, r, x, cy + (i - (rows.length - 1) / 2) * size * lead, { size, weight, color }));
}

// ---------- crystals ----------
/** One crystal that grew from (0,0) towards −y, L long. Each salt has its own habit. */
function crystal(ctx, key, L) {
  const c = LOOK[key];
  ctx.lineWidth = Math.max(0.5, L * 0.018); ctx.strokeStyle = c.edge; ctx.lineJoin = "round";
  const face = (color, ...p) => { ctx.fillStyle = color; poly(ctx, ...p); ctx.fill(); };
  if (key === "KNO3") { // long six-sided prisms
    const w = L * 0.17, y = -L * 0.8;
    face(c.lo, -w, 0, -w, y, -w * 0.35, y - w * 0.5, -w * 0.35, 0);
    face(c.hi, -w * 0.35, 0, -w * 0.35, y - w * 0.5, w * 0.45, y - w * 0.4, w * 0.45, 0);
    face(c.mid, w * 0.45, 0, w * 0.45, y - w * 0.4, w, y + w * 0.1, w, 0);
    face(c.mid, -w, y, 0, -L, -w * 0.35, y - w * 0.5);
    face(c.hi, -w * 0.35, y - w * 0.5, 0, -L, w * 0.45, y - w * 0.4);
    face(c.lo, w * 0.45, y - w * 0.4, 0, -L, w, y + w * 0.1);
    poly(ctx, -w, 0, -w, y, 0, -L, w, y + w * 0.1, w, 0); ctx.stroke();
  } else if (key === "CuSO4") { // slanted blue blocks
    const w = L * 0.3, k = L * 0.16;
    face(c.mid, -w, 0, -w + k, -L * 0.72, k * 1.2, -L * 0.6, 0, 0.1 * L);
    face(c.lo, 0, 0.1 * L, k * 1.2, -L * 0.6, w + k, -L * 0.7, w, 0);
    face(c.hi, -w + k, -L * 0.72, k * 1.1, -L * 0.95, w + k, -L * 0.7, k * 1.2, -L * 0.6);
    poly(ctx, -w, 0, -w + k, -L * 0.72, k * 1.1, -L * 0.95, w + k, -L * 0.7, w, 0, 0, 0.1 * L); ctx.stroke();
  } else { // cubes; KCl has its corners cut
    const a = L * 0.4, y = -L * 0.42, e = a * 0.5;
    face(c.hi, 0, y - a, a, y - e, 0, y, -a, y - e);
    face(c.mid, -a, y - e, 0, y, 0, y + a, -a, y + e);
    face(c.lo, 0, y, a, y - e, a, y + e, 0, y + a);
    poly(ctx, 0, y - a, a, y - e, a, y + e, 0, y + a, -a, y + e, -a, y - e); ctx.stroke();
    if (key === "KCl") { const q = a * 0.34; face(c.hi, -q, y - q * 0.45, q, y - q * 0.45, 0, y + q); ctx.stroke(); }
  }
}
const STAR = Array.from({ length: 10 }, (_, i) => { const a = -Math.PI / 2 + (i * Math.PI) / 5, r = i % 2 ? 0.47 : 1; return [Math.cos(a) * r, Math.sin(a) * r]; });
const leafEdge = t => { const a = t * TAU; const x = Math.sin(a), y = -Math.cos(a); return [x * 0.52 * (1 - 0.32 * y * y) * (y > 0.6 ? 0.8 : 1), y * 1.05]; };
/** Where crystals sit on each thing: [x, y, direction]. */
const ANCHORS = {
  star: [...Array(20)].map((_, i) => { const a = STAR[i >> 1], b = STAR[((i >> 1) + 1) % 10], t = i % 2 ? 0.5 : 0; const x = mix(a[0], b[0], t), y = mix(a[1], b[1], t); return [x * 0.93, y * 0.93, Math.atan2(y, x)]; }).concat([[0.12, 0.05, -1.1], [-0.2, 0.15, 2.4], [0.2, 0.3, 0.9], [-0.05, -0.3, -2]]),
  leaf: [...Array(20)].map((_, i) => { const [x, y] = leafEdge(i / 20 + 0.02); return [x * 0.95, y * 0.95, Math.atan2(y * 0.6, x)]; }).concat([[0.05, -0.5, -0.9], [-0.05, -0.1, -2.4], [0.06, 0.3, 0.5]]),
  thread: [...Array(22)].map((_, i) => { const a = i * 2.4, r = Math.sqrt(i / 22) * 0.36; return [Math.cos(a) * r, Math.sin(a) * r + 0.1, a]; }).concat([[0, -0.55, -0.6], [0, -0.7, -2.5], [0, -0.35, 3]]),
};
/** The hanging thing with `mass` grams of crystal on it, centred on (0,0), R = its radius. */
function hung(ctx, kind, key, mass, R, t = 0) {
  ctx.lineJoin = "round";
  if (kind === "star") for (let i = 0; i < 10; i++) { const a = STAR[i], b = STAR[(i + 1) % 10]; ctx.fillStyle = i % 2 ? "#ffcf4d" : "#f0a92b"; poly(ctx, 0, 0, a[0] * R, a[1] * R, b[0] * R, b[1] * R); ctx.fill(); }
  else if (kind === "leaf") {
    ctx.fillStyle = across(ctx, -R * 0.5, R * 0.5, "#3f9d52", "#6cc26a", "#358a49"); ctx.beginPath();
    for (let i = 0; i <= 24; i++) { const [x, y] = leafEdge(i / 24); ctx[i ? "lineTo" : "moveTo"](x * R, y * R); } ctx.fill();
    ctx.strokeStyle = "#d4f0c2"; ctx.lineWidth = Math.max(0.7, R * 0.04); ctx.beginPath(); ctx.moveTo(0, -R); ctx.lineTo(0, R);
    for (const y of [-0.45, -0.05, 0.35]) { ctx.moveTo(-R * 0.3, (y - 0.22) * R); ctx.lineTo(0, y * R); ctx.lineTo(R * 0.3, (y - 0.22) * R); } ctx.stroke();
  } else if (kind === "thread") { ctx.strokeStyle = "#fff3dc"; ctx.lineWidth = Math.max(1, R * 0.07); ctx.beginPath(); ctx.moveTo(0, -R); ctx.lineTo(0, R * 0.15); ctx.stroke(); ctx.fillStyle = "#fff3dc"; oval(ctx, 0, R * 0.12, R * 0.1, R * 0.1); ctx.fill(); }
  if (!(mass > 0.02) || !ANCHORS[kind]) return;
  ANCHORS[kind].forEach(([x, y, a], i) => {
    const m = mass - rnd(i, 7) * Math.min(4, mass * 0.4);
    if (m <= 0) return;
    const L = R * 0.6 * Math.cbrt(m / 40) * (0.62 + 0.75 * rnd(i, 3)) * (kind === "thread" ? 1.25 : 1) * (key === "NaCl" || key === "KCl" ? 1.12 : 1);
    ctx.save(); ctx.translate(x * R, y * R); ctx.rotate(a + Math.PI / 2 + (rnd(i, 5) - 0.5) * 0.7); crystal(ctx, key, L); ctx.restore();
    const g = Math.sin(t * 1.7 + i * 2.1);
    if (g > 0.93) { ctx.save(); ctx.translate(x * R + Math.cos(a) * L * 0.8, y * R + Math.sin(a) * L * 0.8); glint(ctx, R * 0.24 * ((g - 0.93) / 0.07)); ctx.restore(); }
  });
}
function glint(ctx, r) { ctx.fillStyle = "#fff"; poly(ctx, 0, -r, r * 0.16, -r * 0.16, r, 0, r * 0.16, r * 0.16, 0, r, -r * 0.16, r * 0.16, -r, 0, -r * 0.16, -r * 0.16); ctx.fill(); }
/** A loose grain, seen as a small solid. */
function grain(ctx, key, x, y, r, i) {
  const c = LOOK[key], a = rnd(i, 9) * 1.4 - 0.7, w = key === "KNO3" ? 0.62 : 1;
  const p = [[-1, -0.75 * w], [0.9, -w], [1, 0.8 * w], [-0.85, w]].map(([u, v]) => [x + r * (u * Math.cos(a) - v * Math.sin(a)), y + r * (u * Math.sin(a) + v * Math.cos(a))]);
  ctx.fillStyle = rnd(i, 4) > 0.5 ? c.mid : c.hi; poly(ctx, ...p.flat()); ctx.fill();
  ctx.fillStyle = c.lo; poly(ctx, ...p[1], ...p[2], ...p[3]); ctx.fill();
}
function heap(ctx, key, cx, floor, width, mass, size, fine) {
  if (mass < 0.03) return;
  const r = size * mix(1, 0.55, fine);
  const n = Math.min(420, Math.ceil((mass / 0.62) * mix(1, 2.4, fine)));
  let row = 0, left = n, i = 0;
  while (left > 0 && row < 40) {
    const w = Math.max(r * 2, width * (0.98 - row * 0.05) - row * r * 0.9);
    const per = Math.max(1, Math.floor(w / (r * 1.75)));
    const k = Math.min(per, left);
    for (let j = 0; j < k; j++, i++) grain(ctx, key, cx + (j - (k - 1) / 2) * r * 1.75 + (rnd(i, 1) - 0.5) * r * 0.9, floor - r * 0.9 - row * r * 1.35 - rnd(i, 2) * r * 0.5, r * (0.75 + rnd(i, 6) * 0.4), i);
    left -= k; row++;
  }
}

// ---------- the room (static, cached) ----------
let cache = null;
function room(view, g, fish) {
  const key = `${view.w}x${view.h}x${fish}x${window.devicePixelRatio}`;
  if (cache?.key === key) return cache.canvas;
  const dpr = window.devicePixelRatio || 1;
  const canvas = document.createElement("canvas");
  canvas.width = Math.round(view.w * dpr); canvas.height = Math.round(view.h * dpr);
  const ctx = canvas.getContext("2d");
  ctx.scale(dpr, dpr);
  paintRoom(ctx, g);
  cache = { key, canvas };
  return canvas;
}
function wood(ctx, x, y, w, h, a, b, seed) {
  ctx.save(); ctx.beginPath(); ctx.rect(x, y, w, h); ctx.clip();
  ctx.fillStyle = down(ctx, y, y + h, a, b); ctx.fillRect(x, y, w, h);
  ctx.strokeStyle = "rgba(70,30,15,.17)"; ctx.lineWidth = 1;
  for (let i = 0; i < h / 7; i++) { const yy = y + 4 + i * 7 + rnd(i, seed) * 4; ctx.beginPath(); ctx.moveTo(x, yy); ctx.bezierCurveTo(x + w * 0.3, yy + rnd(i, seed + 1) * 6 - 3, x + w * 0.6, yy + rnd(i, seed + 2) * 6 - 3, x + w, yy); ctx.stroke(); }
  ctx.restore();
}
function fern(ctx, x, y, a, len, depth) {
  if (len < 2.5) return;
  const x2 = x + Math.cos(a) * len, y2 = y + Math.sin(a) * len;
  ctx.lineWidth = 0.35 + depth * 0.32; ctx.beginPath(); ctx.moveTo(x, y); ctx.lineTo(x2, y2); ctx.stroke();
  if (!depth) return;
  for (let i = 1; i <= 5; i++) { const t = i / 5.5; for (const k of [-1, 1]) fern(ctx, mix(x, x2, t), mix(y, y2, t), a + k * 1.0, len * 0.42 * (1.1 - t * 0.7), depth - 1); }
}
let frostTile = null;
function frost() {
  if (frostTile) return frostTile;
  const c = document.createElement("canvas"); c.width = c.height = 260;
  const ctx = c.getContext("2d");
  ctx.fillStyle = "rgba(190,224,250,.34)"; ctx.fillRect(0, 0, 260, 260);
  ctx.strokeStyle = "rgba(255,255,255,.42)"; ctx.lineCap = "round";
  for (let i = 0; i < 26; i++) for (const dx of [-260, 0, 260]) for (const dy of [-260, 0, 260]) fern(ctx, rnd(i, 1) * 260 + dx, rnd(i, 2) * 260 + dy, rnd(i, 3) * TAU, 38 + rnd(i, 4) * 46, 2); // wraps round, so the tile has no seam
  return (frostTile = c);
}
function paintRoom(ctx, g) {
  const { w, h, small } = g;
  ctx.fillStyle = down(ctx, 0, g.shelf.y, "#3a2745", "#6d3c50", "#8d5450"); ctx.fillRect(0, 0, w, h);
  // damask wallpaper
  ctx.fillStyle = "rgba(255,226,190,.055)";
  const q = small ? 26 : 46;
  for (let j = 0; j * q * 0.8 < g.shelf.y; j++) for (let i = -1; i * q < w + q; i++) { const x = i * q + (j % 2 ? q / 2 : 0), y = j * q * 0.8; poly(ctx, x, y - q * 0.3, x + q * 0.17, y, x, y + q * 0.3, x - q * 0.17, y); ctx.fill(); }
  glow(ctx, g.cup.cx, g.cup.y + g.cup.h * 0.6, g.cup.h * 1.7, "rgba(255,190,110,.5)", 0.75);
  // the bench: beaker and window stand on it
  const by = g.stand + g.base - (small ? 7 : 16);
  wood(ctx, 0, by, w, g.shelf.y - by, "#c98a50", "#9b5f35", 3);
  ctx.fillStyle = "rgba(255,226,170,.5)"; ctx.fillRect(0, by, w, small ? 1 : 2);
  // shelf with tools under the bench edge
  wood(ctx, 0, g.shelf.y, w, h - g.shelf.y, "#6d4029", "#4c2a1e", 11);
  ctx.fillStyle = "rgba(0,0,0,.28)"; ctx.fillRect(0, g.shelf.y, w, small ? 3 : 7);
  // window frame: the pane with the graph, and the shop display under it
  const f = small ? 3 : 8;
  const frame = { x: g.pane.x - f, y: g.pane.y - f + (small ? 1 : 0), w: g.pane.w + f * 2, h: g.shop.y + g.shop.h - g.pane.y + f * 2 - (small ? 3 : 4) };
  ctx.save(); ctx.shadowColor = "rgba(20,8,20,.5)"; ctx.shadowBlur = small ? 6 : 18; ctx.shadowOffsetY = small ? 2 : 5;
  ctx.fillStyle = down(ctx, frame.y, frame.y + frame.h, "#fbf1de", "#dcc5a0"); rr(ctx, frame.x, frame.y, frame.w, frame.h, small ? 4 : 9); ctx.fill(); ctx.restore();
  const p = g.pane;
  ctx.save(); rr(ctx, p.x, p.y, p.w, p.h, small ? 2 : 4); ctx.clip();
  ctx.fillStyle = down(ctx, p.y, p.y + p.h, "#0d1b3f", "#1c3a6b", "#33568c"); ctx.fillRect(p.x, p.y, p.w, p.h);
  ctx.fillStyle = "#fff"; for (let i = 0; i < 26; i++) { ctx.globalAlpha = 0.16 + rnd(i, 1) * 0.35; oval(ctx, p.x + rnd(i, 2) * p.w, p.y + rnd(i, 3) * p.h * 0.6, 0.8, 0.8); ctx.fill(); } ctx.globalAlpha = 1;
  ctx.strokeStyle = "rgba(223,242,255,.3)"; // frost in the corners of the glass
  for (const [x, y, a] of [[p.x, p.y, 0.5], [p.x + p.w, p.y, 2.6], [p.x + p.w, p.y + p.h, 3.8], [p.x, p.y + p.h, -0.6]]) for (let i = -1; i < 2; i++) fern(ctx, x, y, a + i * 0.45, (small ? 20 : 52) * (1 - Math.abs(i) * 0.25), 2);
  ctx.restore();
  // the street behind the display
  const d = g.shop;
  ctx.save(); rr(ctx, d.x, d.y, d.w, d.h, small ? 2 : 4); ctx.clip();
  ctx.fillStyle = down(ctx, d.y, d.y + d.h, "#2b4a7d", "#7d7fa6", "#e7b7a0"); ctx.fillRect(d.x, d.y, d.w, d.h);
  for (let i = 0, x = d.x - 8; x < d.x + d.w; i++) {
    const bw = d.h * (0.34 + rnd(i, 1) * 0.3), bh = d.h * (0.38 + rnd(i, 2) * 0.32), y = d.y + d.h * 0.86 - bh;
    ctx.fillStyle = ["#3b3f66", "#4a4470", "#35456e"][i % 3]; ctx.fillRect(x, y, bw, bh + d.h);
    ctx.fillStyle = "#f4f8ff"; poly(ctx, x - 3, y + 1, x + bw / 2, y - d.h * 0.16, x + bw + 3, y + 1); ctx.fill();
    ctx.fillStyle = "#ffd37a"; for (let j = 0; j < 4; j++) if (rnd(i, j + 5) > 0.3) ctx.fillRect(x + bw * (j % 2 ? 0.6 : 0.2), y + bh * (j > 1 ? 0.52 : 0.18), bw * 0.2, bh * 0.2);
    x += bw + d.h * 0.05;
  }
  ctx.fillStyle = "#eef5ff"; oval(ctx, d.x + d.w / 2, d.y + d.h * 1.12, d.w * 0.7, d.h * 0.32); ctx.fill();
  ctx.restore();
  // velvet sill for the crystals
  const v = small ? 9 : 22;
  ctx.fillStyle = down(ctx, d.y + d.h - v, d.y + d.h, "#a3283f", "#741a30"); rr(ctx, d.x, d.y + d.h - v, d.w, v, [0, 0, 3, 3]); ctx.fill();
  ctx.fillStyle = "rgba(255,190,190,.35)"; ctx.fillRect(d.x, d.y + d.h - v, d.w, small ? 1 : 2);
}

// ---------- the window ----------
function snow(ctx, r, t, n, size) {
  ctx.fillStyle = "#fff";
  for (let i = 0; i < n; i++) { const v = 0.05 + rnd(i, 2) * 0.05; ctx.globalAlpha = 0.35 + rnd(i, 3) * 0.45; oval(ctx, r.x + ((rnd(i, 1) + Math.sin(t * 0.5 + i) * 0.02) % 1) * r.w, r.y + ((rnd(i, 4) + t * v) % 1) * r.h, size * (0.6 + rnd(i, 5)), size * (0.6 + rnd(i, 5))); ctx.fill(); }
  ctx.globalAlpha = 1;
}
/** A white fox who came to look at the crystals. */
function fox(ctx, x, y, k, t, joy) {
  ctx.save(); ctx.translate(x, y + (joy > 0 ? -Math.abs(Math.sin(t * 9)) * 5 * k : 0)); ctx.scale(k, k);
  for (const e of [-1, 1]) { ctx.fillStyle = "#e9eef8"; poly(ctx, e * 25, -30, e * 27, -60, e * 6, -42); ctx.fill(); ctx.fillStyle = "#f3a9ae"; poly(ctx, e * 22, -34, e * 23.5, -52, e * 11, -41); ctx.fill(); }
  ctx.fillStyle = "#c8432f"; rr(ctx, -21, -9, 42, 14, 6); ctx.fill(); ctx.fillStyle = "#ffe0a8"; for (const q of [-14, -4, 6]) ctx.fillRect(q, -9, 4, 14);
  ctx.fillStyle = down(ctx, -46, -4, "#ffffff", "#dfe7f5"); ctx.beginPath(); ctx.moveTo(-28, -30); ctx.bezierCurveTo(-26, -50, 26, -50, 28, -30); ctx.bezierCurveTo(28, -16, 10, -4, 0, -4); ctx.bezierCurveTo(-10, -4, -28, -16, -28, -30); ctx.fill();
  ctx.fillStyle = "rgba(243,140,150,.45)"; oval(ctx, -17, -20, 4.5, 3); ctx.fill(); oval(ctx, 17, -20, 4.5, 3); ctx.fill();
  const blink = Math.sin(t * 0.9) > 0.985;
  ctx.fillStyle = ctx.strokeStyle = "#2b2236"; ctx.lineWidth = 2.2; ctx.lineCap = "round";
  for (const e of [-11, 11]) { if (joy > 0 || blink) { ctx.beginPath(); ctx.arc(e, -25, 3.6, Math.PI * 1.1, Math.PI * 1.9); ctx.stroke(); } else { oval(ctx, e, -27, 3.4, 4.3); ctx.fill(); ctx.fillStyle = "#fff"; oval(ctx, e + 1.1, -28.8, 1.3, 1.3); ctx.fill(); ctx.fillStyle = "#2b2236"; } }
  oval(ctx, 0, -14.5, 3.4, 2.6); ctx.fill();
  ctx.lineWidth = 1.6; ctx.beginPath(); ctx.moveTo(-5, -9.5); ctx.quadraticCurveTo(0, joy > 0 ? -4 : -7.5, 5, -9.5); ctx.stroke();
  for (const e of [-1, 1]) { ctx.fillStyle = "#fff"; rr(ctx, e * 25 - 7, -4, 14, 9, 4.5); ctx.fill(); ctx.strokeStyle = "#c6d1e4"; ctx.lineWidth = 1; ctx.beginPath(); ctx.moveTo(e * 25 - 2, 0); ctx.lineTo(e * 25 - 2, 4); ctx.moveTo(e * 25 + 2, 0); ctx.lineTo(e * 25 + 2, 4); ctx.stroke(); }
  ctx.restore();
}
const domeAt = (g, i) => { const w = g.shop.w - (g.small ? 42 : 96); return { x: g.shop.x + (w * (i + 0.5)) / DOMES, y: g.shop.y + g.shop.h - (g.small ? 11 : 26), r: Math.min(w / DOMES / 2 - 3, g.shop.h * (g.small ? 0.34 : 0.31)) }; };
function display(ctx, s, g) {
  const d = g.shop, t = s._clock, sm = g.small;
  ctx.save(); rr(ctx, d.x, d.y, d.w, d.h, sm ? 2 : 4); ctx.clip();
  snow(ctx, d, t, sm ? 14 : 34, sm ? 0.8 : 1.6);
  fox(ctx, d.x + d.w - (sm ? 21 : 48), d.y + d.h - (sm ? 9 : 22), sm ? 0.56 : 1.32, t, Math.max(s._joy ?? 0, s._party !== undefined && s._party < 3 ? 1 : 0));
  const carry = s._drag?.crystal && s._drag.moved;
  if (carry) { ctx.fillStyle = `rgba(255,210,110,${0.25 + 0.12 * Math.sin(t * 6)})`; ctx.fillRect(d.x, d.y, d.w, d.h); }
  for (let i = 0; i < DOMES; i++) {
    const q = domeAt(g, i), c = s.shelf[i], r = q.r;
    ctx.fillStyle = "#4d2a1c"; oval(ctx, q.x, q.y, r * 1.05, r * 0.24); ctx.fill(); ctx.fillStyle = "#7a4630"; oval(ctx, q.x, q.y - r * 0.08, r * 1.05, r * 0.22); ctx.fill();
    ctx.fillStyle = "rgba(255,255,255,.13)"; ctx.strokeStyle = "rgba(255,255,255,.65)"; ctx.lineWidth = sm ? 0.8 : 1.4;
    ctx.beginPath(); ctx.moveTo(q.x - r * 0.88, q.y - r * 0.1); ctx.lineTo(q.x - r * 0.88, q.y - r * 1.05); ctx.arc(q.x, q.y - r * 1.05, r * 0.88, Math.PI, 0); ctx.lineTo(q.x + r * 0.88, q.y - r * 0.1); ctx.fill(); ctx.stroke();
    if (c) {
      const land = s._landed?.i === i ? clamp(s._landed.t / 0.5, 0, 1) : 1;
      ctx.save(); ctx.translate(q.x, q.y - r * 0.95 - (1 - easeOut(land)) * r); const k = mix(1.5, 1, easeOut(land)); ctx.scale(k, k);
      hung(ctx, c.shape, c.solute, c.mass, r * 0.44 / Math.max(1, Math.cbrt(c.mass / 55)), t); ctx.restore();
      if (land < 1) glow(ctx, q.x, q.y - r, r * 2, "rgba(255,240,190,.9)", 1 - land);
    }
    const text = c ? `${c.jar ? `${c.jar}: ` : ""}${num(c.mass, sm ? 1 : 2)} g` : i === Math.min(s.shelf.length, DOMES - 1) && !sm && !isFish(s) ? (s.mission === "star" && !s.done.star ? "cần 40 g" : s.mission === "jars" && !s.done.jars ? "cần 50 g" : "") : "";
    if (text) { ctx.font = font(sm ? 8 : 12, 700); const tw = ctx.measureText(text).width + (sm ? 5 : 12); ctx.fillStyle = c ? "#fff4da" : "rgba(255,244,218,.75)"; rr(ctx, q.x - tw / 2, q.y + (sm ? 1 : 3), tw, sm ? 9.5 : 18, 3); ctx.fill(); txt(ctx, text, q.x, q.y + (sm ? 6 : 12.5), { size: sm ? 8 : 12, weight: 700, align: "center" }); }
  }
  if (carry) txt(ctx, "Thả vào đây", d.x + d.w / 2, d.y + (sm ? 7 : 16), { size: sm ? 10 : 15, weight: 800, color: "#5b1a20", align: "center", halo: "rgba(255,238,200,.95)" });
  ctx.restore();
}

function curvePath(ctx, s, g, value, a, b, first = true) {
  const pts = [a];
  for (let t = Math.floor(a / 10) * 10 + 10; t < b; t += 10) pts.push(t);
  pts.push(b);
  pts.forEach((t, i) => ctx[i || !first ? "lineTo" : "moveTo"](PX(g, s, t), PY(g, s, value(t))));
}
function graph(ctx, s, g) {
  const { plot: p, pane, small: sm } = g, fish = isFish(s);
  const tMax = T_AXIS(s), vMax = fish ? O_MAX : S_MAX, dv = fish ? 0.4 : sm ? 40 : 20;
  const mine = traceKey(s), key = soluteKey(s);
  const look = fish ? { curve: "#a9ecff" } : s.mission === "jars" ? JAR_LOOK[s.jar] : LOOK[key];
  const T0 = fish ? s.tank : s.temp;
  const value = k => (k === "O2" ? airOxygen : t => solubility(JARS.includes(k) ? soluteKey({ ...s, jar: k }) : k, t));
  ctx.save(); rr(ctx, pane.x, pane.y, pane.w, pane.h, sm ? 2 : 4); ctx.clip();
  snow(ctx, pane, s._clock * 0.6 + 9, sm ? 8 : 20, sm ? 0.6 : 1.1);
  // header
  txt(ctx, fish ? "O₂ tan được: mg trong 100 g nước" : sm ? "Độ tan S: g / 100 g nước" : "Độ tan S: số gam tan được trong 100 g nước", pane.x + (sm ? 5 : 14), pane.y + (sm ? 9.5 : 20), { size: sm ? 9.5 : 14.5, weight: 700, color: ICE, max: pane.w - (sm ? 72 : 164) });
  const ly = pane.y + (sm ? 20 : 41);
  let lx = pane.x + (sm ? 9 : 20);
  const legend = (paint, text) => { paint(lx); txt(ctx, text, lx + (sm ? 6 : 11), ly, { size: sm ? 8.5 : 12.5, weight: 600, color: "#c9dcf2" }); lx += ctx.measureText(text).width + (sm ? 17 : 34); };
  legend(x => { ctx.fillStyle = AMBER; oval(ctx, x, ly, sm ? 2.8 : 5, sm ? 2.8 : 5); ctx.fill(); }, fish ? "nước trong bể" : "đã tan");
  if (!fish) legend(x => { ctx.strokeStyle = AMBER; ctx.lineWidth = sm ? 1.2 : 1.8; oval(ctx, x, ly, sm ? 2.6 : 4.6, sm ? 2.6 : 4.6); ctx.stroke(); }, "đã cho vào");
  // grid
  ctx.strokeStyle = "rgba(200,225,255,.15)"; ctx.lineWidth = 1; ctx.beginPath();
  for (let t = 0; t <= tMax; t += 10) { ctx.moveTo(PX(g, s, t), p.y); ctx.lineTo(PX(g, s, t), p.y + p.h); }
  for (let v = 0; v <= vMax + 1e-9; v += dv) { ctx.moveTo(p.x, PY(g, s, v)); ctx.lineTo(p.x + p.w, PY(g, s, v)); } ctx.stroke();
  // frost where a found stretch of the curve says "too much"
  for (const [a, b] of s.showCurve ? [[0, tMax]] : s.traced[mine]) {
    if (b - a < 0.5 || (s.showCurve && s.mission === "jars")) continue;
    ctx.save(); ctx.beginPath(); ctx.moveTo(PX(g, s, a), p.y); curvePath(ctx, s, g, value(mine), a, b, false); ctx.lineTo(PX(g, s, b), p.y); ctx.closePath(); ctx.clip();
    ctx.fillStyle = ctx.createPattern(frost(), "repeat"); ctx.globalAlpha = 0.85; ctx.fillRect(p.x, p.y, p.w, p.h); ctx.restore();
    if (fish && b - a >= 10) txt(ctx, sm ? "thừa: thoát ra" : "thừa: O₂ thoát ra", PX(g, s, (a + b) / 2), p.y + p.h * 0.17, { size: sm ? 9 : 13, weight: 700, color: "#f3faff", align: "center", halo: "rgba(40,80,130,.55)" });
    if (fish || b - a < 24) continue;
    const m = clamp((a + b) / 2 - 8, a + 6, b - 6), top = value(mine)(m);
    if (PY(g, s, top) - p.y > (sm ? 40 : 90)) txt(ctx, sm ? "thừa: kết tinh" : "thừa ra: kết tinh", PX(g, s, m) - (sm ? 4 : 0), p.y + (PY(g, s, top) - p.y) * 0.42, { size: sm ? 9 : 13, weight: 700, color: "#f3faff", align: "center", halo: "rgba(40,80,130,.55)" });
    if (p.y + p.h - PY(g, s, value(mine)(b)) > (sm ? 34 : 60)) txt(ctx, "tan hết", PX(g, s, b - (sm ? 11 : 9)), p.y + p.h - (sm ? 9 : 18), { size: sm ? 9 : 13, weight: 700, color: "#9fc3ea", align: "center" });
  }
  // axes
  ctx.strokeStyle = "rgba(223,242,255,.75)"; ctx.lineWidth = sm ? 1 : 1.6; ctx.beginPath(); ctx.moveTo(p.x, p.y - (sm ? 2 : 6)); ctx.lineTo(p.x, p.y + p.h); ctx.lineTo(p.x + p.w + (sm ? 3 : 8), p.y + p.h); ctx.stroke();
  const tick = { size: sm ? 8.5 : 12, weight: 600, color: "#c9dcf2" };
  for (let t = 0; t <= tMax; t += sm ? 20 : 10) txt(ctx, `${t}`, PX(g, s, t), p.y + p.h + (sm ? 8 : 12), { ...tick, align: "center" });
  for (let v = 0; v <= vMax + 1e-9; v += sm && !fish ? 40 : fish ? 0.4 : 20) txt(ctx, num(v, 1), p.x - (sm ? 4 : 7), PY(g, s, v), { ...tick, align: "right" });
  txt(ctx, sm ? "°C" : "Nhiệt độ (°C)", p.x + p.w + (sm ? 8 : 8), p.y + p.h + (sm ? 8 : 27), { ...tick, align: "right", color: "#9db8d8", size: sm ? 8 : 12 });

  // curves: the ones found so far, or all of them on request
  const line = (k, a, b, color, width, dash) => { ctx.strokeStyle = color; ctx.lineWidth = width; ctx.lineCap = ctx.lineJoin = "round"; ctx.setLineDash(dash ?? []); ctx.beginPath(); curvePath(ctx, s, g, value(k), a, b); ctx.stroke(); ctx.setLineDash([]); };
  const wide = sm ? 2.4 : 4;
  const names = [];
  const jars = s.mission === "jars";
  if (fish) { if (s.showCurve) line("O2", 0, 50, look.curve, wide * 0.6, [5, 4]); }
  else for (const k of Object.keys(SOLUTES)) {
    const on = k === mine;
    if (s.showCurve) { line(k, 0, 80, LOOK[k].curve, on ? wide : sm ? 1.2 : 1.8, on ? undefined : [5, 4]); names.push([k, SOLUTES[k].formula, LOOK[k].curve]); }
    else if (!on && !jars) for (const [a, b] of s.traced[k]) { ctx.globalAlpha = 0.6; line(k, a, b, LOOK[k].curve, sm ? 1.2 : 1.8); ctx.globalAlpha = 1; if (b - a > 25) names.push([k, SOLUTES[k].formula, LOOK[k].curve]); }
  }
  if (jars) {
    const tags = [];
    for (const j of JARS) for (const [a, b] of s.traced[j]) { line(j, a, b, JAR_LOOK[j].curve, j === s.jar ? wide : wide * 0.65); if (b - a > 6) tags.push({ j, x: PX(g, s, b) + (sm ? 6 : 10), y: PY(g, s, value(j)(b)) - (sm ? 4 : 6) }); }
    // letters at the ends keep clear of each other
    tags.sort((q, w) => q.y - w.y).forEach((q, i) => { for (const o of tags.slice(0, i)) if (Math.abs(o.x - q.x) < 14 && q.y - o.y < (sm ? 10 : 15)) q.y = o.y + (sm ? 10 : 15); txt(ctx, q.j, q.x, q.y, { size: sm ? 9.5 : 14, weight: 800, color: JAR_LOOK[q.j].curve, halo: "rgba(13,27,63,.8)" }); });
  }
  else for (const [a, b] of s.traced[mine]) { if (b - a > 0.2) { ctx.save(); ctx.shadowColor = look.curve; ctx.shadowBlur = sm ? 4 : 9; line(mine, a, b, look.curve, wide); ctx.restore(); } }
  const spot = { KNO3: [62, -1, "right"], KCl: [47, -1, "center"], NaCl: [73, 1, "center"], CuSO4: [12, 1, "center"] };
  for (const [k, text, color] of names) { const [t, dir, align] = spot[k]; txt(ctx, text, PX(g, s, t) - (align === "right" ? (sm ? 5 : 9) : 0), PY(g, s, value(k)(t)) + dir * (sm ? 7 : 12), { size: sm ? 8.5 : 12.5, weight: 700, color, align, halo: "rgba(13,27,63,.75)" }); }
  // the values met on the way, at the round temperatures
  if (!fish) for (let t = 0; t <= 80; t += 10) {
    if (!(s.showCurve && !jars) && !isTraced(s, mine, t)) continue;
    const x = PX(g, s, t), y = PY(g, s, value(mine)(t));
    ctx.fillStyle = "#fff"; oval(ctx, x, y, sm ? 1.8 : 3.2, sm ? 1.8 : 3.2); ctx.fill();
    if (sm && t % 20) continue;
    if (sm && names.length > 1 && (t === 0 || Math.abs(t - T0) < 12)) continue;
    const flat = value(mine)(80) < 90;
    if (flat && Math.abs(t - T0) < 3) continue; // the amber tag says it
    txt(ctx, num(value(mine)(t), 1), x + (flat ? 0 : sm ? 3 : 7), y + (flat && names.length ? -1 : 1) * (sm ? 7.5 : 13), { size: sm ? 8.5 : 12, weight: 700, color: "#fff", align: flat ? "center" : t === 80 ? "right" : "left", halo: "rgba(13,27,63,.7)" });
  }
  // the beaker itself: how much is dissolved, how much was put in
  const T = T0;
  const v = fish ? airOxygen(T) : strength(s), all = fish ? v : (100 * s.added) / s.water;
  const x = PX(g, s, T), y = PY(g, s, v), yAll = PY(g, s, all);
  ctx.setLineDash([3, 3]); ctx.strokeStyle = "rgba(255,200,90,.75)"; ctx.lineWidth = sm ? 1 : 1.4; ctx.beginPath(); ctx.moveTo(p.x, y); ctx.lineTo(x, y); ctx.lineTo(x, p.y + p.h); ctx.stroke(); ctx.setLineDash([]);
  if (y - yAll > (sm ? 3 : 5)) {
    ctx.strokeStyle = "rgba(255,255,255,.85)"; ctx.lineWidth = sm ? 2.4 : 4; ctx.beginPath(); ctx.moveTo(x, y); ctx.lineTo(x, yAll); ctx.stroke();
    ctx.fillStyle = "#1c3a6b"; ctx.strokeStyle = AMBER; ctx.lineWidth = sm ? 1.8 : 2.8;
    if (all > S_MAX) { poly(ctx, x, p.y - (sm ? 5 : 9), x - (sm ? 4 : 7), p.y + 2, x + (sm ? 4 : 7), p.y + 2); ctx.fill(); ctx.stroke(); } else { oval(ctx, x, yAll, sm ? 3.6 : 6.5, sm ? 3.6 : 6.5); ctx.fill(); ctx.stroke(); }
    if (y - yAll > (sm ? 26 : 34)) { const right = x < p.x + p.w * 0.12; txt(ctx, "rắn", x + (right ? 1 : -1) * (sm ? 5 : 9), (y + yAll) / 2, { size: sm ? 9 : 13, weight: 700, color: "#fff", align: right ? "left" : "right", halo: "rgba(28,58,107,.8)" }); }
  }
  glow(ctx, x, y, sm ? 13 : 26, "rgba(255,190,70,.9)", 0.75 + 0.2 * Math.sin(s._clock * 3));
  ctx.fillStyle = AMBER; ctx.strokeStyle = "#fff"; ctx.lineWidth = sm ? 1.3 : 2.2; oval(ctx, x, y, sm ? 4 : 7.5, sm ? 4 : 7.5); ctx.fill(); ctx.stroke();
  // read it off the axes
  const tag = (text, cx, cy, align) => { ctx.font = font(sm ? 9 : 13, 800); const w = ctx.measureText(text).width + (sm ? 5 : 10), h = sm ? 11 : 19; const lx = align === "right" ? cx - w : clamp(cx - w / 2, p.x - 4, pane.x + pane.w - w - 2); ctx.fillStyle = AMBER; rr(ctx, lx, cy - h / 2, w, h, 3); ctx.fill(); txt(ctx, text, lx + w / 2, cy + 0.5, { size: sm ? 9 : 13, weight: 800, color: "#402200", align: "center" }); };
  tag(num(v, fish ? 2 : sm && v >= 100 ? 0 : 1), p.x - (sm ? 1 : 2), y, "right");
  tag(num(T, 0), x, p.y + p.h + (sm ? 8 : 12));
  // is it full?
  if (!fish && s.added > 0) {
    const st = statusOf(s), over = st === STATUS.supersaturated, wait = isWaiting(s);
    const text = over && !wait ? "đang kết tinh" : over ? "quá bão hòa" : st === STATUS.saturated ? "bão hòa" : solidOf(s) > 0.01 ? "đang tan" : "chưa bão hòa";
    ctx.font = font(sm ? 9 : 13.5, 800); const w = ctx.measureText(text).width + (sm ? 9 : 20), h = sm ? 13 : 24;
    const bx = pane.x + pane.w - w - (sm ? 4 : 12), by = pane.y + (sm ? 19 : 37);
    ctx.fillStyle = over ? "#ff8f7a" : st === STATUS.saturated ? AMBER : "#8fd6b4"; rr(ctx, bx, by, w, h, h / 2); ctx.fill(); txt(ctx, text, bx + w / 2, by + h / 2 + 0.5, { size: sm ? 9 : 13.5, weight: 800, color: "#2b1a12", align: "center" });
  }
  if (!s.showCurve && !s.traced[mine].length) block(ctx, "Đường độ tan còn ẩn. Cho muối tới khi không tan nữa, chấm sáng sẽ chạm vào đường và vẽ nó ra.", p.x + (sm ? 12 : 30), p.y + p.h * 0.36, p.w - (sm ? 20 : 60), { size: sm ? 10 : 15, lines: 4, weight: 600, color: "#cfe3f8", lead: 1.35 });
  ctx.restore();
}

// ---------- the beaker ----------
function glassPath(ctx, c, inset = 0) {
  const r = Math.min(16, c.w * 0.1), l = c.x + inset, q = c.x + c.w - inset, b = c.floor - inset;
  ctx.beginPath(); ctx.moveTo(l, c.y); ctx.lineTo(l, b - r); ctx.quadraticCurveTo(l, b, l + r, b); ctx.lineTo(q - r, b); ctx.quadraticCurveTo(q, b, q, b - r); ctx.lineTo(q, c.y);
}
function rodAt(s, g) {
  const c = g.cup, d = s._drag;
  if (d?.rod && inCup(g, d)) return { x: clamp(d.x, c.x + c.w * 0.12, c.x + c.w * 0.88), y: clamp(d.y, c.floor - c.h * s._level * 0.7, c.floor - 4) };
  if (s._auto > 0) return { x: c.cx + Math.cos(s._clock * 9) * c.w * 0.3, y: c.floor - c.h * 0.1 + Math.sin(s._clock * 9) * c.h * 0.05 };
  return null;
}
const inCup = (g, p, up = 0.45) => p.x > g.cup.x - g.cup.w * 0.12 && p.x < g.cup.x + g.cup.w * 1.12 && p.y > g.cup.y - g.cup.h * up && p.y < g.cup.floor + g.base * 0.5;

function beaker(ctx, s, g) {
  const c = g.cup, sm = g.small, t = s._clock, key = soluteKey(s), k = sm ? 0.42 : 1;
  const top = c.floor - c.h * s._level;
  const shake = s._shake > 0 ? Math.sin(t * 60) * 3 * k : 0;
  ctx.save(); ctx.translate(shake, 0);
  stand(ctx, s, g);
  // liquid
  ctx.save(); glassPath(ctx, c, sm ? 1 : 2); ctx.clip();
  const conc = clamp(strength(s) / 40, 0, 1);
  ctx.fillStyle = "rgba(255,255,255,.07)"; ctx.fillRect(c.x, c.y, c.w, c.h);
  ctx.fillStyle = key === "CuSO4" && s.dissolved > 0 ? down(ctx, top, c.floor, `rgba(${mix(150, 60, conc)},${mix(205, 150, conc)},245,.62)`, `rgba(${mix(130, 30, conc)},${mix(185, 110, conc)},230,.72)`) : down(ctx, top, c.floor, "rgba(168,214,240,.42)", "rgba(120,178,218,.55)");
  ctx.fillRect(c.x, top, c.w, c.h);
  // slow veils where solid is going into solution
  const melting = statusOf(s) === STATUS.unsaturated && solidOf(s) > 0.05;
  if (melting) for (let i = 0; i < 9; i++) {
    const q = (t * (0.18 + 0.4 * s._stir) + rnd(i, 1)) % 1, x = c.x + c.w * (0.12 + 0.76 * rnd(i, 2));
    ctx.strokeStyle = `rgba(255,255,255,${0.4 * Math.sin(Math.PI * q)})`; ctx.lineWidth = 1 + 2 * k; ctx.beginPath(); ctx.moveTo(x, c.floor - q * c.h * s._level * 0.7); ctx.quadraticCurveTo(x + 9 * k * Math.sin(t * 2 + i), c.floor - (q + 0.12) * c.h * s._level * 0.7, x + 4 * k, c.floor - (q + 0.24) * c.h * s._level * 0.7); ctx.stroke();
  }
  const near = c.floor - (sm ? 1.5 : 3), gs = sm ? 2 : 4.4;
  heap(ctx, key, c.cx, near, c.w * 0.92, s._heap, gs, s.fine);
  if (s._stir > 0.05) { // grains lifted by stirring, and the whirl
    const n = Math.min(30, Math.ceil(s._heap * 1.2));
    for (let i = 0; i < n; i++) { const a = t * (5 + rnd(i, 1) * 3) + i * 2.4; grain(ctx, key, c.cx + Math.cos(a) * c.w * 0.4 * rnd(i, 2), near - s._stir * c.h * s._level * (0.1 + 0.45 * rnd(i, 3)) + Math.sin(a) * 4 * k, gs * 0.8, i); }
    ctx.strokeStyle = `rgba(255,255,255,${0.5 * s._stir})`; ctx.lineWidth = 1 + k;
    for (let i = 0; i < 3; i++) { ctx.beginPath(); ctx.ellipse(c.cx, top + c.h * s._level * (0.12 + i * 0.2), c.w * (0.36 - i * 0.06), 7 * k + 2, 0, t * 7 + i, t * 7 + i + 3.9); ctx.stroke(); }
  }
  for (const f of s._flakes) grain(ctx, key, c.x + c.w * (0.08 + 0.84 * f.x) + Math.sin(f.a) * 3 * k, mix(top, near, f.y), gs * 0.75, f.a);
  if (s._burst !== undefined && s._burst < 1.5) for (let i = 0; i < 40; i++) { const a = rnd(i, 1) * TAU, q = clamp(s._burst * 1.6 - rnd(i, 3) * 0.4, 0, 1); if (q <= 0) continue; ctx.save(); ctx.globalAlpha = 1 - s._burst / 1.5; ctx.translate(c.cx + Math.cos(a) * q * c.w * 0.45, mix(top, near, 0.5) + Math.sin(a) * q * c.h * 0.24); ctx.rotate(a + Math.PI / 2); crystal(ctx, key, (sm ? 9 : 22) * q); ctx.restore(); }
  ctx.restore();
  // surface
  ctx.fillStyle = key === "CuSO4" && s.dissolved > 0 ? "rgba(170,220,255,.6)" : "rgba(222,243,255,.55)"; oval(ctx, c.cx, top, c.w / 2 - (sm ? 1 : 2), sm ? 3 : 7); ctx.fill();
  ctx.strokeStyle = "rgba(255,255,255,.75)"; ctx.lineWidth = sm ? 0.8 : 1.4; ctx.stroke();

  // the thing on its string, tied to a pencil across the rim
  const lift = s._drag?.crystal && s._drag.moved;
  const h = hangAt(g);
  if (s.hang !== "none") {
    const py = c.y - (sm ? 4 : 9);
    if (!lift) {
      const sway = Math.sin(t * 1.3) * 0.02 + s._stir * Math.sin(t * 8) * 0.07;
      ctx.save(); ctx.translate(c.cx, py); ctx.rotate(sway);
      ctx.strokeStyle = "#fff3dc"; ctx.lineWidth = sm ? 1 : 1.8; ctx.beginPath(); ctx.moveTo(0, 0); ctx.lineTo(0, h.y - py - h.r * 0.9); ctx.stroke();
      ctx.translate(0, h.y - py); hung(ctx, s.hang, key, s.grown, h.r, t);
      if (s._growing) glow(ctx, 0, 0, h.r * 2.6, "rgba(255,255,255,.55)", 0.5 + 0.3 * Math.sin(t * 5));
      ctx.restore();
    }
    ctx.fillStyle = "#e9a72c"; rr(ctx, c.x - c.w * 0.1, py - (sm ? 2.5 : 5), c.w * 1.14, sm ? 5 : 10, 2); ctx.fill();
    ctx.fillStyle = "#c98514"; ctx.fillRect(c.x - c.w * 0.1, py, c.w * 1.14, sm ? 2.5 : 5);
    ctx.fillStyle = "#f3d9b1"; poly(ctx, c.x + c.w * 1.04, py - (sm ? 2.5 : 5), c.x + c.w * 1.04 + (sm ? 7 : 16), py, c.x + c.w * 1.04, py + (sm ? 2.5 : 5)); ctx.fill();
    ctx.fillStyle = "#e07a7a"; rr(ctx, c.x - c.w * 0.1 - (sm ? 3 : 7), py - (sm ? 2.5 : 5), sm ? 4 : 9, sm ? 5 : 10, 2); ctx.fill();
  }
  if (s._seedDrop !== undefined && s._seedDrop < 0.6) { const q = s._seedDrop / 0.6; ctx.save(); ctx.translate(c.cx + c.w * 0.16, mix(c.y - c.h * 0.2, near - 4, q * q)); ctx.rotate(q * 5); crystal(ctx, key, sm ? 8 : 16); ctx.restore(); }
  for (const q of s._grains) if (q.t > 0) grain(ctx, key, c.cx + q.x * 0.4 + (rnd(q.i, 1) - 0.5) * c.w * 0.3, mix(c.y - c.h * 0.22, near, (q.t / 0.9) ** 1.6), gs * (s.crushed ? 0.6 : 1), q.i);
  if (s._pour > 0) { ctx.strokeStyle = "rgba(190,230,250,.8)"; ctx.lineWidth = sm ? 4 : 10; ctx.lineCap = "round"; ctx.beginPath(); ctx.moveTo(c.x + c.w * 0.86, c.y - c.h * 0.16); ctx.quadraticCurveTo(c.x + c.w * 0.76, c.y, c.x + c.w * 0.76, top); ctx.stroke(); }
  const rod = rodAt(s, g);
  if (rod) { const x2 = rod.x + c.w * 0.2, y2 = c.y - c.h * 0.32; ctx.lineCap = "round"; ctx.strokeStyle = "rgba(235,250,255,.95)"; ctx.lineWidth = sm ? 3 : 7; ctx.beginPath(); ctx.moveTo(rod.x, rod.y); ctx.lineTo(x2, y2); ctx.stroke(); ctx.strokeStyle = "rgba(120,170,200,.7)"; ctx.lineWidth = sm ? 1 : 2; ctx.stroke(); }

  // glass over everything
  glassPath(ctx, c); ctx.strokeStyle = "rgba(235,248,255,.9)"; ctx.lineWidth = sm ? 1.6 : 3; ctx.stroke();
  ctx.beginPath(); ctx.ellipse(c.cx, c.y, c.w / 2, sm ? 3 : 7, 0, 0, TAU); ctx.lineWidth = sm ? 1.2 : 2.2; ctx.stroke();
  ctx.fillStyle = "rgba(255,255,255,.2)"; rr(ctx, c.x + c.w * 0.055, c.y + c.h * 0.08, c.w * 0.05, c.h * 0.78, 6); ctx.fill();
  ctx.fillStyle = "rgba(255,255,255,.1)"; rr(ctx, c.x + c.w * 0.13, c.y + c.h * 0.08, c.w * 0.02, c.h * 0.7, 4); ctx.fill();
  txt(ctx, `${fmt(s.water, 0)} g nước`, c.x + c.w * (sm ? 0.93 : 0.95), top + (sm ? 9 : 17), { size: sm ? 8.5 : 13, weight: 700, color: "#fff", align: "right", halo: "rgba(60,90,120,.55)" });
  // steam
  const hot = clamp((s.temp - 45) / 30, 0, 1) + (s._puff > 0 ? 1 : 0);
  if (hot > 0) for (let i = 0; i < 7; i++) { const q = (t * 0.35 + i / 7) % 1; ctx.fillStyle = `rgba(255,255,255,${0.2 * Math.min(1.4, hot) * Math.sin(Math.PI * q)})`; oval(ctx, c.x + c.w * (0.18 + 0.1 * i) + Math.sin(t * 2 + i) * 6 * k, c.y + c.h * 0.15 - q * c.h * 0.42, (7 + 11 * q) * k, (9 + 14 * q) * k); ctx.fill(); }
  // a wooden holder for the hot glass
  const grip = clamp((Math.max(s.temp, s.target) - 45) / 5, 0, 1);
  if (grip > 0) { ctx.save(); ctx.translate(c.x + c.w + (1 - grip) * 40 * k, c.y + c.h * 0.2); ctx.fillStyle = "#e2b377"; ctx.strokeStyle = "#a87238"; ctx.lineWidth = 1; for (const e of [-1, 1]) { rr(ctx, -c.w * 0.09, e * 4.5 * k * 1.3 - 4 * k, g.pane.x - c.x - c.w * 0.91 - (sm ? 3 : 8), 8 * k, 3 * k); ctx.fill(); ctx.stroke(); } ctx.fillStyle = "#8b95a5"; rr(ctx, sm ? 1 : 8, -9 * k, 5 * k, 18 * k, 2 * k); ctx.fill(); ctx.restore(); }
  ctx.restore();
}

function stand(ctx, s, g) {
  const c = g.cup, sm = g.small, k = sm ? 0.46 : 1, t = s._clock, y = c.floor + (sm ? 2 : 4), b = g.base - (sm ? 6 : 14);
  ctx.strokeStyle = "#3c3f4c"; ctx.lineWidth = 6 * k; ctx.lineCap = "round"; ctx.beginPath(); // tripod
  for (const e of [-1, 1]) { ctx.moveTo(c.cx + e * c.w * 0.44, y); ctx.lineTo(c.cx + e * c.w * 0.54, y + b); } ctx.stroke();
  const heating = s.temp < s.target, cold = (s.temp > s.target && s.cooling === "fast") || (isStill(s) && s.temp < 20) || (s.temp > s.target && s.temp <= 20);
  if (cold) { // a tray of ice pushed up under the gauze
    ctx.fillStyle = "#7fb4d8"; rr(ctx, c.cx - c.w * 0.4, y + 12 * k, c.w * 0.8, b - 12 * k, 5 * k); ctx.fill();
    for (let i = 0; i < 11; i++) { const x = c.cx + (i / 10 - 0.5) * c.w * 0.7, yy = y + (9 + 7 * rnd(i, 1)) * k; ctx.save(); ctx.translate(x, yy); ctx.rotate(rnd(i, 2)); ctx.fillStyle = i % 2 ? "#eefaff" : "#cdeafb"; rr(ctx, -9 * k, -8 * k, 18 * k, 16 * k, 3 * k); ctx.fill(); ctx.strokeStyle = "rgba(110,170,210,.8)"; ctx.lineWidth = 0.8; ctx.stroke(); ctx.restore(); }
    ctx.fillStyle = "#a56a3c"; rr(ctx, c.cx - c.w * 0.44, y + 24 * k, c.w * 0.88, b - 24 * k, 4 * k); ctx.fill();
    if (!sm) txt(ctx, "nước đá", c.cx, y + 24 * k + (b - 24 * k) / 2, { size: 13, weight: 700, color: CREAM, align: "center" });
  } else { // spirit lamp
    const ly = y + b, fire = heating ? 1 : s.temp > 20 && isStill(s) ? 0.5 : 0;
    ctx.fillStyle = "rgba(190,225,240,.6)"; ctx.beginPath(); ctx.moveTo(c.cx - 26 * k, ly); ctx.quadraticCurveTo(c.cx - 34 * k, ly - 22 * k, c.cx - 8 * k, ly - 27 * k); ctx.lineTo(c.cx + 8 * k, ly - 27 * k); ctx.quadraticCurveTo(c.cx + 34 * k, ly - 22 * k, c.cx + 26 * k, ly); ctx.closePath(); ctx.fill();
    ctx.fillStyle = "rgba(120,130,220,.6)"; ctx.fillRect(c.cx - 26 * k, ly - 12 * k, 52 * k, 12 * k); ctx.fillStyle = "#b98a4a"; rr(ctx, c.cx - 9 * k, ly - 33 * k, 18 * k, 8 * k, 2 * k); ctx.fill();
    if (fire) {
      const f = fire * (1 + 0.1 * Math.sin(t * 17) + 0.06 * Math.sin(t * 29)), H = 34 * k * f;
      glow(ctx, c.cx, ly - 45 * k, 62 * k * fire, "rgba(255,170,60,.85)");
      for (const [q, color] of [[1, "#ff9a2e"], [0.66, "#ffd65c"], [0.36, "#8fc4ff"]]) { ctx.fillStyle = color; ctx.beginPath(); ctx.moveTo(c.cx - 9 * k * q * fire, ly - 34 * k); ctx.quadraticCurveTo(c.cx - 11 * k * q, ly - 34 * k - H * 0.6 * q, c.cx + Math.sin(t * 11) * 2 * k, ly - 34 * k - H * q); ctx.quadraticCurveTo(c.cx + 11 * k * q, ly - 34 * k - H * 0.6 * q, c.cx + 9 * k * q * fire, ly - 34 * k); ctx.fill(); }
    } else { ctx.fillStyle = "#d9dee8"; ctx.beginPath(); ctx.moveTo(c.cx - 11 * k, ly - 31 * k); ctx.lineTo(c.cx - 7 * k, ly - 47 * k); ctx.lineTo(c.cx + 7 * k, ly - 47 * k); ctx.lineTo(c.cx + 11 * k, ly - 31 * k); ctx.fill(); }
  }
  ctx.fillStyle = "#565a6b"; rr(ctx, c.x - c.w * 0.06, y - 1, c.w * 1.12, 6 * k, 2); ctx.fill();
  ctx.strokeStyle = "rgba(255,255,255,.3)"; ctx.lineWidth = 0.7; ctx.beginPath(); for (let i = 0; i < 16; i++) { ctx.moveTo(c.x + (c.w * i) / 15, y - 1); ctx.lineTo(c.x + (c.w * i) / 15, y - 1 + 6 * k); } ctx.stroke();
}

/** The balance under the bench edge: nothing gets lost, it is only in another form. */
function ledger(ctx, s, g) {
  const sm = g.small, y0 = g.stand + g.base + g.sw + (sm ? 1 : 4), x = g.x0 + (sm ? 5 : 16), w = g.pane.x - x - (sm ? 7 : 22), hBar = sm ? 6 : 12;
  ctx.fillStyle = "rgba(60,30,18,.55)"; rr(ctx, x, y0, w, hBar, hBar / 2); ctx.fill();
  if (s.added > 0) {
    ctx.save(); rr(ctx, x, y0, w, hBar, hBar / 2); ctx.clip();
    let at = x; const loose = looseOf(s);
    for (const [m, color] of [[s.dissolved, "#7cc4ee"], [s.grown, "#ffffff"], [loose, "#e9c9a0"]]) { const q = (w * m) / s.added; ctx.fillStyle = color; ctx.fillRect(at, y0, q, hBar); at += q; }
    ctx.restore();
  }
  const g2 = n => grams(s, n), solid = solidOf(s);
  const line = s.added > 0 ? `${sm ? "" : `${num(s.added, 2)} g muối = `}${g2(s.dissolved)} g đã tan + ${g2(solid)} g rắn` : "chưa có muối";
  txt(ctx, line, x + w / 2, y0 + hBar + (sm ? 7.5 : 13), { size: sm ? 9 : 14, weight: 700, color: "#fff6e6", align: "center", max: w, halo: "rgba(70,34,16,.6)" });
  txt(ctx, `cân: ${num(s.water, 0)} g nước + ${num(s.added, 1)} g muối = ${num(s.water + s.added, 1)} g`, x + w / 2, y0 + hBar + (sm ? 17 : 30), { size: sm ? 8 : 12.5, weight: 600, color: "#ffe3bf", align: "center", max: w, halo: "rgba(70,34,16,.6)" });
}

// ---------- the fish tank ----------
function tank(ctx, s, g) {
  const sm = g.small, k = sm ? 0.42 : 1, t = s._clock, x = g.cup.x - (sm ? 6 : 26), w = g.pane.x - x - (sm ? 8 : 26), y = g.top + (sm ? 22 : 56), h = g.stand + g.base - y - (sm ? 6 : 14);
  const mood = fishMood(s.tank), warm = clamp((s.tank - 20) / 20, 0, 1), top = y + h * 0.13;
  ctx.fillStyle = "rgba(30,14,12,.35)"; oval(ctx, x + w / 2, y + h + 3 * k, w * 0.55, 9 * k); ctx.fill();
  ctx.save(); rr(ctx, x, y, w, h, 9 * k); ctx.clip();
  ctx.fillStyle = "rgba(255,255,255,.08)"; ctx.fillRect(x, y, w, h);
  ctx.fillStyle = down(ctx, top, y + h, `rgb(${mix(120, 190, warm)},${mix(208, 212, warm)},${mix(232, 190, warm)})`, `rgb(${mix(38, 96, warm)},${mix(128, 146, warm)},${mix(176, 140, warm)})`); ctx.fillRect(x, top, w, h);
  for (let i = 0; i < 40; i++) { ctx.fillStyle = ["#e8cf9f", "#cfae78", "#f4e4c0", "#b89262"][i % 4]; oval(ctx, x + (w * (i + 0.5)) / 40, y + h - 4 * k - rnd(i, 1) * 9 * k, 9 * k, 7 * k); ctx.fill(); }
  for (const [px, n, hh] of [[0.12, 5, 0.6], [0.88, 6, 0.5]]) for (let i = 0; i < n; i++) { ctx.strokeStyle = i % 2 ? "#3f9d5a" : "#2b7f49"; ctx.lineWidth = 6 * k; ctx.lineCap = "round"; const bx = x + w * px + (i - n / 2) * 8 * k; ctx.beginPath(); ctx.moveTo(bx, y + h - 8 * k); ctx.quadraticCurveTo(bx + Math.sin(t + i) * 10 * k, y + h * (1 - hh * 0.4), bx + Math.sin(t * 1.2 + i) * 16 * k, y + h * (1 - hh * (0.6 + 0.4 * rnd(i, 3)))); ctx.stroke(); }
  // dissolved oxygen: the number of dots follows the amount
  const n = Math.round(airOxygen(s.tank) * 44);
  for (let i = 0; i < 64; i++) {
    const a = clamp(n - i, 0, 1), dx = x + w * (0.05 + 0.9 * rnd(i, 1)) + Math.sin(t * 0.7 + i) * 6 * k, dy = mix(top + h * 0.06, y + h * 0.92, rnd(i, 2)) + Math.cos(t * 0.6 + i * 2) * 5 * k;
    if (a) { ctx.fillStyle = "rgba(255,255,255,.9)"; oval(ctx, dx - 2.6 * k, dy, 3.2 * k, 3.2 * k); ctx.fill(); oval(ctx, dx + 2.6 * k, dy, 3.2 * k, 3.2 * k); ctx.fill(); ctx.strokeStyle = "rgba(200,60,60,.75)"; ctx.lineWidth = 0.7; ctx.stroke(); }
    else if (s.tank < s.tankTarget && i < n + 6) { const q = (t * 0.7 + rnd(i, 5)) % 1; ctx.strokeStyle = `rgba(255,255,255,${0.9 * (1 - q)})`; ctx.lineWidth = 1; oval(ctx, dx, mix(dy, top, q), 6 * k, 6 * k); ctx.stroke(); }
  }
  [["#ff8a3c", "#fff", 1], ["#4f7df0", "#ffe071", 0.84], ["#f2c53d", "#e07a2c", 0.72]].forEach(([body, fin, z], i) => {
    const sp = mood === 2 ? 0.25 : mood ? 0.45 : 0.75, a = t * sp + i * 2.2, fx = x + w * (0.5 + 0.33 * Math.sin(a)), dir = Math.cos(a) >= 0 ? 1 : -1;
    const free = mix(top + h * 0.2, y + h * 0.8, 0.5 + 0.42 * Math.sin(a * 0.7 + i * 2)), gulp = top + (15 + i * 3) * k * z;
    s._fy ??= [free, free, free]; const goal = mood === 2 ? gulp : mood ? mix(free, gulp, 0.55) : free; s._fy[i] += (goal - s._fy[i]) * 0.04;
    ctx.save(); ctx.translate(fx, s._fy[i]); ctx.scale(dir * z * k * 1.25, z * k * 1.25); if (mood === 2) ctx.rotate(-0.5);
    ctx.fillStyle = fin; ctx.beginPath(); ctx.moveTo(-20, 0); ctx.lineTo(-38, -13 + Math.sin(t * 9 + i) * 5); ctx.lineTo(-33, 0); ctx.lineTo(-38, 13 + Math.sin(t * 9 + i) * 5); ctx.fill();
    poly(ctx, -8, -12, 2, -24, 10, -12); ctx.fill();
    ctx.fillStyle = body; oval(ctx, 0, 0, 25, 15); ctx.fill(); ctx.fillStyle = "rgba(255,255,255,.75)"; for (const q of [-9, 6]) { rr(ctx, q, -13.5, 4.5, 27, 2); ctx.fill(); }
    ctx.fillStyle = "#fff"; oval(ctx, 15, -4, 4.6, 4.6); ctx.fill(); ctx.fillStyle = "#26202c"; oval(ctx, 16, -4, 2.4, 2.6); ctx.fill();
    const open = mood === 2 ? 2 + 2.6 * Math.abs(Math.sin(t * 5 + i)) : 1.2; ctx.fillStyle = "#8a2f2f"; oval(ctx, 24, 3, 2.4, open); ctx.fill(); ctx.restore();
    if (mood === 2) { const q = (t * 0.8 + i * 0.3) % 1; ctx.strokeStyle = `rgba(255,255,255,${0.8 * (1 - q)})`; ctx.lineWidth = 1.4; oval(ctx, fx + dir * 24 * k, top, (6 + 22 * q) * k, (2 + 4 * q) * k); ctx.stroke(); }
  });
  ctx.fillStyle = "rgba(255,255,255,.55)"; ctx.fillRect(x, top - 1, w, sm ? 1 : 2);
  ctx.restore();
  ctx.strokeStyle = "rgba(240,250,255,.9)"; ctx.lineWidth = sm ? 1.8 : 3.4; rr(ctx, x, y, w, h, 9 * k); ctx.stroke();
  ctx.fillStyle = "rgba(255,255,255,.2)"; rr(ctx, x + w * 0.04, y + h * 0.17, w * 0.035, h * 0.7, 4); ctx.fill();
  if (s.tankTarget < s.tank || (s.tank < 25 && s.tank === s.tankTarget)) for (let i = 0; i < 4; i++) { ctx.save(); ctx.translate(x + w * (0.3 + i * 0.13), top + Math.sin(t * 2 + i) * 2 * k); ctx.rotate(0.3 * i); ctx.fillStyle = "rgba(240,251,255,.92)"; rr(ctx, -12 * k, -9 * k, 24 * k, 20 * k, 4 * k); ctx.fill(); ctx.strokeStyle = "rgba(120,180,215,.8)"; ctx.lineWidth = 1; ctx.stroke(); ctx.restore(); }
  const y1 = y + h + (sm ? 12 : 26);
  txt(ctx, ["Cá bơi khắp bể", "Cá bắt đầu ngoi lên", "Cá ngáp ở mặt nước"][mood], x + w / 2, y1, { size: sm ? 10.5 : 16, weight: 800, color: "#fff6e6", align: "center", max: w, halo: "rgba(70,34,16,.65)" });
  (sm ? ["nước ấm: ít O₂, cá lại cần thêm"] : ["Nước càng ấm, cá càng cần nhiều O₂", "mà nước lại giữ được ít hơn."]).forEach((line, i) => txt(ctx, line, x + w / 2, y1 + (sm ? 12 : 22 + i * 18), { size: sm ? 8.8 : 13.5, weight: 600, color: "#ffe3bf", align: "center", max: w * 1.1, halo: "rgba(70,34,16,.6)" }));
}

// ---------- thermometer ----------
function thermometer(ctx, s, g) {
  const sm = g.small, u = g.tube, fish = isFish(s), T = fish ? s.tank : s.temp, goal = fish ? s.tankTarget : s.target, [lo, hi, dt] = span(s);
  const r = u.r, by = u.bottom;
  ctx.fillStyle = "rgba(255,255,255,.9)"; rr(ctx, u.x - r, u.top - r, r * 2, by - u.top, r); ctx.fill(); oval(ctx, u.x, by, r * 1.7, r * 1.7); ctx.fill();
  const y = tubeY(g, s, T), col = T >= 45 ? "#e5402f" : T >= 15 ? "#e8742c" : "#3b86d8";
  ctx.fillStyle = col; oval(ctx, u.x, by, r * 1.25, r * 1.25); ctx.fill(); rr(ctx, u.x - r * 0.45, y, r * 0.9, by - y, r * 0.4); ctx.fill();
  for (let t = lo; t <= hi; t += 10) { const yy = tubeY(g, s, t); ctx.strokeStyle = "rgba(255,238,212,.85)"; ctx.lineWidth = 1; ctx.beginPath(); ctx.moveTo(u.x + r + 1, yy); ctx.lineTo(u.x + r + (sm ? 4 : 8), yy); ctx.stroke(); if (!sm) txt(ctx, `${t}`, u.x - r - 5, yy, { size: 11.5, weight: 600, color: "#ffe3bf", align: "right" }); }
  // the handle: what the learner asks for
  const hold = s._drag?.heat, want = hold ? s._drag.t : goal, hy = tubeY(g, s, want), hx = u.x + r + (sm ? 4 : 9), w = sm ? 27 : 62, h = sm ? 16 : 27, hot = s._hover === "heat" || hold;
  ctx.save(); if (hot) { ctx.shadowColor = AMBER; ctx.shadowBlur = 12; }
  ctx.fillStyle = want > T ? "#ff9a4d" : want < T ? "#8fd0f5" : "#ffe2a4"; ctx.beginPath(); ctx.moveTo(hx - (sm ? 4 : 8), hy); ctx.lineTo(hx + 2, hy - h / 2); ctx.lineTo(hx + w, hy - h / 2); ctx.lineTo(hx + w, hy + h / 2); ctx.lineTo(hx + 2, hy + h / 2); ctx.closePath(); ctx.fill(); ctx.restore();
  ctx.strokeStyle = "#7a4a1c"; ctx.lineWidth = sm ? 0.9 : 1.4; ctx.stroke();
  txt(ctx, sm ? `${fmt(want, 0)}°` : `${fmt(want, 0)} °C`, hx + w / 2 - (sm ? 2 : 5), hy, { size: sm ? 10 : 14, weight: 800, color: "#40230c", align: "center" });
  ctx.fillStyle = "#7a4a1c"; const ax = hx + w - (sm ? 4 : 8), a = sm ? 2 : 3.4; for (const e of [-1, 1]) { poly(ctx, ax - a, hy + e * a * 0.6, ax + a, hy + e * a * 0.6, ax, hy + e * a * 2); ctx.fill(); }
  // now, and the clock
  const ty = g.top + (sm ? 9 : 20);
  txt(ctx, `${fmt(T, 0)} °C`, g.x0 + (sm ? 3 : 14), ty, { size: sm ? 12.5 : 23, weight: 800, color: "#fff", halo: "rgba(60,25,40,.6)" });
  if (fish) return;
  const running = !isSettled(s) && !isWaiting(s);
  const text = sm ? `${clock(s.minutes)}` : `Đã trôi qua ${clock(s.minutes)}`;
  const cx = g.pane.x - (sm ? 6 : 20);
  txt(ctx, text, cx, ty - (sm ? 3 : 9), { size: sm ? 9 : 14, weight: 700, color: CREAM, align: "right", halo: "rgba(60,25,40,.6)" });
  if (running) txt(ctx, `tua nhanh: 1 giây = ${speed(s)} phút`, cx, ty + (sm ? 5.5 : 9), { size: sm ? 8 : 12.5, weight: 700, color: AMBER, align: "right", halo: "rgba(60,25,40,.6)" });
}

// ---------- the shelf of tools ----------
function toolIcon(ctx, s, id, x, y, k) {
  ctx.save(); ctx.translate(x, y); ctx.scale(k, k); ctx.lineCap = ctx.lineJoin = "round";
  if (id.startsWith("jar-")) {
    const q = id.slice(4), key = SOLUTES[q] ? q : "NaCl", c = LOOK[key], lab = (JAR_LOOK[q] ?? c).label;
    ctx.fillStyle = "#c9905a"; rr(ctx, -13, -31, 26, 9, 3); ctx.fill(); ctx.fillStyle = "rgba(235,247,255,.38)"; rr(ctx, -19, -23, 38, 46, 7); ctx.fill();
    ctx.save(); rr(ctx, -17, -21, 34, 42, 6); ctx.clip(); ctx.fillStyle = q === "CuSO4" ? "#3f8cec" : "#f6f8fc"; ctx.beginPath(); ctx.moveTo(-18, -7); ctx.quadraticCurveTo(-4, -14, 18, -6); ctx.lineTo(18, 24); ctx.lineTo(-18, 24); ctx.fill();
    for (let i = 0; i < 16; i++) { ctx.fillStyle = q === "CuSO4" ? (i % 2 ? "#7fbdff" : "#1f63cb") : i % 2 ? "#ffffff" : "#c5d3e2"; ctx.fillRect(-15 + rnd(i, 1) * 28, -7 + rnd(i, 2) * 26, 3, 3); } ctx.restore();
    ctx.strokeStyle = "rgba(255,255,255,.85)"; ctx.lineWidth = 1.6; rr(ctx, -19, -23, 38, 46, 7); ctx.stroke();
    ctx.fillStyle = lab; rr(ctx, -18, -1, 36, 15, 2); ctx.fill(); txt(ctx, SOLUTES[q]?.formula ?? q, 0, 7, { size: SOLUTES[q] ? 11 : 14, weight: 800, color: "#fff", align: "center", max: 33 });
    if (q === "CuSO4") { ctx.fillStyle = "#ffd23e"; poly(ctx, 13, -31, 23, -14, 3, -14); ctx.fill(); ctx.strokeStyle = "#8a5a00"; ctx.lineWidth = 1; ctx.stroke(); txt(ctx, "!", 13, -19, { size: 12, weight: 800, color: "#402200", align: "center" }); }
  } else if (id === "rod") { ctx.strokeStyle = "rgba(235,250,255,.95)"; ctx.lineWidth = 7; ctx.beginPath(); ctx.moveTo(-15, 21); ctx.lineTo(16, -27); ctx.stroke(); ctx.strokeStyle = "rgba(120,170,200,.8)"; ctx.lineWidth = 2; ctx.stroke(); ctx.strokeStyle = AMBER; ctx.lineWidth = 2.4; ctx.beginPath(); ctx.ellipse(-10, 14, 15, 6, 0, 0.4, 5); ctx.stroke(); }
  else if (id === "jug") { ctx.fillStyle = "rgba(235,247,255,.35)"; ctx.strokeStyle = "rgba(255,255,255,.9)"; ctx.lineWidth = 2; ctx.beginPath(); ctx.moveTo(-17, -24); ctx.lineTo(-13, 22); ctx.lineTo(13, 22); ctx.lineTo(16, -20); ctx.lineTo(23, -27); ctx.closePath(); ctx.fill(); ctx.fillStyle = "#7cc4ee"; poly(ctx, -15.5, -6, -13, 21, 12, 21, 14.6, -6); ctx.fill(); ctx.beginPath(); ctx.moveTo(-17, -24); ctx.lineTo(-13, 22); ctx.lineTo(13, 22); ctx.lineTo(16, -20); ctx.lineTo(23, -27); ctx.closePath(); ctx.stroke(); ctx.beginPath(); ctx.moveTo(-16, -14); ctx.quadraticCurveTo(-31, -12, -26, 2); ctx.quadraticCurveTo(-23, 10, -14, 9); ctx.stroke(); }
  else if (id === "fan") { // palm-leaf hand fan
    ctx.strokeStyle = "#a56a3c"; ctx.lineWidth = 5; ctx.beginPath(); ctx.moveTo(0, 4); ctx.lineTo(-9, 26); ctx.stroke(); ctx.fillStyle = "#f0cf8c"; ctx.beginPath(); ctx.moveTo(-3, 9); ctx.bezierCurveTo(-34, -2, -18, -34, 6, -31); ctx.bezierCurveTo(32, -26, 28, 6, -3, 9); ctx.fill(); ctx.strokeStyle = "#c2954c"; ctx.lineWidth = 1.3; ctx.beginPath(); for (const [a, b] of [[-17, -14], [-9, -25], [4, -29], [16, -22], [21, -8]]) { ctx.moveTo(-3, 8); ctx.lineTo(a, b); } ctx.stroke();
  } else if (id === "seed") { ctx.strokeStyle = "#cfd6e2"; ctx.lineWidth = 3.4; ctx.beginPath(); ctx.moveTo(16, -28); ctx.quadraticCurveTo(0, -14, -7, 4); ctx.moveTo(18, -26); ctx.quadraticCurveTo(12, -6, -2, 6); ctx.stroke(); ctx.translate(-6, 21); ctx.rotate(-0.3); crystal(ctx, s.mission === "jars" ? "KCl" : soluteKey(s), 17); }
  else if (id === "hang") { ctx.strokeStyle = "#fff3dc"; ctx.lineWidth = 2; ctx.beginPath(); ctx.moveTo(0, -31); ctx.lineTo(0, -12); ctx.stroke(); if (s.hang === "none") { ctx.setLineDash([4, 4]); oval(ctx, 0, 4, 15, 15); ctx.stroke(); } else { ctx.translate(0, 4); hung(ctx, s.hang, "KNO3", 0, 18); } }
  else if (id === "ice") for (const [a, b, q] of [[-10, 6, 0.2], [11, 8, -0.2], [0, -12, 0.5]]) { ctx.save(); ctx.translate(a, b); ctx.rotate(q); ctx.fillStyle = "#dff4ff"; rr(ctx, -12, -11, 24, 22, 4); ctx.fill(); ctx.strokeStyle = "#7cb7dc"; ctx.lineWidth = 1.6; ctx.stroke(); ctx.fillStyle = "#fff"; rr(ctx, -8, -7, 7, 5, 2); ctx.fill(); ctx.restore(); }
  else if (id === "sun") { ctx.strokeStyle = AMBER; ctx.lineWidth = 4; ctx.beginPath(); for (let i = 0; i < 8; i++) { const a = (i * TAU) / 8; ctx.moveTo(Math.cos(a) * 18, Math.sin(a) * 18 - 2); ctx.lineTo(Math.cos(a) * 26, Math.sin(a) * 26 - 2); } ctx.stroke(); ctx.fillStyle = "#ffd65c"; oval(ctx, 0, -2, 13, 13); ctx.fill(); }
  ctx.restore();
}
function toolLabel(s, id, sm) {
  if (id.startsWith("jar-")) return `${s.spoon} g/thìa`;
  return { rod: "Khuấy", jug: `Nước +${JUG} g`, fan: sm ? "Bay hơi" : `Bay hơi −${FAN} g`, seed: "Hạt mầm", hang: s.hang === "none" ? "Không treo" : `Treo ${HANGS[s.hang].short}`, ice: "Thêm đá lạnh", sun: "Phơi nắng" }[id];
}
function spoonGhost(ctx, s, x, y, key, k, tilt = 0) {
  ctx.save(); ctx.translate(x, y); ctx.scale(k, k); ctx.rotate(tilt);
  ctx.strokeStyle = "#cfd6e2"; ctx.lineWidth = 5; ctx.lineCap = "round"; ctx.beginPath(); ctx.moveTo(16, 0); ctx.lineTo(66, -26); ctx.stroke();
  const n = { 5: 9, 10: 17, 20: 30 }[s.spoon]; for (let i = 0; i < n; i++) { const a = rnd(i, 1) * 2 - 1; grain(ctx, key, a * 15, -3 - (1 - a * a) * rnd(i, 2) * (4 + s.spoon * 0.7), 3.6, i); }
  ctx.fillStyle = "#e4e9f1"; ctx.beginPath(); ctx.ellipse(0, 0, 21, 10, 0, 0, Math.PI); ctx.fill(); ctx.strokeStyle = "#9aa5b6"; ctx.lineWidth = 1.2; ctx.stroke();
  ctx.restore();
}
function shelf(ctx, s, g) {
  const sm = g.small, tip = nudge(s);
  for (const c of cells(s, g)) {
    const on = c.id === `jar-${s.mission === "jars" ? s.jar : s.solute}`, hot = s._hover === c.id || s._drag?.id === c.id;
    const off = c.id === "hang" && !canSwapHang(s);
    ctx.fillStyle = on ? "rgba(255,214,130,.26)" : hot ? "rgba(255,238,212,.24)" : "rgba(20,8,6,.26)"; rr(ctx, c.x, c.y, c.w, c.h, sm ? 5 : 10); ctx.fill();
    if (on || c.id === tip) { ctx.strokeStyle = AMBER; ctx.lineWidth = (sm ? 1.2 : 2) + (c.id === tip ? 0.8 + 0.8 * Math.sin(s._clock * 5) : 0); ctx.stroke(); }
    ctx.globalAlpha = off ? 0.4 : 1;
    toolIcon(ctx, s, c.id, c.x + c.w / 2, c.y + (c.h - (sm ? 11 : 20)) / 2 + (hot ? -2 : 0) + (sm ? 0.5 : 2), Math.min((c.h - (sm ? 14 : 28)) / 62, (c.w - 2) / 48));
    txt(ctx, toolLabel(s, c.id, sm), c.x + c.w / 2, c.y + c.h - (sm ? 6 : 11), { size: sm ? 8.8 : 13, weight: 700, color: CREAM, align: "center", max: c.w - 2 });
    ctx.globalAlpha = 1;
  }
}
/** The tool to try next, shown with a pulsing frame and an arrow until the learner has used something. */
function nudge(s) {
  if (s._acted && s._clock - (s._last ?? 0) < 7) return null;
  if (isFish(s)) return s.tank > 20 && s.tankTarget > 20 ? "ice" : null;
  if (s.mission === "free") return s.guess !== "none" && s.verdict === "none" ? "rod" : null;
  if (s.mission === "jars") return s.added === 0 ? `jar-${s.jar}` : null;
  if (s.mission === "star") return s.added === 0 && !s.done.star ? "jar-KNO3" : null;
  return null;
}

// ---------- the paper ticket ----------
function message(s) {
  if (s._msg) return s._msg;
  const q = asking(s) && s.guess === "none" && (!s._acted || s.mission === "free") ? questionText(s) : null;
  if (q) return { text: q, tone: "ask" };
  if (s.mission === "free" && s.guess !== "none" && s.verdict === "none" && s._stirred < 0.2 && isSettled(s)) return { text: "Giờ khuấy thử: kéo đũa thủy tinh vào cốc rồi đưa qua đưa lại.", tone: "" };
  // at rest, the line about the solution takes turns with a reminder of what the number is counted for
  if (s._watch || !isSettled(s)) s._rest = s._clock;
  const more = (s._clock - (s._rest ?? 0)) % 18 > 10 ? tip(s) : "";
  return { text: more || explain(s, s._stir), tone: "" };
}
function ticket(ctx, s, g) {
  const k = g.tick, sm = g.small;
  ctx.save(); ctx.shadowColor = "rgba(20,8,20,.45)"; ctx.shadowBlur = sm ? 5 : 12; ctx.shadowOffsetY = 2; ctx.fillStyle = "#fff7e4"; rr(ctx, k.x, k.y, k.w, k.h, sm ? 4 : 7); ctx.fill(); ctx.restore();
  ctx.fillStyle = RED; rr(ctx, k.x, k.y, sm ? 4 : 8, k.h, [sm ? 4 : 7, 0, 0, sm ? 4 : 7]); ctx.fill();
  const m = message(s), x = k.x + (sm ? 9 : 22), w = k.w - (sm ? 14 : 36);
  const color = { good: GREEN, warn: "#a8431c", ask: "#7a2f8a" }[m.tone] ?? INK;
  const head = s.mission === "free" ? "Tiệm tinh thể: tự do trồng" : `Đơn ${MISSIONS[s.mission].n}: ${MISSIONS[s.mission].short}`;
  txt(ctx, head, x, k.y + (sm ? 8.5 : 18), { size: sm ? 9.5 : 14.5, weight: 800, color: RED, max: w - (s.done[s.mission] ? (sm ? 32 : 70) : 0) });
  block(ctx, m.text, x, k.y + (sm ? 27.5 : 51), w - (s.done[s.mission] && !sm ? 74 : 0), { size: sm ? 11 : 17.5, min: sm ? 8.2 : 12, lines: 2, weight: 700, color });
  if (s.done[s.mission]) { ctx.save(); ctx.translate(k.x + k.w - (sm ? 19 : 42), k.y + (sm ? 9 : 19)); ctx.rotate(-0.14); ctx.strokeStyle = GREEN; ctx.lineWidth = sm ? 1.2 : 2.2; rr(ctx, sm ? -14 : -29, sm ? -6 : -12, sm ? 28 : 58, sm ? 12 : 24, 3); ctx.stroke(); txt(ctx, "XONG", 0, 0.5, { size: sm ? 8.5 : 16, weight: 800, color: GREEN, align: "center" }); ctx.restore(); }
}
function strip(ctx, s, g) {
  const r = g.strip, sm = g.small, mid = r.y + r.h / 2, L = { size: sm ? 9.5 : 14, weight: 700, color: CREAM };
  if (asking(s)) { txt(ctx, s.guess === "none" ? "Em đoán:" : "Đã đoán:", r.x + 2, mid, { ...L, size: sm ? 10 : 16, color: AMBER, weight: 800, max: sm ? 46 : 98 }); return; }
  ctx.fillStyle = "rgba(30,12,24,.34)"; rr(ctx, r.x, r.y, r.w, r.h, sm ? 5 : 9); ctx.fill();
  const x = r.x + (sm ? 6 : 14), end = r.x + r.w - (sm ? 6 : 14);
  const bar = (from, max, marks, val, color) => { const bw = end - from, bh = sm ? 7 : 12, by = mid - bh / 2, X = v => from + (bw * clamp(v, 0, max)) / max; ctx.fillStyle = "rgba(255,238,212,.22)"; rr(ctx, from, by, bw, bh, bh / 2); ctx.fill(); for (const [a, b, c] of marks) { ctx.fillStyle = c; rr(ctx, X(a), by - (sm ? 2 : 4), X(b) - X(a), bh + (sm ? 4 : 8), 3); ctx.fill(); } if (val > 0) { ctx.fillStyle = color; rr(ctx, from, by + bh * 0.2, Math.max(3, X(val) - from), bh * 0.6, bh * 0.3); ctx.fill(); } return X; };
  if (s.mission === "star") {
    const text = `${sm ? "Tinh thể" : `Tinh thể trên ${HANGS[s.hang].name}`}: ${grams(s, s.grown)} g, cần 37 đến 43 g`;
    txt(ctx, text, x, mid, L); const from = x + ctx.measureText(text).width + (sm ? 9 : 22); if (end - from > 40) bar(from, 80, [[37, 43, "#59c58d"]], s.grown, "#fff");
  } else if (s.mission === "clear") {
    const parts = [`KNO₃ tan: ${grams(s, s.dissolved)} g`, s.fell ? (solidOf(s) > 0.05 ? `rơi ra: ${grams(s, solidOf(s))} g` : "đã có hạt rơi ra") : "chưa rơi hạt nào", `đi từ 60 °C, giao ở 20 °C`];
    parts.forEach((p, i) => txt(ctx, p, i === 0 ? x : i === 1 ? r.x + r.w * 0.47 : end, mid, { ...L, align: ["left", "center", "right"][i], color: i === 1 ? (s.fell ? "#ffb199" : "#a8ebc8") : CREAM }));
  } else if (s.mission === "jars") {
    const w3 = (end - x - (sm ? 74 : 150)) / 3;
    txt(ctx, sm ? "20 °C rồi 60 °C:" : "S ở 20 °C và ở 60 °C:", x, mid, L);
    JARS.forEach((j, i) => { const v = t => (isTraced(s, j, t) ? num(solubility(soluteKey({ ...s, jar: j }), t), 1) : "?"); txt(ctx, `${j}  ${v(20)} → ${v(60)}`, x + (sm ? 78 : 170) + i * w3, mid, { ...L, weight: 800, color: JAR_LOOK[j].curve }); });
  } else if (isFish(s)) {
    const text = `O₂ trong 100 g nước: ${num(airOxygen(s.tank), 2)} mg, cần ${num(WANT.oxygen, 1)} mg`;
    txt(ctx, text, x, mid, L); const from = x + ctx.measureText(text).width + (sm ? 9 : 22); bar(from, 1.2, [[0.9, 0.93, "#59c58d"]], airOxygen(s.tank), "#a9ecff");
  } else {
    const k = traceKey(s), found = s.traced[k].reduce((a, [p, q]) => a + q - p, 0);
    const text = found > 1 ? `Đường độ tan ${SOLUTES[k].formula}: đã tìm được ${num(Math.floor(found), 0)} trên 80 °C` : `Đường độ tan ${SOLUTES[k].formula}: ${s.traced[k].length ? "mới chạm tới" : "chưa tìm được"}`;
    txt(ctx, text, x, mid, L); const from = x + ctx.measureText(text).width + (sm ? 9 : 22); const X = bar(from, 80, [], 0, ""); for (const [a, b] of s.traced[k]) { ctx.fillStyle = LOOK[k].curve; rr(ctx, X(a), mid - (sm ? 2.5 : 4), Math.max(3, X(b) - X(a)), sm ? 5 : 8, 3); ctx.fill(); }
  }
}
function drawButton(ctx, s, g, b) {
  const sm = g.small, hot = s._hover === b.id;
  if (b.order) {
    const on = s.mission === b.order, done = s.done[b.order];
    ctx.fillStyle = on ? AMBER : done ? "#cdeedd" : hot ? "#fff" : "#fff1d6"; oval(ctx, b.cx, b.cy, b.r, b.r); ctx.fill(); ctx.strokeStyle = on ? "#fff" : done ? GREEN : "#c9905a"; ctx.lineWidth = sm ? 1.4 : 2.4; ctx.stroke();
    txt(ctx, done && !on ? "✓" : `${b.n}`, b.cx, b.cy + 0.5, { size: sm ? 11 : 17, weight: 800, color: done && !on ? GREEN : INK, align: "center" });
  } else if (b.guess) {
    const on = s.guess === b.guess, dim = s.guess !== "none" && !on, pulse = s.guess === "none" ? 0.5 + 0.5 * Math.sin(s._clock * 3) : 0;
    ctx.globalAlpha = dim ? 0.55 : 1; ctx.fillStyle = on ? AMBER : hot ? "#fff" : "#fff7e4"; rr(ctx, b.x, b.y, b.w, b.h, sm ? 6 : 10); ctx.fill(); ctx.strokeStyle = on ? "#fff" : `rgba(255,189,63,${0.5 + pulse * 0.5})`; ctx.lineWidth = sm ? 1.4 : 2.4; ctx.stroke();
    txt(ctx, b.text, b.x + b.w / 2, b.y + b.h / 2 + 0.5, { size: sm ? 10.5 : 15.5, weight: 700, align: "center", max: b.w - 8 }); ctx.globalAlpha = 1;
  } else if (b.cool) {
    ctx.fillStyle = "rgba(50,22,14,.72)"; rr(ctx, b.x, b.y, b.w, b.h, b.h / 2); ctx.fill();
    [["slow", sm ? "nguội chậm" : "để nguội chậm"], ["fast", sm ? "ngâm đá" : "ngâm nước đá"]].forEach(([v, text], i) => { const w = b.w / 2; if (s.cooling === v) { ctx.fillStyle = v === "slow" ? "#ffe2a4" : "#bfe6fb"; rr(ctx, b.x + i * w + 1.5, b.y + 1.5, w - 3, b.h - 3, b.h / 2); ctx.fill(); } txt(ctx, text, b.x + (i + 0.5) * w, b.y + b.h / 2 + 0.5, { size: sm ? 8.6 : 13, weight: 700, color: s.cooling === v ? INK : CREAM, align: "center", max: w - 6 }); });
  } else if (b.fresh) {
    ctx.fillStyle = hot ? "#fff" : "#ffe9c9"; oval(ctx, b.cx, b.cy, b.r, b.r); ctx.fill(); ctx.strokeStyle = "#9b5f35"; ctx.lineWidth = sm ? 1 : 2; ctx.stroke();
    ctx.strokeStyle = INK; ctx.lineWidth = sm ? 1.5 : 2.6; ctx.lineCap = "round"; const q = b.r * 0.48, cy = b.cy - (sm ? 0 : 0); ctx.beginPath(); ctx.arc(b.cx, cy, q, -0.9, 3.9); ctx.stroke(); ctx.fillStyle = INK; const a = -0.9; poly(ctx, b.cx + Math.cos(a) * q - q * 0.62, cy + Math.sin(a) * q - q * 0.1, b.cx + Math.cos(a) * q + q * 0.5, cy + Math.sin(a) * q - q * 0.55, b.cx + Math.cos(a) * q + q * 0.3, cy + Math.sin(a) * q + q * 0.6); ctx.fill();
    txt(ctx, "cốc mới", b.cx - (sm ? 4 : 3), b.cy + b.r + (sm ? 5 : 10), { size: sm ? 7.5 : 12, weight: 700, color: "#fff6e6", align: "center", halo: "rgba(70,34,16,.7)" });
  } else if (b.curve) {
    ctx.fillStyle = s.showCurve ? "rgba(223,242,255,.9)" : hot ? "rgba(223,242,255,.4)" : "rgba(223,242,255,.2)"; rr(ctx, b.x, b.y, b.w, b.h, b.h / 2); ctx.fill();
    txt(ctx, s.showCurve ? "Ẩn cả đường" : "Hiện cả đường", b.x + b.w / 2, b.y + b.h / 2 + 0.5, { size: sm ? 8.2 : 12.5, weight: 700, color: s.showCurve ? "#17305c" : ICE, align: "center", max: b.w - 5 });
  }
}

function carried(ctx, s, g) {
  const d = s._drag;
  if (!d?.moved) return;
  const k = g.small ? 0.62 : 1.1, key = soluteKey(s);
  if (d.crystal) { ctx.save(); ctx.translate(d.x, d.y); const r = hangAt(g).r; ctx.strokeStyle = "#fff3dc"; ctx.lineWidth = 1.4; ctx.beginPath(); ctx.moveTo(0, -r * 2.4); ctx.lineTo(0, -r * 0.9); ctx.stroke(); hung(ctx, s.hang, key, s.grown, r, s._clock); ctx.restore(); }
  else if (d.jar) spoonGhost(ctx, s, d.x, d.y, SOLUTES[d.jar] ? d.jar : "NaCl", k, inCup(g, d) ? -0.35 : 0);
  else if (d.rod) { if (!inCup(g, d)) { ctx.strokeStyle = "rgba(235,250,255,.95)"; ctx.lineWidth = g.small ? 3 : 7; ctx.lineCap = "round"; ctx.beginPath(); ctx.moveTo(d.x, d.y); ctx.lineTo(d.x + 34 * k, d.y - 80 * k); ctx.stroke(); } }
  else if (d.id) toolIcon(ctx, s, d.id, d.x, d.y, k);
}
/** A dashed path from the suggested tool to the beaker. */
function pointer(ctx, s, g) {
  const tip = nudge(s);
  if (!tip || s._drag) return;
  const c = cells(s, g).find(q => q.id === tip);
  if (!c) return;
  const x1 = c.x + c.w / 2, y1 = c.y - 2, x2 = g.cup.cx + g.cup.w * 0.12, y2 = g.cup.y + g.cup.h * 0.5, mx = (x1 + x2) / 2 + (g.small ? 26 : 60), my = Math.min(y1, y2) + (g.small ? 8 : 30);
  ctx.save(); ctx.strokeStyle = AMBER; ctx.lineWidth = g.small ? 1.8 : 3; ctx.setLineDash(g.small ? [4, 4] : [8, 7]); ctx.lineDashOffset = -s._clock * 26; ctx.lineCap = "round"; ctx.beginPath(); ctx.moveTo(x1, y1); ctx.quadraticCurveTo(mx, my, x2, y2); ctx.stroke(); ctx.setLineDash([]);
  const a = Math.atan2(y2 - my, x2 - mx), q = g.small ? 6 : 12; ctx.fillStyle = AMBER; poly(ctx, x2 + Math.cos(a) * q * 0.6, y2 + Math.sin(a) * q * 0.6, x2 - Math.cos(a - 0.5) * q, y2 - Math.sin(a - 0.5) * q, x2 - Math.cos(a + 0.5) * q, y2 - Math.sin(a + 0.5) * q); ctx.fill(); ctx.restore();
}
function lights(ctx, s, g) {
  const y = g.small ? 0 : 3, n = g.small ? 14 : 24;
  ctx.strokeStyle = "rgba(20,10,20,.6)"; ctx.lineWidth = 1; ctx.beginPath(); for (let i = 0; i <= n; i++) { const x = (g.w * i) / n; if (i) ctx.quadraticCurveTo(x - g.w / n / 2, y + (g.small ? 5 : 11), x, y); else ctx.moveTo(x, y); } ctx.stroke();
  for (let i = 0; i < n; i++) { const x = (g.w * (i + 0.5)) / n, yy = y + (g.small ? 3.5 : 7.5), color = ["#ffd46b", "#ff9b7d", "#a9e5ff", "#c8f0a5"][i % 4]; glow(ctx, x, yy, g.small ? 8 : 18, color, 0.35 + 0.3 * Math.sin(s._clock * 2 + i * 1.7)); ctx.fillStyle = color; oval(ctx, x, yy, g.small ? 1.6 : 3.2, g.small ? 2 : 4.2); ctx.fill(); }
}
function party(ctx, s, g) {
  if (s._party === undefined || s._party > 3.2) return;
  const t = s._party;
  for (let i = 0; i < 46; i++) { const x = rnd(i, 1) * g.w + Math.sin(t * 2 + i) * 14, y = -20 + (t * (0.32 + rnd(i, 2) * 0.35) - rnd(i, 3) * 0.2) * g.h; ctx.save(); ctx.globalAlpha = clamp(3.2 - t, 0, 1); ctx.translate(x, y); ctx.rotate(t * 2 + i); if (i % 3) glint(ctx, (g.small ? 6 : 12) * (0.6 + rnd(i, 5))); else crystal(ctx, ["KNO3", "CuSO4", "NaCl"][(i / 3) % 3 | 0], g.small ? 9 : 18); ctx.restore(); }
}

function draw(ctx, s, view) {
  wake(s);
  const g = geo(view);
  s._g = g;
  ctx.drawImage(room(view, g, isFish(s)), 0, 0, view.w, view.h);
  lights(ctx, s, g);
  graph(ctx, s, g);
  display(ctx, s, g);
  if (isFish(s)) tank(ctx, s, g); else { beaker(ctx, s, g); ledger(ctx, s, g); }
  thermometer(ctx, s, g);
  shelf(ctx, s, g);
  strip(ctx, s, g);
  ticket(ctx, s, g);
  for (const b of buttons(s, g)) drawButton(ctx, s, g, b);
  if (!g.small) txt(ctx, "Đơn hàng", g.x0 + g.W - 20 - 16 * 4 - 15, 66, { size: 14, weight: 700, color: CREAM, align: "center" });
  else txt(ctx, "Đơn hàng", g.x0 + g.W - 7 - 42.5, 35, { size: 9.5, weight: 700, color: CREAM, align: "center" });
  pointer(ctx, s, g);
  carried(ctx, s, g);
  party(ctx, s, g);
  footer(ctx, s, g);
}
function footer(ctx, s, g) {
  ctx.fillStyle = "rgba(24,10,8,.62)"; ctx.fillRect(0, g.h - g.foot, g.w, g.foot);
  const sm = g.small, y = g.h - g.foot / 2 + 0.5, blue = !isFish(s) && soluteKey(s) === "CuSO4" && s.mission !== "jars";
  // a phone has room for one line at a time: take turns
  const warn = sm && blue && s._clock % 12 < 7 ? "" : safety(s);
  let note;
  if (isFish(s)) note = sm ? "O₂ tan từ không khí (1/5 là O₂), 1 atm. Mức cá ngáp chỉ minh họa." : "O₂ tan vào nước từ không khí (khoảng 1/5 không khí là O₂) ở 1 atm. Nhiệt độ cá bắt đầu ngáp chỉ để minh họa. Hình không theo tỉ lệ.";
  else if (blue) {
    const real = hydrateMass(s.added, s.water, s.temp);
    note = isSettled(s) && solidOf(s) > 1 ? `Tính theo CuSO₄ khan. Tinh thể thật là CuSO₄·5H₂O, nặng khoảng ${num(real, 0)} g vì kéo theo nước.` : "Tính theo CuSO₄ khan; tinh thể thật là CuSO₄·5H₂O, nặng hơn vì kéo theo nước.";
  } else note = sm ? "Hình không theo tỉ lệ." : s.hang === "none" ? "Dung dịch quá bão hòa có thể tự kết tinh bất cứ lúc nào, nên kết quả thật hay khác nhau. Hình không theo tỉ lệ." : "Coi như phần thừa bám hết lên vật treo; thực tế có cả ở thành cốc. Hình không theo tỉ lệ.";
  const wide = g.w - 12;
  ctx.font = font(sm ? 8.2 : 11.5, 700); const ww = warn ? ctx.measureText(warn).width + (sm ? 8 : 18) : 0;
  if (warn) txt(ctx, warn, 6, y, { size: sm ? 8.2 : 11.5, weight: 700, color: "#ffcf87" });
  if (!sm || !warn || note.length * 4 < wide - ww) txt(ctx, note, warn ? 6 + ww : g.w / 2, y, { size: sm ? 8.2 : 11.5, weight: 500, color: "#f3dfcb", align: warn ? "left" : "center", max: wide - ww });
}

// ---------- pointer ----------
function pick(s, g, p) {
  const b = buttons(s, g).find(q => hit(q, p));
  if (b) return { id: b.id, button: b };
  const c = cells(s, g).find(q => inside(q, p, 1));
  if (c) return { id: c.id, cell: c };
  const goal = isFish(s) ? s.tankTarget : s.target, hy = tubeY(g, s, goal);
  if (p.x < g.tube.x + (g.small ? 38 : 88) && (Math.abs(p.y - hy) < (g.small ? 16 : 24) || (p.x < g.tube.x + (g.small ? 14 : 22) && p.y > g.tube.top - 12 && p.y < g.tube.bottom + 12))) return { id: "heat", heat: true };
  if (isFish(s)) return null;
  const h = hangAt(g);
  if (canHarvest(s) && Math.hypot(p.x - h.x, p.y - h.y) < h.r * 2 + (g.small ? 4 : 0)) return { id: "crystal", crystal: true };
  if (inCup(g, p, 0.1) && p.y < g.cup.floor) return { id: "rod", rod: true };
  return null;
}
const pointers = {
  down(p, s, api, view) {
    const g = geo(view), q = pick(s, g, p);
    wake(s);
    if (!q) return false;
    s._drag = { id: q.id, x: p.x, y: p.y, x0: p.x, y0: p.y, moved: false, button: q.button, heat: q.heat, crystal: q.crystal, rod: q.id === "rod", inCupFirst: q.rod && !q.cell, jar: q.id.startsWith("jar-") ? q.id.slice(4) : null };
    s._last = s._clock;
    if (q.heat) s._drag.t = isFish(s) ? s.tankTarget : s.target;
    return true;
  },
  move(p, s, api, view) {
    const d = s._drag, g = geo(view);
    if (!d) return;
    const far = Math.hypot(p.x - d.x, p.y - d.y);
    d.x = p.x; d.y = p.y;
    if (Math.hypot(p.x - d.x0, p.y - d.y0) > 5) d.moved = true;
    if (d.heat && d.moved) { const [lo, hi, st] = span(s); d.t = clamp(Math.round(tubeT(g, s, p.y) / st) * st, lo, hi); }
    if (d.rod && d.moved && inCup(g, p)) { if (!s._watch) touch(s); s._stir = Math.min(1, s._stir + far / (g.cup.w * 0.9)); }
  },
  up(p, s, api, view) {
    const d = s._drag, g = geo(view);
    s._drag = null;
    if (!d) return;
    d.x = p.x; d.y = p.y;
    s._last = s._clock;
    const b = d.button;
    if (b) {
      if (!hit(b, p, 8)) return;
      if (b.order) pressOrder(s, api, b.order);
      else if (b.guess) guess(s, api, b.guess);
      else if (b.fresh) emptyCup(s, api);
      else if (b.curve) { s.showCurve = !s.showCurve; api.sync(); api.emit("param", { key: "showCurve", value: s.showCurve }, "param"); }
      else if (b.cool) { s.cooling = p.x < b.x + b.w / 2 ? "slow" : "fast"; api.sync(); api.emit("param", { key: "cooling", value: s.cooling }, "param"); }
      return;
    }
    if (d.heat) return heatTo(s, api, d.moved ? d.t : tubeSnap(s, g, p));
    if (d.crystal) {
      if (d.moved && p.x > g.pane.x - 12 && p.y > g.pane.y) liftOut(s, api);
      else tell(s, `Tinh thể nặng ${grams(s, s.grown)} g. Kéo nó sang tủ kính bên phải để bày.`, "", 5);
      return;
    }
    const tap = !d.moved, into = d.moved && (isFish(s) ? p.x < g.pane.x && p.y > g.top && p.y < g.shelf.y : inCup(g, p));
    if (d.rod) { if (tap) stirFor(s); return; }
    if (!tap && !into) return nope(s, isFish(s) ? "Thả vào bể cá nhé." : "Rơi ra ngoài rồi, cất lại chỗ cũ. Thả vào miệng cốc nhé.");
    if (d.jar) return putSalt(s, api, d.jar, tap ? 0 : p.x - g.cup.cx);
    if (d.id === "jug") return pourWater(s, api, 1);
    if (d.id === "fan") return pourWater(s, api, -1);
    if (d.id === "seed") return seedIt(s, api);
    if (d.id === "ice" || d.id === "sun") return heatTo(s, api, s.tankTarget + (d.id === "ice" ? -TANK.step : TANK.step));
    if (d.id === "hang") {
      if (!canSwapHang(s)) return nope(s, "Vớt tinh thể ra tủ kính trước đã, rồi mới đổi vật treo.");
      const ids = Object.keys(HANGS);
      if (tap || s.hang === "none") hangUp(s, ids[(ids.indexOf(s.hang) + 1) % ids.length]);
      touch(s);
      api.sync();
      api.emit("param", { key: "hang", value: s.hang }, "param");
    }
  },
  hover(p, s, api, view) {
    const q = pick(s, geo(view), p);
    s._hover = q?.id ?? null;
    const canvas = document.querySelector("canvas");
    if (canvas) canvas.style.cursor = q ? (q.button ? "pointer" : "grab") : "default";
  },
};
const tubeSnap = (s, g, p) => { const [lo, hi, st] = span(s); return p.x < g.tube.x + (g.small ? 14 : 22) ? clamp(Math.round(tubeT(g, s, p.y) / st) * st, lo, hi) : isFish(s) ? s.tankTarget : s.target; };
function heatTo(s, api, t) {
  const key = isFish(s) ? "tankTarget" : "target", was = s[key];
  if (key === "target") setTarget(s, t); else setTank(s, t);
  if (s[key] === was) return api.sync();
  touch(s);
  api.sync();
  api.emit("param", { key, value: s[key] }, "param");
}

// ---------- panel ----------
const bench = s => !isFish(s);
/** The question with its answers as real buttons, so a guess can be made from the keyboard. */
function guessBox(box, api) {
  const q = document.createElement("span"), row = document.createElement("div");
  row.style.cssText = "display:flex;flex-direction:column;gap:6px";
  q.style.cssText = "font-weight:600;line-height:1.4";
  box.append(q, row);
  let shown = "";
  return () => {
    const s = api.state, on = open(s);
    box.hidden = !on;
    if (!on) { shown = ""; return; }
    q.textContent = s.guess === "none" ? `Em đoán: ${questionText(s)}` : "Em đã đoán. Giờ làm thử để xem đúng không.";
    const id = `${s.mission}|${s.guess}`;
    if (id === shown) return;
    shown = id;
    row.replaceChildren(...Object.entries(QUESTIONS[s.mission].options).map(([value, text]) => {
      const b = document.createElement("button");
      b.type = "button"; b.textContent = text; b.setAttribute("aria-pressed", String(s.guess === value));
      if (s.guess === value) b.className = "primary";
      b.addEventListener("click", () => { guess(api.state, api, value); });
      return b;
    }));
  };
}

mount({
  slug: "do-tan-ket-tinh",
  version: "1.0.0",
  title: "Độ tan và sự kết tinh",
  hint: "Kéo thìa muối, đũa khuấy, nước hay hạt mầm vào cốc. Kéo tay nắm trên nhiệt kế để đun hoặc làm nguội. Tinh thể lớn rồi thì kéo sang tủ kính.",
  initialState,
  sanitize,
  step,
  transport: false,
  draw,
  pointer: pointers,
  controls: [
    { type: "select", key: "mission", label: "Đơn hàng", options: Object.entries(MISSIONS).map(([value, m]) => ({ value, label: m.label })), onChange: chooseMission },
    { type: "custom", render: guessBox },
    { type: "heading", label: "Cốc của em", visible: bench },
    { type: "select", key: "jar", label: "Lọ mất nhãn đang dùng", options: JARS.map(value => ({ value, label: `Lọ ${value}` })), visible: s => s.mission === "jars", onChange: s => { freshBeaker(s); touch(s); s._watch = false; } },
    { type: "select", key: "solute", label: "Loại muối (đổi muối là làm cốc mới)", options: Object.entries(SOLUTES).map(([value, o]) => ({ value, label: `${o.formula} – ${o.name}` })), visible: s => s.mission === "free" || s.mission === "star", onChange: s => { freshBeaker(s); touch(s); s._watch = false; } },
    { type: "select", key: "spoon", label: "Cỡ thìa", options: SPOONS.map(value => ({ value, label: `${value} g mỗi thìa` })), visible: bench },
    { type: "checkbox", key: "crushed", label: "Nghiền mịn muối trước khi cho vào", visible: bench },
    { type: "button", label: "Cho 1 thìa muối vào cốc", primary: true, visible: bench, disabled: s => s.added >= LIMITS.added[1], action: (s, api) => putSalt(s, api) },
    { type: "slider", key: "target", label: "Nhiệt độ muốn đạt", min: BENCH.min, max: BENCH.max, step: BENCH.step, unit: "°C", digits: 0, visible: bench, onChange: touch },
    { type: "select", key: "cooling", label: "Cách làm nguội", options: [{ value: "slow", label: "Để nguội chậm (tinh thể to)" }, { value: "fast", label: "Ngâm nước đá (hạt vụn)" }], visible: bench },
    { type: "button", label: "Khuấy 3 giây", visible: bench, action: stirFor },
    { type: "stepper", key: "water", label: "Nước: − bay hơi, + thêm", min: LIMITS.water[0], max: LIMITS.water[1], step: 10, format: v => `${fmt(v, 0)} g`, visible: bench, disabled: waterLocked, onChange: touch },
    { type: "select", key: "hang", label: "Treo vào cốc cho tinh thể bám", options: Object.entries(HANGS).map(([value, o]) => ({ value, label: o.name[0].toUpperCase() + o.name.slice(1) })), visible: bench, disabled: s => !canSwapHang(s), onChange: s => { s.grown = 0; touch(s); } },
    { type: "button", label: "Thả hạt mầm vào cốc", visible: bench, action: seedIt },
    { type: "button", label: "Vớt tinh thể, bày tủ kính", visible: bench, disabled: s => !canHarvest(s), action: liftOut },
    { type: "button", label: "Đổ đi, làm cốc mới", visible: bench, action: emptyCup },
    { type: "slider", key: "tankTarget", label: "Nhiệt độ bể cá muốn đạt", min: TANK.min, max: TANK.max, step: TANK.step, unit: "°C", digits: 0, visible: isFish, onChange: touch },
    { type: "checkbox", key: "showCurve", label: "Hiện sẵn cả đường độ tan" },
  ],
  readouts: [
    { label: "Đang tan trong nước", value: s => (isFish(s) ? `${num(airOxygen(s.tank), 2)} mg O₂` : `${grams(s, s.dissolved)} g`) },
    { label: "Chất rắn", value: s => (isFish(s) ? "–" : `${grams(s, solidOf(s))} g`) },
    { label: "Độ tan ở nhiệt độ này", value: s => (isFish(s) ? `${num(airOxygen(s.tank), 2)} mg/100 g nước` : isKnown(s) ? `${num(nowSolubility(s), 2)} g/100 g nước` : "chưa tìm ra") },
    { label: "Cả dung dịch nặng", value: s => (isFish(s) ? "–" : `${num(s.water, 0)} + ${grams(s, s.dissolved)} = ${grams(s, s.water + s.dissolved)} g`) },
  ],
});
