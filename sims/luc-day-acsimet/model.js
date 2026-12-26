// Four jobs at a river port, one law: F_A = d·V, with d = 10·D the specific weight of the LIQUID and
// V the volume the body pushes aside (its submerged part only).
//
//   bench  an overflow can: hang a body from the spring scale, weigh the liquid that spills
//   chest  a wreck on the river bed, raised with lift bags
//   ship   the same lump of steel hammered into a hull, then loaded
//   sub    a small submarine that takes in or pumps out ballast water
//
// SI units inside; the state keeps cm for the bench because its sliders do. Everything is one
// dimensional (up and down). Densities are rounded textbook values for about 20 °C.

export const G = 10; // N/kg, the textbook rounding: P = 10·m, d = 10·D

const clamp = (v, lo, hi) => Math.min(hi, Math.max(lo, v));
const num = (n, digits = 1) => (Math.abs(n) < 0.5 * 10 ** -digits ? 0 : n).toLocaleString("vi-VN", { maximumFractionDigits: digits });
const cap = t => t[0].toUpperCase() + t.slice(1);

// ---------- shapes ----------
/** Share of the volume below a level that reaches the fraction t of the height. Exact for a prism and an ellipsoid. */
export function shareBelow(shape, t) {
  const x = clamp(t, 0, 1);
  return shape === "oval" ? x * x * (3 - 2 * x) : x;
}

/** The inverse: how much of the height is under when this share of the volume is. */
export function heightFor(shape, share) {
  const f = clamp(share, 0, 1);
  if (shape !== "oval") return f;
  return 0.5 - Math.sin(Math.asin(1 - 2 * f) / 3); // root of 3x² − 2x³ = f in [0, 1]
}

const cm = m => Number((m * 100).toFixed(13)); // no 28.000000000000004 in the state
const bisect = (lo, hi, up) => { // up(x) turns from false to true once between lo and hi
  for (let i = 0; i < 60; i++) { const mid = (lo + hi) / 2; if (up(mid)) hi = mid; else lo = mid; }
  return (lo + hi) / 2;
};

// ================================================================ bench
export const TANK = { area: 0.04, width: 0.2, spout: 0.26, rim: 0.31 }; // m², m: 20 cm × 20 cm, filled up to the spout
export const CUP = { area: 0.02, width: Math.sqrt(0.02), height: 0.15 }; // the cup under the spout
export const FULL = TANK.area * TANK.spout; // m³ of liquid when the can is just full
export const HANG_MAX = 28; // cm, bottom of the body above the bottom of the can: 2 cm clear of the liquid

export const LIQUIDS = { water: 1000, sea: 1030, oil: 800, brine: 1200, mercury: 13600 }; // kg/m³
export const LIQUID_NAMES = {
  water: { name: "Nước", mid: "nước" }, sea: { name: "Nước biển", mid: "nước biển" }, oil: { name: "Dầu hỏa", mid: "dầu hỏa" },
  brine: { name: "Nước muối đặc", mid: "nước muối" }, mercury: { name: "Thủy ngân", mid: "thủy ngân" }, custom: { name: "Tự pha", mid: "chất lỏng" },
};
export const DENSITY = { min: 500, max: 14000, step: 10 };
export const BOX = { mass: { min: 0.1, max: 10, step: 0.1 }, volume: { min: 0.5, max: 2.5, step: 0.1 } }; // kg, dm³

// V in m³, D in kg/m³, w and h in m as drawn. Stone and steel are the same size on purpose.
export const ITEMS = {
  stone: { name: "Khối đá", mid: "khối đá", V: 1e-3, D: 2600, shape: "box", w: 0.1, h: 0.1 },
  steel: { name: "Khối thép", mid: "khối thép", V: 1e-3, D: 7800, shape: "box", w: 0.1, h: 0.1 },
  wood: { name: "Khúc gỗ", mid: "khúc gỗ", V: 1.5e-3, D: 600, shape: "box", w: 0.15, h: 0.1 },
  pebble: { name: "Viên sỏi", mid: "viên sỏi", V: 0.3e-3, D: 2600, shape: "oval", w: 0.0977, h: 0.06 },
  egg: { name: "Trứng đà điểu", mid: "quả trứng", V: 1e-3, D: 1080, shape: "oval", w: 0.1444, h: 0.115 },
  box: { name: "Thùng tự chế", mid: "chiếc thùng" },
};
export const ITEM_IDS = Object.keys(ITEMS);

export const liquidDensity = s => (Object.hasOwn(LIQUIDS, s.liquid) ? LIQUIDS[s.liquid] : s.customDensity);

/** The body on the hook: { m, V, h, w, shape }. The home-made box is a cube of the chosen volume. */
export function bodyOf(s, item = s.item) {
  if (item === "box") {
    const side = Math.cbrt(s.boxVolume * 1e-3);
    return { m: s.boxMass, V: s.boxVolume * 1e-3, h: side, w: side, shape: "box" };
  }
  const { V, D, h, w, shape } = ITEMS[item];
  return { m: V * D, V, h, w, shape };
}
export const weight = body => body.m * G;
export const bodyDensity = body => body.m / body.V;

/** Liquid level (m above the bottom of the can) with the body's bottom at z and `inTank` m³ of liquid. */
export function level(body, z, inTank = FULL) {
  const dry = inTank / TANK.area;
  if (z >= dry) return dry;
  const under = (inTank + body.V) / TANK.area; // if it is completely under
  if (under >= z + body.h) return under;
  if (body.shape === "box") {
    const a = body.V / body.h;
    return (inTank - a * z) / (TANK.area - a);
  }
  return bisect(dry, z + body.h, L => TANK.area * L - body.V * shareBelow("oval", (L - z) / body.h) > inTank);
}

export const displaced = (body, z, inTank = FULL) => body.V * shareBelow(body.shape, (level(body, z, inTank) - z) / body.h);
/** F_A = d·V, d = 10·D of the liquid, V the submerged volume. */
export const buoyancy = (body, rho, z, inTank = FULL) => rho * G * displaced(body, z, inTank);

/** "floating" | "suspended" | "sunk", decided by the two densities alone. */
export function outcome(body, rho) {
  const rel = body.m / (rho * body.V) - 1;
  return Math.abs(rel) < 1e-9 ? "suspended" : rel < 0 ? "floating" : "sunk";
}

/** Where the bottom of a free body comes to rest; `hang` is the lowest the rope lets it go (m). */
export function restZ(body, rho, hang, inTank = FULL) {
  const low = Math.max(0, hang);
  if (outcome(body, rho) !== "floating" || buoyancy(body, rho, low, inTank) <= weight(body)) return low;
  const share = body.m / (rho * body.V);
  return (inTank + body.V * share) / TANK.area - heightFor(body.shape, share) * body.h;
}

/** Liquid that must have left through the spout once the flow has stopped: whatever stands above the spout. */
const overflow = (body, z) => body.V * shareBelow(body.shape, (TANK.spout - z) / body.h);

/**
 * Everything about the bench as it is now. `held`: the learner's hand is on the body, so it can also push.
 * T + F_A + N − push = P whenever the body is not accelerating; `net` is what is left over.
 */
export function bench(s, held = false) {
  const body = bodyOf(s);
  const rho = liquidDensity(s);
  const z = s.z / 100;
  const spill = s.spill * 1e-3;
  const inTank = FULL - spill;
  const L = level(body, z, inTank);
  const V = displaced(body, z, inTank);
  const P = weight(body);
  const FA = rho * G * V;
  const down = P - FA;
  const small = 1e-9 * P;
  const taut = s.z <= s.hang + 1e-7;
  const N = z <= 0 && down > small ? down : 0;
  const T = !N && taut && down > small ? down : 0;
  const push = held && down < -small ? -down : 0;
  return {
    body, rho, z, L, V, P, FA, T, N, push, spill,
    net: P - FA - T - N + push, share: V / body.V, spilled: rho * G * spill, flowing: overflow(body, z) - spill > 1e-9,
  };
}

const FLOW = 0.22; // s, how fast the spout clears an excess
const POUR = 3e-3; // m³/s, the pump that returns the liquid
export const still = () => ({ v: 0, quiet: 0, rest: true, dry: 0 });

/**
 * Advance the bench. `mv` = still(): transient motion. Set mv.rest = false after a change.
 * The hand, or the rope, carries the body; a light body that is let go bobs up and settles.
 */
export function stepBench(s, mv, dt, held = false) {
  const body = bodyOf(s);
  const rho = liquidDensity(s);
  const P = weight(body);
  const hang = s.hang / 100;
  let z = s.z / 100;
  const inTank = () => FULL - s.spill * 1e-3;
  if (held) { mv.v = 0; mv.quiet = 0; }
  else if (mv.rest) z = restZ(body, rho, hang, inTank());
  else {
    // The liquid around a moving body has to move too: half of its volume rides along ("added mass").
    // The drag is sized so the bobbing dies in about a second; it is not a measured viscosity.
    const M = body.m + 0.5 * rho * body.V;
    const a = ((body.shape === "oval" ? 1.5 : 1) * body.V) / body.h;
    const lively = clamp((rho * body.V) / body.m - 2.5, 0, 10); // a very light body would leap out: damp it more
    const c = (0.72 + 0.13 * lively) * Math.sqrt(((rho * G * a * TANK.area) / (TANK.area - a)) * M);
    const n = 8;
    const h = dt / n;
    for (let i = 0; i < n; i++) {
      const wet = displaced(body, z, inTank());
      mv.v = (mv.v + (h * (rho * G * wet - P)) / M) / (1 + (wet > 0 ? (h * c) / M : 0));
      z += mv.v * h;
      if (z <= hang) { z = hang; mv.v = Math.max(0, mv.v); }
      if (z >= 0.4) { z = 0.4; mv.v = 0; }
    }
    const goal = restZ(body, rho, hang, inTank());
    mv.quiet = Math.abs(mv.v) < 3e-3 && Math.abs(z - goal) < 4e-4 ? mv.quiet + dt : 0;
    if (mv.quiet > 0.08) { z = goal; mv.v = 0; mv.rest = true; }
  }
  s.z = cm(z);
  // over the spout, into the cup; back again once the body is out
  const due = overflow(body, z);
  const spill = s.spill * 1e-3;
  if (due > spill) {
    const next = spill + (due - spill) * (1 - Math.exp(-dt / FLOW));
    s.spill = (due - next < 5e-7 ? due : next) * 1e3;
    mv.dry = 0;
  } else if (z >= TANK.spout && spill > 0) {
    mv.dry += dt;
    if (mv.dry > 0.7) s.spill = Math.max(0, spill - POUR * dt) * 1e3;
  } else mv.dry = 0;
}

/** Bring the bench straight to rest (a state that comes from the host shows its end at once). */
export function calmBench(s) {
  s.hang = clamp(s.hang, 0, HANG_MAX);
  const body = bodyOf(s);
  const rho = liquidDensity(s);
  for (let i = 0; i < 40; i++) {
    const z = restZ(body, rho, s.hang / 100, FULL - s.spill * 1e-3);
    s.z = cm(z);
    if (z >= TANK.spout) s.spill = 0;
    else s.spill = Math.max(s.spill, overflow(body, z) * 1e3);
  }
}

const EPS_V = 2e-7; // m³
/** One word for what the learner sees. */
export function benchStatus(s, held = false, resting = true) {
  const b = bench(s, held);
  if (b.V <= 0) return "air";
  if (b.push > 0 && r(b.FA, 2) > r(b.P, 2)) return "push";
  if (!held && !resting && Math.abs(b.net) > 1e-3 * b.P) return "moving";
  if (b.N > 0) return "floor";
  if (r(b.T, 2) === 0 && r(b.push, 2) === 0) return b.share < 1 - 1e-9 ? "float" : "hover";
  return b.share < 1 - 1e-9 ? "part" : "full";
}

const r = (v, digits = 1) => Math.round(v * 10 ** digits) / 10 ** digits;
/** The numbers as shown: rounded so that they still add up, with one more decimal when a difference is tiny. */
export function benchShown(s, held = false) {
  const b = bench(s, held);
  const rest = Math.max(b.T, b.N, b.push);
  const digits = rest > 0 && rest < 0.1 ? 2 : 1;
  const P = r(b.P, digits);
  const FA = r(b.FA, digits);
  const left = r(P - FA, digits);
  return { digits, P, FA, T: b.T > 0 ? left : 0, N: b.N > 0 ? left : 0, push: b.push > 0 ? -left : 0, spilled: r(b.spilled, digits), same: Math.abs(b.spill - b.V) < EPS_V };
}

/** One or two short sentences about the bench. */
export function benchText(s, held = false, resting = true) {
  const b = bench(s, held);
  const n = benchShown(s, held);
  const f = v => `${num(v, n.digits)} N`;
  const { name } = ITEMS[s.item];
  const mid = ITEMS[s.item].mid;
  const liq = LIQUID_NAMES[s.liquid].mid;
  const pct = b.share < 0.01 ? "chưa tới 1 %" : b.share > 0.99 ? "hơn 99 %" : `${Math.round(b.share * 100)} %`;
  const spilled = b.flowing ? `${cap(liq)} đang tràn sang cốc…`
    : n.same ? `Phần ${liq} tràn ra cũng nặng đúng ${f(n.FA)}.`
      : `Nhấc lên thì vật chiếm ít chỗ hơn phần ${liq} đã tràn, nên mực ${liq} tụt dưới vòi.`;
  switch (benchStatus(s, held, resting)) {
    case "air": return { head: `${name} treo ngoài không khí: lực kế chỉ đúng trọng lượng P = ${f(n.P)}.`, why: `Kéo ${mid} xuống ${liq} rồi nhìn lực kế và chiếc cốc.` };
    case "push": return { head: `Tay em phải ấn xuống ${f(n.push)} mới giữ được ${mid} dưới ${liq}.`, why: `Vì lực đẩy ${f(n.FA)} lớn hơn trọng lượng ${f(n.P)}. Thả tay ra xem!` };
    case "moving": return { head: `${name} đang bập bềnh…`, why: "Lực đẩy và trọng lượng chưa bằng nhau nên vật còn chuyển động." };
    case "floor": return { head: `Chạm đáy: đáy bình đỡ ${f(n.N)} nên dây chùng, lực kế chỉ 0.`, why: `Lực đẩy vẫn là ${f(n.FA)}. Nhấc vật khỏi đáy để lực kế đo được.` };
    case "float": return { head: `${name} nổi: lực đẩy bằng trọng lượng nên lực kế chỉ 0.`, why: `Nó vẫn nặng ${f(n.P)}! ${n.same || b.flowing ? `Phần ngập (${pct} thể tích) đã đủ cho lực đẩy ${f(n.FA)}.` : `Lúc nãy vật ngập sâu hơn nên phần ${liq} đã tràn nhiều hơn.`}` };
    case "hover": return { head: `${name} lơ lửng: lực đẩy vừa bằng trọng lượng ${f(n.P)}.`, why: "Khối lượng riêng của vật và của chất lỏng bằng nhau." };
    case "part": return { head: n.FA > 0 ? `Mới ngập ${pct}: lực kế giảm ${f(n.FA)}.` : `${name} vừa chạm mặt ${liq}.`, why: spilled };
    default: return { head: `Ngập hết: lực kế giảm ${f(n.FA)}, còn ${f(n.T)}.`, why: spilled };
  }
}

/** Smallest range of a school spring scale that can take this weight. */
export const RANGES = [10, 20, 30, 50, 100];
export const scaleRange = P => RANGES.find(x => P <= x + 1e-9) ?? RANGES.at(-1);

// ================================================================ the port: three kinds of water
export const WATERS = {
  river: { name: "Nước sông", mid: "nước sông", D: 1000, bed: "Đáy sông" },
  sea: { name: "Nước biển", mid: "nước biển", D: 1030, bed: "Đáy biển" },
  dead: { name: "Nước Biển Chết", mid: "nước Biển Chết", D: 1240, bed: "Đáy hồ" },
};
export const specificWeight = water => WATERS[water].D * G; // d, N/m³

/** Bodies in open water: advance { v } under `net` N (up). Damped hard at the surface, so it settles without a fuss. */
function drift(mv, z, net, mass, drag, dt) {
  mv.v = (mv.v + (dt * net) / mass) / (1 + (dt * drag) / mass);
  return z + mv.v * dt;
}

// ================================================================ chest
export const BED = 4.2; // m of water above the bed
export const BAG = { V: 0.2, w: 0.5, h: 0.8 }; // m³, m. An open lift bag: air that expands on the way up leaves below, so V stays.
export const BAG_MAX = 10;
export const BAG_ROW = 5;
const ROPE = 0.35; // m between load and bags
export const LOADS = {
  coins: { name: "Rương tiền cổ", mid: "chiếc rương", m: 1250, V: 0.4, w: 1, h: 0.7 },
  cannon: { name: "Súng thần công đồng", mid: "khẩu súng", m: 1740, V: 0.2, w: 1.9, h: 0.45 },
  statue: { name: "Tượng nghê đá", mid: "bức tượng", m: 2080, V: 0.8, w: 1, h: 1.1 },
  log: { name: "Thân gỗ lim ngấm nước", mid: "thân gỗ", m: 1300, V: 1, w: 2.4, h: 0.6 },
};

/** Fewest bags whose push, added to the push on the load itself, beats the weight. */
export function minBags(load, water) {
  const d = specificWeight(water);
  const { m, V } = LOADS[load];
  return Math.max(0, Math.floor((m * G - d * V) / (d * BAG.V) + 1e-9) + 1);
}

/** Forces with the bottom of the load z metres above the bed; `fill` 0…1 is how full the bags are. */
export function chest(s, z = 0, fill = s.air ? 1 : 0) {
  const d = specificWeight(s.water);
  const load = LOADS[s.load];
  const depth = BED - z; // of the load's bottom
  const under = (V, from, h) => V * clamp((depth - from) / h, 0, 1);
  const Vload = under(load.V, 0, load.h);
  let Vbags = 0;
  for (let i = 0; i < s.bags; i++) Vbags += under(BAG.V * fill, load.h + ROPE + (i < BAG_ROW ? 0 : 0.6), BAG.h);
  const P = load.m * G;
  const FAload = d * Vload;
  const FAbags = d * Vbags;
  const FA = FAload + FAbags;
  return { d, P, FA, FAload, FAbags, V: Vload + Vbags, N: z <= 0 && P > FA ? P - FA : 0, full: load.V + s.bags * BAG.V * fill };
}

export const chestRises = s => s.air && s.bags >= minBags(s.load, s.water);
export function chestRest(s) {
  if (!chestRises(s)) return 0;
  return bisect(0, BED, z => chest(s, z).FA < chest(s, z).P);
}

/** mv = { z, v, fill, rest }. Bags fill in about a second, then the load goes where the forces send it. */
export function stepChest(s, mv, dt) {
  mv.fill = s.air ? Math.min(1, mv.fill + dt / 0.9) : Math.max(0, mv.fill - dt / 0.5);
  const full = mv.fill === (s.air ? 1 : 0);
  const goal = chestRest(s);
  if (mv.rest && full) { mv.z = goal; return; }
  mv.rest = false;
  const f = chest(s, mv.z, mv.fill);
  const mass = LOADS[s.load].m + 0.5 * WATERS[s.water].D * f.full;
  const surfaced = f.V < f.full - 1e-9;
  const k = f.d * Math.max(0.3, (Math.min(BAG_ROW, s.bags) * BAG.V) / BAG.h);
  const drag = surfaced ? 1.5 * Math.sqrt(k * mass) : 2200 * Math.abs(mv.v) + 300;
  const h = dt / 4;
  for (let i = 0; i < 4; i++) {
    const g = chest(s, mv.z, mv.fill);
    mv.z = drift(mv, mv.z, g.FA - g.P, mass, drag, h);
    if (mv.z <= 0) { mv.z = 0; mv.v = Math.max(0, mv.v); }
  }
  if (full && Math.abs(mv.z - goal) < 2e-3 && Math.abs(mv.v) < 0.01) { mv.z = goal; mv.v = 0; mv.rest = true; }
}

export function chestText(s, moving = false) {
  const load = LOADS[s.load];
  const f = chest(s, 0);
  const N = v => `${num(v, 0)} N`;
  if (!s.air) {
    return s.bags === 0
      ? { head: `${load.name} nặng P = ${N(f.P)}, nằm dưới đáy.`, why: "Kéo túi khí từ xuồng xuống buộc vào. Dùng càng ít túi càng tốt." }
      : { head: `Đã buộc ${s.bags} túi. Mỗi túi căng chiếm chỗ 0,2 m³ nước.`, why: `Riêng ${load.mid} chiếm chỗ ${num(load.V)} m³. Bơm khí để thử!` };
  }
  const push = `${num(f.FAload, 0)} N đẩy ${load.mid} + ${num(f.FAbags, 0)} N đẩy các túi`;
  if (!chestRises(s)) return { head: `Chưa nổi: lực đẩy ${N(f.FA)} còn nhỏ hơn P = ${N(f.P)}.`, why: `${push}. ${WATERS[s.water].bed} đỡ ${N(f.N)} còn lại.` };
  if (moving) return { head: `Nổi lên rồi! F_A = ${N(f.FA)} lớn hơn P = ${N(f.P)}.`, why: `F_A gồm ${push}.` };
  const extra = s.bags - minBags(s.load, s.water);
  return extra > 0
    ? { head: `Nổi rồi, nhưng thừa túi khí. Bớt túi rồi thử lại nhé.`, why: "Túi nhô khỏi mặt nước tới khi phần còn ngập cho F_A = P." }
    : { head: `Vừa đủ ${s.bags} túi! Bớt một túi là ${load.mid} nằm lại đáy.`, why: "Lên mặt nước, túi nhô bớt ra tới khi F_A = P." };
}

// ================================================================ ship
export const STEEL = { m: 780, V: 0.1 }; // kg, m³: 7 800 kg/m³
export const CRATE = { m: 200, V: 0.15, w: 0.5, h: 0.3 };
export const CRATE_MAX = 14;
export const POOL = 1.75; // m of water beside the lift
// The same steel after each blow. Cross-section of the hull: `top` and `bottom` wide, h high, 1 m long.
export const HULLS = [
  { top: 0.5, bottom: 0.5, h: 0.2 },
  { top: 1.3, bottom: 1.2, h: 0.2 },
  { top: 1.7, bottom: 1.3, h: 0.4 },
  { top: 2.1, bottom: 1.5, h: 0.5 },
  { top: 2.35, bottom: 1.65, h: 0.7 },
  { top: 3, bottom: 2, h: 0.8 },
  { top: 3.4, bottom: 2.2, h: 1 },
];

/** Volume of the hull below a height x above its keel, walls and hollow together, m³. */
export function hullVolume(k, x = HULLS[k].h) {
  const { top, bottom, h } = HULLS[k];
  const y = clamp(x, 0, h);
  return bottom * y + ((top - bottom) * y * y) / (2 * h);
}
/** How deep the hull sits when it pushes aside V m³. */
export function draughtFor(k, V) {
  const { top, bottom, h } = HULLS[k];
  const a = (top - bottom) / (2 * h);
  return a < 1e-12 ? V / bottom : (2 * V) / (bottom + Math.sqrt(bottom * bottom + 4 * a * V));
}
export const shipWeight = s => (STEEL.m + s.crates * CRATE.m) * G;
/** The most the water can push: hull down to its edge. The solid lump has no hollow, so V is its own. */
export const shipLimit = s => specificWeight(s.water) * hullVolume(s.hull);
export const shipFloats = s => shipWeight(s) < shipLimit(s);
/** Most crates this hull carries; −1 when even the empty hull goes down. */
export function capacity(hull, water) {
  const spare = shipLimit({ hull, water }) - STEEL.m * G;
  return spare <= 0 ? -1 : Math.min(CRATE_MAX, Math.ceil(spare / (CRATE.m * G) - 1e-9) - 1);
}

/** Forces at rest: on the lift, afloat, or on the bottom full of water. */
export function ship(s) {
  const P = shipWeight(s);
  const d = specificWeight(s.water);
  if (s.spot === "yard") return { P, d, V: 0, FA: 0, N: P, draught: 0, edge: HULLS[s.hull].h };
  if (s.sunk) { // water is inside too: only the steel and the crates push any aside
    const V = STEEL.V + s.crates * CRATE.V;
    return { P, d, V, FA: d * V, N: P - d * V, draught: HULLS[s.hull].h, edge: 0 };
  }
  const V = P / d;
  const draught = draughtFor(s.hull, V);
  return { P, d, V, FA: P, N: 0, draught, edge: HULLS[s.hull].h - draught };
}

export function shipText(s) {
  const f = ship(s);
  const N = v => `${num(v, 0)} N`;
  const V = hullVolume(s.hull);
  const limit = shipLimit(s);
  const hollow = s.hull > 0;
  if (s.spot === "yard") {
    return hollow
      ? { head: `Vẫn 780 kg thép, nay chiếm chỗ được tới ${num(V, 2)} m³ nước.`, why: `Chừng ấy nước nặng ${N(limit)}. Tàu nặng ${N(f.P)}. Thả xuống thử!` }
      : { head: "Khối thép đặc 780 kg, thể tích 0,1 m³, nặng P = 7.800 N.", why: "Chạm búa máy để đập mỏng, hoặc kéo khối thép xuống nước." };
  }
  if (s.sunk) {
    const why = `Đầy nước rồi thì F_A chỉ còn ${N(f.FA)}. Kéo tàu lên bệ để làm lại.`;
    if (!hollow) return { head: `Chìm! Khối đặc chỉ chiếm chỗ 0,1 m³: F_A = ${N(f.FA)}, nhỏ hơn P = ${N(f.P)}.`, why: "Kéo lên bệ, đập cho rộng ra: cùng khối thép nhưng chiếm chỗ nhiều nước hơn." };
    if (limit > f.P) return { head: "Tàu đang đầy nước nên nằm dưới đáy.", why };
    return { head: `Chìm! P = ${N(f.P)} lớn hơn lực đẩy tối đa ${N(limit)}: nước tràn qua mép.`, why };
  }
  const deep = `Chìm sâu ${num(f.draught * 100)} cm, tàu chiếm chỗ ${num(f.V, 3)} m³ nước.`;
  const edge = `Mép tàu còn cao hơn mặt nước ${num(f.edge * 100)} cm.`;
  return { head: `Nổi! ${deep}`, why: `Chỗ nước đó nặng ${N(f.FA)}, đúng bằng P. ${edge}` };
}

// ================================================================ submarine
export const SUB = { V: 2, dry: 1800, a: 1.55, b: 0.555 }; // m³, kg, half length and half height (m) of an ellipsoid
export const BALLAST = { min: 0, max: 800, step: 20 }; // kg of water taken in
export const DEEP = 5.2; // m of water
export const TOP = 0; // depth of the hull's middle is counted from the surface
export const FLOOR = DEEP - SUB.b;
export const SPOTS = [1.75, 3.75]; // m, depths of the two old jars on the cliff
export const NEAR = 0.38; // m
const SLIP = 0.03; // m/s

export const subWeight = s => (SUB.dry + s.ballast) * G;
export const subLimit = s => specificWeight(s.water) * SUB.V; // F_A when completely under, at any depth
/** Ballast that makes P equal to F_A. */
export const hoverBallast = water => WATERS[water].D * SUB.V - SUB.dry;
export const isTrim = s => Math.abs(subWeight(s) - subLimit(s)) < 1e-6;

export function sub(s, depth = s.depth) {
  const P = subWeight(s);
  const share = shareBelow("oval", (depth + SUB.b) / (2 * SUB.b));
  const FA = subLimit(s) * share;
  return { P, FA, share, d: specificWeight(s.water), N: depth >= FLOOR - 1e-9 && P > FA ? P - FA : 0 };
}

/** Where the submarine ends up if nothing is changed; with P = F_A that is wherever it is. */
export function subRest(s) {
  const P = subWeight(s);
  const limit = subLimit(s);
  if (isTrim(s)) return clamp(s.depth, SUB.b, FLOOR);
  return P > limit ? FLOOR : 2 * SUB.b * heightFor("oval", P / limit) - SUB.b;
}

export function stepSub(s, mv, dt) {
  const goal = subRest(s);
  if (mv.rest) { s.depth = goal; return; }
  const mass = subWeight(s) / G;
  const h = dt / 4;
  for (let i = 0; i < 4; i++) {
    const f = sub(s);
    const drag = f.share < 1 ? 7500 : 2500; // sized for a gentle glide, not measured
    s.depth = drift(mv, s.depth, f.P - f.FA, mass, drag, h);
    if (s.depth >= FLOOR) { s.depth = FLOOR; mv.v = Math.min(0, mv.v); }
  }
  // Trimmed at the surface it slips under ever more slowly and would never quite arrive: see it through.
  if (isTrim(s) && s.depth < SUB.b) mv.v = Math.max(mv.v, SLIP);
  const close = isTrim(s) ? s.depth >= SUB.b : Math.abs(s.depth - goal) < 2e-3;
  if (close && Math.abs(mv.v) < 4e-3) { mv.v = 0; mv.rest = true; s.depth = subRest(s); }
}

/** Which jar (0 or 1) can be photographed: hovering beside it, not just passing by. −1 = none. */
export const jarNear = (s, v = 0) => (isTrim(s) && Math.abs(v) < 0.06 ? SPOTS.findIndex(d => Math.abs(d - s.depth) <= NEAR) : -1);

export function subText(s, moving = false) {
  const P = `${num(subWeight(s), 0)} N`;
  const limit = `${num(subLimit(s), 0)} N`;
  const w = subWeight(s) - subLimit(s);
  if (isTrim(s)) {
    return { head: `P = F_A = ${P}: ${moving ? "tàu đang dừng lại" : "tàu lơ lửng"}.`, why: "Ngập hết rồi thì sâu hay nông, F_A vẫn thế, vì thể tích nước bị chiếm chỗ không đổi." };
  }
  if (w > 0) {
    return moving
      ? { head: `P = ${P} lớn hơn F_A: tàu đi xuống.`, why: `Khi ngập hết, F_A = d·V = ${limit}. Bơm nước ra để P giảm.` }
      : { head: `Tàu nằm đáy: đáy còn phải đỡ ${num(w, 0)} N.`, why: `P = ${P} lớn hơn F_A = ${limit}. Bơm nước ra để tàu lên.` };
  }
  return moving && s.depth > SUB.b
    ? { head: `P = ${P} nhỏ hơn F_A: tàu đi lên.`, why: `Khi ngập hết, F_A = d·V = ${limit}. Bơm nước vào để P tăng.` }
    : { head: `Tàu nổi: P = ${P}, chỉ cần ngập một phần là đủ F_A.`, why: `Ngập hết thì F_A lên tới ${limit}. Bơm nước vào cho tàu nặng thêm.` };
}

// ================================================================ jobs and questions
export const PLACES = {
  bench: { name: "Niutơn biến đi đâu?", label: "1. Niutơn biến đi đâu? (bàn đo)" },
  chest: { name: "Vớt đồ cổ", label: "2. Vớt đồ cổ bằng ít túi khí nhất" },
  ship: { name: "Tàu thép", label: "3. Biến khối thép thành tàu" },
  sub: { name: "Tàu ngầm lơ lửng", label: "4. Tàu ngầm lơ lửng" },
};
export const PLACE_IDS = Object.keys(PLACES);

/** Guess before you see. `right` holds for every setting of the sim; the tests check that. */
export const QUESTIONS = {
  guessDip: { ask: "Nhúng vật vào chất lỏng thì lực kế sẽ chỉ thế nào?", options: { more: "Tăng lên", same: "Không đổi", less: "Giảm đi" }, right: "less" },
  guessDeep: { ask: "Khi vật đã ngập hết, kéo nó xuống sâu hơn nữa thì lực đẩy thế nào?", options: { more: "Lớn hơn", same: "Không đổi", less: "Nhỏ hơn" }, right: "same" },
  guessSame: { ask: "Khối thép to bằng khối đá nhưng nặng gấp 3. Nhúng ngập hết, khối nào bị đẩy mạnh hơn?", options: { steel: "Khối thép", stone: "Khối đá", same: "Bằng nhau" }, right: "same" },
  guessLift: { ask: "Các túi khí phải đẩy lên bao nhiêu thì mới nhấc được món đồ này?", options: { more: "Nhiều hơn P", same: "Đúng bằng P", less: "Ít hơn P" }, right: "less" },
  guessHull: { ask: "Đập khối thép này thành lòng tàu, vẫn 780 kg. Thả xuống nước có nổi được không?", options: { no: "Thép thì vẫn chìm", yes: "Có thể nổi" }, right: "yes" },
  guessHover: { ask: "Muốn tàu đứng yên giữa nước, trọng lượng P phải thế nào?", options: { less: "Nhỏ hơn F_A", same: "Bằng F_A", more: "Lớn hơn F_A" }, right: "same" },
};
export const QUESTION_IDS = Object.keys(QUESTIONS);
const BENCH_ASK = ["guessDip", "guessDeep", "guessSame"];

/** The question that belongs to this moment, or null. */
export function questionNow(s) {
  if (s.place === "bench") return BENCH_ASK[s.benchStep] ?? null;
  if (s.place === "chest") return s.chestDone ? null : "guessLift";
  if (s.place === "ship") return s.hullDone || s.shipDone ? null : "guessHull";
  return s.photo1 || s.photo2 ? null : "guessHover";
}

export const placeDone = (s, place) =>
  ({ bench: s.benchStep >= 3, chest: s.chestDone, ship: s.shipDone, sub: s.photo1 && s.photo2 })[place] === true;

/** Job 2: afloat with not one bag too many. */
export const chestMet = s => chestRises(s) && s.bags === minBags(s.load, s.water);
/** Job 3: afloat with at least one crate, and one more would sink it. */
export const shipMet = s => s.spot === "water" && !s.sunk && s.crates > 0 && s.crates === capacity(s.hull, s.water);

// ================================================================ state
export const PAINTS = { red: { name: "Đỏ", color: "#c8402f" }, teal: { name: "Xanh ngọc", color: "#1c8a86" }, yellow: { name: "Vàng", color: "#e2a21b" }, purple: { name: "Tím", color: "#7a58b8" } };

const FIRST = {
  place: "bench",
  // bench
  item: "stone", liquid: "water", customDensity: 1050, boxMass: 1.2, boxVolume: 2, // kg/m³, kg, dm³
  hang: HANG_MAX, z: HANG_MAX, // cm, lowest point the rope allows, and where the bottom of the body is
  spill: 0, // dm³ in the cup
  benchStep: 0, // questions of job 1 already tested, 0…3
  guessDip: "none", guessDeep: "none", guessSame: "none",
  // the port
  water: "river",
  load: "coins", bags: 0, air: false, guessLift: "none", chestDone: false,
  hull: 0, crates: 0, spot: "yard", sunk: false, guessHull: "none", hullDone: false, shipDone: false,
  ballast: 0, depth: 0, guessHover: "none", photo1: false, photo2: false, // depth of the hull's middle, m
  paint: "red", arrows: true,
};
export const initialState = () => ({ ...FIRST, depth: subRest(FIRST) });

const snap = (v, base, { min, max, step }) => {
  const n = typeof v === "number" && Number.isFinite(v) ? v : base;
  return Number(clamp(min + Math.round((n - min) / step) * step, min, max).toFixed(6));
};
const known = (table, v, base) => (typeof v === "string" && Object.hasOwn(table, v) ? v : base);

/** Host state is untrusted: known keys, usable values, and only combinations that can exist. */
export function sanitize(incoming, base = initialState()) {
  const out = { ...base };
  const src = incoming && typeof incoming === "object" ? incoming : {};
  const pick = (key, table) => { out[key] = known(table, src[key], base[key]); };
  const range = (key, limits) => { out[key] = snap(src[key], base[key], limits); };
  pick("place", PLACES); pick("item", ITEMS); pick("water", WATERS); pick("load", LOADS); pick("paint", PAINTS);
  pick("liquid", LIQUID_NAMES); pick("spot", { yard: 1, water: 1 });
  range("customDensity", DENSITY); range("boxMass", BOX.mass); range("boxVolume", BOX.volume);
  range("benchStep", { min: 0, max: 3, step: 1 }); range("bags", { min: 0, max: BAG_MAX, step: 1 });
  range("hull", { min: 0, max: HULLS.length - 1, step: 1 }); range("crates", { min: 0, max: CRATE_MAX, step: 1 }); range("ballast", BALLAST);
  range("hang", { min: 0, max: HANG_MAX, step: 1e-4 }); range("spill", { min: 0, max: 2.5, step: 1e-6 }); range("depth", { min: 0, max: FLOOR, step: 1e-6 });
  for (const key of ["air", "chestDone", "sunk", "hullDone", "shipDone", "photo1", "photo2", "arrows"]) out[key] = typeof src[key] === "boolean" ? src[key] : base[key];
  for (const q of QUESTION_IDS) out[q] = known(QUESTIONS[q].options, src[q], "none");
  if (out.hull === 0) out.crates = 0; // a solid lump has no hold
  if (out.bags === 0) out.air = false;
  tidyShip(out);
  calm(out);
  return out;
}

/** An overloaded or solid hull cannot be afloat; a hull on the lift is not sunk and carries nothing. */
export function tidyShip(s) {
  if (s.spot === "yard") { s.sunk = false; s.crates = 0; } else if (!shipFloats(s)) s.sunk = true;
}
/** Put everything where it rests. */
export function calm(s) {
  s.spill = clamp(s.spill, 0, bodyOf(s).V * 1e3);
  calmBench(s);
  s.depth = subRest(s);
}
