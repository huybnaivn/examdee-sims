import { mount, fmt, clamp } from "../../kit/v1/kit.js";
import {
  SIZES, KINDS, MISSIONS, TASKS, PACKETS, PAIRS,
  initialState, sanitize, startMission, setKind, nextPair, isLocked, plantAt, lookAt, look, pollinate, canHarvest,
  totalOf, lastCrop, nextCrop, countLast, countAll, history, harvest, setBatch, setGuess, sow, setBed, tolerance, chanceOf,
  setVerdict, bookReady, isWritten, cycleHypothesis, setHypothesis, clash, tokensOf, placeGamete, squareOf, theory, compare,
  explainsNow, finish, headline, phenotypeName, traitName, countWords, shareText, ratio,
} from "./model.js";

const FONT = 'system-ui, -apple-system, "Segoe UI", Roboto, sans-serif';
const TAU = Math.PI * 2;
const INK = "#3a2a1c";
const MALE = "#2a5fc4"; // pollen parent
const FEMALE = "#c2355c"; // seed parent
const GREEN = "#1f7a45";
const BEDS = [1, 2, 3];
const CUSTOMER = { green: "chef", mystery: "farmer", combo: "seller", pink: "bride", free: "friar" };
const TASK_ICON = { green: "r", mystery: "?", combo: "rd", pink: "h" };

const easeOut = t => 1 - (1 - t) ** 3;
const easeIO = t => (t < 0.5 ? 4 * t ** 3 : 1 - (-2 * t + 2) ** 3 / 2);
const backOut = t => 1 + 2.4 * (t - 1) ** 3 + 1.4 * (t - 1) ** 2;
const span = (t, a, b) => clamp((t - a) / (b - a), 0, 1);
const rnd = (a, b) => { const v = Math.sin(a * 12.9898 + b * 78.233) * 43758.5453; return v - Math.floor(v); };
const inside = (r, p, pad = 0) => p.x >= r.x - pad && p.x <= r.x + r.w + pad && p.y >= r.y - pad && p.y <= r.y + r.h + pad;

// ---------- layout ----------
// A very short stage is laid out 330 high and shrunk as a whole.
const shrink = view => Math.min(1, view.h / 330);
function geo(view) {
  const sc = shrink(view), w = view.w / sc, h = view.h / sc;
  const small = w < 560 || h < 470;
  const pad = small ? 8 : 20;
  const head = small ? 54 : 88;
  const foot = small ? 11 : 18;
  const gap = small ? 4 : 10;
  const rowH = small ? 36 : 52;
  const rows = w < 560 ? 2 : 1;
  const railH = small ? 25 : 36;
  const trayH = small ? clamp(h * 0.155, 44, w < 560 ? 110 : 64) : clamp(h * 0.17, 92, 130);
  const bench = h - foot - (gap + railH + 3 + trayH + gap + rows * (rowH + gap));
  const soil = bench - (small ? 25 : 46);
  const H = clamp(soil - head - (small ? 4 : 16), 30, Math.min(330, w * 0.64));
  const rail = { x: pad, y: bench + gap, w: w - 2 * pad, h: railH };
  const tray = { x: pad, y: rail.y + railH + 3, w: w - 2 * pad, h: trayH };
  const beds = BEDS.map(i => {
    const x = (w * (2 * i - 1)) / 6;
    const sw = Math.min(w / 3 - (small ? 6 : 24), 214);
    return {
      bed: i, x,
      flower: { x, y: soil - 0.7 * H, r: H * 0.125 },
      area: { x: (w * (i - 1)) / 3 + 3, y: head, w: w / 3 - 6, h: soil - head + 2 },
      sign: { x: x - sw / 2, y: bench - (small ? 24 : 45), w: sw, h: small ? 22 : 41 },
    };
  });
  const y1 = tray.y + tray.h + gap;
  const b = {};
  if (rows === 2) {
    const n = (w - 2 * pad - 4 * gap) * 0.155;
    SIZES.forEach((v, i) => { b["n" + v] = { x: pad + i * (n + gap), y: y1, w: n, h: rowH }; });
    b.open = { x: pad + 3 * (n + gap), y: y1, w: w - 2 * pad - 3 * (n + gap), h: rowH };
    const c = (w - 2 * pad - 2 * gap) / 3, y2 = y1 + rowH + gap;
    ["brush", "bag", "book"].forEach((id, i) => { b[id] = { x: pad + i * (c + gap), y: y2, w: c, h: rowH }; });
  } else {
    const u = (w - 2 * pad - 6 * gap) / 100;
    let x = pad;
    for (const [id, part] of [["brush", 16], ["bag", 17], ["n4", 8], ["n40", 8], ["n400", 8], ["open", 25], ["book", 18]]) {
      b[id] = { x, y: y1, w: part * u, h: rowH };
      x += part * u + gap;
    }
  }
  const m = small ? 22 : 34, mg = small ? 3 : 8;
  TASKS.forEach((id, i) => {
    b["task-" + id] = small
      ? { x: w - 6 - 2 * m - mg + (i % 2) * (m + mg), y: 4 + Math.floor(i / 2) * (m + mg), w: m, h: m }
      : { x: w - 16 - (4 - i) * (m + mg) + mg, y: 14, w: m, h: m };
  });
  const textW = (small ? w - 12 - 2 * m - mg : w - 28 - 4 * (m + mg)) - (small ? 46 : 92);
  return { w, h, small, pad, head, foot, bench, soil, H, rail, tray, beds, b, textW, k: small ? 0.42 : 1 };
}

/** How N seeds sit in their pods on the tray (eight to a pod). */
function podLayout(n, tray, flower) {
  const count = Math.ceil(n / 8), per = n === 4 ? 4 : 8;
  const aspect = flower ? (per === 4 ? 3 : 4) : per === 4 ? 3.4 : 4.3;
  let best = null;
  for (let cols = 1; cols <= count; cols++) {
    const rows = Math.ceil(count / cols);
    const pw = Math.min((tray.w - 8) / cols - 4, ((tray.h - 6) / rows - 3) * aspect, 420);
    if (!best || pw > best.pw) best = { cols, rows, pw };
  }
  const { cols, rows, pw } = best;
  const ph = pw / aspect;
  const at = i => {
    const row = Math.floor(i / cols), inRow = Math.min(cols, count - row * cols);
    const cw = tray.w / inRow;
    return { x: tray.x + (cols > 1 && count === 50 ? tray.w / cols : cw) * ((i % cols) + 0.5), y: tray.y + (tray.h / rows) * (row + 0.5) };
  };
  return { count, per, pw, ph, at, r: Math.min(ph * 0.36, (pw * 0.78) / per / 2), pea(i) {
    const p = at(Math.floor(i / per)), j = i % per;
    return { x: p.x + pw * 0.76 * ((j + 0.5) / per - 0.5), y: p.y + Math.sin(((j + 0.5) / per) * Math.PI) * ph * 0.05 };
  } };
}

/** Sorted seeds fill the tray column by column, so their border is a share of its width. */
function sortedLayout(n, tray) {
  const rows = n === 4 ? 1 : n === 40 ? 2 : 8;
  const cw = tray.w / (n / rows), ch = (tray.h - 6) / rows;
  return { r: Math.min(cw * 0.48, ch * 0.48, tray.h * 0.33), at: k => ({ x: tray.x + cw * (Math.floor(k / rows) + 0.5), y: tray.y + 3 + ch * ((k % rows) + 0.5) }) };
}
/** rank[i] = place of seed i once the seeds are sorted by kind. */
function rankOf(keys, kind) {
  const order = KINDS[kind].order;
  const rank = [];
  let k = 0;
  for (const want of order) keys.forEach((key, i) => { if (key === want) rank[i] = k++; });
  return rank;
}

// ---------- drawing helpers ----------
const rr = (ctx, x, y, w, h, r) => { ctx.beginPath(); ctx.roundRect(x, y, w, h, Math.min(r, w / 2, h / 2)); };
const oval = (ctx, x, y, a, b, rot = 0) => { ctx.beginPath(); ctx.ellipse(x, y, a, b, rot, 0, TAU); ctx.fill(); };
const shade = (ctx, y0, y1, ...stops) => { const g = ctx.createLinearGradient(0, y0, 0, y1); stops.forEach((c, i) => g.addColorStop(i / (stops.length - 1), c)); return g; };
const line = (ctx, color, width, ...pts) => {
  ctx.strokeStyle = color; ctx.lineWidth = width; ctx.beginPath();
  pts.forEach(([x, y], i) => (i ? ctx.lineTo(x, y) : ctx.moveTo(x, y)));
  ctx.stroke();
};
function txt(ctx, text, x, y, { size = 13, weight = 400, color = INK, align = "left", halo } = {}) {
  ctx.font = `${weight} ${size}px ${FONT}`; ctx.textAlign = align; ctx.textBaseline = "middle";
  if (halo) { ctx.lineJoin = "round"; ctx.strokeStyle = halo; ctx.lineWidth = Math.max(3, size * 0.3); ctx.strokeText(text, x, y); }
  ctx.fillStyle = color; ctx.fillText(text, x, y);
}
/** One line, made smaller until it fits. */
function fit(ctx, text, x, y, maxW, style) {
  let size = style.size ?? 13;
  for (; size > 7.5; size -= 0.5) { ctx.font = `${style.weight ?? 400} ${size}px ${FONT}`; if (ctx.measureText(text).width <= maxW) break; }
  txt(ctx, text, x, y, { ...style, size });
}
function wrap(ctx, text, maxW, size, weight) {
  ctx.font = `${weight} ${size}px ${FONT}`;
  const lines = [""];
  for (const word of text.split(" ")) {
    const now = lines.at(-1), next = now ? now + " " + word : word;
    if (now && ctx.measureText(next).width > maxW) lines.push(word); else lines[lines.length - 1] = next;
  }
  return lines;
}

// Drawings that do not change are painted once per size and pixel ratio.
const sprites = new Map();
function sprite(key, w, h, paint) {
  const dpr = window.devicePixelRatio || 1;
  const id = `${key}|${w.toFixed(1)}|${h.toFixed(1)}|${dpr}`;
  let c = sprites.get(id);
  if (!c) {
    if (sprites.size > 90) sprites.clear();
    c = document.createElement("canvas");
    c.width = Math.max(1, Math.ceil(w * dpr)); c.height = Math.max(1, Math.ceil(h * dpr));
    const x = c.getContext("2d");
    x.scale(dpr, dpr); x.lineCap = x.lineJoin = "round";
    paint(x, w, h);
    sprites.set(id, c);
  }
  return c;
}

// ---------- seeds, flowers, pods ----------
const PEA = { d: ["#fff3a8", "#f5cb2e", "#b98608"], r: ["#c9e88a", "#6ba534", "#33661a"] };
const PETAL = { d: ["#ff8f8a", "#d8263a", "#8f0f26"], h: ["#ffdbe6", "#f48bb0", "#c94f7e"], r: ["#ffffff", "#fbf4ec", "#d3c6b8"] };

function paintPea(ctx, R, key) {
  const [hi, mid, lo] = PEA[key[0]];
  const g = ctx.createRadialGradient(-R * 0.35, -R * 0.4, R * 0.1, 0, 0, R * 1.05);
  g.addColorStop(0, hi); g.addColorStop(0.5, mid); g.addColorStop(1, lo);
  ctx.fillStyle = g;
  if (key[1] === "r") { // wrinkled: a dented outline with creases
    ctx.beginPath();
    for (let i = 0; i <= 40; i++) {
      const a = (i / 40) * TAU, q = R * (0.92 + 0.045 * Math.cos(a * 5 + 0.6) + 0.045 * Math.sin(a * 3 + 1) + 0.02 * Math.cos(a * 9));
      ctx.lineTo(q * Math.cos(a), q * Math.sin(a));
    }
    ctx.closePath(); ctx.fill();
    ctx.strokeStyle = lo; ctx.globalAlpha = 0.85; ctx.lineWidth = Math.max(0.7, R * 0.09);
    for (const [x, y, r, a, z] of [[-0.55, -0.15, 0.5, -0.9, 0.9], [0.05, -0.75, 0.55, 0.5, 2.2], [0.75, 0.05, 0.5, 2.2, 4], [-0.05, 0.85, 0.5, 3.7, 5.6], [0.05, 0.05, 0.16, 0, 3.4]]) {
      ctx.beginPath(); ctx.arc(x * R, y * R, R * r, a, z); ctx.stroke();
    }
    ctx.globalAlpha = 1;
  } else oval(ctx, 0, 0, R, R);
  ctx.fillStyle = "rgba(255,255,255,.6)"; oval(ctx, -R * 0.36, -R * 0.42, R * 0.2, R * 0.13, -0.6);
}
/** Four-o'clock flower seen from the front: five notched lobes, a throat, long stamens. */
function paintTrumpet(ctx, R, key) {
  const [hi, mid, lo] = PETAL[key];
  const g = ctx.createRadialGradient(0, 0, R * 0.08, 0, 0, R);
  g.addColorStop(0, key === "r" ? "#f3e3a6" : lo); g.addColorStop(0.3, mid); g.addColorStop(1, hi);
  ctx.fillStyle = g; ctx.strokeStyle = lo; ctx.lineWidth = Math.max(0.5, R * 0.045);
  ctx.beginPath();
  for (let i = 0; i <= 60; i++) {
    const v = (i / 60) * TAU, a = v - Math.PI / 2, d = (((v * 5) / TAU + 0.5) % 1) - 0.5;
    const q = R * (0.8 + 0.18 * Math.abs(Math.cos(v * 2.5)) ** 0.7 - 0.09 * Math.exp(-90 * d * d));
    ctx.lineTo(q * Math.cos(a), q * Math.sin(a));
  }
  ctx.closePath(); ctx.fill(); ctx.stroke();
  ctx.globalAlpha = 0.4;
  for (let i = 0; i < 5; i++) { const a = (i / 5) * TAU - Math.PI / 2; line(ctx, lo, Math.max(0.4, R * 0.035), [Math.cos(a) * R * 0.2, Math.sin(a) * R * 0.2], [Math.cos(a) * R * 0.72, Math.sin(a) * R * 0.72]); }
  ctx.globalAlpha = 1;
  if (R > 9) for (let i = 0; i < 4; i++) {
    const a = -1.9 + i * 0.5;
    line(ctx, "#e8b93a", R * 0.05, [0, 0], [Math.cos(a) * R * 0.42, Math.sin(a) * R * 0.42]);
    ctx.fillStyle = "#ffd54a"; oval(ctx, Math.cos(a) * R * 0.44, Math.sin(a) * R * 0.44, R * 0.07, R * 0.07);
  }
}
/** One offspring as the learner sees it: a pea, or a flower. */
function drawToken(ctx, key, kind, x, y, r) {
  const s = Math.max(1, r) * 2.3;
  const c = sprite(`tok-${kind}-${key}`, s, s, (q, w) => { q.translate(w / 2, w / 2); kind === "flower" ? paintTrumpet(q, w / 2.3, key) : paintPea(q, w / 2.3, key); });
  ctx.drawImage(c, x - s / 2, y - s / 2, s, s);
}

/** Half a pod or a whole one, lying along x. part: "closed" | "back" | "front". */
function paintPod(ctx, w, h, part) {
  const a = w * 0.47, b = h * 0.46;
  const body = () => {
    ctx.beginPath(); ctx.moveTo(-a, -b * 0.1);
    ctx.bezierCurveTo(-a * 0.7, -b * 1.15, a * 0.6, -b * 1.15, a, -b * 0.35);
    ctx.bezierCurveTo(a * 0.75, b * 1.2, -a * 0.65, b * 1.25, -a, -b * 0.1); ctx.closePath();
  };
  body();
  ctx.fillStyle = part === "back" ? shade(ctx, -b, b, "#5f8f3c", "#b9d98a", "#8db65c") : shade(ctx, -b, b, "#9fd06a", "#5f9f3c", "#3f7a2a");
  ctx.fill(); ctx.strokeStyle = "#2f5f22"; ctx.lineWidth = Math.max(0.7, h * 0.03); ctx.stroke();
  if (part !== "back") {
    ctx.save(); body(); ctx.clip(); ctx.globalAlpha = 0.35;
    for (let i = 0; i < 8; i++) { ctx.fillStyle = "#c9ec98"; oval(ctx, -a * 0.72 + i * a * 0.205, -b * 0.18, a * 0.085, b * 0.42); }
    ctx.restore();
    line(ctx, "rgba(235,255,200,.7)", Math.max(0.6, h * 0.035), [-a * 0.75, -b * 0.62], [0, -b * 0.84], [a * 0.72, -b * 0.62]);
  }
  // calyx and tip
  ctx.fillStyle = "#4e8a34";
  for (const d of [-0.5, 0, 0.5]) oval(ctx, -a * 1.0 + a * 0.05, -b * 0.1 + d * b * 0.5, a * 0.07, b * 0.18, d);
  line(ctx, "#3f7a2a", Math.max(0.8, h * 0.05), [-a * 1.06, -b * 0.1], [-a * 0.98, -b * 0.1]);
  line(ctx, "#3f7a2a", Math.max(0.8, h * 0.05), [a, -b * 0.35], [a * 1.05, -b * 0.62]);
}
function drawPod(ctx, x, y, w, h, part, alpha = 1, sy = 1, rot = 0) {
  if (alpha <= 0) return;
  const W = w * 1.08, H = h * 1.15;
  const c = sprite("pod-" + part, W, H, (q, a, b) => { q.translate(a / 2, b / 2); paintPod(q, w, h, part); });
  ctx.save(); ctx.globalAlpha *= alpha; ctx.translate(x, y); ctx.rotate(rot); ctx.scale(1, sy); ctx.drawImage(c, -W / 2, -H / 2, W, H); ctx.restore();
}
/** A seedling box with eight dark seeds: flower colour cannot be seen yet. */
function drawBox(ctx, x, y, w, h, per, alpha = 1) {
  if (alpha <= 0) return;
  const c = sprite("box" + per, w, h, (q, a, b) => {
    q.fillStyle = shade(q, 0, b, "#b9693e", "#8e4526"); rr(q, 0.5, 0.5, a - 1, b - 1, b * 0.2); q.fill();
    q.fillStyle = shade(q, 0, b, "#4a3120", "#6b4a30"); rr(q, a * 0.03, b * 0.12, a * 0.94, b * 0.72, b * 0.14); q.fill();
    for (let j = 0; j < per; j++) { q.fillStyle = "#17110d"; const sx = a / 2 + a * 0.76 * ((j + 0.5) / per - 0.5); oval(q, sx, b * 0.48, b * 0.09, b * 0.12); q.fillStyle = "rgba(255,255,255,.35)"; oval(q, sx - b * 0.03, b * 0.43, b * 0.025, b * 0.03); }
  });
  ctx.save(); ctx.globalAlpha *= alpha; ctx.drawImage(c, x - w / 2, y - h / 2, w, h); ctx.restore();
}

// ---------- plants, in units where a plant is 300 high and grows up from (0, 0) ----------
function leaf(ctx, x, y, a, len, wide, dark) {
  ctx.save(); ctx.translate(x, y); ctx.rotate(a);
  const g = ctx.createLinearGradient(0, -wide, 0, wide);
  g.addColorStop(0, dark ? "#5f9a4c" : "#8cc46a"); g.addColorStop(1, dark ? "#2f6636" : "#3f8443");
  ctx.fillStyle = g; ctx.beginPath(); ctx.moveTo(0, 0);
  ctx.bezierCurveTo(len * 0.25, -wide * 1.1, len * 0.75, -wide, len, 0); ctx.bezierCurveTo(len * 0.75, wide, len * 0.25, wide * 1.1, 0, 0); ctx.fill();
  line(ctx, "rgba(225,245,195,.55)", 0.9, [2, 0], [len * 0.85, 0]);
  ctx.restore();
}
const vine = (t, side) => [side * (6 + 17 * Math.sin(t * 6.3 + 0.4)) * (1 - 0.25 * t), -292 * t];
function paintPeaPlant(ctx) {
  // bamboo canes and strings
  for (const d of [-1, 1]) {
    line(ctx, "#8b6a34", 5.4, [d * 40, 0], [d * 13, -297]); line(ctx, "#d9b56a", 3, [d * 40 - 0.8, 0], [d * 13 - 0.8, -297]);
    for (let i = 1; i < 6; i++) line(ctx, "#8b6a34", 1, [d * (40 - i * 4.8) - 2.6, -i * 53], [d * (40 - i * 4.8) + 2.6, -i * 53]);
  }
  for (let i = 1; i < 6; i++) { const x = 40 - i * 4.6; line(ctx, "rgba(240,226,190,.85)", 1.1, [-x, -i * 52], [x, -i * 52 - 5]); }
  for (const side of [-1, 1]) {
    const pts = Array.from({ length: 30 }, (_, i) => vine(i / 29, side));
    line(ctx, "#2f6b34", 4, ...pts); line(ctx, "#6fae55", 1.8, ...pts);
  }
  for (let i = 0; i < 20; i++) {
    const t = 0.05 + i * 0.047, side = i % 2 ? 1 : -1, out = Math.floor(i / 2) % 2 ? side : -side;
    const [x, y] = vine(t, side), size = 1.12 - 0.42 * t, a = out > 0 ? -0.45 + rnd(i, 1) * 0.5 : Math.PI + 0.45 - rnd(i, 1) * 0.5;
    const ex = x + Math.cos(a) * 34 * size, ey = y + Math.sin(a) * 34 * size;
    line(ctx, "#4c8a41", 1.8, [x, y], [ex, ey]);
    // curling tendril
    ctx.strokeStyle = "#7db85e"; ctx.lineWidth = 1.2; ctx.beginPath(); ctx.moveTo(ex, ey);
    for (let q = 0; q < 16; q++) ctx.lineTo(ex + Math.cos(a) * q * 1.1 + Math.cos(q * 0.75) * q * 0.24, ey - q * 0.8 + Math.sin(q * 0.75) * q * 0.24);
    ctx.stroke();
    for (const f of [0.5, 0.95]) for (const d of [-1, 1]) leaf(ctx, x + (ex - x) * f, y + (ey - y) * f, a + d * 0.95, 25 * size, 8.8 * size, d * out > 0);
    leaf(ctx, x, y, a + 1.5 * (out > 0 ? 1 : -1), 15 * size, 9 * size, true); // stipule
  }
}
/** Pea flower: standard, wings, keel. Every plant here has the same flower: only the seeds differ. */
function paintPeaFlower(ctx, R) {
  const g = ctx.createLinearGradient(0, -R, 0, R * 0.5);
  g.addColorStop(0, "#ffffff"); g.addColorStop(0.7, "#fbeef6"); g.addColorStop(1, "#e9cfe6");
  ctx.fillStyle = g; ctx.strokeStyle = "#b793bd"; ctx.lineWidth = Math.max(0.5, R * 0.035);
  ctx.beginPath(); ctx.moveTo(0, R * 0.5);
  ctx.bezierCurveTo(-R * 0.7, R * 0.55, -R * 1.2, -R * 0.25, -R * 0.72, -R * 0.8);
  ctx.bezierCurveTo(-R * 0.42, -R * 1.08, -R * 0.1, -R * 0.98, 0, -R * 0.74);
  ctx.bezierCurveTo(R * 0.1, -R * 0.98, R * 0.42, -R * 1.08, R * 0.72, -R * 0.8);
  ctx.bezierCurveTo(R * 1.2, -R * 0.25, R * 0.7, R * 0.55, 0, R * 0.5); ctx.closePath(); ctx.fill(); ctx.stroke();
  ctx.globalAlpha = 0.45;
  for (let i = -3; i <= 3; i++) { ctx.strokeStyle = "#c9a3cf"; ctx.lineWidth = Math.max(0.4, R * 0.02); ctx.beginPath(); ctx.moveTo(i * R * 0.05, R * 0.2); ctx.quadraticCurveTo(i * R * 0.2, -R * 0.3, i * R * 0.24, -R * 0.72); ctx.stroke(); }
  ctx.globalAlpha = 1;
  for (const d of [-1, 1]) {
    ctx.save(); ctx.translate(d * R * 0.17, R * 0.22); ctx.rotate(d * 0.32);
    ctx.fillStyle = shade(ctx, -R * 0.5, R * 0.5, "#f7dff0", "#cf9fce"); ctx.strokeStyle = "#a678ac"; ctx.lineWidth = Math.max(0.5, R * 0.03);
    ctx.beginPath(); ctx.ellipse(0, 0, R * 0.24, R * 0.46, 0, 0, TAU); ctx.fill(); ctx.stroke(); ctx.restore();
  }
  ctx.fillStyle = "#dbe9b0"; oval(ctx, 0, R * 0.42, R * 0.13, R * 0.27);
}
function paintBush(ctx, key) {
  for (const [x, y] of [[-30, -120], [28, -150], [0, -190], [-14, -230], [20, -90]]) line(ctx, "#4c7a3b", 5, [0, 0], [x * 0.5, y * 0.55], [x, y]);
  for (let i = 0; i < 74; i++) {
    const a = rnd(i, 3) * TAU, q = Math.sqrt(rnd(i, 4));
    const x = Math.cos(a) * q * 64, y = -140 + Math.sin(a) * q * 122;
    const turn = Math.atan2(y + 140, x) + (rnd(i, 5) - 0.5);
    leaf(ctx, x, y, turn, 33, 12, i < 38);
  }
  for (const [x, y, r] of [[-44, -106, 13], [42, -128, 14], [-34, -232, 13], [30, -246, 12], [8, -78, 12], [-50, -168, 11], [48, -190, 12]]) { ctx.save(); ctx.translate(x, y); ctx.rotate(x); paintTrumpet(ctx, r, key); ctx.restore(); }
}
function drawPlant(ctx, g, s, b, grow) {
  const p = plantAt(s, b.bed);
  if (!p) return;
  const u = g.H / 300, W = 176 * u, HH = 322 * u;
  const flower = s.kind === "flower", key = flower ? look(p.g, "flower") : "pea";
  const c = sprite("plant-" + key, W, HH, (q, w, h) => { q.translate(w / 2, h - 2 * u); q.scale(u, u); flower ? paintBush(q, key) : paintPeaPlant(q); });
  ctx.save(); ctx.translate(b.x, g.soil);
  ctx.transform(1, 0, Math.sin(s._clock * 0.9 + b.bed * 2) * 0.012, 1, 0, 0);
  const e = grow >= 1 ? 1 : backOut(grow);
  ctx.scale(0.4 + 0.6 * e, Math.max(0.02, e));
  ctx.drawImage(c, -W / 2, -HH + 2 * u, W, HH);
  ctx.restore();
}
function drawBloom(ctx, g, s, b, r, alpha = 1) {
  const p = plantAt(s, b.bed);
  if (!p || alpha <= 0) return;
  const sway = Math.sin(s._clock * 0.9 + b.bed * 2) * 0.012 * g.H * 0.7;
  const x = b.flower.x + sway, y = b.flower.y;
  ctx.save(); ctx.globalAlpha *= alpha;
  if (s.kind === "flower") drawToken(ctx, look(p.g, "flower"), "flower", x, y, r);
  else { const S = r * 2.5; ctx.drawImage(sprite("bloom", S, S, (q, w) => { q.translate(w / 2, w / 2); paintPeaFlower(q, w / 2.6); }), x - S / 2, y - S / 2, S, S); }
  ctx.restore();
}
function paintBag(ctx, R) {
  ctx.fillStyle = shade(ctx, -R, R, "#ecd3a2", "#c79f62"); ctx.strokeStyle = "#8f6a35"; ctx.lineWidth = Math.max(0.7, R * 0.05);
  ctx.beginPath(); ctx.moveTo(-R * 0.72, -R * 0.95);
  for (let i = 0; i <= 6; i++) ctx.lineTo(-R * 0.72 + i * R * 0.24, -R * (i % 2 ? 0.86 : 1));
  ctx.lineTo(R * 0.84, R * 0.62); ctx.quadraticCurveTo(R * 0.2, R * 0.75, R * 0.22, R * 0.98); ctx.lineTo(-R * 0.22, R * 0.98);
  ctx.quadraticCurveTo(-R * 0.2, R * 0.75, -R * 0.84, R * 0.62); ctx.closePath(); ctx.fill(); ctx.stroke();
  line(ctx, "rgba(143,106,53,.5)", R * 0.04, [-R * 0.3, -R * 0.8], [-R * 0.34, R * 0.5]); line(ctx, "rgba(255,255,255,.4)", R * 0.06, [R * 0.34, -R * 0.75], [R * 0.4, R * 0.45]);
  line(ctx, "#a33b2f", R * 0.11, [-R * 0.36, R * 0.7], [R * 0.36, R * 0.7]);
}
const drawBag = (ctx, x, y, r) => { const S = r * 2.3; ctx.drawImage(sprite("bag", S, S, (q, w) => { q.translate(w / 2, w / 2); paintBag(q, w / 2.3); }), x - S / 2, y - S / 2, S, S); };
/** Artist's brush with its tip at (0, 0). */
function drawBrush(ctx, x, y, len, loaded, rot = 0.6) {
  ctx.save(); ctx.translate(x, y); ctx.rotate(rot); const k = len / 100;
  ctx.fillStyle = shade(ctx, -100 * k, -34 * k, "#7d2f24", "#c2573d"); ctx.beginPath(); ctx.moveTo(-3.6 * k, -34 * k); ctx.quadraticCurveTo(-6 * k, -60 * k, -1.8 * k, -100 * k); ctx.lineTo(1.8 * k, -100 * k); ctx.quadraticCurveTo(6 * k, -60 * k, 3.6 * k, -34 * k); ctx.fill();
  ctx.fillStyle = "#d9dde2"; ctx.fillRect(-4.6 * k, -36 * k, 9.2 * k, 13 * k); ctx.fillStyle = "#98a1ab"; ctx.fillRect(1.6 * k, -36 * k, 3 * k, 13 * k);
  ctx.fillStyle = "#5b3b22"; ctx.beginPath(); ctx.moveTo(-5 * k, -23 * k); ctx.bezierCurveTo(-10 * k, -10 * k, -3 * k, -3 * k, 0, 0); ctx.bezierCurveTo(3 * k, -3 * k, 10 * k, -10 * k, 5 * k, -23 * k); ctx.fill();
  if (loaded) for (let i = 0; i < 16; i++) { ctx.fillStyle = i % 3 ? "#ffcf33" : "#fff0a0"; oval(ctx, (rnd(i, 1) - 0.5) * 15 * k, -rnd(i, 2) * 17 * k, 2.3 * k, 2.3 * k); }
  ctx.restore();
}

// ---------- the monastery garden ----------
function paintGarden(ctx, g) {
  const { w, small, soil, bench, H, head } = g;
  const u = H / 300;
  const eave = soil - 168 * u, base = soil - 26 * u;
  ctx.fillStyle = shade(ctx, 0, soil, "#a9c9e8", "#d8e2ee", "#fbe3c8"); ctx.fillRect(0, 0, w, soil + 4);
  const sun = ctx.createRadialGradient(w * 0.17, head + 40 * u, 4, w * 0.17, head + 40 * u, 230 * u);
  sun.addColorStop(0, "rgba(255,244,205,.95)"); sun.addColorStop(0.16, "rgba(255,236,180,.75)"); sun.addColorStop(1, "rgba(255,236,180,0)");
  ctx.fillStyle = sun; ctx.fillRect(0, 0, w, soil);
  // misty hills with pines
  [["#b3bfdc", 238, 26, 1.3], ["#93a9c8", 212, 20, 2.1], ["#7497a4", 186, 14, 3.4]].forEach(([c, up, amp, f], j) => {
    ctx.fillStyle = c; ctx.beginPath(); ctx.moveTo(0, soil);
    const y = x => soil - (up + amp * Math.sin((x / w) * f * TAU + j * 1.7) + amp * 0.5 * Math.sin((x / w) * f * 13 + j)) * u;
    for (let x = 0; x <= w + 6; x += 6) ctx.lineTo(x, y(x));
    ctx.lineTo(w, soil); ctx.fill();
    if (j) for (let i = 0; i < (small ? 16 : 30) * j; i++) {
      const x = rnd(i, j) * w, t = (12 + rnd(i, j + 5) * 15) * u * (j === 1 ? 0.8 : 1.35), top = y(x) - t * 1.5;
      ctx.fillStyle = j === 1 ? "#7f9abc" : "#54808a";
      for (let q = 0; q < 3; q++) { ctx.beginPath(); ctx.moveTo(x, top + q * t * 0.42); ctx.lineTo(x + t * (0.24 + q * 0.12), top + (q + 1.35) * t * 0.5); ctx.lineTo(x - t * (0.24 + q * 0.12), top + (q + 1.35) * t * 0.5); ctx.fill(); }
    }
  });
  // bell tower between beds 2 and 3
  const tx = w * 0.667, tw = 46 * u, ttop = soil - 262 * u;
  ctx.fillStyle = shade(ctx, ttop, eave, "#f6e6cb", "#ead2ac"); ctx.fillRect(tx - tw / 2, ttop, tw, eave - ttop + 6);
  ctx.fillStyle = "rgba(150,110,70,.22)"; ctx.fillRect(tx + tw * 0.18, ttop, tw * 0.32, eave - ttop + 6);
  ctx.fillStyle = shade(ctx, ttop - 40 * u, ttop, "#d5734a", "#a94e31"); ctx.beginPath(); ctx.moveTo(tx - tw * 0.64, ttop + 2); ctx.lineTo(tx, ttop - 38 * u); ctx.lineTo(tx + tw * 0.64, ttop + 2); ctx.fill();
  line(ctx, "#7a4a2c", 2.4 * u, [tx, ttop - 37 * u], [tx, ttop - 57 * u]); line(ctx, "#7a4a2c", 2.4 * u, [tx - 6 * u, ttop - 50 * u], [tx + 6 * u, ttop - 50 * u]);
  ctx.fillStyle = "#6d4c3a"; ctx.beginPath(); ctx.arc(tx, ttop + 22 * u, 10 * u, Math.PI, 0); ctx.lineTo(tx + 10 * u, ttop + 44 * u); ctx.lineTo(tx - 10 * u, ttop + 44 * u); ctx.fill();
  ctx.fillStyle = "#e0b04a"; ctx.beginPath(); ctx.arc(tx, ttop + 27 * u, 6 * u, Math.PI, 0); ctx.lineTo(tx + 8 * u, ttop + 38 * u); ctx.lineTo(tx - 8 * u, ttop + 38 * u); ctx.fill();
  // cloister: a tiled roof over a row of arches
  ctx.fillStyle = shade(ctx, eave, base, "#f8ead2", "#e8d0a9"); ctx.fillRect(0, eave, w, base - eave + 8);
  const n = Math.round(w / (72 * u)), aw = w / n;
  for (let i = 0; i < n; i++) {
    const x = (i + 0.5) * aw, r = aw * 0.33, top = eave + 34 * u + r;
    ctx.fillStyle = shade(ctx, top - r, base, "#8f6e5c", "#c39a72"); ctx.beginPath(); ctx.arc(x, top, r, Math.PI, 0); ctx.lineTo(x + r, base + 2); ctx.lineTo(x - r, base + 2); ctx.fill();
    ctx.fillStyle = "rgba(255,225,170,.35)"; ctx.beginPath(); ctx.moveTo(x - r * 0.1, base + 2); ctx.lineTo(x + r * 0.8, top + r * 0.2); ctx.lineTo(x + r, base + 2); ctx.fill();
    ctx.strokeStyle = "#d8b98c"; ctx.lineWidth = 4 * u; ctx.beginPath(); ctx.arc(x, top, r + 2 * u, Math.PI, 0); ctx.lineTo(x + r + 2 * u, base); ctx.moveTo(x - r - 2 * u, top); ctx.lineTo(x - r - 2 * u, base); ctx.stroke();
  }
  ctx.fillStyle = shade(ctx, eave - 30 * u, eave + 8 * u, "#dd8257", "#b0543a"); ctx.beginPath(); ctx.moveTo(-4, eave + 8 * u); ctx.lineTo(10 * u, eave - 28 * u); ctx.lineTo(w - 10 * u, eave - 28 * u); ctx.lineTo(w + 4, eave + 8 * u); ctx.fill();
  for (let x = 4 * u; x < w; x += 9 * u) line(ctx, "rgba(120,50,30,.35)", 1.3 * u, [x + (w / 2 - x) * 0.02, eave - 27 * u], [x, eave + 7 * u]);
  ctx.fillStyle = "rgba(90,45,25,.35)"; ctx.fillRect(0, eave + 7 * u, w, 4 * u);
  // hydrangeas along the wall
  for (let i = 0; i < w / (15 * u); i++) {
    const x = i * 15 * u + rnd(i, 1) * 8, r = (12 + rnd(i, 2) * 9) * u;
    ctx.fillStyle = i % 2 ? "#5d8f58" : "#4c7f50"; oval(ctx, x, base + 4 * u, r * 1.1, r);
    if (rnd(i, 3) > 0.42) {
      const c = ["#8fa5e6", "#c59ae0", "#f0a9c6"][Math.floor(rnd(i, 4) * 3)];
      for (let q = 0; q < 9; q++) { ctx.fillStyle = q % 3 ? c : "#fff"; ctx.globalAlpha = q % 3 ? 0.95 : 0.5; oval(ctx, x + (rnd(q, i) - 0.5) * r * 1.1, base - 4 * u + (rnd(i, q + 9) - 0.5) * r * 0.9, r * 0.26, r * 0.24); }
      ctx.globalAlpha = 1;
    }
  }
  // morning haze pushes the buildings back, so the plants stand out
  ctx.fillStyle = shade(ctx, eave - 60 * u, soil, "rgba(255,250,240,.18)", "rgba(255,248,232,.42)"); ctx.fillRect(0, 0, w, soil);
  // grass, then three raised beds
  ctx.fillStyle = shade(ctx, base + 10 * u, bench, "#a9c97a", "#6f9d4e"); ctx.fillRect(0, base + 12 * u, w, bench - base);
  for (const b of g.beds) {
    const bw = w / 6 - (small ? 4 : 14), y = soil - 3 * u;
    ctx.fillStyle = "rgba(50,40,20,.25)"; oval(ctx, b.x, y + 12 * u, bw * 1.04, 17 * u);
    ctx.fillStyle = "#c9b79a"; oval(ctx, b.x, y + 7 * u, bw, 17 * u);
    for (let i = 0; i < 22; i++) { const a = (i / 22) * Math.PI; ctx.fillStyle = i % 3 ? "#b6a386" : "#dccdb2"; oval(ctx, b.x + Math.cos(a) * bw * 0.95, y + 8 * u + Math.sin(a) * 15 * u, bw * 0.075, 6 * u); }
    ctx.fillStyle = shade(ctx, y - 12 * u, y + 16 * u, "#7d5636", "#4f321f"); oval(ctx, b.x, y + 3 * u, bw * 0.9, 14 * u);
    ctx.fillStyle = "rgba(255,220,170,.16)"; for (let i = 0; i < 14; i++) oval(ctx, b.x + (rnd(i, b.bed) - 0.5) * bw * 1.4, y + 2 * u + (rnd(i, 8) - 0.5) * 15 * u, 4 * u, 2 * u);
  }
  // the potting bench
  ctx.fillStyle = shade(ctx, bench, g.h, "#8a5c3b", "#5a3823"); ctx.fillRect(0, bench, w, g.h - bench);
  ctx.fillStyle = shade(ctx, bench, bench + (small ? 4 : 9), "#d79b67", "#a5714a"); ctx.fillRect(0, bench, w, small ? 3 : 7);
  ctx.globalAlpha = 0.16;
  for (let i = 0; i < 40; i++) { const y = bench + 10 + rnd(i, 2) * (g.h - bench); line(ctx, i % 2 ? "#2b170b" : "#e9b888", 1, [rnd(i, 1) * w, y], [rnd(i, 1) * w + 60 + rnd(i, 3) * 200, y + (rnd(i, 4) - 0.5) * 5]); }
  ctx.globalAlpha = 1;
}

// ---------- the customers: a bust in a 100 × 100 box centred on (0, 0) ----------
function paintCustomer(ctx, who, mood) {
  const skin = "#f2c79c", hair = { chef: "#5b4030", farmer: "#8d8a86", seller: "#2e2421", bride: "#3a2418", friar: "#6a4a32" }[who];
  const coat = { chef: "#ffffff", farmer: "#7a5b3e", seller: "#2f8f83", bride: "#fff7fa", friar: "#6b4a34" }[who];
  ctx.fillStyle = coat; ctx.beginPath(); ctx.moveTo(-44, 52); ctx.quadraticCurveTo(-40, 24, 0, 24); ctx.quadraticCurveTo(40, 24, 44, 52); ctx.fill();
  if (who === "bride") { ctx.fillStyle = "rgba(255,255,255,.75)"; ctx.beginPath(); ctx.moveTo(-14, -36); ctx.quadraticCurveTo(-52, -10, -44, 52); ctx.lineTo(44, 52); ctx.quadraticCurveTo(52, -10, 14, -36); ctx.fill(); }
  ctx.fillStyle = hair; if (who === "seller" || who === "bride") oval(ctx, 0, -2, 29, 33); else oval(ctx, 0, -6, 26, 26);
  ctx.fillStyle = "#e5b487"; ctx.fillRect(-7, 16, 14, 14);
  ctx.fillStyle = skin; oval(ctx, 0, 1, 23, 25); oval(ctx, -23, 3, 5, 6); oval(ctx, 23, 3, 5, 6);
  ctx.fillStyle = "rgba(233,120,100,.4)"; oval(ctx, -13, 9, 5, 3.4); oval(ctx, 13, 9, 5, 3.4);
  ctx.fillStyle = "#33231a";
  if (mood === "happy") for (const d of [-9, 9]) { ctx.strokeStyle = "#33231a"; ctx.lineWidth = 2.6; ctx.beginPath(); ctx.arc(d, 0, 4, Math.PI, 0); ctx.stroke(); }
  else { const r = mood === "wow" ? 3.6 : 2.8; oval(ctx, -9, -1, r, r + 0.6); oval(ctx, 9, -1, r, r + 0.6); }
  line(ctx, hair, 2.2, [-13, mood === "wow" ? -11 : -8], [-6, mood === "wow" ? -12.5 : -9]); line(ctx, hair, 2.2, [13, mood === "wow" ? -11 : -8], [6, mood === "wow" ? -12.5 : -9]);
  if (mood === "wow") { ctx.fillStyle = "#8f3a30"; oval(ctx, 0, 14, 3.6, 4.6); }
  else if (mood === "happy") { ctx.fillStyle = "#8f3a30"; ctx.beginPath(); ctx.arc(0, 10, 7.5, 0, Math.PI); ctx.fill(); }
  else { ctx.strokeStyle = "#8f3a30"; ctx.lineWidth = 2.2; ctx.beginPath(); ctx.arc(0, 8, 6.5, 0.3, Math.PI - 0.3); ctx.stroke(); }
  if (who === "chef") {
    ctx.fillStyle = "#5b4030"; oval(ctx, -5, 9.5, 5.5, 2, 0.25); oval(ctx, 5, 9.5, 5.5, 2, -0.25);
    ctx.fillStyle = "#fff"; ctx.strokeStyle = "#cfd3da"; ctx.lineWidth = 1.4; for (const [x, y, r] of [[-13, -35, 12], [13, -35, 12], [0, -40, 14]]) { oval(ctx, x, y, r, r); ctx.stroke(); }
    ctx.fillRect(-20, -34, 40, 17); ctx.strokeRect(-20, -26, 40, 9); line(ctx, "#c23b3b", 5, [-15, 30], [0, 36], [15, 30]);
  } else if (who === "farmer") { // nón lá
    ctx.fillStyle = shade(ctx, -52, -14, "#f7e3ad", "#d6b468"); ctx.beginPath(); ctx.moveTo(-44, -13); ctx.lineTo(0, -52); ctx.lineTo(44, -13); ctx.quadraticCurveTo(0, -5, -44, -13); ctx.fill();
    ctx.globalAlpha = 0.5; for (const q of [0.35, 0.6, 0.85]) line(ctx, "#a8843f", 1.2, [-44 * q, -52 + 39 * q], [0, -52 + 45 * q], [44 * q, -52 + 39 * q]); ctx.globalAlpha = 1;
    ctx.fillStyle = "#a5a19b"; oval(ctx, 0, 21, 10, 5);
  } else if (who === "seller") {
    ctx.fillStyle = "#e0574f"; ctx.beginPath(); ctx.arc(0, -4, 28, Math.PI * 1.02, -0.02 * Math.PI); ctx.quadraticCurveTo(0, -24, -28, -5); ctx.fill();
    ctx.fillStyle = "#ffe6a0"; for (const [x, y] of [[-16, -21], [0, -27], [16, -21], [8, -18], [-8, -18]]) oval(ctx, x, y, 2, 2);
  } else if (who === "bride") {
    ctx.fillStyle = hair; ctx.beginPath(); ctx.arc(0, -4, 25, Math.PI, 0); ctx.quadraticCurveTo(10, -18, 0, -18); ctx.quadraticCurveTo(-12, -16, -25, -4); ctx.fill();
    for (const [x, y] of [[-19, -21], [-9, -28], [2, -30], [13, -27], [21, -19]]) { ctx.save(); ctx.translate(x, y); paintTrumpet(ctx, 7, "h"); ctx.restore(); }
  } else {
    ctx.fillStyle = skin; oval(ctx, 0, -25, 14, 7); ctx.fillStyle = "#573a28"; ctx.beginPath(); ctx.moveTo(-30, 52); ctx.quadraticCurveTo(-26, 26, 0, 26); ctx.quadraticCurveTo(26, 26, 30, 52); ctx.lineTo(16, 52); ctx.quadraticCurveTo(0, 32, -16, 52); ctx.fill();
  }
}
function drawCustomer(ctx, who, mood, x, y, size) {
  ctx.drawImage(sprite(`who-${who}-${mood}`, size, size, (q, w) => { q.translate(w / 2, w / 2); q.scale(w / 108, w / 108); paintCustomer(q, who, mood); }), x, y, size, size);
}

// ---------- what the learner does ----------
const wake = s => { s._clock ??= 0; s._known ??= new Set(); };
const say = (s, title, sub = "", tone = "note", t = 6) => { s._toast = title ? { title, sub, tone, t } : null; };
const busy = s => !!s._open || !!s._poll;
const leftName = kind => ({ color: "hạt vàng", two: "hạt xanh, trơn", flower: "cây hoa hồng" })[kind];

function pickMission(s, api, id) {
  startMission(s, id);
  s._toast = s._pop = s._open = s._poll = s._arm = s._party = null;
  for (const b of BEDS) (s._sown ??= {})[b] = 0;
  api.sync();
}

function doCross(s, api, father, mother) {
  if (busy(s)) return;
  s._arm = s._pop = null;
  if (!pollinate(s, father, mother)) return say(s, "Luống này chưa có cây.", "", "warn");
  if (father === mother) say(s, `Cây ${mother} tự thụ phấn.`, "Túi giấy không cho phấn cây khác lọt vào: nhị và nhụy đều của cùng một cây.", "note", 4.5);
  else say(s, `Phấn cây ${father} đã chấm lên nhụy cây ${mother}.`, `Nhị của cây ${mother} được ngắt từ lúc còn nụ, nên hạt không thể do nó tự thụ phấn.`, "note", 4.5);
  s._poll = { t: 0, father, mother };
  api.emit("pollinated", { father, mother, self: father === mother ? 1 : 0 }, "action");
  api.sync();
}

function openCrop(s, api) {
  if (busy(s) || !canHarvest(s)) return;
  const crop = nextCrop(s).map(g => look(g, s.kind));
  s.shown = false;
  s._toast = s._podIn = null;
  s._open = { t: 0, crop, rank: rankOf(crop, s.kind), quick: totalOf(s) > 0 };
  api.sync();
}

/** The pods are open and the seeds are sorted: only now does the crop count. */
function commit(s, api) {
  const c = s.cross, pair = [c.gm, c.gf].sort().join() + s.kind, first = !s._known.has(pair);
  const r = harvest(s);
  if (!r) return;
  s._known.add(pair);
  api.emit("crop-opened", {
    count: r.count, target: r.got, expected: chanceOf(c.gm, c.gf, KINDS[s.kind].left, KINDS[s.kind].incomplete), guess: r.guess, total: r.total,
  }, "result");
  if (first && r.close) { api.emit("prediction-close", { guess: r.guess, actual: r.got, count: r.count }, "goal"); s._spark = 1; }
  checkSquare(s, api, false);
  closeJob(s, api);
  api.sync();
}

function closeJob(s, api) {
  if (!finish(s)) return;
  s._party = { t: 0 };
  if (s.mission === "green") api.emit("green-returned", { green: countLast(s).r, count: s.cross.harvests.at(-1) }, "goal");
  if (s.mission === "mystery") api.emit("plants-identified", { round: s.round + 1 }, "goal");
  if (s.mission === "combo") api.emit("new-combination", { greenRound: countLast(s).rd, count: s.cross.harvests.at(-1) }, "goal");
  if (s.mission === "pink") api.emit("all-pink", { count: s.cross.harvests.at(-1) }, "goal");
}

function plantSeed(s, api, bed, index) {
  if (busy(s) || !s.shown) return;
  if (isLocked(s)) return say(s, "Việc này không cần gieo thêm.", "Ba cây trong luống đang để xét, đừng nhổ cây nào.", "warn");
  const key = look(lastCrop(s)[index] ?? "aa", s.kind);
  const p = sow(s, bed, index);
  if (!p) return;
  (s._sown ??= {})[bed] = 0;
  say(s, "");
  if (s.kind === "color" && !(p.from === "F1" && !s.won)) say(s, `Cây ${bed} mọc từ ${traitName(key, s.kind)}.`, key === "d" ? "Nhìn ngoài không biết nó là AA hay Aa. Muốn biết phải xem đời con của nó." : "Hạt xanh là aa, vì có một allele A thôi là đã vàng.");
  api.emit("seed-sown", { bed, trait: KINDS[s.kind].order.indexOf(key) + 1 }, "action");
  api.sync();
}

function answer(s, api, bed, verdict) {
  const p = plantAt(s, bed);
  if (!p || busy(s)) return;
  s._pop = null;
  const seeds = p.kids;
  const r = setVerdict(s, bed, verdict);
  say(s, r.title, r.sub, r.ok ? "good" : "warn");
  api.emit("plant-judged", { bed, answer: verdict === "AA" ? 2 : 1, sound: r.ok ? 1 : 0, seeds }, "result");
  closeJob(s, api);
  api.sync();
}

function openBook(s, api, open) {
  if (busy(s)) return;
  if (open && !bookReady(s)) return say(s, "Sổ lai còn trắng.", s.cross ? "Mở quả xem hạt con đã, rồi vào sổ tìm lời giải." : "Thụ phấn cho cây và xem hạt con trước đã.", "warn");
  if (s.book === open) return;
  s.book = open;
  say(s, "");
  s._pop = s._arm = null;
  if (open) api.emit("book-opened", { seeds: totalOf(s) }, "action");
  api.sync();
}

function guessGene(s, api, who, gene, pair) {
  pair === undefined ? cycleHypothesis(s, who, gene) : setHypothesis(s, who, gene, pair);
  const bad = clash(s, who);
  say(s, bad ? "Kiểu gene này không hợp." : "", bad, "warn");
  api.sync();
}
function writeGamete(s, api, token, side, index) {
  const r = placeGamete(s, token, side, index);
  if (!r) return;
  if (!r.ok) say(s, r.title, r.sub, "warn");
  else { say(s, ""); s._ink = { side: r.side, index: r.index, t: 0 }; checkSquare(s, api, true); }
  api.sync();
}
/** Report a finished square, and once per cross that it explains the seeds. */
function checkSquare(s, api, written) {
  const c = compare(s);
  if (c.status === "open") return;
  if (written) api.emit("square-checked", { fits: ["fits", "few"].includes(c.status) ? 1 : c.status === "untested" ? 0 : -1, seeds: totalOf(s) }, "result");
  if (explainsNow(s)) { api.emit("square-explains", { seeds: totalOf(s) }, "goal"); s._spark = 1; }
}

const chooseBatch = (s, api, n) => {
  if (busy(s) || (n === s.batch && !s.shown)) return;
  setBatch(s, n);
  s._podIn = { t: 0.5 };
  say(s, "");
  api.emit("param", { key: "batch", value: n }, "param");
  api.sync();
};

// ---------- panel pieces the kit does not have ----------
const dom = (tag, props = {}, ...kids) => { const n = Object.assign(document.createElement(tag), props); n.append(...kids); return n; };
const rowOf = kids => { const r = dom("div", {}, ...kids); r.style.cssText = "display:flex;gap:8px;flex-wrap:wrap"; for (const k of kids) k.style.flex = "1 1 70px"; return r; };
/** A button whose label follows the state. */
const live = ({ label, action, primary, ...more }) => ({
  type: "custom", ...more,
  render(box, api) {
    const b = dom("button", { type: "button", className: primary ? "primary" : "" });
    b.style.width = "100%";
    b.addEventListener("click", () => { wake(api.state); action(api.state, api); });
    box.append(b);
    return () => { b.textContent = label(api.state); };
  },
});
const heading = (label, visible) => ({ type: "heading", label, ...(visible && { visible }) });
const bedOptions = BEDS.map(value => ({ value, label: `Cây ${value}` }));
const inFree = s => s.mission === "free";

const guessControl = {
  type: "custom", visible: s => !!s.cross && !s.shown, disabled: busy,
  render(box, api) {
    const out = dom("output"), input = dom("input", { type: "range", min: 0, step: 1 }), name = dom("span");
    const head = dom("span", { className: "row-head" }, name, out);
    const row = dom("label", { className: "row slider" }, head, input);
    const show = () => {
      const s = api.state;
      input.max = s.batch;
      input.value = s.guess < 0 ? s.batch / 2 : s.guess;
      input.style.setProperty("--fill", `${(input.value / s.batch) * 100}%`);
      name.textContent = `Em đoán số ${leftName(s.kind)}`;
      out.textContent = s.guess < 0 ? "chưa đoán" : `${s.guess} / ${s.batch}`;
    };
    input.addEventListener("input", () => { setGuess(api.state, Number(input.value)); show(); api.redraw(); });
    input.addEventListener("change", () => { setGuess(api.state, Number(input.value)); api.emit("param", { key: "guess", value: api.state.guess }, "param"); api.sync(); });
    box.append(row);
    return show;
  },
};
const sowControl = {
  type: "custom", visible: s => s.shown && !isLocked(s),
  render(box, api) {
    const bed = dom("select"), kinds = dom("div");
    bed.setAttribute("aria-label", "Luống để gieo");
    for (const i of BEDS) bed.append(dom("option", { value: i, textContent: `Vào luống ${i}` }));
    bed.value = "3"; bed.style.width = "100%"; bed.style.marginBottom = "8px";
    box.append(bed, kinds);
    let was = "", turn = 0;
    return () => {
      const s = api.state;
      const keys = s.shown ? KINDS[s.kind].order.filter(k => countLast(s)[k] > 0) : [];
      const now = s.kind + keys.join();
      if (now === was) return;
      was = now;
      kinds.replaceChildren(rowOf(keys.map(key => {
        const b = dom("button", { type: "button", textContent: s.kind === "flower" ? `Trồng 1 cây ${phenotypeName(key, s.kind)}` : `Gieo 1 hạt ${phenotypeName(key, s.kind)}` });
        b.addEventListener("click", () => {
          const at = lastCrop(api.state).map((g, i) => (look(g, api.state.kind) === key ? i : -1)).filter(i => i >= 0);
          plantSeed(api.state, api, Number(bed.value), at[turn++ % at.length]);
        });
        return b;
      })));
    };
  },
};
const verdictControl = {
  type: "custom", visible: s => s.mission === "mystery",
  render(box, api) {
    for (const bed of [1, 3]) {
      const mk = (v, text) => { const b = dom("button", { type: "button", textContent: text }); b.addEventListener("click", () => { wake(api.state); answer(api.state, api, bed, v); }); return b; };
      const t = dom("div", { className: "row-head", textContent: `Cây ${bed} là gì?` }); t.style.margin = "4px 0 6px";
      box.append(t, rowOf([mk("Aa", `Cây ${bed}: chắc chắn Aa`), mk("AA", `Cây ${bed}: rất có thể AA`)]));
    }
  },
};
const packetControl = bed => ({
  type: "custom", visible: inFree,
  render(box, api) {
    const select = dom("select"), head = dom("span", { className: "row-head", textContent: `Luống ${bed}` });
    select.style.width = "100%";
    box.append(dom("label", { className: "row" }, head, select));
    let was = "";
    select.addEventListener("change", () => { if (select.value !== "same") sowPacket(api.state, api, bed, select.value); });
    return () => {
      const s = api.state, p = plantAt(s, bed);
      if (was !== s.kind) {
        was = s.kind;
        select.replaceChildren(...["", ...Object.keys(PACKETS[s.kind])].map(id => dom("option", { value: id, textContent: id ? packetLabel(s.kind, id, true) : "(để trống)" })), dom("option", { value: "same", textContent: "cây gieo từ khay" }));
      }
      const id = !p ? "" : Object.keys(PACKETS[s.kind]).find(q => PACKETS[s.kind][q][0] === p.g && PACKETS[s.kind][q][1] === p.from) ?? "same";
      select.value = id;
    };
  },
});
const packetLabel = (kind, id, long) => {
  const [g, from] = PACKETS[kind][id], name = phenotypeName(look(g, kind), kind);
  return from === "F1" ? (kind === "flower" ? "hồng (F1)" : `${name} (F1)`) : long ? `${name}, thuần chủng` : name;
};
function sowPacket(s, api, bed, id) {
  if (busy(s) || !setBed(s, bed, id)) return;
  s._pop = null;
  (s._sown ??= {})[bed] = 0;
  api.emit("packet-sown", { bed, empty: id ? 0 : 1 }, "action");
  api.sync();
}
const bookControl = {
  type: "custom", visible: s => s.book,
  render(box, api) {
    const holder = dom("div"); holder.style.cssText = "display:flex;flex-direction:column;gap:8px";
    box.append(holder);
    let was = "", picks = [];
    return () => {
      const s = api.state;
      if (!s.book) return;
      const { genes } = KINDS[s.kind], self = s.cross.self, now = s.kind + self;
      if (now !== was) {
        was = now; picks = [];
        const rows = [];
        for (const who of self ? ["m"] : ["m", "f"]) for (let gene = 0; gene < genes; gene++) {
          const pick = dom("select");
          pick.append(...["??", ...PAIRS[gene]].map(v => dom("option", { value: v, textContent: v === "??" ? "chưa đoán" : v })));
          pick.addEventListener("change", () => guessGene(api.state, api, who, gene, pick.value));
          picks.push([pick, who, gene]);
          rows.push(dom("label", { className: "row" }, dom("span", { className: "row-head", textContent: `Kiểu gene ${self ? "của cây" : who === "m" ? "cây mẹ" : "cây bố"}${genes > 1 ? (gene ? ", cặp B b" : ", cặp A a") : ""}` }), pick));
        }
        const tokens = tokensOf(s).map(t => { const b = dom("button", { type: "button", textContent: t }); b.setAttribute("aria-label", `Ghi giao tử ${t}`); b.addEventListener("click", () => writeGamete(api.state, api, t)); return b; });
        const note = dom("span", { className: "row-head", textContent: "Ghi giao tử vào ô trống tiếp theo" });
        const r = rowOf(tokens); for (const t of tokens) t.style.flex = "1 1 44px";
        holder.replaceChildren(...rows, note, r);
      }
      for (const [pick, who, gene] of picks) pick.value = (who === "m" ? s.hm : s.hf).slice(gene * 2, gene * 2 + 2);
    };
  },
};

// ---------- the notebook ----------
function bookGeo(g, s) {
  const { w, h, small } = g, top = g.head + (small ? 1 : 6), two = w >= 720 && !small;
  const H = Math.min(h - top - g.foot - (small ? 2 : 6), 506), W = two ? Math.min(w - 32, 852) : Math.min(w - 8, 520);
  const box = { x: (w - W) / 2, y: top, w: W, h: H };
  const L = { box, two, chips: [], slots: [], tokens: [], tabs: [] };
  const pageW = two ? W / 2 - 34 : W - (small ? 18 : 36);
  if (two) L.close = { x: box.x + W - 114, y: box.y + 12, w: 98, h: 34 };
  else {
    const e = small ? 6 : 14, tw = (W - 2 * e - 12) / 3, th = small ? 26 : 34;
    L.tabs = ["square", "plot"].map((id, i) => ({ id, x: box.x + e + i * (tw + 6), y: box.y + e - 1, w: tw, h: th }));
    L.close = { x: box.x + e + 2 * (tw + 6), y: box.y + e - 1, w: tw, h: th };
  }
  const py = two ? box.y + 14 : L.close.y + L.close.h + 4;
  L.left = { x: box.x + (small ? 9 : 18), y: py, w: pageW, h: box.y + H - py - (small ? 6 : 16) };
  L.right = { ...L.left, x: two ? box.x + W / 2 + 18 : L.left.x };
  L.showSquare = two || s.page !== "plot";
  L.showPlot = two || s.page === "plot";
  if (!L.showSquare || !s.cross) return L;

  const p = L.left, genes = KINDS[s.kind].genes;
  L.convY = p.y + (two ? 42 : 8);
  const chipH = small ? 28 : 38, chipW = small ? 40 : 54;
  L.parentY = L.convY + (small ? 9 : 16);
  for (const who of s.cross.self ? ["m"] : ["m", "f"]) for (let gene = 0; gene < genes; gene++) {
    const half = who === "m" ? 0 : p.w / 2 + 10, end = s.cross.self ? p.x + p.w * 0.5 + (genes * (chipW + 4)) : p.x + half + p.w / 2 - 10;
    L.chips.push({ who, gene, x: end - (genes - gene) * (chipW + 4), y: L.parentY, w: chipW, h: chipH });
  }
  const gy = L.parentY + chipH + (small ? 6 : 14);
  const below = small ? 0 : 88; // the result lines go under the grid when there is room
  const nR = s.rows.length || genes * 2, nC = s.cols.length || genes * 2;
  const hdr = small ? 34 : 46;
  const S = Math.min(p.y + p.h - gy - below, p.w * 0.63);
  const cell = Math.min((S - hdr) / Math.max(nR, nC), small ? 82 : 100);
  Object.assign(L, { gx: p.x, gy, hdr, cell, nR, nC });
  s.rows.forEach((_, i) => L.slots.push({ side: "row", index: i, x: p.x, y: gy + hdr + i * cell, w: hdr, h: cell }));
  s.cols.forEach((_, i) => L.slots.push({ side: "col", index: i, x: p.x + hdr + i * cell, y: gy, w: cell, h: hdr }));
  const rx = p.x + Math.max(hdr + cell * nC, p.w * 0.6) + (small ? 9 : 14), rw = p.x + p.w - rx, th = small ? 33 : 42;
  L.side = { x: rx, y: gy, w: rw };
  tokensOf(s).forEach((t, i) => L.tokens.push({ t, x: rx + (i % 2) * (rw / 2 + 2), y: gy + (small ? 14 : 22) + Math.floor(i / 2) * (th + 5), w: rw / 2 - 2, h: th }));
  L.sideEnd = L.tokens.at(-1).y + th + (small ? 6 : 12);
  return L;
}
const PAPER = "#fbf3dc";
function drawGamete(ctx, t, x, y, w, h, color, lift) {
  ctx.save();
  if (lift) { ctx.shadowColor = "rgba(60,40,20,.4)"; ctx.shadowBlur = 10; ctx.shadowOffsetY = 5; }
  ctx.fillStyle = "#fffdf6"; ctx.strokeStyle = color; ctx.lineWidth = 1.8; rr(ctx, x, y, w, h, h / 2); ctx.fill(); ctx.shadowColor = "transparent"; ctx.stroke();
  txt(ctx, t, x + w / 2, y + h / 2 + 0.5, { size: Math.min(h * 0.5, w * 0.42), weight: 800, color, align: "center" });
  ctx.restore();
}
function drawBook(ctx, s, g) {
  const L = bookGeo(g, s), { box, two } = L, { small } = g;
  ctx.fillStyle = "rgba(38,24,14,.5)"; ctx.fillRect(0, g.head, g.w, g.h - g.head);
  ctx.save(); ctx.shadowColor = "rgba(0,0,0,.4)"; ctx.shadowBlur = 18; ctx.shadowOffsetY = 6;
  ctx.fillStyle = "#6f3b2a"; rr(ctx, box.x, box.y, box.w, box.h, small ? 8 : 14); ctx.fill(); ctx.restore();
  const m = small ? 3 : 7;
  ctx.fillStyle = PAPER; rr(ctx, box.x + m, box.y + m, box.w - 2 * m, box.h - 2 * m, small ? 6 : 9); ctx.fill();
  if (two) { const x = box.x + box.w / 2, q = ctx.createLinearGradient(x - 26, 0, x + 26, 0); q.addColorStop(0, "rgba(120,80,40,0)"); q.addColorStop(0.5, "rgba(120,80,40,.38)"); q.addColorStop(1, "rgba(120,80,40,0)"); ctx.fillStyle = q; ctx.fillRect(x - 26, box.y + m, 52, box.h - 2 * m); }
  for (const t of L.tabs) {
    const on = t.id === s.page;
    ctx.fillStyle = on ? "#8a4b32" : "#ead9b4"; rr(ctx, t.x, t.y, t.w, t.h, 7); ctx.fill();
    fit(ctx, t.id === "square" ? "Sơ đồ lai" : "Các lần hái", t.x + t.w / 2, t.y + t.h / 2, t.w - 8, { size: 12, weight: 700, color: on ? "#fff" : INK, align: "center" });
  }
  ctx.fillStyle = "#fff"; ctx.strokeStyle = "#8a4b32"; ctx.lineWidth = 1.4; rr(ctx, L.close.x, L.close.y, L.close.w, L.close.h, 8); ctx.fill(); ctx.stroke();
  fit(ctx, "Đóng sổ", L.close.x + L.close.w / 2, L.close.y + L.close.h / 2, L.close.w - 8, { size: small ? 12 : 14, weight: 700, color: "#8a4b32", align: "center" });
  if (L.showSquare) drawSquarePage(ctx, s, g, L);
  if (L.showPlot) drawPlotPage(ctx, s, g, L);
}
function drawSquarePage(ctx, s, g, L) {
  const { small } = g, p = L.left, c = s.cross, kind = s.kind, f = small ? 10.5 : 13;
  if (L.two) txt(ctx, "Sơ đồ lai", p.x, p.y + 14, { size: 20, weight: 800, color: "#6f3b2a" });
  const conv = { color: "Quy ước: A hạt vàng (trội), a hạt xanh (lặn)", two: "A vàng, a xanh; B trơn, b nhăn (A, B trội)", flower: "Quy ước: AA đỏ, Aa hồng, aa trắng" }[kind];
  fit(ctx, conv, p.x, L.convY, p.w, { size: f, color: "#6b4c33" });
  // the two parents and what the learner thinks they are
  const cy = L.chips[0].y + L.chips[0].h / 2, ir = small ? 7 : 11;
  const parents = c.self ? [["m", c.gm, "Cây tự thụ phấn", p.x, INK]] : [["m", c.gm, "♀ mẹ", p.x, FEMALE], ["f", c.gf, "♂ bố", p.x + p.w / 2 + 12, MALE]];
  for (const [who, gen, name, x, color] of parents) {
    const first = L.chips.find(q => q.who === who), room = first.x - x - ir * 2 - 8;
    fit(ctx, name, x, cy, room, { size: small ? 11.5 : 14, weight: 700, color });
    drawToken(ctx, look(gen, kind), kind, first.x - ir - 4, cy, ir);
  }
  if (!c.self) txt(ctx, "×", p.x + p.w / 2, cy, { size: small ? 14 : 18, weight: 700, align: "center" });
  for (const q of L.chips) {
    const v = (q.who === "m" ? s.hm : s.hf).slice(q.gene * 2, q.gene * 2 + 2), bad = !!clash(s, q.who), blank = v === "??";
    ctx.fillStyle = blank ? "#fff7d9" : "#fffdf6"; ctx.strokeStyle = bad ? "#c9302c" : blank ? "#d08a1e" : c.self ? "#6f3b2a" : q.who === "m" ? FEMALE : MALE;
    ctx.lineWidth = blank ? 1.6 + 0.8 * Math.sin(s._clock * 4) ** 2 : 2; ctx.setLineDash(blank ? [4, 3] : []); rr(ctx, q.x, q.y, q.w, q.h, 7); ctx.fill(); ctx.stroke(); ctx.setLineDash([]);
    txt(ctx, v, q.x + q.w / 2, q.y + q.h / 2 + 0.5, { size: small ? 14 : 18, weight: 800, align: "center", color: bad ? "#c9302c" : INK });
  }
  // the square
  const { gx, gy, hdr, cell, nR, nC } = L, X = gx + hdr, Y = gy + hdr;
  ctx.fillStyle = "#f3dfe2"; ctx.fillRect(gx, Y, hdr, cell * nR); ctx.fillStyle = "#dde6f6"; ctx.fillRect(X, gy, cell * nC, hdr);
  txt(ctx, "♀", gx + hdr * 0.28, gy + hdr * 0.7, { size: hdr * 0.4, weight: 700, color: FEMALE, align: "center" }); txt(ctx, "♂", gx + hdr * 0.7, gy + hdr * 0.3, { size: hdr * 0.4, weight: 700, color: MALE, align: "center" });
  const ready = isWritten(s.hm) && isWritten(s.hf);
  for (let i = 0; i < nR; i++) for (let j = 0; j < nC; j++) {
    const x = X + j * cell, y = Y + i * cell, a = s.rows[i], b = s.cols[j];
    ctx.fillStyle = "#fffdf6"; ctx.fillRect(x, y, cell, cell);
    if (!a || !b) continue;
    const child = [...a].map((ch, n) => (ch <= b[n] ? ch + b[n] : b[n] + ch)).join(""), key = look(child, kind);
    const fresh = s._ink && (s._ink.side === "row" ? s._ink.index === i : s._ink.index === j) ? backOut(clamp(s._ink.t * 2.5 - (s._ink.side === "row" ? j : i) * 0.2, 0, 1)) : 1;
    ctx.save(); ctx.globalAlpha = 0.3 * clamp(fresh, 0, 1); ctx.fillStyle = (kind === "flower" ? PETAL[key] : PEA[key[0]])[1]; ctx.fillRect(x, y, cell, cell); ctx.restore();
    const r = cell * (cell > 60 ? 0.24 : 0.2);
    ctx.save(); ctx.translate(x + cell / 2, y + cell * 0.64); ctx.scale(fresh, fresh); drawToken(ctx, key, kind, 0, 0, r); ctx.restore();
    txt(ctx, child, x + cell / 2, y + cell * 0.22, { size: clamp(cell * 0.24, 8.5, 18), weight: 800, align: "center" });
  }
  ctx.strokeStyle = "#8b6a4a"; ctx.lineWidth = 1.2; ctx.beginPath();
  for (let i = 0; i <= nR; i++) { ctx.moveTo(gx, Y + i * cell); ctx.lineTo(X + nC * cell, Y + i * cell); }
  for (let j = 0; j <= nC; j++) { ctx.moveTo(X + j * cell, gy); ctx.lineTo(X + j * cell, Y + nR * cell); }
  ctx.moveTo(gx, gy); ctx.lineTo(X, Y); ctx.rect(gx, gy, hdr + nC * cell, hdr + nR * cell); ctx.stroke();
  const held = s._grab?.type === "gamete" ? s._grab : null;
  for (const q of L.slots) {
    const v = (q.side === "row" ? s.rows : s.cols)[q.index], color = q.side === "row" ? FEMALE : MALE, hot = held && inside(q, held, 6);
    if (v) { const w = Math.min(q.w - 5, 46), h = Math.min(q.h - 6, small ? 24 : 32); drawGamete(ctx, v, q.x + (q.w - w) / 2, q.y + (q.h - h) / 2, w, h, color); continue; }
    ctx.setLineDash([4, 3]); ctx.strokeStyle = color; ctx.lineWidth = hot ? 3 : 1.4 + (held ? 0.8 * Math.sin(s._clock * 6) ** 2 : 0); ctx.fillStyle = hot ? "rgba(255,214,90,.5)" : "rgba(255,255,255,.6)";
    rr(ctx, q.x + 3, q.y + 3, q.w - 6, q.h - 6, 9); ctx.fill(); ctx.stroke(); ctx.setLineDash([]);
  }
  if (!ready) {
    const w = nC * cell, note = "Đoán kiểu gene bố mẹ ở trên trước";
    const lines = wrap(ctx, c.self ? "Đoán kiểu gene của cây ở trên trước" : note, w - 26, small ? 11 : 14, 600), lh = small ? 15 : 20;
    ctx.fillStyle = "#fff3cf"; rr(ctx, X + 7, Y + cell * nR * 0.38 - lh * 0.8, w - 14, lh * (lines.length + 0.6), 8); ctx.fill();
    lines.forEach((t, i) => txt(ctx, t, X + w / 2, Y + cell * nR * 0.38 + i * (small ? 15 : 20), { size: small ? 11 : 14, weight: 600, align: "center", color: "#9a7a55" }));
  }
  // the box of gametes
  fit(ctx, "Kéo giao tử vào ô:", L.side.x, gy + 5, L.side.w, { size: small ? 10 : 13, weight: 700, color: "#6b4c33" });
  ctx.save(); if (!ready) ctx.globalAlpha = 0.4;
  for (const q of L.tokens) if (!(held && held.token === q.t && held.moved)) drawGamete(ctx, q.t, q.x, q.y, q.w, q.h, "#8a4b32"); else { ctx.globalAlpha = 0.3; drawGamete(ctx, q.t, q.x, q.y, q.w, q.h, "#8a4b32"); ctx.globalAlpha = 1; }
  ctx.restore();
  // a common mix-up, where the page has room for it
  const moral = kind === "flower" ? "Trội không hoàn toàn: cây Aa không giống AA, cũng không giống aa." : "Trội không có nghĩa là khoẻ hơn hay nhiều hơn: chỉ cần một allele trội là tính trạng đó hiện ra.";
  const mf = small ? 10 : 12.5, mh = small ? 12.5 : 17, ml = wrap(ctx, moral, p.w, mf, 500), my = p.y + p.h - (ml.length - 0.5) * mh;
  if (my - mh > Y + nR * cell + (small ? 0 : 56)) ml.forEach((t, i) => txt(ctx, t, p.x, my + i * mh, { size: mf, weight: 500, color: "#6b4c33" }));
  // what the finished square says
  const sq = squareOf(s);
  if (!sq) return;
  const wide = !small, x = wide ? p.x : L.side.x, maxW = wide ? p.w : L.side.w;
  let y = wide ? Y + nR * cell + 20 : L.sideEnd + 4;
  const rat = list => ratio(list.map(q => q.count));
  const ph = rat(sq.phenotypes), ge = rat(sq.genotypes), lh = small ? 13 : 20, head = { size: small ? 10 : 13, weight: 700, color: "#6b4c33" };
  const put = (text, style) => { for (const t of wrap(ctx, text, maxW, style.size, style.weight ?? 400)) { txt(ctx, t, x, y, style); y += lh; } };
  if (kind !== "two") put(`Kiểu gene: ${ge.length === 1 ? "toàn" : ""} ${sq.genotypes.map((q, i) => `${ge.length === 1 ? "" : ge[i]} ${q.genotype}`).join(" : ")}`.replace(/ +/g, " "), { ...head, weight: 600 });
  if (kind === "two" && small) { put("Kiểu hình:", head); sq.phenotypes.forEach((q, i) => { drawToken(ctx, q.key, kind, x + 5, y, 5); fit(ctx, `${ph.length === 1 ? "toàn" : ph[i]} ${phenotypeName(q.key, kind)}`, x + 14, y, maxW - 14, { ...head, weight: 600 }); y += lh; }); }
  else put(`Kiểu hình: ${sq.phenotypes.map((q, i) => `${ph.length === 1 ? "toàn" : ph[i]} ${phenotypeName(q.key, kind).replace(",", "")}`).join(" : ")}`, { ...head, size: small ? 10.5 : 14.5, color: GREEN });
}
function drawPlotPage(ctx, s, g, L) {
  const { small } = g, p = L.right, list = history(s), kind = s.kind, f = small ? 10.5 : 13;
  if (L.two) txt(ctx, "Các lần hái", p.x, p.y + 14, { size: 20, weight: 800, color: "#6f3b2a" });
  let y = p.y + (L.two ? 42 : 8);
  fit(ctx, `Mỗi chấm là một lần hái: bao nhiêu phần là ${leftName(kind)}?`, p.x, y, p.w, { size: f, color: "#6b4c33" });
  const x0 = p.x + (small ? 44 : 62), x1 = p.x + p.w - (small ? 12 : 18), at = q => x0 + q * (x1 - x0);
  const rowH = small ? 36 : 54; y += small ? 22 : 34;
  const top = y - (small ? 6 : 10), end = y + rowH * 4;
  ctx.fillStyle = "#fffaf0"; ctx.fillRect(x0, top, x1 - x0, end - top);
  for (const q of [0, 0.25, 0.5, 0.75, 1]) { line(ctx, "#dcc9a2", 1, [at(q), top], [at(q), end]); txt(ctx, `${fmt(q * 100, 0)} %`, at(q), end + (small ? 8 : 12), { size: small ? 9.5 : 12, align: "center", color: "#6b4c33" }); }
  const th = theory(s);
  if (th !== null) { ctx.setLineDash([6, 4]); line(ctx, GREEN, 2, [at(th), top], [at(th), end]); ctx.setLineDash([]); }
  const color = kind === "color" ? PEA.d : kind === "two" ? PEA.r : PETAL.h, R = small ? 4.4 : 6.5;
  SIZES.concat("all").forEach((n, i) => {
    const cy = y + rowH * (i + 0.5) - 2, items = n === "all" ? (list.length ? [{ n: totalOf(s), left: list.reduce((a, q) => a + q.left, 0) }] : []) : list.filter(q => q.n === n);
    line(ctx, "#cdb588", 1, [x0, y + rowH * (i + 1) - 3], [x1, y + rowH * (i + 1) - 3]);
    txt(ctx, n === "all" ? "Gộp lại" : `${n} ${KINDS[kind].noun}`, x0 - 6, cy, { size: small ? 10 : 13, weight: 700, align: "right", color: n === "all" ? GREEN : INK });
    const put = [];
    for (const q of items) {
      const x = at(q.left / q.n), k = put.filter(v => Math.abs(v - x) < R * 1.5).length; put.push(x);
      const dy = (k % 2 ? -1 : 1) * Math.ceil(k / 2) * R * 1.25, yy = cy + clamp(dy, -rowH * 0.36, rowH * 0.36);
      ctx.fillStyle = color[1]; ctx.strokeStyle = color[2]; ctx.lineWidth = 1.4; ctx.beginPath();
      if (n === "all") { const D = R * 1.35; ctx.moveTo(x, yy - D); ctx.lineTo(x + D, yy); ctx.lineTo(x, yy + D); ctx.lineTo(x - D, yy); ctx.closePath(); } else ctx.arc(x, yy, R, 0, TAU);
      ctx.fill(); ctx.stroke();
    }
  });
  y = end + (small ? 24 : 40);
  const lh = small ? 13.5 : 19, put = (text, style) => { // whole sentences only
    const lines = wrap(ctx, text, p.w, style.size, style.weight ?? 400);
    if (y + (lines.length - 0.5) * lh <= p.y + p.h) for (const t of lines) { txt(ctx, t, p.x, y, style); y += lh; }
  };
  const all = countAll(s), n = totalOf(s);
  put(n ? `Gộp ${fmt(n, 0)} ${KINDS[kind].noun}: ${countWords(all, kind)}.` : "Chưa mở quả nào của phép lai này.", { size: f + 0.5, weight: 700 });
  if (th !== null) put(`Nét đứt xanh: sơ đồ lai của em cho mỗi ${KINDS[kind].noun} khả năng ${fmt(th * 100, 2)} % là ${leftName(kind)}.`, { size: f, color: GREEN, weight: 600 });
  put(`Hái ít thì các chấm thường tản xa nhau, hái nhiều thì thường tụ lại. Khả năng là của từng ${KINDS[kind].noun}, không phải số chia sẵn cho mỗi nhóm.`, { size: f, color: "#6b4c33" });
}
const bookLine = s => {
  const parents = s.cross.self ? isWritten(s.hm) : isWritten(s.hm) && isWritten(s.hf);
  if (!parents) return { title: "Bên trong bố mẹ có những allele nào?", sub: "Chạm vào ô ?? để đoán kiểu gene, rồi thử xem có khớp với hạt đã hái không." };
  const c = compare(s);
  if (c.status === "open") return { title: "Mỗi giao tử mang gì từ cây bố, cây mẹ?", sub: "Kéo giao tử vào các ô ở mép bảng, hoặc chạm để ghi vào ô trống tiếp theo." };
  return { ...c, tone: c.status === "fits" ? "good" : ["few", "untested"].includes(c.status) ? "note" : "warn" };
};

// ---------- the scene ----------
function drawHead(ctx, s, g) {
  const { small, w } = g, t = s._toast, won = s.won && !s.book;
  const m = t ? t : s.book ? bookLine(s) : { ...headline(s), tone: won && (s.shown || !s.cross) ? "good" : "" };
  const bar = { good: "#e4f6e4", warn: "#fff0dc" }[m.tone] ?? "#fffaf0", edge = { good: GREEN, warn: "#c76a16" }[m.tone] ?? "#a65a3c";
  ctx.save(); ctx.shadowColor = "rgba(70,40,20,.28)"; ctx.shadowBlur = 10; ctx.shadowOffsetY = 2;
  ctx.fillStyle = bar; ctx.fillRect(0, 0, w, g.head); ctx.restore();
  ctx.fillStyle = edge; ctx.fillRect(0, g.head - (small ? 2 : 3), w, small ? 2 : 3);
  const lost = s.mission === "green" && s.shown && !s.won && s.cross?.gen === "F1";
  const mood = m.tone === "good" || s._party || s.won ? "happy" : lost || m.tone === "warn" ? "wow" : "calm";
  const size = small ? 42 : 78;
  drawCustomer(ctx, CUSTOMER[s.mission], mood, small ? 1 : 8, g.head - size - (small ? 2 : 3), size);
  const x = small ? 46 : 94, W = g.textW, ink = m.tone === "good" ? "#17613a" : m.tone === "warn" ? "#93480a" : INK;
  // title and explanation shrink together until they fit the card
  for (let f = small ? 12.5 : 19; ; f -= 0.5) {
    const f2 = Math.max(small ? 9 : 12, f * (small ? 0.9 : 0.77)), a = wrap(ctx, m.title, W, f, 800), b = m.sub ? wrap(ctx, m.sub, W, f2, 500) : [];
    const need = a.length * f * 1.2 + b.length * f2 * 1.25;
    if (need > g.head - (small ? 5 : 14) && f > 8.5) continue;
    let y = (g.head - (small ? 2 : 3) - need) / 2;
    for (const q of a) { txt(ctx, q, x, y + f * 0.62, { size: f, weight: 800, color: ink }); y += f * 1.2; }
    for (const q of b) { txt(ctx, q, x, y + f2 * 0.65, { size: f2, weight: 500, color: "#5b4636" }); y += f2 * 1.25; }
    break;
  }
  for (const id of TASKS) {
    const b = g.b["task-" + id], on = s.mission === id, done = s.done.includes(id), next = s.won && !done && !TASKS.slice(0, TASKS.indexOf(id)).some(q => !s.done.includes(q));
    const pulse = next ? 1 + 0.08 * Math.sin(s._clock * 5) : s._hover === "task-" + id ? 1.08 : 1, r = (b.w / 2) * pulse, cx = b.x + b.w / 2, cy = b.y + b.h / 2;
    ctx.fillStyle = on ? "#a65a3c" : done ? "#dff1dc" : "#fff"; ctx.strokeStyle = on ? "#7a3d26" : done ? GREEN : next ? "#e08a1e" : "#cbb595"; ctx.lineWidth = on || next ? 2.4 : 1.6;
    ctx.beginPath(); ctx.arc(cx, cy, r, 0, TAU); ctx.fill(); ctx.stroke();
    if (TASK_ICON[id] === "?") txt(ctx, "?", cx, cy + 0.5, { size: r * 1.25, weight: 800, align: "center", color: on ? "#ffe27a" : "#b98608" });
    else if (id === "combo") { drawToken(ctx, "dr", "two", cx - r * 0.24, cy - r * 0.24, r * 0.4); drawToken(ctx, "rd", "two", cx + r * 0.2, cy + r * 0.2, r * 0.46); }
    else drawToken(ctx, TASK_ICON[id], MISSIONS[id].kind, cx, cy, r * 0.56);
    if (done) { ctx.fillStyle = GREEN; oval(ctx, cx + r * 0.74, cy - r * 0.7, r * 0.42, r * 0.42); line(ctx, "#fff", r * 0.13, [cx + r * 0.55, cy - r * 0.7], [cx + r * 0.7, cy - r * 0.54], [cx + r * 0.94, cy - r * 0.86]); }
  }
  if (!small) txt(ctx, s.mission === "free" ? "Vườn tự do" : `Việc ${TASKS.indexOf(s.mission) + 1} trong 4`, w - 16 - (4 * 42 - 8) / 2, 64, { size: 12.5, weight: 700, align: "center", color: "#a65a3c" });
}

function drawSign(ctx, s, g, b) {
  const p = plantAt(s, b.bed), { small } = g, r = b.sign, hot = s._hover === "sign" + b.bed;
  if (!p) return;
  ctx.fillStyle = "#6f4a2c"; ctx.fillRect(b.x - (small ? 2 : 4), r.y + r.h - 2, small ? 4 : 8, small ? 5 : 10);
  ctx.save(); ctx.shadowColor = "rgba(40,20,5,.4)"; ctx.shadowBlur = small ? 3 : 7; ctx.shadowOffsetY = 2;
  ctx.fillStyle = shade(ctx, r.y, r.y + r.h, hot ? "#ffeac0" : "#f3d9a4", "#d9b272"); rr(ctx, r.x, r.y, r.w, r.h, small ? 5 : 8); ctx.fill(); ctx.restore();
  ctx.strokeStyle = "#9a6d3a"; ctx.lineWidth = 1.2; rr(ctx, r.x, r.y, r.w, r.h, small ? 5 : 8); ctx.stroke();
  const key = lookAt(s, b.bed), q = p.from === "?", ir = small ? 7 : 13, ix = r.x + ir + (small ? 4 : 9), cy = r.y + r.h / 2;
  drawToken(ctx, key, s.kind, ix, cy, ir);
  const x = ix + ir + (small ? 3 : 8), W = r.x + r.w - x - (small ? 3 : 8);
  const line2 = { P: "thuần chủng", F1: "đời F1", F2: "đời F2", con: "đời con" }[p.from];
  if (q) {
    const v = p.verdict, tag = v === "Aa" ? "chắc chắn Aa" : v === "AA" ? "rất có thể AA" : "AA hay Aa?", color = v === "Aa" ? "#a2341f" : v ? GREEN : "#6a3fb0", n = p.kids;
    if (small) return fit(ctx, tag, x, cy + 0.5, W, { size: 10.5, weight: 800, color });
    fit(ctx, `Cây ${b.bed}: ${tag}`, x, r.y + 13, W, { size: 14, weight: 800, color });
    return fit(ctx, n ? `${fmt(n, 0)} hạt con: ${fmt(p.hit, 0)} xanh` : "chạm vào để trả lời", x, r.y + 29, W, { size: 12, color: "#5b4326" });
  }
  if (small) return fit(ctx, `${b.bed}. ${line2}`, x, cy + 0.5, W, { size: 10.5, weight: 700 });
  fit(ctx, s.kind === "flower" ? `Cây ${b.bed}: hoa ${phenotypeName(key, s.kind)}` : `Cây ${b.bed}: từ hạt ${phenotypeName(key, s.kind)}`, x, r.y + 13, W, { size: 13.5, weight: 700 });
  fit(ctx, line2, x, r.y + 29, W, { size: 12, color: "#5b4326" });
}

function dashArrow(ctx, x1, y1, cx, cy, x2, y2, color, width, shift) {
  ctx.save(); ctx.lineCap = "round"; ctx.setLineDash([width * 2.6, width * 2.4]); ctx.lineDashOffset = -shift * 26;
  for (const [c, q] of [["rgba(255,255,255,.9)", width + 3], [color, width]]) { ctx.strokeStyle = c; ctx.lineWidth = q; ctx.beginPath(); ctx.moveTo(x1, y1); ctx.quadraticCurveTo(cx, cy, x2, y2); ctx.stroke(); }
  ctx.setLineDash([]); const a = Math.atan2(y2 - cy, x2 - cx), h = width * 3.6;
  ctx.fillStyle = color; ctx.strokeStyle = "#fff"; ctx.lineWidth = 1.4; ctx.beginPath(); ctx.moveTo(x2 + Math.cos(a) * h * 0.5, y2 + Math.sin(a) * h * 0.5); ctx.lineTo(x2 - h * Math.cos(a - 0.5), y2 - h * Math.sin(a - 0.5)); ctx.lineTo(x2 - h * Math.cos(a + 0.5), y2 - h * Math.sin(a + 0.5)); ctx.closePath(); ctx.stroke(); ctx.fill();
  ctx.restore();
}
function sexTag(ctx, x, y, sign, color, r) {
  ctx.fillStyle = color; ctx.strokeStyle = "#fff"; ctx.lineWidth = r * 0.16; ctx.beginPath(); ctx.arc(x, y, r, 0, TAU); ctx.fill(); ctx.stroke();
  txt(ctx, sign, x, y + r * 0.06, { size: r * 1.4, weight: 700, color: "#fff", align: "center" });
}

function drawBeds(ctx, s, g) {
  const { small } = g, c = s.cross, u = g.H / 300, grab = s._grab;
  const carrying = grab?.type === "pea" && grab.moved, tool = grab?.moved && (grab.type === "brush" || grab.type === "bag") ? grab : s._arm;
  for (const b of g.beds) {
    const p = plantAt(s, b.bed), over = grab?.moved && inside({ ...b.area, h: b.area.h + 40 }, grab);
    if (carrying && !isLocked(s)) { ctx.strokeStyle = over ? "#fff" : "rgba(255,240,170,.9)"; ctx.lineWidth = over ? 4 : 2.4; ctx.setLineDash([8, 6]); ctx.lineDashOffset = -s._clock * 20; ctx.beginPath(); ctx.ellipse(b.x, g.soil + 2 * u, g.w / 6 - (small ? 8 : 22), 18 * u, 0, 0, TAU); ctx.stroke(); ctx.setLineDash([]); }
    if (!p) {
      ctx.fillStyle = "#3a2415"; oval(ctx, b.x, g.soil + 2 * u, 20 * u, 6 * u);
      txt(ctx, "luống trống", b.x, b.sign.y + b.sign.h / 2, { size: small ? 10.5 : 14, weight: 700, color: "#fff", halo: "rgba(60,36,18,.85)", align: "center" });
      continue;
    }
    const grow = (s._sown?.[b.bed] ?? 1);
    drawPlant(ctx, g, s, b, grow);
    const f = b.flower, mother = c?.mother === b.bed, father = c?.father === b.bed, poll = s._poll, done = mother ? (poll ? poll.t : 1) : 0;
    const pulse = tool && !(tool.father === b.bed) ? 1 + 0.07 * Math.sin(s._clock * 7) : 1;
    const bagged = mother && done > 0.35 && !(tool && over);
    if (tool && grow >= 1) { const g2 = ctx.createRadialGradient(f.x, f.y, f.r * 0.5, f.x, f.y, f.r * 2.1); const col = tool.father === b.bed ? "42,95,196" : "255,214,80"; g2.addColorStop(0, `rgba(${col},.75)`); g2.addColorStop(1, `rgba(${col},0)`); ctx.fillStyle = g2; oval(ctx, f.x, f.y, f.r * 2.1, f.r * 2.1); }
    const bloom = easeOut(span(grow, 0.6, 1));
    if (!bagged || done < 0.5) drawBloom(ctx, g, s, b, f.r * pulse * bloom * (s._hover === "plant" + b.bed ? 1.08 : 1));
    if (bagged) drawBag(ctx, f.x, f.y - f.r * (1 - backOut(span(done, 0.35, 0.55))) * 1.4, f.r * 1.08);
    // pods swell on the mother: her seeds are already the next generation
    if (mother && canHarvest(s) && s.kind !== "flower") {
      const e = backOut(span(done, 0.5, 0.9));
      if (e > 0) for (const [dx, dy, a] of [[-34, 62, 1.25], [30, 76, 1.75], [2, 112, 1.5]]) drawPod(ctx, f.x + dx * u * 1.05, f.y + dy * u, 58 * u * e, 16 * u * e, "closed", 1, 1, a + Math.sin(s._clock + dx) * 0.04);
    }
    const tr = small ? 8.5 : 14;
    if (c?.self && mother) { sexTag(ctx, f.x + f.r * 1.15, f.y - f.r * 0.8, "♀", FEMALE, tr); sexTag(ctx, f.x + f.r * 1.15 + tr * 1.7, f.y - f.r * 0.8, "♂", MALE, tr); }
    else if (mother) sexTag(ctx, f.x + f.r * 1.1, f.y - f.r * 0.9, "♀", FEMALE, tr);
    else if (father) sexTag(ctx, f.x + f.r * 1.1, f.y - f.r * 0.9, "♂", MALE, tr);
    if (s._poll && s._poll.mother === b.bed && s._poll.father !== b.bed) { // tweezers, then the brush dabs
      const t = s._poll.t;
      if (t < 0.5) drawBrush(ctx, f.x + 3 + Math.sin(t * 50) * 4 * u, f.y + 4 + Math.cos(t * 37) * 3 * u, small ? 60 : 118, true);
      for (let i = 0; i < 10; i++) { const q = span(t, 0.05 + i * 0.03, 0.4 + i * 0.03); if (q > 0 && q < 1) { ctx.fillStyle = `rgba(255,205,60,${1 - q})`; oval(ctx, f.x + (rnd(i, 1) - 0.5) * f.r * 2.4, f.y + (rnd(i, 2) - 0.3) * f.r + q * 26 * u, 3 * u + 1, 3 * u + 1); } }
    }
  }
  for (const b of g.beds) drawSign(ctx, s, g, b);

  // hints: what to try next, only while nothing is happening
  if (grab?.moved || s._arm || busy(s) || s.book || s._pop) return;
  const B = i => g.beds[i - 1].flower, sh = s._clock, wd = small ? 2 : 3.4;
  const fresh = s.plants.findIndex(p => p?.from === "F1") + 1;
  if (!c && ["green", "combo"].includes(s.mission) && !fresh) {
    const a = B(1), z = B(2), r = a.r * 1.25, my = a.y - (small ? 18 : 30), t = (sh * 0.28) % 1, q = easeIO(span(t, 0.1, 0.75));
    dashArrow(ctx, a.x + r * 0.8, a.y - r * 0.4, (a.x + z.x) / 2, my, z.x - r * 0.9, z.y - r * 0.35, "#e08a1e", wd, sh);
    const x = (1 - q) ** 2 * a.x + 2 * q * (1 - q) * ((a.x + z.x) / 2) + q * q * z.x, y = (1 - q) ** 2 * a.y + 2 * q * (1 - q) * my + q * q * z.y;
    drawBrush(ctx, x, y, small ? 52 : 112, true, 1.15);
  } else if (!s.won && ["green", "combo"].includes(s.mission) && c?.gen !== "F2") {
    if (fresh && c?.mother !== fresh) { const f = B(fresh), hop = Math.abs(Math.sin(sh * 2.6)) * f.r * 0.7; ctx.save(); ctx.globalAlpha = 0.8; drawBag(ctx, f.x, f.y - f.r * 0.15 - hop, f.r * 0.95); ctx.restore(); }
    else if (c?.gen === "F1" && s.shown && !fresh) {
      const b = g.beds[(s.plants.findIndex(p => !p) + 1 || 3) - 1], y0 = g.tray.y + 4;
      dashArrow(ctx, g.w / 2 + (b.x - g.w / 2) * 0.3, y0, b.x - g.w * 0.08, g.soil - 90 * u, b.x, g.soil - 22 * u, "#ffd23e", wd, sh);
    }
  }
}

/** A panel sunk into the bench. */
function drawTray(ctx, s, g) {
  const { tray: T, rail: R, small } = g, kind = s.kind, K = KINDS[kind], c = s.cross, flower = kind === "flower";
  ctx.fillStyle = shade(ctx, T.y, T.y + T.h, "#4b2e1c", "#6d4830"); rr(ctx, T.x - 4, T.y - 2, T.w + 8, T.h + 4, small ? 6 : 10); ctx.fill();
  // cream wood for peas; a dark mossy bed for flowers, so white ones stand out
  ctx.fillStyle = flower ? shade(ctx, T.y, T.y + T.h, "#42602f", "#5f8243") : shade(ctx, T.y, T.y + T.h, "#efe0c0", "#f8eed6"); rr(ctx, T.x, T.y, T.w, T.h, small ? 4 : 7); ctx.fill();
  ctx.fillStyle = shade(ctx, T.y, T.y + (small ? 5 : 9), "rgba(80,50,20,.35)", "rgba(80,50,20,0)"); ctx.fillRect(T.x + 1, T.y, T.w - 2, small ? 5 : 9);
  const mid = { x: T.x + T.w / 2, y: T.y + T.h / 2 };
  if (!c) {
    // the question as a picture: yellow × green gives a pod with what inside?
    const pw = Math.min(T.w * 0.42, T.h * 2.4), ph = pw / 4.3, ask = ["green", "combo"].includes(s.mission) && plantAt(s, 1) && plantAt(s, 2);
    const r = T.h * 0.23, y = mid.y - T.h * 0.12, x = ask ? mid.x + r * 3.9 : mid.x;
    if (ask) {
      const x0 = x - pw / 2 - r * 7.2, big = { size: r * 1.3, weight: 800, align: "center", color: "#7a3d26" };
      drawToken(ctx, lookAt(s, 1), kind, x0, y, r); txt(ctx, "×", x0 + r * 1.85, y, big); drawToken(ctx, lookAt(s, 2), kind, x0 + r * 3.7, y, r); txt(ctx, "→", x0 + r * 5.8, y, big);
    }
    ctx.save(); ctx.globalAlpha = ask ? 0.9 : 0.5; flower ? drawBox(ctx, x, y, pw, pw / 4, 8) : drawPod(ctx, x, y, pw, ph, "closed"); ctx.restore();
    txt(ctx, "?", x, y, { size: ph * 0.95, weight: 800, align: "center", color: "#fff", halo: "rgba(60,40,20,.7)" });
    fit(ctx, flower ? "Khay ươm: hạt của phép lai sẽ nằm ở đây" : "Khay: quả của phép lai sẽ nằm ở đây", mid.x, T.y + T.h - (small ? 9 : 17), T.w - 20, { size: small ? 10.5 : 14, weight: 600, align: "center", color: flower ? "#f3f7df" : "#7a5b3e" });
    rr(ctx, R.x, R.y, R.w, R.h, 7); ctx.fillStyle = "rgba(255,244,220,.14)"; ctx.fill();
    fit(ctx, "Thụ phấn trước, rồi em đoán số hạt ở đây", mid.x, R.y + R.h / 2, R.w - 20, { size: small ? 11 : 14, weight: 600, align: "center", color: "#f6dfb8" });
    return;
  }

  // the rail: a guess before, the count after
  const n = s.batch, o = s._open, colors = kind === "color" ? ["#f3ca35", "#72ab3c"] : kind === "two" ? ["#72ab3c", "#d9b98c"] : ["#f48bb0", "#e2c9b4"];
  if (!s.shown) {
    const gu = s.guess < 0 ? 0.5 : s.guess / n, x = R.x + gu * R.w, mark = s.guess < 0 ? "?" : null;
    ctx.save(); rr(ctx, R.x, R.y, R.w, R.h, 7); ctx.clip(); ctx.fillStyle = colors[0]; ctx.fillRect(R.x, R.y, x - R.x, R.h); ctx.fillStyle = colors[1]; ctx.fillRect(x, R.y, R.x + R.w - x, R.h);
    ctx.fillStyle = "rgba(255,255,255,.22)"; ctx.fillRect(R.x, R.y, R.w, R.h * 0.4); ctx.restore();
    ctx.strokeStyle = "#4b2e1c"; ctx.lineWidth = 1.4; rr(ctx, R.x, R.y, R.w, R.h, 7); ctx.stroke();
    const right = { color: "hạt xanh", two: "loại khác", flower: "đỏ hoặc trắng" }[kind], size = small ? 11.5 : 15, st = { size, weight: 700, halo: "rgba(255,252,240,.85)" };
    const room = R.w / 2 - (small ? 34 : 52);
    fit(ctx, `${mark ?? fmt(s.guess, 0)} ${leftName(kind)}`, R.x + 9, R.y + R.h / 2, room, st); fit(ctx, `${mark ?? fmt(n - s.guess, 0)} ${right}`, R.x + R.w - 9, R.y + R.h / 2, room, { ...st, align: "right" });
    if (!o) {
      const px = clamp(x, R.x + 9, R.x + R.w - 9), hold = s._grab?.type === "peg", kw = (small ? 22 : 30) * (hold ? 1.15 : 1 + (s.guess < 0 ? 0.08 * Math.sin(s._clock * 5) : 0)), kh = R.h + (small ? 9 : 14);
      ctx.save(); ctx.shadowColor = "rgba(30,15,0,.5)"; ctx.shadowBlur = hold ? 10 : 5; ctx.shadowOffsetY = 2; ctx.fillStyle = shade(ctx, R.y - 5, R.y + kh, "#c98a55", "#8d5532"); rr(ctx, px - kw / 2, R.y + R.h / 2 - kh / 2, kw, kh, 6); ctx.fill(); ctx.restore();
      ctx.strokeStyle = "#5a3019"; ctx.lineWidth = 1.2; rr(ctx, px - kw / 2, R.y + R.h / 2 - kh / 2, kw, kh, 6); ctx.stroke();
      ctx.fillStyle = "#fff3dc"; for (const d of [-1, 1]) { const q = kw * 0.2; ctx.beginPath(); ctx.moveTo(px + d * (q * 1.75), R.y + R.h / 2); ctx.lineTo(px + d * q * 0.6, R.y + R.h / 2 - q * 0.95); ctx.lineTo(px + d * q * 0.6, R.y + R.h / 2 + q * 0.95); ctx.fill(); }
    }
  } else {
    const got = countLast(s), total = c.harvests.at(-1), slot = R.w / K.order.length;
    K.order.forEach((key, i) => {
      const x = R.x + i * slot, ir = small ? 7 : 12, want = i === 0 && kind !== "color";
      ctx.fillStyle = want ? "#fff3c4" : "rgba(255,248,232,.93)"; rr(ctx, x + 1, R.y, slot - 2, R.h, 6); ctx.fill(); if (want) { ctx.strokeStyle = "#e08a1e"; ctx.lineWidth = 1.6; ctx.stroke(); }
      drawToken(ctx, key, kind, x + ir + 5, R.y + R.h / 2, ir);
      const tx = x + ir * 2 + (small ? 8 : 13), W = slot - ir * 2 - (small ? 11 : 20);
      if (small && K.order.length > 3) { txt(ctx, fmt(got[key], 0), tx, R.y + R.h * 0.31, { size: 11.5, weight: 800 }); fit(ctx, phenotypeName(key, kind), tx, R.y + R.h * 0.77, W, { size: 9, color: "#5b4636" }); }
      else fit(ctx, `${fmt(got[key], 0)} ${phenotypeName(key, kind)} (${shareText(got[key], total)})`, tx, R.y + R.h / 2 + 0.5, W, { size: small ? 11.5 : 15.5, weight: 700 });
    });
  }

  // pods, opening pods, or sorted seeds
  if (s.shown) {
    const keys = lastKeys(s), rank = s._rank.rank, lay = sortedLayout(keys.length, T), held = s._grab?.type === "pea" && s._grab.moved ? s._grab.index : -1;
    keys.forEach((key, i) => { if (i === held) return; const p = lay.at(rank[i]); drawToken(ctx, key, kind, p.x, p.y, lay.r * (s._hoverPea === i && !s._grab ? 1.25 : 1)); });
    const total = keys.length, th = theory(s);
    const off = Math.abs(s.guess - countLast(s)[K.left]), said = off ? `em đoán ${fmt(s.guess, 0)}, lệch ${fmt(off, 0)}` : `em đoán đúng ${fmt(s.guess, 0)}`;
    for (const flag of [false, true]) { // both lines first, so that no line crosses a flag
      if (s.guess >= 0) tag(ctx, g, s.guess / total, said, off ? "#7a3d26" : GREEN, true, false, flag);
      if (th !== null) tag(ctx, g, th, `sơ đồ: ${fmt(th * 100, 2)} %`, GREEN, false, true, flag);
    }
    return;
  }
  const lay = podLayout(n, T, flower), pr = lay.r;
  if (o) {
    const N = o.crop.length, sorted = sortedLayout(N, T);
    const open = i => easeOut(span(o.t, 0.02 + (0.16 * i) / lay.count, 0.24 + (0.16 * i) / lay.count));
    const go = i => easeIO(span(o.t, 0.62 + (0.12 * o.rank[i]) / N, 0.86 + (0.12 * o.rank[i]) / N));
    const gone = 1 - span(o.t, 0.62, 0.8);
    for (let i = 0; i < lay.count; i++) { const p = lay.at(i), e = open(i); flower ? drawBox(ctx, p.x, p.y, lay.pw, lay.ph, lay.per, gone) : (drawPod(ctx, p.x, p.y, lay.pw, lay.ph, e > 0 ? "back" : "closed", gone)); }
    for (let i = 0; i < N; i++) {
      const pod = Math.floor(i / lay.per), e = N === 4 ? easeOut(span(o.t, 0.14 + i * 0.09, 0.24 + i * 0.09)) : open(pod), q = go(i);
      if (e <= 0) continue;
      const a = lay.pea(i), z = sorted.at(o.rank[i]), arc = Math.sin(q * Math.PI) * T.h * 0.18;
      drawToken(ctx, o.crop[i], kind, a.x + (z.x - a.x) * q, a.y + (z.y - a.y) * q - arc, (pr * (flower ? 1.35 * backOut(e) : N === 4 ? backOut(e) : 1)) * (1 - q) + sorted.r * q);
    }
    if (!flower) for (let i = 0; i < lay.count; i++) { const p = lay.at(i), e = open(i); if (e > 0) drawPod(ctx, p.x, p.y + lay.ph * 0.5 * e, lay.pw, lay.ph, "front", gone * (1 - 0.25 * e), 1 - 0.62 * e); }
    return;
  }
  if (s._poll) return;
  const from = c.mother ? g.beds[c.mother - 1].flower : mid;
  for (let i = 0; i < lay.count; i++) {
    const p = lay.at(i), t = s._podIn ? span(s._podIn.t, (0.4 * i) / lay.count, 0.6 + (0.4 * i) / lay.count) : 1, e = easeIO(t), hop = s._hover === "pods" ? Math.sin(s._clock * 9 + i) * 1.2 : 0;
    const x = from.x + (p.x - from.x) * e, y = from.y + 70 * g.H / 300 + (p.y - from.y - 70 * g.H / 300) * e - Math.sin(e * Math.PI) * 30 + hop, k = 0.45 + 0.55 * e;
    if (t > 0) flower ? drawBox(ctx, x, y, lay.pw * k, lay.ph * k, lay.per) : drawPod(ctx, x, y, lay.pw * k, lay.ph * k, "closed", 1, 1, (1 - e) * 1.4);
  }
  if (!s._podIn || s._podIn.t >= 1) {
    const text = canHarvest(s) ? (flower ? "Chạm để hoa nở" : lay.count > 1 ? `${lay.count} quả, chạm để mở` : "Chạm để mở quả") : c.mother ? "Đã hái hết quả, hãy thụ phấn lại" : "Cây mẹ đã nhổ, hãy thụ phấn lại";
    const size = small ? 10.5 : 13.5; ctx.font = `700 ${size}px ${FONT}`; const tw = ctx.measureText(text).width + 18, th = size + 9, ty = small ? T.y + T.h / 2 - th / 2 : T.y + T.h - th - 5;
    ctx.fillStyle = "rgba(60,36,18,.82)"; rr(ctx, mid.x - tw / 2, ty, tw, th, th / 2); ctx.fill(); txt(ctx, text, mid.x, ty + th / 2 + 0.5, { size, weight: 700, color: "#fff3d6", align: "center" });
  }
}
/** A line across the sorted seeds at a share of the tray, with a flag at its top or bottom. */
function tag(ctx, g, share, text, color, top, dashed, flag) {
  const { tray: T, small } = g, x = T.x + share * T.w, size = small ? 9.5 : 12.5;
  ctx.font = `700 ${size}px ${FONT}`;
  const w = ctx.measureText(text).width + 10, h = size + 6, bx = clamp(x - w / 2, T.x + 1, T.x + T.w - w - 1), y = top ? T.y - (small ? 3 : 4) : T.y + T.h - h + (small ? 3 : 4);
  if (!flag) { ctx.setLineDash(dashed ? [5, 4] : []); line(ctx, "#fff", 4, [x, T.y], [x, T.y + T.h]); line(ctx, color, 2, [x, T.y], [x, T.y + T.h]); ctx.setLineDash([]); return; }
  ctx.fillStyle = color; rr(ctx, bx, y, w, h, 4); ctx.fill(); txt(ctx, text, bx + w / 2, y + h / 2 + 0.5, { size, weight: 700, color: "#fff", align: "center" });
}
function lastKeys(s) {
  const id = `${s.cross.seed}|${s.cross.gm}|${s.cross.gf}|${totalOf(s)}|${s.cross.harvests.at(-1)}|${s.kind}`;
  if (s._rank?.id !== id) { const keys = lastCrop(s).map(q => look(q, s.kind)); s._rank = { id, keys, rank: rankOf(keys, s.kind) }; }
  return s._rank.keys;
}

const openLabel = s => {
  const flower = s.kind === "flower";
  if (!s.cross) return flower ? "Cho hoa nở" : "Mở quả";
  if (!canHarvest(s)) return "Hết quả, thụ phấn lại";
  if (s._open) return flower ? "Đang nở…" : "Đang mở…";
  return s.shown ? `${flower ? "Trồng" : "Hái"} thêm ${s.batch} hạt` : flower ? `Cho ${s.batch} cây nở hoa` : `Mở quả: ${s.batch} hạt`;
};
function drawButtons(ctx, s, g) {
  const { b, small } = g, f = small ? 12 : 15;
  const plate = (r, a, z, edge, press) => { ctx.save(); ctx.shadowColor = "rgba(20,10,0,.45)"; ctx.shadowBlur = small ? 3 : 6; ctx.shadowOffsetY = press ? 0 : 2; ctx.fillStyle = shade(ctx, r.y, r.y + r.h, a, z); rr(ctx, r.x, r.y, r.w, r.h, small ? 8 : 12); ctx.fill(); ctx.restore(); ctx.strokeStyle = edge; ctx.lineWidth = 1.3; rr(ctx, r.x, r.y, r.w, r.h, small ? 8 : 12); ctx.stroke(); };
  for (const n of SIZES) {
    const r = b["n" + n], on = s.batch === n;
    plate(r, on ? "#ffd873" : "#fff8e6", on ? "#eeb233" : "#eedfbd", on ? "#a86d0b" : "#b79a68", s._press === "n" + n);
    if (small) txt(ctx, String(n), r.x + r.w / 2, r.y + r.h / 2, { size: 14, weight: 800, align: "center" });
    else { txt(ctx, String(n), r.x + r.w / 2, r.y + r.h * 0.37, { size: 18, weight: 800, align: "center" }); txt(ctx, "hạt", r.x + r.w / 2, r.y + r.h * 0.75, { size: 12, align: "center", color: "#6b4c33" }); }
  }
  const can = canHarvest(s) && !busy(s), glow = can && !s.shown && s.guess >= 0 ? 0.5 + 0.5 * Math.sin(s._clock * 5) : 0;
  if (glow) { ctx.save(); ctx.shadowColor = `rgba(255,220,110,${glow})`; ctx.shadowBlur = 18; ctx.fillStyle = "#d8572f"; rr(ctx, b.open.x, b.open.y, b.open.w, b.open.h, 12); ctx.fill(); ctx.restore(); }
  ctx.save(); if (!can) ctx.globalAlpha = 0.6; plate(b.open, "#e8764a", "#bf4524", "#7f2c14", s._press === "open"); fit(ctx, openLabel(s), b.open.x + b.open.w / 2, b.open.y + b.open.h / 2, b.open.w - 14, { size: small ? 13.5 : 17, weight: 800, color: "#fff", align: "center" }); ctx.restore();
  for (const [id, name, sub] of [["brush", "Cọ phấn", "lai hai cây"], ["bag", "Túi giấy", "tự thụ phấn"], ["book", "Sổ lai", "tìm lời giải"]]) {
    const r = b[id], out = s._grab?.type === id && s._grab.moved, armed = s._arm?.type === id, ready = id !== "book" || bookReady(s), hot = s._hover === id;
    plate(r, armed ? "#ffe7a1" : hot ? "#ffffff" : "#fff8e6", armed ? "#f0c75a" : "#eedfbd", armed ? "#a86d0b" : "#b79a68", s._press === id);
    ctx.save(); if (!ready) ctx.globalAlpha = 0.5; if (out) ctx.globalAlpha = 0.25;
    const tight = !small && r.w < 116, ix = r.x + (small ? 19 : tight ? 21 : 29), iy = r.y + r.h / 2, q = r.h * (tight ? 0.76 : 1);
    if (id === "brush") drawBrush(ctx, ix - q * 0.24, iy + q * 0.32, q * 0.86, false, 0.75);
    else if (id === "bag") drawBag(ctx, ix, iy, q * 0.36);
    else { ctx.fillStyle = "#8a4b32"; rr(ctx, ix - q * 0.32, iy - q * 0.32, q * 0.62, q * 0.64, 3); ctx.fill(); ctx.fillStyle = PAPER; ctx.fillRect(ix - q * 0.2, iy - q * 0.25, q * 0.43, q * 0.5); line(ctx, "#8a4b32", 1.3, [ix + q * 0.015, iy - q * 0.2], [ix + q * 0.015, iy + q * 0.2]); line(ctx, "#8a4b32", 1.3, [ix - q * 0.17, iy], [ix + q * 0.2, iy]); }
    const x = ix + (small || tight ? 17 : 27), W = r.x + r.w - x - 4;
    if (small || tight) fit(ctx, name, x, iy + 0.5, W, { size: f, weight: 700 });
    else { fit(ctx, name, x, r.y + r.h * 0.36, W, { size: f, weight: 700 }); fit(ctx, sub, x, r.y + r.h * 0.72, W, { size: 12, color: "#6b4c33" }); }
    ctx.restore();
    if (id === "book" && ready && !s.cross.explained && s.shown && !s.book) { ctx.fillStyle = "#e0452c"; const z = (small ? 5 : 7) * (1 + 0.15 * Math.sin(s._clock * 5)); oval(ctx, r.x + r.w - 5, r.y + 5, z, z); }
  }
}

/** The little menu that hangs over a plant's sign. */
function popGeo(g, s) {
  const b = g.beds[s._pop.bed - 1], { small } = g, plantIn = plantAt(s, b.bed);
  const quiz = plantIn?.from === "?";
  const items = quiz ? [{ id: "Aa", text: "Chắc chắn là Aa" }, { id: "AA", text: "Rất có thể là AA" }]
    : [...Object.keys(PACKETS[s.kind]).map(id => ({ id, text: packetLabel(s.kind, id), key: look(PACKETS[s.kind][id][0], s.kind) })), { id: "", text: "để trống" }];
  const cols = items.length > 4 ? 2 : 1, iw = small ? (cols > 1 ? 112 : 148) : cols > 1 ? 150 : 210, ih = small ? 33 : 40, gap = 5, th = small ? 30 : 44;
  const rows = Math.ceil(items.length / cols), w = cols * iw + (cols + 1) * gap + 4, h = th + rows * (ih + gap) + gap;
  const x = clamp(b.x - w / 2, 4, g.w - w - 4), y = Math.max(g.head + 3, b.sign.y - h - 8);
  items.forEach((q, i) => Object.assign(q, { x: x + gap + 2 + (i % cols) * (iw + gap), y: y + th + Math.floor(i / cols) * (ih + gap), w: iw, h: ih }));
  return { x, y, w, h, items, quiz, bed: b.bed, px: b.x, py: b.sign.y };
}
function drawPop(ctx, s, g) {
  const P = popGeo(g, s), { small } = g, p = plantAt(s, P.bed);
  ctx.save(); ctx.shadowColor = "rgba(30,15,5,.45)"; ctx.shadowBlur = 16; ctx.shadowOffsetY = 4; ctx.fillStyle = "#fffaf0"; rr(ctx, P.x, P.y, P.w, P.h, 10); ctx.fill();
  ctx.beginPath(); ctx.moveTo(P.px - 8, P.y + P.h - 1); ctx.lineTo(P.px + 8, P.y + P.h - 1); ctx.lineTo(P.px, P.y + P.h + 8); ctx.fill(); ctx.restore();
  const n = P.quiz ? p.kids : 0;
  fit(ctx, P.quiz ? `Cây ${P.bed} là gì?` : `Gieo gì vào luống ${P.bed}?`, P.x + P.w / 2, P.y + (small ? 10 : 15), P.w - 12, { size: small ? 12 : 15, weight: 800, align: "center" });
  fit(ctx, P.quiz ? (n ? `đã xem ${fmt(n, 0)} hạt con: ${fmt(p.hit, 0)} xanh` : "chưa xem hạt con nào") : "giống thuần chủng, hoặc F1", P.x + P.w / 2, P.y + (small ? 22 : 33), P.w - 12, { size: small ? 10 : 12, align: "center", color: "#6b4c33" });
  for (const q of P.items) {
    ctx.fillStyle = s._hover === "pop" + q.id ? "#ffe9ae" : "#f6ead0"; ctx.strokeStyle = "#b79a68"; ctx.lineWidth = 1.2; rr(ctx, q.x, q.y, q.w, q.h, 8); ctx.fill(); ctx.stroke();
    const r = small ? 7 : 10; if (q.key) drawToken(ctx, q.key, s.kind, q.x + r + 7, q.y + q.h / 2, r);
    fit(ctx, q.text, q.key ? q.x + r * 2 + 12 : q.x + q.w / 2, q.y + q.h / 2 + 0.5, q.key ? q.w - r * 2 - 16 : q.w - 10, { size: small ? 11.5 : 14, weight: 700, align: q.key ? "left" : "center", color: P.quiz ? (q.id === "Aa" ? "#a2341f" : GREEN) : INK });
  }
}

// ---------- pointer ----------
const bedUnder = (g, p) => g.beds.find(b => inside({ ...b.area, h: g.bench - g.head }, p))?.bed ?? 0;
const guessAt = (s, g, p) => ((clamp(p.x, g.rail.x, g.rail.x + g.rail.w) - g.rail.x) / g.rail.w) * s.batch;
function peaUnder(s, g, p) {
  if (!s.shown || !inside(g.tray, p, 4)) return -1;
  const keys = lastKeys(s), lay = sortedLayout(keys.length, g.tray);
  let best = -1, d = Math.max(26, lay.r * 1.5);
  keys.forEach((_, i) => { const q = lay.at(s._rank.rank[i]), e = Math.hypot(q.x - p.x, q.y - p.y); if (e < d) { d = e; best = i; } });
  return best;
}
/** What lies under the pointer, as an id used for hover and press. */
function hit(s, g, p) {
  if (s._pop) { const P = popGeo(g, s), q = P.items.find(i => inside(i, p, 2)); if (q) return "pop" + q.id; if (inside(P, p)) return "popbox"; }
  for (const id of TASKS) if (inside(g.b["task-" + id], p, g.small ? 1 : 4)) return "task-" + id;
  if (s.book) return "";
  for (const id of ["brush", "bag", "book", "open", "n4", "n40", "n400"]) if (inside(g.b[id], p, 2)) return id;
  if (s.cross && !s.shown && !busy(s)) {
    if (inside(g.rail, p, g.small ? 4 : 6) && p.y < g.tray.y + 1) return "peg";
    if (inside(g.tray, p)) return "pods";
  }
  for (const b of g.beds) if (plantAt(s, b.bed) && inside(b.sign, p, 3)) return "sign" + b.bed;
  if (!plantAt(s, bedUnder(g, p)) && inFree(s) && bedUnder(g, p)) return "sign" + bedUnder(g, p);
  if (plantAt(s, bedUnder(g, p))) return "plant" + bedUnder(g, p);
  return "";
}
const real = handler => (p, s, api, view) => handler({ x: p.x / shrink(view), y: p.y / shrink(view) }, s, api, view);
const pointer = {
  down(p, s, api, view) {
    wake(s);
    if (s._grab) return true; // a second finger does not take over a drag
    const g = geo(view), id = hit(s, g, p);
    s._press = null;
    if (s._pop && !id.startsWith("pop")) { s._pop = null; return false; }
    if (id.startsWith("task-") || id.startsWith("pop")) { s._press = id; return true; }
    if (s.book) {
      const L = bookGeo(g, s);
      if (inside(L.close, p, 3) || !inside(L.box, p)) { s._press = "close"; return true; }
      const tab = L.tabs.find(t => inside(t, p, 2)), chip = L.chips.find(q => inside(q, p, 3)), tok = L.tokens.find(q => inside(q, p, 2)), slot = L.slots.find(q => inside(q, p));
      if (tab) { s._press = "tab-" + tab.id; return true; }
      if (chip) { s._press = `chip-${chip.who}-${chip.gene}`; return true; }
      if (tok) { s._grab = { type: "gamete", token: tok.t, sx: p.x, sy: p.y, x: p.x, y: p.y, w: tok.w, h: tok.h, moved: false }; return true; }
      const list = slot && (slot.side === "row" ? s.rows : s.cols);
      if (list?.[slot.index]) { // take a written gamete back out
        s._grab = { type: "gamete", token: list[slot.index], sx: p.x, sy: p.y, x: p.x, y: p.y, w: 46, h: 30, moved: false, out: true };
        list[slot.index] = "";
        return true;
      }
      return false;
    }
    const start = (type, more) => { s._grab = { type, sx: p.x, sy: p.y, x: p.x, y: p.y, moved: false, ...more }; return true; };
    if (id === "peg") { s._toast = null; setGuess(s, guessAt(s, g, p)); return start("peg"); }
    if (busy(s)) return false;
    if (id === "brush") return start("brush", { father: 0 });
    if (id === "bag") return start("bag");
    if (id.startsWith("plant")) return start("brush", { father: s._arm?.type === "brush" ? s._arm.father : 0, bed: Number(id.slice(5)) });
    const pea = peaUnder(s, g, p);
    if (pea >= 0) return start("pea", { index: pea, key: lastKeys(s)[pea] });
    if (id) { s._press = id; return true; }
    return false;
  },
  move(p, s, api, view) {
    const d = s._grab, g = geo(view);
    if (!d) return;
    d.x = p.x; d.y = p.y;
    if (d.type === "peg") return setGuess(s, guessAt(s, g, p));
    if (!d.moved && Math.hypot(p.x - d.sx, p.y - d.sy) > 7) {
      d.moved = true;
      if (d.bed && !d.father) d.father = d.bed; // the drag began on a flower: its pollen is on the brush
      s._arm = null;
    }
    // an empty brush picks up pollen from the first flower it touches
    if (d.type === "brush" && d.moved && !d.father) {
      const b = g.beds.find(q => Math.hypot(q.flower.x - p.x, q.flower.y - p.y) < q.flower.r * 1.7);
      if (b && plantAt(s, b.bed)) d.father = b.bed;
    }
  },
  up(p, s, api, view) {
    const g = geo(view), d = s._grab, press = s._press;
    s._grab = s._press = null;
    if (press) {
      if (press === "close") { if (!inside(bookGeo(g, s).box, p) || inside(bookGeo(g, s).close, p, 8)) openBook(s, api, false); return; }
      if (press.startsWith("tab-")) { s.page = press.slice(4); return; }
      if (press.startsWith("chip-")) { const [, who, gene] = press.split("-"); return guessGene(s, api, who, Number(gene)); }
      if (hit(s, g, p) !== press) return;
      if (press.startsWith("task-")) { pickMission(s, api, press.slice(5)); return api.emit("param", { key: "mission", value: s.mission }, "param"); }
      if (press === "popbox") return;
      if (press.startsWith("pop")) { const { quiz, bed } = popGeo(g, s), id = press.slice(3); return quiz ? answer(s, api, bed, id) : sowPacket(s, api, bed, id); }
      if (press === "open" || press === "pods") return openCrop(s, api);
      if (press === "book") return openBook(s, api, true);
      if (/^n\d/.test(press)) return chooseBatch(s, api, Number(press.slice(1)));
      if (press.startsWith("sign")) {
        const bed = Number(press.slice(4)), q = plantAt(s, bed);
        if (inFree(s) || q?.from === "?") { s._pop = { bed }; return; }
        return say(s, `Cây ${bed}: ${s.kind === "flower" ? "" : "mọc từ "}${traitName(lookAt(s, bed), s.kind)}.`, { P: "Giống thuần chủng: tự thụ phấn bao nhiêu đời, con cháu vẫn giống hệt nó về tính trạng này.", F1: "Đời F1: con của hai cây thuần chủng khác nhau.", F2: "Đời F2: con của các cây F1." }[q.from] ?? "Cây con em đã gieo từ khay.");
      }
      return;
    }
    if (!d) return;
    if (d.type === "peg") return api.emit("param", { key: "guess", value: s.guess }, "param");
    if (d.type === "gamete") {
      if (!d.moved) return d.out ? undefined : writeGamete(s, api, d.token);
      const slot = bookGeo(g, s).slots.find(q => inside(q, p, 8));
      if (slot) writeGamete(s, api, d.token, slot.side, slot.index);
      else if (!d.out) say(s, "Thả giao tử vào một ô có viền đứt nhé.", "Các ô nằm ở mép trên và mép trái của bảng.");
      return;
    }
    if (d.type === "pea") {
      if (d.moved) {
        const bed = bedUnder(g, p);
        if (bed) return plantSeed(s, api, bed, d.index);
        s._back = { ...d, x: p.x, y: p.y, t: 0 };
        return;
      }
      const name = traitName(d.key, s.kind);
      return say(s, name[0].toUpperCase() + name.slice(1) + ".", isLocked(s) ? "" : s.kind === "flower" ? "Kéo cây này lên một luống để trồng và lai tiếp." : "Kéo hạt này lên một luống để gieo và lai tiếp.");
    }
    const bed = bedUnder(g, p), here = plantAt(s, bed);
    if (d.moved) {
      if (d.type === "bag") return here ? doCross(s, api, bed, bed) : say(s, "Trùm túi lên hoa của một cây nhé.", "Trong túi, hoa chỉ nhận phấn của chính nó.");
      if (!d.father) return say(s, "Cọ chưa dính phấn.", "Quét cọ qua một bông hoa trước, rồi chấm sang hoa cây khác.");
      if (!here) return say(s, "Chấm phấn lên hoa của một cây nhé.", `Cọ đang có phấn của cây ${d.father}.`);
      if (bed === d.father) return say(s, "Vẫn là hoa của cây đó.", "Kéo cọ sang hoa cây khác. Muốn cây tự thụ phấn thì trùm túi giấy lên hoa.");
      return doCross(s, api, d.father, bed);
    }
    // the same with taps: tool, then flower (then the other flower)
    if (d.bed && s._arm) {
      const a = s._arm;
      if (a.type === "bag") return doCross(s, api, d.bed, d.bed);
      if (a.father && a.father !== d.bed) return doCross(s, api, a.father, d.bed);
    }
    if (d.type === "bag") { s._arm = s._arm?.type === "bag" ? null : { type: "bag" }; return s._arm && say(s, "Chạm vào cây muốn trùm túi.", "Trong túi, hoa chỉ nhận phấn của chính nó."); }
    s._arm = { type: "brush", father: d.bed ?? 0 };
    say(s, d.bed ? `Cọ đã dính phấn cây ${d.bed} (♂).` : "Chạm vào hoa cho phấn (♂).", d.bed ? "Giờ chạm hoặc kéo cọ sang hoa cây nhận phấn (♀)." : "Rồi chạm vào hoa cây nhận phấn (♀).");
  },
  hover(p, s, api, view) {
    wake(s);
    const g = geo(view);
    s._hover = hit(s, g, p);
    s._hoverPea = !s.book && !s._pop && !busy(s) ? peaUnder(s, g, p) : -1;
    let on = s._hover && s._hover !== "popbox";
    if (s.book) { const L = bookGeo(g, s); on ||= [...L.chips, ...L.tokens, ...L.tabs, L.close].some(q => inside(q, p, 2)); }
    const drag = /^(plant|brush|bag|peg)/.test(s._hover) || s._hoverPea >= 0;
    document.querySelector("canvas").style.cursor = drag ? "grab" : on ? "pointer" : "";
  },
};

const parentsText = s => {
  const c = s.cross;
  if (!c) return "chưa thụ phấn";
  const one = g => (s.kind === "flower" ? "" : "hạt ") + phenotypeName(look(g, s.kind), s.kind);
  return c.self ? `${one(c.gm)}, tự thụ phấn` : `♀ ${one(c.gm)} × ♂ ${one(c.gf)}`;
};

mount({
  slug: "lai-menden",
  version: "1.0.0",
  title: "Phép lai Men-đen",
  hint: "Kéo cọ lấy phấn hoa cây này chấm sang hoa cây kia, đoán số hạt, rồi mở quả. Kéo hạt lên luống để gieo đời sau, trùm túi giấy để cây tự thụ phấn. Sổ lai giúp em tìm allele ẩn bên trong.",
  initialState,
  sanitize,
  transport: false,
  step(s, dt, api) {
    wake(s);
    s._clock += dt;
    if (s._poll && (s._poll.t += dt / 1.7) >= 1) { s._poll = null; s._podIn = { t: 0 }; api.sync(); }
    if (s._podIn && s._podIn.t < 1) s._podIn.t = Math.min(1, s._podIn.t + dt / 0.9);
    if (s._open && (s._open.t += dt / (s._open.quick ? 1.8 : 2.8)) >= 1) { s._open = null; commit(s, api); }
    if (s._sown) for (const b of BEDS) if (s._sown[b] < 1) s._sown[b] = Math.min(1, s._sown[b] + dt / 0.9);
    if (s._toast && (s._toast.t -= dt) <= 0) s._toast = null;
    if (s._ink && (s._ink.t += dt) > 1) s._ink = null;
    if (s._back && (s._back.t += dt / 0.3) >= 1) s._back = null;
    if (s._party && (s._party.t += dt) > 3.2) s._party = null;
    if (s._spark > 0) s._spark -= dt / 1.6;
  },
  controls: [
    { type: "select", key: "mission", label: "Việc của em", options: Object.entries(MISSIONS).map(([value, m]) => ({ value, label: m.label })), onChange: (s, api) => { s.won = false; pickMission(s, api, s.mission); } },
    { type: "button", label: "Cặp cây khác", visible: s => s.mission === "mystery", event: "pair-changed", action: s => { nextPair(s); s._toast = s._pop = s._open = s._poll = null; } },
    { type: "select", key: "kind", label: "Loại cây", visible: inFree, options: [{ value: "color", label: "Đậu Hà Lan: màu hạt" }, { value: "two", label: "Đậu Hà Lan: màu hạt và hình hạt" }, { value: "flower", label: "Hoa phấn: màu hoa" }], onChange: s => { s._pop = s._open = s._poll = s._toast = null; setKind(s, s.kind); } },
    ...BEDS.map(packetControl),
    heading("Lai hai cây"),
    { type: "select", key: "father", label: "Lấy phấn ở (♂)", options: bedOptions },
    { type: "select", key: "mother", label: "Chấm lên hoa của (♀)", options: bedOptions },
    live({
      label: s => (s.father === s.mother ? "Trùm túi: cây tự thụ phấn" : "Chấm phấn"), primary: true,
      disabled: s => busy(s) || !plantAt(s, s.father) || !plantAt(s, s.mother), action: (s, api) => doCross(s, api, s.father, s.mother),
    }),
    heading("Đoán rồi mở quả"),
    {
      type: "custom",
      render(box, api) {
        const bs = SIZES.map(n => { const b = dom("button", { type: "button", textContent: `${n} hạt` }); b.addEventListener("click", () => chooseBatch(api.state, api, n)); return b; });
        box.append(rowOf(bs));
        return () => bs.forEach((b, i) => { const on = api.state.batch === SIZES[i]; b.setAttribute("aria-pressed", on); b.style.background = on ? "#ffe3a0" : ""; });
      },
    },
    guessControl,
    live({ label: openLabel, primary: true, disabled: s => busy(s) || !canHarvest(s), action: openCrop }),
    heading("Gieo hạt trong khay", s => s.shown && !isLocked(s)),
    sowControl,
    heading("Trả lời khách", s => s.mission === "mystery"),
    verdictControl,
    heading("Sổ lai"),
    live({ label: s => (s.book ? "Đóng sổ" : "Mở sổ lai"), disabled: s => !bookReady(s) || busy(s), action: (s, api) => openBook(s, api, !s.book) }),
    { type: "select", key: "page", label: "Trang sổ (màn hình nhỏ)", visible: s => s.book, options: [{ value: "square", label: "Sơ đồ lai" }, { value: "plot", label: "Các lần hái" }] },
    bookControl,
  ],
  readouts: [
    { label: "Phép lai", value: parentsText },
    { label: "Lần hái vừa rồi", value: s => (s.shown ? countWords(countLast(s), s.kind) : "–") },
    { label: "Gộp mọi lần hái", value: s => (totalOf(s) ? `${fmt(totalOf(s), 0)}: ${countWords(countAll(s), s.kind)}` : "–") },
  ],
  pointer: Object.fromEntries(Object.entries(pointer).map(([k, f]) => [k, real(f)])),
  draw(ctx, s, view) {
    wake(s);
    const g = geo(view);
    ctx.save(); ctx.scale(shrink(view), shrink(view));
    ctx.lineCap = ctx.lineJoin = "round";
    ctx.drawImage(sprite("garden", g.w, g.h, c => paintGarden(c, g)), 0, 0, g.w, g.h);
    drawBeds(ctx, s, g);
    drawTray(ctx, s, g);
    drawButtons(ctx, s, g);
    ctx.fillStyle = "rgba(40,22,10,.75)"; ctx.fillRect(0, g.h - g.foot, g.w, g.foot);
    const note = s.kind === "flower" ? "Màu hoa chỉ thấy khi cây con nở hoa. Hình không theo tỉ lệ, thời gian rút ngắn." : "Màu và hình hạt là của phôi trong hạt, tức đời con. Hình không theo tỉ lệ, thời gian rút ngắn.";
    fit(ctx, note, g.w / 2, g.h - g.foot / 2, g.w - 10, { size: g.small ? 9 : 12, align: "center", color: "#f3dfc0" });
    if (s._pop) drawPop(ctx, s, g);
    if (s.book) drawBook(ctx, s, g);
    drawHead(ctx, s, g);

    const d = s._grab, k = g.small ? 0.5 : 1;
    if (s._back) { const lay = sortedLayout(lastKeys(s).length, g.tray), z = lay.at(s._rank.rank[s._back.index] ?? 0), e = easeOut(s._back.t); drawToken(ctx, s._back.key, s.kind, s._back.x + (z.x - s._back.x) * e, s._back.y + (z.y - s._back.y) * e, Math.max(lay.r, 15 * k)); }
    if (d?.moved) {
      if (d.type === "brush") {
        drawBrush(ctx, d.x, d.y, g.small ? 74 : 130, d.father > 0);
        if (d.father) txt(ctx, `phấn cây ${d.father}`, clamp(d.x, 40, g.w - 40), d.y + (g.small ? 14 : 22), { size: g.small ? 11 : 14, weight: 700, color: MALE, halo: "#fff", align: "center" });
      } else if (d.type === "bag") drawBag(ctx, d.x, d.y, g.small ? 20 : 38);
      else if (d.type === "pea") { ctx.fillStyle = "rgba(30,20,5,.25)"; oval(ctx, d.x + 3, d.y + 22 * k, 16 * k, 6 * k); drawToken(ctx, d.key, s.kind, d.x, d.y - 4, 22 * (g.small ? 0.7 : 1)); }
      else if (d.type === "gamete") drawGamete(ctx, d.token, d.x - d.w / 2, d.y - d.h / 2, d.w, d.h, "#8a4b32", true);
    }
    if (s._party && !s.book) for (let i = 0; i < 60; i++) { // petals for a finished job
      const t = s._party.t, x = rnd(i, 1) * g.w + Math.sin(t * 2.5 + i) * 18 * k, y = -20 + (t * (0.36 + rnd(i, 2) * 0.4) - rnd(i, 3) * 0.3) * g.h;
      ctx.save(); ctx.globalAlpha = clamp(3.2 - t, 0, 1); ctx.translate(x, y); ctx.rotate(t * 3 + i); ctx.fillStyle = ["#fbd3e3", "#fff", "#ffd873", "#d6b3e6"][i % 4]; oval(ctx, 0, 0, 7 * k, 4 * k); ctx.restore();
    }
    if (s._spark > 0) for (let i = 0; i < 16; i++) { // a close guess, or a square that fits
      const a = (i / 16) * TAU, q = 1 - s._spark, x = g.w / 2 + Math.cos(a) * q * g.w * 0.35, y = g.rail.y + Math.sin(a) * q * 60 * k;
      ctx.fillStyle = `rgba(255,214,90,${s._spark})`; oval(ctx, x, y, 5 * k + 1, 5 * k + 1);
    }
    ctx.restore();
  },
});
