import { mount, fmt, clamp } from "../../kit/v1/kit.js";
import {
  PIECES, KINDS, JOBS, WET_CHEWS, CHYME, MIX, FAT, SQUEEZES, TUBES, SENT, DISHES, DISH_IDS, PLATE_MAX, TROUBLES, LEFT_OPTIONS, STOPS, RING,
  initialState, sanitize, beads, jobOf, guessOf, guess, started, verdict, missionMet, talk,
  biteNow, crumbs, tasted, isSweet, pour, chew, newBite,
  squeeze, newBolus, flip, closeLid,
  stomachNow, addToStomach, churn, tryStomachWall, newChyme,
  surface, fatCut, tubeKind, tubeDone, tubeResult, addToTube, squeezeTube, newTube, tryDuct,
  area, absorbedOf, isFlat, isFull, pull, sendWave,
  plateOf, togglePlate, trip, answerOf, eat, finishMeal, newMeal,
} from "./model.js";

// The world is a paper-cut theatre: every organ is a hole cut through sheets of coloured paper.
const FONT = 'system-ui, -apple-system, "Segoe UI", Roboto, sans-serif';
const C = {
  mustard: "#f4b942", mustardD: "#dd9a22", teal: "#1b7f80", tealD: "#125f63", tealL: "#2f9a98", cream: "#fff5e1", creamD: "#f1dfbf",
  skin: "#ffdcb4", skinD: "#f6bd8e", coral: "#f7937a", rose: "#e35d6e", wine: "#a83257", plum: "#4d173a", plumD: "#380f2b",
  ink: "#3b1a2e", hair: "#2b1a24", blood: "#d42f3f", lymph: "#c3cf4a", good: "#17755a", warn: "#a93a12",
};
const TINT = { T: "#ffeaa6", M: "#ffcf4d", S: "#f3f6ff", G: "#ffeaa6", P: "#ff8fa0", K: "#ff8fa0", A: "#ff8fa0", L: "#ffab2e", Y: "#d98a14", F: "#ffab2e", N: "#7fd0ff", V: "#cda8ff", X: "#86d67f" };
const SHORT = { T: "tinh bột", M: "maltose", S: "đường sữa", G: "đường đơn", P: "protein", K: "chuỗi ngắn", A: "amino acid", L: "mỡ", Y: "glycerol", F: "acid béo", N: "nước", V: "vitamin", X: "chất xơ" };
const TAU = Math.PI * 2;
const lerp = (a, b, t) => a + (b - a) * t;
const ease = t => (t < 0 ? 0 : t > 1 ? 1 : t * t * (3 - 2 * t));
const rnd = (a, b = 0) => { const v = Math.sin(a * 12.9898 + b * 78.233) * 43758.5453; return v - Math.floor(v); };
const path = d => new Path2D(d);

// ---------- layout ----------
const W = 640, H = 560; // design box of every scene
function geo(view) {
  const { w, h } = view;
  const small = w < 560 || h < 470;
  const mapW = small ? 54 : clamp(w * 0.245, 170, 216);
  const foot = small ? 11 : 18, headH = small ? 56 : 92, dockH = small ? 62 : 104;
  const ws = { x: mapW, y: headH, w: w - mapW, h: Math.max(60, h - headH - dockH - foot) };
  const k = Math.min(ws.w / W, ws.h / H);
  return { w, h, small, mapW, foot, headH, dockH, ws, k, ox: ws.x + (ws.w - W * k) / 2, oy: ws.y + (ws.h - H * k) / 2, dockY: h - foot - dockH };
}
const toScene = (g, p) => ({ x: (p.x - g.ox) / g.k, y: (p.y - g.oy) / g.k });
const toPx = (g, x, y) => ({ x: g.ox + x * g.k, y: g.oy + y * g.k });

// ---------- paper ----------
const cache = new Map();
/** A canvas painted once in CSS pixels and reused until its size changes. */
function sheet(key, w, h, paint) {
  const dpr = window.devicePixelRatio || 1;
  const id = `${key}|${w}|${h}|${dpr}`;
  let c = cache.get(id);
  if (!c) {
    c = document.createElement("canvas");
    c.width = Math.max(1, Math.ceil(w * dpr)); c.height = Math.max(1, Math.ceil(h * dpr));
    const x = c.getContext("2d");
    x.scale(dpr, dpr);
    paint(x, dpr);
    if (cache.size > 40) cache.clear();
    cache.set(id, c);
  }
  return c;
}
const stamp = (ctx, c, x, y, w, h) => ctx.drawImage(c, x, y, w, h);
function grain(x, w, h, strength = 0.05) {
  const c = document.createElement("canvas");
  c.width = c.height = 96;
  const q = c.getContext("2d");
  for (let i = 0; i < 900; i++) { q.fillStyle = rnd(i, 1) > 0.5 ? `rgba(255,255,255,${strength * 1.6})` : `rgba(60,10,40,${strength})`; q.fillRect(rnd(i, 2) * 96, rnd(i, 3) * 96, 1 + rnd(i, 4) * 1.6, 1); }
  x.save(); x.fillStyle = x.createPattern(c, "repeat"); x.globalCompositeOperation = "source-atop"; x.fillRect(0, 0, w, h); x.restore();
}
/** Sheets of paper with the same hole, each cut a little wider than the one below it. */
function cave(x, dpr, w, h, place, hole, deep, sheets) {
  x.fillStyle = deep; x.fillRect(0, 0, w, h);
  const k = place.k;
  for (const [color, d] of sheets) {
    const c = document.createElement("canvas");
    c.width = Math.ceil(w * dpr); c.height = Math.ceil(h * dpr);
    const q = c.getContext("2d");
    q.scale(dpr, dpr);
    q.fillStyle = color; q.fillRect(0, 0, w, h);
    q.globalCompositeOperation = "destination-out";
    q.translate(place.x, place.y); q.scale(k, k);
    q.fillStyle = q.strokeStyle = "#000"; q.lineJoin = q.lineCap = "round";
    hole(q, d);
    x.save();
    x.shadowColor = "rgba(45,5,32,.5)"; x.shadowBlur = 13 * k * dpr; x.shadowOffsetY = 5 * k * dpr;
    x.drawImage(c, 0, 0, w, h);
    x.restore();
  }
}
const holeOf = p => (q, d) => { q.fill(p); if (d) { q.lineWidth = 2 * d; q.stroke(p); } };
/** One loose piece of paper: a shadow, the sheet, a light cut edge. */
function cut(x, p, color, lift = 4, edge = true) {
  x.save(); x.translate(0, lift); x.fillStyle = "rgba(45,5,32,.26)"; x.fill(p); x.restore();
  x.fillStyle = color; x.fill(p);
  if (edge) { x.strokeStyle = "rgba(255,255,255,.28)"; x.lineWidth = 1.6; x.stroke(p); }
}
function tube(x, p, color, width, lift = 4) {
  x.lineCap = x.lineJoin = "round";
  if (lift) { x.save(); x.translate(0, lift); x.strokeStyle = "rgba(45,5,32,.26)"; x.lineWidth = width; x.stroke(p); x.restore(); }
  x.strokeStyle = color; x.lineWidth = width; x.stroke(p);
  x.strokeStyle = "rgba(255,255,255,.22)"; x.lineWidth = Math.max(1, width * 0.16); x.stroke(p);
}
const oval = (x, cx, cy, a, b, rot = 0) => { x.beginPath(); x.ellipse(cx, cy, Math.max(0, a), Math.max(0, b), rot, 0, TAU); x.fill(); };
const ovalPath = (cx, cy, a, b, rot = 0) => { const p = new Path2D(); p.ellipse(cx, cy, a, b, rot, 0, TAU); return p; };
const boxPath = (a, b, w, h, r) => { const p = new Path2D(); p.roundRect(a, b, w, h, r); return p; };
function line(x, color, width, ...pts) {
  x.strokeStyle = color; x.lineWidth = width; x.lineCap = x.lineJoin = "round";
  x.beginPath(); x.moveTo(pts[0], pts[1]);
  if (pts.length === 6) x.quadraticCurveTo(...pts.slice(2)); else for (let i = 2; i < pts.length; i += 2) x.lineTo(pts[i], pts[i + 1]);
  x.stroke();
}

// ---------- text ----------
function txt(ctx, text, x, y, { size = 13, weight: w = 600, color = C.ink, align = "left", halo } = {}) {
  ctx.font = `${w} ${size}px ${FONT}`; ctx.textAlign = align; ctx.textBaseline = "middle";
  if (halo) { ctx.strokeStyle = halo; ctx.lineWidth = Math.max(3, size * 0.3); ctx.lineJoin = "round"; ctx.strokeText(text, x, y); }
  ctx.fillStyle = color; ctx.fillText(text, x, y);
}
function fit(ctx, text, x, y, maxW, style) {
  ctx.font = `${style.weight ?? 600} ${style.size}px ${FONT}`;
  txt(ctx, text, x, y, { ...style, size: style.size * Math.min(1, maxW / Math.max(1, ctx.measureText(text).width)) });
}
function wrap(ctx, text, maxW, size, weight) {
  ctx.font = `${weight} ${size}px ${FONT}`;
  const lines = [""];
  for (const word of text.split(" ")) {
    const next = lines[lines.length - 1] ? `${lines[lines.length - 1]} ${word}` : word;
    if (ctx.measureText(next).width > maxW && lines[lines.length - 1]) lines.push(word); else lines[lines.length - 1] = next;
  }
  return lines;
}
/** Text centred vertically in a box, shrunk until it fits. */
function block(ctx, text, x, y, w, h, { size, min = 8.5, weight = 600, align = "left", lead = 1.22, ...style }) {
  let lines = wrap(ctx, text, w, size, weight);
  while (size > min && lines.length * size * lead > h) lines = wrap(ctx, text, w, (size -= 0.5), weight);
  const lh = size * lead, top = y + (h - lines.length * lh) / 2 + lh / 2;
  lines.forEach((l, i) => txt(ctx, l, align === "center" ? x + w / 2 : x, top + i * lh, { size, weight, align, ...style }));
}
/** A paper label pinned at a point of the scene; coordinates in the design box, type in real pixels. */
function tag(ctx, g, text, x, y, { align = "center", size = g.small ? 10 : 13.5, color = C.ink, paper = C.cream, bare = false } = {}) {
  const p = toPx(g, x, y);
  if (bare) return txt(ctx, text, p.x, p.y, { size, weight: 700, color: paper, align, halo: C.plum });
  ctx.font = `700 ${size}px ${FONT}`;
  const w = ctx.measureText(text).width + size * 1.1, h = size * 1.75;
  let a = align === "center" ? p.x - w / 2 : align === "right" ? p.x - w : p.x;
  a = clamp(a, g.ws.x + 3, Math.max(g.ws.x + 3, g.ws.x + g.ws.w - w - 3));
  ctx.fillStyle = "rgba(45,5,32,.3)"; ctx.beginPath(); ctx.roundRect(a, p.y - h / 2 + 2, w, h, h * 0.32); ctx.fill();
  ctx.fillStyle = paper; ctx.beginPath(); ctx.roundRect(a, p.y - h / 2, w, h, h * 0.32); ctx.fill();
  txt(ctx, text, a + w / 2, p.y + 0.5, { size, weight: 700, color, align: "center" });
}

// ---------- the pieces of a meal: a shape for each, then a colour ----------
const SPAN = { T: 7.6, M: 3.9, S: 3.9, G: 2, P: 7.6, K: 3.9, A: 2, L: 5.4, Y: 3.4, F: 5, N: 2.3, V: 2.4, X: 5 }; // width in bead radii
function hexagon(x, cx, cy, r) { x.beginPath(); for (let i = 0; i < 6; i++) x.lineTo(cx + r * Math.cos((i * Math.PI) / 3), cy + r * Math.sin((i * Math.PI) / 3)); x.closePath(); }
function edged(x, color, r) { x.fillStyle = color; x.fill(); x.strokeStyle = "rgba(59,15,40,.55)"; x.lineWidth = Math.max(0.6, r * 0.16); x.stroke(); }
function letter(x, t, cx, cy, r) { x.fillStyle = C.ink; x.font = `800 ${r * 1.25}px ${FONT}`; x.textAlign = "center"; x.textBaseline = "middle"; x.fillText(t, cx, cy + r * 0.07); }
function tail(x, cx, cy, r, len, color) { // a fatty acid: a round head and a wavy tail to the right
  x.strokeStyle = "rgba(59,15,40,.5)"; x.lineWidth = r * 0.95; x.lineCap = "round";
  const wave = () => { x.beginPath(); x.moveTo(cx, cy); for (let i = 1; i <= 12; i++) x.lineTo(cx + (len * i) / 12, cy + Math.sin(i * 1.05) * r * 0.42); x.stroke(); };
  wave(); x.strokeStyle = color; x.lineWidth = r * 0.62; wave();
}
function piece(x, kind, cx, cy, r, rot = 0, letters = false) {
  x.save(); x.translate(cx, cy); x.rotate(rot);
  const color = TINT[kind];
  const chain = (n, square) => {
    const at = i => [(i - (n - 1) / 2) * r * 1.9, (i % 2 ? 0.34 : -0.34) * r * (n > 2 ? 1 : 0.5)];
    if (n > 1) { const pts = []; for (let i = 0; i < n; i++) pts.push(...at(i)); if (pts.length === 6) pts.push(...at(n - 1)); line(x, "rgba(59,15,40,.75)", r * 0.55, ...pts); }
    for (let i = 0; i < n; i++) {
      const [a, b] = at(i);
      if (square) { x.beginPath(); x.roundRect(a - r * 0.86, b - r * 0.86, r * 1.72, r * 1.72, r * 0.38); } else hexagon(x, a, b, r);
      edged(x, color, r);
      if (kind === "S" && i) { x.fillStyle = "#8fa6d8"; hexagon(x, a, b, r * 0.45); x.fill(); }
      if (letters) letter(x, square ? "A" : "Đ", a, b, r);
    }
  };
  if (kind === "T") chain(4); else if (kind === "M" || kind === "S") chain(2); else if (kind === "G") chain(1);
  else if (kind === "P") chain(4, true); else if (kind === "K") chain(2, true); else if (kind === "A") chain(1, true);
  else if (kind === "L") {
    for (const d of [-1, 0, 1]) tail(x, -r * 1.5, d * r * 1.35, r, r * 3.9, color);
    x.beginPath(); x.roundRect(-r * 2.4, -r * 2, r * 1.2, r * 4, r * 0.4); edged(x, TINT.Y, r);
  } else if (kind === "Y") { x.beginPath(); x.roundRect(-r * 0.62, -r * 1.7, r * 1.24, r * 3.4, r * 0.4); edged(x, color, r); }
  else if (kind === "F") { tail(x, -r * 1.2, 0, r, r * 3.5, color); x.beginPath(); x.arc(-r * 1.4, 0, r * 0.95, 0, TAU); edged(x, color, r); if (letters) letter(x, "B", -r * 1.4, 0, r * 0.9); }
  else if (kind === "N") { x.beginPath(); x.moveTo(0, -r * 1.35); x.bezierCurveTo(r * 1.2, -r * 0.1, r * 0.9, r * 1.1, 0, r * 1.1); x.bezierCurveTo(-r * 0.9, r * 1.1, -r * 1.2, -r * 0.1, 0, -r * 1.35); edged(x, color, r); if (letters) letter(x, "N", 0, r * 0.25, r * 0.85); }
  else if (kind === "V") { x.beginPath(); for (let i = 0; i < 10; i++) { const a = -Math.PI / 2 + (i * Math.PI) / 5, q = r * (i % 2 ? 0.6 : 1.3); x.lineTo(q * Math.cos(a), q * Math.sin(a)); } x.closePath(); edged(x, color, r); if (letters) letter(x, "V", 0, 0.5, r * 0.75); }
  else { line(x, "rgba(59,15,40,.6)", r * 1.05, -r * 2.2, r * 0.5, -r * 0.7, -r * 0.4, r * 0.8, r * 0.4, r * 2.2, -r * 0.5); line(x, color, r * 0.7, -r * 2.2, r * 0.5, -r * 0.7, -r * 0.4, r * 0.8, r * 0.4, r * 2.2, -r * 0.5); line(x, color, r * 0.55, -r * 0.7, -r * 0.4, -r * 0.4, -r * 1.3); line(x, color, r * 0.55, r * 0.8, r * 0.4, r * 1.1, r * 1.3); }
  x.restore();
}
/** A piece scaled to fit a box, for legends and buttons. */
const icon = (x, kind, cx, cy, size) => piece(x, kind, cx, cy, Math.min(size / SPAN[kind], size / ({ L: 4.4, Y: 3.6 }[kind] ?? 2.7)));
/** An enzyme is drawn as a pair of scissors. */
function scissors(x, cx, cy, r, color = C.tealL, open = 0.35, rot = 0) {
  x.save(); x.translate(cx, cy); x.rotate(rot);
  for (const k of [-1, 1]) {
    x.save(); x.rotate(k * open);
    line(x, "rgba(59,15,40,.5)", r * 0.42, -r * 0.2, 0, r * 1.35, 0); line(x, "#f3f8f8", r * 0.26, -r * 0.2, 0, r * 1.35, 0);
    x.strokeStyle = "rgba(59,15,40,.5)"; x.lineWidth = r * 0.46; x.beginPath(); x.arc(-r * 0.75, -k * r * 0.12, r * 0.42, 0, TAU); x.stroke();
    x.strokeStyle = color; x.lineWidth = r * 0.3; x.stroke();
    x.restore();
  }
  x.restore();
}
function drop(x, cx, cy, r, color, mark) {
  const p = path(`M0,${-r * 1.35} C${r * 1.15},${-r * 0.2} ${r},${r} 0,${r} C${-r},${r} ${-r * 1.15},${-r * 0.2} 0,${-r * 1.35}Z`);
  x.save(); x.translate(cx, cy);
  cut(x, p, color, 4);
  x.fillStyle = "rgba(255,255,255,.4)"; oval(x, -r * 0.4, r * 0.05, r * 0.14, r * 0.3, 0.3);
  if (mark === "scissors") scissors(x, 0, r * 0.18, r * 0.42, C.tealD, 0.42, -0.7);
  else if (mark) { x.fillStyle = C.ink; x.font = `800 ${r * (mark.length > 2 ? 0.6 : 0.85)}px ${FONT}`; x.textAlign = "center"; x.textBaseline = "middle"; x.fillText(mark, 0, r * 0.25); }
  x.restore();
}
/** The round grip a finger can take hold of, with arrows for the way it moves. */
function knob(x, cx, cy, r, dir, hot, clock) {
  const pulse = hot ? 1.1 : 1 + Math.sin(clock * 4) * 0.035;
  x.save(); x.translate(cx, cy); x.scale(pulse, pulse);
  x.fillStyle = "rgba(45,5,32,.3)"; oval(x, 0, 5, r, r);
  x.fillStyle = C.mustard; oval(x, 0, 0, r, r);
  x.strokeStyle = C.cream; x.lineWidth = r * 0.12; x.beginPath(); x.arc(0, 0, r * 0.82, 0, TAU); x.stroke();
  x.rotate(dir);
  x.fillStyle = C.ink;
  for (const k of [-1, 1]) { x.beginPath(); x.moveTo(k * r * 0.62, 0); x.lineTo(k * r * 0.2, -r * 0.34); x.lineTo(k * r * 0.2, r * 0.34); x.closePath(); x.fill(); }
  x.restore();
}

// ---------- dishes, drawn in a box of about 60 × 60 around the origin ----------
const DISH_ART = {
  banhmi(x) {
    x.rotate(-0.35);
    cut(x, path("M-30,2 C-30,-14 -12,-17 0,-17 C14,-17 30,-13 30,2 C30,14 14,16 0,16 C-14,16 -30,14 -30,2Z"), "#e39a45", 3);
    for (const a of [-15, 0, 15]) { x.fillStyle = "#ffe2a8"; oval(x, a, -3, 4, 9.5, 0.5); }
  },
  com(x) {
    cut(x, path("M-23,-4 C-22,-22 -8,-24 0,-24 C10,-24 23,-20 23,-4Z"), "#fffdf5", 1);
    for (let i = 0; i < 13; i++) { x.fillStyle = "#e6dcc3"; oval(x, -17 + rnd(i, 7) * 34, -19 + rnd(i, 8) * 13, 2.6, 1.3, rnd(i, 9) * 3); }
    cut(x, path("M-27,-5 L27,-5 C26,13 14,22 0,22 C-14,22 -26,13 -27,-5Z"), "#4aa5b5", 3);
    x.fillStyle = "#e9fbff"; for (const a of [-14, 0, 14]) oval(x, a, 7, 3, 3);
  },
  trung(x) {
    cut(x, path("M-27,4 C-30,-12 -16,-14 -10,-20 C0,-28 12,-18 20,-14 C32,-8 28,8 20,14 C10,24 -2,16 -12,18 C-22,20 -26,14 -27,4Z"), "#fffaf0", 3);
    x.fillStyle = "rgba(200,120,0,.3)"; oval(x, 1, 1, 11, 10); x.fillStyle = "#ffb629"; oval(x, 0, -1, 11, 10); x.fillStyle = "rgba(255,255,255,.6)"; oval(x, -4, -5, 3, 2);
  },
  ca(x) {
    cut(x, path("M-28,0 C-16,-17 8,-17 18,-2 L31,-13 C28,-4 28,4 31,13 L18,3 C8,17 -16,16 -28,0Z"), "#d98a4f", 3);
    x.fillStyle = "#fff"; oval(x, -17, -3, 3.4, 3.4); x.fillStyle = C.ink; oval(x, -17, -3, 1.6, 1.6);
    for (const a of [-6, 2, 10]) line(x, "#b0632d", 1.8, a, -8, a + 4, 0, a, 8);
  },
  lac(x) {
    x.rotate(-0.5);
    cut(x, path("M-27,0 C-27,-13 -8,-14 -1,-7 C6,-14 27,-13 27,0 C27,13 6,14 -1,7 C-8,14 -27,13 -27,0Z"), "#dcae6d", 3);
    for (const [a, b] of [[-18, -4], [-12, 4], [-5, -3], [8, 3], [14, -4], [20, 3]]) { x.fillStyle = "#b98544"; oval(x, a, b, 2.4, 1.4, 0.5); }
  },
  rau(x) {
    for (const [a, r] of [[-15, -0.5], [0, 0], [15, 0.5]]) {
      line(x, "#6fbf5f", 4, a * 0.35, 24, a * 0.8, -2);
      x.save(); x.translate(a, -9); x.rotate(r); cut(x, path("M0,-17 C11,-10 12,4 0,13 C-12,4 -11,-10 0,-17Z"), "#3f9d53", 2); line(x, "#a5dc98", 1.4, 0, -10, 0, 9); x.restore();
    }
    x.fillStyle = "#d84a5b"; x.beginPath(); x.roundRect(-10, 11, 20, 5.5, 2.5); x.fill();
  },
  dua(x) {
    cut(x, path("M-28,-10 C-22,24 22,24 28,-10Z"), "#3d9a55", 3);
    x.fillStyle = "#eaf7d8"; x.fill(path("M-25,-10 C-19,19 19,19 25,-10Z"));
    x.fillStyle = "#f2566b"; x.fill(path("M-22,-10 C-17,15 17,15 22,-10Z"));
    for (const [a, b] of [[-11, -4], [0, 0], [11, -4], [-5, 5], [6, 6]]) { x.fillStyle = C.ink; oval(x, a, b, 1.5, 2.5); }
  },
  sua(x) {
    cut(x, path("M-17,-23 L17,-23 L13,22 C8,25 -8,25 -13,22Z"), "rgba(214,238,246,.96)", 3);
    x.fillStyle = "#fffef9"; x.fill(path("M-15.4,-13 C-6,-9 6,-17 15.4,-13 L12.2,20 C7,23 -7,23 -12.2,20Z"));
    x.fillStyle = "rgba(125,170,195,.35)"; x.fill(path("M9,-20 L13,-20 L10,18 L7,18Z"));
  },
};
function dish(x, id, cx, cy, size, rot = 0) { x.save(); x.translate(cx, cy); x.scale(size / 62, size / 62); x.rotate(rot); DISH_ART[id](x); x.restore(); }
function glass(x, cx, cy, size, level = 0.7) {
  x.save(); x.translate(cx, cy); x.scale(size / 62, size / 62);
  cut(x, path("M-18,-26 L18,-26 L14,24 C8,27 -8,27 -14,24Z"), "rgba(226,244,250,.92)", 3);
  const y = 22 - 44 * level;
  x.fillStyle = "#74c8f5"; x.fill(path(`M${-14 - 3 * level},${y} C-6,${y + 4} 6,${y - 4} ${14 + 3 * level},${y} L13,22 C8,25 -8,25 -13,22Z`));
  x.fillStyle = "rgba(255,255,255,.6)"; x.fill(path("M-13,-22 L-9,-22 L-8,18 L-11,18Z"));
  x.restore();
}

// ---------- the child, and the tract inside, in a box 200 wide and 330 high ----------
const T = {
  oes: path("M100,28 C100,60 102,80 102,114"),
  stomach: path("M95,106 C98,120 98,130 91,141 C86,149 78,151 69,153 L69,171 C92,175 128,179 146,151 C160,128 155,97 134,93 C122,91 112,98 109,107 Z"),
  duo: path("M72,162 C58,161 53,170 53,184 C53,200 62,205 78,205 C90,205 95,206 97,216"),
  pancreas: path("M62,187 C64,176 80,175 96,179 C112,183 128,174 146,171 C153,171 155,179 148,183 C130,193 104,198 88,197 C74,199 63,197 62,187Z"),
  liver: path("M35,120 C35,101 60,92 86,96 C104,98 116,99 124,103 C110,111 96,120 88,132 C78,149 58,158 44,152 C35,146 35,131 35,120Z"),
  gall: path("M66,140 C74,139 79,147 77,156 C75,163 66,163 64,155 C62,148 61,142 66,140Z"),
  duct: path("M71,160 C70,170 64,178 58,185"),
  colon: path("M46,288 L46,228 C46,217 51,213 62,213 L142,213 C154,213 159,218 159,229 L159,274 C159,293 142,294 126,295 C110,296 102,299 102,312 L102,328"),
  small: path("M97,214 C98,226 88,230 78,230 L70,230 C61,230 61,243 70,243 L132,243 C142,243 142,256 132,256 L72,256 C62,256 62,269 72,269 L132,269 C142,269 142,282 130,282 L66,282 C58,282 54,284 48,286"),
  loop: path("M104,230 L132,230 C142,230 142,243 132,243"),
};
/** hide: "stomach" (taken out); dim: organ keys drawn pale because they are off work. */
function drawTract(x, { hide = "", dim = [], lift = 2.4, head = true } = {}) {
  const pale = (key, color) => (dim.includes(key) ? "#b9a4a9" : color);
  if (head) {
    const throat = path("M76,9 C86,5 104,5 110,14 C113,22 108,32 106,40 L95,40 C96,32 92,26 82,24 C74,22 70,12 76,9Z");
    x.strokeStyle = "#f3887f"; x.lineWidth = 5; x.lineJoin = "round"; x.stroke(throat);
    x.fillStyle = C.plum; x.fill(throat);
    x.fillStyle = "#fff"; x.fill(path("M78,8 L92,8 L92,12 L78,12Z")); x.fill(path("M78,20 L90,20 L90,16.5 L78,16.5Z"));
    x.fillStyle = "#ef9f55"; for (const [a, b] of [[112, 20], [116, 25], [111, 27], [84, 30], [89, 32]]) oval(x, a, b, 3.4, 2.8);
  }
  tube(x, T.oes, "#f3887f", 11, lift);
  cut(x, T.pancreas, pale("pancreas", "#f0c069"), lift);
  tube(x, T.duo, "#f5906f", 13, lift);
  if (hide === "stomach") { x.save(); x.setLineDash([5, 4]); x.strokeStyle = "rgba(255,245,225,.5)"; x.lineWidth = 1.6; x.stroke(T.stomach); x.restore(); }
  if (hide === "stomach") tube(x, path("M102,112 C102,140 92,160 72,162"), "#f3887f", 9, lift);
  else { cut(x, T.stomach, "#ea6b78", lift); line(x, "rgba(255,255,255,.28)", 2, 118, 104, 134, 122, 126, 154); line(x, "rgba(120,20,50,.25)", 2, 106, 118, 112, 140, 98, 158); }
  cut(x, T.liver, "#9b3a38", lift);
  line(x, "rgba(255,255,255,.18)", 2.4, 46, 116, 60, 102, 86, 102);
  x.strokeStyle = pale("bile", "#7fae45"); x.lineWidth = 3.4; x.lineCap = "round"; x.stroke(T.duct);
  cut(x, T.gall, pale("bile", "#86b548"), lift * 0.7);
  tube(x, T.colon, "#c9546e", 16, lift);
  for (let i = 0; i < 7; i++) { line(x, "rgba(90,15,50,.22)", 1.8, 40, 236 + i * 8, 46, 238 + i * 8, 52, 236 + i * 8); line(x, "rgba(90,15,50,.22)", 1.8, 153, 232 + i * 7, 159, 234 + i * 7, 165, 232 + i * 7); line(x, "rgba(90,15,50,.22)", 1.8, 62 + i * 13, 207, 64 + i * 13, 213, 62 + i * 13, 219); }
  tube(x, T.small, "#ff9f86", 11, lift * 0.6);
  tube(x, T.loop, "#ff9f86", 11, 0);
}

/** The see-through child of the map, in a box 216 × 600. */
function drawChild(x) {
  // legs, arms, then the shirt with its window
  for (const k of [-1, 1]) {
    cut(x, boxPath(108 + k * 30 - 15, 452, 30, 96, 13), C.skin, 4);
    cut(x, path(`M${108 + k * 30 - 17},538 h34 c${k > 0 ? 12 : 2},3 ${k > 0 ? 14 : 2},22 0,24 h-34 c${k > 0 ? -2 : -14},-2 ${k > 0 ? -2 : -12},-21 0,-24Z`), C.wine, 4);
    x.save(); x.translate(108 + k * 74, 226); x.rotate(-k * 0.2);
    cut(x, boxPath(-13, 20, 26, 130, 13), C.skin, 4); cut(x, boxPath(-19, -14, 38, 62, 17), C.teal, 4);
    x.restore();
  }
  cut(x, boxPath(92, 158, 32, 40, 8), C.skinD, 2, false);
  cut(x, path("M48,206 C60,190 86,186 108,186 C130,186 156,190 168,206 C176,250 176,360 170,424 L46,424 C40,360 40,250 48,206Z"), C.teal, 5);
  cut(x, path("M46,410 L170,410 L172,470 C160,480 120,478 112,470 L108,452 L104,470 C96,478 56,480 44,470Z"), C.mustardD, 4);
  // the window: skin, flesh, dark inside
  for (const [d, color] of [[9, C.skin], [4, C.coral], [0, C.plum]]) cut(x, boxPath(56 - d, 200 - d, 104 + 2 * d, 210 + 2 * d, 26 + d), color, 0, d > 0);
  // head
  for (const k of [-1, 1]) cut(x, ovalPath(108 + k * 62, 112, 11, 14), C.skinD, 3);
  cut(x, ovalPath(108, 104, 64, 62), C.skin, 5);
  cut(x, path("M42,100 C38,40 78,26 108,26 C138,26 178,40 174,100 C164,76 150,66 134,70 C126,58 92,56 82,72 C66,66 52,78 42,100Z"), C.hair, 3);
  x.fillStyle = "rgba(240,90,100,.3)"; oval(x, 68, 124, 10, 7); oval(x, 148, 124, 10, 7);
  x.fillStyle = C.ink; oval(x, 82, 100, 5, 6.5); oval(x, 134, 100, 5, 6.5);
  x.fillStyle = "#fff"; oval(x, 84, 98, 1.8, 2); oval(x, 136, 98, 1.8, 2);
}
/** Where the pins sit on the child, and where their names go. */
const MAP_Q = 0.84;
const mapAt = (a, b) => [108 + (a - 100) * MAP_Q, 126 + b * MAP_Q];
const PINS = [mapAt(80, 14), mapAt(101, 72), mapAt(136, 134), mapAt(66, 188), mapAt(102, 256), [108, 494]];

// ---------- scene 1: the mouth ----------
const jawShift = s => -128 * (s._jaw ?? 0);
const chinY = s => 520 + jawShift(s);
const mouthPath = yb => { const m = 262 + (yb - 262) * 0.75; return path(`M118,262 C190,206 450,206 522,262 C540,${m} 440,${yb} 320,${yb} C200,${yb} 100,${m} 118,262Z`); };
const LENS = { x: 545, y: 446, r: 92 };

function sceneMouth(ctx, s, g, L) {
  const { ws, k } = g;
  const place = x => { x.translate(g.ox - ws.x, g.oy - ws.y); x.scale(k, k); };
  stamp(ctx, sheet("mouth-back", ws.w, ws.h, x => {
    x.fillStyle = C.tealL; x.fillRect(0, 0, ws.w, ws.h);
    place(x);
    for (let i = 0; i < 9; i++) { x.save(); x.translate(320, 300); x.rotate((i / 9) * TAU + 0.2); cut(x, path("M0,-60 L90,-760 L-90,-760Z"), i % 2 ? "#3aa8a4" : "#38a19e", 5, false); x.restore(); }
    for (const c of [-1, 1]) cut(x, ovalPath(320 + c * 268, 290, 36, 44), C.skinD, 6);
    cut(x, path("M36,300 C10,60 160,-60 320,-60 C480,-60 630,60 604,300Z"), C.hair, 8, false);
    x.setTransform(1, 0, 0, 1, 0, 0); grain(x, 9999, 9999);
  }), ws.x, ws.y, ws.w, ws.h);

  ctx.save(); ctx.translate(g.ox, g.oy); ctx.scale(k, k);
  const dy = jawShift(s), yb = 478 + dy;
  cut(ctx, path(`M96,${300 + dy * 0.4} C92,${430 + dy} 190,${570 + dy} 320,${570 + dy} C450,${570 + dy} 548,${430 + dy} 544,${300 + dy * 0.4}Z`), C.skin, 8, false);
  ctx.fillStyle = "rgba(200,110,70,.25)"; oval(ctx, 320, 556 + dy, 60, 7);
  ctx.restore();

  stamp(ctx, sheet("mouth-front", ws.w, ws.h, x => {
    place(x);
    cut(x, path("M64,290 C52,96 180,-10 320,-10 C460,-10 588,96 576,290 C574,330 560,352 548,368 L92,368 C80,352 66,330 64,290Z"), C.skin, 0, false);
    cut(x, path("M50,206 C54,20 190,-60 320,-60 C450,-60 586,20 590,206 C560,96 500,66 440,84 C404,34 240,34 206,86 C140,62 82,100 50,206Z"), C.hair, 6, false);
    x.fillStyle = "rgba(240,90,100,.26)"; oval(x, 126, 214, 40, 25); oval(x, 514, 214, 40, 25);
    line(x, C.skinD, 7, 304, 188, 320, 202, 336, 188);
    x.setTransform(1, 0, 0, 1, 0, 0); grain(x, 9999, 9999);
  }), ws.x, ws.y, ws.w, ws.h);

  ctx.save(); ctx.translate(g.ox, g.oy); ctx.scale(k, k);
  const clock = s._clock, sweet = tasted(s) && isSweet(s), bland = tasted(s) && !sweet;
  // eyes answer to the taste
  const blink = Math.sin(clock * 0.9) > 0.985;
  for (const c of [-1, 1]) {
    const ex = 320 + c * 104;
    ctx.fillStyle = ctx.strokeStyle = C.ink; ctx.lineCap = "round"; ctx.lineWidth = 9;
    if (sweet || blink) { ctx.beginPath(); ctx.arc(ex, sweet ? 152 : 134, 20, sweet ? Math.PI * 1.1 : 0.2, sweet ? Math.PI * 1.9 : Math.PI - 0.2); ctx.stroke(); }
    else { oval(ctx, ex, 142, 17, 21); ctx.fillStyle = "#fff"; oval(ctx, ex + 6, 134, 6, 7); }
    line(ctx, C.hair, 8, ex - 24, bland ? 100 : 108, ex, bland ? 106 : 98, ex + 24, bland ? (c < 0 ? 112 : 96) : 108);
  }
  // the open mouth
  const m = mouthPath(yb);
  ctx.save(); ctx.lineJoin = "round"; ctx.strokeStyle = "rgba(45,5,32,.25)"; ctx.lineWidth = 34; ctx.translate(0, 5); ctx.stroke(m); ctx.restore();
  ctx.strokeStyle = C.rose; ctx.lineWidth = 32; ctx.lineJoin = "round"; ctx.stroke(m);
  ctx.strokeStyle = "#f08a90"; ctx.lineWidth = 9; ctx.stroke(m);
  ctx.save(); ctx.clip(m);
  ctx.fillStyle = C.wine; ctx.fillRect(80, 180, 480, 360);
  ctx.fillStyle = C.plum; oval(ctx, 320, 372 + dy * 0.5, 172, 150);
  ctx.fillStyle = C.plumD; oval(ctx, 320, 352 + dy * 0.5, 112, 104);
  cut(ctx, ovalPath(320, yb + 4, 158, 66), "#f07b86", 0); // tongue
  line(ctx, "rgba(150,30,60,.35)", 5, 320, yb - 50, 320, yb - 6);
  for (let i = -4; i <= 4; i++) { // teeth: upper row fixed, lower row on the jaw
    const h = 50 - Math.abs(i) * 3;
    cut(ctx, boxPath(320 + i * 45 - 21, 205 + i * i * 2.6, 42, h + 6, [4, 4, 13, 13]), "#fffdf6", 4);
  }
  drawBite(ctx, s, yb);
  for (let i = -4; i <= 4; i++) { const h = 40 - Math.abs(i) * 2; cut(ctx, boxPath(320 + i * 43 - 20, yb - 34 - i * i * 5.4, 40, h + 40, [12, 12, 4, 4]), "#fffdf6", -2); }
  ctx.restore();
  // glands and glass
  if (g.small || s.liquid !== "saliva") for (const [a, b, r] of [[-22, -8, 17], [0, -20, 19], [22, -8, 17], [-12, 12, 18], [12, 13, 18]]) cut(ctx, ovalPath(74 + a, 312 + b, r, r * 0.9), "#f29a6a", 4);
  else for (const [a, b, r] of [[-22, -8, 17], [0, -20, 19], [22, -8, 17], [-12, 12, 18], [12, 13, 18]]) cut(ctx, ovalPath(74 + a, 312 + b, r, r * 0.9), "#f7b48f", 4);
  glass(ctx, 74, 462, 96, s.liquid === "water" ? 0.45 : 0.72);
  if (s.liquid === "none") {
    if (s._drag?.id !== "saliva") drop(ctx, 74, 318, 22, "#fbe7c4", "scissors");
    if (s._drag?.id !== "water") drop(ctx, 74, 474, 21, "#4fb4ec", "");
  }
  // magnifier
  ctx.fillStyle = "rgba(45,5,32,.3)"; oval(ctx, LENS.x, LENS.y + 7, LENS.r + 9, LENS.r + 9);
  line(ctx, C.mustardD, 22, LENS.x + 58, LENS.y + 74, LENS.x + 92, LENS.y + 118);
  ctx.fillStyle = C.mustard; oval(ctx, LENS.x, LENS.y, LENS.r + 9, LENS.r + 9);
  ctx.fillStyle = C.plum; oval(ctx, LENS.x, LENS.y, LENS.r, LENS.r);
  const cutNow = biteNow(s).M / 2, letters = 9.6 * k > 7;
  for (let i = 0; i < 6; i++) {
    const cx = LENS.x + (i % 2 ? 40 : -40), cy = LENS.y - 40 + Math.floor(i / 2) * 36, sway = Math.sin(clock * 1.3 + i) * 2, rot = Math.sin(clock * 0.8 + i * 2) * 0.1;
    const order = [2, 5, 0, 3, 1, 4].indexOf(i);
    if (order < cutNow) { piece(ctx, "M", cx - 21, cy + sway - 5, 9.2, rot - 0.25, letters); piece(ctx, "M", cx + 21, cy + sway + 5, 9.2, rot + 0.2, letters); }
    else piece(ctx, "T", cx, cy + sway, 9.2, rot, letters);
    if (s.liquid === "saliva" && !tasted(s) && order === cutNow) scissors(ctx, cx, cy - 13, 9, C.tealL, 0.3 + 0.25 * Math.sin(clock * 9), Math.PI / 2);
  }
  if (s.liquid === "water") for (let i = 0; i < 5; i++) piece(ctx, "N", LENS.x - 60 + i * 30, LENS.y + 66 - (i % 2) * 8 - Math.abs(i - 2) * 6, 6);
  ctx.fillStyle = "rgba(255,255,255,.14)"; oval(ctx, LENS.x - 32, LENS.y - 58, 34, 14, -0.5);
  if (!tasted(s)) knob(ctx, 320, chinY(s), 30, Math.PI / 2, s._hover === "chin" || s._drag?.id === "chin", clock);
  ctx.restore();

  const c = biteNow(s);
  L.push([c.M ? `${c.T} tinh bột, ${c.M} maltose` : `${c.T} chuỗi tinh bột`, LENS.x, LENS.y + LENS.r - (g.small ? 4 : -6), {}]);
  L.push([g.small ? "Nước bọt" : "Tuyến nước bọt", 74, 366, {}], ["Nước lọc", 74, 528, {}]);
  if (tasted(s)) L.push([sweet ? "Vị: hơi ngọt!" : "Vị: nhạt", 545, 322, { paper: sweet ? "#ffd35c" : C.cream, size: g.small ? 11 : 16 }]);
}
function drawBite(ctx, s, yb) {
  const n = crumbs(s), jaw = s._jaw ?? 0;
  const wet = s.liquid === "saliva" ? "#f6cf8c" : s.liquid === "water" ? "#f3d9ab" : "#ffe7b8";
  const base = yb - 48;
  ctx.save(); ctx.translate(320, base); ctx.scale(1 + jaw * 0.14, 1 - jaw * 0.62);
  if (n === 1) {
    cut(ctx, path("M-78,-4 C-92,-38 -66,-74 -34,-66 C-14,-86 20,-84 36,-66 C68,-74 92,-36 78,-4 C76,8 -76,8 -78,-4Z"), "#c8742c", 6);
    ctx.fillStyle = wet; ctx.fill(path("M-66,-8 C-78,-34 -58,-62 -32,-56 C-12,-72 18,-70 34,-56 C58,-62 78,-32 66,-8Z"));
    for (let i = 0; i < 14; i++) { ctx.fillStyle = "rgba(200,140,60,.35)"; oval(ctx, -52 + rnd(i, 1) * 104, -50 + rnd(i, 2) * 38, 3 + rnd(i, 3) * 4, 2 + rnd(i, 4) * 2, rnd(i, 5) * 3); }
  } else {
    const r = 62 / Math.sqrt(n);
    for (let i = 0; i < n; i++) {
      const a = i * 2.39996, q = Math.sqrt((i + 0.5) / n);
      const cx = Math.cos(a) * q * 92, cy = -26 - Math.sin(a) * q * 30 - (1 - q) * 12;
      const p = new Path2D(), v = 6 + (i % 3);
      for (let j = 0; j < v; j++) { const t = (j / v) * TAU + i, z = r * (0.8 + 0.35 * rnd(i, j)); p.lineTo(cx + Math.cos(t) * z, cy + Math.sin(t) * z * 0.82); }
      p.closePath();
      cut(ctx, p, i % 4 ? wet : "#d98a3d", Math.max(1.5, r * 0.1));
    }
  }
  if (s.liquid !== "none") for (let i = 0; i < 7; i++) { ctx.fillStyle = s.liquid === "water" ? "rgba(110,195,245,.75)" : "rgba(255,246,220,.85)"; oval(ctx, -80 + i * 27, -6 - rnd(i, 6) * 50, 6, 4); }
  ctx.restore();
}

// ---------- scene 2: the oesophagus, on a wheel that can be turned over ----------
const HUB = { x: 320, y: 280, r: 268 };
const TRACK = [[176, 110], [258, 114], [318, 124], [356, 150], [372, 200], [380, 250], [380, 445]];
const LEN = TRACK.map((p, i) => (i ? Math.hypot(p[0] - TRACK[i - 1][0], p[1] - TRACK[i - 1][1]) : 0));
const RUN = LEN.reduce((a, b) => a + b, 0);
const T0 = LEN[1] / RUN; // the bite waits at the back of the mouth: t = 0
/** t = 0 at the back of the mouth, 1 in the stomach; small negative values reach back over the tongue. */
function trackAt(t) {
  let d = (T0 + t * (1 - T0)) * RUN;
  for (let i = 1; i < TRACK.length; i++) {
    if (d <= LEN[i] || i === TRACK.length - 1) {
      const q = clamp(d / LEN[i], 0, 1), [a, b] = [TRACK[i - 1], TRACK[i]];
      return { x: lerp(a[0], b[0], q), y: lerp(a[1], b[1], q), a: Math.atan2(b[1] - a[1], b[0] - a[0]) };
    }
    d -= LEN[i];
  }
}
function nearestT(p) {
  let best = [1e9, 0];
  for (let i = -20; i <= 100; i++) { const q = trackAt(i / 100), d = Math.hypot(q.x - p.x, q.y - p.y); if (d < best[0]) best = [d, i / 100]; }
  return { d: best[0], t: best[1] };
}
const turn = (s, p) => { const a = s._rot ?? 0, dx = p.x - HUB.x, dy = p.y - HUB.y; return { x: HUB.x + dx * Math.cos(a) - dy * Math.sin(a), y: HUB.y + dx * Math.sin(a) + dy * Math.cos(a) }; };
const unturn = (s, p) => { const a = -(s._rot ?? 0), dx = p.x - HUB.x, dy = p.y - HUB.y; return { x: HUB.x + dx * Math.cos(a) - dy * Math.sin(a), y: HUB.y + dx * Math.sin(a) + dy * Math.cos(a) }; };
const BEHIND = 0.05; // drawn a little further back, so that ring and bite do not cover each other
const ringSpot = s => { const r = s._ring ?? 0, q = trackAt(r > s.bolus ? r : r - BEHIND); return { ...q, kx: q.x + Math.cos(q.a - Math.PI / 2) * 64, ky: q.y + Math.sin(q.a - Math.PI / 2) * 64 }; };
const LID = { x: 288, y: 192 };
const FIGURE = { x: 580, y: 74 };

function sceneThroat(ctx, s, g, L) {
  const { ws, k } = g, clock = s._clock;
  stamp(ctx, sheet("throat-back", ws.w, ws.h, x => {
    x.fillStyle = C.mustard; x.fillRect(0, 0, ws.w, ws.h);
    x.translate(g.ox - ws.x, g.oy - ws.y); x.scale(k, k);
    for (let i = 5; i >= 1; i--) cut(x, ovalPath(HUB.x, HUB.y, HUB.r + i * 46, HUB.r + i * 46), i % 2 ? "#f6c35a" : C.mustard, 4, false);
    x.setTransform(1, 0, 0, 1, 0, 0); grain(x, 9999, 9999);
  }), ws.x, ws.y, ws.w, ws.h);
  ctx.save(); ctx.translate(g.ox, g.oy); ctx.scale(k, k);
  ctx.translate(HUB.x, HUB.y); ctx.rotate(s._rot ?? 0);
  const R = HUB.r + 6;
  const wheel = sheet("throat-wheel", R * 2 * k, R * 2 * k, (x, dpr) => {
    const w = R * 2 * k;
    x.save(); x.beginPath(); x.arc(w / 2, w / 2, HUB.r * k, 0, TAU); x.clip();
    const at = { x: (R - HUB.x) * k, y: (R - HUB.y) * k, k };
    const tubes = (q, d) => {
      q.beginPath(); q.moveTo(120, 112); q.lineTo(330, 120); q.lineTo(362, 170); q.lineWidth = 62 + 2 * d; q.stroke();
      q.beginPath(); q.moveTo(318, 176); q.quadraticCurveTo(262, 226, 258, 270); q.lineTo(256, 432); q.lineWidth = 42 + 2 * d; q.stroke();
      q.beginPath(); q.moveTo(366, 176); q.quadraticCurveTo(380, 220, 380, 260); q.lineTo(380, 440); q.lineWidth = 34 + 2 * d; q.stroke();
      q.beginPath(); q.ellipse(392, 480, 62 + d, 44 + d, 0.2, 0, TAU); q.fill();
    };
    cave(x, dpr, w, w, at, tubes, C.plum, [[C.wine, 0], [C.rose, 9], [C.coral, 20], [C.skin, 40]]);
    x.translate(at.x, at.y); x.scale(k, k);
    for (let i = 0; i < 8; i++) { line(x, "rgba(20,5,20,.35)", 9, 239, 270 + i * 22, 257, 281 + i * 22, 275, 270 + i * 22); line(x, "#a9dbe0", 7, 239, 268 + i * 22, 257, 279 + i * 22, 275, 268 + i * 22); } // rings of the windpipe
    x.fillStyle = "#fffdf6"; for (let i = 0; i < 3; i++) { x.beginPath(); x.roundRect(104 + i * 27, 78, 23, 24, [3, 3, 8, 8]); x.fill(); x.beginPath(); x.roundRect(104 + i * 27, 124, 23, 22, [8, 8, 3, 3]); x.fill(); }
    cut(x, path("M120,150 C140,122 240,118 292,152 L296,172 C240,160 170,166 120,166Z"), "#f07b86", 2);
    x.setTransform(1, 0, 0, 1, 0, 0); grain(x, 9999, 9999);
    x.restore();
    x.strokeStyle = "rgba(59,15,40,.35)"; x.lineWidth = 3 * k; x.beginPath(); x.arc(w / 2, w / 2, HUB.r * k, 0, TAU); x.stroke();
  });
  ctx.fillStyle = "rgba(45,5,32,.3)"; ctx.save(); ctx.rotate(-(s._rot ?? 0)); oval(ctx, 0, 8, HUB.r, HUB.r); ctx.restore();
  ctx.drawImage(wheel, -R, -R, R * 2, R * 2);
  ctx.translate(-HUB.x, -HUB.y);
  // the bite, the bulge it makes, and the ring behind it
  const b = s._bolus ?? s.bolus, q = trackAt(b);
  if (b < 1) {
    if (b > 0.1) { ctx.strokeStyle = C.rose; ctx.lineWidth = 7; ctx.fillStyle = C.plum; ctx.beginPath(); ctx.ellipse(q.x, q.y, 38, 29, q.a, 0, TAU); ctx.fill(); ctx.stroke(); }
    ctx.save(); ctx.translate(q.x, q.y); ctx.rotate(q.a);
    cut(ctx, path("M-24,0 C-26,-15 -8,-19 4,-18 C18,-18 27,-10 26,1 C25,14 12,19 -2,18 C-16,18 -24,12 -24,0Z"), "#ffe0a3", 3);
    for (let i = 0; i < 6; i++) { ctx.fillStyle = "#d58a3a"; oval(ctx, -14 + rnd(i, 1) * 30, -9 + rnd(i, 2) * 18, 3, 2.2); }
    ctx.restore();
  } else for (let i = 0; i < 9; i++) { ctx.fillStyle = i % 3 ? "#ffe0a3" : "#d58a3a"; oval(ctx, 360 + rnd(i, 1) * 62, (s.upside ? 452 : 476) + rnd(i, 2) * 30, 9, 7); }
  const closed = s.lid && b < 0.4; // it opens again once the bite is past
  s._lid = lerp(s._lid ?? 0, closed ? 1 : 0, 0.18);
  ctx.save(); ctx.translate(LID.x, LID.y); ctx.rotate(lerp(-1.0, 0.16, s._lid));
  const leaf = path("M-8,-8 C14,-17 50,-14 64,0 C50,11 14,13 -8,9 C-14,4 -14,-4 -8,-8Z");
  cut(ctx, leaf, C.mustard, 3); ctx.strokeStyle = s._hover === "lid" ? C.cream : C.ink; ctx.lineWidth = 3; ctx.stroke(leaf); ctx.restore();
  if (b < 1 && !(s.upside !== undefined && Math.abs((s._rot ?? 0) - (s.upside ? Math.PI : 0)) > 0.4)) {
    const r = ringSpot(s), hold = s._drag?.id === "ring" || s._squeeze > 0;
    ctx.save(); ctx.translate(r.x, r.y); ctx.rotate(r.a);
    const pinch = hold ? 13 : 5;
    for (const c of [-1, 1]) cut(ctx, path(`M-20,${c * 30} C-14,${c * (28 - pinch)} -8,${c * (19 - pinch)} 0,${c * (19 - pinch)} C8,${c * (19 - pinch)} 14,${c * (28 - pinch)} 20,${c * 30}Z`), "#ff6f7f", 0);
    line(ctx, "rgba(59,15,40,.5)", 5, 0, -30, 0, -56);
    ctx.restore();
    knob(ctx, r.kx, r.ky, 28, r.a, s._hover === "ring" || hold, clock);
  }
  if (s._cough > 0) for (let i = 0; i < 12; i++) { const t = 1 - s._cough; ctx.fillStyle = `rgba(255,236,190,${s._cough})`; oval(ctx, 270 - t * (90 + rnd(i, 1) * 160), 180 - t * 70 + (rnd(i, 2) - 0.5) * 120 * t, 6, 5); }
  ctx.restore();

  // the little figure that turns the child over
  ctx.save(); ctx.translate(g.ox, g.oy); ctx.scale(k, k);
  const hot = s._hover === "figure";
  ctx.fillStyle = "rgba(45,5,32,.28)"; oval(ctx, FIGURE.x, FIGURE.y + 6, 56, 56);
  ctx.fillStyle = hot ? "#fff" : C.cream; oval(ctx, FIGURE.x, FIGURE.y, 56, 56);
  ctx.save(); ctx.translate(FIGURE.x, FIGURE.y); ctx.rotate(s._rot ?? 0); ctx.scale(0.9, 0.9);
  line(ctx, C.skinD, 8, -9, 14, -11, 38); line(ctx, C.skinD, 8, 9, 14, 11, 38);
  line(ctx, C.skinD, 7, -10, -6, -24, -22); line(ctx, C.skinD, 7, 10, -6, 24, -22);
  cut(ctx, boxPath(-13, -12, 26, 32, 8), C.teal, 2); cut(ctx, ovalPath(0, -26, 16, 15), C.skin, 1); ctx.fillStyle = C.hair; ctx.fill(path("M-17,-25 C-18,-46 18,-46 17,-25 C10,-33 -10,-33 -17,-25Z"));
  ctx.restore();
  ctx.strokeStyle = C.wine; ctx.lineWidth = 5; ctx.lineCap = "round";
  for (const c of [0, Math.PI]) { ctx.beginPath(); ctx.arc(FIGURE.x, FIGURE.y, 47, c - 0.7, c + 0.5); ctx.stroke(); const a = c + 0.55; ctx.save(); ctx.translate(FIGURE.x + 47 * Math.cos(a), FIGURE.y + 47 * Math.sin(a)); ctx.rotate(a + Math.PI / 2); ctx.fillStyle = C.wine; ctx.beginPath(); ctx.moveTo(10, 0); ctx.lineTo(-5, -9); ctx.lineTo(-5, 9); ctx.fill(); ctx.restore(); }
  ctx.restore();
  L.push([s.upside ? "Đứng lại" : "Lộn ngược", FIGURE.x, FIGURE.y + 74, {}]);
  if (Math.abs((s._rot ?? 0) - (s.upside ? Math.PI : 0)) < 0.05) {
    const put = (text, x, y, up = [x, y], o = {}) => { const p = turn(s, { x: s.upside ? up[0] : x, y: s.upside ? up[1] : y }); L.push([text, p.x, p.y, o]); };
    put("Nắp thanh quản", 176, 212);
    put(g.small ? "Khí quản" : "Khí quản, tới phổi", 150, 372); put("Thực quản", g.small ? 546 : 524, 330); put("Dạ dày", 480, 516, [470, 500]); put(g.small ? "Miệng" : "Khoang miệng", g.small ? 128 : 112, 52, [112, 62]);
  }
}

// ---------- scene 3: the stomach ----------
const STOMACH = path("M292,-20 L292,70 C292,120 296,150 280,190 C262,232 214,254 150,262 L60,266 L60,336 L150,338 C196,342 214,372 262,408 C330,456 452,452 508,372 C560,294 566,170 520,108 C482,60 400,54 352,96 L352,-20Z");
const PRESS = { x: 562, y: 236 };
const VESSEL = { x: 520, y: 508 };
/** Fixed places for the 20 or so pieces, spread evenly over the lumen. */
const CHYME_LIST = KINDS.flatMap(kind => Array.from({ length: CHYME[kind] }, (_, i) => ({ kind, i })));
function chymeSpots(s) {
  const swirl = s._swirl ?? 0, sq = s._sq ?? 0, n = CHYME_LIST.length;
  const cutP = (stomachNow(s).K) / 2;
  const spots = [];
  CHYME_LIST.forEach((c, j) => {
    const slot = (j * 7) % n;
    const q = Math.sqrt((slot + 0.6) / n), a = slot * 2.39996 + swirl * (0.75 + 0.5 * rnd(j, 3)) + Math.sin(s._clock * 0.5 + j) * 0.05;
    let x = 404 + Math.cos(a) * q * 118 - sq * 34 * Math.sign(1), y = 268 + Math.sin(a) * q * 138;
    if (c.kind === "L") { const calm = 1 - clamp(s._stir ?? 0, 0, 1); x = lerp(x, 372 + c.i * 52, calm); y = lerp(y, 142 + (c.i % 2) * 20, calm); } // fat floats up when nobody stirs
    const rot = Math.sin(a * 2 + j) * 0.7;
    if (c.kind === "P" && c.i < cutP) spots.push({ id: `P${c.i}a`, kind: "K", x: x - 22, y: y - 9, rot }, { id: `P${c.i}b`, kind: "K", x: x + 22, y: y + 11, rot: rot + 0.8 });
    else spots.push({ id: `${c.kind}${c.i}`, kind: c.kind, x, y, rot });
  });
  return spots;
}
function sceneStomach(ctx, s, g, L) {
  const { ws, k } = g, clock = s._clock;
  stamp(ctx, sheet("stomach", ws.w, ws.h, (x, dpr) => {
    cave(x, dpr, ws.w, ws.h, { x: g.ox - ws.x, y: g.oy - ws.y, k }, holeOf(STOMACH), C.plum, [[C.wine, 0], [C.rose, 12], ["#f0808a", 25], [C.coral, 40], [C.skinD, 62]]);
    x.translate(g.ox - ws.x, g.oy - ws.y); x.scale(k, k);
    x.save(); x.clip(STOMACH); // folds of the lining
    for (let i = 0; i < 6; i++) line(x, "rgba(168,50,87,.55)", 9, 300 + i * 44, 84 + Math.abs(i - 3) * 6, 330 + i * 34, 250, 290 + i * 34, 420);
    x.restore();
    tube(x, path("M400,590 C430,520 520,500 660,470"), C.blood, 58, 6);
    line(x, "rgba(255,255,255,.4)", 5, 440, 548, 520, 502, 640, 474);
    for (const [a, b, r] of [[40, 128, 17], [62, 112, 19], [86, 126, 17], [52, 148, 16], [76, 150, 17], [40, 238, 17], [62, 222, 19], [86, 236, 17], [52, 258, 16], [76, 260, 17]]) cut(x, ovalPath(a + 22, b + 4, r + 5, r + 3), "#f29a6a", 4);
    x.setTransform(1, 0, 0, 1, 0, 0); grain(x, 9999, 9999);
  }), ws.x, ws.y, ws.w, ws.h);
  ctx.save(); ctx.translate(g.ox, g.oy); ctx.scale(k, k);
  ctx.save(); ctx.clip(STOMACH);
  if (s.acid) { ctx.fillStyle = "rgba(214,240,120,.13)"; ctx.fillRect(60, 120, 520, 330); }
  const letters = 9.5 * k > 7;
  for (const p of chymeSpots(s)) if (s._drag?.id !== `piece:${p.id}`) piece(ctx, p.kind, p.x, p.y, p.kind === "L" ? 8 : 10, p.rot, letters);
  if (s.acid) for (let i = 0; i < 9; i++) { const a = i * 0.7 + (s._swirl ?? 0) * 0.6; ctx.fillStyle = "rgba(220,245,140,.9)"; oval(ctx, 404 + Math.cos(a) * (60 + i * 9), 268 + Math.sin(a) * (70 + i * 9), 4.5, 4.5); }
  if (s.pepsin) for (let i = 0; i < 3; i++) { const a = i * 2.1 + clock * 0.3 + (s._swirl ?? 0); scissors(ctx, 404 + Math.cos(a) * 74, 270 + Math.sin(a) * 88, 13, C.tealL, s.acid ? 0.3 + 0.25 * Math.sin(clock * 7 + i) : 0.12, a); }
  // the wall pressed in by the hand
  const q = s._sq ?? 0;
  if (q > 0.02) for (const p of [
    `M640,60 L${lerp(560, 556, q)},110 C${lerp(566, 540, q)},170 ${lerp(566, 456, q)},190 ${lerp(566, 456, q)},236 C${lerp(566, 456, q)},290 ${lerp(560, 530, q)},310 ${lerp(546, 520, q)},370 L640,420Z`,
    `M250,520 L272,400 C${lerp(300, 330, q)},${lerp(425, 400, q)} ${lerp(330, 340, q)},${lerp(438, 352, q)} 380,${lerp(442, 352, q)} C${lerp(430, 420, q)},${lerp(442, 352, q)} 440,${lerp(430, 410, q)} 490,392 L560,520Z`,
  ]) cut(ctx, path(p), C.wine, 0);
  ctx.restore();
  if (!s.acid && s._drag?.id !== "acid") drop(ctx, 84, 134, 27, "#d9ef8e", "HCl");
  if (!s.pepsin && s._drag?.id !== "pepsin") drop(ctx, 84, 246, 27, "#c9f0ea", "scissors");
  knob(ctx, PRESS.x + 10 - q * 80, PRESS.y, 32, 0, s._hover === "press" || s._drag?.id === "press", clock);
  ctx.restore();
  L.push([s.acid ? "HCl ✓" : "HCl", 84, 184, {}], [s.pepsin ? "Pepsin ✓" : "Pepsin", 84, 296, {}], ["Tuyến vị", 84, 78, { paper: "#f7b48f" }]);
  L.push(["Mạch máu", 575, 535, { paper: "#ffd7d4" }], [g.small ? "tới ruột non" : "tới ruột non ←", 106, 366, {}]);
}

// ---------- scene 4: duodenum, liver, gallbladder, pancreas ----------
const TUBE = path("M-40,290 C60,262 90,300 160,286 C230,272 262,292 320,284 C390,274 430,298 500,284 C560,274 600,292 690,284 L690,520 C600,506 560,532 490,518 C420,506 380,530 320,520 C250,510 210,532 150,518 C90,506 50,530 -40,516Z");
const LIVER = path("M-30,40 C-30,-60 160,-60 270,-20 C330,0 352,30 330,66 C300,112 236,120 196,150 C140,190 40,214 -30,190Z");
const GALL = path("M250,92 C284,80 306,110 300,150 C294,186 256,190 246,160 C238,134 230,102 250,92Z");
const PANC = path("M392,150 C400,120 440,116 480,126 C540,142 580,108 660,100 L690,170 C620,190 560,210 490,210 C430,214 384,198 392,150Z");
const FATY = 372;
function fatCloud(level, k) { // same volume of fat, droplets half as wide at every level; the finest are only sampled
  const n = Math.min(8 ** level, [1, 8, 64, 420, 900][level]), r = 66 / 2 ** level;
  return sheet(`fat${level}`, 560 * k, 170 * k, x => {
    x.scale(k, k);
    for (let i = 0; i < n; i++) {
      const a = i * 2.39996, q = Math.sqrt((i + 0.5) / n); // spread evenly over a flat cloud
      const cx = level === 0 ? 280 : level === 1 ? 74 + (i % 4) * 137 + (i > 3 ? -18 : 18) : 280 + Math.cos(a) * q * 262 + (rnd(i, 11) - 0.5) * 16;
      const cy = level === 0 ? 85 : level === 1 ? (i < 4 ? 46 : 122) : 85 + Math.sin(a) * q * (80 - r) + (rnd(i, 12) - 0.5) * 6;
      if (r > 5) { x.fillStyle = "rgba(45,5,32,.28)"; oval(x, cx, cy + r * 0.1 + 1, r, r); }
      x.fillStyle = r > 5 ? "#ffb93f" : rnd(i, 13) > 0.5 ? "#ffc861" : "#ffe0a0"; oval(x, cx, cy, r, r * 0.96);
      if (r > 5) { x.fillStyle = "rgba(255,255,255,.42)"; oval(x, cx - r * 0.35, cy - r * 0.4, r * 0.28, r * 0.17, -0.5); }
    }
  });
}
function sceneBile(ctx, s, g, L) {
  const { ws, k } = g, clock = s._clock, kind = tubeKind(s), cutN = fatCut(s);
  stamp(ctx, sheet("bile", ws.w, ws.h, (x, dpr) => {
    cave(x, dpr, ws.w, ws.h, { x: g.ox - ws.x, y: g.oy - ws.y, k }, holeOf(TUBE), C.plum, [[C.wine, 0], [C.rose, 10], [C.coral, 22], ["#7fb7a8", 42]]);
    x.translate(g.ox - ws.x, g.oy - ws.y); x.scale(k, k);
    // ducts lead down only, and join just above the intestine
    for (const [p, c] of [["M276,176 C288,214 336,206 346,236 L348,268", "#8fbb4a"], ["M400,176 C372,186 352,204 348,236 L348,268", "#f0c069"]]) tube(x, path(p), c, 15, 4);
    cut(x, LIVER, "#9b3a38", 9); line(x, "rgba(255,255,255,.16)", 9, 20, 30, 120, -10, 230, 10); line(x, "rgba(60,5,20,.25)", 6, 150, 130, 176, 60, 160, 0);
    cut(x, GALL, "#86b548", 6);
    cut(x, PANC, "#f0c069", 8);
    for (let i = 0; i < 16; i++) { x.fillStyle = "rgba(190,120,20,.28)"; oval(x, 420 + rnd(i, 1) * 210, 138 + rnd(i, 2) * 52, 12, 8, rnd(i, 3)); }
    x.setTransform(1, 0, 0, 1, 0, 0); grain(x, 9999, 9999);
  }), ws.x, ws.y, ws.w, ws.h);
  ctx.save(); ctx.translate(g.ox, g.oy); ctx.scale(k, k);
  ctx.save(); ctx.clip(TUBE);
  if (s.bile) { ctx.fillStyle = "rgba(170,205,90,.16)"; ctx.fillRect(-60, 260, 780, 280); }
  const sway = Math.sin(clock * 1.2) * 4, sq = s._sq ?? 0;
  const level = s.bile ? s.squeezes : s._split > 0 ? 1 : 0; // without bile the drops run together again
  if (level || s._drag?.id !== "fat" || !s._drag.moved) {
    ctx.save(); ctx.translate(320 + sway, FATY); ctx.scale(1 + sq * 0.1, 1 - sq * 0.22);
    ctx.drawImage(fatCloud(level, k), -280, -85, 560, 170);
    ctx.restore();
  }
  if (s.lipase) for (let i = 0; i < 6; i++) {
    const a = (i / 6) * TAU + clock * 0.25, far = level ? 0.85 : 0.28;
    scissors(ctx, 320 + sway + Math.cos(a) * 262 * far + (level ? 0 : Math.cos(a) * 14), FATY + Math.sin(a) * (level ? 62 : 82), 12, C.tealL, 0.3 + 0.25 * Math.sin(clock * 8 + i), a + Math.PI);
  }
  // the count: eight shares of fat, whole or cut
  for (let i = 0; i < FAT; i++) {
    const cx = 74 + i * 70, cy = 484;
    if (i < cutN) { piece(ctx, "Y", cx - 22, cy, 6.4, 0.2); for (const d of [-1, 0, 1]) piece(ctx, "F", cx + 6 + (d ? 0 : 5), cy + d * 13, 5.6, d * 0.12); }
    else piece(ctx, "L", cx, cy, 8.2, 0);
  }
  ctx.restore();
  if (s._drag?.id !== "bile" && !s.bile) drop(ctx, 272, 142, 26, "#b9d95b", "");
  if (s._drag?.id !== "lipase" && !s.lipase) drop(ctx, 452, 170, 26, "#ffe6a6", "scissors");
  if (!tubeDone(s)) knob(ctx, 596, 420 - sq * 44, 31, Math.PI / 2, s._hover === "press" || s._drag?.id === "press", clock);
  ctx.restore();
  L.push(["Gan", 110, 66, {}], ["Túi mật", 218, 212, {}], [g.small ? "Tuyến tụy" : "Tuyến tụy: dịch tụy có lipase", g.small ? 560 : 520, 78, {}], ["Tá tràng", 66, 262, {}]);
  if (guessOf(s, 4)) L.push([cutN ? `đã cắt ${cutN}/${FAT} phần mỡ` : `${FAT} phần mỡ còn nguyên`, 300, 534, {}]);
}

// ---------- scene 5: villi ----------
const BASE = 404, VILLI = [76, 198, 320, 442, 564];
const villusTop = fold => BASE - 8 - fold * 2.2;
const WAITING = [["G", 84], ["A", 202], ["F", 320], ["T", 438], ["X", 556]];
const PIPE = { blood: 456, lymph: 522 };
function villusPath(cx, top) {
  const h = BASE - top, a = 41, r = Math.min(a, h * 0.5 + 2), f = Math.min(16, h * 0.4);
  return path(`M${cx - a - 20},${BASE + 2} Q${cx - a},${BASE + 2} ${cx - a},${BASE - f} L${cx - a},${top + r} C${cx - a},${top + r * 0.3} ${cx - a * 0.5},${top} ${cx},${top} C${cx + a * 0.5},${top} ${cx + a},${top + r * 0.3} ${cx + a},${top + r} L${cx + a},${BASE - f} Q${cx + a},${BASE + 2} ${cx + a + 20},${BASE + 2}Z`);
}
function sceneVilli(ctx, s, g, L) {
  const { ws, k } = g, clock = s._clock, fold = s._fold ?? s.fold, top = villusTop(fold);
  stamp(ctx, sheet("villi", ws.w, ws.h, x => {
    x.fillStyle = C.plum; x.fillRect(0, 0, ws.w, ws.h);
    x.translate(g.ox - ws.x, g.oy - ws.y); x.scale(k, k);
    for (const [y, c] of [[250, "#5a1c43"], [150, "#662150"]]) { const p = path(`M-200,${y} C0,${y - 40} 120,${y + 40} 320,${y} C520,${y - 40} 640,${y + 40} 840,${y} L840,-200 L-200,-200Z`); x.fillStyle = c; x.fill(p); }
    cut(x, path("M-200,-60 L840,-60 L840,14 C760,30 700,4 620,18 C540,32 480,6 400,18 C320,30 260,6 180,18 C100,30 40,6 -40,18 L-200,14Z"), C.rose, 7);
    x.setTransform(1, 0, 0, 1, 0, 0); grain(x, 9999, 9999, 0.04);
  }), ws.x, ws.y, ws.w, ws.h);
  ctx.save(); ctx.translate(g.ox, g.oy); ctx.scale(k, k);
  const x0 = -g.ox / k + ws.x / k, x1 = x0 + ws.w / k;
  // wall, pipes
  ctx.fillStyle = C.coral; ctx.fillRect(x0, BASE, x1 - x0, H + 200);
  ctx.fillStyle = "#f7b08e"; ctx.fillRect(x0, 490, x1 - x0, H);
  for (const cx of VILLI) line(ctx, C.lymph, 10, cx, BASE + 4, cx, PIPE.lymph - 10);
  tube(ctx, path(`M${x0 - 40},${PIPE.lymph} L${x1 + 40},${PIPE.lymph}`), C.lymph, 48, 5);
  tube(ctx, path(`M${x0 - 40},${PIPE.blood} L${x1 + 40},${PIPE.blood}`), C.blood, 50, 5);
  for (const cx of VILLI) {
    const p = villusPath(cx, top), h = BASE - top;
    if (fold > 25) { ctx.save(); ctx.setLineDash([2.4, 4]); ctx.strokeStyle = "#ffd2c2"; ctx.lineWidth = 13; ctx.stroke(p); ctx.restore(); }
    cut(ctx, p, "#f4909a", 0);
    ctx.fillStyle = "#f4909a"; ctx.fillRect(cx - 61, BASE, 122, 6);
    if (h > 26) {
      const t = top + 18;
      ctx.lineCap = "round"; ctx.lineJoin = "round";
      ctx.strokeStyle = C.blood; ctx.lineWidth = 7; ctx.beginPath(); ctx.moveTo(cx - 24, BASE + 30); ctx.lineTo(cx - 24, t + Math.min(18, h * 0.3)); ctx.quadraticCurveTo(cx, t - 14, cx + 24, t + Math.min(18, h * 0.3)); ctx.lineTo(cx + 24, BASE + 30); ctx.stroke();
      ctx.lineWidth = 3.5; for (let y = t + 34; y < BASE - 6; y += 30) { ctx.beginPath(); ctx.moveTo(cx - 24, y); ctx.quadraticCurveTo(cx - 14, y + 8, cx - 9, y); ctx.moveTo(cx + 24, y); ctx.quadraticCurveTo(cx + 14, y + 8, cx + 9, y); ctx.stroke(); }
      if (h > 50) line(ctx, C.lymph, 11, cx, BASE + 20, cx, t + 26);
    } else line(ctx, C.blood, 7, cx - 24, BASE + 30, cx - 24, BASE + 4);
  }
  ctx.fillStyle = "rgba(255,255,255,.75)";
  for (let i = 0; i < 6; i++) { // flow marks: blood to the left, lymph to the right
    const u = ((clock * 0.12 + i / 6) % 1) * (x1 - x0);
    for (const [y, x, d] of [[PIPE.blood + 15, x1 - u, -1], [PIPE.lymph + 14, x0 + u, 1]]) { ctx.beginPath(); ctx.moveTo(x + d * 8, y); ctx.lineTo(x - d * 5, y - 6); ctx.lineTo(x - d * 5, y + 6); ctx.fill(); }
  }
  const letters = 13 * k > 7;
  if (!s._wave) for (const [kind, x] of WAITING) if (!s[`in${kind}`] && s._drag?.id !== `piece:${kind}`) piece(ctx, kind, x, 66 + Math.sin(clock * 1.5 + x) * 4, kind === "T" ? 11 : 14, 0, letters);
  if (s._wave) drawWave(ctx, s, top, letters);
  knob(ctx, 320, top - 2, 30, Math.PI / 2, s._hover === "tip" || s._drag?.id === "tip", clock);
  ctx.restore();
  L.push([g.small ? "Máu, về gan trước" : "← Mạch máu, về gan trước", 150, PIPE.blood, { paper: "#ffd7d4" }], [g.small ? "Bạch huyết" : "Mạch bạch huyết →", 520, PIPE.lymph, { paper: "#f0f5bd" }]);
  if (!s._wave) for (const [kind, x] of WAITING) { L.push([SHORT[kind], x, 112, { size: g.small ? 9.5 : 13, bare: g.small, paper: s[`in${kind}`] ? "#cfeedd" : C.cream }]); if (s[`in${kind}`]) L.push(["✓", x, 66, { paper: "#cfeedd", color: C.good, size: g.small ? 10 : 16 }]); }
  if (!g.small && fold > 60) L.push(["lông ruột", 442, 300, { size: 12 }]);
}
const WAVE_KINDS = ["G", "A", "F", "G", "V", "A", "G", "F"];
function drawWave(ctx, s, top, letters) {
  const t = s._wave.t, n = s._wave.absorbed;
  const order = i => (i * 7) % SENT; // which ones find the wall
  for (let i = 0; i < SENT; i++) {
    const kind = WAVE_KINDS[i % WAVE_KINDS.length], lucky = order(i) < n;
    const u = t * 1.35 - (i / SENT) * 0.42;
    const lane = 60 + rnd(i, 21) * Math.max(40, Math.min(120, top - 100));
    if (!lucky) { if (u > 0 && u < 1.05) piece(ctx, kind, lerp(-60, 720, u), lane + Math.sin(u * 9 + i) * 10, 10.5, Math.sin(i + t * 5) * 0.4, letters); continue; }
    const cx = VILLI[i % 5], meet = (cx + 60) / 780; // drifts in, touches its villus, sinks into the vessel
    if (u < 0) continue;
    if (u < meet) piece(ctx, kind, lerp(-60, 720, u), lerp(lane, top + 20, ease((u / meet - 0.4) / 0.6)), 10.5, i + t * 3, letters);
    else {
      const d = clamp((u - meet) / 0.3, 0, 1), end = kind === "F" ? PIPE.lymph : PIPE.blood;
      if (d < 1) piece(ctx, kind, cx + (kind === "F" ? 0 : i % 2 ? 24 : -24), lerp(top + 20, end, d), 9, 0, letters);
    }
  }
}

// ---------- scene 6: the whole tract and a meal of the learner's own ----------
const Q6 = 1.62;
const bodyAt = (a, b) => ({ x: 320 + (a - 100) * Q6, y: 14 + b * Q6 });
const PLATE = { x: 84, y: 98, r: 78 };
const SPOTS6 = [[-32, -24], [32, -24], [0, 36]]; // where up to three dishes lie on the tray
const CHIPS = [ // the workers that can be given a day off; each chip also names its organ
  { trouble: "gulp", x: 556, y: 58, to: [92, 14] },
  { trouble: "stomach", x: 556, y: 156, to: [150, 124] },
  { trouble: "pancreas", x: 556, y: 254, to: [146, 176] },
  { trouble: "bile", x: 84, y: 284, to: [68, 152] },
  { trouble: "lactase", x: 84, y: 372, to: [70, 256] },
];
const CHIP = { w: 152, h: 70 };
const BOXES = { gut: { x: 556, y: 452, name: "Trong ống", color: "#ffd9b0" }, out: { x: 556, y: 524, name: "Ra ngoài", color: "#e2cfae" }, blood: { x: 84, y: 452, name: "Vào máu", color: "#ffc6c4" }, lymph: { x: 84, y: 524, name: "Bạch huyết", color: "#eaf0ac" } };
const GO = { x: 84, y: 212, w: 152, h: 54 };
const STOP_TIME = [1.4, 3, 2.2, 3.4, 4, 4.4, 3.8, 2]; // s on screen for each stop
const STOP_ENDS = STOP_TIME.map((_, i) => STOP_TIME.slice(0, i + 1).reduce((a, b) => a + b, 0));
const HOURS = ["lúc bắt đầu", "khoảng 1 phút", "thêm khoảng 10 giây", "khoảng 4 giờ", "từ khoảng giờ thứ 4", "tới khoảng giờ thứ 8", "tới khoảng giờ thứ 23", "khoảng một ngày sau"];
const HOURS_NO_STOMACH = ["lúc bắt đầu", "khoảng 1 phút", "thêm khoảng 10 giây", "không có chỗ chứa", "tới ruột non rất sớm", "khoảng 4 giờ ở ruột non", "khoảng 15 giờ ở ruột già", "khoảng một ngày sau"];
const WAY = { // where the food goes at each stop, in the tract's own box
  an: [[60, 6], [90, 14]], mieng: [[90, 14], [96, 17]], "thuc-quan": [[96, 17], [101, 34], [102, 108]],
  "da-day": [[102, 108], [128, 122], [126, 148], [104, 160], [80, 162]],
  "ta-trang": [[80, 162], [56, 170], [55, 192], [78, 205], [97, 214], [78, 230], [68, 236]],
  "ruot-non": [[68, 236], [100, 243], [132, 250], [100, 256], [66, 262], [100, 269], [134, 276], [66, 282], [48, 286]],
  "ruot-gia": [[48, 286], [46, 228], [60, 213], [142, 213], [159, 229], [159, 274], [126, 295]],
  ra: [[126, 295], [104, 302], [102, 328]],
};
function along(points, u) {
  const len = points.map((p, i) => (i ? Math.hypot(p[0] - points[i - 1][0], p[1] - points[i - 1][1]) : 0));
  let d = clamp(u, 0, 1) * len.reduce((a, b) => a + b, 0);
  for (let i = 1; i < points.length; i++) { if (d <= len[i] || i === points.length - 1) return [lerp(points[i - 1][0], points[i][0], clamp(d / len[i], 0, 1)), lerp(points[i - 1][1], points[i][1], clamp(d / len[i], 0, 1))]; d -= len[i]; }
}
/** Everything the picture of a running meal needs, from the model's trip and the time on screen. */
function meal(s) {
  const ids = plateOf(s), t = trip(ids, s.trouble);
  if (s.phase === "end") return { t, contents: t.end.out, counts: { gut: 0, blood: beads(t.end.blood), lymph: beads(t.end.lymph), out: beads(t.end.out) }, stop: STOPS.length - 1, f: 1, flights: [] };
  if (s.phase !== "run") return { t, contents: t.steps[0].gut, counts: { gut: t.total, blood: 0, lymph: 0, out: 0 }, stop: -1, f: 0, flights: [] };
  const time = s._time ?? 0;
  const stop = Math.min(STOPS.length - 1, Math.max(0, STOP_ENDS.findIndex(e => time < e)));
  const f = clamp((time - (STOP_ENDS[stop] - STOP_TIME[stop])) / STOP_TIME[stop], 0, 1);
  const prev = t.steps[Math.max(0, stop - 1)], now = t.steps[stop];
  // pieces that cross over during this stop leave one after the other
  const flights = [];
  for (const door of ["blood", "lymph", "out"]) for (const kind of KINDS) for (let i = prev[door][kind]; i < now[door][kind]; i++) flights.push({ kind, door });
  flights.forEach((q, i) => { q.t = clamp((f - 0.12 - (0.6 * ((i * 7) % flights.length)) / flights.length) / 0.24, 0, 1); });
  const moved = stop >= 5;
  const contents = { ...(moved || f < 0.45 ? prev.gut : now.gut) };
  const counts = { gut: 0, blood: beads(prev.blood), lymph: beads(prev.lymph), out: beads(prev.out) };
  for (const q of flights) if (q.t >= 1) { counts[q.door] += PIECES[q.kind].beads; }
  if (moved) for (const q of flights) if (q.t > 0) contents[q.kind] -= 1;
  counts.gut = t.total - counts.blood - counts.lymph - counts.out;
  return { t, contents, counts, stop, f, flights };
}
function sceneMeal(ctx, s, g, L) {
  const { ws, k } = g, clock = s._clock, m = meal(s), off = s.trouble;
  stamp(ctx, sheet("meal-back", ws.w, ws.h, x => {
    x.fillStyle = "#f08d6b"; x.fillRect(0, 0, ws.w, ws.h);
    x.translate(g.ox - ws.x, g.oy - ws.y); x.scale(k, k);
    for (let i = 0; i < 8; i++) cut(x, ovalPath(320, 280, 640 - i * 60, 600 - i * 58), i % 2 ? "#f39774" : "#f59f7c", 3, false);
    // a torso cut out of the same paper as the child
    cut(x, path("M232,-60 L232,18 C196,52 158,54 158,96 L158,620 L482,620 L482,96 C482,54 444,52 408,18 L408,-60Z"), C.skin, 8);
    cut(x, path("M250,-60 L250,30 C222,66 178,72 178,112 L178,620 L462,620 L462,112 C462,72 418,66 390,30 L390,-60Z"), C.plum, 0, false);
    for (const b of Object.values(BOXES)) cut(x, boxPath(b.x - 78, b.y - 32, 156, 64, 14), b.color, 6);
    x.setTransform(1, 0, 0, 1, 0, 0); grain(x, 9999, 9999);
  }), ws.x, ws.y, ws.w, ws.h);
  const at = p => { const q = bodyAt(p[0], p[1]); return [q.x, q.y]; };
  const body = (q, dpr) => { q.translate(g.ox - ws.x, g.oy - ws.y); q.scale(k, k); q.translate(320 - 100 * Q6, 14); q.scale(Q6, Q6); drawTract(q, { hide: off === "stomach" ? "stomach" : "", dim: off === "none" ? [] : [off] }); };
  stamp(ctx, sheet(`tract-${off}`, ws.w, ws.h, body), ws.x, ws.y, ws.w, ws.h);
  ctx.save(); ctx.translate(g.ox, g.oy); ctx.scale(k, k);
  if (off === "bile") { const [x, y] = at([65, 172]); ctx.fillStyle = "#e9e2d2"; ctx.strokeStyle = C.ink; ctx.lineWidth = 2.5; ctx.beginPath(); ctx.arc(x, y, 9, 0, TAU); ctx.fill(); ctx.stroke(); }
  // chips
  for (const c of CHIPS) {
    const on = s.trouble === c.trouble, hot = s._hover === `chip:${c.trouble}`, edge = c.x > 320 ? c.x - CHIP.w / 2 : c.x + CHIP.w / 2, [tx, ty] = at(c.to);
    line(ctx, "rgba(59,15,40,.5)", 5, edge, c.y, tx, ty); line(ctx, on ? "#ff9a90" : "rgba(255,245,225,.6)", 2.4, edge, c.y, tx, ty); ctx.fillStyle = on ? "#e8394c" : C.cream; oval(ctx, tx, ty, 7, 7);
    cut(ctx, boxPath(c.x - CHIP.w / 2, c.y - CHIP.h / 2 - (hot && s.phase === "set" ? 2 : 0), CHIP.w, CHIP.h, 16), on ? "#ffd0c9" : hot ? "#fff" : C.cream, 5);
  }
  // tray, dishes, glass
  const run = s.phase === "run", eaten = s.phase === "end";
  cut(ctx, ovalPath(PLATE.x, PLATE.y, PLATE.r, PLATE.r * 0.98), "#c9824a", 7); ctx.strokeStyle = "rgba(255,240,210,.55)"; ctx.lineWidth = 4; ctx.beginPath(); ctx.arc(PLATE.x, PLATE.y, PLATE.r - 9, 0, TAU); ctx.stroke();
  const ids = plateOf(s);
  if (!run && !eaten) ids.forEach((id, i) => { if (s._drag?.id !== `on:${id}`) dish(ctx, id, PLATE.x + SPOTS6[i][0], PLATE.y + SPOTS6[i][1], s._hover === `on:${id}` ? 68 : 62); });
  if (!run && !eaten) glass(ctx, PLATE.x + 66, PLATE.y + 50, 44, 0.8);
  // the food on its way
  if (run) {
    const way = off === "stomach" && STOPS[m.stop] === "da-day" ? [[102, 108], [100, 142], [80, 162]] : WAY[STOPS[m.stop]], [x, y] = at(along(way, ease(m.f))), list = KINDS.flatMap(kind => Array.from({ length: Math.max(0, m.contents[kind]) }, () => kind));
    const wide = ["da-day"].includes(STOPS[m.stop]) && off !== "stomach" ? 1.5 : 1, R = (STOPS[m.stop] === "thuc-quan" ? 15 : 24) * wide;
    ctx.fillStyle = "rgba(59,15,40,.55)"; oval(ctx, x, y, R + 7, R + 7);
    list.forEach((kind, i) => { const q = Math.sqrt((i + 0.5) / list.length) * R, a = i * 2.39996 + clock * (0.4 + (STOPS[m.stop] === "da-day" ? 1.6 : 0)); piece(ctx, kind, x + Math.cos(a) * q, y + Math.sin(a) * q, 3.6 * (wide > 1 ? 1.25 : 1), a); });
    const cutting = m.stop === 1 && off !== "gulp" || m.stop === 3 && off !== "stomach" || m.stop === 4;
    if (cutting && m.f > 0.2 && m.f < 0.75) for (const a of [0.6, 2.7, 4.6]) scissors(ctx, x + Math.cos(a + clock) * (R + 16), y + Math.sin(a + clock) * (R + 16), 9, C.tealL, 0.3 + 0.3 * Math.sin(clock * 12), a + clock + Math.PI);
    m.flights.forEach((q, i) => {
      if (q.t <= 0 || q.t >= 1) return;
      const b = BOXES[q.door], e = ease(q.t), sx = x + (rnd(i, 4) - 0.5) * 50, sy = y + (rnd(i, 5) - 0.5) * 40;
      piece(ctx, q.kind, lerp(sx, b.x, e), lerp(sy, b.y, e) - Math.sin(Math.PI * e) * 50, 7, e * 3);
    });
  }
  ctx.restore();
  for (const c of CHIPS) {
    const on = s.trouble === c.trouble, T1 = TROUBLES[c.trouble], p = toPx(g, c.x, c.y), z = g.small ? 11 : 15.5, w = CHIP.w * k - 6;
    fit(ctx, T1.organ, p.x, p.y - z * 0.62, w, { size: z, weight: 800, align: "center", color: on ? "#a11226" : C.ink });
    fit(ctx, on ? `✗ ${T1.chip}` : "✓ làm việc", p.x, p.y + z * 0.66, w, { size: z * 0.84, weight: 700, align: "center", color: on ? "#a11226" : C.good });
  }
  for (const [key, b] of Object.entries(BOXES)) {
    const p = toPx(g, b.x, b.y), z = g.small ? 9.5 : 13;
    fit(ctx, b.name, p.x, p.y - z * 0.72, 150 * k - 6, { size: z, weight: 700, align: "center" });
    txt(ctx, `${m.counts[key]} hạt`, p.x, p.y + z * 0.72, { size: z * 1.25, weight: 800, align: "center" });
  }
  L.push([run ? (off === "stomach" ? HOURS_NO_STOMACH : HOURS)[m.stop] : eaten ? `Cộng lại vẫn ${m.t.total} hạt` : `Cả bữa: ${m.t.total} hạt`, 320, 536, { paper: C.mustard }]);
}

// ---------- the map on the left: the child, or a narrow strip on a phone ----------
function pinAt(g, i) {
  if (g.small) { const step = g.h / JOBS.length; return { x: g.mapW / 2, y: step * (i + 0.5) - 6, r: Math.min(17, step * 0.29) }; }
  const q = mapScale(g);
  return { x: q.x + PINS[i][0] * q.k, y: q.y + PINS[i][1] * q.k, r: 15 };
}
const mapScale = g => { const k = Math.min(g.mapW / 216, (g.h - 150) / 580); return { k, x: (g.mapW - 216 * k) / 2, y: Math.max(0, (g.h - 128 - 580 * k) * 0.45) }; };
function drawMap(ctx, s, g) {
  const { mapW, h, small } = g, active = s.job - 1;
  stamp(ctx, sheet("map", mapW + 14, h, (x, dpr) => {
    x.shadowColor = "rgba(45,5,32,.45)"; x.shadowBlur = 10 * dpr; x.shadowOffsetX = 2 * dpr;
    x.fillStyle = C.mustard; x.fillRect(0, 0, mapW, h); x.shadowColor = "transparent";
    x.save(); x.beginPath(); x.rect(0, 0, mapW, h); x.clip();
    if (small) line(x, "#c9546e", 13, mapW / 2, -10, mapW / 2, h + 10), line(x, "rgba(255,255,255,.35)", 3, mapW / 2, -10, mapW / 2, h + 10);
    else for (let i = 0; i < 7; i++) cut(x, path(`M${-20 + i * 40},${h + 20} C${-50 + i * 46},${h - 200 - rnd(i) * 140} ${10 + i * 40},${h - 380 - rnd(i, 2) * 160} ${20 + i * 34},${h - 420 - rnd(i, 2) * 200} C${40 + i * 40},${h - 300} ${50 + i * 40},${h - 160} ${24 + i * 40},${h + 20}Z`), i % 2 ? "#f7c761" : "#eeb03a", 3, false);
    x.restore(); grain(x, mapW, h);
  }), 0, 0, mapW + 14, h);
  if (!small) {
    const q = mapScale(g);
    const child = sheet("child", 216 * q.k, 600 * q.k, x => { x.scale(q.k, q.k); drawChild(x); x.translate(...mapAt(0, 0)); x.scale(MAP_Q, MAP_Q); drawTract(x, { lift: 1.6 }); });
    ctx.save(); ctx.translate(q.x + 108 * q.k, q.y + 306 * q.k); ctx.rotate(s.job === 2 ? s._rot ?? 0 : 0);
    ctx.drawImage(child, -108 * q.k, -306 * q.k, 216 * q.k, 600 * q.k); ctx.restore();
  }
  const flipped = !small && s.job === 2 && (s._rot ?? 0) > 0.02;
  JOBS.forEach((job, i) => {
    const p = pinAt(g, i), on = i === active, won = missionMet(s, i + 1), hot = s._hover === `job:${i + 1}`;
    if (flipped && !on) return;
    if (flipped) return;
    const next = i === active + 1 && missionMet(s, s.job) && !won;
    const r = p.r * (on ? 1.16 : hot ? 1.1 : next ? 1.12 + 0.12 * Math.sin(s._clock * 6) : 1);
    ctx.fillStyle = "rgba(45,5,32,.35)"; oval(ctx, p.x, p.y + 2.5, r, r);
    ctx.fillStyle = on ? "#fff" : won ? "#ffe27a" : C.cream; oval(ctx, p.x, p.y, r, r);
    ctx.strokeStyle = on ? "#e8394c" : C.wine; ctx.lineWidth = on ? 3.5 : 1.8; ctx.beginPath(); ctx.arc(p.x, p.y, r, 0, TAU); ctx.stroke();
    if (won) { ctx.fillStyle = "#c97a00"; ctx.beginPath(); for (let j = 0; j < 10; j++) { const a = -Math.PI / 2 + (j * Math.PI) / 5, z = r * (j % 2 ? 0.32 : 0.74); ctx.lineTo(p.x + z * Math.cos(a), p.y + z * Math.sin(a)); } ctx.closePath(); ctx.fill(); }
    else txt(ctx, String(i + 1), p.x, p.y + 0.5, { size: r * 1.15, weight: 800, align: "center", color: on ? "#c01f34" : C.wine });
    if (small) fit(ctx, job.short, p.x, p.y + p.r + 11, g.mapW - 4, { size: 9, weight: 700, align: "center", halo: C.mustard });
    else { const right = p.x < g.mapW * 0.52 ? -1 : 1; if (i !== 5) txt(ctx, job.short, p.x + right * (r + 6), p.y + 0.5, { size: 12, weight: 800, align: right < 0 ? "right" : "left", halo: C.cream }); else txt(ctx, job.short, p.x, p.y + r + 12, { size: 12.5, weight: 800, align: "center", halo: C.cream }); }
  });
  if (!small) { // the real clock
    const y = h - 122, w = mapW - 24;
    ctx.fillStyle = "rgba(45,5,32,.3)"; ctx.beginPath(); ctx.roundRect(12, y + 3, w, 106, 12); ctx.fill();
    ctx.fillStyle = C.cream; ctx.beginPath(); ctx.roundRect(12, y, w, 106, 12); ctx.fill();
    txt(ctx, "Thời gian thật (khoảng)", 24, y + 17, { size: 12.5, weight: 800, color: C.wine });
    [["Miệng", "1 phút"], ["Dạ dày", "4 giờ"], ["Ruột non", "4 giờ"], ["Ruột già", "15 giờ"]].forEach(([a, b], i) => { txt(ctx, a, 24, y + 37 + i * 18, { size: 12.5, weight: 600 }); txt(ctx, b, mapW - 24, y + 37 + i * 18, { size: 12.5, weight: 800, align: "right" }); });
  }
}

// ---------- banner and dock ----------
function drawBanner(ctx, s, g) {
  const { small, ws, headH } = g, job = jobOf(s), m = talk(s);
  stamp(ctx, sheet("banner", ws.w, headH + 12, (x, dpr) => {
    x.shadowColor = "rgba(45,5,32,.45)"; x.shadowBlur = 8 * dpr; x.shadowOffsetY = 2 * dpr;
    const p = new Path2D(), n = Math.round(ws.w / (small ? 14 : 26)); // a scalloped paper edge
    p.moveTo(0, -5); p.lineTo(ws.w, -5); p.lineTo(ws.w, headH - 4);
    for (let i = n; i > 0; i--) p.arc(((i - 0.5) * ws.w) / n, headH - 4, ws.w / n / 2, 0, Math.PI);
    p.closePath(); x.fillStyle = C.cream; x.fill(p); x.shadowColor = "transparent"; grain(x, ws.w, headH + 12, 0.03);
  }), ws.x, 0, ws.w, headH + 12);
  const pad = small ? 7 : 20, titleY = small ? 9 : 19;
  txt(ctx, `${s.job}. ${job.title}`, ws.x + pad, titleY, { size: small ? 9.5 : 14, weight: 800, color: C.wine });
  txt(ctx, `${job.organ}, ${job.time}`, ws.x + ws.w - pad, titleY, { size: small ? 8.5 : 13, weight: 600, color: "#7d5a50", align: "right" });
  const color = m.tone === "warn" ? C.warn : m.tone === "good" ? C.good : C.ink;
  block(ctx, m.text, ws.x + pad, titleY + (small ? 6 : 11), ws.w - pad * 2, headH - titleY - (small ? 9 : 17), { size: small ? 11.5 : 19, weight: 700, color });
}

/** Buttons drawn in the dock, in canvas pixels. Every one also exists in the panel. */
function buttons(s, g) {
  const out = [], { ws, small, dockY, dockH } = g, pad = small ? 5 : 16, y = dockY + (small ? 8 : 16), h = dockH - (small ? 14 : 32), gap = small ? 5 : 12;
  const row = (items, x0 = ws.x + pad, w = ws.w - pad * 2) => items.forEach((b, i) => { const bw = (w - gap * (items.length - 1)) / items.length; out.push({ x: x0 + i * (bw + gap), y, w: bw, h, ...b }); });
  JOBS.forEach((_, i) => { const p = pinAt(g, i); if (small) out.push({ id: `job:${i + 1}`, kind: "pin", x: 0, y: (g.h / 6) * i, w: g.mapW, h: g.h / 6, job: i + 1 }); else out.push({ id: `job:${i + 1}`, kind: "pin", x: p.x - 22, y: p.y - 20, w: 44, h: 40, job: i + 1 }); });
  const j = s.job;
  if (j <= 5 && !guessOf(s, j)) row(JOBS[j - 1].options.map((text, i) => ({ id: `guess:${i + 1}`, kind: "option", text, guess: i + 1 })));
  else if (j <= 5) {
    const w = small ? (j === 3 ? 58 : 84) : 170;
    const [text, act] = { 1: ["Miếng bánh mới", "bite"], 2: ["Miếng bánh mới", "bolus"], 3: ["Dạ dày mới", "chyme"], 4: ["Ống mới", "tube"], 5: ["Cho trôi qua", "wave"] }[j];
    out.push({ id: act, kind: j === 5 ? "main" : "plain", text, act, x: ws.x + pad, y, w, h, off: j === 5 && !!s._wave });
  } else if (s.phase === "set") {
    const w = (ws.w - pad * 2) / DISH_IDS.length;
    DISH_IDS.forEach((id, i) => out.push({ id: `dish:${id}`, kind: "dish", dish: id, x: ws.x + pad + i * w, y: dockY, w, h: dockH }));
  } else if (s.phase === "ask") row(LEFT_OPTIONS.map(o => ({ id: `left:${o.value}`, kind: "option", text: o.label, left: o.value, piece: o.kind })));
  if (j === 6) {
    const p = toPx(g, GO.x - GO.w / 2, GO.y - GO.h / 2), text = { set: "Dọn xong", ask: "Bày lại", run: "Tua nhanh", end: "Bữa khác" }[s.phase];
    out.push({ id: "go", kind: s.phase === "set" ? "main" : "plain", text, act: "go", x: p.x, y: p.y, w: GO.w * g.k, h: GO.h * g.k });
    if (s.phase === "set") {
      for (const c of CHIPS) { const q = toPx(g, c.x - CHIP.w / 2, c.y - CHIP.h / 2); out.push({ id: `chip:${c.trouble}`, kind: "hot", trouble: c.trouble, x: q.x, y: q.y, w: CHIP.w * g.k, h: CHIP.h * g.k }); }
    }
  }
  return out;
}
const inside = (b, p, pad = 0) => p.x >= b.x - pad && p.x <= b.x + b.w + pad && p.y >= b.y - pad && p.y <= b.y + b.h + pad;

function drawButton(ctx, s, g, b) {
  if (b.kind === "pin" || b.kind === "hot") return;
  const hot = s._hover === b.id, down = s._press === b.id, { small } = g;
  ctx.save();
  ctx.globalAlpha = b.off ? 0.5 : 1;
  if (b.kind === "dish") {
    const on = plateOf(s).includes(b.dish), cx = b.x + b.w / 2, size = Math.min(b.w * 0.94, b.h * (small ? 0.62 : 0.66)) * (hot ? 1.08 : 1);
    ctx.globalAlpha = on ? 0.32 : 1;
    if (s._drag?.id !== `dish:${b.dish}`) dish(ctx, b.dish, cx, b.y + b.h * (small ? 0.42 : 0.42), size);
    ctx.globalAlpha = 1;
    fit(ctx, (small && DISHES[b.dish].short) || DISHES[b.dish].name, cx, b.y + b.h - (small ? 10 : 15), b.w - 2, { size: small ? 9 : 13.5, weight: 700, color: C.cream, align: "center" });
    return ctx.restore();
  }
  ctx.translate(0, down ? 1.5 : hot ? -1.5 : 0);
  const fill = b.kind === "main" ? C.mustard : hot ? "#fff" : C.cream;
  ctx.fillStyle = "rgba(20,0,14,.4)"; ctx.beginPath(); ctx.roundRect(b.x, b.y + (small ? 2.5 : 4), b.w, b.h, small ? 9 : 16); ctx.fill();
  ctx.fillStyle = fill; ctx.beginPath(); ctx.roundRect(b.x, b.y, b.w, b.h, small ? 9 : 16); ctx.fill();
  if (b.kind === "option") { ctx.setLineDash(small ? [3, 3] : [6, 5]); ctx.strokeStyle = C.rose; ctx.lineWidth = small ? 1.2 : 2; ctx.beginPath(); ctx.roundRect(b.x + 4, b.y + 4, b.w - 8, b.h - 8, small ? 6 : 12); ctx.stroke(); ctx.setLineDash([]); }
  if (b.piece) {
    icon(ctx, b.piece, b.x + b.w / 2, b.y + b.h * (small ? 0.29 : 0.32), small ? 22 : 44);
    block(ctx, b.text, b.x + 2, b.y + b.h * 0.47, b.w - 4, b.h * (small ? 0.46 : 0.42), { size: small ? 10 : 15, lead: 1.08, weight: 700, align: "center" });
  } else block(ctx, b.text, b.x + (small ? 5 : 12), b.y, b.w - (small ? 10 : 24), b.h, { size: small ? 11.5 : 17, weight: 700, align: "center" });
  ctx.restore();
}
/** Result cards next to the dock button: a question mark until the learner has done that test. */
function cards(ctx, s, g, list) {
  const { ws, small, dockY, dockH } = g, pad = small ? 5 : 16, x0 = ws.x + pad + (small ? 90 : 186), w = ws.x + ws.w - pad - x0, gap = small ? 5 : 12, cw = (w - gap * (list.length - 1)) / list.length;
  const y = dockY + (small ? 8 : 16), h = dockH - (small ? 14 : 32);
  list.forEach(([name, value, now], i) => {
    const x = x0 + i * (cw + gap);
    ctx.fillStyle = now ? "rgba(244,185,66,.3)" : "rgba(255,245,225,.12)"; ctx.beginPath(); ctx.roundRect(x, y, cw, h, small ? 8 : 14); ctx.fill();
    ctx.strokeStyle = now ? C.mustard : "rgba(255,245,225,.4)"; ctx.lineWidth = 1.5; ctx.stroke();
    fit(ctx, name, x + cw / 2, y + h * 0.29, cw - 8, { size: small ? 9.5 : 14, weight: 600, color: "#f3dcc3", align: "center" });
    fit(ctx, value ?? "?", x + cw / 2, y + h * 0.68, cw - 8, { size: small ? 13 : 21, weight: 800, color: value == null ? "rgba(255,245,225,.55)" : "#ffe08a", align: "center" });
  });
}
/** What a place holds, each kind with its shape, its count and its name. */
function ledger(ctx, g, c, x0, w, title) {
  const { small, dockY, dockH } = g, kinds = KINDS.filter(k => c[k] > 0), top = dockY + (small ? 4 : 10), h = dockH - (small ? 6 : 18);
  const cols = small ? Math.min(5, Math.max(4, Math.ceil(kinds.length / 2))) : Math.max(4, Math.ceil(kinds.length / 2)), rows = 2, rh = h / rows, z = small ? 18 : 34, size = small ? 9 : 13;
  // a column is as wide as its longest name needs, the rest of the room is shared out
  ctx.font = `600 ${size}px ${FONT}`;
  const need = Array.from({ length: cols }, (_, i) => z * 1.25 + Math.max(16, ...kinds.filter((_, n) => n % cols === i).map(k => ctx.measureText(SHORT[k]).width)) + 3);
  const sum = need.reduce((a, b) => a + b, 0), wide = need.map(n => (sum > w ? (n * w) / sum : Math.max(n, Math.min(w / cols, n + (w - sum) / cols)))), left = wide.map((_, i) => wide.slice(0, i).reduce((a, b) => a + b, 0));
  if (title && !kinds.length) block(ctx, title, x0, top, w, h, { size: small ? 11 : 16, color: "#f3dcc3", align: "center" });
  kinds.forEach((kind, i) => {
    const cw = wide[i % cols], x = x0 + left[i % cols], y = top + Math.floor(i / cols) * rh + rh / 2;
    icon(ctx, kind, x + z * 0.62, y, z);
    txt(ctx, `× ${c[kind]}`, x + z * 1.25, y - (small ? 5.5 : 9), { size: small ? 11 : 16, weight: 800, color: "#ffe08a" });
    fit(ctx, SHORT[kind], x + z * 1.25, y + (small ? 5.5 : 9), cw - z * 1.25 - 1, { size, weight: 600, color: "#f7e3cc" });
  });
}
function drawDock(ctx, s, g) {
  const { ws, dockY, dockH, h, foot, small } = g, j = s.job;
  stamp(ctx, sheet("dock", ws.w, dockH + foot + 14, (x, dpr) => {
    x.shadowColor = "rgba(45,5,32,.5)"; x.shadowBlur = 10 * dpr; x.shadowOffsetY = -2 * dpr;
    x.fillStyle = C.tealD; x.fillRect(-20, 14, ws.w + 40, dockH + foot + 20); x.shadowColor = "transparent";
    x.fillStyle = C.teal; x.fillRect(0, 14, ws.w, small ? 3 : 6); grain(x, ws.w, dockH + foot + 14);
  }), ws.x, dockY - 14, ws.w, dockH + foot + 14);
  if (j <= 5 && guessOf(s, j)) {
    if (j === 1) cards(ctx, s, g, [["Với nước lọc", s.sawWater ? "nhạt" : null, tasted(s) && s.liquid === "water"], ["Với nước bọt", s.sawSaliva ? "hơi ngọt" : null, tasted(s) && s.liquid === "saliva"]]);
    if (j === 2) cards(ctx, s, g, [["Lúc đứng", s.sawUp ? "tới dạ dày" : null, s.bolus >= 1 && !s.upside], [small ? "Lộn ngược" : "Trồng cây chuối", s.sawFlip ? "tới dạ dày" : null, s.bolus >= 1 && s.upside]]);
    if (j === 3) ledger(ctx, g, stomachNow(s), ws.x + (small ? 68 : 202), ws.w - (small ? 70 : 214));
    if (j === 4) cards(ctx, s, g, TUBES.map(t => [small ? t.name.replace("Chỉ dịch mật", "Chỉ mật") : t.name, s[t.seen] ? `${tubeResult(t.id)}/${FAT}` : null, tubeDone(s) && tubeKind(s) === t.id]));
    if (j === 5) { const f = s.waveFold, mid = f >= 0 && !isFlat(f) && !isFull(f); cards(ctx, s, g, [["Lông dựng", s.sawFull ? `${absorbedOf(100)}/${SENT}` : null, f >= 0 && isFull(f)], ["Ép phẳng", s.sawFlat ? `${absorbedOf(0)}/${SENT}` : null, f >= 0 && isFlat(f)], ...(mid ? [[`Dựng ${fmt(f, 0)} %`, `${absorbedOf(f)}/${SENT}`, true]] : [])]); }
  } else if (j === 6 && (s.phase === "run" || s.phase === "end")) {
    const m = meal(s), c = s.phase === "end" ? m.t.end.out : m.contents;
    const pad = s.phase === "end" ? (small ? 62 : 130) : 0; // the last few pieces get a heading
    if (pad) block(ctx, "Thứ ra ngoài:", ws.x + (small ? 8 : 24), dockY, pad - 12, dockH, { size: small ? 11.5 : 17, weight: 800, color: "#ffe08a" });
    ledger(ctx, g, c, ws.x + (small ? 5 : 20) + pad, ws.w - (small ? 8 : 40) - pad, "Trong ống đã hết");
  }
  const note = small ? {
    1: "Mô hình tắt được nước bọt. Tinh bột thật dài hơn nhiều. Không theo tỉ lệ.",
    2: "Nắp thật tự đậy khi nuốt. Đừng nuốt lúc lộn ngược. Không theo tỉ lệ.",
    3: "Đã rút ngắn: thật ra khoảng 4 giờ. Số mảnh minh họa, không theo tỉ lệ.",
    4: "Mỗi lần bóp, giọt mỡ nhỏ đi một nửa: minh họa, không theo tỉ lệ.",
    5: "Số mảnh minh họa. Lông ruột thật cao khoảng 0,5–1 mm.",
    6: "Thật ra khoảng một ngày. Chưa kể nước dịch tiêu hóa. Không theo tỉ lệ.",
  }[j] : {
    1: "Mô hình miệng: tắt được nước bọt để so sánh. Tinh bột vẽ 4 hạt đường, thật ra dài hơn rất nhiều. Không theo tỉ lệ.",
    2: "Thật ra nắp thanh quản tự đậy khi nuốt. Đừng thử nuốt lúc trồng cây chuối. Hình không theo tỉ lệ.",
    3: "Thời gian đã rút ngắn: thật ra khoảng 4 giờ. Số mảnh chỉ minh họa, hình không theo tỉ lệ.",
    4: "Mỗi lần bóp, mật làm đường kính giọt mỡ giảm một nửa: con số minh họa. Hình không theo tỉ lệ.",
    5: "24 mảnh chỉ để minh họa. Lông ruột thật cao khoảng 0,5–1 mm. Hình không theo tỉ lệ.",
    6: "Thật ra khoảng một ngày. Đếm bằng hạt, chưa kể nước của các dịch tiêu hóa. Không theo tỉ lệ.",
  }[j];
  fit(ctx, note, ws.x + ws.w / 2, h - foot / 2 - 0.5, ws.w - 10, { size: small ? 9.5 : 11.5, weight: 500, color: "#d6ece6", align: "center" });
}
const SCENES = [sceneMouth, sceneThroat, sceneStomach, sceneBile, sceneVilli, sceneMeal];

// ---------- what the learner does ----------
function wake(s) { // a state that arrives from the host shows its end position at once and reports nothing
  if (s._clock != null) return;
  s._clock = 0; s._won = {}; s._fx = []; s._msg = "";
  s._rot = s.upside ? Math.PI : 0; s._bolus = s.bolus; s._ring = 0; s._fold = s.fold; s._lid = s.lid ? 1 : 0;
  s._jaw = 0; s._sq = 0; s._swirl = 0.4; s._stir = 0; s._split = 0; s._cough = 0; s._squeeze = 0; s._time = 0; s._stop = 0;
}
/** Every action goes through here: goals fire only when this very action made them true. */
function act(s, api, fn, tell) {
  wake(s);
  const before = JOBS.map((_, i) => [verdict(s, i + 1), missionMet(s, i + 1)]);
  s._msg = "";
  const out = fn();
  tell?.(out); // the measured result reaches the host before the goals it leads to
  JOBS.forEach((_, i) => {
    const j = i + 1;
    if (!before[i][0] && verdict(s, j) === 1) api.emit("prediction-correct", { question: j }, "goal");
    if (!before[i][1] && missionMet(s, j)) { api.emit("mission-done", { mission: j }, "goal"); s._party = 0; }
  });
  api.sync();
  return out;
}
const warn = (s, api, key) => { s._msg = key; s._shake = 0.4; api.sync(); };
const fly = (s, from, to, look) => s._fx.push({ from, to, t: 0, ...look });
const needGuess = s => s.job <= 5 && !guessOf(s, s.job);

function doJob(s, api, j) {
  act(s, api, () => { s.job = j; s._drag = s._wave = null; });
  api.emit("param", { key: "job", value: j }, "param");
}
function doGuess(s, api, j, n) {
  if (!act(s, api, () => guess(s, j, n))) return;
  api.emit("param", { key: `g${j}`, value: n }, "param");
}
const JUICES = ["water", "saliva", "acid", "pepsin", "bile", "lipase"];
const LOOK = {
  water: { from: [74, 474], to: [320, 420], color: "#4fb4ec", mark: "" }, saliva: { from: [74, 318], to: [320, 400], color: "#fbe7c4", mark: "scissors" },
  acid: { from: [84, 134], to: [400, 250], color: "#d9ef8e", mark: "HCl" }, pepsin: { from: [84, 246], to: [400, 280], color: "#c9f0ea", mark: "scissors" },
  bile: { from: [272, 142], to: [348, 330], color: "#b9d95b", mark: "" }, lipase: { from: [452, 170], to: [348, 330], color: "#ffe6a6", mark: "scissors" },
};
/** The same juice, whether dragged, tapped or chosen in the panel. */
function doJuice(s, api, what, dropped) {
  if (needGuess(s)) return warn(s, api, "guessFirst");
  const got = act(s, api, () => (s.job === 1 ? pour(s, what) : s.job === 3 ? addToStomach(s, what) : addToTube(s, what)));
  if (!got) return;
  if (!dropped) fly(s, LOOK[what].from, LOOK[what].to, LOOK[what]);
  if (got === "fresh") warn(s, api, "freshTube");
  s._stir = Math.max(s._stir, 0.5);
  api.emit("juice-added", { job: s.job, juice: JUICES.indexOf(what) + 1 }, "action");
}
function doChew(s, api, kick) {
  if (needGuess(s)) return warn(s, api, "guessFirst");
  if (kick) s._kick = 0.42;
  act(s, api, () => chew(s), done => {
    if (!done || !tasted(s)) return;
    const c = biteNow(s);
    api.emit("bite-tested", { saliva: s.liquid === "saliva" ? 1 : 0, starch: c.T, maltose: c.M }, "result");
  });
}
function doSqueezeTube(s, api, r0, r1) { // the ring moves from r0 to r1 along the oesophagus
  if (needGuess(s)) return warn(s, api, "guessFirst");
  const got = act(s, api, () => squeeze(s, r0, r1), out => {
    if (out === "arrived") api.emit("swallowed", { upsideDown: s.upside ? 1 : 0, coughs: s.coughs }, "result");
  });
  s._ring = r1; s._squeeze = 0.35;
  if (got === "cough") {
    s._cough = 1; s._ring = 0; s._drag = null;
    warn(s, api, "cough");
    api.emit("coughed", { coughs: s.coughs }, "action");
  } else if (got === "back") warn(s, api, "back");
  else if (got === "arrived") s._drag = null;
}
const doRingStep = (s, api) => doSqueezeTube(s, api, Math.max(0, s.bolus - RING), Math.min(1, s.bolus + 0.18));
function doLid(s, api) {
  if (needGuess(s)) return warn(s, api, "guessFirst");
  if (act(s, api, () => closeLid(s))) api.emit("airway-closed", {}, "action");
}
function doFlip(s, api) {
  if (needGuess(s)) return warn(s, api, "guessFirst");
  if (act(s, api, () => flip(s))) { s._ring = 0; api.emit("turned", { upsideDown: s.upside ? 1 : 0 }, "action"); }
}
function doPress(s, api, kick) { // squeeze the stomach or the intestine by hand
  if (needGuess(s)) return warn(s, api, "guessFirst");
  if (kick) s._kick = 0.42;
  s._stir = 1;
  if (s.job === 3) {
    const got = act(s, api, () => churn(s), out => {
      const c = stomachNow(s);
      if (out === "mixed") api.emit("stomach-mixed", { proteinCut: CHYME.P - c.P, protein: c.P, starch: c.T, fat: c.L }, "result");
    });
    if (["noJuice", "noAcid", "noPepsin"].includes(got)) warn(s, api, got);
  } else act(s, api, () => squeezeTube(s), done => {
    if (!done) return;
    s._split = 0.8;
    if (tubeDone(s) && tubeKind(s) !== "none") api.emit("fat-tested", { bile: s.bile ? 1 : 0, lipase: s.lipase ? 1 : 0, cut: fatCut(s), surface: surface(s) }, "result");
  });
}
function doStomachWall(s, api) {
  if (needGuess(s)) return warn(s, api, "guessFirst");
  if (!act(s, api, () => tryStomachWall(s), ok => { if (ok) api.emit("wall-tried", { job: 3, passed: 0 }, "action"); })) return;
  if (!missionMet(s, 3)) warn(s, api, "stomachWall"); else s._shake = 0.4;
}
const DOORS = ["blood", "lymph"];
function doDuct(s, api) {
  if (needGuess(s)) return warn(s, api, "guessFirst");
  if (!act(s, api, () => tryDuct(s), ok => { if (ok) api.emit("wall-tried", { job: 4, passed: 0 }, "action"); })) return;
  if (!missionMet(s, 4)) warn(s, api, "duct"); else s._shake = 0.4;
}
function doPull(s, api, kind, door) {
  if (needGuess(s)) return warn(s, api, "guessFirst");
  const got = act(s, api, () => pull(s, kind, door), out => {
    api.emit("wall-tried", { job: 5, piece: ["G", "A", "F", "T", "X"].indexOf(kind) + 1, door: DOORS.indexOf(door) + 1, passed: out === "in" ? 1 : 0 }, "action");
  });
  if (got !== "in") warn(s, api, got);
}
function doWave(s, api) {
  if (needGuess(s)) return warn(s, api, "guessFirst");
  if (s._wave) return;
  s._msg = "";
  s._wave = { t: 0, absorbed: absorbedOf(s.fold) }; // the result is reported when the pieces have gone by
}
function doNew(s, api) {
  act(s, api, () => { [newBite, newBolus, newChyme, newTube][s.job - 1](s); });
  s._ring = 0; s._bolus = 0;
  api.emit("new-sample", { job: s.job }, "action");
}
function doDish(s, api, id, on) {
  const got = act(s, api, () => togglePlate(s, id, on));
  if (got === "full") return warn(s, api, "plateFull");
  if (got) api.emit("plate-changed", { dish: DISH_IDS.indexOf(id) + 1, on: got === "on" ? 1 : 0 }, "action");
}
function doTrouble(s, api, id) {
  act(s, api, () => { s.trouble = s.trouble === id ? "none" : id; });
  api.emit("param", { key: "trouble", value: s.trouble }, "param");
}
function doEat(s, api, left) {
  if (left) { s.g6 = left; api.emit("param", { key: "g6", value: left }, "param"); }
  if (!act(s, api, () => eat(s))) return warn(s, api, plateOf(s).length ? "guessFirst" : "plateEmpty");
  s._time = 0; s._stop = 0;
  api.emit("meal-eaten", { dishes: plateOf(s).length, trouble: Object.keys(TROUBLES).indexOf(s.trouble) }, "action");
}
function doGo(s, api) { // the one button beside the tray
  if (s.phase === "set") { if (!plateOf(s).length) return warn(s, api, "plateEmpty"); act(s, api, () => { s.phase = "ask"; s.g6 = "?"; }); }
  else if (s.phase === "ask") act(s, api, () => newMeal(s));
  else if (s.phase === "run") s._time = STOP_ENDS[s._stop];
  else { act(s, api, () => newMeal(s)); api.emit("new-sample", { job: 6 }, "action"); }
}
function served(s, api) { // the meal has reached the end
  const t = act(s, api, () => finishMeal(s), t => t && report(t));
  if (t && s.g6 === answerOf(plateOf(s), s.trouble) && !s._won[s.trouble]) { s._won[s.trouble] = true; api.emit("prediction-correct", { question: 6 }, "goal"); }
  function report(t) {
    api.emit("meal-digested", { trouble: Object.keys(TROUBLES).indexOf(s.trouble), blood: beads(t.end.blood), lymph: beads(t.end.lymph), out: beads(t.end.out), total: t.total, starchLeft: t.left.T, proteinLeft: t.left.P, fatLeft: t.left.L, lactoseLeft: t.left.S }, "result");
  }
}
function press(s, api, b) {
  if (b.off) return;
  if (b.job) { if (b.job !== s.job) doJob(s, api, b.job); }
  else if (b.guess) doGuess(s, api, s.job, b.guess);
  else if (b.left) doEat(s, api, b.left);
  else if (b.trouble) doTrouble(s, api, b.trouble);
  else if (b.act === "wave") doWave(s, api);
  else if (b.act === "go") doGo(s, api);
  else if (b.act) doNew(s, api);
}

// ---------- hands ----------
/** Everything that can be grabbed in the scene, in canvas pixels, never smaller than a fingertip. */
function handles(s, g) {
  const out = [], add = (id, x, y, r) => { const p = toPx(g, x, y); out.push({ id, x: p.x, y: p.y, r: Math.max(r * g.k, 21) }); };
  if (s.job === 1 && !tasted(s)) {
    if (s.liquid === "none") { add("water", 74, 470, 54); add("saliva", 74, 316, 54); }
    add("chin", 320, chinY(s), 60);
  } else if (s.job === 2) {
    add("figure", FIGURE.x, FIGURE.y, 58);
    if (s.bolus < 1) {
      const r = ringSpot(s), a = turn(s, { x: r.kx, y: r.ky }), l = turn(s, { x: LID.x + 6, y: LID.y - 14 });
      add("ring", a.x, a.y, 46);
      if (!s.lid) add("lid", l.x, l.y, 44);
    }
  } else if (s.job === 3) {
    if (!s.acid) add("acid", 84, 134, 46);
    if (!s.pepsin) add("pepsin", 84, 246, 46);
    if (s.mix < MIX) add("press", PRESS.x + 10, PRESS.y, 46);
    for (const p of chymeSpots(s)) { const q = toPx(g, p.x, p.y); out.push({ id: `piece:${p.id}`, kind: p.kind, x: q.x, y: q.y, r: Math.max(38 * g.k, 22) }); }
  } else if (s.job === 4) {
    if (!s.bile) add("bile", 272, 142, 46);
    if (!s.lipase) add("lipase", 452, 170, 46);
    if (!tubeDone(s)) add("press", 596, 420, 46);
    add("fat", 320, FATY, 70);
  } else if (s.job === 5) {
    if (!s._wave) { for (const [kind, x] of WAITING) if (!s[`in${kind}`]) { const q = toPx(g, x, 80); out.push({ id: `piece:${kind}`, kind, x: q.x, y: q.y, r: Math.max(48 * g.k, 21) }); } add("tip", 320, villusTop(s.fold), 50); }
  } else if (s.job === 6 && s.phase === "set") plateOf(s).forEach((id, i) => add(`on:${id}`, PLATE.x + SPOTS6[i][0], PLATE.y + SPOTS6[i][1], 32));
  return out;
}
function handleAt(s, g, p) {
  const near = handles(s, g).map(q => ({ ...q, d: Math.hypot(p.x - q.x, p.y - q.y) })).filter(q => q.d <= q.r + 3);
  // big grips win over loose pieces lying beneath them
  if (!near.length && s.job === 2 && s.bolus < 1) {
    const n = nearestT(unturn(s, toScene(g, p)));
    if (n.d * g.k < Math.max(30 * g.k, 18)) return { id: "ring", x: p.x, y: p.y, t: clamp(n.t, 0, 1) };
  }
  near.sort((a, b) => (a.id.startsWith("piece") && s.job === 3 ? 1 : 0) - (b.id.startsWith("piece") && s.job === 3 ? 1 : 0) || a.d / a.r - b.d / b.r);
  return near[0];
}
const travel = g => Math.max(22, 78 * g.k); // px a grip moves for one full squeeze

function dragTo(s, api, g, p) {
  const d = s._drag;
  d.x = p.x; d.y = p.y;
  if (!d.moved && Math.hypot(p.x - d.x0, p.y - d.y0) > 5) d.moved = true;
  if (!d.moved) return;
  const stroke = (amount, key) => { // one squeeze counts when the grip is pushed home, the next only after it came back
    s[key] = clamp(amount, 0, 1);
    if (s[key] > 0.85 && !d.done) { d.done = true; return true; }
    if (s[key] < 0.35) d.done = false;
    return false;
  };
  if (d.id === "chin") { if (stroke((d.y0 - p.y) / Math.max(30, 100 * g.k), "_jaw")) doChew(s, api); }
  else if (d.id === "press") { if (stroke((s.job === 3 ? d.x0 - p.x : d.y0 - p.y) / travel(g), "_sq")) doPress(s, api); }
  else if (d.id === "ring") {
    const t = clamp(d.r0 + nearestT(unturn(s, toScene(g, { x: p.x - d.dx, y: p.y - d.dy }))).t - d.t0, 0, 1);
    if (Math.abs(t - s._ring) > 0.004) doSqueezeTube(s, api, s._ring, t);
  } else if (d.id === "tip") {
    let f = Math.round((BASE - 8 - toScene(g, { x: 0, y: p.y - d.dy }).y) / 2.2);
    f = f < 6 ? 0 : f > 94 ? 100 : f;
    s.fold = clamp(f, 0, 100);
    if (s._msg) s._msg = "";
  }
}
function drop2(s, api, g, d, p) { // let go
  const q = toScene(g, p), id = d.id;
  if (!d.moved) { // a tap does the job on its own
    if (JUICES.includes(id)) return doJuice(s, api, id);
    if (id === "chin") return doChew(s, api, true);
    if (id === "press") return doPress(s, api, true);
    if (id === "ring") return d.onTube ? undefined : doRingStep(s, api);
    if (id === "lid") return doLid(s, api);
    if (id === "figure") return doFlip(s, api);
    if (id === "tip") { s.fold = s.fold > 50 ? 0 : 100; api.sync(); api.emit("param", { key: "fold", value: s.fold }, "param"); return; }
    if (id.startsWith("dish:")) return doDish(s, api, id.slice(5));
    if (id.startsWith("on:")) return doDish(s, api, id.slice(3), false);
    return;
  }
  if (JUICES.includes(id)) {
    const hit = s.job === 1 ? Math.hypot((q.x - 320) / 230, (q.y - 340) / 190) < 1 : s.job === 3 ? Math.hypot((q.x - 404) / 185, (q.y - 262) / 205) < 1 : q.y > 236;
    if (hit) doJuice(s, api, id, true); else fly(s, [q.x, q.y], LOOK[id].from, { ...LOOK[id], quick: true });
  } else if (id === "lid") doLid(s, api);
  else if (id === "figure") doFlip(s, api);
  else if (id === "tip") { api.sync(); api.emit("param", { key: "fold", value: s.fold }, "param"); }
  else if (id === "fat") { if (q.y < 235) doDuct(s, api); }
  else if (id.startsWith("piece:") && s.job === 3) {
    const home = Math.hypot((q.x - 404) / 170, (q.y - 262) / 190) < 1;
    fly(s, [q.x, q.y], d.home, { piece: d.kind, quick: true });
    if (!home && q.x > 240) doStomachWall(s, api);
  } else if (id.startsWith("piece:")) {
    const kind = d.kind, door = q.y > 490 ? "lymph" : "blood";
    if (q.y > BASE) doPull(s, api, kind, door);
    else if (q.y > villusTop(s.fold) - 8) { if (kind === "T" || kind === "X") doPull(s, api, kind, "blood"); else warn(s, api, "choosePipe"); }
    if (!s[`in${kind}`]) fly(s, [q.x, q.y], d.home, { piece: kind, quick: true });
  } else if (id.startsWith("dish:")) { if (q.x < 230 && q.y < 240) doDish(s, api, id.slice(5), true); }
  else if (id.startsWith("on:")) { if (Math.hypot(q.x - PLATE.x, q.y - PLATE.y) > PLATE.r) doDish(s, api, id.slice(3), false); }
}

/** What hangs from the finger, and what is still flying. */
function drawLoose(ctx, s, g) {
  ctx.save(); ctx.translate(g.ox, g.oy); ctx.scale(g.k, g.k);
  for (const f of s._fx) {
    const e = ease(f.t), x = lerp(f.from[0], f.to[0], e), y = lerp(f.from[1], f.to[1], e) - (f.quick ? 0 : Math.sin(Math.PI * e) * 60);
    if (f.piece) piece(ctx, f.piece, x, y, 11); else drop(ctx, x, y, 24, f.color, f.mark);
  }
  const d = s._drag;
  if (d?.moved) {
    const q = toScene(g, d), lift = g.small ? 34 : 6; // on a phone the piece rides above the finger
    if (JUICES.includes(d.id)) drop(ctx, q.x, q.y - lift, 30, LOOK[d.id].color, LOOK[d.id].mark);
    else if (d.id.startsWith("piece:")) piece(ctx, d.kind, q.x, q.y - lift, 14, 0, 14 * g.k > 7);
    else if (d.id === "fat") { const r = s.bile && s.squeezes ? 30 : 58; ctx.fillStyle = "#ffb93f"; oval(ctx, q.x, q.y, r, r * 0.96); ctx.fillStyle = "rgba(255,255,255,.42)"; oval(ctx, q.x - r * 0.35, q.y - r * 0.4, r * 0.28, r * 0.17, -0.5); }
    else if (d.id.startsWith("dish:") || d.id.startsWith("on:")) dish(ctx, d.id.split(":")[1], q.x, q.y - lift, 84);
  }
  ctx.restore();
}

// ---------- panel helpers ----------
const at = j => s => s.job === j;
const ready = j => s => s.job === j && !!guessOf(s, j);
const btn = (label, show, action, more = {}) => ({ type: "button", label, visible: show, action, ...more });

mount({
  slug: "tieu-hoa",
  version: "1.0.0",
  title: "Hệ tiêu hóa ở người",
  hint: "Bạn Bo vừa cắn một miếng bánh. Em làm thay từng cơ quan: nhai, bóp thực quản, nhào dạ dày, thêm dịch, kéo mảnh nhỏ qua thành ruột. Đoán trước, rồi tự tay thử.",
  initialState,
  sanitize,
  transport: false,
  step(s, dt, api) {
    wake(s);
    s._clock += dt;
    if (s._kick > 0) { s._kick -= dt; const v = Math.sin(Math.PI * clamp(1 - s._kick / 0.42, 0, 1)); if (s.job === 1) s._jaw = v; else s._sq = v; }
    else {
      if (s._drag?.id !== "chin") s._jaw *= Math.exp(-14 * dt);
      if (s._drag?.id !== "press") s._sq *= Math.exp(-10 * dt);
    }
    s._stir = Math.max(0, s._stir - dt * 0.45);
    s._swirl += dt * (0.12 + s._stir * 2.4);
    s._rot += clamp((s.upside ? Math.PI : 0) - s._rot, -dt * 3.6, dt * 3.6);
    s._bolus = s._bolus > s.bolus && s.bolus === 0 ? 0 : s._bolus + (s.bolus - s._bolus) * (1 - Math.exp(-22 * dt));
    if (Math.abs(s._bolus - s.bolus) < 0.004) s._bolus = s.bolus;
    s._fold += (s.fold - s._fold) * (1 - Math.exp(-16 * dt));
    for (const key of ["_split", "_cough", "_squeeze", "_shake"]) if (s[key] > 0) s[key] = Math.max(0, s[key] - dt * (key === "_cough" ? 0.9 : 1));
    if (s._fx.length) { for (const f of s._fx) f.t += dt / (f.quick ? 0.22 : 0.5); s._fx = s._fx.filter(f => f.t < 1); }
    if (s._party != null && (s._party += dt) > 2.8) s._party = null;
    if (s._wave && (s._wave.t += dt / 4.6) > 1.12) {
      s._wave = null;
      act(s, api, () => sendWave(s), r => { if (r) api.emit("wave-passed", r, "result"); });
    }
    if (s.job === 6 && s.phase === "run") {
      s._time += dt;
      const stop = STOP_ENDS.findIndex(e => s._time < e);
      if (stop < 0) served(s, api);
      else if (stop !== s._stop) { s._stop = stop; api.sync(); }
    }
  },
  controls: [
    { type: "select", key: "job", label: "Chặng", options: JOBS.map((j, i) => ({ value: i + 1, label: `${i + 1}. ${j.title}` })), onChange: (s, api) => { s._drag = s._wave = null; s._msg = ""; act(s, api, () => {}); } },
    {
      type: "custom",
      render(box, api) {
        const p = document.createElement("p");
        p.className = "hint"; p.style.margin = "0"; p.setAttribute("aria-live", "polite");
        box.append(p);
        return () => { const text = talk(api.state).text; if (p.textContent !== text) p.textContent = text; };
      },
    },
    { // the guess, as the same three cards the scene shows
      type: "custom", visible: s => s.job <= 5,
      render(box, api) {
        const head = document.createElement("span");
        head.className = "row-head"; head.textContent = "Em đoán";
        const list = document.createElement("div");
        list.style.cssText = "display:grid;gap:6px";
        const all = [1, 2, 3].map(n => {
          const b = document.createElement("button");
          b.type = "button"; b.style.cssText = "padding:6px 10px;min-height:38px";
          b.addEventListener("click", () => doGuess(api.state, api, api.state.job, n));
          list.append(b);
          return [n, b];
        });
        box.append(head, list);
        return () => {
          const s = api.state;
          if (s.job > 5) return;
          for (const [n, b] of all) {
            const yes = guessOf(s, s.job) === n, text = `${yes ? "✓ " : ""}${JOBS[s.job - 1].options[n - 1]}`;
            if (b.textContent !== text) b.textContent = text;
            b.setAttribute("aria-pressed", String(yes)); b.style.background = yes ? "#fff1cf" : ""; b.disabled = started(s, s.job);
          }
        };
      },
    },
    // 1
    btn("Cho nước lọc vào miệng", ready(1), (s, api) => doJuice(s, api, "water"), { disabled: s => s.liquid !== "none" }),
    btn("Cho nước bọt vào miệng", ready(1), (s, api) => doJuice(s, api, "saliva"), { disabled: s => s.liquid !== "none" }),
    btn("Nhai một lần", ready(1), (s, api) => doChew(s, api, true), { primary: true, disabled: tasted }),
    btn("Lấy miếng bánh mới", s => ready(1)(s) || ready(2)(s), (s, api) => doNew(s, api)),
    // 2
    btn("Đậy nắp thanh quản", ready(2), (s, api) => doLid(s, api), { disabled: s => s.lid }),
    btn("Bóp phía sau miếng bánh", ready(2), (s, api) => doRingStep(s, api), { primary: true, disabled: s => s.bolus >= 1 }),
    btn("Lật bạn Bo lại", ready(2), (s, api) => doFlip(s, api)),
    // 3
    btn("Thêm HCl", ready(3), (s, api) => doJuice(s, api, "acid"), { disabled: s => s.acid }),
    btn("Thêm pepsin", ready(3), (s, api) => doJuice(s, api, "pepsin"), { disabled: s => s.pepsin }),
    btn("Nhào một lần", ready(3), (s, api) => doPress(s, api, true), { primary: true, disabled: s => s.mix >= MIX }),
    btn("Thử kéo một mảnh vào máu", ready(3), (s, api) => doStomachWall(s, api)),
    btn("Bắt đầu lại dạ dày này", ready(3), (s, api) => doNew(s, api)),
    // 4
    btn("Thêm dịch mật", ready(4), (s, api) => doJuice(s, api, "bile"), { disabled: s => s.bile }),
    btn("Thêm dịch tụy (lipase)", ready(4), (s, api) => doJuice(s, api, "lipase"), { disabled: s => s.lipase }),
    btn("Bóp ruột một lần", ready(4), (s, api) => doPress(s, api, true), { primary: true, disabled: tubeDone }),
    btn("Thử kéo mỡ lên gan", ready(4), (s, api) => doDuct(s, api)),
    btn("Lấy ống mới", ready(4), (s, api) => doNew(s, api)),
    // 5
    { type: "slider", key: "fold", label: "Lông ruột", min: 0, max: 100, step: 5, visible: ready(5), disabled: s => !!s._wave, format: v => (v <= 0 ? "ép phẳng" : v >= 100 ? "dựng hết" : `dựng ${fmt(v, 0)} %`), onChange: s => { s._msg = ""; } },
    btn("Cho thức ăn trôi qua", ready(5), (s, api) => doWave(s, api), { primary: true, disabled: s => !!s._wave }),
    ...["G", "A", "F"].flatMap(k => [["blood", "máu"], ["lymph", "bạch huyết"]].map(([door, name]) => btn(`Kéo ${SHORT[k]} vào ${name}`, s => ready(5)(s) && !s[`in${k}`], (s, api) => doPull(s, api, k, door)))),
    btn("Kéo tinh bột vào máu", ready(5), (s, api) => doPull(s, api, "T", "blood")),
    btn("Kéo chất xơ vào máu", ready(5), (s, api) => doPull(s, api, "X", "blood")),
    // 6
    { type: "select", key: "trouble", label: "Cho một nơi nghỉ việc", visible: at(6), disabled: s => s.phase !== "set", options: Object.entries(TROUBLES).map(([value, q]) => ({ value, label: q.name })), onChange: s => { s._msg = ""; } },
    {
      type: "select", key: "g6", label: "Em đoán: ngoài chất xơ, thứ gì lọt tới ruột già?", visible: at(6), disabled: s => !["set", "ask"].includes(s.phase) || !plateOf(s).length,
      options: [{ value: "?", label: "(chưa đoán)" }, ...LEFT_OPTIONS.map(o => ({ value: o.value, label: o.value === "many" ? "Từ hai thứ trở lên" : o.label }))],
    },
    btn("Đoán xong, cho ăn", s => s.job === 6 && ["set", "ask"].includes(s.phase), (s, api) => doEat(s, api), { primary: true, disabled: s => s.g6 === "?" || !plateOf(s).length }),
    btn("Tua nhanh", s => s.job === 6 && s.phase === "run", (s, api) => doGo(s, api)),
    btn("Dọn bữa khác", s => s.job === 6 && s.phase === "end", (s, api) => doGo(s, api), { primary: true }),
    {
      type: "custom", visible: at(6),
      render(box, api) {
        const head = document.createElement("span");
        head.className = "row-head"; head.textContent = `Món trên mâm (tối đa ${PLATE_MAX})`;
        const grid = document.createElement("div");
        grid.style.cssText = "display:grid;grid-template-columns:1fr 1fr;gap:6px";
        const all = DISH_IDS.map(id => {
          const b = document.createElement("button");
          b.type = "button"; b.textContent = DISHES[id].name; b.style.cssText = "padding:6px 8px;min-height:38px";
          b.addEventListener("click", () => doDish(api.state, api, id));
          grid.append(b);
          return [id, b];
        });
        box.append(head, grid);
        return () => {
          const s = api.state, on = plateOf(s);
          for (const [id, b] of all) { const yes = on.includes(id); b.setAttribute("aria-pressed", String(yes)); b.textContent = `${yes ? "✓ " : ""}${DISHES[id].name}`; b.style.background = yes ? "#fff1cf" : ""; b.disabled = s.phase !== "set"; }
        };
      },
    },
  ],
  readouts: [
    { label: "Đang ở", value: s => jobOf(s).organ },
    { label: "Thời gian thật", value: s => jobOf(s).time },
    { label: "Chặng đã xong", value: s => `${JOBS.filter((_, i) => missionMet(s, i + 1)).length}/${JOBS.length}` },
  ],
  pointer: {
    down(p, s, api, view) {
      wake(s);
      const g = geo(view), b = buttons(s, g).find(q => inside(q, p, 2));
      const h = b && b.kind !== "dish" ? null : b ? { id: b.id } : handleAt(s, g, p);
      if (b && !h) { s._press = b.id; return true; }
      if (!h) return false;
      if (needGuess(s)) { warn(s, api, "guessFirst"); return true; }
      const q = toScene(g, h.x != null ? h : p);
      s._drag = { id: h.id, kind: h.kind, x0: p.x, y0: p.y, x: p.x, y: p.y, dx: h.x != null ? p.x - h.x : 0, dy: h.y != null ? p.y - h.y : 0, home: [q.x, q.y], moved: false };
      if (h.id === "ring") { // the knob brings the ring back to just behind the bite; a touch on the tube squeezes right there
        s._ring = h.t ?? Math.max(0, s.bolus - RING);
        const c = ringSpot(s), w = h.t == null ? turn(s, { x: c.kx, y: c.ky }) : turn(s, c), z = toPx(g, w.x, w.y);
        Object.assign(s._drag, { dx: p.x - z.x, dy: p.y - z.y, r0: s._ring, t0: nearestT(h.t == null ? { x: c.kx, y: c.ky } : c).t, onTube: h.t != null });
      }
      return true;
    },
    move(p, s, api, view) { if (s._drag) dragTo(s, api, geo(view), p); },
    up(p, s, api, view) {
      const g = geo(view);
      if (s._press) {
        const b = buttons(s, g).find(q => q.id === s._press);
        s._press = null;
        if (b && inside(b, p, 6)) press(s, api, b);
        return;
      }
      const d = s._drag;
      s._drag = null;
      if (d) drop2(s, api, g, d, { x: p.x, y: p.y - (g.small && d.moved && /^(piece|dish|on)/.test(d.id) ? 34 * g.k : 0) });
    },
    hover(p, s, api, view) {
      wake(s);
      const g = geo(view), b = buttons(s, g).find(q => inside(q, p, 2)), h = b ? null : handleAt(s, g, p);
      s._hover = b?.id ?? h?.id ?? null;
      document.querySelector("canvas").style.cursor = b && b.kind !== "dish" ? "pointer" : s._hover ? "grab" : "";
    },
  },
  draw(ctx, s, view) {
    wake(s);
    const g = geo(view), labels = [];
    ctx.save(); ctx.beginPath(); ctx.rect(g.ws.x, g.ws.y, g.ws.w, g.ws.h); ctx.clip();
    if (s._shake > 0) ctx.translate(Math.sin(s._shake * 50) * 4 * s._shake, 0);
    SCENES[s.job - 1](ctx, s, g, labels);
    for (const l of labels) tag(ctx, g, ...l);
    ctx.restore();
    drawDock(ctx, s, g);
    for (const b of buttons(s, g)) drawButton(ctx, s, g, b);
    drawBanner(ctx, s, g);
    drawMap(ctx, s, g);
    drawLoose(ctx, s, g);
    if (s._party != null) for (let i = 0; i < 60; i++) {
      const t = s._party, z = g.small ? 0.7 : 1;
      ctx.save(); ctx.globalAlpha = clamp(2.8 - t, 0, 1);
      ctx.translate(rnd(i, 1) * g.w + Math.sin(t * 3 + i) * 12, -20 + (t * (0.35 + rnd(i, 2) * 0.4) - rnd(i, 3) * 0.25) * g.h);
      ctx.rotate(t * 4 + i); ctx.fillStyle = [C.mustard, C.rose, C.tealL, C.cream, "#cda8ff"][i % 5];
      if (i % 2) hexagon(ctx, 0, 0, 6 * z), ctx.fill(); else ctx.fillRect(-5 * z, -5 * z, 10 * z, 10 * z);
      ctx.restore();
    }
  },
});
