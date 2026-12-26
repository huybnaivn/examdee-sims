import test from "node:test";
import assert from "node:assert/strict";
import * as M from "./model.js";
const {
  NA, VM, AIR, SUBSTANCES, JOB_IDS, JOBS, SEEDS, PACKS, PAIRS, BARS, LIGHT, HEAVY, FLASKS, LABELS, JARS, ORDERS, TENTHS, SAND, MARKS,
  initialState, startJob, sanitize, parseFormula, molarMass, molFrom, fromMol, substanceById, relativeDensity, solidVolume, cubeSide, ballWidth, dotsOf,
  sci, sciText, num, eq, eqSci, power, massText, duration, widthText, phase, question, answer, actions, talk, cards, facts, footnote, revealed, isWon, markDone,
} = M;

const near = (a, b, tol = 1e-9) => assert.ok(Math.abs(a - b) <= tol * Math.max(1, Math.abs(b)), `${a} ≠ ${b}`);
const at = (job, more = {}) => { const s = initialState(); startJob(s, job); return Object.assign(s, more); };
const words = s => [talk(s).text, footnote(s), ...cards(s).flatMap(c => [c.label, c.value]), ...Object.values(facts(s)), ...actions(s).map(a => a.label), ...(question(s)?.options.map(o => o.label) ?? [])];
const value = text => Number(text.replace(",", "."));

// ---------- the chemistry ----------
test("formula parser handles brackets and rejects bad input", () => {
  assert.deepEqual(parseFormula("Ca(OH)2"), { Ca: 1, O: 2, H: 2 });
  assert.deepEqual(parseFormula("Al2(SO4)3"), { Al: 2, S: 3, O: 12 });
  assert.deepEqual(parseFormula("C12H22O11"), { C: 12, H: 22, O: 11 });
  for (const bad of ["", "h2o", "Ca(OH", "H2O)", "()", "H2 O"]) assert.throws(() => parseFormula(bad), bad);
});

test("molar mass from school atomic masses, brackets included", () => {
  const want = { H2O: 18, CO2: 44, NaCl: 58.5, O2: 32, Fe: 56, C12H22O11: 342, N2: 28, H2: 2, CH4: 16, "Ca(OH)2": 74, He: 4, Ar: 40, Al: 27, Cu: 64, S: 32, Mg: 24, C: 12, Ag: 108 };
  for (const s of SUBSTANCES) assert.equal(molarMass(s.id), want[s.id], s.id);
  assert.equal(molarMass("Mg(NO3)2"), 148);
  assert.throws(() => molarMass("Xe"));
});

test("m = n·M, N = n·N_A, V = n·24,79 for gases", () => {
  assert.equal(NA, 6.022e23);
  assert.equal(VM, 24.79);
  for (const sub of SUBSTANCES) for (const n of [0, 0.25, 1, 3.7]) {
    const q = fromMol(sub, n);
    near(q.mass, n * molarMass(sub.id));
    near(q.particles, n * NA);
    if (sub.gas) near(q.volume, n * 24.79); else assert.equal(q.volume, null);
  }
  const co2 = fromMol(substanceById("CO2"), molFrom(substanceById("CO2"), "mass", 11));
  near(co2.mol, 0.25);
  near(co2.particles, 1.5055e23);
  near(co2.volume, 6.1975);
});

test("every quantity converts back to the same amount (round trips)", () => {
  for (const sub of SUBSTANCES) for (const n of [0.01, 0.5, 2, 13.3]) {
    const q = fromMol(sub, n);
    near(molFrom(sub, "mass", q.mass), n);
    near(molFrom(sub, "mol", q.mol), n);
    near(molFrom(sub, "particles", q.particles), n);
    if (sub.gas) near(molFrom(sub, "volume", q.volume), n);
  }
  const o2 = substanceById("O2");
  near(molFrom(o2, "particles", 6.022e23), 1);
  near(fromMol(o2, molFrom(o2, "volume", 49.58)).mass, 64);
});

test("a substance that is not a gas refuses a gas volume", () => {
  for (const sub of SUBSTANCES.filter(x => !x.gas)) assert.equal(molFrom(sub, "volume", 10), null);
  assert.deepEqual(SUBSTANCES.filter(x => x.gas).map(x => x.id).sort(), ["Ar", "CH4", "CO2", "H2", "He", "N2", "O2"]);
  assert.equal(molFrom(substanceById("H2O"), "mass", -1), null);
  assert.equal(molFrom(substanceById("H2O"), "mass", NaN), null);
  assert.equal(molFrom(substanceById("H2O"), "colour", 1), null);
  assert.equal(substanceById("forged").id, SUBSTANCES[0].id);
  assert.equal(substanceById("NaCl").particle, "cặp ion"); // sodium chloride has no molecules
});

test("relative density against another gas and against air", () => {
  assert.equal(AIR, 29);
  near(relativeDensity("O2", "H2"), 16);
  near(relativeDensity("CO2"), 44 / 29);
  for (const id of LIGHT) assert.ok(relativeDensity(id) < 1 && M.lift(id, 1) > 0, id);
  for (const id of [...HEAVY, "O2"]) assert.ok(relativeDensity(id) > 1 && M.lift(id, 1) < 0, id);
  near(M.lift("H2", 1), 27);
});

test("sizes from density, and the dots of the particle picture", () => {
  near(solidVolume(substanceById("Al"), 27), 10);
  near(cubeSide(27), 3);
  near(ballWidth(Math.PI / 6), 1);
  assert.equal(solidVolume(substanceById("H2"), 2), null);
  for (const id of PACKS) near(cubeSide(solidVolume(substanceById(id), molarMass(id))) ** 3 * substanceById(id).density, molarMass(id));
  assert.equal(dotsOf(1), 6);
  assert.equal(dotsOf(2), 12);
  assert.equal(dotsOf(0), 0);
  assert.equal(dotsOf(-3), 0);
});

// ---------- numbers as text ----------
test("scientific notation, decimal comma, equal or about", () => {
  assert.deepEqual(sci(6.022e23), [6.022, 23]);
  assert.deepEqual(sci(9.99999e22), [1, 23]);
  assert.deepEqual(sci(1.5055e23), [1.506, 23]);
  assert.deepEqual(sci(0.25 * NA), [1.506, 23]);
  assert.deepEqual(sci(0), [0, 0]);
  assert.equal(sciText(NA), "6,022·10²³");
  assert.equal(sciText(1e12), "10¹²");
  assert.equal(sciText(1.8e-22, 2), "1,8·10⁻²²");
  assert.equal(power(-3), "10⁻³");
  assert.equal(num(1234.5), "1234,5");
  assert.equal(num(-0.01), "0");
  assert.equal(eq(28), "= 28");
  assert.equal(eq(20 / 56, 3), "≈ 0,357");
  assert.equal(eqSci(0.5 * NA), "= 3,011·10²³");
  assert.equal(eqSci(0.25 * NA), "≈ 1,506·10²³");
  assert.deepEqual([8000, 800, 18, 0.18, 0.018, 0.0018, 0.00018, 1.8e-5].map(massText), ["8 kg", "800 g", "18 g", "0,18 g", "18 mg", "1,8 mg", "0,18 mg", "1,8·10⁻⁵ g"]);
  assert.equal(duration(NA / 1e9), "19 triệu năm");
  assert.deepEqual([90, 7200, 200000, 0.2].map(duration), ["1,5 phút", "2 giờ", "2,3 ngày", "chưa tới 1 giây"]);
  assert.deepEqual([33, 0.07, 3.3e-7].map(widthText), ["33 mm", "70 µm", "0,33 nm"]);
});

// ---------- 1 ----------
test("seeds: a counted sample gives the mass of one, and 1000 are weighed out within 1 %", () => {
  for (const [id, seed] of Object.entries(SEEDS)) {
    const s = at("seeds", { seed: id });
    assert.equal(M.sendSeeds(s), null, "nothing goes out before the guess");
    assert.ok(seed.options.includes(Math.round(seed.one * 1000)), "the right mass is among the answers");
    answer(s, String(seed.options[0]));
    M.ladle(s, 1);
    assert.equal(s.sample, 10);
    near(M.seedMass(s), 10 * seed.one);
    near(M.seedMass(s, s.sample) / s.sample * 1000, seed.one * 1000);
    M.pour(s, 850);
    assert.equal(s.pure, false);
    assert.equal(M.sendSeeds(s), false);
    assert.equal(phase(s), "work");
    assert.match(talk(s).text, /860 hạt, thiếu 140 hạt/);
    for (const [count, ok] of [[989, false], [990, true], [1000, true], [1010, true], [1011, false]]) { s.count = count; assert.equal(M.sendSeeds(s), ok, `${id} ${count}`); assert.equal(isWon(s), ok); }
    s.count = 1000; M.sendSeeds(s); M.pour(s, 5);
    assert.equal(isWon(s), false, "pouring on after the delivery is a new amount");
  }
  const s = at("seeds", { g1: "800" });
  M.pour(s, 99999); assert.equal(s.count, 2000);
  M.ladle(s, 1); assert.equal(s.count, 2000);
  M.emptyPan(s); assert.equal(s.pure, true); assert.equal(s.sample, 0);
});

// ---------- 2 ----------
test("gulp: 18 g is one mole; five tenths later it matches the sand, 23 later six molecules are left", () => {
  const s = at("gulp");
  assert.equal(M.keepTenth(s), false, "the anchor comes first");
  assert.equal(M.anchor(s), false);
  near(M.gulpMass(s) / 18, 1);
  near(M.gulpCount(s), NA);
  for (let k = 1; k <= TENTHS.max; k++) {
    assert.equal(M.keepTenth(s), true);
    near(M.gulpCount(s), molFrom(substanceById("H2O"), "mass", M.gulpMass(s)) * NA, 1e-6);
    assert.equal(isWon(s), k >= TENTHS.goal);
    if (k < TENTHS.goal) assert.ok(M.gulpCount(s) > 5 * SAND);
  }
  assert.equal(M.keepTenth(s), false);
  near(M.gulpCount(s), 6.022, 1e-6);
  const goal = at("gulp", { anchored: true, tenths: TENTHS.goal });
  assert.ok(M.gulpCount(goal) / SAND > 1 / 3 && M.gulpCount(goal) / SAND < 3, "level with the sand, as far as an estimate goes");
  assert.ok(M.dropWidth(goal) < 1 && M.dropWidth(goal) > 0.5); // "một chấm chưa tới 1 mm"
  assert.deepEqual([22, 23, 24, 25, 26].map(buoy => M.anchor(at("gulp", { buoy }))), [false, true, true, false, false]);
  assert.ok(MARKS.every((m, i) => !i || m.value > MARKS[i - 1].value));
});

// ---------- 3 ----------
test("parcels: four different masses, one number of particles", () => {
  const s = at("mole");
  assert.equal(M.weighPack(s, "Fe"), false);
  answer(s, "Fe");
  for (const id of ["H2O", "Fe", "C12H22O11"]) assert.equal(M.weighPack(s, id), true);
  assert.equal(phase(s), "work");
  assert.equal(M.weighPack(s, "gold"), false);
  M.weighPack(s, "Al"); M.weighPack(s, "Al");
  assert.equal(s.opened, "0123");
  assert.deepEqual(revealed(s), [{ q: 1, right: false }]);
  answer(s, "sugar"); assert.equal(phase(s), "ask2"); assert.equal(talk(s).tone, "warn");
  answer(s, "iron"); assert.equal(isWon(s), false);
  answer(s, "same"); assert.equal(isWon(s), true);
  assert.equal(new Set(PACKS.map(molarMass)).size, 4);
  assert.equal(Math.max(...PACKS.map(molarMass)), molarMass("C12H22O11"));
});

// ---------- 4 ----------
test("equal masses: the lighter atom is ahead, and equal numbers need unequal masses", () => {
  PAIRS.forEach((p, i) => {
    const s = at("mass", { pair: i + 1 });
    assert.ok(molarMass(p.a) > molarMass(p.b));
    assert.equal(M.box(s, "a"), false);
    answer(s, "b");
    assert.equal(M.addBar(s, 1), false);
    assert.equal(M.checkMatch(s), null);
    M.box(s, "a"); assert.equal(M.box(s, "a"), false); M.box(s, "b");
    assert.ok(M.molB(s) > M.molA(s));
    assert.ok(Number.isInteger(M.molA(s)) && Number.isInteger(M.molB(s)), "both fill whole crates");
    assert.deepEqual(revealed(s), [{ q: 1, right: true }]);
    let wins = 0;
    for (let bars = 0; bars <= BARS; bars++) {
      s.bars = bars;
      near(M.molA(s) * molarMass(p.a), p.mass + bars * p.bar);
      const ok = M.checkMatch(s);
      assert.equal(ok, isWon(s));
      if (ok) { wins++; near(M.molA(s), M.molB(s)); assert.ok(M.massA(s) > p.mass); }
    }
    assert.equal(wins, 1, `${p.a}/${p.b} has exactly one answer`);
  });
  const s = at("mass", { g1: "a", boxedA: true, boxedB: true });
  for (let i = 0; i < 9; i++) M.addBar(s, 1);
  assert.equal(s.bars, BARS);
  for (let i = 0; i < 9; i++) M.addBar(s, -1);
  assert.equal(s.bars, 0);
});

// ---------- 5 ----------
test("balloons: same amount, same volume, whatever the gas; only the light one rises", () => {
  for (const light of LIGHT) for (const heavy of HEAVY) {
    const s = at("balloon", { light, heavy });
    assert.equal(M.pump(s), false);
    answer(s, "heavy");
    while (M.pump(s)) near(M.pumpedMol(s) * VM, M.pumpedMol(s) * 24.79);
    assert.equal(M.pumpedMol(s), 1);
    for (const g of M.gasesOf(s)) near(fromMol(substanceById(g), M.pumpedMol(s)).volume, 24.79);
    assert.equal(M.cutStrings(s), false, "guess first");
    answer(s, "light");
    assert.equal(M.pourWater(s), false);
    assert.equal(M.cutStrings(s), true);
    assert.deepEqual(M.gasesOf(s).map(g => M.lift(g, 1) > 0), [true, false, false]);
    answer(s, "small");
    assert.equal(M.pourWater(s), true);
    assert.equal(isWon(s), true);
    assert.deepEqual(revealed(s).map(r => r.right), [false, true, true]);
  }
  near(solidVolume(substanceById("H2O"), 18), M.WATER_ML);
});

// ---------- 6 ----------
test("flask: the two weighings give m, the volume gives n, and only one label fits", () => {
  FLASKS.forEach((f, i) => {
    const s = at("flask", { flask: i + 1 });
    assert.equal(M.weighFlask(s, true), false);
    answer(s, "empty");
    M.weighFlask(s, false);
    assert.equal(M.stick(s, f.gas), null, "both flasks first");
    M.weighFlask(s, true);
    const m = M.flaskReading(s, true) - M.flaskReading(s, false), n = f.V / 24.79;
    near(m / n, molarMass(f.gas), 1e-9);
    near(m * 10, Math.round(m * 10), 1e-6); // the scale shows tenths of a gram: nothing is lost
    assert.equal(LABELS.filter(id => Math.abs(molarMass(id) - m / n) < 0.5).length, 1);
    for (const id of LABELS.filter(x => x !== f.gas)) { assert.equal(M.stick(s, id), false); assert.equal(isWon(s), false); }
    assert.equal(M.stick(s, f.gas), true);
    assert.equal(isWon(s), true);
    assert.equal(M.stick(s, "H2"), null);
  });
  assert.equal(new Set(FLASKS.map(f => f.gas)).size, FLASKS.length);
});

// ---------- 7 ----------
test("orders: the right jar and n·M grams, within 2 %", () => {
  ORDERS.forEach((o, i) => {
    const s = at("shop"); M.takeOrder(s, i + 1);
    const m = o.n * molarMass(o.item);
    near(M.orderMass(o), m);
    for (const [k, ok] of [[1, true], [0.97, false], [1.03, false]]) { M.takeJar(s, o.item); M.setGrams(s, m * k); assert.equal(M.deliver(s), ok, `${o.ask} × ${k}`); assert.equal(isWon(s), ok); }
    M.takeJar(s, JARS.find(j => j !== o.item)); M.setGrams(s, m);
    assert.equal(M.deliver(s), false, "wrong jar");
    assert.match(talk(s).text, /Đổi lọ/);
  });
  const by = t => ORDERS.find(o => o.by === t);
  near(by("N").n * NA, 3.011e23); // asked for by number
  near(by("H").n * parseFormula("H2O").H, 1); // 1 mol of H atoms sits in 0,5 mol of water
  near(M.orderMass(by("V")), 18); // liquid water: by mass, never by 24,79 L
  const s = at("shop"); M.takeOrder(s, 0);
  assert.equal(phase(s), "free"); assert.equal(M.deliver(s), null);
  M.setGrams(s, 1e9); assert.equal(s.grams, M.SHOP_MAX); M.setGrams(s, NaN); assert.equal(s.grams, 0);
});

// ---------- words ----------
/** Every state worth showing, job by job. */
function* states() {
  for (const seed of Object.keys(SEEDS)) for (const g1 of ["none", ...SEEDS[seed].options.map(String)]) for (const sample of [0, 10, 40]) for (const count of [0, 1, 10, 640, 989, 990, 999, 1000, 1001, 1010, 1011, 2000]) for (const sent of [0, count]) yield sanitize({ job: "seeds", seed, g1, sample, count, sent });
  for (let buoy = 0; buoy <= M.ROPE; buoy++) { yield sanitize({ job: "gulp", buoy }); for (let tenths = 0; tenths <= TENTHS.max; tenths++) yield sanitize({ job: "gulp", buoy, anchored: true, tenths }); }
  for (const g1 of ["none", ...PACKS]) for (const opened of ["", "0", "13", "012", "0123"]) for (const g2 of ["none", "sugar", "iron", "same"]) yield sanitize({ job: "mole", g1, opened, g2 });
  for (let pair = 1; pair <= PAIRS.length; pair++) for (const g1 of ["none", "a", "b", "same"]) for (const [boxedA, boxedB] of [[false, false], [true, false], [true, true]]) for (let bars = 0; bars <= BARS; bars++) for (const checked of [-1, bars]) yield sanitize({ job: "mass", pair, g1, boxedA, boxedB, bars, checked });
  for (const light of LIGHT) for (const heavy of HEAVY) for (const g1 of ["none", "light", "heavy", "same"]) for (let strokes = 0; strokes <= 4; strokes++) for (const g2 of ["none", "light", "heavy", "all"]) for (const cut of [false, true]) for (const g3 of ["none", "gas", "small"]) for (const water of [false, true]) yield sanitize({ job: "balloon", light, heavy, g1, strokes, g2, cut, g3, water });
  for (let flask = 1; flask <= FLASKS.length; flask++) for (const g1 of ["none", "full", "same", "empty"]) for (const [sawEmpty, sawFull] of [[false, false], [true, false], [false, true], [true, true]]) for (const label of ["none", ...LABELS]) yield sanitize({ job: "flask", flask, g1, sawEmpty, sawFull, label });
  for (let order = 0; order <= ORDERS.length; order++) for (const jar of JARS) for (let g = 0; g <= 2000; g += 7) for (const given of [0, g / 10]) yield sanitize({ job: "shop", order, jar, grams: g / 10, given });
}

test("orders: the same grams from another jar still have to be handed over", () => {
  const s = Object.assign(initialState(), { job: "shop" });
  M.takeOrder(s, 3); // 13,5 g of aluminium
  M.takeJar(s, "Fe");
  M.setGrams(s, 13.5);
  assert.equal(M.deliver(s), false);
  M.takeJar(s, "Al");
  M.setGrams(s, 13.5);
  assert.equal(isWon(s), false);
  assert.equal(M.deliver(s), true);
  assert.equal(isWon(s), true);
});

test("every sentence, card and readout is complete, short enough and its sums are right", () => {
  let sums = 0, seen = new Set();
  for (const s of states()) {
    for (const text of words(s)) {
      assert.ok(text && !/NaN|undefined|Infinity|null|\[object/.test(text), `${text} in ${JSON.stringify(s)}`);
      assert.ok(!/\d\.\d/.test(text), `decimal point in: ${text}`);
      seen.add(text);
    }
    assert.ok(talk(s).text.length <= 185, `${talk(s).text.length}: ${talk(s).text}`);
    const all = [talk(s).text, ...cards(s).map(c => c.value)].join(" | ").replace(/ (g\/mol|mol|g|L)(?= )/g, "");
    for (const m of all.matchAll(/(\d+(?:,\d+)?) (:|×) (\d+(?:,\d+)?) (=|≈) (\d+(?:,\d+)?)/g)) {
      const [a, b, c] = [value(m[1]), value(m[3]), value(m[5])], r = m[2] === ":" ? a / b : a * b, digits = (m[5].split(",")[1] ?? "").length;
      sums++;
      if (m[4] === "=") near(r, c, 1e-9); else { assert.ok(Math.abs(r - c) <= 0.5 * 10 ** -digits + 1e-9 || Math.abs(r - c) <= 0.005, m[0]); assert.ok(Math.abs(r - c) > 1e-9, `${m[0]} is exact`); }
    }
  }
  assert.ok(sums > 5000 && seen.size > 2000, `${sums} sums, ${seen.size} texts`);
});

test("what the stallholder claims is what the model says", () => {
  for (const s of states()) {
    const { text, tone } = talk(s), p = phase(s);
    assert.equal(tone === "good" && s.job !== "gulp", isWon(s) && s.job !== "gulp", text);
    if (s.job === "seeds" && s.sent && s.sent === s.count) assert.ok(isWon(s) ? /Đếm lại được/.test(text) : text.includes(s.count < 1000 ? "thiếu" : "thừa"));
    if (s.job === "gulp" && s.anchored && s.tenths === 0) {
      const gap = 23.78 - s.buoy;
      assert.equal(/còn thiếu/.test(text), gap > 1); assert.equal(/quá tay/.test(text), gap < -1); assert.equal(/rất gần/.test(text), Math.abs(gap) <= 1);
    }
    if (s.job === "mass" && p === "match" && s.checked === s.bars) { assert.equal(/Còn thiếu/.test(text), M.molA(s) < M.molB(s)); assert.equal(/Thừa/.test(text), M.molA(s) > M.molB(s)); }
    if (s.job === "flask" && p === "label" && s.label !== "none") {
      const [, want, word, real] = text.match(/phải nặng ([\d,]+) g, mà khí trong bình (chỉ|tới) ([\d,]+) g/);
      assert.equal(word === "chỉ", value(real) < value(want)); assert.notEqual(want, real);
    }
    if (s.job === "shop" && p === "work" && s.given && s.given === s.grams && s.jar === M.orderOf(s).item) {
      const o = M.orderOf(s), n = M.shopMol(s);
      if (/Rót thêm\.$/.test(text)) assert.ok(n < o.n); if (/Bớt ra\.$/.test(text)) assert.ok(n > o.n);
      if (/^\S+ g là/.test(text) && !/1 mol phân tử nước/.test(text)) assert.notEqual(text.match(/[=≈] ([\d,]+) mol/)[1], num(o.n, 3), "two different amounts must not look the same");
    }
  }
});

test("no answer is on display before the guess or the measurement", () => {
  for (const s of states()) {
    const all = words(s).slice(0, 1).concat(cards(s).map(c => c.value), Object.values(facts(s))).join(" | ");
    const p = phase(s);
    if (s.job === "gulp" && p === "ask") assert.ok(!/10²³|19 triệu/.test(all));
    if (s.job === "mole" && s.opened.length < 4) assert.ok(!/342/.test(all));
    if (s.job === "mole" && p !== "won") assert.ok(!/6,022/.test(all));
    if (s.job === "mass" && !s.boxedB) assert.ok(!/= \d+(,\d+)? mol/.test(cards(s)[1].value));
    if (s.job === "mass" && p === "match" && s.checked !== s.bars && s.bars) assert.match(cards(s)[0].value, /\?/);
    if (s.job === "balloon" && s.strokes < 4) assert.ok(!/24,79/.test(all));
    if (s.job === "balloon" && !s.cut) assert.ok(!/: 29/.test(all));
    if (s.job === "flask" && p !== "won") { assert.ok(!new RegExp(`${num(M.flaskGas(s))} g khí`).test(all)); assert.equal(facts(s).m, "?"); }
    if (s.job === "shop" && p === "work" && s.given !== s.grams && s.grams) assert.equal(facts(s).n, "?");
  }
});

// ---------- bookkeeping ----------
test("jobs: fresh start keeps what was finished; done is written once", () => {
  const s = at("mole", { g1: "Fe", opened: "0123", g2: "same", done: "1" });
  assert.equal(markDone(s), true); assert.equal(s.done, "13"); assert.equal(markDone(s), false);
  startJob(s, "mole");
  assert.equal(phase(s), "ask"); assert.equal(s.done, "13"); assert.equal(markDone(s), false);
  startJob(s, "nowhere"); assert.equal(s.job, "seeds");
  assert.equal(isWon(initialState()), false);
  assert.deepEqual(JOB_IDS.map(id => JOBS[id].no), [1, 2, 3, 4, 5, 6, 7]);
  for (const id of JOB_IDS) { const f = at(id); assert.equal(isWon(f), false); assert.deepEqual(revealed(f), []); assert.equal(answer(f, "nonsense"), null); }
});

test("forged state: nothing crashes and no result comes without its question", () => {
  assert.deepEqual(sanitize(initialState()), initialState());
  assert.deepEqual(sanitize(null), initialState());
  assert.deepEqual(sanitize({ job: "__proto__", seed: "constructor", done: "99x<b>", count: "7", pair: NaN, flask: 1e9, order: -4 }), { ...initialState(), flask: FLASKS.length, order: 0 });
  assert.equal(sanitize({ job: "seeds", count: 1000, sent: 1000 }).count, 0);
  assert.equal(sanitize({ job: "mole", opened: "0123", g2: "same" }).opened, "");
  assert.equal(sanitize({ job: "mole", g1: "Fe", opened: "0", g2: "same" }).g2, "none");
  assert.equal(sanitize({ job: "balloon", g1: "same", strokes: 3, g2: "light", cut: true, g3: "small", water: true }).cut, false);
  assert.equal(sanitize({ job: "flask", g1: "full", label: "CO2" }).label, "none");
  assert.equal(sanitize({ job: "gulp", tenths: 9 }).tenths, 0);
  assert.equal(sanitize({ job: "shop", grams: Infinity, given: -5 }).grams, 0);
  assert.equal(sanitize({ done: "7317" }).done, "137");
  const junk = [null, undefined, NaN, Infinity, -1, 1e99, "", "none", "same", "0123", true, [], {}, () => 1];
  const keys = Object.keys(initialState());
  let seed = 5;
  const rnd = () => { seed = (seed + 0x6d2b79f5) | 0; let t = Math.imul(seed ^ (seed >>> 15), 1 | seed); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
  for (let i = 0; i < 4000; i++) {
    const f = {}; for (const k of keys) f[k] = junk[Math.floor(rnd() * junk.length)];
    if (rnd() < 0.9) f.job = JOB_IDS[Math.floor(rnd() * 7)];
    const s = sanitize(f);
    assert.deepEqual(Object.keys(s).sort(), [...keys].sort());
    words(s); revealed(s);
    assert.deepEqual(sanitize(s), s);
  }
});

test("random play: always a valid state that survives saving and loading", () => {
  let seed = 20261226;
  const rnd = () => { seed = (seed + 0x6d2b79f5) | 0; let t = Math.imul(seed ^ (seed >>> 15), 1 | seed); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
  const any = list => list[Math.floor(rnd() * list.length)];
  const moves = {
    seeds: [s => M.ladle(s, 1), s => M.ladle(s, -1), s => M.pour(s, rnd() * 700), s => M.emptyPan(s), s => M.sendSeeds(s), s => { if (s.g1 !== "none") { s.count = 1000; s.pure = false; M.sendSeeds(s); } }],
    gulp: [s => { if (!s.anchored) s.buoy = Math.floor(rnd() * 28); }, s => M.anchor(s), s => M.keepTenth(s)],
    mole: [s => M.weighPack(s, any(PACKS))], mass: [s => M.box(s, any(["a", "b"])), s => M.addBar(s, any([1, 1, -1])), s => M.checkMatch(s)],
    balloon: [s => M.pump(s), s => M.cutStrings(s), s => M.pourWater(s)], flask: [s => M.weighFlask(s, rnd() < 0.5), s => M.stick(s, any(LABELS))],
    shop: [s => M.setGrams(s, rnd() * 220), s => M.takeJar(s, any(JARS)), s => M.deliver(s), s => M.takeOrder(s, any([0, 1, 2, 3, 4, 5, 6, 7, 8, -1])), s => { const o = M.orderOf(s); if (o) { M.takeJar(s, o.item); M.setGrams(s, M.orderMass(o)); M.deliver(s); } }],
  };
  const s = initialState(), wins = new Set(), texts = new Set();
  for (let i = 0; i < 30000; i++) {
    if (rnd() < 0.03) { startJob(s, any(JOB_IDS)); s.seed = any(Object.keys(SEEDS)); s.pair = 1 + Math.floor(rnd() * 3); s.flask = 1 + Math.floor(rnd() * 5); s.light = any(LIGHT); }
    const q = question(s);
    if (q && rnd() < 0.4) answer(s, any(q.options).value); else if (!(s.job === "seeds" && s.g1 === "none")) any(moves[s.job])(s);
    if (markDone(s)) wins.add(s.job);
    texts.add(talk(s).text);
    for (const t of words(s)) assert.ok(t && !/NaN|undefined|Infinity/.test(t), `${t} ${JSON.stringify(s)}`);
    assert.ok(Number.isInteger(s.count) && s.count >= 0 && s.count <= 2000 && s.grams >= 0 && s.grams <= 200);
    assert.deepEqual(sanitize(JSON.parse(JSON.stringify(s))), s);
  }
  assert.equal(wins.size, 7, [...wins].join());
  assert.ok(texts.size > 400, `only ${texts.size} different sentences: is the generator stuck?`);
});
