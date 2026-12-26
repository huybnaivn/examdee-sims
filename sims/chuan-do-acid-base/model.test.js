import test from "node:test";
import assert from "node:assert/strict";
import {
  KW, KA_ACETIC, DROP, BURETTE, TOLERANCE, INDICATORS, initialState, equivalenceVolume, pHAt, pH, error, onTarget, addTitrant,
  restart, endTitration, indicatorColor, titrant,
  ACCURATE, SAMPLES, RANGE, WATER, TAP_STREAM, FALL, volumeAt, foundConcentration, relativeError, accurate, sampleConcentration,
  secret, solutionColor, tapZone, flowRate, newFlask, loadSample, createFlow, tick, mixAll, parcelVolume, streakSeconds,
  equivalenceSide, indicatorFit, verdict, missionMet, startMission, nextSample, restore,
} from "./model.js";

const near = (a, b, tol = 1e-3) => assert.ok(Math.abs(a - b) <= tol, `${a} vs ${b}`);
const strong = { ...initialState(), acid: "strong", ca: 0.1, va: 20, cb: 0.1 };
const weak = { ...strong, acid: "weak" };
const pKa = -Math.log10(KA_ACETIC);

test("equivalence volume from C₁V₁ = C₂V₂", () => {
  near(equivalenceVolume(strong), 20, 1e-12);
  near(equivalenceVolume({ ...strong, ca: 0.12 }), 24, 1e-12);
  near(equivalenceVolume({ ...weak, ca: 0.15, va: 25, cb: 0.1 }), 37.5, 1e-12);
  near(equivalenceVolume({ ...strong, ca: 0.05, va: 10, cb: 0.2 }), 2.5, 1e-12);
  // every setting the sliders allow fits in the burette
  assert.ok(equivalenceVolume({ ca: 0.15, va: 25, cb: 0.1 }) < BURETTE);
});

test("strong acid – strong base: pH before, half-way, at and after the equivalence point", () => {
  near(pHAt(strong, 0), 1); // 0.1 M HCl
  near(pHAt({ ...strong, ca: 0.05 }, 0), -Math.log10(0.05));
  // half-way: [H⁺] = (C_a·V_a − C_b·V_b) / (V_a + V_b) = 1 mmol / 30 mL
  near(pHAt(strong, 10), -Math.log10(1 / 30));
  // one drop before and after: the jump
  near(pHAt(strong, 19.95), -Math.log10((0.1 * 0.05) / 39.95));
  near(pHAt(strong, 20), 7, 1e-6);
  near(pHAt(strong, 20.05), 14 + Math.log10((0.1 * 0.05) / 40.05));
  // excess base: [OH⁻] = (C_b·V_b − C_a·V_a) / (V_a + V_b)
  near(pHAt(strong, 30), 14 + Math.log10(1 / 50));
  near(pHAt(strong, 40), 14 + Math.log10(2 / 60));
  // other concentrations: still 7 at equivalence
  const other = { ...strong, ca: 0.13, va: 17, cb: 0.11 };
  near(pHAt(other, equivalenceVolume(other)), 7, 1e-4);
});

test("weak acid – strong base: start, buffer region, equivalence above 7, excess base", () => {
  // start: h² / (C − h) = K_a
  const h0 = (-KA_ACETIC + Math.sqrt(KA_ACETIC ** 2 + 4 * KA_ACETIC * 0.1)) / 2;
  near(pHAt(weak, 0), -Math.log10(h0));
  near(pHAt(weak, 0), 2.88, 0.01);
  // half-equivalence: pH = pK_a
  near(pHAt(weak, 10), pKa, 2e-3);
  near(pKa, 4.757, 1e-3);
  // Henderson–Hasselbalch elsewhere in the buffer region: pH = pK_a + lg(V_b / (V_eq − V_b))
  near(pHAt(weak, 5), pKa + Math.log10(5 / 15), 5e-3);
  near(pHAt(weak, 15), pKa + Math.log10(15 / 5), 5e-3);
  // equivalence: 0.05 M CH₃COONa, [OH⁻] ≈ √(K_w/K_a · C)
  const atEq = pHAt(weak, 20);
  assert.ok(atEq > 7);
  near(atEq, 14 + Math.log10(Math.sqrt((KW / KA_ACETIC) * 0.05)), 5e-3);
  near(atEq, 8.73, 0.01);
  // far past equivalence the excess NaOH decides, as for the strong acid
  near(pHAt(weak, 30), pHAt(strong, 30), 1e-3);
  // and the weak acid is the less acidic one all the way to equivalence
  for (let v = 0; v <= 20; v += 2.5) assert.ok(pHAt(weak, v) > pHAt(strong, v));
});

test("pH rises monotonically with the volume of base, on the drop grid", () => {
  for (const s of [strong, weak, { ...weak, ca: 0.15, va: 25, cb: 0.1 }]) {
    let last = -Infinity;
    for (let i = 0; i <= BURETTE / DROP; i++) {
      const value = pHAt(s, i * DROP);
      assert.ok(value > last && value > 0 && value < 14, `V=${i * DROP}: ${value}`);
      last = value;
    }
  }
});

test("the charge balance holds at the returned pH", () => {
  for (const [s, v] of [[strong, 3], [strong, 19.95], [weak, 0], [weak, 12], [weak, 20], [weak, 33]]) {
    const h = 10 ** -pHAt(s, v);
    const total = s.va + v;
    const acid = (s.ca * s.va) / total;
    const anion = s.acid === "weak" ? (acid * KA_ACETIC) / (KA_ACETIC + h) : acid;
    const sodium = (s.cb * v) / total;
    assert.ok(Math.abs(h + sodium - KW / h - anion) < 1e-12);
  }
});

test("indicator colour ranges", () => {
  const name = (id, value) => indicatorColor(id, value).name;
  assert.deepEqual([8.1, 9, 10.1].map(v => name("phenolphthalein", v)), ["không màu", "hồng nhạt", "hồng"]);
  assert.deepEqual([3, 3.8, 4.5].map(v => name("methylOrange", v)), ["đỏ", "da cam", "vàng"]);
  assert.deepEqual([5.9, 7, 8.1].map(v => name("litmus", v)), ["đỏ", "tím", "xanh"]);
  for (const [id, ind] of Object.entries(INDICATORS)) {
    assert.deepEqual(indicatorColor(id, ind.lo - 0.01).rgb, ind.colors[0]);
    assert.deepEqual(indicatorColor(id, ind.hi + 0.01).rgb, ind.colors[1]);
    near(indicatorColor(id, (ind.lo + ind.hi) / 2).t, 0.5, 1e-12);
    assert.equal(indicatorColor(id, -3).t, 0);
    assert.equal(indicatorColor(id, 20).t, 1);
  }
  // strong–strong: one drop takes phenolphthalein from colourless to pink at the equivalence point
  assert.equal(name("phenolphthalein", pHAt(strong, 19.95)), "không màu");
  assert.notEqual(name("phenolphthalein", pHAt(strong, 20.05)), "không màu");
  assert.equal(name("phenolphthalein", pHAt(strong, 20)), "không màu"); // pH 7 exactly
  // weak acid: methyl da cam has already turned yellow long before equivalence, phenolphthalein has not
  assert.equal(name("methylOrange", pHAt(weak, 10)), "vàng");
  assert.equal(name("phenolphthalein", pHAt(weak, 19)), "không màu");
  assert.notEqual(name("phenolphthalein", pHAt(weak, 20.05)), "không màu");
});

test("adding titrant, the end point and its error", () => {
  const s = { ...initialState() }; // 0.12 M × 20 mL against 0.1 M: 24 mL
  near(equivalenceVolume(s), 24, 1e-12);
  assert.equal(addTitrant(s, 5), 5);
  for (let i = 0; i < 3; i++) addTitrant(s, DROP);
  assert.equal(s.added, 5.15); // no floating-point drift
  near(error(s), -18.85, 1e-9);
  assert.equal(onTarget(s), false);
  addTitrant(s, 18.8);
  assert.equal(s.added, 23.95);
  assert.equal(onTarget(s), true); // one drop short is inside the tolerance
  addTitrant(s, DROP);
  near(pH(s), 7, 1e-4);
  addTitrant(s, 2 * DROP);
  assert.equal(onTarget(s), false);

  const result = endTitration(s);
  near(result.volumeAdded, 24.1, 1e-9);
  near(result.equivalenceVolume, 24, 1e-9);
  near(result.error, 0.1, 1e-9);
  near(result.pH, pHAt(s, 24.1), 1e-12);
  assert.equal(s.ended, true);
  assert.equal(addTitrant(s, 1), 0); // nothing more after the end
  assert.equal(s.added, 24.1);

  restart(s);
  assert.deepEqual([s.added, s.ended], [0, false]);
  assert.ok(TOLERANCE >= DROP); // the drop grid can always land inside the tolerance
});

test("the burette cannot be overdrawn, and a forged volume is clamped", () => {
  const s = { ...initialState(), added: 49.5 };
  near(addTitrant(s, 5), 0.5, 1e-9);
  assert.equal(s.added, BURETTE);
  assert.equal(addTitrant(s, 1), 0);
  assert.equal(addTitrant(s, -1), 0);
  assert.equal(titrant({ added: -7 }), 0);
  assert.equal(titrant({ added: 1e9 }), BURETTE);
  assert.ok(Number.isFinite(pH({ ...initialState(), added: 1e9, acid: "nope" })));
});

// ---------- the reworked bench ----------
/** Open the tap and let time run until `stop` says so, swirling at `agitation`; then shut it and let the flask settle. */
const DT = 1 / 120;
const pour = (s, b, tap, stop, agitation = 1) => {
  s.tap = tap;
  for (let i = 0; i < 1e5 && !stop(); i++) tick(s, b, DT, agitation);
  s.tap = 0;
  for (let i = 0; i < 2000; i++) tick(s, b, DT, agitation);
};

test("volumeAt is the inverse of pHAt, for both acids and other settings", () => {
  for (const s of [strong, weak, { ...weak, ca: 0.15, va: 25, cb: 0.1 }, { ...strong, ca: 0.05, va: 10, cb: 0.2 }]) {
    for (const f of [0.1, 0.5, 0.9, 0.999, 1, 1.001, 1.1]) {
      const v = f * equivalenceVolume(s);
      near(volumeAt(s, pHAt(s, v)), v, 1e-6);
    }
    assert.equal(volumeAt(s, 0), 0); // more acidic than the sample itself
    assert.equal(volumeAt(s, 14), Infinity); // more alkaline than the NaOH in the burette
  }
});

test("mystery samples: fixed by the number, in range, first one is 0,12 M HCl, neighbours differ", () => {
  assert.equal(sampleConcentration(1), 0.12);
  assert.equal(initialState().ca, sampleConcentration(initialState().sample, initialState().acid));
  for (const acid of ["strong", "weak"]) {
    for (let n = 1; n <= SAMPLES; n++) {
      const c = sampleConcentration(n, acid);
      assert.ok(c >= RANGE.ca[0] && c <= RANGE.ca[1], `${acid} ${n}: ${c}`);
      near(c * 2000, Math.round(c * 2000), 1e-9); // whole steps of 0,0005 M
      if (n > 1) assert.notEqual(c, sampleConcentration(n - 1, acid));
    }
  }
  assert.notEqual(sampleConcentration(1, "weak"), sampleConcentration(1, "strong"));
  assert.equal(sampleConcentration(NaN), 0.12);
  assert.equal(sampleConcentration(999), sampleConcentration(SAMPLES));
});

test("concentration worked out from the burette reading, and its error", () => {
  const s = { ...initialState(), added: 24.05 };
  near(foundConcentration(s), (0.1 * 24.05) / 20, 1e-12);
  near(relativeError(s), 0.05 / 24, 1e-9); // same as the volume error over the equivalence volume
  near(foundConcentration({ ...s, added: 24 }), 0.12, 1e-12);
  assert.equal(accurate({ ...s, added: 24.2 }), true); // +0,83 %
  assert.equal(accurate({ ...s, added: 24.3 }), false); // +1,25 %
  assert.equal(accurate({ ...s, added: 23.7 }), false);
  // where one drop is more than 1 %, one drop is still accepted
  const tiny = { ...initialState(), ca: 0.05, va: 10, cb: 0.2, added: 2.55 };
  assert.ok(relativeError(tiny) > ACCURATE && accurate(tiny));
  assert.equal(secret(initialState()), true);
  assert.equal(secret({ ...s, ended: true }), false);
  assert.equal(secret({ ...s, source: "known" }), false);
});

test("without an indicator the flask never changes colour", () => {
  for (const v of [0, 23.95, 24.05, 40]) assert.deepEqual(solutionColor(initialState(), v), { t: 0, name: "không màu", rgb: WATER });
  const pp = { ...initialState(), indicator: "phenolphthalein" };
  assert.equal(solutionColor(pp, 24).name, "không màu");
  assert.equal(solutionColor(pp, 24.05).name, "hồng"); // one drop
});

test("the tap: shut, separate drops, a stream; opening it further never slows the flow", () => {
  assert.deepEqual([0, 0.05, 0.1, 0.5, 0.6, 1].map(tapZone), ["closed", "closed", "drip", "drip", "stream", "stream"]);
  assert.equal(flowRate(0), 0);
  assert.equal(flowRate(NaN), 0);
  let last = 0;
  for (let i = 0; i <= 100; i++) {
    const f = flowRate(i / 100);
    assert.ok(f >= last);
    last = f;
  }
  near(flowRate(1), 4, 1e-12);
  assert.ok(flowRate(TAP_STREAM - 0.01) / DROP < 6.01); // drops can still be told apart
});

test("the flow leaves the burette in whole drops, at the stated rate, and all of it reaches the flask", () => {
  const s = { ...initialState(), indicator: "phenolphthalein", tap: 0.3 };
  const b = createFlow(s);
  let out = 0, drops = 0;
  for (let i = 0; i < 1200; i++) { const r = tick(s, b, DT); out += r.released; drops += r.released > 0; }
  near(out, s.added, 1e-9);
  near(s.added, drops * DROP, 1e-9);
  near(s.added, flowRate(0.3) * 10, DROP + 1e-9);
  assert.ok(b.mixed < s.added); // the last drops are still spreading
  s.tap = 0;
  for (let i = 0; i < 120 * 6; i++) tick(s, b, DT);
  assert.equal(b.mixed, s.added);
  assert.equal(b.plumes.length + b.fall.length, 0);
});

test("the burette runs dry at 50 mL and the tap shuts", () => {
  const s = { ...initialState(), tap: 1 };
  const b = createFlow(s);
  for (let i = 0; i < 120 * 20; i++) tick(s, b, DT, 1);
  assert.equal(s.added, BURETTE);
  assert.equal(s.tap, 0);
  assert.equal(b.mixed, BURETTE);
});

test("a coloured streak lasts longer near the colour change, and swirling shortens it", () => {
  const s = { ...initialState(), indicator: "phenolphthalein" }; // changes at 24 mL
  const still = [0, 12, 20, 23, 23.8].map(v => streakSeconds(s, v));
  for (let i = 1; i < still.length; i++) assert.ok(still[i] > still[i - 1], String(still));
  assert.ok(still[0] < 0.5 && still.at(-1) > 2);
  assert.ok(streakSeconds(s, 23, 1) < still[3] / 5);
  assert.equal(streakSeconds(s, 24), Infinity); // the next drop colours the whole flask
  assert.equal(streakSeconds(initialState(), 23), 0); // no indicator, no streak
  // the simulated parcel agrees with the formula
  const v = 23, t = { ...s, added: v };
  const b = createFlow(t);
  t.tap = 0.3;
  while (!b.fall.length) tick(t, b, DT);
  t.tap = 0;
  let seen = 0;
  for (let i = 0; i < 600; i++) {
    tick(t, b, DT);
    if (b.plumes.length && solutionColor(t, parcelVolume(t, b, b.plumes[0])).t > 0) seen += DT;
  }
  near(seen, streakSeconds(s, v), 0.05);
});

test("a titration by hand: stop at the first lasting pink, one drop past the equivalence point", () => {
  const s = loadSample({ ...initialState(), sample: 5 });
  s.indicator = "phenolphthalein";
  const b = createFlow(s);
  const ve = equivalenceVolume(s);
  pour(s, b, 1, () => s.added >= ve - 2);
  while (solutionColor(s, b.mixed).t === 0) { addTitrant(s, DROP); mixAll(s, b); }
  assert.ok(onTarget(s) && s.added >= ve);
  assert.equal(missionMet(s), false); // not declared yet
  endTitration(s);
  assert.equal(missionMet(s), true);
  assert.equal(verdict(s).tone, "good");
});

test("not swirling makes the colour late, so the same reflexes overshoot", () => {
  const run = agitation => {
    const s = { ...initialState(), indicator: "phenolphthalein", added: 23 };
    const b = createFlow(s);
    pour(s, b, 0.4, () => solutionColor(s, b.mixed).t > 0, agitation);
    return error(s);
  };
  assert.ok(run(0) > run(1) + 5 * DROP);
  assert.ok(run(1) < 0.2);
  // a stream stirs the flask by itself, so the meter does not trail far behind the burette
  const s = { ...initialState(), tap: 1 };
  const b = createFlow(s);
  for (let i = 0; i < 120 * 4; i++) tick(s, b, DT);
  assert.ok(s.added > 15 && s.added - b.mixed < 5, String(s.added - b.mixed));
});

test("pH at the equivalence point, for the prediction", () => {
  assert.equal(equivalenceSide(strong), "equal");
  assert.equal(equivalenceSide(weak), "above");
  for (let n = 1; n <= SAMPLES; n++) {
    assert.equal(equivalenceSide({ ...strong, ca: sampleConcentration(n) }), "equal");
    assert.equal(equivalenceSide({ ...weak, ca: sampleConcentration(n, "weak") }), "above");
  }
});

test("which indicator suits which acid, over the whole range of settings", () => {
  for (const ca of [0.05, 0.1, 0.15]) for (const va of [10, 25]) for (const cb of [0.1, 0.2]) {
    const s = { ...strong, ca, va, cb }, w = { ...weak, ca, va, cb };
    const fit = (x, indicator) => indicatorFit({ ...x, indicator });
    assert.deepEqual(["phenolphthalein", "methylOrange", "litmus"].map(i => fit(s, i)), ["good", "good", "good"]);
    assert.deepEqual(["phenolphthalein", "methylOrange", "litmus"].map(i => fit(w, i)), ["good", "early", "gradual"]);
  }
  assert.equal(indicatorFit(strong), "none");
});

test("the verdict says what happened", () => {
  const end = (over, added) => { const s = { ...initialState(), indicator: "phenolphthalein", ...over, added }; endTitration(s); return verdict(s); };
  assert.equal(end({}, 24.05).tone, "good");
  assert.match(end({}, 24.2).why, /quá 4 giọt/);
  assert.equal(end({}, 24.2).tone, "near");
  assert.match(end({}, 25).why, /quá 20 giọt.*lớn hơn thật/);
  assert.match(end({}, 30).why, /quá 6,00 mL/);
  assert.match(end({}, 20).why, /thiếu 4,00 mL.*nhỏ hơn thật/);
  assert.match(end({ indicator: "none" }, 30).why, /Không có chất chỉ thị/);
  const trap = end({ acid: "weak", indicator: "methylOrange" }, 7.5);
  assert.equal(trap.tone, "bad");
  // At pH 4,4 the acid is Ka/(Ka + 10^-4,4) = 30,5 % ionised (free H⁺ takes a further 0,05 %): 30 %, wherever the learner stopped.
  near(KA_ACETIC / (KA_ACETIC + 10 ** -4.4), 0.305, 1e-3);
  assert.match(trap.why, /3,1–4,4.*vàng khi mới có 30 %.*phenolphthalein/);
  assert.match(end({ acid: "weak", indicator: "methylOrange" }, 15).why, /30 %/);
  assert.match(end({ acid: "weak", indicator: "litmus" }, 23.5).why, /tím/);
});

test("missions: met and not met", () => {
  const s = initialState();
  assert.equal(missionMet(s), false);
  // 1. strong acid within 1 %
  Object.assign(s, { indicator: "phenolphthalein", added: 24.05 });
  assert.equal(missionMet(s), false); // not ended
  endTitration(s);
  assert.equal(missionMet(s), true);
  assert.equal(missionMet({ ...s, added: 24.6 }), false);
  assert.equal(missionMet({ ...s, source: "known" }), false);
  assert.equal(missionMet({ ...s, mission: "none" }), false);
  // 2. weak acid: right indicator and right volume
  startMission(s, "weak");
  assert.deepEqual([s.acid, s.source, s.indicator, s.added, s.ended, s.ca], ["weak", "mystery", "none", 0, false, sampleConcentration(1, "weak")]);
  const ve = equivalenceVolume(s);
  const at = (indicator, added) => missionMet({ ...s, indicator, added: Math.round(added * 20) / 20, ended: true });
  assert.equal(at("phenolphthalein", ve), true);
  assert.equal(at("methylOrange", ve), false);
  assert.equal(at("none", ve), false);
  assert.equal(at("phenolphthalein", ve * 1.03), false);
  // 3. the trap: methyl orange just turned yellow
  startMission(s, "trap");
  const yellow = volumeAt(s, 4.4);
  assert.equal(at("methylOrange", yellow + DROP), true);
  assert.equal(at("methylOrange", yellow - 0.5), false); // still orange
  assert.equal(at("methylOrange", ve), false); // ran on to the real equivalence point
  assert.equal(at("phenolphthalein", yellow + DROP), false);
  assert.ok(relativeError({ ...s, added: yellow }) < -0.6); // and the answer is badly wrong
  startMission(s, "constructor");
  assert.equal(s.mission, "none");
});

test("a new flask and the next sample", () => {
  const s = { ...initialState(), indicator: "litmus", tap: 0.5, added: 12, ended: true, guess: "above" };
  newFlask(s);
  assert.deepEqual([s.indicator, s.tap, s.added, s.ended, s.sample], ["none", 0, 0, false, 1]);
  nextSample(s);
  assert.deepEqual([s.sample, s.ca, s.guess], [2, sampleConcentration(2), "none"]);
  s.sample = SAMPLES;
  nextSample(s);
  assert.equal(s.sample, 1);
});

test("state from the host: saved states round-trip, forged ones are made safe", () => {
  const saved = { ...initialState(), mission: "weak", acid: "weak", ca: sampleConcentration(4, "weak"), sample: 4, indicator: "phenolphthalein", added: 12.35, guess: "above", stirrer: true };
  assert.deepEqual(restore(JSON.parse(JSON.stringify(saved))), saved);
  assert.equal(restore({ ...saved, tap: 1 }).tap, 0); // never starts pouring by itself
  assert.equal(restore({ ...saved, ca: 0.05 }).ca, sampleConcentration(4, "weak")); // the sample number decides
  assert.equal(restore({ source: "known", ca: 0.07 }).ca, 0.07);
  assert.equal(restore({ source: "known", mission: "strong" }).mission, "none");
  assert.equal(restore({ acid: "weak", mission: "strong" }).mission, "none");
  assert.equal(restore({ ended: true }).ended, false); // nothing was titrated
  for (const bad of [
    { added: -5 }, { added: 1e9 }, { added: NaN }, { added: "3" }, { va: 0 }, { cb: 0 }, { ca: -1, source: "known" }, { sample: 1e6 }, { sample: "x" },
    { acid: "toString" }, { indicator: "constructor" }, { mission: {} }, { guess: [] }, { ended: "yes", added: 5 }, { evil: 1, __proto__: { x: 1 } },
  ]) {
    const s = restore(bad);
    assert.deepEqual(Object.keys(s), Object.keys(initialState()));
    assert.ok(Number.isFinite(pH(s)) && s.added >= 0 && s.added <= BURETTE && equivalenceVolume(s) < BURETTE);
    assert.ok(SAMPLES >= s.sample && s.sample >= 1);
    const b = createFlow(s);
    s.tap = 1;
    for (let i = 0; i < 200; i++) tick(s, b, DT, 1);
    assert.ok(Number.isFinite(b.mixed));
    endTitration(s);
    assert.ok(verdict(s).why.length > 0);
  }
  assert.ok(FALL > 0);
});
