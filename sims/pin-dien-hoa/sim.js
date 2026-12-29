import { mount, clamp } from "../../kit/v1/kit.js";
import {
  BENCH, JOBS, JOB_IDS, KINDS, LEMON, NIGHT, NOTES, RADIO, SAFETY, STRIP,
  act, actions, ampere, anodeHalf, beat, both, cathodeHalf, cell, dip, doneJobs, enough, flow, hasLadder, initialState, led, masses, message, metal, overall, question, roles, sanitize, signed, tick, tray, vn, voltage, wired,
} from "./model.js";

const FONT = 'system-ui, -apple-system, "Segoe UI", Roboto, sans-serif';
const TAU = Math.PI * 2;
// a red fishermen's hut, a teal storm behind the glass, a yellow oilskin
const INK = "#22303a", PAPER = "#fff8ea", SOFT = "#5c6a70", RED = "#9d3b2c", DARK = "#5e2119", CREAM = "#f6ead0", OIL = "#f8c630", CORAL = "#d9482f", TEAL = "#175a66", GOOD = "#13694a", WARN = "#a5340f", VOLT = "#ffe25a";
const MINUS = "#1f56b8", PLUS = "#c22f22";
const LOOK = { // dark edge, highlight, body of each metal; colour and opacity of its solution
  Zn: { m: ["#6f8290", "#dfe9ef", "#a9bbc7"], sol: "#d3ebee", a: 0.5 }, Fe: { m: ["#3b4146", "#8f989e", "#626b71"], sol: "#b9dfb0", a: 0.66 },
  Ni: { m: ["#7c775f", "#ebe7d3", "#b9b397"], sol: "#69c79a", a: 0.72 }, Cu: { m: ["#8b3d17", "#f3ab78", "#c9682f"], sol: "#3a9be6", a: 0.8 }, Ag: { m: ["#8d8f9c", "#ffffff", "#d9dbe4"], sol: "#dfe9f3", a: 0.5 },
};
const ION = { "Zn²⁺": "#4d6b86", "Fe²⁺": "#3f7d3a", "Ni²⁺": "#1d7a5e", "Cu²⁺": "#1553b5", "Ag⁺": "#6c5f86", "SO₄²⁻": "#b06a00", "NO₃⁻": "#c04a1e", "K⁺": "#7a3fc0", "H⁺": "#c02f56" };
const anionOf = m => (m.id === "Ag" ? "NO₃⁻" : "SO₄²⁻");
const chargeOf = t => (t.endsWith("²⁺") ? 2 : t.endsWith("²⁻") ? -2 : t.endsWith("⁺") ? 1 : -1);
const easeOut = t => 1 - (1 - t) ** 3;
const mix = (a, b, t) => a + (b - a) * t;
const rnd = (a, b) => { const v = Math.sin(a * 12.9898 + b * 78.233) * 43758.5453; return v - Math.floor(v); };
const inside = (p, r, pad = 0) => p.x >= r.x - pad && p.x <= r.x + r.w + pad && p.y >= r.y - pad && p.y <= r.y + r.h + pad;
const sideX = side => (side === "L" ? -1 : 1);

// ---------- drawing helpers ----------
const rr = (ctx, x, y, w, h, r) => { ctx.beginPath(); ctx.roundRect(x, y, w, h, r); };
const oval = (ctx, x, y, a, b = a, rot = 0) => { ctx.beginPath(); ctx.ellipse(x, y, a, b, rot, 0, TAU); ctx.fill(); };
const poly = (ctx, ...p) => { ctx.beginPath(); for (let i = 0; i < p.length; i += 2) ctx.lineTo(p[i], p[i + 1]); ctx.closePath(); ctx.fill(); };
const line = (ctx, color, width, ...p) => { ctx.strokeStyle = color; ctx.lineWidth = width; ctx.lineCap = ctx.lineJoin = "round"; ctx.beginPath(); for (let i = 0; i < p.length; i += 2) ctx.lineTo(p[i], p[i + 1]); ctx.stroke(); };
const grad = (ctx, x0, y0, x1, y1, ...c) => { const g = ctx.createLinearGradient(x0, y0, x1, y1); c.forEach((v, i) => g.addColorStop(i / (c.length - 1), v)); return g; };
const glow = (ctx, x, y, r, color, a) => { if (a <= 0) return; ctx.save(); ctx.globalAlpha *= a; const g = ctx.createRadialGradient(x, y, 0, x, y, r); g.addColorStop(0, color); g.addColorStop(1, "rgba(255,255,255,0)"); ctx.fillStyle = g; ctx.fillRect(x - r, y - r, 2 * r, 2 * r); ctx.restore(); };
const at = (ctx, x, y, k, draw, rot = 0) => { ctx.save(); ctx.translate(x, y); if (rot) ctx.rotate(rot); ctx.scale(k, k); draw(); ctx.restore(); };
function txt(ctx, text, x, y, { size = 14, weight = 600, color = INK, align = "left", halo, maxW } = {}) {
  ctx.font = `${weight} ${size}px ${FONT}`;
  if (maxW) { const w = ctx.measureText(text).width; if (w > maxW) ctx.font = `${weight} ${(size * maxW) / w}px ${FONT}`; }
  ctx.textAlign = align; ctx.textBaseline = "middle";
  if (halo) { ctx.strokeStyle = halo; ctx.lineWidth = Math.max(2.5, size * 0.3); ctx.lineJoin = "round"; ctx.strokeText(text, x, y); }
  ctx.fillStyle = color; ctx.fillText(text, x, y);
}
const wraps = new Map();
function wrap(ctx, text, w, h, size, min, weight, lh) {
  const key = `${text}|${w}|${h}|${size}|${weight}`, hit = wraps.get(key);
  if (hit) return hit;
  let lines;
  for (; ; size -= 0.5) {
    ctx.font = `${weight} ${size}px ${FONT}`;
    lines = [""];
    for (const word of text.split(" ")) {
      const next = lines.at(-1) ? `${lines.at(-1)} ${word}` : word;
      if (ctx.measureText(next).width > w && lines.at(-1)) lines.push(word); else lines[lines.length - 1] = next;
    }
    if (lines.length * size * lh <= h || size <= min) break;
  }
  if (wraps.size > 300) wraps.clear();
  wraps.set(key, { lines, size });
  return { lines, size };
}
/** Text in a box, set smaller until it fits. */
function block(ctx, text, x, y, w, h, { size = 16, min = 8, weight = 600, color = INK, lh = 1.28, align = "left" } = {}) {
  const t = wrap(ctx, text, w, h, size, min, weight, lh), step = t.size * lh;
  let y1 = y + (h - t.lines.length * step) / 2 + step / 2;
  for (const l of t.lines) { txt(ctx, l, align === "center" ? x + w / 2 : x, y1, { size: t.size, weight, color, align }); y1 += step; }
}
function card(ctx, x, y, w, h, r, fill = PAPER, depth = 6) {
  ctx.save(); ctx.shadowColor = "rgba(10,20,28,.4)"; ctx.shadowBlur = depth * 1.8; ctx.shadowOffsetY = depth * 0.6;
  ctx.fillStyle = fill; rr(ctx, x, y, w, h, r); ctx.fill(); ctx.restore();
}
const sheets = new Map();
/** A picture painted once per size and key, then reused. */
function sheet(name, w, h, key, paint) {
  const dpr = window.devicePixelRatio || 1, full = `${w}x${h}|${dpr}|${key}`, old = sheets.get(name);
  if (old?.full === full) return old.cv;
  const cv = document.createElement("canvas");
  cv.width = Math.max(1, Math.round(w * dpr)); cv.height = Math.max(1, Math.round(h * dpr));
  const q = cv.getContext("2d"); q.scale(dpr, dpr); paint(q);
  sheets.set(name, { full, cv });
  return cv;
}

// ---------- layout ----------
let geoNow = null;
const isSingle = s => s.job === "dip" && s.step < 4;
function geo(view, s) {
  const { w, h } = view, small = w < 560 || h < 560, pad = small ? 4 : 12;
  const tabH = small ? 24 : 40, footH = small ? 11 : 18;
  const bub = { x: pad, y: tabH + (small ? 3 : 9), w: w - 2 * pad, h: small ? 76 : 108 };
  const drawer = { x: pad, w: w - 2 * pad, h: small ? 50 : 86 };
  drawer.y = h - footH - drawer.h - (small ? 0 : 3);
  const top = bub.y + bub.h + (small ? 3 : 10), bottom = drawer.y - (small ? 2 : 8);
  const ladW = hasLadder(s) ? (small ? 66 : 150) : 0, A = w - ladW, one = isSingle(s);
  const labH = small ? 28 : 50, bench = bottom - labH, H = bench - top;
  const bh = Math.min(H * (small ? 0.53 : 0.47), 250), rim = bench - bh, ew = (small ? 17 : 34) * (s.big ? 1.6 : 1);
  const spread = Math.min(A, 1000) * 0.27;
  const beaker = (cx, bw, side) => {
    const x = cx - bw / 2, liquid = rim + bh * (s.full ? 0.1 : 0.2), sx = one ? cx - bw * 0.22 : cx + sideX(side) * bw * 0.33, inner = -sideX(side);
    const lip = one ? { x0: sx + ew / 2, x1: x + bw * 0.86 } : inner > 0 ? { x0: sx + ew / 2, x1: x + bw } : { x0: x, x1: sx - ew / 2 };
    return { side, x, y: rim, w: bw, h: bh, cx, liquid, sx, inner, edge: sx + (inner * ew) / 2, leg: cx + inner * bw * 0.28, ion: { x0: lip.x0 + (small ? 10 : 18), x1: lip.x1 - (small ? 11 : 21), y0: liquid + (small ? 11 : 20), y1: bench - (small ? 10 : 18) } };
  };
  const bw = Math.min(small ? 118 : 240, A * 0.33);
  const L = beaker(A / 2 - spread, bw, "L"), R = one ? beaker(A * 0.62, small ? 156 : 300, "R") : beaker(A / 2 + spread, bw, "R");
  if (one) { R.inner = 1; R.edge = R.sx + ew / 2; }
  const tube = small ? 23 : 38, arch = rim - (small ? 17 : 38);
  const strip = one ? { top: rim - (small ? 14 : 30), len: bh * 0.62 + (small ? 14 : 30) } : { top: rim - (small ? 29 : 50), len: bh * 0.84 + (small ? 29 : 50) };
  const kind = one || s.job === "bridge" || s.job === "dip" || s.job === "weigh" || s.job === "free" ? "lamp" : s.job === "pole" ? "meter" : s.job === "radio" ? "radio" : "led";
  const size = { lamp: small ? [30, 42] : [66, 94], led: small ? [38, 46] : [72, 88], meter: small ? [112, 58] : [232, 122], radio: small ? [116, 60] : [250, 124] }[kind];
  const dev = { kind, w: size[0], h: size[1], cx: one ? A * 0.17 : A / 2, y: top + (small ? 1 : 6) };
  dev.x = dev.cx - dev.w / 2;
  const ty = dev.y + (kind === "lamp" || kind === "led" ? (small ? 6 : 12) : dev.h * 0.72);
  const win = { x: small ? 5 : 26, y: top - (small ? 2 : 4), w: A - (small ? 10 : 52), h: bench - top - (small ? 8 : 18) };
  return { w, h, small, pad, tabH, footH, bub, drawer, top, bottom, A, ladW, labH, bench, bh, rim, ew, L, R, one, tube, arch, strip, dev, tl: { x: dev.x + 1, y: ty }, tr: { x: dev.x + dev.w - 1, y: ty }, win, r: small ? 9.5 : 16, re: small ? 4 : 6.5, k: small ? 0.5 : 1, mouth: rim + bh * 0.55 };
}
function tabs(s, g) {
  const wide = g.small ? 116 : 0, n = JOB_IDS.length, w = (g.w - wide) / (g.small ? n - 1 : n);
  let x = 0;
  return JOB_IDS.map((id, i) => { const tw = g.small && id === s.job ? wide : w, t = { kind: "tab", id, n: i + 1, x, y: 0, w: tw, h: g.tabH }; x += tw; return t; });
}
/** The buttons in the keeper's bubble. */
function pills(s, g) {
  const items = actions(s).filter(a => a.scene), gap = g.small ? 4 : 10, h = g.small ? 28 : 38, left = g.bub.x + (g.small ? 5 : 104), full = g.bub.x + g.bub.w - (g.small ? 5 : 12) - left;
  if (!items.length) return [];
  const w = items[0].guess ? (full - gap * (items.length - 1)) / items.length : g.small ? 112 : 170;
  let x = items[0].guess ? left : left + full - items.length * w - (items.length - 1) * gap;
  return items.map(b => { const o = { kind: "act", ...b, x, y: g.bub.y + g.bub.h - h - (g.small ? 4 : 10), w, h }; x += w + gap; return o; });
}
function slots(s, g) {
  const items = tray(s), gap = g.small ? 3 : 8, w = Math.min(g.small ? 108 : 170, (g.drawer.w - 12 - gap * (items.length - 1)) / Math.max(1, items.length));
  const x0 = g.w / 2 - (w * items.length + gap * (items.length - 1)) / 2;
  return items.map((id, i) => ({ kind: "slot", id, x: x0 + i * (w + gap), y: g.drawer.y + (g.small ? 3 : 6), w, h: g.drawer.h - (g.small ? 6 : 12) }));
}
const scaleBox = g => ({ x: g.w / 2 - (g.small ? 62 : 120), y: g.drawer.y + (g.small ? 4 : 8), w: g.small ? 124 : 240, h: g.drawer.h - (g.small ? 6 : 12) });
const hasMoon = s => s.job === "weigh" || s.job === "free";
const canNight = s => (s.job === "weigh" && (s.step === 1 || s.step === 4)) || (s.job === "free" && s.closed);
function moonAt(s, g, h = s.hours) {
  const q = h / NIGHT, r = g.small ? 11 : 21;
  return { x: g.win.x + g.win.w * (0.1 + 0.8 * q), y: g.top + (g.small ? 24 : 62) - Math.sin(q * Math.PI) * (g.small ? 6 : 26), r };
}
function lemonsAt(s, g) {
  const n = s.lemons, step = Math.min(g.A / n, g.small ? 100 : 230), w = Math.min(step - (g.small ? 10 : 22), g.small ? 82 : 178), h = w * 0.66;
  return Array.from({ length: n }, (_, i) => { const cx = g.A / 2 + (i - (n - 1) / 2) * step; return { i, cx, cy: g.bench - h * 0.46, w, h, nail: cx - w * 0.24, leaf: cx + w * 0.24, top: g.bench - h * 0.92 - (g.small ? 12 : 26) }; });
}

// ---------- paths of wire and bridge ----------
const bez = (p0, p1, p2, p3, n = 18) => Array.from({ length: n + 1 }, (_, i) => { const t = i / n, u = 1 - t; return { x: u * u * u * p0.x + 3 * u * u * t * p1.x + 3 * u * t * t * p2.x + t * t * t * p3.x, y: u * u * u * p0.y + 3 * u * u * t * p1.y + 3 * u * t * t * p2.y + t * t * t * p3.y }; });
const wire = (a, b) => bez(a, { x: mix(a.x, b.x, 0.45), y: a.y + 2 }, { x: b.x, y: mix(a.y, b.y, 0.05) }, b);
function measure(points) { let d = 0; const len = points.map((p, i) => (d += i ? Math.hypot(p.x - points[i - 1].x, p.y - points[i - 1].y) : 0)); return { points, len, total: d }; }
function along(path, d) {
  let i = 1;
  while (i < path.len.length - 1 && path.len[i] < d) i++;
  const a = path.points[i - 1], b = path.points[i], q = clamp((d - path.len[i - 1]) / (path.len[i] - path.len[i - 1] || 1), 0, 1);
  return { x: mix(a.x, b.x, q), y: mix(a.y, b.y, q), a: Math.atan2(b.y - a.y, b.x - a.x) };
}
const trace = (ctx, points) => { ctx.beginPath(); points.forEach(p => ctx.lineTo(p.x, p.y)); };
const clip = (g, side) => ({ x: g[side].sx, y: g.strip.top + (g.small ? 3 : 6) });
/** From the foot of the left strip, over the lamp, to the foot of the right strip. */
function circuitPath(g) {
  const l = clip(g, "L"), r = clip(g, "R"), foot = g.liquidFoot ?? g.bench - g.bh * 0.3;
  return measure([{ x: l.x, y: foot }, ...wire(g.tl, l).reverse(), ...wire(g.tr, r), { x: r.x, y: foot }]);
}
function bridgePath(g, dy = 0) {
  const a = g.L.leg, b = g.R.leg, y = g.arch + dy, q = g.small ? 16 : 30, m = g.mouth + dy;
  const arc = (cx, cy, from) => Array.from({ length: 7 }, (_, i) => { const t = from + (i / 6) * (Math.PI / 2); return { x: cx + q * Math.cos(t), y: cy + q * Math.sin(t) }; });
  return measure([{ x: a, y: m }, ...arc(a + q, y + q, Math.PI), ...arc(b - q, y + q, 1.5 * Math.PI), { x: b, y: m }]);
}

// ---------- ions: a schematic handful, always neutral while the bridge works ----------
const put = (list, t, x, y, more) => { const o = { t, x, y, vx: 0, vy: 0, life: 0, ...more }; list.push(o); return o; };
function fill(s, g, side) {
  const box = g[side].ion, m = metal(side === "L" ? s.left : s.right), out = [], seed = side === "L" ? 1 : 40;
  const few = g.small && anodeSide(s) === side ? 1 : 0, cat = g.one || (m.z === 1 && !(g.small && g.ladW)) ? 4 : 3 - few, an = cat, all = [];
  for (let i = 0; i < Math.max(cat, an); i++) { if (i < cat) all.push(m.ion); if (i < an) all.push(anionOf(m)); }
  const cols = g.one ? 4 : 2, rows = Math.ceil(all.length / cols);
  all.forEach((t, i) => put(out, t, mix(box.x0, box.x1, ((i % cols) + 0.5 + (rnd(i, seed) - 0.5) * 0.3) / cols), mix(box.y0, box.y1, (Math.floor(i / cols) + 0.5 + (rnd(i, seed + 3) - 0.5) * 0.3) / rows), { life: 1 }));
  for (let i = 0; i < 45; i++) drift(out, box, g, 1 / 30, s.bridge === "none" || g.one ? null : g[side]); // spread out before the first frame
  for (const o of out) { o.vx *= 0.2; o.vy *= 0.2; }
  return out;
}
const anodeSide = s => (cell(s).anodeSide === "left" ? "L" : "R");
const ionKey = (s, g, side) => `${s.job}|${anodeSide(s) === side}|${g.one}|${side === "L" ? s.left : s.right}|${g.w}x${g.h}|${g.one ? `${s.g2}${s.step < 2}` : ""}|${s.job === "bridge" && s.step >= 3}`;
function ensureIons(s, g) {
  for (const side of ["L", "R"]) {
    const key = ionKey(s, g, side);
    if (s._ions[side]?.key === key) continue;
    s._ions[side] = { key, list: fill(s, g, side) };
    s._beats = 0;
    if (g.one && s.step >= 3) for (const o of s._ions[side].list) if (o.t === "Cu²⁺") o.t = "Zn²⁺";
  }
}
function drift(list, box, g, dt, leg) {
  const r = g.r;
  for (let i = 0; i < list.length; i++) {
    const a = list[i];
    a.life = Math.min(1, a.life + dt * 2.5);
    if (a.gone != null && (a.gone -= dt * 1.6) <= 0) { list.splice(i--, 1); continue; }
    if (a.go) { a.go.q = Math.min(1, a.go.q + dt * 1.7); a.x = mix(a.go.x0, a.go.x, a.go.q); a.y = mix(a.go.y0, a.go.y, a.go.q); if (a.go.q >= 1) { list.splice(i--, 1); a.go.done?.(); } continue; }
    a.vx += (Math.random() - 0.5) * 260 * g.k * dt; a.vy += (Math.random() - 0.5) * 260 * g.k * dt;
    for (let j = i + 1; j < list.length; j++) {
      const b = list[j], dx = (a.x - b.x) * 0.9, dy = (a.y - b.y) * 1.2, d = Math.hypot(dx, dy) || 1, want = r * 2.6;
      if (d < want) { const f = (want - d) * 85 * dt; a.vx += (dx / d) * f; a.vy += (dy / d) * f; if (!b.go) { b.vx -= (dx / d) * f; b.vy -= (dy / d) * f; } }
    }
    if (leg && a.y < g.mouth + r && Math.abs(a.x - leg.leg) < g.tube / 2 + r) { a.vx -= leg.inner * 260 * g.k * dt; a.vy += 170 * g.k * dt; } // keep clear of the bridge
    const f = Math.exp(-2.6 * dt); a.vx *= f; a.vy *= f;
    a.x += a.vx * dt; a.y += a.vy * dt;
    if (a.x < box.x0) { a.x += (box.x0 - a.x) * Math.min(1, dt * 8); a.vx = Math.abs(a.vx) * 0.5; } if (a.x > box.x1) { a.x += (box.x1 - a.x) * Math.min(1, dt * 8); a.vx = -Math.abs(a.vx) * 0.5; }
    if (a.y < box.y0) { a.y = box.y0; a.vy = Math.abs(a.vy) * 0.5; } if (a.y > box.y1) { a.y = box.y1; a.vy = -Math.abs(a.vy) * 0.5; }
  }
}
const alive = o => o.gone == null && !o.go;
/** A metal ion of the solution goes to the strip and becomes metal. */
function land(list, ion, b, done) {
  const o = list.filter(q => alive(q) && q.t === ion).sort((p, q) => Math.abs(p.x - b.edge) - Math.abs(q.x - b.edge))[0];
  if (!o) return null;
  o.go = { q: 0, x0: o.x, y0: o.y, x: b.edge, y: o.y, done };
  return o;
}
const fade = (list, t, n) => { for (const o of list.filter(q => alive(q) && q.t === t).slice(0, n)) o.gone = 1; };
/** Two electrons have gone round: one step of the anode, the cathode and the bridge (see beat() in the model). */
function onBeat(s, g) {
  const c = cell(s), b = beat(c.anode, c.cathode), an = c.anodeSide === "left" ? "L" : "R", ca = an === "L" ? "R" : "L";
  const P = g[an], Q = g[ca], A = s._ions[an].list, C = s._ions[ca].list, shown = !(s.job === "bridge" && s.step < 3), y = () => mix(P.ion.y0, P.ion.y1, 0.15 + 0.7 * Math.random());
  s._beats++;
  const bridged = s.bridge === "salt";
  for (let i = 0; i < b.anodeIons; i++) put(A, c.anode.ion, P.edge, y(), { vx: P.inner * 60 * g.k });
  for (let i = 0; i < b.cathodeIons; i++) land(C, c.cathode.ion, Q, () => { s._flash = { side: ca, t: 0 }; });
  if (bridged && shown) {
    for (let i = 0; i < b.nitrate; i++) put(A, "NO₃⁻", P.leg + (i - 0.5) * 6, g.mouth + 8 * g.k + i * 4, { vy: 40 * g.k });
    for (let i = 0; i < b.potassium; i++) put(C, "K⁺", Q.leg + (i - 0.5) * 6, g.mouth + 8 * g.k + i * 4, { vy: 40 * g.k });
  }
  if (!bridged) return;
  // the beakers hold far more ions than are drawn: neutral groups come and go so that the picture stays readable
  const count = (list, t) => list.filter(q => alive(q) && q.t === t).length;
  if (shown ? count(A, "NO₃⁻") > 2 : count(A, c.anode.ion) > 3) { fade(A, c.anode.ion, 1); if (shown) fade(A, "NO₃⁻", 2); }
  if (!shown || count(C, "K⁺") > 2) {
    for (let i = 0; i < b.cathodeIons; i++) put(C, c.cathode.ion, mix(Q.ion.x0, Q.ion.x1, Math.random()), mix(Q.ion.y0, Q.ion.y1, Math.random()));
    if (shown) fade(C, "K⁺", 2);
  }
}

// ---------- what the learner does ----------
function wake(s) {
  if (s._clock != null) return;
  Object.assign(s, { _clock: 0, _ions: {}, _beats: 0, _phase: 0, _glow: 0, _needle: 0, _dy: 0, _temp: dip(s.react).T, _keep: {}, _dipBeats: 0 });
  keep(s);
  s._glow = flow(s) ? 1 : 0; s._needle = wired(s) ? voltage(s) : 0;
}
const KEEP = ["left", "right", "lemons", "hours", "big", "full"];
const keep = s => { for (const key of KEEP) s._keep[key] = s[key]; };
const say = (s, text, x, y) => { s._say = { text, x, y, t: 3.2 }; };
function report(api, name, data) {
  switch (name) {
    case "guessed": api.emit("guessed", data, "action"); break;
    case "zinc-dropped": api.emit("zinc-dropped", data, "action"); break;
    case "bridge-lifted": api.emit("bridge-lifted", data, "action"); break;
    case "half-cell-placed": api.emit("half-cell-placed", data, "action"); break;
    case "switched": api.emit("switched", data, "action"); break;
    case "job-opened": api.emit("job-opened", data, "action"); break;
    case "job-restarted": api.emit("job-restarted", data, "action"); break;
    case "dip-finished": api.emit("dip-finished", data, "result"); break;
    case "bridge-tried": api.emit("bridge-tried", data, "result"); break;
    case "cell-measured": api.emit("cell-measured", data, "result"); break;
    case "led-tested": api.emit("led-tested", data, "result"); break;
    case "night-passed": api.emit("night-passed", data, "result"); break;
    case "strip-weighed": api.emit("strip-weighed", data, "result"); break;
    case "prediction-correct": api.emit("prediction-correct", data, "goal"); break;
    case "job-done": api.emit("job-done", data, "goal"); break;
    case "storm-over": api.emit("storm-over", data, "goal"); break;
  }
}
function hear(s, api, events) {
  for (const [name, data] of events) {
    report(api, name, data);
    if (name === "prediction-correct") s._cheer = 1.6;
    if (name === "job-done") s._party = { t: 0, big: true };
    else if (name === "prediction-correct" && !s._party) s._party = { t: 0, big: false };
  }
}
/** Every action goes through the model, whether it comes from the scene or from the panel. */
function perform(s, api, id) {
  wake(s);
  const job = s.job, events = act(s, id);
  if (!events) return false;
  if (s.job !== job || /^(redo|job|next)/.test(id)) { s._party = s._say = s._onScale = s._last = null; s._ions = {}; s._phase = 0; }
  if (/^(dip|guess:(more|stir))$/.test(id)) { s._ions = {}; s._dipBeats = 0; s._temp = 25; }
  if (id.startsWith("weigh:")) s._onScale = { side: id.slice(-1), t: 0 };
  if (id === "lift") s._last = { t: 0 }; // one last pair of electrons gets across, then the charge holds the rest back
  if (/^put:/.test(id)) s._drop = { side: id[4], t: 0 };
  if (id.startsWith("bridge:")) s._settle = 0;
  s._say = null;
  hear(s, api, events);
  keep(s);
  api.sync();
  return true;
}
/** A kit control has already written the new value: give the model the old state back and let it decide. */
const viaModel = (key, id) => (s, api) => {
  wake(s);
  const value = s[key];
  s[key] = s._keep[key];
  if (value !== s[key] && !perform(s, api, id(value))) {
    if (s.job === "pole") say(s, "Giữ copper ở cốc trái, thay thanh bên phải bằng kim loại khác.", geoNow?.R.cx ?? 100, (geoNow?.rim ?? 100) - 10);
    api.sync();
  }
};
function press(s, api, b) {
  if (b.kind === "tab") { if (b.id !== s.job) { perform(s, api, `job:${b.id}`); api.emit("param", { key: "job", value: s.job }, "param"); } return; }
  perform(s, api, b.id);
}

/** Which beaker (or gap between them) a dragged thing hangs over. */
function targetAt(p, s, g, id) {
  const near = b => p.x > b.x - 14 && p.x < b.x + b.w + 14 && p.y > g.strip.top - 24 && p.y < g.bottom;
  if (id === "strip") return near(g.R) || (Math.abs(p.x - g.R.sx) < g.R.w * 0.6 && p.y > g.rim - 10) ? "R" : null;
  if (["wire", "glass", "salt"].includes(id)) return p.x > g.L.x && p.x < g.R.x + g.R.w && p.y > g.top && p.y < g.bench + 6 ? "gap" : null;
  if (id === "lemon") return p.y > g.top && p.y < g.bottom ? "row" : null;
  if (id === "nailCu" || id === "nailZn") return p.y > g.top && p.y < g.bottom ? "row" : null;
  if (id === "weigh") { const q = scaleBox(g); return inside(p, q, g.small ? 16 : 24) ? "scale" : null; }
  return near(g.L) ? "L" : near(g.R) ? "R" : null;
}
function dropped(s, api, g, d, p) {
  const to = targetAt(p, s, g, d.what), miss = text => say(s, text, p.x, p.y - 12);
  if (d.what === "strip") return to ? perform(s, api, "dip") : miss("Thả thanh zinc vào trong cốc nhé.");
  if (d.what === "flag") return to ? perform(s, api, `guess:${s[to === "L" ? "left" : "right"]}`) : miss("Cắm cờ − lên thanh ở cốc trái hoặc cốc phải.");
  if (BENCH.includes(d.what)) {
    if (!to) return miss("Thả vào cốc trái hoặc cốc phải.");
    if (!perform(s, api, `put:${to}:${d.what}`)) miss("Giữ copper ở cốc trái, thả thanh mới vào cốc bên phải.");
    return;
  }
  if (["wire", "glass", "salt"].includes(d.what)) {
    if (d.placed) { if (Math.hypot(p.x - d.sx, p.y - d.sy) > (g.small ? 34 : 70)) perform(s, api, "lift"); return; }
    if (s.step === 0 && s.job === "bridge") return miss("Đoán trước đã, rồi mới thử.");
    return to ? perform(s, api, `bridge:${d.what}`) : miss("Bắc qua hai cốc nhé.");
  }
  if (d.what === "lemon") { if (d.placed) { if (!to || p.y > g.bench + 14) perform(s, api, `lemons:${s.lemons - 1}`); return; } return to ? perform(s, api, `lemons:${s.lemons + 1}`) || miss(`Bàn chỉ đủ chỗ cho ${LEMON.max} quả.`) : miss("Kéo quả chanh lên bàn."); }
  if (d.what === "nailCu" || d.what === "nailZn") return to ? perform(s, api, `nail:${d.what.slice(4)}`) : miss("Thả vào quả chanh.");
  if (d.what === "weigh") return to ? perform(s, api, `weigh:${d.side}`) : miss("Đặt thanh kim loại lên cân ở dưới.");
}
/** Something in the drawer was tapped instead of dragged: do it when there is only one way to use it. */
function tapped(s, api, g, slot) {
  const id = slot.id, x = slot.x + slot.w / 2, y = slot.y - 4;
  if (["wire", "glass", "salt"].includes(id)) return perform(s, api, s.bridge === id ? "lift" : `bridge:${id}`) || (s.step === 0 ? say(s, "Đoán trước đã, rồi mới thử.", x, y) : null);
  if (id === "big" || id === "full") { if (perform(s, api, id)) api.emit("param", { key: id, value: s[id] }, "param"); return; }
  if (id === "lemon") return perform(s, api, `lemons:${s.lemons + 1}`) || say(s, `Bàn chỉ đủ chỗ cho ${LEMON.max} quả.`, x, y);
  if (id.startsWith("nail")) return perform(s, api, `nail:${id.slice(4)}`);
  if (s.job === "pole" && BENCH.includes(id)) return perform(s, api, `put:R:${id}`);
  say(s, id === "flag" ? "Kéo cờ − lên thanh cháu đoán là cực âm." : `Kéo ${both(metal(id))} vào cốc trái hoặc cốc phải.`, x, y);
}
/** Things in the scene itself that can be taken by hand. */
function sceneItem(p, s, g) {
  const pad = g.small ? 14 : 12;
  if (canNight(s)) { const m = moonAt(s, g); if (Math.hypot(p.x - m.x, p.y - m.y) < m.r + pad) return { what: "moon" }; }
  if (s.job === "dip" && s.step === 1 && Math.abs(p.x - g.R.sx) < g.ew / 2 + pad + 6 && p.y > g.top - 4 && p.y < g.rim + 10) return { what: "strip" };
  if (s.job === "weigh" && [2, 5].includes(s.step)) for (const side of s.step === 5 ? ["R"] : ["L", "R"]) if (!s.weighed.includes(side) && Math.abs(p.x - g[side].sx) < g.ew / 2 + pad && p.y > g.strip.top - 10 && p.y < g.bench) return { what: "weigh", side };
  if (s.job === "lemon" && s.step > 0 && s.lemons > (s.step === 1 ? 1 : 2)) { const last = lemonsAt(s, g).at(-1); if (Math.abs(p.x - last.cx) < last.w / 2 && p.y > last.top && p.y < g.bench + 8) return { what: "lemon", placed: true }; }
  if (s.bridge !== "none" && !g.one && ((s.job === "bridge" && [1, 3, 4].includes(s.step)) || s.job === "free")) {
    const d = Math.min(...bridgePath(g).points.map(q => Math.hypot(q.x - p.x, q.y - p.y)));
    if (d < g.tube / 2 + pad || (p.x > g.L.leg && p.x < g.R.leg && Math.abs(p.y - g.arch) < g.tube / 2 + pad)) return { what: s.bridge, placed: true };
  }
  return null;
}
const canSwitch = s => (s.job === "radio" && s.step > 0) || s.job === "free";

// ---------- time ----------
function live(s, dt, api) {
  wake(s);
  s._clock += dt;
  const g = geoNow, before = s.step;
  const events = tick(s, dt);
  if (events.length || s.step !== before) { hear(s, api, events); api.sync(); }
  for (const key of ["_cheer"]) if (s[key] > 0) s[key] -= dt;
  if (s._say && (s._say.t -= dt) <= 0) s._say = null;
  if (s._party && (s._party.t += dt) > 3.2) s._party = null;
  if (s._flash && (s._flash.t += dt * 3) > 1) s._flash = null;
  if (s._drop && (s._drop.t += dt * 2.6) > 1) s._drop = null;
  if (s._settle != null && (s._settle += dt * 3) > 1) s._settle = null;
  if (s._onScale && (s._onScale.t += dt) > 2.4) s._onScale = null;
  const dir = flow(s), ease = (key, want, k) => { s[key] += (want - s[key]) * (1 - Math.exp(-k * dt)); };
  ease("_glow", dir ? (s.job === "lemon" ? clamp(0.35 + ampere(s) * 1400, 0, 1) : clamp(0.55 + ampere(s) * 3, 0.55, 1)) : 0, dir ? 7 : 3);
  ease("_needle", wired(s) ? voltage(s) : 0, 6);
  if (s.job === "dip") { ease("_dy", s.step >= 2 ? 1 : 0, 9); ease("_temp", dip(s.react).T, 5); }
  keep(s);
  if (!g) return;
  if (s.job === "lemon") { if (dir) s._phase += dt * (0.2 + ampere(s) * 500); return; }
  ensureIons(s, g);
  for (const side of ["L", "R"]) if (!(g.one && side === "L")) drift(s._ions[side].list, g[side].ion, g, dt, s.bridge === "none" || g.one ? null : g[side]);
  if (g.one) {
    const want = Math.floor(s.react * 4 + 1e-6);
    if (s.step === 2 && s._dipBeats < want) { s._dipBeats = want; const o = land(s._ions.R.list, "Cu²⁺", g.R, null); if (o) { s._hop = { t: 0, x: g.R.edge, y: o.y }; put(s._ions.R.list, "Zn²⁺", g.R.edge, o.y + 14 * g.k, { vx: 50 * g.k }); } }
    if (s._hop && (s._hop.t += dt * 1.3) > 1) s._hop = null;
    return;
  }
  if (dir) {
    const old = Math.floor(s._phase);
    s._phase += dt * clamp(0.32 + ampere(s) * 2.6, 0.3, 1);
    if (Math.floor(s._phase) > old) onBeat(s, g);
  } else if (s._last) {
    if (s._last.t === 0) { // the charge that is left behind when the bridge goes
      const c = cell(s), an = c.anodeSide === "left" ? "L" : "R", ca = an === "L" ? "R" : "L";
      put(s._ions[an].list, c.anode.ion, g[an].edge, mix(g[an].ion.y0, g[an].ion.y1, 0.5), {});
      land(s._ions[ca].list, c.cathode.ion, g[ca], null);
    }
    s._phase += dt * 0.8 * Math.max(0, 1 - s._last.t);
    s._last.t += dt;
    if (s._last.t > 1.2) s._last = null;
  }
}

// ---------- the hut, the window, the storm ----------
function paintHut(ctx, g) {
  ctx.fillStyle = grad(ctx, 0, g.tabH, 0, g.bench, "#7d2c21", RED, "#8a3226"); ctx.fillRect(0, 0, g.w, g.bench);
  const pw = g.small ? 22 : 46;
  for (let x = 0, i = 0; x < g.w; x += pw, i++) { ctx.fillStyle = i % 2 ? "rgba(0,0,0,.05)" : "rgba(255,220,190,.05)"; ctx.fillRect(x, 0, pw, g.bench); ctx.fillStyle = "rgba(50,10,5,.35)"; ctx.fillRect(x, 0, 1.4, g.bench); }
  // window frame
  const f = g.small ? 4 : 13, q = g.win;
  ctx.save(); ctx.shadowColor = "rgba(20,5,0,.6)"; ctx.shadowBlur = f * 2; ctx.fillStyle = CREAM; rr(ctx, q.x - f, q.y - f, q.w + 2 * f, q.h + 2 * f, f * 1.2); ctx.fill(); ctx.restore();
  ctx.fillStyle = "#d8c39a"; ctx.fillRect(q.x - f, q.y + q.h, q.w + 2 * f, f);
  // bench
  const y = g.bench - (g.small ? 9 : 20);
  ctx.fillStyle = grad(ctx, 0, y, 0, g.bottom, "#e9c48c", "#d3a166", "#a9743e"); ctx.fillRect(0, y, g.w, g.h - y);
  ctx.fillStyle = "rgba(255,245,220,.55)"; ctx.fillRect(0, y, g.w, g.small ? 1.5 : 3);
  for (let i = 0; i < (g.small ? 26 : 60); i++) { ctx.fillStyle = `rgba(110,62,24,${0.06 + rnd(i, 2) * 0.12})`; ctx.fillRect(rnd(i, 1) * g.w - 40, y + 4 + rnd(i, 3) * (g.bottom - y), 60 + rnd(i, 4) * 220, 1); }
  // drawer
  ctx.fillStyle = grad(ctx, 0, g.bottom, 0, g.h, "#6e2a1f", "#4a1912"); ctx.fillRect(0, g.bottom - 1, g.w, g.h - g.bottom + 1);
  ctx.fillStyle = "rgba(0,0,0,.28)"; rr(ctx, g.drawer.x, g.drawer.y, g.drawer.w, g.drawer.h, g.small ? 7 : 12); ctx.fill();
  if (g.ladW) { ctx.fillStyle = "rgba(0,0,0,.12)"; ctx.fillRect(g.A - 2, 0, g.ladW + 2, y); }
}
const hex = c => [1, 3, 5].map(i => parseInt(c.slice(i, i + 2), 16));
const blend = (a, b, t) => { const p = hex(a), q = hex(b); return `rgb(${p.map((v, i) => Math.round(mix(v, q[i], t))).join(",")})`; };
function drawOutside(ctx, s, g) {
  const q = g.win, t = s._clock, calm = hasMoon(s), dawn = calm ? (s.hours / NIGHT) ** 1.6 : 0, hy = q.y + q.h * (g.small ? 0.5 : 0.47), k = g.k, won = doneJobs(s).length;
  const sky = calm ? ["#13244a", "#33507f", "#7e88ad"].map((c, i) => blend(c, ["#6b86b8", "#f2a184", "#ffdf9e"][i], dawn)) : ["#142e3a", "#2b5660", "#86a99b"];
  const sea = calm ? ["#3f5f8b", "#142a4b"].map((c, i) => blend(c, ["#d79a8c", "#3c5f85"][i], dawn)) : ["#3d6f74", "#0f2f3a"];
  ctx.save(); rr(ctx, q.x, q.y, q.w, q.h, g.small ? 5 : 10); ctx.clip();
  ctx.fillStyle = grad(ctx, 0, q.y, 0, hy, ...sky); ctx.fillRect(q.x, q.y, q.w, hy - q.y);
  if (calm) for (let i = 0; i < 40; i++) { ctx.fillStyle = `rgba(255,250,225,${(1 - dawn) * (0.35 + 0.5 * Math.abs(Math.sin(t * 0.8 + i)))})`; ctx.fillRect(q.x + rnd(i, 8) * q.w, q.y + rnd(i, 9) * (hy - q.y) * 0.8, 1.6, 1.6); }
  else for (let i = 0; i < 11; i++) { // storm clouds
    const w = q.w * (0.16 + rnd(i, 5) * 0.16), x = q.x + ((rnd(i, 6) * q.w * 1.3 + t * (5 + rnd(i, 7) * 6) * k) % (q.w * 1.3)) - q.w * 0.15;
    ctx.fillStyle = i % 2 ? "rgba(16,38,48,.55)" : "rgba(60,96,104,.45)"; oval(ctx, x, q.y + rnd(i, 4) * (hy - q.y) * 0.5, w, w * 0.24); oval(ctx, x + w * 0.4, q.y + rnd(i, 4) * (hy - q.y) * 0.5 + w * 0.08, w * 0.6, w * 0.18);
  }
  if (hasMoon(s)) { const m = moonAt(s, g); glow(ctx, m.x, m.y, m.r * 4, "rgba(255,246,205,.8)", 0.5 * (1 - dawn * 0.4)); }
  ctx.fillStyle = grad(ctx, 0, hy, 0, q.y + q.h, ...sea); ctx.fillRect(q.x, hy, q.w, q.y + q.h - hy);
  // boat, nearer with every job done
  const bx = q.x + q.w * (0.07 + 0.055 * won), by = hy + (g.small ? 5 : 12) + Math.sin(t * 1.4) * (calm ? 1.5 : 4) * k;
  at(ctx, bx, by, g.small ? 0.52 : 1.05, () => {
    ctx.fillStyle = "#e8dcc0"; poly(ctx, -13, -8, -13, -22, 8, -22, 11, -8); ctx.fillStyle = "#254a55"; ctx.fillRect(-9, -18, 5, 5); ctx.fillRect(0, -18, 5, 5);
    ctx.fillStyle = CORAL; poly(ctx, -26, -9, 30, -10, 21, 6, -19, 6); line(ctx, "#3a2a22", 1.6, 10, -20, 10, -40); glow(ctx, 10, -40, 17, "rgba(255,214,110,.95)", 0.9); ctx.fillStyle = "#ffe9a8"; oval(ctx, 10, -40, 2.6);
  }, Math.sin(t * 1.1) * (calm ? 0.02 : 0.08));
  // the island: every finished job lights a house, all six light the tower
  const lx = q.x + q.w * 0.93, u = g.small ? 0.42 : 0.92, party = s._party?.big;
  ctx.fillStyle = blend("#12262d", "#5b4a55", dawn); ctx.beginPath(); ctx.moveTo(q.x + q.w * 0.56, hy + 3); ctx.quadraticCurveTo(q.x + q.w * 0.72, hy - 14 * u, q.x + q.w * 0.84, hy - 15 * u); ctx.quadraticCurveTo(q.x + q.w * 0.92, hy - 32 * u, q.x + q.w, hy - 24 * u); ctx.lineTo(q.x + q.w, hy + 4); ctx.fill();
  for (let i = 0; i < 6; i++) { const x = q.x + q.w * (0.635 + i * 0.041), y = hy - (9 + Math.min(i, 4) * 1.6) * u, on = i < won; ctx.fillStyle = "#1c333b"; ctx.fillRect(x - 9 * u, y - 17 * u, 18 * u, 19 * u); ctx.fillStyle = "#6b2a20"; poly(ctx, x - 12 * u, y - 17 * u, x, y - 28 * u, x + 12 * u, y - 17 * u); if (on) glow(ctx, x, y - 9 * u, 24 * u, "rgba(255,206,96,.9)", 0.7); ctx.fillStyle = on ? "#ffdd7a" : "#0d1d23"; ctx.fillRect(x - 4 * u, y - 13 * u, 8 * u, 8 * u); }
  at(ctx, lx, hy - 26 * u, u, () => {
    ctx.fillStyle = "#efe6d2"; poly(ctx, -13, 0, -8, -66, 8, -66, 13, 0); ctx.fillStyle = CORAL; poly(ctx, -11.4, -20, -10, -38, 10, -38, 11.4, -20); poly(ctx, -8.8, -54, -8, -66, 8, -66, 8.8, -54);
    ctx.fillStyle = "#22343b"; ctx.fillRect(-11, -70, 22, 4); ctx.fillStyle = won ? "#ffe38c" : "#40545b"; ctx.fillRect(-6, -82, 12, 12); ctx.fillStyle = "#7d2c21"; poly(ctx, -9, -82, 0, -93, 9, -82);
  });
  if (won || party) { // its beam
    const a = Math.sin(t * 0.7) * 0.35 + Math.PI + 0.08, px = lx, py = hy - 102 * u, len = q.w * 0.95, w = 0.07;
    ctx.save(); ctx.globalAlpha = party ? 0.85 : 0.1 + won * 0.075; const b = ctx.createRadialGradient(px, py, 0, px, py, len); b.addColorStop(0, "rgba(255,238,170,.85)"); b.addColorStop(1, "rgba(255,238,170,0)"); ctx.fillStyle = b; poly(ctx, px, py, px + len * Math.cos(a - w), py + len * Math.sin(a - w), px + len * Math.cos(a + w), py + len * Math.sin(a + w)); ctx.restore();
  }
  for (let r = 0; r < 4; r++) { // waves
    const y = hy + (q.y + q.h - hy) * (0.06 + r * 0.25), am = (calm ? 1.4 : 3.6 + r * 1.6) * k * 1.3;
    ctx.fillStyle = `rgba(${calm ? "190,205,230" : "150,205,200"},${0.1 + 0.02 * r})`; ctx.beginPath(); ctx.moveTo(q.x, q.y + q.h);
    for (let x = q.x; x <= q.x + q.w + 8; x += 8) ctx.lineTo(x, y + Math.sin(x * (0.035 - r * 0.005) / Math.sqrt(k) + t * (1.1 + r * 0.25) + r * 2) * am + Math.sin(x * 0.013 - t * 0.8 + r) * am);
    ctx.lineTo(q.x + q.w, q.y + q.h); ctx.fill();
  }
  if (!calm) { ctx.strokeStyle = "rgba(205,230,232,.34)"; ctx.lineWidth = g.small ? 0.8 : 1.3; ctx.beginPath(); for (let i = 0; i < (g.small ? 46 : 110); i++) { const len = (12 + rnd(i, 3) * 20) * k * 1.3, y = q.y + ((rnd(i, 2) * q.h + t * (330 + rnd(i, 4) * 160) * (0.4 + k)) % (q.h + len)) - len, x = q.x + rnd(i, 1) * q.w * 1.1 - (y - q.y) * 0.16; ctx.moveTo(x, y); ctx.lineTo(x - len * 0.18, y + len); } ctx.stroke(); }
  ctx.fillStyle = grad(ctx, q.x, q.y, q.x + q.w, q.y + q.h, "rgba(255,255,255,.1)", "rgba(255,255,255,0)", "rgba(255,255,255,.05)"); ctx.fillRect(q.x, q.y, q.w, q.h);
  ctx.restore();
}
function drawMoon(ctx, s, g) {
  if (!hasMoon(s)) return;
  const m = moonAt(s, g), on = canNight(s), r = m.r * (s._drag?.what === "moon" || s._hover === "moon" ? 1.15 : 1);
  ctx.fillStyle = "#fff3c9"; oval(ctx, m.x, m.y, r); ctx.fillStyle = "rgba(208,184,120,.55)"; oval(ctx, m.x - r * 0.3, m.y - r * 0.2, r * 0.22); oval(ctx, m.x + r * 0.25, m.y + r * 0.3, r * 0.28); oval(ctx, m.x + r * 0.35, m.y - r * 0.4, r * 0.13);
  if (on) { ctx.strokeStyle = VOLT; ctx.lineWidth = 2; ctx.globalAlpha = 0.45 + 0.4 * Math.sin(s._clock * 4); ctx.beginPath(); ctx.arc(m.x, m.y, r + 4, 0, TAU); ctx.stroke(); ctx.globalAlpha = 1; }
}

// ---------- glass and metal ----------
const liquidPath = (ctx, b, y, i) => { const r = b.w * 0.1; ctx.beginPath(); ctx.moveTo(b.x + i, y); ctx.lineTo(b.x + i, b.y + b.h - r); ctx.quadraticCurveTo(b.x + i, b.y + b.h - i, b.x + r, b.y + b.h - i); ctx.lineTo(b.x + b.w - r, b.y + b.h - i); ctx.quadraticCurveTo(b.x + b.w - i, b.y + b.h - i, b.x + b.w - i, b.y + b.h - r); ctx.lineTo(b.x + b.w - i, y); ctx.closePath(); };
function beakerBack(ctx, s, g, b, color, a) {
  const i = g.small ? 2 : 4, ry = b.w * 0.045;
  ctx.fillStyle = "rgba(40,16,4,.3)"; oval(ctx, b.cx, b.y + b.h + 1, b.w * 0.56, g.small ? 4 : 9);
  ctx.fillStyle = "rgba(232,246,248,.2)"; liquidPath(ctx, b, b.y, i); ctx.fill();
  ctx.globalAlpha = a; ctx.fillStyle = color; liquidPath(ctx, b, b.liquid, i); ctx.fill(); ctx.globalAlpha = 1;
  ctx.fillStyle = "rgba(255,255,255,.3)"; oval(ctx, b.cx, b.liquid, b.w / 2 - i, ry);
}
function beakerFront(ctx, g, b) {
  const ry = b.w * 0.045, r = b.w * 0.1;
  ctx.strokeStyle = "rgba(240,250,252,.92)"; ctx.lineWidth = g.small ? 2 : 3.6; ctx.lineJoin = "round"; ctx.beginPath();
  ctx.moveTo(b.x - ry * 0.7, b.y); ctx.lineTo(b.x, b.y + ry); ctx.lineTo(b.x, b.y + b.h - r); ctx.quadraticCurveTo(b.x, b.y + b.h, b.x + r, b.y + b.h); ctx.lineTo(b.x + b.w - r, b.y + b.h); ctx.quadraticCurveTo(b.x + b.w, b.y + b.h, b.x + b.w, b.y + b.h - r); ctx.lineTo(b.x + b.w, b.y + ry); ctx.lineTo(b.x + b.w + ry * 0.7, b.y); ctx.stroke();
  ctx.lineWidth = g.small ? 1 : 1.8; ctx.beginPath(); ctx.ellipse(b.cx, b.y, b.w / 2 + ry * 0.7, ry, 0, 0, TAU); ctx.stroke();
  ctx.fillStyle = "rgba(255,255,255,.34)"; rr(ctx, b.x + b.w * 0.05, b.y + b.h * 0.2, b.w * 0.035, b.h * 0.62, 3); ctx.fill();
}
/** A strip hanging down from (x, top); `wear` 0…1 eats its wet part, `plate` 0…1 grows metal of kind `skin` on it. */
function strip(ctx, id, x, top, len, w, wetY, { wear = 0, plate = 0, skin = "Cu", size = 11, shine = 0 } = {}) {
  const bottom = top + len - wear * len * 0.08; wetY = Math.min(wetY, bottom - 1);
  const c = LOOK[id].m, n = 12, wet = Math.max(0, bottom - wetY), eat = (i, z) => (i <= 1 ? 0 : wear * w * 0.4 * (0.45 + 0.55 * rnd(i, z)));
  ctx.beginPath(); ctx.moveTo(x - w / 2, top + 3); ctx.quadraticCurveTo(x - w / 2, top, x - w / 2 + 3, top); ctx.lineTo(x + w / 2 - 3, top); ctx.quadraticCurveTo(x + w / 2, top, x + w / 2, top + 3);
  for (let i = 0; i <= n; i++) ctx.lineTo(x + w / 2 - eat(i, 4), wetY + (wet * i) / n);
  for (let i = n; i >= 0; i--) ctx.lineTo(x - w / 2 + eat(i, 7), wetY + (wet * i) / n);
  ctx.closePath(); ctx.fillStyle = grad(ctx, x - w / 2, 0, x + w / 2, 0, c[0], c[2], c[1], c[2], c[0]); ctx.fill(); ctx.strokeStyle = "rgba(20,24,30,.5)"; ctx.lineWidth = 1; ctx.stroke();
  if (plate > 0 && wet > 0) {
    const p = LOOK[skin].m, r = w * (0.07 + plate * 0.34);
    ctx.save(); ctx.globalAlpha = Math.min(1, plate * 5); ctx.fillStyle = grad(ctx, x - w / 2 - r, 0, x + w / 2 + r, 0, p[0], p[2], p[1], p[2], p[0]);
    rr(ctx, x - w / 2 - r * 0.7, wetY + 2, w + r * 1.4, wet - 1 + r * 0.6, r); ctx.fill();
    for (let i = 0; i < 60; i++) { const z = i % 2 ? 1 : -1; ctx.fillStyle = i % 5 === 0 ? p[1] : z < 0 ? blend(p[0], p[2], 0.55) : p[2]; oval(ctx, x + z * (w / 2 + r * (0.35 + 0.35 * rnd(i, 3))), wetY + 3 + (wet * (i + rnd(i, 1))) / 60, r * (0.22 + 0.24 * rnd(i, 2))); }
    for (let i = 0; i < 26; i++) { ctx.fillStyle = i % 2 ? blend(p[0], p[2], 0.6) : p[1]; ctx.globalAlpha = Math.min(0.55, plate * 2); oval(ctx, x + (rnd(i, 5) - 0.5) * w, wetY + 4 + rnd(i, 6) * (wet - 6), r * 0.2 + w * 0.02); }
    ctx.restore();
  }
  if (shine) { ctx.strokeStyle = VOLT; ctx.lineWidth = 2.5; ctx.globalAlpha = shine; rr(ctx, x - w / 2 - 3, top - 3, w + 6, len + 6, 5); ctx.stroke(); ctx.globalAlpha = 1; }
  if (size) txt(ctx, id, x, Math.min(wetY - size * 0.75, top + size * 1.75), { size, weight: 800, color: id === "Fe" || id === "Cu" ? "#fff" : INK, align: "center" });
}
function croc(ctx, g, x, y) { ctx.fillStyle = "#20262b"; rr(ctx, x - 4 * (0.5 + g.k), y - 8 * (0.5 + g.k * 0.7), 8 * (0.5 + g.k), 13 * (0.5 + g.k * 0.7), 2); ctx.fill(); ctx.fillStyle = "#c9a94f"; ctx.fillRect(x - 2, y - 8 * (0.5 + g.k * 0.7), 4, 3); }
function cable(ctx, g, points) { trace(ctx, points); ctx.lineCap = ctx.lineJoin = "round"; ctx.strokeStyle = "#0e161c"; ctx.lineWidth = g.small ? 6.4 : 10.5; ctx.stroke(); trace(ctx, points); ctx.strokeStyle = "#45555f"; ctx.lineWidth = g.small ? 4.2 : 7; ctx.stroke(); }
function electron(ctx, g, x, y, a = 1) { ctx.globalAlpha = a; ctx.fillStyle = VOLT; oval(ctx, x, y, g.re); ctx.fillStyle = "#3a2c00"; ctx.fillRect(x - g.re * 0.55, y - g.re * 0.17, g.re * 1.1, g.re * 0.34); ctx.globalAlpha = 1; }
function ion(ctx, g, t, x, y, { a = 1, k = 1, r = g.r } = {}) {
  const q = chargeOf(t), z = r * k;
  if (z <= 0.5) return;
  ctx.globalAlpha = a; ctx.fillStyle = ION[t]; ctx.strokeStyle = "rgba(255,255,255,.92)"; ctx.lineWidth = g.small ? 1.1 : 1.8;
  if (q > 0) { ctx.beginPath(); ctx.arc(x, y, z, 0, TAU); } else rr(ctx, x - z * 1.22, y - z * 0.82, z * 2.44, z * 1.64, z * 0.32);
  ctx.fill(); ctx.stroke();
  txt(ctx, t, x, y + 0.3, { size: z * (q > 0 ? (t.length > 3 ? 0.77 : 0.92) : 0.78), weight: 800, color: "#fff", align: "center" });
  ctx.globalAlpha = 1;
}
const drawIons = (ctx, s, g, side) => { if (s.ions) for (const o of s._ions[side]?.list ?? []) ion(ctx, g, o.t, o.x, o.y, { a: o.gone != null ? Math.max(0, o.gone) : 1, k: (0.35 + 0.65 * o.life) * (o.go ? 1 - 0.45 * o.go.q : 1) }); };
/** How worn and how plated a strip looks: exaggerated, but in the right order. */
function looks(s, side) {
  const c = cell(s), an = c.anodeSide === "left" ? "L" : "R";
  if (c.same) return {};
  if (s.job === "weigh" || s.job === "free") { const m = masses(s), d = (m[side] - m.before) / m.before; return d < 0 ? { wear: clamp(-d * 8, 0, 0.85) } : { plate: clamp(d * 3.4, 0, 0.9), skin: c.cathode.id }; }
  const b = s._beats * 0.02;
  return side === an ? { wear: Math.min(0.4, b) } : { plate: Math.min(0.3, b), skin: c.cathode.id };
}

// ---------- what hangs in the wire ----------
function drawDevice(ctx, s, g) {
  const d = g.dev, on = s._glow, t = s._clock;
  if (d.kind === "lamp" || d.kind === "led") {
    const k = d.h / (d.kind === "lamp" ? 94 : 88), red = d.kind === "led";
    line(ctx, "#22282c", g.small ? 1.5 : 3, d.cx, g.top - 6, d.cx, d.y + 4);
    if (on > 0.02) glow(ctx, d.cx, d.y + d.h * 0.62, (g.small ? 105 : 270) * (0.8 + 0.2 * on), red ? "rgba(255,70,50,.8)" : "rgba(255,206,92,.9)", on * 0.8);
    at(ctx, d.cx, d.y, k, () => {
      const top = red ? 26 : 24;
      line(ctx, "#b58e35", 6, -31, 12, 31, 12); ctx.fillStyle = grad(ctx, -16, 0, 16, 0, "#8a6a22", "#f0d180", "#8a6a22"); rr(ctx, -16, 2, 32, top, 4); ctx.fill();
      for (let i = 0; i < 3; i++) { ctx.fillStyle = "rgba(60,40,5,.4)"; ctx.fillRect(-16, 9 + i * 6, 32, 1.6); }
      if (red) { ctx.fillStyle = blend("#6e1a18", "#ff5a46", on); ctx.beginPath(); ctx.moveTo(-23, top + 2); ctx.lineTo(-23, 58); ctx.arc(0, 58, 23, Math.PI, 0, true); ctx.lineTo(23, top + 2); ctx.closePath(); ctx.fill(); ctx.fillStyle = `rgba(255,235,220,${0.2 + on * 0.75})`; oval(ctx, 0, 54, 8 + on * 4, 11 + on * 4); }
      else {
        ctx.fillStyle = `rgba(${on > 0.05 ? "255,232,150" : "205,224,226"},${0.24 + on * 0.6})`; ctx.beginPath(); ctx.moveTo(-10, top); ctx.bezierCurveTo(-12, 38, -29, 42, -29, 62); ctx.arc(0, 62, 29, Math.PI, 0, true); ctx.bezierCurveTo(29, 42, 12, 38, 10, top); ctx.closePath(); ctx.fill(); ctx.strokeStyle = "rgba(255,255,255,.85)"; ctx.lineWidth = 2; ctx.stroke();
        line(ctx, on > 0.05 ? "#fffbe0" : "#59656a", on > 0.05 ? 3.6 : 2.2, -7, top + 2, -11, 58, -6, 50, -2, 60, 2, 50, 6, 60, 11, 52, 7, top + 2);
      }
      ctx.fillStyle = "rgba(255,255,255,.55)"; oval(ctx, -13, 52, 3.4, 9, 0.4);
    });
    const time = s.hours ? `${vn(s.hours, 1)} giờ` : "", volts = x => `${x ? vn(x) : "0"} V`;
    const plate = s.job === "free" ? (s.closed ? volts(Math.abs(voltage(s))) + (time && ` · ${time}`) : "đóng mạch") : red && s.lemons > 1 ? volts(led(s.lemons, s.nail).emf) : s.job === "weigh" && s.step ? time || "0 giờ" : "";
    if (plate) { const wide = plate.includes("·"), w = wide ? (g.small ? 92 : 168) : g.small ? 60 : 104, h = g.small ? 15 : 28, y = d.y + d.h + (g.small ? 1 : 6), hot = s.job === "free" && s._hover === "device"; card(ctx, d.cx - w / 2, y, w, h, h / 2, hot ? "#fff" : CREAM, 3); txt(ctx, plate, d.cx, y + h / 2 + 0.5, { size: g.small ? 10 : 16, weight: 800, align: "center", maxW: w - 8 }); }
    return;
  }
  const k = d.w / (d.kind === "meter" ? 232 : 250), v = s._needle, sure = wired(s);
  if (enough(s)) glow(ctx, d.cx, d.y + d.h / 2, d.w * 0.9, "rgba(255,206,92,.8)", 0.7);
  at(ctx, d.cx, d.y, k, () => {
    if (d.kind === "meter") {
      ctx.save(); ctx.shadowColor = "rgba(0,0,0,.5)"; ctx.shadowBlur = 12; ctx.fillStyle = "#26444c"; rr(ctx, -114, 0, 228, 120, 16); ctx.fill(); ctx.restore();
      ctx.fillStyle = PAPER; rr(ctx, -104, 9, 208, 102, 9); ctx.fill();
      const A = x => -Math.PI / 2 + clamp(x / 1.6, -1, 1) * 1.02;
      ctx.strokeStyle = INK; ctx.lineWidth = 2; ctx.beginPath(); ctx.arc(0, 122, 88, A(-1.6), A(1.6)); ctx.stroke();
      for (let i = -3; i <= 3; i++) { const a = A(i * 0.5), r = i % 2 ? 80 : 74; line(ctx, i ? INK : CORAL, i ? 2 : 3.4, 88 * Math.cos(a), 122 + 88 * Math.sin(a), r * Math.cos(a), 122 + r * Math.sin(a)); }
      txt(ctx, "0", 0, 22, { size: 17, weight: 800, align: "center", color: CORAL }); txt(ctx, "−", -84, 30, { size: 26, weight: 800, align: "center" }); txt(ctx, "+", 84, 30, { size: 26, weight: 800, align: "center" });
      const a = A(v); line(ctx, CORAL, 5, 0, 118, 76 * Math.cos(a), 122 + 76 * Math.sin(a)); ctx.fillStyle = INK; oval(ctx, 0, 111, 11, 9);
      txt(ctx, sure ? `${vn(voltage(s))} V` : "hở mạch", 99, 97, { size: sure ? 21 : 17, weight: 800, align: "right", halo: PAPER, color: sure ? INK : SOFT });
      return;
    }
    const good = enough(s);
    line(ctx, "#cfd6d6", 4, 104, 6, 116, -4);
    ctx.save(); ctx.shadowColor = "rgba(0,0,0,.5)"; ctx.shadowBlur = 12; ctx.fillStyle = grad(ctx, 0, 0, 0, 124, "#2f7f86", "#1b5a63"); rr(ctx, -124, 4, 248, 118, 20); ctx.fill(); ctx.restore();
    ctx.fillStyle = "#12343b"; oval(ctx, -76, 63, 40); for (let i = 0; i < 4; i++) { ctx.strokeStyle = "#4e9aa0"; ctx.lineWidth = 2.6; ctx.beginPath(); ctx.arc(-76, 63, 8 + i * 9 + (good ? Math.sin(t * 22 + i) * 1.4 : 0), 0, TAU); ctx.stroke(); }
    ctx.fillStyle = PAPER; rr(ctx, -26, 14, 140, 98, 9); ctx.fill();
    const X = x => -16 + (clamp(x, 0, 2) / 2) * 120;
    ctx.fillStyle = "#dcd3bc"; ctx.fillRect(X(0), 50, 120, 9); ctx.fillStyle = "#1f9d6b"; ctx.fillRect(X(RADIO), 46, X(2) - X(RADIO), 13);
    for (const q of [0, 0.5, 1, 1.5, 2]) { line(ctx, INK, 2, X(q), 46, X(q), 59); if (q !== 0.5) txt(ctx, vn(q, q === 1.5 ? 1 : 0), X(q), 34, { size: q === 1.5 ? 20 : 16, weight: 800, align: "center", color: q === 1.5 ? GOOD : SOFT }); }
    if (sure) { ctx.fillStyle = CORAL; poly(ctx, X(v), 48, X(v) - 9, 72, X(v) + 9, 72); }
    txt(ctx, sure ? `${vn(voltage(s))} V` : s.step ? "chạm: bật" : "tắt", 44, 92, { size: sure ? 29 : 22, weight: 800, align: "center", color: sure ? (voltage(s) < 0 ? WARN : INK) : TEAL });
    if (good) for (let i = 0; i < 3; i++) { ctx.strokeStyle = `rgba(255,226,90,${1 - ((t * 1.2 + i / 3) % 1)})`; ctx.lineWidth = 5; ctx.beginPath(); ctx.arc(-76, 63, 44 + ((t * 1.2 + i / 3) % 1) * 46, 2.2, 4.1); ctx.stroke(); }
  });
}

// ---------- the salt bridge and its two impostors ----------
function drawBridge(ctx, s, g, kind, path, ghost) {
  const w = g.tube, p = path.points, dir = flow(s), secret = s.job === "bridge" && s.step < 3;
  ctx.save(); ctx.lineCap = "butt"; ctx.lineJoin = "round"; if (ghost) ctx.globalAlpha = 0.8;
  const draw = (color, lw) => { trace(ctx, p); ctx.strokeStyle = color; ctx.lineWidth = lw; ctx.stroke(); };
  if (kind === "wire") { ctx.lineCap = "round"; draw("#7a3413", g.small ? 7 : 12); draw("#d6793c", g.small ? 5 : 9); draw("rgba(255,214,170,.8)", g.small ? 1.4 : 2.6); ctx.restore(); return; }
  if (kind === "glass") { ctx.lineCap = "round"; draw("rgba(240,250,252,.95)", g.small ? 11 : 18); draw("#9cc4cb", g.small ? 8 : 14); draw("rgba(255,255,255,.75)", g.small ? 2 : 4); ctx.restore(); return; }
  draw("rgba(30,50,58,.55)", w + 2); draw("#f4fafa", w); draw(secret ? "#eadfc2" : "#f3e3c0", w - (g.small ? 3.4 : 6));
  for (const q of [p[0], p.at(-1)]) { ctx.fillStyle = "#fffdf6"; rr(ctx, q.x - w / 2 + 1, q.y - w * 0.32, w - 2, w * 0.5, 4); ctx.fill(); ctx.strokeStyle = "#b9ae93"; ctx.lineWidth = 1; ctx.stroke(); }
  if (secret) txt(ctx, "cầu muối: ?", (p[0].x + p.at(-1).x) / 2, p[8].y, { size: g.small ? 9.5 : 15, weight: 800, align: "center", color: "#6b5a2f" });
  else if (s.ions) {
    const n = 5, r = w * 0.2;
    for (let i = 0; i < n; i++) for (const [t, sign] of [["K⁺", 1], ["NO₃⁻", -1]]) {
      let q = (i + (sign > 0 ? 0.25 : 0.75)) / n + sign * (dir * s._phase * 2) / n; q -= Math.floor(q);
      const a = along(path, q * path.total), off = sign * w * 0.21, x = a.x - Math.sin(a.a) * off, y = a.y + Math.cos(a.a) * off, z = clamp(Math.min(q, 1 - q) * 14, 0, 1);
      ctx.globalAlpha = z; ctx.fillStyle = ION[t]; if (sign > 0) oval(ctx, x, y, r); else { rr(ctx, x - r, y - r * 0.85, r * 2, r * 1.7, r * 0.3); ctx.fill(); }
      ctx.fillStyle = "#fff"; ctx.fillRect(x - r * 0.58, y - r * 0.15, r * 1.16, r * 0.3); if (sign > 0) ctx.fillRect(x - r * 0.15, y - r * 0.58, r * 0.3, r * 1.16);
      ctx.globalAlpha = 1;
    }
  }
  ctx.restore();
  if (secret || ghost || !s.ions) return;
  // key below the arch: which way each ion goes
  const cx = (g.L.leg + g.R.leg) / 2, y0 = g.arch + w / 2 + (g.small ? 12 : 26), size = g.small ? 10 : 15, gap = g.R.x - (g.L.x + g.L.w), wid = Math.min(gap - (g.small ? 6 : 24), g.small ? 72 : 130);
  ctx.fillStyle = "rgba(255,248,234,.93)"; rr(ctx, cx - wid / 2, y0 - size * 0.9, wid, size * 3.6, g.small ? 5 : 9); ctx.fill();
  [["K⁺", dir], ["NO₃⁻", -dir]].forEach(([t, z], i) => txt(ctx, z > 0 ? `${t} →` : z < 0 ? `← ${t}` : t, cx, y0 + i * size * 1.75, { size, weight: 800, align: "center", color: ION[t] }));
}

// ---------- the two-beaker bench ----------
const liftOf = s => (s._settle != null ? (1 - easeOut(s._settle)) * -18 : 0);
function tag(ctx, g, x, y, w, h, rows) {
  card(ctx, x, y, w, h, g.small ? 4 : 8, PAPER, 2);
  const n = rows.length; rows.forEach((r, i) => txt(ctx, r.text, x + w / 2, y + (h * (i + 0.5)) / n + (n > 1 ? (i ? -1 : 1) : 0), { size: r.size ?? (g.small ? 9.5 : 15), weight: r.weight ?? 700, color: r.color ?? INK, align: "center", maxW: w - 6 }));
}
function flag(ctx, g, x, y, sign, side) {
  const k = g.small ? 0.62 : 1.1, c = sign < 0 ? MINUS : PLUS;
  at(ctx, x, y, k, () => { line(ctx, "#e9dcc0", 3, 0, 6, 0, -28); ctx.fillStyle = c; poly(ctx, 0, -29, side * 27, -29, side * 27, -8, 0, -8); ctx.strokeStyle = "#fff"; ctx.lineWidth = 1.6; ctx.strokeRect(Math.min(0, side * 27), -29, 27, 21); txt(ctx, sign < 0 ? "−" : "+", side * 13.5, -18, { size: 23, weight: 800, color: "#fff", align: "center" }); });
}
function drawBench(ctx, s, g) {
  const dir = flow(s), c = cell(s), role = roles(s), t = s._clock, d = s._drag;
  const lifted = side => (d?.what === "weigh" && d.side === side && d.moved) || s._onScale?.side === side;
  const drop = d?.moved ? s._over : null;
  const path = circuitPath(g);
  for (const side of ["L", "R"]) {
    const b = g[side], m = metal(side === "L" ? s.left : s.right), sol = LOOK[m.id];
    beakerBack(ctx, s, g, b, sol.sol, sol.a);
    if (drop === side) { ctx.strokeStyle = VOLT; ctx.lineWidth = g.small ? 3 : 5; ctx.setLineDash([9, 7]); rr(ctx, b.x - 5, g.strip.top - 8, b.w + 10, g.bench - g.strip.top + 14, 12); ctx.stroke(); ctx.setLineDash([]); }
  }
  // which strip can be taken now
  const grabbable = s.job === "weigh" && !d ? (s.step === 2 ? ["L", "R"].filter(x => !s.weighed.includes(x)) : s.step === 5 ? ["R"] : []) : [];
  const stripAt = side => { const q = s._drop?.side === side ? (1 - easeOut(s._drop.t)) * -(g.small ? 30 : 70) : 0; return g.strip.top + q; };
  for (const side of ["L", "R"]) if (!lifted(side)) { const m = side === "L" ? s.left : s.right; strip(ctx, m, g[side].sx, stripAt(side), g.strip.len, g.ew, g[side].liquid, { ...looks(s, side), size: g.small ? 10.5 : 17, shine: grabbable.includes(side) ? 0.45 + 0.4 * Math.sin(t * 5) : 0 }); }
  if (s.job !== "weigh" || s.step > 0) for (const side of ["L", "R"]) drawIons(ctx, s, g, side);
  if (s._flash) glow(ctx, g[s._flash.side].edge, g.liquid ?? g.bench - g.bh * 0.4, g.r * 3, "rgba(255,240,170,.9)", 0.6 * (1 - s._flash.t));
  const placed = d?.placed && ["wire", "glass", "salt"].includes(d.what) && d.moved;
  if (s.bridge !== "none" && !placed) drawBridge(ctx, s, g, s.bridge, bridgePath(g, liftOf(s)));
  else if (drop === "gap") { ctx.globalAlpha = 0.5 + 0.2 * Math.sin(t * 8); trace(ctx, bridgePath(g).points); ctx.strokeStyle = VOLT; ctx.lineWidth = g.small ? 3 : 5; ctx.setLineDash([8, 7]); ctx.stroke(); ctx.setLineDash([]); ctx.globalAlpha = 1; }
  for (const side of ["L", "R"]) beakerFront(ctx, g, g[side]);
  // wire, clips, electrons
  const l = clip(g, "L"), r = clip(g, "R");
  if (!lifted("L")) { cable(ctx, g, wire(g.tl, l)); croc(ctx, g, l.x, l.y); } else cable(ctx, g, wire(g.tl, { x: l.x + 14 * g.k, y: l.y - 12 * g.k }));
  if (!lifted("R")) { cable(ctx, g, wire(g.tr, r)); croc(ctx, g, r.x, r.y); } else cable(ctx, g, wire(g.tr, { x: r.x - 14 * g.k, y: r.y - 12 * g.k }));
  drawDevice(ctx, s, g);
  if (s.ions && !["L", "R"].some(lifted)) {
    const n = g.small ? 18 : 24, gap = path.total / n, moving = !!dir || (s._last && s._last.t < 1.1), way = dir || (c.anodeSide === "left" ? 1 : -1);
    for (let i = 0; i < n; i++) { let q = (i + 0.5) * gap + way * s._phase * 2 * gap; q = ((q % path.total) + path.total) % path.total; const p = along(path, q); if (p.x > g.dev.x + 3 && p.x < g.dev.x + g.dev.w - 3) continue; if (p.y > g.strip.top + (g.small ? 5 : 8) && p.y < g.strip.top + (g.small ? 24 : 38) && (Math.abs(p.x - l.x) < 2 || Math.abs(p.x - r.x) < 2)) continue; electron(ctx, g, p.x + (moving ? 0 : Math.sin(t * 5 + i * 2) * 0.8), p.y, moving ? 1 : 0.55); }
    if (dir) arrows(ctx, s, g, dir);
  }
  // signs, charges, labels
  const an = c.anodeSide === "left" ? "L" : "R";
  if (role) for (const side of ["L", "R"]) if (!lifted(side)) flag(ctx, g, g[side].sx + sideX(side) * (g.ew / 2 + 1), g.strip.top + (g.small ? 12 : 18), side === an ? -1 : 1, sideX(side));
  if (s.job === "bridge" && s.step === 4 && s.bridge !== "salt") for (const side of ["L", "R"]) { const plus = side === an, w = g.small ? 82 : 150, h = g.small ? 17 : 28, y = g.rim - (g.small ? 6 : 8); card(ctx, g[side].cx - w / 2 + (side === "L" ? 1 : -1) * (g.small ? 14 : 20), y, w, h, h / 2, plus ? PLUS : MINUS, 3); txt(ctx, plus ? "thừa điện +" : "thừa điện −", g[side].cx + (side === "L" ? 1 : -1) * (g.small ? 14 : 20), y + h / 2 + 0.5, { size: g.small ? 10.5 : 16, weight: 800, color: "#fff", align: "center", maxW: w - 10 }); }
  for (const side of ["L", "R"]) {
    const m = metal(side === "L" ? s.left : s.right), w = g.A / 2 - (g.small ? 6 : 40), x = g.A / 2 + (side === "L" ? -w - (g.small ? 2 : 14) : g.small ? 2 : 14), y = g.bench + (g.small ? 3 : 5), h = g.labH - (g.small ? 3 : 8), isA = side === an;
    const half = isA ? anodeHalf(m) : cathodeHalf(m), mm = masses(s), rows = [{ text: s.job === "free" && s.closed && s.hours && !mm.same ? `${m.name}: ${vn(mm.before)} → ${vn(mm[side])} g` : `${both(m)} trong ${m.salt} 1 M` }];
    if (role === "full") rows.push({ text: `${isA ? "anode" : "cathode"}: ${half}`, color: isA ? MINUS : PLUS }); else if (role === "half") rows.push({ text: half, color: isA ? MINUS : PLUS }); else if (role === "sign") rows.push({ text: isA ? "cực âm: electron đi ra" : "cực dương: electron đi vào", color: isA ? MINUS : PLUS });
    tag(ctx, g, x, y, w, h, rows);
  }
}
/** Names of the two directions beside the wire. */
function arrows(ctx, s, g, dir) {
  const size = g.small ? 9.5 : 15, side = dir > 0 ? "L" : "R", other = dir > 0 ? "R" : "L", x = z => mix(g[z].sx, z === "L" ? g.dev.x : g.dev.x + g.dev.w, g.small ? 0.58 : 0.6), y = g.tl.y + (g.small ? 17 : 32);
  const word = (t, d) => (d > 0 ? `${t} →` : `← ${t}`), short = g.ladW && g.small;
  txt(ctx, word(short ? "e" : "electron", dir), x(side), y, { size, weight: 800, color: VOLT, align: "center", halo: "rgba(10,28,36,.85)" });
  if (s.current) txt(ctx, word(short ? "I" : g.small ? "dòng I" : "dòng điện", -dir), x(other), y, { size, weight: 800, color: "#ffb7a6", align: "center", halo: "rgba(10,28,36,.85)" });
}

// ---------- job 1: one beaker ----------
function drawDip(ctx, s, g) {
  const b = g.R, q = dip(s.react), t = s._clock, d = s._drag?.what === "strip" ? s._drag : null, hang = g.rim - g.strip.len - (g.small ? 5 : 10), more = s.g2 === "more" && s.step >= 2;
  const x = b.sx + (d ? d.x - d.sx : 0), top = d ? Math.max(g.top - 4, hang + d.y - d.sy) : mix(hang, g.strip.top, s._dy) + (s.step < 2 ? Math.sin(t * 1.6) * 2 : 0);
  beakerBack(ctx, s, g, b, blend("#cfe4e8", LOOK.Cu.sol, q.blue), mix(0.55, LOOK.Cu.a, q.blue));
  if (d && s._over) { ctx.strokeStyle = VOLT; ctx.lineWidth = g.small ? 3 : 5; ctx.setLineDash([9, 7]); rr(ctx, b.x - 5, b.y - 6, b.w + 10, b.h + 10, 12); ctx.stroke(); ctx.setLineDash([]); }
  const look = { plate: s.react * 0.5, skin: "Cu", size: g.small ? 10.5 : 17, shine: s.step === 1 && !d ? 0.45 + 0.4 * Math.sin(t * 5) : 0 };
  if (more) strip(ctx, "Zn", x - g.ew * 1.35, top, g.strip.len, g.ew, Math.max(b.liquid, top + 20), look);
  strip(ctx, "Zn", x, top, g.strip.len, g.ew, Math.max(b.liquid, top + 20), look);
  if (s.g2 === "stir" && s.step >= 2) { const a = s.step === 2 ? Math.sin(t * 9) * b.w * 0.12 : 0; line(ctx, "rgba(240,250,252,.95)", g.small ? 5 : 9, b.cx + b.w * 0.1 - a * 0.3, b.y - (g.small ? 26 : 56), b.cx + b.w * 0.12 + a, g.bench - b.h * 0.14); }
  drawIons(ctx, s, g, "R");
  if (s._hop && s.ions) for (const i of [0, 1]) { const p = clamp(s._hop.t * 1.4 - i * 0.12, 0, 1); if (p > 0 && p < 1) electron(ctx, g, s._hop.x + Math.sin(p * Math.PI) * 20 * g.k * 1.6 + i * 3, s._hop.y + mix(15, -2, p) * g.k * 1.4); }
  // thermometer
  const tx = b.x + b.w * 0.88, y0 = b.y - (g.small ? 24 : 58), y1 = g.bench - b.h * 0.16, w = g.small ? 6 : 11, lv = mix(y1, y0, clamp(0.15 + (s._temp - 15) / 32, 0, 1));
  ctx.fillStyle = "rgba(250,253,253,.95)"; rr(ctx, tx - w / 2, y0, w, y1 - y0, w / 2); ctx.fill(); ctx.fillStyle = CORAL; oval(ctx, tx, y1, w * 0.85); ctx.fillRect(tx - w * 0.2, lv, w * 0.4, y1 - lv);
  beakerFront(ctx, g, b);
  { const wt = g.small ? 50 : 92, h = g.small ? 17 : 30; card(ctx, tx - wt / 2, y0 - h - 1, wt, h, h / 2, PAPER, 3); txt(ctx, `${vn(s._temp, 1)} °C`, tx, y0 - h / 2 - 0.5, { size: g.small ? 11 : 18, weight: 800, color: s._temp > 26 ? WARN : INK, align: "center" }); }
  const c = { x, y: top + (g.small ? 3 : 6) };
  cable(ctx, g, bez(g.tr, { x: mix(g.tr.x, c.x, 0.5), y: g.tr.y - 4 }, { x: c.x - 8, y: c.y - 26 * g.k }, { x: c.x - 3 * g.k * 2, y: c.y }));
  cable(ctx, g, bez(g.tl, { x: g.tl.x - 26 * g.k, y: g.tl.y + 40 * g.k }, { x: mix(g.tl.x, c.x, 0.4), y: g.dev.y + g.dev.h + 74 * g.k }, { x: c.x - 3 * g.k * 2, y: c.y + 8 * g.k }));
  croc(ctx, g, c.x - 4 * g.k, c.y);
  drawDevice(ctx, s, g);
  if (s.step >= 2) txt(ctx, "đèn tối", g.dev.cx, g.dev.y + g.dev.h + (g.small ? 9 : 16), { size: g.small ? 10 : 15, weight: 800, color: "#fff", align: "center", halo: "rgba(10,28,36,.8)" });
  const w2 = Math.min(g.A - 8, g.small ? 300 : 620), y = g.bench + (g.small ? 3 : 5), h = g.labH - (g.small ? 3 : 8);
  tag(ctx, g, g.A / 2 - w2 / 2, y, w2, h, [{ text: "100 mL dung dịch CuSO₄ 0,2 M, thanh zinc (kẽm) dư" }, ...(s.step >= 3 ? [{ text: "Zn + Cu²⁺ → Zn²⁺ + Cu, ngay trên mặt thanh", color: WARN }] : [{ text: "hai đầu dây đèn cùng kẹp vào thanh zinc", weight: 600, color: SOFT }])]);
}

// ---------- job 5: lemons ----------
function lemonShape(ctx, x, y, w, h) {
  ctx.fillStyle = grad(ctx, 0, y - h / 2, 0, y + h / 2, "#ffe873", "#f4c424", "#cf930f"); ctx.beginPath(); ctx.moveTo(x - w * 0.54, y);
  ctx.bezierCurveTo(x - w * 0.42, y - h * 0.12, x - w * 0.36, y - h / 2, x, y - h / 2); ctx.bezierCurveTo(x + w * 0.36, y - h / 2, x + w * 0.42, y - h * 0.12, x + w * 0.54, y);
  ctx.bezierCurveTo(x + w * 0.42, y + h * 0.12, x + w * 0.36, y + h / 2, x, y + h / 2); ctx.bezierCurveTo(x - w * 0.36, y + h / 2, x - w * 0.42, y + h * 0.12, x - w * 0.54, y); ctx.fill();
}
function drawLemons(ctx, s, g) {
  const list = lemonsAt(s, g), q = led(s.lemons, s.nail), t = s._clock, d = s._drag, gone = d?.placed && d.what === "lemon" && d.moved, lit = q.lit, copper = s.nail === "Cu";
  if (d?.moved && s._over === "row" && !d.placed) { ctx.strokeStyle = VOLT; ctx.lineWidth = g.small ? 3 : 5; ctx.setLineDash([9, 7]); rr(ctx, 8, list[0].top - 14, g.A - 16, g.bench - list[0].top + 18, 14); ctx.stroke(); ctx.setLineDash([]); }
  const nailW = g.small ? 7 : 13, leafW = g.small ? 12 : 24, n = gone ? list.length - 1 : list.length, shown = list.slice(0, n);
  const arcs = shown.slice(1).map((m, i) => bez({ x: m.nail, y: m.top + 4 }, { x: m.nail, y: m.top - 34 * g.k * 1.3 }, { x: shown[i].leaf, y: m.top - 34 * g.k * 1.3 }, { x: shown[i].leaf, y: m.top + 4 }));
  for (const m of shown) {
    ctx.fillStyle = "rgba(60,26,6,.3)"; oval(ctx, m.cx, g.bench + 1, m.w * 0.46, g.small ? 4 : 9);
    lemonShape(ctx, m.cx, m.cy, m.w, m.h);
    ctx.fillStyle = "#fff7c9"; oval(ctx, m.cx, m.cy + m.h * 0.03, m.w * 0.38, m.h * 0.38); ctx.fillStyle = "#f9e272"; oval(ctx, m.cx, m.cy + m.h * 0.03, m.w * 0.355, m.h * 0.345);
    const foot = m.cy + m.h * 0.22;
    strip(ctx, s.nail, m.nail, m.top, foot - m.top, nailW, m.cy - m.h * 0.3, { size: 0, wear: copper ? 0 : 0.25 }); ctx.fillStyle = LOOK[s.nail].m[2]; rr(ctx, m.nail - nailW, m.top - 3, nailW * 2, g.small ? 4 : 7, 2); ctx.fill();
    strip(ctx, "Cu", m.leaf, m.top, foot - m.top, leafW, m.cy - m.h * 0.3, { size: 0 });
    if (s.ions) for (let i = 0; i < 2; i++) { const p = lit ? (t * 0.35 + i * 0.5 + m.i * 0.2) % 1 : 0.2 + i * 0.3, x = mix(m.cx - m.w * 0.08, m.leaf - leafW / 2, lit ? p : p * 0.6), y = m.cy + (i ? 0.16 : -0.06) * m.h; ion(ctx, g, "H⁺", x, y, { r: g.small ? 6.5 : 12, a: lit ? clamp((1 - p) * 4, 0, 1) : 1 }); }
    if (lit) for (let i = 0; i < 4; i++) { const p = (t * 0.6 + i * 0.25 + m.i * 0.13) % 1; ctx.strokeStyle = `rgba(255,255,255,${1 - p})`; ctx.lineWidth = 1.3; ctx.beginPath(); ctx.arc(m.leaf + leafW * (0.7 + 0.15 * Math.sin(i * 9)), mix(foot, m.cy - m.h * 0.42, p), g.small ? 2 : 4, 0, TAU); ctx.stroke(); }
  }
  for (const a of arcs) cable(ctx, g, a);
  const first = shown[0], last = shown.at(-1), out = [wire(g.tl, { x: first.nail, y: first.top }), wire(g.tr, { x: last.leaf, y: last.top })];
  out.forEach(p => cable(ctx, g, p));
  drawDevice(ctx, s, g);
  if (s.ions) for (const [p, k] of [[[...out[0]].reverse(), g.small ? 6 : 8], [out[1], g.small ? 6 : 8], ...arcs.map(a => [a, 4])]) { const path = measure(p); for (let i = 0; i < k; i++) { let z = (i + 0.5) / k + (lit ? (s._phase * 2) / k : 0); z -= Math.floor(z); const e = along(path, z * path.total); electron(ctx, g, e.x, e.y, lit ? 1 : 0.55); } }
  if (lit) arrows(ctx, s, { ...g, L: { sx: first.nail }, R: { sx: last.leaf } }, 1);
  flag(ctx, g, first.nail - nailW, first.top + (g.small ? 13 : 24), copper ? 1 : -1, -1); flag(ctx, g, last.leaf + leafW * 0.6, last.top + (g.small ? 13 : 24), 1, 1);
  const w = Math.min(g.A - 8, g.small ? 340 : 700), y = g.bench + (g.small ? 3 : 5), h = g.labH - (g.small ? 3 : 8), known = s.step === 4;
  const rows = [{ text: s.step === 0 ? "đinh zinc (kẽm) và lá copper (đồng) cắm trong một quả chanh" : `${s.lemons} quả${s.lemons > 1 ? " nối tiếp" : ""}: ${q.emf ? vn(q.emf) : "0"} V${lit ? `, dòng điện khoảng ${vn(q.mA, 1)} mA` : ", LED tối"}` }];
  rows.push(known && !copper ? { text: "đinh: Zn → Zn²⁺ + 2e · lá copper: 2H⁺ + 2e → H₂", color: TEAL } : { text: copper ? "đinh copper, lá copper: hai cực giống nhau" : s.lemons > 1 ? "cực − của quả này nối với cực + của quả kia" : "đinh zinc là cực âm, lá copper là cực dương", weight: 600, color: SOFT });
  tag(ctx, g, g.A / 2 - w / 2, y, w, h, rows);
}

// ---------- the ladder of potentials ----------
function drawLadder(ctx, s, g) {
  if (!g.ladW) return;
  const x = g.A + (g.small ? 1 : 4), w = g.ladW - (g.small ? 5 : 18), y = g.top - (g.small ? 1 : 0), h = g.bottom - y - (g.small ? 1 : 4), c = cell(s), foot = g.small ? 27 : 54, head = g.small ? 16 : 34;
  card(ctx, x, y, w, h, g.small ? 6 : 12, PAPER, 4);
  txt(ctx, g.small ? "E° (V)" : "Thước E° (V)", x + w / 2, y + head * 0.55, { size: g.small ? 9.5 : 15, weight: 800, align: "center", color: TEAL });
  const Y = v => mix(y + h - foot - (g.small ? 10 : 18), y + head + (g.small ? 6 : 12), (v + 0.8) / 1.65), ax = x + (g.small ? 13 : 34);
  line(ctx, INK, g.small ? 1.4 : 2.4, ax, Y(-0.8), ax, Y(0.85));
  txt(ctx, g.small ? "0: H₂" : "0: hydrogen", ax + (g.small ? 6 : 12), Y(0), { size: g.small ? 7.5 : 12, weight: 600, color: SOFT }); line(ctx, SOFT, 1, ax - 3, Y(0), ax + 3, Y(0));
  if (!c.same) { const a = Y(c.anode.E), b = Y(c.cathode.E); line(ctx, CORAL, g.small ? 4 : 9, ax, a, ax, b); }
  for (const id of BENCH) {
    const m = metal(id), on = s.left === id || s.right === id, yy = Y(m.E), size = g.small ? 8 : 13.5;
    if (on) { ctx.fillStyle = "#ffe2a6"; rr(ctx, ax + (g.small ? 3 : 8), yy - size * 0.75, x + w - ax - (g.small ? 5 : 14), size * 1.5, 4); ctx.fill(); }
    ctx.fillStyle = LOOK[id].m[2]; ctx.strokeStyle = INK; ctx.lineWidth = 1.2; ctx.beginPath(); ctx.arc(ax, yy, g.small ? 3.2 : 6, 0, TAU); ctx.fill(); ctx.stroke();
    txt(ctx, `${id} ${signed(m.E)}`, ax + (g.small ? 6 : 12), yy + 0.5, { size, weight: on ? 800 : 600, maxW: x + w - ax - (g.small ? 9 : 18) });
  }
  const known = wired(s) && s.bridge === "salt";
  txt(ctx, "cách nhau", x + w / 2, y + h - foot * 0.7, { size: g.small ? 8 : 13, weight: 600, color: SOFT, align: "center" });
  txt(ctx, c.same ? "0 V" : known ? `${vn(c.emf, 3)} V` : "? V", x + w / 2, y + h - foot * 0.28, { size: g.small ? 11.5 : 20, weight: 800, color: known ? GOOD : CORAL, align: "center" });
}

// ---------- the drawer ----------
function icon(ctx, g, id, x, y, u) { // centred on (x, y), about 60 units high
  at(ctx, x, y, u, () => {
    const U = (c, w) => { ctx.strokeStyle = c; ctx.lineWidth = w; ctx.lineCap = "round"; ctx.beginPath(); ctx.moveTo(-24, 24); ctx.lineTo(-24, -8); ctx.quadraticCurveTo(-24, -20, -12, -20); ctx.lineTo(12, -20); ctx.quadraticCurveTo(24, -20, 24, -8); ctx.lineTo(24, 24); ctx.stroke(); };
    if (id === "wire") { U("#7a3413", 9); U("#d6793c", 6); }
    else if (id === "glass") { U("#6fa3ac", 12); U("#d8eef1", 8); U("rgba(255,255,255,.9)", 2); }
    else if (id === "salt") { U("#5f7f88", 18); U("#f3e3c0", 13); for (const [a, b, c] of [[-24, 10, 1], [-10, -20, 0], [10, -20, 1], [24, 10, 0]]) { ctx.fillStyle = c ? ION["K⁺"] : ION["NO₃⁻"]; if (c) oval(ctx, a, b, 4.4); else ctx.fillRect(a - 4, b - 3.6, 8, 7.2); } }
    else if (id === "flag") at(ctx, -14, 18, 1.55, () => flag(ctx, { small: false }, 0, 0, -1, 1));
    else if (id === "lemon") { lemonShape(ctx, 0, 2, 66, 42); ctx.fillStyle = "rgba(255,255,255,.55)"; oval(ctx, -10, -7, 9, 4, -0.4); ctx.fillStyle = "#4d8a3a"; oval(ctx, 24, -16, 12, 5, -0.5); }
    else if (id.startsWith("nail")) { const c = LOOK[id.slice(4)].m; ctx.fillStyle = grad(ctx, -7, 0, 7, 0, c[0], c[1], c[0]); poly(ctx, -6, -22, 6, -22, 5, 18, 0, 28, -5, 18); rr(ctx, -13, -28, 26, 8, 3); ctx.fill(); }
    else if (id === "big") { strip(ctx, "Zn", -14, -18, 44, 11, 40, { size: 0 }); strip(ctx, "Zn", 12, -24, 52, 24, 40, { size: 0 }); }
    else if (id === "full") { const b = { x: -20, y: -24, w: 40, h: 50, cx: 0, liquid: -16 }; beakerBack(ctx, null, { small: true }, b, LOOK.Cu.sol, 0.85); ctx.strokeStyle = "#5f7f88"; ctx.lineWidth = 2; ctx.strokeRect(-20, -24, 40, 50); txt(ctx, "↑", 0, 6, { size: 26, weight: 800, color: "#fff", align: "center" }); }
    else { const b = { x: -24, y: -12, w: 48, h: 40, cx: 0 }; ctx.globalAlpha = 0.9; ctx.fillStyle = LOOK[id].sol; rr(ctx, -23, -3, 46, 30, 6); ctx.fill(); ctx.globalAlpha = 1; strip(ctx, id, 0, -30, 52, 19, 0, { size: 0 }); ctx.strokeStyle = "#5f7f88"; ctx.lineWidth = 2.4; rr(ctx, b.x, b.y, b.w, b.h, 7); ctx.stroke(); txt(ctx, id, 0, 6, { size: 16, weight: 800, align: "center", color: id === "Fe" || id === "Cu" ? "#fff" : INK }); }
  });
}
const SLOT = { wire: "dây copper", glass: "que thủy tinh", salt: "cầu muối", flag: "cờ cực âm", lemon: "chanh", nailCu: "đinh copper", nailZn: "đinh zinc", big: "thanh to", full: "rót đầy" };
function drawDrawer(ctx, s, g) {
  const items = slots(s, g), d = s._drag, t = s._clock;
  for (const q of items) {
    const on = (q.id === "big" && s.big) || (q.id === "full" && s.full) || (q.id === s.bridge), hot = s._hover === q.id && !d, held = d?.what === q.id && d.moved && !d.placed, lift = hot ? -2 : 0;
    card(ctx, q.x, q.y + lift, q.w, q.h, g.small ? 6 : 10, on ? "#ffe2a6" : hot ? "#fff" : CREAM, 3);
    if (on) { ctx.strokeStyle = CORAL; ctx.lineWidth = 2; rr(ctx, q.x + 1, q.y + lift + 1, q.w - 2, q.h - 2, g.small ? 6 : 10); ctx.stroke(); }
    if (!held) icon(ctx, g, q.id, q.x + q.w / 2, q.y + lift + q.h * (g.small ? 0.4 : 0.42), g.small ? 0.42 : 0.74);
    const text = SLOT[q.id] ?? metal(q.id).name; txt(ctx, on && s.job !== "bridge" && (q.id === "big" || q.id === "full") ? (g.small ? `✓ ${text}` : `${text}: có`) : text, q.x + q.w / 2, q.y + lift + q.h - (g.small ? 6.5 : 10), { size: g.small ? 9 : 13.5, weight: 700, align: "center", maxW: q.w - 4 });
  }
  const box = g.drawer;
  if (s.job === "weigh") return drawScale(ctx, s, g);
  if (items.length) return;
  if (s.job === "radio" || s.job === "lemon") return txt(ctx, "Đoán trước đã, rồi ngăn kéo sẽ mở.", g.w / 2, box.y + box.h / 2, { size: g.small ? 11 : 17, color: CREAM, align: "center" });
  // nothing to take yet: what the little shapes mean
  const w = box.w / 4, cy = box.y + box.h * (g.small ? 0.36 : 0.38), ty = box.y + box.h - (g.small ? 10 : 18), K = g.small ? { ...g, r: 9 } : g;
  [["electron", x => electron(ctx, { ...g, re: g.small ? 5 : 9 }, x, cy)], ...[s.left, s.right].map(id => [`ion ${metal(id).name}`, x => ion(ctx, K, metal(id).ion, x, cy)]), ["ion sulfate", x => ion(ctx, K, "SO₄²⁻", x, cy)]].forEach(([name, draw], i) => { const x = box.x + w * (i + 0.5); draw(x); txt(ctx, name, x, ty, { size: g.small ? 9.5 : 14, weight: 700, color: CREAM, align: "center" }); });
}
function drawScale(ctx, s, g) {
  const q = scaleBox(g), m = masses(s), d = s._drag, over = d?.what === "weigh" && s._over === "scale", on = s._onScale;
  const known = side => s.weighed.includes(side) || s.weighed === "LR";
  ctx.fillStyle = "#cfd8da"; rr(ctx, q.x, q.y + q.h * 0.3, q.w, q.h * 0.14, 3); ctx.fill(); ctx.fillStyle = grad(ctx, 0, q.y, 0, q.y + q.h, "#3b6d76", "#234a52"); rr(ctx, q.x + q.w * 0.06, q.y + q.h * 0.44, q.w * 0.88, q.h * 0.56, g.small ? 5 : 9); ctx.fill();
  if (over || (!d && [2, 5].includes(s.step) && !on)) { ctx.strokeStyle = VOLT; ctx.lineWidth = 2; ctx.setLineDash([6, 5]); ctx.globalAlpha = over ? 1 : 0.6; rr(ctx, q.x, q.y - 1, q.w, q.h * 0.46, 4); ctx.stroke(); ctx.setLineDash([]); ctx.globalAlpha = 1; }
  ctx.fillStyle = "#0e2b22"; rr(ctx, q.x + q.w * 0.24, q.y + q.h * 0.53, q.w * 0.52, q.h * 0.38, 3); ctx.fill();
  const read = on ? mix(0, m[on.side], easeOut(clamp(on.t * 2.2, 0, 1))) : 0;
  txt(ctx, `${vn(read)} g`, q.x + q.w / 2, q.y + q.h * 0.725, { size: g.small ? 11.5 : 21, weight: 800, color: "#8dffc6", align: "center" });
  if (on) { ctx.save(); ctx.translate(q.x + q.w * 0.12, q.y + q.h * 0.3 - g.ew * (g.small ? 0.42 : 0.36)); ctx.rotate(-Math.PI / 2); const len = q.w * 0.76, w = g.ew * (g.small ? 0.7 : 0.62); strip(ctx, on.side === "L" ? s.left : s.right, 0, 0, len, w, len * 0.24, { ...looks(s, on.side), size: 0 }); ctx.restore(); }
  for (const side of ["L", "R"]) {
    const w = q.x - g.drawer.x - (g.small ? 9 : 24), x = side === "L" ? g.drawer.x + (g.small ? 4 : 12) : q.x + q.w + (g.small ? 5 : 12), name = metal(side === "L" ? s.left : s.right).name;
    card(ctx, x, q.y, w, q.h, g.small ? 5 : 9, CREAM, 2);
    txt(ctx, name, x + w / 2, q.y + q.h * 0.28, { size: g.small ? 10 : 16, weight: 800, align: "center" });
    txt(ctx, `${vn(STRIP)} → ${known(side) ? vn(m[side]) : "?"} g`, x + w / 2, q.y + q.h * 0.68, { size: g.small ? 11 : 18, weight: 800, align: "center", color: known(side) ? (m[side] < STRIP ? MINUS : PLUS) : SOFT, maxW: w - 6 });
  }
}

// ---------- the keeper and his words ----------
function drawKeeper(ctx, s, g, tone) {
  const t = s._clock, happy = s._cheer > 0 || tone === "good", worried = tone === "warn", x = g.bub.x + (g.small ? 24 : 53), y = g.bub.y + (g.small ? 45 : 104), blink = (t % 3.7) < 0.12;
  at(ctx, x, y + Math.abs(Math.sin(t * 7)) * (s._cheer > 0 ? -3 : 0), g.small ? 0.4 : 0.92, () => {
    ctx.fillStyle = "#c98f0c"; poly(ctx, -46, 4, -40, -20, -20, -32, 20, -32, 40, -20, 46, 4); ctx.fillStyle = OIL; poly(ctx, -42, 4, -36, -18, -18, -30, 18, -30, 36, -18, 42, 4);
    line(ctx, "#b27a08", 2, 0, -20, 0, 4); ctx.fillStyle = "#6e4a08"; oval(ctx, 6, -10, 2.6); oval(ctx, 6, -1, 2.6);
    ctx.fillStyle = "#e9ae86"; oval(ctx, 0, -52, 25, 26); ctx.fillStyle = "#e38f70"; oval(ctx, -15, -46, 6, 4); oval(ctx, 15, -46, 6, 4);
    ctx.fillStyle = "#f7f4ec"; for (const [a, b, r] of [[-20, -40, 9], [-13, -31, 10], [0, -27, 12], [13, -31, 10], [20, -40, 9], [0, -36, 11]]) oval(ctx, a, b, r);
    ctx.fillStyle = worried ? "#8a3a2c" : "#a14432"; if (happy) { ctx.beginPath(); ctx.arc(0, -38, 7, 0, Math.PI); ctx.fill(); } else oval(ctx, 0, -35, worried ? 3.6 : 4.4, worried ? 2 : 1.8 + Math.abs(Math.sin(t * 6)) * (s._say ? 2 : 0));
    ctx.fillStyle = "#fff"; oval(ctx, -8, -43, 10, 4.6, -0.25); oval(ctx, 8, -43, 10, 4.6, 0.25); ctx.fillStyle = "#dc7a5c"; oval(ctx, 0, -50, 5.4, 5);
    ctx.fillStyle = INK; if (blink || happy) { line(ctx, INK, 2.2, -12, -56, -9, -58, -6, -56); line(ctx, INK, 2.2, 6, -56, 9, -58, 12, -56); } else { oval(ctx, -9, -57, 2.8, 3.4); oval(ctx, 9, -57, 2.8, 3.4); }
    line(ctx, "#f7f4ec", 3.6, -15, -65 - (worried ? -2 : 0), -5, -66 - (worried ? 3 : 0)); line(ctx, "#f7f4ec", 3.6, 5, -66 - (worried ? 3 : 0), 15, -65 - (worried ? -2 : 0));
    ctx.fillStyle = "#c98f0c"; oval(ctx, 0, -69, 38, 8.5); ctx.fillStyle = OIL; ctx.beginPath(); ctx.moveTo(-25, -70); ctx.bezierCurveTo(-25, -104, 25, -104, 25, -70); ctx.fill(); oval(ctx, 0, -71, 36, 6.5); ctx.fillStyle = "rgba(255,255,255,.45)"; oval(ctx, -11, -84, 4, 8, 0.5);
  });
}
function drawBubble(ctx, s, g) {
  const b = g.bub, m = message(s), list = pills(s, g);
  card(ctx, b.x, b.y, b.w, b.h, g.small ? 9 : 16, PAPER, 5);
  ctx.fillStyle = m.tone === "good" ? "#1f9d6b" : m.tone === "warn" ? CORAL : m.tone === "ask" ? "#2f7f86" : OIL; rr(ctx, b.x, b.y + 8, g.small ? 3 : 6, b.h - 16, 3); ctx.fill();
  drawKeeper(ctx, s, g, m.tone);
  const x = b.x + (g.small ? 48 : 106), w = b.x + b.w - x - (g.small ? 6 : 14), own = list.length === 1 && !g.small, h = b.h - (g.small ? 6 : 14) - (list.length ? list[0].h + (g.small ? 4 : 9) : 0);
  block(ctx, m.text, x, b.y + (g.small ? 3 : 7), w, own ? h : h, { size: g.small ? 11 : 18, min: g.small ? 8.5 : 13, weight: 650, lh: 1.24, color: m.tone === "warn" ? WARN : m.tone === "good" ? GOOD : INK });
  for (const p of list) {
    const hot = s._hover === p.id, down = s._press?.id === p.id;
    ctx.fillStyle = p.guess ? (hot ? "#1c6f7d" : TEAL) : hot ? "#e85a40" : CORAL; ctx.save(); if (!down) { ctx.shadowColor = "rgba(10,30,36,.4)"; ctx.shadowBlur = 5; ctx.shadowOffsetY = 2; } rr(ctx, p.x, p.y + (down ? 1 : 0), p.w, p.h, g.small ? 8 : 12); ctx.fill(); ctx.restore();
    block(ctx, p.label, p.x + 4, p.y + 1, p.w - 8, p.h - 2, { size: g.small ? 11 : 16, min: 7.5, weight: 700, color: "#fff", align: "center", lh: 1.12 });
  }
}
function drawTabs(ctx, s, g) {
  ctx.fillStyle = "#3f1610"; ctx.fillRect(0, 0, g.w, g.tabH);
  const done = doneJobs(s);
  for (const t of tabs(s, g)) {
    const on = t.id === s.job, ok = done.includes(t.id), hot = s._hover === `tab${t.n}`, name = JOBS[t.id].tab;
    if (on) { ctx.fillStyle = OIL; rr(ctx, t.x + 2, 3, t.w - 4, t.h + (g.small ? 0 : 6), [8, 8, 0, 0]); ctx.fill(); } else if (hot) { ctx.fillStyle = "rgba(255,255,255,.12)"; ctx.fillRect(t.x, 0, t.w, t.h); }
    const mark = ok ? "✓" : `${t.n}`, color = on ? "#3f1610" : ok ? "#9fe6c2" : CREAM;
    txt(ctx, g.small ? (on ? `${mark} ${name}` : mark) : `${mark}${ok ? "" : "."} ${name}`, t.x + t.w / 2, t.h / 2 + 2, { size: g.small ? 11 : 14.5, weight: on ? 800 : 600, color, align: "center", maxW: t.w - 8 });
  }
}
const FOOT = {
  dip: ["Bỏ qua nhiệt mất ra ngoài. Hạt vẽ phóng to, không theo tỉ lệ.", "Coi như nhiệt không mất ra ngoài. Ion và electron vẽ phóng to, số lượng chỉ là tượng trưng; hình không theo tỉ lệ."],
  lemon: ["Mỗi quả 0,95 V, 1000 Ω: số minh họa. Không ăn chanh đã cắm kim loại.", "Mỗi quả 0,95 V và 1000 Ω là số minh họa. Không ăn chanh đã cắm kim loại. Hình không theo tỉ lệ."],
  any: ["Điều kiện chuẩn, bỏ qua điện trở trong. Hình không theo tỉ lệ.", "Ion 1 M, 25 °C, bỏ qua điện trở trong nên pin thật thắp đèn yếu hơn. Ion, electron vẽ phóng to, số lượng tượng trưng; hình không theo tỉ lệ."],
};
const drawFoot = (ctx, s, g) => txt(ctx, (FOOT[s.job] ?? FOOT.any)[g.small ? 0 : 1], g.w / 2, g.h - g.footH / 2 - (g.small ? 0 : 1), { size: g.small ? 8.5 : 11.5, weight: 500, color: "#ecd2bd", align: "center", maxW: g.w - 8 });

/** Where to pull next: a dashed arrow, only while nothing is held. */
function hint(s, g) {
  if (s._drag?.moved || s._say) return null;
  const from = slots(s, g), mid = q => ({ x: q.x + q.w / 2, y: q.y - 2 });
  if (s.job === "dip" && s.step === 1) return [{ x: g.R.sx + g.ew * 1.1, y: g.top + (g.small ? 26 : 60) }, { x: g.R.sx + g.ew * 1.1, y: g.rim + g.bh * 0.34 }];
  if (s.job === "bridge" && s.step === 1 && s.bridge === "none") return [mid(from[1]), { x: g.A / 2, y: g.arch + (g.small ? 30 : 64) }];
  if (s.job === "bridge" && s.step === 3) return [{ x: g.A / 2 - (g.small ? 34 : 70), y: g.arch }, { x: g.A / 2 - (g.small ? 34 : 70), y: g.arch - (g.small ? 38 : 90) }];
  if (s.job === "pole" && s.step === 0) return ["L", "R"].map(z => [{ ...mid(from[0]), x: g.w / 2 + sideX(z) * from[0].w * 0.3 }, { x: g[z].sx - sideX(z) * g.ew * 0.7, y: g.strip.top + (g.small ? 18 : 40) }]).flat();
  if (s.job === "pole" && s.step === 1 && s.right === "Zn") return [{ x: g.w / 2, y: from[0].y - 2 }, { x: g.R.cx - 10, y: g.rim + g.bh * 0.3 }];
  if (s.job === "lemon" && s.step === 1) return [mid(from[0]), { x: g.A * 0.78, y: g.bench - g.bh * 0.3 }];
  if (s.job === "lemon" && s.step === 3) return [mid(from[1]), { x: lemonsAt(s, g).at(-1).nail, y: g.bench - 4 }];
  if (s.job === "weigh" && (s.step === 1 || s.step === 4) && s.hours < 1) { const m = moonAt(s, g); return [{ x: m.x + m.r + (g.small ? 44 : 80), y: m.y }, { x: m.x + m.r + (g.small ? 86 : 190), y: m.y - 3 }]; }
  if (s.job === "weigh" && (s.step === 2 || s.step === 5) && !s._onScale) { const b = g[s.step === 5 || s.weighed === "L" ? "R" : "L"], q = scaleBox(g); return [{ x: b.sx + b.inner * g.ew * 0.9, y: g.bench - g.bh * 0.2 }, { x: q.x + q.w / 2 + (b.inner > 0 ? -1 : 1) * q.w * 0.3, y: q.y + 2 }]; }
  return null;
}
function drawHint(ctx, s, g) {
  const h = hint(s, g) ?? [];
  for (let i = 0; i < h.length; i += 2) {
    const a = h[i], b = h[i + 1], an = Math.atan2(b.y - a.y, b.x - a.x), z = g.small ? 6 : 11, m = (s._clock * 0.7) % 1;
    ctx.save(); ctx.globalAlpha = 0.9; ctx.lineDashOffset = -s._clock * 30; ctx.setLineDash(g.small ? [5, 5] : [9, 8]);
    line(ctx, "rgba(20,30,36,.65)", g.small ? 4 : 7, a.x, a.y, b.x, b.y); line(ctx, VOLT, g.small ? 2 : 3.6, a.x, a.y, b.x, b.y); ctx.setLineDash([]);
    ctx.fillStyle = VOLT; ctx.strokeStyle = "rgba(20,30,36,.65)"; ctx.lineWidth = 1; ctx.beginPath(); for (const q of [0, 2.4, -2.4]) ctx.lineTo(b.x + z * Math.cos(an + q), b.y + z * Math.sin(an + q)); ctx.closePath(); ctx.fill(); ctx.stroke();
    ctx.globalAlpha = 1 - m; ctx.fillStyle = "#fff"; oval(ctx, mix(a.x, b.x, m), mix(a.y, b.y, m), z * 0.55); ctx.restore();
  }
}
function drawCarried(ctx, s, g) {
  const d = s._drag;
  if (!d?.moved || d.what === "strip" || d.what === "moon") return;
  if (["wire", "glass", "salt"].includes(d.what)) { const p = bridgePath(g), cx = g.A / 2, cy = g.arch, dx = d.placed ? d.x - d.sx : d.x - cx, dy = d.placed ? d.y - d.sy : d.y - cy; ctx.save(); ctx.translate(dx, dy); drawBridge(ctx, s, g, d.what, p, true); ctx.restore(); return; }
  if (d.what === "weigh") { const m = d.side === "L" ? s.left : s.right; at(ctx, d.x, d.y, 1, () => strip(ctx, m, 0, -g.strip.len * 0.4, g.strip.len, g.ew, -g.strip.len * 0.12, { ...looks(s, d.side), size: g.small ? 10.5 : 17 })); return; }
  if (d.what === "flag") return flag(ctx, g, d.x, d.y + 16 * g.k, -1, 1);
  if (d.what === "lemon") return icon(ctx, g, "lemon", d.x, d.y, g.small ? 1.1 : 2.2);
  icon(ctx, g, d.what, d.x, d.y - (g.small ? 12 : 0), g.small ? 0.85 : 1.5);
}

// ---------- panel ----------
function consoleBox(box, api) {
  const p = document.createElement("p"), row = document.createElement("div");
  p.className = "hint"; p.style.margin = "0"; p.setAttribute("aria-live", "polite");
  row.style.cssText = "display:flex;flex-direction:column;gap:8px"; box.append(p, row);
  let old = "";
  return () => {
    const s = api.state, text = message(s).text, list = actions(s), key = `${s.job}${s.step}` + list.map(b => b.id + b.label).join("|");
    if (p.textContent !== text) p.textContent = text;
    if (key === old) return;
    old = key;
    const held = row.contains(document.activeElement);
    row.replaceChildren(...[...list, { id: "redo", label: "Làm lại việc này", quiet: true }].filter(b => !(b.quiet && s.step === 0)).map(b => {
      const q = document.createElement("button");
      q.type = "button"; q.textContent = b.guess && !b.label.startsWith("Cắm") ? `Đoán: ${b.label}` : b.label; if (b.main) q.className = "primary";
      q.addEventListener("click", () => perform(api.state, api, b.id));
      return q;
    }));
    if (held) row.querySelector("button")?.focus();
  };
}
const noteBox = text => (box, api) => { const p = document.createElement("p"); p.className = "hint"; p.style.margin = "0"; box.append(p); return () => { const t = text(api.state); if (p.textContent !== t) p.textContent = t; box.hidden = !t; }; };
const metals = BENCH.map(id => ({ value: id, label: `${both(metal(id))}, E° = ${signed(metal(id).E)} V` }));
const names = BENCH.map(id => ({ value: id, label: both(metal(id)) })); // before the E° ladder has been met
const building = s => (s.job === "radio" && s.step > 0) || s.job === "free";

mount({
  slug: "pin-dien-hoa",
  version: "1.0.0",
  title: "Pin điện hóa",
  hint: "Đảo Đèn mất điện giữa bão. Đoán trước, rồi kéo thanh kim loại, cầu muối, quả chanh vào cảnh để tự làm pin thắp sáng đảo.",
  initialState,
  sanitize,
  transport: false,
  step: live,
  controls: [
    { type: "select", key: "job", label: "Việc cần làm", options: JOB_IDS.map((id, i) => ({ value: id, label: `${i + 1}. ${JOBS[id].tab}` })), onChange(s, api) { perform(s, api, `job:${s.job}`); } },
    { type: "custom", render: consoleBox },
    { type: "heading", label: "Lắp trên bàn", visible: s => building(s) || ["pole", "lemon", "weigh"].includes(s.job) },
    { type: "select", key: "left", label: "Cốc trái", options: metals, visible: building, onChange: viaModel("left", v => `put:L:${v}`) },
    { type: "select", key: "right", label: "Cốc phải", options: metals, visible: building, onChange: viaModel("right", v => `put:R:${v}`) },
    { type: "select", key: "right", label: "Cốc phải", options: names, visible: s => s.job === "pole", disabled: s => ![1, 3].includes(s.step), onChange: viaModel("right", v => `put:R:${v}`) },
    { type: "checkbox", key: "big", label: "Dùng thanh kim loại to", visible: building, onChange: viaModel("big", () => "big") },
    { type: "checkbox", key: "full", label: "Rót đầy hai cốc", visible: s => s.job === "radio" && s.step > 0, onChange: viaModel("full", () => "full") },
    { type: "stepper", key: "lemons", label: "Số quả chanh", min: 1, max: LEMON.max, step: 1, visible: s => s.job === "lemon", disabled: s => s.step === 0, onChange: viaModel("lemons", v => `lemons:${v}`) },
    { type: "slider", key: "hours", label: "Thời gian pin chạy", min: 0, max: NIGHT, step: 0.25, unit: "giờ", digits: 2, visible: hasMoon, disabled: s => !canNight(s), onChange: viaModel("hours", v => `hours:${v}`) },
    { type: "slider", key: "R", label: "Điện trở của đèn", min: 5, max: 50, step: 1, unit: "Ω", digits: 0, visible: s => s.job === "free" },
    { type: "heading", label: "Quan sát" },
    { type: "checkbox", key: "ions", label: "Hiện ion và electron" },
    { type: "checkbox", key: "current", label: "Ghi thêm chiều dòng điện quy ước" },
    { type: "custom", render: noteBox(s => (s.step >= JOBS[s.job].last ? NOTES[s.job] : "")) },
    { type: "heading", label: "Họ hàng của pin" },
    { type: "select", key: "kin", label: "Nguồn điện hóa học khác", options: Object.entries(KINDS).map(([value, q]) => ({ value, label: q.label })) },
    { type: "custom", render: noteBox(s => KINDS[s.kin].text) },
    { type: "heading", label: "An toàn" },
    { type: "custom", render: noteBox(() => SAFETY) },
  ],
  readouts: [
    { label: "Sức điện động E°pin", value: s => (s.job === "lemon" ? (s.step ? `${vn(led(s.lemons, s.nail).emf)} V` : "?") : s.job === "dip" ? "–" : cell(s).same ? "0 V" : roles(s) && s.job !== "bridge" ? `${vn(cell(s).emf, 3)} V` : "?") },
    { label: "Cực âm (−), cực dương (+)", value: s => (s.job === "lemon" ? (s.nail === "Zn" ? "zinc, copper" : "–") : roles(s) ? `${cell(s).anode.name}, ${cell(s).cathode.name}` : s.job === "dip" ? "–" : "?") },
    { label: "Phản ứng", value: s => (s.job === "dip" ? (s.step >= 3 ? "Zn + Cu²⁺ → Zn²⁺ + Cu" : "?") : s.job === "lemon" ? (s.step === 4 ? "Zn + 2H⁺ → Zn²⁺ + H₂" : "?") : ["half", "full"].includes(roles(s)) ? overall(cell(s).anode, cell(s).cathode) : "?") },
    { label: "Dòng điện qua dây", value: s => (flow(s) ? (s.job === "lemon" ? `${vn(ampere(s) * 1000, 1)} mA` : s.job === "weigh" || s.job === "free" ? `${vn(ampere(s), 3)} A` : "có") : "không có") },
  ],
  pointer: {
    down(p, s, api, view) {
      wake(s);
      const g = geo(view, s), base = { x: p.x, y: p.y, sx: p.x, sy: p.y, moved: false };
      const b = [...tabs(s, g), ...pills(s, g)].find(q => inside(p, q, q.kind === "tab" ? 0 : 2));
      if (b) { s._press = b; return true; }
      const slot = slots(s, g).find(q => inside(p, q, 1));
      if (slot) { s._drag = { ...base, what: slot.id, slot }; return true; }
      const item = sceneItem(p, s, g);
      if (item) { s._drag = { ...base, ...item, was: s.hours }; return true; }
      if (canSwitch(s) && inside(p, { x: g.dev.x, y: g.dev.y, w: g.dev.w, h: g.dev.h + (g.dev.kind === "lamp" ? (g.small ? 20 : 36) : 0) }, 6)) { s._press = { kind: "act", id: "switch", x: g.dev.x, y: g.dev.y, w: g.dev.w, h: g.dev.h + 40 }; return true; }
      return false;
    },
    move(p, s, api, view) {
      const d = s._drag, g = geo(view, s);
      if (!d) return;
      d.x = p.x; d.y = p.y;
      if (Math.hypot(p.x - d.sx, p.y - d.sy) > 5) d.moved = true;
      if (d.what === "moon") {
        if (!canNight(s)) return;
        const h = clamp(((p.x - g.win.x) / g.win.w - 0.1) / 0.8, 0, 1) * NIGHT;
        perform(s, api, `hours:${h > NIGHT - 0.12 ? NIGHT : Math.round(h * 20) / 20}`);
        return;
      }
      s._over = d.moved ? targetAt(p, s, g, d.what) : null;
    },
    up(p, s, api, view) {
      const g = geo(view, s), b = s._press, d = s._drag;
      s._press = s._drag = null; s._over = null;
      if (b) { if (inside(p, b, 10)) press(s, api, b); return; }
      if (!d) return;
      if (d.what === "moon") { api.sync(); if (d.was !== s.hours) api.emit("param", { key: "hours", value: s.hours }, "param"); return; }
      if (d.moved) dropped(s, api, g, d, p);
      else if (d.slot) tapped(s, api, g, d.slot);
      else if (d.what === "strip") perform(s, api, "dip");
      else if (d.what === "weigh") perform(s, api, `weigh:${d.side}`);
      else if (d.placed) say(s, d.what === "lemon" ? "Kéo quả chanh ra khỏi bàn để bớt đi." : "Kéo ra khỏi hai cốc để nhấc lên.", p.x, p.y - 14);
    },
    hover(p, s, api, view) {
      wake(s);
      const g = geo(view, s), b = [...tabs(s, g), ...pills(s, g)].find(q => inside(p, q)), slot = !b && slots(s, g).find(q => inside(p, q)), item = !b && !slot && sceneItem(p, s, g);
      const dev = !b && !slot && !item && canSwitch(s) && inside(p, { x: g.dev.x, y: g.dev.y, w: g.dev.w, h: g.dev.h + 20 }, 4);
      s._hover = b ? (b.kind === "tab" ? `tab${b.n}` : b.id) : slot ? slot.id : item ? item.what : dev ? "device" : null;
      document.querySelector("canvas").style.cursor = b || dev || slot?.id === "big" || slot?.id === "full" ? "pointer" : slot || item ? "grab" : "";
    },
  },
  draw(ctx, s, view) {
    wake(s);
    const g = (geoNow = geo(view, s));
    if (s.job !== "lemon") ensureIons(s, g);
    ctx.drawImage(sheet("hut", g.w, g.h, `${g.bench}|${g.A}|${g.small}`, q => paintHut(q, g)), 0, 0, g.w, g.h);
    drawOutside(ctx, s, g);
    drawMoon(ctx, s, g);
    if (s._glow > 0.02 && g.dev.kind === "lamp") { ctx.save(); ctx.globalCompositeOperation = "soft-light"; glow(ctx, g.dev.cx, g.dev.y + g.dev.h * 0.6, g.w * 0.75, "rgba(255,196,90,1)", s._glow); ctx.restore(); }
    if (s.job === "lemon") drawLemons(ctx, s, g); else if (g.one) drawDip(ctx, s, g); else drawBench(ctx, s, g);
    drawLadder(ctx, s, g);
    drawDrawer(ctx, s, g);
    drawBubble(ctx, s, g);
    drawTabs(ctx, s, g);
    drawFoot(ctx, s, g);
    drawHint(ctx, s, g);
    drawCarried(ctx, s, g);
    if (s._say) {
      const { text, x, y, t } = s._say, w = Math.min(g.small ? 180 : 300, g.w - 12), size = g.small ? 11 : 15, q = wrap(ctx, text, w - 16, 200, size, size, 600, 1.25), h = q.lines.length * size * 1.25 + 14;
      const bx = clamp(x - w / 2, 5, g.w - w - 5), by = clamp(y - h, g.bub.y + g.bub.h + 3, g.h - h - 4);
      ctx.globalAlpha = Math.min(1, t * 3); card(ctx, bx, by, w, h, 9, "#fff", 6); block(ctx, text, bx + 8, by + 5, w - 16, h - 10, { size, weight: 600, lh: 1.25 }); ctx.globalAlpha = 1;
    }
    if (s._party) { // sparks from the lamp
      const t = s._party.t, n = s._party.big ? 70 : 24, k = g.small ? 0.5 : 1, ox = g.dev.cx, oy = g.dev.y + g.dev.h * 0.6;
      for (let i = 0; i < n; i++) {
        const a = rnd(i, 1) * TAU, v = (120 + rnd(i, 2) * 330) * k, z = t * 0.9, x = ox + Math.cos(a) * v * (1 - Math.exp(-2 * z)), y = oy + Math.sin(a) * v * 0.7 * (1 - Math.exp(-2 * z)) + 70 * k * z * z, r = (3 + rnd(i, 3) * 4) * k * clamp(2.6 - t, 0, 1);
        if (r <= 0) continue;
        ctx.fillStyle = [VOLT, "#ff9d5c", "#fff6cf", "#8fe3d8"][i % 4]; ctx.beginPath(); for (let j = 0; j < 8; j++) { const q = (j * Math.PI) / 4 + t * 2 + i, m = j % 2 ? r * 0.35 : r; ctx.lineTo(x + m * Math.cos(q), y + m * Math.sin(q)); } ctx.closePath(); ctx.fill();
      }
    }
  },
});
