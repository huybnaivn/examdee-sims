import { mount, clamp } from "../../kit/v1/kit.js";
import {
  SURFACES, ROUGHNESS, SUPPORTS, CHEST, STATUE, WALK, FULL, LOGS, MASS, LETTERS, JOBS, TOOLS, PLACES, DUCKS, SPEED, BOX, DRAW, FLAG, STEADY,
  initialState, sanitize, startPart, choose, question, asking, guessRight, isDone, after, finish, achieved, verdict, task, newton, num,
  normal, maxStatic, moving, rigOf, pullStep, newBody, stepRig, phase, reading, status, mark, marksOf, marksLeft, place, toolFits, brakeRun,
  slideTime, slideLength, wayOf, brakeWords, sketch, trueFriction, drawnRight, drawnMotion, drawWords, flagRight, flagWords, nextCase,
  GENTLE, token, JOB_IDS, noteFloor,
} from "./model.js";

const FONT = 'system-ui, -apple-system, "Segoe UI", Roboto, sans-serif';
const TAU = Math.PI * 2;
const INK = "#3a2318";
const CREAM = "#fff6e1";
const PULL = "#1757c2"; // the pull: solid arrows and lines
const FRIC = "#c42f1c"; // friction: hatched arrows, dashed lines
const UP = "#6a3cc0"; // normal force
const DOWN = "#1d7047"; // weight
const GREEN = "#1b7a4b";
const BRASS = "#e0a92e";
const rnd = (a, b) => { const v = Math.sin(a * 12.9898 + b * 78.233) * 43758.5453; return v - Math.floor(v); };
const smooth = t => { const x = clamp(t, 0, 1); return x * x * (3 - 2 * x); };
const mix = (a, b, t) => a + (b - a) * t;

// ---------- drawing helpers ----------
const setFont = (ctx, size, weight = 600) => { ctx.font = `${weight} ${size}px ${FONT}`; };
function wrap(ctx, text, maxW) {
  const lines = [];
  let line = "";
  for (const word of text.split(" ")) {
    const next = line ? `${line} ${word}` : word;
    if (line && ctx.measureText(next).width > maxW) { lines.push(line); line = word; } else line = next;
  }
  return line ? [...lines, line] : lines;
}
/** Text in a box: shrinks until it fits in `lines` lines. (x, y) is the top, or the middle with mid: true. */
function block(ctx, text, x, y, maxW, { size = 14, min = 8, lines = 1, lh = 1.24, weight = 600, color = INK, align = "left", mid = false } = {}) {
  ctx.save();
  let rows;
  for (; ; size -= 0.5) {
    setFont(ctx, size, weight);
    rows = wrap(ctx, text, maxW);
    if (size <= min || (rows.length <= lines && rows.every(r => ctx.measureText(r).width <= maxW + 0.5))) break;
  }
  ctx.fillStyle = color; ctx.textAlign = align; ctx.textBaseline = "middle";
  const step = size * lh;
  const y0 = (mid ? y - (rows.length * step) / 2 : y) + step / 2;
  rows.forEach((r, i) => ctx.fillText(r, x, y0 + i * step));
  ctx.restore();
  return rows.length * step;
}
const width = (ctx, text, size, weight = 700) => { setFont(ctx, size, weight); return ctx.measureText(text).width; };
function box(ctx, x, y, w, h, r, fill, stroke, lw = 1.5) {
  ctx.beginPath(); ctx.roundRect(x, y, Math.max(0, w), Math.max(0, h), Math.min(r, w / 2, h / 2));
  if (fill) { ctx.fillStyle = fill; ctx.fill(); }
  if (stroke) { ctx.strokeStyle = stroke; ctx.lineWidth = lw; ctx.stroke(); }
}
const disc = (ctx, x, y, r, fill, stroke, lw = 1.5) => {
  ctx.beginPath(); ctx.arc(x, y, Math.max(0, r), 0, TAU);
  if (fill) { ctx.fillStyle = fill; ctx.fill(); }
  if (stroke) { ctx.strokeStyle = stroke; ctx.lineWidth = lw; ctx.stroke(); }
};
const oval = (ctx, x, y, rx, ry, fill, rot = 0) => { ctx.beginPath(); ctx.ellipse(x, y, Math.max(0, rx), Math.max(0, ry), rot, 0, TAU); ctx.fillStyle = fill; ctx.fill(); };
const line = (ctx, pts, color, lw = 2, dash) => {
  ctx.save(); ctx.beginPath(); pts.forEach(([x, y], i) => (i ? ctx.lineTo(x, y) : ctx.moveTo(x, y)));
  ctx.strokeStyle = color; ctx.lineWidth = lw; ctx.lineCap = ctx.lineJoin = "round"; if (dash) ctx.setLineDash(dash); ctx.stroke(); ctx.restore();
};
const shape = (ctx, fill, stroke, lw, path) => { ctx.beginPath(); path(ctx); if (fill) { ctx.fillStyle = fill; ctx.fill(); } if (stroke) { ctx.strokeStyle = stroke; ctx.lineWidth = lw; ctx.stroke(); } };
const grad = (ctx, x0, y0, x1, y1, ...stops) => { const g = ctx.createLinearGradient(x0, y0, x1, y1); stops.forEach((c, i) => g.addColorStop(i / (stops.length - 1), c)); return g; };

/** A force arrow with a pale outline; friction is hatched, so it can be told apart without its colour. */
function force(ctx, x, y, dx, dy, color, t = 8, hatch = false) {
  const len = Math.hypot(dx, dy);
  if (len < 1.5) return;
  const head = Math.min(len * 0.75, t * 1.9);
  ctx.save(); ctx.translate(x, y); ctx.rotate(Math.atan2(dy, dx));
  const path = () => { ctx.beginPath(); ctx.moveTo(0, -t / 2); ctx.lineTo(len - head, -t / 2); ctx.lineTo(len - head, -t); ctx.lineTo(len, 0); ctx.lineTo(len - head, t); ctx.lineTo(len - head, t / 2); ctx.lineTo(0, t / 2); ctx.closePath(); };
  path(); ctx.lineJoin = "round"; ctx.strokeStyle = CREAM; ctx.lineWidth = Math.max(3, t * 0.5); ctx.stroke(); ctx.fillStyle = color; ctx.fill();
  if (hatch) { path(); ctx.clip(); ctx.beginPath(); for (let i = -t; i < len + t; i += Math.max(4.5, t * 0.8)) { ctx.moveTo(i, t); ctx.lineTo(i + t, -t); } ctx.strokeStyle = "rgba(255,246,225,.75)"; ctx.lineWidth = Math.max(1.2, t * 0.2); ctx.stroke(); }
  ctx.restore();
}
/** A little paper tag; (x, y) is its centre. Kept inside [lo, hi]. */
function tag(ctx, text, x, y, { size = 13, color = INK, fill = CREAM, stroke = color, lo = 2, hi = 1e9, weight = 700 } = {}) {
  const w = width(ctx, text, size, weight) + size * 0.9, h = size * 1.55;
  const cx = clamp(x, lo + w / 2, Math.max(lo + w / 2, hi - w / 2));
  box(ctx, cx - w / 2, y - h / 2, w, h, h * 0.3, fill, stroke, 1.3);
  block(ctx, text, cx, y + 0.5, 1e4, { size, weight, color, align: "center", mid: true });
  return { x: cx, w };
}

const layers = new Map();
/** Static scenery painted once per size. */
function layer(key, w, h, paint) {
  const dpr = window.devicePixelRatio || 1;
  const id = `${key}|${w}|${h}|${dpr}`;
  let c = layers.get(id);
  if (!c) {
    if (layers.size > 10) layers.clear();
    c = document.createElement("canvas");
    c.width = Math.ceil(w * dpr); c.height = Math.ceil(h * dpr);
    const q = c.getContext("2d"); q.scale(dpr, dpr); paint(q, w, h); layers.set(id, c);
  }
  return c;
}
/** A tile as wide as the stage or wider, scrolled by `off` px. */
function scroll(ctx, img, y, w, h, off) {
  const x = -(((Math.round(off) % w) + w) % w);
  ctx.drawImage(img, x, y, w, h); ctx.drawImage(img, x + w, y, w, h);
}

// ---------- layout ----------
const RIG = ["pull", "roll", "rumour", "free"];
const TRAY = ["roll", "friend", "tyre", "rumour", "free"];
const LOG_R = 0.085; // m
const ROPE_Y = 0.38; // m above the floor
const CX = 1.475; // m, middle of the load
function geo(view, s) {
  const { w, h } = view;
  const small = w < 560 || h < 470;
  const foot = small ? 13 : 20;
  const signH = small ? 60 : 108;
  const rowH = small ? 37 : 56;
  const top = signH + rowH + (small ? 2 : 6);
  const trayH = TRAY.includes(s.job) ? (small ? 68 : 116) : 0;
  const trayY = h - foot - trayH;
  const lane = s.job === "draw" ? (small ? 74 : 150) : RIG.includes(s.job) ? (small ? (trayH ? 34 : 44) : trayH ? 74 : 104) : small ? 20 : 48;
  const base = trayY - lane; // where things touch the floor
  const S = Math.max(24, Math.min(w / 4.75, (base - top) / (s.job === "friend" ? 1.95 : 1.62)));
  const x0 = Math.max(0, (w - 4.75 * S) / 2);
  return { small, w, h, foot, signH, rowH, top, trayH, trayY, lane, base, S, x0, k: small ? 1 : 1.6, q: small ? 0.78 : 1.4 };
}

const loadSize = s => {
  if (s.job === "roll") return { w: 1.1, h: 1.2, n: 1 };
  const r = rigOf(s);
  if (r.support === "narrow") return { w: 0.42, h: 0.95, n: 1 };
  if (s.job === "free") { const k = 0.8 + (0.4 * (s.mass - MASS.min)) / (MASS.max - MASS.min); return { w: 0.95, h: 0.42 * k, n: 1 }; }
  return { w: 0.95, h: 0.42, n: Math.round(r.mass / CHEST) };
};
/** Where the balance, its load and the puller are drawn. */
function rigPlace(s, g) {
  const b = s._body;
  const size = loadSize(s);
  const cx = g.x0 + (CX + b.x - s._cam) * g.S;
  const right = cx + (size.w / 2) * g.S;
  const y = g.base - ROPE_Y * g.S;
  const hook = right + 0.12 * g.S;
  const tube = hook + (0.05 + b.stretch) * g.S;
  const tubeW = 0.8 * g.S;
  const hand = { x: tube + tubeW + 0.08 * g.S, y };
  return { cx, right, left: cx - (size.w / 2) * g.S, y, hook, tube, tubeW, hand, size };
}
/** Panels of the tray, left to right. */
function trayBoxes(g, parts, gap = g.small ? 5 : 12) {
  const pad = g.small ? 6 : 16;
  const sum = parts.reduce((a, b) => a + b, 0);
  const room = g.w - pad * 2 - gap * (parts.length - 1);
  let x = pad;
  return parts.map(p => { const w = (room * p) / sum; const out = { x, y: g.trayY + (g.small ? 6 : 12), w, h: g.trayH - (g.small ? 11 : 22) }; x += w + gap; return out; });
}
const flagX = (g, r, F) => r.x + (g.small ? 14 : 24) + ((r.w - (g.small ? 28 : 48)) * F) / FLAG.max;

/** Everything in the scene that can be tapped or dragged. Each also exists in the panel. */
function targets(s, g) {
  const out = [];
  const br = g.small ? 10 : 15;
  const pitch = br * 2 + (g.small ? 3 : 7);
  [...JOB_IDS, "free"].forEach((id, i, all) => out.push({ kind: "badge", id: `job-${id}`, job: id, n: JOBS[id].n, x: g.w - (g.small ? 6 : 16) - br - (all.length - 1 - i) * pitch, y: g.small ? 13 : 24, r: br }));
  const row = { x: g.small ? 6 : 16, y: g.signH + (g.small ? 3 : 6), w: g.w - (g.small ? 12 : 32), h: g.rowH - (g.small ? 3 : 6) };
  if (asking(s)) {
    const gap = g.small ? 5 : 12;
    const w = Math.min(g.small ? 130 : 250, (row.w - gap * 2) / 3);
    const x = g.w / 2 - (3 * w + 2 * gap) / 2;
    question(s).options.forEach((text, i) => out.push({ kind: "pill", id: `guess-${LETTERS[i]}`, letter: LETTERS[i], text, x: x + i * (w + gap), y: row.y, w, h: row.h - (g.small ? 2 : 8) }));
  } else if (s.won && after(s) && !s._clip) {
    const w = g.small ? 62 : 128;
    out.push({ kind: "next", id: "next", text: after(s)[0] === s.job ? "Tiếp ▸" : g.small ? "Việc mới ▸" : "Việc tiếp ▸", x: row.x + row.w - w - (g.small ? 4 : 8), y: row.y + (g.small ? 4 : 8), w, h: row.h - (g.small ? 8 : 16) });
  }
  if (RIG.includes(s.job)) {
    const p = rigPlace(s, g);
    out.push({ kind: "handle", id: "handle", x: p.hook, y: g.base - 1.55 * g.S, w: g.w - p.hook, h: 1.6 * g.S });
    if ((s.job === "rumour" && s.part === 1) || s.job === "free") out.push({ kind: "chest", id: "chest", x: p.left, y: g.base - p.size.h * p.size.n * g.S - 6, w: p.size.w * g.S, h: p.size.h * p.size.n * g.S + 6 });
  }
  if (s.job === "roll") {
    const [r] = trayBoxes(g, [1]);
    for (let i = s.logs; i < LOGS; i++) out.push({ kind: "log", id: `log-${i}`, x: r.x + r.w * (g.small ? 0.52 : 0.5) + i * (g.small ? 52 : 120), y: r.y + r.h / 2, r: g.small ? 21 : 36 });
  }
  if (s.job === "friend" && place(s)) trayBoxes(g, [1, 1, 1]).forEach((r, i) => { const id = Object.keys(TOOLS)[i]; out.push({ kind: "tool", id: `tool-${id}`, tool: id, ...r }); });
  if (s.job === "friend" && s.part === 2) { const [r] = trayBoxes(g, [1]); out.push({ kind: "main", id: "walk", text: s.won ? "Xem lại" : "Cho Trâu bước thử", x: g.w / 2 - (g.small ? 90 : 150), y: r.y + r.h * 0.12, w: g.small ? 180 : 300, h: r.h * 0.76, off: asking(s) || !!s._clip }); }
  if (s.job === "tyre") {
    const [a, b, c, d] = tyreBoxes(g);
    out.push({ kind: "speed", id: "speed", ...a }, { kind: "tyre", id: "tyre-good", tyre: "good", ...b }, { kind: "tyre", id: "tyre-bald", tyre: "bald", ...c }, { kind: "pedal", id: "pedal", ...d });
    out.push({ kind: "sky", id: "sky", x: g.small ? 8 : 20, y: g.top + (g.small ? 4 : 8), w: g.small ? 90 : 132, h: g.small ? 26 : 40 });
  }
  if (s.job === "rumour") {
    if (s.part < 4) trayBoxes(g, [1, 1]).forEach((r, i) => out.push({ kind: "side", id: `side-${"ab"[i]}`, side: "ab"[i], ...r }));
    else {
      const [r, more] = trayBoxes(g, [g.small ? 4 : 6, 1]);
      out.push({ kind: "flag", id: "flag", ...r }, { kind: "main", id: "case", text: g.small ? "Sàn khác" : "Sàn khác", ...more, off: !s.seenA });
    }
  }
  if (s.job === "free") {
    const r = freeBoxes(g);
    ROUGHNESS.forEach((id, i) => out.push({ kind: "floor", id: `floor-${id}`, floor: id, ...r[i] }));
    out.push({ kind: "support", id: "support", ...r[4] }, { kind: "mass", id: "mass-less", d: -1, ...r[5] }, { kind: "mass", id: "mass-more", d: 1, ...r[6] });
  }
  if (s.job === "draw") {
    const d = drawPlace(s, g);
    out.push({ kind: "tip", id: "drawF", key: "drawF", x: d.f0.x + s.drawF * g.q, y: d.f0.y, r: g.small ? 13 : 17 }, { kind: "tip", id: "drawN", key: "drawN", x: d.n0.x, y: d.n0.y - s.drawN * g.q, r: g.small ? 13 : 17 });
    const w = g.small ? 92 : 170, h = g.small ? 32 : 48;
    out.push({ kind: "main", id: "check", text: "Kiểm tra", x: g.w - w - (g.small ? 8 : 20), y: g.h - g.foot - h - (g.small ? 6 : 16), w, h, off: !!s._clip });
  }
  return out;
}
const tyreBoxes = g => trayBoxes(g, g.small ? [1.25, 0.8, 0.8, 1.05] : [1.5, 1, 1, 1.4]);
const freeBoxes = g => trayBoxes(g, g.small ? [1, 1, 1, 1, 1.15, 0.62, 0.62] : [1, 1, 1, 1, 1.3, 0.5, 0.5], g.small ? 4 : 10);
const hit = (b, p, pad = 0) => (b.r ? Math.hypot(p.x - b.x, p.y - b.y) <= b.r + pad : p.x >= b.x - pad && p.x <= b.x + b.w + pad && p.y >= b.y - pad && p.y <= b.y + b.h + pad);
const ORDER_HIT = ["tip", "badge", "next", "pill", "main", "log", "chest"];
function under(s, g, p) {
  const all = targets(s, g).filter(b => hit(b, p, b.kind === "tip" ? 10 : b.kind === "badge" ? 3 : b.kind === "log" ? 6 : 0));
  return all.sort((a, b) => (ORDER_HIT.indexOf(a.kind) + 1 || 9) - (ORDER_HIT.indexOf(b.kind) + 1 || 9) || (a.r && b.r ? Math.hypot(p.x - a.x, p.y - a.y) - Math.hypot(p.x - b.x, p.y - b.y) : 0))[0] ?? null;
}

// ---------- what the learner does ----------
const CLIP = { shoe: 3, walk: 5, hinge: 2.6, brake: 2.8, crate: 3, draw: 2 };
/** A state that arrives from the host stands still and reports nothing. */
function wake(s) {
  if (s._ready) return;
  s._ready = true;
  s._clock = 0;
  fresh(s);
  if (s.job === "friend" && s.won && place(s)) s._shown = { tool: s.tool }; // the end of the film that was seen
  if (s.job === "friend" && s.won && s.part === 2) s._shown = { walk: true };
  if (s.job === "tyre" && s.won) s._shown = { ...brakeRun(s) };
}
function fresh(s) {
  const r = rigOf(s);
  if (r && s.pull > Math.min(maxStatic(r), r.max)) s.pull = 0;
  Object.assign(s, { _body: r ? newBody(r, s.pull) : null, _cam: 0, _tape: [], _tapeT: 0, _noted: false, _drag: null, _clip: null, _shown: null, _say: null, _party: null, _tries: 0, _rows: s._rows ?? [], _pose: 0, _roam: 0, _near: 0, _loopAt: 0 });
}
const say = (s, text, tone = "info") => { s._say = { text, tone, t: s._clock }; };
const refuse = s => { say(s, "Em đoán trước đã nhé: chạm một trong ba câu trả lời."); s._nudge = s._clock; };

function go(s, api, job, part = 1) {
  startPart(s, job, part);
  fresh(s);
  api.emit("job-opened", { job: JOBS[s.job].n, part: s.part });
  api.sync();
}
function guess(s, api, letter) {
  if (!choose(s, letter)) return;
  s._say = null;
  api.emit("guess", { job: JOBS[s.job].n, part: s.part, choice: LETTERS.indexOf(letter) + 1, right: guessRight(s) ? 1 : 0 });
  if (s.job === "pull" && s.part === 1) mark(s, s.pull); // the pull it withstands right now
  s._reveal = s._clock;
  api.sync();
}
/** Check the current part after something has happened, and report it once. */
function judge(s, api, seen) {
  if (!achieved(s, seen)) return false;
  s._say = null;
  const first = finish(s);
  s._party = { t: s._clock, big: first };
  if (first) api.emit("part-done", { job: JOBS[s.job].n, part: s.part, guessRight: guessRight(s) ? 1 : 0, tries: s._tries + 1 }, "goal");
  api.sync();
  return true;
}
/** Set the pull (N). Scene and panel both come through here. */
function setPull(s, F) {
  const r = rigOf(s);
  if (!r) return;
  if (asking(s)) { refuse(s); return; }
  if (s.job === "rumour" && s.part === 4 && s.flag === 0) { s.pull = 0; if (F > 0) say(s, "Cắm cờ trước đã: kéo lá cờ tới số em đoán."); return; }
  const step = pullStep(r);
  s.pull = clamp(Math.round(F / step) * step, 0, r.max);
  if (s.pull > 0 && s._say?.tone !== "bad") s._say = null;
  if (token(s) === "1.1" && F > GENTLE + 3 && !s.won) say(s, `Phần này Trâu chỉ kéo tới ${newton(GENTLE)}. Phần sau mới kéo mạnh hơn nhé.`);
}
function rebuild(s) { // something about the load has changed: start again from rest
  s.pull = 0;
  s._body = newBody(rigOf(s), 0);
  Object.assign(s, { _cam: 0, _tape: [], _noted: false, _say: null, _pop: s._clock });
}
function setSide(s, side) {
  if (asking(s)) { refuse(s); return; }
  if (s.side === side) return;
  s.side = side;
  rebuild(s);
}
function addLog(s, api, n = 1) {
  if (asking(s)) { refuse(s); return; }
  if (s.logs >= LOGS) return;
  s.logs = Math.min(LOGS, s.logs + n);
  rebuild(s);
  api.emit("rollers-in", { count: s.logs });
  if (s.logs === LOGS) say(s, "Đủ con lăn rồi! Nghé bé xíu ra kéo thử xem.");
  api.sync();
}
function applyTool(s, api, tool) {
  if (!place(s) || s._clip) return;
  s.tool = tool;
  s.won = false;
  s._shown = null;
  s._say = null;
  s._clip = { kind: place(s).key, t: 0, dur: CLIP[place(s).key], tool };
  api.sync();
}
function walk(s, api) {
  if (asking(s)) { refuse(s); return; }
  if (s._clip) return;
  s._shown = null; s._say = null;
  s._clip = { kind: "walk", t: 0, dur: CLIP.walk };
  api.sync();
}
function pedal(s, api) {
  if (asking(s)) { refuse(s); return; }
  if (s._clip) return;
  s._shown = null; s._say = null;
  s._clip = { kind: "tyre", t: 0, dur: 1 + slideTime(s.kmh, s.tyre, s.road) + 0.35 };
  api.sync();
}
/** Tyre, weather or speed has been changed for the next run. */
function newRun(s) { s._shown = null; s._say = null; if (s._clip?.kind === "tyre") s._clip = null; }
const fixedRun = s => s.part === 1; // the first run is the one the question is about
function checkDrawing(s, api) {
  if (s._clip) return;
  s._say = null;
  s._clip = { kind: "draw", t: 0, dur: CLIP.draw };
  api.sync();
}
function redraw(s) { s.won = false; s._clip = null; s._shown = null; s._say = null; }
function setFlag(s, F) {
  if (s.seenA) { say(s, "Sàn này đo rồi. Bấm “Sàn khác” để đoán lần nữa."); return; }
  s.flag = clamp(Math.round(F / FLAG.step) * FLAG.step, FLAG.min, FLAG.max);
  s._say = null;
}
function moreCase(s, api) { nextCase(s); s.won = false; rebuild(s); api.sync(); }

/** A film has ended: tell what it showed. */
function clipOver(s, api) {
  const c = s._clip;
  s._clip = null;
  if (c.kind === "walk") { s._shown = { walk: true }; judge(s, api, { shown: true }); return api.sync(); }
  if (c.kind === "tyre") {
    const run = brakeRun(s);
    s._shown = { ...run };
    api.emit("brake-test", { distance: run.distance, gap: run.gap, speed: s.kmh, newTyre: s.tyre === "good" ? 1 : 0, wet: s.road === "wet" ? 1 : 0 }, "result");
    if (s.part === 2) { const way = wayOf(s); if (way === "tyre") s.wayTyre = true; if (way === "slow") s.waySlow = true; }
    const was = s.won;
    if (!judge(s, api, { ran: true }) || was) say(s, brakeWords(s), run.safe ? "good" : "bad");
    if (!run.safe) s._tries++;
    return api.sync();
  }
  if (c.kind === "draw") {
    s._shown = { draw: true };
    api.emit("drawing-checked", { friction: s.drawF, trueFriction: trueFriction(sketch(s)), normal: s.drawN, trueNormal: normal(BOX), right: drawnRight(s) ? 1 : 0 }, "result");
    if (!judge(s, api, { shown: true })) { s._tries++; say(s, drawWords(s), "bad"); }
    return api.sync();
  }
  s._shown = { tool: c.tool };
  api.emit("tool-tried", { place: s.part === 1 ? 1 : s.part - 1, tool: Object.keys(TOOLS).indexOf(c.tool) + 1, fits: toolFits(s) ? 1 : 0 }, "result");
  if (!judge(s, api, { shown: true })) { s._tries++; say(s, place(s).say[c.tool], "bad"); }
  api.sync();
}

/** A reading taken while the load moves steadily. */
function measured(s, api) {
  const r = rigOf(s);
  api.emit("measured", { friction: moving(r), normal: normal(r), speed: s._body.v, rollers: r.support === "rollers" ? 1 : 0, narrow: r.support === "narrow" ? 1 : 0, surface: ROUGHNESS.indexOf(r.surface) + 1 }, "result");
  if (s.job === "rumour") s[s.side === "b" && s.part < 4 ? "seenB" : "seenA"] = true;
  if (s.job === "free") {
    s._rows = [{ surface: r.surface, support: r.support, N: normal(r), F: moving(r) }, ...s._rows.filter(o => o.surface !== r.surface || o.support !== r.support || o.N !== normal(r))].slice(0, 6);
    if (noteFloor(s)) { api.emit("floors-measured", {}, "goal"); s._party = { t: s._clock, big: true }; say(s, "Đủ 4 mặt sàn! Cùng áp lực, mặt càng nhám thì ma sát trượt càng lớn.", "good"); }
  }
  const was = s.won;
  if (!judge(s, api, { steady: true }) && token54(s)) { s._tries++; say(s, flagWords(s), "bad"); }
  else if (was && s._party) s._party = null; // measuring again after the job is done is no new feat
  api.sync();
}
const token54 = s => s.job === "rumour" && s.part === 4;

function step(s, dt, api) {
  wake(s);
  s._clock += dt;
  if (s._clip) { s._clip.t += dt; if (s._clip.t >= s._clip.dur) clipOver(s, api); }
  if (s.job === "draw") roam(s, dt);
  const b = s._body;
  if (!b) return;
  const r = rigOf(s);
  const said = stepRig(b, r, asking(s) && s.job !== "pull" ? 0 : s.pull, dt);
  if (said === "slip") api.emit("slipped", { maxStatic: maxStatic(r), moving: moving(r), normal: normal(r) }, "result");
  if (said === "stop") s._noted = false;
  s._cam += (b.x - s._cam) * (1 - Math.exp(-1.3 * dt));
  if (!b.sliding && Math.abs(b.x - s._cam) < 0.002) { s._cam = 0; s._pose += b.x; b.x = 0; } // same picture, smaller numbers
  // a pull at rest counts once it has been held for a moment
  s._held = !b.sliding && b.F === s.pull && b.F > 0 ? (s._held ?? 0) + dt : 0;
  if (s.job === "pull" && s.part === 1 && !s.won && !asking(s) && s._held > 0.45 && mark(s, b.F)) { s._tick = s._clock; judge(s, api); api.sync(); }
  if (b.steady > STEADY && !s._noted) { s._noted = true; measured(s, api); }
  if (b.steady > 2.4 && !s._drag) { s.pull = 0; api.sync(); } // nobody holds the handle: the puller rests after the reading
  // the pen of the recorder moves while something happens
  if (b.F !== s._penF || b.sliding) {
    s._tapeT += dt; s._penF = b.F;
    if (!s._tape.length || s._tapeT - s._tape.at(-1).t > 0.04) { const q = reading(b, r); s._tape.push({ t: s._tapeT, F: q.F, f: q.f, on: b.sliding }); if (s._tape.length > 260) s._tape.shift(); }
  }
}

// ---------- the crew ----------
const HIDE = { big: ["#7d8798", "#565f70", "#434b5a"], calf: ["#b39c8c", "#8c7566", "#6e5a4e"] };
const limb = (ctx, a, b, bend, w, color) => {
  const mx = (a[0] + b[0]) / 2, my = (a[1] + b[1]) / 2, len = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1;
  ctx.beginPath(); ctx.moveTo(...a); ctx.quadraticCurveTo(mx - ((b[1] - a[1]) / len) * bend, my + ((b[0] - a[0]) / len) * bend, ...b);
  ctx.strokeStyle = color; ctx.lineWidth = w; ctx.lineCap = "round"; ctx.stroke();
};
/**
 * A water buffalo in dungarees, seen from the side it faces (left unless flip). Local units: 100 = 1 m, origin on the
 * floor under the hips, y down.
 */
function buffalo(ctx, x, y, u, { lean = 0.06, hands = [[-24, -44], [22, -46]], feet = [[-14, 0], [14, 0]], hip = [2, -44], face = "calm", calf = false, flip = false, rot = 0, look = -1, front } = {}) {
  const c = HIDE[calf ? "calf" : "big"];
  ctx.save(); ctx.translate(x, y); ctx.scale((flip ? -1 : 1) * u, u);
  if (rot) { ctx.translate(0, -30); ctx.rotate(rot); ctx.translate(0, 30); }
  const sh = [hip[0] + 47 * Math.sin(lean), hip[1] - 47 * Math.cos(lean)];
  limb(ctx, [sh[0] + 13, sh[1] + 9], hands[1], 7, 12, c[2]); // far arm
  disc(ctx, ...hands[1], 7, c[2]);
  limb(ctx, [hip[0] + 24, hip[1] - 6], [hip[0] + 38, hip[1] + 16], -9, 3.4, c[1]); // tail
  oval(ctx, hip[0] + 39, hip[1] + 19, 3.6, 6, "#33363f", 0.3);
  for (const [i, f] of [[1, feet[1]], [0, feet[0]]]) {
    limb(ctx, [hip[0] + (i ? 9 : -9), hip[1] + 8], [f[0], f[1] - 7], i ? -4 : 4, 18, i ? "#14635f" : "#1c807a");
    shape(ctx, "#5a3218", null, 0, q => { q.moveTo(f[0] - 15, f[1]); q.quadraticCurveTo(f[0] - 17, f[1] - 12, f[0] - 4, f[1] - 13); q.lineTo(f[0] + 9, f[1] - 13); q.lineTo(f[0] + 10, f[1]); q.closePath(); });
    ctx.fillStyle = "#2b1a10"; ctx.fillRect(f[0] - 16, f[1] - 3, 27, 3);
  }
  ctx.save(); ctx.translate((hip[0] + sh[0]) / 2, (hip[1] + sh[1]) / 2); ctx.rotate(lean); // body
  ctx.beginPath(); ctx.ellipse(0, 1, 29, 34, 0, 0, TAU); ctx.fillStyle = grad(ctx, -28, 0, 28, 0, calf ? "#fbe08a" : "#f7a24a", calf ? "#e8b53c" : "#d9722a"); ctx.fill();
  ctx.save(); ctx.clip();
  ctx.fillStyle = grad(ctx, -28, 0, 28, 0, "#279c94", "#17706b"); ctx.fillRect(-32, -4, 64, 44); ctx.fillRect(-15, -20, 26, 20);
  ctx.strokeStyle = "#17706b"; ctx.lineWidth = 6; ctx.beginPath(); ctx.moveTo(-12, -18); ctx.lineTo(-16, -40); ctx.moveTo(8, -18); ctx.lineTo(16, -40); ctx.stroke();
  ctx.fillStyle = "rgba(255,246,225,.9)"; ctx.beginPath(); ctx.roundRect(-11, -14, 18, 13, 3); ctx.fill();
  ctx.strokeStyle = "#17706b"; ctx.lineWidth = 2; ctx.beginPath(); ctx.moveTo(-8, -11); ctx.quadraticCurveTo(-7, -4, -2, -5); ctx.quadraticCurveTo(3, -4, 4, -11); ctx.stroke(); // horns on the badge
  ctx.restore();
  disc(ctx, -12, -17, 2.4, BRASS); disc(ctx, 8, -17, 2.4, BRASS);
  ctx.restore();
  head(ctx, sh[0] - 5, sh[1] - (calf ? 24 : 21), calf ? 1.12 : 1, { face, calf, look, c });
  front?.(ctx);
  limb(ctx, [sh[0] - 15, sh[1] + 11], hands[0], -8, 13, c[1]); // near arm
  disc(ctx, ...hands[0], 7.6, c[0], c[2], 1.2);
  ctx.restore();
}
function head(ctx, x, y, k, { face, calf, look, c }) {
  ctx.save(); ctx.translate(x, y); ctx.scale(k, k);
  for (const d of [-1, 1]) { // horns behind, then ears
    ctx.save(); ctx.scale(d, 1);
    if (calf) shape(ctx, "#5c4a3f", null, 0, q => { q.moveTo(9, -16); q.quadraticCurveTo(17, -22, 17, -29); q.quadraticCurveTo(22, -20, 16, -11); q.closePath(); });
    else {
      shape(ctx, grad(ctx, 10, 0, 44, -36, "#4b4038", "#8f8070"), "#352c26", 1, q => { q.moveTo(10, -19); q.quadraticCurveTo(34, -18, 42, -44); q.quadraticCurveTo(50, -18, 26, -7); q.quadraticCurveTo(16, -4, 10, -9); q.closePath(); });
      for (let i = 0; i < 3; i++) line(ctx, [[19 + i * 6, -18 - i * 3], [23 + i * 5, -9 - i * 5]], "rgba(30,22,18,.4)", 1.2);
    }
    oval(ctx, 25, -3, 9, 5, c[1], 0.45); oval(ctx, 25, -3, 5.5, 2.8, "#d8a59a", 0.45);
    ctx.restore();
  }
  shape(ctx, grad(ctx, -20, -20, 20, 20, c[0], c[1]), null, 0, q => { q.moveTo(-19, -10); q.quadraticCurveTo(-18, -24, 0, -24); q.quadraticCurveTo(18, -24, 19, -10); q.quadraticCurveTo(19, 6, 13, 15); q.quadraticCurveTo(0, 25, -14, 15); q.quadraticCurveTo(-19, 6, -19, -10); });
  if (calf) shape(ctx, "#5d463a", null, 0, q => { q.moveTo(-9, -22); q.quadraticCurveTo(-4, -32, 1, -24); q.quadraticCurveTo(6, -32, 9, -21); q.quadraticCurveTo(3, -14, -2, -18); q.closePath(); });
  else { shape(ctx, grad(ctx, 0, -36, 0, -14, "#ffd75c", "#e6a21f"), "#a66c10", 1, q => { q.moveTo(-17, -16); q.quadraticCurveTo(-15, -36, 0, -36); q.quadraticCurveTo(15, -36, 17, -16); q.closePath(); }); box(ctx, -20, -18, 40, 4.6, 2, "#f3bb3a", "#a66c10", 0.8); }
  oval(ctx, look * 3, 11, 16, 10.5, "#dcc3ba"); // muzzle
  for (const d of [-1, 1]) oval(ctx, look * 3 + d * 6, 8, 2.4, 3, "#6d4c48", d * 0.3);
  const ex = look * 2;
  if (face === "push") {
    for (const d of [-1, 1]) line(ctx, [[ex + d * 12, -8], [ex + d * 5, -4.5], [ex + d * 12, -1.5]], "#1f1a1c", 2.2);
    box(ctx, look * 3 - 7, 13.4, 14, 5, 2, "#fff", "#6d4c48", 1.1); for (const i of [-2.4, 2.4]) line(ctx, [[look * 3 + i, 13.6], [look * 3 + i, 18.2]], "#6d4c48", 0.8);
  } else {
    const wide = face === "oops" ? 1.25 : 1;
    for (const d of [-1, 1]) {
      oval(ctx, ex + d * 8.4, -5, 4.7 * wide, 5.4 * wide, "#fff"); disc(ctx, ex + d * 8.4 + look * 1.2, -4.6, 2.7, "#1f1a1c"); disc(ctx, ex + d * 8.4 + look * 1.2 - 0.9, -5.8, 0.9, "#fff");
      if (face === "oops") line(ctx, [[ex + d * 5, -13], [ex + d * 12, -14.5]], "#2c2628", 1.8);
    }
    if (face === "oops") oval(ctx, look * 3, 16, 3.4, 3.8, "#6d3a36");
    else if (face === "happy") shape(ctx, "#8d3a34", null, 0, q => { q.moveTo(look * 3 - 7, 13); q.quadraticCurveTo(look * 3, 22, look * 3 + 7, 13); q.closePath(); });
    else { ctx.beginPath(); ctx.arc(look * 3, 11.5, 5, 0.35, Math.PI - 0.35); ctx.strokeStyle = "#6d4c48"; ctx.lineWidth = 1.6; ctx.stroke(); }
  }
  ctx.restore();
}
/** Feet of a walk: d is the way covered in metres, live is 0 (standing) to 1. */
const strides = (d, live, spread = 16) => { const p = (d / 0.62) * TAU; return [[-spread + 12 * Math.sin(p) * live, -9 * Math.max(0, Math.cos(p)) * live], [spread - 12 * Math.sin(p) * live, -9 * Math.max(0, -Math.cos(p)) * live]]; };

// ---------- things ----------
/** A travelling chest; (x, y) is the middle of its bottom edge. */
function trunk(ctx, x, y, w, h, text, upright = false) {
  ctx.save(); ctx.translate(x, y);
  if (upright) { ctx.translate(w / 2, 0); ctx.rotate(-Math.PI / 2); ctx.translate(h / 2, 0); [w, h] = [h, w]; }
  const r = Math.min(w, h) * 0.08;
  box(ctx, -w / 2, -h, w, h, r, grad(ctx, 0, -h, 0, 0, "#c8874a", "#9a5b2b"), "#54300f", 1.6);
  for (let i = 1; i < 4; i++) line(ctx, [[-w / 2 + 3, -h + (h * i) / 4], [w / 2 - 3, -h + (h * i) / 4]], "rgba(84,48,15,.45)", 1.2);
  line(ctx, [[-w / 2 + r, -h + 2.2], [w / 2 - r, -h + 2.2]], "rgba(255,226,170,.6)", 1.6);
  for (const k of [-0.33, 0.33]) { ctx.fillStyle = "#2f6f73"; ctx.fillRect(w * k - w * 0.03, -h, w * 0.06, h); for (const j of [0.14, 0.5, 0.86]) disc(ctx, w * k, -h * j, Math.max(1, w * 0.011), "#f2d17c"); }
  const c = Math.min(w, h) * 0.2;
  for (const [sx, sy] of [[-1, 0], [1, 0], [-1, 1], [1, 1]]) shape(ctx, grad(ctx, 0, -h, 0, 0, "#f3d27a", "#b98523"), "#7b5613", 0.8, q => { const X = (sx * w) / 2, Y = sy ? -h : 0, dy = sy ? 1 : -1; q.moveTo(X, Y); q.lineTo(X - sx * c, Y); q.lineTo(X, Y + dy * c); q.closePath(); });
  ctx.restore();
  if (text) { const s = clamp(Math.min(w, h) * 0.24, 7.5, 17); const cx = x, cy = upright ? y - w / 2 : y - h / 2; const tw = width(ctx, text, s) + s; box(ctx, cx - tw / 2, cy - s * 0.8, tw, s * 1.6, s * 0.3, CREAM, "#7b5613", 1); block(ctx, text, cx, cy, 1e3, { size: s, weight: 800, align: "center", mid: true }); }
}
/** Stone guardian on a wooden pallet that is `h` tall in all; (x, y) = middle of the pallet's bottom. */
function statue(ctx, x, y, u, text) {
  ctx.save(); ctx.translate(x, y); ctx.scale(u, u);
  box(ctx, -55, -11, 110, 11, 2, grad(ctx, 0, -11, 0, 0, "#c48b4e", "#8f5a29"), "#54300f", 1.3); for (const i of [-34, 0, 34]) line(ctx, [[i, -10], [i, -1]], "rgba(84,48,15,.6)", 1.2);
  const st = grad(ctx, -40, -120, 40, 0, "#b9c4bd", "#7d8c86");
  const dk = "#56645f";
  box(ctx, -42, -26, 84, 15, 4, st, dk, 1.4); for (let i = -3; i <= 3; i++) { ctx.beginPath(); ctx.arc(i * 12, -20, 5, 0.2, Math.PI - 0.2); ctx.strokeStyle = dk; ctx.lineWidth = 1; ctx.stroke(); }
  shape(ctx, st, dk, 1.5, q => { q.moveTo(32, -26); q.bezierCurveTo(46, -52, 34, -80, 6, -84); q.lineTo(-22, -70); q.bezierCurveTo(-30, -50, -24, -36, -28, -26); q.closePath(); }); // seated body
  shape(ctx, st, dk, 1.4, q => { q.moveTo(30, -34); q.bezierCurveTo(54, -40, 52, -72, 40, -78); q.bezierCurveTo(44, -64, 38, -54, 26, -50); q.closePath(); }); // tail
  for (const d of [-20, -4]) box(ctx, d - 6, -48, 13, 23, 5, st, dk, 1.3);
  for (let i = 0; i < 8; i++) disc(ctx, -12 + 25 * Math.cos(i * 0.75 - 0.6) * 1.05, -88 + 23 * Math.sin(i * 0.75 - 0.6), 9.5, st, dk, 1.1); // mane
  shape(ctx, st, dk, 1.5, q => { q.moveTo(-34, -92); q.quadraticCurveTo(-34, -112, -12, -112); q.quadraticCurveTo(10, -112, 9, -90); q.quadraticCurveTo(8, -70, -12, -69); q.lineTo(-30, -70); q.quadraticCurveTo(-38, -78, -34, -92); });
  shape(ctx, dk, null, 0, q => { q.moveTo(-33, -79); q.quadraticCurveTo(-22, -84, -8, -78); q.quadraticCurveTo(-18, -70, -30, -73); q.closePath(); }); // jaws
  for (let i = 0; i < 3; i++) shape(ctx, "#eef2ec", null, 0, q => { q.moveTo(-30 + i * 6, -80); q.lineTo(-27 + i * 6, -75.5); q.lineTo(-24.5 + i * 6, -80.5); q.closePath(); });
  for (const e of [-26, -10]) { disc(ctx, e, -95, 5.4, "#eef2ec", dk, 1.2); disc(ctx, e - 1.2, -94.5, 2.4, "#2d3733"); }
  oval(ctx, -31, -86, 4.4, 3, dk); shape(ctx, st, dk, 1.2, q => { q.moveTo(0, -108); q.quadraticCurveTo(12, -122, 14, -106); q.quadraticCurveTo(8, -100, 2, -102); q.closePath(); });
  ctx.restore();
  tag(ctx, text, x + 14 * u, y - 5.5 * u, { size: clamp(9 * u, 8, 15) });
}
/** A log seen from its end. */
function log(ctx, x, y, r, a = 0) {
  disc(ctx, x, y, r, grad(ctx, x, y - r, x, y + r, "#d9a566", "#a86f35"), "#5e3a16", Math.max(1.2, r * 0.12));
  disc(ctx, x, y, r * 0.62, null, "rgba(94,58,22,.6)", Math.max(0.8, r * 0.06)); disc(ctx, x, y, r * 0.3, null, "rgba(94,58,22,.6)", Math.max(0.8, r * 0.06));
  line(ctx, [[x + r * 0.15 * Math.cos(a), y + r * 0.15 * Math.sin(a)], [x + r * 0.88 * Math.cos(a), y + r * 0.88 * Math.sin(a)]], "#5e3a16", Math.max(1.2, r * 0.13));
}

/** The spring balance between the load and the hand, with its rope. */
function balance(ctx, g, p, b, r, on) {
  const S = g.S, y = p.y, t = Math.max(6.5, 0.075 * S);
  const slack = b.F < 0.01 && !b.sliding;
  const rope = (x0, x1) => { ctx.beginPath(); ctx.moveTo(x0, y); ctx.quadraticCurveTo((x0 + x1) / 2, y + (slack ? 0.05 * S : 0), x1, y); ctx.strokeStyle = "#7b4a1c"; ctx.lineWidth = Math.max(2.4, 0.022 * S); ctx.stroke(); ctx.strokeStyle = "#e2b777"; ctx.lineWidth = Math.max(1, 0.01 * S); ctx.setLineDash([3, 3]); ctx.stroke(); ctx.setLineDash([]); };
  rope(p.right, p.hook);
  disc(ctx, p.right + 1, y, Math.max(2.4, 0.024 * S), null, "#7b5613", 2);
  line(ctx, [[p.hook, y], [p.tube + 6, y]], "#6c7682", Math.max(2.2, 0.024 * S)); disc(ctx, p.hook, y, Math.max(3, 0.03 * S), null, "#6c7682", 2);
  if (on) { ctx.save(); ctx.shadowColor = "#fff3b0"; ctx.shadowBlur = 16; box(ctx, p.tube, y - t, p.tubeW, 2 * t, t * 0.6, "#fff3b0"); ctx.restore(); }
  box(ctx, p.tube, y - t, p.tubeW, 2 * t, t * 0.55, grad(ctx, 0, y - t, 0, y + t, "#fdfaf0", "#d8dfe0"), "#3d5963", 1.6);
  // inside: the spring hangs on the hand side; the pointer rides on the hook's rod
  const zero = p.tube + p.tubeW - 0.05 * S, px = Math.max(p.tube + 3, zero - b.stretch * S);
  ctx.beginPath(); const n = 13; for (let i = 0; i <= n * 6; i++) { const q = i / (n * 6); const X = mix(px, p.tube + p.tubeW - 2, q), Y = y + t * 0.36 + Math.sin(q * n * TAU) * t * 0.3; i ? ctx.lineTo(X, Y) : ctx.moveTo(X, Y); }
  ctx.strokeStyle = "#8795a0"; ctx.lineWidth = Math.max(0.9, 0.008 * S); ctx.stroke();
  const big = r.scale / 4;
  for (let i = 0; i <= 20; i++) { const X = zero - (i / 20) * FULL * S; line(ctx, [[X, y - t * 0.92], [X, y - t * (i % 5 ? 0.62 : 0.4)]], "#3d5963", i % 5 ? 0.8 : 1.3); }
  if (!g.small) for (let i = 0; i <= 4; i++) block(ctx, num(i * big, 0), zero - (i / 4) * FULL * S, y - t * 0.12, 60, { size: 8.5, weight: 700, color: "#3d5963", align: "center", mid: true });
  shape(ctx, PULL, "#fff", 1, q => { q.moveTo(px - 0.018 * S, y - t); q.lineTo(px + 0.018 * S, y - t); q.lineTo(px + 0.006 * S, y + t * 0.8); q.lineTo(px - 0.006 * S, y + t * 0.8); q.closePath(); });
  rope(p.tube + p.tubeW, p.hand.x - 0.02 * S);
  box(ctx, p.tube + p.tubeW - 0.03 * S, y - t * 0.7, 0.045 * S, t * 1.4, 2, BRASS, "#7b5613", 1);
}

/** The magnifier: two surfaces pressed together, seen close up. */
function loupe(ctx, x, y, r, { top, bottom, rough = 0.5, film = 0, wet = false, roll = false, shift = 0, grooves = false, title }) {
  ctx.save();
  disc(ctx, x, y, r + 4, "#7a4a20"); disc(ctx, x, y, r + 1.5, BRASS); line(ctx, [[x + r * 0.76, y + r * 0.76], [x + r * 1.18, y + r * 1.18]], "#7a4a20", r * 0.17);
  ctx.beginPath(); ctx.arc(x, y, r, 0, TAU); ctx.clip();
  ctx.fillStyle = film ? (wet ? "#7cc4e6" : "#f3c14b") : "#fdf3d9"; ctx.fillRect(x - r, y - r, 2 * r, 2 * r);
  const amp = r * 0.2 * rough, gap = film * r * 0.13 + (roll ? r * 0.62 : 0);
  const edge = (dx, sign) => { const pts = []; for (let i = -9; i <= 9; i++) pts.push([x + ((i + dx) * r) / 6, y + sign * gap + (i % 2 ? amp : -amp) * (0.7 + 0.3 * Math.cos(i * 2.1))]); return pts; };
  const slide = ((shift * 2) % 2 + 2) % 2;
  shape(ctx, bottom, "rgba(0,0,0,.35)", 1.4, q => { q.moveTo(x - 2 * r, y + 2 * r); edge(0, 1).forEach(p => q.lineTo(p[0], p[1] + r * 0.02)); q.lineTo(x + 2 * r, y + 2 * r); q.closePath(); });
  shape(ctx, top, "rgba(0,0,0,.35)", 1.4, q => { q.moveTo(x - 3 * r, y - 2 * r); edge(slide, -1).forEach(p => q.lineTo(p[0], p[1] - r * 0.02)); q.lineTo(x + 3 * r, y - 2 * r); q.closePath(); });
  if (roll) for (const d of [-0.62, 0.62]) log(ctx, x + d * r, y, r * 0.58, shift * 2);
  if (grooves) for (let i = -2; i <= 2; i++) { const X = x + i * r * 0.42; box(ctx, X - r * 0.07, y - r * 0.55, r * 0.14, r * 0.55, 2, "#7cc4e6", "#2b6d8e", 1); force(ctx, X, y - r * 0.1, 0, -r * 0.3, "#1f6f96", r * 0.06); }
  ctx.restore();
  disc(ctx, x, y, r, null, "rgba(255,255,255,.35)", 2); ctx.beginPath(); ctx.arc(x, y, r * 0.84, 3.6, 4.5); ctx.strokeStyle = "rgba(255,255,255,.75)"; ctx.lineWidth = r * 0.07; ctx.lineCap = "round"; ctx.stroke();
  if (title) tag(ctx, title, x, y + r + (r > 45 ? 16 : 11), { size: r > 45 ? 12 : 9, lo: 4, hi: x + r + 30 });
}

// ---------- places ----------
function flowers(ctx, x, y, k, n, seed = 1) {
  for (let i = 0; i < n; i++) oval(ctx, x + (rnd(i, seed) - 0.5) * 58 * k, y + (rnd(i, seed + 1) - 0.5) * 30 * k, 7 * k, 5 * k, ["#3f7d3c", "#5a9a45"][i % 2], rnd(i, 3) * 3);
  for (let i = 0; i < n * 1.6; i++) { const X = x + (rnd(i, seed + 4) - 0.5) * 60 * k, Y = y + (rnd(i, seed + 5) - 0.5) * 32 * k; ctx.fillStyle = ["#d42c86", "#ef5aa6", "#b81f70"][i % 3]; for (let j = 0; j < 3; j++) oval(ctx, X + 2.6 * k * Math.cos(j * 2.1), Y + 2.6 * k * Math.sin(j * 2.1), 3 * k, 2.2 * k, ctx.fillStyle, j * 2.1); }
}
function lantern(ctx, x, y, k, color) {
  line(ctx, [[x, y - 40 * k], [x, y - 13 * k]], "#6b3d18", 1.5);
  ctx.save(); ctx.globalAlpha = 0.35; disc(ctx, x, y, 25 * k, "#ffe9a0"); ctx.restore();
  oval(ctx, x, y, 14 * k, 12 * k, color); for (const d of [-0.62, -0.2, 0.2, 0.62]) { ctx.beginPath(); ctx.ellipse(x, y, Math.abs(14 * k * d), 12 * k, 0, 0, TAU); ctx.strokeStyle = "rgba(60,20,10,.25)"; ctx.lineWidth = 1; ctx.stroke(); }
  box(ctx, x - 6 * k, y - 14 * k, 12 * k, 4 * k, 1, "#6b3d18"); box(ctx, x - 6 * k, y + 10 * k, 12 * k, 4 * k, 1, "#6b3d18"); line(ctx, [[x, y + 14 * k], [x, y + 24 * k]], color, 2);
}
/** Floor boards or another covering, tileable in x. Drawn from y = 0 (against the wall) to h. */
function floorTile(ctx, w, h, kind) {
  if (kind === "tham") {
    ctx.fillStyle = grad(ctx, 0, 0, 0, h, "#8e2434", "#b23a48"); ctx.fillRect(0, 0, w, h);
    const n = Math.max(2, Math.round(w / 64)), d = w / n;
    for (let i = 0; i < n; i++) for (const [q, c] of [[1, "#f0c56a"], [0.6, "#7a1c2b"], [0.3, "#f0c56a"]]) shape(ctx, c, null, 0, p => { p.moveTo((i + 0.5) * d, h * (0.5 - 0.3 * q)); p.lineTo((i + 0.5 + 0.4 * q) * d, h * 0.5); p.lineTo((i + 0.5) * d, h * (0.5 + 0.3 * q)); p.lineTo((i + 0.5 - 0.4 * q) * d, h * 0.5); p.closePath(); });
    for (let i = 0; i < w * 0.8; i++) { ctx.fillStyle = "rgba(255,220,200,.16)"; ctx.fillRect(rnd(i, 7) * w, rnd(i, 8) * h, 1.4, 3); }
  } else if (kind === "kinh") {
    ctx.fillStyle = grad(ctx, 0, 0, 0, h, "#8fc7cf", "#d6f1f2"); ctx.fillRect(0, 0, w, h);
    const n = Math.max(2, Math.round(w / 170)), d = w / n;
    for (let i = 0; i < n; i++) { for (const [o, q] of [[0.15, 0.13], [0.34, 0.04]]) shape(ctx, "rgba(255,255,255,.55)", null, 0, p => { p.moveTo((i + o) * d + h * 0.6, 0); p.lineTo((i + o + q) * d + h * 0.6, 0); p.lineTo((i + o + q) * d, h); p.lineTo((i + o) * d, h); p.closePath(); }); line(ctx, [[(i + 0.9) * d + h * 0.3, 0], [(i + 0.9) * d, h]], "rgba(40,110,120,.5)", 1.4); }
  } else if (kind === "giay") {
    ctx.fillStyle = grad(ctx, 0, 0, 0, h, "#8d6a43", "#b98d5a"); ctx.fillRect(0, 0, w, h);
    for (let i = 0; i < (w * h) / 11; i++) { ctx.fillStyle = ["rgba(60,36,16,.55)", "rgba(255,236,196,.55)", "rgba(110,72,36,.6)"][i % 3]; const z = 1 + rnd(i, 4) * 1.6; ctx.fillRect(rnd(i, 1) * w, rnd(i, 2) * h, z, z); }
  } else if (kind === "stone" || kind === "wet") {
    const wet = kind === "wet";
    ctx.fillStyle = wet ? grad(ctx, 0, 0, 0, h, "#4d5f6e", "#6d8292") : grad(ctx, 0, 0, 0, h, "#b39a78", "#d3bd98"); ctx.fillRect(0, 0, w, h);
    const rows = 4, n = Math.max(3, Math.round(w / 90)), d = w / n;
    for (let j = 0; j < rows; j++) { const y0 = h * (j / rows) ** 1.35, y1 = h * ((j + 1) / rows) ** 1.35; line(ctx, [[0, y0], [w, y0]], "rgba(40,30,20,.28)", 1.2); for (let i = 0; i < n; i++) line(ctx, [[(i + (j % 2) * 0.5) * d, y0], [(i + (j % 2) * 0.5) * d - (y1 - y0) * 0.35, y1]], "rgba(40,30,20,.28)", 1.2); }
    if (wet) for (let i = 0; i < n; i++) { ctx.save(); ctx.globalAlpha = 0.4; oval(ctx, (i + 0.4) * d, h * (0.35 + 0.4 * rnd(i, 3)), d * 0.3, h * 0.09, "#bfe0f0"); ctx.restore(); }
  } else {
    ctx.fillStyle = grad(ctx, 0, 0, 0, h, "#7d4522", "#a8652f", "#b97639"); ctx.fillRect(0, 0, w, h);
    const rows = 5;
    for (let j = 0; j < rows; j++) {
      const y0 = h * (j / rows) ** 1.4, y1 = h * ((j + 1) / rows) ** 1.4;
      if (j % 2) { ctx.fillStyle = "rgba(255,214,150,.09)"; ctx.fillRect(0, y0, w, y1 - y0); }
      line(ctx, [[0, y0], [w, y0]], "rgba(58,28,8,.6)", 1.3);
      const n = Math.max(2, Math.round(w / 230)), d = w / n;
      for (let i = 0; i < n; i++) { const X = (i + rnd(j, 5)) * d; for (const o of [0, w, -w]) line(ctx, [[X + o, y0], [X + o - (y1 - y0) * 0.3, y1]], "rgba(58,28,8,.6)", 1.2); for (const o of [0, w, -w]) line(ctx, [[X + o + 30, (y0 + y1) / 2], [X + o + 90 + 40 * rnd(i, j), (y0 + y1) / 2]], "rgba(58,28,8,.2)", 1); }
    }
  }
}
/** One stretch of an old yellow town house, inside. k = px per metre / 100. */
function roomTile(ctx, w, h, S) {
  const k = S / 100;
  ctx.fillStyle = grad(ctx, 0, 0, 0, h, "#e9a63a", "#f6c868", "#f1b94f"); ctx.fillRect(0, 0, w, h);
  for (let i = 0; i < 26; i++) { ctx.save(); ctx.globalAlpha = 0.1; oval(ctx, rnd(i, 1) * w, rnd(i, 2) * h, (20 + 40 * rnd(i, 3)) * k, (8 + 14 * rnd(i, 4)) * k, i % 2 ? "#fff1c4" : "#b56a14"); ctx.restore(); }
  const dado = h - 0.42 * S;
  ctx.fillStyle = "#1f7d78"; ctx.fillRect(0, dado, w, h - dado); ctx.fillStyle = "#2b9a93"; ctx.fillRect(0, dado, w, 5 * k); ctx.fillStyle = "#155d59"; ctx.fillRect(0, h - 8 * k, w, 8 * k);
  const n = Math.round(w / (0.5 * S)); for (let i = 0; i < n; i++) box(ctx, (i + 0.12) * (w / n), dado + 11 * k, (w / n) * 0.76, 0.42 * S - 26 * k, 3, null, "#155d59", 1.4);
  // window on the street, shutters open
  const wx = 0.56 * w, ww = 1.05 * S, wh = Math.min(1.05 * S, dado - 26 * k), wy = dado - wh - 9 * k;
  box(ctx, wx - ww / 2 - 7 * k, wy - 7 * k, ww + 14 * k, wh + 14 * k, 4, "#5b3416");
  ctx.save(); ctx.beginPath(); ctx.rect(wx - ww / 2, wy, ww, wh); ctx.clip();
  ctx.fillStyle = grad(ctx, 0, wy, 0, wy + wh, "#8fd2ea", "#fdf0cf"); ctx.fillRect(wx - ww / 2, wy, ww, wh);
  disc(ctx, wx + ww * 0.26, wy + wh * 0.2, 11 * k, "#fff6cc");
  for (const [dx, hh, c] of [[-0.42, 0.62, "#e8963c"], [-0.02, 0.5, "#f0b957"], [0.36, 0.58, "#dc8433"]]) {
    const X = wx + dx * ww, Y = wy + wh * (1 - hh); ctx.fillStyle = c; ctx.fillRect(X - 0.2 * ww, Y, 0.4 * ww, wh * hh);
    shape(ctx, "#93402a", null, 0, q => { q.moveTo(X - 0.24 * ww, Y + 3 * k); q.lineTo(X - 0.15 * ww, Y - 13 * k); q.lineTo(X + 0.15 * ww, Y - 13 * k); q.lineTo(X + 0.24 * ww, Y + 3 * k); q.closePath(); });
    for (const d of [-0.09, 0.09]) box(ctx, X + d * ww - 5 * k, Y + 14 * k, 10 * k, 15 * k, 1, "#1f7d78");
  }
  for (let i = 0; i < 4; i++) lantern(ctx, wx - ww * 0.36 + i * ww * 0.24, wy + (10 + 5 * Math.sin(i * 1.4)) * k, 0.42 * k, ["#e2483d", "#f2a024", "#2c9c8f", "#e2483d"][i]);
  ctx.restore();
  line(ctx, [[wx, wy], [wx, wy + wh]], "#5b3416", 3 * k); line(ctx, [[wx - ww / 2, wy + wh * 0.42], [wx + ww / 2, wy + wh * 0.42]], "#5b3416", 3 * k);
  for (const d of [-1, 1]) { const X = wx + d * (ww / 2 + 7 * k + 0.17 * S); box(ctx, X - 0.17 * S, wy - 3 * k, 0.34 * S, wh + 6 * k, 3, grad(ctx, 0, wy, 0, wy + wh, "#2b9a93", "#1a6f6a"), "#124b48", 1.4); for (let i = 1; i < 11; i++) line(ctx, [[X - 0.12 * S, wy + (wh * i) / 11], [X + 0.12 * S, wy + (wh * i) / 11]], "#124b48", 1.1); }
  flowers(ctx, wx + ww * 0.36, wy + wh + 1 * k, 0.85 * k, 16, 3);
  // a lamp, a picture and a packed shelf
  if (h > 1.3 * S) lantern(ctx, 0.81 * w, h - 1.38 * S, 1.05 * k, "#e2483d");
  const px = 0.945 * w, py = Math.max(16 * k, dado - 0.86 * S);
  box(ctx, px - 0.3 * S, py, 0.6 * S, 0.42 * S, 3, "#5b3416"); box(ctx, px - 0.26 * S, py + 4 * k, 0.52 * S, 0.42 * S - 8 * k, 2, "#cfe6d8");
  shape(ctx, "#6fa777", null, 0, q => { q.moveTo(px - 0.26 * S, py + 0.38 * S); q.lineTo(px - 0.1 * S, py + 0.15 * S); q.lineTo(px + 0.04 * S, py + 0.3 * S); q.lineTo(px + 0.13 * S, py + 0.2 * S); q.lineTo(px + 0.26 * S, py + 0.38 * S); q.closePath(); }); disc(ctx, px + 0.14 * S, py + 0.11 * S, 0.04 * S, "#e8743a");
}
/** The street: a row of houses under the sky. */
function streetTile(ctx, w, h, S, rain) {
  const k = S / 100;
  ctx.fillStyle = rain ? grad(ctx, 0, 0, 0, h, "#6f8798", "#a9bac2") : grad(ctx, 0, 0, 0, h, "#7cc8e8", "#fdebc4"); ctx.fillRect(0, 0, w, h);
  if (!rain) disc(ctx, 0.16 * w, 0.16 * h, 22 * k, "#fff3bf");
  for (let i = 0; i < 4; i++) { ctx.save(); ctx.globalAlpha = rain ? 0.55 : 0.8; for (let j = 0; j < 4; j++) oval(ctx, (0.1 + i * 0.26) * w + j * 17 * k, h * (0.14 + 0.09 * rnd(i, 2)) - (j % 2) * 7 * k, 20 * k, 10 * k, rain ? "#5d7281" : "#fff"); ctx.restore(); }
  const n = Math.max(3, Math.round(w / (1.35 * S))), d = w / n;
  for (let i = 0; i < n; i++) {
    const X = i * d, H = Math.min(h * 0.8, (1.12 + 0.3 * rnd(i, 8)) * S), Y = h - H, c = [["#f3bd55", "#e09a33"], ["#ecaa42", "#cd8427"], ["#f7cd74", "#e4a845"]][i % 3];
    ctx.fillStyle = grad(ctx, 0, Y, 0, h, ...c); ctx.fillRect(X + 1, Y, d - 2, H);
    shape(ctx, "#93402a", "#6b2a18", 1.2, q => { q.moveTo(X - 6 * k, Y + 5 * k); q.lineTo(X + 14 * k, Y - 20 * k); q.lineTo(X + d - 14 * k, Y - 20 * k); q.lineTo(X + d + 6 * k, Y + 5 * k); q.closePath(); });
    for (let j = 1; j < 9; j++) line(ctx, [[X + (j * d) / 9, Y - 18 * k], [X + (j * d) / 9 + (j - 4.5) * 1.6 * k, Y + 3 * k]], "rgba(60,20,10,.35)", 1.1);
    const m = X + d / 2; box(ctx, m - 0.19 * S, h - 0.72 * S, 0.38 * S, 0.72 * S, 3, "#1f7d78", "#124b48", 1.4); line(ctx, [[m, h - 0.72 * S], [m, h]], "#124b48", 1.4);
    if (H > 1.08 * S) for (const o of [-0.33, 0.33]) { box(ctx, m + o * d - 0.1 * S, Y + 0.16 * S, 0.2 * S, 0.24 * S, 2, "#2b9a93", "#124b48", 1.2); line(ctx, [[m + o * d, Y + 0.16 * S], [m + o * d, Y + 0.4 * S]], "#124b48", 1); }
    lantern(ctx, X + 0.2 * d, h - 0.72 * S, 0.62 * k, ["#e2483d", "#f2a024", "#d43a7f"][i % 3]);
    if (i % 2) flowers(ctx, X + d - 10 * k, Y + 8 * k, 0.95 * k, 18, i + 2);
  }
  if (rain) { ctx.fillStyle = "rgba(60,85,105,.28)"; ctx.fillRect(0, 0, w, h); }
}
/** Backdrop, floor and the front of the floor. Returns where the wall meets the floor. */
function scene(ctx, g, place, cover, off = 0, rain = false) {
  const back = Math.round(g.small ? 15 : 34);
  const front = Math.round(g.trayH ? g.lane : g.lane * 0.62);
  const y = Math.round(g.base) - back;
  const wallH = y - g.signH + 4;
  const w = Math.max(g.w, Math.round(5.4 * g.S));
  const wall = layer(place + (rain ? "-rain" : ""), w, wallH, (q, W, H) => (place === "room" ? roomTile(q, W, H, g.S) : streetTile(q, W, H, g.S, rain)));
  scroll(ctx, wall, g.signH - 4, w, wallH, off * (place === "room" ? 1 : 0.8));
  const fl = layer(`floor-${cover}`, w, back + front, (q, W, H) => floorTile(q, W, H, cover));
  scroll(ctx, fl, y, w, back + front, off);
  const y1 = y + back + front;
  ctx.fillStyle = grad(ctx, 0, y, 0, y + 9, "rgba(40,18,4,.42)", "rgba(40,18,4,0)"); ctx.fillRect(0, y, g.w, 9);
  ctx.fillStyle = place === "room" ? "#5c3115" : "#5f5548"; ctx.fillRect(0, y1, g.w, g.h - y1);
  ctx.fillStyle = "rgba(255,226,170,.25)"; ctx.fillRect(0, y1, g.w, 2);
  if (!g.small && place === "room") for (let x = -((off % 120) + 120) % 120; x < g.w; x += 120) { ctx.fillStyle = "rgba(30,12,2,.35)"; ctx.fillRect(x, y1 + 10, 3, g.h); }
  return y;
}
function rainfall(ctx, s, g) {
  ctx.save(); ctx.strokeStyle = "rgba(225,242,250,.5)"; ctx.lineWidth = 1.2; ctx.beginPath();
  for (let i = 0; i < (g.small ? 40 : 90); i++) { const q = (s._clock * (1.5 + rnd(i, 3)) + rnd(i, 4)) % 1, X = rnd(i, 1) * g.w * 1.1 - q * 26, Y = g.signH + q * (g.base - g.signH + 30); ctx.moveTo(X, Y); ctx.lineTo(X - 3, Y + 12); }
  ctx.stroke(); ctx.restore();
}
const shadow = (ctx, x, y, w, k = 1) => { ctx.save(); ctx.globalAlpha = 0.3 * k; oval(ctx, x, y + 1, w / 2, Math.max(2.5, w * 0.045), "#2a1204"); ctx.restore(); };

// ---------- the balance jobs ----------
const hatchBar = (ctx, x, y, w, h, color, hatch) => { if (w < 0.5) return; box(ctx, x, y, w, h, Math.min(3, w / 2), color); if (!hatch) return; ctx.save(); ctx.beginPath(); ctx.rect(x, y, w, h); ctx.clip(); ctx.beginPath(); for (let i = x - h; i < x + w; i += 6) { ctx.moveTo(i, y + h); ctx.lineTo(i + h, y); } ctx.strokeStyle = "rgba(255,246,225,.8)"; ctx.lineWidth = 1.6; ctx.stroke(); ctx.restore(); };
const hidden = s => asking(s); // friction is not shown before the guess
function board(ctx, s, g, p) {
  const r = rigOf(s), b = s._body, q = reading(b, r), sm = g.small;
  const x = sm ? 8 : 20, y = g.top + (sm ? 4 : 8), w = sm ? 214 : 400;
  const free = g.base - p.size.h * p.size.n * g.S - (r.support === "rollers" ? 2 * LOG_R * g.S : 0) - y - (sm ? 10 : 26);
  const full = free >= (sm ? 82 : 150);
  const h = full ? Math.min(free, sm ? (s.job === "pull" && s.part === 1 ? 78 : 104) : 212) : sm ? 40 : 76;
  box(ctx, x + 2, y + 3, w, h, 7, "rgba(60,25,5,.28)"); box(ctx, x, y, w, h, 7, "#fffaf0", "#7a4a20", sm ? 1.6 : 2.4);
  if (!sm) for (const d of [16, w - 16]) disc(ctx, x + d, y + 1, 4, BRASS, "#7b5613");
  const fs = sm ? 10 : 14.5, rowH = sm ? 16 : 27, lx = x + (sm ? 7 : 16), bx = lx + (sm ? 45 : 76), bw = w - (bx - x) - (sm ? 66 : 104);
  const y0 = y + (sm ? 12 : 24), gone = hidden(s);
  const max = r.scale;
  [["Lực kéo", q.F, PULL, false], ["Ma sát", q.f, FRIC, true]].forEach(([name, v, c, hatch], i) => {
    const Y = y0 + i * rowH, H = sm ? 9 : 14, none = hatch && gone;
    block(ctx, name, lx, Y, 90, { size: fs, weight: 700, color: c, mid: true });
    box(ctx, bx, Y - H / 2, bw, H, 3, "#f0e3c8"); if (none) box(ctx, bx, Y - H / 2, bw, H, 3, null, FRIC, 1); else hatchBar(ctx, bx, Y - H / 2, Math.min(bw, (bw * v) / max), H, c, hatch);
    block(ctx, none ? "?" : newton(v), x + w - (sm ? 21 : 34), Y, 90, { size: fs + 0.5, weight: 800, color: c, align: "right", mid: true });
  });
  if (!gone) block(ctx, q.F === q.f ? "=" : q.F > q.f ? ">" : "<", x + w - (sm ? 11 : 18), y0 + rowH / 2, 40, { size: sm ? 15 : 24, weight: 800, align: "center", mid: true });
  if (!full) return;
  let gy = y0 + rowH * 1.62;
  if (s.job === "pull" && s.part === 1) {
    const list = marksOf(s), cw = (w - (sm ? 14 : 32) - 12) / 3, ch = sm ? 21 : 32;
    for (let i = 0; i < 3; i++) { const X = lx + i * (cw + 6), on = list[i] != null, pop = i === list.length - 1 ? 1 + 0.12 * Math.max(0, 1 - (s._clock - (s._tick ?? -9)) * 3) : 1; box(ctx, X, gy, cw, ch * pop, 5, on ? "#e2f2dc" : "#f6ebd3", on ? GREEN : "#c4a878", 1.3); block(ctx, on ? `✓ ${list[i]} = ${list[i]}` : `lần ${i + 1}`, X + cw / 2, gy + ch / 2, cw - 4, { size: fs, weight: 700, color: on ? GREEN : "#7a6240", align: "center", mid: true }); }
    gy += ch + (sm ? 6 : 12);
    if (sm) { if (!gone) block(ctx, "Lực kéo = lực ma sát, khi còn đứng yên", x + w / 2, gy, w - 12, { size: 9, weight: 600, color: "#7a6240", align: "center" }); return; }
  }
  // the recorder's paper: both forces against time
  const ax = lx + (sm ? 18 : 30), ay = y + h - (sm ? 7 : 12), aw = x + w - (sm ? 8 : 16) - ax, ah = ay - gy;
  if (ah < 24) return;
  for (const f of [0, 0.5, 1]) { line(ctx, [[ax, ay - f * ah], [ax + aw, ay - f * ah]], f ? "#e8d9b8" : "#8a6d43", f ? 1 : 1.4); block(ctx, num(f * max, 0), ax - 4, ay - f * ah, 40, { size: sm ? 8 : 10.5, weight: 600, color: "#7a6240", align: "right", mid: true }); }
  const span = 10, tape = gone ? [] : s._tape, end = Math.max(span, s._tapeT), X = t => ax + ((t - end + span) / span) * aw, Y = v => ay - (Math.min(v, max) / max) * ah;
  const seen = tape.filter(o => o.t >= end - span);
  if (seen.length < 2) { block(ctx, gone ? "Băng giấy ghi hai lực theo thời gian" : "Băng giấy: kéo để bút chạy", ax + aw / 2, ay - ah / 2, aw - 8, { size: sm ? 9 : 12, weight: 500, color: "#9a7d50", align: "center", mid: true }); return; }
  line(ctx, seen.map(o => [X(o.t), Y(o.F)]), PULL, sm ? 2.4 : 4);
  line(ctx, seen.map(o => [X(o.t), Y(o.f)]), FRIC, sm ? 1.6 : 2.6, sm ? [4, 4] : [7, 6]);
  const k = seen.findIndex((o, i) => i && o.on && !seen[i - 1].on);
  if (k > 0 && r.support !== "rollers") { const o = seen[k - 1], t = newton(maxStatic(r)); disc(ctx, X(o.t), Y(maxStatic(r)), sm ? 2.6 : 4, "#fff", FRIC, 1.6); const left = X(o.t) - ax > (sm ? 30 : 90); block(ctx, sm ? t : `lớn nhất ${t}`, X(o.t) + (left ? -6 : 6), Y(maxStatic(r)) - (sm ? 4 : 9), 120, { size: sm ? 8.5 : 11, weight: 700, color: FRIC, align: left ? "right" : "left", mid: true }); }
}

function drawLoad(ctx, s, g, p) {
  const r = rigOf(s), u = g.S / 100, up = r.support === "rollers" ? 2 * LOG_R * g.S : 0;
  const pop = 1 + 0.05 * Math.max(0, Math.sin(clamp((s._clock - (s._pop ?? -9)) * 4, 0, 1) * Math.PI));
  const W = p.size.w * g.S, x = s._pose + s._body.x;
  shadow(ctx, p.cx, g.base, W * 1.08);
  if (r.support === "rollers") {
    const n = s.job === "roll" ? LOGS : 3, span = W * 1.02;
    for (let i = 0; i < n; i++) {
      const at = ((((i + 0.5) / n) * span - (x * g.S) / 2) % span + span) % span; // a log lags behind by half the way
      const edge = Math.min(at, span - at) / (0.14 * span); // the one left behind is carried round to the front
      log(ctx, p.cx - span / 2 + at, g.base - LOG_R * g.S, LOG_R * g.S * clamp(0.35 + edge, 0.35, 1), x / LOG_R / 2);
    }
  } else if (s.job === "roll") {
    for (const d of [-0.43, 0.43]) box(ctx, p.cx + d * W - 0.07 * g.S, g.base - 2 * LOG_R * g.S, 0.14 * g.S, 2 * LOG_R * g.S, 2, grad(ctx, 0, g.base - 0.17 * g.S, 0, g.base, "#8a5a2c", "#5f3a18"), "#3f240c", 1.2);
    for (let i = 0; i < LOGS; i++) { const X = p.cx + (i - 1) * 0.24 * W, Y = g.base - LOG_R * g.S; if (i < s.logs) log(ctx, X, Y, LOG_R * g.S, 0.6 * i); else { ctx.save(); ctx.setLineDash([3, 3]); const on = s._drag?.kind === "log"; disc(ctx, X, Y, LOG_R * g.S * (on ? 1.05 + 0.08 * Math.sin(s._clock * 7) : 1), on ? "rgba(255,240,170,.75)" : "rgba(255,246,225,.3)", CREAM, 1.8); ctx.restore(); } }
  }
  if (s.job === "roll") { statue(ctx, p.cx, g.base - 2 * LOG_R * g.S, u, `${STATUE} kg`); return; }
  const H = p.size.h * g.S;
  if (p.size.n === 1) trunk(ctx, p.cx, g.base - up, W * pop, H * pop, `${num(r.mass)} kg`, r.support === "narrow");
  else for (let i = 0; i < p.size.n; i++) trunk(ctx, p.cx + (i % 2 ? 2 : 0), g.base - up - i * H, W, H * pop, `${CHEST} kg`);
}
function puller(ctx, s, g, p) {
  const r = rigOf(s), b = s._body, calf = s.job === "roll" && s.logs === LOGS, k = calf ? 0.76 : 1, u = (g.S / 100) * k;
  const e = clamp(b.F / (s.job === "roll" && !calf ? r.max : maxStatic(r)), 0, 1);
  const lean = 0.05 + 0.5 * e, x = p.hand.x + (0.44 + 0.05 * e) * g.S * k;
  const h = [(p.hand.x - x) / u, (p.hand.y - g.base) / u];
  const feet = strides(s._pose + b.x + b.stretch * 0.6, clamp(b.v / 0.08, 0, 1), 17 + 6 * e).map(([a, c]) => [a - 7 * e, c]);
  shadow(ctx, x, g.base, 70 * u);
  buffalo(ctx, x + (e > 0.8 && !b.sliding ? Math.sin(s._clock * 40) * 0.7 : 0), g.base, u, { lean, hands: [h, [h[0] + 5, h[1] + 1]], feet, hip: [2 + 9 * e, -44 + 4 * e], face: calf ? "happy" : e > 0.6 && !b.sliding ? "push" : b.sliding ? "happy" : "calm", calf });
  if (e > 0.6 && !b.sliding && !calf) for (let i = 0; i < 3; i++) { const q = (s._clock * 1.4 + i / 3) % 1; oval(ctx, x + (6 + 34 * q + i * 4) * u, g.base - (150 - 50 * q * q - i * 6) * u, 2.6 * u, 3.8 * u, `rgba(120,200,240,${1 - q})`); }
}
/** The two forces along the floor, drawn to the same scale. */
function rigArrows(ctx, s, g, p) {
  const r = rigOf(s), b = s._body, q = reading(b, r), sm = g.small, t = sm ? 6 : 11;
  const len = v => (v ? Math.max(sm ? 7 : 11, (v / r.scale) * 0.95 * g.S) : 0);
  const y = g.base - (sm ? 11 : 24), ly = g.base + (sm ? 15 : 32), fs = sm ? 10 : 14.5;
  const F = len(q.F), f = len(q.f);
  if (q.F) { force(ctx, p.right + 2, y, F, 0, PULL, t); tag(ctx, `Lực kéo ${newton(q.F)}`, p.right + 2 + F / 2, ly, { size: fs, color: PULL, lo: p.cx + 3, hi: g.w - 4 }); }
  if (hidden(s)) {
    ctx.save(); ctx.setLineDash([4, 4]); box(ctx, p.left - 0.5 * g.S, g.base - t, 0.48 * g.S, t * 2, t, "rgba(255,246,225,.85)", FRIC, 1.8); ctx.restore(); block(ctx, "?", p.left - 0.26 * g.S, g.base, 40, { size: sm ? 12 : 21, weight: 800, color: FRIC, align: "center", mid: true });
    tag(ctx, "Ma sát ?", p.left - 0.26 * g.S, ly, { size: fs, color: FRIC, lo: 4, hi: p.cx - 3 });
  } else if (q.f) { force(ctx, p.left - 2, g.base - (sm ? 3 : 5), -f, 0, FRIC, t, true); tag(ctx, `Ma sát ${newton(q.f)}`, p.left - f / 2, ly, { size: fs, color: FRIC, lo: 4, hi: p.cx - 3 }); }
  else if (!q.F) tag(ctx, "Ma sát 0 N", p.left - 0.2 * g.S, ly, { size: fs, color: FRIC, lo: 4, hi: p.cx - 3 });
  if (b.sliding && b.v > 0.03 && r.support !== "rollers") for (let i = 0; i < 5; i++) { const z = (s._clock * 1.6 + i / 5) % 1; ctx.save(); ctx.globalAlpha = 0.5 * (1 - z); disc(ctx, p.left - z * 0.35 * g.S - 4, g.base - (3 + 16 * z * rnd(i, 3)) * g.S / 100, (3 + 7 * z) * g.S / 100, "#e9d3ac"); ctx.restore(); }
}
function drawRig(ctx, s, g) {
  const r = rigOf(s), b = s._body, p = rigPlace(s, g);
  scene(ctx, g, s.job === "roll" ? "street" : "room", r.surface, (s._pose + s._cam) * g.S);
  board(ctx, s, g, p);
  drawLoad(ctx, s, g, p);
  const on = s._hover === "handle" || s._drag?.kind === "handle";
  balance(ctx, g, p, b, r, on);
  puller(ctx, s, g, p);
  rigArrows(ctx, s, g, p);
  // the reading, big, above the balance
  tag(ctx, newton(reading(b, r).F), p.tube + p.tubeW / 2, p.y - (g.small ? 17 : 32), { size: g.small ? 12 : 19, color: "#fff", fill: PULL, stroke: "#fff" });
  if (!asking(s) && !b.sliding && !s._drag && !(s.won && b.F === 0) && !s._touched) { // where to take hold
    const a = 3 * Math.sin(s._clock * 4), X = p.hand.x, Y = p.hand.y, z = g.small ? 6 : 10;
    ctx.save(); ctx.globalAlpha = 0.65; disc(ctx, X, Y, (g.small ? 15 : 25) + a, null, "#fff3b0", 3); ctx.restore();
    for (const d of [-1, 1]) line(ctx, [[X + d * ((g.small ? 20 : 34) + a), Y - z], [X + d * ((g.small ? 20 : 34) + a + z), Y], [X + d * ((g.small ? 20 : 34) + a), Y + z]], "#fff3b0", g.small ? 3 : 4.5);
  }
}

// ---------- the little films of job 3 ----------
const stars = (ctx, x, y, r, t) => { for (let i = 0; i < 4; i++) { const a = t * 5 + (i * TAU) / 4; shape(ctx, "#ffe14d", "#a66c10", 0.8, q => { for (let j = 0; j < 10; j++) { const z = (j % 2 ? 0.45 : 1) * r * 0.32, c = (j * TAU) / 10 - TAU / 4; q.lineTo(x + r * Math.cos(a) + z * Math.cos(c), y + r * 0.35 * Math.sin(a) + z * Math.sin(c)); } q.closePath(); }); } };
const target = (ctx, s, x, y, r) => { const on = s._drag?.kind === "tool" || s._hover?.startsWith?.("tool-"); ctx.save(); ctx.setLineDash([5, 5]); ctx.lineDashOffset = -s._clock * 14; disc(ctx, x, y, r + 2 * Math.sin(s._clock * 4), on ? "rgba(255,243,176,.55)" : "rgba(255,246,225,.22)", "#fff", 2.6); ctx.restore(); };
const parcel = (ctx, x, y, w, h, text) => { box(ctx, x - w / 2, y - h, w, h, 3, grad(ctx, 0, y - h, 0, y, "#e8b877", "#c98f4a"), "#7a4a20", 1.4); ctx.fillStyle = "rgba(255,246,225,.65)"; ctx.fillRect(x - w * 0.07, y - h, w * 0.14, h); if (text) block(ctx, text, x, y - h * 0.4, w - 4, { size: Math.min(15, h * 0.3), weight: 800, align: "center", mid: true }); };
/** Where the tool belongs, for the running part. */
function hotSpot(s, g) {
  const S = g.S, B = g.base;
  if (s.part === 1) return { x: g.w * 0.42 + 0.1 * S, y: B - 0.17 * S };
  if (s.part === 3) return { x: g.w * 0.47 + 0.48 * S, y: B - 0.8 * S };
  if (s.part === 4) return { x: g.w * 0.3 + 0.5 * S, y: B - 0.62 * S };
  return { x: g.w * 0.5, y: B - 0.02 * S };
}
const toolLoupe = tool => ({ sand: { rough: 1.15 }, oil: { rough: 0.45, film: 1 }, roller: { rough: 0.3, roll: true } })[tool] ?? { rough: 0.35 };
function drawFriend(ctx, s, g) {
  const S = g.S, u = S / 100, B = g.base, sm = g.small, k = place(s)?.key ?? "walk";
  const c = s._clip, tool = c?.tool ?? s._shown?.tool, t = c ? c.t / c.dur : s._shown ? 1 : 0, T = c?.t ?? 0;
  const spot = hotSpot(s, g), idle = !c && !s._shown;
  const lr = sm ? 32 : 78, lx = g.w - lr - (sm ? 12 : 34), ly = g.top + lr + (sm ? 8 : 18);
  if (k === "shoe") {
    scene(ctx, g, "street", "wet", 0, true);
    const x0 = g.w * 0.42, sw = 0.52 * S, sh = 0.17 * S;
    for (let i = 3; i >= 1; i--) { box(ctx, x0 + (i - 1) * sw, B - i * sh, g.w, i * sh + 2, 2, grad(ctx, 0, B - i * sh, 0, B, "#a9b4b6", "#77858a"), "#4c595e", 1.4); ctx.fillStyle = "rgba(205,235,248,.6)"; ctx.fillRect(x0 + (i - 1) * sw + 4, B - i * sh + 2, sw * 0.7, 2.5); }
    let o = { x: x0 - 0.34 * S, y: B, feet: [[-14, 0], [16, 0]], face: "calm", rot: 0 };
    const lift = [[-31, -142], [31, -142]];
    if (tool === "sand" && t) { const q = clamp(t * 1.12, 0, 1), st = q * 4, i = Math.floor(Math.min(st, 3.999)), f = st - i, xs = i < 1 ? mix(-0.34, 0.18, smooth(f)) : 0.18 + (i - 1 + smooth(f)) * 0.52; const lv = i < 1 ? smooth(f * 1.3) : Math.min(3, i + smooth(f * 1.3)); o = { x: x0 + Math.min(xs, 1.3) * S, y: B - Math.min(3, lv) * sh - (q < 1 ? 5 * u * Math.sin(Math.PI * f) : 0), feet: q < 1 ? strides(q * 2.4, 1, 13) : [[-14, 0], [14, 0]], face: q < 1 ? "calm" : "happy", rot: 0 }; }
    if (tool === "oil" && t) { const a = smooth(t * 3.2), f = smooth(t * 3.2 - 1.05); o = { x: x0 + (-0.34 + 0.4 * a - 0.5 * f) * S, y: B - 0.04 * S * a * (1 - f), feet: [[-14 - 26 * f, -14 * f], [16 - 40 * f, -8 * f]], face: t > 0.3 ? "oops" : "calm", rot: -1.25 * f }; }
    if (tool === "roller" && t) { const a = smooth(t * 2.4), f = smooth(t * 2.4 - 1.3); o = { x: x0 + (-0.34 + 0.28 * a - 0.75 * f) * S, y: B - 0.17 * S * a * (1 - f), feet: [[-10, 0], [12, 0]].map(([p, q]) => [p + 14 * Math.sin(T * 14) * a * (1 - f), q]), face: t > 0.25 ? "oops" : "calm", rot: -1.3 * f }; log(ctx, x0 + (-0.1 - 0.3 * f) * S - 0.25 * f * S, B - LOG_R * S, LOG_R * S, -f * 8); }
    shadow(ctx, o.x, B, 70 * u, 0.7);
    if (tool === "oil" && t) for (let i = 0; i < 3; i++) oval(ctx, x0 + (-0.12 - i * 0.2) * S, B - 2, 0.1 * S, 0.025 * S, "rgba(230,170,40,.85)");
    const fall = Math.abs(o.rot) > 0.5;
    buffalo(ctx, o.x, o.y, u, { flip: true, feet: o.feet, rot: o.rot, face: o.face, hands: fall ? [[-36, -80], [36, -82]] : lift, lean: 0.03, front: fall ? undefined : q => parcel(q, 0, -147, 66, 38, "") });
    if (fall) { parcel(ctx, o.x - 0.72 * S, B, 0.62 * S, 0.4 * S); stars(ctx, o.x + 0.62 * S * Math.sign(o.rot) , B - 0.42 * S, 0.2 * S, s._clock); }
    rainfall(ctx, s, g);
    if (idle) target(ctx, s, spot.x, spot.y, sm ? 17 : 34);
    loupe(ctx, lx, ly, lr, { top: "#6b3d18", bottom: "#9aa6a8", wet: tool !== "oil", film: 0.35, shift: t * 2, ...toolLoupe(tool), title: "đế dép – đá" });
  } else if (k === "walk") {
    const oily = c ? T < 2.4 : false, d = c && !oily ? (T - 2.4) * 0.42 : 0, done = s._shown || (c && !oily);
    scene(ctx, g, "street", "stone", d * S);
    const x = g.w * 0.44, slip = oily ? (T * 1.7) % 1 : 0;
    if (oily) { oval(ctx, x - 0.05 * S, B, 0.95 * S, 0.05 * S, "rgba(230,170,40,.85)"); oval(ctx, x - 0.2 * S, B - 1, 0.4 * S, 0.02 * S, "rgba(255,240,190,.7)"); }
    shadow(ctx, x, B, 74 * u);
    const feet = oily ? [[-26 + 40 * slip, -10 * Math.sin(slip * Math.PI)], [30 - 52 * slip, 0]] : done && c ? strides(d, 1, 16) : [[-20, 0], [22, -5]];
    buffalo(ctx, x, B, u, { flip: true, feet, lean: oily ? 0.16 * Math.sin(T * 11) : -0.1, face: oily ? "oops" : done ? "happy" : "calm", hands: oily ? [[-36, -70 + 14 * Math.sin(T * 13)], [36, -72 - 14 * Math.sin(T * 13)]] : [[-22, -46], [22, -44]] });
    const fx = x - 0.24 * S, y = B - (sm ? 3 : 5), fs = sm ? 10 : 14.5;
    if (oily) { force(ctx, fx, B + (sm ? 8 : 16), -0.55 * S, 0, "#7a5a20", sm ? 5 : 9); tag(ctx, "chân trượt ra sau", fx - 0.3 * S, B - (sm ? 14 : 30), { size: fs, color: "#7a4a12", lo: 4 }); tag(ctx, "Đường dính dầu: chạy tại chỗ!", g.w * 0.5, g.top + (sm ? 16 : 34), { size: sm ? 11 : 17, lo: 4, hi: lx - lr - 8 }); }
    else if (asking(s)) { ctx.save(); ctx.setLineDash([4, 4]); disc(ctx, fx, B - 2, sm ? 14 : 26, "rgba(255,246,225,.9)", FRIC, 2); ctx.restore(); block(ctx, "?", fx, B - 2, 30, { size: sm ? 15 : 28, weight: 800, color: FRIC, align: "center", mid: true }); }
    else if (done) { force(ctx, fx, y, 0.62 * S, 0, FRIC, sm ? 7 : 12, true); tag(ctx, "ma sát của mặt đường", fx + 0.36 * S, B + (sm ? 10 : 25), { size: fs, color: FRIC, lo: 4 }); tag(ctx, "Trâu đi tới ▸", x + 0.1 * S, B - 1.78 * S, { size: fs, color: GREEN }); }
    if (!asking(s)) loupe(ctx, lx, ly, lr, { top: "#6b3d18", bottom: "#c0ab88", rough: 0.8, film: oily ? 1 : 0, shift: oily ? -T * 2.4 : 0, title: "đế dép – đường" });
  } else if (k === "hinge") {
    scene(ctx, g, "room", "go");
    const x = g.w * 0.47, W = 0.96 * S, H = 1.4 * S, right = x + W / 2, y0 = B - H;
    const jam = c && tool === "sand" ? Math.sin(T * 46) * 0.035 : 0;
    const open = clamp(tool === "oil" ? smooth(t * 1.5) : tool === "sand" ? 0.07 + jam : tool === "roller" ? 0.06 : 0.07, 0, 1);
    shadow(ctx, x, B, W * 1.15);
    box(ctx, x - W / 2 - 0.05 * S, y0 - 0.07 * S, W + 0.1 * S, 0.09 * S, 3, "#7a4420", "#3f210b", 1.5); box(ctx, x - W / 2, y0, W, H - 0.05 * S, 3, "#5a3015", "#3f210b", 1.8);
    ctx.fillStyle = "#3a1d0b"; ctx.fillRect(x + 0.03 * S, y0 + 0.06 * S, W / 2 - 0.08 * S, H - 0.17 * S);
    for (const q of [0.34, 0.66]) line(ctx, [[x + 0.03 * S, y0 + q * H], [right - 0.05 * S, y0 + q * H]], "#7a4420", 3);
    [["#d43a7f", 0.1], ["#1f8a83", 0.2], ["#f2a024", 0.3]].forEach(([col, d]) => box(ctx, x + d * S - 0.03 * S, y0 + 0.16 * H, 0.08 * S, 0.18 * H, 2, col)); [["#4b7bec", 0.08], ["#e2483d", 0.24]].forEach(([col, d]) => box(ctx, x + d * S, y0 + 0.56 * H, 0.13 * S, 0.1 * H, 2, col));
    const panel = (X, w, skew) => { shape(ctx, grad(ctx, X, 0, X + w, 0, "#a8652f", "#8a4e21"), "#3f210b", 1.6, q => { q.moveTo(X, y0 + 0.03 * S - skew); q.lineTo(X + w, y0 + 0.03 * S); q.lineTo(X + w, B - 0.08 * S); q.lineTo(X, B - 0.08 * S + skew); q.closePath(); }); if (w > 0.16 * S) for (const q of [0.1, 0.55]) box(ctx, X + w * 0.16, y0 + q * H, w * 0.68, H * 0.32, 3, null, "rgba(63,33,11,.6)", 1.8); };
    panel(x - W / 2 + 0.02 * S, W / 2 - 0.03 * S, 0);
    const a = open * 1.95, dw = (W / 2 - 0.03 * S) * Math.cos(a), edgeX = right - 0.02 * S; // the door turns on its right side
    if (dw >= 0) panel(edgeX - dw, dw, 0.06 * S * Math.sin(a)); else panel(edgeX, -dw, 0);
    const knob = edgeX - dw * 0.86; disc(ctx, knob, B - 0.66 * H, 0.03 * S, BRASS, "#7b5613");
    for (const q of [0.18, 0.57, 0.86]) box(ctx, edgeX - 0.03 * S, y0 + q * H - 0.05 * S, 0.06 * S, 0.12 * S, 2, tool === "oil" ? "#ffd45a" : "#b0762a", "#5a3a10", 1.2);
    buffalo(ctx, x - 0.56 * S, B + 2, u * 0.76, { calf: true, flip: true, lean: -0.12, hands: open > 0.5 ? [[-34, -92], [30, -90]] : [[-(knob - x + 0.56 * S) / u / 0.76, -(0.66 * H) / u / 0.76], [-34, -58]], face: tool === "oil" && t > 0.4 ? "happy" : c && tool === "sand" ? "push" : tool && t === 1 ? "oops" : "calm" });
    if (c && tool === "sand") for (let i = 0; i < 3; i++) block(ctx, "két!", edgeX + (0.16 + i * 0.13) * S, y0 + (0.12 + 0.09 * i + 0.02 * Math.sin(T * 20 + i)) * H, 90, { size: sm ? 11 : 20, weight: 800, color: FRIC });
    if (tool === "roller") { const q = clamp(t * 2.2, 0, 1), z = clamp(t * 2.2 - 0.6, 0, 1); log(ctx, edgeX + (0.12 + 0.75 * z) * S, Math.min(B - LOG_R * S, spot.y + (B - spot.y) * q * q), LOG_R * S, z * 9); }
    if (idle) target(ctx, s, edgeX, spot.y, sm ? 17 : 32);
    loupe(ctx, lx, ly, lr, { top: "#c79a4a", bottom: "#9a7434", shift: tool === "oil" ? t * 6 : jam * 20, ...toolLoupe(tool === "roller" ? "" : tool), title: "bên trong bản lề" });
  } else if (k === "brake") {
    scene(ctx, g, "street", "stone");
    const from = 0.3 * g.w, stop = 0.55 * g.w, wall = 0.72 * g.w, ok = tool === "sand";
    const x = !tool ? from : ok ? mix(from, stop, 1 - (1 - t) ** 2) : mix(from, g.w * 0.8, smooth(t) * 0.35 + t * 0.65);
    const bump = !ok && tool ? clamp((x + 0.62 * S - wall) / (0.35 * S), 0, 1) : 0;
    for (let i = 0; i < 3; i++) { // the pottery stall
      const X = wall + (0.08 + i * 0.3) * S, a = bump * (0.9 + 0.3 * i), w = 0.12 * S;
      ctx.save(); ctx.translate(X + bump * 0.25 * S * (i + 1) * 0.6, B - bump * 0.05 * S); ctx.rotate(a);
      shape(ctx, grad(ctx, -w, 0, w, 0, "#c8703a", "#8a3f1b"), "#5a2810", 1.5, q => { q.moveTo(-w * 0.55, 0); q.quadraticCurveTo(-w * 1.5, -0.24 * S, -w * 0.6, -0.4 * S); q.lineTo(-w * 0.72, -0.45 * S); q.lineTo(w * 0.72, -0.45 * S); q.lineTo(w * 0.6, -0.4 * S); q.quadraticCurveTo(w * 1.5, -0.24 * S, w * 0.55, 0); q.closePath(); });
      line(ctx, [[-w * 1.02, -0.24 * S], [w * 1.02, -0.24 * S]], "#f3d27a", 2.5); ctx.restore();
    }
    const moving = c ? (ok ? 1 - t : 1) : idle ? 1 : 0;
    cart(ctx, x, B, S, (x - from) / (0.3 * S), ok || idle ? "#8a4e21" : "#ffcf4a", tool);
    if (moving > 0.15) for (let i = 0; i < 4; i++) line(ctx, [[x - (0.75 + 0.12 * rnd(i, Math.floor(s._clock * 9))) * S, B - (0.2 + 0.22 * i) * S], [x - (1.0 + 0.2 * rnd(i, Math.floor(s._clock * 9) + 1)) * S, B - (0.2 + 0.22 * i) * S]], "rgba(255,255,255,.8)", 2.4);
    if (bump > 0.3 && c) stars(ctx, wall + 0.2 * S, B - 0.55 * S, 0.2 * S, s._clock);
    if (idle) target(ctx, s, spot.x, spot.y, sm ? 17 : 32);
    loupe(ctx, lx, ly, lr, { top: "#8a4e21", bottom: "#7d8a92", shift: ok ? (1 - (1 - t) ** 2) * 3 : t * 8, ...toolLoupe(tool), title: "má phanh – vành" });
  } else {
    scene(ctx, g, "room", tool === "sand" ? "giay" : "go", 0);
    const roll = tool === "roller", go = roll ? smooth(t) * 0.28 * g.w : tool === "oil" ? smooth(t * 2) * 0.2 * S : 0, f = tool === "oil" ? smooth(t * 3 - 1) : 0;
    const x = g.w * 0.5 + go, W = 1.05 * S, H = 0.84 * S, up = roll ? 2 * LOG_R * S : 0, bx = x - W / 2 - 0.42 * S;
    if (tool === "oil") oval(ctx, g.w * 0.42, B, 1.1 * S, 0.05 * S, "rgba(230,170,40,.85)");
    shadow(ctx, x, B, W * 1.08);
    if (roll) for (let i = 0; i < 3; i++) { const at = ((((i + 0.5) / 3) * W - go / 2) % W + W) % W; log(ctx, x - W / 2 + at, B - LOG_R * S, LOG_R * S, go / (LOG_R * S) / 2); }
    parcel(ctx, x, B - up, W, H, "SÁCH 60 kg");
    const push = c && !f, shake = tool === "sand" && c ? Math.sin(T * 40) * 1.2 : 0;
    buffalo(ctx, bx + shake - f * 0.25 * S, B, u, { flip: true, lean: -0.42 * (1 - f), rot: 1.15 * f, hip: [10, -44], feet: roll && c ? strides(go / S, 1, 18) : [[-12 + 10 * f, 0], [26, 0]], hands: f > 0.5 ? [[-40, -78], [30, -90]] : [[-34, -66], [-34, -52]], face: f > 0.3 ? "oops" : roll && t > 0.3 ? "happy" : push || idle ? "push" : "oops" });
    if (f > 0.6) stars(ctx, bx + 0.62 * S, B - 0.5 * S, 0.2 * S, s._clock);
    if (idle) target(ctx, s, spot.x, B - 2, sm ? 17 : 32);
    loupe(ctx, lx, ly, lr, { top: "#d9a55f", bottom: "#a8652f", shift: go / S, ...toolLoupe(tool), title: "đáy thùng – sàn" });
  }
  if (idle && !asking(s) && k !== "walk" && !sm) tag(ctx, "Chỗ này đang chạm nhau", spot.x, spot.y - (k === "shoe" ? 60 : 56), { size: 13, lo: 4 });
  album(ctx, s, g);
}
/** What each finished place taught: here friction is a friend, there a foe. */
function album(ctx, s, g) {
  const sm = g.small, w = sm ? 62 : 118, h = sm ? 15 : 27;
  [1, 3, 4, 5].filter(k => isDone(s, `3.${k}`)).forEach((k, i) => {
    const o = PLACES[k], x = sm ? 6 : 18, y = g.top + (sm ? 3 : 8) + i * (h + (sm ? 3 : 6)), c = o.friend ? GREEN : FRIC;
    box(ctx, x, y, w + (sm ? 26 : 40), h, h / 2, "rgba(255,250,240,.94)", c, 1.6);
    block(ctx, `${o.friend ? "♥ bạn" : "✗ thù"} · ${{ 1: "đế dép", 3: "bản lề", 4: "phanh", 5: "kéo thùng" }[k]}`, x + (w + (sm ? 26 : 40)) / 2, y + h / 2, w + (sm ? 20 : 30), { size: sm ? 9 : 13.5, weight: 700, color: c, align: "center", mid: true });
  });
}
function cart(ctx, x, B, S, turn, padColor, tool) {
  shadow(ctx, x, B, 1.4 * S);
  parcel(ctx, x - 0.28 * S, B - 0.6 * S, 0.5 * S, 0.42 * S); parcel(ctx, x + 0.2 * S, B - 0.6 * S, 0.36 * S, 0.3 * S); trunk(ctx, x - 0.25 * S, B - 1.02 * S, 0.44 * S, 0.22 * S);
  box(ctx, x - 0.62 * S, B - 0.64 * S, 1.24 * S, 0.1 * S, 3, "#1f8a83", "#124b48", 1.6); line(ctx, [[x - 0.6 * S, B - 0.6 * S], [x - 0.86 * S, B - 0.86 * S]], "#124b48", 0.045 * S);
  const wx = x + 0.12 * S, r = 0.3 * S, wy = B - r;
  disc(ctx, wx, wy, r, null, "#2b2421", 0.055 * S); disc(ctx, wx, wy, r * 0.86, null, "#9fb0b8", 0.035 * S);
  for (let i = 0; i < 8; i++) { const a = turn + (i * TAU) / 8; line(ctx, [[wx, wy], [wx + r * 0.84 * Math.cos(a), wy + r * 0.84 * Math.sin(a)]], "#9fb0b8", 2); }
  disc(ctx, wx, wy, 0.05 * S, BRASS, "#7b5613");
  ctx.save(); ctx.translate(wx + r * 0.98 * Math.cos(-0.72), wy + r * 0.98 * Math.sin(-0.72)); ctx.rotate(-0.72 + Math.PI / 2); // the brake shoe on the rim
  box(ctx, -0.12 * S, -0.075 * S, 0.24 * S, 0.075 * S, 3, padColor, "#3f210b", 1.6); if (tool === "sand") for (let i = 0; i < 8; i++) disc(ctx, (-0.1 + i * 0.028) * S, -0.02 * S, 1.2, "#f7dca8"); ctx.restore();
  line(ctx, [[wx + r * 0.86, wy - r * 0.78], [x + 0.5 * S, B - 0.62 * S]], "#5a3015", 0.035 * S);
}

// ---------- the wet road ----------
const roadX = (g, m) => g.w * 0.24 + ((g.w * 0.48) / DUCKS) * m;
function truckAt(s) {
  const c = s._clip, v = s.kmh / 3.6;
  if (c?.kind === "tyre") { const t = c.t - 1; if (t < 0) return { m: v * t, v, brake: false }; const T = slideTime(s.kmh, s.tyre, s.road), z = Math.min(t, T); return { m: v * z - ((v / T) * z * z) / 2, v: v - (v / T) * z, brake: true }; }
  if (s._shown) return { m: s._shown.distance, v: 0, brake: true };
  return { m: -2.2, v: 0, brake: false };
}
function wheelTyre(ctx, x, y, r, kind, a = 0) {
  disc(ctx, x, y, r, "#26262b", "#0f0f12", 1.2);
  if (kind === "good") for (let i = 0; i < 18; i++) { const q = a + (i * TAU) / 18; line(ctx, [[x + r * 0.84 * Math.cos(q), y + r * 0.84 * Math.sin(q)], [x + r * 1.04 * Math.cos(q + 0.06), y + r * 1.04 * Math.sin(q + 0.06)]], i % 2 ? "#0f0f12" : "#8d9298", Math.max(1.3, r * 0.1)); }
  else { ctx.beginPath(); ctx.arc(x, y, r * 0.9, -2.4, -0.9); ctx.strokeStyle = "rgba(255,255,255,.5)"; ctx.lineWidth = Math.max(1, r * 0.07); ctx.stroke(); }
  disc(ctx, x, y, r * 0.55, "#d7dde0", "#6c7682", 1); for (let i = 0; i < 5; i++) { const q = a + (i * TAU) / 5; disc(ctx, x + r * 0.33 * Math.cos(q), y + r * 0.33 * Math.sin(q), r * 0.09, "#6c7682"); }
}
function truck(ctx, x, B, L, kind, turn, dip) {
  const h = L * 0.52; // x = front bumper
  shadow(ctx, x - L / 2, B, L * 1.05);
  ctx.save(); ctx.translate(x - L / 2, B); ctx.rotate(dip); ctx.translate(-(x - L / 2), -B);
  trunk(ctx, x - L * 0.72, B - h * 0.5, L * 0.36, h * 0.34); parcel(ctx, x - L * 0.47, B - h * 0.5, L * 0.18, h * 0.46); trunk(ctx, x - L * 0.74, B - h * 0.84, L * 0.26, h * 0.24);
  box(ctx, x - L, B - h * 0.54, L * 0.66, h * 0.32, 3, "#1f8a83", "#124b48", 1.6); block(ctx, "TRÂU KHỎE", x - L * 0.67, B - h * 0.38, L * 0.6, { size: h * 0.19, min: 5, weight: 800, color: CREAM, align: "center", mid: true });
  shape(ctx, grad(ctx, 0, B - h, 0, B, "#ffcf55", "#e59a26"), "#8a5410", 1.6, q => { q.moveTo(x - L * 0.33, B - h * 0.2); q.lineTo(x - L * 0.33, B - h * 0.98); q.quadraticCurveTo(x - L * 0.32, B - h * 1.04, x - L * 0.28, B - h * 1.04); q.lineTo(x - L * 0.14, B - h * 1.04); q.lineTo(x - L * 0.05, B - h * 0.62); q.lineTo(x, B - h * 0.56); q.lineTo(x, B - h * 0.2); q.closePath(); });
  shape(ctx, "#d7f0f7", "#8a5410", 1.4, q => { q.moveTo(x - L * 0.28, B - h * 0.6); q.lineTo(x - L * 0.28, B - h * 0.94); q.lineTo(x - L * 0.16, B - h * 0.94); q.lineTo(x - L * 0.08, B - h * 0.6); q.closePath(); });
  ctx.save(); ctx.beginPath(); ctx.rect(x - L * 0.3, B - h * 1.2, L * 0.24, h * 0.6); ctx.clip(); head(ctx, x - L * 0.2, B - h * 0.68, h / 92, { face: dip ? "oops" : "calm", calf: true, look: 1, c: HIDE.calf }); ctx.restore();
  disc(ctx, x - L * 0.02, B - h * 0.4, h * 0.06, "#fff6cc", "#8a5410", 1.2);
  ctx.restore();
  for (const q of [0.8, 0.19]) wheelTyre(ctx, x - L * q, B - h * 0.19, h * 0.19, kind, turn);
}
function duck(ctx, x, y, r, t, fly, i) {
  const X = x + fly * (20 + 26 * i) * (i % 2 ? 1 : -0.4), Y = y - fly * (46 + 18 * i) * (r / 9) - Math.abs(Math.sin(t * 5 + i)) * 2;
  oval(ctx, X, Y - r * 0.7, r, r * 0.68, i ? "#ffe06a" : "#fdfdf6"); disc(ctx, X - r * 0.72, Y - r * 1.5, r * 0.5, i ? "#ffe06a" : "#fdfdf6"); shape(ctx, "#ee7f1f", null, 0, q => { q.moveTo(X - r * 1.15, Y - r * 1.6); q.lineTo(X - r * 1.75, Y - r * 1.35); q.lineTo(X - r * 1.1, Y - r * 1.25); q.closePath(); }); disc(ctx, X - r * 0.82, Y - r * 1.6, r * 0.1, "#1f1a1c");
  oval(ctx, X + r * 0.2, Y - r * (fly ? 1.2 : 0.75), r * 0.55, r * 0.3, i ? "#f0c02e" : "#d9dfe0", fly ? -0.9 * Math.sin(t * 24) : 0.2); if (!fly) line(ctx, [[X, Y - r * 0.1], [X, Y + r * 0.3]], "#ee7f1f", 1.6);
}
function drawTyre(ctx, s, g) {
  const sm = g.small, B = g.base, wet = s.road === "wet", at = truckAt(s), run = s._shown;
  scene(ctx, g, "street", wet ? "wet" : "stone", 0, wet);
  const L = Math.min(g.w * 0.235, (B - g.top) * 0.95), x = roadX(g, at.m), line0 = roadX(g, 0), ducks = roadX(g, DUCKS), fs = sm ? 9.5 : 13.5;
  line(ctx, [[line0 + 6, B - (sm ? 9 : 22)], [line0 - 4, B + (sm ? 10 : 25)]], CREAM, sm ? 3 : 6); tag(ctx, sm ? "vạch phanh" : "Vạch bắt đầu phanh", line0, B + (sm ? 13 : 38), { size: fs, lo: 3 });
  if (s.part === 1) { const X = roadX(g, slideLength(40, "good", "dry")); line(ctx, [[X, B - 3], [X, B - (sm ? 20 : 46)]], "#5a3015", 2.4); tag(ctx, sm ? "khô: 7,7 m" : "Hôm trời khô: 7,7 m", X + (sm ? 8 : 0), B - (sm ? 27 : 60), { size: fs }); }
  if (at.brake && at.m > 0.05) for (const d of [0.19, 0.8]) line(ctx, [[Math.max(-10, line0 - L * d), B + 1.5], [x - L * d, B + 1.5]], wet ? "rgba(225,242,250,.85)" : "rgba(30,24,22,.75)", sm ? 3 : 6);
  const fly = clamp((at.m - DUCKS + 1.5) / 3, 0, 1) || (run && !run.safe ? 1 : 0);
  for (let i = 0; i < 4; i++) duck(ctx, ducks + (sm ? 9 : 20) + (sm ? 7 : 16) * (i % 2) + i * (sm ? 9 : 19), B + (sm ? 5 : 13) - (i % 2) * (sm ? 5 : 11), sm ? (i ? 6 : 8.5) : i ? 13 : 18, s._clock, fly, i);
  if (!fly) tag(ctx, "20 m", ducks + (sm ? 12 : 26), B + (sm ? 13 : 38), { size: fs });
  if (fly) { tag(ctx, "Quạc! Quạc!", ducks + (sm ? 24 : 60), B - (sm ? 62 : 150), { size: sm ? 11 : 17, color: FRIC, hi: g.w - (sm ? 82 : 210) }); }
  truck(ctx, x, B, L, s.tyre, at.brake ? 0 : (at.m * 1.3) % TAU, at.brake && at.v > 0.4 ? 0.025 : 0);
  if (at.brake && at.v > 0.5) for (let i = 0; i < 6; i++) { const z = (s._clock * 3 + i / 6) % 1; ctx.save(); ctx.globalAlpha = 0.6 * (1 - z); disc(ctx, x - L * 0.8 - z * L * 0.3, B - z * L * 0.12 * rnd(i, 2), (2 + 7 * z) * (sm ? 0.5 : 1.2), wet ? "#dff2fb" : "#efe6d4"); ctx.restore(); }
  if (run) { const X = Math.min(x, g.w - 8), y = B + (sm ? 5 : 14); line(ctx, [[line0, y], [X, y]], CREAM, 3); for (const p of [line0, X]) line(ctx, [[p, y - 5], [p, y + 5]], CREAM, 3); tag(ctx, `trượt ${num(run.distance)} m${x > g.w ? " ▸" : ""}`, (line0 + X) / 2, y, { size: sm ? 11 : 16, color: run.safe ? GREEN : FRIC, lo: line0 + (sm ? 34 : 80) }); }
  if (at.brake && at.v > 0.4) { force(ctx, x - L * 0.52, B - (sm ? 4 : 7), -(sm ? 34 : 78) * (s.tyre === "bald" && wet ? 0.5 : wet ? 0.8 : 1.1), 0, FRIC, sm ? 5 : 9, true); }
  if (wet) rainfall(ctx, s, g);
  const lr = sm ? 32 : 80, lx = g.w - lr - (sm ? 10 : 30), ly = g.top + lr + (sm ? 7 : 16);
  if (!asking(s)) loupe(ctx, lx, ly, lr, { top: "#2a2a30", bottom: "#7b8790", wet: true, film: wet ? (s.tyre === "good" ? 0 : 1) : 0, rough: s.tyre === "good" ? 0.7 : 0.3, grooves: wet && s.tyre === "good", shift: at.v > 0 ? at.m * 0.8 : 0, title: s.tyre === "good" ? (wet ? "rãnh dẫn nước đi" : "lốp còn rãnh") : wet ? "nước lót dưới lốp" : "lốp mòn nhẵn" });
}

// ---------- draw the forces ----------
function drawPlace(s, g) {
  const sm = g.small, w = sm ? 86 : 168, h = sm ? 50 : 96, ride = sketch(s).kind === "ride";
  const base = g.base - (ride ? (sm ? 24 : 52) : 0), cx = g.w * (sm ? 0.45 : 0.42);
  return { w, h, base, cx, mid: base - h / 2, f0: { x: cx, y: base }, n0: { x: cx, y: base - h / 2 } };
}
const bend = (d, m) => m * Math.tanh(d / m); // long ways are drawn shorter, so the box stays in sight
const SLOW = k => (k.kind === "slide" ? 0.22 : 0.5); // how much slower than real the film of a drawing runs
const ZOOM = 1.6; // ways in the film are drawn longer than they are
const seenSpeed = (k, t) => Math.max(0, k.v0 + k.a * t);
/** How far the box as drawn has left the box as seen, after t s of film (m on the scene's scale). */
function filmed(s, t) {
  const k = sketch(s), m = drawnMotion(s), T = t * SLOW(k);
  const way = (a, v) => { const z = v > 0 && a < 0 ? Math.min(T, -v / a) : T; return v * z + 0.5 * a * z * z; }; // friction stops a sliding box, it does not send it back
  return { dx: ZOOM * (way(m.ax, k.v0) - way(k.a, k.v0)), dy: ZOOM * 0.5 * m.ay * T * T };
}
/** What the floor does under the camera while the learner draws, and in the film. */
function roam(s, dt) {
  const k = sketch(s), c = s._clip;
  let v = 0;
  if (c) v = seenSpeed(k, c.t * SLOW(k)) * SLOW(k) * ZOOM;
  else if (k.kind === "slide" && !s._drag) { if (k.a) { const t = s._clock % 2.6; v = Math.max(0, 0.9 - t * 0.7); if (t < s._loopAt) s._near = 0; s._loopAt = t; } else v = 0.4; }
  if (c && c.t < 0.02) s._near = 0;
  s._roam += v * dt; s._near += v * dt;
}
function drawForces(ctx, s, g) {
  const sm = g.small, k = sketch(s), d = drawPlace(s, g), c = s._clip, S = g.S, ride = k.kind === "ride", P = normal(BOX), same = drawnRight(s);
  scene(ctx, g, "room", ride ? "go" : "tham", s._roam * S); // the camera travels with what is really seen
  const now = c && !same ? filmed(s, c.t) : { dx: 0, dy: 0 };
  const x = d.cx + bend(now.dx, 1.15) * S, by = d.base - bend(now.dy, 1) * S, dy = now.dy;
  if (ride) { // the cart
    const cw = d.w * 1.75, y = d.base; shadow(ctx, d.cx, g.base, cw); box(ctx, d.cx - cw / 2, y, cw, sm ? 7 : 15, 3, "#1f8a83", "#124b48", 1.6); ctx.fillStyle = "#b23a48"; ctx.fillRect(d.cx - cw / 2 + 4, y - 2, cw - 8, 3);
    for (const q of [-0.36, 0.36]) wheelTyre(ctx, d.cx + q * cw, g.base - (sm ? 9 : 19), sm ? 9 : 19, "good", (s._roam * S) / (sm ? 9 : 19));
    tag(ctx, sm ? "xe ▸ a = 3 m/s²" : "xe nhanh dần ▸ a = 3 m/s²", d.cx + cw * 0.36, g.base + (sm ? 12 : 26), { size: sm ? 9.5 : 14, color: "#124b48", hi: g.w - 4, lo: d.cx + (sm ? 76 : 122) });
  }
  const real = { x: d.cx, y: d.base };
  if (c && !same) { ctx.save(); ctx.setLineDash([6, 5]); box(ctx, real.x - d.w / 2, real.y - d.h, d.w, d.h, 5, "rgba(255,255,255,.25)", "#fff", 2.4); ctx.restore(); tag(ctx, "thật ra ở đây", real.x, real.y - d.h - (sm ? 10 : 20), { size: sm ? 9.5 : 14 }); }
  shadow(ctx, x, d.base, d.w * 1.05, dy > 0.05 ? 0.4 : 1);
  ctx.save(); if (dy < 0) { ctx.beginPath(); ctx.rect(0, 0, g.w, d.base + 2); ctx.clip(); } trunk(ctx, x, by, d.w, d.h, ""); ctx.restore();
  // the rope and whoever pulls it
  if (k.kind === "rest" || k.kind === "slide") {
    const hx = Math.min(g.w - 0.55 * S, g.w * (sm ? 0.84 : 0.8)) - (k.pull ? 0 : s._near * S), y = d.mid; // he lets go and stays where he is
    if (k.pull) { line(ctx, [[x + d.w / 2, by - d.h / 2], [hx - 0.3 * S, y]], "#7b4a1c", sm ? 2.6 : 5); buffalo(ctx, hx + 0.12 * S, g.base, S / 100 * 0.92, { lean: 0.25, hands: [[-44, -(g.base - y) / (S / 100 * 0.92)], [-38, -(g.base - y) / (S / 100 * 0.92)]], feet: k.v0 ? strides(s._roam, 1, 18) : [[-24, 0], [18, 0]], face: "calm" }); }
    else { ctx.beginPath(); ctx.moveTo(x + d.w / 2, by - d.h / 2); ctx.quadraticCurveTo(x + d.w / 2 + 14, d.base, x + d.w / 2 + (sm ? 40 : 90), d.base + 2); ctx.strokeStyle = "#7b4a1c"; ctx.lineWidth = sm ? 2.6 : 5; ctx.stroke(); buffalo(ctx, hx + 0.16 * S, g.base, S / 100 * 0.92, { hands: [[-40, -112], [40, -114]], face: "happy" }); }
  }
  if (k.v0) tag(ctx, "đang trượt ▸", x + d.w * 0.46, by - d.h - (sm ? 10 : 20), { size: sm ? 10 : 14.5, color: "#7a4a12" });
  // forces: given ones first
  const t = sm ? 6 : 11, fs = sm ? 11 : 16, cy = by - d.h / 2, clipP = Math.min(P * g.q, g.trayY - cy - 6);
  force(ctx, x, cy, 0, clipP, DOWN, t); tag(ctx, "P = 100 N", x + (sm ? -40 : 66), cy + clipP - (sm ? 7 : 12), { size: fs, color: DOWN });
  if (k.pull) { force(ctx, x + d.w / 2, cy, k.pull * g.q, 0, PULL, t); tag(ctx, `F kéo = ${k.pull} N`, x + d.w / 2 + (sm ? 40 : 76), cy - (sm ? 17 : 32), { size: fs, color: PULL }); }
  const idle = !c, wob = 1.5 * Math.sin(s._clock * 4);
  force(ctx, x, cy, 0, -s.drawN * g.q, UP, t);
  if (s.drawN) tag(ctx, `N = ${num(s.drawN)} N`, x - (sm ? 40 : 72), cy - s.drawN * g.q + (sm ? 4 : 8), { size: fs, color: UP });
  force(ctx, x, by, s.drawF * g.q, 0, FRIC, t, true);
  tag(ctx, s.drawF ? `Fms = ${num(Math.abs(s.drawF))} N` : "Fms = 0", x + (s.drawF ? s.drawF * g.q * 0.5 + Math.sign(s.drawF) * (sm ? 22 : 40) : -(sm ? 44 : 84)), by + (sm ? 21 : 36), { size: fs, color: FRIC, lo: 4, hi: s.drawF >= 0 ? g.w - 4 : x - 8 });
  disc(ctx, x, cy, sm ? 3 : 5, INK, "#fff", 1);
  if (idle) for (const b of targets(s, g).filter(b => b.kind === "tip")) {
    const on = s._hover === b.id || s._drag?.id === b.id, X = b.x, r = (sm ? 8.5 : 12) + (on ? 3 : wob * 0.6), col = b.key === "drawF" ? FRIC : UP;
    disc(ctx, X, b.y, r, "#fff", col, 3); const h = b.key === "drawF"; for (const q of [-1, 1]) { const z = r * 0.42; line(ctx, h ? [[X + q * z * 0.5, b.y - z], [X + q * z * 1.3, b.y], [X + q * z * 0.5, b.y + z]] : [[X - z, b.y + q * z * 0.5], [X, b.y + q * z * 1.3], [X + z, b.y + q * z * 0.5]], col, 2); }
    if (!s[b.key] && !s._drag && b.key === "drawN") tag(ctx, "kéo lên: vẽ N", X, b.y - (sm ? 40 : 74), { size: sm ? 10 : 13.5, color: UP });
  }
}

// ---------- sign, messages, tray ----------
/** The line under the sign: what is happening, or what it meant. */
function message(s) {
  if (s._say) return s._say;
  if (s.won) return { text: verdict(s), tone: guessRight(s) ? "good" : "learn" };
  if (s._clip) return { text: s._clip.kind === "draw" ? "Quay chậm: rương chạy theo các lực em vẽ…" : s._clip.kind === "tyre" ? "Xe đang chạy…" : "Xem điều gì xảy ra…", tone: "info" };
  if (s.job === "friend" && place(s)) return { text: "Hai mặt đang chạm nhau ở vòng tròn. Kéo hoặc chạm một món đồ nghề.", tone: "info" };
  if (s.job === "friend") return { text: "Bấm nút để cho Trâu bước thử hai lần.", tone: "info" };
  if (s.job === "tyre") {
    if (s.part === 1) return { text: "Đạp phanh thử xem em đoán có đúng không.", tone: "info" };
    return { text: `${s.wayTyre ? "✓" : "○"} Cách 1: thay lốp còn rãnh    ${s.waySlow ? "✓" : "○"} Cách 2: lốp cũ nhưng chạy chậm`, tone: "info" };
  }
  if (s.job === "rumour" && s.part === 4 && s.seenA) return { text: flagWords(s), tone: "bad" }; // a missed prediction, opened again
  if (s.job === "draw") return { text: "Kéo chấm tròn để vẽ mũi tên, rồi bấm Kiểm tra.", tone: "info" };
  const b = s._body, r = rigOf(s);
  let text = status(s, b);
  if (s.job === "pull" && s.part === 1 && !b.sliding && b.F > 0) text += marksLeft(s) > 0 ? ` Còn ${marksLeft(s)} lực kéo khác nữa.` : "";
  if (s.job === "roll" && s.logs < LOGS) text = b.F >= r.max - 1 ? `Trâu kéo hết sức ${newton(r.max)}, nghê vẫn nằm lì: ma sát nghỉ cũng ${newton(b.f)}.` : b.F ? text : `Kéo thử cũng được, rồi luồn ${LOGS} con lăn vào.`;
  if (s.job === "rumour" && s.part === 4 && s.flag === 0) text = "Kéo lá cờ trên thước tới số em đoán, rồi kéo rương trượt đều.";
  else if (s.job === "rumour" && b.F === 0 && !b.sliding) text = s.seenA !== s.seenB ? "Đo được một bên rồi. Đổi sang bên kia và kéo tiếp." : "Kéo vòng dây sang phải và giữ, tới khi rương trượt đều.";
  return { text, tone: "info" };
}
const TONE = { good: ["#e3f4dd", GREEN, "✓"], bad: ["#fde4d6", "#b3401c", "✗"], learn: ["#fdf0cd", "#8a5a08", "!"], info: [CREAM, "#7a4a20", "›"] };
function sign(ctx, s, g) {
  const sm = g.small, J = JOBS[s.job];
  ctx.fillStyle = grad(ctx, 0, 0, 0, g.signH, "#1c5a5c", "#12403f"); ctx.fillRect(0, 0, g.w, g.signH);
  for (let y = 6; y < g.signH; y += sm ? 13 : 21) line(ctx, [[0, y], [g.w, y]], "rgba(255,255,255,.045)", 1);
  ctx.fillStyle = BRASS; ctx.fillRect(0, g.signH - 3, g.w, 3);
  for (let i = 0, d = sm ? 15 : 28; i * d < g.w; i++) { ctx.beginPath(); ctx.arc((i + 0.5) * d, g.signH, d / 2, 0, Math.PI); ctx.fillStyle = i % 2 ? "#fff6e1" : "#c8432c"; ctx.fill(); } // the shop's awning
  const parts = J.parts > 1 ? ` · ${s.part}/${J.parts}` : "";
  const first = targets(s, g)[0];
  block(ctx, `${J.n ? `${J.n}. ` : ""}${J.name}${parts}`, sm ? 8 : 20, sm ? 13 : 24, first.x - first.r - (sm ? 12 : 30) - (sm ? 40 : 60), { size: sm ? 11.5 : 17, min: 8, weight: 800, color: "#ffd978", mid: true });
  setFont(ctx, sm ? 9 : 13, 700); const gw = ctx.measureText(J.grade).width + (sm ? 8 : 14), gx = first.x - first.r - (sm ? 5 : 14) - gw;
  box(ctx, gx, sm ? 6 : 13, gw, sm ? 14 : 22, 7, "#ffd978"); block(ctx, J.grade, gx + gw / 2, sm ? 13.2 : 24.5, 99, { size: sm ? 9 : 13, weight: 800, color: "#12403f", align: "center", mid: true });
  block(ctx, asking(s) ? question(s).ask : task(s), sm ? 8 : 20, sm ? 41 : 72, g.w - (sm ? 16 : 40), { size: sm ? 13 : 20.5, min: 9, lines: 2, lh: 1.16, weight: 700, color: CREAM, mid: true });
}
function button(ctx, s, b, sm, { fill = "#c8432c", color = "#fff", size = sm ? 12 : 17 } = {}) {
  const hot = s._hover === b.id && !b.off, y = b.y - (hot ? 1.5 : 0);
  ctx.save(); if (b.off) ctx.globalAlpha = 0.5;
  box(ctx, b.x, b.y + (sm ? 2 : 3.5), b.w, b.h, sm ? 8 : 12, "rgba(50,20,5,.45)"); box(ctx, b.x, y, b.w, b.h, sm ? 8 : 12, fill, "rgba(255,246,225,.85)", 1.6);
  block(ctx, b.text, b.x + b.w / 2, y + b.h / 2, b.w - (sm ? 8 : 18), { size, min: 8, lines: 2, lh: 1.08, weight: 800, color, align: "center", mid: true }); ctx.restore();
}
function row(ctx, s, g, all) {
  const sm = g.small, x = sm ? 6 : 16, y = g.signH + (sm ? 3 : 6), w = g.w - 2 * x, h = g.rowH - (sm ? 3 : 6);
  if (asking(s)) {
    const shake = s._nudge && s._clock - s._nudge < 0.5 ? Math.sin((s._clock - s._nudge) * 40) * 4 : 0;
    all.filter(b => b.kind === "pill").forEach((b, i) => { const bob = 1.2 * Math.sin(s._clock * 2.4 + i); button(ctx, s, { ...b, x: b.x + shake, y: b.y + bob }, sm, { fill: s._hover === b.id ? "#fff" : "#ffe7a8", color: INK, size: sm ? 12.5 : 18 }); });
    return;
  }
  const next = all.find(b => b.kind === "next"), { text, tone } = message(s), [bg, c, icon] = TONE[tone];
  box(ctx, x, y + 2, w, h, sm ? 8 : 12, "rgba(60,25,5,.25)"); box(ctx, x, y, w, h, sm ? 8 : 12, bg, c, sm ? 1.5 : 2);
  const r = sm ? 7.5 : 13; disc(ctx, x + r + (sm ? 5 : 11), y + h / 2, r, c); block(ctx, icon, x + r + (sm ? 5 : 11), y + h / 2 + 0.5, 30, { size: r * 1.35, weight: 800, color: "#fff", align: "center", mid: true });
  const tx = x + 2 * r + (sm ? 10 : 22);
  block(ctx, text, tx, y + h / 2, (next ? next.x : x + w) - tx - (sm ? 5 : 12), { size: sm ? 11.5 : 17, min: 8.5, lines: 2, lh: 1.17, weight: 650, mid: true });
  if (next) button(ctx, s, { ...next, y: next.y + (s._party ? 1.5 * Math.sin(s._clock * 5) : 0) }, sm, { fill: GREEN, size: sm ? 10.5 : 16 });
}
function badges(ctx, s, g, all) {
  for (const b of all) if (b.kind === "badge") {
    const now = b.job === s.job, parts = JOBS[b.job].parts, got = b.n ? Array.from({ length: parts }, (_, i) => isDone(s, `${b.n}.${i + 1}`)).filter(Boolean).length : 0, full = b.n && got === parts;
    const r = b.r, z = now ? 1 : 0.88;
    box(ctx, b.x - r * z, b.y - r * z, 2 * r * z, 2 * r * z, r * 0.35, now ? "#ffd978" : full ? "#2d8f5a" : "#b98549", now ? "#fff" : "#12403f", now ? 2 : 1.4);
    if (!now && !full) line(ctx, [[b.x - r * 0.8, b.y - r * 0.45], [b.x + r * 0.8, b.y - r * 0.45]], "rgba(60,30,10,.4)", 1.2);
    block(ctx, b.n ? (full && !now ? "✓" : String(b.n)) : "★", b.x, b.y + 0.5, 40, { size: r * 1.15, weight: 800, color: now ? INK : "#fff", align: "center", mid: true });
    if (b.n && parts > 1) for (let i = 0; i < parts; i++) disc(ctx, b.x + (i - (parts - 1) / 2) * r * 0.42, b.y + r + (g.small ? 2.5 : 4.5), g.small ? 1.3 : 2, isDone(s, `${b.n}.${i + 1}`) ? "#8fe0a8" : "rgba(255,255,255,.35)");
  }
}
const card = (ctx, s, b, sm, on) => { const hot = s._hover === b.id; box(ctx, b.x, b.y + 2, b.w, b.h, sm ? 7 : 11, "rgba(20,6,0,.4)"); box(ctx, b.x, b.y - (hot ? 2 : 0), b.w, b.h, sm ? 7 : 11, on ? "#fff3c4" : "#fbeed2", on ? "#c8432c" : "#9a7040", on ? (sm ? 2.2 : 3.4) : 1.4); };
function toolIcon(ctx, tool, x, y, r) {
  if (tool === "sand") { ctx.save(); ctx.translate(x, y); ctx.rotate(-0.14); box(ctx, -r, -r * 0.5, 2 * r, r * 1.05, r * 0.14, "#c08a4d", "#6b4218", 1.5); for (let i = 0; i < 46; i++) { ctx.fillStyle = i % 2 ? "#5d3a16" : "#f4dcae"; ctx.fillRect((rnd(i, 1) - 0.5) * 1.84 * r, (rnd(i, 2) - 0.45) * 0.88 * r, r * 0.07, r * 0.07); } shape(ctx, "#efd3a1", "#6b4218", 1.2, q => { q.moveTo(r, -r * 0.5); q.quadraticCurveTo(r * 0.55, -r * 0.62, r * 0.62, -r * 0.1); q.quadraticCurveTo(r * 0.85, -r * 0.3, r, -r * 0.1); q.closePath(); }); ctx.restore(); }
  else if (tool === "oil") { shape(ctx, grad(ctx, x - r, 0, x + r, 0, "#e2483d", "#a82a20"), "#5e130c", 1.5, q => { q.moveTo(x - r * 0.75, y + r * 0.7); q.lineTo(x - r * 0.5, y - r * 0.2); q.lineTo(x + r * 0.35, y - r * 0.2); q.lineTo(x + r * 0.6, y + r * 0.7); q.closePath(); }); line(ctx, [[x + r * 0.1, y - r * 0.2], [x + r * 0.95, y - r * 0.75]], "#8795a0", Math.max(2.4, r * 0.15)); line(ctx, [[x - r * 0.5, y - r * 0.05], [x - r * 0.98, y + r * 0.1], [x - r * 0.72, y + r * 0.5]], "#5e130c", Math.max(2, r * 0.11)); shape(ctx, "#f3b52e", "#8a5a08", 1, q => { q.moveTo(x + r * 1.02, y - r * 0.62); q.quadraticCurveTo(x + r * 1.28, y - r * 0.22, x + r * 1.02, y - r * 0.16); q.quadraticCurveTo(x + r * 0.78, y - r * 0.22, x + r * 1.02, y - r * 0.62); }); }
  else { log(ctx, x - r * 0.42, y + r * 0.2, r * 0.46, 0.4); log(ctx, x + r * 0.5, y + r * 0.2, r * 0.46, 1.4); log(ctx, x + r * 0.04, y - r * 0.46, r * 0.4, 2.2); }
}
function tray(ctx, s, g, all) {
  if (!g.trayH) return;
  const sm = g.small, y = g.trayY;
  ctx.fillStyle = grad(ctx, 0, y, 0, y + g.trayH, "#8a5226", "#5f3414"); ctx.fillRect(0, y, g.w, g.trayH); ctx.fillStyle = "#c98f4a"; ctx.fillRect(0, y, g.w, sm ? 3 : 5);
  for (let x = 40; x < g.w; x += sm ? 90 : 160) line(ctx, [[x, y + 6], [x, y + g.trayH]], "rgba(40,16,2,.3)", 1.4);
  if (s.job === "roll") {
    const [r] = trayBoxes(g, [1]), full = s.logs === LOGS;
    block(ctx, full ? "Đủ 3 con lăn dưới bệ. Kéo vòng dây sang phải!" : `Kéo từng con lăn vào ô tròn dưới bệ (còn ${LOGS - s.logs})`, r.x + (sm ? 4 : 10), r.y + r.h / 2, full ? r.w * 0.9 : r.w * (sm ? 0.38 : 0.36), { size: sm ? 11 : 17, lines: 3, weight: 700, color: CREAM, mid: true });
    for (const b of all) if (b.kind === "log" && s._drag?.id !== b.id) { if (s._hover === b.id) disc(ctx, b.x, b.y, b.r + 4, "rgba(255,243,176,.5)"); log(ctx, b.x, b.y, b.r, 0.5); }
  }
  for (const b of all) {
    if (b.kind === "tool") { const on = s.tool === b.tool && (s._clip || s._shown); card(ctx, s, b, sm, on); if (s._drag?.id !== b.id) toolIcon(ctx, b.tool, sm ? b.x + b.w / 2 : b.x + b.w * 0.24, sm ? b.y + b.h * 0.37 : b.y + b.h / 2, sm ? 14 : 29); block(ctx, TOOLS[b.tool], sm ? b.x + b.w / 2 : b.x + b.w * 0.45, sm ? b.y + b.h - 10 : b.y + b.h / 2, sm ? b.w - 6 : b.w * 0.5, { size: sm ? 11.5 : 19, weight: 800, align: sm ? "center" : "left", mid: true }); }
    if (b.kind === "main" && b.id !== "check") button(ctx, s, b, sm, { fill: b.off ? "#8d7a62" : "#c8432c" });
    if (b.kind === "side") sideCard(ctx, s, g, b);
    if (b.kind === "flag") flagRuler(ctx, s, g, b);
    if (b.kind === "floor") {
      const on = s.surface === b.floor, S = SURFACES[b.floor], got = (s._rows ?? []).find(o => o.surface === b.floor && o.support === s.support && o.N === s.mass * 10); card(ctx, s, b, sm, on);
      const h = b.h * (sm ? 0.42 : 0.44); ctx.save(); ctx.beginPath(); ctx.roundRect(b.x + 4, b.y + 4, b.w - 8, h, 5); ctx.clip(); ctx.drawImage(layer(`swatch-${b.floor}`, Math.round(b.w), Math.round(h + 8), (q, W, H) => floorTile(q, W, H, b.floor)), b.x, b.y, Math.round(b.w), Math.round(h + 8)); ctx.restore();
      if (on && sm) { disc(ctx, b.x + b.w - 10, b.y + 11, 6.5, GREEN, "#fff", 1.4); block(ctx, "✓", b.x + b.w - 10, b.y + 11.3, 12, { size: 9, weight: 800, color: "#fff", align: "center", mid: true }); }
      block(ctx, (on && !sm ? "✓ " : "") + S.name, b.x + b.w / 2, b.y + h + (b.h - h) * (sm ? 0.36 : 0.34), b.w - 4, { size: sm ? 10 : 15, min: 7, weight: 800, align: "center", mid: true });
      block(ctx, got ? newton(got.F) : "chưa đo", b.x + b.w / 2, b.y + h + (b.h - h) * (sm ? 0.75 : 0.74), b.w - 4, { size: sm ? 9.5 : 14, min: 7, weight: 700, color: got ? FRIC : "#8a7350", align: "center", mid: true });
    }
    if (b.kind === "support") { card(ctx, s, b, sm, false); const k = sm ? 19 : 36, X = b.x + b.w / 2, Y = b.y + b.h * 0.56; if (s.support === "narrow") trunk(ctx, X, Y, k * 0.75, k * 1.15, "", true); else { const up = s.support === "rollers" ? k * 0.28 : 0; trunk(ctx, X, Y - up, k * 1.6, k * 0.72, ""); if (up) for (const d of [-0.5, 0, 0.5]) log(ctx, X + d * k, Y - up / 2, up / 2); } block(ctx, sm ? { wide: "nằm ⟳", narrow: "đứng ⟳", rollers: "con lăn ⟳" }[s.support] : { wide: "Đặt nằm ⟳", narrow: "Dựng đứng ⟳", rollers: "Con lăn ⟳" }[s.support], X, b.y + b.h * (sm ? 0.8 : 0.8), b.w - 4, { size: sm ? 10 : 15, min: 7, weight: 800, align: "center", mid: true }); }
    if (b.kind === "mass") { const off = b.d < 0 ? s.mass <= MASS.min : s.mass >= MASS.max; button(ctx, s, { ...b, text: b.d < 0 ? "−" : "+", h: b.h * 0.56, off }, sm, { fill: "#1f8a83", size: sm ? 19 : 28 }); if (b.d < 0) block(ctx, `${num(s.mass)} kg`, b.x + b.w + (sm ? 2 : 5), b.y + b.h * 0.82, 200, { size: sm ? 11 : 17, weight: 800, color: CREAM, align: "center", mid: true }); }
    if (b.kind === "speed") speedo(ctx, s, g, b);
    if (b.kind === "tyre") { const on = s.tyre === b.tyre, off = fixedRun(s) && !on; ctx.save(); if (off) ctx.globalAlpha = 0.45; card(ctx, s, b, sm, on); const r = sm ? 15 : 30; if (s._drag?.id !== b.id) wheelTyre(ctx, b.x + b.w / 2, b.y + (sm ? 20 : 37), r, b.tyre); block(ctx, (on ? "✓ " : "") + (b.tyre === "good" ? (sm ? "còn rãnh" : "Lốp còn rãnh") : sm ? "mòn nhẵn" : "Lốp mòn nhẵn"), b.x + b.w / 2, b.y + b.h - (sm ? 10 : 14), b.w - 4, { size: sm ? 10.5 : 15, min: 7, weight: 800, align: "center", mid: true }); ctx.restore(); }
    if (b.kind === "pedal") button(ctx, s, { ...b, text: s._clip ? "Đang phanh…" : s._shown ? "Chạy lại" : sm ? "Chạy rồi phanh" : "Chạy tới vạch rồi phanh", off: asking(s) || !!s._clip }, sm, { size: sm ? 13 : 20 });
  }
}
function sideCard(ctx, s, g, b) {
  const sm = g.small, on = s.side === b.side, two = b.side === "b", seen = two ? s.seenB : s.seenA;
  card(ctx, s, b, sm, on);
  const cx = b.x + (sm ? 27 : 74), cy = b.y + b.h * 0.8, k = sm ? 17 : 36;
  const [name, sub] = [["Đặt nằm", "mặt rộng"], ["Dựng đứng", "mặt hẹp"], ["Bước chậm", `${num(WALK.slow, 2)} m/s`], ["Bước nhanh", `${num(WALK.fast, 2)} m/s`], ["Một rương", "N = 200 N"], ["Hai rương", "N = 400 N"]][(s.part - 1) * 2 + (two ? 1 : 0)];
  if (s.part === 1) trunk(ctx, cx, cy, two ? k * 0.85 : k * 1.9, two ? k * 1.7 : k * 0.85, "", two);
  else if (s.part === 3) { trunk(ctx, cx, cy, k * 1.8, k * 0.8, ""); if (two) trunk(ctx, cx, cy - k * 0.8, k * 1.8, k * 0.8, ""); }
  else for (let i = 0; i < (two ? 3 : 1); i++) { const z = k * 0.5, X = cx + (i - (two ? 1 : 0)) * z; line(ctx, [[X - z * 0.4, b.y + b.h / 2 - z], [X + z * 0.5, b.y + b.h / 2], [X - z * 0.4, b.y + b.h / 2 + z]], "#c8432c", sm ? 4 : 8); }
  const tx = b.x + (sm ? 54 : 150), tw = b.w - (sm ? 58 : 160);
  block(ctx, `${on ? "✓ " : ""}${name}`, tx, b.y + b.h * (sm ? 0.2 : 0.22), tw, { size: sm ? 11.5 : 18, weight: 800, mid: true });
  block(ctx, sub, tx, b.y + b.h * (sm ? 0.47 : 0.48), tw, { size: sm ? 10 : 14.5, weight: 600, color: "#7a5a30", mid: true });
  block(ctx, seen ? `Fms = ${newton(moving(rigOf({ ...s, side: b.side })))}` : "chưa đo", tx, b.y + b.h * (sm ? 0.78 : 0.78), tw, { size: sm ? 12 : 20, weight: 800, color: seen ? FRIC : "#a08a63", mid: true });
}
function flagRuler(ctx, s, g, b) {
  const sm = g.small, r = rigOf(s); card(ctx, s, b, sm, false);
  const y = b.y + b.h * 0.66, X = F => flagX(g, b, F);
  box(ctx, X(0) - 5, y - (sm ? 5 : 9), X(FLAG.max) - X(0) + 10, sm ? 10 : 18, 5, "#e8dcc0", "#7a4a20", 1.3);
  for (let F = 0; F <= FLAG.max; F += 10) { const big = F % 50 === 0; line(ctx, [[X(F), y - (sm ? 5 : 9)], [X(F), y + (big ? (sm ? 3 : 6) : 0)]], "#5a3a18", big ? 1.6 : 0.9); if (big) block(ctx, num(F), X(F), y + (sm ? 12 : 21), 40, { size: sm ? 9 : 13.5, weight: 700, align: "center", mid: true }); }
  const F = clamp(s._body.F, 0, FLAG.max); hatchBar(ctx, X(0), y - (sm ? 3 : 5), X(F) - X(0), sm ? 6 : 10, PULL, false);
  const fx = X(s.flag), top = b.y + (sm ? 4 : 8), on = s._hover === "flag" || s._drag?.kind === "flag", col = s.seenA ? (flagRight(s) ? GREEN : FRIC) : "#c8432c";
  line(ctx, [[fx, y + (sm ? 3 : 6)], [fx, top]], "#5a2a10", sm ? 2.4 : 4);
  const fw = sm ? 42 : 78, fh = sm ? 17 : 27, d = fx + fw > b.x + b.w ? -1 : 1, wave = 2 * Math.sin(s._clock * 4);
  shape(ctx, col, on ? "#fff" : "#5e130c", on ? 2.6 : 1.3, q => { q.moveTo(fx, top); q.quadraticCurveTo(fx + (d * fw) / 2, top + wave, fx + d * fw, top); q.lineTo(fx + d * (fw - 5), top + fh / 2); q.lineTo(fx + d * fw, top + fh); q.quadraticCurveTo(fx + (d * fw) / 2, top + fh + wave, fx, top + fh); q.closePath(); });
  block(ctx, s.flag ? newton(s.flag) : sm ? "kéo cờ" : "kéo cờ ▸", fx + (d * (fw - 4)) / 2, top + fh / 2, fw - 6, { size: sm ? 11 : 17, weight: 800, color: "#fff", align: "center", mid: true });
  if (s.seenA) disc(ctx, X(moving(r)), y, sm ? 4 : 6.5, "#fff", FRIC, 2.4);
}
function speedo(ctx, s, g, b) {
  const sm = g.small, on = !fixedRun(s); ctx.save(); if (!on) ctx.globalAlpha = 0.75; card(ctx, s, b, sm, false);
  const cx = b.x + (sm ? b.w / 2 : b.w * 0.34), cy = b.y + b.h * (sm ? 0.6 : 0.74), R = sm ? 26 : 56, A = v => Math.PI * (1.08 + (0.84 * (v - 10)) / 50);
  ctx.beginPath(); ctx.arc(cx, cy, R, A(10), A(60)); ctx.strokeStyle = "#7a4a20"; ctx.lineWidth = sm ? 4 : 8; ctx.stroke();
  for (let v = 20; v <= 50; v += 5) line(ctx, [[cx + R * 0.76 * Math.cos(A(v)), cy + R * 0.76 * Math.sin(A(v))], [cx + R * (v % 10 ? 0.86 : 0.98) * Math.cos(A(v)), cy + R * (v % 10 ? 0.86 : 0.98) * Math.sin(A(v))]], "#5a3a18", v % 10 ? 1 : 2);
  if (!sm) for (let v = 20; v <= 50; v += 10) block(ctx, String(v), cx + R * 0.57 * Math.cos(A(v)), cy + R * 0.57 * Math.sin(A(v)), 40, { size: 11, weight: 700, align: "center", mid: true });
  const a = A(s.kmh), tip = [cx + R * 0.95 * Math.cos(a), cy + R * 0.95 * Math.sin(a)]; line(ctx, [[cx, cy], tip], "#c8432c", sm ? 3 : 5); disc(ctx, cx, cy, sm ? 4 : 7, "#5a2a10"); if (on) disc(ctx, ...tip, (sm ? 5 : 8) + (s._hover === "speed" || s._drag?.kind === "speed" ? 2 : 0), "#fff", "#c8432c", 2.6);
  block(ctx, `${num(s.kmh)} km/h`, sm ? cx : b.x + b.w * 0.8, sm ? b.y + b.h - 9 : b.y + b.h * 0.42, b.w * (sm ? 0.95 : 0.4), { size: sm ? 12.5 : 22, weight: 800, align: "center", mid: true });
  if (!sm) block(ctx, on ? "kéo kim" : "đang khóa", b.x + b.w * 0.8, b.y + b.h * 0.72, 90, { size: 13, weight: 600, color: "#7a5a30", align: "center", mid: true });
  ctx.restore();
}
function skyButton(ctx, s, g, b) {
  const sm = g.small, wet = s.road === "wet", k = sm ? 0.55 : 1, x = b.x + 18 * k + 4, y = b.y + b.h / 2;
  if (fixedRun(s)) return;
  box(ctx, b.x, b.y, b.w, b.h, b.h / 2, s._hover === b.id ? "#fff" : "rgba(255,250,240,.92)", "#12403f", 1.6);
  if (wet) { for (const [dx, r] of [[-7, 7], [2, 9], [10, 6]]) disc(ctx, x + dx * k, y - 3 * k, r * k, "#6f8798"); for (const d of [-6, 1, 8]) line(ctx, [[x + d * k, y + 6 * k], [x + (d - 2) * k, y + 12 * k]], "#2f7fb0", 2 * k); }
  else { disc(ctx, x, y, 8 * k, "#f2a024"); for (let i = 0; i < 8; i++) { const a = (i * TAU) / 8; line(ctx, [[x + 11 * k * Math.cos(a), y + 11 * k * Math.sin(a)], [x + 15 * k * Math.cos(a), y + 15 * k * Math.sin(a)]], "#f2a024", 2 * k); } }
  block(ctx, wet ? "Trời mưa ⟳" : "Trời khô ⟳", x + 20 * k, y, b.w - 34 * k, { size: sm ? 10 : 15, min: 7, weight: 800, mid: true });
}
const NOTE = {
  rig: ["Lấy P = 10·m. Hệ số ma sát là số điển hình, đã làm tròn. Mũi tên cùng tỉ lệ.", "P = 10·m · hệ số ma sát: số điển hình, làm tròn"],
  friend: ["Hình minh họa. Trong kính lúp, chỗ gồ ghề được vẽ to hơn thật rất nhiều.", "Hình minh họa · chỗ gồ ghề vẽ to hơn thật"],
  tyre: ["Bánh bị hãm cứng nên lốp trượt trên đường. Hệ số ma sát là số điển hình, đã làm tròn; xe vẽ to hơn thật. Lốp mòn dễ nổ: trời khô cũng phải thay.", "Bánh bị hãm cứng, lốp trượt · số điển hình · xe vẽ to hơn thật"],
  draw: ["Rương 10 kg, P = 10·m = 100 N. Thảm: μn = 0,6; μt = 0,5. Các mũi tên cùng tỉ lệ. Phim quay chậm.", "Rương 10 kg, P = 100 N · thảm μn = 0,6; μt = 0,5 · phim quay chậm"],
};
function footer(ctx, s, g) {
  ctx.fillStyle = "#2e1a0e"; ctx.fillRect(0, g.h - g.foot, g.w, g.foot);
  let text = NOTE[RIG.includes(s.job) ? "rig" : s.job][g.small ? 1 : 0];
  if (RIG.includes(s.job)) { const r = rigOf(s), o = SURFACES[r.surface]; if (JOBS[s.job].grade !== "Lớp 6") text = `${o.name}: μn = ${num(o.muS, 2)}; μt = ${num(o.muK, 2)}${s.job === "free" ? `; μl = ${num(o.muR, 3)}` : ""} (số điển hình, làm tròn) · N = P = 10·m = ${newton(normal(r))}`; }
  block(ctx, text, g.w / 2, g.h - g.foot / 2 + 0.5, g.w - 10, { size: g.small ? 9 : 12, min: 7, weight: 500, color: "#f3dfb8", align: "center", mid: true });
}
function petals(ctx, s, g) {
  if (!s._party) return;
  const t = s._clock - s._party.t, n = s._party.big ? 46 : 14;
  if (t > 3.4) { s._party = null; return; }
  for (let i = 0; i < n; i++) { ctx.save(); ctx.globalAlpha = clamp(3.2 - t, 0, 1) * 0.95; ctx.translate(rnd(i, 1) * g.w + Math.sin(t * 2.4 + i) * 22, g.signH + (t * (0.24 + 0.3 * rnd(i, 2)) - rnd(i, 3) * 0.2) * g.h); ctx.rotate(t * 3 + i); for (let j = 0; j < 3; j++) oval(ctx, 4 * Math.cos(j * 2.1), 4 * Math.sin(j * 2.1), g.small ? 3.6 : 5.6, g.small ? 2.6 : 4, ["#d42c86", "#ef5aa6", "#ffd25e"][i % 3], j * 2.1); ctx.restore(); }
}

// ---------- the panel ----------
const el = (tag, text, css) => { const n = document.createElement(tag); if (text) n.textContent = text; if (css) n.style.cssText = css; return n; };
const rigJob = s => RIG.includes(s.job);
/** Question, answers and what to do next: the scene's sign for the keyboard. */
function guide(root, api) {
  const where = el("p", "", "margin:0;font-size:13px;font-weight:700;color:#12605c"), text = el("p", "", "margin:4px 0 8px;font-size:14px;line-height:1.45"), list = el("div", "", "display:flex;flex-direction:column;gap:6px"), note = el("p", "", "margin:8px 0 0;font-size:13px;line-height:1.45;color:#5a4630");
  note.setAttribute("role", "status");
  root.append(where, text, list, note);
  const answers = LETTERS.map(letter => { const b = el("button"); b.type = "button"; b.addEventListener("click", () => guess(api.state, api, letter)); list.append(b); return b; });
  const next = el("button", "Sang phần tiếp theo"); next.type = "button"; next.className = "primary"; next.addEventListener("click", () => { const n = after(api.state); if (n) go(api.state, api, ...n); }); list.append(next);
  let last = "";
  const sync = () => {
    const s = api.state; wake(s);
    const J = JOBS[s.job], ask = asking(s);
    where.textContent = `${J.grade}${J.parts > 1 ? ` · phần ${s.part}/${J.parts}` : ""}`;
    text.textContent = ask ? question(s).ask : task(s);
    answers.forEach((b, i) => { b.hidden = !ask; b.style.display = ask ? "" : "none"; if (ask) b.textContent = `Em đoán: ${question(s).options[i]}`; });
    next.style.display = s.won && after(s) ? "" : "none";
    const m = ask ? (s._say?.text ?? "") : message(s).text; if (m !== last) note.textContent = last = m;
  };
  setInterval(sync, 400); // the scene is always alive, so its line of text is too
  return sync;
}
/** The pull, with the range of the balance in use. */
function pullSlider(root, api) {
  const lab = el("label"); lab.className = "row slider"; const top = el("span"); top.className = "row-head"; const out = el("output"); top.append(el("span", "Lực kéo muốn có"), out);
  const input = el("input"); input.type = "range"; input.min = 0; lab.append(top, input); root.append(lab);
  const go = el("button", "Kéo cho tới khi trượt đều"); go.type = "button"; go.style.marginTop = "8px"; go.style.width = "100%"; root.append(go);
  const show = () => {
    const s = api.state, r = rigOf(s); root.style.display = r ? "" : "none"; if (!r) return;
    input.max = r.max; input.step = pullStep(r); input.value = s.pull; input.disabled = asking(s); input.style.setProperty("--fill", `${(s.pull / r.max) * 100}%`); out.textContent = newton(s.pull);
    const stuck = maxStatic(r) >= r.max; go.textContent = s.pull > 0 && s._body?.sliding ? "Thôi kéo" : stuck ? `Kéo ${newton(r.max)}` : "Kéo cho tới khi trượt đều"; go.disabled = asking(s);
  };
  input.addEventListener("input", () => { setPull(api.state, Number(input.value)); api.state._touched = true; api.redraw(); show(); });
  input.addEventListener("change", () => { api.emit("param", { key: "pull", value: api.state.pull }, "param"); api.sync(); });
  go.addEventListener("click", () => { const s = api.state, r = rigOf(s); setPull(s, s._body?.sliding ? 0 : Math.min(r.max, maxStatic(r) * 1.1 + pullStep(r))); s._touched = true; api.emit("param", { key: "pull", value: s.pull }, "param"); api.sync(); });
  return show;
}
const words = s => (asking(s) || !s._body ? null : reading(s._body, rigOf(s)));
const inJob = (job, part) => s => s.job === job && (part == null || s.part === part);
const tools = Object.entries(TOOLS).map(([id, label]) => ({ type: "button", label: `Dùng: ${label}`, action: (s, api) => applyTool(s, api, id), visible: s => !!place(s), disabled: s => !!s._clip }));

mount({
  slug: "luc-ma-sat",
  version: "1.0.0",
  title: "Lực ma sát",
  hint: "Một ngày chuyển nhà cùng đội Trâu Khỏe. Đoán trước, rồi kéo dây, luồn con lăn, tra dầu, đạp phanh để xem lực ma sát giúp hay cản.",
  initialState,
  sanitize,
  transport: false,
  step,
  controls: [
    { type: "select", key: "job", label: "Việc đang làm", options: Object.entries(JOBS).map(([value, J]) => ({ value, label: `${J.n ? `${J.n}. ` : "★ "}${J.name} (${J.grade})` })), onChange: (s, api) => go(s, api, s.job) },
    { type: "custom", render: guide },
    { type: "custom", render: pullSlider },
    { type: "button", label: "Luồn thêm một con lăn", action: (s, api) => addLog(s, api), visible: inJob("roll"), disabled: s => s.logs >= LOGS || asking(s) },
    ...tools,
    { type: "button", label: "Cho Trâu bước thử", action: walk, visible: inJob("friend", 2), disabled: s => asking(s) || !!s._clip },
    { type: "slider", key: "kmh", label: "Tốc độ xe", min: SPEED.min, max: SPEED.max, step: SPEED.step, unit: "km/h", digits: 0, onChange: newRun, visible: inJob("tyre"), disabled: fixedRun },
    { type: "select", key: "tyre", label: "Lốp xe", options: [{ value: "bald", label: "Lốp mòn nhẵn" }, { value: "good", label: "Lốp còn rãnh" }], onChange: newRun, visible: inJob("tyre"), disabled: fixedRun },
    { type: "select", key: "road", label: "Mặt đường", options: [{ value: "wet", label: "Ướt (trời mưa)" }, { value: "dry", label: "Khô" }], onChange: newRun, visible: inJob("tyre"), disabled: fixedRun },
    { type: "button", label: "Chạy tới vạch rồi phanh", primary: true, action: pedal, visible: inJob("tyre"), disabled: s => asking(s) || !!s._clip },
    { type: "button", label: "Đổi sang bên kia", action: flip, visible: s => s.job === "rumour" && s.part < 4, disabled: asking },
    { type: "slider", key: "flag", label: "Cờ đoán số chỉ", min: FLAG.min, max: FLAG.max, step: FLAG.step, unit: "N", digits: 0, onChange: s => { s._say = null; }, visible: inJob("rumour", 4), disabled: s => s.seenA },
    { type: "button", label: "Sàn khác", action: moreCase, visible: inJob("rumour", 4), disabled: s => !s.seenA },
    { type: "slider", key: "drawN", label: "Phản lực N (hướng lên)", min: 0, max: DRAW.nMax, step: DRAW.step, unit: "N", digits: 0, onChange: redraw, visible: inJob("draw") },
    { type: "slider", key: "drawF", label: "Lực ma sát", min: -DRAW.fMax, max: DRAW.fMax, step: DRAW.step, format: v => (v ? `${num(Math.abs(v))} N, sang ${v > 0 ? "phải" : "trái"}` : "0 N"), onChange: redraw, visible: inJob("draw") },
    { type: "button", label: "Kiểm tra hình vẽ", primary: true, action: checkDrawing, visible: inJob("draw"), disabled: s => !!s._clip },
    { type: "select", key: "surface", label: "Mặt sàn", options: ROUGHNESS.map(value => ({ value, label: SURFACES[value].name })), onChange: rebuild, visible: inJob("free") },
    { type: "select", key: "support", label: "Cách đặt rương", options: Object.entries(SUPPORTS).map(([value, label]) => ({ value, label })), onChange: rebuild, visible: inJob("free") },
    { type: "slider", key: "mass", label: "Khối lượng rương", min: MASS.min, max: MASS.max, step: MASS.step, unit: "kg", digits: 0, onChange: rebuild, visible: inJob("free") },
    { type: "select", key: "pace", label: "Bước chân", options: [{ value: "slow", label: "Chậm (0,15 m/s)" }, { value: "fast", label: "Nhanh (0,45 m/s)" }], onChange: rebuild, visible: inJob("free") },
  ],
  readouts: [
    { label: "Lực kế chỉ", value: s => (s._body ? newton(reading(s._body, rigOf(s)).F) : "–") },
    { label: "Lực ma sát", value: s => (s._body ? (words(s) ? newton(words(s).f) : "?") : "–") },
    { label: "Áp lực lên sàn", value: s => (rigJob(s) ? newton(normal(rigOf(s))) : "–") },
    { label: "Vật đang kéo", value: s => (!s._body ? "–" : { slack: "đứng yên", hold: "đứng yên", edge: "sắp trượt", faster: "đang nhanh lên", slower: "đang chậm lại", steady: "chuyển động đều" }[phase(s._body, rigOf(s))]) },
  ],
  pointer: {
    down(p, s, api, view) {
      wake(s);
      const g = geo(view, s), b = under(s, g, p);
      if (!b || b.off) return false;
      if (b.kind === "badge") go(s, api, b.job);
      else if (b.kind === "pill") guess(s, api, b.letter);
      else if (b.kind === "next") go(s, api, ...after(s));
      else if (b.id === "walk") walk(s, api);
      else if (b.id === "check") checkDrawing(s, api);
      else if (b.id === "case") moreCase(s, api);
      else if (b.kind === "pedal") pedal(s, api);
      else if (b.kind === "side") { setSide(s, b.side); api.emit("param", { key: "side", value: s.side }, "param"); api.sync(); }
      else if (b.kind === "chest") { if (asking(s)) refuse(s); else if (s.job === "free") swapSupport(s, api); else flip(s, api); }
      else if (b.kind === "sky") { if (!fixedRun(s) && !s._clip) { s.road = s.road === "wet" ? "dry" : "wet"; newRun(s); api.emit("param", { key: "road", value: s.road }, "param"); api.sync(); } }
      else if (b.kind === "floor") { s.surface = b.floor; rebuild(s); api.emit("param", { key: "surface", value: s.surface }, "param"); api.sync(); }
      else if (b.kind === "support") swapSupport(s, api);
      else if (b.kind === "mass") { s.mass = clamp(s.mass + b.d * MASS.step, MASS.min, MASS.max); rebuild(s); api.emit("param", { key: "mass", value: s.mass }, "param"); api.sync(); }
      else if (asking(s)) { refuse(s); return false; }
      else if (["speed", "tyre"].includes(b.kind) && (fixedRun(s) || s._clip)) { if (!s._clip) say(s, "Lần này xe chạy đúng như câu hỏi. Phần sau em được đổi lốp và tốc độ."); return false; }
      else if (b.kind === "tool" && s._clip) return false;
      else {
        s._drag = { kind: b.kind, id: b.id, b, x0: p.x, y0: p.y, x: p.x, y: p.y, from: { handle: s.pull, tip: s[b.key] }[b.kind], moved: false };
        if (b.kind === "flag" || b.kind === "speed") this.move(p, s, api, view);
        return true;
      }
      return false;
    },
    move(p, s, api, view) {
      const d = s._drag; if (!d) return;
      const g = geo(view, s);
      d.x = p.x; d.y = p.y; d.moved ||= Math.hypot(p.x - d.x0, p.y - d.y0) > 6;
      if (d.kind === "handle") { s._touched = true; setPull(s, d.from + ((p.x - d.x0) / Math.max(110, FULL * g.S)) * rigOf(s).scale); }
      if (d.kind === "tip") {
        const v = d.b.key === "drawF" ? d.from + (p.x - d.x0) / g.q : d.from - (p.y - d.y0) / g.q;
        const n = clamp(Math.round(v / DRAW.step) * DRAW.step, d.b.key === "drawF" ? -DRAW.fMax : 0, d.b.key === "drawF" ? DRAW.fMax : DRAW.nMax);
        if (n !== s[d.b.key]) { redraw(s); s[d.b.key] = n; }
      }
      if (d.kind === "flag") { const r = targets(s, g).find(b => b.kind === "flag"), z = flagX(g, r, FLAG.max) - flagX(g, r, 0); setFlag(s, ((p.x - flagX(g, r, 0)) / z) * FLAG.max); }
      if (d.kind === "speed") {
        const b = tyreBoxes(g)[0], cx = b.x + (g.small ? b.w / 2 : b.w * 0.34), cy = b.y + b.h * (g.small ? 0.6 : 0.74), a = Math.atan2(Math.min(-0.01, p.y - cy), p.x - cx) + TAU;
        const v = clamp(SPEED.min + Math.round((10 + ((a / Math.PI - 1.08) / 0.84) * 50 - SPEED.min) / SPEED.step) * SPEED.step, SPEED.min, SPEED.max);
        if (v !== s.kmh) { s.kmh = v; newRun(s); }
      }
    },
    up(p, s, api, view) {
      const d = s._drag; s._drag = null; if (!d) return;
      const g = geo(view, s);
      if (d.kind === "handle") {
        const b = s._body;
        api.emit("pulled", { pull: b.sliding ? reading(b, rigOf(s)).F : s.pull, moving: b.sliding ? 1 : 0 });
        if (b.sliding) { if (!s._noted) say(s, "Buông sớm quá! Giữ dây lâu hơn, tới khi rương trượt đều."); s.pull = 0; }
      }
      if (d.kind === "log") {
        const c = rigPlace(s, g);
        if (!d.moved || (Math.abs(p.x - c.cx) < 0.95 * g.S && p.y > g.base - 0.9 * g.S && p.y < g.trayY + 4)) addLog(s, api);
        else say(s, "Thả con lăn vào một trong các ô tròn dưới bệ nhé.");
      }
      if (d.kind === "tool") { const t = hotSpot(s, g); if (!d.moved || Math.hypot(p.x - t.x, p.y - t.y) < (g.small ? 62 : 120)) applyTool(s, api, d.b.tool); else say(s, "Chưa đúng chỗ: thả vào vòng tròn, nơi hai mặt chạm nhau."); }
      if (d.kind === "tyre") {
        const X = roadX(g, truckAt(s).m); const ok = !d.moved || (p.x < X + 30 && p.y < g.trayY && p.y > g.base - 1.2 * g.S);
        if (ok && s.tyre !== d.b.tyre) { s.tyre = d.b.tyre; newRun(s); api.emit("param", { key: "tyre", value: s.tyre }, "param"); } else if (!ok) say(s, "Kéo lốp vào chiếc xe để thay.");
      }
      if (d.kind === "tip") api.emit("param", { key: d.b.key, value: s[d.b.key] }, "param");
      if (d.kind === "flag") api.emit("param", { key: "flag", value: s.flag }, "param");
      if (d.kind === "speed") api.emit("param", { key: "kmh", value: s.kmh }, "param");
    },
    hover(p, s, api, view) { const b = under(s, geo(view, s), p); s._hover = b && !b.off ? b.id : null; document.body.style.cursor = b && !b.off ? (["handle", "log", "tool", "tip", "flag", "speed", "tyre"].includes(b.kind) ? "grab" : "pointer") : ""; },
  },
  draw(ctx, s, view) {
    wake(s);
    const g = geo(view, s), all = targets(s, g);
    ctx.save(); ctx.beginPath(); ctx.rect(0, 0, g.w, g.h); ctx.clip();
    if (rigJob(s)) drawRig(ctx, s, g); else if (s.job === "friend") drawFriend(ctx, s, g); else if (s.job === "tyre") drawTyre(ctx, s, g); else drawForces(ctx, s, g);
    tray(ctx, s, g, all);
    sign(ctx, s, g); badges(ctx, s, g, all); row(ctx, s, g, all);
    const sky = all.find(b => b.kind === "sky"); if (sky) skyButton(ctx, s, g, sky);
    const check = all.find(b => b.id === "check"); if (check) button(ctx, s, check, g.small);
    const d = s._drag; // whatever is in the learner's hand
    if (d?.kind === "log") log(ctx, d.x, d.y, g.small ? 20 : 34, d.x / 30);
    if (d?.kind === "tool") toolIcon(ctx, d.b.tool, d.x, d.y, g.small ? 19 : 34);
    if (d?.kind === "tyre") wheelTyre(ctx, d.x, d.y, g.small ? 17 : 32, d.b.tyre);
    footer(ctx, s, g); petals(ctx, s, g);
    ctx.restore();
  },
});
function swapSupport(s, api) { const ids = Object.keys(SUPPORTS); s.support = ids[(ids.indexOf(s.support) + 1) % ids.length]; rebuild(s); api.emit("param", { key: "support", value: s.support }, "param"); api.sync(); }
function flip(s, api) { setSide(s, s.side === "a" ? "b" : "a"); api.emit("param", { key: "side", value: s.side }, "param"); api.sync(); }
