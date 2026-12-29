import test from "node:test";
import assert from "node:assert/strict";
import {
  WORLDS, G, RHO, SOUND, OBJECTS, SHELF, terminalSpeed, fall, timeToFall, fallTime, motion, strobe,
  GUESSES, LIFT, FLAG, CART, CARTSPEED, TUBE, STROKES, SHAFT, BELL, BELL_GAP, BELL_KEYS, EVEN, ROPE, WELLS, WELL_OK, JUMP, CANOPY, INTERVALS, RANGES,
  JOBS, JOB_IDS, initialState, snap, partOf, startJob, locked, canChange, choose, hang, place, airLeft, env, depthOf, splashTimes, watch, distanceIn,
  FALLING_SPEED, canopySpeed, chuteSpeed, jump, newRun, openChute, stepRun, pace, paceText, cartOffset, cartAt, fx, nice, massText, airText, compare, rhythm, tryRope, outcome, settles, sanitize,
} from "./model.js";

const near = (a, b, rel = 1e-9) => assert.ok(Math.abs(a - b) <= rel * Math.max(1, Math.abs(b)), `${a} ≉ ${b}`);
const VACUUM = { g: G, rho: 0, height: 5 };
const AIR = { g: G, rho: RHO, height: 5 };
/** A job with an answer picked and some settings changed. */
const at = (job, part = 0, guess = "a", over = {}) => { const s = startJob(initialState(), job, part); choose(s, guess); return Object.assign(s, over); };
/** Let it fall to the end in steps of dt and list what happened. */
const play = (s, dt = 1 / 120, open = null) => {
  const run = newRun(s), seen = [];
  for (let n = 0; !run.done; n++) {
    assert.ok(n < 1e6, "never ends");
    if (open !== null && run.jump?.openAt === null && run.t >= open) openChute(run);
    seen.push(...stepRun(run, dt));
  }
  return { run, seen, result: outcome(s, run) };
};
const range = ({ min, max, step }) => Array.from({ length: Math.round((max - min) / step) + 1 }, (_, i) => snap(min + i * step, { min, max, step }));
const num = t => Number(t.replace("−", "-").replace(",", "."));

// ---------- falling ----------
test("no air: t = √(2h/g), v = g·t, v² = 2gh for every object, whatever its mass", () => {
  for (const { g } of Object.values(WORLDS)) {
    for (const height of [1, 5, 20]) {
      const e = { g, rho: 0, height };
      for (const name of Object.keys(OBJECTS)) {
        const T = fallTime(e, name);
        near(T, Math.sqrt((2 * height) / g));
        near(motion(e, name, T).v, g * T);
        near(motion(e, name, T).v ** 2, 2 * g * height);
        near(motion(e, name, T / 2).v, (g * T) / 2);
        near(motion(e, name, T / 2).h, height - (g * (T / 2) ** 2) / 2);
      }
    }
  }
});

test("gravity: Earth 9,8 as in the textbook, Moon 1,62; the Moon drop takes longer", () => {
  assert.equal(G, 9.8);
  assert.equal(WORLDS.moon.g, 1.62);
  const free = over => ({ ...startJob(initialState(), "free"), ...over });
  assert.equal(env(free({ place: "earth" })).g, 9.8);
  assert.equal(env(free({ place: "moon" })).g, 1.62);
  near(fallTime({ g: 1.62, rho: 0, height: 5 }, "steel") / fallTime(VACUUM, "steel"), Math.sqrt(9.8 / 1.62));
  // off Earth the drop is always in an empty tube, whatever `air` says
  for (const place of Object.keys(WORLDS)) for (const air of [true, false]) assert.equal(env(free({ place, air })).rho, place === "earth" && air ? RHO : 0);
});

test("air: a light, wide object reaches the terminal speed √(2mg/(ρ·C·A))", () => {
  for (const name of ["feather", "paper"]) {
    const o = OBJECTS[name], e = { ...AIR, height: 20 };
    const vt = Math.sqrt((2 * o.mass * G) / (RHO * o.drag * o.area));
    near(terminalSpeed(e, name), vt);
    const end = motion(e, name, fallTime(e, name));
    near(end.v, vt, 1e-6);
    assert.ok(end.v <= vt);
  }
  assert.equal(terminalSpeed(VACUUM, "feather"), Infinity);
});

test("air: from rest the speed is v_t·tanh(g·t/v_t)", () => {
  for (const name of Object.keys(OBJECTS)) {
    const vt = terminalSpeed(AIR, name);
    for (const t of [0, 0.01, 0.3, 1, 4]) near(fall(G, vt, t).v, vt * Math.tanh((G * t) / vt));
  }
});

test("air: the feather and the flat sheet fall slower than the steel ball", () => {
  const steel = fallTime(AIR, "steel");
  assert.ok(fallTime(AIR, "feather") > 3 * steel);
  assert.ok(fallTime(AIR, "paper") > 3 * steel);
  assert.ok(fallTime(AIR, "pong") > steel);
  // the dense steel ball is barely affected over a few metres
  near(steel, Math.sqrt(10 / G), 0.01);
  assert.ok(steel > Math.sqrt(10 / G));
});

test("air: the closed form obeys m·dv/dt = m·g − ½·ρ·C·A·v² and dy/dt = v", () => {
  const e = { ...AIR, height: 20 }, d = 1e-5;
  for (const name of Object.keys(OBJECTS)) {
    const o = OBJECTS[name], T = fallTime(e, name);
    near(motion(e, name, T).fallen, 20, 1e-9);
    for (const t of [0.1 * T, 0.5 * T, 0.9 * T]) {
      const a = motion(e, name, t - d), b = motion(e, name, t + d), v = motion(e, name, t).v;
      near((b.v - a.v) / (2 * d), G - (RHO * o.drag * o.area * v * v) / (2 * o.mass), 1e-5);
      near((b.fallen - a.fallen) / (2 * d), v, 1e-5);
    }
  }
});

test("a step-by-step integration at two step sizes agrees with the formulas, without and with air, from rest and not", () => {
  const march = (vt, v0, t, fineness) => { // midpoint rule
    let v = v0, y = 0;
    const acc = u => G * (1 - (vt === Infinity ? 0 : (u / vt) ** 2));
    // the step is a share of the time in which the speed changes: a feather thrown down at 30 m/s is stopped within 2 ms
    const scale = vt === Infinity ? 1 : vt / G / (1 + v0 / vt);
    const n = Math.ceil((t * fineness) / scale), dt = t / n;
    for (let i = 0; i < n; i++) { const m = v + (acc(v) * dt) / 2; y += m * dt; v += acc(m) * dt; }
    return { v, y };
  };
  for (const vt of [Infinity, terminalSpeed(AIR, "feather"), terminalSpeed(AIR, "paper"), terminalSpeed(AIR, "wood"), 27]) {
    for (const v0 of [0, 3, 30]) for (const t of [0.5, 2]) {
      const exact = fall(G, vt, t, v0);
      const rough = march(vt, v0, t, 20), fine = march(vt, v0, t, 200);
      near(rough.v, exact.v, 1e-3); near(rough.y, exact.y, 1e-3);
      near(fine.v, exact.v, 1e-5); near(fine.y, exact.y, 1e-5);
    }
  }
});

test("timeToFall is the inverse of the distance, also with a starting speed", () => {
  for (const vt of [Infinity, 0.8, 5, 27, 300]) for (const v0 of [0, 0.5, 4, 40]) for (const h of [0.01, 1, 20, 300]) {
    near(fall(G, vt, timeToFall(G, vt, h, v0), v0).y, h, 1e-7);
  }
  assert.equal(timeToFall(G, 5, 0), 0);
});

test("no air: distances in successive equal intervals follow 1 : 3 : 5 : 7", () => {
  for (const name of ["steel", "feather"]) {
    const marks = strobe({ ...VACUUM, height: 20 }, name, 0.2);
    assert.ok(marks.length >= 6);
    const gaps = marks.slice(1).map((y, i) => y - marks[i]);
    gaps.slice(0, 5).forEach((gap, i) => near(gap / gaps[0], 2 * i + 1));
    near(gaps[0], (G * 0.2 ** 2) / 2);
  }
  // in air the feather soon covers equal distances in equal intervals instead
  const air = strobe({ ...AIR, height: 20 }, "feather", 0.5);
  near((air[9] - air[8]) / (air[8] - air[7]), 1, 1e-3);
});

test("strobe marks stop at the current time and at the ground", () => {
  const e = { ...VACUUM, height: 2 };
  assert.equal(strobe(e, "steel", 0.1, 0).length, 1);
  assert.equal(strobe(e, "steel", 0.1, 0.35).length, 4);
  assert.equal(strobe(e, "steel", 0.1).length, 7); // lands at 0,639 s
  assert.ok(strobe(e, "steel", 0.1).every(y => y <= 2));
});

test("before the drop everything is at rest up there; after landing it stays on the ground", () => {
  for (const name of SHELF) {
    assert.deepEqual(motion(AIR, name, 0), { fallen: 0, h: 5, v: 0, landed: false });
    const m = motion(AIR, name, 99);
    assert.equal(m.h, 0);
    assert.equal(m.landed, true);
  }
});

// ---------- a drop on the stage ----------
test("the frame rate changes nothing: every event has the same exact moment", () => {
  const sets = [at("race"), at("race", 1), at("pump", 0, "c", { strokes: 2 }), at("bells"), at("well"), at("cart", 0, "b"), at("chute", 0, "b")];
  for (const s of sets) {
    const fine = play(s, 1 / 1000), rough = play(s, 1 / 7), once = play(s, 1e9);
    assert.deepEqual(rough.seen, fine.seen);
    assert.deepEqual(once.seen, fine.seen);
    assert.equal(rough.result.text, fine.result.text);
    for (let i = 1; i < fine.seen.length; i++) assert.ok(fine.seen[i].t >= fine.seen[i - 1].t);
    assert.equal(stepRun(fine.run, 1).length, 0, "nothing after the end");
  }
});

test("playing speed: slow for short drops, fast for long waits, always with a name", () => {
  const s = at("race");
  assert.equal(pace(newRun(s)), 0.25);
  assert.equal(paceText(0.25), "Quay chậm 4 lần");
  assert.equal(paceText(1), "Đúng tốc độ thật");
  assert.equal(paceText(3), "Tua nhanh 3 lần");
  assert.equal(pace(newRun(at("bells"))), 1); // the rhythm must be heard as it is
  assert.equal(pace(newRun(at("well"))), 1);
  const run = newRun(at("chute", 0, "b"));
  assert.equal(pace(run), 1);
  stepRun(run, 5); openChute(run); stepRun(run, 0.5);
  assert.equal(pace(run), 1);
  stepRun(run, 2);
  assert.equal(pace(run), 3);
  stepRun(run, 40);
  assert.equal(pace(run), 8);
});

// ---------- job 1 ----------
test("race: the heavy ball does land first, by a few thousandths of a second from 2 m, and by much more from 20 m", () => {
  const s = at("race", 0, "c");
  near(OBJECTS.steel.mass / OBJECTS.wood.mass, 11, 1e-9);
  assert.equal(OBJECTS.steel.area, OBJECTS.wood.area);
  const c = compare(newRun(s));
  assert.equal(c.quick, "bi thép");
  assert.equal(c.gapText, "0,003 s");
  assert.ok(play(s).result.met);
  s.height = 20;
  assert.ok(compare(newRun(s)).gap > 0.08);
  const far = play(s).result;
  assert.equal(far.met, false); // another height does not answer the question
  assert.match(far.text, /^Từ 20 m: bi thép chạm đất trước 0,09\d s/);
});

test("race: the same sheet of paper falls about three times faster when it is crumpled", () => {
  assert.equal(OBJECTS.paper.mass, OBJECTS.crumple.mass);
  const { run, result } = play(at("race", 1, "a"));
  assert.ok(result.met);
  assert.ok(run.times[1] / run.times[0] > 2.5 && run.times[1] / run.times[0] < 3.5);
  assert.ok(play(at("race", 1, "a", { obj1: "paper", obj2: "crumple" })).result.met, "left and right do not matter");
  assert.equal(play(at("race", 1, "a", { obj1: "steel" })).result.met, false);
});

test("words about two things agree with the clocks for every pair, height and place", () => {
  for (const height of range(LIFT)) for (const obj1 of SHELF) for (const obj2 of SHELF) for (const [place, air] of [["earth", true], ["earth", false], ["moon", true], ["jupiter", true]]) {
    const s = Object.assign(startJob(initialState(), "free"), { obj1, obj2, height, place, air });
    const run = newRun(s), c = compare(run), { text } = outcome(s, run);
    const shown = run.times.map(t => fx(t, 3));
    assert.doesNotMatch(text, /NaN|undefined|Infinity|−/);
    if (obj1 === obj2 || !env(s).rho) {
      assert.equal(shown[0], shown[1]);
      assert.match(text, /cùng lúc/);
      if (obj1 !== obj2) near(num(text.match(/≈ ([\d,]+) m\/s²/)[1]), env(s).g, 0.01);
    } else {
      assert.doesNotMatch(text, /cùng lúc/);
      const [q, l] = run.times[0] < run.times[1] ? [obj1, obj2] : [obj2, obj1];
      assert.ok(text.toLowerCase().startsWith(OBJECTS[q].mid));
      assert.ok(terminalSpeed(env(s), l) < terminalSpeed(env(s), q), "the one behind is held back more for its weight");
      if (shown[0] === shown[1]) assert.match(text, /chưa tới 0,001 s/);
      else near(num(text.match(/trước ([\d,]+) s/)[1]), Math.abs(num(shown[0]) - num(shown[1])), 1e-9);
      assert.doesNotMatch(c.leftText, /^0(,0+)? /);
    }
  }
});

// ---------- job 2 ----------
test("pump: each stroke takes three quarters of what is left; the feather comes closer every time and ends almost level", () => {
  let last = Infinity;
  for (let strokes = 0; strokes <= STROKES; strokes++) {
    const s = at("pump", 0, "c", { strokes });
    near(env(s).rho, RHO * 0.25 ** strokes);
    const { run, result } = play(s), c = compare(run);
    assert.ok(c.exact < last); last = c.exact;
    assert.equal(c.late, "lông chim");
    assert.equal(result.met, strokes >= 5);
    assert.equal(result.met, c.gap <= 0.01 + 1e-9);
    assert.ok(result.text.includes(c.gapText));
    if (strokes) assert.ok(result.text.includes(airText(strokes)));
  }
  assert.equal(TUBE, 3);
  assert.deepEqual([0, 1, 2, 3, 4, 5, 6, 7].map(airText), ["100%", "25%", "6,3%", "1,6%", "0,4%", "0,1%", "0,02%", "0,006%"]);
  assert.ok(airLeft(STROKES) > 0, "a pump never empties the tube");
});

// ---------- job 3 ----------
test("bells: equal gaps ring faster and faster; gaps close to 1 : 3 : 5 : 7 ring evenly", () => {
  const even = play(at("bells", 0, "a"));
  assert.equal(even.result.met, false);
  const beats = rhythm(at("bells"), even.run).beats;
  for (let i = 1; i < 4; i++) assert.ok(beats[i] < beats[i - 1]);
  assert.match(even.result.text, /Chuông 1 kêu muộn: kéo nó lên/);
  const T = SHAFT / 16;
  const right = at("bells", 0, "b", { bell1: snap(T, BELL), bell2: snap(4 * T, BELL), bell3: snap(9 * T, BELL) });
  assert.ok(play(right).result.met);
  for (const letter of ["a", "b", "c"]) assert.equal(play(at("bells", 0, letter)).result.met, false, "no guess solves it by itself");
});

test("bells: whatever is called even really is close to 1 : 3 : 5 : 7, and the advice always points the right way", () => {
  const e = { g: G, rho: RHO, height: SHAFT };
  const ring = d => fallTime(e, "steel", d);
  let good = 0;
  for (let a = 4; a <= 40; a++) for (let b = Math.max(a + 10, 20); b <= 90; b += 1) for (let c = Math.max(b + 10, 80); c <= 140; c += 1) {
    const s = { ...at("bells"), bell1: a / 10, bell2: b / 10, bell3: c / 10 };
    const rings = [ring(a / 10), ring(b / 10), ring(c / 10), ring(SHAFT)];
    const r = rhythm(s, { rings });
    if (r.ok) { good++; r.gaps.forEach((d, i) => assert.ok(Math.abs(d / (SHAFT / 16) / (2 * i + 1) - 1) < 0.15)); continue; }
    const { text } = outcome(s, { rings, env: e });
    const [, n, way] = text.match(/Chuông (\d) kêu (muộn|sớm)/);
    assert.equal(rings[n - 1] > (n * rings[3]) / 4, way === "muộn");
    const [, long, short] = text.match(/dài nhất ([\d,]+) s, ngắn nhất ([\d,]+) s/);
    assert.notEqual(long, short);
  }
  assert.ok(good > 50);
  assert.ok(EVEN < rhythm(at("bells"), newRun(at("bells"))).even / 10);
});

test("bells: following the advice alone solves the job from any guess", () => {
  for (const letter of ["a", "b", "c"]) {
    const s = at("bells", 0, letter);
    let n = 0;
    for (; n < 200; n++) {
      const { result } = play(s, 1);
      if (result.met) break;
      const [, k, way] = result.text.match(/Chuông (\d) kêu (muộn|sớm)/);
      hang(s, k - 1, s[BELL_KEYS[k - 1]] + (way === "muộn" ? -0.1 : 0.1));
    }
    assert.ok(n < 200, letter);
  }
});

test("bells cannot jump over each other", () => {
  const s = at("bells");
  assert.equal(hang(s, 1, 0), snap(4.9 + BELL_GAP, BELL));
  assert.equal(hang(s, 1, 99), snap(14.7 - BELL_GAP, BELL));
  assert.equal(hang(s, 2, 99), BELL.max);
  assert.equal(hang(s, 0, -5), BELL.min);
});

// ---------- job 4 ----------
test("well: the stopwatch reads the fall plus the sound; twice the time gives four times the distance", () => {
  for (const depth of WELLS.flat()) {
    const { down, up, heard } = splashTimes(depth);
    near(up, depth / SOUND);
    near(heard, down + up);
    near(down, Math.sqrt((2 * depth) / G), 0.02); // the stone is hardly held back
    const t = watch(depth);
    near(t, heard, 0.005);
    assert.ok(distanceIn(t) > depth, "too deep if the sound is forgotten");
  }
  near(distanceIn(2) / distanceIn(1), 4);
  near(distanceIn(1), 4.9);
  assert.equal(watch(WELLS[0][0]), 2);
});

test("well, first half: only the answer 19,6 m touches the water; the wrong answers hang above it", () => {
  for (const [guess, met] of [["a", false], ["b", false], ["c", true]]) {
    const s = at("well", 0, guess, { timed: true }), r = tryRope(s);
    assert.equal(r.met, met);
    if (!met) assert.ok(r.diff < 0);
    assert.match(outcome(s, newRun(s)).text, /như em đoán/);
  }
  assert.doesNotMatch(outcome(at("well", 0, "c", { rope: 12 }), newRun(at("well"))).text, /như em đoán/);
});

test("well, second half: forgetting the sound misses in every well, taking it off hits", () => {
  for (let wellNo = 1; wellNo <= WELLS[1].length; wellNo++) {
    const s = at("well", 1, "a", { timed: true, wellNo });
    const depth = depthOf(s), t = watch(depth);
    s.rope = snap(distanceIn(t), ROPE);
    const naive = tryRope(s);
    assert.equal(naive.met, false);
    assert.match(naive.text, /gồm cả lúc tiếng/);
    // as a pupil would do it: the time of the sound estimated from the first, too large, depth
    s.rope = snap(distanceIn(t - Math.round((distanceIn(t) / SOUND) * 100) / 100), ROPE);
    assert.equal(tryRope(s).met, true);
    for (const rope of range(ROPE)) { s.rope = rope; const r = tryRope(s); assert.equal(r.met, Math.abs(rope - depth) <= WELL_OK[1] + 1e-9); assert.ok(r.met || (r.diff < 0) === /thiếu/.test(r.text)); }
  }
});

// ---------- job 5 ----------
test("cart: 19,6 m takes twice as long as 4,9 m, so 6 m hits and 3 m and 12 m miss on opposite sides", () => {
  const T = h => fallTime({ g: G, rho: RHO, height: h }, "melon");
  near(T(19.6) / T(4.9), 2, 0.01);
  assert.equal(fx(T(4.9)), "1,00");
  assert.match(play(at("cart", 0, "a")).result.text, /muộn quá/);
  assert.ok(play(at("cart", 0, "b")).result.met);
  assert.match(play(at("cart", 0, "c")).result.text, /sớm quá/);
  const s = at("cart", 0, "b"), run = newRun(s);
  near(cartAt(run, run.go), s.flag);
  near(cartAt(run, run.end), cartOffset(run));
});

test("cart: hit or miss is decided by where the straw is, and the words fit, for every flag, window and speed", () => {
  for (const flag of range(FLAG)) for (const window of [5, 10, 19.6, 20]) for (const cartSpeed of range(CARTSPEED)) {
    const s = at("cart", 0, "b", { flag, window, cartSpeed });
    const run = newRun(s), off = cartOffset(run), r = outcome(s, run);
    assert.ok(run.go >= 0);
    assert.equal(r.met, Math.abs(off) <= CART.half + 1e-9);
    if (!r.met) assert.equal(/sớm quá/.test(r.text), off > 0);
    if (!r.met) assert.ok(num(r.text.match(/(?:còn cách|đã qua) ([\d,]+) m/)[1]) >= 1.1, r.text);
    const [, v, t, way] = r.text.match(/xe đi ([\d,]+) × ([\d,]+) = ([\d,]+) m/);
    near(num(way), num(v) * num(t), 0.006);
    assert.equal(settles(s, run, r), r.met && window === 19.6 && cartSpeed === 3);
  }
});

// ---------- job 6 ----------
test("jump without a parachute: the speed grows more and more slowly towards 27 m/s", () => {
  near(FALLING_SPEED, Math.sqrt((2 * JUMP.mass * G) / (RHO * JUMP.body)));
  const j = jump(2.4);
  let last = -1, rise = Infinity;
  for (let t = 0; t <= 12; t += 0.5) { const m = j.at(t); assert.ok(m.v > last && m.v - last < rise + (t ? 0 : 99)); rise = t ? m.v - last : Infinity; last = m.v; assert.ok(m.v < FALLING_SPEED); }
  assert.ok(j.landing.v > 0.99 * FALLING_SPEED);
  near(j.at(0).acc, G);
});

test("opening the parachute: speed and height do not jump, and a finer or coarser integration lands at the same moment", () => {
  for (const canopy of [1, 2.4, 4]) for (const openAt of [0, 2, 8, 11.5, 12.6]) {
    const j = jump(canopy, openAt);
    for (const t of [openAt, openAt + JUMP.opening]) { if (t > j.landing.t || !t) continue; near(j.at(t - 1e-7).v, j.at(t + 1e-7).v, 1e-4); near(j.at(t - 1e-7).h, j.at(t + 1e-7).h, 1e-4); }
    assert.ok(j.at(j.landing.t).h < 1e-6);
    near(j.at(j.landing.t).v, j.landing.v);
    for (const n of [150, 6000]) { // Heun's rule with other step sizes
      const area = JUMP.body + JUMP.dragC * Math.PI * (canopy / 2) ** 2, dt = JUMP.opening / n;
      const acc = (v, t) => G - (RHO * (t < openAt ? JUMP.body : JUMP.body + (area - JUMP.body) * Math.min(1, (t - openAt) / JUMP.opening)) * v * v) / (2 * JUMP.mass);
      let { v, y } = fall(G, FALLING_SPEED, openAt), t = openAt;
      while (y < JUMP.height) { const a = acc(v, t + 1e-12), w = v + a * dt, b = acc(w, t + dt - 1e-12); y += ((v + w) / 2) * dt; v += ((a + b) / 2) * dt; t += dt; }
      near(t, j.landing.t, 0.01);
    }
  }
});

test("chute: landing softly and in time is what counts, and the reason given is the true one", () => {
  assert.ok(play(at("chute", 0, "b"), 1 / 120, 10).result.met);
  assert.match(play(at("chute", 0, "b")).result.text, /Không bung dù/);
  let good = 0;
  for (const canopy of range(CANOPY)) for (let open = 0; open <= 13; open += 0.5) {
    const s = at("chute", 0, "b", { canopy });
    const { run, result: { met, text } } = play(s, 1 / 60, open);
    const { v, t } = run.jump.landing;
    assert.equal(met, v <= JUMP.safe && t <= JUMP.limit);
    if (met) { good++; assert.doesNotMatch(text, /quá/); continue; }
    if (/dù nhỏ quá/.test(text)) assert.ok(canopySpeed(canopy) > JUMP.safe - 0.05);
    if (/muộn quá/.test(text)) { assert.ok(canopySpeed(canopy) < JUMP.safe); assert.ok(jump(canopy, Math.max(0, open - 6)).landing.v <= JUMP.safe + 0.05); }
    if (/quá 35 s/.test(text)) assert.ok(t > JUMP.limit);
    const said = text.match(/Tới đất với ([\d,]+) m\/s/);
    if (said) assert.ok(num(said[1]) >= 5, text);
  }
  assert.ok(good > 20);
  near(chuteSpeed(JUMP.body), FALLING_SPEED);
});

test("the cord works once, only during a jump", () => {
  const run = newRun(at("chute", 0, "b"));
  stepRun(run, 3);
  assert.equal(openChute(run), true);
  assert.equal(openChute(run), false);
  assert.equal(openChute(newRun(at("race"))), false);
});

// ---------- state ----------
test("at the start and after every change of job nothing is guessed, nothing is solved and nothing can be touched", () => {
  const s = initialState();
  for (const id of [...JOB_IDS]) for (let part = 0; part < JOBS[id].parts.length; part++) {
    startJob(s, id, part);
    assert.equal(s.guess, "none");
    assert.ok(locked(s));
    assert.equal(s.timed, false);
    for (const key of Object.keys(s)) assert.equal(canChange(s, key), false, key);
    assert.equal(partOf(s).options.length, 3);
    assert.ok(["a", "b", "c"].includes(partOf(s).right));
  }
  startJob(s, "free");
  assert.equal(locked(s), false);
  assert.ok(canChange(s, "obj1"));
  assert.deepEqual(sanitize(null), initialState());
});

test("only things on the shelf go on a trapdoor", () => {
  const s = startJob(initialState(), "free");
  assert.equal(place(s, 2, "feather"), true);
  assert.equal(s.obj2, "feather");
  for (const id of ["melon", "stone", "constructor", "", null]) assert.equal(place(s, 1, id), false);
  assert.equal(s.obj1, "steel");
});

test("forged state is cut down to something the job allows", () => {
  for (const bad of [null, 5, "x", [], { job: "__proto__" }, { job: "constructor", guess: "toString" }]) assert.deepEqual(sanitize(bad), initialState());
  const s = sanitize({ job: "free", height: 1e9, obj1: "melon", obj2: "paper", place: "sun", interval: 0.3, graph: "x", air: "yes", evil: 1, strokes: 3, wellNo: 9 });
  assert.equal(s.height, LIFT.max);
  assert.equal(s.obj1, "steel");
  assert.equal(s.obj2, "paper");
  assert.equal(s.place, "earth");
  assert.equal(s.interval, 0.1);
  assert.equal(s.strokes, 0);
  assert.equal(s.wellNo, 1);
  assert.ok(!("evil" in s));
  // without a guess the questions stay as they are set
  assert.equal(sanitize({ job: "well", timed: true, rope: 18.4 }).timed, false);
  assert.equal(sanitize({ job: "cart", flag: 6 }).flag, 3);
  const bells = sanitize({ job: "bells", guess: "a", bell1: 5, bell2: 5, bell3: 5 });
  assert.deepEqual(BELL_KEYS.map(k => bells[k]), [4.9, 9.8, 14.7]);
  const good = { ...at("bells", 0, "b"), bell1: 1.2, bell2: 4.9, bell3: 11 };
  assert.deepEqual(sanitize(good), good);
});

test("fuzz: thousands of random states through every function, no crash, no NaN, and energy is never gained", () => {
  let seed = 20260;
  const rnd = () => (seed = (seed * 48271) % 2147483647) / 2147483647;
  const pick = list => list[Math.floor(rnd() * list.length)];
  const junk = () => pick([NaN, Infinity, -1, 1e12, "a", null, undefined, {}, [], true]);
  for (let n = 0; n < 4000; n++) {
    const raw = { job: pick([...JOB_IDS, "free"]), part: pick([0, 1]), guess: pick(GUESSES), wellNo: pick([1, 2, 3]), timed: rnd() < 0.5, place: pick(Object.keys(WORLDS)), air: rnd() < 0.6, obj1: pick(SHELF), obj2: pick(SHELF), interval: pick(INTERVALS), graph: pick(["v", "h"]), strokes: Math.floor(rnd() * 9) };
    for (const [key, r] of Object.entries(RANGES)) raw[key] = r.min + rnd() * (r.max - r.min);
    for (const key of BELL_KEYS) raw[key] = rnd() * 20;
    if (rnd() < 0.3) for (const key of Object.keys(raw)) if (rnd() < 0.3) raw[key] = junk();
    const s = sanitize(raw);
    assert.deepEqual(sanitize(s), s, "sanitizing twice changes nothing");
    assert.deepEqual(Object.keys(s).sort(), Object.keys(initialState()).sort());
    const { run, seen, result } = play(s, 0.05 + rnd(), rnd() < 0.7 ? rnd() * 13 : null);
    assert.ok(seen.length && seen.every(e => Number.isFinite(e.t) && e.t >= 0));
    assert.ok(result.text.length > 10);
    assert.doesNotMatch(result.text + tryRope(s).text, /NaN|undefined|Infinity|null/);
    assert.equal(typeof settles(s, run, result), "boolean");
    if (!run.jump) for (const id of run.ids) {
      const T = fallTime(run.env, id), m = motion(run.env, id, T * rnd());
      assert.ok(m.v ** 2 <= 2 * run.env.g * m.fallen * (1 + 1e-9) + 1e-9); // the drag only takes away
      assert.ok(m.h >= 0 && m.h <= run.env.height);
    } else { const m = run.jump.at(run.end * rnd()); assert.ok(m.v >= 0 && m.h >= 0 && Number.isFinite(m.acc)); }
  }
});

test("numbers are written the Vietnamese way", () => {
  assert.equal(fx(1.5), "1,50");
  assert.equal(fx(-2, 1), "−2,0");
  assert.equal(fx(-0.001, 1), "0,0");
  assert.equal(nice(20), "20");
  assert.equal(nice(0.25, 2), "0,25");
  assert.equal(massText(0.0027), "2,7 g");
  assert.equal(massText(3), "3 kg");
});
