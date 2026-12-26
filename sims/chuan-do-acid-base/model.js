// Titration of a monoprotic acid (HCl or CH₃COOH) in the flask with NaOH from the burette, at 25 °C.
// Pure logic, no DOM.
//
// pH comes from the exact charge balance  [H⁺] + [Na⁺] = [OH⁻] + [A⁻]  with
//   [Na⁺] = C_b·V_b / V,   [A⁻] = α·C_a·V_a / V,   α = K_a / (K_a + [H⁺])  (α = 1 for the strong acid),
// solved for [H⁺] by bisection. No approximation is switched on or off along the curve, so the same
// function gives the start, the buffer region, the equivalence point and the excess-base branch.
// Activity coefficients are taken as 1 and the volumes as additive, as in the textbook.

export const KW = 1e-14; // (mol/L)², 25 °C
export const KA_ACETIC = 1.75e-5; // CH₃COOH, 25 °C
export const DROP = 0.05; // mL, one drop from the burette (20 drops per mL)
export const BURETTE = 50; // mL
export const TOLERANCE = 0.05; // mL: stopping this close to the equivalence volume counts as a hit
export const ACCURATE = 0.01; // relative error of the concentration accepted by the missions
export const SAMPLES = 30; // numbered mystery samples

const clamp = (v, lo, hi) => Math.min(hi, Math.max(lo, v));

export const ACIDS = {
  strong: { formula: "HCl", salt: "NaCl", ka: Infinity },
  weak: { formula: "CH₃COOH", salt: "CH₃COONa", ka: KA_ACETIC },
};

// Colour-change ranges (pH) commonly given for these indicators; colours are [r, g, b] below `lo` and above `hi`.
export const INDICATORS = {
  phenolphthalein: { name: "Phenolphthalein", lo: 8.2, hi: 10, colors: [[240, 246, 255], [233, 64, 150]], names: ["không màu", "hồng nhạt", "hồng"] },
  methylOrange: { name: "Methyl da cam", lo: 3.1, hi: 4.4, colors: [[226, 48, 48], [250, 204, 40]], names: ["đỏ", "da cam", "vàng"] },
  litmus: { name: "Quỳ tím", lo: 6, hi: 8, colors: [[222, 58, 70], [52, 92, 210]], names: ["đỏ", "tím", "xanh"] },
};
export const INDICATOR_ORDER = Object.keys(INDICATORS);
export const WATER = [240, 246, 255]; // a colourless solution

export const RANGE = { ca: [0.05, 0.15], va: [10, 25], cb: [0.1, 0.2] };
export const GUESSES = ["none", "below", "equal", "above"];

/** True concentration (mol/L) of a numbered mystery sample: fixed for the number, so a class can compare results. */
export function sampleConcentration(n, acid = "strong") {
  const k = clamp(Math.round(Number.isFinite(n) ? n : 1), 1, SAMPLES) + (acid === "weak" ? SAMPLES : 0);
  return Math.round((0.055 + 0.0005 * ((37 * k * k + 61 * k + 32) % 181)) * 1e4) / 1e4;
}

export const initialState = () => ({
  mission: "strong",
  guess: "none", // predicted pH at the equivalence point, against 7
  source: "mystery", // "mystery": ca is hidden until the end; "known": the learner sets ca
  sample: 1,
  acid: "strong",
  ca: 0.12, // mol/L, acid in the flask (for a mystery sample: sampleConcentration(sample, acid))
  va: 20, // mL of acid
  cb: 0.1, // mol/L, NaOH in the burette
  indicator: "none", // what has been dropped into the flask
  tap: 0, // stopcock opening, 0 closed – 1 fully open
  stirrer: false,
  meter: true, // pH meter on: live reading and curve
  showCurve: false, // known sample only: draw the theoretical curve beforehand
  added: 0, // mL of NaOH run in so far
  ended: false, // the learner has declared the end point
});

export const acidOf = s => ACIDS[s.acid] ?? ACIDS.strong;
export const indicatorOf = s => INDICATORS[s.indicator] ?? INDICATORS.phenolphthalein;
/** mL of titrant added, whatever the state says. */
export const titrant = s => clamp(s.added, 0, BURETTE);
/** Is the concentration still a secret? */
export const secret = s => s.source !== "known" && !s.ended;

/** C₁V₁ = C₂V₂: volume of base (mL) that exactly neutralises the acid. */
export const equivalenceVolume = s => (s.ca * s.va) / s.cb;

/** pH in the flask after vb mL of base. */
export function pHAt(s, vb) {
  const total = s.va + vb;
  const acid = (s.ca * s.va) / total; // analytical concentration of the acid, mol/L
  const sodium = (s.cb * vb) / total;
  const ka = acidOf(s).ka;
  // charge imbalance, rising with [H⁺]; its zero is the answer
  const f = h => h + sodium - KW / h - (ka === Infinity ? acid : (acid * ka) / (ka + h));
  let lo = -1; // pH bounds
  let hi = 15;
  for (let i = 0; i < 60; i++) {
    const mid = (lo + hi) / 2;
    if (f(10 ** -mid) > 0) lo = mid; // too much H⁺: the pH is higher
    else hi = mid;
  }
  return (lo + hi) / 2;
}

/** The same charge balance solved the other way: volume of base (mL) at which the flask has this pH (0 if it starts above it). */
export function volumeAt(s, pHValue) {
  const h = 10 ** -pHValue;
  const oh = KW / h;
  const ka = acidOf(s).ka;
  const alpha = ka === Infinity ? 1 : ka / (ka + h);
  const room = s.cb + h - oh; // ≤ 0: more alkaline than the titrant itself, never reached
  return room > 0 ? Math.max(0, (s.va * (alpha * s.ca - h + oh)) / room) : Infinity;
}

export const pH = s => pHAt(s, titrant(s));
/** Signed distance from the equivalence point (mL); positive = overshot. */
export const error = s => titrant(s) - equivalenceVolume(s);
// The extra 0.001 mL is far below what a burette shows; it only covers samples whose equivalence volume
// falls a hair after a drop, where the first coloured drop comes 0.0505 mL late.
export const onTarget = s => Math.abs(error(s)) <= TOLERANCE + 1e-3;

/** What the learner works out from the burette reading: C_acid = C_NaOH · V_NaOH / V_acid (mol/L). */
export const foundConcentration = s => (s.cb * titrant(s)) / s.va;
/** Relative error of that result against the true concentration; positive = too high. */
export const relativeError = s => foundConcentration(s) / s.ca - 1;
/** Good enough for a mission: within 1 %, or within one drop where one drop is more than 1 %. */
export const accurate = s => onTarget(s) || Math.abs(relativeError(s)) <= ACCURATE + 1e-9;

/** Run in `volume` mL more base. Returns the volume actually added. */
export function addTitrant(s, volume) {
  if (s.ended || !(volume > 0)) return 0;
  const before = titrant(s);
  s.added = Math.round(Math.min(BURETTE, before + volume) * 100) / 100; // stay on the 0.01 mL grid
  return s.added - before;
}

/** Back to a full burette and a fresh flask. */
export function restart(s) {
  s.added = 0;
  s.ended = false;
  return s;
}

/** A fresh flask of the same sample: no base and no indicator in it yet, tap closed, burette full. */
export function newFlask(s) {
  restart(s);
  s.tap = 0;
  s.indicator = "none";
  return s;
}

/** Put the acid the state describes into the flask: a mystery sample brings its own concentration. */
export function loadSample(s) {
  if (s.source !== "known") s.ca = sampleConcentration(s.sample, s.acid);
  return newFlask(s);
}

/** Declare the end point. The numbers are what the `titration-ended` result reports. */
export function endTitration(s) {
  s.ended = true;
  s.tap = 0;
  return { volumeAdded: titrant(s), pH: pH(s), equivalenceVolume: equivalenceVolume(s), error: error(s) };
}

/**
 * Colour of an indicator at a pH: `t` is 0 below the range, 1 above it and in between inside,
 * `name` the Vietnamese colour name, `rgb` the blended colour.
 */
export function indicatorColor(id, pHValue) {
  const ind = INDICATORS[id] ?? INDICATORS.phenolphthalein;
  const t = clamp((pHValue - ind.lo) / (ind.hi - ind.lo), 0, 1);
  return {
    t,
    name: ind.names[t <= 0 ? 0 : t >= 1 ? 2 : 1],
    rgb: ind.colors[0].map((c, k) => Math.round(c + (ind.colors[1][k] - c) * t)),
  };
}

/** Colour of the solution holding vb mL of base. Without an indicator it stays colourless whatever the pH. */
export function solutionColor(s, vb) {
  if (!INDICATOR_ORDER.includes(s.indicator)) return { t: 0, name: "không màu", rgb: WATER };
  return indicatorColor(s.indicator, pHAt(s, vb));
}

// ---------- the tap ----------
export const TAP_CLOSED = 0.07; // below this the stopcock is shut
export const TAP_STREAM = 0.6; // from here the drops run together
export const tapZone = tap => (!(tap >= TAP_CLOSED) ? "closed" : tap < TAP_STREAM ? "drip" : "stream");

/** Flow (mL/s) for a stopcock opening: 0.8–6 drops a second, then a stream of 0.8–4 mL/s. */
export function flowRate(tap) {
  const zone = tapZone(tap);
  if (zone === "closed") return 0;
  if (zone === "drip") return DROP * (0.8 + (5.2 * (tap - TAP_CLOSED)) / (TAP_STREAM - TAP_CLOSED));
  return 0.8 + (3.2 * (Math.min(1, tap) - TAP_STREAM)) / (1 - TAP_STREAM);
}

// ---------- mixing ----------
// A drop that lands is a small parcel of solution with far too much base in it. It takes in the liquid around it, its
// volume w growing exponentially, until it is the whole flask. While it is small, its composition is that of
// the flask with `vol·V/w` mL of extra base, so its colour comes from the same pH function as everything else.
// That is why the coloured streak lasts longer the nearer the flask is to changing colour. Only the growth
// rate is a choice made for the screen, not a measured value.
export const FALL = 0.24; // s, from the tip to the liquid
export const MIX_STILL = 2.2; // 1/s, growth rate of ln(w) in a flask left alone
export const MIX_SWIRL = 14; // 1/s more at full swirling
export const JET = 0.3; // a stream stirs the flask a little by itself (same scale as swirling, 0–1)
export const PARCEL = 0.4; // first volume of the parcel, as a multiple of the drop that made it

export const createFlow = s => ({ frac: 0, fall: [], plumes: [], mixed: titrant(s) });
export const mixRate = agitation => MIX_STILL + MIX_SWIRL * clamp(agitation, 0, 1);

/** Base, in mL for the whole flask, that this parcel's composition corresponds to. */
export const parcelVolume = (s, b, p) => b.mixed + (p.vol * (s.va + b.mixed)) / p.w;

/** `volume` mL leaves the tip: a separate drop, or part of a stream (merged into parcels of 0.1 s). */
export function launch(b, volume, stream = false) {
  const last = b.fall.at(-1);
  if (stream && last?.stream && last.t < 0.1) last.vol += volume;
  else b.fall.push({ vol: volume, t: 0, stream });
}

/**
 * Advance the flow and the mixing by dt seconds. Returns { released, landed }: mL that left the burette and
 * number of drops that reached the liquid in this step.
 */
export function tick(s, b, dt, agitation = 0) {
  let released = 0;
  const rate = s.ended ? 0 : flowRate(s.tap);
  if (rate > 0) {
    b.frac += rate * dt;
    const n = Math.floor(b.frac / DROP + 1e-9);
    if (n > 0) {
      b.frac = Math.max(0, b.frac - n * DROP);
      released = addTitrant(s, n * DROP);
      if (released > 0) launch(b, released, tapZone(s.tap) === "stream");
    }
    if (titrant(s) >= BURETTE) { // run dry
      s.tap = 0;
      b.frac = 0;
    }
  }
  let landed = 0;
  for (const d of b.fall) d.t += dt;
  while (b.fall.length && b.fall[0].t >= FALL) {
    const d = b.fall.shift();
    b.plumes.push({ vol: d.vol, w: d.vol * PARCEL, id: (b.count = (b.count ?? 0) + 1) });
    landed++;
  }
  const grow = Math.exp(mixRate(Math.max(agitation, tapZone(s.tap) === "stream" ? JET : 0)) * dt);
  for (const p of b.plumes) p.w *= grow;
  for (let i = b.plumes.length - 1; i >= 0; i--) {
    if (b.plumes[i].w >= s.va + b.mixed) b.mixed += b.plumes.splice(i, 1)[0].vol;
  }
  if (!b.fall.length && !b.plumes.length) b.mixed = titrant(s); // no rounding left behind
  return { released, landed };
}

/** Swirl until everything is even. */
export function mixAll(s, b) {
  b.fall.length = b.plumes.length = 0;
  b.frac = 0;
  b.mixed = titrant(s);
}

/** Seconds the colour streak of one drop lasts when vb mL are already mixed in; Infinity when the flask stays coloured. */
export function streakSeconds(s, vb, agitation = 0) {
  if (!INDICATOR_ORDER.includes(s.indicator)) return 0;
  const missing = volumeAt(s, indicatorOf(s).lo) - vb;
  if (missing <= DROP) return Infinity;
  return Math.max(0, Math.log((s.va + vb) / (PARCEL * missing)) / mixRate(agitation));
}

// ---------- judging the result ----------
/** pH at the equivalence point compared with 7: "equal" for the strong acid, "above" for the weak one. */
export function equivalenceSide(s) {
  const p = pHAt(s, equivalenceVolume(s));
  return Math.abs(p - 7) < 0.05 ? "equal" : p > 7 ? "above" : "below";
}

/**
 * Does the indicator suit this titration? "early": it has changed completely before 97 % of the acid is used up;
 * "gradual": it starts that early but finishes in the pH jump; "good" otherwise; "none" without an indicator.
 */
export function indicatorFit(s) {
  if (!INDICATOR_ORDER.includes(s.indicator)) return "none";
  const ve = equivalenceVolume(s);
  const { lo, hi } = INDICATORS[s.indicator];
  if (volumeAt(s, hi) < 0.97 * ve) return "early";
  return volumeAt(s, lo) < 0.97 * ve ? "gradual" : "good";
}

const vn = (n, digits) => n.toFixed(digits).replace(".", ",");

/** After the end: { title, why, tone } in words for the learner. `tone` is "good" | "near" | "bad". */
export function verdict(s) {
  const e = error(s);
  const drops = Math.round(Math.abs(e) / DROP);
  const amount = drops <= 20 ? `${drops} giọt` : `${vn(Math.abs(e), 2)} mL`;
  const { formula } = acidOf(s);
  const fit = indicatorFit(s);
  const blind = fit === "none" ? "Không có chất chỉ thị nên bình không đổi màu. " : "";
  if (onTarget(s)) {
    return { tone: "good", title: "Dừng đúng giọt!", why: `${blind}${formula} vừa phản ứng hết, nên số mol NaOH đã nhỏ bằng số mol acid trong bình.` };
  }
  const near = accurate(s);
  if (e > 0) {
    return {
      tone: near ? "near" : "bad",
      title: near ? "Rất sát!" : "Quá tay rồi!",
      why: `${blind}Em nhỏ quá ${amount} sau khi acid đã hết. Phần NaOH dư cũng bị tính vào nên nồng độ tính ra lớn hơn thật.`,
    };
  }
  const colour = solutionColor(s, titrant(s));
  if (fit === "early" && colour.t > 0) {
    const ind = INDICATORS[s.indicator];
    return {
      tone: "bad",
      title: "Chất chỉ thị đổi màu quá sớm!",
      why: `${ind.name} đổi màu ở pH ${vn(ind.lo, 1)}–${vn(ind.hi, 1)}: nó sang hẳn màu ${ind.names[2]} khi mới có ${Math.round((100 * volumeAt(s, ind.hi)) / equivalenceVolume(s))} % acid phản ứng. Với acid yếu hãy dùng phenolphthalein.`,
    };
  }
  if (colour.t > 0) {
    return {
      tone: near ? "near" : "bad",
      title: near ? "Rất sát!" : "Dừng hơi sớm",
      why: `Màu mới chuyển nửa chừng (${colour.name}), acid còn thiếu ${amount} NaOH nữa mới hết, nên nồng độ tính ra nhỏ hơn thật.`,
    };
  }
  return {
    tone: near ? "near" : "bad",
    title: near ? "Rất sát!" : "Dừng sớm quá",
    why: `${blind}Acid chưa hết, còn thiếu ${amount} NaOH, nên nồng độ tính ra nhỏ hơn thật.`,
  };
}

export const MISSIONS = {
  none: "Tự do thí nghiệm",
  strong: "1. Tìm nồng độ mẫu HCl, sai số không quá 1 %",
  weak: "2. Tìm nồng độ mẫu CH₃COOH với chất chỉ thị phù hợp, sai số không quá 1 %",
  trap: "3. Bắt lỗi: chuẩn độ CH₃COOH với methyl da cam, chốt khi vừa chuyển vàng",
};
export const MISSION_ORDER = Object.keys(MISSIONS);
const MISSION_ACID = { strong: "strong", weak: "weak", trap: "weak" };
export const missionFits = s => s.mission === "none" || (s.source !== "known" && MISSION_ACID[s.mission] === s.acid);

/** Lay the bench out for a mission. */
export function startMission(s, id) {
  s.mission = MISSION_ORDER.includes(id) ? id : "none";
  if (s.mission === "none") return s;
  s.source = "mystery";
  s.acid = MISSION_ACID[s.mission];
  s.guess = "none";
  return loadSample(s);
}

/** The next numbered sample of the same acid. */
export function nextSample(s) {
  s.source = "mystery";
  s.sample = (clamp(Math.round(s.sample), 1, SAMPLES) % SAMPLES) + 1;
  s.guess = "none";
  return loadSample(s);
}

/** Is the mission achieved? Judged only on a finished titration of a mystery sample. */
export function missionMet(s, id = s.mission) {
  if (!s.ended || s.source === "known") return false;
  if (id === "strong") return s.acid === "strong" && accurate(s);
  if (id === "weak") return s.acid === "weak" && s.indicator === "phenolphthalein" && accurate(s);
  if (id === "trap") { // just turned yellow: the change is complete, and not run on much further
    return s.acid === "weak" && s.indicator === "methylOrange" && solutionColor(s, titrant(s)).t >= 1 && pH(s) <= 5;
  }
  return false;
}

// ---------- state from the host ----------
/** Known keys with safe values only; anything else keeps the starting value. The tap is always restored closed. */
export function restore(incoming, base = initialState()) {
  const s = { ...base };
  const pick = (key, allowed) => { if (allowed.includes(incoming[key])) s[key] = incoming[key]; };
  const num = (key, lo, hi, step) => {
    const v = incoming[key];
    if (typeof v === "number" && Number.isFinite(v)) s[key] = Math.round(Math.round(clamp(v, lo, hi) / step) * step * 1e6) / 1e6;
  };
  pick("mission", MISSION_ORDER);
  pick("guess", GUESSES);
  pick("source", ["mystery", "known"]);
  pick("acid", Object.keys(ACIDS));
  pick("indicator", ["none", ...INDICATOR_ORDER]);
  for (const key of ["stirrer", "meter", "showCurve", "ended"]) pick(key, [true, false]);
  num("sample", 1, SAMPLES, 1);
  num("ca", ...RANGE.ca, 0.0005);
  num("va", ...RANGE.va, 1);
  num("cb", ...RANGE.cb, 0.01);
  num("added", 0, BURETTE, DROP);
  s.tap = 0;
  if (s.source === "mystery") s.ca = sampleConcentration(s.sample, s.acid); // the number decides, not the sender
  if (!missionFits(s)) s.mission = "none";
  if (s.added <= 0) s.ended = false;
  return s;
}
