import { mount, fmt, clamp } from "../../kit/v1/kit.js";
import {
  COLOURS, COLOUR_IDS, FACTORS, DIST, CO2, TEMP, SPEEDS, KEYS, CURVE_POINTS, TARGET, MISSIONS, T_DAMAGE,
  initialState, sanitize, settingOf, conditions, rate, rateNow, ceilings, curve, countOf, countedBy, lightAt, changes,
  axisValue, series, record, GUESSES, applyTool, heat, newSprig, canCount, startMission, nextCase, missionMet, doneKey,
  bestTemps, describeChange, explain,
} from "./model.js";

const FONT = 'system-ui, -apple-system, "Segoe UI", Roboto, sans-serif';
const TAU = Math.PI * 2;
const INK = "#22323a";
const SOFT = "#5c6b70";
const AMBER = "#ffb43a";
const GOOD = "#12734c";
const WARN = "#a8420c";
const PEN = "#2456c4";
const FACTOR_INK = ["#a86400", "#1f6fc2", "#c93a30"]; // light, CO₂, temperature
// what each bulb looks like: the glow, a leaf and the water under it. Leaves absorb red and blue
// light, so they look dark in it; they send green light back, so they look bright.
const LOOK = {
  white: { glow: "#ffeab8", leaf: "#4fb35b", water: "#7fc3c9", glass: "#fff6da" },
  red: { glow: "#ff5342", leaf: "#6a2b20", water: "#9c4644", glass: "#ff5a48" },
  blue: { glow: "#6d62ff", leaf: "#263f80", water: "#4d57c4", glass: "#7468ff" },
  green: { glow: "#3de873", leaf: "#58f583", water: "#3f9f74", glass: "#3ddc6e" },
};
const DARK = { leaf: "#153a2e", water: "#14343c" };
const MISSION_IDS = Object.keys(MISSIONS).filter(id => id !== "none");
const SHELF = [
  { id: "soda", name: "NaHCO₃", sub: "+0,1 %" },
  { id: "warm", name: "Nước ấm", sub: "+5 °C" },
  { id: "ice", name: "Đá lạnh", sub: "−5 °C" },
  { id: "water", name: "Thay nước", sub: "hết CO₂" },
  ...COLOUR_IDS.map(c => ({ id: `bulb-${c}`, colour: c, name: COLOURS[c].label, sub: "" })),
];
const AXES = {
  light: { tab: "Ánh sáng", name: "Cường độ ánh sáng (%), bằng 100 % khi đèn cách cây 20 cm", short: "Cường độ ánh sáng (%)", max: 100, ticks: 20 },
  co2: { tab: "CO₂", name: "Nồng độ NaHCO₃ trong nước (%), càng nhiều càng giàu CO₂", short: "Nồng độ NaHCO₃ (%)", max: 1, ticks: 0.2 },
  temp: { tab: "Nhiệt độ", name: "Nhiệt độ của nước (°C)", short: "Nhiệt độ của nước (°C)", max: 50, ticks: 10 },
  colour: { tab: "Màu đèn", name: "Màu bóng LED (bốn bóng cùng cường độ)", short: "Màu bóng LED", max: 3, ticks: 1 },
};
const GUESS_IDS = ["up", "same", "down"];
const Y_MAX = 64; // bubbles/min on the notebook's axis
const TUBE = 2.16; // height of the closed end of the tube above the stem, in units of the water above the stem
const GAS = 1.5 / 60; // the same units, per bubble: a full scale of 60 bubbles
const RISE = 1.4; // units per second

const easeOut = t => 1 - (1 - t) ** 3;
const smooth = t => t * t * (3 - 2 * t);
const rnd = (a, b) => { const v = Math.sin(a * 12.9898 + b * 78.233) * 43758.5453; return v - Math.floor(v); };
const hex = c => [1, 3, 5].map(i => parseInt(c.slice(i, i + 2), 16));
const mix = (a, b, t) => { const [p, q] = [hex(a), hex(b)]; return `rgb(${p.map((v, i) => Math.round(v + (q[i] - v) * t)).join(",")})`; };
const rgba = (c, a) => `rgba(${hex(c).join(",")},${a})`;

// ---------- layout ----------
function geo({ w, h }) {
  const small = w < 600 || h < 480;
  const u = small ? clamp(Math.min(w / 360, h / 385), 0.8, 1.6) : clamp(Math.min(w / 880, h / 750), 0.68, 1.6);
  const foot = small ? 12 : 18;
  const trayH = (small ? 72 : 116) * u;
  const strip = (small ? 29 : 46) * u; // the bench top in front of the beaker
  const bench = h - foot - trayH - strip;
  const pad = small ? 5 : 14;
  const left = (small ? 33 : 84) * u;
  const talk = { x: left, y: small ? 4 : 10, w: w - left - (small ? 80 : 146) * u, h: (small ? 40 : 56) * u };
  const x0 = (small ? 54 : 150) * u; // the stem: 0 cm of the ruler
  const bw = (small ? 98 : 232) * u;
  const noteX = x0 + bw / 2 + (small ? 5 : 24) * u;
  const row = { x: small ? pad : noteX, y: talk.y + talk.h + (small ? 4 : 8) * u, h: (small ? 23 : 36) * u };
  row.w = w - pad - row.x;
  const top = row.y + row.h + (small ? 4 : 9) * u;
  const H = bench - top;
  const bulbY = bench - 0.26 * H;
  const ls = small ? 0.44 * u : u; // lamp scale
  const note = { x: noteX, y: top, w: w - pad - noteX, h: bulbY - (small ? 21 : 46) * u - top };
  const surface = bench - (small ? 0.655 : 0.695) * H;
  const tip = bench - (small ? 0.445 : 0.465) * H;
  const cm = (w - x0 - 74 * ls - 4) / DIST.max; // px per cm along the ruler
  return {
    w, h, small, u, foot, trayH, strip, bench, pad, talk, row, top, H, x0, bw, note, bulbY, ls, surface, tip, cm,
    U: tip - surface, rim: surface - 0.06 * H, tubeW: (small ? 17 : 40) * u, aside: (small ? 29 : 72) * u,
    watch: { x: (small ? 22 : 62) * u, y: top + (small ? 21 : 24) * u, r: (small ? 16 : 41) * u },
    plantW: (small ? 21 : 54) * u, trayY: h - foot - trayH,
  };
}
const slotOf = (g, i) => {
  const gap = g.small ? 4 : 12, half = SHELF.length / 2, right = i >= half;
  const cw = (g.w - g.pad * 2 - gap) / SHELF.length;
  const x = g.pad + i * cw + (right ? gap : 0);
  return { x, y: g.trayY, w: cw, h: g.trayH, cx: x + cw / 2, base: g.trayY + g.trayH - (g.small ? 25 : 40) * g.u };
};
const lampX = (g, d) => g.x0 + d * g.cm;

const prevOf = s => s.points.at(-1) ?? null;
const pending = s => (prevOf(s) ? changes(prevOf(s), settingOf(s)).length : 0);
const needsSprig = s => s.damaged && s.temp < T_DAMAGE;

/** Buttons drawn in the scene. Each also exists in the panel. */
function buttons(s, g) {
  const out = [];
  const { small, u, row } = g;
  const r = (small ? 9.5 : 15) * u;
  MISSION_IDS.forEach((id, i) => {
    out.push({ id: `mission-${id}`, kind: "badge", mission: id, n: i + 1, x: g.w - g.pad - r - (MISSION_IDS.length - 1 - i) * (r * 2 + (small ? 4 : 9) * u), y: g.talk.y + r + 1, r });
  });
  out.push({ id: "watch", kind: "watch", x: g.watch.x - g.watch.r, y: g.watch.y - g.watch.r * 1.25, w: g.watch.r * 2, h: g.watch.r * 2.25 + (small ? 17 : 34) * u });
  // pages of the notebook
  const { note } = g;
  const th = (small ? 18 : 30) * u;
  const cw = (small ? 57 : 116) * u; // the theory switch
  const tw = Math.min((small ? 47 : 98) * u, (note.w - cw - 6) / KEYS.length);
  KEYS.forEach((k, i) => out.push({ id: `tab-${k}`, kind: "tab", axis: k, x: note.x + i * tw, y: note.y, w: tw, h: th }));
  out.push({ id: "theory", kind: "theory", x: note.x + note.w - cw, y: note.y, w: cw, h: th });
  // the row under the headline
  const pill = (id, text, x, w, more) => out.push({ id, kind: "pill", text, x, y: row.y, w, h: row.h, ...more });
  if (s._run) return out;
  if (needsSprig(s)) pill("sprig", "Thay cành rong mới", row.x + row.w / 2 - 85 * (small ? 0.8 : 1.1) * u, 170 * (small ? 0.8 : 1.1) * u, { tone: "#1c8a52" });
  else if (pending(s)) {
    const n = countOf(prevOf(s));
    const lead = small ? 0 : 118 * u, gap = (small ? 5 : 9) * u;
    const w = (row.w - lead - gap * 2) / 3;
    GUESS_IDS.forEach((v, i) => pill(`guess-${v}`, [`Nhiều hơn ${n}`, `Vẫn ${n}`, `Ít hơn ${n}`][i], row.x + lead + i * (w + gap), w, { guess: v, tone: ["#1c8a52", "#4f6470", "#c2551c"][i] }));
  } else if (s.mission === "case" && s.caseSolved) {
    const w = (small ? 78 : 130) * u;
    pill("next-case", "Cốc khác", row.x + row.w - w, w, { tone: "#7547c9" });
  }
  return out;
}
const inButton = (b, p, pad = 0) =>
  b.kind === "badge" ? Math.hypot(p.x - b.x, p.y - b.y) <= b.r + 5 : p.x >= b.x - pad && p.x <= b.x + b.w + pad && p.y >= b.y - pad && p.y <= b.y + b.h + pad;
const buttonAt = (s, g, p) => buttons(s, g).find(b => inButton(b, p, b.kind === "pill" ? 3 : 1));

const onLamp = (s, g, p) => {
  const x = lampX(g, s._d ?? s.distance), k = g.ls;
  return p.x > x - 20 * k - 6 && p.x < x + 72 * k + 6 && p.y > g.bulbY - 44 * k - 4 && p.y < g.bench + (g.small ? 12 : 20) * g.u;
};
const toolAt = (g, p) => SHELF.findIndex((_, i) => { const q = slotOf(g, i); return p.x >= q.x && p.x < q.x + q.w && p.y >= q.y - 4 && p.y < q.y + q.h; });
const overBeaker = (g, p) => p.x < g.x0 + g.bw / 2 + 26 * g.u && p.y > g.top && p.y < g.bench + g.strip * 0.8;
const overLamp = (s, g, p) => Math.abs(p.x - lampX(g, s._d)) < 74 * g.ls + 22 && p.y > g.bulbY - 80 * g.ls - 16 && p.y < g.bench + g.strip;
const accepts = (s, g, item, p) => (item.colour ? overLamp(s, g, p) : overBeaker(g, p));

/** Where the plot sits inside the notebook. */
function plotBox(g) {
  const { note, small, u } = g;
  return {
    l: note.x + (small ? 21 : 48) * u, r: note.x + note.w - (small ? 11 : 26) * u,
    t: note.y + (small ? 33 : 70) * u, b: note.y + note.h - (small ? 24 : 48) * u,
  };
}
function plotAt(g, axis) {
  const q = plotBox(g);
  const inset = axis === "colour" ? (q.r - q.l) / 8 : 0;
  return {
    ...q, X: v => q.l + inset + (v / AXES[axis].max) * (q.r - q.l - inset * 2),
    Y: n => q.b - (Math.min(n, Y_MAX) / Y_MAX) * (q.b - q.t),
  };
}
const pointAt = (s, g, p) => {
  const q = plotAt(g, s.axis);
  let best = null;
  for (const o of s.points) {
    const dist = Math.hypot(q.X(axisValue(o, s.axis)) - p.x, q.Y(countOf(o)) - p.y);
    if (dist < (g.small ? 13 : 12) && (!best || dist < best.dist)) best = { o, dist };
  }
  return best?.o ?? null;
};

// ---------- what the learner does ----------
// A state that arrives from the host is shown as it is and reports nothing.
function wake(s) {
  if (s._bub) return;
  s._clock = 0;
  s._d = s.distance;
  s._t = s.temp;
  s._lit = s.lamp ? Math.sqrt(lightAt(s.distance) / 100) : 0;
  s._tube = 1; // 1 = standing beside the stem, 0 = over it
  s._gas = prevOf(s) ? countOf(prevOf(s)) : 0;
  s._bub = [];
  s._phase = 0.6;
  s._seq = 0;
  s._say = "";
  s._sick = s.damaged ? 1 : 0;
  for (let i = 0; i < 120; i++) flow(s, 1 / 60); // the stream is already running
}

function bubble(s, counted) {
  s._seq++;
  s._bub.push({ y: 0, k: s._seq, r: 0.75 + 0.5 * rnd(s._seq, 7), counted });
}
function flow(s, dt) {
  if (!s._run && !s._settle) {
    s._phase += (rateNow(s).rate / 60) * s.speed * dt;
    while (s._phase >= 1) { s._phase--; bubble(s, false); }
  }
  const inTube = s._tube < 0.3;
  for (const b of s._bub) {
    b.y += RISE * (0.5 + 0.7 * Math.min(1, b.y)) * dt;
    const end = b.counted || inTube ? TUBE - s._gas * GAS : 1;
    if (b.y >= end) {
      b.gone = true;
      if (b.counted) s._gas++;
      else if (!inTube) (s._rings ??= []).push({ x: Math.sin(b.k * 2.4), t: 0 });
    }
  }
  s._bub = s._bub.filter(b => !b.gone);
}

/** A condition has just been changed by the learner's hand. */
function touch(s) {
  wake(s);
  s._say = "";
  s._party = null;
  s._tip = null;
  s.guess = "none";
  if (s._run || s._settle) {
    s._run = s._settle = null;
    s._gas = 0;
    for (const b of s._bub) b.counted = false;
    s._say = "Đang đếm mà đổi điều kiện thì con số không dùng được. Đổi xong rồi bấm đếm lại nhé.";
    s._tone = "warn";
  }
}

/** After a change: open the page of the notebook on which a fair comparison with the last count shows. */
function turnPage(s) {
  const list = prevOf(s) ? changes(prevOf(s), settingOf(s)) : [];
  if (list.length === 1) s.axis = list[0];
}

function startCount(s, api, guess) {
  wake(s);
  if (s._run || s._settle || !canCount(s)) return;
  s.guess = pending(s) ? guess : "none";
  s._say = "";
  s._party = null;
  s._tip = null;
  s._run = { wait: 0.5, t: 0, n: countOf(settingOf(s)), out: 0 };
  s._empty = s._gas;
  api.sync();
  api.emit("count-started", { guess: { none: 0, up: 1, same: 2, down: 3 }[s.guess] }, "action");
}

/** The minute is over: write the point down, explain it, check the guess and the mission. */
function finishCount(s, api) {
  const guess = s.guess;
  const { now, prev, again, changed } = record(s);
  const n = countOf(now);
  s.guess = "none";
  s._ink = { t: 0, from: n };
  let lead = "";
  s._tone = "plain";
  if (guess !== "none" && prev) {
    const right = GUESSES[guess] === Math.sign(n - countOf(prev));
    lead = right ? "Em đoán đúng! " : "Khác với em đoán! ";
    s._tone = right ? "good" : "warn";
    if (right && !again) api.emit("prediction-correct", { before: countOf(prev), count: n }, "goal");
  }
  const c = conditions(now);
  api.emit("rate-measured", {
    count: n, light: c.light, co2: c.co2, temp: c.temp, colour: COLOUR_IDS.indexOf(c.colour), limiting: rate(c).limiting, changed: changed.length,
  }, "result");
  s._say = lead + explain(prev, now);
  const id = s.mission;
  if (id === "case" && !s.caseSolved && missionMet(s, id)) {
    s.caseSolved = true;
    api.emit("limiter-found", { factor: KEYS.indexOf(changed[0]) + 1, before: countOf(prev), after: n, beaker: s.caseNo }, "goal");
    win(s, api, id, `Tìm ra rồi! ${explain(prev, now)}`);
  } else if (id === "record" && !s.doneRecord && missionMet(s, id)) {
    win(s, api, id, `Kỉ lục ${n} bọt! Đèn gần, bóng đỏ, đủ CO₂, nước ấm vừa: không thứ nào kìm cây dưới ${TARGET} nữa.`);
  } else if (id === "curve" && !s.doneCurve && missionMet(s, id)) {
    const [a, b] = bestTemps(s);
    win(s, api, id, `Cây thích nhất khoảng ${a === b ? a : `${a}–${b}`} °C. Lạnh hơn thì enzyme chậm, nóng quá thì enzyme hỏng nên bọt tụt rất nhanh.`);
  }
  api.sync();
}
function win(s, api, id, text) {
  s._say = text;
  s._tone = "good";
  s._party = { t: 0 };
  if (s[doneKey(id)]) return; // another beaker of mission 1
  s[doneKey(id)] = true;
  api.emit("mission-done", { mission: MISSION_IDS.indexOf(id) + 1 }, "goal");
}

function useTool(s, api, item, from) {
  wake(s);
  const i = SHELF.indexOf(item);
  s._act = { item, t: 0, from, done: false };
  if (item.colour) {
    if (s.colour === item.colour) { s._act = null; return hush(s, `Bóng ${COLOURS[item.colour].mid} đang ở trên đèn rồi.`); }
    touch(s);
    s.colour = item.colour;
    turnPage(s);
    api.sync();
    return api.emit("bulb-changed", { colour: COLOUR_IDS.indexOf(s.colour) }, "action");
  }
  const could = { ...s };
  if (!applyTool(could, item.id)) {
    s._act = null;
    return hush(s, { soda: "NaHCO₃ đã nhiều rồi, không thêm nữa.", warm: "Nước đã nóng 50 °C, không thêm nước ấm nữa.", ice: "Nước đã lạnh 5 °C, không thêm đá nữa.", water: "Nước trong cốc đã hết CO₂ rồi." }[item.id]);
  }
  touch(s);
  applyTool(s, item.id);
  turnPage(s);
  api.sync();
  api.emit("added", { tool: i + 1, co2: s.co2, temp: s.temp }, "action");
}
const hush = (s, text) => { s._say = text; s._tone = "plain"; };

function changeSprig(s, api) {
  touch(s);
  newSprig(s);
  s._new = 0;
  api.sync();
  api.emit("sprig-changed", {}, "action");
}
function anotherCase(s, api) {
  nextCase(s);
  touch(s);
  s._gas = countOf(prevOf(s));
  api.sync();
  api.emit("beaker-changed", { beaker: s.caseNo }, "action");
}
function pickMission(s, id) {
  touch(s);
  startMission(s, id);
  s._say = "";
  if (s.mission !== "none") s._gas = prevOf(s) ? countOf(prevOf(s)) : 0;
}
function pressButton(s, api, b) {
  if (b.kind === "watch") startCount(s, api, s.guess); // keeps a guess made in the panel
  else if (b.guess) startCount(s, api, b.guess);
  else if (b.id === "sprig") changeSprig(s, api);
  else if (b.id === "next-case") anotherCase(s, api);
  else if (b.axis) { s.axis = b.axis; s._tip = null; api.sync(); api.emit("param", { key: "axis", value: s.axis }, "param"); }
  else if (b.kind === "theory") { s.theory = !s.theory; api.sync(); api.emit("param", { key: "theory", value: s.theory }, "param"); }
  else if (b.mission) {
    pickMission(s, s.mission === b.mission ? "none" : b.mission);
    api.sync();
    api.emit("param", { key: "mission", value: s.mission }, "param");
  }
}

// ---------- drawing helpers ----------
const rr = (ctx, x, y, w, h, r) => { ctx.beginPath(); ctx.roundRect(x, y, w, h, r); };
const oval = (ctx, x, y, a, b = a, rot = 0) => { ctx.beginPath(); ctx.ellipse(x, y, a, b, rot, 0, TAU); ctx.fill(); };
const down = (ctx, y0, y1, ...stops) => { const q = ctx.createLinearGradient(0, y0, 0, y1); stops.forEach((c, i) => q.addColorStop(i / (stops.length - 1), c)); return q; };
const across = (ctx, x0, x1, ...stops) => { const q = ctx.createLinearGradient(x0, 0, x1, 0); stops.forEach((c, i) => q.addColorStop(i / (stops.length - 1), c)); return q; };
const line = (ctx, color, width, ...pts) => {
  ctx.strokeStyle = color; ctx.lineWidth = width; ctx.lineCap = ctx.lineJoin = "round";
  ctx.beginPath(); ctx.moveTo(pts[0], pts[1]);
  for (let i = 2; i < pts.length; i += 2) ctx.lineTo(pts[i], pts[i + 1]);
  ctx.stroke();
};
const font = (size, weight = 500) => `${weight} ${size}px ${FONT}`;
function txt(ctx, text, x, y, { size = 14, weight = 500, color = INK, align = "left", max = 0, halo = "" } = {}) {
  ctx.font = font(size, weight);
  if (max) while (size > 7 && ctx.measureText(text).width > max) ctx.font = font((size -= 0.5), weight);
  ctx.fillStyle = color; ctx.textAlign = align; ctx.textBaseline = "middle";
  if (halo) { ctx.strokeStyle = halo; ctx.lineWidth = size * 0.36; ctx.lineJoin = "round"; ctx.strokeText(text, x, y); }
  ctx.fillText(text, x, y);
  return size;
}
function wrap(ctx, text, max) {
  const lines = [];
  let cur = "";
  for (const word of text.split(" ")) {
    const next = cur ? `${cur} ${word}` : word;
    if (cur && ctx.measureText(next).width > max) { lines.push(cur); cur = word; } else cur = next;
  }
  return [...lines, cur];
}
/** Text wrapped into a box, made smaller until it fits, centred vertically. */
function block(ctx, text, x, y, w, h, { size, min = 8, weight = 600, color = INK }) {
  let lines, lh;
  for (; ; size -= 0.5) {
    ctx.font = font(size, weight);
    lines = wrap(ctx, text, w);
    lh = size * 1.24;
    if (lines.length * lh <= h || size <= min) break;
  }
  const y0 = y + h / 2 - ((lines.length - 1) * lh) / 2;
  lines.forEach((t, i) => txt(ctx, t, x, y0 + i * lh, { size, weight, color }));
}
function chip(ctx, text, cx, y, { size, bg, color = "#fff", x0 = 0, x1 = 1e9 }) {
  ctx.font = font(size, 700);
  const w = ctx.measureText(text).width + size * 1.1, h = size * 1.55;
  const x = clamp(cx - w / 2, x0, Math.max(x0, x1 - w));
  ctx.fillStyle = bg; rr(ctx, x, y - h / 2, w, h, h / 2); ctx.fill();
  txt(ctx, text, x + w / 2, y + size * 0.04, { size, weight: 700, color, align: "center" });
  return { x, w };
}

// ---------- the room: drawn once per size ----------
const cache = { key: "", canvas: null };
function backdrop(ctx, g) {
  const dpr = ctx.getTransform().a || 1;
  const key = `${g.w}x${g.h}x${dpr}`;
  if (cache.key !== key) {
    cache.key = key;
    cache.canvas = document.createElement("canvas");
    cache.canvas.width = Math.ceil(g.w * dpr);
    cache.canvas.height = Math.ceil(g.h * dpr);
    const c = cache.canvas.getContext("2d");
    c.scale(dpr, dpr);
    room(c, g, dpr);
  }
  ctx.drawImage(cache.canvas, 0, 0, g.w, g.h);
}
function room(c, g, dpr) {
  const { w, u, bench, small } = g;
  c.fillStyle = down(c, 0, bench, "#1b3a44", "#21454c", "#1a363d"); c.fillRect(0, 0, w, bench);
  // wallpaper: rows of small fern sprigs
  c.lineCap = "round";
  const step = (small ? 34 : 62) * u;
  for (let j = 0; j * step * 0.8 < bench; j++) for (let i = -1; i * step < w; i++) {
    const x = (i + (j % 2 ? 0.75 : 0.25)) * step, y = (j + 0.5) * step * 0.8, k = step / 62;
    c.save(); c.translate(x, y); c.scale(k, k); c.rotate((i + j) % 2 ? 0.35 : -0.35);
    c.strokeStyle = "rgba(150,205,195,.10)"; c.lineWidth = 1.8;
    c.beginPath(); c.moveTo(0, 14); c.lineTo(0, -14);
    for (let q = -2; q <= 2; q++) { c.moveTo(0, q * 5 + 3); c.lineTo(-7 + Math.abs(q), q * 5 - 3); c.moveTo(0, q * 5 + 3); c.lineTo(7 - Math.abs(q), q * 5 - 3); }
    c.stroke(); c.restore();
  }
  // shadows of the notebook and the headline, which never move
  const th = (small ? 18 : 30) * u;
  c.save();
  c.shadowColor = "rgba(0,0,0,.5)"; c.shadowOffsetY = small ? 3 * dpr : 8 * dpr; c.shadowBlur = (small ? 8 : 20) * dpr; c.fillStyle = "#21454c";
  rr(c, g.note.x, g.note.y + th, g.note.w, g.note.h - th, 8); c.fill();
  c.shadowOffsetY = 3 * dpr; c.shadowBlur = (small ? 6 : 14) * dpr;
  rr(c, g.talk.x, g.talk.y, g.talk.w, g.talk.h, (small ? 9 : 16) * u); c.fill();
  c.restore();
  // things at the back of the bench, only just visible in the dark
  const k = (small ? 0.42 : 1) * u, back = bench - 8 * k;
  const pot = (x, tall) => {
    c.fillStyle = "#173138";
    for (let i = 0; i < 9; i++) { c.save(); c.translate(x, back - 34 * k); c.rotate(-1.1 + i * 0.275); oval(c, 0, -tall * k * (0.5 + 0.1 * (i % 3)), 7 * k, tall * k * 0.5); c.restore(); }
    c.fillStyle = "#3b3a37"; c.beginPath(); c.moveTo(x - 24 * k, back - 40 * k); c.lineTo(x + 24 * k, back - 40 * k); c.lineTo(x + 17 * k, back); c.lineTo(x - 17 * k, back); c.fill();
    c.fillStyle = "#474440"; c.fillRect(x - 27 * k, back - 46 * k, 54 * k, 9 * k);
  };
  pot(w * 0.62, 60);
  [["#2f4a57", 74, 17], ["#523b3c", 82, 22], ["#3d5046", 68, 15], ["#5a4a33", 78, 19]].reduce((x, [color, bh, bwid]) => {
    c.fillStyle = color; c.fillRect(x, back - bh * k, bwid * k, bh * k);
    c.fillStyle = "rgba(255,240,200,.12)"; c.fillRect(x + 3 * k, back - (bh - 12) * k, (bwid - 6) * k, 3 * k); c.fillRect(x + 3 * k, back - (bh - 18) * k, (bwid - 6) * k, 2 * k);
    return x + (bwid + 1.5) * k;
  }, w * 0.8);
  // the bench
  const y0 = bench - 12 * k, y1 = bench + g.strip;
  c.fillStyle = down(c, y0, y1, "#5d3c25", "#8a5b36", "#96653d"); c.fillRect(0, y0, w, y1 - y0);
  for (let i = 0; i < 26; i++) {
    const y = y0 + (y1 - y0) * rnd(i, 1), x = rnd(i, 2) * w;
    line(c, `rgba(50,28,12,${0.1 + 0.14 * rnd(i, 3)})`, 1, x, y, x + (60 + 190 * rnd(i, 4)) * u, y + 1);
  }
  c.fillStyle = "rgba(255,226,170,.16)"; c.fillRect(0, y1 - 2, w, 2);
  // the drawer front with two trays let into it
  c.fillStyle = down(c, y1, g.h, "#4b2f1d", "#3a2416"); c.fillRect(0, y1, w, g.h - y1);
  const a = slotOf(g, 0), b = slotOf(g, 3), d = slotOf(g, 4), e = slotOf(g, 7), inset = small ? 3 : 8 * u;
  for (const [p, q] of [[a, b], [d, e]]) {
    c.fillStyle = down(c, g.trayY + inset, g.trayY + g.trayH, "#22140b", "#2f1c10"); rr(c, p.x, g.trayY + inset, q.x + q.w - p.x, g.trayH - inset * 1.6, small ? 7 : 14 * u); c.fill();
    c.strokeStyle = "rgba(255,214,150,.18)"; c.lineWidth = 1; c.stroke();
  }
}

// ---------- the beaker ----------
/** The sprig, worked out once: a fluffy tail of thin forked leaves, bushiest just above its growing tip. */
const LEAVES = Array.from({ length: 27 }, (_, i) => Array.from({ length: 11 }, (_, j) => {
  const t = clamp((i + (rnd(i, j) - 0.5) * 0.9) / 26, 0, 1); // 0 at the growing tip (at the bottom), 1 at the cut end
  const a = ((j + rnd(j, i) * 0.7) / 11) * TAU + i * 0.9;
  const tail = 0.5 + 0.5 * Math.sin(Math.PI * Math.min(1, 0.2 + t * 1.5)) * (t < 0.2 ? 1 : 1 - (t - 0.2) * 0.35);
  return { t, x: Math.cos(a), z: Math.sin(a), len: tail * (0.8 + 0.35 * rnd(i, j + 20)), curl: rnd(j, i + 3), side: 0 };
})).flat().concat(Array.from({ length: 11 }, (_, i) => Array.from({ length: 9 }, (_, j) => {
  const a = (j / 9) * TAU + i, t = i / 10; // a small side shoot
  return { t, x: Math.cos(a), z: Math.sin(a), len: 0.34 + 0.2 * Math.sin(Math.PI * t) + 0.08 * rnd(i, j), curl: rnd(j, i), side: 1 };
})).flat());

function drawPlant(ctx, s, g) {
  const { x0, small } = g;
  const y1 = g.bench - 0.045 * g.H, y0 = g.tip, len = y1 - y0, R = g.plantW;
  const look = LOOK[s.colour];
  const sick = s._sick, lit = s._lit;
  const lift = s._new == null ? 0 : (1 - easeOut(clamp(s._new, 0, 1))) * -g.H * 0.7;
  const leaf = mix(DARK.leaf, look.leaf, lit ? 0.3 + 0.7 * lit : 0);
  const ill = mix("#3a3020", s.colour === "white" ? "#a58a45" : look.leaf, lit ? 0.3 + 0.6 * lit : 0);
  const base = sick > 0.5 ? ill : leaf;
  const bend = t => Math.sin(Math.PI * t) * (Math.sin(t * 5) * R * 0.16 + Math.sin(s._clock * 0.7 + t * 3) * R * 0.05);
  // a point of the stem, or of the side shoot that leaves it half-way up
  const at = n => {
    if (!n.side) { const t = 0.02 + 0.9 * n.t; return [x0 + bend(t), y1 - t * len]; }
    const t = 0.4 + n.t * 0.3;
    return [x0 + bend(0.4) - n.t * R * 0.95 - Math.sin(s._clock * 0.8) * n.t * R * 0.05, y1 - t * len - n.t * n.t * len * 0.06];
  };
  ctx.save();
  ctx.translate(0, lift);
  ctx.lineCap = ctx.lineJoin = "round";
  const darker = c => c.replace(/\d+/g, v => Math.round(v * 0.6)), lighter = c => c.replace(/\d+/g, v => Math.min(255, Math.round(v * 1.2 + 14)));
  const draw = (pick, shade, width) => {
    ctx.strokeStyle = shade; ctx.lineWidth = width;
    ctx.beginPath();
    for (const n of LEAVES) {
      if (!pick(n)) continue;
      const [x, y] = at(n), r = R * n.len;
      const sway = Math.sin(s._clock * 0.9 + n.t * 5 + n.curl * 4) * R * 0.035;
      const ex = x + n.x * r + sway, ey = Math.min(y + n.z * r * 0.3 - r * (0.1 + 0.3 * n.curl) + sick * r * 0.7, y1 + R * 0.06);
      const mx = x + n.x * r * 0.6, my = y + n.z * r * 0.2 + r * 0.05;
      ctx.moveTo(x, y); ctx.quadraticCurveTo(mx, my, ex, ey);
      ctx.moveTo(mx, my - r * 0.06); ctx.lineTo(ex - n.x * r * 0.1, Math.min(ey + r * 0.2, y1 + R * 0.08));
    }
    ctx.stroke();
  };
  const w = small ? 0.9 : 1.7 * g.u;
  draw(n => n.z <= 0, darker(base), w * 1.15);
  ctx.strokeStyle = darker(base); ctx.lineWidth = small ? 2.2 : 4.6 * g.u;
  ctx.beginPath(); ctx.moveTo(x0, y1);
  for (let i = 1; i <= 12; i++) ctx.lineTo(x0 + bend(i / 12), y1 - (i / 12) * len);
  ctx.moveTo(...at({ side: 1, t: 0 })); ctx.lineTo(...at({ side: 1, t: 1 }));
  ctx.stroke();
  draw(n => n.z > 0 && n.curl < 0.55, base, w);
  draw(n => n.z > 0 && n.curl >= 0.55, lit ? lighter(base) : base, w);
  // tiny bubbles held by the leaves, more of them the faster the plant works
  const shine = Math.round((rateNow(s).rate / 60) * 34);
  ctx.fillStyle = "rgba(255,255,255,.85)";
  for (let i = 0; i < shine; i++) { const n = LEAVES[(i * 37) % 297], [x, y] = at(n); oval(ctx, x + n.x * R * n.len * 0.85, y + n.z * R * 0.2 - R * 0.1, (small ? 0.6 : 1.5) * (0.7 + rnd(i, 6) * 0.5)); }
  // the cut end, pale, where the bubbles come out
  ctx.fillStyle = lighter(lighter(base)); oval(ctx, x0, y0, small ? 1.8 : 4.4 * g.u, small ? 1.2 : 2.6 * g.u);
  // a little weight keeps the sprig down
  ctx.fillStyle = "#77848a"; rr(ctx, x0 - (small ? 6 : 13), y1 - (small ? 1 : 3), small ? 12 : 26, small ? 4 : 10, small ? 2 : 4); ctx.fill();
  ctx.restore();
}

function drawBeakerBack(ctx, s, g) {
  const { x0, bw, bench, surface, rim, small } = g;
  const l = x0 - bw / 2, r = x0 + bw / 2;
  const water = mix(DARK.water, LOOK[s.colour].water, 0.7 * s._lit);
  ctx.fillStyle = "rgba(0,0,0,.35)"; oval(ctx, x0, bench + 2, bw * 0.54, small ? 4 : 9);
  ctx.fillStyle = "rgba(190,230,235,.08)"; rr(ctx, l, rim, bw, bench - rim, [2, 2, bw * 0.09, bw * 0.09]); ctx.fill();
  ctx.save();
  ctx.globalAlpha = 0.86;
  ctx.fillStyle = across(ctx, l, r, mix(DARK.water, LOOK[s.colour].water, 0.35 * s._lit), water, mix(DARK.water, LOOK[s.colour].water, Math.min(1, 0.95 * s._lit)));
  rr(ctx, l + 2, surface, bw - 4, bench - surface - 2, [0, 0, bw * 0.08, bw * 0.08]); ctx.fill();
  ctx.restore();
  if (s.lamp) { // the beam goes on through the water
    ctx.save();
    rr(ctx, l + 2, surface, bw - 4, bench - surface - 2, [0, 0, bw * 0.08, bw * 0.08]); ctx.clip();
    ctx.globalCompositeOperation = "screen"; beamPath(ctx, s, g, 0.6);
    ctx.restore();
  }
  ctx.fillStyle = mix("#2b5560", LOOK[s.colour].glow, 0.35 * s._lit); oval(ctx, x0, surface, bw / 2 - 2, small ? 3 : 7);
}

function drawThermometer(ctx, s, g) {
  const { x0, bw, bench, H, small } = g;
  const x = x0 - bw * 0.385, y1 = bench - 0.075 * H, y0 = bench - 0.64 * H, r = small ? 3 : 6.5;
  ctx.fillStyle = "rgba(240,248,250,.88)"; rr(ctx, x - r, y0, r * 2, y1 - y0, r); ctx.fill();
  const span = y1 - y0 - r * 4, v = clamp(s._t / 50, 0, 1);
  ctx.fillStyle = "#d8362f"; oval(ctx, x, y1, r * 1.5); ctx.fillRect(x - r * 0.42, y1 - r - span * v, r * 0.84, span * v + r);
  ctx.fillStyle = "#6a7c82";
  for (let t = 0; t <= 50; t += 10) ctx.fillRect(x + r * 0.1, y1 - r - (span * t) / 50, r * 0.9, small ? 0.6 : 1);
}

function drawTube(ctx, s, g) {
  const { x0, tip, U, tubeW, small } = g;
  const x = x0 + g.aside * smooth(s._tube), l = x - tubeW / 2;
  const top = tip - TUBE * U, mouth = tip - 0.12 * U;
  const look = LOOK[s.colour];
  const gas = Math.min(s._gas, 62) * GAS * U;
  // arm that carries the tube along the rim
  const arm = g.rim - (small ? 5 : 12);
  line(ctx, "#7d8b90", small ? 2 : 4.5, x0 + g.bw / 2 - 2, g.rim + 4, x0 + g.bw / 2 - 2, arm, x0 - tubeW * 0.9, arm);
  ctx.fillStyle = mix("#1d4650", look.water, 0.75 * s._lit);
  rr(ctx, l + 1, top + gas, tubeW - 2, mouth - top - gas, gas < tubeW / 2 ? [tubeW / 2 - 1, tubeW / 2 - 1, 0, 0] : 0); ctx.fill();
  if (gas > 1) {
    ctx.fillStyle = "rgba(255,250,225,.30)";
    ctx.save(); rr(ctx, l + 1, top, tubeW - 2, mouth - top, [tubeW / 2, tubeW / 2, 0, 0]); ctx.clip(); ctx.fillRect(l, top, tubeW, gas); ctx.restore();
    line(ctx, "rgba(255,255,255,.85)", small ? 1 : 2, l + 2, top + gas, l + tubeW - 2, top + gas);
  }
  ctx.strokeStyle = "rgba(225,245,248,.75)"; ctx.lineWidth = small ? 1.2 : 2;
  ctx.beginPath(); ctx.moveTo(l, mouth); ctx.lineTo(l, top + tubeW / 2); ctx.arc(x, top + tubeW / 2, tubeW / 2, Math.PI, 0); ctx.lineTo(l + tubeW, mouth); ctx.stroke();
  for (let n = 10; n <= 60; n += 10) {
    const y = top + n * GAS * U, big = n % 20 === 0;
    ctx.fillStyle = "rgba(255,255,255,.75)"; ctx.fillRect(l + 1, y, tubeW * (big ? 0.3 : 0.18), small ? 0.7 : 1.4);
    if (big && !small) txt(ctx, String(n), l + tubeW * 0.36, y, { size: 10.5 * g.u, weight: 600, color: "rgba(255,255,255,.85)" });
  }
  ctx.fillStyle = "rgba(255,255,255,.35)"; ctx.fillRect(l + tubeW * 0.78, top + tubeW * 0.6, small ? 1 : 3, mouth - top - tubeW);
  ctx.fillStyle = "#c98f3a"; rr(ctx, l - (small ? 1.5 : 4), arm - (small ? 2.5 : 6), tubeW + (small ? 3 : 8), small ? 5 : 12, 2); ctx.fill();
  const n = s._run ? s._run.out : Math.round(s._gas);
  // no label on a tube that was emptied without a finished count
  if (s._run || s._settle || (s.points.length && n === countOf(prevOf(s)))) chip(ctx, small ? String(n) : `${n} bọt khí`, x, top - (small ? 9 : 15) * g.u, { size: (small ? 10.5 : 15) * g.u, bg: s._run ? AMBER : "rgba(255,248,230,.92)", color: INK, x0: small ? 42 : 0, x1: g.note.x - 2 });
}

function drawBubbles(ctx, s, g) {
  const { x0, tip, U, small } = g;
  const k = small ? 1.7 : 3.9 * g.u;
  ctx.lineWidth = small ? 0.8 : 1.3;
  for (const b of s._bub) {
    const spread = s._tube < 0.3 ? g.tubeW * 0.24 : g.tubeW * 0.36;
    const x = x0 + (Math.sin(b.k * 2.4) * 0.8 + Math.sin(s._clock * 7 + b.k) * 0.2) * spread * Math.min(1, b.y * 1.6);
    const y = tip - b.y * U, r = k * b.r * (0.8 + 0.25 * Math.min(1, b.y));
    ctx.fillStyle = "rgba(235,250,255,.38)"; ctx.strokeStyle = "rgba(255,255,255,.95)";
    ctx.beginPath(); ctx.arc(x, y, r, 0, TAU); ctx.fill(); ctx.stroke();
    if (!small) { ctx.fillStyle = "#fff"; oval(ctx, x - r * 0.32, y - r * 0.34, r * 0.26); }
  }
  for (const q of s._rings ?? []) {
    ctx.strokeStyle = `rgba(255,255,255,${0.7 * (1 - q.t)})`; ctx.lineWidth = 1;
    ctx.beginPath(); ctx.ellipse(x0 + q.x * g.tubeW * 0.3, g.surface, (3 + q.t * 14) * (small ? 0.5 : 1), (1 + q.t * 4) * (small ? 0.5 : 1), 0, 0, TAU); ctx.stroke();
  }
}

function drawBeakerFront(ctx, s, g) {
  const { x0, bw, bench, rim, small, u } = g;
  const l = x0 - bw / 2;
  ctx.strokeStyle = s._drag?.over && !s._drag.item?.colour ? AMBER : "rgba(214,240,245,.72)"; ctx.lineWidth = small ? 1.6 : 3;
  ctx.beginPath(); ctx.moveTo(l - (small ? 2 : 6), rim - (small ? 1 : 3)); ctx.lineTo(l, rim + (small ? 3 : 8)); ctx.lineTo(l, bench - bw * 0.09); ctx.quadraticCurveTo(l, bench, l + bw * 0.09, bench);
  ctx.lineTo(l + bw * 0.91, bench); ctx.quadraticCurveTo(l + bw, bench, l + bw, bench - bw * 0.09); ctx.lineTo(l + bw, rim); ctx.stroke();
  ctx.fillStyle = "rgba(255,255,255,.16)"; rr(ctx, l + bw * 0.045, rim + 0.1 * g.H, bw * 0.035, 0.5 * g.H, 4); ctx.fill();
  for (let i = 0; i < 4; i++) { ctx.fillStyle = "rgba(225,245,248,.5)"; ctx.fillRect(l + bw * (i % 2 ? 0.93 : 0.89), bench - (0.12 + i * 0.12) * g.H, bw * (i % 2 ? 0.05 : 0.09), small ? 0.8 : 1.6); }
  // what is in the water
  const size = (small ? 9.5 : 14.5) * u, y = bench + g.strip * (small ? 0.62 : 0.6);
  const hot = s.temp >= 35, cold = s.temp <= 15;
  const a = chip(ctx, `${fmt(s.temp, 0)} °C`, 0, y, { size, bg: hot ? "#c8352c" : cold ? "#2b72b8" : "#2c5a62", x0: small ? 3 : l });
  chip(ctx, `NaHCO₃ ${fmt(s.co2, 1)} %`, 0, y, { size, bg: "#2c5a62", x0: a.x + a.w + (small ? 3 : 8) });
}

// ---------- the lamp and its light ----------
function beamPath(ctx, s, g, strength = 0.62) {
  const x = lampX(g, s._d), y = g.bulbY, c = LOOK[s.colour].glow, slope = 0.17, open = 30 * g.ls;
  const beam = ctx.createLinearGradient(x, 0, 0, 0);
  for (let i = 0; i <= 8; i++) {
    const d = ((x / 8) * i) / g.cm;
    beam.addColorStop(i / 8, rgba(c, strength * Math.min(1, (DIST.min / Math.max(d, 11)) ** 2 * 0.62 + 0.06)));
  }
  ctx.fillStyle = beam;
  ctx.beginPath(); ctx.moveTo(x, y - open); ctx.lineTo(0, y - open - x * slope); ctx.lineTo(0, y + open + x * slope); ctx.lineTo(x, y + open); ctx.fill();
}
function drawLight(ctx, s, g) {
  if (!s.lamp) return;
  const { x0, small, ls } = g;
  const x = lampX(g, s._d), y = g.bulbY, c = LOOK[s.colour].glow;
  ctx.save();
  ctx.globalCompositeOperation = "screen";
  const R = (small ? 150 : 400) * g.u;
  const halo = ctx.createRadialGradient(x, y, 4, x, y, R);
  halo.addColorStop(0, rgba(c, 0.5)); halo.addColorStop(0.35, rgba(c, 0.16)); halo.addColorStop(1, rgba(c, 0));
  ctx.fillStyle = halo; ctx.fillRect(0, 0, g.w, g.bench + g.strip);
  // the beam spreads out, so the farther the plant, the less of it reaches the leaves
  beamPath(ctx, s, g);
  ctx.clip();
  for (let i = 0; i < 34; i++) { // dust drifting in the beam
    const px = ((rnd(i, 1) * g.w + s._clock * (3 + 6 * rnd(i, 2))) % g.w), py = y + (rnd(i, 3) - 0.5) * g.H * 0.6 + Math.sin(s._clock * 0.5 + i) * 6;
    if (px < x && px > x0 + g.bw / 2) { ctx.fillStyle = rgba(c, 0.25 + 0.35 * rnd(i, 4)); oval(ctx, px, py, (small ? 0.6 : 1.2) * (0.6 + rnd(i, 5))); }
  }
  ctx.restore();
}

function bulbShape(ctx, colour, on, k = 1) {
  const look = LOOK[colour];
  ctx.save(); ctx.scale(k, k);
  if (on) { ctx.shadowColor = look.glow; ctx.shadowBlur = 26; }
  const q = ctx.createRadialGradient(-4, -4, 1, 0, 0, 15);
  q.addColorStop(0, on ? "#fff" : mix(look.glass.length === 7 ? look.glass : "#ffffff", "#ffffff", 0.55)); q.addColorStop(1, on ? look.glass : mix(look.glass, "#5a5f66", 0.25));
  ctx.fillStyle = q; oval(ctx, 0, 0, 14);
  ctx.shadowColor = "transparent";
  ctx.restore();
}
function drawLamp(ctx, s, g) {
  const k = g.ls, x = lampX(g, s._d), floor = (g.bench + (g.small ? 3 : 7) * g.u - g.bulbY) / k;
  const grab = s._drag?.lamp, hot = s._hover === "lamp" || grab || (s._drag?.over && s._drag.item?.colour);
  ctx.save();
  ctx.translate(x, g.bulbY);
  ctx.scale(k, k);
  ctx.fillStyle = "rgba(0,0,0,.35)"; oval(ctx, 34, floor + 1, 48, 7);
  line(ctx, "#8d8f92", 9, 36, floor - 8, 36, 4);
  line(ctx, "rgba(255,255,255,.35)", 2, 34, floor - 10, 34, 20);
  ctx.fillStyle = down(ctx, floor - 16, floor, "#f0b94c", "#a96f1a"); rr(ctx, -4, floor - 15, 76, 15, [8, 8, 3, 3]); ctx.fill();
  ctx.fillStyle = s.lamp ? "#3fd07c" : "#7c3b34"; rr(ctx, 50, floor - 20, 15, 7, 3); ctx.fill();
  if (hot) { ctx.shadowColor = "#ffe2a0"; ctx.shadowBlur = 18; }
  ctx.fillStyle = down(ctx, -38, 38, "#ffd271", "#e8a22f", "#97600f");
  ctx.beginPath(); ctx.moveTo(2, -37); ctx.quadraticCurveTo(38, -30, 50, -13); ctx.lineTo(66, -11); ctx.quadraticCurveTo(72, 0, 66, 11); ctx.lineTo(50, 13); ctx.quadraticCurveTo(38, 30, 2, 37); ctx.closePath(); ctx.fill();
  ctx.shadowColor = "transparent";
  ctx.fillStyle = "rgba(255,255,255,.35)"; ctx.beginPath(); ctx.moveTo(8, -31); ctx.quadraticCurveTo(36, -25, 47, -10); ctx.lineTo(43, -8); ctx.quadraticCurveTo(32, -20, 8, -25); ctx.fill();
  ctx.fillStyle = s.lamp ? mix(LOOK[s.colour].glow, "#ffffff", 0.35) : "#4a3a22"; oval(ctx, 2, 0, 9, 37);
  ctx.strokeStyle = "#ffe0a0"; ctx.lineWidth = 2; ctx.beginPath(); ctx.ellipse(2, 0, 9, 37, 0, 0, TAU); ctx.stroke();
  const a = s._act;
  const fitted = !(a?.item.colour && a.t < 0.45);
  if (fitted) { ctx.translate(-3, 0); bulbShape(ctx, s.colour, s.lamp, 1.05); }
  ctx.restore();
}

function drawRuler(ctx, s, g) {
  const { small, u, bench } = g;
  const x0 = g.x0 + g.bw / 2 + 3, x1 = lampX(g, DIST.max) + (small ? 14 : 22) * u;
  const y = bench + (small ? 3 : 6) * u, h = (small ? 10 : 15) * u;
  ctx.fillStyle = "rgba(0,0,0,.28)"; ctx.fillRect(x0, y + 2, x1 - x0, h);
  ctx.fillStyle = "#f0dca4"; ctx.fillRect(x0, y, x1 - x0, h);
  ctx.fillStyle = "#6b5222";
  for (let d = Math.ceil((x0 - g.x0) / g.cm); d <= DIST.max; d++) {
    const ten = d % 10 === 0;
    if (small && d % 2) continue;
    ctx.fillRect(lampX(g, d) - 0.5, y, 1, h * (ten ? 0.5 : d % 5 ? 0.22 : 0.36));
    if (ten) txt(ctx, small || d < DIST.max ? String(d) : "60 cm", lampX(g, d) + (small ? 6 : 10) * u, y + h * 0.6, { size: (small ? 7.5 : 11) * u, weight: 700, color: "#5a431a", align: "center" });
    ctx.fillStyle = "#6b5222";
  }
  const cm = Math.round(s._d);
  const mark = lampX(g, s._d), yy = bench + g.strip * (small ? 0.74 : 0.74);
  ctx.fillStyle = AMBER; ctx.beginPath(); ctx.moveTo(mark, y + h - 1); ctx.lineTo(mark - (small ? 3 : 6), y + h + (small ? 4 : 8)); ctx.lineTo(mark + (small ? 3 : 6), y + h + (small ? 4 : 8)); ctx.fill();
  const text = s.lamp ? `${small ? "" : "cách cây "}${cm} cm · sáng ${fmt(lightAt(cm), 0)} %` : small ? `${cm} cm · đèn tắt` : `cách cây ${cm} cm · đèn đang tắt`;
  chip(ctx, text, mark, yy, { size: (small ? 9.5 : 14) * u, bg: AMBER, color: "#3a2503", x0: g.x0 + g.bw / 2 + (small ? 19 * u : 14), x1: g.w - 4 });
}

// ---------- things on the shelf; origin at the bottom centre, about 60 units tall ----------
function drawTool(ctx, id, carried, clock, tilt = 0) {
  if (id === "soda") {
    if (carried) { // the spoon with a heap of powder
      ctx.rotate(-tilt * 0.9);
      line(ctx, "#b9c4ca", 5, 8, -24, 40, -48);
      ctx.fillStyle = "#d5dee2"; oval(ctx, -4, -18, 17, 8, -0.25);
      if (tilt < 0.6) { ctx.fillStyle = "#fff"; oval(ctx, -5, -23, 13, 7, -0.2); }
      return;
    }
    line(ctx, "#b9c4ca", 4.5, 6, -40, 24, -72); ctx.fillStyle = "#d5dee2"; oval(ctx, 25, -74, 6, 9, 0.5);
    ctx.fillStyle = "rgba(220,240,245,.25)"; rr(ctx, -23, -52, 46, 52, [6, 6, 10, 10]); ctx.fill();
    ctx.fillStyle = "#f7f9fa"; ctx.beginPath(); ctx.moveTo(-20, -30); ctx.quadraticCurveTo(-4, -44, 20, -28); ctx.lineTo(20, -8); ctx.quadraticCurveTo(20, -3, 14, -3); ctx.lineTo(-14, -3); ctx.quadraticCurveTo(-20, -3, -20, -8); ctx.fill();
    ctx.strokeStyle = "rgba(225,245,250,.8)"; ctx.lineWidth = 2; rr(ctx, -23, -52, 46, 52, [6, 6, 10, 10]); ctx.stroke();
    ctx.fillStyle = "#2f7fb3"; rr(ctx, -17, -24, 34, 14, 3); ctx.fill();
    txt(ctx, "NaHCO₃", 0, -16.6, { size: 8, weight: 800, color: "#fff", align: "center" });
  } else if (id === "warm") {
    ctx.rotate(-tilt * 0.8);
    ctx.strokeStyle = "#7d2f24"; ctx.lineWidth = 6; ctx.beginPath(); ctx.arc(20, -28, 13, -1.3, 1.5); ctx.stroke();
    ctx.fillStyle = across(ctx, -26, 24, "#f07a55", "#d94f31", "#a83420"); ctx.beginPath(); ctx.moveTo(-18, -52); ctx.lineTo(16, -52); ctx.quadraticCurveTo(28, -24, 20, -2); ctx.lineTo(-20, -2); ctx.quadraticCurveTo(-27, -24, -18, -52); ctx.fill();
    ctx.beginPath(); ctx.moveTo(-21, -36); ctx.lineTo(-38, -53); ctx.lineTo(-30, -56); ctx.lineTo(-16, -48); ctx.fill();
    ctx.fillStyle = "#7d2f24"; oval(ctx, -1, -53, 18, 4); oval(ctx, -1, -59, 5, 4);
    ctx.fillStyle = "rgba(255,255,255,.3)"; oval(ctx, -11, -28, 4, 14, 0.1);
    if (tilt < 0.2) for (let i = 0; i < 2; i++) { const t = (clock * 0.5 + i * 0.5) % 1; ctx.strokeStyle = `rgba(255,255,255,${0.4 * (1 - t)})`; ctx.lineWidth = 2.5; ctx.beginPath(); ctx.moveTo(-36 + i * 4, -58 - t * 14); ctx.quadraticCurveTo(-42 + i * 8, -64 - t * 14, -36 + i * 4, -71 - t * 14); ctx.stroke(); }
  } else if (id === "ice") {
    const cube = (x, y, a, q = 1) => { ctx.save(); ctx.translate(x, y); ctx.rotate(a); ctx.scale(q, q); ctx.fillStyle = "rgba(205,240,255,.9)"; rr(ctx, -11, -11, 22, 22, 5); ctx.fill(); ctx.fillStyle = "rgba(255,255,255,.75)"; rr(ctx, -8, -8, 9, 5, 2); ctx.fill(); ctx.strokeStyle = "#9fd4ea"; ctx.lineWidth = 1.5; rr(ctx, -11, -11, 22, 22, 5); ctx.stroke(); ctx.restore(); };
    if (carried) { if (tilt < 0.6) { cube(-8, -20, 0.3, 1.1); cube(12, -26, -0.4, 0.95); } return; }
    cube(-15, -34, 0.3); cube(9, -38, -0.25); cube(-2, -46, 0.7); cube(20, -31, 0.5, 0.9);
    ctx.fillStyle = across(ctx, -32, 32, "#6fa9c9", "#4c86aa", "#336381"); ctx.beginPath(); ctx.moveTo(-34, -30); ctx.lineTo(34, -30); ctx.quadraticCurveTo(30, -2, 12, -2); ctx.lineTo(-12, -2); ctx.quadraticCurveTo(-30, -2, -34, -30); ctx.fill();
    ctx.fillStyle = "rgba(255,255,255,.3)"; ctx.fillRect(-34, -31, 68, 3.5);
  } else if (id === "water") {
    ctx.rotate(-tilt * 0.9);
    ctx.fillStyle = "#3a7f97"; rr(ctx, -8, -64, 16, 10, 3); ctx.fill();
    ctx.fillStyle = "rgba(170,220,235,.4)"; ctx.beginPath(); ctx.moveTo(-7, -54); ctx.lineTo(7, -54); ctx.lineTo(8, -44); ctx.quadraticCurveTo(20, -40, 20, -30); ctx.lineTo(20, -7); ctx.quadraticCurveTo(20, -2, 14, -2); ctx.lineTo(-14, -2); ctx.quadraticCurveTo(-20, -2, -20, -7); ctx.lineTo(-20, -30); ctx.quadraticCurveTo(-20, -40, -8, -44); ctx.closePath(); ctx.fill();
    ctx.strokeStyle = "rgba(215,243,250,.85)"; ctx.lineWidth = 1.8; ctx.stroke();
    ctx.fillStyle = "rgba(120,195,220,.75)"; rr(ctx, -18, -34, 36, 30, [2, 2, 6, 6]); ctx.fill();
    ctx.fillStyle = "#fff"; rr(ctx, -16, -27, 32, 15, 2); ctx.fill();
    txt(ctx, "đun sôi", 0, -19.2, { size: 7.6, weight: 800, color: "#2a6076", align: "center" });
  } else {
    ctx.save(); ctx.translate(0, -34);
    ctx.fillStyle = "#c9ced3"; rr(ctx, -8, 12, 16, 17, 3); ctx.fill();
    ctx.fillStyle = "#8d949a"; for (let i = 0; i < 3; i++) ctx.fillRect(-8, 15 + i * 5, 16, 1.8);
    ctx.fillStyle = "#5b6268"; oval(ctx, 0, 29, 4.5, 2.5);
    bulbShape(ctx, id.slice(5), false, 1.32);
    ctx.fillStyle = "rgba(255,255,255,.6)"; oval(ctx, -6, -7, 4, 6, 0.6);
    ctx.restore();
  }
}

function drawShelf(ctx, s, g) {
  const { small, u } = g;
  const k = (small ? 0.5 : 0.98) * u;
  SHELF.forEach((item, i) => {
    const q = slotOf(g, i);
    const away = s._drag?.item === item || s._act?.item === item;
    const used = item.colour === s.colour;
    const whole = item.colour || item.id === "warm" || item.id === "water"; // the whole thing leaves the shelf
    ctx.save();
    ctx.translate(q.cx, q.base - (s._hover === item.id ? 4 : 0));
    ctx.scale(k, k);
    if (used || (away && whole)) {
      ctx.setLineDash([4, 4]); ctx.strokeStyle = "rgba(255,224,170,.45)"; ctx.lineWidth = 1.6;
      if (item.colour) { ctx.beginPath(); ctx.arc(0, -34, 18, 0, TAU); ctx.stroke(); } else { rr(ctx, -22, -52, 44, 50, 8); ctx.stroke(); }
      ctx.setLineDash([]);
      if (used && small) line(ctx, AMBER, 4, -8, -34, -2, -27, 9, -41);
      else if (used) txt(ctx, "đang lắp", 0, -34, { size: 11, weight: 700, color: "rgba(255,232,190,.9)", align: "center" });
    } else {
      ctx.fillStyle = "rgba(0,0,0,.35)"; oval(ctx, 0, 0, 24, 4);
      drawTool(ctx, item.id, false, s._clock);
    }
    ctx.restore();
    const y = q.base + (small ? 9 : 14) * u;
    txt(ctx, item.name, q.cx, y, { size: (small ? 9 : 14) * u, weight: 700, color: used ? AMBER : "#ffeccb", align: "center", max: q.w - 3 });
    if (item.sub) txt(ctx, item.sub, q.cx, y + (small ? 9.5 : 15) * u, { size: (small ? 8 : 11.5) * u, weight: 600, color: "#d8b98a", align: "center", max: q.w - 3 });
  });
  const a = slotOf(g, 6);
  txt(ctx, small ? "bóng LED, cùng cường độ" : "bốn bóng LED, cùng cường độ", a.x, a.base + (small ? 18.5 : 29) * u, { size: (small ? 8 : 11.5) * u, weight: 600, color: "#d8b98a", align: "center" });
}

/** The tool in the learner's hand, or on its way: to the beaker, pouring, and back. */
function drawHand(ctx, s, g) {
  const k = (g.small ? 0.55 : 1.05) * g.u;
  const d = s._drag, a = s._act;
  const put = (item, x, y, tilt, scale = 1) => { ctx.save(); ctx.translate(x, y); ctx.scale(k * scale, k * scale); drawTool(ctx, item.id, true, s._clock, tilt); ctx.restore(); };
  if (d?.item && d.moved) put(d.item, d.x, d.y + 30 * k, 0, 1.1);
  if (!a) return;
  const slot = slotOf(g, SHELF.indexOf(a.item));
  const from = a.from ?? { x: slot.cx, y: slot.base };
  if (a.item.colour) {
    const to = { x: lampX(g, s._d), y: g.bulbY + 34 * k };
    if (a.t < 0.45) { const e = easeOut(a.t / 0.45); put(a.item, from.x + (to.x - from.x) * e, from.y + (to.y - from.y) * e - Math.sin(Math.PI * e) * 30 * k, 0); }
    return;
  }
  // pour on the side where the tube is not
  const to = { x: g.x0 - g.bw * 0.05, y: g.rim - (g.small ? 2 : 6) * g.u };
  const go = 0.3, end = 1.05;
  if (a.t < go) { const e = easeOut(a.t / go); put(a.item, from.x + (to.x - from.x) * e, from.y + (to.y - from.y) * e, e * 0.4); }
  else if (a.t < end) {
    const p = (a.t - go) / (end - go), mouth = { x: to.x - 34 * k, y: to.y - 30 * k };
    const fall = g.surface - mouth.y;
    if (a.item.id === "soda") for (let i = 0; i < 16; i++) { const q = clamp(p * 1.7 - i * 0.045, 0, 1); if (q > 0 && q < 1) { ctx.fillStyle = "#fff"; oval(ctx, mouth.x + 16 * k + (rnd(i, 9) - 0.5) * 22 * k, mouth.y + 10 * k + q * q * (fall + 30 * k), 1.8 * k + 0.4); } }
    else if (a.item.id !== "ice" && p > 0.1 && p < 0.92) { ctx.fillStyle = a.item.id === "warm" ? "rgba(255,205,170,.75)" : "rgba(170,225,240,.8)"; rr(ctx, mouth.x - 3 * k, mouth.y - 4 * k, 7 * k, fall + 6 * k, 3 * k); ctx.fill(); }
    put(a.item, to.x, to.y, Math.min(1, 0.4 + p * 1.6));
  } else { const e = smooth(clamp((a.t - end) / 0.3, 0, 1)); ctx.save(); ctx.globalAlpha = 1 - e * 0.6; put(a.item, to.x + (slot.cx - to.x) * e, to.y + (slot.base - to.y) * e, 1 - e); ctx.restore(); }
}
/** What was poured in, dissolving, melting or mixing. */
function drawInWater(ctx, s, g) {
  const m = s._mixed;
  if (!m) return;
  const k = (g.small ? 0.5 : 1) * g.u, f = 1 - m.t;
  const x = g.x0 - g.bw * 0.18;
  if (m.id === "ice") for (let i = 0; i < 3; i++) { ctx.fillStyle = `rgba(215,243,255,${0.85 * f})`; const q = 20 * k * (0.4 + 0.6 * f); rr(ctx, x + (i - 1.2) * 26 * k, g.surface - q * 0.35 + Math.sin(s._clock * 3 + i) * 2 * k, q, q, 4 * k); ctx.fill(); }
  else {
    const c = m.id === "soda" ? "255,255,255" : m.id === "warm" ? "255,170,120" : "170,230,245";
    for (let i = 0; i < 14; i++) { ctx.fillStyle = `rgba(${c},${0.3 * f})`; oval(ctx, x + (rnd(i, 4) - 0.4) * (30 + 90 * m.t) * k, g.surface + (14 + rnd(i, 5) * (40 + 170 * m.t)) * k, (5 + 9 * m.t) * k); }
  }
}

// ---------- the notebook ----------
function drawNotebook(ctx, s, g) {
  const { note, small, u } = g;
  const th = (small ? 18 : 30) * u;
  ctx.fillStyle = "#fbf3df"; rr(ctx, note.x, note.y + th - 1, note.w, note.h - th + 1, [0, 0, 8, 8]); ctx.fill();
  for (const b of buttons(s, g)) {
    if (b.kind === "tab") {
      const on = s.axis === b.axis, hot = s._hover === b.id;
      ctx.fillStyle = on ? "#fbf3df" : hot ? "#d9c79c" : "#b9a77f";
      rr(ctx, b.x + 1, b.y + (on ? 0 : 2), b.w - 2, b.h + (on ? 1 : -2), [7, 7, 0, 0]); ctx.fill();
      txt(ctx, AXES[b.axis].tab, b.x + b.w / 2, b.y + b.h / 2 + 1, { size: (small ? 10 : 14) * u, weight: on ? 800 : 600, color: on ? INK : "#40361f", align: "center", max: b.w - 6 });
    } else if (b.kind === "theory") {
      const q = (small ? 9 : 15) * u, x = b.x + (small ? 4 : 8) * u, y = b.y + b.h / 2 - q / 2;
      ctx.fillStyle = s._hover === b.id ? "#3f6d74" : "#315a62"; rr(ctx, b.x + 1, b.y, b.w - 1, b.h - 1, [7, 7, 0, 0]); ctx.fill();
      ctx.fillStyle = s.theory ? AMBER : "rgba(255,255,255,.15)"; rr(ctx, x, y, q, q, 2.5); ctx.fill();
      ctx.strokeStyle = "#ffe9bd"; ctx.lineWidth = 1.2; ctx.stroke();
      if (s.theory) line(ctx, "#3a2503", small ? 1.6 : 2.6, x + q * 0.2, y + q * 0.55, x + q * 0.42, y + q * 0.77, x + q * 0.8, y + q * 0.25);
      txt(ctx, small ? "Lí thuyết" : "Đường lí thuyết", x + q + (small ? 3 : 6) * u, b.y + b.h / 2 + 0.5, { size: (small ? 9.5 : 13) * u, weight: 700, color: "#ffeccb", max: b.x + b.w - x - q - 5 });
    }
  }

  const axis = AXES[s.axis], q = plotAt(g, s.axis), now = settingOf(s);
  const small10 = (small ? 8.5 : 12) * u;
  // graph paper
  ctx.strokeStyle = "rgba(70,130,150,.16)"; ctx.lineWidth = 1; ctx.beginPath();
  for (let v = 0; v <= 60; v += 10) { ctx.moveTo(q.l, q.Y(v)); ctx.lineTo(q.r, q.Y(v)); }
  if (s.axis !== "colour") for (let v = 0; v <= axis.max * 1.001; v += axis.ticks / 2) { ctx.moveTo(q.X(v), q.b); ctx.lineTo(q.X(v), q.t); }
  ctx.stroke();
  for (let v = 0; v <= 60; v += 20) txt(ctx, String(v), q.l - (small ? 3 : 7), q.Y(v), { size: small10, weight: 600, color: SOFT, align: "right" });
  line(ctx, "#51656c", small ? 1.2 : 2, q.l, q.t - (small ? 2 : 6), q.l, q.b, q.r, q.b);
  if (s.axis === "colour") COLOUR_IDS.forEach((c, i) => txt(ctx, COLOURS[c].label, q.X(i), q.b + (small ? 7 : 13) * u, { size: small10, weight: 700, color: ["#6b5a2a", "#b8322a", "#4a3fc0", "#14803f"][i], align: "center" }));
  else for (let v = 0; v <= axis.max * 1.001; v += axis.ticks) txt(ctx, fmt(v, 1), q.X(v), q.b + (small ? 7 : 13) * u, { size: small10, weight: 600, color: SOFT, align: "center" });
  txt(ctx, small ? axis.short : axis.name, (q.l + q.r) / 2, q.b + (small ? 17 : 32) * u, { size: (small ? 9 : 13) * u, weight: 700, color: INK, align: "center", max: note.w - 12 });
  const capY = q.t - (small ? 8.5 : 24) * u;
  txt(ctx, "bọt khí/phút", note.x + (small ? 4 : 12) * u, capY, { size: (small ? 8.5 : 13) * u, weight: 700, color: INK });

  if (s.theory) drawTheory(ctx, s, g, q, now, capY);

  // the points: fair ones (only the quantity on the axis differs from the present setting) are joined
  const fair = series(s.points, now, s.axis);
  const last = prevOf(s);
  const inked = o => o !== last || !s._ink || s._ink.t >= 0.55;
  const spot = o => [q.X(axisValue(o, s.axis)), q.Y(countOf(o))];
  const r = (small ? 3 : 5.6) * u;
  const others = s.points.filter(o => !fair.includes(o) && inked(o));
  for (const o of others) { const [x, y] = spot(o); ctx.fillStyle = "#fbf3df"; oval(ctx, x, y, r); ctx.strokeStyle = "#8b8570"; ctx.lineWidth = small ? 1.2 : 2; ctx.stroke(); }
  const seen = fair.filter(inked);
  if (s.axis !== "colour" && seen.length > 1 && !s.theory) line(ctx, rgba(PEN, 0.45), small ? 1.2 : 2.2, ...seen.flatMap(spot));
  for (const o of seen) {
    const [x, y] = spot(o), fresh = o === last;
    ctx.fillStyle = PEN; oval(ctx, x, y, r * (fresh ? 1.15 : 1));
    if (fresh || !small) txt(ctx, String(countOf(o)), x, y - r - (small ? 5 : 9) * u, { size: (small ? 9.5 : 14) * u, weight: 800, color: PEN, align: "center", halo: "#fbf3df" });
  }
  if (last && inked(last)) {
    const [x, y] = spot(last), p = s._ink ? clamp((s._ink.t - 0.55) / 0.7, 0, 1) : 1;
    ctx.strokeStyle = p < 1 ? rgba(PEN, 1 - p) : fair.includes(last) ? rgba(PEN, 0.4) : "rgba(139,133,112,.6)"; ctx.lineWidth = small ? 1.4 : 2.4;
    ctx.beginPath(); ctx.arc(x, y, r * (p < 1 ? 1.4 + 4 * p : 1.8), 0, TAU); ctx.stroke();
  }
  // where the present setting falls on this axis, if it has not been counted yet
  const mark = markOf(s, g, q, now);
  if (mark) {
    const { x, y, r: mr } = mark, bob = Math.sin(s._clock * 4) * (small ? 1 : 2), at = q.X(axisValue(now, s.axis));
    ctx.setLineDash([3, 4]); line(ctx, "rgba(194,85,28,.7)", small ? 1.2 : 1.8, at, q.b, at, y + mr); ctx.setLineDash([]);
    ctx.fillStyle = "#c2551c"; oval(ctx, x, y + bob, mr);
    txt(ctx, "?", x, y + 0.6 + bob, { size: (small ? 9 : 16) * u, weight: 800, color: "#fff", align: "center" });
  }
  if (others.length && !s.theory) {
    const text = small ? "khác điều kiện" : "điều kiện khác với bây giờ";
    const x = note.x + note.w - (small ? 6 : 16) * u;
    txt(ctx, text, x, capY, { size: (small ? 8 : 12) * u, weight: 600, color: "#6f6a58", align: "right" });
    ctx.font = font((small ? 8 : 12) * u, 600);
    const cx = x - ctx.measureText(text).width - (small ? 6 : 11) * u;
    ctx.beginPath(); ctx.arc(cx, capY, (small ? 2.6 : 4.8) * u, 0, TAU); ctx.strokeStyle = "#8b8570"; ctx.lineWidth = small ? 1.2 : 2; ctx.stroke();
  }
  // the number flies from the tube to its place
  if (s._ink && s._ink.t < 0.55 && last) {
    const e = smooth(s._ink.t / 0.55), [x, y] = spot(last), fx = g.x0, fy = g.tip - TUBE * g.U;
    chip(ctx, String(s._ink.from), fx + (x - fx) * e, fy + (y - fy) * e - Math.sin(Math.PI * e) * 30 * u, { size: (small ? 11 : 17) * u, bg: PEN });
  }
}

/** The "?" over a setting that has not been counted yet, or null. */
function markOf(s, g, q, now) {
  if (s._run || s._settle || s.points.some(o => !changes(o, now).length)) return null;
  const k = g.u * (g.small ? 1 : 1.9);
  return { x: Math.max(q.X(axisValue(now, s.axis)), q.l + 7 * k), y: q.t + 5 * k, r: 5.5 * k }; // clear of the numbers on the axis
}

function drawTheory(ctx, s, g, q, now, capY) {
  const { small, u } = g;
  const c = conditions(now); // a healthy sprig, like every point in the notebook
  const lim = rate(c).limiting;
  const names = ["ánh sáng", "CO₂", "nhiệt độ"];
  const mark = markOf(s, g, q, now);
  const tag = (f, x, y, align) => {
    const text = small ? names[f] : `mức trần do ${names[f]}`, size = (small ? 8 : 11.5) * u;
    ctx.font = font(size, 700);
    const w = ctx.measureText(text).width, x0 = align === "left" ? x : x - w;
    // the "?" and the counted points, with their numbers, come first
    if (mark && mark.x > x0 - mark.r && mark.x < x0 + w + mark.r && Math.abs(mark.y - y) < mark.r + size * 0.6) return false;
    const k = small ? 0.62 * u : u;
    if (s.points.some(o => { const px = q.X(axisValue(o, s.axis)), py = q.Y(countOf(o)); return px > x0 - 12 * k && px < x0 + w + 12 * k && y > py - 28 * k && y < py + 12 * k; })) return false;
    txt(ctx, text, x, y, { size, weight: 700, color: FACTOR_INK[f], align, halo: "#fbf3df" });
    return true;
  };
  ctx.save();
  ctx.beginPath(); ctx.rect(q.l, q.t - (small ? 0 : 4), q.r - q.l + 2, q.b - q.t + 5); ctx.clip();
  const n = 100, xs = Array.from({ length: n + 1 }, (_, i) => (AXES[s.axis].max * i) / n);
  if (s.axis === "colour") {
    COLOUR_IDS.forEach((colour, i) => { const y = q.Y(rate({ ...c, colour }).rate); line(ctx, "#1c8a52", small ? 2.4 : 4, q.X(i) - 16 * u, y, q.X(i) + 16 * u, y); });
  } else {
    ctx.setLineDash(small ? [3, 3] : [6, 5]);
    FACTOR_INK.forEach((color, f) => {
      const up = v => q.b - (v / Y_MAX) * (q.b - q.t); // unclamped: a ceiling may leave the page
      line(ctx, color, small ? 1.1 : 1.8, ...xs.flatMap(v => [q.X(v), up(ceilings({ ...c, [s.axis]: v })[f])]));
    });
    ctx.setLineDash([]);
    line(ctx, "#1c8a52", small ? 2.2 : 4, ...curve(c, s.axis, n).flatMap(([v, y]) => [q.X(v), q.Y(y)]));
  }
  ctx.restore();
  txt(ctx, needsSprig(s) ? "cành rong đã hỏng" : `${small ? "đang giới hạn: " : "Nhân tố đang giới hạn: "}${names[lim]}`, g.note.x + g.note.w - (small ? 5 : 16) * u, capY, { size: (small ? 8.5 : 13) * u, weight: 800, color: FACTOR_INK[lim], align: "right" });
  if (s.axis === "colour") return;
  // name the ceilings: the flat ones at the left, where the counts are low; the one that changes along this axis beside its slope
  const own = { light: 0, co2: 1, temp: 2 }[s.axis], up = (small ? 5 : 9) * u, slope = v => ceilings({ ...c, [s.axis]: v })[own];
  const steep = s.axis === "temp" ? xs.findLast(v => slope(v) >= 54) : xs.find(v => slope(v) >= 54) ?? xs[70];
  if (s.axis === "temp") tag(own, q.X(steep) + 7 * u, q.Y(54), "left");
  else if (slope(steep) < 54) tag(own, q.X(steep) - 7 * u, q.Y(slope(steep)) - up, "right") || tag(own, q.X(xs[40]) - 7 * u, q.Y(slope(xs[40])) - up, "right");
  else if (!(s.axis === "co2" && tag(own, q.X(steep) + 14 * u, q.Y(54), "left"))) tag(own, q.X(steep) - 7 * u, q.Y(54), "right");
  let floor = -1e9;
  for (const { f, y: v } of [0, 1, 2].filter(f => f !== own).map(f => ({ f, y: ceilings(c)[f] })).filter(e => e.y <= Y_MAX).sort((a, b) => b.y - a.y)) {
    // at the far left the rate itself is near zero, so nothing else is written there
    const y = Math.max(q.Y(v) + (q.Y(v) - up < q.t ? up : -up), floor + (small ? 9 : 14) * u);
    if (v > 6) tag(f, q.l + 6 * u, y, "left");
    floor = y;
  }
}

function drawTip(ctx, s, g) {
  const o = s._tip;
  if (!o || !s.points.includes(o)) return;
  const q = plotAt(g, s.axis), size = (g.small ? 9.5 : 13) * g.u;
  const text = `${countOf(o)} bọt: ${o.d ? `${o.d} cm` : "đèn tắt"}, bóng ${COLOURS[o.colour].mid}, ${fmt(o.co2, 1)} %, ${o.temp} °C`;
  chip(ctx, text, q.X(axisValue(o, s.axis)), q.Y(countOf(o)) + (g.small ? 15 : 24) * g.u, { size, bg: "#22323a", x0: g.note.x + 2, x1: g.w - 4 });
}

// ---------- stopwatch, headline, buttons ----------
function drawWatch(ctx, s, g) {
  const { x, y, r } = g.watch, { small, u } = g;
  const run = s._run, can = canCount(s);
  const wants = !run && !s._settle && can && (pending(s) > 0 || !s.points.length);
  const beat = wants ? 1 + 0.03 * Math.sin(s._clock * 5) : 1;
  ctx.save();
  ctx.translate(x, y); ctx.scale(beat, beat);
  if (wants || s._hover === "watch") { ctx.shadowColor = AMBER; ctx.shadowBlur = small ? 10 : 24; }
  ctx.fillStyle = "#c98a26"; rr(ctx, -r * 0.16, -r * 1.24, r * 0.32, r * 0.3, 2); ctx.fill();
  ctx.fillStyle = down(ctx, -r, r, "#ffd277", "#c07f1d"); oval(ctx, 0, 0, r);
  ctx.shadowColor = "transparent";
  ctx.fillStyle = "#fffaf0"; oval(ctx, 0, 0, r * 0.82);
  for (let i = 0; i < 12; i++) { const a = (i * TAU) / 12; line(ctx, "#8a7a55", i % 3 ? 1 : small ? 1.4 : 2.4, Math.sin(a) * r * 0.76, -Math.cos(a) * r * 0.76, Math.sin(a) * r * (i % 3 ? 0.7 : 0.64), -Math.cos(a) * r * (i % 3 ? 0.7 : 0.64)); }
  if (run) {
    const a = (run.t / 60) * TAU;
    ctx.fillStyle = "rgba(255,180,58,.45)"; ctx.beginPath(); ctx.moveTo(0, 0); ctx.arc(0, 0, r * 0.78, -Math.PI / 2, a - Math.PI / 2); ctx.fill();
    line(ctx, "#c2351f", small ? 1.6 : 3, 0, 0, Math.sin(a) * r * 0.7, -Math.cos(a) * r * 0.7);
  } else {
    ctx.fillStyle = can ? "#c2351f" : "#b9b2a0"; ctx.beginPath(); ctx.moveTo(-r * 0.2, -r * 0.34); ctx.lineTo(r * 0.38, 0); ctx.lineTo(-r * 0.2, r * 0.34); ctx.closePath(); ctx.fill();
  }
  ctx.fillStyle = "#3a2c10"; oval(ctx, 0, 0, small ? 0 : run ? 3.4 : 0);
  ctx.restore();
  const ly = y + r + (small ? 9 : 19) * u;
  chip(ctx, small ? (run ? `${Math.floor(run.t)} s` : "Đếm") : run ? `${Math.floor(run.t)} giây` : "Đếm 1 phút", x, ly, { size: (small ? 10 : 14.5) * u, bg: run ? "#fff3d6" : can ? AMBER : "#8f8877", color: "#3a2503", x0: 2 });
}

/** A gecko, the usual guest on a wall with a lamp. It says the headline. */
function drawGecko(ctx, s, g) {
  const k = (g.small ? 0.4 : 0.92) * g.u, t = s._clock, cheer = s._party ? Math.sin(t * 14) * 0.12 : 0;
  ctx.save();
  ctx.translate((g.small ? 16 : 42) * g.u, g.talk.y + g.talk.h * 0.5);
  ctx.rotate(-0.42 + cheer); ctx.scale(k, k);
  const skin = "#e3b877", dark = "#b98645";
  ctx.strokeStyle = skin; ctx.lineCap = "round";
  ctx.lineWidth = 8; ctx.beginPath(); ctx.moveTo(-14, 0); ctx.bezierCurveTo(-26, 2, -30, 12 + Math.sin(t * 2) * 5, -40, 6 + Math.sin(t * 2) * 8); ctx.stroke();
  for (const [x, y, ex, ey] of [[9, -5, 17, -18], [9, 5, 15, 18], [-10, -5, -17, -17], [-10, 5, -14, 18]]) {
    line(ctx, skin, 5, x, y, (x + ex) / 2 + 3, (y + ey) / 2, ex, ey);
    for (let i = -1; i <= 1; i++) line(ctx, skin, 2.6, ex, ey, ex + i * 4 + 2, ey + Math.sign(ey) * 5);
  }
  ctx.fillStyle = skin; oval(ctx, 0, 0, 18, 9.5); oval(ctx, 25, 0, 12.5, 9.5);
  ctx.fillStyle = dark; for (const [x, y] of [[-10, -3], [-4, 4], [2, -4], [9, 3], [15, -3], [-14, 3]]) oval(ctx, x, y, 2.4, 1.8);
  const blink = t % 4.3 < 0.14 ? 0.15 : 1;
  for (const e of [-1, 1]) { ctx.fillStyle = "#fff"; oval(ctx, 27, e * 7.4, 4.6, 4.6 * blink); ctx.fillStyle = "#231b10"; oval(ctx, 28.4, e * 7.4, 2.2, 3.2 * blink); }
  ctx.restore();
}

function headline(s) {
  if (s._run || s._settle) return { text: `Đếm bọt khí từ đầu cành bị cắt đi vào ống.${s.guess !== "none" ? ` Em đoán: ${{ up: "nhiều hơn", same: "vẫn", down: "ít hơn" }[s.guess]} ${countOf(prevOf(s))}.` : ""}`, tone: "plain" };
  if (s._say) return { text: s._say, tone: s._tone };
  if (needsSprig(s)) return { text: "Nước nguội rồi mà cây vẫn gần như không nhả bọt: enzyme đã hỏng hẳn. Thay cành mới nhé.", tone: "warn" };
  const prev = prevOf(s), now = settingOf(s);
  if (!prev) return { text: s.mission === "curve" ? `Nước đang ${s.temp} °C, đèn và CO₂ đều dồi dào. Bấm đồng hồ đếm lần đầu, rồi thêm nước ấm.` : "Sổ ghi đang trống. Bấm đồng hồ để đếm lần đầu.", tone: "plain" };
  if (pending(s)) return { text: describeChange(prev, now), tone: pending(s) > 1 ? "warn" : "plain" };
  const n = countOf(prev);
  if (s.mission === "case" && !s.caseSolved && s.caseNo === 1) return { text: `Đèn càng gần, bọt khí càng nhiều. Kéo đèn gần thêm nữa: có nhiều hơn ${n} bọt không?`, tone: "plain" };
  if (s.mission === "case" && !s.caseSolved) return { text: `Cốc này chỉ nhả ${n} bọt khí mỗi phút. Thứ gì đang kìm cây lại? Đổi từng thứ một để tìm.`, tone: "plain" };
  if (s.mission === "record") return { text: `Cây đang nhả ${n} bọt khí mỗi phút. Thứ nào đang kìm nó lại? Nâng dần từng thứ.`, tone: "plain" };
  return { text: `Lần đếm gần nhất: ${n} bọt khí mỗi phút. Đổi một thứ trên bàn rồi đếm lại.`, tone: "plain" };
}

function drawTalk(ctx, s, g) {
  const { talk, small, u } = g;
  const { text, tone } = headline(s);
  ctx.save();
  ctx.fillStyle = tone === "good" ? "#e9f8e4" : tone === "warn" ? "#fff0da" : "#fffaf0";
  rr(ctx, talk.x, talk.y, talk.w, talk.h, (small ? 9 : 16) * u); ctx.fill();
  const y = talk.y + talk.h * 0.5, q = (small ? 5 : 10) * u;
  ctx.beginPath(); ctx.moveTo(talk.x + 1, y - q); ctx.lineTo(talk.x - q * 1.1, y); ctx.lineTo(talk.x + 1, y + q * 0.7); ctx.fill();
  ctx.restore();
  const pad = (small ? 7 : 16) * u;
  block(ctx, text, talk.x + pad, talk.y + 2, talk.w - pad * 1.7, talk.h - 4, { size: (small ? 12 : 18) * u, min: small ? 8.5 : 12, weight: 650, color: tone === "good" ? GOOD : tone === "warn" ? WARN : INK });
}

function drawRow(ctx, s, g) {
  const { row, small, u } = g;
  const y = row.y + row.h / 2;
  const say = (text, w = row.w) => txt(ctx, text, row.x + 2, y, { size: (small ? 11.5 : 16) * u, weight: 700, color: "#ffe9bd", max: w - 4 });
  const pills = buttons(s, g).filter(b => b.kind === "pill");
  if (s._run || s._settle) say(`Đồng hồ chạy nhanh gấp ${s.speed} lần: 1 phút chỉ còn ${fmt(60 / s.speed, 0)} giây.`);
  else if (!pills.length) {
    const id = s.mission;
    const extra = id === "record" ? ` Lần gần nhất: ${countOf(prevOf(s) ?? settingOf(s))}.` : id === "curve" && prevOf(s) && !s.doneCurve ? ` Đã có ${Math.min(CURVE_POINTS, series(s.points, prevOf(s), "temp").length)}.` : "";
    say(id === "none" ? MISSIONS.none.short : `${small ? "NV" : "Nhiệm vụ "}${MISSION_IDS.indexOf(id) + 1}${(id === "case" ? s.caseSolved : s[doneKey(id)]) ? " (xong)" : ""}: ${MISSIONS[id].short}${extra}`);
  } else if (pills[0].id === "next-case") say(small ? "Thứ kìm cây gọi là nhân tố giới hạn." : "Thứ đang kìm cây lại gọi là nhân tố giới hạn.", pills[0].x - row.x - 6);
  else if (pills[0].guess && !small) say("Em đoán:", pills[0].x - row.x);
  for (const b of pills) {
    const hot = s._hover === b.id, press = s._press === b.id, on = b.guess && s.guess === b.guess;
    ctx.save();
    ctx.translate(0, press ? 1.5 : hot ? -1 : 0);
    ctx.shadowColor = "rgba(0,0,0,.4)"; ctx.shadowBlur = hot ? 12 : 6; ctx.shadowOffsetY = press ? 1 : 3;
    ctx.fillStyle = on ? b.tone : hot ? "#ffffff" : "#fff6e2"; rr(ctx, b.x, b.y, b.w, b.h, b.h / 2); ctx.fill();
    ctx.shadowColor = "transparent"; ctx.strokeStyle = b.tone; ctx.lineWidth = small ? 1.6 : 2.4; ctx.stroke();
    const size = (small ? 11.5 : 16) * u;
    ctx.font = font(size, 750);
    const mark = b.guess ? size * 1.15 : 0, tw = Math.min(ctx.measureText(b.text).width, b.w - mark - size), x = b.x + (b.w - tw - mark) / 2, c = on ? "#fff" : b.tone;
    if (b.guess) {
      const q = size * 0.36, cx = x + q, cy = b.y + b.h / 2;
      if (b.guess === "same") { line(ctx, c, size * 0.16, cx - q, cy - q * 0.4, cx + q, cy - q * 0.4); line(ctx, c, size * 0.16, cx - q, cy + q * 0.5, cx + q, cy + q * 0.5); }
      else { const v = b.guess === "up" ? -1 : 1; ctx.fillStyle = c; ctx.beginPath(); ctx.moveTo(cx, cy + v * q); ctx.lineTo(cx - q, cy - v * q * 0.8); ctx.lineTo(cx + q, cy - v * q * 0.8); ctx.fill(); }
    }
    txt(ctx, b.text, x + mark, b.y + b.h / 2 + 0.5, { size, weight: 750, color: c, max: b.w - mark - size * 0.8 });
    ctx.restore();
  }
}

function drawBadges(ctx, s, g) {
  const list = buttons(s, g).filter(b => b.kind === "badge");
  const { small, u } = g;
  for (const b of list) {
    const won = s[doneKey(b.mission)], on = s.mission === b.mission;
    ctx.save(); ctx.translate(b.x, b.y);
    if (s._hover === b.id) ctx.scale(1.1, 1.1);
    ctx.fillStyle = on ? AMBER : won ? "#fff3cf" : "rgba(255,246,226,.16)"; oval(ctx, 0, 0, b.r);
    ctx.strokeStyle = AMBER; ctx.lineWidth = small ? 1.4 : 2.2; ctx.beginPath(); ctx.arc(0, 0, b.r, 0, TAU); ctx.stroke();
    if (won) {
      ctx.fillStyle = on ? "#7a4a00" : "#c17d10"; ctx.beginPath();
      for (let i = 0; i < 10; i++) { const a = -Math.PI / 2 + (i * Math.PI) / 5, q = b.r * (i % 2 ? 0.3 : 0.7); ctx.lineTo(q * Math.cos(a), q * Math.sin(a)); }
      ctx.fill();
    } else txt(ctx, String(b.n), 0, 0.5, { size: b.r * 1.15, weight: 800, color: on ? "#3a2503" : "#ffe9bd", align: "center" });
    ctx.restore();
  }
  txt(ctx, "Nhiệm vụ", (list[0].x + list.at(-1).x) / 2, list[0].y + list[0].r + (small ? 8 : 13) * u, { size: (small ? 9.5 : 13) * u, weight: 700, color: "#ffe9bd", align: "center" });
}

/** Fireflies come out of the dark when a mission is done. */
function drawParty(ctx, s, g) {
  if (!s._party) return;
  const t = s._party.t, k = (g.small ? 0.5 : 1) * g.u;
  ctx.save(); ctx.globalCompositeOperation = "screen";
  for (let i = 0; i < 70; i++) {
    const p = clamp((t - rnd(i, 1) * 0.8) * 2, 0, 1);
    const x = rnd(i, 2) * g.w + Math.sin(t * 1.7 + i) * 26 * k, y = rnd(i, 3) * g.bench - t * 16 * k + Math.cos(t * 2.3 + i * 2) * 14 * k;
    const a = p * clamp(4 - t, 0, 1) * (0.65 + 0.35 * Math.sin(t * 6 + i * 1.7)), r = (11 + 11 * rnd(i, 4)) * k;
    const q = ctx.createRadialGradient(x, y, 0, x, y, r);
    q.addColorStop(0, `rgba(250,255,190,${a})`); q.addColorStop(0.3, `rgba(205,245,90,${0.7 * a})`); q.addColorStop(1, "rgba(160,230,60,0)");
    ctx.fillStyle = q; oval(ctx, x, y, r);
  }
  ctx.restore();
}

const moved = { onChange: s => { touch(s); turnPage(s); } };

mount({
  slug: "quang-hop",
  version: "1.0.0",
  title: "Các yếu tố ảnh hưởng đến quang hợp",
  hint: "Kéo đèn dọc thước, thả NaHCO₃, nước ấm, đá lạnh vào cốc hoặc thay bóng đèn. Đoán xem số bọt khí thay đổi thế nào rồi bấm đồng hồ để đếm trong 1 phút.",
  initialState,
  sanitize,
  transport: false,
  step(s, dt, api) {
    wake(s);
    s._clock += dt;
    const toward = (key, to, k) => { s[key] += (to - s[key]) * (1 - Math.exp(-k * dt)); };
    toward("_d", s.distance, 16);
    if (Math.abs(s._d - s.distance) < 0.02) s._d = s.distance;
    toward("_t", s.temp, 5);
    toward("_lit", s.lamp ? Math.sqrt(lightAt(s._d) / 100) : 0, 12);
    toward("_sick", s.damaged ? 1 : 0, 2.5);
    s._tube = clamp(s._tube + (s._run || s._settle ? -dt : dt) / 0.42, 0, 1);
    if (s._run) {
      const r = s._run;
      if (r.wait > 0) { // the tube is filled with water again and moves over the stem
        r.wait -= dt;
        s._gas = s._empty * clamp((r.wait - 0.15) / 0.35, 0, 1);
        if (r.wait <= 0) { s._gas = 0; s._bub = s._bub.filter(b => b.y > 1); }
      } else {
        r.t = Math.min(60, r.t + dt * s.speed);
        const due = countedBy(r.n, r.t);
        while (r.out < due) { r.out++; bubble(s, true); }
        if (r.t >= 60) { s._run = null; s._settle = { t: 0, n: r.n }; }
      }
    } else if (s._settle) {
      s._settle.t += dt;
      if (s._settle.t > 0.35 && !s._bub.some(b => b.counted)) { s._gas = s._settle.n; s._settle = null; finishCount(s, api); }
    }
    flow(s, dt);
    if (s._rings) { for (const q of s._rings) q.t += dt * 2.4; s._rings = s._rings.filter(q => q.t < 1); }
    if (s._ink && (s._ink.t += dt) > 1.4) s._ink = null;
    if (s._new != null && (s._new += dt / 0.7) >= 1) s._new = null;
    if (s._act) {
      s._act.t += dt;
      if (!s._act.item.colour && !s._act.done && s._act.t > 0.55) { s._act.done = true; s._mixed = { id: s._act.item.id, t: 0 }; }
      if (s._act.t > (s._act.item.colour ? 0.45 : 1.35)) s._act = null;
    }
    if (s._mixed && (s._mixed.t += dt / 1.6) >= 1) s._mixed = null;
    if (s._party && (s._party.t += dt) > 4) s._party = null;
  },
  controls: [
    { type: "select", key: "mission", label: "Nhiệm vụ", options: Object.entries(MISSIONS).map(([value, m]) => ({ value, label: m.label })), onChange: s => pickMission(s, s.mission) },
    { type: "button", label: "Cốc khác, thứ kìm cây cũng khác", visible: s => s.mission === "case", action: (s, api) => anotherCase(s, api) },
    { type: "heading", label: "Đổi điều kiện" },
    { type: "checkbox", key: "lamp", label: "Bật đèn", ...moved },
    { type: "slider", key: "distance", label: "Khoảng cách từ đèn tới cây", ...DIST, format: v => `${v} cm (sáng ${fmt(lightAt(v), 0)} %)`, ...moved },
    { type: "select", key: "colour", label: "Bóng LED (cùng cường độ)", options: COLOUR_IDS.map(value => ({ value, label: COLOURS[value].label })), ...moved },
    { type: "slider", key: "co2", label: "NaHCO₃ trong nước (nguồn CO₂)", ...CO2, unit: "%", digits: 1, ...moved },
    { type: "slider", key: "temp", label: "Nhiệt độ của nước", ...TEMP, unit: "°C", digits: 0, ...moved, onCommit: s => heat(s) },
    { type: "button", label: "Thay cành rong mới", visible: needsSprig, action: (s, api) => changeSprig(s, api) },
    {
      type: "button", label: "Trả lại điều kiện của lần đếm trước", visible: s => pending(s) > 0,
      action(s, api) {
        const p = prevOf(s);
        touch(s);
        Object.assign(s, { lamp: p.d > 0, distance: p.d || s.distance, co2: p.co2, temp: p.temp, colour: p.colour });
        heat(s);
        api.emit("restored", {}, "action");
      },
    },
    { type: "heading", label: "Đoán rồi đếm" },
    {
      type: "select", key: "guess", label: "Em đoán: so với lần đếm trước", disabled: s => !pending(s) || !!s._run,
      options: [{ value: "none", label: "(chưa đoán)" }, { value: "up", label: "Nhiều bọt khí hơn" }, { value: "same", label: "Vẫn như cũ" }, { value: "down", label: "Ít bọt khí hơn" }],
    },
    { type: "button", label: "Đếm bọt khí trong 1 phút", primary: true, disabled: s => !!s._run || !!s._settle || !canCount(s), action: (s, api) => startCount(s, api, s.guess) },
    { type: "select", key: "speed", label: "Đồng hồ chạy nhanh", options: SPEEDS.map(v => ({ value: v, label: `Gấp ${v} lần (1 phút = ${60 / v} giây)` })) },
    { type: "heading", label: "Sổ ghi" },
    { type: "select", key: "axis", label: "Trang sổ: số bọt khí theo", options: [{ value: "light", label: "Cường độ ánh sáng" }, { value: "co2", label: "Nồng độ CO₂" }, { value: "temp", label: "Nhiệt độ" }, { value: "colour", label: "Màu đèn" }] },
    { type: "checkbox", key: "theory", label: "Vẽ đường lí thuyết và các mức trần" },
    { type: "button", label: "Xoá các điểm đã ghi", action(s, api) { touch(s); s.points = []; s._gas = 0; api.emit("notes-cleared", {}, "action"); } },
  ],
  readouts: [
    { label: "Lần đếm gần nhất", value: s => (prevOf(s) ? `${countOf(prevOf(s))} bọt khí/phút` : "chưa đếm") },
    { label: "Nhân tố đang giới hạn", value: s => (s.theory ? FACTORS[rateNow(s).limiting] : "? (em tự tìm nhé)") },
  ],
  pointer: {
    down(p, s, api, view) {
      wake(s);
      const g = geo(view);
      const b = buttonAt(s, g, p);
      if (b) { s._press = b.id; return true; }
      const o = pointAt(s, g, p);
      if (o) { s._tip = s._tip === o ? null : o; return true; }
      s._tip = null;
      if (onLamp(s, g, p)) { s._drag = { lamp: true, from: s.distance, dx: p.x - lampX(g, s._d), sx: p.x, sy: p.y, moved: false }; return true; }
      const i = toolAt(g, p);
      if (i < 0) return false;
      s._drag = { item: SHELF[i], x: p.x, y: p.y, sx: p.x, sy: p.y, moved: false };
      return true;
    },
    move(p, s, api, view) {
      const d = s._drag;
      if (!d) return;
      const g = geo(view);
      if (!d.moved && Math.hypot(p.x - d.sx, p.y - d.sy) > 5) d.moved = true;
      if (!d.moved) return;
      if (d.lamp) {
        const to = clamp(Math.round((p.x - d.dx - g.x0) / g.cm), DIST.min, DIST.max);
        if (to !== s.distance) { touch(s); s.distance = to; turnPage(s); }
        return;
      }
      d.x = p.x; d.y = p.y;
      d.over = accepts(s, g, d.item, p);
    },
    up(p, s, api, view) {
      const g = geo(view);
      if (s._press) {
        const b = buttons(s, g).find(q => q.id === s._press);
        s._press = null;
        if (b && inButton(b, p, 6)) pressButton(s, api, b);
        return;
      }
      const d = s._drag;
      s._drag = null;
      if (!d) return;
      if (d.lamp) {
        if (!d.moved) {
          touch(s);
          s.lamp = !s.lamp;
          turnPage(s);
          api.emit("lamp-switched", { on: s.lamp ? 1 : 0 }, "action");
        } else if (s.distance !== d.from) api.emit("lamp-moved", { distance: s.distance, light: lightAt(s.distance) }, "action");
        return;
      }
      if (!d.moved) return useTool(s, api, d.item, null);
      const drop = { x: p.x, y: p.y + (g.small ? 16 : 31) * g.u };
      if (accepts(s, g, d.item, p)) useTool(s, api, d.item, drop);
      else { hush(s, d.item.colour ? "Thả bóng vào chiếc đèn để thay bóng." : "Thả vào cốc nước thì mới có tác dụng."); }
    },
    hover(p, s, api, view) {
      if (!s._bub) return;
      const g = geo(view);
      const b = buttonAt(s, g, p);
      const o = !b && pointAt(s, g, p);
      if (!s._drag) s._tip = o || null;
      const i = toolAt(g, p);
      s._hover = b?.id ?? (o ? "point" : onLamp(s, g, p) ? "lamp" : i >= 0 ? SHELF[i].id : null);
      document.querySelector("canvas").style.cursor = !s._hover ? "" : b || o ? "pointer" : "grab";
    },
  },
  draw(ctx, s, view) {
    wake(s);
    const g = geo(view);
    backdrop(ctx, g);
    drawLight(ctx, s, g);
    drawParty(ctx, s, g);
    drawNotebook(ctx, s, g);
    drawWatch(ctx, s, g);
    drawBeakerBack(ctx, s, g);
    drawThermometer(ctx, s, g);
    drawInWater(ctx, s, g);
    drawPlant(ctx, s, g);
    drawTube(ctx, s, g);
    drawBubbles(ctx, s, g);
    drawRuler(ctx, s, g);
    drawBeakerFront(ctx, s, g);
    drawLamp(ctx, s, g);
    drawShelf(ctx, s, g);
    drawGecko(ctx, s, g);
    drawTalk(ctx, s, g);
    drawRow(ctx, s, g);
    drawBadges(ctx, s, g);
    drawTip(ctx, s, g);
    drawHand(ctx, s, g);
    // what is assumed and what is only a drawing
    ctx.fillStyle = "#1c110a"; ctx.fillRect(0, g.h - g.foot, g.w, g.foot);
    txt(ctx, g.small ? `Số liệu minh hoạ, nhanh gấp ${s.speed}. Xa gấp đôi, sáng yếu đi 4 lần. Từ 45 °C cành rong hỏng hẳn.` : `Số liệu minh hoạ, hình không theo tỉ lệ, thời gian nhanh gấp ${s.speed} lần. Đèn nhỏ, phòng tối: xa gấp đôi thì ánh sáng yếu đi 4 lần. Từ 45 °C, cành rong hỏng hẳn.`,
      g.w / 2, g.h - g.foot / 2, { size: g.small ? 8.5 : 11.5, weight: 500, color: "#e3cfa8", align: "center", max: g.w - 8 });
  },
});
