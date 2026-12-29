import { mount, clamp } from "../../kit/v1/kit.js";
import {
  JOBS, JOB_IDS, PAPERS, COAT, VILLAGES, REGIONS, HERD, MEAL, TREE, TREE_ROWS, PEEKS, ROOM, SAND_GENS, LITTER, COLONIES, THROAT, COURSE, WELL, BED, GOAL_SIZE, ISLAND, DRIFT_GENS, MAX_ISLES,
  initialState, sanitize, begin, reseed, actions, act, message, foot, readout, guessText, stepOf, tilt, vn,
} from "./model.js";

const FONT = 'system-ui, -apple-system, "Segoe UI", Roboto, sans-serif';
const TAU = Math.PI * 2;
// A folk woodblock print on shell-white paper: black key lines, a few flat earth colours, a red seal for every finished picture.
const INK = "#2b211c", SOFT = "#6d5848", SON = "#b93a22", HOE = "#eab23a", CHAM = "#2c5364", LEAF = "#4d7c4a", EARTH = "#8a5a33", CREAM = "#fdf4dd", GOOD = "#2f6b3a", WARN = "#a2400d";
const PAPER = { diep: "#f6ead0", dieu: "#f2cbb4", hoe: "#f5da92", cham: "#cfdfe0" };
// The coats never change, whatever the ground: that is the whole point.
const FUR = { L: { fill: "#e3c88d", line: "#ab8748", mark: "#c4a05c", ear: "#d3a779" }, D: { fill: "#443d39", line: "#221d1b", mark: "#625852", ear: "#5b4a45" } };

const rnd = (a, b = 0) => { const v = Math.sin(a * 12.9898 + b * 78.233) * 43758.5453; return v - Math.floor(v); };
const ease = t => { t = clamp(t, 0, 1); return t * t * (3 - 2 * t); };
const spring = t => { t = clamp(t, 0, 1); return t >= 1 ? 1 : 1 - Math.cos(t * 7.5) * Math.exp(-5 * t); };
const lerp = (a, b, t) => a + (b - a) * t;
const span = (t, a, b) => clamp((t - a) / (b - a), 0, 1);
const inside = (p, r, pad = 0) => p.x >= r.x - pad && p.x <= r.x + r.w + pad && p.y >= r.y - pad && p.y <= r.y + r.h + pad;
const near = (p, q, r) => Math.hypot(p.x - q.x, p.y - q.y) <= r;

// ---------- drawing helpers ----------
const rr = (c, x, y, w, h, r) => { c.beginPath(); c.roundRect(x, y, Math.max(0, w), Math.max(0, h), r); };
const oval = (c, x, y, a, b = a, rot = 0) => { c.beginPath(); c.ellipse(x, y, Math.max(0, a), Math.max(0, b), rot, 0, TAU); c.fill(); };
const ring = (c, x, y, a, b = a, rot = 0) => { c.beginPath(); c.ellipse(x, y, Math.max(0, a), Math.max(0, b), rot, 0, TAU); c.stroke(); };
const line = (c, color, width, ...p) => {
  c.strokeStyle = color; c.lineWidth = width; c.lineCap = c.lineJoin = "round"; c.beginPath(); c.moveTo(p[0], p[1]);
  if (p.length === 6) c.quadraticCurveTo(p[2], p[3], p[4], p[5]); else if (p.length === 8) c.bezierCurveTo(...p.slice(2)); else for (let i = 2; i < p.length; i += 2) c.lineTo(p[i], p[i + 1]);
  c.stroke();
};
const at = (c, x, y, k, draw, rot = 0, flip = 1) => { c.save(); c.translate(x, y); if (rot) c.rotate(rot); c.scale(k * flip, k); draw(); c.restore(); };
const shade = (c, y0, y1, ...s) => { const g = c.createLinearGradient(0, y0, 0, y1); s.forEach((v, i) => g.addColorStop(i / (s.length - 1), v)); return g; };
function txt(c, text, x, y, { size = 14, weight = 600, color = INK, align = "left", halo, maxW } = {}) {
  c.font = `${weight} ${size}px ${FONT}`;
  if (maxW) { const w = c.measureText(text).width; if (w > maxW) c.font = `${weight} ${(size * maxW) / w}px ${FONT}`; }
  c.textAlign = align; c.textBaseline = "middle";
  if (halo) { c.strokeStyle = halo; c.lineWidth = Math.max(2.5, size * 0.3); c.lineJoin = "round"; c.strokeText(text, x, y); }
  c.fillStyle = color; c.fillText(text, x, y);
}
const wraps = new Map();
function wrap(c, text, w, h, size, min, weight, lh) {
  const key = `${text}|${Math.round(w)}|${Math.round(h)}|${size}|${weight}`, hit = wraps.get(key);
  if (hit) return hit;
  let lines;
  for (; ; size -= 0.5) {
    c.font = `${weight} ${size}px ${FONT}`; lines = [""];
    let wide = false;
    for (const word of text.split(" ")) {
      const next = lines.at(-1) ? `${lines.at(-1)} ${word}` : word;
      if (c.measureText(next).width > w && lines.at(-1)) lines.push(word); else lines[lines.length - 1] = next;
      wide ||= c.measureText(word).width > w;
    }
    if ((lines.length * size * lh <= h && !wide) || size <= min) break;
  }
  if (wraps.size > 400) wraps.clear();
  const out = { lines, size };
  wraps.set(key, out);
  return out;
}
/** Text in a box, set smaller until it fits. */
function block(c, text, x, y, w, h, { size = 16, min = 8.5, weight = 600, color = INK, lh = 1.28, align = "left" } = {}) {
  const t = wrap(c, text, w, h, size, min, weight, lh), step = t.size * lh;
  t.lines.forEach((l, i) => txt(c, l, align === "center" ? x + w / 2 : x, y + (h - t.lines.length * step) / 2 + step * (i + 0.5), { size: t.size, weight, color, align }));
}
function tag(c, text, x, y, { size = 12, color = INK, fill = CREAM, align = "center", weight = 700, maxW = 400, edge = INK } = {}) {
  c.font = `${weight} ${size}px ${FONT}`;
  const w = Math.min(maxW, c.measureText(text).width) + size * 1.1, h = size * 1.6, x0 = align === "center" ? x - w / 2 : align === "right" ? x - w : x;
  c.fillStyle = fill; rr(c, x0, y - h / 2, w, h, size * 0.35); c.fill();
  if (edge) { c.strokeStyle = edge; c.lineWidth = Math.max(1, size * 0.1); c.stroke(); }
  txt(c, text, x0 + w / 2, y + 0.5, { size, weight, color, align: "center", maxW: w - size * 0.8 });
}
const store = new Map();
/** A still picture, painted once per size. */
function still(c, key, x, y, w, h, paint) {
  const dpr = c.getTransform().a || 1, id = `${key}|${Math.round(w)}x${Math.round(h)}|${dpr}`;
  let q = store.get(id);
  if (!q) {
    if (store.size > 30) store.clear();
    q = document.createElement("canvas"); q.width = Math.max(1, Math.ceil(w * dpr)); q.height = Math.max(1, Math.ceil(h * dpr));
    const b = q.getContext("2d"); b.scale(dpr, dpr); paint(b); store.set(id, q);
  }
  c.drawImage(q, x, y, q.width / dpr, q.height / dpr);
}

// ---------- the animals ----------
const bodyPath = c => {
  c.beginPath(); c.moveTo(49, -15); c.quadraticCurveTo(44, -29, 29, -36); c.quadraticCurveTo(12, -54, -12, -52); c.quadraticCurveTo(-41, -48, -43, -20); c.quadraticCurveTo(-44, -4, -30, -2);
  c.lineTo(22, -2); c.quadraticCurveTo(38, -4, 49, -15); c.closePath();
};
/** A mouse, feet at (0, 0), about 100 units long, looking right. lit: a line around it for counting. */
function mouse(c, x, y, k, coat, { flip = 1, lit = "", t = 0, id = 0, coal = 0, sleep = false, old = false } = {}) {
  const f = FUR[coat], hop = Math.sin(t * 2.2 + id * 1.9);
  at(c, x, y, k, () => {
    const tail = () => { c.beginPath(); c.moveTo(-40, -12); c.bezierCurveTo(-62, -2, -72, -20 + hop * 3, -60, -30 + hop * 3); c.bezierCurveTo(-52, -36, -46, -28, -53, -23); };
    c.lineCap = c.lineJoin = "round";
    if (lit) { c.strokeStyle = lit; c.lineWidth = 9; tail(); c.stroke(); bodyPath(c); c.stroke(); c.beginPath(); c.arc(17, -45, 12, 0, TAU); c.stroke(); }
    c.strokeStyle = f.line; c.lineWidth = 4.6; tail(); c.stroke(); c.strokeStyle = f.ear; c.lineWidth = 2.2; tail(); c.stroke();
    c.fillStyle = f.line; for (const q of [-26, 16]) oval(c, q, -2, 8, 3.6);
    bodyPath(c); c.fillStyle = f.fill; c.fill();
    if (coal) { c.save(); bodyPath(c); c.clip(); c.globalAlpha = coal; c.fillStyle = "#37302c"; c.beginPath(); c.moveTo(-60, -70); c.lineTo(46, -70); c.lineTo(44, -24); for (let i = 0; i < 12; i++) c.quadraticCurveTo(40 - i * 8.6, i % 2 ? -13 : -26, 36 - i * 8.6, -18); c.closePath(); c.fill(); c.fillStyle = "#59504a"; for (let i = 0; i < 26; i++) oval(c, -40 + rnd(i, 71) * 78, -48 + rnd(i, 72) * 26, 1.5); c.restore(); }
    bodyPath(c); c.strokeStyle = f.line; c.lineWidth = 2.6; c.stroke();
    if (!coal) { // the second sign, for eyes that do not tell the colours apart: three bars or a swirl
      c.strokeStyle = f.mark; c.lineWidth = 3.2;
      if (coat === "L") for (const q of [-26, -13, 0]) { c.beginPath(); c.moveTo(q, -43 + Math.abs(q + 13) * 0.15); c.quadraticCurveTo(q - 7, -32, q - 3, -21); c.stroke(); }
      else { c.beginPath(); for (let i = 0; i <= 26; i++) { const a = i * 0.42, r = 1.5 + i * 0.52; c.lineTo(-17 + r * Math.cos(a), -27 + r * Math.sin(a) * 0.92); } c.stroke(); }
    }
    c.fillStyle = coal ? "#37302c" : f.fill; oval(c, 17, -45, 11, 12); c.strokeStyle = f.line; c.lineWidth = 2.6; ring(c, 17, -45, 11, 12); c.fillStyle = f.ear; oval(c, 18, -44, 6, 7.4);
    const blink = sleep || (t * 0.31 + rnd(id, 3)) % 1 > 0.97;
    if (blink) line(c, coat === "D" ? "#b8aba0" : INK, 2, 29, -23, 33, -21.5, 37, -23); else { c.fillStyle = coat === "D" ? "#cbbcae" : "#fff6df"; oval(c, 33, -23, 4.6, 4); c.fillStyle = "#17110e"; oval(c, 34, -23, 2.7, 2.9); }
    c.fillStyle = coat === "D" ? "#7d5a55" : "#b0594a"; oval(c, 48.5, -15.5, 3, 2.6);
    line(c, f.line, 1.3, 40, -13, 53, -8); line(c, f.line, 1.3, 40, -15, 56, -14);
    if (old) { line(c, "#f4ecdd", 2, 41, -11, 50, -3); line(c, "#f4ecdd", 2, 38, -10, 44, -1); line(c, "#f4ecdd", 2, 28, -31, 36, -30); }
  }, 0, flip);
}
/** A mouse as a unit of a count. */
function mini(c, x, y, k, coat, a = 1) {
  const f = FUR[coat]; c.globalAlpha *= a;
  at(c, x, y, k, () => {
    line(c, coat === "D" ? "#2b2320" : "#7d6130", 1.5, -8, -1, -13, 1, -12, -5); c.fillStyle = coat === "D" ? "#2b2320" : "#7d6130"; oval(c, 0, -2.6, 9.6, 6.2); oval(c, 5, -8, 3.8); c.fillStyle = f.fill; oval(c, 0, -2.6, 8.4, 5); oval(c, 5, -8, 2.7);
    if (coat === "L") { c.strokeStyle = "#8f6d32"; c.lineWidth = 1.1; for (const q of [-4, -1.4]) { c.beginPath(); c.moveTo(q, -6.4); c.lineTo(q - 0.6, -0.6); c.stroke(); } } else { c.strokeStyle = "#a3948a"; c.lineWidth = 1; ring(c, -2.6, -3, 2); }
  });
  c.globalAlpha /= a || 1;
}
/** The owl, wings folded on its branch or spread. Centre of the body at (0, 0), about 70 high. */
function owl(c, x, y, k, { open = 0, t = 0, look = [0, 0], fed = false } = {}) {
  at(c, x, y, k, () => {
    c.lineJoin = "round"; const flap = Math.sin(t * 16) * 0.25 * open;
    for (const d of [-1, 1]) { // wings
      c.save(); c.translate(d * 17, -8); c.rotate(d * (-open * 1.25 + flap)); c.scale(d, 1);
      c.fillStyle = EARTH; c.strokeStyle = INK; c.lineWidth = 2.6; c.beginPath(); c.moveTo(-4, -10); c.quadraticCurveTo(16 + open * 18, 2, 10 + open * 10, 38); for (let i = 0; i < 4; i++) c.quadraticCurveTo(8 - i * 4 + open * 8, 32 - i * 7, 4 - i * 2.4 + open * 6, 34 - i * 9); c.closePath(); c.fill(); c.stroke();
      c.restore();
    }
    c.fillStyle = "#b07a45"; c.strokeStyle = INK; c.lineWidth = 2.8; c.beginPath(); c.moveTo(-20, -32); c.quadraticCurveTo(-26, 2, -13, 27); c.quadraticCurveTo(0, 38, 13, 27); c.quadraticCurveTo(26, 2, 20, -32); c.lineTo(21, -47); c.quadraticCurveTo(10, -40, 0, -40); c.quadraticCurveTo(-10, -40, -21, -47); c.closePath(); c.fill(); c.stroke();
    c.fillStyle = "#f3dcae"; oval(c, 0, 9, 12, 17); c.strokeStyle = EARTH; c.lineWidth = 2; for (let j = 0; j < 3; j++) for (let i = -1; i < 2; i++) { c.beginPath(); c.arc(i * 7 + (j % 2) * 3.5 - 1.5, 1 + j * 7, 3, 0.2, Math.PI - 0.2); c.stroke(); }
    for (const d of [-1, 1]) { c.fillStyle = CREAM; oval(c, d * 9.5, -24, 9.6); c.strokeStyle = INK; c.lineWidth = 2.2; ring(c, d * 9.5, -24, 9.6); if ((t * 0.23) % 1 > 0.965 || fed) line(c, INK, 2.6, d * 9.5 - 5, -24, d * 9.5, -20, d * 9.5 + 5, -24); else { c.fillStyle = HOE; oval(c, d * 9.5 + look[0] * 2.4, -24 + look[1] * 2.4, 6); c.fillStyle = INK; oval(c, d * 9.5 + look[0] * 3.2, -24 + look[1] * 3.2, 3.4); } }
    c.fillStyle = SON; c.beginPath(); c.moveTo(-4, -18); c.lineTo(4, -18); c.lineTo(0, -8); c.closePath(); c.fill(); c.strokeStyle = INK; c.lineWidth = 1.8; c.stroke();
    for (const d of [-7, 7]) line(c, HOE, 3.4, d - 3, 32, d, 28 + open * 6, d + 3, 32);
  });
}
/** The rooster of the print shop: it asks and it explains. Head and breast, about 70 high. */
function rooster(c, x, y, k, mood, t) {
  at(c, x, y, k, () => {
    c.lineJoin = c.lineCap = "round"; c.strokeStyle = INK; c.lineWidth = 2.6; const nod = Math.sin(t * 1.7) * 1.4;
    [["#2c5364", -34, 4], [LEAF, -30, -10], [SON, -22, -20]].forEach(([q, a, b]) => { c.fillStyle = q; c.beginPath(); c.moveTo(-6, 30); c.quadraticCurveTo(a - 6, 18, a, b); c.quadraticCurveTo(a + 12, 8, 2, 34); c.closePath(); c.fill(); c.stroke(); });
    c.fillStyle = HOE; c.beginPath(); c.moveTo(-18, 36); c.quadraticCurveTo(-16, 8, 4, -12 + nod); c.lineTo(20, -8 + nod); c.quadraticCurveTo(26, 14, 20, 36); c.closePath(); c.fill(); c.stroke();
    c.strokeStyle = SON; c.lineWidth = 2; for (let i = 0; i < 6; i++) { c.beginPath(); c.arc(-6 + (i % 3) * 9 + (i > 2 ? 4 : 0), 18 + (i > 2 ? 9 : 0), 4, 0.1, Math.PI - 0.1); c.stroke(); }
    c.save(); c.translate(0, nod); c.strokeStyle = INK; c.lineWidth = 2.4;
    c.fillStyle = SON; c.beginPath(); c.moveTo(0, -25); c.quadraticCurveTo(-3, -39, 5, -34); c.quadraticCurveTo(8, -44, 13, -35); c.quadraticCurveTo(20, -42, 20, -31); c.quadraticCurveTo(27, -32, 23, -21); c.closePath(); c.fill(); c.stroke();
    c.beginPath(); c.moveTo(20, -8); c.quadraticCurveTo(27, 6, 19, 8); c.quadraticCurveTo(12, 6, 15, -7); c.closePath(); c.fill(); c.stroke();
    c.fillStyle = "#f7cf62"; oval(c, 10, -17, 13.5, 12); ring(c, 10, -17, 13.5, 12);
    c.fillStyle = EARTH; c.beginPath(); c.moveTo(22, -20); c.lineTo(36, -14); c.lineTo(21, -10); c.closePath(); c.fill(); c.stroke();
    if (mood === "good") { c.beginPath(); c.arc(13, -17, 3.6, Math.PI * 1.1, Math.PI * 1.95); c.stroke(); } else if ((t * 0.27) % 1 > 0.965) line(c, INK, 2, 10, -19, 16, -19); else { c.fillStyle = CREAM; oval(c, 13, -19, 4.4); ring(c, 13, -19, 4.4); c.fillStyle = INK; oval(c, 14, -19, 2.2); }
    if (mood === "warn") line(c, INK, 2.2, 7, -27, 17, -25);
    c.restore();
  });
}

// ---------- the ground, printed once ----------
function rock(q, w, h, small) {
  const k = small ? 0.55 : 1;
  q.fillStyle = shade(q, 0, h, "#4a433f", "#3f3935", "#35302d"); q.fillRect(0, 0, w, h);
  for (let i = 0; i < (w * h) / (1500 * k); i++) { const x = rnd(i, 1) * w, y = rnd(i, 2) * h, r = (10 + rnd(i, 3) * 26) * k; q.fillStyle = i % 2 ? "rgba(98,88,82,.22)" : "rgba(24,19,17,.26)"; oval(q, x, y, r, r * 0.5, rnd(i, 4) - 0.5); }
  q.lineCap = "round"; // ropes of cooled lava, holes of gas bubbles
  for (let i = 0; i < (w * h) / (2600 * k); i++) { const x = rnd(i, 11) * w, y = rnd(i, 12) * h, r = (9 + rnd(i, 13) * 12) * k; q.strokeStyle = i % 3 ? "#59504a" : "#282220"; q.lineWidth = 2.2 * k; for (let j = 0; j < 3; j++) { q.beginPath(); q.arc(x, y, r + j * 5 * k, 0.4 + rnd(i, 14), 1.7 + rnd(i, 14)); q.stroke(); } }
  for (let i = 0; i < (w * h) / (620 * k); i++) { q.fillStyle = i % 2 ? "#29231f" : "#5d544e"; oval(q, rnd(i, 21) * w, rnd(i, 22) * h, (1 + rnd(i, 23) * 2.2) * k); }
}
function sand(q, w, h, small) {
  const k = small ? 0.55 : 1;
  q.fillStyle = shade(q, 0, h, "#edd8a4", "#e6cc92", "#dcbd7e"); q.fillRect(0, 0, w, h);
  q.lineCap = "round";
  for (let i = 0; i < (w * h) / (1900 * k); i++) { const x = rnd(i, 31) * w, y = rnd(i, 32) * h, a = (18 + rnd(i, 33) * 30) * k; line(q, i % 3 ? "rgba(184,146,80,.55)" : "rgba(255,244,212,.8)", 2.2 * k, x - a, y, x - a / 2, y - 7 * k, x, y, x + a / 2, y + 7 * k); }
  for (let i = 0; i < (w * h) / (420 * k); i++) { q.fillStyle = i % 2 ? "rgba(150,112,54,.5)" : "rgba(255,248,226,.9)"; oval(q, rnd(i, 41) * w, rnd(i, 42) * h, (0.9 + rnd(i, 43)) * k); }
}
const GROUND = { lava: rock, sand };
function cloud(q, x, y, k, color) { // the curled cloud of folk prints
  at(q, x, y, k, () => { q.strokeStyle = color; q.lineWidth = 3; q.lineCap = "round"; for (const [a, r] of [[-22, 9], [0, 13], [24, 9]]) { q.beginPath(); for (let i = 0; i < 20; i++) { const t = i * 0.42; q.lineTo(a + r * (1 - i / 24) * Math.cos(t + 2.6), -r * 0.5 + r * (1 - i / 24) * Math.sin(t + 2.6)); } q.stroke(); } line(q, color, 3, -40, 6, 44, 6); });
}
function nightSky(q, w, h, ground, small) {
  const k = small ? 0.5 : 1;
  q.fillStyle = shade(q, 0, h, "#23394a", "#3d5a68", "#d99a5a"); q.fillRect(0, 0, w, h);
  q.fillStyle = "#f7dc8f"; oval(q, w * 0.33, h * 0.36, 23 * k); q.fillStyle = "rgba(247,220,143,.22)"; oval(q, w * 0.33, h * 0.36, 36 * k);
  for (let i = 0; i < 22; i++) { q.fillStyle = "rgba(255,244,212,.85)"; oval(q, rnd(i, 51) * w, rnd(i, 52) * h * 0.6, (0.8 + rnd(i, 53)) * k); }
  cloud(q, w * 0.4, h * 0.56, 0.75 * k, "rgba(255,240,205,.7)"); cloud(q, w * 0.1, h * 0.72, 0.62 * k, "rgba(255,240,205,.45)");
  q.lineJoin = "round"; // an old volcano that still smokes, and a small one
  const hill = ground === "sand" ? ["#b08a55", "#96723f", "#7d5c31"] : ["#6a4c44", "#543c37", "#3c2a27"];
  for (const [x, a, top, c] of [[0.76, 0.13, 0.58, 1], [0.56, 0.2, 0.4, 0]]) {
    const X = w * x, W = w * a, T = h * top, m = W * 0.17;
    q.fillStyle = hill[c]; q.strokeStyle = INK; q.lineWidth = 2.6 * k; q.beginPath(); q.moveTo(X - W, h + 3); q.quadraticCurveTo(X - W * 0.34, h * 0.86, X - m, T); q.quadraticCurveTo(X - m * 0.4, T + 7 * k, X, T + 3 * k); q.quadraticCurveTo(X + m * 0.5, T + 8 * k, X + m, T); q.quadraticCurveTo(X + W * 0.34, h * 0.86, X + W, h + 3); q.fill(); q.stroke();
    q.save(); q.clip(); for (let i = -3; i < 4; i++) line(q, hill[2], 3 * k, X + i * m * 0.34, T + 9 * k, X + i * W * 0.1, lerp(T, h, 0.5), X + i * W * 0.27, h + 2); q.restore();
    if (!c) { q.strokeStyle = "rgba(255,236,205,.75)"; q.lineWidth = 3 * k; q.lineCap = "round"; for (const [dx, dy, z] of [[3, -9, 7], [15, -19, 9], [33, -24, 7]]) { q.beginPath(); for (let i = 0; i < 17; i++) q.lineTo(X + dx * k + z * k * (1 - i / 21) * Math.cos(i * 0.45 + 2.4), T + dy * k + z * k * (1 - i / 21) * Math.sin(i * 0.45 + 2.4)); q.stroke(); } }
  }
  for (let i = 0; i < 26; i++) { const x = rnd(i, 57) * w, z = (7 + rnd(i, 58) * 9) * k; for (const d of [-0.55, -0.15, 0.2, 0.55]) line(q, i % 2 ? "#6f7d3c" : "#4c5a2e", 2 * k, x, h + 2, x + d * z, h + 2 - z); }
}
function paper(q, w, h, color, seed = 0) {
  q.fillStyle = color; q.fillRect(0, 0, w, h);
  for (let i = 0; i < (w * h) / 900; i++) { const x = rnd(i, 61 + seed) * w, y = rnd(i, 62 + seed) * h; q.fillStyle = i % 3 ? "rgba(255,255,255,.5)" : "rgba(140,100,50,.12)"; q.fillRect(x, y, 1 + rnd(i, 63) * 2.4, 1); }
  for (let i = 0; i < h / 5; i++) { q.fillStyle = `rgba(160,120,70,${0.025 + rnd(i, 64) * 0.035})`; q.fillRect(0, i * 5 + rnd(i, 65) * 4, w, 1); }
}

// ---------- layout ----------
let G = null;
function geo(view, s) {
  const { w, h } = view, small = w < 620 || h < 500, pad = small ? 6 : 16, gap = small ? 4 : 10;
  const head = small ? 34 : 60, fh = small ? 14 : 22, sh = small ? 84 : clamp(h * 0.2, 118, 156), bh = small ? 63 : 84;
  const bub = { x: small ? 40 : 100, y: head + (small ? 1 : 4), h: bh }; bub.w = w - bub.x - pad;
  const strip = { x: pad, y: h - fh - gap - sh, w: w - 2 * pad, h: sh }, y = bub.y + bub.h + gap;
  const A = { x: pad, y, w: w - 2 * pad, h: Math.max(60, strip.y - gap - y) };
  const g = { w, h, small, pad, gap, head, bub, strip, A, foot: { y: h - fh, h: fh }, key: `${s.job}.${s.step}` };
  const n = small ? 25 : 42, d = small ? 3 : 8;
  g.blocks = JOB_IDS.map((j, i) => ({ job: j, x: w - pad - (6 - i) * n - (5 - i) * d, y: (head - n) / 2 + (small ? 0 : 2), w: n, h: n }));
  return g;
}
/** Where the actions of the scene lie in the strip, and the room left of them. */
function plan(s, g) {
  const acts = actions(s).filter(a => !a.panel), b = g.strip, sm = g.small, gap = sm ? 5 : 12, out = [];
  const put = (a, x, y, w, h) => out.push({ ...a, label: (sm && a.short) || a.label, x, y, w, h });
  const row = (list, x, y, w, h) => list.forEach((a, i) => { const q = (w - gap * (list.length - 1)) / list.length; put(a, x + i * (q + gap), y, q, h); });
  if (!acts.length) return { list: out, left: { x: b.x + gap, y: b.y + gap * 0.7, w: b.w - 2 * gap, h: b.h - 1.4 * gap } };
  if (acts[0].group === "guess" || (g.key === "5.0" && s._m.part < 0)) { row(acts, b.x + gap / 2, b.y + gap, b.w - gap, b.h - 2 * gap); return { list: out, left: null }; }
  if (g.key === "6.1" && !s.judged) {
    const up = acts.filter(a => a.group), low = acts.filter(a => !a.group), x = b.x + gap / 2, w = b.w - gap;
    if (!up.length) { row(low, x, b.y + b.h * 0.22, w, b.h * 0.56); return { list: out, left: null }; }
    if (!low.length) { row(up, x, b.y + b.h * 0.22, w, b.h * 0.56); return { list: out, left: null }; }
    row(up, x, b.y + gap, w, (b.h - 3 * gap) / 2); row(low, x, b.y + b.h / 2 + gap / 2, w, (b.h - 3 * gap) / 2);
    return { list: out, left: null };
  }
  const many = acts.some(a => a.group === "answer"), W = many ? b.w * (sm ? 0.6 : 0.52) : g.key === "4.1" && !s.judged && s._m.day >= WELL ? (sm ? 138 : 270) : sm ? 112 : 232;
  const H = Math.min(sm ? 40 : 62, (b.h - gap * (acts.length + 1)) / acts.length), top = b.y + (b.h - acts.length * H - (acts.length - 1) * gap) / 2;
  acts.forEach((a, i) => put(a, b.x + b.w - W - gap, top + i * (H + gap), W, H));
  return { list: out, left: { x: b.x + gap, y: b.y + gap * 0.7, w: b.w - W - 3 * gap, h: b.h - 1.4 * gap } };
}
const SLOT = [0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11];
/** The twelve places on the hunting ground. */
function spotsOf(s, g) {
  const { A, small } = g, top = A.y + A.h * 0.25, h = A.h - A.h * 0.25, cols = A.w / h > 3.4 ? 6 : 4, rows = HERD / cols, cw = A.w / cols, ch = h / rows, k = Math.min(cw / 150, ch / 74, small ? 0.62 : 1.05), age = s._m.hist?.length ?? 1;
  return SLOT.map(i => { const c = i % cols, r = Math.floor(i / cols), j = i + age * 17; return { x: clamp(A.x + (c + 0.5 + (rnd(j, 5) - 0.5) * 0.3) * cw, A.x + 76 * k, A.x + A.w - 76 * k), y: top + (r + 0.5) * ch + 25 * k + (rnd(j, 6) - 0.5) * Math.max(0, ch - 66 * k) * 0.6, k, flip: rnd(j, 7) < 0.5 ? -1 : 1, cw, ch }; });
}
function treeSpot(g, r, i) {
  const { A, small } = g, lab = small ? 34 : 84, cw = (A.w - lab - 8) / TREE, ch = A.h / TREE_ROWS, k = Math.min(cw / 132, ch / 78);
  return { x: A.x + lab + (i + 0.55) * cw, y: A.y + r * ch + ch * 0.5 + 27 * k, k, cw, ch };
}
const halves = g => { const w = (g.A.w - (g.small ? 4 : 8)) / 2; return [{ x: g.A.x, y: g.A.y, w, h: g.A.h }, { x: g.A.x + g.A.w - w, y: g.A.y, w, h: g.A.h }]; };
function dish(g) {
  const { A, small } = g, R = Math.min(A.h * 0.45, A.w * 0.235), r = Math.min(A.h * 0.33, (A.w - 2 * R - (small ? 26 : 90)) / 4);
  const free = A.w - 2 * R - 4 * r, q = free / 4, y = A.y + A.h * 0.5;
  return [{ x: A.x + q + R, y, r: R }, { x: A.x + 2 * q + 2 * R + r, y: y + (small ? 4 : 6), r }, { x: A.x + 3 * q + 2 * R + 3 * r, y: y + (small ? 4 : 6), r }];
}
const COLONY = Array.from({ length: COLONIES }, (_, i) => { const a = i * 2.399963 + 0.4 * rnd(i, 81), r = 0.84 * Math.sqrt((i + 0.55) / COLONIES); return [r * Math.cos(a), r * Math.sin(a), 0.85 + rnd(i, 82) * 0.4]; });
const GERM = Array.from({ length: THROAT }, (_, i) => { const a = i * 2.399963, r = 0.86 * Math.sqrt((i + 0.5) / THROAT); return [r * Math.cos(a), r * Math.sin(a), rnd(i, 83) * TAU]; });
const GERM_ORDER = [...GERM.keys()].sort((a, b) => rnd(a, 84) - rnd(b, 84));
function lens(g) { const r = Math.min(g.A.h * 0.47, g.A.w * 0.3); return { x: g.A.x + g.A.w * (g.small ? 0.595 : 0.62), y: g.A.y + g.A.h / 2, r }; }
function bedSpot(g, i) {
  const { A } = g, cols = A.w / A.h > 3.2 ? 8 : 4, rows = BED / cols, cw = A.w / cols, ch = (A.h * 0.94) / rows, k = Math.min(cw / 130, ch / 118);
  return { x: A.x + ((i % cols) + 0.5) * cw, y: A.y + A.h * 0.04 + (Math.floor(i / cols) + 0.84) * ch, k, cw, ch };
}

// ---------- things to press in the scene ----------
function targets(s, g) {
  const m = s._m, key = g.key, out = [], d = stepOf(s);
  if (d.guess && !s.guess) return out;
  if (s.job === 1 && !s.judged && !m.dawn && !m.dead) spotsOf(s, g).forEach((p, i) => { if (!m.herd[i].out) out.push({ id: `c${i}`, x: p.x, y: p.y - 24 * p.k, w: Math.max(46, 118 * p.k), h: Math.max(38, 70 * p.k) }); });
  if (key === "2.0" && m.rows.length === TREE_ROWS && !m.dead) m.rows.forEach((row, r) => row.forEach((q, i) => { const p = treeSpot(g, r, i); out.push({ id: `p${r}${i}`, x: p.x, y: p.y - 25 * p.k, w: p.cw, h: p.ch }); }));
  if (key === "2.1" && !s.judged) {
    const o = coalHome(g), p = lone(g);
    if (m.stage === 0) out.push({ id: "coal", x: o.x, y: o.y, w: g.small ? 74 : 150, h: g.small ? 60 : 110, drag: { id: "coal", x: p.x, y: p.y - 26 * p.k, w: 130 * p.k, h: 90 * p.k } });
    if (m.stage === 2) { const n = nestAt(g); out.push({ id: "nest", x: n.x, y: n.y - 20 * n.k, w: 130 * n.k, h: 90 * n.k }); }
  }
  if (key === "3.0" && !m.sand && !s.judged) { const o = duneHome(g); out.push({ id: "sand", x: o.x, y: o.y, w: o.w, h: o.h, drag: { sweep: true } }); }
  if (key === "3.1" && !s.judged) halves(g).forEach((q, i) => { const id = i ? "nL" : "nS"; if (actions(s).some(a => a.id === id)) out.push({ id, x: q.x + q.w / 2, y: q.y + q.h / 2, w: q.w, h: q.h }); });
  if (key === "4.0" && !s.judged) {
    const D = dish(g), left = [0, 1].filter(i => !m.plates[i]);
    if (left.length) { for (const i of left) out.push({ id: `s${i + 1}`, x: D[i + 1].x, y: D[i + 1].y, w: D[i + 1].r * 2, h: D[i + 1].r * 2 }); out.push({ id: "stamp", x: D[0].x, y: D[0].y, w: D[0].r * 2, h: D[0].r * 2, drag: { plates: true } }); }
    else COLONY.forEach(([x, y], i) => { if (!m.tested.includes(i)) out.push({ id: `p${i}`, x: D[0].x + x * D[0].r, y: D[0].y + y * D[0].r, w: D[0].r * 0.44, h: D[0].r * 0.44 }); });
  }
  if (s.job === 5 && m.part >= 0 && !s.judged && !m.rivals) {
    const open = actions(s).map(a => a.id);
    m.beds.forEach((q, i) => { const p = bedSpot(g, i), id = (key === "5.0" ? "t" : "e") + i; if (open.includes(id)) out.push({ id, x: p.x, y: p.y - p.ch * 0.4, w: p.cw * 0.96, h: p.ch * 0.94 }); });
  }
  return out;
}
/** The nearest target under the finger. */
function pick(p, list) {
  let best = null, d = 1e9;
  for (const q of list) if (Math.abs(p.x - q.x) <= q.w / 2 && Math.abs(p.y - q.y) <= q.h / 2) { const e = Math.hypot(p.x - q.x, p.y - q.y); if (e < d) { d = e; best = q; } }
  return best;
}
const lone = g => ({ x: g.A.x + g.A.w * 0.42, y: g.A.y + g.A.h * 0.78, k: Math.min(g.A.h / 135, g.A.w / 300, 2.6) });
const nestAt = g => ({ x: g.A.x + g.A.w * (g.small ? 0.8 : 0.77), y: g.A.y + g.A.h * 0.84, k: Math.min(g.A.h / 190, g.A.w / 430) });
const coalHome = g => ({ x: g.strip.x + g.strip.w * (g.small ? 0.2 : 0.18), y: g.strip.y + g.strip.h / 2 });
const duneHome = g => ({ x: g.strip.x + g.strip.w * (g.small ? 0.24 : 0.2), y: g.strip.y + g.strip.h / 2, w: g.small ? 130 : 250, h: g.strip.h });

// ---------- time: short films between two states ----------
/** Everything the picture remembers for itself; never saved, never asked by the model. */
function wake(s) {
  if (s._v && s._v.m === s._m) return s._v;
  const old = s._v;
  return (s._v = { m: s._m, t: old?.t ?? 0, film: null, prev: null, was: null, fly: [], owl: null, clock: 0, ticking: false, byHand: true, look: 1, bunny: null, sweep: s._m.sand === true ? 1 : 0, seal: null });
}
const FILM = { breed: 1.5, grow: 1.7, coal: 0.8, night: 2.4, nest: 1.2, sand: 1.3, gen: 1.7, day: 1.6, stop: 3.2, full: 3.2, pill: 1.6, show: 1.6, seed: 1.5, run: 2.6, x10: 1.8, x100: 1.8 };
const filmOf = (s, id) => FILM[id] ?? { g: 0.6, n: 0.9, s: 1.9, p: s.job === 4 ? 1.5 : 0, b: 1.6, v: 0.7, a: 0.5 }[id[0]] ?? 0;
/** 0…1 while the film of the last action runs, 1 afterwards. */
const film = (v, ...ids) => (v.film && (!ids.length || ids.includes(v.film.id)) ? clamp(v.film.t / v.film.dur, 0, 1) : 1);
const holding = v => !!v.film && v.film.hold && v.film.t < v.film.dur;
const spoken = s => { const v = wake(s); return holding(v) ? v.was : message(s); };

/** One way in for scene and panel alike. */
function perform(s, api, id) {
  let v = wake(s);
  const said = message(s), m = s._m, prev = structuredClone(m), home = G ? spotsOf(s, G) : [], from = v.sweep, wasHunt = s.job === 1 && !m.dawn && !m.dead && s.guess && !s.judged;
  if (/^g\d$/.test(id) && !s.seed && !s.log) reseed(s, 1 + Math.floor(Math.random() * 4294967290));
  const log = s.log.length, events = act(s, id);
  if (!events) return false;
  v = wake(s);
  const real = s.log.length > log ? s.log.slice(log).trim().split(" ").at(-1) : id, dur = filmOf(s, real);
  v.prev = prev; v.was = said; v.film = dur && !["next", "job", "again"].includes(id) ? { id: real, t: 0, dur, hold: !/^([gva]\d|n[SL])$/.test(real) } : null;
  if (wasHunt && real[0] === "c") {
    const p = home[+real.slice(1)], n = m.nights.at(-1);
    if (n.L + n.D === 1) { v.clock = 0; v.byHand = true; }
    v.byHand &&= id[0] === "c"; v.ticking = !m.dawn;
    if (p) { v.fly.push({ c: m.herd[+real.slice(1)].c, x: p.x, y: p.y, k: p.k, t: 0, slot: n.L + n.D - 1 }); v.owl = { ...(v.owl ?? perch(G)), tx: p.x, ty: p.y - 40 * p.k, stay: 0.32 }; }
  } else if (id !== "owl") v.fly = [];
  if (id === "sand") { v.film.t = v.film.dur * from; v.sweep = 1; }
  if (real[0] === "p" && s.job === 2) v.look = 0;
  if (s.job === 5 && s.step === 1 && real[0] === "e" && G) { const p = bedSpot(G, +real[1]); v.bunny = { ...(v.bunny ?? den(G)), tx: p.x - 40 * p.k, ty: p.y, t: 0, eat: +real[1] }; }
  if (["next", "job", "again"].includes(id)) s._drag = null;
  for (const [name, data, kind] of events) report(api, name, data, kind);
  if (events.some(e => e[0] === "job-done")) v.seal = { t: 0 };
  api.sync();
  return true;
}
function report(api, name, data, kind) {
  if (name === "guessed") api.emit("guessed", data, "action");
  else if (name === "night-over") api.emit("night-over", data, "result");
  else if (name === "generation") api.emit("generation", data, "result");
  else if (name === "mouse-inspected") api.emit("mouse-inspected", data, "action");
  else if (name === "charcoal-applied") api.emit("charcoal-applied", data, "action");
  else if (name === "nest-opened") api.emit("nest-opened", data, "result");
  else if (name === "plate-printed") api.emit("plate-printed", data, "action");
  else if (name === "colony-tested") api.emit("colony-tested", data, "result");
  else if (name === "treatment-day") api.emit("treatment-day", data, "result");
  else if (name === "parents-chosen") api.emit("parents-chosen", data, "action");
  else if (name === "wild-season") api.emit("wild-season", data, "result");
  else if (name === "islands-run") api.emit("islands-run", data, "result");
  else if (name === "islands-added") api.emit("islands-added", data, "result");
  else if (name === "guess-checked") api.emit("guess-checked", data, "result");
  else if (name === "job-done") api.emit("job-done", data, "goal");
  else if (name === "all-done") api.emit("all-done", data, "goal");
  else throw new Error(`undeclared event ${name} (${kind})`);
}
const perch = g => ({ x: g.A.x + g.A.w * 0.87, y: g.A.y + g.A.h * 0.17 });
const den = g => ({ x: g.A.x + g.A.w * 0.06, y: g.A.y + g.A.h * 0.98 });
function tick(s, dt, api) {
  const v = wake(s);
  v.t += dt; if (v.ticking) v.clock += dt;
  v.look = Math.min(1, v.look + dt * 3);
  if (v.film) { v.film.t += dt; if (v.film.t >= v.film.dur) { v.film = null; api.sync(); } }
  for (const f of v.fly) f.t += dt;
  if (v.seal && v.seal.t < 9) v.seal.t += dt;
  if (v.owl && G) {
    const o = v.owl, home = perch(G);
    if ((o.stay -= dt) < 0) { o.tx = home.x; o.ty = home.y; }
    const q = 1 - Math.exp(-dt * 11); o.x += (o.tx - o.x) * q; o.y += (o.ty - o.y) * q;
    if (o.stay < 0 && Math.hypot(o.x - home.x, o.y - home.y) < 1) v.owl = null;
  }
  if (v.bunny) { v.bunny.t += dt; const q = 1 - Math.exp(-dt * 6); v.bunny.x += (v.bunny.tx - v.bunny.x) * q; v.bunny.y += (v.bunny.ty - v.bunny.y) * q; }
  if (s._drag?.back != null) { s._drag.back += dt * 5; if (s._drag.back >= 1) s._drag = null; }
  if (!s._drag && !s._m.sand && v.sweep > 0) v.sweep = Math.max(0, v.sweep - dt * 2);
}

// ---------- shared pieces of the pictures ----------
/** Stacked columns of counted things: `low` at the foot, `high` on top. One cell is one animal. */
function columns(c, b, list, max, { top, bottom, kind = "mouse", slots = list.length, small, grow = 1 }) {
  const lab = small ? 11 : 17, H = b.h - 2 * lab, w = b.w / slots, bw = Math.min(w * 0.72, small ? 30 : 58), y0 = b.y + b.h - lab, u = H / max;
  const P = kind === "mouse" ? [FUR.D.fill, FUR.L.fill, "#8a7d73", "#8f6d32"] : [SON, "#8fb35c", "#ffe0c0", "#3e5c26"];
  line(c, INK, small ? 1.2 : 2, b.x, y0, b.x + w * slots, y0);
  list.forEach(([hi, lo], i) => {
    const x = b.x + w * (i + 0.5) - bw / 2, a = i === list.length - 1 ? ease(grow) : 1;
    let y = y0;
    for (const [n, f, mark, k] of [[lo, P[0], P[2], 0], [hi, P[1], P[3], 1]]) {
      const h = n * u * a; if (!n) continue;
      c.fillStyle = f; c.fillRect(x, y - h, bw, h); c.strokeStyle = mark; c.lineWidth = 1;
      if (u >= 3) for (let j = 1; j < n; j++) { c.globalAlpha = 0.7; c.beginPath(); c.moveTo(x, y - h * j / n); c.lineTo(x + bw, y - h * j / n); c.stroke(); c.globalAlpha = 1; }
      if (k === 0) { c.save(); c.beginPath(); c.rect(x, y - h, bw, h); c.clip(); c.globalAlpha = 0.55; for (let j = -8; j < bw + h; j += small ? 5 : 8) { c.beginPath(); c.moveTo(x + j, y); c.lineTo(x + j - h, y - h); c.stroke(); } c.restore(); }
      c.strokeStyle = INK; c.lineWidth = small ? 1.2 : 2; c.strokeRect(x, y - h, bw, h); y -= h;
    }
    if (bottom) txt(c, bottom(i), x + bw / 2, y0 + lab * 0.55, { size: small ? 9 : 13, weight: 600, color: SOFT, align: "center", maxW: w });
    if (top && a > 0.5) txt(c, top(hi, lo, i), x + bw / 2, y - lab * 0.5, { size: small ? 9.5 : 14, weight: 800, align: "center", maxW: w });
  });
}
/** Two young beside their mother, in her own colour: `q` 0…1 is how far they have come out. */
function young(c, x, y, k, coat, q, id, t, lit) { if (q > 0.02) for (const d of [-1, 1]) mouse(c, x + d * 36 * k, y + 9 * k, 0.42 * k * q, coat, { flip: d, id: id * 2 + d, t, lit }); }
const outline = (coat, ground) => (coat === "D" && ground === "lava" ? "#efe0bf" : coat === "L" && ground === "sand" ? "#6d4a1c" : "");
function frameText(c, g, text, side = 0) { const { A, small } = g; tag(c, text, side ? A.x + A.w - (small ? 5 : 14) : A.x + (small ? 5 : 14), A.y + (small ? 12 : 24), { size: small ? 11 : 16, align: side ? "right" : "left", maxW: A.w * 0.6 }); }
function wings(c, x, y, k, a) { // the shadow of the owl
  c.save(); c.globalAlpha *= a; c.fillStyle = "#120d0b";
  at(c, x, y, k, () => { oval(c, 0, 0, 13, 30); for (const d of [-1, 1]) { c.beginPath(); c.moveTo(d * 6, -16); c.quadraticCurveTo(d * 46, -34, d * 92, 6); c.quadraticCurveTo(d * 70, 2, d * 62, 14); c.quadraticCurveTo(d * 48, 4, d * 38, 18); c.quadraticCurveTo(d * 24, 8, d * 8, 16); c.closePath(); c.fill(); } }); c.restore();
}

// ---------- job 1: the hunting ground ----------
function sceneHunt(c, s, g) {
  const { A, small } = g, m = s._m, v = s._v, P = spotsOf(s, g), sky = A.h * 0.25, ground = m.ground;
  const hunt = s.guess && !s.judged && !m.dawn && !m.dead, dark = hunt ? (film(v, "g1", "g2", "g3") < 1 ? ease(film(v)) : 1) : 0;
  still(c, `sky-${ground}`, A.x, A.y, A.w, sky + 4, q => nightSky(q, A.w, sky + 4, ground, small));
  still(c, `gr-${ground}`, A.x, A.y + sky, A.w, A.h - sky, q => { GROUND[ground](q, A.w, A.h - sky, small); q.fillStyle = "rgba(20,12,8,.35)"; q.fillRect(0, 0, A.w, small ? 2 : 4); });
  const p = film(v, "breed"), last = p < 0.7 && v.prev?.herd;
  const crowd = (herd, where, alpha, pop, kids) => SLOT.map(i => i).sort((a, b) => where[a].y - where[b].y).forEach(i => {
    const q = herd[i], o = where[i], z = pop(i); if (!q || q.out || z <= 0.02) return;
    const lit = hunt ? "" : outline(q.c, ground), up = kids ? Math.abs(Math.sin(v.t * 3 + i)) * 5 * o.k : 0;
    c.save(); c.globalAlpha = alpha; mouse(c, o.x, o.y - up, o.k * z, q.c, { flip: o.flip, id: i, t: v.t, lit }); young(c, o.x, o.y, o.k, q.c, kids, i, v.t, lit); c.restore();
  });
  if (last) crowd(last, spotsOf({ job: 1, _m: { hist: { length: m.hist.length - 1 } } }, g), 1 - ease(span(p, 0.54, 0.7)), () => 1, spring(span(p, 0.12, 0.42)));
  if (p >= 0.54) crowd(m.herd, P, 1, i => (p < 1 ? spring(span(p, 0.54 + rnd(i, 9) * 0.1, 0.86 + rnd(i, 9) * 0.14)) : 1), 0);
  if (dark) { c.fillStyle = `rgba(14,26,44,${0.26 * dark})`; c.fillRect(A.x, A.y + sky, A.w, A.h - sky); }
  // the owl on its branch, or on the wing
  const h = perch(g), kk = small ? 0.62 : clamp(A.h / 330, 0.9, 1.5);
  line(c, INK, 11 * kk, A.x + A.w + 4, h.y + 25 * kk, h.x + 10 * kk, h.y + 31 * kk, h.x - 48 * kk, h.y + 33 * kk); line(c, "#6b4a30", 7 * kk, A.x + A.w + 4, h.y + 25 * kk, h.x + 10 * kk, h.y + 31 * kk, h.x - 46 * kk, h.y + 33 * kk);
  for (const [a, b, r] of [[-44, 28, -0.6], [-30, 40, 0.7], [34, 22, -0.4]]) { c.fillStyle = LEAF; oval(c, h.x + a * kk, h.y + b * kk, 10 * kk, 4.6 * kk, r); }
  const o = v.owl ?? h, away = clamp(Math.hypot(o.x - h.x, o.y - h.y) / (40 * kk), 0, 1), look = s._hover ? [clamp((s._hover.x - h.x) / 200, -1, 1), clamp((s._hover.y - h.y) / 160, -1, 1)] : [-0.6, 0.6];
  owl(c, o.x, o.y, kk, { open: away, t: v.t, look, fed: !hunt && (m.dawn || s.judged) });
  if (!s.guess || p < 1) frameText(c, g, s.step ? "6 sáng, 6 sẫm" : p < 1 ? "chuột sinh con" : "10 sáng, 2 sẫm");
  else if (hunt) { if (s.timer && v.byHand && v.ticking) frameText(c, g, `${vn(v.clock)} giây`); else frameText(c, g, s.step ? "Đêm trên cát" : `Đêm ${m.night}`); }
  else if (s.timer && v.byHand && v.clock > 0 && (m.dawn || s.step)) frameText(c, g, `no sau ${vn(v.clock)} giây`);
}
function stripHunt(c, s, g, b) {
  const m = s._m, v = s._v, sm = g.small, n = m.nights.at(-1), tot = n.L + n.D, sw = sm ? 21 : Math.min(58, b.w * 0.075), hw = sm ? 0 : sw * MEAL + 20;
  const caught = m.herd.filter(q => q.out).map(q => q.c), x0 = b.x + (sm ? 0 : 6), y0 = b.y + (sm ? 10 : 24);
  txt(c, m.night > 1 || m.dawn || tot ? `Đêm ${m.night} cú bắt` : "Cú sẽ bắt", x0, y0 - (sm ? 2 : 4), { size: sm ? 10 : 15, weight: 700, color: SOFT });
  const cy = sm ? y0 + 16 : y0 + sw * 0.62 + 12;
  const past = m.nights.at(-1), order = !caught.length && tot ? [..."L".repeat(past.L) + "D".repeat(past.D)].map((q, i) => ({ c: q, slot: i, t: 9 })) : v.fly.length ? [...v.fly].sort((a, q) => a.slot - q.slot) : caught.map((q, i) => ({ c: q, slot: i, t: 9 }));
  const sx = i => (sm ? b.x + 82 + sw * i : x0 + sw * (i + 0.5)), cyy = sm ? b.y + 9 : cy;
  for (let i = 0; i < MEAL; i++) { c.strokeStyle = "rgba(43,33,28,.5)"; c.lineWidth = 1.4; c.setLineDash([3, 3]); ring(c, sx(i), cyy, sw * 0.42); c.setLineDash([]); }
  const shown = Array(MEAL).fill(null); order.forEach(f => { if (f.slot < MEAL) shown[f.slot] = f; });
  if (caught.length > order.length) { let i = 0; const rest = [...caught]; for (const f of order) rest.splice(rest.indexOf(f.c), 1); for (const q of rest) { while (shown[i]) i++; shown[i] = { c: q, t: 9, slot: i }; } }
  if (order.length) shown.forEach((f, i) => { if (f && f.t > 0.62) { c.fillStyle = f.c === "D" ? "#efe0bf" : "#6d5a3a"; oval(c, sx(i), cyy, sw * 0.42); mini(c, sx(i) + sw * 0.03, cyy + sw * 0.16, sw * 0.03, f.c); } });
  v.slots = i => ({ x: sx(i), y: cyy });
  if (!sm) txt(c, tot ? `${n.L} sáng, ${n.D} sẫm` : "chưa bắt con nào", x0, cy + sw * 0.62 + 10, { size: 15, weight: 700 });
  const box = sm ? { x: b.x, y: b.y + 19, w: b.w, h: b.h - 19 } : { x: b.x + hw + 12, y: b.y, w: b.w - hw - 12, h: b.h };
  if (s.step) { if (box.w > 120) block(c, "Cũng con mắt ấy, cũng hai màu lông ấy, chỉ mặt đất đã khác.", box.x + 6, box.y, box.w - 12, box.h, { size: sm ? 12 : 17, weight: 600, color: SOFT }); return; }
  columns(c, box, m.hist, HERD, { slots: 4, small: sm, grow: film(v, "breed"), top: (L, D) => `${D} sẫm`, bottom: i => `lứa ${i + 1}` });
}
function flights(c, s, g) {
  const v = s._v;
  for (const f of v.fly) if (f.t < 0.62 && v.slots) {
    const to = v.slots(f.slot), p = ease(span(f.t, 0.1, 0.62)), x = lerp(f.x, to.x, p), y = lerp(f.y, to.y, p) - Math.sin(p * Math.PI) * g.A.h * 0.3;
    if (f.t < 0.3) wings(c, f.x, f.y - 20 * f.k, f.k * 0.9, 0.4 * (1 - f.t / 0.3));
    mouse(c, x, y, f.k * lerp(1, 0.28, p), f.c, { t: v.t, lit: outline(f.c, s._m.ground) || "#fff3d6", sleep: true });
  }
}

// ---------- job 2: the family tree and the lump of charcoal ----------
function sceneTree(c, s, g) {
  const { A, small } = g, m = s._m, v = s._v, p = film(v, "grow"), last = m.rows.length - 1;
  still(c, "scroll", A.x, A.y, A.w, A.h, q => { paper(q, A.w, A.h, "#e9d3a2", 7); for (let r = 0; r < TREE_ROWS; r += 2) { q.fillStyle = "rgba(255,248,226,.45)"; q.fillRect(0, (r * A.h) / 4, A.w, A.h / 4); } });
  for (let r = 0; r < TREE_ROWS; r++) {
    const q = treeSpot(g, r, 0), y = A.y + (r + 0.5) * q.ch;
    txt(c, `Lứa ${r + 1}`, A.x + (small ? 4 : 14), y - (s.judged ? (small ? 6 : 10) : 0), { size: small ? 10.5 : 17, weight: 800, color: r <= last ? INK : "rgba(43,33,28,.35)" });
    if (s.judged) txt(c, `${m.rows[r].filter(x => x.c === "D").length} sẫm`, A.x + (small ? 4 : 14), y + (small ? 7 : 12), { size: small ? 9.5 : 15, weight: 700, color: SON });
  }
  for (let r = 1; r <= last; r++) { // from every survivor to its two young
    const q = r === last ? span(p, 0.35, 0.65) : 1; if (!q) continue;
    m.rows[r].forEach((kid, i) => { const a = treeSpot(g, r - 1, kid.mom), b = treeSpot(g, r, i), y0 = a.y + 3, y1 = b.y - 50 * b.k, on = m.look === `${r}${i}`; c.strokeStyle = on ? SON : kid.c === "D" ? "#3c332e" : "#a77f3a"; c.lineWidth = (on ? 2 : 1) * (small ? 1.5 : 2.6); if (kid.c === "L") c.setLineDash(small ? [4, 2] : [8, 4]); c.beginPath(); c.moveTo(a.x, y0); c.lineTo(lerp(a.x, b.x, q), lerp(y0, y1, q)); c.stroke(); c.setLineDash([]); });
  }
  m.rows.forEach((row, r) => row.forEach((q, i) => {
    const o = treeSpot(g, r, i), pop = r === last && r ? spring(span(p, 0.6 + i * 0.02, 0.85 + i * 0.02)) : 1; if (pop <= 0.02) return;
    const gone = q.out && (r < last - 1 || p > 0.25), hot = m.look === `${r}${i}`;
    if (hot) { c.fillStyle = "rgba(185,58,34,.2)"; oval(c, o.x, o.y - 25 * o.k, 74 * o.k * ease(v.look), 44 * o.k * ease(v.look)); c.strokeStyle = SON; c.lineWidth = small ? 1.6 : 3; ring(c, o.x, o.y - 25 * o.k, 74 * o.k, 44 * o.k); }
    c.save(); if (gone && !hot) c.globalAlpha = 0.5; mouse(c, o.x + 5 * o.k, o.y, o.k * pop, q.c, { id: r * 8 + i, t: v.t, sleep: gone }); c.restore();
    if (gone) { const z = 17 * o.k; for (const d of [-1, 1]) line(c, SON, small ? 2.2 : 4, o.x - z, o.y - 26 * o.k - z * d, o.x + z, o.y - 26 * o.k + z * d); }
  }));
  if (p < 0.4) wings(c, A.x + A.w * (p / 0.4), A.y + (last - 0.5) * (A.h / 4), small ? 0.6 : 1.3, 0.34);
}
function stripTree(c, s, g, b) {
  const m = s._m, v = s._v, sm = g.small;
  if (m.rows.length < TREE_ROWS || m.dead) {
    const k = sm ? 0.4 : 0.85, y = b.y + b.h * 0.34, x = b.x + (sm ? 24 : 60);
    mouse(c, x, y + 24 * k, k, "L", { sleep: true }); const z = 17 * k; for (const d of [-1, 1]) line(c, SON, sm ? 2.2 : 4, x - z, y - z * d, x + z, y + z * d);
    txt(c, "bị cú bắt, không để lại con", x + (sm ? 26 : 62), y, { size: sm ? 11 : 16, weight: 600, maxW: b.w - (sm ? 54 : 126) });
    const y2 = b.y + b.h * 0.8; mouse(c, x, y2 + 14 * k, k, "D", {}); line(c, INK, sm ? 1.5 : 2.6, x + 46 * k, y2 - 8 * k, x + 72 * k, y2 - 20 * k); line(c, INK, sm ? 1.5 : 2.6, x + 46 * k, y2 - 8 * k, x + 72 * k, y2 + 6 * k);
    txt(c, "sống sót, sinh 2 con", x + (sm ? 34 : 74), y2 - 6 * k, { size: sm ? 11 : 16, weight: 600, maxW: b.w - (sm ? 62 : 138) });
    return;
  }
  const q = m.look && m.rows[+m.look[0]][+m.look[1]], w = Math.min((b.w - (sm ? 5 : 14)) / 2, b.h * 1.5), lab = sm ? 12 : 22;
  [["Mới sinh", 0.6], ["Cuối đời", 1]].forEach(([l, size], i) => {
    const x = b.x + i * (w + (sm ? 5 : 14)), h = b.h - lab, k = Math.min(w / 142, h / 66);
    c.fillStyle = CREAM; c.fillRect(x, b.y, w, h); c.strokeStyle = INK; c.lineWidth = sm ? 1.4 : 2.6; c.strokeRect(x, b.y, w, h);
    if (q) mouse(c, x + w * 0.54, b.y + h * 0.5 + 26 * k * size, k * size * lerp(0.7, 1, spring(v.look)), q.c, { t: v.t, old: i === 1, id: 5 }); else txt(c, "?", x + w / 2, b.y + h / 2, { size: h * 0.5, weight: 800, color: "rgba(43,33,28,.3)", align: "center" });
    txt(c, l, x + w / 2, b.y + b.h - lab * 0.42, { size: sm ? 10 : 15, weight: 700, color: SOFT, align: "center", maxW: w });
  });
}
function coalStick(c, x, y, k, rot = 0) {
  at(c, x, y, k, () => { c.fillStyle = "#26201d"; rr(c, -46, -12, 92, 24, 9); c.fill(); c.strokeStyle = INK; c.lineWidth = 2.4; c.stroke(); c.fillStyle = "#4a413c"; rr(c, -38, -8, 70, 6, 3); c.fill(); for (let i = 0; i < 7; i++) { c.fillStyle = "#5b514b"; oval(c, -34 + i * 11, 4 + (i % 2) * 3, 2.4); } }, rot);
}
function sceneCoal(c, s, g) {
  const { A, small } = g, m = s._m, v = s._v, o = lone(g), night = film(v, "night"), coal = m.stage ? film(v, "coal") : 0;
  still(c, "field", A.x, A.y, A.w, A.h, q => rock(q, A.w, A.h, small));
  if (s._drag?.id === "coal" && s._drag.over) { c.strokeStyle = HOE; c.lineWidth = 3; c.setLineDash([8, 6]); ring(c, o.x, o.y - 26 * o.k, 74 * o.k, 48 * o.k); c.setLineDash([]); }
  mouse(c, o.x, o.y, o.k, "L", { t: v.t, coal: ease(coal), sleep: night < 1 });
  if (m.stage === 1 && coal < 1) for (let i = 0; i < 14; i++) { c.globalAlpha = 1 - coal; c.fillStyle = "#1d1715"; oval(c, o.x + (rnd(i, 1) - 0.5) * 120 * o.k, o.y - 52 * o.k + coal * 60 * o.k * rnd(i, 2), 2.2 * o.k); c.globalAlpha = 1; }
  if (m.stage >= 2 && night >= 1) {
    const n = nestAt(g), open = m.stage === 3 ? film(v, "nest") : 0, lid = ease(span(open, 0, 0.4));
    at(c, n.x, n.y, n.k, () => {
      c.fillStyle = "#4a2f18"; oval(c, 0, -8, 58, 16); c.lineCap = "round";
      if (open > 0.25) for (let i = 0; i < 4; i++) mouse(c, -47 + i * 31, -10 + (i % 2) * 4, 0.3 * spring(span(open, 0.3 + i * 0.09, 0.75 + i * 0.08)), "L", { t: v.t, id: i, flip: i % 2 ? -1 : 1, lit: "" });
      for (let i = 0; i < 46; i++) line(c, ["#c79a4a", "#e0bb6c", "#9a7030"][i % 3], 3, -62 + rnd(i, 1) * 30 + i * 0.6, -2 + rnd(i, 2) * 14, -20 + rnd(i, 3) * 60 + (i % 5) * 4 - 20, 6 + rnd(i, 4) * 14, 30 + rnd(i, 5) * 32, -4 + rnd(i, 6) * 18);
      if (lid < 1) { c.globalAlpha = 1 - lid; at(c, 0, -14 - lid * 46, 1, () => { c.fillStyle = LEAF; c.strokeStyle = INK; c.lineWidth = 2.4; c.beginPath(); c.moveTo(-64, 6); c.quadraticCurveTo(-10, -44, 64, 0); c.quadraticCurveTo(0, 22, -64, 6); c.fill(); c.stroke(); line(c, "#2f5230", 2.4, -58, 5, 0, -12, 58, 0); }, lid * 0.4); c.globalAlpha = 1; }
    });
    if (m.stage === 2) tag(c, "4 chuột con", n.x, n.y - 58 * n.k, { size: small ? 11 : 16 }); else if (open >= 1) tag(c, "4 con đều lông sáng", n.x, n.y - 50 * n.k, { size: small ? 10.5 : 16, maxW: A.w * 0.4 });
  }
  if (night < 1) { c.fillStyle = `rgba(12,22,40,${0.62 * Math.sin(Math.PI * night)})`; c.fillRect(A.x, A.y, A.w, A.h); const x = A.x + A.w * lerp(-0.1, 1.12, ease(night)); owl(c, x, A.y + A.h * (0.22 + 0.1 * Math.sin(night * 9)), small ? 0.75 : 1.5, { open: 1, t: v.t, look: [0.4, 1] }); }
  else if (!small || m.stage < 2) frameText(c, g, ["Con này lông sáng", "Đã bôi than", "Trời đã sáng", "Mẹ dính than, con lông sáng"][film(v, "nest") < 1 ? 2 : m.stage]);
}
function stripCoal(c, s, g, b) {
  const m = s._m, sm = g.small, h = coalHome(g), d = s._drag?.id === "coal" ? s._drag : null, k = sm ? 0.62 : 1.25;
  if (m.stage === 0) {
    if (!d) coalStick(c, h.x, h.y + Math.sin(s._v.t * 3) * 2, k, -0.18);
    block(c, "Than tre: kéo lên lưng chuột", h.x + (sm ? 40 : 86), b.y, b.x + b.w - h.x - (sm ? 44 : 100), b.h, { size: sm ? 11.5 : 17, color: SOFT });
  } else block(c, m.stage === 3 && film(s._v, "nest") >= 1 ? "Gene quy định màu lông nằm trong tế bào, than không chạm tới được." : m.stage >= 2 && film(s._v, "night") >= 1 ? "Nó sống sót và đã sinh con. Than còn trên lưng mẹ, thế còn trong ổ?" : "Một đêm là đủ để biết cú có thấy nó không.", b.x + 4, b.y, b.w - 8, b.h, { size: sm ? 12 : 18, color: SOFT });
}

// ---------- job 3: sand over the lava, and a hundred young ----------
function sceneSand(c, s, g) {
  const { A, small } = g, m = s._m, v = s._v, H = halves(g), p = film(v, "gen"), sweep = v.film?.id === "sand" ? ease(film(v)) : m.sand ? 1 : v.sweep;
  H.forEach((b, side) => {
    c.save(); c.beginPath(); c.rect(b.x, b.y, b.w, b.h); c.clip();
    still(c, `half-l${side}`, b.x, b.y, b.w, b.h, q => rock(q, b.w, b.h, small));
    const edge = A.x + A.w * sweep;
    if (sweep > 0) { c.save(); c.beginPath(); c.moveTo(A.x, A.y); for (let i = 0; i <= 8; i++) c.lineTo(edge + (sweep < 1 ? Math.sin(i * 1.7 + v.t * 3) * 9 : 0), A.y + (A.h * i) / 8); c.lineTo(A.x, A.y + A.h); c.closePath(); c.clip(); still(c, `half-s${side}`, b.x, b.y, b.w, b.h, q => sand(q, b.w, b.h, small)); c.restore(); }
    const key = side ? "B" : "A", herd = m[key], before = p < 0.72 && v.prev?.[key], gone = side ? m.goneB : m.goneA, topY = small ? 24 : 46, fit = n => Math.min(b.w / n / 142, (b.h - topY) / (ROOM / n) / 72), cols = fit(2) > fit(4) ? 2 : 4, cw = b.w / cols, ch = (b.h - topY - 4) / (ROOM / cols), k = Math.min(fit(cols), 1.25);
    const place = i => ({ x: b.x + ((i % cols) + 0.5) * cw + (rnd(i, 95 + side) - 0.5) * Math.max(0, cw - 144 * k) * 0.7, y: b.y + topY + (Math.floor(i / cols) + 0.5) * ch + 26 * k, flip: rnd(i, side + 90) < 0.5 ? -1 : 1 });
    if (before) before.forEach((coat, i) => { // the night: some are carried off; the others stay and have two young each
      const o = place(i), out = gone.includes(i), q = out ? span(p, 0.06, 0.32) : 0, lit = outline(coat, o.x < edge ? "sand" : "lava"); if (q >= 1) return;
      c.save(); c.globalAlpha = out ? 1 - q : 1 - ease(span(p, 0.58, 0.72)); if (out) wings(c, o.x, o.y - 30 * k, k * 0.8, 0.4 * Math.sin(Math.PI * q));
      mouse(c, o.x, o.y - q * 70 * k, k * (1 - q * 0.6), coat, { t: v.t, id: i + side * 9, flip: o.flip, lit }); if (!out) young(c, o.x, o.y, k, coat, spring(span(p, 0.32, 0.52)), i, v.t, lit); c.restore();
    });
    if (p >= 0.58) herd.forEach((coat, i) => { const o = place(i), pop = p < 1 ? spring(span(p, 0.58 + i * 0.02, 0.84 + i * 0.02)) : 1; if (pop > 0.03) mouse(c, o.x, o.y, k * pop, coat, { t: v.t, id: i + side * 9, flip: o.flip, lit: outline(coat, o.x < edge ? "sand" : "lava") }); });
    if (!herd.length && p >= 0.4) txt(c, "không còn con nào", b.x + b.w / 2, b.y + b.h * 0.55, { size: small ? 13 : 20, weight: 700, color: "#6b4a1d", align: "center" });
    tag(c, p < 0.58 && before ? `Đàn ${key}: một đêm` : `Đàn ${key}: ${herd.length} con`, b.x + (small ? 5 : 12), b.y + (small ? 12 : 24), { size: small ? 11.5 : 17, align: "left" });
    c.restore();
  });
  c.fillStyle = PAPER[s.paper]; c.fillRect(H[0].x + H[0].w, A.y, H[1].x - H[0].x - H[0].w, A.h);
}
function dune(c, x, y, k) {
  at(c, x, y, k, () => { c.lineJoin = "round"; c.strokeStyle = INK; c.lineWidth = 2.6; c.fillStyle = "#e6c884"; c.beginPath(); c.moveTo(-62, 24); c.quadraticCurveTo(-34, 18, -12, -16); c.quadraticCurveTo(-6, -26, 6, -18); c.quadraticCurveTo(24, 14, 62, 24); c.closePath(); c.fill(); c.stroke(); line(c, "#b89250", 2.4, -12, -16, 8, 2, -4, 22); line(c, "#b89250", 2.2, 14, 4, 24, 14, 20, 22); c.strokeStyle = CHAM; c.lineWidth = 3; for (const [a, b, r] of [[34, -18, 9], [52, -4, 6]]) { c.beginPath(); for (let i = 0; i < 15; i++) c.lineTo(a + r * (1 - i / 18) * Math.cos(i * 0.45 + 2), b + r * (1 - i / 18) * Math.sin(i * 0.45 + 2)); c.stroke(); line(c, CHAM, 3, a - r - 16, b + r * 0.6, a - r * 0.3, b + r * 0.9); } });
}
function stripSand(c, s, g, b) {
  const m = s._m, sm = g.small, h = duneHome(g);
  if (!m.sand) { if (!s._drag) dune(c, h.x - (sm ? 22 : 40), h.y + 2, sm ? 0.72 : 1.35); block(c, "Kéo đụn cát sang phải để phủ bãi đá", h.x + (sm ? 26 : 56), b.y, b.x + b.w - h.x - (sm ? 28 : 64), b.h, { size: sm ? 11.5 : 17, color: SOFT }); return; }
  const w = (b.w - (sm ? 8 : 24)) / 2, lab = sm ? 24 : 58;
  [["Đàn A", m.hist.map(q => [q[0], q[1]])], ["Đàn B", m.hist.map(q => [0, q[2]])]].forEach(([l, q], i) => {
    const x = b.x + i * (w + (sm ? 8 : 24)); block(c, l, x, b.y, lab, b.h, { size: sm ? 10.5 : 16, weight: 800 });
    columns(c, { x: x + lab, y: b.y, w: w - lab, h: b.h }, q, ROOM, { slots: SAND_GENS + 1, small: sm, grow: film(s._v, "gen"), top: (a, d) => `${a + d}`, bottom: k => (sm ? `${k + 1}` : `lứa ${k + 1}`) });
  });
}
function sceneNests(c, s, g) {
  const { small } = g, m = s._m, v = s._v;
  halves(g).forEach((b, side) => {
    const key = side ? "lava" : "sand", n = m[key].length, got = m[key].at(-1) ?? [], p = film(v, side ? "nL" : "nS"), can = s.guess && !s.judged && actions(s).some(a => a.id === (side ? "nL" : "nS")), hot = can && s._hover && inside(s._hover, b);
    still(c, `nest-${key}`, b.x, b.y, b.w, b.h, q => GROUND[key](q, b.w, b.h, small));
    const top = small ? 26 : 44, foot = small ? 20 : 38, pad = small ? 7 : 22, box = { x: b.x + pad, y: b.y + top, w: b.w - 2 * pad, h: b.h - top - foot };
    c.fillStyle = "#c99b4c"; rr(c, box.x - 4, box.y - 3, box.w + 8, box.h + 6, 14); c.fill(); c.strokeStyle = hot ? SON : INK; c.lineWidth = (small ? 2 : 3) + (hot ? 1 : 0); c.stroke();
    c.save(); rr(c, box.x, box.y, box.w, box.h, 10); c.clip(); still(c, "straw", box.x, box.y, box.w, box.h, q => { q.fillStyle = "#e4c27a"; q.fillRect(0, 0, box.w, box.h); for (let i = 0; i < 160; i++) line(q, ["rgba(170,120,50,.35)", "rgba(255,238,190,.6)"][i % 2], small ? 1.4 : 2.4, rnd(i, 1) * box.w, rnd(i, 2) * box.h, rnd(i, 1) * box.w + (rnd(i, 3) - 0.5) * 60, rnd(i, 2) * box.h + (rnd(i, 4) - 0.5) * 26); });
    if (n) { const cw = box.w / 10, ch = box.h / 10, k = Math.min(cw / 30, ch / 17); for (let i = 0; i < LITTER; i++) { const q = spring(span(p, (i / LITTER) * 0.5, 0.35 + (i / LITTER) * 0.6)); if (q < 0.05) continue; const x = box.x + ((i % 10) + 0.56) * cw, y = box.y + (Math.floor(i / 10) + 0.5) * ch + 5 * k; if (got.includes(i)) { c.fillStyle = "rgba(185,58,34,.85)"; oval(c, x - k, y - 4 * k, 15 * k * q, 11.5 * k * q); mini(c, x, y, k * 1.02 * q, "L"); } else mini(c, x, y, k * q, "D"); } }
    else txt(c, s.guess ? "chạm để mở ổ" : "100 chuột con", box.x + box.w / 2, box.y + box.h / 2, { size: small ? 13 : 21, weight: 800, color: "#6b4a1d", align: "center" });
    c.restore();
    tag(c, side ? "Trên đá đen" : "Trên cát", b.x + b.w / 2, b.y + top / 2, { size: small ? 11.5 : 17 });
    if (n) tag(c, `${m[key].reduce((a, q) => a + q.length, 0)} con sáng trong ${n * LITTER}`, b.x + b.w / 2, b.y + b.h - foot / 2 + (small ? 1 : 2), { size: small ? 11 : 16, fill: "#fbe3b2", maxW: b.w - 10 });
  });
}
function stripNests(c, s, g, b) {
  const m = s._m, sm = g.small, left = Math.max(0, 3 - Math.min(m.sand.length, m.lava.length));
  if (s.judged) return block(c, "Con sáng sinh ra ở đâu cũng do may rủi. Sau đó, trên cát nó dễ sống sót; trên đá đen nó dễ bị bắt.", b.x + 4, b.y, b.w - 8, b.h, { size: sm ? 12 : 18, color: SOFT });
  const w = (b.w - (sm ? 6 : 20)) / 2;
  [["Trên cát", m.sand], ["Trên đá đen", m.lava]].forEach(([l, q], i) => {
    const x = b.x + i * (w + (sm ? 6 : 20)); txt(c, l, x, b.y + (sm ? 9 : 18), { size: sm ? 11 : 16, weight: 800 });
    if (!q.length) txt(c, `mở ít nhất ${left} lần`, x, b.y + b.h * 0.55, { size: sm ? 11 : 16, weight: 600, color: SOFT, maxW: w });
    q.forEach((z, j) => { const cw = Math.min(sm ? 38 : 78, w / Math.max(4, q.length)), X = x + j * cw, h = b.h - (sm ? 24 : 44), Y = b.y + (sm ? 20 : 36); c.fillStyle = CREAM; rr(c, X, Y, cw - 4, h, 5); c.fill(); c.strokeStyle = INK; c.lineWidth = sm ? 1.2 : 2; c.stroke(); txt(c, String(z.length), X + (cw - 4) / 2, Y + h * 0.42, { size: Math.min(h * 0.5, cw * 0.44), weight: 800, align: "center" }); txt(c, "/100", X + (cw - 4) / 2, Y + h * 0.8, { size: sm ? 9 : 13, weight: 600, color: SOFT, align: "center", maxW: cw - 5 }); });
  });
}

// ---------- job 4: plates, a throat, a drug ----------
function plate(c, o, drug, small) {
  c.fillStyle = "rgba(43,33,28,.25)"; oval(c, o.x + 3, o.y + 5, o.r * 1.04); c.fillStyle = CREAM; oval(c, o.x, o.y, o.r * 1.04); c.strokeStyle = INK; c.lineWidth = small ? 2 : 3.4; ring(c, o.x, o.y, o.r * 1.04);
  c.fillStyle = drug ? "#bcd3d6" : "#f0d59a"; oval(c, o.x, o.y, o.r * 0.95); c.lineWidth = small ? 1 : 1.8; ring(c, o.x, o.y, o.r * 0.95);
  if (drug) { c.save(); c.beginPath(); c.arc(o.x, o.y, o.r * 0.93, 0, TAU); c.clip(); c.strokeStyle = "rgba(44,83,100,.28)"; c.lineWidth = small ? 1 : 1.6; for (let i = -10; i < 11; i++) { c.beginPath(); c.moveTo(o.x + i * o.r * 0.2 - o.r, o.y + o.r); c.lineTo(o.x + i * o.r * 0.2 + o.r, o.y - o.r); c.stroke(); } c.restore(); }
}
/** One colony. All look alike on purpose: nobody can see which one is resistant. */
function colony(c, o, i, a, dead = 0) {
  const [x, y, z] = COLONY[i], r = o.r * 0.105 * z * a; if (r < 0.3) return;
  c.save(); c.globalAlpha = 1 - dead; c.fillStyle = SON; c.beginPath(); for (let k = 0; k < 30; k++) { const q = (k * TAU) / 30, w = r * (1 + 0.1 * Math.sin(q * 5 + i) + 0.05 * Math.sin(q * 3 + i * 2)); c.lineTo(o.x + x * o.r + w * Math.cos(q), o.y + y * o.r + w * Math.sin(q)); } c.closePath(); c.fill();
  c.strokeStyle = INK; c.lineWidth = Math.max(1, r * 0.16); c.stroke(); c.strokeStyle = "rgba(255,226,190,.8)"; c.lineWidth = Math.max(0.8, r * 0.13); c.beginPath(); c.arc(o.x + x * o.r, o.y + y * o.r, r * 0.5, 0, TAU); c.stroke(); c.restore();
}
function stampTool(c, x, y, r, dots) {
  c.save(); c.globalAlpha = 0.93; c.fillStyle = "#7a4c28"; oval(c, x, y, r); c.strokeStyle = INK; c.lineWidth = Math.max(2, r * 0.05); ring(c, x, y, r); c.strokeStyle = "rgba(43,22,10,.4)"; c.lineWidth = 1.4; for (let i = 1; i < 5; i++) ring(c, x - r * 0.05, y, (r * i) / 5.6, (r * i) / 5);
  if (dots) for (const [a, b, z] of COLONY) { c.fillStyle = "rgba(185,58,34,.8)"; oval(c, x + a * r, y + b * r, r * 0.07 * z); }
  c.fillStyle = "#a06c3d"; rr(c, x - r * 0.2, y - r * 0.52, r * 0.4, r * 0.62, r * 0.16); c.fill(); c.strokeStyle = INK; c.lineWidth = Math.max(2, r * 0.05); c.stroke(); c.restore();
}
function scenePlates(c, s, g) {
  const { A, small } = g, m = s._m, v = s._v, D = dish(g), n = m.plates.filter(Boolean).length, d = s._drag?.id === "stamp" ? s._drag : null;
  still(c, "bench", A.x, A.y, A.w, A.h, q => { q.fillStyle = shade(q, 0, A.h, "#c89a5e", "#b2824a"); q.fillRect(0, 0, A.w, A.h); for (let i = 0; i < 26; i++) line(q, i % 2 ? "rgba(98,58,24,.22)" : "rgba(255,230,180,.2)", small ? 1.4 : 2.6, 0, rnd(i, 1) * A.h, A.w / 2, rnd(i, 1) * A.h + (rnd(i, 2) - 0.5) * 40, A.w, rnd(i, 1) * A.h + (rnd(i, 3) - 0.5) * 12); });
  D.forEach((o, k) => {
    plate(c, o, k > 0, small);
    if (k && s.guess && !m.plates[k - 1] && !s.judged) { c.strokeStyle = SON; c.lineWidth = small ? 1.8 : 3; c.setLineDash([7, 6]); ring(c, o.x, o.y, o.r * (0.86 + 0.02 * Math.sin(v.t * 4))); c.setLineDash([]); }
    const own = v.film?.id === `s${k}` ? film(v) : 1;
    if (!k) COLONY.forEach((q, i) => { const last = m.tested.at(-1) === i, z = last ? film(v, `p${i}`) : 1, dead = m.tested.includes(i) && !m.tough.includes(i) ? ease(span(z, 0.45, 0.9)) : 0; colony(c, o, i, 1 - dead * 0.35, dead * 0.75);
      if (m.tested.includes(i)) { const X = o.x + q[0] * o.r, Y = o.y + q[1] * o.r, R = o.r * 0.17; if (z < 0.5) { c.fillStyle = CHAM; const y = Y - R * 3 * (1 - span(z, 0, 0.4)); c.beginPath(); c.moveTo(X, y - R * 1.1); c.quadraticCurveTo(X + R * 0.8, y, X, y + R * 0.3); c.quadraticCurveTo(X - R * 0.8, y, X, y - R * 1.1); c.fill(); } else { c.strokeStyle = m.tough.includes(i) ? "#2f6b3a" : CHAM; c.lineWidth = small ? 2 : 3.4; ring(c, X, Y, R); if (dead) line(c, CHAM, small ? 2 : 3.4, X - R * 0.6, Y - R * 0.6, X + R * 0.6, Y + R * 0.6); } } });
    else if (m.plates[k - 1]) COLONY.forEach((q, i) => { const ok = m.tough.includes(i), dead = ok ? 0 : span(own, 0.55, 0.85 + rnd(i) * 0.1); if (own > 0.3) colony(c, o, i, ok ? 0.8 + 0.35 * ease(span(own, 0.6, 1)) : 0.8, dead); });
    if (k && own < 0.4) { const q = own / 0.4; c.save(); c.globalAlpha = q < 0.7 ? 1 : 1 - (q - 0.7) / 0.3; stampTool(c, o.x, o.y - (1 - ease(span(q, 0, 0.5))) * 30, o.r * 0.95); c.restore(); }
    const label = k ? `Có thuốc ${k}` : "Đĩa gốc, không thuốc"; tag(c, label, clamp(o.x, A.x + (small ? 62 : 100), A.x + A.w - (small ? 36 : 60)), A.y + (small ? 11 : 24), { size: small ? 10 : 16, fill: k ? "#d9e6e6" : CREAM, maxW: k ? o.r * 2 + 14 : 220 });
  });
  if (n === 2 && s.guess) for (const i of m.tough) if (film(v) >= 1) for (const k of [1, 2]) { c.strokeStyle = HOE; c.lineWidth = small ? 1.6 : 3; ring(c, D[k].x + COLONY[i][0] * D[k].r, D[k].y + COLONY[i][1] * D[k].r, D[k].r * 0.16); }
  if (s.guess && n < 2 && !d && film(v) >= 1) { stampTool(c, D[0].x, D[0].y + Math.sin(v.t * 2.6) * 2, D[0].r * 0.42); const x = D[0].x + D[0].r * 0.5, q = (v.t * 0.6) % 1; line(c, SON, small ? 2 : 4, x + q * 14, D[0].y, x + 10 + q * 14, D[0].y); line(c, SON, small ? 2 : 4, x + 5 + q * 14, D[0].y - 6, x + 11 + q * 14, D[0].y, x + 5 + q * 14, D[0].y + 6, x + 5 + q * 14, D[0].y + 6.1); }
}
function stripPlates(c, s, g, b) {
  const m = s._m, sm = g.small, n = m.plates.filter(Boolean).length;
  const t = s.judged ? "Vi khuẩn không đổi vì gặp thuốc. Thuốc chỉ quyết định cụm nào còn lại." : !n ? "Con dấu nhấc một ít vi khuẩn của cả 20 cụm, in lại đúng vị trí." : n === 1 ? "Kẻ sọc: đĩa có kháng sinh. Cụm nhạy với thuốc chết, cụm kháng thuốc mọc tiếp." : "Vòng vàng: những chỗ vẫn mọc trên đĩa có thuốc. Chạm một cụm trên đĩa gốc để nhỏ thuốc thử.";
  block(c, t, b.x + 4, b.y, b.w - 8, b.h, { size: sm ? 12 : 18, color: SOFT });
}
/** A bacterium: the easy one smooth and green, the hardy one with a thick bristly coat. */
function germ(c, x, y, k, hard, rot, t, a = 1) {
  if (a < 0.03) return;
  c.save(); c.globalAlpha *= Math.min(1, a); at(c, x, y, k * (0.6 + 0.4 * a), () => {
    c.lineCap = "round"; line(c, INK, 1.6, -15, 0, -22, 4 * Math.sin(t * 5 + x), -30, -4 * Math.sin(t * 5 + x));
    if (hard) { c.strokeStyle = INK; c.lineWidth = 2.6; for (let i = -2; i < 3; i++) for (const d of [-1, 1]) { c.beginPath(); c.moveTo(i * 5.4, d * 8); c.lineTo(i * 6.4, d * 14); c.stroke(); } }
    c.fillStyle = hard ? SON : "#8fb35c"; c.strokeStyle = INK; c.lineWidth = hard ? 3.6 : 2; rr(c, -16, -8, 32, 16, 8); c.fill(); c.stroke();
    c.strokeStyle = hard ? "#ffd9b0" : "#3e5c26"; c.lineWidth = 1.8; c.beginPath(); for (let i = 0; i < 9; i++) c.lineTo(-9 + i * 2.3, i % 2 ? -2.4 : 2.4); c.stroke();
  }, rot + 0.12 * Math.sin(t * 1.3 + y)); c.restore();
}
function virus(c, x, y, k, t) {
  at(c, x, y, k, () => { c.strokeStyle = INK; c.lineWidth = 2; for (let i = 0; i < 8; i++) { const a = (i * TAU) / 8; line(c, INK, 2, 7 * Math.cos(a), 7 * Math.sin(a), 12 * Math.cos(a), 12 * Math.sin(a)); c.fillStyle = HOE; oval(c, 13 * Math.cos(a), 13 * Math.sin(a), 2.6); } c.fillStyle = "#6a5aa0"; oval(c, 0, 0, 8.4); ring(c, 0, 0, 8.4); c.fillStyle = "#d9d0f0"; oval(c, -2, -2, 2.6); }, t * 0.3 + x);
}
function face(c, x, y, k, sick, t) {
  at(c, x, y, k, () => {
    c.lineJoin = c.lineCap = "round"; c.strokeStyle = INK; c.lineWidth = 3;
    c.fillStyle = CHAM; c.beginPath(); c.moveTo(-54, 92); c.quadraticCurveTo(-50, 56, -14, 52); c.lineTo(14, 52); c.quadraticCurveTo(50, 56, 54, 92); c.closePath(); c.fill(); c.stroke();
    c.fillStyle = "#f0c799"; rr(c, -13, 26, 26, 34, 8); c.fill(); c.stroke();
    c.fillStyle = INK; oval(c, 0, -8, 39, 40); c.fillStyle = "#f3cfa3"; c.beginPath(); c.ellipse(0, 4, 33, 35, 0, 0, TAU); c.fill(); c.stroke();
    c.fillStyle = INK; c.beginPath(); c.moveTo(-34, 0); c.quadraticCurveTo(-30, -36, 0, -34); c.quadraticCurveTo(30, -36, 34, 0); c.quadraticCurveTo(20, -20, 6, -20); c.quadraticCurveTo(-14, -18, -34, 0); c.fill();
    c.fillStyle = `rgba(200,60,40,${sick ? 0.5 : 0.24})`; oval(c, -18, 14, 7, 5); oval(c, 18, 14, 7, 5);
    if (sick) { line(c, INK, 3, -17, 3, -8, 5); line(c, INK, 3, 17, 3, 8, 5); line(c, INK, 3, -8, 25, 0, 20, 8, 25); c.save(); c.translate(24, 20); c.rotate(-0.5); c.fillStyle = CREAM; rr(c, -22, -3, 34, 6, 3); c.fill(); c.stroke(); c.fillStyle = SON; c.fillRect(-4, -1.4, 14, 2.8); c.restore(); }
    else { const q = (t * 0.27) % 1 > 0.965; for (const d of [-12, 12]) { c.fillStyle = INK; oval(c, d, 4, 3.4, q ? 0.6 : 4); } c.beginPath(); c.arc(0, 14, 10, 0.3, Math.PI - 0.3); c.stroke(); }
    c.fillStyle = "rgba(185,58,34,.55)"; oval(c, 0, 44, 8, 6);
  });
}
function sceneThroat(c, s, g) {
  const { A, small } = g, m = s._m, v = s._v, L = lens(g), cold = g.key === "4.2", p = film(v);
  still(c, "room", A.x, A.y, A.w, A.h, q => { q.fillStyle = shade(q, 0, A.h, "#dfe5d4", "#c7d2bd"); q.fillRect(0, 0, A.w, A.h); q.fillStyle = "rgba(77,124,74,.16)"; for (let i = 0; i < 60; i++) { const X = ((i % 12) + (Math.floor(i / 12) % 2) * 0.5) * (A.w / 11.5), Y = (Math.floor(i / 12) + 0.4) * (A.h / 5), z = small ? 5 : 11; for (let j = 0; j < 4; j++) oval(q, X + Math.cos(j * 1.57) * z * 0.6, Y + Math.sin(j * 1.57) * z * 0.6, z * 0.55, z * 0.3, j * 1.57); } });
  // which day the film is showing
  const run = v.film && (v.film.id === "stop" || v.film.id === "full"), days = run ? COURSE - WELL : 1, f = p * days, step = Math.min(days, Math.floor(f)), q = p >= 1 ? 1 : f - step;
  const tr = m.trail ?? [], idx = run ? WELL + step + 1 : tr.length - 1;
  const now = p >= 1 ? m.now : cold ? m.now : tr[Math.min(idx, tr.length - 1)] ?? m.now, was = p >= 1 || !v.film ? now : cold ? v.prev?.now ?? now : tr[Math.max(0, Math.min(idx, tr.length - 1) - 1)] ?? now;
  const day = run ? Math.min(COURSE, WELL + (p >= 1 ? days : step + 1)) : m.day, drug = v.film && v.film.id !== "stop" && p < 1 && /^(day|pill|full)$/.test(v.film.id), sick = cold || (now[0] + now[1]) > 7, X = A.x + A.w * (small ? 0.155 : 0.17), fk = Math.min(A.h / 190, A.w / 560) * (small ? 1.05 : 1);
  c.fillStyle = "rgba(253,244,221,.55)"; c.beginPath(); c.moveTo(X, A.y + A.h * 0.5 + 40 * fk); c.lineTo(L.x - L.r * 0.7, L.y - L.r * 0.7); c.lineTo(L.x - L.r * 0.7, L.y + L.r * 0.7); c.closePath(); c.fill();
  face(c, X, A.y + A.h * 0.5, fk, sick, v.t);
  c.fillStyle = "#f7dcc4"; oval(c, L.x, L.y, L.r); c.save(); c.beginPath(); c.arc(L.x, L.y, L.r, 0, TAU); c.clip();
  c.strokeStyle = "rgba(185,58,34,.18)"; c.lineWidth = small ? 3 : 7; for (let i = 0; i < 6; i++) { c.beginPath(); for (let j = 0; j <= 10; j++) c.lineTo(L.x - L.r + (j * L.r) / 5, L.y - L.r + (i + 0.6) * (L.r / 3) + Math.sin(j + i * 2) * L.r * 0.05); c.stroke(); }
  if (drug) { c.fillStyle = `rgba(44,83,100,${0.32 * Math.sin(Math.PI * q)})`; c.fillRect(L.x - L.r, L.y - L.r, 2 * L.r, 2 * L.r); for (let i = 0; i < 24; i++) { c.fillStyle = `rgba(44,83,100,${0.8 * Math.sin(Math.PI * q)})`; const a = rnd(i, 1) * 2 - 1; oval(c, L.x + a * L.r, L.y - L.r + ((q * 1.4 + rnd(i, 2)) % 1) * 2 * L.r, small ? 2 : 4); } }
  const gk = L.r / (small ? 145 : 150);
  const life = (i, a, b) => (i < Math.min(a, b) ? 1 : i < b ? ease(span(q, 0.3, 0.9)) : i < a ? 1 - ease(span(q, 0.35, 0.85)) : 0);
  for (let i = 0; i < THROAT; i++) for (const hard of [0, 1]) { const a = life(i, was[hard], now[hard]), z = GERM[GERM_ORDER[hard ? THROAT - 1 - i : i]]; if (a) germ(c, L.x + z[0] * L.r + Math.sin(v.t * 0.7 + i) * L.r * 0.012, L.y + z[1] * L.r, gk, hard, z[2], v.t, a); }
  if (cold) for (let i = 0; i < m.virus; i++) { const a = i * 2.399963 + 0.9, r = 0.9 * Math.sqrt((i + 0.7) / m.virus) * L.r; virus(c, L.x + r * Math.cos(a), L.y + r * Math.sin(a), gk * 0.95, v.t); }
  if (day > WELL && !cold) at(c, L.x + Math.sin(v.t * 0.6) * L.r * 0.5, L.y + Math.cos(v.t * 0.45) * L.r * 0.5, gk * 1.5, () => { c.fillStyle = "rgba(253,250,240,.92)"; c.strokeStyle = INK; c.lineWidth = 2; c.beginPath(); for (let i = 0; i < 12; i++) { const a = (i * TAU) / 12; c.lineTo((17 + 2.5 * Math.sin(v.t * 3 + i * 2)) * Math.cos(a), (17 + 2.5 * Math.sin(v.t * 3 + i * 2)) * Math.sin(a)); } c.closePath(); c.fill(); c.stroke(); c.fillStyle = "#a99ad0"; oval(c, -4, 0, 6); oval(c, 4, 3, 6); });
  c.restore(); c.strokeStyle = INK; c.lineWidth = small ? 4 : 8; ring(c, L.x, L.y, L.r); c.strokeStyle = HOE; c.lineWidth = small ? 1.4 : 3; ring(c, L.x, L.y, L.r);
  const rx = L.x + L.r + (small ? 6 : 18), rw = A.x + A.w - rx - (small ? 2 : 10), key = (y, draw, n, l) => { draw(rx + (small ? 9 : 26), y); txt(c, String(n), rx + (small ? 20 : 54), y - (small ? 0 : 8), { size: small ? 13 : 24, weight: 800 }); if (!small) txt(c, l, rx + 54, y + 13, { size: 13.5, weight: 600, color: SOFT, maxW: rw - 54 }); };
  const kk = small ? 0.5 : 1.15, hh = A.h * (cold ? 0.25 : 0.3); // the count is always the count of what is drawn
  key(L.y - hh * 0.7, (x, y) => germ(c, x, y, kk, 0, 0, 0), now[0], "dễ diệt"); key(L.y + (cold ? 0 : hh * 0.7), (x, y) => germ(c, x, y, kk, 1, 0, 0), now[1], "khó diệt"); if (cold) key(L.y + hh * 0.7, (x, y) => virus(c, x, y, kk, 0), m.virus, "virus");
  tag(c, `Ngày ${day}`, A.x + (small ? 5 : 14), A.y + (small ? 12 : 24), { size: small ? 11 : 17, align: "left" });
}
function stripThroat(c, s, g, b) {
  const m = s._m, sm = g.small;
  if (g.key === "4.2") return block(c, s.judged ? "Dùng kháng sinh khi không cần: virus không mất, mà loại vi khuẩn khó diệt lại có thêm chỗ." : "Kháng sinh nhắm vào bộ phận của tế bào vi khuẩn. Virus không có cấu tạo tế bào.", b.x + 4, b.y, b.w - 8, b.h, { size: sm ? 12 : 18, color: SOFT });
  const both = m.paths.stop && m.paths.full, list = both ? [["Ngừng", m.paths.stop], ["Đủ đơn", m.paths.full]] : [["", m.trail]], w = (b.w - (both ? (sm ? 6 : 20) : 0)) / list.length;
  const v = s._v, run = v.film && (v.film.id === "stop" || v.film.id === "full"), seen = run ? WELL + 1 + Math.min(COURSE - WELL, Math.floor(film(v) * (COURSE - WELL)) + 1) : 99;
  list.forEach(([l, tr], i) => { const lab = l ? (sm ? 0 : 66) : 0, x = b.x + i * (w + (sm ? 6 : 20)); if (l && !sm) block(c, l, x, b.y, lab, b.h, { size: 16, weight: 800 });
    const cut = run && tr === m.paths[v.film.id] ? tr.slice(0, seen) : tr; columns(c, { x: x + lab, y: b.y, w: w - lab, h: b.h }, cut, THROAT, { kind: "germ", slots: COURSE + 1, small: sm, top: (a, d) => `${a + d}`, bottom: k => (sm ? `${k}` : both ? `${k}` : `ngày ${k}`) });
    if (l && sm) txt(c, l, x + w * 0.5, b.y + b.h * 0.26, { size: 10, weight: 800, align: "center", halo: PAPER[s.paper] }); });
}

// ---------- job 5: cabbages ----------
const leafy = (c, r, w, fill, edge) => { c.fillStyle = fill; c.strokeStyle = edge; c.lineWidth = 2; c.beginPath(); c.moveTo(0, 0); c.bezierCurveTo(-w, -r * 0.3, -w * 1.05, -r * 0.85, -w * 0.3, -r); c.quadraticCurveTo(0, -r * 1.1, w * 0.3, -r); c.bezierCurveTo(w * 1.05, -r * 0.85, w, -r * 0.3, 0, 0); c.fill(); c.stroke(); c.lineWidth = 1.6; c.beginPath(); c.moveTo(0, -2); c.lineTo(0, -r * 0.82); for (const d of [-1, 1]) for (const q of [0.35, 0.58]) { c.moveTo(0, -r * q); c.lineTo(d * w * 0.5, -r * (q + 0.18)); } c.stroke(); };
/** A cabbage plant on the ground at (0, 0), about 100 high. v = [stem, bud, flower], each 0…10. */
function kale(c, x, y, k, [stem, bud, flower], { grow = 1, t = 0, id = 0 } = {}) {
  const sw = 4 + 2.5 * stem, br = 4 + 2.4 * bud, fr = 2.5 + 2.4 * flower;
  at(c, x, y, k * grow, () => {
    c.rotate(0.02 * Math.sin(t * 1.4 + id)); c.lineJoin = c.lineCap = "round";
    c.fillStyle = "rgba(43,33,28,.22)"; oval(c, 0, 1, 26 + sw * 0.4, 5);
    const sy = -7 - sw * 0.8, cy = sy - sw * 0.72 - 4; // middle of the swelling, crown
    line(c, "#4c6b35", 9, 0, 0, 0, cy); line(c, "#a9bf7a", 5.5, 0, 0, 0, cy);
    const L = 30 + (6 - Math.min(6, stem)) * 1.2, back = [-1.35, -0.8, -0.3, 0.3, 0.8, 1.35]; // the outer leaves
    for (const a of back) at(c, Math.sin(a) * sw * 0.5, cy + 3 - Math.cos(a) * 2, 1, () => leafy(c, L * (1 + bud * 0.03 + flower * 0.02), 13 + bud * 0.9 + flower * 0.4, Math.abs(a) > 1 ? "#4f7d49" : "#6b9a55", "#27452a"), a + 0.03 * Math.sin(t + id + a));
    c.strokeStyle = "#27452a"; c.lineWidth = 2.4; c.fillStyle = stem > 5 ? "#b7cf8b" : "#a9bf7a"; oval(c, 0, sy, sw, sw * 0.84); ring(c, 0, sy, sw, sw * 0.84);
    if (stem > 4) { c.lineWidth = 1.8; for (const d of [-0.5, 0, 0.5]) { c.beginPath(); c.moveTo(d * sw * 1.1 - 4, sy + d * d * 8 - 2); c.lineTo(d * sw * 1.1 + 4, sy + d * d * 8 - 2); c.stroke(); } c.fillStyle = "rgba(255,255,240,.35)"; oval(c, -sw * 0.35, sy - sw * 0.35, sw * 0.28, sw * 0.18, -0.5); }
    const by = cy - br * 0.62; c.lineWidth = 2.4; c.fillStyle = "#a8cc7a"; oval(c, 0, by, br, br * 0.94); ring(c, 0, by, br, br * 0.94); // the bud: leaves folded over each other
    if (bud > 2) { c.lineWidth = 1.7; c.beginPath(); c.arc(-br * 0.5, by - br * 0.1, br * 0.9, -0.7, 0.9); c.stroke(); c.beginPath(); c.arc(br * 0.6, by - br * 0.05, br * 0.85, 2.3, 3.9); c.stroke(); c.beginPath(); c.moveTo(0, by + br * 0.9); c.quadraticCurveTo(-br * 0.15, by, br * 0.05, by - br * 0.85); c.stroke(); }
    const fy = by - br * 0.72 - fr * 0.35; // the flower cluster: yellow and loose when small, a white head when big
    const big = clamp((flower - 3) / 4, 0, 1); c.fillStyle = INK; for (let i = 0; i < 9; i++) { const a = (i * TAU) / 9, z = i ? 0.62 : 0; oval(c, Math.cos(a) * fr * z, fy + Math.sin(a) * fr * z * 0.7, fr * 0.46 + 1.4); }
    for (let i = 8; i >= 0; i--) { const a = (i * TAU) / 9, z = i ? 0.62 : 0; c.fillStyle = big > 0.5 ? (i % 2 ? "#fbf2d2" : "#fffaf0") : HOE; oval(c, Math.cos(a) * fr * z, fy + Math.sin(a) * fr * z * 0.7, fr * 0.46); }
    if (flower > 6) { c.fillStyle = "#d9c88e"; for (let i = 0; i < 12; i++) oval(c, (rnd(i, 5) - 0.5) * fr * 1.5, fy + (rnd(i, 6) - 0.5) * fr, 1.3); }
  });
}
const IDEAL = [[9, 1, 1], [1, 9, 1], [1, 1, 9]];
function plot(c, g, wild) {
  const { A, small } = g;
  still(c, wild ? "wild" : "plot", A.x, A.y, A.w, A.h, q => {
    if (wild) { q.fillStyle = shade(q, 0, A.h, "#b9b36a", "#9a9a52"); q.fillRect(0, 0, A.w, A.h); for (let i = 0; i < 170; i++) { const x = rnd(i, 1) * A.w, y = rnd(i, 2) * A.h, z = (6 + rnd(i, 3) * 12) * (small ? 0.6 : 1.3); for (const d of [-0.4, 0, 0.4]) line(q, i % 3 ? "#7f8440" : "#d5cd84", small ? 1.2 : 2.2, x, y, x + d * z, y - z); } for (let i = 0; i < 14; i++) { q.fillStyle = "#8b8174"; oval(q, rnd(i, 7) * A.w, rnd(i, 8) * A.h, (5 + rnd(i, 9) * 9) * (small ? 0.6 : 1.3), (3 + rnd(i, 9) * 5) * (small ? 0.6 : 1.3)); } return; }
    q.fillStyle = shade(q, 0, A.h, "#8a5c39", "#734a2c"); q.fillRect(0, 0, A.w, A.h); // two raised beds of crumbly soil
    for (let i = 0; i < 260; i++) { q.fillStyle = i % 2 ? "rgba(48,27,14,.28)" : "rgba(206,152,100,.3)"; oval(q, rnd(i, 1) * A.w, rnd(i, 2) * A.h, (2 + rnd(i, 3) * 6) * (small ? 0.6 : 1.2), (1.4 + rnd(i, 3) * 3) * (small ? 0.6 : 1.2), rnd(i, 4) * 3); }
    for (const r of A.w / A.h > 3.2 ? [0] : [0, 1]) { const y = bedSpot(g, r * 4).y - A.y, z = small ? 11 : 24; q.beginPath(); q.moveTo(-5, y); for (let i = 0; i <= 24; i++) q.lineTo((i * A.w) / 24, y - z * 0.55 + Math.sin(i * 2.3 + r) * z * 0.16); q.lineTo(A.w + 5, y + z); for (let i = 24; i >= 0; i--) q.lineTo((i * A.w) / 24, y + z * 0.95 + Math.sin(i * 1.7 + r) * z * 0.14); q.closePath(); q.fillStyle = "#a87346"; q.fill(); q.strokeStyle = "rgba(43,24,12,.55)"; q.lineWidth = small ? 1.4 : 2.6; q.stroke(); for (let i = 0; i < 70; i++) { q.fillStyle = i % 2 ? "rgba(60,34,16,.35)" : "rgba(232,184,130,.5)"; oval(q, rnd(i, 5 + r) * A.w, y + (rnd(i, 7 + r) - 0.3) * z, (1.5 + rnd(i, 8) * 3) * (small ? 0.6 : 1.1)); } }
  });
}
function sceneMarket(c, s, g) { // three vegetables and, once it is known, where they come from
  const { A, small } = g, m = s._m, v = s._v, done = !!m.rivals, p = film(v, "show");
  still(c, "market", A.x, A.y, A.w, A.h, q => { q.fillStyle = "#e9d3a2"; q.fillRect(0, 0, A.w, A.h); const z = small ? 9 : 17; for (let j = 0; j * z < A.h; j++) for (let i = 0; i * z < A.w; i++) { q.fillStyle = (i + j) % 2 ? "rgba(185,58,34,.1)" : "rgba(138,90,51,.12)"; q.fillRect(i * z + 1, j * z + 1, z - 2, z - 2); } });
  const top = { x: A.x + A.w / 2, y: A.y + A.h * 0.36 }, k = Math.min(A.h / 235, A.w / 420), foot = A.y + A.h * (small ? 0.86 : 0.87), X = i => A.x + A.w * (0.18 + 0.32 * i);
  [0, 1, 2].forEach(i => { // each branch grows along its own curve
    const q = done ? span(p, 0.1 + i * 0.12, 0.6 + i * 0.12) : 1, x0 = top.x + (i - 1) * 30 * k, y0 = top.y + 2, x1 = X(i), y1 = foot - (i === 1 ? 84 : 82) * k, cx = lerp(x0, x1, 0.8), ax = lerp(x0, cx, q), bx = lerp(cx, x1, q), by = lerp(y0, y1, q);
    if (q <= 0) return;
    c.strokeStyle = SON; c.lineWidth = small ? 1.8 : 3.4; c.setLineDash(done ? [] : [7, 6]); c.beginPath(); c.moveTo(x0, y0); c.quadraticCurveTo(ax, y0, lerp(ax, bx, q), lerp(y0, by, q)); c.stroke(); c.setLineDash([]);
  });
  if (done) kale(c, top.x, top.y, k * 0.72, m.wild[0], { t: v.t }); else { c.fillStyle = CREAM; oval(c, top.x, top.y - 26 * k, 27 * k); c.strokeStyle = INK; c.lineWidth = small ? 2 : 3; ring(c, top.x, top.y - 26 * k, 27 * k); txt(c, "?", top.x, top.y - 25 * k, { size: 34 * k, weight: 800, color: SON, align: "center" }); }
  if (done) tag(c, "cải dại", top.x + 58 * k, top.y - 18 * k, { size: small ? 10.5 : 16, align: "left" });
  [0, 1, 2].forEach(i => {
    const beds = m.rivals?.[i], best = beds && beds.reduce((a, q) => (q.v[i] > a.v[i] ? q : a), beds[0]).v, q = done ? spring(span(p, 0.35 + i * 0.12, 0.75 + i * 0.12)) : 1;
    kale(c, X(i), foot, k * 0.95, best ?? IDEAL[i], { grow: Math.max(0.01, q), t: v.t, id: i });
    tag(c, ["su hào", "cải bắp", "súp lơ"][i], X(i), foot + (small ? 13 : 24), { size: small ? 11.5 : 17 });
  });
}
function sceneGarden(c, s, g) {
  const { small } = g, m = s._m, v = s._v, wild = g.key === "5.1", part = m.part, id = v.film?.id ?? "", sow = /^b\d/.test(id) || id === "seed", p = sow ? film(v) : 1, old = p < 0.4 && v.prev, beds = old ? v.prev.beds : m.beds;
  plot(c, g, wild);
  const kept = old && !wild ? id.slice(1) : s.pick;
  beds.forEach((q, i) => {
    const o = bedSpot(g, i), sel = kept.includes(String(i)), hot = s._hover && !s.judged && !m.dead && Math.abs(s._hover.x - o.x) < o.cw / 2 && s._hover.y < o.y + o.ch * 0.16 && s._hover.y > o.y - o.ch * 0.8;
    if (sel) { c.fillStyle = "rgba(234,178,58,.55)"; oval(c, o.x, o.y - 2, o.cw * 0.42, o.ch * 0.13); c.strokeStyle = SON; c.lineWidth = small ? 2 : 3.6; ring(c, o.x, o.y - 2, o.cw * 0.42, o.ch * 0.13); }
    if (q.out) { const eat = v.bunny?.eat === i ? span(v.bunny.t, 0.35, 0.7) : 1; if (eat < 1) kale(c, o.x, o.y, o.k * (1 - eat), q.v, { t: v.t, id: i }); else { line(c, "#5f7a3f", small ? 2 : 4, o.x - 3, o.y, o.x - 4, o.y - 7 * o.k); line(c, "#5f7a3f", small ? 2 : 4, o.x + 3, o.y, o.x + 5, o.y - 5 * o.k); } return; }
    const grow = old ? (sel || wild ? 1 : 1 - ease(span(p, 0.05, 0.3))) : p < 1 ? ease(span(p, 0.45 + rnd(i, 3) * 0.12, 0.85 + rnd(i, 3) * 0.15)) : 1;
    if (grow > 0.02) kale(c, o.x, o.y - (hot ? 3 : 0), o.k, q.v, { grow, t: v.t, id: i });
    if (part >= 0 && grow > 0.95 && !old) txt(c, `cỡ ${q.v[part]}`, o.x, o.y + (small ? 7 : 13), { size: small ? 10.5 : 15, weight: 800, color: "#fff6dd", halo: "rgba(50,26,12,.75)", align: "center" });
    if (sel && !old) tag(c, "làm giống", o.x, o.y - 74 * o.k, { size: small ? 9.5 : 13, fill: HOE });
  });
  if (wild) rabbit(c, (v.bunny ?? den(g)).x, (v.bunny ?? den(g)).y, small ? 0.62 : 1.25, v);
}
function rabbit(c, x, y, k, v) {
  const hop = v.bunny ? Math.abs(Math.sin(Math.min(1, v.bunny.t * 2.4) * Math.PI * 2)) * 12 : 0, chew = Math.sin(v.t * 9) * (v.bunny && v.bunny.t < 1.6 ? 1.4 : 0);
  at(c, x, y - hop * k, k, () => {
    c.lineJoin = "round"; c.strokeStyle = INK; c.lineWidth = 2.4; c.fillStyle = "#b58a62";
    for (const [a, r] of [[6, -0.2], [15, 0.16]]) { oval(c, a, -48, 5.4, 16, r); ring(c, a, -48, 5.4, 16, r); }
    c.fillStyle = CREAM; oval(c, -25, -13, 6.5); ring(c, -25, -13, 6.5); c.fillStyle = "#b58a62"; oval(c, -5, -15, 21, 15.5); ring(c, -5, -15, 21, 15.5); oval(c, 14, -28, 13, 11.5); ring(c, 14, -28, 13, 11.5);
    c.fillStyle = CREAM; oval(c, 21, -23 + chew * 0.4, 6, 5); c.fillStyle = INK; oval(c, 18, -31, 2.3); c.fillStyle = SON; oval(c, 26, -26, 2.2, 1.7); c.fillStyle = "#8e6846"; oval(c, 11, -2, 9, 4); ring(c, 11, -2, 9, 4); oval(c, -15, -2, 11, 4.4); ring(c, -15, -2, 11, 4.4);
  });
}
function stripGarden(c, s, g, b) {
  const m = s._m, sm = g.small, v = VILLAGES[Math.max(0, m.part)], wild = g.key === "5.1", lab = sm ? 11 : 17, H = b.h - 2 * lab, n = Math.max(wild ? 4 : 6, m.means.length), w = b.w / n, y0 = b.y + b.h - lab;
  if (m.rivals) return block(c, "Tổ tiên chung, ba bên chọn, ba kiểu hình. Trong tự nhiên cũng vậy: mỗi nơi sống một kiểu chọn lọc thì con cháu một loài khác nhau dần.", b.x + 4, b.y, b.w - 8, b.h, { size: sm ? 11.5 : 18, color: SOFT });
  if (!wild) { const y = y0 - (GOAL_SIZE / 10) * H; c.setLineDash([5, 4]); line(c, SON, sm ? 1.2 : 2, b.x, y, b.x + b.w, y); c.setLineDash([]); if (n - m.means.length > 1) txt(c, `cần ${vn(GOAL_SIZE)}`, b.x + b.w, y - (sm ? 6 : 10), { size: sm ? 9.5 : 13, weight: 700, color: SON, align: "right" }); }
  line(c, INK, sm ? 1.2 : 2, b.x, y0, b.x + b.w, y0);
  m.means.forEach((q, i) => { const a = i === m.means.length - 1 && s._v.film ? ease(film(s._v)) : 1, h = (q / 10) * H * a, bw = Math.min(w * 0.7, sm ? 28 : 56), x = b.x + w * (i + 0.5) - bw / 2; c.fillStyle = "#8fb35c"; c.fillRect(x, y0 - h, bw, h); c.strokeStyle = INK; c.lineWidth = sm ? 1.2 : 2; c.strokeRect(x, y0 - h, bw, h); if (a > 0.6) txt(c, vn(q), x + bw / 2, y0 - h - lab * 0.5, { size: sm ? 9.5 : 14, weight: 800, align: "center", maxW: w, halo: PAPER[s.paper] }); txt(c, w < (sm ? 28 : 50) ? `${i + 1}` : `vụ ${i + 1}`, x + bw / 2, y0 + lab * 0.55, { size: sm ? 9 : 13, color: SOFT, align: "center", maxW: w }); });
  if (n - m.means.length > 1) block(c, `cỡ ${v.part} trung bình`, b.x + w * m.means.length + 6, b.y + b.h * 0.42, w * (n - m.means.length) - 8, b.h * 0.4, { size: sm ? 10 : 15, color: SOFT });
}

// ---------- job 6: islands ----------
function sea(c, g) {
  const { A, small } = g;
  still(c, "sea", A.x, A.y, A.w, A.h, q => { q.fillStyle = shade(q, 0, A.h, "#4d7f8c", "#2f5d6e"); q.fillRect(0, 0, A.w, A.h); q.lineCap = "round"; const z = small ? 13 : 26; for (let j = 0; j * z * 0.7 < A.h + z; j++) for (let i = 0; i * z * 2 < A.w + z * 2; i++) { const x = i * z * 2 + (j % 2) * z, y = j * z * 0.7; q.strokeStyle = "rgba(233,240,226,.2)"; q.lineWidth = small ? 1 : 1.8; for (const r of [1, 0.66, 0.33]) { q.beginPath(); q.arc(x, y, z * r, Math.PI, TAU); q.stroke(); } } });
}
/** An island and its herd. The first `dark` places of a fresh shuffle are dark: every generation is a new set of mice. */
function isle(c, x, y, w, h, dark, n, age, id, pop) {
  c.fillStyle = "rgba(20,40,50,.4)"; oval(c, x, y + h * 0.05, w * 0.5, h * 0.5); c.fillStyle = "#d8bd80"; oval(c, x, y, w * 0.5, h * 0.48); c.strokeStyle = INK; c.lineWidth = w > 90 ? 2.4 : 1.3; ring(c, x, y, w * 0.5, h * 0.48); c.fillStyle = "#6e6058"; oval(c, x, y, w * 0.45, h * 0.42);
  const lay = n > 10 ? Array(10).fill(10) : w > h * 1.05 ? [3, 4, 3] : [2, 3, 3, 2], cols = Math.max(...lay), rows = lay.length, order = Array.from({ length: n }, (_, i) => i).sort((a, b) => rnd(a, age * 7 + id) - rnd(b, age * 7 + id)), rank = []; order.forEach((q, i) => (rank[q] = i));
  const cw = (w * (n > 10 ? 0.6 : 0.8)) / cols, ch = (h * (n > 10 ? 0.62 : 0.62)) / rows, k = Math.min(cw / 25, ch / 16);
  for (let i = 0, r = 0, q = 0; i < n; i++, q++) {
    if (q === lay[r]) { r++; q = 0; }
    const X = x + (q - (lay[r] - 1) / 2) * cw, Y = y + (r - (rows - 1) / 2) * ch, coat = rank[i] < dark ? "D" : "L";
    if (n > 10) { c.fillStyle = coat === "D" ? "#1f1917" : "#f0dcae"; if (coat === "D") oval(c, X, Y, cw * 0.4 * pop); else { const z = cw * 0.38 * pop; c.fillRect(X - z, Y - z, 2 * z, 2 * z); } } else mini(c, X, Y + 4 * k, k * pop, coat);
  }
}
const beat = f => (f >= 1 ? 1 : 0.4 + 0.6 * ease(Math.min(1, Math.abs((f % 1) - 0.5) * 2 + 0.2)));
function sceneDrift(c, s, g) {
  const { A, small } = g, m = s._m, v = s._v, p = film(v, "run"), end = m.isles[0].length - 1, f = p >= 1 ? end : end - 5 + p * 5, k = Math.floor(f + 0.001), w = A.w / m.isles.length;
  sea(c, g);
  m.isles.forEach((q, i) => {
    const x = A.x + w * (i + 0.5), y = A.y + A.h * (small ? 0.54 : 0.55) + (i % 2 ? 1 : -1) * A.h * 0.035, d = q[Math.min(end, k)];
    isle(c, x, y, w * 0.94, Math.min(A.h * 0.66, w * 1.35), d, ISLAND, k, i, p < 1 ? beat(p * 5) : 1);
    tag(c, small ? `${d} sẫm` : `Đảo ${i + 1}: ${d} sẫm`, x, A.y + (small ? 14 : 30), { size: small ? 11.5 : 17, maxW: w - 8 });
  });
  tag(c, k ? `Lứa ${k}` : "Lúc đầu", A.x + A.w / 2, A.y + A.h - (small ? 11 : 20), { size: small ? 11 : 16, fill: "#dfe8dc" });
}
const INKS = [INK, SON, CHAM, "#6b7d1f", "#a05a1c"], DASH = [[], [7, 3], [2, 3], [9, 3, 2, 3], [4, 4]];
function stripDrift(c, s, g, b) {
  const m = s._m, sm = g.small, v = s._v, p = film(v, "run"), end = m.isles[0].length - 1, f = p >= 1 ? end : end - 5 + p * 5, l = sm ? 26 : 66, r = sm ? 31 : 40, x0 = b.x + l, w = b.w - l - r, y0 = b.y + (sm ? 5 : 8), h = b.h - (sm ? 17 : 32), X = i => x0 + (w * i) / DRIFT_GENS, Y = q => y0 + h * (1 - q / ISLAND);
  for (const q of [0, 5, 10]) { line(c, "rgba(43,33,28,.3)", 1, x0, Y(q), x0 + w, Y(q)); txt(c, String(q), x0 - 5, Y(q), { size: sm ? 9.5 : 13, align: "right", color: SOFT }); }
  if (!sm) block(c, "số con sẫm", b.x, y0, 42, h, { size: 13, color: SOFT });
  for (const q of [0, 5, 10, 15]) txt(c, sm ? `${q}` : q ? `lứa ${q}` : "đầu", X(q), y0 + h + (sm ? 7 : 14), { size: sm ? 9 : 13, color: SOFT, align: "center" });
  m.isles.forEach((q, i) => { c.setLineDash(DASH[i]); c.strokeStyle = INKS[i]; c.lineWidth = sm ? 1.8 : 3; c.lineJoin = "round"; c.beginPath(); const o = (i - 2) * (sm ? 0.8 : 1.6); for (let j = 0; j <= Math.floor(f); j++) c.lineTo(X(j), Y(q[j]) + o); if (f % 1) { const j = Math.floor(f); c.lineTo(X(f), Y(lerp(q[j], q[j + 1], f - j)) + o); } c.stroke(); c.setLineDash([]); });
  if (p >= 1 && end) { // which island ends where; numbers that would touch are moved apart
    const used = {}, z = sm ? 9.5 : 13; m.isles.forEach((q, i) => (used[q[end]] ??= []).push(i + 1));
    const tags = Object.entries(used).map(([d, ids]) => [Y(+d), ids.join(", ")]).sort((a, q) => a[0] - q[0]);
    for (let n = 0; n < 12; n++) for (let i = 1; i < tags.length; i++) { const gap = z * 0.95 - (tags[i][0] - tags[i - 1][0]); if (gap > 0) { tags[i][0] += gap / 2; tags[i - 1][0] -= gap / 2; } }
    for (const [y, q] of tags) txt(c, q, X(end) + 4, y, { size: z, weight: 800, maxW: end === DRIFT_GENS ? r + 6 : 60, halo: PAPER[s.paper] });
  }
}
function sceneRegions(c, s, g) {
  const { A, small } = g, m = s._m, v = s._v, h = A.h / 3, lab = small ? 44 : 120, w = (A.w - lab - 6) / MAX_ISLES, adding = v.film?.id?.startsWith("x"), p = adding ? film(v) : 1;
  sea(c, g);
  m.isles.forEach((r, i) => {
    const y = A.y + h * (i + 0.5), [up, down] = tilt(r), won = s.judged && i === m.owl;
    if (i) line(c, "rgba(253,244,221,.35)", 1.5, A.x, A.y + h * i, A.x + A.w, A.y + h * i);
    if (won) { c.fillStyle = "rgba(234,178,58,.3)"; c.fillRect(A.x, A.y + h * i, A.w, h); }
    txt(c, small ? REGIONS[i] : `Vùng ${REGIONS[i]}`, A.x + (small ? 8 : 14), y - (r.length && p >= 1 ? (small ? 9 : 15) : 0), { size: small ? 17 : 24, weight: 800, color: CREAM, halo: "rgba(20,40,50,.6)" });
    if (r.length && p >= 1) { txt(c, small ? `${up} sẫm hơn` : `${up} đảo sẫm hơn`, A.x + (small ? 4 : 14), y + (small ? 8 : 12), { size: small ? 8.5 : 14, weight: 700, color: CREAM, maxW: lab - 6 }); txt(c, small ? `${down} sáng hơn` : `${down} đảo sáng hơn`, A.x + (small ? 4 : 14), y + (small ? 19 : 32), { size: small ? 8.5 : 14, weight: 700, color: CREAM, maxW: lab - 6 }); }
    if (won) owl(c, A.x + lab + w * 0.06, y - h * 0.24, small ? 0.36 : 0.62, { t: v.t });
    if (!s.judged && m.wrong.includes(i)) txt(c, "không có cú", A.x + (small ? 4 : 14), A.y + h * i + (small ? 6 : 14), { size: small ? 8.5 : 13, weight: 800, color: "#ffd9a0", maxW: lab - 4 });
    for (let j = 0; j < MAX_ISLES; j++) {
      const x = A.x + lab + w * (j + 0.5), q = r[j], ih = Math.min(h * (small ? 0.74 : 0.76), w * 0.98), iy = y - h * 0.08;
      if (!q) { c.strokeStyle = "rgba(253,244,221,.4)"; c.lineWidth = 1.4; c.setLineDash([4, 4]); ring(c, x, iy, w * 0.4, ih * 0.4); c.setLineDash([]); continue; }
      const last = j === r.length - 1 && p < 1, f = last ? p * (q[0].length - 1) : q[0].length - 1, k = Math.floor(f + 0.001);
      isle(c, x, iy, w * 0.92, ih, q[0][k], q[1], k, i * 7 + j, last ? beat(f) : 1);
      txt(c, `${q[0][k]}/${q[1]}`, x, A.y + h * (i + 1) - (small ? 6 : 13), { size: small ? 10 : 15, weight: 800, color: CREAM, halo: "rgba(20,40,50,.7)", align: "center" });
    }
  });
}
function stripRegions(c, s, g, b) { block(c, "Số dưới mỗi đảo: số con sẫm trên cả đàn sau 10 lứa. Một đảo có thể đổi do may rủi; nhiều đảo cùng đổi một hướng thì phải có nguyên nhân.", b.x + 4, b.y, b.w - 8, b.h, { size: g.small ? 11.5 : 17, color: SOFT }); }

// ---------- the frame of the print ----------
/** Picture carved into the six little wood blocks of the header, about 30 units wide. */
const CARVED = {
  1(c) { for (const d of [-7, 7]) { ring(c, d, -1, 6.4); oval(c, d, -1, 2.6); } c.beginPath(); c.moveTo(-2.5, 5); c.lineTo(2.5, 5); c.lineTo(0, 11); c.closePath(); c.fill(); c.beginPath(); c.moveTo(-14, -12); c.quadraticCurveTo(0, -4, 14, -12); c.stroke(); },
  2(c) { at(c, 0, 10, 0.28, () => { bodyPath(c); c.fill(); oval(c, 17, -45, 12); c.lineWidth = 6; c.beginPath(); c.moveTo(-40, -12); c.bezierCurveTo(-62, -2, -72, -20, -56, -32); c.stroke(); }); },
  3(c) { c.beginPath(); c.moveTo(-14, 11); c.quadraticCurveTo(-6, 9, -1, -7); c.quadraticCurveTo(8, 9, 14, 11); c.closePath(); c.fill(); for (const [x, y] of [[-9, -9], [8, -11], [12, -3]]) oval(c, x, y, 2); },
  4(c) { c.save(); c.rotate(-0.7); rr(c, -14, -6, 28, 12, 6); c.stroke(); rr(c, -14, -6, 14, 12, [6, 0, 0, 6]); c.fill(); c.restore(); },
  5(c) { c.beginPath(); c.arc(0, 3, 9, 0, TAU); c.stroke(); c.beginPath(); c.arc(-4, 3, 8, -0.8, 0.9); c.stroke(); for (const a of [-0.9, -0.3, 0.3, 0.9]) at(c, 0, 0, 1, () => { c.beginPath(); c.ellipse(0, -11, 2.6, 6, 0, 0, TAU); c.fill(); }, a); },
  6(c) { for (const [x, y, r] of [[-8, 7, 6.5], [8, 5, 7], [0, -7, 6]]) { c.beginPath(); c.ellipse(x, y, r, r * 0.6, 0, 0, TAU); c.fill(); } c.beginPath(); c.moveTo(-14, 13); c.quadraticCurveTo(-7, 10, 0, 13); c.quadraticCurveTo(7, 16, 14, 13); c.stroke(); },
};
function drawHead(c, s, g) {
  const sm = g.small, J = JOBS[s.job], x = sm ? 40 : 100, w = g.blocks[0].x - x - (sm ? 4 : 16);
  txt(c, sm ? `${s.job}. ${J.name}` : `Việc ${s.job}. ${J.name}`, x, sm ? 12 : 23, { size: sm ? 13 : 24, weight: 800, maxW: w });
  const t = `${J.grade} · bước ${s.step + 1}/${J.steps}${s.guess && !sm ? ` · em đoán: ${guessText(s)}` : ""}`; txt(c, t, x, sm ? 26 : 47, { size: sm ? 9.5 : 14, weight: 700, color: SON, maxW: w });
  for (const b of g.blocks) {
    const on = b.job === s.job, done = s.finished.includes(String(b.job)), hot = s._hover && inside(s._hover, b), k = b.w / 42, y = b.y - (hot && !on ? 2 : 0);
    c.fillStyle = "rgba(43,33,28,.3)"; rr(c, b.x + 2 * k, y + 3 * k, b.w, b.h, 6 * k); c.fill();
    c.fillStyle = done ? CREAM : on ? "#8a5a33" : "#a97c4e"; rr(c, b.x, y, b.w, b.h, 6 * k); c.fill(); c.strokeStyle = on ? SON : INK; c.lineWidth = on ? 3.4 * k + 0.6 : 2 * k; c.stroke();
    at(c, b.x + b.w / 2, y + b.h / 2, k * (sm ? 0.92 : 0.95), () => { c.fillStyle = c.strokeStyle = done ? INK : on ? CREAM : "#f0d6a8"; c.lineWidth = 2.4; c.lineCap = c.lineJoin = "round"; CARVED[b.job](c); });
    if (done) seal(c, b.x + b.w - 4 * k, y + b.h - 4 * k, sm ? 5.5 : 9);
  }
}
/** The red seal on a finished print: a square with a carved tick. */
function seal(c, x, y, r, rot = -0.08) { at(c, x, y, r / 10, () => { c.fillStyle = SON; rr(c, -10, -10, 20, 20, 3); c.fill(); c.strokeStyle = CREAM; c.lineWidth = 1.2; rr(c, -7.8, -7.8, 15.6, 15.6, 2); c.stroke(); line(c, CREAM, 2.6, -4.4, 0.4, -1.2, 3.8, 4.8, -3.8); }, rot); }
function drawBubble(c, s, g) {
  const b = g.bub, sm = g.small, m = spoken(s), col = { ask: SON, play: INK, warn: WARN, good: GOOD }[m.tone];
  c.fillStyle = "rgba(43,33,28,.22)"; rr(c, b.x + 3, b.y + 4, b.w, b.h, sm ? 7 : 12); c.fill();
  c.fillStyle = "#fffaf0"; c.strokeStyle = col; c.lineWidth = sm ? 1.8 : 3; c.lineJoin = "round";
  const y = b.y + b.h * 0.5; c.beginPath(); c.roundRect(b.x, b.y, b.w, b.h, sm ? 7 : 12); c.fill(); c.stroke();
  c.beginPath(); c.moveTo(b.x + 2, y - (sm ? 6 : 10)); c.lineTo(b.x - (sm ? 7 : 13), y + 1); c.lineTo(b.x + 2, y + (sm ? 6 : 10)); c.fill(); c.beginPath(); c.moveTo(b.x, y - (sm ? 6 : 10)); c.lineTo(b.x - (sm ? 7 : 13), y + 1); c.lineTo(b.x, y + (sm ? 6 : 10)); c.stroke();
  block(c, m.text, b.x + (sm ? 8 : 20), b.y + (sm ? 2 : 6), b.w - (sm ? 14 : 38), b.h - (sm ? 4 : 12), { size: sm ? 13 : 20, min: 9, weight: 600, color: m.tone === "good" ? "#234d2b" : INK, lh: sm ? 1.2 : 1.28 });
  rooster(c, sm ? 17 : 44, b.y + b.h * (sm ? 0.3 : 0.38), sm ? 0.52 : 1.12, m.tone, s._v.t);
}
function drawPill(c, s, g, p, i) {
  const sm = g.small, hot = s._hover && inside(s._hover, p) && !s._drag, y = p.y - (hot ? 2 : 0), choice = p.group === "guess" || p.group === "answer", red = p.primary && !choice;
  c.fillStyle = "rgba(43,33,28,.32)"; rr(c, p.x + 1, p.y + (sm ? 3 : 5), p.w, p.h, sm ? 7 : 11); c.fill();
  c.fillStyle = red ? SON : hot ? "#fff3cf" : "#fffaf0"; rr(c, p.x, y, p.w, p.h, sm ? 7 : 11); c.fill(); c.strokeStyle = INK; c.lineWidth = sm ? 1.6 : 2.6; c.stroke();
  if (red) { c.strokeStyle = "rgba(255,240,210,.6)"; c.lineWidth = 1.2; rr(c, p.x + 3, y + 3, p.w - 6, p.h - 6, sm ? 5 : 8); c.stroke(); }
  const badge = choice && p.h > 24 && p.w > 90 ? (sm ? 8 : 14) : 0, bx = p.x + (sm ? 13 : 28);
  if (badge) { c.fillStyle = SON; oval(c, bx, y + p.h / 2, badge); txt(c, "ABC"[i] ?? "", bx, y + p.h / 2 + 0.5, { size: badge * 1.25, weight: 800, color: CREAM, align: "center" }); }
  const x = badge ? bx + badge + (sm ? 4 : 10) : p.x + (sm ? 5 : 12);
  block(c, p.label, x, y, p.x + p.w - x - (sm ? 4 : 10), p.h, { size: sm ? 12 : 17, min: 8.5, weight: 700, color: red ? "#fff8e6" : INK, align: badge ? "left" : "center", lh: 1.16 });
}
const SCENES = { "1.0": [sceneHunt, stripHunt], "1.1": [sceneHunt, stripHunt], "2.0": [sceneTree, stripTree], "2.1": [sceneCoal, stripCoal], "3.0": [sceneSand, stripSand], "3.1": [sceneNests, stripNests], "4.0": [scenePlates, stripPlates], "4.1": [sceneThroat, stripThroat], "4.2": [sceneThroat, stripThroat], "5.0": [sceneGarden, stripGarden], "5.1": [sceneGarden, stripGarden], "6.0": [sceneDrift, stripDrift], "6.1": [sceneRegions, stripRegions] };

function paint(c, s, view) {
  const v = wake(s), g = (G = geo(view, s)), sm = g.small, { A } = g;
  still(c, `paper-${s.paper}`, 0, 0, g.w, g.h, q => {
    paper(q, g.w, g.h, PAPER[s.paper]);
    const y = g.head + (sm ? 0 : 1); q.strokeStyle = "rgba(43,33,28,.55)"; q.lineWidth = sm ? 1 : 1.6; q.beginPath(); q.moveTo(sm ? 38 : 98, y); q.lineTo(g.w, y); q.stroke();
  });
  drawHead(c, s, g);
  c.save(); c.beginPath(); c.rect(A.x, A.y, A.w, A.h); c.clip();
  const [scene, strip] = SCENES[g.key];
  if (g.key === "5.0" && (!s.guess || s._m.rivals)) sceneMarket(c, s, g); else scene(c, s, g);
  if (v.seal) {
    const t = v.seal.t, q = ease(span(t, 0.1, 0.34)), r = sm ? 17 : 34, x = A.x + A.w - r - (sm ? 6 : 16), y = A.y + A.h - r - (sm ? 6 : 16);
    if (t > 0.1 && t < 3.4) { c.save(); c.globalAlpha = q * (1 - ease(span(t, 2.7, 3.3))); seal(c, x, y, r * lerp(2.6, 1, q), -0.12); c.restore(); if (t < 1) { c.strokeStyle = `rgba(185,58,34,${1 - t})`; c.lineWidth = sm ? 2 : 4; ring(c, x, y, r * (1 + t * 1.6)); } }
    if (s.finished.length === JOB_IDS.length && t > 0.5 && t < 6.5) { c.save(); c.globalAlpha = Math.min(span(t, 0.5, 0.8), 1 - span(t, 6, 6.5)); tag(c, "Đủ sáu dấu son: không con nào đổi, cả đàn đổi!", A.x + A.w / 2, A.y + A.h / 2, { size: sm ? 12 : 23, fill: HOE, maxW: A.w - 30 }); c.restore(); }
  }
  c.restore();
  c.strokeStyle = INK; c.lineWidth = sm ? 2.6 : 5; c.strokeRect(A.x, A.y, A.w, A.h); // the key line of the print
  const b = g.strip; c.fillStyle = "rgba(255,250,238,.6)"; rr(c, b.x, b.y, b.w, b.h, sm ? 5 : 8); c.fill(); c.strokeStyle = "rgba(43,33,28,.6)"; c.lineWidth = sm ? 1.2 : 2; c.stroke();
  const P = plan(s, g), hold = holding(v);
  const early = hold && s.judged && ["2.1", "4.2", "5.0"].includes(g.key); // the explanation waits until the film has shown it
  if (P.left && !early) { c.save(); c.beginPath(); c.rect(b.x, b.y, P.left.x + P.left.w - b.x + 6, b.h); c.clip(); strip(c, s, g, P.left); c.restore(); }
  v.pills = hold ? [] : P.list; v.pills.forEach((p, i) => drawPill(c, s, g, p, i % 3));
  if (s.job === 1) flights(c, s, g);
  const d = s._drag;
  if (d && d.id === "coal") { const o = coalHome(g), q = d.back != null ? ease(d.back) : 0; coalStick(c, lerp(d.x, o.x, q), lerp(d.y, o.y, q), sm ? 0.8 : 1.6, -0.3); }
  if (d && d.id === "stamp") { const D = dish(g), q = d.back != null ? ease(d.back) : 0; stampTool(c, lerp(d.x, D[0].x, q), lerp(d.y, D[0].y, q), D[1].r * 0.95, true); }
  if (d && d.id === "sand") dune(c, d.x, d.back != null ? lerp(d.y, duneHome(g).y, ease(d.back)) : d.y, sm ? 0.95 : 1.9);
  drawBubble(c, s, g);
  c.fillStyle = "rgba(43,33,28,.88)"; c.fillRect(0, g.foot.y, g.w, g.foot.h);
  txt(c, foot(s)[sm ? 1 : 0], g.w / 2, g.foot.y + g.foot.h / 2 + 0.5, { size: sm ? 10 : 12.5, weight: 500, color: "#fbe9c6", align: "center", maxW: g.w - 8 });
  const over = s._hover && (v.pills.some(p => inside(s._hover, p)) || g.blocks.some(q => inside(s._hover, q)) || pick(s._hover, targets(s, g)));
  c.canvas.style.cursor = d ? "grabbing" : over ? "pointer" : "default";
}
/** The kit stops its frame loop for good when draw() throws, so a slip in one picture must not end the lesson. */
function draw(c, s, view) {
  c.save();
  try { paint(c, s, view); } catch (e) { document.documentElement.dataset.error = `draw: ${e.message}`; }
  c.restore();
}

// ---------- hands ----------
function press(p, s, api) {
  if (!G) return false;
  const v = wake(s); s._hover = p;
  const pill = (v.pills ?? []).find(q => inside(p, q, 2));
  if (pill) { if (v.t - (v.last ?? -1) > 0.25) { perform(s, api, pill.id); wake(s).last = wake(s).t; } return true; }
  const block_ = G.blocks.find(q => inside(p, q, G.small ? 2 : 4));
  if (block_) { if (block_.job !== s.job) { begin(s, block_.job); wake(s); api.emit("param", { key: "job", value: s.job }, "param"); api.sync(); } return true; }
  if (holding(v)) return false;
  const t = pick(p, targets(s, G));
  if (!t) return false;
  if (t.drag) { s._drag = { id: t.id, x: p.x, y: p.y, x0: p.x, y0: p.y, moved: false, goal: t.drag, over: null }; return true; }
  perform(s, api, t.id);
  return true;
}
function move(p, s) {
  const d = s._drag, v = wake(s); s._hover = p;
  if (!d || d.back != null || !G) return;
  d.x = p.x; d.y = p.y; if (Math.hypot(p.x - d.x0, p.y - d.y0) > 6) d.moved = true;
  if (d.goal.sweep) { if (inside(p, { x: G.A.x, y: G.A.y, w: G.A.w, h: G.strip.y + G.strip.h - G.A.y }, 40) && d.moved) v.sweep = clamp((p.x - G.A.x) / G.A.w, 0, 1); }
  else if (d.goal.plates) { const D = dish(G); d.over = [1, 2].find(i => !s._m.plates[i - 1] && near(p, D[i], D[i].r * 1.15)) ?? null; }
  else d.over = Math.abs(p.x - d.goal.x) < d.goal.w / 2 + 14 && Math.abs(p.y - d.goal.y) < d.goal.h / 2 + 14 ? 1 : null;
}
function drop(p, s, api) {
  const d = s._drag; if (!d || d.back != null) return;
  move(p, s);
  const v = wake(s), tap = !d.moved;
  if (d.goal.sweep) { if (tap || v.sweep > 0.55) { s._drag = null; perform(s, api, "sand"); return; } }
  else if (d.goal.plates) { const i = tap ? [1, 2].find(q => !s._m.plates[q - 1]) : d.over; if (i) { s._drag = null; perform(s, api, `s${i}`); return; } }
  else if (tap || d.over) { s._drag = null; perform(s, api, d.id); return; }
  d.back = 0;
}

// ---------- panel ----------
/** The same actions as in the scene, as plain buttons: guess, tools, next. */
function bench(box, api) {
  box.style.display = "grid"; box.style.gap = "8px";
  const note = document.createElement("p"); note.className = "hint"; note.style.margin = "0"; note.setAttribute("aria-live", "polite");
  const rows = document.createElement("div"), few = document.createElement("div"); rows.style.cssText = "display:grid;gap:8px"; few.style.cssText = "display:grid;grid-template-columns:1fr 1fr;gap:6px";
  box.append(note, rows, few);
  let shown = "";
  return () => {
    const s = api.state, list = actions(s), key = list.map(a => a.id + a.label + (a.on ? 1 : 0)).join("|"), text = spoken(s).text;
    if (note.textContent !== text) note.textContent = text;
    if (key === shown) return;
    shown = key;
    const had = box.contains(document.activeElement) ? document.activeElement.dataset.act : null;
    const make = a => {
      const b = document.createElement("button"); b.type = "button"; b.dataset.act = a.id;
      b.textContent = (a.group === "guess" ? "Đoán: " : a.group === "answer" && !(s.job === 5) ? "Trả lời: " : "") + a.label;
      if (a.primary) b.className = "primary";
      if (a.small) { b.style.cssText = "padding:4px 6px;font-size:13px;min-height:36px"; if (a.on != null) b.setAttribute("aria-pressed", String(a.on)); if (a.on) b.style.background = "#ffe39a"; }
      b.addEventListener("click", () => perform(api.state, api, a.id));
      return b;
    };
    rows.replaceChildren(...list.filter(a => !a.small).map(make)); few.replaceChildren(...list.filter(a => a.small).map(make));
    if (had) (box.querySelector(`[data-act="${had}"]`) ?? box.querySelector("button"))?.focus();
  };
}

mount({
  slug: "chon-loc-tu-nhien",
  version: "1.0.0",
  title: "Chọn lọc tự nhiên",
  hint: "Sáu bức tranh in về một câu hỏi: vì sao sau nhiều lứa, cả một đàn có thể đổi khác? Mỗi việc em đoán trước, rồi tự tay làm thử.",
  transport: false,
  initialState,
  sanitize: inc => sanitize(inc),
  step: tick,
  draw,
  pointer: { down: press, move, up: drop, hover(p, s) { s._hover = p; } },
  controls: [
    { type: "select", key: "job", label: "Việc của em", options: JOB_IDS.map(id => ({ value: id, label: `${id}. ${JOBS[id].name}` })), onChange(s, api) { begin(s, s.job); s._drag = null; wake(s); api.redraw(); } },
    { type: "custom", render: bench },
    { type: "heading", label: "Tuỳ chỉnh" },
    { type: "select", key: "paper", label: "Giấy in tranh", options: Object.entries(PAPERS).map(([value, label]) => ({ value, label })) },
    { type: "checkbox", key: "timer", label: "Hiện đồng hồ khi săn (việc 1)" },
  ],
  readouts: [
    { label: "Lúc này", value: readout },
    { label: "Em đoán", value: guessText },
    { label: "Dấu son", value: s => `${s.finished.length}/${JOB_IDS.length} việc` },
  ],
});
