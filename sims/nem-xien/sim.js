import { mount, fmt, clamp } from "../../kit/v1/kit.js";
import {
  G, RING, TOL, BALL_R, CATCH, RANGE, MISSIONS, MISSION_IDS, DEMO, HAND, PAIR_A,
  initialState, sanitize, question, mustGuess, locked, aim, fruitOf, hasRing, flight, at, meet, fruitHeight, ideal, farthest,
  tracksOf, trackAt, lastTime, tickOf, flagOf, toss, advance, look, rearm, startMission, canGoOn, hasOther, another,
  judge, judgeTop, steps, explain, within,
} from "./model.js";

const FONT = 'system-ui, -apple-system, "Segoe UI", Roboto, sans-serif';
const TAU = Math.PI * 2;
const INDIGO = "#1f2a63"; // cloth dyed with indigo leaves
const CREAM = "#fff8e8";
const GOLD = "#ffc53d";
const RED = "#d3264f"; // first ball
const JADE = "#0c8a69"; // second ball
const C_V = "#2647c8", C_X = "#0a7d74", C_Y = "#d4650a", C_G = "#8a2be2";
const RIBBON = {
  five: ["#e5304f", "#ffb21a", "#14a06f", "#2b7be0", "#ffffff"],
  warm: ["#e5304f", "#ff7a2f", "#ffc53d", "#ff9fb4", "#fff1c9"],
  cool: ["#1b8f8a", "#2b7be0", "#7a5af8", "#8fdcc7", "#ffffff"],
};
const rad = d => (d * Math.PI) / 180;
const rnd = (a, b = 0) => { const v = Math.sin(a * 12.9898 + b * 78.233) * 43758.5453; return v - Math.floor(v); };
const ease = t => 1 - (1 - clamp(t, 0, 1)) ** 3;
const colorOf = (s, i) => (tracksOf(s).length > 1 && i === 1 ? JADE : RED);

// ---------- layout ----------
/** Metres the scene must show before anything is thrown; paths are added as they are flown. */
function frameOf(s, small) {
  if (s.mission === "far") return s.part ? { x: 22.4, y: 13.6 } : { x: 15.8, y: 6.4 };
  if (s.mission === "pair") return { x: 21.2, y: 9.4 };
  if (s.mission === "fruit") return { x: fruitOf(s).x + 3.4, y: fruitOf(s).y + (small ? 2.6 : 1.8) };
  if (s.mission === "top") return { x: 21.6, y: 11 };
  if (s.mission === "mass") return { x: 34.5, y: 10 };
  return { x: s.poleX + 2.4, y: s.ringY + 1.4 };
}
function boxOf(s, small) {
  const box = { ...frameOf(s, small) };
  const grow = (x, y) => { box.x = Math.max(box.x, x + 0.7); box.y = Math.max(box.y, y + 0.9); };
  for (const t of s._trails ?? []) grow(t.x, t.y);
  if (s.phase !== "ready") for (const t of tracksOf(s)) grow(t.range, t.maxHeight);
  if (showDemo(s)) grow(13.6, 7);
  return box;
}
const showDemo = s => s.mission === "ring" && s.phase === "ready" && !s._thrown && s.poleNo === 0 && !s.ok;

function geo(view, s) {
  const { w, h } = view;
  const small = w < 560 || h < 470;
  const foot = small ? 13 : 22;
  const banner = small ? 76 : 126;
  const row = { y: banner + (small ? 5 : 11), h: small ? 25 : 40 };
  const bar = small ? 31 : 56;
  const strip = small ? 28 : 40;
  const gy = h - foot - bar - strip; // the field, y = 0
  const hx = small ? 76 : 152; // the hand, x = 0
  const wall = s.shadows ? (small ? 34 : 74) : 0;
  const top = row.y + row.h + (small ? 7 : 14);
  const right = wall + (small ? 10 : 30);
  const box = boxOf(s, small);
  const want = Math.min((w - hx - right) / box.x, (gy - top) / box.y, small ? 27 : 46);
  const S = s._S && s._size === `${w}x${h}` ? s._S : want;
  const X = x => hx + x * S, Y = y => gy - y * S;
  const fh = small ? 44 : 72; // from the feet to the hand
  return { w, h, small, foot, banner, row, bar, strip, gy, hx, hy: Y(s.height), wall, top, right, want, S, X, Y, fh, u: fh / 72, pull0: small ? 15 : 22, pull1: small ? 74 : 125, taken: [] };
}

/** Buttons drawn in the scene. Each also exists in the panel. */
function buttons(s, g) {
  const out = [];
  const r = g.small ? 9.5 : 15;
  const ids = [...MISSION_IDS, "none"];
  ids.forEach((id, i) => out.push({ kind: "badge", mission: id, n: i + 1, r, x: g.w - (g.small ? 8 : 18) - r - (ids.length - 1 - i) * (r * 2 + (g.small ? 3.5 : 8)), y: g.small ? 13 : 25 }));
  const { y, h } = g.row;
  const span = (items, max) => {
    const gap = g.small ? 5 : 12, x0 = g.small ? 7 : 18;
    const bw = Math.min(max, (g.w - 2 * x0 - gap * (items.length - 1)) / items.length);
    const left = (g.w - bw * items.length - gap * (items.length - 1)) / 2;
    items.forEach((b, i) => out.push({ ...b, x: left + i * (bw + gap), y, w: bw, h }));
  };
  const q = question(s);
  if (q && s.guess === "none" && !s.ok) span(q.options.map(([guess, text]) => ({ kind: "guess", guess, text })), g.small ? 150 : 220);
  else if (s.mission === "none") {
    const toggles = [["shadows", "Hai cái bóng"], ["showVectors", "Mũi tên"], ["slow", "Quay chậm"]];
    if (s.gravity === G) toggles.push(["drag", "Không khí"]);
    span(toggles.map(([key, text]) => ({ kind: "toggle", key, text, on: s[key] })), 170);
  } else {
    const chips = steps(s).map((c, i) => ({ kind: "chip", ...c, now: !c.done && (i === s.part || s.mission === "ring" || s.ok) }));
    if (canGoOn(s)) chips[1] = { kind: "pill", id: "onward", text: ONWARD[s.mission], hot: true };
    if (s.finished) chips.push({ kind: "pill", id: "next", text: s.mission === "mass" ? "Chơi tự do" : "Việc tiếp theo", hot: true });
    span(chips, g.small ? 170 : 250);
  }
  const by = g.h - g.foot - g.bar + (g.small ? 2 : 6), bh = g.bar - (g.small ? 5 : 14);
  let x = g.hx + (g.small ? 14 : 30);
  const tw = g.small ? 56 : 116;
  out.push({ kind: "pill", id: "throw", text: s.mission === "fruit" ? "Ném giỏ" : "Ném", x, y: by, w: tw, h: bh, hot: s.phase !== "flying" && !mustGuess(s), off: s.phase === "flying" });
  x += tw + (g.small ? 5 : 10);
  if (hasOther(s) && s.finished) {
    const ow = g.small ? 60 : 124;
    out.push({ kind: "pill", id: "other", text: OTHER[s.mission], x, y: by, w: ow, h: bh });
    x += ow + (g.small ? 5 : 10);
  }
  out.cells = { x, y: by, w: g.w - x - (g.small ? 7 : 18), h: bh };
  return out;
}
const ONWARD = { far: "Lên ruộng bậc thang", pair: "Đố tiếp: tìm góc", mass: "Bật không khí" };
const OTHER = { ring: "Cột khác", fruit: "Quả khác", pair: "Góc khác" };
const inButton = (b, p) => (b.kind === "chip" ? false : b.r ? Math.hypot(p.x - b.x, p.y - b.y) <= b.r + 4 : p.x >= b.x - 2 && p.x <= b.x + b.w + 2 && p.y >= b.y - 3 && p.y <= b.y + b.h + 3);

// ---------- what the learner does ----------
// A state that arrives from the host is shown as it is and reports nothing.
function wake(s) {
  if (s._won) return;
  Object.assign(s, { _won: {}, _told: {}, _trails: [], _log: [], _clock: s._clock ?? 0 });
  if (s.finished) s._won[s.mission] = true;
}
const once = (s, key) => (s._told[key] ? false : (s._told[key] = true));

/** Leave the finished throw in the sky as a pale line. */
function keep(s) {
  if (s.phase !== "landed" || ["top", "fruit"].includes(s.mission)) return;
  const all = tracksOf(s).map((t, i) => ({ pts: pathOf(t, t.time, 48), color: colorOf(s, i), x: t.range, y: t.maxHeight }));
  s._trails = [...s._trails, ...(s.mission === "pair" && s.part ? all.slice(1) : all)].slice(-3);
}
function hold(s) {
  wake(s);
  keep(s);
  s._news = null;
  s._torn = null;
  rearm(s);
}
function throwNow(s, api) {
  wake(s);
  if (s.phase === "flying") return;
  if (mustGuess(s)) { s._nag = s._clock; return; }
  if (s.phase === "landed") hold(s);
  s._thrown = true;
  s._news = null;
  s._torn = s._clang = null;
  s._swing = s._clock;
  toss(s);
  const q = question(s);
  api.sync();
  api.emit("launch", { speed: s.speed, angle: s.angle, height: s.height, guess: q ? q.options.findIndex(o => o[0] === s.guess) + 1 : 0 });
}
function settle(s, api) {
  const news = judge(s);
  s._news = news;
  const tracks = tracksOf(s);
  const main = tracks[s.mission === "pair" ? 1 : 0];
  if (s.mission === "far") s._log = [...s._log, { angle: s.angle, L: main.range, part: s.part }].slice(-14);
  api.sync();
  const m = s.mission === "fruit" ? meet(main.p, fruitOf(s)) : null;
  if (m?.kind !== "catch") api.emit("land", { range: main.range, maxHeight: main.maxHeight, time: main.time }, "result");
  if (m) {
    api.emit("basket", { caught: m.kind === "catch" ? 1 : 0, off: m.off, time: m.t, drop: m.drop }, "result");
  }
  if (tracks.length > 1) api.emit("two-balls", { range1: tracks[0].range, range2: tracks[1].range, time1: tracks[0].time, time2: tracks[1].time }, "result");
  if (main.ring?.kind === "pass" && once(s, `ring ${s.poleX} ${s.ringY} ${main.ring.rising}`)) api.emit("through-ring", { rising: main.ring.rising ? 1 : 0, offset: main.ring.off, speed: s.speed, angle: s.angle }, "goal");
  if (news.guess && once(s, `guess ${s.mission} ${s.mission === "top" ? 0 : s.part}`)) api.emit("prediction-correct", { mission: MISSION_IDS.indexOf(s.mission) + 1, part: s.mission === "top" ? 1 : s.part + 1 }, "goal");
  if (news.done) finish(s, api);
}
function finish(s, api) {
  s._party = s._clock;
  if (s._won[s.mission]) return;
  s._won[s.mission] = true;
  api.emit("mission-done", { mission: MISSION_IDS.indexOf(s.mission) + 1 }, "goal");
}
/** The ball has been let go somewhere along its path. */
function setDown(s, api) {
  wake(s);
  const done = judgeTop(s);
  api.sync();
  api.emit("looked", { time: s.time, vx: s.vx, vy: s.vy });
  if (done) finish(s, api);
}
function open(s, id, part = 0) {
  wake(s);
  startMission(s, id, part);
  Object.assign(s, { _trails: [], _news: null, _torn: null, _drag: null, _party: null, _S: null, _nag: null, _clang: null });
}
function onward(s, api) {
  if (!canGoOn(s)) return;
  open(s, s.mission, 1);
  api.sync();
  api.emit("next-part", { mission: MISSION_IDS.indexOf(s.mission) + 1 }, "action");
}
function other(s, api) {
  wake(s);
  if (!another(s)) return;
  Object.assign(s, { _trails: [], _news: null, _torn: null, _S: null, _party: null, _thrown: true });
  api.sync();
  api.emit("another", { pole: s.poleNo + 1, fruit: s.fruitNo + 1, pair: s.pairNo + 1 }, "action");
}
function choose(s, api, value) {
  wake(s);
  if (!question(s) || s.phase === "flying") return;
  s.guess = value;
  s._nag = null;
  api.sync();
  api.emit("param", { key: "guess", value }, "param");
}
function press(s, api, b) {
  if (b.kind === "badge") { open(s, b.mission); api.sync(); api.emit("param", { key: "mission", value: s.mission }, "param"); }
  else if (b.kind === "guess") choose(s, api, b.guess);
  else if (b.kind === "toggle") {
    s[b.key] = !s[b.key];
    if (b.key === "drag") hold(s);
    api.sync();
    api.emit("param", { key: b.key, value: s[b.key] }, "param");
  }
  else if (b.id === "throw") throwNow(s, api);
  else if (b.id === "onward") onward(s, api);
  else if (b.id === "other") other(s, api);
  else if (b.id === "next") { open(s, MISSION_IDS[MISSION_IDS.indexOf(s.mission) + 1] ?? "none"); api.sync(); api.emit("param", { key: "mission", value: s.mission }, "param"); }
}

/** The pull is the opposite of the throw: how far back is how fast, which way back is the angle. */
function pullTo(s, g, p) {
  const back = g.hx - p.x, down = p.y - g.hy;
  const len = Math.hypot(back, down);
  s._drag.p = p;
  const moved = Math.hypot(p.x - s._drag.from.x, p.y - s._drag.from.y);
  s._drag.weak = len < g.pull0 || moved < (g.small ? 11 : 16) || (back <= 0 && down <= 0);
  if (s._drag.weak) return aim(s, s._drag.speed, s._drag.angle);
  const share = (Math.min(len, g.pull1) - g.pull0) / (g.pull1 - g.pull0);
  aim(s, RANGE.speed.min + share * (RANGE.speed.max - RANGE.speed.min), (Math.atan2(Math.max(0, down), Math.max(0, back)) * 180) / Math.PI);
  rearm(s);
}
/** The moment whose place on the path is nearest to the pointer. */
function scrubTo(s, g, p) {
  const tracks = tracksOf(s), end = lastTime(s);
  let best = null;
  for (let i = 0; i <= 240; i++) {
    const t = (end * i) / 240;
    for (const track of tracks) {
      if (t > track.time + end / 240) continue;
      const q = trackAt(track, t);
      // up and down again on the same line (90°): stay on the side the ball is on now
      const d = Math.hypot(g.X(q.x) - p.x, g.Y(q.y) - p.y) + Math.abs(t - s.time) * 0.8;
      if (!best || d < best.d) best = { t, d };
    }
  }
  return best;
}
const handBall = (s, g) => ({ x: g.hx, y: g.hy + 15 * g.u });

const pointer = {
  down(p, s, api, view) {
    wake(s);
    const g = geo(view, s);
    const b = buttons(s, g).find(b => inButton(b, p));
    if (b) { if (!b.off) press(s, api, b); return false; }
    if (s.phase === "flying") return false;
    const near = q => Math.hypot(q.x - p.x, q.y - p.y);
    const own = Math.min(near(handBall(s, g)), near({ x: g.hx - 22 * g.u, y: g.hy + 34 * g.u }) - 8);
    const reach = g.small ? 34 : 44;
    let thing = own <= reach ? { kind: "pull", d: own } : null;
    if (s.phase === "landed") {
      const flown = Math.min(...tracksOf(s).map(t => { const q = trackAt(t, s.time); return near({ x: g.X(q.x), y: g.Y(q.y) }); }));
      const line = s.mission === "top" ? scrubTo(s, g, p).d : 1e9; // here the ball may be called to any place of its path
      const d = Math.min(flown, line + 6);
      if (d <= (g.small ? 26 : 32) && (!thing || d < thing.d - 8)) thing = { kind: "scrub", d };
    }
    if (s.mission === "none") {
      const d = near({ x: g.X(s.poleX), y: g.Y(s.ringY) });
      if (d <= (g.small ? 24 : 34) && (!thing || d < thing.d)) thing = { kind: "pole", d };
    }
    if (!thing) return false;
    s._drag = { kind: thing.kind, from: p, p, weak: true, moved: false, speed: s.speed, angle: s.angle };
    if (thing.kind === "scrub") look(s, scrubTo(s, g, p).t);
    return true;
  },
  move(p, s, api, view) {
    const d = s._drag;
    if (!d) return;
    if (!d.moved && Math.hypot(p.x - d.from.x, p.y - d.from.y) < 5) return;
    const g = geo(view, s);
    if (d.kind === "scrub") { d.moved = true; look(s, scrubTo(s, g, p).t); return api.sync(); }
    if (!d.moved && s.phase === "landed") hold(s);
    d.moved = true;
    if (d.kind === "pull") pullTo(s, geo(view, s), p);
    if (d.kind === "pole") {
      s.poleX = within((p.x - g.hx) / g.S, RANGE.poleX);
      s.ringY = within((g.gy - p.y) / g.S, RANGE.ringY);
      s._trails = [];
    }
    api.sync();
  },
  up(p, s, api) {
    const d = s._drag;
    s._drag = null;
    if (!d) return;
    if (d.kind === "scrub") return setDown(s, api);
    if (!d.moved) return;
    if (d.kind === "pole") return api.emit("pole-moved", { distance: s.poleX, height: s.ringY });
    if (d.weak) { aim(s, d.speed, d.angle); rearm(s); return; } // let go near the hand: no throw
    throwNow(s, api);
  },
  hover(p, s, api, view) {
    const g = geo(view, s);
    const b = buttons(s, g).find(b => inButton(b, p));
    const hand = Math.hypot(g.hx - p.x, g.hy + 15 * g.u - p.y) < 44 || Math.hypot(g.hx - 22 * g.u - p.x, g.hy + 34 * g.u - p.y) < 40;
    const ring = s.mission === "none" && Math.hypot(g.X(s.poleX) - p.x, g.Y(s.ringY) - p.y) < 34;
    const flown = s.phase === "landed" && tracksOf(s).some(t => { const q = trackAt(t, s.time); return Math.hypot(g.X(q.x) - p.x, g.Y(q.y) - p.y) < 30; });
    s._hover = b && !b.off ? b : null;
    s._warm = hand && s.phase !== "flying";
    document.querySelector("canvas").style.cursor = s._hover ? "pointer" : s.phase !== "flying" && (hand || ring || flown) ? "grab" : "default";
  },
};

// ---------- drawing helpers ----------
const font = (size, weight = 600) => `${weight} ${size}px ${FONT}`;
function write(ctx, text, x, y, { size = 13, weight = 600, color = INDIGO, align = "left", halo } = {}) {
  ctx.font = font(size, weight); ctx.textAlign = align; ctx.textBaseline = "middle";
  if (halo) { ctx.strokeStyle = halo; ctx.lineWidth = 3.5; ctx.lineJoin = "round"; ctx.strokeText(text, x, y); }
  ctx.fillStyle = color; ctx.fillText(text, x, y);
}
function wrap(ctx, text, w) {
  const lines = [""];
  // a number and its unit stay on one line
  for (const word of text.replace(/(\d) (?=(m|s|kg|cm|m\/s²?)([\s.,:;!?)]|$))/g, "$1\u00a0").split(" ")) {
    const next = lines[lines.length - 1] ? `${lines[lines.length - 1]} ${word}` : word;
    if (ctx.measureText(next).width <= w || !lines[lines.length - 1]) lines[lines.length - 1] = next;
    else lines.push(word);
  }
  return lines;
}
/** Text that shrinks until it fits its box; returns the height it used. */
function block(ctx, text, x, y, w, h, { size, min = 8, weight = 600, color = INDIGO, align = "left", gap = 1.24, middle = false } = {}) {
  let lines;
  for (;;) {
    ctx.font = font(size, weight);
    lines = wrap(ctx, text, w);
    if ((lines.length * size * gap <= h + 1 && lines.every(l => ctx.measureText(l).width <= w + 1)) || size <= min) break;
    size -= 0.5;
  }
  const used = lines.length * size * gap;
  const y0 = middle ? y + (h - used) / 2 : y;
  lines.forEach((l, i) => write(ctx, l, x, y0 + (i + 0.5) * size * gap, { size, weight, color, align }));
  return used;
}
const pillPath = (ctx, x, y, w, h, r = h / 2) => { ctx.beginPath(); ctx.roundRect(x, y, w, h, Math.min(r, h / 2, w / 2)); };
const line = (ctx, x1, y1, x2, y2, color, width = 1.5, dash = []) => { ctx.save(); ctx.strokeStyle = color; ctx.lineWidth = width; ctx.lineCap = "round"; ctx.setLineDash(dash); ctx.beginPath(); ctx.moveTo(x1, y1); ctx.lineTo(x2, y2); ctx.stroke(); ctx.restore(); };
const dot = (ctx, x, y, r, color) => { ctx.fillStyle = color; ctx.beginPath(); ctx.arc(x, y, r, 0, TAU); ctx.fill(); };
function arrow(ctx, x, y, dx, dy, color, width) {
  const len = Math.hypot(dx, dy);
  if (len < 3) return;
  const a = Math.atan2(dy, dx), head = Math.min(width * 3.4, len * 0.7);
  ctx.save(); ctx.translate(x, y); ctx.rotate(a); ctx.lineCap = "round"; ctx.lineJoin = "round";
  for (const [c, more] of [["rgba(255,255,255,.9)", 2.6], [color, 0]]) {
    ctx.strokeStyle = ctx.fillStyle = c; ctx.lineWidth = width + more;
    ctx.beginPath(); ctx.moveTo(0, 0); ctx.lineTo(len - head, 0); ctx.stroke();
    ctx.lineWidth = Math.max(0.01, more);
    ctx.beginPath(); ctx.moveTo(len, 0); ctx.lineTo(len - head, -head * 0.55); ctx.lineTo(len - head, head * 0.55); ctx.closePath(); ctx.fill(); if (more) ctx.stroke();
  }
  ctx.restore();
}
/** A label that takes the first free place of the ones offered, so that labels never cover one another. */
function tag(ctx, g, text, places, { color = INDIGO, bg = "rgba(255,252,242,.92)", size = g.small ? 9.5 : 13, weight = 700, must = false } = {}) {
  ctx.font = font(size, weight);
  const w = ctx.measureText(text).width + (g.small ? 7 : 12), h = size + (g.small ? 5 : 8);
  const boxes = places.map(([x, y, align = "center"]) => ({ x: clamp(align === "center" ? x - w / 2 : align === "right" ? x - w : x, 3, g.w - w - 3), y: y - h / 2, w, h }));
  const free = b => b.y >= g.row.y + g.row.h + 1 && b.y + b.h <= g.h - g.foot - g.bar + 2 && !g.taken.some(t => b.x < t.x + t.w && b.x + b.w > t.x && b.y < t.y + t.h && b.y + b.h > t.y);
  const b = boxes.find(free) ?? (must ? boxes[0] : null);
  if (!b) return null;
  g.taken.push(b);
  pillPath(ctx, b.x, b.y, w, h, 5); ctx.fillStyle = bg; ctx.fill();
  write(ctx, text, b.x + w / 2, b.y + h / 2 + 0.5, { size, weight, color, align: "center" });
  return b;
}
const pathOf = (track, until, n) => Array.from({ length: n + 1 }, (_, i) => { const q = trackAt(track, (until * i) / n); return [q.x, q.y]; });
const trace = (ctx, g, pts) => { ctx.beginPath(); pts.forEach(([x, y], i) => ctx[i ? "lineTo" : "moveTo"](g.X(x), g.Y(y))); };

// ---------- the still picture, painted once per size ----------
let still = null;
function backdrop(g) {
  const dpr = window.devicePixelRatio || 1;
  const key = `${g.w}x${g.h}@${dpr}`;
  if (still?.key === key) return still.canvas;
  const canvas = document.createElement("canvas");
  canvas.width = Math.round(g.w * dpr); canvas.height = Math.round(g.h * dpr);
  const c = canvas.getContext("2d");
  c.scale(dpr, dpr);
  paintLand(c, g);
  paintBanner(c, g);
  still = { key, canvas };
  return canvas;
}
function paintLand(c, g) {
  const { w, h, gy, small } = g;
  const k = small ? 0.55 : 1;
  const far = gy - (small ? 30 : 62); // the other bank
  const near = gy - (small ? 9 : 18); // where our field begins
  const sky = c.createLinearGradient(0, g.banner, 0, far);
  sky.addColorStop(0, "#a6d8e6"); sky.addColorStop(0.45, "#d8ecde"); sky.addColorStop(0.75, "#ffe9cf"); sky.addColorStop(1, "#ffd2c0");
  c.fillStyle = sky; c.fillRect(0, 0, w, far + 2);
  const sun = { x: w * 0.6, y: far - (far - g.top) * 0.42 };
  const glow = c.createRadialGradient(sun.x, sun.y, 4, sun.x, sun.y, 190 * k + 40);
  glow.addColorStop(0, "rgba(255,250,224,.95)"); glow.addColorStop(0.16, "rgba(255,240,196,.75)"); glow.addColorStop(1, "rgba(255,236,196,0)");
  c.fillStyle = glow; c.fillRect(0, 0, w, far);
  dot(c, sun.x, sun.y, 21 * k + 3, "#fff6d8");
  // limestone towers, paler the farther they stand
  const towers = (seed, n, low, high, width, top, bottom) => {
    const peaks = Array.from({ length: n }, (_, i) => ({ x: ((i + rnd(seed, i) * 0.8) / n) * w * 1.1 - w * 0.05, r: width * (0.7 + rnd(seed + 1, i) * 0.8), h: (low + rnd(seed + 2, i) * (high - low)) * (far - g.top) }));
    const fill = c.createLinearGradient(0, far - high * (far - g.top), 0, far);
    fill.addColorStop(0, top); fill.addColorStop(1, bottom);
    c.fillStyle = fill; c.beginPath(); c.moveTo(0, far + 2);
    for (let x = 0; x <= w; x += 3) {
      let y = 0;
      for (const p of peaks) { const d = Math.abs(x - p.x) / p.r; if (d < 1) y = Math.max(y, p.h * (1 - d ** 2.7)); }
      c.lineTo(x, far - y - Math.sin(x * 0.09 + seed) * 1.6 - Math.sin(x * 0.031 + seed) * 3);
    }
    c.lineTo(w, far + 2); c.closePath(); c.fill();
  };
  const mist = (y, tall, a) => { const m = c.createLinearGradient(0, y - tall, 0, y + tall * 0.5); m.addColorStop(0, "rgba(255,247,236,0)"); m.addColorStop(0.65, `rgba(255,247,236,${a})`); m.addColorStop(1, "rgba(255,247,236,0)"); c.fillStyle = m; c.fillRect(0, y - tall, w, tall * 1.5); };
  towers(3, 8, 0.3, 0.62, 74 * k + 14, "#a9ccd8", "#d9e4da");
  mist(far - 40 * k, 90 * k, 0.75);
  towers(11, 7, 0.16, 0.4, 88 * k + 14, "#76b0ae", "#bfd9c4");
  mist(far - 14 * k, 60 * k, 0.7);
  // rice terraces on the hill at the right, flooded for the spring crop
  const hill = { x: w * 0.83, r: w * 0.31 };
  for (let i = 0; i < 9; i++) {
    const q = i / 8, r = hill.r * (0.3 + 0.9 * q), y = far - (1 - q) * (far - g.top) * 0.27 - 2;
    c.beginPath(); c.moveTo(hill.x - r, far + 2);
    c.bezierCurveTo(hill.x - r * 0.86, y - 1, hill.x - r * 0.5, y + 3 * k, hill.x - r * 0.1, y);
    c.bezierCurveTo(hill.x + r * 0.35, y - 4 * k, hill.x + r * 0.8, y + 4 * k, hill.x + r, far + 2);
    c.closePath(); c.fillStyle = ["#7fb765", "#9ccb6b", "#b9d97c"][i % 3]; c.fill();
    c.strokeStyle = i % 2 ? "rgba(240,252,255,.85)" : "rgba(92,140,74,.5)"; c.lineWidth = 1.5 * k + 0.4; c.stroke();
  }
  // houses on stilts
  const house = (x, y, z) => {
    c.save(); c.translate(x, y); c.scale(z, z);
    c.strokeStyle = "#6b4a33"; c.lineWidth = 2.6;
    for (const p of [-20, -7, 7, 20]) { c.beginPath(); c.moveTo(p, -12); c.lineTo(p, 1); c.stroke(); }
    c.fillStyle = "#a9713f"; c.fillRect(-23, -28, 46, 16);
    c.fillStyle = "#8a5930"; c.fillRect(-23, -14, 46, 3);
    c.fillStyle = "#5a3a24"; c.fillRect(-15, -25, 8, 10); c.fillStyle = "#ffd98a"; c.fillRect(4, -25, 9, 7);
    c.fillStyle = "#7b5b3a"; c.beginPath(); c.moveTo(-31, -26); c.lineTo(-17, -47); c.lineTo(17, -47); c.lineTo(31, -26); c.closePath(); c.fill();
    c.strokeStyle = "rgba(60,38,20,.35)"; c.lineWidth = 1.2; for (let i = -3; i <= 3; i++) { c.beginPath(); c.moveTo(i * 5, -46); c.lineTo(i * 8.4, -27); c.stroke(); }
    c.restore();
  };
  const bush = (x, y, r, color) => { c.fillStyle = color; for (let i = 0; i < 5; i++) { c.beginPath(); c.arc(x + (i - 2) * r * 0.62, y - (i % 2 ? r * 0.5 : r * 0.2), r * (0.62 + rnd(x, i) * 0.3), 0, TAU); c.fill(); } };
  bush(w * 0.3, far, 12 * k, "#5f9f6c"); bush(w * 0.52, far, 15 * k, "#6cab70"); bush(w * 0.43, far, 10 * k, "#5a9a68");
  house(w * 0.36, far + 1, 0.95 * k + 0.05); house(w * 0.46, far + 2, 1.12 * k + 0.05); if (!small) house(w * 0.27, far + 2, 0.85);
  // the river between the two banks
  const river = c.createLinearGradient(0, far, 0, near);
  river.addColorStop(0, "#d9eee4"); river.addColorStop(0.4, "#9dd3d2"); river.addColorStop(1, "#5fb1b8");
  c.fillStyle = river; c.fillRect(0, far, w, h - far);
  c.strokeStyle = "rgba(255,255,255,.65)"; c.lineWidth = 1.3;
  for (let i = 0; i < 26; i++) { const x = rnd(i, 4) * w, y = far + 4 + rnd(i, 5) * (near - far - 6), l = (10 + rnd(i, 6) * 26) * k; c.beginPath(); c.moveTo(x, y); c.lineTo(x + l, y); c.stroke(); }
  // a bamboo raft drifting by
  const raft = { x: w * 0.665, y: far + (near - far) * 0.55 };
  c.fillStyle = "#b98b4a"; pillPath(c, raft.x - 24 * k, raft.y, 48 * k, 4.5 * k); c.fill();
  figure(c, raft.x - 6 * k, raft.y, 17 * k, "#2a3f80", "#f2a516"); line(c, raft.x + 6 * k, raft.y - 18 * k, raft.x + 13 * k, raft.y + 7 * k, "#7a5a2e", 1.4 * k + 0.3);
  // our field
  const field = c.createLinearGradient(0, near, 0, h);
  field.addColorStop(0, "#a4cf76"); field.addColorStop(0.25, "#86bd62"); field.addColorStop(1, "#4f8f4d");
  c.fillStyle = field; c.beginPath(); c.moveTo(0, h); c.lineTo(0, near + 3);
  for (let x = 0; x <= w; x += 12) c.lineTo(x, near + Math.sin(x * 0.03) * 1.5 * k);
  c.lineTo(w, h); c.closePath(); c.fill();
  c.strokeStyle = "rgba(45,96,48,.45)"; c.lineWidth = 1.2;
  for (let i = 0; i < 90; i++) { const x = rnd(i, 1) * w, y = gy + 12 * k + rnd(i, 2) * (h - gy - 12 * k), l = (4 + rnd(i, 3) * 5) * (k + 0.25); c.beginPath(); c.moveTo(x - 2, y); c.lineTo(x - 3.5, y - l); c.moveTo(x, y); c.lineTo(x + 0.5, y - l * 1.25); c.moveTo(x + 2, y); c.lineTo(x + 4, y - l * 0.9); c.stroke(); }
  // people who came to watch, and the five-colour festival flags
  const flag = (x, y, z, i) => {
    line(c, x, y, x, y - 62 * z, "#8a6a3c", 1.8 * z + 0.3);
    ["#e5304f", "#ffc53d", "#1f9e74", "#2b7be0", "#fff"].forEach((color, n) => { const r = 24 * z * (1 - n * 0.2); c.fillStyle = color; c.beginPath(); c.roundRect(x + (24 * z - r) / 2 + 1, y - 61 * z + (24 * z - r) / 2, r, r, 1.5); c.fill(); });
    c.strokeStyle = "#e5304f"; c.lineWidth = 0.9; for (let n = 0; n < 7; n++) { c.beginPath(); c.moveTo(x + 25 * z, y - 60 * z + n * 3.8 * z); c.lineTo(x + 29 * z, y - 59 * z + n * 3.8 * z); c.stroke(); }
  };
  [0.4, 0.62, 0.8, 0.955].forEach((q, i) => flag(w * q, near + 3, k * 0.95, i));
  const sash = ["#e5304f", "#ffc53d", "#1f9e74", "#ff8fab", "#ffffff"];
  const crowd = small ? [0.45, 0.49, 0.53, 0.7, 0.74, 0.86, 0.9] : [0.44, 0.47, 0.5, 0.55, 0.67, 0.7, 0.735, 0.85, 0.875, 0.905];
  crowd.forEach((q, i) => figure(c, w * q, near + 5 * k + (i % 3) * 2, (26 + (i % 3) * 3) * k + 2, ["#26357c", "#1e2a63", "#34478f"][i % 3], sash[i % 5]));
  // a peach tree in flower, far left
  const px = small ? 14 : 34, py = near + 8 * k;
  c.strokeStyle = "#6e4a3a"; c.lineCap = "round";
  const twig = (x, y, a, l, t) => { const x2 = x + Math.cos(a) * l, y2 = y + Math.sin(a) * l; c.lineWidth = t; c.beginPath(); c.moveTo(x, y); c.quadraticCurveTo(x + Math.cos(a + 0.3) * l * 0.5, y + Math.sin(a + 0.3) * l * 0.5, x2, y2); c.stroke(); if (t > 1.1) { twig(x2, y2, a - 0.5, l * 0.72, t * 0.62); twig(x2, y2, a + 0.42, l * 0.7, t * 0.6); } else for (let i = 0; i < 5; i++) dot(c, x2 + (rnd(x2, i) - 0.5) * 20 * k, y2 + (rnd(y2, i) - 0.5) * 18 * k, (2 + rnd(x2 + y2, i) * 2.4) * (k * 0.8 + 0.2), ["#ff9fbc", "#ffc3d4", "#f5688f", "#ffe3ea"][i % 4]); };
  twig(px, py, -1.45, 52 * k, 7 * k + 1);
  // the lane where the ball lands: this line is y = 0
  c.fillStyle = "#ead7a0"; c.fillRect(g.hx, gy - 3.5 * k - 1, w - g.hx, 9 * k + 3);
  c.fillStyle = "rgba(120,92,40,.35)"; c.fillRect(g.hx, gy, w - g.hx, 1);
}
/** Somebody in festival clothes, seen from afar. */
function figure(c, x, y, H, cloth, sash) {
  const u = H / 28;
  c.fillStyle = cloth; c.beginPath(); c.moveTo(x - 5.6 * u, y); c.lineTo(x - 3.6 * u, y - 18 * u); c.quadraticCurveTo(x, y - 21 * u, x + 3.6 * u, y - 18 * u); c.lineTo(x + 5.6 * u, y); c.closePath(); c.fill();
  c.fillStyle = sash; c.fillRect(x - 4.7 * u, y - 11.5 * u, 9.4 * u, 2 * u);
  dot(c, x, y - 23 * u, 3.3 * u, "#e8b48c");
  c.fillStyle = "#1a2350"; c.beginPath(); c.arc(x, y - 23.8 * u, 3.6 * u, Math.PI * 0.95, TAU * 1.02); c.closePath(); c.fill();
}
/** A strip of brocade: gold-edged lozenges on red cloth. */
function brocade(c, x, y, w, h) {
  c.save(); c.beginPath(); c.rect(x, y, w, h); c.clip();
  c.fillStyle = "#b01f45"; c.fillRect(x, y, w, h);
  const n = h * 1.7;
  for (let i = 0, q = x; q < x + w + n; q += n, i++) {
    const m = y + h / 2, r = h * 0.4;
    const loz = (z, color) => { c.fillStyle = color; c.beginPath(); c.moveTo(q - z * 1.5, m); c.lineTo(q, m - z); c.lineTo(q + z * 1.5, m); c.lineTo(q, m + z); c.closePath(); c.fill(); };
    loz(r, "#ffc53d"); loz(r * 0.68, i % 2 ? "#12876b" : "#22306f"); loz(r * 0.32, "#fff5df");
    dot(c, q + n / 2, m, h * 0.09, "#ffe7a8");
  }
  c.fillStyle = "#ffc53d"; c.fillRect(x, y, w, 1.2); c.fillRect(x, y + h - 1.2, w, 1.2);
  c.restore();
}
function paintBanner(c, g) {
  const strip = g.small ? 8 : 14;
  c.save(); c.shadowColor = "rgba(20,26,66,.4)"; c.shadowBlur = 12; c.shadowOffsetY = 3;
  const cloth = c.createLinearGradient(0, 0, 0, g.banner); cloth.addColorStop(0, "#182153"); cloth.addColorStop(1, "#2a3880");
  c.fillStyle = cloth; c.fillRect(0, 0, g.w, g.banner); c.restore();
  c.strokeStyle = "rgba(255,255,255,.035)"; c.lineWidth = 1; for (let x = 0; x < g.w; x += 4) { c.beginPath(); c.moveTo(x, 0); c.lineTo(x, g.banner); c.stroke(); }
  brocade(c, 0, g.banner - strip, g.w, strip);
}

// ---------- the thrower, the ball, the props ----------
function ledge(ctx, s, g) {
  const feet = g.hy + g.fh, edge = g.hx + 9 * g.u;
  if (feet < g.gy - 12 * g.u) { // a terrace of the rice hill
    const deep = g.gy + 12 * g.u, n = Math.max(1, Math.round((g.gy - feet) / (g.small ? 17 : 30))), tall = (deep - feet) / (n + 1);
    for (let i = 0; i <= n; i++) { // paddies in steps, each a little wider than the one above
      const y = feet + tall * i, x = edge + i * 2.4 * g.u, bend = i ? 5 * g.u : 0;
      const edgeOf = dy => { ctx.moveTo(-4, y + dy + bend); ctx.quadraticCurveTo(x * 0.5, y + dy - bend * 0.6, x - 5, y + dy); ctx.quadraticCurveTo(x, y + dy, x, y + dy + 6 * g.u); };
      ctx.fillStyle = ["#9ac565", "#7fb35a", "#b4d574"][i % 3]; ctx.beginPath(); edgeOf(0); ctx.lineTo(x, deep); ctx.lineTo(-4, deep); ctx.closePath(); ctx.fill();
      ctx.fillStyle = "rgba(122,86,44,.42)"; ctx.beginPath(); edgeOf(tall * 0.62); ctx.lineTo(x, y + tall + 6); ctx.lineTo(-4, y + tall + 6 + bend); ctx.closePath(); ctx.fill();
      ctx.strokeStyle = i % 2 ? "rgba(236,250,255,.95)" : "rgba(84,132,62,.8)"; ctx.lineWidth = 2.4 * g.u + 0.4; ctx.beginPath(); edgeOf(1); ctx.stroke();
    }
    ctx.strokeStyle = "#5c9a45"; ctx.lineWidth = 1.6; for (let q = 6; q < edge - 10; q += 9) { ctx.beginPath(); ctx.moveTo(q, feet); ctx.lineTo(q - 2, feet - 7 * g.u); ctx.moveTo(q, feet); ctx.lineTo(q + 2.5, feet - 8 * g.u); ctx.stroke(); }
    return;
  }
  // a landing stage at the river: the water is lower than the field
  const water = Math.min(g.h - g.foot - 6, feet + 13 * g.u);
  const bank = Math.min(g.gy, feet);
  ctx.fillStyle = "#9a7346"; ctx.beginPath(); ctx.moveTo(edge + 3, bank); ctx.lineTo(edge + 9 * g.u, g.h); ctx.lineTo(0, g.h); ctx.lineTo(0, water); ctx.lineTo(edge - 4, water); ctx.closePath(); ctx.fill();
  const r = ctx.createLinearGradient(0, bank - 6, 0, g.h); r.addColorStop(0, "#8fd0cf"); r.addColorStop(1, "#3f94a3");
  ctx.fillStyle = r; ctx.beginPath(); ctx.moveTo(0, bank - 4 * g.u); ctx.lineTo(edge - 3, bank - 1); ctx.lineTo(edge + 1, g.h); ctx.lineTo(0, g.h); ctx.closePath(); ctx.fill();
  ctx.strokeStyle = "rgba(255,255,255,.6)"; ctx.lineWidth = 1.3;
  for (let i = 0; i < 6; i++) { const y = water + 4 + i * 8 * g.u, x = ((rnd(i, 8) * 90 + s._clock * (4 + i)) % 90) * g.u; if (y < g.h - g.foot) { ctx.beginPath(); ctx.moveTo(x, y); ctx.lineTo(x + 17 * g.u, y); ctx.stroke(); } }
  for (const q of [0.12, 0.5, 0.9]) line(ctx, edge * q, feet, edge * q, Math.min(g.h - g.foot, feet + 26 * g.u), "#7d5a2b", 4 * g.u);
  for (let i = 0; i < 2; i++) { ctx.fillStyle = i ? "#b98c48" : "#dcb469"; ctx.beginPath(); ctx.roundRect(-6, feet + i * 4.4 * g.u, edge + 6, 5 * g.u, 2.4 * g.u); ctx.fill(); }
  ctx.strokeStyle = "rgba(96,64,24,.55)"; ctx.lineWidth = 1; for (let q = 8; q < edge; q += 13 * g.u) { ctx.beginPath(); ctx.moveTo(q, feet); ctx.lineTo(q, feet + 4.4 * g.u); ctx.stroke(); }
}

function thrower(ctx, s, g) {
  const u = g.u, feet = g.hy + g.fh, bx = g.hx - 24 * u;
  const pull = s._drag?.kind === "pull" && s._drag.moved ? s._drag.p : null;
  const since = s._clock - (s._swing ?? -9);
  const lean = pull ? -0.13 : since < 0.5 ? 0.16 * (1 - ease(since / 0.5)) : 0;
  ctx.save();
  ctx.fillStyle = "rgba(20,40,30,.2)"; ctx.beginPath(); ctx.ellipse(bx, feet + 1, 17 * u, 3.4 * u, 0, 0, TAU); ctx.fill();
  // legs: wide trousers of the same indigo cloth
  const cloth = ctx.createLinearGradient(bx - 14 * u, 0, bx + 14 * u, 0); cloth.addColorStop(0, "#1b2560"); cloth.addColorStop(0.55, "#304299"); cloth.addColorStop(1, "#26357f");
  ctx.fillStyle = "#1c2660";
  ctx.beginPath(); ctx.moveTo(bx - 8 * u, feet - 30 * u); ctx.lineTo(bx - 13 * u, feet - 3 * u); ctx.lineTo(bx - 4 * u, feet - 3 * u); ctx.lineTo(bx, feet - 20 * u); ctx.lineTo(bx + 5 * u, feet - 3 * u); ctx.lineTo(bx + 14 * u, feet - 3 * u); ctx.lineTo(bx + 8 * u, feet - 30 * u); ctx.closePath(); ctx.fill();
  brocade(ctx, bx - 13 * u, feet - 6.5 * u, 9 * u, 3 * u); brocade(ctx, bx + 5 * u, feet - 6.5 * u, 9 * u, 3 * u);
  ctx.fillStyle = "#3b2a22"; ctx.beginPath(); ctx.roundRect(bx - 13 * u, feet - 3.4 * u, 11 * u, 3.6 * u, 1.8 * u); ctx.roundRect(bx + 5 * u, feet - 3.4 * u, 11 * u, 3.6 * u, 1.8 * u); ctx.fill();
  // upper body leans about the hips
  const hip = { x: bx, y: feet - 28 * u };
  const turn = (x, y) => ({ x: hip.x + (x - hip.x) * Math.cos(lean) - (y - hip.y) * Math.sin(lean), y: hip.y + (x - hip.x) * Math.sin(lean) + (y - hip.y) * Math.cos(lean) });
  const arm = (from, to, back) => {
    const reach = 31 * u, d = Math.hypot(to.x - from.x, to.y - from.y), q = Math.min(1, reach / (d || 1));
    const hand = { x: from.x + (to.x - from.x) * q, y: from.y + (to.y - from.y) * q };
    const bend = Math.max(0, 1 - (d * q) / reach) * 14 * u;
    const mid = { x: (from.x + hand.x) / 2 + bend * 0.4, y: (from.y + hand.y) / 2 + bend };
    ctx.lineCap = ctx.lineJoin = "round"; ctx.strokeStyle = back ? "#1b2560" : "#33469f"; ctx.lineWidth = 8 * u;
    const cuff = { x: hand.x - (hand.x - mid.x) * 0.24, y: hand.y - (hand.y - mid.y) * 0.24 };
    ctx.beginPath(); ctx.moveTo(from.x, from.y); ctx.lineTo(mid.x, mid.y); ctx.lineTo(cuff.x, cuff.y); ctx.stroke();
    line(ctx, cuff.x - (hand.x - mid.x) * 0.05, cuff.y - (hand.y - mid.y) * 0.05, cuff.x, cuff.y, "#ffc53d", 8.4 * u);
    dot(ctx, hand.x, hand.y, 4 * u, "#edb98f");
    return hand;
  };
  const sho = turn(bx + 4 * u, feet - 53 * u), shoBack = turn(bx - 5 * u, feet - 53 * u);
  arm(shoBack, pull ? { x: bx + 26 * u, y: feet - 58 * u } : { x: bx - 15 * u, y: feet - 32 * u }, true);
  ctx.save(); ctx.translate(hip.x, hip.y); ctx.rotate(lean); ctx.translate(-hip.x, -hip.y);
  ctx.fillStyle = cloth; ctx.beginPath(); ctx.moveTo(bx - 10 * u, feet - 54 * u); ctx.quadraticCurveTo(bx, feet - 60 * u, bx + 9.5 * u, feet - 54 * u); ctx.lineTo(bx + 11.5 * u, feet - 23 * u); ctx.quadraticCurveTo(bx, feet - 20 * u, bx - 12 * u, feet - 23 * u); ctx.closePath(); ctx.fill();
  ctx.strokeStyle = "rgba(255,255,255,.35)"; ctx.lineWidth = 1 * u + 0.3; ctx.beginPath(); ctx.moveTo(bx + 1.5 * u, feet - 56 * u); ctx.lineTo(bx + 1.5 * u, feet - 34 * u); ctx.stroke();
  for (let i = 0; i < 4; i++) dot(ctx, bx + 3.4 * u, feet - (52 - i * 5) * u, 1.15 * u, "#f1f4ff");
  brocade(ctx, bx - 11 * u, feet - 35 * u, 22 * u, 5 * u);
  ctx.fillStyle = "#12876b"; ctx.beginPath(); ctx.moveTo(bx - 8 * u, feet - 30 * u); ctx.lineTo(bx - 4 * u, feet - 30 * u); ctx.lineTo(bx - 6 * u, feet - 16 * u); ctx.lineTo(bx - 11 * u, feet - 17 * u); ctx.closePath(); ctx.fill();
  // head and turban
  const hx = bx + 1 * u, hy = feet - 67 * u;
  ctx.fillStyle = "#dda679"; ctx.fillRect(hx - 3 * u, hy + 6 * u, 6 * u, 6 * u);
  dot(ctx, hx, hy, 9 * u, "#f0bf95");
  ctx.fillStyle = "#17173a"; ctx.beginPath(); ctx.arc(hx - 1 * u, hy - 1 * u, 9.6 * u, Math.PI * 0.72, Math.PI * 1.62); ctx.quadraticCurveTo(hx - 3 * u, hy - 3 * u, hx - 5 * u, hy + 5 * u); ctx.closePath(); ctx.fill();
  ctx.fillStyle = "#26357f"; ctx.beginPath(); ctx.arc(hx - 0.3 * u, hy - 2 * u, 9.7 * u, Math.PI * 0.98, Math.PI * 2.02); ctx.closePath(); ctx.fill(); // head-cloth, wound and knotted behind
  line(ctx, hx - 9 * u, hy - 2.6 * u, hx + 8.8 * u, hy - 4 * u, "#1b2560", 3.6 * u);
  line(ctx, hx - 8 * u, hy - 5.6 * u, hx + 7.6 * u, hy - 6.8 * u, "#ffc53d", 1 * u);
  ctx.fillStyle = "#26357f"; ctx.beginPath(); ctx.moveTo(hx - 9 * u, hy - 3 * u); ctx.lineTo(hx - 14 * u, hy + 3 * u); ctx.lineTo(hx - 10.5 * u, hy + 5 * u); ctx.closePath(); ctx.fill();
  dot(ctx, hx + 4.6 * u, hy + 0.6 * u, 1.15 * u, "#2a1d1a");
  ctx.strokeStyle = "#a4583d"; ctx.lineWidth = 1 * u; ctx.beginPath(); ctx.arc(hx + 4 * u, hy + 3.2 * u, 2.6 * u, 0.2, 1.7); ctx.stroke();
  dot(ctx, hx + 1.6 * u, hy + 3.2 * u, 1.7 * u, "rgba(230,110,90,.35)");
  ctx.restore();
  // the throwing arm: x = 0, y = h is where the ball leaves the hand
  const out = { x: g.hx, y: g.hy };
  const hand = arm(sho, pull ?? out, false);
  ctx.restore();
  return pull ? hand : out;
}

/** The còn: a cloth ball with a rope tail and streamers. `dx, dy` is where it is heading, in px. */
function ball(ctx, s, x, y, r, dx, dy, color, more = {}) {
  const colors = RIBBON[s.ribbon];
  const v = Math.hypot(dx, dy);
  const back = v > 1 ? Math.atan2(-dy, -dx) : Math.PI / 2;
  ctx.lineCap = "round";
  colors.forEach((c, j) => {
    const side = (j - 2) * 0.17;
    ctx.beginPath();
    for (let i = 0; i <= 6; i++) {
      const q = i / 6, l = r * (0.7 + q * (v > 1 ? 4.6 : 2.7)), wave = Math.sin(s._clock * 9 + j * 1.3 - q * 5) * q * r * 0.42;
      const a = back + side * (0.5 + q);
      ctx[i ? "lineTo" : "moveTo"](x + Math.cos(a) * l - Math.sin(a) * wave, y + Math.sin(a) * l + Math.cos(a) * wave);
    }
    ctx.strokeStyle = c === "#ffffff" ? "rgba(255,255,255,.95)" : c; ctx.lineWidth = Math.max(1.3, r * 0.27); ctx.stroke();
  });
  const shade = ctx.createRadialGradient(x - r * 0.35, y - r * 0.4, r * 0.1, x, y, r);
  shade.addColorStop(0, "#ffffff"); shade.addColorStop(0.28, color); shade.addColorStop(1, color);
  ctx.fillStyle = "#fff"; ctx.beginPath(); ctx.arc(x, y, r + 1.3, 0, TAU); ctx.fill();
  ctx.fillStyle = shade; ctx.beginPath(); ctx.arc(x, y, r, 0, TAU); ctx.fill();
  ctx.strokeStyle = GOLD; ctx.lineWidth = Math.max(0.9, r * 0.13);
  ctx.beginPath(); ctx.ellipse(x, y, r * 0.42, r * 0.96, 0.5, 0, TAU); ctx.moveTo(x - r * 0.9, y + r * 0.2); ctx.quadraticCurveTo(x, y + r * 0.55, x + r * 0.9, y - r * 0.1); ctx.stroke();
  if (more.glow) { ctx.strokeStyle = `rgba(255,255,255,${0.55 + 0.4 * Math.sin(s._clock * 5)})`; ctx.lineWidth = 2; ctx.beginPath(); ctx.arc(x, y, r + 6 + Math.sin(s._clock * 5) * 2, 0, TAU); ctx.stroke(); }
}
function basket(ctx, x, y, r, tilt, full) {
  ctx.save(); ctx.translate(x, y); ctx.rotate(tilt);
  if (full) fruit(ctx, 0, -r * 0.18, r * 0.6);
  ctx.fillStyle = "#c98a3c"; ctx.beginPath(); ctx.moveTo(-r, -r * 0.1); ctx.quadraticCurveTo(-r * 0.85, r, 0, r); ctx.quadraticCurveTo(r * 0.85, r, r, -r * 0.1); ctx.closePath(); ctx.fill();
  ctx.save(); ctx.clip(); ctx.strokeStyle = "rgba(104,62,18,.6)"; ctx.lineWidth = Math.max(0.8, r * 0.07);
  for (let i = -3; i <= 3; i++) { ctx.beginPath(); ctx.moveTo(i * r * 0.36 - r * 0.5, -r * 0.2); ctx.lineTo(i * r * 0.36 + r * 0.5, r * 1.1); ctx.moveTo(i * r * 0.36 + r * 0.5, -r * 0.2); ctx.lineTo(i * r * 0.36 - r * 0.5, r * 1.1); ctx.stroke(); }
  ctx.restore();
  ctx.strokeStyle = "#8a5520"; ctx.lineWidth = Math.max(1.4, r * 0.17); ctx.beginPath(); ctx.ellipse(0, -r * 0.1, r, r * 0.22, 0, 0, full ? Math.PI : TAU); ctx.stroke();
  ctx.restore();
}
function fruit(ctx, x, y, r) {
  const f = ctx.createRadialGradient(x - r * 0.3, y - r * 0.4, 1, x, y, r); f.addColorStop(0, "#ffd59a"); f.addColorStop(0.35, "#ff8a2a"); f.addColorStop(1, "#dd5a12");
  ctx.fillStyle = f; ctx.beginPath(); ctx.ellipse(x, y, r, r * 0.92, 0, 0, TAU); ctx.fill();
  ctx.fillStyle = "#3f7d3a"; for (let i = 0; i < 4; i++) { ctx.beginPath(); ctx.ellipse(x + Math.cos(i * 1.57 + 0.7) * r * 0.34, y - r * 0.82 + Math.sin(i * 1.57 + 0.7) * r * 0.1, r * 0.34, r * 0.15, i * 1.57 + 0.7, 0, TAU); ctx.fill(); }
}
function fruitTree(ctx, s, g) {
  const f = fruitOf(s), x = g.X(f.x), y = g.Y(f.y), k = g.small ? 0.55 : 1;
  const tx = g.X(f.x + 2.1), by = y - 15 * k; // branch just above the fruit
  ctx.lineCap = "round"; ctx.strokeStyle = "#7a5236";
  ctx.lineWidth = 17 * k; ctx.beginPath(); ctx.moveTo(tx + 4 * k, g.gy + 3); ctx.quadraticCurveTo(tx - 6 * k, (g.gy + by) / 2, tx + 4 * k, by - 6 * k); ctx.stroke();
  ctx.lineWidth = 7 * k; ctx.beginPath(); ctx.moveTo(tx, by + 14 * k); ctx.quadraticCurveTo((x + tx) / 2, by - 6 * k, x - 14 * k, by); ctx.stroke();
  const leaves = [[0, -26, 30], [-34, -20, 23], [30, -14, 25], [-8, -46, 25], [26, -42, 20], [44, 6, 17], [-60, -14, 13]];
  leaves.forEach(([dx, dy, r], i) => { ctx.fillStyle = ["#3f8a4a", "#5aa455", "#74b85f"][i % 3]; for (let j = 0; j < 5; j++) { const a = (j / 5) * TAU + i; ctx.beginPath(); ctx.arc(tx + (dx + Math.cos(a) * r * 0.45) * k, by + (dy + Math.sin(a) * r * 0.38) * k, r * 0.62 * k, 0, TAU); ctx.fill(); } });
  for (let i = 0; i < 7; i++) fruit(ctx, tx + (rnd(i, 3) * 96 - 52) * k, by - (6 + rnd(i, 9) * 46) * k, 4.6 * k);
  // a squirrel on the branch, paws just open
  const sx = x + 13 * k, sy = by - 3 * k;
  ctx.fillStyle = "#a9551f"; ctx.beginPath(); ctx.moveTo(sx + 9 * k, sy); ctx.bezierCurveTo(sx + 30 * k, sy + 2 * k, sx + 30 * k, sy - 32 * k, sx + 12 * k, sy - 27 * k); ctx.bezierCurveTo(sx + 21 * k, sy - 20 * k, sx + 17 * k, sy - 10 * k, sx + 6 * k, sy - 8 * k); ctx.closePath(); ctx.fill();
  ctx.fillStyle = "#c86a2a"; ctx.beginPath(); ctx.ellipse(sx + 3 * k, sy - 9 * k, 8 * k, 10 * k, 0.2, 0, TAU); ctx.fill();
  ctx.fillStyle = "#ffe3bd"; ctx.beginPath(); ctx.ellipse(sx - 1 * k, sy - 8 * k, 4 * k, 7 * k, 0.2, 0, TAU); ctx.fill();
  ctx.fillStyle = "#c86a2a"; dot(ctx, sx - 2 * k, sy - 21 * k, 6.6 * k, "#c86a2a"); ctx.beginPath(); ctx.moveTo(sx + 1 * k, sy - 26 * k); ctx.lineTo(sx + 4 * k, sy - 33 * k); ctx.lineTo(sx + 5 * k, sy - 24 * k); ctx.fill();
  dot(ctx, sx - 4.6 * k, sy - 22 * k, 1.4 * k, "#20140c"); dot(ctx, sx - 8 * k, sy - 19.4 * k, 1.2 * k, "#4a2614");
  line(ctx, sx - 2 * k, sy - 12 * k, sx - 10 * k, sy - 7 * k, "#b55c22", 3 * k);
}

function pole(ctx, s, g) {
  const x = g.X(s.poleX), top = g.Y(s.ringY - RING.R), t = g.small ? 4 : 7;
  ctx.fillStyle = "rgba(40,60,20,.22)"; ctx.beginPath(); ctx.ellipse(x + 6, g.gy + 2, t * 3, t * 0.7, 0, 0, TAU); ctx.fill();
  const b = ctx.createLinearGradient(x - t / 2, 0, x + t / 2, 0); b.addColorStop(0, "#d9cc6a"); b.addColorStop(0.45, "#a8b04a"); b.addColorStop(1, "#6f7c2c");
  ctx.fillStyle = b; ctx.beginPath(); ctx.moveTo(x - t * 0.62, g.gy + 1); ctx.lineTo(x - t * 0.36, top); ctx.lineTo(x + t * 0.36, top); ctx.lineTo(x + t * 0.62, g.gy + 1); ctx.closePath(); ctx.fill();
  for (let m = 1; m < s.ringY - RING.R; m++) line(ctx, x - t * 0.62, g.Y(m), x + t * 0.62, g.Y(m), "#59631f", g.small ? 1 : 1.8); // one joint per metre
}
/** The ring stands across the lane; it is seen a little from the side. half: -1 behind the ball, 1 in front of it. */
function ringHalf(ctx, s, g, half, at, scale) {
  const x = at?.x ?? g.X(s.poleX), y = at?.y ?? g.Y(s.ringY), R = RING.R * (scale ?? g.S), wide = R * 0.36;
  const torn = at ? at.torn : s._torn != null;
  if (half < 0) {
    if (!torn) { const p = ctx.createLinearGradient(x, y - R, x, y + R); p.addColorStop(0, "rgba(255,122,80,.62)"); p.addColorStop(1, "rgba(255,206,84,.62)"); ctx.fillStyle = p; ctx.beginPath(); ctx.ellipse(x, y, wide, R, 0, 0, TAU); ctx.fill(); }
    else { ctx.fillStyle = "rgba(255,140,80,.75)"; for (let i = 0; i < 9; i++) { const a = (i / 9) * TAU; ctx.beginPath(); ctx.moveTo(x + Math.cos(a - 0.3) * wide, y + Math.sin(a - 0.3) * R); ctx.lineTo(x + Math.cos(a) * wide * 0.62, y + Math.sin(a) * R * 0.66); ctx.lineTo(x + Math.cos(a + 0.3) * wide, y + Math.sin(a + 0.3) * R); ctx.fill(); } }
  }
  const t = Math.max(2, R * 0.17), n = 10;
  const shake = s._clang != null ? Math.sin((s._clock - s._clang) * 50) * 3 * Math.max(0, 1 - (s._clock - s._clang) * 2) : 0;
  for (let i = 0; i < n; i++) {
    const a = half * (-Math.PI / 2 + (Math.PI * i) / n), b = half * (-Math.PI / 2 + (Math.PI * (i + 1.04)) / n);
    const base = half < 0 ? Math.PI : 0;
    ctx.strokeStyle = i % 2 ? "#ffc53d" : "#d3264f"; ctx.lineWidth = t; ctx.lineCap = "butt";
    ctx.beginPath(); ctx.ellipse(x + shake, y, wide, R, 0, base + Math.min(a, b) * 1, base + Math.max(a, b) * 1); ctx.stroke();
  }
}
function ringTop(ctx, s, g) { // bamboo leaves and ribbons above the ring
  const x = g.X(s.poleX), y = g.Y(s.ringY + RING.R), k = g.small ? 0.6 : 1;
  for (let i = 0; i < 6; i++) { const a = -Math.PI / 2 + (i - 2.5) * 0.42 + Math.sin(s._clock * 1.6 + i) * 0.05; ctx.fillStyle = i % 2 ? "#5fa347" : "#7fbd55"; ctx.save(); ctx.translate(x, y - 1); ctx.rotate(a); ctx.beginPath(); ctx.moveTo(0, 0); ctx.quadraticCurveTo(8 * k, -3.4 * k, 18 * k, 0); ctx.quadraticCurveTo(8 * k, 3.4 * k, 0, 0); ctx.fill(); ctx.restore(); }
  RIBBON.five.slice(0, 4).forEach((c, i) => { ctx.strokeStyle = c; ctx.lineWidth = 2 * k + 0.3; ctx.beginPath(); ctx.moveTo(x, y); for (let q = 1; q <= 6; q++) ctx.lineTo(x + q * 5.4 * k, y + (i - 1.5) * 2.4 * k + Math.sin(s._clock * 4 + q * 0.9 + i) * 2.6 * k * (q / 6) - q * 0.6); ctx.stroke(); });
}

/** Coloured streamers along the way flown so far; the white dots are the computed path itself. */
function streamers(ctx, s, g, track, until, i) {
  if (until <= 0) return;
  const n = 64, pts = pathOf(track, until, n).map(([x, y]) => [g.X(x), g.Y(y)]);
  const colors = tracksOf(s).length > 1 ? (i ? ["#0c8a69", "#7fe0bf", "#ffffff"] : ["#d3264f", "#ff9fb4", "#ffffff"]) : RIBBON[s.ribbon];
  const gap = g.small ? 1.5 : 2.5, mid = (colors.length - 1) / 2;
  ctx.save(); ctx.lineCap = "butt"; ctx.lineJoin = "round"; ctx.lineWidth = gap + 0.4; ctx.globalAlpha = 0.86;
  colors.forEach((c, j) => {
    ctx.beginPath();
    pts.forEach(([x, y], q) => {
      const [x2, y2] = pts[Math.min(n, q + 1)], [x1, y1] = pts[Math.max(0, q - 1)];
      const l = Math.hypot(x2 - x1, y2 - y1) || 1, wave = Math.sin(q * 0.42 - s._clock * 2 + j * 0.25) * gap * 0.9 * Math.min(1, q / 8);
      const o = (j - mid) * gap + wave;
      ctx[q ? "lineTo" : "moveTo"](x + (-(y2 - y1) / l) * o, y + ((x2 - x1) / l) * o);
    });
    ctx.strokeStyle = c; ctx.stroke();
  });
  ctx.restore();
}
const ticksOf = (track, until) => { const d = tickOf(track.time); return Array.from({ length: Math.floor(until / d + 1e-9) + 1 }, (_, i) => i * d); };

// ---------- the words in the banner ----------
const HOW = "Kéo quả còn ra sau rồi thả tay. Kéo càng xa, ném càng mạnh.";
const TURN = "Kéo quả còn ra sau để chọn góc rồi thả tay.";
function say(s) {
  const d = s._drag;
  if (d?.kind === "pull" && d.moved) {
    const what = locked(s, "angle") ? `v₀ = ${fmt(s.speed, 1)} m/s, góc 30° và 60°` : `v₀ = ${fmt(s.speed, 1)} m/s, góc ${s.angle}°`;
    if (d.weak) return ["Kéo ra sau thêm chút nữa.", "Thả ở đây thì chưa ném."];
    return [what, locked(s, "speed") ? "Thả tay để ném. Ở việc này v₀ giữ cố định, em chỉ chọn góc." : "Thả tay để ném. Kéo càng xa, ném càng mạnh."];
  }
  if (s._nag != null && s._clock - s._nag < 2.5 && mustGuess(s)) return ["Đoán trước đã, rồi hãy ném!", question(s).text];
  if (s.phase === "flying") return [{ ring: "Nhìn chỗ còn đi qua cột!", far: "Còn đang bay…", pair: "Hai quả rời tay cùng một lúc!", fruit: "Giỏ và quả cùng rơi. Nhìn hai vạch tím!", top: "Nhìn hai cái bóng!", mass: "Hai làn vẽ lệch nhau cho dễ nhìn!", none: "Còn đang bay…" }[s.mission], { top: "Mỗi vạch cách nhau cùng một khoảng thời gian.", fruit: "Mỗi vạch tím là đoạn rơi so với lúc không có trọng lực." }[s.mission] ?? ""];
  if (s.phase === "landed") return explain(s, s._news ?? {});
  const q = question(s);
  if (q && s.guess === "none" && !s.ok) return [q.text, s.mission === "ring" ? `Chạm một ô để đoán. ${HOW}` : "Chạm một ô để đoán, rồi ném thử."];
  const how = locked(s, "speed") ? TURN : s.mission === "fruit" ? "Kéo giỏ ra sau rồi thả tay. Đường chấm là hướng ngắm." : HOW;
  if (s.mission === "pair" && s.part) return [`Quả đỏ ném ${PAIR_A[s.pairNo]}° rơi ở cọc đỏ. Tìm góc khác cho quả xanh rơi đúng đó.`, TURN];
  if (s.mission === "ring" && s.ok) return [s.finished ? "Xong cả hai cách! Ném tiếp hay sang việc khác?" : `Giờ cho còn lọt vòng lúc đang ${s.rose ? "rơi xuống" : "bay lên"}.`, how];
  if (s.mission === "none") return ["Ném tùy thích: đổi gì cũng được.", "Kéo vòng để dời cột. Bảng bên có độ cao, khối lượng, không khí và cả nơi khác Trái Đất."];
  if (q && s.guess !== "none") return [`Em đoán: ${q.options.find(o => o[0] === s.guess)[1].toLowerCase()}. Ném thử xem!`, s.mission === "pair" ? "Kéo ra sau rồi thả tay: hai quả bay cùng lúc." : how];
  return ["Ném thử lần nữa nào.", how];
}

// ---------- draw ----------
function draw(ctx, s, view) {
  wake(s);
  const size = `${view.w}x${view.h}`;
  const dt = clamp(s._clock - (s._drawn ?? s._clock), 0, 0.1);
  s._drawn = s._clock;
  let g = geo(view, s);
  if (!s._S || s._size !== size) s._S = g.want;
  else if (s._drag?.kind !== "pull" && s._drag?.kind !== "pole") s._S += (g.want - s._S) * (1 - Math.exp(-dt * 7));
  s._size = size;
  g = geo(view, s);
  ctx.drawImage(backdrop(g), 0, 0, g.w, g.h);
  const { X, Y, small } = g;
  const tracks = tracksOf(s);
  const main = tracks[s.mission === "pair" ? 1 : 0];
  const flown = s.phase !== "ready";
  const end = s.phase === "landed" && s.time >= lastTime(s) - 1e-6;
  const rB = small ? 5 : 8.5;
  // two equal throws would hide one another: the second lane is drawn a little behind
  const lane = i => (i && (s.mission === "mass" || (s.mission === "none" && s.partner === "heavy")) ? (small ? 5 : 9) : 0);
  const L = i => ({ ...g, X, Y: y => Y(y) - lane(i) });

  // drifting petals
  for (let i = 0; i < (small ? 5 : 11); i++) { const q = (rnd(i, 1) + s._clock * (0.016 + rnd(i, 2) * 0.014)) % 1; ctx.fillStyle = i % 2 ? "rgba(255,166,190,.9)" : "rgba(255,214,224,.95)"; ctx.save(); ctx.translate((rnd(i, 3) * 1.2 - 0.1 + q * 0.25) * g.w, g.banner + q * (g.gy - g.banner)); ctx.rotate(q * 14 + i); ctx.beginPath(); ctx.ellipse(0, 0, small ? 2 : 3.4, small ? 1.2 : 2, 0, 0, TAU); ctx.fill(); ctx.restore(); }

  if (g.wall) drawWall(ctx, g);
  ledge(ctx, s, g);
  drawRuler(ctx, g);
  if (s.mission === "fruit") fruitTree(ctx, s, g);
  if (hasRing(s)) { pole(ctx, s, g); ringTop(ctx, s, g); }

  // earlier throws
  ctx.lineWidth = small ? 1.6 : 2.4; ctx.setLineDash(small ? [4, 3] : [7, 5]);
  for (const t of s._trails) { trace(ctx, g, t.pts); ctx.strokeStyle = t.color + "80"; ctx.stroke(); }
  if (showDemo(s)) {
    const f = flight({ ...DEMO, height: HAND, gravity: G, drag: false, mass: 0.3 }), t = { f, time: f.time, fall: null, range: f.range };
    ctx.setLineDash([]); ctx.save(); ctx.globalAlpha = 0.8; streamers(ctx, s, g, t, f.time, 0); ctx.restore();
    for (const q of ticksOf(t, f.time)) { const p = at(f, q); dot(ctx, X(p.x), Y(p.y), small ? 1.8 : 3, "#fff"); }
    ball(ctx, s, X(f.range), g.gy - rB, rB, 6, 10, RED);
    tag(ctx, g, small ? `ném thử ${DEMO.speed} m/s, ${DEMO.angle}°` : `Cú ném thử: v₀ = ${DEMO.speed} m/s, α = ${DEMO.angle}°`, [[X(3.7), Y(7) - (small ? 11 : 20)]], { color: RED });
  }
  if (flown && s.drag && main.p.angle < 90) { // what the parabola would have been
    const f = flight({ ...main.p, drag: false });
    ctx.setLineDash([2, small ? 4 : 6]); ctx.lineWidth = small ? 1.6 : 2.4; ctx.strokeStyle = "rgba(31,42,99,.75)"; trace(ctx, g, pathOf({ f, fall: null }, f.time, 60)); ctx.stroke();
  }
  ctx.setLineDash([]);

  if (s.mission === "far") drawFlag(ctx, s, g);
  if (s.mission === "pair" && s.part) { const a = tracks[0]; line(ctx, X(a.range), g.gy + 2, X(a.range), g.gy - (small ? 15 : 26), RED, small ? 2 : 3); dot(ctx, X(a.range), g.gy - (small ? 15 : 26), small ? 2.6 : 4, RED); }
  if (s.mission === "fruit") aimLine(ctx, s, g, X(fruitOf(s).x), true);

  // the throw itself
  if (hasRing(s)) ringHalf(ctx, s, g, -1);
  const hand = thrower(ctx, s, g);
  if (flown) {
    const now = tracks.map(t => trackAt(t, s.time));
    tracks.forEach((t, i) => {
      const gi = L(i), done = s.phase === "landed" ? t.time : Math.min(s.time, t.time);
      streamers(ctx, s, gi, t, done, i);
      for (const q of ticksOf(t, done)) { const p = trackAt(t, q); dot(ctx, gi.X(p.x), gi.Y(p.y), small ? 2.2 : 3.6, "rgba(31,42,99,.55)"); dot(ctx, gi.X(p.x), gi.Y(p.y), small ? 1.5 : 2.5, "#fff"); }
    });
    if (s.shadows) drawShadows(ctx, s, g, main, now[tracks.indexOf(main)]);
    if (s.mission === "fruit") drawCatch(ctx, s, g, main, now[0]);
    else tracks.forEach((t, i) => {
      const gi = L(i), p = now[i], landed = s.time >= t.time;
      if (!s.shadows) { ctx.fillStyle = "rgba(40,50,20,.28)"; ctx.beginPath(); ctx.ellipse(gi.X(p.x), g.gy + 1 - lane(i), rB * 1.1, rB * 0.3, 0, 0, TAU); ctx.fill(); }
      ball(ctx, s, gi.X(p.x), Math.min(gi.Y(p.y), gi.Y(0) - (landed && !t.f.caught ? rB * 0.8 : -99)), rB, landed ? 2 : p.vx, landed ? 5 : -p.vy, colorOf(s, i), { glow: s.mission === "top" && s.part === 1 && !s.finished && s.phase === "landed" && !s._drag });
    });
  } else if (s.mission === "fruit") fruit(ctx, X(fruitOf(s).x), Y(fruitOf(s).y), small ? 5.5 : 9);
  if (hasRing(s)) ringHalf(ctx, s, g, 1);
  if (s._torn != null) tearing(ctx, s, g);

  drawHeld(ctx, s, g, hand, rB);
  g.taken.push({ x: 0, y: g.hy - 14 * g.u, w: g.hx + 12 * g.u, h: g.h }); // keep labels off the thrower
  if (hasRing(s)) { const r = RING.R * g.S; g.taken.push({ x: X(s.poleX) - r * 0.6, y: Y(s.ringY) - r * 1.3, w: r * 1.2, h: r * 2.6 }); }
  if (s.showVectors && flown && !end) vectors(ctx, s, g, main);
  if (s.phase === "landed") marksAfter(ctx, s, g, tracks, main);
  if (s.mission === "far") drawChart(ctx, s, g);
  if (hasRing(s) && !(s.phase === "landed" && main.ring.kind === "short")) tag(ctx, g, `vòng cao ${fmt(s.ringY, 1)} m`, [[X(s.poleX) + (small ? 7 : 12), Y(s.ringY / 2), "left"], [X(s.poleX) - (small ? 7 : 12), Y(s.ringY / 2), "right"], [X(s.poleX) - 8, Y(s.ringY * 0.2), "right"]], { size: small ? 9 : 12, color: "#4d5a18" });
  const pace = paceOf(s);
  if (s.phase === "flying" && Math.abs(pace - 1) > 0.01) tag(ctx, g, pace < 1 ? "quay chậm" : `tua nhanh ×${fmt(pace, 1)}`, [[g.w - 8, g.top + 6, "right"]], { bg: "rgba(31,42,99,.82)", color: "#fff" });

  if (s._party != null) party(ctx, s, g);
  drawBanner(ctx, s, g);
  drawBar(ctx, s, g);
}

function drawRuler(ctx, g) {
  const stepM = [1, 2, 5, 10, 20, 50, 100].find(m => m * g.S >= (g.small ? 30 : 48)) ?? 200;
  const minor = stepM / (stepM === 2 || stepM === 20 ? 2 : 5) || 1;
  const end = (g.w - g.wall - (g.small ? 6 : 12) - g.hx) / g.S;
  for (let m = 0; m <= end + 1e-9; m += Math.max(minor, 0.2)) line(ctx, g.X(m), g.gy, g.X(m), g.gy + (g.small ? 3 : 5), "rgba(84,62,22,.7)", 1);
  for (let m = 0; m <= end; m += stepM) {
    line(ctx, g.X(m), g.gy, g.X(m), g.gy + (g.small ? 5 : 8), "#54401a", 1.6);
    if (g.X(m) < g.w - g.wall - (g.small ? 19 : 30)) write(ctx, m ? fmt(m, 0) : "0", g.X(m), g.gy + (g.small ? 11 : 17), { size: g.small ? 8.5 : 12, weight: 700, color: "#26421f", align: "center", halo: "rgba(228,243,205,.85)" });
  }
  write(ctx, "m", g.w - g.wall - (g.small ? 6 : 12), g.gy + (g.small ? 11 : 17), { size: g.small ? 8.5 : 12, weight: 700, color: "#26421f", align: "center", halo: "rgba(228,243,205,.85)" });
}
function drawFlag(ctx, s, g) {
  const x = g.X(flagOf(s)), H = g.small ? 30 : 52, y = g.gy - H;
  line(ctx, x, g.gy + 1, x, y, "#7a5a2e", g.small ? 1.8 : 3);
  const w = g.small ? 14 : 25, h = g.small ? 10 : 17, q = Math.sin(s._clock * 3) * 1.6;
  ctx.fillStyle = "#e5304f"; ctx.beginPath(); ctx.moveTo(x, y); ctx.quadraticCurveTo(x - w / 2, y + q - 2, x - w, y + h * 0.4 + q); ctx.quadraticCurveTo(x - w / 2, y + h * 0.7 + q, x, y + h); ctx.closePath(); ctx.fill();
  tag(ctx, g, `cờ ${fmt(flagOf(s), 1)} m`, [[x, y - (g.small ? 8 : 13)]], { color: "#b01f45", must: true });
}
/** Straight on from the hand: where the ball would go if nothing pulled it down. */
function aimLine(ctx, s, g, to, faint) {
  if (s.angle >= 90) return line(ctx, g.hx, g.hy, g.hx, g.top, "rgba(138,43,226,.6)", 1.6, [3, 5]);
  const y = g.hy - (to - g.hx) * Math.tan(rad(s.angle));
  const q = Math.min(1, (g.hy - g.top) / Math.max(1, g.hy - y));
  line(ctx, g.hx, g.hy, g.hx + (to - g.hx) * q, g.hy + (y - g.hy) * q, faint ? "rgba(138,43,226,.75)" : "rgba(138,43,226,.6)", g.small ? 1.5 : 2.2, [2, g.small ? 4 : 6]);
}

function drawHeld(ctx, s, g, hand, rB) {
  if (s.phase === "flying") return;
  const d = s._drag?.kind === "pull" && s._drag.moved ? s._drag : null;
  const item = (x, y, dx, dy, glow) => (s.mission === "fruit" ? basket(ctx, x, y, Math.max(7 * g.u + 3, CATCH * g.S * 0.8), 0, false) : ball(ctx, s, x, y, rB * 1.12, dx, dy, colorOf(s, s.mission === "pair" && s.part ? 1 : 0), { glow }));
  const k = g.pull1 / 20; // arrow length per m/s: as long as the pull at full strength
  const angles = locked(s, "angle") ? [30, 60] : [s.angle];
  const show = d ? !d.weak : s.phase === "ready";
  if (show) for (const [i, a] of angles.entries()) {
    const l = Math.max(s.speed * k * (g.small ? 0.72 : 0.8), 16);
    arrow(ctx, g.hx, g.hy, Math.cos(rad(a)) * l, -Math.sin(rad(a)) * l, angles.length > 1 ? [RED, JADE][i] : C_V, g.small ? 3 : 4.6);
    if (i === 0 && a > 3) {
      line(ctx, g.hx, g.hy, g.hx + (g.small ? 26 : 44), g.hy, "rgba(31,42,99,.55)", 1.3, [3, 3]);
      ctx.strokeStyle = INDIGO; ctx.lineWidth = 1.5; ctx.beginPath(); ctx.arc(g.hx, g.hy, g.small ? 17 : 28, -rad(a), 0); ctx.stroke();
    }
    const tip = [g.hx + Math.cos(rad(a)) * (l + (g.small ? 15 : 24)), g.hy - Math.sin(rad(a)) * (l + (g.small ? 11 : 17))];
    tag(ctx, g, angles.length > 1 ? `${a}°` : `${s.angle}°`, [tip, [tip[0] + 14, tip[1] + 14]], { color: angles.length > 1 ? [RED, JADE][i] : C_V });
  }
  if (d) {
    const l = Math.hypot(d.p.x - g.hx, d.p.y - g.hy) || 1, q = Math.min(1, g.pull1 / l);
    const p = { x: g.hx + (d.p.x - g.hx) * q, y: g.hy + (d.p.y - g.hy) * q };
    ctx.strokeStyle = "rgba(255,255,255,.55)"; ctx.lineWidth = 1.5; ctx.setLineDash([3, 5]); ctx.beginPath(); ctx.arc(g.hx, g.hy, g.pull1, Math.PI * 0.5, Math.PI); ctx.stroke(); ctx.setLineDash([]);
    line(ctx, g.hx, g.hy, p.x, p.y, "rgba(255,255,255,.85)", 1.6, [2, 4]);
    line(ctx, hand.x, hand.y, p.x, p.y, "#7a2638", g.small ? 1.8 : 2.8);
    return item(p.x, p.y, g.hx - p.x, g.hy - p.y);
  }
  const swing = Math.sin(s._clock * 2.1) * 0.16;
  const drop = 15 * g.u;
  const x = hand.x + Math.sin(swing) * drop, y = hand.y + Math.cos(swing) * drop;
  line(ctx, hand.x, hand.y, x, y, "#7a2638", g.small ? 1.6 : 2.4);
  const invite = s.phase === "ready" && !s._thrown && !mustGuess(s);
  item(x, y + (s.mission === "fruit" ? 6 * g.u : 0), 0, 0, invite || s._warm);
  if (invite && s.mission !== "fruit") { // shows how to pull, until the first throw
    const q = (s._clock * 0.5) % 1, m = ease(q * 1.3), a = rad(s.angle), l = g.pull1 * 0.62;
    const tx = g.hx - Math.cos(a) * l * m, ty = g.hy + 15 * g.u + Math.sin(a) * l * m;
    line(ctx, x, y, tx, ty, `rgba(255,255,255,${0.95 * (1 - q)})`, g.small ? 2 : 3, [1, 6]);
    ctx.globalAlpha = 1 - q ** 3; dot(ctx, tx, ty, g.small ? 6 : 9, "rgba(255,255,255,.92)"); ctx.strokeStyle = INDIGO; ctx.lineWidth = 1.5; ctx.stroke(); ctx.globalAlpha = 1;
  }
}

/** Velocity, its two parts, and the acceleration, at the ball as it is now. */
function vectors(ctx, s, g, track) {
  const p = trackAt(track, s.time);
  if (track.fall && s.time > track.ring.t) return;
  const x = g.X(p.x), y = g.Y(p.y), small = g.small, w = small ? 2.6 : 4;
  const top = Math.max(1, Math.hypot(track.p.speed, Math.sqrt(2 * track.p.gravity * Math.max(0, track.p.height))));
  const k = (small ? 46 : 92) / top;
  const vx = p.vx * k, vy = -p.vy * k;
  ctx.save(); ctx.setLineDash([3, 3]); ctx.strokeStyle = "rgba(31,42,99,.45)"; ctx.lineWidth = 1; ctx.strokeRect(x, y, vx, vy); ctx.restore();
  const down = small ? 25 : 42, gx = x - (small ? 7 : 12);
  g.taken.push({ x: x - 9, y: y - 9, w: 18, h: 18 }, { x: gx - 4, y, w: 8, h: down }); // the ball and the g arrow stay visible
  g.taken.push({ x: x - 3, y: Math.min(y, y + vy), w: 6, h: Math.abs(vy) }, { x: Math.min(x, x + vx), y: y - 3, w: Math.abs(vx), h: 6 });
  arrow(ctx, gx, y, 0, down, C_G, w * 0.9);
  if (Math.abs(vx) > 3) arrow(ctx, x, y, vx, 0, C_X, w);
  if (Math.abs(vy) > 3) arrow(ctx, x, y, 0, vy, C_Y, w);
  if (Math.abs(vy) > 3 && Math.abs(vx) > 3) arrow(ctx, x, y, vx, vy, C_V, w * 1.1);
  const up = vy > 0 ? -1 : 1;
  const flat = Math.abs(p.vy) < 0.05;
  if (Math.abs(vx) > 3) tag(ctx, g, flat ? `v = vₓ = ${fmt(p.vx, 1)}` : small ? "vₓ" : `vₓ = ${fmt(p.vx, 1)}`, [[x + vx + 5, y + up * 2, "left"], [x + vx / 2, y + up * (small ? 11 : 17)], [x + vx + 5, y + 16 * up, "left"], [x + vx + 5, y - 16 * up, "left"]], { color: C_X });
  if (Math.abs(vy) > 9) tag(ctx, g, small ? "vᵧ" : `vᵧ = ${fmt(p.vy, 1)}`, [[x - 6, y + vy - up * 2, "right"], [x, y + vy - up * (small ? 9 : 14)], [gx - 7, y + vy * 0.7, "right"], [x + 6, y + vy - up * 2, "left"]], { color: C_Y });
  if (!flat && Math.abs(vx) > 3) tag(ctx, g, "v", [[x + vx + 9, y + vy - up * 3, "left"], [x + vx * 0.8, y + vy - up * 13]], { color: C_V });
  tag(ctx, g, "g", [[gx - 6, y + down - 4, "right"], [gx, y + down + (small ? 8 : 12)], [gx - 6, y + 8, "right"]], { color: C_G });
}

function drawWall(ctx, g) { // a woven bamboo screen at the end of the lane
  const x = g.w - g.wall + (g.small ? 6 : 14), w = g.wall - (g.small ? 9 : 24), y = g.top + (g.small ? 14 : 24), h = g.gy + 3 - y;
  ctx.fillStyle = "rgba(40,60,20,.2)"; ctx.fillRect(x - 5, y + 5, 5, h - 5);
  const b = ctx.createLinearGradient(x, 0, x + w, 0); b.addColorStop(0, "#f2dfae"); b.addColorStop(1, "#d8bb77"); ctx.fillStyle = b; ctx.fillRect(x, y, w, h);
  ctx.save(); ctx.beginPath(); ctx.rect(x, y, w, h); ctx.clip(); ctx.strokeStyle = "rgba(142,104,46,.33)"; ctx.lineWidth = g.small ? 1.4 : 2.4;
  const n = g.small ? 6 : 10; for (let q = -h; q < w + h; q += n) { ctx.beginPath(); ctx.moveTo(x + q, y); ctx.lineTo(x + q + h, y + h); ctx.moveTo(x + q + h, y); ctx.lineTo(x + q, y + h); ctx.stroke(); }
  ctx.restore();
  ctx.strokeStyle = "#8a6430"; ctx.lineWidth = g.small ? 2 : 4; ctx.strokeRect(x, y, w, h);
  g.wallX = x + w / 2; g.wallTop = y;
  g.taken.push({ x: x - 4, y, w: w + 8, h }); // no label on the screen
}
/** Two shadows on one clock: straight down on the lane, straight across on the screen. */
function drawShadows(ctx, s, g, track, p) {
  const { small } = g, x = g.X(p.x), y = g.Y(p.y), wx = g.wallX;
  const until = s.phase === "landed" ? track.time : Math.min(s.time, track.time);
  const r = small ? 2.4 : 4.2;
  const list = ticksOf(track, until).map(t => trackAt(track, t));
  for (const q of list) {
    dot(ctx, g.X(q.x), g.gy + 1, r, C_X); ctx.strokeStyle = "#fff"; ctx.lineWidth = 1; ctx.stroke();
    if (g.Y(q.y) > g.wallTop) line(ctx, wx - (small ? 8 : 17), g.Y(q.y), wx + (small ? 8 : 17), g.Y(q.y), C_Y, small ? 1.8 : 3);
  }
  line(ctx, x, y, x, g.gy, "rgba(10,125,116,.75)", 1.4, [4, 4]);
  line(ctx, x, y, wx, y, "rgba(212,101,10,.75)", 1.4, [4, 4]);
  ctx.fillStyle = "rgba(24,40,40,.72)"; ctx.beginPath(); ctx.ellipse(x, g.gy + 1, small ? 8 : 14, small ? 3 : 4.6, 0, 0, TAU); ctx.fill();
  if (y > g.wallTop) { ctx.beginPath(); ctx.ellipse(wx, y, small ? 5 : 9, small ? 5 : 9, 0, 0, TAU); ctx.fill(); }
  // the wall says less on a narrow stage
  tag(ctx, g, small || s.drag || track.fall ? "bóng trên vách" : "Bóng trên vách: như ném thẳng đứng", [[g.w - 4, g.wallTop - (small ? 8 : 13), "right"]], { color: "#a34a05", size: small ? 9 : 12, must: true });
  if (s.phase !== "landed" || list.length < 4) return;
  const m = Math.floor(list.length / 2), a = g.X(list[m - 1].x), b = g.X(list[m].x), gap = list[m].x - list[m - 1].x;
  if (!s.drag && s.angle < 90) {
    const y2 = g.gy + (small ? 21 : 30);
    line(ctx, a, y2 - 4, a, y2 + 4, C_X, 1.6); line(ctx, b, y2 - 4, b, y2 + 4, C_X, 1.6); line(ctx, a, y2, b, y2, C_X, 1.6);
    tag(ctx, g, small ? `đều ${fmt(gap, 2)} m` : `Bóng trên đất: mỗi ${fmt(tickOf(track.time), 2)} s đi đều ${fmt(gap, 2)} m`, [[b + 6, y2, "left"], [a - 6, y2, "right"]], { color: C_X, size: small ? 9 : 12 });
  }
}

function drawCatch(ctx, s, g, track, p) {
  const f = fruitOf(s), m = meet(track.p, f), got = m.kind === "catch" && s.time >= m.t;
  const t = Math.min(s.time, m.t, m.over); // after a miss the bars stay where the two were nearest
  const q = at(track.f, t), fy = fruitHeight(s, t), drop = (s.gravity * t * t) / 2;
  const w = g.small ? 2.6 : 4.4;
  // both have lost ½gt²: one below the line of aim, the other below the branch
  const bx = g.X(q.x) - (g.small ? 3 : 6), fx = g.X(f.x) + (g.small ? 6 : 11);
  line(ctx, bx, g.Y(q.y + drop), bx, g.Y(q.y), C_G, w); line(ctx, fx, g.Y(f.y), fx, g.Y(fy), C_G, w);
  if (s.phase === "landed" && drop * g.S > (g.small ? 22 : 30)) {
    const text = `½gt² = ${fmt(drop, 1)} m`;
    tag(ctx, g, text, [[bx - 6, g.Y(q.y + drop * 0.5), "right"]], { color: C_G });
    tag(ctx, g, text, [[fx + 6, g.Y(f.y - drop * 0.5), "left"]], { color: C_G });
  }
  if (!got) fruit(ctx, g.X(f.x), Math.min(g.gy - 4, g.Y(fruitHeight(s, s.time))), g.small ? 5.5 : 9);
  if (m.kind === "catch" && s.phase === "landed") { ctx.save(); ctx.globalAlpha = 0.95; basket(ctx, g.X(q.x), g.Y(q.y), Math.max(CATCH * g.S, 8), 0, true); ctx.restore(); }
  else basket(ctx, g.X(p.x), Math.min(g.Y(p.y), g.gy - 6), Math.max(CATCH * g.S, 8), s.time >= track.time ? 0 : clamp(p.vx * 0.02, 0, 0.3), got);
  if (got && s.phase === "flying" && s.time - m.t < 0.5) for (let i = 0; i < 8; i++) { const a = (i / 8) * TAU, l = 14 + (s.time - m.t) * 60; dot(ctx, g.X(p.x) + Math.cos(a) * l, g.Y(p.y) + Math.sin(a) * l, 2.6, GOLD); }
}

/** What a finished throw leaves behind: how far, how high, and at the ring how near. */
function marksAfter(ctx, s, g, tracks, main) {
  const { X, Y, small } = g, y2 = g.gy + (small ? 21 : 31);
  if (hasRing(s)) {
    const o = main.ring;
    if (o.kind !== "short" && !main.fall) {
      const x = X(s.poleX), y = Y(o.y), cy = Y(s.ringY);
      if (o.kind !== "pass" && o.kind !== "rim") {
        const sx = x - (small ? 9 : 16);
        line(ctx, sx, cy, sx, y, "#c01740", small ? 2 : 3); for (const q of [cy, y]) line(ctx, sx - 4, q, sx + 4, q, "#c01740", small ? 2 : 3);
        tag(ctx, g, `${o.off < 0 ? "thấp" : "cao"} hơn ${fmt(Math.abs(o.off), 2)} m`, [[sx - 6, (cy + y) / 2, "right"], [x + 12, (cy + y) / 2, "left"]], { color: "#c01740" });
      } else if (s.mission === "ring") {
        const drop = (s.gravity * o.t * o.t) / 2;
        aimLine(ctx, s, g, x);
        const from = Math.max(g.top, Y(o.y + drop));
        const bx = x + (small ? 8 : 14), cut = from > Y(o.y + drop) + 1; // too tall for the stage: it goes on upwards
        line(ctx, bx, from + (cut ? 22 : 0), bx, y, C_G, small ? 2 : 3.4);
        if (cut) line(ctx, bx, from, bx, from + 18, C_G, small ? 2 : 3.4, [1, small ? 5 : 7]);
        tag(ctx, g, `rơi ½gt² = ${fmt(drop, 1)} m`, [[x + (small ? 13 : 22), Math.max(from + 14, (from + y) / 2), "left"], [x - (small ? 12 : 20), Math.max(from + 14, (from + y) / 2), "right"]], { color: C_G });
      }
    }
    if (o.off !== null && Math.abs(o.off) < 1.05) lens(ctx, s, g, main);
  }
  const texts = tracks.map((t, i) => ({ x: X(t.range), text: `${fmt(t.range, 1)} m`, color: colorOf(s, i) }));
  if (s.mission === "pair" && s.part === 0) texts.splice(0, 2, { x: X(main.range), text: `cả hai: ${fmt(main.range, 1)} m`, color: INDIGO });
  else if (texts.length === 1 && !small) texts[0].text = `L = ${texts[0].text}`;
  if (s.mission === "mass" && s.part === 0) texts.splice(0, 2, { x: X(main.range), text: `cả hai: ${fmt(main.range, 1)} m`, color: INDIGO });
  if (["top", "fruit"].includes(s.mission)) return;
  if (texts.length > 1) { // push close labels apart
    const need = small ? 42 : 70, [a, b] = texts[0].x <= texts[1].x ? texts : [texts[1], texts[0]];
    const miss = need - (b.x - a.x);
    if (miss > 0) { a.x -= miss / 2; b.x += miss / 2; }
    const over = b.x + need / 2 - (g.w - g.wall - 4); if (over > 0) { a.x -= over; b.x -= over; }
  }
  for (const t of texts) tag(ctx, g, t.text, [[t.x, y2]], { color: "#fff", bg: t.color });
  // highest point, in free play
  if (s.mission === "none" && s.angle > 0 && s.angle < 90 && !main.fall && main.f.apexTime > 0) {
    const p = at(main.f, main.f.apexTime);
    line(ctx, X(p.x), Y(p.y), X(p.x), g.gy, "rgba(212,101,10,.6)", 1.4, [4, 4]);
    tag(ctx, g, `H = ${fmt(main.maxHeight, 1)} m`, [[X(p.x), Y(p.y) - (small ? 12 : 20)], [X(p.x) + 6, Y(p.y / 2), "left"], [X(p.x) - 6, Y(p.y / 3), "right"]], { color: C_Y });
  }
}
/** Close-up of the ring, placed where the path and the pole leave room. */
function lens(ctx, s, g, track) {
  const o = track.ring, r = g.small ? 31 : 62, view = 1.15, k = r / view;
  const spots = [[g.w - r - 8, g.top + r + 2], [g.X(s.poleX) + r + 24, g.gy - r - 26], [g.X(s.poleX) - r - 16, g.gy - r - 26], [g.hx + r + 30, g.gy - r - 20], [g.hx + r + 6, g.top + r + 2], [g.X(s.poleX) + r + 24, g.top + r + 2]].filter(([x]) => x > g.hx + r && x < g.w - r - 4);
  const pts = pathOf(track, track.time, 60).map(([x, y]) => [g.X(x), g.Y(y)]);
  const cost = ([x, y]) => pts.filter(p => Math.hypot(p[0] - x, p[1] - y) < r + 7).length * 2 + g.taken.filter(t => x + r > t.x && x - r < t.x + t.w && y + r + 14 > t.y && y - r < t.y + t.h).length * 7 + (Math.abs(x - g.X(s.poleX)) < r + 4 ? 4 : 0);
  const [cx, cy] = spots.sort((a, b) => cost(a) - cost(b))[0] ?? [g.w - r - 8, g.top + r];
  g.taken.push({ x: cx - r - 3, y: cy - r - 3, w: 2 * r + 6, h: 2 * r + 6 });
  ctx.save(); ctx.shadowColor = "rgba(20,26,66,.45)"; ctx.shadowBlur = 10; dot(ctx, cx, cy, r, "#eaf5ee"); ctx.restore();
  ctx.save(); ctx.beginPath(); ctx.arc(cx, cy, r, 0, TAU); ctx.clip();
  const band = o.kind === "pass" ? "rgba(18,160,111,.2)" : "rgba(211,38,79,.16)";
  ctx.fillStyle = band; ctx.fillRect(cx - r, cy - TOL * k, 2 * r, 2 * TOL * k);
  for (const q of [-1, 1]) line(ctx, cx - r, cy + q * TOL * k, cx + r, cy + q * TOL * k, "rgba(31,42,99,.5)", 1, [3, 3]);
  ringHalf(ctx, s, g, -1, { x: cx, y: cy, torn: o.kind === "pass" }, k);
  const seen = [];
  for (let i = -20; i <= 20; i++) { const t = o.t + i * 0.012; if (t < 0 || t > (track.fall ? o.t : track.f.time)) continue; const p = at(track.f, t); seen.push([cx + (p.x - s.poleX) * k, cy - (p.y - s.ringY) * k]); }
  ctx.beginPath(); seen.forEach(([x, y], i) => ctx[i ? "lineTo" : "moveTo"](x, y)); ctx.strokeStyle = RED; ctx.lineWidth = g.small ? 1.6 : 2.6; ctx.setLineDash([5, 4]); ctx.stroke(); ctx.setLineDash([]);
  dot(ctx, cx, cy - o.off * k, Math.max(2.6, BALL_R * k), RED); ctx.strokeStyle = "#fff"; ctx.lineWidth = 1.2; ctx.stroke();
  ringHalf(ctx, s, g, 1, { x: cx, y: cy, torn: true }, k);
  ctx.restore();
  ctx.strokeStyle = GOLD; ctx.lineWidth = g.small ? 2 : 3.4; ctx.beginPath(); ctx.arc(cx, cy, r, 0, TAU); ctx.stroke();
  tag(ctx, g, `lệch tâm ${fmt(Math.abs(o.off) * 100, 0)} cm`, [[cx, cy + r + (g.small ? 7 : 11)], [cx, cy - r - 8]], { color: o.kind === "pass" ? JADE : "#c01740", size: g.small ? 9 : 12, must: true });
}

/** Range against angle: the hump shows itself, one dot per throw. */
function drawChart(ctx, s, g) {
  const w = g.small ? 108 : 214, h = g.small ? 62 : 128, x = g.w - w - (g.small ? 7 : 18), y = g.top;
  g.taken.push({ x, y, w, h });
  ctx.save(); ctx.shadowColor = "rgba(20,26,66,.25)"; ctx.shadowBlur = 8; ctx.fillStyle = "rgba(255,250,236,.95)"; pillPath(ctx, x, y, w, h, 8); ctx.fill(); ctx.restore();
  const l = x + (g.small ? 13 : 30), b = y + h - (g.small ? 13 : 24), r = x + w - (g.small ? 8 : 16), t = y + (g.small ? 14 : 28);
  write(ctx, g.small ? "L theo góc" : "Tầm xa L theo góc ném", x + (g.small ? 7 : 12), y + (g.small ? 7 : 14), { size: g.small ? 8.5 : 12, weight: 700 });
  line(ctx, l, t, l, b, INDIGO, 1.4); line(ctx, l, b, r, b, INDIGO, 1.4);
  const max = farthest(s).range * 1.04, px = a => l + ((r - l) * a) / 90, py = v => b - ((b - t) * v) / max;
  for (const a of [0, 45, 90]) { line(ctx, px(a), b, px(a), b + 3, INDIGO, 1); write(ctx, `${a}°`, px(a), b + (g.small ? 7 : 12), { size: g.small ? 8 : 11, align: "center" }); }
  line(ctx, l, py(flagOf(s)), r, py(flagOf(s)), "#e5304f", 1.2, [3, 3]);
  if (!g.small) write(ctx, "L", l - 7, t + 2, { size: 11, align: "right" });
  if (s.finished || (s.ok && !s.part)) { ctx.strokeStyle = "rgba(38,71,200,.5)"; ctx.lineWidth = 1.6; ctx.beginPath(); for (let a = 0; a <= 90; a += 2) ctx[a ? "lineTo" : "moveTo"](px(a), py(ideal({ ...s, angle: a }).range)); ctx.stroke(); }
  s._log.filter(q => q.part === s.part).forEach((q, i, all) => { const last = i === all.length - 1 && s.phase === "landed"; dot(ctx, px(q.angle), py(q.L), last ? (g.small ? 3.4 : 5.5) : g.small ? 2.2 : 3.6, last ? RED : "#e58aa0"); if (last) { ctx.strokeStyle = "#fff"; ctx.lineWidth = 1.2; ctx.stroke(); } });
}

function tearing(ctx, s, g) { // bits of the ring's paper
  const t = s._clock - s._torn;
  if (t > 1.4) return;
  for (let i = 0; i < 22; i++) {
    const a = rnd(i, 1) * TAU, v = 30 + rnd(i, 2) * 80, z = g.small ? 0.6 : 1;
    ctx.save(); ctx.globalAlpha = 1 - t / 1.4; ctx.translate(g.X(s.poleX) + (Math.cos(a) * v + 34) * t * z, g.Y(s.ringY) + (Math.sin(a) * v * t + 70 * t * t) * z); ctx.rotate(t * 9 + i);
    ctx.fillStyle = i % 2 ? "#ff7a50" : "#ffce54"; ctx.fillRect(-3 * z, -2 * z, 6 * z, 4 * z); ctx.restore();
  }
}
function party(ctx, s, g) {
  const t = s._clock - s._party;
  if (t > 3) return;
  for (let i = 0; i < 34; i++) {
    const x = rnd(i, 1) * g.w + Math.sin(t * 3 + i) * 12, y = g.banner - 20 + (t * (0.4 + rnd(i, 2) * 0.4) - rnd(i, 3) * 0.25) * (g.h - g.banner), z = g.small ? 0.65 : 1;
    if (y < g.banner) continue;
    ctx.save(); ctx.globalAlpha = clamp(3 - t, 0, 1); ctx.strokeStyle = RIBBON.five[i % 4]; ctx.lineWidth = 3 * z; ctx.lineCap = "round"; ctx.beginPath();
    for (let q = 0; q <= 5; q++) ctx[q ? "lineTo" : "moveTo"](x + Math.sin(t * 7 + q * 1.1 + i) * 4 * z, y + q * 4.4 * z);
    ctx.stroke(); ctx.restore();
  }
}

function drawBanner(ctx, s, g) {
  const { small } = g, x = small ? 8 : 20, strip = small ? 8 : 14;
  const all = buttons(s, g);
  const badges = all.filter(b => b.kind === "badge");
  const title = s.mission === "none" ? "Hội ném còn: chơi tự do" : MISSIONS[s.mission];
  block(ctx, title, x, small ? 5 : 14, badges[0].x - badges[0].r - x - 6, small ? 16 : 22, { size: small ? 11 : 15, weight: 700, color: GOLD, middle: true });
  const [head, body] = say(s);
  const y0 = small ? 23 : 43, room = g.banner - strip - y0 - (small ? 2 : 5);
  const used = block(ctx, head, x, y0, g.w - 2 * x, body ? room * 0.52 : room, { size: small ? 13 : 21, min: small ? 10 : 15, weight: 750, color: "#fff" });
  if (body) block(ctx, body, x, y0 + used + (small ? 0 : 2), g.w - 2 * x, room - used - (small ? 0 : 2), { size: small ? 10.5 : 14.5, min: small ? 7.5 : 10, weight: 500, color: "#dfe6ff", gap: 1.2 });
  for (const b of badges) {
    const on = b.mission === s.mission, done = s._won[b.mission];
    ctx.strokeStyle = RIBBON.five[b.n % 4]; ctx.lineWidth = 2; if (!small) for (const q of [-0.35, 0, 0.35]) { ctx.beginPath(); ctx.moveTo(b.x + q * b.r, b.y + b.r * 0.8); ctx.lineTo(b.x + q * b.r * 1.6, b.y + b.r * 1.42); ctx.stroke(); }
    dot(ctx, b.x, b.y, b.r, on ? GOLD : done ? "#12876b" : "#3b4a99");
    ctx.strokeStyle = on ? "#fff" : done ? "#8fe0c3" : s._hover === b ? "#fff" : "#8d9be0"; ctx.lineWidth = small ? 1.2 : 1.8; ctx.stroke();
    if (b.mission === "none") { ctx.fillStyle = on ? INDIGO : "#fff"; ctx.beginPath(); for (let i = 0; i < 10; i++) { const a = -Math.PI / 2 + (i * Math.PI) / 5, r = b.r * (i % 2 ? 0.26 : 0.6); ctx[i ? "lineTo" : "moveTo"](b.x + Math.cos(a) * r, b.y + Math.sin(a) * r); } ctx.fill(); }
    else write(ctx, done && !on ? "✓" : String(b.n), b.x, b.y + 0.5, { size: small ? 10.5 : 15, weight: 800, color: on ? INDIGO : "#fff", align: "center" });
  }
  const nag = s._nag != null && s._clock - s._nag < 1.2 ? Math.abs(Math.sin((s._clock - s._nag) * 9)) : 0;
  for (const b of all.filter(b => ["guess", "toggle", "chip"].includes(b.kind) || b.kind === "pill")) {
    const lift = (b.kind === "guess" ? nag * 4 : 0) + (s._hover && s._hover.x === b.x && s._hover.y === b.y ? 1.5 : 0);
    const y = b.y - lift, hot = b.hot || (b.kind === "toggle" && b.on);
    ctx.save();
    if (b.kind !== "chip") { ctx.shadowColor = "rgba(20,26,66,.35)"; ctx.shadowBlur = small ? 4 : 8; ctx.shadowOffsetY = 2 + lift; }
    pillPath(ctx, b.x, y, b.w, b.h, b.kind === "chip" ? 7 : b.h / 2);
    ctx.fillStyle = b.off ? "#aab3cf" : b.hot ? RED : b.kind === "toggle" && b.on ? "#0c8a69" : b.kind === "chip" ? (b.done ? "rgba(12,138,105,.94)" : "rgba(255,252,242,.86)") : CREAM; ctx.fill(); ctx.restore();
    if (b.kind === "guess") { ctx.strokeStyle = GOLD; ctx.lineWidth = small ? 1.6 : 2.4; ctx.stroke(); }
    if (b.kind === "chip" && b.now) { ctx.strokeStyle = GOLD; ctx.lineWidth = 2; ctx.stroke(); }
    const color = b.off || hot || b.done ? "#fff" : INDIGO;
    block(ctx, b.kind === "chip" ? `${b.done ? "✓" : "○"} ${b.text}` : b.text, b.x + b.w / 2, y, b.w - (small ? 8 : 18), b.h, { size: small ? 10.5 : b.id === "throw" ? 18 : 14.5, min: 7.5, weight: 700, color, align: "center", gap: 1.08, middle: true });
  }
  g.cells = all.cells;
}
function drawBar(ctx, s, g) {
  const c = g.cells, { small } = g;
  const one = (n, d = 1) => fmt(n, d);
  const cells = s.phase === "ready"
    ? [["α", locked(s, "angle") ? "30° và 60°" : `${s.angle}°`], ["v₀", `${one(s.speed)} m/s`], ["h", `${one(s.height)} m`], ["v₀ₓ", locked(s, "angle") ? "?" : one(s.vx)], ["v₀ᵧ", locked(s, "angle") ? "?" : one(s.vy)]]
    : [["t", `${one(s.time, 2)} s`], ["vₓ", one(s.vx)], ["vᵧ", one(s.vy)], ["x", `${one(s.x)} m`], ["y", `${one(s.y)} m`]];
  const n = clamp(Math.floor(c.w / (small ? 38 : 82)), 2, cells.length), w = c.w / n;
  ctx.fillStyle = "rgba(255,252,242,.93)"; pillPath(ctx, c.x, c.y, c.w, c.h, small ? 7 : 12); ctx.fill();
  const tint = { "vₓ": C_X, "v₀ₓ": C_X, "vᵧ": C_Y, "v₀ᵧ": C_Y, "v₀": C_V };
  cells.slice(0, n).forEach(([name, value], i) => {
    const x = c.x + (i + 0.5) * w;
    if (i) line(ctx, c.x + i * w, c.y + 5, c.x + i * w, c.y + c.h - 5, "rgba(31,42,99,.16)", 1);
    write(ctx, name, x, c.y + c.h * 0.27, { size: small ? 8.5 : 12, weight: 600, color: tint[name] ?? "#5b6796", align: "center" });
    block(ctx, value, x, c.y + c.h * 0.44, w - 4, c.h * 0.5, { size: small ? 10.5 : 16, min: 7, weight: 750, color: tint[name] ?? INDIGO, align: "center", middle: true });
  });
  ctx.fillStyle = "rgba(24,33,83,.9)"; ctx.fillRect(0, g.h - g.foot, g.w, g.foot);
  const air = s.drag ? "có lực cản không khí" : "bỏ qua lực cản không khí";
  const note = small ? `g = ${fmt(s.gravity)} m/s², ${air}. Người, còn vẽ to hơn thật.` : `Lấy g = ${fmt(s.gravity)} m/s², ${air}. Vận tốc tính bằng m/s. ${hasRing(s) ? "Vòng rộng 1 m; bỏ qua va vào thân cột. " : s.mission === "fruit" ? "Miệng giỏ rộng 0,7 m. " : ""}Người và quả còn vẽ to hơn tỉ lệ; mũi tên g có độ dài quy ước.`;
  block(ctx, note, g.w / 2, g.h - g.foot, g.w - 12, g.foot, { size: small ? 9 : 11.5, min: 7, weight: 500, color: "#e6ebff", align: "center", middle: true });
}

// ---------- time ----------
/** How fast the clock runs against real time. Ball, shadows, fruit and numbers all read the same clock. */
function paceOf(s) {
  const T = lastTime(s);
  if (T > 6) return T / 5; // on the Moon a throw lasts a quarter of a minute
  let p = s.slow ? 0.5 : 1;
  const o = hasRing(s) ? tracksOf(s)[0].ring : null;
  if (o && o.off !== null && Math.abs(o.off) < 1.6 && Math.abs(s.time - o.t) < 0.09) p = Math.min(p, 0.22);
  return p;
}
function stepAll(s, dt, api) {
  wake(s);
  s._clock += dt;
  if (s.phase !== "flying") return;
  const before = s.time;
  const landed = advance(s, dt * paceOf(s));
  const o = tracksOf(s)[0].ring;
  if (o && o.off !== null && before < o.t && s.time >= o.t) {
    if (o.kind === "pass") s._torn = s._clock;
    if (o.kind === "rim") s._clang = s._clock;
  }
  if (landed) settle(s, api);
}

// ---------- panel pieces the kit has no control for ----------
function guessPicker(box, api) {
  const title = document.createElement("span"); title.className = "row-head";
  const list = document.createElement("div"); list.style.cssText = "display:grid;gap:6px;margin-top:6px";
  box.append(title, list);
  let key = "";
  return () => {
    const s = api.state, q = question(s);
    box.hidden = !q;
    if (!q) return;
    title.textContent = `Em đoán: ${q.text}`;
    const now = `${s.mission}${s.part}`;
    if (now !== key) {
      key = now;
      list.replaceChildren(...q.options.map(([value, text]) => { const b = document.createElement("button"); b.type = "button"; b.textContent = text; b.dataset.value = value; b.addEventListener("click", () => choose(api.state, api, value)); return b; }));
    }
    for (const b of list.children) { const on = b.dataset.value === s.guess; b.setAttribute("aria-pressed", on); b.style.cssText = on ? "background:#1f2a63;color:#fff;border-color:#1f2a63" : ""; b.disabled = s.ok || s.phase === "flying" || (s.guess !== "none" && !on); }
  };
}
/** The same thing as dragging the ball along its path. */
function timeSlider(box, api) {
  box.innerHTML = '<label class="row slider"><span class="row-head"><span>Xem lại đường bay</span><output></output></span><input type="range" min="0" max="1" step="0.01"></label>';
  const input = box.querySelector("input"), out = box.querySelector("output");
  const show = () => { const s = api.state; out.textContent = s.phase === "landed" ? `t = ${fmt(s.time, 2)} s` : "ném trước đã"; input.style.setProperty("--fill", `${(input.value / (input.max || 1)) * 100}%`); };
  input.addEventListener("input", () => { look(api.state, Number(input.value)); show(); api.redraw(); });
  input.addEventListener("change", () => { if (api.state.phase === "landed") setDown(api.state, api); });
  return () => {
    const s = api.state;
    input.disabled = s.phase !== "landed";
    input.max = s.phase === "landed" ? Math.ceil(lastTime(s) * 100) / 100 : 1;
    input.value = s.phase === "landed" ? s.time : 0;
    show();
  };
}
function formulas(box) {
  const p = document.createElement("p"); p.className = "hint"; p.style.margin = "0";
  p.innerHTML = "x = v₀·cosα·t<br>y = h + v₀·sinα·t − ½·g·t²<br>H = h + v₀²·sin²α/(2g)<br>Chỉ khi h = 0: L = v₀²·sin2α/g, T = 2v₀·sinα/g";
  box.append(p);
}
const after = (s, text) => (s.phase === "landed" ? text(tracksOf(s)[s.mission === "pair" ? 1 : 0]) : "?");
const free = s => s.mission === "none";
const reaim = s => { hold(s); aim(s, s.speed, s.angle); rearm(s); };

mount({
  slug: "nem-xien",
  version: "1.0.0",
  title: "Chuyển động ném xiên",
  hint: "Hội ném còn bên sông. Kéo quả còn ra sau, chọn hướng rồi thả tay. Đoán trước, ném thử, rồi kéo quả còn dọc đường bay để xem lại từng lúc.",
  initialState,
  sanitize,
  transport: false,
  step: stepAll,
  pointer,
  controls: [
    { type: "select", key: "mission", label: "Việc đang làm", options: Object.entries(MISSIONS).map(([value, label]) => ({ value, label })), onChange: s => open(s, s.mission) },
    { type: "custom", render: guessPicker },
    { type: "slider", key: "speed", label: "Vận tốc ban đầu v₀", ...RANGE.speed, unit: "m/s", digits: 1, onChange: reaim, disabled: s => locked(s, "speed"), format: (v, s) => `${fmt(v, 1)} m/s${locked(s, "speed") ? " (cố định)" : ""}` },
    { type: "slider", key: "angle", label: "Góc ném α", ...RANGE.angle, unit: "°", onChange: reaim, disabled: s => locked(s, "angle"), format: (v, s) => (locked(s, "angle") ? "30° và 60°" : `${v}°`) },
    { type: "button", label: "Ném", primary: true, action: throwNow, disabled: s => s.phase === "flying" },
    { type: "button", label: "Sang phần hai", action: onward, visible: canGoOn },
    { type: "button", label: "Đổi thử thách (cột, quả hay góc khác)", action: other, visible: s => hasOther(s) && s.ok },
    { type: "custom", render: timeSlider },
    { type: "heading", label: "Tùy chỉnh cú ném" },
    { type: "slider", key: "height", label: "Tay cao hơn mặt bãi h", ...RANGE.height, unit: "m", digits: 1, onChange: reaim, visible: free },
    { type: "slider", key: "poleX", label: "Cột cách chỗ ném", ...RANGE.poleX, unit: "m", digits: 1, onChange: s => { hold(s); s._trails = []; }, visible: free },
    { type: "slider", key: "ringY", label: "Vòng cao", ...RANGE.ringY, unit: "m", digits: 1, onChange: s => { hold(s); s._trails = []; }, visible: free },
    { type: "select", key: "mass", label: "Ruột quả còn", options: [{ value: 0.3, label: "Hạt thóc: 0,3 kg" }, { value: 0.15, label: "Hạt bông: 0,15 kg" }, { value: 0.6, label: "Cát: 0,6 kg" }], onChange: s => hold(s), visible: free },
    { type: "select", key: "partner", label: "Ném kèm quả thứ hai", options: [{ value: "none", label: "Không" }, { value: "complement", label: "Góc phụ 90° − α" }, { value: "heavy", label: "Cùng góc, nặng gấp đôi" }], onChange: s => hold(s), visible: free },
    { type: "select", key: "gravity", label: "Nơi ném", options: [{ value: 9.81, label: "Trái Đất (g = 9,81 m/s²)" }, { value: 1.62, label: "Mặt Trăng (g = 1,62 m/s²)" }, { value: 3.71, label: "Sao Hỏa (g = 3,71 m/s²)" }, { value: 24.79, label: "Sao Mộc (g = 24,79 m/s²)" }], onChange: s => { hold(s); s._trails = []; if (s.gravity !== G) s.drag = false; }, visible: free },
    { type: "checkbox", key: "drag", label: "Có lực cản không khí (Trái Đất)", onChange: s => hold(s), visible: s => free(s) && s.gravity === G },
    { type: "select", key: "ribbon", label: "Màu tua còn", options: [{ value: "five", label: "Ngũ sắc" }, { value: "warm", label: "Đỏ, cam, vàng" }, { value: "cool", label: "Lam, tím, ngọc" }] },
    { type: "checkbox", key: "showVectors", label: "Hiện mũi tên vận tốc và g" },
    { type: "checkbox", key: "shadows", label: "Hiện hai cái bóng (theo Ox, Oy)" },
    { type: "checkbox", key: "slow", label: "Quay chậm một nửa" },
    { type: "custom", render: formulas },
  ],
  readouts: [
    { label: "Tầm xa L", value: s => after(s, t => `${fmt(t.range)} m`) },
    { label: "Thời gian bay T", value: s => after(s, t => `${fmt(t.time)} s`) },
    { label: "Độ cao cực đại H", value: s => after(s, t => `${fmt(t.maxHeight)} m`) },
    { label: "vₓ và vᵧ lúc này", value: s => (locked(s, "angle") && s.phase === "ready" ? "?" : `${fmt(s.vx, 1)} và ${fmt(s.vy, 1)} m/s`) },
  ],
  draw,
});
