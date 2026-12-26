import { mount, fmt, clamp } from "../../kit/v1/kit.js";
import {
  SEATS, SEAT_STEP, BEAM_HALF, PIVOT_H, THINGS, ORDER, RANGE, ANSWER, GUESSES, GIFTS, MISSIONS,
  initialState, sanitize, seatOf, massOf, weight, distance, solve, seatLoad, sit, swing, restAngle, explain,
  canWeigh, giftChoices, answerGift, nextGift, startMission, missionMet,
} from "./model.js";

const FONT = 'system-ui, -apple-system, "Segoe UI", Roboto, sans-serif';
const BLUE = "#2563d9"; // left side
const ORANGE = "#d9601a"; // right side
const GREEN = "#15845a";
const PURPLE = "#6a45d8";
const INK = "#1f2a44";
const TAU = Math.PI * 2;
const TINT = { cat: "#f2a33c", sand: "#e0b04a", child: "#35a867", dad: "#4b7bec", elephant: "#8a99b3", gift: "#c559c9" };
const HEIGHT = { cat: 40, sand: 34, child: 74, dad: 96, elephant: 90, gift: 36 }; // where the next one sits
const UNDER = ["elephant", "dad", "child", "gift", "sand", "cat"]; // who carries whom; says nothing about the hidden mass
const STIFF = ["sand", "gift"]; // things, not riders: they tilt with the plank
const WIDTH = { cat: 36, sand: 38, child: 46, dad: 60, elephant: 110, gift: 44 };
const MISSION_IDS = Object.keys(MISSIONS).filter(id => id !== "none");
const sideColor = side => (side < 0 ? BLUE : ORANGE);
const sideName = side => (side < 0 ? "trái" : "phải");
const easeOut = t => 1 - (1 - t) ** 3;
const rnd = (a, b) => { const v = Math.sin(a * 12.9898 + b * 78.233) * 43758.5453; return v - Math.floor(v); };

// ---------- layout ----------
function geo(view, s) {
  const { w, h } = view;
  const small = w < 560 || h < 470;
  const foot = small ? 12 : 18;
  const matH = small ? 66 : 112;
  const matY = h - foot - matH;
  const chipH = small ? 25 : 38;
  const arrowMax = small ? 26 : 58;
  const top = small ? 80 : 128; // headline and moment bars live above this line
  let ground = matY - chipH - arrowMax - (small ? 2 : 12);
  const S = Math.max(20, Math.min(w / 4.74, (ground - top) / 1.5)); // px per metre
  ground -= Math.max(0, ground - top - 3 * S) * 0.5; // a tall stage: more grass in front, less empty sky
  const pivot = { x: w / 2, y: ground - PIVOT_H * S };
  const u = S * (small ? 0.0088 : 0.0083) * (s._fit ?? 1); // px per drawing unit
  const T = small ? 9 : 16; // plank thickness
  const D = small ? 6 : 10; // depth of its top face
  return { small, w, h, foot, matH, matY, chipH, arrowMax, top, ground, S, pivot, u, T, D, seatY: -T / 2 - D * 0.35 };
}

/** Riders are drawn smaller when a tall pair, or one at the raised end, would reach the headline. */
function fitRiders(s, g) {
  let k = 1;
  const full = g.u / (s._fit ?? 1);
  for (let seat = -SEATS; seat <= SEATS; seat++) {
    const riders = ORDER.filter(item => seat && seatOf(s, item) === seat);
    if (!riders.length) continue;
    const tall = riders.reduce((sum, item) => sum + HEIGHT[item] * scaleOf(s, item), 9) * full;
    const raise = seat * restAngle(s) < 0 ? distance(seat) * g.S * Math.sin(Math.abs(restAngle(s))) : 0;
    k = Math.min(k, (g.pivot.y + g.seatY - raise - g.top + 3) / tall);
  }
  const want = clamp(k, 0.4, 1);
  const dt = clamp(s._clock - (s._fitAt ?? -1), 0, 1);
  s._fitAt = s._clock;
  s._fit = (s._fit ?? want) + (want - (s._fit ?? want)) * (1 - Math.exp(-9 * dt));
}

const slotOf = (g, item) => {
  const cw = Math.min(150, (g.w - 8) / ORDER.length);
  const x0 = (g.w - cw * ORDER.length) / 2;
  const k = ORDER.indexOf(item);
  return { x: x0 + k * cw, y: g.matY, w: cw, h: g.matH, cx: x0 + (k + 0.5) * cw, base: g.matY + g.matH - (g.small ? 27 : 38) };
};

/** A point of the plank's own frame (along, up is negative) in canvas pixels. */
const onPlank = (g, angle, along, y) => ({
  x: g.pivot.x + along * Math.cos(angle) - y * Math.sin(angle),
  y: g.pivot.y + along * Math.sin(angle) + y * Math.cos(angle),
});

const scaleOf = (s, item) => {
  const r = { child: RANGE.childMass, elephant: RANGE.elephantMass }[item];
  return r ? 0.92 + (0.16 * (massOf(s, item) - r.min)) / (r.max - r.min) : 1;
};

/** Where everybody stands right now: seat, stacking, slide, flight and drag all applied. */
function places(s, g) {
  const angle = s._body?.angle ?? 0;
  const out = [];
  for (const item of ORDER) {
    const seat = seatOf(s, item);
    const k = scaleOf(s, item);
    let at;
    if (seat) {
      // the bigger one sits below
      const below = UNDER.slice(0, UNDER.indexOf(item)).filter(o => seatOf(s, o) === seat);
      const lift = below.reduce((sum, o) => sum + (HEIGHT[o] - 3) * scaleOf(s, o), 0) * g.u;
      const slide = s._slide?.[item] ?? seat;
      const hop = (s._hop?.[item]?.y ?? 0) * g.S;
      const p = onPlank(g, angle, slide * SEAT_STEP * g.S, g.seatY);
      // riders sit half upright on a tilted plank, and so does whoever sits on top of them
      const rot = below.length || !STIFF.includes(item) ? angle * 0.5 : angle;
      at = { x: p.x + (lift + hop) * Math.sin(rot), y: p.y - (lift + hop) * Math.cos(rot), rot, k, z: 10 + (below.length ? 40 : 0) - WIDTH[item] / 20 };
    } else {
      const slot = slotOf(g, item);
      // on the mat the small ones are drawn larger, so that every one of them is easy to grab
      const tall = g.small ? 27 + 0.12 * HEIGHT[item] : 42 + 0.44 * HEIGHT[item];
      at = { x: slot.cx, y: slot.base, rot: 0, k: (k * tall) / (HEIGHT[item] * g.u), z: 60 };
    }
    const f = s._fly?.[item];
    if (f && f.t < 1) {
      const e = easeOut(f.t);
      at = { ...at, x: f.x + (at.x - f.x) * e, y: f.y + (at.y - f.y) * e - Math.sin(Math.PI * f.t) * 26 * g.u, rot: at.rot * e, k: f.k + (at.k - f.k) * e, z: 70 };
    }
    const d = s._drag;
    if (d?.item === item && d.moved && !seat) at = { x: d.x + d.ox, y: d.y + d.oy, rot: Math.sin((s._clock ?? 0) * 9) * 0.05, k: k * 1.06, z: 90 };
    out.push({ item, seat, ...at, w: WIDTH[item] * at.k * g.u, h: (HEIGHT[item] + 8) * at.k * g.u });
  }
  return out.sort((a, b) => a.z - b.z);
}

/** Buttons drawn in the scene. Each also exists in the panel. */
function buttons(s, g) {
  const out = [];
  const r = g.small ? 9.5 : 14;
  MISSION_IDS.forEach((id, i) => {
    out.push({ id: `mission-${id}`, kind: "badge", mission: id, n: i + 1, x: g.w - (g.small ? 6 : 14) - r - (MISSION_IDS.length - 1 - i) * (r * 2 + (g.small ? 4 : 8)), y: g.small ? 14 : 24, r });
  });
  const anyone = ORDER.some(item => seatOf(s, item) !== 0);
  const pill = (id, text, cx, y, w, more) => out.push({ id, kind: "pill", text, x: cx - w / 2, y, w, h: g.small ? 26 : 40, ...more });
  if (s.held && anyone) {
    const w = Math.min(g.small ? 112 : 196, (g.w - 24) / 3);
    const gap = g.small ? 5 : 12;
    [["left", g.small ? "Trái xuống" : "Bên trái xuống", -1], ["level", g.small ? "Nằm ngang" : "Vẫn nằm ngang", 0], ["right", g.small ? "Phải xuống" : "Bên phải xuống", 1]].forEach(([value, text, tilt], i) =>
      pill(`guess-${value}`, text, g.w / 2 + (i - 1) * (w + gap), g.small ? 50 : 72, w, { guess: value, tilt }));
  }
  if (!s.held && s._body?.rest && canWeigh(s)) {
    const w = g.small ? 60 : 92;
    giftChoices(s).forEach((kg, i) => pill(`answer-${kg}`, `${fmt(kg, 0)} kg`, g.w / 2 + (i - 1.5) * (w + (g.small ? 6 : 10)), g.top + (g.small ? 1 : 6), w, { kg }));
  } else if (!s.held && s.giftSolved && seatOf(s, "gift") !== 0 && s._body?.rest) {
    pill("next-gift", "Đổi hộp quà khác", g.w / 2, g.top + (g.small ? 1 : 6), g.small ? 128 : 180, {});
  }
  if (anyone || !s.held) {
    const w = g.small ? 40 : 90;
    pill("lock", g.small ? (s.held ? "Thả" : "Giữ") : s.held ? "Thả ra" : "Giữ lại", g.w / 2, g.ground + (g.small ? 8 : 16), w, { lock: true, h: g.small ? 34 : 36 });
  }
  return out;
}
const inButton = (b, p, pad = 0) =>
  b.kind === "badge" ? Math.hypot(p.x - b.x, p.y - b.y) <= b.r + 5 : p.x >= b.x - pad && p.x <= b.x + b.w + pad && p.y >= b.y - pad && p.y <= b.y + b.h + pad;

function itemAt(s, g, p) {
  const slot = ORDER.find(item => { const q = slotOf(g, item); return !seatOf(s, item) && p.x >= q.x && p.x < q.x + q.w && p.y >= q.y - 6; });
  if (slot) return slot;
  const pad = g.small ? 9 : 5;
  const hits = places(s, g).filter(a => a.seat && Math.abs(p.x - a.x) < Math.max(a.w / 2, 13) + pad && p.y < a.y + pad && p.y > a.y - a.h - pad);
  // neighbours overlap on a narrow stage: the one whose middle is nearest wins
  hits.sort((a, b) => Math.hypot(p.x - a.x, (p.y - (a.y - a.h / 2)) * 0.8) - Math.hypot(p.x - b.x, (p.y - (b.y - b.h / 2)) * 0.8));
  return hits[0]?.item ?? null;
}

// ---------- what the learner does ----------
const signature = s => ORDER.map(item => (seatOf(s, item) ? `${item}${seatOf(s, item)}x${massOf(s, item)}` : "")).join("|");

// A state that arrives from the host shows its end position at once and reports nothing.
function wake(s) {
  if (s._body) return;
  s._clock = 0;
  s._body = { angle: restAngle(s), omega: 0, rest: true };
  s._seen = {};
  s._won = {};
  s._props = s.held ? 1 : 0;
  s._given = signature(s); // the arrangement the learner was handed: balancing it is no achievement
  if (s.held) return;
  s._seen[signature(s)] = true;
  if (missionMet(s, s.mission)) s._won[s.mission] = true;
}

/** Something on the plank changed by the learner's hand: let it move, then judge the outcome. */
function disturb(s) {
  wake(s);
  s._body.rest = false;
  s._pending = true;
  s._armed = false; // a guess counts only for the arrangement it was made for
  s._verdict = "";
  s._msg = "";
  s._party = null;
  s._done = "";
  s._wait = 0.35; // s, so that a slider on the move is not judged at every tick
}

function flyFrom(s, item) {
  const p = s._last?.[item];
  if (p) (s._fly ??= {})[item] = { x: p.x, y: p.y, k: p.k, t: 0 };
}

function release(s, api, guess) {
  if (!s.held) return;
  wake(s);
  s.guess = guess;
  s.held = false;
  disturb(s);
  s._armed = guess !== "none";
  s._shown = 0;
  api.sync();
  api.emit("released", { guess: { none: 0, left: 1, level: 2, right: 3 }[guess] }, "action");
}

function hold(s, api) {
  if (s.held) return;
  disturb(s);
  s._pending = false;
  s.held = true;
  s.guess = "none";
  api.sync();
  api.emit("held", {}, "action");
}

function pickMission(s, id) {
  wake(s);
  for (const item of ORDER) flyFrom(s, item);
  startMission(s, id);
  if (s.mission !== "none") s._given = signature(s);
  disturb(s);
  s._pending = !s.held;
}

function answer(s, api, kg) {
  if (!canWeigh(s)) return;
  s.giftAnswer = kg;
  const right = answerGift(s, kg);
  s._msg = right
    ? `Đúng rồi, hộp quà nặng ${fmt(kg, 0)} kg! Chiếc bập bênh vừa làm việc như một cái cân.`
    : wrongAnswer(s, kg);
  s._tone = right ? "good" : "warn";
  api.sync();
  api.emit("gift-weighed", { answer: kg, mass: massOf(s, "gift"), correct: right ? 1 : 0 }, "result");
  if (right) {
    s._party = { t: 0, big: true };
    finishMission(s, api);
  }
}

function wrongAnswer(s, kg) {
  const seat = seatOf(s, "gift");
  const d = distance(seat);
  const need = (seat < 0 ? solve(s).right : solve(s).left).moment;
  const alone = (seat < 0 ? solve(s).left : solve(s).right).items.length === 1;
  const sum = `${fmt(weight(kg), 0)} N × ${fmt(d)} m = ${fmt(weight(kg) * d, 0)} N·m`;
  return alone
    ? `Chưa đúng: nếu hộp nặng ${fmt(kg, 0)} kg thì ${sum}, còn bên kia là ${fmt(need, 0)} N·m.`
    : `Chưa đúng: ${sum}, cộng với bạn ngồi cùng bên chưa bằng ${fmt(need, 0)} N·m của bên kia.`;
}

function finishMission(s, api) {
  if (s.mission === "none" || s._won[s.mission] || !missionMet(s, s.mission)) return;
  s._won[s.mission] = true;
  s._party = { t: 0, big: true };
  s._done = MISSION_IDS.every(id => s._won[id]) ? "Xong cả ba nhiệm vụ! " : `Xong nhiệm vụ ${MISSION_IDS.indexOf(s.mission) + 1}! `;
  api.emit("mission-done", { mission: MISSION_IDS.indexOf(s.mission) + 1 }, "goal");
}

/** The plank has come to rest after a change: report it, check the guess, the balance, the mission. */
function judge(s, api) {
  s._pending = false;
  const r = solve(s);
  const sig = signature(s);
  const fresh = !s._seen[sig];
  s._seen[sig] = true;
  if (fresh && r.count) api.emit("settled", { momentLeft: r.left.moment, momentRight: r.right.moment, lean: r.lean }, "result");
  if (s._armed && r.count) {
    s._armed = false;
    const right = GUESSES[s.guess] === r.lean;
    s._verdict = right ? "right" : "wrong";
    if (right && fresh) api.emit("prediction-correct", { lean: r.lean }, "goal");
  }
  if (r.lean === 0 && r.count) {
    s._party = { t: 0, big: false };
    if (fresh && sig !== s._given) api.emit("balanced", { moment: r.left.moment, massLeft: r.left.mass, massRight: r.right.mass }, "goal");
  }
  finishMission(s, api);
  api.sync();
}

function tapItem(s, api, item) {
  (s._hop ??= {})[item] = { y: 0, v: 1.5 };
  const seat = seatOf(s, item);
  if (item === "sand") {
    const { min, max, step } = RANGE.sandMass;
    s.sandMass = s.sandMass + step > max ? min : s.sandMass + step;
    if (seat) disturb(s);
    say(s, item, s.sandMass === min ? "Đổ bớt cát: 5 kg" : `Thêm cát: ${fmt(s.sandMass, 0)} kg`);
    api.sync();
    api.emit("param", { key: "sandMass", value: s.sandMass }, "param");
    return;
  }
  if (item === "gift" && !s.giftSolved) return say(s, item, "Nặng bao nhiêu? Cân thử đi!");
  const kg = `${fmt(massOf(s, item), 0)} kg`;
  const [force, d] = [weight(massOf(s, item)), distance(seat)];
  say(s, item, seat && !s.held ? `${fmt(force, 0)} N × ${fmt(d)} m = ${fmt(force * d, 0)} N·m` : seat ? `${kg}, cách trục ${fmt(d)} m` : item === "cat" ? `Meo! ${kg}` : `${kg}. Kéo lên bập bênh nhé!`);
}
const say = (s, item, text) => { s._say = { item, text, t: 2.6 }; };

function pressButton(s, api, b) {
  if (b.mission) {
    const id = s.mission === b.mission ? "none" : b.mission;
    pickMission(s, id);
    api.sync();
    api.emit("param", { key: "mission", value: s.mission }, "param");
  } else if (b.guess) release(s, api, b.guess);
  else if (b.kg) answer(s, api, b.kg);
  else if (b.id === "next-gift") anotherGift(s, api);
  else if (b.lock) s.held ? release(s, api, s.guess) : hold(s, api); // keep a guess made in the panel
}

function anotherGift(s, api) {
  nextGift(s);
  if (seatOf(s, "gift")) disturb(s);
  api.sync();
  api.emit("gift-changed", { gift: s.giftNo }, "action");
}

// ---------- characters: front view, sitting; origin at the bottom centre, y up is negative ----------
const rr = (ctx, x, y, w, h, r) => { ctx.beginPath(); ctx.roundRect(x, y, w, h, r); };
const oval = (ctx, x, y, a, b, rot = 0) => { ctx.beginPath(); ctx.ellipse(x, y, a, b, rot, 0, TAU); ctx.fill(); };
const stroke = (ctx, color, width, ...pts) => {
  ctx.strokeStyle = color; ctx.lineWidth = width; ctx.lineCap = "round"; ctx.lineJoin = "round";
  ctx.beginPath(); ctx.moveTo(pts[0], pts[1]);
  if (pts.length === 6) ctx.quadraticCurveTo(...pts.slice(2)); else for (let i = 2; i < pts.length; i += 2) ctx.lineTo(pts[i], pts[i + 1]);
  ctx.stroke();
};
const shade = (ctx, y0, y1, a, b) => { const g = ctx.createLinearGradient(0, y0, 0, y1); g.addColorStop(0, a); g.addColorStop(1, b); return g; };
const print = (ctx, text, y, size, color) => {
  ctx.fillStyle = color; ctx.font = `800 ${size}px ${FONT}`; ctx.textAlign = "center"; ctx.textBaseline = "middle"; ctx.fillText(text, 0, y);
};

/** Eyes and mouth. mood: calm, up (thrilled), down (squeezed), level (happy). */
function face(ctx, y, gap, size, mood, mouthY = y + size * 4) {
  ctx.fillStyle = ctx.strokeStyle = "#2a2233";
  ctx.lineCap = "round"; ctx.lineWidth = size * 0.8;
  for (const x of [-gap, gap]) {
    if (mood === "level") { ctx.beginPath(); ctx.arc(x, y + size * 0.6, size * 1.3, Math.PI * 1.1, Math.PI * 1.9); ctx.stroke(); }
    else if (mood === "down") { ctx.beginPath(); ctx.moveTo(x - size, y); ctx.lineTo(x + size, y); ctx.stroke(); }
    else { oval(ctx, x, y, size, size * (mood === "up" ? 1.45 : 1.15)); ctx.fillStyle = "#fff"; oval(ctx, x + size * 0.35, y - size * 0.45, size * 0.36, size * 0.36); ctx.fillStyle = "#2a2233"; }
  }
  if (mouthY == null) return;
  ctx.beginPath();
  if (mood === "up") { ctx.ellipse(0, mouthY, size * 1.7, size * 2, 0, 0, TAU); ctx.fillStyle = "#a03044"; ctx.fill(); }
  else if (mood === "down") { ctx.moveTo(-size * 1.6, mouthY); ctx.quadraticCurveTo(0, mouthY - size, size * 1.6, mouthY); ctx.stroke(); }
  else { ctx.arc(0, mouthY - size * 1.4, size * (mood === "level" ? 2.6 : 2.1), Math.PI * 0.18, Math.PI * 0.82); ctx.stroke(); }
}

function drawCat(ctx, mood, clock, kg) {
  const wag = Math.sin(clock * 3) * 5;
  stroke(ctx, "#e08c26", 5, 11, -5, 27, -4, 22 + wag * 0.5, -23);
  ctx.fillStyle = shade(ctx, -28, 0, "#f7b552", "#ec9630"); oval(ctx, 0, -12, 14, 13);
  ctx.fillStyle = "#fff1d8"; oval(ctx, 0, -10, 7.5, 9);
  ctx.fillStyle = "#f7b552"; oval(ctx, -7, -2.6, 5.4, 3.4); oval(ctx, 7, -2.6, 5.4, 3.4);
  for (const k of [-1, 1]) {
    ctx.fillStyle = "#ec9630"; ctx.beginPath(); ctx.moveTo(k * 14, -30); ctx.lineTo(k * 12.5, -46); ctx.lineTo(k * 3, -39); ctx.closePath(); ctx.fill();
    ctx.fillStyle = "#ffcfc4"; ctx.beginPath(); ctx.moveTo(k * 11.6, -34); ctx.lineTo(k * 11, -42); ctx.lineTo(k * 6, -38.6); ctx.closePath(); ctx.fill();
  }
  ctx.fillStyle = shade(ctx, -42, -18, "#fabd5f", "#f0a03a"); oval(ctx, 0, -29, 15, 12.5);
  for (const x of [-4, 0, 4]) stroke(ctx, "#c96f18", 1.8, x, -41, x * 0.9, -36);
  ctx.fillStyle = "#fff1d8"; oval(ctx, 0, -24, 6, 4.4);
  face(ctx, -31, 6, 1.7, mood, mood === "up" ? -22 : -21.5);
  ctx.fillStyle = "#d8615f"; oval(ctx, 0, -26.4, 1.9, 1.3);
  for (const k of [-1, 1]) { stroke(ctx, "rgba(90,60,30,.55)", 0.8, k * 8, -25.5, k * 18, -27); stroke(ctx, "rgba(90,60,30,.55)", 0.8, k * 8, -24, k * 18, -22.5); }
  if (kg) { ctx.fillStyle = "#d64545"; rr(ctx, -9, -17.5, 18, 3.4, 1.7); ctx.fill(); print(ctx, kg, -9.5, 7.4, "#8a4a10"); }
}

function drawSand(ctx, mass, kg) {
  const f = (mass - RANGE.sandMass.min) / (RANGE.sandMass.max - RANGE.sandMass.min);
  ctx.fillStyle = "#8c1f2c"; oval(ctx, 0, -30, 18, 4.6);
  ctx.save(); // sand: a low level seen inside the rim, or a heap
  ctx.beginPath(); ctx.rect(-18, -60, 36, 30.4); ctx.ellipse(0, -30, 18, 4.6, 0, 0, TAU); ctx.clip();
  ctx.fillStyle = shade(ctx, -46, -26, "#f6d889", "#d9aa49");
  ctx.beginPath(); ctx.moveTo(-17, -28.5); ctx.quadraticCurveTo(-7, -28.5 - 26 * f, 0, -29 - 14 * f); ctx.quadraticCurveTo(8, -28.5 - 24 * f, 17, -28.5); ctx.quadraticCurveTo(0, -23.6, -17, -28.5); ctx.fill();
  ctx.fillStyle = "#b98a34";
  for (let i = 0; i < 10; i++) ctx.fillRect(-12 + rnd(i, 3) * 24, -30 - rnd(i, 5) * 9 * f, 1.2, 1.2);
  ctx.restore();
  stroke(ctx, "#c9d2df", 2, -17.5, -29, 0, -29 - 26, 17.5, -29);
  ctx.fillStyle = shade(ctx, -30, 0, "#ef5a5f", "#c7323f");
  ctx.beginPath(); ctx.moveTo(-18, -30); ctx.quadraticCurveTo(0, -21.5, 18, -30); ctx.lineTo(13.5, -2); ctx.quadraticCurveTo(0, 2, -13.5, -2); ctx.closePath(); ctx.fill();
  stroke(ctx, "#ff9a9d", 1.8, -18, -30, 0, -21.6, 18, -30);
  ctx.fillStyle = "rgba(255,255,255,.28)"; ctx.beginPath(); ctx.moveTo(-14, -25); ctx.lineTo(-10, -24); ctx.lineTo(-8.4, -3); ctx.lineTo(-11, -3.4); ctx.closePath(); ctx.fill();
  if (kg) print(ctx, kg, -11.5, 8.6, "#fff");
}

/** A person: child and father share the build, not the look. */
function drawPerson(ctx, mood, p, kg) {
  const { body, bh, head, skin, shirt, trouser, shoe } = p;
  const top = -bh; // shoulders
  const up = mood === "up";
  ctx.fillStyle = trouser; // thighs, foreshortened, then the soles
  oval(ctx, -body * 0.56, -10, body * 0.52, 9); oval(ctx, body * 0.56, -10, body * 0.52, 9);
  const armY = top + 7;
  for (const k of [-1, 1]) {
    const hand = up ? [k * (body + 13), top - 17] : [k * body * 0.72, -13];
    stroke(ctx, shirt[1], p.arm, k * (body - 3), armY, k * (body + (up ? 8 : 9)), up ? top - 2 : top + bh * 0.42, ...(up ? [k * (body + 10), top - 9] : [k * body * 0.86, -17]));
    ctx.fillStyle = skin; oval(ctx, hand[0], hand[1], p.arm * 0.52, p.arm * 0.52);
  }
  ctx.fillStyle = shade(ctx, top, -6, ...shirt);
  rr(ctx, -body, top, body * 2, bh - 7, [body * 0.55, body * 0.55, 7, 7]); ctx.fill();
  p.front?.(ctx, top);
  for (const k of [-1, 1]) {
    ctx.fillStyle = shoe; oval(ctx, k * body * 0.62, -6.6, p.foot, 7.4, k * 0.12);
    ctx.fillStyle = "rgba(255,255,255,.75)"; oval(ctx, k * body * 0.62, -5.4, p.foot * 0.62, 4.6, k * 0.12);
  }
  ctx.fillStyle = "#e2ab80"; ctx.fillRect(-5, top - 5, 10, 8); // neck
  const hy = top - head * 0.86;
  p.back?.(ctx, hy);
  ctx.fillStyle = skin;
  oval(ctx, -head, hy + 1, 3.4, 4.2); oval(ctx, head, hy + 1, 3.4, 4.2);
  oval(ctx, 0, hy, head, head * 0.98);
  ctx.fillStyle = "rgba(230,90,90,.26)"; oval(ctx, -head * 0.58, hy + head * 0.32, 3.6, 2.5); oval(ctx, head * 0.58, hy + head * 0.32, 3.6, 2.5);
  p.hair(ctx, hy);
  face(ctx, hy + 1, head * 0.38, head * 0.13, mood, hy + head * 0.56);
  p.over?.(ctx, hy);
  if (kg) print(ctx, kg, top + bh * 0.42, p.print, "#fff");
}

const CHILD = {
  body: 15, bh: 40, head: 17, arm: 7, foot: 7.6, print: 9.4, skin: "#f7cda6", shirt: ["#4cc27f", "#2a965a"], trouser: "#33508f", shoe: "#e5484d",
  hair(ctx, y) {
    ctx.fillStyle = "#3a2618";
    ctx.beginPath(); ctx.arc(0, y - 1.5, 17.6, Math.PI * 1.03, Math.PI * 1.97); ctx.quadraticCurveTo(8, y - 13, 2, y - 7); ctx.quadraticCurveTo(-7, y - 5, -17, y - 3.5); ctx.closePath(); ctx.fill();
    ctx.fillStyle = "#f5c518"; ctx.beginPath(); ctx.arc(0, y - 6, 17.8, Math.PI * 1.02, Math.PI * 1.98); ctx.closePath(); ctx.fill(); // cap
    ctx.fillStyle = "#e0a80a"; rr(ctx, -19, y - 8.2, 38, 4.2, 2.1); ctx.fill();
    oval(ctx, 0, y - 23.6, 2.2, 1.6);
  },
};
const DAD_LOOK = {
  body: 21, bh: 55, head: 18, arm: 9, foot: 9.4, print: 11, skin: "#f0bd92", shirt: ["#6d9bff", "#3a64cf"], trouser: "#5b4636", shoe: "#3b2d24",
  front(ctx, top) { ctx.fillStyle = "#fff"; ctx.beginPath(); ctx.moveTo(-8, top); ctx.lineTo(0, top + 10); ctx.lineTo(8, top); ctx.closePath(); ctx.fill(); ctx.fillStyle = "#e2ab80"; ctx.beginPath(); ctx.moveTo(-5, top - 1); ctx.lineTo(0, top + 6); ctx.lineTo(5, top - 1); ctx.closePath(); ctx.fill(); },
  hair(ctx, y) {
    ctx.fillStyle = "#221a16";
    ctx.beginPath(); ctx.arc(0, y - 1, 18.8, Math.PI * 0.98, Math.PI * 2.02); ctx.lineTo(15, y - 6); ctx.quadraticCurveTo(6, y - 13, -4, y - 9); ctx.quadraticCurveTo(-12, y - 8, -15, y - 4); ctx.closePath(); ctx.fill();
  },
  over(ctx, y) {
    ctx.strokeStyle = "#2b3a67"; ctx.lineWidth = 1.5;
    for (const x of [-7, 7]) { ctx.beginPath(); ctx.arc(x, y + 1, 5.2, 0, TAU); ctx.stroke(); }
    stroke(ctx, "#2b3a67", 1.5, -1.8, y + 0.4, 1.8, y + 0.4);
    ctx.fillStyle = "#221a16"; rr(ctx, -6, y + 6.4, 12, 2.6, 1.3); ctx.fill(); // moustache
  },
};

function drawElephant(ctx, mood, clock, kg) {
  const flap = mood === "up" ? Math.sin(clock * 14) * 0.13 : Math.sin(clock * 1.7) * 0.05;
  stroke(ctx, "#74839c", 13, -26, -40, -40, -22, -33, -10); stroke(ctx, "#74839c", 13, 26, -40, 40, -22, 33, -10); // front legs hang at the sides
  ctx.fillStyle = shade(ctx, -56, 0, "#a4b2c9", "#7f8fa9"); oval(ctx, 0, -27, 34, 27);
  ctx.fillStyle = "#c3cede"; oval(ctx, 0, -20, 21, 17);
  for (const k of [-1, 1]) {
    ctx.save(); ctx.translate(k * 22, -66); ctx.rotate(k * (0.12 + flap));
    ctx.fillStyle = "#8494ad"; oval(ctx, k * 15, 3, 18, 24);
    ctx.fillStyle = "#e6b5bd"; oval(ctx, k * 15.5, 5, 11.5, 17);
    ctx.restore();
  }
  ctx.fillStyle = shade(ctx, -94, -40, "#b3c0d4", "#8f9fb8"); oval(ctx, 0, -65, 29, 26);
  stroke(ctx, "#6a7890", 2, -3, -90, -5, -97); stroke(ctx, "#6a7890", 2, 2, -90, 4, -98);
  for (const k of [-1, 1]) { // hind feet, soles towards us
    ctx.fillStyle = "#8f9fb8"; oval(ctx, k * 21, -11.5, 13, 11.5);
    ctx.fillStyle = "#d9c3c0"; oval(ctx, k * 21, -10, 8.6, 7.4);
    ctx.fillStyle = "#f6f1e8"; for (const t of [-7, 0, 7]) oval(ctx, k * 21 + t, -20.4 + Math.abs(t) * 0.3, 2.5, 1.9);
  }
  if (kg) print(ctx, kg, -31, 10.6, "#3e4d68");
  // the trunk: raised when it is lifted, hanging otherwise
  ctx.strokeStyle = "#8696b0"; ctx.lineWidth = 12; ctx.lineCap = "round";
  ctx.beginPath(); ctx.moveTo(0, -60);
  if (mood === "up") { ctx.bezierCurveTo(4, -38, 34, -42, 31, -72); } else { ctx.quadraticCurveTo(-1, -51, -4, -48.5); ctx.quadraticCurveTo(-9, -44, -17, -49 + Math.sin(clock * 1.7) * 2); }
  ctx.stroke();
  ctx.strokeStyle = "rgba(70,85,110,.4)"; ctx.lineWidth = 1.2;
  for (const y of [-57, -52.5, -48.5]) { ctx.beginPath(); ctx.moveTo(-5, y); ctx.quadraticCurveTo(0, y + 2, 5, y); ctx.stroke(); }
  face(ctx, -70, 13, 2.8, mood, null);
  ctx.fillStyle = "rgba(230,100,120,.28)"; oval(ctx, -19, -60, 5, 3.4); oval(ctx, 19, -60, 5, 3.4);
}

function drawGift(ctx, solved, kg, big) {
  ctx.fillStyle = shade(ctx, -34, 0, "#d472d8", "#a33da8"); rr(ctx, -19, -30, 38, 30, 3); ctx.fill();
  ctx.fillStyle = "#ffd84d"; ctx.fillRect(-4, -30, 8, 30);
  ctx.fillStyle = "#e58ae8"; rr(ctx, -22, -37, 44, 9, 3); ctx.fill();
  ctx.fillStyle = "#ffd84d"; ctx.fillRect(-4.6, -37, 9.2, 9);
  for (const k of [-1, 1]) { ctx.fillStyle = "#ffd84d"; ctx.beginPath(); ctx.moveTo(0, -37); ctx.bezierCurveTo(k * 6, -52, k * 20, -50, k * 15, -41); ctx.quadraticCurveTo(k * 10, -36, 0, -37); ctx.fill(); ctx.fillStyle = "#dba91c"; oval(ctx, k * 9.5, -42.4, 3.6, 2.2, k * 0.5); }
  ctx.fillStyle = "#f0bd2a"; oval(ctx, 0, -38.5, 3.8, 3.4);
  ctx.fillStyle = "#fff"; rr(ctx, solved ? -15 : -9.5, -24, solved ? 30 : 19, 18, 9); ctx.fill();
  print(ctx, solved ? kg ?? "" : "?", -14.6, solved ? (big ? 9.4 : 9) : 15, "#8a2a90");
}

function drawThing(ctx, item, s, { mood = "calm", clock = 0, printMass = false } = {}) {
  const kg = printMass ? `${fmt(massOf(s, item), 0)} kg` : null;
  if (item === "cat") drawCat(ctx, mood, clock, kg);
  else if (item === "sand") drawSand(ctx, massOf(s, item), kg);
  else if (item === "child") drawPerson(ctx, mood, CHILD, kg);
  else if (item === "dad") drawPerson(ctx, mood, DAD_LOOK, kg);
  else if (item === "elephant") drawElephant(ctx, mood, clock, kg);
  else drawGift(ctx, s.giftSolved, `${fmt(massOf(s, item), 0)} kg`, printMass);
}

// ---------- text ----------
function txt(ctx, text, x, y, { size = 13, weight: w = 400, color = INK, align = "left", halo } = {}) {
  ctx.font = `${w} ${size}px ${FONT}`; ctx.textAlign = align; ctx.textBaseline = "middle";
  if (halo) { ctx.strokeStyle = halo; ctx.lineWidth = Math.max(3, size * 0.28); ctx.lineJoin = "round"; ctx.strokeText(text, x, y); }
  ctx.fillStyle = color; ctx.fillText(text, x, y);
}
/** One line of text, set smaller when it would be wider than maxW. */
function fit(ctx, text, x, y, maxW, style) {
  ctx.font = `${style.weight} ${style.size}px ${FONT}`;
  txt(ctx, text, x, y, { ...style, size: style.size * Math.min(1, maxW / ctx.measureText(text).width) });
}
function wrap(ctx, text, maxW, size, weightOf) {
  ctx.font = `${weightOf} ${size}px ${FONT}`;
  const lines = [""];
  for (const word of text.split(" ")) {
    const next = lines[lines.length - 1] ? `${lines[lines.length - 1]} ${word}` : word;
    if (ctx.measureText(next).width > maxW && lines[lines.length - 1]) lines.push(word); else lines[lines.length - 1] = next;
  }
  return lines;
}
/** Text in at most maxLines lines, shrinking the type a little when it does not fit. */
function block(ctx, text, x, y, maxW, { size, min, lineH, maxLines, ...style }) {
  let lines = wrap(ctx, text, maxW, size, style.weight);
  while (lines.length > maxLines && size > min) lines = wrap(ctx, text, maxW, (size -= 0.5), style.weight);
  // even out two lines, so that no single word is left alone on the second
  for (let w = maxW - 12; lines.length === 2 && w > maxW * 0.5; w -= 12) {
    const next = wrap(ctx, text, w, size, style.weight);
    if (next.length > 2) break;
    lines = next;
  }
  lines.forEach((line, i) => txt(ctx, line, x, y + (i + (maxLines - lines.length) * 0.5) * lineH, { size, ...style }));
}

// ---------- scenery ----------
function drawPark(ctx, g, clock) {
  const { w, h, small, ground, pivot, S } = g;
  const horizon = ground - (small ? 22 : 62);
  ctx.fillStyle = shade(ctx, 0, horizon, "#8fd0ff", "#eaf7ff"); ctx.fillRect(0, 0, w, horizon + 2);
  const sun = { x: w * 0.13, y: g.top + (small ? 14 : 34), r: small ? 15 : 34 };
  const glow = ctx.createRadialGradient(sun.x, sun.y, sun.r * 0.5, sun.x, sun.y, sun.r * 3);
  glow.addColorStop(0, "rgba(255,236,150,.9)"); glow.addColorStop(1, "rgba(255,236,150,0)");
  ctx.fillStyle = glow; ctx.fillRect(sun.x - sun.r * 3, sun.y - sun.r * 3, sun.r * 6, sun.r * 6);
  ctx.fillStyle = "#ffe27a"; oval(ctx, sun.x, sun.y, sun.r, sun.r);
  ctx.fillStyle = "rgba(255,255,255,.85)";
  for (let i = 0; i < 3; i++) {
    const c = small ? 0.42 : 1;
    const x = ((w * (0.35 + i * 0.36) + clock * (3 + i * 1.5)) % (w + 160)) - 80;
    const y = g.top + (small ? 12 : 36) + i * (small ? 14 : 26);
    oval(ctx, x, y, 34 * c, 13 * c); oval(ctx, x - 20 * c, y + 5 * c, 22 * c, 10 * c); oval(ctx, x + 22 * c, y + 5 * c, 26 * c, 10 * c); oval(ctx, x + 4 * c, y - 9 * c, 18 * c, 12 * c);
  }
  // far hills and trees
  ctx.fillStyle = "#c4e6bd";
  ctx.beginPath(); ctx.moveTo(0, horizon + 4); ctx.quadraticCurveTo(w * 0.2, horizon - S * 0.55, w * 0.46, horizon); ctx.quadraticCurveTo(w * 0.76, horizon - S * 0.7, w, horizon - S * 0.12); ctx.lineTo(w, horizon + 4); ctx.closePath(); ctx.fill();
  const k = small ? 0.42 : 1;
  for (const [fx, size] of [[0.035, 1.05], [0.115, 0.8], [0.9, 0.85], [0.975, 1.15]]) {
    const x = fx * w, y = horizon + 5, r = 38 * size * k;
    ctx.fillStyle = "#a98261"; ctx.fillRect(x - 4 * k, y - r * 1.5, 8 * k, r * 1.5);
    ctx.fillStyle = "#93cf8d"; oval(ctx, x, y - r * 2, r, r * 0.95); oval(ctx, x - r * 0.6, y - r * 1.5, r * 0.7, r * 0.62); oval(ctx, x + r * 0.62, y - r * 1.5, r * 0.68, r * 0.62);
    ctx.fillStyle = "rgba(255,255,255,.22)"; oval(ctx, x - r * 0.3, y - r * 2.3, r * 0.42, r * 0.34);
  }
  // the rest of the playground, pale with distance: a slide and a swing
  ctx.save(); ctx.globalAlpha = 0.5; ctx.translate(w * 0.27, horizon + 5); ctx.scale(k, k);
  stroke(ctx, "#e58a8c", 5, -16, 0, -16, -74); stroke(ctx, "#e58a8c", 5, 4, 0, 4, -74);
  for (let y = -12; y > -70; y -= 13) stroke(ctx, "#e58a8c", 3, -16, y, 4, y);
  stroke(ctx, "#f3b34c", 9, 4, -66, 34, -58, 66, -3);
  ctx.restore();
  ctx.save(); ctx.globalAlpha = 0.5; ctx.translate(w * 0.74, horizon + 5); ctx.scale(k, k);
  stroke(ctx, "#6f8fd6", 5, -52, 0, -38, -76); stroke(ctx, "#6f8fd6", 5, -24, 0, -38, -76); stroke(ctx, "#6f8fd6", 5, 52, 0, 38, -76); stroke(ctx, "#6f8fd6", 5, 24, 0, 38, -76); stroke(ctx, "#6f8fd6", 5, -38, -76, 38, -76);
  const sway = Math.sin(clock * 1.4) * 7;
  for (const x of [-16, 16]) { stroke(ctx, "#8a96ad", 1.6, x - 6, -76, x - 6 + sway * Math.sign(x), -22); stroke(ctx, "#8a96ad", 1.6, x + 6, -76, x + 6 + sway * Math.sign(x), -22); stroke(ctx, "#d9803a", 4, x - 8 + sway * Math.sign(x), -21, x + 8 + sway * Math.sign(x), -21); }
  ctx.restore();
  // grass, then the sandpit under the seesaw
  ctx.fillStyle = shade(ctx, horizon, h, "#a5d977", "#6db24b"); ctx.fillRect(0, horizon, w, h - horizon);
  ctx.strokeStyle = "rgba(60,120,40,.35)"; ctx.lineWidth = 1.2; ctx.lineCap = "round";
  for (let i = 0; i < (small ? 26 : 60); i++) {
    const x = rnd(i, 1) * w, y = horizon + 8 + rnd(i, 2) * (h - horizon - 10), l = small ? 3 : 6;
    ctx.beginPath(); ctx.moveTo(x - 2, y - l); ctx.lineTo(x, y); ctx.lineTo(x + 2, y - l * 1.2); ctx.stroke();
  }
  const pit = { rx: Math.min(S * 2.5, w * 0.53), ry: small ? 13 : 32 };
  ctx.fillStyle = "#c9a35c"; oval(ctx, pivot.x, ground + pit.ry * 0.32 + 2, pit.rx + 3, pit.ry + 2);
  ctx.fillStyle = shade(ctx, ground - pit.ry, ground + pit.ry, "#f7e3ac", "#ecca82"); oval(ctx, pivot.x, ground + pit.ry * 0.32, pit.rx, pit.ry);
  ctx.fillStyle = "rgba(160,115,45,.4)";
  for (let i = 0; i < (small ? 24 : 70); i++) { const a = rnd(i, 7) * TAU, q = Math.sqrt(rnd(i, 8)) * 0.94; ctx.fillRect(pivot.x + Math.cos(a) * q * pit.rx, ground + pit.ry * 0.32 + Math.sin(a) * q * pit.ry, small ? 1 : 2, small ? 1 : 2); }
}

function drawMat(ctx, s, g) {
  const { w, matY, matH, small } = g;
  const y0 = matY + (small ? 8 : 14), y1 = matY + matH - 1, inset = small ? 10 : 34;
  const at = (fx, fy) => { const l = 4 + inset * (1 - fy); return [l + (w - 2 * l) * fx, y0 + (y1 - y0) * fy]; };
  ctx.fillStyle = "rgba(40,80,30,.25)"; ctx.beginPath(); ctx.moveTo(...at(0, 0)); ctx.lineTo(...at(1, 0)); ctx.lineTo(w - 2, y1 + 4); ctx.lineTo(2, y1 + 4); ctx.closePath(); ctx.fill();
  const cols = small ? 14 : 22, rows = small ? 4 : 5;
  for (let r = 0; r < rows; r++) for (let c = 0; c < cols; c++) {
    ctx.fillStyle = (r + c) % 2 ? "#fff7ee" : "#f4b9b3";
    ctx.beginPath(); ctx.moveTo(...at(c / cols, r / rows)); ctx.lineTo(...at((c + 1) / cols, r / rows)); ctx.lineTo(...at((c + 1) / cols, (r + 1) / rows)); ctx.lineTo(...at(c / cols, (r + 1) / rows)); ctx.closePath(); ctx.fill();
  }
  const drag = s._drag;
  for (const item of ORDER) {
    const q = slotOf(g, item);
    const away = seatOf(s, item) !== 0 || (drag?.item === item && drag.moved);
    const lit = s._hover === item && !away;
    if (away) {
      ctx.save(); ctx.setLineDash([4, 4]); ctx.strokeStyle = "rgba(120,60,60,.55)"; ctx.lineWidth = 1.4;
      ctx.beginPath(); ctx.ellipse(q.cx, q.base - 2, Math.min(q.w * 0.3, 34), small ? 5 : 9, 0, 0, TAU); ctx.stroke(); ctx.restore();
    } else { ctx.fillStyle = "rgba(90,40,40,.2)"; oval(ctx, q.cx, q.base - 1, WIDTH[item] * g.u * 0.32, small ? 3 : 5); }
    const pw = Math.min(q.w - 3, small ? 58 : 108), ph = small ? 23 : 32, py = q.base + 3;
    ctx.fillStyle = lit ? "#fff" : away ? "rgba(255,255,255,.62)" : "rgba(255,255,255,.93)";
    rr(ctx, q.cx - pw / 2, py, pw, ph, small ? 7 : 10); ctx.fill();
    ctx.strokeStyle = lit ? TINT[item] : "rgba(150,90,90,.25)"; ctx.lineWidth = lit ? 2 : 1; ctx.stroke();
    const kg = item === "gift" && !s.giftSolved ? "? kg" : `${fmt(massOf(s, item), 0)} kg`;
    const c = away ? "#8b8496" : INK;
    txt(ctx, THINGS[item].name, q.cx, py + ph * 0.31, { size: small ? 10 : 12.5, weight: 600, color: c, align: "center" });
    txt(ctx, kg, q.cx, py + ph * 0.72, { size: small ? 10 : 12.5, weight: 700, color: away ? c : "#a2354a", align: "center" });
  }
}

function drawSeesaw(ctx, s, g) {
  const { pivot, S, T, D, ground, small } = g;
  const angle = s._body.angle;
  const half = BEAM_HALF * S;
  // shadow on the sand
  ctx.fillStyle = "rgba(110,75,20,.22)"; oval(ctx, pivot.x, ground + 5, half * 0.98, small ? 4 : 9);
  // the stand: far leg, near leg, foot
  const lw = small ? 15 : 34;
  ctx.fillStyle = "#33415f"; ctx.beginPath(); ctx.moveTo(pivot.x - lw * 0.42, pivot.y); ctx.lineTo(pivot.x + lw * 0.42, pivot.y); ctx.lineTo(pivot.x + lw * 0.9, ground - 2); ctx.lineTo(pivot.x - lw * 0.9, ground - 2); ctx.closePath(); ctx.fill();
  ctx.fillStyle = "#26314a"; rr(ctx, pivot.x - lw * 1.25, ground - (small ? 3 : 5), lw * 2.5, small ? 6 : 11, small ? 3 : 5); ctx.fill();
  // props that hold the plank level; they sink away when it is released
  const p = s._props ?? 0;
  if (p > 0.01) for (const k of [-1, 1]) {
    const x = pivot.x + k * 1.75 * S, y = pivot.y + T / 2 + (1 - p) * (ground - pivot.y), pw = small ? 7 : 15;
    ctx.save(); ctx.globalAlpha = Math.min(1, p * 1.4);
    ctx.fillStyle = shade(ctx, y, ground, "#d8a05c", "#a86f33"); ctx.fillRect(x - pw / 2, y, pw, ground + 4 - y);
    ctx.fillStyle = "#8a5826"; ctx.fillRect(x - pw * 1.1, ground + 1, pw * 2.2, small ? 3 : 6); ctx.fillRect(x - pw * 0.9, y, pw * 1.8, small ? 2.5 : 5);
    ctx.restore();
  }
  ctx.save();
  ctx.translate(pivot.x, pivot.y); ctx.rotate(angle);
  // plank: top face, then front face, painted blue on the left half and orange on the right
  for (const k of [-1, 1]) {
    ctx.fillStyle = k < 0 ? "#9cc0fb" : "#ffc79a";
    ctx.beginPath(); ctx.moveTo(0, -T / 2); ctx.lineTo(k * half, -T / 2); ctx.lineTo(k * (half - D * 0.5), -T / 2 - D); ctx.lineTo(0, -T / 2 - D); ctx.closePath(); ctx.fill();
    ctx.fillStyle = k < 0 ? shade(ctx, -T / 2, T / 2, "#4c86f2", "#2559c4") : shade(ctx, -T / 2, T / 2, "#f48a42", "#c9540f");
    rr(ctx, k < 0 ? -half : 0, -T / 2, half, T, k < 0 ? [2, 0, 0, T / 2] : [0, 2, T / 2, 0]); ctx.fill();
  }
  const d = s._drag;
  for (let k = -SEATS; k <= SEATS; k++) {
    if (!k) continue;
    const x = k * SEAT_STEP * S;
    const hot = d?.moved && seatOf(s, d.item) === k;
    const free = d?.moved && !hot;
    ctx.fillStyle = hot ? "#fff36b" : free ? "#fff" : k < 0 ? "#dbe8ff" : "#ffe9d8";
    const sw = SEAT_STEP * S * 0.33;
    ctx.beginPath(); ctx.ellipse(x, -T / 2 - D * 0.5, sw, D * 0.36, 0, 0, TAU); ctx.fill();
    if (hot) { ctx.strokeStyle = "#e0a800"; ctx.lineWidth = 2; ctx.stroke(); }
    ctx.fillStyle = "rgba(255,255,255,.95)"; ctx.fillRect(x - 0.75, -T / 2, 1.5, T * 0.26);
    txt(ctx, small ? fmt(distance(k)) : `${fmt(distance(k))} m`, x, T * 0.14, { size: small ? 8 : 11.5, weight: 700, color: "#fff", align: "center" });
  }
  // the axle
  ctx.fillStyle = "#f5c518"; oval(ctx, 0, 0, T * 0.62, T * 0.62);
  ctx.fillStyle = "#7a5b00"; oval(ctx, 0, 0, T * 0.22, T * 0.22);
  ctx.restore();
}

/** Under every taken seat: the arm from the pivot, the push on the plank, and F × d. */
function drawForces(ctx, s, g) {
  const { S, T, small, arrowMax, chipH } = g;
  const angle = s._body.angle;
  for (let seat = -SEATS; seat <= SEATS; seat++) {
    if (!seat) continue;
    const load = seatLoad(s, seat);
    if (!load.items.length) continue;
    const color = sideColor(seat);
    const from = onPlank(g, angle, seat * SEAT_STEP * S, T / 2);
    const len = arrowMax * (load.hidden ? 0.7 : 0.4 + 0.6 * Math.sqrt(load.force / 2600));
    const tip = from.y + len;
    if (!small) { // the lever arm, one line per seat so that they do not hide each other
      const y = T / 2 + 3 + Math.abs(seat) * 5;
      const a = onPlank(g, angle, 0, y), b = onPlank(g, angle, seat * SEAT_STEP * S, y);
      ctx.strokeStyle = color; ctx.globalAlpha = 0.75; ctx.lineWidth = 2; ctx.beginPath(); ctx.moveTo(a.x, a.y); ctx.lineTo(b.x, b.y); ctx.stroke(); ctx.globalAlpha = 1;
      ctx.fillStyle = color; oval(ctx, b.x, b.y, 3, 3);
    }
    const aw = (small ? 3 : 5) + (small ? 2.5 : 5) * Math.sqrt(load.force / 2600);
    ctx.fillStyle = load.hidden ? "#b04bb5" : color;
    ctx.strokeStyle = "rgba(255,255,255,.9)"; ctx.lineWidth = small ? 1.5 : 2.5; ctx.lineJoin = "round";
    const head = small ? 7 : 13;
    ctx.beginPath(); ctx.moveTo(from.x - aw / 2, from.y); ctx.lineTo(from.x + aw / 2, from.y); ctx.lineTo(from.x + aw / 2, tip - head); ctx.lineTo(from.x + aw / 2 + head * 0.42, tip - head); ctx.lineTo(from.x, tip); ctx.lineTo(from.x - aw / 2 - head * 0.42, tip - head); ctx.lineTo(from.x - aw / 2, tip - head); ctx.closePath(); ctx.stroke(); ctx.fill();
    // the tag at the tip
    const f = load.hidden ? "?" : fmt(load.force, 0);
    const known = !s.held && !load.hidden;
    const wTag = small ? Math.min(SEAT_STEP * S - 1.5, 42) : SEAT_STEP * S - 3;
    const x = clamp(from.x, wTag / 2 + 1, g.w - wTag / 2 - 1), y = tip + 1;
    ctx.fillStyle = "rgba(255,255,255,.95)"; rr(ctx, x - wTag / 2, y, wTag, chipH - 1, small ? 5 : 8); ctx.fill();
    ctx.strokeStyle = color; ctx.lineWidth = small ? 1 : 1.6; ctx.stroke();
    if (small) {
      fit(ctx, `${f} N`, x, y + 7.5, wTag - 5, { size: 9.5, weight: 700, color, align: "center" });
      fit(ctx, `× ${fmt(load.d)} m`, x, y + 17.5, wTag - 5, { size: 9.5, weight: 600, color: INK, align: "center" });
    } else {
      fit(ctx, `${f} N × ${fmt(load.d)} m`, x, y + 11, wTag - 8, { size: 12, weight: 600, color: INK, align: "center" });
      fit(ctx, known ? `= ${fmt(load.moment, 0)} N·m` : "= ? N·m", x, y + 26, wTag - 9, { size: 13, weight: 800, color: known ? color : "#8b8496", align: "center" });
    }
  }
}

/** Both sums of moments growing out from the middle: the longer bar wins. */
function drawMeter(ctx, s, g) {
  const { w, small } = g;
  const r = solve(s);
  const shown = easeOut(clamp(s._shown ?? 1, 0, 1));
  const y = small ? 62 : 92, h = small ? 13 : 24, mid = w / 2, br = small ? 10 : 18;
  const room = mid - br - (small ? 12 : 22);
  const scale = room / Math.max(600, r.left.moment, r.right.moment);
  const hiddenSide = s.giftSolved ? 0 : Math.sign(seatOf(s, "gift"));
  const ty = small ? 53 : 76;
  txt(ctx, "Tác dụng làm quay = tổng mômen lực", mid, ty, { size: small ? 9 : 13, weight: 600, color: "#41506f", align: "center", halo: "rgba(255,255,255,.85)" });
  for (const side of [-1, 1]) {
    const total = side < 0 ? r.left : r.right;
    const x0 = mid + side * br;
    ctx.fillStyle = "rgba(255,255,255,.72)"; rr(ctx, side < 0 ? x0 - room - 3 : x0, y - 1, room + 3, h + 2, (h + 2) / 2); ctx.fill();
    ctx.save();
    rr(ctx, side < 0 ? x0 - room - 3 : x0, y - 1, room + 3, h + 2, (h + 2) / 2); ctx.clip();
    let at = 0;
    const known = total.items.filter(i => i.item !== "gift" || s.giftSolved);
    for (const i of known) {
      const len = i.moment * scale * shown;
      const x = side < 0 ? x0 - at - len : x0 + at;
      ctx.fillStyle = sideColor(side); ctx.fillRect(x, y, len, h);
      ctx.fillStyle = TINT[i.item]; ctx.globalAlpha = 0.55; ctx.fillRect(x, y + h * 0.78, len, h * 0.22); ctx.globalAlpha = 1;
      ctx.fillStyle = "rgba(255,255,255,.9)"; ctx.fillRect(side < 0 ? x : x + len - 1.5, y, 1.5, h);
      const name = `${THINGS[i.item].mid} ${fmt(i.moment, 0)}`;
      const size = small ? 8.5 : 12;
      ctx.font = `700 ${size}px ${FONT}`;
      const fits = [name, fmt(i.moment, 0)].find(t => ctx.measureText(t).width < len - 6);
      if (fits && shown > 0.9) txt(ctx, fits, x + len / 2, y + h * 0.42, { size, weight: 700, color: "#fff", align: "center" });
      at += len;
    }
    if (hiddenSide === side) { // the box's share is unknown: stripes that fade out, no readable length
      const x = side < 0 ? x0 - room - 3 : x0 + at, len = room + 3 - at;
      const fade = ctx.createLinearGradient(side < 0 ? x + len : x, 0, side < 0 ? x : x + len, 0);
      fade.addColorStop(0, "rgba(176,75,181,.85)"); fade.addColorStop(1, "rgba(176,75,181,.05)");
      ctx.fillStyle = fade; ctx.fillRect(x, y, len, h);
      txt(ctx, "hộp quà: ?", side < 0 ? x + len - 8 : x + 8, y + h * 0.5, { size: small ? 9 : 13, weight: 800, color: "#fff", align: side < 0 ? "right" : "left" });
    }
    ctx.restore();
    const sum = hiddenSide === side ? "? N·m" : `${fmt(total.moment, 0)} N·m`;
    txt(ctx, small ? sum : `Bên ${sideName(side)}: ${sum}`, side < 0 ? (small ? 8 : 16) : w - (small ? 8 : 16), ty, { size: small ? 10.5 : 15, weight: 800, color: sideColor(side), align: side < 0 ? "left" : "right", halo: "rgba(255,255,255,.85)" });
  }
  const level = r.lean === 0;
  ctx.fillStyle = level && r.count ? GREEN : "#fff"; oval(ctx, mid, y + h / 2, br, br);
  ctx.strokeStyle = level && r.count ? "#0f6a47" : "#9aa6bd"; ctx.lineWidth = 1.5; ctx.beginPath(); ctx.arc(mid, y + h / 2, br, 0, TAU); ctx.stroke();
  txt(ctx, level ? "=" : r.lean < 0 ? ">" : "<", mid, y + h / 2 + (small ? 0.5 : 1), { size: small ? 14 : 24, weight: 800, color: level && r.count ? "#fff" : sideColor(r.lean || -1), align: "center" });
}

function drawButton(ctx, s, g, b) {
  const hot = s._hover === b.id, down = s._press === b.id;
  ctx.save();
  if (b.kind === "badge") {
    const won = s._won?.[b.mission], active = s.mission === b.mission;
    ctx.translate(b.x, b.y);
    if (hot) ctx.scale(1.1, 1.1);
    ctx.shadowColor = "rgba(31,42,68,.25)"; ctx.shadowBlur = 4; ctx.shadowOffsetY = 1;
    ctx.fillStyle = active ? PURPLE : won ? "#ffd23e" : "#fff"; oval(ctx, 0, 0, b.r, b.r);
    ctx.shadowColor = "transparent";
    ctx.strokeStyle = won ? "#c99a00" : PURPLE; ctx.lineWidth = won ? 2.5 : 1.5; ctx.beginPath(); ctx.arc(0, 0, b.r, 0, TAU); ctx.stroke();
    if (won) {
      ctx.fillStyle = active ? "#ffd23e" : "#a87600"; ctx.beginPath();
      for (let i = 0; i < 10; i++) { const a = -Math.PI / 2 + (i * Math.PI) / 5, q = b.r * (i % 2 ? 0.3 : 0.7); ctx.lineTo(q * Math.cos(a), q * Math.sin(a)); }
      ctx.closePath(); ctx.fill();
    } else txt(ctx, String(b.n), 0, 0.5, { size: b.r * 1.15, weight: 800, color: active ? "#fff" : PURPLE, align: "center" });
    ctx.restore();
    return;
  }
  const { x, y, w, h } = b;
  const dark = b.lock;
  ctx.translate(0, down ? 1.5 : hot ? -1 : 0);
  ctx.shadowColor = "rgba(31,42,68,.28)"; ctx.shadowBlur = hot ? 10 : 6; ctx.shadowOffsetY = down ? 1 : 3;
  ctx.fillStyle = dark ? (s.held ? "#d63a4a" : "#4a5876") : hot ? "#fff" : "rgba(255,255,255,.96)";
  rr(ctx, x, y, w, h, Math.min(h / 2, g.small && dark ? 12 : 99)); ctx.fill();
  ctx.shadowColor = "transparent";
  const tone = b.tilt < 0 ? BLUE : b.tilt > 0 ? ORANGE : b.tilt === 0 ? GREEN : PURPLE;
  if (!dark) { ctx.strokeStyle = tone; ctx.lineWidth = hot ? 2.4 : 1.6; ctx.stroke(); }
  if (dark) { // padlock, open or shut
    const cx = g.small ? x + w / 2 : x + 17, cy = g.small ? y + 13 : y + h / 2 + 2, q = g.small ? 4.6 : 5.6;
    ctx.strokeStyle = "#fff"; ctx.lineWidth = 1.9;
    ctx.beginPath(); ctx.arc(cx + (s.held ? q * 1.1 : 0), cy - q * (s.held ? 0.75 : 0.5), q * 0.72, Math.PI, 0); ctx.stroke();
    ctx.fillStyle = "#fff"; rr(ctx, cx - q, cy - q * 0.4, q * 2, q * 1.6, 1.6); ctx.fill();
    if (g.small) txt(ctx, b.text, x + w / 2, y + 25, { size: 11, weight: 700, color: "#fff", align: "center" });
    else txt(ctx, b.text, x + 31, y + h / 2 + 0.5, { size: 13.5, weight: 700, color: "#fff" });
  } else if (b.tilt != null) {
    const cx = x + (g.small ? 17 : 32), q = g.small ? 8 : 13;
    ctx.save(); ctx.translate(cx, y + h / 2 - 1);
    ctx.fillStyle = tone; ctx.beginPath(); ctx.moveTo(0, 0); ctx.lineTo(q * 0.42, q * 0.68); ctx.lineTo(-q * 0.42, q * 0.68); ctx.closePath(); ctx.fill();
    ctx.rotate(b.tilt * 0.42); stroke(ctx, tone, g.small ? 2.6 : 4, -q, 0, q, 0); ctx.restore();
    txt(ctx, b.text, x + (g.small ? 30 : 56), y + h / 2 + 0.5, { size: g.small ? 12 : 16, weight: 700, color: INK });
  } else txt(ctx, b.text, x + w / 2, y + h / 2 + 0.5, { size: g.small ? 12 : 16, weight: 700, color: INK, align: "center" });
  ctx.restore();
}

/** What the headline says now, and in which colour. */
function headline(s) {
  const r = solve(s);
  if (s._msg) return { text: (s._done ?? "") + s._msg, color: s._tone === "good" ? GREEN : "#b8470b" };
  if (s.held) return r.count ? { text: "Thanh đang được chống nằm ngang. Bỏ chống ra thì bên nào xuống? Bấm để đoán.", color: INK } : { text: explain(s), color: INK };
  if (!s._body.rest) return { text: r.lean === 0 ? "Thanh đang lắc…" : "Thanh đang quay…", color: "#41506f" };
  const lead = s._done ? s._done : s._verdict === "right" ? "Em đoán đúng! " : s._verdict === "wrong" ? "Khác với em đoán! " : "";
  return { text: lead + explain(s), color: s._done || (r.lean === 0 && r.count) ? GREEN : s._verdict === "wrong" ? "#b8470b" : INK };
}

const seatOptions = [
  { value: 0, label: "Chờ trên thảm" },
  ...[-4, -3, -2, -1, 1, 2, 3, 4].map(k => ({ value: k, label: `Bên ${sideName(k)}, cách trục ${fmt(distance(k))} m` })),
];
const seatPicker = item => ({
  type: "select", key: item, label: `Chỗ của ${THINGS[item].mid}`, options: seatOptions,
  onChange(s) { flyFrom(s, item); sit(s, item, s[item]); disturb(s); },
});
const heavier = item => ({ onChange(s) { if (seatOf(s, item)) disturb(s); } });

mount({
  slug: "don-bay",
  version: "1.0.0",
  title: "Đòn bẩy và mômen lực",
  hint: "Kéo các bạn đang chờ trên thảm lên bập bênh, đoán xem bên nào xuống, rồi thả thanh ra. Kéo dọc thanh để đổi chỗ, chạm vào xô để thêm cát.",
  initialState,
  sanitize,
  transport: false,
  step(s, dt, api) {
    wake(s);
    s._clock += dt;
    const b = s._body;
    s._props = clamp((s._props ?? 0) + (s.held && Math.abs(b.angle) < 0.01 ? dt * 5 : s.held ? 0 : -dt * 6), 0, 1);
    if (!b.rest) {
      const hit = swing(b, s, dt);
      if (hit > 0.3) {
        const side = Math.sign(b.angle);
        s._dust = { side, t: 1 };
        // the end that slams down throws the other end's riders off their seats for a moment
        for (const item of ORDER) {
          const seat = seatOf(s, item);
          if (seat * side < 0) (s._hop ??= {})[item] = { y: 0.001, v: Math.min(2.4, hit * distance(seat)) };
        }
      }
    }
    if (s._dust && (s._dust.t -= dt * 1.7) <= 0) s._dust = null;
    if (s._hop) for (const [item, q] of Object.entries(s._hop)) { q.v -= 10 * dt; q.y += q.v * dt; if (q.y <= 0) delete s._hop[item]; }
    if (s._fly) for (const [item, f] of Object.entries(s._fly)) if ((f.t += dt / 0.3) >= 1) delete s._fly[item];
    s._slide ??= {};
    for (const item of ORDER) {
      const seat = seatOf(s, item);
      const x = s._slide[item];
      if (!seat) delete s._slide[item];
      else s._slide[item] = x == null || x * seat < 0 ? seat : x + (seat - x) * (1 - Math.exp(-18 * dt));
    }
    if (s._say && (s._say.t -= dt) <= 0) s._say = null;
    if (s._party && (s._party.t += dt) > 2.8) s._party = null;
    if (!s.held) s._shown = Math.min(1, (s._shown ?? 1) + dt * 1.6);
    if (s._wait > 0) s._wait -= dt;
    else if (b.rest && s._pending && !s.held && !s._drag) judge(s, api);
  },
  controls: [
    {
      type: "select", key: "guess", label: "Em đoán: bỏ chống ra thì bên nào xuống?", disabled: s => !s.held,
      options: [{ value: "none", label: "(chưa đoán)" }, { value: "left", label: "Bên trái xuống" }, { value: "level", label: "Thanh vẫn nằm ngang" }, { value: "right", label: "Bên phải xuống" }],
    },
    { type: "button", label: "Bỏ chống, thả thanh ra", primary: true, visible: s => s.held, action: (s, api) => release(s, api, s.guess) },
    { type: "button", label: "Chống thanh lại để đoán tiếp", visible: s => !s.held, action: (s, api) => hold(s, api) },
    { type: "select", key: "mission", label: "Nhiệm vụ", options: Object.entries(MISSIONS).map(([value, m]) => ({ value, label: m.label })), onChange: s => pickMission(s, s.mission) },
    { type: "slider", key: "giftAnswer", label: "Hộp quà nặng", ...ANSWER, unit: "kg", digits: 0, visible: canWeigh },
    { type: "button", label: "Trả lời", visible: canWeigh, action: (s, api) => answer(s, api, s.giftAnswer) },
    { type: "heading", label: "Ai ngồi ở đâu" },
    ...ORDER.map(seatPicker),
    {
      type: "button", label: "Mời tất cả xuống",
      action(s, api) {
        for (const item of ORDER) { if (seatOf(s, item)) flyFrom(s, item); s[item] = 0; }
        disturb(s);
        s._pending = false;
        api.emit("cleared", {}, "action");
      },
    },
    { type: "heading", label: "Tùy chỉnh" },
    { type: "slider", key: "childMass", label: "Khối lượng bạn An", ...RANGE.childMass, unit: "kg", digits: 0, ...heavier("child") },
    { type: "slider", key: "elephantMass", label: "Khối lượng voi con", ...RANGE.elephantMass, unit: "kg", digits: 0, ...heavier("elephant") },
    { type: "slider", key: "sandMass", label: "Khối lượng xô cát", ...RANGE.sandMass, unit: "kg", digits: 0, ...heavier("sand") },
    { type: "button", label: "Đổi hộp quà khác", action: (s, api) => anotherGift(s, api) },
  ],
  readouts: [-1, 1].map(side => ({
    label: `Tổng mômen lực bên ${sideName(side)}`,
    value: s => {
      if (s.held && solve(s).count) return "? (thả ra để xem)";
      if (!s.giftSolved && Math.sign(seatOf(s, "gift")) === side) return "? N·m";
      return `${fmt((side < 0 ? solve(s).left : solve(s).right).moment, 0)} N·m`;
    },
  })),
  pointer: {
    down(p, s, api, view) {
      wake(s);
      const g = geo(view, s);
      const b = buttons(s, g).find(q => inButton(q, p, 3));
      if (b) { s._press = b.id; return true; }
      const item = itemAt(s, g, p);
      if (!item) return false;
      const at = places(s, g).find(a => a.item === item);
      s._drag = { item, from: seatOf(s, item), sx: p.x, sy: p.y, x: p.x, y: p.y, ox: 0, oy: at.seat ? at.y - p.y : HEIGHT[item] * g.u * 0.5, moved: false };
      s._say = null;
      return true;
    },
    move(p, s, api, view) {
      const d = s._drag;
      if (!d) return;
      d.x = p.x; d.y = p.y;
      if (!d.moved && Math.hypot(p.x - d.sx, p.y - d.sy) > 6) { d.moved = true; s._fly && delete s._fly[d.item]; }
      if (!d.moved) return;
      // near the plank it takes the closest seat and slides along; elsewhere it hangs from the pointer
      const g = geo(view, s);
      const angle = s._body.angle;
      const dx = p.x - g.pivot.x, dy = p.y - g.pivot.y;
      const along = dx * Math.cos(angle) + dy * Math.sin(angle);
      const off = -dx * Math.sin(angle) + dy * Math.cos(angle);
      const near = Math.abs(along) < (BEAM_HALF + 0.12) * g.S && off > -135 * g.u && off < (g.small ? 32 : 48);
      const before = seatOf(s, d.item);
      const now = near ? sit(s, d.item, along / (SEAT_STEP * g.S)) : sit(s, d.item, 0);
      if (now === before) return;
      if (!before) delete s._slide?.[d.item];
      disturb(s);
      s._pending = false;
    },
    up(p, s, api, view) {
      const g = geo(view, s);
      if (s._press) {
        const b = buttons(s, g).find(q => q.id === s._press);
        s._press = null;
        if (b && inButton(b, p, 6)) pressButton(s, api, b);
        return;
      }
      const d = s._drag;
      s._drag = null;
      if (!d) return;
      if (!d.moved) return tapItem(s, api, d.item);
      const seat = seatOf(s, d.item);
      if (!seat) (s._fly ??= {})[d.item] = { x: p.x, y: p.y + d.oy, k: scaleOf(s, d.item), t: 0 };
      if (seat === d.from) { if (!s.held && seat) s._pending = true; return; }
      disturb(s);
      api.emit("placed", { thing: ORDER.indexOf(d.item) + 1, side: Math.sign(seat), distance: distance(seat) }, "action");
    },
    hover(p, s, api, view) {
      const g = geo(view, s);
      s._hover = buttons(s, g).find(q => inButton(q, p, 3))?.id ?? (s._body ? itemAt(s, g, p) : null);
      document.querySelector("canvas").style.cursor = !s._hover ? "" : ORDER.includes(s._hover) ? "grab" : "pointer";
    },
  },
  draw(ctx, s, view) {
    wake(s);
    fitRiders(s, geo(view, s));
    const g = geo(view, s);
    const clock = s._clock;
    const r = solve(s);
    const rest = s._body.rest;
    drawPark(ctx, g, clock);
    drawMat(ctx, s, g);
    drawSeesaw(ctx, s, g);

    const spots = places(s, g);
    s._last = Object.fromEntries(spots.map(a => [a.item, { x: a.x, y: a.y, k: a.k }]));
    for (const a of spots) {
      const held = s._drag?.item === a.item && s._drag.moved;
      let mood = "calm";
      if (held) mood = "up";
      else if (a.seat && !s.held) mood = r.lean === 0 ? (rest ? "level" : "calm") : Math.sign(a.seat) === r.lean ? "down" : "up";
      if (s._party?.big) mood = "level";
      if (!a.seat && held) { ctx.fillStyle = "rgba(40,60,30,.18)"; oval(ctx, a.x, g.ground + 6, a.w * 0.45, g.small ? 3 : 7); }
      const hop = a.seat ? 0 : (s._hop?.[a.item]?.y ?? 0) * g.S;
      ctx.save();
      ctx.translate(a.x, a.y - hop);
      const alive = !STIFF.includes(a.item);
      ctx.rotate(a.rot);
      const grow = s._hover === a.item && !s._drag ? 1.05 : 1;
      const breathe = alive ? 1 + Math.sin(clock * 2.3 + a.x) * 0.008 : 1;
      ctx.scale(a.k * g.u * grow, a.k * g.u * grow * breathe);
      drawThing(ctx, a.item, s, { mood, clock, printMass: a.seat !== 0 && a.k * g.u > 0.85 });
      ctx.restore();
    }
    drawForces(ctx, s, g);

    // dust where an end hits the sand
    if (s._dust) {
      const t = s._dust.t, x = g.pivot.x + s._dust.side * BEAM_HALF * g.S * 0.95, k = g.small ? 0.5 : 1;
      ctx.fillStyle = `rgba(240,215,160,${0.75 * t})`;
      for (let i = 0; i < 8; i++) oval(ctx, x + (i - 3.5) * 13 * k * (1.7 - t), g.ground - (1 - t) * (12 + rnd(i, 2) * 26) * k, (5 + 9 * (1 - t)) * k, (5 + 8 * (1 - t)) * k);
    }

    // headline, with the mission above it when one is chosen
    const badges = MISSION_IDS.length * (g.small ? 23 : 36) + (g.small ? 6 : 20);
    const line = headline(s);
    const halo = "rgba(255,255,255,.88)";
    const mission = s.mission !== "none" ? MISSIONS[s.mission].short : "";
    if (g.small) {
      if (mission) fit(ctx, mission, 8, 11, g.w - badges - 10, { size: 11.5, weight: 700, color: PURPLE, halo });
      block(ctx, line.text, 8, mission ? 25 : 13, g.w - badges - 10, { size: 12, min: 9.5, lineH: mission ? 13 : 15, maxLines: 2, weight: 700, color: line.color, halo });
    } else {
      if (mission) txt(ctx, `Nhiệm vụ ${MISSION_IDS.indexOf(s.mission) + 1}: ${mission}`, 16, 17, { size: 14, weight: 700, color: PURPLE, halo });
      block(ctx, line.text, 16, mission ? 36 : 24, g.w - badges - 30, { size: mission ? 16 : 17, min: 13, lineH: mission ? 19 : 21, maxLines: 2, weight: 700, color: line.color, halo });
    }
    const mid = g.w - (g.small ? 6 : 14) - (g.small ? 32.5 : 50);
    txt(ctx, "Nhiệm vụ", mid, g.small ? 29.5 : 49, { size: g.small ? 9 : 13, weight: 700, color: PURPLE, align: "center", halo });
    if (!s.held) drawMeter(ctx, s, g);
    for (const b of buttons(s, g)) drawButton(ctx, s, g, b);

    // what a tapped friend says
    if (s._say) {
      const a = spots.find(q => q.item === s._say.item);
      const size = g.small ? 11 : 14;
      ctx.font = `600 ${size}px ${FONT}`;
      const bw = ctx.measureText(s._say.text).width + 18, bh = size + 12;
      const x = clamp(a.x - bw / 2, 4, g.w - bw - 4), y = Math.max(4, a.y - a.h - bh - 8);
      ctx.save(); ctx.globalAlpha = Math.min(1, s._say.t * 3);
      ctx.shadowColor = "rgba(31,42,68,.25)"; ctx.shadowBlur = 8; ctx.shadowOffsetY = 2;
      ctx.fillStyle = "#fff"; rr(ctx, x, y, bw, bh, bh / 2); ctx.fill(); ctx.shadowColor = "transparent";
      ctx.beginPath(); ctx.moveTo(a.x - 5, y + bh - 1); ctx.lineTo(a.x + 5, y + bh - 1); ctx.lineTo(a.x, y + bh + 6); ctx.closePath(); ctx.fill();
      txt(ctx, s._say.text, x + 9, y + bh / 2 + 0.5, { size, weight: 600 });
      ctx.restore();
    }

    // sparkles for a balance, confetti for a finished mission
    if (s._party) {
      const t = s._party.t, k = g.small ? 0.55 : 1;
      if (s._party.big) for (let i = 0; i < 70; i++) {
        ctx.fillStyle = ["#e5484d", "#f5c518", "#2f6fed", "#1f9d6b", "#c559c9"][i % 5];
        ctx.save(); ctx.globalAlpha = clamp(2.8 - t, 0, 1);
        ctx.translate(rnd(i, 1) * g.w + Math.sin(t * 3 + i) * 12, -20 + (t * (0.35 + rnd(i, 2) * 0.4) - rnd(i, 3) * 0.25) * g.h);
        ctx.rotate(t * 5 + i); ctx.fillRect(-4 * k, -2.5 * k, 8 * k, 5 * k); ctx.restore();
      }
      else for (let i = 0; i < 18; i++) {
        const side = i % 2 ? 1 : -1, q = clamp(t * 1.3 - rnd(i, 4) * 0.5, 0, 1);
        if (q <= 0 || q >= 1) continue;
        const x = g.pivot.x + side * rnd(i, 5) * BEAM_HALF * g.S, y = g.pivot.y - g.T - q * (60 + rnd(i, 6) * 80) * k, a = 7 * k * Math.sin(Math.PI * q);
        ctx.fillStyle = "#ffd23e"; ctx.beginPath();
        for (let j = 0; j < 8; j++) { const an = (j * Math.PI) / 4, z = j % 2 ? a * 0.32 : a; ctx.lineTo(x + z * Math.cos(an), y + z * Math.sin(an)); }
        ctx.closePath(); ctx.fill();
      }
    }

    // what is assumed and what is only a drawing
    ctx.fillStyle = "rgba(255,255,255,.82)"; ctx.fillRect(0, g.h - g.foot, g.w, g.foot);
    block(ctx, g.small ? "F = 10·m · thanh đều, trục ở giữa nên thanh không tự quay · hình không theo tỉ lệ" : "Lấy F = P = 10·m. Thanh đều, trục ở chính giữa nên trọng lượng của thanh không làm quay. Hình vẽ và độ dài mũi tên không theo tỉ lệ.", g.w / 2, g.h - g.foot / 2, g.w - 10, { size: g.small ? 9 : 11.5, min: 7.5, lineH: 10, maxLines: 1, weight: 500, color: "#4a5672", align: "center" });
  },
});
