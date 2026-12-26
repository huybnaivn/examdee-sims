import { mount, clamp } from "../../kit/v1/kit.js";
import {
  JOBS, JOB_IDS, START, RELATIONS, RADIUS, GLOWS, ORDERS, SPECIAL, ONE_RAD, MAX_DEG, TOL, initialState, sanitize, startJob, act, land, letGo, turnTo, markAt,
  handle, hidden, twinLit, card, relOf, runAngle, photoOf, trig, valueText, angle, degText, radText, degEq, reduce, turns, gap, mod360, settle, snap,
  num, arcLength, quadrant, quadrantName, toRad,
} from "./model.js";

const FONT = 'system-ui, -apple-system, "Segoe UI", Roboto, sans-serif';
const TAU = Math.PI * 2;
const COS = "#63d3ff"; // light from above, shadow on the ground
const SIN = "#ff9480"; // light from the side, shadow on the tower
const GOLD = "#ffc94d";
const JADE = "#4fe3ac";
const VIOLET = "#cba8ff";
const ROPE = ["#ffb866", "#fff0d2"];
const PALE = "#eaf1ff";
const DIM = "#a9bbe0";
const INK = "#13203f";
const BULB = { gold: "#ffd98a", mint: "#8ff5d6", rose: "#ffb0cf" };
const rnd = (a, b = 0) => { const v = Math.sin(a * 12.9898 + b * 78.233) * 43758.5453; return v - Math.floor(v); };
const ease = t => (t < 0.5 ? 4 * t * t * t : 1 - (-2 * t + 2) ** 3 / 2);
const alpha = (hex, a) => hex + Math.round(clamp(a, 0, 1) * 255).toString(16).padStart(2, "0");

// ---------- drawing helpers ----------
function txt(ctx, text, x, y, { size = 14, weight = 600, color = PALE, align = "left", halo = "" } = {}) {
  ctx.font = `${weight} ${size}px ${FONT}`;
  ctx.textAlign = align;
  ctx.textBaseline = "middle";
  if (halo) { ctx.strokeStyle = halo; ctx.lineWidth = Math.max(3, size * 0.28); ctx.lineJoin = "round"; ctx.strokeText(text, x, y); }
  ctx.fillStyle = color;
  ctx.fillText(text, x, y);
}
const widthOf = (ctx, text, size, weight) => { ctx.font = `${weight} ${size}px ${FONT}`; return ctx.measureText(text).width; };
/** One line that shrinks until it fits. */
function fit(ctx, text, x, y, max, o) {
  let size = o.size;
  while (size > 8 && widthOf(ctx, text, size, o.weight ?? 600) > max) size -= 0.5;
  txt(ctx, text, x, y, { ...o, size });
}
function wrap(ctx, text, max, size, weight) {
  ctx.font = `${weight} ${size}px ${FONT}`;
  const lines = [];
  let line = "";
  // formulas are tied with no-break spaces; only one that is wider than the box may be broken
  for (const word of text.split(" ").flatMap(q => (ctx.measureText(q).width > max ? q.split("\u00a0") : [q]))) {
    const next = line ? `${line} ${word}` : word;
    if (line && ctx.measureText(next).width > max) { lines.push(line); line = word; } else line = next;
  }
  if (line) lines.push(line);
  return lines;
}
/** Text in a box: the largest size at which it fits. Returns the height used. */
function block(ctx, text, x, y, w, h, { size, min = 9, weight = 500, color = PALE, lead = 1.36 }) {
  let lines = wrap(ctx, text, w, size, weight);
  while (size > min && lines.length * size * lead > h) { size -= 0.5; lines = wrap(ctx, text, w, size, weight); }
  lines.forEach((l, i) => txt(ctx, l, x, y + (i + 0.5) * size * lead, { size, weight, color }));
  return lines.length * size * lead;
}
const rr = (ctx, x, y, w, h, r) => { ctx.beginPath(); ctx.roundRect(x, y, w, h, Math.max(0, Math.min(r, w / 2, h / 2))); };
const disc = (ctx, x, y, r) => { ctx.beginPath(); ctx.arc(x, y, Math.max(0, r), 0, TAU); };
function line(ctx, color, width, ...p) {
  ctx.strokeStyle = color; ctx.lineWidth = width; ctx.beginPath(); ctx.moveTo(p[0], p[1]);
  for (let i = 2; i < p.length; i += 2) ctx.lineTo(p[i], p[i + 1]);
  ctx.stroke();
}
function glow(ctx, x, y, r, color, a) {
  const q = ctx.createRadialGradient(x, y, 0, x, y, r);
  q.addColorStop(0, alpha(color, a)); q.addColorStop(1, alpha(color, 0));
  ctx.fillStyle = q; ctx.fillRect(x - r, y - r, r * 2, r * 2);
}
function tip(ctx, x, y, dir, size, color) { // arrow head pointing along dir (canvas radians)
  ctx.fillStyle = color; ctx.beginPath(); ctx.moveTo(x, y);
  ctx.lineTo(x - size * Math.cos(dir - 0.42), y - size * Math.sin(dir - 0.42));
  ctx.lineTo(x - size * Math.cos(dir + 0.42), y - size * Math.sin(dir + 0.42));
  ctx.closePath(); ctx.fill();
}

// ---------- layout ----------
function geo(view, s) {
  const { w, h } = view;
  const wide = w >= 560;
  const small = !wide;
  const u = wide ? clamp(Math.min(w / 880, h / 750), 0.55, 1.3) : 0.6;
  const foot = wide && h > 480 ? 18 : 11;
  const tabH = wide ? Math.max(30, 46 * u) : 28;
  const quayH = wide ? Math.max(58, 92 * u) : 48;
  const stripH = wide ? Math.max(15, 25 * u) : 15;
  const groundY = h - foot - quayH;
  const card = small
    ? { x: 4, y: tabH + 3, w: w - 8, h: h < 340 ? 66 : 80 }
    : { w: clamp(w * 0.275, 196, 300) };
  let plate;
  if (small) plate = { x: w - 71, y: card.y + card.h + 5, w: 67, h: 70 };
  else {
    card.x = w - card.w - 10;
    plate = { x: card.x, y: tabH + 8, w: card.w, h: Math.max(66, 98 * u) };
    card.y = plate.y + plate.h + 8;
    card.h = h - foot - 6 - card.y;
  }
  const tower = { x: small ? 3 : 10, w: small ? 51 : 108 * u };
  const lampW = small ? 12 : 20 * u;
  const lampX = plate.x - (small ? 5 : 14) - lampW; // the light at the side
  const lampY = small ? card.y + card.h + 5 : tabH + 12; // the light above
  const lampH = small ? 9 : 16 * u;
  const cr = small ? 14 : 24 * u; // cabin
  const left = tower.x + tower.w, gapX = small ? 4 : 10 * u;
  const R = Math.max(20, Math.min((lampX - left) / 2 - cr - gapX, (groundY - lampY - lampH) / 2 - cr - (small ? 3 : 8 * u)));
  const cx = (left + lampX) / 2;
  const room = groundY - lampY - lampH - 2 * (R + cr);
  const cy = groundY - cr - R - room * 0.5;
  const r = R * ((s._r ?? s.radius) / RADIUS.max); // the drawn radius: one unit on both rulers
  const horizon = groundY - (small ? 52 : 118 * u);
  return { w, h, wide, small, u, foot, tabH, quayH, stripH, groundY, card, plate, tower, lampX, lampW, lampY, lampH, cr, R, r, cx, cy, horizon };
}
const rim = (g, deg, k = 1) => ({ x: g.cx + g.r * k * Math.cos(toRad(deg)), y: g.cy - g.r * k * Math.sin(toRad(deg)) });
const angleAt = (g, p) => mod360((Math.atan2(g.cy - p.y, p.x - g.cx) * 180) / Math.PI);

/** Everything that can be pressed in the scene. The card's buttons come from the model and are repeated in the panel. */
function buttons(s, g, ctx) {
  const out = [];
  const pad = g.small ? 4 : 10, gapT = g.small ? 3 : 7;
  const tw = (g.w - 2 * pad - gapT * (JOB_IDS.length - 1)) / JOB_IDS.length;
  JOB_IDS.forEach((id, i) => out.push({ id: `job:${id}`, kind: "tab", job: id, label: JOBS[id].label, x: pad + i * (tw + gapT), y: g.small ? 4 : 7, w: tw, h: g.tabH - (g.small ? 5 : 8) }));

  const p = g.plate;
  const q = g.small ? 27 : clamp(p.h * 0.36, 24, 34);
  if (g.small) out.push({ id: "snap", kind: "snap", x: p.x, y: p.y + p.h + 4, w: q, h: 24 }, { id: "unit", kind: "unit", x: p.x + p.w - q, y: p.y + p.h + 4, w: q, h: 24 });
  else out.push({ id: "unit", kind: "unit", x: p.x + p.w - q - 10, y: p.y + p.h / 2 - q - 3, w: q, h: q }, { id: "snap", kind: "snap", x: p.x + p.w - q - 10, y: p.y + p.h / 2 + 3, w: q, h: q });
  out.push({ id: "topLamp", kind: "lamp", x: g.cx - g.R - g.cr, y: g.lampY - 3, w: 2 * (g.R + g.cr), h: g.lampH + 6 });
  out.push({ id: "sideLamp", kind: "lamp", x: g.lampX - 4, y: g.cy - g.R - g.cr, w: g.lampW + 8, h: 2 * (g.R + g.cr) });

  const c = s._card;
  const list = c.actions, k = g.card;
  if (g.small) {
    if (list.length === 1 || (list.length === 2 && list[1].primary)) {
      const bw = 88, step = list.length > 1 ? Math.min(29, (k.h - 20) / 2) : 32; // below the step dots
      list.forEach((a, i) => out.push({ ...a, kind: "chip", x: k.x + k.w - bw - 6, y: k.y + k.h - 2 - step * (list.length - i), w: bw, h: step - 3 }));
    } else if (list.length) {
      const ws = list.map(a => widthOf(ctx, a.label, 11.5, 700) + 14);
      const free = k.w - 12 - 4 * (list.length - 1), sum = ws.reduce((a, b) => a + b, 0);
      let x = k.x + 6;
      list.forEach((a, i) => { const bw = (ws[i] / sum) * free; out.push({ ...a, kind: "chip", x, y: k.y + k.h - 30, w: bw, h: 26 }); x += bw + 4; });
    }
  } else if (list.length) {
    const bh = clamp(40 * g.u, 26, 44), step = bh + 7 * g.u;
    let y = k.y + s._textH;
    const rows = list.length === 3 && list[1].id === "tan" ? [[list[0]], [list[1], list[2]]] : list.map(a => [a]);
    for (const row of rows) {
      const bw = (k.w - 24 - 8 * (row.length - 1)) / row.length;
      row.forEach((a, i) => out.push({ ...a, kind: "chip", x: k.x + 12 + i * (bw + 8), y, w: bw, h: bh }));
      y += step;
    }
  }
  return out;
}
const inside = (b, p, pad = 0) => p.x >= b.x - pad && p.x <= b.x + b.w + pad && p.y >= b.y - pad && p.y <= b.y + b.h + pad;

// ---------- what the learner does ----------
/** Tell the host. Names are written out so that the contract check can read them. */
function send(s, api, list) {
  for (const { name, data } of list) {
    if (name === "guessed") api.emit("guessed", data, "result");
    if (name === "place-found") { api.emit("place-found", data, "goal"); s._spark = { t: 0, deg: data.deg }; }
    if (name === "rope-measured") api.emit("rope-measured", data, "result");
    if (name === "spin-ended") api.emit("spin-ended", data, "result");
    if (name === "relation-found") { api.emit("relation-found", data, "goal"); s._spark = { t: 0, deg: data.beta }; }
    if (name === "photo-checked") api.emit("photo-checked", data, "result");
    if (name === "mission-done") { api.emit("mission-done", data, "goal"); s._party = 0; }
  }
}
/** After a jump of the angle: carry on from the same place on the rim, without unwinding old turns. */
const rebase = s => { if (s._a !== undefined) s._a = s.deg + gap(s.deg, s._a); };
function wake(s) {
  if (s._a !== undefined) return;
  Object.assign(s, { _a: s.deg, _b: s.twin, _r: s.radius, _clock: 0, _top: s.topLamp ? 1 : 0, _side: s.sideLamp ? 1 : 0, _twin: twinLit(s) ? 1 : 0, _dark: hidden(s) ? 1 : 0, _mirror: 1 });
}
function press(s, api, id) {
  wake(s);
  s._say = null;
  const phase = s.phase;
  if (id.startsWith("job:")) {
    startJob(s, id.slice(4));
    if (s.job === "rope") s.topLamp = s.sideLamp = false; // here only the rope matters
    rebase(s);
    s._touched = false;
    api.sync();
    api.emit("step-opened", { job: JOBS[s.job].n, step: s.step, variant: s.variant + 1 }, "action");
    return;
  }
  if (["snap", "topLamp", "sideLamp"].includes(id)) {
    s[id] = !s[id];
    if (id === "snap") say(s, s.snap ? "Vòng quay bám vào góc đặc biệt." : "Đã tắt bám. Quay được từng độ.");
    api.sync();
    api.emit("param", { key: id, value: s[id] }, "param");
    return;
  }
  const out = act(s, id);
  rebase(s);
  if (phase === "place" && s.phase === "ask") s._mirror = 0;
  send(s, api, out);
  api.sync();
  if (id === "next" || id === "again") s._touched = false;
  if (id === "next" || id === "again") api.emit("step-opened", { job: JOBS[s.job].n, step: s.step, variant: s.variant + 1 }, "action");
  if (id === "unit") api.emit("param", { key: "unit", value: s.unit }, "param");
  if (id === "tan" || id === "cot") api.emit("param", { key: "extra", value: s.extra }, "param");
  if (id === "size") api.emit("param", { key: "radius", value: s.radius }, "param");
}
/** The hand (or the slider) lets go. */
function commit(s, api) {
  wake(s);
  const what = handle(s);
  const phase = s.phase;
  if (!what) return;
  s._touched = true;
  const out = letGo(s);
  if (phase === "place" && s.phase === "ask") { s._mirror = 0; s._spark = { t: 0, deg: s.twin }; }
  if (what === "twin") { api.emit("marker-placed", { deg: s.twin }, "action"); return; }
  api.emit("cabin-turned", { deg: s.deg }, "action");
  send(s, api, out);
  if (s.job !== "free") return;
  const t = trig(s.deg);
  api.emit("trig-values", { deg: s.deg, sin: t.sin, cos: t.cos, ...(t.tan !== null && { tan: t.tan }) }, "result");
}
const say = (s, text) => { s._say = { text, t: 2.6 }; };
const LOCKED = {
  rope: "Chọn dự đoán trước, rồi mới kéo cabin.",
  turn: "Cabin đang chốt. Bấm nút trong khung để đi tiếp.",
  mirror: "Khớp rồi, cabin đang chốt. Chọn công thức trong khung.",
  photo: "Cabin đang chốt. Bấm nút trong khung để đi tiếp.",
};

// ---------- the night by the river ----------
let backdrop = null;
function paintBackdrop(g, dpr) {
  const key = `${g.w}x${g.h}x${dpr}`;
  if (backdrop?.key === key) return backdrop.canvas;
  const canvas = document.createElement("canvas");
  canvas.width = Math.round(g.w * dpr); canvas.height = Math.round(g.h * dpr);
  const c = canvas.getContext("2d");
  c.scale(dpr, dpr);
  const { w, groundY, horizon: hz, u, cx, cy, R } = g;
  const sky = c.createLinearGradient(0, 0, 0, hz);
  sky.addColorStop(0, "#070f2b"); sky.addColorStop(0.55, "#11295c"); sky.addColorStop(0.86, "#2b5a86"); sky.addColorStop(1, "#d9906c");
  c.fillStyle = sky; c.fillRect(0, 0, w, hz + 1);
  for (let i = 0; i < 90; i++) { c.fillStyle = `rgba(230,240,255,${0.15 + rnd(i, 3) * 0.6})`; disc(c, rnd(i, 1) * w, rnd(i, 2) * hz * 0.72, 0.4 + rnd(i, 4) * 0.9); c.fill(); }
  const mx = cx - R * 0.93, my = cy - R * 0.93, mr = 17 * u;
  glow(c, mx, my, mr * 4, "#ffeecb", 0.3);
  c.save(); disc(c, mx, my, mr); c.clip(); c.fillStyle = "#ffeecb"; c.fillRect(mx - mr, my - mr, 2 * mr, 2 * mr); c.fillStyle = "#11244f"; disc(c, mx + mr * 0.55, my - mr * 0.3, mr * 0.95); c.fill(); c.restore();
  // far bank: two rows of buildings with lit windows, and a cable bridge
  for (const [row, col, hi] of [[0, "#1d3f6d", 1], [1, "#0f2549", 0.62]]) {
    for (let x = -10, i = 0; x < w; i++) {
      const bw = (24 + rnd(i, 10 + row) * 40) * u, bh = (34 + rnd(i, 20 + row) * 92) * u * hi;
      c.fillStyle = col; c.fillRect(x, hz - bh, bw + 0.6, bh);
      if (rnd(i, 25 + row) > 0.72) c.fillRect(x + bw / 2 - 0.8, hz - bh - 14 * u, 1.6, 14 * u);
      for (let wy = hz - bh + 6 * u; wy < hz - 5 * u; wy += 9 * u) for (let wx = x + 5 * u; wx < x + bw - 5 * u; wx += 8 * u) if (rnd(wx * 0.7, wy + row) > 0.56) { c.fillStyle = `rgba(255,214,140,${0.25 + 0.55 * rnd(wx, wy)})`; c.fillRect(wx, wy, 2.6 * u, 3.6 * u); }
      x += bw + (rnd(i, 30 + row) > 0.8 ? 10 * u : 0);
    }
  }
  const bx = cx + R * 0.15, span = R * 1.7, top = hz - 86 * u;
  c.lineCap = "round";
  line(c, "#9fb7dd", 2.4 * u, bx - span, hz - 7 * u, bx + span, hz - 7 * u);
  for (const px of [bx - span * 0.42, bx + span * 0.42]) {
    line(c, "#c4d4ef", 3 * u, px, hz, px, top);
    for (let i = 1; i <= 6; i++) for (const sd of [-1, 1]) line(c, "rgba(196,212,239,.4)", 0.8, px, top + i * 4 * u, px + sd * i * span * 0.066, hz - 7 * u);
    glow(c, px, top, 12 * u, "#ff8f7a", 0.8);
  }
  for (let i = 0; i < 26; i++) { c.fillStyle = "#ffe3a8"; disc(c, bx - span + (i / 25) * span * 2, hz - 9 * u, 1.1 * u + 0.3); c.fill(); }
  // river
  const river = c.createLinearGradient(0, hz, 0, groundY);
  river.addColorStop(0, "#6d6a80"); river.addColorStop(0.16, "#28557c"); river.addColorStop(1, "#0a2145");
  c.fillStyle = river; c.fillRect(0, hz, w, groundY - hz);
  for (let i = 0; i < 110; i++) {
    const x = rnd(i, 41) * w, len = (0.2 + rnd(i, 42) * 0.7) * (groundY - hz), q = c.createLinearGradient(0, hz, 0, hz + len);
    const tone = ["255,214,140", "255,160,130", "150,220,255"][i % 3];
    q.addColorStop(0, `rgba(${tone},.34)`); q.addColorStop(1, `rgba(${tone},0)`);
    c.fillStyle = q; c.fillRect(x, hz, (1 + rnd(i, 43) * 3) * u, len);
  }
  // quay
  const stone = c.createLinearGradient(0, groundY, 0, g.h);
  stone.addColorStop(0, "#46527c"); stone.addColorStop(0.3, "#333d63"); stone.addColorStop(1, "#1e2747");
  c.fillStyle = stone; c.fillRect(0, groundY, w, g.h - groundY);
  for (let i = 0; i < 16; i++) line(c, "rgba(12,20,48,.45)", 1, (i / 15) * w, groundY, w / 2 + (i / 15 - 0.5) * w * 1.35, g.h);
  c.fillStyle = "rgba(200,218,255,.55)"; c.fillRect(0, groundY - 1.5, w, 2);
  backdrop = { key, canvas };
  return canvas;
}

function drawRiver(ctx, g, t) {
  const deep = g.groundY - g.horizon;
  for (let i = 0; i < 26; i++) {
    const y = g.horizon + (0.08 + 0.88 * rnd(i, 51)) * deep, a = 0.5 + 0.5 * Math.sin(t * (0.8 + rnd(i, 52)) + i * 2);
    ctx.fillStyle = `rgba(255,232,190,${0.05 + 0.22 * a * a})`;
    const len = (10 + 26 * rnd(i, 53)) * g.u * (0.5 + (y - g.horizon) / deep);
    ctx.fillRect(rnd(i, 54) * g.w + Math.sin(t * 0.4 + i) * 6, y, len, 1.3);
  }
  for (const [k, speed, y0] of [[0, 5, 0.42], [1, -3.4, 0.7]]) { // lantern boats
    const span = g.w + 80, q = 14 * g.u * (0.8 + y0);
    const x = ((((k * 0.55 + 0.2) * span + t * speed) % span) + span) % span - 40, y = g.horizon + y0 * deep + Math.sin(t * 1.3 + k) * 1.2;
    glow(ctx, x, y - q * 0.9, q * 2.4, "#ffb347", 0.5);
    ctx.fillStyle = "#1b1530"; ctx.beginPath(); ctx.moveTo(x - q * 1.7, y - q * 0.35); ctx.quadraticCurveTo(x, y + q * 0.7, x + q * 1.7, y - q * 0.35); ctx.quadraticCurveTo(x, y + q * 0.1, x - q * 1.7, y - q * 0.35); ctx.fill();
    ctx.fillStyle = "#ffcf6b"; rr(ctx, x - q * 0.36, y - q * 1.35, q * 0.72, q * 0.95, q * 0.3); ctx.fill();
    ctx.fillStyle = "#d7662e"; ctx.fillRect(x - q * 0.3, y - q * 1.42, q * 0.6, q * 0.14); ctx.fillRect(x - q * 0.3, y - q * 0.44, q * 0.6, q * 0.12);
  }
}

const RULER = [[1, "1"], [0.5, "1/2"], [0, "0"], [-0.5, "−1/2"], [-1, "−1"]];
const ruler = g => (g.r > 45 ? RULER : RULER.filter(([v]) => Number.isInteger(v)));

/** Which value the current order asks for on this ruler, or null. */
const wanted = (s, fn) => (s.job === "shadow" && s.step > 1 && ORDERS[s.step].fn === fn ? trig(ORDERS[s.step].at[0])[fn] : null);

function drawTower(ctx, s, g, shadows) {
  const { x, w } = g.tower;
  const u = g.u, top = Math.max(g.lampY + (g.small ? 0 : 22 * u), g.cy - g.R - g.cr - 4), stripW = g.small ? 17 : 30 * u, sx = x + w - stripW - (g.small ? 2 : 5 * u);
  const body = ctx.createLinearGradient(x, 0, x + w, 0);
  body.addColorStop(0, "#28335c"); body.addColorStop(0.6, "#4d5b8c"); body.addColorStop(1, "#36426f");
  ctx.fillStyle = body; ctx.beginPath(); ctx.moveTo(x + 2, g.groundY); ctx.lineTo(x + 2, top); ctx.lineTo(x + w - 1, top); ctx.lineTo(x + w - 1, g.groundY); ctx.closePath(); ctx.fill();
  if (!g.small) { // roof with a lantern
    ctx.fillStyle = "#7d3340"; ctx.beginPath(); ctx.moveTo(x - 5, top); ctx.lineTo(x + w / 2, top - 30 * u); ctx.lineTo(x + w + 5, top); ctx.closePath(); ctx.fill();
    ctx.fillStyle = "#a94a50"; ctx.beginPath(); ctx.moveTo(x - 5, top); ctx.lineTo(x + w / 2, top - 30 * u); ctx.lineTo(x + w * 0.42, top); ctx.closePath(); ctx.fill();
  }
  ctx.strokeStyle = "rgba(15,24,56,.3)"; ctx.lineWidth = 1; ctx.beginPath();
  const row = (g.small ? 9 : 15 * u);
  for (let y = top + row, i = 0; y < g.groundY; y += row, i++) { ctx.moveTo(x + 2, y); ctx.lineTo(sx, y); for (let k = i % 2 ? 0.5 : 0; k < 4; k++) { ctx.moveTo(x + 2 + (k / 4) * (sx - x), y); ctx.lineTo(x + 2 + (k / 4) * (sx - x), y - row); } }
  ctx.stroke();
  // the face the light falls on
  const y0 = g.cy - g.R - g.cr, y1 = g.cy + g.R + g.cr;
  ctx.fillStyle = "#1a2447"; ctx.fillRect(sx, y0, stripW, y1 - y0);
  ctx.save(); ctx.beginPath(); ctx.rect(sx, y0, stripW, y1 - y0); ctx.clip();
  ctx.globalAlpha = s._side; const lit = ctx.createLinearGradient(sx, 0, sx + stripW, 0); lit.addColorStop(0, "#e27f6c"); lit.addColorStop(1, "#ffb9a4"); ctx.fillStyle = lit; ctx.fillRect(sx, y0, stripW, y1 - y0);
  for (const m of shadows) drawShadow(ctx, sx + stripW / 2, m.y, stripW * 0.4, g.cr * 0.94, m);
  ctx.restore();
  const tick = g.small ? 9.5 : 14 * Math.max(0.8, u);
  for (const [v, text] of ruler(g)) {
    const y = g.cy - v * g.r;
    line(ctx, v === 0 ? "#fff" : "rgba(255,255,255,.8)", v === 0 ? 2 : 1.2, sx - (g.small ? 4 : 8 * u), y, sx, y);
    txt(ctx, text, sx - (g.small ? 6 : 12 * u), y, { size: tick, weight: 700, color: "#ffe1d9", align: "right", halo: "rgba(20,30,64,.75)" });
  }
  const want = wanted(s, "sin");
  if (want !== null) { const y = g.cy - want * g.r, q = g.small ? 6 : 10 * u; line(ctx, "#fff27a", g.small ? 1.6 : 2.4, sx, y, sx + stripW, y); tip(ctx, sx + stripW + 1, y, Math.PI, q * 1.4, "#fff27a"); }
}
function drawShadow(ctx, x, y, rx, ry, m) {
  ctx.save(); ctx.globalAlpha *= m.a;
  ctx.fillStyle = "rgba(16,16,44,.88)"; ctx.beginPath(); ctx.ellipse(x, y, rx, ry, 0, 0, TAU); ctx.fill();
  const k = m.color === GOLD ? 1 : 0.68; // when two shadows coincide both rings stay visible
  ctx.strokeStyle = m.color; ctx.lineWidth = 2; ctx.beginPath(); ctx.ellipse(x, y, rx * k, ry * k, 0, 0, TAU); ctx.stroke();
  ctx.fillStyle = "#fff"; disc(ctx, x, y, 1.6); ctx.fill();
  ctx.restore();
}

function drawGround(ctx, s, g, shadows) {
  const y = g.groundY, x0 = g.cx - g.R - g.cr, x1 = g.cx + g.R + g.cr, hh = g.stripH;
  ctx.fillStyle = "#1a2447"; ctx.fillRect(x0, y, x1 - x0, hh);
  ctx.save(); ctx.beginPath(); ctx.rect(x0, y, x1 - x0, hh); ctx.clip();
  ctx.globalAlpha = s._top; const lit = ctx.createLinearGradient(0, y, 0, y + hh); lit.addColorStop(0, "#b4ecff"); lit.addColorStop(1, "#55b9e6"); ctx.fillStyle = lit; ctx.fillRect(x0, y, x1 - x0, hh);
  for (const m of shadows) drawShadow(ctx, m.x, y + hh / 2, g.cr * 0.94, hh * 0.4, m);
  ctx.restore();
  const tick = g.small ? 9.5 : 14 * Math.max(0.8, g.u), ty = y + hh + (g.small ? 8 : 14 * g.u);
  for (const [v, text] of ruler(g)) {
    const x = g.cx + v * g.r;
    line(ctx, "rgba(255,255,255,.85)", v === 0 ? 2 : 1.2, x, y + hh, x, y + hh + (g.small ? 3 : 5 * g.u));
    txt(ctx, text, x, ty, { size: tick, weight: 700, color: "#cdefff", align: "center" });
  }
  const want = wanted(s, "cos");
  if (want !== null) { const x = g.cx + want * g.r, q = g.small ? 6 : 10 * g.u; line(ctx, "#fff27a", g.small ? 1.6 : 2.4, x, y, x, y + hh); tip(ctx, x, y - 1, Math.PI / 2, q * 1.4, "#fff27a"); }
  // two signs: what the shadows measure
  const sy = y + hh + (g.small ? 15 : 27 * g.u), sh = g.h - g.foot - sy - (g.small ? 1 : 4 * g.u), sw = (g.small ? g.w - 8 : g.card.x - 20) / 2 - 3, bx = g.small ? 4 : 10;
  sign(ctx, s, g, "sin", { x: bx, y: sy, w: sw, h: sh }, SIN, s.sideLamp);
  sign(ctx, s, g, "cos", { x: bx + sw + 6, y: sy, w: sw, h: sh }, COS, s.topLamp);
}
function sign(ctx, s, g, fn, b, color, on) {
  ctx.fillStyle = "rgba(9,17,44,.86)"; rr(ctx, b.x, b.y, b.w, b.h, g.small ? 5 : 8); ctx.fill();
  ctx.strokeStyle = alpha(color, on ? 0.75 : 0.3); ctx.lineWidth = 1.2; ctx.stroke();
  const size = g.small ? 11 : clamp(b.h * 0.52, 12, 17), mid = b.y + b.h / 2 + 0.5, o = { size, weight: 700, align: "center" };
  const where = fn === "sin" ? "tháp" : "đất";
  if (!on) return fit(ctx, `Đèn ${fn === "sin" ? "bên" : "trên"} đang tắt: chưa thấy ${fn}`, b.x + b.w / 2, mid, b.w - 10, { ...o, color: DIM, weight: 600 });
  const d = hidden(s) ? photoOf(s) : shownDeg(s);
  const one = `${fn} α ${valueText(d, fn)}`, short = v => (v.includes("√") ? v.split(" ≈")[0] : v); // two values side by side: the exact one is enough
  if (twinLit(s)) {
    fit(ctx, short(one), b.x + b.w * 0.26, mid, b.w * 0.48, { ...o, color: GOLD });
    return fit(ctx, `${fn} ${s.job === "photo" ? "(em)" : "β"} ${short(valueText(s.twin, fn))}`, b.x + b.w * 0.75, mid, b.w * 0.48, { ...o, color: JADE });
  }
  fit(ctx, g.small ? `${where}: ${one}` : `Bóng trên ${fn === "sin" ? "tháp" : "mặt đất"}: ${one}`, b.x + b.w / 2, mid, b.w - 10, { ...o, color });
}

function drawLight(ctx, s, g, shadows) {
  const x0 = g.cx - g.R - g.cr, x1 = g.cx + g.R + g.cr, y0 = g.cy - g.R - g.cr, y1 = g.cy + g.R + g.cr, lx = g.tower.x + g.tower.w;
  if (s._top > 0.01) {
    const q = ctx.createLinearGradient(0, g.lampY, 0, g.groundY); q.addColorStop(0, alpha(COS, 0.3 * s._top)); q.addColorStop(0.4, alpha(COS, 0.1 * s._top)); q.addColorStop(1, alpha(COS, 0.12 * s._top));
    ctx.fillStyle = q; ctx.fillRect(x0, g.lampY + g.lampH, x1 - x0, g.groundY - g.lampY - g.lampH);
    for (const m of shadows) { ctx.fillStyle = `rgba(6,12,36,${0.36 * s._top * m.a})`; ctx.fillRect(m.x - g.cr * 0.94, m.y, g.cr * 1.88, g.groundY - m.y); }
  }
  if (s._side > 0.01) {
    const q = ctx.createLinearGradient(g.lampX, 0, lx, 0); q.addColorStop(0, alpha(SIN, 0.24 * s._side)); q.addColorStop(0.35, alpha(SIN, 0.09 * s._side)); q.addColorStop(1, alpha(SIN, 0.09 * s._side));
    ctx.fillStyle = q; ctx.fillRect(lx, y0, g.lampX - lx, y1 - y0);
    for (const m of shadows) { ctx.fillStyle = `rgba(6,12,36,${0.36 * s._side * m.a})`; ctx.fillRect(lx, m.y - g.cr * 0.94, m.x - lx, g.cr * 1.88); }
  }
}
function drawLamps(ctx, s, g) {
  const x0 = g.cx - g.R - g.cr, len = 2 * (g.R + g.cr), y0 = g.cy - g.R - g.cr;
  const bar = (x, y, w, h, color, on, id) => {
    const hot = s._hover === id;
    ctx.fillStyle = hot ? "#5b6a99" : "#39466f"; rr(ctx, x, y, w, h, 4); ctx.fill();
    ctx.strokeStyle = hot ? "#fff" : "rgba(200,216,255,.5)"; ctx.lineWidth = 1; ctx.stroke();
    const flat = w > h, n = 9, r = (flat ? h : w) * 0.3;
    for (let i = 0; i < n; i++) {
      const px = flat ? x + ((i + 0.5) / n) * w : x + w * 0.45, py = flat ? y + h * 0.55 : y + ((i + 0.5) / n) * h;
      ctx.fillStyle = "#1b2546"; disc(ctx, px, py, r); ctx.fill();
      if (on > 0.02) { ctx.globalAlpha = on; ctx.fillStyle = "#fff"; disc(ctx, px, py, r * 0.72); ctx.fill(); ctx.strokeStyle = color; ctx.lineWidth = 1.5; ctx.stroke(); ctx.globalAlpha = 1; }
    }
  };
  bar(x0, g.lampY, len, g.lampH, COS, s._top, "topLamp");
  bar(g.lampX, y0, g.lampW, len, SIN, s._side, "sideLamp");
}

function drawWheel(ctx, s, g, a) {
  const { cx, cy, r, R } = g, u = g.u, bulb = BULB[s.glow];
  // legs
  ctx.lineCap = "round";
  for (const sd of [-1, 1]) { line(ctx, "#1c2850", 9 * u + 1, cx, cy, cx + sd * R * 0.52, g.groundY); line(ctx, "#7486b8", 4 * u + 1, cx, cy, cx + sd * R * 0.52, g.groundY); }
  // spokes turn with the cabin
  ctx.strokeStyle = "rgba(190,208,248,.3)"; ctx.lineWidth = 1; ctx.beginPath();
  for (let i = 0; i < 16; i++) { const p = rim(g, a + i * 22.5); ctx.moveTo(cx, cy); ctx.lineTo(p.x, p.y); }
  ctx.stroke();
  // rim: the unit circle itself
  ctx.strokeStyle = alpha(bulb, 0.22); ctx.lineWidth = 11 * u + 2; disc(ctx, cx, cy, r); ctx.stroke();
  ctx.strokeStyle = "#dfe9ff"; ctx.lineWidth = g.small ? 2.4 : 4 * u; disc(ctx, cx, cy, r); ctx.stroke();
  // the dial that stays still
  ctx.strokeStyle = "rgba(200,216,255,.28)"; ctx.lineWidth = 1; disc(ctx, cx, cy, r * 0.83); ctx.stroke();
  // lamps of the turning rim
  for (let i = 0; i < 48; i++) { const p = rim(g, a + i * 7.5, 0.94); ctx.fillStyle = alpha(bulb, 0.62 + 0.36 * Math.sin((s._clock ?? 0) * 2.4 + i * 0.8)); disc(ctx, p.x, p.y, g.small ? 1 : 2 * u); ctx.fill(); }
  // fixed marks of the special angles
  for (const d of SPECIAL) {
    const on = !hidden(s) && Math.abs(gap(d, s.deg)) < 0.01 && Math.abs(gap(d, a)) < 0.6;
    const p = rim(g, d, 0.83);
    if (on) glow(ctx, p.x, p.y, 16 * u + 4, "#fff6c9", 0.95);
    ctx.fillStyle = on ? "#fffbe6" : s.snap ? "rgba(255,240,190,.75)" : "rgba(170,186,226,.4)";
    disc(ctx, p.x, p.y, (on ? 4.4 : 2.6) * u + 0.5); ctx.fill();
  }
  // the other cabins are only company
  for (let i = 1; i < 8; i++) {
    const p = rim(g, a + i * 45), q = g.cr * 0.42;
    ctx.fillStyle = "#22305c"; disc(ctx, p.x, p.y, q); ctx.fill();
    ctx.fillStyle = "rgba(160,186,240,.55)"; disc(ctx, p.x, p.y, q * 0.62); ctx.fill();
  }
}

/** Distance from a point to the segment O–tip of each spoke that is drawn. */
function clearOf(g, x, y, spokes) {
  let best = Infinity;
  for (const p of spokes) {
    const dx = p.x - g.cx, dy = p.y - g.cy, t = clamp(((x - g.cx) * dx + (y - g.cy) * dy) / (dx * dx + dy * dy || 1), 0, 1);
    best = Math.min(best, Math.hypot(x - g.cx - t * dx, y - g.cy - t * dy));
  }
  return best;
}
/** First of the candidate spots that keeps `need` px from every spoke and `far` px from every cabin. */
const spot = (g, list, spokes, need, far) =>
  list.find(([x, y]) => clearOf(g, x, y, spokes) >= need && spokes.every(p => Math.hypot(p.x - x, p.y - y) >= far));

function drawAxes(ctx, s, g, m, spokes, shows, letter) {
  const { cx, cy, r, R } = g, u = g.u, out = R + g.cr * 0.75, sm = g.small;
  ctx.lineCap = "butt";
  line(ctx, "rgba(234,241,255,.6)", 1.2, cx - out, cy, cx + out, cy); line(ctx, "rgba(234,241,255,.6)", 1.2, cx, cy + out, cx, cy - out);
  tip(ctx, cx + out + 3, cy, 0, sm ? 7 : 10 * u, PALE); tip(ctx, cx, cy - out - 3, -Math.PI / 2, sm ? 7 : 10 * u, PALE);
  const o = { size: sm ? 11 : 16 * Math.max(0.75, u), weight: 700, color: PALE, align: "center", halo: "rgba(9,20,52,.8)" };
  const far = g.cr + (sm ? 8 : 12);
  const put = (text, list, need = sm ? 8 : 11, more = {}) => { const p = spot(g, list, spokes, need, far); if (p) txt(ctx, text, p[0], p[1], { ...o, ...more }); };
  const q = sm ? 10 : 15 * u;
  // names of the axes and of A give way to a cabin that comes by
  put("x", [[cx + out - 2, cy - q], [cx + out - 2, cy + q]], 6);
  put("y", [[cx - q, cy - out + 3], [cx + q, cy - out + 3]], 6);
  const ax = cx + r, ay = q + (sm ? 1 : 3);
  const roomy = !sm && spokes.every(p => p.x < cx + r * 0.75);
  if (roomy) txt(ctx, "A(1; 0)", ax - q * 0.5, cy + ay, { ...o, align: "right" });
  else put("A", [[ax - q * 1.1, cy + ay], [ax - q * 1.1, cy - ay], ...(ax - g.cr - 2 * q > cx + 8 ? [[ax - g.cr - q, cy + ay], [ax - g.cr - q, cy - ay]] : [])], 6);
  put("O", [[cx - q, cy + q], [cx + q, cy + q], [cx - q, cy - q], [cx + q, cy - q]], 7);
  // quadrant numbers, the current one bright
  const now = shows ? quadrant(shownDeg(s)) : 0;
  const byA = p => p[0] + 13 * u > ax - q * 0.5 - (roomy ? 3.7 : 1.4) * o.size && Math.abs(p[1] - cy - ay) < o.size * 0.6 + (sm ? 7 : 12 * u); // the place of the name of A
  if (r > (sm ? 58 : 45)) ["I", "II", "III", "IV"].forEach((n, i) => {
    const at = [0, 19, -19, 28, -28].map(k => { const p = rim(g, 45 + 90 * i + k, 0.62); return [p.x, p.y]; }).filter(p => !byA(p) && (!letter || Math.hypot(p[0] - letter[0], p[1] - letter[1]) > (sm ? 17 : 28 * u)));
    put(n, at, sm ? 9 : 14 * u, { size: sm ? 10 : 19 * u, color: now === i + 1 ? "#fff" : "rgba(200,215,250,.42)", halo: "" });
  });
  if (!shows) return;
  // what the shadows measure, brought to the axes
  ctx.lineCap = "round";
  if (s._side > 0.02) { ctx.globalAlpha = s._side; ctx.setLineDash([5, 5]); line(ctx, alpha(SIN, 0.85), 1.3, m.x, m.y, g.tower.x + g.tower.w, m.y); ctx.setLineDash([]); line(ctx, SIN, sm ? 4 : 6 * u, cx, cy, cx, m.y); }
  if (s._top > 0.02) { ctx.globalAlpha = s._top; ctx.setLineDash([5, 5]); line(ctx, alpha(COS, 0.85), 1.3, m.x, m.y, m.x, g.groundY); ctx.setLineDash([]); line(ctx, COS, sm ? 4 : 6 * u, cx, cy, m.x, cy); }
  ctx.globalAlpha = 1;
}

const spiral = (g, d) => g.r * (0.2 + 0.062 * (Math.abs(d) / 360));
/** What is drawn of a long turn: never more than the last three rings. */
const drawnTurn = a => (Math.abs(a) <= 1080 ? a : Math.sign(a) * (720 + (Math.abs(a) % 360)));
/** Where the letter α fits beside its arc, clear of the axes and the spokes. */
function letterSpot(g, a, spokes) {
  if (Math.abs(a) < 0.5) return null;
  const { cx, cy, r } = g, eff = drawnTurn(a), sg = Math.sign(a);
  const last = sg * (Math.abs(eff) % 360 || 360), k = spiral(g, eff) + r * (g.small ? 0.13 : 0.075);
  const list = [last / 2, last / 2 + 12, last / 2 - 12, last / 2 + 26, last / 2 - 26, last + 24 * sg, -24 * sg].map(d => [cx + k * Math.cos(toRad(d)), cy - k * Math.sin(toRad(d))]);
  const axes = [{ x: cx + r, y: cy }, { x: cx - r, y: cy }, { x: cx, y: cy - r }, { x: cx, y: cy + r }];
  return spot(g, list, [...spokes, ...axes], g.small ? 7 : 11 * g.u, 0) ?? null;
}
/** The turned angle as a spiral arrow: every full turn is one more ring. */
function drawAngle(ctx, g, a, at) {
  const { cx, cy } = g;
  if (Math.abs(a) < 0.5) return;
  const eff = drawnTurn(a), rho = d => spiral(g, d);
  ctx.strokeStyle = GOLD; ctx.lineWidth = g.small ? 1.8 : 3 * g.u; ctx.lineJoin = "round"; ctx.beginPath();
  const n = Math.max(2, Math.ceil(Math.abs(eff) / 5));
  for (let i = 0; i <= n; i++) { const d = (eff * i) / n; ctx.lineTo(cx + rho(d) * Math.cos(toRad(d)), cy - rho(d) * Math.sin(toRad(d))); }
  ctx.stroke();
  const e = toRad(eff), dir = -e - (Math.sign(a) * Math.PI) / 2;
  if (Math.abs(a) > 14) tip(ctx, cx + rho(eff) * Math.cos(e), cy - rho(eff) * Math.sin(e), dir, g.small ? 7 : 11 * g.u, GOLD);
  if (at) txt(ctx, "α", at[0], at[1], { size: g.small ? 13 : 20 * g.u, weight: 800, color: GOLD, align: "center", halo: "rgba(9,20,52,.8)" });
}

/** A round glass cabin, its middle exactly on the rim. */
function drawCabin(ctx, g, p, color, { grow = 1, dim = 1, dashed = false, clock = 0, sway = 0 } = {}) {
  const q = g.cr * grow, gold = color === GOLD;
  ctx.save(); ctx.globalAlpha *= dim; ctx.translate(p.x, p.y);
  if (!dashed) glow(ctx, 0, 0, q * 2.1, color, 0.5);
  ctx.rotate(sway);
  const glass = ctx.createRadialGradient(-q * 0.3, -q * 0.35, q * 0.1, 0, 0, q);
  glass.addColorStop(0, gold ? "#fff8dc" : "#e4fff3"); glass.addColorStop(0.6, gold ? "#ffd272" : "#7eeec2"); glass.addColorStop(1, gold ? "#e08a2a" : "#1f9c74");
  ctx.fillStyle = glass; disc(ctx, 0, 0, q * 0.9); ctx.fill();
  ctx.save(); disc(ctx, 0, 0, q * 0.86); ctx.clip();
  ctx.fillStyle = gold ? "#7a3d14" : "#0f5c46"; ctx.fillRect(-q, q * 0.5, 2 * q, q);
  for (const [x, h, c1, c2] of gold ? [[-0.36, 0, "#3a2140", "#e9546b"], [0.36, -0.06, "#241b36", "#3f7be0"]] : [[-0.36, -0.05, "#241b36", "#f2a33c"], [0.36, 0, "#3a2140", "#8a5be0"]]) {
    ctx.fillStyle = c2; rr(ctx, (x - 0.21) * q, (0.18 + h) * q, 0.42 * q, 0.6 * q, 0.16 * q); ctx.fill();
    ctx.fillStyle = "#ffd9b8"; disc(ctx, x * q, (0.02 + h) * q + Math.sin(clock * 2 + x * 9) * 0.3, 0.17 * q); ctx.fill();
    ctx.fillStyle = c1; ctx.beginPath(); ctx.arc(x * q, (-0.03 + h) * q, 0.18 * q, Math.PI * 0.95, Math.PI * 2.05); ctx.fill();
  }
  ctx.restore();
  ctx.strokeStyle = gold ? "#fff2c4" : "#d8fff0"; ctx.lineWidth = q * 0.13; if (dashed) ctx.setLineDash([4, 4]); disc(ctx, 0, 0, q * 0.93); ctx.stroke(); ctx.setLineDash([]);
  ctx.restore();
  ctx.fillStyle = "#fff"; disc(ctx, p.x, p.y, g.small ? 2.2 : 3.4 * g.u); ctx.fill(); ctx.strokeStyle = INK; ctx.lineWidth = 1; ctx.stroke();
}
function drawFlag(ctx, g, deg, clock, placed) {
  const p = rim(g, deg), k = toRad(deg), len = g.cr * 1.75, q = g.cr, tx = p.x + len * Math.cos(k), ty = p.y - len * Math.sin(k);
  if (!placed) glow(ctx, p.x, p.y, q * (1.6 + 0.3 * Math.sin(clock * 4)), JADE, 0.6);
  line(ctx, INK, 5 * g.u + 1.5, p.x, p.y, tx, ty); line(ctx, "#eafff6", 3 * g.u + 0.6, p.x, p.y, tx, ty);
  const sd = Math.cos(k) >= 0 ? 1 : -1, wv = Math.sin(clock * 5) * q * 0.12;
  ctx.fillStyle = JADE; ctx.strokeStyle = "#0d5c43"; ctx.lineWidth = 1; ctx.beginPath(); ctx.moveTo(tx, ty - q * 0.5); ctx.lineTo(tx - sd * q * 1.2, ty - q * 0.1 + wv); ctx.lineTo(tx, ty + q * 0.34); ctx.closePath(); ctx.fill(); ctx.stroke();
  ctx.fillStyle = JADE; disc(ctx, p.x, p.y, 6 * g.u + 1.5); ctx.fill(); ctx.strokeStyle = "#fff"; ctx.lineWidth = 1.6; ctx.stroke();
}

/** Mirror of the relation: Oy, Ox, the centre, or the diagonal. */
function drawMirror(ctx, s, g, a, b) {
  const rel = relOf(s), t = ease(clamp(s._mirror, 0, 1)), L = (g.R + g.cr) * t;
  const pa = rim(g, a), pb = rim(g, b);
  ctx.setLineDash([3, 4]); line(ctx, `rgba(255,255,255,${0.75 * t})`, 1.4, pa.x, pa.y, pb.x, pb.y); ctx.setLineDash([]);
  if (rel === "pi") { ctx.strokeStyle = "#fff"; ctx.lineWidth = 2; disc(ctx, g.cx, g.cy, 9 * g.u * t + 2); ctx.stroke(); return; }
  const [dx, dy] = { bu: [0, 1], doi: [1, 0], phu: [Math.SQRT1_2, -Math.SQRT1_2] }[rel];
  ctx.lineCap = "round";
  for (const [c, w] of [["rgba(170,255,226,.22)", 15 * g.u + 2], ["rgba(214,255,241,.4)", 6 * g.u + 1], ["#ffffff", 1.8]]) line(ctx, c, w, g.cx - dx * L, g.cy - dy * L, g.cx + dx * L, g.cy + dy * L);
}

function drawRope(ctx, s, g, a) {
  const { cx, cy, r } = g, th = g.small ? 4 : 6.5 * g.u;
  const cord = (color, path) => {
    ctx.lineCap = "butt"; ctx.beginPath(); path(); ctx.strokeStyle = INK; ctx.lineWidth = th + 2; ctx.stroke();
    ctx.beginPath(); path(); ctx.strokeStyle = color; ctx.lineWidth = th; ctx.stroke();
    ctx.setLineDash([th * 0.35, th * 1.1]); ctx.beginPath(); path(); ctx.strokeStyle = "rgba(120,62,20,.6)"; ctx.lineWidth = th * 0.9; ctx.stroke(); ctx.setLineDash([]);
  };
  const th0 = clamp(toRad(a), 0, Math.PI);
  if (s.step < 3) { // one rope: what is not on the rim still lies on OA
    const on = Math.min(th0, 1);
    if (on < 0.999) cord(ROPE[0], () => { ctx.moveTo(cx + r * on, cy); ctx.lineTo(cx + r, cy); });
    if (on > 0.001) cord(ROPE[0], () => ctx.arc(cx, cy, r, 0, -on, true));
    ctx.fillStyle = "#fff"; disc(ctx, cx + r, cy, th * 0.75); ctx.fill(); ctx.strokeStyle = INK; ctx.lineWidth = 1.2; ctx.stroke();
    return;
  }
  if (s.step > 3) return;
  for (let i = 0; i < 4; i++) {
    const from = i, to = Math.min(i + 1, th0);
    if (to <= from) break;
    cord(ROPE[i % 2], () => ctx.arc(cx, cy, r, -from, -to, true));
    const mid = i + 0.5, k = r + g.cr * 0.62;
    if (th0 > i + 1.32 || (th0 > i + 1 && s.phase === "told")) txt(ctx, String(i + 1), cx + k * Math.cos(mid), cy - k * Math.sin(mid), { size: g.small ? 12 : 18 * g.u, weight: 800, color: ROPE[i % 2], align: "center", halo: "rgba(9,20,52,.85)" });
  }
}
/** Step 1 told: why not 60°. Step 2: the big wheel stays as a ghost, with its own radian on the same ray. */
function drawRopeNotes(ctx, s, g) {
  if (s.step === 1 && s.phase === "told") {
    const p = rim(g, 60);
    ctx.setLineDash([4, 4]); line(ctx, "rgba(255,255,255,.75)", 1.4, g.cx, g.cy, p.x, p.y, g.cx + g.r, g.cy); ctx.setLineDash([]);
  }
  if (s.step === 2) {
    const big = { ...g, r: g.R };
    if (g.r < g.R - 2) { ctx.setLineDash([3, 6]); ctx.strokeStyle = "rgba(255,217,138,.6)"; ctx.lineWidth = 1.5; disc(ctx, g.cx, g.cy, g.R); ctx.stroke(); ctx.setLineDash([]); ctx.strokeStyle = alpha(ROPE[0], 0.75); ctx.lineWidth = g.small ? 2.5 : 4 * g.u; ctx.beginPath(); ctx.arc(g.cx, g.cy, g.R, 0, -1, true); ctx.stroke(); }
    const p = rim(big, ONE_RAD);
    if (s.phase === "told") line(ctx, "rgba(255,255,255,.65)", 1.4, g.cx, g.cy, p.x, p.y);
  }
}

/** tan on the vertical line x = 1, cot on the horizontal line y = 1: where the ray through the cabin meets it. */
function drawExtra(ctx, s, g, a) {
  if (s.extra === "none" || s.job !== "free") return;
  const { cx, cy, r } = g, tan = s.extra === "tan", d = shownDeg(s), t = trig(d);
  const v = tan ? t.tan : t.sin === 0 ? null : t.cos / t.sin;
  const x0 = g.tower.x + g.tower.w + 2, x1 = g.lampX - 1, y0 = g.lampY + g.lampH + 1, y1 = g.groundY - 2;
  ctx.save(); ctx.beginPath(); ctx.rect(x0, y0, x1 - x0, y1 - y0); ctx.clip();
  if (tan) line(ctx, alpha(VIOLET, 0.75), 1.6, cx + r, y0, cx + r, y1); else line(ctx, alpha(VIOLET, 0.75), 1.6, x0, cy - r, x1, cy - r);
  ctx.setLineDash([7, 5]);
  const k = toRad(a), far = 3 * g.R;
  line(ctx, alpha(VIOLET, 0.8), 1.5, cx - far * Math.cos(k), cy + far * Math.sin(k), cx + far * Math.cos(k), cy - far * Math.sin(k));
  ctx.setLineDash([]);
  if (v !== null) {
    const X = tan ? cx + r : cx + v * r, Y = tan ? cy - v * r : cy - r;
    ctx.lineCap = "round"; line(ctx, VIOLET, g.small ? 4 : 6 * g.u, tan ? cx + r : cx, tan ? cy : cy - r, clamp(X, x0 - 20, x1 + 20), clamp(Y, y0 - 20, y1 + 20));
    ctx.fillStyle = "#fff"; disc(ctx, X, Y, g.small ? 3 : 5 * g.u); ctx.fill();
    // the point is outside the picture: the bar goes on
    const size = g.small ? 11 : 18 * g.u;
    if (tan && (Y < y0 || Y > y1)) tip(ctx, cx + r, Y < y0 ? y0 : y1, Y < y0 ? -Math.PI / 2 : Math.PI / 2, size, VIOLET);
    if (!tan && (X < x0 || X > x1)) tip(ctx, X < x0 ? x0 : x1, cy - r, X < x0 ? Math.PI : 0, size, VIOLET);
  }
  const o = { size: g.small ? 9.5 : 14 * Math.max(0.8, g.u), weight: 700, color: VIOLET, halo: "rgba(9,20,52,.8)" };
  if (tan) txt(ctx, "trục tang", cx + r - 7, y0 + (g.small ? 6 : 14 * g.u), { ...o, align: "right" }); else txt(ctx, "trục côtang", x0 + 3, cy - r - (g.small ? 7 : 12 * g.u), o);
  ctx.restore();
}

// ---------- the card, the plate, the tabs ----------
const shownDeg = s => (s.phase === "run" ? Math.round(s._a ?? 0) : s.deg);
function glassBox(ctx, b, edge = "rgba(150,180,240,.4)", r = 12) {
  ctx.fillStyle = "rgba(8,16,42,.88)"; rr(ctx, b.x, b.y, b.w, b.h, r); ctx.fill(); ctx.strokeStyle = edge; ctx.lineWidth = 1.2; ctx.stroke();
}
function drawPlate(ctx, s, g) {
  const p = g.plate, sm = g.small, d = shownDeg(s), off = hidden(s);
  glassBox(ctx, p, alpha(GOLD, 0.55), sm ? 8 : 12);
  const twoLine = s.unit === "rad";
  const main = off ? "α = ?" : `α ${twoLine ? radText(d).replace(" rad", "") : degEq(d)}`;
  const sub = off ? "chỉ thấy hai bóng" : twoLine ? degEq(d) : radText(d);
  const { full, rest } = turns(d);
  let third = quadrantName(d), color = DIM;
  if (s.job === "rope" && s.step < 4) { third = `${num(toRad(d))} sợi dây`; color = ROPE[0]; }
  else if (Math.abs(d) >= 360) third = rest === 0 ? `${num(full, 0)} vòng` : `${num(full, 0)} vòng, ${d < 0 ? "" : "thêm "}${degText(rest)}`;
  else if (d < 0) third = `cùng chỗ với ${angle(mod360(d), s.unit)}`;
  if (off) third = "";
  const showTwin = ["mirror", "photo", "turn"].includes(s.job) && (s.placed || !!s._drag);
  if (showTwin) { const at = angle(s.twin, s.unit); third = s.job !== "mirror" ? `${s.job === "turn" ? "cờ" : "em"}: ${at}` : at.startsWith("≈") ? `β ${at}` : `β = ${at}`; color = JADE; }
  if (sm) {
    const mid = p.x + p.w / 2, tw = p.w - 6;
    fit(ctx, main, mid, p.y + 14, tw, { size: 15, weight: 800, color: GOLD, align: "center" });
    fit(ctx, off ? "" : sub, mid, p.y + 32, tw, { size: 12, weight: 700, align: "center" });
    const short = third.replace("Góc phần tư ", "phần tư ").replace("Trên trục", "trục").replace("cùng chỗ với", "như").replace(" sợi dây", " sợi");
    const rows = widthOf(ctx, short, 9.5, 700) > tw && short.includes(", ") ? short.split(", ") : [short];
    rows.forEach((q, i) => fit(ctx, q, mid, p.y + (rows.length > 1 ? 48 : 53) + i * 12, tw, { size: showTwin ? 12 : 10, weight: 700, color, align: "center" }));
    return;
  }
  const x = p.x + 14, tw = p.w - 28 - clamp(p.h * 0.36, 24, 34) - 6;
  fit(ctx, main, x, p.y + p.h * 0.28, tw, { size: clamp(p.h * 0.31, 18, 32), weight: 800, color: GOLD });
  fit(ctx, sub, x, p.y + p.h * 0.58, tw, { size: clamp(p.h * 0.175, 12, 18), weight: 700 });
  fit(ctx, third, x, p.y + p.h * 0.82, tw, { size: clamp(p.h * 0.15, 11, 15), weight: 600, color });
}
const TONE = { good: "#6fe3a8", warn: "#ffb27a", "": "#9db7ff" };
/** Height of the words of the wide card: the buttons follow right below them. */
function measureCard(ctx, s, g) {
  const c = (s._card = card(s));
  if (g.small) return;
  const k = g.card, size = clamp(16 * g.u, 12, 18), title = clamp(18.5 * g.u, 13.5, 21);
  const heads = wrap(ctx, c.title, k.w - 26, title, 800).length;
  const bh = clamp(40 * g.u, 26, 44) + 7 * g.u, rows = c.actions.length === 3 && c.actions[1].id === "tan" ? 2 : c.actions.length;
  s._head = 30 * Math.max(0.8, g.u) + heads * title * 1.25 + 6;
  const room = k.h - s._head - rows * bh - 16;
  let q = size;
  while (q > 10 && wrap(ctx, c.text, k.w - 26, q, 500).length * q * 1.42 > room) q -= 0.5;
  s._size = q;
  s._textH = s._head + wrap(ctx, c.text, k.w - 26, q, 500).length * q * 1.42 + 12;
  s._cardH = s._textH + rows * bh + 6;
}
function drawCard(ctx, s, g) {
  const c = s._card, k = g.card, sm = g.small, tone = TONE[c.tone];
  glassBox(ctx, sm ? k : { ...k, h: s._cardH }, alpha(tone, 0.75), sm ? 9 : 14);
  const step = (x, y, q) => { for (let i = 0; i < c.steps; i++) { ctx.fillStyle = i + 1 < c.step || (i + 1 === c.step && s.phase === "told" && c.tone !== "warn") || s.done & (1 << (JOBS[s.job].n - 1)) ? GOLD : i + 1 === c.step ? "#fff" : "rgba(170,190,235,.35)"; disc(ctx, x + i * q * 3.2, y, q); ctx.fill(); } };
  if (sm) {
    const chips = c.actions.length, side = chips === 1 || (chips === 2 && c.actions[1].primary), tw = k.w - 14 - (side ? 94 : 0);
    const dots = c.steps > 1 ? c.steps * 8 : 0;
    fit(ctx, c.title, k.x + 7, k.y + 10, k.w - 20 - dots, { size: 12, weight: 800, color: tone });
    if (dots) step(k.x + k.w - dots - 2, k.y + 10, 2.4);
    block(ctx, c.text, k.x + 7, k.y + 18, tw, k.h - 20 - (chips && !side ? 30 : 0), { size: 12, min: 8.5, lead: 1.24 });
    return;
  }
  const x = k.x + 13, tq = clamp(18.5 * g.u, 13.5, 21);
  if (c.steps > 1) { step(x + 4, k.y + 17, 4); txt(ctx, `Việc ${JOBS[s.job].n}`, k.x + k.w - 13, k.y + 17, { size: clamp(13 * g.u, 10.5, 14), weight: 700, color: DIM, align: "right" }); }
  else txt(ctx, "Tự do", x, k.y + 17, { size: clamp(13 * g.u, 10.5, 14), weight: 700, color: DIM });
  wrap(ctx, c.title, k.w - 26, tq, 800).forEach((l, i) => txt(ctx, l, x, k.y + 30 * Math.max(0.8, g.u) + (i + 0.5) * tq * 1.25, { size: tq, weight: 800, color: tone }));
  block(ctx, c.text, x, k.y + s._head, k.w - 26, 9999, { size: s._size, weight: 500, lead: 1.42 });
}
function drawButton(ctx, s, g, b) {
  const hot = s._hover === b.id && !b.off, down = s._press === b.id, sm = g.small;
  if (b.kind === "lamp") return;
  ctx.save();
  ctx.translate(0, down ? 1.5 : 0);
  if (b.kind === "tab") {
    const on = s.job === b.job, won = s.done & (1 << (JOBS[b.job].n - 1));
    ctx.fillStyle = on ? GOLD : hot ? "rgba(60,80,140,.95)" : "rgba(14,26,62,.88)"; rr(ctx, b.x, b.y, b.w, b.h, sm ? 7 : 10); ctx.fill();
    ctx.strokeStyle = on ? "#fff3cf" : "rgba(150,180,240,.45)"; ctx.lineWidth = 1.2; ctx.stroke();
    const color = on ? INK : PALE, size = sm ? 10.5 : clamp(15 * g.u, 11, 16);
    if (sm) { fit(ctx, b.label, b.x + b.w / 2, b.y + b.h / 2 + 0.5, b.w - 5, { size, weight: 700, color, align: "center" }); if (won) star(ctx, b.x + b.w - 4, b.y + 3, 5); } else {
      const n = b.job === "free" ? "" : `${JOBS[b.job].n}. `;
      fit(ctx, n + b.label, b.x + b.w / 2, b.y + b.h / 2 + 0.5, b.w - 12, { size, weight: 700, color, align: "center" });
      if (won) star(ctx, b.x + b.w - 7, b.y + 6, 8);
    }
  } else if (b.kind === "chip") {
    ctx.globalAlpha = b.off ? 0.62 : 1;
    const picked = s.guess !== "none" && b.id === `formula:${s.guess}`;
    ctx.fillStyle = b.primary ? (hot ? "#ffd980" : GOLD) : b.on ? VIOLET : picked ? "#ffd2b4" : hot ? "#fff" : "#e6edff";
    rr(ctx, b.x, b.y, b.w, b.h, sm ? 8 : 11); ctx.fill();
    if (hot) { ctx.strokeStyle = "#fff"; ctx.lineWidth = 2; ctx.stroke(); }
    fit(ctx, b.label, b.x + b.w / 2, b.y + b.h / 2 + 0.5, b.w - 8, { size: sm ? 12 : clamp(15.5 * g.u, 12, 17), weight: 700, color: INK, align: "center" });
  } else {
    const on = b.kind === "snap" ? s.snap : true;
    ctx.fillStyle = hot ? "rgba(70,92,156,.95)" : "rgba(20,34,76,.95)"; rr(ctx, b.x, b.y, b.w, b.h, 8); ctx.fill(); ctx.strokeStyle = on ? alpha(GOLD, 0.8) : "rgba(150,180,240,.4)"; ctx.lineWidth = 1.2; ctx.stroke();
    const mx = b.x + b.w / 2, my = b.y + b.h / 2;
    if (b.kind === "unit") txt(ctx, s.unit === "deg" ? "độ" : "rad", mx, my + 0.5, { size: sm ? 11 : 13, weight: 800, color: GOLD, align: "center" });
    else { // a horseshoe magnet
      const q = Math.min(b.w, b.h) * 0.24;
      ctx.lineCap = "butt"; ctx.strokeStyle = on ? "#ff6b6b" : "#7d8bb5"; ctx.lineWidth = q * 0.75; ctx.beginPath(); ctx.moveTo(mx - q, my - q * 1.1); ctx.lineTo(mx - q, my); ctx.arc(mx, my, q, Math.PI, 0, true); ctx.lineTo(mx + q, my - q * 1.1); ctx.stroke();
      line(ctx, "#fff", q * 0.75, mx - q, my - q * 1.35, mx - q, my - q * 0.75); line(ctx, "#fff", q * 0.75, mx + q, my - q * 1.35, mx + q, my - q * 0.75);
      if (!on) line(ctx, "#ff8f8f", 2, mx - q * 1.7, my + q * 1.5, mx + q * 1.7, my - q * 1.5);
    }
  }
  ctx.restore();
}
function star(ctx, x, y, q) {
  ctx.fillStyle = "#fff27a"; ctx.strokeStyle = "#7a5200"; ctx.lineWidth = 1; ctx.beginPath();
  for (let i = 0; i < 10; i++) { const a = -Math.PI / 2 + (i * Math.PI) / 5, k = q * (i % 2 ? 0.45 : 1); ctx.lineTo(x + k * Math.cos(a), y + k * Math.sin(a)); }
  ctx.closePath(); ctx.fill(); ctx.stroke();
}
function fireworks(ctx, g, t) {
  const colors = [GOLD, JADE, COS, "#ff8fb8", "#fff"];
  for (let b = 0; b < 7; b++) {
    const q = (t - b * 0.32) / 1.25;
    if (q <= 0 || q >= 1) continue;
    const x = g.cx + (rnd(b, 71) - 0.5) * g.R * 2, y = g.cy - g.R * (0.25 + rnd(b, 72) * 0.7), span = (60 + rnd(b, 73) * 50) * g.u * (1 - (1 - q) ** 3);
    ctx.fillStyle = alpha(colors[b % 5], 1 - q);
    for (let i = 0; i < 26; i++) { const a = (i / 26) * TAU, k = span * (i % 2 ? 1 : 0.6); disc(ctx, x + k * Math.cos(a), y + k * Math.sin(a) + 34 * g.u * q * q, (2.6 - 1.6 * q) * (g.small ? 0.8 : 1)); ctx.fill(); }
  }
}

// ---------- panel: the card again, for the keyboard and for readers ----------
const cardPanel = {
  type: "custom",
  render(box, api) {
    const text = document.createElement("p");
    text.className = "hint"; text.style.margin = "0"; text.setAttribute("aria-live", "polite");
    const row = document.createElement("div");
    row.style.cssText = "display:flex;flex-wrap:wrap;gap:8px";
    box.append(text, row);
    let shown = "";
    return () => {
      const c = card(api.state);
      const words = `${c.title}${/[?!.]$/.test(c.title) ? "" : "."} ${c.text}`;
      if (text.textContent !== words) text.textContent = words;
      const key = JSON.stringify(c.actions);
      if (key === shown) return;
      const at = [...row.children].indexOf(document.activeElement);
      shown = key;
      row.replaceChildren(...c.actions.map(a => {
        const b = document.createElement("button");
        b.type = "button"; b.textContent = a.label; b.disabled = !!a.off; b.style.flex = "1 1 40%";
        if (a.primary) b.className = "primary";
        b.addEventListener("click", () => press(api.state, api, a.id));
        return b;
      }));
      if (at >= 0) (row.children[Math.min(at, row.children.length - 1)] ?? text).focus?.(); // keep the keyboard where it was
    };
  },
};
const read = (s, f) => (hidden(s) ? "?" : s.phase === "run" ? "đang quay…" : f(s));

mount({
  slug: "duong-tron-luong-giac",
  version: "1.0.0",
  title: "Đường tròn lượng giác",
  hint: "Kéo cabin vàng quanh vành. Đèn trên in bóng cabin xuống mặt đất: cos α. Đèn bên in bóng lên tháp: sin α. Chạm vào dãy đèn để tắt hoặc bật.",
  initialState,
  sanitize,
  transport: false,
  step(s, dt, api) {
    wake(s);
    s._clock += dt;
    if (s.phase === "run") {
      const to = runAngle(s);
      s._run ??= { t: 0, T: Math.abs(to) > 1080 ? 5.5 : clamp(1.4 + Math.abs(to) / 420, 1.8, 3.4), from: 0 };
      s._run.t += dt;
      s._a = to * ease(clamp(s._run.t / s._run.T, 0, 1));
      if (s._run.t >= s._run.T) {
        s._run = null;
        const out = land(s);
        s._a = s.deg;
        send(s, api, out);
        api.sync();
      }
    } else {
      s._run = null;
      s._a += (s.deg - s._a) * (1 - Math.exp(-(s._drag ? 45 : 11) * dt));
      if (Math.abs(s.deg - s._a) < 0.01) s._a = s.deg;
    }
    s._b = mod360(s._b + gap(s._b, s.twin) * (1 - Math.exp(-(s._drag ? 45 : 14) * dt)));
    const near = (key, to, rate) => { s[key] += (to - s[key]) * (1 - Math.exp(-rate * dt)); if (Math.abs(to - s[key]) < 0.002) s[key] = to; };
    near("_r", s.radius, 6);
    near("_top", s.topLamp ? 1 : 0, 9); near("_side", s.sideLamp ? 1 : 0, 9);
    near("_twin", twinLit(s) ? 1 : 0, 7); near("_dark", hidden(s) ? 1 : 0, 7);
    s._mirror = Math.min(1, s._mirror + dt * 1.6);
    if (s._say && (s._say.t -= dt) <= 0) s._say = null;
    if (s._spark && (s._spark.t += dt) > 0.9) s._spark = null;
    if (s._party !== undefined && (s._party += dt) > 3.6) s._party = undefined;
  },
  controls: [
    cardPanel,
    { type: "select", key: "job", label: "Việc của em", options: JOB_IDS.map(id => ({ value: id, label: id === "free" ? "Quay tự do" : `${JOBS[id].n}. ${JOBS[id].label}` })), onChange: (s, api) => press(s, api, `job:${s.job}`) },
    { type: "slider", key: "deg", label: "Quay cabin vàng: α", min: -MAX_DEG, max: MAX_DEG, step: 1, visible: s => handle(s) === "gold", format: (v, s) => angle(v, s.unit), onChange: s => { wake(s); turnTo(s, s.deg); }, onCommit: commit },
    { type: "slider", key: "twin", label: "Đặt cờ hoặc cabin xanh", min: 0, max: 359, step: 1, visible: s => handle(s) === "twin", format: (v, s) => (s.placed || v !== START[s.job] ? angle(v, s.unit) : "chưa đặt"), onChange: s => { wake(s); markAt(s, s.twin); }, onCommit: commit },
    { type: "heading", label: "Tùy chỉnh" },
    { type: "checkbox", key: "topLamp", label: "Đèn trên: bóng trên đất, cos α" },
    { type: "checkbox", key: "sideLamp", label: "Đèn bên: bóng trên tháp, sin α" },
    { type: "checkbox", key: "snap", label: "Vòng quay bám vào góc đặc biệt" },
    { type: "select", key: "unit", label: "Đơn vị đo góc", options: [{ value: "deg", label: "Độ (°)" }, { value: "rad", label: "Rađian (rad)" }] },
    { type: "select", key: "extra", label: "Vẽ thêm", visible: s => s.job === "free", options: [{ value: "none", label: "Không vẽ thêm" }, { value: "tan", label: "tan α trên trục tang" }, { value: "cot", label: "cot α trên trục côtang" }] },
    { type: "slider", key: "radius", label: "Bán kính vòng quay", ...RADIUS, unit: "m", digits: 0 },
    { type: "select", key: "glow", label: "Màu đèn trên vành", options: Object.entries(GLOWS).map(([value, label]) => ({ value, label })) },
  ],
  readouts: [
    { label: "Góc α", value: s => read(s, () => `${degText(s.deg)} ${radText(s.deg)}`) },
    { label: "Cùng chỗ với", value: s => read(s, () => { const { base, k } = reduce(s.deg); return k === 0 ? "chính nó" : `${degText(base)}, lệch ${num(k, 0)} vòng`; }) },
    { label: "sin α", value: s => read(s, () => valueText(s.deg, "sin", 3).replace("= ", "")) },
    { label: "cos α", value: s => read(s, () => valueText(s.deg, "cos", 3).replace("= ", "")) },
    { label: "tan α", value: s => read(s, () => valueText(s.deg, "tan", 3).replace("= ", "")) },
    { label: "cot α", value: s => read(s, () => valueText(s.deg, "cot", 3).replace("= ", "")) },
    { label: "Vị trí", value: s => read(s, () => quadrantName(s.deg)) },
    { label: "Cung đã đi: R·|α|", value: s => read(s, () => `${s.deg === 0 ? "" : "≈ "}${num(arcLength(s.radius, s.deg), 1)} m`) },
  ],
  pointer: {
    down(p, s, api, view) {
      wake(s);
      const g = geo(view, s);
      const list = s._buttons ?? [];
      const b = list.find(q => q.kind !== "lamp" && inside(q, p, 2)) ?? null;
      if (b) { if (b.off) say(s, "Đặt lên vành trước đã."); else s._press = b.id; return true; }
      const far = Math.hypot(p.x - g.cx, p.y - g.cy);
      const onCard = inside(g.small ? g.card : { ...g.card, h: s._cardH }, p) || inside(g.plate, p);
      if (onCard) return false;
      const what = handle(s), held = what && rim(g, what === "gold" ? s.deg : s.twin);
      const outside = far < g.r * 0.16 || far > Math.max(g.r, g.R * 0.8) + g.cr + (g.small ? 8 : 12);
      const lamp = list.find(q => q.kind === "lamp" && inside(q, p, outside ? 3 : 0));
      if (lamp && (outside || !held || Math.hypot(p.x - held.x, p.y - held.y) > g.cr + 4)) { s._press = lamp.id; return true; } // on a phone the strip touches the wheel's reach
      if (outside) return false;
      if (!what) { if (s.phase !== "run") say(s, LOCKED[s.job] ?? "Cabin đang chốt."); return false; }
      const ang = angleAt(g, p), at = what === "gold" ? s.deg : s.twin, q = rim(g, at);
      const on = Math.hypot(p.x - q.x, p.y - q.y) < g.cr + (g.small ? 12 : 10);
      const gold = rim(g, s.deg);
      if (what === "twin" && !on && s.job === "mirror" && Math.hypot(p.x - gold.x, p.y - gold.y) < g.cr) { say(s, "Cabin vàng đang chốt. Kéo cabin xanh."); return false; }
      s._drag = { what, last: ang, raw: s.deg, off: on ? gap(ang, at) : 0, on, sx: p.x, sy: p.y, moved: false };
      s._say = null;
      return true;
    },
    move(p, s, api, view) {
      const d = s._drag;
      if (!d) return;
      const g = geo(view, s);
      if (Math.hypot(p.x - d.sx, p.y - d.sy) > 5) d.moved = true;
      if (!d.moved || Math.hypot(p.x - g.cx, p.y - g.cy) < g.r * 0.14) return; // too close to the axle to have a direction
      const ang = angleAt(g, p);
      if (d.what === "twin") markAt(s, s.snap ? snap(ang + d.off) : Math.round(ang + d.off));
      else {
        d.raw += gap(d.last, ang);
        d.last = ang;
        if (s.job !== "rope") d.raw = clamp(d.raw, -MAX_DEG, MAX_DEG);
        turnTo(s, settle(d.raw, s.snap && s.job !== "rope"));
        if (s.job !== "rope" && Math.abs(s.deg) === MAX_DEG) say(s, "Dừng ở 3 vòng. Quay ngược lại nhé.");
      }
      api.sync();
    },
    up(p, s, api, view) {
      const g = geo(view, s);
      if (s._press) {
        const b = s._buttons.find(q => q.id === s._press && inside(q, p, 6)); // the unit has two buttons with one id
        s._press = null;
        if (b) press(s, api, b.id);
        return;
      }
      const d = s._drag;
      s._drag = null;
      if (!d) return;
      if (!d.moved) { // a tap calls the cabin to that place, the short way round
        if (d.on) { if (d.what === "gold") say(s, "Giữ và kéo cabin quanh vành."); if (d.what === "twin" && !s.placed) say(s, "Giữ và kéo tới chỗ em chọn."); return; }
        const to = s.snap ? snap(d.last) : Math.round(d.last);
        if (d.what === "twin") markAt(s, to); else turnTo(s, s.deg + (s.job === "rope" ? d.last - s.deg : gap(s.deg, to)));
      }
      commit(s, api);
    },
    hover(p, s, api, view) {
      if (!s._buttons) return;
      const g = geo(view, s);
      const b = s._buttons.find(q => q.kind !== "lamp" && inside(q, p, 2));
      const far = Math.hypot(p.x - g.cx, p.y - g.cy), what = handle(s);
      s._hover = b?.id ?? null;
      let cursor = b && !b.off ? "pointer" : "";
      if (!b && what && far > g.r * 0.16 && far < g.r + g.cr + 8) { s._hover = what; cursor = "grab"; }
      else if (!b) { const lamp = s._buttons.find(q => q.kind === "lamp" && inside(q, p, 3)); if (lamp && far > g.r + g.cr) { s._hover = lamp.id; cursor = "pointer"; } }
      document.querySelector("canvas").style.cursor = cursor;
    },
  },
  draw(ctx, s, view) {
    wake(s);
    const g = geo(view, s), clock = s._clock, a = s._a;
    const rel = s.job === "mirror" && s.phase !== "place";
    const b = rel && s.phase === "told" ? mod360(RELATIONS[relOf(s)].of(a)) : s._b;
    const dark = hidden(s);
    measureCard(ctx, s, g);
    s._buttons = buttons(s, g, ctx);

    // the places that throw a shadow: the golden cabin, and the green one when its light is on
    const m = rim(g, dark ? photoOf(s) : a), n = rim(g, b);
    const lit = [{ ...m, color: GOLD, a: 1 }];
    if (s._twin > 0.02 && (s.job === "mirror" || s.job === "photo")) lit.push({ ...n, color: JADE, a: s._twin });

    ctx.drawImage(paintBackdrop({ ...g, r: g.R }, window.devicePixelRatio || 1), 0, 0, g.w, g.h);
    drawRiver(ctx, g, clock);
    if (!dark) drawLight(ctx, s, g, lit);
    drawTower(ctx, s, g, lit);
    drawWheel(ctx, s, g, dark ? s._b : a);
    if (s._dark > 0.02) { ctx.fillStyle = `rgba(3,7,22,${0.62 * s._dark})`; ctx.fillRect(g.tower.x + g.tower.w, g.lampY + g.lampH, g.lampX - g.tower.x - g.tower.w, g.groundY - g.lampY - g.lampH); }
    const twinOn = s.job === "mirror" || s.job === "photo";
    const spokes = [...(dark ? [] : [m]), ...(twinOn ? [n] : [])];
    drawGround(ctx, s, g, lit);
    const letter = dark ? null : letterSpot(g, a, spokes);
    drawAxes(ctx, s, g, m, [...spokes, ...(s.job === "turn" ? [n] : []), ...(rel && relOf(s) === "phu" ? [rim(g, 45), rim(g, 225)] : [])], !dark, letter);
    drawExtra(ctx, s, g, a);
    if (rel) drawMirror(ctx, s, g, a, b);
    if (s.job === "rope") drawRopeNotes(ctx, s, g);
    ctx.lineCap = "round";
    if (!dark) { line(ctx, GOLD, g.small ? 2 : 3 * g.u, g.cx, g.cy, m.x, m.y); drawAngle(ctx, g, a, letter); }
    if (twinOn) line(ctx, JADE, g.small ? 1.6 : 2.4 * g.u, g.cx, g.cy, n.x, n.y);
    ctx.fillStyle = "#dfe9ff"; disc(ctx, g.cx, g.cy, g.small ? 3 : 5.5 * g.u); ctx.fill(); ctx.strokeStyle = INK; ctx.lineWidth = 1.2; ctx.stroke();
    if (s.job === "rope") drawRope(ctx, s, g, a);

    // places already found in this order
    if (s.job === "shadow" && s.step > 1) ORDERS[s.step].at.forEach((d, i) => { if (s.found & (1 << i)) { const p = rim(g, d); ctx.strokeStyle = "#fff27a"; ctx.lineWidth = 2; disc(ctx, p.x, p.y, g.cr * 0.62); ctx.stroke(); star(ctx, p.x, p.y, g.cr * 0.42); } });
    const what = handle(s), idle = !s._drag && !s._touched;
    const grab = p => { // little arrows along the rim: this can be turned
      if (!idle) return;
      const k = Math.sin(clock * 3) * 3, base = angleAt(g, p);
      for (const sd of [-1, 1]) { const d = base + sd * (((g.cr + (g.small ? 13 : 24 * g.u) + k) / g.r) * 57.3), q = rim(g, d), dir = -toRad(d) - (sd * Math.PI) / 2, size = g.small ? 10 : 17 * g.u; tip(ctx, q.x + 3 * Math.cos(dir), q.y + 3 * Math.sin(dir), dir, size + 6, INK); tip(ctx, q.x, q.y, dir, size, "#fff27a"); }
    };
    const lift = who => (s._drag?.what === who ? 1.12 : s._hover === who && what === who ? 1.06 : 1);
    if (twinOn) { drawCabin(ctx, g, n, JADE, { grow: lift("twin"), clock, dashed: s.phase === "place" && !s.placed && !s._drag }); if (what === "twin") grab(n); }
    if (!dark) { drawCabin(ctx, g, m, GOLD, { grow: lift("gold"), clock, sway: clamp((s.deg - a) * 0.01, -0.35, 0.35) }); if (what === "gold") grab(m); }
    if (s.job === "turn" && what === "twin") grab(rim(g, s._b));
    if (s._spark) { const p = rim(g, s._spark.deg), q = s._spark.t / 0.9; ctx.strokeStyle = `rgba(255,242,122,${1 - q})`; ctx.lineWidth = 4 * (1 - q) + 1; disc(ctx, p.x, p.y, g.cr * (1 + q * 1.8)); ctx.stroke(); }
    drawLamps(ctx, s, g);
    if (s.job === "turn") drawFlag(ctx, g, s._b, clock, s.placed);
    if (s._party !== undefined) fireworks(ctx, g, s._party);

    for (const q of s._buttons) if (q.kind === "tab") drawButton(ctx, s, g, q);
    drawPlate(ctx, s, g);
    drawCard(ctx, s, g);
    for (const q of s._buttons) if (q.kind !== "tab") drawButton(ctx, s, g, q);
    if (s._say) {
      const size = g.small ? 11 : 15, w = Math.min(widthOf(ctx, s._say.text, size, 700) + 22, g.w - 10), x = clamp(g.cx - w / 2, 5, g.w - w - 5), y = g.cy + g.r * 0.3, h = size * 2;
      ctx.globalAlpha = clamp(s._say.t * 3, 0, 1); ctx.fillStyle = "#fff"; rr(ctx, x, y, w, h, h / 2); ctx.fill();
      fit(ctx, s._say.text, x + w / 2, y + h / 2 + 0.5, w - 14, { size, weight: 700, color: INK, align: "center" }); ctx.globalAlpha = 1;
    }
    ctx.fillStyle = "rgba(6,12,32,.9)"; ctx.fillRect(0, g.h - g.foot, g.w, g.foot);
    fit(ctx, g.small ? `1 đơn vị = bán kính = ${s.radius} m · lệch tới ${TOL}° vẫn tính đúng · cảnh vẽ minh họa` : `1 đơn vị = bán kính = ${s.radius} m. Hai chùm sáng song song, chiếu thẳng xuống và chiếu ngang. Lệch tới ${TOL}° vẫn tính là đúng. Cảnh vẽ minh họa, không theo tỉ lệ.`, g.w / 2, g.h - g.foot / 2 + 0.5, g.w - 12, { size: g.small ? 9 : 11.5, weight: 500, color: "#b9c8ea", align: "center" });
  },
});
