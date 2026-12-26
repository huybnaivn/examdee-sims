import { mount, fmt, clamp } from "../../kit/v1/kit.js";
import {
  C_NORMAL, BURST, DRY, DRY_TIME, MIX, BAG_DROPS, CRISP, LIQUIDS, PLACES, WHYS,
  initialState, sanitize, sample, wiltedLeaf, inside, traffic, tonicity, firmness, look, strength,
  outside, gasOutside, gasEven, labFlow, addDrop, stepLab, labStill, labMet, flowNow,
  basinStrength, leafFlow, stepKitchen, leafStill, droop, kitchenMet,
  bloodOutside, bloodFlow, hangBag, stepWard, bagRunning, resultOf, goodBag, wardMet, learn, explain,
} from "./model.js";

const FONT = 'system-ui, -apple-system, "Segoe UI", Roboto, sans-serif';
const INK = "#2a1b3d";
const IN = "#1769d2"; // water on its way in
const OUT = "#d9480f"; // water on its way out
const SALT = "#d99a14";
const OXY = "#0f9d8a";
const GREEN = "#12805a";
const WARN = "#b8370b";
const TAU = Math.PI * 2;
const LIQ = {
  fresh: { name: "Nước cất", tag: "0 %", cap: "#3d9bff", dark: "#1d6fcc", body: "#d3ecff" },
  iso: { name: "Nước muối", tag: "0,9 %", cap: "#2fb68c", dark: "#1a8464", body: "#dff3e4" },
  mix: { name: "Tự pha", tag: "", cap: "#ff9f43", dark: "#cf6f14", body: "#fbe7bf" },
  gas: { name: "0,9 % + O₂", tag: "giàu oxygen", cap: "#19b5a5", dark: "#0c8174", body: "#c9f3ea" },
};
const TRIO = ["fresh", "iso", "mix"];
const TAB_NAME = { lab: "Cứu hai tế bào", kitchen: "Cứu rau héo", ward: "Chọn túi dịch" };
const FLOW_ASK = [["in", "Vào tế bào"], ["out", "Ra khỏi tế bào"], ["stay", "Đứng yên"]];
const BURST_ASK = [["rbc", "Hồng cầu"], ["plant", "Tế bào thực vật"], ["both", "Cả hai"]];
const WHY_ASK = [
  ["shrink", "Nước cất hút hết nước của hồng cầu"],
  ["burst", "Nước tràn vào làm hồng cầu phồng rồi vỡ"],
  ["food", "Nước cất không có chất dinh dưỡng"],
];
const LOOK_TEXT = { none: "chưa thử", ok: "giữ nguyên", burst: "vỡ", shrink: "nhăn lại", swell: "phồng lên" };

const rnd = (a, b = 0) => { const v = Math.sin(a * 12.9898 + b * 78.233) * 43758.5453; return v - Math.floor(v); };
const mixv = (a, b, t) => a + (b - a) * t;
const ease = t => { const q = clamp(t, 0, 1); return q * q * (3 - 2 * q); };
const hex = c => (c[0] === "#" ? [1, 3, 5].map(i => parseInt(c.slice(i, i + 2), 16)) : c.match(/\d+/g).map(Number));
const blend = (a, b, t) => { const p = hex(a), q = hex(b); return `rgb(${p.map((v, i) => Math.round(mixv(v, q[i], clamp(t, 0, 1)))).join(",")})`; };

// ---------- text and small shapes ----------
const setFont = (ctx, size, weight) => { ctx.font = `${weight} ${size}px ${FONT}`; };
function txt(ctx, text, x, y, { size = 13, weight = 500, color = INK, align = "left", max = 0, halo = "" } = {}) {
  setFont(ctx, size, weight);
  if (max) { const w = ctx.measureText(text).width; if (w > max) setFont(ctx, Math.max(7.5, (size * max) / w), weight); }
  ctx.textAlign = align;
  ctx.textBaseline = "middle";
  if (halo) { ctx.strokeStyle = halo; ctx.lineWidth = size * 0.28; ctx.lineJoin = "round"; ctx.strokeText(text, x, y); }
  ctx.fillStyle = color;
  ctx.fillText(text, x, y);
}
function lines(ctx, text, max) {
  const out = [""];
  for (const word of text.split(" ")) {
    const next = out.at(-1) ? `${out.at(-1)} ${word}` : word;
    if (ctx.measureText(next).width <= max || !out.at(-1)) out[out.length - 1] = next;
    else out.push(word);
  }
  return out;
}
/** Wrapped text, centred on y, shrunk until it fits in the given height. */
function block(ctx, text, x, y, max, height, { size, weight = 600, color = INK, align = "left" }) {
  let rows;
  for (; ; size -= 0.5) {
    setFont(ctx, size, weight);
    rows = lines(ctx, text, max);
    if (rows.length * size * 1.24 <= height || size <= 8.5) break;
  }
  const lh = size * 1.24;
  rows.forEach((row, i) => txt(ctx, row, x, y + (i - (rows.length - 1) / 2) * lh, { size, weight, color, align }));
}
const rr = (ctx, x, y, w, h, r) => { ctx.beginPath(); ctx.roundRect(x, y, w, h, Math.max(0, Math.min(r, w / 2, h / 2))); };
const dot = (ctx, x, y, r, r2 = r, rot = 0) => { ctx.beginPath(); ctx.ellipse(x, y, r, r2, rot, 0, TAU); };
const shade = (ctx, blur, y = 2, color = "rgba(20,8,36,.35)") => { ctx.shadowColor = color; ctx.shadowBlur = blur; ctx.shadowOffsetY = y; };
const unshade = ctx => { ctx.shadowColor = "transparent"; ctx.shadowBlur = ctx.shadowOffsetY = 0; };
/** A soft shadow made of three flat rings: far cheaper than a blur for something large that is redrawn every frame. */
function halo(ctx, path, k) {
  for (const [grow, alpha] of [[k, 0.05], [k * 0.62, 0.07], [k * 0.28, 0.1]]) { ctx.strokeStyle = `rgba(25,8,50,${alpha})`; ctx.lineWidth = grow * 2; path(); ctx.stroke(); }
}
/** A water drop with its point up, centred on x, y. */
function dropPath(ctx, x, y, r, rot = 0) {
  const c = Math.cos(rot), q = Math.sin(rot), p = (a, b) => [x + a * c - b * q, y + a * q + b * c];
  ctx.beginPath();
  ctx.moveTo(...p(0, -r * 1.55));
  ctx.bezierCurveTo(...p(r * 0.5, -r * 0.75), ...p(r, -r * 0.15), ...p(r, r * 0.25));
  ctx.bezierCurveTo(...p(r, r * 1.2), ...p(-r, r * 1.2), ...p(-r, r * 0.25));
  ctx.bezierCurveTo(...p(-r, -r * 0.15), ...p(-r * 0.5, -r * 0.75), ...p(0, -r * 1.55));
  ctx.closePath();
}
function starPath(ctx, x, y, r) {
  ctx.beginPath();
  for (let i = 0; i < 10; i++) { const a = -Math.PI / 2 + (i * Math.PI) / 5, q = i % 2 ? r * 0.45 : r; ctx.lineTo(x + q * Math.cos(a), y + q * Math.sin(a)); }
  ctx.closePath();
}

const cache = new Map();
/** Static drawing kept in an offscreen canvas. Only the last few are kept, so resizing does not pile them up. */
function still(ctx, key, w, h, paint) {
  let c = cache.get(key);
  if (!c) {
    const dpr = window.devicePixelRatio || 1;
    c = document.createElement("canvas");
    c.width = Math.ceil(w * dpr); c.height = Math.ceil(h * dpr);
    const q = c.getContext("2d");
    q.scale(dpr, dpr);
    paint(q);
    if (cache.size > 14) cache.delete(cache.keys().next().value);
    cache.set(key, c);
  }
  return c;
}

// ---------- cell shapes: the drawn area follows the volume exactly ----------
const superPoint = (a, n) => { const c = Math.cos(a), q = Math.sin(a), e = 2 / n; return [Math.sign(c) * Math.abs(c) ** e, Math.sign(q) * Math.abs(q) ** e]; };
const areas = new Map();
function superArea(n) {
  const key = Math.round(n * 50);
  if (!areas.has(key)) {
    let sum = 0;
    let [x0, y0] = superPoint(0, key / 50);
    for (let i = 1; i <= 240; i++) { const [x1, y1] = superPoint((i / 240) * TAU, key / 50); sum += x0 * y1 - x1 * y0; x0 = x1; y0 = y1; }
    areas.set(key, sum / 2);
  }
  return areas.get(key);
}
const BOX = 9; // exponent of the wall's shape
/** The protoplast: it lets go of the corners first, then rounds off and shrinks. */
function proto(v) {
  if (v >= 1) return { n: BOX, k: 1 };
  const want = v * superArea(BOX);
  if (want >= superArea(3)) {
    let lo = 3, hi = BOX;
    for (let i = 0; i < 14; i++) { const m = (lo + hi) / 2; if (superArea(m) < want) lo = m; else hi = m; }
    return { n: hi, k: 1 };
  }
  const n = mixv(2.3, 3, clamp((v - 0.35) / 0.55, 0, 1));
  return { n, k: Math.sqrt(want / superArea(n)) };
}
function superPath(ctx, x, y, a, b, n, wob = 0, clock = 0, steps = 72) {
  for (let i = 0; i <= steps; i++) {
    const t = (i / steps) * TAU, [u, v] = superPoint(t, n), q = 1 + wob * Math.sin(3 * t + clock * 1.7);
    ctx[i ? "lineTo" : "moveTo"](x + a * u * q, y + b * v * q);
  }
  ctx.closePath();
}

function face(ctx, x, y, r, mood, clock, color = "#4a1020") {
  const e = r * 0.36, blink = (clock % 4.2) > 4.05 ? 0.15 : 1;
  ctx.strokeStyle = ctx.fillStyle = color;
  ctx.lineWidth = Math.max(1, r * 0.09);
  ctx.lineCap = "round";
  for (const side of [-1, 1]) {
    if (mood === "dead") {
      for (const q of [-1, 1]) { ctx.beginPath(); ctx.moveTo(x + side * e - r * 0.12, y - r * 0.12 * q); ctx.lineTo(x + side * e + r * 0.12, y + r * 0.12 * q); ctx.stroke(); }
    } else if (mood === "dry") { // tired eyes, half shut
      ctx.beginPath(); ctx.arc(x + side * e, y - r * 0.02, r * 0.15, 0.1 * Math.PI, 0.9 * Math.PI); ctx.stroke();
      ctx.beginPath(); ctx.moveTo(x + side * (e + r * 0.2), y - r * 0.2); ctx.lineTo(x + side * (e - r * 0.12), y - r * 0.34); ctx.stroke();
    } else {
      const big = mood === "full" ? 0.19 : 0.13;
      if (mood === "full") { ctx.fillStyle = "#fff"; dot(ctx, x + side * e, y, r * 0.26); ctx.fill(); ctx.stroke(); ctx.fillStyle = color; }
      dot(ctx, x + side * e, y, r * big * (mood === "full" ? 0.7 : 1), r * big * blink * (mood === "full" ? 0.7 : 1.15)); ctx.fill();
      ctx.fillStyle = "#fff"; dot(ctx, x + side * e + r * 0.04, y - r * 0.06, r * 0.04); ctx.fill(); ctx.fillStyle = color;
    }
  }
  ctx.beginPath();
  if (mood === "ok") ctx.arc(x, y + r * 0.2, r * 0.2, 0.15 * Math.PI, 0.85 * Math.PI);
  else if (mood === "full") ctx.ellipse(x, y + r * 0.42, r * 0.1, r * 0.13, 0, 0, TAU);
  else ctx.arc(x, y + r * 0.52, r * 0.18, 1.18 * Math.PI, 1.82 * Math.PI);
  ctx.stroke();
}

/** Red blood cell seen from above; R is its radius when healthy. */
function drawRbc(ctx, x, y, R, v, { clock = 0, mood = "", burst = -1, spin = 0, wob = 0, plain = false } = {}) {
  const r = R * Math.sqrt(v);
  if (burst >= 0) {
    // the red content spreads out, torn pieces of membrane drift away
    const t = burst, spread = R * (1.35 + 1.5 * (1 - Math.exp(-t * 1.4)));
    const fade = Math.max(plain ? 0.1 : 0.16, 0.85 * Math.exp(-t * 0.8));
    const cloud = ctx.createRadialGradient(x, y, 0, x, y, spread);
    cloud.addColorStop(0, `rgba(208,38,52,${fade})`); cloud.addColorStop(0.6, `rgba(224,72,80,${fade * 0.55})`); cloud.addColorStop(1, "rgba(230,90,90,0)");
    ctx.fillStyle = cloud; dot(ctx, x, y, spread); ctx.fill();
    ctx.lineCap = "round"; ctx.lineWidth = Math.max(1.4, R * 0.065);
    for (let i = 0; i < 8; i++) {
      const a = spin + (i / 8) * TAU, far = r * (0.7 + (0.08 + rnd(i, 2) * 0.24) * (1 - Math.exp(-t * 3)));
      ctx.save(); ctx.translate(x + far * Math.cos(a), y + far * Math.sin(a)); ctx.rotate(a + Math.PI / 2 + (rnd(i, 3) - 0.5) * Math.min(1.6, t * 2));
      ctx.strokeStyle = "rgba(168,26,42,.8)"; ctx.beginPath(); ctx.arc(0, R * 0.36, R * 0.42, -Math.PI / 2 - 0.45, -Math.PI / 2 + 0.45); ctx.stroke(); ctx.restore();
    }
    return;
  }
  const dry = clamp((0.96 - v) / 0.36, 0, 1), full = clamp((v - 1) / 0.8, 0, 1), n = plain ? 9 : 12;
  const edge = a => r * (1 + dry * 0.13 * (Math.max(0, Math.cos(n * a)) ** 1.5 - 0.32) + (wob + 0.006) * Math.sin(2 * a + clock * 2.1) + full * 0.008 * Math.sin(9 * a + clock * 21));
  const outline = q => { ctx.beginPath(); for (let i = 0; i <= 96; i++) { const a = (i / 96) * TAU, e = edge(a) * q; ctx[i ? "lineTo" : "moveTo"](x + e * Math.cos(a + spin), y + e * Math.sin(a + spin)); } ctx.closePath(); };
  outline(1);
  if (!plain) { ctx.strokeStyle = "rgba(60,15,45,.1)"; for (const q of [0.16, 0.09]) { ctx.lineWidth = R * q * 2; ctx.stroke(); } }
  const body = ctx.createRadialGradient(x - r * 0.12, y - r * 0.16, r * 0.05, x, y, r * 1.08);
  const mid = blend("#f98f86", "#ee5a5c", full); // the pale middle of the disc fills in as it swells into a ball
  body.addColorStop(0, mid); body.addColorStop(0.34, blend("#f2756f", "#e94b51", full)); body.addColorStop(0.68, "#d92f3d"); body.addColorStop(0.9, "#c01f31"); body.addColorStop(1, "#99142a");
  ctx.fillStyle = body; ctx.fill();
  ctx.strokeStyle = "rgba(120,10,30,.55)"; ctx.lineWidth = Math.max(1, R * 0.03); ctx.stroke();
  if (dry > 0.15) { // bumps all over the surface
    for (let i = 0; i < (plain ? 5 : 11); i++) {
      const a = spin + (i / (plain ? 5 : 11)) * TAU + 0.26, q = r * 0.66;
      ctx.fillStyle = `rgba(255,170,160,${0.42 * dry})`; dot(ctx, x + q * Math.cos(a), y + q * Math.sin(a), r * 0.09); ctx.fill();
      ctx.fillStyle = `rgba(110,8,26,${0.3 * dry})`; dot(ctx, x + q * Math.cos(a) + r * 0.03, y + q * Math.sin(a) + r * 0.07, r * 0.08, r * 0.05); ctx.fill();
    }
  }
  ctx.strokeStyle = `rgba(255,225,220,${0.55 + full * 0.35})`; ctx.lineCap = "round"; ctx.lineWidth = r * (0.05 + full * 0.05);
  ctx.beginPath(); ctx.arc(x, y, r * 0.84, 1.12 * Math.PI, 1.42 * Math.PI); ctx.stroke();
  if (mood) face(ctx, x, y - r * 0.04, r * 0.62, mood, clock);
}

/** Plant cell: a and b are half the inside of its wall; the wall stays, the protoplast follows the volume. */
function drawPlant(ctx, x, y, a, b, v, { clock = 0, mood = "", dead = false, plain = false, flat = false, wob = 0 } = {}) {
  const tight = firmness(v), push = 1 + tight * 0.03, wall = plain ? Math.max(2, b * 0.13) : Math.max(5, b * 0.14);
  const A = a * push, B = b * push;
  const { n, k } = proto(v);
  const pa = A * k, pb = B * k;
  // wall: a ring, so that whatever is in the liquid shows through the gap
  ctx.beginPath(); superPath(ctx, x, y, A + wall, B + wall, 7); superPath(ctx, x, y, A, B, BOX);
  const w = ctx.createLinearGradient(0, y - B - wall, 0, y + B + wall);
  w.addColorStop(0, dead ? "#c9bf86" : "#c4e07e"); w.addColorStop(0.5, dead ? "#a99a5e" : "#93c253"); w.addColorStop(1, dead ? "#85763f" : "#69993a");
  if (!plain && !flat) halo(ctx, () => { ctx.beginPath(); superPath(ctx, x, y + 3, A + wall, B + wall, 7); }, 9);
  ctx.beginPath(); superPath(ctx, x, y, A + wall, B + wall, 7); superPath(ctx, x, y, A, B, BOX);
  ctx.fillStyle = w; ctx.fill("evenodd");
  ctx.strokeStyle = dead ? "#6d6030" : "#4b7a26"; ctx.lineWidth = plain ? 1 : 1.6;
  ctx.beginPath(); superPath(ctx, x, y, A + wall, B + wall, 7); ctx.stroke();
  if (!plain) {
    ctx.beginPath(); superPath(ctx, x, y, A + wall * 0.5, B + wall * 0.5, 8);
    ctx.strokeStyle = "rgba(255,255,255,.4)"; ctx.lineWidth = 1.3; ctx.setLineDash([9, 7]); ctx.stroke(); ctx.setLineDash([]);
  }
  const wb = v < 1 ? 0.006 + wob : wob * 0.3;
  ctx.beginPath(); superPath(ctx, x, y, pa, pb, n, wb, clock);
  const cy = ctx.createRadialGradient(x - pa * 0.3, y - pb * 0.4, 0, x, y, Math.max(pa, pb));
  cy.addColorStop(0, dead ? "#e6dcb8" : "#f2fbd8"); cy.addColorStop(1, dead ? "#c3b27c" : "#c6e59a");
  ctx.fillStyle = cy; ctx.fill();
  ctx.strokeStyle = dead ? "#8d7a3e" : "#5e9e3b"; ctx.lineWidth = plain ? 1.1 : 2.2;
  if (dead) ctx.setLineDash([6, 5]);
  ctx.stroke(); ctx.setLineDash([]);
  // the vacuole keeps its pigment: less water, darker colour
  const deep = clamp((inside(v) - 0.7) / 2.3, 0, 1), va = pa * 0.8, vb = pb * 0.76;
  ctx.beginPath(); superPath(ctx, x + pa * 0.03, y + pb * 0.02, va, vb, Math.min(n, 5), wb, clock);
  const vac = ctx.createLinearGradient(0, y - vb, 0, y + vb);
  vac.addColorStop(0, dead ? "#a58fa0" : blend("#c79af0", "#7a3fb8", deep)); vac.addColorStop(1, dead ? "#7f6a7b" : blend("#9d63dc", "#4c1d86", deep));
  ctx.fillStyle = vac; ctx.fill();
  ctx.strokeStyle = "rgba(255,255,255,.45)"; ctx.lineWidth = plain ? 0.8 : 1.4; ctx.stroke();
  if (plain) return;
  ctx.strokeStyle = "rgba(255,255,255,.5)"; ctx.lineWidth = Math.max(2, b * 0.05); ctx.lineCap = "round";
  ctx.beginPath(); ctx.moveTo(x - va * 0.62, y - vb * 0.7); ctx.lineTo(x - va * 0.2, y - vb * 0.78); ctx.stroke();
  const nx = x + pa * 0.8, ny = y + pb * 0.5, nr = Math.min(pa, pb) * 0.2; // nucleus, pressed to the side by the vacuole
  ctx.fillStyle = dead ? "#a8935c" : "#5f9a4a"; dot(ctx, nx, ny, nr * 0.86, nr); ctx.fill();
  ctx.fillStyle = "rgba(30,70,30,.55)"; dot(ctx, nx + nr * 0.12, ny + nr * 0.1, nr * 0.36); ctx.fill();
  if (tight > 0.12) { // the wall pushes back
    ctx.fillStyle = `rgba(255,255,255,${0.9 * tight})`;
    for (const [dx, dy, rot] of [[0, -1, 0], [0, 1, Math.PI], [-1, 0, -Math.PI / 2], [1, 0, Math.PI / 2]]) {
      ctx.save(); ctx.translate(x + dx * (A + wall * 0.55), y + dy * (B + wall * 0.55)); ctx.rotate(rot);
      const q = wall * 0.42; ctx.beginPath(); ctx.moveTo(-q, -q * 0.6); ctx.lineTo(q, -q * 0.6); ctx.lineTo(0, q * 0.8); ctx.closePath(); ctx.fill(); ctx.restore();
    }
  }
  if (mood) face(ctx, x, y - vb * 0.06, Math.min(va, vb) * 0.62, mood, clock, "#2b0b4d");
}

/** Blue drops streaming across the edge of a cell: how many and which way follow the net flow. */
function drawNet(ctx, flow, clock, k, at, n = 10) {
  const strength01 = clamp(Math.abs(flow) * 6, 0, 1);
  if (Math.abs(flow) < 0.02) return;
  for (let i = 0; i < n; i++) {
    const t = (clock * 0.9 + i * 0.381) % 1, q = flow > 0 ? 1.34 - 0.52 * t : 0.82 + 0.52 * t;
    const [x, y, a] = at((i / n) * TAU + 0.2, q);
    ctx.globalAlpha = Math.sin(Math.PI * t) ** 0.6 * (0.55 + 0.45 * strength01);
    dropPath(ctx, x, y, k * (0.75 + 0.35 * strength01), a + (flow > 0 ? Math.PI / 2 : -Math.PI / 2));
    ctx.fillStyle = IN; ctx.fill(); ctx.strokeStyle = "#fff"; ctx.lineWidth = 1.3; ctx.stroke();
  }
  ctx.globalAlpha = 1;
}

// ---------- layout ----------
function geo(view, s) {
  const { w, h } = view;
  const small = w < 560 || h < 470;
  const foot = small ? 12 : 18, rackH = small ? 88 : 138, head = small ? 52 : 84;
  const rackY = h - foot - rackH;
  const field = { x: small ? 4 : 16, y: head, w: w - (small ? 8 : 32), h: rackY - head - (small ? 4 : 10) };
  const g = { w, h, small, foot, rackH, head, rackY, field, bottom: field.y + field.h };
  const n = s.place === "lab" ? 4 : 3, sw = Math.min(small ? 200 : s.place === "lab" ? 186 : 250, (w - (small ? 4 : 32)) / n), x0 = (w - sw * n) / 2;
  g.slots = (s.place === "lab" ? LIQUIDS : TRIO).map((id, i) => ({ id, x: x0 + i * sw, y: rackY, w: sw, h: rackH, cx: x0 + (i + 0.5) * sw }));
  if (s.place === "lab") {
    const top = field.y + (small ? 34 : 112), tall = g.bottom - top;
    const R = Math.min(w * (small ? 0.112 : 0.118), tall * (small ? 0.215 : 0.225));
    g.R = R;
    g.rbc = { x: field.x + Math.max(R * 1.42 + 8, w * 0.185), y: top + R * 1.36 };
    g.plant = { a: Math.min(w * 0.152, R * 1.55), b: Math.min(w * 0.152, R * 1.55) * 0.63 };
    g.plant.x = field.x + field.w - g.plant.a - (small ? 15 : 40);
    g.plant.y = top + (small ? g.plant.b + 14 : R * 1.36);
    const zoom = s._zoom ?? 0;
    const r0 = Math.min(w * 0.152, tall * 0.29), r1 = Math.min(field.w, field.h) * 0.46;
    g.lens = { r: mixv(r0, r1, zoom), x: w / 2, y: mixv(g.bottom - r0 - (small ? 5 : 12), field.y + field.h / 2, zoom) };
    g.spot = { x: w / 2, y: top + R * 0.9 }; // where a tapped bottle drips
    g.gauge = { x: field.x + (small ? 8 : 24), y: field.y + (small ? 3 : 8), w: field.w - (small ? 16 : 48), h: small ? 32 : 57 };
    g.liquid = { x: w / 2, y: field.y + field.h / 2, a: field.w / 2 - (small ? 3 : 10), b: field.h / 2 - (small ? 3 : 10) };
  } else if (s.place === "kitchen") {
    const r = Math.min(w * 0.205, field.h * (small ? 0.42 : 0.36));
    g.inset = { x: w - r - (small ? 10 : 46), y: field.y + r + (small ? 5 : 16), r };
    g.board = { x: w * (small ? 0.27 : 0.27), y: field.y + field.h * (small ? 0.72 : 0.68) };
    g.veg = small ? Math.min(w * 0.0031, field.h * 0.0052) : Math.min(1.9, w * 0.0021);
  } else {
    const th = small ? 58 : 118;
    g.tube = { x: small ? 6 : 26, y: g.bottom - th - (small ? 3 : 14), w: w - (small ? 12 : 52), h: th };
    g.stand = { x: small ? 20 : 66, y: field.y + (small ? 4 : 14) };
    g.hook = { x: g.stand.x + (small ? 26 : 62), y: g.stand.y + (small ? 8 : 16) };
    g.bagK = small ? 0.52 : 1;
    const bx = g.hook.x + (small ? 34 : 86), dw = small ? 62 : 170;
    g.chart = { x: bx, y: field.y + (small ? 6 : 18), w: w - bx - dw - (small ? 6 : 30), h: small ? 92 : 172 };
    g.doctor = { x: w - dw / 2 - (small ? 4 : 18), y: g.tube.y - (small ? 6 : 14), k: small ? 0.44 : 1 };
  }
  return g;
}
const inSuper = (p, c, a, b, n) => Math.abs((p.x - c.x) / a) ** n + Math.abs((p.y - c.y) / b) ** n < 1;
/** The point of a membrane that the magnifier looks at. */
function aim(s, g) {
  if (s.lens === "rbc") {
    const a = Math.atan2(g.lens.y - g.rbc.y, g.lens.x - g.rbc.x) - 0.12, r = g.R * Math.sqrt(s.rbc);
    return { x: g.rbc.x + r * Math.cos(a), y: g.rbc.y + r * Math.sin(a) };
  }
  const { n, k } = proto(s.plant), [u, v] = superPoint(Math.PI * 0.8, n);
  return { x: g.plant.x + g.plant.a * k * u, y: g.plant.y + g.plant.b * k * v };
}
const hitSlot = (g, p) => g.slots.find(q => p.x >= q.x && p.x < q.x + q.w && p.y >= q.y - 4 && p.y < q.y + q.h);

/** The question waiting for a guess on the slide, or null. */
function question(s) {
  wake(s);
  if (s.place !== "lab" || s.rbcBurst || s.plantDead) return null;
  if (!s._asked.flow) return s.guessFlow !== "none" || (labStill(s) && !s._pip) ? "flow" : null; // not while something is happening
  if (s._asked.burst || (s._rescue && !s._won.lab)) return null; // first things first: the cells still need help
  return s.guessBurst !== "none" || (labStill(s) && s.rbc >= 0.95 && s.rbc < 1.5) ? "burst" : null;
}

/** Buttons drawn in the scene. Each one also exists in the panel. */
function buttons(s, g) {
  const out = [], { small } = g;
  const r = small ? 13.5 : 22;
  PLACES.forEach((id, i) => out.push({ id: `tab-${id}`, kind: "tab", place: id, n: i + 1, r, x: g.w - (small ? 5 : 16) - r - (2 - i) * (r * 2 + (small ? 4 : 9)), y: small ? r + 6 : 34 }));
  const row = (list, make, y, h, max) => {
    const gap = small ? 5 : 12, w = Math.min(max, (g.w - (small ? 16 : 60) - gap * (list.length - 1)) / list.length);
    list.forEach((item, i) => out.push({ kind: "pill", x: g.w / 2 + (i - (list.length - 1) / 2) * (w + gap) - w / 2, y, w, h, ...make(item) }));
  };
  if (s.place === "lab") {
    const q = s._zoom > 0.05 ? null : question(s);
    const y = g.field.y + (small ? 4 : 71), h = small ? 29 : 38;
    if (q === "flow" && s.guessFlow === "none") row(FLOW_ASK, ([v, text]) => ({ id: `flow-${v}`, text, set: ["guessFlow", v] }), y, h, 190);
    if (q === "burst" && s.guessBurst === "none" && !s._say) row(BURST_ASK, ([v, text]) => ({ id: `burst-${v}`, text, set: ["guessBurst", v] }), y, h, 190);
    const hot = s.rbcBurst || s.plantDead;
    if (hot || s._won?.lab || !s._rescue) out.push({ id: "sample", kind: "pill", text: "Mẫu mới", hot, x: small ? 9 : 34, y: g.bottom - (small ? 32 : 52), w: small ? 66 : 112, h: small ? 26 : 36 });
  }
  if (s.place === "kitchen" && (s.leafDead || s._won?.kitchen)) out.push({ id: "veg", kind: "pill", text: "Bó rau héo khác", hot: s.leafDead, x: small ? 8 : 34, y: g.field.y + (small ? 4 : 16), w: small ? 108 : 168, h: small ? 28 : 38 });
  if (s.place === "ward" && quizOpen(s)) {
    const c = g.chart, h = small ? 34 : 50, gap = small ? 4 : 10, w = small ? c.w + 64 : c.w;
    WHY_ASK.forEach(([v, text], i) => out.push({ id: `why-${v}`, kind: "answer", text, why: v, x: c.x, y: c.y + (small ? 8 : 2) + i * (h + gap), w, h }));
  }
  const mix = g.slots.find(q => q.id === "mix"), br = small ? 11 : 15;
  for (const [d, side] of [[-1, -1], [1, 1]]) out.push({ id: `mix${d}`, kind: "round", text: d < 0 ? "−" : "+", d, r: br, x: mix.cx + side * (mix.w / 2 - br - (small ? 1 : 6)), y: g.rackY + g.rackH - (small ? 14 : 24) });
  return out;
}
const quizOpen = s => goodBag(s) !== null && !bagRunning(s) && !s._told && !(s._quizWait > 0);
const inButton = (b, p, pad = 0) => (b.r ? Math.hypot(p.x - b.x, p.y - b.y) <= b.r + Math.max(pad, 5) : p.x >= b.x - pad && p.x <= b.x + b.w + pad && p.y >= b.y - pad && p.y <= b.y + b.h + pad);

// ---------- what the learner does ----------
/** A state that arrives from the host is shown as it is and wins nothing by itself. */
function wake(s) {
  if (s._asked) return;
  s._clock = 0;
  s._asked = { flow: (s.guessFlow !== "none" && !labStill(s)) || labMet(s) || s.rbcBurst, burst: s.rbcBurst };
  s._won = {};
  s._rescue = !labMet(s); // there are cells on this slide to be saved
  s._limpVeg = !kitchenMet(s);
  s._told = wardMet(s); // the doctor's question has been answered
  s._burst = s.rbcBurst ? 9 : -1;
  s._bloodT = s.bloodBurst ? 9 : -1;
  s._drops = []; s._rings = []; s._zoom = 0; s._acted = {};
}
const say = (s, text, tone = "", time = 7) => { s._say = { text, tone, t: time }; };
function win(s, api, place) {
  if (s._won[place]) return;
  s._won[place] = true;
  s._party = { t: 0, place };
  const mission = PLACES.indexOf(place) + 1;
  api.emit("mission-done", { mission }, "goal");
  api.sync();
}
function guessed(s, api, q) {
  api.emit("prediction-correct", { question: q }, "goal");
}
function setGuess(s, api, key, value) {
  s[key] = value;
  api.emit("param", { key, value }, "param");
  api.sync();
}
function goTo(s, api, place, viaPanel) {
  s.place = place;
  s._say = null; s._pip = null; s._drops = []; s._zoomed = false; s._zoom = 0; s._fade = 1; s._drag = null; s._queue = 0; s._run = null;
  if (!viaPanel) { api.emit("param", { key: "place", value: place }, "param"); api.sync(); }
}
/** Ask for drops from a bottle without holding it: the pipette flies out, drips and goes back. */
function autoDrip(s, liquid, n) {
  if (s._pip?.mode === "hand") return;
  if (s._pip && s._pip.liquid === liquid && s._pip.left > 0) { s._pip.left += n; return; }
  s._pip = { mode: "auto", liquid, left: n, t: 0, wait: 0.42 };
  s._zoomed = false;
}
function newSample(s, api, kind) {
  Object.assign(s, sample(kind));
  s._rescue = kind === "salty";
  if (kind === "healthy") s._asked.flow = true;
  s._burst = -1; s._drops = []; s._pip = null; s._say = null; s._run = null; s._pending = false; s._gasPending = false; s._pop = 1; s._last = null; s._acted.lab = false;
  api.emit("new-sample", { place: 1, salty: kind === "salty" ? 1 : 0 }, "action");
  api.sync();
}
function newLeaf(s, api) {
  Object.assign(s, wiltedLeaf());
  s._pendingLeaf = false; s._say = null; s._acted.kitchen = false;
  api.emit("new-sample", { place: 2, salty: 0 }, "action");
  api.sync();
}
function moveVeg(s, api, basin) {
  s.basin = basin;
  s._say = null;
  s._acted.kitchen = true;
  s._pendingLeaf = basin !== "board";
  s._splash = basin === "board" ? 0 : 1;
  api.emit("vegetable-moved", { basin: ["board", ...TRIO].indexOf(basin), outside: basinStrength(s) ?? -1 }, "action");
  api.sync();
}
function hang(s, api, bag) {
  hangBag(s, bag);
  s._bloodT = -1; s._say = null;
  if (!s._told) s.why = "none";
  if (bag !== "none") api.emit("bag-hung", { bag: TRIO.indexOf(bag) + 1, concentration: strength(s, bag) }, "action");
  api.sync();
}
function answerWhy(s, api, why) {
  s.why = why;
  const correct = wardMet(s);
  api.emit("answered", { answer: WHYS.indexOf(why), correct: correct ? 1 : 0 }, "result");
  if (correct) {
    s._told = true;
    say(s, "Đúng rồi! Vì thế bác sĩ chọn dịch đẳng trương như NaCl 0,9 % cho người bệnh. Chỉ nhân viên y tế mới được truyền dịch.", "good", 30);
    win(s, api, "ward");
  } else if (why !== "none") {
    say(s, why === "shrink" ? "Chưa đúng: nước cất nhạt hơn hồng cầu, nên nước đi vào chứ không đi ra. Hãy treo thử túi nước cất rồi nhìn kĩ." : "Nước cất không nuôi cơ thể thật, nhưng nguy hiểm đến ngay từ chuyện khác. Hãy treo thử túi nước cất rồi nhìn hồng cầu.", "bad", 9);
  }
  api.sync();
}
function changeMix(s, api, d) {
  s.mix = clamp(Math.round((s.mix + d * 0.5) * 10) / 10, MIX.min, MIX.max);
  mixChanged(s);
  mixDone(s, api);
  api.emit("param", { key: "mix", value: s.mix }, "param");
  api.sync();
}
function mixChanged(s) {
  s.resMix = "none";
  if (s.basin === "mix") { s._pendingLeaf = true; s._acted.kitchen = true; }
}
function mixDone(s, api) { if (s.bag === "mix") hang(s, api, "mix"); }

function press(s, api, b) {
  if (b.kind === "tab") { if (b.place !== s.place) goTo(s, api, b.place); }
  else if (b.set) setGuess(s, api, ...b.set);
  else if (b.id === "sample") newSample(s, api, s._won.lab ? "healthy" : "salty");
  else if (b.id === "veg") newLeaf(s, api);
  else if (b.why) answerWhy(s, api, b.why);
  else if (b.d) changeMix(s, api, b.d);
}

// ---------- time passing on the slide ----------
function landDrop(s, d) {
  addDrop(s, d.liquid);
  s._acted.lab = true;
  s._rings.push({ x: d.x, y: d.y, t: 0, liquid: d.liquid });
  s._last = { x: d.x, y: d.y };
  s._wob = 1;
  s._pending = true; s._calm = 0;
  s._say = s._say?.keep ? s._say : null;
  (s._run ??= { liquid: d.liquid, drops: 0 }).drops++;
  if (d.liquid === "gas") {
    s._gasPending = true;
    say(s, "O₂ là phân tử nhỏ nên lọt thẳng qua màng, từ nơi nhiều sang nơi ít: đó là khuếch tán. Muối không lọt qua được.", "word", 9);
    s._say.keep = true;
  }
  if (d.liquid === "fresh" && !s._asked.flow && !s._judge && !s.rbcBurst) s._judge = 0.7;
}
function letGo(s, liquid, x, y, g) { s._drops.push({ liquid, x, y0: y, y: y + (g.small ? 16 : 34), t: 0 }); }

function stepSlide(s, dt, api) {
  const g = s._g;
  const pip = s._pip;
  if (pip && g) {
    pip.t += dt;
    const reach = g.small ? 46 : 104;
    if (pip.mode === "hand") {
      const tip = { x: pip.x, y: pip.y + reach };
      pip.over = inSuper(tip, g.liquid, g.liquid.a, g.liquid.b, 5);
      pip.wait = pip.over ? pip.wait - dt : 0.14;
      if (pip.over && pip.wait <= 0) { letGo(s, pip.liquid, tip.x, tip.y, g); pip.wait = 0.4; pip.sq = 1; }
    } else if (pip.mode === "auto") {
      pip.wait -= dt;
      if (pip.left > 0 && pip.wait <= 0) { letGo(s, pip.liquid, g.spot.x, g.spot.y - (g.small ? 16 : 34), g); pip.left--; pip.wait = 0.36; pip.sq = 1; }
      if (pip.left <= 0 && pip.wait <= 0) { pip.mode = "back"; pip.t = 0; }
    } else if (pip.t > 0.3) s._pip = null;
    if (pip.sq > 0) pip.sq = Math.max(0, pip.sq - dt * 5);
  }
  for (const d of s._drops) if ((d.t += dt / 0.2) >= 1) landDrop(s, d);
  s._drops = s._drops.filter(d => d.t < 1);
  if (s._run && !s._drops.length && (!s._pip || s._pip.mode === "back")) {
    api.emit("dripped", { liquid: LIQUIDS.indexOf(s._run.liquid) + 1, drops: s._run.drops, outside: outside(s) }, "action");
    s._run = null;
  }

  const news = stepLab(s, dt);
  if (s._judge > 0 && (s._judge -= dt) <= 0) { // the first water has shown which way it goes
    s._judge = 0;
    s._asked.flow = true;
    const now = flowNow(s), way = { in: "đi vào tế bào", out: "đi ra khỏi tế bào", stay: "gần như đứng yên" }[now];
    if (s.guessFlow === now) { guessed(s, api, 1); say(s, `Em đoán đúng: nước ${way}! Bên ngoài nhạt hơn nên nước vào nhiều hơn ra. Nước đi qua màng như thế gọi là thẩm thấu.`, "good", 5); }
    else if (s.guessFlow !== "none") say(s, `Khác với em đoán: nước ${way}. Bên ngoài nhạt hơn nên nước vào nhiều hơn ra. Nước đi qua màng như thế gọi là thẩm thấu.`, "bad", 5);
    api.sync();
  }
  if (news === "burst") {
    s._burst = 0;
    const g2 = s.guessBurst, asked = !s._asked.burst && g2 !== "none" && s._acted.lab;
    s._asked.burst = true;
    if (asked && g2 === "rbc") { guessed(s, api, 2); say(s, `Em đoán đúng! ${explain(s)}`, "good", 20); }
    else if (asked) say(s, `Chỉ hồng cầu vỡ! Tế bào thực vật cũng hút nước, nhưng có thành cứng ép lại nên nước không vào thêm được nữa.`, "bad", 20);
    else say(s, explain(s), "bad", 20);
    api.sync();
  }
  if (news === "dead") { say(s, explain(s), "bad", 20); api.sync(); }
  if (s._burst >= 0) s._burst += dt;

  if (s._gasPending && !s._drops.length && !s._pip && gasEven(s)) {
    s._gasPending = false;
    say(s, "O₂ trong và ngoài tế bào đã đều nhau. Các hạt vẫn qua lại, chỉ là hai chiều bằng nhau.", "word", 8);
    api.emit("oxygen-even", { outside: gasOutside(s), blood: s.rbcBurst ? 0 : s.rbcGas / s.rbc, plant: s.plantGas / s.plant }, "result");
  }

  const busy = s._drops.length || (s._pip && s._pip.mode !== "back");
  s._calm = !busy && labStill(s) ? (s._calm ?? 0) + dt : 0;
  if (s._pending && s._calm > 0.35) {
    s._pending = false;
    const fresh = learn(s, tonicity(outside(s)));
    if (fresh && !s._say) say(s, explain(s), "word", 9);
    api.emit("cells-settled", { outside: outside(s), blood: s.rbcBurst ? 0 : s.rbc, plant: s.plant, burst: s.rbcBurst ? 1 : 0, dead: s.plantDead ? 1 : 0 }, "result");
    api.sync();
  }
  if (s._rescue && s._acted.lab && !s._won.lab && s._calm > 0.4 && labMet(s)) {
    s._asked.flow = true;
    learn(s, "iso");
    win(s, api, "lab");
    say(s, `Em cứu được cả hai! Nước ngoài giờ khoảng ${fmt(outside(s), 1)} %, gần bằng trong tế bào khỏe: đó là môi trường đẳng trương.`, "good", 7);
  }
}

function stepVeg(s, dt, api) {
  const news = stepKitchen(s, dt);
  if (news) { say(s, explain(s), "bad", 30); api.sync(); }
  if (!kitchenMet(s)) s._limpVeg = true;
  else if (s._limpVeg) { s._limpVeg = false; if (s._acted.kitchen) win(s, api, "kitchen"); }
  s._calmLeaf = leafStill(s) ? (s._calmLeaf ?? 0) + dt : 0;
  if (s._pendingLeaf && s._calmLeaf > 0.4) {
    s._pendingLeaf = false;
    learn(s, tonicity(basinStrength(s) ?? C_NORMAL));
    api.emit("vegetable-settled", { outside: basinStrength(s) ?? -1, volume: s.leaf, firmness: firmness(s.leaf) }, "result");
  }
  if (s._splash > 0) s._splash = Math.max(0, s._splash - dt * 1.4);
}
function stepBlood(s, dt, api) {
  const news = stepWard(s, dt);
  if (news === "burst") s._bloodT = 0;
  if (s._bloodT >= 0) s._bloodT += dt;
  if (s._quizWait > 0) s._quizWait -= dt;
  if (news === "done") {
    s._quizWait = 4.5; // time to read what happened before the doctor asks
    learn(s, tonicity(strength(s, s.bag)));
    api.emit("bag-tested", { concentration: strength(s, s.bag), volume: s.bloodBurst ? 0 : s.blood, burst: s.bloodBurst ? 1 : 0 }, "result");
    api.sync();
  }
}

// ---------- painting: the slide ----------
function paintNight(ctx, g) {
  const bg = ctx.createRadialGradient(g.w * 0.5, g.h * 0.36, 20, g.w * 0.5, g.h * 0.4, Math.max(g.w, g.h) * 0.75);
  bg.addColorStop(0, "#6a3f8c"); bg.addColorStop(0.55, "#432561"); bg.addColorStop(1, "#231238");
  ctx.fillStyle = bg; ctx.fillRect(0, 0, g.w, g.h);
  for (let i = 0; i < 16; i++) { // lamps out of focus behind the bench
    const r = (12 + rnd(i, 1) * 46) * (g.small ? 0.5 : 1);
    ctx.fillStyle = ["rgba(255,150,170,.10)", "rgba(120,220,230,.09)", "rgba(255,205,120,.09)"][i % 3];
    dot(ctx, rnd(i, 2) * g.w, rnd(i, 3) * g.h * 0.8, r); ctx.fill();
  }
}
/** The front of a shelf that carries bottles, bowls or bags. */
function paintShelf(ctx, g, top, bottom, line) {
  const y = g.rackY + (g.small ? 26 : 44);
  const w = ctx.createLinearGradient(0, y, 0, g.h);
  w.addColorStop(0, top); w.addColorStop(1, bottom);
  ctx.fillStyle = w; ctx.fillRect(0, y, g.w, g.h - y);
  ctx.fillStyle = line; ctx.fillRect(0, y, g.w, g.small ? 2 : 3);
}
function paintSlide(ctx, g) {
  paintNight(ctx, g);
  paintShelf(ctx, g, "#573473", "#2c1845", "#a77fce");
  const f = g.field;
  shade(ctx, 22, 8, "rgba(10,2,24,.55)");
  ctx.fillStyle = "#cfe6ee"; rr(ctx, f.x, f.y, f.w, f.h, g.small ? 12 : 22); ctx.fill(); unshade(ctx);
  const glass = ctx.createLinearGradient(f.x, f.y, f.x + f.w, f.y + f.h);
  glass.addColorStop(0, "#e9f6fa"); glass.addColorStop(0.5, "#bcd9e4"); glass.addColorStop(1, "#dbeef4");
  ctx.fillStyle = glass; ctx.fill();
  ctx.strokeStyle = "rgba(255,255,255,.95)"; ctx.lineWidth = g.small ? 1.5 : 2.5; ctx.stroke();
}
/** The drop of liquid: it grows when cells lose water, and its colour tells how salty it is. */
function drawLiquid(ctx, s, g) {
  const c = outside(s), q = 1 - 0.03 * clamp((10.8 - s.water) / 3, 0, 1), L = g.liquid, wob = 0.004 + (s._wob ?? 0) * 0.004;
  ctx.beginPath(); superPath(ctx, L.x, L.y, L.a * q, L.b * q, 5, wob, s._clock);
  ctx.strokeStyle = "rgba(20,60,90,.12)"; ctx.lineWidth = g.small ? 6 : 13; ctx.stroke(); ctx.lineWidth = g.small ? 4 : 8; ctx.stroke();
  const light = ctx.createRadialGradient(L.x, L.y - L.b * 0.1, L.b * 0.1, L.x, L.y, L.a);
  const t = c / 3.5, red = s._burst >= 0 ? 0.88 * (1 - Math.exp(-s._burst * 0.9)) : 0;
  light.addColorStop(0, blend(blend("#f2fdff", "#fdf6ff", t), "#ffe3df", red)); light.addColorStop(1, blend(blend("#93dbf3", "#dcc6ef", t), "#f3a7a2", red));
  ctx.fillStyle = light; ctx.fill();
  ctx.strokeStyle = "rgba(255,255,255,.9)"; ctx.lineWidth = g.small ? 2 : 4; ctx.stroke();
  ctx.strokeStyle = "rgba(60,130,170,.45)"; ctx.lineWidth = 1; ctx.stroke();
}
const OWN = 15; // solute dots drawn in a blood cell; everything else follows from it
/** Salt around the cells and solutes inside them, with the same number of dots per area for the same strength. */
function drawDots(ctx, s, g, dt) {
  const L = g.liquid, r = g.small ? 1.35 : 2.3;
  const perArea = OWN / (C_NORMAL * Math.PI * g.R * g.R);
  const want = Math.round(outside(s) * perArea * L.a * L.b * 3.7);
  const dots = (s._dots ??= []);
  if (s._dotKey !== `${g.w}x${g.h}`) { dots.length = 0; s._dotKey = `${g.w}x${g.h}`; s._last = null; }
  const first = dots.length === 0;
  for (let i = 0; dots.length < want && i < 400; i++) {
    const near = !first && s._last && s._run?.liquid !== "fresh", a = Math.random() * TAU, d = Math.sqrt(Math.random()) * g.R * 0.45;
    const p = near ? { x: s._last.x + d * Math.cos(a), y: s._last.y + d * Math.sin(a), a: first ? 1 : 0 } : { x: L.x + (Math.random() * 2 - 1) * L.a * 0.97, y: L.y + (Math.random() * 2 - 1) * L.b * 0.97, a: first ? 1 : 0 };
    p.vx = near ? Math.cos(a) * 60 : 0; p.vy = near ? Math.sin(a) * 60 : 0;
    dots.push(p);
  }
  if (dots.length > want) dots.splice(0, Math.max(1, Math.min(dots.length - want, 6)));
  const R = s.rbcBurst ? 0 : g.R * Math.sqrt(s.rbc) * 1.06 + r, pr = proto(s.plant), pa = g.plant.a * pr.k + r, pb = g.plant.b * pr.k + r;
  const speed = g.small ? 90 : 150, damp = Math.exp(-3 * dt);
  ctx.fillStyle = SALT; ctx.beginPath();
  for (const p of dots) {
    p.vx = p.vx * damp + (Math.random() - 0.5) * speed * Math.sqrt(dt) * 2; p.vy = p.vy * damp + (Math.random() - 0.5) * speed * Math.sqrt(dt) * 2;
    p.x += p.vx * dt; p.y += p.vy * dt; p.a = Math.min(1, p.a + dt * 3);
    const dx = p.x - g.rbc.x, dy = p.y - g.rbc.y, d = Math.hypot(dx, dy);
    if (d < R) { const k = R / (d || 1); p.x = g.rbc.x + (dx || R) * k; p.y = g.rbc.y + dy * k; }
    const ex = Math.abs((p.x - g.plant.x) / pa), ey = Math.abs((p.y - g.plant.y) / pb), e = ex ** pr.n + ey ** pr.n;
    if (e < 1) { const k = (1 / Math.max(e, 1e-6)) ** (1 / pr.n); p.x = g.plant.x + (p.x - g.plant.x || 0.01) * Math.min(k, 40); p.y = g.plant.y + (p.y - g.plant.y || 0.01) * Math.min(k, 40); }
    const u = Math.abs((p.x - L.x) / (L.a * 0.96)), v = Math.abs((p.y - L.y) / (L.b * 0.95)), out = u ** 5 + v ** 5;
    if (out > 1) { const k = out ** -0.2; p.x = L.x + (p.x - L.x) * k; p.y = L.y + (p.y - L.y) * k; }
    const q = r * p.a; ctx.moveTo(p.x + q, p.y); ctx.arc(p.x, p.y, q, 0, TAU);
  }
  ctx.fill();
}
const jit = (i, clock, k = 1) => [Math.sin(clock * (1.1 + rnd(i, 7)) + i * 2.4) * k, Math.cos(clock * (1.3 + rnd(i, 8)) + i * 1.7) * k];
/** The cell's own solutes: always the same number, crowded when water leaves, far apart when it comes in. */
function drawOwn(ctx, s, g) {
  const r = g.small ? 1.5 : 2.6, put = (n, at, fill) => { ctx.fillStyle = fill; ctx.beginPath(); for (let i = 0; i < n; i++) { const [x, y] = at(i); ctx.moveTo(x + r, y); ctx.arc(x, y, r, 0, TAU); } ctx.fill(); };
  if (!s.rbcBurst) {
    const R = g.R * Math.sqrt(s.rbc) * 0.8;
    put(OWN, i => { const a = i * 2.4 + 0.5, q = R * Math.sqrt((i + 1.5) / (OWN + 1)), [jx, jy] = jit(i, s._clock, R * 0.07); return [g.rbc.x + q * Math.cos(a) + jx, g.rbc.y + q * Math.sin(a) + jy]; }, "#ffe0a6");
  }
  const { k } = proto(s.plant), pa = g.plant.a * k * 0.7, pb = g.plant.b * k * 0.66, n = Math.round((OWN * 3.75 * g.plant.a * g.plant.b) / (Math.PI * g.R * g.R));
  put(n, i => { const [jx, jy] = jit(i + 40, s._clock, pb * 0.08); return [g.plant.x + (((i * 0.618) % 1) * 2 - 1) * pa + jx, g.plant.y + (((i + 0.5) / n) * 2 - 1) * pb + jy]; }, "#ffe0a6");
}
/** Oxygen: pairs of green balls; it slips through membranes, so every room fills to the same level. */
function drawGas(ctx, s, g) {
  if (s.gas + s.rbcGas + s.plantGas < 0.02) return;
  const L = g.liquid, r = g.small ? 1.5 : 2.6, per = 26 / (Math.PI * g.R * g.R);
  const pair = (x, y, i) => { const a = i + s._clock * 0.8, dx = Math.cos(a) * r * 0.75, dy = Math.sin(a) * r * 0.75; for (const q of [-1, 1]) { ctx.moveTo(x + q * dx + r, y + q * dy); ctx.arc(x + q * dx, y + q * dy, r, 0, TAU); } };
  ctx.beginPath();
  const n = Math.round(gasOutside(s) * per * L.a * L.b * 2.6);
  for (let i = 0; i < n; i++) {
    const [jx, jy] = jit(i + 90, s._clock * 0.7, g.R * 0.12), x = L.x + (rnd(i, 31) * 2 - 1) * L.a * 0.9 + jx, y = L.y + (rnd(i, 32) * 2 - 1) * L.b * 0.88 + jy;
    if (!s.rbcBurst && Math.hypot(x - g.rbc.x, y - g.rbc.y) < g.R * Math.sqrt(s.rbc) * 1.08) continue;
    if (inSuper({ x, y }, g.plant, g.plant.a, g.plant.b, 5)) continue;
    pair(x, y, i);
  }
  if (!s.rbcBurst) for (let i = 0, m = Math.round(s.rbcGas * 26); i < m; i++) { const [jx, jy] = jit(i + 9, s._clock, g.R * 0.06), q = g.R * Math.sqrt(s.rbc) * 0.8 * Math.sqrt(rnd(i, 41)), a = rnd(i, 42) * TAU; pair(g.rbc.x + q * Math.cos(a) + jx, g.rbc.y + q * Math.sin(a) + jy, i); }
  const { k } = proto(s.plant);
  for (let i = 0, m = Math.round((s.plantGas * 26 * 3.75 * g.plant.a * g.plant.b) / (Math.PI * g.R * g.R)); i < m; i++) { const [jx, jy] = jit(i + 60, s._clock, g.plant.b * 0.06); pair(g.plant.x + (rnd(i, 51) * 2 - 1) * g.plant.a * k * 0.76 + jx, g.plant.y + (rnd(i, 52) * 2 - 1) * g.plant.b * k * 0.74 + jy, i); }
  ctx.fillStyle = "#17b39d"; ctx.fill(); ctx.strokeStyle = "rgba(255,255,255,.7)"; ctx.lineWidth = 0.7; ctx.stroke();
}

function tagText(s, small) {
  const pc = v => `${fmt(v * 100, 0)} %`;
  const rbc = s.rbcBurst ? ["đã vỡ", WARN] : s.rbc > 1.45 ? [small ? "sắp vỡ!" : `nước ${pc(s.rbc)}: sắp vỡ!`, WARN] : look(s.rbc) === "ok" ? ["đủ nước, khỏe", GREEN] : [`nước: ${pc(s.rbc)}`, s.rbc < 1 ? WARN : IN];
  const left = DRY_TIME - s.plantDry;
  const plant = s.plantDead ? ["đã chết", WARN] : s.plantDry > 0 && s.plant < DRY ? [`${small ? "quá khô:" : "quá khô, còn"} ${fmt(left, 0)} s!`, WARN] : firmness(s.plant) > 0.25 ? [small ? "căng cứng" : "căng cứng, thành giữ lại", GREEN] : s.plant >= 0.95 ? ["đủ nước, khỏe", GREEN] : [`nước: ${pc(s.plant)}`, WARN];
  return { rbc, plant };
}
function drawTag(ctx, g, x, y, name, [text, color], own) {
  const a = g.small ? 11 : 14.5, b = g.small ? 10.5 : 13.5;
  setFont(ctx, b, 700); const w1 = ctx.measureText(text).width; setFont(ctx, a, 800); const w = Math.max(w1, ctx.measureText(name).width) + (g.small ? 17 : 32), h = g.small ? 27 : 40;
  const X = clamp(x - w / 2, g.field.x + 3, g.field.x + g.field.w - w - 3);
  ctx.fillStyle = "rgba(255,255,255,.88)"; rr(ctx, X, y, w, h, g.small ? 7 : 11); ctx.fill();
  const d = g.small ? 3 : 5; // the same coloured dot marks this cell on the ruler
  setFont(ctx, a, 800); const nw = ctx.measureText(name).width; ctx.fillStyle = own; dot(ctx, X + w / 2 - nw / 2 - d * 0.6, y + h * 0.29, d); ctx.fill();
  txt(ctx, name, X + w / 2 + d * 1.2, y + h * 0.29, { size: a, weight: 800, align: "center" });
  txt(ctx, text, X + w / 2, y + h * 0.71, { size: b, weight: 700, color, align: "center" });
}

/** Ruler of saltiness: the liquid outside and the inside of both cells on one line. */
const along = c => (c <= C_NORMAL ? (c / C_NORMAL) * 0.4 : 0.4 + ((c - C_NORMAL) / (MIX.max - C_NORMAL)) * 0.6);
function drawGauge(ctx, s, g) {
  const q = g.gauge, { small } = g, c = outside(s), X = v => q.x + 8 + along(clamp(v, 0, MIX.max)) * (q.w - 16);
  const y = q.y + (small ? 18 : 27), th = small ? 5 : 8;
  ctx.fillStyle = "rgba(255,255,255,.86)"; rr(ctx, q.x, q.y, q.w, q.h, small ? 8 : 13); ctx.fill();
  const track = ctx.createLinearGradient(X(0), 0, X(MIX.max), 0);
  track.addColorStop(0, "#6cc4f5"); track.addColorStop(0.4, "#8ed6b0"); track.addColorStop(1, "#f2a93b");
  ctx.fillStyle = track; rr(ctx, X(0), y - th / 2, X(MIX.max) - X(0), th, th / 2); ctx.fill();
  ctx.fillStyle = GREEN; ctx.fillRect(X(C_NORMAL) - 1, y - th * 0.9, 2, th * 1.8);
  const size = small ? 9.5 : 12.5, ty = q.y + (small ? 7.5 : 11), t = tonicity(c);
  // the words stay hidden until their effect has been seen
  const word = (known, name, x, here, align) => txt(ctx, known ? name : "?", x, ty, { size, weight: here ? 800 : 600, color: here && known ? INK : "#8c7aa3", align });
  word(s.knowHypo, "nhược trương", X(0), t === "hypo", "left");
  word(s.knowIso, "đẳng trương", X(C_NORMAL), t === "iso", "center");
  word(s.knowHyper, "ưu trương", X(MIX.max), t === "hyper", "right");
  if (small) return void pins();
  txt(ctx, "chấm đỏ, chấm tím: độ mặn bên trong hai tế bào", (X(C_NORMAL) + X(MIX.max)) / 2, ty, { size: 11.5, color: "#6b5a80", align: "center" });
  txt(ctx, "0 %", X(0), q.y + 42, { size: 9.5, color: "#7a6b90" }); txt(ctx, "0,9 %", X(C_NORMAL), q.y + 42, { size: 9.5, weight: 700, color: GREEN, align: "center" }); txt(ctx, "3,5 %", X(MIX.max), q.y + 42, { size: 9.5, color: "#7a6b90", align: "right" });
  pins();
  function pins() {
    const pin = (v, color, r) => { dot(ctx, X(v), y, r); ctx.fillStyle = color; ctx.fill(); ctx.strokeStyle = "#fff"; ctx.lineWidth = small ? 1.4 : 2; ctx.stroke(); };
    if (!s.rbcBurst) pin(inside(s.rbc), "#d92f3d", small ? 5.5 : 8);
    if (!s.plantDead) pin(inside(s.plant), "#7a3fb8", small ? 4 : 5.5);
    const text = small ? `ngoài ${fmt(c, 1)} %` : `Nước ngoài ${fmt(c, 2)} %`; setFont(ctx, small ? 10 : 13, 800);
    const w = ctx.measureText(text).width + (small ? 10 : 16), h = small ? 13 : 20, x = clamp(X(c) - w / 2, q.x + 2, q.x + q.w - w - 2), yy = y + (small ? 4 : 8);
    ctx.fillStyle = INK; ctx.beginPath(); ctx.moveTo(X(c), y - 1); ctx.lineTo(X(c) + 5, yy + 1); ctx.lineTo(X(c) - 5, yy + 1); ctx.closePath(); ctx.fill();
    rr(ctx, x, yy, w, h, h / 2); ctx.fill(); txt(ctx, text, x + w / 2, yy + h / 2 + 0.5, { size: small ? 10 : 13, weight: 800, color: "#fff", align: "center" });
  }
}

// ---------- painting: the magnifier ----------
function paintMembrane(ctx, r) { // two rows of lipids with three channels, 2r wide, 0.56r high
  const y = r * 0.28, step = r * 0.105, head = r * 0.042;
  const inPore = x => [-0.52, 0, 0.52].some(c => Math.abs(x / r - 1 - c) < 0.13);
  for (let x = step / 2; x < 2 * r; x += step) {
    if (inPore(x)) continue;
    for (const side of [-1, 1]) {
      ctx.strokeStyle = "#e0a63f"; ctx.lineWidth = Math.max(0.8, r * 0.014); ctx.lineCap = "round";
      for (const q of [-1, 1]) { ctx.beginPath(); ctx.moveTo(x + q * head * 0.5, y + side * r * 0.1); ctx.quadraticCurveTo(x + q * head * 1.1, y + side * r * 0.06, x + q * head * 0.4, y + side * r * 0.012); ctx.stroke(); }
      const h = ctx.createRadialGradient(x - head * 0.3, y + side * r * 0.125 - head * 0.3, 0, x, y + side * r * 0.125, head * 1.15);
      h.addColorStop(0, "#ffe9b8"); h.addColorStop(1, "#e59a2f"); ctx.fillStyle = h; dot(ctx, x, y + side * r * 0.125, head * 1.08); ctx.fill();
    }
  }
  for (const c of [-0.52, 0, 0.52]) {
    const x = r * (1 + c);
    for (const side of [-1, 1]) { // one half of a channel protein
      const p = ctx.createLinearGradient(x + side * r * 0.03, 0, x + side * r * 0.13, 0);
      p.addColorStop(0, "#1c7f78"); p.addColorStop(0.55, "#3fc1b0"); p.addColorStop(1, "#1f8f86");
      ctx.fillStyle = p; ctx.beginPath();
      ctx.moveTo(x + side * r * 0.065, y - r * 0.2); ctx.quadraticCurveTo(x + side * r * 0.15, y - r * 0.2, x + side * r * 0.135, y); ctx.quadraticCurveTo(x + side * r * 0.15, y + r * 0.2, x + side * r * 0.065, y + r * 0.2);
      ctx.quadraticCurveTo(x + side * r * 0.025, y, x + side * r * 0.065, y - r * 0.2); ctx.fill();
      ctx.strokeStyle = "rgba(8,70,66,.6)"; ctx.lineWidth = Math.max(0.7, r * 0.01); ctx.stroke();
    }
  }
}
function paintWater(ctx, r, color) { // one molecule, sprite 4r × 4r
  ctx.fillStyle = "#fff"; ctx.strokeStyle = color; ctx.lineWidth = r * 0.24;
  for (const q of [-1, 1]) { dot(ctx, 2 * r + q * r * 0.78, 2 * r + r * 0.62, r * 0.5); ctx.fill(); ctx.stroke(); }
  const b = ctx.createRadialGradient(r * 1.7, r * 1.6, 0, 2 * r, 2 * r, r); b.addColorStop(0, "#fff"); b.addColorStop(0.35, color); b.addColorStop(1, color);
  ctx.fillStyle = b; dot(ctx, 2 * r, 2 * r, r); ctx.fill();
}
const CHANNELS = [-0.52, 0, 0.52];
/**
 * Molecules in the magnifier. Crossings are released at exactly the rates of model.traffic(), so what is
 * seen going through the channels is the computed flow. Everything else only jostles.
 */
function runLens(s, dt) {
  const kind = s.lens, v = s[kind], c = outside(s), gone = kind === "rbc" ? s.rbcBurst : s.plantDead;
  const L = (s._lens ??= { cross: [], in: 0.4, out: 0.9, gin: 0, gout: 0, n: 0, kind });
  if (L.kind !== kind) { L.cross = []; L.kind = kind; }
  const t = traffic(kind, v, c);
  if (!gone) {
    for (const dir of ["in", "out"]) {
      L[dir] += t[dir] * dt;
      while (L[dir] >= 1) { L[dir]--; L.n++; L.cross.push({ dir, t: 0, ch: CHANNELS[Math.floor(rnd(L.n, 3) * 3)], a: (rnd(L.n, 5) - 0.5) * 1.1, b: (rnd(L.n, 6) - 0.5) * 1.1, d: 0.5 + rnd(L.n, 8) * 0.35 }); }
    }
    const cg = [gasOutside(s), s[`${kind}Gas`] / v];
    L.gin += cg[0] * 6 * dt; L.gout += cg[1] * 6 * dt;
    for (const [key, dir] of [["gin", "in"], ["gout", "out"]]) while (L[key] >= 1) { L[key]--; L.n++; const ch = [-0.72, -0.27, 0.27, 0.72][Math.floor(rnd(L.n, 3) * 4)]; L.cross.push({ dir, gas: true, t: 0, ch, a: (rnd(L.n, 5) - 0.5) * 0.7, b: (rnd(L.n, 6) - 0.5) * 0.7, d: 0.6 }); }
  }
  for (const m of L.cross) m.t += dt / 1.5;
  L.cross = L.cross.filter(m => m.t < 1);
}
function drawLens(ctx, s, g) {
  const { x, y, r } = g.lens, kind = s.lens, v = s[kind], c = outside(s), clock = s._clock, gone = kind === "rbc" ? s.rbcBurst : s.plantDead;
  const at = aim(s, g), zoom = s._zoom;
  if (zoom > 0.02) { ctx.fillStyle = `rgba(30,12,50,${0.5 * zoom})`; rr(ctx, g.field.x, g.field.y, g.field.w, g.field.h, 14); ctx.fill(); }
  else { // beam from the ring on the membrane to the lens
    const d = Math.hypot(x - at.x, y - at.y), a = Math.atan2(y - at.y, x - at.x), ring = g.small ? 9 : 15;
    ctx.fillStyle = "rgba(58,26,92,.16)"; ctx.beginPath();
    ctx.moveTo(at.x + ring * Math.cos(a - Math.PI / 2), at.y + ring * Math.sin(a - Math.PI / 2));
    const w = Math.asin(clamp((r - ring) / Math.max(d, r), 0, 0.98));
    ctx.lineTo(x + r * Math.cos(a - Math.PI / 2 - w * 0.6), y + r * Math.sin(a - Math.PI / 2 - w * 0.6)); ctx.lineTo(x + r * Math.cos(a + Math.PI / 2 + w * 0.6), y + r * Math.sin(a + Math.PI / 2 + w * 0.6));
    ctx.lineTo(at.x + ring * Math.cos(a + Math.PI / 2), at.y + ring * Math.sin(a + Math.PI / 2)); ctx.closePath(); ctx.fill();
  }
  ctx.save();
  halo(ctx, () => dot(ctx, x, y + r * 0.03, r * 1.07), r * 0.1); ctx.fillStyle = "#3a1f57"; dot(ctx, x, y, r + r * 0.075); ctx.fill();
  dot(ctx, x, y, r); ctx.clip();
  ctx.fillStyle = blend("#d9f1fb", "#efe6fb", c / 3.5); ctx.fillRect(x - r, y - r, 2 * r, r);
  ctx.fillStyle = gone ? "#f3cfc4" : kind === "rbc" ? "#ffd3cd" : "#e8daf8"; ctx.fillRect(x - r, y, 2 * r, r);
  // cell wall of the plant cell: pressed against the membrane, or left behind when it shrinks
  if (kind === "plant") {
    const gap = r * (0.2 + clamp((1 - v) * 0.6, 0, 0.3)), th = r * 0.3;
    ctx.fillStyle = "#a9d163"; ctx.fillRect(x - r, y - gap - th, 2 * r, th);
    ctx.strokeStyle = "rgba(76,122,36,.6)"; ctx.lineWidth = Math.max(1, r * 0.022);
    for (let i = -8; i < 9; i++) { ctx.beginPath(); ctx.moveTo(x + i * r * 0.16, y - gap - th); ctx.lineTo(x + (i + 1.6) * r * 0.16, y - gap); ctx.moveTo(x + (i + 1.6) * r * 0.16, y - gap - th); ctx.lineTo(x + i * r * 0.16, y - gap); ctx.stroke(); }
  }
  const mr = Math.max(2.1, r * 0.043);
  const water = still(ctx, "water", 32, 32, q => paintWater(q, 8, "#3b8fe6"));
  const goIn = still(ctx, "in", 32, 32, q => paintWater(q, 8, IN)), goOut = still(ctx, "out", 32, 32, q => paintWater(q, 8, OUT));
  const sprite = (img, px, py, rot) => { ctx.save(); ctx.translate(px, py); ctx.rotate(rot); ctx.drawImage(img, -mr * 2, -mr * 2, mr * 4, mr * 4); ctx.restore(); };
  // jostling molecules: free water on each side as in the model, solutes that never cross
  const crowd = (n, salt, side, fill, size) => {
    for (let i = 0; i < n; i++) {
      const [jx, jy] = jit(i + side * 50 + salt * 100, clock * (salt ? 1 : 1.8), r * 0.07);
      const u = ((i * 0.7549 + 0.63 + salt * 0.31 + side * 0.11) % 1) * 1.86 - 0.93, h = 0.27 + ((i * 0.5698 + 0.4 + salt * 0.45 + side * 0.17) % 1) * 0.62;
      const px = x + u * r + jx, py = y + side * (h * r + jy * 0.6);
      if (!salt) sprite(water, px, py, i + clock * (0.6 + rnd(i, 4)));
      else { ctx.fillStyle = fill; dot(ctx, px, py, size); ctx.fill(); ctx.strokeStyle = "rgba(90,50,0,.35)"; ctx.lineWidth = 1; ctx.stroke(); }
    }
  };
  const free = traffic(kind, v, c);
  crowd(Math.round(2.2 * free.in), 0, -1);
  crowd(Math.round(2.2 * Math.min(free.out, 10)), 0, 1);
  crowd(Math.round(c * 6.5), 1, -1, "#f3b62c", r * 0.052);
  crowd(Math.round(inside(v) * 5), 1, 1, kind === "rbc" ? "#f0835a" : "#b06fe0", r * 0.072);
  const gas = (px, py, a) => { ctx.fillStyle = "#17b39d"; ctx.strokeStyle = "#0a6f61"; ctx.lineWidth = 0.8; for (const q of [-1, 1]) { dot(ctx, px + q * mr * 0.75 * Math.cos(a), py + q * mr * 0.75 * Math.sin(a), mr); ctx.fill(); ctx.stroke(); } };
  const lipid = still(ctx, "membrane", 340, 96, q => paintMembrane(q, 170));
  if (!gone) ctx.drawImage(lipid, x - r, y - r * 0.28, 2 * r, r * 0.565);
  else for (const side of [-1, 1]) { // torn: two loose ends
    ctx.save(); ctx.translate(x + side * r * 0.62, y + r * 0.16); ctx.rotate(side * -0.55);
    ctx.drawImage(lipid, 0, 0, lipid.width * 0.36, lipid.height, -r * 0.36, -r * 0.28, r * 0.72, r * 0.565); ctx.restore();
  }
  for (const m of s._lens?.cross ?? []) {
    const sg = m.dir === "in" ? 1 : -1, t = m.t, px0 = m.ch + m.a, px1 = m.ch + m.b;
    let u, h; // approach the pore, slip through, wander off
    if (t < 0.4) { const q = ease(t / 0.4); u = mixv(px0, m.ch, q); h = mixv(-m.d, -0.22, q); } else if (t < 0.6) { u = m.ch; h = mixv(-0.22, 0.22, (t - 0.4) / 0.2); } else { const q = ease((t - 0.6) / 0.4); u = mixv(m.ch, px1, q); h = mixv(0.22, m.d, q); }
    const px = x + u * r, py = y + sg * h * r;
    ctx.globalAlpha = clamp(Math.min(t / 0.12, (1 - t) / 0.15), 0, 1);
    if (m.gas) gas(px, py, m.a * 9 + clock);
    else {
      if (t > 0.25 && t < 0.8) { ctx.strokeStyle = m.dir === "in" ? IN : OUT; ctx.globalAlpha *= 0.45; ctx.lineWidth = mr * 1.1; ctx.lineCap = "round"; ctx.beginPath(); ctx.moveTo(px, py - sg * mr * 1.6); ctx.lineTo(px, py - sg * mr * 5); ctx.stroke(); ctx.globalAlpha /= 0.45; }
      sprite(m.dir === "in" ? goIn : goOut, px, py, m.a * 6 + clock * 2);
    }
    ctx.globalAlpha = 1;
  }
  const gs = Math.max(9, r * 0.13);
  if (kind === "plant") txt(ctx, "thành tế bào", x, y - r * (0.35 + clamp((1 - v) * 0.6, 0, 0.3)), { size: clamp(r * 0.12, 8.5, 18), weight: 800, color: "#365c14", align: "center", halo: "rgba(230,246,200,.92)" });
  txt(ctx, "ngoài", x, y - r * 0.86, { size: gs, weight: 800, color: "#24506b", align: "center", halo: "rgba(255,255,255,.85)" });
  txt(ctx, gone ? "màng hỏng" : r < 80 ? "trong" : kind === "rbc" ? "trong hồng cầu" : "trong tế bào", x, y + r * 0.84, { size: gs, weight: 800, color: kind === "rbc" ? "#9c1f2d" : "#5a2a94", align: "center", halo: "rgba(255,255,255,.85)" });
  ctx.restore();
  ctx.strokeStyle = "#d9c3ee"; ctx.lineWidth = Math.max(1.2, r * 0.02); dot(ctx, x, y, r + r * 0.035); ctx.stroke();
  ctx.strokeStyle = "rgba(255,255,255,.75)"; ctx.lineWidth = r * 0.03; ctx.lineCap = "round"; ctx.beginPath(); ctx.arc(x, y, r * 0.93, 1.1 * Math.PI, 1.32 * Math.PI); ctx.stroke();
  // the two directions, as numbers
  const t = traffic(kind, v, c), big = g.small && zoom < 0.5 ? 10.5 : 14;
  const badge = (side, text, n, color) => {
    const label = gone ? `${text} –` : `${text} ${fmt(n, 1)}${big > 12 ? "/giây" : ""}`; setFont(ctx, big, 800);
    const w = ctx.measureText(label).width + big * 1.9, h = big * 1.7, bx = x + side * (r * 0.98) - w / 2, by = y + r * 0.42;
    shade(ctx, 4, 1); ctx.fillStyle = color; rr(ctx, bx, by, w, h, h / 2); ctx.fill(); unshade(ctx);
    const ax = bx + big * 0.75, ay = by + h / 2, up = text === "ra" ? -1 : 1, q = big * 0.3;
    ctx.fillStyle = "#fff"; ctx.beginPath(); ctx.moveTo(ax - q, ay - up * q * 0.7); ctx.lineTo(ax + q, ay - up * q * 0.7); ctx.lineTo(ax, ay + up * q); ctx.closePath(); ctx.fill();
    txt(ctx, label, bx + big * 1.35, by + h / 2 + 0.5, { size: big, weight: 800, color: "#fff" });
  };
  badge(-1, "vào", t.in, IN); badge(1, "ra", t.out, OUT);
  if (zoom > 0.9) txt(ctx, "Chạm để thu nhỏ", g.field.x + g.field.w - (g.small ? 8 : 20), g.bottom - (g.small ? 12 : 24), { size: g.small ? 11 : 15, weight: 700, color: "#fff", align: "right" });
  // the ring that can be dragged onto the other cell
  if (zoom < 0.05) {
    const d = s._drag?.kind === "ring" && s._drag.moved ? s._drag : at, q = g.small ? 9 : 15, hot = s._hover === "ring" || d === s._drag;
    ctx.strokeStyle = "rgba(255,255,255,.95)"; ctx.lineWidth = g.small ? 5 : 7; dot(ctx, d.x, d.y, q); ctx.stroke();
    ctx.strokeStyle = hot ? "#7b2fd0" : "#3a1f57"; ctx.lineWidth = g.small ? 2.6 : 4; ctx.stroke();
    ctx.lineCap = "round"; ctx.lineWidth = g.small ? 3.4 : 5.5; ctx.beginPath(); ctx.moveTo(d.x + q * 0.75, d.y - q * 0.75); ctx.lineTo(d.x + q * 1.55, d.y - q * 1.55); ctx.stroke();
  }
}

// ---------- painting: bottles and pipettes ----------
function drawPipette(ctx, x, y, k, liquid, squeeze, full = 1) { // x, y: middle of the rubber bulb; the tip is 104·k lower
  const q = LIQ[liquid];
  ctx.save(); ctx.translate(x, y); ctx.scale(k, k);
  shade(ctx, 7, 3);
  ctx.fillStyle = "rgba(235,248,255,.9)"; ctx.beginPath(); ctx.moveTo(-6, 18); ctx.lineTo(6, 18); ctx.lineTo(6, 74); ctx.lineTo(2, 88); ctx.lineTo(1.6, 104); ctx.lineTo(-1.6, 104); ctx.lineTo(-2, 88); ctx.lineTo(-6, 74); ctx.closePath(); ctx.fill(); unshade(ctx);
  ctx.save(); ctx.clip(); ctx.fillStyle = liquid === "fresh" ? "#8fcbff" : liquid === "iso" ? "#9bdcbc" : liquid === "gas" ? "#7fe0cf" : "#ffc877"; ctx.fillRect(-7, 104 - 74 * full, 14, 80); ctx.restore();
  ctx.strokeStyle = "rgba(50,80,120,.75)"; ctx.lineWidth = 1.2; ctx.stroke();
  ctx.fillStyle = "rgba(255,255,255,.8)"; ctx.fillRect(-3.6, 24, 1.8, 46);
  const w = 10 - squeeze * 3, b = ctx.createLinearGradient(-w, 0, w, 0); b.addColorStop(0, q.cap); b.addColorStop(0.35, "#fff"); b.addColorStop(0.5, q.cap); b.addColorStop(1, q.dark);
  ctx.fillStyle = b; rr(ctx, -w, -20, w * 2, 36, 9); ctx.fill(); ctx.fillStyle = q.dark; rr(ctx, -9, 13, 18, 7, 2.5); ctx.fill();
  ctx.restore();
}
function drawBottles(ctx, s, g) {
  const { small } = g;
  for (const slot of g.slots) {
    const id = slot.id, q = LIQ[id], out = s._pip?.liquid === id, hot = s._hover === `pip-${id}`, k = small ? 0.5 : 0.92;
    const bw = small ? 52 : 88, bh = small ? 34 : 60, by = g.rackY + g.rackH - bh - (small ? 27 : 42), cx = slot.cx;
    // the pipette that is wanted next bobs up and down
    const wanted = id === "fresh" && !s._pip && !s._acted.lab && question(s) === "flow" && s.guessFlow !== "none", lift = hot ? 6 : wanted ? 6 + 6 * Math.sin(s._clock * 5) : 0;
    if (!out) { ctx.save(); ctx.beginPath(); ctx.rect(slot.x, 0, slot.w, by + bh - 4); ctx.clip(); drawPipette(ctx, cx, by - (small ? 7 : 12) - lift * (small ? 0.6 : 1), k, id, 0); ctx.restore(); }
    shade(ctx, 8, 3, "rgba(10,2,24,.45)");
    const glass = ctx.createLinearGradient(cx - bw / 2, 0, cx + bw / 2, 0);
    glass.addColorStop(0, blend(q.body, "#7fa8c4", 0.45)); glass.addColorStop(0.22, "#fff"); glass.addColorStop(0.5, q.body); glass.addColorStop(1, blend(q.body, "#5c86a6", 0.5));
    ctx.fillStyle = glass; rr(ctx, cx - bw / 2, by, bw, bh, small ? 8 : 13); ctx.fill(); unshade(ctx);
    ctx.fillStyle = q.dark; rr(ctx, cx - bw * 0.26, by - (small ? 5 : 8), bw * 0.52, small ? 8 : 12, 3); ctx.fill();
    if (id === "gas") { ctx.fillStyle = "rgba(23,179,157,.75)"; for (let i = 0; i < 9; i++) { dot(ctx, cx + (rnd(i, 1) - 0.5) * bw * 0.8, by + bh - ((s._clock * (6 + rnd(i, 2) * 8) + rnd(i, 3) * bh) % (bh * 0.85)) - 3, small ? 1.3 : 2.4); ctx.fill(); } }
    if (id === "iso" || id === "mix") { ctx.fillStyle = SALT; for (let i = 0, n = Math.round(strength(s, id) * (small ? 5 : 8)); i < n; i++) { dot(ctx, cx + (rnd(i, 4) - 0.5) * bw * 0.84, by + bh * (0.18 + rnd(i, 5) * 0.74), small ? 1.1 : 1.9); ctx.fill(); } }
    const lh = small ? 17 : 24, ly = by + bh * 0.5 - lh / 2;
    ctx.fillStyle = "rgba(255,255,255,.95)"; rr(ctx, cx - bw * 0.44, ly, bw * 0.88, lh, 4); ctx.fill();
    txt(ctx, id === "mix" ? `${fmt(s.mix, 1)} %` : id === "gas" ? "O₂" : q.tag, cx, ly + lh / 2 + 0.5, { size: small ? 11.5 : 16, weight: 800, color: q.dark, align: "center" });
    txt(ctx, q.name, cx, g.rackY + g.rackH - (small ? 14 : 24), { size: small ? 11 : 15, weight: 700, color: "#fff", align: "center", max: id === "mix" ? slot.w - (small ? 48 : 76) : slot.w - 6 });
  }
}
/** Where the pipette is on its own way out and back. */
function autoPlace(s, g) {
  const p = s._pip, reach = g.small ? 46 : 104, slot = g.slots.find(q => q.id === p.liquid), k = g.small ? 0.5 : 0.92;
  const home = { x: slot.cx, y: g.rackY + g.rackH - (g.small ? 34 + 27 + 7 : 60 + 42 + 12) }, there = { x: g.spot.x, y: g.spot.y - (g.small ? 16 : 34) - reach };
  if (p.mode === "hand") return { x: p.x, y: p.y, k: g.small ? 0.46 : 1 };
  const from = p.mode === "back" ? { x: p.x ?? there.x, y: p.y ?? there.y } : home, to = p.mode === "back" ? home : there, q = ease(p.t / 0.3);
  return { x: mixv(from.x, to.x, q), y: mixv(from.y, to.y, q) - Math.sin(Math.PI * q) * 20, k: mixv(p.mode === "back" ? 1 : k, p.mode === "back" ? k : g.small ? 0.46 : 1, q) };
}

function drawLab(ctx, s, g, dt) {
  ctx.drawImage(still(ctx, `slide${g.w}x${g.h}`, g.w, g.h, q => paintSlide(q, g)), 0, 0, g.w, g.h);
  drawLiquid(ctx, s, g);
  drawDots(ctx, s, g, dt);
  // paper that soaks up what the slide cannot hold
  const f = g.field, pw = g.small ? 11 : 26, py = f.y + f.h * (g.small ? 0.6 : 0.66), ph = f.h * (g.small ? 0.2 : 0.2);
  ctx.fillStyle = "#fffdf6"; shade(ctx, 5, 1); ctx.beginPath(); ctx.moveTo(f.x + f.w + 4, py); for (let i = 0; i <= 8; i++) ctx.lineTo(f.x + f.w - pw + (i % 2) * 2.5, py + (i / 8) * ph); ctx.lineTo(f.x + f.w + 4, py + ph); ctx.closePath(); ctx.fill(); unshade(ctx);
  ctx.fillStyle = "rgba(120,190,225,.55)"; ctx.fillRect(f.x + f.w - pw, py + 3, pw * clamp((s.water - 9) * 0.7, 0.15, 0.8), ph - 6);
  if (!g.small) { ctx.save(); ctx.translate(f.x + f.w - pw / 2 + 4, py + ph / 2); ctx.rotate(-Math.PI / 2); txt(ctx, "giấy thấm", 0, 0, { size: 11, weight: 700, color: "#7a6b90", align: "center" }); ctx.restore(); }

  const clock = s._clock, wob = (s._wob ?? 0) * 0.02, mood = s.faces ? 1 : 0;
  // how big a healthy blood cell is: the size to bring it back to
  if (!s.rbcBurst && look(s.rbc) !== "ok") { ctx.strokeStyle = "rgba(160,30,50,.55)"; ctx.lineWidth = g.small ? 1.2 : 2; ctx.setLineDash([g.small ? 4 : 7, g.small ? 4 : 6]); dot(ctx, g.rbc.x, g.rbc.y, g.R); ctx.stroke(); ctx.setLineDash([]); }
  const pop = 1 - 0.25 * (s._pop ?? 0);
  drawPlant(ctx, g.plant.x, g.plant.y, g.plant.a * pop, g.plant.b * pop, s.plant, { clock, wob, dead: s.plantDead, mood: mood && (s.plantDead ? "dead" : s.plant < 0.9 ? "dry" : "ok") });
  drawRbc(ctx, g.rbc.x, g.rbc.y, g.R * pop, s.rbc, { clock, wob, burst: s._burst, mood: mood && (s.rbc < 0.9 ? "dry" : s.rbc > 1.3 ? "full" : "ok") });
  drawOwn(ctx, s, g);
  drawGas(ctx, s, g);
  const drop = g.small ? 4 : 8;
  if (!s.rbcBurst) drawNet(ctx, labFlow(s, "rbc"), clock, drop, (a, q) => [g.rbc.x + g.R * Math.sqrt(s.rbc) * q * Math.cos(a), g.rbc.y + g.R * Math.sqrt(s.rbc) * q * Math.sin(a), a]);
  const pr = proto(s.plant);
  drawNet(ctx, labFlow(s, "plant"), clock, drop, (a, q) => { const [u, v] = superPoint(a, 3); return [g.plant.x + g.plant.a * pr.k * u * mixv(1, q, 0.75), g.plant.y + g.plant.b * pr.k * v * q, Math.atan2(v * 1.2, u)]; });
  for (const q of s._rings) { ctx.strokeStyle = `rgba(255,255,255,${0.9 * (1 - q.t)})`; ctx.lineWidth = g.small ? 1.5 : 3; for (const w of [1, 0.55]) { dot(ctx, q.x, q.y, (g.small ? 24 : 52) * q.t * w + 2, (g.small ? 17 : 38) * q.t * w + 1.5); ctx.stroke(); } }
  const tags = tagText(s, g.small), big = g.R * (g.small ? 1.36 : 1.36);
  drawTag(ctx, g, g.rbc.x, g.rbc.y + big + (g.small ? 1 : 6), "Hồng cầu", tags.rbc, "#d92f3d");
  drawTag(ctx, g, g.plant.x, g.plant.y + g.plant.b * 1.2 + (g.small ? 6 : 14), "Tế bào thực vật", tags.plant, "#7a3fb8");
  if (!g.small || !buttons(s, g).some(b => b.set)) drawGauge(ctx, s, g);
  drawLens(ctx, s, g);
  drawBottles(ctx, s, g);
  for (const d of s._drops) { const q = d.t * d.t; dropPath(ctx, d.x, mixv(d.y0, d.y, q), (g.small ? 4.4 : 8.5) * (1 - 0.25 * d.t)); ctx.fillStyle = { fresh: "#4aa8ff", iso: "#35b98f", mix: "#f0962e", gas: "#17b39d" }[d.liquid]; ctx.fill(); ctx.strokeStyle = "#fff"; ctx.lineWidth = 1.3; ctx.stroke(); }
  if (s._pip) { const p = autoPlace(s, g); drawPipette(ctx, p.x, p.y, p.k, s._pip.liquid, s._pip.sq ?? 0); }
}

// ---------- painting: the kitchen ----------
function paintKitchen(ctx, g) {
  const { w, h, small, field: f } = g, k = small ? 0.5 : 1, counter = f.y + f.h * 0.62;
  const wall = ctx.createLinearGradient(0, 0, 0, counter);
  wall.addColorStop(0, "#fde9c9"); wall.addColorStop(1, "#f7cfa0");
  ctx.fillStyle = wall; ctx.fillRect(0, 0, w, counter);
  const t = 62 * k; // tiles
  for (let y = counter - t, row = 0; y > -t; y -= t, row++) for (let x = -t / 2, i = 0; x < w; x += t, i++) {
    ctx.fillStyle = (row + i) % 5 === 0 && row < 3 ? "rgba(214,98,66,.24)" : (row * 3 + i) % 7 === 0 && row < 3 ? "rgba(30,130,120,.20)" : "rgba(255,255,255,.28)";
    rr(ctx, x + 1.5, y + 1.5, t - 3, t - 3, 5 * k); ctx.fill();
  }
  // sun through the window
  const sun = ctx.createRadialGradient(w * 0.12, f.y, 10, w * 0.12, f.y, w * 0.6);
  sun.addColorStop(0, "rgba(255,250,215,.95)"); sun.addColorStop(1, "rgba(255,250,215,0)"); ctx.fillStyle = sun; ctx.fillRect(0, 0, w, counter);
  const wood = ctx.createLinearGradient(0, counter, 0, h);
  wood.addColorStop(0, "#d58a4a"); wood.addColorStop(0.1, "#c0723a"); wood.addColorStop(1, "#8a4a22");
  ctx.fillStyle = wood; ctx.fillRect(0, counter, w, h - counter);
  ctx.strokeStyle = "rgba(90,40,10,.16)"; ctx.lineWidth = 1.5;
  for (let i = 0; i < 16; i++) { const y = counter + 10 * k + (i / 16) * (h - counter); ctx.beginPath(); ctx.moveTo(0, y); ctx.bezierCurveTo(w * 0.3, y + 9 * k * (rnd(i, 1) - 0.5), w * 0.6, y - 12 * k * (rnd(i, 2) - 0.5), w, y + 4 * k); ctx.stroke(); }
  ctx.fillStyle = "rgba(255,240,210,.55)"; ctx.fillRect(0, counter, w, 3 * k);
  // cutting board
  const b = g.board, bw = small ? 84 : 178, bh = small ? 17 : 40;
  ctx.fillStyle = "rgba(60,20,0,.25)"; dot(ctx, b.x, b.y + bh * 0.6, bw * 1.04, bh); ctx.fill();
  ctx.fillStyle = "#b9783f"; dot(ctx, b.x, b.y + 5 * k, bw, bh); ctx.fill();
  const top = ctx.createLinearGradient(0, b.y - bh, 0, b.y + bh); top.addColorStop(0, "#f4cf95"); top.addColorStop(1, "#e2ab69"); ctx.fillStyle = top; dot(ctx, b.x, b.y, bw, bh); ctx.fill();
  ctx.strokeStyle = "rgba(160,100,40,.35)"; ctx.lineWidth = 1.2; for (const q of [0.8, 0.55, 0.3]) { dot(ctx, b.x, b.y, bw * q, bh * q); ctx.stroke(); }
}
// one leaf each: lean from upright, length, width
const LEAVES = [[-1.0, 88, 20], [1.0, 86, 20], [-0.68, 104, 23], [0.7, 102, 23], [-0.36, 116, 25], [0.4, 114, 25], [0.04, 120, 25]];
function drawVeg(ctx, x, y, k, limp, dead, clock) {
  ctx.save(); ctx.translate(x, y); ctx.scale(k, k);
  LEAVES.forEach(([lean, len, wide], i) => {
    const side = lean < 0 ? -1 : 1, sway = Math.sin(clock * 1.3 + i) * 0.02 * (1 - limp), pts = [];
    let px = lean * 9, py = 0;
    for (let j = 0; j <= 14; j++) { // the midrib bends more and more towards its tip when the leaf is limp
      const t = j / 14, a = lean * (0.62 + 0.38 * t) + sway * t * 3 + side * limp * (2.45 - Math.abs(lean) * 0.6) * (0.82 + 0.34 * rnd(i, 9)) * t ** 1.25;
      pts.push([px, Math.min(py, 6), a]);
      px += (Math.sin(a) * len) / 14; py -= (Math.cos(a) * len) / 14;
    }
    const band = (from, to, width, fill) => {
      const L = [], R = [];
      for (let j = from; j <= to; j++) { const [qx, qy, a] = pts[j], q = width((j - from) / (to - from)); L.push([qx - Math.cos(a) * q, qy - Math.sin(a) * q]); R.unshift([qx + Math.cos(a) * q, qy + Math.sin(a) * q]); }
      ctx.beginPath(); [...L, ...R].forEach(([a, b], j) => ctx[j ? "lineTo" : "moveTo"](a, b)); ctx.closePath(); ctx.fillStyle = fill; ctx.fill();
    };
    const tint = (fresh, old, gone) => (dead ? gone : blend(fresh, old, clamp((limp - 0.15) * 1.25, 0, 1)));
    band(4, 14, t => wide * (1 - limp * 0.22) * Math.sin(Math.PI * Math.min(1, 0.08 + t * 0.92)) ** 0.62 + 0.6, tint(i % 2 ? "#3f9f3c" : "#358f38", "#93a052", "#7d7440"));
    ctx.strokeStyle = "rgba(20,70,20,.35)"; ctx.lineWidth = 1; ctx.stroke();
    band(6, 14, t => wide * 0.5 * (1 - limp * 0.22) * Math.sin(Math.PI * Math.min(1, 0.1 + t * 0.9)) ** 0.7, tint("#58b84c", "#a7b064", "#8f854c"));
    band(0, 12, t => mixv(6.8 - limp, 0.9, t ** 0.8), tint("#eefbe0", "#dcdcae", "#b3a679"));
    ctx.strokeStyle = tint("#cfeeb6", "#c5c48c", "#a0935f"); ctx.lineWidth = 0.9;
    for (let j = 6; j < 13; j += 2) {
      const [qx, qy, a] = pts[j], reach = wide * (1 - limp * 0.3) * 0.62 * Math.sin((Math.PI * (j - 3.2)) / 11);
      for (const q of [-1, 1]) { ctx.beginPath(); ctx.moveTo(qx, qy); ctx.lineTo(qx + (q * Math.cos(a) + Math.sin(a) * 0.55) * reach, qy + (q * Math.sin(a) - Math.cos(a) * 0.55) * reach); ctx.stroke(); }
    }
  });
  ctx.fillStyle = dead ? "#a89a68" : "#d8efc0"; dot(ctx, 0, 1, 15, 8); ctx.fill();
  ctx.fillStyle = "rgba(90,120,50,.35)"; dot(ctx, 0, 4, 12, 4); ctx.fill();
  ctx.restore();
}
const basinSpot = (g, id) => { const q = g.slots.find(t => t.id === id); return { x: q.cx, y: g.rackY + (g.small ? 26 : 40), rx: Math.min(q.w * 0.42, g.small ? 52 : 108), ry: g.small ? 11 : 24 }; };
function vegPlace(s, g) {
  if (s._drag?.kind === "veg" && s._drag.moved) return { x: s._drag.x, y: s._drag.y + 40 * g.veg, k: g.veg * 1.05, held: true };
  if (s.basin === "board") return { x: g.board.x, y: g.board.y + (g.small ? 2 : 6), k: g.veg };
  const b = basinSpot(g, s.basin);
  return { x: b.x, y: b.y + b.ry * 0.5, k: g.veg * (g.small ? 0.9 : 0.86) };
}
function drawBasin(ctx, s, g, id, front) {
  const b = basinSpot(g, id), { small } = g, h = small ? 34 : 60, c = strength(s, id), hot = s._hover === `basin-${id}` || (s._drag?.kind === "veg" && s._drag.over === id);
  if (!front) {
    ctx.fillStyle = "rgba(60,20,0,.3)"; dot(ctx, b.x, b.y + h + 2, b.rx * 0.72, b.ry * 0.5); ctx.fill();
    ctx.fillStyle = LIQ[id].dark; dot(ctx, b.x, b.y, b.rx, b.ry); ctx.fill();
    const wtr = ctx.createLinearGradient(0, b.y - b.ry, 0, b.y + b.ry); wtr.addColorStop(0, blend("#c9ecfa", "#efe4fa", c / 3.5)); wtr.addColorStop(1, blend("#86cdee", "#cdb5e6", c / 3.5));
    ctx.fillStyle = wtr; dot(ctx, b.x, b.y + 1, b.rx * 0.92, b.ry * 0.86); ctx.fill();
    ctx.fillStyle = SALT; for (let i = 0, n = Math.round(c * (small ? 9 : 16)); i < n; i++) { const a = rnd(i, 1) * TAU, q = Math.sqrt(rnd(i, 2)) * 0.86, [jx, jy] = jit(i, s._clock, small ? 1 : 2); dot(ctx, b.x + b.rx * 0.9 * q * Math.cos(a) + jx, b.y + b.ry * 0.8 * q * Math.sin(a) + jy * 0.4, small ? 1.2 : 2); ctx.fill(); }
    ctx.strokeStyle = "rgba(255,255,255,.75)"; ctx.lineWidth = small ? 1 : 2; const t = (s._clock * 0.4) % 1; dot(ctx, b.x, b.y, b.rx * 0.9 * t, b.ry * 0.84 * t); ctx.globalAlpha = (1 - t) * (s.basin === id ? 0.9 : 0.25); ctx.stroke(); ctx.globalAlpha = 1;
    return;
  }
  const body = ctx.createLinearGradient(b.x - b.rx, 0, b.x + b.rx, 0);
  body.addColorStop(0, LIQ[id].dark); body.addColorStop(0.25, blend(LIQ[id].cap, "#ffffff", 0.35)); body.addColorStop(0.6, LIQ[id].cap); body.addColorStop(1, LIQ[id].dark);
  ctx.beginPath(); ctx.moveTo(b.x - b.rx, b.y); ctx.ellipse(b.x, b.y, b.rx, b.ry, 0, Math.PI, 0, true); ctx.bezierCurveTo(b.x + b.rx * 0.98, b.y + h * 0.7, b.x + b.rx * 0.7, b.y + h, b.x + b.rx * 0.5, b.y + h + 2); ctx.lineTo(b.x - b.rx * 0.5, b.y + h + 2); ctx.bezierCurveTo(b.x - b.rx * 0.7, b.y + h, b.x - b.rx * 0.98, b.y + h * 0.7, b.x - b.rx, b.y); ctx.closePath();
  ctx.fillStyle = body; ctx.fill();
  ctx.strokeStyle = hot ? "#fff" : "rgba(255,255,255,.7)"; ctx.lineWidth = hot ? (small ? 3 : 5) : small ? 2 : 3.5; dot(ctx, b.x, b.y, b.rx, b.ry); ctx.stroke();
  const name = id === "fresh" ? "Nước sạch" : id === "iso" ? "Nước muối" : "Nước muối", tag = id === "mix" ? `${fmt(s.mix, 1)} %` : id === "fresh" ? "≈ 0 %" : LIQ[id].tag;
  txt(ctx, tag, b.x, b.y + b.ry + (h - b.ry) * 0.52, { size: small ? 13 : 22, weight: 800, color: "#fff", align: "center", halo: LIQ[id].dark });
  txt(ctx, id === "mix" ? "Tự pha" : name, b.x, g.rackY + g.rackH - (small ? 14 : 24), { size: small ? 11.5 : 16, weight: 700, color: "#fff", align: "center" });
}
function drawKitchen(ctx, s, g) {
  ctx.drawImage(still(ctx, `kit${g.w}x${g.h}`, g.w, g.h, q => paintKitchen(q, g)), 0, 0, g.w, g.h);
  const at = vegPlace(s, g), limp = s._limp ?? droop(s.leaf), { small } = g, i = g.inset;
  // beam from the vegetable to its magnified cells
  const mid = { x: at.x, y: at.y - 58 * at.k };
  ctx.fillStyle = "rgba(255,255,255,.34)"; ctx.beginPath(); const a = Math.atan2(i.y - mid.y, i.x - mid.x), q = small ? 7 : 13;
  ctx.moveTo(mid.x - Math.sin(a) * q, mid.y + Math.cos(a) * q); ctx.lineTo(i.x - Math.sin(a) * i.r * 0.97, i.y + Math.cos(a) * i.r * 0.97); ctx.lineTo(i.x + Math.sin(a) * i.r * 0.97, i.y - Math.cos(a) * i.r * 0.97); ctx.lineTo(mid.x + Math.sin(a) * q, mid.y - Math.cos(a) * q); ctx.closePath(); ctx.fill();
  for (const id of TRIO) drawBasin(ctx, s, g, id, false);
  if (s.basin === "board" && !at.held) { ctx.fillStyle = "rgba(70,30,0,.28)"; dot(ctx, at.x, at.y + 3, 44 * at.k, 7 * at.k); ctx.fill(); }
  if (!at.held) drawVeg(ctx, at.x, at.y, at.k, limp, s.leafDead, s._clock);
  for (const id of TRIO) drawBasin(ctx, s, g, id, true);
  if (s._splash > 0 && s.basin !== "board") { const b = basinSpot(g, s.basin); ctx.fillStyle = "#d9f3ff"; for (let j = 0; j < 12; j++) { const t = 1 - s._splash, an = -Math.PI * (0.12 + 0.76 * rnd(j, 1)), v = (small ? 46 : 100) * (0.6 + rnd(j, 2) * 0.6); dropPath(ctx, b.x + Math.cos(an) * v * t * 1.2, b.y + Math.sin(an) * v * t + (small ? 60 : 130) * t * t, (small ? 2.4 : 5) * (1 - t * 0.6)); ctx.fill(); } }
  // magnified leaf cells
  halo(ctx, () => dot(ctx, i.x, i.y + 4, i.r * 1.05), i.r * 0.09); ctx.fillStyle = "#fff8ec"; dot(ctx, i.x, i.y, i.r * 1.055); ctx.fill();
  ctx.save(); dot(ctx, i.x, i.y, i.r); ctx.clip();
  const c = basinStrength(s);
  ctx.fillStyle = c === null ? "#e9f0c9" : blend("#cdeefa", "#eee0fa", c / 3.5); ctx.fillRect(i.x - i.r, i.y - i.r, 2 * i.r, 2 * i.r);
  const A = i.r * 0.43, B = A * 0.62, wall = Math.max(5, B * 0.14), sx = (A + wall) * 2 - 1, sy = (B + wall) * 2 - 1;
  for (let row = -2; row <= 2; row++) for (let col = -2; col <= 2; col++) {
    const cx = i.x + (col + (row % 2 ? 0.5 : 0)) * sx, cy = i.y + row * sy;
    if (Math.hypot(cx - i.x, cy - i.y) > i.r * 1.5) continue;
    const centre = !row && !col;
    drawPlant(ctx, cx, cy, A, B, s.leaf, { flat: true, clock: s._clock + row + col * 2, dead: s.leafDead, mood: s.faces && centre ? (s.leafDead ? "dead" : s.leaf < 0.9 ? "dry" : "ok") : "" });
  }
  const pr = proto(s.leaf);
  for (const [dx, dy] of [[0, 0], [-0.5, -1], [0.5, -1], [-0.5, 1], [0.5, 1]]) drawNet(ctx, leafFlow(s), s._clock + dx, small ? 3.2 : 6, (t, m) => { const [u, v] = superPoint(t, 3); return [i.x + dx * sx + A * pr.k * u * mixv(1, m, 0.75), i.y + dy * sy + B * pr.k * v * m, Math.atan2(v * 1.2, u)]; });
  ctx.restore();
  ctx.strokeStyle = "#c9793a"; ctx.lineWidth = small ? 2.5 : 5; dot(ctx, i.x, i.y, i.r * 1.02); ctx.stroke();
  const f = firmness(s.leaf), state = s.leafDead ? ["Tế bào đã chết", WARN] : s.leafDry > 0 && s.leaf < DRY ? [`Quá khô, còn ${fmt(DRY_TIME - s.leafDry, 0)} s!`, WARN] : f >= CRISP ? ["Căng nước, giòn", GREEN] : s.leaf >= 0.95 ? ["Đủ nước, còn mềm", "#8a5a00"] : [`Nước: ${fmt(s.leaf * 100, 0)} %, đang héo`, WARN];
  setFont(ctx, small ? 11.5 : 15, 800); const w = Math.max(ctx.measureText(state[0]).width, ctx.measureText("Tế bào lá, phóng to").width * 0.9) + (small ? 14 : 26), h = small ? 30 : 44, tx = clamp(i.x - w / 2, 4, g.w - w - 4), ty = i.y + i.r * (small ? 0.86 : 0.93);
  shade(ctx, 6, 2); ctx.fillStyle = "#fff"; rr(ctx, tx, ty, w, h, small ? 8 : 12); ctx.fill(); unshade(ctx);
  txt(ctx, "Tế bào lá, phóng to", tx + w / 2, ty + h * 0.29, { size: small ? 10 : 12.5, weight: 600, color: "#6b5a4a", align: "center" });
  txt(ctx, state[0], tx + w / 2, ty + h * 0.7, { size: small ? 11.5 : 15, weight: 800, color: state[1], align: "center" });
  if (at.held) drawVeg(ctx, at.x, at.y, at.k, limp, s.leafDead, s._clock);
}

// ---------- painting: the ward ----------
function paintWard(ctx, g) {
  const { w, h, small, field: f } = g, k = small ? 0.46 : 1, floor = g.tube.y + g.tube.h * 0.3;
  const wall = ctx.createLinearGradient(0, 0, 0, floor); wall.addColorStop(0, "#bfe5ea"); wall.addColorStop(1, "#e4f5f1");
  ctx.fillStyle = wall; ctx.fillRect(0, 0, w, floor);
  ctx.fillStyle = "#9fd2d3"; ctx.fillRect(0, floor - 16 * k, w, 16 * k);
  const fl = ctx.createLinearGradient(0, floor, 0, h); fl.addColorStop(0, "#d9cbb8"); fl.addColorStop(1, "#b8a48d"); ctx.fillStyle = fl; ctx.fillRect(0, floor, w, h - floor);
  // bed with the patient, who only waits
  const bx = g.chart.x + (small ? 4 : 30), bw = g.chart.w - (small ? 0 : 20), by = g.tube.y - (small ? 38 : 78);
  ctx.strokeStyle = "#7f9fb0"; ctx.lineWidth = 7 * k; ctx.lineCap = "round"; ctx.beginPath(); ctx.moveTo(bx, by - 52 * k); ctx.lineTo(bx, by + 76 * k); ctx.moveTo(bx + bw, by - 14 * k); ctx.lineTo(bx + bw, by + 76 * k); ctx.stroke();
  ctx.fillStyle = "#fff"; rr(ctx, bx, by + 12 * k, bw, 34 * k, 9 * k); ctx.fill();
  ctx.fillStyle = "#f3f8ff"; shade(ctx, 5, 2, "rgba(40,80,100,.3)"); rr(ctx, bx + 8 * k, by - 18 * k, 92 * k, 36 * k, 15 * k); ctx.fill(); unshade(ctx);
  const hx = bx + 62 * k, hy = by - 22 * k;
  ctx.fillStyle = "#3a2a26"; dot(ctx, hx - 3 * k, hy - 5 * k, 27 * k, 26 * k); ctx.fill();
  ctx.fillStyle = "#f6cda8"; dot(ctx, hx + 2 * k, hy + 1 * k, 23 * k, 23 * k); ctx.fill();
  ctx.fillStyle = "#3a2a26"; ctx.beginPath(); ctx.arc(hx, hy - 8 * k, 23 * k, Math.PI * 1.02, Math.PI * 1.95); ctx.fill();
  ctx.strokeStyle = "#5b3425"; ctx.lineWidth = 2.4 * k; for (const q of [-8, 9]) { ctx.beginPath(); ctx.arc(hx + 3 * k + q * k, hy + 2 * k, 3.2 * k, Math.PI, 0); ctx.stroke(); } ctx.beginPath(); ctx.arc(hx + 4 * k, hy + 8 * k, 6 * k, 0.15 * Math.PI, 0.85 * Math.PI); ctx.stroke();
  ctx.fillStyle = "rgba(240,120,110,.4)"; dot(ctx, hx - 10 * k, hy + 9 * k, 4 * k); ctx.fill(); dot(ctx, hx + 17 * k, hy + 9 * k, 4 * k); ctx.fill();
  const bl = ctx.createLinearGradient(0, by - 24 * k, 0, by + 40 * k); bl.addColorStop(0, "#ff9f8a"); bl.addColorStop(1, "#ec7567"); ctx.fillStyle = bl;
  ctx.beginPath(); ctx.moveTo(bx + 84 * k, by + 40 * k); ctx.bezierCurveTo(bx + 80 * k, by - 30 * k, bx + 130 * k, by - 34 * k, bx + bw * 0.6, by - 24 * k); ctx.bezierCurveTo(bx + bw * 0.85, by - 18 * k, bx + bw, by - 6 * k, bx + bw - 3 * k, by + 40 * k); ctx.closePath(); ctx.fill();
  ctx.strokeStyle = "rgba(255,255,255,.6)"; ctx.lineWidth = 6 * k; ctx.beginPath(); ctx.moveTo(bx + 90 * k, by - 4 * k); ctx.bezierCurveTo(bx + 130 * k, by - 18 * k, bx + bw * 0.6, by - 10 * k, bx + bw - 6 * k, by + 6 * k); ctx.stroke();
  // drip stand
  const st = g.stand; ctx.strokeStyle = "#8fa3b5"; ctx.lineWidth = 6 * k; ctx.beginPath(); ctx.moveTo(st.x, g.tube.y + 4 * k); ctx.lineTo(st.x, st.y); ctx.lineTo(g.hook.x, st.y); ctx.lineTo(g.hook.x, g.hook.y); ctx.stroke();
  ctx.strokeStyle = "rgba(255,255,255,.8)"; ctx.lineWidth = 1.8 * k; ctx.beginPath(); ctx.moveTo(st.x - 1.5 * k, g.tube.y); ctx.lineTo(st.x - 1.5 * k, st.y + 3 * k); ctx.stroke();
  paintShelf(ctx, g, "#4f8f98", "#2d626c", "#a8dbdd");
}
function drawDoctor(ctx, x, y, k, mood, clock) {
  ctx.save(); ctx.translate(x, y); ctx.scale(k, k); // feet at 0, about 330 tall, the lower part is hidden by the sample tube
  shade(ctx, 8, 3, "rgba(30,70,80,.35)");
  ctx.fillStyle = "#fff"; ctx.beginPath(); ctx.moveTo(-62, 6); ctx.bezierCurveTo(-66, -80, -64, -150, -40, -166); ctx.lineTo(40, -166); ctx.bezierCurveTo(64, -150, 66, -80, 62, 6); ctx.closePath(); ctx.fill(); unshade(ctx);
  ctx.fillStyle = "#5cb9c4"; ctx.beginPath(); ctx.moveTo(-17, -167); ctx.lineTo(0, -122); ctx.lineTo(17, -167); ctx.closePath(); ctx.fill();
  ctx.strokeStyle = "#c9d8e2"; ctx.lineWidth = 2.5; ctx.beginPath(); ctx.moveTo(0, -122); ctx.lineTo(0, 4); ctx.moveTo(-40, -120); ctx.quadraticCurveTo(-46, -60, -40, 4); ctx.moveTo(40, -120); ctx.quadraticCurveTo(46, -60, 40, 4); ctx.stroke();
  ctx.fillStyle = "#e6b58e"; ctx.fillRect(-11, -184, 22, 24);
  ctx.fillStyle = "#2b2038"; dot(ctx, 0, -219, 39, 40); ctx.fill(); dot(ctx, 0, -262, 15, 12); ctx.fill();
  ctx.fillStyle = "#f3c69f"; dot(ctx, 0, -210, 31, 33); ctx.fill();
  ctx.fillStyle = "#2b2038"; ctx.beginPath(); ctx.moveTo(-33, -212); ctx.quadraticCurveTo(-28, -246, 4, -240); ctx.quadraticCurveTo(28, -238, 33, -212); ctx.quadraticCurveTo(26, -230, 6, -229); ctx.quadraticCurveTo(-20, -228, -33, -212); ctx.fill();
  const blink = clock % 3.7 > 3.55 ? 0.2 : 1; ctx.fillStyle = "#3a2430";
  for (const q of [-12, 12]) { dot(ctx, q, -208, 3.4, 4 * blink); ctx.fill(); }
  ctx.strokeStyle = "#5a7fa0"; ctx.lineWidth = 2; for (const q of [-12, 12]) { dot(ctx, q, -208, 9.5); ctx.stroke(); } ctx.beginPath(); ctx.moveTo(-2.5, -208); ctx.lineTo(2.5, -208); ctx.stroke();
  ctx.strokeStyle = "#a34a3a"; ctx.lineWidth = 2.6; ctx.lineCap = "round"; ctx.beginPath();
  if (mood === "bad") ctx.arc(0, -184, 7, 1.15 * Math.PI, 1.85 * Math.PI); else ctx.arc(0, -196, 8, 0.15 * Math.PI, 0.85 * Math.PI); ctx.stroke();
  ctx.strokeStyle = "#35506b"; ctx.lineWidth = 4; ctx.beginPath(); ctx.moveTo(-20, -166); ctx.bezierCurveTo(-24, -120, 8, -112, 14, -96); ctx.moveTo(20, -166); ctx.bezierCurveTo(24, -140, 22, -120, 14, -96); ctx.stroke(); ctx.fillStyle = "#9fb4c6"; dot(ctx, 14, -90, 8); ctx.fill();
  ctx.fillStyle = "#e5484d"; ctx.fillRect(-36, -118, 14, 5); ctx.fillRect(-31.5, -122.5, 5, 14);
  ctx.restore();
}
function drawBag(ctx, x, y, k, s, id, level = 1) { // x, y: the eyelet on top
  const q = LIQ[id], c = strength(s, id);
  ctx.save(); ctx.translate(x, y); ctx.scale(k, k);
  shade(ctx, 8, 4, "rgba(20,60,70,.4)"); ctx.fillStyle = "rgba(250,254,255,.96)"; ctx.beginPath(); ctx.moveTo(-16, 0); ctx.lineTo(16, 0); ctx.bezierCurveTo(44, 6, 46, 22, 46, 40); ctx.lineTo(44, 108); ctx.quadraticCurveTo(42, 124, 22, 126); ctx.lineTo(-22, 126); ctx.quadraticCurveTo(-42, 124, -44, 108); ctx.lineTo(-46, 40); ctx.bezierCurveTo(-46, 22, -44, 6, -16, 0); ctx.closePath(); ctx.fill(); unshade(ctx);
  ctx.save(); ctx.clip(); ctx.fillStyle = blend("#c5e8fb", "#e3d3f2", c / 3.5); ctx.fillRect(-50, 126 - 104 * level, 100, 110);
  ctx.fillStyle = SALT; for (let i = 0, n = Math.round(c * 9); i < n; i++) { dot(ctx, (rnd(i, 6) - 0.5) * 78, 122 - rnd(i, 7) * 100 * level, 2); ctx.fill(); } ctx.restore();
  ctx.strokeStyle = q.dark; ctx.lineWidth = 2.5; ctx.stroke();
  ctx.fillStyle = q.dark; rr(ctx, -9, -5, 18, 9, 4); ctx.fill(); rr(ctx, -7, 124, 14, 12, 3); ctx.fill();
  ctx.fillStyle = "rgba(255,255,255,.94)"; rr(ctx, -38, 42, 76, 46, 6); ctx.fill();
  txt(ctx, id === "fresh" ? "Nước cất" : "NaCl", 0, 55, { size: 15, weight: 700, color: "#4c5f6b", align: "center", max: 72 });
  txt(ctx, id === "mix" ? `${fmt(s.mix, 1)} %` : q.tag, 0, 74, { size: 20, weight: 800, color: q.dark, align: "center" });
  ctx.restore();
}
const bagHome = (g, id) => { const q = g.slots.find(t => t.id === id); return { x: q.cx, y: g.rackY + (g.small ? 0 : -6), k: g.small ? 0.5 : 0.82 }; };
function bagAt(s, g, id) {
  if (s._drag?.kind === "bag" && s._drag.id === id && s._drag.moved) return { x: s._drag.x, y: s._drag.y - 60 * g.bagK, k: g.bagK, z: 1 };
  return s.bag === id ? { x: g.hook.x, y: g.hook.y + 3, k: g.bagK } : bagHome(g, id);
}
function drawWard(ctx, s, g) {
  ctx.drawImage(still(ctx, `ward${g.w}x${g.h}`, g.w, g.h, q => paintWard(q, g)), 0, 0, g.w, g.h);
  const { small } = g, t = g.tube, clock = s._clock, c = bloodOutside(s), hung = s.bag !== "none" && !(s._drag?.kind === "bag" && s._drag.id === s.bag && s._drag.moved);
  const res = s.bag === "none" ? "none" : resultOf(s, s.bag);
  drawDoctor(ctx, g.doctor.x, g.doctor.y + (small ? 8 : 22), g.doctor.k, s.bloodBurst || res === "shrink" || res === "swell" ? "bad" : "ok", clock);
  // results on the board
  if (!quizOpen(s)) {
    const b = g.chart; shade(ctx, 9, 3, "rgba(30,70,80,.35)"); ctx.fillStyle = "#fff"; rr(ctx, b.x, b.y, b.w, b.h, small ? 8 : 14); ctx.fill(); unshade(ctx);
    ctx.fillStyle = "#2f7f8a"; rr(ctx, b.x, b.y, b.w, small ? 19 : 34, small ? 8 : 14); ctx.fill(); ctx.fillRect(b.x, b.y + (small ? 10 : 18), b.w, small ? 9 : 16);
    txt(ctx, small ? "Hồng cầu trong ống thử" : "Hồng cầu ra sao trong từng loại dịch?", b.x + b.w / 2, b.y + (small ? 10 : 17), { size: small ? 11 : 15.5, weight: 800, color: "#fff", align: "center", max: b.w - 12 });
    const top = b.y + (small ? 20 : 36), rh = (b.h - (small ? 21 : 38)) / 3;
    TRIO.forEach((id, i) => {
      const y = top + (i + 0.5) * rh, r = resultOf(s, id), now = s.bag === id && r === "none";
      if (s.bag === id) { ctx.fillStyle = "#eaf7f7"; ctx.fillRect(b.x + 3, y - rh / 2, b.w - 6, rh); }
      txt(ctx, id === "fresh" ? "Nước cất" : `NaCl ${id === "mix" ? fmt(s.mix, 1) : "0,9"} %`, b.x + (small ? 8 : 18), y, { size: small ? 11 : 16, weight: 700, max: b.w * 0.42 });
      const ix = b.x + b.w * (small ? 0.5 : 0.48), R = small ? 7 : 13;
      if (r === "none") { ctx.strokeStyle = "#9db4bd"; ctx.setLineDash([3, 3]); ctx.lineWidth = 1.4; dot(ctx, ix, y, R); ctx.stroke(); ctx.setLineDash([]); }
      else drawRbc(ctx, ix, y, R, { ok: 1, burst: 1, shrink: 0.5, swell: 1.4 }[r], { plain: true, burst: r === "burst" ? 0.7 : -1 });
      txt(ctx, now ? "đang thử…" : LOOK_TEXT[r], ix + R + (small ? 7 : 16), y, { size: small ? 11 : 16, weight: 800, color: r === "ok" ? GREEN : r === "none" ? "#7b929c" : WARN, max: b.x + b.w - ix - R - (small ? 9 : 20) });
    });
  }
  // the glass tube with blood, seen through a magnifier
  ctx.save(); shade(ctx, 10, 4, "rgba(40,20,20,.35)"); ctx.fillStyle = "#fff"; rr(ctx, t.x, t.y, t.w, t.h, t.h / 2); ctx.fill(); unshade(ctx); ctx.clip();
  const pl = ctx.createLinearGradient(0, t.y, 0, t.y + t.h), red = s._bloodT >= 0 ? 0.75 * (1 - Math.exp(-s._bloodT)) : 0;
  pl.addColorStop(0, blend("#fff3d2", "#f59a94", red)); pl.addColorStop(0.5, blend("#fde3b0", "#ef7f7c", red)); pl.addColorStop(1, blend("#f6cf90", "#d95a5e", red)); ctx.fillStyle = pl; ctx.fillRect(t.x, t.y, t.w, t.h);
  const speed = bagRunning(s) ? 46 : 20, run = (s._flow ??= 0), n = small ? 6 : 9, gapX = (t.w + t.h) / n, R = t.h * (small ? 0.27 : 0.25);
  s._flow = (run + speed * (s._dt ?? 0.016) * (small ? 0.5 : 1)) % (gapX * n);
  ctx.fillStyle = SALT; ctx.beginPath(); for (let i = 0, m = Math.round(c * (small ? 34 : 74)); i < m; i++) { const x = t.x + ((rnd(i, 11) * t.w + s._flow * 1.15) % t.w), [jx, jy] = jit(i, clock, small ? 1.5 : 3), y = t.y + 5 + rnd(i, 12) * (t.h - 10) + jy; ctx.moveTo(x + jx + 2, y); ctx.arc(x + jx, y, small ? 1.2 : 2.1, 0, TAU); } ctx.fill();
  for (let i = 0; i < n; i++) {
    const x = t.x - t.h / 2 + ((i * gapX + s._flow) % (gapX * n)), y = t.y + t.h * (0.5 + 0.17 * Math.sin(i * 2.6) + 0.02 * Math.sin(clock + i));
    drawRbc(ctx, x, y, R, s.blood, { clock: clock + i, spin: i + clock * 0.2, burst: s._bloodT >= 0 ? Math.max(0, s._bloodT - i * 0.05) : -1, plain: true });
    if (!s.bloodBurst) drawNet(ctx, bloodFlow(s), clock + i * 0.3, small ? 2.6 : 5, (a, q) => [x + R * Math.sqrt(s.blood) * q * Math.cos(a), y + R * Math.sqrt(s.blood) * q * Math.sin(a), a], small ? 5 : 6);
  }
  ctx.fillStyle = "rgba(255,255,255,.45)"; rr(ctx, t.x + t.h * 0.3, t.y + t.h * 0.08, t.w - t.h * 0.6, t.h * 0.09, 6); ctx.fill(); ctx.restore();
  ctx.strokeStyle = "#7fa9b5"; ctx.lineWidth = small ? 2 : 4; rr(ctx, t.x, t.y, t.w, t.h, t.h / 2); ctx.stroke();
  setFont(ctx, small ? 10 : 13, 700); const cap = small ? "Ống máu mô phỏng" : "Ống máu mô phỏng, phóng to: thử ở đây, không thử trên người", cw = ctx.measureText(cap).width + 16;
  ctx.fillStyle = "rgba(38,84,94,.92)"; rr(ctx, t.x + t.w / 2 - cw / 2, t.y + t.h - (small ? 8 : 12), cw, small ? 15 : 22, 11); ctx.fill(); txt(ctx, cap, t.x + t.w / 2, t.y + t.h - (small ? 0.5 : 1), { size: small ? 10 : 13, weight: 700, color: "#fff", align: "center" });
  // the line from the bag to the tube
  const bagEnd = g.hook.y + 3 + 134 * g.bagK, ch = small ? 14 : 30;
  if (hung) {
    ctx.strokeStyle = "rgba(120,175,200,.95)"; ctx.lineWidth = small ? 2.5 : 5; ctx.beginPath(); ctx.moveTo(g.hook.x, bagEnd); ctx.lineTo(g.hook.x, t.y + 4); ctx.stroke();
    ctx.fillStyle = "rgba(245,252,255,.95)"; rr(ctx, g.hook.x - (small ? 5 : 10), bagEnd + (small ? 3 : 10), small ? 10 : 20, ch, 4); ctx.fill(); ctx.strokeStyle = "#7fa9b5"; ctx.lineWidth = 1.2; ctx.stroke();
    if (bagRunning(s) && s.bagDrops < BAG_DROPS) { const q = (s.bagClock / 0.35) % 1; dropPath(ctx, g.hook.x, bagEnd + (small ? 6 : 16) + q * ch * 0.6, small ? 2 : 4); ctx.fillStyle = LIQ[s.bag].cap; ctx.fill(); }
  } else {
    ctx.strokeStyle = "rgba(47,127,138,.8)"; ctx.setLineDash([5, 4]); ctx.lineWidth = small ? 1.5 : 2.5; rr(ctx, g.hook.x - 44 * g.bagK, g.hook.y + 6, 88 * g.bagK, 122 * g.bagK, 10); ctx.stroke(); ctx.setLineDash([]);
    if (s._drag?.kind === "bag" && s._drag.over) { ctx.fillStyle = "rgba(47,127,138,.2)"; ctx.fill(); }
    txt(ctx, "treo", g.hook.x, g.hook.y + 52 * g.bagK, { size: small ? 10 : 15, weight: 700, color: "#2f7f8a", align: "center" }); txt(ctx, "vào đây", g.hook.x, g.hook.y + 74 * g.bagK, { size: small ? 10 : 15, weight: 700, color: "#2f7f8a", align: "center", max: 84 * g.bagK });
  }
  for (const id of TRIO) {
    const slot = g.slots.find(q => q.id === id), p = bagAt(s, g, id), away = s.bag === id || p.z;
    if (away) { const q = bagHome(g, id); ctx.strokeStyle = "rgba(255,255,255,.35)"; ctx.setLineDash([4, 4]); ctx.lineWidth = 1.4; rr(ctx, q.x - 40 * q.k, q.y + 8, 80 * q.k, 112 * q.k, 9); ctx.stroke(); ctx.setLineDash([]); }
    if (!p.z) drawBag(ctx, p.x, p.y - (s._hover === `bag-${id}` && !away ? 5 : 0), p.k, s, id, s.bag === id ? 1 - 0.55 * (s.bagDrops / BAG_DROPS) : 1);
    txt(ctx, id === "mix" ? "Tự pha" : id === "fresh" ? "Túi nước cất" : "Túi NaCl 0,9 %", slot.cx, g.rackY + g.rackH - (small ? 14 : 18), { size: small ? 11 : 15, weight: 700, color: "#fff", align: "center", halo: "rgba(30,80,90,.9)", max: slot.w - (id === "mix" ? 60 : 6) });
  }
  if (s._drag?.kind === "bag" && s._drag.moved) { const p = bagAt(s, g, s._drag.id); drawBag(ctx, p.x, p.y, p.k * 1.05, s, s._drag.id); }
}

// ---------- painting: what every place shares ----------
/** What the bubble says now. */
function headline(s) {
  if (s._say) return { text: s._say.text, color: { good: GREEN, bad: WARN }[s._say.tone] ?? INK };
  const q = question(s);
  if (q === "flow" && s.guessFlow === "none") return { text: "Ôi, ai đổ muối vào giọt nước! Hai tế bào mất nước, teo lại. Nhỏ nước cất để cứu: em đoán nước sẽ đi đâu?", color: INK };
  if (q === "flow" && !s._judge && !s._pip && labStill(s)) return { text: "Đã ghi điều em đoán. Giờ kéo ống Nước cất lên giọt nước, giữ một chút cho nó nhỏ giọt.", color: INK };
  if (q === "burst" && s.guessBurst === "none") return { text: "Hai tế bào đang khỏe. Đố em: cứ nhỏ mãi nước cất thì tế bào nào sẽ vỡ?", color: INK };
  if (q === "burst" && labStill(s) && !s._pip) return { text: "Đã ghi điều em đoán. Giữ ống Nước cất trên giọt nước cho nhỏ thật nhiều giọt xem sao.", color: INK };
  if (s.place === "ward" && quizOpen(s)) return { text: "Em đã tìm ra túi an toàn. Bác sĩ hỏi: vì sao không bao giờ được truyền nước cất?", color: INK };
  if (s.place === "lab" && s._rescue && !s._won.lab && s._acted.lab && !s.rbcBurst && !s.plantDead && labStill(s)) { // how far from being saved
    const t = tonicity(outside(s)), n = fmt(s.rbc * 100, 0);
    if (t === "hyper") return { text: `Nước ngoài còn mặn (ưu trương) nên hồng cầu mới có ${n} % nước. Nhỏ thêm nước cất, từng giọt một nhé.`, color: INK };
    if (t === "hypo") return { text: `Hơi quá tay: hồng cầu phồng tới ${n} %. Nhỏ nước muối 0,9 % để đưa nó về cỡ khỏe.`, color: INK };
  }
  const calm = s.place === "lab" ? labStill(s) : s.place === "kitchen" ? leafStill(s) : true;
  return { text: explain(s), color: s.place === "kitchen" && calm && kitchenMet(s) ? GREEN : INK };
}
function drawHeader(ctx, s, g) {
  const { small } = g, tabs = buttons(s, g).filter(b => b.kind === "tab"), right = tabs[0].x - tabs[0].r - (small ? 5 : 14);
  const left = small ? 4 : 74, h = small ? 44 : 64, y = small ? 4 : 8, say1 = headline(s);
  ctx.fillStyle = "rgba(255,255,255,.96)"; shade(ctx, 8, 2, "rgba(20,8,36,.3)"); rr(ctx, left, y, right - left, h, small ? 10 : 18); ctx.fill(); unshade(ctx);
  if (!small) { // Giọt, a drop of water, does the talking
    ctx.beginPath(); ctx.moveTo(left + 2, y + h * 0.45); ctx.lineTo(left - 11, y + h * 0.6); ctx.lineTo(left + 2, y + h * 0.72); ctx.fillStyle = "#fff"; ctx.fill();
    const bob = Math.sin(s._clock * 2.2) * 2, cx = 38, cy = y + 38 + bob;
    dropPath(ctx, cx, cy, 21); const d = ctx.createRadialGradient(cx - 7, cy - 4, 2, cx, cy, 30); d.addColorStop(0, "#c8ecff"); d.addColorStop(0.5, "#56b4f7"); d.addColorStop(1, "#1f7fdc"); shade(ctx, 7, 3); ctx.fillStyle = d; ctx.fill(); unshade(ctx); ctx.strokeStyle = "rgba(255,255,255,.85)"; ctx.lineWidth = 2; ctx.stroke();
    face(ctx, cx, cy + 2, 17, s._say?.tone === "bad" ? "full" : "ok", s._clock, "#0b2f5e");
  }
  block(ctx, say1.text, left + (small ? 8 : 18), y + h / 2 + 0.5, right - left - (small ? 14 : 34), h - (small ? 3 : 8), { size: small ? 12 : 17, weight: 650, color: say1.color });
}
function tabIcon(ctx, id, x, y, r) {
  if (id === "lab") drawRbc(ctx, x, y, r * 0.56, 1, { plain: true });
  else if (id === "kitchen") { ctx.save(); ctx.translate(x, y + r * 0.5); ctx.scale(r / 95, r / 95); ctx.translate(0, 14); drawVeg(ctx, 0, 0, 1, 0, false, 0); ctx.restore(); }
  else { ctx.fillStyle = "#d8f1fb"; ctx.strokeStyle = "#2f7f8a"; ctx.lineWidth = Math.max(1.2, r * 0.09); rr(ctx, x - r * 0.36, y - r * 0.56, r * 0.72, r * 0.84, r * 0.18); ctx.fill(); ctx.stroke(); ctx.beginPath(); ctx.moveTo(x, y + r * 0.28); ctx.lineTo(x, y + r * 0.66); ctx.stroke(); ctx.fillStyle = "#e5484d"; ctx.fillRect(x - r * 0.18, y - r * 0.2, r * 0.36, r * 0.12); ctx.fillRect(x - r * 0.06, y - r * 0.32, r * 0.12, r * 0.36); }
}
function drawButton(ctx, s, g, b) {
  const hot = s._hover === b.id, down = s._press === b.id, { small } = g;
  ctx.save();
  if (b.kind === "tab") {
    const here = s.place === b.place, won = s._won[b.place];
    shade(ctx, 6, 2); ctx.fillStyle = here ? "#fff" : "rgba(255,255,255,.72)"; dot(ctx, b.x, b.y, b.r + (hot ? 1.5 : 0)); ctx.fill(); unshade(ctx);
    ctx.globalAlpha = here ? 1 : 0.75; tabIcon(ctx, b.place, b.x, b.y, b.r); ctx.globalAlpha = 1;
    ctx.strokeStyle = here ? "#7b2fd0" : "rgba(70,40,110,.45)"; ctx.lineWidth = here ? (small ? 2.5 : 3.5) : 1.5; dot(ctx, b.x, b.y, b.r); ctx.stroke();
    const q = small ? 6.5 : 9.5, bx = b.x + b.r * 0.72, by = b.y + b.r * 0.76;
    ctx.fillStyle = won ? "#ffcf33" : here ? "#7b2fd0" : "#8d78a8"; dot(ctx, bx, by, q); ctx.fill(); ctx.strokeStyle = "#fff"; ctx.lineWidth = 1.5; ctx.stroke();
    if (won) { ctx.fillStyle = "#7a4d00"; starPath(ctx, bx, by, q * 0.72); ctx.fill(); } else txt(ctx, String(b.n), bx, by + 0.5, { size: q * 1.35, weight: 800, color: "#fff", align: "center" });
    if (!small) txt(ctx, "Nhiệm vụ", (g.w - 16 - b.r) - (b.r * 2 + 9), 70, { size: 11.5, weight: 700, color: s.place === "lab" ? "#e6d6f7" : "#4a3a5e", align: "center" });
  } else if (b.kind === "round") {
    const off = b.d < 0 ? s.mix <= MIX.min : s.mix >= MIX.max;
    ctx.globalAlpha = off ? 0.4 : 1; shade(ctx, 4, 1); ctx.fillStyle = hot ? "#fff" : "#ffe9cf"; dot(ctx, b.x, b.y + (down ? 1 : 0), b.r); ctx.fill(); unshade(ctx);
    txt(ctx, b.text, b.x, b.y + (down ? 1 : 0), { size: b.r * 1.5, weight: 800, color: "#a8540a", align: "center" });
  } else {
    const pulse = b.hot ? 0.5 + 0.5 * Math.sin(s._clock * 5) : 0, answer = b.kind === "answer";
    ctx.translate(0, down ? 1.5 : hot ? -1.5 : 0);
    shade(ctx, hot ? 12 : 7, down ? 1 : 3, "rgba(30,10,50,.35)"); ctx.fillStyle = b.hot ? blend("#7b2fd0", "#a35cf0", pulse) : "#fff"; rr(ctx, b.x, b.y, b.w, b.h, answer ? (small ? 9 : 14) : b.h / 2); ctx.fill(); unshade(ctx);
    ctx.strokeStyle = b.hot ? "#fff" : hot ? "#7b2fd0" : "#b392d6"; ctx.lineWidth = hot || b.hot ? 2.4 : 1.6; ctx.stroke();
    if (answer) block(ctx, b.text, b.x + b.w / 2, b.y + b.h / 2, b.w - 14, b.h - 4, { size: small ? 12 : 16, weight: 700, align: "center" });
    else txt(ctx, b.text, b.x + b.w / 2, b.y + b.h / 2 + 0.5, { size: small ? 12 : 15.5, weight: 700, color: b.hot ? "#fff" : INK, align: "center", max: b.w - 10 });
  }
  ctx.restore();
}
function drawParty(ctx, s, g) {
  const p = s._party; if (!p) return;
  const { t } = p, k = g.small ? 0.6 : 1, cx = g.w / 2, cy = g.field.y + g.field.h * 0.36, show = Math.min(ease(t / 0.35), ease((3.2 - t) / 0.4));
  for (let i = 0; i < 38; i++) { // drops and stars thrown up
    const a = rnd(i, 1) * TAU, v = (120 + rnd(i, 2) * 260) * k, q = clamp(t * 1.1, 0, 3), x = cx + Math.cos(a) * v * (1 - Math.exp(-q * 2)), y = cy + Math.sin(a) * v * 0.7 * (1 - Math.exp(-q * 2)) + 60 * k * q * q;
    ctx.globalAlpha = clamp(2.6 - t, 0, 1); ctx.fillStyle = ["#ffcf33", "#4aa8ff", "#ff7f8a", "#8ee0b0"][i % 4];
    if (i % 2) starPath(ctx, x, y, 9 * k); else dropPath(ctx, x, y, 6 * k); ctx.fill();
  }
  ctx.globalAlpha = show;
  const w = (g.small ? 236 : 430), h = g.small ? 50 : 86;
  shade(ctx, 18, 6, "rgba(30,8,50,.5)"); ctx.fillStyle = "#fff"; rr(ctx, cx - w / 2, cy - h / 2, w, h, h / 2.6); ctx.fill(); unshade(ctx); ctx.strokeStyle = "#ffcf33"; ctx.lineWidth = g.small ? 2.5 : 4; ctx.stroke();
  ctx.fillStyle = "#ffcf33"; starPath(ctx, cx - w / 2 + h * 0.52, cy, h * 0.3); ctx.fill(); ctx.strokeStyle = "#d99b00"; ctx.lineWidth = 1.5; ctx.stroke();
  txt(ctx, `Xong nhiệm vụ ${PLACES.indexOf(p.place) + 1}!`, cx + h * 0.32, cy - h * 0.16, { size: g.small ? 14 : 24, weight: 800, color: GREEN, align: "center" });
  txt(ctx, TAB_NAME[p.place], cx + h * 0.32, cy + h * 0.2, { size: g.small ? 11.5 : 17, weight: 600, align: "center" });
  ctx.globalAlpha = 1;
}
const FOOT = {
  lab: ["Diện tích tế bào vẽ theo lượng nước. Số hạt, kích thước, tốc độ là minh họa, không theo tỉ lệ. Hồng cầu và tế bào lá thật cần soi riêng.", "Hình, số hạt và tốc độ là minh họa, không theo tỉ lệ thật."],
  kitchen: ["Coi nước máy gần như không có muối, bỏ qua nước bay hơi. Tốc độ và số liệu trong lá là minh họa, thật ra phải ngâm lâu hơn nhiều.", "Tốc độ và số liệu là minh họa. Ngâm rau thật lâu hơn nhiều."],
  ward: ["Mô phỏng để hiểu bài. Loại dịch và việc truyền dịch luôn do bác sĩ quyết định; không tự ý truyền hay uống theo hình này.", "Chỉ là mô phỏng. Truyền dịch gì luôn do bác sĩ quyết định."],
};

// ---------- the sim ----------
function paint(ctx, s, view) {
  wake(s);
  const g = (s._g = geo(view, s));
  const now = s._clock, dt = clamp(now - (s._drawn ?? now), 0, 0.05);
  s._drawn = now;
  if (isLab(s)) drawLab(ctx, s, g, dt);
  else if (isKitchen(s)) drawKitchen(ctx, s, g);
  else drawWard(ctx, s, g);
  for (const b of buttons(s, g)) drawButton(ctx, s, g, b);
  drawHeader(ctx, s, g);
  drawParty(ctx, s, g);
  ctx.fillStyle = "rgba(255,255,255,.88)"; ctx.fillRect(0, g.h - g.foot, g.w, g.foot);
  txt(ctx, FOOT[s.place][g.small ? 1 : 0], g.w / 2, g.h - g.foot / 2 + 0.5, { size: g.small ? 9.5 : 11.5, weight: 500, color: "#4d3f63", align: "center", max: g.w - 8 });
  if (s._fade > 0) { ctx.fillStyle = `rgba(40,20,60,${s._fade})`; ctx.fillRect(0, 0, g.w, g.h); }
}
const isLab = s => s.place === "lab", isKitchen = s => s.place === "kitchen", isWard = s => s.place === "ward";
const pcw = v => `${fmt(v * 100, 0)} % nước`;
const sim = mount({
  slug: "khuech-tan-tham-thau",
  version: "1.0.0",
  title: "Khuếch tán và thẩm thấu",
  hint: "Kéo ống nhỏ giọt lên giọt nước rồi giữ yên cho nó nhỏ. Chạm vào kính lúp để phóng to. Ba hình tròn góc trên là ba nhiệm vụ: cứu tế bào, thả rau vào chậu, treo túi dịch.",
  initialState,
  sanitize,
  transport: false,
  step(s, dt, api) {
    wake(s);
    s._clock += dt; s._dt = dt;
    if (isLab(s)) stepSlide(s, dt, api);
    else if (isKitchen(s)) stepVeg(s, dt, api);
    else stepBlood(s, dt, api);
    if (isLab(s)) runLens(s, dt);
    if (s._say && (s._say.t -= dt) <= 0) s._say = null;
    if (s._party && (s._party.t += dt) > 3.2) s._party = null;
    if (s._fade > 0) s._fade = Math.max(0, s._fade - dt * 4);
    if (s._wob > 0) s._wob = Math.max(0, s._wob - dt * 1.6);
    if (s._pop > 0) s._pop = Math.max(0, s._pop - dt * 4);
    for (const r of s._rings) r.t += dt * 1.3;
    if (s._rings.length) s._rings = s._rings.filter(r => r.t < 1);
    s._zoom = clamp(s._zoom + (s._zoomed ? 1 : -1) * dt * 4, 0, 1);
    const limp = droop(s.leaf);
    s._limp = (s._limp ?? limp) + (limp - (s._limp ?? limp)) * (1 - Math.exp(-3 * dt));
  },
  controls: [
    {
      type: "select", key: "place", label: "Nhiệm vụ",
      options: [{ value: "lab", label: "1. Cứu hai tế bào bị mặn" }, { value: "kitchen", label: "2. Cứu bó rau héo" }, { value: "ward", label: "3. Chọn túi dịch truyền" }],
      onChange: (s, api) => goTo(s, api, s.place, true),
    },
    { type: "select", key: "guessFlow", label: "Em đoán: nhỏ nước cất thì nước đi đâu?", visible: s => question(s) === "flow", options: [{ value: "none", label: "(chưa đoán)" }, ...FLOW_ASK.map(([value, label]) => ({ value, label }))] },
    { type: "select", key: "guessBurst", label: "Em đoán: nhỏ mãi nước cất, tế bào nào vỡ?", visible: s => question(s) === "burst", options: [{ value: "none", label: "(chưa đoán)" }, ...BURST_ASK.map(([value, label]) => ({ value, label }))] },
    { type: "select", key: "liquid", label: "Ống nhỏ giọt", visible: isLab, options: [{ value: "fresh", label: "Nước cất (0 %)" }, { value: "iso", label: "Nước muối 0,9 %" }, { value: "mix", label: "Bình tự pha" }, { value: "gas", label: "Nước muối 0,9 % giàu O₂" }] },
    { type: "button", label: "Nhỏ 1 giọt", primary: true, visible: isLab, action: s => autoDrip(s, s.liquid, 1) },
    { type: "button", label: "Nhỏ 5 giọt", visible: isLab, action: s => autoDrip(s, s.liquid, 5) },
    { type: "select", key: "lens", label: "Kính lúp soi màng của", visible: isLab, options: [{ value: "rbc", label: "Hồng cầu" }, { value: "plant", label: "Tế bào thực vật" }] },
    { type: "button", label: "Phóng to hoặc thu nhỏ kính lúp", visible: isLab, action: s => { s._zoomed = !s._zoomed; } },
    { type: "button", label: "Mẫu mới bị mặn (làm lại nhiệm vụ 1)", visible: isLab, action: (s, api) => newSample(s, api, "salty") },
    { type: "button", label: "Mẫu mới khỏe mạnh", visible: isLab, action: (s, api) => newSample(s, api, "healthy") },
    { type: "select", key: "basin", label: "Bó rau đang ở", visible: isKitchen, options: [{ value: "board", label: "Trên thớt" }, { value: "fresh", label: "Chậu nước sạch (gần 0 %)" }, { value: "iso", label: "Chậu nước muối 0,9 %" }, { value: "mix", label: "Chậu nước tự pha" }], onChange: (s, api) => moveVeg(s, api, s.basin) },
    { type: "button", label: "Lấy bó rau héo khác", visible: isKitchen, action: (s, api) => newLeaf(s, api) },
    { type: "select", key: "bag", label: "Túi đang treo", visible: isWard, options: [{ value: "none", label: "Chưa treo túi nào" }, { value: "fresh", label: "Nước cất (0 %)" }, { value: "iso", label: "NaCl 0,9 %" }, { value: "mix", label: "NaCl tự pha" }], onChange: (s, api) => hang(s, api, s.bag) },
    { type: "select", key: "why", label: "Vì sao không bao giờ được truyền nước cất?", visible: s => isWard(s) && goodBag(s) !== null, options: [{ value: "none", label: "(chưa trả lời)" }, ...WHY_ASK.map(([value, label]) => ({ value, label }))], onChange: (s, api) => answerWhy(s, api, s.why) },
    { type: "heading", label: "Tùy chỉnh" },
    { type: "slider", key: "mix", label: "Độ mặn bình tự pha", ...MIX, unit: "%", digits: 1, onChange: mixChanged, onCommit: mixDone },
    { type: "checkbox", key: "faces", label: "Vẽ gương mặt cho tế bào" },
  ],
  readouts: [
    { label: "Độ mặn bên ngoài", value: s => (isLab(s) ? `${fmt(outside(s), 2)} %` : isKitchen(s) ? (basinStrength(s) === null ? "–" : `${fmt(basinStrength(s), 1)} %`) : `${fmt(bloodOutside(s), 2)} %`) },
    { label: "Hồng cầu", value: s => (isLab(s) ? (s.rbcBurst ? "đã vỡ" : pcw(s.rbc)) : isWard(s) ? (s.bloodBurst ? "đã vỡ" : pcw(s.blood)) : "–") },
    { label: "Tế bào thực vật", value: s => (isLab(s) ? (s.plantDead ? "đã chết" : pcw(s.plant)) : isKitchen(s) ? (s.leafDead ? "đã chết" : pcw(s.leaf)) : "–") },
    { label: "O₂ ngoài | trong hồng cầu", value: s => (isLab(s) && s.gas + s.rbcGas > 0.02 ? `${fmt(gasOutside(s), 2)} | ${s.rbcBurst ? "–" : fmt(s.rbcGas / s.rbc, 2)}` : "–") },
  ],
  pointer: {
    down(p, s, api, view) {
      wake(s);
      const g = geo(view, s);
      const b = buttons(s, g).find(q => inButton(q, p, q.kind === "answer" ? 0 : 3));
      if (b) { s._press = b.id; return true; }
      const base = { sx: p.x, sy: p.y, x: p.x, y: p.y, moved: false };
      if (isLab(s)) {
        const at = aim(s, g), slot = hitSlot(g, p);
        if (s._zoom > 0.5) { s._drag = { kind: "lens", ...base }; return true; }
        if (Math.hypot(p.x - at.x, p.y - at.y) < (g.small ? 21 : 26)) { s._drag = { kind: "ring", ...base }; return true; }
        if (slot) { s._drag = { kind: "pip", id: slot.id, ...base }; return true; }
        if (Math.hypot(p.x - g.lens.x, p.y - g.lens.y) < g.lens.r * 1.05) { s._drag = { kind: "lens", ...base }; return true; }
        for (const [id, hit] of [["rbc", Math.hypot(p.x - g.rbc.x, p.y - g.rbc.y) < g.R * 1.2], ["plant", inSuper(p, g.plant, g.plant.a * 1.15, g.plant.b * 1.2, 5)]]) if (hit) { s._drag = { kind: "cell", id, ...base }; return true; }
        return false;
      }
      if (isKitchen(s)) {
        const v = vegPlace(s, g), slot = hitSlot(g, p);
        if (Math.abs(p.x - v.x) < 88 * v.k && p.y < v.y + 20 && p.y > v.y - 125 * v.k) { s._drag = { kind: "veg", ...base }; return true; }
        if (slot) { s._drag = { kind: "slot", id: slot.id, ...base }; return true; }
        return false;
      }
      const slot = hitSlot(g, p), onHook = s.bag !== "none" && Math.abs(p.x - g.hook.x) < 50 * g.bagK && p.y > g.hook.y - 8 && p.y < g.hook.y + 134 * g.bagK;
      if (onHook || (slot && s.bag !== slot.id)) { s._drag = { kind: "bag", id: onHook ? s.bag : slot.id, ...base }; return true; }
      return false;
    },
    move(p, s, api, view) {
      const d = s._drag;
      if (!d) return;
      const g = geo(view, s);
      d.x = p.x; d.y = p.y;
      if (!d.moved && Math.hypot(p.x - d.sx, p.y - d.sy) > 6) d.moved = true;
      if (!d.moved) return;
      if (d.kind === "pip") {
        if (s._pip?.mode !== "hand") s._pip = { mode: "hand", liquid: d.id, t: 0, wait: 0.14 };
        // held by the bulb, but the tip never hides under the bottom edge
        s._pip.x = p.x; s._pip.y = Math.max(p.y - (g.small ? 24 : 30), g.head * 0.4);
      }
      if (d.kind === "veg") {
        const slot = hitSlot(g, { x: p.x, y: p.y + 40 * g.veg });
        d.over = slot?.id ?? (p.y > g.rackY - (g.small ? 26 : 60) ? g.slots.find(q => Math.abs(p.x - q.cx) < q.w / 2)?.id : null) ?? null;
      }
      if (d.kind === "bag") d.over = Math.hypot(p.x - g.hook.x, p.y - g.hook.y - 60 * g.bagK) < (g.small ? 62 : 130);
    },
    up(p, s, api, view) {
      const g = geo(view, s);
      if (s._press) {
        const b = buttons(s, g).find(q => q.id === s._press);
        s._press = null;
        if (b && inButton(b, p, 6)) press(s, api, b);
        return;
      }
      const d = s._drag;
      s._drag = null;
      if (!d) return;
      const toLens = id => { if (s.lens === id) return; s.lens = id; s._lens = null; api.emit("param", { key: "lens", value: id }, "param"); };
      if (d.kind === "lens") { if (!d.moved) s._zoomed = !s._zoomed; }
      else if (d.kind === "cell") toLens(d.id);
      else if (d.kind === "ring") {
        if (!d.moved) return;
        toLens(Math.hypot(p.x - g.rbc.x, p.y - g.rbc.y) < Math.hypot(p.x - g.plant.x, p.y - g.plant.y) ? "rbc" : "plant");
      } else if (d.kind === "pip") {
        if (!d.moved) { s.liquid = d.id; autoDrip(s, d.id, 1); } else if (s._pip) { s._pip.mode = "back"; s._pip.t = 0; }
      } else if (d.kind === "slot") moveVeg(s, api, d.id);
      else if (d.kind === "veg") {
        if (!d.moved) return;
        const to = d.over ?? (Math.hypot(p.x - g.board.x, (p.y - g.board.y) * 1.2) < (g.small ? 95 : 200) ? "board" : null);
        if (to && to !== s.basin) moveVeg(s, api, to);
      } else if (d.kind === "bag") {
        if (!d.moved) { if (s.bag !== d.id) hang(s, api, d.id); }
        else if (d.over && s.bag !== d.id) hang(s, api, d.id);
        else if (!d.over && s.bag === d.id) hang(s, api, "none");
      }
    },
    hover(p, s, api, view) {
      if (!s._asked) return;
      const g = geo(view, s), b = buttons(s, g).find(q => inButton(q, p, q.kind === "answer" ? 0 : 3));
      let cursor = b ? "pointer" : "";
      s._hover = b?.id ?? null;
      if (!b) {
        const slot = hitSlot(g, p);
        if (isLab(s)) {
          const at = aim(s, g);
          if (s._zoom < 0.5 && Math.hypot(p.x - at.x, p.y - at.y) < 26) { s._hover = "ring"; cursor = "grab"; }
          else if (slot) { s._hover = `pip-${slot.id}`; cursor = "grab"; }
          else if (Math.hypot(p.x - g.lens.x, p.y - g.lens.y) < g.lens.r) cursor = s._zoomed ? "zoom-out" : "zoom-in";
        } else if (isKitchen(s)) {
          const v = vegPlace(s, g);
          if (Math.abs(p.x - v.x) < 88 * v.k && p.y < v.y + 20 && p.y > v.y - 125 * v.k) { s._hover = "veg"; cursor = "grab"; }
          else if (slot) { s._hover = `basin-${slot.id}`; cursor = "pointer"; }
        } else if (slot) { s._hover = `bag-${slot.id}`; cursor = "grab"; }
      }
      document.querySelector("canvas").style.cursor = cursor;
    },
  },
  draw: paint,
});

// The kit clears the canvas when the stage changes size and draws again on the next frame, which shows one
// empty frame. Paint in the same frame instead (this observer runs after the kit's).
const stage = document.querySelector(".stage"), canvas = stage.querySelector("canvas");
new ResizeObserver(() => {
  const r = stage.getBoundingClientRect();
  paint(canvas.getContext("2d"), sim.state, { w: Math.max(1, Math.floor(r.width)), h: Math.max(1, Math.floor(r.height)) });
}).observe(stage);
