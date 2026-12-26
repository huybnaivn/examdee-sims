import { mount, fmt, clamp } from "../../kit/v1/kit.js";
import {
  AIR, WATER, MEDIA, LIQUIDS, TORCH, EYE, CHEST, NET, DIVER, PEARL, ROCKS, FIBRE, CORES, RANGE, MISSIONS, MISSION_IDS, TRUE_GUESS, ROWS,
  initialState, sanitize, within, mediumOf, mediumName, refractionAngle, bend, tell, apart,
  chestShot, nextChest, fishAt, sightLine, strike, nextFish, labBend, secretLiquid, swapRoles, flip, measure, reading, canAnswer, answerLiquid, nextLiquid,
  diveShot, fibreLine, fibreBlocked, traceFibre, startMission, missionMet,
} from "./model.js";

const FONT = 'system-ui, -apple-system, "Segoe UI", Roboto, sans-serif';
const TAU = Math.PI * 2;
const LIGHT = "255,232,160";
const COL_I = "#ffd76a"; // angle of incidence
const COL_R = "#74ecff"; // angle of refraction
const COL_BACK = "#d8b6ff"; // reflection
const AMBER = "#ffc24d";
const rad = d => (d * Math.PI) / 180;
const deg = a => (a * 180) / Math.PI;
const rnd = (a, b = 0) => { const v = Math.sin(a * 12.9898 + b * 78.233) * 43758.5453; return v - Math.floor(v); };
const index = n => n.toFixed(2).replace(".", ","); // 1,50 and not 1,5: indices are quoted to two decimals
const ease = t => 1 - (1 - clamp(t, 0, 1)) ** 3;
const sceneOf = s => (s.mission === "liquid" || s.mission === "none" ? "lab" : s.mission);

// ---------- layout ----------
function geo(view, s) {
  const { w, h } = view;
  const small = w < 560 || h < 470;
  const foot = small ? 14 : 22;
  const scene = sceneOf(s);
  const base = { w, h, small, foot, scene, k: small ? 0.62 : 1 };
  if (scene === "lab") {
    const tray = small ? (h < 360 ? 45 : 54) : 92;
    const top = small ? 80 : 98;
    const free = h - foot - tray - top;
    const R = Math.max(50, Math.min(w / 2 - (small ? 20 : 34), free / 2 - (small ? 7 : 12)));
    const O = { x: w / 2, y: top + free / 2 };
    return { ...base, tray, trayY: h - foot - tray, R, O, oy: O.y, u: small ? 0.78 : 1.45, textTo: top - 2 };
  }
  const head = small ? 64 : 90;
  const S = Math.min(w / 4.9, (h - foot - head) / 3.66); // px per metre
  const slack = Math.max(0, h - foot - head - 3.66 * S);
  const oy = h - foot - 2 * S - slack * 0.35; // the water surface
  const ox = (w - 4.9 * S) / 2 + 0.9 * S;
  return { ...base, S, ox, oy, u: S / 100, textTo: oy - 1.66 * S, X: x => ox + x * S, Y: y => oy - y * S, wx: px => (px - ox) / S, wy: py => (oy - py) / S };
}
const at = (g, p) => ({ x: g.X(p.x), y: g.Y(p.y) });

/** Buttons drawn in the scene. Each also exists in the panel. */
function buttons(s, g) {
  const out = [];
  const r = g.small ? 9.5 : 14;
  Object.keys(MISSIONS).forEach((id, i, all) => out.push({ kind: "badge", mission: id, n: i + 1, x: g.w - (g.small ? 7 : 16) - r - (all.length - 1 - i) * (r * 2 + (g.small ? 4 : 8)), y: g.small ? 13 : 22, r }));
  const H = g.small ? 27 : 38;
  const pill = (id, text, x, y, w, more = {}) => out.push({ kind: "pill", id, text, x, y, w, h: H, ...more });
  const left = g.small ? 8 : 18;
  const low = g.h - g.foot - H - (g.small ? 5 : 12);
  const step = H + (g.small ? 5 : 8);
  const met = s._won?.[s.mission] && missionMet(s, s.mission);
  const wide = g.small ? 104 : 168;
  const onward = (another, text) => {
    pill("next", MISSION_IDS.indexOf(s.mission) < MISSION_IDS.length - 1 ? "Nhiệm vụ tiếp" : "Chơi tự do", left, low, wide, { hot: true });
    if (another) pill(another, text, left, low - step, wide);
  };
  if (g.scene === "chest") {
    if (met) onward("next-chest", "Rương khác");
    if (s.guess === "none") for (const p of candidates(s, g) ?? []) out.push({ kind: "path", guess: p.guess, name: p.name, x: p.dot.x, y: p.dot.y, r: g.small ? 12 : 17 });
  }
  if (g.scene === "fish") {
    if (met) onward("next-fish", "Cá khác");
    else {
      pill("cast", s.tool === "lamp" ? "Rọi!" : "Vợt!", left, low, wide, { hot: true });
      const half = (wide - 4) / 2;
      pill("tool-net", "Vợt", left, low - step, half, { tool: "net", on: s.tool !== "lamp" });
      pill("tool-lamp", "Đèn", left + half + 4, low - step, half, { tool: "lamp", on: s.tool === "lamp" });
      if (s.struck) pill("next-fish", "Cá khác", left, low - step * 2, wide);
    }
  }
  if (g.scene === "diver") {
    if (met) onward();
    if (s.guessDive === "none" && !diveShot(s).total) {
      const w = Math.min(g.small ? 172 : 270, g.w - 20);
      const x = g.w - w - (g.small ? 6 : 24);
      const y = g.textTo + (g.small ? 5 : 14);
      pill("dive-always", g.small ? "Luôn còn tia ló ra" : "Lúc nào cũng còn tia ló ra", x, y, w, { guessDive: "always" });
      pill("dive-vanish", g.small ? "Tới lúc nào đó, hết tia ló" : "Tới một góc nào đó, hết tia ló", x, y + step, w, { guessDive: "vanish" });
    }
  }
  if (g.scene === "fibre") {
    if (met) onward();
    else Object.entries(CORES).reverse().forEach(([core, c], i) => pill(`core-${core}`, `${c.label} ${index(c.n)}`, left, low - step * i, g.small ? 100 : 158, { core, on: s.core === core }));
  }
  if (g.scene === "lab") {
    const list = s.mission === "liquid" ? LIQUIDS : MEDIA;
    const cw = Math.min(g.small ? 90 : 150, (g.w - 8) / list.length);
    const x0 = (g.w - cw * list.length) / 2;
    list.forEach((m, i) => out.push({ kind: s.mission === "liquid" ? "bottle" : "token", m, x: x0 + i * cw + 2, y: g.trayY + 3, w: cw - 4, h: g.tray - 6 }));
    if (s.mission === "liquid") {
      const c = notebook(s, g);
      if (s.liquidSolved && g.small) { pill("next", "Nhiệm vụ tiếp", c.x, c.y + c.h + 4, 100, { hot: true }); pill("next-liquid", "Chất khác", c.x + 104, c.y + c.h + 4, 76); }
      else if (s.liquidSolved) {
        pill("next", "Nhiệm vụ tiếp", c.x, c.y + c.h + 5, c.w, { hot: true });
        // under it when there is room above the bottles, beside it on a low stage
        if (c.y + c.h + 5 + 2 * step < g.trayY) pill("next-liquid", "Chất khác", c.x, c.y + c.h + 5 + step, c.w);
        else pill("next-liquid", "Chất khác", c.x + c.w + 8, c.y + c.h + 5, 100);
      }
      else pill("measure", "Ghi số đo", c.x, c.y + c.h + 4, c.w, { hot: !s.measured.length });
    }
  }
  return out;
}
const inButton = (b, p) => (b.r ? Math.hypot(p.x - b.x, p.y - b.y) <= b.r + (b.kind === "path" ? 12 : 6) : p.x >= b.x && p.x <= b.x + b.w && p.y >= b.y && p.y <= b.y + b.h);

/** The card with written-down angles sits in the quarter where no ray passes. */
function notebook(s, g) {
  const w = g.small ? 138 : 226;
  const room = (s.below ? g.O.y - g.textTo : g.trayY - g.O.y) - (g.small ? 48 : 70); // what the button below it leaves
  const row = clamp((room - 7) / (ROWS + 1), 11, g.small ? 14 : 22);
  const h = row * (ROWS + 1) + (g.small ? 7 : 12);
  const x = g.small ? 6 : 16;
  return { x, y: s.below ? g.textTo + 6 : g.O.y + (g.small ? 7 : 22), w, h, row };
}

/** Three ways the beam might go on, for the guess before the lamp is switched on. */
function candidates(s, g) {
  const c = chestShot(s);
  if (c.i < 15) return null;
  const P = { x: g.X(c.entry), y: g.oy };
  const away = deg(Math.asin(Math.min(0.93, WATER * Math.sin(rad(c.i)))));
  const reach = angle => {
    const down = (g.S * c.depth) / Math.cos(rad(angle));
    return Math.min(down, (g.w - 12 - P.x) / Math.sin(rad(angle)));
  };
  return [["straight", "A", c.i, "#ffe08a", 0.52], ["toward", "B", c.r, "#7ff0ff", 0.84], ["away", "C", Math.max(away, c.i + 9), "#ffa9d0", 0.72]].map(([guess, name, angle, color, part]) => {
    const len = reach(angle);
    const go = q => ({ x: P.x + q * Math.sin(rad(angle)), y: P.y + q * Math.cos(rad(angle)) });
    return { guess, name, color, end: go(len), dot: go(len * part), P };
  });
}

// ---------- what the learner does ----------
// A state that arrives from the host is shown as it is and reports nothing.
function wake(s) {
  if (s._won) return;
  s._clock = 0;
  s._won = {};
  s._told = {};
  if (missionMet(s, s.mission)) s._won[s.mission] = true;
  s._atCritical = nearCritical(s);
  s._front = 1;
  s._cast = s.struck ? 1 : 0;
  s._open = 0;
}
/** The boundary the learner is working at, if the scene has one that may be shown. */
function current(s) {
  const scene = sceneOf(s);
  if (scene === "chest") return chestShot(s);
  if (scene === "diver") return diveShot(s);
  if (scene === "lab") return labBend(s);
  return null;
}
const nearCritical = s => { const b = current(s); return !!b && b.critical !== null && Math.abs(b.i - b.critical) <= 0.5; };

function once(s, key) {
  if (s._told[key]) return false;
  s._told[key] = true;
  return true;
}
function finish(s, api) {
  const id = s.mission;
  if (id === "none" || s._won[id] || !missionMet(s, id)) return;
  s._won[id] = true;
  s._party = 0;
  api.emit("mission-done", { mission: MISSION_IDS.indexOf(id) + 1 }, "goal");
}

/** An adjustment is finished (drag ended, slider released, material chosen): report it, then judge. */
function commit(s, api) {
  wake(s);
  s._say = null;
  const scene = sceneOf(s);
  if (scene === "fish" || (scene === "chest" && s.guess === "none")) return;
  if (scene === "fibre") {
    const clear = !fibreBlocked(s);
    api.emit("light-through", { through: clear ? traceFibre(s).through : 0, tilt: s.aimFibre, core: CORES[s.core].n, clear: clear ? 1 : 0 }, "result");
    return finish(s, api);
  }
  const b = current(s);
  // no refracted ray on total internal reflection: the key is left out rather than faked
  api.emit("refraction", { incidence: b.i, ...(b.r !== null && { refraction: b.r }), totalReflection: b.total ? 1 : 0, reflected: b.reflected, n1: b.n1, n2: b.n2 }, "result");
  const near = nearCritical(s);
  if (near && !s._atCritical) api.emit("critical-angle-found", { angle: b.i, critical: b.critical, n1: b.n1, n2: b.n2 }, "goal");
  s._atCritical = near;
  if (b.total && once(s, "total")) api.emit("total-reflection", { angle: b.i, critical: b.critical }, "goal");
  if (scene === "diver" && b.total && s.guessDive !== "none" && !s._judged) {
    s._judged = true;
    const right = s.guessDive === TRUE_GUESS.guessDive;
    if (!b.hit) s._say = [right ? "Em đoán đúng: hết tia ló rồi!" : "Bất ngờ chưa: tia ló biến mất!", `Góc tới vượt góc giới hạn ${fmt(b.critical, 1)}° thì mặt nước phản xạ hết ánh sáng (phản xạ toàn phần). Giờ dùng tấm gương ấy rọi vào viên ngọc!`];
    if (right && once(s, "guessDive")) api.emit("prediction-correct", { mission: 4 }, "goal");
  }
  finish(s, api);
}

function guessPath(s, api) {
  wake(s);
  s._say = null;
  if (s.guess === "none") return;
  s._front = 0; // the light runs into the water
  const right = s.guess === TRUE_GUESS.guess;
  const name = { straight: "A", away: "C" }[s.guess];
  if (!chestShot(s).hit) s._say = [right ? "Em đoán đúng: đường B!" : `Không phải đường ${name}, mà là đường B.`, "Nước chiết quang hơn không khí nên tia sáng gập lại gần pháp tuyến (r < i). Giờ hãy xoay đèn để rọi trúng rương."];
  if (right && once(s, "guess")) api.emit("prediction-correct", { mission: 1 }, "goal");
  commitQuietly(s, api);
}
/** Judge without wiping the verdict that has just been written. */
function commitQuietly(s, api) {
  const say = s._say;
  commit(s, api);
  s._say = say;
}

function cast(s, api) {
  wake(s);
  s.struck = true;
  s._cast = 0;
  s._pull = 0;
  const k = strike(s);
  const v = sightLine(s);
  api.sync();
  api.emit("strike", { tool: k.lamp ? 1 : 0, hit: k.hit ? 1 : 0, off: k.off, depth: v.depth, seenDepth: v.seenDepth }, "result");
  finish(s, api);
}
function writeDown(s, api) {
  wake(s);
  s._say = null;
  if (!measure(s)) {
    s._say = s.measured.includes(s.below ? -s.angle : s.angle) ? ["Góc này em đã ghi rồi.", "Kéo đèn sang góc khác rồi ghi tiếp."] : ["Ở góc này không có số đo để tính.", "Kéo đèn sang góc khác: cần có tia khúc xạ và i khác 0°."];
    return;
  }
  s.liquidAnswer = "none";
  const row = reading(s, s.measured[s.measured.length - 1]);
  api.sync();
  api.emit("measured", { incidence: row.i, refraction: row.r, below: row.below ? 1 : 0 }, "result");
}
function nameLiquid(s, api, value) {
  wake(s);
  s._say = null;
  if (!canAnswer(s)) {
    if (!s.liquidSolved) { s.liquidAnswer = "none"; s._say = ["Đo trước đã, rồi hãy trả lời.", "Kéo đèn tới một góc lớn và bấm Ghi số đo."]; }
    api.sync();
    return;
  }
  const right = answerLiquid(s, value);
  api.sync();
  api.emit("liquid-named", { answer: LIQUIDS.find(l => l.value === value).n, n: secretLiquid(s).n, correct: right ? 1 : 0 }, "result");
  finish(s, api);
}
function open(s, id) {
  wake(s);
  startMission(s, id);
  Object.assign(s, { _say: null, _judged: false, _front: 1, _cast: 0, _pull: 0, _open: 0, _party: null, _drag: null });
  s._atCritical = nearCritical(s);
}

function press(s, api, b) {
  if (b.mission || b.id === "next") {
    open(s, b.mission ?? MISSION_IDS[MISSION_IDS.indexOf(s.mission) + 1] ?? "none");
    api.sync();
    api.emit("param", { key: "mission", value: s.mission }, "param");
  } else if (b.guess) {
    s.guess = b.guess;
    guessPath(s, api);
    api.sync();
    api.emit("param", { key: "guess", value: s.guess }, "param");
  } else if (b.guessDive) {
    s.guessDive = b.guessDive;
    api.sync();
    api.emit("param", { key: "guessDive", value: s.guessDive }, "param");
  } else if (b.tool) {
    pickTool(s, b.tool);
    api.sync();
    api.emit("param", { key: "tool", value: s.tool }, "param");
  } else if (b.core) {
    s.core = b.core;
    commit(s, api);
    api.sync();
    api.emit("param", { key: "core", value: s.core }, "param");
  } else if (b.id === "cast") cast(s, api);
  else if (b.id === "measure") writeDown(s, api);
  else if (b.kind === "bottle") nameLiquid(s, api, b.m.value);
  else another(s, api, b.id);
}
function another(s, api, id) {
  wake(s);
  s._say = null;
  if (id === "next-chest") nextChest(s);
  if (id === "next-fish") { nextFish(s); s._cast = 0; }
  if (id === "next-liquid") nextLiquid(s);
  s._open = 0;
  s._party = null;
  api.sync();
  api.emit("another", { chest: s.chestNo, fish: s.fishNo, liquid: s.liquidNo }, "action");
}
function pickTool(s, tool) {
  s.tool = tool;
  s.struck = false;
  s._cast = 0;
  s._say = null;
}
/** Put a material above or below the surface; the ray's own side is medium 1. */
function pour(s, api, value, upper) {
  const first = upper !== s.below;
  s[first ? "n1" : "n2"] = MEDIA.find(m => m.value === value).n;
  s[first ? "medium1" : "medium2"] = value;
  api.sync();
  api.emit("param", { key: first ? "medium1" : "medium2", value }, "param");
  commit(s, api);
}

// where the torch points when the pointer is at p
const angleTo = (from, p, down) => deg(Math.atan2(p.x - from.x, down ? from.y - p.y : p.y - from.y));
function aim(s, g, p) {
  const q = g.X && { x: g.wx(p.x), y: g.wy(p.y) };
  if (g.scene === "chest" || g.scene === "fish") {
    const from = g.scene === "chest" ? TORCH : EYE;
    if (Math.hypot(q.x - from.x, q.y - from.y) < 0.15) return;
    const key = g.scene === "chest" ? "aimChest" : "aimFish";
    s[key] = within(clamp(angleTo(from, q, true), 0, 90), RANGE[key]);
    if (g.scene === "fish" && s.struck) { s.struck = false; s._cast = 0; }
  } else if (g.scene === "diver") {
    if (Math.hypot(q.x - DIVER.x, q.y - DIVER.y) < 0.15) return;
    s.aimDive = within(clamp(angleTo(DIVER, q, false), 0, 90), RANGE.aimDive);
  } else if (g.scene === "fibre") {
    const t = fibreLine(s).frame(0).t;
    const d = { x: FIBRE.from.x - q.x, y: FIBRE.from.y - q.y };
    if (Math.hypot(d.x, d.y) < 0.08) return;
    s.aimFibre = within(deg(Math.atan2(t.x * d.y - t.y * d.x, t.x * d.x + t.y * d.y)), RANGE.aimFibre);
  } else {
    const dy = p.y - g.O.y;
    if (Math.abs(dy) > 5 && dy > 0 !== s.below) s.mission === "none" ? flip(s) : (s.below = !s.below);
    s.angle = within(deg(Math.atan2(Math.max(0, g.O.x - p.x), Math.abs(dy))), RANGE.angle);
  }
}
/** What a press at p takes hold of: "torch", "bend", or nothing. */
function grab(s, g, p) {
  if (g.scene === "lab") return p.x < g.O.x + 12 && Math.hypot(p.x - g.O.x, p.y - g.O.y) < g.R + 44 && p.y > g.textTo && p.y < g.trayY ? "torch" : null;
  if (g.scene === "fibre") {
    const m = at(g, fibreLine(s).m);
    if (Math.hypot(p.x - m.x, p.y - m.y) < (g.small ? 26 : 30)) return "bend";
    const a = at(g, FIBRE.from);
    return Math.hypot(p.x - a.x, p.y - a.y) < Math.max(46, 0.62 * g.S) ? "torch" : null;
  }
  if (p.y < g.textTo) return null;
  if (g.scene === "diver") return p.x > g.X(DIVER.x) - 26 && p.y < g.Y(DIVER.y) + 26 ? "torch" : null;
  // before the guess a tap in the water is a tap at a letter, not at the beam
  if (g.scene === "chest" && s.guess === "none" && p.y > g.oy + 26) return null;
  const from = at(g, g.scene === "chest" ? TORCH : EYE);
  return p.x > from.x - 22 && p.y > from.y - 24 ? "torch" : null;
}

// ---------- drawing tools ----------
const oval = (ctx, x, y, a, b, rot = 0) => { ctx.beginPath(); ctx.ellipse(x, y, Math.max(0, a), Math.max(0, b), rot, 0, TAU); ctx.fill(); };
const box = (ctx, x, y, w, h, r) => { ctx.beginPath(); ctx.roundRect(x, y, w, h, r); };
const poly = (ctx, pts) => { ctx.beginPath(); pts.forEach(([x, y], i) => (i ? ctx.lineTo(x, y) : ctx.moveTo(x, y))); ctx.closePath(); };
const down = (ctx, y0, y1, ...stops) => { const g = ctx.createLinearGradient(0, y0, 0, y1); stops.forEach((c, i) => g.addColorStop(i / (stops.length - 1), c)); return g; };
const glow = (ctx, x, y, r, color, alpha) => {
  const g = ctx.createRadialGradient(x, y, 0, x, y, r);
  g.addColorStop(0, `rgba(${color},${alpha})`); g.addColorStop(0.35, `rgba(${color},${alpha * 0.4})`); g.addColorStop(1, `rgba(${color},0)`);
  ctx.fillStyle = g; ctx.fillRect(x - r, y - r, r * 2, r * 2);
};
const line = (ctx, color, width, ...p) => {
  ctx.strokeStyle = color; ctx.lineWidth = width; ctx.lineCap = "round"; ctx.lineJoin = "round";
  ctx.beginPath(); ctx.moveTo(p[0], p[1]);
  if (p.length === 6) ctx.quadraticCurveTo(...p.slice(2)); else for (let i = 2; i < p.length; i += 2) ctx.lineTo(p[i], p[i + 1]);
  ctx.stroke();
};
const dashed = (ctx, color, width, dash, a, b, shift = 0) => { ctx.save(); ctx.setLineDash(dash); ctx.lineDashOffset = shift; line(ctx, color, width, a.x, a.y, b.x, b.y); ctx.restore(); };
function txt(ctx, text, x, y, { size = 13, weight = 400, color = "#fff", align = "left", halo } = {}) {
  ctx.font = `${weight} ${size}px ${FONT}`; ctx.textAlign = align; ctx.textBaseline = "middle";
  if (halo) { ctx.strokeStyle = halo; ctx.lineWidth = Math.max(3, size * 0.3); ctx.lineJoin = "round"; ctx.strokeText(text, x, y); }
  ctx.fillStyle = color; ctx.fillText(text, x, y);
}
const widthOf = (ctx, text, size, weight) => { ctx.font = `${weight} ${size}px ${FONT}`; return ctx.measureText(text).width; };
const fitted = (ctx, text, x, y, maxW, o) => txt(ctx, text, x, y, { ...o, size: o.size * Math.min(1, maxW / widthOf(ctx, text, o.size, o.weight ?? 400)) });
function wrap(ctx, text, maxW, size, weight) {
  ctx.font = `${weight} ${size}px ${FONT}`;
  const lines = [""];
  for (const word of text.split(" ")) {
    const next = lines[lines.length - 1] ? `${lines[lines.length - 1]} ${word}` : word;
    if (ctx.measureText(next).width > maxW && lines[lines.length - 1]) lines.push(word); else lines[lines.length - 1] = next;
  }
  return lines;
}
const HALO = "rgba(4,22,34,.85)";

/** Text kept clear of both sides of the stage. */
function tag(ctx, g, text, x, y, color, { size = g.small ? 10.5 : 13, weight = 600, align = "left" } = {}) {
  const w = widthOf(ctx, text, size, weight);
  const x0 = clamp(align === "center" ? x - w / 2 : align === "right" ? x - w : x, 5, g.w - w - 5);
  txt(ctx, text, x0, y, { size, weight, color, halo: HALO });
}
function chip(ctx, g, text, x, y, color) {
  const size = g.small ? 12 : 15;
  const w = widthOf(ctx, text, size, 700) + (g.small ? 10 : 16);
  const h = g.small ? 19 : 26;
  const x0 = clamp(x - w / 2, 3, g.w - w - 3);
  ctx.fillStyle = "rgba(4,24,38,.86)"; box(ctx, x0, y - h / 2, w, h, h / 2); ctx.fill();
  ctx.strokeStyle = color; ctx.lineWidth = 1.5; ctx.stroke();
  txt(ctx, text, x0 + w / 2, y + 0.5, { size, weight: 700, color, align: "center" });
}

/** A ray of light. Its brightness grows with the power it carries. */
function beam(ctx, g, a, b, power, { fade = 0, wide = 1, clock = 0, marks = true } = {}) {
  const len = Math.hypot(b.x - a.x, b.y - a.y);
  if (power < 0.0005 || len < 1) return;
  const v = 0.1 + 0.9 * Math.sqrt(clamp(power, 0, 1));
  const k = g.k * wide;
  ctx.save();
  ctx.globalCompositeOperation = "lighter";
  ctx.lineCap = "round";
  for (const [width, alpha] of [[26, 0.07], [13, 0.15], [5.5, 0.45], [2.2, 0.95]]) {
    if (fade) {
      const p = ctx.createLinearGradient(a.x, a.y, b.x, b.y);
      p.addColorStop(0, `rgba(${LIGHT},${alpha * v})`); p.addColorStop(1 - fade, `rgba(${LIGHT},${alpha * v})`); p.addColorStop(1, `rgba(${LIGHT},0)`);
      ctx.strokeStyle = p;
    } else ctx.strokeStyle = `rgba(${LIGHT},${alpha * v})`;
    ctx.lineWidth = width * k;
    ctx.beginPath(); ctx.moveTo(a.x, a.y); ctx.lineTo(b.x, b.y); ctx.stroke();
  }
  ctx.restore();
  if (!marks) return;
  // arrowheads travel along the ray, so its direction is never in doubt
  const gap = 92 * g.k;
  const [ux, uy] = [(b.x - a.x) / len, (b.y - a.y) / len];
  const z = 7.5 * g.k + 1.5;
  ctx.save();
  ctx.fillStyle = "#fffdf0"; ctx.strokeStyle = "rgba(120,70,0,.55)"; ctx.lineWidth = 1;
  for (let q = ((clock * 46 * g.k) % gap) + gap * 0.18; q < len - z; q += gap) {
    ctx.globalAlpha = clamp(v * 1.1, 0.25, 1) * Math.min(1, q / 18, (len - q) / 18);
    const [x, y] = [a.x + ux * q, a.y + uy * q];
    poly(ctx, [[x + ux * z, y + uy * z], [x - ux * z * 0.7 - uy * z * 0.72, y - uy * z * 0.7 + ux * z * 0.72], [x - ux * z * 0.25, y - uy * z * 0.25], [x - ux * z * 0.7 + uy * z * 0.72, y - uy * z * 0.7 - ux * z * 0.72]]);
    ctx.fill(); ctx.stroke();
  }
  ctx.restore();
}

/**
 * The normal at P, the arcs and the numbers. `up`: the light comes from above, always from the left.
 * What is drawn uses the same angles as the numbers. `reverse`: the same picture with the light
 * travelling the other way, so the names i and r change places.
 */
function angles(ctx, g, P, b, { up = true, back = true, rAcross = false, r = b.r, showR = true, reverse = false, len } = {}) {
  const v = up ? -1 : 1; // canvas direction of the side the light comes from
  const ar = g.small ? 30 : 54;
  const n = len ?? (g.small ? 58 : 122);
  dashed(ctx, "rgba(255,255,255,.75)", 1.5, [6, 5], { x: P.x, y: P.y - n }, { x: P.x, y: P.y + n });
  ctx.strokeStyle = "rgba(255,255,255,.7)"; ctx.lineWidth = 1.2; const q = g.small ? 6 : 10;
  ctx.beginPath(); ctx.moveTo(P.x - q, P.y); ctx.lineTo(P.x - q, P.y - q); ctx.lineTo(P.x, P.y - q); ctx.stroke();
  const arc = (side, dir, angle, radius, color) => { // from the normal towards the ray
    const a0 = dir < 0 ? -Math.PI / 2 : Math.PI / 2;
    const a1 = a0 + side * -dir * rad(angle);
    ctx.beginPath(); ctx.moveTo(P.x, P.y); ctx.arc(P.x, P.y, radius, Math.min(a0, a1), Math.max(a0, a1)); ctx.closePath();
    ctx.globalAlpha = 0.2; ctx.fillStyle = color; ctx.fill(); ctx.globalAlpha = 1;
    ctx.beginPath(); ctx.arc(P.x, P.y, radius, Math.min(a0, a1), Math.max(a0, a1));
    ctx.strokeStyle = color; ctx.lineWidth = g.small ? 2 : 3; ctx.stroke();
  };
  const [nameI, colI, nameR, colR] = reverse ? ["r", COL_R, "i", COL_I] : ["i", COL_I, "r", COL_R];
  arc(-1, v, b.i, ar, colI);
  if (back) arc(1, v, b.i, ar * 0.82, COL_BACK);
  if (showR && r !== null) arc(1, -v, r, ar, colR);
  // numbers: under the ray, close to the surface; for very flat rays between the ray and the normal
  const ch = g.small ? 19 : 26;
  const put = (text, side, dir, angle, color) => {
    const w = widthOf(ctx, text, g.small ? 12 : 15, 700) + (g.small ? 10 : 16);
    const t = Math.tan(rad(angle));
    const gap = g.small ? 6 : 10;
    if (t > (g.small ? 2.6 : 3)) return chip(ctx, g, text, P.x + side * (gap + w / 2), P.y + dir * ((w + gap * 2) / t + ch / 2 + (g.small ? 5 : 9)), color);
    chip(ctx, g, text, P.x + side * ((ch + 6) * t + gap + w / 2), P.y + dir * (ch / 2 + 4), color);
  };
  put(`${nameI} = ${fmt(b.i, 1)}°`, -1, v, b.i, colI);
  if (back) put(`i′ = ${fmt(b.i, 1)}°`, 1, v, b.i, COL_BACK);
  if (showR && r !== null) rAcross ? put(`${nameR} = ${fmt(r, 1)}°`, -1, -v, 0, colR) : put(`${nameR} = ${fmt(r, 1)}°`, 1, -v, r, colR);
}

/** The ring the learner takes hold of. */
function knob(ctx, x, y, r, clock, turn = 0) {
  ctx.save(); ctx.translate(x, y);
  ctx.strokeStyle = `rgba(255,226,150,${0.35 + 0.25 * Math.sin(clock * 3.2)})`; ctx.lineWidth = 2;
  ctx.beginPath(); ctx.arc(0, 0, r + 4 + 1.6 * Math.sin(clock * 3.2), 0, TAU); ctx.stroke();
  ctx.fillStyle = "rgba(6,30,46,.88)"; ctx.beginPath(); ctx.arc(0, 0, r, 0, TAU); ctx.fill();
  ctx.strokeStyle = AMBER; ctx.lineWidth = 2; ctx.stroke();
  ctx.rotate(turn); ctx.fillStyle = "#fff";
  for (const k of turn === "all" ? [] : [-1, 1]) { poly(ctx, [[k * r * 0.72, 0], [k * r * 0.24, -r * 0.42], [k * r * 0.24, r * 0.42]]); ctx.fill(); }
  ctx.restore();
}

// ---------- scenery (drawn once per size and scene, then reused) ----------
let backdrop = { key: "", canvas: null };
function scenery(ctx, g, s) {
  const lab = g.scene === "lab";
  const bed = g.scene === "chest" ? within(s.depth, RANGE.depth) : 1.9;
  const upper = s.below ? s.n2 : s.n1;
  const lower = s.below ? s.n1 : s.n2;
  const mats = lab ? (s.mission === "liquid" ? ["air", `?${s.liquidSolved ? secretLiquid(s).value : ""}`] : [upper, lower]) : [];
  const dpr = window.devicePixelRatio || 1;
  const key = [g.w, g.h, dpr, g.scene, bed, mats].join("|");
  if (key !== backdrop.key) {
    const canvas = backdrop.canvas ?? document.createElement("canvas");
    canvas.width = Math.round(g.w * dpr); canvas.height = Math.round(g.h * dpr);
    const c = canvas.getContext("2d");
    c.setTransform(dpr, 0, 0, dpr, 0, 0);
    sky(c, g);
    if (lab) labMedia(c, g, s, mats); else { water(c, g, g.oy, g.h); floor(c, g, bed); jetty(c, g); if (g.scene === "diver") cave(c, g); if (g.scene === "fibre") den(c, g); }
    backdrop = { key, canvas };
  }
  ctx.drawImage(backdrop.canvas, 0, 0, g.w, g.h);
}

function sky(c, g) {
  const m = g.S ?? g.R / 1.25;
  const Y = y => g.oy - y * m;
  c.fillStyle = down(c, 0, g.oy, "#04121f", "#072a3f", "#0e4a5c", "#2b7f80"); c.fillRect(0, 0, g.w, g.oy + 1);
  for (let i = 0; i < 90; i++) {
    c.fillStyle = `rgba(235,250,255,${0.2 + rnd(i, 3) * 0.6})`;
    const z = (0.5 + rnd(i, 4) * 0.9) * (g.small ? 0.8 : 1.15);
    oval(c, rnd(i, 1) * g.w, rnd(i, 2) * g.oy * 0.72, z, z);
  }
  // the moon
  const M = { x: g.w * (g.scene === "lab" ? 0.87 : 0.84), y: Y(1.22), r: 0.17 * m };
  glow(c, M.x, M.y, M.r * 5.5, "255,244,205", 0.42);
  c.fillStyle = "#fff3cf"; oval(c, M.x, M.y, M.r, M.r);
  c.fillStyle = "rgba(196,172,120,.32)";
  for (const [x, y, r] of [[-0.35, -0.25, 0.24], [0.3, 0.1, 0.17], [-0.1, 0.45, 0.2], [0.42, -0.45, 0.11]]) oval(c, M.x + x * M.r, M.y + y * M.r, r * M.r, r * M.r);
  // hills, then the far bank with areca palms, bamboo and a stilt house
  c.fillStyle = "#0f4552"; c.beginPath(); c.moveTo(0, Y(0.55)); for (let i = 0; i <= 24; i++) c.lineTo((i / 24) * g.w, Y(0.52 + 0.24 * Math.sin(i * 0.52 + 1) * Math.sin(i * 0.21 + 0.4))); c.lineTo(g.w, g.oy); c.lineTo(0, g.oy); c.fill();
  c.fillStyle = "#0a333f"; c.beginPath(); c.moveTo(0, Y(0.3)); for (let i = 0; i <= 60; i++) c.lineTo((i / 60) * g.w, Y(0.33 + 0.07 * Math.sin(i * 0.9) + 0.05 * rnd(i, 8))); c.lineTo(g.w, g.oy); c.lineTo(0, g.oy); c.fill();
  c.strokeStyle = c.fillStyle = "#08293a"; c.lineCap = "round";
  for (const [fx, tall] of [[0.3, 0.72], [0.345, 0.55], [0.6, 0.62], [0.96, 0.66]]) {
    const x = fx * g.w, top = Y(0.24 + tall * 0.72);
    c.lineWidth = 0.022 * m; c.beginPath(); c.moveTo(x, Y(0.2)); c.quadraticCurveTo(x + 0.03 * m, (top + Y(0.2)) / 2, x, top); c.stroke();
    c.lineWidth = 0.03 * m;
    for (let k = 0; k < 7; k++) { const a = Math.PI * (1.02 + k * 0.16); c.beginPath(); c.moveTo(x, top); c.quadraticCurveTo(x + Math.cos(a) * 0.12 * m, top + Math.sin(a) * 0.13 * m, x + Math.cos(a) * 0.23 * m, top + Math.sin(a) * 0.1 * m + 0.07 * m); c.stroke(); }
  }
  const hx = g.w * 0.7;
  c.fillStyle = "#072433"; c.fillRect(hx - 0.17 * m, Y(0.52), 0.34 * m, 0.17 * m);
  poly(c, [[hx - 0.25 * m, Y(0.51)], [hx - 0.13 * m, Y(0.68)], [hx + 0.13 * m, Y(0.68)], [hx + 0.25 * m, Y(0.51)]]); c.fill();
  for (const k of [-0.13, 0, 0.13]) c.fillRect(hx + k * m, Y(0.36), 0.02 * m, 0.16 * m);
  glow(c, hx, Y(0.44), 0.3 * m, "255,190,90", 0.4);
  c.fillStyle = "#ffd27a"; c.fillRect(hx - 0.1 * m, Y(0.48), 0.07 * m, 0.08 * m); c.fillRect(hx + 0.03 * m, Y(0.48), 0.07 * m, 0.08 * m);
  // the pond seen from a little above, behind the cut
  const far = Y(0.2);
  c.fillStyle = down(c, far, g.oy, "#2d8f90", "#1b7079"); c.fillRect(0, far, g.w, g.oy - far);
  c.fillStyle = "rgba(255,240,190,.5)";
  for (let i = 0; i < 26; i++) { const y = far + (g.oy - far) * rnd(i, 5), z = 0.4 + (y - far) / (g.oy - far); c.fillRect(M.x + (rnd(i, 6) - 0.5) * M.r * 2.6 * z, y, M.r * 0.5 * z, 1.1); }
  c.fillStyle = "rgba(255,200,110,.45)"; for (let i = 0; i < 9; i++) c.fillRect(hx + (rnd(i, 7) - 0.5) * 0.2 * m, far + 2 + i * 1.6 * (m / 100), 0.09 * m, 1);
  for (const [fx, y, z, flower] of [[0.4, 0.07, 1, 0], [0.47, 0.13, 0.7, 1], [0.79, 0.06, 1.1, 1], [0.9, 0.11, 0.85, 0], [0.97, 0.05, 1.1, 1], [0.55, 0.05, 0.9, 0]]) {
    const x = fx * g.w, py = Y(y);
    c.fillStyle = "#2f8a5b"; oval(c, x, py, 0.13 * m * z, 0.032 * m * z); c.fillStyle = "#4fae72"; oval(c, x - 0.01 * m, py - 0.006 * m, 0.1 * m * z, 0.021 * m * z);
    if (!flower) continue;
    for (const a of [-1.05, -0.55, 0, 0.55, 1.05]) { c.fillStyle = Math.abs(a) > 0.8 ? "#d9689a" : a ? "#f08bb4" : "#ffc3d8"; c.save(); c.translate(x + 0.05 * m, py - 0.015 * m); c.rotate(a); oval(c, 0, -0.045 * m * z, 0.021 * m * z, 0.05 * m * z); c.restore(); }
  }
}

function water(c, g, y0, y1) {
  c.fillStyle = down(c, y0, y1, "#1b8288", "#0f5a6b", "#0a3b50", "#062436"); c.fillRect(0, y0, g.w, y1 - y0);
  c.save(); c.beginPath(); c.rect(0, y0, g.w, y1 - y0); c.clip(); c.globalCompositeOperation = "lighter";
  for (let i = 0; i < 7; i++) { // moonlight, bent towards the normal as well
    const x = g.w * (0.2 + i * 0.13 + rnd(i, 2) * 0.05), a = (y1 - y0) * 0.36, z = g.w * (0.02 + rnd(i, 3) * 0.03);
    c.fillStyle = down(c, y0, y1, "rgba(190,240,230,.10)", "rgba(190,240,230,0)");
    poly(c, [[x, y0], [x + z, y0], [x + z * 1.7 - a, y1], [x - z * 0.4 - a, y1]]); c.fill();
  }
  c.restore();
  c.fillStyle = "rgba(220,255,250,.16)"; for (let i = 0; i < 70; i++) oval(c, rnd(i, 11) * g.w, y0 + rnd(i, 12) * (y1 - y0), 0.5 + rnd(i, 13), 0.5 + rnd(i, 13));
}

function floor(c, g, bed) {
  const { S } = g;
  const y0 = g.Y(-bed);
  c.fillStyle = "#0c4a55"; c.beginPath(); c.moveTo(0, y0 - 0.12 * S); for (let i = 0; i <= 30; i++) c.lineTo((i / 30) * g.w, y0 - S * (0.1 + 0.07 * Math.sin(i * 0.7 + 2))); c.lineTo(g.w, g.h); c.lineTo(0, g.h); c.fill();
  c.fillStyle = down(c, y0, g.h, "#a08c63", "#6b6148", "#3e4437"); c.fillRect(0, y0, g.w, g.h - y0);
  c.strokeStyle = "rgba(255,240,190,.45)"; c.lineWidth = 1.5; c.beginPath(); c.moveTo(0, y0 + 0.7); c.lineTo(g.w, y0 + 0.7); c.stroke();
  for (let i = 0; i < 46; i++) {
    c.fillStyle = ["#7f7a63", "#b6a77d", "#5f6a5f", "#8f8a78"][i % 4];
    const z = S * (0.008 + rnd(i, 21) * 0.018);
    oval(c, rnd(i, 22) * g.w, y0 + 3 + rnd(i, 23) * (g.h - y0), z * 1.5, z);
  }
}

function jetty(c, g) {
  const { S } = g;
  const [x1, y, t] = [g.X(0), g.Y(0.3), 0.075 * S];
  for (const x of [-0.12, -0.78, -1.7, -2.6]) { // posts, paler above the water
    c.fillStyle = "#6a4b32"; c.fillRect(g.X(x), y, 0.085 * S, g.oy - y); c.fillStyle = "#2c4a4a"; c.fillRect(g.X(x), g.oy, 0.085 * S, g.Y(-1.9) - g.oy);
    c.fillStyle = "rgba(255,220,160,.22)"; c.fillRect(g.X(x), y, 0.02 * S, g.oy - y);
  }
  c.fillStyle = "#8a6341"; poly(c, [[0, y - 0.09 * S], [x1 - 0.06 * S, y - 0.09 * S], [x1, y], [0, y]]); c.fill();
  c.strokeStyle = "rgba(50,28,14,.6)"; c.lineWidth = 1; for (let x = x1 - 0.13 * S; x > -10; x -= 0.13 * S) { c.beginPath(); c.moveTo(x, y); c.lineTo(x - 0.05 * S, y - 0.09 * S); c.stroke(); }
  c.fillStyle = down(c, y, y + t, "#a97c50", "#5e4029"); c.fillRect(0, y, x1, t);
}

const rockFill = (c, g, pts) => {
  const P = pts.map(([x, y]) => [g.X(x), g.Y(y)]);
  const top = Math.min(...P.map(p => p[1]));
  c.fillStyle = down(c, top, top + 1.4 * g.S, "#5d7f7c", "#33565c", "#1a3841"); poly(c, P); c.fill();
  c.strokeStyle = "rgba(170,225,205,.5)"; c.lineWidth = g.small ? 1.4 : 2.2; c.lineJoin = "round"; c.stroke();
};
function cave(c, g) {
  c.fillStyle = "rgba(2,14,22,.72)"; c.beginPath(); c.moveTo(g.X(3.3), g.Y(-1.0)); c.quadraticCurveTo(g.X(3.36), g.Y(-1.6), g.X(3.25), g.Y(-1.9)); c.lineTo(g.w, g.Y(-1.9)); c.lineTo(g.w, g.Y(-0.95)); c.closePath(); c.fill();
  for (const rock of ROCKS) rockFill(c, g, rock.map(([x, y]) => [x > 4 ? Math.max(x, g.wx(g.w) + 0.2) : x, y]));
  c.save(); poly(c, ROCKS[1].map(([x, y]) => [g.X(x), g.Y(y)])); c.clip();
  c.fillStyle = "rgba(110,190,130,.5)"; for (let i = 0; i < 9; i++) oval(c, g.X(3.25 + i * 0.13), g.Y(-0.66 + 0.02 * i), 0.09 * g.S, 0.05 * g.S);
  c.restore();
}
function den(c, g) {
  const { S } = g;
  const { rock } = FIBRE;
  const [x, y, r] = [g.X(rock.x), g.Y(rock.y), rock.r * S];
  c.save(); c.beginPath(); c.rect(0, 0, g.w, g.Y(-1.92)); c.clip();
  const f = c.createRadialGradient(x - r * 0.35, y - r * 0.55, r * 0.1, x, y, r * 1.05);
  f.addColorStop(0, "#7fa09a"); f.addColorStop(0.55, "#41666a"); f.addColorStop(1, "#1d3c46");
  c.fillStyle = f; c.beginPath(); c.arc(x, y, r, 0, TAU); c.fill();
  c.strokeStyle = "rgba(180,230,210,.5)"; c.lineWidth = 2; c.stroke();
  c.strokeStyle = "rgba(10,34,42,.45)"; c.lineWidth = 1.6;
  for (const [a, b, q] of [[-0.6, -0.2, 0.3], [0.1, -0.5, 0.35], [0.35, 0.05, 0.28], [-0.35, 0.3, 0.3]]) { c.beginPath(); c.moveTo(x + a * r, y + b * r); c.lineTo(x + (a + q * 0.6) * r, y + (b + q * 0.3) * r); c.lineTo(x + (a + q) * r, y + (b + q) * r); c.stroke(); }
  c.fillStyle = "rgba(110,190,130,.55)"; for (let i = 0; i < 11; i++) { const a = -2.5 + i * 0.19; oval(c, x + Math.cos(a) * r * 0.97, y + Math.sin(a) * r * 0.97, 0.075 * S, 0.035 * S, a + Math.PI / 2); }
  c.restore();
  // the turtle's den
  c.fillStyle = "rgba(2,12,20,.85)"; c.beginPath(); c.ellipse(g.X(3.74), g.Y(-1.9), 0.5 * S, 0.74 * S, 0, Math.PI, TAU); c.fill();
  for (let i = 0; i < 9; i++) {
    const a = Math.PI + 0.62 + (i / 8) * (Math.PI - 0.62), p = { x: g.X(3.74) + Math.cos(a) * 0.52 * S, y: g.Y(-1.9) + Math.sin(a) * 0.76 * S };
    c.fillStyle = down(c, p.y - 0.12 * S, p.y + 0.12 * S, "#7d9a94", "#2e525a"); oval(c, p.x, p.y, 0.13 * S, 0.1 * S, a + Math.PI / 2);
  }
}

// ---------- the media of the lab ----------
const LOOK = { ice: ["#cfeef8", "#8cc7de"], oil: ["#e3b13c", "#a8741d"], glass: ["#8fd8cf", "#4a9aa0"], diamond: ["#c9dcff", "#7e98dc"], custom: ["#8fb98a", "#4f8160"], ethanol: ["#a9c8e8", "#6d93bd"], brine: ["#bcd3c8", "#7b9b90"], syrup: ["#d99a5a", "#96602c"], cinnamon: ["#c4633a", "#7f3318"], "?": ["#8a5fd0", "#3f2378"] };
function medium(c, x, y, w, h, value, lower) {
  if (value === "air") { if (lower) { c.fillStyle = down(c, y, y + h, "#1a4a5a", "#0b2a3a"); c.fillRect(x, y, w, h); } return; }
  c.save(); c.beginPath(); c.rect(x, y, w, h); c.clip();
  if (value === "water") water(c, { w }, y, y + h);
  else {
    const [a, b] = LOOK[value] ?? LOOK.custom;
    c.fillStyle = "#0b3242"; c.fillRect(x, y, w, h);
    c.globalAlpha = 0.62; c.fillStyle = down(c, y, y + h, a, b); c.fillRect(x, y, w, h); c.globalAlpha = 1;
    c.strokeStyle = "rgba(255,255,255,.2)"; c.fillStyle = "rgba(255,255,255,.10)"; c.lineWidth = 1.5;
    const m = Math.max(w, 200);
    if (value === "glass") for (const q of [0.08, 0.17, 0.62]) { poly(c, [[x + q * m, y], [x + (q + 0.05) * m, y], [x + (q + 0.05) * m - h * 0.5, y + h], [x + q * m - h * 0.5, y + h]]); c.fill(); }
    if (value === "diamond") for (let i = -1; i < 9; i++) { const q = x + (i * m) / 8; c.beginPath(); c.moveTo(q, y); c.lineTo(q + m / 16, y + h); c.lineTo(q + m / 8, y); c.stroke(); if (i % 3 === 0) { poly(c, [[q, y], [q + m / 16, y + h], [q + m / 8, y]]); c.fill(); } }
    if (value === "ice") for (let i = 0; i < 12; i++) { const p = [x + rnd(i, 1) * w, y + rnd(i, 2) * h]; c.beginPath(); c.moveTo(...p); for (let k = 1; k < 4; k++) c.lineTo(p[0] + k * 16 * (rnd(i, k) - 0.3), p[1] + k * 13 * (rnd(k, i) - 0.4)); c.stroke(); oval(c, p[0] + 22, p[1], 2, 2); }
    if (["oil", "syrup", "cinnamon", "ethanol", "brine", "custom", "?"].includes(value)) for (let i = 0; i < 16; i++) oval(c, x + rnd(i, 4) * w, y + rnd(i, 5) * h, 2 + rnd(i, 6) * 6, 2 + rnd(i, 6) * 6);
    if (value === "?") for (let i = 0; i < 9; i++) txt(c, "?", x + (0.06 + rnd(i, 8)) * w, y + (0.12 + rnd(i, 9) * 0.8) * h, { size: 18 + rnd(i, 7) * 22, weight: 800, color: "rgba(255,255,255,.10)", align: "center" });
  }
  c.restore();
}
function labMedia(c, g, s, mats) {
  const name = v => (typeof v === "number" ? mediumOf(v) : v[0] === "?" ? v.slice(1) || "?" : v);
  medium(c, 0, 0, g.w, g.O.y, name(mats[0]), false);
  medium(c, 0, g.O.y, g.w, g.h - g.O.y, name(mats[1]), true);
  // the round measuring dial: 0° is the normal
  const { O, R } = g;
  c.fillStyle = "rgba(3,20,32,.30)"; c.beginPath(); c.arc(O.x, O.y, R, 0, TAU); c.fill();
  c.strokeStyle = "rgba(255,255,255,.55)"; c.lineWidth = 1.5; c.stroke();
  for (let d = 0; d < 360; d += g.small ? 10 : 5) {
    const a = rad(d), long = d % 30 === 0 ? 0.075 : d % 10 === 0 ? 0.05 : 0.028;
    c.strokeStyle = `rgba(255,255,255,${d % 10 === 0 ? 0.75 : 0.4})`; c.lineWidth = d % 30 === 0 ? 2 : 1;
    c.beginPath(); c.moveTo(O.x + R * Math.sin(a), O.y - R * Math.cos(a)); c.lineTo(O.x + R * (1 - long) * Math.sin(a), O.y - R * (1 - long) * Math.cos(a)); c.stroke();
    if (d % 30 === 0 && d % 180 !== 90) {
      const v = Math.min(d % 180, 180 - (d % 180));
      txt(c, `${v}°`, O.x + R * (g.small ? 0.84 : 0.87) * Math.sin(a) + (v ? 0 : g.small ? 12 : 17), O.y - R * (g.small ? 0.84 : 0.87) * Math.cos(a), { size: g.small ? 9 : 12, weight: 600, color: "rgba(255,255,255,.85)", align: "center" });
    }
  }
}

// ---------- characters and things; origin as noted, 1 unit = 1 cm ----------
/** Na on the jetty, looking right. Origin between her feet; `hand` in the same units. */
function drawNa(ctx, { hand, hand2, mood = "calm", clock = 0, lamp = false }) {
  const blink = Math.sin(clock * 0.9) > 0.985;
  const arm = (h, x, y, col) => { line(ctx, col, 9.5, x, y, (x + h[0]) / 2 - 2, (y + h[1]) / 2 + 7, h[0] - 3, h[1] + 1); ctx.fillStyle = "#f3c39b"; oval(ctx, h[0], h[1], 5, 4.6); };
  arm(hand2 ?? [16, -52], 3, -84, "#c93f2b");
  ctx.fillStyle = "#2b4a86"; box(ctx, -11, -44, 11, 34, 4); ctx.fill(); box(ctx, 1, -44, 11, 34, 4); ctx.fill();
  ctx.fillStyle = "#ffc93c"; box(ctx, -13, -16, 14, 16, [4, 4, 5, 3]); ctx.fill(); box(ctx, 0, -16, 17, 16, [4, 7, 6, 3]); ctx.fill();
  ctx.fillStyle = "#c98f12"; ctx.fillRect(-13, -3, 14, 3); ctx.fillRect(0, -3, 17, 3);
  // hair behind, then the jacket
  ctx.fillStyle = "#1c1512"; oval(ctx, -13, -121, 9.5, 10); oval(ctx, -4, -109, 17, 19);
  ctx.fillStyle = down(ctx, -94, -36, "#ff6a45", "#d23c2c"); ctx.beginPath(); ctx.moveTo(-9, -94); ctx.quadraticCurveTo(-17, -80, -19, -38); ctx.quadraticCurveTo(0, -32, 19, -38); ctx.quadraticCurveTo(17, -80, 10, -94); ctx.closePath(); ctx.fill();
  line(ctx, "rgba(120,20,16,.5)", 1.6, 3, -90, 4, -37); ctx.fillStyle = "#ffe08a"; for (const y of [-78, -64, -50]) oval(ctx, 3.6, y, 1.9, 1.9);
  ctx.fillStyle = "#ffd0b0"; ctx.fillRect(-3, -97, 9, 7);
  ctx.fillStyle = "#fbd0a8"; oval(ctx, 3, -111, 16, 15.4); oval(ctx, -11, -109, 3, 4);
  ctx.fillStyle = "#1c1512"; ctx.beginPath(); ctx.moveTo(-14, -106); ctx.quadraticCurveTo(-17, -128, 3, -128); ctx.quadraticCurveTo(20, -127, 18.6, -113); ctx.quadraticCurveTo(12, -122, 0, -119); ctx.quadraticCurveTo(-9, -117, -9, -104); ctx.closePath(); ctx.fill();
  line(ctx, "#5ad1c1", 3.4, -14, -116, 3, -123, 18.4, -116.4);
  ctx.fillStyle = "#dfe8ee"; box(ctx, 14.5, -121.5, 7, 8, 2.4); ctx.fill(); ctx.fillStyle = lamp ? "#fff6c9" : "#8fa6b2"; oval(ctx, 21.4, -117.4, 2, 3.2);
  ctx.fillStyle = "#2a1c16";
  for (const x of [5.5, 13.5]) { if (blink || mood === "happy") { ctx.strokeStyle = "#2a1c16"; ctx.lineWidth = 1.7; ctx.beginPath(); ctx.arc(x, -109.4, 2.6, Math.PI * 1.1, Math.PI * 1.9); ctx.stroke(); } else { oval(ctx, x, -110.5, 1.9, 2.6); ctx.fillStyle = "#fff"; oval(ctx, x + 0.7, -111.5, 0.7, 0.8); ctx.fillStyle = "#2a1c16"; } }
  ctx.fillStyle = "rgba(240,110,90,.4)"; oval(ctx, 1.4, -104.6, 3, 2); oval(ctx, 15.4, -104.6, 2.4, 1.9);
  if (mood === "happy") { ctx.fillStyle = "#9c2f38"; ctx.beginPath(); ctx.arc(9.6, -104.4, 3.9, 0, Math.PI); ctx.fill(); }
  else if (mood === "oh") { ctx.fillStyle = "#9c2f38"; oval(ctx, 10, -102.4, 1.9, 2.5); }
  else line(ctx, "#a8443f", 1.5, 7, -103, 10, -101, 13, -103.4);
  arm(hand, 0, -84, "#e4543a");
}
/** A torch; the pivot is the hand at the origin, the light leaves at x = 36. */
function drawTorch(ctx, on, body = "#e8a72e") {
  ctx.fillStyle = down(ctx, -5, 5, "#ffe19a", body, "#8a5c0e"); box(ctx, -12, -4.6, 34, 9.2, 3); ctx.fill();
  ctx.fillStyle = down(ctx, -8, 8, "#6b7f92", "#2e3f52"); poly(ctx, [[20, -4.8], [29, -8.4], [35, -8.4], [35, 8.4], [29, 8.4], [20, 4.8]]); ctx.fill();
  ctx.fillStyle = on ? "#fffbe0" : "#a9bcc8"; oval(ctx, 35, 0, 2.6, 7.6);
  ctx.fillStyle = "#c33"; box(ctx, 5, -6.4, 7, 2.6, 1.2); ctx.fill();
}
function drawChest(ctx, open, clock) {
  const { w, h } = { w: CHEST.w * 100, h: CHEST.h * 100 };
  const lid = open * 1.9;
  if (open > 0.02) { ctx.save(); ctx.globalCompositeOperation = "lighter"; glow(ctx, 0, -h * 0.8, 74, "255,205,90", 0.55 * open); ctx.restore(); }
  const wood = open > 0.3 ? ["#c27a35", "#7e4416"] : ["#8d6438", "#4f341d"];
  const metal = open > 0.3 ? "#ffd766" : "#b99a55";
  ctx.save(); ctx.translate(-w / 2 + 1, -h * 0.6); ctx.rotate(-lid * 0.62); // the lid turns about its left edge
  ctx.fillStyle = down(ctx, -h * 0.4, 0, ...wood); ctx.beginPath(); ctx.moveTo(0, 0); ctx.quadraticCurveTo(1, -h * 0.42, w / 2, -h * 0.42); ctx.quadraticCurveTo(w - 3, -h * 0.42, w - 2, 0); ctx.closePath(); ctx.fill();
  ctx.fillStyle = metal; for (const x of [5, w - 11]) ctx.fillRect(x, -h * 0.32, 4, h * 0.32);
  ctx.restore();
  if (open > 0.15) {
    ctx.fillStyle = "#4a2408"; ctx.fillRect(-w / 2 + 2, -h * 0.66, w - 4, h * 0.2);
    for (let i = 0; i < 15; i++) { ctx.fillStyle = ["#ffe27a", "#ffc53a", "#fff0b0"][i % 3]; oval(ctx, -w / 2 + 6 + rnd(i, 31) * (w - 12), -h * (0.58 + rnd(i, 32) * 0.24), 3.4, 2.5); }
    for (const [x, c1] of [[-9, "#ff5a7a"], [6, "#5fe0c0"], [13, "#8fb2ff"]]) { ctx.fillStyle = c1; poly(ctx, [[x, -h * 0.96], [x + 3.4, -h * 0.82], [x, -h * 0.68], [x - 3.4, -h * 0.82]]); ctx.fill(); }
    ctx.fillStyle = "#fff"; const t = (clock * 1.4) % 1; oval(ctx, -9 + t * 22, -h * 0.9, 1.8 * Math.sin(t * Math.PI), 1.8 * Math.sin(t * Math.PI));
  }
  ctx.fillStyle = down(ctx, -h * 0.6, 0, ...wood); box(ctx, -w / 2, -h * 0.6, w, h * 0.6, 2); ctx.fill();
  ctx.strokeStyle = "rgba(40,20,6,.5)"; ctx.lineWidth = 1; for (const q of [0.24, 0.42]) { ctx.beginPath(); ctx.moveTo(-w / 2, -h * q + 2); ctx.lineTo(w / 2, -h * q + 2); ctx.stroke(); }
  ctx.fillStyle = metal; for (const x of [-w / 2 + 4, w / 2 - 9]) ctx.fillRect(x, -h * 0.6, 5, h * 0.6);
  ctx.fillRect(-w / 2, -h * 0.62, w, 2.6); box(ctx, -4.4, -h * 0.62, 8.8, 9, 2); ctx.fill(); ctx.fillStyle = "#3a2208"; oval(ctx, 0, -h * 0.42, 1.5, 2);
}
/** A carp looking left, origin at its middle, 40 cm long. */
function drawCarp(ctx, clock, { ghost = false } = {}) {
  const wag = Math.sin(clock * 5) * 3;
  ctx.fillStyle = ghost ? "#ffb877" : "#ff8a2b";
  ctx.beginPath(); ctx.moveTo(12, 0); ctx.quadraticCurveTo(20, -3 + wag, 26, -10 + wag); ctx.quadraticCurveTo(23, wag, 26, 10 + wag); ctx.quadraticCurveTo(20, 3 + wag, 12, 0); ctx.fill();
  ctx.beginPath(); ctx.moveTo(-6, -7); ctx.quadraticCurveTo(2, -15, 11, -11); ctx.lineTo(9, -4); ctx.closePath(); ctx.fill();
  ctx.beginPath(); ctx.moveTo(-3, 7); ctx.quadraticCurveTo(1, 13, 8, 12); ctx.lineTo(6, 5); ctx.closePath(); ctx.fill();
  ctx.fillStyle = down(ctx, -9, 9, "#ffc06a", "#ff7a1f", "#ffe3bd"); ctx.beginPath(); ctx.moveTo(-20, 1); ctx.bezierCurveTo(-15, -11, 6, -11, 15, -1); ctx.bezierCurveTo(6, 10, -14, 11, -20, 1); ctx.fill();
  ctx.strokeStyle = "rgba(170,60,0,.45)"; ctx.lineWidth = 0.9; for (let i = 0; i < 4; i++) { ctx.beginPath(); ctx.arc(-5 + i * 4.4, 0, 4, -1.1, 1.1); ctx.stroke(); }
  ctx.fillStyle = "#fff"; oval(ctx, -13.4, -2, 2.5, 2.5); ctx.fillStyle = "#201510"; oval(ctx, -14, -2, 1.4, 1.5);
}
/** The diver; origin at the hand with the torch, swimming to the right. */
function drawDiver(ctx, clock, mood) {
  const kick = Math.sin(clock * 2.6) * 4;
  for (const [y, k] of [[27, kick], [36, -kick]]) { line(ctx, "#143b52", 11, -96, y - 4, -118, y + 3 + k * 0.4, -134, y + 5 + k); ctx.fillStyle = "#ffcf3a"; ctx.save(); ctx.translate(-136, y + 5 + k); ctx.rotate(0.1 + k * 0.03); poly(ctx, [[2, -5], [-24, -8], [-28, 5], [2, 5]]); ctx.fill(); ctx.restore(); }
  ctx.fillStyle = down(ctx, -14, 12, "#ffe07a", "#e39a1c"); box(ctx, -98, -9, 42, 15, 7); ctx.fill(); ctx.fillStyle = "#7c8c98"; ctx.fillRect(-57, -5, 6, 6);
  ctx.fillStyle = down(ctx, 0, 38, "#2a86a6", "#12485f"); ctx.beginPath(); ctx.moveTo(-54, 2); ctx.quadraticCurveTo(-80, 0, -104, 18); ctx.quadraticCurveTo(-106, 36, -94, 38); ctx.quadraticCurveTo(-66, 36, -48, 22); ctx.closePath(); ctx.fill();
  line(ctx, "#ffcf3a", 3, -84, 6, -76, 34);
  line(ctx, "#1d6a86", 9, -58, 16, -38, 27, -16, 8); line(ctx, "#1d6a86", 9, -16, 8, -4, 1); ctx.fillStyle = "#f1c199"; oval(ctx, 0, 0, 5, 4.6);
  ctx.fillStyle = "#1b5b74"; oval(ctx, -43, -4, 17, 16.5); ctx.fillStyle = "#f3c79f"; oval(ctx, -37, -3, 11.6, 12);
  ctx.fillStyle = "rgba(150,235,255,.9)"; box(ctx, -43, -12, 20, 11.6, 5); ctx.fill(); ctx.strokeStyle = "#10303e"; ctx.lineWidth = 2.6; ctx.stroke();
  ctx.fillStyle = "#1c1512"; oval(ctx, -36, -6, 1.7, mood === "happy" ? 0.9 : 2.4); oval(ctx, -28.6, -6, 1.7, mood === "happy" ? 0.9 : 2.4);
  ctx.fillStyle = "#22313a"; box(ctx, -35, 2, 9.5, 6, 2.6); ctx.fill(); line(ctx, "#22313a", 2.6, -34, 5, -52, 14, -58, 0);
}
function drawShell(ctx, lit) {
  if (lit > 0.02) { ctx.save(); ctx.globalCompositeOperation = "lighter"; glow(ctx, 0, 0, 66, "255,238,205", 0.75 * lit); ctx.restore(); }
  ctx.fillStyle = "#5c4a68"; ctx.beginPath(); ctx.moveTo(-17, 9); ctx.quadraticCurveTo(-20, -17, 3, -17); ctx.quadraticCurveTo(20, -14, 18, 9); ctx.closePath(); ctx.fill();
  ctx.fillStyle = "#e9c9dc"; ctx.beginPath(); ctx.moveTo(-14, 7); ctx.quadraticCurveTo(-15, -13, 3, -13.5); ctx.quadraticCurveTo(16, -11, 15, 7); ctx.closePath(); ctx.fill();
  ctx.fillStyle = lit > 0.3 ? "#fffaf0" : "#b9b2c4"; oval(ctx, 0, 1, 6.6, 6.6); ctx.fillStyle = "#fff"; oval(ctx, -2, -1.6, 1.9, 1.6);
  ctx.fillStyle = down(ctx, 5, 13, "#7b6488", "#40324c"); ctx.beginPath(); ctx.moveTo(-19, 6); ctx.quadraticCurveTo(0, 12, 19, 6); ctx.quadraticCurveTo(14, 15, 0, 15); ctx.quadraticCurveTo(-14, 15, -19, 6); ctx.fill();
}
/** The baby turtle, looking left towards the fibre; origin under its belly. */
function drawTurtle(ctx, happy, clock) {
  const bob = happy ? Math.abs(Math.sin(clock * 5)) * -4 : 0;
  ctx.save(); ctx.translate(0, bob);
  ctx.fillStyle = "#7cc77a"; oval(ctx, -10, -3, 6, 4); oval(ctx, 13, -3, 6, 4); oval(ctx, 21, -7, 5, 2.4, -0.4);
  ctx.fillStyle = down(ctx, -26, -4, "#3f9a6a", "#1f5d47"); ctx.beginPath(); ctx.ellipse(3, -6, 19, 18, 0, Math.PI, TAU); ctx.closePath(); ctx.fill();
  ctx.strokeStyle = "rgba(220,255,190,.6)"; ctx.lineWidth = 1.5; ctx.beginPath(); ctx.moveTo(-3, -22); ctx.lineTo(-5, -7); ctx.moveTo(9, -22); ctx.lineTo(11, -7); ctx.moveTo(-13, -14); ctx.quadraticCurveTo(3, -17, 19, -14); ctx.stroke();
  ctx.fillStyle = "#f0dfa4"; box(ctx, -16, -7, 38, 4, 2); ctx.fill();
  ctx.fillStyle = "#90d88a"; oval(ctx, -20, -14, 9.4, 8.6);
  ctx.fillStyle = "#fff"; oval(ctx, -23.5, -16, 3, happy ? 3 : 3.6); ctx.fillStyle = "#1a2a1c"; oval(ctx, -24.3, -15.6, 1.6, 2.1);
  ctx.strokeStyle = "#2c5c34"; ctx.lineWidth = 1.4; ctx.beginPath(); if (happy) ctx.arc(-24, -12.4, 3, 0.2, 2.4); else ctx.arc(-24, -8, 2.6, Math.PI * 1.15, Math.PI * 1.85); ctx.stroke();
  ctx.restore();
  if (!happy) txt(ctx, "…", 6, -34, { size: 15, weight: 800, color: "#bfe3e6", align: "center" });
}
const put = (ctx, x, y, u, rot, draw) => { ctx.save(); ctx.translate(x, y); ctx.scale(u, u); if (rot) ctx.rotate(rot); draw(); ctx.restore(); };

// ---------- moving parts of the pond ----------
function alive(ctx, g, s, bed) {
  const t = s._clock ?? 0;
  const { S } = g;
  for (let i = 0; i < 7; i++) { ctx.fillStyle = `rgba(255,255,240,${0.35 + 0.6 * Math.max(0, Math.sin(t * (1 + rnd(i, 1)) + i * 2))})`; oval(ctx, rnd(i, 41) * g.w, 10 + rnd(i, 42) * g.oy * 0.45, g.small ? 1 : 1.6, g.small ? 1 : 1.6); }
  // fireflies over the reeds
  ctx.save(); ctx.globalCompositeOperation = "lighter";
  for (let i = 0; i < 8; i++) {
    const x = g.X(0.9 + rnd(i, 1) * 3) + Math.sin(t * 0.5 + i * 2) * 0.14 * S, y = g.Y(0.28 + rnd(i, 2) * 0.5) + Math.cos(t * 0.7 + i) * 0.07 * S;
    glow(ctx, x, y, 0.09 * S, "215,255,120", 0.25 + 0.6 * Math.max(0, Math.sin(t * 1.4 + i * 1.9)));
  }
  ctx.restore();
  // the surface: flat, with moving glints
  ctx.strokeStyle = "rgba(190,250,240,.85)"; ctx.lineWidth = g.small ? 1.6 : 2.4; ctx.beginPath(); ctx.moveTo(0, g.oy); ctx.lineTo(g.w, g.oy); ctx.stroke();
  ctx.fillStyle = "rgba(255,255,255,.6)"; for (let i = 0; i < 12; i++) { const x = (rnd(i, 51) * g.w + t * (5 + 5 * rnd(i, 52))) % g.w; ctx.fillRect(x, g.oy - 1, (0.05 + 0.09 * rnd(i, 53)) * S, 1.6); }
  // water weed
  for (const [x, tall, n] of [[-0.62, 0.62, 3], [0.98, 0.5, 4], [1.6, 0.34, 3], [3.93, 0.55, 3], [-0.3, 0.35, 2]]) for (let k = 0; k < n; k++) {
    const x0 = g.X(x + k * 0.055), y0 = g.Y(-bed) + 2, top = tall * (0.75 + 0.25 * rnd(k, x)) * S, sway = Math.sin(t * 1.1 + k + x * 3) * 0.07 * S;
    line(ctx, k % 2 ? "#2f8f6b" : "#1f6e58", 0.03 * S, x0, y0, x0 - sway * 0.6, y0 - top * 0.5, x0 + sway, y0 - top);
  }
  // small fish minding their own business
  ctx.fillStyle = "rgba(150,215,215,.38)";
  for (let i = 0; i < 4; i++) { const x = g.w + 40 - ((t * 14 + i * 210 + rnd(i, 61) * 90) % (g.w + 80)), y = g.Y(-0.45 - 0.33 * i) + Math.sin(t + i) * 4, z = 0.05 * S; oval(ctx, x, y, z, z * 0.42); poly(ctx, [[x + z * 0.8, y], [x + z * 1.7, y - z * 0.5], [x + z * 1.7, y + z * 0.5]]); ctx.fill(); }
}
function bubbles(ctx, g, x, y, t) {
  ctx.strokeStyle = "rgba(210,250,255,.7)"; ctx.lineWidth = 1.2;
  for (let i = 0; i < 5; i++) { const q = (t * 0.32 + i / 5) % 1, y1 = y + (g.oy - y) * q; ctx.globalAlpha = 1 - q * 0.7; ctx.beginPath(); ctx.arc(x + Math.sin(t * 3 + i * 2) * 4 * g.k, y1, (2 + (i % 3)) * g.k, 0, TAU); ctx.stroke(); }
  ctx.globalAlpha = 1;
}
/** Sparkles where something has just been achieved. */
function party(ctx, g, s, x, y) {
  if (s._party == null) return;
  const t = s._party;
  ctx.save(); ctx.globalCompositeOperation = "lighter";
  for (let i = 0; i < 26; i++) {
    const a = rnd(i, 71) * TAU, far = (40 + rnd(i, 72) * 110) * g.k * ease(t / 1.6);
    glow(ctx, x + Math.cos(a) * far, y + Math.sin(a) * far - t * 26 * g.k, (5 + rnd(i, 73) * 9) * g.k, i % 3 ? "255,220,120" : "150,255,220", clamp(1.9 - t, 0, 1) * 0.9);
  }
  ctx.restore();
}
const naAt = g => ({ x: g.X(-0.42), y: g.Y(0.3) });
/** A world point in Na's own units. */
const forNa = p => [(p.x + 0.42) * 100, -(p.y - 0.3) * 100];
const along = (p, angle, len, up = false) => ({ x: p.x + Math.sin(rad(angle)) * len, y: p.y + (up ? 1 : -1) * Math.cos(rad(angle)) * len });

// ---------- the scenes ----------
const SCENES = {
  chest(ctx, g, s, t) {
    const c = chestShot(s);
    const lit = s.guess !== "none";
    const front = lit ? ease(s._front ?? 1) : 0;
    const P = { x: g.X(c.entry), y: g.oy };
    const lens = at(g, along(TORCH, c.i, 0.35));
    put(ctx, g.X(c.chest), g.Y(-c.depth) + 1, g.u, 0, () => drawChest(ctx, s._open ?? 0, t));
    const won = lit && c.hit;
    put(ctx, naAt(g).x, naAt(g).y, g.u, 0, () => drawNa(ctx, { hand: forNa(TORCH), mood: won ? "happy" : "calm", clock: t }));
    beam(ctx, g, lens, P, 1, { clock: t });
    put(ctx, g.X(TORCH.x), g.Y(TORCH.y), Math.max(g.u, 0.8), rad(90 - c.i), () => drawTorch(ctx, true));
    if (!lit) {
      for (const p of candidates(s, g) ?? []) { // the three guesses
        dashed(ctx, "rgba(3,22,34,.5)", g.small ? 5 : 8, [], P, p.end);
        dashed(ctx, p.color, g.small ? 2.4 : 3.6, g.small ? [7, 6] : [12, 9], P, p.end, -t * 22);
      }
    } else {
      // where it would have gone without bending
      const flat = Math.min(c.depth, ((g.w - 8 - P.x) / g.S) / Math.max(0.01, Math.tan(rad(c.i))));
      const ghost = { x: P.x + flat * g.S * Math.tan(rad(c.i)), y: g.Y(-flat) };
      if (c.i > 4) {
        dashed(ctx, "rgba(255,255,255,.6)", 1.8, [5, 6], P, ghost);
        const m = { x: P.x + (ghost.x - P.x) * 0.72, y: P.y + (ghost.y - P.y) * 0.72 };
        tag(ctx, g, "nếu đi thẳng", m.x + 8, m.y - (g.small ? 7 : 11), "rgba(255,255,255,.9)", { size: g.small ? 10 : 13 });
      }
      const E = at(g, c.end);
      const tip = { x: P.x + (E.x - P.x) * front, y: P.y + (E.y - P.y) * front };
      beam(ctx, g, P, tip, 1 - c.reflected, { clock: t });
      if (front > 0.98) { ctx.save(); ctx.globalCompositeOperation = "lighter"; glow(ctx, E.x, E.y, 46 * g.k, LIGHT, 0.6); ctx.restore(); }
      const back = { x: Math.min(g.w, P.x + 0.95 * g.S * Math.tan(rad(c.i))), y: 0 };
      back.y = P.y - (back.x - P.x) / Math.max(0.01, Math.tan(rad(c.i)));
      beam(ctx, g, P, c.i < 1 ? { x: P.x, y: P.y - 0.9 * g.S } : back, c.reflected * front, { fade: 0.5, clock: t });
      if (!g.small) tag(ctx, g, `phản xạ ${fmt(c.reflected * 100, 1)} %`, P.x + (back.x - P.x) * 0.55 + 12, P.y + (back.y - P.y) * 0.55 + 4, COL_BACK, { size: 12 });
    }
    angles(ctx, g, P, c, { back: false, showR: lit && front > 0.5, rAcross: true });
    if (!g.small) tag(ctx, g, "pháp tuyến", P.x - 8, P.y + 114, "rgba(255,255,255,.85)", { size: 12, align: "right" });
    knob(ctx, P.x, P.y, g.small ? 8 : 11, t);
    if (won) party(ctx, g, s, g.X(c.chest), g.Y(0.25 - c.depth));
  },

  fish(ctx, g, s, t) {
    const v = sightLine(s);
    const k = strike(s);
    const fish = fishAt(s);
    const lamp = s.tool === "lamp";
    const cast = s.struck ? ease((s._cast ?? 1) / 0.4) : 0;
    const shown = s.struck && (s._cast ?? 1) > 0.4;
    const I = at(g, v.image);
    const F = at(g, fish);
    const E = at(g, EYE);
    const P = { x: g.X(k.entry), y: g.oy };
    const X = { x: g.X(v.x), y: g.oy };
    const far = { x: g.X(k.entry + 1.86 * Math.tan(rad(k.i))), y: g.Y(-1.86) };
    const caught = shown && k.hit && !lamp;
    // the straight line of the pole (or of the lamp's aim)
    dashed(ctx, "rgba(255,255,255,.8)", g.small ? 1.6 : 2.2, [6, 6], E, far, -t * 14);
    // the image that Na sees
    ctx.save(); ctx.globalAlpha = 0.62 + 0.12 * Math.sin(t * 2.2); put(ctx, I.x, I.y, g.u, 0, () => drawCarp(ctx, t, { ghost: true })); ctx.restore();
    ctx.save(); ctx.strokeStyle = "rgba(255,226,170,.8)"; ctx.setLineDash([4, 4]); ctx.lineWidth = 1.5; ctx.beginPath(); ctx.ellipse(I.x + 0.02 * g.S, I.y, 0.29 * g.S, 0.17 * g.S, 0, 0, TAU); ctx.stroke(); ctx.restore();
    if (shown) {
      if (caught) { ctx.save(); ctx.strokeStyle = "rgba(255,170,90,.95)"; ctx.setLineDash([3, 4]); ctx.lineWidth = 1.8; ctx.beginPath(); ctx.ellipse(F.x, F.y, 0.27 * g.S, 0.15 * g.S, 0, 0, TAU); ctx.stroke(); ctx.restore(); }
      else put(ctx, F.x + (k.hit ? 0 : Math.sin(t * 22) * 1.4), F.y, g.u, 0, () => drawCarp(ctx, t * (k.hit ? 1 : 2.4)));
      // the light that made the image: fish, surface, eye; and back along the line the eye believes in
      beam(ctx, g, F, X, lamp ? 0.12 : 0.55, { wide: 0.7, clock: t, marks: !lamp }); beam(ctx, g, X, E, lamp ? 0.12 : 0.55, { wide: 0.7, clock: t, marks: !lamp });
      dashed(ctx, "#ffe3b0", 1.6, [4, 5], X, I);
      // both depths, side by side
      const rule = (x, y, text, color) => { line(ctx, color, 2, x - 4, g.oy + 3, x + 4, g.oy + 3); line(ctx, color, 1.6, x, g.oy + 3, x, y); line(ctx, color, 2, x - 4, y, x + 4, y); tag(ctx, g, text, x + 6, (g.oy + y) / 2, color, { size: g.small ? 11 : 14, weight: 700 }); };
      const x0 = Math.min(F.x + 0.42 * g.S, g.w - (g.small ? 84 : 118));
      rule(x0, I.y, `${fmt(v.seenDepth)} m`, "#ffe3b0"); rule(x0 + (g.small ? 42 : 60), F.y, `${fmt(v.depth)} m`, "#ffb066");
    }
    const mood = s.struck && shown ? (k.hit ? "happy" : "oh") : "calm";
    const hold = [along(EYE, k.i, 0.34), along(EYE, k.i, 0.56)].map(p => forNa({ x: p.x, y: p.y - 0.03 }));
    if (lamp) {
      put(ctx, naAt(g).x, naAt(g).y, g.u, 0, () => drawNa(ctx, { hand: [20, -56], mood, clock: t, lamp: s.struck }));
      if (s.struck) {
        const q = clamp(cast * 2, 0, 1);
        beam(ctx, g, at(g, { x: EYE.x + 0.08, y: EYE.y - 0.02 }), { x: E.x + (P.x - E.x) * q, y: E.y + (P.y - E.y) * q }, 1, { clock: t });
        const end = k.hit ? F : at(g, along({ x: k.entry, y: 0 }, k.under, 1.88 / Math.cos(rad(k.under))));
        const q2 = clamp(cast * 2 - 1, 0, 1);
        if (q2) beam(ctx, g, P, { x: P.x + (end.x - P.x) * q2, y: P.y + (end.y - P.y) * q2 }, 0.95, { clock: t });
        if (k.hit && q2 === 1) { ctx.save(); ctx.globalCompositeOperation = "lighter"; glow(ctx, F.x, F.y, 0.4 * g.S, LIGHT, 0.5); ctx.restore(); }
      }
      knob(ctx, P.x, P.y, g.small ? 8 : 11, t);
    } else {
      const rest = 1.02;
      const reach = EYE.y / Math.cos(rad(k.i)) + k.run + (k.hit ? 0 : 0.2);
      const back = s.struck ? clamp((s._cast - (k.hit ? 1.5 : 1.9)) / 0.7, 0, 1) : 0;
      const L = rest + (reach - rest) * (s.struck ? cast * (1 - ease(back)) : 0);
      const H = at(g, along(EYE, k.i, L));
      const A = at(g, along(EYE, k.i, 0.2));
      put(ctx, naAt(g).x, naAt(g).y, g.u, 0, () => drawNa(ctx, { hand: hold[1], hand2: hold[0], mood, clock: t }));
      line(ctx, "#5d3a1c", 0.05 * g.S, A.x, A.y, H.x, H.y); line(ctx, "#c48a4a", 0.026 * g.S, A.x, A.y, H.x, H.y);
      put(ctx, naAt(g).x, naAt(g).y, g.u, 0, () => { ctx.fillStyle = "#f3c39b"; for (const p of hold) oval(ctx, p[0], p[1], 5, 4.6); });
      // the net: a bag that trails behind the hoop
      ctx.save(); ctx.translate(H.x, H.y); ctx.rotate(Math.atan2(H.y - A.y, H.x - A.x));
      const r = NET * g.S;
      ctx.fillStyle = "rgba(200,245,240,.20)"; ctx.strokeStyle = "rgba(220,255,250,.65)"; ctx.lineWidth = 0.8;
      ctx.beginPath(); ctx.moveTo(0, -r); ctx.bezierCurveTo(-r * 1.9, -r * 0.9, -r * 1.9, r * 0.9, 0, r); ctx.closePath(); ctx.fill(); ctx.stroke();
      for (const q of [-0.5, 0, 0.5]) { ctx.beginPath(); ctx.moveTo(0, q * r * 1.6); ctx.quadraticCurveTo(-r * 0.9, q * r * 1.3, -r * 1.3, 0); ctx.stroke(); }
      if (caught) { ctx.save(); ctx.rotate(-Math.atan2(H.y - A.y, H.x - A.x)); ctx.translate(-r * 0.3, 0); ctx.scale(g.u * 0.86, g.u * 0.86); ctx.rotate(Math.sin(t * 9) * 0.16); drawCarp(ctx, t * 2); ctx.restore(); }
      ctx.strokeStyle = "#f2c14e"; ctx.lineWidth = g.small ? 2.4 : 4; ctx.beginPath(); ctx.ellipse(0, 0, r * 0.34, r, 0, 0, TAU); ctx.stroke();
      ctx.restore();
      if (!s.struck) knob(ctx, H.x, H.y, g.small ? 8 : 11, t, rad(-k.i));
      if (caught) party(ctx, g, s, H.x, H.y);
    }
    // the light goes up from the fish to the eye: i is in the water; the lamp's light goes down
    if (shown) angles(ctx, g, lamp ? P : X, lamp ? { i: k.i, r: k.under } : { i: v.air, r: v.water }, { back: false, rAcross: true, reverse: !lamp, len: g.small ? 46 : 100 });
    tag(ctx, g, "ảnh của cá", I.x + (shown ? 0.1 * g.S : 0), I.y - 0.17 * g.S - (g.small ? 8 : 12), "#ffe3b0", { align: "center" });
    if (shown) tag(ctx, g, caught ? "chỗ cá thật đã ở" : "cá thật", F.x, F.y + 0.17 * g.S + (g.small ? 9 : 14), "#ffb066", { align: "center" });
  },

  diver(ctx, g, s, t) {
    const d = diveShot(s);
    const Q = at(g, DIVER);
    const P = { x: g.X(d.entry), y: g.oy };
    const lens = at(g, along(DIVER, d.i, 0.35, true));
    put(ctx, naAt(g).x, naAt(g).y, g.u, 0, () => drawNa(ctx, { hand: [24, -60], mood: d.hit ? "happy" : "calm", clock: t }));
    put(ctx, g.X(PEARL.x), g.Y(PEARL.y), g.u, 0, () => drawShell(ctx, s._open ?? 0));
    bubbles(ctx, g, g.X(DIVER.x - 0.3), g.Y(DIVER.y + 0.12), t);
    put(ctx, Q.x, Q.y, g.u, 0, () => drawDiver(ctx, t, d.hit ? "happy" : ""));
    // out into the air
    if (!d.total) {
      const roof = Math.min(...buttons(s, g).filter(b => b.guessDive).map(() => 1.02), 1.5);
      const lim = Math.min(roof, ((g.w + 10 - P.x) / g.S) / Math.max(1e-3, Math.tan(rad(d.r))));
      const out = { x: P.x + lim * g.S * Math.tan(rad(d.r)), y: g.Y(lim) };
      beam(ctx, g, P, out, 1 - d.reflected, { fade: 0.35, clock: t });
      if (d.r < 82) tag(ctx, g, `ló ra ${fmt((1 - d.reflected) * 100, 0)} %`, P.x + (out.x - P.x) * 0.5 + (g.small ? 9 : 16), P.y + (out.y - P.y) * 0.5 + (g.small ? 5 : 8), COL_R);
      else tag(ctx, g, `ló ra ${fmt((1 - d.reflected) * 100, 0)} %`, g.w - 8, g.oy - (g.small ? 26 : 40), COL_R, { align: "right" });
    }
    const end = at(g, d.end);
    if (end.x > g.w + 20) { const q = (g.w + 20 - P.x) / (end.x - P.x); end.x = g.w + 20; end.y = P.y + (end.y - P.y) * q; }
    beam(ctx, g, lens, P, 1, { clock: t });
    beam(ctx, g, P, end, d.reflected, { clock: t });
    ctx.save(); ctx.globalCompositeOperation = "lighter"; glow(ctx, end.x, end.y, 40 * g.k, LIGHT, 0.55 * Math.sqrt(d.reflected));
    if (d.total) { // the surface has become a mirror
      const z = 0.75 * g.S, m = ctx.createLinearGradient(P.x - z, 0, P.x + z, 0); m.addColorStop(0, "rgba(255,250,220,0)"); m.addColorStop(0.5, "rgba(255,250,220,.95)"); m.addColorStop(1, "rgba(255,250,220,0)");
      ctx.fillStyle = m; ctx.fillRect(P.x - z, g.oy - 1, z * 2, 5 * g.k + 1);
    }
    ctx.restore();
    tag(ctx, g, `phản xạ ${fmt(d.reflected * 100, d.reflected < 0.1 ? 1 : 0)} %`, P.x + (end.x - P.x) * 0.56 + (g.small ? 8 : 14), P.y + (end.y - P.y) * 0.56 - (g.small ? 2 : 4), COL_BACK);
    put(ctx, Q.x, Q.y, Math.max(g.u, 0.8), rad(d.i - 90), () => drawTorch(ctx, true, "#36c2b0"));
    if (s._told?.total || d.total) { // found: keep it in view
      const a = { x: P.x, y: P.y }, c = along({ x: d.entry, y: 0 }, -d.critical, g.small ? 0.78 : 0.72);
      dashed(ctx, "#ff9d5c", 2, [3, 5], a, at(g, c));
      // beside its line, or in the free wedge next to the normal when the ray is close to it
      const near = Math.abs(d.i - d.critical) < 14, q = near ? { x: P.x - (g.small ? 5 : 10), y: P.y + (g.small ? 66 : 134) } : { x: g.X(c.x), y: g.Y(c.y) + (g.small ? 9 : 13) };
      tag(ctx, g, `góc giới hạn ${fmt(d.critical, 1)}°`, q.x, q.y, "#ffb27d", { align: near && !g.small ? "right" : "center", size: g.small ? 10 : 13 });
    }
    angles(ctx, g, P, d, { up: false });
    knob(ctx, P.x, P.y, g.small ? 8 : 11, t);
    if (d.hit) party(ctx, g, s, g.X(PEARL.x), g.Y(PEARL.y));
  },

  fibre(ctx, g, s, t) {
    const L = fibreLine(s);
    const blocked = fibreBlocked(s);
    const f = traceFibre(s);
    const wide = FIBRE.half * g.S;
    const N = 48;
    const edge = side => Array.from({ length: N + 1 }, (_, i) => { const q = L.frame(i / N); return [g.X(q.p.x + side * FIBRE.half * q.n.x), g.Y(q.p.y + side * FIBRE.half * q.n.y)]; });
    const [upper, lower] = [edge(1), edge(-1)];
    const lit = !blocked && f.through >= FIBRE.enough;
    // a bracket on the jetty carries the near end
    line(ctx, "#6a4b32", 0.05 * g.S, g.X(-0.1), g.Y(0.3), g.X(0.12), g.Y(0.3), g.X(0.38), g.Y(0.62)); line(ctx, "#8a6341", 0.05 * g.S, g.X(0.38), g.Y(0.62), g.X(0.4), g.Y(0.74));
    const B = at(g, FIBRE.to);
    if (!blocked) { ctx.save(); ctx.globalCompositeOperation = "lighter"; glow(ctx, B.x + 0.1 * g.S, B.y - 0.05 * g.S, 0.75 * g.S, LIGHT, 0.75 * f.through); ctx.restore(); }
    put(ctx, g.X(3.76), g.Y(-1.88), g.u * 1.12, 0, () => drawTurtle(ctx, lit, t));
    ctx.beginPath(); upper.forEach((p, i) => (i ? ctx.lineTo(...p) : ctx.moveTo(...p))); lower.slice().reverse().forEach(p => ctx.lineTo(...p)); ctx.closePath();
    const tint = { glass: "160,240,235", diamond: "190,205,255", ice: "215,240,250" }[s.core] ?? "160,240,235";
    ctx.fillStyle = blocked ? "rgba(255,140,90,.28)" : `rgba(${tint},.24)`; ctx.fill();
    if (!blocked) {
      // light that slips out through the wall, then what stays inside
      for (const r of f.rays) for (const h of r.hits) if (h.away && h.lost > 0.004) {
        const a = at(g, h), z = 0.42 * g.S;
        beam(ctx, g, a, { x: a.x + h.away.x * z, y: a.y - h.away.y * z }, h.lost, { fade: 0.8, wide: 0.7, marks: false });
      }
      ctx.save(); ctx.globalCompositeOperation = "lighter"; ctx.lineCap = "round";
      for (const r of f.rays) for (let i = 1; i < r.path.length; i++) {
        const [a, b] = [at(g, r.path[i - 1]), at(g, r.path[i])];
        const v = Math.sqrt(r.path[i - 1].power);
        for (const [w, al] of [[7, 0.10], [1.7, 0.6]]) { ctx.strokeStyle = `rgba(${LIGHT},${al * v})`; ctx.lineWidth = w * g.k; ctx.beginPath(); ctx.moveTo(a.x, a.y); ctx.lineTo(b.x, b.y); ctx.stroke(); }
      }
      // pulses run along the middle, as bright as the light that is left
      for (let i = 0; i < 7; i++) { const q = (t * 0.3 + i / 7) % 1, p = at(g, L.at(q)), r = f.rays[2], left = r.hits.filter(h => h.x < L.at(q).x).pop(); glow(ctx, p.x, p.y, wide * 1.9, LIGHT, 0.8 * (left ? Math.max(0, r.path[r.hits.indexOf(left) + 1]?.power ?? 0) : 1)); }
      ctx.restore();
    }
    for (const side of [upper, lower]) { ctx.strokeStyle = blocked ? "#ff9a6a" : "rgba(225,255,252,.9)"; ctx.lineWidth = g.small ? 1.6 : 2.4; ctx.setLineDash(blocked ? [6, 5] : []); ctx.beginPath(); side.forEach((p, i) => (i ? ctx.lineTo(...p) : ctx.moveTo(...p))); ctx.stroke(); ctx.setLineDash([]); }
    // the torch turns about the end of the fibre
    const ax = L.frame(0);
    const dir = Math.atan2(ax.t.y, ax.t.x) + rad(f.tilt);
    const hand = { x: FIBRE.from.x - Math.cos(dir) * 0.42, y: FIBRE.from.y - Math.sin(dir) * 0.42 };
    const A = at(g, FIBRE.from);
    put(ctx, naAt(g).x, naAt(g).y, g.u, 0, () => drawNa(ctx, { hand: forNa(hand), mood: lit ? "happy" : "calm", clock: t }));
    const H = at(g, hand);
    const z = Math.max(g.u, 0.72);
    beam(ctx, g, { x: H.x + Math.cos(dir) * 36 * z, y: H.y - Math.sin(dir) * 36 * z }, A, 1, { marks: false });
    put(ctx, H.x, H.y, z, -dir, () => drawTorch(ctx, true));
    ctx.save(); ctx.globalCompositeOperation = "lighter"; glow(ctx, A.x, A.y, 24 * g.k, LIGHT, 0.7); ctx.restore();
    if (f.leak && !blocked) { // the angle that decides, at the wall
      const h = at(g, f.leak);
      ctx.strokeStyle = "#ff9d5c"; ctx.lineWidth = 2; ctx.beginPath(); ctx.arc(h.x, h.y, g.small ? 7 : 11, 0, TAU); ctx.stroke();
      const knobAt = at(g, L.m), over = Math.abs(knobAt.y - h.y) < 34 && Math.abs(knobAt.x - h.x) < 60; // the round knob would cover the words
      const text = f.leak.critical === null ? "lọt ra: không có phản xạ toàn phần" : `lọt ra: i = ${apart(f.leak.i, f.leak.critical, 0).join("° < ")}°`;
      tag(ctx, g, text, h.x + (over ? 0 : 12), over ? Math.min(knobAt.y, h.y) - (g.small ? 24 : 32) : h.y - (g.small ? 16 : 26), "#ffb27d", over ? { align: "center" } : {});
    }
    const M = at(g, L.m);
    if (blocked) txt(ctx, "vướng đá", M.x + (g.small ? 14 : 22), M.y - (g.small ? 14 : 20), { size: g.small ? 11 : 14, weight: 700, color: "#ffb27d", halo: HALO });
    knob(ctx, M.x, M.y, g.small ? 10 : 13, t, Math.PI / 2);
    const T = at(g, { x: FIBRE.from.x - Math.cos(dir) * 0.58, y: FIBRE.from.y - Math.sin(dir) * 0.58 });
    knob(ctx, T.x, T.y, g.small ? 7 : 9, t, -dir + Math.PI / 2);
    tag(ctx, g, blocked ? "chưa có ánh sáng tới" : `tới nơi: ${fmt(f.through * 100, 0)} %`, B.x + 0.35 * g.S, g.Y(-1.42 + 0.78), blocked || f.through < FIBRE.enough ? "#ffb27d" : "#a8ffcf", { align: "center", size: g.small ? 11 : 14, weight: 700 });
    if (lit) party(ctx, g, s, g.X(3.7), g.Y(-1.6));
  },

  lab(ctx, g, s, t) {
    const b = labBend(s);
    const { O, R } = g;
    const v = s.below ? 1 : -1; // canvas direction of the torch's side
    const end = (side, dir, angle, len = R) => ({ x: O.x + side * len * Math.sin(rad(angle)), y: O.y + dir * len * Math.cos(rad(angle)) });
    ctx.strokeStyle = "rgba(230,255,250,.95)"; ctx.lineWidth = g.small ? 1.8 : 2.6; ctx.beginPath(); ctx.moveTo(0, O.y); ctx.lineTo(g.w, O.y); ctx.stroke();
    const lens = R - (g.small ? 22 : 34); // the torch sits across the ring, so it never leaves the stage
    const from = end(-1, v, b.i, lens);
    beam(ctx, g, from, O, 1, { clock: t });
    if (b.r !== null) beam(ctx, g, O, end(1, -v, b.r), 1 - b.reflected, { clock: t });
    const hidden = s.mission === "liquid" && !s.liquidSolved;
    beam(ctx, g, O, end(1, v, b.i), b.reflected, { clock: t });
    if (b.critical !== null && !hidden) {
      const [p, q] = [end(-1, v, b.critical, R * 0.62), end(-1, v, b.critical, R)];
      dashed(ctx, "#ff9d5c", 2.4, [3, 5], p, q);
      // its name goes to the side of the line where the torch is not
      const m = end(-1, v, b.critical, R * 0.7), inner = b.i > b.critical;
      tag(ctx, g, `${g.small ? "" : "góc "}giới hạn ${fmt(b.critical, 1)}°`, m.x + (inner ? 7 : -7), m.y + v * (g.small ? 4 : 6), "#ffb27d", { align: inner ? "left" : "right", size: g.small ? 10.5 : 13 });
    }
    angles(ctx, g, O, b, { up: !s.below, len: R });
    // names of the media with their indices, in the corners
    const mediaText = side => {
      const n = side === v ? b.n1 : b.n2;
      const secret = s.mission === "liquid" && side === 1;
      const name = secret ? (s.liquidSolved ? secretLiquid(s).label : "Chất bí ẩn") : mediumName(n);
      return [name, `n${side === v ? "₁" : "₂"} = ${secret && hidden ? "?" : index(n)}`];
    };
    for (const side of [-1, 1]) {
      const [name, n] = mediaText(side);
      const y = side < 0 ? O.y - (g.small ? 26 : 36) : O.y + (g.small ? 14 : 20);
      const x = g.w - (g.small ? 6 : 16);
      if (s._drag?.token && (s._drag.y > O.y ? 1 : -1) === side && s._drag.y < g.trayY) { ctx.fillStyle = "rgba(255,220,120,.18)"; side < 0 ? ctx.fillRect(0, g.textTo, g.w, O.y - g.textTo) : ctx.fillRect(0, O.y, g.w, g.trayY - O.y); }
      tag(ctx, g, name, x, y, "#fff", { align: "right", size: g.small ? 10.5 : 14, weight: 700 }); tag(ctx, g, n, x, y + (g.small ? 13 : 18), "#d9f6f2", { align: "right", size: g.small ? 11 : 14 });
    }
    // how the light is shared out
    if (!hidden) {
      const m = end(1, v, b.i, R * 0.72);
      // on a narrow stage the names of the media sit at the same height as a flat ray: go past them, up or down
      const clear = (y, side) => g.small ? O.y + side * Math.max(Math.abs(y - O.y), side < 0 ? 46 : 43) : y;
      tag(ctx, g, `phản xạ ${fmt(b.reflected * 100, b.reflected < 0.1 ? 1 : 0)} %`, m.x + 8, clear(m.y, v) + (g.small ? 0 : 4), COL_BACK, { size: g.small ? 10 : 13 });
      if (b.r !== null) { const q = end(1, -v, b.r, R * 0.7); tag(ctx, g, `khúc xạ ${fmt((1 - b.reflected) * 100, 0)} %`, q.x + 9, clear(q.y, -v), COL_R, { size: g.small ? 10 : 13 }); }
    }
    if (b.total && !g.small) tag(ctx, g, "không có tia khúc xạ", O.x + 8, O.y - v * R * 0.24, "#ffb27d", { size: g.small ? 12 : 16, weight: 700 });
    const T = end(-1, v, b.i, lens);
    put(ctx, T.x, T.y, g.small ? 0.8 : 1.3, Math.atan2(O.y - T.y, O.x - T.x), () => { ctx.translate(-34, 0); drawTorch(ctx, true); });
    const K = end(-1, v, b.i, R + (g.small ? 1 : 2));
    knob(ctx, clamp(K.x, 11, g.w), K.y, g.small ? 8 : 11, t, Math.atan2(O.y - T.y, O.x - T.x) + Math.PI / 2);
    if (s.mission === "liquid") drawNotebook(ctx, g, s);
    if (s.liquidSolved && s.mission === "liquid") party(ctx, g, s, O.x + R * 0.4, O.y + R * 0.4);
  },
};

function drawNotebook(ctx, g, s) {
  const c = notebook(s, g);
  ctx.fillStyle = "rgba(255,250,232,.96)"; box(ctx, c.x, c.y, c.w, c.h, 6); ctx.fill();
  const size = g.small ? Math.min(10.5, c.row * 0.82) : 14;
  const cols = [0.13, 0.37, 0.63, 0.87].map(q => c.x + q * c.w);
  const top = c.y + (g.small ? 3 : 6) + c.row / 2;
  ["i", "r", "sin i", "sin r"].forEach((h, k) => txt(ctx, h, cols[k], top, { size, weight: 700, color: k % 2 ? "#0b7d8f" : "#a86a00", align: "center" }));
  ctx.strokeStyle = "rgba(80,60,30,.35)"; ctx.lineWidth = 1; ctx.beginPath(); ctx.moveTo(c.x + 5, top + c.row / 2); ctx.lineTo(c.x + c.w - 5, top + c.row / 2); ctx.stroke();
  for (let k = 0; k < ROWS; k++) {
    const y = top + (k + 1) * c.row;
    const row = s.measured[k] !== undefined ? reading(s, s.measured[k]) : null;
    if (!row) { txt(ctx, k === s.measured.length ? "chưa đo" : "–", c.x + c.w / 2, y, { size: size - 1, color: "#9a8f78", align: "center" }); continue; }
    [`${row.below ? "↑" : ""}${fmt(row.i, 1)}°`, `${fmt(row.r, 1)}°`, fmt(Math.sin(rad(row.i)), 3), fmt(Math.sin(rad(row.r)), 3)].forEach((v, i) => txt(ctx, v, cols[i], y, { size, weight: 600, color: "#33291a", align: "center" }));
  }
  if (s.below || s.measured.some(v => v < 0)) txt(ctx, "↑ rọi từ dưới lên: i ở trong chất lỏng", c.x + (g.small ? 74 : c.w / 2), c.y - 6, { size: g.small ? 9 : 11, color: "#ffe3b0", align: "center", halo: HALO });
}

// ---------- the controls in the scene ----------
function drawButton(ctx, g, s, b) {
  const hot = s._hover && inButton(b, s._hover);
  if (b.kind === "badge") {
    const now = s.mission === b.mission, won = s._won?.[b.mission];
    ctx.fillStyle = now ? AMBER : won ? "#2fae7d" : "rgba(8,38,54,.85)"; ctx.beginPath(); ctx.arc(b.x, b.y, b.r + (hot ? 1.5 : 0), 0, TAU); ctx.fill();
    ctx.strokeStyle = now ? "#fff3cf" : "rgba(255,255,255,.5)"; ctx.lineWidth = 1.5; ctx.stroke();
    if (b.mission === "none") { // a small dial for the free lab
      ctx.strokeStyle = now ? "#3a2500" : "#fff"; ctx.lineWidth = 1.4; ctx.beginPath(); ctx.arc(b.x, b.y, b.r * 0.55, 0, TAU); ctx.moveTo(b.x - b.r * 0.55, b.y); ctx.lineTo(b.x + b.r * 0.55, b.y); ctx.moveTo(b.x - b.r * 0.38, b.y - b.r * 0.38); ctx.lineTo(b.x, b.y); ctx.lineTo(b.x + b.r * 0.2, b.y + b.r * 0.5); ctx.stroke();
    } else if (won && !now) line(ctx, "#fff", g.small ? 1.8 : 2.4, b.x - b.r * 0.42, b.y, b.x - b.r * 0.1, b.y + b.r * 0.34, b.x + b.r * 0.46, b.y - b.r * 0.36);
    else txt(ctx, `${b.n}`, b.x, b.y + 0.5, { size: g.small ? 11 : 15, weight: 700, color: now ? "#3a2500" : "#fff", align: "center" });
  } else if (b.kind === "path") {
    const color = { A: "#ffe08a", B: "#7ff0ff", C: "#ffa9d0" }[b.name];
    ctx.fillStyle = hot ? color : "rgba(5,28,42,.94)"; ctx.beginPath(); ctx.arc(b.x, b.y, b.r + 1.2 * Math.sin((s._clock ?? 0) * 3 + b.x), 0, TAU); ctx.fill();
    ctx.strokeStyle = color; ctx.lineWidth = 2.4; ctx.stroke();
    txt(ctx, b.name, b.x, b.y + 0.5, { size: g.small ? 14 : 19, weight: 800, color: hot ? "#08222f" : color, align: "center" });
  } else if (b.kind === "pill") {
    ctx.fillStyle = b.hot ? down(ctx, b.y, b.y + b.h, hot ? "#ffe09a" : "#ffd272", "#f0a52c") : b.on ? "#d6fff4" : hot ? "rgba(22,74,96,.96)" : "rgba(6,34,50,.9)";
    box(ctx, b.x, b.y, b.w, b.h, b.h / 2); ctx.fill();
    ctx.strokeStyle = b.hot ? "#fff0c4" : b.on ? "#2fae7d" : "rgba(180,240,235,.7)"; ctx.lineWidth = 1.5; ctx.stroke();
    fitted(ctx, b.text, b.x + b.w / 2, b.y + b.h / 2 + 0.5, b.w - 14, { size: g.small ? 12 : 15, weight: 700, color: b.hot ? "#3a2500" : b.on ? "#0d4a3a" : "#eafffb", align: "center" });
  } else {
    const held = s._drag?.token === b.m.value;
    const chosen = b.kind === "bottle" ? s.liquidAnswer === b.m.value : false;
    ctx.globalAlpha = held ? 0.35 : b.kind === "bottle" && !s.measured.length ? 0.72 : 1;
    ctx.fillStyle = chosen ? (s.liquidSolved ? "#c9f7dd" : "#ffd9c4") : hot ? "#fff" : "rgba(238,250,248,.93)"; box(ctx, b.x, b.y, b.w, b.h, g.small ? 7 : 11); ctx.fill();
    if (chosen) { ctx.strokeStyle = s.liquidSolved ? "#1f9d6b" : "#e07a3a"; ctx.lineWidth = 2; ctx.stroke(); }
    if (b.kind === "bottle") bottle(ctx, b.x + b.w / 2, b.y + b.h * 0.27, b.h * 0.46, LOOK[b.m.value]);
    else swatch(ctx, b.x + b.w / 2, b.y + b.h * 0.27, b.h * 0.4, b.m.value);
    fitted(ctx, g.small ? b.m.short ?? b.m.label : b.m.label, b.x + b.w / 2, b.y + b.h * 0.64, b.w - 4, { size: g.small ? 10 : 13, weight: 700, color: "#17323f", align: "center" });
    txt(ctx, `n = ${index(b.m.n)}`, b.x + b.w / 2, b.y + b.h * 0.85, { size: g.small ? 9.5 : 12.5, weight: 600, color: "#3c5a66", align: "center" });
    ctx.globalAlpha = 1;
  }
}
function bottle(ctx, x, y, h, [a, b]) {
  ctx.fillStyle = "#8a5a34"; ctx.fillRect(x - h * 0.11, y - h * 0.62, h * 0.22, h * 0.16);
  ctx.fillStyle = down(ctx, y - h * 0.5, y + h * 0.5, "rgba(205,235,240,.95)", a, b); ctx.beginPath(); ctx.moveTo(x - h * 0.12, y - h * 0.5); ctx.lineTo(x + h * 0.12, y - h * 0.5); ctx.lineTo(x + h * 0.14, y - h * 0.26); ctx.quadraticCurveTo(x + h * 0.36, y - h * 0.16, x + h * 0.36, y + 0.05 * h); ctx.lineTo(x + h * 0.36, y + h * 0.42); ctx.quadraticCurveTo(x + h * 0.36, y + h * 0.5, x + h * 0.26, y + h * 0.5); ctx.lineTo(x - h * 0.26, y + h * 0.5); ctx.quadraticCurveTo(x - h * 0.36, y + h * 0.5, x - h * 0.36, y + h * 0.42); ctx.lineTo(x - h * 0.36, y + 0.05 * h); ctx.quadraticCurveTo(x - h * 0.36, y - h * 0.16, x - h * 0.14, y - h * 0.26); ctx.closePath(); ctx.fill();
  ctx.strokeStyle = "rgba(20,50,60,.45)"; ctx.lineWidth = 1; ctx.stroke(); ctx.fillStyle = "rgba(255,255,255,.5)"; ctx.fillRect(x - h * 0.27, y, h * 0.07, h * 0.36);
}
function swatch(ctx, x, y, z, value) {
  if (value === "air") { ctx.strokeStyle = "#5f9fb0"; ctx.lineWidth = Math.max(1.5, z * 0.09); ctx.lineCap = "round"; for (const [q, w] of [[-0.28, 0.42], [0, 0.55], [0.28, 0.34]]) { ctx.beginPath(); ctx.moveTo(x - w * z, y + q * z); ctx.quadraticCurveTo(x, y + q * z - z * 0.2, x + w * z, y + q * z); ctx.stroke(); } return; }
  const [a, b] = value === "water" ? ["#5fc7d6", "#1b7c94"] : LOOK[value];
  ctx.fillStyle = down(ctx, y - z / 2, y + z / 2, a, b);
  if (value === "diamond") { poly(ctx, [[x - z * 0.62, y - z * 0.12], [x - z * 0.34, y - z * 0.48], [x + z * 0.34, y - z * 0.48], [x + z * 0.62, y - z * 0.12], [x, y + z * 0.55]]); ctx.fill(); ctx.strokeStyle = "rgba(255,255,255,.9)"; ctx.lineWidth = 1.2; ctx.beginPath(); ctx.moveTo(x - z * 0.62, y - z * 0.12); ctx.lineTo(x + z * 0.62, y - z * 0.12); ctx.moveTo(x - z * 0.2, y - z * 0.12); ctx.lineTo(x, y + z * 0.5); ctx.lineTo(x + z * 0.2, y - z * 0.12); ctx.stroke(); }
  else if (value === "glass" || value === "ice") { box(ctx, x - z * 0.6, y - z * 0.42, z * 1.2, z * 0.84, value === "ice" ? z * 0.22 : 2); ctx.fill(); line(ctx, "rgba(255,255,255,.9)", 1.6, x - z * 0.34, y + z * 0.2, x - z * 0.05, y - z * 0.24); }
  else { ctx.beginPath(); ctx.moveTo(x, y - z * 0.6); ctx.quadraticCurveTo(x + z * 0.52, y + z * 0.02, x + z * 0.4, y + z * 0.3); ctx.quadraticCurveTo(x, y + z * 0.72, x - z * 0.4, y + z * 0.3); ctx.quadraticCurveTo(x - z * 0.52, y + z * 0.02, x, y - z * 0.6); ctx.fill(); ctx.fillStyle = "rgba(255,255,255,.65)"; oval(ctx, x - z * 0.15, y + z * 0.16, z * 0.07, z * 0.14); }
}

function headline(ctx, g, s) {
  const x = g.small ? 8 : 18;
  const [title, why] = s._say ?? tell(s);
  ctx.fillStyle = down(ctx, 0, g.textTo + 8, "rgba(3,16,28,.82)", "rgba(3,16,28,.6)", "rgba(3,16,28,0)"); ctx.fillRect(0, 0, g.w, g.textTo + 8);
  fitted(ctx, MISSIONS[s.mission].label, x, g.small ? 13 : 22, g.w - (g.small ? 158 : 250), { size: g.small ? 11 : 14, weight: 700, color: AMBER });
  // as large as fits between the badges and the scene
  const y0 = g.small ? 25 : 38, room = g.textTo - y0, maxW = g.w - 2 * x;
  let [a, b] = g.small ? [13.5, 11] : [20, 15];
  let one, two;
  for (;;) {
    one = wrap(ctx, title, maxW, a, 700); two = wrap(ctx, why, maxW, b, 500);
    if (one.length * a * 1.2 + two.length * b * 1.27 <= room || a < 10.5) break;
    a *= 0.96; b = Math.max(9, b * 0.97);
  }
  let y = y0 + a * 0.6;
  for (const l of one) { txt(ctx, l, x, y, { size: a, weight: 700, color: "#fff", halo: "rgba(3,16,28,.5)" }); y += a * 1.2; }
  y += b * 0.1;
  for (const l of two) { txt(ctx, l, x, y, { size: b, weight: 500, color: "#cdeeee", halo: "rgba(3,16,28,.5)" }); y += b * 1.27; }
}
function footer(ctx, g) {
  const y = g.h - g.foot;
  ctx.fillStyle = "#04121c"; ctx.fillRect(0, y, g.w, g.foot);
  const z = g.small ? 4.5 : 7, x = g.small ? 9 : 18, m = y + g.foot / 2;
  ctx.fillStyle = "#ffc93c"; poly(ctx, [[x, m - z], [x + z * 1.1, m + z * 0.85], [x - z * 1.1, m + z * 0.85]]); ctx.fill();
  txt(ctx, "!", x, m + z * 0.2, { size: z * 1.5, weight: 800, color: "#1a1200", align: "center" });
  fitted(ctx, g.small ? "Không rọi laser, đèn mạnh vào mắt ai. Hình không theo tỉ lệ; tia mờ vẽ sáng hơn thật." : "Không bao giờ rọi laser hay đèn pin mạnh vào mắt người, vào thú vật. Hình minh họa, không theo tỉ lệ; tia yếu được vẽ sáng hơn thật để dễ thấy.", x + z * 1.8, m + 0.5, g.w - x - z * 3, { size: g.small ? 9.5 : 12, weight: 500, color: "#c8dfe4" });
}

// ---------- the sim ----------
const surface = document.getElementsByTagName("canvas");
const show = (...missions) => s => missions.includes(s.mission);
const mediaOptions = [...MEDIA.map(m => ({ value: m.value, label: `${m.label} (n = ${index(m.n)})` })), { value: "custom", label: "Chất tự chọn" }];
// Picking a preset sets the index; moving the index slider switches the preset to match.
const preset = (m, n) => s => { const hit = MEDIA.find(x => x.value === s[m]); if (hit) s[n] = hit.n; };
const tune = (m, n) => (s, api) => { const v = mediumOf(s[n]); if (v !== s[m]) { s[m] = v; api.sync(); } };
const quiet = s => { wake(s); s._say = null; };
const boundary = s => {
  const scene = sceneOf(s);
  if (scene === "chest") return s.guess === "none" ? { i: chestShot(s).i, hide: true } : chestShot(s);
  if (scene === "fish") return s.struck ? (s.tool === "lamp" ? bend(AIR, WATER, strike(s).i) : bend(WATER, AIR, sightLine(s).water)) : { hide: true };
  if (scene === "lab") { const b = labBend(s); return s.mission === "liquid" && !s.liquidSolved ? { ...b, veil: true } : b; }
  if (scene === "diver") return diveShot(s);
  if (fibreBlocked(s)) return null;
  const f = traceFibre(s);
  const h = f.leak ?? f.rays.flatMap(r => r.hits).sort((a, b) => a.i - b.i)[0];
  return h ? bend(f.n, h.outside, h.i) : null;
};

mount({
  slug: "khuc-xa-anh-sang",
  version: "1.0.0",
  title: "Khúc xạ ánh sáng",
  hint: "Đêm bên hồ sen. Kéo chùm sáng để xoay đèn, đoán xem ánh sáng gập thế nào ở mặt nước, rồi dùng nó để tìm rương báu, vợt cá, thắp sáng hang rùa.",
  initialState,
  sanitize,
  transport: false,
  step(s, dt) {
    wake(s);
    s._clock += dt;
    s._front = Math.min(1, s._front + dt / 1.1);
    if (s.struck) s._cast = Math.min(9, s._cast + dt);
    if (s._party != null) { s._party += dt; if (s._party > 2.2) s._party = null; }
    const lit = s.mission === "chest" ? s.guess !== "none" && s._front >= 1 && chestShot(s).hit : s.mission === "diver" && diveShot(s).hit;
    s._open += ((lit ? 1 : 0) - s._open) * (1 - Math.exp(-(lit ? 5 : 9) * dt));
  },
  controls: [
    { type: "select", key: "mission", label: "Nhiệm vụ", options: Object.entries(MISSIONS).map(([value, m]) => ({ value, label: m.label })), onChange: s => open(s, s.mission) },
    // 1
    { type: "select", key: "guess", label: "Em đoán: vào nước, tia sáng đi đường nào?", visible: show("chest"), options: [{ value: "none", label: "(chưa đoán)" }, { value: "straight", label: "A: đi thẳng" }, { value: "toward", label: "B: gập lại gần pháp tuyến" }, { value: "away", label: "C: gập ra xa pháp tuyến" }], onChange: guessPath },
    { type: "slider", key: "aimChest", label: "Độ nghiêng của đèn (góc tới i)", ...RANGE.aimChest, unit: "°", digits: 1, visible: show("chest"), onChange: quiet, onCommit: commit },
    { type: "slider", key: "depth", label: "Hồ sâu", ...RANGE.depth, unit: "m", digits: 1, visible: show("chest"), onChange: quiet, onCommit: commit },
    { type: "button", label: "Đổi rương khác", visible: show("chest"), action: (s, api) => another(s, api, "next-chest") },
    // 2
    { type: "select", key: "tool", label: "Dụng cụ của Na", visible: show("fish"), options: [{ value: "net", label: "Vợt cán thẳng" }, { value: "lamp", label: "Đèn đội đầu" }], onChange: s => pickTool(s, s.tool) },
    { type: "slider", key: "aimFish", label: "Hướng ngắm (so với pháp tuyến)", ...RANGE.aimFish, unit: "°", digits: 1, visible: show("fish"), onChange: s => { quiet(s); s.struck = false; s._cast = 0; } },
    { type: "button", label: "Vợt / Rọi", primary: true, visible: show("fish"), action: cast },
    { type: "button", label: "Đổi con cá khác", visible: show("fish"), action: (s, api) => another(s, api, "next-fish") },
    // 3 and the free lab
    { type: "slider", key: "angle", label: "Góc tới i", ...RANGE.angle, unit: "°", digits: 1, visible: show("liquid", "none"), onChange: quiet, onCommit: commit },
    { type: "checkbox", key: "below", label: "Đặt đèn ở phía dưới, rọi lên", visible: show("liquid", "none"), onChange: s => { quiet(s); if (s.mission === "none") swapRoles(s); }, onCommit: commit },
    { type: "button", label: "Ghi số đo", primary: true, visible: show("liquid"), disabled: s => s.liquidSolved, action: writeDown },
    { type: "select", key: "liquidAnswer", label: "Theo em, đó là chất nào?", visible: show("liquid"), disabled: s => !canAnswer(s), options: [{ value: "none", label: "(chưa trả lời)" }, ...LIQUIDS.map(l => ({ value: l.value, label: `${l.label} (n = ${index(l.n)})` }))], onChange: (s, api) => { if (s.liquidAnswer !== "none") nameLiquid(s, api, s.liquidAnswer); } },
    { type: "button", label: "Đổi chất khác", visible: show("liquid"), action: (s, api) => another(s, api, "next-liquid") },
    { type: "heading", label: "Môi trường 1 (chứa tia tới)", visible: show("none") },
    { type: "select", key: "medium1", label: "Chất 1", options: mediaOptions, visible: show("none"), onChange: preset("medium1", "n1"), onCommit: commit },
    { type: "slider", key: "n1", label: "Chiết suất n₁", ...RANGE.n1, visible: show("none"), onChange: tune("medium1", "n1"), onCommit: commit },
    { type: "heading", label: "Môi trường 2 (chứa tia khúc xạ)", visible: show("none") },
    { type: "select", key: "medium2", label: "Chất 2", options: mediaOptions, visible: show("none"), onChange: preset("medium2", "n2"), onCommit: commit },
    { type: "slider", key: "n2", label: "Chiết suất n₂", ...RANGE.n2, visible: show("none"), onChange: tune("medium2", "n2"), onCommit: commit },
    // 4
    { type: "select", key: "guessDive", label: "Em đoán: nghiêng đèn thêm mãi thì sao?", visible: show("diver"), options: [{ value: "none", label: "(chưa đoán)" }, { value: "always", label: "Lúc nào cũng còn tia ló ra" }, { value: "vanish", label: "Tới một góc nào đó, hết tia ló" }] },
    { type: "slider", key: "aimDive", label: "Độ nghiêng của đèn (góc tới i)", ...RANGE.aimDive, unit: "°", digits: 1, visible: show("diver"), onChange: quiet, onCommit: commit },
    // 5
    { type: "select", key: "core", label: "Sợi làm bằng", visible: show("fibre"), options: Object.entries(CORES).map(([value, c]) => ({ value, label: `${c.label} (n = ${index(c.n)})` })), onCommit: commit },
    { type: "slider", key: "aimFibre", label: "Đèn lệch khỏi trục sợi", ...RANGE.aimFibre, unit: "°", digits: 0, visible: show("fibre"), onChange: quiet, onCommit: commit },
    { type: "slider", key: "bendY", label: "Nâng giữa sợi lên cao", ...RANGE.bendY, unit: "m", visible: show("fibre"), onChange: quiet, onCommit: commit },
    { type: "slider", key: "bendX", label: "Đẩy giữa sợi sang ngang", ...RANGE.bendX, unit: "m", visible: show("fibre"), onChange: quiet, onCommit: commit },
  ],
  readouts: [
    { label: "Góc tới i", value: s => { const b = boundary(s); return !b ? "–" : b.i === undefined ? "?" : `${fmt(b.i, 1)}°`; } },
    { label: "Góc khúc xạ r", value: s => { const b = boundary(s); return !b ? "–" : b.hide ? "?" : b.r === null ? "không có" : `${fmt(b.r, 1)}°`; } },
    { label: "Góc giới hạn (góc tới hạn)", value: s => { const b = boundary(s); return !b || b.hide || b.veil ? "?" : b.critical === null ? "không có" : `${fmt(b.critical, 1)}°`; } },
    { label: "Phần ánh sáng phản xạ", value: s => { const b = boundary(s); return !b || b.hide || b.veil ? "?" : `${fmt(b.reflected * 100, 1)} %`; } },
  ],
  pointer: {
    down(p, s, api, view) {
      wake(s);
      const g = geo(view, s);
      const b = buttons(s, g).find(q => inButton(q, p));
      if (b && b.kind !== "token") { press(s, api, b); return false; }
      if (b) { s._drag = { token: b.m.value, x: p.x, y: p.y, x0: p.x, y0: p.y }; return true; }
      const what = grab(s, g, p);
      if (!what) return false;
      s._say = null;
      s._drag = { what };
      // take the torch itself without a jump; elsewhere the beam comes to the finger
      if (what === "torch") aim(s, g, p);
      return true;
    },
    move(p, s, api, view) {
      const d = s._drag;
      if (!d) return;
      const g = geo(view, s);
      if (d.token) { d.x = p.x; d.y = p.y; return; }
      if (d.what === "bend") { s.bendX = within(g.wx(p.x), RANGE.bendX); s.bendY = within(g.wy(p.y), RANGE.bendY); } else aim(s, g, p);
      api.sync();
    },
    up(p, s, api, view) {
      const d = s._drag;
      s._drag = null;
      if (!d) return;
      const g = geo(view, s);
      if (d.token) {
        if (Math.hypot(p.x - d.x0, p.y - d.y0) < 8) { s._say = ["Kéo chất này lên phía trên hoặc phía dưới mặt phân cách.", "Thả vào nửa nào thì nửa đó đổi thành chất ấy."]; return; }
        if (p.y < g.trayY && p.y > g.textTo && p.x > 0 && p.x < g.w) pour(s, api, d.token, p.y < g.O.y);
        return;
      }
      if (d.what === "bend") api.emit("fibre-bent", { x: s.bendX, y: s.bendY });
      else api.emit("aim", { angle: s[{ chest: "aimChest", fish: "aimFish", diver: "aimDive", fibre: "aimFibre" }[g.scene] ?? "angle"], mission: MISSION_IDS.indexOf(s.mission) + 1 });
      commit(s, api);
    },
    hover(p, s, api, view) {
      s._hover = p;
      const g = geo(view, s);
      const b = buttons(s, g).find(q => inButton(q, p));
      if (surface[0]) surface[0].style.cursor = b && b.kind !== "token" ? "pointer" : b || grab(s, g, p) ? "grab" : "default";
    },
  },
  draw(ctx, s, view) {
    wake(s);
    const g = geo(view, s);
    const t = s._clock;
    scenery(ctx, g, s);
    if (g.scene !== "lab") alive(ctx, g, s, g.scene === "chest" ? within(s.depth, RANGE.depth) : 1.9);
    SCENES[g.scene](ctx, g, s, t);
    headline(ctx, g, s);
    if (g.scene === "lab") { ctx.fillStyle = "rgba(4,22,34,.92)"; ctx.fillRect(0, g.trayY, g.w, g.tray); }
    for (const b of buttons(s, g)) drawButton(ctx, g, s, b);
    footer(ctx, g);
    const d = s._drag;
    if (d?.token) {
      const m = MEDIA.find(q => q.value === d.token);
      const z = g.small ? 34 : 54;
      ctx.fillStyle = "rgba(245,253,252,.97)"; box(ctx, d.x - z, d.y - z * 0.9, z * 2, z * 1.3, 10); ctx.fill(); ctx.strokeStyle = AMBER; ctx.lineWidth = 2; ctx.stroke();
      swatch(ctx, d.x, d.y - z * 0.45, z * 0.6, m.value); fitted(ctx, m.label, d.x, d.y + z * 0.17, z * 1.8, { size: g.small ? 11 : 14, weight: 700, color: "#17323f", align: "center" });
    }
  },
});
