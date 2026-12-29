import { mount, fmt, clamp } from "../../kit/v1/kit.js";
import {
  BENCH, RANGE, FILM, CLOTH, EYE_X, PICTURES, LENS_TYPES, MISSIONS, MISSION_IDS, RUMOURS,
  initialState, sanitize, focalLength, objectDistance, screenDistance, imageDistance, magnification, describe, pointHeight, imagePoint,
  rayAt, principalRays, diameterOf, coverOf, openTop, openShare, openSpots, gathered, onScreen, isSharp, glow, look, isVirtual, probeHits,
  lensHidden, moveTo, setProbe, len, tell, kindText, formula, where, imageData, startMission, missionMet,
  rumourPhase, rumourTold, guessNo, allRumours, setRumour, countTry, canAnswer, focalChoices, answerFocal, nextMystery,
} from "./model.js";

const FONT = 'system-ui, -apple-system, "Segoe UI", Roboto, sans-serif';
const TAU = Math.PI * 2;
const CREAM = "#fff3d9";
const INK = "#47141f";
const GOLD = "#f0b84a";
const CRIMSON = "#a81f31";
const VIOLET = "#d3b0ff";
const RAY = { 1: "#ff9a84", 2: "#8fe8a6", 3: "#9fd2ff" };
const DEPTH = { x: 0.34, y: 0.16 }; // oblique drawing: how far 1 cm across the bench goes right and down
const PARTS = ["film", "lens", "screen"];
const PART_NAME = { film: "Phim", lens: "Kính", screen: "Màn" };
const rnd = (a, b) => { const v = Math.sin(a * 12.9898 + b * 78.233) * 43758.5453; return v - Math.floor(v); };
const bitOf = id => 1 << MISSION_IDS.indexOf(id);

// ---------- small drawing helpers ----------
function rr(ctx, x, y, w, h, r) { ctx.beginPath(); ctx.roundRect(x, y, w, h, Math.min(r, w / 2, h / 2)); }
function seg(ctx, x1, y1, x2, y2, color, width = 2, dash = []) {
  ctx.strokeStyle = color; ctx.lineWidth = width; ctx.setLineDash(dash);
  ctx.beginPath(); ctx.moveTo(x1, y1); ctx.lineTo(x2, y2); ctx.stroke(); ctx.setLineDash([]);
}
function dot(ctx, x, y, r, color) { ctx.fillStyle = color; ctx.beginPath(); ctx.arc(x, y, r, 0, TAU); ctx.fill(); }
const setFont = (ctx, size, weight) => { ctx.font = `${weight} ${size}px ${FONT}`; };

/** One line; shrinks to `max` px wide. Returns its width. */
function txt(ctx, text, x, y, { size = 14, weight = 600, color = CREAM, align = "left", halo, max } = {}) {
  setFont(ctx, size, weight);
  let wide = ctx.measureText(text).width;
  if (max && wide > max) { size *= max / wide; setFont(ctx, size, weight); wide = max; }
  ctx.textAlign = align; ctx.textBaseline = "middle";
  if (halo) { ctx.strokeStyle = halo; ctx.lineWidth = Math.max(2.5, size * 0.3); ctx.lineJoin = "round"; ctx.strokeText(text, x, y); }
  ctx.fillStyle = color; ctx.fillText(text, x, y);
  return wide;
}
function wrap(ctx, text, w) {
  const lines = [];
  let line = "";
  for (const word of text.split(" ")) {
    const next = line ? `${line} ${word}` : word;
    if (line && ctx.measureText(next).width > w) { lines.push(line); line = word; } else line = next;
  }
  if (line) lines.push(line);
  return lines;
}
/** Wrapped text that shrinks until it fits in `lines` lines; centred on y. */
function para(ctx, text, x, y, w, { size = 14, min = 8, lines = 2, weight = 600, color = CREAM, align = "left", lead = 1.22, middle = true } = {}) {
  let rows;
  for (; ; size -= 0.5) {
    setFont(ctx, size, weight);
    rows = wrap(ctx, text, w);
    if ((rows.length <= lines && rows.every(r => ctx.measureText(r).width <= w)) || size <= min) break;
  }
  ctx.fillStyle = color; ctx.textAlign = align; ctx.textBaseline = "middle";
  const step = size * lead;
  const y0 = middle ? y - ((rows.length - 1) * step) / 2 : y + size / 2;
  rows.forEach((r, i) => ctx.fillText(r, x, y0 + i * step));
  return rows.length * step;
}

// ---------- layout ----------
function geo(view) {
  const { w, h } = view;
  const small = w < 600 || h < 500;
  const foot = small ? 13 : 20;
  const head = small ? 55 : 86;
  const tick = { y: head + (small ? 4 : 8), h: small ? 27 : 36 };
  const top = tick.y + tick.h + (small ? 4 : 8);
  const rows = small ? 60 : 82;
  const x0 = small ? 15 : 34;
  const sx = (w - 2 * x0) / BENCH.length;
  const rest = h - foot - top;
  const tall = small && rest > 1.45 * w; // a narrow, high stage: the cards go under the big screen
  const sy = Math.max(3, Math.min((tall ? 2.8 : small ? 2.05 : 1.85) * sx, (rest * 0.6 - rows) / 16.2)); // heights are drawn larger than lengths
  const benchH = 16.2 * sy + rows;
  const hall = { y: top, h: rest - benchH }; // the audience's part
  const cs = Math.min((hall.h - (tall ? 160 : small ? 15 : 34)) / 12.5, (w * (tall ? 0.86 : small ? 0.4 : 0.44)) / 16.5); // px per cm on the big screen
  const cloth = { w: CLOTH.w * cs, h: CLOTH.h * cs };
  cloth.x = (w - cloth.w) / 2;
  cloth.y = hall.y + (hall.h - (tall ? 150 : small ? 9 : 24) - cloth.h) / 2;
  const axis = top + hall.h + 8.2 * sy;
  const rail = axis + 7.9 * sy;
  const gh = small ? 23 : 28;
  const rowA = rail + (small ? 8 : 14);
  const rowB = rowA + gh + (small ? 2 : 5);
  return { w, h, small, tall, foot, head, tick, top, hall, cs, cloth, axis, rail, rowA, rowB, gh, x0, sx, sy, X: x => x0 + x * sx, Y: y => axis - y * sy };
}
const gripRect = (g, part, x) => {
  const gw = g.small ? 34 : part === "lens" ? 72 : 64;
  return { x: clamp(g.X(x) - gw / 2, 2, g.w - gw - 2), y: part === "lens" ? g.rowB : g.rowA, w: gw, h: g.gh };
};
const sideCard = (g, right) => {
  if (g.tall) return { x: right ? g.w / 2 + 4 : 8, y: g.cloth.y + g.cloth.h + 12, w: g.w / 2 - 12, h: 112 };
  const pad = g.small ? 6 : 16;
  const w = Math.min(g.cloth.x - 2 * pad, g.small ? 130 : 236);
  const h = Math.min(g.small ? 100 : 212, g.hall.h - (g.small ? 10 : 34));
  const mid = g.cloth.x / 2;
  return { x: right ? g.w - mid - w / 2 : mid - w / 2, y: g.cloth.y + (g.small ? 0 : 10), w, h };
};

/** Values on their way to the state, so that everything glides. */
function wake(s) {
  s._t ??= 0;
  s._tries ??= [];
  s._v ??= { ...goals(s) };
  return s;
}
const goals = s => ({ film: s.film, lens: s.lens, screen: s.screen, cover: coverOf(s), diameter: diameterOf(s), probe: s.probe, stow: s.screenOn ? 0 : 1, flip: s.turned ? 1 : 0 });
/** The state as it is drawn right now. */
const shown = s => { const v = s._v; return { ...s, film: v.film, lens: v.lens, screen: Math.max(v.screen, v.lens + 1), cover: v.cover, diameter: v.diameter, probe: v.probe }; };
const live = s => ({ tries: s._tries?.length ?? 0, wrong: s._wrong });

const coverShown = s => s.mission === "none" || (s.mission === "rumour" && s.rumourNo === 1);
const probeShown = s => s.mission === "ghost" && !s.screenOn && isVirtual(s);
const filmShown = s => s.source === "slide";

/** Buttons drawn in the scene. Each does exactly what its twin in the panel does. */
function buttons(s, g) {
  const out = [];
  const r = g.small ? 9.5 : 14;
  const step = r * 2 + (g.small ? 4 : 8);
  [...MISSION_IDS, "none"].forEach((id, i, all) => out.push({ id: `mission-${id}`, kind: "badge", mission: id, n: i + 1, x: g.w - (g.small ? 7 : 20) - r - (all.length - 1 - i) * step, y: g.small ? 13 : 21, r }));
  const card = sideCard(g, false);
  const bh = g.small ? 22 : 32;
  const side = (id, text) => out.push({ id, kind: "side", text, x: card.x + (g.small ? 4 : 18), y: card.y + card.h - bh - (g.small ? 4 : 10), w: card.w - (g.small ? 8 : 36), h: bh });
  if (s.mission === "mystery") { if (!s.solved) side("source", filmShown(s) ? "Chiếu cảnh ở xa" : "Dùng lại phim"); }
  else if (filmShown(s)) side("turn", "↻ Quay phim");

  const list = [];
  const add = (id, text, more) => list.push({ id, text, kind: "ticket", ...more });
  if (s.mission === "rumour") {
    const phase = rumourPhase(s);
    const R = RUMOURS[s.rumourNo - 1];
    if (phase === "ask") R.options.forEach((text, i) => add(`guess-${"abc"[i]}`, text, { guess: "abc"[i] }));
    else if (phase === "test" && R.go && !goDone(s)) add("go", R.go, { gold: true });
    else if (phase === "told") add("next", nextLabel(s), { gold: true });
  } else if (s.mission === "mystery") {
    if (s.solved) { add("next", "Đo chiếc kính khác", { gold: true }); add("mission-none-2", "Chiếu tự do", { mission: "none" }); }
    else if (canAnswer(s)) focalChoices(s).forEach(v => add(`answer-${v}`, g.small ? `f = ${fmt(v)}` : `f = ${fmt(v)} cm`, { focal: v }));
  } else if (s.mission === "none") {
    add("type", `${g.small ? "Dùng" : "Đổi sang"} kính ${s.lensType === "converging" ? "phân kì" : "hội tụ"}`);
    add("stow", s.screenOn ? "Cất màn" : "Dựng màn");
    add("source", filmShown(s) ? "Cảnh ở xa" : "Dùng phim");
  } else {
    if (missionMet(s)) add("next", nextLabel(s), { gold: true });
    else if (s.mission === "ghost") add("stow", s.screenOn ? "Cất màn, nhìn qua kính" : "Dựng màn lại", { gold: s.screenOn });
  }
  const gap = g.small ? 5 : 14;
  const full = g.w - (g.small ? 12 : 60);
  const tw = Math.min((full - gap * (list.length - 1)) / Math.max(1, list.length), g.small ? 190 : list.length > 3 ? 150 : 250);
  const from = (g.w - tw * list.length - gap * (list.length - 1)) / 2;
  list.forEach((b, i) => out.push({ ...b, x: from + i * (tw + gap), y: g.tick.y, w: tw, h: g.tick.h }));
  return out;
}
const goDone = s => [s.cover >= 0.4, s.diameter >= 9, !s.screenOn][s.rumourNo - 1] ?? true;
const nextLabel = s => {
  if (s.mission === "rumour") return allRumours(s) ? "Sang việc 2" : "Nghe tin đồn khác";
  if (s.mission === "mystery") return "Đo chiếc kính khác";
  return `Sang việc ${MISSION_IDS.indexOf(s.mission) + 2}`;
};
const inside = (b, p, grow = 0) =>
  b.kind === "badge" ? Math.hypot(p.x - b.x, p.y - b.y) <= b.r + 2 + grow : p.x >= b.x - grow && p.x <= b.x + b.w + grow && p.y >= b.y - grow && p.y <= b.y + b.h + grow;

/** What can be grabbed at p: { part }, nearest first. */
function grabAt(s, g, p) {
  const v = s._v;
  const reach = g.small ? 17 : 22;
  if (probeShown(s)) {
    const q = probeSpot(s, g);
    if (Math.hypot(p.x - q.x, p.y - q.y) <= reach + 3) return "probe";
  }
  if (coverShown(s)) {
    const q = blindSpot(s, g);
    if (Math.hypot(p.x - q.x, p.y - q.y) <= reach - 2) return "cover";
  }
  const parts = PARTS.filter(k => (k === "film" ? filmShown(s) : k === "screen" ? s.screenOn : true));
  for (const k of parts) if (inside({ ...gripRect(g, k, v[k]) }, p, 4)) return k;
  if (p.y < g.Y(8) || p.y > g.rowB + g.gh + 6) return null;
  const near = parts.map(k => ({ k, off: Math.abs(p.x - g.X(v[k])) })).sort((a, b) => a.off - b.off)[0];
  return near && near.off <= (g.small ? 20 : 34) ? near.k : null;
}
const blindSpot = (s, g) => { const v = shown(s); return { x: g.X(v.lens), y: g.Y(openTop(v)) - (v.cover < 0.02 ? (g.small ? 3 : 5) : 0) }; };
const probeSpot = (s, g) => ({ x: g.X(s._v.lens - s._v.probe), y: g.Y(6.9) });

// ---------- what the learner does (scene and panel share these) ----------
/** A change is finished: report the image once, then see whether something has been achieved. */
function settle(s, api, moved) {
  wake(s);
  if (s.mission === "rumour" && s.rumourNo === 5 && s.screenOn) countTry(s._tries, screenDistance(s));
  const data = imageData(s);
  const key = JSON.stringify(data);
  if (s._sent !== key) { s._sent = key; api.emit("image", data, "result"); }
  if (moved) s._idle = 0;
  judge(s, api);
}
function judge(s, api) {
  if (s.mission === "rumour") {
    if (rumourTold(s) || !RUMOURS[s.rumourNo - 1].met(s, s._tries.length)) return;
    s.busted |= 1 << (s.rumourNo - 1);
    const guess = guessNo(s);
    const right = guess === RUMOURS[s.rumourNo - 1].truth;
    api.emit("rumour-tested", { rumour: s.rumourNo, guess, correct: right ? 1 : 0 }, "result");
    if (right && !(s.done & 1)) api.emit("prediction-correct", { rumour: s.rumourNo }, "goal");
    cheer(s, false);
  }
  if (s.mission === "none" || !missionMet(s) || s.done & bitOf(s.mission)) return;
  s.done |= bitOf(s.mission);
  api.emit("mission-done", { mission: MISSION_IDS.indexOf(s.mission) + 1 }, "goal");
  cheer(s, true);
}
const cheer = (s, big) => { s._party = { t: 0, big }; };
const fresh = s => { s._party = null; s._tries = []; s._wrong = null; s._sent = null; };
const param = (s, api, key) => api.emit("param", { key, value: s[key] }, "param");

function pickMission(s, id) { startMission(s, id); fresh(s); }
function chooseGuess(s, api, value) {
  s.guess = value;
  param(s, api, "guess");
}
function goTest(s, api) {
  if (s.rumourNo === 1) { s.cover = 0.5; api.emit("covered", { cover: s.cover }, "action"); }
  if (s.rumourNo === 2) { s.diameter = 10; api.emit("lens-swapped", { diameter: s.diameter }, "action"); }
  if (s.rumourNo === 3) return stowScreen(s, api, false);
  settle(s, api);
}
function stowScreen(s, api, on = !s.screenOn) {
  s.screenOn = on;
  if (on) moveTo(s, "screen", s.screen);
  api.emit("screen-put", { on: on ? 1 : 0 }, "action");
  settle(s, api);
}
function turnFilm(s, api) {
  s.turned = !s.turned;
  api.emit("film-turned", { turned: s.turned ? 1 : 0 }, "action");
  settle(s, api);
}
function setSource(s, api, value) {
  s.source = value;
  s._wrong = null;
  if (value === "slide") moveTo(s, "film", s.film);
  param(s, api, "source");
  settle(s, api);
}
function setType(s, api, value) {
  s.lensType = value;
  param(s, api, "lensType");
  settle(s, api);
}
function giveAnswer(s, api, v) {
  if (!canAnswer(s)) return;
  s.answer = v;
  const right = answerFocal(s, v);
  s._wrong = right ? null : v;
  api.emit("focal-answered", { answer: v, correct: right ? 1 : 0 }, "result");
  if (right) judge(s, api);
}
function goNext(s, api) {
  if (s.mission === "rumour" && !allRumours(s)) { let n = 1; while (s.busted & (1 << (n - 1))) n++; setRumour(s, n); fresh(s); return api.emit("rumour-opened", { rumour: n }, "action"); }
  if (s.mission === "mystery") { nextMystery(s); fresh(s); return api.emit("lens-changed", { lens: s.mysteryNo }, "action"); }
  pickMission(s, [...MISSION_IDS, "none"][MISSION_IDS.indexOf(s.mission) + 1]);
  param(s, api, "mission");
}
function press(s, api, b) {
  if (b.mission) { pickMission(s, b.mission); return param(s, api, "mission"); }
  if (b.guess) return chooseGuess(s, api, b.guess);
  if (b.focal) return giveAnswer(s, api, b.focal);
  ({ go: goTest, next: goNext, stow: stowScreen, turn: turnFilm, source: () => setSource(s, api, filmShown(s) ? "far" : "slide"), type: () => setType(s, api, s.lensType === "converging" ? "diverging" : "converging") })[b.id]?.(s, api);
}

// ---------- the films (original drawings, 480 × 360) ----------
const sheet = (w, h) => { const c = document.createElement("canvas"); c.width = Math.max(1, Math.round(w)); c.height = Math.max(1, Math.round(h)); return c; };
const star = (c, x, y, r, n = 5, inner = 0.45) => { c.beginPath(); for (let i = 0; i < n * 2; i++) { const a = -Math.PI / 2 + (i * Math.PI) / n, q = i % 2 ? r * inner : r; c.lineTo(x + q * Math.cos(a), y + q * Math.sin(a)); } c.closePath(); c.fill(); };
const PAINT = {
  rooster(c) {
    const sky = c.createLinearGradient(0, 0, 0, 360);
    sky.addColorStop(0, "#ffb84d"); sky.addColorStop(0.65, "#ffe9a8"); sky.addColorStop(1, "#fff6d6");
    c.fillStyle = sky; c.fillRect(0, 0, 480, 360);
    c.save(); c.translate(96, 104); c.fillStyle = "#ff7a2f";
    for (let i = 0; i < 12; i++) { c.rotate(TAU / 12); c.beginPath(); c.moveTo(-8, -58); c.lineTo(8, -58); c.lineTo(0, -84); c.fill(); }
    c.beginPath(); c.arc(0, 0, 48, 0, TAU); c.fill(); c.fillStyle = "#ffa64a"; c.beginPath(); c.arc(0, 0, 35, 0, TAU); c.fill(); c.restore();
    c.fillStyle = "#5fb36a"; c.beginPath(); c.moveTo(0, 300); c.quadraticCurveTo(130, 262, 270, 300); c.quadraticCurveTo(400, 328, 480, 288); c.lineTo(480, 360); c.lineTo(0, 360); c.fill();
    c.fillStyle = "#3d9152"; c.beginPath(); c.moveTo(0, 332); c.quadraticCurveTo(240, 298, 480, 336); c.lineTo(480, 360); c.lineTo(0, 360); c.fill();
    // legs
    c.strokeStyle = "#e08a1c"; c.lineWidth = 9; c.lineCap = "round"; c.lineJoin = "round";
    for (const x of [262, 296]) { c.beginPath(); c.moveTo(x, 268); c.lineTo(x + 3, 318); c.moveTo(x - 14, 322); c.lineTo(x + 3, 316); c.lineTo(x + 22, 322); c.stroke(); }
    // tail feathers
    [["#14635a", 96, 96], ["#1f8a76", 78, 142], ["#d2402c", 90, 184], ["#1b7567", 118, 60], ["#f0972a", 112, 222]].forEach(([color, x, y]) => {
      c.fillStyle = color; c.beginPath(); c.moveTo(214, 222); c.quadraticCurveTo(168, y - 26, x, y); c.quadraticCurveTo(140, y + 34, 206, 246); c.closePath(); c.fill();
    });
    // body, neck
    c.fillStyle = "#c93a28"; c.beginPath(); c.moveTo(186, 216); c.quadraticCurveTo(206, 296, 284, 290); c.quadraticCurveTo(362, 280, 362, 204); c.quadraticCurveTo(360, 152, 344, 116); c.lineTo(304, 122); c.quadraticCurveTo(296, 184, 248, 194); c.quadraticCurveTo(214, 200, 186, 216); c.fill();
    c.fillStyle = "#f2a531"; c.beginPath(); c.moveTo(302, 118); c.lineTo(346, 112); c.quadraticCurveTo(368, 168, 364, 214); c.lineTo(346, 196); c.lineTo(336, 222); c.lineTo(320, 196); c.lineTo(302, 216); c.lineTo(296, 188); c.quadraticCurveTo(306, 160, 302, 118); c.fill();
    c.fillStyle = "#7d1d1b"; c.beginPath(); c.moveTo(210, 224); c.quadraticCurveTo(250, 204, 298, 228); c.quadraticCurveTo(282, 268, 240, 262); c.quadraticCurveTo(220, 254, 210, 224); c.fill();
    c.strokeStyle = "#f2a531"; c.lineWidth = 5; for (const k of [0, 1, 2]) { c.beginPath(); c.moveTo(232 + k * 16, 226 + k * 2); c.quadraticCurveTo(242 + k * 14, 246, 262 + k * 10, 250 - k * 4); c.stroke(); }
    // head
    c.fillStyle = "#e02d24"; for (const [x, y, q] of [[300, 66, 15], [320, 52, 18], [342, 62, 15]]) { c.beginPath(); c.arc(x, y, q, 0, TAU); c.fill(); }
    c.fillStyle = "#f2a531"; c.beginPath(); c.arc(324, 94, 31, 0, TAU); c.fill();
    c.fillStyle = "#ffd24a"; c.beginPath(); c.moveTo(350, 78); c.lineTo(396, 72); c.lineTo(356, 95); c.fill(); c.beginPath(); c.moveTo(352, 98); c.lineTo(384, 106); c.lineTo(350, 110); c.fill();
    c.fillStyle = "#e02d24"; c.beginPath(); c.ellipse(348, 126, 10, 17, 0.2, 0, TAU); c.fill();
    c.fillStyle = "#fff"; c.beginPath(); c.arc(332, 88, 9, 0, TAU); c.fill(); c.fillStyle = "#2a1015"; c.beginPath(); c.arc(334, 88, 5, 0, TAU); c.fill();
  },
  carp(c) {
    const sky = c.createLinearGradient(0, 0, 0, 360);
    sky.addColorStop(0, "#1c4f8f"); sky.addColorStop(1, "#3f9fb8");
    c.fillStyle = sky; c.fillRect(0, 0, 480, 360);
    c.fillStyle = "#fff0b0"; c.beginPath(); c.arc(366, 92, 58, 0, TAU); c.fill(); c.fillStyle = "#f3dc8c"; for (const [x, y, r] of [[350, 76, 11], [384, 104, 15], [352, 116, 7]]) { c.beginPath(); c.arc(x, y, r, 0, TAU); c.fill(); }
    c.fillStyle = "#fff"; for (const [x, y] of [[52, 46], [120, 84], [214, 40], [266, 92], [40, 142]]) star(c, x, y, 9, 4, 0.3);
    c.fillStyle = "#ff7f36"; // tail, body
    c.beginPath(); c.moveTo(112, 262); c.quadraticCurveTo(70, 238, 44, 206); c.quadraticCurveTo(40, 254, 66, 276); c.quadraticCurveTo(44, 300, 60, 336); c.quadraticCurveTo(96, 314, 128, 288); c.fill();
    c.beginPath(); c.moveTo(108, 270); c.quadraticCurveTo(150, 150, 292, 118); c.quadraticCurveTo(344, 110, 356, 142); c.quadraticCurveTo(354, 176, 310, 208); c.quadraticCurveTo(214, 280, 122, 290); c.closePath(); c.fill();
    c.fillStyle = "#e4502a"; c.beginPath(); c.moveTo(174, 174); c.quadraticCurveTo(196, 104, 276, 96); c.quadraticCurveTo(262, 116, 274, 124); c.quadraticCurveTo(214, 138, 174, 174); c.fill();
    c.beginPath(); c.moveTo(250, 236); c.quadraticCurveTo(262, 284, 304, 292); c.quadraticCurveTo(302, 248, 288, 216); c.fill();
    c.strokeStyle = "#ffd98a"; c.lineWidth = 6; c.lineCap = "round"; for (let i = 0; i < 4; i++) for (let j = 0; j < 3; j++) { const x = 168 + i * 32 + j * 14, y = 236 - i * 22 + j * 14 - 14; c.beginPath(); c.arc(x, y, 12, -0.9, 1.1); c.stroke(); }
    c.fillStyle = "#fff"; c.beginPath(); c.arc(322, 142, 11, 0, TAU); c.fill(); c.fillStyle = "#1a1022"; c.beginPath(); c.arc(325, 142, 6, 0, TAU); c.fill();
    c.strokeStyle = "#ffe2a6"; c.lineWidth = 5; c.beginPath(); c.moveTo(352, 156); c.quadraticCurveTo(376, 164, 380, 182); c.stroke();
    c.fillStyle = "#1d6a98"; for (let k = 0; k < 7; k++) { c.beginPath(); c.arc(k * 80 + 6, 352, 50, 0, TAU); c.fill(); }
    c.strokeStyle = "#d9f4ff"; c.lineWidth = 6; for (let k = 0; k < 7; k++) { c.beginPath(); c.arc(k * 80 + 6, 352, 34, Math.PI * 1.1, Math.PI * 1.9); c.stroke(); }
  },
  hello(c) {
    c.fillStyle = "#fff1cc"; c.fillRect(0, 0, 480, 360);
    c.fillStyle = "#e6482e"; c.fillRect(0, 0, 480, 26);
    for (let k = 0; k < 8; k++) { c.fillStyle = ["#e6482e", "#f4a12f", "#2f9c8a"][k % 3]; c.beginPath(); c.moveTo(k * 60, 26); c.lineTo(k * 60 + 60, 26); c.lineTo(k * 60 + 30, 66); c.fill(); }
    c.textAlign = "center"; c.textBaseline = "middle"; c.lineJoin = "round";
    const word = (text, y, colors) => {
      c.font = `900 104px ${FONT}`;
      const widths = [...text].map(ch => c.measureText(ch).width + 6);
      let x = 240 - widths.reduce((a, b) => a + b, 0) / 2;
      [...text].forEach((ch, i) => { c.fillStyle = colors[i % colors.length]; c.fillText(ch, x + widths[i] / 2, y); x += widths[i]; });
    };
    word("XIN", 140, ["#c0282c", "#e07a1b", "#1f8a76"]);
    word("CHÀO", 258, ["#1f6fb0", "#c0282c", "#1f8a76", "#e07a1b"]);
    c.fillStyle = "#f4a12f"; for (const [x, y] of [[60, 128], [424, 116], [50, 214], [436, 206]]) star(c, x, y, 20);
    c.fillStyle = "#2f9c8a"; c.fillRect(0, 330, 480, 30);
  },
  far(c) {
    const sky = c.createLinearGradient(0, 0, 0, 260);
    sky.addColorStop(0, "#2c2a63"); sky.addColorStop(0.7, "#c65a5e"); sky.addColorStop(1, "#ffb066");
    c.fillStyle = sky; c.fillRect(0, 0, 480, 262);
    c.fillStyle = "#fff"; for (const [x, y] of [[60, 40], [150, 72], [410, 50], [340, 96], [230, 30]]) star(c, x, y, 7, 4, 0.3);
    c.fillStyle = "rgba(255,240,170,.75)"; c.beginPath(); c.moveTo(250, 104); c.lineTo(0, 60); c.lineTo(0, 138); c.fill();
    c.fillStyle = "#2b5e86"; c.fillRect(0, 258, 480, 102);
    c.strokeStyle = "#ffcf90"; c.lineWidth = 5; for (const [x, y, q] of [[40, 290, 60], [150, 318, 80], [30, 342, 50]]) { c.beginPath(); c.moveTo(x, y); c.lineTo(x + q, y); c.stroke(); }
    c.fillStyle = "#3a2440"; c.beginPath(); c.moveTo(180, 300); c.quadraticCurveTo(260, 226, 350, 236); c.quadraticCurveTo(430, 244, 480, 280); c.lineTo(480, 360); c.lineTo(170, 360); c.fill();
    c.fillStyle = "#fff3df"; c.beginPath(); c.moveTo(232, 250); c.lineTo(246, 126); c.lineTo(286, 126); c.lineTo(300, 250); c.fill();
    c.fillStyle = "#d8412f"; for (const [y, a, b] of [[146, 243.5, 288.5], [188, 239, 293], [230, 234.5, 297.5]]) { c.beginPath(); c.moveTo(a, y); c.lineTo(b, y); c.lineTo(b + 2, y + 20); c.lineTo(a - 2, y + 20); c.fill(); }
    c.fillStyle = "#ffe27a"; c.fillRect(248, 92, 36, 34); c.fillStyle = "#3a2440"; c.fillRect(240, 122, 52, 8); c.beginPath(); c.moveTo(240, 92); c.lineTo(266, 62); c.lineTo(292, 92); c.fill();
  },
};
const sprites = {};
const spriteOf = s => {
  const id = s.source === "far" ? "far" : s.picture;
  if (!sprites[id]) { sprites[id] = sheet(480, 360); PAINT[id](sprites[id].getContext("2d")); }
  return sprites[id];
};

/**
 * The light on a plane, on black. Every spot of the open lens throws the whole picture; their average is what
 * we see, so the blur and the effect of the blind come out of the geometry.
 * o = { scale (− = upside down), shift, spots, size (widest extent of the spots), px (per cm), dpr, w, h (px), spin }.
 */
const stores = {};
const fitTo = (c, w, h) => { if (c.width !== w || c.height !== h) { c.width = w; c.height = h; } return c; };
function superpose(name, s, o) {
  const key = [s.source, s.picture, o.w, o.h, o.scale.toFixed(4), o.shift.toFixed(4), o.spin.toFixed(3), o.tag].join();
  const st = (stores[name] ??= { one: sheet(1, 1), src: sheet(1, 1), mix: [], up: [] });
  if (st.key === key) return st.out;
  st.key = key;
  const spread = Math.abs(o.shift) * o.size * o.px;
  const angle = (o.scale < 0 ? Math.PI : 0) + o.spin;
  st.out = spread > 24 && o.spots.length ? smear(st, s, o, spread, angle) : pile(st, s, o, spread, angle);
  return st.out;
}
/** A small blur: average 2^levels pictures in pairs, pairs of pairs…, so rounding to 8 bits favours none of them. */
function pile(st, s, o, spread, angle) {
  const q = spread < 4 ? o.dpr : 1, k0 = o.px * q;
  const W = Math.ceil(o.w * q), H = Math.ceil(o.h * q);
  const b = fitTo(st.one, W, H).getContext("2d");
  const pw = FILM.w * Math.abs(o.scale) * k0, ph = FILM.h * Math.abs(o.scale) * k0;
  const list = o.spots;
  const levels = !list.length || spread < 0.6 ? 0 : spread < 2 ? 3 : spread < 7 ? 4 : spread < 14 ? 5 : 6;
  const middle = { across: 0, up: list.reduce((m, p) => m + p.up, 0) / (list.length || 1) };
  const sprite = spriteOf(s), held = [];
  let out = st.one;
  b.imageSmoothingQuality = "high";
  for (let i = 0; i < 1 << levels; i++) {
    const p = levels ? list[Math.floor(((i + 0.5) * list.length) / (1 << levels))] : middle;
    b.setTransform(1, 0, 0, 1, 0, 0); b.fillStyle = "#000"; b.fillRect(0, 0, W, H);
    if (list.length) {
      b.translate(W / 2 + p.across * o.shift * k0, H / 2 - p.up * o.shift * k0);
      b.rotate(angle);
      b.drawImage(sprite, -pw / 2, -ph / 2, pw, ph);
    }
    let from = st.one;
    for (let k = 0; k <= levels && levels; k++) {
      const m = fitTo((st.mix[k] ??= sheet(1, 1)), W, H).getContext("2d");
      m.globalAlpha = held[k] ? 0.5 : 1;
      m.drawImage(from, 0, 0);
      held[k] = !held[k];
      if (held[k]) break;
      from = out = st.mix[k];
    }
  }
  return out;
}
/** Size of one picture compared with the patch over which all of them are spread, at most 1. */
const shareOf = o => Math.min(1, (FILM.w * FILM.h * o.scale ** 2) / (0.785 * (o.shift * o.size) ** 2 + 1e-9));
/** A wide blur: few pixels are enough, summed exactly. Thin light is drawn stronger so that it can be seen at all. */
function smear(st, s, o, spread, angle) {
  const W = 4 * Math.ceil((o.w * Math.max(14 / spread, 0.045)) / 4), H = (W * 3) / 4; // cells that fit the 16 × 12 cm cloth exactly
  const k0 = (o.px * W) / o.w;
  const pw = FILM.w * Math.abs(o.scale) * k0, ph = FILM.h * Math.abs(o.scale) * k0;
  const w = Math.ceil(pw) + 3, h = Math.ceil(ph) + 3;
  const c = fitTo(st.src, w, h).getContext("2d", { willReadFrequently: true });
  c.setTransform(1, 0, 0, 1, 0, 0); c.fillStyle = "#000"; c.fillRect(0, 0, w, h);
  c.translate(w / 2, h / 2); c.rotate(angle); c.imageSmoothingQuality = "high"; c.drawImage(spriteOf(s), -pw / 2, -ph / 2, pw, ph);
  const src = c.getImageData(0, 0, w, h).data;
  const sum = new Float32Array((W + 2) * (H + 2) * 3), row = (W + 2) * 3; // one spare cell all round: a sample beside the cloth still shares into its first cells
  const list = o.spots;
  for (const p of list) {
    const ox = W / 2 + p.across * o.shift * k0 - w / 2, oy = H / 2 - p.up * o.shift * k0 - h / 2;
    const ix = Math.floor(ox), iy = Math.floor(oy), fx = ox - ix, fy = oy - iy;
    const a = (1 - fx) * (1 - fy), b = fx * (1 - fy), e = (1 - fx) * fy, f = fx * fy;
    for (let y = Math.max(0, -iy - 1); y < h && y + iy < H; y++) for (let x = Math.max(0, -ix - 1); x < w && x + ix < W; x++) {
      const i = (y * w + x) * 4, j = (y + iy + 1) * row + (x + ix + 1) * 3;
      for (let k = 0; k < 3; k++) { const v = src[i + k]; sum[j + k] += v * a; sum[j + k + 3] += v * b; sum[j + k + row] += v * e; sum[j + k + row + 3] += v * f; }
    }
  }
  const share = shareOf(o);
  const gain = share ** -0.62 / list.length;
  const out = fitTo(st.one, W, H), a = out.getContext("2d"), image = a.createImageData(W, H);
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
    const i = (y * W + x) * 4, j = (y + 1) * row + (x + 1) * 3;
    image.data[i] = sum[j] * gain; image.data[i + 1] = sum[j + 1] * gain; image.data[i + 2] = sum[j + 2] * gain; image.data[i + 3] = 255;
  }
  a.setTransform(1, 0, 0, 1, 0, 0); a.putImageData(image, 0, 0);
  // enlarge by doubling: smooth, where one big step would show the pixels
  let last = out;
  for (let n = 0; last.width < o.w && n < 6; n++) {
    const big = fitTo((st.up[n] ??= sheet(1, 1)), last.width * 2, last.height * 2);
    big.getContext("2d").drawImage(last, 0, 0, big.width, big.height);
    last = big;
  }
  return last;
}
const screenDpr = () => Math.min(2, window.devicePixelRatio || 1);
const spinOf = s => (s._v.flip % 2) * Math.PI;
function clothLight(s, v, g) {
  const o = onScreen(v);
  return superpose("cloth", s, { scale: -o.scale, shift: o.shift, spots: openSpots(v, clamp(48 / shareOf({ ...o, size: diameterOf(v) }), 48, 2400)), size: diameterOf(v), px: g.cs, dpr: screenDpr(), w: g.cloth.w, h: g.cloth.h, spin: s.source === "far" ? 0 : spinOf(s), tag: `${v.cover.toFixed(3)}/${diameterOf(v).toFixed(2)}` });
}

// ---------- the hall ----------
const hallCache = {};
function drawHall(ctx, g) {
  const dpr = Math.min(2, window.devicePixelRatio || 1);
  const key = [g.w, g.h, dpr].join();
  if (hallCache.key !== key) {
    hallCache.key = key;
    hallCache.c = sheet(g.w * dpr, g.h * dpr);
    const c = hallCache.c.getContext("2d");
    c.scale(dpr, dpr);
    paintHall(c, g);
  }
  ctx.drawImage(hallCache.c, 0, 0, g.w, g.h);
}
function paintHall(c, g) {
  const bottom = g.hall.y + g.hall.h; // where the stage meets the workbench
  const wall = c.createLinearGradient(0, 0, 0, g.h);
  wall.addColorStop(0, "#4a1524"); wall.addColorStop(0.5, "#32101d"); wall.addColorStop(1, "#1c0a14");
  c.fillStyle = wall; c.fillRect(0, 0, g.w, g.h);
  // velvet curtains on both sides of the screen
  const fold = g.small ? 13 : 30;
  for (const side of [0, 1]) {
    const inner = (g.tall ? g.w * 0.2 : g.cloth.x) - (g.small ? 5 : 14);
    for (let x = 0; x < inner; x += fold) {
      const a = side ? g.w - x - fold : x;
      const v = c.createLinearGradient(a, 0, a + fold, 0);
      v.addColorStop(0, "#7c1527"); v.addColorStop(0.35, "#c4303f"); v.addColorStop(0.6, "#a11f31"); v.addColorStop(1, "#650f20");
      const cut = Math.min(fold, inner - x);
      c.fillStyle = v; c.fillRect(side ? g.w - x - cut : x, g.head - 4, cut, bottom - g.head + 4);
    }
    const shade = c.createLinearGradient(0, g.head, 0, bottom);
    shade.addColorStop(0, "rgba(25,5,12,.55)"); shade.addColorStop(0.35, "rgba(25,5,12,.05)"); shade.addColorStop(1, "rgba(25,5,12,.62)");
    c.fillStyle = shade; c.fillRect(side ? g.w - inner : 0, g.head - 4, inner, bottom - g.head + 4);
  }
  // scalloped valance
  const n = g.small ? 9 : 11, sw = g.w / n, vy = g.head - 4, vh = g.small ? 26 : 34;
  for (let i = 0; i < n; i++) {
    const v = c.createLinearGradient(0, vy, 0, vy + vh + 10);
    v.addColorStop(0, "#8c1829"); v.addColorStop(1, "#c5313f");
    c.fillStyle = v; c.beginPath(); c.moveTo(i * sw, vy); c.lineTo((i + 1) * sw, vy); c.lineTo((i + 1) * sw, vy + vh * 0.55); c.quadraticCurveTo((i + 0.5) * sw, vy + vh * 1.45, i * sw, vy + vh * 0.55); c.fill();
    c.strokeStyle = GOLD; c.lineWidth = g.small ? 1.5 : 3; c.beginPath(); c.moveTo((i + 1) * sw, vy + vh * 0.55); c.quadraticCurveTo((i + 0.5) * sw, vy + vh * 1.45, i * sw, vy + vh * 0.55); c.stroke();
  }
  // edge of the stage, then the dark room behind the workbench
  c.fillStyle = "#7a4226"; c.fillRect(0, bottom - (g.small ? 5 : 12), g.w, g.small ? 5 : 12);
  c.fillStyle = "#a96534"; c.fillRect(0, bottom - (g.small ? 5 : 12), g.w, g.small ? 1.5 : 3);
  const room = c.createLinearGradient(0, bottom, 0, g.rail);
  room.addColorStop(0, "#160810"); room.addColorStop(1, "#2b1019");
  c.fillStyle = room; c.fillRect(0, bottom, g.w, g.rail - bottom);
  // workbench
  const wood = c.createLinearGradient(0, g.rail, 0, g.h);
  wood.addColorStop(0, "#7b4526"); wood.addColorStop(0.3, "#5c301b"); wood.addColorStop(1, "#3c1d12");
  c.fillStyle = wood; c.fillRect(0, g.rail, g.w, g.h - g.rail);
  c.strokeStyle = "rgba(255,200,140,.07)"; c.lineWidth = 1.5;
  for (let i = 0; i < 5; i++) { const y = g.rail + 18 + i * (g.small ? 11 : 15); c.beginPath(); c.moveTo(0, y); c.bezierCurveTo(g.w * 0.3, y + 5, g.w * 0.6, y - 6, g.w, y + 2); c.stroke(); }
  // brass rail with a ruler
  const rh = g.small ? 7 : 12;
  const brass = c.createLinearGradient(0, g.rail, 0, g.rail + rh);
  brass.addColorStop(0, "#ffe6a3"); brass.addColorStop(0.4, "#d79b36"); brass.addColorStop(1, "#8a5a1a");
  c.fillStyle = brass; rr(c, g.X(0) - (g.small ? 9 : 16), g.rail, g.X(100) - g.X(0) + (g.small ? 18 : 32), rh, rh / 2); c.fill();
  c.strokeStyle = "#4d2b0c"; c.lineWidth = 1;
  for (let x = 0; x <= 100; x += g.small ? 5 : 1) { const L = x % 10 ? (x % 5 ? 0.3 : 0.5) : 0.9; c.beginPath(); c.moveTo(g.X(x), g.rail + 1); c.lineTo(g.X(x), g.rail + 1 + rh * L); c.stroke(); }
}

const MOODS = { sharp: "happy", twist: "tilt", blur: "lean", dark: "calm" };
function drawAudience(ctx, s, g, mood) {
  const n = 7;
  const r = clamp(g.cs * 0.75, 6, 16);
  const y0 = g.hall.y + g.hall.h - (g.small ? 4 : 5);
  const span = g.cloth.w * (g.small ? 0.98 : 1.06);
  ctx.save(); ctx.beginPath(); ctx.rect(0, 0, g.w, y0 + (g.small ? 1 : 2)); ctx.clip();
  for (let i = 0; i < n; i++) {
    const x = g.w / 2 + ((i + 0.5) / n - 0.5) * span;
    const t = s._t * 3 + i * 1.7;
    const hop = mood === "happy" ? Math.abs(Math.sin(t * 1.4)) * r * 0.35 : 0;
    const y = y0 - r * (0.55 + rnd(i, 3) * 0.3) - hop;
    ctx.save(); ctx.translate(x, y);
    ctx.rotate(mood === "tilt" ? 0.5 + rnd(i, 5) * 0.25 + Math.sin(t) * 0.05 : mood === "lean" ? Math.sin(t * 0.6) * 0.14 : Math.sin(t * 0.4) * 0.05);
    ctx.fillStyle = ["#2f6f68", "#c77b2b", "#71407a", "#3d5f9c"][i % 4]; rr(ctx, -r * 1.05, r * 0.7, r * 2.1, r * 1.6, r * 0.7); ctx.fill();
    ctx.fillStyle = "#e3a87c"; ctx.beginPath(); ctx.arc(-r * 0.92, r * 0.1, r * 0.22, 0, TAU); ctx.arc(r * 0.92, r * 0.1, r * 0.22, 0, TAU); ctx.fill();
    const hair = ["#2a1418", "#4a2618", "#1f1420", "#3a1c12"][(i * 3) % 4];
    ctx.fillStyle = hair; ctx.beginPath(); ctx.arc(0, 0, r, 0, TAU); ctx.fill();
    if (i % 3 === 1) { ctx.beginPath(); ctx.arc(-r * 0.95, -r * 0.55, r * 0.42, 0, TAU); ctx.arc(r * 0.95, -r * 0.55, r * 0.42, 0, TAU); ctx.fill(); }
    if (i % 3 === 2) { ctx.fillStyle = "#d9b23c"; ctx.beginPath(); ctx.arc(0, -r * 0.2, r * 0.98, Math.PI, TAU); ctx.fill(); }
    ctx.strokeStyle = "rgba(255,210,150,.35)"; ctx.lineWidth = g.small ? 1 : 2; ctx.beginPath(); ctx.arc(0, 0, r * 0.94, Math.PI * 1.15, Math.PI * 1.85); ctx.stroke();
    if (mood === "happy" && i % 2 === 0) { ctx.strokeStyle = "#e3a87c"; ctx.lineWidth = r * 0.34; ctx.lineCap = "round"; const up = r * (1.3 + Math.sin(t * 2) * 0.2); ctx.beginPath(); ctx.moveTo(-r * 0.95, r * 0.9); ctx.lineTo(-r * 1.25, -up * 0.7); ctx.moveTo(r * 0.95, r * 0.9); ctx.lineTo(r * 1.25, -up * 0.7); ctx.stroke(); }
    ctx.restore();
  }
  ctx.restore();
}

/** The frame to compare the picture with, as a multiple of the film. */
function targetOf(s) {
  if (s.mission === "twin") return { k: 1, text: "cỡ phim" };
  if (s.mission === "double") return { k: 2, text: "gấp đôi phim" };
  if (s.mission === "rumour" && s.rumourNo <= 2) return { k: 2, text: "cỡ ảnh lúc đầu" };
  if (s.mission === "none" && filmShown(s)) return { k: 1, text: "cỡ phim" };
  return null;
}
function drawCloth(ctx, s, v, g) {
  const { x, y, w, h } = g.cloth;
  const b = g.small ? 3 : 8;
  ctx.fillStyle = "#5a2f1a"; rr(ctx, x - b, y - b, w + 2 * b, h + 2 * b, g.small ? 3 : 6); ctx.fill();
  ctx.strokeStyle = GOLD; ctx.lineWidth = g.small ? 1 : 2; ctx.stroke();
  const cloth = ctx.createLinearGradient(x, y, x, y + h);
  cloth.addColorStop(0, "#3b3135"); cloth.addColorStop(1, "#2a2126");
  ctx.fillStyle = cloth; ctx.fillRect(x, y, w, h);
  const light = clothLight(s, v, g);
  ctx.save(); ctx.beginPath(); ctx.rect(x, y, w, h); ctx.clip();
  ctx.globalCompositeOperation = "lighter"; ctx.globalAlpha = glow(v); ctx.imageSmoothingQuality = "high";
  ctx.drawImage(light, x, y, w, h);
  ctx.restore();
  const t = targetOf(s);
  if (t) {
    const tw = FILM.w * t.k * g.cs, th = FILM.h * t.k * g.cs, cx = x + w / 2, cy = y + h / 2;
    ctx.strokeStyle = "rgba(30,8,14,.6)"; ctx.lineWidth = g.small ? 3 : 5; ctx.strokeRect(cx - tw / 2, cy - th / 2, tw, th);
    ctx.strokeStyle = "#ffd45e"; ctx.lineWidth = g.small ? 1.6 : 2.5; ctx.setLineDash(g.small ? [5, 4] : [10, 7]); ctx.strokeRect(cx - tw / 2, cy - th / 2, tw, th); ctx.setLineDash([]);
    txt(ctx, t.text, cx, cy - th / 2 - (g.small ? 6 : 11), { size: g.small ? 8.5 : 13, weight: 700, color: "#ffe39a", align: "center", halo: "rgba(40,12,20,.8)" });
  }
}
/** Looking through the lens from the end of the bench. */
function drawLook(ctx, s, v, g) {
  const cx = g.cloth.x + g.cloth.w / 2, cy = g.cloth.y + g.cloth.h / 2;
  const px = g.cloth.h / 12.4;
  const R = (diameterOf(v) / 2) * px;
  const o = look(v);
  ctx.fillStyle = "rgba(14,5,10,.82)"; rr(ctx, g.cloth.x - (g.small ? 3 : 8), g.cloth.y - (g.small ? 3 : 8), g.cloth.w + (g.small ? 6 : 16), g.cloth.h + (g.small ? 6 : 16), g.small ? 5 : 10); ctx.fill();
  const size = 12.4 * px;
  const spots = Array.from({ length: 24 }, (_, i) => { const r = 0.5 * Math.sqrt((i + 0.5) / 24), a = i * 2.39996; return { across: r * Math.cos(a), up: r * Math.sin(a) }; });
  const light = superpose("look", s, { scale: clamp(o.scale, -60, 60), shift: o.blur, spots, size: 1, px, dpr: screenDpr(), w: size, h: size, spin: s.source === "far" ? 0 : spinOf(s), tag: "eye" });
  ctx.save(); ctx.beginPath(); ctx.arc(cx, cy, R, 0, TAU); ctx.clip();
  ctx.fillStyle = "#23101a"; ctx.fillRect(cx - R, cy - R, 2 * R, 2 * R);
  ctx.globalCompositeOperation = "lighter"; ctx.globalAlpha = 0.92; ctx.imageSmoothingQuality = "high"; ctx.drawImage(light, cx - size / 2, cy - size / 2, size, size);
  ctx.globalCompositeOperation = "source-over"; ctx.globalAlpha = 1;
  const top = cy - openTop(v) * px;
  if (coverOf(v) > 0.001) { ctx.fillStyle = "#120509"; ctx.fillRect(cx - R, cy - R, 2 * R, top - cy + R); }
  const shine = ctx.createLinearGradient(cx - R, cy - R, cx + R, cy + R);
  shine.addColorStop(0, "rgba(255,255,255,.22)"); shine.addColorStop(0.35, "rgba(255,255,255,0)"); shine.addColorStop(1, "rgba(160,200,255,.12)");
  ctx.fillStyle = shine; ctx.fillRect(cx - R, cy - R, 2 * R, 2 * R);
  ctx.restore();
  for (const [q, color, lw] of [[R + (g.small ? 2.5 : 6), "#8a5a1a", g.small ? 5 : 12], [R + (g.small ? 2.5 : 6), GOLD, g.small ? 3 : 8], [R + (g.small ? 1.5 : 4), "#ffeab0", g.small ? 1 : 2]]) { ctx.strokeStyle = color; ctx.lineWidth = lw; ctx.beginPath(); ctx.arc(cx, cy, q, 0, TAU); ctx.stroke(); }
}

function panelBox(ctx, r, small) {
  ctx.fillStyle = "rgba(28,8,16,.72)"; rr(ctx, r.x, r.y, r.w, r.h, small ? 7 : 12); ctx.fill();
  ctx.strokeStyle = "rgba(240,184,74,.55)"; ctx.lineWidth = small ? 1 : 1.5; ctx.stroke();
}
/** Left: the film itself, drawn to the same scale as the picture on the big screen. */
function drawFilmCard(ctx, s, g) {
  const r = sideCard(g, false);
  panelBox(ctx, r, g.small);
  const cx = r.x + r.w / 2;
  const far = !filmShown(s);
  const k = Math.min(1, (r.w - 12) / (FILM.w * g.cs), (r.h - (g.small ? 46 : 92)) / (FILM.h * g.cs));
  const w = FILM.w * g.cs * k, h = FILM.h * g.cs * k;
  const cy = r.y + (g.small ? 17 : 36) + h / 2;
  txt(ctx, far ? "Ngoài cửa sổ, rất xa" : g.small ? "Phim cao 4 cm" : "Tấm phim, cao 4 cm", cx, r.y + (g.small ? 8.5 : 18), { size: g.small ? 9.5 : 14, weight: 700, color: "#ffe6b0", align: "center", max: r.w - 8 });
  ctx.save(); ctx.translate(cx, cy); if (!far) ctx.rotate(spinOf(s));
  const b = g.small ? 2 : 5;
  ctx.fillStyle = far ? "#6b3a20" : "#1a0b10"; ctx.fillRect(-w / 2 - b, -h / 2 - b, w + 2 * b, h + 2 * b);
  ctx.imageSmoothingQuality = "high"; ctx.drawImage(spriteOf(s), -w / 2, -h / 2, w, h);
  if (far) { ctx.strokeStyle = "#6b3a20"; ctx.lineWidth = b; ctx.beginPath(); ctx.moveTo(0, -h / 2); ctx.lineTo(0, h / 2); ctx.moveTo(-w / 2, 0); ctx.lineTo(w / 2, 0); ctx.stroke(); }
  ctx.restore();
}
/** Right: the image in words, sharpness and light. */
function drawInfo(ctx, s, v, g) {
  const r = sideCard(g, true);
  panelBox(ctx, r, g.small);
  const pad = g.small ? 6 : 14, x = r.x + pad, w = r.w - 2 * pad;
  const st = where(s);
  const o = onScreen(v);
  const known = kindText(s);
  const size = g.small ? 9.5 : 14, step = g.small ? 11.5 : 19;
  let y = r.y + (g.small ? 9 : 18);
  const say = (text, color = CREAM, weight = 600, big = 0) => { txt(ctx, text, x, y, { size: size + big, weight, color, max: w }); y += step + big; };
  const words = known && (st === "sharp" || st === "stowed" || st === "virtual" || st === "infinity") ? known : null;
  if (st === "dark") say("Không có ánh sáng", "#ffb3a6", 700);
  else if (words) { say(words[0], "#ffd66b", 800, g.small ? 0.5 : 2); words.slice(1).forEach(t => say(t)); }
  else { say("Trên màn: ảnh nhòe", "#ffb3a6", 700); say(`vết nhòe ${o.blur > 9.95 ? "trên 10" : fmt(Math.max(0.3, o.blur), 1)} cm`); if (!g.small) say("rõ nét khi dưới 0,25 cm", "#d9b9a6", 500); }
  const bar = (label, value, color, right) => {
    const bh = g.small ? 4.5 : 8;
    txt(ctx, label, x, y, { size: g.small ? 8.5 : 12, weight: 600, color: "#ecd2bd" });
    txt(ctx, right, x + w, y, { size: g.small ? 8.5 : 12, weight: 700, color: CREAM, align: "right" });
    y += g.small ? 7 : 11;
    ctx.fillStyle = "rgba(255,255,255,.14)"; rr(ctx, x, y, w, bh, bh); ctx.fill();
    if (value > 0.01) { ctx.fillStyle = color; rr(ctx, x, y, w * clamp(value, 0.03, 1), bh, bh); ctx.fill(); }
    y += bh + (g.small ? 6.5 : 13);
  };
  // a short card keeps the bar that matters here, and drops the formula
  const each = g.small ? 18 : 32;
  const room = Math.floor((r.y + r.h - y + (g.small ? 4 : 6)) / each);
  const light = s.mission === "rumour" && s.rumourNo <= 2;
  const net = s.screenOn && st !== "dark" && (room >= 2 || !light);
  const lit = !net || room >= 2;
  const f = !g.small && (words || st === "sharp") && r.y + r.h - y >= 2 * each + 24 ? formula(s) : null;
  y = Math.max(y, r.y + r.h - each * (net + lit) - (g.small ? 1 : 4) - (f ? 26 : 0));
  if (net) bar("Độ nét", 1 - clamp(o.blur / 5, 0, 1), st === "sharp" ? "#7fe39a" : "#ff9a84", st === "sharp" ? "rõ" : "nhòe");
  if (lit) bar(g.small ? "Sáng" : "Ánh sáng qua kính", gathered(v), "#ffd45e", `${fmt(gathered(s) * 100, 0)} %`);
  if (f) txt(ctx, f, r.x + r.w / 2, r.y + r.h - 15, { size: 13.5, weight: 700, color: "#ffe6b0", align: "center", max: w });
}

// ---------- the workbench ----------
/** Draw in the plane of a stand: u to the right and v up, seen along the light, in units of cm × px. */
function inPlane(ctx, g, x, draw, px = 1) {
  ctx.save();
  ctx.transform((DEPTH.x * g.sy) / px, (DEPTH.y * g.sy) / px, 0, g.sy / px, g.X(x), g.axis);
  draw(); ctx.restore();
}
function post(ctx, g, x, from) {
  const w = g.small ? 3 : 6;
  const m = ctx.createLinearGradient(g.X(x) - w / 2, 0, g.X(x) + w / 2, 0);
  m.addColorStop(0, "#ffe3a0"); m.addColorStop(0.5, "#c78d30"); m.addColorStop(1, "#7a4c14");
  ctx.fillStyle = m; ctx.fillRect(g.X(x) - w / 2, from, w, g.rail - from + 1);
  ctx.fillStyle = "#c78d30"; rr(ctx, g.X(x) - w * 1.8, g.rail - w * 0.8, w * 3.6, w, 2); ctx.fill();
}
function drawFilmStand(ctx, s, g) {
  const x = s._v.film, X = g.X(x), sy = g.sy;
  post(ctx, g, x, g.Y(-2.2));
  // lamp behind the film
  const lx = X - (g.small ? 11 : 30), lw = g.small ? 8 : 22, lh = 2.6 * sy;
  const halo = ctx.createRadialGradient(X - (g.small ? 5 : 12), g.axis, 1, X - (g.small ? 5 : 12), g.axis, 5.2 * sy);
  halo.addColorStop(0, "rgba(255,214,120,.55)"); halo.addColorStop(1, "rgba(255,190,90,0)");
  ctx.fillStyle = halo; ctx.fillRect(X - 6 * sy, g.axis - 6 * sy, 12 * sy, 12 * sy);
  ctx.fillStyle = "#8a5a1a"; rr(ctx, lx - lw, g.axis - lh / 2, lw, lh, g.small ? 2 : 6); ctx.fill();
  ctx.fillStyle = "#d79b36"; rr(ctx, lx - lw, g.axis - lh / 2, lw, lh * 0.3, g.small ? 2 : 6); ctx.fill();
  ctx.fillStyle = "#fff2c0"; ctx.beginPath(); ctx.ellipse(lx, g.axis, g.small ? 2 : 5, lh * 0.36, 0, 0, TAU); ctx.fill();
  inPlane(ctx, g, x, () => {
    ctx.fillStyle = "#1a0b10"; ctx.fillRect(-3.1, -2.45, 6.2, 4.9);
    ctx.strokeStyle = "#c78d30"; ctx.lineWidth = 0.16; ctx.strokeRect(-3.1, -2.45, 6.2, 4.9);
    ctx.rotate(spinOf(s)); ctx.imageSmoothingQuality = "high"; ctx.drawImage(spriteOf(s), -FILM.w / 2, -FILM.h / 2, FILM.w, FILM.h);
  });
}
function drawWindow(ctx, s, g) {
  const w = g.small ? 26 : 62, h = 15 * g.sy;
  ctx.fillStyle = "#6b3a20"; rr(ctx, -4, g.axis - h / 2 - 5, w + 8, h + 10, 4); ctx.fill();
  ctx.save(); ctx.beginPath(); ctx.rect(0, g.axis - h / 2, w, h); ctx.clip(); ctx.drawImage(spriteOf(s), 214, 0, 104, 360, -2, g.axis - h / 2, w + 4, h); ctx.restore();
  for (const k of [-0.25, 0, 0.25]) seg(ctx, 0, g.axis + k * h, w, g.axis + k * h, "#6b3a20", g.small ? 2 : 5);
}
function lensPath(ctx, s, v, g) {
  // the lens cut along the axis: thick in the middle when converging, thin when diverging
  const R = (diameterOf(v) / 2) * g.sy, X = g.X(v.lens);
  const strong = lensHidden(s) ? 0.6 : clamp(9 / Math.abs(focalLength(s)), 0.45, 1.1);
  const bulge = (g.small ? 5 : 13) * strong, rim = g.small ? 1.6 : 3;
  ctx.beginPath();
  if (lensHidden(s) || focalLength(s) > 0) { ctx.moveTo(X, g.axis - R); ctx.quadraticCurveTo(X + bulge * 2, g.axis, X, g.axis + R); ctx.quadraticCurveTo(X - bulge * 2, g.axis, X, g.axis - R); }
  else {
    const e = rim + bulge * 0.75;
    ctx.moveTo(X - e, g.axis - R); ctx.lineTo(X + e, g.axis - R); ctx.quadraticCurveTo(X - e * 0.35 + rim, g.axis, X + e, g.axis + R); ctx.lineTo(X - e, g.axis + R); ctx.quadraticCurveTo(X + e * 0.35 - rim, g.axis, X - e, g.axis - R);
  }
  ctx.closePath();
}
const ring = (ctx, g, X, R, from, to) => { ctx.beginPath(); ctx.ellipse(X, g.axis, R * DEPTH.x, R, 0, from, to); };
function drawLens(ctx, s, v, g) {
  const X = g.X(v.lens), R = (diameterOf(v) / 2) * g.sy, b = g.small ? 2 : 4.5;
  post(ctx, g, v.lens, g.axis + R);
  ring(ctx, g, X, R, 0, TAU); ctx.fillStyle = "rgba(170,215,255,.13)"; ctx.fill();
  if (coverOf(v) > 0.004) {
    ctx.save(); ring(ctx, g, X, R, 0, TAU); ctx.clip();
    ctx.fillStyle = "#0d0407"; ctx.fillRect(X - R, g.axis - R, 2 * R, g.Y(openTop(v)) - g.axis + R);
    ctx.fillStyle = "rgba(255,210,140,.1)"; for (let y = g.axis - R + 3; y < g.Y(openTop(v)); y += g.small ? 4 : 8) ctx.fillRect(X - R, y, 2 * R, 1);
    ctx.restore();
  }
  ctx.save(); ctx.beginPath(); ctx.rect(0, g.Y(openTop(v)), g.w, g.h); ctx.clip();
  lensPath(ctx, s, v, g);
  const glass = ctx.createLinearGradient(X - 12, 0, X + 12, 0);
  glass.addColorStop(0, "rgba(190,230,255,.42)"); glass.addColorStop(0.5, "rgba(230,246,255,.7)"); glass.addColorStop(1, "rgba(150,200,240,.4)");
  ctx.fillStyle = glass; ctx.fill(); ctx.strokeStyle = "rgba(235,248,255,.95)"; ctx.lineWidth = g.small ? 1 : 1.6; ctx.stroke(); ctx.restore();
  ring(ctx, g, X, R + b / 2, 0, TAU); ctx.strokeStyle = "#8a5a1a"; ctx.lineWidth = b + 1; ctx.stroke();
  ring(ctx, g, X, R + b / 2, 0, TAU); ctx.strokeStyle = GOLD; ctx.lineWidth = b; ctx.stroke();
  if (lensHidden(s)) { dot(ctx, X, g.axis, g.small ? 9 : 17, "#5b2a86"); txt(ctx, "?", X, g.axis + 1, { size: g.small ? 13 : 24, weight: 800, align: "center" }); }
}
function drawScreenStand(ctx, s, v, g) {
  const x = v.screen, up = 1 - s._v.stow;
  if (up < 0.02) return;
  post(ctx, g, x, g.Y(-6.2 * up));
  ctx.save();
  ctx.globalAlpha = clamp(up * 1.4, 0, 1);
  const light = clothLight(s, v, g);
  inPlane(ctx, g, x, () => {
    ctx.transform(1, 0, 0, up, 0, 0);
    ctx.fillStyle = "#5a2f1a"; ctx.fillRect(-8.35, -6.35, 16.7, 12.7);
    ctx.fillStyle = "#3a3034"; ctx.fillRect(-8, -6, 16, 12);
    ctx.globalCompositeOperation = "lighter"; ctx.globalAlpha *= glow(v); ctx.drawImage(light, -8, -6, 16, 12);
    ctx.globalCompositeOperation = "source-over"; ctx.globalAlpha = 1; ctx.strokeStyle = GOLD; ctx.lineWidth = 0.12; ctx.strokeRect(-8.35, -6.35, 16.7, 12.7);
  });
  ctx.restore();
}
function drawEye(ctx, s, g) {
  const a = clamp(s._v.stow * 1.5 - 0.5, 0, 1);
  if (a <= 0) return;
  const k = g.small ? 0.62 : 1.25, x = g.X(EYE_X), y = g.axis;
  ctx.save(); ctx.globalAlpha = a; ctx.translate(x, y); ctx.scale(k, k);
  ctx.fillStyle = "#fff8ea"; ctx.beginPath(); ctx.moveTo(-14, 0); ctx.quadraticCurveTo(0, -15, 15, -3); ctx.quadraticCurveTo(6, 13, -14, 0); ctx.fill();
  ctx.strokeStyle = "#ffd9b0"; ctx.lineWidth = 3; ctx.lineCap = "round"; ctx.beginPath(); ctx.moveTo(-15, 0); ctx.quadraticCurveTo(0, -17, 17, -4); ctx.stroke();
  dot(ctx, -5, -1.5, 5.6, "#6d3f22"); dot(ctx, -7, -1.5, 2.8, "#160709"); dot(ctx, -8, -3.4, 1.3, "#fff"); ctx.restore();
}

function arrowOn(ctx, x1, y1, x2, y2, at, color, size) {
  const a = Math.atan2(y2 - y1, x2 - x1), x = x1 + (x2 - x1) * at, y = y1 + (y2 - y1) * at;
  ctx.fillStyle = color; ctx.beginPath(); ctx.moveTo(x + Math.cos(a) * size, y + Math.sin(a) * size); ctx.lineTo(x + Math.cos(a + 2.5) * size, y + Math.sin(a + 2.5) * size); ctx.lineTo(x + Math.cos(a - 2.5) * size, y + Math.sin(a - 2.5) * size); ctx.fill();
}
/** Are the rays to be extended backwards, and how far? */
function backTo(s, v) {
  if (!isVirtual(v) || lensHidden(s)) return 0;
  if (s.mission === "ghost") return s.screenOn ? 0 : v.probe;
  return s.mission === "none" || (s.mission === "rumour" && s.rumourNo === 5 && rumourTold(s)) || s.mission === "mystery" ? -imageDistance(v) : 0;
}
function drawLight(ctx, s, v, g) {
  const L = v.lens, d = objectDistance(v), hidden = lensHidden(s);
  const far = !filmShown(s);
  const from = pointHeight(v);
  const stop = s.screenOn ? screenDistance(v) : 0;
  const edge = (g.w - g.X(L)) / g.sx + 1;
  const bottom = g.hall.y + g.hall.h;
  ctx.save(); ctx.beginPath(); ctx.rect(0, bottom, g.w, g.rail - bottom); ctx.clip();
  const beam = v.rays === "both" || v.rays === "beam";
  const three = v.rays === "both" || v.rays === "three";
  if (beam && openShare(v) > 1e-6) {
    const R = diameterOf(v) / 2;
    const [a, b] = [rayAt(v, openTop(v)), rayAt(v, -R)];
    const back = far ? L + g.x0 / g.sx + 1 : d;
    const end = stop || edge;
    const fillTo = (x, y) => ctx.lineTo(g.X(L + x), g.Y(y));
    const warm = ctx.createLinearGradient(g.X(L - back), 0, g.X(L), 0);
    warm.addColorStop(0, "rgba(255,226,140,.5)"); warm.addColorStop(1, "rgba(255,214,120,.2)");
    ctx.fillStyle = warm; ctx.beginPath(); fillTo(-back, a.y - a.before * back); fillTo(0, a.y); fillTo(0, b.y); fillTo(-back, b.y - b.before * back); ctx.fill();
    if (!hidden) { ctx.fillStyle = "rgba(255,218,125,.27)"; ctx.beginPath(); fillTo(0, a.y); fillTo(end, a.y + a.slope * end); fillTo(end, b.y + b.slope * end); fillTo(0, b.y); ctx.fill(); }
  }
  if (three && Math.abs(from) > 1e-9) {
    const back = backTo(s, v);
    const wide = g.small ? 1.4 : 2.2;
    const f = focalLength(v);
    const rays = principalRays(v).filter(r => !hidden || r.n === 2);
    const tall = Math.max(...rays.map(r => (r.hits ? 0 : Math.abs(r.y))), 0);
    if (tall && !hidden) seg(ctx, g.X(L), g.Y(-tall - 0.6), g.X(L), g.Y(tall + 0.6), "rgba(255,240,215,.4)", 1, [2, 4]);
    for (const r of rays) {
      const color = RAY[r.n], lit = r.hits && r.open;
      const start = far ? L + g.x0 / g.sx + 1 : d;
      const P = (x, y) => [g.X(L + x), g.Y(y)];
      const [x1, y1] = P(-start, r.y - r.before * start), [x2, y2] = P(0, r.y);
      seg(ctx, x1, y1, x2, y2, color, wide, r.hits ? [] : [5, 5]);
      arrowOn(ctx, x1, y1, x2, y2, 0.55, color, g.small ? 4 : 7);
      if (hidden) continue;
      const yEnd = stop ? r.y + r.slope * stop : 0;
      const end = stop && Math.abs(yEnd) <= CLOTH.h / 2 ? stop : edge;
      const [x3, y3] = P(end, r.y + r.slope * end);
      ctx.globalAlpha = lit ? 1 : 0.75;
      seg(ctx, x2, y2, x3, y3, color, wide, lit ? [] : [5, 5]);
      arrowOn(ctx, x2, y2, x3, y3, clamp(12 / end, 0.12, 0.4), color, g.small ? 4 : 7);
      ctx.globalAlpha = 1;
      if (back) { const [x4, y4] = P(-back, r.y - r.slope * back); seg(ctx, x2, y2, x4, y4, color, wide * 0.8, [3, 4]); if (s.mission === "ghost") dot(ctx, x4, y4, g.small ? 2.4 : 4, color); }
      // ray 3 is aimed at F: show the part of the line that is only construction
      if (r.n === 3 && !far && (f < 0 || d < f)) { const [xf, yf] = P(-f, 0); f < 0 ? seg(ctx, x2, y2, xf, yf, color, 1, [2, 4]) : seg(ctx, xf, yf, x1, y1, color, 1, [2, 4]); }
    }
  }
  ctx.restore();
}
/** Marks on the axis. F is the focus on the side the light comes from for a converging lens, F′ the other one. */
function drawMarks(ctx, s, v, g) {
  const L = v.lens, f = focalLength(v);
  const list = lensHidden(s) ? [[0, "O"]] : [[0, "O"], [-f, "F"], [f, "F′"], [-2 * f, "2F"], [2 * f, "2F′"]];
  for (const [x, name] of list) {
    const X = g.X(L + x);
    if (X < 8 || X > g.w - 8) continue;
    const minor = name[0] === "2";
    if (minor) seg(ctx, X, g.axis - 4, X, g.axis + 4, "#ffe6b0", g.small ? 1.5 : 2.5);
    else if (name !== "O" || !lensHidden(s)) dot(ctx, X, g.axis, g.small ? 2.6 : 4.5, "#ffe6b0");
    if (name === "O" && lensHidden(s)) continue;
    txt(ctx, name, X, g.axis + (g.small ? 10 : 17), { size: g.small ? (minor ? 8.5 : 10.5) : minor ? 13 : 16, weight: 800, color: "#fff3d0", align: "center", halo: "rgba(24,6,12,.9)" });
  }
}
/** The image itself where no screen catches it: a see-through picture, dashed when it is virtual. */
function drawImage(ctx, s, v, g) {
  if (lensHidden(s)) return;
  const di = imageDistance(v);
  if (!Number.isFinite(di)) return;
  const free = s.mission === "none" || (s.mission === "mystery" && s.solved);
  const on = free ? di < 0 || !s.screenOn || Math.abs(di - screenDistance(v)) > 1.5
    : s.mission === "ghost" ? !s.screenOn && probeHits(s) && s._drag?.part !== "probe"
    : s.mission === "rumour" && ((s.rumourNo === 3 && !s.screenOn && di > 0) || (s.rumourNo === 5 && rumourTold(s)));
  if (!on || openShare(v) < 1e-6) return;
  const X = g.X(v.lens + di);
  const text = di < 0 ? "ảnh ảo" : "ảnh thật";
  if (X < 6 || X > g.w - 6) {
    const right = di > 0, size = g.small ? 9.5 : 14, note = right ? `${text} cách ${len(Math.abs(di))} →` : `← ${text} cách ${len(Math.abs(di))}`;
    setFont(ctx, size, 700);
    // beside the ring of the lens: on the side of the image if the note fits there, else on the other one
    const w = ctx.measureText(note).width, L = g.X(v.lens), gap = g.small ? 16 : 28;
    const x = right ? (g.w - 6 - w >= L + gap ? g.w - 6 - w : L - gap - w) : L - gap >= 6 + w ? 6 : L + gap;
    txt(ctx, note, x, g.Y(7.2), { size, weight: 700, color: "#ffd66b", halo: "rgba(24,6,12,.9)" });
    return;
  }
  const k = s.source === "far" ? 0.0625 * Math.abs(di) : Math.abs(magnification(v));
  const bottom = g.hall.y + g.hall.h;
  ctx.save(); ctx.beginPath(); ctx.rect(0, bottom, g.w, g.rail - bottom); ctx.clip();
  inPlane(ctx, g, v.lens + di, () => {
    ctx.save(); ctx.globalAlpha = 0.62; ctx.rotate((di > 0 ? Math.PI : 0) + (s.source === "far" ? 0 : spinOf(s))); ctx.drawImage(spriteOf(s), (-FILM.w / 2) * k, (-FILM.h / 2) * k, FILM.w * k, FILM.h * k); ctx.restore();
    ctx.strokeStyle = "#ffd66b"; ctx.lineWidth = g.small ? 0.22 : 0.14; if (di < 0) ctx.setLineDash([0.7, 0.5]); ctx.strokeRect((-FILM.w / 2) * k, (-FILM.h / 2) * k, FILM.w * k, FILM.h * k);
  });
  ctx.restore();
  const y = clamp(g.Y((-FILM.h / 2) * k) + (g.small ? 11 : 20), g.axis + (g.small ? 23 : 40), g.rail - (g.small ? 7 : 12));
  const size = g.small ? 9.5 : 14;
  setFont(ctx, size, 800);
  const half = ctx.measureText(text).width / 2 + (g.small ? 14 : 26), L = g.X(v.lens); // keep clear of the ring of the lens
  const x = di < 0 ? Math.min(X, L - half) : Math.max(X, L + half);
  txt(ctx, text, clamp(x, 30, g.w - 30), y, { size, weight: 800, color: "#ffd66b", align: "center", halo: "rgba(24,6,12,.9)" });
}
function drawProbe(ctx, s, g) {
  if (!probeShown(s)) return;
  const q = probeSpot(s, g), r = g.small ? 8 : 13, hot = s._hover === "probe" || s._drag?.part === "probe";
  seg(ctx, q.x, q.y + r, q.x, g.Y(-3), VIOLET, g.small ? 1.2 : 2, [3, 4]);
  ctx.strokeStyle = "#5b2a86"; ctx.lineWidth = g.small ? 6 : 10; ctx.beginPath(); ctx.arc(q.x, q.y, r, 0, TAU); ctx.stroke();
  ctx.strokeStyle = VIOLET; ctx.lineWidth = (g.small ? 3.4 : 6) + (hot ? 1.5 : 0); ctx.stroke();
  if (!s._touched?.probe) { const k = Math.sin(s._t * 4) * (g.small ? 2 : 4); txt(ctx, "‹", q.x - r - (g.small ? 7 : 13) + k, q.y - 1, { size: g.small ? 17 : 28, weight: 800, color: VIOLET, align: "center" }); }
  txt(ctx, `${fmt(s.probe, 1)} cm`, q.x + r + (g.small ? 5 : 10), q.y, { size: g.small ? 9.5 : 14, weight: 700, color: VIOLET, halo: "rgba(24,6,12,.9)" });
}
function drawBlindTab(ctx, s, g) {
  if (!coverShown(s)) return;
  const q = blindSpot(s, g), r = g.small ? 5.5 : 9, hot = s._hover === "cover" || s._drag?.part === "cover";
  const wide = (g.small ? 12 : 26);
  seg(ctx, q.x - wide, q.y, q.x + wide, q.y, "#ffe39a", g.small ? 2.5 : 4);
  ctx.fillStyle = "#2a0d14"; ctx.beginPath(); ctx.arc(q.x, q.y, r, 0, TAU); ctx.fill();
  ctx.strokeStyle = GOLD; ctx.lineWidth = (g.small ? 2.6 : 4.5) + (hot ? 1.5 : 0); ctx.stroke();
  if (s.mission === "rumour" && rumourPhase(s) === "test" && !s._touched?.cover) {
    const k = (Math.sin(s._t * 4) + 1) * (g.small ? 2 : 4);
    txt(ctx, "▼", q.x + (g.small ? 15 : 30), q.y + k, { size: g.small ? 10 : 17, color: GOLD, align: "center", halo: "rgba(24,6,12,.9)" });
  }
}
function drawGrips(ctx, s, g) {
  for (const part of PARTS) {
    if ((part === "film" && !filmShown(s)) || (part === "screen" && !s.screenOn)) continue;
    const r = gripRect(g, part, s._v[part]);
    const hot = s._hover === part || s._drag?.part === part;
    if (part === "lens") seg(ctx, g.X(s._v.lens), g.rail + 4, g.X(s._v.lens), r.y + 4, "#c78d30", g.small ? 3 : 6);
    ctx.save();
    if (hot) { ctx.shadowColor = "rgba(255,214,120,.9)"; ctx.shadowBlur = g.small ? 8 : 16; }
    const face = ctx.createLinearGradient(0, r.y, 0, r.y + r.h);
    face.addColorStop(0, "#fff3cf"); face.addColorStop(1, hot ? "#ffd06a" : "#eab558");
    ctx.fillStyle = face; rr(ctx, r.x, r.y, r.w, r.h, g.small ? 7 : 10); ctx.fill(); ctx.restore();
    ctx.strokeStyle = "#8a5a1a"; ctx.lineWidth = 1.2; rr(ctx, r.x, r.y, r.w, r.h, g.small ? 7 : 10); ctx.stroke();
    const cx = r.x + r.w / 2, cy = r.y + r.h / 2;
    txt(ctx, PART_NAME[part], cx, cy + 0.5, { size: g.small ? 10.5 : 14.5, weight: 800, color: INK, align: "center" });
    if (!g.small) { const k = s._idle > 3 && !s._moved ? Math.sin(s._t * 4) * 2 : 0; txt(ctx, "‹", r.x + 9 - k, cy - 1.5, { size: 19, weight: 800, color: "#9a5b14", align: "center" }); txt(ctx, "›", r.x + r.w - 9 + k, cy - 1.5, { size: 19, weight: 800, color: "#9a5b14", align: "center" }); }
  }
  // distances, one on each side of the lens grip, so they can never meet
  const r = gripRect(g, "lens", s._v.lens), y = r.y + r.h / 2 + 0.5, size = g.small ? 11 : 16;
  const line = (x1, x2) => { if (Math.abs(x2 - x1) < 4) return; seg(ctx, x1, y, x2, y, "rgba(255,230,176,.45)", 1); };
  const plate = (text, right, color) => {
    setFont(ctx, size, 800);
    const pad = g.small ? 4 : 8, off = g.small ? 3 : 8;
    const room = (right ? g.w - r.x - r.w : r.x) - off - 2 * pad - 1; // a lens at the end of the bench leaves little
    const w = Math.min(ctx.measureText(text).width, room), x = right ? r.x + r.w + off : r.x - off - w - 2 * pad;
    ctx.fillStyle = "rgba(34,12,10,.85)"; rr(ctx, x, y - size * 0.72, w + 2 * pad, size * 1.44, size * 0.5); ctx.fill();
    txt(ctx, text, x + pad, y, { size, weight: 800, color, max: room });
  };
  if (filmShown(s)) { line(g.X(s._v.film), r.x); plate(`d = ${fmt(objectDistance(s), 1)} cm`, false, "#ffe6b0"); } else plate(g.small ? "vật rất xa" : "vật ở rất xa", false, "#ffe6b0");
  if (s.screenOn) { line(r.x + r.w, g.X(s._v.screen)); const ok = isSharp(s); plate(ok ? `d′ = ${fmt(screenDistance(s), 1)} cm` : g.small ? `màn ${fmt(screenDistance(s), 1)} cm` : `kính–màn ${fmt(screenDistance(s), 1)} cm`, true, ok ? "#9df0b0" : "#ffe6b0"); }
}

// ---------- the marquee ----------
function drawMarquee(ctx, s, g) {
  const h = g.head - 5;
  const sign = ctx.createLinearGradient(0, 0, 0, h);
  sign.addColorStop(0, "#fff8e6"); sign.addColorStop(1, "#ffe6b3");
  ctx.fillStyle = CRIMSON; ctx.fillRect(0, 0, g.w, h + 5);
  ctx.fillStyle = sign; rr(ctx, 4, 3, g.w - 8, h - 3, g.small ? 5 : 9); ctx.fill();
  const n = Math.floor(g.w / (g.small ? 15 : 24));
  for (let i = 0; i < n; i++) { const on = (i + Math.floor(s._t * 2)) % 3 !== 0; dot(ctx, ((i + 0.5) * g.w) / n, h + 2.2, g.small ? 1.3 : 2.4, on ? "#fff1b8" : "#e08a4a"); }
  const line = tell(s, live(s));
  const tone = { ask: "#5b2a86", hint: INK, good: "#1b6b3c", bad: "#b3201f" }[line.tone];
  const title = s.mission === "rumour" ? `Việc 1: Tin đồn ở rạp (${s.rumourNo}/${RUMOURS.length})` : s.mission === "none" ? MISSIONS.none.short : `Việc ${MISSION_IDS.indexOf(s.mission) + 1}: ${MISSIONS[s.mission].short}`;
  const badges = 6 * (g.small ? 23 : 36) + (g.small ? 8 : 22);
  const pad = g.small ? 11 : 20;
  txt(ctx, title, pad, g.small ? 13 : 21, { size: g.small ? 11.5 : 15, weight: 800, color: CRIMSON, max: g.w - badges - pad - 6 });
  para(ctx, line.text, pad, g.small ? 36.5 : 58.5, g.w - 2 * pad, { size: g.small ? 11.5 : 17, min: 8.5, lines: 2, weight: 700, color: tone, lead: 1.15 });
}
function drawButton(ctx, s, g, b) {
  const hot = s._hover === b.id, down = s._press === b.id;
  if (b.kind === "badge") {
    const on = s.mission === b.mission, done = b.mission !== "none" && s.done & bitOf(b.mission);
    dot(ctx, b.x, b.y, b.r + (hot ? 1.5 : 0), on ? CRIMSON : done ? "#2c8a55" : "#fffaf0");
    ctx.strokeStyle = on ? "#ffcf6b" : done ? "#1b6b3c" : CRIMSON; ctx.lineWidth = g.small ? 1.4 : 2; ctx.stroke();
    if (b.mission === "none") { ctx.fillStyle = on ? "#fff" : CRIMSON; star(ctx, b.x, b.y, b.r * 0.62); }
    else txt(ctx, done && !on ? "✓" : String(b.n), b.x, b.y + 0.5, { size: g.small ? 11 : 15, weight: 800, color: on || done ? "#fff" : CRIMSON, align: "center" });
    return;
  }
  const y = b.y + (down ? 1.5 : hot ? -1.5 : 0);
  ctx.save();
  ctx.shadowColor = "rgba(20,4,8,.5)"; ctx.shadowBlur = g.small ? 4 : 9; ctx.shadowOffsetY = 2;
  // a cinema ticket: notches bitten out of both ends
  const n = b.kind === "side" ? 0 : g.small ? 4 : 6, q = g.small ? 5 : 8;
  ctx.beginPath(); ctx.moveTo(b.x + q, y); ctx.lineTo(b.x + b.w - q, y); ctx.quadraticCurveTo(b.x + b.w, y, b.x + b.w, y + q);
  if (n) { ctx.lineTo(b.x + b.w, y + b.h / 2 - n); ctx.arc(b.x + b.w, y + b.h / 2, n, -Math.PI / 2, Math.PI / 2, true); }
  ctx.lineTo(b.x + b.w, y + b.h - q); ctx.quadraticCurveTo(b.x + b.w, y + b.h, b.x + b.w - q, y + b.h); ctx.lineTo(b.x + q, y + b.h); ctx.quadraticCurveTo(b.x, y + b.h, b.x, y + b.h - q);
  if (n) { ctx.lineTo(b.x, y + b.h / 2 + n); ctx.arc(b.x, y + b.h / 2, n, Math.PI / 2, -Math.PI / 2, true); }
  ctx.lineTo(b.x, y + q); ctx.quadraticCurveTo(b.x, y, b.x + q, y); ctx.closePath();
  const face = ctx.createLinearGradient(0, y, 0, y + b.h);
  face.addColorStop(0, b.gold ? "#ffe08a" : "#fffaf0"); face.addColorStop(1, b.gold ? "#f2b13c" : "#ffe9c4");
  ctx.fillStyle = face; ctx.fill(); ctx.restore();
  ctx.strokeStyle = hot ? CRIMSON : "rgba(140,40,40,.45)"; ctx.lineWidth = hot ? 2 : 1; ctx.stroke();
  para(ctx, b.text, b.x + b.w / 2, y + b.h / 2 + 0.5, b.w - (g.small ? 14 : 28), { size: g.small ? 11 : b.kind === "side" ? 14 : 15.5, min: 8, lines: g.small && b.kind === "ticket" ? 2 : 1, weight: 700, color: INK, align: "center", lead: 1.08 });
}
/** Popcorn thrown by a happy audience. */
function drawPopcorn(ctx, s, g) {
  if (!s._party) return;
  const { t, big } = s._party, n = big ? 70 : 22, k = g.small ? 0.5 : 1, y0 = g.hall.y + g.hall.h;
  for (let i = 0; i < n; i++) {
    const life = t - rnd(i, 1) * 0.5;
    if (life < 0 || life > 2.4) continue;
    const x = g.w / 2 + (rnd(i, 2) - 0.5) * g.w * (big ? 0.95 : 0.5) + (rnd(i, 3) - 0.5) * 90 * life * k;
    const y = y0 - (330 * life * (0.7 + rnd(i, 4) * 0.5) - 210 * life * life) * (g.small ? 0.5 : 1);
    ctx.save(); ctx.globalAlpha = clamp(2.6 - life * 1.1, 0, 1); ctx.translate(x, y); ctx.rotate(life * 4 + i); ctx.scale(k, k);
    dot(ctx, 0, -4, 5.5, "#fffaf0"); dot(ctx, -4.5, 2.5, 5, "#fff1cf"); dot(ctx, 4.5, 2.5, 5, "#fff6df"); dot(ctx, 0, 0.5, 2.6, "#f0b84a"); ctx.restore();
  }
}
function drawFoot(ctx, s, g) {
  ctx.fillStyle = "#2a0d10"; ctx.fillRect(0, g.h - g.foot, g.w, g.foot);
  const y = g.h - g.foot / 2 + 0.5;
  const ratio = fmt(g.sy / g.sx, 1);
  if (g.small) txt(ctx, `⚠ Không nhìn Mặt Trời qua thấu kính; kính gom nắng gây cháy. Hình: cao ×${ratio}, độ sáng minh họa.`, g.w / 2, y, { size: 8.5, weight: 600, color: "#ffdca0", align: "center", max: g.w - 8 });
  else txt(ctx, `⚠ Không bao giờ nhìn Mặt Trời qua thấu kính. Thấu kính hội tụ gom nắng có thể gây cháy.   ·   Chiều cao trên ray vẽ to gấp ${ratio} lần chiều dài; độ sáng chỉ minh họa.`, g.w / 2, y, { size: 12, weight: 600, color: "#ffdca0", align: "center", max: g.w - 20 });
}

// ---------- panel ----------
const statusBox = (box, api) => {
  box.setAttribute("role", "status");
  Object.assign(box.style, { padding: "10px 12px", borderRadius: "12px", fontSize: "13.5px", lineHeight: "1.45", border: "1px solid #ecd6ad", background: "#fff8e8", color: "#47141f", fontWeight: "600" });
  return () => { const t = tell(api.state, live(api.state)).text; if (box.textContent !== t) box.textContent = t; };
};
const guessBox = (box, api) => {
  const head = document.createElement("label"), span = document.createElement("span"), select = document.createElement("select");
  head.className = "row"; span.className = "row-head"; span.textContent = "Em đoán";
  head.append(span, select); box.append(head);
  let shownNo = 0;
  select.addEventListener("change", () => { chooseGuess(api.state, api, select.value); api.sync(); });
  return () => {
    const s = api.state;
    if (shownNo !== s.rumourNo) {
      shownNo = s.rumourNo;
      select.replaceChildren(...["(chưa đoán)", ...RUMOURS[s.rumourNo - 1].options].map((text, i) => { const o = document.createElement("option"); o.value = i ? "abc"[i - 1] : "none"; o.textContent = text; return o; }));
    }
    select.value = s.guess;
    select.disabled = rumourTold(s);
  };
};
const legend = box => {
  Object.assign(box.style, { fontSize: "12.5px", lineHeight: "1.5", color: "#4a5672" });
  const row = (color, text, dash) => { const p = document.createElement("div"), i = document.createElement("span"); Object.assign(i.style, { display: "inline-block", width: "24px", marginRight: "8px", verticalAlign: "middle", borderTop: `3px ${dash ? "dashed" : "solid"} ${color}` }); p.append(i, text); box.append(p); };
  row("#e8674c", "Tia 1: song song trục chính, tia ló qua F′"); row("#2fa457", "Tia 2: qua quang tâm O, đi thẳng"); row("#3f8fd6", "Tia 3: qua F, tia ló song song trục chính");
  row("#8a7f86", "Nét đứt: chỉ để dựng hình, không có ánh sáng ở đó (tia trượt ngoài kính, bị che, hoặc phần kéo dài)", true);
};
const free = s => s.mission === "none";
const slide = (key, label, more) => ({ type: "slider", key, label, ...RANGE[key], ...more });
/** A stand moved with its slider obeys the same limits as when it is dragged. */
const stand = part => ({
  onChange: s => { wake(s); moveTo(s, part, s[part]); s._wrong = null; },
  onCommit(s, api) { api.emit("moved", { part: PARTS.indexOf(part) + 1, position: s[part] }, "action"); settle(s, api, true); },
});

mount({
  slug: "thau-kinh",
  version: "1.0.0",
  title: "Thấu kính mỏng",
  hint: "Rạp chiếu bóng tí hon chỉ có một thấu kính. Kéo phim, kính và màn dọc thanh ray để tìm ảnh rõ nét.",
  initialState,
  sanitize,
  transport: false,
  step(s, dt) {
    wake(s);
    s._t += dt;
    s._idle = (s._idle ?? 0) + dt;
    const goal = goals(s);
    const v = s._v;
    for (const key of Object.keys(goal)) {
      const rate = s._drag?.part === key ? 45 : key === "flip" ? 7 : 11;
      v[key] += (goal[key] - v[key]) * (1 - Math.exp(-rate * dt));
      if (Math.abs(goal[key] - v[key]) < 0.0015) v[key] = goal[key];
    }
    if (s._party && (s._party.t += dt) > 3) s._party = null;
  },
  controls: [
    { type: "custom", render: statusBox },
    { type: "select", key: "mission", label: "Việc đang làm", options: Object.entries(MISSIONS).map(([value, m]) => ({ value, label: m.label })), onChange: s => pickMission(s, s.mission) },
    { type: "custom", render: guessBox, visible: s => s.mission === "rumour" },
    { type: "button", label: "Che nửa kính", primary: true, visible: s => s.mission === "rumour" && s.rumourNo === 1 && rumourPhase(s) !== "told" && !goDone(s), action: goTest },
    { type: "button", label: "Thay kính to hơn", primary: true, visible: s => s.mission === "rumour" && s.rumourNo === 2 && rumourPhase(s) !== "told" && !goDone(s), action: goTest },
    { type: "button", label: "Cất màn, ghé mắt nhìn qua kính", primary: true, visible: s => s.screenOn && (s.mission === "ghost" || free(s) || (s.mission === "rumour" && s.rumourNo === 3)), action: (s, api) => stowScreen(s, api, false) },
    { type: "button", label: "Dựng màn lại", visible: s => !s.screenOn, action: (s, api) => stowScreen(s, api, true) },
    { type: "button", label: "Nghe tin đồn khác", primary: true, visible: s => s.mission === "rumour" && rumourPhase(s) === "told" && !allRumours(s), action: goNext },
    { type: "button", label: "Sang việc tiếp theo", primary: true, visible: s => ["rumour", "twin", "double", "ghost"].includes(s.mission) && missionMet(s), action: goNext },
    { type: "heading", label: "Trên thanh ray" },
    slide("film", "Chỗ đặt phim", { digits: 1, visible: filmShown, format: (v, s) => `d = ${fmt(objectDistance(s), 1)} cm`, ...stand("film") }),
    slide("lens", "Chỗ đặt thấu kính", { digits: 1, format: v => `mốc ${fmt(v, 1)} cm`, ...stand("lens") }),
    slide("screen", "Chỗ đặt màn", { digits: 1, visible: s => s.screenOn, format: (v, s) => `cách kính ${fmt(screenDistance(s), 1)} cm`, ...stand("screen") }),
    slide("cover", "Tấm che kéo xuống", { visible: coverShown, format: v => `${fmt(v * 100, 0)} %`, onCommit(s, api) { api.emit("covered", { cover: s.cover }, "action"); settle(s, api); } }),
    slide("probe", "Kéo dài các tia về phía sau", { visible: probeShown, unit: "cm", digits: 1, onChange: s => setProbe(s, s.probe), onCommit: (s, api) => probed(s, api) }),
    { type: "button", label: "Quay phim nửa vòng", visible: s => filmShown(s) && s.mission !== "mystery", action: turnFilm },
    { type: "button", label: "Chiếu cảnh ở rất xa", visible: s => filmShown(s) && (free(s) || (s.mission === "mystery" && !s.solved)), action: (s, api) => setSource(s, api, "far") },
    { type: "button", label: "Dùng lại phim", visible: s => !filmShown(s), action: (s, api) => setSource(s, api, "slide") },
    slide("answer", "Em tính được tiêu cự f", { visible: canAnswer, unit: "cm", digits: 1 }),
    { type: "button", label: "Trả lời", primary: true, visible: canAnswer, action: (s, api) => giveAnswer(s, api, s.answer) },
    { type: "button", label: "Đo chiếc kính khác", primary: true, visible: s => s.mission === "mystery" && s.solved, action: goNext },
    { type: "heading", label: "Tùy chỉnh" },
    { type: "select", key: "lensType", label: "Loại thấu kính", visible: free, options: Object.entries(LENS_TYPES).map(([value, label]) => ({ value, label })), onCommit: settle },
    slide("focal", "Độ lớn tiêu cự", { visible: free, unit: "cm", onCommit: settle }),
    slide("diameter", "Đường kính thấu kính", { visible: s => free(s) || (s.mission === "rumour" && s.rumourNo === 2), unit: "cm", onCommit(s, api) { api.emit("lens-swapped", { diameter: s.diameter }, "action"); settle(s, api); } }),
    { type: "select", key: "picture", label: "Tấm phim", options: Object.entries(PICTURES).map(([value, label]) => ({ value, label })) },
    { type: "select", key: "rays", label: "Vẽ đường đi của ánh sáng", options: [{ value: "both", label: "Chùm sáng và ba tia đặc biệt" }, { value: "three", label: "Chỉ ba tia đặc biệt" }, { value: "beam", label: "Chỉ chùm sáng" }, { value: "none", label: "Không vẽ" }] },
    slide("point", "Vẽ tia từ điểm nào trên phim", { visible: s => s.mission !== "ghost", format: v => (Math.abs(v) < 0.05 ? "ngay trục chính" : `${v > 0 ? "phía trên" : "phía dưới"} trục ${fmt(Math.abs(v) * 2, 1)} cm`) }),
    { type: "custom", render: legend, visible: s => s.rays === "both" || s.rays === "three" },
    { type: "checkbox", key: "signs", label: "Ghi theo quy ước dấu (nâng cao): ảnh ảo d′ < 0, ngược chiều k < 0" },
  ],
  readouts: [
    { label: "Phim cách kính (d)", value: s => (filmShown(s) ? `${fmt(objectDistance(s), 1)} cm` : "rất xa") },
    {
      label: "Ảnh cách kính (d′)",
      value(s) {
        if (lensHidden(s)) return isSharp(s) ? `${fmt(screenDistance(s), 1)} cm (đo trên màn)` : "? (tìm ảnh rõ đã)";
        const di = imageDistance(s);
        if (!Number.isFinite(di)) return "vô cực";
        return s.signs ? len(di) : `${len(Math.abs(di))} (${di > 0 ? "ảnh thật" : "ảnh ảo"})`;
      },
    },
    {
      label: "Cỡ ảnh so với vật (k)",
      value(s) {
        if (s.source === "far") return "rất nhỏ";
        if (lensHidden(s)) return isSharp(s) ? `ảnh cao ${fmt((FILM.h * screenDistance(s)) / objectDistance(s), 1)} cm` : "?";
        const k = magnification(s);
        if (!Number.isFinite(k)) return "vô cực";
        return s.signs ? fmt(k, 2) : `${fmt(Math.abs(k), 2)} lần, ${describe(s).upright ? "cùng chiều" : "ngược chiều"}`;
      },
    },
    { label: "Tiêu cự f", value: s => (lensHidden(s) ? "?" : s.signs || focalLength(s) > 0 ? `${fmt(focalLength(s), 0)} cm` : `${fmt(-focalLength(s), 0)} cm (phân kì)`) },
  ],
  pointer: {
    down(p, s, api, view) {
      wake(s);
      const g = geo(view);
      const b = buttons(s, g).find(q => inside(q, p, 3));
      if (b) { s._press = b.id; return true; }
      const part = grabAt(s, g, p);
      if (!part) return false;
      const at = part === "cover" ? blindSpot(s, g) : part === "probe" ? probeSpot(s, g) : { x: g.X(s[part]), y: p.y };
      s._drag = { part, dx: at.x - p.x, dy: at.y - p.y, sx: p.x, sy: p.y, from: s[part], moved: false };
      return true;
    },
    move(p, s, api, view) {
      const d = s._drag;
      if (!d) return;
      if (!d.moved && Math.hypot(p.x - d.sx, p.y - d.sy) < 3) return;
      d.moved = true;
      const g = geo(view);
      const x = (p.x + d.dx - g.x0) / g.sx;
      if (d.part === "cover") s.cover = Math.round(clamp(0.5 - (g.axis - p.y - d.dy) / g.sy / diameterOf(s), 0, 1) * 20) / 20;
      else if (d.part === "probe") setProbe(s, s.lens - x);
      else { moveTo(s, d.part, x, true); s._wrong = null; }
      api.sync();
    },
    up(p, s, api, view) {
      const g = geo(view);
      if (s._press) {
        const b = buttons(s, g).find(q => q.id === s._press);
        s._press = null;
        if (b && inside(b, p, 6)) press(s, api, b);
        return;
      }
      const d = s._drag;
      s._drag = null;
      if (!d) return;
      (s._touched ??= {})[d.part] = true;
      if (!d.moved || s[d.part] === d.from) return;
      s._moved = true;
      if (d.part === "cover") { api.emit("covered", { cover: s.cover }, "action"); settle(s, api); }
      else if (d.part === "probe") probed(s, api);
      else stand(d.part).onCommit(s, api);
    },
    hover(p, s, api, view) {
      wake(s);
      const g = geo(view);
      const b = buttons(s, g).find(q => inside(q, p, 3));
      s._hover = b?.id ?? grabAt(s, g, p);
      document.querySelector("canvas").style.cursor = !s._hover ? "" : b ? "pointer" : s._hover === "cover" ? "ns-resize" : "ew-resize";
    },
  },
  draw(ctx, s, view) {
    wake(s);
    const g = geo(view);
    const v = shown(s);
    drawHall(ctx, g);
    const st = where(s);
    const stowed = s._v.stow > 0.5;
    if (stowed) drawLook(ctx, s, v, g); else drawCloth(ctx, s, v, g);
    if (!stowed && g.cloth.h > 215) txt(ctx, "Khán giả nhìn thấy trên màn", g.w / 2, g.cloth.y + 11, { size: 12, weight: 600, color: "rgba(255,243,217,.8)", align: "center", halo: "rgba(20,6,10,.6)" });
    const upsideDown = s.screenOn && st === "sharp" && !s.turned && filmShown(s);
    drawAudience(ctx, s, g, s._party ? "happy" : MOODS[st === "sharp" ? (upsideDown ? "twist" : "sharp") : st === "dark" || st === "stowed" ? "dark" : "blur"]);
    drawFilmCard(ctx, s, g);
    drawInfo(ctx, s, v, g);

    seg(ctx, 0, g.axis, g.w, g.axis, "rgba(255,236,200,.5)", g.small ? 1 : 1.5, [12, 4, 2, 4]);
    if (!g.small && !stowed) txt(ctx, "trục chính", g.w - 10, g.axis - 11, { size: 12, weight: 500, color: "rgba(255,236,200,.65)", align: "right" });
    drawScreenStand(ctx, s, v, g);
    if (filmShown(s)) drawFilmStand(ctx, s, g); else drawWindow(ctx, s, g);
    drawImage(ctx, s, v, g);
    drawLens(ctx, s, v, g);
    drawLight(ctx, s, v, g);
    drawEye(ctx, s, g);
    drawMarks(ctx, s, v, g);
    drawProbe(ctx, s, g);
    drawBlindTab(ctx, s, g);
    drawGrips(ctx, s, g);

    drawMarquee(ctx, s, g);
    for (const b of buttons(s, g)) drawButton(ctx, s, g, b);
    drawPopcorn(ctx, s, g);
    drawFoot(ctx, s, g);
  },
});

function probed(s, api) {
  api.emit("rays-extended", { back: s.probe, found: probeHits(s) ? 1 : 0 }, "result");
  judge(s, api);
}
