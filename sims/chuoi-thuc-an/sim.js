import { mount, fmt, clamp } from "../../kit/v1/kit.js";
import {
  SPECIES, IDS, byId, lower, DIET, HOME, E0, RANGE, SEASON, MISSIONS, MISSION_IDS, initialState, web, chosenChain, energyAt,
  place, take, addLink, removeLink, hasLink, rewind, isBackwards, whyNot, about, startSeason, stepSeason, wholeSeason,
  outcomes, clauses, story, rescue, guessRight, missionMet, nextMission, parseWon, signature, sanitize,
} from "./model.js";

const FONT = 'system-ui, -apple-system, "Segoe UI", Roboto, sans-serif';
const TAU = Math.PI * 2;
const INK = "#1f2a44";
const ENERGY = "#c2410c"; // arrows: the way energy flows
const LEVEL = ["#2f9e44", "#94b816", "#eab308", "#f0852e", "#dc4a3d"];
const SHORT_NAME = { vikhuan: "Vi khuẩn" };
const SHORT_MISSION = {
  survive: "từ 6 loài, có vi khuẩn, không loài nào biến mất",
  resist: "lấy ếch đi mà rắn vẫn sống",
  domino: "lấy ra 1 loài, ít nhất 4 loài khác mất theo",
  tower: "xếp tháp từ một chuỗi dài 5 bậc",
};
const rnd = (a, b = 0) => { const v = Math.sin(a * 12.9898 + b * 78.233) * 43758.5453; return v - Math.floor(v); };
const lerp = (a, b, t) => a + (b - a) * t;
const ease = t => t * t * (3 - 2 * t);
const mix = (c1, c2, t) => {
  const p = c => [1, 3, 5].map(i => parseInt(c.slice(i, i + 2), 16));
  const [a, b] = [p(c1), p(c2)];
  return `rgb(${a.map((v, i) => Math.round(v + (b[i] - v) * t)).join(",")})`;
};
const kJ = e => `${fmt(e, e >= 100 ? 0 : e >= 1 ? 2 : 4)} kJ`;
const rr = (ctx, x, y, w, h, r) => { ctx.beginPath(); ctx.roundRect(x, y, w, h, r); };
const oval = (ctx, x, y, rx, ry, rot = 0) => { ctx.beginPath(); ctx.ellipse(x, y, rx, ry, rot, 0, TAU); };
const font = (ctx, size, weight = 400) => { ctx.font = `${weight} ${size}px ${FONT}`; };
const inBox = (p, b, pad = 0) => p.x >= b.x - pad && p.x <= b.x + b.w + pad && p.y >= b.y - pad && p.y <= b.y + b.h + pad;

// ---------- the living things, drawn in a box of about ±50 units, feet at y ≈ 46 ----------
const line = (ctx, pts, width, color) => {
  ctx.strokeStyle = color; ctx.lineWidth = width; ctx.lineCap = ctx.lineJoin = "round";
  ctx.beginPath();
  ctx.moveTo(pts[0], pts[1]);
  if (pts.length === 4) ctx.lineTo(pts[2], pts[3]);
  else for (let i = 2; i < pts.length; i += 4) ctx.quadraticCurveTo(pts[i], pts[i + 1], pts[i + 2], pts[i + 3]);
  ctx.stroke();
};
const eye = (ctx, x, y, r, blink, iris = "#fff") => {
  if (blink) return line(ctx, [x - r, y, x + r, y], Math.max(1.6, r * 0.4), "#1b2233");
  ctx.fillStyle = iris; oval(ctx, x, y, r, r); ctx.fill();
  ctx.fillStyle = "#1b2233"; oval(ctx, x + r * 0.12, y, r * 0.58, r * 0.62); ctx.fill();
  ctx.fillStyle = "#fff"; oval(ctx, x + r * 0.32, y - r * 0.28, r * 0.2, r * 0.2); ctx.fill();
};
const shade = (ctx, y0, y1, a, b) => { const g = ctx.createLinearGradient(0, y0, 0, y1); g.addColorStop(0, a); g.addColorStop(1, b); return g; };

const DRAW = {
  co(ctx, t) {
    for (let i = 0; i < 17; i++) {
      const u = (i - 8) / 8;
      const h = 74 - Math.abs(u) * 26 + rnd(i, 2) * 14;
      const sway = Math.sin(t * 1.6 + i * 0.5) * 3;
      const x0 = u * 24, x1 = u * 46 + sway;
      ctx.fillStyle = ["#2f8f3a", "#4cae4c", "#79c447", "#3a9d3f"][i % 4];
      ctx.beginPath();
      ctx.moveTo(x0 - 4, 46);
      ctx.quadraticCurveTo(x0 + u * 5 - 3, 46 - h * 0.6, x1, 46 - h);
      ctx.quadraticCurveTo(x0 + u * 5 + 5, 46 - h * 0.5, x0 + 4.5, 46);
      ctx.fill();
    }
    for (const [x, y, d] of [[-13, -40, 0], [8, -46, 1], [27, -30, 2]]) {
      const sway = Math.sin(t * 1.6 + d) * 4;
      line(ctx, [x * 0.4, 44, x * 0.5, 0, x + sway, y + 12], 2, "#8a9a3a");
      ctx.fillStyle = "#e0b64a";
      for (let k = 0; k < 5; k++) for (const s of [-1, 1]) { oval(ctx, x + sway + s * 3, y + k * 4.4, 3, 2, s * 0.7); ctx.fill(); }
    }
  },
  chauchau(ctx, t, blink) {
    const hop = Math.max(0, Math.sin(t * 1.3)) ** 12 * 5;
    line(ctx, [42, -4, 48, -26, 60, -32], 2, "#5c7d1c");
    line(ctx, [38, -6, 38, -30, 48, -42], 2, "#5c7d1c");
    line(ctx, [18, 20, 24, 30, 30, 46], 4, "#6a9322");
    line(ctx, [4, 22, 6, 32, 2, 46], 4, "#6a9322");
    ctx.save(); ctx.translate(0, 8); ctx.rotate(-0.1);
    ctx.fillStyle = shade(ctx, -6, 20, "#c3e362", "#7fae2b"); // abdomen
    ctx.beginPath(); ctx.moveTo(34, -8); ctx.quadraticCurveTo(-10, -14, -56, 4); ctx.quadraticCurveTo(-20, 24, 30, 16); ctx.closePath(); ctx.fill();
    ctx.strokeStyle = "rgba(70,100,20,.5)"; ctx.lineWidth = 1.6;
    for (let k = 0; k < 6; k++) { ctx.beginPath(); ctx.moveTo(-34 + k * 9, 10 + k * 0.7); ctx.lineTo(-31 + k * 9, 17 - k * 0.3); ctx.stroke(); }
    ctx.fillStyle = "#6f9a25"; // folded wing
    ctx.beginPath(); ctx.moveTo(26, -8); ctx.quadraticCurveTo(-14, -20, -60, -2); ctx.quadraticCurveTo(-10, 6, 22, 2); ctx.closePath(); ctx.fill();
    ctx.restore();
    ctx.fillStyle = "#93bf35"; rr(ctx, 14, -8, 18, 24, 8); ctx.fill(); // thorax
    ctx.fillStyle = "#a9d143"; oval(ctx, 39, 5, 12, 15, 0.15); ctx.fill(); // head
    line(ctx, [40, 16, 45, 17, 47, 13], 2, "#5c7d1c");
    eye(ctx, 42, -1, 6, blink, "#f5eeb0");
    // the big jumping leg is what makes it a grasshopper
    ctx.fillStyle = "#86b52c"; ctx.strokeStyle = "#5c7d1c"; ctx.lineWidth = 1.8;
    ctx.beginPath(); ctx.moveTo(10, 16); ctx.quadraticCurveTo(-8, -26 - hop, -32, -34 - hop); ctx.quadraticCurveTo(-26, -12, -2, 24); ctx.closePath(); ctx.fill(); ctx.stroke();
    line(ctx, [-31, -32 - hop, -36, 6, -46, 45], 4, "#5c7d1c");
    line(ctx, [-46, 45, -34, 46], 4, "#5c7d1c");
  },
  tho(ctx, t, blink) {
    const twitch = Math.sin(t * 2.1) ** 20 * 0.15;
    ctx.fillStyle = "#fff"; oval(ctx, -36, 26, 11, 10); ctx.fill();
    for (const [x, rot] of [[6, -0.24], [22, 0.1 + twitch]]) {
      ctx.save(); ctx.translate(x, -20); ctx.rotate(rot);
      ctx.fillStyle = "#b98f68"; oval(ctx, 0, -14, 8, 22); ctx.fill();
      ctx.fillStyle = "#f3b9b3"; oval(ctx, 1, -12, 4, 16); ctx.fill();
      ctx.restore();
    }
    ctx.fillStyle = shade(ctx, -10, 46, "#cda57e", "#a97f59");
    oval(ctx, -8, 20, 30, 26); ctx.fill();
    ctx.fillStyle = "#b98f68"; oval(ctx, -20, 30, 17, 15); ctx.fill(); // haunch
    ctx.fillStyle = "#f4e7d6"; oval(ctx, 10, 28, 12, 15); ctx.fill();
    ctx.fillStyle = "#c79e77"; oval(ctx, 18, -6, 20, 17); ctx.fill(); // head
    ctx.fillStyle = "#f4e7d6"; oval(ctx, 29, 2, 10, 8); ctx.fill();
    ctx.fillStyle = "#e0817c"; oval(ctx, 35, -3, 3.4, 2.6); ctx.fill();
    line(ctx, [27, 5, 31, 8, 35, 4], 1.6, "#6d4a30");
    eye(ctx, 21, -9, 5, blink, "#3a2a20");
    ctx.fillStyle = "#dcbb98";
    for (const [x, w] of [[-20, 17], [14, 11]]) { oval(ctx, x, 43, w, 5); ctx.fill(); }
  },
  chuot(ctx, t, blink) {
    const wag = Math.sin(t * 2) * 5;
    line(ctx, [-30, 34, -58, 40, -54, 8, -50, -8 + wag, -62, -18 + wag], 4.5, "#e79c97");
    ctx.fillStyle = shade(ctx, -4, 46, "#aeb4c0", "#7f8695");
    oval(ctx, -8, 23, 33, 22); ctx.fill();
    ctx.beginPath(); ctx.moveTo(6, 2); ctx.quadraticCurveTo(34, -4, 53, 21); ctx.quadraticCurveTo(38, 40, 10, 38); ctx.closePath(); ctx.fill();
    for (const [x, y, r] of [[22, -10, 14], [3, -9, 16]]) {
      ctx.fillStyle = "#8b92a1"; oval(ctx, x, y, r, r); ctx.fill();
      ctx.fillStyle = "#f2b8b4"; oval(ctx, x + 1, y + 1, r * 0.66, r * 0.68); ctx.fill();
    }
    ctx.fillStyle = "#dfe3ea"; oval(ctx, 2, 36, 22, 8); ctx.fill();
    eye(ctx, 29, 10, 5, blink, "#20263a");
    ctx.fillStyle = "#e0817c"; oval(ctx, 53, 20, 4.4, 3.8); ctx.fill();
    for (const y of [16, 22, 28]) line(ctx, [44, 22, 60, y + 2], 1.1, "#5e6575");
    ctx.fillStyle = "#e79c97";
    for (const x of [-24, 12, 26]) { oval(ctx, x, 44, 8, 3.6); ctx.fill(); }
  },
  ech(ctx, t, blink) {
    const throat = 1 + Math.sin(t * 3.4) * 0.06;
    ctx.fillStyle = "#2c8a4b";
    for (const s of [-1, 1]) { // folded back legs and webbed feet
      oval(ctx, s * 34, 25, 17, 20, s * 0.35); ctx.fill();
      ctx.beginPath(); ctx.moveTo(s * 26, 38); ctx.lineTo(s * 56, 46); ctx.lineTo(s * 20, 47); ctx.closePath(); ctx.fill();
    }
    ctx.fillStyle = shade(ctx, -24, 46, "#58c46d", "#33995a");
    oval(ctx, 0, 20, 32, 25); ctx.fill();
    ctx.fillStyle = "#ecf4c0"; oval(ctx, 0, 28, 21, 17 * throat); ctx.fill();
    ctx.fillStyle = shade(ctx, -28, 16, "#6bd07c", "#3fae62");
    oval(ctx, 0, -5, 38, 21); ctx.fill();
    for (const s of [-1, 1]) {
      ctx.fillStyle = "#4fbd69"; oval(ctx, s * 20, -24, 14, 14); ctx.fill();
      eye(ctx, s * 20, -25, 9.5, blink, "#fff6c9");
      ctx.fillStyle = "#1c6b38"; oval(ctx, s * 5, -9, 1.6, 1.2); ctx.fill();
      line(ctx, [s * 13, 26, s * 15, 36, s * 13, 45], 7, "#4fbd69");
      ctx.fillStyle = "#4fbd69"; oval(ctx, s * 15, 45, 9, 3.4); ctx.fill();
    }
    line(ctx, [-27, -1, 0, 15, 27, -1], 2.6, "#1c6b38");
    ctx.fillStyle = "rgba(28,107,56,.45)";
    for (const [x, y, r] of [[-30, 12, 3.5], [31, 14, 3], [-24, -10, 2.5], [27, -10, 2.4]]) { oval(ctx, x, y, r, r); ctx.fill(); }
  },
  ran(ctx, t, blink) {
    const sway = Math.sin(t * 1.4) * 3;
    line(ctx, [-34, 36, -58, 34, -56, 18], 7, "#a3782c");
    const coil = (x, y, rx, ry) => {
      ctx.fillStyle = shade(ctx, y - ry, y + ry, "#e2b04a", "#a3782c"); oval(ctx, x, y, rx, ry); ctx.fill();
      ctx.strokeStyle = "#6f4d18"; ctx.lineWidth = 1.6; ctx.stroke();
      ctx.fillStyle = "#6f4d18";
      for (let k = -2; k <= 2; k++) { const px = x + k * rx * 0.36, py = y + ry * 0.42 * Math.sqrt(1 - (k * 0.36) ** 2); ctx.beginPath(); ctx.moveTo(px - 5, py); ctx.lineTo(px, py - 4.6); ctx.lineTo(px + 5, py); ctx.lineTo(px, py + 4.6); ctx.fill(); }
    };
    coil(0, 34, 42, 13); coil(2, 20, 33, 11.5); coil(3, 8, 23, 9.5);
    // raised neck and head
    line(ctx, [4, 8, -12 + sway, -14, 10 + sway, -30], 14.5, "#6f4d18");
    line(ctx, [4, 8, -12 + sway, -14, 10 + sway, -30], 12, "#d6a443");
    const flick = Math.sin(t * 5) > 0.3 ? 1 : 0.35;
    ctx.save(); ctx.translate(18 + sway, -34);
    line(ctx, [14, 4, 14 + 15 * flick, 5], 2, "#d92f3a");
    if (flick === 1) { line(ctx, [28, 5, 34, 1], 2, "#d92f3a"); line(ctx, [28, 5, 34, 9], 2, "#d92f3a"); }
    ctx.fillStyle = shade(ctx, -11, 11, "#edc05c", "#c08f36");
    ctx.beginPath(); ctx.moveTo(-14, -6); ctx.quadraticCurveTo(0, -16, 17, -3); ctx.quadraticCurveTo(22, 4, 14, 8); ctx.quadraticCurveTo(-4, 14, -14, 8); ctx.closePath(); ctx.fill();
    ctx.strokeStyle = "#6f4d18"; ctx.lineWidth = 1.6; ctx.stroke();
    eye(ctx, 4, -3, 4.8, blink, "#fff3a6");
    ctx.restore();
  },
  cu(ctx, t, blink) {
    const tilt = Math.sin(t * 0.8) * 0.12;
    ctx.fillStyle = "#8a5f36"; rr(ctx, -24, 34, 48, 13, 3); ctx.fill(); // the stump it sits on
    ctx.fillStyle = "#c79a63"; oval(ctx, 0, 35, 24, 5); ctx.fill();
    ctx.strokeStyle = "#8a5f36"; ctx.lineWidth = 1.2; oval(ctx, 0, 35, 13, 2.6); ctx.stroke();
    ctx.fillStyle = shade(ctx, -30, 36, "#8d6b4a", "#6a4c31");
    oval(ctx, 0, 6, 28, 31); ctx.fill();
    ctx.fillStyle = "#f0dcb8"; oval(ctx, 0, 13, 17, 21); ctx.fill();
    ctx.fillStyle = "#a9794a";
    for (let r = 0; r < 4; r++) for (let k = 0; k < 3; k++) { ctx.beginPath(); ctx.arc(-9 + k * 9 + (r % 2) * 4 - 2, 2 + r * 8, 3, 0, Math.PI); ctx.fill(); }
    ctx.fillStyle = "#5a3f28";
    for (const s of [-1, 1]) { oval(ctx, s * 25, 9, 9, 24, s * -0.16); ctx.fill(); }
    ctx.save(); ctx.translate(0, -20); ctx.rotate(tilt);
    ctx.fillStyle = "#7d5c3d";
    for (const s of [-1, 1]) { ctx.beginPath(); ctx.moveTo(s * 26, -26); ctx.lineTo(s * 24, -4); ctx.lineTo(s * 6, -16); ctx.closePath(); ctx.fill(); }
    oval(ctx, 0, 0, 27, 20); ctx.fill();
    for (const s of [-1, 1]) { ctx.fillStyle = "#f5e6c8"; oval(ctx, s * 11, 0, 13, 14); ctx.fill(); eye(ctx, s * 11, 0, 8.5, blink, "#ffc928"); }
    ctx.fillStyle = "#e8892b"; ctx.beginPath(); ctx.moveTo(-4, 4); ctx.lineTo(4, 4); ctx.lineTo(0, 13); ctx.closePath(); ctx.fill();
    ctx.restore();
    for (const s of [-1, 1]) for (const d of [-4, 0, 4]) line(ctx, [s * 9 + d * 0.6, 31, s * 9 + d, 37], 3, "#e8a23b");
  },
  vikhuan(ctx, t) { // seen through a magnifier: real bacteria are far too small to see
    line(ctx, [32, 32, 48, 48], 10, "#7a4a22");
    ctx.fillStyle = "#fff7e3"; oval(ctx, 0, 0, 42, 42); ctx.fill();
    ctx.save(); oval(ctx, 0, 0, 40, 40); ctx.clip();
    ctx.fillStyle = "#d9b98c"; oval(ctx, 6, 34, 46, 18); ctx.fill();
    const rods = [[-16, -12, 0.5, "#7a5af8"], [14, -18, -0.7, "#0f9f8f"], [18, 10, 0.3, "#7a5af8"], [-12, 16, -0.2, "#e2559b"], [1, -1, 1.2, "#0f9f8f"]];
    rods.forEach(([x, y, a, color], i) => {
      ctx.save();
      ctx.translate(x + Math.sin(t * 1.5 + i * 2) * 3, y + Math.cos(t * 1.2 + i) * 3); ctx.rotate(a + Math.sin(t * 1.8 + i) * 0.25);
      line(ctx, [-9, 0, -14, -5, -18, 0, -22, 5, -26, 0], 1.6, color);
      ctx.fillStyle = color; rr(ctx, -11, -6, 22, 12, 6); ctx.fill();
      ctx.fillStyle = "rgba(255,255,255,.55)"; rr(ctx, -6, -4, 11, 3, 1.5); ctx.fill();
      ctx.restore();
    });
    ctx.restore();
    ctx.strokeStyle = "#5d6b82"; ctx.lineWidth = 6; oval(ctx, 0, 0, 42, 42); ctx.stroke();
    ctx.strokeStyle = "rgba(255,255,255,.85)"; ctx.lineWidth = 3; ctx.beginPath(); ctx.arc(0, 0, 34, Math.PI * 1.1, Math.PI * 1.45); ctx.stroke();
  },
};
function creature(ctx, id, x, y, r, t = 0, alpha = 1) {
  if (alpha <= 0.01) return;
  ctx.save();
  ctx.globalAlpha *= alpha;
  ctx.translate(x, y);
  ctx.scale(r / 50, r / 50);
  const phase = IDS.indexOf(id) * 1.7;
  DRAW[id](ctx, t + phase, (t + phase) % 4.3 < 0.13);
  ctx.restore();
}

// Pictures that do not change from frame to frame are painted once and kept: a weak phone cannot redraw the whole field 60 times a second.
const kept = new Map();
/** A picture of w × h CSS px, painted by paint(ctx) when `key` changes. One picture is kept per slot, so memory stays small. */
function picture(ctx, slot, key, w, h, paint) {
  const scale = ctx.getTransform().a; // the kit has scaled the canvas for the screen's pixel density
  const name = `${key}|${w}|${h}|${scale}`;
  if (!kept.has(slot) && kept.size > 60) kept.clear(); // sizes left over from resizing the window
  const old = kept.get(slot);
  if (old?.name === name) return old.image;
  const image = old?.image ?? document.createElement("canvas");
  image.width = Math.ceil(w * scale); image.height = Math.ceil(h * scale); // this also wipes it
  const c = image.getContext("2d");
  c.scale(scale, scale);
  paint(c);
  kept.set(slot, { name, image });
  return image;
}
/** A creature standing still, for the shelf and for the rest of each family. */
function still(ctx, id, x, y, r, alpha = 1) {
  if (alpha <= 0.01) return;
  const size = Math.ceil(r * 3.2);
  const image = picture(ctx, `${id}|${r.toFixed(1)}`, "", size, size, c => creature(c, id, size / 2, size / 2, r, 0.4));
  ctx.save();
  ctx.globalAlpha *= alpha;
  ctx.drawImage(image, x - size / 2, y - size / 2, size, size);
  ctx.restore();
}

const FIRST = initialState();

// ---------- where everything is ----------
function layout(s, w, view) {
  const small = view.w < 560 || view.h < 430;
  const shelfH = small ? 47 : 94;
  const headH = small ? 52 : 82;
  const soilH = small ? 50 : 118;
  const soilY = view.h - soilH;
  const top = shelfH + headH;
  const fieldH = soilY - top;
  const labelH = small ? 13 : 21;
  const r = clamp(Math.min(view.w / 17, fieldH / 10.2), 14, 50);
  const box = { x0: r * 1.25 + 6, x1: view.w - r * 1.25 - 6, y0: top + r * (small ? 1.3 : 1.42), y1: soilY - labelH - r * 1.0 - 2 };
  const L = { small, shelfH, headH, soilH, soilY, top, fieldH, labelH, r, box, horizon: top + fieldH * 0.13, w: view.w, h: view.h };

  const cw = view.w / SPECIES.length;
  L.cards = SPECIES.map((sp, i) => ({ id: sp.id, x: i * cw + (small ? 1.5 : 4), y: small ? 2 : 5, w: cw - (small ? 3 : 8), h: shelfH - (small ? 6 : 13) }));

  L.lens = small ? { x: 27, y: soilY + 20, r: 18 } : { x: 72, y: soilY + 54, r: 45 };
  const N = {};
  for (const [id, [u, v]] of w.field) {
    N[id] = id === "vikhuan" ? { id, ...L.lens } : { id, x: lerp(box.x0, box.x1, u / 100), y: lerp(box.y0, box.y1, v / 100), r };
  }
  // keep animals apart whatever positions were saved, on whatever screen
  const animals = Object.values(N).filter(n => n.id !== "vikhuan");
  const gapX = r * (small ? 2.9 : 3.3), gapY = r * 2 + labelH + (small ? 11 : 24);
  for (let round = 0; round < 24; round++) {
    let moved = false;
    for (let i = 0; i < animals.length; i++) for (let j = i + 1; j < animals.length; j++) {
      const a = animals[i], b = animals[j];
      const dx = b.x - a.x || 0.01, dy = b.y - a.y || 0.01;
      const ox = gapX - Math.abs(dx), oy = gapY - Math.abs(dy);
      if (ox <= 0.5 || oy <= 0.5) continue;
      moved = true;
      if (ox / gapX < oy / gapY) { a.x -= (Math.sign(dx) * ox) / 2; b.x += (Math.sign(dx) * ox) / 2; }
      else { a.y -= (Math.sign(dy) * oy) / 2; b.y += (Math.sign(dy) * oy) / 2; }
      for (const n of [a, b]) { n.x = clamp(n.x, box.x0, box.x1); n.y = clamp(n.y, box.y0, box.y1); }
    }
    if (!moved) break;
  }
  L.nodes = N;
  L.links = w.links.map(([f, t]) => ({ f, t, path: route(L, N[f], N[t]) }));
  return L;
}

/** Is a point on an animal or its name plate? */
const covers = (L, n, x, y, pad) =>
  (x - n.x) ** 2 + (y - n.y) ** 2 < (n.r + pad) ** 2 ||
  (n.id !== "vikhuan" && Math.abs(x - n.x) < n.r * 1.15 + pad && y > n.y && y < n.y + n.r + L.labelH + pad);

const bezier = (a, c, b, t) => ({ x: (1 - t) ** 2 * a.x + 2 * t * (1 - t) * c.x + t * t * b.x, y: (1 - t) ** 2 * a.y + 2 * t * (1 - t) * c.y + t * t * b.y });
/**
 * A gently curved arrow from one animal to another, bent whichever way passes the fewest animals.
 * Towards the decomposers it ends on the ground, where the remains fall; a trail in the soil does the rest.
 */
function route(L, a, b) {
  const soilward = b.id === "vikhuan";
  const ends = soilward ? [0.04, 0.12, 0.25, 0.4, 0.6].map(k => ({ id: b.id, x: clamp(lerp(a.x, b.x, k), 8, L.w - 8), y: L.soilY + 3, r: 0 })) : [b];
  let best = null;
  for (const end of ends) {
    const len = Math.hypot(end.x - a.x, end.y - a.y) || 1;
    const nx = -(end.y - a.y) / len, ny = (end.x - a.x) / len;
    for (const k of [0.1, -0.1, 0.26, -0.26, 0.44, -0.44, 0.64, -0.64, 0.9, -0.9]) {
      const c = { x: (a.x + end.x) / 2 + nx * len * k, y: (a.y + end.y) / 2 + ny * len * k };
      let cost = Math.abs(k) * 5 + (soilward ? len / L.fieldH : 0);
      for (let i = 1; i < 16; i++) {
        const p = bezier(a, c, end, i / 16);
        if (p.x < 4 || p.x > L.w - 4 || p.y < L.top + 2) cost += 4;
        if (p.y > L.soilY + 4 && a.id !== "vikhuan") cost += 4;
        for (const o of Object.values(L.nodes)) if (o.id !== a.id && o.id !== b.id && covers(L, o, p.x, p.y, L.small ? 3 : 7)) cost += 3;
      }
      if (!best || cost < best.cost - 1e-6) best = { c, end, cost };
    }
  }
  const pts = [];
  for (let i = 0; i <= 48; i++) pts.push(bezier(a, best.c, best.end, i / 48));
  let i0 = 0, i1 = 48;
  while (i0 < 47 && covers(L, a, pts[i0].x, pts[i0].y, 2)) i0++;
  while (i1 > i0 + 1 && covers(L, best.end, pts[i1].x, pts[i1].y, L.small ? 2 : 4)) i1--;
  return pts.slice(i0, i1 + 1);
}

function strokeArrow(ctx, pts, { color, width, head, casing = "rgba(255,255,255,.9)", dash = null, alpha = 1 }) {
  if (pts.length < 2) return;
  const tip = pts.at(-1);
  let k = pts.length - 2;
  while (k > 0 && Math.hypot(tip.x - pts[k].x, tip.y - pts[k].y) < head) k--;
  const back = pts[k];
  const a = Math.atan2(tip.y - back.y, tip.x - back.x);
  const shaft = pts.slice(0, k + 1);
  if (shaft.length === 1) shaft.push({ x: lerp(shaft[0].x, tip.x, 0.4), y: lerp(shaft[0].y, tip.y, 0.4) });
  const trace = () => { ctx.beginPath(); shaft.forEach((p, i) => (i ? ctx.lineTo(p.x, p.y) : ctx.moveTo(p.x, p.y))); };
  const tri = grow => {
    ctx.beginPath();
    ctx.moveTo(tip.x + Math.cos(a) * grow, tip.y + Math.sin(a) * grow);
    for (const s of [-1, 1]) ctx.lineTo(tip.x - Math.cos(a + s * 0.5) * (head + grow), tip.y - Math.sin(a + s * 0.5) * (head + grow));
    ctx.closePath(); ctx.fill();
  };
  ctx.save();
  ctx.globalAlpha *= alpha;
  ctx.lineCap = ctx.lineJoin = "round";
  if (casing) { ctx.strokeStyle = ctx.fillStyle = casing; ctx.lineWidth = width + (width > 3 ? 4 : 2.6); trace(); ctx.stroke(); tri(width > 3 ? 3 : 2); }
  ctx.strokeStyle = ctx.fillStyle = color; ctx.lineWidth = width;
  if (dash) ctx.setLineDash(dash);
  trace(); ctx.stroke(); ctx.setLineDash([]); tri(0);
  ctx.restore();
}

/** The buttons drawn on the soil, for the phase the meadow is in. */
function buttons(s, L, w) {
  const run = s._run && !s._run.over;
  const [, k, count] = chosenChain(s, w);
  let two;
  if (s._asking) two = [{ name: "nobody", text: "Không loài nào" }, { name: "skip", text: "Bỏ qua, xem luôn", icon: "play" }];
  else if (run) two = [{ name: "clock", text: "" }, { name: "fast", text: s._fast ? "Đang tua nhanh" : "Tua nhanh", icon: "play" }];
  else if (s.pyr) two = [{ name: "chain", text: count > 1 ? `Chuỗi ${k + 1}/${count}: đổi` : count ? "Chỉ có 1 chuỗi" : "Chưa có chuỗi", off: count < 2 }, { name: "meadow", text: "Về đồng cỏ", main: true }];
  else two = [
    { name: "tower", text: "Tháp năng lượng", icon: "tower", off: !count },
    s.done ? { name: "rewind", text: "Về đầu mùa", main: true } : { name: "run", text: "Cho mùa trôi qua", icon: "play", main: true, off: !w.present.size },
  ];
  const x0 = L.small ? 56 : Math.max(L.w - 452, 380), gap = L.small ? 6 : 14;
  const wide = (L.w - x0 - (L.small ? 7 : 16) - gap) / 2;
  return two.map((b, i) => ({ ...b, x: x0 + i * (wide + gap), y: L.soilY + (L.small ? 6 : 34), w: wide, h: L.small ? 29 : 50 }));
}

const nodeAt = (L, p, not, pad = 1.25) => {
  let best = null, near = Infinity;
  for (const n of Object.values(L.nodes)) {
    const d = Math.hypot(p.x - n.x, p.y - n.y - (n.id === "vikhuan" ? 0 : L.labelH * 0.3)) / n.r;
    if (n.id !== not && d < Math.max(pad, 20 / n.r) && d < near) best = n, near = d;
  }
  return best;
};
const cross = path => path[Math.floor(path.length / 2)];
const linkAt = (L, p) => L.links.find(l => l.path.some(q => Math.hypot(q.x - p.x, q.y - p.y) < (L.small ? 9 : 11)));

/** The tower: one step per trophic level of the chosen chain, equal shrink per step = logarithmic widths. */
function tower(s, L, chain) {
  const W = L.small ? L.w * 0.53 : Math.min(430, L.w * 0.5);
  const cx = L.small ? W / 2 + 8 : L.w * 0.47;
  const H = Math.min(L.small ? 52 : 88, (L.fieldH - (L.small ? 6 : 16)) / Math.max(1, chain.length));
  return chain.map((id, i) => {
    const width = W * (1 - (i * Math.log10(100 / s.efficiency)) / 6);
    return { id, k: i + 1, w: width, x: cx - width / 2, y: L.soilY - H * (i + 1), h: H, cx, W };
  });
}

// ---------- what the learner does ----------
const say = (s, text, tone = "info", secs = 6) => { s._msg = { text, tone, t: secs }; };
const settle = s => { s._run = null; s._fast = false; s._asking = false; s._verdict = null; s._new = null; s._sel = null; };
/** After any change to the meadow: the old result no longer holds, and a finished mission gives way to the next. */
function edited(s, api) {
  settle(s);
  s._bad = null;
  s.chain = 0; // the web has changed: look at its longest chain again
  const won = parseWon(s.won);
  if (won.has(s.mission)) s.mission = nextMission(won);
  api.sync();
}

function putIn(s, api, id, at) {
  const back = web(s).removed.has(id);
  const isNew = place(s, id, at);
  if (!isNew) {
    api.emit("species-moved", { species: id }, "action");
    return;
  }
  s.sp = id;
  edited(s, api);
  (s._pop ??= {})[id] = 0;
  if (back) say(s, `${byId[id].name} trở lại, các mũi tên cũ cũng trở lại.`, "good", 4);
  else if (id === "vikhuan") say(s, "Vi khuẩn phân giải biến xác và chất thải thành chất khoáng cho cỏ dùng lại.", "good", 6);
  else s._msg = null;
  api.emit("species-placed", { species: id, count: web(s).present.size }, "action");
}
function takeOut(s, api, id) {
  const how = take(s, id);
  if (!how) return;
  s.sp = id;
  edited(s, api);
  if (how === "removed") say(s, `Đã lấy ${lower(id)} ra khỏi đồng cỏ. Loài nào sẽ gặp khó khăn?`, "info", 6);
  api.emit("species-removed", { species: id, linked: how === "removed" ? 1 : 0 }, "action");
}
function link(s, api, from, to) {
  const verdict = addLink(s, from, to);
  s.from = from; s.to = to;
  if (!verdict.ok) {
    const back = isBackwards(from, to) && verdict.reason !== "removed" && verdict.reason !== "absent";
    s._bad = { from, to, back, t: 0 };
    s._sel = null;
    say(s, whyNot(verdict.reason, from, to), "bad", 9);
    api.sync();
    api.emit("link-rejected", { from, to, reason: back ? "backwards" : verdict.reason }, "action");
    return;
  }
  s._bad = null;
  edited(s, api);
  s._glow = { from, to, t: 0 };
  say(s, to === "vikhuan" ? `Đúng! Xác và chất thải của ${lower(from)} (và của mọi loài) được vi khuẩn phân giải.` : `Đúng! ${byId[to].name} ăn ${lower(from)}: năng lượng đi từ ${lower(from)} sang ${lower(to)}.`, "good", 5);
  api.sync();
  api.emit("link-added", { from, to }, "action");
}
function unlink(s, api, from, to) {
  if (!removeLink(s, from, to)) return;
  edited(s, api);
  say(s, `Đã xóa mũi tên ${lower(from)} → ${lower(to)}.`, "info", 4);
  api.sync();
  api.emit("link-removed", { from, to }, "action");
}
const canRun = s => !(s._run && !s._run.over) && web(s).present.size > 0;
function begin(s, api) {
  if (!canRun(s)) return;
  const guess = s.guess;
  rewind(s);
  settle(s);
  s.guess = guess;
  s.pyr = false;
  s._bad = s._msg = null;
  s._run = startSeason(s);
  s._run.gone = {};
  s._seen ??= new Set();
  s._run.fresh = !s._seen.has(signature(s));
  api.sync();
}
function finish(s, api) {
  const run = s._run;
  run.over = true;
  run.sig = signature(s);
  s._seen.add(run.sig);
  s.done = true;
  s._fast = false;
  const out = outcomes(run);
  const count = change => out.filter(o => o.change === change).length;
  api.emit("season-ended", { species: out.length, survivors: out.length - count("lost"), lost: count("lost"), up: count("up"), down: count("down"), removed: run.w.removed.size }, "result");
  if (s.guess !== "none") {
    const right = guessRight(s, run.w);
    s._verdict = { right, fresh: run.fresh };
    // knowing the answer already is not a prediction
    if (right && run.fresh) api.emit("prediction-correct", { lost: count("lost") }, "goal");
  }
  checkMissions(s, api, ["survive", "resist", "domino"]);
  api.sync();
}
/** Only what the learner has just done may finish a mission: never a season or a tower restored from the host. */
function checkMissions(s, api, ids) {
  const won = parseWon(s.won);
  for (const id of ids) {
    if (won.has(id) || !missionMet(s, id)) continue;
    won.add(id);
    s.won = [...won].join(",");
    s.mission = id;
    s._new = id;
    s._party = 0;
    api.emit("mission-done", { mission: MISSION_IDS.indexOf(id) + 1 }, "goal");
  }
}
function report(s, api) {
  const [chain] = chosenChain(s);
  if (s.pyr && chain.length) {
    api.emit("pyramid", { levels: chain.length, topEnergy: Number(energyAt(chain.length, s.efficiency).toPrecision(6)), efficiency: s.efficiency }, "result");
  }
  api.sync();
}
function showTower(s, api, on) {
  s.pyr = on && chosenChain(s)[0].length > 0;
  s._msg = null; s._sel = null; s._bad = null; s._asking = false;
  if (s.pyr) { report(s, api); checkMissions(s, api, ["tower"]); api.sync(); }
  else {
    const won = parseWon(s.won);
    s._new = null;
    if (won.has(s.mission)) s.mission = nextMission(won);
    api.sync();
  }
}
function nextChain(s, api) {
  const [, k, count] = chosenChain(s);
  s.chain = count ? (k + 1) % count : 0;
  report(s, api);
  checkMissions(s, api, ["tower"]);
  api.sync();
}

const PRESS = {
  nobody(s, api) { s.guess = "nobody"; api.emit("param", { key: "guess", value: "nobody" }, "param"); begin(s, api); },
  skip: begin,
  fast(s) { s._fast = true; },
  clock() {},
  chain: nextChain,
  meadow(s, api) { showTower(s, api, false); api.emit("param", { key: "pyr", value: false }, "param"); },
  tower(s, api) { showTower(s, api, true); api.emit("param", { key: "pyr", value: s.pyr }, "param"); },
  rewind(s, api) { rewind(s); s._msg = null; edited(s, api); api.emit("season-rewound", {}, "action"); },
  run(s, api) {
    // guess before you see, unless this very meadow has been run before
    if (s.guess === "none" && !s._seen?.has(signature(s))) { s._asking = true; s._sel = s._msg = s._bad = null; api.sync(); }
    else begin(s, api);
  },
};

// ---------- what the scene says ----------
function coach(s, w) {
  if (!w.present.has("co") && !w.removed.has("co")) return "Đồng cỏ chưa có cỏ! Kéo cỏ vào trước: chuỗi thức ăn bắt đầu từ sinh vật sản xuất.";
  if (w.removed.size) return `Vắng ${[...w.removed].map(lower).join(", ")}. Cho mùa trôi qua để xem điều gì xảy ra.`;
  for (const id of w.present) {
    if (byId[id].role !== "consumer" || w.foods(id).length) continue;
    const prey = DIET[id].filter(f => w.present.has(f));
    if (!prey.length) return `${byId[id].name} chưa có thức ăn. Thả thêm con mồi của ${lower(id)} vào đồng cỏ.`;
    return s.links === initialState().links
      ? `${byId[id].name} đang đói! Kéo từ ${lower(prey[0])} (bị ăn) sang ${lower(id)} (loài ăn nó) để nối mũi tên.`
      : `${byId[id].name} đang đói! Con nào bị ${lower(id)} ăn? Kéo từ con đó sang ${lower(id)}.`;
  }
  if (!w.present.has("vikhuan")) return "Ai dọn xác và lá khô? Kéo vi khuẩn phân giải thả xuống đất.";
  // everybody is fed: point at what the current mission is about
  if (s.mission === "resist") return "Nếu hết ếch, rắn còn gì để ăn? Nối thêm cho rắn, rồi kéo ếch lên kệ.";
  if (s.mission === "domino") return "Loài nào mất đi thì kéo theo nhiều loài khác nhất? Kéo loài đó lên kệ.";
  if (s.mission === "tower" && !parseWon(s.won).has("tower")) return "Nối tiếp cho chuỗi dài tới 5 bậc, rồi bấm Tháp năng lượng.";
  return w.present.size < 6 ? "Loài nào cũng có thức ăn. Thả thêm loài khác, hoặc cho mùa trôi qua." : "Loài nào cũng có thức ăn. Cho mùa trôi qua xem đồng cỏ có bền vững không!";
}
function advice(s, w) {
  const fix = rescue(w);
  if (fix) return `${byId[fix[1]].name} còn ăn được ${lower(fix[0])}: thử nối thêm ${lower(fix[0])} → ${lower(fix[1])}. Lưới nhiều mũi tên thì bền hơn.`;
  if (w.removed.size) return "Về đầu mùa rồi thả loài đó trở lại, hoặc lấy ra một loài khác để so sánh.";
  if (!w.collapsed.size) return "Giờ thử kéo ếch, hoặc cỏ, ra khỏi đồng cỏ rồi cho mùa trôi lại.";
  return "Về đầu mùa để nối thêm thức ăn cho loài đã mất.";
}
function towerText(s, chain) {
  if (!chain.length) return ["Chưa có chuỗi thức ăn nào bắt đầu từ cỏ. Về đồng cỏ để nối mũi tên.", ""];
  const last = chain.at(-1), e = fmt(s.efficiency, 0);
  const many = chain.find(id => levelsHeld(s, id).length > 1);
  const other = many ? levelsHeld(s, many).filter(l => l !== chain.indexOf(many) + 1) : [];
  return [
    `Cỏ có ${kJ(E0)}, ${lower(last)} chỉ nhận được ${kJ(energyAt(chain.length, s.efficiency))}: mỗi bậc chỉ chuyển lên ${e} %.`,
    many ? `Ở chuỗi này ${lower(many)} đứng bậc ${chain.indexOf(many) + 1}; trong chuỗi khác, ${lower(many)} lại đứng bậc ${other.join(", ")}.`
      : `Muốn đưa 1 kJ lên bậc ${chain.length} cần ${kJ(E0 / energyAt(chain.length, s.efficiency))} ở cỏ, nên chuỗi thức ăn thường ngắn.`,
  ];
}
const levelsHeld = (s, id) => web(s).steps[id];

function speech(s, w, L) {
  const won = parseWon(s.won);
  const n = MISSION_IDS.indexOf(s.mission) + 1;
  const goal = L.small ? SHORT_MISSION[s.mission] : MISSIONS[s.mission];
  let tag = `${won.has(s.mission) ? "✓ Xong nhiệm vụ" : "Nhiệm vụ"} ${n}: ${goal}`, tagColor = won.has(s.mission) ? "#1f8a4c" : "#5b6780";
  if (won.size === MISSION_IDS.length && !s._new) { tag = `✓ Em đã xong cả ${won.size} nhiệm vụ! Giờ thử một đồng cỏ của riêng em.`; }
  let verdict = "";
  if (s.done && !s.pyr && s._verdict) {
    verdict = s._verdict.right ? (s._verdict.fresh ? "✓ Em đoán đúng rồi!" : "✓ Đúng, em đã xem đồng cỏ này rồi.") : `Em đoán ${s.guess === "nobody" ? "không loài nào biến mất" : `${lower(s.guess)} biến mất`}: chưa đúng.`;
    if (!s._new) { tag = verdict; tagColor = s._verdict.right ? "#1f8a4c" : "#b4232a"; verdict = ""; }
    else if (L.small) tag = `${verdict} ✓ Xong nhiệm vụ ${n}!`;
  }
  const board = (text, color = INK, sub = "") => ({ tag, tagColor, text, color, sub });
  const d = s._drag;
  if (d?.moved) {
    if (d.kind === "card") return board(d.y > L.shelfH ? `Thả ${lower(d.id)} xuống ${d.id === "vikhuan" ? "đất" : "đồng cỏ"}.` : `Kéo ${lower(d.id)} xuống đồng cỏ.`);
    const over = nodeAt(L, d, d.id);
    if (over) return board(over.id === "vikhuan" ? `Xác ${lower(d.id)} được vi khuẩn phân giải?` : `${byId[d.id].name} bị ${lower(over.id)} ăn?`, ENERGY, "Thả tay để nối mũi tên.");
    if (d.y < L.shelfH) return board(`Thả ở đây để lấy ${lower(d.id)} ra khỏi đồng cỏ.`, "#b4232a");
    return board(`Ai ăn ${lower(d.id)}? Thả vào loài đó để nối. Thả chỗ trống để dời ${lower(d.id)}.`);
  }
  if (s._asking) return board("Em đoán trước: sau mùa này, loài nào biến mất? Chạm vào loài đó.", "#6d28d9");
  if (s._run && !s._run.over) return board("Mùa đang trôi qua… Loài nào đủ thức ăn, loài nào yếu dần?");
  if (s._msg) return board(s._msg.text, { good: "#1f8a4c", bad: "#b4232a", info: INK }[s._msg.tone], s._msg.tone === "bad" ? (s._bad?.back ? `Kéo lại theo mũi tên xanh: từ ${lower(s._bad.to)} sang ${lower(s._bad.from)}.` : "Mũi tên đi từ loài bị ăn đến loài ăn nó.") : coach(s, w));
  if (s.pyr) return board(...((t) => [t[0], INK, t[1]])(towerText(s, chosenChain(s, w)[0])));
  if (s._sel?.id && w.present.has(s._sel.id)) return board(about(w, s._sel.id));
  if (s._sel?.link) return board(`${byId[s._sel.link[1]].name} ${s._sel.link[1] === "vikhuan" ? "phân giải xác" : "ăn"} ${lower(s._sel.link[0])}. Chạm dấu ✕ để xóa mũi tên này.`);
  if (s.done) return board(story(s._run), s._run.w.collapsed.size ? "#b4232a" : "#1f8a4c", `${verdict} ${advice(s, w)}`.trim());
  return board(coach(s, w), INK, "Mũi tên chỉ đường đi của năng lượng: từ loài bị ăn đến loài ăn nó.");
}

/** Words fitted into at most `rows` lines. */
function fit(ctx, text, maxW, size, weight, rows, min) {
  for (; ; size -= 0.5) {
    font(ctx, size, weight);
    const lines = [""];
    for (const word of text.split(" ")) {
      const next = lines.at(-1) ? `${lines.at(-1)} ${word}` : word;
      if (ctx.measureText(next).width > maxW && lines.at(-1)) lines.push(word);
      else lines[lines.length - 1] = next;
    }
    if (lines.length <= rows || size <= min) return { lines: lines.slice(0, rows + 1), size };
  }
}

// ---------- painting ----------
const BLADES = Array.from({ length: 330 }, (_, i) => ({ u: rnd(i, 1), d: rnd(i, 2), h: 0.6 + rnd(i, 3) * 0.7, p: rnd(i, 4) }));

function meadow(ctx, L, grass, clock, sun) {
  const { w, h, horizon, soilY } = L;
  const sky = ctx.createLinearGradient(0, 0, 0, horizon);
  sky.addColorStop(0, "#9fd4f7"); sky.addColorStop(1, mix("#e8f6ff", "#ffe2b8", clamp((sun - 0.55) * 2, 0, 1)));
  ctx.fillStyle = sky; ctx.fillRect(0, 0, w, horizon + 2);
  const sx = lerp(w * 0.12, w * 0.9, sun), sy = horizon - Math.sin(Math.PI * (0.12 + sun * 0.76)) * (horizon - L.top) * 0.9 + (L.small ? 4 : 8);
  const R = L.small ? 34 : 74;
  const glow = ctx.createRadialGradient(sx, sy, 3, sx, sy, R);
  glow.addColorStop(0, "rgba(255,214,92,1)"); glow.addColorStop(0.28, "rgba(255,214,92,.95)"); glow.addColorStop(0.32, "rgba(255,221,120,.45)"); glow.addColorStop(1, "rgba(255,221,120,0)");
  ctx.fillStyle = glow; oval(ctx, sx, sy, R, R); ctx.fill();
  const g = Math.round(clamp(grass, 0, 1.6) * 25) / 25; // in steps, so that a changing field is not repainted every frame
  ctx.drawImage(picture(ctx, "land", `${g}|${horizon}`, w, soilY + 2, c => land(c, L, g)), 0, 0, w, soilY + 2);
  tufts(ctx, L, g, clock, true);
}

/** Hills, ground, flowers and the grass that stands still. */
function land(ctx, L, g) {
  const { w, horizon, soilY } = L, grass = Math.min(1, g);
  const hill = (color, base, a, b) => {
    ctx.fillStyle = color; ctx.beginPath(); ctx.moveTo(0, horizon + 4); ctx.lineTo(0, base);
    ctx.quadraticCurveTo(w * 0.22, base - a, w * 0.48, base - a * 0.1); ctx.quadraticCurveTo(w * 0.76, base - b, w, base - b * 0.3); ctx.lineTo(w, horizon + 4); ctx.closePath(); ctx.fill();
  };
  const u = L.small ? 0.42 : 1;
  hill("#b7dcc4", horizon - 4 * u, 52 * u, 40 * u);
  hill(mix("#d2c796", "#8ec98f", grass), horizon, 22 * u, 34 * u);
  // a line of trees far away
  for (let i = 0; i < 16; i++) {
    const x = (i / 15) * w + rnd(i, 7) * 30 * u, r = (7 + rnd(i, 8) * 9) * u;
    ctx.fillStyle = i % 2 ? "#6fb27a" : "#7fbf86"; oval(ctx, x, horizon - r * 0.5, r * 1.2, r); ctx.fill();
  }
  const lush = grass, ground = ctx.createLinearGradient(0, horizon, 0, soilY);
  ground.addColorStop(0, mix("#e6d6a4", "#cfe89a", lush)); ground.addColorStop(0.5, mix("#dcc68a", "#a4d468", lush)); ground.addColorStop(1, mix("#cdb072", "#7cbf4a", lush));
  ctx.fillStyle = ground; ctx.fillRect(0, horizon, w, soilY - horizon + 2);
  if (lush < 0.5) { // bare ground cracks
    ctx.strokeStyle = `rgba(140,105,55,${0.45 * (1 - lush * 2)})`; ctx.lineWidth = 1.3; ctx.beginPath();
    for (let i = 0; i < 26; i++) { const x = rnd(i, 11) * w, y = lerp(horizon + 14, soilY - 8, rnd(i, 12)); ctx.moveTo(x, y); ctx.lineTo(x + 14 * u + 6, y + 4); ctx.lineTo(x + 24 * u + 8, y - 3); ctx.moveTo(x + 14 * u + 6, y + 4); ctx.lineTo(x + 11, y + 11 * u + 3); }
    ctx.stroke();
  }
  tufts(ctx, L, g, 0, false);
  // small flowers while the meadow does well
  if (g > 0.7) for (let i = 0; i < (L.small ? 12 : 26); i++) {
    const x = rnd(i, 21) * w, y = lerp(horizon + 12, soilY - 6, rnd(i, 22)), r = lerp(1.2, 2.7, rnd(i, 22)) * (L.small ? 0.7 : 1);
    ctx.fillStyle = ["#fff", "#ffd8ec", "#fff1a8"][i % 3];
    for (let k = 0; k < 5; k++) { oval(ctx, x + Math.cos(k * 1.257) * r * 1.3, y + Math.sin(k * 1.257) * r * 1.3, r, r); ctx.fill(); }
    ctx.fillStyle = "#f2a51d"; oval(ctx, x, y, r * 0.8, r * 0.8); ctx.fill();
  }
}

/** Grass over the whole field: its height and density follow the amount of grass. Only every sixth tuft sways. */
function tufts(ctx, L, g, clock, swaying) {
  const { w, horizon, soilY } = L;
  const count = Math.round((L.small ? 150 : 330) * clamp(g * 0.72, 0, 1));
  const blades = [new Path2D(), new Path2D(), new Path2D()];
  for (let i = 0; i < count; i++) {
    if ((i % 6 === 0) !== swaying) continue;
    const b = BLADES[i], p = blades[Math.floor(i / 6) % 3], y = lerp(horizon + 6, soilY, b.d), x = b.u * w;
    const tall = lerp(5, 19, b.d) * b.h * (0.45 + 0.6 * g) * (L.small ? 0.62 : 1.15);
    const sway = Math.sin(clock * 1.5 + b.p * 6 + x * 0.01) * tall * 0.16;
    for (const s of [-0.5, 0, 0.5]) { p.moveTo(x + s * 4, y); p.quadraticCurveTo(x + s * 6, y - tall * 0.6, x + s * tall * 0.9 + sway, y - tall * (1 - Math.abs(s) * 0.5)); }
  }
  ctx.lineCap = "round"; ctx.lineWidth = L.small ? 1 : 1.7;
  ["rgba(58,140,52,.5)", "rgba(104,176,62,.65)", "rgba(190,222,110,.75)"].forEach((c, k) => { ctx.strokeStyle = c; ctx.stroke(blades[k]); });
}

/** The soil itself, its pebbles, and the dead leaves and remains that lie on it. */
function ground(ctx, L, bits) {
  const { soilY, small } = L;
  const g = ctx.createLinearGradient(0, soilY, 0, L.h);
  g.addColorStop(0, "#8f603a"); g.addColorStop(0.35, "#7a4f2e"); g.addColorStop(1, "#573620");
  ctx.fillStyle = g; ctx.fillRect(0, soilY, L.w, L.h - soilY);
  for (let i = 0; i < 46; i++) {
    ctx.fillStyle = i % 3 ? "rgba(40,22,10,.25)" : "rgba(222,190,150,.28)";
    oval(ctx, rnd(i, 31) * L.w, soilY + 10 + rnd(i, 32) * (L.soilH - 14), 1.5 + rnd(i, 33) * 3.5, 1.2 + rnd(i, 34) * 2, rnd(i, 35)); ctx.fill();
  }
  ctx.fillStyle = "#6b4426"; ctx.fillRect(0, soilY, L.w, small ? 2 : 4);
  // dead leaves and remains lying on the ground
  for (let i = 0; i < bits; i++) {
    const x = rnd(i, 41) * L.w, y = soilY - 1 + (rnd(i, 42) - 0.6) * (small ? 5 : 10), z = small ? 3 : 6;
    ctx.fillStyle = ["#a9682a", "#7d4c1f", "#c48a3c"][i % 3];
    oval(ctx, x, y, z, z * 0.42, rnd(i, 43) * 3); ctx.fill();
  }
}

function soil(ctx, L, clock, litter, bacteria, grassX) {
  const { soilY, small } = L;
  const bits = Math.round(litter * (small ? 26 : 60)), y0 = soilY - 14; // leaves lie a little above the edge of the soil
  ctx.drawImage(picture(ctx, "ground", `${bits}`, L.w, L.h - y0, c => { c.translate(0, -y0); ground(c, L, bits); }), 0, y0, L.w, L.h - y0);
  // minerals: from the bacteria through the soil to the roots of the grass
  if (bacteria > 0.05 && grassX != null) {
    const y = soilY + (small ? 3.5 : 12), n = small ? 7 : 12;
    if (!small) {
      ctx.strokeStyle = "rgba(150,226,255,.35)"; ctx.lineWidth = 2; ctx.setLineDash([2, 7]); ctx.beginPath(); ctx.moveTo(L.lens.x + 40, y + 6); ctx.lineTo(grassX - 14, y); ctx.stroke(); ctx.setLineDash([]);
    }
    for (let i = 0; i < n; i++) {
      const t = (clock * 0.16 + i / n) % 1;
      const x = t < 0.85 ? lerp(L.lens.x + L.lens.r * 0.8, grassX, t / 0.85) : grassX + (rnd(i, 51) - 0.5) * 20;
      const yy = t < 0.85 ? y + Math.sin(t * 20 + i) * 2 : lerp(y, soilY - (small ? 10 : 22), (t - 0.85) / 0.15);
      ctx.fillStyle = `rgba(158,232,255,${bacteria * (t > 0.95 ? (1 - t) * 20 : 1)})`; oval(ctx, x, yy, small ? 1.6 : 3, small ? 1.6 : 3); ctx.fill();
    }
  }
}

function plate(ctx, L, n, { text, extra = "", extraColor = INK, faded = false, ring = null, levels = [] }) {
  const size = L.small ? 9.5 : 13;
  font(ctx, size, 700);
  const w1 = ctx.measureText(text).width, w2 = extra ? ctx.measureText(` ${extra}`).width : 0;
  const pad = L.small ? 5 : 9, br = L.small ? 5 : 8, w3 = levels.length * br * 2.1;
  const w = w1 + w2 + w3 + pad * 2, h = L.labelH;
  const x = clamp(n.x - w / 2, 2, L.w - w - 2), y = n.y + n.r * 0.98 + 1;
  ctx.fillStyle = faded ? "rgba(255,255,255,.6)" : "rgba(255,255,255,.95)";
  rr(ctx, x, y, w, h, h / 2); ctx.fill();
  if (ring) { ctx.strokeStyle = ring; ctx.lineWidth = L.small ? 1.3 : 2; ctx.stroke(); }
  ctx.textAlign = "left"; ctx.textBaseline = "middle";
  ctx.fillStyle = faded ? "#7b8699" : INK; ctx.fillText(text, x + pad, y + h / 2 + 0.5);
  if (extra) { ctx.fillStyle = extraColor; ctx.fillText(` ${extra}`, x + pad + w1, y + h / 2 + 0.5); }
  // the trophic levels this species holds, one badge each
  levels.forEach((lv, i) => {
    const bx = x + pad + w1 + w2 + br * (1.5 + i * 2.1), by = y + h / 2;
    ctx.fillStyle = LEVEL[lv - 1] ?? "#7a5af8"; oval(ctx, bx, by, br, br); ctx.fill();
    ctx.fillStyle = "#fff"; ctx.textAlign = "center"; font(ctx, br * 1.45, 800); ctx.fillText(String(lv), bx, by + 0.5);
  });
}

function bubble(ctx, x, y, text, size, color) {
  font(ctx, size, 700);
  const w = ctx.measureText(text).width + size * 1.1, h = size * 1.75;
  ctx.fillStyle = "#fff"; ctx.strokeStyle = color; ctx.lineWidth = size > 11 ? 1.8 : 1.2;
  ctx.beginPath(); ctx.roundRect(x - w / 2, y - h / 2, w, h, h / 2); ctx.fill(); ctx.stroke();
  ctx.beginPath(); ctx.moveTo(x + w * 0.12, y + h / 2 - 1.5); ctx.lineTo(x + w * 0.12 + size * 0.2, y + h / 2 + size * 0.5); ctx.lineTo(x + w * 0.12 + size * 0.75, y + h / 2 - 1.5); ctx.fill();
  ctx.beginPath(); ctx.moveTo(x + w * 0.12, y + h / 2); ctx.lineTo(x + w * 0.12 + size * 0.2, y + h / 2 + size * 0.5); ctx.lineTo(x + w * 0.12 + size * 0.75, y + h / 2); ctx.stroke();
  ctx.fillStyle = color; ctx.textAlign = "center"; ctx.textBaseline = "middle"; ctx.fillText(text, x, y + 0.5);
}

function button(ctx, L, b, hot) {
  ctx.save();
  ctx.globalAlpha *= b.off ? 0.45 : 1;
  ctx.shadowColor = "rgba(20,10,0,.4)"; ctx.shadowBlur = L.small ? 3 : 8; ctx.shadowOffsetY = L.small ? 1 : 3;
  ctx.fillStyle = b.main ? shade(ctx, b.y, b.y + b.h, hot ? "#ffb238" : "#ffa31a", hot ? "#f58220" : "#ef7215") : hot ? "#fff" : "#fff8ea";
  rr(ctx, b.x, b.y, b.w, b.h, b.h * 0.36); ctx.fill();
  ctx.restore();
  const color = b.main ? "#fff" : "#4a3018", size = L.small ? 11 : 16;
  ctx.save();
  ctx.globalAlpha *= b.off ? 0.55 : 1;
  font(ctx, size, 700); ctx.textAlign = "left"; ctx.textBaseline = "middle";
  const icon = b.icon ? size * 1.25 : 0, tw = ctx.measureText(b.text).width;
  const x = b.x + (b.w - tw - icon) / 2, y = b.y + b.h / 2;
  ctx.fillStyle = color;
  if (b.icon === "play") { ctx.beginPath(); ctx.moveTo(x, y - size * 0.42); ctx.lineTo(x + size * 0.75, y); ctx.lineTo(x, y + size * 0.42); ctx.fill(); }
  if (b.icon === "tower") for (let i = 0; i < 3; i++) ctx.fillRect(x + i * size * 0.16, y + size * (0.16 - i * 0.32), size * (0.9 - i * 0.32), size * 0.25);
  ctx.fillText(b.text, x + icon, y + 0.5);
  ctx.restore();
}

function drawTower(ctx, s, L, chain, clock, m) {
  const steps = tower(s, L, chain);
  const e = s.efficiency;
  ctx.save();
  ctx.globalAlpha = m;
  ctx.fillStyle = "rgba(246,250,238,.72)"; ctx.fillRect(0, L.top - 2, L.w, L.soilY - L.top + 2);
  steps.forEach((b, i) => {
    const rise = ease(clamp(m * 1.6 - i * 0.12, 0, 1));
    const y = b.y + (1 - rise) * 24, d = L.small ? 4 : 9;
    ctx.globalAlpha = m * rise;
    const c = LEVEL[i];
    ctx.fillStyle = mix(c, "#ffffff", 0.45); // the lit top of the step
    ctx.beginPath(); ctx.moveTo(b.x, y); ctx.lineTo(b.x + d, y - d); ctx.lineTo(b.x + b.w - d, y - d); ctx.lineTo(b.x + b.w, y); ctx.closePath(); ctx.fill();
    ctx.fillStyle = shade(ctx, y, y + b.h, mix(c, "#ffffff", 0.18), mix(c, "#1c2a10", 0.12));
    ctx.fillRect(b.x, y, b.w, b.h - 1);
    ctx.fillStyle = "rgba(255,255,255,.18)"; ctx.fillRect(b.x, y, b.w, 2);
    // the share that goes on, to scale within this step; everything else is lost on the way
    if (i < steps.length - 1) {
      const part = (b.w * e) / 100, px = b.x + b.w * 0.5 + steps[i + 1].w * 0.5 - part - (L.small ? 1 : 4);
      ctx.fillStyle = "#ffd43b"; ctx.fillRect(px, y + (L.small ? 3 : 6), Math.max(2, part), b.h - (L.small ? 5 : 10));
      if (!L.small) { ctx.fillStyle = "#5b4300"; ctx.textAlign = "center"; ctx.textBaseline = "middle"; font(ctx, 12, 800); ctx.save(); ctx.translate(px + part / 2, y + b.h / 2); if (part < 34) ctx.rotate(-Math.PI / 2); ctx.fillText(`${fmt(e, 0)} %`, 0, 0.5); ctx.restore(); }
      for (let k = 0; k < 3; k++) {
        const t = (clock * 0.5 + k / 3) % 1;
        ctx.fillStyle = `rgba(255,196,20,${Math.sin(t * Math.PI)})`; oval(ctx, px + part / 2 + Math.sin(t * 9 + k) * 2, y + 6 - t * b.h * 0.75, L.small ? 1.7 : 3.4, L.small ? 1.7 : 3.4); ctx.fill();
      }
      // heat leaving on the left
      const waves = Math.round((L.small ? 5 : 8) * (1 - e / 100));
      for (let k = 0; k < waves; k++) {
        const t = (clock * 0.32 + k / waves + i * 0.13) % 1;
        ctx.fillStyle = `rgba(229,88,40,${0.55 * Math.sin(t * Math.PI)})`;
        const z = (L.small ? 1.5 : 2.6) + t * (L.small ? 1.5 : 3.5);
        oval(ctx, b.x - t * (L.small ? 12 : 46), y + b.h * (0.25 + 0.5 * rnd(k, i)) - t * (L.small ? 12 : 26), z, z); ctx.fill();
      }
    }
    // the numbers
    const tx = b.cx + b.W / 2 + (L.small ? 6 : 22), ty = y + b.h / 2;
    ctx.textAlign = "left"; ctx.textBaseline = "middle";
    ctx.strokeStyle = "rgba(90,104,130,.4)"; ctx.lineWidth = 1; ctx.setLineDash([2, 3]); ctx.beginPath(); ctx.moveTo(b.x + b.w + 3, ty); ctx.lineTo(tx - 4, ty); ctx.stroke(); ctx.setLineDash([]);
    font(ctx, L.small ? 10 : 13, 600); ctx.fillStyle = "#44516b";
    ctx.fillText(L.small ? `Bậc ${b.k} · ${byId[b.id].name}` : `Bậc dinh dưỡng ${b.k} · ${byId[b.id].name}`, tx, ty - (L.small ? 7.5 : 13));
    font(ctx, L.small ? 13.5 : 22, 800); ctx.fillStyle = INK;
    ctx.fillText(kJ(energyAt(b.k, e)), tx, ty + (L.small ? 6.5 : 10));
  });
  ctx.globalAlpha = m;
  if (!L.small && steps.length > 1) {
    const x = 18, y0 = L.top + 26, wide = steps[0].cx - steps[0].W / 2 - 26;
    ctx.textAlign = "left"; ctx.textBaseline = "middle";
    ctx.fillStyle = "#b4381a"; font(ctx, 15, 800); ctx.fillText(`${fmt(100 - e, 0)} % còn lại`, x, y0); ctx.fillText("đi đâu?", x, y0 + 19);
    ctx.fillStyle = "#5a3326"; let y = y0 + 48;
    for (const part of ["Phần lớn: hô hấp, vận động, tỏa nhiệt", "Chất thải", "Phần không ăn hết"]) {
      ctx.fillStyle = "#e5582a"; oval(ctx, x + 4, y, 3.5, 3.5); ctx.fill();
      ctx.fillStyle = "#4a3a36";
      const f = fit(ctx, part, wide - 16, 13, 500, 3, 11);
      f.lines.forEach((l, i) => ctx.fillText(l, x + 15, y + i * 17)); y += f.lines.length * 17 + 9;
    }
  }
  ctx.restore();
  return steps;
}

function petals(ctx, L, t) {
  for (let i = 0; i < 70; i++) {
    const a = rnd(i, 61) * TAU, v = 0.25 + rnd(i, 62) * 0.75, k = 1 - Math.exp(-2.2 * t);
    const x = L.w * 0.5 + Math.cos(a) * v * k * L.w * 0.52, y = L.top + L.fieldH * 0.45 + Math.sin(a) * v * k * L.fieldH * 0.6 + t * t * 26;
    ctx.save(); ctx.translate(x, y); ctx.rotate(a + t * 4 * (rnd(i, 63) - 0.5));
    ctx.globalAlpha = clamp((3 - t) / 1.2, 0, 1); ctx.fillStyle = ["#ff7aa8", "#ffd43b", "#ffffff", "#8ce08a", "#9ad7ff"][i % 5];
    const z = L.small ? 3.4 : 6; oval(ctx, 0, 0, z, z * 0.55); ctx.fill(); ctx.restore();
  }
}

/** Where the extra animals stand around the one that carries the name; two of them = the usual amount. */
const AROUND = [[-1.12, 0.52], [1.14, 0.42], [-0.95, -0.62], [0.35, -1.12], [-0.3, -1.15]];

function draw(ctx, s, view) {
  season(s); // a state restored after its season may be drawn before the first step
  const w = web(s);
  const L = layout(s, w, view);
  const clock = s._clock ?? 0;
  const run = s._run;
  const running = run && !run.over;
  const amount = id => (run ? run.n[id] : w.present.has(id) ? 1 : 0);
  const m = ease(clamp(s._morph ?? (s.pyr ? 1 : 0), 0, 1));
  const [chain] = chosenChain(s, w);
  const d = s._drag?.moved ? s._drag : null;
  const over = d?.kind === "node" ? nodeAt(L, d, d.id) : null;
  const out = run?.over ? Object.fromEntries(outcomes(run).map(o => [o.id, o])) : {};

  const bacteria = w.present.has("vikhuan") ? amount("vikhuan") : 0;
  const progress = run ? run.t / SEASON : 0;
  meadow(ctx, L, amount("co"), clock, 0.08 + progress * 0.84);
  soil(ctx, L, clock, bacteria ? 0.14 : 0.4 + progress * 0.6, bacteria, amount("co") > 0.05 ? L.nodes.co?.x : null);

  // ---- the rest of each family: how many there are is the illustration of its amount ----
  if (m < 0.5) for (const n of Object.values(L.nodes)) {
    const { id } = n, amt = amount(id);
    if (id === "vikhuan" || w.removed.has(id)) continue;
    const weak = running && w.collapsed.has(id) ? clamp(amt, 0, 1) : 1, crowd = Math.min(AROUND.length, Math.round(amt * 2));
    for (let k = 0; k < crowd; k++) {
      const [ax, ay] = AROUND[k];
      const hop = Math.abs(Math.sin(clock * 1.7 + k * 2 + IDS.indexOf(id))) * (id === "co" ? 0 : L.r * 0.06);
      still(ctx, id, clamp(n.x + ax * L.r, L.r * 0.4, L.w - L.r * 0.4), n.y + (ay + 0.2) * L.r - hop, L.r * 0.42, (1 - m * 2) * 0.95 * (0.4 + 0.6 * weak));
    }
  }

  // ---- arrows, under the animals ----
  const sel = s._sel, bad = s._bad;
  const width = L.small ? 2.1 : 3.6, head = L.small ? 8 : 15;
  ctx.save();
  ctx.globalAlpha = 1 - m;
  if (m < 1) for (const l of L.links) {
    const soilLink = l.t === "vikhuan";
    const ghost = w.removed.has(l.f) || w.removed.has(l.t) || (run && (run.n[l.f] <= 0 || run.n[l.t] <= 0));
    const near = !sel || sel.id === l.f || sel.id === l.t || (sel.link && sel.link[0] === l.f && sel.link[1] === l.t);
    const mine = sel?.link && sel.link[0] === l.f && sel.link[1] === l.t;
    const born = s._glow?.from === l.f && s._glow.to === l.t ? Math.max(3, Math.ceil(l.path.length * ease(clamp(s._glow.t / 0.55, 0, 1)))) : l.path.length;
    strokeArrow(ctx, l.path.slice(0, born), {
      color: ghost ? "#7d879a" : mine ? "#2f6fed" : soilLink ? "#7a4a22" : ENERGY, width: soilLink ? width * 0.7 : width, head: soilLink ? head * 0.8 : head,
      dash: ghost || soilLink ? (L.small ? [3, 4] : [6, 7]) : null, alpha: (ghost ? 0.42 : 1) * (near ? 1 : 0.28) * (d ? 0.55 : 1),
    });
    if (ghost) continue;
    if (soilLink && !L.small) { // from the ground to the bacteria
      const from = l.path.at(-1).x, y = L.soilY + 25;
      ctx.strokeStyle = "rgba(255,214,150,.6)"; ctx.lineWidth = 2.4; ctx.setLineDash([3, 8]); ctx.lineDashOffset = -clock * 16;
      ctx.beginPath(); ctx.moveTo(from, L.soilY + 8); ctx.quadraticCurveTo(from, y, from - 16, y); ctx.lineTo(L.lens.x + L.lens.r + 4, y); ctx.stroke(); ctx.setLineDash([]); ctx.lineDashOffset = 0;
    }
    const pulses = L.small ? 1 : 2;
    for (let k = 0; k < pulses; k++) { // energy on its way
      const p = l.path[Math.min(l.path.length - 1, Math.floor(((clock * (running ? 0.55 : 0.28) + k / pulses + rnd(IDS.indexOf(l.f), IDS.indexOf(l.t))) % 1) * l.path.length))];
      ctx.fillStyle = "#ffd43b"; ctx.strokeStyle = soilLink ? "#7a4a22" : ENERGY; ctx.lineWidth = 1.2; oval(ctx, p.x, p.y, width * 0.95, width * 0.95); ctx.fill(); ctx.stroke();
    }
  }
  if (sel?.link && m < 1) {
    const l = L.links.find(q => q.f === sel.link[0] && q.t === sel.link[1]);
    if (l) { const p = cross(l.path), z = L.small ? 9 : 13; ctx.fillStyle = "#fff"; oval(ctx, p.x, p.y, z, z); ctx.fill(); ctx.strokeStyle = "#e5484d"; ctx.lineWidth = 2; ctx.stroke(); const q = z * 0.38; line(ctx, [p.x - q, p.y - q, p.x + q, p.y + q], 2.4, "#e5484d"); line(ctx, [p.x + q, p.y - q, p.x - q, p.y + q], 2.4, "#e5484d"); }
  }
  // the very first arrow is shown once as a dotted hint
  if (!run && !d && m < 1 && !bad && s.links === FIRST.links && s.field === FIRST.field && !s.removed) {
    const path = route(L, L.nodes.ech, L.nodes.ran), grown = ease(clamp((clock % 2.6) / 1.5, 0, 1));
    strokeArrow(ctx, path.slice(0, Math.max(3, Math.round(path.length * Math.max(0.25, grown)))), { color: "#fff", width, head, casing: "rgba(194,65,12,.28)", dash: L.small ? [3, 5] : [6, 9], alpha: clamp((2.6 - (clock % 2.6)) * 3, 0, 1) });
  }
  // a refused arrow shakes in red; if it was only backwards, the right one shows itself
  if (bad && L.nodes[bad.from] && L.nodes[bad.to] && m < 1) {
    const shake = Math.sin(bad.t * 38) * Math.max(0, 1 - bad.t * 1.6) * 5;
    const path = route(L, L.nodes[bad.from], L.nodes[bad.to]);
    const fade = bad.back ? clamp(2 - bad.t, 0, 1) : clamp(4 - bad.t, 0, 1);
    if (fade > 0) {
      strokeArrow(ctx, path.map(p => ({ x: p.x + shake, y: p.y })), { color: "#e5484d", width, head, dash: L.small ? [4, 4] : [9, 7], alpha: fade });
      const p = cross(path), z = L.small ? 5 : 9;
      ctx.globalAlpha = (1 - m) * fade;
      for (const [c, wd] of [["#fff", L.small ? 5 : 9], ["#e5484d", L.small ? 2.6 : 4.6]]) { line(ctx, [p.x - z + shake, p.y - z, p.x + z + shake, p.y + z], wd, c); line(ctx, [p.x + z + shake, p.y - z, p.x - z + shake, p.y + z], wd, c); }
      ctx.globalAlpha = 1 - m;
    }
    if (bad.back && bad.t > 1.5) strokeArrow(ctx, route(L, L.nodes[bad.to], L.nodes[bad.from]), { color: "#1f9d6b", width, head, dash: L.small ? [3, 4] : [7, 7], alpha: 0.55 + 0.45 * Math.sin(bad.t * 5) });
  }
  ctx.restore();

  // ---- the tower of the chosen chain ----
  const steps = m > 0 ? drawTower(ctx, s, L, chain, clock, m) : [];

  // ---- animals: in the meadow, or walking to their step ----
  const nodes = Object.values(L.nodes).filter(n => n.id !== "vikhuan").sort((a, b) => a.y - b.y);
  for (const n of nodes) {
    const { id } = n;
    const step = steps.find(b => b.id === id);
    const gone = w.removed.has(id);
    const amt = amount(id);
    const lost = run && w.present.has(id) && amt <= 0;
    const lifted = d?.kind === "node" && d.id === id && !over;
    const pop = s._pop?.[id];
    const grow = pop == null ? 1 : 1 + Math.sin(Math.min(1, pop / 0.45) * Math.PI) * 0.18;
    const rs = step ? Math.min(step.h * 0.5, L.r) : L.r;
    const x = step ? lerp(n.x, step.cx, m) : n.x;
    const y = step ? lerp(n.y, step.y + step.h - rs * 0.98, m) : n.y;
    const r = lerp(L.r, rs, step ? m : 0) * grow;
    const show = step ? 1 : 1 - m; // animals outside the chosen chain step aside
    if (show <= 0.01) continue;
    const dim = sel?.id && sel.id !== id && !w.links.some(([f, t]) => (f === sel.id && t === id) || (t === sel.id && f === id)) ? 0.45 : 1;
    ctx.save();
    ctx.globalAlpha = show * dim;
    if (gone || lost) { // an empty place: remembered, but nobody there
      ctx.setLineDash(L.small ? [3, 3] : [6, 6]); ctx.lineWidth = L.small ? 1.4 : 2.2; ctx.strokeStyle = lost ? "#b4232a" : "#6b7890"; ctx.fillStyle = "rgba(255,255,255,.4)";
      oval(ctx, x, y, r * 0.95, r * 0.95); ctx.fill(); ctx.stroke(); ctx.setLineDash([]);
      still(ctx, id, x, y, r * 0.84, 0.2);
      plate(ctx, L, { ...n, x, y }, { text: byId[id].name, extra: lost ? "biến mất" : L.small ? "đã lấy" : "đã lấy ra", extraColor: lost ? "#b4232a" : "#6b7890", faded: true });
      ctx.restore();
      continue;
    }
    if (step) {
      const halo = ctx.createRadialGradient(x, y, r * 0.2, x, y, r * 1.25);
      halo.addColorStop(0, "rgba(255,255,255,.8)"); halo.addColorStop(1, "rgba(255,255,255,0)");
      ctx.save(); ctx.globalAlpha = m; ctx.beginPath(); ctx.rect(step.x, step.y, step.w, step.h - 1); ctx.clip(); ctx.fillStyle = halo; oval(ctx, x, y, r * 1.25, r * 1.25); ctx.fill(); ctx.restore();
    }
    ctx.fillStyle = "rgba(35,60,15,.24)"; oval(ctx, x, y + r * 0.92, r * 0.85, r * 0.17); if (!step || m < 0.5) ctx.fill();
    const target = over?.id === id, from = d?.id === id || s._press?.id === id;
    if (s._asking || target || from || sel?.id === id || (s._hover === id && !running && m < 0.5)) {
      ctx.fillStyle = target ? "rgba(255,212,59,.6)" : s._asking ? `rgba(246,238,255,${0.5 + 0.25 * Math.sin(clock * 5)})` : "rgba(255,255,255,.5)";
      ctx.strokeStyle = target ? "#ef7215" : s._asking ? "#7c3aed" : "#fff"; ctx.lineWidth = L.small ? 2 : 3;
      oval(ctx, x, y, r * 1.12, r * 1.12); ctx.fill(); ctx.stroke();
    }
    const weak = running && w.collapsed.has(id) ? clamp(amt, 0, 1) : 1;
    ctx.translate(x, y + r * 0.9);
    if (weak < 0.95) ctx.rotate((1 - weak) * 0.35); // weakening animals droop and fade
    ctx.scale(1, (0.72 + 0.28 * weak) * (1 + Math.sin(clock * 2.2 + n.x) * 0.012));
    creature(ctx, id, 0, -r * 0.9, r * (id === "co" ? clamp(0.72 + 0.28 * amt, 0.7, 1.14) : 1), clock, lifted ? 0.35 : 0.25 + 0.75 * weak);
    ctx.restore();
    if (m < 1) {
      ctx.save();
      ctx.globalAlpha = (1 - m) * dim;
      const o = out[id];
      const change = o?.change ?? (running ? (amt > 1.07 ? "up" : amt < 0.93 ? "down" : "same") : "same");
      const thin = id === "co" ? ["▲ dày lên", "▼ thưa đi"] : ["▲ đông lên", "▼ ít đi"];
      plate(ctx, L, { ...n, x, y }, {
        text: byId[id].name, levels: running || !w.links.length ? [] : run ? w.steps[id] : heldNow(s, id),
        extra: change === "up" ? (L.small ? "▲" : thin[0]) : change === "down" ? (L.small ? "▼" : thin[1]) : "", extraColor: change === "up" ? "#1d6fd1" : "#c2570c",
        ring: sel?.id === id ? "#2f6fed" : null,
      });
      if (!run && !d && bad?.from !== id && bad?.to !== id && byId[id].role === "consumer" && !w.foods(id).length) bubble(ctx, x + r * 0.1, y - r * 1.24 + Math.sin(clock * 3) * 2, "Đói!", L.small ? 9.5 : 14, "#d9480f");
      if (s._asking) bubble(ctx, x + r * 0.7, y - r * 1.0, "?", L.small ? 10 : 15, "#7c3aed");
      if (running && weak < 0.8) bubble(ctx, x + r * 0.1, y - r * 1.2, "hết thức ăn", L.small ? 8.5 : 12.5, "#b4232a");
      ctx.restore();
    }
  }

  // remains sink into the soil where an animal died, and the bacteria get to work
  if (run?.gone) for (const [id, at] of Object.entries(run.gone)) {
    const n = L.nodes[id], t = run.t - at;
    if (!n || id === "vikhuan" || t > 2.4) continue;
    for (let k = 0; k < 7; k++) {
      const fall = ease(clamp(t / 0.8, 0, 1)), move = bacteria ? ease(clamp((t - 0.8) / 1.4, 0, 1)) : 0;
      const x0 = n.x + (rnd(k, 71) - 0.5) * L.r * 1.3, x = lerp(x0, L.lens.x, move);
      ctx.fillStyle = k % 2 ? "#6b4423" : "#a9682a"; ctx.globalAlpha = bacteria ? 1 - move * 0.8 : clamp(2.4 - t, 0, 1);
      oval(ctx, x, lerp(n.y + L.r * 0.7, L.soilY + (L.small ? 4 : 10), fall), L.small ? 2 : 4.2, L.small ? 1.6 : 3, k); ctx.fill();
    }
    ctx.globalAlpha = 1;
  }

  // ---- decomposers under the magnifier, down in the soil ----
  const lens = L.lens, dropSoil = d?.kind === "card" && d.id === "vikhuan" && d.y > L.shelfH;
  if (w.present.has("vikhuan") && amount("vikhuan") > 0) {
    if (over?.id === "vikhuan" || sel?.id === "vikhuan") { ctx.fillStyle = "rgba(255,212,59,.75)"; oval(ctx, lens.x, lens.y, lens.r * 1.12, lens.r * 1.12); ctx.fill(); }
    creature(ctx, "vikhuan", lens.x, lens.y, lens.r * 1.08, clock);
  } else {
    ctx.setLineDash(L.small ? [3, 3] : [6, 6]); ctx.lineWidth = 2; ctx.strokeStyle = dropSoil ? "#ffd43b" : "rgba(255,240,215,.75)"; ctx.fillStyle = dropSoil ? "rgba(255,212,59,.35)" : "rgba(0,0,0,.18)";
    oval(ctx, lens.x, lens.y, lens.r * 0.92, lens.r * 0.92); ctx.fill(); ctx.stroke(); ctx.setLineDash([]);
    ctx.fillStyle = "rgba(255,240,215,.9)"; ctx.textAlign = "center"; ctx.textBaseline = "middle"; font(ctx, L.small ? 15 : 34, 700); ctx.fillText("?", lens.x, lens.y + 1);
  }
  ctx.textBaseline = "middle"; ctx.fillStyle = "#fff3dc";
  if (L.small) { ctx.textAlign = "center"; font(ctx, 8.5, 700); ctx.fillText("Vi khuẩn", lens.x + 1, L.soilY + 43.5); }
  else {
    ctx.textAlign = "left"; font(ctx, 15, 800);
    const tx = lens.x + 66, tw = L.w >= 760 ? Math.max(L.w - 452, 380) - tx - 20 : 230;
    ctx.fillText("Vi khuẩn phân giải", tx, L.soilY + 42);
    ctx.fillStyle = "rgba(255,243,220,.88)";
    const text = run && w.present.has("vikhuan") && !bacteria ? "Không còn xác để phân giải nữa."
      : !bacteria ? "Chưa có! Xác và lá khô nằm lại, đất thiếu chất khoáng."
      : s.pyr ? "Nhận xác, chất thải, phần ăn thừa từ mọi bậc nên không xếp vào bậc nào."
      : "Biến xác và chất thải của mọi loài thành chất khoáng cho cỏ.";
    const f = fit(ctx, text, tw, 13, 500, 3, 11);
    f.lines.forEach((l, i) => ctx.fillText(l, tx, L.soilY + 62 + i * 17));
  }

  // ---- buttons on the soil ----
  for (const b of buttons(s, L, w)) {
    if (b.name === "clock") {
      const h = L.small ? 9 : 14, y = b.y + b.h / 2 + (L.small ? 6 : 10);
      ctx.fillStyle = "#fff3dc"; ctx.textAlign = "left"; font(ctx, L.small ? 10 : 14, 700); ctx.fillText("Mùa đang trôi qua", b.x, y - (L.small ? 13 : 20));
      ctx.fillStyle = "rgba(0,0,0,.35)"; rr(ctx, b.x, y - h / 2, b.w, h, h / 2); ctx.fill();
      ctx.fillStyle = "#ffd43b"; rr(ctx, b.x, y - h / 2, Math.max(h, b.w * progress), h, h / 2); ctx.fill();
    } else button(ctx, L, b, s._hoverB === b.name);
  }
  ctx.textAlign = "right"; ctx.textBaseline = "alphabetic"; font(ctx, L.small ? 8 : 11); ctx.fillStyle = "rgba(255,243,220,.78)";
  ctx.fillText(
    s.pyr ? (L.small ? "Giả sử cỏ có 10.000 kJ. Bề rộng theo thang lôgarit; vàng: phần chuyển lên." : "Giả sử cỏ tích lũy 10.000 kJ. Bề rộng các bậc vẽ theo thang lôgarit; phần màu vàng đúng tỉ lệ trong từng bậc.")
      : L.small ? "Số con chỉ minh họa chiều tăng, giảm; hình không theo tỉ lệ." : "Hình không theo tỉ lệ. Số con chỉ minh họa: đúng chiều tăng hay giảm, không phải số đo thật.",
    L.w - 7, L.h - (L.small ? 4 : 9)
  );

  // ---- the arrow or the animal in the learner's hand ----
  if (d) {
    const pt = { id: "", x: d.x, y: d.y, r: over ? over.r : 1 };
    if (d.kind === "node") {
      const a = L.nodes[d.id];
      if (over) strokeArrow(ctx, route(L, a, over), { color: ENERGY, width: width * 1.25, head: head * 1.15 });
      else if (Math.hypot(d.x - a.x, d.y - a.y) > a.r * 1.3) {
        const pts = Array.from({ length: 30 }, (_, i) => bezier(a, { x: (a.x + pt.x) / 2, y: (a.y + pt.y) / 2 }, pt, i / 29)).filter(p => !covers(L, a, p.x, p.y, 2));
        strokeArrow(ctx, pts, { color: ENERGY, width, head, dash: L.small ? [4, 5] : [9, 8] });
        creature(ctx, d.id, d.x, d.y, L.r * 0.8, clock, 0.55);
      }
    } else {
      ctx.fillStyle = "rgba(20,40,10,.18)"; oval(ctx, d.x, d.y + L.r * 1.15, L.r * 0.8, L.r * 0.16); ctx.fill();
      creature(ctx, d.id, d.x, d.y - (L.small ? 8 : 6), L.r * 1.12, clock);
    }
  }

  if (s._party != null && s._party < 3) petals(ctx, L, s._party);

  // ---- shelf ----
  const back = d?.kind === "node" && d.y < L.shelfH;
  ctx.fillStyle = back ? "#ffe3df" : "#fffaf0"; ctx.fillRect(0, 0, L.w, L.shelfH);
  ctx.fillStyle = "#c79a5b"; ctx.fillRect(0, L.shelfH - (L.small ? 3 : 6), L.w, L.small ? 3 : 6);
  ctx.fillStyle = "#a57a42"; ctx.fillRect(0, L.shelfH - (L.small ? 1 : 2), L.w, L.small ? 1 : 2);
  const closed = running || s.pyr;
  for (const c of L.cards) {
    const here = w.present.has(c.id), lifted = d?.kind === "card" && d.id === c.id;
    if (!here && !closed) { ctx.fillStyle = s._hoverC === c.id ? "#fff" : "#fff3dc"; ctx.strokeStyle = "#e6c994"; ctx.lineWidth = 1.3; rr(ctx, c.x, c.y, c.w, c.h, L.small ? 7 : 12); ctx.fill(); ctx.stroke(); }
    ctx.globalAlpha = here || closed ? 0.3 : lifted ? 0.25 : 1;
    const cr = L.small ? 13.5 : 28;
    if (s._hoverC === c.id && !here && !closed) creature(ctx, c.id, c.x + c.w / 2, c.y + cr * 1.12, cr, clock); // it stirs under the pointer
    else still(ctx, c.id, c.x + c.w / 2, c.y + cr * 1.12, cr);
    ctx.globalAlpha = here || closed ? 0.5 : 1;
    const f = fit(ctx, L.small ? SHORT_NAME[c.id] ?? byId[c.id].name : byId[c.id].name, c.w - 2, L.small ? 9 : 13, 700, 1, L.small ? 7.5 : 10);
    font(ctx, f.size, 700); ctx.fillStyle = INK; ctx.textAlign = "center"; ctx.textBaseline = "middle"; ctx.fillText(f.lines.join(" "), c.x + c.w / 2, c.y + c.h - (L.small ? 5.5 : 9.5));
    ctx.globalAlpha = 1;
  }

  // ---- the board that talks to the learner ----
  const t = speech(s, w, L);
  const bx = L.small ? 4 : 12, by = L.shelfH + (L.small ? 2 : 6), bw = L.w - 2 * bx, bh = L.headH - (L.small ? 4 : 10);
  ctx.save(); ctx.shadowColor = "rgba(31,42,68,.2)"; ctx.shadowBlur = L.small ? 5 : 12; ctx.shadowOffsetY = 2;
  ctx.fillStyle = "rgba(255,255,255,.94)"; rr(ctx, bx, by, bw, bh, L.small ? 8 : 14); ctx.fill(); ctx.restore();
  const won = parseWon(s.won), star = L.small ? 4 : 7, starW = star * 2.5;
  MISSION_IDS.forEach((id, i) => {
    const cx = bx + bw - (L.small ? 8 : 18) - (MISSION_IDS.length - 1 - i) * starW, cy = by + (L.small ? 8 : 14);
    const pulse = s._new === id && s._party < 1 ? 1 + Math.sin(s._party * Math.PI) * 0.8 : 1;
    ctx.beginPath(); for (let k = 0; k < 10; k++) { const a = -Math.PI / 2 + (k * Math.PI) / 5, q = (k % 2 ? 0.45 : 1) * star * pulse; ctx.lineTo(cx + Math.cos(a) * q, cy + Math.sin(a) * q); }
    ctx.closePath(); ctx.fillStyle = won.has(id) ? "#f5b301" : "#dfe5ee"; ctx.fill();
  });
  ctx.textAlign = "left"; ctx.textBaseline = "middle";
  const tagW = bw - (L.small ? 58 : 110);
  let f = fit(ctx, t.tag, tagW, L.small ? 9.5 : 13, 700, 1, L.small ? 8 : 11);
  ctx.fillStyle = t.tagColor; ctx.fillText(f.lines.length > 1 ? `${f.lines[0]}…` : f.lines[0], bx + (L.small ? 7 : 16), by + (L.small ? 8.5 : 14.5));
  f = fit(ctx, t.text, bw - (L.small ? 12 : 32), L.small ? 12 : 18, 700, L.small ? 2 : 1, L.small ? 9.5 : 15);
  ctx.fillStyle = t.color;
  const mid = L.small ? by + 31 : t.sub && f.lines.length === 1 ? by + 37 : by + 46;
  const lh = f.size * 1.2;
  f.lines.forEach((l, i) => ctx.fillText(l, bx + (L.small ? 7 : 16), mid + (i - (f.lines.length - 1) / 2) * lh));
  if (!L.small && t.sub && f.lines.length === 1) {
    const g = fit(ctx, t.sub, bw - 32, 13, 500, 1, 11.5);
    ctx.fillStyle = "#5b6780"; ctx.fillText(g.lines.length > 1 ? `${g.lines[0]}…` : g.lines[0], bx + 16, by + 58.5);
  }
}
/** Levels a species holds by its arrows alone: the scene must not give away who will disappear. */
const heldNow = (s, id) => web({ ...s, removed: "" }).steps[id];

// ---------- panel pieces ----------
const options = SPECIES.map(sp => ({ value: sp.id, label: sp.name }));
const busy = s => !!s._run && !s._run.over;

function missionList(box, api) {
  const rows = MISSION_IDS.map((id, i) => {
    const b = document.createElement("button");
    b.type = "button";
    Object.assign(b.style, { textAlign: "left", fontSize: "13px", fontWeight: "500", lineHeight: "1.4" });
    b.addEventListener("click", () => {
      const s = api.state;
      s.mission = id;
      s._new = null;
      api.sync();
      api.emit("param", { key: "mission", value: id }, "param");
    });
    box.append(b);
    return () => {
      const s = api.state, done = parseWon(s.won).has(id), on = s.mission === id;
      b.textContent = `${done ? "✓" : `${i + 1}.`} ${MISSIONS[id]}`;
      b.setAttribute("aria-pressed", String(on));
      b.style.borderColor = on ? "var(--accent)" : "";
      b.style.background = done ? "#eaf8ef" : on ? "var(--accent-soft)" : "";
      b.style.color = done ? "#1f7a45" : "";
    };
  });
  return () => rows.forEach(f => f());
}

/** The same news as in the scene, in full, for small screens and screen readers. */
function diary(box, api) {
  const p = document.createElement("div");
  p.setAttribute("aria-live", "polite");
  Object.assign(p.style, { fontSize: "13px", lineHeight: "1.5", color: "#3d4b6b", background: "#f3f6fc", borderRadius: "12px", padding: "10px 12px" });
  box.append(p);
  return () => {
    const s = api.state, w = web(s);
    const text = [];
    if (busy(s)) text.push("Mùa đang trôi qua…");
    else if (s._msg?.tone === "bad") text.push(s._msg.text);
    else if (s.pyr && !chosenChain(s, w)[2]) text.push(towerText(s, [])[0]);
    else if (s.pyr) text.push(...towerText(s, chosenChain(s, w)[0]), `${fmt(100 - s.efficiency, 0)} % năng lượng còn lại của mỗi bậc: phần lớn tỏa nhiệt khi hô hấp và vận động, một phần theo chất thải và những phần không ăn hết. Vi khuẩn phân giải nhận xác và chất thải từ mọi bậc.`);
    else if (s.done) {
      const run = season(s);
      text.push(story(run), ...clauses(outcomes(run)).map(c => `• ${c.charAt(0).toUpperCase()}${c.slice(1)}.`), advice(s, w));
    } else text.push(coach(s, w));
    p.replaceChildren(...[...new Set(text)].filter(Boolean).map(line => { const q = document.createElement("div"); q.textContent = line; return q; }));
  };
}
/** The finished season of a state that was restored from the host has to be worked out again. */
function season(s) {
  if (s.done && !s._run) { s._run = wholeSeason(s); s._run.over = true; }
  return s._run;
}

mount({
  slug: "chuoi-thuc-an",
  version: "1.0.0",
  title: "Chuỗi, lưới thức ăn và tháp năng lượng",
  hint: "Kéo sinh vật trên kệ thả vào đồng cỏ. Kéo từ loài bị ăn sang loài ăn nó để nối mũi tên. Cho mùa trôi qua xem loài nào sống. Rồi kéo một loài lên kệ để xem đồng cỏ thiếu nó thì sao.",
  initialState,
  sanitize,
  transport: false,
  step(s, dt, api) {
    s._clock = (s._clock ?? 0) + dt;
    s._morph = clamp((s._morph ?? (s.pyr ? 1 : 0)) + (s.pyr ? dt : -dt) / 0.8, 0, 1);
    if (busy(s)) {
      for (let k = s._fast ? 4 : 1; k > 0 && !s._run.over; k--) {
        const ended = stepSeason(s._run, dt);
        for (const id of s._run.w.collapsed) if (!s._run.n[id]) s._run.gone[id] ??= s._run.t;
        if (ended) finish(s, api);
      }
    } else season(s);
    if (s._msg && (s._msg.t -= dt) <= 0) { s._msg = null; api.sync(); }
    if (s._bad && (s._bad.t += dt) > 7) s._bad = null;
    if (s._glow && (s._glow.t += dt) > 0.6) s._glow = null;
    if (s._party != null) s._party += dt;
    for (const id in s._pop) s._pop[id] += dt;
  },
  controls: [
    { type: "heading", label: "Nhiệm vụ" },
    { type: "custom", render: missionList },
    { type: "heading", label: "Chuyện trong đồng cỏ" },
    { type: "custom", render: diary },
    {
      type: "select", key: "guess", label: "Em đoán: sau mùa này loài nào biến mất?",
      options: [{ value: "none", label: "(chưa đoán)" }, { value: "nobody", label: "Không loài nào" }, ...options],
      disabled: s => busy(s) || s.done, onChange: s => { s._asking = false; },
    },
    { type: "button", label: "Cho mùa trôi qua", primary: true, visible: s => !s.done, disabled: s => !canRun(s), action: begin },
    { type: "button", label: "Về đầu mùa", primary: true, visible: s => s.done, action: PRESS.rewind },
    { type: "heading", label: "Thả vào, lấy ra không cần kéo" },
    { type: "select", key: "sp", label: "Sinh vật", options },
    { type: "button", label: "Thả vào đồng cỏ", visible: s => !web(s).present.has(s.sp), disabled: busy, action: (s, api) => { showTower(s, api, false); putIn(s, api, s.sp, web(s).field.get(s.sp) ?? HOME[s.sp]); } },
    { type: "button", label: "Lấy ra khỏi đồng cỏ", visible: s => web(s).present.has(s.sp), disabled: busy, action: (s, api) => { showTower(s, api, false); takeOut(s, api, s.sp); } },
    { type: "heading", label: "Nối mũi tên không cần kéo" },
    { type: "select", key: "from", label: "Loài bị ăn (gốc mũi tên)", options },
    { type: "select", key: "to", label: "Loài ăn nó (đầu mũi tên)", options },
    { type: "button", label: "Nối mũi tên", visible: s => !hasLink(s, s.from, s.to), disabled: busy, action: (s, api) => { showTower(s, api, false); link(s, api, s.from, s.to); } },
    { type: "button", label: "Xóa mũi tên này", visible: s => hasLink(s, s.from, s.to), disabled: busy, action: (s, api) => { showTower(s, api, false); unlink(s, api, s.from, s.to); } },
    { type: "heading", label: "Tháp năng lượng" },
    { type: "checkbox", key: "pyr", label: "Xếp chuỗi thức ăn thành tháp", disabled: s => busy(s) || !chosenChain(s)[2], onChange: (s, api) => showTower(s, api, s.pyr) },
    { type: "button", label: "Xem chuỗi thức ăn khác", visible: s => s.pyr && chosenChain(s)[2] > 1, action: nextChain },
    { type: "slider", key: "efficiency", label: "Hiệu suất sinh thái e", min: RANGE.efficiency[0], max: RANGE.efficiency[1], step: 1, unit: "%", digits: 0, visible: s => s.pyr, onCommit: report },
    { type: "heading", label: "Làm lại" },
    {
      type: "button", label: "Dọn trống đồng cỏ", disabled: s => busy(s) || !web(s).field.size,
      action(s, api) { Object.assign(s, { field: "", links: "", removed: "", pyr: false }); rewind(s); s._msg = s._bad = null; edited(s, api); api.emit("field-cleared", {}, "action"); },
    },
  ],
  readouts: [
    { label: "Loài trong đồng cỏ", value: s => fmt(web(s).present.size, 0) },
    { label: "Số chuỗi thức ăn", value: s => fmt(chosenChain(s)[2], 0) },
    { label: "Chuỗi đang xem", value: s => chosenChain(s)[0].map(id => byId[id].name).join(" → ") || "–" },
    { label: "Năng lượng ở bậc cao nhất của chuỗi", value: s => { const [c] = chosenChain(s); return c.length ? kJ(energyAt(c.length, s.efficiency)) : "–"; } },
  ],
  pointer: {
    down(p, s, api, view) {
      const w = web(s), L = layout(s, w, view);
      const b = buttons(s, L, w).find(q => inBox(p, q, 2));
      s._press = null;
      if (b) { if (!b.off) s._press = { button: b.name }; return !b.off; }
      if (busy(s) || s.pyr) return false;
      const card = L.cards.find(c => inBox(p, c));
      if (card) {
        if (w.present.has(card.id)) { say(s, `${byId[card.id].name} đang ở trong đồng cỏ rồi. Kéo ${lower(card.id)} từ đồng cỏ lên đây để lấy ra.`, "info", 5); return true; }
        s._drag = { kind: "card", id: card.id, x: p.x, y: p.y, sx: p.x, sy: p.y, moved: false };
        return true;
      }
      if (s._sel?.link) {
        const l = L.links.find(q => q.f === s._sel.link[0] && q.t === s._sel.link[1]);
        if (l && Math.hypot(p.x - cross(l.path).x, p.y - cross(l.path).y) < 17) { s._press = { cut: s._sel.link }; return true; }
      }
      const n = nodeAt(L, p, null, 1.15);
      if (n && w.present.has(n.id)) { s._drag = { kind: "node", id: n.id, x: p.x, y: p.y, sx: p.x, sy: p.y, moved: false }; s._press = { id: n.id }; return true; }
      const l = n ? null : linkAt(L, p);
      s._sel = l ? { link: [l.f, l.t] } : null;
      if (l) { s._msg = null; s.from = l.f; s.to = l.t; s._press = {}; return true; }
      return false;
    },
    move(p, s) {
      const d = s._drag;
      if (!d) return;
      d.x = p.x; d.y = p.y;
      if (Math.hypot(p.x - d.sx, p.y - d.sy) > 8) { d.moved = true; s._asking = false; s._sel = null; }
    },
    up(p, s, api, view) {
      const d = s._drag, press = s._press;
      s._drag = s._press = null;
      const w = web(s), L = layout(s, w, view);
      if (press?.button) { if (buttons(s, L, w).some(b => b.name === press.button && inBox(p, b, 6))) PRESS[press.button](s, api); return; }
      if (press?.cut) return unlink(s, api, ...press.cut);
      if (!d) return;
      if (d.kind === "card") {
        if (!d.moved) return putIn(s, api, d.id, w.field.get(d.id) ?? HOME[d.id]); // a tap sends it to its usual place
        if (p.y < L.shelfH || p.y > L.h || p.x < 0 || p.x > L.w) return; // back to the shelf
        return putIn(s, api, d.id, spot(L, p));
      }
      if (!d.moved) {
        if (s._asking) { s.guess = d.id; api.emit("param", { key: "guess", value: d.id }, "param"); return begin(s, api); }
        s._sel = s._sel?.id === d.id ? null : { id: d.id };
        s._msg = null;
        s.sp = d.id;
        api.emit("param", { key: "sp", value: d.id }, "param");
        return;
      }
      const target = nodeAt(L, p, d.id);
      if (target) return w.removed.has(target.id) ? say(s, whyNot("removed", d.id, target.id), "bad", 5) : link(s, api, d.id, target.id);
      if (p.y < L.shelfH) return takeOut(s, api, d.id);
      if (d.id !== "vikhuan" && p.x >= 0 && p.x <= L.w && p.y <= L.h) putIn(s, api, d.id, spot(L, p));
    },
    hover(p, s, api, view) {
      const w = web(s), L = layout(s, w, view);
      s._hoverB = buttons(s, L, w).find(b => !b.off && b.name !== "clock" && inBox(p, b))?.name;
      s._hoverC = L.cards.find(c => inBox(p, c) && !w.present.has(c.id))?.id;
      const n = busy(s) || s.pyr ? null : nodeAt(L, p, null, 1.1);
      s._hover = n && w.present.has(n.id) ? n.id : null;
      const canvas = document.querySelector(".stage canvas");
      const live = !busy(s) && !s.pyr;
      canvas.style.cursor = s._hoverB || (live && !s._hover && !s._hoverC && linkAt(L, p)) ? "pointer" : live && (s._hover || s._hoverC) ? "grab" : "default";
    },
  },
  draw,
});

/** Screen point → position saved in the state (percent of the field). */
function spot(L, p) {
  const { x0, x1, y0, y1 } = L.box;
  return [clamp(((p.x - x0) / (x1 - x0)) * 100, 0, 100), clamp(((p.y - y0) / Math.max(1, y1 - y0)) * 100, 0, 100)];
}
