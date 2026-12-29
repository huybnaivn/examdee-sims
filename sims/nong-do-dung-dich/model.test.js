import test from "node:test";
import assert from "node:assert/strict";
import {
  SOLUTES, LIMITS, initialState, solution, maxDissolved, colorDepth, addWater, evaporate, crossedIntoSaturation,
  JOBS, JOB_IDS, PAIRS, BIG, HALF, ORDERS, SPOONS, CUP, SLACK, TANKS, EXTRA, BUCKETS, RULER, SEA, EGG, CRUMBS, SUGAR, FLASKS, NECK, DRIP, PACKS_MAX, FINDS,
  addSolute, halve, canHalve, compare, note, num, pct, eqPct, apart, strength, jug, jugStrength, dip, drain,
  orderSalt, cupMass, cup, cupStrength, spoon, runWater, tenOk, handIn, tankStart, tankMass, tankStrength, comfort, tankOk, runTank, invite,
  saltIn, mixed, surplus, beamNet, beamLevel, mixOk, setPivot, release, parked, seaSalt, sea, shine, crumb,
  packsFor, flaskVolume, flaskMolar, sugarLeft, flaskOk, addPack, runFlask, cork,
  startJob, takeOrder, takeFlask, phase, isWon, earned, question, guessText, answer, revealed, talk, actions, bars, footnote, facts, markDone, sanitize,
} from "./model.js";

const near = (a, b, eps = 1e-9) => assert.ok(Math.abs(a - b) <= eps * Math.max(1, Math.abs(b)), `${a} ≠ ${b}`);
const make = over => ({ ...initialState(), ...over });

test("molar masses agree with the formulas", () => {
  const M = { nacl: 23 + 35.5, saccharose: 12 * 12 + 22 + 11 * 16, cuso4: 64 + 32 + 64, kmno4: 39 + 55 + 64, naoh: 23 + 16 + 1 };
  for (const [key, value] of Object.entries(M)) assert.equal(SOLUTES[key].molarMass, value);
});

test("C% = m_ct / m_dd · 100", () => {
  // 20 g CuSO₄ in 200 g water: 20 / 220 · 100
  const c = solution(make({ solute: "cuso4", added: 20, water: 200 }));
  near(c.dissolved, 20);
  near(c.mass, 220);
  near(c.cPercent, (20 / 220) * 100);
  // 25 g NaCl in 100 g water is a 20% solution
  near(solution(make({ solute: "nacl", added: 25, water: 100 })).cPercent, 20);
  assert.equal(solution(make({ added: 0 })).cPercent, 0);
});

test("C_M = n / V", () => {
  const c = solution(make({ solute: "cuso4", added: 20, water: 200 }));
  near(c.mol, 20 / 160);
  near(c.volume, 0.2);
  near(c.cM, 0.625);
  // 40 g NaOH (1 mol) in 500 mL is 2 mol/L
  near(solution(make({ solute: "naoh", added: 40, water: 500 })).cM, 2);
  // 5,85 g NaCl in 100 mL is 1 mol/L
  near(solution(make({ solute: "nacl", added: 5.85, water: 100 })).cM, 1);
});

test("dilution keeps the amount of solute: C₁V₁ = C₂V₂", () => {
  const s = make({ solute: "naoh", added: 40, water: 100 });
  const before = solution(s);
  for (let i = 0; i < 10; i++) addWater(s);
  const after = solution(s);
  assert.equal(s.water, 300);
  near(after.mol, before.mol);
  near(after.cM * after.volume, before.cM * before.volume);
  near(after.cM, before.cM / 3);
  assert.ok(after.cPercent < before.cPercent);
});

test("beyond the solubility the dissolved amount is capped and the excess is solid", () => {
  for (const [key, solute] of Object.entries(SOLUTES)) {
    const cap = maxDissolved(solute, 100);
    near(cap, solute.solubility);
    const under = solution(make({ solute: key, added: cap / 2, water: 100 }));
    near(under.dissolved, cap / 2);
    assert.equal(under.solid, 0);
    assert.equal(under.saturated, false);
    const over = solution(make({ solute: key, added: cap + 15, water: 100 }));
    near(over.dissolved, cap);
    near(over.solid, 15);
    assert.equal(over.saturated, true);
    near(over.dissolved + over.solid, cap + 15); // nothing is lost
    // a saturated solution has the same concentration whatever the excess
    near(over.cPercent, (solute.solubility / (100 + solute.solubility)) * 100);
    near(over.cM, solute.solubility / solute.molarMass / 0.1);
    near(solution(make({ solute: key, added: cap + 60, water: 100 })).cM, over.cM);
  }
  // 36 g NaCl in 100 g water: just saturated, no solid
  const exact = solution(make({ solute: "nacl", added: 36, water: 100 }));
  assert.equal(exact.saturated, true);
  near(exact.solid, 0);
});

test("evaporating water from a saturated solution precipitates solute", () => {
  const s = make({ solute: "nacl", added: 72, water: 200 }); // exactly saturated
  const before = solution(s);
  near(before.solid, 0);
  evaporate(s, 50);
  const after = solution(s);
  assert.equal(s.water, 150);
  near(after.solid, 72 - 54); // 150 g water holds 54 g
  near(after.cPercent, before.cPercent); // still saturated: same concentration
  // an unsaturated solution only gets more concentrated
  const u = make({ solute: "nacl", added: 10, water: 200 });
  const c1 = solution(u).cM;
  evaporate(u, 100);
  assert.equal(solution(u).solid, 0);
  near(solution(u).cM, 2 * c1);
  // adding water back dissolves the solid again
  addWater(s, 50);
  near(solution(s).solid, 0);
});

test("water stays within the limits of the beaker", () => {
  const s = make({ water: 30 });
  evaporate(s);
  evaporate(s);
  assert.equal(s.water, LIMITS.water[0]);
  s.water = 490;
  addWater(s);
  assert.equal(s.water, LIMITS.water[1]);
});

test("colour deepens with concentration; colourless solutes stay colourless", () => {
  let last = -1;
  for (const added of [0, 2, 5, 10, 20, 40]) {
    const d = colorDepth(make({ solute: "cuso4", added, water: 200 }));
    assert.ok(d > last && d >= 0 && d < 1);
    last = d;
  }
  assert.equal(colorDepth(make({ added: 0 })), 0);
  assert.equal(colorDepth(make({ solute: "nacl", added: 50 })), 0);
  // beyond saturation the colour no longer changes
  assert.equal(colorDepth(make({ solute: "kmno4", added: 100 })), colorDepth(make({ solute: "kmno4", added: 200 })));
});

test("the saturation goal fires once per session, and a fresh state re-arms it", () => {
  const s = make({ solute: "kmno4", added: 5, water: 100 });
  assert.equal(crossedIntoSaturation(s), false);
  s.added = 10;
  assert.equal(crossedIntoSaturation(s), true);
  s.added = 20;
  assert.equal(crossedIntoSaturation(s), false);
  addWater(s, 400);
  assert.equal(crossedIntoSaturation(s), false); // 500 mL holds 38 g
  evaporate(s, 300);
  assert.equal(solution(s).saturated, true); // 200 mL holds 15,2 g: saturated again…
  assert.equal(crossedIntoSaturation(s), false); // …but already reported
  const fresh = make({ solute: "kmno4", added: 20, water: 100 });
  assert.equal(crossedIntoSaturation(fresh), true);
});

// ---------- helpers for the jobs ----------
const job = (id, over) => { const s = initialState(); startJob(s, id); return Object.assign(s, over); };
/** Everything the learner can read at this moment (scene, slate and panel). */
const allText = s => [talk(s).text, footnote(s), guessText(s), ...actions(s).map(a => a.label), ...bars(s).list.flatMap(b => [num(b.solute, 2), num(b.solvent, 2), num(b.total, 2), b.strength ?? "", b.molar ?? ""]), ...Object.values(facts(s))].join(" | ");
const read = text => Number(text.replace(",", ".").replace("−", "-"));
const decimals = text => (text.split(",")[1] ?? "").length;
/** Every "a : b = c %" and "n : V = c M" in a sentence must come out when it is worked out by hand from the printed numbers. */
function checkSums(text) {
  let n = 0;
  for (const [all, a, b, sign, c, unit] of text.matchAll(/(\d+(?:,\d+)?)(?: mol)? : (\d+(?:,\d+)?)(?: L)? ([=≈]) (\d+(?:,\d+)?)[\u00a0 ](%|M)/g)) {
    const x = (read(a) / read(b)) * (unit === "%" ? 100 : 1);
    assert.ok(Math.abs(x - read(c)) <= 0.5 * 10 ** -decimals(c) + 1e-9, `${all}: by hand ${x}`);
    if (sign === "=") near(x, read(c), 1e-9);
    n++;
  }
  return n;
}
const healthy = s => {
  const text = allText(s);
  assert.ok(!/NaN|undefined|null|Infinity|\[object/.test(text), text);
  checkSums(text);
  assert.ok(["", "good", "warn"].includes(talk(s).tone));
  for (const b of bars(s).list) assert.ok(b.solute >= 0 && b.solvent >= 0 && Number.isFinite(b.total));
};

test("numbers as text: decimal comma, exact or rounded, and different values stay different", () => {
  assert.equal(num(4.5), "4,5");
  assert.equal(num(1000), "1000");
  assert.equal(num(-0.01), "0");
  assert.equal(num(-2.5), "−2,5");
  assert.equal(pct(10), "10\u00a0%");
  assert.equal(eqPct(5), "= 5\u00a0%");
  assert.equal(eqPct(100 / 11), "≈ 9,1\u00a0%");
  assert.equal(apart(10, 10), 1);
  assert.equal(apart(10, 10.02), 2);
  assert.notEqual(num(10, apart(10, 10.004)), num(10.004, apart(10, 10.004)));
});

test("free bench: a scoop makes it stronger, water weaker, pouring half away changes nothing", () => {
  const s = make({ solute: "cuso4", added: 20, water: 200 }), a = { ...s };
  addSolute(s); assert.equal(s.added, 30); assert.equal(compare(a, s), "d");
  const b = { ...s }; addWater(s); assert.equal(compare(b, s), "l");
  const c = { ...s }, out = halve(s); assert.equal(compare(c, s), "k");
  near(s.added + out.solute, c.added); near(s.water + out.water, c.water);
  near(solution(s).cM, solution(c).cM);
  const d = { ...s }; evaporate(s); assert.equal(compare(d, s), "d");
});

test("free bench: with solid at the bottom only the solution is poured away, and more solid or less water changes nothing", () => {
  const s = make({ solute: "kmno4", added: 40, water: 200 }), before = solution(s), old = { ...s }, out = halve(s), after = solution(s);
  near(before.solid, 40 - 15.2); near(after.solid, before.solid); near(out.solute, 7.6); near(s.added + out.solute, 40);
  assert.equal(compare(old, s), "k");
  for (const change of [addSolute, evaporate]) { const x = { ...s }; change(s); assert.equal(compare(x, s), "k"); }
  assert.equal(compare({ ...s }, s), null); // nothing done
  assert.equal(compare({ ...s, added: 0 }, s), null); // from plain water there is no strength to compare
  const low = make({ water: 30 }); assert.equal(canHalve(low), false); assert.equal(halve(low), null); assert.equal(low.water, 30);
});

test("the notebook takes each kind once and is full after three", () => {
  const s = job("free");
  assert.equal(phase(s), "free");
  assert.equal(note(s, "x"), false);
  assert.equal(note(s, "l"), true); assert.equal(note(s, "l"), false); assert.equal(note(s, "d"), true);
  assert.equal(isWon(s), false);
  assert.equal(note(s, "k"), true); assert.equal(s.found, "dkl"); assert.equal(isWon(s), true);
  assert.equal(markDone(s), true); assert.equal(s.done, "7"); assert.equal(markDone(s), false);
});

// ---------- 1 ----------
test("job 1: the pairs hold what the text says, and the float decides", () => {
  const kinds = PAIRS.map(({ a, b }) => { assert.equal(b[0] + b[1], BIG); assert.equal(a[0] + a[1], HALF); return Math.sign(strength(...a) - strength(...b)); });
  assert.deepEqual(kinds, [0, 1, -1]); // equal, small one stronger, big one stronger
  near(strength(...PAIRS[0].a), 5); near(strength(...PAIRS[0].b), 5);
  kinds.forEach((k, i) => {
    const right = ["big", "equal", "small"][k + 1];
    for (const o of ["small", "big", "equal"]) {
      const s = job("same", { pair: i + 1 });
      assert.equal(question(s).right, right);
      assert.equal(dip(s, "a"), false); // guess first
      assert.equal(answer(s, o), "g1"); assert.equal(answer(s, o), null);
      assert.deepEqual(revealed(s), []);
      assert.equal(dip(s, "a"), true); assert.equal(dip(s, "a"), false); assert.equal(dip(s, "c"), false); assert.deepEqual(revealed(s), []);
      assert.equal(dip(s, "b"), true); assert.deepEqual(revealed(s), [{ q: 1, right: o === right }]);
      assert.equal(talk(s).text.startsWith(o === right ? "Em đoán đúng" : "Khác với"), true);
    }
  });
});

test("job 1: draining takes salt and water in proportion, stops at one half, and never changes the strength", () => {
  for (const pair of [1, 2, 3]) {
    const s = job("same", { pair, g1: "big", tested: "ab" }), c = jugStrength(s, "b");
    assert.equal(drain(s, 50), 0); // the second guess comes first
    answer(s, "half");
    let out = 0;
    while (phase(s) === "drain") {
      out += drain(s, 35);
      const [m, w] = jug(s, "b"); near(m + w, s.left); near(jugStrength(s, "b"), c); near(m + w + out, BIG); healthy(s);
      assert.equal(phase(s) === "drain", s.left > HALF);
    }
    assert.equal(s.left, HALF); assert.equal(drain(s, 50), 0); assert.equal(isWon(s), true);
    assert.deepEqual(revealed(s)[1], { q: 2, right: false });
  }
});

// ---------- 2 ----------
test("job 2: 10 g into 100 g of water is 9,1 %, not 10 %", () => {
  const s = job("ten");
  assert.equal(spoon(s, "big"), false);
  answer(s, "ten"); assert.equal(spoon(s, "mid"), false); assert.equal(spoon(s, "big"), true); assert.equal(spoon(s, "big"), false);
  near(cupMass(s), 110); near(cupStrength(s), 1000 / 110);
  assert.match(talk(s).text, /10 : 110 ≈ 9,1\u00a0%/); assert.deepEqual(revealed(s), [{ q: 1, right: false }]);
  assert.equal(isWon(s), false);
});

test("job 2: the exact recipe passes every order; the classic mistakes do not (except where the salt is negligible)", () => {
  ORDERS.forEach((o, i) => {
    const need = orderSalt(o), mk = (salt, poured) => { const s = job("ten", { g1: "less" }); takeOrder(s, i + 1); return Object.assign(s, { salt, poured }); };
    const good = mk(need, o.mass - need); near(cupStrength(good), o.percent); assert.equal(isWon(good), false); assert.equal(handIn(good), true); assert.equal(isWon(good), true); assert.equal(handIn(good), null); assert.match(talk(good).text, /^Chuẩn/);
    const intoAll = mk(need, o.mass), ok = handIn(intoAll); assert.equal(ok, o.percent < 1); healthy(intoAll);
    if (!ok) assert.match(talk(intoAll).text, /đã gồm muối/);
    for (const [salt, w] of [[need, 0], [0, o.mass], [Math.floor(need) / 2, (o.mass - Math.floor(need)) / 2], [need * 1.5, o.mass - need * 1.5]]) { const s = mk(salt, w); assert.equal(handIn(s), false); assert.equal(talk(s).tone, "warn"); healthy(s); }
    const s = mk(0, 0); assert.equal(handIn(s), null); // an empty cup is not judged
    let left = need; for (const k of ["big", "mid", "tiny"]) while (left >= SPOONS[k] - 1e-9) { assert.equal(spoon(s, k), true); left -= SPOONS[k]; }
    near(s.salt, need); // reachable with the three spoons
    runWater(s, o.mass - need); assert.equal(s.poured, Math.round(o.mass - need)); assert.equal(handIn(s), true); assert.equal(spoon(s, "big"), false); assert.equal(runWater(s, 10), 0);
  });
});

test("job 2: every checked cup gets words that fit its numbers", () => {
  let sums = 0;
  ORDERS.forEach((o, i) => {
    for (let salt = 0; salt <= CUP.salt[1]; salt += salt < 8 ? 0.5 : 1) for (let poured = 0; poured <= 600; poured += poured > 170 && poured < 200 ? 1 : 9) {
      const s = job("ten", { g1: "less", order: i + 1, salt, poured }); if (!cupMass(s)) continue;
      const ok = handIn(s), { text, tone } = talk(s), c = cupStrength(s), fits = Math.abs(c - o.percent) <= SLACK * o.percent + 1e-9 && Math.abs(cupMass(s) - o.mass) <= SLACK * o.mass + 1e-9;
      assert.equal(ok, fits); assert.equal(tone, ok ? "good" : "warn");
      sums += checkSums(text);
      if (/đặc hơn/.test(text)) assert.ok(c > o.percent); if (/loãng hơn/.test(text)) assert.ok(c < o.percent);
      const { solid } = cup(s); if (solid > 1e-9 && poured) { assert.match(text, /chưa tan hết/); assert.ok(salt > poured * 0.36); near(c, 3600 / 136); near(bars(s).list[0].solute + solid, salt); continue; }
      const shown = bars(s).list[0].strength; if (Math.abs(c - o.percent) > 1e-6) assert.notEqual(shown, pct(o.percent), `${salt} ${poured}`);
      const said = /[≈=] (\d+(?:,\d+)?)\u00a0%/.exec(text); if (said && salt && poured) assert.ok(text.includes(shown), `${text} / ${shown}`);
      if (/nồng độ được rồi/.test(text)) assert.ok(Math.abs(cupMass(s) - o.mass) > SLACK * o.mass);
    }
  });
  assert.ok(sums > 5000);
});

test("salt or sugar that has not dissolved is not counted: no impossible strengths", () => {
  const s = job("ten", { g1: "less", order: 1, salt: 20, poured: 10 }); near(cup(s).solid, 16.4); near(cupMass(s), 30); assert.equal(handIn(s), false); assert.match(talk(s).text, /10 g nước chỉ hòa tan được 3,6 g muối/); near(cupStrength(s), 3600 / 136);
  const f = job("flask", { g1: "less", flask: 1, packs: 4, fill: 50 }); near(sugarLeft(f), 1 - 103.5 / 342); assert.equal(cork(f), false); assert.equal(flaskMolar(f), 0); f.fill = 200; assert.equal(sugarLeft(f), 0);
  for (const [i, o] of ORDERS.entries()) { const q = job("ten", { order: i + 1, salt: orderSalt(o), poured: Math.floor(o.mass - orderSalt(o)) }); near(cup(q).solid, 0); } // every order can be made
});

// ---------- 3 ----------
test("job 3: the strength becomes 1/k when the mass of solution is k times as large, not when k times the water is added", () => {
  TANKS.forEach((t, i) => {
    const s = job("dilute", { tank: i + 1 }), right = (t.times - 1) * tankStart(t);
    assert.equal(question(s).right, String(right)); assert.ok(t.ways.includes(right)); assert.equal(new Set(t.ways).size, 3); assert.ok(right <= EXTRA[1]);
    assert.equal(runTank(s, 10), 0); assert.equal(invite(s), null); // guess first
    answer(s, String(right)); const c0 = tankStrength(s);
    assert.equal(runTank(s, right), right); near(tankStrength(s), t.goal); near(tankStrength(s), c0 / t.times); near(tankMass(s), t.times * tankStart(t));
    near((tankMass(s) * tankStrength(s)) / 100, t.salt); // the salt is still all there
    assert.equal(isWon(s), false); assert.equal(invite(s), true); assert.equal(isWon(s), true); assert.equal(runTank(s, 10), 0);
    for (const w of t.ways) assert.equal(Object.assign(job("dilute", { tank: i + 1, g1: String(w), extra: w, checked: true })) && tankOk({ ...s, extra: w }), w === right || Math.abs(tankStrength(s, w) - t.goal) <= SLACK * t.goal);
  });
});

test("job 3: the wrong answers would really fail, and every tested tank gets words that fit its numbers", () => {
  TANKS.forEach((t, i) => {
    const [lo, hi] = comfort(t);
    for (const w of t.ways) if (w !== (t.times - 1) * tankStart(t)) { const c = tankStrength(job("dilute", { tank: i + 1 }), w); assert.ok(c < lo || c > hi, `${t.who} ${w}: ${c}`); }
    for (const g1 of t.ways.map(String)) for (let extra = 0; extra <= EXTRA[1]; extra++) {
      const s = job("dilute", { tank: i + 1, g1, extra }), ok = invite(s), c = tankStrength(s), { text } = talk(s);
      assert.equal(ok, c >= lo - 1e-9 && c <= hi + 1e-9); assert.ok(checkSums(text) >= 1);
      const shown = bars(s).list[0].strength; assert.ok(text.includes(shown) || !extra, `${text} / ${shown}`);
      if (!ok) { assert.match(text, c > hi ? /mặn quá/ : /loãng quá/); const edge = pct(c > hi ? hi : lo, 2); assert.ok(text.includes(edge)); assert.notEqual(shown, edge); }
      if (ok && Math.abs(c - t.goal) > 1e-6) assert.notEqual(shown, pct(t.goal));
    }
  });
});

// ---------- 4 ----------
test("job 4: the balance point is the strength of the mixture, never the sum, and only the average when both weigh the same", () => {
  assert.deepEqual(BUCKETS.map(mixed), [10, 7.5, 5, 12]);
  BUCKETS.forEach((q, i) => {
    const c = mixed(q), M = q.a[0] + q.b[0], s = job("mix", { buckets: i + 1 });
    near(c, strength(saltIn(q.a) + saltIn(q.b), M - saltIn(q.a) - saltIn(q.b)));
    assert.ok(c > q.a[1] && c < q.b[1]); assert.equal(c === (q.a[1] + q.b[1]) / 2, q.a[0] === q.b[0]);
    near(surplus(q.a, c) + surplus(q.b, c), 0);
    assert.equal(parked(s) === c, false); // the crab does not wait at the answer
    let hits = 0;
    for (let p = RULER[0]; p <= RULER[1]; p += 0.5) {
      Object.assign(s, { checked: false, tries: 0 }); assert.equal(setPivot(s, p), true); near(beamNet(s), saltIn(q.a) + saltIn(q.b) - (p * M) / 100);
      const ok = release(s); assert.equal(ok, p === c); assert.equal(ok, beamLevel(s)); assert.equal(release(s), null); hits += ok; healthy(s);
      const { text } = talk(s); if (/kéo cua sang trái/.test(text)) assert.ok(p > c); if (/kéo cua sang phải/.test(text)) assert.ok(p < c);
      if (!ok) assert.ok(!text.includes(` ${pct(c)}`) || q.a[1] === c, text); // a miss does not give the answer away
    }
    assert.equal(hits, 1);
  });
});

test("job 4: a new place needs a new try, only the first try is a right guess, and the equal buckets do not finish the job", () => {
  const s = job("mix"); s.pivot = 12; assert.equal(release(s), false); setPivot(s, 10); assert.equal(s.checked, false); assert.equal(mixOk(s), false);
  assert.equal(release(s), true); assert.deepEqual(revealed(s), [{ q: 1, right: false }]); assert.equal(setPivot(s, 3), false);
  assert.equal(isWon(s), true); assert.equal(earned(s), false); assert.equal(markDone(s), false);
  const t = job("mix", { buckets: 2, pivot: 7.5 }); assert.equal(release(t), true); assert.deepEqual(revealed(t), [{ q: 1, right: true }]); assert.equal(markDone(t), true); assert.equal(t.done, "4");
});

// ---------- 5 ----------
test("job 5: only water leaves, half the mass is twice the strength, and saturation stops the rise", () => {
  const s = job("sun"); near(sea(s).cPercent, 3.5); near(sea(s).mass, 1000);
  assert.equal(shine(s, 100), 0); answer(s, "double"); shine(s, 5000); assert.equal(s.sea, SEA.half); near(sea(s).cPercent, 7); near(sea(s).mass, 500);
  assert.deepEqual(revealed(s), [{ q: 1, right: true }]); assert.equal(shine(s, 100), 0); assert.equal(phase(s), "ask2");
  answer(s, "full"); let last = 7, floats = false, stop = 0;
  while (phase(s) === "dry") {
    shine(s, 5); const c = sea(s); near(c.dissolved + c.solid, SEA.salt); assert.ok(c.cPercent >= last - 1e-9); if (c.solid > 0) { near(c.cPercent, 3600 / 136); stop++; }
    if (/đã nổi/.test(talk(s).text)) { floats = true; assert.ok(c.cPercent >= EGG); } last = c.cPercent; healthy(s);
  }
  assert.ok(floats && stop > 5); assert.equal(s.sea, SEA.end); near(sea(s).solid, 17); assert.deepEqual(revealed(s)[1], { q: 2, right: false });
  for (let i = 0; i < CRUMBS; i++) { assert.equal(crumb(s), true); near(sea(s).cPercent, 3600 / 136); near(sea(s).dissolved + sea(s).solid, seaSalt(s)); healthy(s); }
  assert.equal(crumb(s), false); assert.equal(isWon(s), true);
});

// ---------- 6 ----------
test("job 6: 1 mol in 1 L of water is less than 1 M; filled up to the mark it is 1 M", () => {
  const s = job("flask"); assert.equal(addPack(s), false); answer(s, "one"); assert.equal(addPack(s), true); assert.equal(addPack(s), false);
  near(flaskVolume(s), 1000 + SUGAR.room); near(flaskMolar(s), 1000 / 1212); assert.match(talk(s).text, /1 : 1,21 ≈ 0,83 M/); checkSums(talk(s).text);
  // the volume of 1 mol of dissolved sugar agrees with the density of a 1 mol/L solution, about 1,13 g/mL
  assert.ok(Math.abs((SUGAR.molarMass + 1000 - SUGAR.room) / 1000 - 1.13) < 0.005);
  FLASKS.forEach((f, i) => {
    for (let packs = 0; packs <= PACKS_MAX; packs++) for (let d = -40; d <= NECK; d++) {
      const q = job("flask", { g1: "less", flask: i + 1, packs }); q.fill = f.volume + d - packs * SUGAR.pack * SUGAR.room;
      const ok = cork(q), { text } = talk(q); assert.equal(ok, packs === packsFor(f) && Math.abs(d) <= DRIP); healthy(q);
      if (sugarLeft(q)) { assert.ok(d < -DRIP); assert.equal(flaskMolar(q), 0); assert.equal(bars(q).list[0].strength, null); assert.match(text, /chưa tan hết, và nước chưa tới vạch/); continue; }
      if (!ok && packs) { assert.equal(talk(q).tone, "warn"); assert.match(text, Math.abs(d) <= DRIP ? /Đúng vạch nhưng/ : d > 0 ? /quá vạch/ : /chưa tới vạch/); assert.notEqual(bars(q).list[0].strength, `${num(f.molar, 2)} M`); assert.ok(text.includes(bars(q).list[0].strength), text); }
      if (ok) assert.ok(Math.abs(flaskMolar(q) - f.molar) < 0.005);
    }
  });
});

test("job 6: the flask cannot overflow, water cannot be taken back, and a portion has the strength of the whole", () => {
  const s = job("flask", { g1: "less" }); takeFlask(s, 1); for (let i = 0; i < 4; i++) assert.equal(addPack(s), true);
  assert.equal(runFlask(s, 9999), 1000 + NECK - 212); assert.equal(flaskVolume(s), 1000 + NECK); assert.equal(addPack(s), false); assert.equal(runFlask(s, 5), 0);
  assert.equal(cork(s), false); takeFlask(s, 1); s.g1 = "less"; for (let i = 0; i < 4; i++) addPack(s); runFlask(s, 788); assert.equal(cork(s), true);
  assert.equal(phase(s), "ask2"); assert.equal(isWon(s), false); assert.equal(question(s).right, "one"); assert.equal(answer(s, "tenth"), "g2"); assert.equal(isWon(s), true); assert.deepEqual(revealed(s)[1], { q: 2, right: false });
});

// ---------- the flow ----------
test("before a guess nothing on screen or in the panel gives the answer away", () => {
  const hidden = (s, ...bad) => { const text = allText(s); for (const b of bad) assert.ok(!text.includes(b), `"${b}" in: ${text}`); };
  PAIRS.forEach((q, i) => { hidden(job("same", { pair: i + 1 }), pct(strength(...q.a)), pct(strength(...q.b)), "Cùng", "gấp"); assert.equal(bars(job("same", { pair: i + 1 })).list.every(b => b.strength === null), true); });
  for (const s of [job("ten"), job("ten", { g1: "ten" })]) hidden(s, "110", "9,1", "9,09");
  TANKS.forEach((t, i) => hidden(job("dilute", { tank: i + 1 }), `gấp ${t.times}`, `1/${t.times}`));
  BUCKETS.forEach((q, i) => hidden(job("mix", { buckets: i + 1, pivot: 0 }), `| ${pct(mixed(q))}`, ` ${pct(mixed(q))}`));
  hidden(job("sun"), `7\u00a0%`, "gấp", "26,5"); hidden(job("sun", { g1: "same", sea: SEA.half }), "26,5", "bão hòa", "tối đa");
  hidden(job("flask"), "1,21", "0,83", "1212", "chiếm chỗ");
  for (const id of JOB_IDS) { const q = question(job(id)); assert.equal(!!q, !["mix", "free"].includes(id)); if (q) { assert.equal(q.options.filter(o => o.value === q.right).length, 1); assert.equal(answer(job(id), "nonsense"), null); } assert.deepEqual(revealed(job(id)), []); assert.equal(isWon(job(id)), false); assert.equal(guessText(job(id)), ""); }
  const s = job("flask", { g1: "less", flask: 1, packs: 4, fill: 700 }); assert.equal(bars(s).list[0].strength, null); assert.equal(facts(s).molar, "?");
});

test("changing the job keeps the example and the finished jobs, and clears the rest", () => {
  const s = job("same", { pair: 3, done: "16", g1: "big", found: "d" }); startJob(s, "dilute"); assert.equal(s.pair, 3); assert.equal(s.done, "16"); assert.equal(s.found, "d"); assert.equal(s.g1, "none");
  startJob(s, "no such job"); assert.equal(s.job, "same"); startJob(s, "__proto__"); assert.equal(s.job, "same");
  assert.deepEqual(Object.values(JOBS).map(j => j.no), [1, 2, 3, 4, 5, 6, 7]);
});

test("a state from outside is repaired, and a restored finished job does not report again", () => {
  for (const bad of [undefined, null, 5, "x", [], { job: "constructor" }, { job: "same", tested: 7, g1: "toString", left: NaN }, { job: "free", solute: "__proto__", added: Infinity, water: -4, found: ["d"] }, { job: "sun", sea: 1e9, crumbs: 99, g1: "double" }, { job: "mix", pivot: "7", buckets: 2.5, tries: -1, checked: true }, { job: "flask", flask: 1, packs: 1e6, fill: 1e6, checked: true, g2: "one", g1: "less" }]) { const s = sanitize(bad); healthy(s); assert.deepEqual(Object.keys(s).sort(), Object.keys(initialState()).sort()); }
  const early = sanitize({ job: "same", g2: "same", tested: "ab", left: 200 }); assert.equal(phase(early), "ask"); // no result without a guess
  const won = sanitize({ job: "mix", buckets: 2, pivot: 7.5, checked: true, tries: 1 }); assert.equal(isWon(won), true); assert.equal(won.done, "4"); assert.equal(markDone(won), false);
  assert.equal(crossedIntoSaturation(sanitize({ job: "free", solute: "kmno4", added: 100, water: 100 })), false);
  assert.deepEqual(sanitize(initialState()), initialState());
});

// ---------- fuzz ----------
const mulberry32 = a => () => { a = (a + 0x6d2b79f5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
test("fuzz: any order of moves keeps salt and water, gives finite numbers and true sums, and survives saving", () => {
  const rand = mulberry32(20250811), pick = list => list[Math.floor(rand() * list.length)];
  const wins = new Set(); let sums = 0;
  for (let run = 0; run < 260; run++) {
    const s = initialState(); startJob(s, pick(JOB_IDS)); if (rand() < 0.6) Object.assign(s, { pair: pick([1, 2, 3]), tank: pick([1, 2, 3]), buckets: pick([1, 2, 3, 4]) }); s.pivot = parked(s);
    for (let i = 0; i < 45; i++) {
      const q = question(s), was = { ...s };
      if (q && rand() < 0.7) answer(s, pick(q.options).value);
      else if (rand() < 0.012) startJob(s, pick(JOB_IDS));
      else pick({
        same: [() => dip(s, pick(["a", "b"])), () => { const g = drain(s, rand() * 90); assert.equal(g, was.left - s.left); }],
        ten: [() => spoon(s, pick(["big", "mid", "tiny"])), () => { const g = runWater(s, rand() * 200); assert.equal(s.poured, was.poured + g); }, () => handIn(s), () => { if (rand() < 0.2 || !s.order) takeOrder(s, pick([0, 1, 2, 3, 4])); }],
        dilute: [() => { const g = runTank(s, rand() * 160); near(tankMass(s), tankMass(was) + g); }, () => invite(s)],
        mix: [() => setPivot(s, rand() * 30 - 2), () => setPivot(s, mixed(BUCKETS[s.buckets - 1])), () => release(s)],
        sun: [() => { const g = shine(s, rand() * 300); near(s.sea + g, was.sea); }, () => crumb(s)],
        flask: [() => addPack(s), () => runFlask(s, rand() * 300), () => runFlask(s, 1), () => cork(s), () => { if (rand() < 0.1 || !s.flask) takeFlask(s, pick([0, 1, 2, 3])); }],
        free: [() => { const o = halve(s); if (o) { near(s.added + o.solute, was.added); near(s.water + o.water, was.water); note(s, compare(was, s)); } }, () => { pick([addSolute, addWater, evaporate])(s); note(s, compare(was, s)); }, () => { s.solute = pick(Object.keys(SOLUTES)); }],
      }[s.job])();
      healthy(s); sums += checkSums(talk(s).text); phase(s); revealed(s); actions(s);
      if (markDone(s)) wins.add(s.job);
      const c = solution(s); near(c.dissolved + c.solid, s.added); assert.ok(c.cPercent >= 0 && c.cPercent < 100 && Number.isFinite(c.cM));
      const again = sanitize(JSON.parse(JSON.stringify(s))); for (const f of [phase, x => talk(x).text, x => JSON.stringify(bars(x)), x => x.done]) assert.equal(f(again), f(s), JSON.stringify(s));
    }
  }
  assert.ok(sums > 500); assert.ok(wins.size >= 5, [...wins].join());
});
