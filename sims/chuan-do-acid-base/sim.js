import { mount, fmt, clamp } from "../../kit/v1/kit.js";
import {
  DROP, BURETTE, SAMPLES, RANGE, INDICATORS, INDICATOR_ORDER, WATER, MISSIONS, MISSION_ORDER, FALL,
  initialState, acidOf, titrant, secret, equivalenceVolume, pHAt, volumeAt, pH, onTarget, foundConcentration, relativeError,
  addTitrant, newFlask, loadSample, endTitration, solutionColor, tapZone, flowRate, TAP_CLOSED, TAP_STREAM,
  createFlow, tick, launch, mixAll, parcelVolume, streakSeconds, equivalenceSide, verdict, missionMet, missionFits, startMission, nextSample, restore,
} from "./model.js";

const FONT = 'system-ui, -apple-system, "Segoe UI", Roboto, sans-serif';
const TAU = Math.PI * 2;
const INK = "#1c2b3a";
const rgba = (c, a = 1) => `rgba(${c.map(Math.round).join(",")},${a})`;
const blend = (a, b, t) => a.map((v, i) => v + (b[i] - v) * t);
const fixed = (n, digits) => n.toFixed(digits).replace(".", ",").replace("-", "−");
const signed = (n, digits) => (n > 0 ? "+" : "") + fixed(n, digits);
// Every digit a calculator gives for the reading, so the learner's own division agrees with the screen.
const molar = c => `${Math.abs(c * 1e5 - Math.round(c * 1e5)) < 1e-6 ? "=" : "≈"} ${fmt(c, 5)} M`;
const errorText = e => (Math.abs(e) < 0.05 ? "sai số dưới 0,1 %" : `sai số ≈ ${signed(e, 1)} %`);
const mL = v => `${fixed(v, 2)} mL`;
const easeOut = t => 1 - (1 - clamp(t, 0, 1)) ** 3;
const rnd = (a, b) => { const v = Math.sin(a * 12.9898 + b * 78.233) * 43758.5453; return v - Math.floor(v); };
const rr = (ctx, x, y, w, h, r) => { ctx.beginPath(); ctx.roundRect(x, y, w, h, r); };
const inRect = (p, r, pad = 0) => !!r && p.x >= r.x - pad && p.x <= r.x + r.w + pad && p.y >= r.y - pad && p.y <= r.y + r.h + pad;

const STOCK = { phenolphthalein: "#eef3f8", methylOrange: "#f59a2f", litmus: "#8a5cc0" }; // what the bottle holds
const TRIM = { phenolphthalein: "#d6428c", methylOrange: "#d97a10", litmus: "#5a55b8" };
const GUESS_TEXT = { none: "(chưa đoán)", below: "pH dưới 7", equal: "pH bằng 7", above: "pH trên 7" };

/** Text at x, y; shrinks to fit maxW when given. */
function text(ctx, str, x, y, { size = 13, color = INK, align = "left", weight = 400, maxW = 0 } = {}) {
  ctx.font = `${weight} ${size}px ${FONT}`;
  if (maxW > 0) {
    const w = ctx.measureText(str).width;
    if (w > maxW) ctx.font = `${weight} ${Math.max(8, (size * maxW) / w)}px ${FONT}`;
  }
  ctx.fillStyle = color;
  ctx.textAlign = align;
  ctx.textBaseline = "middle";
  ctx.fillText(str, x, y);
}

/** Lines of `str` no wider than maxW at the font already set on ctx. */
function wrap(ctx, str, maxW) {
  const lines = [];
  let line = "";
  for (const word of str.split(" ")) {
    const next = line ? `${line} ${word}` : word;
    if (line && ctx.measureText(next).width > maxW) { lines.push(line); line = word; } else line = next;
  }
  if (line) lines.push(line);
  return lines;
}

/** Wrapped text, shrunk until it fits in maxLines. Returns the number of lines drawn. */
function paragraph(ctx, str, x, y, { size, color = INK, align = "left", weight = 400, maxW, maxLines, lineH }) {
  let lines;
  for (;; size -= 0.5) {
    ctx.font = `${weight} ${size}px ${FONT}`;
    lines = wrap(ctx, str, maxW);
    if (lines.length <= maxLines || size <= 8.5) break;
  }
  ctx.fillStyle = color; ctx.textAlign = align; ctx.textBaseline = "middle";
  lines.forEach((l, i) => ctx.fillText(l, x, y + i * lineH));
  return lines.length;
}

// ---------- where everything is ----------
function geo(view) {
  const { w, h } = view;
  const small = w < 600 || h < 480;
  const u = small ? clamp(Math.min(w / 360, h / 385), 0.86, 1.3) : clamp(Math.min(w / 880, h / 750), 0.8, 1.25);
  const head = (small ? 47 : 72) * u;
  const cx = small ? 47 * u : clamp(w * 0.185, 132 * u, 190 * u);
  const fh = (small ? 80 : 150) * u;
  const fw = (small ? 86 : 164) * u;
  const plateH = (small ? 9 : 24) * u;
  const base = h - (small ? 28 : 58) * u - plateH;
  const rod = cx - (small ? 39 : 64) * u;
  const px0 = Math.min(rod, cx - fw / 2) - (small ? 3 : 14) * u;
  const plate = { x: px0, y: base, w: cx + fw / 2 + (small ? 4 : 14) * u - px0, h: plateH };
  const mouth = base - fh;
  const tip = mouth - (small ? 5 : 8) * u;
  const pivot = { x: cx + (small ? 15 : 28) * u, y: tip - (small ? 36 : 62) * u };
  const y0 = head + (small ? 21 : 34) * u;
  const y50 = pivot.y - (small ? 15 : 25) * u;
  const lens = { r: (small ? 27 : 50) * u, x: cx + (small ? 58 : 99) * u };
  const rx = cx + (small ? 95 : 168) * u;
  const edge = (small ? 5 : 14) * u;
  const meter = { x: rx, y: head + (small ? 1 : 4) * u, w: w - rx - edge };
  meter.h = h * (small ? 0.66 : 0.645) - meter.y;
  const plot = {
    x0: meter.x + (small ? 20 : 40) * u, x1: meter.x + meter.w - (small ? 9 : 18) * u,
    y0: meter.y + (small ? 34 : 60) * u, y1: meter.y + meter.h - (small ? 24 : 40) * u,
  };
  const below = meter.y + meter.h + (small ? 5 : 10) * u;
  const button = { x: rx, y: below, w: meter.w, h: (small ? 31 : 42) * u };
  const foot = (small ? 11 : 20) * u;
  const shelf = { x: rx, y: button.y + button.h + (small ? 4 : 10) * u, w: meter.w };
  shelf.h = h - foot - shelf.y;
  const share = small ? [0.38, 0.35, 0.27] : [1 / 3, 1 / 3, 1 / 3];
  let bx = shelf.x;
  const nameH = (small ? 25 : 44) * u;
  const k = Math.min((shelf.h - nameH - 2 * u) / 104, (shelf.w * Math.min(...share) - 6) / 56);
  const bottles = INDICATOR_ORDER.map((id, i) => {
    const cell = { id, x: bx, y: shelf.y, w: shelf.w * share[i], h: shelf.h, k };
    bx += cell.w;
    cell.nx = cell.x + cell.w / 2;
    cell.ny = shelf.y + shelf.h - nameH - 104 * cell.k;
    return cell;
  });
  const card = { x: rx, y: below, w: meter.w, h: h - foot - below };
  const bh = (small ? 31 : 40) * u;
  const half = (card.w - (small ? 18 : 40) * u) / 2;
  const cardButtons = [0, 1].map(i => ({
    x: card.x + (small ? 6 : 14) * u + i * (half + (small ? 6 : 12) * u), y: card.y + card.h - bh - (small ? 5 : 12) * u, w: half, h: bh,
  }));
  const pw = plot.x1 - plot.x0;
  const cw = Math.min((pw - 16 * u) / 3, 128 * u);
  const chipH = (small ? 31 : 38) * u;
  const mid = (plot.x0 + plot.x1) / 2;
  const chips = ["below", "equal", "above"].map((id, i) => ({
    id, x: mid + (i - 1.5) * cw + 3 * u, y: plot.y0 + (plot.y1 - plot.y0) * 0.56, w: cw - 6 * u, h: chipH,
  }));
  const sw = (small ? 34 : 46) * u;
  const toggle = { x: meter.x + meter.w - sw - (small ? 8 : 16) * u, y: meter.y + (small ? 8 : 16) * u, w: sw, h: (small ? 17 : 22) * u };
  return {
    small, u, w, h, head, cx, fh, fw, rod, plate, plateH, base, mouth, tip, pivot, y0, y50, lens, rx, meter, plot, button, shelf, bottles, card, cardButtons, chips, toggle,
    lever: (small ? 38 : 60) * u, arc: (small ? 46 : 77) * u, nw: fw * (small ? 0.16 : 0.145),
    levelY: v => y0 + ((y50 - y0) * v) / BURETTE,
    // illustrative: a real flask this size would show a thinner layer
    surface: v => base - fh * 0.68 * (0.36 + (0.56 * v) / 75),
  };
}
let G = null; // geometry of the last frame, for animations started from the panel

/** Half-width of the flask at height y. */
function flaskHalf(g, y) {
  const shoulder = g.mouth + g.fh * 0.27;
  if (y <= shoulder) return g.nw;
  return g.nw + (g.fw / 2 - g.nw) * clamp((y - shoulder) / (g.base - shoulder), 0, 1);
}

// ---------- things that move but are not part of the saved state ----------
const axisFor = s => {
  const v = titrant(s);
  const need = s.ended ? Math.max(v, equivalenceVolume(s) * 1.9) : v > 26 ? v + 4 : 30;
  return clamp(Math.ceil(need / 10) * 10, 30, BURETTE);
};
function bench(s) {
  s._b ??= {
    ...createFlow(s), rgb: null, dye: s.indicator === "none" ? 0 : 1, dyeTo: s.indicator === "none" ? 0 : 1, dyeDrops: [],
    agit: 0, fx: 0, vx: 0, tilt: 0, vt: 0, auto: 0, spin: 0, xmax: axisFor(s), rings: [], pour: null, fly: null, run: 0, enter: 1, card: s.ended ? 1 : 0,
  };
  return s._b;
}
const say = (s, msg, seconds = 4) => { s._msg = { msg, until: (s._clock ?? 0) + seconds }; };

/** The flask and burette were just replaced in the state: start its animations over. */
function fresh(s) {
  s._b = null;
  s._msg = null;
  bench(s).enter = 0;
}

function startPour(s, id, from) {
  const b = bench(s);
  s.indicator = id;
  b.dye = b.dyeTo = 0;
  b.pour = { id, t: 0, n: 0, from };
}

/** Report one spell of adding base, when it has stopped. */
function flushRun(s, api, b) {
  if (b.run <= 0) return;
  const amount = Math.round(b.run * 100) / 100;
  b.run = 0;
  api.emit("add-titrant", { amount, volume: titrant(s), pH: Math.round(pH(s) * 100) / 100 }, "action");
}

function oneDrop(s, api) {
  const b = bench(s);
  const got = addTitrant(s, DROP);
  if (got <= 0) return;
  launch(b, got);
  b.run += got;
  b.idle = 0;
}

function finish(s, api) {
  if (s.ended || titrant(s) <= 0) return;
  const b = bench(s);
  mixAll(s, b);
  flushRun(s, api, b);
  const r = endTitration(s);
  for (const k of Object.keys(r)) r[k] = Math.round(r[k] * 1000) / 1000;
  s._msg = null;
  api.emit("titration-ended", {
    ...r, found: Math.round(foundConcentration(s) * 1e5) / 1e5, actual: s.ca, errorPercent: Math.round(relativeError(s) * 1e4) / 100,
    acid: s.acid === "weak" ? 2 : 1, indicator: INDICATOR_ORDER.indexOf(s.indicator) + 1,
  }, "result");
  const won = (s._won ??= {});
  const flask = `${s.acid} ${s.ca} ${s.va} ${s.cb}`;
  if (onTarget(s) && !won[flask]) {
    won[flask] = true;
    api.emit("end-point-hit", { volumeAdded: r.volumeAdded, equivalenceVolume: r.equivalenceVolume, error: r.error }, "goal");
  }
  if (s.mission !== "none" && !won[s.mission] && missionMet(s)) {
    won[s.mission] = true;
    api.emit("mission-done", { mission: MISSION_ORDER.indexOf(s.mission) }, "goal");
  }
  if (s.guess !== "none" && s.guess === equivalenceSide(s) && !won[`guess ${s.acid}`]) {
    won[`guess ${s.acid}`] = true;
    api.emit("prediction-correct", { acid: s.acid === "weak" ? 2 : 1, pH: Math.round(pHAt(s, equivalenceVolume(s)) * 100) / 100 }, "goal");
  }
  api.sync();
}

function again(s, api) {
  newFlask(s);
  fresh(s);
  api.sync();
  api.emit("refill", {}, "action");
}
const nextMission = s => MISSION_ORDER[MISSION_ORDER.indexOf(s.mission) + 1];
/** Second button of the result card: on to the next mission when this one is done, otherwise another sample. */
const goesOn = s => missionMet(s) && nextMission(s) !== undefined;
function another(s, api) {
  if (goesOn(s)) {
    startMission(s, nextMission(s));
    fresh(s);
    api.sync();
    api.emit("param", { key: "mission", value: s.mission }, "param");
  } else {
    nextSample(s);
    fresh(s);
    api.sync();
    api.emit("new-sample", { sample: s.sample }, "action");
  }
}
function setGuess(s, api, id) {
  s.guess = s.guess === id ? "none" : id;
  api.sync();
  api.emit("param", { key: "guess", value: s.guess }, "param");
}
function toggleKey(s, api, key) {
  s[key] = !s[key];
  api.sync();
  api.emit("param", { key, value: s[key] }, "param");
}

/** A setting of the glassware changed: what is in the flask no longer matches it. */
const refit = s => {
  if (s.added > 0 || s.ended) { newFlask(s); fresh(s); }
};
const reload = s => {
  if (s.source === "known") s.ca = 0.1; // do not hand over the mystery concentration
  loadSample(s);
  s.guess = "none";
  if (!missionFits(s)) s.mission = "none";
  fresh(s);
};

// ---------- what the learner is told ----------
function title(s) {
  const { formula } = acidOf(s);
  if (s.ended) return verdict(s).title;
  if (s.mission === "trap") return `Vì sao methyl da cam cho kết quả sai với ${formula}?`;
  if (s.source === "known") return `${formula} ${fmt(s.ca, 2)} M: cần bao nhiêu mL NaOH để phản ứng hết?`;
  return `Mẫu ${formula} số ${s.sample} có nồng độ bao nhiêu?`;
}
function coach(s, b) {
  if (s.ended) return verdict(s).why;
  if (s._msg && s._msg.until > (s._clock ?? 0)) return s._msg.msg;
  const v = titrant(s);
  if (s._drag?.type === "bottle") return `Thả lọ ${INDICATORS[s._drag.id].name.toLowerCase()} vào miệng bình tam giác để nhỏ 3 giọt.`;
  if (s.indicator === "none") {
    return v <= 0
      ? {
          strong: "Bước 1: kéo một lọ chất chỉ thị thả vào miệng bình tam giác. Cần sai số không quá 1 %.",
          weak: "Bước 1: chọn chất chỉ thị hợp với acid yếu, kéo thả vào miệng bình. Cần sai số không quá 1 %.",
          trap: "Bước 1: lần này kéo methyl da cam vào bình. Chốt số đọc ngay khi cả bình vừa sang hẳn màu vàng.",
        }[s.mission] ?? "Bước 1: kéo một lọ chất chỉ thị thả vào miệng bình tam giác."
      : "Bình chưa có chất chỉ thị nên sẽ không đổi màu, dù acid còn hay đã hết.";
  }
  if (v <= 0 && tapZone(s.tap) === "closed") return "Bước 2: kéo cần khóa xanh xuống để NaOH chảy. Mở ít thì nhỏ giọt, mở nhiều thì thành dòng.";
  const now = solutionColor(s, b.mixed);
  const last = INDICATORS[s.indicator].names[2];
  if (now.t >= 1 || (now.t > 0 && s.indicator === "phenolphthalein")) return `Cả bình đã sang màu ${now.name}, lắc không mất màu. Khóa lại rồi chốt số đọc.`;
  if (now.t > 0) return `Cả bình đang ở màu ${now.name}, chưa sang hẳn màu ${last}. Nhỏ tiếp từng chút một và lắc đều.`;
  if (streakSeconds(s, b.mixed) > 1.8) return `Vệt ${last} lâu tan hẳn: sắp đổi màu rồi! Nhỏ từng giọt và lắc đều.`;
  if (tapZone(s.tap) === "stream") return `Đang chảy thành dòng: nhanh nhưng dễ quá tay. Để ý vệt ${last} trong bình.`;
  if (v <= 0) return "Giọt NaOH đầu tiên sắp rơi. Để ý màu ở chỗ giọt chạm mặt nước.";
  if (streaked(b)) return `Vệt ${last} là chỗ NaOH chưa lan đều. Nắm bình kéo qua lại để lắc cho tan.`;
  return `Vệt ${last} tan hết: trong bình vẫn còn acid. Nhỏ tiếp${v > 1 ? "" : ", mở khóa nhiều hơn cũng được"}.`;
}
const streaked = b => b.plumes.some(p => p.look?.a > 0.25);

// ---------- drawing: room, glassware ----------
function drawRoom(ctx, g) {
  const { w, h, u } = g;
  const back = g.base - g.fh * 0.42; // far edge of the bench
  const wall = ctx.createLinearGradient(0, 0, 0, back);
  wall.addColorStop(0, "#e3eff1"); wall.addColorStop(1, "#cfe0e2");
  ctx.fillStyle = wall;
  ctx.fillRect(0, 0, w, back);
  const tile = 62 * u;
  ctx.lineWidth = 2;
  for (const [color, d] of [["rgba(120,150,155,.16)", 1.5], ["rgba(255,255,255,.75)", 0]]) {
    ctx.strokeStyle = color;
    ctx.beginPath();
    for (let y = back; y > 0; y -= tile) { ctx.moveTo(0, y + d); ctx.lineTo(w, y + d); }
    for (let x = tile * 0.4; x < w; x += tile) { ctx.moveTo(x + d, 0); ctx.lineTo(x + d, back); }
    ctx.stroke();
  }
  // daylight from a window on the left
  ctx.fillStyle = "rgba(255,255,255,.30)";
  for (const [a, b] of [[0.02, 0.2], [0.24, 0.42]]) {
    ctx.beginPath(); ctx.moveTo(w * a, 0); ctx.lineTo(w * b, 0); ctx.lineTo(w * (b + 0.2), back); ctx.lineTo(w * (a + 0.2), back); ctx.closePath(); ctx.fill();
  }
  const top = ctx.createLinearGradient(0, back, 0, h);
  top.addColorStop(0, "#4d6a78"); top.addColorStop(0.1, "#3f5b69"); top.addColorStop(1, "#2b414e");
  ctx.fillStyle = top;
  ctx.fillRect(0, back, w, h - back);
  ctx.fillStyle = "rgba(255,255,255,.35)";
  ctx.fillRect(0, back, w, 2);
}

function drawStand(ctx, s, g) {
  const { u, cx, small, rod } = g;
  const rw = (small ? 4 : 8) * u;
  const x0 = g.plate.x, x1 = x0 + g.plate.w;
  // shadow on the bench, then the rod
  ctx.fillStyle = "rgba(10,25,35,.28)";
  ctx.beginPath(); ctx.ellipse((x0 + x1) / 2 + 6 * u, g.base + g.plateH + 1, (x1 - x0) * 0.56, 7 * u, 0, 0, TAU); ctx.fill();
  const steel = ctx.createLinearGradient(rod - rw / 2, 0, rod + rw / 2, 0);
  steel.addColorStop(0, "#8b98a3"); steel.addColorStop(0.4, "#eef3f6"); steel.addColorStop(1, "#77848f");
  ctx.fillStyle = steel;
  rr(ctx, rod - rw / 2, g.head + 6 * u, rw, g.base - g.head, rw / 2); ctx.fill();
  // clamp
  const cy = g.levelY(small ? 25 : 7.5);
  ctx.fillStyle = "#5b6975";
  rr(ctx, rod - rw, cy - 5 * u, cx - rod + rw, (small ? 4 : 8) * u, 3 * u); ctx.fill();
  ctx.fillStyle = "#3b4853";
  rr(ctx, rod - rw * 1.3, cy - 9 * u, rw * 2.6, (small ? 11 : 17) * u, 3 * u); ctx.fill();
  // base plate: a magnetic stirrer with a white top
  const box = ctx.createLinearGradient(0, g.base, 0, g.base + g.plateH);
  box.addColorStop(0, "#f7fafb"); box.addColorStop(0.28, "#e6edf0"); box.addColorStop(0.3, "#8d9ba6"); box.addColorStop(1, "#66747f");
  ctx.fillStyle = box;
  rr(ctx, x0, g.base - 2 * u, x1 - x0, g.plateH + 2 * u, 4 * u); ctx.fill();
  const on = s.stirrer;
  const ly = g.base + g.plateH * 0.66;
  ctx.fillStyle = on ? "#4be08c" : "#44515b";
  ctx.beginPath(); ctx.arc(x1 - (small ? 7 : 15) * u, ly, (small ? 2 : 4) * u, 0, TAU); ctx.fill();
  if (!small) text(ctx, `Máy khuấy từ: ${on ? "đang bật" : "tắt"}`, x0 + 12 * u, ly + 0.5, { size: 11.5 * u, color: "#fff", weight: 600 });
}

function flaskPath(ctx, g, x, inset = 0) {
  const { mouth, base, fh, u } = g;
  const nw = g.nw - inset, half = g.fw / 2 - inset;
  const shoulder = mouth + fh * 0.27, bottom = base - inset, r = 13 * u;
  ctx.beginPath();
  ctx.moveTo(x - nw, mouth);
  ctx.lineTo(x - nw, shoulder - 6 * u);
  ctx.quadraticCurveTo(x - nw, shoulder, x - nw - 4 * u, shoulder + 7 * u);
  ctx.lineTo(x - half + r * 0.35, bottom - r);
  ctx.quadraticCurveTo(x - half, bottom, x - half + r, bottom);
  ctx.lineTo(x + half - r, bottom);
  ctx.quadraticCurveTo(x + half, bottom, x + half - r * 0.35, bottom - r);
  ctx.lineTo(x + nw + 4 * u, shoulder + 7 * u);
  ctx.quadraticCurveTo(x + nw, shoulder, x + nw, shoulder - 6 * u);
  ctx.lineTo(x + nw, mouth);
}

function drawFlask(ctx, s, g, b, x) {
  const { u, small } = g;
  const clock = s._clock ?? 0;
  const vol = s.va + b.mixed;
  const surf = g.surface(vol);
  const hw = flaskHalf(g, surf);
  const tilt = clamp(b.tilt, -0.2, 0.2);
  const rgb = b.rgb ?? WATER;

  ctx.save();
  flaskPath(ctx, g, x);
  ctx.closePath();
  ctx.fillStyle = "rgba(255,255,255,.34)";
  ctx.fill();
  ctx.restore();

  ctx.save();
  flaskPath(ctx, g, x, 2 * u);
  ctx.closePath();
  ctx.clip();
  // liquid with a sloshing surface
  const wave = Math.min(3.2 * u, b.agit * 3.4 * u);
  ctx.beginPath();
  ctx.moveTo(x - g.fw, g.base + 4);
  for (let k = 0; k <= 36; k++) {
    const q = (k / 36) * 2 - 1;
    ctx.lineTo(x + q * hw * 1.15, surf + q * hw * tilt + Math.sin(q * 5 + clock * 17) * wave + (s.stirrer ? Math.exp(-((q * 2.7) ** 2)) * 7 * u : 0));
  }
  ctx.lineTo(x + g.fw, g.base + 4);
  ctx.closePath();
  const deep = ctx.createLinearGradient(0, surf, 0, g.base);
  deep.addColorStop(0, rgba(blend(rgb, [255, 255, 255], 0.22), 0.82));
  deep.addColorStop(1, rgba(blend(rgb, [70, 110, 140], 0.13), 0.92));
  ctx.fillStyle = deep;
  ctx.fill();
  ctx.clip();
  // colour streaks of drops that have not spread yet
  const R = g.fw / 2, depth = g.base - surf;
  for (const p of b.plumes) {
    if (!p.look || p.look.a < 0.02) continue;
    const grown = Math.cbrt(clamp(p.w / vol, 0, 1));
    const r = R * (0.075 + 1.05 * grown);
    const px = x + (rnd(p.id, 1) - 0.5) * R * 0.35 + Math.sin(b.spin * 1.3 + p.id) * R * 0.3 * Math.min(1, b.agit * 1.4) * (1 - grown);
    const py = surf + Math.min(depth * 0.62, 4 * u + depth * (0.18 + 0.75 * grown));
    for (let k = 0; k < 4; k++) {
      const a = b.spin + p.id + k * 1.7 + clock * 0.5;
      const qx = px + Math.cos(a) * r * 0.5, qy = py + Math.sin(a) * r * 0.24, qr = r * (0.62 + 0.3 * rnd(p.id, k + 5));
      const glow = ctx.createRadialGradient(qx, qy, 0, qx, qy, qr);
      glow.addColorStop(0, rgba(p.look.rgb, 0.85 * p.look.a)); glow.addColorStop(0.55, rgba(p.look.rgb, 0.45 * p.look.a)); glow.addColorStop(1, rgba(p.look.rgb, 0));
      ctx.fillStyle = glow;
      ctx.beginPath(); ctx.ellipse(qx, qy, qr, qr * 0.8, 0, 0, TAU); ctx.fill();
    }
  }
  // the drops of indicator spreading
  if (b.dye < b.dyeTo - 0.03 && s.indicator !== "phenolphthalein") {
    const c = solutionColor(s, b.mixed).rgb;
    const glow = ctx.createRadialGradient(x, surf + depth * 0.3, 0, x, surf + depth * 0.3, R * (0.25 + 0.7 * b.dye));
    glow.addColorStop(0, rgba(c, 0.75)); glow.addColorStop(1, rgba(c, 0));
    ctx.fillStyle = glow;
    ctx.fillRect(x - R, surf, 2 * R, depth);
  }
  if (s.stirrer) { // the stirring bar
    ctx.fillStyle = "#f6f9fb"; ctx.strokeStyle = "rgba(40,60,75,.5)"; ctx.lineWidth = 1;
    const L = Math.abs(Math.cos(b.spin * 2)) * R * 0.34 + 4 * u;
    rr(ctx, x - L, g.base - 9 * u, 2 * L, 6 * u, 3 * u); ctx.fill(); ctx.stroke();
  }
  // surface line and rings where drops land
  ctx.strokeStyle = "rgba(255,255,255,.75)"; ctx.lineWidth = 1.6 * u;
  ctx.beginPath(); ctx.moveTo(x - hw, surf - hw * tilt); ctx.lineTo(x + hw, surf + hw * tilt); ctx.stroke();
  for (const t of b.rings) {
    ctx.strokeStyle = `rgba(255,255,255,${0.9 * (1 - t)})`; ctx.lineWidth = 1.4 * u;
    ctx.beginPath(); ctx.ellipse(x, surf, (4 + 30 * t) * u, (1 + 5 * t) * u, 0, 0, TAU); ctx.stroke();
  }
  ctx.restore();

  // glass
  ctx.lineJoin = "round"; ctx.lineCap = "round";
  flaskPath(ctx, g, x);
  ctx.strokeStyle = s._drag?.type === "flask" || s._hover === "flask" ? "#2f6fed" : "rgba(70,95,112,.85)";
  ctx.lineWidth = (small ? 1.8 : 3) * u;
  ctx.stroke();
  ctx.strokeStyle = "rgba(70,95,112,.9)"; ctx.lineWidth = (small ? 3 : 5) * u;
  ctx.beginPath(); ctx.moveTo(x - g.nw - 3 * u, g.mouth); ctx.lineTo(x - g.nw + 1 * u, g.mouth); ctx.moveTo(x + g.nw - 1 * u, g.mouth); ctx.lineTo(x + g.nw + 3 * u, g.mouth); ctx.stroke();
  ctx.strokeStyle = "rgba(255,255,255,.85)"; ctx.lineWidth = (small ? 2 : 4) * u;
  const hy = g.mouth + g.fh * 0.42;
  ctx.beginPath(); ctx.moveTo(x - flaskHalf(g, hy) + 8 * u, hy); ctx.lineTo(x - flaskHalf(g, g.base - 26 * u) + 10 * u, g.base - 26 * u); ctx.stroke();
}

/** Position of the pour or the return flight of a bottle: nozzle x, y and tilt. */
function bottlePose(g, b, id) {
  const home = g.bottles.find(c => c.id === id);
  const at = { x: g.cx + g.nw * 0.45, y: g.mouth - 9 * g.u, th: -2.45 };
  const mix = (p, q, t) => ({ x: p.x + (q.x - p.x) * t, y: p.y + (q.y - p.y) * t, th: p.th + (q.th - p.th) * t });
  const rest = { x: home.nx, y: home.ny, th: 0 };
  if (b.pour?.id === id) return mix(b.pour.from ?? rest, at, easeOut(b.pour.t / 0.3));
  if (b.fly?.id === id) return mix(b.fly.from ?? at, rest, easeOut(b.fly.t / 0.4));
  return rest;
}

/** Dropper bottle. (x, y) is the tip of the nozzle, th the tilt, k px per design unit (56 × 104). */
function drawBottle(ctx, id, x, y, k, th = 0, lifted = false) {
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(th);
  ctx.scale(k, k);
  if (lifted) { ctx.shadowColor = "rgba(10,25,35,.4)"; ctx.shadowBlur = 16; ctx.shadowOffsetY = 8; }
  ctx.fillStyle = "#f4f7f9"; ctx.strokeStyle = "rgba(60,80,95,.65)"; ctx.lineWidth = 1.6;
  ctx.beginPath(); ctx.moveTo(-3, 0); ctx.lineTo(3, 0); ctx.lineTo(8, 18); ctx.lineTo(-8, 18); ctx.closePath(); ctx.fill(); ctx.stroke();
  ctx.fillStyle = TRIM[id];
  rr(ctx, -14, 17, 28, 12, 3); ctx.fill();
  const body = () => { ctx.beginPath(); ctx.moveTo(-13, 29); ctx.lineTo(13, 29); ctx.quadraticCurveTo(26, 32, 26, 46); ctx.lineTo(26, 97); ctx.quadraticCurveTo(26, 104, 19, 104); ctx.lineTo(-19, 104); ctx.quadraticCurveTo(-26, 104, -26, 97); ctx.lineTo(-26, 46); ctx.quadraticCurveTo(-26, 32, -13, 29); ctx.closePath(); };
  body();
  ctx.fillStyle = "rgba(255,255,255,.85)"; ctx.fill();
  ctx.shadowColor = "transparent";
  ctx.save(); body(); ctx.clip();
  ctx.fillStyle = STOCK[id]; ctx.fillRect(-26, 44, 52, 62);
  ctx.restore();
  body(); ctx.strokeStyle = "rgba(60,80,95,.7)"; ctx.lineWidth = 1.8; ctx.stroke();
  // label: the two colours it shows, low pH on the left
  const { colors } = INDICATORS[id];
  ctx.fillStyle = "#fff"; ctx.fillRect(-25, 56, 50, 34);
  ctx.fillStyle = rgba(colors[0]); ctx.fillRect(-21, 61, 21, 24);
  ctx.fillStyle = rgba(colors[1]); ctx.fillRect(0, 61, 21, 24);
  ctx.strokeStyle = "rgba(60,80,95,.35)"; ctx.lineWidth = 1; ctx.strokeRect(-21, 61, 42, 24);
  ctx.strokeStyle = "rgba(255,255,255,.85)"; ctx.lineWidth = 3; ctx.lineCap = "round";
  ctx.beginPath(); ctx.moveTo(-20, 42); ctx.lineTo(-20, 52); ctx.stroke();
  ctx.restore();
}

function drawBurette(ctx, s, g, b, x) {
  const { u, cx, small } = g;
  const v = titrant(s);
  const tw = (small ? 13 : 20) * u;
  const level = g.levelY(v);
  const zone = tapZone(s.tap);
  text(ctx, `NaOH ${fixed(s.cb, 2)} M`, cx, g.y0 - (small ? 15 : 24) * u, { size: (small ? 10.5 : 14) * u, weight: 700, align: "center", color: "#1d4fae" });
  // tube
  const topY = g.y0 - (small ? 8 : 13) * u, botY = g.y50 + (small ? 5 : 9) * u;
  ctx.fillStyle = "rgba(255,255,255,.62)";
  ctx.fillRect(cx - tw / 2, topY, tw, botY - topY);
  const naoh = ctx.createLinearGradient(cx - tw / 2, 0, cx + tw / 2, 0);
  naoh.addColorStop(0, "#9cc7ee"); naoh.addColorStop(0.45, "#cfe6fa"); naoh.addColorStop(1, "#8fbce6");
  ctx.fillStyle = naoh;
  ctx.fillRect(cx - tw / 2, level, tw, botY - level);
  ctx.strokeStyle = "rgba(60,85,105,.85)"; ctx.lineWidth = (small ? 1.3 : 2) * u;
  ctx.beginPath(); ctx.moveTo(cx - tw / 2, topY); ctx.lineTo(cx - tw / 2, botY); ctx.lineTo(cx - 4 * u, botY + (small ? 5 : 8) * u);
  ctx.moveTo(cx + tw / 2, topY); ctx.lineTo(cx + tw / 2, botY); ctx.lineTo(cx + 4 * u, botY + (small ? 5 : 8) * u); ctx.stroke();
  // scale: 0 at the top, reads the volume delivered
  ctx.strokeStyle = "#33506a"; ctx.lineWidth = 1;
  ctx.beginPath();
  for (let m = 0; m <= BURETTE; m += small ? 5 : 1) {
    const L = m % 10 === 0 ? 0.62 : m % 5 === 0 ? 0.45 : 0.26;
    ctx.moveTo(cx - tw / 2, g.levelY(m)); ctx.lineTo(cx - tw / 2 + tw * L, g.levelY(m));
  }
  ctx.stroke();
  for (let m = 0; m <= BURETTE; m += 10) text(ctx, String(m), cx - tw / 2 - 4 * u, g.levelY(m), { size: (small ? 9 : 12) * u, align: "right", color: "#33506a", weight: 600 });
  ctx.strokeStyle = "#1d4fae"; ctx.lineWidth = 2 * u;
  ctx.beginPath(); ctx.moveTo(cx - tw / 2, level - 1.5 * u); ctx.quadraticCurveTo(cx, level + 1.5 * u, cx + tw / 2, level - 1.5 * u); ctx.stroke();

  // tap: barrel, tip, arc scale, lever
  const py = g.pivot.y, px = g.pivot.x;
  ctx.fillStyle = "#dfe8ee"; ctx.strokeStyle = "rgba(60,85,105,.85)"; ctx.lineWidth = (small ? 1.2 : 1.8) * u;
  rr(ctx, cx - (small ? 7 : 12) * u, py - (small ? 6 : 10) * u, px - cx + (small ? 7 : 12) * u, (small ? 12 : 20) * u, 4 * u); ctx.fill(); ctx.stroke();
  const tq = (small ? 2.4 : 4) * u, te = (small ? 1.4 : 2.2) * u;
  ctx.fillStyle = "#cfe6fa";
  ctx.beginPath(); ctx.moveTo(cx - tq, py + (small ? 6 : 10) * u); ctx.lineTo(cx + tq, py + (small ? 6 : 10) * u); ctx.lineTo(cx + te, g.tip); ctx.lineTo(cx - te, g.tip); ctx.closePath(); ctx.fill(); ctx.stroke();

  const hot = s._drag?.type === "tap" || s._hover === "tap";
  const arcs = [[0, TAP_CLOSED, "#7a8894"], [TAP_CLOSED, TAP_STREAM, "#39a2e0"], [TAP_STREAM, 1, "#1d4fae"]];
  ctx.lineCap = "butt";
  for (const [a, e, color] of arcs) {
    ctx.strokeStyle = color; ctx.globalAlpha = hot ? 1 : 0.72; ctx.lineWidth = (small ? 4 : 6) * u;
    ctx.beginPath(); ctx.arc(px, py, g.arc, (a * Math.PI) / 2, (e * Math.PI) / 2); ctx.stroke();
  }
  ctx.globalAlpha = 1;
  const lab = (t, str, z, align, dx = 0, dy = 0) => {
    const a = (t * Math.PI) / 2, R = g.arc + (small ? 5 : 9) * u;
    const size = (small ? 9.5 : 12.5) * u;
    ctx.font = `${zone === z ? 800 : 600} ${size}px ${FONT}`;
    ctx.lineWidth = 3 * u; ctx.strokeStyle = "rgba(226,238,240,.9)"; ctx.lineJoin = "round"; ctx.textAlign = align; ctx.textBaseline = "middle";
    const lx = px + Math.cos(a) * R + dx, ly = py + Math.sin(a) * R + dy;
    ctx.strokeText(str, lx, ly);
    ctx.fillStyle = zone === z ? "#0f3f9a" : "#42586a"; ctx.fillText(str, lx, ly);
  };
  lab(0, "đóng", "closed", "left", -2 * u, -5 * u);
  lab(0.36, "giọt", "drip", "left");
  lab(0.8, "dòng", "stream", "left", 0, (small ? 2 : 4) * u);
  const a = (clamp(s.tap, 0, 1) * Math.PI) / 2;
  ctx.save();
  ctx.translate(px, py); ctx.rotate(a);
  ctx.shadowColor = "rgba(10,30,50,.35)"; ctx.shadowBlur = 6 * u; ctx.shadowOffsetY = 2 * u;
  const lw = (small ? 9 : 14) * u;
  const blue = ctx.createLinearGradient(0, -lw / 2, 0, lw / 2);
  blue.addColorStop(0, hot ? "#6aa2ff" : "#4b8bf5"); blue.addColorStop(1, "#1f55c4");
  ctx.fillStyle = blue;
  rr(ctx, -lw * 0.9, -lw / 2, g.lever + lw * 0.9, lw, lw / 2); ctx.fill();
  ctx.shadowColor = "transparent";
  ctx.fillStyle = "#fff"; ctx.beginPath(); ctx.arc(g.lever - lw * 0.55, 0, lw * 0.3, 0, TAU); ctx.fill();
  ctx.fillStyle = "#16429c"; ctx.beginPath(); ctx.arc(0, 0, lw * 0.42, 0, TAU); ctx.fill();
  ctx.restore();

  // what comes out of the tip
  const surf = g.surface(s.va + b.mixed);
  if (zone === "stream") {
    ctx.strokeStyle = "rgba(120,180,235,.95)"; ctx.lineWidth = (1.4 + 2 * (s.tap - TAP_STREAM)) * u;
    ctx.beginPath(); ctx.moveTo(cx, g.tip);
    for (let k = 1; k <= 8; k++) ctx.lineTo(cx + Math.sin(k + (s._clock ?? 0) * 40) * 0.6 * u * (k / 8), g.tip + ((surf - g.tip) * k) / 8);
    ctx.stroke();
  }
  const bead = (bx, by, r) => {
    ctx.fillStyle = "#8fc3f2"; ctx.strokeStyle = "rgba(35,85,140,.8)"; ctx.lineWidth = 1;
    ctx.beginPath(); ctx.moveTo(bx, by - r * 1.8); ctx.quadraticCurveTo(bx + r * 1.1, by - r * 0.2, bx + r, by + r * 0.2); ctx.arc(bx, by + r * 0.2, r, 0, Math.PI); ctx.quadraticCurveTo(bx - r * 1.1, by - r * 0.2, bx, by - r * 1.8); ctx.fill(); ctx.stroke();
  };
  const size = (small ? 2.4 : 4) * u;
  if (zone !== "stream" && b.frac > 0) { const r = size * Math.cbrt(clamp(b.frac / DROP, 0, 1)); bead(cx, g.tip + r * 1.6, r); }
  for (const d of b.fall) if (!d.stream) { const t = d.t / FALL; bead(cx, g.tip + size + (surf - g.tip - size) * t * t, size); }
  for (const d of b.dyeDrops) {
    const t = d.t / FALL;
    ctx.fillStyle = s.indicator === "phenolphthalein" ? "#dbe7f1" : STOCK[s.indicator] ?? "#dbe7f1"; ctx.strokeStyle = "rgba(60,80,95,.6)"; ctx.lineWidth = 1;
    ctx.beginPath(); ctx.arc(x + g.nw * 0.45, g.mouth - 6 * u + (surf - g.mouth + 6 * u) * t * t, size * 0.9, 0, TAU); ctx.fill(); ctx.stroke();
  }
}

/** Magnifier on the meniscus: the same reading as the tube and the number under it, on a 0,1 mL scale. */
function drawLens(ctx, s, g) {
  const { u, cx, small } = g;
  const { r, x } = g.lens;
  const v = titrant(s);
  const level = g.levelY(v);
  const y = clamp(level, g.y0 + r - (small ? 14 : 26) * u, g.pivot.y - r - (small ? 24 : 36) * u);
  const edge = cx + (small ? 7 : 11) * u;
  ctx.fillStyle = "rgba(47,111,237,.13)";
  ctx.beginPath(); ctx.moveTo(edge, level); ctx.lineTo(x - r * 0.5, y - r * 0.86); ctx.lineTo(x - r * 0.5, y + r * 0.86); ctx.closePath(); ctx.fill();
  ctx.save();
  ctx.beginPath(); ctx.arc(x, y, r, 0, TAU); ctx.clip();
  ctx.fillStyle = "#fbfdff"; ctx.fillRect(x - r, y - r, 2 * r, 2 * r);
  ctx.fillStyle = "#b9dbf6"; ctx.fillRect(x - r, y, 2 * r, r);
  ctx.beginPath(); ctx.moveTo(x - r, y - r * 0.12); ctx.quadraticCurveTo(x, y + r * 0.12, x + r, y - r * 0.12); ctx.lineTo(x + r, y + 1); ctx.lineTo(x - r, y + 1); ctx.closePath(); ctx.fillStyle = "#b9dbf6"; ctx.fill();
  // reading line at the bottom of the meniscus
  ctx.strokeStyle = "#e5484d"; ctx.lineWidth = 1.4 * u;
  ctx.beginPath(); ctx.moveTo(x - r, y); ctx.lineTo(x + r, y); ctx.stroke();
  const zoom = (small ? 34 : 46) * u; // px per mL
  ctx.strokeStyle = "#26425a";
  const from = Math.max(0, Math.ceil((v - r / zoom) * 10)), to = Math.min(BURETTE * 10, Math.floor((v + r / zoom) * 10));
  for (let k = from; k <= to; k++) {
    const yy = y + (k / 10 - v) * zoom;
    const major = k % 10 === 0;
    ctx.lineWidth = (major ? 1.8 : 1) * u;
    ctx.beginPath(); ctx.moveTo(x - r, yy); ctx.lineTo(x - r + r * (major ? 0.95 : k % 5 === 0 ? 0.72 : 0.5), yy); ctx.stroke();
    if (major) {
      if (Math.abs(yy - y) < r * 0.2) { // keep the red line out of the digits
        ctx.fillStyle = "#fbfdff"; ctx.fillRect(x + r * 0.06, y - r * 0.05, r * 0.6, r * 0.05);
        ctx.fillStyle = "#b9dbf6"; ctx.fillRect(x + r * 0.06, y, r * 0.6, r * 0.05);
      }
    }
    if (major) text(ctx, String(k / 10), x + r * 0.36, yy, { size: (small ? 11 : 17) * u, weight: 700, align: "center", color: "#26425a" });
  }
  ctx.restore();
  ctx.strokeStyle = "#5b6975"; ctx.lineWidth = (small ? 2.6 : 5) * u;
  ctx.beginPath(); ctx.arc(x, y, r, 0, TAU); ctx.stroke();
  ctx.strokeStyle = "rgba(255,255,255,.8)"; ctx.lineWidth = 1.4 * u;
  ctx.beginPath(); ctx.arc(x, y, r - 3 * u, Math.PI * 1.1, Math.PI * 1.45); ctx.stroke();
  const ph = (small ? 15 : 24) * u, pw = (small ? 54 : 92) * u, py = y + r + (small ? 3 : 6) * u;
  ctx.fillStyle = "#1c2b3a"; rr(ctx, x - pw / 2, py, pw, ph, ph / 2); ctx.fill();
  text(ctx, mL(v), x, py + ph / 2 + 0.5, { size: (small ? 10.5 : 15) * u, weight: 700, align: "center", color: "#fff" });
}

// ---------- drawing: pH meter ----------
function drawMeter(ctx, s, g, b) {
  const { u, small, meter: m, plot: q } = g;
  const vol = b.mixed;
  const live = s.meter || s.ended;
  const now = pHAt(s, vol);
  const lag = titrant(s) - vol > 0.3; // the meter only sees what has mixed in
  ctx.save();
  ctx.shadowColor = "rgba(20,45,60,.35)"; ctx.shadowBlur = 16 * u; ctx.shadowOffsetY = 5 * u;
  ctx.fillStyle = "#24323f"; rr(ctx, m.x, m.y, m.w, m.h, (small ? 8 : 16) * u); ctx.fill();
  ctx.restore();
  const screen = ctx.createLinearGradient(0, m.y, 0, m.y + m.h);
  screen.addColorStop(0, "#0f2233"); screen.addColorStop(1, "#0b1a29");
  const pad = (small ? 3 : 7) * u;
  ctx.fillStyle = screen; rr(ctx, m.x + pad, m.y + pad, m.w - 2 * pad, m.h - 2 * pad, (small ? 6 : 11) * u); ctx.fill();

  // header: reading and switch
  const hy = g.toggle.y + g.toggle.h / 2;
  text(ctx, "pH", m.x + (small ? 10 : 22) * u, hy + 1 * u, { size: (small ? 12 : 18) * u, weight: 600, color: "#8fb4cf" });
  text(ctx, live ? fixed(now, secret(s) ? 1 : 2) : "– –", m.x + (small ? 28 : 52) * u, hy, { size: (small ? 18 : 30) * u, weight: 700, color: live ? "#7ff0c0" : "#55708a" });
  if (!small) text(ctx, !live ? "Máy đo đang tắt" : s.ended ? "Nét đứt: đường cong tính sẵn" : lag ? "NaOH chưa lan đều, hãy lắc bình" : "Đường cong tự vẽ khi em nhỏ NaOH", g.toggle.x - 12 * u, hy, { size: 12.5 * u, align: "right", color: live && lag ? "#ffd166" : "#8fb4cf" });
  else if (m.w > 190 * u) text(ctx, live && lag ? "hãy lắc bình" : "máy đo", g.toggle.x - 5 * u, hy, { size: 9.5 * u, align: "right", color: live && lag ? "#ffd166" : "#8fb4cf" });
  ctx.fillStyle = s.meter ? "#2fbf83" : "#4a5c6b"; rr(ctx, g.toggle.x, g.toggle.y, g.toggle.w, g.toggle.h, g.toggle.h / 2); ctx.fill();
  if (s._hover === "meter") { ctx.strokeStyle = "#fff"; ctx.lineWidth = 1.5; ctx.stroke(); }
  ctx.fillStyle = "#fff"; ctx.beginPath(); ctx.arc(s.meter ? g.toggle.x + g.toggle.w - g.toggle.h / 2 : g.toggle.x + g.toggle.h / 2, hy, g.toggle.h / 2 - 2.5 * u, 0, TAU); ctx.fill();

  // axes
  const size = (small ? 9 : 12) * u;
  const X = v => q.x0 + ((q.x1 - q.x0) * v) / b.xmax;
  const Y = p => q.y1 - ((q.y1 - q.y0) * clamp(p, 0, 14)) / 14;
  ctx.lineWidth = 1;
  ctx.strokeStyle = "rgba(160,200,230,.13)";
  ctx.beginPath();
  for (let p = 0; p <= 14; p += 2) { ctx.moveTo(q.x0, Y(p)); ctx.lineTo(q.x1, Y(p)); }
  for (let v = 0; v <= b.xmax + 0.01; v += 5) { ctx.moveTo(X(v), q.y0); ctx.lineTo(X(v), q.y1); }
  ctx.stroke();
  for (let p = 0; p <= 14; p += small ? 7 : 2) text(ctx, String(p), q.x0 - 5 * u, Y(p), { size, align: "right", color: "#9fc0d8" });
  if (!small) text(ctx, "7", q.x0 - 5 * u, Y(7), { size, align: "right", color: "#7ff0c0", weight: 700 });
  for (let v = 0; v <= b.xmax + 0.01; v += 10) text(ctx, String(v), X(v), q.y1 + (small ? 7 : 12) * u, { size, align: "center", color: "#9fc0d8" });
  text(ctx, small ? "V NaOH (mL)" : "Thể tích NaOH đã nhỏ (mL)", (q.x0 + q.x1) / 2, q.y1 + (small ? 16.5 : 27) * u, { size: size * 0.98, align: "center", color: "#9fc0d8" });
  ctx.strokeStyle = "rgba(127,240,192,.5)"; ctx.setLineDash([3 * u, 5 * u]);
  ctx.beginPath(); ctx.moveTo(q.x0, Y(7)); ctx.lineTo(q.x1, Y(7)); ctx.stroke(); ctx.setLineDash([]);

  // the range where the indicator changes (the one in the flask, or the bottle being looked at)
  const shown = s._drag?.type === "bottle" ? s._drag.id : s._hover?.startsWith?.("bottle ") ? s._hover.slice(7) : s.indicator;
  if (shown in INDICATORS) {
    const ind = INDICATORS[shown];
    const band = ctx.createLinearGradient(0, Y(ind.lo), 0, Y(ind.hi));
    band.addColorStop(0, rgba(ind.colors[0], 0.5)); band.addColorStop(1, rgba(ind.colors[1], 0.75));
    ctx.fillStyle = band; ctx.fillRect(q.x0, Y(ind.hi), q.x1 - q.x0, Y(ind.lo) - Y(ind.hi));
  }
  ctx.save();
  ctx.beginPath(); ctx.rect(q.x0 - 3, q.y0 - 3, q.x1 - q.x0 + 6, q.y1 - q.y0 + 6); ctx.clip();
  // Sampled along pH, not along V, so the near-vertical jump is drawn as smoothly as the rest.
  const curve = (v0, v1) => {
    const p0 = pHAt(s, v0), p1 = pHAt(s, v1), n = 160;
    ctx.beginPath();
    for (let i = 0; i <= n; i++) { const p = p0 + ((p1 - p0) * i) / n; ctx.lineTo(X(i === 0 ? v0 : i === n ? v1 : volumeAt(s, p)), Y(p)); }
    ctx.stroke();
  };
  ctx.lineJoin = "round"; ctx.lineCap = "round";
  if (s.ended || (s.showCurve && s.source === "known")) {
    ctx.strokeStyle = "rgba(214,232,245,.75)"; ctx.lineWidth = (small ? 1.2 : 1.8) * u; ctx.setLineDash([5 * u, 5 * u]);
    curve(0, b.xmax); ctx.setLineDash([]);
  }
  if (live) {
    ctx.strokeStyle = "#5fd8ff"; ctx.lineWidth = (small ? 2.2 : 3.4) * u;
    ctx.shadowColor = "#38bdf8"; ctx.shadowBlur = 9 * u;
    if (vol > 0) curve(0, vol);
    ctx.shadowBlur = 0;
    ctx.fillStyle = "#fff"; ctx.beginPath(); ctx.arc(X(vol), Y(now), (small ? 3.2 : 5.5) * u, 0, TAU); ctx.fill();
    ctx.strokeStyle = "#5fd8ff"; ctx.lineWidth = 2 * u; ctx.stroke();
  }
  if (s.ended) {
    const ve = equivalenceVolume(s);
    ctx.strokeStyle = "#ffd166"; ctx.lineWidth = 1.5 * u; ctx.setLineDash([4 * u, 4 * u]);
    ctx.beginPath(); ctx.moveTo(X(ve), q.y0); ctx.lineTo(X(ve), q.y1); ctx.stroke(); ctx.setLineDash([]);
    ctx.fillStyle = "#ffd166"; ctx.beginPath(); ctx.arc(X(ve), Y(pHAt(s, ve)), (small ? 3 : 4.6) * u, 0, TAU); ctx.fill();
  }
  ctx.restore();

  /** Notes on a dark plate at x, y; long ones wrap at maxW. */
  const plate = (notes, x, y, maxW) => {
    ctx.font = `600 ${size * 1.04}px ${FONT}`;
    const lines = notes.flatMap(([str, color]) => wrap(ctx, str, maxW - 10 * u).map(l => [l, color]));
    const lh = size * 1.32, w = Math.max(...lines.map(l => ctx.measureText(l[0]).width)) + 10 * u, h = lines.length * lh + 5 * u;
    ctx.fillStyle = "rgba(8,20,32,.82)"; rr(ctx, x, y, w, h, 5 * u); ctx.fill();
    lines.forEach(([str, color], i) => text(ctx, str, x + 5 * u, y + 2.5 * u + lh * (i + 0.5), { size: size * 1.04, weight: 600, color }));
  };
  const hy2 = shown in INDICATORS ? (Y(INDICATORS[shown].lo) + Y(INDICATORS[shown].hi)) / 2 : 0;
  const crowded = small && s.ended && (hy2 > Y(7.5) || X(equivalenceVolume(s)) > q.x1 - 70 * u); // the notes need that place
  if (shown in INDICATORS && !g.chipsOn && !crowded) {
    const ind = INDICATORS[shown];
    const str = small ? "vùng đổi màu" : `vùng đổi màu của ${ind.name.toLowerCase()}`;
    const left = !s.ended && X(vol) >= (q.x0 + q.x1) / 2;
    ctx.font = `600 ${size}px ${FONT}`;
    ctx.lineWidth = 3 * u; ctx.strokeStyle = "rgba(8,20,32,.75)"; ctx.lineJoin = "round"; ctx.textBaseline = "middle"; ctx.textAlign = left ? "left" : "right";
    const tx = left ? q.x0 + 6 * u : q.x1 - 6 * u;
    ctx.strokeText(str, tx, hy2); ctx.fillStyle = "#fff"; ctx.fillText(str, tx, hy2);
  }
  const guessed = [];
  if (s.guess !== "none" && !g.chipsOn) {
    const line = `Em đoán: ${GUESS_TEXT[s.guess]}`;
    if (!s.ended) guessed.push([line, "#d6e8f5"]);
    else {
      const right = s.guess === equivalenceSide(s);
      guessed.push([right ? `✓ Đoán đúng: ${GUESS_TEXT[s.guess]}` : `Em đoán ${GUESS_TEXT[s.guess]}: chưa đúng`, right ? "#7ff0c0" : "#ffb4a8"]);
      if (s.acid === "weak") guessed.push([small ? "CH₃COONa có tính base" : "CH₃COONa tạo thành làm dung dịch có tính base", "#d6e8f5"]);
      else guessed.push([small ? "NaCl không đổi pH của nước" : "NaCl tạo thành không làm đổi pH của nước", "#d6e8f5"]);
    }
  }
  if (!s.ended) { if (guessed.length) plate(guessed, q.x0 + 4 * u, q.y0 + 3 * u, q.x1 - q.x0); }
  else {
    // The curve leaves two free corners: above it to the left of the jump, below it to the right.
    const ve = equivalenceVolume(s), pe = pHAt(s, ve);
    const facts = small ? [["tương đương:", "#ffd166"], [`${mL(ve)}, pH\u00a0${fixed(pe, 1)}`, "#ffd166"]]
      : [[`Tương đương: ${mL(ve)}, pH ${fixed(pe, 2)}`, "#ffd166"], [`Em dừng: ${mL(titrant(s))}, pH ${fixed(pH(s), 2)}`, "#bfeaff"]];
    const roomL = X(ve) - q.x0 - 10 * u, roomR = q.x1 - X(ve) - 10 * u;
    const left = [], below = [];
    (roomR >= (small ? 78 : 212) * u ? below : left).push(...facts);
    (roomL >= (small ? 70 : 120) * u ? left : below).push(...guessed);
    if (left.length) plate(left, q.x0 + 4 * u, q.y0 + 3 * u, roomL);
    if (below.length) plate(below, X(ve) + 6 * u, Y(6.6), roomR);
  }
  if (g.chipsOn) {
    const c = g.chips[0];
    const cy = c.y - (small ? 24 : 32) * u;
    const top = cy - (small ? 11 : 20) * u, left = Math.max(q.x0 + 2, c.x - 34 * u);
    ctx.fillStyle = "rgba(9,24,38,.9)"; rr(ctx, left, top, q.x0 + q.x1 - 2 * left, c.y + c.h + (small ? 6 : 14) * u - top, (small ? 8 : 12) * u); ctx.fill();
    paragraph(ctx, "Đoán trước: khi acid vừa phản ứng hết, pH trong bình sẽ thế nào?", (q.x0 + q.x1) / 2, cy, {
      size: (small ? 10.5 : 15.5) * u, weight: 600, color: "#e8f4fc", align: "center", maxW: q.x1 - q.x0 - 10 * u, maxLines: small ? 2 : 1, lineH: 13 * u,
    });
    for (const k of g.chips) {
      const on = s.guess === k.id;
      ctx.fillStyle = on ? "#2f6fed" : s._hover === `guess ${k.id}` ? "#2b4a63" : "#1b3549";
      rr(ctx, k.x, k.y, k.w, k.h, k.h / 2); ctx.fill();
      ctx.strokeStyle = on ? "#a9c8ff" : "#6f95b3"; ctx.lineWidth = 1.4 * u; ctx.stroke();
      text(ctx, { below: "dưới 7", equal: "bằng 7", above: "trên 7" }[k.id], k.x + k.w / 2, k.y + k.h / 2 + 0.5, { size: (small ? 11 : 14.5) * u, weight: 700, align: "center", color: "#fff" });
    }
  }
  if (!live && !g.chipsOn) {
    paragraph(ctx, "Máy đo pH đang tắt: chỉ nhìn màu để biết lúc dừng. Đường cong hiện ra khi em chốt số đọc.", (q.x0 + q.x1) / 2, Y(small ? 5.4 : 4.6), {
      size: (small ? 10 : 14) * u, color: "#a9c6db", align: "center", maxW: (q.x1 - q.x0) * 0.8, maxLines: small ? 4 : 2, lineH: (small ? 13 : 20) * u,
    });
  }
}

function drawProbe(ctx, g, x, b, s) {
  if (!s.meter) return;
  const { u, small } = g;
  const surf = g.surface(s.va + b.mixed);
  const px = x - g.nw * 0.62, topX = px - (small ? 6 : 11) * u, topY = g.mouth - (small ? 14 : 30) * u;
  ctx.strokeStyle = "rgba(30,45,58,.85)"; ctx.lineWidth = (small ? 1.4 : 2.6) * u; ctx.lineCap = "round";
  ctx.beginPath(); ctx.moveTo(topX, topY); // the cable runs behind the flask to the meter
  ctx.bezierCurveTo(topX - 20 * u, topY - 26 * u, topX - 40 * u, g.base - g.fh * 0.3, x, g.base - 8 * u);
  ctx.bezierCurveTo(x + g.fw * 0.5, g.base + 2 * u, g.rx - 12 * u, g.base - 10 * u, g.rx + 8 * u, g.meter.y + g.meter.h - 4 * u);
  ctx.stroke();
  ctx.strokeStyle = "#dfe8ee"; ctx.lineWidth = (small ? 3 : 6) * u;
  ctx.beginPath(); ctx.moveTo(topX, topY); ctx.lineTo(px + 1 * u, surf + (small ? 7 : 14) * u); ctx.stroke();
  ctx.strokeStyle = "#2f4353"; ctx.lineWidth = (small ? 3.6 : 7.5) * u;
  ctx.beginPath(); ctx.moveTo(topX, topY); ctx.lineTo(topX + (px - topX) * 0.32, topY + (surf - topY) * 0.22); ctx.stroke();
}

// ---------- drawing: right-hand bench ----------
function pill(ctx, r, str, { primary = false, off = false, hot = false, size, u }) {
  ctx.save();
  if (!off) { ctx.shadowColor = "rgba(8,25,40,.35)"; ctx.shadowBlur = 8 * u; ctx.shadowOffsetY = 3 * u; }
  const fill = ctx.createLinearGradient(0, r.y, 0, r.y + r.h);
  if (off) { fill.addColorStop(0, "rgba(255,255,255,.62)"); fill.addColorStop(1, "rgba(255,255,255,.5)"); }
  else if (primary) { fill.addColorStop(0, hot ? "#5b94ff" : "#4682ff"); fill.addColorStop(1, "#2256c9"); }
  else { fill.addColorStop(0, "#fff"); fill.addColorStop(1, hot ? "#dfeaff" : "#eef3f8"); }
  ctx.fillStyle = fill; rr(ctx, r.x, r.y, r.w, r.h, Math.min(12 * u, r.h / 2)); ctx.fill();
  ctx.restore();
  text(ctx, str, r.x + r.w / 2, r.y + r.h / 2 + 0.5, { size, weight: 700, align: "center", color: off ? "#5d7180" : primary ? "#fff" : INK, maxW: r.w - 12 * u });
}

function drawShelf(ctx, s, g, b) {
  const { u, small, shelf } = g;
  const v = titrant(s);
  const off = v <= 0;
  pill(ctx, g.button, off ? "Khi bình đổi màu: chốt số đọc ở đây" : `Chốt số đọc ${mL(v)}${small ? "" : " và tính nồng độ"}`, { primary: !off, off, hot: s._hover === "finish", size: (small ? 11.5 : 16) * u, u });
  const boardY = shelf.y + shelf.h - (small ? 25 : 44) * u;
  ctx.fillStyle = "rgba(8,22,32,.25)"; rr(ctx, shelf.x + 4 * u, boardY + 4 * u, shelf.w, (small ? 24 : 43) * u, 6 * u); ctx.fill();
  const wood = ctx.createLinearGradient(0, boardY, 0, boardY + (small ? 24 : 43) * u);
  wood.addColorStop(0, "#e8c896"); wood.addColorStop(0.16, "#d3ab72"); wood.addColorStop(1, "#bd9157");
  ctx.fillStyle = wood; rr(ctx, shelf.x, boardY - 2 * u, shelf.w, (small ? 25 : 44) * u, 6 * u); ctx.fill();
  for (const c of g.bottles) {
    const ind = INDICATORS[c.id];
    const away = s._drag?.id === c.id || b.pour?.id === c.id || b.fly?.id === c.id;
    const hot = s._hover === `bottle ${c.id}`;
    if (!away) drawBottle(ctx, c.id, c.nx, c.ny - (hot ? 4 * u : 0), c.k, 0, hot);
    else { ctx.fillStyle = "rgba(8,22,32,.25)"; ctx.beginPath(); ctx.ellipse(c.nx, boardY, 22 * c.k, 4 * c.k, 0, 0, TAU); ctx.fill(); }
    const used = s.indicator === c.id;
    text(ctx, `${used ? "✓ " : ""}${ind.name}`, c.nx, boardY + (small ? 7 : 13) * u, { size: (small ? 9.5 : 14) * u, weight: 700, align: "center", color: used ? "#0f5c3b" : "#3a2508", maxW: c.w - 6 * u });
    text(ctx, small ? `pH ${fixed(ind.lo, 1)}–${fixed(ind.hi, 1)}` : `${ind.names[0]} → ${ind.names[2]}, pH ${fmt(ind.lo, 1)}–${fmt(ind.hi, 1)}`, c.nx, boardY + (small ? 17 : 30) * u, { size: (small ? 9 : 12) * u, align: "center", color: "#4c3312", weight: 600, maxW: c.w - 6 * u });
  }
}

const TONE = { good: "#157a4f", near: "#157a4f", bad: "#b4232a" };
function drawCard(ctx, s, g, b) {
  const { u, small, card: c } = g;
  const slide = (1 - easeOut(b.card)) * 30 * u;
  ctx.save();
  ctx.globalAlpha = easeOut(b.card);
  ctx.translate(0, slide);
  ctx.save();
  ctx.shadowColor = "rgba(8,25,40,.45)"; ctx.shadowBlur = 18 * u; ctx.shadowOffsetY = 5 * u;
  ctx.fillStyle = "#fffdf6"; rr(ctx, c.x, c.y, c.w, c.h, (small ? 8 : 14) * u); ctx.fill();
  ctx.restore();
  const { formula } = acidOf(s);
  const tone = verdict(s).tone;
  const v = titrant(s), found = foundConcentration(s), err = relativeError(s) * 100;
  const x = c.x + (small ? 8 : 18) * u, w = c.w - (small ? 16 : 36) * u;
  const met = missionMet(s);
  const status = s.mission === "none" ? "" : met ? "✓ Hoàn thành nhiệm vụ!" : s.mission === "trap" ? "Nhiệm vụ chưa đạt: chốt khi methyl da cam vừa sang vàng" : `Nhiệm vụ chưa đạt: cần sai số không quá 1 %${s.mission === "weak" && Math.abs(err) <= 1 ? ", dùng phenolphthalein" : ""}`;
  if (small) {
    const lh = Math.min(16 * u, (g.cardButtons[0].y - c.y - 4 * u) / 4);
    text(ctx, `C = ${fixed(s.cb, 2)} × ${fixed(v, 2)} : ${fixed(s.va, 0)} ${molar(found)}`, x, c.y + 4 * u + lh * 0.5, { size: 11.5 * u, weight: 700, maxW: w });
    text(ctx, "(C NaOH × V NaOH : V acid)", x, c.y + 4 * u + lh * 1.45, { size: 9.5 * u, color: "#5a6876", maxW: w });
    text(ctx, `Thật: ${fmt(s.ca, 4)} M, ${errorText(err)}`, x, c.y + 4 * u + lh * 2.45, { size: 11 * u, weight: 700, color: TONE[tone], maxW: w });
    text(ctx, status, x, c.y + 4 * u + lh * 3.45, { size: 10 * u, weight: 600, color: met ? "#157a4f" : "#8a5a00", maxW: w });
  } else {
    // the notebook page
    ctx.strokeStyle = "rgba(80,130,190,.16)"; ctx.lineWidth = 1;
    ctx.beginPath(); for (let y = c.y + 30 * u; y < g.cardButtons[0].y - 6 * u; y += 22 * u) { ctx.moveTo(c.x + 8 * u, y); ctx.lineTo(c.x + c.w - 8 * u, y); } ctx.stroke();
    let y = c.y + 19 * u;
    text(ctx, `${formula} + NaOH → ${acidOf(s).salt} + H₂O, phản ứng theo tỉ lệ mol 1 : 1`, x, y, { size: 13 * u, color: "#5a6876", maxW: w });
    y += 23 * u;
    text(ctx, `C(${formula}) = C(NaOH) × V(NaOH) : V(${formula})`, x, y, { size: 14.5 * u, weight: 600, maxW: w });
    y += 26 * u;
    text(ctx, `= ${fixed(s.cb, 2)} × ${fixed(v, 2)} : ${fixed(s.va, 0)} ${molar(found)}`, x, y, { size: 20 * u, weight: 800, color: "#1d4fae", maxW: w });
    y += 28 * u;
    text(ctx, `Nồng độ thật: ${fmt(s.ca, 4)} M, ${errorText(err)}`, x, y, { size: 15 * u, weight: 700, color: TONE[tone], maxW: w });
    // error ruler, ±5 %
    y += 25 * u;
    if (y + 26 * u < g.cardButtons[0].y) {
      const x0 = x, x1 = x + w, P = e => x0 + ((clamp(e, -5, 5) + 5) / 10) * (x1 - x0);
      ctx.fillStyle = "#e3e8ec"; rr(ctx, x0, y - 4 * u, w, 8 * u, 4 * u); ctx.fill();
      ctx.fillStyle = "#54c491"; ctx.fillRect(P(-1), y - 4 * u, P(1) - P(-1), 8 * u);
      ctx.fillStyle = TONE[tone]; ctx.beginPath(); ctx.moveTo(P(err), y - 5 * u); ctx.lineTo(P(err) - 7 * u, y - 15 * u); ctx.lineTo(P(err) + 7 * u, y - 15 * u); ctx.closePath(); ctx.fill();
      for (const [e, str, al] of [[-5, "−5 % trở xuống", "left"], [0, "đúng", "center"], [5, "+5 % trở lên", "right"]]) text(ctx, str, P(e), y + 13 * u, { size: 11 * u, color: "#5a6876", align: al });
      y += 32 * u;
    }
    if (status && y + 8 * u < g.cardButtons[0].y) text(ctx, status, x, y, { size: 13.5 * u, weight: 700, color: met ? "#157a4f" : "#8a5a00", maxW: w });
  }
  const size = (small ? 11.5 : 15) * u;
  pill(ctx, g.cardButtons[0], small ? "Làm lại" : "Làm lại với bình mới", { size, u, hot: s._hover === "again" });
  pill(ctx, g.cardButtons[1], goesOn(s) ? (small ? "Nhiệm vụ tiếp" : "Nhiệm vụ tiếp theo") : "Mẫu khác", { primary: true, size, u, hot: s._hover === "another" });
  ctx.restore();
}

function drawTag(ctx, s, g, b) {
  const { u, small, h } = g;
  const y = g.base + g.plateH + (small ? 3 : 8) * u;
  const r = { x: (small ? 3 : 12) * u, y, w: g.rx - (small ? 8 : 24) * u, h: h - y - (small ? 2 : 6) * u };
  ctx.fillStyle = "rgba(255,255,255,.94)"; rr(ctx, r.x, r.y, r.w, r.h, (small ? 4 : 8) * u); ctx.fill();
  const what = `${acidOf(s).formula} ${fixed(s.va, 0)} mL, C = ${secret(s) ? "?" : `${fmt(s.ca, 4)} M`}`;
  const colour = solutionColor(s, b.mixed);
  const ink = b.dyeTo > 0 && b.dye > 0.5 ? colour.name : "không màu";
  const streak = streaked(b) ? `, vệt ${INDICATORS[s.indicator]?.names[2] ?? ""}` : "";
  const size = (small ? 10 : 13.5) * u, tx = r.x + (small ? 4 : 10) * u, w = r.w - (small ? 8 : 20) * u;
  text(ctx, what, tx, r.y + r.h * 0.28, { size, weight: 600, maxW: w });
  const d = size * 0.9;
  ctx.fillStyle = rgba(b.rgb ?? WATER); ctx.strokeStyle = "rgba(40,60,75,.6)"; ctx.lineWidth = 1;
  ctx.beginPath(); ctx.arc(tx + d / 2, r.y + r.h * 0.73, d / 2, 0, TAU); ctx.fill(); ctx.stroke();
  text(ctx, `${small && streak ? "" : "Trong bình: "}${ink}${streak}`, tx + d + 4 * u, r.y + r.h * 0.73, { size, weight: 700, maxW: w - d - 4 * u });
}

function drawHead(ctx, s, g, b) {
  const { u, small, w } = g;
  const pad = (small ? 7 : 18) * u;
  ctx.fillStyle = "rgba(255,255,255,.86)"; ctx.fillRect(0, 0, w, g.head - (small ? 3 : 6) * u);
  ctx.fillStyle = "rgba(60,95,110,.25)"; ctx.fillRect(0, g.head - (small ? 3 : 6) * u, w, 1.5);
  const color = s.ended ? TONE[verdict(s).tone] : INK;
  text(ctx, title(s), pad, (small ? 11 : 21) * u, { size: (small ? 13.5 : 21) * u, weight: 800, color, maxW: w - 2 * pad });
  paragraph(ctx, coach(s, b), pad, (small ? 25.5 : 47) * u, { size: (small ? 10.5 : 14.5) * u, color: "#3b4d5c", weight: 500, maxW: w - 2 * pad, maxLines: small ? 2 : 1, lineH: 12 * u });
}

/** Moving hints for the next thing to do, until the learner does it. */
function drawHints(ctx, s, g, b, x) {
  if (s._drag || s.ended || b.pour || b.fly) return;
  const { u, small } = g;
  const clock = s._clock ?? 0;
  const v = titrant(s);
  ctx.lineCap = "round";
  if (s.indicator === "none" && v <= 0) {
    if (s.mission === "weak") return; // choosing the bottle is the task
    const c = g.bottles[s.mission === "trap" ? 1 : 0];
    const p0 = { x: c.nx - 16 * u, y: c.ny + 8 * u }, p2 = { x: g.cx + g.nw + (small ? 8 : 14) * u, y: g.mouth + (small ? 4 : 2) * u };
    const p1 = { x: (p0.x + p2.x) / 2, y: Math.min(p0.y, p2.y) - (small ? 14 : 34) * u };
    const at = t => ({ x: (1 - t) ** 2 * p0.x + 2 * t * (1 - t) * p1.x + t * t * p2.x, y: (1 - t) ** 2 * p0.y + 2 * t * (1 - t) * p1.y + t * t * p2.y });
    ctx.strokeStyle = "#ffcf5a"; ctx.lineWidth = (small ? 2 : 3.4) * u; ctx.setLineDash([2 * u, 8 * u]); ctx.lineDashOffset = -clock * 22 * u;
    ctx.beginPath(); ctx.moveTo(p0.x, p0.y); ctx.quadraticCurveTo(p1.x, p1.y, p2.x, p2.y); ctx.stroke(); ctx.setLineDash([]);
    const e = at(1), d = at(0.93), a = Math.atan2(e.y - d.y, e.x - d.x), L = (small ? 8 : 14) * u;
    ctx.fillStyle = "#ffcf5a"; ctx.beginPath(); ctx.moveTo(e.x, e.y); ctx.lineTo(e.x - Math.cos(a - 0.5) * L, e.y - Math.sin(a - 0.5) * L); ctx.lineTo(e.x - Math.cos(a + 0.5) * L, e.y - Math.sin(a + 0.5) * L); ctx.closePath(); ctx.fill();
  } else if (v <= 0 && tapZone(s.tap) === "closed") {
    const t = (clock * 0.7) % 1, a = t * 0.9;
    ctx.strokeStyle = `rgba(255,190,60,${1 - t * 0.6})`; ctx.lineWidth = 3 * u;
    ctx.beginPath(); ctx.arc(g.pivot.x + Math.cos(a) * (g.lever - 4 * u), g.pivot.y + Math.sin(a) * (g.lever - 4 * u), (small ? 9 : 14) * u, 0, TAU); ctx.stroke();
  } else if (b.agit < 0.1 && b.plumes.length > 0 && streakSeconds(s, b.mixed) > 1.2) {
    const k = Math.sin(clock * 6) * 4 * u, y = g.base - g.fh * (small ? 0.42 : 0.12);
    ctx.fillStyle = "#ffcf5a";
    for (const d of [-1, 1]) {
      const ax = x + d * (flaskHalf(g, y) + (small ? 4 : 8) * u) + k * 0.6;
      ctx.beginPath(); ctx.moveTo(ax + d * (small ? 6 : 11) * u, y); ctx.lineTo(ax, y - (small ? 5 : 9) * u); ctx.lineTo(ax, y + (small ? 5 : 9) * u); ctx.closePath(); ctx.fill();
    }
  }
}

// ---------- pointer ----------
function hit(p, s, g) {
  if (s.ended) {
    if (inRect(p, g.cardButtons[0], 3)) return "again";
    if (inRect(p, g.cardButtons[1], 3)) return "another";
  } else {
    if (titrant(s) > 0 && inRect(p, g.button, 2)) return "finish";
    if (titrant(s) <= 0) { const c = g.chips.find(k => inRect(p, k, 3)); if (c) return `guess ${c.id}`; }
    const c = g.bottles.find(k => inRect(p, k));
    if (c) return `bottle ${c.id}`;
    const dx = p.x - g.pivot.x, dy = p.y - g.pivot.y, d = Math.hypot(dx, dy), m = 12 * g.u;
    if (dx > -m && dy > -m * 1.3 && d < g.arc + m && !(g.small && dy > g.mouth - g.pivot.y - 4 && dx < g.nw)) return "tap";
  }
  if (inRect(p, g.toggle, 9)) return "meter";
  if (!g.small && inRect(p, g.plate)) return "stirrer"; // too thin to touch on a phone: the panel has the switch
  if (Math.abs(p.x - g.cx) < flaskHalf(g, p.y) + 8 * g.u && p.y > g.mouth - 4 && p.y < g.base + 4) return "flask";
  return "";
}
const cursor = c => { document.querySelector(".stage canvas").style.cursor = c; }; // the kit has no cursor hook
const nearMouth = (g, d) => d.x < g.cx + g.fw / 2 + 26 * g.u && d.y > g.mouth - 110 * g.u && d.y < g.base + 6 * g.u;
/** Pose of a dragged bottle: held by the body, tipping over as it comes to the flask. */
function heldPose(g, d) {
  const k = g.bottles.find(c => c.id === d.id).k * (g.small ? 1.1 : 1.05);
  const near = clamp(1 - (Math.hypot(d.x - g.cx, d.y - g.mouth + 40 * g.u) - 40 * g.u) / (130 * g.u), 0, 1);
  const th = -2.1 * easeOut(near);
  return { x: d.x + Math.sin(th) * 62 * k, y: d.y - Math.cos(th) * 62 * k, th, k };
}

mount({
  slug: "chuan-do-acid-base",
  version: "1.0.0",
  title: "Chuẩn độ acid – base",
  hint: "Thả chất chỉ thị vào bình, kéo cần khóa để NaOH chảy, kéo bình qua lại để lắc. Dừng đúng giọt làm cả bình đổi màu rồi chốt số đọc để tìm nồng độ mẫu. Chạm nhanh vào khóa: đúng 1 giọt.",
  initialState,
  sanitize: restore,
  transport: false,
  step(s, dt, api) {
    s._clock = (s._clock ?? 0) + dt;
    const b = bench(s);
    // swirling: by hand, by the button, or by the stirrer
    if (b.auto > 0) {
      b.auto -= dt;
      b.fx = Math.sin(b.auto * 19) * 13 * (G?.u ?? 1) * Math.min(1, b.auto * 4);
      b.agit = 1;
    } else if (s._drag?.type !== "flask") {
      b.vx += (-b.fx * 160 - b.vx * 17) * dt;
      b.fx += b.vx * dt;
    }
    b.agit *= Math.exp(-dt * 2.6);
    const agitation = Math.min(1, Math.max(b.agit, s.stirrer ? 0.7 : 0));
    b.spin += dt * (0.4 + agitation * 9);
    const push = ((b.fx - (b.px ?? b.fx)) / dt) * -0.02;
    b.px = b.fx;
    b.vt += ((push - b.tilt) * 220 - b.vt * 9) * dt * 0.6;
    b.tilt = clamp(b.tilt + b.vt * dt, -0.3, 0.3);

    const wasOpen = tapZone(s.tap) !== "closed";
    const r = tick(s, b, dt, agitation);
    b.run += r.released;
    if (r.landed && b.rings.length < 6) b.rings.push(0);
    b.rings = b.rings.map(t => t + dt * 2.6).filter(t => t < 1);
    if (tapZone(s.tap) === "closed") {
      if (wasOpen) { say(s, "Burette đã cạn. Lấy bình mới để làm lại.", 8); api.sync(); } // tick() shut it: run dry
      b.idle = (b.idle ?? 0) + dt;
      if (b.run > 0 && b.idle > 1.5) flushRun(s, api, b); // drops counted out one by one are one spell of adding
    } else b.idle = 0;
    // colours follow the chemistry with a short fade
    const bulk = solutionColor(s, b.mixed);
    if (b.dye < b.dyeTo) b.dye = Math.min(b.dyeTo, b.dye + dt * (0.9 + 3 * agitation));
    const target = blend(WATER, bulk.rgb, b.dye);
    b.rgb = b.rgb ? blend(b.rgb, target, 1 - Math.exp(-dt * 7)) : target;
    for (const p of b.plumes) {
      const local = solutionColor(s, parcelVolume(s, b, p));
      const strength = clamp((local.t - bulk.t) * 1.6, 0, 1) * b.dye;
      p.look ??= { a: 0, rgb: local.rgb };
      if (strength > 0) p.look.rgb = local.rgb;
      p.look.a += (strength - p.look.a) * (1 - Math.exp(-dt * (strength > p.look.a ? 40 : 7)));
    }
    // bottles
    if (b.pour) {
      b.pour.t += dt;
      while (b.pour.n < 3 && b.pour.t > 0.36 + 0.2 * b.pour.n) { b.pour.n++; b.dyeDrops.push({ t: 0 }); }
      if (b.pour.t > 1.05) { b.fly = { id: b.pour.id, t: 0, from: null }; b.pour = null; }
    }
    for (const d of b.dyeDrops) d.t += dt;
    while (b.dyeDrops.length && b.dyeDrops[0].t >= FALL) { b.dyeDrops.shift(); b.dyeTo = Math.min(1, b.dyeTo + 1 / 3 + 1e-6); if (b.rings.length < 6) b.rings.push(0); }
    if (b.fly) { b.fly.t += dt; if (b.fly.t > 0.42) b.fly = null; }
    b.enter = Math.min(1, b.enter + dt * 2.4);
    b.card = clamp(b.card + (s.ended ? 1 : -1) * dt * 2.6, 0, 1);
    b.xmax += (axisFor(s) - b.xmax) * (1 - Math.exp(-dt * 5));
    if (Math.abs(axisFor(s) - b.xmax) < 0.02) b.xmax = axisFor(s);
  },
  controls: [
    { type: "heading", label: "Làm thí nghiệm" },
    {
      type: "select", key: "indicator", label: "Chất chỉ thị nhỏ vào bình",
      options: [{ value: "none", label: "(chưa nhỏ)" }, ...INDICATOR_ORDER.map(id => ({ value: id, label: `${INDICATORS[id].name} (pH ${fmt(INDICATORS[id].lo, 1)}–${fmt(INDICATORS[id].hi, 1)})` }))],
      disabled: s => s.ended || (s.added > 0 && s.indicator !== "none"),
      onChange(s) {
        const id = s.indicator;
        if (id === "none") { newFlask(s); fresh(s); } else startPour(s, id, null);
      },
    },
    {
      type: "slider", key: "tap", label: "Khóa burette", min: 0, max: 1, step: 0.01,
      format: v => ({ closed: "đóng", drip: `nhỏ giọt, ${fmt(flowRate(v) / DROP, 1)} giọt/s`, stream: `thành dòng, ${fmt(flowRate(v), 1)} mL/s` })[tapZone(v)],
      disabled: s => s.ended || titrant(s) >= BURETTE,
      onCommit: s => { if (tapZone(s.tap) === "closed") s.tap = 0; },
    },
    { type: "button", label: `Nhỏ đúng 1 giọt (${fmt(DROP, 2)} mL)`, disabled: s => s.ended || titrant(s) >= BURETTE, action: oneDrop },
    { type: "button", label: "Lắc bình", disabled: s => s.ended, action(s) { bench(s).auto = 1.1; }, event: "flask-swirled" },
    { type: "checkbox", key: "stirrer", label: "Bật máy khuấy từ (tự lắc)" },
    { type: "button", label: "Chốt số đọc và tính nồng độ", primary: true, disabled: s => s.ended || titrant(s) <= 0, action: finish },
    { type: "heading", label: "Thử sức" },
    {
      type: "select", key: "mission", label: "Nhiệm vụ", options: MISSION_ORDER.map(value => ({ value, label: MISSIONS[value] })),
      onChange(s) { if (s.mission !== "none") { startMission(s, s.mission); fresh(s); } },
    },
    {
      type: "select", key: "guess", label: "Em đoán: khi acid vừa hết, pH trong bình", options: Object.entries(GUESS_TEXT).map(([value, label]) => ({ value, label })),
      disabled: s => s.ended || s.added > 0,
    },
    { type: "heading", label: "Mẫu và dụng cụ" },
    {
      type: "select", key: "source", label: "Acid trong bình", onChange: reload,
      options: [{ value: "mystery", label: "Mẫu bí ẩn, chưa biết nồng độ" }, { value: "known", label: "Tự pha, biết trước nồng độ" }],
    },
    { type: "select", key: "acid", label: "Loại acid", onChange: reload, options: [{ value: "strong", label: "HCl (acid mạnh)" }, { value: "weak", label: "CH₃COOH (acid yếu)" }] },
    { type: "stepper", key: "sample", label: "Mẫu số", min: 1, max: SAMPLES, visible: s => s.source === "mystery", onChange: reload },
    {
      type: "slider", key: "ca", label: "Nồng độ acid", min: RANGE.ca[0], max: RANGE.ca[1], step: 0.01, visible: s => s.source === "known", onChange: refit,
      format: (v, s) => (s.source === "known" ? `${fmt(v, 2)} M` : "?"),
    },
    { type: "slider", key: "va", label: "Thể tích acid lấy vào bình", min: RANGE.va[0], max: RANGE.va[1], step: 1, unit: "mL", digits: 0, onChange: refit },
    { type: "slider", key: "cb", label: "Nồng độ NaOH trong burette", min: RANGE.cb[0], max: RANGE.cb[1], step: 0.01, unit: "M", digits: 2, onChange: refit },
    { type: "checkbox", key: "meter", label: "Bật máy đo pH" },
    { type: "checkbox", key: "showCurve", label: "Hiện trước đường cong tính sẵn (nét đứt)", visible: s => s.source === "known" },
    { type: "button", label: "Làm lại với bình mới", action: again },
    { type: "button", label: "Lấy mẫu khác", action(s, api) { nextSample(s); fresh(s); if (!missionFits(s)) s.mission = "none"; api.emit("new-sample", { sample: s.sample }, "action"); } },
  ],
  readouts: [
    { label: "NaOH đã nhỏ", value: s => mL(titrant(s)) },
    { label: "pH trong bình", value: s => (s.meter || s.ended ? fixed(pHAt(s, bench(s).mixed), secret(s) ? 1 : 2) : "máy đo tắt") },
    { label: "Màu trong bình", value: s => solutionColor(s, bench(s).mixed).name },
    { label: "Nồng độ em tìm được", value: s => (s.ended ? `${fmt(foundConcentration(s), 5)} M` : "chốt để tính") },
  ],
  pointer: {
    down(p, s, api, view) {
      const g = geo(view);
      const b = bench(s);
      const what = hit(p, s, g);
      const [kind, id] = what.split(" ");
      if (!what) return false;
      if (kind === "bottle") {
        if (b.pour || b.fly) return false;
        s._drag = { type: "bottle", id, x: p.x, y: p.y };
      } else if (kind === "tap") {
        if (titrant(s) >= BURETTE) { say(s, "Burette đã cạn. Lấy bình mới để làm lại."); return false; }
        s._drag = { type: "tap", x0: p.x, y0: p.y, grab: Math.atan2(p.y - g.pivot.y, Math.max(1, p.x - g.pivot.x)) - (s.tap * Math.PI) / 2, moved: false };
      } else if (kind === "flask") {
        s._drag = { type: "flask", x: p.x, path: 0 };
        b.auto = 0;
      } else {
        s._drag = { type: "press" };
        if (kind === "finish") finish(s, api);
        else if (kind === "again") again(s, api);
        else if (kind === "another") another(s, api);
        else if (kind === "guess") setGuess(s, api, id);
        else if (kind === "meter") toggleKey(s, api, "meter");
        else if (kind === "stirrer") toggleKey(s, api, "stirrer");
      }
      if (["bottle", "tap", "flask"].includes(kind)) cursor("grabbing");
      return true;
    },
    move(p, s, api, view) {
      const d = s._drag;
      if (!d) return;
      const g = geo(view);
      if (d.type === "bottle") { d.x = p.x; d.y = p.y; }
      else if (d.type === "tap") {
        if (Math.hypot(p.x - d.x0, p.y - d.y0) > 5) d.moved = true;
        if (!d.moved || s.ended) return;
        let a = Math.atan2(p.y - g.pivot.y, p.x - g.pivot.x);
        if (a < -2.36) a += TAU; // past the open stop, not before the closed one
        const t = clamp((a - d.grab) / (Math.PI / 2), 0, 1);
        s.tap = t < TAP_CLOSED ? 0 : Math.round(t * 100) / 100;
        api.sync();
      } else if (d.type === "flask") {
        const b = bench(s);
        const dx = p.x - d.x;
        d.x = p.x; d.path += Math.abs(dx);
        const max = (g.small ? 11 : 19) * g.u;
        b.fx = clamp(b.fx + dx * 0.8, -max, max);
        b.vx = 0;
        b.agit = Math.min(1, b.agit + Math.abs(dx) / (55 * g.u));
      }
    },
    up(p, s, api, view) {
      const d = s._drag;
      s._drag = null;
      cursor("");
      if (!d) return;
      const g = geo(view);
      const b = bench(s);
      if (d.type === "bottle") {
        const from = heldPose(g, d);
        const name = INDICATORS[d.id].name.toLowerCase();
        if (s.ended) return;
        if (!nearMouth(g, d)) { b.fly = { id: d.id, t: 0, from }; if (d.x < g.rx - 6 * g.u) say(s, "Đưa lọ tới miệng bình tam giác rồi mới thả."); return; }
        if (s.indicator === d.id) { b.fly = { id: d.id, t: 0, from }; say(s, `Trong bình đã có ${name} rồi, không cần thêm.`); return; }
        if (s.indicator !== "none" && s.added > 0) { b.fly = { id: d.id, t: 0, from }; say(s, "Trộn hai chất chỉ thị thì màu lẫn vào nhau. Muốn đổi, bấm “Làm lại với bình mới” trong bảng điều khiển.", 6); return; }
        if (s.indicator !== "none") { newFlask(s); fresh(s); say(s, `Đã lấy bình mới cùng mẫu để dùng ${name}.`); }
        startPour(s, d.id, from);
        api.sync();
        api.emit("indicator-added", { indicator: INDICATOR_ORDER.indexOf(d.id) + 1, volume: titrant(s) }, "action");
      } else if (d.type === "tap") {
        if (d.moved) api.emit("tap-turned", { opening: Math.round(s.tap * 100), volume: titrant(s) }, "action");
        else if (tapZone(s.tap) !== "closed") { s.tap = 0; api.emit("tap-turned", { opening: 0, volume: titrant(s) }, "action"); }
        else oneDrop(s, api);
      } else if (d.type === "flask" && d.path > 20 && (s._clock ?? 0) - (s._swirled ?? -99) > 10) {
        s._swirled = s._clock; // repeated swirls while counting drops are not separate news
        api.emit("flask-swirled", {}, "action");
      }
    },
    hover(p, s, api, view) {
      const g = geo(view);
      s._hover = hit(p, s, g);
      cursor(!s._hover ? "" : /^(bottle|tap|flask)/.test(s._hover) ? "grab" : "pointer");
    },
  },
  draw(ctx, s, view) {
    const g = (G = geo(view));
    const b = bench(s);
    const x = g.cx + b.fx - (1 - easeOut(b.enter)) * (g.cx + g.fw / 2 + 10);
    g.chipsOn = titrant(s) <= 0 && !s.ended && !s._drag?.id;
    drawRoom(ctx, g);
    drawStand(ctx, s, g);
    drawProbe(ctx, g, x, b, s);
    drawFlask(ctx, s, g, b, x);
    drawBurette(ctx, s, g, b, x);
    drawLens(ctx, s, g);
    drawMeter(ctx, s, g, b);
    if (!s.ended) drawShelf(ctx, s, g, b); else drawCard(ctx, s, g, b);
    drawTag(ctx, s, g, b);
    drawHead(ctx, s, g, b);
    const note = g.small ? "Hình không theo tỉ lệ, 1 giọt = 0,05 mL" : "25 °C, 1 giọt = 0,05 mL. Hình không theo tỉ lệ; tốc độ lan màu chỉ để minh họa.";
    text(ctx, note, g.w - (g.small ? 5 : 14) * g.u, g.h - (g.small ? 5.5 : 10) * g.u, { size: (g.small ? 8.5 : 11) * g.u, align: "right", color: "#c3d3dc" });
    drawHints(ctx, s, g, b, x);
    // the bottle in the hand, pouring, or on its way back
    const d = s._drag?.type === "bottle" ? s._drag : null;
    if (d) {
      const ok = nearMouth(g, d);
      ctx.strokeStyle = ok ? "#2fbf83" : "#ffcf5a"; ctx.lineWidth = 3 * g.u;
      ctx.beginPath(); ctx.ellipse(g.cx, g.mouth, g.nw + 9 * g.u, 8 * g.u, 0, 0, TAU); ctx.stroke();
      const q = heldPose(g, d);
      drawBottle(ctx, d.id, q.x, q.y, q.k, q.th, true);
    }
    const moving = b.pour?.id ?? b.fly?.id;
    if (moving) { const q = bottlePose(g, b, moving); drawBottle(ctx, moving, q.x, q.y, g.bottles.find(c => c.id === moving).k, q.th, true); }
  },
});
