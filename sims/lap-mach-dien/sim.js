import { mount, fmt, clamp } from "../../kit/v1/kit.js";
import {
  COLS, ROWS, NODES, TASKS, PRESETS, TARGET,
  initialState, sanitize, solve, tap, put, move, extend, route, lay, gapsOn, allEdges, ends, nodeId, edgeBetween, sortParts,
  suggest, arrangement, afterUnscrew, taskMet, taskNo, startTask, explain, chargeSpeed,
} from "./model.js";

const FONT = 'system-ui, -apple-system, "Segoe UI", Roboto, sans-serif';
const TAU = Math.PI * 2;
const INK = "#1f2a44";
const PAPER = "#fbf6e6";
const CABLE = "#3a9bf0";
const TONE = { good: "#9ff0c0", info: "#ffe49a", warn: "#ffc38a", bad: "#ffa39b" };
const PAINT = { red: ["#d4553f", "#a63c30"], teal: ["#2f9a90", "#1f6f6c"], blue: ["#4a78d8", "#31529f"], plum: ["#9b5cc0", "#6f3f91"] };
const TRAY = [
  { t: "battery", label: "Pin" }, { t: "bulb", label: "Bóng đèn" }, { t: "switch", label: "Công tắc" },
  { t: "ammeter", label: "Ampe kế" }, { t: "voltmeter", label: "Vôn kế" }, { t: "wire", label: "Dây nối" },
];
const NAME = { battery: "pin", bulb: "bóng đèn", switch: "công tắc", ammeter: "ampe kế", voltmeter: "vôn kế", wire: "dây nối" };
const GUESS = [["off", "Tắt theo", "Bóng kia cũng tắt"], ["same", "Như cũ", "Vẫn sáng như cũ"], ["brighter", "Sáng hơn", "Bóng kia sáng hơn"]];
const EDGES = allEdges();
const rnd = (a, b = 0) => { const v = Math.sin(a * 12.9898 + b * 78.233) * 43758.5453; return v - Math.floor(v); };
const ease = (now, want, k, dt) => now + (want - now) * (1 - Math.exp(-k * dt));

// The circuit is solved once per change, not once per frame.
let memo = {};
function S(s) {
  const k = JSON.stringify([s.parts, s.emf, s.bulbR]);
  if (memo.k !== k) { const sol = solve(s); memo = { k, sol, text: explain(s, sol) }; }
  return memo.sol;
}
const words = s => (S(s), memo.text);

// ---------- layout ----------
function geo(view) {
  const { w, h } = view;
  const small = w < 560 || h < 470;
  const wide = !small && w >= 740 && h >= 520;
  const trayH = small ? 60 : 98;
  const trayY = h - trayH;
  const colW = wide ? clamp(w * 0.265, 196, 270) : 0;
  const area = w - colW;
  const base = small ? 13 : 30; // plinth under the lowest terminals
  const side = small ? 23 : 40;
  const top = small ? 84 : 170;
  let ch = (trayY - base - (small ? 5 : 16) - top) / 3;
  const cw = Math.min((area - 2 * side) / (COLS - 1), ch * 1.3);
  ch = Math.min(ch, cw * 1.15);
  const x0 = area / 2 - 2 * cw;
  const y0 = trayY - base - (small ? 5 : 16) - 3 * ch;
  const c = Math.min(cw, ch);
  const X = i => x0 + i * cw;
  const Y = j => y0 + j * ch;
  const node = n => ({ x: X(n % COLS), y: Y(Math.floor(n / COLS)) });
  const wall = small ? 10 : 20; // outer wall, outside the outer terminals
  const beam = small ? 9 : 15;
  return { w, h, small, wide, trayH, trayY, colW, area, base, cw, ch, c, x0, y0, X, Y, node, wall, beam, roof: small ? 32 : 76, u: ch / 100, ru: cw / 100 };
}
const mid = (g, e) => { const [a, b] = ends(e).map(nodeId).map(g.node); return { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 }; };
const isH = e => e[0] === "h";
/** Lamps hang from the ceiling above a room; on the lowest line they stand on the plinth instead. */
const hang = e => (isH(e) && +e.split("-")[2] === ROWS - 1 ? -1 : 1);
/** Centre of a bulb's glass. */
function glass(g, e, out = 0) {
  const m = mid(g, e);
  const d = hang(e);
  return isH(e) ? { x: m.x + out * 0.13 * g.c, y: m.y + d * (0.3 + 0.17 * out) * g.c, d } : { x: m.x + out * 0.2 * g.c, y: m.y + (0.06 + 0.12 * out) * g.c, d };
}
const slot = (g, k) => {
  const all = g.wide ? g.w - 214 : g.w;
  const w = all / TRAY.length;
  return { x: k * w, y: g.trayY, w, h: g.trayH, cx: (k + 0.5) * w, cy: g.trayY + g.trayH * (g.small ? 0.4 : 0.43) };
};
/** Rooms: 0 An's study, 1 bedroom, 2 kitchen, 3 living room, 4 the plinth floor. */
function room(g, k) {
  const b = g.beam / 2;
  if (k === 4) return { x: g.X(0) - g.wall / 2, y: g.Y(2) + b, w: 4 * g.cw + g.wall, h: g.ch + g.base * 0.4 - b };
  const i = k % 2, j = k >> 1;
  const x = i ? g.X(2) + b : g.X(0) - g.wall / 2;
  return { x, y: g.Y(j) + b, w: 2 * g.cw - b + g.wall / 2, h: g.ch - 2 * b };
}
function roomsOf(e) {
  const [o, xs, ys] = e.split("-");
  const x = +xs, y = +ys;
  if (y >= 2) return [4];
  if (o === "h") return [y * 2 + (x < 2 ? 0 : 1)];
  return x === 2 ? [y * 2, y * 2 + 1] : [y * 2 + (x < 2 ? 0 : 1)];
}

const askable = s => s.task !== "mixed" && !s._drag && !s._party && s.guess === "none" && !s._seen?.[arrangement(S(s))] && arrangement(S(s)) !== "";

/** Buttons drawn in the scene. Each also exists in the panel. */
function buttons(s, g) {
  const out = [];
  const r = g.small ? 10 : 15;
  const n = TASKS.length - 1;
  const x0 = g.small ? g.w - 92 : g.wide ? g.area + 26 : g.w - 176;
  const gap = g.small ? 25 : g.wide ? (g.colW - 62) / (n - 1) : 42;
  for (let i = 1; i <= n; i++) out.push({ id: `task-${i}`, kind: "lamp", n: i, task: TASKS[i].value, x: x0 + (i - 1) * gap, y: g.small ? 15 : 34, r });
  const y = g.small ? 52 : taskNo(s.task) > 0 && !s._won?.[s.task] ? 92 : g.wide ? 66 : 84, h = g.small ? 22 : 36;
  let left = g.small ? 4 : 0;
  if (g.small) {
    out.push({ id: "look", kind: "pill", icon: s.look === "real" ? "symbol" : "house", text: s.look === "real" ? "Sơ đồ" : "Hình nhà", x: 4, y, w: 82, h });
    left = 90;
  } else if (g.wide) out.push({ id: "look", kind: "expand", x: g.w - 48, y: 84, w: 34, h: 30 });
  else out.push({ id: "look", kind: "pill", icon: s.look === "real" ? "symbol" : "house", text: s.look === "real" ? "Xem sơ đồ" : "Hình nhà", x: 16, y: 128, w: 128, h: 32 });
  if (!g.wide && s.task === "mixed" && !s._won.mixed) out.push({ id: "sheet", kind: "pill", text: s._sheet ? "Đóng đề" : "Xem đề", x: g.small ? 90 : 152, y: g.small ? y : 128, w: g.small ? 72 : 110, h: g.small ? h : 32 });
  if (askable(s)) {
    const w = g.small ? (g.w - left - 4) / 3 - 3 : Math.min(178, (g.area - 40) / 3 - 8);
    const from = g.small ? left : (g.area - 3 * w - 16) / 2;
    GUESS.forEach(([v, a, b], i) => out.push({ id: `guess-${v}`, kind: "pill", guess: v, text: g.small ? a : b, x: from + i * (w + (g.small ? 3 : 8)), y, w, h }));
  }
  return out;
}
const inButton = (b, p, pad = 0) => (b.kind === "lamp"
  ? Math.hypot(p.x - b.x, p.y - b.y) <= b.r + (pad ? 5 : 2)
  : p.x >= b.x - pad && p.x <= b.x + b.w + pad && p.y >= b.y - pad && p.y <= b.y + b.h + pad);

/** What is under the finger: a component's body first, then a terminal (large), then the middle of a wire. */
function pick(s, g, p) {
  if (p.y >= g.trayY) {
    const k = TRAY.findIndex((_, i) => { const q = slot(g, i); return p.x >= q.x && p.x < q.x + q.w; });
    return k < 0 ? null : { kind: "tray", t: TRAY[k].t };
  }
  let best = null, d0 = Infinity;
  for (const it of s.parts) {
    if (it.t === "wire") continue;
    const m = mid(g, it.e);
    const q = it.t === "bulb" ? glass(g, it.e, it.out ? 1 : 0) : m;
    const d = Math.min(Math.hypot(p.x - m.x, p.y - m.y) / 0.25, Math.hypot(p.x - q.x, p.y - q.y) / 0.3) / g.c;
    if (d < 1 && d < d0) [best, d0] = [{ kind: "part", e: it.e }, d];
  }
  if (best) return best;
  let n = -1, dn = Infinity;
  for (let k = 0; k < NODES; k++) { const q = g.node(k), d = Math.hypot((p.x - q.x) / g.cw, (p.y - q.y) / g.ch); if (d < dn) [n, dn] = [k, d]; }
  let edge = null, de = Infinity;
  for (const e of EDGES) { const m = mid(g, e), d = Math.hypot(p.x - m.x, p.y - m.y) / g.c; if (d < de) [edge, de] = [e, d]; }
  if (s._armed && de < 0.34) return { kind: "edge", e: edge };
  if (dn < 0.34) return { kind: "peg", n };
  const L = g.X(0) - g.wall, R = g.X(4) + g.wall, top = g.y0 - g.beam / 2;
  if (p.y < top && p.y > top - g.roof && Math.abs(p.x - (L + R) / 2) < ((R - L) / 2) * (1 - (top - p.y) / g.roof)) return { kind: "roof" };
  if (de < 0.24 && s.parts.some(q => q.e === edge)) return { kind: "wire", e: edge };
  if (dn < 0.46) return { kind: "peg", n };
  return null;
}
/** The free place (or part) a dragged component would snap to. */
function dropEdge(g, p) {
  let best = null, d0 = 0.62;
  for (const e of EDGES) { const m = mid(g, e), d = Math.hypot((p.x - m.x) / g.cw, (p.y - m.y) / g.ch); if (d < d0) [best, d0] = [e, d]; }
  return best;
}
const nearPeg = (g, p, reach) => {
  let n = null, d0 = reach;
  for (let k = 0; k < NODES; k++) { const q = g.node(k), d = Math.hypot((p.x - q.x) / g.cw, (p.y - q.y) / g.ch); if (d < d0) [n, d0] = [k, d]; }
  return n;
};

// ---------- what the learner does ----------
// A state that arrives from the host (or the first one) is taken as given: nothing it already shows is an achievement.
function wake(s) {
  if (s._t != null) return;
  s._t = 0;
  s._undo = [];
  s._won = {};
  s._seen = {};
  s._phase = {};
  s._fx = {};
  s._lv = {};
  s._task = s.task;
  const sol = S(s);
  s._sig = signature(sol);
  if (taskMet(s, sol)) s._won[s.task] = true;
  const after = afterUnscrew(s, sol);
  if (after) s._seen[after.kind] = true;
  for (const b of sol.bulbs) s._lv[b.e] = b.level;
  s._mix = s.look === "symbols" ? 1 : 0;
}
const signature = sol => (sol.closed && !sol.short ? `${sol.total.toFixed(3)}|${sol.lit}|${sol.bulbs.length}` : undefined);
const remember = s => { s._undo.push({ parts: JSON.stringify(s.parts), task: s._task }); if (s._undo.length > 40) s._undo.shift(); };
const pop = (s, e) => { s._fx[e] = { t: 0 }; };

/** Run one learner action on the parts, then report it and judge what came out. */
function act(s, api, fn, extra = {}) {
  wake(s);
  const before = JSON.stringify(s.parts);
  const litBefore = S(s).lit;
  const did = fn();
  if (!did) return null;
  s._undo.push({ parts: before, task: s._task });
  if (s._undo.length > 40) s._undo.shift();
  s._note = null;
  s._armed = null;
  s._sel = null;
  s._party = null;
  if (did.did !== "unscrew" && did.did !== "screw") s.guess = "none";
  api.emit("place", { did: did.did, type: did.type, parts: s.parts.length, ...extra }, "action");
  if (did.did === "unscrew") reveal(s, api, litBefore);
  judge(s, api);
  api.sync();
  return did;
}

/** A bulb has just been taken out: say what the others did and check the guess. */
function reveal(s, api, litBefore) {
  const sol = S(s);
  api.emit("bulb-unscrewed", { litBefore, litAfter: sol.lit }, "result");
  const r = afterUnscrew(s, sol);
  if (!r) return;
  const guess = s.guess;
  s.guess = "none";
  const right = guess === r.outcome;
  if (right && !s._seen[r.kind]) api.emit("prediction-correct", { arrangement: r.kind === "series" ? 1 : 2 }, "goal");
  s._seen[r.kind] = true;
  const start = guess === "none" ? "" : right ? "Em đoán đúng! " : "Khác với em đoán! ";
  s._note = r.kind === "series"
    ? { tone: right ? "good" : "info", head: `${start}Cả hai đèn cùng tắt.`, why: "Mắc nối tiếp chỉ có một đường đi. Tháo một bóng là đường đó đứt, dòng điện dừng ở mọi chỗ.", more: s._won.independent ? "" : "Muốn bóng kia vẫn sáng, hãy thử nhiệm vụ 2." }
    : { tone: "good", head: `${start}${r.other} vẫn sáng như cũ.`, why: "Mắc song song thì mỗi đèn có đường đi riêng về pin. Đèn trong nhà em cũng được mắc như vậy." };
}

/** Report a new outcome of the closed circuit once, and the mission once. */
function judge(s, api) {
  const sol = S(s);
  const sig = signature(sol);
  if (sig && sig !== s._sig) api.emit("circuit-closed", { current: Math.round(sol.total * 1e3) / 1e3, litBulbs: sol.lit, bulbs: sol.bulbs.length, errors: sol.errors.length }, "result");
  s._sig = sig;
  if (s.task === "free" || s._won[s.task] || !taskMet(s, sol)) return;
  s._won[s.task] = true;
  s._party = { t: 0 };
  const k = taskNo(s.task);
  const b = sol.bulbs.find(q => q.lit);
  const why = {
    series1: "Mạch kín gồm pin, công tắc, đèn và dây nối. Mở công tắc là mạch hở, đèn tắt.",
    independent: s._note?.why ?? "",
    measure: `Ampe kế nối tiếp chỉ I = ${fmt(b.i)} A, vôn kế song song chỉ U = ${fmt(b.u)} V. Suy ra R = U : I = ${fmt(b.u / b.i)} Ω.`,
    mixed: "Một đèn nằm trên đường chung nên có cả dòng điện đi qua và sáng nhất; hai đèn kia chia nhau dòng điện đó.",
  }[s.task];
  s._note = { tone: "good", head: Object.keys(s._won).length === TASKS.length - 1 ? "Xong cả bốn nhiệm vụ!" : `Xong nhiệm vụ ${k}!`, why };
  api.emit("task-done", { task: k }, "goal");
}

function pickTask(s, id) {
  wake(s);
  remember(s);
  startTask(s, id);
  s._task = s.task;
  s._sig = signature(S(s));
  s._note = s._party = s._sel = s._armed = null;
  s._sheet = s.task === "mixed"; // a small stage opens with the diagram to build
}
function preset(s, api, name) {
  wake(s);
  remember(s);
  s.task = s._task = "free"; // a ready-made circuit is no way to finish a mission
  s.guess = "none";
  s.parts = sortParts((PRESETS[name] ?? []).map(p => ({ ...p })));
  s._note = s._party = s._sel = s._armed = null;
  s._sig = signature(S(s));
  api.emit("preset", { parts: s.parts.length }, "action");
}
function undo(s, api) {
  wake(s);
  const back = s._undo.pop();
  if (!back) return;
  s.parts = JSON.parse(back.parts);
  s.task = s._task = back.task;
  s.guess = "none";
  s._note = s._party = s._sel = s._armed = null;
  s._sig = signature(S(s));
  api.emit("undo", { parts: s.parts.length }, "action");
}
const tell = (s, head, why = "", tone = "info") => { s._note = { tone, head, why, t: 7 }; };

function connect(s, api, path) {
  const edges = gapsOn(s.parts, path);
  if (!edges.length) {
    const across = s.parts.find(q => q.e === edgeBetween(path[0], path.at(-1)) && q.t !== "wire");
    if (across) tell(s, `Giữa hai chốt này đã có ${NAME[across.t]}.`, "Muốn nối dây vòng qua thì kéo qua các chốt khác.");
    else tell(s, "Hai chốt này đã nối với nhau rồi.", "Chạm vào giữa đoạn dây nếu muốn gỡ nó ra.");
    return;
  }
  act(s, api, () => { lay(s, path); return { did: "place", type: "wire" }; }, { wires: edges.length });
  s._drew = true;
  edges.forEach(e => pop(s, e));
}
function tapPart(s, api, e) {
  const p = s.parts.find(q => q.e === e);
  if (!p) return;
  if (p.t === "ammeter") return tell(s, "Ampe kế đo cường độ dòng điện, đơn vị ampe (A).", "Mắc nối tiếp để dòng điện đi qua nó. Ở ampe kế thật, chốt + (đỏ) nối về phía cực + của pin.");
  if (p.t === "voltmeter") return tell(s, "Vôn kế đo hiệu điện thế, đơn vị vôn (V).", "Mắc song song: hai chốt nối vào hai đầu vật cần đo. Ở vôn kế thật, chốt + (đỏ) nối về phía cực + của pin.");
  act(s, api, () => tap(s, e, null));
}
function place(s, api, e, t, flip = false) {
  const did = act(s, api, () => (t === "switch" ? put(s, e, { t, on: false }) : t === "battery" ? put(s, e, { t, flip }) : put(s, e, { t })));
  if (did) pop(s, e);
}
const erase = (s, api, e) => act(s, api, () => tap(s, e, "erase"));

/** The panel's "Lắp vào" button: the same actions, chosen from lists. */
function build(s, api) {
  wake(s);
  const [a, b] = [s.from - 1, s.to - 1];
  if (a === b) return tell(s, "Hãy chọn hai chốt khác nhau.", "", "warn");
  if (s.tool === "wire") { const path = route(s.parts, a, b); return path && connect(s, api, path); }
  const e = edgeBetween(a, b);
  if (!e) return tell(s, `Chốt ${s.from} và chốt ${s.to} không nằm cạnh nhau.`, "Mỗi linh kiện nằm giữa hai chốt cạnh nhau. Dây nối thì nối được hai chốt bất kì.", "warn");
  if (s.tool === "erase") return erase(s, api, e) || tell(s, "Giữa hai chốt này chưa có gì để gỡ.");
  place(s, api, e, s.tool, s.tool === "battery" && a > b); // the first terminal chosen gets the + pole
}
function setLook(s, api) {
  s.look = s.look === "real" ? "symbols" : "real";
  api.sync();
  api.emit("param", { key: "look", value: s.look }, "param");
}

// ---------- drawing helpers ----------
const rr = (ctx, x, y, w, h, r) => { ctx.beginPath(); ctx.roundRect(x, y, w, h, Math.min(r, w / 2, h / 2)); };
const box = (ctx, color, x, y, w, h, r = 0) => { ctx.fillStyle = color; rr(ctx, x, y, w, h, r); ctx.fill(); };
const disc = (ctx, color, x, y, r, r2 = r) => { ctx.fillStyle = color; ctx.beginPath(); ctx.ellipse(x, y, r, r2, 0, 0, TAU); ctx.fill(); };
const poly = (ctx, color, ...pts) => { ctx.fillStyle = color; ctx.beginPath(); for (let i = 0; i < pts.length; i += 2) ctx.lineTo(pts[i], pts[i + 1]); ctx.closePath(); ctx.fill(); };
const line = (ctx, color, width, ...pts) => {
  ctx.strokeStyle = color; ctx.lineWidth = width; ctx.lineCap = ctx.lineJoin = "round";
  ctx.beginPath(); ctx.moveTo(pts[0], pts[1]);
  for (let i = 2; i < pts.length; i += 2) ctx.lineTo(pts[i], pts[i + 1]);
  ctx.stroke();
};
const curve = (ctx, color, width, x1, y1, cx, cy, x2, y2) => { ctx.strokeStyle = color; ctx.lineWidth = width; ctx.lineCap = "round"; ctx.beginPath(); ctx.moveTo(x1, y1); ctx.quadraticCurveTo(cx, cy, x2, y2); ctx.stroke(); };
const fade = (ctx, x0, y0, x1, y1, ...stops) => { const f = ctx.createLinearGradient(x0, y0, x1, y1); stops.forEach((c, i) => f.addColorStop(i / (stops.length - 1), c)); return f; };
function txt(ctx, text, x, y, { size = 14, color = INK, weight = 500, align = "left" } = {}) {
  ctx.fillStyle = color; ctx.font = `${weight} ${size}px ${FONT}`; ctx.textAlign = align; ctx.textBaseline = "middle"; ctx.fillText(text, x, y);
}
function wrap(ctx, text, width, size, weight, first = width, second = width) {
  ctx.font = `${weight} ${size}px ${FONT}`;
  const lines = [""];
  for (const word of text.split(" ")) {
    const next = lines.at(-1) ? `${lines.at(-1)} ${word}` : word;
    if (ctx.measureText(next).width > [first, second, width][Math.min(lines.length, 3) - 1] && lines.at(-1)) lines.push(word);
    else lines[lines.length - 1] = next;
  }
  return lines;
}
/** Text that keeps to a box: the size shrinks until the lines fit. */
function block(ctx, text, x, y, w, { size, min = size * 0.8, maxLines = 2, lineH = size * 1.28, weight = 500, color = INK, align = "left" }) {
  let k = size, lines = wrap(ctx, text, w, k, weight);
  while (lines.length > maxLines && k > min) { k -= 0.5; lines = wrap(ctx, text, w, k, weight); }
  lines.forEach((l, i) => txt(ctx, l, x, y + i * lineH, { size: k, weight, color, align }));
  return lines.length;
}

// ---------- the still picture: dusk, house, rooms, tray ----------
let backdrop = {};
function still(ctx, g, s) {
  const dpr = ctx.getTransform().a || 1;
  const k = `${g.w}x${g.h}x${dpr}x${s.paint}`;
  if (backdrop.k !== k) {
    const cv = document.createElement("canvas");
    cv.width = Math.round(g.w * dpr); cv.height = Math.round(g.h * dpr);
    const c = cv.getContext("2d");
    c.scale(dpr, dpr);
    paintSky(c, g);
    paintHouse(c, g, PAINT[s.paint] ?? PAINT.red);
    paintTray(c, g);
    backdrop = { k, cv };
  }
  ctx.drawImage(backdrop.cv, 0, 0, g.w, g.h);
}

function paintSky(c, g) {
  const { w, trayY: H } = g;
  c.fillStyle = fade(c, 0, 0, 0, H, "#1b1f52", "#3b2f74", "#7d4a86", "#d9776f", "#f5ae72");
  c.fillRect(0, 0, w, H);
  for (let i = 0; i < 46; i++) disc(c, `rgba(255,255,255,${0.25 + rnd(i, 3) * 0.6})`, rnd(i, 1) * w, rnd(i, 2) * H * 0.42, (g.small ? 0.5 : 0.7) + rnd(i, 4) * 0.8);
  const mx = g.small ? g.w - 22 : g.area - 34, my = g.small ? 60 : 96, mr = g.small ? 8 : 17;
  const halo = c.createRadialGradient(mx, my, mr * 0.5, mx, my, mr * 3); halo.addColorStop(0, "rgba(255,240,200,.35)"); halo.addColorStop(1, "rgba(255,240,200,0)"); disc(c, halo, mx, my, mr * 3);
  c.beginPath(); c.arc(mx, my, mr, 0.7, 4.2); c.quadraticCurveTo(mx + mr * 0.15, my + mr * 0.1, mx + mr * Math.cos(0.7), my + mr * Math.sin(0.7)); c.fillStyle = "#fff1c9"; c.fill();
  // far hills and neighbours
  const base = H - (g.small ? 12 : 26);
  c.fillStyle = "#5a3f74";
  c.beginPath(); c.moveTo(0, base);
  for (let x = 0; x <= w + 12; x += 12) c.lineTo(x, base - (g.small ? 66 : 150) - Math.sin(x * 0.011) * 26 - Math.sin(x * 0.023 + 1) * 14);
  c.lineTo(w, base); c.fill();
  const unit = g.small ? 20 : 44;
  for (let i = 0, x = -unit * 0.4; x < w; i++) {
    const bw = unit * (1 + rnd(i, 9) * 0.8), bh = unit * (1.4 + rnd(i, 8) * 1.9);
    box(c, i % 2 ? "#40305f" : "#4a3669", x, base - bh, bw, bh + 4);
    poly(c, "#36284f", x - 3, base - bh, x + bw / 2, base - bh - unit * 0.45, x + bw + 3, base - bh);
    for (let q = 0; q < 4; q++) if (rnd(i, q + 20) > 0.5) box(c, "rgba(255,205,110,.8)", x + bw * (0.2 + 0.4 * (q % 2)), base - bh + bh * (0.18 + 0.32 * (q >> 1)), bw * 0.2, bh * 0.13, 1);
    x += bw + unit * 0.18;
  }
  c.fillStyle = fade(c, 0, base - 8, 0, H, "#35563f", "#213a30");
  c.beginPath(); c.moveTo(0, base); c.quadraticCurveTo(w * 0.3, base - (g.small ? 7 : 16), w * 0.55, base - 2); c.quadraticCurveTo(w * 0.8, base + 6, w, base - 6); c.lineTo(w, H); c.lineTo(0, H); c.fill();
}

function paintHouse(c, g, [paint, shade]) {
  const L = g.X(0) - g.wall, R = g.X(4) + g.wall, top = g.y0 - g.beam / 2, foot = g.Y(3) + g.base;
  // shadow on the lawn
  disc(c, "rgba(12,16,40,.4)", (L + R) / 2, foot, (R - L) * 0.55, g.small ? 5 : 11);
  // roof with rows of tiles
  const eave = g.small ? 8 : 24, cx = (L + R) / 2, peak = top - g.roof;
  const chimney = { x: L + (R - L) * 0.74, w: g.small ? 12 : 30 };
  box(c, "#8c5a4c", chimney.x, peak + g.roof * 0.02, chimney.w, g.roof * 0.7);
  box(c, "#a56c5b", chimney.x - 3, peak + g.roof * 0.02, chimney.w + 6, g.small ? 4 : 9, 2);
  c.save();
  c.beginPath(); c.moveTo(L - eave, top + 1); c.lineTo(cx - g.cw * 0.25, peak); c.lineTo(cx + g.cw * 0.25, peak); c.lineTo(R + eave, top + 1); c.closePath();
  c.fillStyle = paint; c.fill(); c.clip();
  const rows = g.small ? 4 : 6, rh = g.roof / rows, tw = g.small ? 10 : 24;
  for (let r = 0; r < rows; r++) for (let x = L - eave - (r % 2) * tw / 2; x < R + eave; x += tw) {
    c.fillStyle = (r + Math.round(x)) % 3 ? paint : shade; c.globalAlpha = 0.55;
    c.beginPath(); c.arc(x + tw / 2, peak + r * rh + rh * 0.45, tw / 2, 0, Math.PI); c.fill();
    c.globalAlpha = 0.5; line(c, shade, 1, x, peak + r * rh + rh * 0.45, x, peak + r * rh); c.globalAlpha = 1;
  }
  c.fillStyle = fade(c, 0, peak, 0, top, "rgba(255,220,190,.25)", "rgba(20,10,50,.35)"); c.fillRect(L - eave, peak, R - L + 2 * eave, g.roof);
  c.restore();
  box(c, shade, L - eave, top - (g.small ? 2 : 4), R - L + 2 * eave, g.small ? 4 : 8, 3);
  // walls, beams, plinth
  box(c, fade(c, L, 0, R, 0, "#e7c194", "#f6dcb4", "#dcb081"), L, top, R - L, foot - top, 4);
  const paper = ["#bfe0f5", "#f3cfe0", "#cdead2", "#f8e2ae"];
  for (let k = 0; k < 4; k++) {
    const q = room(g, k);
    box(c, paper[k], q.x, q.y, q.w, q.h, 2);
    c.save(); rr(c, q.x, q.y, q.w, q.h, 2); c.clip();
    c.globalAlpha = 0.35;
    const st = g.cw / 5;
    for (let i = 0; i * st < q.w; i++) {
      if (k % 3 === 0) box(c, "#ffffff", q.x + i * st, q.y, st / 2.4, q.h);
      else for (let j = 0; j < 7; j++) disc(c, "#ffffff", q.x + (i + (j % 2) / 2) * st, q.y + j * st * 0.6, st * 0.09);
    }
    c.globalAlpha = 1;
    box(c, "rgba(120,80,50,.28)", q.x, q.y + q.h - 6 * g.u, q.w, 6 * g.u); // skirting
    furniture(c, g, k, q);
    c.restore();
  }
  // the lowest floor is plain board: battery, switch and meters read well on it
  const q = room(g, 4);
  box(c, fade(c, 0, q.y, 0, q.y + q.h, "#c69565", "#a97546"), q.x, q.y, q.w, q.h, 3);
  for (let i = 1; i < 5; i++) line(c, "rgba(90,52,24,.35)", 1, q.x, q.y + (q.h * i) / 5, q.x + q.w, q.y + (q.h * i) / 5);
  for (let i = 0; i < 14; i++) { const y = q.y + (Math.floor(rnd(i, 5) * 5) + 0.5) * (q.h / 5), x = q.x + rnd(i, 6) * q.w * 0.9; line(c, "rgba(90,52,24,.22)", 1, x, y, x + 24 + rnd(i, 7) * 30, y + 1); }
  box(c, "rgba(70,40,20,.35)", L, foot - g.base * 0.45, R - L, g.base * 0.45, 3);
}

/** Things in the rooms, drawn from the floor up; unit g.u = one hundredth of the room's height. */
function furniture(c, g, k, q) {
  const u = g.u, floor = q.y + q.h, x = v => q.x + v * g.ru, B = (col, a, b, w, h, r = 2) => box(c, col, x(a), floor - b * u, w * g.ru, h * u, r * u);
  if (k === 0) { // study: shelf and globe
    B("#a8734a", 122, 46, 62, 46); B("#7c5232", 126, 42, 54, 17, 1); B("#7c5232", 126, 21, 54, 17, 1);
    ["#e45d50", "#4a8fe0", "#f0b63c", "#4fa871", "#9b6bd0", "#e98a4c"].forEach((col, i) => B(col, 128 + i * 6, 41 - (i % 3) * 2, 5, 16 - (i % 3) * 2, 0.5));
    ["#4fa871", "#f0b63c", "#e45d50", "#4a8fe0"].forEach((col, i) => B(col, 152 + i * 6, 20 - (i % 2) * 2, 5, 15 - (i % 2) * 2, 0.5));
    disc(c, "#5aa9e6", x(166), floor - 58 * u, 9 * u); disc(c, "#7cc98a", x(164), floor - 60 * u, 4 * u, 3 * u); line(c, "#7c5232", 2 * u, x(166), floor - 48 * u, x(166), floor - 46 * u);
  } else if (k === 1) { // bedroom
    B("#9a6a48", 108, 34, 84, 34, 3); B("#ffffff", 114, 30, 26, 12, 5); B("#e98fb0", 112, 21, 78, 19, 4); B("#d67699", 112, 9, 78, 7, 3);
    B("#9a6a48", 26, 40, 40, 40); B("#b98560", 30, 36, 32, 15, 1); B("#b98560", 30, 18, 32, 15, 1);
    disc(c, "#5d3b22", x(46), floor - 28 * u, 1.8 * u); disc(c, "#5d3b22", x(46), floor - 10 * u, 1.8 * u);
    B("#e7f3f0", 40, 52, 12, 12, 3); for (const [a, b] of [[40, 62], [46, 67], [52, 62]]) disc(c, "#6cbd7d", x(a), floor - b * u, 5 * u);
  } else if (k === 2) { // kitchen
    B("#f4f6f8", 156, 70, 32, 70, 4); B("#c9d2dc", 156, 46, 32, 1.6, 0); B("#8b97a6", 160, 62, 3, 11, 1); B("#8b97a6", 160, 40, 3, 13, 1);
    B("#7d8fa8", 18, 32, 72, 32); B("#5f7088", 16, 34, 76, 5, 1); B("#2c3547", 26, 26, 24, 20); B("#f2a24a", 29, 14, 18, 5, 2); B("#93a4bb", 58, 26, 28, 20);
    B("#d9483b", 26, 46, 24, 12, 3); B("#b43a30", 24, 48, 28, 3, 1); B("#3d2a22", 36, 51, 4, 3, 1);
    B("#f0c04a", 64, 41, 14, 7, 3); disc(c, "#e6604d", x(69), floor - 42 * u, 3.4 * u); disc(c, "#6cbd7d", x(75), floor - 42 * u, 3 * u);
  } else { // living room
    disc(c, "#d98a6a", x(120), floor - 2 * u, 70 * g.ru, 4 * u);
    B("#8a5b3b", 24, 28, 56, 28); B("#5d3b22", 28, 24, 48, 20, 1); B("#2b3350", 32, 54, 40, 26, 2); B("#455181", 35, 51, 34, 19, 1); B("#8a5b3b", 48, 30, 8, 3, 0);
    B("#c95f7d", 156, 50, 40, 46, 12); B("#a94866", 150, 28, 11, 26, 5); B("#a94866", 191, 28, 11, 26, 5);
  }
}

function paintTray(c, g) {
  const y = g.trayY;
  box(c, fade(c, 0, y, 0, g.h, "#8a5a35", "#6b4224"), 0, y, g.w, g.trayH);
  box(c, "#b67c4c", 0, y, g.w, g.small ? 3 : 6);
  TRAY.forEach((it, k) => {
    const q = slot(g, k), p = g.small ? 2 : 6;
    box(c, "rgba(40,20,8,.34)", q.x + p, y + (g.small ? 6 : 13), q.w - 2 * p, g.trayH - (g.small ? 9 : 20), g.small ? 7 : 12);
    box(c, "rgba(255,225,180,.12)", q.x + p, y + (g.small ? 7 : 15), q.w - 2 * p, g.trayH - (g.small ? 10 : 22), g.small ? 7 : 12);
    txt(c, it.label, q.cx, g.h - (g.small ? 11 : 20), { size: g.small ? 10 : 14, weight: 600, color: "#fff3df", align: "center" });
  });
  if (g.wide) {
    const x = g.w - 208, w = 200;
    box(c, "#ffd34d", x, y + 13, w, g.trayH - 21, 10);
    box(c, "#3a2a10", x + 3, y + 16, w - 6, g.trayH - 27, 8);
    poly(c, "#ffd34d", x + 24, y + 28, x + 40, y + 56, x + 8, y + 56);
    txt(c, "!", x + 24, y + 47, { size: 17, weight: 800, color: "#3a2a10", align: "center" });
    block(c, "Chỉ thí nghiệm với pin. Không bao giờ thử với ổ cắm điện trong nhà!", x + 48, y + 31, w - 58, { size: 13, maxLines: 4, lineH: 16.5, weight: 600, color: "#ffe9a8" });
  }
}

// ---------- who lives there ----------
function people(ctx, g, s, light) {
  const u = g.u, at = (k, v) => { const q = room(g, k); return [q.x + v * g.ru, q.y + q.h]; };
  const blink = Math.sin(s._t * 1.7) > 0.985;
  // An at the desk: reads when there is light, props up a sleepy head when there is none
  {
    const [x, y] = at(0, 27), lit = light[0] > 0.12, sway = Math.sin(s._t * 1.4) * 0.6 * u;
    box(ctx, "#ef6f53", x - 13 * u, y - 36 * u, 26 * u, 24 * u, 8 * u);
    const hx = x + sway + (lit ? 0 : 4 * u), hy = y - (lit ? 46 : 42) * u;
    disc(ctx, "#2b2130", hx, hy - 2 * u, 12.5 * u); disc(ctx, "#ffd9b8", hx, hy + 1.5 * u, 10.5 * u);
    ctx.fillStyle = "#2b2130"; ctx.beginPath(); ctx.arc(hx, hy - 1.5 * u, 11 * u, Math.PI * 1.02, Math.PI * 1.98); ctx.quadraticCurveTo(hx, hy - 8 * u, hx - 11 * u, hy - 1.8 * u); ctx.fill();
    for (const d of [-4, 4]) if (lit && !blink) disc(ctx, "#2b2130", hx + d * u, hy + 2 * u, 1.5 * u); else line(ctx, "#2b2130", 1.1 * u, hx + (d - 1.6) * u, hy + 2.4 * u, hx + (d + 1.6) * u, hy + 2.4 * u);
    if (lit) curve(ctx, "#a24a3a", 1.2 * u, hx - 3 * u, hy + 6 * u, hx, hy + 9 * u, hx + 3 * u, hy + 6 * u); else disc(ctx, "#a24a3a", hx, hy + 7 * u, 1.5 * u);
    box(ctx, "#b98048", x - 19 * g.ru, y - 24 * u, 66 * g.ru, 5 * u, u); box(ctx, "#96623a", x - 16 * g.ru, y - 19 * u, 5 * g.ru, 19 * u); box(ctx, "#96623a", x + 39 * g.ru, y - 19 * u, 5 * g.ru, 19 * u);
    box(ctx, "#4a8fe0", x + 22 * u, y - 28 * u, 18 * u, 4 * u, u); box(ctx, "#f0b63c", x + 24 * u, y - 32 * u, 15 * u, 4 * u, u);
    poly(ctx, "#ffffff", x, y - 25 * u, x - 13 * u, y - 29 * u, x - 13 * u, y - 25 * u); poly(ctx, "#f1ead9", x, y - 25 * u, x + 13 * u, y - 29 * u, x + 13 * u, y - 25 * u);
    disc(ctx, "#ffd9b8", x - 12 * u, y - 26 * u, 3 * u); disc(ctx, "#ffd9b8", x + 12 * u, y - 26 * u, 3 * u);
  }
  // the cat on the bed: curled up asleep when lit, wide awake in the dark
  {
    const [x, y0] = at(1, 164), y = y0 - 25 * u, b = Math.sin(s._t * 2) * 0.5 * u;
    disc(ctx, "#f0a040", x, y - 5 * u, 16 * u, 8 * u + b); curve(ctx, "#f0a040", 4 * u, x + 14 * u, y - 3 * u, x + 20 * u, y + 5 * u, x + 4 * u, y + u);
    for (const d of [-4, 2, 8]) curve(ctx, "#cf7d22", 1.6 * u, x + d * u, y - 12 * u, x + (d + 1.5) * u, y - 9 * u, x + d * u, y - 6 * u);
    const hx = x - 12 * u, hy = y - 8 * u;
    poly(ctx, "#f0a040", hx - 7 * u, hy - 3 * u, hx - 6 * u, hy - 12 * u, hx - u, hy - 6 * u); poly(ctx, "#f0a040", hx + 7 * u, hy - 3 * u, hx + 6 * u, hy - 12 * u, hx + u, hy - 6 * u);
    disc(ctx, "#f0a040", hx, hy, 7.5 * u, 6.5 * u);
    for (const d of [-3, 3]) curve(ctx, "#5b3a1a", u, hx + (d - 1.5) * u, hy, hx + d * u, hy + 1.6 * u, hx + (d + 1.5) * u, hy);
    disc(ctx, "#d96a6a", hx, hy + 2.6 * u, 1.1 * u);
  }
  // grandmother knitting in her armchair
  {
    const [x, y] = at(3, 176), lit = light[3] > 0.12;
    box(ctx, "#7a58b8", x - 13 * u, y - 36 * u, 26 * u, 28 * u, 8 * u); box(ctx, "#c95f7d", x - 20 * u, y - 14 * u, 40 * u, 9 * u, 3 * u);
    box(ctx, "#5b4090", x - 12 * u, y - 12 * u, 24 * u, 12 * u, 4 * u);
    const hy = y - 45 * u;
    disc(ctx, "#d9dbe6", x, hy - 11 * u, 5 * u); disc(ctx, "#d9dbe6", x, hy - 2 * u, 11 * u); disc(ctx, "#ffd9b8", x, hy + 1.5 * u, 9 * u);
    for (const d of [-4, 4]) {
      if (lit) { ctx.strokeStyle = "#5d5a75"; ctx.lineWidth = 0.9 * u; ctx.beginPath(); ctx.arc(x + d * u, hy + 1.5 * u, 3 * u, 0, TAU); ctx.stroke(); disc(ctx, "#2b2130", x + d * u, hy + 2 * u, 1.1 * u); }
      else line(ctx, "#5d5a75", u, x + (d - 2) * u, hy + 2 * u, x + (d + 2) * u, hy + 2 * u);
    }
    curve(ctx, "#a24a3a", u, x - 2.5 * u, hy + 6 * u, x, hy + (lit ? 8 : 6) * u, x + 2.5 * u, hy + 6 * u);
    const k = lit ? Math.sin(s._t * 7) * 1.5 * u : 0;
    line(ctx, "#ece6d8", 1.4 * u, x - 9 * u, y - 24 * u + k, x + 4 * u, y - 17 * u); line(ctx, "#ece6d8", 1.4 * u, x + 9 * u, y - 24 * u - k, x - 4 * u, y - 17 * u);
    box(ctx, "#f2b63e", x - 7 * u, y - 19 * u, 14 * u, 9 * u, 2 * u); disc(ctx, "#ffd9b8", x - 8 * u, y - 21 * u, 2.6 * u); disc(ctx, "#ffd9b8", x + 8 * u, y - 21 * u, 2.6 * u);
  }
}

// ---------- night and lamplight ----------
let night = null;
function lamplight(ctx, g, s, sol) {
  night ??= document.createElement("canvas");
  const q = 0.5, W = Math.ceil(g.w * q), H = Math.ceil(g.h * q);
  if (night.width !== W || night.height !== H) { night.width = W; night.height = H; }
  const n = night.getContext("2d");
  n.setTransform(1, 0, 0, 1, 0, 0); n.globalCompositeOperation = "source-over"; n.clearRect(0, 0, W, H); n.setTransform(q, 0, 0, q, 0, 0);
  const L = g.X(0) - g.wall, R = g.X(4) + g.wall, top = g.y0 - g.beam / 2, foot = g.Y(3) + g.base;
  n.fillStyle = "rgba(24,20,66,.5)"; n.fillRect(L, top, R - L, foot - top);
  for (let k = 0; k < 5; k++) { const r = room(g, k); n.fillStyle = k === 4 ? "rgba(22,18,58,.12)" : "rgba(17,18,58,.58)"; n.fillRect(r.x, r.y, r.w, r.h); }
  const lamps = sol.bulbs.map(b => ({ b, L: s._lv[b.e] ?? 0, ...glass(g, b.e, s._out?.[b.e] ?? 0) })).filter(a => a.L > 0.005);
  n.globalCompositeOperation = "destination-out";
  for (const a of lamps) for (const k of roomsOf(a.b.e)) {
    const r = room(g, k), rad = 2.3 * g.cw;
    n.save(); n.beginPath(); n.rect(r.x, r.y, r.w, r.h); n.clip();
    const f = n.createRadialGradient(a.x, a.y, 0, a.x, a.y, rad), p = 1 - (1 - a.L) ** 3;
    f.addColorStop(0, `rgba(0,0,0,${p})`); f.addColorStop(0.35, `rgba(0,0,0,${p * 0.86})`); f.addColorStop(1, `rgba(0,0,0,${p * 0.35})`);
    n.fillStyle = f; n.fillRect(r.x, r.y, r.w, r.h); n.restore();
  }
  ctx.drawImage(night, 0, 0, g.w, g.h);
  for (const a of lamps) for (const k of roomsOf(a.b.e)) {
    const r = room(g, k);
    ctx.save(); ctx.beginPath(); ctx.rect(r.x, r.y, r.w, r.h); ctx.clip();
    const f = ctx.createRadialGradient(a.x, a.y, 0, a.x, a.y, 1.6 * g.cw);
    f.addColorStop(0, `rgba(255,196,84,${0.5 * a.L})`); f.addColorStop(1, "rgba(255,170,60,0)");
    ctx.fillStyle = f; ctx.fillRect(r.x, r.y, r.w, r.h); ctx.restore();
  }
}
function roomLight(s, sol) {
  const out = [0, 0, 0, 0, 0];
  for (const b of sol.bulbs) for (const k of roomsOf(b.e)) out[k] += s._lv[b.e] ?? 0;
  return out;
}

// ---------- parts as real things; 100 units = one terminal spacing ----------
function bodyBattery(ctx, rot, turn, emf) {
  ctx.save(); ctx.rotate(rot + turn);
  box(ctx, "#e6b84c", -36, -6, 8, 12, 2); box(ctx, "#9aa4b4", 28, -10, 5, 20, 1);
  box(ctx, fade(ctx, 0, -17, 0, 17, "#56678f", "#2c3857", "#1c2540"), -30, -17, 60, 34, 5);
  box(ctx, fade(ctx, 0, -17, 0, 17, "#ff9a6b", "#e8593a", "#b53d25"), -30, -17, 17, 34, 5);
  box(ctx, "rgba(255,255,255,.22)", -28, -14, 56, 5, 2.5);
  ctx.restore();
  const p = rot + turn, X = Math.cos(p), Y = Math.sin(p);
  txt(ctx, "+", -21.5 * X, -21.5 * Y + 1, { size: 21, weight: 800, color: "#fff", align: "center" });
  txt(ctx, "−", 23 * X, 23 * Y + 1, { size: 21, weight: 800, color: "#fff", align: "center" });
  ctx.save(); ctx.rotate(rot ? -Math.PI / 2 : 0); txt(ctx, `${fmt(emf, 1)} V`, rot ? -1 : 2 * X, rot ? 0 : 1, { size: emf % 1 ? 13 : 16, weight: 700, color: "#fff", align: "center" }); ctx.restore();
}
function bodySwitch(ctx, rot, open) {
  ctx.save(); ctx.rotate(rot);
  box(ctx, "rgba(10,10,40,.35)", -31, -9, 63, 24, 7); box(ctx, fade(ctx, 0, -12, 0, 12, "#ffffff", "#d3d9e6"), -32, -12, 64, 24, 7);
  for (const x of [-20, 20]) { disc(ctx, "#8a6420", x, 1, 6.5); disc(ctx, "#f0c867", x, 0, 5); }
  ctx.save(); ctx.translate(-20, 0); ctx.rotate(-0.75 * open);
  line(ctx, "#a05a1f", 8, 0, 0, 40, 0); line(ctx, "#f2a65e", 4.5, 0, -1, 40, -1); disc(ctx, open > 0.5 ? "#d9402f" : "#1f9d6b", 46, 0, 9); disc(ctx, "rgba(255,255,255,.4)", 44, -3, 3);
  ctx.restore(); ctx.restore();
}
function bodyMeter(ctx, t, name, reading) {
  const amm = t === "ammeter", col = amm ? ["#4c8df0", "#2256c9"] : ["#9a78f2", "#6440c8"];
  box(ctx, "rgba(10,10,40,.35)", -31, -21, 64, 48, 8);
  box(ctx, fade(ctx, 0, -24, 0, 24, ...col), -32, -24, 64, 48, 8);
  txt(ctx, name, 0, -14.5, { size: 15, weight: 800, color: "#fff", align: "center" });
  box(ctx, "#10251c", -28, -5, 56, 24, 4); box(ctx, "#d6f2c4", -26.5, -3.5, 53, 21, 3);
  let size = 16; ctx.font = `700 ${size}px ${FONT}`; const w = ctx.measureText(reading).width; if (w > 50) size *= 50 / w;
  txt(ctx, reading, 0, 7.5, { size, weight: 700, color: "#17351f", align: "center" });
}
/** Lamp holder and glass bulb. `out` 0…1 lifts the glass out of the holder, d = −1 stands it upright. */
function bodyBulb(ctx, h, d, out, L) {
  const oy = h ? 0 : -24;
  ctx.save(); ctx.translate(0, oy); ctx.scale(1, d);
  // glass, unscrewed by turning
  ctx.save(); ctx.translate(out * (h ? 13 : 20), 30 + out * (h ? 17 : 12)); ctx.rotate(out * 0.5);
  if (L > 0.01) {
    const r = 30 + 62 * L, f = ctx.createRadialGradient(0, 0, 6, 0, 0, r);
    f.addColorStop(0, `rgba(255,226,120,${0.35 + 0.6 * L})`); f.addColorStop(0.4, `rgba(255,200,80,${0.1 + 0.4 * L})`); f.addColorStop(1, "rgba(255,190,70,0)");
    disc(ctx, f, 0, 0, r);
  }
  ctx.beginPath(); ctx.moveTo(-7, -17); ctx.bezierCurveTo(-8, -10, -17, -8, -17, 3); ctx.arc(0, 3, 17, Math.PI, 0, true); ctx.bezierCurveTo(17, -8, 8, -10, 7, -17); ctx.closePath();
  ctx.fillStyle = L > 0.01 ? `rgb(255,${Math.round(214 + 34 * L)},${Math.round(120 + 90 * L)})` : "rgba(214,228,246,.55)"; ctx.fill();
  ctx.strokeStyle = L > 0.01 ? "#fff3c4" : "rgba(240,247,255,.95)"; ctx.lineWidth = 1.8; ctx.stroke();
  const hot = L > 0.01 ? "#d06a10" : "#6b7486";
  line(ctx, hot, 1.4, -4, -15, -6, 1); line(ctx, hot, 1.4, 4, -15, 6, 1); line(ctx, L > 0.01 ? "#ff8a1c" : hot, 2, -6, 1, -3, -3, 0, 1, 3, -3, 6, 1);
  curve(ctx, "rgba(255,255,255,.75)", 2.4, -11, 2, -11, 10, -5, 14);
  if (out > 0.02) { box(ctx, "#c9ced8", -7, -29, 14, 13, 2); for (const y of [-26, -22, -18]) line(ctx, "#8f97a6", 1.2, -7, y, 7, y - 1.5); disc(ctx, "#4a5164", 0, -30, 3.5, 2); }
  ctx.restore();
  // holder
  box(ctx, fade(ctx, -13, 0, 13, 0, "#23283a", "#5a627b", "#23283a"), -13, -7, 26, 21, 5);
  box(ctx, "#d8a640", -10, 11, 20, 4, 1.5);
  ctx.restore();
}

function leads(ctx, g, e, t, color, width) {
  const [a, b] = ends(e).map(nodeId).map(g.node), m = mid(g, e), h = isH(e);
  const stop = { battery: 0.3, switch: 0.24, bulb: 0.1, ammeter: h ? 0.3 : 0.22, voltmeter: h ? 0.3 : 0.22 }[t] * g.c;
  const put2 = (col, w) => {
    if (h) { line(ctx, col, w, a.x, a.y, m.x - stop, m.y); line(ctx, col, w, m.x + stop, m.y, b.x, b.y); return; }
    if (t !== "bulb") { line(ctx, col, w, a.x, a.y, m.x, m.y - stop); line(ctx, col, w, m.x, m.y + stop, b.x, b.y); return; }
    line(ctx, col, w, a.x, a.y, m.x, m.y - 0.3 * g.c);
    ctx.strokeStyle = col; ctx.lineWidth = w; ctx.beginPath(); ctx.moveTo(b.x, b.y); ctx.lineTo(m.x, m.y + 0.36 * g.c); ctx.bezierCurveTo(m.x, m.y + 0.27 * g.c, m.x - 0.23 * g.c, m.y + 0.3 * g.c, m.x - 0.23 * g.c, m.y); ctx.bezierCurveTo(m.x - 0.23 * g.c, m.y - 0.2 * g.c, m.x - 0.18 * g.c, m.y - 0.24 * g.c, m.x - 0.1 * g.c, m.y - 0.24 * g.c); ctx.stroke();
  };
  put2("rgba(12,16,46,.75)", width + 3); put2(color, width);
}
const reading = (it, sol) => (sol.short ? (it.hot ? "quá tải" : "0") : `${it.value >= 100 ? fmt(it.value, 0) : it.value.toFixed(2).replace(".", ",")} ${it.t === "ammeter" ? "A" : "V"}`);

function body(ctx, it, { h, d = 1, s, out = 0, open = 0, turn = 0, L = 0, sol }) {
  const rot = h ? 0 : Math.PI / 2;
  if (it.t === "battery") bodyBattery(ctx, rot, turn, s.emf);
  else if (it.t === "switch") bodySwitch(ctx, rot, open);
  else if (it.t === "bulb") bodyBulb(ctx, h, d, out, L);
  else if (it.t === "wire") line(ctx, CABLE, 9, h ? -34 : 0, h ? 0 : -34, h ? 34 : 0, h ? 0 : 34);
  else bodyMeter(ctx, it.t, it.name || (it.t === "ammeter" ? "A" : "V"), sol ? reading(it, sol) : it.t === "ammeter" ? "ampe" : "vôn");
}

function drawReal(ctx, g, s, sol) {
  const width = g.small ? 4 : 6.5;
  const carried = s._drag?.moved ? s._drag.e : null;
  const items = sol.items.filter(it => it.e !== carried);
  const cable = (e, col, w) => { const [a, b] = ends(e).map(nodeId).map(g.node); line(ctx, col, w, a.x, a.y, b.x, b.y); };
  for (const it of items) if (it.t === "wire") cable(it.e, "rgba(12,16,46,.75)", width + 3);
  for (const it of items) if (it.t === "wire") {
    const f = s._fx[it.e]?.t ?? 1;
    if (it.hot) { ctx.save(); ctx.shadowColor = "#ff5a1f"; ctx.shadowBlur = 16; cable(it.e, `hsl(${14 + 10 * Math.sin(s._t * 11)},100%,56%)`, width + 1.5); ctx.restore(); }
    else {
      cable(it.e, s._hover === `wire-${it.e}` && !s._drag ? "#8fd0ff" : CABLE, width * (1 + 0.9 * (1 - f)));
      cable(it.e, "rgba(255,255,255,.35)", width * 0.28);
    }
  }
  for (const it of items) if (it.t !== "wire") leads(ctx, g, it.e, it.t, it.hot ? "#ff6a2a" : CABLE, width);
  drawCharges(ctx, g, s, items, "#ffe14a", "#7a5200");
  for (const it of items) if (it.t !== "wire") {
    const m = mid(g, it.e), h = isH(it.e), f = s._fx[it.e]?.t ?? 1, hover = s._hover === `part-${it.e}` && !s._drag;
    ctx.save();
    ctx.translate(m.x + (it.hot && it.t !== "switch" ? Math.sin(s._t * 60) * 1.2 : 0), m.y + (g.small && it.t.endsWith("meter") && it.e.endsWith("-0") && h ? 0.23 * g.c : 0));
    const k = (g.c / 100) * (1 + 0.28 * Math.sin(Math.PI * f) * (1 - f) + (hover ? 0.07 : 0));
    ctx.scale(k, k);
    body(ctx, it, { h, d: hang(it.e), s, sol, out: s._out?.[it.e] ?? 0, open: s._open?.[it.e] ?? 0, turn: s._turn?.[it.e] ?? 0, L: s._lv[it.e] ?? 0 });
    if (it.hot && it.t === "battery") { ctx.globalAlpha = 0.35 + 0.2 * Math.sin(s._t * 9); box(ctx, "#ff4a1c", -36, -20, 72, 40, 8); }
    ctx.restore();
    if (it.t === "bulb" || it.t === "switch") nameTag(ctx, g, it, m, s);
  }
}
function nameTag(ctx, g, it, m, s) {
  const size = g.small ? 10.5 : 14, h = isH(it.e);
  let x, y;
  if (it.t === "bulb") { const q = glass(g, it.e, s._out?.[it.e] ?? 0); x = q.x + (h && q.x > g.X(2) && !it.out ? -0.3 : 0.3) * g.c; y = q.y + (h ? 0.06 * g.c * q.d : 0); }
  else if (h) { x = m.x - 0.18 * g.c; y = m.y - 0.24 * g.c; } else { x = m.x - 0.32 * g.c; y = m.y; }
  ctx.font = `700 ${size}px ${FONT}`;
  const w = ctx.measureText(it.name).width + (g.small ? 6 : 10);
  box(ctx, "rgba(18,20,58,.72)", x - w / 2, y - size * 0.72, w, size * 1.44, size * 0.5);
  txt(ctx, it.name, x, y + 0.5, { size, weight: 700, color: "#fff", align: "center" });
}

/** Moving charges: evenly spaced, so a faster stream really is a larger current. */
function drawCharges(ctx, g, s, items, color, edge, electron = "#d8fbff") {
  const r = g.small ? 2.5 : 4;
  for (const it of items) {
    if (Math.abs(it.flow) < 2e-3) continue;
    const [a, b] = ends(it.e).map(nodeId).map(g.node);
    const forward = it.flow > 0 === (s.charges === "current");
    const ph = s._phase[it.e] ?? 0;
    for (let k = 0; k < 4; k++) {
      const q = (k + ph) / 4, t = forward ? q : 1 - q;
      const x = a.x + (b.x - a.x) * t, y = a.y + (b.y - a.y) * t;
      if (it.t === "bulb" && !isH(it.e)) continue; // its wiring bends round the glass
      disc(ctx, edge, x, y, r + (g.small ? 0.9 : 1.3)); disc(ctx, s.charges === "current" ? color : electron, x, y, r);
      if (s.charges !== "current" && !g.small) box(ctx, "#1f4fa0", x - 2.2, y - 0.7, 4.4, 1.4);
    }
  }
}

function drawPegs(ctx, g, s) {
  const count = new Array(NODES).fill(0);
  for (const p of s.parts) for (const n of ends(p.e).map(nodeId)) count[n]++;
  const busy = s._drag?.kind === "peg";
  for (let n = 0; n < NODES; n++) {
    const q = g.node(n), hot = s._hover === `peg-${n}` || s._sel === n || (busy && s._drag.path.includes(n));
    const r = (g.small ? 4.6 : 7.5) * (count[n] || busy ? 1 : 0.8) * (hot ? 1.45 : 1);
    if (hot || s._num) { ctx.globalAlpha = 0.9; disc(ctx, s._sel === n ? "#ffe14a" : "rgba(255,255,255,.55)", q.x, q.y, r + (g.small ? 3.5 : 5)); ctx.globalAlpha = 1; }
    disc(ctx, "rgba(14,12,40,.7)", q.x, q.y + 1, r + 1.6);
    disc(ctx, count[n] || hot ? "#ffd772" : "#c9b48a", q.x, q.y, r); disc(ctx, "rgba(255,255,255,.55)", q.x - r * 0.28, q.y - r * 0.3, r * 0.35);
    line(ctx, "#8a6420", g.small ? 1.1 : 1.8, q.x - r * 0.5, q.y + r * 0.35, q.x + r * 0.5, q.y - r * 0.35);
    if (s._num) {
      const near = n === s.from - 1 || n === s.to - 1, k = g.small ? 9 : 12;
      disc(ctx, near ? "#ffe14a" : "rgba(18,20,58,.88)", q.x, q.y, k); txt(ctx, String(n + 1), q.x, q.y + 0.5, { size: g.small ? 10.5 : 14, weight: 800, color: near ? "#3a2a10" : "#fff", align: "center" });
    }
  }
}
const ring = (ctx, x, y, r, color, t) => { ctx.globalAlpha = 1 - t; ctx.strokeStyle = color; ctx.lineWidth = 3; ctx.beginPath(); ctx.arc(x, y, r * (0.6 + 0.9 * t), 0, TAU); ctx.stroke(); ctx.globalAlpha = 1; };

// ---------- circuit-diagram symbols ----------
/** Draws parts with the standard symbols. at(n) = where terminal n is, k = size of one spacing. */
function diagram(ctx, items, at, k, { ink = INK, width = 2.2, size = 13, bg = PAPER, charges = null, names = true, short = false, below = false } = {}) {
  const seg = (it, f1, f2) => { const [a, b] = ends(it.e).map(nodeId).map(at); return [a.x + (b.x - a.x) * f1, a.y + (b.y - a.y) * f1, a.x + (b.x - a.x) * f2, a.y + (b.y - a.y) * f2]; };
  for (const it of items) line(ctx, it.hot ? "#e5484d" : ink, it.hot ? width + 1.5 : width, ...seg(it, 0, 1));
  charges?.();
  const count = {};
  for (const it of items) for (const n of ends(it.e).map(nodeId)) count[n] = (count[n] ?? 0) + 1;
  for (const [n, c] of Object.entries(count)) if (c > 2) { const q = at(+n); disc(ctx, ink, q.x, q.y, width * 1.7); }
  for (const it of items) {
    if (it.t === "wire") continue;
    const h = isH(it.e), [x1, y1, x2, y2] = seg(it, 0, 1), x = (x1 + x2) / 2, y = (y1 + y2) / 2;
    ctx.save(); ctx.translate(x, y); if (!h) ctx.rotate(Math.PI / 2);
    const r = k * (k > 100 ? 0.17 : 0.155);
    if (it.t === "battery") {
      const gap = Math.max(2.5, k * 0.045), p = it.flip ? gap : -gap;
      box(ctx, bg, -gap, -r, 2 * gap, 2 * r);
      line(ctx, ink, width * 0.9, p, -r * 1.25, p, r * 1.25); ctx.lineCap = "butt"; ctx.strokeStyle = ink; ctx.lineWidth = width * 2.4; ctx.beginPath(); ctx.moveTo(-p, -r * 0.62); ctx.lineTo(-p, r * 0.62); ctx.stroke();
      const pl = p * 3.4 + (it.flip ? 3 : -3);
      line(ctx, "#d3422f", width * 0.8, pl - 3.5, -r, pl + 3.5, -r); line(ctx, "#d3422f", width * 0.8, pl, -r - 3.5, pl, -r + 3.5);
    } else if (it.t === "switch") {
      box(ctx, bg, -r * 1.1, -width, 2.2 * r, 2 * width);
      line(ctx, ink, width, -r * 1.1, 0, it.on ? r * 1.1 : r * 0.8, it.on ? 0 : -r * 1.1);
      disc(ctx, ink, -r * 1.1, 0, width * 1.25); disc(ctx, ink, r * 1.1, 0, width * 1.25);
    } else {
      disc(ctx, it.t === "bulb" && it.level ? `rgb(255,${Math.round(246 - 34 * it.level)},${Math.round(210 - 150 * it.level)})` : "#fff", 0, 0, r);
      ctx.strokeStyle = ink; ctx.lineWidth = width; ctx.beginPath(); ctx.arc(0, 0, r, 0, TAU); ctx.stroke();
      if (it.t === "bulb") { const c = r * Math.SQRT1_2; if (it.out) ctx.setLineDash([2, 3]); line(ctx, ink, width * 0.85, -c, -c, c, c); line(ctx, ink, width * 0.85, -c, c, c, -c); ctx.setLineDash([]); }
      else { if (!h) ctx.rotate(-Math.PI / 2); txt(ctx, it.t === "ammeter" ? "A" : "V", 0, 1, { size: r * 1.35, weight: 700, color: ink, align: "center" }); }
    }
    ctx.restore();
    if (!names) continue;
    let tag = it.t === "battery" ? "" : it.name;
    if (it.t === "ammeter" || it.t === "voltmeter") tag = short ? "" : it.value != null ? `${fmt(it.value)} ${it.t === "ammeter" ? "A" : "V"}` : "";
    if (it.out) tag += " (tháo)";
    if (h) txt(ctx, tag, x, below && it.e.endsWith("-0") ? y + r + size * 0.85 : y - r - size * 0.75, { size, weight: 600, color: ink, align: "center" }); else txt(ctx, tag, x + r + 5, y, { size, weight: 600, color: ink });
  }
}
/** A diagram trimmed to the terminals in use and centred in a box. */
function fitDiagram(ctx, items, x, y, w, h, opts) {
  if (!items.length) return;
  const ns = items.flatMap(it => ends(it.e));
  const xs = ns.map(p => p[0]), ys = ns.map(p => p[1]);
  const [x1, x2, y1, y2] = [Math.min(...xs), Math.max(...xs), Math.min(...ys), Math.max(...ys)];
  const k = Math.min(w / Math.max(x2 - x1, 1), h / Math.max(y2 - y1, 1), 78);
  const ox = x + (w - k * (x2 - x1)) / 2, oy = y + (h - k * (y2 - y1)) / 2;
  diagram(ctx, items, n => ({ x: ox + (n % COLS - x1) * k, y: oy + (Math.floor(n / COLS) - y1) * k }), Math.max(k, 46), opts);
}

/** The whole house as a circuit diagram, in place: same terminals, same dragging. */
function drawSymbols(ctx, g, s, sol) {
  const L = g.X(0) - g.wall, R = g.X(4) + g.wall, top = g.y0 - (g.small ? 13 : 32), foot = g.Y(3) + g.base + (g.small ? 4 : 10);
  ctx.save(); ctx.shadowColor = "rgba(0,0,0,.4)"; ctx.shadowBlur = 14; box(ctx, PAPER, L, top, R - L, foot - top, 8); ctx.restore();
  ctx.strokeStyle = "rgba(90,120,190,.16)"; ctx.lineWidth = 1; ctx.beginPath();
  for (let i = 0; i <= 16; i++) { const x = g.X(i / 4); ctx.moveTo(x, top + 4); ctx.lineTo(x, foot - 4); }
  for (let j = 0; j <= 12; j++) { const y = g.Y(j / 4); ctx.moveTo(L + 4, y); ctx.lineTo(R - 4, y); }
  ctx.stroke();
  const carried = s._drag?.moved ? s._drag.e : null, items = sol.items.filter(it => it.e !== carried);
  diagram(ctx, items, g.node, g.c, { width: g.small ? 2 : 2.8, size: g.small ? 11 : 15, short: sol.short, below: true, charges: () => drawCharges(ctx, g, s, items, "#ffb02e", INK, "#8fd8ff") });
  for (let n = 0; n < NODES; n++) { const q = g.node(n), hot = s._hover === `peg-${n}` || s._sel === n || s._drag?.path?.includes(n); disc(ctx, hot ? "#2f6fed" : "rgba(60,80,130,.38)", q.x, q.y, (g.small ? 3 : 4) * (hot ? 1.9 : 1)); }
}

// ---------- paper cards beside the house (wide stage) ----------
function card(ctx, x, y, w, h, title) {
  ctx.save(); ctx.shadowColor = "rgba(10,8,40,.45)"; ctx.shadowBlur = 14; ctx.shadowOffsetY = 4; box(ctx, PAPER, x, y, w, h, 10); ctx.restore();
  txt(ctx, title, x + 13, y + 19, { size: 14.5, weight: 700, color: "#33406a" });
  line(ctx, "rgba(51,64,106,.18)", 1, x + 12, y + 34, x + w - 12, y + 34);
}
const KINDS = [["battery", "Pin (nguồn điện)"], ["bulb", "Bóng đèn"], ["switch", "Công tắc (khóa K)"], ["ammeter", "Ampe kế"], ["voltmeter", "Vôn kế"]];
function drawCards(ctx, g, s, sol) {
  const x = g.area + 2, w = g.colW - 16, y = 80, target = s.task === "mixed" && !s._won.mixed;
  const h1 = Math.min(270, (g.trayY - y) * 0.46), y2 = y + h1 + 12, h2 = Math.min(g.trayY - 14 - y2, 360);
  if (s.look === "symbols" && !target) {
    card(ctx, x, y, w, h1, "Kí hiệu trong sơ đồ");
    const row = (h1 - 46) / KINDS.length;
    KINDS.forEach(([t, name], i) => {
      const cy = y + 40 + row * (i + 0.5), a = { x: x + 14, y: cy }, b = { x: x + 78, y: cy };
      diagram(ctx, [{ e: "h-0-0", t, on: false }], n => (n ? b : a), 62, { width: 1.8, names: false });
      txt(ctx, name, x + 90, cy, { size: 13, weight: 600 });
    });
  } else {
    card(ctx, x, y, w, h1, target ? "Lắp đúng sơ đồ này" : "Sơ đồ mạch điện");
    const items = target ? solve({ parts: TARGET, emf: s.emf, bulbR: s.bulbR }).items.map(it => ({ ...it, level: 0 })) : sol.items;
    if (!items.length) block(ctx, "Lắp linh kiện lên nhà, sơ đồ sẽ tự vẽ ở đây.", x + w / 2, y + h1 / 2, w - 40, { size: 13.5, maxLines: 3, lineH: 18, color: "#64718a", align: "center" });
    fitDiagram(ctx, items, x + 28, y + 62, w - 74, h1 - 62 - 42, { width: 2, size: 12, short: sol.short });
    const cy = y + h1 - 17;
    disc(ctx, "#7a5200", x + 19, cy, 5); disc(ctx, s.charges === "current" ? "#ffd93b" : "#8fd8ff", x + 19, cy, 4);
    txt(ctx, s.charges === "current" ? "Chiều dòng điện: từ + về −" : "Electron chạy từ − về +", x + 30, cy + 0.5, { size: 12.5, weight: 600, color: "#4a567c" });
  }
  card(ctx, x, y2, w, h2, "Đèn nào sáng hơn?");
  let cy = y2 + 50;
  const note = `Công suất P = U × I. Coi điện trở mỗi đèn không đổi, R = ${fmt(s.bulbR, 0)} Ω (đèn thật: càng nóng, điện trở càng lớn).`;
  const room4 = Math.floor((h2 - 50 - 70) / 42);
  if (!sol.bulbs.length) block(ctx, "Chưa có đèn nào trên nhà.", x + 13, cy, w - 26, { size: 13, color: "#64718a" });
  sol.bulbs.slice(0, room4).forEach(b => {
    txt(ctx, b.name, x + 13, cy, { size: 14, weight: 700 });
    box(ctx, "#e3dcc4", x + 42, cy - 6, w - 56, 12, 6);
    const L = s._lv[b.e] ?? 0;
    if (L > 0.01) box(ctx, fade(ctx, x + 42, 0, x + w - 14, 0, "#f3a52c", "#ffd53d"), x + 42, cy - 6, Math.max(12, (w - 56) * L), 12, 6);
    txt(ctx, b.out ? "đã tháo khỏi đui" : sol.short ? "không có dòng điện" : `${fmt(b.u)} V × ${fmt(b.i)} A = ${fmt(b.p)} W`, x + 42, cy + 17, { size: 12.5, weight: 600, color: "#4a567c" });
    cy += 42;
  });
  if (sol.bulbs.length && !sol.short && sol.bulbs.length < room4) {
    line(ctx, "rgba(51,64,106,.18)", 1, x + 12, cy - 8, x + w - 12, cy - 8);
    txt(ctx, "Dòng điện qua pin", x + 13, cy + 10, { size: 13, weight: 600 }); txt(ctx, `${fmt(sol.total)} A`, x + w - 13, cy + 10, { size: 14, weight: 700, align: "right" });
  }
  if (sol.bulbs.length > room4) txt(ctx, `… và ${sol.bulbs.length - room4} đèn nữa`, x + 42, cy - 2, { size: 12, color: "#64718a" });
  block(ctx, note, x + 13, y2 + h2 - 56, w - 24, { size: 11.5, maxLines: 4, lineH: 15, color: "#64718a" });
}

// ---------- mission lamps and pills ----------
function drawButton(ctx, s, g, b) {
  const hover = s._hover === b.id, pressed = s._press === b.id;
  if (b.kind === "lamp") {
    const on = s._won[b.task], now = s.task === b.task, k = b.r / 15, sway = Math.sin(s._t * 1.6 + b.n) * 0.05;
    ctx.save(); ctx.translate(b.x, b.y - b.r - 5 * k); ctx.rotate(sway); ctx.scale(k, k);
    if (on || now) { const f = ctx.createRadialGradient(0, 20, 4, 0, 20, 34); f.addColorStop(0, on ? "rgba(255,214,90,.75)" : "rgba(150,200,255,.55)"); f.addColorStop(1, "rgba(255,200,80,0)"); disc(ctx, f, 0, 20, 34); }
    box(ctx, "#2a2f4c", -5, -1, 10, 8, 2);
    ctx.scale(hover ? 1.1 : 1, hover ? 1.1 : 1);
    disc(ctx, on ? "#ffd84a" : now ? "#4b8df5" : "#5b5f8c", 0, 20, 15); ctx.strokeStyle = now ? "#ffffff" : "rgba(255,255,255,.5)"; ctx.lineWidth = now ? 3 : 1.4; ctx.stroke();
    ctx.restore();
    txt(ctx, on && !now ? "✓" : String(b.n), b.x + sway * -14, b.y + 0.5, { size: g.small ? 11.5 : 16, weight: 800, color: on ? "#5a3c00" : "#fff", align: "center" });
    return;
  }
  if (b.kind === "expand") {
    box(ctx, hover ? "#dfe8ff" : "rgba(47,111,237,.12)", b.x, b.y, b.w, b.h - 4, 7);
    const cx = b.x + b.w / 2, cy = b.y + b.h / 2 - 2;
    if (s.look === "symbols") { poly(ctx, "#2256c9", cx - 9, cy, cx, cy - 8, cx + 9, cy); box(ctx, "#2256c9", cx - 6, cy, 12, 7, 1); }
    else for (const [i, j] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) line(ctx, "#2256c9", 2, cx + i * 3, cy + j * 7, cx + i * 8, cy + j * 7, cx + i * 8, cy + j * 3);
    return;
  }
  ctx.save(); ctx.shadowColor = "rgba(10,8,40,.45)"; ctx.shadowBlur = 8; ctx.shadowOffsetY = 2;
  box(ctx, pressed ? "#dfe8ff" : hover ? "#ffffff" : "#fff8e8", b.x, b.y + (pressed ? 1 : 0), b.w, b.h, b.h / 2); ctx.restore();
  let x = b.x + b.w / 2;
  if (b.icon) {
    const ix = b.x + (g.small ? 15 : 20), iy = b.y + b.h / 2; x += g.small ? 8 : 10;
    if (b.icon === "symbol") { ctx.strokeStyle = "#2256c9"; ctx.lineWidth = 1.6; ctx.beginPath(); ctx.arc(ix, iy, 6, 0, TAU); ctx.stroke(); line(ctx, "#2256c9", 1.6, ix - 4, iy - 4, ix + 4, iy + 4); line(ctx, "#2256c9", 1.6, ix - 4, iy + 4, ix + 4, iy - 4); }
    else { poly(ctx, "#d4553f", ix - 8, iy, ix, iy - 7, ix + 8, iy); box(ctx, "#2256c9", ix - 5, iy, 10, 6, 1); }
  }
  txt(ctx, b.text, x, b.y + b.h / 2 + (pressed ? 1.5 : 0.5), { size: g.small ? 11.5 : 15, weight: 700, color: b.guess ? "#33306e" : "#2256c9", align: "center" });
}

/** What the header says now: { tone, head, why, over }. */
function headline(s) {
  const now = words(s), k = taskNo(s.task), brief = k > 0 && !s._won[s.task] ? `Nhiệm vụ ${k}: ${TASKS[k].short}.` : "";
  const d = s._drag;
  if (d?.kind === "peg" && d.moved) return { tone: "info", head: "Kéo dây tới chốt cần nối rồi thả tay.", why: d.path.length > 1 ? "Kéo ngược lại để thu dây về." : "Dây chạy theo các chốt, đi tới đâu nối tới đó." };
  if (d?.moved) return { tone: "info", head: d.to ? "Thả tay để lắp vào chỗ đang sáng." : d.e ? `Thả ở đây để cất ${NAME[d.t]} vào khay.` : `Đưa ${NAME[d.t]} tới chỗ giữa hai chốt.`, why: d.to && d.t !== "wire" && S(s).items.some(q => q.e === d.to && q.t === "wire") ? "Linh kiện thay cho đoạn dây đang ở đó, hai đầu vẫn nối vào hai chốt." : "" };
  if (s._note) return s._note;
  if (s._armed) return { tone: "info", head: `Chạm vào chỗ trống giữa hai chốt để đặt ${NAME[s._armed]}.`, why: "Hoặc giữ và kéo thẳng từ khay lên nhà." };
  if (s._sel != null) return { tone: "info", head: "Đã chọn một chốt. Chạm chốt thứ hai để nối dây.", why: "Chạm lại chốt này nếu muốn bỏ chọn." };
  if (s.guess !== "none" && arrangement(S(s))) return { tone: "info", head: "Giờ chạm vào một bóng đèn để tháo ra!", why: `Em đoán bóng kia sẽ ${{ off: "tắt theo", same: "sáng như cũ", brighter: "sáng hơn" }[s.guess]}.` };
  if (askable(s)) return { over: brief, tone: "info", head: "Đoán trước: tháo một bóng đèn ra thì bóng kia thế nào?", why: now.head };
  if (brief) {
    if (s.task === "measure" && now.tone === "good") {
      const has = t => s.parts.some(p => p.t === t);
      return { over: brief, tone: "info", head: !has("ammeter") ? "Kéo ampe kế thả lên một đoạn dây." : !has("voltmeter") ? "Mắc vôn kế vào hai đầu của đèn." : "Vôn kế chưa nối vào hai đầu của đèn.", why: !has("ammeter") ? "Ampe kế nằm trên đường đi của dòng điện: mắc nối tiếp." : "Vôn kế mắc song song: đặt cạnh đèn rồi nối dây tới hai đầu đèn." };
    }
    if (s.task === "independent" && now.code === "series") return { ...now, over: brief, why: "Tháo thử một bóng xem. Muốn bóng kia vẫn sáng thì nó cần đường đi riêng về pin." };
    if (s.task === "independent" && now.code === "parallel") return { ...now, over: brief, head: "Giờ chạm vào một bóng để tháo ra xem bóng kia thế nào.", why: now.head };
    if (s.task === "series1" && now.code === "one") return { ...now, over: brief, tone: "warn", head: "Đèn sáng nhưng chưa có công tắc để tắt.", why: "Kéo công tắc thả lên một đoạn dây rồi chạm để đóng." };
    if (s.task === "mixed" && now.tone === "good") return { ...now, over: brief, head: "Mạch chạy nhưng chưa giống sơ đồ.", why: "Trong sơ đồ, một đèn nằm trên đường chung rồi đường đi chia thành hai nhánh." };
    return { ...now, over: brief };
  }
  return now;
}
function drawHeader(ctx, s, g) {
  const m = headline(s), color = TONE[m.tone] ?? "#fff";
  ctx.save(); ctx.shadowColor = "rgba(16,12,50,.9)"; ctx.shadowBlur = g.small ? 4 : 6;
  if (g.small) {
    // lines beside the mission lamps are shorter than the lines under them
    let y = 10;
    const put = (text, size, lineH, weight, col, max) => {
      const room = Math.min(max, Math.floor((46.5 - y) / lineH) + 1);
      let k = size, lines;
      do { lines = wrap(ctx, text, g.w - 14, k, weight, y < 31 ? g.w - 118 : g.w - 14, y + lineH < 31 ? g.w - 118 : g.w - 14); k -= 0.5; } while (lines.length > room && k > 8);
      lines.slice(0, Math.max(room, 0)).forEach(l => { txt(ctx, l, 8, y, { size: k + 0.5, weight, color: col }); y += lineH; });
    };
    if (m.over) put(`Nhiệm vụ ${taskNo(s.task)}: ${TASKS[taskNo(s.task)].tiny}`, 10.5, 12, 600, "#d8dcff", 1);
    put(m.head, 12, 12.5, 700, color, 2);
    if (m.why) put(m.why, 10.5, 12, 500, "#fff", 3);
  } else {
    const w1 = (g.wide ? g.area : g.w - 210) - 34;
    let y = 24;
    if (m.over) { txt(ctx, m.over, 20, y - 2, { size: 14.5, weight: 600, color: "#d8dcff" }); y += 23; }
    y += block(ctx, m.head, 20, y, w1, { size: 19.5, min: 15, maxLines: 1, lineH: 24, weight: 700, color }) * 25;
    if (m.why) block(ctx, m.more ? `${m.why} ${m.more}` : m.why, 20, y, w1, { size: 15, min: 13, maxLines: 2, lineH: 19.5, color: "#fff" });
  }
  ctx.restore();
}

/** Which thing in the tray would help next: it hops a little. */
function wanted(s) {
  const has = t => s.parts.some(p => p.t === t);
  if (!has("battery")) return "battery";
  if (!has("bulb") || (s.task === "mixed" && S(s).bulbs.length < 3) || (s.task === "independent" && S(s).bulbs.length < 2)) return "bulb";
  if (s._won[s.task]) return null;
  if (s.task === "series1" && !has("switch")) return "switch";
  if (s.task === "measure") return !has("ammeter") ? "ammeter" : !has("voltmeter") ? "voltmeter" : null;
  return null;
}

// ---------- panel: the list of what is on the house ----------
function partList(container, api) {
  container.setAttribute("role", "list");
  let shown = "";
  return () => {
    const s = api.state;
    wake(s);
    const items = S(s).items.filter(it => it.t !== "wire");
    const key = JSON.stringify(items.map(it => [it.e, it.name, it.on, it.out, it.flip]));
    if (key === shown) return;
    shown = key;
    const focus = document.activeElement?.dataset?.id;
    container.replaceChildren();
    if (!items.length) container.textContent = "Chưa có linh kiện nào.";
    for (const it of items) {
      const row = document.createElement("div");
      row.setAttribute("role", "listitem");
      row.style.cssText = "display:flex;align-items:center;gap:6px";
      const [a, b] = ends(it.e).map(nodeId);
      const name = document.createElement("span");
      name.style.cssText = "flex:1;font-size:13px;line-height:1.3";
      name.textContent = `${it.name.startsWith("Pin") ? it.name : `${{ bulb: "Đèn", switch: "Công tắc", ammeter: "Ampe kế", voltmeter: "Vôn kế" }[it.t]} ${it.name}`} (chốt ${a + 1}–${b + 1})`;
      row.append(name);
      const button = (text, id, fn) => {
        const q = document.createElement("button");
        q.type = "button"; q.textContent = text; q.dataset.id = `${id}-${it.e}`; q.setAttribute("aria-label", `${text} ${it.name}`);
        q.style.cssText = "padding:4px 10px;min-height:36px;font-size:13px";
        q.addEventListener("click", fn);
        row.append(q);
      };
      const verb = { switch: it.on ? "Mở" : "Đóng", bulb: it.out ? "Lắp bóng" : "Tháo bóng", battery: "Đổi chiều" }[it.t];
      if (verb) button(verb, "act", () => tapPart(api.state, api, it.e));
      button("Gỡ", "off", () => erase(api.state, api, it.e));
      container.append(row);
    }
    if (focus) container.querySelector(`[data-id="${focus}"]`)?.focus();
  };
}
/** The explanation as text, for screen readers and for small screens. */
function statusBox(container, api) {
  const p = document.createElement("p");
  p.setAttribute("aria-live", "polite");
  p.style.cssText = "margin:0;padding:10px 12px;border-radius:12px;background:#f3f6fc;font-size:13px;line-height:1.5";
  container.append(p);
  return () => {
    wake(api.state);
    const m = headline(api.state), text = [m.over, m.head, m.why].filter(Boolean).join(" ");
    if (p.textContent !== text) p.textContent = text;
  };
}
/** Choose a part and two terminals from lists; the terminals show their numbers meanwhile. */
function builder(container, api) {
  const field = (label, key, options) => {
    const row = document.createElement("label");
    row.style.cssText = "display:flex;flex-direction:column;gap:6px;flex:1;min-width:0";
    const select = document.createElement("select");
    for (const [value, text] of options) { const o = document.createElement("option"); o.value = value; o.textContent = text; select.append(o); }
    select.addEventListener("change", () => {
      const v = options[select.selectedIndex][0];
      api.state[key] = v;
      api.redraw();
      api.emit("param", { key, value: v }, "param");
    });
    row.append(Object.assign(document.createElement("span"), { textContent: label }), select);
    return { row, sync: () => { select.selectedIndex = Math.max(0, options.findIndex(o => o[0] === api.state[key])); } };
  };
  const pegs = Array.from({ length: NODES }, (_, i) => [i + 1, `Chốt ${i + 1}`]);
  const tool = field("Linh kiện", "tool", [...TRAY.map(t => [t.t, t.label]), ["erase", "Gỡ bỏ"]]);
  const from = field("Từ chốt", "from", pegs), to = field("đến chốt", "to", pegs);
  const pair = document.createElement("div");
  pair.style.cssText = "display:flex;gap:8px";
  pair.append(from.row, to.row);
  const go = Object.assign(document.createElement("button"), { type: "button", textContent: "Lắp vào hai chốt này" });
  go.addEventListener("click", () => { build(api.state, api); api.sync(); });
  container.append(tool.row, pair, go);
  container.addEventListener("focusin", () => { api.state._num = true; api.redraw(); });
  container.addEventListener("focusout", () => { api.state._num = false; api.redraw(); });
  return () => [tool, from, to].forEach(f => f.sync());
}

const settled = (s, api) => { wake(s); s._note = null; judge(s, api); };

mount({
  slug: "lap-mach-dien",
  version: "1.0.0",
  title: "Lắp mạch điện đơn giản",
  hint: "Kéo linh kiện từ khay lên nhà. Kéo từ chốt này sang chốt kia để nối dây. Chạm bóng đèn để tháo, chạm công tắc để đóng mở, chạm giữa đoạn dây để gỡ. Chỉ làm thật với pin, không bao giờ với ổ cắm điện.",
  initialState,
  sanitize,
  transport: false,
  step(s, dt) {
    wake(s);
    s._t += dt;
    const sol = S(s);
    if (s._parts !== s.parts) { s._parts = s.parts; s._phase = {}; } // new wiring: all streams start in step
    for (const it of sol.items) {
      const e = it.e;
      s._phase[e] = ((s._phase[e] ?? 0) + chargeSpeed(it.flow) * 4 * dt) % 1;
      if (it.t === "bulb") { s._lv[e] = ease(s._lv[e] ?? 0, it.level, it.level > (s._lv[e] ?? 0) ? 7 : 12, dt); (s._out ??= {})[e] = ease(s._out[e] ?? (it.out ? 1 : 0), it.out ? 1 : 0, 9, dt); }
      if (it.t === "switch") (s._open ??= {})[e] = ease(s._open[e] ?? (it.on ? 0 : 1), it.on ? 0 : 1, 16, dt);
      if (it.t === "battery") (s._turn ??= {})[e] = ease(s._turn[e] ?? (it.flip ? Math.PI : 0), it.flip ? Math.PI : 0, 12, dt);
    }
    for (const [e, f] of Object.entries(s._fx)) if ((f.t += dt / 0.4) >= 1) delete s._fx[e];
    s._mix = clamp((s._mix ?? 0) + (s.look === "symbols" ? dt : -dt) * 4, 0, 1);
    if (s._note?.t && (s._note.t -= dt) <= 0) s._note = null;
    if (s._party && (s._party.t += dt) > 3.2) s._party = null;
    if (s._back && (s._back.t += dt / 0.3) >= 1) s._back = null;
    s._smoke ??= [];
    if (sol.short && s._smoke.length < 26 && rnd(s._t) < dt * 9) { const b = sol.pins.find(p => p.hot); if (b) s._smoke.push({ e: b.e, t: 0, x: rnd(s._t, 1) - 0.5, r: rnd(s._t, 2) }); }
    if (s._smoke.length) s._smoke = s._smoke.filter(q => (q.t += dt / 1.8) < 1);
  },
  controls: [
    { type: "custom", render: statusBox },
    { type: "select", key: "task", label: "Nhiệm vụ", options: TASKS.map(({ value, label }) => ({ value, label })), onChange: s => pickTask(s, s.task) },
    {
      type: "select", key: "guess", label: "Em đoán: tháo một bóng thì bóng kia thế nào?", visible: s => { wake(s); return askable(s) || s.guess !== "none"; },
      options: [{ value: "none", label: "(chưa đoán)" }, ...GUESS.map(([value, , label]) => ({ value, label }))],
    },
    { type: "heading", label: "Trên ngôi nhà đang có" },
    { type: "custom", render: partList },
    { type: "button", label: "↶ Hoàn tác", disabled: s => !s._undo?.length, action: undo },
    { type: "heading", label: "Lắp bằng danh sách" },
    { type: "custom", render: builder },
    { type: "heading", label: "Tùy chỉnh" },
    { type: "slider", key: "emf", label: "Hiệu điện thế mỗi hộp pin", min: 1.5, max: 9, step: 1.5, unit: "V", digits: 1, onCommit: settled },
    { type: "slider", key: "bulbR", label: "Điện trở mỗi đèn (coi như không đổi)", min: 2, max: 20, step: 1, unit: "Ω", digits: 0, onCommit: settled },
    { type: "select", key: "look", label: "Cách vẽ", options: [{ value: "real", label: "Hình ngôi nhà" }, { value: "symbols", label: "Sơ đồ với kí hiệu" }] },
    { type: "select", key: "charges", label: "Chấm chuyển động chỉ", options: [{ value: "current", label: "Chiều dòng điện (từ + về −)" }, { value: "electrons", label: "Chiều electron (từ − về +)" }] },
    { type: "select", key: "paint", label: "Màu mái nhà", options: [{ value: "red", label: "Đỏ" }, { value: "teal", label: "Xanh ngọc" }, { value: "blue", label: "Xanh dương" }, { value: "plum", label: "Tím" }] },
    { type: "heading", label: "Mạch mẫu" },
    { type: "button", label: "Hai đèn nối tiếp", action: (s, api) => preset(s, api, "series") },
    { type: "button", label: "Hai đèn song song", action: (s, api) => preset(s, api, "parallel") },
    { type: "button", label: "Cất hết vào khay", action: (s, api) => preset(s, api, "clear") },
  ],
  readouts: [
    { label: "Dòng điện qua pin", value: s => (S(s).short ? "rất lớn!" : `${fmt(S(s).total)} A`) },
    { label: "Đèn sáng", value: s => `${S(s).lit} / ${S(s).bulbs.length}` },
    { label: "Công suất từng đèn", value: s => S(s).bulbs.map(b => `${b.name}: ${fmt(b.p)} W`).join("; ") || "–" },
  ],
  pointer: {
    down(p, s, api, view) {
      wake(s);
      const g = geo(view), b = buttons(s, g).find(q => inButton(q, p, 3));
      if (b) { s._press = b.id; return true; }
      if (s._sheet && !g.wide) { s._sheet = false; if (p.y < g.trayY) { s._press = "shut"; return true; } }
      const hit = pick(s, g, p);
      if (!hit) { s._sel = s._armed = null; return false; }
      const start = { sx: p.x, sy: p.y, x: p.x, y: p.y, moved: false };
      if (hit.kind === "tray") s._drag = { kind: "new", t: hit.t, ...start };
      else if (hit.kind === "part") s._drag = { kind: "part", e: hit.e, t: s.parts.find(q => q.e === hit.e).t, ...start };
      else if (hit.kind === "peg") s._drag = { kind: "peg", n: hit.n, path: [hit.n], ...start };
      else s._drag = { ...hit, ...start };
      return true;
    },
    move(p, s, api, view) {
      const d = s._drag;
      if (!d) return;
      d.x = p.x; d.y = p.y;
      if (!d.moved && Math.hypot(p.x - d.sx, p.y - d.sy) < 7) return;
      const g = geo(view);
      if (!d.moved) {
        d.moved = true;
        s._note = s._sel = s._armed = null;
        if (d.kind === "wire") { const n = nearPeg(g, { x: d.sx, y: d.sy }, 9); Object.assign(d, { kind: "peg", n, path: [n], e: null }); }
      }
      if (d.kind === "peg") {
        const n = nearPeg(g, p, d.path.length > 1 ? 0.42 : 0.46);
        if (n != null) d.path = extend(s.parts, d.path, n);
      } else if (d.t) d.to = dropEdge(g, p);
    },
    up(p, s, api, view) {
      const g = geo(view);
      if (s._press) {
        const b = buttons(s, g).find(q => q.id === s._press);
        s._press = null;
        if (!b || !inButton(b, p, 8)) return;
        if (b.id === "look") return setLook(s, api);
        if (b.id === "sheet") { s._sheet = !s._sheet; return; }
        const key = b.guess ? "guess" : "task";
        if (b.guess) { s.guess = b.guess; s._note = null; } else pickTask(s, s.task === b.task ? "free" : b.task);
        api.sync();
        api.emit("param", { key, value: s[key] }, "param");
        return;
      }
      const d = s._drag;
      s._drag = null;
      if (!d) return;
      if (!d.moved) {
        if (d.kind === "new") { s._note = s._sel = null; s._armed = s._armed === d.t ? null : d.t; return; }
        if (d.kind === "part") return tapPart(s, api, d.e);
        if (d.kind === "wire") return void act(s, api, () => tap(s, d.e, null));
        if (d.kind === "edge") return place(s, api, d.e, s._armed);
        if (d.kind === "roof") { const all = Object.keys(PAINT); s.paint = all[(all.indexOf(s.paint) + 1) % all.length]; api.sync(); api.emit("param", { key: "paint", value: s.paint }, "param"); return; }
        if (s._sel == null || s._sel === d.n) { s._note = null; s._sel = s._sel === d.n ? null : d.n; return; }
        const path = route(s.parts, s._sel, d.n);
        s._sel = null;
        return path && connect(s, api, path);
      }
      if (d.kind === "peg") {
        if (d.path.length > 1) connect(s, api, d.path);
        else tell(s, "Dây chưa chạm tới chốt nào.", "Kéo từ chốt này tới một chốt khác rồi mới thả tay.");
        return;
      }
      if (!d.t) return;
      const fly = () => { const q = slot(g, TRAY.findIndex(t => t.t === d.t)); s._back = { t: 0, part: d.t, x: d.x, y: d.y, tx: q.cx, ty: q.cy }; };
      if (d.kind === "new") {
        if (d.to) return place(s, api, d.to, d.t);
        fly();
        if (p.y < g.trayY) tell(s, "Chưa trúng chỗ lắp.", "Thả linh kiện vào giữa hai chốt vàng cạnh nhau.");
        return;
      }
      if (!d.to) { fly(); erase(s, api, d.e); return; }
      if (d.to !== d.e && act(s, api, () => move(s, d.e, d.to))) pop(s, d.to);
    },
    hover(p, s, api, view) {
      const g = geo(view), b = buttons(s, g).find(q => inButton(q, p, 3)), hit = b ? null : pick(s, g, p);
      s._hover = b?.id ?? (hit ? (hit.kind === "peg" ? `peg-${hit.n}` : hit.kind === "tray" ? `tray-${hit.t}` : hit.e ? `${hit.kind}-${hit.e}` : hit.kind) : null);
      document.querySelector("canvas").style.cursor = !s._hover ? "" : hit?.kind === "tray" || hit?.kind === "part" ? "grab" : hit?.kind === "peg" ? "crosshair" : "pointer";
    },
  },
  draw(ctx, s, view) {
    wake(s);
    const g = geo(view), sol = S(s), now = words(s), d = s._drag, mix = s._mix ?? 0;
    still(ctx, g, s);
    if (mix < 1) {
      const light = roomLight(s, sol);
      people(ctx, g, s, light);
      lamplight(ctx, g, s, sol);
      if (light[1] < 0.12) { // the cat watches from the dark
        const q = room(g, 1), x = q.x + 164 * g.ru - 12 * g.u, y = q.y + q.h - 33 * g.u;
        if (Math.sin(s._t * 1.1) < 0.96) for (const k of [-3, 3]) { disc(ctx, "#d7ff7a", x + k * g.u, y, 2.1 * g.u, 1.7 * g.u); disc(ctx, "#1a2a10", x + k * g.u, y, 0.6 * g.u, 1.5 * g.u); }
      }
      drawReal(ctx, g, s, sol);
      drawPegs(ctx, g, s);
    }
    if (mix > 0) { ctx.save(); ctx.globalAlpha = mix; drawSymbols(ctx, g, s, sol); ctx.restore(); if (s._num) drawPegs(ctx, g, s); }

    // where the circuit is open, or which part to look at
    const beat = (s._t * 0.9) % 1;
    if (!d) {
      for (const n of now.loose) { const q = g.node(n); ring(ctx, q.x, q.y, g.small ? 13 : 24, mix > 0.5 ? "#e5484d" : "#ff8a6b", beat); ring(ctx, q.x, q.y, g.small ? 13 : 24, mix > 0.5 ? "#e5484d" : "#ff8a6b", (beat + 0.5) % 1); }
      for (const e of now.look) { const m = mid(g, e); ring(ctx, m.x, m.y, g.c * 0.3, "#ffd65a", beat); }
      if (s.guess !== "none" && arrangement(sol)) for (const b of sol.bulbs) { const q = glass(g, b.e); ring(ctx, q.x, q.y, g.c * 0.32, "#ffffff", beat); }
      // until the first wire is drawn: a ghost finger shows how
      if (!s._drew && !s._note && now.code === "open") {
        const path = suggest(s.parts, now.loose);
        if (path) {
          const t = Math.min(1, ((s._t / 2.6) % 1) * 1.4) * (path.length - 1), i = Math.min(path.length - 2, Math.floor(t)), a = g.node(path[i]), b = g.node(path[i + 1]), f = Math.min(1, t - i);
          const x = a.x + (b.x - a.x) * f, y = a.y + (b.y - a.y) * f;
          ctx.setLineDash([g.small ? 5 : 9, g.small ? 6 : 10]); line(ctx, "rgba(160,215,255,.9)", g.small ? 3 : 5, ...path.slice(0, i + 1).flatMap(n => [g.node(n).x, g.node(n).y]), x, y); ctx.setLineDash([]);
          disc(ctx, "rgba(255,255,255,.85)", x, y, g.small ? 8 : 14); disc(ctx, "rgba(58,155,240,.9)", x, y, g.small ? 4 : 7);
        }
      }
    }
    // a part was tapped in the tray: these are the places it can go
    if (s._armed) for (const e of EDGES) if (!s.parts.some(q => q.e === e)) {
      const m = mid(g, e), k = (g.small ? 5 : 9) * (s._hover === `edge-${e}` ? 1.5 : 1);
      disc(ctx, "rgba(255,225,74,.28)", m.x, m.y, k * (1.7 + 0.25 * Math.sin(s._t * 5))); line(ctx, "#ffe14a", g.small ? 2 : 3, m.x - k * 0.8, m.y, m.x + k * 0.8, m.y); line(ctx, "#ffe14a", g.small ? 2 : 3, m.x, m.y - k * 0.8, m.x, m.y + k * 0.8);
    }
    // smoke of a shorted battery
    for (const q of s._smoke ?? []) { const m = mid(g, q.e); disc(ctx, `rgba(190,184,200,${0.42 * (1 - q.t)})`, m.x + q.x * g.c * (0.5 + q.t), m.y - g.c * (0.15 + 0.9 * q.t), g.c * (0.06 + 0.16 * q.t + 0.05 * q.r)); }

    if (g.wide) drawCards(ctx, g, s, sol);
    else if (s._sheet && s.task === "mixed" && !s._won.mixed) targetSheet(ctx, g, s);
    if (s._party) fireworks(ctx, g, s._party.t);
    if (!g.wide && !askable(s) && sol.items.some(it => Math.abs(it.flow) > 2e-3)) {
      const text = s.charges === "current" ? "Chiều dòng điện: + về −" : "Electron chạy: − về +", size = g.small ? 10 : 13, y = g.small ? 63 : 144;
      ctx.font = `600 ${size}px ${FONT}`;
      const w = ctx.measureText(text).width + size * 2.4, x = g.w - w - (g.small ? 38 : 60);
      box(ctx, "rgba(24,20,66,.78)", x, y - size * 0.95, w, size * 1.9, size);
      disc(ctx, s.charges === "current" ? "#ffe14a" : "#d8fbff", x + size, y, size * 0.32); txt(ctx, text, x + size * 1.7, y + 0.5, { size, weight: 600, color: "#fff" });
    }
    // mission lamps hang on a cable
    const lamps = buttons(s, g).filter(b => b.kind === "lamp"), y0 = lamps[0].y - lamps[0].r - (g.small ? 3 : 6);
    line(ctx, "#20244a", g.small ? 1.5 : 2.5, lamps[0].x - (g.small ? 12 : 22), y0 - 3, ...lamps.flatMap(b => [b.x, y0]), lamps.at(-1).x + (g.small ? 12 : 22), y0 - 3);
    if (!g.small) txt(ctx, "Nhiệm vụ", (lamps[0].x + lamps.at(-1).x) / 2, 64, { size: 13, weight: 700, color: "#fff", align: "center" });
    if (s.task === "free" && s._seen.series && !s._won.independent) ring(ctx, lamps[1].x, lamps[1].y, lamps[1].r * 1.5, "#ffe14a", beat);
    drawHeader(ctx, s, g);
    for (const b of buttons(s, g)) drawButton(ctx, s, g, b);

    // tray
    const hint = d ? null : wanted(s);
    TRAY.forEach((it, k) => {
      const q = slot(g, k), hover = s._hover === `tray-${it.t}` && !d, armed = s._armed === it.t;
      if (armed || hover) { ctx.strokeStyle = armed ? "#ffe14a" : "rgba(255,255,255,.6)"; ctx.lineWidth = 2; const m = g.small ? 2 : 6; rr(ctx, q.x + m, q.y + (g.small ? 6 : 13), q.w - 2 * m, q.h - (g.small ? 9 : 20), g.small ? 7 : 12); ctx.stroke(); }
      const hop = hint === it.t ? Math.abs(Math.sin(s._t * 3.2)) * (g.small ? 4 : 8) : 0, z = (g.small ? 0.5 : 0.82) * (hover || armed ? 1.1 : 1);
      ctx.save(); ctx.translate(q.cx, q.cy - hop); ctx.scale(z, z); trayIcon(ctx, it.t, s); ctx.restore();
    });

    // the thing in the hand
    if (d?.moved && d.kind === "peg") {
      const pts = d.path.flatMap(n => [g.node(n).x, g.node(n).y]);
      line(ctx, "rgba(12,16,46,.7)", g.small ? 8 : 12, ...pts, d.x, d.y); line(ctx, "#8fd0ff", g.small ? 4.5 : 7, ...pts, d.x, d.y);
      for (const n of d.path) disc(ctx, "#ffe14a", g.node(n).x, g.node(n).y, g.small ? 6 : 9);
      disc(ctx, "#20244a", d.x, d.y, g.small ? 8 : 12); disc(ctx, "#ffd772", d.x, d.y, g.small ? 5 : 8);
    } else if (d?.moved && d.t) {
      if (d.to) {
        const [a, b] = ends(d.to).map(nodeId).map(g.node);
        ctx.globalAlpha = 0.55 + 0.25 * Math.sin(s._t * 8); line(ctx, "#ffe88a", g.c * 0.3, a.x, a.y, b.x, b.y); ctx.globalAlpha = 1;
        for (const q of [a, b]) disc(ctx, "#ffd772", q.x, q.y, g.small ? 7 : 11);
      }
      const it = d.e ? sol.items.find(q => q.e === d.e) : { t: d.t }, h = d.to ? isH(d.to) : true;
      const z = (g.c / 100) * 1.12;
      ctx.save(); ctx.translate(d.x, d.y - g.c * 0.08); ctx.scale(z, z); ctx.shadowColor = "rgba(5,5,30,.55)"; ctx.shadowBlur = 12; ctx.shadowOffsetY = 8;
      body(ctx, { ...it, value: 0 }, { h, s, open: it.on ? 0 : 1, turn: it.flip ? Math.PI : 0, out: 0, L: 0 }); ctx.restore();
    }
    if (s._back) {
      const q = s._back, t = 1 - (1 - q.t) ** 3, z = (g.c / 100) * (1 - 0.4 * t);
      ctx.save(); ctx.translate(q.x + (q.tx - q.x) * t, q.y + (q.ty - q.y) * t); ctx.scale(z, z); body(ctx, { t: q.part }, { h: true, s, open: 1 }); ctx.restore();
    }
  },
});

function trayIcon(ctx, t, s) {
  if (t !== "wire") return body(ctx, { t }, { h: true, s, open: 1, d: t === "bulb" ? -1 : 1 });
  // a reel of cable
  disc(ctx, "#c98d55", 0, 0, 25); disc(ctx, CABLE, 0, 0, 21);
  ctx.strokeStyle = "#1f6fc0"; ctx.lineWidth = 1.6; for (const r of [11, 14.5, 18]) { ctx.beginPath(); ctx.arc(0, 0, r, 0, TAU); ctx.stroke(); }
  disc(ctx, "#e8b27a", 0, 0, 8); disc(ctx, "#7a4a22", 0, 0, 3);
  curve(ctx, CABLE, 5, 18, 12, 32, 22, 36, 2); disc(ctx, "#ffd772", 36, 0, 4);
}
/** Without room for a card, the diagram to build is a sheet over the house; one tap puts it away. */
function targetSheet(ctx, g, s) {
  const w = Math.min(g.area - 40, 420), x = (g.area - w) / 2, y = g.Y(0) + 6, h = g.Y(3) - y + 4;
  ctx.save(); ctx.shadowColor = "rgba(0,0,0,.6)"; ctx.shadowBlur = 18; box(ctx, PAPER, x, y, w, h, 12); ctx.restore();
  txt(ctx, "Lắp đúng sơ đồ này", x + w / 2, y + 20, { size: 15, weight: 700, color: "#33406a", align: "center" });
  fitDiagram(ctx, solve({ parts: TARGET, emf: s.emf, bulbR: s.bulbR }).items.map(it => ({ ...it, level: 0 })), x + 40, y + 56, w - 96, h - 116, { width: 2.2, size: 13 });
  block(ctx, "Chạm để cất sơ đồ rồi bắt đầu lắp. Bấm “Xem đề” để xem lại.", x + w / 2, y + h - 30, w - 24, { size: 12, maxLines: 2, lineH: 15, color: "#64718a", align: "center" });
}
function fireworks(ctx, g, t) {
  const colors = ["#ffd84a", "#ff8fa8", "#8fe3ff", "#b7f58c"];
  for (let k = 0; k < 5; k++) {
    const a = t - k * 0.42;
    if (a < 0 || a > 1.4) continue;
    const x = g.area * (0.14 + 0.18 * k), y = (g.small ? 48 : 104) + (k % 2) * (g.small ? 14 : 34), p = 1 - (1 - a / 1.4) ** 3;
    ctx.globalAlpha = 1 - a / 1.4;
    for (let i = 0; i < 16; i++) { const v = (i / 16) * TAU, r = p * (g.small ? 26 : 62) * (i % 2 ? 1 : 0.62); disc(ctx, colors[(i + k) % 4], x + Math.cos(v) * r, y + Math.sin(v) * r + a * a * 14, g.small ? 1.6 : 3); }
    ctx.globalAlpha = 1;
  }
}
