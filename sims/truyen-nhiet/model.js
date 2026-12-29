// Three ways heat travels: conduction, convection, radiation. SI units inside, temperatures in °C.
// Everything drawn (temperatures, arrows, flow speeds, falling times) comes from the functions below.
//
// CONDUCTION   a row of cells; explicit finite volumes with real k, ρ, c. Each cell also gives heat to the
//              air through its side, h·area·(T − T_air). Used for the spoons and for a paw on a plate.
// CONVECTION   a real, coarse two-dimensional flow (Boussinesq: warm fluid is lighter). Heat is carried by the
//              moving fluid and, very slowly, conducted by it. Used for the water in the tube and the air in the room.
// RADIATION    absorbed a·E, exchanged εσ(T⁴ − T₀⁴). Used for the discs, the water bags and the flask.
// In every experiment the heat that goes in, the heat stored and the heat that goes out add up.

export const SIGMA = 5.67e-8; // W/(m²·K⁴)
export const G = 9.81; // m/s²
const KELVIN = 273.15;
const LATENT = 334; // J per gram of melting ice

// Typical handbook values: k in W/(m·K), ρ in kg/m³, c in J/(kg·K).
export const MATERIALS = [
  { id: "copper", name: "đồng", k: 400, rho: 8960, c: 385, metal: true },
  { id: "aluminium", name: "nhôm", k: 240, rho: 2700, c: 900, metal: true },
  { id: "steel", name: "thép", k: 50, rho: 7850, c: 460, metal: true },
  { id: "glass", name: "thủy tinh", k: 1, rho: 2500, c: 840, metal: false },
  { id: "wood", name: "gỗ", k: 0.15, rho: 600, c: 1700, metal: false },
];
export const material = id => MATERIALS.find(m => m.id === id) ?? MATERIALS[0];
export const AIR = { k: 0.026, rho: 1.2, c: 1005 };
export const WATER = { k: 0.6, rho: 1000, c: 4180 };

// ---------- words ----------
/** Number with a decimal comma and a true minus sign. */
export const num = (n, digits = 0) => (Math.abs(n) < 0.5 * 10 ** -digits ? 0 : n).toFixed(digits).replace(".", ",").replace("-", "−");
export const deg = (t, digits = 0) => `${num(t, digits)} °C`;
export const duration = seconds => {
  const t = Math.round(seconds);
  if (t < 60) return `${t} giây`;
  if (t < 3600) return t % 60 ? `${Math.floor(t / 60)} phút ${t % 60} giây` : `${t / 60} phút`;
  const m = Math.round(seconds / 60);
  return m % 60 ? `${Math.floor(m / 60)} giờ ${m % 60} phút` : `${m / 60} giờ`;
};
const upper = text => text[0].toUpperCase() + text.slice(1);

// ---------- conduction ----------
export const diffusivity = m => m.k / (m.rho * m.c); // m²/s

/** Complementary error function, Abramowitz & Stegun 7.1.26 (absolute error < 1.5e-7), x ≥ 0. */
export function erfc(x) {
  const t = 1 / (1 + 0.3275911 * x);
  return t * (0.254829592 + t * (-0.284496736 + t * (1.421413741 + t * (-1.453152027 + t * 1.061405429)))) * Math.exp(-x * x);
}

/** Textbook solution for a very long bar without losses; the tests hold the cell model against it. */
export const longBar = (m, x, t, hot, cold) => (t > 0 ? cold + (hot - cold) * erfc(Math.max(0, x) / (2 * Math.sqrt(diffusivity(m) * t))) : x <= 0 ? hot : cold);

/**
 * One explicit step of a row of cells. T °C, C J/K, link[i] W/K between i and i+1, side[i] W/K to the air,
 * feed W/K from a body kept at `source` into cell 0. Splits dt so that it is always stable.
 * line.in counts the heat from the source, line.out the heat lost to the air (J).
 */
export function lineStep(line, dt) {
  const { T, C, link, side, feed, source, air } = line;
  const n = T.length;
  let most = 0;
  for (let i = 0; i < n; i++) most = Math.max(most, ((i ? link[i - 1] : feed) + (i < n - 1 ? link[i] : 0) + side[i]) / C[i]);
  const parts = Math.max(1, Math.ceil((dt * most) / 0.45));
  const h = dt / parts;
  for (let p = 0; p < parts; p++) {
    const first = feed * (source - T[0]) * h;
    line.in += first;
    let carry = first; // heat crossing from the cell before
    for (let i = 0; i < n; i++) {
      const lost = side[i] * (T[i] - air) * h;
      const on = i < n - 1 ? link[i] * (T[i] - T[i + 1]) * h : 0;
      T[i] += (carry - on - lost) / C[i];
      line.out += lost;
      carry = on;
    }
  }
  return line;
}
export const stored = (line, from) => line.T.reduce((sum, t, i) => sum + line.C[i] * (t - (Array.isArray(from) ? from[i] : from)), 0);

// The spoons: equal handles standing 12 cm out of the soup, a flat bar 10 mm × 2 mm.
export const SPOON = { soup: 90, air: 15, length: 0.12, cells: 24, area: 20e-6, rim: 0.024, h: 10, melt: 34, longest: 1200 };
export function spoonLine(id) {
  const m = material(id);
  const dx = SPOON.length / SPOON.cells;
  const fill = value => new Array(SPOON.cells).fill(value);
  const g = (m.k * SPOON.area) / dx;
  return { T: fill(SPOON.air), C: fill(m.rho * m.c * SPOON.area * dx), link: fill(g), side: fill(SPOON.h * SPOON.rim * dx), feed: 2 * g, source: SPOON.soup, air: SPOON.air, in: 0, out: 0 };
}
/** Temperature of the handle x cm above the soup. */
export function handleTemperature(line, x) {
  const at = Math.min(SPOON.cells - 1, Math.max(0, x / 100 / (SPOON.length / SPOON.cells) - 0.5));
  const i = Math.min(SPOON.cells - 2, Math.floor(at));
  return line.T[i] + (line.T[i + 1] - line.T[i]) * (at - i);
}
/** Temperature after a long time: a bar that loses heat along its side (textbook "fin", insulated tip). */
export function steadyHandle(id, x) {
  const m = Math.sqrt((SPOON.h * SPOON.rim) / (material(id).k * SPOON.area));
  const L = SPOON.length;
  return SPOON.air + (SPOON.soup - SPOON.air) * (Math.exp(m * (L - x / 100) - m * L) + Math.exp(-m * (L - x / 100) - m * L)) / (1 + Math.exp(-2 * m * L));
}
/** The three handles after a long soak, with the temperature of the end you hold. */
export const soaked = ids => ids.map(id => ({ id, end: steadyHandle(id, 12) }));

// A paw pad pressed on a plate: 12 mm of living tissue kept at 33 °C inside, then 10 mm of the plate.
export const PAW = { k: 0.37, rho: 1050, c: 3500, warm: 33, cells: 24, dx: 0.0005, plateCells: 20, plateDx: 0.0005, area: 0.001, hold: 5 };
export function touchLine(id, plate) {
  const m = material(id);
  const { cells, dx, plateCells, plateDx, area } = PAW;
  const line = { T: [], C: [], link: [], side: [], feed: (2 * PAW.k * area) / dx, source: PAW.warm, air: 0, in: 0, out: 0, id, plate };
  for (let i = 0; i < cells + plateCells; i++) {
    const skin = i < cells;
    line.T.push(skin ? PAW.warm : plate);
    line.C.push(skin ? PAW.rho * PAW.c * area * dx : m.rho * m.c * area * plateDx);
    line.link.push(i === cells - 1 ? area / (dx / 2 / PAW.k + plateDx / 2 / m.k) : skin ? (PAW.k * area) / dx : (m.k * area) / plateDx);
    line.side.push(0);
  }
  return line;
}
/** Temperature of the skin exactly where it meets the plate. */
export function skinTemperature(line) {
  const a = PAW.k / (PAW.dx / 2), b = material(line.id).k / (PAW.plateDx / 2);
  return (a * line.T[PAW.cells - 1] + b * line.T[PAW.cells]) / (a + b);
}
/** Heat that has gone from the paw into the plate (J); negative when it came the other way. */
export const heatIntoPlate = line => { let q = 0; for (let i = PAW.cells; i < line.T.length; i++) q += line.C[i] * (line.T[i] - line.plate); return q; };
/** Textbook contact temperature of two thick bodies, weighted by √(kρc). */
export function contactTemperature(id, plate) {
  const m = material(id), a = Math.sqrt(PAW.k * PAW.rho * PAW.c), b = Math.sqrt(m.k * m.rho * m.c);
  return (a * PAW.warm + b * plate) / (a + b);
}

// ---------- convection ----------
/** Density of water (kg/m³): greatest at 4 °C (Tanaka's formula, stretched here to 100 °C). */
export const waterDensity = t => 999.97495 * (1 - ((t - 3.983035) ** 2 * (t + 301.797)) / (522528.9 * (t + 69.34881)));
/** Upward acceleration (m/s²) of fluid at temperature t among fluid at `around`: warm is lighter, so it rises. */
export const waterLift = (t, around = 20) => (G * (waterDensity(around) - waterDensity(t))) / waterDensity(around);
export const airLift = (t, around = 20) => (G * (t - around)) / (around + KELVIN);

/** A box of nx × ny square cells of side d. ψ (stream function) and ω (vorticity) sit on the corners. */
export function makeFluid({ nx, ny, d, depth, fluid, nu, start, lift, dtMax }) {
  const corners = (nx + 1) * (ny + 1);
  return {
    nx, ny, d, depth, nu, lift, dtMax, cap: fluid.rho * fluid.c * d * d * depth, alpha: fluid.k / (fluid.rho * fluid.c),
    T: new Float64Array(nx * ny).fill(start), next: new Float64Array(nx * ny), b: new Float64Array(nx * ny),
    psi: new Float64Array(corners), w: new Float64Array(corners), w2: new Float64Array(corners),
  };
}
/** The longest step for which no cell can give away more heat than it holds. */
export function fluidLimit(f) {
  const { nx, ny, d, psi } = f, m = nx + 1;
  let most = 0;
  for (let j = 0; j < ny; j++) for (let i = 0; i < nx; i++) {
    const a = psi[j * m + i], b = psi[j * m + i + 1], c = psi[(j + 1) * m + i], e = psi[(j + 1) * m + i + 1];
    most = Math.max(most, Math.max(e - b, 0) + Math.max(a - c, 0) + Math.max(c - e, 0) + Math.max(b - a, 0));
  }
  return Math.min(f.dtMax, 0.9 / ((most + 4 * f.alpha) / (d * d)), (0.2 * d * d) / f.nu);
}
/** One step: carry and conduct the heat, turn the fluid by its weight differences, find the new flow. */
export function flow(f, dt) {
  const { nx, ny, d, T, next, b, psi, w, w2, alpha, nu } = f, m = nx + 1;
  const r = dt / (d * d);
  next.set(T);
  for (let j = 0; j < ny; j++) for (let i = 1; i < nx; i++) {
    const q = psi[(j + 1) * m + i] - psi[j * m + i], p = j * nx + i;
    const F = ((q > 0 ? q * T[p - 1] : q * T[p]) - alpha * (T[p] - T[p - 1])) * r;
    next[p - 1] -= F; next[p] += F;
  }
  for (let j = 1; j < ny; j++) for (let i = 0; i < nx; i++) {
    const q = psi[j * m + i] - psi[j * m + i + 1], p = j * nx + i;
    const F = ((q > 0 ? q * T[p - nx] : q * T[p]) - alpha * (T[p] - T[p - nx])) * r;
    next[p - nx] -= F; next[p] += F;
  }
  T.set(next);
  for (let p = 0; p < T.length; p++) b[p] = f.lift(T[p]);
  const wall = -2 / (d * d); // the fluid sticks to the walls
  for (let i = 1; i < nx; i++) { w[i] = wall * psi[m + i]; w[ny * m + i] = wall * psi[(ny - 1) * m + i]; }
  for (let j = 1; j < ny; j++) { w[j * m] = wall * psi[j * m + 1]; w[j * m + nx] = wall * psi[j * m + nx - 1]; }
  w2.set(w);
  for (let j = 1; j < ny; j++) for (let i = 1; i < nx; i++) {
    const n = j * m + i, u = (psi[n + m] - psi[n - m]) / (2 * d), v = (psi[n - 1] - psi[n + 1]) / (2 * d);
    const carried = u * (u > 0 ? w[n] - w[n - 1] : w[n + 1] - w[n]) + v * (v > 0 ? w[n] - w[n - m] : w[n + m] - w[n]);
    const rubbed = (w[n + 1] + w[n - 1] + w[n + m] + w[n - m] - 4 * w[n]) / (d * d);
    const turned = (b[j * nx + i] + b[(j - 1) * nx + i] - b[j * nx + i - 1] - b[(j - 1) * nx + i - 1]) / (2 * d);
    w2[n] = w[n] + dt * (nu * rubbed - carried / d + turned);
  }
  w.set(w2);
  for (let k = 0; k < 12; k++) {
    let off = 0;
    for (let j = 1; j < ny; j++) for (let i = 1; i < nx; i++) {
      const n = j * m + i, g = (psi[n + 1] + psi[n - 1] + psi[n + m] + psi[n - m] + d * d * w[n]) / 4 - psi[n];
      psi[n] += 1.6 * g;
      off = Math.max(off, Math.abs(g));
    }
    if (off < 1e-9) break;
  }
}
/** Velocity (m/s) at x, y metres from the lower left corner; the same values that carry the heat. */
export function velocityAt(f, x, y) {
  const { nx, ny, d, psi } = f, m = nx + 1;
  const gx = Math.min(nx, Math.max(0, x / d)), gy = Math.min(ny, Math.max(0, y / d));
  const i = Math.min(nx - 1, Math.floor(gx)), j = Math.min(ny - 1, Math.floor(gy)), a = gx - i, b = gy - j, n = j * m + i;
  return {
    u: ((1 - a) * (psi[n + m] - psi[n]) + a * (psi[n + m + 1] - psi[n + 1])) / d,
    v: ((1 - b) * (psi[n] - psi[n + 1]) + b * (psi[n + m] - psi[n + m + 1])) / d,
  };
}
export function boxMean(f, x0, x1, y0, y1) {
  let sum = 0, n = 0;
  for (let j = 0; j < f.ny; j++) for (let i = 0; i < f.nx; i++) {
    const x = (i + 0.5) * f.d, y = (j + 0.5) * f.d;
    if (x >= x0 && x <= x1 && y >= y0 && y <= y1) { sum += f.T[j * f.nx + i]; n++; }
  }
  return n ? sum / n : NaN;
}
export const fluidHeat = f => f.cap * f.T.reduce((a, b) => a + b, 0); // J, counted from 0 °C
export const topSpeed = f => { let v = 0; for (let j = 0; j <= f.ny; j++) for (let i = 0; i <= f.nx; i++) { const q = velocityAt(f, i * f.d, j * f.d); v = Math.max(v, Math.hypot(q.u, q.v)); } return v; };

// Water in a tube: 12 cm of water, 2.4 cm wide, and a 6 g piece of ice in the 2 cm below or above it.
export const TUBE = { nx: 8, ny: 40, d: 0.003, start: 10, power: 50, ice: 6, iceSize: 2, tall: 14, air: 20, h: 10, away: 8, bubbling: 300, longest: 720 };
const waterFrom = ice => (ice === "bottom" ? TUBE.iceSize : 0); // cm
/** Distance (cm) from the flame to the nearest face of the ice. */
export const flameGap = s => (s.ice === "bottom" ? s.lamp - TUBE.iceSize : TUBE.tall - TUBE.iceSize - s.lamp);
function tubeRun(s) {
  const f = makeFluid({ nx: TUBE.nx, ny: TUBE.ny, d: TUBE.d, depth: TUBE.nx * TUBE.d, fluid: WATER, nu: 3e-6, start: TUBE.start, lift: waterLift, dtMax: 0.05 });
  const at = (s.lamp - waterFrom(s.ice)) / 100;
  const share = Array.from({ length: f.ny }, (_, j) => Math.exp(-(((Math.min(Math.max(at, 0), 0.12) - (j + 0.5) * f.d) / 0.008) ** 2)));
  const sum = share.reduce((a, b) => a + b);
  return { kind: "tube", t: 0, f, share: share.map(q => q / sum), at: s.ice, ice: TUBE.ice, in: 0, steam: 0, out: 0, boiled: 0 };
}
function tubeStep(run, dt) {
  const { f } = run, { nx, ny, T, cap } = f;
  flow(f, dt);
  for (let j = 0; j < ny; j++) {
    const q = TUBE.power * run.share[j] * dt;
    T[j * nx] += q / cap; run.in += q;
    const g = TUBE.h * 2 * f.depth * f.d; // both sides of the glass
    for (const i of [0, nx - 1]) { const lost = g * (T[j * nx + i] - TUBE.air) * dt; T[j * nx + i] -= lost / cap; run.out += lost; }
  }
  if (run.ice > 0) {
    const row = run.at === "top" ? ny - 1 : 0, g = (WATER.k * f.d * f.depth) / (f.d / 2);
    for (let i = 0; i < nx && run.ice > 0; i++) {
      const q = Math.min(Math.max(0, g * T[row * nx + i] * dt), run.ice * LATENT);
      T[row * nx + i] -= q / cap; run.ice -= q / LATENT;
    }
    if (run.ice < 1e-6) run.ice = 0;
  }
  for (let p = 0; p < T.length; p++) if (T[p] > 100) { run.steam += (T[p] - 100) * cap; T[p] = 100; }
  run.t += dt;
  if (!run.boiled && run.steam >= TUBE.bubbling) run.boiled = run.t; // it boils once steam keeps forming
}
const rowMean = (f, j) => { let sum = 0; for (let i = 0; i < f.nx; i++) sum += f.T[j * f.nx + i]; return sum / f.nx; };
export const iceLeft = run => run.ice / TUBE.ice;
/** Temperature of the water at `cm` above the bottom of the tube. */
export const tubeTemperature = (run, cm) => rowMean(run.f, Math.min(TUBE.ny - 1, Math.max(0, Math.floor((cm - waterFrom(run.at)) / 100 / TUBE.d))));

// The room: 4 m × 2.6 m, 3 m deep. Three friends: the cat on the floor, the bear on a stool, the owl on the beam.
export const ROOM = {
  nx: 32, ny: 21, d: 0.125, depth: 3, wall: 1.5, longest: 600,
  winter: { out: 5, start: 10, power: 1500, device: 60, want: 18 },
  summer: { out: 36, start: 34, power: -1500, device: 12, want: 28 },
  spots: [
    { id: "cat", name: "Mèo", where: "sát sàn", x0: 1.9, x1: 2.5, y0: 0, y1: 0.3 },
    { id: "bear", name: "Gấu", where: "chỗ ngồi", x0: 2.6, x1: 3.3, y0: 0.5, y1: 1.2 },
    { id: "owl", name: "Cú", where: "trên xà", x0: 1.5, x1: 2.1, y0: 2.0, y1: 2.35 },
  ],
};
function roomRun(s) {
  const season = seasonOf(s);
  const f = makeFluid({ nx: ROOM.nx, ny: ROOM.ny, d: ROOM.d, depth: ROOM.depth, fluid: AIR, nu: 2e-3, start: ROOM[season].start, lift: airLift, dtMax: 0.1 });
  return { kind: "room", t: 0, f, season, height: s.device, in: 0, out: 0, power: 0, reached: 0 };
}
function roomStep(run, dt) {
  const { f, season } = run, { nx, ny, d, T, cap } = f, k = ROOM[season];
  flow(f, dt);
  const j0 = Math.min(ny - 2, Math.max(1, Math.round(run.height / d - 0.5)));
  run.power = 0;
  for (let j = j0 - 1; j <= j0 + 1; j++) for (let i = 0; i < 2; i++) {
    const p = j * nx + i;
    let q = 30 * (k.device - T[p]); // the device cannot heat air beyond its own temperature
    q = k.power > 0 ? Math.min(k.power / 6, Math.max(0, q)) : Math.max(k.power / 6, Math.min(0, q));
    T[p] += (q * dt) / cap; run.in += q * dt; run.power += q;
  }
  const g = ROOM.wall * d * f.depth;
  const leak = p => { const q = g * (T[p] - k.out) * dt; T[p] -= q / cap; run.out += q; };
  for (let j = 0; j < ny; j++) { leak(j * nx); leak(j * nx + nx - 1); }
  for (let i = 0; i < nx; i++) leak((ny - 1) * nx + i);
  run.t += dt;
  if (!run.reached && spots(run).every(q => q.ok)) run.reached = run.t;
}
export const spots = run => ROOM.spots.map(q => {
  const t = boxMean(run.f, q.x0, q.x1, q.y0, q.y1), want = ROOM[run.season].want;
  return { ...q, t, ok: run.season === "winter" ? t >= want : t <= want };
});

// ---------- radiation ----------
/** Net heat (W/m²) a surface at t sends to surroundings at t0. */
export const radiated = (eps, t, t0) => eps * SIGMA * ((t + KELVIN) ** 4 - (t0 + KELVIN) ** 4);
// a: share of sunlight absorbed. eps: how well the surface gives off (and takes in) the radiation of warm bodies.
export const SURFACES = {
  black: { name: "đen sần", a: 0.95, eps: 0.95 },
  white: { name: "trắng", a: 0.25, eps: 0.9 },
  shiny: { name: "bạc bóng", a: 0.12, eps: 0.05 },
};
export const SUN = 800; // W/m²
export const YARD = 15; // °C
// Thin black discs under glass bells, both faces free. cap: J/K per m² of disc.
export const DISC = { cap: 2400, h: 6, longest: 300 };
/** Exchange with the air: falls with the air that is left, zero in a vacuum (√ is an estimate). */
export const airExchange = share => DISC.h * Math.sqrt(Math.max(0, share));
export function discStep(disc, share, sun, dt) {
  const gain = SURFACES.black.a * sun;
  const loss = 2 * (airExchange(share) * (disc.T - YARD) + radiated(SURFACES.black.eps, disc.T, YARD));
  disc.T += ((gain - loss) * dt) / DISC.cap;
  disc.in += gain * dt; disc.out += loss * dt;
}
// Flat water bags, 2 cm of water, lying on a mat: only the upper face counts.
export const BAG = { cap: 1000 * 4180 * 0.02, h: 5, noon: 3600, night: 7200, hot: 70 };
export function bagStep(bag, sun, dt) {
  const q = SURFACES[bag.id];
  const gain = q.a * sun, loss = BAG.h * (bag.T - YARD) + radiated(q.eps, bag.T, YARD);
  bag.T += ((gain - loss) * dt) / BAG.cap;
  bag.in += gain * dt; bag.out += loss * dt;
}
export const reflected = (id, sun) => (1 - SURFACES[id].a) * sun;

// ---------- keeping heat where it is ----------
// Two 50 g pieces of ice in a warm room; one is wrapped in 2 cm of wool. Wool only adds a resistance.
export const ICE = { mass: 50, area: 0.0087, h: 15, room: 25, wool: { d: 0.02, k: 0.04 } };
/** Heat (W/K per m²) let through: from the air to the ice, with or without the blanket. */
export const iceExchange = wrapped => 1 / (1 / ICE.h + (wrapped ? ICE.wool.d / ICE.wool.k : 0));
export function iceStep(block, dt) {
  const q = Math.min(iceExchange(block.wrapped) * ICE.area * (block.mass / ICE.mass) ** (2 / 3) * ICE.room * dt, block.mass * LATENT);
  block.mass = Math.max(0, block.mass - q / LATENT);
  if (block.mass < 0.02) block.mass = 0;
  block.in += q;
  return q;
}

// Half a litre of tea in a glass, and the four things that turn the glass into a flask.
export const FLASK = {
  tea: 90, room: 20, water: 0.5, ice: 300, side: 0.0286, base: 0.0038, mouth: 0.0038, tall: 0.13, glass: 0.003, h: 6, eps: 0.9,
  gap: 0.008, silver: 0.03, cork: { d: 0.03, k: 0.045 }, table: 5, neck: 0.008, hours: 6, want: 70,
};
export const PIECES = ["stopper", "shell", "vacuum", "silver"];
export const vapour = t => 610.94 * Math.exp((17.625 * t) / (t + 243.04)); // Pa, saturated water vapour
/**
 * Heat (W) leaving the drink at temperature t, sorted by how it gets out; negative when it comes in.
 * One wall: conducted to the table, carried off by the air and the steam, radiated.
 * Two walls: what crosses the gap between them, the neck and the stopper.
 */
export function flaskFlows(p, t) {
  const K = FLASK, t0 = K.room;
  let cond = 0, conv = 0, rad = 0, outer;
  if (p.stopper) cond += (K.mouth * (t - t0)) / (K.cork.d / K.cork.k + 1 / 12);
  else {
    conv += K.mouth * (K.h * (t - t0) + 0.0165 * K.h * (vapour(t) - 0.6 * vapour(t0)));
    rad += K.mouth * radiated(0.95, t, t0);
  }
  const outside = ts => K.h * (ts - t0) + radiated(K.eps, ts, t0);
  const solve = through => { // the outer surface settles where it passes on just what it gets
    let lo = Math.min(t, t0), hi = Math.max(t, t0);
    for (let i = 0; i < 40; i++) { const mid = (lo + hi) / 2; if (through(mid) > outside(mid)) lo = mid; else hi = mid; }
    return (lo + hi) / 2;
  };
  if (!p.shell) {
    outer = solve(ts => (t - ts) / K.glass); // glass: k = 1 W/(m·K)
    conv += K.side * K.h * (outer - t0);
    rad += K.side * radiated(K.eps, outer, t0);
    cond += K.base * K.table * (t - t0);
  } else {
    const A = K.side + K.base, e = p.silver ? K.silver : K.eps, eff = 1 / (2 / e - 1);
    const still = p.vacuum ? 0 : AIR.k / K.gap;
    // air in a narrow gap only starts to roll when the difference is large enough
    const roll = ts => { const Ra = (G * Math.abs(t - ts) * K.gap ** 3) / (((t + ts) / 2 + KELVIN) * 1.8e-5 * 2.5e-5); return Math.max(1, 0.42 * Ra ** 0.25 * (K.tall / K.gap) ** -0.3) - 1; };
    outer = solve(ts => still * (1 + roll(ts)) * (t - ts) + radiated(eff, t, ts));
    cond += A * still * (t - outer) + K.neck * (t - t0);
    conv += A * still * roll(outer) * (t - outer);
    rad += A * radiated(eff, t, outer);
  }
  return { cond, conv, rad, total: cond + conv + rad, outer };
}
export function flaskStep(run, dt) {
  const f = flaskFlows(run.parts, run.T), cap = FLASK.water * WATER.c;
  let q = f.total * dt;
  if (run.filling === "ice" && run.ice > 0) {
    q = Math.max(q, -run.ice * LATENT);
    run.ice = Math.max(0, run.ice + Math.min(0, q) / LATENT);
    if (run.ice < 1e-6) run.ice = 0;
  } else run.T -= q / (run.filling === "ice" ? FLASK.ice * 4.18 : cap);
  run.lost += q; run.t += dt; run.flows = f;
}

// ---------- jobs ----------
export const JOBS = [
  { id: "spoons", n: 1, title: "Ba chiếc thìa", parts: 2 },
  { id: "touch", n: 2, title: "Thép lạnh hơn gỗ?", parts: 2 },
  { id: "tube", n: 3, title: "Đun từ phía trên", parts: 2 },
  { id: "room", n: 4, title: "Sưởi ấm, làm mát", parts: 2 },
  { id: "sun", n: 5, title: "Qua khoảng trống", parts: 3 },
  { id: "keep", n: 6, title: "Chăn và phích", parts: 2 },
];
export const jobOf = id => JOBS.find(j => j.id === id) ?? JOBS[0];
export const PART_KEYS = JOBS.flatMap(j => Array.from({ length: j.parts }, (_, i) => `${j.n}.${i + 1}`));
export const LETTERS = ["a", "b", "c"];
/** The questions. `right` is checked against the model in the tests. */
export const ASK = {
  1.1: { text: "Ba chiếc thìa cùng cỡ, mỗi cán gắn một cục bơ. Nhúng cả ba vào nồi súp 90 °C, cục bơ nào rơi trước?", options: ["Thìa đồng", "Thìa thép", "Thìa gỗ"], right: "a" },
  2.1: { text: "Tấm thép và tấm gỗ nằm ngoài hiên cả đêm, trời 10 °C. Tấm nào lạnh hơn?", options: ["Tấm thép", "Tấm gỗ", "Lạnh như nhau"], right: "c" },
  2.2: { text: "Trưa hè, hai tấm nằm trong nhà kho nóng 50 °C từ sáng, nhiệt kế đo đều 50 °C. Chạm tấm nào thấy nóng hơn?", options: ["Tấm thép", "Tấm gỗ", "Như nhau"], right: "a" },
  3.1: { text: "Lưới thép giữ cục đá ở đáy ống. Đun phía trên tới khi nước ở đó sôi. Lúc ấy cục đá ở đáy thế nào?", options: ["Đã tan hết", "Tan khoảng nửa", "Gần như nguyên"], right: "c" },
  4.1: { text: "Đêm đông, phòng 10 °C. Đặt máy sưởi ở đâu thì cả phòng ấm: Mèo dưới sàn, Gấu trên ghế, Cú trên xà?", options: ["Sát sàn", "Giữa tường", "Sát trần"], right: "a" },
  4.2: { text: "Trưa hè, phòng 34 °C. Còn máy lạnh thì đặt ở đâu để cả ba bạn đều mát?", options: ["Sát sàn", "Giữa tường", "Sát trần"], right: "c" },
  5.1: { text: "Em sắp hút hết không khí trong chuông bên phải rồi cho nắng chiếu vào hai đĩa đen. So với đĩa kia, đĩa trong chân không thế nào?", options: ["Không nóng lên", "Nóng ít hơn", "Nóng không kém"], right: "c" },
  5.2: { text: "Phơi ba túi nước như nhau dưới nắng một giờ. Túi nào nóng nhất?", options: ["Đen sần", "Trắng", "Bạc bóng"], right: "a" },
  5.3: { text: "Trời tối, ba túi đều chứa nước 70 °C. Sau 2 giờ, túi nào còn nóng nhất?", options: ["Đen sần", "Trắng", "Bạc bóng"], right: "c" },
  6.1: { text: "Hai cục đá như nhau trong phòng 25 °C. Em quấn chăn len cho một cục. Cục nào tan hết trước?", options: ["Cục quấn chăn", "Cục để trần", "Cùng lúc"], right: "b" },
  6.2: { text: "Phích có hai lớp vỏ, khe giữa là chân không. Nhiệt của trà còn đi qua khe ấy bằng cách nào?", options: ["Dẫn nhiệt", "Đối lưu", "Bức xạ nhiệt"], right: "c" },
};
export const SPOONS_HELD = ["aluminium", "steel", "glass"]; // the spoons of part 1.2

export const RANGE = {
  bead: { min: 3, max: 10, step: 1 }, // cm above the soup
  plate: { min: 0, max: 60, step: 1 }, // °C
  lamp: { min: 1, max: 13, step: 1 }, // cm above the bottom of the tube
  device: { min: 0.2, max: 2.4, step: 0.1 }, // m above the floor
  air: { min: 0, max: 100, step: 5 }, // % left in the right bell
};
export const snap = (v, { min, max, step }) => { const x = min + Math.round((Math.min(max, Math.max(min, v)) - min) / step) * step; return Number(Math.min(max, x).toFixed(2)); };

export const initialState = () => ({
  job: "spoons", part: 1, guess: "none", done: "",
  spoonA: "copper", spoonB: "steel", spoonC: "wood", bead: 8,
  plateA: "steel", plateB: "wood", plate: 10,
  lamp: 12, ice: "bottom",
  device: 1.3,
  air: 100, shade: true,
  wrap: 0,
  stopper: false, shell: false, vacuum: false, silver: false, filling: "tea",
});

export const partKey = s => `${jobOf(s.job).n}.${s.part}`;
export const isDone = (s, key = partKey(s)) => s.done.split(" ").includes(key);
export function markDone(s, key = partKey(s)) {
  if (isDone(s, key)) return false;
  s.done = PART_KEYS.filter(k => k === key || isDone(s, k)).join(" ");
  return true;
}
/** Still waiting for a guess: nothing may start and nothing may be shown. */
export const locked = s => !!ASK[partKey(s)] && s.guess === "none" && !isDone(s);
export const guessRight = s => s.guess !== "none" && s.guess === ASK[partKey(s)]?.right;
export const seasonOf = s => (s.part === 2 ? "summer" : "winter");
export const nextPart = s => { const i = PART_KEYS.indexOf(partKey(s)); const k = PART_KEYS[i + 1]; return k ? { job: JOBS[Number(k[0]) - 1].id, part: Number(k[2]) } : null; };

/** Go to a part and lay out its things for a fair start. */
export function startPart(s, job, part) {
  const j = jobOf(job), base = initialState();
  s.job = j.id;
  s.part = Math.min(j.parts, Math.max(1, Math.round(part) || 1));
  s.guess = "none";
  for (const key of Object.keys(base)) if (!["job", "part", "guess", "done"].includes(key)) s[key] = base[key];
  if (partKey(s) === "2.2") s.plate = 50;
  return s;
}
/** Which settings may be changed by hand now: a few belong to the task, the rest open once it is solved. */
export function canSet(s, key) {
  if (locked(s)) return false;
  const k = partKey(s), task = { 3.2: ["lamp", "ice"], 4.1: ["device"], 4.2: ["device"], 5.1: ["air"], 6.2: PIECES }[k] ?? [];
  const more = {
    1.1: ["spoonA", "spoonB", "spoonC", "bead"], 2.1: ["plateA", "plateB", "plate"], 2.2: ["plateA", "plateB", "plate"], 3.1: ["lamp", "ice"], 6.2: ["filling"],
  }[k] ?? [];
  return task.includes(key) || (isDone(s) && more.includes(key));
}
/** Are the things still those the question was about? Then its answer can be marked. */
export function asked(s) {
  const first = startPart({ ...s }, s.job, s.part), open = ["device", "air", "shade", "wrap", ...PIECES];
  return Object.keys(first).every(k => ["job", "part", "guess", "done"].includes(k) || open.includes(k) || first[k] === s[k]);
}
export const spoonIds = s => (partKey(s) === "1.2" ? SPOONS_HELD : [s.spoonA, s.spoonB, s.spoonC]);
/** Put a piece on or take it off. The vacuum and the silver need the second wall. */
export function setPiece(s, key, on) {
  s[key] = on;
  if (key === "shell" && !on) s.vacuum = s.silver = false;
  if ((key === "vacuum" || key === "silver") && on) s.shell = true;
}

/** Host state is untrusted: keep known values only and lay the part out again where it matters. */
export function sanitize(incoming, base) {
  const s = { ...base };
  if (!incoming || typeof incoming !== "object") return s;
  const pick = (key, list) => { if (list.includes(incoming[key])) s[key] = incoming[key]; };
  pick("job", JOBS.map(j => j.id));
  pick("part", Array.from({ length: jobOf(s.job).parts }, (_, i) => i + 1));
  if (partKey(s) === "2.2") s.plate = 50;
  pick("guess", ["none", ...LETTERS]);
  if (!ASK[partKey(s)]) s.guess = "none";
  if (typeof incoming.done === "string") { const parts = incoming.done.slice(0, 200).split(" "); s.done = PART_KEYS.filter(k => parts.includes(k)).join(" "); }
  const ids = MATERIALS.map(m => m.id);
  for (const key of ["spoonA", "spoonB", "spoonC", "plateA", "plateB"]) pick(key, ids);
  pick("ice", ["bottom", "top"]);
  pick("filling", ["tea", "ice"]);
  for (const key of Object.keys(RANGE)) if (typeof incoming[key] === "number" && Number.isFinite(incoming[key])) s[key] = snap(incoming[key], RANGE[key]);
  for (const key of PIECES) if (typeof incoming[key] === "boolean") s[key] = incoming[key];
  if (!s.shell) s.vacuum = s.silver = false;
  // what the part keeps fixed for a fair test goes back to its place, and no experiment is under way
  const fresh = startPart({ ...s }, s.job, s.part);
  for (const key of Object.keys(fresh)) if (!["job", "part", "guess", "done"].includes(key) && !canSet(s, key)) s[key] = fresh[key];
  return s;
}

// ---------- experiments ----------
/** How much faster than real each experiment is shown. */
export const speedOf = s => ({ spoons: 25, touch: 1, tube: 20, room: 40, sun: [25, 400, 800][s.part - 1], keep: [900, 2400][s.part - 1] })[s.job] ?? 1;

export function newRun(s) {
  const run = layOut(s);
  return run && Object.assign(run, { speed: speedOf(s), over: false });
}
function layOut(s) {
  const k = partKey(s);
  if (s.job === "spoons") {
    const ids = spoonIds(s);
    return { kind: "spoons", t: 0, ids, bead: s.bead, lines: ids.map(spoonLine), fell: ids.map(() => 0), calm: ids.map(() => ({ t: 0, T: SPOON.air })) };
  }
  if (s.job === "tube") return tubeRun(s);
  if (s.job === "room") return roomRun(s);
  if (k === "5.1") return { kind: "bells", t: 0, share: [1, s.air / 100], discs: [{ T: YARD, in: 0, out: 0 }, { T: YARD, in: 0, out: 0 }] };
  if (s.job === "sun") { const night = s.part === 3; return { kind: "bags", night, t: 0, bags: Object.keys(SURFACES).map(id => ({ id, T: night ? BAG.hot : YARD, in: 0, out: 0 })) }; }
  if (k === "6.1") return { kind: "blocks", t: 0, blocks: [1, 2].map(i => ({ wrapped: s.wrap === i, mass: ICE.mass, in: 0, gone: 0 })) };
  if (k === "6.2") {
    const parts = Object.fromEntries(PIECES.map(key => [key, s[key]])), T = s.filling === "ice" ? 0 : FLASK.tea;
    return { kind: "flask", t: 0, parts, filling: s.filling, T, ice: s.filling === "ice" ? FLASK.ice : 0, lost: 0, first: flaskFlows(parts, T), flows: flaskFlows(parts, T) };
  }
  return null;
}

/** Let `dt` seconds of the experiment pass. Returns true at the moment its result is known. */
export function advance(run, dt) {
  if (run.over) return false;
  if (run.kind === "spoons") {
    const from = run.t;
    run.t += dt;
    run.lines.forEach((line, i) => {
      const before = handleTemperature(line, run.bead);
      lineStep(line, dt);
      const T = handleTemperature(line, run.bead);
      if (!run.fell[i] && T >= SPOON.melt) run.fell[i] = from + (dt * (SPOON.melt - before)) / (T - before);
      if (run.t - run.calm[i].t >= 60) { run.calm[i] = { t: run.t, T, still: Math.abs(T - run.calm[i].T) < 0.03 }; }
    });
    return (run.over = run.t >= SPOON.longest || (run.t > 180 && run.fell.every((t, i) => t || run.calm[i].still)));
  }
  if (run.kind === "tube" || run.kind === "room") {
    for (let left = dt; left > 1e-9; ) { const h = Math.min(left, fluidLimit(run.f)); (run.kind === "tube" ? tubeStep : roomStep)(run, h); left -= h; }
    return (run.over = run.kind === "tube" ? run.ice === 0 || run.boiled > 0 || run.t >= TUBE.longest : run.reached > 0 || run.t >= ROOM.longest);
  }
  const small = Math.min(dt, { bells: DISC.longest, bags: run.night ? BAG.night : BAG.noon, blocks: Infinity, flask: FLASK.hours * 3600 }[run.kind] - run.t);
  const parts = Math.max(1, Math.ceil(small / { bells: 1, bags: 20, blocks: 60, flask: 20 }[run.kind]));
  for (let i = 0; i < parts; i++) {
    const h = small / parts;
    if (run.kind === "bells") run.discs.forEach((d, j) => discStep(d, run.share[j], SUN, h));
    else if (run.kind === "bags") run.bags.forEach(b => bagStep(b, run.night ? 0 : SUN, h));
    else if (run.kind === "blocks") { if (run.blocks.some(b => b.mass === 0)) break; run.blocks.forEach(b => { iceStep(b, h); if (!b.mass) b.gone = run.t + h; }); }
    if (run.kind === "flask") flaskStep(run, h); else run.t += h;
  }
  if (run.kind === "bells") run.over = run.t >= DISC.longest - 1e-6;
  if (run.kind === "bags") run.over = run.t >= (run.night ? BAG.night : BAG.noon) - 1e-6;
  if (run.kind === "blocks") run.over = run.blocks.some(b => b.mass === 0);
  if (run.kind === "flask") run.over = run.t >= FLASK.hours * 3600 - 1e-6;
  return run.over;
}
export const finish = run => { for (let i = 0; i < 200000 && !advance(run, run.speed / 20); i++); return run; };

/** Durations as short as possible, but two that differ never get the same words. */
function apart(times) {
  const words = times.map(duration);
  return words.map((w, i) => (words.some((v, j) => v === w && j !== i && Math.abs(times[i] - times[j]) > 1e-9) && times[i] < 60 ? `${num(times[i], 1)} giây` : w));
}
const names = list => [...new Set(list)].join(", ");

/** What a finished experiment showed: is the job met, and the words for it. */
export function verdict(s, run) {
  const k = partKey(s);
  if (run.kind === "spoons") {
    const all = run.ids.map((id, i) => ({ ...material(id), t: run.fell[i], T: handleTemperature(run.lines[i], run.bead) }));
    const fell = all.filter(o => o.t).sort((a, b) => a.t - b.t), kept = all.filter(o => !o.t), when = apart(fell.map(o => o.t));
    const a = fell.length ? `Bơ rơi ở thìa ${names(fell.map((o, i) => `${o.name} sau ${when[i]}`))}.` : "Không cục bơ nào rơi.";
    const b = kept.length ? ` Trên cán ${names(kept.map(o => o.name))}, chỗ gắn bơ chỉ ${deg(Math.max(...kept.map(o => o.T)))}.` : "";
    const metals = all.filter(o => o.metal), others = all.filter(o => !o.metal);
    const why = (metals.length ? " Kim loại dẫn nhiệt tốt nhờ electron tự do." : "") + (others.length ? ` ${upper(names(others.map(o => o.name)))} dẫn nhiệt kém.` : "");
    return { met: k === "1.1" && fell.length > 0 && kept.length > 0, tone: "good", text: a + b + why };
  }
  if (run.kind === "tube") {
    const left = iceLeft(run), gap = flameGap({ lamp: s.lamp, ice: run.at }), far = gap >= TUBE.away;
    const near = gap > 0 ? `chỉ cách đá ${num(gap)} cm` : "ở ngay cạnh đá";
    if (k === "3.1" && !isDone(s)) return { met: run.boiled > 0 && left > 0.75, tone: "good", text: `Nước phía trên sôi sau ${duration(run.t)} mà đá còn ${num(left * 100)} %. Nước nóng nhẹ hơn nên nằm yên ở trên, không có dòng đối lưu; bản thân nước lại dẫn nhiệt kém.` };
    if (run.ice === 0) {
      const t = `Đá tan hết sau ${duration(run.t)}.`;
      if (k === "3.2" && !far) return { met: false, tone: "try", text: `${t} Nhưng ngọn lửa ${near}. Để lửa cách đá ít nhất ${TUBE.away} cm rồi thử lại.` };
      if (!far) return { met: false, tone: "good", text: `${t} Lần này ngọn lửa ${near}.` };
      return { met: k === "3.2", tone: "good", text: `${t} Nước cạnh ngọn lửa nóng lên, nhẹ hơn nên đi lên; nước lạnh nặng hơn chìm xuống. Đó là dòng đối lưu, nó mang nhiệt tới cục đá.` };
    }
    return { met: false, tone: "try", text: `Nước phía trên sôi rồi mà đá vẫn còn ${num(left * 100)} %. Nước nóng nhẹ hơn nên không đi xuống. Đổi chỗ đèn hoặc cục đá thử xem.` };
  }
  if (run.kind === "room") {
    const [cat, , owl] = spots(run), warm = run.season === "winter", want = ROOM[run.season].want;
    if (run.reached) return { met: true, tone: "good", text: warm
      ? `Cả phòng từ ${want} °C trở lên sau ${duration(run.reached)}. Không khí được sưởi nhẹ hơn nên bay lên, không khí lạnh chìm xuống chỗ máy rồi lại được sưởi: dòng đối lưu.`
      : `Cả phòng từ ${want} °C trở xuống sau ${duration(run.reached)}. Không khí lạnh nặng hơn nên chìm xuống, không khí nóng bị đẩy lên chỗ máy rồi được làm lạnh: dòng đối lưu.` };
    return { met: false, tone: "try", text: warm
      ? `Sau ${duration(run.t)}: trên xà ${deg(owl.t)}, dưới sàn vẫn ${deg(cat.t)}. Không khí nóng nhẹ hơn, nằm lại phía trên máy. Kéo máy sưởi xuống thấp hơn xem.`
      : `Sau ${duration(run.t)}: dưới sàn ${deg(cat.t)}, trên xà vẫn ${deg(owl.t)}. Không khí lạnh nặng hơn, nằm lại phía dưới máy. Kéo máy lạnh lên cao hơn xem.` };
  }
  if (run.kind === "bells") {
    const [a, b] = run.discs.map(d => d.T), empty = run.share[1] === 0;
    if (empty) return { met: true, tone: "good", text: `Đĩa trong chân không lên ${deg(b)}, đĩa kia ${deg(a)} vì còn bị không khí làm nguội. Bức xạ nhiệt không cần môi trường: nắng tới Trái Đất cũng qua chân không.` };
    return { met: false, tone: "try", text: `Trong chuông phải còn ${num(run.share[1] * 100)} % không khí, chưa trả lời được câu hỏi. Che ô lại, hút hết không khí rồi thử lần nữa.` };
  }
  if (run.kind === "bags") {
    const [black, white, shiny] = run.bags.map(b => deg(b.T));
    return { met: true, tone: "good", text: run.night
      ? `Bạc bóng còn ${shiny}; đen ${black}, trắng ${white}. Mặt bóng phát ra ít bức xạ nhiệt nên giữ nhiệt lâu. Mặt đen hấp thụ tốt thì cũng phát xạ tốt.`
      : `Đen sần ${black}, trắng ${white}, bạc bóng ${shiny}. Mặt đen, sần hấp thụ gần hết bức xạ của nắng; mặt trắng và mặt bóng phản xạ phần lớn.` };
  }
  if (run.kind === "blocks") {
    const kept = run.blocks.find(b => b.mass > 0);
    return { met: true, tone: "good", text: `Cục để trần tan hết sau ${duration(run.t)}, cục quấn chăn còn ${num(100 * (kept?.mass ?? 0) / ICE.mass)} %. Chăn không tạo ra nhiệt: nó làm nhiệt truyền chậm lại, giữ ấm cho người và giữ lạnh cho đá.` };
  }
  if (run.filling === "ice") {
    const left = (100 * run.ice) / FLASK.ice;
    return { met: false, tone: "good", text: run.ice > 0
      ? `Sau 6 giờ đá còn ${num(left)} %. Lần này nhiệt đi từ phòng vào trong. ${PIECES.every(p => run.parts[p]) ? "Phích làm nhiệt truyền chậm theo cả hai chiều, nên giữ được cả nóng lẫn lạnh." : "Lắp đủ bốn món xem đá còn được bao nhiêu."}`
      : `Chưa tới 6 giờ đá đã tan hết, nước lên ${deg(run.T)}: nhiệt từ phòng đi vào quá nhanh. Lắp đủ bốn món rồi thử lại.` };
  }
  const won = run.T >= FLASK.want;
  if (won) return { met: true, tone: "good", text: `Trà còn ${deg(run.T)} sau 6 giờ! Chân không chặn dẫn nhiệt và đối lưu, lớp bạc phản xạ bức xạ nhiệt, nút giữ hơi nóng. Nhiệt vẫn rò chậm qua cổ và nút.` };
  const { stopper, shell, vacuum, silver } = run.parts;
  const tip = !stopper ? "Miệng để hở: hơi nóng bay đi. Cần chặn miệng trước." : !shell ? "Vỏ chỉ có một lớp, không khí bên ngoài lấy nhiệt đi." : !silver ? "Qua khe, bức xạ nhiệt đi thẳng ra lớp vỏ ngoài." : !vacuum ? "Không khí trong khe vẫn truyền nhiệt." : "";
  return { met: false, tone: "try", text: `Sau 6 giờ trà chỉ còn ${deg(run.T)}. ${tip} Em chặn thêm đường nào nữa?` };
}

// ---------- the paw and the thermometer ----------
/** One touch of PAW.hold seconds: what the skin ends at, and the heat that left the paw (J). */
export function touch(id, plate) {
  const line = lineStep(touchLine(id, plate), PAW.hold);
  return { id, skin: skinTemperature(line), heat: heatIntoPlate(line) };
}
export const plateIds = s => [s.plateA, s.plateB];
/** seen.skin[i], seen.read[i]: results of touching and of measuring plate i (undefined until done). */
export const touchReady = (s, seen) => [0, 1].every(i => seen.skin[i]) && (s.plate !== 10 || isDone(s) || [0, 1].every(i => seen.read[i] !== undefined));
export function touchVerdict(s, seen) {
  const [a, b] = plateIds(s).map((id, i) => ({ name: material(id).name, skin: seen.skin[i].skin, heat: seen.skin[i].heat }));
  const both = `Cả hai tấm đều ${deg(s.plate)}`;
  if (Math.abs(s.plate - PAW.warm) < 1.5) return { met: false, tone: "good", text: `${both}, ${s.plate === PAW.warm ? "đúng" : "gần"} bằng nhiệt độ da tay. Hầu như không có nhiệt truyền, nên tay không thấy nóng cũng không thấy lạnh.` };
  const cold = s.plate < PAW.warm, feel = cold ? "lạnh" : "nóng";
  if (Math.abs(a.skin - b.skin) < 1) return { met: false, tone: "good", text: `${both}. Da ở chỗ chạm: ${a.name} ${deg(a.skin)}, ${b.name} ${deg(b.skin)}. Hai tấm lấy nhiệt nhanh gần như nhau nên tay thấy ${feel} gần như nhau.`.replace("lấy nhiệt", cold ? "lấy nhiệt" : "truyền nhiệt") };
  const [more, less] = Math.abs(a.heat) > Math.abs(b.heat) ? [a, b] : [b, a];
  return { met: true, tone: "good", text: cold
    ? `${both}! ${upper(more.name)} dẫn nhiệt tốt hơn ${less.name} nên lấy nhiệt của tay nhanh hơn, vì thế tay thấy lạnh hơn. Không có “cái lạnh” chảy vào tay, chỉ có nhiệt từ tay chảy ra.`
    : `${both}, nhưng ${more.name} dẫn nhiệt tốt hơn nên truyền nhiệt vào tay nhanh hơn: da lên ${deg(more.skin)}, còn chạm ${less.name} chỉ ${deg(less.skin)}.${s.plate >= 45 ? " Đồ vật nóng thế này, nhất là kim loại, có thể làm bỏng tay." : ""}` };
}

/** The bear is handed a spoon: the coolest end is the one to choose. */
export function offerSpoon(id) {
  const ends = soaked(SPOONS_HELD), coolest = ends.reduce((a, b) => (b.end < a.end ? b : a)), mine = ends.find(e => e.id === id) ?? ends[0];
  const met = mine.id === coolest.id, m = material(mine.id);
  const rest = ends.filter(e => e.id !== mine.id).map(e => `${material(e.id).name} ${deg(e.end)}`).join(", ");
  return { met, end: mine.end, tone: met ? "good" : "try", text: met
    ? `Cán ${m.name} chỉ ${deg(mine.end)}, còn ${rest}. Thủy tinh cứng và trơn như kim loại nhưng không có electron tự do để dẫn nhiệt, nên dẫn nhiệt kém.`
    : mine.end > 45 ? `Ái, nóng! Đầu cán ${m.name} tới ${deg(mine.end)}. Kim loại dẫn nhiệt dọc cán lên tận tay. Đưa chiếc khác cho Gấu đi.` : `Cầm được, nhưng đầu cán ${m.name} đã ấm ${deg(mine.end)}. Vẫn còn một chiếc mát hơn.` };
}
