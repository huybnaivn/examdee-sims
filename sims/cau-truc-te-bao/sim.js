import { mount, fmt, clamp } from "../../kit/v1/kit.js";
import {
  CELLS, KINDS, ORGANELLES, IDS, LAYOUT, SLIDES, WORLD, NO_WALL, CLUES, GAUGES, GAUGES_OF, LEVEL_WORD, CASES, NOTHING, BUILD_ASK, FLAT_ASK, ROW_ASK, MITO_ASK, RIBO_ASK,
  SIZE, ANIMAL, PLANT, FIELD, GAP, TURN, JOBS, SUBS,
  initialState, sanitize, has, partsAt, nameOf, midName, mapParts, insideBody, hitTest, compare, slideOf, isSolved, lampSees, cluesOf, found, whoHas, useless, conclude, sonar, steer, note, openSlide,
  levelOf, switches, healthy, flow, health, signs, hurt, explain, guessedRight, caseOf, isCured, cellNow, offNow, replace, openCase, switchOff,
  needed, placed, isBuilt, place, takeApart, turned, turnedHalf, bodyDepth, depthOf,
  fieldOf, rowNeed, rowFull, lay, taskField, lookAt, pitchCm, timesSmaller, spot, jobDone, pending,
} from "./model.js";

const FONT = 'system-ui, -apple-system, "Segoe UI", Roboto, sans-serif';
const TAU = Math.PI * 2;
const INK = "#2a1c1a", CREAM = "#fff4de", COPPER = "#b5653a", COPPER_D = "#5e2c1d", BRASS = "#f3b24a", SEA = "#052a3a", GOOD = "#0f8a5f", BAD = "#c2362b", GLOW = "#ffe9a8";
const JOB_NAME = ["Mẫu bí ẩn", "Tắt thử, khám bệnh", "Lắp tế bào", "Kích thước thật"];
const PAINT = { coral: ["#ff8a5c", "#e2432f", "#8f1f1c"], mint: ["#8ff0cd", "#1fa98a", "#0b5c52"], violet: ["#c9a8ff", "#7b4fe0", "#3f2391"] };
const SKIN = {
  plant: { hi: "#eefbd0", mid: "#c4ebb0", lo: "#7ccb9d", wall: ["#a9d46a", "#6aa53c", "#3d7227"] },
  onion: { hi: "#fdf3fb", mid: "#ecd6f0", lo: "#c39bd4", wall: ["#ecd9b4", "#c9a86e", "#8f6f3c"] },
  animal: { hi: "#fff1dd", mid: "#ffd8b6", lo: "#f3a183", wall: null },
  prokaryote: { hi: "#e3f1ff", mid: "#b9d6fb", lo: "#7aa2ea", wall: ["#d3b2ea", "#9a6fc4", "#5e3a8a"] },
};
const MAP_OF = { prokaryote: "prokaryote", animal: "animal", plant: "plant" };

const rnd = (a, b = 0) => { const v = Math.sin(a * 12.9898 + b * 78.233) * 43758.5453; return v - Math.floor(v); };
const mix = (a, b, t) => a + (b - a) * t;
const ease = t => { const q = clamp(t, 0, 1); return q * q * (3 - 2 * q); };
const inBox = (p, b, pad = 0) => p.x >= b.x - pad && p.x <= b.x + b.w + pad && p.y >= b.y - pad && p.y <= b.y + b.h + pad;
const tidy = v => Math.round(v * 1000) / 1000;

// ---------- text and small shapes ----------
const setFont = (ctx, size, weight) => { ctx.font = `${weight} ${size}px ${FONT}`; };
function txt(ctx, text, x, y, { size = 13, weight = 600, color = INK, align = "left", max = 0, halo = "" } = {}) {
  setFont(ctx, size, weight);
  if (max) { const w = ctx.measureText(text).width; if (w > max) setFont(ctx, (size * max) / w, weight); }
  ctx.textAlign = align; ctx.textBaseline = "middle";
  if (halo) { ctx.strokeStyle = halo; ctx.lineWidth = size * 0.32; ctx.lineJoin = "round"; ctx.strokeText(text, x, y); }
  ctx.fillStyle = color; ctx.fillText(text, x, y);
}
function wrap(ctx, text, max) {
  const out = [""];
  for (const word of text.split(/ (?!(?:µm|nm|cm)\b)/)) { // a number stays with its unit
    const t = out.at(-1) ? `${out.at(-1)} ${word}` : word;
    if (ctx.measureText(t).width <= max || !out.at(-1)) out[out.length - 1] = t;
    else out.push(word);
  }
  return out;
}
/** Wrapped text in a box, shrunk until it fits. Returns the height used. */
function block(ctx, text, x, y, max, height, { size, weight = 600, color = INK, align = "left", top = false, min = 8 }) {
  let rows;
  for (; ; size -= 0.5) {
    setFont(ctx, size, weight);
    rows = wrap(ctx, text, max);
    if ((rows.length * size * 1.27 <= height && rows.every(r => ctx.measureText(r).width <= max)) || size <= min) break;
  }
  const y0 = top ? y + size * 0.64 : y - ((rows.length - 1) / 2) * size * 1.27;
  rows.forEach((row, i) => txt(ctx, row, x, y0 + i * size * 1.27, { size, weight, color, align }));
  return rows.length * size * 1.27;
}
const rr = (ctx, x, y, w, h, r) => { ctx.beginPath(); ctx.roundRect(x, y, w, h, Math.max(0, Math.min(r, w / 2, h / 2))); };
const oval = (ctx, x, y, a, b = a, rot = 0) => { ctx.beginPath(); ctx.ellipse(x, y, Math.max(0, a), Math.max(0, b), rot, 0, TAU); };
const grad = (ctx, x, y, r, stops) => { const g = ctx.createRadialGradient(x, y, 0, x, y, Math.max(0.1, r)); stops.forEach(([t, c]) => g.addColorStop(t, c)); return g; };
const slope = (ctx, x0, y0, x1, y1, stops) => { const g = ctx.createLinearGradient(x0, y0, x1, y1); stops.forEach(([t, c]) => g.addColorStop(t, c)); return g; };

const cache = new Map();
/** A drawing kept in an offscreen canvas; the least recently used ones are dropped. */
function still(key, w, h, paint) {
  let c = cache.get(key);
  if (c) { cache.delete(key); cache.set(key, c); return c; }
  const dpr = Math.min(window.devicePixelRatio || 1, 2);
  c = document.createElement("canvas");
  c.width = Math.max(1, Math.ceil(w * dpr)); c.height = Math.max(1, Math.ceil(h * dpr));
  const q = c.getContext("2d");
  q.scale(dpr, dpr);
  paint(q);
  if (cache.size > 220) cache.delete(cache.keys().next().value);
  cache.set(key, c);
  return c;
}

// ---------- the organelles: each painter draws around (0, 0) with half sizes a, b ----------
const shine = (q, x, y, a, b, rot = -0.4, k = 0.55) => { q.fillStyle = `rgba(255,255,255,${k})`; oval(q, x, y, a, b, rot); q.fill(); };
const DNA = "#5b2bb8";
const P = {
  nhan(q, a) {
    q.fillStyle = grad(q, -a * 0.35, -a * 0.4, a * 1.6, [[0, "#d9c6ff"], [0.55, "#9a74ee"], [1, "#5f34c4"]]);
    oval(q, 0, 0, a); q.fill();
    q.save(); oval(q, 0, 0, a * 0.86); q.clip();
    q.lineCap = "round";
    for (let i = 0; i < 7; i++) {
      q.strokeStyle = i % 2 ? "rgba(74,32,160,.75)" : "rgba(238,226,255,.6)"; q.lineWidth = a * 0.055; q.beginPath();
      for (let t = 0; t <= 24; t++) { const u = t / 24; q.lineTo(a * (-0.95 + 1.9 * u), a * (-0.72 + i * 0.24 + 0.13 * Math.sin(u * 13 + i * 2.1) + 0.07 * Math.sin(u * 29 + i))); }
      q.stroke();
    }
    q.restore();
    q.strokeStyle = "#4a2399"; q.lineWidth = a * 0.075; oval(q, 0, 0, a * 0.97); q.stroke();
    q.strokeStyle = "#c9b2ff"; q.lineWidth = a * 0.04; oval(q, 0, 0, a * 0.88); q.stroke();
    q.fillStyle = "#e9ddff"; for (let i = 0; i < 14; i++) { oval(q, a * 0.93 * Math.cos((i / 14) * TAU), a * 0.93 * Math.sin((i / 14) * TAU), a * 0.045); q.fill(); }
    q.fillStyle = grad(q, a * 0.16, 0, a * 0.42, [[0, "#8a54e6"], [1, "#3a1486"]]); oval(q, a * 0.24, a * 0.1, a * 0.3); q.fill();
    shine(q, a * 0.16, 0, a * 0.09, a * 0.05); shine(q, -a * 0.45, -a * 0.55, a * 0.26, a * 0.12, -0.7, 0.5);
  },
  "ti-the"(q, a, b) {
    q.fillStyle = slope(q, 0, -b, 0, b, [[0, "#ffc06a"], [0.5, "#f58634"], [1, "#d64f1a"]]); oval(q, 0, 0, a, b); q.fill();
    q.save(); oval(q, 0, 0, a * 0.86, b * 0.76); q.clip();
    q.fillStyle = "#ffdf9f"; q.fillRect(-a, -b, 2 * a, 2 * b);
    q.strokeStyle = "#dd5a1f"; q.lineWidth = b * 0.2; q.lineCap = "round";
    for (let i = 0; i < 7; i++) { const x = a * (-0.68 + i * 0.227), up = i % 2 ? 1 : -1; q.beginPath(); q.moveTo(x, up * b); q.quadraticCurveTo(x + a * 0.05, up * b * 0.3, x - a * 0.02, -up * b * 0.26); q.stroke(); }
    q.restore();
    q.strokeStyle = "#dd5a1f"; q.lineWidth = b * 0.1; oval(q, 0, 0, a * 0.86, b * 0.76); q.stroke();
    q.strokeStyle = "#8f2f0c"; q.lineWidth = b * 0.11; oval(q, 0, 0, a * 0.97, b * 0.95); q.stroke();
    shine(q, -a * 0.4, -b * 0.66, a * 0.3, b * 0.09, -0.1, 0.7);
  },
  "luc-lap"(q, a, b) {
    q.fillStyle = slope(q, 0, -b, 0, b, [[0, "#a6e96a"], [0.5, "#54b845"], [1, "#237c33"]]); oval(q, 0, 0, a, b); q.fill();
    q.fillStyle = "#c8f28f"; oval(q, 0, 0, a * 0.87, b * 0.77); q.fill();
    q.strokeStyle = "#2f8f3a"; q.lineWidth = b * 0.07; q.beginPath(); for (const y of [-0.3, 0.22]) { q.moveTo(-a * 0.7, y * b); q.quadraticCurveTo(0, y * b + b * 0.14, a * 0.7, y * b); } q.stroke();
    for (const [x, y, n] of [[-0.62, 0, 3], [-0.3, -0.12, 4], [0.03, 0.08, 4], [0.35, -0.1, 4], [0.65, 0.02, 3]]) for (let i = 0; i < n; i++) {
      const w = a * 0.23, h = b * 0.21, yy = b * y + (i - n / 2) * h;
      q.fillStyle = i % 2 ? "#1f7a34" : "#2f9a41"; rr(q, a * x - w / 2, yy, w, h * 0.86, h * 0.4); q.fill();
    }
    q.strokeStyle = "#17602a"; q.lineWidth = b * 0.1; oval(q, 0, 0, a * 0.97, b * 0.95); q.stroke();
    q.strokeStyle = "rgba(23,96,42,.6)"; q.lineWidth = b * 0.06; oval(q, 0, 0, a * 0.87, b * 0.77); q.stroke();
    shine(q, -a * 0.4, -b * 0.68, a * 0.3, b * 0.09, -0.12, 0.75);
  },
  "khong-bao"(q, a, b) {
    q.fillStyle = grad(q, -a * 0.25, -b * 0.4, a * 1.15, [[0, "rgba(236,250,255,.95)"], [0.5, "rgba(158,220,252,.93)"], [1, "rgba(82,160,228,.93)"]]);
    oval(q, 0, 0, a, b); q.fill();
    q.strokeStyle = "#3b86cf"; q.lineWidth = b * 0.055; q.stroke();
    q.strokeStyle = "rgba(255,255,255,.75)"; q.lineWidth = b * 0.03; oval(q, 0, 0, a * 0.95, b * 0.9); q.stroke();
    q.lineCap = "round"; q.strokeStyle = "rgba(255,255,255,.6)"; q.lineWidth = b * 0.05;
    for (const [x, y, w] of [[-0.35, 0.35, 0.22], [0.3, 0.05, 0.26], [0.05, 0.62, 0.18], [0.45, -0.42, 0.16]]) { q.beginPath(); q.moveTo(a * (x - w), b * y); q.quadraticCurveTo(a * (x - w / 2), b * (y - 0.1), a * x, b * y); q.quadraticCurveTo(a * (x + w / 2), b * (y + 0.1), a * (x + w), b * y); q.stroke(); }
    shine(q, -a * 0.55, -b * 0.5, a * 0.2, b * 0.14, -0.5, 0.8); shine(q, -a * 0.75, -b * 0.16, a * 0.04, b * 0.07, 0, 0.7);
  },
  "luoi-noi-chat"(q, a, b) {
    q.lineCap = "round"; q.lineJoin = "round";
    const tube = (x, h, bow) => { q.beginPath(); q.moveTo(x, -h); q.quadraticCurveTo(x + bow, 0, x, h); };
    const rows = [[-0.72, 0.8, 0.42], [-0.3, 0.92, 0.42], [0.12, 0.86, 0.4]];
    for (const [w, c] of [[0.34, "#234fa8"], [0.24, "#6fa3f5"], [0.09, "#cfe2ff"]]) {
      q.strokeStyle = c; q.lineWidth = a * w;
      for (const [x, h, bow] of rows) { tube(a * x, b * h, a * bow); q.stroke(); }
      q.beginPath(); q.moveTo(-a * 0.72, -b * 0.8); q.quadraticCurveTo(-a * 0.5, -b * 1.02, -a * 0.3, -b * 0.92); q.moveTo(-a * 0.3, b * 0.92); q.quadraticCurveTo(-a * 0.08, b * 1.02, a * 0.12, b * 0.86); q.stroke();
    }
    q.fillStyle = "#8a4b26"; // ribosomes on the rough part
    for (const [x, h, bow] of rows) for (let i = 0; i < 7; i++) { const u = -0.82 + i * 0.273, xx = x + (bow * (1 - u * u)) / 2; for (const s of [-0.2, 0.2]) { oval(q, a * (xx + s), b * h * u, a * 0.065); q.fill(); } }
    for (const [w, c] of [[0.24, "#1f8f97"], [0.15, "#86e0dc"]]) { q.strokeStyle = c; q.lineWidth = a * w; q.beginPath(); for (let i = 0; i < 5; i++) { const y = b * (-0.66 + i * 0.33); q.moveTo(a * 0.94, y); q.ellipse(a * 0.76, y, a * 0.18, b * 0.12, 0, 0, TAU); } q.stroke(); }
  },
  "bo-may-golgi"(q, a, b) {
    q.lineCap = "round";
    for (let i = 0; i < 5; i++) {
      const x = a * (-0.72 + i * 0.32), h = b * [0.66, 0.84, 0.9, 0.78, 0.58][i], bow = -a * 0.42;
      for (const [w, c] of [[0.27, "#a01f63"], [0.18, ["#ff9cc8", "#ff86bb", "#f76fab", "#ee5d9d", "#e04b8f"][i]]]) { q.strokeStyle = c; q.lineWidth = a * w; q.beginPath(); q.moveTo(x, -h); q.quadraticCurveTo(x + bow, 0, x, h); q.stroke(); }
      for (const y of [-h, h]) { q.fillStyle = "#a01f63"; oval(q, x, y, a * 0.17); q.fill(); q.fillStyle = "#ffb3d4"; oval(q, x, y, a * 0.115); q.fill(); }
    }
    for (const [x, y, r] of [[0.86, -0.4, 0.13], [0.95, 0.1, 0.11], [0.84, 0.52, 0.12]]) { q.fillStyle = "#a01f63"; oval(q, a * x, b * y, a * r); q.fill(); q.fillStyle = "#ffc3dd"; oval(q, a * x, b * y, a * r * 0.62); q.fill(); }
  },
  lysosome(q, a) {
    q.fillStyle = grad(q, -a * 0.3, -a * 0.35, a * 1.5, [[0, "#ff9f94"], [0.5, "#e8433f"], [1, "#9c1a2b"]]); oval(q, 0, 0, a); q.fill();
    q.strokeStyle = "#7c1220"; q.lineWidth = a * 0.12; oval(q, 0, 0, a * 0.94); q.stroke();
    for (let i = 0; i < 9; i++) { const u = rnd(i, 3) * TAU, r = a * 0.66 * Math.sqrt(rnd(i, 8)), s = a * 0.13; q.save(); q.translate(r * Math.cos(u), r * Math.sin(u)); q.rotate(rnd(i, 5) * TAU); q.fillStyle = "#ffe08a"; q.beginPath(); q.moveTo(0, 0); q.arc(0, 0, s, 0.5, TAU - 0.5); q.fill(); q.restore(); }
    shine(q, -a * 0.38, -a * 0.5, a * 0.24, a * 0.12, -0.6, 0.7);
  },
  "trung-the"(q, a) {
    const barrel = () => {
      const w = a * 0.86, h = a * 0.6;
      q.fillStyle = slope(q, 0, -h / 2, 0, h / 2, [[0, "#8af0da"], [0.5, "#25b39a"], [1, "#0c6f62"]]); rr(q, -w / 2, -h / 2, w, h, h * 0.2); q.fill();
      q.strokeStyle = "#0a5b50"; q.lineWidth = a * 0.05; q.stroke(); q.beginPath(); for (let i = 1; i < 5; i++) { q.moveTo(-w / 2, -h / 2 + (h * i) / 5); q.lineTo(w / 2, -h / 2 + (h * i) / 5); } q.stroke();
      q.fillStyle = "#d8fff5"; oval(q, w / 2, 0, h * 0.24, h * 0.5); q.fill(); q.stroke();
      q.fillStyle = "#0c6f62"; for (let i = 0; i < 9; i++) { const u = (i / 9) * TAU; oval(q, w / 2 + h * 0.16 * Math.cos(u), h * 0.36 * Math.sin(u), h * 0.055); q.fill(); }
    };
    q.save(); q.translate(-a * 0.36, a * 0.34); barrel(); q.restore();
    q.save(); q.translate(a * 0.42, -a * 0.32); q.rotate(-Math.PI / 2); barrel(); q.restore();
  },
  ribosome(q, a) {
    q.strokeStyle = "#7f59c9"; q.lineWidth = a * 0.12; q.lineCap = "round"; q.beginPath(); q.moveTo(-a * 1.05, a * 0.35); q.bezierCurveTo(-a * 0.4, -a * 0.6, a * 0.3, a * 0.9, a * 1.05, -a * 0.3); q.stroke();
    for (const [x, y] of [[-0.72, -0.02], [-0.18, -0.12], [0.3, 0.2], [0.8, -0.12]]) {
      q.fillStyle = grad(q, a * (x - 0.1), a * (y - 0.24), a * 0.45, [[0, "#f0b07c"], [1, "#8d4a22"]]); oval(q, a * x, a * (y - 0.13), a * 0.3, a * 0.27); q.fill();
      q.strokeStyle = "#5f2d10"; q.lineWidth = a * 0.05; q.stroke();
      q.fillStyle = "#d98a4e"; oval(q, a * x, a * (y + 0.2), a * 0.23, a * 0.13); q.fill(); q.stroke();
    }
  },
  "vung-nhan"(q, a, b) {
    q.fillStyle = grad(q, 0, 0, a, [[0, "rgba(196,170,255,.55)"], [0.6, "rgba(196,170,255,.28)"], [1, "rgba(196,170,255,0)"]]); q.save(); q.scale(1, b / a); oval(q, 0, 0, a); q.fill(); q.restore();
    const path = () => { q.beginPath(); for (let i = 0; i <= 320; i++) { const t = (i / 320) * TAU; q.lineTo(a * (0.56 * Math.cos(t) + 0.3 * Math.cos(7 * t + 0.6) + 0.1 * Math.sin(11 * t)), b * (0.54 * Math.sin(t) + 0.32 * Math.sin(6 * t + 1) + 0.1 * Math.cos(13 * t))); } q.closePath(); };
    q.lineJoin = "round"; q.strokeStyle = DNA; q.lineWidth = b * 0.13; path(); q.stroke(); q.strokeStyle = "#c7a8ff"; q.lineWidth = b * 0.045; path(); q.stroke();
  },
  plasmid(q, a) {
    for (const [w, c] of [[0.34, "#7a1f86"], [0.2, "#e58af0"]]) { q.strokeStyle = c; q.lineWidth = a * w; q.beginPath(); for (let i = 0; i <= 60; i++) { const t = (i / 60) * TAU, r = a * (0.76 + 0.07 * Math.sin(t * 6)); q.lineTo(r * Math.cos(t), r * Math.sin(t)); } q.closePath(); q.stroke(); }
    q.strokeStyle = "#7a1f86"; q.lineWidth = a * 0.05; for (let i = 0; i < 20; i++) { const t = (i / 20) * TAU; q.beginPath(); q.moveTo(a * 0.68 * Math.cos(t), a * 0.68 * Math.sin(t)); q.lineTo(a * 0.86 * Math.cos(t), a * 0.86 * Math.sin(t)); q.stroke(); }
  },
  roi(q, a, b, clock = 0) {
    q.lineCap = "round";
    for (const [w, c] of [[0.5, "#4a2c78"], [0.26, "#b592e6"]]) { q.strokeStyle = c; q.lineWidth = b * w; q.beginPath(); for (let i = 0; i <= 40; i++) { const u = i / 40; q.lineTo(-a + 2 * a * u, b * 0.72 * u ** 0.6 * Math.sin(u * 11 - clock * 9)); } q.stroke(); }
  },
  // the three below are only used as pictures in trays and logs
  "thanh-te-bao"(q, a, b) {
    q.save(); q.rotate(-0.25);
    for (const [y, c] of [[-0.62, "#9ccb60"], [-0.1, "#7db445"], [0.42, "#5e9633"]]) { q.fillStyle = c; rr(q, -a * 0.95, b * y - b * 0.2, a * 1.9, b * 0.46, b * 0.2); q.fill(); q.strokeStyle = "#355f1f"; q.lineWidth = a * 0.06; q.stroke(); }
    q.strokeStyle = "rgba(255,255,255,.5)"; q.lineWidth = a * 0.05; q.beginPath(); for (let i = 0; i < 6; i++) { q.moveTo(a * (-0.8 + i * 0.3), -b * 0.76); q.lineTo(a * (-0.6 + i * 0.3), b * 0.6); } q.stroke();
    q.restore();
  },
  "mang-sinh-chat"(q, a, b) {
    q.save(); q.rotate(-0.25);
    q.strokeStyle = "#c9741a"; q.lineWidth = a * 0.055; q.beginPath(); for (let i = 0; i < 9; i++) { const x = a * (-0.84 + i * 0.21); q.moveTo(x - a * 0.04, -b * 0.4); q.lineTo(x - a * 0.04, b * 0.4); q.moveTo(x + a * 0.04, -b * 0.4); q.lineTo(x + a * 0.04, b * 0.4); } q.stroke();
    q.fillStyle = "#ffb13d"; q.strokeStyle = "#8f4a08"; for (let i = 0; i < 9; i++) for (const y of [-0.5, 0.5]) { oval(q, a * (-0.84 + i * 0.21), b * y, a * 0.115); q.fill(); q.stroke(); }
    q.fillStyle = "#3fa7c9"; rr(q, -a * 0.13, -b * 0.72, a * 0.3, b * 1.44, a * 0.14); q.fill(); q.strokeStyle = "#17566e"; q.stroke();
    q.restore();
  },
  "te-bao-chat"(q, a) {
    q.fillStyle = grad(q, -a * 0.2, -a * 0.1, a * 1.1, [[0, "#fffbe6"], [0.6, "#d3efb4"], [1, "#8ccf9c"]]); q.beginPath(); q.moveTo(0, -a * 0.98); q.bezierCurveTo(a * 0.36, -a * 0.38, a * 0.84, -a * 0.1, a * 0.84, a * 0.32); q.bezierCurveTo(a * 0.84, a * 1.16, -a * 0.84, a * 1.16, -a * 0.84, a * 0.32); q.bezierCurveTo(-a * 0.84, -a * 0.1, -a * 0.36, -a * 0.38, 0, -a * 0.98); q.fill();
    q.strokeStyle = "#4f9a68"; q.lineWidth = a * 0.08; q.stroke();
    q.fillStyle = "rgba(79,154,104,.55)"; for (const [x, y, r] of [[-0.35, 0.35, 0.1], [0.1, 0.55, 0.13], [0.42, 0.2, 0.09], [0.02, 0.02, 0.08]]) { oval(q, a * x, a * y, a * r); q.fill(); }
    shine(q, -a * 0.4, a * 0.05, a * 0.12, a * 0.26, 0.4, 0.8);
  },
  [NO_WALL](q, a, b) {
    q.save(); q.globalAlpha = 0.35; P["thanh-te-bao"](q, a * 0.95, b * 0.95); q.restore();
    q.strokeStyle = "#d5372c"; q.lineCap = "round"; q.lineWidth = a * 0.2; q.beginPath(); q.moveTo(-a * 0.7, a * 0.7); q.lineTo(a * 0.7, -a * 0.7); q.stroke();
    q.lineWidth = a * 0.14; oval(q, 0, 0, a * 0.93); q.stroke();
  },
};
const PROPORTION = { "ti-the": 0.55, "luc-lap": 0.55, "khong-bao": 0.66, roi: 0.42, "vung-nhan": 0.62, "luoi-noi-chat": 1.35, "bo-may-golgi": 1.05 };

/** One organelle, cached at scale k (px per map unit) and stamped into ctx, which is already placed at its centre. */
function stamp(ctx, id, rx, ry, k, { size = 1, off = false, squash = 1 } = {}) {
  const pad = 0.22 * Math.max(rx, ry) + 1, w = (rx + pad) * 2 * k, h = (ry + pad) * 2 * k;
  const img = still(`${id}|${rx.toFixed(2)}|${ry.toFixed(2)}|${k.toFixed(2)}|${off}`, w, h, q => {
    q.translate(w / 2, h / 2);
    q.shadowColor = "rgba(20,10,40,.35)"; q.shadowBlur = 0;
    if (off) q.filter = "grayscale(1) brightness(.78)";
    P[id](q, rx * k, ry * k);
  });
  ctx.drawImage(img, (-w / 2) * size * squash, (-h / 2) * size, w * size * squash, h * size);
}
/** A part as a small picture that fits a square of half side r. */
function icon(ctx, id, x, y, r, opt) {
  const p = PROPORTION[id] ?? 1, rx = p > 1 ? r / p : r, ry = p > 1 ? r : r * p;
  ctx.save(); ctx.translate(x, y); stamp(ctx, id, rx, ry, 1, opt); ctx.restore();
}

// ---------- outlines ----------
const rings = new Map();
/** Points one map unit apart along the outline shrunk by d. `form`: "" as drawn, "round" without a wall, "limp" without turgor. */
function ring(map, d, form = "") {
  const key = `${map}|${d}|${form}`;
  if (rings.has(key)) return rings.get(key);
  let { body } = LAYOUT[map];
  if (form === "round") body = { ...body, a: body.a - 1, b: body.b + 1, r: 34 };
  const raw = [], n = 900;
  for (let i = 0; i <= n; i++) {
    const u = (i / n) * TAU, c = Math.cos(u), s = Math.sin(u);
    let lo = 0, hi = 160;
    for (let j = 0; j < 26; j++) { const m = (lo + hi) / 2; if (insideBody(body, d, body.cx + m * c, body.cy + m * s)) lo = m; else hi = m; }
    if (map === "animal") lo *= 1 + 0.007 * Math.sin(5 * u + 1) + 0.006 * Math.sin(9 * u);
    if (form === "limp") lo *= 0.965 - 0.045 * Math.cos(4 * u) + 0.012 * Math.sin(7 * u);
    raw.push([body.cx + lo * c, body.cy + lo * s, c, s]);
  }
  const out = [raw[0]];
  let left = 1;
  for (let i = 1; i < raw.length; i++) {
    let [ax, ay] = raw[i - 1];
    const [bx, by, c, s] = raw[i];
    let len = Math.hypot(bx - ax, by - ay);
    while (len >= left) { const t = left / len; ax += (bx - ax) * t; ay += (by - ay) * t; out.push([ax, ay, c, s]); len -= left; left = 1; }
    left -= len;
  }
  rings.set(key, out);
  return out;
}
const trace = (q, pts, k = 1) => { pts.forEach(([x, y], i) => q[i ? "lineTo" : "moveTo"](x * k, y * k)); q.closePath(); };
const BOX = { x: -6, y: -5, w: 152, h: 94 }; // the part of the map a cell picture covers

/** The cell without its organelles: wall, membrane, cytoplasm; each one may be missing. */
function shell(map, k, { wall = true, membrane = true, cytoplasm = true, form = "", off = "" } = {}) {
  return still(`shell|${map}|${k.toFixed(2)}|${wall}${membrane}${cytoplasm}|${form}|${off}`, BOX.w * k, BOX.h * k, q => {
    q.translate(-BOX.x * k, -BOX.y * k);
    const { layers, body } = LAYOUT[map], skin = SKIN[map], inner = layers.at(-1)[1], mem = layers.length > 1 ? layers[0][1] : 0;
    if (wall && layers.length > 1) {
      const out = ring(map, 0, form), w = layers[0][1];
      q.fillStyle = slope(q, 0, 0, 0, 84 * k, [[0, skin.wall[0]], [0.55, skin.wall[1]], [1, skin.wall[2]]]); if (off === "thanh-te-bao") q.fillStyle = "#8d8f8a";
      q.beginPath(); trace(q, out, k); trace(q, ring(map, w, form), k); q.fill("evenodd");
      q.save(); q.beginPath(); trace(q, out, k); trace(q, ring(map, w, form), k); q.clip("evenodd");
      q.lineWidth = 0.32 * k; // fibres (cellulose) or a net (peptidoglycan)
      const pts = ring(map, w / 2, form);
      for (const [step, lean, c] of [[2, 2.6, "rgba(255,255,255,.45)"], [2, -2.6, "rgba(30,50,10,.28)"]]) {
        q.strokeStyle = c; q.beginPath();
        for (let i = 0; i < pts.length; i += step) { const [x, y] = pts[i], [x2, y2] = pts[(i + 1) % pts.length], l = Math.hypot(x2 - x, y2 - y) || 1, tx = (x2 - x) / l, ty = (y2 - y) / l; q.moveTo((x - ty * w * 0.7 - tx * lean) * k, (y + tx * w * 0.7 - ty * lean) * k); q.lineTo((x + ty * w * 0.7 + tx * lean) * k, (y - tx * w * 0.7 + ty * lean) * k); }
        q.stroke();
      }
      q.restore();
      q.strokeStyle = skin.wall[2]; q.lineWidth = 0.55 * k; q.beginPath(); trace(q, out, k); q.stroke();
    }
    if (cytoplasm) {
      q.fillStyle = grad(q, body.cx * k, (body.cy - 6) * k, 74 * k, [[0, skin.hi], [0.55, skin.mid], [1, skin.lo]]);
      q.beginPath(); trace(q, ring(map, inner - 0.8, form), k); q.fill();
      q.save(); q.beginPath(); trace(q, ring(map, inner, form), k); q.clip();
      for (let i = 0; i < 150; i++) { q.fillStyle = i % 3 ? "rgba(255,255,255,.4)" : "rgba(80,60,90,.16)"; oval(q, rnd(i, 1) * 140 * k, rnd(i, 2) * 84 * k, (0.2 + rnd(i, 3) * 0.55) * k); q.fill(); }
      q.restore();
    }
    if (membrane) {
      const t = inner - mem, head = t * 0.24, off2 = off === "mang-sinh-chat", a = ring(map, mem + head, form), b = ring(map, inner - head, form);
      q.fillStyle = off2 ? "#c9c3bb" : "#ffe2ad"; q.beginPath(); trace(q, ring(map, mem, form), k); trace(q, ring(map, inner, form), k); q.fill("evenodd");
      const holes = i => off2 && i % 26 < 9;
      if (off2) { q.globalCompositeOperation = "destination-out"; for (let i = 0; i < a.length; i += 26) { oval(q, a[i][0] * k, a[i][1] * k, 4.2 * k); q.fill(); } q.globalCompositeOperation = "source-over"; }
      q.strokeStyle = off2 ? "#8b857d" : "#d9892b"; q.lineWidth = Math.max(0.6, 0.2 * k); q.beginPath();
      for (let i = 0; i < a.length; i++) if (!holes(i)) { const j = Math.round((i / a.length) * b.length) % b.length; q.moveTo(a[i][0] * k, a[i][1] * k); q.lineTo(b[j][0] * k, b[j][1] * k); }
      q.stroke();
      for (const pts of [a, b]) for (let i = 0; i < pts.length; i++) if (!holes(Math.round((i / pts.length) * a.length))) { q.fillStyle = off2 ? "#a49d94" : "#ffab38"; oval(q, pts[i][0] * k, pts[i][1] * k, head * 1.12 * k); q.fill(); if (k > 3) { q.strokeStyle = off2 ? "#6f6961" : "#a75c10"; q.lineWidth = 0.12 * k; q.stroke(); } }
      for (let i = 12; i < a.length; i += 31) if (!holes(i)) { const [x, y, c, s] = a[i], j = Math.round((i / a.length) * b.length) % b.length, ang = Math.atan2(b[j][1] - y, b[j][0] - x); q.save(); q.translate(((x + b[j][0]) / 2) * k, ((y + b[j][1]) / 2) * k); q.rotate(ang); q.fillStyle = off2 ? "#8b9296" : "#4bb3d1"; q.strokeStyle = "#17566e"; q.lineWidth = 0.18 * k; for (const v of [-0.75, 0.75]) { rr(q, -t * 0.62 * k, (v - 0.6) * k, t * 1.24 * k, 1.2 * k, 0.6 * k); q.fill(); q.stroke(); } q.restore(); void c; void s; }
    }
  });
}

/** Everything inside the cell. T: { k, X, Y, sk } maps map units to px; sk is the scale the pictures are cached at. */
function organs(ctx, map, T, { level = "full", only = null, off = "", clock = 0, pop = null, grow = {}, vac = 1 } = {}) {
  for (const [id, copies] of mapParts(map, level)) {
    if (only && !only.includes(id)) continue;
    copies.forEach((p, i) => {
      const n = IDS.indexOf(id) * 7 + i, big = p.rx > 12, live = off !== id;
      const dx = big || !live ? 0 : 0.35 * Math.sin(clock * 0.8 + n), dy = big || !live ? 0 : 0.4 * Math.cos(clock * 0.7 + n * 1.7);
      let size = grow[id] ?? 1;
      if (pop?.id === id) size *= pop.t < 0 ? 0 : 1 + 0.35 * Math.sin(Math.min(1, pop.t * 2.4) * Math.PI) * (1 - Math.min(1, pop.t * 1.6)) - Math.max(0, 1 - pop.t * 5 + i * 0.3);
      if (size <= 0) return;
      ctx.save(); ctx.translate(T.X(p.x + dx), T.Y(p.y + dy)); ctx.rotate(p.rot + (big || !live ? 0 : 0.04 * Math.sin(clock * 0.6 + n)));
      const q = (T.k / T.sk) * size;
      if (id === "roi") { ctx.scale(T.k * size, T.k * size); P.roi(ctx, p.rx, p.ry * 0.75, live ? clock : 0); }
      else if (id === "khong-bao" && vac !== 1) { ctx.scale(1 - (1 - vac) * 0.55, vac); stamp(ctx, id, p.rx, p.ry, T.sk, { size: q, off: !live }); }
      else stamp(ctx, id, p.rx, p.ry, T.sk, { size: q, off: !live });
      ctx.restore();
    });
  }
}
function drawShell(ctx, map, T, opt) {
  ctx.drawImage(shell(map, T.sk, opt), T.X(BOX.x), T.Y(BOX.y), BOX.w * T.k, BOX.h * T.k);
}
/** A small portrait of a whole cell, w px wide. */
function portrait(ctx, kind, x, y, w, opt = {}) {
  const map = MAP_OF[kind], k = w / BOX.w, h = BOX.h * k;
  const img = still(`mini|${kind}|${w.toFixed(1)}`, w, h, q => { const T = { k, sk: k, X: v => (v - BOX.x) * k, Y: v => (v - BOX.y) * k }; drawShell(q, map, T, {}); organs(q, map, T, {}); });
  ctx.save(); if (opt.dim) ctx.globalAlpha *= opt.dim; ctx.drawImage(img, x - w / 2, y - h / 2, w, h); ctx.restore();
}

// ---------- the pilot (a water bear) and the submarine ----------
function bear(ctx, x, y, r, { clock = 0, mood = "" } = {}) {
  ctx.save(); ctx.translate(x, y); ctx.scale(r, r);
  ctx.fillStyle = slope(ctx, 0, -1, 0, 1, [[0, "#ffdcb0"], [1, "#e79a63"]]); ctx.strokeStyle = "#8a4a26"; ctx.lineWidth = 0.07;
  ctx.beginPath(); ctx.moveTo(-0.86, 0.95); ctx.bezierCurveTo(-1.08, 0.1, -0.78, -0.72, 0, -0.74); ctx.bezierCurveTo(0.78, -0.72, 1.08, 0.1, 0.86, 0.95); ctx.closePath(); ctx.fill(); ctx.stroke();
  ctx.strokeStyle = "rgba(138,74,38,.35)"; ctx.lineWidth = 0.05; ctx.beginPath(); ctx.moveTo(-0.85, 0.62); ctx.quadraticCurveTo(0, 0.86, 0.85, 0.62); ctx.stroke();
  ctx.fillStyle = "#ffeccf"; ctx.strokeStyle = "#8a4a26"; ctx.lineWidth = 0.06; ctx.beginPath(); ctx.ellipse(0, 0.24, 0.42, 0.33, 0, 0, TAU); ctx.fill(); ctx.stroke();
  ctx.fillStyle = "#7c2f2a"; ctx.beginPath(); if (mood === "sad") ctx.ellipse(0, 0.32, 0.15, 0.08, 0, 0, TAU); else ctx.ellipse(0, 0.27, 0.16, mood === "happy" ? 0.17 : 0.12, 0, 0, TAU); ctx.fill();
  ctx.fillStyle = "rgba(240,96,80,.45)"; for (const s of [-1, 1]) { ctx.beginPath(); ctx.ellipse(s * 0.62, 0.24, 0.15, 0.1, 0, 0, TAU); ctx.fill(); }
  const blink = (clock % 3.7) > 3.56 ? 0.15 : 1;
  for (const s of [-1, 1]) {
    ctx.fillStyle = "#2a1410"; ctx.beginPath(); ctx.ellipse(s * 0.42, -0.16, 0.11, 0.14 * blink, 0, 0, TAU); ctx.fill();
    ctx.fillStyle = "#fff"; ctx.beginPath(); ctx.arc(s * 0.42 + 0.04, -0.21, 0.04 * blink, 0, TAU); ctx.fill();
    if (mood === "sad") { ctx.strokeStyle = "#8a4a26"; ctx.lineWidth = 0.06; ctx.beginPath(); ctx.moveTo(s * 0.3, -0.42); ctx.lineTo(s * 0.56, -0.34); ctx.stroke(); }
  }
  ctx.fillStyle = "#1c3f66"; ctx.strokeStyle = "#0e2238"; ctx.lineWidth = 0.05; ctx.beginPath(); ctx.moveTo(-0.62, -0.56); ctx.quadraticCurveTo(-0.72, -1.08, 0, -1.08); ctx.quadraticCurveTo(0.72, -1.08, 0.62, -0.56); ctx.closePath(); ctx.fill(); ctx.stroke();
  ctx.fillStyle = "#10263f"; ctx.beginPath(); ctx.ellipse(0, -0.55, 0.72, 0.13, 0, 0, TAU); ctx.fill();
  ctx.fillStyle = BRASS; ctx.beginPath(); ctx.arc(0, -0.8, 0.13, 0, TAU); ctx.fill();
  ctx.restore();
}
/** The submarine, L px long, lamp on its nose; dir 1 looks right. */
function drawSub(ctx, x, y, L, dir, { paint = "coral", tilt = 0, clock = 0, mood = "" } = {}) {
  const [hi, mid, lo] = PAINT[paint];
  ctx.save(); ctx.translate(x, y); ctx.scale(dir * L, L); ctx.rotate(tilt);
  const spin = Math.sin(clock * 16);
  ctx.fillStyle = "#6b7f8c"; ctx.fillRect(-0.56, -0.02, 0.1, 0.05);
  ctx.fillStyle = "#d9a03c"; ctx.beginPath(); ctx.ellipse(-0.56, -0.1 * spin, 0.022, 0.11 * Math.abs(spin) + 0.015, 0, 0, TAU); ctx.ellipse(-0.56, 0.1 * spin, 0.022, 0.11 * Math.abs(spin) + 0.015, 0, 0, TAU); ctx.fill();
  ctx.fillStyle = lo; ctx.beginPath(); ctx.moveTo(-0.42, -0.08); ctx.lineTo(-0.56, -0.24); ctx.lineTo(-0.44, -0.24); ctx.lineTo(-0.26, -0.14); ctx.moveTo(-0.42, 0.1); ctx.lineTo(-0.54, 0.24); ctx.lineTo(-0.42, 0.24); ctx.lineTo(-0.26, 0.16); ctx.fill();
  ctx.fillStyle = mid; ctx.strokeStyle = lo; ctx.lineWidth = 0.018; ctx.beginPath(); ctx.roundRect(-0.17, -0.37, 0.24, 0.17, 0.05); ctx.fill(); ctx.stroke();
  ctx.strokeStyle = "#6b7f8c"; ctx.lineWidth = 0.03; ctx.lineCap = "round"; ctx.beginPath(); ctx.moveTo(-0.1, -0.36); ctx.lineTo(-0.1, -0.47); ctx.lineTo(-0.02, -0.47); ctx.stroke();
  ctx.fillStyle = slope(ctx, 0, -0.27, 0, 0.27, [[0, hi], [0.5, mid], [1, lo]]); ctx.strokeStyle = lo; ctx.lineWidth = 0.02; ctx.beginPath(); ctx.ellipse(-0.02, 0, 0.47, 0.27, 0, 0, TAU); ctx.fill(); ctx.stroke();
  ctx.save(); ctx.clip(); ctx.fillStyle = CREAM; ctx.fillRect(-0.5, 0.07, 1, 0.05); ctx.fillStyle = "rgba(255,255,255,.4)"; ctx.beginPath(); ctx.ellipse(-0.12, -0.19, 0.26, 0.03, -0.05, 0, TAU); ctx.fill(); ctx.restore();
  ctx.fillStyle = "#ffe4b0"; for (let i = 0; i < 4; i++) { ctx.beginPath(); ctx.arc(-0.36 + i * 0.09, 0.165 + (i % 3 ? 0.02 : 0), 0.011, 0, TAU); ctx.fill(); }
  ctx.fillStyle = "#0d3b52"; ctx.strokeStyle = "#0a2b3c"; ctx.beginPath(); ctx.arc(-0.24, -0.02, 0.07, 0, TAU); ctx.fill(); ctx.strokeStyle = BRASS; ctx.lineWidth = 0.025; ctx.stroke();
  ctx.fillStyle = grad(ctx, 0.12, -0.08, 0.24, [[0, "#d7f5ff"], [1, "#4aa3c4"]]); ctx.beginPath(); ctx.arc(0.15, -0.03, 0.185, 0, TAU); ctx.fill();
  ctx.save(); ctx.clip(); ctx.scale(dir, 1); bear(ctx, 0.15 * dir, 0.02, 0.145, { clock, mood }); ctx.restore();
  ctx.strokeStyle = BRASS; ctx.lineWidth = 0.034; ctx.beginPath(); ctx.arc(0.15, -0.03, 0.185, 0, TAU); ctx.stroke();
  ctx.strokeStyle = "rgba(255,255,255,.75)"; ctx.lineWidth = 0.018; ctx.beginPath(); ctx.arc(0.15, -0.03, 0.145, Math.PI * 1.08, Math.PI * 1.4); ctx.stroke();
  ctx.fillStyle = "#6b7f8c"; ctx.beginPath(); ctx.roundRect(0.36, 0.06, 0.11, 0.1, 0.03); ctx.fill(); ctx.fillStyle = "#fff6c8"; ctx.beginPath(); ctx.ellipse(0.47, 0.11, 0.025, 0.05, 0, 0, TAU); ctx.fill();
  ctx.restore();
}

// ---------- layout ----------
const ZOOM_IN = 1.72;
function geo(view, s) {
  const { w, h } = view, small = w < 560 || h < 470;
  const head = small ? 50 : 88, row = small ? 23 : 38, foot = small ? 12 : 20, desk = small ? 106 : 184;
  const g = { w, h, small, head, foot, row, desk: { x: 0, y: h - desk, w, h: desk }, scene: { x: 0, y: head, w, h: h - head - desk } };
  g.area = { x: 0, y: head + row, w, h: g.scene.h - row };
  g.k0 = Math.min(w / 147, g.area.h / 87);
  g.fs = small ? 10 : 13;
  g.pad = small ? 5 : 14;
  g.in = { x: g.pad, y: g.desk.y + (small ? 5 : 12), w: w - 2 * g.pad, h: desk - foot - (small ? 7 : 18) };
  return g;
}
/** Map units to px for a whole cell in the middle of the picture. */
function wholeT(g) {
  const k = g.k0, cx = g.w / 2, cy = g.area.y + g.area.h / 2;
  return { k, sk: k, X: x => cx + (x - 70) * k, Y: y => cy + (y - 42) * k, bx: x => (x - cx) / k + 70, by: y => (y - cy) / k + 42 };
}
function diveT(g, s) {
  const k = g.k0 * mix(ZOOM_IN, 1, ease(s._out ?? 0)), c = s._cam ?? { x: s.x, y: s.y }, cx = g.w / 2, cy = g.area.y + g.area.h / 2;
  return { k, sk: g.k0 * ZOOM_IN, X: x => cx + (x - c.x) * k, Y: y => cy + (y - c.y) * k, bx: x => (x - cx) / k + c.x, by: y => (y - cy) / k + c.y };
}
/** Where the camera wants to be: just behind the lamp, never far outside the cell. */
function camGoal(g, s) {
  const out = ease(s._out ?? 0), k = g.k0 * mix(ZOOM_IN, 1, out), hw = g.w / 2 / k, hh = g.area.h / 2 / k;
  const lim = (v, lo, hi) => (lo > hi ? (lo + hi) / 2 : clamp(v, lo, hi));
  return { x: lim(s.x - (s._side ?? 1) * 8 * (1 - out), WORLD.x0 - 9 + hw, WORLD.x1 + 9 - hw), y: lim(s.y, WORLD.y0 - 9 + hh, WORLD.y1 + 9 - hh) };
}
/** Real micrometres to px in the size job. */
function scaleT(g, s) {
  const W = s._W ?? fieldOf(s), c = lookAt(s, W), k = Math.min(g.w / W, (g.area.h * 2) / W), cx = g.w / 2, cy = g.area.y + g.area.h / 2;
  return { k, W, X: x => cx + (x - c.x) * k, Y: y => cy + (y - c.y) * k, bx: x => (x - cx) / k + c.x, by: y => (y - cy) / k + c.y };
}
const dockMito = s => ({ x: -s.animal / 2 + 1.62, y: -1.16 }); // beside the first bacterium
const looseMito = s => ({ x: -s.animal / 2 + 4.6, y: -Math.min(1.9, s.animal * 0.13) });
const zoomBar = g => (g.small ? { x: 74, y: g.in.y + g.in.h - 13, w: g.w - 74 - 22 } : { x: 150, y: g.in.y + g.in.h - 20, w: g.w - 150 - 40 });
const zoomToX = (b, z) => b.x + ((z - Math.log10(FIELD.min)) / (Math.log10(FIELD.max) - Math.log10(FIELD.min))) * b.w;
const xToZoom = (b, x) => Math.log10(FIELD.min) + clamp((x - b.x) / b.w, 0, 1) * (Math.log10(FIELD.max) - Math.log10(FIELD.min));

const dials = (s, g) => {
  const ids = GAUGES_OF[cellNow(s)], w = g.small ? g.in.w / ids.length : Math.min(92, (g.in.w * 0.62) / ids.length);
  return ids.map((id, i) => ({ id, x: g.in.x + i * w, y: g.in.y, w, h: g.small ? 45 : g.in.h }));
};
const infoBox = (s, g) => (g.small ? { x: g.in.x, y: g.in.y + 48, w: g.in.w, h: g.in.h - 48 } : (() => { const d = dials(s, g).at(-1), x = d.x + d.w + 12; return { x, y: g.in.y, w: g.in.x + g.in.w - x, h: g.in.h }; })());
const crates = (s, g) => {
  const ids = partsAt(s.level), cols = g.small ? Math.min(8, ids.length) : ids.length, w = Math.min(g.small ? 60 : 92, g.in.w / cols), rows = Math.ceil(ids.length / cols), h = g.small ? (rows > 1 ? 32 : 44) : 78;
  return ids.map((id, i) => ({ id, x: g.in.x + (g.in.w - cols * w) / 2 + (i % cols) * w, y: g.in.y + Math.floor(i / cols) * (h + 1), w, h }));
};
const logBox = g => (g.small ? { x: g.in.x, y: g.in.y + 62, w: g.in.w - 0, h: 30 } : { x: g.in.x + 340, y: g.in.y, w: g.in.w - 340, h: 48 });
const tubes = g => KINDS.map((v, i) => (g.small ? { v, x: g.in.x + i * 56, y: g.in.y, w: 53, h: 59 } : { v, x: g.in.x + i * 110, y: g.in.y, w: 103, h: g.in.h }));

/** Every button in the picture. Each one also exists in the panel. */
function buttons(s, g) {
  const out = [], { small } = g;
  JOBS.forEach((job, i) => out.push(small
    ? { kind: "job", job, n: i + 1, r: 11, x: g.w - 14 - (1 - (i % 2)) * 24, y: 13 + Math.floor(i / 2) * 24 }
    : { kind: "job", job, n: i + 1, r: 19, x: g.w - 34 - (3 - i) * 45, y: 34 }));
  // the row of tabs over the scene
  const tabs = s.job === "dive" ? SLIDES.map((_, i) => ({ text: `Mẫu ${i + 1}`, act: "slide", v: i, on: s.slide === i, done: isSolved(s, i) }))
    : s.job === "fix" ? [["Tắt thử", 0], ...CASES.map((_, i) => [small ? `Ca ${i + 1}` : `Ca bệnh ${i + 1}`, i + 1])].map(([text, v]) => ({ text, act: "ward", v, on: s.ward === v, done: v > 0 && isCured(s, v) }))
      : s.job === "build" ? KINDS.map(kind => ({ text: kind === "prokaryote" ? "Vi khuẩn" : CELLS[kind].short, act: "kind", v: kind, on: s.build === kind, done: isBuilt(s, kind) }))
        : ["Đo bằng vi khuẩn", "Ti thể và vi khuẩn", "Tìm ribosome"].map((text, i) => ({ text: small ? ["Vi khuẩn", "Ti thể", "Ribosome"][i] : text, act: "task", v: i + 1, on: s.task === i + 1, done: [rowFull(s), s.matched, s.spotted][i] }));
  const tw = Math.min(small ? 72 : 158, (g.w - 2 * g.pad) / tabs.length - 4), x0 = (g.w - tabs.length * (tw + 4) + 4) / 2;
  tabs.forEach((t, i) => out.push({ kind: "tab", x: x0 + i * (tw + 4), y: g.head + (small ? 3 : 7), w: tw, h: small ? 19 : 28, ...t }));
  const pill = (b, x, y, w, h) => out.push({ kind: "pill", x, y, w, h, ...b });
  const ask = pending(s);
  if (ask) {
    const n = ask.opts.length, h = small ? 32 : 50, gap = small ? 6 : 16, w = Math.min(small ? 160 : 230, (g.in.w - gap * (n - 1)) / n), xs = (g.w - n * w - (n - 1) * gap) / 2;
    ask.opts.forEach(([v, text], i) => pill({ text, act: "answer", v, big: true }, xs + i * (w + gap), g.in.y + g.in.h - h - (small ? 6 : 14), w, h));
    return out;
  }
  if (s.job === "dive") {
    for (const t of tubes(g)) out.push({ kind: "tube", act: "judge", ...t });
    const log = logBox(g), ids = found(s), cell = Math.min(small ? 31 : 45, log.w / Math.max(ids.length, 1));
    ids.forEach((id, i) => out.push({ kind: "clue", act: "lookup", v: id, x: log.x + i * cell, y: log.y, w: cell, h: log.h }));
    if (!isSolved(s)) out.push({ kind: "sonar", act: "sonar", r: small ? 19 : 29, x: g.w - (small ? 24 : 44), y: g.scene.y + g.scene.h - (small ? 24 : 44) });
    else if (s.solved !== 15) pill({ text: "Mẫu tiếp theo ▸", act: "nextSlide", hot: true }, g.w - (small ? 116 : 186), g.scene.y + g.scene.h - (small ? 32 : 58), small ? 110 : 170, small ? 26 : 42);
  } else if (s.job === "fix") {
    const box = infoBox(s, g), h = small ? 20 : 36;
    if (s.ward === 0) {
      ["animal", "plant"].forEach((v, i) => pill({ text: small ? CELLS[v].short : CELLS[v].name, act: "cell", v, on: s.cell === v, thin: true }, small ? g.w - 66 : g.w - 176, g.area.y + (small ? 3 + i * 23 : 6 + i * 36), small ? 62 : 164, small ? 20 : 30));
      if (s.off) pill({ text: "Bật lại", act: "on", hot: true }, box.x + box.w - (small ? 62 : 104), box.y + box.h - h, small ? 62 : 104, h);
      else if (s.pick) pill({ text: "Không việc nào", act: "gauge", v: NOTHING }, box.x + box.w - (small ? 92 : 150), box.y + box.h - h, small ? 92 : 150, h);
    } else if (!isCured(s) && s.pick) pill({ text: "Thay bộ phận này", act: "replace", hot: true }, box.x + box.w - (small ? 112 : 170), box.y + box.h - h, small ? 112 : 170, h);
    else if (isCured(s) && s.cured !== 15) pill({ text: "Ca tiếp theo ▸", act: "nextWard", hot: true }, box.x + box.w - (small ? 100 : 160), box.y + box.h - h, small ? 100 : 160, h);
  } else if (s.job === "build") {
    if (isBuilt(s)) {
      const rest = KINDS.filter(k => k !== s.build), y = g.in.y + g.in.h - (small ? 24 : 38), h = small ? 23 : 36, w = small ? 86 : 178;
      rest.forEach((v, i) => pill({ text: small ? `So: ${v === "prokaryote" ? "vi khuẩn" : CELLS[v].short.toLowerCase()}` : `So với ${CELLS[v].say}`, act: "versus", v, on: s.other === v, thin: true }, g.in.x + i * (w + 6), y, w, h));
      const nextUp = KINDS.find(k => !isBuilt(s, k));
      if (nextUp) pill({ text: small ? "Lắp tế bào khác ▸" : "Lắp tế bào khác ▸", act: "kind", v: nextUp, hot: true }, g.in.x + g.in.w - (small ? 116 : 190), y, small ? 116 : 190, h);
    }
  } else if (s.job === "scale") {
    const h = small ? 26 : 42, y = g.in.y + (small ? 26 : 34);
    if (s.task === 1 && !rowFull(s)) { pill({ text: "Xếp 1 con", act: "lay", v: 1 }, g.w - (small ? 170 : 318), y, small ? 78 : 140, h); pill({ text: "Xếp đầy", act: "lay", v: 99 }, g.w - (small ? 86 : 164), y, small ? 80 : 140, h); }
    if (s.task === 2 && !s.matched) pill({ text: small ? "Đặt cạnh vi khuẩn" : "Đặt ti thể cạnh vi khuẩn", act: "match" }, g.w - (small ? 128 : 250), y, small ? 122 : 226, h);
    if (s.task === 3 && !s.spotted) pill({ text: "Phóng to ×2", act: "closer" }, g.w - (small ? 100 : 180), y, small ? 94 : 156, h);
    const next = [rowFull(s), s.matched, s.spotted].findIndex(v => !v) + 1;
    if (next && [rowFull(s), s.matched, s.spotted][s.task - 1]) pill({ text: "Việc đo tiếp ▸", act: "task", v: next, hot: true }, g.w - (small ? 104 : 190), y, small ? 98 : 166, h);
  }
  return out;
}
const hitButton = (b, p) => (b.r ? Math.hypot(p.x - b.x, p.y - b.y) <= b.r + 2 : inBox(p, b, b.kind === "clue" ? 0 : 2));

// ---------- what the learner does (the same functions serve the picture and the panel) ----------
/** A state that arrives from the host is shown as it is and wins nothing by itself. */
function wake(s) {
  if (s._won) return;
  s._clock = 0; s._side = 1; s._face = 1; s._since = 99;
  s._won = Object.fromEntries(JOBS.map(j => [j, jobDone(s, j)]));
  s._built = KINDS.map(k => isBuilt(s, k));
  s._told = { flat: s.guessFlat !== "none", row: rowFull(s), mito: s.matched, ribo: s.spotted, build: KINDS.map((k, i) => s._built[i] || !!(placed(s, k).includes(BUILD_ASK[k].id))) };
  s._out = isSolved(s) ? 1 : 0;
  s._v = { ...health(cellNow(s), offNow(s)) };
  s._W = fieldOf(s);
  s._see = s.look; s._dwell = 0;
}
const speak = (s, text, tone = "") => { s._say = text ? { text, tone } : null; };
function win(s, api, job) {
  if (s._won[job] || !jobDone(s, job)) return;
  s._won[job] = true;
  s._party = 0;
  api.emit("mission-done", { mission: JOBS.indexOf(job) + 1 }, "goal");
}
/** Slides are questions 1–4, the three cells 5–7, "is it flat" 8, the size questions 9–11. */
function guessed(s, api, question, right) { if (right) api.emit("prediction-correct", { question }, "goal"); }
function goJob(s, api, job, viaPanel) {
  s.job = job; s._drag = null; speak(s, ""); s._ask = null;
  if (!viaPanel) api.emit("param", { key: "job", value: job }, "param");
  api.sync();
}
// 1
function goSlide(s, api, i, viaPanel) {
  openSlide(s, i);
  s._to = null; s._cam = null; s._out = isSolved(s) ? 1 : 0; s._ask = null; s._key = null; s._dwell = 0; s._see = s.look; s._side = s._face = 1;
  speak(s, "");
  if (!viaPanel) api.emit("param", { key: "slide", value: s.slide }, "param");
  api.sync();
}
function judge(s, api, kind) {
  if (isSolved(s)) return speak(s, `${slideOf(s).name}: em đã tìm ra rồi. ${slideOf(s).fact}`, "good");
  const seen = found(s).filter(c => c !== "te-bao-chat").length;
  if (s.guesses[s.slide] === "none" && !seen) {
    s.guesses[s.slide] = kind;
    speak(s, `Em đoán là ${CELLS[kind].say}. Giờ kéo đèn tới các bóng mờ để tìm bằng chứng nhé.`);
    api.emit("param", { key: "guesses", value: kind }, "param");
    return api.sync();
  }
  const r = conclude(s, kind);
  api.emit("slide-judged", { slide: s.slide + 1, answer: CELLS[kind].index, clues: found(s).length, verdict: r.status === "yes" ? 2 : r.status === "unsure" ? 1 : 0 }, "result");
  speak(s, r.status === "yes" ? `${r.text} ${slideOf(s).fact}` : r.text, r.status === "yes" ? "good" : "bad");
  s._ask = r.clue ?? null;
  if (r.status === "yes") {
    s._key = r.key; s._to = null;
    api.emit("slide-solved", { slide: s.slide + 1, clues: found(s).length }, "goal");
    guessed(s, api, s.slide + 1, r.guess);
    win(s, api, "dive");
  } else s._shake = 0.4;
  api.sync();
}
function useSonar(s, api) {
  if (isSolved(s)) return;
  const to = sonar(s);
  if (!to) return speak(s, "Sổ đã đủ mọi thứ gặp được ở mẫu này. Kết luận thôi!");
  s._to = to; s._ping = { ...to, t: 0 };
  api.emit("sonar-used", { slide: s.slide + 1 });
}
function lookUp(s, api, clue) { s._ask = s._ask === clue ? null : clue; api.sync(); }
// 2
function goWard(s, api, i, viaPanel) {
  openCase(s, i);
  s._v = i ? { ...health(cellNow(s), offNow(s)) } : healthy(s.cell);
  s._since = 99; speak(s, "");
  if (!viaPanel) api.emit("param", { key: "ward", value: s.ward }, "param");
  api.sync();
}
function goCell(s, api, cell, viaPanel) {
  s.cell = cell;
  goWard(s, api, 0, true);
  if (!viaPanel) api.emit("param", { key: "cell", value: cell }, "param");
}
function pickPart(s, api, id) {
  if (id === "te-bao-chat") return speak(s, "Tế bào chất không tắt được: nó là nơi mọi việc diễn ra. Chọn một bộ phận khác nhé.");
  if (!switches(cellNow(s)).includes(id)) return;
  if (isCured(s)) return speak(s, `${nameOf(id)}. ${ORGANELLES[id].tip}`);
  if (s.off) { switchOff(s, ""); s._since = 99; }
  s.pick = id; s.guessGauge = "none";
  api.emit("param", { key: "pick", value: id }, "param");
  speak(s, s.ward ? `Em nghi ${midName(id)}? ${ORGANELLES[id].tip} Nếu chắc thì bấm “Thay bộ phận này”.` : `Nếu tắt ${midName(id)}, việc nào sẽ yếu đi hoặc ngừng? Chạm một đồng hồ bên dưới để đoán.`);
  api.sync();
}
function guessDial(s, api, g) {
  if (s.ward || !s.pick || s.off) return speak(s, g === NOTHING ? "" : `${GAUGES[g].long}: ${LEVEL_WORD[levelOf(s._v[g])]}.`);
  s.guessGauge = g;
  switchOff(s, s.pick);
  s._since = 0;
  speak(s, `Đã tắt ${midName(s.off)}. Nhìn các kim đồng hồ xem nào…`);
  api.emit("part-switched-off", { part: s.off, cell: s.cell, guess: g });
  api.sync();
}
function switchOn(s, api) { switchOff(s, ""); s.pick = ""; s.guessGauge = "none"; s._since = 99; speak(s, "Đã bật lại, tế bào khoẻ trở lại. Thử một bộ phận khác xem sao."); api.sync(); }
/** The gauges have settled: tell what happened. */
function report(s, api) {
  const right = guessedRight(s.cell, s.off, s.guessGauge), n = signs(s.cell, s.off), bad = hurt(s.cell, s.off);
  speak(s, `${right ? "Em đoán đúng!" : s.guessGauge === NOTHING ? "Có việc bị ảnh hưởng đấy." : `“${GAUGES[s.guessGauge].name}” vẫn tốt.`} ${bad.length ? "Đọc chuỗi nguyên nhân bên dưới nhé." : "Chưa việc nào ngừng cả."}`, right ? "good" : "bad");
  api.emit("part-tested", { weak: bad.filter(g => n[g] === "weak").length, stopped: bad.filter(g => n[g] === "stop").length, guessedRight: right ? 1 : 0 }, "result");
  api.sync();
}
function doReplace(s, api) {
  const part = s.pick, r = replace(s, part);
  if (!r) return;
  api.emit("part-replaced", { case: s.ward, part, correct: r.ok });
  speak(s, r.text, r.ok ? "good" : "bad");
  if (r.ok) { s._since = 0; s._fix = { id: part, t: 0 }; api.emit("case-solved", { case: s.ward, tries: r.tries }, "goal"); win(s, api, "fix"); }
  else s._shake = 0.4;
  api.sync();
}
// 3
/** Fewer parts to place at the simple level: a cell that has them all already is finished now. */
function relevel(s, api) {
  wake(s);
  s.look = found(s).includes(s.look) ? s.look : ""; s._see = ""; s._ask = null; s.other = "none"; s.turn = 0; speak(s, "");
  KINDS.forEach((cell, i) => { if (!s._built[i] && isBuilt(s, cell)) { s._built[i] = s._told.build[i] = true; api.emit("cell-built", { cell, slips: s.slips[i] }, "goal"); } });
  win(s, api, "build");
}
function goKind(s, api, kind, viaPanel) {
  s.build = kind; s.other = "none"; s.turn = 0; s._pop = null; speak(s, "");
  if (!viaPanel) api.emit("param", { key: "build", value: kind }, "param");
  api.sync();
}
function answer(s, api, v) {
  const ask = pending(s);
  if (!ask || !ask.opts.some(o => o[0] === v)) return;
  if (ask.key === "guessBuild") { s.guessBuild[ask.i] = v; speak(s, "Đã ghi điều em đoán. Kéo các bộ phận cần thiết vào khuôn rồi xem đúng không nhé."); }
  else s[ask.key] = v;
  if (ask.key === "guessFlat") {
    s._spin = 0;
    speak(s, `${v === "solid" ? "Đúng rồi!" : "Không phải đâu!"} Tế bào là một khối có bề dày, hình phẳng chỉ là một lát cắt nhìn qua kính. Kéo ngang để xoay.`, v === "solid" ? "good" : "bad");
    if (!s._told.flat) { s._told.flat = true; guessed(s, api, 8, v === ask.answer); }
  }
  if (ask.key === "guessRow") speak(s, "Kéo từng con vi khuẩn từ đĩa lên tế bào, chúng sẽ tự nối đuôi nhau.");
  if (ask.key === "guessMito") speak(s, "Kéo ti thể xuống nằm cạnh con vi khuẩn rồi so. Cả hai vẽ đúng tỉ lệ.");
  if (ask.key === "guessRibo") speak(s, "Kéo núm phóng to về phía ribosome cho tới khi thấy nó hiện ra.");
  api.emit("param", { key: ask.key, value: v }, "param");
  api.sync();
}
function putPart(s, api, id) {
  if (pending(s)) return speak(s, "Đoán trước đã nhé: chạm một câu trả lời ở dưới.");
  const r = place(s, id);
  if (!r) return;
  if (r.again) return speak(s, r.text);
  api.emit("part-placed", { part: id, cell: s.build, fits: r.ok });
  const i = CELLS[s.build].index, ask = BUILD_ASK[s.build];
  let text = r.text;
  if (!s._told.build[i] && (id === ask.id || r.done)) {
    const right = s.guessBuild[i] === ask.answer;
    s._told.build[i] = true;
    text = `${right ? "Em đoán đúng!" : "Khác điều em đoán!"} ${text}`;
    guessed(s, api, 5 + i, right);
  }
  if (r.ok) s._pop = { id, t: 0 };
  else s._shake = 0.35;
  if (r.done) {
    text = `Lắp xong ${CELLS[s.build].say}! ${{ prokaryote: "Không có nhân mà vẫn có DNA và mọi thứ để sống.", animal: "Lớp ngoài cùng là màng, không cần thành.", plant: "Có cả lục lạp lẫn ti thể: làm ra đường rồi vẫn phải lấy năng lượng từ đường." }[s.build]}`;
    if (!s._built[i]) { s._built[i] = true; api.emit("cell-built", { cell: s.build, slips: s.slips[i] }, "goal"); }
    win(s, api, "build");
  }
  speak(s, text, r.ok ? "good" : "bad");
  api.sync();
  return r.ok;
}
function versus(s, api, kind) {
  s.other = s.other === kind || kind === s.build ? "none" : kind;
  if (s.other !== "none") {
    const c = compare(s.build, s.other, s.level), extra = c.rows.filter(r => r.a && !r.b).map(r => midName(r.id, s.level));
    speak(s, `Giống nhau ${c.shared} bộ phận, khác nhau ${c.differences}. ${extra.length ? `Chỉ ${CELLS[s.build].say} có: ${extra.join(", ")}.` : ""}`);
    api.emit("comparison-shown", { first: CELLS[s.build].index, second: CELLS[s.other].index, differences: c.differences, shared: c.shared }, "result");
  } else speak(s, "");
  api.sync();
}
function strip(s, api) { takeApart(s); s.other = "none"; s.turn = 0; speak(s, "Khuôn trống rồi, lắp lại nhé."); api.emit("cell-emptied", { cell: s.build }); api.sync(); }
// 4
function goTask(s, api, n, viaPanel) {
  s.task = n; s.zoom = Math.log10(taskField(s, n)); speak(s, "");
  if (!viaPanel) api.emit("param", { key: "task", value: n }, "param");
  api.sync();
}
function layRow(s, api, n) {
  if (pending(s)) return speak(s, "Đoán trước đã nhé: chạm một câu trả lời ở dưới.");
  const laid = lay(s, n);
  if (!laid) return;
  s._laid = 0;
  api.emit("bacteria-laid", { laid, row: s.row });
  if (rowFull(s)) {
    const first = !s._told.row, right = s.guessRow === ROW_ASK.answer;
    speak(s, `${first ? (right ? "Em đoán đúng! " : "Khác điều em đoán! ") : ""}${s.row} con × 2 µm = ${s.animal} µm. Tế bào động vật dài gấp ${s.row} lần vi khuẩn này.`, "good");
    api.emit("row-filled", { count: s.row, cell: s.animal }, "result");
    if (first) { s._told.row = true; guessed(s, api, 9, right); }
    win(s, api, "scale");
  } else speak(s, `${s.row} con nối đuôi: ${s.row * 2} µm. Còn thiếu ${s.animal - s.row * 2} µm nữa.`);
  api.sync();
}
function match(s, api) {
  if (pending(s)) return speak(s, "Đoán trước đã nhé: chạm một câu trả lời ở dưới.");
  if (s.matched) return;
  s.matched = true;
  const right = s.guessMito === MITO_ASK.answer;
  speak(s, `${right ? "Em đoán đúng! " : "Khác điều em đoán! "}Ti thể dài ${fmt(SIZE.mito.l)} µm, vi khuẩn dài ${fmt(SIZE.bacterium.l)} µm: cỡ gần bằng nhau. Trong tế bào to có những phần to cỡ cả một vi khuẩn.`, "good");
  api.emit("size-matched", { mitochondrion: SIZE.mito.l, bacterium: SIZE.bacterium.l }, "result");
  if (!s._told.mito) { s._told.mito = true; guessed(s, api, 10, right); }
  win(s, api, "scale");
  api.sync();
}
const cm = v => fmt(v, 1);
function zoomed(s, api) {
  if (s.task !== 3 || pending(s) || !spot(s)) return;
  const right = s.guessRibo === RIBO_ASK.answer;
  speak(s, `${right ? "Em đoán đúng! " : ""}Kia rồi! Ribosome chỉ 25 nm, nhỏ hơn tế bào ${fmt(timesSmaller(s), 0)} lần. Tế bào bằng sân bóng 100 m thì ribosome chỉ ${cm(pitchCm(s))} cm.`, "good");
  api.emit("ribosome-spotted", { field: tidy(fieldOf(s)), timesSmaller: timesSmaller(s) }, "result");
  if (!s._told.ribo) { s._told.ribo = true; guessed(s, api, 11, right); }
  win(s, api, "scale");
}
function closer(s, api) { s.zoom = clamp(s.zoom - Math.log10(2), Math.log10(FIELD.min), Math.log10(FIELD.max)); zoomed(s, api); api.emit("param", { key: "zoom", value: tidy(s.zoom) }, "param"); api.sync(); }

function act(s, api, b) {
  wake(s);
  const v = b.v;
  if (b.kind === "job") { if (b.job !== s.job) goJob(s, api, b.job); }
  else if (b.act === "slide") goSlide(s, api, v);
  else if (b.act === "nextSlide") goSlide(s, api, SLIDES.findIndex((_, i) => !isSolved(s, i)));
  else if (b.act === "judge") judge(s, api, v);
  else if (b.act === "sonar") useSonar(s, api);
  else if (b.act === "lookup") lookUp(s, api, v);
  else if (b.act === "ward") goWard(s, api, v);
  else if (b.act === "nextWard") goWard(s, api, CASES.findIndex((_, i) => !isCured(s, i + 1)) + 1);
  else if (b.act === "cell") goCell(s, api, v);
  else if (b.act === "gauge") guessDial(s, api, v);
  else if (b.act === "on") switchOn(s, api);
  else if (b.act === "replace") doReplace(s, api);
  else if (b.act === "kind") goKind(s, api, v);
  else if (b.act === "answer") answer(s, api, v);
  else if (b.act === "versus") versus(s, api, v);
  else if (b.act === "task") goTask(s, api, v);
  else if (b.act === "lay") layRow(s, api, v);
  else if (b.act === "match") match(s, api);
  else if (b.act === "closer") closer(s, api);
}

/** What the pilot says when nothing special just happened. */
function prompt(s) {
  if (s.job === "dive") {
    const seen = found(s).filter(c => c !== "te-bao-chat");
    if (isSolved(s)) return `${slideOf(s).name}. ${slideOf(s).fact}`;
    if (!seen.length) return s.guesses[s.slide] === "none" ? "Tối quá! Nhìn các bóng mờ, em đoán đây là tế bào gì? Chạm một ô bên dưới, rồi kéo đèn đi tìm bằng chứng." : "Kéo đèn tới một bóng mờ, giữ một chút để nhận ra nó là gì.";
    return `Manh mối trong sổ: ${seen.length}. Đủ để kết luận chưa? Chạm một ô tế bào, hoặc kéo đèn tìm tiếp.`;
  }
  if (s.job === "fix") {
    if (s.ward) return isCured(s) ? "Ca này đã chữa xong, tế bào làm việc bình thường." : caseOf(s).text;
    if (s.off) return `${nameOf(s.off)} đang tắt. Đọc chuỗi nguyên nhân bên dưới, rồi thử bộ phận khác.`;
    return "Tế bào đang khoẻ. Chạm một bộ phận để tắt thử, xem tế bào không còn làm được việc gì.";
  }
  if (s.job === "build") {
    if (isBuilt(s)) return s.guessFlat === "none" ? "Xong! Còn một câu nữa ở bên dưới." : `${CELLS[s.build].name} đã đủ bộ phận. Kéo ngang để xoay, hoặc so với tế bào khác.`;
    return pending(s) ? `Khuôn trống của ${CELLS[s.build].say}. Đoán trước rồi lắp nhé.` : `Kéo những bộ phận ${CELLS[s.build].say} cần vào khuôn. Coi chừng có đồ không thuộc về nó!`;
  }
  if (pending(s)) return "Từ giờ mọi thứ vẽ đúng tỉ lệ. Em đoán trước nhé.";
  if (s.task === 1) return rowFull(s) ? `${s.row} con × 2 µm = ${s.animal} µm. Thử đổi cỡ tế bào ở bảng điều khiển xem.` : "Kéo từng con vi khuẩn từ đĩa lên tế bào để đo bề ngang của nó.";
  if (s.task === 2) return s.matched ? "Ti thể và vi khuẩn này cỡ gần bằng nhau." : "Kéo ti thể xuống nằm cạnh con vi khuẩn để so.";
  return s.spotted ? "Ribosome có trong cả vi khuẩn lẫn tế bào động vật, và nhỏ tới mức phải thu khung nhìn dưới 4 µm mới thấy." : "Ribosome trốn đâu rồi? Kéo núm phóng to cho tới khi thấy nó hiện ra.";
}

// ---------- pieces of the interface ----------
function pillShape(ctx, b, { fill, edge, ink, size, press = false, r = 99 }) {
  ctx.fillStyle = "rgba(0,0,0,.28)"; rr(ctx, b.x, b.y + 2, b.w, b.h, r); ctx.fill();
  ctx.fillStyle = fill; rr(ctx, b.x, b.y + (press ? 1 : 0), b.w, b.h, r); ctx.fill();
  if (edge) { ctx.strokeStyle = edge; ctx.lineWidth = 1.4; ctx.stroke(); }
  txt(ctx, b.text, b.x + b.w / 2, b.y + b.h / 2 + 0.5, { size, weight: 700, color: ink, align: "center", max: b.w - 8 });
}
const tick = (ctx, x, y, r, color = "#fff") => { ctx.strokeStyle = color; ctx.lineWidth = r * 0.34; ctx.lineCap = "round"; ctx.lineJoin = "round"; ctx.beginPath(); ctx.moveTo(x - r * 0.5, y); ctx.lineTo(x - r * 0.1, y + r * 0.42); ctx.lineTo(x + r * 0.55, y - r * 0.42); ctx.stroke(); };
const cross = (ctx, x, y, r, color = "#fff") => { ctx.strokeStyle = color; ctx.lineWidth = r * 0.34; ctx.lineCap = "round"; ctx.beginPath(); ctx.moveTo(x - r * 0.4, y - r * 0.4); ctx.lineTo(x + r * 0.4, y + r * 0.4); ctx.moveTo(x + r * 0.4, y - r * 0.4); ctx.lineTo(x - r * 0.4, y + r * 0.4); ctx.stroke(); };
function badge(ctx, x, y, r, ok) { ctx.fillStyle = ok ? GOOD : BAD; oval(ctx, x, y, r); ctx.fill(); ctx.strokeStyle = "#fff"; ctx.lineWidth = r * 0.16; ctx.stroke(); (ok ? tick : cross)(ctx, x, y, r * 0.8); }
/** A name tag in the scene, kept inside `box`. Returns its rectangle. */
let taken = null; // while a list, tags keep off the boxes in it and add their own
function tag(ctx, text, x, y, box, { size = 13, fill = "rgba(20,14,30,.86)", ink = "#fff", up = true } = {}) {
  setFont(ctx, size, 700);
  const w = ctx.measureText(text).width + size * 1.3, h = size * 1.75, bx = clamp(x - w / 2, box.x + 3, box.x + box.w - w - 3), top = box.y + 3, low = box.y + box.h - h - 3;
  let by = clamp(up ? y - h : y, top, low);
  if (taken) {
    const clear = q => q >= top && q <= low && taken.every(t => bx > t.x + t.w + 2 || bx + w + 2 < t.x || q > t.y + t.h + 1 || q + h + 1 < t.y);
    for (let i = 0; i < 24; i++) { const q = by + (i % 2 ? -1 : 1) * Math.ceil(i / 2) * h * 0.4; if (clear(q)) { by = q; break; } }
    taken.push({ x: bx, y: by, w, h });
  }
  ctx.fillStyle = fill; rr(ctx, bx, by, w, h, h / 2); ctx.fill();
  txt(ctx, text, bx + w / 2, by + h / 2 + 0.5, { size, weight: 700, color: ink, align: "center" });
  return { x: bx, y: by, w, h };
}
function drawButton(ctx, s, g, b) {
  const { small } = g, over = s._over && hitButton(b, s._over) && !s._drag;
  if (b.kind === "job") {
    const on = s.job === b.job, done = s._won[b.job];
    ctx.fillStyle = on ? "#e2432f" : done ? GOOD : "#fffaf0"; oval(ctx, b.x, b.y, b.r); ctx.fill(); ctx.strokeStyle = on ? "#8f1f1c" : done ? "#0a5c40" : COPPER; ctx.lineWidth = small ? 1.6 : 2.6; ctx.stroke();
    if (done && !on) tick(ctx, b.x, b.y, b.r * 0.8); else txt(ctx, String(b.n), b.x, b.y + 0.5, { size: small ? 12 : 17, weight: 800, color: on ? "#fff" : COPPER_D, align: "center" });
    if (over) { ctx.strokeStyle = BRASS; ctx.lineWidth = 3; oval(ctx, b.x, b.y, b.r + 3); ctx.stroke(); }
  } else if (b.kind === "tab") {
    ctx.fillStyle = b.on ? CREAM : over ? "rgba(28,96,116,.95)" : "rgba(8,48,64,.86)"; rr(ctx, b.x, b.y, b.w, b.h, b.h / 2); ctx.fill(); ctx.strokeStyle = b.on ? BRASS : "rgba(255,244,222,.35)"; ctx.lineWidth = 1.4; ctx.stroke();
    const room = b.done ? b.h * 0.9 : 0;
    txt(ctx, b.text, b.x + b.w / 2 - room / 2 + 2, b.y + b.h / 2 + 0.5, { size: small ? 10.5 : 13, weight: 700, color: b.on ? COPPER_D : "#e8f6f4", align: "center", max: b.w - 10 - room });
    if (b.done) { ctx.fillStyle = GOOD; oval(ctx, b.x + b.w - b.h / 2, b.y + b.h / 2, b.h * 0.33); ctx.fill(); tick(ctx, b.x + b.w - b.h / 2, b.y + b.h / 2, b.h * 0.27); }
  } else if (b.kind === "pill") {
    pillShape(ctx, b, b.hot ? { fill: over ? "#ff6d50" : "#e2432f", edge: "#ffd2b8", ink: "#fff", size: small ? 10.5 : 14 } : b.on ? { fill: BRASS, edge: "#fff", ink: INK, size: small ? 10.5 : 13 } : { fill: over ? "#fff" : CREAM, edge: BRASS, ink: INK, size: b.big ? (small ? 12 : 15) : small ? 10.5 : 13 });
  } else if (b.kind === "sonar") {
    const q = ((s._clock ?? 0) * 0.5) % 1;
    ctx.fillStyle = "rgba(0,0,0,.35)"; oval(ctx, b.x, b.y + 2, b.r); ctx.fill(); ctx.fillStyle = "#0b4a4f"; oval(ctx, b.x, b.y, b.r); ctx.fill(); ctx.strokeStyle = over ? "#fff" : BRASS; ctx.lineWidth = small ? 2.4 : 4; ctx.stroke();
    ctx.strokeStyle = `rgba(126,255,214,${1 - q})`; ctx.lineWidth = 1.6; oval(ctx, b.x, b.y - b.r * 0.12, b.r * 0.72 * q); ctx.stroke();
    ctx.strokeStyle = "#7effd6"; ctx.lineWidth = 1.6; ctx.beginPath(); ctx.moveTo(b.x, b.y - b.r * 0.12); ctx.lineTo(b.x + b.r * 0.6 * Math.cos(q * TAU), b.y - b.r * 0.12 + b.r * 0.6 * Math.sin(q * TAU)); ctx.stroke();
    txt(ctx, "Sonar", b.x, b.y + b.r * (small ? 0.36 : 0.5), { size: small ? 7.5 : 12, max: b.r * 1.55, weight: 800, color: "#d9fff3", align: "center" });
  } else if (b.kind === "clue") {
    const fresh = s._new?.clue === b.v && s._new.t < 0.6 ? 1 + 0.5 * Math.sin((s._new.t / 0.6) * Math.PI) : 1, sel = s._ask === b.v, key = s._key?.includes(b.v), r = Math.min(b.w - 3, b.h - 2) / 2;
    ctx.fillStyle = sel ? BRASS : key ? "#bff3d8" : over ? "#fff" : "#f3e3c6"; rr(ctx, b.x + b.w / 2 - r, b.y + b.h / 2 - r, 2 * r, 2 * r, r * 0.4); ctx.fill();
    if (sel || key) { ctx.strokeStyle = sel ? "#fff" : GOOD; ctx.lineWidth = 2; ctx.stroke(); }
    icon(ctx, b.v, b.x + b.w / 2, b.y + b.h / 2, r * 0.76, { size: fresh });
  } else if (b.kind === "tube") {
    const guess = s.guesses[s.slide] === b.v, right = isSolved(s) && slideOf(s).kind === b.v, r = small ? 8 : 14;
    ctx.fillStyle = right ? "#1d7f5d" : over ? "#14566b" : "#0b3a4c"; rr(ctx, b.x, b.y, b.w, b.h, small ? 9 : 16); ctx.fill(); ctx.strokeStyle = right ? "#9ff0c9" : over ? "#fff" : BRASS; ctx.lineWidth = small ? 1.6 : 2.6; ctx.stroke();
    portrait(ctx, b.v, b.x + b.w / 2, b.y + b.h * (small ? 0.36 : 0.4), b.w - (small ? 5 : 12), { dim: isSolved(s) && !right ? 0.4 : 1 });
    txt(ctx, { prokaryote: "Vi khuẩn", animal: "Động vật", plant: "Thực vật" }[b.v], b.x + b.w / 2, b.y + b.h - (small ? 8 : 34), { size: small ? 10 : 14, weight: 700, color: "#fff", align: "center" });
    if (!small) txt(ctx, isSolved(s) ? (right ? "đúng rồi" : "đã loại") : guess ? "em đoán" : s.guesses[s.slide] === "none" && found(s).length < 2 ? "chạm để đoán" : "kết luận", b.x + b.w / 2, b.y + b.h - 15, { size: 11, weight: 600, color: guess ? "#ffd98a" : "#a8d5da", align: "center" });
    if (guess) { ctx.fillStyle = "#e2432f"; const fx = b.x + b.w - (small ? 11 : 20), fy = b.y + (small ? 3 : 5), q = small ? 0.62 : 1; ctx.beginPath(); ctx.moveTo(fx, fy); ctx.lineTo(fx + 13 * q, fy + 5 * q); ctx.lineTo(fx, fy + 10 * q); ctx.fill(); ctx.fillStyle = "#fff4de"; ctx.fillRect(fx - 2 * q, fy - 1, 2.4 * q, 20 * q); }
    if (s._ask && !isSolved(s)) badge(ctx, b.x + r + 2, b.y + r + 2, r, whoHas(s._ask).includes(b.v));
  }
}
function drawHeader(ctx, s, g) {
  const { small, head } = g;
  ctx.fillStyle = slope(ctx, 0, 0, 0, head, [[0, "#fff8ea"], [1, "#f8dfb4"]]); ctx.fillRect(0, 0, g.w, head);
  ctx.fillStyle = COPPER; ctx.fillRect(0, head - (small ? 2 : 4), g.w, small ? 2 : 4);
  const r = small ? 19 : 33, cx = small ? 23 : 48, cy = head / 2 - 1, mood = s._say?.tone === "bad" ? "sad" : s._say?.tone === "good" || s._party != null ? "happy" : "";
  ctx.fillStyle = grad(ctx, cx, cy - r * 0.3, r * 1.3, [[0, "#bdeef5"], [1, "#2b8ba0"]]); oval(ctx, cx, cy, r); ctx.fill();
  ctx.save(); ctx.clip(); bear(ctx, cx, cy + r * 0.2, r * 0.78, { clock: s._clock, mood }); ctx.restore();
  ctx.strokeStyle = COPPER; ctx.lineWidth = small ? 2.4 : 5; oval(ctx, cx, cy, r); ctx.stroke(); ctx.strokeStyle = "#ffd9a8"; ctx.lineWidth = small ? 0.8 : 1.4; oval(ctx, cx, cy, r + (small ? 0.6 : 1)); ctx.stroke();
  const x = cx + r + (small ? 8 : 18), right = small ? g.w - 54 : g.w - 200, text = s._say?.text ?? prompt(s), tone = s._say?.tone;
  ctx.fillStyle = tone === "good" ? "#e2f7ea" : tone === "bad" ? "#ffe9e0" : "#fffdf8"; rr(ctx, x, small ? 4 : 9, right - x, head - (small ? 10 : 22), small ? 9 : 14); ctx.fill();
  ctx.beginPath(); ctx.moveTo(x + 1, cy - 5); ctx.lineTo(x - (small ? 5 : 9), cy); ctx.lineTo(x + 1, cy + 5); ctx.fill();
  block(ctx, text, x + (small ? 6 : 14), cy + 0.5, right - x - (small ? 11 : 26), head - (small ? 13 : 28), { size: small ? 11.5 : 17, weight: 650, color: tone === "good" ? "#0a5c40" : tone === "bad" ? "#97261c" : INK });
  if (!small) txt(ctx, JOB_NAME[JOBS.indexOf(s.job)], g.w - 101, 68, { size: 12.5, weight: 700, color: COPPER_D, align: "center" });
}
function drawDesk(ctx, s, g) {
  const d = g.desk, { small } = g;
  ctx.drawImage(still(`desk|${d.w}|${d.h}`, d.w, d.h, q => {
    q.fillStyle = slope(q, 0, 0, 0, d.h, [[0, "#c9774a"], [0.12, "#9a4f31"], [1, "#4f2418"]]); q.fillRect(0, 0, d.w, d.h);
    q.strokeStyle = "rgba(255,220,180,.06)"; q.lineWidth = 1; for (let i = 0; i < 90; i++) { const y = rnd(i, 2) * d.h, x = rnd(i, 4) * d.w; q.beginPath(); q.moveTo(x, y); q.lineTo(x + 40 + rnd(i, 7) * 160, y); q.stroke(); }
    const p = small ? 2 : 6; q.fillStyle = "rgba(26,14,12,.5)"; rr(q, p, p, d.w - 2 * p, d.h - g.foot - p, small ? 8 : 16); q.fill(); q.strokeStyle = "rgba(255,205,150,.35)"; q.lineWidth = 1.2; q.stroke();
    if (!small) for (const x of [9, d.w - 9]) for (const y of [9, d.h - g.foot - 6]) { q.fillStyle = grad(q, x - 1, y - 1, 5, [[0, "#ffe2b0"], [1, "#8a5227"]]); oval(q, x, y, 4); q.fill(); }
  }), d.x, d.y, d.w, d.h);
  const foot = s.job === "scale" ? (small ? "Vẽ đúng tỉ lệ từ số đo điển hình. Số hạt ribosome là minh hoạ." : "Mọi vật vẽ đúng tỉ lệ từ số đo điển hình (1 µm = 0,001 mm; 1 nm = 0,001 µm). Vị trí và số hạt ribosome chỉ là minh hoạ.")
    : small ? "Bộ phận vẽ to hơn thật, màu là quy ước. Tỉ lệ thật ở việc 4." : "Tế bào điển hình như trong sách giáo khoa. Bộ phận vẽ to hơn thật, màu là quy ước khi vẽ. Muốn xem đúng tỉ lệ thì sang việc 4.";
  txt(ctx, foot, g.w / 2, g.h - g.foot / 2 + (small ? 0 : -1), { size: small ? 9 : 11.5, weight: 500, color: "#ffdcb8", align: "center", max: g.w - 10 });
}
/** The sea around the cells. */
function drawSea(ctx, s, g, warm = 0) {
  const a = g.scene;
  ctx.drawImage(still(`sea|${a.w}|${a.h}|${warm}`, a.w, a.h, q => {
    q.fillStyle = slope(q, 0, 0, 0, a.h, warm ? [[0, "#0d4a63"], [1, "#04202f"]] : [[0, "#0e5f6e"], [0.6, "#0a3f52"], [1, "#062838"]]); q.fillRect(0, 0, a.w, a.h);
    for (let i = 0; i < 7; i++) { const x = a.w * (0.02 + i * 0.16), w = a.w * (0.03 + rnd(i, 1) * 0.06); q.fillStyle = slope(q, 0, 0, 0, a.h, [[0, "rgba(190,255,240,.13)"], [1, "rgba(190,255,240,0)"]]); q.beginPath(); q.moveTo(x, 0); q.lineTo(x + w, 0); q.lineTo(x + w - a.w * 0.12, a.h); q.lineTo(x - a.w * 0.16, a.h); q.fill(); }
    if (!warm) for (let i = 0; i < 9; i++) { const x = rnd(i, 11) * a.w, y = rnd(i, 13) * a.h, r = (0.1 + rnd(i, 17) * 0.16) * a.h; q.fillStyle = "rgba(120,220,220,.07)"; oval(q, x, y, r * 1.4, r, rnd(i, 3) * 3); q.fill(); q.strokeStyle = "rgba(160,240,235,.12)"; q.lineWidth = 2; q.stroke(); q.fillStyle = "rgba(160,240,235,.08)"; oval(q, x + r * 0.2, y, r * 0.35); q.fill(); }
  }), a.x, a.y, a.w, a.h);
  const c = s._clock ?? 0;
  for (let i = 0; i < 26; i++) { const x = (rnd(i, 21) * a.w + c * (4 + 6 * rnd(i, 5))) % a.w, y = a.y + ((rnd(i, 23) * a.h - c * (3 + 7 * rnd(i, 6))) % a.h + a.h) % a.h; ctx.fillStyle = `rgba(200,255,245,${0.12 + 0.2 * rnd(i, 9)})`; oval(ctx, x, y, (g.small ? 0.8 : 1.5) * (0.6 + rnd(i, 8))); ctx.fill(); }
}

// ---------- 1. the dive ----------
function drawDive(ctx, s, g) {
  const T = diveT(g, s), { small } = g, a = g.scene, { map } = slideOf(s), out = ease(s._out ?? 0), clock = s._clock ?? 0;
  drawSea(ctx, s, g);
  drawShell(ctx, map, T, {});
  organs(ctx, map, T, { level: s.level, clock });
  const X = T.X(s.x), Y = T.Y(s.y), R = mix(14.5, 9, out) * T.k, L = 19 * T.k * mix(1, 0.8, out), side = s._side ?? 1;
  const bob = 0.5 * Math.sin(clock * 1.7) * T.k, sx = X - side * (R + L * 0.5 + 2 * T.k), sy = Y - 1.5 * T.k + bob, nose = { x: sx + side * L * 0.47, y: sy + L * 0.1 };
  if (out < 1) {
    // darkness with a hole where the lamp shines
    const q = 0.5, w = Math.ceil(a.w * q), h = Math.ceil(a.h * q), c = (s._dark ??= document.createElement("canvas"));
    if (c.width !== w || c.height !== h) { c.width = w; c.height = h; }
    const d = c.getContext("2d");
    d.setTransform(1, 0, 0, 1, 0, 0); d.globalCompositeOperation = "source-over"; d.clearRect(0, 0, w, h);
    d.setTransform(q, 0, 0, q, -a.x * q, -a.y * q);
    d.fillStyle = `rgba(3,20,42,${0.8 * (1 - out)})`; d.fillRect(a.x, a.y, a.w, a.h);
    d.globalCompositeOperation = "destination-out";
    d.fillStyle = grad(d, X, Y, R * 1.32, [[0, "rgba(0,0,0,1)"], [0.7, "rgba(0,0,0,1)"], [1, "rgba(0,0,0,0)"]]); oval(d, X, Y, R * 1.32); d.fill();
    d.fillStyle = "rgba(0,0,0,.55)"; d.beginPath(); d.moveTo(nose.x, nose.y - 2); d.lineTo(X, Y - R * 0.96); d.lineTo(X, Y + R * 0.96); d.lineTo(nose.x, nose.y + 2); d.fill();
    d.fillStyle = grad(d, sx, sy, L * 0.8, [[0, "rgba(0,0,0,.5)"], [1, "rgba(0,0,0,0)"]]); oval(d, sx, sy, L * 0.8); d.fill();
    ctx.drawImage(c, a.x, a.y, a.w, a.h);
    ctx.save(); ctx.beginPath(); ctx.rect(a.x, a.y, a.w, a.h); ctx.clip();
    ctx.fillStyle = slope(ctx, nose.x, nose.y, X, Y, [[0, `rgba(255,243,190,${0.5 * (1 - out)})`], [1, "rgba(255,243,190,0)"]]); ctx.beginPath(); ctx.moveTo(nose.x, nose.y - 2); ctx.lineTo(X, Y - R * 0.96); ctx.lineTo(X, Y + R * 0.96); ctx.lineTo(nose.x, nose.y + 2); ctx.fill();
    ctx.restore();
    ctx.strokeStyle = `rgba(255,238,170,${0.75 * (1 - out)})`; ctx.lineWidth = small ? 1.5 : 2.5; ctx.setLineDash([R * 0.12, R * 0.1]); ctx.lineDashOffset = -clock * 6; oval(ctx, X, Y, R); ctx.stroke(); ctx.setLineDash([]);
  }
  else { ctx.strokeStyle = "rgba(255,255,255,.9)"; ctx.lineWidth = small ? 1.5 : 2.5; ctx.setLineDash([R * 0.2, R * 0.16]); ctx.lineDashOffset = -clock * 6; oval(ctx, X, Y, R); ctx.stroke(); ctx.setLineDash([]); }
  // dwell ring: hold the lamp still and the thing is recognised
  const wait = s._see && s._see !== s.look ? clamp((s._dwell ?? 0) / DWELL, 0, 1) : 0;
  if (wait > 0) { ctx.strokeStyle = GLOW; ctx.lineWidth = small ? 3 : 5; ctx.lineCap = "round"; ctx.beginPath(); ctx.arc(X, Y, R + (small ? 3 : 6), -Math.PI / 2, -Math.PI / 2 + wait * TAU); ctx.stroke(); }
  if (s._new && s._new.t < 1) { ctx.strokeStyle = `rgba(255,233,168,${1 - s._new.t})`; ctx.lineWidth = small ? 3 : 6; oval(ctx, X, Y, R * (1 + s._new.t * 0.7)); ctx.stroke(); }
  if (s._ping) { const px = T.X(s._ping.x), py = T.Y(s._ping.y); for (let i = 0; i < 3; i++) { const u = (s._ping.t * 0.9 + i / 3) % 1; ctx.strokeStyle = `rgba(126,255,214,${(1 - u) * clamp(3 - s._ping.t, 0, 1)})`; ctx.lineWidth = small ? 2 : 3; oval(ctx, px, py, u * 13 * T.k); ctx.stroke(); } }
  for (let i = 0; i < 6; i++) { const u = (clock * 0.55 + i / 6) % 1; ctx.strokeStyle = `rgba(220,255,250,${0.7 * (1 - u)})`; ctx.lineWidth = 1.2; oval(ctx, sx - side * (L * 0.62 + u * L * 0.45), sy - u * L * 0.35 + Math.sin(u * 9 + i) * 2, (small ? 1.2 : 2.6) * (0.6 + u)); ctx.stroke(); }
  drawSub(ctx, sx, sy, L, side >= 0 ? Math.max(side, 0.25) : Math.min(side, -0.25), { paint: s.paint, tilt: clamp((s._vy ?? 0) * 0.006, -0.25, 0.25), clock, mood: s._say?.tone === "bad" ? "sad" : s._say?.tone === "good" ? "happy" : "" });
  if (s._shake > 0) { ctx.fillStyle = `rgba(226,67,47,${0.35 * s._shake})`; ctx.fillRect(a.x, a.y, a.w, a.h); }
  if (s.look && s._see === s.look) tag(ctx, nameOf(s.look, s.level), X, Y - R * (Y - R - g.area.y < 26 ? -1 : 1) - 3, { x: 0, y: g.area.y, w: g.w, h: g.area.h }, { size: small ? 12 : 16, up: Y - R - g.area.y >= 26, fill: "rgba(255,244,222,.96)", ink: INK });
}
function drawDiveDesk(ctx, s, g) {
  const { small } = g, log = logBox(g), ids = found(s), look = s._ask ?? (s.look && ids.includes(s.look) ? s.look : ids.at(-1));
  const box = small ? { x: g.in.x + 172, y: g.in.y, w: g.in.w - 174, h: 58 } : { x: log.x, y: log.y + 56, w: log.w, h: g.in.h - 56 };
  ctx.fillStyle = "#0b3a4c"; rr(ctx, box.x, box.y, box.w, box.h, small ? 8 : 14); ctx.fill();
  if (isSolved(s)) {
    const vain = useless(ids);
    txt(ctx, slideOf(s).name, box.x + (small ? 7 : 16), box.y + (small ? 10 : 20), { size: small ? 11.5 : 16, weight: 800, color: "#9ff0c9", max: box.w - 14 });
    block(ctx, `${vain.length ? `Không giúp gì để phân biệt: ${vain.map(c => midName(c, s.level)).join(", ")} (tế bào nào cũng có).` : ""}`, box.x + (small ? 7 : 16), box.y + (small ? 18 : 34), box.w - (small ? 12 : 30), box.h - (small ? 20 : 38), { size: small ? 10 : 14, weight: 600, color: "#e8f6f4", top: true });
    return;
  }
  if (!look) return block(ctx, "Sổ manh mối còn trống. Chiếu đèn vào một thứ và giữ yên một chút.", box.x + 10, box.y + box.h / 2, box.w - 20, box.h - 8, { size: small ? 10.5 : 15, color: "#e8f6f4" });
  const r = small ? 0 : 34, x = box.x + (small ? 7 : 88);
  if (!small) icon(ctx, look, box.x + 46, box.y + box.h / 2, r);
  txt(ctx, nameOf(look, s.level), x, box.y + (small ? 10 : 22), { size: small ? 11.5 : 16, weight: 800, color: "#ffd98a", max: box.w - (x - box.x) - 6 });
  const tip = look === NO_WALL ? "Ra khỏi màng là gặp ngay nước bên ngoài, không có vỏ cứng nào." : ORGANELLES[look].tip;
  const hint = s._ask ? `Có ở: ${whoHas(look).map(k => CELLS[k].say).join(", ")}.` : tip;
  block(ctx, hint, x, box.y + (small ? 18 : 36), box.w - (x - box.x) - (small ? 5 : 14), box.h - (small ? 20 : 56), { size: small ? 10.5 : 14.5, weight: 600, color: "#e8f6f4", top: true });
  if (!small) txt(ctx, s._ask ? "Chạm lại để xem nó làm việc gì." : "Chạm một manh mối trong sổ để tra: tế bào nào có nó?", x, box.y + box.h - 13, { size: 11.5, weight: 500, color: "#9cc9cf", max: box.w - 100 });
}

// ---------- 2. switch off and repair ----------
const bez = (a, b, c, t) => [(1 - t) ** 2 * a[0] + 2 * t * (1 - t) * b[0] + t * t * c[0], (1 - t) ** 2 * a[1] + 2 * t * (1 - t) * b[1] + t * t * c[1]];
const at = (map, id, i = 0) => { const p = LAYOUT[map].parts.find(q => q[0] === id)?.[1][i]; return p ? [p.x, p.y] : null; };
const DOOR = { animal: [134.5, 46], plant: [70, 5.5] };
const EXIT = { animal: [143, 48], plant: [73, -3] };
function parcel(ctx, x, y, r, sealed) {
  ctx.fillStyle = sealed ? "#ff9cc8" : "#8fc0ff"; ctx.strokeStyle = sealed ? "#a01f63" : "#234fa8"; ctx.lineWidth = r * 0.2; oval(ctx, x, y, r); ctx.fill(); ctx.stroke();
  ctx.strokeStyle = "#5a2d12"; ctx.lineWidth = r * 0.26; ctx.lineCap = "round"; ctx.beginPath(); ctx.moveTo(x - r * 0.45, y + r * 0.1); ctx.quadraticCurveTo(x - r * 0.1, y - r * 0.6, x + r * 0.1, y); ctx.quadraticCurveTo(x + r * 0.3, y + r * 0.5, x + r * 0.5, y - r * 0.2); ctx.stroke();
}
function spark(ctx, x, y, r) {
  ctx.fillStyle = "rgba(255,240,150,.35)"; oval(ctx, x, y, r * 1.5); ctx.fill(); ctx.fillStyle = "#ffd52e"; ctx.strokeStyle = "#a15c00"; ctx.lineWidth = r * 0.2;
  ctx.beginPath(); for (const [a, b] of [[0.2, -1], [-0.6, 0.15], [-0.05, 0.15], [-0.25, 1], [0.6, -0.2], [0.05, -0.2]]) ctx.lineTo(x + a * r, y + b * r); ctx.closePath(); ctx.fill(); ctx.stroke();
}
function sugar(ctx, x, y, r) { ctx.fillStyle = "#fff"; ctx.strokeStyle = "#1f7a34"; ctx.lineWidth = r * 0.26; ctx.beginPath(); for (let i = 0; i < 6; i++) ctx.lineTo(x + r * Math.cos((i / 6) * TAU), y + r * Math.sin((i / 6) * TAU)); ctx.closePath(); ctx.fill(); ctx.stroke(); }
function junk(ctx, x, y, r, i) { ctx.save(); ctx.translate(x, y); ctx.rotate(i * 1.3); ctx.fillStyle = ["#8a7a63", "#6f6757", "#a08a68"][i % 3]; ctx.strokeStyle = "#40382c"; ctx.lineWidth = r * 0.18; ctx.beginPath(); for (let j = 0; j < 7; j++) { const u = (j / 7) * TAU, q = r * (0.7 + 0.45 * rnd(i, j)); ctx.lineTo(q * Math.cos(u), q * Math.sin(u)); } ctx.closePath(); ctx.fill(); ctx.stroke(); ctx.beginPath(); ctx.moveTo(-r * 0.4, -r * 0.1); ctx.lineTo(r * 0.1, r * 0.2); ctx.lineTo(r * 0.4, -r * 0.2); ctx.stroke(); ctx.restore(); }

/** The living cell at work; how busy each stream is comes straight from the gauges. */
function drawWork(ctx, s, g, T) {
  const cell = cellNow(s), map = cell, v = s._v, clock = s._clock ?? 0, off = offNow(s), k = T.k, u = g.small ? 1.25 : 1;
  const put = (f, p, r, ...rest) => f(ctx, T.X(p[0]), T.Y(p[1]), r * k * u, ...rest);
  const er = at(map, "luoi-noi-chat"), golgi = at(map, "bo-may-golgi"), door = DOOR[cell], exit = EXIT[cell], nuc = at(map, "nhan");
  // light and sugar
  if (cell === "plant") {
    const leaves = LAYOUT.plant.parts.find(p => p[0] === "luc-lap")[1], mito = LAYOUT.plant.parts.find(p => p[0] === "ti-the")[1];
    ctx.save(); ctx.beginPath(); ctx.rect(0, g.area.y, g.w, g.area.h); ctx.clip();
    for (const [i, p] of leaves.entries()) { ctx.fillStyle = slope(ctx, 0, T.Y(-4), 0, T.Y(p.y), [[0, "rgba(255,240,140,.55)"], [1, "rgba(255,240,140,.06)"]]); ctx.beginPath(); ctx.moveTo(T.X(p.x + 12 - 3), g.area.y); ctx.lineTo(T.X(p.x + 12 + 6), g.area.y); ctx.lineTo(T.X(p.x + 5), T.Y(p.y)); ctx.lineTo(T.X(p.x - 5), T.Y(p.y)); ctx.fill(); void i; }
    ctx.restore();
    const routes = [[1, 0], [2, 0], [3, 2], [4, 3], [2, 2], [3, 3]];
    routes.forEach(([a, b], i) => { const t = (clock * 0.22 + i * 0.37) % 1; if (rnd(i + Math.floor(clock * 0.22 + i * 0.37), 4) > v.sugar) return; const p = leaves[a], q = mito[b]; put(sugar, bez([p.x, p.y], [(p.x + q.x) / 2 + 4, (p.y + q.y) / 2 - 4], [q.x, q.y], t), 1.35); });
  }
  // messages from the nucleus
  if (off !== "nhan") for (let i = 0; i < 2; i++) { const t = (clock * 0.25 + i / 2) % 1, p = bez(nuc, [(nuc[0] + er[0]) / 2, nuc[1] - 16], er, t); ctx.strokeStyle = "#6a3fd0"; ctx.lineWidth = 0.7 * k * u; ctx.lineCap = "round"; ctx.beginPath(); for (let j = 0; j < 9; j++) ctx.lineTo(T.X(p[0] + (j - 4) * 0.75), T.Y(p[1] + 0.8 * Math.sin(j * 1.5 + clock * 6))); ctx.stroke(); }
  // parcels: made on the ER, packed by the Golgi, sent out through the membrane
  const busy = (n, share) => rnd(n, 7) < share;
  if (off !== "luoi-noi-chat") for (let i = 0; i < 3; i++) { const q = clock * 0.3 + i / 3, t = q % 1; if (busy(Math.floor(q) * 3 + i, v.protein) && t < 1 - 0.55 * v.bags) put(parcel, bez(er, [(er[0] + golgi[0]) / 2, er[1] - 9], golgi, t), 1.9, false); }
  const pile = Math.round(clamp(v.bags, 0, 1) * 9);
  for (let i = 0; i < pile; i++) put(parcel, [golgi[0] - (cell === "animal" ? 7.5 : 0) + ((i % 3) - 1) * 3.3 + (cell === "plant" ? -6.5 : 0), golgi[1] + (cell === "animal" ? 0 : 1) + (Math.floor(i / 3) - 1) * 3.5 + Math.sin(clock * 2 + i) * 0.2], 1.9, false);
  for (let i = 0; i < 3; i++) { const q = clock * 0.3 + i / 3 + 0.15, t = q % 1; if (!busy(Math.floor(q) * 3 + i + 40, v.export)) continue; const p = t < 0.72 ? bez(golgi, [(golgi[0] + door[0]) / 2, golgi[1] + (cell === "animal" ? 9 : -6)], door, t / 0.72) : [mix(door[0], exit[0], (t - 0.72) / 0.28), mix(door[1], exit[1], (t - 0.72) / 0.28)]; ctx.globalAlpha = t > 0.9 ? (1 - t) * 10 : 1; put(parcel, p, 1.9, true); ctx.globalAlpha = 1; }
  // energy
  const mitos = LAYOUT[map].parts.find(p => p[0] === "ti-the")[1], users = cell === "animal" ? [er, golgi, at(map, "lysosome"), [120, 60]] : [er, golgi, [120, 30], [46, 71]];
  for (let i = 0; i < 12; i++) { const q = clock * 0.42 + i * 0.29, t = q % 1, n = Math.floor(q) * 12 + i; if (rnd(n, 11) > v.energy * 0.95) continue; const m = mitos[i % mitos.length], to = users[(i * 5 + (i >> 2)) % users.length]; ctx.globalAlpha = Math.min(1, 5 * t, 5 * (1 - t)); put(spark, bez([m.x, m.y], [(m.x + to[0]) / 2 + 5, (m.y + to[1]) / 2 - 7], to, t), 1.7); ctx.globalAlpha = 1; }
  // waste
  if (cell === "animal") {
    const spotsAt = [[47, 58], [52, 62.5], [70, 58], [76, 67], [74, 73.5], [98, 58], [103, 66], [44, 28], [70, 22], [90, 13], [112, 37.5], [31, 17], [20, 54], [56, 72]], n = Math.round(clamp(v.trash, 0, 1) * 14);
    for (let i = 0; i < n; i++) put(junk, [spotsAt[i][0] + 0.3 * Math.sin(clock + i), spotsAt[i][1] + 0.3 * Math.cos(clock * 0.8 + i)], 2.5, i);
    const lys = at(map, "lysosome");
    if (v.clean > 0.1) { const speed = 0.12 + 0.18 * v.clean, t = (clock * speed) % 1; ctx.globalAlpha = 1 - clamp((t - 0.75) * 4, 0, 1); put(junk, [mix(48, lys[0], t), mix(74, lys[1], t)], 2.1 * (1 - 0.5 * t), Math.floor(clock * speed)); ctx.globalAlpha = 1; }
  }
  // the gate: chosen molecules pass at the channels, or anything anywhere when the membrane leaks
  const rim = ring(map, 1.5), leak = 1 - v.gate;
  for (let i = 0; i < 10; i++) {
    const wild = i % 10 < leak * 9 && off === "mang-sinh-chat", t = (clock * (wild ? 0.7 : 0.25 * v.gate) + i * 0.31) % 1, [x, y, c, sn] = rim[Math.floor((wild ? rnd(i, Math.floor(clock * 0.7 + i * 0.31)) : (i + 0.5) / 10) * (rim.length - 1))], dir = i % 2 ? 1 : -1, d = (t - 0.5) * 16 * dir;
    ctx.globalAlpha = Math.sin(Math.PI * t) * (cell === "plant" && !wild ? 0.7 : 1); ctx.fillStyle = wild ? ["#ff7a59", "#ffd52e", "#5fd2ff", "#fff"][i % 4] : dir > 0 ? "#dfe7ea" : "#59d98a"; oval(ctx, T.X(x + c * d), T.Y(y + sn * d), 0.95 * k * u); ctx.fill(); ctx.globalAlpha = 1;
  }
}
function drawFix(ctx, s, g) {
  drawSea(ctx, s, g);
  const T = wholeT(g), cell = cellNow(s), off = offNow(s), show = s.ward === 0 ? off : "", v = s._v, clock = s._clock ?? 0, { small } = g;
  // the plant cell changes shape when it loses its wall or its turgor
  let mainOff = show, vac = 1;
  if (cell === "plant" && v.shape < 0.97) {
    const q = clamp((1 - v.shape) / 0.75, 0, 1), form = off === "thanh-te-bao" ? "round" : "limp";
    ctx.save(); ctx.globalAlpha = 1 - q; if (q < 1) drawShell(ctx, cell, T, { off: mainOff }); ctx.globalAlpha = q; drawShell(ctx, cell, T, { form, wall: off !== "thanh-te-bao", off: mainOff }); ctx.restore();
    if (off === "khong-bao") vac = 1 - 0.55 * q;
  } else drawShell(ctx, cell, T, { off: mainOff });
  organs(ctx, cell, T, { clock, off: show, vac, pop: s._fix });
  drawWork(ctx, s, g, T);
  const area = { x: 0, y: g.area.y, w: g.w, h: g.area.h };
  const mark = (id, color, name) => {
    ctx.strokeStyle = color; ctx.lineWidth = small ? 2 : 3.5; ctx.setLineDash([6, 5]); ctx.lineDashOffset = -clock * 14;
    const parts = LAYOUT[cell].parts.find(p => p[0] === id)?.[1];
    let x, y;
    if (parts) { for (const p of parts) { oval(ctx, T.X(p.x), T.Y(p.y), (p.rx + 1.6) * T.k, (p.ry + 1.6) * T.k, p.rot); ctx.stroke(); } x = T.X(parts[0].x); y = T.Y(parts[0].y - Math.max(parts[0].ry, parts[0].rx * Math.abs(Math.sin(parts[0].rot))) - 2); }
    else { const i = LAYOUT[cell].layers.findIndex(l => l[0] === id); ctx.beginPath(); trace(ctx, ring(cell, i ? LAYOUT[cell].layers[0][1] + 1.5 : 1.5).map(p => [T.X(p[0]), T.Y(p[1])])); ctx.stroke(); x = g.w / 2; y = T.Y(i || cell === "animal" ? 14 : 12); }
    ctx.setLineDash([]);
    if (name) tag(ctx, name, x, y, area, { size: small ? 11.5 : 15, fill: color === "#fff" ? "rgba(20,14,30,.86)" : color, ink: color === GLOW ? INK : "#fff" });
  };
  if (show) mark(show, "#e2432f", `${nameOf(show)}: tắt`);
  else if (s.pick) mark(s.pick, GLOW, nameOf(s.pick));
  else if (s._hot && s._hot !== "te-bao-chat" && switches(cell).includes(s._hot)) mark(s._hot, "#fff", nameOf(s._hot));
  if (s._shake > 0) { ctx.fillStyle = `rgba(226,67,47,${0.4 * s._shake})`; ctx.fillRect(0, g.scene.y, g.w, g.scene.h); }
  if (s._fix) { const p = at(cell, s._fix.id) ?? [70, 42], t = s._fix.t; if (t < 1.4) for (let i = 0; i < 12; i++) { const u = (i / 12) * TAU, d = (6 + t * 16) * T.k; ctx.globalAlpha = 1 - t / 1.4; spark(ctx, T.X(p[0]) + d * Math.cos(u), T.Y(p[1]) + d * Math.sin(u), 2 * T.k); ctx.globalAlpha = 1; } }
}
const GAUGE_PIC = {
  energy: (c, x, y, r) => spark(c, x, y, r), sugar: (c, x, y, r) => sugar(c, x, y, r * 0.8),
  protein: (c, x, y, r) => icon(c, "ribosome", x, y, r), export: (c, x, y, r) => parcel(c, x, y, r * 0.85, true), clean: (c, x, y, r) => icon(c, "lysosome", x, y, r * 0.85),
  shape: (c, x, y, r) => { c.fillStyle = "#7db445"; c.strokeStyle = "#e9ffd0"; c.lineWidth = r * 0.22; rr(c, x - r * 0.85, y - r * 0.65, r * 1.7, r * 1.3, r * 0.3); c.fill(); c.stroke(); }, gate: (c, x, y, r) => icon(c, "mang-sinh-chat", x, y, r),
};
function drawDial(ctx, s, g, d) {
  const { small } = g, v = clamp(s._v[d.id], 0, 1), lv = levelOf(s._v[d.id]), color = { ok: "#3ddc97", weak: "#ffb938", stop: "#ff5d4a" }[lv], choose = !s.ward && s.pick && !s.off, cx = d.x + d.w / 2, r = small ? Math.min(14, d.w * 0.27) : Math.min(38, d.w * 0.42), cy = d.y + (small ? 15 : 46);
  const over = s._over && inBox(s._over, d) && !s._drag;
  if (choose || s.guessGauge === d.id) { ctx.fillStyle = s.guessGauge === d.id ? "rgba(243,178,74,.4)" : `rgba(255,233,168,${0.13 + 0.09 * Math.sin((s._clock ?? 0) * 4)})`; rr(ctx, d.x + 1, d.y - 2, d.w - 2, d.h + (small ? 3 : 2), small ? 7 : 12); ctx.fill(); if (over) { ctx.strokeStyle = GLOW; ctx.lineWidth = 2; ctx.stroke(); } }
  ctx.fillStyle = "#0c2733"; oval(ctx, cx, cy, r + (small ? 2 : 4)); ctx.fill(); ctx.strokeStyle = BRASS; ctx.lineWidth = small ? 1.6 : 3; ctx.stroke();
  const A = Math.PI * 0.8, B = Math.PI * 2.2; ctx.lineCap = "butt"; ctx.lineWidth = small ? 3 : 7;
  for (const [a, b, c] of [[0, 0.06, "#ff5d4a"], [0.06, 0.75, "#ffb938"], [0.75, 1, "#3ddc97"]]) { ctx.strokeStyle = c; ctx.globalAlpha = 0.4; ctx.beginPath(); ctx.arc(cx, cy, r * 0.84, mix(A, B, a), mix(A, B, b)); ctx.stroke(); }
  ctx.globalAlpha = 1; ctx.strokeStyle = color; ctx.beginPath(); ctx.arc(cx, cy, r * 0.84, A, mix(A, B, Math.max(0.02, v))); ctx.stroke();
  GAUGE_PIC[d.id](ctx, cx, cy + r * 0.42, r * 0.27);
  const u = mix(A, B, v) + 0.02 * Math.sin((s._clock ?? 0) * 9 + d.x) * v; ctx.strokeStyle = "#fff"; ctx.lineWidth = small ? 1.6 : 3; ctx.lineCap = "round"; ctx.beginPath(); ctx.moveTo(cx, cy); ctx.lineTo(cx + r * 0.7 * Math.cos(u), cy + r * 0.7 * Math.sin(u)); ctx.stroke(); ctx.fillStyle = "#fff"; oval(ctx, cx, cy, small ? 1.8 : 4); ctx.fill();
  txt(ctx, GAUGES[d.id].name, cx, d.y + (small ? 38 : 104), { size: small ? 9.5 : 13, weight: 700, color: CREAM, align: "center", max: d.w - 3 });
  if (!small) txt(ctx, LEVEL_WORD[lv], cx, d.y + 124, { size: 13, weight: 800, color, align: "center" });
}
function drawFixDesk(ctx, s, g) {
  const { small } = g, b = infoBox(s, g), cell = cellNow(s);
  for (const d of dials(s, g)) drawDial(ctx, s, g, d);
  ctx.fillStyle = "#0b3a4c"; rr(ctx, b.x, b.y, b.w, b.h, small ? 8 : 14); ctx.fill();
  const x = b.x + (small ? 7 : 14), w = b.w - (small ? 14 : 28), btn = small ? 0 : 42;
  if (s.off && s._since < 99 && s._since >= 0 || s.off) {
    const links = explain(cell, s.off), n = s._since >= 99 ? links.length : Math.min(links.length, 1 + Math.floor(s._since / 1.5));
    // cause to effect, one link after another
    block(ctx, links.slice(0, n).map((l, i) => `${i ? "→ " : ""}${l.t}`).join(" "), x, b.y + (small ? 4 : 11), small ? w - 66 : w, b.h - btn - (small ? 7 : 18), { size: small ? 10.5 : 14, weight: 600, color: "#f3fbfa", top: true });
  } else if (s.pick) {
    txt(ctx, nameOf(s.pick), x, b.y + (small ? 11 : 20), { size: small ? 11.5 : 16, weight: 800, color: "#ffd98a", max: small ? w - 116 : w });
    block(ctx, ORGANELLES[s.pick].tip, x, b.y + (small ? 18 : 34), small ? w - 118 : w, b.h - btn - (small ? 20 : 38), { size: small ? 10.5 : 14, weight: 600, color: "#e8f6f4", top: true });
  } else if (isCured(s)) block(ctx, `Khi ${midName(caseOf(s).off)} hỏng: ` + explain(caseOf(s).cell, caseOf(s).off).map((l, i) => `${i ? "→ " : ""}${l.t}`).join(" "), x, b.y + (small ? 4 : 11), small ? w - 104 : w, b.h - btn - (small ? 7 : 18), { size: small ? 10.5 : 14, weight: 600, color: "#d7ffe9", top: true });
  else block(ctx, s.ward ? "Nhìn kim đồng hồ và dòng hàng trong tế bào, rồi chạm vào bộ phận em nghi. Mỗi ca chỉ có một bộ phận hỏng." : "Mỗi đồng hồ đo một việc của tế bào. Tắt từng bộ phận một, việc nào cần nó sẽ yếu hoặc ngừng.", x, b.y + b.h / 2, w, b.h - 8, { size: small ? 11 : 14.5, weight: 600, color: "#e8f6f4" });
}

// ---------- 3. build ----------
function mould(ctx, s, g, T) {
  const map = s.build, pts = ring(map, 0).map(p => [T.X(p[0]), T.Y(p[1])]);
  ctx.fillStyle = "rgba(200,240,255,.08)"; ctx.beginPath(); trace(ctx, pts); ctx.fill();
  ctx.strokeStyle = s._drag?.id && s._inside ? GLOW : "rgba(214,246,255,.75)"; ctx.lineWidth = g.small ? 2 : 3.5; ctx.setLineDash([g.small ? 6 : 11, g.small ? 5 : 9]); ctx.stroke(); ctx.setLineDash([]);
}
const layersOf = (s, kind) => { const on = placed(s, kind); return { wall: on.includes("thanh-te-bao"), membrane: on.includes("mang-sinh-chat"), cytoplasm: on.includes("te-bao-chat") }; };
function drawBuild(ctx, s, g) {
  drawSea(ctx, s, g);
  const T = wholeT(g), kind = s.build, on = placed(s), clock = s._clock ?? 0, { small } = g, turn = s.turn;
  if (Math.abs(turn) > 0.5 && isBuilt(s)) { const k = T.k * (1 - 0.17 * Math.min(1, Math.abs(turn) / 40)); drawTurned(ctx, s, { k, sk: T.k, X: x => g.w / 2 + (x - 70) * k, Y: y => T.Y(42) + (y - 42) * k }, kind, turn); }
  else {
    if (!isBuilt(s)) mould(ctx, s, g, T);
    drawShell(ctx, kind, T, layersOf(s, kind));
    organs(ctx, kind, T, { level: s.level, only: on, clock, pop: s._pop });
  }
  if (s._pop && s._pop.t < 0.7 && ["thanh-te-bao", "mang-sinh-chat", "te-bao-chat"].includes(s._pop.id)) { ctx.strokeStyle = `rgba(255,233,168,${1 - s._pop.t / 0.7})`; ctx.lineWidth = (small ? 5 : 10) * (1 - s._pop.t); ctx.beginPath(); trace(ctx, ring(kind, -1 - s._pop.t * 5).map(p => [T.X(p[0]), T.Y(p[1])])); ctx.stroke(); }
  if (!on.length && !pending(s) && !s._drag) txt(ctx, "Khuôn trống: kéo bộ phận vào đây", T.X(LAYOUT[kind].body.cx), T.Y(42), { size: small ? 13 : 20, weight: 700, color: "rgba(224,248,255,.85)", align: "center" });
  if (isBuilt(s) && s.guessFlat !== "none" && !s._drag) { const y = g.scene.y + g.scene.h - (small ? 9 : 16); ctx.globalAlpha = 0.9; txt(ctx, "◂ kéo ngang để xoay ▸", g.w / 2, y, { size: small ? 11 : 15, weight: 700, color: "#fff", align: "center", halo: "rgba(4,28,40,.8)" }); ctx.globalAlpha = 1; }
  if (s._hot && on.includes(s._hot) && !s._drag && Math.abs(turn) < 0.5) tag(ctx, nameOf(s._hot, s.level), s._over.x, s._over.y - 12, { x: 0, y: g.area.y, w: g.w, h: g.area.h }, { size: small ? 11.5 : 14 });
}
/** The finished cell turned about its upright axis: a solid body with parts at different depths. */
function drawTurned(ctx, s, T, kind, turn) {
  const { body, layers } = LAYOUT[kind], a = (turn * Math.PI) / 180, skin = SKIN[kind], half = turnedHalf(body, turn), cx = T.X(body.cx), cy = T.Y(body.cy), k = T.k, c = Math.cos(a), n = Math.sin(a), inner = layers.at(-1)[1], hasWall = layers.length > 1;
  const box = body.kind === "rrect" && body.r !== body.b, tilt = 0.16 * Math.abs(n), dz = bodyDepth(body), edge = hasWall ? skin.wall : ["#ffd48a", "#e79a3c", "#a75c10"];
  const parts = [];
  for (const [id, list] of mapParts(kind, s.level)) list.forEach((p, i) => { if (id === "roi") return; const q = turned(body, p.x, p.y, depthOf(kind, id, i), turn); parts.push({ id, p, x: q.x, y: p.y + q.z * tilt, z: q.z }); });
  parts.sort((u, v) => u.z - v.z);
  const flag = has(kind, "roi") && s.level === "full" ? LAYOUT[kind].parts.find(p => p[0] === "roi")[1][0] : null;
  if (flag) { ctx.save(); ctx.translate(T.X(body.cx + (flag.x - body.cx) * c), T.Y(flag.y)); ctx.scale(k * Math.max(0.3, c), k); P.roi(ctx, flag.rx, flag.ry * 0.75, s._clock ?? 0); ctx.restore(); }
  const shape = d => {
    if (!box) { ctx.beginPath(); if (body.kind === "ellipse") ctx.ellipse(cx, cy, (half - d) * k, (body.b - d) * k, 0, 0, TAU); else ctx.roundRect(cx - (half - d) * k, cy - (body.b - d) * k, 2 * (half - d) * k, 2 * (body.b - d) * k, (body.b - d) * k); return; }
  };
  const corner = (sx, sy, sz, d) => { const X = sx * (body.a - d), Z = sz * (dz - d); return [cx + (X * c + Z * n) * k, cy + (sy * (body.b - d) + (Z * c - X * n) * tilt) * k]; };
  const face = (list, fill, line) => { ctx.beginPath(); list.forEach((p, i) => ctx[i ? "lineTo" : "moveTo"](...p)); ctx.closePath(); ctx.fillStyle = fill; ctx.fill(); if (line) { ctx.strokeStyle = line; ctx.lineWidth = 1.2 * k; ctx.lineJoin = "round"; ctx.stroke(); } };
  if (box) {
    const sd = n > 0 ? -1 : 1; // the side face that turns towards the viewer
    face([corner(-1, -1, -1, 0), corner(1, -1, -1, 0), corner(1, 1, -1, 0), corner(-1, 1, -1, 0)], skin.lo, edge[2]);
    face([corner(-1, 1, -1, 0), corner(1, 1, -1, 0), corner(1, 1, 1, 0), corner(-1, 1, 1, 0)], edge[1], edge[2]);
    face([corner(-sd, -1, -1, 0), corner(-sd, -1, 1, 0), corner(-sd, 1, 1, 0), corner(-sd, 1, -1, 0)], skin.mid, edge[2]);
    face([corner(-1, -1, 1, 5), corner(1, -1, 1, 5), corner(1, 1, 1, 5), corner(-1, 1, 1, 5)], "rgba(238,251,208,.55)");
    drawDeep(ctx, T, parts);
    face([corner(-1, -1, -1, 0), corner(1, -1, -1, 0), corner(1, -1, 1, 0), corner(-1, -1, 1, 0)], "rgba(190,226,130,.5)", edge[1]);
    face([corner(sd, -1, -1, 0), corner(sd, -1, 1, 0), corner(sd, 1, 1, 0), corner(sd, 1, -1, 0)], "rgba(150,200,90,.42)", edge[1]);
    ctx.beginPath(); [corner(-1, -1, 1, 0), corner(1, -1, 1, 0), corner(1, 1, 1, 0), corner(-1, 1, 1, 0)].forEach((p, i) => ctx[i ? "lineTo" : "moveTo"](...p)); ctx.closePath(); ctx.strokeStyle = edge[1]; ctx.lineWidth = 3.4 * k; ctx.lineJoin = "round"; ctx.stroke(); ctx.strokeStyle = edge[0]; ctx.lineWidth = 1.2 * k; ctx.stroke();
  } else {
    if (hasWall) { shape(0); ctx.fillStyle = slope(ctx, 0, cy - body.b * k, 0, cy + body.b * k, [[0, edge[0]], [0.5, edge[1]], [1, edge[2]]]); ctx.fill(); }
    shape(hasWall ? layers[0][1] : 0); ctx.fillStyle = "#e79a3c"; ctx.fill();
    shape(inner); ctx.fillStyle = grad(ctx, cx - half * 0.3 * k, cy - body.b * 0.35 * k, half * 1.25 * k, [[0, skin.hi], [0.5, skin.mid], [1, skin.lo]]); ctx.fill();
    ctx.save(); shape(inner); ctx.clip(); drawDeep(ctx, T, parts); ctx.restore();
    // a glassy dome over it all
    shape(0); ctx.fillStyle = grad(ctx, cx - half * 0.35 * k, cy - body.b * 0.5 * k, half * 1.5 * k, [[0, "rgba(255,255,255,.42)"], [0.35, "rgba(255,255,255,.06)"], [0.8, "rgba(60,20,40,.08)"], [1, "rgba(60,20,40,.42)"]]); ctx.fill();
  }
}
function drawDeep(ctx, T, parts) {
  const far = Math.max(1, ...parts.map(p => Math.abs(p.z)));
  for (const q of parts) { const near = 1 + 0.16 * (q.z / far); ctx.save(); ctx.globalAlpha = 0.72 + 0.28 * ((q.z / far + 1) / 2); ctx.translate(T.X(q.x), T.Y(q.y)); ctx.rotate(q.p.rot); stamp(ctx, q.id, q.p.rx, q.p.ry, T.sk, { size: (near * T.k) / T.sk }); ctx.restore(); }
}
function drawBuildDesk(ctx, s, g) {
  if (pending(s)) return drawAsk(ctx, s, g);
  const { small } = g, on = placed(s), done = isBuilt(s), all = crates(s, g), clock = s._clock ?? 0;
  for (const c of all) {
    const used = on.includes(c.id), lifted = s._drag?.id === c.id, over = s._over && inBox(s._over, c) && !s._drag, no = s._no?.id === c.id, w = c.w - (small ? 3 : 5), x = c.x + (c.w - w) / 2 + (no ? Math.sin(s._no.t * 40) * 3 * (1 - s._no.t / 0.6) : 0);
    let fill = used ? "#5b7f74" : over ? "#fff" : "#f3e3c6", ringC = "";
    if (s.other !== "none") { const a = has(s.build, c.id), b = has(s.other, c.id); fill = a && b ? "#ffe39a" : a ? "#a9ecc4" : b ? "#b9d4ff" : "#6a5b52"; ringC = a && b ? "#c98a12" : a ? GOOD : b ? "#3467c9" : ""; }
    ctx.fillStyle = "rgba(0,0,0,.3)"; rr(ctx, x, c.y + 2, w, c.h - 2, small ? 6 : 11); ctx.fill(); ctx.fillStyle = fill; rr(ctx, x, c.y, w, c.h - 2, small ? 6 : 11); ctx.fill();
    if (ringC) { ctx.strokeStyle = ringC; ctx.lineWidth = 2; ctx.stroke(); }
    ctx.save(); if (lifted || (used && s.other === "none") || (s.other !== "none" && !has(s.build, c.id) && !has(s.other, c.id))) ctx.globalAlpha = 0.35; icon(ctx, c.id, x + w / 2, c.y + c.h / 2 - 1, Math.min(w, c.h - 2) * 0.41); ctx.restore();
    if (used && s.other === "none") { ctx.fillStyle = GOOD; oval(ctx, x + w - (small ? 7 : 12), c.y + (small ? 7 : 12), small ? 5.5 : 9); ctx.fill(); tick(ctx, x + w - (small ? 7 : 12), c.y + (small ? 7 : 12), small ? 4.5 : 7); }
    if (over || lifted) s._crate = c;
  }
  const y = all.at(-1).y + all.at(-1).h + (small ? 0 : 6), tip = s._over && !done ? all.find(c => inBox(s._over, c)) : null;
  if (s.other !== "none") {
    const names = [["Cả hai đều có", "#ffe39a"], [`chỉ ${CELLS[s.build].say}`, "#a9ecc4"], [`chỉ ${CELLS[s.other].say}`, "#b9d4ff"]], size = small ? 9.5 : 13; let x = g.in.x + 2;
    if (!small || all.at(-1).y + all.at(-1).h < g.in.y + 60) for (const [t, c] of names) { ctx.fillStyle = c; oval(ctx, x + 5, y + 9, small ? 3.5 : 6); ctx.fill(); txt(ctx, t, x + (small ? 11 : 16), y + 9.5, { size, weight: 600, color: CREAM }); x += ctx.measureText(t).width + (small ? 20 : 34); }
  } else if (!done) {
    const text = tip ? `${nameOf(tip.id, s.level)}: ${low(ORGANELLES[tip.id].tip)}` : `Đã lắp ${on.length} bộ phận, còn thiếu ${needed(s.build, s.level).length - on.length}. Cầm một món lên để biết nó là gì.`;
    block(ctx, text, g.w / 2, small ? y + (g.in.y + g.in.h - y) / 2 + 1 : y + 30, g.in.w - 6, small ? g.in.y + g.in.h - y : 56, { size: small ? 11 : 16, weight: 600, color: tip ? "#ffe39a" : CREAM, align: "center" });
  }
  void clock;
}
const low = t => (/^(DNA|ATP)/.test(t) ? t : t[0].toLowerCase() + t.slice(1));
function drawAsk(ctx, s, g) {
  const ask = pending(s), { small } = g, h = g.in.h - (small ? 42 : 72);
  block(ctx, ask.text, g.w / 2, g.in.y + h / 2 + (small ? 1 : 4), g.in.w - (small ? 10 : 80), h, { size: small ? 14 : 22, weight: 700, color: "#ffe9c4", align: "center" });
}

// ---------- 4. real sizes: every coordinate below is in micrometres ----------
function germ(ctx, x, y, l, w, { alpha = 1 } = {}) { // a rod, l × w px
  ctx.save(); ctx.translate(x, y); ctx.globalAlpha *= alpha;
  ctx.fillStyle = slope(ctx, 0, -w / 2, 0, w / 2, [[0, "#d3b2ea"], [1, "#6f4699"]]); rr(ctx, -l / 2, -w / 2, l, w, w / 2); ctx.fill();
  if (l > 7) {
    const e = Math.max(0.8, w * 0.09); ctx.fillStyle = slope(ctx, 0, -w / 2, 0, w / 2, [[0, "#d9ebff"], [1, "#7aa2ea"]]); rr(ctx, -l / 2 + e, -w / 2 + e, l - 2 * e, w - 2 * e, w / 2); ctx.fill();
    if (l > 16) { ctx.strokeStyle = DNA; ctx.lineWidth = Math.max(0.7, w * 0.035); ctx.lineJoin = "round"; ctx.beginPath(); for (let i = 0; i <= 120; i++) { const t = (i / 120) * TAU; ctx.lineTo(l * 0.29 * (0.7 * Math.cos(t) + 0.4 * Math.cos(6 * t + 1)), w * 0.25 * (0.7 * Math.sin(t) + 0.5 * Math.sin(5 * t))); } ctx.closePath(); ctx.stroke(); }
    ctx.fillStyle = "rgba(255,255,255,.45)"; oval(ctx, -l * 0.1, -w * 0.31, l * 0.24, w * 0.05); ctx.fill();
  }
  ctx.restore();
}
function measure(ctx, x1, x2, y, text, small, box, up = true, color = "#ffe9a8") {
  ctx.strokeStyle = color; ctx.lineWidth = small ? 1.4 : 2.2; ctx.beginPath(); ctx.moveTo(x1, y); ctx.lineTo(x2, y); for (const x of [x1, x2]) { ctx.moveTo(x, y - (small ? 3 : 6)); ctx.lineTo(x, y + (small ? 3 : 6)); } ctx.stroke();
  tag(ctx, text, (x1 + x2) / 2, y + (small ? 3 : 6) * (up ? -1 : 1), box, { size: small ? 10.5 : 14, fill: "rgba(4,28,40,.88)", ink: color, up });
}
/** Mitochondria of the animal cell, away from the nucleus, the row of bacteria and the measuring corner. */
const crowd = new Map();
function scatter(D) {
  if (crowd.has(D)) return crowd.get(D);
  const R = D / 2, nuc = nucleusAt(D), out = [];
  for (let i = 0; i < 400 && out.length < D * 0.7; i++) {
    const r = (R - 1.7) * Math.sqrt(rnd(i, 31)), u = rnd(i, 37) * TAU, x = r * Math.cos(u), y = r * Math.sin(u);
    if (Math.hypot(x - nuc.x, y - nuc.y) < 4.6 || Math.abs(y) < 1.9 || (x < -R + 6.6 && y < 0 && y > -3.6) || out.some(p => Math.hypot(p.x - x, p.y - y) < 2.6)) continue;
    out.push({ x, y, rot: rnd(i, 41) * TAU });
  }
  crowd.set(D, out);
  return out;
}
const nucleusAt = D => { const d = Math.min(4.4, Math.max(0, D / 2 - 3.5)); return { x: d * 0.62, y: -d * 0.78 }; };
/** Organelles of the plant cell in real size, laid along its walls. */
function plantParts(P) {
  const H = P * 0.62, out = [], list = [];
  const n = Math.max(1, Math.floor((P - 5) / 7.5)), m = Math.max(0, Math.floor((H - 9) / 7.5));
  for (let i = 0; i < n; i++) for (const y of [1.9, H - 1.9]) list.push({ x: 2.5 + ((i + 0.5) * (P - 5)) / n, y, rot: 0 });
  for (let i = 0; i < m; i++) for (const x of [1.9, P - 1.9]) list.push({ x, y: 4.5 + ((i + 0.5) * (H - 9)) / m, rot: Math.PI / 2 });
  list.forEach((p, i) => out.push({ ...p, id: i % 3 === 2 && i ? "ti-the" : "luc-lap" }));
  return out;
}
function drawScale(ctx, s, g) {
  drawSea(ctx, s, g, 1);
  const T = scaleT(g, s), { k } = T, { small } = g, D = s.animal, R = D / 2, Pl = s.plant, H = Pl * 0.62, box = { x: 0, y: g.area.y, w: g.w, h: g.area.h }, clock = s._clock ?? 0;
  const nice = [100, 50, 20, 10, 5, 2, 1, 0.5, 0.2, 0.1].find(v => v * k <= g.w * 0.24) ?? 0.1, bx = small ? 8 : 20, by = g.desk.y - (small ? 9 : 18);
  taken = [{ x: 0, y: by - (small ? 17 : 26), w: bx + Math.max(48, nice * k + 10), h: 40 }]; // the scale bar
  ctx.save(); ctx.beginPath(); ctx.rect(0, g.scene.y, g.w, g.scene.h); ctx.clip();
  // graph paper in whole decades of a micrometre
  const step = 10 ** Math.ceil(Math.log10(T.W / 14));
  for (const [st, a] of [[step, 0.16], [step / 10, 0.05]]) { if (st * k < 6) continue; ctx.strokeStyle = `rgba(170,235,245,${a})`; ctx.lineWidth = 1; ctx.beginPath(); for (let x = Math.ceil(T.bx(0) / st) * st; T.X(x) < g.w; x += st) { ctx.moveTo(T.X(x), g.scene.y); ctx.lineTo(T.X(x), g.desk.y); } for (let y = Math.ceil(T.by(g.scene.y) / st) * st; T.Y(y) < g.desk.y; y += st) { ctx.moveTo(0, T.Y(y)); ctx.lineTo(g.w, T.Y(y)); } ctx.stroke(); }
  const seen = (x, y, r) => T.X(x + r) > 0 && T.X(x - r) < g.w && T.Y(y + r) > g.scene.y && T.Y(y - r) < g.desk.y;
  const org = (id, x, y, a, b, rot = 0) => { if (!seen(x, y, a) || a * k < 0.7) return; ctx.save(); ctx.translate(T.X(x), T.Y(y)); ctx.rotate(rot); if (a * k < 2.4) { ctx.fillStyle = id === "ti-the" ? "#e8622a" : id === "luc-lap" ? "#3f9d42" : "#7a52d8"; oval(ctx, 0, 0, a * k, b * k); ctx.fill(); } else P[id](ctx, a * k, b * k); ctx.restore(); };
  // the plant cell
  const px = -R - GAP - Pl, py = -H / 2;
  if (T.X(px + Pl) > 0) {
    ctx.fillStyle = slope(ctx, 0, T.Y(py), 0, T.Y(-py), [[0, "#a9d46a"], [1, "#3d7227"]]); rr(ctx, T.X(px), T.Y(py), Pl * k, H * k, 1.6 * k); ctx.fill();
    ctx.fillStyle = "#cfeeb8"; rr(ctx, T.X(px + 0.5), T.Y(py + 0.5), (Pl - 1) * k, (H - 1) * k, 1.2 * k); ctx.fill();
    const vr = Pl >= 30 ? 1 : 0; org("khong-bao", px + Pl * 0.55, vr ? 0 : H * 0.05, Pl * (vr ? 0.36 : 0.24), Math.max(1.5, H / 2 - 4.4));
    org("nhan", px + 3.9 + Pl * 0.03, py + 3.9 + (Pl > 34 ? 3.6 : 0.3), 3, 3);
    for (const p of plantParts(Pl)) if (Math.hypot(p.x - 3.9 - Pl * 0.03, p.y - 3.9 - (Pl > 34 ? 3.6 : 0.3)) > (p.id === "ti-the" ? 4.4 : 5.2) || p.y > H - 2.6) org(p.id, px + p.x, py + p.y, p.id === "ti-the" ? 1.25 : 2.5, p.id === "ti-the" ? 0.4 : 1.25, p.rot);
  }
  // the animal cell
  ctx.fillStyle = grad(ctx, T.X(-R * 0.2), T.Y(-R * 0.25), R * 1.15 * k, [[0, "#fff1dd"], [0.6, "#ffd8b6"], [1, "#f3a183"]]); oval(ctx, T.X(0), T.Y(0), R * k); ctx.fill();
  const nuc = nucleusAt(D);
  org("nhan", nuc.x, nuc.y, 3, 3);
  for (const p of scatter(D)) org("ti-the", p.x, p.y, 1.25, 0.4, p.rot);
  ctx.strokeStyle = "#c9741a"; ctx.lineWidth = Math.max(1.4, 0.009 * k); oval(ctx, T.X(0), T.Y(0), R * k); ctx.stroke();
  // ribosomes: 25 nm, only drawn once they are more than a haze
  const dot = SIZE.ribosome.l * k;
  if (dot > 0.35) {
    const x0 = -R, fade = clamp((dot - 0.35) / 1.2, 0, 1); ctx.globalAlpha = fade;
    for (let i = 0; i < 900; i++) {
      const x = x0 + rnd(i, 51) * 4.4, y = -2.9 + rnd(i, 57) * 4.6;
      if (Math.hypot(x, y) > R - 0.05 || (Math.abs(y) < 0.52 && x < x0 + 2.05) || !seen(x, y, 0.02)) continue;
      ctx.fillStyle = "#8d4a22"; oval(ctx, T.X(x), T.Y(y), dot / 2); ctx.fill();
      if (dot > 5) { ctx.fillStyle = "#d98a4e"; oval(ctx, T.X(x), T.Y(y) + dot * 0.3, dot * 0.36, dot * 0.2); ctx.fill(); }
    }
    ctx.globalAlpha = 1;
  }
  // the row of bacteria along the diameter; in the close-up jobs one bacterium always lies at the left end
  const n = s.task === 1 ? s.row : Math.max(1, s.row);
  if (s.task === 1 && !rowFull(s)) { ctx.strokeStyle = "rgba(94,44,29,.55)"; ctx.lineWidth = small ? 1.2 : 2; ctx.setLineDash([5, 5]); ctx.strokeRect(T.X(-R + 2 * s.row), T.Y(-0.5), 2 * k, k); ctx.beginPath(); ctx.moveTo(T.X(-R + 2 * s.row + 2), T.Y(0)); ctx.lineTo(T.X(R), T.Y(0)); ctx.stroke(); ctx.setLineDash([]); }
  for (let i = 0; i < n; i++) { const x = -R + 1 + 2 * i, pop = i === s.row - 1 && s._laid < 0.4 ? 1 + 0.35 * Math.sin((s._laid / 0.4) * Math.PI) : 1; if (seen(x, 0, 1)) germ(ctx, T.X(x), T.Y(0), 2 * k * pop, k * pop); }
  if (dot > 0.6) { ctx.globalAlpha = clamp((dot - 0.6) / 2, 0, 1); for (let i = 0; i < 90; i++) { const x = -R + 0.25 + rnd(i, 61) * 1.5, y = (rnd(i, 67) - 0.5) * 0.76; if (!seen(x, y, 0.02)) continue; ctx.fillStyle = "#8d4a22"; oval(ctx, T.X(x), T.Y(y), dot / 2); ctx.fill(); if (dot > 5) { ctx.fillStyle = "#d98a4e"; oval(ctx, T.X(x), T.Y(y) + dot * 0.3, dot * 0.36, dot * 0.2); ctx.fill(); } } ctx.globalAlpha = 1; }
  // the mitochondrion to compare, and a virus outside
  const mt = s._drag?.kind === "mito" ? { x: T.bx(s._drag.x), y: T.by(s._drag.y) } : s.matched ? dockMito(s) : looseMito(s);
  if (s.task === 2 && !s.matched && !pending(s) && !s._drag) { ctx.strokeStyle = GLOW; ctx.lineWidth = small ? 2 : 3; ctx.setLineDash([6, 5]); oval(ctx, T.X(mt.x), T.Y(mt.y), 1.5 * k, 0.62 * k); ctx.stroke(); const d = dockMito(s); ctx.strokeStyle = "rgba(94,44,29,.55)"; oval(ctx, T.X(d.x), T.Y(d.y), 1.25 * k, 0.4 * k); ctx.stroke(); ctx.setLineDash([]); }
  org("ti-the", mt.x, mt.y, 1.25, 0.4);
  const vx = -R - 0.28, vy = -0.42;
  if (0.1 * k > 6 && seen(vx, vy, 0.05)) { ctx.fillStyle = "#5fd2a0"; ctx.strokeStyle = "#0b5c44"; ctx.lineWidth = 0.01 * k; ctx.beginPath(); for (let i = 0; i < 6; i++) ctx.lineTo(T.X(vx + 0.05 * Math.cos((i / 6) * TAU + 0.5)), T.Y(vy + 0.05 * Math.sin((i / 6) * TAU + 0.5))); ctx.closePath(); ctx.fill(); ctx.stroke(); tag(ctx, "virus 0,1 µm (không phải tế bào)", T.X(vx), T.Y(vy - 0.07), box, { size: small ? 9.5 : 12.5, fill: "rgba(11,92,68,.92)" }); }
  // names and measures
  const cellPx = D * k, sz = small ? 10.5 : 14;
  if (cellPx < g.w * 1.05) {
    const top = T.Y(-R) - 4;
    tag(ctx, `Tế bào động vật ${D} µm`, T.X(0), Math.max(top, box.y + 22), box, { size: sz, fill: "rgba(122,46,30,.9)" });
    if (T.X(px + Pl * 0.75) > 0 && Pl * k > 24) tag(ctx, `Tế bào thực vật ${Pl} µm`, Math.max(T.X(px + Pl / 2), 30), Math.max(T.Y(py) - 4, box.y + 22), box, { size: sz, fill: "rgba(38,84,26,.92)" });
    else if (!small && T.X(px + Pl) > 110) tag(ctx, "Tế bào thực vật", 0, T.Y(H * 0.27), box, { size: 12, fill: "rgba(38,84,26,.92)" });
    if (s.row > 0 && cellPx > (small ? 100 : 180)) measure(ctx, T.X(-R), T.X(-R + 2 * s.row), T.Y(0.5) + (small ? 6 : 11), `${s.row} × 2 µm = ${s.row * 2} µm`, small, box, false);
  } else if (s.task === 2 || 2 * k > 60) {
    const y = T.Y(0.5) + (small ? 6 : 11);
    if (T.X(-R + 2) < g.w * 1.2 && 2 * k < g.w) measure(ctx, T.X(-R), T.X(-R + 2), y, "vi khuẩn 2 µm", small, box, false);
    if (!s._drag && 2.5 * k < g.w) measure(ctx, T.X(mt.x - 1.25), T.X(mt.x + 1.25), T.Y(mt.y - 0.4) - (small ? 5 : 9), "ti thể 2,5 µm", small, box);
    if (dot > 3) { const i = [...Array(900).keys()].find(j => { const x = -R + rnd(j, 51) * 4.4, y2 = -2.9 + rnd(j, 57) * 4.6; return y2 > -0.72 && y2 < -0.55 && x > -R + 0.5 && x < -R + 0.95; }); if (i != null) { const x = T.X(-R + rnd(i, 51) * 4.4), y2 = T.Y(-2.9 + rnd(i, 57) * 4.6); ctx.strokeStyle = GLOW; ctx.lineWidth = 2.5; oval(ctx, x, y2, dot / 2 + 6 + 2 * Math.sin(clock * 4)); ctx.stroke(); tag(ctx, "ribosome 25 nm", x, y2 + dot / 2 + 12, box, { size: small ? 11 : 15, up: false, fill: "rgba(255,244,222,.96)", ink: INK }); } }
  }
  ctx.restore();
  taken = null;
  // scale bar
  ctx.fillStyle = "rgba(4,28,40,.75)"; rr(ctx, bx - 5, by - (small ? 17 : 26), nice * k + 10 < 44 ? 48 : nice * k + 10, small ? 23 : 36, 6); ctx.fill();
  ctx.strokeStyle = "#fff"; ctx.lineWidth = small ? 2 : 3; ctx.beginPath(); ctx.moveTo(bx, by - 4); ctx.lineTo(bx, by); ctx.lineTo(bx + nice * k, by); ctx.lineTo(bx + nice * k, by - 4); ctx.stroke();
  txt(ctx, `${fmt(nice, 1)} µm`, bx + 1, by - (small ? 9 : 14), { size: small ? 10 : 13, weight: 700, color: "#fff" });
  if (s._drag?.kind === "germ") germ(ctx, s._drag.x, s._drag.y, Math.max(2 * k, 10), Math.max(k, 5));
}
const dish = g => (g.small ? { x: g.in.x + 2, y: g.in.y + 22, w: 108, h: 34 } : { x: g.in.x + 10, y: g.in.y + 26, w: 210, h: 62 });
function drawScaleDesk(ctx, s, g) {
  if (pending(s)) return drawAsk(ctx, s, g);
  const { small } = g, d = dish(g), b = zoomBar(g), k = scaleT(g, s).k, clock = s._clock ?? 0;
  const line1 = s.task === 1 ? `Hàng vi khuẩn: ${s.row} con × 2 µm = ${s.row * 2} µm. Tế bào: ${s.animal} µm.` : s.task === 2 ? `Vi khuẩn E. coli: 1 × 2 µm. Ti thể này: ${fmt(SIZE.mito.w)} × ${fmt(SIZE.mito.l)} µm.` : "Ribosome: khoảng 25 nm = 0,025 µm.";
  txt(ctx, line1, g.in.x + (small ? 4 : 10), g.in.y + (small ? 9 : 10), { size: small ? 11 : 15.5, weight: 700, color: "#ffe39a", max: g.in.w - 10 });
  if (s.task === 1) {
    ctx.fillStyle = "rgba(200,240,255,.2)"; rr(ctx, d.x, d.y, d.w, d.h, d.h / 2); ctx.fill(); ctx.strokeStyle = "rgba(230,250,255,.8)"; ctx.lineWidth = small ? 1.4 : 2.4; ctx.stroke();
    const l = clamp(2 * k, 12, d.w * 0.4);
    if (!rowFull(s)) germ(ctx, d.x + d.w * 0.3, d.y + d.h / 2 + Math.sin(clock * 3), l, l / 2);
    txt(ctx, rowFull(s) ? "đã xếp đủ" : "kéo từng con", d.x + d.w * (rowFull(s) ? 0.5 : 0.72), d.y + d.h / 2, { size: small ? 10 : 13, weight: 600, color: "#e8fbff", align: "center", max: d.w * 0.5 });
  } else {
    const wide = g.w - (small ? 140 : 280);
    const text = s.task === 2 ? "Ti thể thường dài 1–10 µm, rộng 0,5–1 µm; vi khuẩn thường 1–5 µm." : `Ribosome thường 20–30 nm. Tế bào ${s.animal} µm rộng gấp ${fmt(timesSmaller(s), 0)} lần nó.`;
    block(ctx, text, g.in.x + (small ? 4 : 10), g.in.y + (small ? 38 : 56), wide - 10, small ? 36 : 60, { size: small ? 10.5 : 15, weight: 600, color: "#f3fbfa" });
  }
  // the zoom lever
  const hx = zoomToX(b, s.zoom), hot = s.task === 3 && !s.spotted;
  txt(ctx, small ? "Phóng to" : "Kéo để phóng to", g.in.x + (small ? 3 : 10), b.y, { size: small ? 10.5 : 13.5, weight: 700, color: CREAM });
  ctx.strokeStyle = "#0b2733"; ctx.lineWidth = small ? 7 : 12; ctx.lineCap = "round"; ctx.beginPath(); ctx.moveTo(b.x, b.y); ctx.lineTo(b.x + b.w, b.y); ctx.stroke(); ctx.strokeStyle = "#3aa7b8"; ctx.lineWidth = small ? 3 : 5; ctx.beginPath(); ctx.moveTo(b.x, b.y); ctx.lineTo(b.x + b.w, b.y); ctx.stroke();
  for (const [f, text] of [[2, "ribosome"], [9, "vi khuẩn"], [44, small ? "động vật" : "tế bào động vật"], [130, small ? "thực vật" : "tế bào thực vật"]]) { const x = zoomToX(b, Math.log10(f)); ctx.fillStyle = BRASS; oval(ctx, x, b.y, small ? 2.5 : 4); ctx.fill(); if (!small) txt(ctx, text, x, b.y - 19, { size: 11.5, weight: 600, color: "#ffdcb8", align: "center" }); else if (Math.abs(x - hx) > 27) txt(ctx, text, x, b.y - 10.5, { size: 8.5, weight: 600, color: "#ffdcb8", align: "center" }); }
  if (hot) { const q = (clock * 0.8) % 1; ctx.strokeStyle = `rgba(255,233,168,${1 - q})`; ctx.lineWidth = 3; oval(ctx, hx, b.y, (small ? 9 : 14) + q * 14); ctx.stroke(); }
  ctx.fillStyle = grad(ctx, hx - 3, b.y - 3, small ? 11 : 17, [[0, "#ffe9b8"], [1, "#d98a1e"]]); oval(ctx, hx, b.y, small ? 9 : 14); ctx.fill(); ctx.strokeStyle = "#fff"; ctx.lineWidth = 2; ctx.stroke();
  ctx.strokeStyle = COPPER_D; ctx.lineWidth = small ? 1.6 : 2.4; const m = small ? 3.4 : 5.5; ctx.beginPath(); ctx.moveTo(hx - m, b.y); ctx.lineTo(hx + m, b.y); ctx.moveTo(hx, b.y - m); ctx.lineTo(hx, b.y + m); ctx.stroke();
}

// ---------- the whole picture ----------
function drawParty(ctx, s, g) {
  const t = s._party; ctx.save(); ctx.beginPath(); ctx.rect(0, g.scene.y, g.w, g.scene.h); ctx.clip(); ctx.globalAlpha = clamp(2.8 - t, 0, 1);
  for (let i = 0; i < 54; i++) {
    const x = g.w * rnd(i, 1) + Math.sin(t * 3 + i) * 12, y = g.desk.y + 20 - t * g.scene.h * (0.3 + 0.4 * rnd(i, 2)), r = (g.small ? 3 : 7) * (0.6 + rnd(i, 3));
    ctx.fillStyle = ["#ffd52e", "#ff8a5c", "#7effd6", "#c9a8ff"][i % 4]; oval(ctx, x, y, r); ctx.fill(); ctx.fillStyle = "rgba(255,255,255,.7)"; oval(ctx, x - r * 0.3, y - r * 0.3, r * 0.28); ctx.fill();
  }
  ctx.restore();
}
function draw(ctx, s, view) {
  wake(s);
  const g = geo(view, s);
  s._geo = g;
  if (s.job === "dive") { const size = `${g.w}x${g.h}`; if (!s._cam || s._size !== size) { s._cam = camGoal(g, s); s._size = size; } drawDive(ctx, s, g); }
  else if (s.job === "fix") drawFix(ctx, s, g);
  else if (s.job === "build") drawBuild(ctx, s, g);
  else drawScale(ctx, s, g);
  drawDesk(ctx, s, g);
  if (s.job === "dive") drawDiveDesk(ctx, s, g);
  else if (s.job === "fix") drawFixDesk(ctx, s, g);
  else if (s.job === "build") drawBuildDesk(ctx, s, g);
  else drawScaleDesk(ctx, s, g);
  drawHeader(ctx, s, g);
  for (const b of buttons(s, g)) drawButton(ctx, s, g, b);
  // a part in the hand, or flying back
  const held = s._drag?.id ? s._drag : s._back;
  if (held?.id) {
    const r = g.small ? 21 : 40;
    icon(ctx, held.id, held.x, held.y, r);
    if (s._drag?.id) { const box = { x: 0, y: g.scene.y, w: g.w, h: g.h - g.scene.y }; const t = tag(ctx, nameOf(held.id, s.level), held.x, held.y - r - 4, box, { size: g.small ? 13 : 17, fill: "rgba(255,244,222,.97)", ink: INK }); if (!g.small) tag(ctx, ORGANELLES[held.id].tip, held.x, t.y - 4, box, { size: 13, fill: "rgba(20,14,30,.88)" }); }
  }
  if (s._party != null) drawParty(ctx, s, g);
  const over = s._over, grab = s._drag ? "grabbing" : over && grabbable(s, g, over) ? "grab" : over && (buttons(s, g).some(b => hitButton(b, over)) || (s.job === "fix" && s._hot)) ? "pointer" : "default";
  if (ctx.canvas.style.cursor !== grab) ctx.canvas.style.cursor = grab;
}

// ---------- pointer ----------
const inScene = (g, p) => p.y > g.scene.y && p.y < g.desk.y;
function grabbable(s, g, p) {
  if (s.job === "dive") return inScene(g, p) ? "lamp" : "";
  if (s.job === "build") {
    if (pending(s)) return "";
    if (isBuilt(s)) return inScene(g, p) ? "turn" : "";
    return crates(s, g).some(c => inBox(p, c) && !placed(s).includes(c.id)) ? "part" : "";
  }
  if (s.job === "scale" && !pending(s)) {
    const b = zoomBar(g); if (p.x > b.x - 16 && p.x < b.x + b.w + 16 && Math.abs(p.y - b.y) < (g.small ? 13 : 20)) return "zoom";
    if (s.task === 1 && !rowFull(s) && inBox(p, dish(g), 4)) return "germ";
    if (s.task === 2 && !s.matched) { const T = scaleT(g, s), m = looseMito(s); if (Math.abs(p.x - T.X(m.x)) < 1.5 * T.k + 8 && Math.abs(p.y - T.Y(m.y)) < Math.max(0.6 * T.k, 16)) return "mito"; }
  }
  return "";
}
const pointer = {
  down(p, s, api, view) {
    wake(s);
    const g = geo(view, s), b = buttons(s, g).find(q => hitButton(q, p));
    s._over = p;
    if (b) { act(s, api, b); return true; }
    const kind = grabbable(s, g, p);
    if (kind === "lamp") { s._drag = { kind, x: p.x, y: p.y }; s._ping = null; return true; }
    if (kind === "part") { s._drag = { kind, id: crates(s, g).find(c => inBox(p, c)).id, x: p.x, y: p.y - (g.small ? 14 : 0), x0: p.x, y0: p.y }; s._back = null; return true; }
    if (kind === "turn") { s._drag = { kind, x: p.x, from: s.turn, moved: false }; s._spin = null; return true; }
    if (kind) { s._drag = { kind, x: p.x, y: p.y }; if (kind === "mito") { const T = scaleT(g, s), m = looseMito(s); Object.assign(s._drag, { x: T.X(m.x), y: T.Y(m.y), dx: T.X(m.x) - p.x, dy: T.Y(m.y) - p.y }); } if (kind === "zoom") pointer.move(p, s, api, view); return true; }
    if (s.job === "build" && !pending(s) && !isBuilt(s)) { const c = crates(s, g).find(q => inBox(p, q)); if (c) { speak(s, `${nameOf(c.id, s.level)} đã lắp rồi.`); return true; } }
    if (s.job === "fix") {
      const d = dials(s, g).find(q => inBox(p, q));
      if (d) { guessDial(s, api, d.id); return true; }
      if (inScene(g, p)) { const T = wholeT(g), id = hitTest(cellNow(s), T.bx(p.x), T.by(p.y), g.small ? 5 : 2.5); if (id) { pickPart(s, api, id); return true; } }
    }
    return false;
  },
  move(p, s, api, view) {
    const d = s._drag, g = geo(view, s);
    s._over = p;
    if (!d) return;
    if (d.kind === "lamp") { d.x = p.x; d.y = clamp(p.y, g.scene.y, g.desk.y); }
    else if (d.kind === "part") { d.x = p.x; d.y = p.y - (g.small ? 14 : 0); const T = wholeT(g); s._inside = insideBody(LAYOUT[s.build].body, -5, T.bx(d.x), T.by(d.y)); }
    else if (d.kind === "turn") { if (Math.abs(p.x - d.x) > 4) d.moved = true; if (d.moved) { s.turn = clamp(d.from + ((p.x - d.x) / g.w) * 210, -TURN, TURN); api.sync(); } }
    else if (d.kind === "zoom") { s.zoom = xToZoom(zoomBar(g), p.x); zoomed(s, api); api.sync(); }
    else { d.x = p.x + (d.dx ?? 0); d.y = p.y + (d.dy ?? 0); }
  },
  up(p, s, api, view) {
    const d = s._drag, g = geo(view, s);
    s._drag = null;
    if (!d) return;
    if (d.kind === "part") {
      const far = Math.hypot(p.x - d.x0, p.y - d.y0), home = crates(s, g).find(c => c.id === d.id), T = wholeT(g), inside = insideBody(LAYOUT[s.build].body, -5, T.bx(d.x), T.by(d.y)) || (d.id === "roi" && inScene(g, p));
      const ok = inside && putPart(s, api, d.id);
      if (!ok) { s._back = { id: d.id, x: d.x, y: d.y, to: { x: home.x + home.w / 2, y: home.y + home.h / 2 } }; if (inside) s._no = { id: d.id, t: 0 }; }
      if (!inside) speak(s, far < 8 ? `${nameOf(d.id, s.level)}. ${ORGANELLES[d.id].tip} Kéo nó vào khuôn nếu em nghĩ tế bào này cần.` : "Thả vào bên trong khuôn tế bào nhé.");
      s._inside = false;
    } else if (d.kind === "germ") {
      const T = scaleT(g, s), R = s.animal / 2 + 1.5;
      if (Math.hypot(T.bx(d.x), T.by(d.y)) < R && inScene(g, d)) layRow(s, api, 1);
      else speak(s, "Thả vi khuẩn lên tế bào động vật nhé.");
    } else if (d.kind === "mito") {
      const T = scaleT(g, s), x = T.bx(d.x) + s.animal / 2, y = T.by(d.y);
      if (x > -1.4 && x < 3.4 && Math.abs(y) < 1.9) match(s, api);
      else speak(s, "Thả ti thể sát cạnh con vi khuẩn để so chiều dài nhé.");
    } else if (d.kind === "zoom") api.emit("param", { key: "zoom", value: tidy(s.zoom) }, "param");
    else if (d.kind === "turn" && d.moved) api.emit("cell-turned", { cell: s.build, angle: Math.round(s.turn) });
  },
  hover(p, s, api, view) {
    s._over = p;
    const g = geo(view, s), T = wholeT(g);
    s._hot = (s.job === "fix" || s.job === "build") && inScene(g, p) ? hitTest(s.job === "fix" ? cellNow(s) : s.build, T.bx(p.x), T.by(p.y), 1.5, s.job === "fix" ? "full" : s.level) || null : null;
  },
};

// ---------- time ----------
const DWELL = 0.35;
function step(s, dt, api) {
  wake(s);
  s._clock += dt;
  const g = s._geo;
  for (const key of ["_new", "_pop", "_ping", "_fix", "_no"]) if (s[key]) s[key].t += dt;
  if (s._ping?.t > 3) s._ping = null;
  if (s._no?.t > 0.6) s._no = null;
  if (s._shake > 0) s._shake -= dt;
  if (s._party != null && (s._party += dt) > 2.8) s._party = null;
  if (s._laid < 1) s._laid += dt;
  if (s._back) { const b = s._back, k = 1 - Math.exp(-dt * 12); b.x += (b.to.x - b.x) * k; b.y += (b.to.y - b.y) * k; if (Math.hypot(b.x - b.to.x, b.y - b.to.y) < 3) s._back = null; }
  if (s.job === "dive" && g) {
    if (s._drag?.kind === "lamp") { const T = diveT(g, s); s._to = { x: T.bx(s._drag.x), y: T.by(s._drag.y) }; }
    const x = s.x, y = s.y;
    if (s._to && steer(s, s._to.x, s._to.y, dt) && !s._drag) s._to = null;
    const vx = (s.x - x) / dt; s._vy = mix(s._vy ?? 0, (s.y - y) / dt, 0.05);
    const T = diveT(g, s), room = (14.5 * 2 + 19) * T.k; // the submarine turns round when it has no room behind the lamp
    if (Math.abs(vx) > 9) s._face = Math.sign(vx);
    if (T.X(s.x) - room * 0.72 < 0) s._face = -1; else if (T.X(s.x) + room * 0.72 > g.w) s._face = 1;
    s._side = clamp((s._side ?? 1) + Math.sign(s._face - s._side) * Math.min(dt * 3.2, Math.abs(s._face - s._side)), -1, 1);
    const see = lampSees(s.slide, s.x, s.y, s.level);
    if (see !== s._see) { s._see = see; s._dwell = 0; }
    else if (see && see !== s.look && (s._dwell += dt) > DWELL) {
      s.look = see; s._ask = null;
      const fresh = note(s, see);
      if (fresh && !isSolved(s)) {
        s._new = { clue: see, t: 0 };
        if (see !== "te-bao-chat") speak(s, `Manh mối mới: ${midName(see, s.level)}. Đủ để kết luận chưa? Chạm một ô, hoặc tìm tiếp.`);
        api.emit("clue-found", { slide: s.slide + 1, clue: see, total: found(s).length });
      }
      api.sync();
    }
    const out = isSolved(s) ? 1 : 0; s._out = clamp((s._out ?? out) + Math.sign(out - s._out) * Math.min(dt * 0.9, Math.abs(out - s._out)), 0, 1);
    const goal = camGoal(g, s), k = 1 - Math.exp(-dt * 3.2);
    s._cam ??= goal; s._cam = { x: s._cam.x + (goal.x - s._cam.x) * k, y: s._cam.y + (goal.y - s._cam.y) * k };
  } else if (s.job === "fix") {
    flow(s._v, cellNow(s), offNow(s), dt);
    if (s._since < 99) { const before = s._since; s._since += dt; if (s.off && before < 2.8 && s._since >= 2.8) report(s, api); if (s._since > 12) s._since = 99; }
  } else if (s.job === "build" && s._spin != null) {
    s._spin += dt; s.turn = 48 * Math.sin(Math.min(s._spin / 3.4, 1) * Math.PI * 1.5) * (s._spin < 3.4 ? 1 : 1); if (s._spin >= 3.4) { s._spin = null; api.sync(); }
  } else if (s.job === "scale") { const f = Math.log(fieldOf(s)), w = Math.log(s._W); s._W = Math.exp(w + (f - w) * (1 - Math.exp(-dt * (s._drag?.kind === "zoom" ? 14 : 3.2)))); }
}

// ---------- panel ----------
/** A select whose options and value may depend on the state. */
const chooser = (label, options, get, set, visible, disabled = () => false) => ({
  type: "custom", visible, disabled,
  render(box, api) {
    const row = document.createElement("label"), head = document.createElement("span"), select = document.createElement("select");
    row.className = "row"; head.className = "row-head"; row.append(head, select); box.append(row);
    let shown = "";
    select.addEventListener("change", () => { wake(api.state); set(api.state, api, options(api.state)[select.selectedIndex][0]); api.sync(); });
    return () => {
      const s = api.state, list = options(s), key = JSON.stringify(list);
      if (key !== shown) { shown = key; select.replaceChildren(...list.map(([, text]) => Object.assign(document.createElement("option"), { textContent: text }))); }
      head.textContent = typeof label === "function" ? label(s) : label;
      select.selectedIndex = Math.max(0, list.findIndex(o => o[0] === get(s)));
    };
  },
});
const on = (job, more = () => true) => s => s.job === job && more(s);
const press = (label, visible, run, disabled = () => false, primary = false) => ({ type: "button", label, primary, visible, disabled, action: (s, api) => { wake(s); run(s, api); } });
const open = s => !pending(s);
export const sim = mount({
  slug: "cau-truc-te-bao",
  version: "1.0.0",
  title: "Cấu trúc tế bào",
  hint: "Em lái chiếc tàu lặn tí hon chui vào tế bào sống. Kéo đèn đi tìm bằng chứng xem đây là tế bào gì, tắt thử từng bộ phận, tự lắp một tế bào, rồi đo xem chúng to nhỏ ra sao.",
  initialState, sanitize, step, draw, pointer,
  transport: false,
  controls: [
    { type: "select", key: "job", label: "Việc của em", options: JOBS.map((value, i) => ({ value, label: `${i + 1}. ${JOB_NAME[i]}` })), onChange: (s, api) => { wake(s); goJob(s, api, s.job, true); } },
    { type: "select", key: "level", label: "Mức chi tiết", visible: s => s.job === "dive" || s.job === "build", options: [{ value: "full", label: "Lớp 10: đủ các bào quan" }, { value: "basic", label: "Lớp 6: các phần chính" }], onChange: relevel },
    // 1
    chooser("Mẫu đang soi", s => SLIDES.map((d, i) => [i, `Mẫu ${i + 1}${isSolved(s, i) ? `: ${d.name}` : ""}`]), s => s.slide, (s, api, v) => goSlide(s, api, v), on("dive")),
    press("Lái tàu tới bóng mờ gần nhất (sonar)", on("dive"), useSonar, s => isSolved(s)),
    chooser("Tra một manh mối trong sổ", s => [["", "(chọn manh mối)"], ...found(s).map(c => [c, `${nameOf(c, s.level)}${s._ask === c ? `: có ở ${whoHas(c).map(k => CELLS[k].say).join(", ")}` : ""}`])], s => s._ask ?? "", (s, api, v) => { s._ask = v || null; }, on("dive", s => !isSolved(s))),
    { type: "heading", label: "Đoán, rồi kết luận: đây là", visible: on("dive") },
    ...KINDS.map(kind => press(CELLS[kind].name, on("dive"), (s, api) => judge(s, api, kind), s => isSolved(s))),
    // 2
    chooser("Tế bào", s => [["animal|0", "Tắt thử: tế bào động vật"], ["plant|0", "Tắt thử: tế bào thực vật"], ...CASES.map((c, i) => [`|${i + 1}`, `Ca bệnh ${i + 1}${isCured(s, i + 1) ? " (đã chữa)" : ""}`])], s => (s.ward ? `|${s.ward}` : `${s.cell}|0`), (s, api, v) => { const [cell, n] = v.split("|"); if (cell) goCell(s, api, cell); else goWard(s, api, Number(n)); }, on("fix")),
    chooser(s => (s.ward ? "Bộ phận em nghi" : "Bộ phận muốn tắt thử"), s => [["", "(chọn bộ phận)"], ...switches(cellNow(s)).map(id => [id, nameOf(id)])], s => s.pick, (s, api, v) => { if (v) pickPart(s, api, v); }, on("fix"), s => isCured(s)),
    chooser("Em đoán việc sẽ yếu đi hoặc ngừng, rồi tắt", s => [["none", "(chưa đoán)"], ...GAUGES_OF[s.cell].map(id => [id, GAUGES[id].long]), [NOTHING, "Không việc nào"]], s => s.guessGauge, (s, api, v) => { if (v !== "none") guessDial(s, api, v); }, on("fix", s => !s.ward), s => !s.pick || !!s.off),
    press("Bật lại", on("fix", s => !s.ward), switchOn, s => !s.off),
    press("Thay bộ phận này", on("fix", s => s.ward > 0), doReplace, s => !s.pick || isCured(s), true),
    // 3
    { type: "select", key: "build", label: "Tế bào đang lắp", visible: on("build"), options: KINDS.map(value => ({ value, label: CELLS[value].name })), onChange: (s, api) => { wake(s); goKind(s, api, s.build, true); } },
    chooser(s => BUILD_ASK[s.build].text, s => [["none", "(chưa đoán)"], ...BUILD_ASK[s.build].opts], s => s.guessBuild[CELLS[s.build].index], answer, on("build", s => !isBuilt(s)), s => s.guessBuild[CELLS[s.build].index] !== "none"),
    chooser("Lắp một bộ phận", s => [["", "(chọn bộ phận)"], ...partsAt(s.level).filter(id => !placed(s).includes(id)).map(id => [id, nameOf(id, s.level)])], () => "", (s, api, v) => { if (v) putPart(s, api, v); }, on("build", s => !isBuilt(s)), s => !open(s)),
    chooser(FLAT_ASK.text, () => [["none", "(chưa đoán)"], ...FLAT_ASK.opts], s => s.guessFlat, answer, on("build", s => isBuilt(s)), s => s.guessFlat !== "none"),
    { type: "slider", key: "turn", label: "Xoay tế bào", min: -TURN, max: TURN, step: 1, unit: "°", digits: 0, visible: on("build", s => isBuilt(s) && s.guessFlat !== "none"), onChange: s => { s._spin = null; } },
    chooser("So sánh với", s => [["none", "(không so)"], ...KINDS.filter(k => k !== s.build).map(k => [k, CELLS[k].name])], s => s.other, (s, api, v) => versus(s, api, v === "none" ? s.build : v), on("build", s => isBuilt(s))),
    press("Tháo hết, lắp lại", on("build"), strip, s => !placed(s).length),
    // 4
    { type: "select", key: "task", label: "Phép đo", visible: on("scale"), options: [{ value: 1, label: "Đo tế bào bằng vi khuẩn" }, { value: 2, label: "Ti thể so với vi khuẩn" }, { value: 3, label: "Tìm ribosome" }], onChange: (s, api) => { wake(s); goTask(s, api, s.task, true); } },
    chooser(s => (s.task === 1 ? ROW_ASK : s.task === 2 ? MITO_ASK : RIBO_ASK).text, s => [["none", "(chưa đoán)"], ...(s.task === 1 ? ROW_ASK : s.task === 2 ? MITO_ASK : RIBO_ASK).opts], s => [s.guessRow, s.guessMito, s.guessRibo][s.task - 1], answer, on("scale"), s => !pending(s)),
    press("Xếp thêm 1 con vi khuẩn", on("scale", s => s.task === 1), (s, api) => layRow(s, api, 1), s => !open(s) || rowFull(s)),
    press("Xếp cho đầy", on("scale", s => s.task === 1), (s, api) => layRow(s, api, 99), s => !open(s) || rowFull(s)),
    press("Đặt ti thể cạnh vi khuẩn", on("scale", s => s.task === 2), match, s => !open(s) || s.matched),
    { type: "slider", key: "zoom", label: "Khung nhìn rộng", min: Math.log10(FIELD.min), max: Math.log10(FIELD.max), step: 0.01, format: v => `${fmt(10 ** v, 10 ** v < 10 ? 1 : 0)} µm`, visible: on("scale"), disabled: s => !open(s), onChange: zoomed },
    { type: "slider", key: "animal", label: "Bề ngang tế bào động vật", min: ANIMAL.min, max: ANIMAL.max, step: ANIMAL.step, unit: "µm", digits: 0, visible: on("scale"), disabled: s => !rowFull(s) && !s._told?.row, onChange: s => { wake(s); s.row = Math.min(s.row, rowNeed(s)); if (s.task === 1) s.zoom = Math.log10(taskField(s, 1)); speak(s, ""); } },
    { type: "slider", key: "plant", label: "Chiều dài tế bào thực vật", min: PLANT.min, max: PLANT.max, step: PLANT.step, unit: "µm", digits: 0, visible: on("scale") },
    { type: "select", key: "paint", label: "Màu tàu lặn", options: [{ value: "coral", label: "Cam san hô" }, { value: "mint", label: "Xanh bạc hà" }, { value: "violet", label: "Tím" }], visible: on("dive") },
  ],
  readouts: [
    { label: "Mẫu đã tìm ra", value: s => `${[0, 1, 2, 3].filter(i => isSolved(s, i)).length}/4` },
    { label: "Ca bệnh đã chữa", value: s => `${[1, 2, 3, 4].filter(i => isCured(s, i)).length}/4` },
    { label: "Tế bào đã lắp xong", value: s => `${KINDS.filter(k => isBuilt(s, k)).length}/3` },
    { label: "Phép đo đã xong", value: s => `${[rowFull(s), s.matched, s.spotted].filter(Boolean).length}/3` },
  ],
});
