import { mount, fmt, clamp } from "../../kit/v1/kit.js";
import {
  PHASES, SPEED, LANTERNS, FULL_MOONS, MISSIONS, SHADOW_R, MOON_R, TILT, initialState, sanitize, step as runMonth,
  angleOf, dayOf, turn, seenLit, phaseIndex, phaseOf, moonDir, angleAt, sunOn, viewHour, skyAngle, altitude,
  moonUp, moonRise, moonSet, lunarLabel, monthOf, latitude, eclipseAt, shadowOnDisc, isFull, shiftMonth, setShadow,
  targetOf, matches, asking, guessOf, choicesFor, newQuestion, hasSeen, seenBits, collect, photoOf, nextPhoto, startMission,
  missionMet, percent, clock, whenUp, whereUp, explain, afterGuess, advise, praise, scaleModel,
} from "./model.js";

const FONT = 'system-ui, -apple-system, "Segoe UI", Roboto, sans-serif';
const TAU = Math.PI * 2;
const RAD = Math.PI / 180;
const CREAM = "#fff3d9";
const BROWN = "#43302c";
const RED = "#d8432f";
const GOLD = "#ffc94a";
const CYAN = "#7fe3ea"; // what we can see from the Earth
const NIGHT = "#1a1f4a"; // the unlit half
const MISSION_IDS = Object.keys(MISSIONS).filter(id => id !== "none");
const LANTERN_IDS = Object.keys(LANTERNS);

const rnd = (a, b) => { const v = Math.sin(a * 12.9898 + b * 78.233) * 43758.5453; return v - Math.floor(v); };
const mix = (a, b, t) => a + (b - a) * t;
const ease = t => (t < 0.5 ? 2 * t * t : 1 - (2 - 2 * t) ** 2 / 2);
const hex = c => [1, 3, 5].map(i => parseInt(c.slice(i, i + 2), 16));
const blend = (a, b, t) => { const [p, q] = [hex(a), hex(b)]; return `rgb(${p.map((v, i) => Math.round(mix(v, q[i], t))).join(",")})`; };

// ---------- small drawing helpers ----------
const rr = (ctx, x, y, w, h, r) => { ctx.beginPath(); ctx.roundRect(x, y, w, h, r); };
const disc = (ctx, x, y, r) => { ctx.beginPath(); ctx.arc(x, y, Math.max(0, r), 0, TAU); ctx.fill(); };
const oval = (ctx, x, y, a, b, rot = 0) => { ctx.beginPath(); ctx.ellipse(x, y, a, b, rot, 0, TAU); ctx.fill(); };
const poly = (ctx, ...p) => { ctx.beginPath(); for (let i = 0; i < p.length; i += 2) ctx.lineTo(p[i], p[i + 1]); ctx.closePath(); ctx.fill(); };
const line = (ctx, color, width, ...p) => {
  ctx.strokeStyle = color; ctx.lineWidth = width; ctx.lineCap = "round"; ctx.lineJoin = "round";
  ctx.beginPath(); for (let i = 0; i < p.length; i += 2) ctx.lineTo(p[i], p[i + 1]); ctx.stroke();
};
/** Everything filled inside `paint` throws a shadow, like a sheet of cut paper lying on the one below. */
const lifted = (ctx, depth, paint) => {
  ctx.save();
  ctx.shadowColor = "rgba(4,6,28,.55)"; ctx.shadowBlur = depth * 2 * dpr(); ctx.shadowOffsetY = depth * 0.7 * dpr();
  paint(ctx);
  ctx.restore();
};
const glow = (ctx, x, y, r, rgb, a) => {
  if (a <= 0.01) return;
  const g = ctx.createRadialGradient(x, y, 0, x, y, r);
  g.addColorStop(0, `rgba(${rgb},${a})`); g.addColorStop(0.4, `rgba(${rgb},${a * 0.4})`); g.addColorStop(1, `rgba(${rgb},0)`);
  ctx.fillStyle = g; ctx.fillRect(x - r, y - r, 2 * r, 2 * r);
};

const setFont = (ctx, size, weight) => (ctx.font = `${weight} ${size}px ${FONT}`);
function txt(ctx, text, x, y, { size = 14, weight = 600, color = CREAM, align = "left" } = {}) {
  setFont(ctx, size, weight);
  ctx.fillStyle = color; ctx.textAlign = align; ctx.textBaseline = "middle";
  ctx.fillText(text, x, y);
}
function wrap(ctx, text, maxW) {
  const out = [];
  let cur = "";
  for (const word of text.split(" ")) {
    const next = cur ? `${cur} ${word}` : word;
    if (cur && ctx.measureText(next).width > maxW) { out.push(cur); cur = word; } else cur = next;
  }
  return [...out, cur];
}
/** Text in a box: wrapped, shrunk until it fits, centred vertically on y + h / 2 (or from the top). */
function block(ctx, text, x, y, w, h, { size = 14, min = 8, weight = 600, color = CREAM, align = "left", lead = 1.25, top = false } = {}) {
  let lines;
  for (;; size -= 0.5) {
    setFont(ctx, size, weight);
    lines = wrap(ctx, text, w);
    if (size <= min || (lines.length * size * lead <= h + 1 && lines.every(l => ctx.measureText(l).width <= w))) break;
  }
  const lh = size * lead;
  const ax = align === "center" ? x + w / 2 : align === "right" ? x + w : x;
  let ly = (top ? y : y + (h - lines.length * lh) / 2) + lh / 2;
  for (const l of lines) { txt(ctx, l, ax, ly, { size, weight, color, align }); ly += lh; }
  return lines.length * lh;
}

const dpr = () => Math.min(3, window.devicePixelRatio || 1);
const store = new Map();
/** Paint once into an offscreen canvas of w×h CSS px; `key` must name everything the picture depends on. */
function cached(key, w, h, paint) {
  const k = `${key}|${Math.round(w)}x${Math.round(h)}@${dpr()}`;
  let c = store.get(k);
  if (!c) {
    if (store.size > 90) store.clear();
    c = document.createElement("canvas");
    c.width = Math.max(1, Math.ceil(w * dpr())); c.height = Math.max(1, Math.ceil(h * dpr()));
    const x = c.getContext("2d");
    x.scale(dpr(), dpr());
    paint(x);
    store.set(k, c);
  }
  return c;
}

/** A cream sheet of paper with its shadow. */
function sheet(ctx, c, radius, depth) {
  const m = depth * 4;
  const pic = cached(`sheet${radius}`, c.w + 2 * m, c.h + 2 * m, x => lifted(x, depth, () => { x.fillStyle = CREAM; rr(x, m, m, c.w, c.h, radius); x.fill(); }));
  ctx.drawImage(pic, c.x - m, c.y - m, c.w + 2 * m, c.h + 2 * m);
}

// ---------- the Moon as we see it ----------
// Dark plains of the near side, roughly where they are (x right, y up, half axes, depth), and bright young craters.
const MARIA = [
  [-0.3, 0.5, 0.3, 0.25, 0.3], [0.26, 0.45, 0.18, 0.16, 0.32], [0.44, 0.16, 0.25, 0.18, 0.34], [0.79, 0.3, 0.09, 0.12, 0.34], [0.72, -0.08, 0.13, 0.2, 0.28],
  [0.5, -0.27, 0.11, 0.1, 0.24], [-0.68, 0.2, 0.2, 0.46, 0.27], [-0.36, 0.1, 0.24, 0.16, 0.22], [-0.6, -0.4, 0.12, 0.11, 0.28], [-0.24, -0.34, 0.24, 0.17, 0.26], [0.02, 0.79, 0.48, 0.05, 0.18],
];
const CRATERS = [[-0.14, -0.68, 0.07], [-0.33, 0.16, 0.05], [-0.62, 0.13, 0.035], [0.2, -0.55, 0.05], [0.42, -0.62, 0.04], [0.1, -0.12, 0.03]];
const step01 = (a, b, v) => { const t = clamp((v - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };
function albedo(x, y) {
  let v = 1;
  for (const [cx, cy, a, b, d] of MARIA) {
    const q = Math.hypot((x - cx) / a, (y - cy) / b) + 0.13 * Math.sin(9 * x + 5 * cy) * Math.cos(8 * y + 3 * cx);
    v -= d * (1 - step01(0.72, 1.12, q));
  }
  for (const [cx, cy, r] of CRATERS) {
    const q = Math.hypot(x - cx, y - cy) / r;
    v += 0.2 * (1 - step01(0.6, 1.3, q)) + 0.06 * (1 - step01(1, 4, q));
  }
  return clamp(v, 0.5, 1.12);
}

const tables = new Map();
/** Per pixel of a disc of radius R: x, y, edge, texture, shading towards the limb. Costly, so kept per size. */
function moonTable(R) {
  if (tables.has(R)) return tables.get(R);
  if (tables.size > 12) tables.clear();
  const n = 2 * Math.ceil(R) + 2, px = 1 / R;
  const v = new Float32Array(n * n * 5);
  for (let j = 0, o = 0; j < n; j++) for (let i = 0; i < n; i++, o += 5) {
    const x = (i + 0.5 - n / 2) * px, y = -(j + 0.5 - n / 2) * px, d = Math.hypot(x, y);
    v[o] = x; v[o + 1] = y; v[o + 2] = clamp((1 - d) / px + 0.5, 0, 1);
    if (!v[o + 2]) continue;
    v[o + 3] = R > 24 ? albedo(x, y) : 1;
    v[o + 4] = Math.min(1.02, v[o + 3]) * mix(0.88, 1, Math.sqrt(Math.max(0, 1 - d * d)));
  }
  const table = { n, px, v };
  tables.set(R, table);
  return table;
}

/** Paint the disc pixel by pixel: every point is lit or not by the same rule the model tests, sunOn(). */
function paintMoon(c, R, deg, { shade = null, sun = true, solid = false, warm = 0 } = {}) {
  const { n, px, v } = moonTable(R);
  if (c.width !== n) c.width = c.height = n;
  const ctx = c.getContext("2d");
  const img = ctx.createImageData(n, n);
  const out = img.data;
  const base = solid ? [58, 66, 110] : [70, 82, 128];
  const tone = [255, mix(243, 214, warm), mix(206, 140, warm)];
  const soft = Math.max(0.05, 1.6 * px);
  for (let o = 0, q = 0; o < v.length; o += 5, q += 4) {
    const edge = v[o + 2];
    if (!edge) continue;
    const x = v[o], y = v[o + 1], tex = v[o + 3];
    const lit = sun ? step01(-0.6 * px, soft, sunOn(x > 1 ? 1 : x, y, deg)) : 0;
    let inside = 0, depth = 0;
    if (shade && lit) {
      const far = Math.hypot(x - shade.x, y - shade.y);
      inside = 1 - step01(shade.r - 0.05, shade.r + 0.05, far);
      depth = 0.55 + 0.45 * clamp(far / shade.r, 0, 1);
    }
    for (let m = 0; m < 3; m++) {
      let l = tone[m] * v[o + 4];
      if (inside) l = mix(l, (shade.total ? [196, 84, 52][m] * depth : [92, 44, 48][m]) * (0.6 + 0.4 * tex), inside);
      out[q + m] = mix(base[m], l, lit);
    }
    out[q + 3] = 255 * edge * mix(solid ? 1 : 0.34 * tex, 1, lit);
  }
  ctx.putImageData(img, 0, 0);
  return c;
}
const icons = new Map();
/** A small Moon of one of the eight phases, for buttons, calendar and photo. */
function moonIcon(ctx, x, y, R, deg) {
  const q = Math.max(2, dpr());
  const key = `${deg}|${Math.round(R * q)}`;
  if (!icons.has(key)) icons.set(key, paintMoon(document.createElement("canvas"), R * q, deg, { solid: true }));
  const c = icons.get(key);
  const side = c.width / q;
  ctx.drawImage(c, x - side / 2, y - side / 2, side, side);
}

// ---------- layout ----------
function geo(view) {
  const { w, h } = view;
  const small = w < 600 || h < 440;
  const gap = small ? 4 : 10;
  const head = small ? 52 : 86;
  const foot = small ? 12 : 20;
  const stripH = small ? 42 : 82;
  const top = head;
  const bodyH = Math.max(120, h - head - foot - stripH - gap * 2);
  const yw = small ? clamp(w * 0.44, 120, bodyH * 1.25) : clamp(w * 0.445, 260, bodyH * 0.86);
  const plaque = small ? 34 : 54;
  const yard = { x: w - yw - gap, y: top, w: yw, h: bodyH - plaque, plaque };
  const sw = w - yw - gap * 2;
  const cardH = Math.min(small ? 88 : 150, bodyH * 0.34);
  const mr = small ? 13 : 24;
  const areaH = bodyH - cardH - gap;
  const sunRoom = small ? 24 : 74;
  const r = Math.max(30, Math.min(areaH / 2 - mr - (small ? 8 : 16), (sw - sunRoom - 2 * mr - (small ? 8 : 16)) / 2));
  const E = { x: sw - r - mr - (small ? 5 : 12) - Math.max(0, (sw - sunRoom - 2 * (r + mr)) * 0.36), y: top + areaH / 2 + (small ? 2 : 4) };
  const er = r * 0.25;
  const card = { x: gap, y: top + areaH + gap, w: sw - gap, h: cardH };
  const strip = { x: gap, y: top + bodyH + gap, w: w - 2 * gap, h: stripH };
  const sunR = small ? 60 : 118;
  const sun = { x: Math.min(E.x - r - mr - sunR - (small ? 4 : 18), -sunR * 0.15), y: E.y, r: sunR };
  // the yard: a big Moon on its arc from the eastern to the western horizon
  const R = Math.min(yw * 0.225, yard.h * 0.165);
  const hy = yard.y + yard.h * 0.655;
  const topY = yard.y + R + (small ? 35 : 54);
  return { small, w, h, gap, head, foot, top, areaH, sw, yard, card, strip, E, r, mr, er, sun, R, hy, arc: { x: yard.x + yw / 2, rx: yw / 2 - R - (small ? 4 : 8), ry: hy - topY } };
}
const onOrbit = (g, deg, lift = 0) => { const d = moonDir(deg); return { x: g.E.x + d.x * (g.r + lift), y: g.E.y + d.y * (g.r + lift) }; };
const inSky = (g, deg) => { const a = skyAngle(deg) * RAD; return { x: g.arc.x + g.arc.rx * Math.sin(a), y: g.hy - g.arc.ry * Math.cos(a) }; };
const slotAt = (g, i) => ({ x: g.strip.x + (g.strip.w * i) / 8, y: g.strip.y, w: g.strip.w / 8, h: g.strip.h });
const cardMode = s => (asking(s) ? "guess" : s.mission === "photo" ? "photo" : s.shadow ? "side" : "halves");
const kidAt = g => ({ x: g.yard.x + g.yard.w * 0.6, y: g.yard.y + g.yard.h * 0.955, k: (g.yard.w / 392) * (g.small ? 1.3 : 1.12) });
const boatAt = g => ({ x: g.yard.x + g.yard.w * 0.83, y: g.hy + g.yard.h * 0.062, k: (g.yard.w / 392) * (g.small ? 1.15 : 0.95) });

/** Everything that can be tapped besides the Moon. Each has its twin in the panel, except the small talk. */
function buttons(s, g) {
  const out = [];
  const { small, card, strip, E, r, mr } = g;
  const box = (id, x, y, w, h, more) => out.push({ id, x, y, w, h, ...more });
  const lr = small ? 11 : 17;
  MISSION_IDS.forEach((id, i) => {
    const x = g.w - (small ? 5 : 16) - lr - (MISSION_IDS.length - 1 - i) * (small ? 24 : 46);
    out.push({ id: `mission-${id}`, kind: "lantern", mission: id, n: i + 1, cx: x, cy: small ? 20 : 32, r: lr });
  });
  const ch = small ? 24 : 34;
  const cy = g.top + g.areaH - ch;
  box("run", small ? 4 : 12, cy, small ? 62 : 142, ch, { kind: "chip", text: s._run ? (small ? "❚❚ Dừng" : "❚❚ Dừng lại") : small ? "▶ 1 tháng" : "▶ Chạy một tháng", on: !!s._run });
  const bw = small ? 50 : 136;
  box("shadow", g.sw - bw - (small ? 0 : 4), cy, bw, ch, { kind: "chip", text: small ? "Bóng" : "Bóng Trái Đất", on: s.shadow });
  const mode = cardMode(s);
  if (mode === "guess") {
    const list = choicesFor(targetOf(s));
    const R = small ? Math.min(17, card.h * 0.21) : Math.min(31, card.h * 0.21);
    const y0 = card.y + (small ? card.h - R - 7 : card.h - R - 33);
    list.forEach((p, i) => out.push({ id: `guess-${p}`, kind: "choice", phase: p, cx: card.x + (card.w * (i + 0.5)) / list.length, cy: y0, r: R }));
  } else {
    const pw = small ? 84 : 146, ph = small ? 22 : 32;
    if (mode === "photo") box("next-photo", card.x + card.w - pw - (small ? 5 : 12), card.y + card.h - ph - (small ? 5 : 11), pw, ph, { kind: "pill", text: "Đổi ảnh khác" });
    else if (mode === "halves" && s.mission !== "none") {
      const next = MISSION_IDS.find(id => !s._won?.[id]);
      if (s._done && next) box(`next-${next}`, card.x + card.w - pw - (small ? 5 : 12), card.y + card.h - ph - (small ? 5 : 11), pw, ph, { kind: "pill", mission: next, text: `${small ? "Nhiệm vụ" : "Sang nhiệm vụ"} ${MISSION_IDS.indexOf(next) + 1}` });
    } else if (mode === "halves") box("ask", card.x + card.w - pw - (small ? 5 : 12), card.y + card.h - ph - (small ? 5 : 11), pw, ph, { kind: "pill", text: small ? "Đoán tiếp" : "Câu đoán khác" });
    else {
      const q = small ? 24 : 34;
      box("month-prev", card.x + card.w - (small ? 86 : 196), card.y + card.h - q - (small ? 4 : 8), q, q, { kind: "pill", text: "‹", by: -1 });
      box("month-next", card.x + card.w - q - (small ? 4 : 10), card.y + card.h - q - (small ? 4 : 8), q, q, { kind: "pill", text: "›", by: 1 });
    }
  }
  for (let i = 0; i < 8; i++) { const c = slotAt(g, i); box(`slot-${i}`, c.x, strip.y, c.w, strip.h, { kind: "slot", phase: i }); }
  box("sun", 0, g.sun.y - g.sun.r * 0.72, Math.max(small ? 30 : 60, E.x - r - mr - (small ? 0 : 6)), g.sun.r * 1.44, { kind: "talk" });
  out.push({ id: "earth", kind: "talk", cx: E.x, cy: E.y, r: g.er + 6 });
  const kid = kidAt(g), boat = boatAt(g);
  box("lantern", kid.x - 62 * kid.k, kid.y - 128 * kid.k, 44 * kid.k, 62 * kid.k, { kind: "talk" });
  box("kid", kid.x - 22 * kid.k, kid.y - 100 * kid.k, 44 * kid.k, 100 * kid.k, { kind: "talk" });
  box("boat", boat.x - 40 * boat.k, boat.y - 40 * boat.k, 80 * boat.k, 52 * boat.k, { kind: "talk" });
  return out;
}
const inside = (b, p, pad = 2) =>
  b.r ? Math.hypot(p.x - b.cx, p.y - b.cy) <= b.r + pad + (b.kind === "lantern" ? 3 : 0) : p.x >= b.x - pad && p.x <= b.x + b.w + pad && p.y >= b.y - pad && p.y <= b.y + b.h + pad;

/** What is under the pointer: "moon", "orbit", a button, or null. */
function pick(s, g, p) {
  const m = onOrbit(g, angleOf(s.day));
  const d = Math.hypot(p.x - m.x, p.y - m.y);
  if (d <= g.mr + 6) return { id: "moon" };
  const b = buttons(s, g).find(q => inside(q, p));
  if (b && b.kind !== "talk") return b;
  if (d <= Math.max(g.mr + 14, 30)) return { id: "moon" };
  if (b) return b;
  const away = Math.hypot(p.x - g.E.x, p.y - g.E.y);
  return p.x < g.sw && Math.abs(away - g.r) < (g.small ? 18 : 28) ? { id: "orbit" } : null;
}

// ---------- what the learner does ----------
// A state that arrives from the host is shown as it is and reports nothing.
function wake(s) {
  if (s._clock != null) return;
  s._clock = 0;
  s._won = {};
  s._peek = asking(s) && matches(s);
  s._full = seenBits(s) === 255;
  s._moons = {};
  if (s.mission !== "none" && missionMet(s, s.mission)) s._won[s.mission] = true;
  s._done = s._touched = s.mission !== "none" && !!s._won[s.mission];
}

/** The Moon moves by `by` degrees: everything it passes counts as seen. */
function move(s, by) {
  const from = angleOf(s.day);
  s.day = dayOf(from + by);
  collect(s, from, by);
  if (asking(s) && s._fly?.why !== "guess") {
    const to = turn(45 * targetOf(s), from);
    if (matches(s) || (Math.sign(to) === Math.sign(by) && Math.abs(to) <= Math.abs(by))) s._peek = true;
  }
}

function fly(s, to, why, { forward = false, extra = 0 } = {}) {
  const from = angleOf(s.day);
  const by = forward ? ((((to - from) % 360) + 360) % 360) + extra : turn(to, from);
  s._run = null;
  s._fly = { from, by, done: 0, t: 0, dur: why === "guess" ? clamp(Math.abs(by) / 80, 0.5, 3.6) : clamp(Math.abs(by) / 130, 0.3, 2.4), why };
}

function moved(s, api) {
  s._touched = true;
  s._verdict = "";
  const deg = angleOf(s.day);
  api.emit("moon-placed", { day: Math.round(s.day * 100) / 100, phase: phaseIndex(deg), lit: Math.round(seenLit(s) * 1000) / 1000 }, "result");
  calendar(s, api);
  if (asking(s) && matches(s)) reveal(s, api);
  checkMoon(s, api);
  finishMission(s, api);
  api.sync();
}

function calendar(s, api) {
  if (s._full || seenBits(s) !== 255) return;
  s._full = true;
  s._party = { t: 0, big: false };
  api.emit("month-collected", {}, "goal");
}

/** The asked place is reached: compare with the guess, if there was one. */
function reveal(s, api) {
  const g = guessOf(s);
  const fair = !s._peek;
  s.solved = true;
  s._peek = false;
  if (g < 0) return;
  const right = g === targetOf(s);
  s._verdict = right ? "right" : "wrong";
  api.emit("guess-checked", { position: targetOf(s), guess: g, correct: right ? 1 : 0 }, "result");
  if (right) {
    s._party = { t: 0, big: false };
    if (fair) api.emit("prediction-correct", { position: targetOf(s) }, "goal");
  }
}

/** With the shadow shown and the Moon at full: does this month's Moon meet the shadow? Told once per month. */
function checkMoon(s, api) {
  if (!s.shadow || s.sun === false || !isFull(s)) return;
  const m = monthOf(s);
  if (s._moons[m]) return;
  s._moons[m] = true;
  api.emit("full-moon-checked", { month: m, latitude: Math.round(latitude(m) * 100) / 100, eclipse: eclipseAt(m) }, "result");
}

function finishMission(s, api) {
  const id = s.mission;
  if (id === "none" || !missionMet(s, id)) { s._done = false; return; }
  if (!s._done) s._party = { t: 0, big: true };
  s._done = true;
  if (s._won[id]) return;
  s._won[id] = true;
  api.emit("mission-done", { mission: MISSION_IDS.indexOf(id) + 1 }, "goal");
}

function pickMission(s, id) {
  wake(s);
  s._fly = s._run = s._say = null;
  startMission(s, id);
  s._touched = s._done = false;
  s._verdict = "";
  if (id !== "none") collect(s, angleOf(s.day));
}

function tryGuess(s) {
  if (!asking(s)) return;
  s._touched = true;
  if (matches(s)) fly(s, 45 * targetOf(s), "guess");
  else fly(s, 45 * targetOf(s), "guess", { forward: true });
}

function ask(s, api) {
  newQuestion(s);
  s._verdict = "";
  s._touched = s._done = false;
  s._peek = matches(s);
  if (s._peek) { s.target = (s.target + 3) % 8; s._peek = false; } // never ask about the place it already stands on
  api.sync();
  api.emit("new-question", { target: targetOf(s) }, "action");
}

function toggleRun(s, api) {
  s._fly = null;
  if (s._run) { s._run = null; return moved(s, api); }
  s._run = { left: 360 };
  s._touched = true;
  s._verdict = "";
  api.sync();
  api.emit("month-run", { speed: s.speed }, "action");
}

/** One full moon later: the Moon goes once round, back to the place of the full moon. */
function toFullMoon(s) {
  s._touched = true;
  fly(s, 180, "month", { forward: true, extra: Math.abs(turn(angleOf(s.day), 180)) < 20 ? 360 : 0 });
  s._fly.dur = Math.min(s._fly.dur, 1.3);
}

function shadowChanged(s) {
  setShadow(s, s.shadow);
  if (s.shadow) { s.quiz = false; s.guess = "none"; s.sun = true; } else if (s.mission === "shadow") pickMission(s, "none");
  s._done = false;
  s._touched = true;
  s._verdict = "";
}

const say = (s, x, y, text) => { s._say = { x, y, text, t: 5 }; };

function press(s, api, g, b) {
  if (b.kind !== "talk") s._say = null;
  if (b.mission) {
    pickMission(s, s.mission === b.mission ? "none" : b.mission);
    api.sync();
    api.emit("param", { key: "mission", value: s.mission }, "param");
  } else if (b.kind === "choice") {
    s.guess = String(b.phase);
    api.sync();
    api.emit("param", { key: "guess", value: s.guess }, "param");
    tryGuess(s);
  } else if (b.id === "ask") ask(s, api);
  else if (b.id === "next-photo") changePhoto(s, api);
  else if (b.by) {
    shiftMonth(s, b.by);
    toFullMoon(s);
    api.sync();
    api.emit("param", { key: "month", value: s.month }, "param");
  } else if (b.id === "run") toggleRun(s, api);
  else if (b.id === "shadow") {
    s.shadow = !s.shadow;
    shadowChanged(s);
    api.sync();
    api.emit("param", { key: "shadow", value: s.shadow }, "param");
  } else if (b.kind === "slot") {
    if (s.mission !== "none") { const c = slotAt(g, b.phase); return say(s, c.x + c.w / 2, c.y, "Đang làm nhiệm vụ: em hãy tự kéo Mặt Trăng nhé."); }
    fly(s, 45 * b.phase, "slot");
  } else if (b.id === "sun") {
    s.sun = !s.sun;
    sunChanged(s);
    api.sync();
    api.emit("param", { key: "sun", value: s.sun }, "param");
  } else if (b.id === "earth") {
    const q = scaleModel(24);
    say(s, g.E.x, g.E.y - g.er, `Hình không theo tỉ lệ. Nếu Trái Đất là quả bóng rổ thì Mặt Trăng chỉ bằng quả bóng tennis, ở cách xa khoảng ${fmt(q.distance, 0)} m!`);
  } else if (b.id === "lantern") {
    s.lantern = LANTERN_IDS[(LANTERN_IDS.indexOf(s.lantern) + 1) % LANTERN_IDS.length];
    s._swing = 1;
    api.sync();
    api.emit("param", { key: "lantern", value: s.lantern }, "param");
  } else if (b.id === "kid") say(s, b.x + b.w / 2, b.y, whenUp(angleOf(s.day)));
  else if (b.id === "boat") say(s, b.x + b.w / 2, b.y, "Đèn trên thuyền gọi mực tới. Đêm sáng trăng, mực ít tìm đến đèn.");
}

function changePhoto(s, api) {
  nextPhoto(s);
  s._done = s._touched = false;
  if (missionMet(s, "photo")) s.day = dayOf(45 * photoOf(s) + 180);
  api.sync();
  api.emit("photo-changed", { photo: photoOf(s) }, "action");
}
function sunChanged(s) {
  s._party = null;
  s._touched = true;
  s._verdict = "";
}

// ---------- space, in layers of cut paper ----------
/** Rings of paper around the Sun, from its glow out to the dark; drawn once per size. */
function paintSpace(ctx, g) {
  const { sun, w, h, small } = g;
  ctx.fillStyle = "#12163a"; ctx.fillRect(0, 0, w, h);
  const rings = [[5.2, "#171b45"], [4.1, "#1e2152"], [3.15, "#29275f"], [2.45, "#3c2f68"], [1.95, "#5b3769"], [1.58, "#8a4262"], [1.3, "#c05a4a"], [1.12, "#ea8a3a"]];
  rings.forEach(([k, color], i) => lifted(ctx, small ? 3 : 7, () => {
    const R = sun.r * k + (small ? 0 : 4);
    ctx.fillStyle = color;
    ctx.beginPath();
    for (let a = 0; a <= 360; a += 3) { // a hand-cut, slightly wavy edge
      const q = R * (1 + 0.012 * Math.sin(a * RAD * (7 + i)) + 0.008 * Math.sin(a * RAD * 13 + i * 2));
      ctx.lineTo(sun.x + q * Math.cos(a * RAD), sun.y + q * Math.sin(a * RAD));
    }
    ctx.closePath(); ctx.fill();
  }));
  for (let i = 0; i < (small ? 60 : 150); i++) {
    const x = rnd(i, 1) * w, y = rnd(i, 2) * h;
    const far = Math.hypot(x - sun.x, y - sun.y) / sun.r;
    if (far < 2.4) continue;
    ctx.fillStyle = `rgba(255,240,205,${0.25 + 0.6 * rnd(i, 3)})`;
    const q = (small ? 0.8 : 1.3) * (0.5 + rnd(i, 4));
    if (i % 11) disc(ctx, x, y, q);
    else { ctx.beginPath(); for (let k = 0; k < 8; k++) { const a = k * 45 * RAD, z = k % 2 ? q * 0.8 : q * 3; ctx.lineTo(x + z * Math.cos(a), y + z * Math.sin(a)); } ctx.closePath(); ctx.fill(); }
  }
}

function paintGrain(ctx, w, h) {
  for (let i = 0; i < (w * h) / 90; i++) {
    ctx.fillStyle = i % 2 ? "rgba(255,255,255,.05)" : "rgba(0,0,0,.05)";
    ctx.fillRect(rnd(i, 5) * w, rnd(i, 6) * h, 1.2, 1.2);
  }
}

function drawSun(ctx, s, g) {
  const { sun, small } = g;
  const hot = s._hover === "sun";
  const on = s._light;
  if (on > 0.02) glow(ctx, sun.x, sun.y, sun.r * 2.1, "255,190,90", 0.55 * on);
  // two paper Suns, burning and switched off, faded into each other
  const half = sun.r * 1.25;
  const paper = (ray, rim, core) => x => {
    x.translate(half, half);
    lifted(x, small ? 2 : 5, () => {
      x.fillStyle = ray; x.beginPath();
      for (let i = 0; i < 72; i++) { const a = (i / 72) * TAU, q = sun.r * (i % 2 ? 0.93 : 1.07); x.lineTo(q * Math.cos(a), q * Math.sin(a)); }
      x.closePath(); x.fill();
    });
    lifted(x, small ? 2 : 4, () => { x.fillStyle = rim; disc(x, 0, 0, sun.r * 0.89); });
    x.fillStyle = core; disc(x, 0, 0, sun.r * 0.74);
  };
  ctx.save();
  ctx.translate(sun.x, sun.y);
  ctx.rotate(s._clock * 0.03);
  if (hot) ctx.scale(1.03, 1.03);
  if (on < 0.99) ctx.drawImage(cached("sunOff", 2 * half, 2 * half, paper("#4a3350", "#5a3f58", "#66485f")), -half, -half, 2 * half, 2 * half);
  if (on > 0.01) { ctx.globalAlpha = on; ctx.drawImage(cached("sunOn", 2 * half, 2 * half, paper("#ffb63d", "#ffd75e", "#ffe795")), -half, -half, 2 * half, 2 * half); }
  ctx.restore();
}

/** Specks of light that travel in straight lines and stop where the Earth or the Moon is in the way. */
function drawLight(ctx, s, g, m) {
  if (s._light < 0.05) return;
  const { E, er, mr, small } = g;
  const x0 = g.sun.x + g.sun.r * 1.1, x1 = g.sw;
  const n = small ? 9 : 13;
  const y0 = g.top + (small ? 22 : 36), y1 = g.top + g.areaH - (small ? 28 : 46);
  ctx.lineCap = "round";
  ctx.lineWidth = small ? 1.3 : 2;
  for (let i = 0; i < n; i++) {
    const y = y0 + ((y1 - y0) * (i + 0.5)) / n;
    let end = x1;
    if (Math.abs(y - E.y) < er) end = Math.min(end, E.x - Math.sqrt(er * er - (y - E.y) ** 2) - 3);
    if (Math.abs(y - m.y) < mr) end = Math.min(end, m.x - Math.sqrt(mr * mr - (y - m.y) ** 2) - 3);
    const span = small ? 46 : 84;
    const off = ((s._clock * (small ? 26 : 46) + rnd(i, 9) * span) % span) - span;
    for (let x = x0 + off; x < end; x += span) {
      const a = Math.max(x, x0), b = Math.min(x + (small ? 9 : 17), end);
      if (b <= a) continue;
      ctx.strokeStyle = `rgba(255,214,120,${(0.62 * s._light * clamp(1.15 - (a - x0) / (x1 - x0), 0.25, 1)).toFixed(3)})`;
      ctx.beginPath(); ctx.moveTo(a, y); ctx.lineTo(b, y); ctx.stroke();
    }
  }
}

function paintEarth(ctx, R) {
  ctx.translate(R + 2, R + 2);
  const sea = ctx.createRadialGradient(-R * 0.3, 0, R * 0.1, 0, 0, R);
  sea.addColorStop(0, "#69c4ec"); sea.addColorStop(1, "#2f83c9");
  ctx.fillStyle = sea; disc(ctx, 0, 0, R);
  ctx.save(); ctx.beginPath(); ctx.arc(0, 0, R, 0, TAU); ctx.clip();
  // land around the North Pole, a free drawing; +x is where the yard stands
  ctx.fillStyle = "#77b255";
  ctx.beginPath(); ctx.moveTo(R * 0.25, -R * 0.35);
  ctx.bezierCurveTo(R * 0.6, -R * 0.75, R * 1.05, -R * 0.4, R * 1.1, 0); ctx.bezierCurveTo(R * 1.05, R * 0.25, R * 0.7, R * 0.2, R * 0.55, R * 0.42);
  ctx.bezierCurveTo(R * 0.35, R * 0.62, R * 0.1, R * 0.4, R * 0.25, R * 0.12); ctx.closePath(); ctx.fill();
  oval(ctx, -R * 0.62, R * 0.12, R * 0.24, R * 0.42, 0.3); oval(ctx, -R * 0.2, -R * 0.66, R * 0.3, R * 0.17, -0.3); oval(ctx, -R * 0.12, R * 0.78, R * 0.2, R * 0.13);
  ctx.fillStyle = "#98c86a"; oval(ctx, R * 0.62, -R * 0.2, R * 0.22, R * 0.16); oval(ctx, -R * 0.66, R * 0.02, R * 0.1, R * 0.18);
  ctx.fillStyle = "#f2f8ff"; oval(ctx, 0, 0, R * 0.2, R * 0.17); // ice at the pole
  ctx.restore();
}

function drawEarth(ctx, s, g) {
  const { E, er, small } = g;
  const d = moonDir(s._spin); // where on the globe the yard is, at the hour shown
  const a = Math.atan2(d.y, d.x);
  lifted(ctx, small ? 2 : 5, () => { ctx.fillStyle = "#2f83c9"; disc(ctx, E.x, E.y, er); });
  const c = cached("earth", 2 * er + 4, 2 * er + 4, x => paintEarth(x, er));
  ctx.save(); ctx.translate(E.x, E.y); ctx.rotate(a); ctx.drawImage(c, -er - 2, -er - 2, 2 * er + 4, 2 * er + 4); ctx.restore();
  ctx.fillStyle = "rgba(16,19,64,.74)"; // night half, away from the Sun
  ctx.beginPath(); ctx.arc(E.x, E.y, er + 0.4, -Math.PI / 2, Math.PI / 2); ctx.fill();
  if (s._light < 0.99) { ctx.fillStyle = `rgba(16,19,64,${0.74 * (1 - s._light)})`; ctx.beginPath(); ctx.arc(E.x, E.y, er + 0.4, Math.PI / 2, -Math.PI / 2); ctx.fill(); }
  // the house and the child
  const q = (er / 40) * (small ? 1.7 : 1.15);
  ctx.save(); ctx.translate(E.x + d.x * er, E.y + d.y * er); ctx.rotate(a + Math.PI / 2); ctx.scale(q, q);
  ctx.fillStyle = "#f2c25b"; ctx.fillRect(-13, -7, 12, 8);
  ctx.fillStyle = RED; poly(ctx, -15.5, -6.5, -7, -14, 1.5, -6.5);
  ctx.fillStyle = "#7a3a22"; ctx.fillRect(-8.6, -4.5, 3.4, 5);
  ctx.fillStyle = "#ffd257"; rr(ctx, 3.6, -7.4, 5, 8, 2); ctx.fill();
  ctx.fillStyle = "#2a1a1c"; disc(ctx, 6.1, -9.6, 3);
  ctx.restore();
}
const eyeAt = (s, g) => { const d = moonDir(s._spin), q = (g.er / 40) * (g.small ? 1.7 : 1.15); return { x: g.E.x + d.x * (g.er + 9 * q) - d.y * 6 * q, y: g.E.y + d.y * (g.er + 9 * q) + d.x * 6 * q }; };

/** Lines of sight from the child to the edges of the Moon. */
function drawSight(ctx, s, g, m) {
  const deg = angleOf(s.day);
  const a = clamp(altitude(deg) / 10, 0, 1);
  if (a <= 0) return;
  const e = eyeAt(s, g);
  const dx = m.x - e.x, dy = m.y - e.y, l = Math.hypot(dx, dy) || 1;
  const nx = (-dy / l) * (g.mr + 1), ny = (dx / l) * (g.mr + 1);
  const f = ctx.createLinearGradient(e.x, e.y, m.x, m.y);
  f.addColorStop(0, `rgba(127,227,234,${0.08 * a})`); f.addColorStop(1, `rgba(127,227,234,${0.34 * a})`);
  ctx.fillStyle = f; poly(ctx, e.x, e.y, m.x + nx, m.y + ny, m.x - nx, m.y - ny);
  ctx.save(); ctx.globalAlpha = 0.75 * a; ctx.setLineDash([5, 5]); ctx.lineDashOffset = s._clock * 14;
  line(ctx, CYAN, g.small ? 1 : 1.4, e.x, e.y, m.x + nx, m.y + ny); line(ctx, CYAN, g.small ? 1 : 1.4, e.x, e.y, m.x - nx, m.y - ny);
  ctx.restore();
}

/** A Moon seen from above the North Pole. The half towards the Sun is lit, always. `lit` fades with the Sun. */
function moonFromAbove(ctx, x, y, R, deg, lit, { arcs = true, tree = true, red = 0 } = {}) {
  const toE = -deg * RAD; // canvas angle from the Moon to the Earth
  if (tree) { // a mark in the middle of the near side: the banyan of the old story
    ctx.save(); ctx.translate(x + Math.cos(toE) * R * 0.95, y + Math.sin(toE) * R * 0.95); ctx.rotate(toE + Math.PI / 2); ctx.scale(R / 24, R / 24);
    ctx.fillStyle = "#6b4a2f"; ctx.fillRect(-1.6, -8, 3.2, 10);
    ctx.fillStyle = "#4f9a57"; disc(ctx, -4.4, -9.5, 4.6); disc(ctx, 4.4, -9.5, 4.6); disc(ctx, 0, -13, 5.2);
    ctx.restore();
  }
  ctx.fillStyle = blend("#b9502f", "#fff0c4", 1 - red); disc(ctx, x, y, R);
  ctx.save(); ctx.beginPath(); ctx.arc(x, y, R, 0, TAU); ctx.clip();
  ctx.translate(x, y); ctx.rotate(toE);
  ctx.fillStyle = "rgba(190,160,105,.5)";
  for (const [a, b, q] of [[0.55, 0.1, 0.2], [0.2, -0.5, 0.15], [0.1, 0.45, 0.22], [-0.45, 0.3, 0.12], [-0.5, -0.35, 0.18], [0.75, -0.35, 0.11], [-0.1, -0.02, 0.1], [-0.82, 0.02, 0.1]]) disc(ctx, a * R, b * R, q * R);
  ctx.restore();
  ctx.fillStyle = NIGHT; ctx.globalAlpha = 0.93;
  ctx.beginPath(); ctx.arc(x, y, R + 0.3, -Math.PI / 2, Math.PI / 2); ctx.fill();
  if (lit < 0.99) { ctx.globalAlpha = 0.93 * (1 - lit); ctx.beginPath(); ctx.arc(x, y, R + 0.3, Math.PI / 2, -Math.PI / 2); ctx.fill(); }
  ctx.globalAlpha = 1;
  ctx.strokeStyle = "rgba(255,255,255,.28)"; ctx.lineWidth = 1; ctx.beginPath(); ctx.arc(x, y, R, 0, TAU); ctx.stroke();
  if (!arcs) return;
  const lw = Math.max(1.8, R * 0.1), q = R + lw * 0.5 + 1;
  ctx.lineCap = "butt"; ctx.lineWidth = lw; ctx.strokeStyle = CYAN;
  ctx.beginPath(); ctx.arc(x, y, q + lw, toE - Math.PI / 2, toE + Math.PI / 2); ctx.stroke();
  if (lit < 0.5) return;
  // where "lit" and "turned to us" overlap
  const a = ((deg % 360) + 360) % 360;
  const [from, to] = a < 180 ? [toE - Math.PI / 2, -Math.PI / 2] : [-1.5 * Math.PI, toE + Math.PI / 2];
  if (Math.abs(to - from) < 0.02) return;
  ctx.strokeStyle = "#ffb52e"; ctx.lineWidth = lw * 1.15;
  ctx.beginPath(); ctx.arc(x, y, q, from, to); ctx.stroke();
}

function drawOrbit(ctx, s, g) {
  const { E, r, small } = g;
  ctx.strokeStyle = "rgba(255,236,196,.5)"; ctx.lineWidth = small ? 1.2 : 1.8; ctx.setLineDash([2, 7]); ctx.lineCap = "round";
  ctx.beginPath(); ctx.arc(E.x, E.y, r, 0, TAU); ctx.stroke(); ctx.setLineDash([]);
  if (s.shadow) { // the Earth's shadow reaches away from the Sun
    const x1 = g.sw + g.gap, half = g.er * 0.88;
    ctx.save(); ctx.globalAlpha = s._light;
    const f = ctx.createLinearGradient(E.x, 0, x1, 0);
    f.addColorStop(0, "rgba(3,4,16,.95)"); f.addColorStop(1, "rgba(3,4,16,.7)");
    ctx.fillStyle = f; poly(ctx, E.x, E.y - g.er, x1, E.y - half, x1, E.y + half, E.x, E.y + g.er);
    ctx.setLineDash([4, 4]); line(ctx, "rgba(255,130,110,.85)", 1, E.x, E.y - g.er, x1, E.y - half); line(ctx, "rgba(255,130,110,.85)", 1, E.x, E.y + g.er, x1, E.y + half); ctx.setLineDash([]);
    if (!small) txt(ctx, "bóng Trái Đất", E.x + g.er + 8, E.y - g.er - 8, { size: 11.5, color: "#ffb3a3" });
    ctx.restore();
  }
  if (asking(s)) {
    const p = onOrbit(g, 45 * targetOf(s)), q = g.mr * (small ? 0.95 : 0.85) + Math.sin(s._clock * 3) * 1.2;
    ctx.fillStyle = "rgba(255,201,74,.18)"; disc(ctx, p.x, p.y, q + 3);
    ctx.strokeStyle = GOLD; ctx.lineWidth = small ? 1.6 : 2.2; ctx.setLineDash([4, 4]); ctx.lineDashOffset = -s._clock * 8;
    ctx.beginPath(); ctx.arc(p.x, p.y, q, 0, TAU); ctx.stroke(); ctx.setLineDash([]);
    txt(ctx, "?", p.x, p.y + 1, { size: small ? 15 : 24, weight: 800, color: GOLD, align: "center" });
  }
}

function drawMoonHandle(ctx, s, g, m) {
  const { small, mr } = g;
  const deg = angleOf(s.day);
  const hot = s._drag || s._hover === "moon" || s._hover === "orbit";
  const R = mr * (s._drag ? 1.12 : hot ? 1.06 : 1);
  if (!s._fly && !s._run) { // two little arrows along the orbit: this can be carried round
    const beat = small ? 0 : Math.sin(s._clock * 3.2) * 1.5;
    for (const k of [-1, 1]) {
      const p = onOrbit(g, deg + (k * (mr * 1.75 + 5 + beat)) / g.r / RAD);
      const d = moonDir(deg + k * 90 + k * 12), q = small ? 4 : 7;
      ctx.fillStyle = hot ? GOLD : "rgba(255,201,74,.85)";
      poly(ctx, p.x + d.x * q, p.y + d.y * q, p.x - d.x * q * 0.6 - d.y * q * 0.8, p.y - d.y * q * 0.6 + d.x * q * 0.8, p.x - d.x * q * 0.6 + d.y * q * 0.8, p.y - d.y * q * 0.6 - d.x * q * 0.8);
    }
  }
  if (hot || !s._touched) { ctx.strokeStyle = `rgba(255,201,74,${hot ? 0.9 : 0.35 + 0.3 * Math.sin(s._clock * 3.2)})`; ctx.lineWidth = 2; ctx.beginPath(); ctx.arc(m.x, m.y, R + (small ? 7 : 11), 0, TAU); ctx.stroke(); }
  lifted(ctx, s._drag ? (small ? 6 : 12) : small ? 2 : 5, () => { ctx.fillStyle = NIGHT; disc(ctx, m.x, m.y, R); });
  moonFromAbove(ctx, m.x, m.y, R, deg, s._light, { red: shadowOnDisc(s)?.total ? 1 : 0 });
}

// ---------- the yard ----------
const DAY = { hillA: "#3f5f96", hillB: "#33507f", sea: "#3c74b4", sea2: "#4c88c6", ground: "#4c8a63", yard: "#d3935f", tile: "#b87749", wall: "#f3c66b", roof: "#d0573a", ridge: "#9c3a29", wood: "#8f4f2e", trunk: "#a08561", leaf: "#4fa060", leaf2: "#77bd6a", jar: "#a9623d", hedge: "#3d7c55" };
const DARK = { hillA: "#161d47", hillB: "#121839", sea: "#141d47", sea2: "#1b2756", ground: "#152a38", yard: "#3a2f48", tile: "#2d2440", wall: "#5a4a55", roof: "#4c2c40", ridge: "#371f33", wood: "#38233a", trunk: "#352f45", leaf: "#1c3c44", leaf2: "#25494c", jar: "#40293a", hedge: "#172f3a" };

/** Hills, sea, house and garden for one light; two of these are cross-faded by the moonlight. */
function paintGarden(ctx, W, H, hy, C, small) {
  const u = W / 392, dep = small ? 2 : 5;
  const sheet = (color, path) => lifted(ctx, dep, () => { ctx.fillStyle = color; ctx.beginPath(); path(); ctx.closePath(); ctx.fill(); });
  sheet(C.hillA, () => { ctx.moveTo(-9, hy + 40); ctx.lineTo(-9, hy - 34 * u); ctx.bezierCurveTo(W * 0.12, hy - 74 * u, W * 0.25, hy - 40 * u, W * 0.36, hy - 26 * u); ctx.bezierCurveTo(W * 0.46, hy - 16 * u, W * 0.5, hy - 8 * u, W * 0.62, hy + 2); ctx.lineTo(W * 0.62, hy + 40); });
  // the sea
  ctx.fillStyle = C.sea; ctx.fillRect(0, hy, W, H - hy);
  for (let i = 0; i < 26; i++) { const y = hy + 4 * u + (i / 26) ** 1.4 * H * 0.16, x = W * (0.42 + 0.6 * rnd(i, 7)); line(ctx, C.sea2, Math.max(1, 1.8 * u), x, y, x + (14 + 26 * rnd(i, 8)) * u, y); }
  sheet(C.hillB, () => { ctx.moveTo(-9, hy + 60 * u); ctx.lineTo(-9, hy - 12 * u); ctx.bezierCurveTo(W * 0.15, hy - 34 * u, W * 0.3, hy - 14 * u, W * 0.55, hy + 14 * u); ctx.lineTo(W * 0.5, hy + 60 * u); });
  // areca palms
  const palm = (x, y, h) => {
    line(ctx, C.trunk, 6 * u, x, y, x + 3 * u, y - h);
    for (let i = 1; i < 7; i++) line(ctx, C.wood, 1 * u, x - 2.6 * u + (i * 3 * u) / 7, y - (h * i) / 7, x + 2.6 * u + (i * 3 * u) / 7, y - (h * i) / 7);
    lifted(ctx, dep * 0.5, () => {
      for (let i = 0; i < 9; i++) {
        const a = -Math.PI * (0.02 + (i / 8) * 0.96), l = 34 * u;
        const ex = x + 3 * u + Math.cos(a) * l, ey = y - h + Math.sin(a) * l * 0.6 + Math.abs(Math.cos(a)) * 15 * u;
        ctx.fillStyle = i % 2 ? C.leaf : C.leaf2;
        ctx.beginPath(); ctx.moveTo(x + 3 * u, y - h); ctx.quadraticCurveTo(x + 3 * u + Math.cos(a) * l * 0.55, y - h + Math.sin(a) * l * 0.95 - 4 * u, ex, ey); ctx.quadraticCurveTo(x + 3 * u + Math.cos(a) * l * 0.5, y - h + Math.sin(a) * l * 0.55 + 3 * u, x + 3 * u, y - h); ctx.fill();
      }
    });
  };
  // the land
  sheet(C.ground, () => { ctx.moveTo(-9, H + 9); ctx.lineTo(-9, hy + 24 * u); ctx.bezierCurveTo(W * 0.3, hy + 14 * u, W * 0.52, hy + 30 * u, W * 0.7, hy + 0.125 * H); ctx.bezierCurveTo(W * 0.82, hy + 0.155 * H, W * 0.92, hy + 0.15 * H, W + 9, hy + 0.165 * H); ctx.lineTo(W + 9, H + 9); });
  const base = hy + 0.115 * H;
  palm(W * 0.055, base - 6 * u, 78 * u); palm(W * 0.435, base - 4 * u, 60 * u);
  // brick yard
  lifted(ctx, dep * 0.4, () => { ctx.fillStyle = C.yard; poly(ctx, -9, base + 4 * u, W * 0.47, base + 4 * u, W * 0.86, H + 9, -9, H + 9); });
  ctx.save(); ctx.beginPath(); ctx.moveTo(-9, base + 4 * u); ctx.lineTo(W * 0.47, base + 4 * u); ctx.lineTo(W * 0.86, H + 9); ctx.lineTo(-9, H + 9); ctx.clip();
  for (let i = 1; i < 7; i++) { const y = base + 4 * u + (H - base) * (i / 7) ** 1.5; line(ctx, C.tile, Math.max(0.8, 1.3 * u), -9, y, W, y); }
  for (let i = -4; i < 8; i++) line(ctx, C.tile, Math.max(0.8, 1.3 * u), W * 0.1 + i * 26 * u, base, W * 0.1 + i * 26 * u + (i - 1) * 24 * u, H + 9);
  ctx.restore();
  // the house
  ctx.save(); ctx.translate(W * 0.03, base + 6 * u); ctx.scale(u, u);
  lifted(ctx, dep, () => { ctx.fillStyle = C.wall; ctx.fillRect(12, -52, 128, 52); });
  ctx.fillStyle = C.tile; ctx.fillRect(6, -5, 140, 7);
  ctx.fillStyle = C.wood; for (const x of [12, 46, 100, 134]) ctx.fillRect(x, -52, 6, 50);
  for (const x of [22, 108]) { rr(ctx, x, -38, 22, 24, 2); ctx.fill(); }
  ctx.fillRect(58, -44, 36, 42);
  lifted(ctx, dep * 0.8, () => {
    ctx.fillStyle = C.roof; ctx.beginPath(); ctx.moveTo(-8, -52); ctx.quadraticCurveTo(12, -64, 26, -98); ctx.lineTo(126, -98); ctx.quadraticCurveTo(140, -64, 160, -52); ctx.quadraticCurveTo(76, -43, -8, -52); ctx.closePath(); ctx.fill();
  });
  for (let i = 0; i < 12; i++) { const x = 30 + i * 8.4; line(ctx, C.ridge, 1.2, x, -94, 6 + i * 12.7, -51); }
  ctx.fillStyle = C.ridge; ctx.beginPath(); ctx.moveTo(18, -106); ctx.quadraticCurveTo(28, -96, 40, -97); ctx.lineTo(112, -97); ctx.quadraticCurveTo(124, -96, 134, -106); ctx.quadraticCurveTo(130, -92, 112, -91); ctx.lineTo(40, -91); ctx.quadraticCurveTo(22, -92, 18, -106); ctx.fill();
  // a water jar under the eaves
  lifted(ctx, dep * 0.5, () => { ctx.fillStyle = C.jar; oval(ctx, 158, -12, 13, 14); ctx.fillRect(150, -28, 16, 6); });
  ctx.restore();
  // flowers in front
  lifted(ctx, dep * 0.6, () => { ctx.fillStyle = C.hedge; for (let i = 0; i < 7; i++) disc(ctx, W * (0.87 + i * 0.03), H - (4 + 9 * rnd(i, 3)) * u, (15 + 8 * rnd(i, 4)) * u); });
}

function drawLantern(ctx, kind, clock, lit = 1) { // hangs from (0, 0), about 34 high
  if (kind === "carp") {
    ctx.fillStyle = "#ff8a3c"; ctx.beginPath(); ctx.moveTo(-17, 15); ctx.quadraticCurveTo(-4, 1, 10, 13); ctx.lineTo(21, 5); ctx.lineTo(18, 16); ctx.lineTo(21, 27); ctx.lineTo(10, 18); ctx.quadraticCurveTo(-4, 30, -17, 15); ctx.fill();
    ctx.fillStyle = "#ffe08a"; for (const x of [-4, 2, 8]) { ctx.beginPath(); ctx.arc(x, 15.5, 5, -Math.PI / 2, Math.PI / 2); ctx.arc(x - 2, 15.5, 5, Math.PI / 2, -Math.PI / 2, true); ctx.fill(); }
    ctx.fillStyle = "#fff"; disc(ctx, -10.5, 13, 2.6); ctx.fillStyle = "#33211f"; disc(ctx, -11, 13, 1.3);
  } else if (kind === "paper") {
    ctx.fillStyle = "#e6477a"; rr(ctx, -10, 5, 20, 24, 8); ctx.fill();
    ctx.fillStyle = "#ffd1dd"; for (let i = 0; i < 4; i++) ctx.fillRect(-9.4, 8 + i * 5, 18.8, 1.7);
    ctx.fillStyle = GOLD; ctx.fillRect(-7, 3, 14, 3); ctx.fillRect(-7, 28, 14, 3);
    line(ctx, "#e6477a", 1.4, 0, 31, Math.sin(clock * 2) * 2, 39);
  } else {
    ctx.save(); ctx.translate(0, 17);
    ctx.strokeStyle = GOLD; ctx.lineWidth = 2; ctx.beginPath(); ctx.arc(0, 0, 16, 0, TAU); ctx.stroke();
    ctx.fillStyle = "#e8412f"; ctx.beginPath(); for (let i = 0; i < 10; i++) { const a = -Math.PI / 2 + (i * Math.PI) / 5, q = i % 2 ? 6.4 : 16; ctx.lineTo(q * Math.cos(a), q * Math.sin(a)); } ctx.closePath(); ctx.fill();
    ctx.fillStyle = `rgba(255,224,130,${0.95 * lit})`; ctx.beginPath(); for (let i = 0; i < 10; i++) { const a = -Math.PI / 2 + (i * Math.PI) / 5, q = i % 2 ? 3.4 : 8.6; ctx.lineTo(q * Math.cos(a), q * Math.sin(a)); } ctx.closePath(); ctx.fill();
    ctx.restore();
  }
}

/** A child seen from behind, looking up; origin at the feet, about 100 high. `lean` turns the head to the Moon. */
function drawKid(ctx, { shirt = "#ffcf4d", trouser = "#3c5ba8", ribbon = RED, buns = true, lantern = "star", side = -1, clock = 0, lean = 0, swing = 0 }) {
  ctx.fillStyle = "rgba(5,7,30,.35)"; oval(ctx, 0, 1, 24, 5);
  ctx.fillStyle = trouser; rr(ctx, -12, -34, 11, 32, 4); ctx.fill(); rr(ctx, 1, -34, 11, 32, 4); ctx.fill();
  ctx.fillStyle = "#8a4a2c"; rr(ctx, -14, -4, 13, 6, 3); ctx.fill(); rr(ctx, 1, -4, 13, 6, 3); ctx.fill();
  const hand = { x: side * 25, y: -66 };
  line(ctx, shirt, 9, -side * 12, -58, -side * 19, -46, -side * 18, -35); // the arm that hangs down
  ctx.fillStyle = "#f3c296"; disc(ctx, -side * 18, -32, 4.4);
  ctx.fillStyle = shirt; ctx.beginPath(); ctx.moveTo(-13, -64); ctx.quadraticCurveTo(0, -70, 13, -64); ctx.lineTo(17, -31); ctx.quadraticCurveTo(0, -26, -17, -31); ctx.closePath(); ctx.fill();
  line(ctx, shirt, 9, side * 11, -60, side * 20, -56, hand.x, hand.y);
  // the stick and the lantern
  const tip = { x: side * 40, y: -112 };
  line(ctx, "#c99a5b", 2.6, side * 20, -52, tip.x, tip.y);
  ctx.fillStyle = "#f3c296"; disc(ctx, hand.x, hand.y, 4.8);
  ctx.save(); ctx.translate(tip.x, tip.y); ctx.rotate(Math.sin(clock * 2.1) * 0.09 + Math.sin(clock * 9) * 0.4 * swing); line(ctx, "#f7e6c0", 1.1, 0, 0, 0, 6); ctx.translate(0, 5);
  drawLantern(ctx, lantern, clock); ctx.restore();
  // the head, tipped back a little and turned to the Moon
  ctx.fillStyle = "#e3ab7e"; ctx.fillRect(-4.5, -73, 9, 9);
  ctx.save(); ctx.translate(0, -82); ctx.rotate(lean * 0.22);
  ctx.fillStyle = "#f3c296"; oval(ctx, -15, 3, 3.4, 4.6); oval(ctx, 15, 3, 3.4, 4.6);
  ctx.fillStyle = "#2b1c22"; disc(ctx, 0, -1, 15.4); oval(ctx, 0, 7, 11.5, 8.5);
  if (buns) { disc(ctx, -11, -14, 6.4); disc(ctx, 11, -14, 6.4); ctx.fillStyle = ribbon; oval(ctx, -9, -9.6, 5, 2.2, -0.7); oval(ctx, 9, -9.6, 5, 2.2, 0.7); }
  else { ctx.fillStyle = "#44303a"; oval(ctx, 0, -10, 8, 3); }
  ctx.restore();
}

function drawDog(ctx, clock) {
  ctx.fillStyle = "rgba(5,7,30,.35)"; oval(ctx, 0, 0, 17, 4);
  const w = Math.sin(clock * 7) * 0.5;
  line(ctx, "#d99a4e", 5, 10, -4, 19, -9, 21 + w * 5, -19);
  ctx.fillStyle = "#e0a457"; oval(ctx, 0, -13, 12.5, 13.5); oval(ctx, -9, -3, 6, 4); oval(ctx, 9, -3, 6, 4);
  ctx.fillStyle = "#e9b26a"; oval(ctx, 0, -31, 10.5, 9.8);
  ctx.fillStyle = "#b87632"; poly(ctx, -10, -35, -12, -47, -3, -39); poly(ctx, 10, -35, 12, -47, 3, -39);
}

function drawBoat(ctx, clock, dark) {
  ctx.rotate(Math.sin(clock * 1.3) * 0.035);
  if (dark > 0.02) {
    glow(ctx, 2, -30, 52, "255,236,170", 0.75 * dark);
    ctx.fillStyle = `rgba(190,240,255,${0.28 * dark})`; poly(ctx, -4, 5, 22, 5, 38, 42, -20, 42);
    ctx.fillStyle = `rgba(255,190,200,${0.95 * dark})`; // squid come to the lamp
    for (const [x, y, q] of [[-9, 27, 1], [11, 33, 1.15], [27, 25, 0.85]]) {
      const b = Math.sin(clock * 3 + x) * 2.4;
      ctx.save(); ctx.translate(x, y + b); ctx.scale(q, q); ctx.rotate(0.25);
      poly(ctx, 0, -10, 6, -3, 0, -4, -6, -3); oval(ctx, 0, -1, 3.2, 6.5);
      for (const k of [-2.4, 0, 2.4]) { ctx.strokeStyle = ctx.fillStyle; ctx.lineWidth = 1.3; ctx.beginPath(); ctx.moveTo(k * 0.7, 4); ctx.quadraticCurveTo(k * 1.8, 8, k + Math.sin(clock * 5 + k) * 1.6, 12); ctx.stroke(); }
      ctx.restore();
    }
  }
  line(ctx, "#d9c7a6", 2, 2, 0, 2, -34); line(ctx, "#d9c7a6", 1.3, 2, -30, 20, -4); line(ctx, "#d9c7a6", 1.3, 2, -30, -22, -4);
  ctx.fillStyle = dark > 0.3 ? "#fff6c8" : "#8d8aa0"; disc(ctx, 2, -31, 4);
  ctx.fillStyle = "#e9dcc0"; rr(ctx, -20, -13, 17, 12, 2); ctx.fill(); ctx.fillStyle = "#c9573c"; rr(ctx, -22, -16, 21, 4, 2); ctx.fill();
  ctx.fillStyle = "#3aa08d"; ctx.beginPath(); ctx.moveTo(-36, -8); ctx.quadraticCurveTo(-22, 0, 0, -1); ctx.quadraticCurveTo(24, 0, 40, -11); ctx.quadraticCurveTo(33, 9, 18, 10); ctx.lineTo(-20, 10); ctx.quadraticCurveTo(-31, 7, -36, -8); ctx.fill();
  ctx.fillStyle = "#d8432f"; ctx.beginPath(); ctx.moveTo(-31, 3); ctx.quadraticCurveTo(0, 8, 34, 1.5); ctx.quadraticCurveTo(28, 9, 18, 10); ctx.lineTo(-20, 10); ctx.quadraticCurveTo(-28, 9, -31, 3); ctx.fill();
  ctx.fillStyle = "#fff"; disc(ctx, 29, -3, 2.8); ctx.fillStyle = "#20202c"; disc(ctx, 29.6, -3, 1.4); // the eye painted on fishing boats
}

const bigMoon = document.createElement("canvas");
let bigKey = "";

function drawYard(ctx, s, g) {
  const { yard: P, small, hy, R } = g;
  const deg = angleOf(s.day);
  const T = viewHour(deg);
  const up = moonUp(deg);
  const k = seenLit(s);
  const bite = shadowOnDisc(s);
  const light = up ? k * clamp(altitude(deg) / 25, 0.25, 1) * (bite ? (bite.total ? 0.12 : 0.55) : 1) * s._light : 0;
  const west = clamp(1 - (T - 18.5) / 2.2, 0, 1) * s._light, east = clamp(1 - (29.5 - T) / 2.2, 0, 1) * s._light;
  ctx.save();
  rr(ctx, P.x, P.y, P.w, P.h + P.plaque, small ? 9 : 16); ctx.clip();
  // sky
  const sky = ctx.createLinearGradient(0, P.y, 0, hy + 10);
  sky.addColorStop(0, blend("#070b26", "#142255", light)); sky.addColorStop(1, blend("#1a2354", "#34509a", light));
  ctx.fillStyle = sky; ctx.fillRect(P.x, P.y, P.w, P.h);
  for (const [a, x] of [[west, P.x + P.w * 0.98], [east, P.x + P.w * 0.02]]) if (a > 0.01) {
    ctx.save(); ctx.translate(x, hy + 6); ctx.scale(1, 0.62);
    glow(ctx, 0, 0, P.w * 0.95, "255,140,92", 0.72 * a); ctx.restore();
  }
  // stars: the darker the night, the more of them
  const m = inSky(g, deg);
  const dark = 1 - light;
  for (let i = 0; i < (small ? 70 : 170); i++) {
    const need = rnd(i, 11);
    const a = clamp((dark - need * 0.75) * 2.2, 0, 1) * (0.55 + 0.45 * Math.sin(s._clock * (1 + rnd(i, 14) * 2) + i));
    if (a <= 0.03) continue;
    const x = P.x + rnd(i, 12) * P.w, y = P.y + rnd(i, 13) * (hy - P.y);
    const nearGlow = west * (x - P.x) / P.w + east * (1 - (x - P.x) / P.w);
    ctx.fillStyle = `rgba(255,248,222,${(a * (1 - 0.8 * nearGlow * ((y - P.y) / (hy - P.y)))).toFixed(3)})`;
    disc(ctx, x, y, (small ? 0.55 : 0.8) * (0.7 + rnd(i, 15) * (i % 9 ? 0.8 : 1.9)));
  }
  // the path of the Moon tonight
  if (up) {
    ctx.fillStyle = "rgba(255,240,205,.34)";
    for (let a = -84; a <= 84; a += 6) disc(ctx, g.arc.x + g.arc.rx * Math.sin(a * RAD), hy - g.arc.ry * Math.cos(a * RAD), small ? 0.8 : 1.3);
  }
  if (up || altitude(deg) > -30) {
    const warm = clamp(1 - altitude(deg) / 40, 0, 1) * 0.6;
    if (light > 0.02) { glow(ctx, m.x, m.y, R * 2.5, bite?.total ? "220,110,70" : "255,240,190", 0.5 * Math.sqrt(light)); }
    const q = Math.min(2, dpr());
    const key = [Math.round(deg * 5), Math.round(R * q), s._light > 0.5, bite ? `${Math.round(bite.x * 40)},${Math.round(bite.y * 40)},${bite.total}` : "", Math.round(warm * 10)].join("|");
    if (key !== bigKey) { bigKey = key; paintMoon(bigMoon, R * q, deg, { shade: bite, sun: s._light > 0.5, warm }); }
    const side = bigMoon.width / q;
    if (s._light <= 0.5) { ctx.fillStyle = "#04060f"; disc(ctx, m.x, m.y, R); } else { ctx.fillStyle = blend("#0c1130", "#1c2f6c", light); disc(ctx, m.x, m.y, R - 0.5); }
    ctx.drawImage(bigMoon, m.x - side / 2, m.y - side / 2, side, side);
  }
  // land and sea, cross-faded between a dark night and a bright one
  const gw = P.w, gh = P.h;
  const paint = C => x => paintGarden(x, gw, gh, hy - P.y, C, small);
  ctx.drawImage(cached("gardenDark", gw, gh, paint(DARK)), P.x, P.y, gw, gh);
  if (light > 0.01) { ctx.globalAlpha = 0.74 * light ** 0.8; ctx.drawImage(cached("gardenBright", gw, gh, paint(DAY)), P.x, P.y, gw, gh); ctx.globalAlpha = 1; }
  const u = P.w / 392;
  // lamplight in the house
  const hx = P.x + P.w * 0.03, base = hy + 0.115 * P.h + 6 * u;
  glow(ctx, hx + 76 * u, base - 20 * u, 70 * u, "255,196,96", 0.5);
  ctx.fillStyle = "#ffdf8c"; ctx.fillRect(hx + 61 * u, base - 41 * u, 30 * u, 38 * u); ctx.fillStyle = "#ffcf66"; ctx.fillRect(hx + 25 * u, base - 35 * u, 16 * u, 18 * u); ctx.fillRect(hx + 111 * u, base - 35 * u, 16 * u, 18 * u);
  ctx.fillStyle = "#8a4b2c"; ctx.fillRect(hx + 75 * u, base - 41 * u, 2 * u, 38 * u);
  // moonlight on the water
  if (light > 0.05) for (let i = 0; i < 9; i++) {
    const y = hy + (5 + i * 5.4) * u * (small ? 1.2 : 1), w = (10 + 26 * rnd(i, 21) + 6 * Math.sin(s._clock * 2 + i)) * u;
    const x = clamp(m.x, P.x + P.w * 0.62, P.x + P.w) + Math.sin(i * 2.3 + s._clock) * 5 * u;
    if (x - w / 2 > P.x + P.w * (0.56 + i * 0.02)) { ctx.fillStyle = `rgba(255,243,200,${0.6 * light * (1 - i / 11)})`; oval(ctx, x, y, w / 2, 1.7 * u); }
  }
  const boat = boatAt(g);
  ctx.save(); ctx.translate(boat.x, boat.y + Math.sin(s._clock * 1.7) * 1.5 * u); ctx.scale(boat.k * (s._hover === "boat" ? 1.06 : 1), boat.k * (s._hover === "boat" ? 1.06 : 1));
  drawBoat(ctx, s._clock, clamp((0.16 - light) * 8, 0, 1)); ctx.restore();
  // the festival: friends come with their lanterns
  const kid = kidAt(g);
  const jump = s._party?.big ? Math.abs(Math.sin(s._party.t * 7)) * 9 * Math.max(0, 1 - s._party.t / 2.6) : 0;
  if (s.mission === "lantern") {
    const from = { x: P.x + P.w * 0.44, y: hy + 0.05 * P.h }, to = { x: P.x + P.w * 0.985, y: hy - 0.02 * P.h };
    ctx.strokeStyle = "rgba(255,230,180,.7)"; ctx.lineWidth = 1.2; ctx.beginPath(); ctx.moveTo(from.x, from.y - 58 * u); ctx.quadraticCurveTo((from.x + to.x) / 2, from.y - 18 * u, to.x, to.y - 62 * u); ctx.stroke();
    for (let i = 1; i < 6; i++) {
      const t = i / 6, x = mix(mix(from.x, (from.x + to.x) / 2, t), mix((from.x + to.x) / 2, to.x, t), t), y = mix(mix(from.y - 58 * u, from.y - 18 * u, t), mix(from.y - 18 * u, to.y - 62 * u, t), t);
      if (s._done) glow(ctx, x, y + 9 * u, 24 * u, "255,190,90", 0.7);
      ctx.fillStyle = [RED, "#f28b2e", "#e6477a", "#3aa08d", GOLD][i - 1]; oval(ctx, x, y + 9 * u, 6.5 * u, 8 * u); ctx.fillStyle = CREAM; ctx.fillRect(x - 3 * u, y - 0.5 * u, 6 * u, 2 * u); ctx.fillRect(x - 3 * u, y + 16 * u, 6 * u, 2 * u);
    }
    for (const [fx, fy, look] of [[0.17, 0.9, { shirt: "#79c7a0", trouser: "#5b4a8f", buns: false, lantern: "carp" }], [0.36, 0.935, { shirt: "#f08fa8", trouser: "#36518f", ribbon: GOLD, lantern: "paper" }]]) {
      const x = P.x + P.w * fx, y = P.y + P.h * fy, q = kid.k * 0.82;
      glow(ctx, x - 40 * q, y - 90 * q, 40 * q, "255,190,90", 0.55);
      ctx.save(); ctx.translate(x, y - jump * q * (fx > 0.3 ? 0.7 : 1)); ctx.scale(q, q); drawKid(ctx, { ...look, clock: s._clock + fx * 9, lean: clamp((m.x - x) / 120, -1, 1) }); ctx.restore();
    }
  }
  const lamp = { x: kid.x - 40 * kid.k, y: kid.y - 90 * kid.k };
  glow(ctx, lamp.x, lamp.y, 74 * kid.k, "255,186,84", 0.62);
  ctx.save(); ctx.translate(kid.x + 42 * kid.k, kid.y + 2 * kid.k); ctx.scale(kid.k, kid.k); drawDog(ctx, s._clock); ctx.restore();
  ctx.save(); ctx.translate(kid.x, kid.y - jump * kid.k); const big = s._hover === "kid" || s._hover === "lantern" ? 1.03 : 1; ctx.scale(kid.k * big, kid.k * big);
  drawKid(ctx, { lantern: s.lantern, clock: s._clock, lean: up ? clamp((m.x - kid.x) / (P.w * 0.3), -1, 1) : 0, swing: s._swing ?? 0 }); ctx.restore();

  // captions
  const f = small ? 9.5 : 12.5;
  const tw = tag(ctx, "Nhìn từ sân nhà em", P.x + (small ? 5 : 10), P.y + (small ? 5 : 10), f, CREAM, BROWN);
  if (P.w - tw > (small ? 160 : 205)) txt(ctx, "Bắc bán cầu, nhìn về hướng nam", P.x + P.w - 12, P.y + (small ? 13 : 21), { size: small ? 8.5 : 11, weight: 500, color: "rgba(255,243,217,.75)", align: "right" });
  for (const [t, x, al] of [["Đông", P.x + (small ? 5 : 10), "left"], ["Tây", P.x + P.w - (small ? 5 : 10), "right"]]) txt(ctx, t, x, hy - (small ? 7 : 12), { size: small ? 9 : 12, weight: 700, color: "rgba(255,240,205,.85)", align: al });
  txt(ctx, whereUp(deg), P.x + P.w / 2, P.y + (small ? 29 : 42), { size: small ? 9.5 : 13, weight: 600, color: "#ffe6b0", align: "center" });
  // the plaque with the name
  const py = P.y + P.h;
  ctx.fillStyle = CREAM; ctx.fillRect(P.x, py, P.w, P.plaque);
  ctx.fillStyle = RED; ctx.fillRect(P.x, py, P.w, small ? 2 : 3.5);
  const name = !s.sun ? "Mặt Trời đang tắt" : bite ? (bite.total ? "Nguyệt thực toàn phần" : "Nguyệt thực một phần") : PHASES[phaseIndex(deg)];
  const sub = !s.sun ? "trăng cũng tối đen" : bite ? "bóng Trái Đất đang che Mặt Trăng" : `${lunarLabel(s.day)} âm lịch, ta thấy sáng ${percent(k)}`;
  block(ctx, name, P.x + 6, py + (small ? 3 : 6), P.w - 12, small ? 15 : 24, { size: small ? 12 : 19, min: 8, weight: 800, color: BROWN, align: "center" });
  block(ctx, sub, P.x + 5, py + (small ? 18 : 30), P.w - 10, small ? 13 : 18, { size: small ? 10 : 13.5, min: 7.5, weight: 600, color: "#8a5a3c", align: "center" });
  ctx.restore();
  ctx.strokeStyle = CREAM; ctx.lineWidth = small ? 2 : 4; rr(ctx, P.x, P.y, P.w, P.h + P.plaque, small ? 9 : 16); ctx.stroke();
}

function tag(ctx, text, x, y, size, fill, color) {
  setFont(ctx, size, 700);
  const w = ctx.measureText(text).width + size * 1.3, h = size * 1.75;
  ctx.fillStyle = fill; rr(ctx, x, y, w, h, h / 2); ctx.fill();
  txt(ctx, text, x + w / 2, y + h / 2 + 0.5, { size, weight: 700, color, align: "center" });
  return w;
}

// ---------- the paper card under the orbit ----------
const SHAPE = ["Không trăng", "Lưỡi liềm", "Bán nguyệt", "Khuyết", "Trăng tròn", "Khuyết", "Bán nguyệt", "Lưỡi liềm"];
const SHORT = ["Không trăng", "Lưỡi liềm đầu tháng", "Bán nguyệt đầu tháng", "Khuyết đầu tháng", "Trăng tròn", "Khuyết cuối tháng", "Bán nguyệt cuối tháng", "Lưỡi liềm cuối tháng"];

function drawCard(ctx, s, g) {
  const { card: c, small } = g;
  sheet(ctx, c, small ? 8 : 14, small ? 2 : 6);
  const mode = cardMode(s);
  const pad = small ? 7 : 16;
  const deg = angleOf(s.day);
  if (mode === "guess") {
    const first = buttons(s, g).find(b => b.kind === "choice");
    block(ctx, small ? "Đoán trước: đưa trăng tới chỗ ? thì trong sân thấy hình nào?" : "Đoán trước: đưa Mặt Trăng tới chỗ ? thì trong sân thấy trăng hình nào? Chạm để chọn.", c.x + pad, c.y + (small ? 4 : 7), c.w - 2 * pad, first.cy - first.r - c.y - (small ? 7 : 11), { size: small ? 11.5 : 15, min: 8.5, weight: 700, color: BROWN, align: "center" });
  } else if (mode === "photo") {
    const R = c.h * (small ? 0.27 : 0.29), x = c.x + pad + R * 1.5, y = c.y + c.h * 0.5;
    ctx.save(); ctx.translate(x, y); ctx.rotate(-0.06 + Math.sin(s._clock * 1.3) * 0.012);
    lifted(ctx, small ? 2 : 4, () => { ctx.fillStyle = "#fff"; ctx.fillRect(-R * 1.3, -R * 1.32, R * 2.6, R * 2.9); });
    ctx.fillStyle = "#141a40"; ctx.fillRect(-R * 1.14, -R * 1.16, R * 2.28, R * 2.28);
    moonIcon(ctx, 0, 0, R * 0.88, 45 * photoOf(s));
    ctx.fillStyle = "rgba(240,190,90,.8)"; ctx.fillRect(-R * 0.35, -R * 1.5, R * 0.7, R * 0.3);
    ctx.restore();
    const tx = x + R * 1.5 + (small ? 4 : 12);
    block(ctx, small ? "Ảnh này chụp đêm nào nhỉ?" : "Tấm ảnh này quên ghi ngày chụp. Đặt Mặt Trăng ở đâu thì trong sân thấy đúng như vậy?", tx, c.y + pad - 2, c.x + c.w - pad - tx, c.h - pad - (small ? 32 : 58), { size: small ? 11.5 : 15.5, weight: 700, color: BROWN });
  } else if (mode === "side") drawSide(ctx, s, g);
  else {
    const R = small ? 21 : 44, x = c.x + pad + R * 1.45, y = c.y + c.h * (small ? 0.5 : 0.48);
    ctx.fillStyle = "#12163a"; disc(ctx, x, y, R * 1.42);
    moonFromAbove(ctx, x, y, R, deg, s._light, { tree: false });
    const tx = x + R * 1.42 + (small ? 7 : 20), tw = c.x + c.w - pad - tx;
    const row = (top, name, value, k, edge) => {
      const f = small ? 10 : 14, bar = small ? 5 : 11;
      setFont(ctx, small ? 11 : 16, 800);
      const vw = ctx.measureText(value).width + (small ? 3 : 8);
      block(ctx, name, tx, top, tw - vw, f * 1.3, { size: f, min: 7.5, weight: 700, color: BROWN });
      txt(ctx, value, tx + tw, top + f * 0.65, { size: small ? 11 : 16, weight: 800, color: RED, align: "right" });
      ctx.fillStyle = "#3b3f6e"; rr(ctx, tx, top + f * 1.45, tw, bar, bar / 2); ctx.fill();
      if (k > 0.004) { ctx.fillStyle = "#ffc03a"; rr(ctx, tx, top + f * 1.45, Math.max(bar, tw * k), bar, bar / 2); ctx.fill(); }
      if (edge) { ctx.strokeStyle = "#2fb3bd"; ctx.lineWidth = small ? 1.2 : 2; rr(ctx, tx, top + f * 1.45, tw, bar, bar / 2); ctx.stroke(); }
    };
    const k = seenLit(s);
    row(c.y + (small ? 7 : 12), small ? "Cả Mặt Trăng" : "Cả Mặt Trăng: luôn được chiếu sáng", s.sun ? "một nửa" : "0 %", s.sun ? 0.5 : 0, false);
    row(c.y + (small ? 33 : 57), small ? "Nửa phía ta" : "Nửa quay về phía ta (viền xanh): sáng", percent(k), k, true);
  }
  for (const b of buttons(s, g)) {
    if (b.kind === "choice") {
      const chosen = guessOf(s) === b.phase, hot = s._hover === b.id;
      const R = b.r * (hot ? 1.07 : 1);
      ctx.fillStyle = chosen ? "#e08a1c" : hot ? RED : "#d9bf93"; disc(ctx, b.cx, b.cy, R + (chosen || hot ? 3 : 2));
      ctx.fillStyle = "#151a40"; disc(ctx, b.cx, b.cy, R);
      moonIcon(ctx, b.cx, b.cy, R * 0.8, 45 * b.phase);
      if (!small) block(ctx, SHORT[b.phase], b.cx - 50, b.cy + b.r + 4, 100, 28, { size: 11.5, weight: 600, color: "#6d4a38", align: "center", top: true, lead: 1.15 });
    } else if (b.kind === "pill") {
      const hot = s._hover === b.id;
      ctx.fillStyle = hot ? "#ee5b44" : RED; rr(ctx, b.x, b.y, b.w, b.h, b.h / 2); ctx.fill();
      txt(ctx, b.text, b.x + b.w / 2, b.y + b.h / 2 + (b.by ? -1 : 0.5), { size: b.by ? (small ? 18 : 24) : small ? 11 : 14, weight: 700, color: "#fff", align: "center" });
    }
  }
}

/** The Earth, its shadow and the full moon of one month, seen from the side. Heights are to scale, bodies twice as big. */
function drawSide(ctx, s, g) {
  const { card: c, small } = g;
  ctx.save(); rr(ctx, c.x + 3, c.y + 3, c.w - 6, c.h - 6, small ? 6 : 11); ctx.clip();
  ctx.fillStyle = "#151a42"; ctx.fillRect(c.x, c.y, c.w, c.h);
  const room = small ? 28 : 44;
  const y0 = c.y + (c.h - room) / 2 + 2;
  const q = ((c.h - room) / 2 - (small ? 1 : 2)) / (TILT + 2 * MOON_R); // px per degree
  const xE = c.x + c.w * 0.3, xM = c.x + c.w * 0.78;
  const m = monthOf(s);
  const lat = s._lat ?? latitude(m);
  const re = 3.67 * MOON_R * 2 * q, rs = SHADOW_R * 2 * q, rm = Math.max(3, MOON_R * 2 * q);
  for (let i = -2; i <= 2; i++) for (let j = 0; j < 2; j++) line(ctx, "rgba(255,205,110,.55)", 1.2, c.x + 10 + j * 26 + ((s._clock * 12) % 13), y0 + i * re * 0.8, c.x + 20 + j * 26 + ((s._clock * 12) % 13), y0 + i * re * 0.8);
  const f = ctx.createLinearGradient(xE, 0, c.x + c.w, 0); f.addColorStop(0, "#02030d"); f.addColorStop(1, "#070920");
  ctx.fillStyle = f; poly(ctx, xE, y0 - re, xM, y0 - rs, c.x + c.w, y0 - rs * 0.86, c.x + c.w, y0 + rs * 0.86, xM, y0 + rs, xE, y0 + re);
  ctx.setLineDash([3, 4]); line(ctx, "rgba(255,130,110,.8)", 1, xE, y0 - re, xM, y0 - rs, c.x + c.w, y0 - rs * 0.86); line(ctx, "rgba(255,130,110,.8)", 1, xE, y0 + re, xM, y0 + rs, c.x + c.w, y0 + rs * 0.86);
  const slope = (lat * q) / (xM - xE);
  line(ctx, "rgba(255,236,196,.55)", 1.2, c.x + c.w * 0.08, y0 + slope * (xE - c.x - c.w * 0.08), c.x + c.w, y0 - slope * (c.x + c.w - xE)); ctx.setLineDash([]);
  ctx.fillStyle = "#4aa3dc"; disc(ctx, xE, y0, re); ctx.fillStyle = "rgba(16,19,64,.74)"; ctx.beginPath(); ctx.arc(xE, y0, re, -Math.PI / 2, Math.PI / 2); ctx.fill();
  const ym = y0 - lat * q;
  const hit = Math.abs(lat) < SHADOW_R + MOON_R;
  ctx.fillStyle = hit ? "#c4553a" : "#fff0c4"; disc(ctx, xM, ym, rm);
  if (!hit) { ctx.fillStyle = "rgba(26,31,74,.93)"; ctx.beginPath(); ctx.arc(xM, ym, rm, -Math.PI / 2, Math.PI / 2); ctx.fill(); }
  ctx.strokeStyle = hit ? "#ff8a66" : GOLD; ctx.lineWidth = 1.5; ctx.beginPath(); ctx.arc(xM, ym, rm + (small ? 3 : 5), 0, TAU); ctx.stroke();
  txt(ctx, small ? "Nhìn từ bên cạnh" : "Nhìn từ bên cạnh, lúc trăng tròn", c.x + (small ? 7 : 14), c.y + (small ? 10 : 18), { size: small ? 9 : 12.5, weight: 700, color: CREAM });
  if (!small) { txt(ctx, "Trái Đất", xE, y0 + re + 12, { size: 11.5, color: "#a9d8f5", align: "center" }); txt(ctx, "Mặt Trăng", xM + rm + 12, ym, { size: 11.5, color: "#ffe6b0" }); }
  // the months tried so far
  const by = c.y + c.h - (small ? 12 : 21);
  const pr = small ? 2.6 : 5, dx = small ? 7.4 : 15;
  for (let i = 1; i <= FULL_MOONS; i++) {
    const x = c.x + (small ? 9 : 20) + (i - 1) * dx, seen = s._moons?.[i];
    ctx.fillStyle = !seen ? "rgba(255,243,217,.22)" : eclipseAt(i) ? "#e0603f" : "#fff0c4"; disc(ctx, x, by, pr);
    if (i === m) { ctx.strokeStyle = GOLD; ctx.lineWidth = 1.4; ctx.beginPath(); ctx.arc(x, by, pr + (small ? 1.8 : 3), 0, TAU); ctx.stroke(); }
  }
  const [a, b] = buttons(s, g).filter(v => v.by);
  txt(ctx, small ? `kỳ ${m}` : `Trăng tròn kỳ ${m}/${FULL_MOONS}`, (a.x + a.w + b.x) / 2, a.y + a.h / 2 + 0.5, { size: small ? 10.5 : 12.5, weight: 700, color: CREAM, align: "center" });
  ctx.restore();
}

// ---------- the Moon calendar along the bottom ----------
function drawStrip(ctx, s, g) {
  const { strip: c, small } = g;
  const deg = angleOf(s.day), now = phaseIndex(deg);
  sheet(ctx, c, small ? 7 : 12, small ? 2 : 5);
  ctx.save(); rr(ctx, c.x, c.y, c.w, c.h, small ? 7 : 12); ctx.clip();
  const band = small ? 3 : 20;
  ctx.fillStyle = RED; ctx.fillRect(c.x, c.y, c.w, band);
  const got = [...Array(8).keys()].filter(i => hasSeen(s, i)).length;
  if (!small) txt(ctx, got === 8 ? "Lịch trăng của em: đủ 8 hình trong một tháng âm lịch!" : `Lịch trăng của em: đã gặp ${got} trong 8 hình. Kéo Mặt Trăng đi một vòng cho đủ.`, c.x + 14, c.y + band / 2 + 0.5, { size: 12, weight: 700, color: "#fff" });
  for (let i = 0; i < 8; i++) {
    const b = slotAt(g, i), known = hasSeen(s, i);
    if (i === now) { ctx.fillStyle = "#ffdf9c"; ctx.fillRect(b.x, c.y + band, b.w, c.h); }
    if (s._hover === `slot-${i}`) { ctx.fillStyle = "rgba(216,67,47,.12)"; ctx.fillRect(b.x, c.y + band, b.w, c.h); }
    if (i) line(ctx, "rgba(138,90,60,.25)", 1, b.x, c.y + band + 5, b.x, c.y + c.h - 5);
    const stack = small || b.w < 100; // no room for words beside the Moon
    const R = small ? 10 : stack ? 17 : 19;
    const x = stack ? b.x + b.w / 2 : b.x + R + 9, y = stack ? c.y + band + R + (small ? 3.5 : 5) : c.y + band + (c.h - band) / 2;
    if (known) { ctx.fillStyle = "#151a40"; disc(ctx, x, y, R + (small ? 1.4 : 2.5)); moonIcon(ctx, x, y, R, 45 * i); }
    else { ctx.strokeStyle = "#b99a72"; ctx.lineWidth = 1.2; ctx.setLineDash([3, 3]); ctx.beginPath(); ctx.arc(x, y, R, 0, TAU); ctx.stroke(); ctx.setLineDash([]); txt(ctx, "?", x, y + 0.5, { size: small ? 11 : 17, weight: 700, color: "#b99a72", align: "center" }); }
    const day = i === 4 ? (small ? "rằm 15" : "rằm (15)") : lunarLabel(dayOf(45 * i));
    if (stack) block(ctx, day, b.x + 1, c.y + c.h - (small ? 14 : 19), b.w - 2, small ? 12 : 16, { size: small ? 9.5 : 12.5, min: 7, weight: 700, color: i === now ? RED : "#8a5a3c", align: "center" });
    else {
      const tx = x + R + 7, tw = b.x + b.w - tx - 3;
      txt(ctx, day, tx, c.y + band + 14, { size: 12.5, weight: 800, color: i === now ? RED : BROWN });
      block(ctx, known ? SHAPE[i] : "chưa gặp", tx, c.y + band + 23, tw, c.h - band - 25, { size: 11, min: 8.5, weight: 600, color: "#8a5a3c", top: true, lead: 1.15 });
    }
  }
  ctx.restore();
  // where in the month the Moon is now
  const x = c.x + ((((deg + 22.5) % 360) / 360) * c.w), q = small ? 5 : 7;
  ctx.fillStyle = small ? GOLD : RED; poly(ctx, x - q, small ? c.y - 3 : c.y + band - 1, x + q, small ? c.y - 3 : c.y + band - 1, x, small ? c.y + 5 : c.y + band + q);
}

// ---------- headline, missions, talk ----------
function headline(s) {
  const id = s.mission;
  if (s._run) return { kick: "Một tháng âm lịch", text: "Mặt Trăng đi hết một vòng mất khoảng 29,5 ngày. Nhìn trăng trong sân đổi hình dần.", tone: CREAM };
  if (s._fly?.why === "guess") return { kick: "Cùng xem nào", text: "Mặt Trăng đang đi tới chỗ ?. Nhìn trăng trong sân nhé!", tone: CREAM };
  if (!s.sun) return { kick: "Tắt thử Mặt Trời", text: explain(s) + " Chạm Mặt Trời để bật lại.", tone: "#ffc6b5" };
  if (id !== "none") {
    const kick = `Nhiệm vụ ${MISSION_IDS.indexOf(id) + 1}: ${MISSIONS[id].short}`;
    if (s._done) return { kick, text: praise(s), tone: "#a9f0b8" };
    if (s._touched && !s._drag) return { kick, text: advise(s), tone: CREAM };
    const start = { lantern: "Các bạn đã xếp hàng rước đèn, chỉ thiếu trăng. Kéo Mặt Trăng tới đúng chỗ nào?", boat: "Trời càng tối, mực càng tìm đến đèn. Kéo Mặt Trăng tới đâu thì cả đêm không có trăng?", photo: "Xem trăng trong ảnh sáng bên nào, sáng nhiều hay ít, rồi kéo Mặt Trăng.", shadow: "Có bạn nói: trăng khuyết là do bóng Trái Đất che. Kéo Mặt Trăng vào bóng để kiểm tra." }[id];
    return { kick, text: s._drag ? explain(s) : start, tone: CREAM };
  }
  if (s.shadow) return { kick: "Có phải do bóng Trái Đất?", text: explain(s), tone: CREAM };
  if (s._verdict) return { kick: s._verdict === "right" ? "Em đoán đúng!" : `Khác với em đoán (${SHORT[guessOf(s)]?.toLowerCase() ?? ""})`, text: afterGuess(s), tone: s._verdict === "right" ? "#a9f0b8" : "#ffc6b5" };
  if (!s._touched) return { kick: "Vì sao trăng cứ đổi hình?", text: "Kéo Mặt Trăng quanh Trái Đất, rồi nhìn trăng trong sân nhà em.", tone: CREAM };
  return { kick: PHASES[phaseOf(s)], text: explain(s), tone: CREAM };
}

function drawHeader(ctx, s, g) {
  const { small, w } = g;
  const list = buttons(s, g).filter(b => b.kind === "lantern");
  const left = list[0].cx - list[0].r - (small ? 6 : 18);
  const l = headline(s);
  const x = small ? 7 : 18;
  if (small) {
    block(ctx, l.kick, x, 3, left - x, 13, { size: 11, min: 7.5, weight: 700, color: GOLD });
    block(ctx, l.text, x, 16, left - x, 35, { size: 12.5, min: 8.5, weight: 600, color: l.tone, lead: 1.2 });
  } else {
    block(ctx, l.kick, x, 8, left - x, 24, { size: 16, min: 12, weight: 700, color: GOLD });
    block(ctx, l.text, x, 32, left - x, 48, { size: 19, min: 13, weight: 700, color: l.tone, lead: 1.22 });
  }
  // missions hang on a string as paper lanterns; a finished one is lit
  const y0 = small ? 5 : 10;
  ctx.strokeStyle = "rgba(255,230,180,.6)"; ctx.lineWidth = small ? 1 : 1.5;
  ctx.beginPath(); ctx.moveTo(list[0].cx - list[0].r - 6, small ? 1 : 3); ctx.quadraticCurveTo((list[0].cx + list[3].cx) / 2, y0 + (small ? 5 : 10), w, small ? 1 : 3); ctx.stroke();
  for (const b of list) {
    const on = s.mission === b.mission, won = s._won[b.mission], hot = s._hover === b.id;
    const R = b.r * (hot ? 1.08 : 1);
    if (won) glow(ctx, b.cx, b.cy, R * 2.3, "255,190,80", 0.75);
    line(ctx, "rgba(255,230,180,.6)", 1, b.cx, y0, b.cx, b.cy - R * 0.9);
    ctx.fillStyle = won ? "#ffb52e" : on ? "#ee4f38" : "#8c3340"; oval(ctx, b.cx, b.cy, R, R * 0.88);
    ctx.fillStyle = won ? "#c56a12" : "#e9b45c"; rr(ctx, b.cx - R * 0.45, b.cy - R * 1.02, R * 0.9, R * 0.24, 1); ctx.fill(); rr(ctx, b.cx - R * 0.45, b.cy + R * 0.8, R * 0.9, R * 0.24, 1); ctx.fill();
    line(ctx, RED, small ? 1 : 2, b.cx, b.cy + R * 1.05, b.cx, b.cy + R * 1.45);
    if (on) { ctx.strokeStyle = CREAM; ctx.lineWidth = small ? 1.5 : 2.2; ctx.beginPath(); ctx.ellipse(b.cx, b.cy, R + 2.5, R * 0.88 + 2.5, 0, 0, TAU); ctx.stroke(); }
    txt(ctx, String(b.n), b.cx, b.cy + 0.5, { size: small ? 12 : 18, weight: 800, color: won ? "#5a2c06" : CREAM, align: "center" });
  }
  const mid = (list[0].cx + list[3].cx) / 2;
  txt(ctx, "Nhiệm vụ", mid, small ? 43 : 69, { size: small ? 9 : 12.5, weight: 700, color: "#ffdf9c", align: "center" });
}

function drawChips(ctx, s, g) {
  const { small } = g;
  tag(ctx, small ? "Nhìn từ vũ trụ" : "Nhìn từ vũ trụ, phía trên cực Bắc", small ? 4 : 10, g.top + 2, small ? 9.5 : 12.5, "rgba(255,243,217,.16)", CREAM);
  for (const b of buttons(s, g)) if (b.kind === "chip") {
    const hot = s._hover === b.id;
    ctx.fillStyle = b.on ? RED : hot ? "#4d4f93" : "#343873"; rr(ctx, b.x, b.y, b.w, b.h, b.h / 2); ctx.fill();
    ctx.strokeStyle = b.on ? "#ffb3a3" : "rgba(255,236,196,.55)"; ctx.lineWidth = small ? 1 : 1.5; ctx.stroke();
    txt(ctx, b.text, b.x + b.w / 2, b.y + b.h / 2 + 0.5, { size: small ? 10 : 14, weight: 700, align: "center" });
  }
  // names in space
  const { E, er } = g;
  const y = E.y + (moonDir(s._spin).y > 0.2 ? -1 : 1) * (er + (small ? 8 : 14));
  if (!s.shadow || !small) txt(ctx, "Trái Đất", E.x, y, { size: small ? 9.5 : 13, weight: 700, color: "#bfe6ff", align: "center" });
  if (!small) {
    txt(ctx, s.sun ? "Mặt Trời" : "Bật lại", 7, g.sun.y - 9, { size: 12, weight: 800, color: s._light > 0.5 ? "#8a3d0c" : CREAM });
    txt(ctx, s.sun ? "(tắt thử)" : "Mặt Trời", 9, g.sun.y + 9, { size: 10.5, weight: 600, color: s._light > 0.5 ? "#8a3d0c" : CREAM });
  }
}

function drawTalk(ctx, s, g) {
  const q = s._say;
  if (!q) return;
  const { small, w } = g;
  const size = small ? 11 : 14, bw = Math.min(w - 12, small ? 210 : 300);
  setFont(ctx, size, 600);
  const lines = wrap(ctx, q.text, bw - 20);
  const wide = Math.max(...lines.map(l => ctx.measureText(l).width)) + 20, tall = lines.length * size * 1.3 + 14;
  const x = clamp(q.x - wide / 2, 5, w - wide - 5), y = Math.max(g.top, q.y - tall - 12);
  ctx.save(); ctx.globalAlpha = clamp(q.t * 3, 0, 1);
  lifted(ctx, 5, () => { ctx.fillStyle = "#fffaf0"; rr(ctx, x, y, wide, tall, 12); ctx.fill(); });
  ctx.fillStyle = "#fffaf0"; const tip = clamp(q.x, x + 14, x + wide - 14); poly(ctx, tip - 7, y + tall - 1, tip + 7, y + tall - 1, tip, y + tall + 8);
  lines.forEach((l, i) => txt(ctx, l, x + 10, y + 7 + size * 1.3 * (i + 0.5), { size, weight: 600, color: BROWN }));
  ctx.restore();
}

function drawParty(ctx, s, g) {
  if (!s._party) return;
  const { t, big } = s._party;
  const n = big ? 80 : 26, k = g.small ? 0.6 : 1;
  for (let i = 0; i < n; i++) {
    ctx.save(); ctx.globalAlpha = clamp(2.6 - t, 0, 1);
    ctx.fillStyle = [RED, GOLD, "#7fe3ea", "#ff9fb8", "#a9f0b8"][i % 5];
    const x0 = big ? rnd(i, 31) * g.w : g.yard.x + rnd(i, 31) * g.yard.w;
    ctx.translate(x0 + Math.sin(t * 3 + i) * 12, g.top - 30 + (t * (0.3 + rnd(i, 32) * 0.4) - rnd(i, 33) * 0.2) * g.h);
    ctx.rotate(t * 4 + i);
    const q = 6 * k; ctx.beginPath(); for (let j = 0; j < 8; j++) { const a = (j * Math.PI) / 4, z = j % 2 ? q * 0.4 : q; ctx.lineTo(z * Math.cos(a), z * Math.sin(a)); } ctx.closePath(); ctx.fill();
    ctx.restore();
  }
}

// ---------- the panel ----------
const idle = s => !s._run;
/** The slider writes `day` directly: replay it as a movement, so that the calendar sees every step. */
function slid(s) {
  const chosen = s.day, to = angleOf(chosen), from = s._lastDeg ?? to;
  s._fly = s._run = s._say = null;
  s._touched = true;
  s._verdict = "";
  s.day = dayOf(from);
  move(s, turn(to, from));
  s.day = chosen; // keep the slider's round number
  s._lastDeg = to;
  s._done = false;
}
function dragTo(s, g, p) {
  const dx = p.x - g.E.x, dy = p.y - g.E.y;
  const away = Math.hypot(dx, dy);
  if (away < g.er * 0.7) return; // on top of the Earth there is no direction
  let deg = angleAt(dx, dy);
  const near = 45 * Math.round(deg / 45);
  if (Math.abs(deg - near) < 3) deg = near; // the eight places hold on a little
  move(s, turn(deg, angleOf(s.day)));
  s._pull = clamp((away - g.r) * 0.25, g.small ? -6 : -12, g.small ? 5 : 11);
}

mount({
  slug: "pha-mat-trang",
  version: "1.0.0",
  title: "Các pha của Mặt Trăng",
  hint: "Kéo Mặt Trăng quanh Trái Đất và xem trăng trong sân đổi hình. Đoán trước ở tấm thẻ, rồi treo sáng bốn chiếc đèn nhiệm vụ.",
  initialState,
  sanitize,
  transport: false,
  step(s, dt, api) {
    wake(s);
    s._clock += dt;
    const f = s._fly;
    if (f) {
      f.t = Math.min(1, f.t + dt / f.dur);
      const at = f.by * ease(f.t);
      move(s, at - f.done);
      f.done = at;
      if (f.t >= 1) { move(s, turn(f.from + f.by, angleOf(s.day))); s._fly = null; moved(s, api); }
    } else if (s._run) {
      const before = angleOf(s.day);
      runMonth(s, dt);
      const by = turn(angleOf(s.day), before);
      s.day = dayOf(before);
      move(s, by);
      s._run.left -= by;
      if (s._run.left <= 0) { s._run = null; moved(s, api); }
    }
    s._lastDeg = angleOf(s.day);
    s._light = clamp((s._light ?? (s.sun ? 1 : 0)) + (s.sun ? dt : -dt) * 2.4, 0, 1);
    const lat = latitude(monthOf(s));
    s._lat = s._lat == null ? lat : s._lat + (lat - s._lat) * (1 - Math.exp(-6 * dt));
    if (!s._drag && s._pull) s._pull *= Math.exp(-14 * dt);
    if (s._swing) s._swing = Math.max(0, s._swing - dt * 0.8);
    if (s._say && (s._say.t -= dt) <= 0) s._say = null;
    if (s._party && (s._party.t += dt) > 2.6) s._party = null;
  },
  controls: [
    { type: "select", key: "guess", label: "Em đoán: ở chỗ ? trong sân thấy trăng nào?", visible: asking, options: [{ value: "none", label: "(chưa đoán)" }, ...PHASES.map((p, i) => ({ value: String(i), label: p }))] },
    { type: "button", label: "Đưa Mặt Trăng tới chỗ ?", primary: true, visible: asking, action: s => { wake(s); s._say = null; tryGuess(s); } },
    { type: "button", label: "Câu đoán khác", visible: s => !asking(s), action: (s, api) => { wake(s); s._fly = s._run = s._say = null; ask(s, api); } },
    {
      type: "slider", key: "day", label: "Vị trí Mặt Trăng trên quỹ đạo", min: 0, max: 29.4, step: 0.1,
      format: v => `${lunarLabel(v)} âm lịch`,
      onChange: s => { wake(s); slid(s); },
      onCommit: moved,
    },
    { type: "select", key: "mission", label: "Nhiệm vụ", options: Object.entries(MISSIONS).map(([value, m]) => ({ value, label: m.label })), onChange: s => pickMission(s, s.mission) },
    { type: "button", label: "Đổi ảnh khác", visible: s => s.mission === "photo", action: (s, api) => changePhoto(s, api) },
    { type: "button", label: "▶ Chạy một tháng", visible: idle, action: (s, api) => { wake(s); toggleRun(s, api); } },
    { type: "button", label: "❚❚ Dừng lại", visible: s => !idle(s), action: (s, api) => toggleRun(s, api) },
    { type: "heading", label: "Kiểm tra điều nhiều bạn hay nói" },
    { type: "checkbox", key: "shadow", label: "“Trăng khuyết do bóng Trái Đất”: hiện bóng lên", onChange: s => { wake(s); shadowChanged(s); } },
    { type: "stepper", key: "month", label: "Kỳ trăng tròn thứ", min: 1, max: FULL_MOONS, step: 1, visible: s => s.shadow, onChange: s => { wake(s); toFullMoon(s); } },
    { type: "checkbox", key: "sun", label: "“Trăng tự phát sáng”: bỏ dấu này để tắt thử Mặt Trời", onChange: s => { wake(s); sunChanged(s); } },
    { type: "heading", label: "Tùy chỉnh" },
    { type: "select", key: "lantern", label: "Đèn lồng của em", options: LANTERN_IDS.map(value => ({ value, label: LANTERNS[value] })), onChange: s => { s._swing = 1; } },
    { type: "slider", key: "speed", label: "Tốc độ khi chạy", ...SPEED, unit: "ngày/giây", digits: 0 },
  ],
  readouts: [
    { label: "Pha đang thấy", value: s => (!s.sun ? "Không thấy trăng" : shadowOnDisc(s) ? "Nguyệt thực" : PHASES[phaseOf(s)]) },
    { label: "Phần sáng ta nhìn thấy", value: s => (shadowOnDisc(s) ? "đang bị bóng che" : percent(seenLit(s))) },
    { label: "Trăng mọc (khoảng)", value: s => clock(moonRise(angleOf(s.day))) },
    { label: "Trăng lặn (khoảng)", value: s => clock(moonSet(angleOf(s.day))) },
  ],
  pointer: {
    down(p, s, api, view) {
      wake(s);
      const g = geo(view);
      const hit = pick(s, g, p);
      if (!hit) { s._say = null; return false; }
      if (hit.id === "moon" || hit.id === "orbit") {
        const run = s._run || s._fly;
        s._run = s._fly = s._say = null;
        s._drag = { sx: p.x, sy: p.y, from: angleOf(s.day), moved: false, orbit: hit.id === "orbit", stopped: !!run };
        if (run) api.sync();
        return true;
      }
      s._press = hit.id;
      return true;
    },
    move(p, s, api, view) {
      const d = s._drag;
      if (!d) return;
      if (!d.moved && Math.hypot(p.x - d.sx, p.y - d.sy) < 4) return;
      d.moved = true;
      s._verdict = "";
      s._touched = true;
      s._done = false;
      dragTo(s, geo(view), p);
    },
    up(p, s, api, view) {
      const g = geo(view);
      if (s._press) {
        const b = buttons(s, g).find(q => q.id === s._press);
        s._press = null;
        if (b && inside(b, p, 6)) press(s, api, g, b);
        return;
      }
      const d = s._drag;
      s._drag = null;
      if (!d) return;
      if (d.moved) { if (Math.abs(turn(angleOf(s.day), d.from)) > 0.05 || d.stopped) moved(s, api); return; }
      if (d.orbit) return fly(s, angleAt(p.x - g.E.x, p.y - g.E.y), "orbit");
      if (d.stopped) return moved(s, api);
      const m = onOrbit(g, angleOf(s.day));
      say(s, m.x, m.y - g.mr - 6, "Cái cây đánh dấu giữa mặt quay về Trái Đất. Trăng đi tới đâu, mặt ấy vẫn hướng về ta: ta chỉ thấy một mặt của nó.");
    },
    hover(p, s, api, view) {
      s._hover = s._clock == null ? null : pick(s, geo(view), p)?.id ?? null;
      document.querySelector("canvas").style.cursor = !s._hover ? "" : s._hover === "moon" ? "grab" : "pointer";
    },
  },
  draw(ctx, s, view) {
    wake(s);
    s._light ??= s.sun ? 1 : 0;
    const g = geo(view);
    s._spin = 15 * (viewHour(angleOf(s.day)) - 12);
    ctx.drawImage(cached("space", g.w, g.h, x => { paintSpace(x, g); paintGrain(x, g.w, g.h); }), 0, 0, g.w, g.h);
    if (s._light < 0.99) { ctx.fillStyle = `rgba(9,11,34,${0.72 * (1 - s._light)})`; ctx.fillRect(0, 0, g.w, g.h); }
    drawSun(ctx, s, g);
    const m = onOrbit(g, angleOf(s.day), s._pull ?? 0);
    drawLight(ctx, s, g, m);
    drawOrbit(ctx, s, g);
    drawSight(ctx, s, g, m);
    drawEarth(ctx, s, g);
    drawChips(ctx, s, g);
    drawMoonHandle(ctx, s, g, m);
    drawYard(ctx, s, g);
    drawParty(ctx, s, g);
    drawCard(ctx, s, g);
    drawStrip(ctx, s, g);
    drawHeader(ctx, s, g);
    drawTalk(ctx, s, g);
    block(ctx, g.small ? "Hình không theo tỉ lệ. Trăng vẽ thẳng đứng, trăng thật ở Việt Nam thường nằm nghiêng." : "Kích thước và khoảng cách không theo tỉ lệ. Trăng vẽ thẳng đứng, trăng thật ở Việt Nam thường nằm nghiêng. Giờ mọc, lặn là gần đúng. Không nhìn thẳng vào Mặt Trời.", 6, g.h - g.foot, g.w - 12, g.foot, { size: g.small ? 9 : 11.5, min: 7, weight: 500, color: "rgba(255,240,210,.85)", align: "center" });
  },
});
