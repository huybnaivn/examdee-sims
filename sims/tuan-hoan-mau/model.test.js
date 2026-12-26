import test from "node:test";
import assert from "node:assert/strict";
import { initialState, heart, phaseAt, valves, step, tap, traced, PHASES, STATIONS } from "./model.js";
import * as M from "./model.js";

const near = (a, b, eps = 1e-9) => assert.ok(Math.abs(a - b) <= eps, `${a} ≉ ${b}`);

test("cardiac output = heart rate × stroke volume", () => {
  for (const [restRate, restSV, exercise] of [[75, 70, 0], [60, 90, 0], [80, 55, 50], [50, 100, 100]]) {
    const h = heart({ ...initialState(), restRate, restSV, exercise });
    near(h.output, (h.rate * h.sv) / 1000);
  }
  near(heart(initialState()).output, 5.25); // 75 nhịp/phút × 70 mL
});

test("cycle duration = 60 / rate, 0,8 s at 75 nhịp/phút, phases 0,1 + 0,3 + 0,4 s", () => {
  const h = heart(initialState());
  near(h.period, 0.8);
  near(heart({ ...initialState(), restRate: 60 }).period, 1);
  const seconds = PHASES.map(p => p.share * h.period);
  seconds.forEach((v, i) => near(v, [0.1, 0.3, 0.4][i]));
});

test("valve states per phase: atrial systole → ventricular systole → common diastole", () => {
  assert.equal(phaseAt(0.05).index, 0);
  assert.equal(phaseAt(0.3).index, 1);
  assert.equal(phaseAt(0.9).index, 2);
  assert.deepEqual(valves(0), { tricuspid: true, mitral: true, pulmonary: false, aortic: false });
  assert.deepEqual(valves(1), { tricuspid: false, mitral: false, pulmonary: true, aortic: true });
  assert.deepEqual(valves(2), { tricuspid: true, mitral: true, pulmonary: false, aortic: false });
  // the two sets of valves are never open together, so blood never flows backwards through the heart
  for (let i = 0; i < 3; i++) assert.notEqual(valves(i).tricuspid, valves(i).pulmonary);
});

test("step keeps t inside one cycle", () => {
  const s = initialState();
  for (let i = 0; i < 1000; i++) step(s, 1 / 120);
  assert.ok(s.t >= 0 && s.t < heart(s).period);
  near(s.t, (1000 / 120) % 0.8, 1e-6);
});

test("blood path order: pulmonary circuit then systemic circuit", () => {
  assert.deepEqual(
    STATIONS.map(x => x.name),
    ["Tâm nhĩ phải", "Tâm thất phải", "Động mạch phổi", "Mao mạch phổi", "Tĩnh mạch phổi",
     "Tâm nhĩ trái", "Tâm thất trái", "Động mạch chủ", "Mao mạch các cơ quan", "Tĩnh mạch chủ"],
  );
  // trace from the left ventricle all the way round, with one wrong tap on the way
  const s = initialState();
  const results = [];
  for (let k = 0; k < 10; k++) {
    if (k === 3) assert.equal(tap(s, 0).correct, false); // right atrium is not next after the body
    results.push(tap(s, (6 + k) % 10));
  }
  assert.ok(results.every(r => r.correct));
  assert.equal(results.at(-1).done, true);
  assert.equal(results.filter(r => r.done).length, 1);
  assert.equal(s.traceMistakes, 1);
  assert.deepEqual(traced(s), [6, 7, 8, 9, 0, 1, 2, 3, 4, 5]);
  // a tap after the goal starts a new trace
  assert.deepEqual(tap(s, 2), { correct: true, done: false });
  assert.equal(s.traceLen, 1);
});

test("exercise raises rate, stroke volume and output; rest pressure ≈ 120/80", () => {
  const rest = heart(initialState());
  near(rest.systolic, 120, 0.5);
  near(rest.diastolic, 80, 0.5);
  near(rest.mean, rest.diastolic + rest.pulse / 3);
  let prev = rest;
  for (const exercise of [25, 50, 75, 100]) {
    const h = heart({ ...initialState(), exercise });
    assert.ok(h.rate > prev.rate && h.sv > prev.sv && h.output > prev.output);
    prev = h;
  }
  near(prev.rate, 190);
  near(prev.sv, 98);
  assert.ok(prev.output > 3 * rest.output);
  assert.ok(prev.systolic > rest.systolic);
});

test("forged trace keys are harmless", () => {
  const s = { ...initialState(), traceStart: 99, traceLen: -5 };
  assert.deepEqual(traced(s), []);
  assert.deepEqual(tap(s, 4), { correct: true, done: false });
  assert.equal(tap(s, 42).correct, false);
});

// ---------- the reworked model ----------
const { RA, RV, PA, LUNG, PV, LA, LV, AO, BODY, VC, SCENES, GUESS_KEY, DONE_KEY, MUSCLE, REST, BLOOD, VESSELS, CAP, ALL_SEEN } = M;
const N = STATIONS.length;
const fresh = (over = {}) => ({ ...initialState(), ...over });
const vi = (n, digits = 1) => n.toLocaleString("vi-VN", { maximumFractionDigits: digits });
const put = (s, at) => Object.assign(s, at === VC ? { traceStart: -1, traceLen: 0 } : { traceStart: VC, traceLen: at + 2 }); // raft at a station
const beat = (s, { atria = true, wait = 1 } = {}) => { // squeeze like a learner; returns what the beat was worth
  if (atria) { M.squeeze(s, "atria"); for (let i = 0; i < 20; i++) M.stepPump(s, 0.01); }
  M.squeeze(s, "vent");
  let ended = null;
  for (let i = 0; i < 40 && !ended; i++) ended = M.stepPump(s, 0.01).ended;
  for (let i = 0; i < wait * 100; i++) M.stepPump(s, 0.01);
  return ended;
};

test("the raft moves only to the next station: from every station every other drop is refused with a reason", () => {
  for (let from = 0; from < N; from++) for (let to = 0; to < N; to++) {
    const s = put(fresh(), from);
    assert.equal(M.here(s), from);
    const r = M.drive(s, to);
    if (to === from) assert.deepEqual([r.ok, r.same, s.traceMistakes], [false, true, 0]);
    else if (to === (from + 1) % N) {
      assert.equal(r.ok, true, `${from}→${to}`);
      assert.equal(M.here(s), to);
    } else {
      assert.equal(r.ok, false, `${from}→${to}`);
      assert.equal(M.here(s), from); // never skips, never goes back
      assert.equal(s.traceMistakes, 1);
      assert.ok(r.why.length > 20 && !/undefined|null/.test(r.why), r.why);
    }
  }
  for (const bad of [-1, 10, 2.5, NaN, "1", null, undefined]) {
    const s = fresh();
    assert.equal(M.drive(s, bad).ok, false);
    assert.equal(s.traceMistakes, 0);
  }
});

test("the reasons for a refused drop are true", () => {
  const s = fresh({ namedA: true, namedB: true });
  for (let from = 0; from < N; from++) for (let to = 0; to < N; to++) {
    if (to === from || to === (from + 1) % N) continue;
    const why = M.whyNot(s, from, to), back = to === (from + N - 1) % N, skip = to === (from + 2) % N;
    assert.equal(/một chiều/.test(why), back, why);
    assert.equal(/bỏ sót một chặng/.test(why), skip, why);
    const valve = back && M.VALVE[to];
    assert.equal(why.includes(M.VALVE_NAME[valve] ?? "Van "), !!valve, why); // names exactly the valve in the way
    if (/vách ngăn/.test(why)) assert.notEqual(STATIONS[from].side, STATIONS[to].side);
    if (/từ phổi tới thẳng cơ quan/.test(why)) assert.ok([LUNG, PV].includes(from) && [AO, BODY].includes(to));
  }
  assert.match(M.whyNot(s, LUNG, BODY), /về tim/); // "blood goes straight from the lungs to the organs"
});

test("riddle names: the two vessels are named only after the raft has been there", () => {
  const s = fresh();
  assert.match(M.whyNot(s, VC, PA), /tim/);
  for (let from = 0; from < N; from++) for (let to = 0; to < N; to++) if (from !== to) assert.ok(!/động mạch phổi|tĩnh mạch phổi/.test(M.whyNot(s, from, to).replace("Van động mạch phổi", "")), M.whyNot(s, from, to));
  assert.deepEqual([M.nameOf(s, PA), M.nameOf(s, PV)], ["Mạch A", "Mạch B"]);
  for (const to of [RA, RV, PA]) M.drive(s, to);
  assert.deepEqual([M.nameOf(s, PA), M.nameOf(s, PV)], ["Động mạch phổi", "Mạch B"]);
  for (const to of [LUNG, PV]) M.drive(s, to);
  assert.equal(M.nameOf(s, PV), "Tĩnh mạch phổi");
});

test("artery = away from the heart, vein = towards it, whatever the oxygen; oxygen changes only in capillaries", () => {
  const inHeart = i => ["atrium", "ventricle"].includes(STATIONS[i].kind);
  STATIONS.forEach((x, i) => {
    const before = (i + N - 1) % N, after = (i + 1) % N;
    if (x.kind === "artery") assert.ok(STATIONS[before].kind === "ventricle" && !inHeart(after), x.name);
    if (x.kind === "vein") assert.ok(STATIONS[after].kind === "atrium" && !inHeart(before), x.name);
    if (x.kind === "atrium") assert.equal(STATIONS[after].side, x.side);
    if (M.rich(i) !== M.rich(before)) assert.equal(x.kind, "capillary", x.name);
    if (x.kind !== "capillary") assert.equal(x.name.startsWith("Động mạch"), x.kind === "artery");
  });
  assert.equal(M.rich(PA), false); // the artery with oxygen-poor blood
  assert.equal(M.rich(PV), true); // the vein with oxygen-rich blood
  assert.deepEqual([RA, RV, LA, LV].map(i => [STATIONS[i].side, M.rich(i)]), [["right", false], ["right", false], ["left", true], ["left", true]]);
});

test("a cell leaves a chamber only while its one-way valve is open", () => {
  for (let k = 0; k < 400; k++) {
    const x = k / 400, phase = phaseAt(x).index;
    assert.equal(M.gateOpen(RA, x), phase !== 1);
    assert.equal(M.gateOpen(LA, x), phase !== 1);
    assert.equal(M.gateOpen(RV, x), phase === 1);
    assert.equal(M.gateOpen(LV, x), phase === 1);
    for (const i of [PA, LUNG, PV, AO, BODY, VC]) assert.equal(M.gateOpen(i, x), true);
  }
});

test("mission 1: one whole round passes the heart exactly twice and finishes once", () => {
  const s = fresh();
  let done = 0;
  for (let round = 1; round <= 3; round++) {
    for (let k = 0; k < 9; k++) {
      assert.equal(s.rounds, round - 1);
      const r = M.drive(s, M.next(M.here(s)));
      assert.equal(r.ok, true);
      assert.equal(r.done, k === 8);
      done += r.done;
    }
    assert.equal(M.here(s), BODY);
    assert.equal(M.passes(s), 2);
    assert.equal(s.rounds, round);
    assert.match(M.arrive(s, BODY), /qua tim 2 lần/);
    M.newOrder(s);
    assert.equal(M.here(s), VC);
    assert.equal(M.passes(s), 0);
  }
  assert.equal(done, 3);
  assert.equal(s.organ, (MUSCLE + 3) % M.ORGANS.length);
  // in between: one pass through the right half, then one through the left
  const passesAt = i => M.passes(put(fresh(), i));
  assert.deepEqual([VC, RA, RV, PA, LUNG, PV, LA, LV, AO, BODY].map(passesAt), [0, 0, 1, 1, 1, 1, 1, 2, 2, 2]);
});

test("a full hand-squeezed beat pushes 70 mL out of each side; skipping the atria gives 50, hurrying gives less", () => {
  const s = fresh();
  assert.ok(M.isFull(s));
  const full = beat(s);
  near(full.stroke, 70, 1e-6);
  assert.equal(full.full, true);
  assert.ok(M.isFull(s));
  const lazy = beat(s, { atria: false });
  near(lazy.stroke, 50, 1e-6);
  assert.deepEqual([lazy.full, lazy.kicked, s.streak], [false, false, 0]);
  beat(s, { wait: 0.1 });
  const early = beat(s);
  assert.ok(early.stroke < 69 && early.kicked && !early.full, String(early.stroke));
  assert.equal(s.beats, 4);
  assert.match(M.pumpText(s, { ended: lazy }), /chưa bóp tâm nhĩ/);
  assert.match(M.pumpText(s, { ended: early }), /sớm quá/);
});

test("the muscle cannot be squeezed again while it is squeezing, and an empty ventricle gives nothing", () => {
  const s = fresh();
  M.squeeze(s, "vent");
  assert.equal(M.squeeze(s, "vent").why, "busy");
  assert.equal(M.squeeze(s, "atria").why, "busy");
  while (s.beat === "vent") M.stepPump(s, 0.01);
  assert.equal(M.squeeze(s, "vent").why, "dry");
  M.squeeze(s, "atria");
  assert.equal(M.squeeze(s, "atria").why, "busy");
  while (s.beat === "atria") M.stepPump(s, 0.01);
  assert.equal(M.squeeze(s, "atria").why, "empty");
  assert.equal(M.squeeze(s, "sideways").ok, false);
});

test("mission 2: five full beats in a row, and only in a row", () => {
  const s = fresh();
  for (let k = 1; k <= 4; k++) { beat(s); assert.equal(s.streak, k); }
  assert.ok(s.streak < M.STREAK);
  beat(s, { atria: false });
  assert.equal(s.streak, 0);
  for (let k = 1; k <= 5; k++) beat(s);
  assert.equal(s.streak, M.STREAK);
  near(s.pumped, 9 * 70 + 50, 1e-6);
});

test("squeezing as fast as the heart allows never drains the atria", () => {
  const s = fresh();
  for (let k = 0; k < 200; k++) {
    while (!M.isFull(s)) M.stepPump(s, 1 / 480);
    M.squeeze(s, "atria"); M.squeeze(s, "vent"); // both at once: the quickest full beat there is
    near(s.lastStroke, 70, 0.6);
    while (s.beat === "vent") M.stepPump(s, 1 / 480);
    assert.ok(s.atr > 40, `beat ${k}: ${s.atr} mL`);
  }
  assert.equal(s.streak, 200);
});

test("blood is only moved: 5 L in the body at every instant, both sides equal, in = out over a beat", () => {
  const s = fresh();
  near(M.bloodMap(s).total, BLOOD);
  let out = 0, back = 0;
  for (let i = 0; i < 2000; i++) {
    if (i % 97 === 0) M.squeeze(s, "atria");
    if (i % 97 === 14) M.squeeze(s, "vent");
    const before = s.fill + s.atr, r = M.stepPump(s, 0.01), map = M.bloodMap(s);
    near(s.fill + s.atr, before + r.back - r.out, 1e-9); // what stays is what came in less what went out
    near(map.total, BLOOD, 1e-6);
    assert.deepEqual([map.ra, map.rv], [map.la, map.lv]);
    assert.ok(map.lungs > 0 && map.body > 0);
    out += r.out; back += r.back;
  }
  near(out, back, 71); // never apart by more than the one beat under way
});

test("one minute at rest: 5,25 L from each side, more than the 5 L there are, one lap ≈ 57 s, not one mL new", () => {
  const m = M.oneMinute();
  assert.equal(m.beats, 75);
  near(m.each, 5.25);
  assert.ok(m.each > BLOOD / 1000);
  near(m.lap, (5 / 5.25) * 60);
  assert.equal(Math.round(m.lap), 57);
  near(M.HOUR_GAP, (1 * 75 * 60) / 1000); // 1 mL per beat for an hour
});

const eachDay = fn => {
  for (const scene of SCENES) for (let rate = M.RATE.min; rate <= M.TOP_RATE[scene]; rate++) {
    for (let lumen = M.LUMEN.min; lumen <= (scene === "narrow" ? M.LUMEN.max : M.LUMEN.min); lumen += M.LUMEN.step) {
      const s = fresh({ place: "day", scene, rate, lumen, [GUESS_KEY[scene]]: "same" });
      fn(s, M.day(s), scene);
    }
  }
};

test("mission 3: in every state cardiac output = rate × stroke volume, and the organs share exactly that", () => {
  eachDay((s, d) => {
    near(d.output, (d.rate * d.sv) / 1000, 1e-12);
    near(d.period, 60 / d.rate);
    near(d.flows.reduce((a, b) => a + b, 0), d.output * 1000, 1e-6);
    near(d.need.reduce((a, b) => a + b, 0), d.target * 1000, 1e-6);
    assert.ok(d.flows.every(q => q > 0) && d.need.every(q => q > 0));
    assert.ok(d.systolic > d.mean && d.mean > d.diastolic && d.diastolic > 20 && d.systolic < 260, `${s.scene} ${s.rate} ${s.lumen}: ${d.systolic}/${d.diastolic}`);
  });
});

test("before the guess everyone is at rest: 5,25 L/phút, about 120/80 mmHg", () => {
  for (const scene of SCENES) {
    const d = M.day(fresh({ scene, rate: 150 }));
    near(d.output, 5.25);
    near(d.target, 5.25, 1e-9);
    assert.deepEqual([Math.round(d.systolic), Math.round(d.diastolic)], [120, 80]);
    assert.equal(M.daySolved(fresh({ scene })), false);
  }
});

test("mission 3: running needs a much faster heart, giving blood a slightly faster one", () => {
  const rates = scene => Array.from({ length: M.TOP_RATE[scene] - 49 }, (_, i) => 50 + i).filter(rate => M.daySolved(fresh({ scene, rate, [GUESS_KEY[scene]]: "faster" })));
  const run = rates("run"), give = rates("give");
  assert.ok(run[0] > 120 && run.at(-1) < 200, String(run));
  assert.ok(give[0] > REST.rate && give.at(-1) < 90, String(give));
  assert.equal(run.length, run.at(-1) - run[0] + 1);
  // giving 350 mL leaves 4,65 L and proportionally less blood per beat
  const d = M.day(fresh({ scene: "give", guessGive: "faster" }));
  assert.equal(d.blood, BLOOD - M.DONATED);
  near(d.sv / d.blood, REST.sv / BLOOD);
  assert.ok(M.day(fresh({ guessRun: "faster" })).sv > REST.sv); // running: also more per beat
});

test("mission 3: with a narrow artery no heart rate helps, widening it does", () => {
  const s = fresh({ scene: "narrow", guessNarrow: "short" });
  for (s.rate = 50; s.rate <= M.TOP_RATE.narrow; s.rate++) {
    assert.equal(M.daySolved(s), false);
    assert.ok(M.day(s).muscle < 0.5);
  }
  s.rate = 110;
  assert.ok(M.day(s).mean > M.day({ ...s, rate: 75 }).mean); // it only raises the pressure
  s.rate = REST.rate;
  const share = [];
  for (s.lumen = 40; s.lumen <= 100; s.lumen += 5) share.push(M.day(s).muscle);
  for (let i = 1; i < share.length; i++) assert.ok(share[i] > share[i - 1]);
  near(share.at(-1), 1, 1e-9);
  assert.equal(M.daySolved({ ...s, lumen: 90 }), true);
  assert.equal(M.daySolved({ ...s, lumen: 90, rate: 110 }), false); // wide but racing
});

test("mission 3 is finished only when all three scenes are", () => {
  for (let m = 0; m < 8; m++) assert.equal(M.dayDone(fresh({ doneRun: !!(m & 1), doneGive: !!(m & 2), doneNarrow: !!(m & 4) })), m === 7);
});

test("the driver's words agree with the numbers in every state of mission 3", () => {
  eachDay((s, d, scene) => {
    const text = M.dayText(s), solved = M.daySolved(s), at = `${scene} ${s.rate} ${s.lumen}: ${text}`;
    assert.ok(!/NaN|undefined|Infinity/.test(text), at);
    assert.equal(/^(Đủ rồi!|Mạch rộng ra)/.test(text), solved, at);
    if (/mới nhận|chỉ nhận/.test(text)) assert.ok(scene === "narrow" ? Math.round(d.muscle * 100) < 90 : d.ratio < 0.95, at);
    if (/nhiều hơn mức cần/.test(text)) assert.ok(d.ratio > 1.05, at);
    if (/huyết áp tăng/.test(text)) assert.ok(d.mean > 93.5 && d.rate > REST.rate, at);
    if (/đập nhanh quá/.test(text)) assert.ok(d.rate > REST.rate, at);
    if (/chậm quá/.test(text)) assert.ok(d.rate < REST.rate, at);
    if (/tim đập nhanh hơn một chút/.test(text)) assert.ok(d.rate > REST.rate && d.rate < 90, at);
    if (/gấp/.test(text)) assert.ok(text.includes(`gấp ${vi(d.output / 5.25)} lần`), at);
    const nums = text.match(/mới nhận ([\d,]+) L máu mỗi phút, cần khoảng ([\d,]+) L/);
    if (nums) assert.ok(parseFloat(nums[1].replace(",", ".")) < parseFloat(nums[2].replace(",", ".")), at); // never "3,3, needs 3,3"
    const over = text.match(/đang bơm ([\d,]+) L mỗi phút, nhiều hơn mức cần là ([\d,]+) L/);
    if (over) assert.ok(parseFloat(over[1].replace(",", ".")) > parseFloat(over[2].replace(",", ".")), at);
    if (/Người bị|hẹp mạch/.test(text)) assert.match(text, /hỏi bác sĩ/);
  });
});

test("along the vessels: same flow everywhere, pressure only falls, slowest in the capillaries, faster again in the veins", () => {
  let last = Infinity, slowest = [Infinity, 0];
  for (let x = 0; x <= VESSELS.length + 1e-9; x += 0.01) {
    const v = M.river(x);
    near((v.speed / 10) * v.area, M.FLOW, 1e-9); // cm/s × cm²
    assert.ok(v.mean < last, String(x));
    assert.ok(v.systolic >= v.mean && v.mean >= v.diastolic && v.diastolic > 0);
    last = v.mean;
    if (v.speed < slowest[0]) slowest = [v.speed, v.stage];
  }
  near(M.FLOW * 60, 5250); // mL/phút: the cardiac output at rest
  assert.equal(slowest[1], CAP);
  const mid = VESSELS.map((_, i) => M.river(i + 0.5));
  assert.equal(Math.max(...mid.map(v => v.area)), mid[CAP].area);
  for (let i = 1; i < mid.length; i++) assert.ok(i <= CAP ? mid[i].speed < mid[i - 1].speed : mid[i].speed > mid[i - 1].speed);
  assert.deepEqual([Math.round(M.river(0).systolic), Math.round(M.river(0).diastolic)], [120, 80]);
  assert.equal(new Set(mid.map(v => M.speedText(v.speed))).size, mid.length); // no two stretches read the same
  for (const bad of [NaN, -5, 99, undefined, "x"]) assert.ok(Number.isFinite(M.river(bad).speed));
});

test("mission 4: seven stretches measured and the right reason", () => {
  const s = fresh({ place: "river" });
  assert.match(M.riverText(s), /Đoán trước/);
  const hit = new Set();
  for (s.probe = 0; s.probe <= 100; s.probe += 0.5) {
    const i = M.measuring(s);
    if (i >= 0) { hit.add(i); s.seen |= 1 << i; }
  }
  assert.equal(hit.size, 7);
  assert.equal(s.seen, ALL_SEEN);
  assert.equal(M.seenCount(s), 7);
  for (const why of ["none", "far", "tiny", "area"]) assert.equal(M.riverDone({ ...s, whySlow: why }), why === "area");
  for (let i = 0; i < 7; i++) {
    const part = { ...s, seen: ALL_SEEN & ~(1 << i), whySlow: "area" };
    assert.equal(M.riverDone(part), false);
    assert.match(M.riverText({ ...part, whySlow: "none" }), /Còn 1 đoạn/);
  }
  assert.ok(M.river(6.5).speed > M.river(3.5).speed); // what "far from the heart" is answered with
});

test("a guess is locked once its answer is showing, not before", () => {
  const open = M.locked(fresh());
  for (const q of M.QUESTIONS) {
    assert.equal(open[q], false, q);
    assert.ok(M.ANSWERS[q], q);
  }
  assert.equal(M.locked(fresh({ traceStart: VC, traceLen: 9 })).guessPass, true); // second pass seen
  assert.equal(M.locked(fresh({ namedA: true })).guessA, true);
  assert.equal(M.locked(fresh({ beats: 1 })).guessSide, true);
  assert.equal(M.locked(fresh({ guessRun: "same", rate: 90 })).guessRun, true);
  assert.equal(M.locked(fresh({ guessRun: "same", rate: 75 })).guessRun, false);
});

test("sanitize: junk in, a playable state out; an honest state comes back unchanged", () => {
  const base = initialState();
  for (const junk of [undefined, null, 7, "x", [], {}, { fill: NaN }]) assert.deepEqual(M.sanitize(junk), base);
  assert.deepEqual(M.sanitize(base), base);
  const s = M.sanitize({
    place: "moon", driver: 3, organ: 99, traceStart: 4, traceLen: 1e9, traceMistakes: -3, rounds: "many", beat: "vent", beatT: 9, fill: 1e9, atr: -1,
    lastStroke: 1e9, scene: "narrow", guessNarrow: "short", rate: 9999, lumen: -4, probe: Infinity, seen: 3, whySlow: "area", minute: true, evil: 1, __proto__: { x: 1 },
  });
  assert.deepEqual(Object.keys(s).sort(), Object.keys(base).sort());
  assert.equal(s.place, "ride");
  assert.equal(s.rate, M.TOP_RATE.narrow);
  assert.equal(s.lumen, 40);
  assert.equal(s.whySlow, "none"); // not everything has been measured
  assert.equal(s.minute, false); // nobody was asked yet
  assert.equal(M.riverDone(s), false);
  assert.ok(s.fill >= M.ESV - 1e-9 && s.fill <= M.PASSIVE + M.KICK);
  assert.equal(M.here(s), BODY);
});

test("a restored state wins nothing by itself, however long it runs", () => {
  for (const beatNow of ["rest", "atria", "vent"]) for (const kicked of [true, false]) {
    const s = M.sanitize({ place: "pump", beat: beatNow, beatT: 0.15, kicked, streak: 4, beats: 4, pumped: 280, lastStroke: 70, fill: 110 });
    assert.equal(s.streak, 4);
    for (let i = 0; i < 2000; i++) assert.equal(M.stepPump(s, 0.01).ended, null);
    assert.deepEqual([s.streak, s.beats, s.pumped], [4, 4, 280]);
    beat(s); // the learner's own next full beat still counts
    if (!kicked) assert.equal(s.streak, 5);
  }
});

test("the manifest describes every key of the state and nothing else", async () => {
  const { readFile } = await import("node:fs/promises");
  const manifest = JSON.parse(await readFile(new URL("./manifest.json", import.meta.url)));
  assert.deepEqual(Object.keys(manifest.state).sort(), Object.keys(initialState()).sort());
});

test("seeded fuzz: random play and random forged states never break the model or lose blood", () => {
  let seed = 20240917;
  const rnd = () => ((seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) / 2 ** 32);
  const any = list => list[Math.floor(rnd() * list.length)];
  const enums = { place: M.PLACES, scene: SCENES, beat: ["rest", "atria", "vent"], guessRun: ["none", "same"], guessGive: ["none", "faster"], guessNarrow: ["none", "short"], guessBlood: ["none", "same"], whySlow: ["none", "far", "tiny", "area"] };
  const check = (s, note) => {
    for (const [k, v] of Object.entries(s)) if (typeof v === "number") assert.ok(Number.isFinite(v), `${note}: ${k} = ${v}`);
    near(M.bloodMap(s).total, BLOOD, 1e-6);
    assert.ok(s.fill >= M.ESV - 1e-6 && s.fill <= M.PASSIVE + M.KICK + 1e-6, `${note}: fill ${s.fill}`);
    assert.ok(s.atr >= M.ATR.min - 1e-6 && s.atr <= M.ATR.max + 1e-6, `${note}: atr ${s.atr}`);
    assert.ok(M.passes(s) <= 2 && M.here(s) >= 0 && M.here(s) < N);
    const v = M.vitals(s);
    near(v.output, (v.rate * v.sv) / 1000, 1e-9);
    for (const text of [M.dayText(s), M.riverText(s), M.pumpText(s, null), M.arrive(s, M.here(s))]) assert.ok(text && !/NaN|undefined/.test(text), `${note}: ${text}`);
  };
  for (let game = 0; game < 300; game++) {
    const forged = {};
    for (const [k, v] of Object.entries(initialState())) {
      if (rnd() < 0.5) continue;
      forged[k] = enums[k] ? any(enums[k]) : typeof v === "boolean" ? rnd() < 0.5 : typeof v === "number" ? any([rnd() * 200 - 50, 1e12, -1e12, NaN, Infinity, "7", null]) : any(["none", "zzz", 5]);
    }
    let s = M.sanitize(game % 3 ? forged : {});
    check(s, `game ${game} start`);
    for (let k = 0; k < 120; k++) {
      const move = any(["drive", "next", "atria", "vent", "time", "time", "rate", "order", "save", "tap"]);
      if (move === "drive") M.drive(s, Math.floor(rnd() * 12) - 1);
      if (move === "next") M.drive(s, M.next(M.here(s)));
      if (move === "atria" || move === "vent") M.squeeze(s, move);
      if (move === "time") { const dt = rnd() * 0.05; for (let i = 0; i < 20; i++) M.stepPump(s, dt); step(s, dt); }
      if (move === "rate") { s.scene = any(SCENES); s.rate = Math.min(M.topRate(s), 50 + Math.floor(rnd() * 151)); s.lumen = 40 + 5 * Math.floor(rnd() * 13); }
      if (move === "order") M.newOrder(s);
      if (move === "tap" && rnd() < 0.2) tap(s, Math.floor(rnd() * 12) - 1);
      if (move === "save") { if (M.traced(s)[0] === VC || !s.traceLen) { const at = M.here(s); s = M.sanitize(JSON.parse(JSON.stringify(s))); assert.equal(M.here(s), at); } }
      check(s, `game ${game} move ${k} ${move}`);
    }
  }
});
