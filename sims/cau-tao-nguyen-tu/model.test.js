import test from "node:test";
import assert from "node:assert/strict";
import {
  ELEMENTS, TARGETS, ORDERS, ORDERS_FOR_STAR, KINDS, KEY, LIMIT, MAX_Z, MAX_N, JOBS, JOB_IDS, STAR_JOBS, SPECIMENS, STADIUM, FRAME, SPECK, ZOOM_GOAL,
  ELECTRON_AMU, MASS_RATIO, initialState, sanitize, elementByZ, massNumber, netCharge, isStable, nucleusFate, neutronBalance, fateText, FATE_LABEL,
  isCommonIon, ionNote, shells, sup, chargeText, chargeFull, speciesSymbol, speciesKind, sci, lengthText, roughly, describe,
  balanceMass, nucleusShare, nucleusDiameter, atomDiameter, emptiness, nucleusInStadium, maxZoom, magnification,
  currentOrder, matchesTarget, mismatch, orderText, deliver, nextOrder, startJob, change, changed, advance, atStart, specimenOf, testMet, finishMet, veiled, recipe, remark, talk,
} from "./model.js";

const near = (a, b, rel = 1e-9) => assert.ok(Math.abs(a - b) <= rel * Math.abs(b), `${a} vs ${b}`);
/** Every composition the forge can hold: 20 × 29 × 21. */
function* everything() {
  for (let p = 1; p <= MAX_Z; p++) for (let n = 0; n <= MAX_N; n++) for (let e = 0; e <= MAX_Z; e++) yield { ...initialState(), protons: p, neutrons: n, electrons: e };
}
const job = (id, more = {}) => ({ ...startJob(initialState(), id), ...more });
const types = list => list.map(r => r.type).join();

// ---------- the parts ----------
test("element lookup by Z", () => {
  assert.equal(ELEMENTS.length, 20);
  const expected = "H He Li Be B C N O F Ne Na Mg Al Si P S Cl Ar K Ca".split(" ");
  expected.forEach((symbol, i) => assert.equal(elementByZ(i + 1).symbol, symbol));
  assert.equal(elementByZ(11).name, "Sodium");
  assert.equal(elementByZ(19).name, "Potassium");
  assert.equal(elementByZ(16).name, "Sulfur");
  assert.equal(elementByZ(0), null);
  assert.equal(elementByZ(21), null);
});

test("A = Z + N and charge = Z − e", () => {
  assert.equal(massNumber(6, 6), 12);
  assert.equal(massNumber(17, 20), 37);
  assert.equal(netCharge(11, 10), 1);
  assert.equal(netCharge(8, 10), -2);
  assert.equal(netCharge(6, 6), 0);
  const d = describe({ ...initialState(), protons: 13, neutrons: 14, electrons: 10 });
  assert.equal(d.a, d.z + d.n);
  assert.equal(d.a, 27);
  assert.equal(d.charge, d.z - d.e);
  assert.equal(d.charge, 3);
});

test("protons alone decide the name, neutrons only the mass, electrons only the charge", () => {
  for (const s of everything()) {
    const d = describe(s);
    assert.equal(d.name, ELEMENTS[s.protons - 1].name);
    if (s.neutrons < MAX_N) {
      const more = describe({ ...s, neutrons: s.neutrons + 1 });
      assert.deepEqual([more.name, more.charge, more.a], [d.name, d.charge, d.a + 1]);
    }
    if (s.electrons < MAX_Z) {
      const more = describe({ ...s, electrons: s.electrons + 1 });
      assert.deepEqual([more.name, more.charge, more.a, more.fate], [d.name, d.charge - 1, d.a, d.fate]);
    }
    if (s.protons < MAX_Z) {
      const more = describe({ ...s, protons: s.protons + 1 });
      assert.notEqual(more.name, d.name);
      assert.deepEqual([more.charge, more.a], [d.charge + 1, d.a + 1]);
    }
  }
});

test("shells fill in the order 2, 8, 8, 2 for 1…20 electrons", () => {
  const known = { 1: [1], 2: [2], 3: [2, 1], 10: [2, 8], 11: [2, 8, 1], 17: [2, 8, 7], 18: [2, 8, 8], 19: [2, 8, 8, 1], 20: [2, 8, 8, 2] };
  for (let e = 1; e <= 20; e++) {
    const sh = shells(e);
    assert.equal(sh.reduce((a, b) => a + b, 0), e);
    sh.forEach((count, i) => {
      assert.ok(count >= 1 && count <= [2, 8, 8, 2][i]);
      if (i < sh.length - 1) assert.equal(count, [2, 8, 8, 2][i]); // inner shells are full
    });
    if (known[e]) assert.deepEqual(sh, known[e]);
  }
  assert.deepEqual(shells(0), []);
});

test("ion naming", () => {
  assert.equal(speciesKind(0), "atom");
  assert.equal(speciesKind(2), "cation");
  assert.equal(speciesKind(-1), "anion");
  assert.equal(chargeText(0), "");
  assert.equal(chargeText(1), "+");
  assert.equal(chargeText(3), "3+");
  assert.equal(chargeText(-2), "2−");
  assert.equal(speciesSymbol("Na", 1), "Na⁺");
  assert.equal(speciesSymbol("Al", 3), "Al³⁺");
  assert.equal(speciesSymbol("O", -2), "O²⁻");
  assert.equal(speciesSymbol("Cl", -1), "Cl⁻");
  assert.equal(speciesSymbol("C", 0), "C");
  assert.equal(describe({ protons: 11, neutrons: 12, electrons: 10 }).kindLabel, "Cation Na⁺");
  assert.equal(describe({ protons: 17, neutrons: 18, electrons: 18 }).kindLabel, "Anion Cl⁻");
  assert.equal(describe({ protons: 6, neutrons: 6, electrons: 6 }).kindLabel, "Nguyên tử carbon");
  assert.deepEqual([0, 1, 2, -1, -3].map(chargeFull), ["0", "1+", "2+", "1−", "3−"]); // the number comes before the sign
});

// ---------- nuclei ----------
test("the stability table is consulted by Z and A", () => {
  assert.ok(isStable(6, 6)); // ¹²C
  assert.ok(isStable(6, 7)); // ¹³C
  assert.ok(!isStable(6, 8)); // ¹⁴C
  assert.ok(isStable(1, 0)); // ¹H
  assert.ok(isStable(1, 1)); // ²H
  assert.ok(!isStable(1, 2)); // ³H
  assert.ok(!isStable(19, 21)); // ⁴⁰K
  assert.ok(isStable(18, 22)); // ⁴⁰Ar: same A, different Z
  assert.ok(isStable(20, 20)); // ⁴⁰Ca
  assert.ok(!isStable(4, 4)); // ⁸Be
  assert.ok(!isStable(20, 0));
  // electrons do not matter
  assert.equal(describe({ protons: 11, neutrons: 12, electrons: 10 }).stable, true);
  assert.equal(describe({ protons: 11, neutrons: 11, electrons: 11 }).stable, false);
  // every listed isotope has at least as many nucleons as protons
  for (const el of ELEMENTS) for (const a of el.stable) assert.ok(a >= el.z);
});

test("the stable nuclei agree with a second list, written by mass number", () => {
  // the stable nuclei of Z ≤ 20 along A = 1, 2, 3 …; none exists at A = 5 and A = 8, two at A = 36 and A = 40
  const byMass = "1H 2H 3He 4He 6Li 7Li 9Be 10B 11B 12C 13C 14N 15N 16O 17O 18O 19F 20Ne 21Ne 22Ne 23Na 24Mg 25Mg 26Mg 27Al 28Si 29Si 30Si 31P 32S 33S 34S 35Cl 36S 36Ar 37Cl 38Ar 39K 40Ar 40Ca 41K 42Ca 43Ca 44Ca 46Ca".split(" ");
  assert.equal(byMass.length, 45);
  const table = ELEMENTS.flatMap(el => el.stable.map(a => `${a}${el.symbol}`));
  assert.deepEqual([...table].sort(), [...byMass].sort());
  for (let z = 1; z <= MAX_Z; z++) for (let n = 0; n <= MAX_N; n++) {
    assert.equal(nucleusFate(z, n) === "stable", byMass.includes(`${z + n}${elementByZ(z).symbol}`), `${z + n}${elementByZ(z).symbol}`);
    assert.ok(z + n !== 5 && z + n !== 8 || nucleusFate(z, n) !== "stable");
  }
});

test("known cases of every fate, and nothing is claimed twice", () => {
  const fate = name => { const [, a, symbol] = name.match(/^(\d+)(\w+)$/); const { z } = ELEMENTS.find(el => el.symbol === symbol); return nucleusFate(z, a - z); };
  for (const x of "40K 48Ca".split(" ")) assert.equal(fate(x), "slow", x);
  // radioactive nuclei with well-known half-lives
  for (const x of "3H 6He 8Li 9Li 11Li 7Be 10Be 11Be 8B 12B 9C 11C 14C 15C 13N 16N 15O 19O 17F 18F 20F 19Ne 23Ne 22Na 24Na 28Mg 26Al 28Al 31Si 32Si 30P 32P 33P 35S 34Cl 36Cl 38Cl 37Ar 39Ar 41Ar 42Ar 38K 42K 43K 41Ca 45Ca 47Ca".split(" ")) assert.equal(fate(x), "radio", x);
  // these part again at once
  for (const x of "4H 5He 7He 5Li 6Be 8Be 9B 10Li 21C 28F".split(" ")) assert.equal(fate(x), "flash", x);
  // never observed: protons without neutrons, and compositions far from every known nucleus
  for (let z = 2; z <= MAX_Z; z++) assert.equal(nucleusFate(z, 0), "none");
  assert.equal(nucleusFate(1, 0), "stable"); // one proton needs no neutron
  for (const [z, n] of [[2, 28], [6, 28], [20, 5], [11, 1], [1, 20]]) assert.equal(nucleusFate(z, n), "none");
  // along each element the never-observed ones lie outside, not between, the known ones
  for (let z = 1; z <= MAX_Z; z++) {
    const all = Array.from({ length: MAX_N + 1 }, (_, n) => nucleusFate(z, n));
    const first = all.findIndex(f => f !== "none"), last = all.findLastIndex(f => f !== "none");
    assert.ok(all.slice(first, last + 1).every(f => f !== "none"), elementByZ(z).symbol);
    for (const f of all) assert.ok(FATE_LABEL[f]);
  }
});

test("the sentence about a nucleus says what its fate allows, and no more", () => {
  for (let z = 1; z <= MAX_Z; z++) for (let n = 0; n <= MAX_N; n++) {
    const fate = nucleusFate(z, n), text = fateText(z, n), a = z + n, { stable } = elementByZ(z);
    assert.doesNotMatch(text, /undefined|NaN|nổ/);
    assert.equal(/phóng xạ/.test(text), fate === "radio" || fate === "slow", text);
    assert.equal(/Chưa ai thấy|chưa ai thấy/.test(text), fate === "none", text);
    assert.equal(/cực kì chậm/.test(text), (z === 19 && a === 40) || (z === 20 && a === 48));
    assert.equal(/ bền[.:]/.test(text) && !/không bền/.test(text), fate === "stable", text);
    if (/Quá ít neutron/.test(text)) assert.ok(stable.every(x => a < x));
    if (/Quá nhiều neutron/.test(text)) assert.ok(stable.every(x => a > x));
    if (/^:|^ nên/.test(text)) assert.fail(text);
    assert.equal(neutronBalance(z, n) === "", a >= Math.min(...stable) && a <= Math.max(...stable));
  }
  assert.match(fateText(1, 0), /không cần neutron/);
  assert.match(fateText(2, 0), /Toàn proton/);
});

test("ions met in practice are not marked rare, the others are", () => {
  const common = { "1,0": 1, "3,2": 1, "4,2": 2, "7,10": -3, "8,10": -2, "9,10": -1, "11,10": 1, "12,10": 2, "13,10": 3, "15,18": -3, "16,18": -2, "17,18": -1, "19,18": 1, "20,18": 2 };
  let n = 0;
  for (let z = 1; z <= MAX_Z; z++) for (let e = 0; e <= MAX_Z; e++) {
    const note = ionNote(z, e), known = common[`${z},${e}`] !== undefined;
    if (known) assert.equal(z - e, common[`${z},${e}`]);
    assert.equal(isCommonIon(z, e), known);
    assert.equal(note === "", known || z === e, `${z} ${e}`);
    if (note) { n++; assert.match(note, /hiếm gặp|không phải ion thường gặp/); }
    if (/hạt nhân trần/.test(note)) assert.equal(e, 0);
    if (/gỡ/.test(note)) assert.ok(z - e > 1); // one electron is not "that many", and Ca⁺ is not hard to make
    if (/giữ thêm/.test(note)) assert.ok(z < e - 1);
    const usual = note.match(/ (\S+) thường (mất|nhận) đủ (\d) electron/);
    if (usual) { // the ion it names is the common one, and lies further in the same direction
      const q = (usual[2] === "mất" ? 1 : -1) * usual[3];
      assert.equal(common[`${z},${z - q}`], q);
      assert.ok(q * (z - e) > 0 && Math.abs(z - e) < Math.abs(q));
      assert.equal(usual[1], ELEMENTS[z - 1].name.toLowerCase());
    } else if (/khó giữ|gỡ/.test(note)) for (let q = 1; q <= 4; q++) if (common[`${z},${z - q * Math.sign(z - e)}`] !== undefined) assert.ok(q < Math.abs(z - e)); // never "too hard" short of a common ion
  }
  assert.ok(n > 300);
  assert.ok(ionNote(6, 1)); // carbon with one electron
  assert.ok(ionNote(1, 3)); // H²⁻
  assert.match(ionNote(20, 19), /calcium thường mất đủ 2 electron/);
  assert.match(ionNote(7, 9), /nitrogen thường nhận đủ 3 electron/);
});

// ---------- masses and sizes ----------
test("the balance: a proton or a neutron moves it by 1 amu, an electron by 1/1836 of that", () => {
  near(balanceMass(7, 6, 6) - balanceMass(6, 6, 6), 1);
  near(balanceMass(6, 7, 6) - balanceMass(6, 6, 6), 1);
  near(balanceMass(6, 6, 7) - balanceMass(6, 6, 6), ELECTRON_AMU, 1e-9);
  near(ELECTRON_AMU * MASS_RATIO, 1.00728, 0.01); // the two constants belong together
  assert.equal(MASS_RATIO, 1836);
  for (const s of everything()) {
    const d = describe(s);
    assert.equal(d.mass, d.z + d.n + d.e * 0.00055);
    assert.equal(Math.round(d.mass), d.a); // what the display shows, whatever the electrons do
    if (d.charge === 0) assert.ok(nucleusShare(d.z, d.n, d.e) > 0.9994); // nearly all of an atom's mass
  }
});

test("sizes: atoms about 10⁻¹⁰ m, nuclei 10⁻¹⁵ to 10⁻¹⁴ m", () => {
  for (let z = 1; z <= MAX_Z; z++) {
    assert.ok(atomDiameter(z) > 5e-11 && atomDiameter(z) < 5e-10);
    for (let n = 0; n <= MAX_N; n++) {
      const d = nucleusDiameter(z + n);
      near(d, 2.4e-15 * (z + n) ** (1 / 3));
      assert.ok(d >= 2.4e-15 && d < 1e-14);
      assert.ok(emptiness(z, n) > 7000); // "thousands of times too big" in the forge is always true
    }
  }
  near(atomDiameter(6), 134e-12);
  near(nucleusDiameter(12), 5.4946e-15, 1e-4);
  near(emptiness(6, 6), 24387, 1e-3);
  // nucleus : atom = pea : stadium
  for (const [z, n] of Object.values(SPECIMENS)) {
    near(nucleusInStadium(z, n) / STADIUM, nucleusDiameter(z + n) / atomDiameter(z));
    assert.ok(nucleusInStadium(z, n) > 0.003 && nucleusInStadium(z, n) < 0.0105, "pea-sized"); // the other two choices: 18.3 m and 22 cm
    assert.ok(emptiness(z, n) > 1e4 && emptiness(z, n) < 1e5);
  }
  assert.equal(lengthText(nucleusInStadium(6, 6)), "8,2 mm");
});

test("the zoom lever multiplies: 1 at the start, nucleus in 60 % of the frame at the end", () => {
  for (const [z, n] of Object.values(SPECIMENS)) {
    assert.equal(magnification(0, z, n), 1);
    for (let k = 1; k <= 100; k++) near(magnification(k, z, n) / magnification(k - 1, z, n), maxZoom(z, n) ** 0.01, 1e-9);
    const frame = (FRAME * atomDiameter(z)) / magnification(100, z, n);
    near(nucleusDiameter(z + n) / frame, 0.6);
    const atGoal = (FRAME * atomDiameter(z)) / magnification(ZOOM_GOAL, z, n);
    assert.ok(nucleusDiameter(z + n) / atGoal > 0.25); // the goal is reached only with the nucleus large in the frame
  }
});

test("numbers as text", () => {
  assert.equal(sup(-15), "⁻¹⁵");
  assert.equal(sci(1.34e-10), "1,3·10⁻¹⁰");
  assert.equal(sci(9.98e-15), "1,0·10⁻¹⁴");
  assert.equal(sci(1e-14), "1,0·10⁻¹⁴");
  assert.deepEqual([220, 1.62, 0.18, 0.0149, 0.0082, 0.0099].map(lengthText), ["220 m", "1,6 m", "18 cm", "1,5 cm", "8,2 mm", "9,9 mm"]);
  assert.deepEqual([24387, 1234, 130, 12.4, 1.13, 1, 999, 9.96].map(roughly), ["24.000", "1.200", "130", "12", "1,1", "1", "1.000", "10"]);
  for (let x = 1; x < 1e5; x *= 1.07) near(Number(roughly(x).replace(/\./g, "").replace(",", ".")), x, 0.052);
});

// ---------- orders ----------
test("every target is a real particle within the ranges, with a truthful label", () => {
  assert.equal(new Set(TARGETS.map(t => t.id)).size, TARGETS.length);
  for (const t of TARGETS) {
    const d = describe({ protons: t.z, neutrons: t.n, electrons: t.e });
    assert.deepEqual([d.z, d.n, d.e], [t.z, t.n, t.e]);
    assert.ok(t.label.startsWith(d.kind === "atom" ? "nguyên tử" : "ion"));
    const s = String(d.a).replace(/\d/g, c => "⁰¹²³⁴⁵⁶⁷⁸⁹"[c]);
    assert.ok(t.label.includes(s + d.species), `${t.label} vs ${s}${d.species}`);
    assert.ok(d.kind === "atom" || isCommonIon(t.z, t.e));
    assert.ok(d.fate === "stable" || t.label.includes("phóng xạ"));
  }
});

test("all ten targets are ordered once; three are needed for the star", () => {
  assert.deepEqual(ORDERS.map(o => o.id).sort(), TARGETS.map(t => t.id).sort());
  assert.deepEqual(ORDERS.map(o => o.no), [1, 2, 3, 4, 5, 6, 7, 8, 9, 10]);
  assert.ok(ORDERS.slice(0, ORDERS_FOR_STAR).some(o => o.mystery));
});

test("a mystery order has exactly one solution, and never gives the name away", () => {
  for (const t of ORDERS.filter(o => o.mystery)) {
    const fits = [...everything()].filter(s => s.protons + s.neutrons === t.z + t.n && s.protons - s.electrons === t.z - t.e && s.electrons === t.e);
    assert.equal(fits.length, 1, t.id);
    assert.ok(matchesTarget(fits[0], t));
    for (const detail of [false, true]) {
      const text = orderText(t, detail);
      assert.ok(text.includes(`${t.z + t.n} amu`) && text.includes(`${t.e} electron`) && text.includes(`điện tích ${chargeFull(t.z - t.e)}`));
      assert.doesNotMatch(text, new RegExp(elementByZ(t.z).name, "i"));
    }
    for (const s of everything()) if (s.protons !== t.z) { assert.doesNotMatch(mismatch(s, t), new RegExp(`chưa phải|${elementByZ(t.z).name}`, "i")); if (s.neutrons > 1) break; }
  }
  // without the electron count the reading and the charge would not be enough
  const t = ORDERS.find(o => o.id === "ca-40-cation");
  assert.ok([...everything()].filter(s => s.protons + s.neutrons === 40 && s.protons - s.electrons === 2).length > 1 && t);
});

test("an order names mass and charge correctly in both wordings", () => {
  for (const t of ORDERS.filter(o => !o.mystery)) {
    const plain = orderText(t, false);
    assert.ok(plain.includes(elementByZ(t.z).name.toLowerCase()) && plain.includes(`${t.z + t.n} amu`));
    assert.ok(plain.includes(t.z === t.e ? "không mang điện" : `điện tích ${chargeFull(t.z - t.e)}`));
    assert.ok(orderText(t, true).includes(t.label));
  }
});

test("the reason for refusing a delivery points at the first thing that is wrong", () => {
  for (const t of ORDERS) for (const s of everything()) {
    const why = mismatch(s, t);
    assert.equal(why === "", matchesTarget(s, t));
    if (!why) continue;
    if (s.protons !== t.z) {
      assert.match(why, /proton/);
      if (t.mystery) { // the rule it states must lead to the right number of protons
        const q = t.z - t.e, m = why.match(/ (\d+) hạt\.$/);
        assert.equal(t.e + (q === 0 ? 0 : (/nhiều hơn/.test(why) ? 1 : -1) * Number(m[1])), t.z);
      } else assert.ok(why.includes(`${s.protons} proton`) && why.includes(describe(s).name.toLowerCase()));
    } else if (s.neutrons !== t.n) assert.ok(why.includes(`nặng ${s.protons + s.neutrons} amu`) && why.includes(`cần ${t.z + t.n} amu`) && /neutron/.test(why));
    else assert.ok(why.includes(`đang là ${chargeFull(s.protons - s.electrons)}`) && why.includes(`cần ${chargeFull(t.z - t.e)}`));
  }
});

test("orders: checked only on delivery, met once each, the star after three", () => {
  const s = job("orders");
  assert.equal(currentOrder(s).id, "na-23-cation");
  assert.equal(deliver(s), "wrong"); // starts as ¹²C
  assert.equal(s.sent, "no");
  Object.assign(s, { protons: 11, neutrons: 12, electrons: 11 });
  assert.ok(!matchesTarget(s)); // neutral atom, not the ion
  assert.equal(deliver(s), "wrong");
  assert.equal(change(s, "electron", -1), -1);
  assert.equal(s.sent, ""); // a change withdraws the old verdict
  assert.equal(types(advance(s)), ""); // building it is not enough
  assert.equal(deliver(s), "correct");
  assert.equal(deliver(s), "again"); // reported once only
  assert.equal(types(advance(s)), "");
  for (const more of [1, 2]) {
    nextOrder(s);
    const t = currentOrder(s);
    Object.assign(s, { protons: t.z, neutrons: t.n, electrons: t.e });
    assert.equal(deliver(s), "correct");
    assert.equal(types(advance(s)), more === 2 ? "job" : "");
  }
  assert.equal(types(advance(s)), "");
  // wraps around, and nothing is delivered outside this job
  for (let i = 0; i < ORDERS.length - 2; i++) nextOrder(s);
  assert.equal(s.order, 0);
  assert.equal(deliver({ ...job("free"), protons: 11, neutrons: 12, electrons: 10 }), "");
  // coming back later goes on with the first order that is still open
  assert.equal(currentOrder(startJob(s, "orders")).id, ORDERS[3].id);
});

// ---------- jobs ----------
test("job 1: a neutron leaves carbon carbon; finished with a radioactive carbon", () => {
  const s = job("neutron");
  assert.ok(atStart(s) && !veiled(s));
  change(s, "neutron", 1);
  assert.ok(veiled(s)); // tried without guessing: the badge stays covered
  assert.equal(types(advance(s)), "");
  s.guess = "other";
  assert.deepEqual(advance(s), [{ type: "guess", correct: false }]);
  assert.match(talk(s).text, /Chưa đúng.*vẫn là carbon.*13 amu/);
  change(s, "neutron", 1);
  assert.equal(types(advance(s)), "job");
  assert.deepEqual([s.step, s.done], [2, ["neutron"]]);
  assert.match(talk(s).text, /vẫn là carbon, nặng 14 amu.*phóng xạ/);
  assert.equal(types(advance(s)), "");
  // again: the job can be replayed, the star is lit only once
  startJob(s, "neutron");
  s.guess = "heavier"; change(s, "neutron", 2);
  assert.equal(types(advance(s)), "guess");
  // not met with the wrong particle, or with a nucleus that nobody has seen
  const p = job("neutron", { guess: "heavier" }); change(p, "proton", 1);
  assert.equal(types(advance(p)), "");
  assert.match(talk(p).text, /bớt 1 proton/);
  const far = job("neutron", { guess: "heavier" }); change(far, "neutron", 22);
  assert.equal(types(advance(far)), "guess");
  assert.equal(far.step, 1);
});

test("job 2: sodium minus one electron is still sodium, with charge 1+, pulled by the minus plate", () => {
  const s = job("electron", { guess: "plus" });
  assert.equal(describe(s).name, "Sodium");
  change(s, "electron", -1);
  assert.deepEqual(advance(s), [{ type: "guess", correct: true }]);
  assert.equal(describe(s).species, "Na⁺");
  s.plate = "plus";
  assert.equal(types(advance(s)), "");
  assert.match(talk(s).text, /đẩy/);
  s.plate = "minus";
  assert.equal(types(advance(s)), "job");
  assert.match(talk(s).text, /vẫn đủ 11 proton/);
  // an extra electron, or two taken, is not what was asked
  for (const by of [1, -2]) { const w = job("electron", { guess: "plus", plate: "minus" }); change(w, "electron", by); assert.equal(types(advance(w)), ""); }
});

test("job 3: carbon plus one proton is nitrogen; finished as a stable, neutral nitrogen atom", () => {
  const s = job("proton", { guess: "other" });
  change(s, "proton", 1);
  assert.deepEqual(advance(s), [{ type: "guess", correct: true }]);
  assert.match(talk(s).text, /7 proton là nitrogen/);
  assert.equal(describe(s).species, "N⁺");
  assert.equal(nucleusFate(7, 6), "radio"); // ¹³N
  change(s, "electron", 1);
  assert.equal(types(advance(s)), "");
  assert.match(talk(s).text, /thêm neutron/);
  assert.doesNotMatch(talk(s).text, /electron/);
  change(s, "neutron", 1);
  assert.equal(types(advance(s)), "job");
  assert.match(talk(s).text, /Phản ứng hoá học không đổi được số proton/);
  assert.ok(finishMet({ ...s, neutrons: 8 }) && !finishMet({ ...s, neutrons: 9 }) && !finishMet({ ...s, electrons: 6 }));
});

test("job 4: all three kinds must be tried after guessing", () => {
  const s = job("balance");
  change(s, "electron", 1);
  assert.deepEqual(s.tried, []); // before the guess the dial is covered, so it does not count
  s.guess = "proton";
  for (const [kind, by] of [["electron", -1], ["proton", 1], ["electron", 1]]) { change(s, kind, by); assert.equal(types(advance(s)), ""); }
  assert.match(talk(s, "electron").text, /đứng yên.*Còn phải thử: neutron\./);
  assert.match(talk(s, "proton").text, /Mỗi proton làm kim đi 1 amu/);
  change(s, "neutron", -1);
  assert.deepEqual(advance(s).map(r => [r.type, r.correct]), [["guess", false], ["job", undefined]]);
  // nothing changes at a limit, so nothing has been tried
  const full = job("balance", { guess: "electron", electrons: 20 });
  assert.equal(change(full, "electron", 1), 0);
  assert.deepEqual(full.tried, []);
});

test("job 6: the nucleus must be found after guessing", () => {
  const s = job("zoom");
  s.zoom = 100;
  assert.equal(types(advance(s)), "");
  assert.ok(veiled(s));
  s.guess = "pea"; s.zoom = ZOOM_GOAL - 1;
  assert.equal(types(advance(s)), "");
  s.zoom = 100;
  assert.deepEqual(advance(s).map(r => r.type), ["guess", "job"]);
  assert.match(talk(s).text, /8,2 mm.*200 m.*24\.000 lần.*99,97 %/);
  assert.equal(JOBS.zoom.answer, "pea");
  assert.ok(FRAME * STADIUM / magnification(50, 6, 6) > 0 && SPECK > 100);
});

test("free play: each neutral, stable atom lights its element once", () => {
  const s = job("free");
  assert.equal(types(advance(s)), ""); // hydrogen comes with the workshop
  Object.assign(s, { protons: 2, neutrons: 2, electrons: 1 });
  assert.equal(types(advance(s)), ""); // an ion
  s.electrons = 2;
  assert.deepEqual(advance(s), [{ type: "element", z: 2 }]);
  assert.equal(types(advance(s)), "");
  s.neutrons = 3; // ⁵He
  assert.equal(types(advance(s)), "");
  for (const el of ELEMENTS) { Object.assign(s, { protons: el.z, neutrons: el.stable.at(-1) - el.z, electrons: el.z }); advance(s); }
  assert.equal(s.shelf.length, 20);
  assert.match(talk(s).text, /Cả 20 ô/);
});

// ---------- what is said ----------
const plain = text => { assert.doesNotMatch(text, /undefined|NaN|null|\s\s|: \.|Hãy \.|Hãy ,| ,/, text); assert.ok(text.length > 8 && text.length < 175, `${text.length}: ${text}`); };

test("the remark on any composition is true", () => {
  for (const s of everything()) {
    const d = describe(s), text = remark(s), name = d.name.toLowerCase();
    plain(text);
    if (/^Nguyên tử/.test(text)) assert.equal(d.charge, 0);
    if (/^Ion dương/.test(text)) assert.ok(d.charge > 0);
    if (/^Ion âm/.test(text)) assert.ok(d.charge < 0);
    if (/^(Nguyên tử|Ion)/.test(text)) assert.ok(text.includes(name), text);
    if (/Hạt nhân này bền|Hạt nhân bền/.test(text)) assert.ok(d.stable);
    if (d.fate === "none" || d.fate === "flash") assert.doesNotMatch(text, /Nguyên tử|Ion/); // not presented as an atom
    if (d.charge && !isCommonIon(d.z, d.e) && !/none|flash/.test(d.fate)) assert.match(text, /hiếm gặp|không phải ion thường gặp/);
  }
});

test("the recipe leads to the goal", () => {
  for (const goal of [[6, 7, 6], [11, 12, 10], [7, 6, 6]]) for (const s of everything()) {
    const text = recipe(s, goal);
    assert.equal(text === "", s.protons === goal[0] && s.neutrons === goal[1] && s.electrons === goal[2]);
    const got = { ...s };
    for (const part of text ? text.split(", ") : []) { const [, verb, k, kind] = part.match(/^(thêm|bớt) (\d+) (\w+)$/); got[KEY[kind]] += (verb === "thêm" ? 1 : -1) * k; }
    assert.deepEqual([got.protons, got.neutrons, got.electrons], goal);
  }
});

test("what the smith says is true for every composition, in every job and at every step", () => {
  for (const id of JOB_IDS.filter(j => j !== "zoom")) for (const guess of ["none", ...(JOBS[id].choices ?? []).map(c => c[0])]) for (const step of guess === "none" ? [0] : [0, 1, 2]) for (const plate of id === "electron" ? ["off", "minus", "plus"] : ["off"]) {
    for (const c of everything()) {
      if (id !== "free" && id !== "orders" && (Math.abs(c.protons - JOBS[id].start[0]) > 2 || Math.abs(c.neutrons - JOBS[id].start[1]) > 4 || Math.abs(c.electrons - JOBS[id].start[2]) > 3)) continue;
      const s = { ...sanitize({ ...c, job: id, guess, step, plate }) };
      const line = talk(s), d = describe(s), { text } = line;
      if (text !== "Xem nào…") plain(text);
      if (/vẫn là carbon/.test(text)) assert.ok(d.z === 6 && text.includes(`${d.a} amu`), text);
      if (/vẫn là sodium/.test(text)) assert.ok(d.z === 11 && d.e === 10);
      if (/(\d+) proton là/.test(text)) assert.equal(Number(text.match(/(\d+) proton là (\w+)/)[1]), d.z), assert.equal(text.match(/proton là (\w+)/)[1], d.name.toLowerCase());
      if (/Nguyên tử nitrogen bền/.test(text)) assert.ok(d.z === 7 && d.e === 7 && d.stable);
      if (/Đoán đúng/.test(text)) assert.equal(s.guess, JOBS[id].answer);
      if (/Chưa đúng như em đoán/.test(text)) assert.notEqual(s.guess, JOBS[id].answer);
      if (/tấm âm kéo/.test(text)) assert.ok(s.plate === "minus" && d.charge > 0);
      if (/bị đẩy ra xa/.test(text)) assert.ok(s.plate === "plus" && d.charge > 0);
      if (line.choices) assert.ok(JOBS[id].choices && s.step === 0);
      if (id === "free" && line.tone === "good") assert.ok(d.stable && d.charge === 0);
    }
  }
});

test("the zoom's words agree with what can be seen in the frame", () => {
  for (const [z, n] of Object.values(SPECIMENS)) for (const step of [0, 2]) for (let zoom = 0; zoom <= 100; zoom++) {
    const s = sanitize({ job: "zoom", protons: z, neutrons: n, electrons: z, guess: "ball", step, zoom });
    const { text } = talk(s), part = nucleusDiameter(z + n) / ((FRAME * atomDiameter(z)) / magnification(zoom, z, n));
    if (!/Xem nào/.test(text)) plain(text);
    if (/chưa thấy gì/.test(text)) assert.ok(part < 1 / SPECK);
    if (/chấm bé xíu/.test(text)) assert.ok(part >= 1 / SPECK && part < 0.1);
    if (/hạt đậu/.test(text) && s.step === 2) assert.ok(part > 0.25 && text.includes(lengthText(nucleusInStadium(z, n))));
  }
});

// ---------- state from outside ----------
test("forged state is cut down to something the sim can show", () => {
  const forged = [
    null, 7, "x", [], {}, { job: "constructor" }, { job: "__proto__", guess: "toString" }, { protons: 1e9, neutrons: -5, electrons: NaN }, { protons: "11", neutrons: null, electrons: {} },
    { job: "zoom", protons: 9, neutrons: 28, electrons: 3, zoom: Infinity }, { job: "orders", order: 99, sent: "yes", filled: ["x", "c-12", "c-12"] }, { job: "neutron", step: 2, guess: "pea" },
    { job: "neutron", step: 2, guess: "heavier" }, { job: "balance", step: 2, guess: "electron", tried: ["proton", "gluon"] }, { done: { length: 5 }, shelf: "abc", tried: 3, filled: null }, { shelf: [1, 99, -3, "2", 6], done: ["free", "zoom", "zoom"] },
    { plate: "x", sky: 3, detail: "yes", order: 2.6 }, { protons: 6.4, neutrons: 6.5 },
  ];
  for (const src of forged) {
    const s = { ...initialState(), ...sanitize(src, initialState()) };
    assert.deepEqual(Object.keys(s).sort(), Object.keys(initialState()).sort());
    for (const kind of KINDS) assert.ok(Number.isInteger(s[KEY[kind]]) && s[KEY[kind]] >= LIMIT[kind][0] && s[KEY[kind]] <= LIMIT[kind][1]);
    assert.ok(JOB_IDS.includes(s.job) && [0, 1, 2].includes(s.step) && s.zoom >= 0 && s.zoom <= 100);
    assert.ok(s.guess === "none" || JOBS[s.job].choices.some(c => c[0] === s.guess));
    assert.ok(s.step === 0 || s.guess !== "none");
    assert.ok(s.done.every(id => STAR_JOBS.includes(id)) && new Set(s.done).size === s.done.length);
    assert.ok(s.shelf.every(z => elementByZ(z)) && s.shelf.includes(1) && new Set(s.shelf).size === s.shelf.length);
    if (s.job === "zoom") assert.ok(specimenOf(s));
    plain(talk(s).text);
    assert.deepEqual(sanitize(JSON.parse(JSON.stringify(s))), s); // stable under a round trip
  }
  assert.equal(sanitize({ job: "neutron", step: 2, guess: "heavier" }).step, 1); // ¹²C cannot be the finished job
});

test("random play: counts stay in range, nothing is NaN, every star is awarded once", () => {
  let seed = 20261226;
  const rnd = n => { // mulberry32
    seed = (seed + 0x6d2b79f5) | 0;
    let x = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    x = (x + Math.imul(x ^ (x >>> 7), 61 | x)) ^ x;
    return Math.floor((((x ^ (x >>> 14)) >>> 0) / 4294967296) * n);
  };
  let s = initialState();
  const won = {}, lit = {}, met = {};
  for (let i = 0; i < 30000; i++) {
    const act = rnd(40);
    if (act < 24) {
      const kind = KINDS[rnd(3)], by = rnd(2) ? 1 + rnd(2) : -1 - rnd(2), before = s[KEY[kind]], others = KINDS.filter(k => k !== kind).map(k => s[KEY[k]]);
      if (s.job === "zoom") s.zoom = rnd(101);
      else {
        const moved = change(s, kind, by);
        assert.equal(s[KEY[kind]] - before, moved);
        assert.deepEqual(KINDS.filter(k => k !== kind).map(k => s[KEY[k]]), others); // one kind at a time
      }
    } else if (act < 28 && JOBS[s.job].choices) s.guess = JOBS[s.job].choices[rnd(3)][0];
    else if (act < 30) s.plate = ["off", "minus", "plus"][rnd(3)];
    else if (act < 33 && s.job === "orders") {
      if (rnd(3)) { const t = currentOrder(s); Object.assign(s, { protons: t.z, neutrons: t.n, electrons: t.e }); }
      const r = deliver(s);
      if (r === "correct") { met[currentOrder(s).id] = (met[currentOrder(s).id] ?? 0) + 1; }
      if (rnd(2)) nextOrder(s);
    } else if (act === 34) startJob(s, JOB_IDS[rnd(JOB_IDS.length)]);
    else if (act === 35) s = { ...initialState(), ...sanitize(JSON.parse(JSON.stringify(s))) };
    else if (act === 36) for (const kind of KINDS) if (s.job !== "zoom") { s[KEY[kind]] = JOBS[s.job].start[KINDS.indexOf(kind)]; changed(s, kind); }
    else if (act === 37) { // now and then the right move
      const to = { neutron: [6, 7 + rnd(2), 6], electron: [11, 12, 10], proton: s.step ? [7, 7, 7] : [7, 6, 6] }[s.job];
      if (to) [s.protons, s.neutrons, s.electrons] = to;
    }
    for (const r of advance(s)) {
      if (r.type === "job") won[s.job] = (won[s.job] ?? 0) + 1;
      if (r.type === "element") lit[r.z] = (lit[r.z] ?? 0) + 1;
    }
    const d = describe(s);
    assert.ok(d.z >= 1 && d.z <= MAX_Z && d.n >= 0 && d.n <= MAX_N && d.e >= 0 && d.e <= MAX_Z);
    assert.equal(d.shells.reduce((a, b) => a + b, 0), d.e);
    plain(talk(s, KINDS[rnd(3)]).text);
    if (s.step === 2) assert.notEqual(s.guess, "none");
  }
  for (const count of [...Object.values(won), ...Object.values(lit), ...Object.values(met)]) assert.equal(count, 1);
  assert.deepEqual(Object.keys(won).sort().join(), [...STAR_JOBS].sort().join()); // every job can be finished
  assert.ok(testMet(job("zoom", { zoom: 100 })));
});
