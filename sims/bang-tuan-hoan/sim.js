import { mount, clamp } from "../../kit/v1/kit.js";
import {
  JOBS, JOB_IDS, ROW_MIN, ROW_MAX, DECK, SEATED, SAMPLES, LAMP_ROWS, LAMP_COLS, GAP_MASS, GAP_DENS, GAP_ROWS, DENSITY, HOLES, SETS, WALK, DOWN, METALS, BATCHES, TEAM, RIDDLES, TABLE, ALL, CATEGORIES, CLASS_TAG, PROPERTIES,
  initialState, sanitize, startJob, el, num, fixed, hands, shells, calledVi, fullName, massText, value, range, lineElements, shortConfiguration, listOf, has,
  phase, isWon, question, answer, rightAnswer, settled, markDone, actions, talk, footnote, facts,
  setRow, swapCards, dealAgain, tidyColumns, tripOf, passenger, seatAt, seatExists, testSample, sampleOf, borders, misplaced, checkBorder,
  holeOf, gapFilled, gapHits, hitCount, openDrawer, chooseHole, setOf, walkable, lookAt, rankNext, rankOut, rankSlip, batchOf, dropMetal, tug,
  cracked, answerRiddle, pickCell, takeRiddle, layerOf, lightWord, hammerWord,
} from "./model.js";

const FONT = 'system-ui, -apple-system, "Segoe UI", Roboto, sans-serif';
const TAU = Math.PI * 2;
// a night train in the snow: burgundy wall, green baize table, brass, ivory cards
const INK = "#2b2430", PAPER = "#fffaf0", IVORY = "#fbf3df", SOFT = "#6d6270", BRASS = "#d9a441", BRASS2 = "#8d6222", WINE = "#7c2133", GOOD = "#1d7048", DENS = "#2a6f86", WARN = "#a63c12", FELT = "#1f6b51";
// class of an element: light, dark, ink. The letters KL, PK, KH, ÁK and a pattern say the same without colour
const CLS = { metal: ["#6fa9c9", "#2c617f", "#fff"], nonmetal: ["#f4b45a", "#bd6c15", "#3a1f00"], metalloid: ["#a9c46a", "#5f7d28", "#1f2b06"], noble: ["#bd9cec", "#6c46ab", "#fff"], unknown: ["#d6d0c4", "#96907f", "#3b372e"] };

const easeOut = t => 1 - (1 - t) ** 3;
const smooth = t => t * t * (3 - 2 * t);
const rnd = (a, b = 0) => { const v = Math.sin(a * 12.9898 + b * 78.233) * 43758.5453; return v - Math.floor(v); };
const mix = (a, b, t) => a + (b - a) * t;
const inside = (p, r, pad = 0) => p.x >= r.x - pad && p.x <= r.x + r.w + pad && p.y >= r.y - pad && p.y <= r.y + r.h + pad;
const centred = (x, y, w, h) => ({ x: x - w / 2, y: y - h / 2, w, h });

// ---------- drawing helpers ----------
const rr = (ctx, x, y, w, h, r) => { ctx.beginPath(); ctx.roundRect(x, y, w, h, r); };
const box = (ctx, r, rad, fill, edge, lw = 1.4) => { rr(ctx, r.x, r.y, r.w, r.h, rad); if (fill) { ctx.fillStyle = fill; ctx.fill(); } if (edge) { ctx.strokeStyle = edge; ctx.lineWidth = lw; ctx.stroke(); } };
const oval = (ctx, x, y, a, b = a, rot = 0) => { ctx.beginPath(); ctx.ellipse(x, y, Math.max(0, a), Math.max(0, b), rot, 0, TAU); ctx.fill(); };
const ring = (ctx, x, y, r, color, lw = 1) => { ctx.strokeStyle = color; ctx.lineWidth = lw; ctx.beginPath(); ctx.arc(x, y, Math.max(0, r), 0, TAU); ctx.stroke(); };
const poly = (ctx, ...p) => { ctx.beginPath(); for (let i = 0; i < p.length; i += 2) ctx.lineTo(p[i], p[i + 1]); ctx.closePath(); ctx.fill(); };
const line = (ctx, color, width, ...p) => {
  ctx.strokeStyle = color; ctx.lineWidth = width; ctx.lineCap = ctx.lineJoin = "round"; ctx.beginPath(); ctx.moveTo(p[0], p[1]);
  if (p.length === 6) ctx.quadraticCurveTo(...p.slice(2)); else for (let i = 2; i < p.length; i += 2) ctx.lineTo(p[i], p[i + 1]);
  ctx.stroke();
};
const grad = (ctx, y0, y1, ...c) => { const g = ctx.createLinearGradient(0, y0, 0, y1); c.forEach((v, i) => g.addColorStop(i / (c.length - 1), v)); return g; };
const gradX = (ctx, x0, x1, ...c) => { const g = ctx.createLinearGradient(x0, 0, x1, 0); c.forEach((v, i) => g.addColorStop(i / (c.length - 1), v)); return g; };
const glow = (ctx, x, y, r, a, b) => { const g = ctx.createRadialGradient(x - r * 0.3, y - r * 0.35, r * 0.08, x, y, r); g.addColorStop(0, a); g.addColorStop(1, b); return g; };
const at = (ctx, x, y, k, draw, rot = 0) => { ctx.save(); ctx.translate(x, y); if (rot) ctx.rotate(rot); ctx.scale(k, k); draw(); ctx.restore(); };
const shadow = (ctx, blur, y, draw, color = "rgba(10,6,14,.38)") => { ctx.save(); ctx.shadowColor = color; ctx.shadowBlur = blur; ctx.shadowOffsetY = y; draw(); ctx.restore(); };
function txt(ctx, text, x, y, { size = 14, weight = 600, color = INK, align = "left", halo, maxW } = {}) {
  ctx.font = `${weight} ${size}px ${FONT}`;
  if (maxW) { const w = ctx.measureText(text).width; if (w > maxW) { size *= maxW / w; ctx.font = `${weight} ${size}px ${FONT}`; } }
  ctx.textAlign = align; ctx.textBaseline = "middle";
  if (halo) { ctx.strokeStyle = halo; ctx.lineWidth = Math.max(2.5, size * 0.3); ctx.lineJoin = "round"; ctx.strokeText(text, x, y); }
  ctx.fillStyle = color; ctx.fillText(text, x, y);
}
const measure = (ctx, text, size, weight) => { ctx.font = `${weight} ${size}px ${FONT}`; return ctx.measureText(text).width; };
const wraps = new Map();
/** Text in a box, set smaller until it fits, centred in height. */
function block(ctx, text, x, y, w, h, { size = 16, min = 8.5, weight = 600, color = INK, lh = 1.28, align = "left" } = {}) {
  text = text.replace(/(\d) (?=(pm|amu|H|proton|neutron|electron|lớp|lá|cột|ô|tay)(?!\p{L}))/gu, "$1\u00a0"); // a number stays with its unit
  const key = `${text}|${w.toFixed(1)}|${h.toFixed(1)}|${size}|${weight}`;
  let t = wraps.get(key);
  if (!t) {
    let lines;
    for (; ; size -= 0.5) {
      ctx.font = `${weight} ${size}px ${FONT}`;
      lines = [""];
      for (const word of text.split(" ")) {
        const next = lines.at(-1) ? `${lines.at(-1)} ${word}` : word;
        if (ctx.measureText(next).width > w && lines.at(-1)) lines.push(word); else lines[lines.length - 1] = next;
      }
      if (lines.length * size * lh <= h || size <= min) break;
    }
    t = { lines, size };
    if (wraps.size > 300) wraps.clear();
    wraps.set(key, t);
  }
  const step = t.size * lh, y0 = y + (h - step * t.lines.length) / 2 + step / 2;
  t.lines.forEach((l, i) => txt(ctx, l, align === "center" ? x + w / 2 : x, y0 + i * step, { size: t.size, weight, color, align }));
}
/** A pill of text centred on x, y; stays inside lo…hi. */
function pill(ctx, text, x, y, { size = 12, color = INK, bg = PAPER, edge, lo = -1e9, hi = 1e9, weight = 700 } = {}) {
  const w = measure(ctx, text, size, weight) + size * 1.1, h = size * 1.6, cx = clamp(x, lo + w / 2, hi - w / 2);
  box(ctx, { x: cx - w / 2, y: y - h / 2, w, h }, h / 2.6, bg, edge, size > 11 ? 1.6 : 1.1);
  txt(ctx, text, cx, y + size * 0.04, { size, weight, color, align: "center" });
}
const stage = () => document.querySelector("canvas");
const sheets = new Map();
/** Heavy drawing that does not move, painted once per size. `pad` leaves room for shadows. */
function sheet(ctx, key, x, y, w, h, k, paint, pad = 0) {
  const px = k * (window.devicePixelRatio || 1), id = `${key}|${w.toFixed(1)}|${h.toFixed(1)}|${px.toFixed(3)}`;
  let c = sheets.get(id);
  if (!c) {
    if (sheets.size > 260) sheets.clear();
    c = document.createElement("canvas");
    c.width = Math.ceil((w + pad * 2) * px); c.height = Math.ceil((h + pad * 2) * px);
    const q = c.getContext("2d");
    q.scale(px, px); q.translate(pad, pad);
    paint(q);
    sheets.set(id, c);
  }
  ctx.drawImage(c, x - pad, y - pad, c.width / px, c.height / px);
}

// ---------- layout ----------
// Everything is laid out on a virtual stage at least 880 × 750 (large) or 360 × 385 (small) and scaled to the real one.
function geo(view) {
  const small = view.w < 640 || view.h < 500;
  const [W, H] = small ? [360, 385] : [880, 750];
  const k = Math.min(view.w / W, view.h / H), w = view.w / k, h = view.h / k;
  const foot = small ? 12 : 22, navH = small ? 31 : 58, spare = Math.max(0, h - H);
  const top = (small ? 91 : 212) + spare * 0.4;
  const bubble = small ? { x: 4, y: 3 + spare * 0.2, w: w - 62, h: 85 + spare * 0.2 } : { x: 22, y: 58 + spare * 0.3, w: w - 214, h: 142 };
  const nav = { x: 0, y: h - foot - navH, w, h: navH };
  const sw = W, sh = small ? 249 : 452;
  return { small, k, w, h, foot, top, bubble, nav, sw, sh, ox: (w - sw) / 2, oy: top + (small ? 2 : 5) + Math.max(0, nav.y - top - (small ? 2 : 5) - sh) / 2 };
}
/** Wagons of the small train at the bottom: one for each job, the engine in front. */
function wagonsOf(g) {
  const engine = g.small ? 26 : 74, pad = g.small ? 2 : 6, room = g.w - pad * 2 - engine, w = room / JOB_IDS.length;
  return JOB_IDS.map((id, i) => ({ id, x: pad + i * w, y: g.nav.y, w, h: g.nav.h }));
}
/** The buttons in the speech bubble: the answers of an open question, or what can be done now. */
function buttonsOf(ctx, s, g) {
  const q = question(s), list = q ? q.options.map(o => ({ id: `say-${o.value}`, label: o.label, answer: true })) : actions(s);
  if (!list.length) return [];
  const { small, bubble: b } = g, x0 = b.x + (small ? 9 : 24), room = b.w - (small ? 18 : 48), gap = small ? 5 : 12, size = small ? 11.5 : 16, h = small ? 26 : 38;
  let widths = list.map(o => Math.max(measure(ctx, o.label, size, 700) + (small ? 16 : 36), small ? 46 : 104));
  const sum = widths.reduce((a, c) => a + c, 0), free = room - gap * (list.length - 1);
  if (sum > free) widths = widths.map(w => (w * free) / sum);
  let x = x0;
  return list.map((o, i) => { const r = { ...o, x, y: b.y + b.h - h - (small ? 5 : 11), w: widths[i], h, size }; x += widths[i] + gap; return r; });
}
const scenePoint = (g, p) => ({ x: p.x / g.k - g.ox, y: p.y / g.k - g.oy });
const stagePoint = (g, p) => ({ x: p.x / g.k, y: p.y / g.k });

// ---------- transient things ----------
const settledPose = s => ({ flip: s.job === "sort" && phase(s) === "won" ? 1 : 0, depart: s.job === "seat" && isWon(s) ? 1 : 0, open: s.opened ? 1 : 0, border: borders(s), r: el(s.look).radius, wet: [1, 2, 3, 4].map(n => (has(s.dropped, n) ? 9 : -1)), pull: s.right ? 1 : 0, share: s.job === "lamp" && isWon(s) ? 1 : 0, grow: s.job === "size" && isWon(s) ? 1 : 0 });
/** A state from the host (or a reset) shows its end position at once and reports nothing. */
function wake(s) {
  if (s._ui) return s._ui;
  s._ui = { clock: 0, pose: settledPose(s), told: new Set(), nudge: 0, party: 0, tip: 0, talkAge: 9, seen: s.job, at: {}, bench: null, met: new Set([s.left, s.right, s.top, s.low].filter(Boolean)), pan: { x: 0, y: 0 }, follow: true };
  for (const r of settled(s)) s._ui.told.add(tellKey(s, r.q));
  for (const id of chartsOf(s)) s._ui.told.add(`line-${id}`);
  if (s.job === "board" && cracked(s)) s._ui.told.add(`riddle-${s.riddle}`);
  if (isWon(s)) s._ui.told.add(wonKey(s));
  return s._ui;
}
const variant = s => ({ seat: s.trip, gap: s.hole, water: s.batch })[s.job] ?? "";
const tellKey = (s, q) => `${s.job}|${s.job === "gap" ? "" : variant(s)}|${q}`; // the place of As is asked once for both holes
const wonKey = s => `won|${s.job}|${variant(s)}|${s.job === "size" ? s.set : s.job === "board" ? s.riddle : ""}`;
const chartsOf = s => (s.job !== "size" ? [] : [["p3", WALK], ["g1", DOWN]].filter(([, l]) => l.every(z => has(s.seen, z))).map(([id]) => id));

// ---------- what the learner does: scene and panel both come through here ----------
function act(s, api, id) {
  const ui = wake(s), before = phase(s);
  const refuse = () => { ui.nudge = 1; if (question(s)) ui.tip = 2.2; return false; };
  ui.shy = null; ui.first = 0;
  const [verb, arg] = id.split("-"), n = Number(arg);
  if (verb === "say") {
    const q = question(s), again = q && s[q.key] !== "none", no = q?.options.findIndex(o => o.value === arg) + 1;
    const key = answer(s, arg);
    if (!key) return refuse();
    if (again) ui.told.add(tellKey(s, Number(key[1]))); // a corrected answer is not a good forecast
    if (s[key] !== rightAnswer(s, key) && phase(s) === before) ui.nudge = 0.6;
    if (s.job === "gap" && phase(s) === "predict") ui.at["place-as"] = null;
    api.emit("guessed", { job: JOBS[s.job].no, question: Number(key[1]), choice: no }, "action");
  } else if (verb === "next") return begin(s, api, JOB_IDS[(JOB_IDS.indexOf(s.job) + 1) % JOB_IDS.length]);
  else if (verb === "again") return again(s, api);
  else if (verb === "swap") {
    const [, a, b] = id.split("-").map(Number);
    if (!swapCards(s, a, b)) return refuse();
    api.emit("cards-swapped", { first: a, second: b, tidy: tidyColumns(s).tidy }, "action");
  } else if (verb === "deal") {
    if (!dealAgain(s)) return refuse();
    api.emit("cards-dealt", {}, "action");
  } else if (verb === "sit") {
    const z = passenger(s), ok = seatAt(s, Math.floor(n / 10), n % 10);
    if (ok === null) return refuse();
    if (!ok) ui.nudge = 0.6;
    api.emit("seated", { z, period: Math.floor(n / 10), group: n % 10, correct: ok ? 1 : 0 }, "result");
  } else if (verb === "test") {
    if (!testSample(s, n)) return refuse();
    ui.bench = { z: n, t: 0 };
    api.emit("sample-tested", { z: n, light: sampleOf(n).light, malleable: sampleOf(n).hammer === "flat" ? 1 : 0 }, "result");
  } else if (verb === "check") {
    const ok = checkBorder(s);
    if (ok === null) return refuse();
    if (!ok) ui.nudge = 0.6;
    api.emit("border-checked", { wrong: misplaced(s).length, tested: listOf(s.tested).length, correct: ok ? 1 : 0 }, "result");
  } else if (verb === "hands") {
    if (phase(s) !== "predict") return refuse();
    s.arms = n;
    api.emit("param", { key: "arms", value: n }, "param");
  } else if (verb === "open") {
    const ok = openDrawer(s);
    if (ok === null) return refuse();
    const { real } = holeOf(s);
    api.emit("drawer-opened", { z: holeOf(s).z, massError: Math.round((s.mass - real.mass) * 10) / 10, densityError: Math.round((s.dens - real.dens) * 10) / 10, hands: s.arms, close: hitCount(s) }, "result");
  } else if (verb === "rank") {
    const ok = rankNext(s, n);
    if (ok === null) return refuse();
    if (ok === false) ui.nudge = 0.6;
    api.emit("atom-ranked", { z: n, place: listOf(s.rank).length }, "action");
  } else if (verb === "unrank") {
    if (!rankOut(s, n)) return refuse();
    api.emit("atom-taken-back", { z: n }, "action");
  } else if (verb === "clear") {
    s.rank = "";
    api.emit("ranking-cleared", {}, "action");
  } else if (verb === "drop") {
    if (!dropMetal(s, n)) return refuse();
    ui.pose.wet[n - 1] = 0;
    const e = el(batchOf(s).items[n - 1]);
    api.emit("metal-dropped", { z: e.z, period: e.period, group: e.number }, "result");
  } else if (verb === "replay") { // the film again; nothing new happens
    if (!has(s.dropped, n)) return false;
    ui.pose.wet[n - 1] = 0;
    return true;
  } else if (verb === "tug") {
    const out = tug(s, n);
    if (out === null) { if (el(n).en == null && ["strong", "weak"].includes(phase(s))) { ui.shy = { z: n, t: 2.4 }; return false; } return refuse(); }
    ui.met.add(s.left); ui.met.add(s.right);
    ui.pose.pull = 0;
    api.emit("tugged", { holder: s.left, newcomer: s.right, holderEN: el(s.left).en, newcomerEN: el(s.right).en }, "result");
  } else if (verb === "pick") {
    if (!pickCell(s, n)) return false;
    api.emit("select-element", { z: n, period: el(n).period, column: el(n).column }, "action");
    api.emit("param", { key: "pick", value: s.pick }, "param");
  } else if (verb === "answer") {
    const ok = answerRiddle(s);
    if (ok === null) return refuse();
    if (!ok) ui.nudge = 0.6;
    api.emit("riddle-answered", { riddle: s.riddle, z: s.answered, correct: ok ? 1 : 0 }, "result");
  } else return false;
  judge(s, api);
  api.sync();
  return true;
}

/** Forecasts that have just been settled, lines that have just been walked, and a job that has just been finished. */
function judge(s, api) {
  const ui = wake(s);
  for (const id of chartsOf(s)) {
    if (ui.told.has(`line-${id}`)) continue;
    ui.told.add(`line-${id}`);
    const row = id === "p3", walked = row ? WALK : DOWN;
    api.emit("line-charted", { period: row ? 3 : 0, group: row ? 0 : 1, first: el(walked[0]).radius, last: el(walked.at(-1)).radius, count: walked.length }, "result");
  }
  for (const r of settled(s)) {
    const key = tellKey(s, r.q);
    if (ui.told.has(key)) continue;
    ui.told.add(key);
    if (r.right) api.emit("prediction-correct", { job: JOBS[s.job].no, question: r.q }, "goal");
  }
  if (!isWon(s)) return;
  const fresh = markDone(s), key = wonKey(s);
  if (s.job === "board" && !ui.told.has(key)) api.emit("riddle-solved", { riddle: s.riddle }, "goal");
  if (fresh) api.emit("job-done", { job: JOBS[s.job].no }, "goal");
  if (fresh || !ui.told.has(key)) ui.party = 1;
  ui.told.add(key);
}

/** Fresh scene for the chosen job; what the job had on the table is forgotten, the finished jobs are not. */
function restage(s) {
  const ui = wake(s);
  Object.assign(ui, { drag: null, press: null, nudge: 0, party: 0, tip: 0, bench: null, shy: null, first: 0, at: {}, pose: settledPose(s), seen: s.job });
  // a job that starts over is celebrated again, but a forecast counts only the first time
  if (s.job !== "board") for (const key of [...ui.told]) if (key.startsWith(`won|${s.job}|`) || (s.job === "size" && key.startsWith("line-"))) ui.told.delete(key);
  if (s.job === "tug") ui.met = new Set([s.top]);
  if (s.job === "board") showPick(s);
}
function begin(s, api, id) {
  startJob(s, id);
  restage(s);
  api.sync();
  api.emit("param", { key: "job", value: s.job }, "param");
  return true;
}
/** Another round of the same job, with other things on the table. */
function again(s, api) {
  const ui = wake(s);
  if (s.job === "seat") { s.trip = (s.trip % 3) + 1; startJob(s, "seat"); restage(s); api.emit("param", { key: "trip", value: s.trip }, "param"); }
  else if (s.job === "gap") { chooseHole(s, s.hole === "Ge" ? "Ga" : "Ge"); ui.pose.open = 0; api.emit("param", { key: "hole", value: s.hole }, "param"); }
  else if (s.job === "size") { s.set = (s.set % SETS.length) + 1; s.rank = ""; ui.pose.grow = 0; api.emit("param", { key: "set", value: s.set }, "param"); }
  else if (s.job === "water") { s.batch = s.batch === "IA" ? "P3" : "IA"; startJob(s, "water"); restage(s); api.emit("param", { key: "batch", value: s.batch }, "param"); }
  else if (s.job === "tug") { startJob(s, "tug"); restage(s); api.emit("tug-restarted", {}, "action"); }
  else if (s.job === "board") { takeRiddle(s, (s.riddle % RIDDLES.length) + 1); api.emit("param", { key: "riddle", value: s.riddle }, "param"); }
  api.sync();
  return true;
}

// ---------- the train: wall, window, table ----------
const hill = (x, i) => Math.sin(x * 0.011 + i) * 9 + Math.sin(x * 0.023 + i * 2.3) * 5;
function fir(ctx, x, y, h, dark, snow) {
  ctx.fillStyle = "#2a2230"; ctx.fillRect(x - h * 0.03, y - h * 0.14, h * 0.06, h * 0.14);
  for (let i = 0; i < 3; i++) {
    const w = h * (0.32 - i * 0.075), y0 = y - h * (0.1 + i * 0.25), y1 = y0 - h * 0.4;
    ctx.fillStyle = dark; poly(ctx, x - w, y0, x, y1, x + w, y0);
    ctx.fillStyle = snow; poly(ctx, x - w * 0.52, y0 - h * 0.19, x, y1, x + w * 0.42, y0 - h * 0.23, x + w * 0.1, y0 - h * 0.17);
  }
}
/** Winter dusk gliding past. The same posts come back again and again. */
function drawWindow(ctx, g, t) {
  const sm = g.small, r = sm ? { x: -4, y: -4, w: g.w + 8, h: g.top + 2 } : { x: 16, y: 12, w: g.w - 32, h: g.top - 22 };
  ctx.save(); rr(ctx, r.x, r.y, r.w, r.h, sm ? 0 : 14); ctx.clip();
  sheet(ctx, "sky", r.x, r.y, r.w, r.h, g.k, q => {
    q.fillStyle = grad(q, 0, r.h, "#27345f", "#5b5f93", "#c98f9a", "#f2c79c"); q.fillRect(0, 0, r.w, r.h);
    for (let i = 0; i < 46; i++) { q.fillStyle = `rgba(255,250,235,${0.25 + rnd(i, 3) * 0.6})`; oval(q, rnd(i, 1) * r.w, rnd(i, 2) * r.h * 0.4, sm ? 0.6 : 0.5 + rnd(i, 4) * 1.1); }
    const mx = r.w * (sm ? 0.9 : 0.885), my = sm ? 16 : 40, mr = sm ? 8 : 20;
    q.fillStyle = "rgba(255,240,205,.2)"; oval(q, mx, my, mr * 1.9); q.fillStyle = "#fff3cf"; oval(q, mx, my, mr);
    q.fillStyle = "rgba(214,190,150,.45)"; oval(q, mx - mr * 0.3, my - mr * 0.2, mr * 0.22); oval(q, mx + mr * 0.35, my + mr * 0.3, mr * 0.15);
  });
  const base = r.y + r.h, u = sm ? 0.5 : 1;
  [["#7d7ba6", 0.6, 7, 92], ["#a9a9c9", 1.4, 16, 66], ["#dfe3f0", 2.4, 34, 40]].forEach(([c, i, v, up]) => {
    ctx.fillStyle = c; ctx.beginPath(); ctx.moveTo(r.x, base);
    for (let x = 0; x <= r.w + 12; x += 12) ctx.lineTo(r.x + x, base - (up + hill(x / u + t * v, i) * (i === 0.6 ? 1.7 : 1)) * u);
    ctx.lineTo(r.x + r.w + 12, base); ctx.fill();
  });
  const span = 980 * u;
  for (let i = 0; i < 13; i++) {
    const h = (52 + rnd(i, 7) * 46) * u, x = ((i * 76 + rnd(i, 5) * 40 - t * 46) * u % span + span) % span + r.x - 40 * u;
    if (x < r.x + r.w + 40) fir(ctx, x, base - (8 + rnd(i, 6) * 14) * u, h, i % 2 ? "#2f5560" : "#274852", "#eef3fb");
  }
  const gap = 300 * u, off = (t * 150 * u) % gap;
  ctx.strokeStyle = "rgba(40,30,50,.75)"; ctx.lineWidth = sm ? 0.8 : 1.4;
  for (let x = r.x - off; x < r.x + r.w + gap; x += gap) {
    ctx.fillStyle = "#3a2c3a"; ctx.fillRect(x - 2.5 * u, base - 150 * u, 5 * u, 150 * u); ctx.fillRect(x - 15 * u, base - 142 * u, 30 * u, 4 * u);
    for (const q of [-13, 13]) { ctx.beginPath(); ctx.moveTo(x + q * u, base - 143 * u); ctx.quadraticCurveTo(x + gap / 2 + q * u, base - 120 * u, x + gap + q * u, base - 143 * u); ctx.stroke(); }
  }
  ctx.fillStyle = "rgba(255,255,255,.85)";
  for (let i = 0; i < (sm ? 16 : 46); i++) { const f = 14 + rnd(i, 11) * 26, x = ((rnd(i, 12) * r.w - t * (60 + f)) % r.w + r.w) % r.w, y = (rnd(i, 13) * r.h + t * f) % r.h; oval(ctx, r.x + x, r.y + y, (0.8 + rnd(i, 14) * 1.5) * (sm ? 0.7 : 1)); }
  ctx.fillStyle = "rgba(255,255,255,.07)"; poly(ctx, r.x + r.w * 0.2, r.y, r.x + r.w * 0.34, r.y, r.x + r.w * 0.22, base, r.x + r.w * 0.08, base);
  ctx.restore();
}
function drawCabin(ctx, s, g) {
  const sm = g.small, ui = s._ui;
  drawWindow(ctx, g, ui.clock);
  if (!sm) sheet(ctx, "wall", 0, 0, g.w, g.top + 6, g.k, q => {
    q.beginPath(); q.rect(0, 0, g.w, g.top + 6); q.roundRect(16, 12, g.w - 32, g.top - 22, 14);
    q.fillStyle = grad(q, 0, g.top, "#5d1c2b", "#7c2a3a", "#4b1522"); q.fill("evenodd");
    q.strokeStyle = BRASS; q.lineWidth = 4; rr(q, 16, 12, g.w - 32, g.top - 22, 14); q.stroke(); q.strokeStyle = "rgba(60,25,10,.7)"; q.lineWidth = 1.4; rr(q, 19.5, 15.5, g.w - 39, g.top - 29, 11); q.stroke();
    for (const dir of [1, -1]) { // velvet curtains, tied back
      const x = dir > 0 ? 18 : g.w - 18;
      q.fillStyle = gradX(q, x, x + dir * 74, "#8f2438", "#b2394d", "#7a1b2d", "#a93247", "#6d1626");
      q.beginPath(); q.moveTo(x, 14); q.lineTo(x + dir * 96, 14); q.quadraticCurveTo(x + dir * 82, 96, x + dir * 20, 136); q.quadraticCurveTo(x + dir * 44, 170, x + dir * 40, g.top - 12); q.lineTo(x, g.top - 12); q.fill();
      q.strokeStyle = "rgba(60,5,20,.4)"; q.lineWidth = 2; for (const c of [22, 44, 66]) { q.beginPath(); q.moveTo(x + dir * c, 14); q.quadraticCurveTo(x + dir * c * 0.86, 92, x + dir * 12, 134); q.stroke(); }
      q.fillStyle = BRASS; rr(q, dir > 0 ? x : x - 26, 129, 26, 9, 4); q.fill();
    }
    q.fillStyle = BRASS2; q.fillRect(20, 14, g.w - 40, 5); q.fillStyle = BRASS; q.fillRect(20, 14, g.w - 40, 2);
  });
}
function drawTable(ctx, g) {
  const y = g.top, h = g.nav.y - y, sm = g.small;
  sheet(ctx, "table", 0, y - 4, g.w, h + 6, g.k, q => {
    q.translate(0, 4);
    const c = q.createRadialGradient(g.w * 0.45, h * 0.3, 20, g.w * 0.5, h * 0.5, g.w * 0.72); c.addColorStop(0, "#2f8a69"); c.addColorStop(0.6, FELT); c.addColorStop(1, "#134536");
    q.fillStyle = c; q.fillRect(0, 0, g.w, h);
    for (let i = 0; i < (sm ? 500 : 2200); i++) { q.fillStyle = i % 2 ? "rgba(255,255,255,.035)" : "rgba(0,20,10,.07)"; q.fillRect(rnd(i, 1) * g.w, rnd(i, 2) * h, 1 + rnd(i, 3) * 3, 0.9); }
    const rim = sm ? 4 : 9;
    q.fillStyle = grad(q, -4, rim, "#c98a4b", "#8a4f24", "#5a2f14"); q.fillRect(0, -4, g.w, rim + 4);
    q.fillStyle = "rgba(255,230,180,.55)"; q.fillRect(0, -4, g.w, sm ? 0.8 : 1.6);
    q.fillStyle = grad(q, rim, rim + (sm ? 6 : 16), "rgba(0,0,0,.35)", "rgba(0,0,0,0)"); q.fillRect(0, rim, g.w, sm ? 6 : 16);
    q.fillStyle = grad(q, h - (sm ? 5 : 12), h, "#7a451f", "#4a2510"); q.fillRect(0, h - (sm ? 5 : 12), g.w, sm ? 5 : 12);
  });
}
/** A little toy train is the menu; a finished job has its lamp lit. */
function drawNav(ctx, s, g) {
  const ui = s._ui, sm = g.small, n = g.nav, u = sm ? 0.42 : 1, ground = n.y + n.h - (sm ? 2 : 4);
  ctx.fillStyle = grad(ctx, n.y, n.y + n.h, "#33202c", "#1f141d"); ctx.fillRect(0, n.y, g.w, n.h);
  ctx.fillStyle = "#6b5245"; for (let x = -((ui.clock * (sm ? 9 : 20)) % (sm ? 10 : 22)); x < g.w; x += sm ? 10 : 22) ctx.fillRect(x, ground, sm ? 6 : 13, sm ? 2 : 4);
  ctx.fillStyle = "#b9b3bd"; ctx.fillRect(0, ground - (sm ? 0.8 : 1.6), g.w, sm ? 1 : 2);
  const wheel = (x, r) => { ctx.fillStyle = "#17101a"; oval(ctx, x, ground - r, r); ring(ctx, x, ground - r, r * 0.8, BRASS, r * 0.22); const a = ui.clock * 2.6; line(ctx, BRASS, r * 0.18, x - Math.cos(a) * r * 0.7, ground - r - Math.sin(a) * r * 0.7, x + Math.cos(a) * r * 0.7, ground - r + Math.sin(a) * r * 0.7); };
  wagonsOf(g).forEach((b, i) => {
    const on = s.job === b.id, hot = ui.hover === `job-${b.id}`, done = s.done.includes(String(JOBS[b.id].no)), lift = on ? (sm ? 1.5 : 4) : 0;
    const x = b.x + (sm ? 1 : 3), w = b.w - (sm ? 2 : 6), y = n.y + (sm ? 3 : 8) - lift, h = n.h - (sm ? 9 : 20);
    if (i) line(ctx, "#8a7a86", sm ? 1.2 : 2.4, b.x - (sm ? 2 : 5), ground - (sm ? 6 : 12), b.x + (sm ? 2 : 5), ground - (sm ? 6 : 12));
    for (const q of [0.24, 0.76]) wheel(x + w * q, sm ? 3 : 6.4);
    const paint = on ? ["#f7dc9b", "#e0ae4b"] : i % 2 ? ["#9c3347", "#6f1f30"] : ["#2f7a72", "#1b5550"];
    shadow(ctx, on ? 7 : 2, 1.5, () => { ctx.fillStyle = grad(ctx, y, y + h, ...paint); rr(ctx, x, y, w, h, [sm ? 4 : 8, sm ? 4 : 8, 2, 2]); ctx.fill(); });
    if (hot && !on) { ctx.fillStyle = "rgba(255,255,255,.14)"; rr(ctx, x, y, w, h, sm ? 4 : 8); ctx.fill(); }
    ctx.strokeStyle = on ? "#fff3cf" : "rgba(255,220,160,.45)"; ctx.lineWidth = sm ? 0.8 : 1.4; ctx.stroke();
    const ink = on ? "#4a2508" : "#fff3dc", sub = JOBS[b.id].grade.replace("Lớp ", sm ? "L" : "lớp ").replace(", 10", sm ? "·10" : " và 10");
    if (sm) { txt(ctx, `${JOBS[b.id].no}`, x + 4, y + 7, { size: 8.6, weight: 800, color: ink }); txt(ctx, sub, x + w - 3.5 - (done ? 7 : 0), y + 7, { size: 7.4, weight: 600, color: ink, align: "right" }); txt(ctx, JOBS[b.id].tab, x + w / 2, y + h - 6.4, { size: 8.8, weight: 700, color: ink, align: "center", maxW: w - 4 }); }
    else { txt(ctx, `${JOBS[b.id].no}. ${JOBS[b.id].tab}`, x + w / 2, y + h * 0.36, { size: 14.5, weight: 750, color: ink, align: "center", maxW: w - 12 }); txt(ctx, sub, x + w / 2, y + h * 0.74, { size: 11, weight: 600, color: ink, align: "center" }); }
    if (done) { const lx = x + w - (sm ? 5.5 : 6), ly = y + (sm ? 6.5 : 1), lr = sm ? 3.2 : 6.5; ctx.fillStyle = "rgba(255,225,120,.45)"; oval(ctx, lx, ly, lr * 1.8); ctx.fillStyle = "#ffe07a"; oval(ctx, lx, ly, lr); line(ctx, "#3c7a1e", sm ? 1.1 : 1.9, lx - lr * 0.5, ly, lx - lr * 0.1, ly + lr * 0.45); line(ctx, "#3c7a1e", sm ? 1.1 : 1.9, lx - lr * 0.1, ly + lr * 0.45, lx + lr * 0.55, ly - lr * 0.45); }
  });
  // the engine, facing right
  const ex = g.w - (sm ? 26 : 74), ey = ground;
  wheel(ex + 14 * u, 6.8 * u + (sm ? 0.6 : 0)); wheel(ex + 32 * u, 8.6 * u); wheel(ex + 52 * u, 8.6 * u);
  at(ctx, ex, ey, u, () => {
    ctx.fillStyle = grad(ctx, -52, -10, "#3f4a63", "#222a3d"); rr(ctx, 24, -34, 40, 24, 6); ctx.fill();
    ctx.fillStyle = "#b9303f"; rr(ctx, 4, -50, 24, 40, 4); ctx.fill(); ctx.fillStyle = "#ffe9a8"; rr(ctx, 9, -44, 13, 13, 2); ctx.fill();
    ctx.fillStyle = BRASS; ctx.fillRect(2, -53, 28, 4); ctx.fillRect(38, -36, 3, 26); ctx.fillStyle = "#222a3d"; poly(ctx, 48, -34, 46, -50, 60, -50, 57, -34); ctx.fillStyle = BRASS; ctx.fillRect(45, -52, 16, 4);
    ctx.fillStyle = "#ffe07a"; oval(ctx, 65, -24, 4); ctx.fillStyle = "#b9303f"; poly(ctx, 60, -12, 72, -3, 60, -3);
  });
  const puffs = sm ? 3 : 5;
  for (let i = 0; i < puffs; i++) { const q = (ui.clock * 0.35 + i / puffs) % 1, big = ui.party > 0 ? 1.7 : 1; ctx.fillStyle = `rgba(240,236,245,${0.34 * (1 - q)})`; oval(ctx, ex + (54 - q * 70) * u, ey - (54 + q * 30 * big) * u, (4 + q * 13 * big) * u); }
}

// ---------- the two who talk ----------
/** Dmitri Mendeleev by the window. Origin: middle of the bottom, about 170 × 176. */
function mendeleev(ctx, mood, t, talk) {
  const blink = t % 4.3 > 4.15, jaw = talk > 0 ? Math.abs(Math.sin(t * 11)) * 3 * talk : 0;
  ctx.fillStyle = grad(ctx, -70, 0, "#3f3a55", "#26223a"); ctx.beginPath(); ctx.moveTo(-86, 4); ctx.quadraticCurveTo(-84, -50, -36, -62); ctx.lineTo(36, -62); ctx.quadraticCurveTo(84, -50, 86, 4); ctx.fill();
  ctx.fillStyle = "#f6efe2"; poly(ctx, -20, -64, 0, -30, 20, -64); ctx.fillStyle = "#8f2438"; poly(ctx, -7, -44, 7, -44, 3, -16, -3, -16);
  line(ctx, "#1a1729", 3, -36, -60, -8, -14); line(ctx, "#1a1729", 3, 36, -60, 8, -14);
  // hair to the shoulders
  ctx.fillStyle = "#8d7b70"; ctx.beginPath(); ctx.moveTo(-50, -52); ctx.bezierCurveTo(-74, -96, -56, -170, 0, -172); ctx.bezierCurveTo(56, -170, 74, -96, 50, -52); ctx.quadraticCurveTo(40, -66, 38, -96); ctx.lineTo(-38, -96); ctx.quadraticCurveTo(-40, -66, -50, -52); ctx.fill();
  ctx.strokeStyle = "rgba(255,245,230,.35)"; ctx.lineWidth = 2; for (const d of [-1, 1]) for (let i = 0; i < 3; i++) { ctx.beginPath(); ctx.moveTo(d * (12 + i * 9), -166 + i * 5); ctx.quadraticCurveTo(d * (48 + i * 5), -140, d * (46 + i * 4), -76); ctx.stroke(); }
  ctx.fillStyle = grad(ctx, -150, -80, "#f7d3b4", "#e6b08c"); ctx.beginPath(); ctx.ellipse(0, -112, 35, 42, 0, 0, TAU); ctx.fill();
  ctx.fillStyle = "rgba(214,110,90,.28)"; oval(ctx, -21, -98, 9, 6); oval(ctx, 21, -98, 9, 6);
  // beard
  ctx.fillStyle = grad(ctx, -100, -20, "#a08d80", "#7b6a60"); ctx.beginPath(); ctx.moveTo(-36, -108); ctx.bezierCurveTo(-46, -60, -26, -26 + jaw, 0, -18 + jaw); ctx.bezierCurveTo(26, -26 + jaw, 46, -60, 36, -108); ctx.quadraticCurveTo(28, -92, 0, -92); ctx.quadraticCurveTo(-28, -92, -36, -108); ctx.fill();
  ctx.strokeStyle = "rgba(255,245,230,.4)"; ctx.lineWidth = 1.8; for (const x of [-22, -11, 0, 11, 22]) { ctx.beginPath(); ctx.moveTo(x, -76); ctx.quadraticCurveTo(x * 1.15, -54, x * 0.6, -32 + jaw); ctx.stroke(); }
  if (jaw > 0.6 || mood === "good") { ctx.fillStyle = "#7a2f33"; oval(ctx, 0, -78 + jaw * 0.3, 8, 2.4 + jaw); }
  ctx.fillStyle = "#b7a496"; ctx.beginPath(); ctx.moveTo(0, -90); ctx.bezierCurveTo(10, -96, 26, -92, 32, -80); ctx.bezierCurveTo(20, -80, 8, -78, 0, -84); ctx.bezierCurveTo(-8, -78, -20, -80, -32, -80); ctx.bezierCurveTo(-26, -92, -10, -96, 0, -90); ctx.fill();
  ctx.fillStyle = "#e3a37e"; ctx.beginPath(); ctx.ellipse(0, -101, 6.5, 9, 0, 0, TAU); ctx.fill();
  for (const d of [-1, 1]) {
    if (blink) line(ctx, "#4b3a35", 2.4, d * 19, -115, d * 9, -115);
    else { ctx.fillStyle = "#fff"; oval(ctx, d * 14, -115, 7.2, 5.6); ctx.fillStyle = "#3f6b8c"; oval(ctx, d * 14 - 2, -114.5, 4); ctx.fillStyle = "#1c1420"; oval(ctx, d * 14 - 2.4, -114.5, 2.1); ctx.fillStyle = "#fff"; oval(ctx, d * 14 - 3.4, -116, 1); }
    line(ctx, "#77675d", 4.4, d * 23, mood === "warn" ? -128 : -125, d * 7, mood === "warn" ? -123 : -127);
  }
}
/** The conductor: an owl with a cap and a ticket punch. */
function owl(ctx, mood, t, talk) {
  const blink = t % 3.7 > 3.55, bob = talk > 0 ? Math.sin(t * 9) * 1.6 * talk : 0;
  ctx.fillStyle = grad(ctx, -110, 0, "#a9764a", "#744a2b"); ctx.beginPath(); ctx.moveTo(-60, 4); ctx.bezierCurveTo(-74, -60, -58, -128, 0, -130); ctx.bezierCurveTo(58, -128, 74, -60, 60, 4); ctx.fill();
  ctx.fillStyle = "#f0dcb8"; ctx.beginPath(); ctx.moveTo(-32, 4); ctx.bezierCurveTo(-40, -40, -26, -62, 0, -62); ctx.bezierCurveTo(26, -62, 40, -40, 32, 4); ctx.fill();
  ctx.strokeStyle = "rgba(150,100,55,.55)"; ctx.lineWidth = 2; for (let r = 0; r < 3; r++) for (let c = -1; c <= 1; c++) { ctx.beginPath(); ctx.arc(c * 15, -40 + r * 15, 6, 0.2, Math.PI - 0.2); ctx.stroke(); }
  ctx.fillStyle = "#5f3b20"; ctx.beginPath(); ctx.moveTo(-60, -52); ctx.quadraticCurveTo(-82, -20, -54, 4); ctx.lineTo(-40, 4); ctx.quadraticCurveTo(-46, -30, -60, -52); ctx.fill();
  at(ctx, 58, -30, 1, () => { ctx.beginPath(); ctx.moveTo(-4, -20); ctx.quadraticCurveTo(30, -14, 22, 14); ctx.quadraticCurveTo(4, 22, -10, 12); ctx.fill(); ctx.fillStyle = "#fff6dd"; ctx.save(); ctx.translate(20, -8); ctx.rotate(-0.3); rr(ctx, -4, -26, 22, 32, 3); ctx.fill(); ctx.fillStyle = WINE; ctx.fillRect(0, -20, 14, 3); ctx.fillRect(0, -13, 10, 2.4); oval(ctx, 7, -2, 2.4); ctx.restore(); }, Math.sin(t * 2.2) * 0.12 + (mood === "good" ? -0.2 : 0));
  ctx.save(); ctx.translate(0, bob);
  ctx.fillStyle = "#e9cfa2"; oval(ctx, -22, -88, 25, 26); oval(ctx, 22, -88, 25, 26);
  for (const d of [-1, 1]) {
    if (blink) line(ctx, "#4a2d18", 3, d * 32, -88, d * 12, -88);
    else { ctx.fillStyle = "#fff"; oval(ctx, d * 21, -88, 15); ctx.fillStyle = "#e79a22"; oval(ctx, d * 20, -88, 11); ctx.fillStyle = "#20140c"; oval(ctx, d * 19, -88, mood === "warn" ? 5 : 6.8); ctx.fillStyle = "#fff"; oval(ctx, d * 19 - 2.6, -91, 2.2); }
  }
  ctx.fillStyle = "#e08b26"; poly(ctx, -7, -80, 7, -80, 0, -66 + (talk > 0 ? Math.abs(Math.sin(t * 11)) * 3 : 0));
  ctx.fillStyle = "#24365f"; ctx.beginPath(); ctx.moveTo(-46, -112); ctx.quadraticCurveTo(-54, -146, -34, -150); ctx.lineTo(34, -150); ctx.quadraticCurveTo(54, -146, 46, -112); ctx.quadraticCurveTo(0, -124, -46, -112); ctx.fill();
  ctx.fillStyle = "#16233f"; ctx.beginPath(); ctx.moveTo(-50, -110); ctx.quadraticCurveTo(0, -126, 50, -110); ctx.quadraticCurveTo(30, -100, 0, -106); ctx.quadraticCurveTo(-30, -100, -50, -110); ctx.fill();
  line(ctx, BRASS, 3.4, -45, -117, 0, -127, 45, -117); ctx.fillStyle = BRASS; oval(ctx, 0, -136, 8); ctx.fillStyle = "#24365f"; oval(ctx, 0, -136, 4);
  ctx.restore();
}
/** "Guess first", beside the answers or, if there is no room, under the bubble. */
function drawTip(ctx, s, g) {
  const ui = s._ui, sm = g.small, b = g.bubble, list = question(s) ? buttonsOf(ctx, s, g) : [];
  if (ui.tip > 0 && list.length) { ctx.globalAlpha = Math.min(1, ui.tip * 2); const end = list.at(-1).x + list.at(-1).w, fits = b.x + b.w - end > (sm ? 116 : 200); pill(ctx, "Đoán trước đã nhé!", fits ? end + (sm ? 58 : 104) : b.x + b.w / 2, fits ? list[0].y + list[0].h / 2 : g.top + (sm ? 10 : 20), { size: sm ? 9.6 : 15, bg: "#ffe9b8", edge: BRASS, color: WINE, weight: 800, hi: b.x + b.w - 4 }); ctx.globalAlpha = 1; }
}
/** While the hammer still swings or the rope is still being pulled, the outcome is not told yet. */
function pending(s, ui) {
  if (s.job === "lamp" && phase(s) === "test" && ui.bench && ui.bench.t < 0.95) return { who: "owl", tone: "", text: `Đang thử ${el(ui.bench.z).symbol}: nhìn bóng đèn, rồi nhìn búa đập…` };
  if (s.job === "tug" && s.right && ui.pose.pull < 0.6) return { who: "owl", tone: "", text: `${el(s.left).symbol} và ${el(s.right).symbol} cùng kéo! Đôi electron nghiêng về phía ai?` };
  return null;
}
function drawTalk(ctx, s, g) {
  const b = g.bubble, sm = g.small, ui = s._ui, t = pending(s, ui) ?? talk(s), rad = sm ? 9 : 18;
  if (ui.said !== t.text) { ui.said = t.text; if (ui.who && ui.who !== t.who) ui.swap = 1; ui.who = t.who; ui.talkAge = 0; }
  const talking = clamp(1.6 - ui.talkAge, 0, 1), px = sm ? g.w - 29 : g.w - 100, py = g.top + (sm ? 1 : 2);
  at(ctx, px, py + (ui.swap ?? 0) * (sm ? 60 : 150), sm ? 0.44 : 1.02, () => (t.who === "M" ? mendeleev : owl)(ctx, t.tone, ui.clock, talking), Math.sin(ui.clock * 1.7) * 0.012);
  const edge = t.tone === "good" ? GOOD : t.tone === "warn" ? "#d9662c" : "rgba(141,98,34,.75)", tx = b.x + b.w, ty = b.y + b.h * 0.5;
  shadow(ctx, 12, 3, () => { ctx.fillStyle = PAPER; ctx.beginPath(); ctx.roundRect(b.x, b.y, b.w, b.h, rad); ctx.moveTo(tx - 1, ty - (sm ? 6 : 12)); ctx.lineTo(tx + (sm ? 7 : 20), ty + (sm ? 1 : 4)); ctx.lineTo(tx - 1, ty + (sm ? 6 : 12)); ctx.fill(); });
  ctx.strokeStyle = edge; ctx.lineWidth = sm ? 1.5 : 2.4; ctx.beginPath(); ctx.moveTo(tx, ty + (sm ? 6 : 12)); ctx.lineTo(tx, b.y + b.h - rad); ctx.arcTo(tx, b.y + b.h, tx - rad, b.y + b.h, rad); ctx.lineTo(b.x + rad, b.y + b.h); ctx.arcTo(b.x, b.y + b.h, b.x, b.y + b.h - rad, rad); ctx.lineTo(b.x, b.y + rad); ctx.arcTo(b.x, b.y, b.x + rad, b.y, rad); ctx.lineTo(tx - rad, b.y); ctx.arcTo(tx, b.y, tx, b.y + rad, rad); ctx.lineTo(tx, ty - (sm ? 6 : 12)); ctx.lineTo(tx + (sm ? 7 : 20), ty + (sm ? 1 : 4)); ctx.closePath(); ctx.stroke();
  const list = buttonsOf(ctx, s, g), x = b.x + (sm ? 9 : 24), w = b.w - (sm ? 17 : 46), top = b.y + (sm ? 4 : 9), bottom = list.length ? list[0].y - (sm ? 2 : 6) : b.y + b.h - (sm ? 4 : 9);
  block(ctx, t.text, x, top, w, bottom - top, { size: sm ? 12.5 : 19.5, min: sm ? 9 : 13, weight: 650, color: t.tone === "good" ? GOOD : t.tone === "warn" ? WARN : INK, lh: sm ? 1.24 : 1.3 });
  const shake = ui.nudge > 0 ? Math.sin(ui.nudge * 30) * 5 * ui.nudge * (sm ? 0.6 : 1) : 0;
  for (const q of list) {
    const hot = ui.hover === q.id, down = ui.press === q.id;
    ctx.save(); ctx.translate(shake, down ? 1.5 : 0); if (q.off) ctx.globalAlpha = 0.45;
    shadow(ctx, hot ? 8 : 4, down ? 1 : 2.5, () => { ctx.fillStyle = q.main ? grad(ctx, q.y, q.y + q.h, "#2f8d68", "#1b6449") : q.answer ? grad(ctx, q.y, q.y + q.h, "#a83349", "#7c2133") : "#f4e4c1"; rr(ctx, q.x, q.y, q.w, q.h, sm ? 7 : 10); ctx.fill(); });
    if (hot && !q.off) { ctx.fillStyle = "rgba(255,255,255,.16)"; rr(ctx, q.x, q.y, q.w, q.h, sm ? 7 : 10); ctx.fill(); }
    if (q.answer) for (const e of [q.x, q.x + q.w]) { ctx.fillStyle = PAPER; oval(ctx, e, q.y + q.h / 2, sm ? 3 : 4.6); } // punched like a ticket
    txt(ctx, q.label, q.x + q.w / 2, q.y + q.h / 2 + 0.5, { size: q.size, weight: 700, color: q.main || q.answer ? "#fff" : INK, align: "center", maxW: q.w - (sm ? 11 : 24) });
    ctx.restore();
  }
}

// ---------- atoms and cards ----------
/** The pattern of a class inside a disc: metal hatched, non-metal dotted, metalloid half and half, noble gas ringed. */
function weave(ctx, kind, x, y, r) {
  ctx.save(); ctx.beginPath(); ctx.arc(x, y, r, 0, TAU); ctx.clip();
  const u = Math.max(2.6, r / 4.4);
  if (kind === "metal" || kind === "metalloid") { ctx.strokeStyle = "rgba(255,255,255,.26)"; ctx.lineWidth = u * 0.34; for (let d = -r * 2; d < r * 2; d += u) { if (kind === "metalloid" && d > 0) break; ctx.beginPath(); ctx.moveTo(x + d - r, y + r); ctx.lineTo(x + d + r, y - r); ctx.stroke(); } }
  if (kind === "nonmetal" || kind === "metalloid") { ctx.fillStyle = "rgba(90,45,0,.2)"; for (let a = -r; a < r; a += u * 1.2) for (let b = -r; b < r; b += u * 1.2) if (kind === "nonmetal" || a > -b) oval(ctx, x + a, y + b, u * 0.22); }
  if (kind === "noble") for (const q of [0.62, 0.84]) ring(ctx, x, y, r * q, "rgba(255,255,255,.34)", Math.max(0.7, r * 0.06));
  ctx.restore();
}
function ball(ctx, z, r, { ghost, size = 0.92 } = {}) {
  const e = el(z), [a, b, ink] = CLS[e.category];
  ctx.fillStyle = glow(ctx, 0, 0, r, a, b); oval(ctx, 0, 0, r); weave(ctx, e.category, 0, 0, r);
  ring(ctx, 0, 0, r, "rgba(30,15,30,.55)", Math.max(0.7, r * 0.05));
  ctx.fillStyle = "rgba(255,255,255,.35)"; oval(ctx, -r * 0.36, -r * 0.5, r * 0.26, r * 0.14, -0.6);
  if (!ghost) txt(ctx, e.symbol, 0, r * 0.05, { size: r * size * (e.symbol.length > 1 ? 0.95 : 1.1), weight: 800, color: ink, align: "center" });
}
const ANGLES = { 0: [], 1: [-90], 2: [180, 0], 3: [-90, 30, 150], 4: [-135, -45, 45, 135] };
/** An atom with its arms, each holding one hydrogen atom. */
function atomWithHands(ctx, z, r, wave = 0) {
  const n = hands(z);
  for (const d of ANGLES[n] ?? []) {
    const a = (d * Math.PI) / 180 + Math.sin(wave + d) * 0.05, c = Math.cos(a), q = Math.sin(a), R = r * 1.72;
    line(ctx, "#7b5b46", r * 0.2, c * r * 0.8, q * r * 0.8, c * R, q * R);
    ctx.fillStyle = "#fff"; oval(ctx, c * R, q * R, r * 0.44); ring(ctx, c * R, q * R, r * 0.44, "#7b5b46", Math.max(0.7, r * 0.07));
    if (r > 8) txt(ctx, "H", c * R, q * R + r * 0.03, { size: r * 0.52, weight: 800, color: "#7b3a22", align: "center" });
  }
  ball(ctx, z, r);
  if (n === 0) ring(ctx, 0, 0, r * 1.3, "rgba(108,70,171,.55)", r * 0.1);
}
/** One playing card, w × h, origin top left. `no` shows the atomic number, otherwise a question mark waits there. */
function paintCard(q, z, w, h, no, extra) {
  const e = el(z), sm = w < 50;
  shadow(q, sm ? 3 : 7, sm ? 1 : 3, () => { q.fillStyle = IVORY; rr(q, 0, 0, w, h, w * 0.1); q.fill(); });
  q.strokeStyle = "#b79a63"; q.lineWidth = sm ? 0.8 : 1.5; q.stroke();
  q.strokeStyle = "rgba(124,33,51,.35)"; q.lineWidth = sm ? 0.5 : 1; rr(q, w * 0.05, w * 0.05, w * 0.9, h - w * 0.1, w * 0.07); q.stroke();
  if (sm) { // too narrow for names: number, mass, atom, extra, a large symbol
    if (no !== null) txt(q, no ? String(z) : "?", w / 2, 9, { size: 10, weight: 800, color: no ? WINE : "#c9b48b", align: "center" });
    txt(q, num(e.mass, 1), w / 2, no === null ? 9 : 19, { size: 8.8, weight: 650, color: SOFT, align: "center" });
    q.save(); q.translate(w / 2, h * (no === null ? 0.44 : 0.535)); atomWithHands(q, z, w * 0.215); q.restore();
    if (extra) txt(q, extra, w / 2, h * 0.71, { size: 8.8, weight: 750, color: DENS, align: "center" });
    txt(q, e.symbol, w / 2, h * 0.875, { size: 14, weight: 800, color: INK, align: "center" });
    return;
  }
  if (no !== null) txt(q, no ? String(z) : "?", w * 0.13, h * 0.09 + 2, { size: 16, weight: 800, color: no ? WINE : "#c9b48b" });
  txt(q, num(e.mass, 1), no === null ? w / 2 : w * 0.89, h * 0.09 + 2, { size: no === null ? 14.5 : 13, weight: 650, color: SOFT, align: no === null ? "center" : "right" });
  q.save(); q.translate(w / 2, h * (extra ? 0.45 : 0.48)); atomWithHands(q, z, Math.min(w * 0.222, h * 0.16)); q.restore();
  if (extra) txt(q, `${extra} g/cm³`, w / 2, h * 0.755, { size: 12, weight: 700, color: DENS, align: "center", maxW: w * 0.88 });
  txt(q, calledVi(e), w / 2, h * 0.89, { size: 12.4, weight: 700, color: INK, align: "center", maxW: w * 0.88 });
}
const card = (ctx, g, z, x, y, w, h, { no = false, extra = "" } = {}) => sheet(ctx, `card${z}${no}${extra}`, x, y, w, h, g.k, q => paintCard(q, z, w, h, no, extra), g.small ? 5 : 11);
/** Shell model: rings with electrons on them. A model, not to scale. */
function shellModel(ctx, z, r, t, { name, mini } = {}) {
  const list = shells(z), e = el(z), step = r / 4.5;
  list.forEach((n, i) => {
    const R = step * (i + 1.5), dot = mini ? Math.max(0.9, r * 0.05) : r * 0.055;
    ring(ctx, 0, 0, R, i === list.length - 1 ? "rgba(47,111,170,.95)" : "rgba(80,100,130,.5)", mini ? 0.7 : i === list.length - 1 ? 2 : 1.4);
    for (let k = 0; k < n; k++) { const a = (k / n) * TAU - Math.PI / 2 + t * (0.25 - i * 0.05); ctx.fillStyle = i === list.length - 1 ? "#1f6fd0" : "#7fa3cf"; oval(ctx, Math.cos(a) * R, Math.sin(a) * R, dot); if (!mini) ring(ctx, Math.cos(a) * R, Math.sin(a) * R, dot, "#fff", 0.8); }
  });
  ctx.fillStyle = glow(ctx, 0, 0, step * 0.95, "#f79a78", "#c23a2c"); oval(ctx, 0, 0, step * 0.9);
  txt(ctx, name ? e.symbol : `+${z}`, 0, step * 0.05, { size: step * (name ? 0.95 : 0.82), weight: 800, color: "#fff", align: "center" });
}

// ---------- small motions ----------
/** Things slide to where they belong instead of jumping. */
function glide(ui, id, x, y, rate = 12) {
  const a = (ui.at[id] ??= { x, y }), k = 1 - Math.exp(-rate * (ui.dt ?? 0));
  a.x += (x - a.x) * k; a.y += (y - a.y) * k;
  return a;
}
const held = (ui, id) => ui.drag?.id === id && ui.drag.moved;
const lit = (ui, id) => ui.hover === id && !ui.drag;
/** Where a thing is drawn: at its place, or lifted under the finger. */
function place(ui, id, x, y, rate) {
  if (held(ui, id)) { const d = ui.drag; ui.at[id] = { x: d.x + d.ox, y: d.y + d.oy }; return { ...ui.at[id], up: 1 }; }
  return { ...glide(ui, id, x, y, rate), up: lit(ui, id) ? 0.4 : 0 };
}
function nudgeArrow(ctx, x, y, t, dx, dy, sm) { // a beckoning dashed arrow
  const q = (t * 0.8) % 1, l = sm ? 26 : 56, a = Math.atan2(dy, dx);
  ctx.save(); ctx.translate(x + dx * q * (sm ? 6 : 14), y + dy * q * (sm ? 6 : 14)); ctx.rotate(a); ctx.globalAlpha = 0.9;
  line(ctx, "#ffe39a", sm ? 2.6 : 5, 0, 0, l, 0); line(ctx, "#ffe39a", sm ? 2.6 : 5, l - l * 0.24, -l * 0.18, l, 0, l, 0); line(ctx, "#ffe39a", sm ? 2.6 : 5, l - l * 0.24, l * 0.18, l, 0, l, 0); ctx.restore();
}
const felt = (ctx, text, x, y, o = {}) => txt(ctx, text, x, y, { color: "#eaf6ea", weight: 650, ...o });

// ---------- 1. the card game ----------
const SORT = g => (g.small ? { x: 5, y: 13, px: 33, py: 78, w: 31, h: 74, grip: 13 } : { x: 24, y: 22, px: 80, py: 143, w: 74, h: 134, grip: 22 });
const cardSpot = (L, i, row) => ({ x: L.x + (i % row) * L.px, y: L.y + Math.floor(i / row) * L.py, w: L.w, h: L.h });
const sortProps = (s, g) => {
  const L = SORT(g), list = listOf(s.order), out = [];
  const hx = L.x + s.row * L.px + 2;
  out.push({ id: "grip", x: hx - 3, y: L.y - 6, w: L.grip + (g.small ? 16 : 26), h: L.py * 2.2, mode: "slide", slide: c => setRow(s, Math.round((c.x - L.x - (g.small ? 8 : 13)) / L.px)), key: "row" });
  if (phase(s) === "swap") list.forEach((z, i) => out.push({ id: `card-${z}`, ...cardSpot(L, i, s.row), mode: "carry", drop: c => { const j = list.findIndex((q, n) => q !== z && inside(c, cardSpot(L, n, s.row), 1)); return j < 0 ? null : `swap-${z}-${list[j]}`; } }));
  return out;
};
function sortScene(ctx, s, g, ui) {
  const L = SORT(g), sm = g.small, list = listOf(s.order), p = phase(s), tidy = tidyColumns(s), drag = ui.drag?.moved && ui.drag.id.startsWith("card-") ? ui.drag : null;
  const cols = Math.min(s.row, 18), rows = Math.ceil(18 / s.row);
  // the felt shows where the rows are
  ctx.strokeStyle = "rgba(255,240,200,.16)"; ctx.lineWidth = 1; ctx.setLineDash([4, 5]);
  for (let i = 18; i < rows * s.row; i++) { const q = cardSpot(L, i, s.row); rr(ctx, q.x, q.y, q.w, q.h, q.w * 0.1); ctx.stroke(); }
  ctx.setLineDash([]);
  if (s.g1 !== "none") for (let c = 0; c < cols; c++) {
    const x = L.x + c * L.px + L.w / 2, y = L.y - (sm ? 7 : 12), many = 18 > c + s.row, odd = tidy.odd.includes(c);
    if (p === "won") { txt(ctx, `${["I", "II", "III", "IV", "V", "VI", "VII", "VIII"][c]}A`, x, y, { size: sm ? 8.4 : 14, weight: 800, color: "#ffe39a", align: "center" }); continue; }
    if (!many) continue;
    if (!odd) { box(ctx, { x: L.x + c * L.px - (sm ? 1 : 3), y: L.y - (sm ? 2 : 4), w: L.w + (sm ? 2 : 6), h: rows * L.py - (sm ? 1 : 3) }, sm ? 4 : 9, "rgba(150,240,170,.22)", "rgba(180,255,190,.7)", sm ? 1 : 1.8); line(ctx, "#b9f7bf", sm ? 1.6 : 3, x - L.w * 0.12, y, x - L.w * 0.03, y + L.w * 0.08); line(ctx, "#b9f7bf", sm ? 1.6 : 3, x - L.w * 0.03, y + L.w * 0.08, x + L.w * 0.14, y - L.w * 0.09); }
    else if (p === "swap") txt(ctx, "?", x, y, { size: sm ? 10 : 17, weight: 800, color: "#ffc27a", align: "center" });
  }
  const paint = (z, i) => {
    const q = cardSpot(L, i, s.row), a = place(ui, `card-${z}`, q.x, q.y, 9 - (i % s.row) * 0.28);
    const turn = clamp(ui.pose.flip * 2.6 - i * 0.09, 0, 1), sx = Math.abs(Math.cos(turn * Math.PI)), lift = a.up ? (a.up > 0.5 ? 1.08 : 1.03) : 1;
    ctx.save(); ctx.translate(a.x + L.w / 2, a.y + L.h / 2 - (a.up > 0.5 ? (sm ? 4 : 8) : 0)); ctx.scale(Math.max(0.03, sx) * lift, lift); if (a.up > 0.5) ctx.rotate(-0.05);
    card(ctx, g, z, -L.w / 2, -L.h / 2, L.w, L.h, { no: turn > 0.5 });
    if (ui.first === z) { box(ctx, { x: -L.w / 2 - 2, y: -L.h / 2 - 2, w: L.w + 4, h: L.h + 4 }, L.w * 0.12, null, "#ffe07a", sm ? 2 : 4); pill(ctx, "chạm lá kia", 0, L.h / 2, { size: sm ? 8.4 : 13, bg: "#ffe07a", edge: BRASS, weight: 800 }); }
    if (drag && ui.drag.id !== `card-${z}` && inside({ x: drag.x, y: drag.y }, q)) box(ctx, { x: -L.w / 2 - 2, y: -L.h / 2 - 2, w: L.w + 4, h: L.h + 4 }, L.w * 0.12, null, "#ffe07a", sm ? 2 : 4);
    ctx.restore();
  };
  list.forEach((z, i) => { if (drag?.id !== `card-${z}`) paint(z, i); });
  // the brass bar that ends the rows
  const hx = L.x + s.row * L.px + 2, gx = held(ui, "grip") ? clamp(ui.drag.x - L.grip / 2, L.x + ROW_MIN * L.px - 4, L.x + ROW_MAX * L.px + 8) : glide(ui, "grip", hx, 0, 14).x, hh = L.py * 2.15, hy = L.y - (sm ? 3 : 6);
  if (held(ui, "grip")) ui.at.grip = { x: gx, y: 0 };
  shadow(ctx, sm ? 4 : 10, 2, () => { ctx.fillStyle = gradX(ctx, gx, gx + L.grip, "#f6d98d", "#d9a441", "#8d6222"); rr(ctx, gx, hy, L.grip, hh, L.grip * 0.4); ctx.fill(); });
  if (lit(ui, "grip") || held(ui, "grip")) box(ctx, { x: gx - 1.5, y: hy - 1.5, w: L.grip + 3, h: hh + 3 }, L.grip * 0.45, null, "#fff3cf", 2);
  for (const d of [-1, 0, 1]) line(ctx, "rgba(80,45,10,.7)", sm ? 1.2 : 2, gx + L.grip * 0.32, hy + hh / 2 + d * (sm ? 6 : 10), gx + L.grip * 0.68, hy + hh / 2 + d * (sm ? 6 : 10));
  const tx = gx + L.grip + (sm ? 5 : 12), room = g.sw - tx - (sm ? 2 : 8);
  if (s.row <= (sm ? 8 : 9)) {
    if (p === "won") [2, 3, 4].forEach((c, i) => felt(ctx, `chu kì ${c}`, tx, L.y + L.py * i + L.h / 2, { size: sm ? 10 : 17, color: "#ffe39a", weight: 800, maxW: room }));
    else { felt(ctx, `${s.row} lá`, tx, hy + hh * 0.36, { size: sm ? 13 : 24, weight: 800, color: "#ffe39a", maxW: room }); felt(ctx, "mỗi hàng", tx, hy + hh * 0.36 + (sm ? 14 : 24), { size: sm ? 9.6 : 15, maxW: room }); if (p === "wrap") { nudgeArrow(ctx, tx + 2, hy + hh * 0.62, ui.clock, 1, 0, sm); } else if (p === "ask") felt(ctx, "kéo được", tx, hy + hh * 0.6, { size: sm ? 8.8 : 14, color: "rgba(234,246,234,.75)", maxW: room }); }
  }
  if (!sm) { teaGlass(ctx, 806, 440, ui.clock); if (p !== "won" && gx < L.x + 8.2 * L.px) rules(ctx, gx < L.x + 7.2 * L.px); }
  if (drag) paint(Number(drag.id.slice(5)), list.indexOf(Number(drag.id.slice(5))));
}
/** The rules of the game on a slip of paper. */
function rules(ctx, spare) {
  at(ctx, 784, 246, 0.88, () => {
    shadow(ctx, 9, 3, () => box(ctx, { x: -102, y: -104, w: 204, h: 176 }, 4, "#f3e3bd", "#b79a63"));
    ctx.fillStyle = "rgba(150,110,60,.18)"; poly(ctx, 102, 72, 76, 72, 102, 46);
    txt(ctx, "LUẬT CHƠI", 0, -82, { size: 17, weight: 800, color: WINE, align: "center" }); line(ctx, "rgba(124,33,51,.4)", 1.2, -80, -66, 80, -66);
    ["1. Xếp từ nhẹ đến nặng.", "2. Đủ hàng thì xuống hàng.", "3. Thắng khi mỗi cột chỉ", "có một kiểu tay nắm."].forEach((t, i) => txt(ctx, t, i === 3 ? -72 : -88, -42 + i * 26, { size: 13.6, weight: i > 1 ? 750 : 600, color: INK }));
  }, 0.035);
  if (spare) pencil(ctx, 640, 418);
}
/** Tea in a silver holder, the way it is served on Russian trains. Origin: middle of the bottom. */
function teaGlass(ctx, x, y, t) {
  ctx.fillStyle = "rgba(0,20,10,.35)"; oval(ctx, x + 8, y - 2, 56, 13);
  ctx.fillStyle = grad(ctx, y - 14, y, "#e8edf2", "#8e99a8"); oval(ctx, x, y - 6, 50, 11);
  ctx.fillStyle = grad(ctx, y - 118, y - 12, "rgba(255,255,255,.35)", "#c8641d", "#8d3a0d"); rr(ctx, x - 27, y - 118, 54, 108, 8); ctx.fill();
  ctx.fillStyle = "#e9a04e"; oval(ctx, x, y - 90, 25, 5); ctx.fillStyle = "#f7dc55"; oval(ctx, x + 7, y - 91, 11, 3.4); ctx.strokeStyle = "rgba(255,255,255,.75)"; ctx.lineWidth = 2; rr(ctx, x - 27, y - 118, 54, 108, 8); ctx.stroke();
  ctx.fillStyle = gradX(ctx, x - 32, x + 32, "#dfe6ee", "#98a4b4", "#f3f7fb", "#8793a4"); rr(ctx, x - 31, y - 58, 62, 50, 6); ctx.fill();
  ctx.strokeStyle = "rgba(60,75,95,.55)"; ctx.lineWidth = 1.6; for (let i = 0; i < 5; i++) ring(ctx, x - 22 + i * 11, y - 33, 7, "rgba(60,75,95,.5)", 1.3);
  ctx.lineWidth = 6; ctx.strokeStyle = "#b5c0cd"; ctx.beginPath(); ctx.arc(x + 38, y - 36, 14, -1.3, 1.3); ctx.stroke();
  for (const i of [0, 1, 2]) { const q = (t * 0.25 + i / 3) % 1; ctx.strokeStyle = `rgba(255,255,255,${0.3 * (1 - q)})`; ctx.lineWidth = 4; ctx.beginPath(); const yy = y - 122 - q * 38; ctx.moveTo(x - 10 + i * 10, yy); ctx.quadraticCurveTo(x - 16 + i * 10 + Math.sin(t + i) * 5, yy - 12, x - 9 + i * 10, yy - 24); ctx.stroke(); }
}
function pencil(ctx, x, y) {
  at(ctx, x, y, 1, () => { ctx.fillStyle = "rgba(0,20,10,.3)"; rr(ctx, -52, 6, 108, 8, 4); ctx.fill(); ctx.fillStyle = "#b9303f"; ctx.fillRect(-46, -5, 80, 10); ctx.fillStyle = "#e36a6a"; ctx.fillRect(-46, -5, 80, 3.4); ctx.fillStyle = "#f0cf9b"; poly(ctx, 34, -5, 54, 0, 34, 5); ctx.fillStyle = "#33262a"; poly(ctx, 48, -1.6, 54, 0, 48, 1.6); ctx.fillStyle = BRASS; ctx.fillRect(-54, -5, 8, 10); }, -0.28);
}

// ---------- 2. seats by electrons ----------
const SEAT = g => (g.small ? { x: 17, y: 15, w: 25.6, h: 45, py: 58.5, aisle: 13, r: 48, px: 304, pw: 104, label: 9 } : { x: 58, y: 30, w: 63, h: 82, py: 105, aisle: 36, r: 88, px: 769, pw: 200, label: 15 });
const seatBox = (L, car, chair) => ({ x: L.x + (chair - 1) * (L.w + (L.w > 40 ? 5 : 2)) + (chair > 2 ? L.aisle : 0), y: L.y + (car - 1) * L.py, w: L.w, h: L.h });
const eachSeat = f => { for (let car = 1; car <= 4; car++) for (let chair = 1; chair <= 8; chair++) f(car, chair); };
const seatUnder = (L, c) => { let hit = null; eachSeat((car, chair) => { if (inside(c, seatBox(L, car, chair), 1.5)) hit = { car, chair }; }); return hit; };
const isTaken = (s, car, chair) => [...SEATED, ...tripOf(s).slice(0, s.seated)].some(z => el(z).period === car && el(z).number === chair);
const guestY = g => (g.small ? 108 : 196);
const seatProps = (s, g) => {
  const L = SEAT(g), z = passenger(s), out = [];
  if (z == null) return out;
  out.push({ id: "guest", ...centred(L.px, guestY(g), L.r * 2.1, L.r * 2.1), mode: "carry", drop: c => { const q = seatUnder(L, c); return q && !isTaken(s, q.car, q.chair) ? `sit-${q.car}${q.chair}` : null; } });
  eachSeat((car, chair) => { if (!isTaken(s, car, chair)) out.push({ id: `sit-${car}${chair}`, ...seatBox(L, car, chair), mode: "tap", act: `sit-${car}${chair}` }); });
  return out;
};
function seatScene(ctx, s, g, ui) {
  const L = SEAT(g), sm = g.small, z = passenger(s), over = held(ui, "guest") ? seatUnder(L, ui.drag) : null;
  const end = seatBox(L, 1, 8), wide = end.x + end.w - L.x, roll = ui.pose.depart > 0 && ui.pose.depart < 1 ? Math.sin(ui.clock * 40) * (sm ? 0.6 : 1.4) : 0;
  for (let c = 1; c <= 8; c++) { const b = seatBox(L, 1, c); felt(ctx, `${["I", "II", "III", "IV", "V", "VI", "VII", "VIII"][c - 1]}A`, b.x + b.w / 2, b.y - (sm ? 8 : 16), { size: L.label, weight: 800, color: "#ffe39a", align: "center", maxW: b.w }); }
  for (let car = 1; car <= 4; car++) {
    const b = seatBox(L, car, 1), body = { x: L.x - (sm ? 4 : 9), y: b.y - (sm ? 3 : 7), w: wide + (sm ? 8 : 18), h: L.h + (sm ? 6 : 14) };
    ctx.save(); ctx.translate(0, roll * (car % 2 ? 1 : -1));
    for (const q of [0.12, 0.26, 0.74, 0.88]) { ctx.fillStyle = "#17101a"; oval(ctx, body.x + body.w * q, body.y + body.h + (sm ? 1 : 2), sm ? 3.4 : 7); ring(ctx, body.x + body.w * q, body.y + body.h + (sm ? 1 : 2), sm ? 2 : 4.4, BRASS, sm ? 0.8 : 1.6); }
    shadow(ctx, sm ? 4 : 9, 2, () => box(ctx, body, sm ? 7 : 16, grad(ctx, body.y, body.y + body.h, "#a63b4e", "#6b1c2d"), BRASS, sm ? 1 : 2));
    felt(ctx, String(car), L.x - (sm ? 10.5 : 32), b.y + L.h * 0.42, { size: sm ? 13 : 30, weight: 800, color: "#ffe39a", align: "center" });
    felt(ctx, sm ? "toa" : "toa", L.x - (sm ? 10.5 : 32), b.y + L.h * 0.42 + (sm ? 10 : 22), { size: sm ? 7 : 13, align: "center" });
    const ax = seatBox(L, car, 2).x + L.w + (sm ? 1.5 : 3), aw = L.aisle - (sm ? 1 : 1);
    if (car === 4) { box(ctx, { x: ax, y: b.y, w: aw, h: L.h }, sm ? 2 : 5, "#3f1522"); ctx.save(); ctx.translate(ax + aw / 2, b.y + L.h / 2); ctx.rotate(-Math.PI / 2); txt(ctx, "nhóm B", 0, 0, { size: sm ? 7.6 : 14, weight: 700, color: "#ffd9a0", align: "center" }); ctx.restore(); }
    for (let c = 1; c <= 8; c++) {
      const q = seatBox(L, car, c), id = `sit-${car}${c}`, real = seatExists(car, c), aim = over && over.car === car && over.chair === c && !isTaken(s, car, c);
      if (!real) { box(ctx, q, sm ? 4 : 9, "rgba(40,8,18,.45)"); if (aim) box(ctx, q, sm ? 4 : 9, null, "#ffe07a", 2); continue; }
      box(ctx, q, sm ? 4 : 9, grad(ctx, q.y, q.y + q.h, "#fdf1d3", "#e9cf9c"), aim || lit(ui, id) ? "#ffe07a" : "rgba(80,30,20,.45)", aim ? (sm ? 2.4 : 5) : lit(ui, id) ? 3 : 1);
      if (!isTaken(s, car, c)) { ctx.fillStyle = "rgba(150,100,60,.22)"; rr(ctx, q.x + q.w * 0.2, q.y + q.h * 0.5, q.w * 0.6, q.h * 0.3, 3); ctx.fill(); rr(ctx, q.x + q.w * 0.24, q.y + q.h * 0.2, q.w * 0.52, q.h * 0.34, 3); ctx.fill(); }
      if (s.miss === car * 10 + c && ui.nudge > 0) box(ctx, q, sm ? 4 : 9, "rgba(217,80,40,.45)");
    }
    const guests = [...SEATED, ...tripOf(s).slice(0, s.seated)].filter(k => el(k).period === car);
    for (const k of guests) {
      const q = seatBox(L, car, el(k).number), a = glide(ui, `guest-${k}`, q.x + q.w / 2, q.y + q.h * (sm ? 0.5 : 0.44), 8), r = sm ? 12.4 : 31;
      ctx.save(); ctx.translate(a.x, a.y); shellModel(ctx, k, r, 0, { mini: true }); ctx.restore();
      txt(ctx, shells(k).join(", "), q.x + q.w / 2, q.y + q.h * 0.9, { size: sm ? 6.8 : 10.5, weight: 600, color: SOFT, align: "center", maxW: q.w - 2 });
      txt(ctx, el(k).symbol, q.x + (sm ? 2 : 5), q.y + (sm ? 6 : 11), { size: sm ? 8.8 : 15, weight: 800, color: INK });
    }
    ctx.restore();
  }
  // the ticket of the passenger who is waiting
  const card = { x: L.px - L.pw / 2, y: sm ? 6 : 22, w: L.pw, h: sm ? 206 : 372 };
  shadow(ctx, sm ? 5 : 12, 3, () => box(ctx, card, sm ? 7 : 14, IVORY, "#b79a63"));
  for (let i = 0; i < 9; i++) for (const y of [card.y, card.y + card.h]) { ctx.fillStyle = FELT; oval(ctx, card.x + ((i + 0.5) * card.w) / 9, y, sm ? 1.8 : 3.6); }
  txt(ctx, z ? `Khách ${s.seated + 1} / 5` : "Đủ khách", L.px, card.y + (sm ? 14 : 28), { size: sm ? 11 : 19, weight: 800, color: WINE, align: "center" });
  if (!z) at(ctx, L.px, guestY(g), sm ? 0.52 : 1, () => signal(ctx, ui.clock));
  else {
    const a = place(ui, "guest", L.px, guestY(g), 10), k = a.up > 0.5 ? (sm ? 0.62 : 0.72) : 1;
    for (const [i, t] of [["mấy vòng electron?"], ["vòng ngoài có mấy?"]].entries()) txt(ctx, t, L.px, card.y + card.h - (sm ? 26 : 50) + i * (sm ? 12 : 22), { size: sm ? 9 : 14.5, weight: 650, color: SOFT, align: "center", maxW: card.w - 8 });
    if (a.up > 0.5 && over) pill(ctx, `toa ${over.car}, ghế ${["I", "II", "III", "IV", "V", "VI", "VII", "VIII"][over.chair - 1]}A`, a.x, a.y - (sm ? 40 : 82), { size: sm ? 10 : 17, bg: "#ffe9b8", edge: BRASS, lo: 2, hi: g.sw - 2 });
    ctx.save(); ctx.translate(a.x, a.y); ctx.scale(k, k);
    if (a.up > 0.5) { ctx.fillStyle = "rgba(255,250,235,.82)"; oval(ctx, 0, 0, L.r); }
    shellModel(ctx, z, L.r, ui.clock); ctx.restore();
    if (!s.seated && !ui.drag) nudgeArrow(ctx, L.px + (sm ? 13 : 28), guestY(g) + L.r + (sm ? 6 : 14), ui.clock, -1, 0, sm);
  }
}

/** The guard's lantern shows green: off we go. */
function signal(ctx, t) {
  ctx.strokeStyle = "#4b3a35"; ctx.lineWidth = 7; ctx.beginPath(); ctx.arc(0, -62, 26, Math.PI, 0); ctx.stroke();
  ctx.fillStyle = "#33303f"; rr(ctx, -44, -62, 88, 18, 6); ctx.fill(); rr(ctx, -50, 58, 100, 20, 6); ctx.fill(); ctx.fillStyle = "#4a4558"; rr(ctx, -40, -46, 80, 106, 8); ctx.fill();
  const k = 0.75 + Math.sin(t * 5) * 0.25; ctx.fillStyle = `rgba(90,230,130,${0.35 * k})`; oval(ctx, 0, 6, 70); ctx.fillStyle = glow(ctx, 0, 6, 32, "#eaffef", "#1f9d55"); oval(ctx, 0, 6, 32); ring(ctx, 0, 6, 32, BRASS, 5);
  txt(ctx, "Tàu chạy!", 0, 112, { size: 24, weight: 800, color: GOOD, align: "center" });
}

// ---------- 3. lamp, hammer and the border ----------
const LAMP = g => (g.small ? { x: 13, y: 14, w: 30.4, h: 38, py: 58.5, gap: 13, rail: 18, bx: 306, by: 238, bk: 0.5 } : { x: 38, y: 26, w: 78, h: 74, py: 106, gap: 26, rail: 30, bx: 752, by: 424, bk: 1 });
const lampCell = (L, r, c) => ({ x: L.x + c * L.w + (c ? L.gap : 0), y: L.y + r * L.py, w: L.w, h: L.h });
const borderX = (L, q) => L.x + L.w * q + (q > 1 ? L.gap : q === 1 ? L.gap * 0.84 : 0); // q whole samples on the left
const lampProps = (s, g) => {
  const L = LAMP(g), out = [], p = phase(s);
  if (p === "won" || p === "ask2") return out;
  LAMP_ROWS.forEach((row, r) => out.push({ id: `rail-${row}`, x: borderX(L, s[`l${row}`]) - (g.small ? 17 : 30), y: L.y + r * L.py + L.h - 1, w: g.small ? 34 : 60, h: L.rail + 2, mode: "slide", key: `l${row}`, slide: c => { if (s.g1 === "none") return false; let best = 0; for (let q = 1; q <= 7; q++) if (Math.abs(borderX(L, q) - c.x) < Math.abs(borderX(L, best) - c.x)) best = q; if (best !== s[`l${row}`]) { s[`l${row}`] = best; s.checked = false; } return true; } }));
  SAMPLES.forEach((z, i) => out.push({ id: `sample-${z}`, ...lampCell(L, Math.floor(i / 7), i % 7), mode: "carry", act: `test-${z}`, drop: c => (c.x > L.x + L.w * 7 + L.gap + (g.small ? 2 : 6) ? `test-${z}` : null) }));
  return out;
};
const LUMP = { C: ["#6d6b74", "#25232b"], S: ["#fff08a", "#d8b212"], P: ["#c4574a", "#7c241d"], I: ["#7d6aa0", "#2f2247"], Se: ["#9aa0a8", "#565c66"], B: ["#8a6a58", "#40291d"], Si: ["#9aa9c0", "#4a5871"], Ge: ["#c9cfd8", "#808a99"], As: ["#a9adb2", "#5e6469"], Sb: ["#d7dde4", "#8e98a5"], Te: ["#c4c0bb", "#7d7770"], Ga: ["#e3ebf3", "#9fb0c2"], Al: ["#eef3f8", "#a9b6c4"], Sn: ["#e8e6df", "#a8a698"], In: ["#e1e6ee", "#97a3b4"] };
const TUBE = { Cl: "rgba(190,215,60,.75)", F: "rgba(240,235,150,.7)", Br: "rgba(165,55,20,.9)", Ne: "rgba(255,120,80,.35)", Ar: "rgba(170,140,255,.35)", Kr: "rgba(200,230,255,.4)", Xe: "rgba(140,190,255,.4)", N: "rgba(220,235,250,.35)", O: "rgba(200,225,255,.45)" };
/** A sample: lump, shiny bar or sealed tube. About 40 wide, origin in the middle. `hit` 0 … 1: after the hammer. */
function sample(ctx, z, hit = 0) {
  const e = el(z), q = sampleOf(z);
  if (!q.hammer) {
    ctx.fillStyle = "rgba(255,255,255,.7)"; rr(ctx, -11, -17, 22, 34, 9); ctx.fill();
    ctx.fillStyle = TUBE[e.symbol] ?? "rgba(220,235,250,.4)"; if (q.form === "lỏng") { rr(ctx, -9, 0, 18, 15, 7); ctx.fill(); ctx.fillStyle = "rgba(200,110,50,.4)"; rr(ctx, -9, -15, 18, 16, 7); ctx.fill(); } else { rr(ctx, -9, -15, 18, 30, 7); ctx.fill(); }
    ctx.strokeStyle = "rgba(80,100,125,.8)"; ctx.lineWidth = 1.4; rr(ctx, -11, -17, 22, 34, 9); ctx.stroke(); line(ctx, "rgba(255,255,255,.9)", 2, -6, -9, -6, 8); ctx.fillStyle = "#8a6a45"; rr(ctx, -6, -21, 12, 6, 2); ctx.fill();
    return;
  }
  const [a, b] = LUMP[e.symbol] ?? ["#e6ecf3", "#8c9aab"];
  if (q.hammer === "flat") {
    const w = 17 + hit * 13, h = 10 - hit * 6.5;
    ctx.fillStyle = "rgba(20,20,30,.25)"; oval(ctx, 1, 11, w + 2, 4);
    ctx.fillStyle = gradX(ctx, -w, w, b, a, "#fff", a, b); rr(ctx, -w, 10 - h * 2, w * 2, h * 2, Math.min(5, h)); ctx.fill(); ctx.strokeStyle = "rgba(40,50,65,.6)"; ctx.lineWidth = 1.1; ctx.stroke();
  } else {
    ctx.fillStyle = "rgba(20,20,30,.25)"; oval(ctx, 1, 11, 18 + hit * 9, 4);
    const bits = [[-6, 0, 11], [7, 2, 10], [0, -7, 9], [-13, 6, 6], [13, 7, 6], [2, 7, 8]];
    bits.forEach(([x, y, r], i) => { const o = hit * (0.7 + rnd(i, 9)); ctx.save(); ctx.translate(x * (1 + o * 1.1), y + (10 - y - r * 0.4) * hit * 0.8); ctx.rotate(rnd(i, 4) * 3 + hit * 2); const k = r * (1 - hit * 0.35); ctx.fillStyle = grad(ctx, -k, k, a, b); poly(ctx, -k, -k * 0.2, -k * 0.3, -k * 0.9, k * 0.8, -k * 0.6, k, k * 0.3, k * 0.1, k * 0.85, -k * 0.8, k * 0.6); ctx.strokeStyle = "rgba(20,15,25,.45)"; ctx.lineWidth = 0.9; ctx.stroke(); ctx.restore(); });
  }
}
function bulb(ctx, power, r) { // origin in the middle of the glass
  if (power > 0) { ctx.fillStyle = `rgba(255,225,110,${0.2 + power * 0.18})`; oval(ctx, 0, 0, r * (1.4 + power * 0.7)); if (power > 1) for (let i = 0; i < 8; i++) { const a = (i / 8) * TAU; line(ctx, "rgba(255,232,140,.8)", r * 0.13, Math.cos(a) * r * 1.4, Math.sin(a) * r * 1.4, Math.cos(a) * r * 1.85, Math.sin(a) * r * 1.85); } }
  ctx.fillStyle = power > 1 ? "#ffe777" : power > 0 ? "#e6bb62" : "#8f98a5"; oval(ctx, 0, 0, r); ring(ctx, 0, 0, r, "rgba(50,40,50,.7)", r * 0.1);
  line(ctx, power > 0 ? "#fff" : "#4b5260", r * 0.13, -r * 0.4, r * 0.5, -r * 0.2, -r * 0.2, 0, r * 0.2, r * 0.2, -r * 0.2, r * 0.4, r * 0.5);
  ctx.fillStyle = "#6c5a44"; rr(ctx, -r * 0.5, r * 0.85, r, r * 0.7, r * 0.15); ctx.fill();
}
/** The two results stamped on a tried cell. */
function stamps(ctx, z, x, y, k) {
  const q = sampleOf(z);
  at(ctx, x, y, k, () => bulb(ctx, q.light, 8));
  at(ctx, x + 25 * k, y + 2 * k, k, () => { if (!q.hammer) { txt(ctx, q.form === "lỏng" ? "lỏng" : "khí", 0, 0, { size: 11, weight: 800, color: "#4d6078", align: "center" }); return; } if (q.hammer === "flat") { ctx.fillStyle = "#5f7286"; rr(ctx, -10, 1, 20, 5, 2); ctx.fill(); line(ctx, "#5f7286", 2, 0, -8, 0, -2); poly(ctx, -4, -3, 4, -3, 0, 0); } else { ctx.fillStyle = "#a63c12"; for (const [a, b, r] of [[-7, 3, 3.6], [0, -3, 4], [7, 3, 3.6], [0, 5, 2.4]]) poly(ctx, a - r, b, a, b - r, a + r, b + r * 0.4, a, b + r); } });
}
function lampScene(ctx, s, g, ui) {
  const L = LAMP(g), sm = g.small, p = phase(s), over = p === "won" || p === "ask2", shareOn = smooth(clamp(ui.pose.share, 0, 1));
  if (p === "won" && shareOn > 0.02) return shareScene(ctx, s, g, ui, shareOn);
  const right = L.x + L.gap + L.w * 7, bad = s.checked ? misplaced(s) : [];
  shadow(ctx, sm ? 5 : 12, 3, () => box(ctx, { x: L.x - (sm ? 11 : 34), y: L.y - (sm ? 12 : 22), w: right - L.x + (sm ? 14 : 42), h: L.py * 4 + (sm ? 13 : 24) }, sm ? 6 : 12, grad(ctx, 0, L.py * 4, "#8d5a34", "#5d3519"), "#3d2010", sm ? 1 : 2));
  LAMP_COLS.forEach((c, i) => { const b = lampCell(L, 0, i); felt(ctx, ["IA", "IIIA", "IVA", "VA", "VIA", "VIIA", "VIIIA"][i], b.x + b.w / 2, b.y - (sm ? 6.5 : 11), { size: sm ? 8 : 13.5, weight: 800, color: "#ffe39a", align: "center" }); });
  SAMPLES.forEach((z, i) => {
    const r = Math.floor(i / 7), c = i % 7, b = lampCell(L, r, c), e = el(z), id = `sample-${z}`, tried = has(s.tested, z) && !(ui.bench?.z === z && ui.bench.t < 1), away = held(ui, id);
    if (!c) felt(ctx, String(LAMP_ROWS[r]), L.x - (sm ? 6 : 18), b.y + b.h / 2, { size: sm ? 10 : 19, weight: 800, color: "#ffe39a", align: "center" });
    const known = over || tried, tone = over && e.category !== "metalloid" ? CLS[e.category][0] : over ? "#c9d99a" : "#fbf1da";
    const q = { x: b.x + 1, y: b.y, w: b.w - 2, h: b.h };
    box(ctx, q, sm ? 4 : 8, over ? tone : grad(ctx, b.y, b.y + b.h, "#fffaf0", "#ecd9b2"), lit(ui, id) ? "#ffe07a" : bad.includes(z) && known ? "#d9402d" : "rgba(60,30,15,.6)", lit(ui, id) ? 3 : bad.includes(z) && known ? (sm ? 2 : 3.4) : 1);
    if (!away) at(ctx, b.x + b.w * (sm ? 0.5 : 0.68), b.y + b.h * (sm ? 0.68 : known ? 0.42 : 0.56), sm ? 0.5 : known ? 0.62 : 0.94, () => sample(ctx, z, known && sampleOf(z).hammer ? 1 : 0));
    if (known && sm) at(ctx, b.x + b.w - 7, b.y + 8.5, 0.38, () => bulb(ctx, sampleOf(z).light, 9)); else if (known) stamps(ctx, z, b.x + 19, b.y + 56, 0.92);
    txt(ctx, e.symbol, b.x + (sm ? 3 : 8), b.y + (sm ? 8 : 15), { size: sm ? 10.2 : 18, weight: 800, color: INK });
    if (over && !sm) txt(ctx, CLASS_TAG[e.category], b.x + b.w - 8, b.y + b.h - 12, { size: 12.5, weight: 800, color: "#3b2a2a", align: "right" });
  });
  // the gap between IA and IIIA
  ctx.save(); ctx.translate(L.x + L.w + L.gap * 0.32, L.y + L.py * 2 - L.rail / 2); ctx.rotate(-Math.PI / 2); felt(ctx, s.g1 === "none" ? "IIA, nhóm B: ở tủ khác" : "IIA, nhóm B: kim loại", 0, 0, { size: sm ? 8.8 : 14, color: "#ffd9a0", align: "center", maxW: L.py * 4 }); ctx.restore();
  // rails, knobs and the border itself
  const xs = LAMP_ROWS.map((row, i) => { const want = s[`l${row}`]; ui.pose.border[i] += (want - ui.pose.border[i]) * (1 - Math.exp(-16 * (ui.dt ?? 0))); if (Math.abs(want - ui.pose.border[i]) < 0.004) ui.pose.border[i] = want; const a = borderX(L, Math.floor(ui.pose.border[i])), b = borderX(L, Math.ceil(ui.pose.border[i])); return mix(a, b, ui.pose.border[i] % 1); });
  if (s.g1 !== "none") {
    ctx.save(); ctx.shadowColor = "rgba(255,210,90,.8)"; ctx.shadowBlur = sm ? 5 : 11; ctx.strokeStyle = over ? "#7dffa6" : "#ffd45e"; ctx.lineWidth = sm ? 3 : 6; ctx.lineJoin = ctx.lineCap = "round"; ctx.beginPath(); ctx.moveTo(xs[0], L.y - (sm ? 2 : 3));
    xs.forEach((x, i) => { const y0 = L.y + i * L.py, y1 = y0 + L.py - L.rail / 2; ctx.lineTo(x, y0); ctx.lineTo(x, i < 3 ? y1 : y0 + L.h + L.rail / 2); if (i < 3) ctx.lineTo(xs[i + 1], y1); }); ctx.stroke(); ctx.restore();
  }
  if (!over) LAMP_ROWS.forEach((row, i) => {
    const y = L.y + i * L.py + L.h + L.rail / 2, id = `rail-${row}`, on = lit(ui, id) || held(ui, id), k = sm ? 0.62 : 1;
    ctx.fillStyle = "rgba(35,15,5,.4)"; rr(ctx, L.x, y - 2.5 * k, right - L.x, 5 * k, 2.5 * k); ctx.fill();
    ctx.globalAlpha = s.g1 === "none" ? 0.5 : 1;
    at(ctx, xs[i], y, k * (on ? 1.12 : 1), () => { shadow(ctx, 5, 2, () => { ctx.fillStyle = grad(ctx, -11, 11, "#ffe9a8", "#d9a441", "#a06d1f"); rr(ctx, -22, -11, 44, 22, 11); ctx.fill(); }); ctx.strokeStyle = on ? "#fff" : "#6f4712"; ctx.lineWidth = 1.6; ctx.stroke(); ctx.fillStyle = "#5a3509"; poly(ctx, -8, -5, -15, 0, -8, 5); poly(ctx, 8, -5, 15, 0, 8, 5); });
    ctx.globalAlpha = 1;
  });
  // the bench: battery, lamp, anvil and hammer
  const B = ui.bench, t = B ? B.t : 0, z = B?.z, q = z && sampleOf(z), touch = B ? clamp(t * 4, 0, 1) : 0, light = B && t > 0.28 ? q.light : 0, swing = B && q.hammer ? clamp((t - 0.55) * 6, 0, 1) - clamp((t - 0.8) * 5, 0, 1) * 0.55 : 0, struck = B && q.hammer && t > 0.7 ? 1 : 0;
  at(ctx, L.bx, L.by, L.bk, () => {
    shadow(ctx, 10, 3, () => box(ctx, { x: -100, y: -394, w: 204, h: 402 }, 14, "#efe2c6", "#8a6a45", 2));
    line(ctx, "#b9303f", 4, -62, -262, -62, -318, -22, -318); line(ctx, "#24365f", 4, 62, -262, 62, -318, 22, -318);
    at(ctx, 0, -322, 1, () => bulb(ctx, light, 21));
    ctx.fillStyle = "#3a4355"; rr(ctx, -88, -262, 52, 34, 5); ctx.fill(); ctx.fillStyle = BRASS; rr(ctx, -88, -262, 16, 34, [5, 0, 0, 5]); ctx.fill(); txt(ctx, "pin", -53, -244, { size: 14, weight: 700, color: "#fff", align: "center" });
    const py = mix(-176, -146, smooth(touch));
    line(ctx, "#24365f", 4, 62, -262, 74, -206, 40, py - 8); line(ctx, "#b9303f", 4, -62, -228, -74, -200, -40, py - 8);
    if (B) at(ctx, 0, -138, 1.7, () => sample(ctx, z, struck));
    else { ctx.setLineDash([5, 5]); box(ctx, { x: -34, y: -166, w: 68, h: 44 }, 8, null, "rgba(90,60,40,.5)", 1.6); ctx.setLineDash([]); txt(ctx, "thả vào đây", 0, -144, { size: 12, weight: 650, color: SOFT, align: "center" }); }
    ctx.fillStyle = "#d9a441"; for (const d of [-1, 1]) poly(ctx, d * 44, py - 12, d * 36, py - 12, d * 25, py + 14, d * 29, py + 16);
    ctx.fillStyle = grad(ctx, -118, -50, "#6b7484", "#3b4251"); poly(ctx, -66, -118, 66, -118, 50, -96, 26, -92, 34, -56, -34, -56, -26, -92, -50, -96);
    ctx.save(); ctx.translate(92, -112); ctx.rotate(mix(1.25, -0.02, swing)); ctx.fillStyle = "#a8713f"; rr(ctx, -88, -8, 88, 9, 4); ctx.fill(); ctx.fillStyle = grad(ctx, -24, 16, "#9aa5b5", "#566072"); rr(ctx, -106, -26, 28, 44, 4); ctx.fill(); ctx.restore();
    const done = B && t >= 0.95, one = B ? (done || t > 0.35 ? lightWord(z) : "đang thử…") : "đèn: dẫn điện?", two = B ? (done ? hammerWord(z) : "…") : "búa: dẻo hay giòn?";
    txt(ctx, one, 2, -34, { size: 15.5, weight: 700, color: INK, align: "center", maxW: 192 }); txt(ctx, two, 2, -12, { size: 15.5, weight: 700, color: INK, align: "center", maxW: 192 });
    txt(ctx, B ? `BÀN THỬ: ${el(z).symbol}` : "BÀN THỬ", 2, -374, { size: 17, weight: 800, color: WINE, align: "center" });
  });
  const d = ui.drag?.moved && ui.drag.id.startsWith("sample-") ? ui.drag : null;
  if (d) at(ctx, d.x + d.ox, d.y + d.oy - (sm ? 6 : 4), sm ? 0.8 : 1.4, () => sample(ctx, Number(d.id.slice(7)), 0));
}
/** All 118 at a glance: how many are metals. */
function shareScene(ctx, s, g, ui, on) {
  const sm = g.small, c = sm ? 18.6 : 45, x0 = (g.sw - c * 18) / 2, y0 = sm ? 36 : 14;
  TABLE.forEach(e => { const r = cellSpot(e, c, x0, y0, sm ? 5 : 12), k = clamp(on * 1.9 - (e.column || 9) * 0.05, 0, 1); if (k <= 0) return; at(ctx, r.x + c / 2, r.y + c / 2, k, () => tile(ctx, e, c, { tag: true })); });
  const free = { x: x0 + c * 2.4, y: y0, w: c * 9.2, h: c * 2.7 };
  box(ctx, free, sm ? 6 : 14, IVORY, BRASS, sm ? 1.2 : 2);
  const list = ["metal", "metalloid", "nonmetal", "noble", "unknown"].map(k => [k, TABLE.filter(e => e.category === k).length]);
  list.forEach(([k, n], i) => { const cx = free.x + (free.w * (i + 0.5)) / 5; at(ctx, cx, free.y + free.h * 0.27, sm ? 0.5 : 1, () => { ctx.fillStyle = CLS[k][1]; oval(ctx, 0, 0, 17); ctx.fillStyle = CLS[k][0]; oval(ctx, 0, 0, 15.5); weave(ctx, k, 0, 0, 15.5); txt(ctx, CLASS_TAG[k], 0, 1, { size: 13, weight: 800, color: CLS[k][2], align: "center" }); }); txt(ctx, String(n), cx, free.y + free.h * 0.61, { size: sm ? 13 : 26, weight: 800, align: "center" }); txt(ctx, CATEGORIES[k], cx, free.y + free.h * 0.85, { size: sm ? 7.6 : 14, weight: 650, color: SOFT, align: "center", maxW: free.w / 5 - 2 }); });
}

// ---------- 4. the empty place ----------
const GAP = g => (g.small ? { x: 5, y: 13, w: 33, h: 72, px: 36, py: 78, sheet: { x: 224, y: 2, w: 133, h: 244 }, ruler: [236, 108], mass: 35, dens: 86, hands: [142, 9], step: 38, hand: [290, 116] } : { x: 24, y: 24, w: 78, h: 132, px: 86, py: 141, sheet: { x: 556, y: 14, w: 306, h: 428 }, ruler: [584, 250], mass: 92, dens: 196, hands: [290, 17], step: 84, hand: [709, 220] });
const gapCell = (L, r, c) => ({ x: L.x + c * L.px, y: L.y + r * L.py, w: L.w, h: L.h });
const holeCell = (s, L) => gapCell(L, 1, s.hole === "Ga" ? 1 : 2);
const rulerX = (L, lim, v) => L.ruler[0] + (L.ruler[1] * (v - lim.min)) / (lim.max - lim.min);
const gapProps = (s, g) => {
  const L = GAP(g), p = phase(s), out = [];
  if (p === "place") {
    const w = L.w * 1.35, h = L.h * 1.35;
    out.push({ id: "place-as", ...centred(L.hand[0], L.hand[1], w, h), mode: "carry", drop: c => { const i = [1, 2, 3].find(q => inside(c, gapCell(L, 1, q), g.small ? 2 : 5)); return i ? `say-${["al", "si", "p"][i - 1]}` : null; } });
    ["al", "si", "p"].forEach((v, i) => out.push({ id: `spot-${v}`, ...gapCell(L, 1, i + 1), mode: "tap", act: `say-${v}` }));
  }
  if (p === "predict") {
    const [x, w] = L.ruler, th = g.small ? 26 : 46;
    const drag = (key, lim, digits) => c => { s[key] = clamp(Math.round((lim.min + ((c.x - x) / w) * (lim.max - lim.min)) * 10 ** digits) / 10 ** digits, lim.min, lim.max); return true; };
    out.push({ id: "mass", x: x - 14, y: L.mass - th / 2, w: w + 28, h: th, mode: "slide", key: "mass", slide: drag("mass", GAP_MASS, 0) }, { id: "dens", x: x - 14, y: L.dens - th / 2, w: w + 28, h: th, mode: "slide", key: "dens", slide: drag("dens", GAP_DENS, 1) });
    [2, 3, 4].forEach((n, i) => out.push({ id: `hands-${n}`, ...centred(L.sheet.x + L.sheet.w / 2 + (i - 1) * L.step, L.hands[0], L.step * 0.94, L.hands[1] * 4), mode: "tap", act: `hands-${n}` }));
    out.push({ id: "drawer", ...holeCell(s, L), mode: "pull", act: "open" });
  }
  return out;
};
function gapScene(ctx, s, g, ui) {
  const L = GAP(g), sm = g.small, p = phase(s), placed = p !== "place", H = holeOf(s), open = easeOut(ui.pose.open);
  ["II", "III", "IV", "V", "VI", "VII"].forEach((t, c) => felt(ctx, t, L.x + c * L.px + L.w / 2, L.y - (sm ? 6.5 : 12), { size: sm ? 8.6 : 14, weight: 800, color: "#ffe39a", align: "center" }));
  const near = (r, c) => s.opened || !placed ? false : [H.up, H.down, 30, 33].includes(GAP_ROWS[r][c]);
  GAP_ROWS.forEach((row, r) => row.forEach((z, c) => {
    const q = gapCell(L, r, c), hole = z === 31 || z === 32;
    if (z === H.z && placed) return;
    if (hole || (r === 1 && c > 2 && !placed)) {
      ctx.setLineDash(sm ? [3, 3] : [6, 5]); const over = held(ui, "place-as") && inside(ui.drag, q); box(ctx, q, q.w * 0.1, over ? "rgba(255,224,122,.25)" : "rgba(0,30,20,.28)", over || lit(ui, `spot-${["al", "si", "p"][c - 1]}`) ? "#ffe07a" : "rgba(255,240,200,.45)", over ? 3 : 1.3); ctx.setLineDash([]);
      if (hole || c === 3) felt(ctx, "?", q.x + q.w / 2, q.y + q.h / 2, { size: sm ? 17 : 38, color: "rgba(255,240,200,.55)", align: "center", weight: 800 });
      return;
    }
    const d = DENSITY[el(z).symbol];
    if (near(r, c)) box(ctx, { x: q.x - (sm ? 1.6 : 4), y: q.y - (sm ? 1.6 : 4), w: q.w + (sm ? 3.2 : 8), h: q.h + (sm ? 3.2 : 8) }, q.w * 0.14, null, "#ffe07a", sm ? 1.6 : 3);
    const a = z === 33 ? glide(ui, "place-as", q.x, q.y, 11) : q;
    card(ctx, g, z, a.x, a.y, q.w, q.h, { no: null, extra: d ? num(d) : "" });
  }));
  if (placed) { // a drawer front where the card is missing
    const q = holeCell(s, L), pulled = ui.drag?.id === "drawer" ? clamp(ui.drag.y - ui.drag.sy, 0, q.h * 0.3) : 0, on = lit(ui, "drawer") || pulled > 0, ready = gapFilled(s);
    if (open > 0) { box(ctx, q, q.w * 0.1, "#2b1710"); ctx.save(); ctx.globalAlpha = clamp(open * 1.6 - 0.5, 0, 1); if (open > 0.98) { ctx.save(); ctx.shadowColor = "#ffe07a"; ctx.shadowBlur = sm ? 10 : 24; box(ctx, q, q.w * 0.1, "#fff"); ctx.restore(); } card(ctx, g, H.z, q.x, q.y, q.w, q.h, { no: null, extra: num(H.real.dens) }); ctx.restore(); }
    if (open < 1) { ctx.save(); ctx.globalAlpha = 1 - open; ctx.translate(0, pulled + open * q.h * 0.75 + (ready && !ui.drag ? Math.max(0, Math.sin(ui.clock * 3.4)) * (sm ? 2 : 4) : 0)); shadow(ctx, sm ? 4 : 9, 3, () => box(ctx, q, q.w * 0.1, grad(ctx, q.y, q.y + q.h, "#a8713f", "#74451f"), on ? "#ffe07a" : "#3f2411", on ? 3 : 1.4)); box(ctx, { x: q.x + q.w * 0.1, y: q.y + q.w * 0.1, w: q.w * 0.8, h: q.h - q.w * 0.2 }, 3, null, "rgba(50,25,8,.5)"); txt(ctx, "?", q.x + q.w / 2, q.y + q.h * 0.34, { size: sm ? 19 : 44, weight: 800, color: "#ffe9b8", align: "center" }); ctx.strokeStyle = ready ? "#ffe07a" : BRASS; ctx.lineWidth = sm ? 2.6 : 6; ctx.beginPath(); ctx.arc(q.x + q.w / 2, q.y + q.h * 0.66, q.w * 0.2, 0.1, Math.PI - 0.1); ctx.stroke(); ctx.restore(); }
  }
  // the slip on the right
  const S = L.sheet, cx = S.x + S.w / 2;
  shadow(ctx, sm ? 5 : 12, 3, () => box(ctx, S, sm ? 6 : 12, PAPER, "#b79a63"));
  if (!placed) {
    txt(ctx, "Lá đang cầm", cx, S.y + (sm ? 20 : 40), { size: sm ? 11.5 : 20, weight: 800, color: WINE, align: "center" });
    const w = L.w * 1.35, h = L.h * 1.35, a = place(ui, "place-as", L.hand[0] - w / 2, L.hand[1] - h / 2, 10), k = a.up > 0.5 ? 0.76 : 1;
    ctx.save(); ctx.translate(a.x + w / 2, a.y + h / 2); ctx.scale(k, k); if (a.up > 0.5) ctx.rotate(-0.05); sheet(ctx, "as-big", -w / 2, -h / 2, w, h, g.k, q => paintCard(q, 33, w, h, null, ""), sm ? 5 : 11); ctx.restore();
    block(ctx, "Chất giòn, tạo khí AsH₃. Kéo vào một trong ba ô có dấu hỏi.", S.x + 10, S.y + S.h - (sm ? 66 : 104), S.w - 20, sm ? 56 : 84, { size: sm ? 10.5 : 16.5, color: SOFT, align: "center" });
    if (!ui.drag) nudgeArrow(ctx, S.x + (sm ? 12 : 26), L.hand[1], ui.clock, -1, 0, sm);
    return;
  }
  const f = sm ? 9.4 : 15.5, hit = gapHits(s), seen = s.opened && open > 0.6;
  const ruler = (key, lim, y, name, unit, digits, pins) => {
    const v = s[key], set = v > lim.min, [x0, w] = L.ruler;
    txt(ctx, name, S.x + (sm ? 7 : 20), y - (sm ? 22 : 40), { size: f, weight: 650, color: key === "dens" ? DENS : SOFT, maxW: S.w * 0.62 });
    txt(ctx, set ? `${num(v, digits)}${unit}` : "?", S.x + S.w - (sm ? 7 : 20), y - (sm ? 22 : 40), { size: f * 1.12, weight: 800, color: seen ? (hit[key] ? GOOD : WARN) : WINE, align: "right" });
    line(ctx, "#c9ab72", sm ? 3 : 6, x0, y, x0 + w, y);
    pins.forEach(([z, val, up]) => { const x = rulerX(L, lim, val); line(ctx, "#6d5a3c", sm ? 1 : 2, x, y, x, y + (up ? -1 : 1) * (sm ? 6 : 11)); const side = key === "mass" && !up ? (z === 30 ? -1 : 1) : 0; txt(ctx, el(z).symbol, x - side * (sm ? 2.5 : 5), y + (up ? -1 : 1) * (sm ? 11 : 20), { size: sm ? 8 : 13, weight: 750, color: INK, align: ["right", "center", "left"][side + 1] }); });
    if (seen) for (const [val, tag, color] of [[H.said[key], "M", "#24508f"], [H.real[key], "★", GOOD]]) { const x = rulerX(L, lim, val); line(ctx, color, sm ? 1.6 : 3, x, y - (sm ? 5 : 9), x, y + (sm ? 5 : 9)); }
    const x = rulerX(L, lim, v), on = lit(ui, key) || ui.drag?.id === key, r = (sm ? 6.5 : 12) * (on ? 1.15 : 1);
    if (!seen) { shadow(ctx, 4, 2, () => { ctx.fillStyle = set ? glow(ctx, x, y, r, "#e2677c", WINE) : glow(ctx, x, y, r, "#ffe9a8", BRASS); oval(ctx, x, y, r); }); ring(ctx, x, y, r, "#fff", sm ? 1 : 2); if (!set && p === "predict") txt(ctx, "kéo", x + r + (sm ? 2 : 4), y + (sm ? 8 : 15), { size: sm ? 7.6 : 13, weight: 700, color: BRASS2 }); }
    else { ctx.fillStyle = WINE; poly(ctx, x, y - (sm ? 5 : 9), x - (sm ? 4 : 7), y - (sm ? 12 : 22), x + (sm ? 4 : 7), y - (sm ? 12 : 22)); }
  };
  ruler("mass", GAP_MASS, L.mass, "Khối lượng nguyên tử", "", 0, seen ? [] : [[H.up, el(H.up).mass, 1], [H.down, el(H.down).mass, 1], [30, el(30).mass, 0], [33, el(33).mass, 0]]);
  ruler("dens", GAP_DENS, L.dens, "Khối lượng riêng", "", 1, seen ? [] : [[H.up, DENSITY[el(H.up).symbol], 1], [H.down, DENSITY[el(H.down).symbol] + 0.001, 1], [30, DENSITY.Zn, 0], [33, DENSITY.As, 0]]);
  txt(ctx, "Giữ được mấy H?", S.x + (sm ? 7 : 20), L.hands[0] - (sm ? 22 : 46), { size: f, weight: 650, color: SOFT });
  [2, 3, 4].forEach((n, i) => {
    const x = cx + (i - 1) * L.step, y = L.hands[0], on = s.arms === n, r = L.hands[1];
    box(ctx, centred(x, y, L.step * 0.88, r * 3.7), sm ? 5 : 10, on ? "#f7dfe0" : "#f7ecd2", on ? WINE : lit(ui, `hands-${n}`) ? BRASS : "rgba(141,98,34,.4)", on ? (sm ? 1.8 : 3) : 1.2);
    for (const d of ANGLES[n]) { const a = (d * Math.PI) / 180, X = Math.cos(a) * r * 1.35, Y = Math.sin(a) * r * 1.35; line(ctx, "#7b5b46", r * 0.18, x + X * 0.5, y + Y * 0.5, x + X, y + Y); ctx.fillStyle = "#fff"; oval(ctx, x + X, y + Y, r * 0.36); ring(ctx, x + X, y + Y, r * 0.36, "#7b5b46", 0.8); }
    ctx.fillStyle = seen && n === H.real.arms ? GOOD : on ? WINE : "#b9a688"; oval(ctx, x, y, r * 0.72); txt(ctx, String(n), x, y + 0.5, { size: r * 0.95, weight: 800, color: "#fff", align: "center" });
  });
  const y = L.hands[0] + L.hands[1] * 2.4 + (sm ? 3 : 8), rows = seen
    ? [["M", `Mendeleev 1871: ${num(H.said.mass)}; ${num(H.said.dens)}; ${H.said.oxide}`, "#24508f"], ["★", `Đo được: ${num(H.real.mass)}; ${num(H.real.dens)}; ${H.real.oxide}`, GOOD], ["▼", `Em: ${num(s.mass)}; ${num(s.dens)}; ${s.arms} tay`, WINE]]
    : [["", "Trên lá bài: số trên cùng là", SOFT], ["", "khối lượng nguyên tử, số xanh", SOFT], ["", "là khối lượng riêng (g/cm³).", DENS]];
  rows.forEach(([, t, color], i) => txt(ctx, t, cx, y + (i + 0.6) * (sm ? 14.5 : 25), { size: sm ? 8.9 : 15.5, weight: seen ? 700 : 600, color, align: "center", maxW: S.w - (sm ? 8 : 26) }));
  if (seen) txt(ctx, H.look, cx, y + 3.55 * (sm ? 14.5 : 25), { size: sm ? 8.4 : 14, weight: 550, color: SOFT, align: "center", maxW: S.w - (sm ? 8 : 26) });
}

// ---------- 5. who is bigger ----------
const SIZE = g => (g.small ? { x: 8, y: 12, w: 43, h: 21, dome: [70, 161, 65], k: 0.26, shelf: { x: 146, y: 82, w: 210, h: 164 }, sk: 0.066, rows: [28, 104], slot: 0.082 } : { x: 24, y: 24, w: 104, h: 42, dome: [196, 294, 133], k: 0.53, shelf: { x: 380, y: 164, w: 484, h: 282 }, sk: 0.155, rows: [58, 192], slot: 0.2 });
const sizeCell = (L, z) => ({ x: L.x + (el(z).number - 1) * L.w, y: L.y + (el(z).period - 2) * L.h, w: L.w, h: L.h });
const slotSpot = (L, i) => { const w = L.shelf.w / 4; return [L.shelf.x + w * (i + 0.5), L.shelf.y + L.shelf.h * 0.36, w]; };
const tokenSpot = (L, i) => { const w = L.shelf.w / 4; return [L.shelf.x + w * (i + 0.5), L.shelf.y + L.shelf.h * 0.81, w]; };
const sizeProps = (s, g) => {
  const L = SIZE(g), p = phase(s), out = [];
  if (["ask", "walk", "ask2", "walk2"].includes(p)) out.push({ id: "lens", x: L.x, y: L.y - 2, w: L.w * 8, h: L.h * 3 + 4, mode: "slide", key: "look", slide: c => { if (p === "ask" || phase(s) === "ask2") return p !== "ask" && phase(s) !== p; const z = DECK.find(q => inside(c, sizeCell(L, q))); if (z && z !== s.look) lookAt(s, z); return true; } });
  if (p === "rank" || p === "misrank") setOf(s).forEach((z, i) => {
    const at4 = listOf(s.rank).indexOf(z), [x, y, w] = at4 < 0 ? tokenSpot(L, i) : slotSpot(L, at4), up = c => c.y < L.shelf.y + L.shelf.h * 0.62 && c.y > L.shelf.y - 20 && c.x > L.shelf.x - 10;
    out.push({ id: `${at4 < 0 ? "rank" : "unrank"}-${z}`, ...centred(x, y, w * 0.9, g.small ? 48 : 96), mode: "carry", act: `${at4 < 0 ? "rank" : "unrank"}-${z}`, drop: c => (at4 < 0 ? (up(c) ? `rank-${z}` : null) : up(c) ? null : `unrank-${z}`) });
  });
  return out;
};
function sizeScene(ctx, s, g, ui) {
  const L = SIZE(g), sm = g.small, p = phase(s), can = walkable(s), ranking = ["rank", "misrank", "won"].includes(p), e = el(s.look), closed = p === "ask";
  shadow(ctx, sm ? 4 : 9, 2, () => box(ctx, { x: L.x - (sm ? 5 : 12), y: L.y - (sm ? 11 : 20), w: L.w * 8 + (sm ? 10 : 24), h: L.h * 3 + (sm ? 14 : 28) }, sm ? 6 : 12, IVORY, "#b79a63"));
  for (let c = 0; c < 8; c++) txt(ctx, `${["I", "II", "III", "IV", "V", "VI", "VII", "VIII"][c]}A`, L.x + L.w * (c + 0.5), L.y - (sm ? 5.5 : 9), { size: sm ? 8 : 13, weight: 800, color: WINE, align: "center" });
  for (const z of DECK) {
    const q = sizeCell(L, z), on = can.includes(z), seen = has(s.seen, z) && (!ranking || p === "won"), [a] = CLS[el(z).category];
    ctx.save(); ctx.globalAlpha = on || seen || ranking || closed ? 1 : 0.42; box(ctx, { x: q.x + 1, y: q.y + 1, w: q.w - 2, h: q.h - 2 }, sm ? 3 : 7, a, "rgba(60,35,20,.35)", 1); ctx.restore();
    txt(ctx, el(z).symbol, q.x + (seen ? q.w * 0.3 : q.w / 2), q.y + q.h / 2 + 0.5, { size: sm ? 11.5 : 20, weight: 800, color: INK, align: "center" });
    if (seen) txt(ctx, String(el(z).radius), q.x + q.w * 0.93, q.y + q.h / 2 + 0.5, { size: sm ? 8.6 : 14.5, weight: 700, color: INK, align: "right" });
  }
  txt(ctx, "rồi đến các nhóm B…", L.x + L.w * 2.2, L.y + L.h * 2.5, { size: sm ? 8.6 : 14, weight: 550, color: SOFT });
  if (!ranking) { const q = sizeCell(L, s.look), a = glide(ui, "lens", q.x + q.w / 2, q.y + q.h / 2, 20), on = lit(ui, "lens") || held(ui, "lens"); ctx.save(); ctx.shadowColor = "rgba(217,164,65,.9)"; ctx.shadowBlur = on ? 12 : 6; box(ctx, centred(a.x, a.y, q.w + (sm ? 3 : 6), q.h + (sm ? 3 : 6)), sm ? 5 : 10, null, on ? "#ffbf2e" : BRASS, sm ? 2.6 : 5); ctx.restore(); if (p === "walk" && listOf(s.seen).length === 1 && !ui.drag) nudgeArrow(ctx, a.x + q.w * 0.62, a.y, ui.clock, 1, 0, sm); if (p === "walk2" && !ui.drag && !has(s.seen, 19)) { const k = sizeCell(L, 19); line(ctx, WINE, sm ? 1.6 : 3, k.x + k.w * 0.12, L.y + 4, k.x + k.w * 0.12, k.y + k.h - 5); ctx.fillStyle = WINE; poly(ctx, k.x + k.w * 0.12 - (sm ? 3 : 6), k.y + k.h - (sm ? 7 : 13), k.x + k.w * 0.12 + (sm ? 3 : 6), k.y + k.h - (sm ? 7 : 13), k.x + k.w * 0.12, k.y + k.h - 2); } }
  // the dome with the atom, drawn to scale
  const [dx, dy, dr] = L.dome, base = dy + dr * 0.96;
  ctx.fillStyle = "rgba(0,20,10,.35)"; oval(ctx, dx, base + (sm ? 6 : 12), dr * 1.02, sm ? 6 : 13);
  ctx.fillStyle = grad(ctx, base - 4, base + (sm ? 10 : 20), "#b07a45", "#6d4119"); rr(ctx, dx - dr, base - (sm ? 2 : 4), dr * 2, sm ? 10 : 20, sm ? 4 : 8); ctx.fill();
  ctx.save(); ctx.beginPath(); ctx.moveTo(dx - dr * 0.99, base); ctx.lineTo(dx - dr * 0.99, dy - dr * 0.05); ctx.arc(dx, dy - dr * 0.05, dr * 0.99, Math.PI, 0); ctx.lineTo(dx + dr * 0.99, base); ctx.closePath(); ctx.fillStyle = "rgba(15,30,45,.82)"; ctx.fill(); ctx.clip();
  const cy = dy - dr * 0.05;
  if (closed) { txt(ctx, "?", dx, cy, { size: dr * 0.9, weight: 800, color: "rgba(255,240,200,.75)", align: "center" }); txt(ctx, "đoán xong mới đo", dx, cy + dr * 0.66, { size: sm ? 9 : 16, weight: 650, color: "#e6dcc6", align: "center" }); }
  else {
    const R = ui.pose.r * L.k, [a, b] = CLS[e.category], list = shells(e.z), ref = e.period === 3 || p === "walk" ? 11 : 3;
    if (s.look !== ref && has(s.seen, ref)) { ctx.setLineDash([sm ? 3 : 6, sm ? 3 : 5]); ring(ctx, dx, cy, el(ref).radius * L.k, "rgba(255,224,122,.85)", sm ? 1 : 2); ctx.setLineDash([]); if (el(ref).radius > e.radius * 1.12) txt(ctx, el(ref).symbol, dx, cy - (el(ref).radius * L.k + R) / 2, { size: sm ? 9 : 15, weight: 750, color: "#ffe07a", align: "center" }); }
    ctx.globalAlpha = 0.9; ctx.fillStyle = glow(ctx, dx, cy, R, a, b); oval(ctx, dx, cy, R); ctx.globalAlpha = 1; ring(ctx, dx, cy, R, "#fff", sm ? 1.2 : 2.2);
    list.forEach((n, i) => { const q = (R * (i + 1.25)) / (list.length + 0.25); if (i < list.length - 1) ring(ctx, dx, cy, q, "rgba(255,255,255,.5)", sm ? 0.6 : 1.2); for (let k = 0; k < n; k++) { const t = (k / n) * TAU + ui.clock * (0.4 - i * 0.08); ctx.fillStyle = "#dff0ff"; oval(ctx, dx + Math.cos(t) * q, cy + Math.sin(t) * q, clamp(R * 0.045, 0.9, sm ? 2 : 4)); } });
    const pull = (ui.clock * 0.7) % 1; for (let k = 0; k < 4; k++) { const t = (k / 4) * TAU + 0.6, q = R * mix(0.86, 0.5, pull); ctx.globalAlpha = Math.sin(pull * Math.PI) * 0.8; line(ctx, "#ffe07a", sm ? 1.2 : 2.6, dx + Math.cos(t) * q, cy + Math.sin(t) * q, dx + Math.cos(t) * (q - R * 0.14), cy + Math.sin(t) * (q - R * 0.14)); } ctx.globalAlpha = 1;
    const nr = clamp(R * 0.24, sm ? 6 : 10, sm ? 11 : 21); ctx.fillStyle = glow(ctx, dx, cy, nr, "#f79a78", "#c23a2c"); oval(ctx, dx, cy, nr); txt(ctx, `+${e.z}`, dx, cy + 0.5, { size: nr * 0.98, weight: 800, color: "#fff", align: "center" });
  }
  ctx.fillStyle = "rgba(255,255,255,.10)"; ctx.beginPath(); ctx.ellipse(dx - dr * 0.55, cy - dr * 0.3, dr * 0.14, dr * 0.5, 0.35, 0, TAU); ctx.fill();
  ctx.restore(); ctx.strokeStyle = "rgba(225,240,250,.75)"; ctx.lineWidth = sm ? 1.2 : 2.4; ctx.beginPath(); ctx.moveTo(dx - dr * 0.99, base); ctx.lineTo(dx - dr * 0.99, dy - dr * 0.05); ctx.arc(dx, dy - dr * 0.05, dr * 0.99, Math.PI, 0); ctx.lineTo(dx + dr * 0.99, base); ctx.stroke(); ctx.fillStyle = BRASS; oval(ctx, dx, dy - dr * 1.07, sm ? 3 : 6);
  if (!closed) pill(ctx, `${e.symbol}: ${e.radius} pm`, dx, base + (sm ? 3 : 6), { size: sm ? 10.5 : 18, bg: "#ffe9b8", edge: BRASS, weight: 800 });
  // the shelf: what has been measured, or the four to be put in order
  const S = L.shelf;
  shadow(ctx, sm ? 4 : 10, 2, () => box(ctx, S, sm ? 6 : 12, grad(ctx, S.y, S.y + S.h, "#7b4b28", "#52301a"), "#3d2010"));
  const board = y => { ctx.fillStyle = "rgba(255,220,160,.35)"; ctx.fillRect(S.x + 5, y, S.w - 10, sm ? 1.6 : 3); };
  if (ranking) {
    const list = listOf(s.rank), slip = p === "misrank" ? rankSlip(s) : null, grow = smooth(clamp(ui.pose.grow, 0, 1)), ballR = sm ? 15 : 33;
    felt(ctx, "nhỏ nhất", S.x + (sm ? 8 : 18), S.y + (sm ? 9 : 18), { size: sm ? 8.8 : 15, color: "#ffe39a" }); felt(ctx, "to nhất", S.x + S.w - (sm ? 8 : 18), S.y + (sm ? 9 : 18), { size: sm ? 8.8 : 15, color: "#ffe39a", align: "right" });
    for (let i = 0; i < 4; i++) { const [x, y, w] = slotSpot(L, i); ctx.setLineDash(sm ? [3, 3] : [6, 5]); ring(ctx, x, y, ballR * 1.18, i === list.length ? "#ffe07a" : "rgba(255,240,200,.4)", i === list.length ? (sm ? 2 : 3.4) : 1.2); ctx.setLineDash([]); if (i === list.length) felt(ctx, String(i + 1), x, y, { size: ballR * 0.8, color: "rgba(255,224,122,.8)", align: "center" }); if (i) felt(ctx, "<", x - w / 2, y, { size: sm ? 11 : 22, align: "center", color: slip && list[i] === slip[1] ? "#ff9a76" : "rgba(255,240,200,.6)" }); }
    const all = setOf(s).map((z, i) => [z, i]); const top = ui.drag?.moved && Number(ui.drag.id.split("-")[1]); all.sort((m, n) => (m[0] === top) - (n[0] === top));
    for (const [z, i] of all) { const n = list.indexOf(z), [x, y] = n < 0 ? tokenSpot(L, i) : slotSpot(L, n), id = `${n < 0 ? "rank" : "unrank"}-${z}`; const a = place(ui, held(ui, id) ? id : `tok-${z}`, x, y, 12); if (held(ui, id)) ui.at[`tok-${z}`] = { x: a.x, y: a.y }; else if (lit(ui, id)) a.up = 0.4; const bad = slip?.includes(z); ctx.save(); ctx.translate(a.x + (bad ? Math.sin(ui.nudge * 30) * 4 * ui.nudge : 0), a.y); if (a.up) { ctx.shadowColor = "rgba(0,0,0,.5)"; ctx.shadowBlur = 10; } ball(ctx, z, mix(ballR, el(z).radius * L.slot, grow)); ctx.restore(); if (bad) ring(ctx, a.x, a.y, ballR + 2, "#ff7a52", sm ? 2.4 : 4); }
    if (list.length < 4) felt(ctx, "Kéo quả nhỏ nhất lên trước", S.x + S.w / 2, S.y + S.h * 0.6, { size: sm ? 9.4 : 16, align: "center", maxW: S.w - 10 });
    else if (p === "won") list.forEach((z, i) => felt(ctx, `${el(z).radius} pm`, slotSpot(L, i)[0], S.y + S.h * 0.72, { size: sm ? 10 : 18, weight: 800, align: "center", color: "#ffe39a" }));
    return;
  }
  const row = (list, y, r, w, title) => {
    board(S.y + y + (sm ? 16 : 40)); felt(ctx, title, S.x + (sm ? 6 : 14), S.y + y - (sm ? 21 : 44), { size: sm ? 8.4 : 14, color: "#ffe39a" });
    list.forEach((z, i) => { const x = S.x + w * (i + 0.5), seen = has(s.seen, z); if (seen) { at(ctx, x, S.y + y, 1, () => ball(ctx, z, el(z).radius * r, { ghost: el(z).radius * r < (sm ? 5 : 11) })); if (z === s.look) ring(ctx, x, S.y + y, el(z).radius * r + (sm ? 1.6 : 3), "#ffe07a", sm ? 1.2 : 2.4); } else { ctx.setLineDash([3, 3]); ring(ctx, x, S.y + y, sm ? 7 : 15, "rgba(255,240,200,.45)", 1.2); ctx.setLineDash([]); felt(ctx, "?", x, S.y + y, { size: sm ? 8 : 15, align: "center", color: "rgba(255,240,200,.6)" }); } felt(ctx, seen ? String(el(z).radius) : el(z).symbol, x, S.y + y + (sm ? 24 : 54), { size: sm ? 8.6 : 14.5, align: "center", weight: 700 }); if (seen && el(z).radius * r < (sm ? 5 : 11)) felt(ctx, el(z).symbol, x, S.y + y - el(z).radius * r - (sm ? 5 : 10), { size: sm ? 7.8 : 13, align: "center" }); });
  };
  row(closed ? [11, 17] : [...WALK, 18], L.rows[0], L.sk, S.w / (closed ? 2 : 8), closed ? "Hai nguyên tử cần so" : "Chu kì 3, sang phải: thêm proton, vẫn 3 lớp");
  if (closed) [11, 17].forEach((z, i) => [`${z} proton`, "3 lớp electron"].forEach((q, n) => felt(ctx, q, S.x + S.w * (0.25 + i * 0.5), S.y + S.h * (0.6 + n * 0.14), { size: sm ? 10.5 : 18, color: "#ffeccb", align: "center", weight: 700 })));
  else if (p === "walk") felt(ctx, "Đo đủ từ Na đến Cl đã nhé.", S.x + S.w / 2, S.y + S.h * 0.72, { size: sm ? 11 : 19, color: "#ffeccb", align: "center", weight: 650 });
  else row(DOWN, L.rows[1], L.sk, S.w / 3, "Nhóm IA, xuống dưới: thêm lớp electron");
}

// ---------- 6. metals and water, behind glass ----------
const WATER = g => (g.small ? { x: 3, w: 85, px: 89.6, top: 66, h: 118, tray: 32, text: 190 } : { x: 18, w: 200, px: 214.6, top: 126, h: 226, tray: 62, text: 366 });
const tankOf = (L, i) => ({ x: L.x + i * L.px, y: L.top, w: L.w, h: L.h });
const canDrop = (s, i) => !has(s.dropped, i + 1) && ((phase(s) === "drop" && i < 3) || (phase(s) === "last" && i === 3));
const waterProps = (s, g) => {
  const L = WATER(g), out = [];
  batchOf(s).items.forEach((z, i) => { if (has(s.dropped, i + 1)) out.push({ id: `replay-${i + 1}`, ...tankOf(L, i), mode: "tap", act: `replay-${i + 1}` }); if (has(s.dropped, i + 1) || (i === 3 && !["last", "won"].includes(phase(s)))) return; const t = tankOf(L, i); out.push({ id: `drop-${i + 1}`, ...centred(t.x + t.w / 2, L.tray, L.w * 0.8, g.small ? 46 : 84), mode: "carry", act: `drop-${i + 1}`, drop: c => (inside(c, { ...t, y: t.y - (g.small ? 6 : 14) }) ? `drop-${i + 1}` : null) }); });
  return out;
};
const nugget = (ctx, r) => { ctx.fillStyle = grad(ctx, -r, r, "#ffffff", "#b8c4d2", "#7c8a9c"); poly(ctx, -r, -r * 0.3, -r * 0.4, -r, r * 0.7, -r * 0.8, r, r * 0.1, r * 0.5, r * 0.9, -r * 0.7, r * 0.8); ctx.strokeStyle = "rgba(40,50,65,.6)"; ctx.lineWidth = Math.max(0.8, r * 0.1); ctx.stroke(); };
function reaction(ctx, sym, T, t, clock, sm) { // T: the tank, t: seconds since the metal touched the water
  const force = METALS[sym].force, y = T.y + T.h * 0.36, u = sm ? 0.44 : 1, mid = T.x + T.w / 2, life = force >= 1 ? clamp(1 - t / 7, 0, 1) : 1, busy = force * Math.min(1, t * 3) * (force >= 1 ? smooth(clamp((7.5 - t) / 2, 0, 1)) : 1);
  const n = Math.round(busy * 13);
  for (let i = 0; i < n; i++) { const q = (clock * (0.9 + rnd(i, 2)) + rnd(i, 1)) % 1, sunk = sym === "Ca" || force < 1, px = mid + (rnd(i, 3) - 0.5) * T.w * (sunk ? 0.3 : 0.6), deep = sunk ? T.h * 0.52 : 34 * u; ring(ctx, px + Math.sin(clock * 5 + i) * 2 * u, y + deep * (1 - q) + 2, (1.5 + rnd(i, 4) * 3.4) * u * (force < 1 ? 0.6 : 1), "rgba(255,255,255,.85)", sm ? 0.7 : 1.3); }
  if (force < 1 || sym === "Ca") { if (life > 0.03) at(ctx, mid, T.y + T.h * 0.88 - 12 * u * life, u * (sym === "Ca" ? 0.4 + life * 0.6 : 1), () => nugget(ctx, 15)); return; }
  const wander = { Li: 0.12, K: 0.22 }[sym] ?? 0.32, x = mid + Math.sin(clock * (1.2 + force * 0.9)) * T.w * wander * Math.min(1, t) + Math.sin(clock * 5.3) * T.w * 0.04 * force * (life > 0 ? 1 : 0);
  if (sym === "Rb") {
    if (t < 1.1) { const q = t / 1.1; ctx.fillStyle = `rgba(255,246,210,${1 - q})`; oval(ctx, mid, y, T.w * (0.15 + q * 0.42)); for (let i = 0; i < 16; i++) { const a = Math.PI + (i / 15) * Math.PI, R = T.w * 0.62 * easeOut(q); line(ctx, i % 2 ? "#ffd45e" : "#c89bff", (sm ? 1.4 : 3) * (1 - q), mid + Math.cos(a) * R * 0.5, y + Math.sin(a) * R * 0.5, mid + Math.cos(a) * R, y + Math.sin(a) * R); } }
    for (let i = 0; i < 7; i++) { const q = clamp(t / 5, 0, 1); ctx.fillStyle = `rgba(235,232,240,${0.6 * (1 - q)})`; oval(ctx, mid + (rnd(i, 8) - 0.5) * T.w * 0.7, y - (14 + rnd(i, 9) * 40 + q * 30) * u, (8 + q * 22) * u); }
    ctx.strokeStyle = "rgba(255,255,255,.75)"; ctx.lineWidth = sm ? 0.8 : 1.5; const cx = T.x + T.w * 0.78, cy = T.y + T.h * 0.2; for (let i = 0; i < 6; i++) { const a = i * 1.05 + 0.3; ctx.beginPath(); ctx.moveTo(cx, cy); ctx.lineTo(cx + Math.cos(a) * 15 * u, cy + Math.sin(a) * 15 * u); ctx.lineTo(cx + Math.cos(a + 0.25) * 28 * u, cy + Math.sin(a + 0.25) * 28 * u); ctx.stroke(); }
    return;
  }
  if (life <= 0.02) return;
  if (sym === "K") { const f = 0.8 + Math.sin(clock * 17) * 0.2; for (const [w, h, c] of [[25, 74, "rgba(178,120,255,.6)"], [16, 50, "rgba(224,190,255,.85)"], [8, 25, "#fff"]]) { ctx.fillStyle = c; ctx.beginPath(); ctx.moveTo(x - w * u, y); ctx.quadraticCurveTo(x - w * u, y - h * 0.6 * u * f, x + Math.sin(clock * 9) * 4 * u, y - h * u * f * (0.5 + life * 0.6)); ctx.quadraticCurveTo(x + w * u, y - h * 0.6 * u * f, x + w * u, y); ctx.fill(); } for (let i = 0; i < 5; i++) { const q = (clock * 1.6 + i / 5) % 1; ctx.fillStyle = `rgba(255,214,120,${1 - q})`; oval(ctx, x + (rnd(i, Math.floor(clock * 1.6 + i / 5)) - 0.5) * 70 * u * q, y - 40 * u * q, 2.2 * u); } }
  if (sym === "Na") for (let i = 0; i < 4; i++) { const q = (clock * 1.3 + i / 4) % 1; ctx.fillStyle = `rgba(255,255,255,${0.45 * (1 - q)})`; oval(ctx, x + Math.sin(i * 3 + clock) * 8 * u, y - 8 * u - q * 30 * u, (3 + q * 8) * u); }
  if (sym === "Li") at(ctx, x, y - 2 * u, u * (0.35 + life * 0.65), () => nugget(ctx, 13)); else { const r = (3 + 8 * life) * u; ctx.fillStyle = glow(ctx, x, y - r * 0.5, r, "#fff", "#8f9cad"); oval(ctx, x, y - r * 0.5, r); }
}
function waterScene(ctx, s, g, ui) {
  const L = WATER(g), sm = g.small, u = sm ? 0.44 : 1, items = batchOf(s).items, p = phase(s), f = sm ? 8.2 : 13.6;
  box(ctx, { x: 0, y: 0, w: g.sw, h: g.sh }, sm ? 4 : 10, grad(ctx, 0, g.sh, "#33485a", "#1d2b3a"), "#0f1a26", 2);
  ctx.fillStyle = "#17222f"; ctx.fillRect(0, sm ? 6 : 14, g.sw, sm ? 4 : 8);
  items.forEach((z, i) => {
    const T = tankOf(L, i), sym = el(z).symbol, on = has(s.dropped, i + 1), t = ui.pose.wet[i], hide = i === 3 && !["last", "won"].includes(p), y = T.y + T.h * 0.36, m = METALS[sym], mid = T.x + T.w / 2;
    if (hide) { box(ctx, { x: T.x, y: T.y - (sm ? 36 : 70), w: T.w, h: T.h + (sm ? 36 : 70) }, sm ? 5 : 10, gradX(ctx, T.x, T.x + T.w, "#7a1b2d", "#a93247", "#7a1b2d", "#a93247", "#7a1b2d"), BRASS); felt(ctx, "?", mid, T.y + T.h * 0.4, { size: sm ? 34 : 78, weight: 800, color: "#ffe39a", align: "center" }); return; }
    ctx.save(); ctx.beginPath(); ctx.rect(T.x, T.y - (sm ? 24 : 46), T.w, T.h + (sm ? 24 : 46)); ctx.clip();
    const pink = on ? clamp(t / 4, 0, 1) * (m.force >= 1 ? 1 : m.force ? 0.22 : 0) : 0;
    ctx.fillStyle = grad(ctx, y, T.y + T.h, "rgba(150,205,235,.55)", "rgba(80,150,195,.6)"); ctx.fillRect(T.x, y, T.w, T.h * 0.64);
    if (pink) { ctx.fillStyle = `rgba(236,70,150,${0.62 * pink})`; ctx.fillRect(T.x, y, T.w, T.h * 0.64); if (sym === "Ca") { ctx.fillStyle = `rgba(255,255,255,${0.34 * pink})`; ctx.fillRect(T.x, y, T.w, T.h * 0.64); } }
    line(ctx, "rgba(255,255,255,.75)", sm ? 1 : 2, T.x, y, T.x + T.w, y);
    if (on) reaction(ctx, sym, T, t, ui.clock + i * 3, sm);
    ctx.restore();
    box(ctx, T, sm ? 5 : 10, null, lit(ui, `replay-${i + 1}`) ? "#ffe07a" : "rgba(225,240,250,.85)", sm ? 1.6 : 3.4);
    if (on && t > 7.6 && m.force >= 1) felt(ctx, "chạm để xem lại", mid, T.y + T.h * 0.26, { size: sm ? 8 : 13, color: "#cfe0ee", align: "center" });
    ctx.fillStyle = "rgba(255,255,255,.1)"; poly(ctx, T.x + T.w * 0.1, T.y + 3, T.x + T.w * 0.3, T.y + 3, T.x + T.w * 0.18, T.y + T.h - 3, T.x + T.w * 0.04, T.y + T.h - 3);
    if (!on) { const id = `drop-${i + 1}`, a = place(ui, id, mid, L.tray, 11), ok = canDrop(s, i); line(ctx, "#aebccb", sm ? 2 : 4, a.x - 5 * u, Math.max(sm ? 8 : 18, a.y - 80 * u), a.x - 13 * u, a.y - 5 * u); line(ctx, "#aebccb", sm ? 2 : 4, a.x + 5 * u, Math.max(sm ? 8 : 18, a.y - 80 * u), a.x + 13 * u, a.y - 5 * u); if (a.up) { ctx.fillStyle = "rgba(255,224,122,.35)"; oval(ctx, a.x, a.y, 34 * u); } at(ctx, a.x, a.y, u, () => nugget(ctx, 17)); if (ok && !ui.drag) nudgeArrow(ctx, mid + (sm ? 24 : 58), L.tray - (sm ? 12 : 26), ui.clock + i * 0.4, 0, 1, sm); }
    pill(ctx, `${sym} · ${calledVi(el(z))}`, mid, T.y + (sm ? 8 : 18), { size: sm ? 8.6 : 15, bg: IVORY, weight: 800 });
    const ty = L.text;
    if (on && t > 0.5) {
      for (let k = 0; k < 5; k++) { const x = mid + (k - 2) * (sm ? 10 : 22), full = m.force >= k + 0.9; ctx.fillStyle = full ? "#ffb13b" : "rgba(255,255,255,.18)"; ctx.beginPath(); ctx.moveTo(x, ty + (sm ? 1 : 0)); ctx.quadraticCurveTo(x + 7 * (sm ? 0.6 : 1.1), ty + (sm ? 6 : 12), x, ty + (sm ? 9 : 18)); ctx.quadraticCurveTo(x - 7 * (sm ? 0.6 : 1.1), ty + (sm ? 6 : 12), x, ty + (sm ? 1 : 0)); ctx.fill(); }
      block(ctx, m.eq, T.x, ty + (sm ? 10 : 20), T.w, sm ? 24 : 24, { size: f, min: 6.5, weight: 700, color: "#fff", align: "center" });
      block(ctx, m.see, T.x, ty + (sm ? 34 : 45), T.w, sm ? 24 : 38, { size: f * 0.94, min: 6.5, weight: 550, color: "#cfe0ee", align: "center" });
    } else felt(ctx, on ? "" : canDrop(s, i) ? "chưa thả" : "", mid, ty + (sm ? 12 : 20), { size: f, color: "#9fb6c8", align: "center" });
  });
  if (!has(s.dropped, 1) && !has(s.dropped, 2) && !has(s.dropped, 3)) { const q = { x: L.x + (sm ? 8 : 60), y: L.text + (sm ? 24 : 40), w: L.px * 3 - (sm ? 18 : 130), h: sm ? 31 : 40 }; box(ctx, q, sm ? 7 : 12, "#ffe9b8", BRASS); block(ctx, "Nước có pha phenolphthalein: chỗ nào có base thì hóa hồng.", q.x + 8, q.y + 2, q.w - 16, q.h - 4, { size: sm ? 10 : 15.5, align: "center" }); }
}

// ---------- 7. tug of war ----------
const TUG = g => (g.small ? { x: 8, y: 116, w: 43, h: 32.4, r: 19, lx: 62, rx: 298, cy: 60 } : { x: 24, y: 214, w: 104, h: 58, r: 40, lx: 170, rx: 710, cy: 112 });
const tugCell = (L, z) => ({ x: L.x + (el(z).number - 1) * L.w, y: L.y + (el(z).period - 1) * L.h, w: L.w, h: L.h });
const tugProps = (s, g) => {
  const L = TUG(g);
  if (isWon(s)) return [];
  const holder = phase(s) === "strong" ? s.top : s.low;
  return TEAM.filter(z => z !== holder).map(z => ({ id: `tug-${z}`, ...tugCell(L, z), mode: "carry", act: `tug-${z}`, drop: c => (c.y < L.y - (g.small ? 6 : 14) ? `tug-${z}` : null) }));
};
function puller(ctx, z, x, y, r, dir, lean, face) {
  ctx.save(); ctx.translate(x, y); ctx.rotate(-dir * lean);
  for (const q of [-0.36, 0.36]) line(ctx, "#3a2430", r * 0.17, q * r, r * 0.86, q * r - dir * r * 0.28, r * 1.5);
  ball(ctx, z, r, { size: 0.8 });
  for (const q of [-0.3, 0.3]) { ctx.fillStyle = "#fff"; oval(ctx, q * r + dir * r * 0.08, -r * 0.52, r * 0.17, r * 0.2); ctx.fillStyle = "#1c1420"; oval(ctx, q * r + dir * r * 0.13, -r * 0.5, r * 0.09); }
  if (face === "win") { ctx.strokeStyle = "#5a1a22"; ctx.lineWidth = r * 0.07; ctx.beginPath(); ctx.arc(0, r * 0.45, r * 0.2, 0.2, Math.PI - 0.2); ctx.stroke(); } else { ctx.fillStyle = "#5a1a22"; oval(ctx, 0, r * 0.58, r * 0.12, r * 0.1); }
  line(ctx, "#7b5b46", r * 0.2, dir * r * 0.82, -r * 0.08, dir * r * 1.42, 0); line(ctx, "#7b5b46", r * 0.2, dir * r * 0.78, r * 0.26, dir * r * 1.2, r * 0.04);
  ctx.restore();
}
function tugScene(ctx, s, g, ui) {
  const L = TUG(g), sm = g.small, p = phase(s), holder = p === "strong" ? s.top : p === "weak" ? s.low : 0, fresh = !s.right, a = fresh ? holder : s.left, b = s.right, t = ui.pose.pull, mx = (L.lx + L.rx) / 2, floor = L.cy + L.r * 1.55;
  const arena = { x: sm ? 3 : 10, y: sm ? 2 : 6, w: g.sw - (sm ? 6 : 20), h: L.y - (sm ? 16 : 28) };
  shadow(ctx, sm ? 4 : 9, 2, () => box(ctx, arena, sm ? 7 : 16, grad(ctx, arena.y, arena.y + arena.h, "#3a4a78", "#8d88ad", "#e9eef7"), "#1c2748"));
  ctx.fillStyle = "#f5f8fd"; ctx.fillRect(arena.x + 2, floor, arena.w - 4, arena.y + arena.h - floor - 3); ctx.fillStyle = "#c4cee0"; ctx.fillRect(arena.x + 2, floor, arena.w - 4, sm ? 1 : 2);
  ctx.setLineDash(sm ? [3, 3] : [7, 6]); line(ctx, "#b9303f", sm ? 1.4 : 3, mx, arena.y + (sm ? 16 : 34), mx, floor + (sm ? 6 : 14)); ctx.setLineDash([]);
  const d = b ? el(a).en - el(b).en : 0, side = Math.sign(d), room = (L.rx - L.lx) * 0.2, fight = t < 0.55 ? Math.sin(ui.clock * 13) * room * 0.16 * Math.sin((t / 0.55) * Math.PI) : 0, shift = fight - side * room * (0.45 + Math.min(0.55, Math.abs(d) / 3)) * smooth(clamp((t - 0.45) / 0.5, 0, 1));
  const xa = L.lx + shift * 0.55 + (sm ? 8 : 20), xb = L.rx + shift * 0.55 - (sm ? 8 : 20), hand = L.r * 1.42, over = ui.drag?.moved && ui.drag.id.startsWith("tug-") && ui.drag.y < L.y - (sm ? 6 : 14);
  const over2 = t > 0.9 && b;
  line(ctx, "#8a5a2b", sm ? 2.6 : 5.6, xa + hand, L.cy, (b ? xb : L.rx) - hand, L.cy); line(ctx, "rgba(255,225,170,.6)", sm ? 0.8 : 1.6, xa + hand, L.cy - 1, (b ? xb : L.rx) - hand, L.cy - 1);
  puller(ctx, a, xa, L.cy, L.r, 1, 0.1 + (b ? 0.14 * (1 - t * 0.5) : 0) + (side > 0 ? 0.08 : -0.06) * t, over2 && side > 0 ? "win" : "");
  if (b) puller(ctx, b, xb, L.cy, L.r, -1, 0.1 + 0.14 * (1 - t * 0.5) + (side < 0 ? 0.08 : -0.06) * t, over2 && side < 0 ? "win" : "");
  else { ctx.setLineDash([4, 4]); ring(ctx, L.rx, L.cy, L.r, over ? "#ffe07a" : "rgba(40,50,90,.6)", over ? 4 : 1.6); ctx.setLineDash([]); txt(ctx, "?", L.rx, L.cy, { size: L.r, weight: 800, color: "rgba(40,50,90,.6)", align: "center" }); }
  // the shared pair of electrons
  const ex = mx + shift, er = sm ? 5 : 10.5; ctx.save(); ctx.shadowColor = "#7fd0ff"; ctx.shadowBlur = sm ? 8 : 18; for (const q of [-1, 1]) { ctx.fillStyle = glow(ctx, ex + q * er, L.cy, er, "#e4f6ff", "#1f6fd0"); oval(ctx, ex + q * er * 1.02, L.cy, er); } ctx.restore(); for (const q of [-1, 1]) line(ctx, "#fff", sm ? 1 : 2, ex + q * er * 1.02 - er * 0.42, L.cy, ex + q * er * 1.02 + er * 0.42, L.cy);
  if (b && t > 0.6) { for (const [z, x, w] of [[a, L.lx, side > 0], [b, L.rx, side < 0]]) pill(ctx, `${el(z).symbol}: ${fixed(el(z).en, 2)}`, x + (x < mx ? (sm ? 4 : 0) : sm ? -4 : 0), arena.y + (sm ? 10 : 20), { size: sm ? 10.5 : 18, bg: w ? "#ffe07a" : PAPER, edge: w ? BRASS : "rgba(60,60,90,.4)", weight: 800, lo: arena.x + 4, hi: arena.x + arena.w - 4 }); }
  txt(ctx, b && t > 0.6 ? (side ? `${el(side > 0 ? a : b).symbol} hút electron mạnh hơn` : "hòa nhau") : "đôi electron chung", mx, arena.y + (sm ? 9 : 20), { size: sm ? 9.4 : 16, weight: 700, color: "#fff", align: "center", maxW: (L.rx - L.lx) * (sm ? 0.56 : 0.6) });
  // the teams: main groups of periods 1 to 4
  for (let c = 1; c <= 8; c++) felt(ctx, `${["I", "II", "III", "IV", "V", "VI", "VII", "VIII"][c - 1]}A`, L.x + L.w * (c - 0.5), L.y - (sm ? 6 : 11), { size: sm ? 8.4 : 14, weight: 800, color: "#ffe39a", align: "center" });
  for (const z of TEAM) {
    const q = tugCell(L, z), e = el(z), id = `tug-${z}`, on = lit(ui, id), hold = z === holder, champ = (p !== "strong" && z === s.top) || (p === "won" && z === s.low), met = ui.met.has(z) && e.en != null;
    box(ctx, { x: q.x + 1.5, y: q.y + 1.5, w: q.w - 3, h: q.h - 3 }, sm ? 5 : 10, CLS[e.category][0], hold || champ ? "#fff" : on ? "#ffe07a" : "rgba(10,30,20,.5)", hold || champ ? (sm ? 2 : 4) : on ? 3 : 1);
    const up = hold || champ ? 0.33 : 0.5;
    if (sm) txt(ctx, e.symbol, q.x + 4, q.y + q.h * up + 0.5, { size: 12.4, weight: 800, color: INK }); else txt(ctx, e.symbol, q.x + q.w * 0.24, q.y + q.h * 0.5 + 0.5, { size: 23, weight: 800, color: INK, align: "center" });
    txt(ctx, met ? fixed(e.en, 2) : e.en == null ? (sm ? "–" : "nghỉ") : "?", q.x + q.w * (sm ? 0.93 : 0.92), q.y + q.h * up, { size: sm ? 8.2 : 15, weight: 700, color: met ? INK : "rgba(43,36,48,.55)", align: "right" });
    if (hold || champ) txt(ctx, hold ? "giữ dây" : z === s.top ? "khỏe nhất" : "yếu nhất", q.x + q.w * (sm ? 0.5 : 0.94), q.y + q.h * 0.74, { size: sm ? 7.8 : 11.5, weight: 800, color: WINE, align: sm ? "center" : "right" });
  }
  if (ui.shy) { pill(ctx, `${el(ui.shy.z).symbol} là khí hiếm: bảng này không ghi độ âm điện`, L.x + L.w * 4, L.y + L.h / 2, { size: sm ? 9.6 : 17, bg: "#ffe9b8", edge: BRASS }); }
  else if (p !== "won") felt(ctx, p === "strong" ? "Kéo một ô lên sân: ai hút electron mạnh nhất?" : "Kéo một ô lên sân: ai hút electron yếu nhất?", L.x + L.w * 4, L.y + L.h / 2, { size: sm ? 10 : 18, color: "#ffeccb", align: "center", weight: 650, maxW: L.w * 6 - 8 });
  const drag = ui.drag?.moved && ui.drag.id.startsWith("tug-") ? ui.drag : null;
  if (drag) at(ctx, drag.x, drag.y - (sm ? 10 : 6), 1, () => ball(ctx, Number(drag.id.slice(4)), L.r * 0.9));
}

// ---------- 8. all 118 ----------
/** Place of an element on the full table with cells of size c. */
const cellSpot = (e, c, x0, y0, split) => (e.column ? { x: x0 + (e.column - 1) * c, y: y0 + (e.period - 1) * c } : { x: x0 + (e.z - (e.period === 6 ? 57 : 89) + 2) * c, y: y0 + (e.period + 1) * c + split });
const shade = (prop, v) => { const { min, max } = range(prop); return (v - min) / (max - min); };
/** One cell, c × c, origin in the middle. */
function tile(ctx, e, c, { tag, layer = "class" } = {}) {
  const [a, b, ] = CLS[e.category], v = layer === "class" ? null : value(e, layer), h = c / 2, q = { x: -h + 0.7, y: -h + 0.7, w: c - 1.4, h: c - 1.4 };
  const k = v == null ? 0 : shade(layer, v);
  box(ctx, q, c * 0.1, layer === "class" ? grad(ctx, -h, h, a, a) : v == null ? "#d9d3c6" : `hsl(${mix(48, 12, k)} ${mix(85, 72, k)}% ${mix(88, 52, k)}%)`, layer === "class" ? b : "#8a7a62", c > 30 ? 1 : 0.6);
  if (layer === "class" && c > 30) { ctx.save(); rr(ctx, q.x, q.y, q.w, q.h, c * 0.1); ctx.clip(); if (e.category === "metal") { ctx.strokeStyle = "rgba(255,255,255,.22)"; ctx.lineWidth = 1; for (let d = -c; d < c; d += 6) { ctx.beginPath(); ctx.moveTo(d - h, h); ctx.lineTo(d + h, -h); ctx.stroke(); } } ctx.restore(); }
  txt(ctx, e.symbol, 0, c > 30 ? c * -0.02 : 0.4, { size: c * 0.4, weight: 800, align: "center", color: INK });
  if (c < 30) return;
  txt(ctx, String(e.z), -h + c * 0.08, -h + c * 0.17, { size: c * 0.215, weight: 700, color: INK });
  if (layer === "class") txt(ctx, tag ? CLASS_TAG[e.category] : massText(e), 0, h - c * 0.17, { size: c * 0.205, weight: 650, color: "#3a2f3a", align: "center", maxW: c * 0.9 });
  else if (v == null) txt(ctx, "–", 0, h - c * 0.17, { size: c * 0.24, weight: 700, color: SOFT, align: "center" });
  else txt(ctx, layer === "en" ? fixed(v, 2) : num(v, 0), 0, h - c * 0.17, { size: c * 0.225, weight: 750, color: INK, align: "center", maxW: c * 0.9 });
}
const BOARD = g => (g.small ? { c: 34, x: 13, y: 60, split: 6, view: { x: 0, y: 47, w: 360, h: 202 }, W: 13 + 34 * 18 + 3, H: 13 + 34 * 9 + 10, info: { x: 3, y: 1, w: 354, h: 43 } } : { c: 46, x: 30, y: 24, split: 9, view: { x: 0, y: 0, w: 880, h: 452 }, W: 880, H: 452, info: { x: 30 + 46 * 2 + 10, y: 7, w: 46 * 10 - 20, h: 46 * 3 - 4 } });
const panMax = L => ({ x: Math.max(0, L.W - L.view.w), y: Math.max(0, L.H - L.view.h) });
function showPick(s) { wake(s).follow = true; }
const boardProps = (s, g) => {
  const L = BOARD(g), ui = wake(s);
  const free = c => { if (!inside(c, L.view)) return null; const e = TABLE.find(q => { const r = cellSpot(q, L.c, L.x - ui.pan.x, L.y - ui.pan.y, L.split); return c.x >= r.x && c.x < r.x + L.c && c.y >= r.y && c.y < r.y + L.c; }); return e ? `pick-${e.z}` : null; };
  return [{ id: "table", ...L.view, mode: "pan", find: free }];
};
function boardScene(ctx, s, g, ui) {
  const L = BOARD(g), sm = g.small, layer = layerOf(s), c = L.c, e = el(s.pick), lim = panMax(L), solved = cracked(s), free = !s.riddle;
  if (ui.follow) { ui.follow = false; const r = cellSpot(e, c, L.x, L.y, L.split); ui.pan = { x: clamp(r.x + c / 2 - L.view.w / 2, 0, lim.x), y: clamp(r.y + c / 2 - L.view.y - L.view.h / 2, 0, lim.y) }; }
  ui.pan = { x: clamp(ui.pan.x, 0, lim.x), y: clamp(ui.pan.y, 0, lim.y) };
  const ox = -ui.pan.x, oy = -ui.pan.y;
  ctx.save(); ctx.beginPath(); ctx.rect(L.view.x, L.view.y, L.view.w, L.view.h); ctx.clip();
  if (sm) { ctx.fillStyle = "rgba(0,25,16,.35)"; ctx.fillRect(L.view.x, L.view.y, L.view.w, L.view.h); }
  const lead = sm ? 13 : 28;
  sheet(ctx, `board-${layer}`, L.x - lead + ox, L.y - 14 + oy, L.W + 6, L.H + 6, g.k, q => {
    q.translate(lead, 14);
    const heads = ["IA", "IIA", "IIIB", "IVB", "VB", "VIB", "VIIB", "VIIIB", "VIIIB", "VIIIB", "IB", "IIB", "IIIA", "IVA", "VA", "VIA", "VIIA", "VIIIA"];
    const first = [1, 2, 4, 4, 4, 4, 4, 4, 4, 4, 4, 4, 2, 2, 2, 2, 2, 1];
    heads.forEach((t, i) => txt(q, t, (i + 0.5) * c, (first[i] - 1) * c - (sm ? 5.5 : 8), { size: sm ? 8.4 : 11.5, weight: 800, color: "#ffe39a", align: "center" }));
    for (let p = 1; p <= 7; p++) txt(q, String(p), sm ? -6.5 : -13, (p - 0.5) * c, { size: sm ? 10 : 16, weight: 800, color: "#ffe39a", align: "center" });
    for (const [t, p] of [["57–71", 6], ["89–103", 7]]) { box(q, { x: 2 * c + 1, y: (p - 1) * c + 1, w: c - 2, h: c - 2 }, c * 0.1, "rgba(255,240,200,.16)", "rgba(255,240,200,.5)"); txt(q, t, 2.5 * c, (p - 0.5) * c, { size: c * 0.24, weight: 700, color: "#ffe9b8", align: "center", maxW: c - 4 }); }
    [["họ lanthanide", 7], ["họ actinide", 8]].forEach(([t, r]) => txt(q, t, 1.93 * c, (r + 0.5) * c + L.split, { size: sm ? 8.6 : 12, weight: 700, color: "#ffe39a", align: "right", maxW: 1.9 * c }));
    TABLE.forEach(x => { const r = cellSpot(x, c, 0, 0, L.split); q.save(); q.translate(r.x + c / 2, r.y + c / 2); tile(q, x, c, { layer }); q.restore(); });
  });
  const mark = (z, color, w) => { const r = cellSpot(el(z), c, L.x + ox, L.y + oy, L.split); ctx.save(); ctx.shadowColor = color; ctx.shadowBlur = 8; box(ctx, { x: r.x - 1, y: r.y - 1, w: c + 2, h: c + 2 }, c * 0.13, null, color, w); ctx.restore(); };
  mark(s.pick, solved ? "#7dffa6" : s.answered === s.pick && s.riddle ? "#ff8a5c" : "#ffe07a", sm ? 3 : 4.4);
  const hot = Number(ui.cell); if (hot && !ui.drag && hot !== s.pick) mark(hot, "rgba(255,255,255,.85)", 2);
  ctx.restore();
  // the card of the chosen element
  const I = L.info, full = free || solved, p = e.period;
  const facts1 = [`${e.period ? `chu kì ${p}` : ""}, ${e.column ? `nhóm ${e.group}` : p === 6 ? "họ lanthanide" : "họ actinide"}`, `${CATEGORIES[e.category]}${e.radioactive ? ", phóng xạ" : ""}`];
  const show = (id, unit, d) => { const v = value(e, id); return v == null ? "không ghi" : `${id === "en" ? fixed(v, 2) : num(v, d)}${unit}`; };
  const ends = (id, way) => { const list = lineElements(id).filter(q => value(q, layer) != null), n = q => `${q.symbol} ${layer === "en" ? fixed(q.en, 2) : num(value(q, layer), 0)}`; return list.length > 1 && `${way}: ${n(list[0])} → ${n(list.at(-1))}`; };
  const trend = !free || layer === "class" || e.z > 36 || e.type !== "A" ? "" : [ends(`p${p}`, "ngang"), ends(`g${e.number}`, "dọc")].filter(Boolean).join("; ");
  shadow(ctx, sm ? 4 : 9, 2, () => box(ctx, I, sm ? 6 : 12, IVORY, "#b79a63"));
  const k = sm ? 38 : 104; at(ctx, I.x + k / 2 + (sm ? 3 : 14), I.y + I.h / 2, 1, () => tile(ctx, e, k, { layer: "class" }));
  const x = I.x + k + (sm ? 8 : 30), mapW = sm ? 88 : 0, w = I.x + I.w - x - mapW - 6;
  if (sm) {
    txt(ctx, fullName(e), x, I.y + 10, { size: 12, weight: 800, color: WINE, maxW: w });
    if (full) { txt(ctx, facts1.join(", "), x, I.y + 22, { size: 8.8, weight: 650, maxW: w }); txt(ctx, trend || `lớp electron: ${shells(e.z).join(", ")}`, x, I.y + 34, { size: 8.8, weight: 600, color: SOFT, maxW: w }); }
    else { txt(ctx, `${massText(e)} amu`, x, I.y + 22, { size: 9.4, weight: 650, maxW: w }); txt(ctx, "kéo bảng để đi tìm, chạm để chọn", x, I.y + 34, { size: 8.4, weight: 600, color: SOFT, maxW: w }); }
    const m = 4.5, mx = I.x + I.w - 18 * m - 3, my = I.y + 1.6; TABLE.forEach(q => { const r = cellSpot(q, m, mx, my, 0); ctx.fillStyle = q.z === s.pick ? "#d9402d" : CLS[q.category][0]; ctx.fillRect(r.x, r.y, m - 0.6, m - 0.6); }); const sc = m / c; box(ctx, { x: mx + Math.max(0, ui.pan.x - L.x) * sc, y: my + Math.max(0, ui.pan.y - 13) * sc, w: Math.min(18, (L.view.w) / c) * m, h: Math.min(9, L.view.h / c) * m }, 1.5, null, INK, 1.2);
  } else {
    txt(ctx, fullName(e), x, I.y + 23, { size: 23, weight: 800, color: WINE, maxW: w });
    const rows = full ? [facts1.join(", "), `lớp electron: ${shells(e.z).join(", ")}${e.z <= 36 ? `   ${shortConfiguration(e.z)}` : ""}`, `bán kính ${show("radius", " pm", 0)}, độ âm điện ${show("en", "", 2)}`, trend || `năng lượng ion hóa I₁: ${show("ie", " kJ/mol", 0)}`] : [`số hiệu nguyên tử ${e.z}, khối lượng ${massText(e)} amu`, "Chạm vào một ô để chọn, rồi bấm Chốt.", `Câu đố đã giải: ${listOf(s.solved).length} trong ${RIDDLES.length}`];
    rows.forEach((t, i) => txt(ctx, t, x, I.y + 49 + i * 23.5, { size: 15, weight: i ? 600 : 700, color: i ? "#51465a" : INK, maxW: w }));
  }
}

const PROPS = { sort: sortProps, seat: seatProps, lamp: lampProps, gap: gapProps, size: sizeProps, water: waterProps, tug: tugProps, board: boardProps };
const SCENE = { sort: sortScene, seat: seatScene, lamp: lampScene, gap: gapScene, size: sizeScene, water: waterScene, tug: tugScene, board: boardScene };

/** Tickets flutter down after a finished job. */
function tickets(ctx, g, q) {
  const u = g.small ? 0.5 : 1, y0 = g.top + (g.small ? 4 : 12);
  ctx.save(); ctx.beginPath(); ctx.rect(0, y0, g.w, g.h - y0); ctx.clip();
  for (let i = 0; i < 26; i++) { const t = (1 - q) * 1.5 - rnd(i, 21) * 0.4; if (t < 0 || t > 1.1) continue; ctx.save(); ctx.globalAlpha = clamp((1.1 - t) * 3, 0, 1); ctx.translate(rnd(i, 22) * g.w + Math.sin(t * 7 + i) * 24 * u, y0 - 14 + t * (g.h - y0 + 30)); ctx.rotate(t * 5 + i); ctx.fillStyle = [WINE, BRASS, "#2f7a72", IVORY][i % 4]; rr(ctx, -13 * u, -7 * u, 26 * u, 14 * u, 3 * u); ctx.fill(); ctx.fillStyle = "rgba(255,255,255,.7)"; oval(ctx, -7 * u, 0, 2.4 * u); ctx.restore(); }
  ctx.restore();
}
function draw(ctx, s, view) {
  const ui = wake(s), g = geo(view), size = `${g.small}|${view.w}x${view.h}|${s.job}`;
  if (ui.seen !== s.job) restage(s);
  if (ui.size !== size) { ui.size = size; ui.at = {}; }
  ui.dt = clamp(ui.clock - (ui.drawn ?? ui.clock), 0, 0.1); ui.drawn = ui.clock;
  ctx.save(); ctx.scale(g.k, g.k);
  drawCabin(ctx, s, g); drawTalk(ctx, s, g); drawTable(ctx, g);
  ctx.save(); ctx.translate(g.ox, g.oy); SCENE[s.job](ctx, s, g, ui); ctx.restore();
  drawNav(ctx, s, g);
  drawTip(ctx, s, g);
  ctx.fillStyle = "#170e16"; ctx.fillRect(0, g.h - g.foot, g.w, g.foot);
  txt(ctx, footnote(s), g.w / 2, g.h - g.foot / 2 + 0.5, { size: g.small ? 8.2 : 13, weight: 500, color: "#f1dfc2", align: "center", maxW: g.w - 8 });
  if (ui.party > 0) tickets(ctx, g, ui.party);
  ctx.restore();
}

// ---------- pointer ----------
/** What lies under the finger: a wagon, a button of the bubble, or a thing on the table. */
function under(s, g, p) {
  const q = stagePoint(g, p), c = scenePoint(g, p);
  const wagon = wagonsOf(g).find(b => inside(q, b)); if (wagon) return { id: `job-${wagon.id}`, press: true };
  const button = buttonsOf(stage().getContext("2d"), s, g).find(b => inside(q, b, g.small ? 3 : 2)); if (button) return button.off ? null : { ...button, press: true };
  if (q.y < g.top - 2 || q.y > g.nav.y) return null;
  const far = r => Math.hypot((c.x - r.x - r.w / 2) / r.w, (c.y - r.y - r.h / 2) / r.h);
  return PROPS[s.job](s, g).filter(r => inside(c, r, 1)).sort((a, b) => (b.mode === "slide") - (a.mode === "slide") || far(a) - far(b))[0] ?? null;
}
const pointer = {
  down(p, s, api, view) {
    const ui = wake(s), g = geo(view), h = under(s, g, p);
    if (!h) return false;
    if (h.press) { ui.press = h.id; return true; }
    const c = scenePoint(g, p), a = ui.at[h.id];
    ui.drag = { ...h, sx: c.x, sy: c.y, x: c.x, y: c.y, ox: a && h.mode === "carry" ? a.x - c.x : 0, oy: a && h.mode === "carry" ? a.y - c.y : 0, moved: false, from: h.key ? s[h.key] : null, pan: { ...ui.pan } };
    return true;
  },
  move(p, s, api, view) {
    const ui = wake(s), d = ui.drag; if (!d) return;
    const g = geo(view), c = scenePoint(g, p);
    d.x = c.x; d.y = c.y;
    if (!d.moved && Math.hypot(c.x - d.sx, c.y - d.sy) > (g.small ? 5 : 6)) d.moved = true;
    if (!d.moved) return;
    if (d.mode === "slide") {
      const was = s[d.key], ok = d.slide(c);
      if (!ok && !d.told) { d.told = true; ui.nudge = 1; if (question(s)) ui.tip = 2.2; }
      if (s[d.key] !== was) api.sync();
    } else if (d.mode === "pan") ui.pan = { x: d.pan.x - (c.x - d.sx), y: d.pan.y - (c.y - d.sy) };
    else if (d.mode === "pull" && c.y - d.sy > (g.small ? 17 : 34)) { ui.drag = null; act(s, api, d.act); }
  },
  up(p, s, api, view) {
    const ui = wake(s), g = geo(view), d = ui.drag;
    if (ui.press) {
      const h = under(s, g, p), id = ui.press; ui.press = null;
      if (h?.id !== id) return;
      if (id.startsWith("job-")) begin(s, api, id.slice(4)); else act(s, api, id);
      return;
    }
    if (!d) return;
    ui.drag = null;
    const c = { x: d.x, y: d.y };
    if (d.mode === "slide") {
      if (!d.moved && !d.slide(c)) { ui.nudge = 1; if (question(s)) ui.tip = 2.2; }
      if (s[d.key] !== d.from) settle(s, api, d.key);
    } else if (d.mode === "pan") { const id = !d.moved && d.find(c); if (id) act(s, api, id); }
    else if (d.mode === "pull") { if (!d.moved) act(s, api, d.act); }
    else if (d.moved && d.mode === "carry") { const id = d.drop(c); if (id) act(s, api, id); else if (question(s) && !d.act?.startsWith("test")) ui.tip = 0; }
    else if (d.id.startsWith("card-")) tapCard(s, api, Number(d.id.slice(5)));
    else if (d.act) act(s, api, d.act);
    else ui.nudge = 0.6;
  },
  hover(p, s, api, view) {
    const ui = wake(s), g = geo(view), h = under(s, g, p);
    ui.hover = h?.id ?? null;
    ui.cell = h?.mode === "pan" ? h.find(scenePoint(g, p))?.slice(5) : null;
    stage().style.cursor = !h ? "" : h.press || h.mode === "tap" || (h.mode === "pan" && ui.cell) ? "pointer" : h.mode === "slide" ? "ew-resize" : "grab";
  },
};
/** A slider in the scene has been let go: the host hears the same as from the panel. */
function settle(s, api, key) {
  if (key === "look") api.emit("atom-measured", { z: s.look, radius: el(s.look).radius, seen: listOf(s.seen).length }, "result");
  judge(s, api);
  api.emit("param", { key, value: s[key] }, "param");
  api.sync();
}
/** Two taps swap two cards, for those who cannot drag. */
function tapCard(s, api, z) {
  const ui = wake(s);
  if (!ui.first || ui.first === z) { ui.first = ui.first === z ? 0 : z; return; }
  const a = ui.first; ui.first = 0;
  act(s, api, `swap-${a}-${z}`);
}

// ---------- the clock ----------
function step(s, dt) {
  const ui = wake(s), pose = ui.pose;
  ui.clock += dt; ui.talkAge += dt;
  if (ui.seen !== s.job) restage(s);
  for (const [key, rate] of [["nudge", 2], ["tip", 1], ["swap", 3.2]]) ui[key] = Math.max(0, (ui[key] ?? 0) - dt * rate);
  ui.party = Math.max(0, ui.party - dt * 0.42);
  if (ui.shy && (ui.shy.t -= dt) <= 0) ui.shy = null;
  const run = (key, on, time) => { pose[key] = clamp(pose[key] + (on ? dt / time : -dt * 5), 0, 1); }, won = isWon(s);
  run("flip", s.job === "sort" && won, 1.7);
  run("depart", s.job === "seat" && won, 2.4);
  run("open", s.opened, 0.9);
  run("share", s.job === "lamp" && won, 1.3);
  run("grow", s.job === "size" && won, 0.9);
  if (s.right) pose.pull = Math.min(1, pose.pull + dt / 1.5);
  pose.r += (el(s.look).radius - pose.r) * (1 - Math.exp(-9 * dt));
  pose.wet = pose.wet.map((t, i) => (has(s.dropped, i + 1) ? Math.min(9, Math.max(0, t) + dt) : -1));
  if (ui.bench) ui.bench.t = Math.min(1, ui.bench.t + dt / 1.7);
}

// ---------- panel ----------
const ROMAN_A = ["IA", "IIA", "IIIA", "IVA", "VA", "VIA", "VIIA", "VIIIA"];
/** Hands-on moves of the job as buttons, so that everything can be done from the keyboard too. */
function movesOf(s) {
  const p = phase(s);
  if (p === "swap") return [{ id: `swap-${s.cardA}-${s.cardB}`, label: `Đổi chỗ ${el(s.cardA).symbol} và ${el(s.cardB).symbol}`, off: s.cardA === s.cardB }];
  if (p === "ride") return [{ id: `sit-${s.car}${s.chair}`, label: `Mời khách vào toa ${s.car}, ghế ${ROMAN_A[s.chair - 1]}`, off: isTaken(s, s.car, s.chair) }];
  if (s.job === "lamp" && p === "test") return [{ id: `test-${s.probe}`, label: `Thử mẫu ${el(s.probe).symbol}` }];
  if (p === "predict") return [2, 3, 4].map(n => ({ id: `hands-${n}`, label: `Giữ được ${n} H`, off: s.arms === n }));
  if (p === "rank") return setOf(s).filter(z => !has(s.rank, z)).map(z => ({ id: `rank-${z}`, label: `Xếp ${el(z).symbol} vào chỗ ${listOf(s.rank).length + 1}` }));
  if (s.job === "water" && (p === "drop" || p === "last")) return batchOf(s).items.map((z, i) => ({ id: `drop-${i + 1}`, label: `Thả ${el(z).symbol} vào nước` })).filter((_, i) => canDrop(s, i));
  if (p === "strong" || p === "weak") return [{ id: `tug-${s.rival}`, label: `Cho ${el(s.rival).symbol} ra kéo`, off: s.rival === (p === "strong" ? s.top : s.low) }];
  return [];
}
/** A group of buttons that follows the state. */
const buttonGroup = listFor => ({
  type: "custom",
  render(node, api) {
    let shown = "";
    return () => {
      const list = listFor(api.state), key = JSON.stringify(list);
      node.hidden = !list.length;
      if (key === shown) return;
      const focus = node.contains(document.activeElement) ? document.activeElement.dataset.id : null;
      shown = key;
      node.replaceChildren(...list.map(b => { const n = document.createElement("button"); n.type = "button"; n.textContent = b.label; n.dataset.id = b.id; if (b.main) n.className = "primary"; n.disabled = !!b.off; n.addEventListener("click", () => act(api.state, api, b.id)); return n; }));
      if (focus) (node.querySelector(`[data-id="${focus}"]:not(:disabled)`) ?? node.querySelector("button:not(:disabled)"))?.focus();
    };
  },
});
const speech = { type: "custom", render(node, api) { const q = document.createElement("p"); q.className = "hint"; q.style.margin = "0"; q.setAttribute("aria-live", "polite"); node.append(q); return () => { const t = talk(api.state).text; if (q.textContent !== t) q.textContent = t; }; } };
const pick = (list, name) => list.map(z => ({ value: z, label: name(el(z)) }));
const named = e => `${e.symbol}, ${calledVi(e)}`;
const inJob = (job, ...phases) => s => s.job === job && (!phases.length || phases.includes(phase(s)));
const lookGuard = s => { const z = s.look, last = listOf(s.seen); if (!lookAt(s, z)) s.look = last.at(-1) ?? 11; };

mount({
  slug: "bang-tuan-hoan",
  version: "1.0.0",
  title: "Bảng tuần hoàn các nguyên tố hóa học",
  hint: "Lên tàu đêm cùng Mendeleev: đoán trước, rồi kéo lá bài, hành khách, mẫu chất, thanh đồng trên bàn để kiểm tra. Chạm vào toa tàu dưới cùng để đổi việc.",
  initialState,
  sanitize,
  transport: false,
  step,
  draw,
  pointer,
  controls: [
    { type: "select", key: "job", label: "Việc đang làm", options: JOB_IDS.map(id => ({ value: id, label: `${JOBS[id].label} (${JOBS[id].grade.toLowerCase()})` })), onChange(s) { startJob(s, s.job); restage(s); } },
    speech,
    buttonGroup(s => { const q = question(s); return q ? q.options.map(o => ({ id: `say-${o.value}`, label: `Đoán: ${o.label}` })) : actions(s); }),
    { type: "slider", key: "row", label: "Số lá mỗi hàng", min: ROW_MIN, max: ROW_MAX, step: 1, visible: inJob("sort"), disabled: s => s.g1 === "none", format: v => `${v} lá`, onCommit(s, api) { judge(s, api); } },
    { type: "select", key: "cardA", label: "Đổi chỗ lá thứ nhất", options: pick(DECK, named), visible: inJob("sort", "swap") },
    { type: "select", key: "cardB", label: "với lá thứ hai", options: pick(DECK, named), visible: inJob("sort", "swap") },
    { type: "select", key: "car", label: "Toa (chu kì)", options: [1, 2, 3, 4].map(n => ({ value: n, label: `Toa ${n}` })), visible: inJob("seat", "ride") },
    { type: "select", key: "chair", label: "Ghế (nhóm)", options: ROMAN_A.map((t, i) => ({ value: i + 1, label: `Ghế ${t}` })), visible: inJob("seat", "ride") },
    { type: "select", key: "probe", label: "Mẫu đem thử", options: pick(SAMPLES, named), visible: inJob("lamp", "test") },
    { type: "select", key: "rival", label: "Người ra kéo", options: pick(TEAM.filter(z => el(z).en != null), named), visible: inJob("tug", "strong", "weak") },
    buttonGroup(movesOf),
    ...LAMP_ROWS.map(row => ({ type: "slider", key: `l${row}`, label: `Đường ranh ở chu kì ${row}`, min: 0, max: 7, step: 1, visible: inJob("lamp", "test"), format: v => (v ? `sau ${v} mẫu` : "trước mẫu đầu"), onChange(s) { s.checked = false; } })),
    { type: "slider", key: "mass", label: "Đoán khối lượng nguyên tử", min: GAP_MASS.min, max: GAP_MASS.max, step: 1, visible: inJob("gap", "predict"), format: v => (v > GAP_MASS.min ? `${num(v)} amu` : "chưa đoán") },
    { type: "slider", key: "dens", label: "Đoán khối lượng riêng", min: GAP_DENS.min, max: GAP_DENS.max, step: 0.1, visible: inJob("gap", "predict"), format: v => (v > GAP_DENS.min ? `${num(v)} g/cm³` : "chưa đoán"), onChange(s) { s.dens = Math.round(s.dens * 10) / 10; } },
    { type: "slider", key: "look", label: "Kính ngắm: số hiệu nguyên tử", min: 3, max: 20, step: 1, visible: inJob("size", "walk", "walk2"), format: v => `${v}, ${el(v).symbol}`, onChange: lookGuard, onCommit(s, api) { api.emit("atom-measured", { z: s.look, radius: el(s.look).radius, seen: listOf(s.seen).length }, "result"); judge(s, api); } },
    { type: "slider", key: "pick", label: "Ô đang chọn: số hiệu nguyên tử", min: 1, max: ALL, step: 1, visible: inJob("board"), format: v => `${v}, ${el(v).symbol}`, onChange(s) { if (!cracked(s)) s.answered = 0; showPick(s); }, onCommit(s, api) { const e = el(s.pick); api.emit("select-element", { z: e.z, period: e.period, column: e.column }, "action"); } },
    { type: "heading", label: "Đổi bộ khác", visible: s => ["seat", "gap", "size", "water", "board"].includes(s.job) },
    { type: "select", key: "trip", label: "Chuyến khách", options: [1, 2, 3].map(n => ({ value: n, label: `Chuyến ${n}` })), visible: inJob("seat"), onChange(s) { startJob(s, "seat"); restage(s); } },
    { type: "select", key: "hole", label: "Ô trống cần đoán", options: Object.entries(HOLES).map(([value, h]) => ({ value, label: `Giữa ${el(h.up).symbol} và ${el(h.down).symbol}` })), visible: s => s.job === "gap" && s.g1 === "p", onChange(s) { chooseHole(s, s.hole); wake(s).pose.open = 0; } },
    { type: "select", key: "set", label: "Bốn nguyên tử để xếp", options: SETS.map((list, i) => ({ value: i + 1, label: [...list].sort((a, b) => a - b).map(z => el(z).symbol).join(", ") })), visible: inJob("size", "rank", "misrank", "won"), onChange(s) { s.rank = ""; wake(s).pose.grow = 0; } },
    { type: "select", key: "batch", label: "Bộ kim loại", options: Object.entries(BATCHES).map(([value, b]) => ({ value, label: b.label })), visible: inJob("water"), onChange(s) { startJob(s, "water"); restage(s); } },
    { type: "select", key: "riddle", label: "Câu đố", options: [...RIDDLES.map((r, i) => ({ value: i + 1, label: `Câu đố ${i + 1}` })), { value: 0, label: "Xem bảng tự do" }], visible: inJob("board"), onChange(s) { takeRiddle(s, s.riddle); } },
    { type: "select", key: "layer", label: "Tô màu bảng theo", options: PROPERTIES.map(p => ({ value: p.id, label: p.unit ? `${p.label} (${p.unit})` : p.label })), visible: inJob("board", "free") },
  ],
  readouts: [["Đang xem", "place"], ["Số đo", "value"], ["Việc đã xong", "done"]].map(([label, key]) => ({ label, value: s => facts(s)[key] })),
});
