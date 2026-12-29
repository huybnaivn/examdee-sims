import { mount, clamp } from "../../kit/v1/kit.js";
import {
  SOLUTES, LIMITS, WATER_STEP, SCOOP, JOBS, JOB_IDS, PAIRS, BIG, ORDERS, SPOONS, TANKS, BUCKETS, RULER, SEA, EGG, FLASKS, SUGAR, NECK, DRIP, FINDS,
  initialState, sanitize, startJob, takeOrder, takeFlask, phase, isWon, question, guessText, answer, revealed, talk, actions, bars, footnote, facts, markDone, num, pct,
  jug, jugStrength, dip, drain, orderOf, cupMass, cup, cupStrength, spoon, runWater, handIn, tankOf, tankMass, tankStrength, runTank, invite,
  bucketsOf, mixed, beamNet, setPivot, release, sea, shine, crumb, flaskOf, sugarMol, flaskVolume, flaskMolar, sugarLeft, addPack, runFlask, cork,
  soluteOf, solution, colorDepth, addWater, evaporate, addSolute, halve, canHalve, compare, note, crossedIntoSaturation,
} from "./model.js";

const FONT = 'system-ui, -apple-system, "Segoe UI", Roboto, sans-serif';
const TAU = Math.PI * 2;
// the solution room of a sea turtle hospital: a sunlit aquarium wall, a cream bench with a coral edge, a violet octopus
const INK = "#0f3347", PAPER = "#fffaf0", SOFT = "#48697a", CORAL = "#ef5f49", DEEP = "#a8321f", SUN = "#ffc84a", GOOD = "#0c6e4d", WARN = "#a5410d", SEA_BLUE = "#1b7fa6", GLASS = "rgba(255,255,255,.85)";
const rnd = (a, b) => { const v = Math.sin(a * 12.9898 + b * 78.233) * 43758.5453; return v - Math.floor(v); };
const mix = (a, b, t) => a + (b - a) * t;
const inside = (p, r, pad = 0) => p.x >= r.x - pad && p.x <= r.x + r.w + pad && p.y >= r.y - pad && p.y <= r.y + r.h + pad;
const centred = (x, y, w, h) => ({ x: x - w / 2, y: y - h / 2, w, h });

// ---------- drawing helpers ----------
const rr = (ctx, x, y, w, h, r) => { ctx.beginPath(); ctx.roundRect(x, y, Math.max(0, w), Math.max(0, h), r); };
const oval = (ctx, x, y, a, b = a, rot = 0) => { ctx.beginPath(); ctx.ellipse(x, y, Math.max(0, a), Math.max(0, b), rot, 0, TAU); ctx.fill(); };
const poly = (ctx, ...p) => { ctx.beginPath(); for (let i = 0; i < p.length; i += 2) ctx.lineTo(p[i], p[i + 1]); ctx.closePath(); ctx.fill(); };
const line = (ctx, color, width, ...p) => {
  ctx.strokeStyle = color; ctx.lineWidth = width; ctx.lineCap = ctx.lineJoin = "round"; ctx.beginPath(); ctx.moveTo(p[0], p[1]);
  if (p.length === 6) ctx.quadraticCurveTo(...p.slice(2)); else if (p.length === 8) ctx.bezierCurveTo(...p.slice(2)); else for (let i = 2; i < p.length; i += 2) ctx.lineTo(p[i], p[i + 1]);
  ctx.stroke();
};
const grad = (ctx, y0, y1, ...c) => { const g = ctx.createLinearGradient(0, y0, 0, y1); c.forEach((v, i) => g.addColorStop(i / (c.length - 1), v)); return g; };
const at = (ctx, x, y, k, draw, rot = 0) => { ctx.save(); ctx.translate(x, y); if (rot) ctx.rotate(rot); ctx.scale(k, k); draw(); ctx.restore(); };
const shadow = (ctx, blur, y, draw, color = "rgba(6,40,60,.35)") => { ctx.save(); ctx.shadowColor = color; ctx.shadowBlur = blur; ctx.shadowOffsetY = y; draw(); ctx.restore(); };
function txt(ctx, text, x, y, { size = 14, weight = 600, color = INK, align = "left", halo, maxW } = {}) {
  ctx.font = `${weight} ${size}px ${FONT}`;
  if (maxW) { const w = ctx.measureText(text).width; if (w > maxW) { size *= maxW / w; ctx.font = `${weight} ${size}px ${FONT}`; } }
  ctx.textAlign = align; ctx.textBaseline = "middle";
  if (halo) { ctx.strokeStyle = halo; ctx.lineWidth = Math.max(2.5, size * 0.3); ctx.lineJoin = "round"; ctx.strokeText(text, x, y); }
  ctx.fillStyle = color; ctx.fillText(text, x, y);
}
const measure = (ctx, text, size, weight) => { ctx.font = `${weight} ${size}px ${FONT}`; return ctx.measureText(text).width; };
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
/** Text in a box, set smaller until it fits, centred in height. */
function block(ctx, text, x, y, w, h, { size = 16, min = 8.5, weight = 600, color = INK, lh = 1.27 } = {}) {
  text = text.replace(/(\d) (?=(g|kg|mol|L|mL|M|°C)(?!\p{L}))/gu, "$1\u00a0").replace(/ ([:=≈×+−]) /g, "\u00a0$1\u00a0"); // a number stays with its unit, a sum on one line
  const t = wrap(ctx, text, w, h, size, min, weight, lh), step = t.size * lh, y0 = y + (h - step * t.lines.length) / 2 + step / 2;
  t.lines.forEach((l, i) => txt(ctx, l, x, y0 + i * step, { size: t.size, weight, color }));
}
/** A pill of text centred on x, y; stays inside lo…hi. */
function pill(ctx, text, x, y, { size = 12, color = INK, bg = PAPER, edge, lo = -1e9, hi = 1e9, weight = 700 } = {}) {
  const w = measure(ctx, text, size, weight) + size * 1.1, h = size * 1.6, cx = clamp(x, lo + w / 2, Math.max(lo + w / 2, hi - w / 2));
  ctx.fillStyle = bg; rr(ctx, cx - w / 2, y - h / 2, w, h, h / 2.6); ctx.fill();
  if (edge) { ctx.strokeStyle = edge; ctx.lineWidth = size > 11 ? 1.8 : 1.2; ctx.stroke(); }
  txt(ctx, text, cx, y + size * 0.05, { size, weight, color, align: "center" });
}
const stage = () => document.querySelector("canvas");
const sheets = new Map();
/** Heavy drawing that does not move, painted once per size. */
function sheet(ctx, key, w, h, k, paint) {
  const px = k * (window.devicePixelRatio || 1), id = `${key}|${Math.round(w)}|${Math.round(h)}|${px.toFixed(3)}`;
  let c = sheets.get(id);
  if (!c) {
    if (sheets.size > 24) sheets.clear();
    c = document.createElement("canvas");
    c.width = Math.max(1, Math.ceil(w * px)); c.height = Math.max(1, Math.ceil(h * px));
    const q = c.getContext("2d");
    q.scale(px, px);
    paint(q);
    sheets.set(id, c);
  }
  ctx.drawImage(c, 0, 0, w, h);
}

// ---------- layout ----------
// A virtual stage of at least 880 × 750 (large) or 360 × 385 (small), scaled to the real one. Spare height goes to the aquarium.
function geo(view) {
  const small = view.w < 640 || view.h < 500, [W, H] = small ? [360, 385] : [880, 750];
  const k = Math.min(view.w / W, view.h / H), w = view.w / k, h = view.h / k;
  const foot = small ? 11 : 22, flags = small ? 30 : 62;
  const bubble = small ? { x: 4, y: 32, w: w - 8, h: 90 } : { x: 14, y: 70, w: w - 28, h: 122 };
  const strip = { x: bubble.x, h: small ? 58 : 88, w: bubble.w };
  strip.y = h - foot - strip.h - (small ? 1 : 4);
  const box = small ? { w: 360, h: 189 } : { w: 880, h: 408 };
  const oy = strip.y - box.h - (small ? 2 : 6), spare = oy - bubble.y - bubble.h, tall = spare > 60;
  if (tall) bubble.y += (spare - 40) * 0.6; // on a tall stage the question stays near the bench
  return { small, k, w, h, tall, flags, bubble, strip, foot, ox: (w - box.w) / 2, oy, sw: box.w, sh: box.h, top: bubble.y + bubble.h, floor: small ? 176 : 352 };
}
/** Where the things of each job stand, in scene coordinates (0,0 = top left of the job's own box). */
const PLACE = {
  same: g => g.small ? { shelf: 142, a: [112, 40, 74], b: [226, 54, 100], K: 11.2, fk: 0.45, home: 26, ga: [66, 92, 21], gb: [172, 78, 21], tap: [253, 131, 0.62], pail: [303, 38, 34] }
    : { shelf: 290, a: [256, 92, 162], b: [546, 124, 226], K: 57, fk: 1, home: 74, ga: [150, 176, 46], gb: [424, 146, 46], tap: [608, 266, 1.25], pail: [716, 84, 72] },
  ten: g => g.small ? { x: 180, k: 0.5, cup: [70, 96], spoons: [[8, 21], [8, 54], [8, 87]], sk: 0.62, tub: [48, 82, 40], tap: [262, 22, 0.62], spout: 196, ticket: [276, 84, 78, 82], poster: [244, 34, 112, 54] }
    : { x: 440, k: 1, cup: [150, 196], spoons: [[36, 36], [36, 102], [36, 168]], sk: 1.25, tub: [130, 180, 96], tap: [640, 46, 1.25], spout: 470, ticket: [676, 178, 170, 168], poster: [610, 96, 246, 116] },
  dilute: g => g.small ? { x: 12, w: 154, h: 122, tap: [208, 22, 0.62], spout: 138, fx: 52, fk: 0.5, gauge: [198, 104, 23], home: [292, 142, 0.56] }
    : { x: 70, w: 380, h: 262, tap: [560, 46, 1.25], spout: 392, fx: 170, fk: 1.05, gauge: [540, 226, 50], home: [724, 288, 1.15] },
  mix: g => g.small ? { x0: 22, x1: 338, beam: 118, k: 0.52 } : { x0: 90, x1: 790, beam: 232, k: 1 },
  sun: g => g.small ? { sky: [6, 0, 348, 58], arc: [40, 320, 46, 32], r: 12, x: 12, w: 150, h: 104, per: 0.096, ek: 0.5, probe: [188, 128, 0.6], chart: [222, 66, 132, 106] }
    : { sky: [24, 0, 832, 138], arc: [100, 780, 112, 74], r: 27, x: 60, w: 360, h: 196, per: 0.182, ek: 1, probe: [486, 268, 1.2], chart: [570, 152, 280, 196] },
  flask: g => g.small ? { jug: [150, 84, 128], per: 0.083, bag: [46, 176, 0.62], x: 186, R: 44, nw: 11, neck: 52, packs: [[24, 168], [58, 168], [24, 134], [58, 134], [41, 100]], pk: 0.62, tap: [262, 14, 0.62], spout: 186, drop: [264, 112, 0.62], loupe: [128, 48, 22], bird: [318, 174, 0.52] }
    : { jug: [330, 176, 262], per: 0.172, bag: [120, 352, 1.3], x: 420, R: 92, nw: 23, neck: 96, packs: [[70, 344], [148, 344], [70, 268], [148, 268], [109, 192]], pk: 1.3, tap: [600, 34, 1.25], spout: 420, drop: [616, 250, 1.25], loupe: [292, 108, 48], bird: [760, 348, 1.1] },
  free: g => g.small ? { x: 158, w: 92, h: 130, per: 0.232, jars: [5, 0, 30, 34], scoop: [40, 118, 0.62], tap: [240, 16, 0.62], spout: 180, lamp: [246, 92, 0.58], drain: [205, 164, 0.62], book: [276, 64, 80, 112] }
    : { x: 416, w: 196, h: 270, per: 0.49, jars: [14, 6, 54, 72], scoop: [140, 222, 1.35], tap: [596, 30, 1.25], spout: 460, lamp: [610, 186, 1.15], drain: [516, 330, 1.25], book: [694, 148, 176, 204] },
};
const flagsOf = g => { const w = (g.w - (g.small ? 4 : 16)) / JOB_IDS.length; return JOB_IDS.map((id, i) => ({ id, x: (g.small ? 2 : 8) + i * w, y: 0, w, h: g.flags })); };

/** The row of buttons in the speech bubble: the answers of an open question, or what can be done now. */
function buttonsOf(ctx, s, g) {
  const q = question(s), list = q ? q.options.map(o => ({ id: `say-${o.value}`, label: o.label, answer: true })) : actions(s);
  if (!list.length) return [];
  const { small, bubble } = g, x0 = bubble.x + (small ? 50 : 122), room = bubble.x + bubble.w - (small ? 6 : 16) - x0;
  const gap = small ? 5 : 12, size = small ? 11.5 : 16, h = small ? 27 : 38;
  let widths = list.map(b => Math.max(measure(ctx, b.label, size, 700) + (small ? 16 : 34), small ? 48 : 110));
  const sum = widths.reduce((a, b) => a + b, 0) + gap * (list.length - 1);
  if (sum > room) widths = widths.map(w => (w * (room - gap * (list.length - 1))) / (sum - gap * (list.length - 1)));
  let x = x0;
  return list.map((b, i) => { const r = { ...b, x, y: bubble.y + bubble.h - h - (small ? 5 : 9), w: widths[i], h, size }; x += widths[i] + gap; return r; });
}

const beamX = (P, p) => mix(P.x0, P.x1, p / RULER[1]);
const sunAt = (P, t) => { const [x0, x1, y, up] = P.arc; return { x: mix(x0, x1, t), y: y - up * Math.sin(Math.PI * t) }; };
/**
 * Things in the scene that react to a finger. `drop` is the zone a carried thing must reach, `act` the command it triggers;
 * a tap does the same. mode: carry | lever | slide | arc | tap.
 */
function propsOf(s, g) {
  const P = PLACE[s.job](g), out = [], p = phase(s), sm = g.small, F = g.floor;
  const add = (id, r, more) => out.push({ id, ...r, mode: "carry", ...more });
  const lever = ([x, y, k], act, on) => { if (on) add("lever", centred(x + 4 * k, y - 4 * k, 62 * k + (sm ? 12 : 0), 70 * k + (sm ? 6 : 0)), { mode: "lever", act }); };
  if (s.job === "same") {
    const zone = ([x, w, h]) => ({ x: x - w / 2 - (sm ? 14 : 34), y: P.shelf - h - (sm ? 30 : 60), w: w + (sm ? 28 : 68), h: h + (sm ? 36 : 80) });
    const f = floatPlace(s, g);
    if (p === "measure") add("float", centred(f.x, f.y - 60 * P.fk, sm ? 42 : 66, 168 * P.fk), { zones: { a: zone(P.a), b: zone(P.b) }, act: `float-${s.tested === "a" ? "b" : "a"}` });
    lever(P.tap, "drain", p === "drain");
  } else if (s.job === "ten") {
    const over = centred(P.x, F - (sm ? 88 : 180), P.cup[0] * 1.7, P.cup[1] * 1.7);
    ["big", "mid", "tiny"].forEach((id, i) => { if (p === "work" || (p === "add" && i === 0)) add(`spoon-${id}`, { x: P.spoons[i][0] - 4, y: P.spoons[i][1] - (sm ? 14 : 28), w: sm ? 92 : 188, h: sm ? 32 : 60 }, { act: `spoon-${id}`, drop: over }); });
    lever(P.tap, "tap", p === "work");
  } else if (s.job === "dilute") {
    lever(P.tap, "tap", p === "work");
    if (p === "work") add("guest", centred(P.home[0], P.home[1], 150 * P.home[2], 120 * P.home[2]), { act: "invite", drop: { x: P.x - 10, y: F - P.h - 40, w: P.w + 20, h: P.h + 50 } });
  } else if (s.job === "mix") {
    if (p !== "won") add("crab", centred(beamX(P, s.pivot), (P.beam + F) / 2 + 4, sm ? 56 : 116, F - P.beam + 14), { mode: "slide" });
  } else if (s.job === "sun") {
    if (p === "sun" || p === "dry") { const q = sunAt(P, s._ui?.day ?? 0); add("sun", centred(q.x, q.y, P.r * 3.2, P.r * 3.2), { mode: "arc", act: "day" }); }
  } else if (s.job === "flask") {
    if (p === "add") add("bag", centred(P.bag[0], P.bag[1] - 44 * P.bag[2], 90 * P.bag[2], 100 * P.bag[2]), { act: "pack", drop: centred(P.jug[0], F - P.jug[2] / 2 - 20, P.jug[1] * 1.6, P.jug[2] * 1.5) });
    if (s.flask && p === "work") {
      const mouth = centred(P.x, F - P.R * 1.4 - P.neck * 0.6, P.R * 2.4, P.R * 2.4 + P.neck);
      P.packs.forEach(([x, y], i) => { if (i >= s.packs) add(`pack-${i}`, centred(x, y - 20 * P.pk, 50 * P.pk + 2, 48 * P.pk), { act: "pack", drop: mouth }); });
      lever(P.tap, "tap", true);
      add("dropper", centred(P.drop[0], P.drop[1], sm ? 40 : 60, 110 * P.drop[2]), { act: "drip", drop: mouth });
    }
  } else {
    const over = { x: P.x - P.w * 0.75, y: F - P.h - (sm ? 40 : 70), w: P.w * 1.5, h: P.h + (sm ? 50 : 90) };
    Object.keys(SOLUTES).forEach((id, i) => add(`jar-${id}`, { x: P.jars[0] + i * P.jars[2], y: P.jars[1], w: P.jars[2], h: P.jars[3] }, { mode: "tap", act: `jar-${id}` }));
    add("scoop", centred(P.scoop[0], P.scoop[1], 110 * P.scoop[2], 70 * P.scoop[2]), { act: "scoop", drop: over });
    lever(P.tap, "tap", true);
    add("lamp", centred(P.lamp[0], P.lamp[1], 90 * P.lamp[2], 90 * P.lamp[2]), { act: "dry", drop: over });
    if (canHalve(s)) lever(P.drain, "halve", true), (out.at(-1).id = "drain");
  }
  return out;
}
const scenePoint = (g, p) => ({ x: p.x / g.k - g.ox, y: p.y / g.k - g.oy });
const stagePoint = (g, p) => ({ x: p.x / g.k, y: p.y / g.k });

// ---------- transient things ----------
const jugLevel = (P, s, id) => { const [m, w] = jug(s, id); return ((m + w) * P.K) / P[id][1]; };
/** Height of the float's lowest point below the surface: the mark of the strength is at the surface. */
const FLOAT = { step: 3, gap: 8, bulb: 34, top: 20 }; // px per %, bulb below the last mark (20 %)
const sunk = c => (FLOAT.top - Math.min(FLOAT.top, c)) * FLOAT.step + FLOAT.gap + FLOAT.bulb;
/** Lowest point of the float in job "same": in its holder, or in the jug measured last. */
function floatPlace(s, g) {
  const P = PLACE.same(g), id = s.tested.length < 2 ? s.tested : phase(s) === "ask2" ? (s._ui?.last ?? "b") : "b";
  if (!id) return { x: P.home, y: g.floor - (g.small ? 3 : 8), id: null };
  return { x: P[id][0] - (id === "b" ? P.b[1] * 0.12 : 0), y: P.shelf - jugLevel(P, s, id) + sunk(jugStrength(s, id)) * P.fk, id };
}
const exampleOf = s => ({ same: s.pair, ten: s.order, dilute: s.tank, mix: s.buckets, flask: s.flask })[s.job] ?? "";
const tellKey = (s, q) => `${s.job}|${s.job === "ten" ? "" : s.job === "flask" ? (q === 1 ? "" : s.flask) : exampleOf(s)}|${q}`;

/** A state from the host (or a reset) shows its end position at once and reports nothing. */
function wake(s) {
  if (s._ui) return s._ui;
  s._ui = { clock: 0, dt: 0, pose: {}, at: {}, told: new Set(), paid: new Set(), nudge: 0, tip: 0, party: 0, day: 0, open: 0, dose: 0, seen: `${s.job}|${exampleOf(s)}` };
  for (const r of revealed(s)) { s._ui.told.add(tellKey(s, r.q)); if (r.right) s._ui.paid.add(tellKey(s, r.q)); }
  s._ui.wonNow = isWon(s) ? s._ui.seen : "";
  s._ui.base = { solute: s.solute, added: s.added, water: s.water };
  return s._ui;
}
/** A value that glides to its goal; the first time it is there at once. */
function ease(ui, key, goal, rate = 9) {
  const v = ui.pose[key] ?? goal, next = v + (goal - v) * (1 - Math.exp(-rate * ui.dt));
  return (ui.pose[key] = Math.abs(next - goal) < 1e-3 ? goal : next);
}

// ---------- what the learner does: scene and panel both come through here ----------
const DOSE = { ten: 10, dilute: 10, flask: 10 }; // one tap on the lever: g, kg, mL
function act(s, api, id) {
  const ui = wake(s), no = JOBS[s.job].no;
  const refuse = () => { ui.nudge = 1; if (question(s)) ui.tip = 2.2; return false; };
  const water = amount => {
    const got = s.job === "ten" ? runWater(s, amount) : s.job === "dilute" ? runTank(s, amount) : runFlask(s, amount);
    if (!got) return false;
    ui.dose = 0.35;
    api.emit("poured", { job: no, amount: got, total: s.job === "ten" ? s.poured : s.job === "dilute" ? s.extra : s.fill }, "action");
    return true;
  };
  if (id.startsWith("say-")) {
    const q = question(s), key = answer(s, id.slice(4));
    if (!key) return refuse();
    if (s.job === "same" && key === "g2") ui.last = "b";
    api.emit("guessed", { job: no, question: Number(key[1]), choice: q.options.findIndex(o => o.value === id.slice(4)) + 1 }, "action");
  } else if (id === "next") return begin(s, api, JOB_IDS[(JOB_IDS.indexOf(s.job) + 1) % JOB_IDS.length]);
  else if (id === "again") return again(s, api);
  else if (id === "float-a" || id === "float-b") {
    const jugId = id.at(-1);
    if (!dip(s, jugId)) return refuse();
    ui.last = jugId;
    api.emit("floated", { jug: jugId === "a" ? 1 : 2, percent: jugStrength(s, jugId) }, "result");
  } else if (id === "drain") {
    if (!drain(s, 50)) return refuse();
    ui.dose = 0.4;
    api.emit("drained", { left: s.left }, "action");
  } else if (id.startsWith("spoon-")) {
    if (!spoon(s, id.slice(6))) return refuse();
    ui.pinch = 1;
    api.emit("spooned", { mass: SPOONS[id.slice(6)], total: s.salt }, "action");
  } else if (id === "tap") { if (!(s.job === "free" ? freeMove(s, api, "Thêm nước", () => addWater(s)) : water(DOSE[s.job]))) return refuse(); ui.dose = 0.35; }
  else if (/^tap-\d+$/.test(id)) { if (!water(Number(id.slice(4)))) return refuse(); }
  else if (id === "drip") { if (!water(DRIP)) return refuse(); }
  else if (id === "order") {
    if (s.job === "ten") takeOrder(s, 1); else takeFlask(s, 1);
    restage(s);
    api.emit("param", { key: s.job === "ten" ? "order" : "flask", value: 1 }, "param");
  } else if (id === "clear") {
    if (s.job === "ten") takeOrder(s, s.order); else if (s.job === "flask") { const { g2 } = s; takeFlask(s, s.flask); s.g2 = g2; } else Object.assign(s, { extra: 0, checked: false });
    api.emit("emptied", { job: no }, "action");
  } else if (id === "hand") {
    const ok = handIn(s);
    if (ok === null) return refuse();
    if (!ok) ui.nudge = 0.6;
    api.emit("handed-in", { order: s.order, salt: s.salt, water: s.poured, percent: cupStrength(s), correct: ok ? 1 : 0 }, "result");
  } else if (id === "invite") {
    const ok = invite(s);
    if (ok === null) return refuse();
    ui.visit = ok ? 0 : 2.4;
    api.emit("tank-tested", { tank: s.tank, added: s.extra, percent: tankStrength(s), correct: ok ? 1 : 0 }, "result");
  } else if (id === "release") {
    const guess = s.pivot, ok = release(s);
    if (ok === null) return refuse();
    ui.fall = 0;
    api.emit("beam-released", { buckets: s.buckets, guess, percent: mixed(bucketsOf(s)), tries: s.tries, correct: ok ? 1 : 0 }, "result");
  } else if (id === "day" || id === "noon") {
    if (!shine(s, id === "day" ? SEA.day : 50)) return refuse();
    ui.glow = 1;
    api.emit("sunned", { water: s.sea, percent: sea(s).cPercent }, "action");
  } else if (id === "crumb") {
    if (!crumb(s)) return refuse();
    ui.pinch = 1;
    api.emit("spooned", { mass: 10, total: SEA.salt + 10 * s.crumbs }, "action");
  } else if (id === "pack") {
    if (!addPack(s)) { ui.full = s.flask && s.packs < 5 ? 2.4 : 0; return refuse(); }
    ui.pinch = 1;
    api.emit("sugar-added", { packs: s.packs, mol: sugarMol(s) }, "action");
  } else if (id === "cork") {
    const ok = cork(s);
    if (ok === null) return refuse();
    ui.shake = 1;
    api.emit("flask-corked", { flask: s.flask, volume: flaskVolume(s), molar: flaskMolar(s), correct: ok ? 1 : 0 }, "result");
  } else if (id === "scoop") { if (!freeMove(s, api, `Thêm ${SCOOP} g ${soluteOf(s).formula}`, () => addSolute(s))) return refuse(); ui.pinch = 1; }
  else if (id === "dry") { if (!freeMove(s, api, "Bay hơi bớt nước", () => evaporate(s))) return refuse(); ui.glow = 1; }
  else if (id === "halve") { if (!freeMove(s, api, "Rót bỏ một nửa", () => halve(s))) return refuse(); ui.dose = 0.4; }
  else if (id.startsWith("jar-")) {
    if (s.solute === id.slice(4)) return false;
    s.solute = id.slice(4);
    api.emit("param", { key: "solute", value: s.solute }, "param");
    settle(s, api, "Đổi chất");
  } else return false;
  judge(s, api);
  api.sync();
  return true;
}
/** One change on the free bench: do it, write it in the notebook, report the new strength. */
function freeMove(s, api, what, change) {
  const { added, water } = s;
  if (!change() || (s.added === added && s.water === water)) return false;
  api.emit("mixed", { added: s.added, water: s.water }, "action");
  settle(s, api, what);
  return true;
}
/** Compare with the last settled mixture; used by the panel sliders too, after they are let go. */
function settle(s, api, what) {
  const ui = wake(s), before = ui.base, after = { solute: s.solute, added: s.added, water: s.water };
  if (before.solute === after.solute && before.added === after.added && before.water === after.water) return false;
  ui.base = after;
  s._note = { what, before, after };
  const c = solution(s), kind = compare(before, after);
  api.emit("concentration", { cPercent: c.cPercent, cM: c.cM, saturated: c.saturated ? 1 : 0, dissolved: c.dissolved, solid: c.solid, water: s.water }, "result");
  if (kind && note(s, kind)) api.emit("noted", { kind: Object.keys(FINDS).indexOf(kind) + 1, found: s.found.length }, "result");
  if (crossedIntoSaturation(s)) api.emit("saturated", { solute: s.solute, added: s.added, water: s.water }, "goal");
  return true;
}

/** Predictions that have just been settled, and a job that has just been finished. */
function judge(s, api) {
  const ui = wake(s), key = `${s.job}|${exampleOf(s)}`;
  for (const r of revealed(s)) {
    if (ui.told.has(tellKey(s, r.q))) continue;
    ui.told.add(tellKey(s, r.q));
    if (r.right && !ui.paid.has(tellKey(s, r.q))) ui.paid.add(tellKey(s, r.q)), api.emit("prediction-correct", { job: JOBS[s.job].no, question: r.q }, "goal");
  }
  if (!isWon(s)) return;
  if (markDone(s)) { ui.party = 1; api.emit("job-done", { job: JOBS[s.job].no }, "goal"); } else if (ui.wonNow !== key) ui.party = 0.8;
  ui.wonNow = key;
}
/** Fresh scene for the chosen job; what the job had on stage is forgotten, the finished jobs are not. */
function restage(s) {
  const ui = wake(s);
  Object.assign(ui, { pose: {}, at: {}, last: null, drag: null, nudge: 0, party: 0, day: 0, open: 0, dose: 0, visit: 0, pinch: 0, glow: 0, shake: 0, full: 0, wonNow: "", seen: `${s.job}|${exampleOf(s)}`, base: { solute: s.solute, added: s.added, water: s.water } });
  if (isWon(s)) ui.wonNow = ui.seen;
  for (const key of [...ui.told]) if (key.startsWith(`${s.job}|`)) ui.told.delete(key); // a new round is judged again, but the same prediction is rewarded once
  for (const r of revealed(s)) ui.told.add(tellKey(s, r.q));
  s._note = null;
}
function begin(s, api, id) {
  startJob(s, id);
  restage(s);
  api.sync();
  api.emit("param", { key: "job", value: s.job }, "param");
  return true;
}
function again(s, api) {
  const turn = (key, count) => { s[key] = (s[key] % count) + 1; startJob(s, s.job); return key; };
  let key;
  if (s.job === "same") key = turn("pair", PAIRS.length);
  else if (s.job === "dilute") key = turn("tank", TANKS.length);
  else if (s.job === "mix") key = turn("buckets", BUCKETS.length);
  else if (s.job === "ten") takeOrder(s, (s.order % ORDERS.length) + 1), (key = "order");
  else if (s.job === "flask") takeFlask(s, (s.flask % FLASKS.length) + 1), (key = "flask");
  else return false;
  restage(s);
  api.sync();
  api.emit("param", { key, value: s[key] }, "param");
  return true;
}

// ---------- the room: aquarium wall and bench ----------
function paintWall(ctx, g) {
  const { w, small } = g, u = small ? 0.5 : 1, edge = g.oy + g.floor - (small ? 14 : 30);
  ctx.fillStyle = grad(ctx, 0, edge, "#bdf1ee", "#5fd0d6", "#219fb8", "#126f94"); ctx.fillRect(0, 0, w, g.h);
  for (let i = 0; i < 7; i++) { // light falling in
    const x = w * (0.04 + 0.155 * i), a = 26 * u + 30 * u * rnd(i, 4);
    ctx.fillStyle = grad(ctx, 0, edge, "rgba(255,255,235,.34)", "rgba(255,255,235,0)");
    poly(ctx, x, 0, x + a, 0, x + a * 2.6 - 70 * u, edge, x - 120 * u - a, edge);
  }
  ctx.fillStyle = "rgba(16,98,130,.55)"; // far reef
  ctx.beginPath(); ctx.moveTo(0, edge); for (let i = 0; i <= 30; i++) ctx.lineTo((w * i) / 30, edge - (46 + 26 * Math.sin(i * 0.8) + 22 * rnd(i, 7)) * u); ctx.lineTo(w, edge); ctx.fill();
  for (let i = 0; i < 16; i++) { // corals and weeds
    const x = w * (0.02 + 0.064 * i), h = (34 + 44 * rnd(i, 9)) * u, tone = ["#e5796c", "#f0a35e", "#b784cf", "#3c9f86"][i % 4];
    ctx.globalAlpha = 0.72;
    if (i % 4 === 3) for (const d of [-7, 0, 7]) line(ctx, tone, 4.5 * u, x + d * u, edge, x + (d - 9) * u, edge - h * 0.7, x + (d + 7) * u, edge - h * 1.35);
    else if (i % 4 === 1) { ctx.fillStyle = tone; oval(ctx, x, edge - h * 0.2, h * 0.55, h * 0.42); ctx.fillStyle = "rgba(255,255,255,.28)"; for (let j = 0; j < 6; j++) oval(ctx, x + (rnd(i, j) - 0.5) * h * 0.8, edge - h * (0.2 + 0.3 * rnd(j, i)), 2.4 * u); }
    else for (const [a, l] of [[-0.9, 0.7], [-0.35, 1], [0.2, 0.85], [0.75, 0.65]]) { line(ctx, tone, 6 * u, x, edge, x + Math.sin(a) * h * 0.5, edge - h * 0.5 * l, x + Math.sin(a) * h * l, edge - h * l); ctx.fillStyle = tone; oval(ctx, x + Math.sin(a) * h * l, edge - h * l, 5 * u); }
    ctx.globalAlpha = 1;
  }
}
function paintBench(ctx, g) {
  const { w, h, small } = g, u = small ? 0.5 : 1, top = g.oy + g.floor - 30 * u, front = g.oy + g.floor + 26 * u;
  ctx.fillStyle = grad(ctx, top, front, "#fffaf0", "#fbe9cd"); ctx.fillRect(0, top, w, front - top);
  for (let i = 0; i < 150; i++) { ctx.fillStyle = ["rgba(239,95,73,.35)", "rgba(27,127,166,.3)", "rgba(222,184,120,.6)"][i % 3]; oval(ctx, w * rnd(i, 41), top + 4 * u + (front - top - 8 * u) * rnd(i, 42), (1.4 + 2.4 * rnd(i, 43)) * u, 1.1 * u, rnd(i, 44) * 3); }
  ctx.fillStyle = "rgba(255,255,255,.9)"; ctx.fillRect(0, top, w, 2.5 * u);
  ctx.fillStyle = grad(ctx, front, front + 13 * u, "#ff8f78", "#d9472f"); ctx.fillRect(0, front, w, 13 * u);
  ctx.fillStyle = grad(ctx, front + 13 * u, h, "#ffe9d2", "#f7cda9"); ctx.fillRect(0, front + 13 * u, w, h);
  ctx.fillStyle = "#fff6e9"; const r = 23 * u; for (let x = -r; x < w + r; x += r * 2) { ctx.beginPath(); ctx.arc(x + r, front + 13 * u, r, 0, Math.PI); ctx.fill(); }
  ctx.fillStyle = "rgba(15,51,71,.12)"; ctx.fillRect(0, front + 13 * u, w, 3 * u);
}
function fish(ctx, tone, t) {
  ctx.fillStyle = tone; oval(ctx, 0, 0, 15, 8.5); poly(ctx, -12, 0, -24, -8 + Math.sin(t * 9) * 3, -24, 8 + Math.sin(t * 9) * 3);
  ctx.fillStyle = "rgba(255,255,255,.75)"; ctx.fillRect(-3, -7.6, 4, 15.2); ctx.fillStyle = "#12313f"; oval(ctx, 9, -2, 1.7);
}
function drawRoom(ctx, s, g) {
  const ui = s._ui, u = g.small ? 0.5 : 1, t = ui.clock, edge = g.oy + g.floor - 30 * u, sky = g.tall ? g.flags : g.top;
  sheet(ctx, "wall", g.w, g.h, g.k, q => paintWall(q, g));
  ctx.save(); ctx.beginPath(); ctx.rect(0, 0, g.w, edge); ctx.clip();
  for (let i = 0; i < 7; i++) { // a school of fish and a patient on its round, far behind the glass
    const v = 14 + 11 * rnd(i, 3), span = g.w + 120, x = ((i * 190 + t * v) % span) - 60, y = sky + (edge - sky) * (0.12 + 0.62 * rnd(i, 5)) + Math.sin(t * 0.8 + i) * 6 * u, back = i % 3 === 0;
    ctx.globalAlpha = 0.55; ctx.save(); ctx.translate(back ? g.w - x : x, y); ctx.scale((back ? -1 : 1) * u, u); fish(ctx, ["#ffb347", "#ff7f6e", "#ffe27a"][i % 3], t + i); ctx.restore();
  }
  const tx = ((t * 11 + g.w * 0.62) % (g.w + 260)) - 130;
  ctx.globalAlpha = 0.66; at(ctx, tx, sky + (edge - sky) * 0.15 + Math.sin(t * 0.5) * 8 * u, 0.8 * u, () => turtle(ctx, "swim", t * 0.6, true), Math.sin(t * 0.5) * 0.06);
  ctx.globalAlpha = 0.6; ctx.strokeStyle = "#fff"; ctx.lineWidth = 1.3 * u + 0.3;
  for (let i = 0; i < 18; i++) { const q = (rnd(i, 61) + t * (0.03 + 0.03 * rnd(i, 62))) % 1; ctx.beginPath(); ctx.arc(g.w * rnd(i, 63) + Math.sin(t + i) * 5 * u, edge - q * edge, (2 + 4 * rnd(i, 64)) * u, 0, TAU); ctx.stroke(); }
  ctx.restore();
  sheet(ctx, "bench", g.w, g.h, g.k, q => paintBench(q, g));
}
function confetti(ctx, g, t) { // bubbles and small starfish rise after a finished job
  ctx.save(); ctx.globalAlpha = Math.min(1, t * 2.5);
  for (let i = 0; i < 40; i++) {
    const x = g.w * rnd(i, 71) + Math.sin(t * 9 + i) * 10, y = g.h * (0.15 + 0.95 * rnd(i, 72)) - (1 - t) * g.h * (0.5 + 0.5 * rnd(i, 73)), r = (g.small ? 3.2 : 6.5) * (0.6 + rnd(i, 74));
    if (i % 3) { ctx.strokeStyle = "rgba(255,255,255,.95)"; ctx.lineWidth = g.small ? 1 : 2; ctx.fillStyle = "rgba(200,245,255,.35)"; ctx.beginPath(); ctx.arc(x, y, r, 0, TAU); ctx.fill(); ctx.stroke(); } else { ctx.fillStyle = i % 2 ? SUN : CORAL; star(ctx, x, y, r * 1.5, t * 3 + i); }
  }
  ctx.restore();
}
function star(ctx, x, y, r, rot = 0) { ctx.beginPath(); for (let i = 0; i < 10; i++) { const a = -Math.PI / 2 + rot + (i * Math.PI) / 5, q = i % 2 ? r * 0.5 : r; ctx.lineTo(x + Math.cos(a) * q, y + Math.sin(a) * q); } ctx.closePath(); ctx.fill(); }

// ---------- who works and who waits here ----------
/** Dr Octopus, origin: bottom middle, about 100 × 112. */
function octopus(ctx, mood, t) {
  const body = grad(ctx, -108, 0, "#b592ef", "#7f55c9"), wave = i => Math.sin(t * 2 + i) * 4;
  [[-38, -10], [-20, -3], [20, -3], [38, -10]].forEach(([x, y], i) => { line(ctx, "#8d63d6", 13, x * 0.5, -26, x * 1.05, -14, x * 1.2 + wave(i), y + 4, x * 1.2 + wave(i) - Math.sign(x) * 9, y - 4); ctx.fillStyle = "#e3d2ff"; oval(ctx, x * 1.02, y - 6, 2.4); });
  ctx.fillStyle = body; ctx.beginPath(); ctx.moveTo(-30, -20); ctx.bezierCurveTo(-52, -58, -40, -106, 0, -106); ctx.bezierCurveTo(40, -106, 52, -58, 30, -20); ctx.quadraticCurveTo(0, -8, -30, -20); ctx.fill();
  ctx.fillStyle = "rgba(255,255,255,.22)"; oval(ctx, -17, -87, 11, 7, -0.6);
  ctx.fillStyle = "#fff"; poly(ctx, -26, -24, 0, -14, 26, -24, 22, -6, 0, 2, -22, -6); line(ctx, "#c9d6df", 1.6, 0, -14, 0, 1); ctx.fillStyle = CORAL; star(ctx, 13, -10, 4.4);
  // head mirror
  line(ctx, "#4b2f8a", 4, -37, -80, 0, -92, 37, -80); ctx.fillStyle = "#e8f3f8"; oval(ctx, 0, -92, 10, 10); ctx.fillStyle = "#9fc4d6"; oval(ctx, 0, -92, 4, 4);
  const blink = t % 4.3 < 0.13 ? 0.12 : 1;
  for (const x of [-15, 15]) { ctx.fillStyle = "#fff"; oval(ctx, x, -58, 11.5, 12.5 * blink); ctx.fillStyle = "#26164f"; oval(ctx, x + 1.5, -57, 5.6, 6.6 * blink); ctx.fillStyle = "#fff"; oval(ctx, x + 3.5, -60, 2, 2 * blink); ctx.strokeStyle = "#4b2f8a"; ctx.lineWidth = 2.2; ctx.beginPath(); ctx.arc(x, -58, 13.5, 0, TAU); ctx.stroke(); }
  line(ctx, "#4b2f8a", 2.2, -2, -59, 2, -59);
  ctx.fillStyle = "rgba(255,130,140,.55)"; oval(ctx, -27, -42, 6, 4); oval(ctx, 27, -42, 6, 4);
  if (mood === "good") { ctx.fillStyle = "#5a2350"; ctx.beginPath(); ctx.arc(0, -40, 9, 0, Math.PI); ctx.fill(); ctx.fillStyle = "#ff8d8d"; oval(ctx, 0, -34, 4.5, 2.6); } else if (mood === "warn") line(ctx, "#4b2f8a", 3, -7, -36, 0, -40, 7, -36); else line(ctx, "#4b2f8a", 3, -7, -39, 0, -33, 7, -39);
}
/** Side view, looking right; origin in the middle, about 130 × 80. */
function turtle(ctx, mood, t, bandage) {
  const f = Math.sin(t * 3) * (mood === "swim" ? 0.35 : 0.06), skin = "#8fc06a", dark = "#4f8a4a";
  ctx.fillStyle = dark; at(ctx, -34, 14, 1, () => oval(ctx, -10, 8, 20, 7, 0.7 + f)); at(ctx, 24, 16, 1, () => oval(ctx, 2, 14, 9, 25, -0.5 - f));
  ctx.fillStyle = skin; ctx.beginPath(); ctx.moveTo(30, 2); ctx.quadraticCurveTo(48, -20, 62, -18); ctx.quadraticCurveTo(80, -16, 78, -3); ctx.quadraticCurveTo(76, 8, 60, 6); ctx.quadraticCurveTo(48, 12, 34, 16); ctx.fill();
  ctx.fillStyle = "#e9dba6"; ctx.beginPath(); ctx.ellipse(-4, 10, 46, 14, 0, 0, Math.PI); ctx.fill();
  ctx.fillStyle = grad(ctx, -40, 14, "#c98a45", "#8a5526"); ctx.beginPath(); ctx.moveTo(-54, 12); ctx.bezierCurveTo(-48, -44, 34, -50, 44, 10); ctx.quadraticCurveTo(-4, 22, -54, 12); ctx.fill();
  ctx.strokeStyle = "rgba(80,45,15,.5)"; ctx.lineWidth = 2; for (const x of [-30, -8, 14]) { ctx.beginPath(); ctx.moveTo(x - 9, 14); ctx.lineTo(x - 3, -10); ctx.lineTo(x + 8, -26 + Math.abs(x + 8) * 0.25); ctx.stroke(); } line(ctx, "rgba(80,45,15,.5)", 2, -42, -10, -4, -16, 38, -8);
  ctx.fillStyle = dark; at(ctx, 22, 12, 1, () => oval(ctx, 0, 14, 9, 24, 0.55 + f));
  if (bandage) { ctx.fillStyle = "#fff"; at(ctx, 14, 26, 1, () => { rr(ctx, -9, -5, 18, 9, 3); ctx.fill(); ctx.fillStyle = CORAL; ctx.fillRect(-1.4, -3.5, 2.8, 6); ctx.fillRect(-4, -1.9, 8, 2.8); }, 0.55 + f); }
  face(ctx, 64, -8, mood);
}
function face(ctx, x, y, mood) { // one eye and a mouth
  ctx.fillStyle = "#fff"; oval(ctx, x, y, 5, 5.6); ctx.fillStyle = "#15313c"; oval(ctx, x + 1.4, y + 0.4, 2.8, 3.2);
  if (mood === "bad") { line(ctx, "#15313c", 2, x - 5, y - 9, x + 5, y - 6); line(ctx, "#15313c", 2, x + 1, y + 11, x + 6, y + 8, x + 11, y + 11); } else line(ctx, "#15313c", 2, x + 1, y + 8, x + 7, y + 12, x + 11, y + 7);
}
function seahorse(ctx, mood, t) {
  const w = Math.sin(t * 2.4) * 2, tone = grad(ctx, -56, 56, "#ffcf5e", "#ef8b3c");
  ctx.strokeStyle = tone; ctx.lineCap = "round"; ctx.lineWidth = 11; ctx.beginPath(); ctx.moveTo(2, 14); ctx.bezierCurveTo(-8, 40, 20 + w, 58, 20 + w, 42); ctx.stroke();
  ctx.fillStyle = tone; ctx.beginPath(); ctx.moveTo(-2, -34); ctx.bezierCurveTo(-26, -14, -24, 18, 0, 26); ctx.bezierCurveTo(26, 14, 24, -10, 12, -30); ctx.fill();
  oval(ctx, 8, -40, 16, 14); line(ctx, "#ef9a45", 8, 18, -38, 36, -34); poly(ctx, -4, -50, 2, -64, 9, -53, 16, -62, 18, -48);
  ctx.fillStyle = "rgba(255,255,255,.7)"; ctx.beginPath(); ctx.ellipse(-22, -2, 9, 14 + w, 0.3, 0, TAU); ctx.fill(); ctx.strokeStyle = "rgba(170,80,20,.5)"; ctx.lineWidth = 1.8; for (const y of [-12, -2, 8, 17]) { ctx.beginPath(); ctx.moveTo(-12, y); ctx.quadraticCurveTo(2, y + 6, 15, y - 2); ctx.stroke(); }
  face(ctx, 10, -42, mood === "bad" ? "bad" : "");
}
/** Front view, claws up; origin: bottom middle, about 110 × 100 with the claws. */
function crab(ctx, mood, t, tone = ["#ff8a5c", "#d9472f"]) {
  const c = grad(ctx, -60, 0, ...tone);
  for (const d of [-1, 1]) { for (const [x, y] of [[44, -4], [50, -14], [40, 0]]) line(ctx, tone[1], 5, d * 22, -22, d * x, -26 + (y + 14) * 0.5, d * (x + 6), y); line(ctx, tone[1], 9, d * 30, -34, d * 46, -50, d * 34, -66); ctx.fillStyle = c; oval(ctx, d * 32, -78, 13, 15, d * 0.3); ctx.fillStyle = tone[1]; poly(ctx, d * 30, -80, d * 26, -98, d * 36, -96); }
  ctx.fillStyle = c; ctx.beginPath(); ctx.ellipse(0, -26, 38, 24, 0, 0, TAU); ctx.fill(); ctx.fillStyle = "rgba(255,255,255,.25)"; oval(ctx, -14, -38, 10, 5, -0.4);
  for (const x of [-11, 11]) { line(ctx, tone[1], 4, x, -44, x, -52); ctx.fillStyle = "#fff"; oval(ctx, x, -55, 7, 7.5); ctx.fillStyle = "#15313c"; oval(ctx, x + Math.sin(t) * 1.4, -54, 3.4, 4); }
  if (mood === "bad") line(ctx, "#6b1c10", 3, -8, -20, 0, -25, 8, -20); else line(ctx, "#6b1c10", 3, -8, -24, 0, -17, 8, -24);
}
function sunbird(ctx, t, happy) { // origin: feet
  const hop = happy ? Math.abs(Math.sin(t * 5)) * 5 : 0;
  ctx.translate(0, -hop);
  ctx.fillStyle = "#17587a"; poly(ctx, 16, -16, 44, -2, 38, 6, 12, -8); ctx.fillStyle = grad(ctx, -50, -4, "#2f9fd0", "#ffcf4d"); oval(ctx, 0, -20, 20, 16, -0.35);
  ctx.fillStyle = "#7a2fa8"; oval(ctx, -16, -38, 12, 11); ctx.strokeStyle = "#1c2d36"; ctx.lineWidth = 2.6; ctx.lineCap = "round"; ctx.beginPath(); ctx.moveTo(-26, -38); ctx.quadraticCurveTo(-40, -38, -44, -28); ctx.stroke();
  ctx.fillStyle = "#fff"; oval(ctx, -18, -40, 3.6); ctx.fillStyle = "#111"; oval(ctx, -18.6, -39.6, 2); ctx.fillStyle = "#1f7fae"; at(ctx, 6, -22, 1, () => oval(ctx, 0, 0, 16, 8, 0.4 + (happy ? Math.sin(t * 22) * 0.5 : 0)));
  line(ctx, "#6b3b1a", 2, -3, -5, -3, 1); line(ctx, "#6b3b1a", 2, 4, -5, 4, 1);
}
const GUEST = { 1: turtle, 2: seahorse, 3: (ctx, mood, t) => at(ctx, 0, 48, 0.95, () => crab(ctx, mood, t, ["#7fb4d8", "#2f6f9f"])) };

// ---------- top and bottom of the stage ----------
function drawFlags(ctx, s, g) {
  const sm = g.small, y0 = sm ? 3 : 8, ui = s._ui;
  line(ctx, "#8a5b34", sm ? 1.6 : 3, 0, y0 - 1, g.w / 2, y0 + (sm ? 2 : 4), g.w, y0 - 1);
  flagsOf(g).forEach((b, i) => {
    const on = s.job === b.id, done = s.done.includes(String(JOBS[b.id].no)), hot = ui.hover === `job-${b.id}`;
    const x = b.x + (sm ? 1.2 : 4), w = b.w - (sm ? 2.4 : 8), y = y0 + 1, h = b.h - y - (on ? 0 : sm ? 2 : 5), cut = sm ? 4 : 8, sway = Math.sin(ui.clock * 1.6 + i) * (sm ? 0.5 : 1.2);
    shadow(ctx, 3, 1.5, () => { ctx.fillStyle = on ? grad(ctx, y, y + h, "#ff7f68", "#d9472f") : hot ? "#fff" : i % 2 ? "#fff2d8" : "#e4f6f5"; poly(ctx, x, y, x + w, y, x + w + sway, y + h, x + w / 2 + sway, y + h - cut, x + sway, y + h); });
    ctx.strokeStyle = on ? DEEP : "rgba(15,51,71,.25)"; ctx.lineWidth = on ? 1.6 : 1; ctx.stroke();
    const color = on ? "#fff" : INK;
    if (sm) { txt(ctx, String(i + 1), x + w / 2, y + 7, { size: 9.4, weight: 800, color, align: "center" }); txt(ctx, JOBS[b.id].tab, x + w / 2, y + 16.6, { size: 9.2, weight: 700, color, align: "center", maxW: w - 3 }); }
    else { txt(ctx, `${i + 1}`, x + w / 2, y + 14, { size: 14, weight: 800, color, align: "center" }); txt(ctx, JOBS[b.id].tab, x + w / 2, y + 31, { size: 15, weight: 700, color, align: "center", maxW: w - 8 }); }
    if (done) { ctx.fillStyle = "#fff"; star(ctx, x + w - (sm ? 7 : 13), y + (sm ? 7 : 13), sm ? 6.4 : 11); ctx.fillStyle = "#e69a10"; star(ctx, x + w - (sm ? 7 : 13), y + (sm ? 7 : 13), sm ? 4.8 : 8.4); }
  });
}
function drawBubble(ctx, s, g) {
  const b = g.bubble, sm = g.small, ui = s._ui, t = talk(s), r = sm ? 11 : 20;
  shadow(ctx, 10, 3, () => { ctx.fillStyle = PAPER; rr(ctx, b.x, b.y, b.w, b.h, r); ctx.fill(); });
  ctx.save(); rr(ctx, b.x, b.y, b.w, b.h, r); ctx.clip();
  ctx.fillStyle = grad(ctx, b.y, b.y + b.h, "#d6f3f1", "#8fd9da"); ctx.fillRect(b.x, b.y, sm ? 45 : 108, b.h);
  at(ctx, b.x + (sm ? 22.5 : 54), b.y + b.h + (sm ? 1 : 2), sm ? 0.46 : 1.04, () => octopus(ctx, t.tone, ui.clock), Math.sin(ui.clock * 1.7) * 0.02);
  ctx.restore();
  ctx.strokeStyle = t.tone === "good" ? GOOD : t.tone === "warn" ? "#d9662c" : "rgba(15,51,71,.3)"; ctx.lineWidth = t.tone ? (sm ? 1.6 : 2.6) : 1.2; rr(ctx, b.x, b.y, b.w, b.h, r); ctx.stroke();
  const list = buttonsOf(ctx, s, g), x = b.x + (sm ? 51 : 122), w = b.x + b.w - (sm ? 7 : 18) - x, top = b.y + (sm ? 4 : 8), bottom = list.length ? list[0].y - (sm ? 2 : 5) : b.y + b.h - (sm ? 4 : 8);
  block(ctx, t.text, x, top, w, bottom - top, { size: sm ? 12.5 : 19, min: sm ? 8.6 : 13, weight: 700, color: t.tone === "good" ? GOOD : t.tone === "warn" ? WARN : INK, lh: 1.25 });
  const jitter = ui.nudge > 0 ? Math.sin(ui.nudge * 30) * 5 * ui.nudge * (sm ? 0.6 : 1) : 0;
  for (const q of list) {
    const hot = ui.hover === q.id, down = ui.press === q.id;
    ctx.save(); ctx.translate(jitter, down ? 1.5 : 0);
    shadow(ctx, hot ? 8 : 4, down ? 1 : 2.5, () => { ctx.fillStyle = q.main ? grad(ctx, q.y, q.y + q.h, "#ff7860", "#c93d28") : q.answer ? grad(ctx, q.y, q.y + q.h, "#2495ba", "#12658a") : hot ? "#fff" : "#fdeed6"; rr(ctx, q.x, q.y, q.w, q.h, q.h / 2.2); ctx.fill(); });
    if (hot && (q.main || q.answer)) { ctx.fillStyle = "rgba(255,255,255,.16)"; rr(ctx, q.x, q.y, q.w, q.h, q.h / 2.2); ctx.fill(); }
    if (!q.main && !q.answer) { ctx.strokeStyle = "#cf9a5c"; ctx.lineWidth = 1.3; rr(ctx, q.x, q.y, q.w, q.h, q.h / 2.2); ctx.stroke(); }
    txt(ctx, q.label, q.x + q.w / 2, q.y + q.h / 2 + 0.5, { size: q.size, weight: 700, color: q.main || q.answer ? "#fff" : INK, align: "center", maxW: q.w - (sm ? 8 : 18) });
    ctx.restore();
  }
  const said = guessText(s), free = b.x + b.w - (sm ? 6 : 16) - (list.length ? list.at(-1).x + list.at(-1).w + (sm ? 6 : 16) : x); // the guess stays in sight where there is room
  if (said) {
    const size = sm ? 9.4 : 14.5, wide = measure(ctx, `Em đoán: ${said}`, size, 700) + size * 1.1, tight = measure(ctx, said, size, 700) + size * 1.1, right = b.x + b.w - (sm ? 6 : 16), y = b.y + b.h - (sm ? 18.5 : 28), tone = { size, bg: "#e4f3f8", color: "#0d5474", edge: "#9ccbdc" };
    if (wide <= free) pill(ctx, `Em đoán: ${said}`, right - wide / 2, y, tone);
    else if (tight <= free) { txt(ctx, "Em đoán:", right - tight / 2, y - size * 0.75, { size: size * 0.9, weight: 700, color: "#0d5474", align: "center" }); txt(ctx, said, right - tight / 2, y + size * 0.55, { size, weight: 700, color: "#0d5474", align: "center" }); }
  }
  if (ui.tip > 0 && question(s) && list.length) { ctx.globalAlpha = Math.min(1, ui.tip * 2); pill(ctx, "Đoán trước đã nhé!", list.at(-1).x + list.at(-1).w + (sm ? 58 : 100), list[0].y - (sm ? 6 : 8), { size: sm ? 9.6 : 15, bg: "#ffe9b8", edge: SUN, color: DEEP, weight: 800, hi: b.x + b.w - 4 }); ctx.globalAlpha = 1; }
}
/** The slate at the bottom: every solution as one bar, solute part hatched, all to one scale. */
function drawBars(ctx, s, g) {
  const { strip: r, small: sm } = g, { full, list, mark } = bars(s), ui = s._ui, two = list.length > 1, flask = s.job === "flask";
  shadow(ctx, 8, 3, () => { ctx.fillStyle = "#0f3f58"; rr(ctx, r.x, r.y, r.w, r.h, sm ? 8 : 14); ctx.fill(); });
  const pad = sm ? 7 : 16, chip = sm ? 74 : 172, H = r.h / list.length, x0 = r.x + pad, W = r.w - pad * 2 - chip - (sm ? 6 : 14);
  list.forEach((b, i) => {
    const y = r.y + i * H, key = `bar${s.job}${list.length}${i}`, a = ease(ui, `${key}s`, b.solute), v = ease(ui, `${key}w`, b.solvent), size = two ? (sm ? 9.6 : 15) : sm ? 11 : 17;
    const bh = two ? (sm ? 9 : 14) : sm ? 18 : 28, by = y + H - bh - (two ? (sm ? 3.5 : 5) : sm ? 9 : 13), px = W / full, ty = (y + by) / 2 + (sm ? 0.5 : 1);
    let tx = x0;
    const say = (text, color, weight = 700) => { const left = x0 + W - tx; if (left < 12 || (sm && text.startsWith(" (dư") && measure(ctx, text, size, weight) > left * 1.15)) return; txt(ctx, text, tx, ty, { size, weight, color, maxW: left }); tx += Math.min(left, measure(ctx, text, size, weight)); };
    const parts = [[`${b.name}: `, "#a9d4e4"], [`${num(b.solute, 2)} ${b.unit} ${b.what}`, "#ffd9a0"], [" + ", "#fff"], [`${num(b.solvent, 2)} ${b.unit} nước`, "#9fe3ff"], [` = ${num(b.total, 2)} ${b.unit}${two || sm ? "" : " dung dịch"}`, "#fff"]].filter((_, j) => !j || (j === 1 ? b.solute || !b.solvent : j === 3 ? b.solvent : b.solute && b.solvent));
    if (!b.solute && !b.solvent) parts.splice(1, 9, ["trống", "#fff"]);
    if (b.solid > 1e-9) parts.push([sm ? ` (dư ${num(b.solid, 1)} g)` : `  (và ${num(b.solid, 1)} g chưa tan)`, "#ffd9a0"]);
    for (const [text, color] of parts) say(text, color);
    ctx.fillStyle = "rgba(255,255,255,.12)"; rr(ctx, x0, by, W, bh, bh / 2.5); ctx.fill();
    const end = Math.min(W, (a + v) * px), sx = Math.min(end, a * px);
    ctx.save(); rr(ctx, x0, by, end, bh, bh / 2.5); ctx.clip();
    ctx.fillStyle = grad(ctx, by, by + bh, "#7fd6f7", "#2f9fd0"); ctx.fillRect(x0, by, end, bh);
    ctx.fillStyle = "#fff4dd"; ctx.fillRect(x0, by, sx, bh);
    ctx.save(); ctx.beginPath(); ctx.rect(x0, by, sx, bh); ctx.clip(); for (let q = -bh; q < sx + 2; q += sm ? 4 : 7) line(ctx, "#e07a3a", sm ? 1 : 1.8, x0 + q, by + bh, x0 + q + bh, by); ctx.restore();
    ctx.fillStyle = "#fff"; if (sx > 0) ctx.fillRect(x0 + sx - (sm ? 0.6 : 1), by, sm ? 1.2 : 2, bh);
    ctx.restore();
    if (mark) { const mx = x0 + mark * px; line(ctx, SUN, sm ? 1.4 : 2.4, mx, by - (sm ? 3 : 5), mx, by + bh + (sm ? 2 : 4)); txt(ctx, `${num(mark / 1000)} L`, mx + (sm ? 3 : 6), by + bh / 2 + 0.5, { size: sm ? 8.6 : 13, weight: 800, color: SUN, maxW: x0 + W - mx }); }
    const cx = r.x + r.w - pad - chip, ch = H - (sm ? 6 : 12), known = b.strength != null;
    ctx.fillStyle = known ? PAPER : "#285a73"; rr(ctx, cx, y + (H - ch) / 2, chip, ch, sm ? 6 : 10); ctx.fill();
    const second = b.molar ? (sm ? 9.5 : 16) : 0; // the free bench gives both concentrations
    if (second) txt(ctx, `C = ${b.molar}`, cx + chip / 2, y + H / 2 + second * 0.95, { size: second * 1.2, weight: 800, color: SEA_BLUE, align: "center", maxW: chip - (sm ? 6 : 14) });
    txt(ctx, `${flask ? "C" : "C%"} = ${b.strength ?? "?"}`, cx + chip / 2, y + H / 2 + 0.5 - second * 0.7, { size: two ? (sm ? 12 : 20) : sm ? 14 : 26, weight: 800, color: known ? DEEP : "#d5ecf5", align: "center", maxW: chip - (sm ? 6 : 14) });
  });
}

// ---------- glass, water, taps ----------
const WATER = ["rgba(226,247,252,.62)", "rgba(170,222,238,.62)"]; // colourless solutions all look the same
/** An open glass: x is its middle, base its floor. */
function glass(ctx, x, base, w, h, level, { tint = WATER, lip = 0, dots = 0, seed = 1, sm } = {}) {
  const top = base - Math.min(level, h);
  if (level > 0.5) {
    ctx.save(); rr(ctx, x - w / 2 + 1, base - h, w - 2, h - 1, [0, 0, w * 0.09, w * 0.09]); ctx.clip();
    ctx.fillStyle = grad(ctx, top, base, ...tint); ctx.fillRect(x - w / 2, top, w, level);
    if (dots) { ctx.fillStyle = "#fff"; ctx.strokeStyle = "rgba(168,50,31,.75)"; ctx.lineWidth = sm ? 0.6 : 1.1; const rows = Math.max(1, Math.round(Math.sqrt((dots * level) / w))), cols = Math.ceil(dots / rows); for (let i = 0; i < dots; i++) { const r = i % rows, c = Math.floor(i / rows); ctx.beginPath(); ctx.arc(x - w / 2 + (w * (c + 0.5 + 0.55 * (rnd(i, seed) - 0.5))) / cols, top + (level * (r + 0.5 + 0.55 * (rnd(i, seed + 9) - 0.5))) / rows, sm ? 1.3 : 2.9, 0, TAU); ctx.fill(); ctx.stroke(); } }
    ctx.fillStyle = "rgba(255,255,255,.75)"; ctx.fillRect(x - w / 2, top, w, sm ? 1 : 2);
    ctx.restore();
  }
  ctx.strokeStyle = GLASS; ctx.lineWidth = sm ? 1.8 : 3.4; ctx.lineJoin = "round"; ctx.beginPath(); ctx.moveTo(x - w / 2 - lip, base - h); ctx.lineTo(x - w / 2, base - h + lip); ctx.arcTo(x - w / 2, base, x, base, w * 0.09); ctx.arcTo(x + w / 2, base, x + w / 2, base - h, w * 0.09); ctx.lineTo(x + w / 2, base - h + lip); ctx.lineTo(x + w / 2 + lip, base - h); ctx.stroke();
  ctx.fillStyle = "rgba(255,255,255,.3)"; rr(ctx, x - w / 2 + w * 0.07, base - h * 0.92, w * 0.05, h * 0.78, w * 0.025); ctx.fill();
}
/** Brass tap: the lever hangs up when shut and is pulled down. (x, y) is the turning point of the lever. */
function tap(ctx, x, y, k, open, hot, pipe) {
  if (pipe) pipe();
  at(ctx, x, y, k, () => {
    ctx.fillStyle = grad(ctx, -12, 14, "#ffe49a", "#c8892a"); rr(ctx, -14, -10, 28, 22, 6); ctx.fill(); ctx.strokeStyle = "rgba(110,65,10,.6)"; ctx.lineWidth = 1.4; ctx.stroke();
    ctx.rotate(-1.15 + open * 1.75);
    if (hot) { ctx.shadowColor = "#fff"; ctx.shadowBlur = 12; }
    line(ctx, DEEP, 10, 2, 0, 32, 0); line(ctx, CORAL, 7, 2, 0, 32, 0); ctx.fillStyle = "#fff"; oval(ctx, 34, 0, 7.5); ctx.fillStyle = CORAL; oval(ctx, 34, 0, 4.6); ctx.fillStyle = "#8a5a18"; oval(ctx, 0, 0, 5);
  });
}
const flow = (ctx, x, y0, y1, w, t, tone = "rgba(215,243,250,.92)") => { if (y1 <= y0) return; ctx.fillStyle = tone; ctx.beginPath(); ctx.moveTo(x - w / 2, y0); ctx.lineTo(x + w / 2, y0); ctx.lineTo(x + w * 0.38 + Math.sin(t * 30) * w * 0.08, y1); ctx.lineTo(x - w * 0.38 + Math.sin(t * 27) * w * 0.08, y1); ctx.fill(); oval(ctx, x, y1, w * 0.9, w * 0.28); };
/** A water pipe from the right wall with its spout at sx. */
function pipeTo(ctx, g, [x, y, k], sx) {
  const w = 13 * k, y2 = y + 2 * k, down = y + 26 * k;
  for (const [c, q] of [["#8f5f16", w + 2.5 * k], ["#e9b64c", w], ["rgba(255,244,200,.8)", w * 0.28]]) { ctx.strokeStyle = c; ctx.lineWidth = q; ctx.lineCap = "butt"; ctx.lineJoin = "round"; ctx.beginPath(); ctx.moveTo(g.sw + g.ox + 4, y2); ctx.lineTo(sx + 16 * k, y2); ctx.quadraticCurveTo(sx, y2, sx, down); ctx.stroke(); }
  return down;
}
const running = ui => (ui.drag?.mode === "lever" ? ui.drag.open : ui.dose > 0 ? 0.6 : 0);
/** A hydrometer. Origin: its lowest point. The mark c % is at the surface when it floats in a c % solution. */
function hydrometer(ctx, k) {
  const zero = -(FLOAT.bulb + FLOAT.gap + FLOAT.top * FLOAT.step), top = zero - 16;
  ctx.save(); ctx.scale(k, k);
  ctx.fillStyle = "rgba(255,255,255,.95)"; rr(ctx, -5, top, 10, -top - FLOAT.bulb + 6, 5); ctx.fill(); ctx.strokeStyle = "#5b7c8c"; ctx.lineWidth = 1.4; ctx.stroke();
  for (let c = 0; c <= FLOAT.top; c += 5) line(ctx, c % 10 ? "#5b7c8c" : DEEP, c % 10 ? 1.4 : 2, -4, zero + c * FLOAT.step, c % 10 ? 1 : 4, zero + c * FLOAT.step);
  ctx.fillStyle = "#ffd76e"; ctx.beginPath(); ctx.ellipse(0, -FLOAT.bulb / 2, 11, FLOAT.bulb / 2, 0, 0, TAU); ctx.fill(); ctx.stroke();
  ctx.fillStyle = "#58656e"; for (const [x, y] of [[-4, -6], [4, -6], [0, -4], [-1, -10], [6, -11], [-6, -11]]) oval(ctx, x, y, 2.6);
  ctx.fillStyle = CORAL; poly(ctx, 0, top - 15, 17, top - 9, 0, top - 3); line(ctx, "#5b7c8c", 1.6, 0, top + 2, 0, top - 16);
  ctx.restore();
}
/** Magnified stem at the water line. */
function gauge(ctx, x, y, r, c, sm) {
  const step = r * 0.42;
  shadow(ctx, 6, 2, () => { ctx.fillStyle = "#eef9fb"; oval(ctx, x, y, r); });
  ctx.save(); ctx.beginPath(); ctx.arc(x, y, r, 0, TAU); ctx.clip();
  ctx.fillStyle = "#a6dcec"; ctx.fillRect(x - r, y, r * 2, r);
  ctx.fillStyle = "#fff"; ctx.fillRect(x - r * 0.5, y - r, r, r * 2); line(ctx, "#5b7c8c", sm ? 1 : 1.6, x - r * 0.5, y - r, x - r * 0.5, y + r); line(ctx, "#5b7c8c", sm ? 1 : 1.6, x + r * 0.5, y - r, x + r * 0.5, y + r);
  for (let m = Math.max(0, Math.floor(c - 3)); m <= c + 3; m++) { const q = y + (m - c) * step, big = m % 5 === 0; line(ctx, big ? DEEP : INK, sm ? 1 : 1.8, x - r * 0.5, q, x - r * (big ? 0.1 : 0.2), q); txt(ctx, String(m), x + r * 0.18, q, { size: r * (big ? 0.4 : 0.34), weight: big ? 800 : 600, color: big ? DEEP : INK, align: "center" }); }
  ctx.fillStyle = "rgba(80,180,215,.35)"; ctx.fillRect(x - r, y, r * 2, r); line(ctx, SEA_BLUE, sm ? 1.6 : 2.6, x - r, y, x + r, y);
  ctx.restore();
  ctx.strokeStyle = "#d59b35"; ctx.lineWidth = sm ? 2 : 4; ctx.beginPath(); ctx.arc(x, y, r, 0, TAU); ctx.stroke();
}
const ground = (ctx, x, y, a, b) => { ctx.fillStyle = "rgba(110,70,30,.22)"; oval(ctx, x, y, a, b); };
/** Where a loose thing is drawn now: under the finger, or gliding to its place. */
function glide(ui, id, x, y, rate = 12) {
  const a = (ui.at[id] ??= { x, y }), d = ui.drag;
  if (d?.id === id && d.moved && d.mode === "carry") { a.x = d.x + d.ox; a.y = d.y + d.oy; } else { const f = 1 - Math.exp(-rate * ui.dt); a.x = mix(a.x, x, f); a.y = mix(a.y, y, f); }
  return a;
}
const held = (ui, id) => ui.drag?.id === id && ui.drag.moved;
const lit = (ui, id) => ui.hover === id && !ui.drag;
/** A beckoning ring around the thing to touch next. */
function cue(ctx, g, ui, x, y, r) {
  if (ui.drag || ui.dose > 0) return;
  const q = (ui.clock * 0.9) % 1;
  ctx.save(); ctx.globalAlpha = (1 - q) * 0.95; ctx.strokeStyle = SUN; ctx.lineWidth = g.small ? 2.4 : 4.5; ctx.beginPath(); ctx.arc(x, y, r * (0.75 + 0.5 * q), 0, TAU); ctx.stroke(); ctx.restore();
}
const label = (ctx, g, text, x, y, more) => pill(ctx, text, x, y, { size: g.small ? 9.6 : 15, lo: 1 - g.ox, hi: g.sw + g.ox - 1, ...more });

// ---------- 1. two jugs ----------
function sameScene(ctx, s, g, ui) {
  const P = PLACE.same(g), sm = g.small, F = g.floor, p = phase(s), t = ui.clock;
  const xs = P.a[0] - P.a[1], xe = P.b[0] + P.b[1] * 0.62;
  ctx.fillStyle = "rgba(110,70,30,.2)"; ctx.fillRect(xs, F - 2, xe - xs, sm ? 3 : 6);
  for (const x of [xs + (sm ? 8 : 18), xe - (sm ? 10 : 22)]) { ctx.fillStyle = "#c98f55"; ctx.fillRect(x - (sm ? 4 : 9), P.shelf, sm ? 8 : 18, F - P.shelf); }
  ctx.fillStyle = grad(ctx, P.shelf, P.shelf + (sm ? 7 : 15), "#f3c78e", "#bd7f43"); rr(ctx, xs - 6, P.shelf, xe - xs + 12, sm ? 7 : 15, 4); ctx.fill();
  const open = running(ui), draining = p === "drain" && open > 0.05;
  // pail under the tap
  const gone = BIG - ease(ui, "left", s.left, 14), [px, pw, ph] = P.pail;
  ground(ctx, px, F, pw * 0.7, sm ? 3 : 7);
  if (draining) flow(ctx, px - (sm ? 5 : 10), P.tap[1] + (sm ? 7 : 16), F - 4, sm ? 3.5 : 8, t);
  ctx.fillStyle = grad(ctx, F - ph, F, "#ffb09c", "#e0614a"); poly(ctx, px - pw / 2, F - ph, px + pw / 2, F - ph, px + pw * 0.4, F, px - pw * 0.4, F); ctx.fillStyle = "#8e3021"; oval(ctx, px, F - ph, pw / 2, sm ? 3 : 7); if (gone > 1) { ctx.fillStyle = "#cdeef6"; oval(ctx, px, F - ph + 1, pw * 0.42, sm ? 2.2 : 5); }
  if (p === "drain" || p === "won") label(ctx, g, `đã xả ${num(BIG - s.left)} g`, px, F - ph / 2 + (sm ? 1 : 2), { size: sm ? 8.6 : 14 });
  const f = floatPlace(s, g), a = glide(ui, "float", f.x, f.y, 7), up = held(ui, "float");
  if (!f.id || p === "measure") { ground(ctx, P.home, F, sm ? 12 : 26, sm ? 2.5 : 5); ctx.fillStyle = "#c98f55"; rr(ctx, P.home - (sm ? 11 : 24), F - (sm ? 9 : 20), sm ? 22 : 48, sm ? 9 : 20, 3); ctx.fill(); }
  const bob = f.id && !up ? Math.sin(t * 2.2) * (sm ? 0.5 : 1.2) : 0;
  if (f.id || up) hydroAt(); // behind the glass front
  for (const id of ["a", "b"]) {
    const [x, w, h] = P[id], known = s.tested.includes(id), [m] = jug(s, id), level = ease(ui, `lv${id}`, jugLevel(P, s, id), 14);
    glass(ctx, x, P.shelf, w, h, level, { lip: sm ? 3 : 7, dots: known ? Math.round(m * 2) : 0, seed: id === "a" ? 3 : 5, sm });
    const [gm, gw] = jug(s, id);
    label(ctx, g, id === "a" ? "Bình nhỏ" : "Bình to", x, P.shelf + (sm ? 13 : 28), { bg: "#fff3df" });
    if (!known) { label(ctx, g, `${num(gm)} g muối`, x, P.shelf - level * 0.62, { size: sm ? 8.8 : 14, bg: "#fff4dd", color: DEEP }); label(ctx, g, `${num(gw)} g nước`, x, P.shelf - level * 0.62 + (sm ? 15 : 26), { size: sm ? 8.8 : 14, bg: "#dff4fb", color: "#0d5474" }); }
    if (s.tested.includes(id)) { const [gx, gy, r] = P[`g${id}`]; line(ctx, "#d59b35", sm ? 1.6 : 3, gx + r * 0.9, gy + r * 0.3, x - w / 2 + (sm ? 3 : 8), P.shelf - level); gauge(ctx, gx, gy, r, jugStrength(s, id), sm); }
  }
  tap(ctx, ...P.tap, p === "drain" ? open : 0, lit(ui, "lever"), () => { ctx.fillStyle = "#e0a63c"; ctx.fillRect(P.b[0] + P.b[1] / 2, P.tap[1] - (sm ? 3 : 6), P.tap[0] - P.b[0] - P.b[1] / 2, sm ? 6 : 12); ctx.fillStyle = "#c8892a"; rr(ctx, P.tap[0], P.tap[1] - (sm ? 3 : 6), px - P.tap[0] - (sm ? 1 : 2), sm ? 6 : 12, 3); ctx.fill(); ctx.fillRect(px - (sm ? 9 : 18), P.tap[1], sm ? 8 : 16, sm ? 9 : 18); });
  if (!f.id && !up) hydroAt();
  if (p === "measure") { cue(ctx, g, ui, a.x, a.y - 60 * P.fk, sm ? 26 : 50); if (!f.id) label(ctx, g, "phao đo", P.home + (sm ? 4 : 6), F - (sm ? 78 : 172)); }
  if (p === "drain") cue(ctx, g, ui, P.tap[0] + 8 * P.tap[2], P.tap[1] - 16 * P.tap[2], 30 * P.tap[2]);
  function hydroAt() { at(ctx, a.x, a.y + bob, 1, () => { if (up || lit(ui, "float")) { ctx.shadowColor = "rgba(255,240,170,.95)"; ctx.shadowBlur = 14; } hydrometer(ctx, P.fk); }, up ? 0.06 : bob * 0.012); }
}

// ---------- 2. the balance ----------
function spoonShape(ctx, size) { // handle to the left, bowl right; about 130 wide
  line(ctx, "#8d6033", 7, 4, 0, 78, 0); line(ctx, "#d9a566", 4, 4, -1, 78, -1);
  const r = { big: 24, mid: 15, tiny: 11 }[size];
  ctx.fillStyle = "#fff"; ctx.beginPath(); ctx.ellipse(78 + r, -1, r * 0.95, r * 0.95, 0, Math.PI, TAU); ctx.fill(); ctx.strokeStyle = "#c9d6df"; ctx.lineWidth = 1.2; ctx.stroke();
  for (let i = 0; i < r * 0.6; i++) { ctx.fillStyle = "#dbe6ec"; oval(ctx, 78 + r + (rnd(i, 2) - 0.5) * r * 1.4, -2 - rnd(i, 3) * r * 0.55, 1.4); }
  ctx.fillStyle = grad(ctx, 0, r * 0.6, "#c99358", "#8d6033"); ctx.beginPath(); ctx.ellipse(78 + r, 0, r * 1.08, r * 0.6, 0, 0, Math.PI); ctx.fill();
}
function pinch(ctx, ui, x, y0, y1, k) { // grains falling in
  if (!(ui.pinch > 0)) return;
  const q = 1 - ui.pinch; ctx.fillStyle = "#fff"; for (let i = 0; i < 16; i++) { const v = clamp(q * 1.7 - rnd(i, 3) * 0.6, 0, 1); if (v > 0 && v < 1) oval(ctx, x + (rnd(i, 1) - 0.5) * 34 * k, mix(y0, y1, v * v), 2.8 * k); }
}
function tenScene(ctx, s, g, ui) {
  const P = PLACE.ten(g), sm = g.small, F = g.floor, k = P.k, p = phase(s), o = orderOf(s), t = ui.clock, M = cupMass(s);
  const [tx, tw, th] = P.tub; ground(ctx, tx, F, tw * 0.55, sm ? 3 : 6);
  ctx.fillStyle = grad(ctx, F - th, F, "#fdfefe", "#b9d5e2"); rr(ctx, tx - tw / 2, F - th, tw, th, [3, 3, tw * 0.12, tw * 0.12]); ctx.fill(); ctx.fillStyle = "#4b9dbf"; ctx.fillRect(tx - tw / 2, F - th * 0.72, tw, th * 0.12); ctx.fillStyle = "#fff"; ctx.beginPath(); ctx.ellipse(tx, F - th, tw * 0.46, th * 0.3, 0, Math.PI, TAU); ctx.fill(); txt(ctx, "MUỐI", tx, F - th * 0.32, { size: sm ? 11 : 24, weight: 800, color: "#1d5f80", align: "center" });
  // balance and cup
  const plate = F - 62 * k, [cw, ch] = P.cup, base = plate - 6 * k, full = o ? o.mass * 1.35 : 160, level = ease(ui, "cup", (ch * 0.92 * Math.min(M, full)) / full, 14), mouth = base - ch;
  ground(ctx, P.x, F, 140 * k, 9 * k);
  const down = P.tap && o ? pipeTo(ctx, g, P.tap, P.spout) : 0, open = running(ui);
  if (o && open > 0.05 && p === "work") flow(ctx, P.spout, down, base - level, (4 + 8 * open) * k, t);
  const rest = cup(s), dry = ease(ui, "dry", rest.solid, 8);
  glass(ctx, P.x, base, cw, ch, s.poured || !s.salt ? level : 0, { lip: 7 * k, sm });
  if (dry > 0.05) { const n = Math.min(90, 6 + Math.round(dry * 1.6)); for (let i = 0; i < n; i++) { const e = 7 * k * (0.7 + 0.6 * rnd(i, 3)); at(ctx, P.x - cw * 0.42 + cw * 0.84 * (((i % 15) + 0.6 * rnd(i, 5)) / 15), base - 2 * k - e / 2 - Math.floor(i / 15) * 6 * k, 1, () => { ctx.fillStyle = "#fff"; ctx.strokeStyle = "#7fa0b0"; ctx.lineWidth = 0.8; ctx.fillRect(-e / 2, -e / 2, e, e); ctx.strokeRect(-e / 2, -e / 2, e, e); }, rnd(i, 7) * 1.4); } }
  if (s.order ? s.salt : p === "told") label(ctx, g, rest.solid > 1e-9 ? (s.poured ? `${num(rest.solid)} g muối chưa tan` : `${num(s.salt)} g muối khô`) : `${num(s.salt)} g muối đã tan`, P.x, rest.solid > 1e-9 ? base - Math.max(level, ch * 0.2) - 12 * k : Math.max(base - level * 0.5, base - ch * 0.8), { size: sm ? 8.8 : 14, bg: "#fff4dd", color: DEEP });
  else label(ctx, g, `${num(s.poured)} g nước`, P.x, base - Math.max(level * 0.5, 14 * k), { size: sm ? 8.8 : 14, bg: "#dff4fb", color: "#0d5474" });
  ctx.fillStyle = grad(ctx, plate - 6 * k, plate + 4 * k, "#f5fafc", "#9db6c2"); rr(ctx, P.x - 106 * k, plate - 6 * k, 212 * k, 11 * k, 5 * k); ctx.fill();
  shadow(ctx, 8, 3, () => { ctx.fillStyle = grad(ctx, plate + 5 * k, F, "#ff8a72", "#c93d28"); rr(ctx, P.x - 120 * k, plate + 5 * k, 240 * k, F - plate - 5 * k, 10 * k); ctx.fill(); });
  ctx.fillStyle = "#0b2c3d"; rr(ctx, P.x - 84 * k, plate + 12 * k, 168 * k, 40 * k, 6 * k); ctx.fill();
  txt(ctx, `${num(ease(ui, "scale", M, 12), 1)} g`, P.x, plate + 33 * k, { size: 29 * k, weight: 800, color: "#8effd2", align: "center", maxW: 150 * k });
  if (!sm) txt(ctx, "đã trừ cốc", P.x + 100 * k, plate + 62 * k + 14, { size: 13, weight: 600, color: SOFT, align: "right" });
  pinch(ctx, ui, P.x, mouth - 20 * k, base - level, k);
  if (o) tap(ctx, ...P.tap, p === "work" ? open : 0, lit(ui, "lever"));
  const [ux, uy] = P.spoons[0], u = sm ? 0.5 : 1; shadow(ctx, 5, 2, () => { ctx.fillStyle = grad(ctx, uy - 40 * u, uy + 40 * u, "#e9b87e", "#c98f55"); rr(ctx, ux - 12 * u, uy - 36 * u, 206 * u, (o ? 206 : 80) * u, 10 * u); ctx.fill(); });
  ["big", "mid", "tiny"].forEach((id, i) => {
    const key = `spoon-${id}`, [x, y] = P.spoons[i], a = glide(ui, key, x, y), on = p === "work" || (p === "add" && !i), up = held(ui, key);
    if (!s.order && i) return;
    ctx.save(); ctx.globalAlpha = on ? 1 : 0.5; if (up || lit(ui, key)) { ctx.shadowColor = "rgba(255,240,170,.95)"; ctx.shadowBlur = 14; }
    at(ctx, a.x, a.y, P.sk * (up ? 1.08 : 1), () => spoonShape(ctx, id), up ? 0.25 : 0); ctx.restore();
    if (!up) label(ctx, g, `${num(SPOONS[id])} g`, x + 36 * P.sk, y + (sm ? 12 : 24), { size: sm ? 9.4 : 14.5, bg: "#fff3df" });
  });
  if (p === "add") cue(ctx, g, ui, P.spoons[0][0] + 100 * P.sk, P.spoons[0][1], 32 * P.sk);
  if (p === "work" && !M) { cue(ctx, g, ui, P.spoons[0][0] + 100 * P.sk, P.spoons[0][1], 32 * P.sk); cue(ctx, g, ui, P.tap[0] + 8 * P.tap[2], P.tap[1] - 16 * P.tap[2], 30 * P.tap[2]); }
  if (!o) { // the definition hangs on the wall
    const [x, y, w, h] = P.poster, mid = y + h / 2; shadow(ctx, 6, 3, () => { ctx.fillStyle = "#fffdf4"; rr(ctx, x, y, w, h, sm ? 5 : 10); ctx.fill(); });
    txt(ctx, "C% =", x + w * 0.035, mid, { size: w * 0.088, weight: 800, color: DEEP }); txt(ctx, "m chất tan", x + w * 0.505, mid - h * 0.2, { size: w * 0.072, weight: 700, align: "center" }); line(ctx, INK, sm ? 1 : 2, x + w * 0.31, mid, x + w * 0.7, mid); txt(ctx, "m dung dịch", x + w * 0.505, mid + h * 0.2, { size: w * 0.072, weight: 700, align: "center" }); txt(ctx, "× 100\u00a0%", x + w * 0.72, mid, { size: w * 0.074, weight: 700, maxW: w * 0.265 });
  }
  if (o) {
    const [x, y, w, h] = P.ticket; ctx.save(); ctx.translate(x + w / 2, y + h / 2); ctx.rotate(0.03); ctx.translate(-w / 2, -h / 2);
    shadow(ctx, 6, 3, () => { ctx.fillStyle = "#fffdf4"; rr(ctx, 0, 0, w, h, sm ? 4 : 8); ctx.fill(); }); ctx.fillStyle = "#7ec6d8"; rr(ctx, 0, 0, w, h * 0.22, [sm ? 4 : 8, sm ? 4 : 8, 0, 0]); ctx.fill();
    txt(ctx, `Đơn ${s.order}`, w / 2, h * 0.115, { size: h * 0.12, weight: 800, color: INK, align: "center" }); txt(ctx, `${o.mass} g`, w / 2, h * 0.4, { size: h * 0.2, weight: 800, color: DEEP, align: "center" }); txt(ctx, "dung dịch muối", w / 2, h * 0.59, { size: h * 0.105, weight: 600, color: SOFT, align: "center", maxW: w - 8 }); txt(ctx, pct(o.percent), w / 2, h * 0.79, { size: h * 0.2, weight: 800, color: DEEP, align: "center" });
    if (p === "won") { ctx.globalAlpha = 0.92; ctx.translate(w * 0.6, h * 1.02); ctx.rotate(-0.12); ctx.strokeStyle = GOOD; ctx.lineWidth = h * 0.03; ctx.fillStyle = "rgba(235,255,245,.92)"; rr(ctx, -w * 0.36, -h * 0.14, w * 0.72, h * 0.28, 6); ctx.fill(); ctx.stroke(); txt(ctx, "ĐẠT", 0, 1, { size: h * 0.2, weight: 800, color: GOOD, align: "center" }); }
    ctx.restore();
  }
}

// ---------- 3. a tank for a guest ----------
function diluteScene(ctx, s, g, ui) {
  const P = PLACE.dilute(g), sm = g.small, F = g.floor, p = phase(s), t = ui.clock, T = tankOf(s), cx = P.x + P.w / 2, M = tankMass(s), C = tankStrength(s);
  const level = ease(ui, "tank", (P.h * 0.93 * Math.min(M, 800)) / 800, 12), open = running(ui), top = F - level;
  ground(ctx, cx, F, P.w * 0.55, sm ? 3 : 7);
  const down = pipeTo(ctx, g, P.tap, P.spout);
  if (p === "work" && open > 0.05) flow(ctx, P.spout, down, top, (sm ? 2.5 : 5) + (sm ? 4 : 9) * open, t);
  const fy = Math.min(F - 1, top + sunk2(C) * P.fk) + Math.sin(t * 2.1) * (sm ? 0.5 : 1.4);
  at(ctx, P.x + P.fx, fy, 1, () => shortFloat(ctx, P.fk), Math.sin(t * 1.7) * 0.02);
  // the guest: waiting, being carried, trying the water, or home at last
  const won = p === "won", trying = ui.visit > 0, [hx, hy, hk] = P.home, k = hk * (sm ? 0.95 : 1);
  const tx = won ? cx + Math.sin(t * 0.55) * P.w * 0.18 : trying ? cx + P.w * 0.12 : hx, ty = won ? F - level * 0.44 + Math.sin(t * 1.3) * (sm ? 2 : 5) : trying ? top + (sm ? 4 : 8) : hy;
  const a = glide(ui, "guest", tx, ty, 5), up = held(ui, "guest"), mood = won ? "swim" : trying ? "bad" : "";
  if (!won && !trying) { ground(ctx, hx, F, 74 * hk, sm ? 4 : 9); ctx.fillStyle = "#7cc7c9"; rr(ctx, hx - 74 * hk, F - 8 * hk, 148 * hk, 14 * hk, 7 * hk); ctx.fill(); }
  const guest = () => { ctx.save(); ctx.translate(a.x, a.y); const dir = won ? (Math.cos(t * 0.55) < 0 ? -1 : 1) : s.tank === 1 ? -1 : 1; ctx.scale(k * dir * (up ? 1.08 : 1) * (won ? 0.86 : 1), k * (up ? 1.08 : 1) * (won ? 0.86 : 1)); if (trying) ctx.rotate(Math.sin(t * 16) * 0.08); if (up || lit(ui, "guest")) { ctx.shadowColor = "rgba(255,240,170,.95)"; ctx.shadowBlur = 16; } GUEST[s.tank](ctx, mood, t, true); ctx.restore(); };
  const inTank = a.x > P.x && a.x < P.x + P.w && !up;
  if (inTank) guest();
  glass(ctx, cx, F, P.w, P.h, level, { lip: sm ? 3 : 6, sm });
  if (!inTank) guest();
  if (p !== "won") label(ctx, g, `${T.who} cần ${pct(T.goal)}`, hx, hy - (s.tank === 2 ? 76 : 62) * hk - (sm ? 6 : 8), { bg: "#fff3df", color: DEEP, size: sm ? 9.8 : 16 });
  tap(ctx, ...P.tap, p === "work" ? open : 0, lit(ui, "lever"));
  const [gx, gy, r] = P.gauge; gauge(ctx, gx, gy, r, ease(ui, "gauge", C, 14), sm); label(ctx, g, "vạch phao", gx, gy + r + (sm ? 8 : 14), { size: sm ? 8.8 : 13.5 });
  label(ctx, g, s.extra ? `${M} kg dung dịch` : `${M} kg, ${pct(tankStrength(s, 0))}`, cx + (sm ? 22 : 50), F - (sm ? 9 : 18), { size: sm ? 9 : 14.5, bg: "#dff4fb", color: "#0d5474" });
  if (p === "work" && !s.extra) cue(ctx, g, ui, P.tap[0] + 8 * P.tap[2], P.tap[1] - 16 * P.tap[2], 30 * P.tap[2]);
}
const SHORT = { step: 2.4, gap: 5, bulb: 20, top: 14 };
const sunk2 = c => (SHORT.top - Math.min(SHORT.top, c)) * SHORT.step + SHORT.gap + SHORT.bulb;
function shortFloat(ctx, k) { // the same float with a shorter scale, for shallow water
  const zero = -(SHORT.bulb + SHORT.gap + SHORT.top * SHORT.step), top = zero - 12;
  ctx.save(); ctx.scale(k, k); ctx.fillStyle = "#fff"; rr(ctx, -4, top, 8, -top - SHORT.bulb + 5, 4); ctx.fill(); ctx.strokeStyle = "#5b7c8c"; ctx.lineWidth = 1.2; ctx.stroke();
  for (let c = 0; c <= SHORT.top; c += 2) line(ctx, c % 10 ? "#5b7c8c" : DEEP, 1.2, -3, zero + c * SHORT.step, c % 10 ? 0 : 3, zero + c * SHORT.step);
  ctx.fillStyle = "#ffd76e"; ctx.beginPath(); ctx.ellipse(0, -SHORT.bulb / 2, 10, SHORT.bulb / 2, 0, 0, TAU); ctx.fill(); ctx.stroke(); ctx.fillStyle = CORAL; poly(ctx, 0, top - 13, 15, top - 8, 0, top - 2); line(ctx, "#5b7c8c", 1.4, 0, top + 2, 0, top - 14); ctx.restore();
}

// ---------- 4. the crab under the beam ----------
function pail(ctx, m, k, salty) { // origin: middle of the bottom
  const w = 6 * Math.sqrt(m) * k, h = w * 0.98;
  ctx.fillStyle = grad(ctx, -h, 0, ...(salty ? ["#ffd27a", "#d98a1f"] : ["#dff3f8", "#8ab9cb"])); poly(ctx, -w / 2, -h, w / 2, -h, w * 0.4, 0, -w * 0.4, 0); ctx.strokeStyle = "rgba(15,51,71,.35)"; ctx.lineWidth = 1.4; ctx.stroke();
  ctx.fillStyle = "#d9f3fa"; oval(ctx, 0, -h, w / 2, w * 0.12); ctx.stroke(); line(ctx, "rgba(255,255,255,.8)", 3 * k, -w * 0.33, -h * 0.75, -w * 0.29, -h * 0.25);
  return h;
}
function mixScene(ctx, s, g, ui) {
  const P = PLACE.mix(g), sm = g.small, F = g.floor, k = P.k, p = phase(s), t = ui.clock, { a, b } = bucketsOf(s), won = p === "won", X = c => beamX(P, c);
  // ruler
  const ry = F + (sm ? 1 : 4); ctx.fillStyle = "#fff"; rr(ctx, P.x0 - (sm ? 12 : 24), ry, P.x1 - P.x0 + (sm ? 24 : 48), sm ? 12 : 26, 4); ctx.fill(); ctx.strokeStyle = "rgba(15,51,71,.4)"; ctx.lineWidth = 1; ctx.stroke();
  for (let c = 0; c <= RULER[1]; c++) line(ctx, INK, c % 5 ? 0.8 : sm ? 1.4 : 2.2, X(c), ry, X(c), ry + (c % 5 ? (sm ? 2.5 : 5) : sm ? 4 : 8));
  for (let c = 0; c <= RULER[1]; c += 5) txt(ctx, c === 25 || !sm ? pct(c) : String(c), X(c), ry + (sm ? 8.3 : 17), { size: sm ? 8.4 : 14, weight: 700, align: "center" });
  // angle of the beam: held level by two posts until it is let go
  const px = X(ease(ui, "pivot", s.pivot, 18)), total = a[0] + b[0], lean = s.checked ? clamp((beamNet(s) / total) * 5, -1, 1) : 0;
  const reach = lean > 0 ? P.x1 - px : px - P.x0, max = Math.min(0.2, Math.asin(Math.min(1, (F - P.beam - 10 * k) / Math.max(60, reach)))), goal = lean ? Math.sign(lean) * Math.min(max, 0.05 + Math.abs(lean) * 0.3) : 0;
  ui.tilt = (ui.tilt ?? goal); ui.spin = ui.spin ?? 0; ui.spin += ((goal - ui.tilt) * 60 - ui.spin * 6) * ui.dt; ui.tilt = clamp(ui.tilt + ui.spin * ui.dt, -max, max);
  const by = P.beam, on = (x, dy = 0) => { const d = x - px; return { x: px + d * Math.cos(ui.tilt) - dy * Math.sin(ui.tilt), y: by + d * Math.sin(ui.tilt) + dy * Math.cos(ui.tilt) }; };
  if (!s.checked) for (const x of [P.x0 + 14 * k, P.x1 - 14 * k]) { ctx.fillStyle = "#b9834b"; ctx.fillRect(x - 5 * k, by + 5 * k, 10 * k, F - by - 5 * k); ctx.fillStyle = "#8a5a2c"; rr(ctx, x - 13 * k, F - 7 * k, 26 * k, 8 * k, 3); ctx.fill(); }
  ground(ctx, px, F, 56 * k, 7 * k);
  const hot = held(ui, "crab") || lit(ui, "crab");
  ctx.save(); if (hot) { ctx.shadowColor = "rgba(255,240,170,.95)"; ctx.shadowBlur = 16; } at(ctx, px, F, k * 1.02 * (F - by) / (104 * k), () => crab(ctx, s.checked && !won ? "bad" : "", t)); ctx.restore();
  ctx.fillStyle = "#6b3b1a"; poly(ctx, px, by + 3 * k, px - 7 * k, by + 13 * k, px + 7 * k, by + 13 * k);
  // the beam and what stands on it; after the mixing both buckets have slid together above the support
  ctx.save(); ctx.translate(px, by); ctx.rotate(ui.tilt); ctx.fillStyle = grad(ctx, -4 * k, 7 * k, "#ffe0a6", "#c78a45"); rr(ctx, P.x0 - px - 16 * k, -4 * k, P.x1 - P.x0 + 32 * k, 11 * k, 5 * k); ctx.fill(); ctx.strokeStyle = "rgba(110,65,10,.5)"; ctx.lineWidth = 1.2; ctx.stroke(); ctx.restore();
  const join = ease(ui, "join", won ? 1 : 0, 3.2), c0 = mixed({ a, b });
  if (join < 0.985) for (const [q, salty] of [[a, false], [b, true]]) { const f = on(X(mix(q[1], c0, join)), -4 * k); let h; ctx.save(); ctx.translate(f.x, f.y); ctx.rotate(ui.tilt); h = pail(ctx, q[0], k, salty); ctx.restore(); if (join < 0.3) label(ctx, g, `${q[0]} g, ${pct(q[1])}`, f.x, f.y - h - (sm ? 11 : 20), { bg: salty ? "#ffe3ae" : "#e6f6fa", size: sm ? 10 : 16 }); }
  else { const f = on(X(c0), -4 * k); let h; ctx.save(); ctx.translate(f.x, f.y); h = pail(ctx, total, k, true); ctx.restore(); label(ctx, g, `${total} g, ${pct(c0)}`, f.x, f.y - h - (sm ? 11 : 20), { bg: "#e2f7ec", color: GOOD, size: sm ? 10.5 : 17, edge: GOOD }); }
  label(ctx, g, `${won ? "" : "đoán "}${pct(s.pivot)}`, px, F - (sm ? 5 : 12), { bg: won ? "#e2f7ec" : "#fff", color: won ? GOOD : DEEP, edge: won ? GOOD : CORAL, size: sm ? 10.4 : 17, weight: 800 });
  if (!won && !s.tries && !ui.touched) cue(ctx, g, ui, px, (by + F) / 2 + 6 * k, 52 * k);
}

// ---------- 5. sea water in the sun ----------
function sunScene(ctx, s, g, ui) {
  const P = PLACE.sun(g), sm = g.small, F = g.floor, p = phase(s), t = ui.clock, c = sea(s), [x, y, w, h] = P.sky, shining = ui.drag?.mode === "arc" && ui.drag.moved ? 1 : ui.glow > 0 ? ui.glow : 0;
  ctx.fillStyle = "#a8693a"; rr(ctx, x - 5, y - (sm ? 3 : 8), w + 10, h + (sm ? 6 : 14), sm ? 10 : 20); ctx.fill();
  ctx.save(); rr(ctx, x, y, w, h, sm ? 8 : 15); ctx.clip();
  ctx.fillStyle = grad(ctx, y, y + h, "#53b7ea", "#c9ecf8", "#ffe9bf"); ctx.fillRect(x, y, w, h);
  ctx.fillStyle = "rgba(255,255,255,.85)"; for (const [f, v, q] of [[0.2, 0.3, 1], [0.58, 0.68, 1.2], [0.9, 0.26, 0.8]]) for (const [dx, r] of [[-20, 9], [-6, 14], [10, 11], [22, 7]]) oval(ctx, x + w * f + dx * q * (sm ? 0.5 : 1), y + h * v, r * q * (sm ? 0.6 : 1.2), r * q * (sm ? 0.36 : 0.7));
  ctx.setLineDash(sm ? [3, 4] : [6, 8]); ctx.strokeStyle = "rgba(190,110,20,.6)"; ctx.lineWidth = sm ? 1.2 : 2.4; ctx.beginPath(); for (let i = 0; i <= 24; i++) { const q = sunAt(P, i / 24); ctx.lineTo(q.x, q.y); } ctx.stroke(); ctx.setLineDash([]);
  const q = sunAt(P, ui.day), r = P.r, hot = held(ui, "sun") || lit(ui, "sun");
  ctx.save(); ctx.translate(q.x, q.y); ctx.rotate(t * 0.4); ctx.fillStyle = hot ? "#ffdf6b" : "#ffce45"; for (let i = 0; i < 12; i++) { ctx.rotate(TAU / 12); poly(ctx, r * 1.05, -r * 0.2, r * 1.5, 0, r * 1.05, r * 0.2); } ctx.restore();
  ctx.fillStyle = "#ffb51f"; oval(ctx, q.x, q.y, r); ctx.fillStyle = "#ffd65c"; oval(ctx, q.x, q.y, r * 0.84);
  for (const d of [-1, 1]) { ctx.fillStyle = "#5a3a08"; oval(ctx, q.x + d * r * 0.3, q.y - r * 0.12, r * 0.09, r * 0.13); } line(ctx, "#5a3a08", r * 0.08, q.x - r * 0.24, q.y + r * 0.22, q.x, q.y + r * 0.44, q.x + r * 0.24, q.y + r * 0.22);
  ctx.restore();
  const cx = P.x + P.w / 2, level = ease(ui, "sea", (c.mass + c.solid * 0.45) * P.per, 12), top = F - level;
  if (shining) { ctx.save(); ctx.globalAlpha = 0.3 * shining; ctx.fillStyle = grad(ctx, h, F, "#fff3b0", "rgba(255,243,176,0)"); poly(ctx, q.x - r, h + 6, q.x + r, h + 6, P.x + P.w, F, P.x, F); ctx.restore(); ctx.strokeStyle = `rgba(255,255,255,${0.85 * shining})`; ctx.lineWidth = sm ? 1.4 : 2.6; for (let i = 0; i < 7; i++) { const v = (t * 0.6 + i / 7) % 1, vx = P.x + P.w * (0.1 + 0.13 * i), vy = top - 6 - v * (sm ? 24 : 52); ctx.globalAlpha = 1 - v; ctx.beginPath(); ctx.moveTo(vx, vy); ctx.quadraticCurveTo(vx + (sm ? 4 : 8), vy - (sm ? 5 : 10), vx, vy - (sm ? 9 : 18)); ctx.stroke(); } ctx.globalAlpha = 1; }
  ground(ctx, cx, F, P.w * 0.55, sm ? 3 : 7);
  // egg: 30 tall, heavier than sea water, lighter than strong brine
  const ek = P.ek * 1.15, rise = ease(ui, "egg", clamp((c.cPercent - EGG + 1) / 2, 0, 1), 3), ey = mix(F - 17 * ek, Math.min(F - 17 * ek, top + 9 * ek), rise) + (rise > 0.5 ? Math.sin(t * 2) * ek : 0);
  // crystals
  if (c.solid > 0) { const n = Math.min(90, Math.ceil(c.solid * 1.6)); for (let i = 0; i < n; i++) { const e = (sm ? 3.2 : 7) * (0.75 + 0.5 * rnd(i, 2)), row = Math.floor(i / 30); at(ctx, P.x + 8 * ek + (P.w - 18 * ek) * ((i % 30 + 0.5 * rnd(i, 1)) / 30), F - e * 0.6 - row * (sm ? 3 : 6.5) - 1, 1, () => { ctx.fillStyle = "#fff"; ctx.fillRect(-e / 2, -e / 2, e, e); ctx.strokeStyle = "#7fa9bb"; ctx.lineWidth = sm ? 0.6 : 1; ctx.strokeRect(-e / 2, -e / 2, e, e); }, rnd(i, 4) * 0.9); } }
  ctx.save(); ctx.translate(cx + P.w * 0.2, ey); ctx.rotate(0.25 + (1 - rise) * 1.1); ctx.fillStyle = grad(ctx, -18 * ek, 18 * ek, "#fff3e2", "#e8bd94"); ctx.beginPath(); ctx.ellipse(0, 0, 13 * ek, 17 * ek, 0, 0, TAU); ctx.fill(); ctx.strokeStyle = "rgba(140,85,40,.5)"; ctx.lineWidth = 1; ctx.stroke(); ctx.restore();
  // the meter: a probe in the water
  const [mx, my, mk] = P.probe; line(ctx, "#24475a", 3 * mk, mx - 14 * mk, my - 40 * mk, mix(mx, P.x + P.w, 0.4), my - 100 * mk, P.x + P.w - 26 * mk, F - 30 * mk); ctx.fillStyle = "#24475a"; rr(ctx, P.x + P.w - 31 * mk, F - 34 * mk, 9 * mk, 28 * mk, 4 * mk); ctx.fill();
  glass(ctx, cx, F, P.w, P.h, level, { lip: sm ? 3 : 6, sm });
  shadow(ctx, 6, 3, () => { ctx.fillStyle = grad(ctx, my - 46 * mk, my + 60 * mk, "#ffd368", "#e59a22"); rr(ctx, mx - 34 * mk, my - 44 * mk, 68 * mk, (F - my) + 44 * mk, 9 * mk); ctx.fill(); }); ctx.fillStyle = "#0b2c3d"; rr(ctx, mx - 28 * mk, my - 36 * mk, 56 * mk, 32 * mk, 4 * mk); ctx.fill(); txt(ctx, pct(c.cPercent), mx, my - 19 * mk, { size: 18 * mk, weight: 800, color: "#8effd2", align: "center", maxW: 52 * mk }); txt(ctx, "máy đo", mx, my + 12 * mk, { size: 12.5 * mk, weight: 700, color: "#5a3a08", align: "center" });
  label(ctx, g, `còn ${num(s.sea)} g nước`, P.x + P.w * 0.36, Math.min(F - (sm ? 9 : 16), F - level * 0.45), { size: sm ? 9 : 14.5, bg: "#dff4fb", color: "#0d5474" });
  if (c.solid > 0) label(ctx, g, `${num(c.solid, 1)} g hạt muối ở đáy`, P.x + P.w * 0.36, Math.min(F - (sm ? 9 : 16), F - level * 0.45) - (sm ? 16 : 26), { size: sm ? 9 : 14.5, bg: "#fff4dd", color: DEEP });
  seaChart(ctx, s, g, P.chart, sm);
  if (p === "sun" || p === "dry") cue(ctx, g, ui, q.x, q.y, r * 1.9);
}
function seaChart(ctx, s, g, [x, y, w, h], sm) {
  shadow(ctx, 6, 3, () => { ctx.fillStyle = PAPER; rr(ctx, x, y, w, h, sm ? 6 : 12); ctx.fill(); });
  const L = x + (sm ? 20 : 40), R = x + w - (sm ? 7 : 16), T = y + (sm ? 18 : 34), B = y + h - (sm ? 21 : 40), X = m => mix(L, R, 1 - m / 1000), Y = c => mix(B, T, c / 30), f = sm ? 7.8 : 12.5;
  txt(ctx, "Nồng độ (%)", x + (sm ? 6 : 12), y + (sm ? 8.5 : 16), { size: f + (sm ? 0.6 : 1), weight: 800 });
  for (const c of [0, 10, 20, 30]) { line(ctx, "#d7e4e8", 1, L, Y(c), R, Y(c)); txt(ctx, String(c), L - (sm ? 3 : 6), Y(c), { size: f, align: "right", color: SOFT }); }
  for (const m of [1000, 500, 0]) txt(ctx, String(m), X(m), B + (sm ? 5.5 : 11), { size: f, align: m ? (m === 1000 ? "left" : "center") : "right", color: SOFT });
  txt(ctx, "Nước còn lại (g) →", (L + R) / 2, B + (sm ? 14 : 27), { size: f, align: "center", color: SOFT, maxW: w - 8 });
  ctx.strokeStyle = CORAL; ctx.lineWidth = sm ? 2 : 3.6; ctx.lineJoin = "round"; ctx.beginPath(); let c = 0;
  for (let m = SEA.water; m >= s.sea; m -= 5) { c = sea({ crumbs: 0, sea: m }).cPercent; ctx.lineTo(X(m), Y(c)); } ctx.stroke();
  ctx.fillStyle = DEEP; oval(ctx, X(s.sea), Y(c), sm ? 3 : 6); label(ctx, g, pct(c), X(s.sea) + (s.sea > 500 ? 1 : -1) * (sm ? 15 : 30), Y(c) - (sm ? 9 : 17), { size: sm ? 9 : 14, color: DEEP, edge: CORAL });
}

// ---------- 6. up to the mark ----------
function sack(ctx, text, sub) { // origin: middle of the bottom, 70 × 84
  ctx.fillStyle = grad(ctx, -84, 0, "#fff", "#e8d9b8"); ctx.beginPath(); ctx.moveTo(-31, 0); ctx.quadraticCurveTo(-39, -40, -24, -66); ctx.lineTo(24, -66); ctx.quadraticCurveTo(39, -40, 31, 0); ctx.closePath(); ctx.fill(); ctx.strokeStyle = "rgba(120,85,40,.55)"; ctx.lineWidth = 1.6; ctx.stroke();
  ctx.fillStyle = "#f3e4c4"; poly(ctx, -22, -66, -29, -84, 29, -84, 22, -66); line(ctx, CORAL, 5, -23, -66, 23, -66); txt(ctx, "ĐƯỜNG", 0, -47, { size: 13, weight: 800, color: "#7a5320", align: "center" }); txt(ctx, text, 0, -28, { size: 19, weight: 800, color: DEEP, align: "center", maxW: 60 }); txt(ctx, sub, 0, -11, { size: 13, weight: 700, color: SOFT, align: "center" });
}
function packet(ctx) { // origin: middle of the bottom, 46 × 44
  ctx.fillStyle = grad(ctx, -44, 0, "#fff", "#ecdcb8"); rr(ctx, -22, -42, 44, 42, 5); ctx.fill(); ctx.strokeStyle = "rgba(120,85,40,.55)"; ctx.lineWidth = 1.4; ctx.stroke(); ctx.fillStyle = CORAL; rr(ctx, -22, -42, 44, 10, [5, 5, 0, 0]); ctx.fill(); txt(ctx, "0,25", 0, -21, { size: 15, weight: 800, color: DEEP, align: "center" }); txt(ctx, "mol", 0, -8, { size: 11, weight: 700, color: SOFT, align: "center" });
}
const segment = q => (Math.acos(1 - 2 * q) - (1 - 2 * q) * Math.sqrt(Math.max(0, 1 - (1 - 2 * q) ** 2))) / Math.PI; // part of a disc below height q
const heights = Array.from({ length: 101 }, (_, i) => { let lo = 0, hi = 1; for (let n = 0; n < 24; n++) { const m = (lo + hi) / 2; if (segment(m) < i / 100) lo = m; else hi = m; } return lo; });
/** Height of the liquid in the flask: a disc up to 20 mL below the mark, then the straight neck, drawn larger than life. */
function flaskHeight(P, f, v) {
  const joint = P.R * 1.9, low = f.volume - NECK;
  if (v >= low) return joint + ((v - low) / (2 * NECK)) * P.neck;
  const q = (v / low) * 100, i = Math.min(99, Math.max(0, Math.floor(q)));
  return mix(heights[i], heights[i + 1], q - i) * joint;
}
function flaskPath(ctx, P, x, F) {
  const { R, nw, neck } = P, joint = R * 1.9, a = Math.asin(nw / R);
  ctx.beginPath(); ctx.moveTo(x - nw - R * 0.06, F - joint - neck - R * 0.12); ctx.lineTo(x - nw, F - joint - neck); ctx.lineTo(x - nw, F - R - Math.cos(a) * R); ctx.arc(x, F - R, R, -Math.PI / 2 - a, Math.PI / 2 + 0.55, true); ctx.lineTo(x + Math.sin(0.55) * R, F - R + Math.cos(0.55) * R); ctx.arc(x, F - R, R, Math.PI / 2 - 0.55, -Math.PI / 2 + a, true); ctx.lineTo(x + nw, F - joint - neck); ctx.lineTo(x + nw + R * 0.06, F - joint - neck - R * 0.12);
}
function flaskScene(ctx, s, g, ui) {
  const P = PLACE.flask(g), sm = g.small, p = phase(s), t = ui.clock, f = flaskOf(s), open = running(ui), F = g.floor, V = flaskVolume(s), [bx, by, bk] = P.bird;
  const perch = happy => { ground(ctx, bx, F, 40 * bk, 6 * bk); line(ctx, "#9a6a3c", 7 * bk, bx + 24 * bk, F, bx + 24 * bk, F - 66 * bk); line(ctx, "#9a6a3c", 7 * bk, bx - 20 * bk, F - 66 * bk, bx + 48 * bk, F - 66 * bk); at(ctx, bx + 16 * bk, F - 70 * bk, bk, () => sunbird(ctx, t, happy)); };
  if (!f) {
    const [jx, jw, jh] = P.jug, level = ease(ui, "ca", V * P.per, 4);
    perch(false); label(ctx, g, sm ? "cần 1 M" : "cần nước đường 1 M", bx - (sm ? 6 : 20), F - 132 * bk - (sm ? 8 : 6), { bg: "#fff3df", color: DEEP });
    ground(ctx, jx, F, jw * 0.6, sm ? 3 : 7); glass(ctx, jx, F, jw, jh, level, { lip: sm ? 3 : 7, sm });
    ctx.strokeStyle = GLASS; ctx.lineWidth = sm ? 3 : 7; ctx.beginPath(); ctx.moveTo(jx - jw / 2, F - jh * 0.78); ctx.bezierCurveTo(jx - jw * 0.92, F - jh * 0.8, jx - jw * 0.92, F - jh * 0.2, jx - jw / 2, F - jh * 0.24); ctx.stroke();
    for (let m = 200; m <= 1400; m += 200) { const y = F - m * P.per; line(ctx, INK, sm ? 1 : 1.8, jx + jw / 2 - (sm ? 9 : 20), y, jx + jw / 2 - 2, y); txt(ctx, num(m / 1000), jx + jw / 2 - (sm ? 12 : 26), y, { size: sm ? 8.6 : 14, weight: 700, align: "right", halo: "rgba(255,255,255,.75)" }); }
    txt(ctx, "L", jx + jw / 2 - (sm ? 14 : 30), F - 1400 * P.per - (sm ? 9 : 17), { size: sm ? 8.6 : 14, weight: 800, align: "right", halo: "rgba(255,255,255,.75)" });
    if (p === "told") { const y = F - level; line(ctx, CORAL, sm ? 1.6 : 3, jx + jw / 2 + 2, y, jx + jw / 2 + (sm ? 14 : 34), y); label(ctx, g, "1,21 L", jx + jw / 2 + (sm ? 32 : 72), y, { edge: CORAL, color: DEEP, size: sm ? 11 : 19, weight: 800 }); const y1 = F - 1000 * P.per; ctx.setLineDash([4, 4]); line(ctx, SEA_BLUE, sm ? 1.2 : 2, jx - jw / 2 + 2, y1, jx + jw / 2 + (sm ? 14 : 34), y1); ctx.setLineDash([]); label(ctx, g, "lúc đầu 1 L", jx + jw / 2 + (sm ? 42 : 90), y1 + (sm ? 3 : 6), { size: sm ? 9 : 14.5, bg: "#dff4fb", color: "#0d5474" }); } else label(ctx, g, "1 L nước", jx - jw * 0.1, F - level * 0.4, { size: sm ? 9.4 : 15, bg: "#dff4fb", color: "#0d5474" });
    pinch(ctx, ui, jx, F - jh - 20 * bk, F - level, bk);
    if (!s.packs) { const a = glide(ui, "bag", P.bag[0], P.bag[1]), up = held(ui, "bag"); ground(ctx, P.bag[0], F, 34 * P.bag[2], 5 * P.bag[2]); ctx.save(); if (up || lit(ui, "bag")) { ctx.shadowColor = "rgba(255,240,170,.95)"; ctx.shadowBlur = 16; } at(ctx, a.x, a.y, P.bag[2] * (up ? 1.06 : 1), () => sack(ctx, "1 mol", "342 g"), up ? 0.12 : 0); ctx.restore(); if (p === "add") cue(ctx, g, ui, P.bag[0], P.bag[1] - 42 * P.bag[2], 56 * P.bag[2]); }
    return;
  }
  const x = P.x + (ui.shake > 0 ? Math.sin(ui.shake * 40) * 5 * ui.shake : 0), joint = P.R * 1.9, vol = ease(ui, "vol", V, 12), left = sugarLeft(s), hgt = flaskHeight(P, f, vol), markY = F - joint - P.neck / 2, mouthY = F - joint - P.neck - P.R * 0.12;
  const down = pipeTo(ctx, g, P.tap, P.spout), corked = s.checked;
  ground(ctx, x, F, P.R * 0.95, sm ? 3 : 8);
  if (!corked && open > 0.05) flow(ctx, P.spout, down, F - hgt, P.nw * (0.25 + 0.6 * open), t);
  ctx.save(); flaskPath(ctx, P, x, F); ctx.clip(); ctx.fillStyle = grad(ctx, F - joint - P.neck, F, "rgba(238,250,253,.72)", "rgba(170,222,238,.72)"); if (s.fill) ctx.fillRect(x - P.R, F - hgt, P.R * 2, hgt);
  const dots = Math.round(s.packs * 14), low = Math.min(hgt, joint); if (vol > 30 && !left) { ctx.fillStyle = "#fff"; ctx.strokeStyle = "rgba(168,50,31,.7)"; ctx.lineWidth = sm ? 0.6 : 1.1; for (let i = 0; i < dots; i++) { ctx.beginPath(); ctx.arc(x + (rnd(i, 21) - 0.5) * P.R * 1.7, F - low * (0.05 + 0.88 * rnd(i, 22)), sm ? 1.4 : 3, 0, TAU); ctx.fill(); ctx.stroke(); } }
  if (left) { // a heap of sugar
    const top = F - flaskHeight(P, f, sugarMol(s) * SUGAR.room * left); ctx.fillStyle = "#fffaf0"; ctx.beginPath(); ctx.moveTo(x - P.R, F + 2); ctx.lineTo(x - P.R, top + P.R * 0.12); ctx.quadraticCurveTo(x, top - P.R * 0.16, x + P.R, top + P.R * 0.12); ctx.lineTo(x + P.R, F + 2); ctx.fill();
    ctx.fillStyle = "rgba(190,150,90,.55)"; for (let i = 0; i < 70; i++) ctx.fillRect(x + (rnd(i, 31) - 0.5) * P.R * 1.8, F - (F - top) * rnd(i, 32) * 0.95, sm ? 1 : 2.4, sm ? 1 : 2.4);
  }
  if (s.fill) { ctx.fillStyle = "rgba(255,255,255,.85)"; ctx.fillRect(x - P.R, F - hgt, P.R * 2, sm ? 1 : 2); } ctx.restore();
  flaskPath(ctx, P, x, F); ctx.strokeStyle = GLASS; ctx.lineWidth = sm ? 2 : 3.8; ctx.stroke(); ctx.fillStyle = "rgba(255,255,255,.3)"; oval(ctx, x - P.R * 0.62, F - P.R * 1.25, P.R * 0.09, P.R * 0.32, 0.5);
  line(ctx, CORAL, sm ? 1.8 : 3.4, x - P.nw - (sm ? 2 : 4), markY, x + P.nw + (sm ? 2 : 4), markY); label(ctx, g, `vạch ${num(f.volume / 1000)} L`, x + P.nw + (sm ? 24 : 50), markY, { size: sm ? 9.4 : 15, color: DEEP, edge: CORAL });
  if (corked) { ctx.fillStyle = "#c98f55"; rr(ctx, x - P.nw * 0.92, mouthY - P.nw * 0.35, P.nw * 1.84, P.nw * 1.2, 3); ctx.fill(); }
  label(ctx, g, s.packs ? (left && s.fill ? "đường chưa tan hết" : `${num(sugarMol(s), 2)} mol đường`) : "chưa có đường", x, F - P.R * (left ? 0.95 : 0.55), { size: sm ? 9.4 : 15, bg: "#fff4dd", color: DEEP });
  // the loupe on the neck: one step is 1 mL
  const [lx, ly, lr] = P.loupe, near = Math.abs(vol - f.volume) <= NECK && vol > 0; line(ctx, "#d59b35", sm ? 1.4 : 3, lx + lr * 0.9, ly + lr * 0.35, x - P.nw, markY); shadow(ctx, 6, 2, () => { ctx.fillStyle = "#d6f1f7"; oval(ctx, lx, ly, lr); }); ctx.save(); ctx.beginPath(); ctx.arc(lx, ly, lr, 0, TAU); ctx.clip();
  const my = near ? ly - (vol - f.volume) * lr * 0.17 : vol > f.volume ? ly - lr * 2 : ly + lr * 2; ctx.fillStyle = "#7fc8e0"; ctx.beginPath(); ctx.moveTo(lx - lr, my - lr * 0.2); ctx.quadraticCurveTo(lx, my + lr * 0.2, lx + lr, my - lr * 0.2); ctx.lineTo(lx + lr, ly + lr * 2.2); ctx.lineTo(lx - lr, ly + lr * 2.2); ctx.fill(); line(ctx, SEA_BLUE, sm ? 1.4 : 2.4, lx - lr, my - lr * 0.2, lx, my + lr * 0.2, lx + lr, my - lr * 0.2); line(ctx, CORAL, sm ? 1.6 : 3, lx - lr, ly, lx + lr, ly); ctx.restore(); ctx.strokeStyle = "#d59b35"; ctx.lineWidth = sm ? 2 : 4; ctx.beginPath(); ctx.arc(lx, ly, lr, 0, TAU); ctx.stroke();
  pinch(ctx, ui, x, mouthY - 20 * bk, F - hgt, bk);
  tap(ctx, ...P.tap, corked ? 0 : open, lit(ui, "lever"));
  P.packs.forEach(([qx, qy], i) => { if (i < s.packs) return; const id = `pack-${i}`, a = glide(ui, id, qx, qy), up = held(ui, id); ctx.save(); if (p !== "work") ctx.globalAlpha = 0.6; if (up || lit(ui, id)) { ctx.shadowColor = "rgba(255,240,170,.95)"; ctx.shadowBlur = 14; } at(ctx, a.x, a.y, P.pk * (up ? 1.08 : 1), () => packet(ctx), up ? 0.12 : 0); ctx.restore(); });
  const [dx, dy, dk] = P.drop, a = glide(ui, "dropper", dx, dy), up = held(ui, "dropper"); ctx.save(); if (p !== "work") ctx.globalAlpha = 0.5; if (up || lit(ui, "dropper")) { ctx.shadowColor = "rgba(255,240,170,.95)"; ctx.shadowBlur = 14; } at(ctx, a.x, a.y, dk, () => { ctx.fillStyle = CORAL; rr(ctx, -9, -50, 18, 28, 9); ctx.fill(); ctx.fillStyle = "rgba(230,248,252,.95)"; ctx.beginPath(); ctx.moveTo(-6, -22); ctx.lineTo(6, -22); ctx.lineTo(6, 14); ctx.lineTo(2, 34); ctx.lineTo(-2, 34); ctx.lineTo(-6, 14); ctx.fill(); ctx.strokeStyle = "#5b7c8c"; ctx.lineWidth = 1.5; ctx.stroke(); ctx.fillStyle = "#8fd3ea"; ctx.fillRect(-4.5, -4, 9, 18); }); ctx.restore(); if (!up) label(ctx, g, `nhỏ ${DRIP} mL`, dx, dy + 46 * dk, { size: sm ? 9 : 14 });
  // the bird and its small cup
  const served = s.flask === 1 && p === "won"; perch(served); const small = bk * 1.05; at(ctx, bx - 26 * bk, F, 1, () => glass(ctx, 0, 0, 34 * small, 40 * small, ease(ui, "sip", served ? 26 * small : 0, 4), { lip: 2 * bk, sm })); if (p === "ask2" || served) label(ctx, g, "cốc 100 mL", bx - 26 * bk, F + (sm ? 7 : 12), { size: sm ? 8.8 : 13.5 });
  if (p === "work" && !s.packs) cue(ctx, g, ui, P.packs[4][0], P.packs[4][1] - 20 * P.pk, 34 * P.pk);
}

// ---------- 7. the free bench ----------
const rgba = (c, a) => `rgba(${c.join(",")},${a.toFixed(3)})`;
function jar(ctx, o, w, h, on, hot) { // origin top left
  shadow(ctx, on || hot ? 7 : 3, 2, () => { ctx.fillStyle = on ? "#fff" : "rgba(255,255,255,.82)"; rr(ctx, w * 0.07, h * 0.12, w * 0.86, h * 0.86, w * 0.12); ctx.fill(); });
  ctx.fillStyle = o.solid; rr(ctx, w * 0.14, h * 0.22, w * 0.72, h * 0.28, w * 0.06); ctx.fill(); ctx.strokeStyle = "#8fa9b5"; ctx.lineWidth = 0.8; ctx.stroke(); ctx.fillStyle = on ? CORAL : "#7fa6b8"; rr(ctx, w * 0.12, 0, w * 0.76, h * 0.17, w * 0.06); ctx.fill();
  if (on) { ctx.strokeStyle = CORAL; ctx.lineWidth = w > 40 ? 3 : 1.8; rr(ctx, w * 0.07, h * 0.12, w * 0.86, h * 0.86, w * 0.12); ctx.stroke(); }
  txt(ctx, o.tint || o.solubility !== 207 ? o.formula : "đường", w / 2, h * 0.74, { size: h * 0.23, weight: 800, align: "center", maxW: w * 0.78 });
}
function freeScene(ctx, s, g, ui) {
  const P = PLACE.free(g), sm = g.small, F = g.floor, t = ui.clock, c = solution(s), o = c.solute, d = colorDepth(s), open = running(ui), lever = ui.drag?.id === "drain" || (ui.dose > 0 && ui.half);
  Object.keys(SOLUTES).forEach((id, i) => at(ctx, P.jars[0] + i * P.jars[2], P.jars[1], 1, () => jar(ctx, SOLUTES[id], P.jars[2], P.jars[3], s.solute === id, lit(ui, `jar-${id}`))));
  // a white screen behind the beaker, to judge the colour
  shadow(ctx, 8, 3, () => { ctx.fillStyle = "#fdfdfb"; rr(ctx, P.x - P.w * 0.62, F - P.h - (sm ? 6 : 12), P.w * 1.24, P.h + (sm ? 6 : 12), sm ? 5 : 10); ctx.fill(); });
  const level = ease(ui, "beaker", s.water * P.per, 11), depth = ease(ui, "depth", d, 7), top = F - level, down = pipeTo(ctx, g, P.tap, P.spout);
  if (open > 0.05 && !lever) flow(ctx, P.spout, down, top, sm ? 5 : 11, t, "rgba(170,220,240,.95)");
  const tint = o.tint ? [rgba(o.rgb, 0.08 + 0.88 * depth), rgba(o.rgb, 0.12 + 0.88 * depth)] : ["rgba(196,232,243,.75)", "rgba(168,215,232,.75)"];
  glass(ctx, P.x, F, P.w, P.h, level, { tint: s.added ? tint : ["rgba(196,232,243,.75)", "rgba(168,215,232,.75)"], lip: sm ? 3 : 7, sm }); ctx.strokeStyle = "#7f9dab"; ctx.lineWidth = sm ? 1.2 : 2; rr(ctx, P.x - P.w / 2, F - P.h, P.w, P.h, [0, 0, P.w * 0.09, P.w * 0.09]); ctx.stroke();
  const solid = ease(ui, "solid", c.solid, 8); if (solid > 0.05) { const n = Math.min(70, 4 + Math.round(solid * 0.8)); for (let i = 0; i < n; i++) { const e = (sm ? 3 : 7) * (0.7 + 0.6 * rnd(i, 3)), row = Math.floor(i / 14); at(ctx, P.x - P.w * 0.42 + P.w * 0.84 * (((i % 14) + 0.6 * rnd(i, 5)) / 14), F - 2 - e / 2 - row * (sm ? 2.6 : 6), 1, () => { ctx.fillStyle = o.solid; ctx.strokeStyle = o.tint ? "rgba(0,0,0,.45)" : "#7fa0b0"; ctx.lineWidth = 0.8; ctx.fillRect(-e / 2, -e / 2, e, e); ctx.strokeRect(-e / 2, -e / 2, e, e); }, rnd(i, 7) * 1.4); } }
  for (let m = 100; m <= 500; m += 100) { const y = F - m * P.per; line(ctx, INK, sm ? 1 : 1.8, P.x + P.w / 2 - (sm ? 7 : 16), y, P.x + P.w / 2 - 1, y); txt(ctx, `${m}`, P.x + P.w / 2 - (sm ? 9 : 20), y, { size: sm ? 8 : 13, weight: 700, align: "right", halo: "rgba(255,255,255,.8)" }); } txt(ctx, "mL", P.x + P.w / 2 - (sm ? 9 : 20), F - 500 * P.per - (sm ? 8 : 15), { size: sm ? 8 : 13, weight: 700, align: "right", halo: "rgba(255,255,255,.8)" });
  if (c.solid > 1e-9) label(ctx, g, `${num(c.solid, c.solid < 0.1 ? 3 : 1)} g chưa tan: bão hòa`, P.x, F + (sm ? 6 : 12), { size: sm ? 8.8 : 14, bg: "#fff4dd", color: DEEP }); else if (c.saturated) label(ctx, g, "vừa đủ bão hòa", P.x, F + (sm ? 6 : 12), { size: sm ? 8.8 : 14, bg: "#fff4dd", color: DEEP });
  pinch(ctx, ui, P.x, F - P.h - 10, top, P.scoop[2]);
  if (ui.glow > 0) { ctx.strokeStyle = `rgba(90,150,175,${ui.glow})`; ctx.lineWidth = sm ? 1.4 : 2.6; for (let i = 0; i < 4; i++) { const vx = P.x + P.w * (0.2 * i - 0.3), vy = top - 8 - (1 - ui.glow) * (sm ? 24 : 50); ctx.beginPath(); ctx.moveTo(vx, vy); ctx.quadraticCurveTo(vx + 6, vy - 8, vx, vy - 15); ctx.stroke(); } }
  tap(ctx, ...P.tap, lever ? 0 : open, lit(ui, "lever")); label(ctx, g, `+${WATER_STEP} mL nước`, P.tap[0] + (sm ? 28 : 74), P.tap[1] + (sm ? 24 : 44), { size: sm ? 8.8 : 14 });
  if (canHalve(s)) { tap(ctx, ...P.drain, lever ? open : 0, lit(ui, "drain"), () => { ctx.fillStyle = "#e0a63c"; ctx.fillRect(P.x + P.w / 2, P.drain[1] - (sm ? 3 : 6), P.drain[0] - P.x - P.w / 2, sm ? 6 : 12); }); label(ctx, g, sm ? "bỏ 1/2" : "rót bỏ 1/2", P.drain[0] + (sm ? 38 : 70), P.drain[1] + (sm ? -2 : 4), { size: sm ? 8.8 : 14 }); }
  // scoop and lamp
  const [sx, sy, sk] = P.scoop, a = glide(ui, "scoop", sx, sy), up = held(ui, "scoop"); ctx.save(); if (up || lit(ui, "scoop")) { ctx.shadowColor = "rgba(255,240,170,.95)"; ctx.shadowBlur = 16; } at(ctx, a.x, a.y, sk * (up ? 1.08 : 1), () => { ctx.fillStyle = o.solid; ctx.beginPath(); ctx.ellipse(18, 2, 30, 24, 0, Math.PI, TAU); ctx.fill(); ctx.strokeStyle = "rgba(90,120,135,.7)"; ctx.lineWidth = 1.2; ctx.stroke(); ctx.fillStyle = grad(ctx, 0, 26, "#f4f8fa", "#9cb3be"); ctx.beginPath(); ctx.moveTo(-14, 0); ctx.lineTo(50, 0); ctx.quadraticCurveTo(46, 26, 18, 26); ctx.quadraticCurveTo(-8, 26, -14, 0); ctx.fill(); line(ctx, "#c0793a", 10, -16, 5, -46, -8); }, up ? 0.35 : 0); ctx.restore(); if (!up) label(ctx, g, `+${SCOOP} g ${s.solute === "saccharose" ? "đường" : o.formula}`, sx + 4 * sk, sy + 44 * sk, { size: sm ? 9 : 15, bg: "#fff3df" });
  const [mx, my, mk] = P.lamp, b = glide(ui, "lamp", mx, my), on = held(ui, "lamp") || ui.glow > 0; ctx.save(); if (held(ui, "lamp") || lit(ui, "lamp")) { ctx.shadowColor = "rgba(255,240,170,.95)"; ctx.shadowBlur = 16; } at(ctx, b.x, b.y, mk, () => { ctx.fillStyle = on ? "#ffdf6b" : "#ffce45"; for (let i = 0; i < 10; i++) { ctx.rotate(TAU / 10); poly(ctx, 24, -5, 35, 0, 24, 5); } oval(ctx, 0, 0, 23); ctx.fillStyle = "#ffb51f"; oval(ctx, 0, 0, 17); }); ctx.restore(); if (!held(ui, "lamp")) label(ctx, g, sm ? "bay hơi" : `bay hơi ${WATER_STEP} mL`, mx, my + 47 * mk, { size: sm ? 8.8 : 14 });
  // notebook
  const [nx, ny, nw, nh] = P.book; shadow(ctx, 6, 3, () => { ctx.fillStyle = "#fffdf4"; rr(ctx, nx, ny, nw, nh, sm ? 5 : 10); ctx.fill(); }); ctx.fillStyle = "#7ec6d8"; rr(ctx, nx, ny, nw, nh * 0.2, [sm ? 5 : 10, sm ? 5 : 10, 0, 0]); ctx.fill(); txt(ctx, "Sổ tay", nx + nw / 2, ny + nh * 0.105, { size: sm ? 11 : 19, weight: 800, align: "center" });
  Object.entries(FINDS).forEach(([id, text], i) => { const y = ny + nh * (0.34 + 0.24 * i), got = s.found.includes(id), r = sm ? 8.5 : 18; ctx.fillStyle = got ? GOOD : "#e3e9e6"; oval(ctx, nx + r * 1.4, y, r); txt(ctx, { d: "↑", l: "↓", k: "=" }[id], nx + r * 1.4, y + 0.5, { size: r * 1.35, weight: 800, align: "center", color: got ? "#fff" : "#7d8f92" }); txt(ctx, text, nx + r * 2.8, y - (sm ? 0 : 7), { size: sm ? 9.6 : 16, weight: 700, color: got ? INK : "#7d8f92", maxW: nw - r * 3 }); if (!sm) txt(ctx, got ? "đã tìm ra" : "chưa có cách", nx + r * 2.8, y + 11, { size: 12.5, weight: 600, color: got ? GOOD : "#7d8f92" }); });
}

const SCENE = { same: sameScene, ten: tenScene, dilute: diluteScene, mix: mixScene, sun: sunScene, flask: flaskScene, free: freeScene };

function draw(ctx, s, view) {
  const ui = wake(s), g = geo(view), size = `${g.small}|${view.w}x${view.h}`;
  if (ui.size !== size) { ui.size = size; ui.at = {}; ui.pose = {}; }
  ui.dt = clamp(ui.clock - (ui.drawn ?? ui.clock), 0, 0.1); ui.drawn = ui.clock;
  ctx.save(); ctx.scale(g.k, g.k);
  drawRoom(ctx, s, g);
  ctx.save(); ctx.translate(g.ox, g.oy); SCENE[s.job](ctx, s, g, ui); ctx.restore();
  if (ui.full > 0) label(ctx, { ...g, ox: 0, sw: g.w }, "Thêm đường nữa là nước tràn quá vạch!", g.w / 2, g.top + (g.small ? 12 : 26), { bg: "#ffe9b8", edge: SUN, color: DEEP });
  drawBars(ctx, s, g);
  ctx.fillStyle = "rgba(8,45,64,.92)"; ctx.fillRect(0, g.h - g.foot, g.w, g.foot);
  txt(ctx, footnote(s), g.w / 2, g.h - g.foot / 2 + 0.5, { size: g.small ? 8.4 : 13, weight: 500, color: "#d9f1f7", align: "center", maxW: g.w - 8 });
  if (ui.party > 0) confetti(ctx, g, ui.party);
  drawFlags(ctx, s, g); drawBubble(ctx, s, g);
  ctx.restore();
}

// ---------- pointer ----------
function under(s, g, p) {
  const q = stagePoint(g, p), c = scenePoint(g, p);
  const flag = flagsOf(g).find(b => inside(q, b)); if (flag) return { id: `job-${flag.id}`, press: true };
  const button = buttonsOf(stage().getContext("2d"), s, g).find(b => inside(q, b, g.small ? 3 : 2)); if (button) return { ...button, press: true };
  if (q.y < g.top || q.y > g.strip.y) return null;
  const hits = propsOf(s, g).filter(r => inside(c, r, 3));
  hits.sort((a, b) => Math.hypot(c.x - a.x - a.w / 2, c.y - a.y - a.h / 2) - Math.hypot(c.x - b.x - b.w / 2, c.y - b.y - b.h / 2));
  return hits[0] ?? null;
}
const RATE = { same: 130, ten: 150, dilute: 220, flask: 330 }; // per second with the tap wide open: g, g, kg, mL

const pointer = {
  down(p, s, api, view) {
    const ui = wake(s), g = geo(view), h = under(s, g, p);
    if (!h) return false;
    if (h.press) { ui.press = h.id; return true; }
    const c = scenePoint(g, p), a = ui.at[h.id];
    ui.drag = { ...h, sx: c.x, sy: c.y, x: c.x, y: c.y, ox: a ? a.x - c.x : 0, oy: a ? a.y - c.y : 0, moved: false, open: 0, ran: 0, off: c.x - h.x - h.w / 2 };
    ui.half = h.id === "drain";
    return true;
  },
  move(p, s, api, view) {
    const ui = wake(s), d = ui.drag; if (!d) return;
    const g = geo(view), c = scenePoint(g, p);
    d.x = c.x; d.y = c.y;
    if (!d.moved && Math.hypot(c.x - d.sx, c.y - d.sy) > (g.small ? 4 : 6)) d.moved = true;
    if (!d.moved) return;
    if (d.mode === "lever") d.open = clamp((Math.max(c.y - d.sy, (c.x - d.sx) * 0.4) - 2) / (g.small ? 34 : 66), 0, 1);
    else if (d.mode === "slide") {
      const P = PLACE.mix(g), was = s.pivot;
      setPivot(s, ((c.x - d.off - P.x0) / (P.x1 - P.x0)) * RULER[1]);
      ui.touched = true;
      if (s.pivot !== was) api.sync();
    } else if (d.mode === "arc") { // the sun only moves on; what it dries follows its way
      const P = PLACE.sun(g), way = clamp((c.x - d.off - P.arc[0]) / (P.arc[1] - P.arc[0]), 0, 1);
      if (way > ui.day) { d.heat = (d.heat ?? 0) + (way - ui.day) * SEA.day; ui.day = way; const q = Math.floor(d.heat / 5) * 5; if (q) { d.heat -= q; d.ran += shine(s, q); } }
    }
  },
  up(p, s, api, view) {
    const ui = wake(s), g = geo(view), d = ui.drag;
    if (ui.press) {
      const h = under(s, g, p), id = ui.press; ui.press = null;
      if (h?.id !== id) return;
      if (id.startsWith("job-")) begin(s, api, id.slice(4)); else act(s, api, id);
      return;
    }
    if (!d) return;
    ui.drag = null;
    if (d.mode === "slide") { if (d.moved) api.emit("param", { key: "pivot", value: s.pivot }, "param"); return; }
    if (d.mode === "arc") {
      if (!d.moved) { act(s, api, "noon"); return; }
      if (d.ran) { api.emit("sunned", { water: s.sea, percent: sea(s).cPercent }, "action"); judge(s, api); api.sync(); }
      if (ui.day > 0.985) ui.day = 0; // a new morning
      return;
    }
    if (d.mode === "lever") {
      if (!d.moved || s.job === "free") { act(s, api, d.act); return; }
      if (d.ran) {
        if (s.job === "same") api.emit("drained", { left: s.left }, "action");
        else api.emit("poured", { job: JOBS[s.job].no, amount: d.ran, total: s.job === "ten" ? s.poured : s.job === "dilute" ? s.extra : s.fill }, "action");
        judge(s, api); api.sync();
      }
      return;
    }
    const at = { x: d.x, y: d.y };
    if (d.zones) { if (!d.moved) act(s, api, d.act); else for (const id of ["a", "b"]) if (inside(at, d.zones[id])) { if (!s.tested.includes(id)) act(s, api, `float-${id}`); break; } return; }
    if (!d.moved || inside(at, d.drop)) act(s, api, d.act);
  },
  hover(p, s, api, view) {
    const ui = wake(s), h = under(s, geo(view), p);
    ui.hover = h?.id ?? null;
    stage().style.cursor = !h ? "" : h.press || h.mode === "tap" ? "pointer" : h.mode === "slide" ? "ew-resize" : h.mode === "lever" ? "ns-resize" : "grab";
  },
};

// ---------- the clock ----------
function step(s, dt, api) {
  const ui = wake(s), d = ui.drag;
  ui.clock += dt;
  if (ui.seen !== `${s.job}|${exampleOf(s)}`) restage(s);
  for (const [key, rate] of [["nudge", 2], ["tip", 1], ["dose", 1], ["pinch", 1.5], ["glow", 1.1], ["visit", 1], ["shake", 1.4], ["full", 1]]) ui[key] = Math.max(0, (ui[key] ?? 0) - dt * rate);
  if (!(ui.dose > 0) && !d) ui.half = false;
  ui.party = Math.max(0, ui.party - dt * 0.36);
  if (d?.mode === "lever" && d.open > 0.04 && s.job !== "free") {
    const f = s.job === "flask" ? flaskOf(s) : null, slow = f && flaskVolume(s) > f.volume - NECK * 1.6 ? 0.09 : 1; // the narrow neck asks for patience
    ui.frac = (ui.frac ?? 0) + RATE[s.job] * slow * d.open ** 2 * dt;
    const unit = s.job === "same" ? 5 : 1, q = Math.floor(ui.frac / unit) * unit;
    if (q) { ui.frac -= q; d.ran += s.job === "same" ? drain(s, q) : s.job === "ten" ? runWater(s, q) : s.job === "dilute" ? runTank(s, q) : runFlask(s, q); }
  }
}

// ---------- panel ----------
/** Hands-on moves of the job as buttons, so that everything can be done from the keyboard too. */
function movesOf(s) {
  const p = phase(s);
  if (s.job === "same") return p === "measure" ? [{ id: "float-a", label: "Thả phao vào bình nhỏ", off: s.tested.includes("a") }, { id: "float-b", label: "Thả phao vào bình to", off: s.tested.includes("b") }] : p === "drain" ? [{ id: "drain", label: "Xả bớt 50 g ở bình to" }] : [];
  if (s.job === "ten") return p === "add" ? [{ id: "spoon-big", label: "Cho 10 g muối vào cốc" }] : p === "work" ? [...[["big", 10], ["mid", 1], ["tiny", 0.5]].map(([id, m]) => ({ id: `spoon-${id}`, label: `Thêm ${num(m)} g muối` })), { id: "tap-100", label: "Thêm 100 g nước" }, { id: "tap-10", label: "Thêm 10 g nước" }, { id: "tap-1", label: "Thêm 1 g nước" }] : [];
  if (s.job === "dilute" && p === "work") return [100, 10, 2].map(m => ({ id: `tap-${m}`, label: `Thêm ${m} kg nước` }));
  if (s.job === "sun" && (p === "sun" || p === "dry")) return [{ id: "day", label: "Phơi một ngày nắng" }, { id: "noon", label: "Phơi một lát" }];
  if (s.job === "flask") return p === "add" ? [{ id: "pack", label: "Đổ túi đường 1 mol vào ca" }] : p === "work" ? [{ id: "pack", label: "Thêm 1 gói đường 0,25 mol", off: s.packs >= 5 }, { id: "tap-100", label: "Thêm 100 mL nước" }, { id: "tap-10", label: "Thêm 10 mL nước" }, { id: "drip", label: "Nhỏ 1 mL nước" }] : [];
  if (s.job === "free") return [{ id: "scoop", label: `Thêm ${SCOOP} g chất tan`, off: s.added >= LIMITS.added[1] }, { id: "tap", label: `Thêm ${WATER_STEP} mL nước`, off: s.water >= LIMITS.water[1] }, { id: "dry", label: `Làm bay hơi ${WATER_STEP} mL nước`, off: s.water <= LIMITS.water[0] }, { id: "halve", label: "Rót bỏ một nửa dung dịch", off: !canHalve(s) }];
  return [];
}
/** A group of buttons that follows the state. */
const buttonGroup = listOf => ({
  type: "custom",
  render(boxNode, api) {
    let shown = "";
    return () => {
      const list = listOf(api.state), key = JSON.stringify(list);
      boxNode.hidden = !list.length;
      if (key === shown) return;
      const focus = boxNode.contains(document.activeElement) ? document.activeElement.dataset.id : null;
      shown = key;
      boxNode.replaceChildren(...list.map(b => { const n = document.createElement("button"); n.type = "button"; n.textContent = b.label; n.dataset.id = b.id; if (b.main) n.className = "primary"; n.disabled = !!b.off; n.addEventListener("click", () => act(api.state, api, b.id)); return n; }));
      if (focus) (boxNode.querySelector(`[data-id="${focus}"]:not(:disabled)`) ?? boxNode.querySelector("button:not(:disabled)"))?.focus();
    };
  },
});
const speech = { type: "custom", render(node, api) { const q = document.createElement("p"); q.className = "hint"; q.style.margin = "0"; q.setAttribute("aria-live", "polite"); node.append(q); return () => { const t = talk(api.state).text; if (q.textContent !== t) q.textContent = t; }; } };
/** Another example of the job: always a fresh start, because the kit has already written the new number. */
const swap = (key, label, options, job) => ({ type: "select", key, label, options, visible: s => s.job === job, onChange(s) { if (job === "ten") takeOrder(s, s.order); else if (job === "flask") takeFlask(s, s.flask); else startJob(s, job); restage(s); } });

mount({
  slug: "nong-do-dung-dich",
  version: "1.0.0",
  title: "Nồng độ dung dịch",
  hint: "Giúp bác sĩ Bạch Tuộc pha nước cho trạm cứu hộ rùa biển. Đoán trước, rồi kéo đồ trên bàn để kiểm tra; chạm vào món đồ cũng được.",
  initialState,
  sanitize,
  transport: false,
  step,
  draw,
  pointer,
  controls: [
    { type: "select", key: "job", label: "Việc đang làm", options: JOB_IDS.map(id => ({ value: id, label: JOBS[id].label })), onChange(s) { startJob(s, s.job); restage(s); } },
    speech,
    buttonGroup(s => { const q = question(s); return q ? q.options.map(o => ({ id: `say-${o.value}`, label: `Đoán: ${o.label}` })) : actions(s); }),
    { type: "slider", key: "pivot", label: "Chú cua: em đoán nồng độ sau khi trộn", min: RULER[0], max: RULER[1], step: 0.5, visible: s => s.job === "mix", disabled: s => isWon(s), format: v => pct(v), onChange(s) { s.checked = false; wake(s).touched = true; } },
    { type: "select", key: "solute", label: "Chất tan", options: Object.entries(SOLUTES).map(([value, o]) => ({ value, label: `${o.formula} – ${o.name}` })), visible: s => s.job === "free", onCommit(s, api) { settle(s, api, "Đổi chất"); } },
    buttonGroup(movesOf),
    { type: "slider", key: "added", label: "Khối lượng chất tan cho vào", min: LIMITS.added[0], max: LIMITS.added[1], step: 1, visible: s => s.job === "free", format: v => `${num(v, 2)} g`, onCommit(s, api) { settle(s, api, "Đổi lượng chất tan"); judge(s, api); } },
    { type: "slider", key: "water", label: "Thể tích nước", min: LIMITS.water[0], max: LIMITS.water[1], step: 10, visible: s => s.job === "free", format: v => `${num(v, 2)} mL`, onCommit(s, api) { settle(s, api, "Đổi lượng nước"); judge(s, api); } },
    { type: "heading", label: "Đổi bài trên bàn pha", visible: s => s.job !== "sun" && s.job !== "free" },
    swap("pair", "Cặp bình", PAIRS.map((q, i) => ({ value: i + 1, label: `Cặp ${i + 1}: ${q.a[0]} g muối với ${q.b[0]} g muối` })), "same"),
    swap("order", "Đơn pha", [{ value: 0, label: "Thử trước: 10 g muối vào 100 g nước" }, ...ORDERS.map((o, i) => ({ value: i + 1, label: `Đơn ${i + 1}: ${o.mass} g dung dịch ${pct(o.percent)}` }))], "ten"),
    swap("tank", "Khách của trạm", TANKS.map((q, i) => ({ value: i + 1, label: `${q.who}, cần ${pct(q.goal)}` })), "dilute"),
    swap("buckets", "Cặp xô", BUCKETS.map((q, i) => ({ value: i + 1, label: `${q.a[0]} g ${pct(q.a[1])} với ${q.b[0]} g ${pct(q.b[1])}` })), "mix"),
    swap("flask", "Bình", [{ value: 0, label: "Thử trước: 1 mol vào 1 L nước" }, ...FLASKS.map((f, i) => ({ value: i + 1, label: `Bình ${num(f.volume / 1000)} L, cần ${num(f.molar)} M` }))], "flask"),
  ],
  readouts: [["Chất tan", "solute"], ["Dung dịch", "total"], ["Nồng độ C%", "percent"], ["Nồng độ mol", "molar"]].map(([label, key]) => ({ label, value: s => facts(s)[key] })),
});
