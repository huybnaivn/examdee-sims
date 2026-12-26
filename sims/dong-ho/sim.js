import { mount, clamp } from "../../kit/v1/kit.js";
import {
  DAY, LEVELS, FRIENDS, LOOKS, ACTS, MISSIONS, GAMES, PERIODS,
  initialState, sanitize, now, setTime, split, at, minuteAngle, hourAngle, words, spoken, digital, duration, between, sweep, explainSpan,
  dragMinute, dragHour, holdAfter, shortest, settle, life, stops, actAt, sayDay, sayReading, saySpan,
  readQuestion, spanQuestion, tasks, finished, bitOf, begin, advance, solvedByClock, countFrom,
} from "./model.js";

const FONT = 'system-ui, -apple-system, "Segoe UI", Roboto, sans-serif';
const BLUE = "#1d5fd6"; // the short hand, and "giờ" wherever it is written
const RED = "#d92f45"; // the long hand, and "phút"
const GREEN = "#15845a";
const INK = "#2a2f52";
const SOFT = "#6a6f92";
const TAU = Math.PI * 2;
const rad = deg => ((deg - 90) * Math.PI) / 180; // clock degrees → canvas angle
const easeOut = t => 1 - (1 - t) ** 3;
const easeIO = t => (t < 0.5 ? 4 * t ** 3 : 1 - (2 - 2 * t) ** 3 / 2);
const rnd = (a, b) => { const v = Math.sin(a * 12.9898 + b * 78.233) * 43758.5453; return v - Math.floor(v); };
const mod = (v, n) => ((v % n) + n) % n;

// ---------- small drawing helpers ----------
const rr = (ctx, x, y, w, h, r) => { ctx.beginPath(); ctx.roundRect(x, y, w, h, r); };
const box = (ctx, color, x, y, w, h, r = 0) => { ctx.fillStyle = color; rr(ctx, x, y, w, h, r); ctx.fill(); };
const oval = (ctx, color, x, y, a, b = a, rot = 0) => { ctx.fillStyle = color; ctx.beginPath(); ctx.ellipse(x, y, a, b, rot, 0, TAU); ctx.fill(); };
const poly = (ctx, color, ...p) => { ctx.fillStyle = color; ctx.beginPath(); for (let i = 0; i < p.length; i += 2) ctx.lineTo(p[i], p[i + 1]); ctx.closePath(); ctx.fill(); };
/** A round-ended line; six numbers make a curve. */
const stroke = (ctx, color, width, ...p) => {
  ctx.strokeStyle = color; ctx.lineWidth = width; ctx.lineCap = "round"; ctx.lineJoin = "round";
  ctx.beginPath(); ctx.moveTo(p[0], p[1]);
  if (p.length === 6) ctx.quadraticCurveTo(...p.slice(2)); else for (let i = 2; i < p.length; i += 2) ctx.lineTo(p[i], p[i + 1]);
  ctx.stroke();
};
const arc = (ctx, color, width, x, y, r, a, b) => { ctx.strokeStyle = color; ctx.lineWidth = width; ctx.lineCap = "round"; ctx.beginPath(); ctx.arc(x, y, r, a, b); ctx.stroke(); };
const fade = (ctx, y0, y1, a, b) => { const g = ctx.createLinearGradient(0, y0, 0, y1); g.addColorStop(0, a); g.addColorStop(1, b); return g; };
const rgb = hex => [1, 3, 5].map(i => parseInt(hex.slice(i, i + 2), 16));
const mix = (a, b, k) => { const [p, q] = [rgb(a), rgb(b)]; return `#${p.map((v, i) => Math.round(v + (q[i] - v) * k).toString(16).padStart(2, "0")).join("")}`; };
function star(ctx, color, x, y, r, inner = 0.45, points = 5) {
  ctx.fillStyle = color; ctx.beginPath();
  for (let i = 0; i < points * 2; i++) { const a = -Math.PI / 2 + (i * Math.PI) / points, q = i % 2 ? r * inner : r; ctx.lineTo(x + q * Math.cos(a), y + q * Math.sin(a)); }
  ctx.closePath(); ctx.fill();
}

// ---------- text: "7 giờ" is always blue like the short hand, "15 phút" always red like the long one ----------
const setFont = (ctx, size, weight) => { ctx.font = `${weight} ${size}px ${FONT}`; };
const layouts = new Map();
function layout(ctx, text, size, maxW, weight) {
  const key = `${text}|${size}|${maxW}|${weight}`;
  if (layouts.has(key)) return layouts.get(key);
  if (layouts.size > 500) layouts.clear();
  setFont(ctx, size, weight);
  const space = ctx.measureText(" ").width;
  const lines = [{ parts: [], w: 0 }];
  for (const [i, block] of text.split("\n").entries()) {
    if (i) lines.push({ parts: [], w: 0 });
    let word = [];
    const put = () => {
      if (!word.length) return;
      let line = lines.at(-1);
      const w = word.reduce((a, p) => a + p.w, 0);
      if (line.parts.length && line.w + space + w > maxW) lines.push((line = { parts: [], w: 0 }));
      if (line.parts.length) line.w += space;
      for (const p of word) { line.parts.push({ ...p, x: line.w }); line.w += p.w; }
      word = [];
    };
    for (const m of block.matchAll(/(\s*)(?:(\d+ giờ)|((?:kém )?\d+ phút|rưỡi)|(\d+|[^\s\d]+))/g)) {
      if (m[1]) put();
      const t = m[2] ?? m[3] ?? m[4];
      word.push({ text: t, w: ctx.measureText(t).width, tone: m[2] ? 1 : m[3] ? 2 : 0 });
    }
    put();
  }
  const out = { lines, w: Math.max(...lines.map(l => l.w)) };
  layouts.set(key, out);
  return out;
}

/** Draw text around the height y, shrinking until it fits maxW and maxLines. */
function rich(ctx, text, x, y, { size = 15, min = 9, maxW = 1e4, maxLines = 1, lineH = 1.28, align = "center", weight = 700, color = INK, tones = [color, BLUE, RED] } = {}) {
  let set = layout(ctx, text, size, maxW, weight);
  while ((set.lines.length > maxLines || set.w > maxW) && size > min) set = layout(ctx, text, (size -= 0.5), maxW, weight);
  setFont(ctx, size, weight);
  ctx.textAlign = "left"; ctx.textBaseline = "middle";
  const step = size * lineH;
  let ly = y - ((set.lines.length - 1) * step) / 2;
  for (const line of set.lines) {
    const lx = align === "center" ? x - line.w / 2 : align === "right" ? x - line.w : x;
    for (const p of line.parts) { ctx.fillStyle = tones[p.tone]; ctx.fillText(p.text, lx + p.x, ly); }
    ly += step;
  }
}

// ---------- layout of the stage ----------
function geo({ w, h }) {
  const small = w < 620 || h < 480;
  const pad = small ? 5 : 14;
  const gap = small ? 4 : 8;
  const rib = { x: pad, w: w - pad * 2, h: small ? 45 : 86 };
  rib.y = h - rib.h - (small ? 3 : 8);
  const band = { x: pad, w: w - pad * 2, h: small ? 36 : 50 };
  band.y = rib.y - band.h - gap;
  const ground = band.y - gap;
  const baseH = small ? 38 : 70;
  const top = small ? 14 : 44; // the comb or the ears
  const tab = { y: small ? 4 : 12, h: small ? 32 : 60 };
  const cardY = tab.y + tab.h + (small ? 5 : 10);
  const free = ground - baseH - top + (small ? 3 : 5); // height for the clock
  // Side by side; on a tall narrow stage the clock takes the whole width and the house stands behind it.
  const tall = h > w * 1.45;
  const colW = tall ? (w - pad * 3) / 2 : small ? clamp(w * 0.31, 104, 190) : clamp(w * 0.385, 230, 350);
  const R = Math.max(46, tall ? Math.min(w / 2 - pad, (free - (small ? 235 : 390)) / 2) : Math.min((w - colW - pad * 2 - (small ? 3 : 20)) / 2, free / 2));
  const cx = tall ? w / 2 : (pad + colW + w) / 2 + (small ? 1 : 2);
  const base = { x: cx - R * 0.99, y: ground - baseH, w: R * 1.98, h: baseH };
  const cy = base.y - R + (small ? 3 : 5);
  const house = tall ? { x: pad * 2 + colW * 1.5, y: cy - R - top } : { x: pad + colW / 2, y: ground };
  return { w, h, small, tall, pad, gap, rib, band, ground, colW, cx, cy, R, F: R * 0.81, base, tab, house, card: { x: pad, y: cardY, w: colW } };
}

const polar = (g, deg, r) => ({ x: g.cx + r * Math.cos(rad(deg)), y: g.cy + r * Math.sin(rad(deg)) });
const TIP = { hour: 0.56, minute: 0.95 }; // hand lengths and grips, in face radii
const GRIP = { hour: 0.3, minute: 0.555 };
const gripR = g => Math.max(11.5, g.F * 0.115);

let cached = { key: "" };
/** The task at hand; making up a question is not for every frame. */
function quest(s) {
  const key = `${s.mission}|${s.level}|${s.round}|${s.step}`;
  if (cached.key !== key) {
    const none = s.mission === "free" || finished(s);
    cached = { key, q: none ? null : s.mission === "day" ? stops(s.level)[s.step] : s.mission === "read" ? readQuestion(s.level, s.round, s.step) : spanQuestion(s.level, s.step) };
  }
  return cached.q;
}
const nameOf = s => FRIENDS[s.friend] ?? FRIENDS.na;
const shown = s => mod(s._t, DAY); // the time the picture is at while the hands are still moving
const cap = t => t[0].toUpperCase() + t.slice(1);

/** The reading is a secret: while turning towards a task, and until the question is answered. */
const secret = s => (s.mission === "read" && !!quest(s) && !s.ok) || (s.mission === "day" && !!quest(s) && !!s._drag?.moved);
/** The hands do not turn while the clock itself is the question, or once a duration is found. */
const locked = s => !!quest(s) && (s.mission === "read" || s.ok);

// ---------- what the learner does ----------
// A state that arrives from the host shows its end position at once and reports nothing.
function wake(s) {
  if (s._on) return;
  s._on = true;
  s._clock = 0;
  s._t = now(s);
  s._drift = 0;
  s._judged = now(s); // the time already dealt with
  s._got = {}; // goals already told to the host
  s._tries = 0;
  s._act = actAt(s.level, now(s));
  s._pop = 1;
}

function travel(s) {
  const d = shortest(Math.round(shown(s)) % DAY, now(s));
  s._trip = { from: s._t, d: d + Math.round(shown(s)) - shown(s), t: 0, dur: clamp(0.5 + Math.abs(d) / 420, 0.5, 2) };
  s._judged = now(s);
}

const tell = (s, text, tone = "plain") => { s._msg = { text, tone, t: 0 }; };

function start(s, api, mission, level = s.level) {
  wake(s);
  begin(s, mission, level);
  fresh(s);
  s._msg = null;
  api.sync();
  api.emit("mission-started", { mission: GAMES.indexOf(s.mission) + 1, level: s.level }, "action");
}

/** Everything that belongs to one task only. */
function fresh(s) {
  s._tries = 0;
  s._ghost = null;
  s._moved = false;
  s._drag = null;
  s._cardAt = s._clock;
  travel(s);
}

const firstTime = (s, key) => {
  const id = `${key}-${s.mission}-${s.level}-${s.step}`;
  if (s._got[id] || s.done & bitOf(s.mission, s.level)) return false;
  return (s._got[id] = true);
};

function finish(s, api) {
  const bit = bitOf(s.mission, s.level);
  s._party = { t: 0, big: true };
  if (s.done & bit) return;
  s.done |= bit;
  api.emit("mission-done", { mission: GAMES.indexOf(s.mission) + 1, level: s.level }, "goal");
}

/** The learner has finished turning the clock, by hand or from the panel: report it and judge it. */
function turned(s, api) {
  if (now(s) === s._judged) return;
  s._judged = now(s);
  s._moved = true;
  s._used = true;
  const q = quest(s);
  const from = countFrom(s);
  const data = { hours: s.hour, minutes: s.minute };
  if (from != null) data.elapsedMinutes = between(from, now(s));
  api.emit("time-set", data, "result");
  if (!q) { s._msg = null; return api.sync(); }
  const right = solvedByClock(s);
  if (s.mission === "day") {
    tell(s, sayDay(now(s), q, nameOf(s)), right ? "good" : "hint");
    if (right) {
      if (firstTime(s, "stop")) api.emit("target-reached", { hours: s.hour, minutes: s.minute, step: s.step + 1, level: s.level }, "goal");
      s._party = { t: 0, big: false };
      s._ring = 1;
      if (s.step === tasks("day", s.level) - 1) finish(s, api); // before the step moves on: a goal belongs to its mission
      advance(s);
      s._cardAt = s._clock;
    }
  } else if (right) {
    s.ok = true;
    const guess = q.options[s.guess];
    api.emit("span-measured", { minutes: q.d, guess: guess ?? -1, correct: guess === q.d ? 1 : 0 }, "result");
    if (guess === q.d && firstTime(s, "guess")) api.emit("prediction-correct", { minutes: q.d }, "goal");
    tell(s, (guess == null ? "" : guess === q.d ? "Em đoán đúng! " : `Không phải ${duration(guess)}. `) + explainSpan(q.from, q.d), "good");
    s._party = { t: 0, big: false };
    s._ring = 1;
    if (s.step === tasks("span", s.level) - 1) finish(s, api);
  } else {
    tell(s, saySpan(now(s), q), "hint");
  }
  api.sync();
}

/** Move the clock by d minutes from the panel or with a tap on a grip. */
function nudge(s, api, d) {
  wake(s);
  if (locked(s)) return;
  const u = mod(now(s) + d, DAY);
  const from = countFrom(s);
  setTime(s, from == null ? u : holdAfter(from, now(s), u));
  turned(s, api);
}

/** Pick an answer: a reading (judged at once) or a guess of a duration (judged by the clock). */
function pick(s, api, i) {
  const q = quest(s);
  if (!q?.options?.[i] || s.ok) return;
  if (s.mission === "span") {
    if (s._moved || now(s) !== q.from) return tell(s, "Đồng hồ đã quay rồi. Quay tới lúc xong để xem bao lâu nhé.", "hint");
    s.guess = i;
    tell(s, `Em đoán ${duration(q.options[i])}. Giờ quay kim tới ${spoken(q.to)} để xem nhé!`);
    api.sync();
    api.emit("guessed", { minutes: q.options[i] }, "action");
    return;
  }
  const right = i === q.right;
  s.guess = i;
  s._tries++;
  s._ghost = null;
  if (right) {
    s.ok = true;
    tell(s, `Đúng rồi! ${sayReading(q.t, q.form)}`, "good");
    s._party = { t: 0, big: false };
    s._ring = 1;
  } else {
    const o = q.options[i];
    tell(s, o.why, "hint");
    s._ghost = at(o.hour % 12, o.minute);
    s._shake = { i, t: 0 };
  }
  api.sync();
  api.emit("answered", { hours: split(q.t).hour, minutes: split(q.t).minute, correct: right ? 1 : 0, tries: s._tries }, "result");
  if (right && s.step === tasks("read", s.level) - 1) finish(s, api);
}

function next(s, api) {
  if (!s.ok) return;
  advance(s);
  fresh(s);
  s._msg = null;
  api.sync();
  api.emit("next-question", {}, "action");
}

/** The buttons that go with the task: drawn in the scene and repeated in the panel. */
function choices(s) {
  const q = quest(s);
  if (s.mission === "free") return [{ id: "count", kind: "go", text: s.counting ? "Thôi đếm" : "Đếm từ lúc này" }];
  if (!q) {
    const other = GAMES.find(m => !(s.done & bitOf(m, s.level))) ?? GAMES[(GAMES.indexOf(s.mission) + 1) % GAMES.length];
    return [
      ...(s.level < 3 ? [{ id: "harder", kind: "go", text: "Khó hơn" }] : []),
      { id: "other", kind: s.level < 3 ? "plain" : "go", text: "Trò khác", mission: other },
      { id: "again", kind: "plain", text: "Chơi lại" },
    ];
  }
  if (s.mission === "day") return [];
  const text = o => (s.mission === "span" ? duration(o) : o.text);
  if (s.ok) return [{ id: `o${q.right}`, kind: "right", text: text(q.options[q.right]), off: true }, { id: "next", kind: "go", text: "Tiếp" }];
  return q.options.map((o, i) => ({ id: `o${i}`, kind: i !== s.guess ? "plain" : s.mission === "span" ? "guess" : "wrong", text: text(o) }));
}

function press(s, api, id) {
  wake(s);
  const c = choices(s).find(o => o.id === id);
  if (!c || c.off) return;
  if (id[0] === "o" && id.length === 2) pick(s, api, Number(id[1]));
  else if (id === "next") next(s, api);
  else if (id === "count") {
    s.counting = !s.counting;
    if (s.counting) {
      s.start = now(s);
      api.emit("start-set", { hours: s.hour, minutes: s.minute }, "action");
    }
    s._msg = null;
    api.sync();
    api.emit("param", { key: "counting", value: s.counting }, "param");
  } else if (id === "harder") start(s, api, s.mission, s.level + 1);
  else start(s, api, c.mission ?? s.mission);
}

// ---------- the sky ----------
const SKY = [ // minute of the day, then the colours of the top, the middle and the horizon
  [0, "#0a1236", "#172457", "#2a3a78"], [270, "#0a1236", "#1a2860", "#35437f"], [325, "#34438f", "#a87aa8", "#ffb088"], [360, "#6aa5ea", "#f3cfd0", "#ffcf8f"],
  [420, "#5cb2f5", "#b9e2fb", "#ffe9bf"], [510, "#4faef4", "#98d5fb", "#dcf4ff"], [720, "#3a9bf0", "#86ccfa", "#cdeeff"], [960, "#56aef2", "#a8d8f5", "#fff0c9"], [1005, "#62a9ee", "#dbe8e6", "#ffe4b0"],
  [1050, "#6c97e0", "#f8d3b4", "#ffc07f"], [1110, "#4c4c9e", "#d57f97", "#ff9c6b"], [1170, "#1e2965", "#4d468f", "#a8658f"], [1260, "#0d1740", "#1c2a62", "#2f3f80"], [1440, "#0a1236", "#172457", "#2a3a78"],
];
function skyAt(t) {
  const i = Math.max(0, SKY.findIndex((k, j) => t < (SKY[j + 1]?.[0] ?? DAY + 1)));
  const a = SKY[i], b = SKY[i + 1] ?? a, k = (t - a[0]) / (b[0] - a[0] || 1);
  return [1, 2, 3].map(c => mix(a[c], b[c], k));
}
/** Where sun or moon stands at part p of its way: up from behind the house, over the clock, down on the right. */
function pathAt(g, p) {
  const x0 = g.pad + g.colW * 0.62, y0 = g.house.y * (g.small ? 0.64 : 0.56), y1 = g.small ? 6 : 30;
  return { x: x0 + p * (g.w + (g.small ? 6 : 10) - x0), y: y0 - (y0 - y1) * Math.sin(Math.PI * p) ** 0.6 };
}
const nightOf = t => (t < 285 || t > 1165 ? 1 : t < 375 ? (375 - t) / 90 : t > 1060 ? (t - 1060) / 105 : 0);

function drawSky(ctx, s, g, t) {
  const [hi, mid, low] = skyAt(t);
  const air = ctx.createLinearGradient(0, 0, 0, g.house.y * 0.95);
  air.addColorStop(0, hi); air.addColorStop(0.58, mid); air.addColorStop(1, low);
  ctx.fillStyle = air;
  ctx.fillRect(0, 0, g.w, g.h);
  const night = nightOf(t);
  const u = g.small ? 0.5 : 1;
  if (night > 0) for (let j = 0; j < 70; j++) {
    ctx.globalAlpha = night * (0.35 + 0.6 * Math.abs(Math.sin(s._clock * (0.5 + rnd(j, 3)) + j)));
    oval(ctx, "#fff6d8", rnd(j, 1) * g.w, rnd(j, 2) * g.house.y * 0.8, (0.8 + rnd(j, 4) * 1.3) * (g.small ? 0.8 : 1.1));
  }
  ctx.globalAlpha = 1;
  // sun by day, moon by night, over the clock from left to right
  const path = (from, span) => { const p = mod(t - from, DAY) / span; return p <= 1 ? pathAt(g, p) : null; };
  const sun = path(325, 780), moon = path(1110, 660);
  const r = 30 * u;
  if (sun) {
    const red = Math.min(1, Math.abs(t - 715) / 400) ** 3;
    const glow = ctx.createRadialGradient(sun.x, sun.y, r * 0.5, sun.x, sun.y, r * 5);
    glow.addColorStop(0, "rgba(255,240,170,.85)"); glow.addColorStop(1, "rgba(255,220,130,0)");
    ctx.fillStyle = glow; ctx.fillRect(sun.x - r * 5, sun.y - r * 5, r * 10, r * 10);
    ctx.save(); ctx.translate(sun.x, sun.y); ctx.rotate(s._clock * 0.15);
    for (let j = 0; j < 12; j++) { ctx.rotate(TAU / 12); poly(ctx, mix("#ffd23e", "#ff9d4d", red), -r * 0.17, -r * 1.12, r * 0.17, -r * 1.12, 0, -r * 1.5); }
    ctx.restore();
    oval(ctx, mix("#ffd94a", "#ffa552", red), sun.x, sun.y, r);
    for (const k2 of [-1, 1]) { oval(ctx, "#8a4a12", sun.x + k2 * r * 0.33, sun.y - r * 0.1, r * 0.09, r * 0.13); oval(ctx, "rgba(255,110,70,.45)", sun.x + k2 * r * 0.55, sun.y + r * 0.22, r * 0.16, r * 0.1); }
    arc(ctx, "#8a4a12", r * 0.09, sun.x, sun.y + r * 0.08, r * 0.32, 0.35, Math.PI - 0.35);
  }
  if (moon) {
    ctx.fillStyle = "rgba(255,248,210,.16)"; ctx.beginPath(); ctx.arc(moon.x, moon.y, r * 1.7, 0, TAU); ctx.fill();
    oval(ctx, "#fff3c4", moon.x, moon.y, r * 0.95);
    for (const [x, y, q] of [[-0.45, -0.4, 0.17], [0.42, 0.45, 0.2], [0.5, -0.45, 0.11]]) oval(ctx, "#ecd99a", moon.x + x * r, moon.y + y * r, q * r);
    for (const k2 of [-1, 1]) arc(ctx, "#a08440", r * 0.08, moon.x + k2 * r * 0.3, moon.y - r * 0.08, r * 0.13, 0.2, Math.PI - 0.2);
    arc(ctx, "#a08440", r * 0.08, moon.x, moon.y + r * 0.14, r * 0.2, 0.4, Math.PI - 0.4);
  }
  // clouds drift with the hours: turning the hands pushes them along
  const cloud = mix("#ffffff", "#5665a6", night * 0.85);
  for (let j = 0; j < 5; j++) {
    const q = u * (0.7 + rnd(j, 7) * 0.7), span = g.w + 240 * u;
    const x = mod(rnd(j, 8) * span + s._drift * (0.5 + rnd(j, 9) * 0.5) * u, span) - 120 * u, y = (0.08 + 0.13 * j) * g.house.y;
    ctx.globalAlpha = 0.85 - night * 0.45;
    oval(ctx, cloud, x, y, 44 * q, 15 * q); oval(ctx, cloud, x - 16 * q, y - 10 * q, 20 * q, 16 * q); oval(ctx, cloud, x + 12 * q, y - 15 * q, 24 * q, 20 * q);
  }
  ctx.globalAlpha = 1;
  drawLand(ctx, g, t, night, u);
}

function drawLand(ctx, g, t, night, u) {
  const far = g.house.y;
  const dusk = c => mix(c, "#141d4a", night * 0.72);
  const hill = (color, y, amp, len, phase) => {
    ctx.fillStyle = dusk(color); ctx.beginPath(); ctx.moveTo(0, g.h);
    for (let x = 0; x <= g.w + 12; x += 12) ctx.lineTo(x, y - amp * Math.sin(x / len + phase));
    ctx.lineTo(g.w, g.h); ctx.fill();
  };
  hill("#a9d8c0", far - 105 * u, 22 * u, 120 * u, 0.6);
  hill("#8fcf8c", far - 62 * u, 17 * u, 95 * u, 2.4);
  // a village far away: its windows light up in the evening and go out at bed time
  const lit = t > 1080 && t < 1330 ? "#ffd869" : t > 330 && t < 1080 ? dusk("#cfe8f6") : "#2b3568";
  const house = (x, y, w, h, wall, roof) => {
    box(ctx, dusk(wall), x, y - h, w, h);
    poly(ctx, dusk(roof), x - w * 0.14, y - h, x + w * 1.14, y - h, x + w * 0.5, y - h * 1.75);
    for (const k of [0.2, 0.62]) box(ctx, lit, x + w * k, y - h * 0.68, w * 0.2, h * 0.32, 1);
  };
  const tree = (x, y, q) => { box(ctx, dusk("#8a6244"), x - 2.5 * q, y - 16 * q, 5 * q, 16 * q); oval(ctx, dusk("#5fb368"), x, y - 30 * q, 14 * q, 18 * q); oval(ctx, dusk("#74c67a"), x - 4 * q, y - 34 * q, 7 * q, 9 * q); };
  const y = far - 46 * u;
  house(g.w - 62 * u, y + 2 * u, 34 * u, 24 * u, "#ffe9cf", "#e8785f");
  house(g.w * 0.5 - 96 * u, y - 14 * u, 28 * u, 20 * u, "#fff3da", "#5a8fd8");
  tree(g.w - 84 * u, y + 6 * u, 0.9 * u); tree(g.w - 14 * u, y + 8 * u, 1.1 * u); tree(g.w * 0.5 - 116 * u, y - 8 * u, 0.8 * u); tree(g.w * 0.5 - 52 * u, y - 4 * u, u);
  ctx.fillStyle = fade(ctx, far - 34 * u, g.h, dusk("#8ed06f"), dusk("#4fa253"));
  ctx.beginPath(); ctx.moveTo(0, g.h);
  for (let x = 0; x <= g.w + 12; x += 12) ctx.lineTo(x, far - 26 * u - 7 * u * Math.sin(x / (150 * u) + 1));
  ctx.lineTo(g.w, g.h); ctx.fill();
  for (let i = 0; i < 26; i++) {
    const x = rnd(i, 11) * g.w, fy = far - 12 * u + rnd(i, 12) * (26 * u + g.ground - far);
    if (i % 3) stroke(ctx, dusk("#5fae52"), 1.6 * u, x, fy, x - 2 * u, fy - 7 * u); else { oval(ctx, dusk(["#fff", "#ffd84d", "#ffa9c0"][i % 9 / 3 | 0]), x, fy - 5 * u, 3 * u); oval(ctx, dusk("#f5a623"), x, fy - 5 * u, 1.2 * u); }
  }
}

// ---------- the clock ----------
const SKIN = {
  rooster: { rim: ["#ffd76a", "#f2a62a"], edge: "#d98613", wood: ["#c98a52", "#a4683a"] },
  cat: { rim: ["#ffb08a", "#f07f56"], edge: "#cf5f38", wood: ["#8f9fd0", "#6a78b0"] },
  bear: { rim: ["#c99467", "#a26c42"], edge: "#7e4f2c", wood: ["#7fbf9a", "#549a73"] },
};

/** The parts that never move, drawn once: animal, rim, minute lights, face, numbers. */
function paintClock(ctx, R, F, look, minuteNumbers, small) {
  const c = SKIN[look];
  if (look === "rooster") {
    for (const [a, l, col] of [[62, 1.3, "#2f9e76"], [74, 1.36, "#2f7fd6"], [86, 1.3, "#e5484d"]]) { // tail
      ctx.save(); ctx.rotate(rad(a)); ctx.fillStyle = col; ctx.beginPath(); ctx.moveTo(R * 0.8, -R * 0.1); ctx.quadraticCurveTo(R * l, -R * 0.16, R * l * 0.94, R * 0.09); ctx.quadraticCurveTo(R * 1.05, R * 0.02, R * 0.8, R * 0.1); ctx.fill(); ctx.restore();
    }
    for (const [x, q] of [[-0.13, 0.085], [0.13, 0.085], [0, 0.115]]) { oval(ctx, "#c72c3a", x * R, -R * 1.02, q * R * 1.12, q * R * 1.3); oval(ctx, "#ee4b57", x * R, -R * 1.03, q * R, q * R * 1.18); }
  } else for (const k of [-1, 1]) {
    ctx.save(); ctx.rotate(k * 0.52);
    if (look === "cat") { poly(ctx, c.edge, -R * 0.2, -R * 0.92, R * 0.2, -R * 0.92, k * R * 0.03, -R * 1.25); poly(ctx, c.rim[0], -R * 0.17, -R * 0.93, R * 0.17, -R * 0.93, k * R * 0.03, -R * 1.2); poly(ctx, "#ffd9d2", -R * 0.09, -R * 0.96, R * 0.09, -R * 0.96, k * R * 0.02, -R * 1.12); }
    else { oval(ctx, c.edge, 0, -R * 1.03, R * 0.18); oval(ctx, c.rim[0], 0, -R * 1.03, R * 0.155); oval(ctx, "#f1cba4", 0, -R * 1.02, R * 0.09); }
    ctx.restore();
  }
  ctx.save();
  ctx.shadowColor = "rgba(25,30,70,.4)"; ctx.shadowBlur = R * 0.1; ctx.shadowOffsetY = R * 0.035;
  oval(ctx, c.edge, 0, 0, R); ctx.restore();
  ctx.fillStyle = fade(ctx, -R, R, ...c.rim); ctx.beginPath(); ctx.arc(0, 0, R * 0.975, 0, TAU); ctx.fill();
  arc(ctx, "rgba(255,255,255,.55)", R * 0.022, 0, 0, R * 0.945, Math.PI * 1.08, Math.PI * 1.42);
  // face
  oval(ctx, c.edge, 0, 0, F * 1.03);
  const paper = ctx.createRadialGradient(-F * 0.25, -F * 0.35, F * 0.1, 0, 0, F);
  paper.addColorStop(0, "#ffffff"); paper.addColorStop(0.75, "#fffaf0"); paper.addColorStop(1, "#f6ead2");
  ctx.fillStyle = paper; ctx.beginPath(); ctx.arc(0, 0, F, 0, TAU); ctx.fill();
  for (let i = 0; i < 60; i++) {
    const a = rad(i * 6), five = i % 5 === 0;
    const [r1, r2] = [F * (five ? 0.89 : 0.925), F * 0.975];
    stroke(ctx, five ? RED : "#e08e98", Math.max(1, F * (five ? 0.022 : 0.01)), r1 * Math.cos(a), r1 * Math.sin(a), r2 * Math.cos(a), r2 * Math.sin(a));
  }
  // minute lights on the rim (red, for the long hand), hour numbers on the face (blue, for the short one)
  const mid = (F * 1.03 + R * 0.975) / 2, lr = (R * 0.975 - F * 1.03) * 0.46;
  ctx.textAlign = "center"; ctx.textBaseline = "middle";
  for (let n = 1; n <= 12; n++) {
    const a = rad(n * 30);
    const [x, y] = [mid * Math.cos(a), mid * Math.sin(a)];
    if (minuteNumbers) {
      oval(ctx, "#fff", x, y, lr); setFont(ctx, lr * 1.12, 800); ctx.fillStyle = RED; ctx.fillText(String((n % 12) * 5), x, y + lr * 0.06);
    } else oval(ctx, "#fff", x, y, lr * 0.35);
    setFont(ctx, F * 0.195, 800); ctx.fillStyle = BLUE;
    ctx.fillText(String(n), F * 0.785 * Math.cos(a), F * 0.785 * Math.sin(a) + F * 0.012);
  }
  if (!small) { // the face of the animal, small and friendly, below the axle
    ctx.globalAlpha = 0.22;
    const y = F * 0.36;
    for (const k of [-1, 1]) oval(ctx, c.edge, k * F * 0.13, y - F * 0.06, F * 0.028, F * 0.036);
    if (look === "rooster") poly(ctx, c.edge, -F * 0.05, y, F * 0.05, y, 0, y + F * 0.09);
    else { oval(ctx, c.edge, 0, y + F * 0.01, F * 0.035, F * 0.025); for (const k of [-1, 1]) arc(ctx, c.edge, F * 0.018, k * F * 0.045, y + F * 0.035, F * 0.045, 0.2, Math.PI - 0.2); }
    ctx.globalAlpha = 1;
  }
}

let face = null;
function clockImage(g, s) {
  const dpr = window.devicePixelRatio || 1;
  const key = [g.R.toFixed(1), s.look, s.minuteNumbers, g.small, dpr].join("|");
  if (face?.key !== key) {
    const half = Math.ceil(g.R * 1.42);
    const canvas = document.createElement("canvas");
    canvas.width = canvas.height = half * 2 * dpr;
    const c = canvas.getContext("2d");
    c.scale(dpr, dpr); c.translate(half, half);
    paintClock(c, g.R, g.F, Object.hasOwn(SKIN, s.look) ? s.look : "rooster", s.minuteNumbers, g.small);
    face = { key, canvas, half };
  }
  return face;
}

/** One hand, drawn pointing to 12. */
function hand(ctx, F, kind, color, edge = "#fff") {
  const w = F * (kind === "hour" ? 0.052 : 0.03), tip = F * TIP[kind];
  const shape = () => {
    ctx.beginPath();
    if (kind === "hour") { ctx.moveTo(-w, F * 0.12); ctx.lineTo(-w, -tip * 0.72); ctx.lineTo(-w * 2.1, -tip * 0.72); ctx.lineTo(0, -tip); ctx.lineTo(w * 2.1, -tip * 0.72); ctx.lineTo(w, -tip * 0.72); ctx.lineTo(w, F * 0.12); }
    else { const n = F * 0.011; ctx.moveTo(-w, F * 0.16); ctx.lineTo(-w, -F * 0.62); ctx.lineTo(-n, -F * 0.68); ctx.lineTo(-n, -tip); ctx.lineTo(n, -tip); ctx.lineTo(n, -F * 0.68); ctx.lineTo(w, -F * 0.62); ctx.lineTo(w, F * 0.16); }
    ctx.closePath();
  };
  ctx.lineJoin = "round";
  if (edge) { // no edge on the thin needle: the number it points at must stay readable
    ctx.save(); ctx.beginPath(); ctx.rect(-F, -F * 0.68, F * 2, F * 2); ctx.clip();
    shape(); ctx.strokeStyle = edge; ctx.lineWidth = Math.max(2, F * 0.022); ctx.stroke(); ctx.restore();
  }
  shape(); ctx.fillStyle = color; ctx.fill();
}

/** The grips stay upright: a slow turtle for the hour hand, a quick rabbit for the minute hand. */
function grip(ctx, kind, x, y, r, hot, clock) {
  ctx.save(); ctx.translate(x, y); ctx.scale(hot, hot);
  ctx.shadowColor = "rgba(20,25,60,.4)"; ctx.shadowBlur = r * 0.5; ctx.shadowOffsetY = r * 0.12;
  oval(ctx, "#fff", 0, 0, r * 1.1); ctx.shadowColor = "transparent";
  oval(ctx, kind === "hour" ? BLUE : RED, 0, 0, r * 0.96);
  ctx.scale(r, r);
  if (kind === "hour") {
    for (const [a, b] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) oval(ctx, "#a7e58a", a * 0.45, b * 0.32 + 0.12, 0.2, 0.15, a * b * 0.6);
    oval(ctx, "#a7e58a", 0, -0.52, 0.22, 0.25);
    oval(ctx, "#2b8a4b", 0, 0.12, 0.47, 0.52); oval(ctx, "#58c06a", 0, 0.1, 0.38, 0.42);
    poly(ctx, "#2b8a4b", -0.14, -0.06, 0.14, -0.06, 0.2, 0.14, 0, 0.32, -0.2, 0.14);
    for (const k of [-1, 1]) oval(ctx, "#1c2a22", k * 0.1, -0.58, 0.05);
  } else {
    const ear = Math.sin(clock * 5) * 0.05;
    for (const k of [-1, 1]) { oval(ctx, "#fff", k * 0.2, -0.38, 0.14, 0.4, k * (0.14 + ear)); oval(ctx, "#ffb3c4", k * 0.2, -0.36, 0.065, 0.27, k * (0.14 + ear)); }
    oval(ctx, "#fff", 0, 0.22, 0.47, 0.42);
    for (const k of [-1, 1]) { oval(ctx, "#3a2233", k * 0.18, 0.15, 0.065, 0.085); oval(ctx, "#ffc3d0", k * 0.31, 0.32, 0.09, 0.055); }
    oval(ctx, "#ee6a86", 0, 0.29, 0.065, 0.045);
  }
  ctx.restore();
}

/** What both hands have swept since `from`: red for the long hand, blue for the short one. */
function drawSweep(ctx, s, g, from) {
  const t = shown(s);
  let d = mod(t - from, DAY);
  if (d > DAY - 0.5) d = 0; // a hair before the start while easing back to it
  const w = sweep(from, d);
  const { cx, cy, F } = g;
  if (d > 0.5) {
    ctx.fillStyle = "rgba(217,47,69,.10)"; ctx.beginPath(); ctx.moveTo(cx, cy); ctx.arc(cx, cy, F * 0.93, rad(w.minuteFrom), rad(w.minuteFrom + w.minuteSweep)); ctx.fill();
    ctx.lineCap = "butt";
    if (w.rounds) { ctx.strokeStyle = "rgba(217,47,69,.22)"; ctx.lineWidth = F * 0.09; ctx.beginPath(); ctx.arc(cx, cy, F * 0.93, 0, TAU); ctx.stroke(); }
    ctx.strokeStyle = "rgba(217,47,69,.72)"; ctx.lineWidth = F * 0.09; ctx.beginPath(); ctx.arc(cx, cy, F * 0.93, rad(w.minuteFrom), rad(w.minuteFrom + w.minuteSweep)); ctx.stroke();
    ctx.strokeStyle = "rgba(29,95,214,.5)"; ctx.lineWidth = F * 0.075;
    ctx.beginPath(); ctx.arc(cx, cy, F * 0.6, rad(w.hourFrom), rad(w.hourFrom + Math.min(359.9, w.hourSweep))); ctx.stroke();
    if (w.hourSweep > 360) { ctx.lineWidth = F * 0.05; ctx.beginPath(); ctx.arc(cx, cy, F * 0.52, rad(w.hourFrom), rad(w.hourFrom + w.hourSweep - 360)); ctx.stroke(); }
  }
  ctx.globalAlpha = 0.45;
  for (const [kind, deg] of [["hour", w.hourFrom], ["minute", w.minuteFrom]]) { ctx.save(); ctx.translate(cx, cy); ctx.rotate((deg * Math.PI) / 180); hand(ctx, F, kind, "#9aa0bd", null); ctx.restore(); }
  ctx.globalAlpha = 1;
}

function drawClock(ctx, s, g) {
  const { cx, cy, F, R } = g;
  const t = shown(s);
  const night = nightOf(t);
  if (night > 0) {
    const glow = ctx.createRadialGradient(cx, cy, R * 0.9, cx, cy, R * 1.25);
    glow.addColorStop(0, `rgba(255,226,140,${0.45 * night})`); glow.addColorStop(1, "rgba(255,226,140,0)");
    ctx.fillStyle = glow; ctx.beginPath(); ctx.arc(cx, cy, R * 1.25, 0, TAU); ctx.fill();
  }
  const img = clockImage(g, s);
  const ring = s._ring > 0 ? Math.sin(s._ring * 60) * 0.03 * s._ring : 0; // a happy wobble
  ctx.save(); ctx.translate(cx, cy); ctx.rotate(ring);
  ctx.drawImage(img.canvas, -img.half, -img.half, img.half * 2, img.half * 2);
  ctx.restore();
  const from = countFrom(s);
  if (from != null) drawSweep(ctx, s, g, from);

  const deg = { hour: t / 2, minute: mod(t, 60) * 6 };
  const shake = s._stuck > 0 ? Math.sin(s._stuck * 45) * s._stuck * 5 : 0;
  const draw = (kind, a, color, edge) => { ctx.save(); ctx.translate(cx, cy); ctx.rotate(((a + shake) * Math.PI) / 180); hand(ctx, F, kind, color, edge); ctx.restore(); };
  if (s._ghost != null) { // the wrong answer, shown as faint hands to compare with
    const o = split(s._ghost);
    ctx.globalAlpha = 0.42;
    draw("hour", hourAngle(o.hour, o.minute), "#6f7596", null); draw("minute", minuteAngle(o.minute), "#6f7596", null);
    ctx.globalAlpha = 1;
  }
  ctx.save(); ctx.translate(F * 0.012, F * 0.025); ctx.globalAlpha = 0.18; draw("hour", deg.hour, "#1a1f45", null); draw("minute", deg.minute, "#1a1f45", null); ctx.restore();
  draw("hour", deg.hour, BLUE); draw("minute", deg.minute, RED);
  const r = gripR(g);
  const free = !locked(s);
  for (const kind of ["hour", "minute"]) {
    const p = polar(g, deg[kind] + shake, F * GRIP[kind]);
    const active = s._drag?.hand === kind;
    const beat = free && !s._used && !s._drag ? 1 + 0.05 * Math.sin(s._clock * 4) : 1;
    if (active) { ctx.globalAlpha = 0.3; oval(ctx, kind === "hour" ? BLUE : RED, p.x, p.y, r * 1.9); ctx.globalAlpha = 1; }
    grip(ctx, kind, p.x, p.y, r, active ? 1.22 : s._hover === kind && free ? 1.12 : beat, s._clock);
  }
  oval(ctx, "#fff", cx, cy, F * 0.062); oval(ctx, INK, cx, cy, F * 0.045); oval(ctx, "#8d95c9", cx - F * 0.012, cy - F * 0.014, F * 0.014);

  if (free && !s._used && !s._drag && !s._trip && (quest(s) || s.mission === "free")) { // show which way to turn, until the first turn
    const p = 0.5 + 0.5 * Math.sin(s._clock * 2.4), a0 = deg.minute + 17, a1 = a0 + 34 + 12 * p, q = F * GRIP.minute, e = polar(g, a1, q);
    ctx.setLineDash([F * 0.035, F * 0.05]); arc(ctx, RED, Math.max(2.5, F * 0.026), cx, cy, q, rad(a0), rad(a1)); ctx.setLineDash([]);
    ctx.save(); ctx.translate(e.x, e.y); ctx.rotate(rad(a1) + Math.PI / 2); poly(ctx, RED, 0, -F * 0.06, F * 0.1, 0, 0, F * 0.06); ctx.restore();
  }
  if (s.look === "rooster" && t > at(5, 54) && t < at(6, 14)) bubble(ctx, g, cx + (g.small ? 1 : -1) * R * (g.small ? 0.3 : 0.42), cy - R * (g.small ? 1.03 : 0.99), "Ò ó o!", g.small ? 1 : -1);
}

function bubble(ctx, g, x, y, text, side) {
  const size = g.small ? 11 : 19;
  setFont(ctx, size, 800);
  const w = ctx.measureText(text).width + size * 1.1, h = size * 1.6, x0 = side < 0 ? x - w : x;
  box(ctx, "#fff", x0, y - h * 0.5, w, h, h / 2);
  poly(ctx, "#fff", x - side * size * -1.1, y + h * 0.42, x + side * size * 0.3, y + h * 0.2, x - side * size * 0.25, y + h * 0.72);
  rich(ctx, text, x0 + w / 2, y, { size, weight: 800, color: "#c72c3a" });
}

/** The stand: the same time on a digital display and in words. */
function drawBase(ctx, s, g) {
  const { x, y, w, h } = g.base;
  const c = SKIN[s.look] ?? SKIN.rooster;
  const sm = g.small;
  oval(ctx, "rgba(20,40,30,.25)", x + w / 2, y + h, w * 0.53, sm ? 4 : 10);
  box(ctx, c.wood[1], x, y + (sm ? 2 : 4), w, h - (sm ? 2 : 4), sm ? 9 : 18);
  ctx.fillStyle = fade(ctx, y, y + h, c.wood[0], c.wood[1]); rr(ctx, x, y, w, h - (sm ? 3 : 6), sm ? 9 : 18); ctx.fill();
  const hid = secret(s);
  const t = now(s);
  const lw = sm ? 58 : 122, lh = h - (sm ? 11 : 22), lx = x + (sm ? 5 : 10), ly = y + (sm ? 5 : 9);
  box(ctx, "#152238", lx, ly, lw, lh, sm ? 5 : 9);
  setFont(ctx, sm ? 18 : 37, 700);
  ctx.textAlign = "center"; ctx.textBaseline = "middle";
  const [hh, mm] = hid ? ["?", "?"] : digital(t).split(":");
  const mid = lx + lw / 2, ty = ly + lh / 2 + 1;
  ctx.fillStyle = "#e8edf8"; ctx.fillText(":", mid, ty - (sm ? 1 : 2));
  ctx.textAlign = "right"; ctx.fillStyle = "#8fc1ff"; ctx.fillText(hh, mid - (sm ? 4 : 8), ty);
  ctx.textAlign = "left"; ctx.fillStyle = "#ff98a4"; ctx.fillText(mm, mid + (sm ? 4 : 8), ty);
  const px = lx + lw + (sm ? 4 : 10), pw = x + w - px - (sm ? 5 : 10);
  box(ctx, "#fffdf6", px, ly, pw, lh, sm ? 5 : 9);
  const { hour, minute } = split(t);
  const from = countFrom(s);
  const alt = words(hour, minute).alt;
  const second = s._ghost != null ? `kim mờ là ${quest(s).options[s.guess].text}` : hid ? null : from != null ? `đã qua ${duration(between(from, t))}` : alt ? `hay ${alt}` : hour > 12 || hour === 0 ? `hay ${spoken(t, "h24")}` : null;
  const first = hid ? (s._drag ? "Thả tay để xem giờ" : "Mấy giờ rồi?") : spoken(t);
  const opt = { maxW: pw - (sm ? 8 : 20), align: "center" };
  rich(ctx, first, px + pw / 2, ly + lh * (second ? 0.32 : 0.52), { ...opt, size: second ? (sm ? 12.5 : 21) : sm ? 14 : 24, weight: 800 });
  if (second) rich(ctx, second, px + pw / 2, ly + lh * 0.75, { ...opt, size: sm ? 10.5 : 15, weight: 600, color: from != null ? GREEN : SOFT });
}

// ---------- the child ----------
const WHO = {
  na: { hair: "#40281b", shirt: "#ff86a4", dark: "#e8607f", trouser: "#5a6fd0", skin: "#ffdcbc" },
  bin: { hair: "#2e2019", shirt: "#4fbdf0", dark: "#2b94cc", trouser: "#3f5a86", skin: "#ffd6b0" },
};

/** Head from the front. mood: sleep, calm, happy, wow. */
function head(ctx, x, y, r, who, mood, tilt = 0) {
  const c = WHO[who] ?? WHO.na;
  ctx.save(); ctx.translate(x, y); ctx.rotate(tilt); ctx.scale(r, r);
  if (who === "na") {
    oval(ctx, c.hair, 0, -0.05, 1.1, 1.06); box(ctx, c.hair, -1.1, -0.1, 2.2, 0.85, [0, 0, 0.35, 0.35]);
    for (const k of [-1, 1]) { oval(ctx, c.hair, k * 1.26, -0.32, 0.36, 0.42, k * 0.3); poly(ctx, "#ffd23e", k * 0.98, -0.66, k * 1.28, -0.84, k * 1.12, -0.42); poly(ctx, "#ffd23e", k * 0.98, -0.66, k * 0.72, -0.94, k * 0.86, -0.46); oval(ctx, "#f5a81c", k * 0.98, -0.66, 0.1); }
  } else oval(ctx, c.hair, 0, -0.14, 1.05, 1.0);
  for (const k of [-1, 1]) oval(ctx, c.skin, k * 0.98, 0.12, 0.18, 0.23);
  oval(ctx, c.skin, 0, 0.06, 0.96, 0.92);
  for (const k of [-1, 1]) oval(ctx, "rgba(255,105,105,.35)", k * 0.6, 0.38, 0.2, 0.14);
  ctx.fillStyle = c.hair; ctx.beginPath();
  if (who === "na") { ctx.moveTo(-0.97, 0.02); ctx.quadraticCurveTo(-1.05, -0.95, 0, -0.98); ctx.quadraticCurveTo(1.05, -0.95, 0.97, 0.02); ctx.quadraticCurveTo(0.72, -0.36, 0.34, -0.33); ctx.quadraticCurveTo(0, -0.22, -0.34, -0.33); ctx.quadraticCurveTo(-0.72, -0.36, -0.97, 0.02); }
  else { ctx.moveTo(-0.98, -0.02); ctx.quadraticCurveTo(-1.08, -0.9, -0.3, -1.08); for (const [a, b] of [[-0.1, -1.34], [0.08, -1.08], [0.36, -1.28], [0.42, -1.0], [0.98, -0.74], [0.98, -0.02], [0.72, -0.42], [0.42, -0.3], [0.2, -0.5], [-0.12, -0.3], [-0.4, -0.5], [-0.68, -0.32]]) ctx.lineTo(a, b); }
  ctx.closePath(); ctx.fill();
  const ink = "#35222c";
  for (const k of [-1, 1]) {
    if (mood === "sleep") arc(ctx, ink, 0.075, k * 0.38, 0.06, 0.16, 0.25, Math.PI - 0.25);
    else if (mood === "happy") arc(ctx, ink, 0.085, k * 0.38, 0.17, 0.17, Math.PI + 0.25, -0.25);
    else { oval(ctx, ink, k * 0.38, 0.1, 0.115, mood === "wow" ? 0.18 : 0.15); oval(ctx, "#fff", k * 0.38 + 0.04, 0.05, 0.042); }
  }
  if (mood === "sleep") oval(ctx, "#c65a5a", 0, 0.5, 0.09, 0.07);
  else if (mood === "calm") arc(ctx, ink, 0.07, 0, 0.36, 0.2, 0.35, Math.PI - 0.35);
  else { ctx.fillStyle = "#b23a48"; ctx.beginPath(); ctx.arc(0, 0.4, 0.26, 0, Math.PI); ctx.closePath(); ctx.fill(); oval(ctx, "#ff8f9c", 0, 0.58, 0.13, 0.07); }
  ctx.restore();
}

const limb = (ctx, color, skin, w, ...p) => { stroke(ctx, color, w, ...p); oval(ctx, skin, p.at(-2), p.at(-1), w * 0.62); };

function puppy(ctx, x, y, k, asleep, clock) {
  ctx.save(); ctx.translate(x, y); ctx.scale(k, k);
  if (asleep) {
    const b = Math.sin(clock * 1.8) * 0.8;
    oval(ctx, "#fff4e2", 0, -13 - b / 2, 29, 14 + b); oval(ctx, "#c98f5a", 12, -17 - b, 13, 8); stroke(ctx, "#fff4e2", 6, 26, -7, 34, -2, 20, -1);
    oval(ctx, "#fff4e2", -23, -12, 14, 12); oval(ctx, "#a8703f", -31, -12, 5.5, 10, 0.3); oval(ctx, "#a8703f", -13, -15, 5, 9, -0.5);
    for (const e of [-27, -19]) arc(ctx, "#4a3324", 1.6, e, -12, 2.6, 0.3, Math.PI - 0.3);
    oval(ctx, "#4a3324", -23, -7, 2.6, 2);
  } else {
    stroke(ctx, "#fff4e2", 6, 20, -10, 33, -18, 30 + Math.sin(clock * 9) * 4, -32);
    oval(ctx, "#fff4e2", 4, -17, 20, 18); oval(ctx, "#c98f5a", 13, -22, 9, 9);
    for (const q of [-6, 10]) oval(ctx, "#fff4e2", q, -3, 6, 4);
    oval(ctx, "#fff4e2", -3, -40, 16, 14.5); oval(ctx, "#a8703f", -18, -38, 5.5, 11, 0.25); oval(ctx, "#a8703f", 12, -38, 5.5, 11, -0.25); oval(ctx, "#c98f5a", 3, -44, 6, 6);
    for (const e of [-9, 3]) oval(ctx, "#3b281d", e, -41, 2.2, 2.7);
    oval(ctx, "#3b281d", -3, -35, 3.2, 2.3); oval(ctx, "#f07a86", -3, -29.5, 2.6, 3.4);
  }
  ctx.restore();
}

// ---------- the little theatre: origin on the floor in the middle, up is negative, visible to ±hw ----------
const WALLS = { bed: ["#cfc3f7", "#e7defd"], kitchen: ["#ffe2b0", "#fff1d4"], school: ["#bfe9d3", "#e2f7ea"], bath: ["#b5e4f7", "#def5fd"], den: ["#ffcdb8", "#ffe6d9"] };
const ROOM = { wake: "bed", nap: "bed", sleep: "bed", breakfast: "kitchen", lunch: "kitchen", dinner: "kitchen", school: "school", bath: "bath", read: "den" };
const H = 212;

function room(ctx, kind, hw, t) {
  const [a, b] = WALLS[kind];
  ctx.fillStyle = fade(ctx, -H, 0, a, b); ctx.fillRect(-hw, -H, hw * 2, H);
  ctx.save(); ctx.globalAlpha = 0.35;
  if (kind === "bath") { for (let x = -150; x <= 150; x += 25) stroke(ctx, "#fff", 1.5, x, -H, x, -32); for (let y = -H; y < -32; y += 25) stroke(ctx, "#fff", 1.5, -150, y, 150, y); }
  else if (kind === "bed") for (let i = 0; i < 22; i++) star(ctx, "#fff", -150 + rnd(i, 21) * 300, -H + rnd(i, 22) * 170, 4 + rnd(i, 23) * 4);
  else if (kind !== "school") for (let x = -150; x < 150; x += 30) { ctx.fillStyle = "#fff"; ctx.fillRect(x, -H, 13, H); }
  ctx.restore();
  ctx.fillStyle = fade(ctx, -32, 0, kind === "bath" ? "#8fcbe6" : "#d9a26b", kind === "bath" ? "#6fb3d3" : "#bd8450"); ctx.fillRect(-hw, -32, hw * 2, 32);
  ctx.fillStyle = "rgba(255,255,255,.75)"; ctx.fillRect(-hw, -36, hw * 2, 5);
  if (kind === "school" || kind === "bath") return;
  // a window with the same sky as outside
  const wx = hw - 66, wy = -188;
  box(ctx, "#fff", wx - 5, wy - 5, 62, 66, 7);
  const [hi, , low] = skyAt(t);
  ctx.fillStyle = fade(ctx, wy, wy + 56, hi, low); ctx.fillRect(wx, wy, 52, 56);
  if (nightOf(t) > 0.5) { oval(ctx, "#fff3c4", wx + 35, wy + 17, 8); for (const [x, y] of [[10, 12], [18, 34], [42, 40]]) star(ctx, "#fff", wx + x, wy + y, 2.6); }
  else { oval(ctx, "#ffd84d", wx + 15, wy + 15 + nightOf(t) * 30, 8); oval(ctx, "#fff", wx + 35, wy + 26, 11, 5); }
  stroke(ctx, "#fff", 4, wx + 26, wy, wx + 26, wy + 56); stroke(ctx, "#fff", 4, wx, wy + 28, wx + 52, wy + 28);
}

function bedScene(ctx, who, act, clock, joy) {
  const c = WHO[who], awake = act === "wake", breathe = Math.sin(clock * 1.8) * 2;
  box(ctx, "#b97b4b", -88, -146, 176, 130, [44, 44, 6, 6]); box(ctx, "#d79a63", -78, -136, 156, 110, [36, 36, 4, 4]);
  box(ctx, "#fff", -56, -116, 112, 48, 22); box(ctx, "#eef0ff", -50, -110, 100, 38, 18);
  if (awake) {
    const up = Math.sin(clock * 2.6) * 5;
    for (const k of [-1, 1]) limb(ctx, "#b8a4f2", c.skin, 15, k * 22, -96, k * 50, -110, k * (52 + up * 0.4), -150 - up);
    box(ctx, "#b8a4f2", -28, -110, 56, 50, 18); star(ctx, "#ffe07a", 0, -88, 8);
    head(ctx, 0, -134, 27, who, "happy", Math.sin(clock * 2.6) * 0.05);
  } else head(ctx, 0, -98, 27, who, joy ? "happy" : "sleep", 0.1);
  const y = awake ? -74 : -78 - breathe;
  ctx.fillStyle = fade(ctx, y, -14, "#7d9bff", "#5b78e6"); rr(ctx, -80, y, 160, -14 - y, [24, 24, 10, 10]); ctx.fill();
  box(ctx, "#fff", -80, y, 160, 15, [16, 16, 6, 6]);
  for (const [x, q] of [[-54, 0.45], [-18, 0.72], [22, 0.42], [56, 0.7]]) star(ctx, "#ffe07a", x, y + 14 - y * q * 0.6, 7);
  for (const k of [-1, 1]) box(ctx, "#a3683b", k * 78 - 7, -18, 14, 18, 4);
  if (!awake) for (let i = 0; i < 3; i++) { const p = mod(clock * 0.4 + i / 3, 1); ctx.globalAlpha = Math.sin(Math.PI * p); rich(ctx, "z", 38 + p * 34, -128 - p * 52, { size: 14 + p * 14, weight: 800, color: "#6b62c9" }); ctx.globalAlpha = 1; }
}

function mealScene(ctx, who, act, clock, joy) {
  const c = WHO[who], bite = Math.max(0, Math.sin(clock * 2.4));
  stroke(ctx, "#a98a5e", 2, -58, -H, -58, -182); poly(ctx, "#ff8a5c", -82, -166, -34, -166, -48, -186, -68, -186); oval(ctx, "#fff3b0", -58, -164, 9, 6);
  box(ctx, c.dark, -31, -116, 62, 60, 20); box(ctx, c.shirt, -29, -116, 58, 58, 19);
  limb(ctx, c.dark, c.skin, 13, 24, -98, 48, -84, 24 - bite * 7, -84 - bite * 20);
  head(ctx, 0, -140, 28, who, joy || bite > 0.85 ? "happy" : "calm", Math.sin(clock * 1.2) * 0.04);
  if (act !== "breakfast") { const [x, y] = [24 - bite * 7, -84 - bite * 20]; stroke(ctx, "#7a4a22", 3, x, y, x - 26 + bite * 6, y - 4 - bite * 8); stroke(ctx, "#8f5a2c", 3, x + 2, y - 4, x - 24 + bite * 6, y - 10 - bite * 8); }
  ctx.fillStyle = fade(ctx, -74, -58, "#e5ab70", "#c88748"); rr(ctx, -106, -74, 212, 15, 7); ctx.fill();
  for (const k of [-1, 1]) box(ctx, "#b67a40", k * 88 - 6, -60, 12, 60, 3);
  if (act === "breakfast") {
    oval(ctx, "#fff", -30, -77, 32, 8); oval(ctx, "#fffaf0", -36, -81, 16, 6); oval(ctx, "#ffc22e", -36, -83, 7, 4); poly(ctx, "#e6ac62", -22, -79, 0, -79, -4, -92, -20, -92); poly(ctx, "#fbe3b4", -19, -80, -3, -80, -6, -90, -17, -90);
    box(ctx, "#fff", 56, -100, 20, 26, 4); box(ctx, "#ff9f43", 59, -94, 14, 9, 2); arc(ctx, "#fff", 4, 78, -88, 6, -1.4, 1.4);
  } else {
    const bowl = (x, y, q, col) => { ctx.fillStyle = col; ctx.beginPath(); ctx.arc(x, y, q, 0, Math.PI); ctx.fill(); oval(ctx, "#fff", x, y, q, q * 0.28); };
    bowl(-10, -94, 20, "#4f8fe0"); oval(ctx, "#fffdf2", -10, -97, 16, 9);
    oval(ctx, "#fff", -66, -77, 28, 7);
    if (act === "lunch") { oval(ctx, "#f28a4b", -68, -81, 17, 6); poly(ctx, "#f28a4b", -54, -81, -44, -88, -44, -75); oval(ctx, "#5b3a28", -79, -82, 1.7); }
    else { for (const q of [-78, -66, -54]) { oval(ctx, "#58b368", q, -82, 8, 6); oval(ctx, "#7fd18a", q - 2, -84, 4, 3); } }
    bowl(68, -88, 16, "#ef7d6a"); oval(ctx, "#f9c86a", 68, -88, 12, 3);
  }
  ctx.globalAlpha = 0.5; for (const x of act === "breakfast" ? [66] : [-16, -4]) { const p = Math.sin(clock * 2 + x) * 4; stroke(ctx, "#fff", 3.5, x, -108, x + p, -118, x - p, -128); } ctx.globalAlpha = 1;
}

function schoolScene(ctx, who, clock, joy) {
  const c = WHO[who], up = Math.sin(clock * 3) * 4;
  box(ctx, "#a86b3c", -104, -206, 208, 84, 6); ctx.fillStyle = fade(ctx, -200, -128, "#2f7a5b", "#246249"); rr(ctx, -98, -200, 196, 72, 3); ctx.fill();
  rich(ctx, "3 + 4 = 7", -44, -180, { size: 19, weight: 700, color: "#eefbe9" });
  star(ctx, "#ffe07a", 62, -178, 10); arc(ctx, "#ff9db0", 3, 82, -152, 8, 0, TAU);
  limb(ctx, c.dark, c.skin, 13, 24, -96, 44, -112, 46, -150 - up); // I know!
  box(ctx, c.dark, -31, -114, 62, 60, 20); box(ctx, c.shirt, -29, -114, 58, 58, 19);
  poly(ctx, "#e03150", -10, -112, 10, -112, 0, -92);
  limb(ctx, c.dark, c.skin, 13, -24, -96, -46, -84, -24, -74);
  head(ctx, 0, -138, 27, who, joy ? "happy" : "calm", Math.sin(clock * 1.5) * 0.05);
  ctx.fillStyle = fade(ctx, -68, -52, "#f0bd78", "#d69a52"); rr(ctx, -86, -68, 172, 14, 5); ctx.fill();
  box(ctx, "#c98e4c", -78, -54, 156, 30, 4); for (const k of [-1, 1]) box(ctx, "#8d97b5", k * 74 - 4, -26, 8, 26, 2);
  poly(ctx, "#fff", -34, -70, 0, -74, 0, -66, -34, -62); poly(ctx, "#f3f5ff", 34, -70, 0, -74, 0, -66, 34, -62); stroke(ctx, "#b9c2e6", 1.4, -27, -67, -7, -70); stroke(ctx, "#b9c2e6", 1.4, 7, -70, 27, -67);
  stroke(ctx, "#ffb020", 4, 50, -72, 68, -80);
}

function playScene(ctx, who, clock, joy) {
  const c = WHO[who], p = mod(clock * 0.75, 1), kick = Math.max(0, 1 - Math.abs(p - 0.06) * 9), run = Math.sin(clock * 9) * 3;
  // goal
  ctx.globalAlpha = 0.75; for (let i = 0; i <= 5; i++) { stroke(ctx, "#fff", 1.2, 50 + i * 12, -92, 50 + i * 12, -8); stroke(ctx, "#fff", 1.2, 50, -92 + i * 16, 110, -92 + i * 16); } ctx.globalAlpha = 1;
  stroke(ctx, "#fff", 6, 48, -6, 48, -94, 112, -94, 112, -6);
  ctx.save(); ctx.translate(-46, -Math.abs(run) * 0.8);
  oval(ctx, "rgba(20,60,30,.25)", 2, 2 + Math.abs(run) * 0.8, 38, 6);
  limb(ctx, c.trouser, "#fff", 15, -11, -52, -20, -30, -26, -8); poly(ctx, "#ffb020", -40, -2, -18, -2, -18, -13, -30, -13);
  const f = kick * 24; stroke(ctx, c.trouser, 15, 11, -52, 18 + f * 0.5, -32, 16 + f, -12 - f * 0.55); oval(ctx, "#ffb020", 22 + f, -7 - f * 0.55, 11, 6.5, -kick * 0.5);
  limb(ctx, c.dark, c.skin, 12, -20, -92, -42, -92, -46 + kick * 8, -112); limb(ctx, c.dark, c.skin, 12, 20, -92, 42, -84, 42, -64 - kick * 24);
  box(ctx, c.dark, -27, -108, 54, 58, 18); box(ctx, c.shirt, -25, -108, 50, 56, 17); rich(ctx, "7", 0, -80, { size: 24, weight: 800, color: "#fff" });
  head(ctx, 0, -132, 27, who, joy || kick ? "happy" : "wow", kick * -0.12);
  ctx.restore();
  const bx = -16 + p * 100, by = -12 - Math.sin(Math.PI * Math.min(1, p * 1.15)) * 46;
  oval(ctx, "rgba(20,60,30,.22)", bx, 2, 11, 3.5);
  ctx.save(); ctx.translate(bx, by); ctx.rotate(p * 9); oval(ctx, "#39406b", 0, 0, 13); oval(ctx, "#fff", 0, 0, 11.6);
  star(ctx, "#39406b", 0, 0, 5.4, 0.8); for (let i = 0; i < 5; i++) oval(ctx, "#39406b", 9.6 * Math.cos((i * TAU) / 5 - 0.94), 9.6 * Math.sin((i * TAU) / 5 - 0.94), 2.4); ctx.restore();
}

function bathScene(ctx, who, clock, joy) {
  const c = WHO[who];
  stroke(ctx, "#c3ccda", 5, 86, -44, 86, -176, 60, -190); poly(ctx, "#c3ccda", 40, -180, 70, -196, 74, -184, 50, -170);
  for (let i = 0; i < 9; i++) { const p = mod(clock * 1.3 + i / 9, 1); ctx.globalAlpha = 0.8 * (1 - p); stroke(ctx, "#4fb4e8", 3, 54 - p * 26 + (i % 3) * 7 - 7, -170 + p * 86, 52 - p * 28 + (i % 3) * 7 - 7, -162 + p * 86); } ctx.globalAlpha = 1;
  oval(ctx, c.skin, 0, -88, 30, 26);
  limb(ctx, c.skin, c.skin, 12, -25, -92, -50, -106, -40, -128 + Math.sin(clock * 6) * 5);
  head(ctx, 0, -124, 27, who, joy ? "happy" : "calm", Math.sin(clock * 3) * 0.06);
  for (const [x, y, q] of [[-18, -150, 10], [-2, -156, 13], [15, -151, 10], [4, -166, 8]]) { oval(ctx, "#fff", x, y, q); oval(ctx, "rgba(150,215,255,.45)", x + q * 0.2, y + q * 0.25, q * 0.6); }
  ctx.fillStyle = fade(ctx, -84, -14, "#ffffff", "#d5e4f2"); rr(ctx, -98, -82, 196, 66, [10, 10, 44, 44]); ctx.fill();
  for (let i = 0; i < 12; i++) { const x = -84 + i * 15.3, q = 10 + rnd(i, 31) * 6; oval(ctx, "#fff", x, -84 - rnd(i, 32) * 5, q); oval(ctx, "rgba(150,215,255,.4)", x + 2, -82 - rnd(i, 32) * 5, q * 0.6); }
  box(ctx, "#fff", -106, -82, 212, 11, 6); for (const k of [-1, 1]) oval(ctx, "#f2b632", k * 62, -9, 9, 10);
  const y = -98 + Math.sin(clock * 2.2) * 2.5; oval(ctx, "#ffd23e", 60, y, 16, 11); oval(ctx, "#ffd23e", 70, y - 14, 9); poly(ctx, "#ff8a2b", 77, y - 16, 87, y - 12, 77, y - 10); oval(ctx, "#3b281d", 72, y - 16, 1.7);
  for (let i = 0; i < 5; i++) { const p = mod(clock * 0.22 + i / 5, 1); ctx.globalAlpha = 1 - p; arc(ctx, "#fff", 2, -92 + i * 36 + Math.sin(clock + i) * 6, -92 - p * 104, 4 + i, 0, TAU); } ctx.globalAlpha = 1;
}

function readScene(ctx, who, clock, joy) {
  const c = WHO[who];
  const glow = ctx.createRadialGradient(-84, -150, 6, -84, -150, 88); glow.addColorStop(0, "rgba(255,238,160,.95)"); glow.addColorStop(1, "rgba(255,238,160,0)"); ctx.fillStyle = glow; ctx.fillRect(-172, -238, 176, 176);
  stroke(ctx, "#8d6a4a", 5, -84, -14, -84, -134); oval(ctx, "#8d6a4a", -84, -13, 20, 6); poly(ctx, "#ffb84d", -108, -132, -60, -132, -70, -166, -98, -166);
  box(ctx, "#2f9e8a", -64, -146, 128, 124, [36, 36, 10, 10]); box(ctx, "#43b8a2", -52, -136, 104, 90, 26);
  for (const k of [-1, 1]) { box(ctx, "#2f9e8a", k * 62 - 15, -84, 30, 66, 13); oval(ctx, "#47bfa9", k * 62, -80, 14, 8); }
  box(ctx, "#53c9b3", -50, -58, 100, 32, 10);
  for (const k of [-1, 1]) { limb(ctx, c.trouser, "#fff", 15, k * 14, -52, k * 24, -44, k * 20, -16); oval(ctx, "#ff8a5c", k * 22, -10, 12, 7); }
  box(ctx, "#b8a4f2", -27, -108, 54, 58, 18);
  head(ctx, 0, -130, 27, who, joy ? "happy" : "calm", 0.05 + Math.sin(clock) * 0.03);
  for (const k of [-1, 1]) limb(ctx, "#a48fe6", c.skin, 12, k * 23, -94, k * 42, -78, k * 31, -72);
  poly(ctx, "#e8505f", -40, -92, 0, -84, 40, -92, 40, -58, 0, -50, -40, -58); poly(ctx, "#fff", -35, -92, 0, -86, 0, -56, -35, -63); poly(ctx, "#f4f1e6", 35, -92, 0, -86, 0, -56, 35, -63);
  for (const k of [-1, 1]) for (let i = 0; i < 3; i++) stroke(ctx, "#c4c0d6", 1.6, k * 29, -84 + i * 7, k * 7, -80 + i * 7);
}

/** The picture of what the child is doing now, in the lower left. */
function drawTheatre(ctx, s, g, top) {
  const avail = g.house.y - (g.tall ? g.tab.y : top);
  const act = s._act;
  const half = g.small ? 116 : 150;
  const k = Math.min(g.colW / (half * 2), avail / (H + 4));
  if (k < 0.2) return;
  const roof = ROOM[act] && avail > k * (H + (ROOM[act] === "school" ? 112 : 62));
  const t = shown(s), night = nightOf(t), clock = s._clock, joy = !!s._party;
  const who = WHO[s.friend] ? s.friend : "na";
  const pop = 1 + 0.05 * Math.sin(Math.min(1, s._pop) * Math.PI);
  ctx.save();
  ctx.translate(g.house.x, g.house.y);
  ctx.scale(k, k * pop);
  const kind = ROOM[act];
  if (kind) {
    oval(ctx, "rgba(20,40,30,.25)", 0, 0, half * 1.02, 9);
    if (roof) {
      const [ra, rb] = kind === "school" ? ["#6aa1ee", "#467fd3"] : ["#f58a6c", "#dd6048"];
      if (kind === "school") { stroke(ctx, "#8d97b5", 4, 0, -H - 46, 0, -H - 104); const f = Math.sin(clock * 3) * 3; ctx.fillStyle = "#da251d"; ctx.beginPath(); ctx.moveTo(2, -H - 104); ctx.quadraticCurveTo(24, -H - 108 + f, 48, -H - 103 - f); ctx.lineTo(48, -H - 73 - f); ctx.quadraticCurveTo(24, -H - 78 + f, 2, -H - 74); ctx.fill(); star(ctx, "#ffde3b", 25, -H - 90, 9); }
      else { box(ctx, "#c9705a", half * 0.5, -H - 62, 24, 40, 3); for (let i = 0; i < 3; i++) { const p = mod(clock * 0.25 + i / 3, 1); ctx.globalAlpha = 0.5 * (1 - p); oval(ctx, "#fff", half * 0.5 + 12 + p * 16, -H - 68 - p * 34, 6 + p * 9); } ctx.globalAlpha = 1; }
      ctx.fillStyle = fade(ctx, -H - 50, -H + 4, ra, rb); ctx.beginPath(); ctx.moveTo(-half - 8, -H + 6); ctx.lineTo(-half * 0.8, -H - 48); ctx.lineTo(half * 0.8, -H - 48); ctx.lineTo(half + 8, -H + 6); ctx.closePath(); ctx.fill();
      for (let i = 1; i < 4; i++) stroke(ctx, "rgba(255,255,255,.28)", 3, -half + i * 6 - 4, -H + 4 - i * 13, half - i * 6 + 4, -H + 4 - i * 13);
    }
    ctx.save(); rr(ctx, -half, -H, half * 2, H, roof ? [0, 0, 8, 8] : 14); ctx.clip();
    room(ctx, kind, half, t);
    if (kind === "bed") bedScene(ctx, who, act, clock, joy && act !== "sleep");
    else if (kind === "kitchen") mealScene(ctx, who, act, clock, joy);
    else if (kind === "school") schoolScene(ctx, who, clock, joy);
    else if (kind === "bath") bathScene(ctx, who, clock, joy);
    else readScene(ctx, who, clock, joy);
    if (kind !== "school" && kind !== "bath") puppy(ctx, half - 40, -3, 0.95, kind === "bed" && act !== "wake", clock);
    if (night > 0.3 && kind === "bed") { ctx.fillStyle = `rgba(24,28,92,${0.2 * night})`; ctx.fillRect(-half, -H, half * 2, H); }
    ctx.restore();
    if (!roof) { rr(ctx, -half, -H, half * 2, H, 14); ctx.strokeStyle = "#fff"; ctx.lineWidth = 5; ctx.stroke(); }
  } else { playScene(ctx, who, clock, joy); puppy(ctx, -half + 18, 2, 0.75, false, clock); }
  ctx.restore();
}

// ---------- small pictures of the day's activities, about 2×2 units around the middle ----------
function icon(ctx, act, x, y, r) {
  ctx.save(); ctx.translate(x, y); ctx.scale(r, r);
  if (act === "wake") { oval(ctx, "#ffb52e", 0, 0.25, 0.55); for (let i = 0; i < 7; i++) { const a = Math.PI + (i * Math.PI) / 6; stroke(ctx, "#ffb52e", 0.12, 0.72 * Math.cos(a), 0.25 + 0.72 * Math.sin(a), 0.92 * Math.cos(a), 0.25 + 0.92 * Math.sin(a)); } box(ctx, "#7cc36a", -0.9, 0.35, 1.8, 0.45, 0.15); }
  else if (act === "breakfast") { oval(ctx, "#fff", 0, 0.2, 0.9, 0.55); oval(ctx, "#dfe5f3", 0, 0.25, 0.7, 0.38); oval(ctx, "#fffdf5", -0.08, 0.1, 0.62, 0.4); oval(ctx, "#ffbd2e", -0.05, 0.03, 0.27, 0.2); oval(ctx, "#ffe08a", -0.13, -0.03, 0.09, 0.06); }
  else if (act === "school") { arc(ctx, "#c23a4a", 0.14, 0, -0.55, 0.26, Math.PI, 0); box(ctx, "#ef5a68", -0.62, -0.58, 1.24, 1.38, 0.36); box(ctx, "#ffd05a", -0.42, 0.12, 0.84, 0.48, 0.12); box(ctx, "#c23a4a", -0.62, -0.12, 1.24, 0.13); box(ctx, "#fff", -0.1, -0.17, 0.2, 0.24, 0.05); }
  else if (act === "lunch" || act === "dinner") { const [a, b] = act === "lunch" ? ["#4f8fe0", "#fffdf2"] : ["#ef7d6a", "#8fd18a"]; stroke(ctx, "#8f5a2c", 0.1, 0.1, -0.1, 0.8, -0.85); stroke(ctx, "#8f5a2c", 0.1, 0.25, -0.1, 0.95, -0.7); oval(ctx, b, 0, -0.12, 0.62, 0.36); ctx.fillStyle = a; ctx.beginPath(); ctx.arc(0, -0.05, 0.8, 0, Math.PI); ctx.fill(); box(ctx, a, -0.32, 0.62, 0.64, 0.2, 0.06); box(ctx, "rgba(255,255,255,.4)", -0.6, 0.12, 1.2, 0.1, 0.05); }
  else if (act === "nap" || act === "sleep") { if (act === "sleep") { ctx.fillStyle = "#ffd75e"; ctx.beginPath(); ctx.arc(-0.05, 0.05, 0.78, 0.55, 4.9); ctx.quadraticCurveTo(-0.35, 0.35, 0.62, 0.45); ctx.fill(); } else { box(ctx, "#8ea4ff", -0.85, 0.05, 1.7, 0.65, 0.28); box(ctx, "#fff", -0.7, -0.2, 1, 0.5, 0.22); } rich(ctx, "z", 0.4, -0.42, { size: 0.85, min: 0.5, weight: 800, color: "#7a6be0" }); }
  else if (act === "play") { oval(ctx, "#39406b", 0, 0, 0.85); oval(ctx, "#fff", 0, 0, 0.77); star(ctx, "#39406b", 0, 0, 0.34, 0.8); for (let i = 0; i < 5; i++) { const a = (i * TAU) / 5 - 0.94; oval(ctx, "#39406b", 0.62 * Math.cos(a), 0.62 * Math.sin(a), 0.16); } }
  else if (act === "bath") { box(ctx, "#fff", -0.85, 0, 1.7, 0.7, [0.1, 0.1, 0.45, 0.45]); box(ctx, "#cfdcec", -0.92, -0.04, 1.84, 0.16, 0.08); for (const [a, b, q] of [[-0.5, -0.18, 0.24], [-0.1, -0.3, 0.32], [0.38, -0.2, 0.26], [0.1, -0.68, 0.14]]) { oval(ctx, "#7fd0f5", a, b, q); oval(ctx, "#e4f7ff", a - q * 0.2, b - q * 0.25, q * 0.6); } }
  else { poly(ctx, "#e8505f", -0.95, -0.5, 0, -0.32, 0.95, -0.5, 0.95, 0.55, 0, 0.72, -0.95, 0.55); poly(ctx, "#fff", -0.82, -0.52, 0, -0.36, 0, 0.55, -0.82, 0.4); poly(ctx, "#eeeadd", 0.82, -0.52, 0, -0.36, 0, 0.55, 0.82, 0.4); for (const k of [-1, 1]) for (const q of [-0.2, 0.08]) stroke(ctx, "#b5b1cc", 0.07, k * 0.65, q, k * 0.2, q + 0.1); }
  ctx.restore();
}

function missionIcon(ctx, id, x, y, r) {
  ctx.save(); ctx.translate(x, y); ctx.scale(r, r);
  if (id === "day") { ctx.save(); ctx.beginPath(); ctx.rect(-1, -1, 1, 2); ctx.clip(); for (let i = 0; i < 8; i++) { const a = (i * TAU) / 8 + 0.2; stroke(ctx, "#ffae1a", 0.13, 0.7 * Math.cos(a), 0.7 * Math.sin(a), 0.92 * Math.cos(a), 0.92 * Math.sin(a)); } oval(ctx, "#ffc42e", 0, 0, 0.56); ctx.restore(); ctx.save(); ctx.beginPath(); ctx.rect(0, -1, 1, 2); ctx.clip(); oval(ctx, "#5668c9", 0, 0, 0.62); star(ctx, "#ffe07a", 0.28, -0.12, 0.2); ctx.restore(); }
  else if (id === "read") { oval(ctx, "#fff", 0, 0, 0.82); arc(ctx, "#f2a62a", 0.17, 0, 0, 0.78, 0, TAU); stroke(ctx, BLUE, 0.17, 0, 0, 0.3, 0.16); stroke(ctx, RED, 0.12, 0, 0, 0, -0.52); }
  else if (id === "span") { box(ctx, "#a4683a", -0.62, -0.85, 1.24, 0.2, 0.08); box(ctx, "#a4683a", -0.62, 0.65, 1.24, 0.2, 0.08); poly(ctx, "#d7efff", -0.46, -0.65, 0.46, -0.65, 0.08, 0, 0.46, 0.65, -0.46, 0.65, -0.08, 0); poly(ctx, "#ffb02e", -0.27, -0.38, 0.27, -0.38, 0.03, 0.02, -0.03, 0.02); poly(ctx, "#ffb02e", -0.38, 0.62, 0.38, 0.62, 0, 0.22); }
  else { ctx.rotate(-0.25); poly(ctx, "#4cc27f", 0, -0.92, 0.62, -0.1, 0, 0.35, -0.62, -0.1); poly(ctx, "#ffd23e", 0, -0.92, 0.62, -0.1, 0, -0.1); poly(ctx, "#ff8a5c", 0, 0.35, 0.62, -0.1, 0, -0.1); stroke(ctx, "#8a6a55", 0.08, 0, 0.35, 0.3, 0.65, 0.02, 0.92); }
  ctx.restore();
}

// ---------- cards, buttons and the ribbon ----------
const TABS = ["day", "read", "span", "free"];
function tabs(g) {
  const gap = g.small ? 3 : 7;
  const w = g.small ? 40 : (g.colW - gap * 3) / 4;
  return TABS.map((id, i) => ({ id, x: g.pad + i * (w + gap), y: g.tab.y, w, h: g.tab.h }));
}

/** How far the card and the answers under it reach: everything on the left is stacked from this. */
function column(s, g) {
  const list = choices(s);
  const q = quest(s);
  const sm = g.small;
  let h = sm ? 72 : 104;
  if (s.mission === "read" && q) h = sm ? 40 : 70;
  if (s.mission === "span" && q) h = sm ? 66 : 122;
  if (s.mission === "free" || !q) h = sm ? 52 : 88;
  const card = { ...g.card, h };
  const ph = sm ? 33 : 48, gap = sm ? 4 : 8;
  let y = card.y + h + (sm ? 5 : 10);
  const pills = list.map(c => { const b = { ...c, x: g.pad, y, w: g.colW, h: ph }; y += ph + gap; return b; });
  // the little theatre keeps its place while the answers come and go
  const rows = s.mission === "day" && q ? 0 : s.mission === "free" ? 1 : 3;
  return { card, pills, bottom: card.y + h + (sm ? 5 : 12) + rows * (ph + gap) };
}

const panelBox = (ctx, x, y, w, h, r, fill = "rgba(255,255,255,.96)") => {
  ctx.save(); ctx.shadowColor = "rgba(20,25,70,.28)"; ctx.shadowBlur = 12; ctx.shadowOffsetY = 3; box(ctx, fill, x, y, w, h, r); ctx.restore();
};

function drawTabs(ctx, s, g) {
  for (const b of tabs(g)) {
    const on = s.mission === b.id, hot = s._hover === `tab-${b.id}`;
    const up = hot && !on ? 2 : 0;
    panelBox(ctx, b.x, b.y - up, b.w, b.h, g.small ? 9 : 14, on ? "#fff3c9" : "rgba(255,255,255,.88)");
    if (on) { ctx.strokeStyle = "#f2a62a"; ctx.lineWidth = g.small ? 2 : 3; rr(ctx, b.x, b.y, b.w, b.h, g.small ? 9 : 14); ctx.stroke(); }
    const game = b.id !== "free";
    missionIcon(ctx, b.id, b.x + b.w / 2, b.y - up + (g.small ? (game ? 12.5 : 15) : 21), g.small ? 9.5 : 15);
    if (!g.small) rich(ctx, MISSIONS[b.id].short, b.x + b.w / 2, b.y - up + (game ? 42.5 : 45), { size: 12.5, maxW: b.w - 6 });
    // one star per level finished
    if (game) for (let l = 1; l <= 3; l++) {
      const won = s.done & bitOf(b.id, l);
      star(ctx, won ? "#ffb400" : "#d5d9ea", b.x + b.w / 2 + (l - 2) * (g.small ? 8.5 : 11), b.y - up + b.h - (g.small ? 5.5 : 7), g.small ? 4 : 4.8);
    }
  }
}

function drawCard(ctx, s, g, c) {
  const sm = g.small, q = quest(s), name = nameOf(s);
  const slide = 1 - easeOut(clamp((s._clock - (s._cardAt ?? -9)) / 0.45, 0, 1));
  const { x, w, h } = c, y = c.y;
  panelBox(ctx, x, y, w, h, sm ? 10 : 18);
  ctx.save(); rr(ctx, x, y, w, h, sm ? 10 : 18); ctx.clip(); ctx.translate(-slide * w * 0.5, 0); ctx.globalAlpha = 1 - slide * 0.8;
  const pad = sm ? 6 : 14, ic = sm ? 13 : 30;
  const pic = act => { box(ctx, "#eaf1ff", x + pad, y + pad, ic * 2, ic * 2, sm ? 7 : 14); icon(ctx, act, x + pad + ic, y + pad + ic, ic * 0.76); };
  const tx = x + pad + ic * 2 + (sm ? 5 : 12), tw = x + w - tx - (sm ? 4 : 10);
  if (!q && s.mission !== "free") {
    star(ctx, "#ffb400", x + pad + ic, y + h / 2, ic * 1.05); star(ctx, "#ffdf70", x + pad + ic, y + h / 2, ic * 0.6);
    rich(ctx, s.mission === "day" ? `Hết một ngày!\n${name} ngủ ngon nhé.` : "Xong rồi!\nEm giỏi quá.", tx, y + h / 2, { size: sm ? 12.5 : 20, min: 9, maxW: tw, maxLines: sm ? 3 : 2, align: "left" });
  } else if (s.mission === "free") {
    const act = s._act; pic(act);
    rich(ctx, `${name} ${ACTS[act].doing}.`, tx, y + h / 2, { size: sm ? 12.5 : 20, maxW: tw, maxLines: 3, align: "left" });
  } else if (s.mission === "day") {
    pic(q.act);
    rich(ctx, sm ? ACTS[q.act].title : `${name} ${ACTS[q.act].does} lúc`, tx, y + (sm ? pad + ic : 30), { size: sm ? 13.5 : 18, weight: sm ? 800 : 600, maxW: tw, maxLines: 1, align: "left" });
    if (sm) rich(ctx, spoken(q.t, q.form), x + w / 2, y + 51, { size: 15.5, min: 10.5, maxW: w - 8, maxLines: 2, weight: 800, lineH: 1.12 });
    else rich(ctx, spoken(q.t, q.form), tx, y + 66, { size: 27, min: 16, maxW: tw, align: "left", weight: 800 });
  } else if (s.mission === "read") {
    rich(ctx, "Mấy giờ rồi?", x + w / 2, y + (sm ? 15 : 28), { size: sm ? 15 : 24, weight: 800, maxW: w - 8 });
    dots(ctx, s, x + w / 2, y + h - (sm ? 10 : 14), sm);
  } else {
    pic(q.act);
    rich(ctx, `${name} ${q.does}`, tx, y + (sm ? pad + 6 : 27), { size: sm ? 12 : 18, weight: 700, maxW: tw, maxLines: 1, align: "left" });
    rich(ctx, "bao lâu?", tx, y + (sm ? pad + 19.5 : 53), { size: sm ? 12.5 : 23, weight: 800, maxW: tw, align: "left" });
    const line = `từ ${spoken(q.from)}\nđến ${spoken(q.to)}`;
    rich(ctx, line, sm ? x + pad : tx, y + (sm ? 47.5 : 90), { size: sm ? 11.5 : 16.5, min: 8, weight: 600, maxW: sm ? w - pad * 2 + 3 : tw, maxLines: 2, align: "left" });
    if (!sm) dots(ctx, s, x + pad + ic, y + h - 16, true);
  }
  ctx.restore();
}

function dots(ctx, s, x, y, sm) {
  const n = tasks(s.mission, s.level), d = sm ? 13 : 20;
  for (let i = 0; i < n; i++) {
    const px = x + (i - (n - 1) / 2) * d, won = i < s.step || (i === s.step && s.ok);
    if (won) star(ctx, "#ffb400", px, y, sm ? 5.5 : 8); else { oval(ctx, i === s.step ? "#f2a62a" : "#d5d9ea", px, y, sm ? 3.4 : 5); if (i === s.step) oval(ctx, "#fff", px, y, sm ? 1.7 : 2.6); }
  }
}

function drawPill(ctx, s, g, b, i) {
  const hot = s._hover === b.id && !b.off, down = s._press === b.id;
  const shake = s._shake?.i === i && b.kind === "wrong" ? Math.sin(s._shake.t * 40) * 6 * (1 - s._shake.t / 0.5) : 0;
  const look = { plain: ["#ffffff", "#8fa6dc"], go: ["#1f9d6b", "#14704b"], right: ["#dcf7e6", "#1f9d6b"], wrong: ["#ffe6e4", "#e8837d"], guess: ["#fff0bf", "#f2a62a"] }[b.kind];
  ctx.save(); ctx.translate(shake, down ? 2 : hot ? -1.5 : 0);
  const r = Math.min(b.h / 2, 18);
  ctx.save(); ctx.shadowColor = "rgba(20,25,70,.3)"; ctx.shadowBlur = hot ? 12 : 7; ctx.shadowOffsetY = down ? 1 : 3;
  box(ctx, look[0], b.x, b.y, b.w, b.h, r); ctx.restore();
  ctx.strokeStyle = look[1]; ctx.lineWidth = hot || b.kind !== "plain" ? 2.4 : 1.6; rr(ctx, b.x + 1, b.y + 1, b.w - 2, b.h - 2, r); ctx.stroke();
  const size = g.small ? 13 : 20, mid = b.y + b.h / 2;
  const mark = b.kind === "right" || b.kind === "wrong" || b.id === "next";
  const room = mark ? (g.small ? 17 : 34) : 0;
  if (b.kind === "go") rich(ctx, b.text, b.x + b.w / 2 - (b.id === "next" ? room / 3 : 0), mid, { size: size + (g.small ? 0.5 : 1), weight: 800, color: "#fff", maxW: b.w - 14 });
  else rich(ctx, b.text, b.x + (b.w - room) / 2 + room * 0.1, mid, { size, min: 9.5, weight: 700, maxW: b.w - room - (g.small ? 6 : 20), maxLines: 1 });
  const mx = b.x + b.w - (g.small ? 13 : 26), q = g.small ? 4 : 7;
  if (b.id === "next") poly(ctx, "#fff", b.x + b.w / 2 + size * 1.35, mid - q * 1.1, b.x + b.w / 2 + size * 1.35 + q * 1.8, mid, b.x + b.w / 2 + size * 1.35, mid + q * 1.1);
  if (b.kind === "right") stroke(ctx, "#1f9d6b", q * 0.6, mx - q, mid, mx - q * 0.2, mid + q * 0.8, mx - q * 0.2, mid + q * 0.8, mx + q * 1.1, mid - q * 0.8);
  if (b.kind === "wrong") { stroke(ctx, "#d9483b", q * 0.55, mx - q * 0.8, mid - q * 0.8, mx + q * 0.8, mid + q * 0.8); stroke(ctx, "#d9483b", q * 0.55, mx + q * 0.8, mid - q * 0.8, mx - q * 0.8, mid + q * 0.8); }
  ctx.restore();
}

/** What the child says when nothing else is being said. */
function idle(s) {
  const q = quest(s), name = nameOf(s);
  if (s.mission === "free") return s.counting ? `Đếm từ ${spoken(s.start)}. Quay kim để xem đã qua bao lâu.` : `Quay kim để xem ${name} làm gì trong ngày. Chạm vào hình nhỏ ở dưới cũng được.`;
  if (!q) return s.level < 3 ? "Em làm được hết rồi! Thử mức khó hơn nhé?" : "Em làm được hết rồi! Thử trò khác nhé?";
  if (s.mission === "day") return s._drag?.moved ? "Trời đang đổi theo kim đồng hồ. Thả tay ra khi em thấy đúng giờ." : "Kéo Thỏ (kim dài) hoặc Rùa (kim ngắn) để quay đồng hồ.";
  if (s.mission === "read") return "Kim ngắn chỉ giờ, kim dài chỉ phút. Em chọn câu đúng nhé.";
  return s._moved || now(s) !== q.from ? `Quay kim tới ${spoken(q.to)}.` : `Em đoán trước đi! Rồi quay kim tới ${spoken(q.to)}.`;
}

function drawBand(ctx, s, g) {
  const { x, y, w, h } = g.band, sm = g.small;
  const m = !s._msg || s._drag?.moved ? { text: idle(s), tone: "plain", t: 1 } : s._msg;
  const fill = { plain: "rgba(255,255,255,.95)", good: "#dff8e8", hint: "#fff1cf" }[m.tone];
  const r = h / 2;
  panelBox(ctx, x, y, w, h, sm ? 12 : 20, fill);
  const hr = sm ? 11 : 17;
  ctx.save(); ctx.beginPath(); ctx.rect(x, y - 30, r * 3, h + 28); ctx.clip();
  head(ctx, x + r + (sm ? 3 : 10), y + h / 2 + 1, hr, s.friend, m.tone === "good" ? "happy" : m.tone === "hint" ? "wow" : "calm"); ctx.restore();
  const tx = x + r * 2 + (sm ? 7 : 26);
  const bump = 1 + 0.03 * Math.max(0, 1 - (m.t ?? 1) * 4);
  ctx.save(); ctx.translate(tx, y + h / 2); ctx.scale(bump, bump);
  rich(ctx, m.text, 0, 0.5, { size: sm ? 13 : 19, min: sm ? 9.5 : 13, weight: 600, maxW: x + w - tx - (sm ? 6 : 14), maxLines: 2, lineH: 1.18, align: "left" });
  ctx.restore();
}

const SHADES = { đêm: ["#232f6b", "#cdd6ff"], sáng: ["#9fdcff", "#1d4a73"], trưa: ["#ffe07a", "#7a5300"], chiều: ["#ffb98a", "#7c3a12"], tối: ["#6a5cab", "#f3edff"] };

/** Icons of the day's activities above the ribbon, pushed apart where they would overlap. */
function ribbonIcons(s, g) {
  const list = (s.mission === "free" ? life(s.level).filter((a, i, all) => all.findIndex(b => b.act === a.act) === i) : stops(s.level)).map(a => ({ ...a }));
  const { x, w } = g.rib, inner = g.small ? 6 : 14;
  const px = t => x + inner + (t / DAY) * (w - inner * 2);
  const size = g.small ? 11 : 20, need = size * 2 + (g.small ? 2 : 5);
  for (const a of list) a.px = a.at = px(a.t);
  for (let k = 0; k < 60; k++) for (let i = 1; i < list.length; i++) {
    const lack = need - (list[i].px - list[i - 1].px);
    if (lack > 0) { list[i].px += lack / 2; list[i - 1].px -= lack / 2; }
  }
  return { list, size, px, y: g.rib.y + (g.small ? 15 : 27) };
}

function drawRibbon(ctx, s, g) {
  const sm = g.small, { x, y, w, h } = g.rib;
  panelBox(ctx, x, y, w, h, sm ? 11 : 18);
  const { list, size, px, y: iy } = ribbonIcons(s, g);
  const bh = sm ? 14 : 22, by = y + h - bh - (sm ? 3 : 7);
  const mx = px(shown(s)), mr = sm ? 6.5 : 11;
  ctx.save(); rr(ctx, px(0), by, px(DAY) - px(0), bh, bh / 2); ctx.clip();
  for (const p of PERIODS) {
    const [fill, ink] = SHADES[p.name];
    ctx.fillStyle = fill; ctx.fillRect(px(p.from), by, px(p.to) - px(p.from) + 1, bh);
    if (p.to - p.from <= 60) continue;
    const lw = layout(ctx, p.name, sm ? 10 : 14, 1e4, 700).w / 2 + 2;
    let lx = (px(p.from) + px(p.to)) / 2; // beside the marker, never under it
    if (Math.abs(lx - mx) < lw + mr + 2) lx = mx + (mx > lx ? -1 : 1) * (lw + mr + 3);
    if (lx - lw >= px(p.from) && lx + lw <= px(p.to)) rich(ctx, p.name, lx, by + bh / 2 + 0.5, { size: sm ? 10 : 14, weight: 700, color: ink });
  }
  ctx.restore();
  const from = countFrom(s), t = shown(s);
  if (from != null) { // the same stretch of time, laid out straight
    const d = mod(t - from, DAY) > DAY - 0.5 ? 0 : mod(t - from, DAY), bar = sm ? 4 : 6;
    for (const [a, b] of from + d > DAY ? [[from, DAY], [0, from + d - DAY]] : [[from, from + d]]) box(ctx, GREEN, px(a), by - bar / 2, px(b) - px(a), bar, bar / 2);
    oval(ctx, "#fff", px(from), by, bar * 1.1); oval(ctx, GREEN, px(from), by, bar * 0.7);
  }
  const day = s.mission === "day";
  list.forEach((a, i) => {
    const won = day && i < s.step, cur = day && i === s.step, hot = s._hover === `stop-${i}`;
    stroke(ctx, "#b9c2de", sm ? 1 : 1.6, a.at, by, a.px, iy + size * 0.8);
    const r = size * (cur ? 1 + 0.07 * Math.sin(s._clock * 4) : hot ? 1.1 : 1);
    oval(ctx, won ? "#ffb400" : cur ? RED : "#c5cfea", a.px, iy, r);
    oval(ctx, won ? "#fff3c9" : cur ? "#fff" : "#eef2fc", a.px, iy, r - (sm ? 1.6 : 2.6));
    if (day && !won && !cur) ctx.globalAlpha = 0.5;
    icon(ctx, a.act, a.px, iy, size * 0.62); ctx.globalAlpha = 1;
    if (won) { star(ctx, "#c98600", a.px + size * 0.72, iy - size * 0.66, sm ? 5.2 : 9.5); star(ctx, "#ffc821", a.px + size * 0.72, iy - size * 0.66, sm ? 4 : 7.5); }
  });
  const night = nightOf(t);
  oval(ctx, "#fff", mx, by + bh / 2, mr + (sm ? 1.6 : 3)); oval(ctx, INK, mx, by + bh / 2, mr + (sm ? 0.3 : 0.8));
  oval(ctx, night > 0.5 ? "#fff3c4" : "#ffd23e", mx, by + bh / 2, mr * 0.8);
  if (night > 0.5) oval(ctx, INK, mx + mr * 0.35, by + bh / 2 - mr * 0.2, mr * 0.62);
}

function drawParty(ctx, s, g) {
  const p = s._party;
  if (!p) return;
  const k = g.small ? 0.55 : 1, t = p.t;
  if (p.big) for (let i = 0; i < 80; i++) {
    ctx.save(); ctx.globalAlpha = clamp(3.4 - t, 0, 1); ctx.fillStyle = ["#ff5d7a", "#ffc821", "#3d8bff", "#2fbf83", "#a678f5"][i % 5];
    ctx.translate(rnd(i, 1) * g.w + Math.sin(t * 3 + i) * 12, -20 + (t * (0.3 + rnd(i, 2) * 0.35) - rnd(i, 3) * 0.25) * g.h); ctx.rotate(t * 4 + i);
    if (i % 3) ctx.fillRect(-5 * k, -3 * k, 10 * k, 6 * k); else star(ctx, ctx.fillStyle, 0, 0, 7 * k); ctx.restore();
  }
  else for (let i = 0; i < 14; i++) {
    const q = clamp(t * 1.1 - rnd(i, 4) * 0.35, 0, 1); if (q <= 0 || q >= 1) continue;
    const a = (i / 14) * TAU, r = g.R * (0.95 + 0.3 * easeOut(q));
    star(ctx, i % 2 ? "#ffd23e" : "#fff", g.cx + r * Math.cos(a), g.cy + r * Math.sin(a), 11 * k * Math.sin(Math.PI * q));
  }
}

// ---------- where the pointer is ----------
const inside = (b, p, pad = 0) => p.x >= b.x - pad && p.x <= b.x + b.w + pad && p.y >= b.y - pad && p.y <= b.y + b.h + pad;

function hit(s, g, p) {
  const tab = tabs(g).find(b => inside(b, p, 1.5));
  if (tab) return { id: `tab-${tab.id}`, tab: tab.id };
  const pill = column(s, g).pills.find(b => inside(b, p, 2));
  if (pill) return { id: pill.id, pill: pill.id };
  if (inside(g.rib, p)) {
    const { list, size, y } = ribbonIcons(s, g);
    const i = list.findIndex(a => Math.abs(p.x - a.px) < size + 2 && Math.abs(p.y - y) < size + 5);
    return i < 0 ? null : { id: `stop-${i}`, stop: list[i] };
  }
  const r = Math.hypot(p.x - g.cx, p.y - g.cy);
  if (r > g.R * 1.04) return null;
  // the whole hand can be held; the grips sit at different distances, so one of them is always free
  const reach = Math.max(23, g.F * 0.15);
  const from = kind => {
    const a = (kind === "hour" ? hourAngle(s.hour, s.minute) : minuteAngle(s.minute));
    const e = polar(g, a, g.F * TIP[kind]), k = polar(g, a, g.F * GRIP[kind]);
    const [dx, dy] = [e.x - g.cx, e.y - g.cy], q = clamp(((p.x - g.cx) * dx + (p.y - g.cy) * dy) / (dx * dx + dy * dy), 0, 1);
    return Math.min(Math.hypot(p.x - g.cx - q * dx, p.y - g.cy - q * dy), Math.hypot(p.x - k.x, p.y - k.y) - gripR(g) * 0.8);
  };
  const [h, m] = [from("hour"), from("minute")];
  if (Math.min(h, m) > reach) return { id: "face" };
  const both = h < reach * 0.8 && m < reach * 0.8;
  return { id: both ? (r < g.F * 0.43 ? "hour" : "minute") : h < m ? "hour" : "minute", hand: true };
}

const angleAt = (g, p) => mod((Math.atan2(p.x - g.cx, g.cy - p.y) * 180) / Math.PI, 360);
const angleOf = (s, kind) => (kind === "hour" ? hourAngle(s.hour, s.minute) : minuteAngle(s.minute));

/** The sliders would answer a reading question, so they are away while one is open. */
const turnable = s => !(s.mission === "read" && quest(s));

mount({
  slug: "dong-ho",
  version: "1.0.0",
  title: "Xem đồng hồ",
  hint: "Kéo Thỏ (kim dài) hoặc Rùa (kim ngắn) để quay đồng hồ. Trời sáng, trời tối và bạn nhỏ cũng đổi theo. Chạm vào Thỏ để nhích một chút.",
  initialState,
  sanitize,
  transport: false,
  step(s, dt) {
    wake(s);
    s._clock += dt;
    const before = s._t;
    if (s._trip) {
      const q = s._trip;
      q.t = Math.min(1, q.t + dt / q.dur);
      s._t = q.from + q.d * easeIO(q.t);
      if (q.t >= 1 || now(s) !== s._judged) s._trip = null; // arrived, or the learner took over
    } else {
      let d = mod(now(s) - s._t, DAY);
      if (d > DAY / 2) d -= DAY;
      s._t = Math.abs(d) < 0.02 ? now(s) : s._t + d * (1 - Math.exp(-(s._drag ? 40 : 14) * dt));
    }
    s._drift += (s._t - before) * 0.55 + dt * 3;
    const act = actAt(s.level, Math.floor(shown(s) + 0.05) % DAY);
    if (act !== s._act) { s._act = act; s._pop = 0; }
    s._pop = Math.min(1, s._pop + dt * 3.5);
    if (s._msg) s._msg.t += dt;
    if (s._party && (s._party.t += dt) > (s._party.big ? 3.4 : 1.6)) s._party = null;
    if (s._shake && (s._shake.t += dt) > 0.5) s._shake = null;
    for (const key of ["_stuck", "_ring"]) if (s[key] > 0) s[key] = Math.max(0, s[key] - dt * 1.6);
  },
  controls: [
    { type: "select", key: "mission", label: "Trò chơi", options: Object.entries(MISSIONS).map(([value, m]) => ({ value, label: m.label })), onChange: (s, api) => start(s, api, s.mission) },
    { type: "select", key: "level", label: "Mức", options: Object.entries(LEVELS).map(([value, label]) => ({ value: Number(value), label })), onChange: (s, api) => start(s, api, s.mission) },
    {
      type: "custom", // the buttons of the scene, for the keyboard
      render(container, api) {
        const title = document.createElement("span");
        title.className = "row-head";
        const buttons = [0, 1, 2].map(i => {
          const b = document.createElement("button");
          b.type = "button";
          b.addEventListener("click", () => press(api.state, api, b.dataset.id));
          return b;
        });
        container.append(title, ...buttons);
        return () => {
          const s = api.state, list = choices(s), q = quest(s);
          container.hidden = !list.length;
          title.hidden = !q;
          title.textContent = s.mission === "span" ? "Em đoán: bao lâu?" : "Em đọc đồng hồ: mấy giờ rồi?";
          buttons.forEach((b, i) => {
            const c = list[i];
            b.hidden = !c;
            if (!c) return;
            b.dataset.id = c.id;
            b.textContent = { right: "✓ ", wrong: "✗ ", guess: "• " }[c.kind] ? { right: "✓ ", wrong: "✗ ", guess: "• " }[c.kind] + c.text : c.text;
            b.className = c.kind === "go" ? "primary" : "";
            b.disabled = !!c.off;
          });
        };
      },
    },
    { type: "heading", label: "Quay kim không cần kéo", visible: turnable },
    { type: "slider", key: "hour", label: "Giờ", min: 0, max: 23, step: 1, format: v => `${v} giờ`, visible: turnable, disabled: locked, onChange: wake, onCommit: turned },
    { type: "slider", key: "minute", label: "Phút", min: 0, max: 59, step: 1, format: v => `${v} phút`, visible: turnable, disabled: locked, onChange: wake, onCommit: turned },
    { type: "button", label: "Quay tới một chút (Thỏ nhảy)", visible: turnable, disabled: locked, action: (s, api) => nudge(s, api, s.level < 3 ? 5 : 1) },
    { type: "button", label: "Quay lùi một chút", visible: turnable, disabled: locked, action: (s, api) => nudge(s, api, s.level < 3 ? -5 : -1) },
    { type: "heading", label: "Tùy chỉnh" },
    { type: "select", key: "friend", label: "Bạn nhỏ", options: Object.entries(FRIENDS).map(([value, label]) => ({ value, label })) },
    { type: "select", key: "look", label: "Đồng hồ hình", options: Object.entries(LOOKS).map(([value, label]) => ({ value, label })) },
    { type: "checkbox", key: "minuteNumbers", label: "Hiện số phút 5, 10, 15… quanh viền" },
  ],
  readouts: [
    { label: "Đồng hồ điện tử", value: s => (secret(s) ? "? : ?" : digital(now(s))) },
    { label: "Đọc là", value: s => (secret(s) ? "?" : cap(spoken(now(s)))) },
    { label: "Đã qua", value: s => (countFrom(s) == null ? "–" : duration(between(countFrom(s), now(s)))) },
  ],
  pointer: {
    down(p, s, api, view) {
      wake(s);
      const g = geo(view), h = hit(s, g, p);
      if (!h) return false;
      s._down = h;
      s._press = h.id;
      if (!h.hand) return true;
      if (locked(s)) { s._stuck = 1; if (!s.ok) tell(s, "Kim đứng yên để em đọc giờ. Em chọn câu đúng nhé.", "hint"); return true; }
      s._trip = null;
      s._drag = { hand: h.id, off: angleOf(s, h.id) - angleAt(g, p), x: p.x, y: p.y, moved: false };
      return true;
    },
    move(p, s, api, view) {
      const d = s._drag;
      if (!d) return;
      if (!d.moved && Math.hypot(p.x - d.x, p.y - d.y) < 5) return;
      d.moved = true;
      const g = geo(view), a = angleAt(g, p);
      if (Math.hypot(p.x - g.cx, p.y - g.cy) < g.F * 0.1) { d.lost = true; return; } // over the axle the direction means nothing
      if (d.lost) { d.off = angleOf(s, d.hand) - a; d.lost = false; }
      const t = now(s);
      const u = d.hand === "minute" ? dragMinute(t, a + d.off) : dragHour(t, a + d.off);
      const from = countFrom(s), v = from == null ? u : holdAfter(from, t, u);
      setTime(s, v);
      if (v !== t && !secret(s)) api.sync(); // the sliders follow, unless they would give the time away
      if (v !== u) d.off = angleOf(s, d.hand) - a; // stopped at the start: turning back works at once
    },
    up(p, s, api, view) {
      const d = s._drag, h = s._down, g = geo(view);
      s._drag = s._down = s._press = null;
      if (d) {
        if (!d.moved) { // a tap: the rabbit hops a little, the turtle walks one hour
          if (hit(s, g, p)?.id === d.hand) nudge(s, api, d.hand === "hour" ? 60 : s.level < 3 ? 5 : 1);
          return;
        }
        const from = countFrom(s), t = now(s), u = settle(t, s.level);
        setTime(s, from == null ? u : holdAfter(from, t, u));
        return turned(s, api);
      }
      if (!h || hit(s, g, p)?.id !== h.id) return;
      if (h.tab) {
        const changed = s.mission !== h.tab;
        start(s, api, h.tab);
        if (changed) api.emit("param", { key: "mission", value: s.mission }, "param");
      } else if (h.pill) press(s, api, h.pill);
      else if (h.stop) {
        const { act, t, form = "main" } = h.stop;
        if (s.mission === "free") { setTime(s, t); const j = s._judged; travel(s); s._judged = j; turned(s, api); s._judged = now(s); }
        else tell(s, `${nameOf(s)} ${ACTS[act].does} lúc ${spoken(t, form)}.`);
      } else if (h.id === "face" && !locked(s)) tell(s, "Kéo Thỏ hoặc Rùa ở trên kim nhé.", "hint");
    },
    hover(p, s, api, view) {
      const h = s._on ? hit(s, geo(view), p) : null;
      s._hover = h?.id === "face" ? null : h?.id ?? null;
      const idleStop = h?.stop && s.mission !== "free";
      document.querySelector("canvas").style.cursor = !s._hover || (h.hand && locked(s)) ? "" : h.hand ? "grab" : idleStop ? "help" : "pointer";
    },
  },
  draw(ctx, s, view) {
    wake(s);
    const g = geo(view), col = column(s, g);
    ctx.save();
    drawSky(ctx, s, g, shown(s));
    drawTheatre(ctx, s, g, col.bottom);
    drawBase(ctx, s, g);
    drawClock(ctx, s, g);
    drawTabs(ctx, s, g);
    drawCard(ctx, s, g, col.card);
    col.pills.forEach((b, i) => drawPill(ctx, s, g, b, i));
    drawBand(ctx, s, g);
    drawRibbon(ctx, s, g);
    drawParty(ctx, s, g);
    ctx.restore();
  },
});
