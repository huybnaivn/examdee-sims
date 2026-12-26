import { mount, fmt, clamp } from "../../kit/v1/kit.js";
import {
  STATIONS, ORGANS, MUSCLE, PHASES, PLACES, SCENES, GUESS_KEY, DONE_KEY, ANSWERS, QUESTIONS, HOME, RA, RV, PA, LUNG, PV, LA, LV, AO, BODY, VC,
  RATE, LUMEN, ESV, PASSIVE, KICK, ATR, STREAK, SLOW, T_ATRIA, T_VENT, BLOOD, REST, VESSELS, ALL_SEEN, CAP,
  initialState, sanitize, step, phaseAt, valves, next, gateOpen, rich, here, passes, nameOf, midName, drive, newOrder, arrive, locked,
  squeeze, stepPump, isFull, pumpText, oneMinute, started, topRate, day, supply, daySolved, dayDone, dayText,
  river, probeAt, measuring, riverDone, riverText, speedText, vitals,
} from "./model.js";

const FONT = 'system-ui, -apple-system, "Segoe UI", Roboto, sans-serif';
const TAU = Math.PI * 2;
const INK = "#123a40", DEEP = "#0f4850", BRIGHT = "#f0334a", DARK = "#8a1538", OXY = "#1b8fe8", CO2 = "#66707f";
const YELLOW = "#ffc531", GOOD = "#0f8a5f", BAD = "#c2410c", WALL = "#ffb3a6", WALL_EDGE = "#c4485b", THIN = "#fff4e2", THIN_EDGE = "#a98f74";
const DRIVERS = { ti: { name: "Tí", hat: "#ffc531", vest: "#1f9e8f" }, na: { name: "Na", hat: "#7a5af8", vest: "#ff8a5c" }, bo: { name: "Bo", hat: "#2fb35e", vest: "#3b6fe0" } };
const TAB = ["Giao một vòng", "Làm trái tim", "Một ngày của nhà Minh", "Đo dọc đường"];
const PASS_ASK = [["one", "1 lần"], ["two", "2 lần"], ["four", "4 lần"]];
const A_ASK = [["artery", "Động mạch"], ["vein", "Tĩnh mạch"]];
const SIDE_ASK = [["right", "Bên phải nhiều hơn"], ["same", "Hai bên bằng nhau"], ["left", "Bên trái nhiều hơn"]];
const BLOOD_ASK = [["new", "Tim tạo máu mới"], ["same", "Chính máu đó quay vòng"]];
const PACE_ASK = [["faster", "Nhanh hơn"], ["same", "Như cũ"], ["slower", "Chậm hơn"]];
const NARROW_ASK = [["enough", "Đủ máu"], ["short", "Vẫn thiếu máu"]];
const SLOW_ASK = [["aorta", "Động mạch chủ"], ["cap", "Mao mạch"], ["cava", "Tĩnh mạch chủ"]];
const WHY_ASK = [["far", "Vì xa tim"], ["tiny", "Vì mỗi mao mạch quá bé"], ["area", "Vì tổng tiết diện lớn nhất"]];
const HEART_ASK = [["right", "Bên phải"], ["middle", "Ở giữa, mỏm lệch trái"], ["left", "Hẳn bên trái"]];
const NARROW_TEST = 95; // nhịp/phút: fast enough to have really tried it

const rnd = (a, b = 0) => { const v = Math.sin(a * 12.9898 + b * 78.233) * 43758.5453; return v - Math.floor(v); };
const mix = (a, b, t) => a + (b - a) * t;
const ease = t => { const q = clamp(t, 0, 1); return q * q * (3 - 2 * q); };
const hex = c => [1, 3, 5].map(i => parseInt(c.slice(i, i + 2), 16));
const blend = (a, b, t) => { const p = hex(a), q = hex(b); return `rgb(${p.map((v, i) => Math.round(mix(v, q[i], clamp(t, 0, 1)))).join(",")})`; };
const inBox = (p, b, pad = 0) => p.x >= b.x - pad && p.x <= b.x + b.w + pad && p.y >= b.y - pad && p.y <= b.y + b.h + pad;

// ---------- text and small shapes ----------
const setFont = (ctx, size, weight) => { ctx.font = `${weight} ${size}px ${FONT}`; };
function txt(ctx, text, x, y, { size = 13, weight = 600, color = INK, align = "left", max = 0, halo = "" } = {}) {
  setFont(ctx, size, weight);
  if (max) { const w = ctx.measureText(text).width; if (w > max) setFont(ctx, Math.max(7.5, (size * max) / w), weight); }
  ctx.textAlign = align;
  ctx.textBaseline = "middle";
  if (halo) { ctx.strokeStyle = halo; ctx.lineWidth = size * 0.3; ctx.lineJoin = "round"; ctx.strokeText(text, x, y); }
  ctx.fillStyle = color;
  ctx.fillText(text, x, y);
}
function wrap(ctx, text, max) {
  const out = [""];
  for (const word of text.split(" ")) {
    const t = out.at(-1) ? `${out.at(-1)} ${word}` : word;
    if (ctx.measureText(t).width <= max || !out.at(-1)) out[out.length - 1] = t;
    else out.push(word);
  }
  return out;
}
/** Wrapped text centred on y, shrunk until it fits. */
function block(ctx, text, x, y, max, height, { size, weight = 600, color = INK, align = "left" }) {
  let rows;
  for (; ; size -= 0.5) {
    setFont(ctx, size, weight);
    rows = wrap(ctx, text, max);
    if ((rows.length * size * 1.24 <= height && rows.every(r => ctx.measureText(r).width <= max)) || size <= 8) break;
  }
  rows.forEach((row, i) => txt(ctx, row, x, y + (i - (rows.length - 1) / 2) * size * 1.24, { size, weight, color, align }));
}
const rr = (ctx, x, y, w, h, r) => { ctx.beginPath(); ctx.roundRect(x, y, w, h, Math.max(0, Math.min(r, w / 2, h / 2))); };
const disc = (ctx, x, y, a, b = a, rot = 0) => { ctx.beginPath(); ctx.ellipse(x, y, Math.max(0, a), Math.max(0, b), rot, 0, TAU); };
/** Closed smooth curve through points, scaled by q about the centre c. */
function blob(ctx, pts, c = [0, 0], q = 1, fresh = true) {
  const p = pts.map(([x, y]) => [c[0] + (x - c[0]) * q, c[1] + (y - c[1]) * q]), n = p.length;
  if (fresh) ctx.beginPath();
  ctx.moveTo(...p[0]);
  for (let i = 0; i < n; i++) {
    const [a, b, d, e] = [p[(i + n - 1) % n], p[i], p[(i + 1) % n], p[(i + 2) % n]];
    ctx.bezierCurveTo(b[0] + (d[0] - a[0]) / 6, b[1] + (d[1] - a[1]) / 6, d[0] - (e[0] - b[0]) / 6, d[1] - (e[1] - b[1]) / 6, d[0], d[1]);
  }
  ctx.closePath();
}
function heartPath(ctx, x, y, r) {
  ctx.beginPath();
  ctx.moveTo(x, y + r * 0.95);
  ctx.bezierCurveTo(x - r * 1.5, y - r * 0.05, x - r * 0.75, y - r * 1.15, x, y - r * 0.35);
  ctx.bezierCurveTo(x + r * 0.75, y - r * 1.15, x + r * 1.5, y - r * 0.05, x, y + r * 0.95);
  ctx.closePath();
}

const cache = new Map();
/** Static drawing kept in an offscreen canvas; only the last few are kept. */
function still(key, w, h, paint) {
  let c = cache.get(key);
  if (!c) {
    const dpr = window.devicePixelRatio || 1;
    c = document.createElement("canvas");
    c.width = Math.ceil(w * dpr); c.height = Math.ceil(h * dpr);
    const q = c.getContext("2d");
    q.scale(dpr, dpr);
    paint(q);
    if (cache.size > 8) cache.delete(cache.keys().next().value);
    cache.set(key, c);
  }
  return c;
}

// ---------- the town, in its own coordinates (900 × 712; x from 55 to 955) ----------
const TOWN = { x0: 55, x1: 955, h: 712, cx: 505, cy: 353 };
const HEART_VIEW = { x: 500, y: 392, w: 620, h: 350 }; // what the pump mission looks at
const VW = 50; // width of a main canal
/** A polyline with rounded corners, plus the distance along it. */
function route(points, r = 44) {
  const out = [points[0]];
  for (let i = 1; i < points.length - 1; i++) {
    const [a, b, c] = [points[i - 1], points[i], points[i + 1]];
    const la = Math.hypot(b[0] - a[0], b[1] - a[1]), lc = Math.hypot(c[0] - b[0], c[1] - b[1]), q = Math.min(r, la / 2, lc / 2);
    const p = [b[0] + ((a[0] - b[0]) * q) / la, b[1] + ((a[1] - b[1]) * q) / la], s = [b[0] + ((c[0] - b[0]) * q) / lc, b[1] + ((c[1] - b[1]) * q) / lc];
    for (let j = 0; j <= 8; j++) { const t = j / 8, u = 1 - t; out.push([u * u * p[0] + 2 * u * t * b[0] + t * t * s[0], u * u * p[1] + 2 * u * t * b[1] + t * t * s[1]]); }
  }
  out.push(points.at(-1));
  const len = [0];
  for (let i = 1; i < out.length; i++) len.push(len[i - 1] + Math.hypot(out[i][0] - out[i - 1][0], out[i][1] - out[i - 1][1]));
  return { pts: out, len, total: len.at(-1) };
}
function along(path, d) {
  d = clamp(d, 0, path.total);
  let i = 1;
  while (i < path.len.length - 1 && path.len[i] < d) i++;
  const [a, b] = [path.pts[i - 1], path.pts[i]], k = (d - path.len[i - 1]) / (path.len[i] - path.len[i - 1] || 1);
  return { x: mix(a[0], b[0], k), y: mix(a[1], b[1], k), a: Math.atan2(b[1] - a[1], b[0] - a[0]) };
}
const line = (ctx, path) => { ctx.beginPath(); path.pts.forEach((p, i) => ctx[i ? "lineTo" : "moveTo"](...p)); };

const SHOP_X = [235, 375, 515, 655, 795];
const SHOP = { y: 588, w: 114, h: 92 };
const RAIL = 566, SUMP = 691; // the canal in front of the shops and the one behind them
const ARCH = 218, FORK = 142;
const TRUNK = [[452, 392], [452, FORK], [632, FORK], [648, 92], [705, 62]];
const LUNG_OUT = [[705, 62], [770, 84], [785, 140], [785, 315], [700, 315]];
const CANALS = {
  cava: { path: route([[852, SUMP], [142, SUMP], [142, 315], [302, 315]]), kind: "vein", rich: false, at: VC },
  trunk: { path: route([[452, 392], [452, FORK], [604, FORK]], 34), kind: "artery", rich: false, at: PA },
  trunkL: { path: route([[452, 300], [452, FORK], [322, FORK]], 34), kind: "artery", rich: false, at: PA },
  pulm: { path: route([[785, 118], [785, 315], [700, 315]]), kind: "vein", rich: true, at: PV },
  aorta: { path: route([[540, 392], [540, ARCH], [892, ARCH], [892, RAIL], [206, RAIL]]), kind: "artery", rich: true, at: AO },
};
const ROOT = { trunk: route([[452, 390], [452, 236]]), aorta: route([[540, 390], [540, 263]]) };
const DOCK = [[352, 300], [408, 428], [452, 240], [705, 62], [785, 282], [650, 300], [592, 428], [892, 308], [0, 623], [142, 496]];
const GATE = { [RA]: [368, 366], [RV]: [452, 382], [LA]: [622, 366], [LV]: [540, 382] };
const SIGN = { [PA]: [496, 80], [PV]: [882, 152], [AO]: [884, 408], [VC]: [148, 400], [LUNG]: [283, 66] };

const legs = new Map();
/** The way from one station to the next, and how far along it the valve sits (−1: no valve). */
function leg(from, organ) {
  const key = `${from}/${organ}`;
  if (!legs.has(key)) {
    const x = SHOP_X[organ], home = [x, DOCK[BODY][1]];
    const pts = {
      [RA]: [DOCK[RA], GATE[RA], DOCK[RV]],
      [RV]: [DOCK[RV], [452, 420], GATE[RV], DOCK[PA]],
      [PA]: [DOCK[PA], ...TRUNK.slice(1)],
      [LUNG]: [...LUNG_OUT.slice(0, 3), DOCK[PV]],
      [PV]: [DOCK[PV], [785, 315], [700, 315], DOCK[LA]],
      [LA]: [DOCK[LA], GATE[LA], DOCK[LV]],
      [LV]: [DOCK[LV], [540, 420], GATE[LV], [540, ARCH], [892, ARCH], DOCK[AO]],
      [AO]: [DOCK[AO], [892, RAIL], [x, RAIL], home],
      [BODY]: [home, [x, SUMP], [142, SUMP], DOCK[VC]],
      [VC]: [DOCK[VC], [142, 315], [302, 315], DOCK[RA]],
    }[from];
    const path = route(pts, 30);
    let gate = -1;
    if (GATE[from]) {
      let best = 1e9;
      for (let d = 0; d <= path.total; d += 2) { const p = along(path, d), q = Math.hypot(p.x - GATE[from][0], p.y - GATE[from][1]); if (q < best) { best = q; gate = d; } }
      gate -= 14; // the raft waits just before the leaflets
    }
    legs.set(key, { path, gate });
  }
  return legs.get(key);
}
const dockOf = (i, organ) => (i === BODY ? [SHOP_X[organ], DOCK[BODY][1]] : DOCK[i]);

// the heart, seen from the front: the person's right side is on the left of the picture
const up = pts => pts.map(([x, y]) => [x, y - 12]);
const MUSCLE_WALL = up([[284, 322], [312, 272], [385, 262], [430, 284], [500, 304], [568, 284], [610, 264], [682, 262], [724, 300], [724, 352], [708, 392], [706, 440], [680, 506], [612, 558], [545, 546], [470, 528], [390, 510], [326, 468], [300, 408], [286, 362]]);
const CHAMBER = {
  [RA]: { c: [356, 318], pts: up([[298, 318], [322, 282], [384, 276], [418, 306], [416, 354], [384, 380], [326, 378], [300, 350]]) },
  [RV]: { c: [412, 434], pts: up([[320, 404], [385, 397], [468, 394], [484, 430], [486, 490], [452, 508], [392, 488], [342, 450]]) },
  [LA]: { c: [648, 318], pts: up([[582, 316], [608, 280], [662, 274], [706, 302], [708, 350], [682, 378], [618, 380], [586, 356]]) },
  [LV]: { c: [588, 436], pts: up([[518, 404], [566, 396], [640, 398], [662, 432], [642, 484], [598, 518], [552, 500], [524, 452]]) },
};
const ROOM_LABEL = { [RA]: [357, 352], [RV]: [410, 483], [LA]: [647, 352], [LV]: [592, 484] };

// ---------- layout ----------
function geo(view, s) {
  const { w, h } = view, small = w < 560 || h < 470;
  const head = small ? 50 : 84, foot = small ? 14 : 22, trayH = small ? 64 : 124;
  const map = { x: 0, y: head, w, h: h - head - foot - trayH };
  const zoom = ease(s._zoom ?? 0);
  const k0 = Math.min(w / (TOWN.x1 - TOWN.x0), map.h / TOWN.h), k1 = Math.min(w / HEART_VIEW.w, map.h / HEART_VIEW.h);
  const g = { w, h, small, head, foot, trayH, map, k0, k1, zoom, k: k0 * (k1 / k0) ** zoom };
  const z = k1 === k0 ? 0 : (1 / g.k - 1 / k0) / (1 / k1 - 1 / k0); // so the centre glides without swinging
  g.cx = mix(TOWN.cx, HEART_VIEW.x, z); g.cy = mix(TOWN.cy, HEART_VIEW.y, z);
  g.X = x => w / 2 + (x - g.cx) * g.k;
  g.Y = y => map.y + map.h / 2 + (y - g.cy) * g.k;
  g.back = p => ({ x: (p.x - w / 2) / g.k + g.cx, y: (p.y - map.y - map.h / 2) / g.k + g.cy });
  g.tray = { x: small ? 4 : 14, y: h - foot - trayH + (small ? 2 : 6), w: w - (small ? 8 : 28), h: trayH - (small ? 4 : 10) };
  g.fs = small ? 9.5 : 12.5;
  g.r = small ? 11.5 : 24; // raft
  g.torso = small ? { x: 4, y: map.y + map.h - 66, w: 58, h: 64 } : { x: 16, y: map.y + map.h - 158, w: 128, h: 150 };
  // river
  const m = small ? 6 : 30, stream = map.h * (small ? 0.4 : 0.42);
  g.stream = { x: m, w: w - 2 * m, y: map.y + (small ? 14 : 26), h: stream - (small ? 10 : 20) };
  g.board = { x: small ? 4 : 14, w: w - (small ? 8 : 28), y: map.y + stream + (small ? 5 : 10), h: map.h - stream - (small ? 7 : 14) };
  // day: window, rate track, artery
  const t = g.tray;
  g.window = { x: t.x + (small ? 4 : 8), y: t.y + (small ? 4 : 8), w: small ? 66 : 150, h: t.h - (small ? 8 : 16) };
  const narrow = s.place === "day" && s.scene === "narrow" && started(s);
  g.tube = small ? { ...g.window, w: 84 } : { x: g.window.x + g.window.w + 12, y: g.window.y, w: 150, h: g.window.h };
  const left = (narrow ? g.tube.x + g.tube.w : g.window.x + g.window.w) + (small ? 12 : 26), right = t.x + t.w - (small ? 12 : 26);
  g.track = { x: left, w: right - left - (small ? 0 : 172), y: t.y + (small ? 28 : 41), h: small ? 8 : 11 };
  g.meter = { x: left, w: g.track.w, y: t.y + (small ? 42 : 69), h: small ? 7 : 13 };
  g.side = { x: right - 150, w: 156, y: t.y + 10, h: t.h - 20 };
  return g;
}
const rateX = (g, v) => g.track.x + ((v - RATE.min) / (RATE.max - RATE.min)) * g.track.w;

/** The question waiting for a guess, or null. */
function question(s) {
  wake(s);
  if (s.place === "ride") {
    if (s.guessPass === "none" && !s.traceLen && !s.rounds) return { key: "guessPass", text: "Đoán trước: đi trọn một vòng, bè sẽ qua tim mấy lần?", opts: PASS_ASK };
    if (here(s) === RV && !s._ride && !s.namedA && s.guessA === "none") return { key: "guessA", text: "Mạch A đưa máu nghèo O₂ từ tim lên phổi. Nó là động mạch hay tĩnh mạch?", opts: A_ASK };
  } else if (s.place === "pump") {
    if (s.guessSide === "none" && !s.beats && s.beat === "rest" && !s.kicked) return { key: "guessSide", text: "Thành tâm thất trái dày hơn. Vậy mỗi nhịp, bên nào đẩy đi nhiều máu hơn?", opts: SIDE_ASK };
    if (s._won.pump && !s.minute && !s._min && s.guessBlood === "none") return { key: "guessBlood", text: `Mỗi phút tim bơm ${fmt(oneMinute().each, 2)} L, mà cơ thể chỉ có khoảng ${fmt(BLOOD / 1000, 1)} L máu. Lấy đâu ra máu?`, opts: BLOOD_ASK };
  } else if (s.place === "day") {
    if (!started(s)) return { key: GUESS_KEY[s.scene], text: "Em đoán:", opts: s.scene === "narrow" ? NARROW_ASK : PACE_ASK };
  } else if (s.guessSlow === "none" && !s.seen) return { key: "guessSlow", text: "Em đoán máu chảy chậm nhất ở:", opts: SLOW_ASK };
  else if (s.seen === ALL_SEEN && s.whySlow !== "area") return { key: "whySlow", text: "Vì sao máu chảy chậm nhất ở mao mạch?", opts: WHY_ASK };
  return null;
}

/** Buttons drawn in the scene. Each one also exists in the panel. */
function buttons(s, g) {
  const out = [], { small, tray: t } = g, r = small ? 11 : 18;
  PLACES.forEach((id, i) => out.push(small
    ? { kind: "tab", place: id, n: i + 1, r, x: g.w - 14 - (1 - (i % 2)) * 24, y: 13 + Math.floor(i / 2) * 24 }
    : { kind: "tab", place: id, n: i + 1, r, x: g.w - 34 - (3 - i) * 43, y: 32 }));
  const row = (list, x, y, w, h, max) => {
    const gap = small ? 4 : 12, bw = Math.min(max, (w - gap * (list.length - 1)) / list.length), x0 = x + (w - bw * list.length - gap * (list.length - 1)) / 2;
    list.forEach((b, i) => out.push({ kind: "pill", x: x0 + i * (bw + gap), y, w: bw, h, ...b }));
  };
  const q = question(s), h = small ? 27 : 44;
  if (q) {
    const day = s.place === "day", x = day ? g.window.x + g.window.w + (small ? 6 : 20) : t.x + (small ? 4 : 14);
    row(q.opts.map(([v, text]) => ({ id: `${q.key}-${v}`, text, set: [q.key, v], wrong: s[q.key] === v })), x, t.y + t.h - h - (small ? 4 : 10), t.x + t.w - x - (small ? 4 : 14), h, 230);
  } else if (s.place === "ride" && s.traceLen === STATIONS.length && !s._ride) {
    row([{ id: "order", text: "Đơn tiếp theo ▸", act: "order", hot: true }], small ? t.x + t.w - 116 : t.x + t.w - 206, t.y + (t.h - h) / 2, small ? 112 : 190, h, 190);
  } else if (s.place === "pump" && s._won.pump && s.guessBlood !== "none" && !s._min) {
    out.push({ kind: "pill", id: "minute", act: "minute", text: s.minute ? "Xem lại 1 phút" : "Bơm 1 phút", hot: !s.minute, x: small ? g.w - 82 : g.w - 158, y: g.map.y + g.map.h - (small ? 30 : 50), w: small ? 78 : 142, h: small ? 26 : 40 });
  } else if (s.place === "day" && s[DONE_KEY[s.scene]] && !dayDone(s)) {
    const b = small ? { x: g.w - 104, y: g.map.y + 4, w: 100, h: 26 } : { x: g.side.x, y: g.side.y + g.side.h / 2 - 24, w: g.side.w - 6, h: 48 };
    out.push({ kind: "pill", id: "scene", act: "scene", text: "Cảnh tiếp theo ▸", hot: true, ...b });
  }
  return out;
}
const hitButton = (b, p) => (b.r ? Math.hypot(p.x - b.x, p.y - b.y) <= b.r + 2 : inBox(p, b, 2));

/** Which station of the town is under the finger? Returns { i, organ } or null. */
function stationAt(g, p) {
  const q = g.back(p), pad = g.small ? 10 : 4;
  for (const [k, x] of SHOP_X.entries()) if (Math.abs(q.x - x) <= SHOP.w / 2 + pad && q.y >= SHOP.y - 4 && q.y <= SHOP.y + SHOP.h + 6) return { i: BODY, organ: k };
  for (const [i, [x, y]] of Object.entries(SIGN)) if (Math.abs(p.x - g.X(x)) <= (g.small ? 28 : 48) && Math.abs(p.y - g.Y(y)) <= (g.small ? 13 : 20)) return { i: Number(i) };
  if (q.y > 252 && q.y < 520) for (const [i, { c, pts }] of Object.entries(CHAMBER)) {
    const xs = pts.map(v => v[0]), ys = pts.map(v => v[1]);
    if (((q.x - c[0]) / ((Math.max(...xs) - Math.min(...xs)) / 2 + pad)) ** 2 + ((q.y - c[1]) / ((Math.max(...ys) - Math.min(...ys)) / 2 + pad)) ** 2 < 1.15) return { i: Number(i) };
  }
  if (q.y < 126 && ((q.x > 160 && q.x < 408) || (q.x > 584 && q.x < 832))) return { i: LUNG };
  let best = null, reach = VW / 2 + 10 + pad;
  for (const c of Object.values(CANALS)) for (let d = 0; d <= c.path.total; d += 8) {
    const v = along(c.path, d), e = Math.hypot(v.x - q.x, v.y - q.y);
    if (e < reach) { reach = e; best = { i: c.at }; }
  }
  return best;
}

// ---------- what the learner does ----------
const pumpDone = s => s.streak >= STREAK || s.minute || s.guessBlood !== "none";
/** A state that arrives from the host is shown as it is and wins nothing by itself. */
function wake(s) {
  if (s._won) return;
  s._clock = 0;
  s._won = { ride: s.rounds > 0, pump: pumpDone(s), day: dayDone(s), river: riverDone(s) };
  s._told = { ...locked(s), guessPass: s.rounds > 0, guessSlow: s.seen === ALL_SEEN };
  s._zoom = s.place === "pump" ? 1 : 0;
  s._last = null;
}
const tidy = v => Math.round(v * 1000) / 1000; // for event data
const speak = (s, text, tone = "", time = 0) => { s._say = { text, tone, t: time || 1e9, place: s.place }; };
function win(s, api, place) {
  if (s._won[place]) return;
  s._won[place] = true;
  s._party = { t: 0 };
  api.emit("mission-done", { mission: PLACES.indexOf(place) + 1 }, "goal");
}
/** The learner has now seen the answer to a guess. */
function settle(s, api, key) {
  if (s._told[key]) return;
  s._told[key] = true;
  if (s[key] === ANSWERS[key]) api.emit("prediction-correct", { question: QUESTIONS.indexOf(key) + 1 }, "goal");
}
function setGuess(s, api, key, value) {
  if (locked(s)[key]) return;
  s[key] = value;
  afterGuess(s, api, key);
  api.emit("param", { key, value }, "param");
  api.sync();
}
function afterGuess(s, api, key) {
  wake(s);
  if (s[key] === "none") return;
  const pick = (list, v) => list.find(o => o[0] === v)[1].toLowerCase();
  if (key === "guessPass") speak(s, `Em đoán ${pick(PASS_ASK, s[key])}. Kéo bè hồng cầu sang chặng tiếp theo rồi đếm nhé!`);
  if (key === "guessA") speak(s, `Em đoán ${pick(A_ASK, s[key])}. Kéo bè lên mạch A xem biển tên nhé!`);
  if (key === "guessSide") speak(s, "Hai ống đo ở dưới sẽ trả lời. Bóp hai tâm nhĩ trước, rồi bóp hai tâm thất.");
  if (key === "guessBlood" && !s.minute) runMinute(s, api);
  if (Object.values(GUESS_KEY).includes(key)) { s._say = null; s.rate = REST.rate; }
  if (key === "guessSlow") speak(s, "Kéo bè xuôi dòng, đi hết bảy đoạn. Đồng hồ sẽ vẽ lại những gì đo được.");
  if (key === "whySlow") { s._say = null; if (riverDone(s)) win(s, api, "river"); }
  if (key === "guessHeart") {
    settle(s, api, key);
    speak(s, s.guessHeart === "middle" ? "Đúng! Tim nằm giữa hai lá phổi, mỏm tim lệch sang trái nên nghe đập rõ hơn ở bên trái." : "Tim nằm ở giữa, giữa hai lá phổi. Mỏm tim lệch sang trái nên ta nghe đập rõ ở bên trái và dễ tưởng nhầm.", s.guessHeart === "middle" ? "good" : "", 9);
  }
}
function goTo(s, api, place, viaPanel) {
  finishRide(s, api);
  s.place = place;
  s._say = null; s._last = null; s._min = null;
  if (!viaPanel) api.emit("param", { key: "place", value: place }, "param");
  api.sync();
}

function steer(s, api, to, organ = null) {
  wake(s);
  finishRide(s, api);
  const from = here(s);
  if (to === BODY && next(from) === BODY && organ !== null && organ !== s.organ) {
    s._no = { i: BODY, organ, t: 0 };
    return speak(s, `Đơn này của ${ORGANS[s.organ].mid}, không phải ${ORGANS[organ].mid}. Động mạch chủ có nhánh riêng tới từng nơi: chọn đúng nhà đang gọi.`, "bad");
  }
  const r = drive(s, to);
  if (r.same) return speak(s, `Bè đang ở đây rồi. Kéo bè sang chặng tiếp theo của dòng máu.`);
  api.emit("trace-step", { station: to + 1, correct: r.ok ? 1 : 0 });
  if (!r.ok) {
    s._no = { i: to, organ: organ ?? s.organ, t: 0 };
    s._shake = 0.5;
    speak(s, r.why, "bad");
  } else {
    s._ride = { from, to, d: 0, done: r.done, wait: false };
    s._say = null;
  }
  api.sync();
}
/** The raft has reached its station. */
function finishRide(s, api) {
  const r = s._ride;
  if (!r) return;
  s._ride = null;
  if (r.to === LUNG || r.to === BODY) s._swap = 0;
  s._pop = { i: r.to, t: 0 };
  speak(s, arrive(s, r.to), r.done || r.to === PA || r.to === PV ? "good" : "");
  if (r.to === PA) settle(s, api, "guessA");
  if (r.done) {
    settle(s, api, "guessPass");
    api.emit("path-traced", { mistakes: s.traceMistakes }, "goal");
    win(s, api, "ride");
  }
  api.sync();
}
function order(s, api, organ, viaPanel) {
  finishRide(s, api);
  newOrder(s, organ);
  s._swap = null; s._no = null;
  speak(s, `Đơn mới: ${ORGANS[s.organ].mid} đang cần O₂. Bè lại ở tĩnh mạch chủ. Nhớ đường chưa?`);
  if (!viaPanel) api.emit("param", { key: "organ", value: s.organ }, "param");
  api.sync();
}

function press(s, api, part) {
  wake(s);
  if (s._min) return;
  const r = squeeze(s, part);
  s._last = r.ok ? null : r;
  s._say = null;
  if (r.ok) api.emit("squeezed", { part: part === "atria" ? 1 : 2 });
  else s._shake = 0.4;
  api.sync();
}
function runMinute(s, api) {
  s._min = { t: 0 };
  s._say = null;
  api.sync();
}
function endMinute(s, api) {
  const m = oneMinute();
  s._min = null;
  s.minute = true;
  speak(s, `Bè cắm cờ về chỗ cũ sau khoảng ${fmt(m.lap, 0)} giây, và cơ thể vẫn có ${fmt(BLOOD / 1000, 1)} L máu. Không có máu mới mỗi vòng: chính máu đó chạy đi chạy lại.`, "good");
  settle(s, api, "guessBlood");
  api.emit("minute-pumped", { eachSide: tidy(m.each), blood: BLOOD / 1000, lap: tidy(m.lap), beats: m.beats }, "result");
  api.sync();
}

const capRate = s => { s.rate = Math.round(clamp(s.rate, RATE.min, topRate(s))); };
/** The learner lets go of the rate or of the narrowed artery. */
function report(s, api) {
  wake(s);
  if (!started(s)) return;
  const d = day(s);
  api.emit("cardiac-output", { heartRate: d.rate, strokeVolume: tidy(d.sv), cardiacOutput: tidy(d.output), cycleDuration: tidy(d.period), need: tidy(d.target), meanPressure: tidy(d.mean), lumen: tidy(d.lumen * 100) }, "result");
  if (s.scene === "narrow" && s.lumen === LUMEN.min && d.rate >= NARROW_TEST) settle(s, api, "guessNarrow");
  const key = DONE_KEY[s.scene];
  if (daySolved(s) && !s[key]) {
    s[key] = true;
    if (s.scene !== "narrow") settle(s, api, GUESS_KEY[s.scene]); // that guess is about a faster heart: only the test above answers it
    api.emit("day-solved", { scene: SCENES.indexOf(s.scene) + 1, heartRate: d.rate, cardiacOutput: tidy(d.output) }, "goal");
    s._party = { t: 0 };
    if (dayDone(s)) win(s, api, "day");
  }
  api.sync();
}
function setScene(s, api, scene, viaPanel) {
  Object.assign(s, { scene, rate: REST.rate, _say: null });
  if (!viaPanel) api.emit("param", { key: "scene", value: scene }, "param");
  api.sync();
}
function measure(s, api) {
  wake(s);
  const i = measuring(s);
  if (i < 0 || (s.seen >> i) & 1) return;
  s.seen |= 1 << i;
  if (s._say) s._say = null;
  const v = river(i + 0.5);
  api.emit("measured", { vessel: i + 1, pressure: tidy(v.mean), speed: tidy(v.speed), area: tidy(v.area) }, "result");
  if (s.seen === ALL_SEEN) { settle(s, api, "guessSlow"); api.sync(); }
}

// ---------- the static town ----------
function canal(ctx, path, { w = VW, kind, rich: r, arrows = true, cap = false, shadow = true }) {
  ctx.lineCap = "butt"; ctx.lineJoin = "round";
  const stroke = (width, color) => { ctx.lineWidth = width; ctx.strokeStyle = color; line(ctx, path); ctx.stroke(); };
  const art = kind === "artery", k = w / VW;
  if (cap) ctx.lineCap = "round";
  if (shadow) stroke(w + (art ? 26 : 16) * k, "rgba(14,70,74,.14)");
  stroke(w + (art ? 20 : 10) * k, art ? WALL_EDGE : THIN_EDGE);
  stroke(w + (art ? 15 : 6) * k, art ? WALL : THIN);
  stroke(w + 1, "rgba(80,8,30,.55)");
  stroke(w - 2, r ? BRIGHT : DARK);
  stroke(w * 0.52, r ? "rgba(255,120,120,.28)" : "rgba(205,70,105,.24)");
  if (!arrows) return;
  ctx.strokeStyle = "rgba(255,255,255,.5)"; ctx.lineWidth = 4.5 * k; ctx.lineCap = ctx.lineJoin = "round";
  for (let d = 52; d < path.total - 20; d += 92) {
    const p = along(path, d), q = 9 * k;
    ctx.save(); ctx.translate(p.x, p.y); ctx.rotate(p.a);
    ctx.beginPath(); ctx.moveTo(-q * 0.6, -q); ctx.lineTo(q * 0.6, 0); ctx.lineTo(-q * 0.6, q); ctx.stroke(); ctx.restore();
  }
}
function house(ctx, x, y, k, roof, wall = "#fffdf6") {
  ctx.fillStyle = "rgba(14,70,74,.16)"; disc(ctx, x, y + 1, 21 * k, 5 * k); ctx.fill();
  ctx.fillStyle = wall; ctx.fillRect(x - 15 * k, y - 20 * k, 30 * k, 20 * k);
  ctx.fillStyle = "rgba(14,70,74,.1)"; ctx.fillRect(x + 4 * k, y - 20 * k, 11 * k, 20 * k);
  ctx.fillStyle = roof; ctx.beginPath(); ctx.moveTo(x - 20 * k, y - 19 * k); ctx.lineTo(x, y - 37 * k); ctx.lineTo(x + 20 * k, y - 19 * k); ctx.closePath(); ctx.fill();
  ctx.fillStyle = "#4bb8ad"; ctx.fillRect(x - 10 * k, y - 15 * k, 7 * k, 7 * k);
  ctx.fillStyle = "#8a5a44"; ctx.fillRect(x + 3 * k, y - 12 * k, 7 * k, 12 * k);
}
function tree(ctx, x, y, k, tone = "#4fae8f") {
  ctx.fillStyle = "rgba(14,70,74,.14)"; disc(ctx, x, y + 1, 12 * k, 3.4 * k); ctx.fill();
  ctx.fillStyle = "#8a6a4e"; ctx.fillRect(x - 1.8 * k, y - 11 * k, 3.6 * k, 11 * k);
  ctx.fillStyle = tone; disc(ctx, x, y - 20 * k, 11 * k, 13 * k); ctx.fill();
  ctx.fillStyle = "rgba(255,255,255,.28)"; disc(ctx, x - 4 * k, y - 25 * k, 3.6 * k, 5 * k); ctx.fill();
}
const LUNG_PTS = [[396, 16], [345, -4], [252, 8], [192, 56], [170, 122], [226, 134], [320, 130], [384, 120], [404, 74]];
const flip = pts => pts.map(([x, y]) => [992 - x, y]);

function paintLand(ctx, g) {
  const sky = ctx.createLinearGradient(0, 0, 0, g.h);
  sky.addColorStop(0, "#e4f6f1"); sky.addColorStop(1, "#bfe5de");
  ctx.fillStyle = sky; ctx.fillRect(0, 0, g.w, g.h);
}
function paintTown(ctx, g) {
  paintLand(ctx, g);
  ctx.save();
  ctx.translate(g.w / 2 - g.cx * g.k, g.map.y + g.map.h / 2 - g.cy * g.k);
  ctx.scale(g.k, g.k);
  ctx.fillStyle = "rgba(120,205,180,.35)";
  for (const [x, y, a, b] of [[20, 420, 90, 150], [220, 440, 62, 60], [780, 450, 66, 72], [1010, 330, 90, 170], [500, 20, 380, 130], [-90, 160, 130, 90], [1080, 640, 130, 90]]) { disc(ctx, x, y, a, b); ctx.fill(); }
  ctx.strokeStyle = "rgba(255,250,235,.85)"; ctx.lineWidth = 12; ctx.lineCap = "round"; // footpaths
  for (const pts of [[[-160, 560], [10, 520], [60, 380], [-20, 220], [-160, 180]], [[1160, 250], [990, 290], [980, 430], [1050, 560], [1170, 600]], [[222, 380], [216, 440], [234, 520]]]) { line(ctx, route(pts, 60)); ctx.stroke(); }
  const roofs = ["#ff8a5c", "#f7b32b", "#5fa8d3", "#e76f8a"];
  [[-20, 330, 1.25], [40, 560, 1.15], [-80, 470, 1.3], [-60, 640, 1.2], [1020, 270, 1.2], [1000, 520, 1.15], [1080, 420, 1.3], [1060, 660, 1.2], [1120, 200, 1.2]].forEach(([x, y, k], i) => house(ctx, x, y, k, roofs[i % 4]));
  [[20, 250, 1.1], [84, 640, 1], [70, 440, 0.9], [-30, 540, 1.2], [-120, 380, 1.3], [968, 640, 1], [1040, 560, 1.1], [1110, 330, 1.3], [980, 380, 0.9], [268, 430, 0.75], [214, 436, 0.7], [800, 432, 0.8], [742, 430, 0.7], [842, 300, 0.7], [842, 530, 0.7], [216, 262, 0.7], [250, 254, 0.8]].forEach(([x, y, k], i) => tree(ctx, x, y, k, ["#4fae8f", "#6cc09a", "#3d9a86"][i % 3]));
  // canals; the aorta crosses the pulmonary vein on a bridge
  for (const x of SHOP_X) {
    const grad = ctx.createLinearGradient(0, RAIL, 0, SUMP);
    grad.addColorStop(0.2, BRIGHT); grad.addColorStop(0.8, DARK);
    ctx.lineWidth = 5; ctx.strokeStyle = grad; // capillaries round each shop
    for (const q of [-1, 1]) for (const e of [60, 67]) { ctx.beginPath(); ctx.moveTo(x + q * 40, RAIL); ctx.bezierCurveTo(x + q * e, 588, x + q * e, 670, x + q * 40, SUMP); ctx.stroke(); }
  }
  const { cava, trunk, trunkL, pulm, aorta } = CANALS;
  canal(ctx, cava.path, { ...cava, cap: true });
  canal(ctx, trunkL.path, { ...trunkL, cap: true });
  canal(ctx, trunk.path, { ...trunk, cap: true });
  ctx.save(); // open the join between the two branches
  ctx.fillStyle = DARK; ctx.fillRect(429, FORK - 23, 46, 62); ctx.restore();
  canal(ctx, pulm.path, pulm);
  ctx.fillStyle = "rgba(14,70,74,.28)"; ctx.fillRect(742, ARCH + 34, 86, 12); // shadow under the bridge
  canal(ctx, aorta.path, { ...aorta, cap: true });
  ctx.fillStyle = "#a8745a";
  for (const y of [ARCH - 40, ARCH + 34]) { rr(ctx, 738, y, 94, 7, 3); ctx.fill(); for (const x of [744, 782, 820]) { ctx.fillRect(x, y - 5, 6, 16); } }
  ctx.restore();
}

/** Red cells drifting along a canal. */
function drift(ctx, path, s, { bright, gap = 46, w = VW, speed = 1, seed = 0, r = 8.5 }) {
  const d0 = (s._flow ?? 0) * speed, n = Math.floor(path.total / gap);
  for (let j = 0; j < n; j++) {
    const d = (((j * gap + d0) % (n * gap)) + n * gap) % (n * gap), p = along(path, d + 6), off = (rnd(j, seed) - 0.5) * (w - 24);
    ctx.save(); ctx.translate(p.x - Math.sin(p.a) * off, p.y + Math.cos(p.a) * off); ctx.rotate(p.a + (rnd(j, seed + 3) - 0.5) * 0.9);
    ctx.fillStyle = bright ? "#ff8f8c" : "#bd4a68"; disc(ctx, 0, 0, r, r * 0.66); ctx.fill();
    ctx.fillStyle = bright ? "#e02c40" : "#741030"; disc(ctx, 0, 0, r * 0.5, r * 0.28); ctx.fill();
    ctx.restore();
  }
}

function drawLungs(ctx, s, g) {
  const breath = Math.sin((s._clock ?? 0) * (s.place === "day" && started(s) && s.scene === "run" ? 3.4 : 1.5)) * 0.5 + 0.5;
  for (const side of [0, 1]) {
    const pts = side ? flip(LUNG_PTS) : LUNG_PTS, c = side ? [705, 70] : [287, 70], q = 0.97 + 0.045 * breath;
    ctx.fillStyle = "rgba(14,70,74,.16)"; blob(ctx, pts.map(([x, y]) => [x, y + 7]), c, q); ctx.fill();
    blob(ctx, pts, c, q);
    const f = ctx.createRadialGradient(c[0], c[1] - 20, 10, c[0], c[1], 140);
    f.addColorStop(0, "#ffd3d6"); f.addColorStop(1, "#f796a4");
    ctx.fillStyle = f; ctx.fill(); ctx.strokeStyle = "#d9627a"; ctx.lineWidth = 4; ctx.stroke();
    const m = side ? x => 992 - x : x => x;
    for (const [x, y, r] of [[345, 24, 15], [300, 22, 17], [255, 40, 17], [222, 72, 17], [205, 108, 14], [248, 104, 17], [292, 108, 16], [336, 104, 15], [372, 92, 14], [374, 44, 14]]) {
      const v = r * (0.92 + 0.16 * breath);
      ctx.fillStyle = "rgba(255,255,255,.72)"; disc(ctx, m(x), y, v); ctx.fill();
      ctx.strokeStyle = "rgba(196,72,91,.55)"; ctx.lineWidth = 2.4; ctx.stroke();
      ctx.fillStyle = "rgba(27,143,232,.75)"; disc(ctx, m(x) + 3, y + 2, v * 0.24); ctx.fill();
    }
  }
  // capillaries: dark in, bright out. The far lung's blood joins the near one's behind the windpipe (drawn simply)
  const tube = (path, x0, x1, w) => {
    const f = ctx.createLinearGradient(x0, 0, x1, 0); f.addColorStop(0.1, DARK); f.addColorStop(0.62, BRIGHT);
    ctx.lineCap = "butt"; ctx.lineJoin = "round";
    for (const [e, c] of [[7, THIN_EDGE], [5, THIN], [0, f]]) { ctx.lineWidth = w + e; ctx.strokeStyle = c; line(ctx, path); ctx.stroke(); }
  };
  tube(farRoute, 330, 200, 13);
  ctx.fillStyle = BRIGHT; ctx.fillRect(330, 23.5, 316, 13); // the last stretch is bright all the way
  tube(lungPath, 612, 780, 28);
  // windpipe, with oxygen going down and carbon dioxide coming up
  ctx.lineCap = "round"; ctx.lineJoin = "round";
  for (const [w, c] of [[27, "#c07a86"], [21, "#ffe9e4"]]) {
    ctx.lineWidth = w; ctx.strokeStyle = c;
    ctx.beginPath(); ctx.moveTo(496, -30); ctx.lineTo(496, 22); ctx.moveTo(496, 22); ctx.quadraticCurveTo(480, 44, 402, 50); ctx.moveTo(496, 22); ctx.quadraticCurveTo(512, 44, 590, 50); ctx.stroke();
  }
  for (let i = 0; i < 8; i++) {
    const q = ((s._clock ?? 0) * 0.32 + i / 8) % 1, out = i % 2, u = out ? 1 - q : q, side = i % 4 < 2 ? -1 : 1, w = clamp((u - 0.42) / 0.58, 0, 1);
    ctx.fillStyle = out ? "#7b8794" : OXY; disc(ctx, 496 + side * 88 * w, u < 0.42 ? mix(-14, 24, u / 0.42) : mix(24, 50, Math.sqrt(w)), 5.6); ctx.fill();
  }
}
const lungPath = route([[590, FORK], [632, FORK], [648, 92], [705, 62], ...LUNG_OUT.slice(1, 3)], 30);
const farRoute = route([[346, FORK], [306, FORK], [278, 100], [216, 112], [204, 74], [262, 30], [640, 30]], 34);

/** Volumes (mL, one side) of the heart being shown: the learner's, or one beating by itself. */
function volumes(s) {
  if (s.place === "pump" && !s._min) return { fill: s.fill, atr: s.atr, phase: s.beat === "atria" ? 0 : s.beat === "vent" ? 1 : 2 };
  const x = s._min ? (s._min.t * 2.2) % 1 : s.t / vitals(s).period, { index, progress: p } = phaseAt(x);
  return { fill: [PASSIVE + KICK * p, PASSIVE + KICK - 70 * p, ESV + 50 * p][index], atr: [55 - 11 * p, 44 + 26 * p, 70 - 15 * p][index], phase: index };
}
function drawHeart(ctx, s, g) {
  const v = volumes(s), open = valves(v.phase), hand = s.place === "pump" && !s._min;
  const qv = 0.78 + 0.22 * ((v.fill - ESV) / (PASSIVE + KICK - ESV)), qa = 0.86 + 0.14 * ((v.atr - ATR.min) / (ATR.max - ATR.min));
  const c = [510, 400], shake = s._shake > 0 && s.place === "pump" ? Math.sin(s._shake * 60) * 4 * s._shake : 0;
  ctx.save(); ctx.translate(shake, 0);
  ctx.fillStyle = "rgba(14,70,74,.2)"; blob(ctx, MUSCLE_WALL.map(([x, y]) => [x, y + 9]), c, 0.985 + 0.02 * qv); ctx.fill();
  blob(ctx, MUSCLE_WALL, c, 0.965 + 0.035 * qv);
  const m = ctx.createLinearGradient(300, 250, 680, 540);
  m.addColorStop(0, "#f58b93"); m.addColorStop(0.55, "#e8606f"); m.addColorStop(1, "#cf4259");
  ctx.fillStyle = m; ctx.fill(); ctx.strokeStyle = "#9e2a42"; ctx.lineWidth = 4; ctx.stroke();
  ctx.strokeStyle = "rgba(255,226,220,.5)"; ctx.lineWidth = 5; ctx.lineCap = "round"; // muscle fibres and a highlight
  ctx.beginPath(); ctx.moveTo(312, 438); ctx.quadraticCurveTo(336, 474, 392, 494); ctx.stroke();
  ctx.lineWidth = 2.6;
  for (const [x0, y0, x1, y1, x2, y2] of [[684, 400, 690, 440, 664, 484], [672, 484, 646, 520, 606, 536], [500, 420, 496, 460, 506, 506]]) { ctx.beginPath(); ctx.moveTo(x0, y0); ctx.quadraticCurveTo(x1, y1, x2, y2); ctx.stroke(); }
  for (const i of [RA, LA, RV, LV]) {
    const { c: o, pts } = CHAMBER[i], bright = rich(i), q = i === RA || i === LA ? qa : qv;
    const at = i === RV ? [440, 402] : i === LV ? [568, 402] : o; // ventricles shrink towards their valves
    blob(ctx, pts, at, q);
    const f = ctx.createRadialGradient(o[0], o[1] - 20, 8, o[0], o[1], 92);
    f.addColorStop(0, bright ? "#ff5a68" : "#a8254c"); f.addColorStop(1, bright ? "#d81f38" : "#741030");
    ctx.fillStyle = f; ctx.fill(); ctx.strokeStyle = bright ? "#8f1027" : "#4d0720"; ctx.lineWidth = 3; ctx.stroke();
    const target = hand && ((i === RA || i === LA) ? !s.kicked && isFull(s) : s.kicked && s.beat === "rest");
    const hot = s._hot?.i === i || (hand && s._hot && ((s._hot.i === RA || s._hot.i === LA) === (i === RA || i === LA)) && s._hot.i <= LV && [RA, RV, LA, LV].includes(s._hot.i));
    if (target || hot) { ctx.strokeStyle = `rgba(255,214,70,${hot ? 0.95 : 0.55 + 0.4 * Math.sin((s._clock ?? 0) * 5)})`; ctx.lineWidth = 7; ctx.stroke(); }
    for (let j = 0; j < 5; j++) { // cells swirling inside
      const a = (s._clock ?? 0) * 0.7 + j * 2.4 + i, r = 14 + 9 * j;
      ctx.fillStyle = bright ? "#ff9a96" : "#c0506e"; disc(ctx, o[0] + Math.cos(a) * r * q, o[1] + 14 + Math.sin(a) * r * 0.55 * q, 7.5, 5, a); ctx.fill();
    }
  }
  // the two arteries leave from the top of the ventricles, in front of the muscle
  canal(ctx, ROOT.aorta, { kind: "artery", rich: true, shadow: false, arrows: false });
  canal(ctx, ROOT.trunk, { kind: "artery", rich: false, shadow: false, arrows: false });
  // valves: two leaflets that swing one way only
  const flap = (x, y, half, on, dir) => {
    for (const [w, col] of [[11, "#6d3b20"], [6.5, on ? "#fff6d8" : "#ffe08a"]]) {
      ctx.lineWidth = w; ctx.strokeStyle = col; ctx.lineCap = "round";
      for (const q of [-1, 1]) { ctx.beginPath(); ctx.moveTo(x + q * half, y); ctx.lineTo(on ? x + q * half * 0.68 : x + q * 2, on ? y + dir * half * 0.86 : y + dir * 7); ctx.stroke(); }
    }
  };
  flap(368, 368, 27, open.tricuspid, 1); flap(622, 368, 27, open.mitral, 1);
  flap(452, 380, 23, open.pulmonary, -1); flap(540, 380, 23, open.aortic, -1);
  ctx.restore();
  return { open, v };
}
/** Two gloves show that both halves are squeezed together, and what to squeeze next. */
function drawGloves(ctx, s) {
  const c = s._clock ?? 0, busy = s.beat !== "rest", low = s.beat === "vent" || s.kicked, ready = low || isFull(s);
  const t = s.beat === "atria" ? s.beatT / T_ATRIA : s.beat === "vent" ? s.beatT / T_VENT : 0;
  const push = busy ? Math.sin(Math.PI * clamp(t, 0, 1)) * 26 : Math.sin(c * 4) * 4;
  const y = low ? 452 : 314, away = ready || busy ? 0 : 34;
  for (const q of [-1, 1]) {
    ctx.save(); ctx.translate(q < 0 ? (low ? 262 : 236) + push - away : (low ? 754 : 772) - push + away, y); ctx.scale(q, 1); // drawn for the right hand side, thumb up
    ctx.fillStyle = "#fffdf6"; ctx.strokeStyle = INK; ctx.lineWidth = 3.6; ctx.lineJoin = "round";
    ctx.fillStyle = "#1f9e8f"; rr(ctx, 26, -22, 26, 46, 7); ctx.fill(); ctx.stroke();
    ctx.fillStyle = "#fffdf6";
    ctx.beginPath(); ctx.moveTo(30, -24); ctx.bezierCurveTo(10, -34, -14, -32, -24, -18); ctx.bezierCurveTo(-34, -4, -30, 18, -16, 24); ctx.bezierCurveTo(2, 31, 20, 28, 30, 24); ctx.closePath(); ctx.fill(); ctx.stroke();
    ctx.beginPath(); ctx.moveTo(8, -26); ctx.bezierCurveTo(2, -48, -18, -50, -19, -36); ctx.bezierCurveTo(-19, -28, -10, -24, -4, -18); ctx.fill(); ctx.stroke();
    ctx.lineWidth = 2.4; for (const e of [-6, 5]) { ctx.beginPath(); ctx.moveTo(-28, e); ctx.lineTo(-12, e + 1); ctx.stroke(); }
    ctx.restore();
  }
}

// ---------- shops ----------
const AWNING = ["#f49ac1", "#ff8a5c", "#f7b32b", "#5fa8d3", "#79c267"];
function organIcon(ctx, id, x, y, k) {
  ctx.save(); ctx.translate(x, y); ctx.scale(k, k); ctx.lineJoin = ctx.lineCap = "round"; ctx.lineWidth = 2.4;
  if (id === "brain") {
    ctx.fillStyle = "#f7a8c0"; ctx.strokeStyle = "#b34a72"; blob(ctx, [[-26, 4], [-22, -12], [-8, -19], [10, -18], [24, -9], [26, 6], [14, 14], [-4, 15], [-18, 13]]); ctx.fill(); ctx.stroke();
    ctx.lineWidth = 2; ctx.beginPath(); ctx.moveTo(-18, 2); ctx.quadraticCurveTo(-14, -8, -6, -3); ctx.quadraticCurveTo(0, 2, -4, 9); ctx.moveTo(-2, -17); ctx.quadraticCurveTo(4, -10, -1, -5); ctx.moveTo(6, 11); ctx.quadraticCurveTo(4, 1, 12, 0); ctx.quadraticCurveTo(20, 0, 19, 7); ctx.moveTo(9, -11); ctx.quadraticCurveTo(16, -9, 17, -4); ctx.stroke();
  } else if (id === "muscle") {
    ctx.fillStyle = "#e8606f"; ctx.strokeStyle = "#9e2a42"; blob(ctx, [[-28, 14], [-18, 4], [-14, -4], [-4, -13], [8, -10], [13, -2], [12, -14], [18, -21], [26, -17], [26, 2], [18, 13], [0, 17], [-16, 18]]); ctx.fill(); ctx.stroke();
    ctx.strokeStyle = "rgba(255,230,225,.8)"; ctx.lineWidth = 2; for (const e of [0, 6]) { ctx.beginPath(); ctx.moveTo(-14 + e, 9 - e * 0.4); ctx.quadraticCurveTo(-4 + e, 0 - e, 8 + e * 0.4, 5 - e); ctx.stroke(); }
  } else if (id === "gut") {
    for (const [w, c] of [[11, "#b8662f"], [7, "#ffb48a"]]) { ctx.lineWidth = w; ctx.strokeStyle = c; ctx.beginPath(); ctx.moveTo(-22, -13); ctx.lineTo(16, -13); ctx.arc(16, -7.5, 5.5, -Math.PI / 2, Math.PI / 2); ctx.lineTo(-16, -2); ctx.arc(-16, 4, 6, -Math.PI / 2, Math.PI / 2, true); ctx.lineTo(22, 10); ctx.stroke(); }
  } else if (id === "kidney") {
    for (const q of [-1, 1]) { ctx.fillStyle = "#c25a4a"; ctx.strokeStyle = "#7a2b23"; blob(ctx, [[q * 7, -13], [q * 17, -17], [q * 25, -4], [q * 21, 12], [q * 10, 14], [q * 8, 5], [q * 12, -1]]); ctx.fill(); ctx.stroke(); ctx.strokeStyle = "#f0c04a"; ctx.lineWidth = 3; ctx.beginPath(); ctx.moveTo(q * 11, 2); ctx.quadraticCurveTo(q * 3, 6, q * 3, 17); ctx.stroke(); ctx.lineWidth = 2.4; }
  } else {
    ctx.fillStyle = "#ffd2a8"; ctx.strokeStyle = "#a8683a"; disc(ctx, 0, 0, 17); ctx.fill(); ctx.stroke();
    ctx.fillStyle = "#a8683a"; for (const q of [-6, 6]) { disc(ctx, q, -3, 2); ctx.fill(); } ctx.beginPath(); ctx.arc(0, 2, 7, 0.15 * Math.PI, 0.85 * Math.PI); ctx.stroke();
  }
  ctx.restore();
}
function drawShops(ctx, s, g) {
  const d = s.place === "day" ? day(s) : null, clock = s._clock ?? 0;
  const wanted = s.place === "ride" && s.traceLen < STATIONS.length ? s.organ : -1;
  ORGANS.forEach((o, i) => {
    const x = SHOP_X[i], { y, w, h } = SHOP, ratio = d ? d.flows[i] / d.need[i] : 1, st = supply(ratio);
    ctx.fillStyle = "rgba(14,70,74,.22)"; rr(ctx, x - w / 2 + 3, y + 6, w, h, 9); ctx.fill();
    ctx.fillStyle = st === "low" ? "#d9dce0" : "#fffdf6"; rr(ctx, x - w / 2, y, w, h, 9); ctx.fill();
    ctx.strokeStyle = s._hot?.organ === i ? YELLOW : i === wanted ? "#ff7a1a" : "#6f8f92"; ctx.lineWidth = s._hot?.organ === i ? 8 : i === wanted ? 6 : 3; ctx.stroke();
    ctx.save(); rr(ctx, x - w / 2, y, w, 20, 9); ctx.clip(); // awning
    for (let j = 0; j < 8; j++) { ctx.fillStyle = j % 2 ? "#fff" : AWNING[i]; ctx.fillRect(x - w / 2 + (j * w) / 8, y, w / 8 + 0.5, 20); }
    ctx.restore();
    ctx.fillStyle = "rgba(14,70,74,.12)"; ctx.fillRect(x - w / 2 + 2, y + 18, w - 4, 4);
    organIcon(ctx, o.id, x, y + 45, 1.08);
    if (d) { // how much of the blood it needs is arriving
      const bw = w - 22, by = y + 5;
      ctx.fillStyle = "#fff"; rr(ctx, x - bw / 2 - 2, by - 2, bw + 4, 13, 6); ctx.fill();
      ctx.fillStyle = st === "low" ? "#f07c1f" : st === "high" ? "#7a5af8" : "#17a673"; rr(ctx, x - bw / 2, by, bw * clamp(ratio / 1.4, 0.04, 1), 9, 4); ctx.fill();
      ctx.fillStyle = INK; ctx.fillRect(x - bw / 2 + bw / 1.4 - 1.5, by - 4, 3, 17);
    }
    if (i === wanted || st === "low") {
      const by = y - 26 + Math.sin(clock * 5 + i) * 3, bx = x + 30;
      ctx.fillStyle = "#fff"; ctx.strokeStyle = "#ff7a1a"; ctx.lineWidth = 4;
      ctx.beginPath(); ctx.moveTo(bx - 14, by + 12); ctx.lineTo(bx - 20, by + 30); ctx.lineTo(bx + 2, by + 15); ctx.closePath(); ctx.fill(); ctx.stroke();
      disc(ctx, bx, by, 33, 21); ctx.fill(); ctx.stroke();
      ctx.fillStyle = "#fff"; disc(ctx, bx, by, 30, 18); ctx.fill();
      txt(ctx, "O₂!", bx, by + 1, { size: 24, weight: 800, color: "#c2410c", align: "center" });
    }
  });
}

// ---------- raft and driver ----------
function drawDriver(ctx, x, y, r, who, { clock = 0, sad = false, bust = false } = {}) {
  const d = DRIVERS[who];
  ctx.save(); ctx.translate(x, y); ctx.lineJoin = ctx.lineCap = "round"; ctx.strokeStyle = INK; ctx.lineWidth = Math.max(1, r * 0.07);
  ctx.fillStyle = d.vest; rr(ctx, -r * 0.5, r * 0.25, r, r * (bust ? 1 : 0.75), r * 0.35); ctx.fill(); ctx.stroke();
  ctx.fillStyle = "#ffe9a8"; ctx.fillRect(-r * 0.09, r * 0.34, r * 0.18, r * (bust ? 0.85 : 0.55));
  ctx.fillStyle = "#ffd9b8"; disc(ctx, 0, -r * 0.18, r * 0.52); ctx.fill(); ctx.stroke();
  ctx.fillStyle = d.hat; ctx.beginPath(); ctx.arc(0, -r * 0.26, r * 0.58, Math.PI * 1.02, Math.PI * 1.98); ctx.quadraticCurveTo(0, -r * 0.44, -r * 0.57, -r * 0.3); ctx.closePath(); ctx.fill(); ctx.stroke();
  rr(ctx, -r * 0.66, -r * 0.4, r * 1.32, r * 0.17, r * 0.08); ctx.fill(); ctx.stroke();
  const blink = clock % 4 > 3.88 ? 0.2 : 1;
  ctx.fillStyle = INK; for (const q of [-1, 1]) { disc(ctx, q * r * 0.2, -r * 0.08, r * 0.065, r * 0.09 * blink); ctx.fill(); }
  ctx.beginPath(); if (sad) ctx.arc(0, r * 0.24, r * 0.13, 1.15 * Math.PI, 1.85 * Math.PI); else ctx.arc(0, r * 0.03, r * 0.18, 0.15 * Math.PI, 0.85 * Math.PI); ctx.stroke();
  ctx.restore();
}
function parcel(ctx, x, y, r, gas) {
  const o = gas === "o2";
  if (o) { const f = ctx.createRadialGradient(x - r * 0.3, y - r * 0.4, 0, x, y, r); f.addColorStop(0, "#9fdcff"); f.addColorStop(1, OXY); ctx.fillStyle = f; disc(ctx, x, y, r); }
  else { ctx.fillStyle = CO2; rr(ctx, x - r * 1.1, y - r * 0.85, r * 2.2, r * 1.75, r * 0.45); }
  ctx.fill(); ctx.strokeStyle = "#fff"; ctx.lineWidth = Math.max(1, r * 0.13); ctx.stroke();
  txt(ctx, o ? "O₂" : "CO₂", x, y + r * 0.05, { size: r * (o ? 1.02 : 0.88), weight: 800, color: "#fff", align: "center" });
}
function drawRaft(ctx, x, y, r, { bright = 0, who, clock = 0, lift = 0, gas = "", sad = false, flag = false } = {}) {
  ctx.fillStyle = `rgba(20,20,40,${0.3 - lift * 0.1})`; disc(ctx, x, y + r * (0.55 + lift * 0.7), r * 1.2, r * 0.5); ctx.fill();
  y -= lift * r * 0.35 - Math.sin(clock * 2.6) * r * 0.05;
  const f = ctx.createLinearGradient(x, y - r * 0.7, x, y + r * 0.9);
  f.addColorStop(0, blend("#c23a61", "#ff7a7d", bright)); f.addColorStop(1, blend("#6b0c2c", "#d3182f", bright));
  ctx.fillStyle = f; disc(ctx, x, y + r * 0.1, r * 1.28, r * 0.78); ctx.fill();
  ctx.strokeStyle = "#fff"; ctx.lineWidth = Math.max(1.4, r * 0.1); ctx.stroke();
  ctx.fillStyle = blend("#4d0720", "#b01026", bright); disc(ctx, x, y + r * 0.02, r * 0.8, r * 0.4); ctx.fill();
  if (flag) { ctx.strokeStyle = INK; ctx.lineWidth = Math.max(1.2, r * 0.08); ctx.beginPath(); ctx.moveTo(x - r * 0.8, y); ctx.lineTo(x - r * 0.8, y - r * 1.7); ctx.stroke(); ctx.fillStyle = YELLOW; ctx.beginPath(); ctx.moveTo(x - r * 0.8, y - r * 1.7); ctx.lineTo(x - r * 1.75, y - r * 1.4); ctx.lineTo(x - r * 0.8, y - r * 1.08); ctx.closePath(); ctx.fill(); ctx.stroke(); }
  drawDriver(ctx, x - r * 0.12, y - r * 0.62, r * 0.8, who, { clock, sad });
  ctx.fillStyle = blend("#8a1538", "#f0334a", bright); // near rim, in front of the driver
  ctx.beginPath(); ctx.ellipse(x, y + r * 0.1, r * 1.28, r * 0.78, 0, 0.16 * Math.PI, 0.84 * Math.PI); ctx.ellipse(x, y + r * 0.02, r * 0.8, r * 0.4, 0, 0.84 * Math.PI, 0.16 * Math.PI, true); ctx.closePath(); ctx.fill();
  ctx.strokeStyle = "rgba(255,255,255,.55)"; ctx.lineWidth = Math.max(1, r * 0.09); ctx.lineCap = "round"; ctx.beginPath(); ctx.ellipse(x, y + r * 0.08, r * 1.06, r * 0.62, 0, 0.6 * Math.PI, 0.82 * Math.PI); ctx.stroke();
  if (gas) parcel(ctx, x + r * 0.92, y - r * 0.22, r * 0.46, gas);
}
/** Where the raft is on screen, and what it carries. */
function raftNow(s, g) {
  const i = here(s);
  if (s._drag?.kind === "raft") return { x: s._drag.x, y: s._drag.y, bright: rich(i) ? 1 : 0, gas: rich(i) ? "o2" : "co2", lift: 1 };
  if (s._ride) {
    const { path } = leg(s._ride.from, s.organ), p = along(path, s._ride.d), b = rich(s._ride.from);
    return { x: g.X(p.x), y: g.Y(p.y), bright: b ? 1 : 0, gas: b ? "o2" : "co2", lift: 0 };
  }
  const [x, y] = dockOf(i, s.organ), t = s._swap ?? 9, k = clamp((t - 0.35) / 0.9, 0, 1);
  const bright = i === LUNG ? k : i === BODY ? 1 - k : rich(i) ? 1 : 0;
  const shake = s._shake > 0 ? Math.sin(s._shake * 50) * 5 * s._shake : 0;
  return { x: g.X(x) + shake, y: g.Y(y), bright, gas: t < 1.25 && (i === LUNG || i === BODY) ? "" : bright > 0.5 ? "o2" : "co2", lift: 0 };
}
function drawSwap(ctx, s, g) { // the gases change places by themselves, down their own gradients
  const i = here(s), t = s._swap;
  if (t == null || t > 1.3 || s._ride || (i !== LUNG && i !== BODY)) return;
  const [x0, y0] = dockOf(i, s.organ), x = g.X(x0), y = g.Y(y0), k = ease(t / 1.25), far = g.r * 2.6, dir = i === LUNG ? -1 : 1;
  const on = i === LUNG ? "o2" : "co2", off = i === LUNG ? "co2" : "o2", seat = [x + g.r * 0.92, y - g.r * 0.22];
  ctx.globalAlpha = 1 - k * 0.8;
  parcel(ctx, seat[0] + dir * far * 0.3 * k, seat[1] - far * k, g.r * 0.46, off);
  ctx.globalAlpha = 1;
  parcel(ctx, seat[0] - far * (1 - k), seat[1] - far * 0.6 * (1 - k), g.r * 0.46, on);
}

// ---------- signs ----------
function sign(ctx, g, lines, x, y, { kind = "", hot = false, riddle = false, size = g.fs } = {}) {
  setFont(ctx, size, 700);
  const w = Math.max(...lines.map(t => ctx.measureText(t).width)) + (g.small ? 9 : 18), h = lines.length * size * 1.16 + (g.small ? 5 : 9);
  ctx.fillStyle = "rgba(14,70,74,.25)"; rr(ctx, x - w / 2 + 1, y - h / 2 + 2, w, h, 6); ctx.fill();
  ctx.fillStyle = riddle ? "#fff3c4" : "#fffdf6"; rr(ctx, x - w / 2, y - h / 2, w, h, 6); ctx.fill();
  ctx.strokeStyle = hot ? YELLOW : kind === "artery" ? WALL_EDGE : kind === "vein" ? THIN_EDGE : "#6f8f92"; ctx.lineWidth = hot ? 4 : kind === "artery" ? (g.small ? 2.2 : 3.4) : 1.4; ctx.stroke();
  lines.forEach((t, i) => txt(ctx, t, x, y + (i - (lines.length - 1) / 2) * size * 1.16 + 0.5, { size, weight: 700, align: "center" }));
}
const twoLines = name => { const w = name.split(" "); return w.length < 3 ? [name] : [w.slice(0, 2).join(" "), w.slice(2).join(" ")]; };
function drawSigns(ctx, s, g) {
  const { small } = g, hide = s.place === "ride" ? here(s) : -1, zoomed = g.zoom > 0.5;
  for (const [key, [x, y]] of Object.entries(SIGN)) {
    const i = Number(key), sx = g.X(x), sy = g.Y(y);
    if (zoomed && (i === AO || i === VC || i === PV || i === LUNG || i === PA)) continue;
    const name = s.place === "ride" ? nameOf(s, i) : STATIONS[i].name, riddle = name.startsWith("Mạch"), pop = s._pop?.i === i && s._pop.t < 0.5 ? Math.sin((s._pop.t / 0.5) * Math.PI) * 0.18 : 0;
    ctx.save(); ctx.translate(sx, sy); ctx.scale(1 + pop, 1 + pop);
    sign(ctx, g, riddle ? [`${name} ?`] : twoLines(name), 0, 0, { kind: STATIONS[i].kind, hot: s._hot?.i === i, riddle, size: riddle ? g.fs * 1.12 : g.fs });
    ctx.restore();
  }
  for (const [key, [x, y]] of Object.entries(ROOM_LABEL)) {
    const i = Number(key), full = !small || zoomed;
    txt(ctx, full ? STATIONS[i].name : STATIONS[i].short, g.X(x), g.Y(y) + (hide === i && small && !zoomed ? -1 : 0), { size: zoomed ? (small ? 10.5 : 16) : small ? 9.5 : 12.5, weight: 800, color: "#fff", align: "center", halo: rich(i) ? "#8f1027" : "#4d0720" });
  }
  if (g.zoom > 0.9 && !small) {
    const open = valves(volumes(s).phase), tag = (t, x, y, on, align) => { txt(ctx, t, g.X(x), g.Y(y) - 8, { size: 12, weight: 700, align, halo: "#fff", color: INK }); txt(ctx, on ? "đang mở" : "đang đóng", g.X(x), g.Y(y) + 8, { size: 12, weight: 800, align, halo: "#fff", color: on ? GOOD : "#a3341b" }); };
    tag("Van ba lá", 276, 374, open.tricuspid, "right"); tag("Van hai lá", 734, 374, open.mitral, "left");
    for (const [x, t, on, halo] of [[452, "phổi", open.pulmonary, "#4d0720"], [540, "chủ", open.aortic, "#8f1027"]]) ["Van động", `mạch ${t}`, on ? "đang mở" : "đang đóng"].forEach((row, i) => txt(ctx, row, g.X(x), g.Y(322) + (i - 1) * 15, { size: 12, weight: 700, align: "center", color: i < 2 ? "#fff" : on ? "#a6ffcf" : "#ffe08a", halo }));
  }
  ORGANS.forEach((o, i) => txt(ctx, o.name, g.X(SHOP_X[i]), g.Y(SHOP.y + SHOP.h - 13), { size: small ? 9 : 12.5, weight: 700, align: "center", max: SHOP.w * g.k - 3 }));
  if (!zoomed) { // whose left and whose right
    const whose = s.place !== "day" || s.scene === "run" ? "của Minh" : s.scene === "give" ? "của bố" : "của ông";
    for (const [t, x, dir] of [[["bên phải", whose], 256, 1], [["bên trái", whose], 772, -1]]) {
      const sx = g.X(x), sy = g.Y(480), sz = small ? 8.5 : 12;
      t.forEach((row, j) => txt(ctx, row, sx, sy + (j - 0.5) * sz * 1.2, { size: sz, weight: 700, align: "center", color: "#1d6a63", halo: "#e9f7f2" }));
      ctx.strokeStyle = "#1d6a63"; ctx.lineWidth = small ? 1.4 : 2.2; ctx.lineCap = "round";
      const ax = sx + dir * (small ? 8 : 16), ay = sy + sz * 1.7, q = small ? 3 : 5;
      ctx.beginPath(); ctx.moveTo(ax - dir * (small ? 16 : 32), ay); ctx.lineTo(ax, ay); ctx.moveTo(ax - dir * q, ay - q); ctx.lineTo(ax, ay); ctx.lineTo(ax - dir * q, ay + q); ctx.stroke();
    }
  }
}
function drawLegend(ctx, g) {
  if (g.small) return;
  const x = 14, y = g.map.y + 10, w = 140, h = 92;
  ctx.fillStyle = "rgba(255,253,246,.92)"; rr(ctx, x, y, w, h, 12); ctx.fill();
  const rows = [["máu giàu O₂", BRIGHT, 0], ["máu nghèo O₂", DARK, 0], ["động mạch: thành dày", WALL, 7], ["tĩnh mạch: thành mỏng", THIN, 3]];
  rows.forEach(([t, c, e], i) => {
    const yy = y + 15 + i * 20.5;
    if (e) { ctx.fillStyle = e > 5 ? WALL_EDGE : THIN_EDGE; ctx.fillRect(x + 8, yy - 8, 14, 16); ctx.fillStyle = c; ctx.fillRect(x + 8, yy - 7, 14, 14); ctx.fillStyle = "#b8203f"; ctx.fillRect(x + 8, yy - 8 + e * 0.8, 14, 16 - e * 1.6); }
    else { ctx.fillStyle = c; disc(ctx, x + 15, yy, 7); ctx.fill(); }
    txt(ctx, t, x + 29, yy + 0.5, { size: 11, weight: 600, max: w - 35 });
  });
}

// ---------- header, tray, buttons ----------
function speech(s) {
  if (s._say && s._say.place === s.place) return s._say;
  if (s.place === "ride") {
    if (s.traceLen === STATIONS.length) return { text: arrive(s, BODY), tone: "good" };
    if (s.traceLen) return { text: s._ride ? (s._ride.wait ? "Đợi van tim mở…" : `Đang sang ${midName(s, s._ride.to)}…`) : arrive(s, here(s)) };
    return { text: `Khách hàng ${ORGANS[s.organ].mid} đang cần O₂! Lái bè hồng cầu đi lấy O₂ rồi giao tận nơi: kéo bè sang chặng tiếp theo.` };
  }
  if (s.place === "pump") {
    if (s._min) return { text: `Tua nhanh 1 phút: ${fmt(minuteAt(s).sec, 0)} giây. Nhìn chiếc bè cắm cờ: nó có biến mất không?` };
    return { text: pumpText(s, s._last), tone: s._last?.ended ? (s._last.ended.full ? "good" : "bad") : s._last?.why ? "bad" : "" };
  }
  if (s.place === "day") {
    if (dayDone(s) && daySolved(s)) return { text: `${dayText(s)}`, tone: "good" };
    return { text: dayText(s), tone: started(s) && daySolved(s) ? "good" : "" };
  }
  return { text: riverText(s), tone: s.whySlow === "area" ? "good" : s.whySlow !== "none" ? "bad" : "" };
}
function drawHeader(ctx, s, g) {
  const { small, w } = g, say = speech(s), r = small ? 19 : 32, cx = small ? 22 : 48, cy = small ? 25 : 42;
  ctx.fillStyle = DEEP; ctx.fillRect(0, 0, w, g.head);
  ctx.fillStyle = "#bfe9e0"; disc(ctx, cx, cy, r); ctx.fill();
  ctx.save(); disc(ctx, cx, cy, r); ctx.clip(); drawDriver(ctx, cx, cy + r * 0.12, r * 1.02, s.driver, { clock: s._clock, sad: say.tone === "bad", bust: true }); ctx.restore();
  ctx.strokeStyle = "#fff"; ctx.lineWidth = small ? 2 : 3; disc(ctx, cx, cy, r); ctx.stroke();
  const x = cx + r + (small ? 8 : 16), bw = (small ? w - 56 : w - 188) - x, bh = g.head - (small ? 6 : 16), y = small ? 3 : 8;
  ctx.fillStyle = say.tone === "good" ? "#e2fbe9" : say.tone === "bad" ? "#ffeadb" : "#fffdf6";
  ctx.beginPath(); ctx.moveTo(x + 2, cy - 5); ctx.lineTo(x - (small ? 6 : 11), cy + 1); ctx.lineTo(x + 2, cy + 7); ctx.fill();
  rr(ctx, x, y, bw, bh, small ? 9 : 16); ctx.fill();
  block(ctx, say.text, x + (small ? 7 : 16), y + bh / 2, bw - (small ? 12 : 30), bh - 4, { size: small ? 11 : 17, weight: 600, color: say.tone === "good" ? "#0b5e41" : say.tone === "bad" ? "#8a2f0b" : INK });
  if (!small) txt(ctx, "Nhiệm vụ", w - 98.5, 66, { size: 11.5, weight: 600, color: "#bfe9e0", align: "center" });
}
function drawButton(ctx, s, g, b) {
  const { small } = g, over = s._over && hitButton(b, s._over);
  if (b.kind === "tab") {
    const on = s.place === b.place, done = s._won[b.place];
    ctx.fillStyle = on ? YELLOW : done ? "#2fb35e" : "#2b6a72"; disc(ctx, b.x, b.y, b.r); ctx.fill();
    ctx.strokeStyle = over ? "#fff" : on ? "#fff" : "#6fa5a8"; ctx.lineWidth = on || over ? 2.6 : 1.4; ctx.stroke();
    txt(ctx, String(b.n), b.x, b.y + 0.5, { size: small ? 12 : 17, weight: 800, color: on ? INK : "#fff", align: "center" });
    if (done) { ctx.strokeStyle = "#fff"; ctx.fillStyle = "#0f8a5f"; disc(ctx, b.x + b.r * 0.75, b.y - b.r * 0.7, b.r * 0.42); ctx.fill(); ctx.lineWidth = 1.2; ctx.stroke(); ctx.beginPath(); ctx.moveTo(b.x + b.r * 0.55, b.y - b.r * 0.7); ctx.lineTo(b.x + b.r * 0.71, b.y - b.r * 0.54); ctx.lineTo(b.x + b.r * 0.96, b.y - b.r * 0.88); ctx.stroke(); }
    return;
  }
  const lift = over ? 2 : 0;
  ctx.fillStyle = "rgba(0,0,0,.25)"; rr(ctx, b.x, b.y + 3, b.w, b.h, b.h / 2); ctx.fill();
  ctx.fillStyle = b.wrong ? "#f3d9cc" : b.hot ? (over ? "#ffd566" : YELLOW) : over ? "#fff7d6" : "#fffdf6"; rr(ctx, b.x, b.y - lift, b.w, b.h, b.h / 2); ctx.fill();
  ctx.strokeStyle = b.hot ? "#fff" : over ? YELLOW : "#8fb9b6"; ctx.lineWidth = over ? 2.4 : 1.6; ctx.stroke();
  block(ctx, b.text, b.x + b.w / 2, b.y - lift + b.h / 2 + 0.5, b.w - (small ? 10 : 22), b.h - 2, { size: small ? 11 : 15, weight: 700, align: "center", color: b.wrong ? "#9a5a3c" : INK });
}
function drawTray(ctx, s, g) {
  const { tray: t, small } = g, q = question(s);
  ctx.fillStyle = DEEP; ctx.fillRect(0, g.h - g.foot - g.trayH, g.w, g.trayH + g.foot);
  ctx.fillStyle = "#17606a"; rr(ctx, t.x, t.y, t.w, t.h, small ? 9 : 16); ctx.fill();
  if (s.place === "day") return drawDay(ctx, s, g, q);
  if (q) {
    const top = t.h - (small ? 27 + 6 : 44 + 14);
    return block(ctx, q.text, t.x + t.w / 2, t.y + top / 2 + (small ? 1 : 3), t.w - (small ? 10 : 40), top, { size: small ? 11 : 18, weight: 700, color: "#fff", align: "center" });
  }
  ({ ride: drawPassport, pump: drawCycle, river: drawGauges })[s.place](ctx, s, g);
}
/** Ten stamps: where the raft has been and what colour the blood was there. */
function drawPassport(ctx, s, g) {
  const { tray: t, small } = g, done = s.traceLen === STATIONS.length, list = Array.from({ length: 10 }, (_, k) => (HOME + k) % 10);
  const right = done && !s._ride ? (small ? 122 : 214) : 0, w = (t.w - right - (small ? 8 : 24)) / 10, r = small ? Math.min(12, w * 0.42) : Math.min(21, w * 0.36), y = t.y + (small ? 19 : 34);
  const been = Math.max(1, s.traceLen), X = k => t.x + (small ? 4 : 12) + w * (k + 0.5);
  for (const [k, n] of [[1, 1], [6, 2]]) { // the two passes through the heart
    const on = been > k, x0 = X(k) - w * 0.47;
    ctx.fillStyle = on ? "rgba(255,143,140,.42)" : "rgba(255,255,255,.1)"; rr(ctx, x0, y - r - (small ? 4 : 9), w * 1.94, r * 2 + (small ? 8 : 18), r * 1.2); ctx.fill();
  }
  list.forEach((i, k) => {
    const on = k < been, x = X(k), cur = k === been - 1;
    if (k) { ctx.strokeStyle = on ? "#fff" : "rgba(255,255,255,.3)"; ctx.lineWidth = small ? 1.6 : 3; ctx.beginPath(); ctx.moveTo(X(k - 1) + r, y); ctx.lineTo(x - r, y); ctx.stroke(); }
    ctx.fillStyle = on ? (rich(i) ? BRIGHT : DARK) : "rgba(255,255,255,.12)"; disc(ctx, x, y, r); ctx.fill();
    ctx.strokeStyle = cur ? YELLOW : on ? "#fff" : "rgba(255,255,255,.4)"; ctx.lineWidth = cur ? (small ? 2.6 : 4) : 1.5; if (!on) ctx.setLineDash([3, 3]); ctx.stroke(); ctx.setLineDash([]);
    txt(ctx, on ? String(k + 1) : "?", x, y + 0.5, { size: small ? 10.5 : 17, weight: 800, color: "#fff", align: "center" });
    if (!small && on && w > 58) block(ctx, nameOf(s, i), x, y + r + 21, w - 4, 26, { size: 11, weight: 600, color: "#fff", align: "center" });
  });
  const n = passes(s), guess = PASS_ASK.find(o => o[0] === s.guessPass)?.[1];
  const line1 = `Qua tim: ${n} lần`, line2 = done && guess ? `Em đoán ${guess}` : `Đi nhầm: ${s.traceMistakes}`;
  if (small) { txt(ctx, line1, t.x + 8, t.y + t.h - 14, { size: 11, weight: 700, color: "#ffd9d6" }); txt(ctx, line2, t.x + (right ? t.w - right : t.w - 8), t.y + t.h - 14, { size: 11, weight: 600, color: "#d5f2ec", align: "right" }); }
  else txt(ctx, `${line1}   ·   ${line2}   ·   Đã giao: ${s.rounds} đơn`, t.x + 20, t.y + t.h - 12, { size: 12.5, weight: 700, color: "#ffd9d6" });
}
function jar(ctx, x, y, w, h, part, title, value, small) {
  ctx.fillStyle = "rgba(255,255,255,.16)"; rr(ctx, x, y, w, h, 7); ctx.fill();
  ctx.save(); rr(ctx, x, y, w, h, 7); ctx.clip(); ctx.fillStyle = title === "lên phổi" ? "#b0264f" : BRIGHT; ctx.fillRect(x, y + h * (1 - part), w, h * part); ctx.restore();
  ctx.strokeStyle = "#fff"; ctx.lineWidth = small ? 1.5 : 2.4; rr(ctx, x, y, w, h, 7); ctx.stroke();
  txt(ctx, value, x + w / 2, y + h * 0.36, { size: small ? 11 : 17, weight: 800, color: "#fff", align: "center", max: w - 4, halo: "rgba(40,5,20,.55)" });
  txt(ctx, title, x + w / 2, y + h * 0.7, { size: small ? 9.5 : 12.5, weight: 700, color: "#fff", align: "center", max: w - 4, halo: "rgba(40,5,20,.55)" });
}
const minuteAt = s => ({ sec: clamp(s._min.t / MINUTE, 0, 1) * 60, part: clamp(s._min.t / MINUTE, 0, 1) });
const MINUTE = 7; // s on screen for one minute of the heart
function drawCycle(ctx, s, g) {
  const { tray: t, small } = g, jw = small ? 72 : 126, pad = small ? 4 : 10;
  const ml = s._min ? minuteAt(s).part * oneMinute().each * 1000 : s.pumped, full = s._min ? 5250 : Math.max(420, ml);
  const value = s._min ? `${fmt(ml / 1000, 2)} L` : `${fmt(ml, 0)} mL`;
  jar(ctx, t.x + pad, t.y + pad, jw, t.h - 2 * pad, ml / full, "lên phổi", value, small);
  jar(ctx, t.x + t.w - pad - jw, t.y + pad, jw, t.h - 2 * pad, ml / full, "đi cơ thể", value, small);
  const x = t.x + pad + jw + (small ? 8 : 22), w = t.w - 2 * (x - t.x), y = t.y + (small ? 6 : 14), h = small ? 20 : 34;
  if (s._min) {
    const p = minuteAt(s);
    txt(ctx, `${fmt(p.part * oneMinute().beats, 0)} nhịp`, x + w / 2, t.y + t.h * 0.3, { size: small ? 12 : 20, weight: 800, color: "#fff", align: "center" });
    ctx.fillStyle = "rgba(255,255,255,.2)"; rr(ctx, x, t.y + t.h * 0.5, w, small ? 7 : 12, 6); ctx.fill();
    ctx.fillStyle = YELLOW; rr(ctx, x, t.y + t.h * 0.5, w * p.part, small ? 7 : 12, 6); ctx.fill();
    return txt(ctx, `Máu trong cơ thể: ${fmt(BLOOD / 1000, 1)} L, không đổi`, x + w / 2, t.y + t.h * 0.8, { size: small ? 10.5 : 15, weight: 700, color: "#ffd9d6", align: "center", max: w });
  }
  let x0 = x;
  const at = s.beat === "atria" ? 0 : s.beat === "vent" ? 1 : s.kicked ? 1 : 2, prog = s.beat === "atria" ? s.beatT / T_ATRIA : s.beat === "vent" ? s.beatT / T_VENT : s.kicked ? 0 : clamp((s.fill - ESV) / 50, 0, 1);
  const shares = small ? [0.24, 0.36, 0.4] : PHASES.map(p => p.share), names = small ? ["Nhĩ", "Thất co", "Dãn chung"] : ["Nhĩ co", "Thất co", "Dãn chung"];
  PHASES.forEach((p, i) => {
    const bw = w * shares[i], on = i === at && !(s.kicked && s.beat === "rest");
    ctx.fillStyle = on ? ["#ffb27a", "#ff7a80", "#9fdccf"][i] : "rgba(255,255,255,.16)"; rr(ctx, x0 + 1, y, bw - 2, h, 6); ctx.fill();
    txt(ctx, names[i], x0 + bw / 2, y + h * (small ? 0.52 : 0.35), { size: small ? 10 : 13, weight: 800, color: on ? INK : "#cfeae5", align: "center", max: bw - 4 });
    if (!small) txt(ctx, `${fmt(p.share * 0.8, 1)} s`, x0 + bw / 2, y + h * 0.75, { size: 11.5, weight: 600, color: on ? INK : "#cfeae5", align: "center" });
    if (i === at) { ctx.fillStyle = YELLOW; rr(ctx, x0 + bw * prog - 2, y - 3, 4, h + 6, 2); ctx.fill(); }
    x0 += bw;
  });
  const n = Math.min(STREAK, s.streak), r = small ? 6 : 11, cy = y + h + (small ? 14 : 24);
  for (let i = 0; i < STREAK; i++) { heartPath(ctx, x + w / 2 + (i - (STREAK - 1) / 2) * r * 3, cy, r); ctx.fillStyle = i < n ? BRIGHT : "rgba(255,255,255,.2)"; ctx.fill(); ctx.strokeStyle = "#fff"; ctx.lineWidth = 1.4; ctx.stroke(); }
  txt(ctx, small ? `${n}/${STREAK} nhịp đầy · chậm ${SLOW} lần` : `${n}/${STREAK} nhịp đầy liên tiếp · một nhịp thật dài 0,8 giây, ở đây chiếu chậm ${SLOW} lần`, x + w / 2, t.y + t.h - (small ? 8 : 12), { size: small ? 9.5 : 12.5, weight: 600, color: "#d5f2ec", align: "center", max: w });
}

// ---------- a day with Minh's family ----------
function person(ctx, x, y, k, { hair = "#3a2418", shirt = "#ff8a5c", pants = "#2f5d8a", run = null, sit = false, cane = false, grey = false } = {}) {
  ctx.save(); ctx.translate(x, y); ctx.scale(k, k); ctx.lineCap = ctx.lineJoin = "round";
  const limb = (pts, w, c) => { ctx.lineWidth = w; ctx.strokeStyle = c; ctx.beginPath(); pts.forEach((p, i) => ctx[i ? "lineTo" : "moveTo"](...p)); ctx.stroke(); };
  const skin = "#ffd2ac", a = run ?? 0, moving = run !== null, lean = moving ? 5 : 0;
  if (sit) { limb([[0, -24], [15, -24], [16, -2]], 7, pants); limb([[-2, -23], [11, -21], [11, -1]], 7, pants); }
  else for (const q of [0, Math.PI]) { const v = moving ? Math.sin(a + q) : 0.12 * (q ? 1 : -1); limb([[0, -26], [v * 13, -14 + (moving ? Math.max(0, Math.cos(a + q)) * -5 : 0)], [v * 15 - (moving ? Math.max(0, Math.cos(a + q)) * 11 : 0), -1 - (moving ? Math.max(0, Math.cos(a + q)) * 7 : 0)]], 7, pants); }
  const v = moving ? Math.sin(a) : 0;
  limb([[lean, -44], [lean - v * 11, -36], [lean - v * 11 + (moving ? 8 : 0), -30 + (moving ? -6 : 0)]], 5, skin);
  limb([[lean * 0.2, -28], [lean, -46]], 15, shirt);
  limb([[lean, -44], [lean + v * 11, -35], [lean + v * 11 + (moving ? 8 : cane ? 14 : 2), -28 + (moving ? -7 : cane ? 3 : 0)]], 5, skin);
  if (cane) limb([[lean + 15, -28], [18, -1]], 3, "#8a5a34");
  ctx.fillStyle = skin; disc(ctx, lean + 2, -61, 10.5); ctx.fill();
  ctx.fillStyle = grey ? "#d5dbe0" : hair; ctx.beginPath(); ctx.arc(lean + 1, -63, 11, Math.PI * 0.95, Math.PI * 1.95); ctx.quadraticCurveTo(lean + 4, -68, lean - 9, -60); ctx.closePath(); ctx.fill();
  ctx.fillStyle = INK; disc(ctx, lean + 6, -61, 1.4); ctx.fill();
  ctx.strokeStyle = INK; ctx.lineWidth = 1.3; ctx.beginPath(); ctx.arc(lean + 6, -57.5, 2.6, 0.1 * Math.PI, 0.8 * Math.PI); ctx.stroke();
  ctx.restore();
}
function drawWindow(ctx, s, g) {
  const b = g.window, clock = s._clock ?? 0, on = started(s);
  ctx.save(); rr(ctx, b.x, b.y, b.w, b.h, g.small ? 7 : 12); ctx.clip();
  const k = Math.max(b.w / 130, b.h / 100); ctx.translate(b.x + b.w / 2 - 65 * k, b.y + b.h - 100 * k); ctx.scale(k, k);
  if (s.scene === "run") {
    ctx.fillStyle = "#bfe6ff"; ctx.fillRect(-60, -20, 260, 130); ctx.fillStyle = "#93d3a2"; ctx.fillRect(-60, 66, 260, 60); ctx.fillStyle = "#8b98a5"; ctx.fillRect(-60, 78, 260, 40);
    const v = on ? clock * 90 : 0;
    for (let i = 0; i < 5; i++) { const x = ((((i * 52 - v * 0.5) % 260) + 260) % 260) - 60; tree(ctx, x, 68, 1.1); }
    ctx.strokeStyle = "#fff"; ctx.lineWidth = 3; ctx.setLineDash([14, 12]); ctx.lineDashOffset = v; ctx.beginPath(); ctx.moveTo(-60, 97); ctx.lineTo(200, 97); ctx.stroke(); ctx.setLineDash([]);
    const bx = on ? 98 + Math.sin(clock * 0.9) * 6 : 84;
    ctx.fillStyle = "#f7b32b"; rr(ctx, bx, 32, 78, 44, 8); ctx.fill(); ctx.fillStyle = "#eaf8ff"; for (const e of [7, 27, 47]) { rr(ctx, bx + e, 39, 15, 14, 3); ctx.fill(); }
    ctx.fillStyle = "#26323a"; for (const e of [16, 60]) { disc(ctx, bx + e, 77, 8); ctx.fill(); }
    person(ctx, on ? 48 : 54, 90, 0.98, { run: on ? clock * 11 : null });
    if (on) { ctx.fillStyle = "#49a7e8"; for (const e of [0, 1]) { const q = (clock * 1.4 + e * 0.5) % 1; disc(ctx, 38 - q * 14, 24 + q * 12, 2, 3); ctx.fill(); } }
  } else if (s.scene === "give") {
    ctx.fillStyle = "#fff1e2"; ctx.fillRect(-60, -20, 260, 100); ctx.fillStyle = "#e7c9a6"; ctx.fillRect(-60, 80, 260, 40);
    ctx.fillStyle = "#fff"; rr(ctx, 88, 14, 34, 30, 4); ctx.fill(); heartPath(ctx, 105, 29, 9); ctx.fillStyle = BRIGHT; ctx.fill();
    ctx.fillStyle = "#4bb8ad"; rr(ctx, 14, 40, 12, 50, 5); ctx.fill(); rr(ctx, 14, 66, 48, 12, 5); ctx.fill();
    person(ctx, 36, 90, 1, { sit: true, shirt: "#5fa8d3", pants: "#4b5563" });
    ctx.fillStyle = "#fff"; ctx.strokeStyle = "#8a94a0"; ctx.lineWidth = 2; rr(ctx, 82, 52, 22, 28, 5); ctx.fill(); ctx.stroke();
    ctx.fillStyle = DARK; rr(ctx, 84, 57, 18, 21, 4); ctx.fill(); // a full bag: blood from a vein is dark red
    if (!on) { ctx.strokeStyle = DARK; ctx.lineWidth = 2.2; ctx.beginPath(); ctx.moveTo(93, 52); ctx.quadraticCurveTo(86, 36, 44, 60); ctx.stroke(); }
    else { ctx.fillStyle = "#fff"; ctx.strokeStyle = "#c98f6a"; ctx.lineWidth = 1.6; rr(ctx, 56, 46, 13, 15, 3); ctx.fill(); ctx.stroke(); ctx.fillStyle = "#f7b32b"; ctx.fillRect(58, 52, 9, 7); }
  } else {
    ctx.fillStyle = "#ffe5bd"; ctx.fillRect(-60, -20, 260, 100); ctx.fillStyle = "#8fcf9c"; ctx.fillRect(-60, 72, 260, 50);
    ctx.fillStyle = "#ffd25e"; disc(ctx, 108, 20, 12); ctx.fill(); tree(ctx, 112, 76, 1.9, "#3d9a86");
    ctx.fillStyle = "#a8683a"; rr(ctx, 14, 64, 68, 7, 3); ctx.fill(); rr(ctx, 14, 42, 68, 8, 3); ctx.fill(); ctx.fillRect(20, 44, 5, 46); ctx.fillRect(72, 44, 5, 46);
    person(ctx, 42, 90, 1, { sit: true, grey: true, cane: true, shirt: "#8a7bd8", pants: "#6b5b4b" });
  }
  ctx.restore();
  ctx.strokeStyle = "#fff"; ctx.lineWidth = g.small ? 1.6 : 3; rr(ctx, b.x, b.y, b.w, b.h, g.small ? 7 : 12); ctx.stroke();
}
function drawTube(ctx, s, g) { // the artery to the legs, cut lengthwise
  const b = g.tube, { small } = g, cy = b.y + b.h * (small ? 0.4 : 0.46), R = b.h * (small ? 0.24 : 0.27), open = R * (s.lumen / 100), wall = small ? 5 : 9;
  ctx.fillStyle = "#fffdf6"; rr(ctx, b.x, b.y, b.w, b.h, small ? 7 : 12); ctx.fill();
  ctx.save(); rr(ctx, b.x, b.y, b.w, b.h, small ? 7 : 12); ctx.clip();
  ctx.fillStyle = WALL_EDGE; ctx.fillRect(b.x, cy - R - wall, b.w, 2 * (R + wall)); ctx.fillStyle = WALL; ctx.fillRect(b.x, cy - R - wall + 1.5, b.w, 2 * (R + wall) - 3);
  ctx.fillStyle = BRIGHT; ctx.fillRect(b.x, cy - R, b.w, 2 * R);
  const mid = b.x + b.w / 2, half = b.w * 0.34;
  for (const q of [-1, 1]) {
    ctx.fillStyle = "#ffd36b"; ctx.strokeStyle = "#c08a1c"; ctx.lineWidth = 1.5;
    ctx.beginPath(); ctx.moveTo(mid - half, cy + q * R); ctx.bezierCurveTo(mid - half * 0.4, cy + q * R, mid - half * 0.5, cy + q * open, mid, cy + q * open); ctx.bezierCurveTo(mid + half * 0.5, cy + q * open, mid + half * 0.4, cy + q * R, mid + half, cy + q * R); ctx.fill(); if (s.lumen < 100) ctx.stroke();
  }
  const speed = 26 * day(s).muscle;
  for (let i = 0; i < 9; i++) { const t = ((i / 9) + (s._clock ?? 0) * speed / 160) % 1, x = b.x + t * b.w, squeeze2 = mix(1, s.lumen / 100, Math.exp(-(((x - mid) / (half * 0.6)) ** 2))); ctx.fillStyle = "#ff9a96"; disc(ctx, x, cy + (rnd(i) - 0.5) * 1.3 * R * squeeze2, small ? 2.6 : 5, small ? 1.8 : 3.4); ctx.fill(); }
  ctx.restore();
  for (const q of [-1]) { // the grip
    const y = cy + q * open, r = small ? 6.5 : 10;
    ctx.fillStyle = s._drag?.kind === "lumen" || (s._over && inBox(s._over, b)) ? YELLOW : "#fff"; ctx.strokeStyle = INK; ctx.lineWidth = 1.8; disc(ctx, mid, y + q * r * 0.55, r); ctx.fill(); ctx.stroke();
    ctx.fillStyle = INK; ctx.beginPath(); ctx.moveTo(mid - r * 0.4, y + q * r * 0.35); ctx.lineTo(mid + r * 0.4, y + q * r * 0.35); ctx.lineTo(mid, y + q * r * 0.95); ctx.fill();
  }
  ctx.strokeStyle = "#fff"; ctx.lineWidth = small ? 1.6 : 3; rr(ctx, b.x, b.y, b.w, b.h, small ? 7 : 12); ctx.stroke();
  txt(ctx, small ? `mở ${fmt(s.lumen, 0)} %` : `Lòng mạch mở ${fmt(s.lumen, 0)} %`, mid, b.y + b.h - (small ? 7 : 12), { size: small ? 10 : 13, weight: 700, align: "center" });
}
function drawDay(ctx, s, g, q) {
  const { small, tray: t } = g, on = started(s), narrow = s.scene === "narrow" && on;
  if (!small || !narrow) drawWindow(ctx, s, g);
  if (q) {
    const x = g.window.x + g.window.w, n = SCENES.indexOf(s.scene) + 1;
    return txt(ctx, `Cảnh ${n}/3 · Em đoán:`, x + (t.x + t.w - x) / 2, t.y + (small ? 14 : 28), { size: small ? 11.5 : 18, weight: 700, color: "#fff", align: "center" });
  }
  if (narrow) drawTube(ctx, s, g);
  const d = day(s), tr = g.track, m = g.meter, knob = rateX(g, d.rate), top = rateX(g, topRate(s));
  const sum = `${fmt(d.rate, 0)} nhịp × ${fmt(d.sv, 1)} mL ≈ ${fmt(d.output, 2)} L/phút`;
  txt(ctx, small ? sum : `Mỗi phút: ${sum}`, tr.x, t.y + (small ? 10 : 17), { size: small ? 11.5 : 16, weight: 700, color: "#fff", max: small ? t.x + t.w - tr.x - 6 : tr.w + 6 });
  ctx.fillStyle = "rgba(255,255,255,.2)"; rr(ctx, tr.x, tr.y - tr.h / 2, tr.w, tr.h, tr.h / 2); ctx.fill();
  ctx.fillStyle = "rgba(255,255,255,.42)"; rr(ctx, tr.x, tr.y - tr.h / 2, top - tr.x, tr.h, tr.h / 2); ctx.fill();
  ctx.fillStyle = "#ff8f8c"; rr(ctx, tr.x, tr.y - tr.h / 2, knob - tr.x, tr.h, tr.h / 2); ctx.fill();
  if (!small) for (const v of [50, 75, 100, 125, 150, 175, 200]) txt(ctx, String(v), rateX(g, v), tr.y + 16, { size: 10.5, weight: 600, color: "#a8d5cf", align: "center" });
  const beat = volumes(s).phase === 1 ? 1.14 : 1, r = (small ? 10 : 16) * beat * (s._drag?.kind === "rate" ? 1.12 : 1);
  heartPath(ctx, knob, tr.y - (small ? 0 : 1), r); ctx.fillStyle = BRIGHT; ctx.fill(); ctx.strokeStyle = "#fff"; ctx.lineWidth = small ? 2 : 3; ctx.stroke();
  // what the heart sends out against what the body needs
  const max = d.target * 1.45, fill = clamp(d.output / max, 0, 1), good = daySolved(s), tx = m.x + (m.w * d.target) / max, y = m.y;
  ctx.fillStyle = "rgba(255,255,255,.16)"; rr(ctx, m.x, y, m.w, m.h, m.h / 2); ctx.fill();
  ctx.fillStyle = Math.abs(d.ratio - 1) <= (s.scene === "narrow" ? 0.1 : 0.05) ? "#2fd08b" : d.ratio < 1 ? "#ffa24d" : "#b49bff"; rr(ctx, m.x, y, m.w * fill, m.h, m.h / 2); ctx.fill();
  ctx.fillStyle = "#fff"; ctx.fillRect(tx - 1.5, y - 3, 3, m.h + 6);
  const cy = y + m.h + (small ? 8.5 : 14);
  txt(ctx, `tim bơm ${fmt(d.output, 1)}`, m.x, cy, { size: small ? 9.5 : 12.5, weight: 600, color: "#cfeae5" });
  txt(ctx, `cơ thể cần ${fmt(d.target, 1)}${small ? "" : " L/phút"}`, tx, cy, { size: small ? 9.5 : 12.5, weight: 700, color: "#fff", align: "center" });
  if (!small) {
    if (!(s[DONE_KEY[s.scene]] && !dayDone(s))) {
      const b = g.side;
      ctx.fillStyle = "rgba(255,255,255,.1)"; rr(ctx, b.x, b.y, b.w - 6, b.h, 10); ctx.fill();
      txt(ctx, "Huyết áp (mô hình)", b.x + b.w / 2 - 3, b.y + 17, { size: 11.5, weight: 600, color: "#d5f2ec", align: "center" });
      txt(ctx, `${fmt(d.systolic, 0)}/${fmt(d.diastolic, 0)}`, b.x + b.w / 2 - 3, b.y + 44, { size: 25, weight: 800, color: "#fff", align: "center" });
      txt(ctx, "mmHg", b.x + b.w / 2 - 3, b.y + 68, { size: 12, weight: 600, color: "#d5f2ec", align: "center" });
      txt(ctx, "lúc nghỉ: khoảng 120/80", b.x + b.w / 2 - 3, b.y + 86, { size: 10.5, weight: 600, color: "#a8d5cf", align: "center" });
    }
  }
}

// ---------- river: the vessels unrolled ----------
const BRANCH = [1, 3, 5, 13, 5, 3, 1], CHANNEL = [30, 15, 9, 3.2, 10, 17, 34], SPREAD = [0, 34, 26, 11.5, 26, 34, 0];
const riverX = (g, x) => g.stream.x + (x / VESSELS.length) * g.stream.w;
const riverY = (g, i, j) => g.stream.y + g.stream.h / 2 + (j - (BRANCH[i] - 1) / 2) * SPREAD[i] * (g.stream.h / 152);
function paintRiver(ctx, g) {
  paintLand(ctx, g);
  const { stream: v, small } = g, k = v.h / 152;
  ctx.fillStyle = "rgba(120,205,180,.35)"; disc(ctx, v.x + v.w / 2, v.y + v.h / 2, v.w * 0.24, v.h * 0.56); ctx.fill();
  const seed = [[0.03, 0.36], [0.075, 0.95], [0.09, 0.33], [0.91, 0.33], [0.925, 0.95], [0.97, 0.36], [0.025, 0.9], [0.975, 0.92]];
  seed.forEach(([x, y], i) => (i % 3 === 1 ? house : tree)(ctx, v.x + v.w * x, v.y + v.h * y + 6 * k, (small ? 0.6 : 1.1) * k, i % 3 === 1 ? ["#ff8a5c", "#5fa8d3", "#f7b32b"][i % 3] : undefined));
  const tone = x => blend(BRIGHT, DARK, clamp((x - 3.15) / 0.7, 0, 1)), W = v.w / VESSELS.length;
  for (const pass of [0, 1, 2]) for (let i = 0; i < VESSELS.length; i++) {
    const c = CHANNEL[i] * k, edge = i < 3 ? [7, 5][pass] : [3, 1.8][pass];
    for (let j = 0; j < BRANCH[i]; j++) {
      const y = riverY(g, i, j), x0 = v.x + i * W, x1 = x0 + W;
      const colour = pass === 0 ? (i < 3 ? WALL_EDGE : THIN_EDGE) : pass === 1 ? (i < 3 ? WALL : THIN) : i === CAP ? (() => { const f = ctx.createLinearGradient(x0, 0, x1, 0); f.addColorStop(0, tone(3)); f.addColorStop(1, tone(4)); return f; })() : tone(i + 0.5);
      ctx.strokeStyle = colour; ctx.lineCap = "butt"; ctx.lineWidth = Math.max(1, c + (pass < 2 ? edge * 2 * k : 0));
      ctx.beginPath(); ctx.moveTo(x0 + (i ? W * 0.26 : 0), y); ctx.lineTo(x1 - (i < 6 ? W * 0.24 : 0), y); ctx.stroke();
      const link = (n, a, b, w1) => { // curved join to the neighbouring stretch
        const jj = Math.min(BRANCH[n] - 1, Math.floor((j * BRANCH[n]) / BRANCH[i])), y2 = riverY(g, n, jj);
        ctx.lineWidth = Math.max(1, Math.min(c, w1) + (pass < 2 ? edge * 2 * k : 0));
        ctx.beginPath(); ctx.moveTo(a, y); ctx.bezierCurveTo((a + b) / 2, y, (a + b) / 2, y2, b, y2); ctx.stroke();
      };
      if (i && BRANCH[i] > BRANCH[i - 1]) link(i - 1, x0 + W * 0.27, x0 - W * 0.25, CHANNEL[i] * k);
      if (i < 6 && BRANCH[i] > BRANCH[i + 1]) link(i + 1, x1 - W * 0.25, x1 + W * 0.27, CHANNEL[i] * k);
    }
  }
  heartPath(ctx, v.x - (small ? 1 : 12), v.y + v.h / 2, 15 * k); ctx.fillStyle = "#e8606f"; ctx.fill(); ctx.strokeStyle = "#9e2a42"; ctx.lineWidth = 2; ctx.stroke();
  heartPath(ctx, v.x + v.w + (small ? 1 : 12), v.y + v.h / 2, 15 * k); ctx.fillStyle = "#e8606f"; ctx.fill(); ctx.stroke();
}
function drawRiver(ctx, s, g) {
  const { stream: v, board: b, small } = g, W = v.w / VESSELS.length, k = v.h / 152, x = probeAt(s), px = riverX(g, x), stage = measuring(s), clock = s._clock ?? 0;
  ctx.drawImage(still(`river|${g.w}|${g.h}`, g.w, g.h, c => paintRiver(c, g)), 0, 0, g.w, g.h);
  for (let i = 0; i < VESSELS.length; i++) { // drawn speeds are squeezed together, or the capillaries would look still
    const pace = (0.12 + 0.3 * Math.log10(river(i + 0.5).speed / 0.3)) * 0.55, n = i === CAP ? 3 : 4;
    for (let j = 0; j < BRANCH[i]; j++) for (let q = 0; q < n; q++) {
      const t = (q / n + clock * pace + rnd(j, i)) % 1, bright = i < CAP || (i === CAP && t < 0.5);
      ctx.fillStyle = bright ? "#ff9a96" : "#c2506e"; disc(ctx, v.x + (i + 0.24 + t * 0.52) * W, riverY(g, i, j) + (rnd(q, j + i) - 0.5) * CHANNEL[i] * k * 0.5, clamp(CHANNEL[i] * k * 0.24, 1.3, 6), clamp(CHANNEL[i] * k * 0.17, 1, 4)); ctx.fill();
    }
    txt(ctx, small ? VESSELS[i].short : VESSELS[i].name, v.x + (i + 0.5) * W, v.y - (small ? 5 : 9), { size: small ? 9.5 : 12.5, weight: i === stage ? 800 : 600, align: "center", color: i === stage ? "#a3341b" : INK, max: W - 3 });
  }
  // three strips under the river, on the same horizontal axis: what has been measured so far
  ctx.fillStyle = "#fffdf6"; ctx.strokeStyle = "#8fb9b6"; ctx.lineWidth = 1.5; rr(ctx, b.x, b.y, b.w, b.h, small ? 8 : 14); ctx.fill(); ctx.stroke();
  const head = small ? 3 : 6, h = b.h / 3, all = s.seen === ALL_SEEN;
  const rows = [
    ["Huyết áp trung bình (mmHg)", "right", "#c2264a", i => river(i).mean, i => river(i).mean / 100],
    ["Tốc độ máu (mm/giây)", "center", "#1769d2", i => river(i).speed, i => Math.log10(river(i).speed / 0.2) / 3.3],
    ["Tổng tiết diện (cm²)", "left", "#0f7a6c", i => river(i).area, i => Math.log10(river(i).area / 1.6) / 3.3],
  ];
  const got = i => (s.seen >> i) & 1;
  rows.forEach(([name, side, color, value, high], r) => { // each title sits where its curve is low
    const y0 = b.y + r * h + head, y1 = b.y + (r + 1) * h - (small ? 4 : 8), Y = q => mix(y1, y0 + (small ? 11 : 18), clamp(q, 0, 1));
    if (r) { ctx.strokeStyle = "#d9ebe7"; ctx.lineWidth = 1; ctx.beginPath(); ctx.moveTo(b.x + 6, b.y + r * h); ctx.lineTo(b.x + b.w - 6, b.y + r * h); ctx.stroke(); }
    txt(ctx, name, side === "left" ? b.x + (small ? 6 : 12) : side === "right" ? b.x + b.w - (small ? 6 : 12) : b.x + b.w / 2, b.y + r * h + (small ? 8 : 13), { size: small ? 9.5 : 12.5, weight: 700, color, align: side });
    for (let i = 0; i < VESSELS.length; i++) {
      if (!got(i)) { txt(ctx, "?", v.x + (i + 0.5) * W, (y0 + y1) / 2, { size: small ? 11 : 17, weight: 700, color: "#c3d8d5", align: "center" }); continue; }
      ctx.save(); ctx.beginPath(); ctx.rect(v.x + i * W - 0.5, y0 - 4, W + 1, y1 - y0 + 8); ctx.clip();
      ctx.beginPath(); ctx.moveTo(v.x + i * W, y1 + 2);
      for (let q = 0; q <= 16; q++) ctx.lineTo(v.x + (i + q / 16) * W, Y(high(i + q / 16 - (q === 16 ? 1e-6 : 0))));
      ctx.lineTo(v.x + (i + 1) * W, y1 + 2); ctx.closePath(); ctx.fillStyle = `${color}22`; ctx.fill();
      ctx.beginPath(); for (let q = 0; q <= 16; q++) ctx[q ? "lineTo" : "moveTo"](v.x + (i + q / 16) * W, Y(high(i + q / 16 - (q === 16 ? 1e-6 : 0))));
      ctx.strokeStyle = color; ctx.lineWidth = small ? 2 : 3; ctx.stroke(); ctx.restore();
      const val = value(i + 0.5), text = r === 1 ? fmt(val, val < 1 ? 2 : val < 20 ? 1 : 0) : fmt(val, 0), yv = Y(high(i + 0.5));
      txt(ctx, text, v.x + (i + 0.5) * W, yv - (small ? 6 : 10) < y0 + 1 ? yv + (small ? 8 : 12) : yv - (small ? 6 : 10), { size: small ? 9.5 : 12.5, weight: 700, color, align: "center", halo: "#fffdf6" });
    }
  });
  ctx.strokeStyle = "rgba(18,58,64,.4)"; ctx.setLineDash([4, 4]); ctx.lineWidth = 1.6; ctx.beginPath(); ctx.moveTo(px, v.y + v.h * 0.6); ctx.lineTo(px, b.y + b.h - 3); ctx.stroke(); ctx.setLineDash([]);
  if (!s.seen && s._drag?.kind !== "probe") ghost(ctx, s, g, { x: px + g.r * 0.4, y: v.y + v.h / 2 }, { x: px + W * 1.5, y: v.y + v.h / 2 });
  drawRaft(ctx, clamp(px, g.r * 1.3, g.w - g.r * 1.3), v.y + v.h / 2, g.r * (s._drag?.kind === "probe" ? 1.1 : 1), { bright: x < 3.5 ? 1 : 0, who: s.driver, clock, lift: s._drag?.kind === "probe" ? 0.5 : 0 });
  if (all && s.whySlow === "area") { const cx = v.x + (CAP + 0.5) * W; sign(ctx, g, ["chậm nhất"], cx, v.y + v.h - (small ? 4 : 8), { hot: true }); }
}
function drawGauges(ctx, s, g) {
  const { tray: t, small } = g, v = river(probeAt(s)), w = (t.w - (small ? 16 : 48)) / 3;
  const cells = [
    ["Huyết áp trung bình", `${fmt(v.mean, 0)} mmHg`, v.pulse > 4 ? `cao nhất ${fmt(v.systolic, 0)}, thấp nhất ${fmt(v.diastolic, 0)}` : "không còn đập theo nhịp tim", "#ff9aa8"],
    ["Tốc độ máu", speedText(v.speed), "ở chỗ bè đang đo", "#9fd0ff"],
    ["Tổng tiết diện", `${fmt(v.area, 0)} cm²`, "cộng mọi nhánh lại", "#9fe6d6"],
  ];
  cells.forEach(([name, value, note, color], i) => {
    const x = t.x + (small ? 4 : 12) + i * (w + (small ? 4 : 12)), y = t.y + (small ? 4 : 10), h = t.h - (small ? 8 : 20);
    ctx.fillStyle = "rgba(255,255,255,.1)"; rr(ctx, x, y, w, h, small ? 7 : 12); ctx.fill();
    txt(ctx, name, x + w / 2, y + h * 0.19, { size: small ? 10 : 13, weight: 600, color, align: "center", max: w - 6 });
    txt(ctx, value, x + w / 2, y + h * 0.51, { size: small ? 15 : 25, weight: 800, color: "#fff", align: "center", max: w - 6 });
    txt(ctx, note, x + w / 2, y + h * 0.83, { size: small ? 8.5 : 12, weight: 500, color: "#cfeae5", align: "center", max: w - 4 });
  });
}

// ---------- torso: where the heart really sits ----------
function drawTorso(ctx, s, g) {
  const b = g.torso, { small } = g, cx = b.x + b.w / 2, k = b.w / 128, known = s.guessHeart !== "none", top = b.y + (small ? 17 : 24);
  ctx.fillStyle = "rgba(255,253,246,.95)"; ctx.strokeStyle = known ? "#8fb9b6" : "#ff7a1a"; ctx.lineWidth = small ? 1.4 : 2.4; rr(ctx, b.x, b.y, b.w, b.h, small ? 8 : 14); ctx.fill(); ctx.stroke();
  txt(ctx, known ? "Tim của Minh" : small ? "Tim ở đâu?" : "Tim ở đâu? Chạm!", cx, b.y + (small ? 7.5 : 13), { size: small ? 9 : 12.5, weight: 700, align: "center", max: b.w - 4 });
  ctx.save(); ctx.beginPath(); ctx.rect(b.x + 1, top - 3, b.w - 2, b.y + b.h - top + 1); ctx.clip(); ctx.translate(cx, top); ctx.scale(k, k);
  ctx.fillStyle = "#ffd2ac"; disc(ctx, 0, 10, 17, 19); ctx.fill(); ctx.fillStyle = "#3a2418"; ctx.beginPath(); ctx.arc(0, 6, 18, Math.PI, TAU); ctx.fill();
  ctx.fillStyle = "#ffd2ac"; rr(ctx, -8, 24, 16, 16, 4); ctx.fill();
  ctx.fillStyle = "#ffe1c4"; ctx.strokeStyle = "#c98f6a"; ctx.lineWidth = 2; blob(ctx, [[-46, 48], [-16, 36], [16, 36], [46, 48], [50, 90], [42, 140], [-42, 140], [-50, 90]]); ctx.fill(); ctx.stroke();
  ctx.fillStyle = "rgba(247,150,164,.45)"; for (const q of [-1, 1]) { blob(ctx, [[q * 12, 50], [q * 28, 50], [q * 38, 84], [q * 34, 108], [q * 14, 102]]); ctx.fill(); }
  if (known) { ctx.save(); ctx.translate(3, 80); ctx.rotate(-0.45); ctx.scale(1 + 0.06 * Math.sin((s._clock ?? 0) * 7), 1); heartPath(ctx, 0, 0, 17); ctx.fillStyle = BRIGHT; ctx.fill(); ctx.strokeStyle = "#8f1027"; ctx.stroke(); ctx.restore(); }
  else for (const [q, e] of [[-30, 0], [0, 1], [30, 2]]) { ctx.globalAlpha = 0.65 + 0.3 * Math.sin((s._clock ?? 0) * 4 + e * 2); ctx.fillStyle = "#fff"; ctx.strokeStyle = BAD; disc(ctx, q, 80, 13); ctx.fill(); ctx.stroke(); ctx.globalAlpha = 1; txt(ctx, "?", q, 81, { size: 17, weight: 800, color: BAD, align: "center" }); }
  ctx.restore();
  if (!small) { txt(ctx, "phải", b.x + 7, b.y + b.h - 11, { size: 10.5, weight: 600, color: "#5a7d7b" }); txt(ctx, "trái", b.x + b.w - 7, b.y + b.h - 11, { size: 10.5, weight: 600, color: "#5a7d7b", align: "right" }); }
}

/** A hand that shows the drag. */
function ghost(ctx, s, g, a, b) {
  const t = ((s._clock ?? 0) % 2.4) / 2.4, k = ease(clamp(t * 1.5, 0, 1)), fade = t > 0.8 ? (1 - t) * 5 : 1, x = mix(a.x, b.x, k), y = mix(a.y, b.y, k), q = g.small ? 0.72 : 1.15;
  ctx.strokeStyle = "rgba(255,255,255,.95)"; ctx.lineWidth = g.small ? 2.4 : 4; ctx.setLineDash([6, 7]); ctx.lineCap = "round"; ctx.beginPath(); ctx.moveTo(a.x, a.y); ctx.lineTo(b.x, b.y); ctx.stroke(); ctx.setLineDash([]);
  ctx.save(); ctx.globalAlpha = fade; ctx.translate(x, y + 8 * q); ctx.scale(q, q); ctx.rotate(-0.25);
  ctx.fillStyle = "#fff"; ctx.strokeStyle = INK; ctx.lineWidth = 2; ctx.lineJoin = "round";
  ctx.beginPath(); ctx.moveTo(-3, -9); ctx.quadraticCurveTo(0, -13, 3, -9); ctx.lineTo(3.5, 3); ctx.lineTo(11, 5); ctx.quadraticCurveTo(14, 7, 13, 12); ctx.lineTo(10, 21); ctx.lineTo(-3, 21); ctx.lineTo(-9, 11); ctx.quadraticCurveTo(-9, 6, -3, 9); ctx.closePath(); ctx.fill(); ctx.stroke(); ctx.restore();
}

// ---------- the whole picture ----------
function draw(ctx, s, view) {
  wake(s);
  const g = geo(view, s), { small } = g, clock = s._clock ?? 0;
  s._geo = g;
  if (s.place === "river") drawRiver(ctx, s, g);
  else {
    // the town is painted once for the wide view and once for the heart view; in between the wide one is scaled
    const near = g.zoom >= 1, base = near ? g : { ...g, k: g.k0, cx: TOWN.cx, cy: TOWN.cy }, q = g.k / base.k;
    const img = still(`town|${g.w}|${g.h}|${near}`, g.w, g.h, c => paintTown(c, base)), oy = g.map.y + g.map.h / 2;
    ctx.drawImage(img, g.w / 2 - (g.w / 2 + (g.cx - base.cx) * base.k) * q, oy - (oy + (g.cy - base.cy) * base.k) * q, g.w * q, g.h * q);
    ctx.save(); ctx.translate(g.w / 2 - g.cx * g.k, oy - g.cy * g.k); ctx.scale(g.k, g.k);
    const push = volumes(s).phase === 1 ? 1 : 0;
    s._push = mix(s._push ?? 0, push, 0.2);
    for (const [key, c] of Object.entries(CANALS)) drift(ctx, c.path, s, { bright: c.rich, seed: key.length, speed: 1, r: small ? 10 : 8.5 });
    ctx.fillStyle = "#a8745a"; for (const y of [ARCH - 40, ARCH + 34]) { rr(ctx, 738, y, 94, 7, 3); ctx.fill(); }
    if (g.zoom < 1) drawLungs(ctx, s, g);
    drawShops(ctx, s, g);
    drawHeart(ctx, s, g);
    if (s.place === "pump" && !s._min && g.zoom > 0.6) drawGloves(ctx, s);
    ctx.restore();
    drawSigns(ctx, s, g);
    if (g.zoom < 0.5) drawLegend(ctx, g);
    if (s.place === "ride") drawRide(ctx, s, g);
    if (s.place === "pump" && s._min) { const p = lapPoint(s); drawRaft(ctx, g.X(p.x), g.Y(p.y), g.r * 1.1, { bright: p.bright, who: s.driver, clock, flag: true }); }
    if (s.place === "pump" && g.zoom > 0.6 && !s._min) drawTorso(ctx, s, g);
  }
  drawHeader(ctx, s, g);
  drawTray(ctx, s, g);
  for (const b of buttons(s, g)) drawButton(ctx, s, g, b);
  drawFoot(ctx, s, g);
  if (s._party) drawParty(ctx, s, g);
  const grab = s._drag ? "grabbing" : s._over && canGrab(s, g, s._over) ? "grab" : s._over && (buttons(s, g).some(b => hitButton(b, s._over)) || s._hot) ? "pointer" : "default";
  if (ctx.canvas.style.cursor !== grab) ctx.canvas.style.cursor = grab;
}
function drawFoot(ctx, s, g) {
  const y = g.h - g.foot / 2, { small } = g;
  if (s.place === "river") return txt(ctx, small ? "Số liệu trung bình lúc nghỉ, đã làm tròn. Hình không theo tỉ lệ." : "Số liệu trung bình của người lớn lúc nghỉ, đã làm tròn; mỗi tài liệu có thể hơi khác. Bề rộng, số nhánh, tốc độ và độ cao hai đồ thị dưới không theo tỉ lệ.", g.w / 2, y, { size: small ? 9 : 11.5, weight: 500, color: "#cfeae5", align: "center", max: g.w - 12 });
  if (s.place === "day") return txt(ctx, small ? "Mô hình đơn giản, số liệu trung bình của người lớn." : "Mô hình đơn giản với số liệu trung bình của người lớn; mỗi người một khác. Thấy bất thường thì hỏi bác sĩ, đừng tự đoán bệnh.", g.w / 2, y, { size: small ? 9 : 11.5, weight: 500, color: "#cfeae5", align: "center", max: g.w - 12 });
  if (!small) return txt(ctx, "Nhìn Minh từ phía trước nên nửa phải của tim nằm bên trái hình. Máu nghèo O₂ màu đỏ thẫm, không phải màu xanh. Sơ đồ vẽ gọn, không theo tỉ lệ.", g.w / 2, y, { size: 11.5, weight: 500, color: "#cfeae5", align: "center", max: g.w - 16 });
  const items = [["giàu O₂", BRIGHT], ["nghèo O₂ (không phải màu xanh)", "#c23a61"]];
  let x = 8;
  for (const [t, c] of items) { ctx.fillStyle = c; disc(ctx, x + 3, y, 3.6); ctx.fill(); ctx.strokeStyle = "#fff"; ctx.lineWidth = 0.8; ctx.stroke(); txt(ctx, t, x + 10, y + 0.5, { size: 9, weight: 600, color: "#e6f7f3" }); x += 17 + ctx.measureText(t).width; }
  txt(ctx, "nhìn từ trước, vẽ gọn", g.w - 6, y + 0.5, { size: 9, weight: 500, color: "#cfeae5", align: "right" });
}
function drawRide(ctx, s, g) {
  const i = here(s), p = raftNow(s, g), clock = s._clock ?? 0;
  if (s._drag?.kind === "raft") {
    const [x, y] = dockOf(i, s.organ);
    ctx.strokeStyle = "rgba(255,255,255,.9)"; ctx.lineWidth = g.small ? 2 : 3.4; ctx.setLineDash([5, 6]); ctx.lineCap = "round"; ctx.beginPath(); ctx.moveTo(g.X(x), g.Y(y)); ctx.lineTo(p.x, p.y); ctx.stroke(); ctx.setLineDash([]);
    ctx.strokeStyle = YELLOW; ctx.lineWidth = 2; disc(ctx, g.X(x), g.Y(y), g.r * 0.7, g.r * 0.45); ctx.stroke();
  } else if (!s.traceLen && !s._ride && s.guessPass !== "none") {
    ghost(ctx, s, g, { x: p.x + g.r * 0.3, y: p.y }, { x: g.X(DOCK[RA][0]) - g.r * 0.6, y: g.Y(DOCK[RA][1]) + g.r * 0.2 });
  }
  if (!s._ride && !s._drag && s.traceLen < STATIONS.length) { const q = (clock * 0.8) % 1; ctx.strokeStyle = `rgba(255,197,49,${0.95 * (1 - q)})`; ctx.lineWidth = g.small ? 2.4 : 4; disc(ctx, p.x, p.y, g.r * (1.35 + q * 0.75), g.r * (0.95 + q * 0.6)); ctx.stroke(); }
  drawRaft(ctx, p.x, p.y, g.r * (s._drag?.kind === "raft" ? 1.14 : 1), { ...p, who: s.driver, clock, sad: s._shake > 0 });
  drawSwap(ctx, s, g);
  if (s._no) {
    const [x, y] = s._no.i === BODY ? [SHOP_X[s._no.organ], SHOP.y + 45] : DOCK[s._no.i], q = clamp(1.4 - s._no.t, 0, 1), r = (g.small ? 11 : 19) * (1 + 0.15 * Math.sin(Math.min(1, s._no.t * 4) * Math.PI));
    ctx.globalAlpha = q; ctx.fillStyle = "#fff"; disc(ctx, g.X(x), g.Y(y), r); ctx.fill(); ctx.strokeStyle = "#d9480f"; ctx.lineWidth = r * 0.26; ctx.stroke(); ctx.beginPath(); ctx.moveTo(g.X(x) - r * 0.6, g.Y(y) - r * 0.6); ctx.lineTo(g.X(x) + r * 0.6, g.Y(y) + r * 0.6); ctx.stroke(); ctx.globalAlpha = 1;
  }
}
/** The flagged raft during the fast-forward minute: one lap takes lapTime seconds, starting in the left ventricle. */
function lapPoint(s) {
  const lap = (minuteAt(s).sec / oneMinute().lap) % 1;
  let d = lap * Array.from({ length: 10 }, (_, i) => leg(i, MUSCLE).path.total).reduce((a, b) => a + b, 0);
  for (let n = 0; n < 10; n++) {
    const from = (LV + n) % 10, { path } = leg(from, MUSCLE);
    if (d <= path.total || n === 9) return { ...along(path, d), bright: rich(from) ? 1 : 0 };
    d -= path.total;
  }
}
function drawParty(ctx, s, g) {
  const t = s._party.t;
  ctx.globalAlpha = clamp(2.6 - t, 0, 1);
  for (let i = 0; i < 46; i++) {
    const x = g.w * rnd(i, 1) + Math.sin(t * 3 + i) * 12, y = g.map.y + g.map.h * (1.05 - t * (0.35 + 0.35 * rnd(i, 2))) + 30 * rnd(i, 5), r = (g.small ? 3 : 6) * (0.7 + rnd(i, 3));
    ctx.fillStyle = [OXY, YELLOW, "#ff8f8c", "#2fb35e"][i % 4];
    if (i % 4) { ctx.save(); ctx.translate(x, y); ctx.rotate(t * 4 + i); ctx.fillRect(-r * 0.7, -r * 0.4, r * 1.4, r * 0.8); ctx.restore(); }
    else { disc(ctx, x, y, r); ctx.fill(); ctx.fillStyle = "rgba(255,255,255,.7)"; disc(ctx, x - r * 0.3, y - r * 0.3, r * 0.25); ctx.fill(); }
  }
  ctx.globalAlpha = 1;
}

// ---------- pointer ----------
function canGrab(s, g, p) {
  if (s.place === "ride" && !s._ride) { const r = raftNow(s, g); if (Math.hypot(p.x - r.x, p.y - r.y) < g.r * 1.5 + (g.small ? 6 : 4)) return "raft"; }
  if (s.place === "day" && started(s)) {
    if (s.scene === "narrow" && inBox(p, g.tube, 2)) return "lumen";
    if (p.x > g.track.x - 14 && p.x < g.track.x + g.track.w + 14 && Math.abs(p.y - g.track.y) < (g.small ? 15 : 24)) return "rate";
  }
  if (s.place === "river" && inBox(p, g.stream, 6)) return "probe";
  return "";
}
const pointer = {
  down(p, s, api, view) {
    wake(s);
    const g = geo(view, s), b = buttons(s, g).find(q => hitButton(q, p));
    s._over = p;
    if (b) {
      if (b.kind === "tab") { if (b.place !== s.place) goTo(s, api, b.place); }
      else if (b.set) setGuess(s, api, ...b.set);
      else if (b.act === "order") order(s, api);
      else if (b.act === "minute") runMinute(s, api);
      else if (b.act === "scene") setScene(s, api, SCENES.find(k => !s[DONE_KEY[k]]));
      return true;
    }
    if (s.place === "pump") {
      if (s._min) return false;
      if (inBox(p, g.torso)) {
        if (s.guessHeart === "none") { const q = (p.x - g.torso.x) / g.torso.w; setGuess(s, api, "guessHeart", q < 0.38 ? "right" : q > 0.62 ? "left" : "middle"); }
        else speak(s, "Tim nằm giữa lồng ngực, giữa hai lá phổi; mỏm tim lệch sang trái.", "", 6);
        return true;
      }
      const at = stationAt(g, p)?.i;
      if (at === RA || at === LA) press(s, api, "atria");
      else if (at === RV || at === LV) press(s, api, "vent");
      else return false;
      return true;
    }
    const kind = canGrab(s, g, p);
    if (kind) {
      s._drag = { kind, x: p.x, y: p.y, x0: p.x, y0: p.y, moved: false };
      if (kind === "raft") { const r = raftNow({ ...s, _drag: null }, g); Object.assign(s._drag, { dx: r.x - p.x, dy: r.y - p.y, x: r.x, y: r.y }); }
      else if (kind !== "raft") pointer.move(p, s, api, view);
      return true;
    }
    if (s.place === "ride") {
      const at = stationAt(g, p);
      if (!at) return false;
      steer(s, api, at.i, at.organ ?? null);
      return true;
    }
    return false;
  },
  move(p, s, api, view) {
    const d = s._drag, g = geo(view, s);
    s._over = p;
    if (!d) return;
    if (Math.hypot(p.x - d.x0, p.y - d.y0) > 6) d.moved = true;
    if (d.kind === "raft") {
      Object.assign(d, { x: clamp(p.x + d.dx, 0, g.w), y: clamp(p.y + d.dy, g.map.y, g.map.y + g.map.h) });
      const at = d.moved ? stationAt(g, { x: d.x, y: d.y }) : null;
      s._hot = at && at.i !== here(s) ? at : null;
    } else if (d.kind === "rate") { s.rate = RATE.min + ((p.x - g.track.x) / g.track.w) * (RATE.max - RATE.min); capRate(s); api.sync(); }
    else if (d.kind === "lumen") {
      const cy = g.tube.y + g.tube.h * (g.small ? 0.4 : 0.46), R = g.tube.h * (g.small ? 0.24 : 0.27), v = ((Math.abs(p.y - cy) - (g.small ? 3 : 5)) / R) * 100;
      if (d.moved) { s.lumen = clamp(Math.round(v / LUMEN.step) * LUMEN.step, LUMEN.min, LUMEN.max); api.sync(); }
    } else if (d.kind === "probe") { s.probe = Math.round(clamp((p.x - g.stream.x) / g.stream.w, 0, 1) * 200) / 2; measure(s, api); api.sync(); }
  },
  up(p, s, api, view) {
    const d = s._drag, hot = s._hot;
    s._drag = null; s._hot = null;
    if (!d) return;
    if (d.kind === "raft") {
      if (!d.moved) return speak(s, "Giữ và kéo bè sang chặng tiếp theo, hoặc chạm thẳng vào chặng đó.");
      if (hot) return steer(s, api, hot.i, hot.organ ?? null);
      const at = stationAt(geo(view, s), { x: d.x, y: d.y });
      if (!at) speak(s, "Ở đây không có dòng máu. Thả bè vào một ngăn tim, một mạch máu hoặc một cơ quan nhé.");
      s._back = 1;
    } else if (d.kind === "rate") { api.emit("param", { key: "rate", value: s.rate }, "param"); report(s, api); }
    else if (d.kind === "lumen") { if (d.moved) { api.emit("param", { key: "lumen", value: s.lumen }, "param"); report(s, api); } }
    else api.emit("param", { key: "probe", value: s.probe }, "param");
  },
  hover(p, s, api, view) {
    s._over = p;
    if (s.place === "ride") { const q = canGrab(s, geo(view, s), p) ? null : stationAt(geo(view, s), p); s._hot = q && p.y > geo(view, s).head && p.y < geo(view, s).tray.y && q.i !== here(s) ? q : null; return; }
    s._hot = s.place === "pump" && !s._min && !inBox(p, geo(view, s).torso) ? [RA, RV, LA, LV].map(i => ({ i })).find(o => stationAt(geo(view, s), p)?.i === o.i) ?? null : null;
  },
};

// ---------- time ----------
const RIDE_SPEED = 520; // town units per second
function tick(s, dt, api) {
  wake(s);
  s._clock += dt;
  step(s, dt);
  const v = vitals(s), systole = phaseAt(s.t / v.period).index === 1;
  s._flow = (s._flow ?? 0) + dt * (s._min ? 420 : 62 * (v.output / 5.25) ** 0.7 * (systole ? 1.5 : 0.7)) * (s.place === "pump" && !s._min ? (s.beat === "vent" ? 1.1 : 0.35) : 1);
  const want = s.place === "pump" && !s._min ? 1 : 0;
  s._zoom = clamp((s._zoom ?? 0) + Math.sign(want - s._zoom) * Math.min(dt * 1.7, Math.abs(want - s._zoom)), 0, 1);
  if (s._say && (s._say.t -= dt) <= 0) s._say = null;
  if (s._shake > 0) s._shake -= dt;
  if (s._swap != null) s._swap += dt;
  if (s._pop) s._pop.t += dt;
  if (s._no && (s._no.t += dt) > 1.4) s._no = null;
  if (s._party && (s._party.t += dt) > 2.6) s._party = null;
  if (s._ride) {
    const { path, gate } = leg(s._ride.from, s.organ), k = s._ride.d / path.total, speed = Math.max(RIDE_SPEED * (0.45 + 0.9 * Math.sin(Math.PI * clamp(k, 0.04, 0.96))), path.total * 0.55);
    let to = s._ride.d + speed * dt;
    s._ride.wait = gate >= 0 && s._ride.d <= gate && to > gate && !gateOpen(s._ride.from, s.t / v.period);
    if (s._ride.wait) to = gate;
    s._ride.d = to;
    if (to >= path.total) finishRide(s, api);
  }
  if (s.place === "pump") {
    if (s._min) { if ((s._min.t += dt) >= MINUTE) endMinute(s, api); return; }
    const { ended } = stepPump(s, dt / SLOW);
    if (s._last?.why && s.beat === "rest" && (s._lastT = (s._lastT ?? 0) + dt) > 2.4) { s._last = null; s._lastT = 0; }
    if (ended) {
      s._last = { ended }; s._lastT = 0;
      settle(s, api, "guessSide");
      api.emit("beat", { stroke: tidy(ended.stroke), eachSide: tidy(s.pumped), streak: s.streak }, "result");
      if (s.streak >= STREAK) win(s, api, "pump");
      api.sync();
    }
  }
}

// ---------- panel ----------
const at = place => s => s.place === place;
const ask = (place, key, label, opts, extra = () => true) => ({
  type: "select", key, label, visible: s => s.place === place && extra(s), disabled: s => locked(s)[key] || !!s._min,
  options: [{ value: "none", label: "(chưa đoán)" }, ...opts.map(([value, text]) => ({ value, label: text }))],
  onChange: (s, api) => afterGuess(s, api, key),
});
mount({
  slug: "tuan-hoan-mau",
  version: "1.0.0",
  title: "Tim và hệ tuần hoàn",
  hint: "Cơ thể là một thị trấn, máu là dòng kênh. Kéo bè hồng cầu đi lấy O₂ ở phổi rồi giao cho cơ quan. Sang nhiệm vụ 2 để tự tay bóp tim, nhiệm vụ 3 để giữ nhịp tim cho cả nhà Minh.",
  initialState,
  sanitize,
  step: tick,
  transport: false,
  draw,
  pointer,
  controls: [
    { type: "select", key: "place", label: "Nhiệm vụ", options: PLACES.map((value, i) => ({ value, label: `${i + 1}. ${TAB[i]}${value === "river" ? " (lớp 11)" : ""}` })), onChange: (s, api) => { wake(s); goTo(s, api, s.place, true); } },
    // 1
    ask("ride", "guessPass", "Em đoán: một vòng, bè qua tim mấy lần?", PASS_ASK),
    ask("ride", "guessA", "Em đoán: mạch A (từ tim lên phổi) là gì?", A_ASK),
    {
      type: "select", key: "pick", label: "Lái bè tới chặng tiếp theo", visible: at("ride"),
      options: [{ value: -1, label: "(chọn chặng)" }, { value: VC, label: "Tĩnh mạch chủ" }, { value: PV, label: "Mạch B: từ phổi về tim" }, { value: RA, label: "Tâm nhĩ phải" }, { value: LV, label: "Tâm thất trái" }, { value: LUNG, label: "Mao mạch phổi" }, { value: AO, label: "Động mạch chủ" }, { value: RV, label: "Tâm thất phải" }, { value: BODY, label: "Mao mạch cơ quan đang gọi" }, { value: PA, label: "Mạch A: từ tim lên phổi" }, { value: LA, label: "Tâm nhĩ trái" }],
      onChange(s, api) { const to = s.pick; s.pick = -1; if (to >= 0) steer(s, api, to); },
    },
    { type: "select", key: "organ", label: "Đơn hàng của", visible: at("ride"), options: ORGANS.map((o, value) => ({ value, label: o.name })), onChange: (s, api) => { wake(s); order(s, api, s.organ, true); } },
    { type: "button", label: "Nhận đơn tiếp theo", visible: at("ride"), action: (s, api) => { wake(s); order(s, api, (s.organ + 1) % ORGANS.length); } },
    // 2
    ask("pump", "guessHeart", "Em đoán: tim nằm ở đâu trong ngực?", HEART_ASK),
    ask("pump", "guessSide", "Em đoán: mỗi nhịp, bên nào đẩy nhiều máu hơn?", SIDE_ASK),
    { type: "button", label: "Bóp hai tâm nhĩ", visible: at("pump"), disabled: s => !!s._min, action: (s, api) => press(s, api, "atria") },
    { type: "button", label: "Bóp hai tâm thất", visible: at("pump"), disabled: s => !!s._min, action: (s, api) => press(s, api, "vent") },
    ask("pump", "guessBlood", "Em đoán: mỗi phút bơm 5,25 L, máu ở đâu ra?", BLOOD_ASK, s => pumpDone(s) || !!s._won?.pump),
    { type: "button", label: "Cho tim tự bơm 1 phút", primary: true, visible: s => s.place === "pump" && s.guessBlood !== "none", disabled: s => !!s._min, action: (s, api) => runMinute(s, api) },
    // 3
    { type: "select", key: "scene", label: "Cảnh trong ngày", visible: at("day"), options: [{ value: "run", label: "Minh chạy đuổi xe buýt" }, { value: "give", label: "Bố Minh hiến máu" }, { value: "narrow", label: "Ông nội có động mạch bị hẹp" }], onChange: (s, api) => { wake(s); setScene(s, api, s.scene, true); } },
    ...SCENES.map(k => ask("day", GUESS_KEY[k], { run: "Em đoán: khi chạy, tim đập thế nào?", give: "Em đoán: sau khi hiến máu, tim đập thế nào?", narrow: "Em đoán: tim đập nhanh hơn thì cơ chân đủ máu không?" }[k], k === "narrow" ? NARROW_ASK : PACE_ASK, s => s.scene === k)),
    { type: "slider", key: "rate", label: "Nhịp tim", min: RATE.min, max: RATE.max, step: 1, unit: "nhịp/phút", digits: 0, visible: at("day"), disabled: s => !started(s), onChange: capRate, onCommit: report },
    { type: "slider", key: "lumen", label: "Chỗ hẹp còn mở", min: LUMEN.min, max: LUMEN.max, step: LUMEN.step, unit: "%", digits: 0, visible: s => s.place === "day" && s.scene === "narrow", disabled: s => !started(s), onCommit: report },
    // 4
    ask("river", "guessSlow", "Em đoán: máu chảy chậm nhất ở đâu?", SLOW_ASK),
    { type: "slider", key: "probe", label: "Bè đo đi được", min: 0, max: 100, step: 0.5, unit: "% quãng đường", digits: 0, visible: at("river"), onChange: measure },
    { type: "select", key: "whySlow", label: "Vì sao chậm nhất ở mao mạch?", visible: s => s.place === "river" && s.seen === ALL_SEEN, disabled: s => s.whySlow === "area", options: [{ value: "none", label: "(chưa trả lời)" }, ...WHY_ASK.map(([value, label]) => ({ value, label }))], onChange: (s, api) => afterGuess(s, api, "whySlow") },
    { type: "select", key: "driver", label: "Tài xế", options: Object.entries(DRIVERS).map(([value, d]) => ({ value, label: d.name })) },
  ],
  readouts: [
    { label: "Nhịp tim", value: s => `${fmt(vitals(s).rate, 0)} nhịp/phút` },
    { label: "Thể tích tâm thu (máu đẩy ra mỗi nhịp)", value: s => `${fmt(vitals(s).sv, 1)} mL` },
    { label: "Lưu lượng tim = nhịp tim × thể tích tâm thu", value: s => `${fmt(vitals(s).output, 2)} L/phút` },
    { label: "Một chu kì tim = 60 / nhịp tim", value: s => `${fmt(vitals(s).period, 2)} s` },
    { label: "Huyết áp động mạch (mô hình)", value: s => `${fmt(vitals(s).systolic, 0)}/${fmt(vitals(s).diastolic, 0)} mmHg` },
    { label: "Máu trong cơ thể", value: s => `${fmt(vitals(s).blood / 1000, 2)} L` },
  ],
});
