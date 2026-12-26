import test from "node:test";
import assert from "node:assert/strict";
import {
  initialState, toRad, toDeg, normDeg, trig, quadrant, signs, isSpecial, exact, piFraction, snap,
  cotOf, exactCot, mod360, reduce, turns, gap, arcLength, settle, num, pair, degText, radText, valueText, placeText, reduceText, turnText,
  RELATIONS, identity, relationOf, JOBS, JOB_IDS, ORDERS, SPINS, GOLD, PHOTOS, QUESTIONS, START, TOL, MAX_DEG, ONE_RAD, RADIUS, GLOWS,
  startJob, act, land, letGo, turnTo, markAt, handle, hidden, twinLit, limits, card, isRight, relOf, spinOf, photoOf, runAngle,
  searchHint, mirrorHint, photoHint, sanitize,
} from "./model.js";

const near = (x, y, eps = 1e-12) => assert.ok(Math.abs(x - y) < eps, `${x} ≠ ${y}`);

// "−√3/2" -> -0.866…
const value = text => {
  const m = text.match(/^(−?)(√?)(\d+)(?:\/(\d+))?$/);
  assert.ok(m, `unreadable exact value ${text}`);
  const top = m[2] ? Math.sqrt(Number(m[3])) : Number(m[3]);
  return (m[1] ? -1 : 1) * (top / Number(m[4] ?? 1));
};

test("sin² + cos² = 1 at every whole degree", () => {
  for (let d = 0; d <= 360; d++) {
    const { sin, cos } = trig(d);
    near(sin * sin + cos * cos, 1);
  }
});

test("values at the special angles", () => {
  const r2 = Math.SQRT2 / 2;
  const r3 = Math.sqrt(3) / 2;
  const table = { 0: [0, 1], 30: [0.5, r3], 45: [r2, r2], 60: [r3, 0.5], 90: [1, 0], 120: [r3, -0.5], 135: [r2, -r2], 150: [0.5, -r3], 180: [0, -1], 210: [-0.5, -r3], 225: [-r2, -r2], 240: [-r3, -0.5], 270: [-1, 0], 300: [-r3, 0.5], 315: [-r2, r2], 330: [-0.5, r3], 360: [0, 1] };
  for (const [d, [sin, cos]] of Object.entries(table)) {
    const t = trig(Number(d));
    near(t.sin, sin);
    near(t.cos, cos);
    if (cos !== 0) near(t.tan, sin / cos);
    assert.ok(isSpecial(Number(d)));
  }
  // exactly 0 and ±1 on the axes, never 6e-17 or −0
  assert.deepEqual(trig(90), { sin: 1, cos: 0, tan: null });
  assert.deepEqual(trig(180), { sin: 0, cos: -1, tan: 0 });
  assert.ok(Object.is(trig(180).tan, 0));
  assert.deepEqual(trig(360), trig(0));
});

test("exact text agrees with the numeric value at every special angle", () => {
  assert.deepEqual(exact(60), { sin: "√3/2", cos: "1/2", tan: "√3" });
  assert.deepEqual(exact(30), { sin: "1/2", cos: "√3/2", tan: "√3/3" });
  assert.deepEqual(exact(135), { sin: "√2/2", cos: "−√2/2", tan: "−1" });
  assert.deepEqual(exact(210), { sin: "−1/2", cos: "−√3/2", tan: "√3/3" });
  assert.deepEqual(exact(270), { sin: "−1", cos: "0", tan: null });
  assert.equal(exact(50), null);
  let count = 0;
  for (let d = 0; d <= 360; d++) {
    const e = exact(d);
    if (!e) continue;
    count++;
    const t = trig(d);
    near(value(e.sin), t.sin);
    near(value(e.cos), t.cos);
    if (t.tan === null) assert.equal(e.tan, null);
    else near(value(e.tan), t.tan);
  }
  assert.equal(count, 17);
});

test("tan is undefined at 90° and 270° only", () => {
  assert.equal(trig(90).tan, null);
  assert.equal(trig(270).tan, null);
  assert.equal(signs(90).tan, null);
  for (let d = 0; d <= 360; d++) {
    if (d === 90 || d === 270) continue;
    assert.ok(Number.isFinite(trig(d).tan), `tan ${d}°`);
  }
  assert.ok(trig(89).tan > 57 && trig(91).tan < -57);
});

test("degree/radian conversion", () => {
  near(toRad(180), Math.PI);
  near(toRad(60), Math.PI / 3);
  near(toDeg(Math.PI / 2), 90);
  for (let d = 0; d <= 360; d++) near(toDeg(toRad(d)), d, 1e-9);
  assert.equal(piFraction(0), "0");
  assert.equal(piFraction(30), "π/6");
  assert.equal(piFraction(60), "π/3");
  assert.equal(piFraction(135), "3π/4");
  assert.equal(piFraction(180), "π");
  assert.equal(piFraction(270), "3π/2");
  assert.equal(piFraction(360), "2π");
});

test("sign of each function per quadrant", () => {
  const expected = { 1: [1, 1, 1], 2: [1, -1, -1], 3: [-1, -1, 1], 4: [-1, 1, -1] };
  for (let d = 0; d <= 360; d++) {
    const q = quadrant(d);
    if (d % 90 === 0) {
      assert.equal(q, 0);
      continue;
    }
    assert.equal(q, Math.floor(d / 90) + 1);
    const s = signs(d);
    assert.deepEqual([s.sin, s.cos, s.tan], expected[q], `${d}°`);
  }
  assert.deepEqual(signs(0), { sin: 0, cos: 1, tan: 0 });
  assert.deepEqual(signs(270), { sin: -1, cos: 0, tan: null });
});

test("angles are kept as whole degrees in [0, 360]; dragging snaps to special angles", () => {
  assert.equal(normDeg(-20), 0);
  assert.equal(normDeg(400), 360);
  assert.equal(normDeg(59.6), 60);
  assert.equal(normDeg(NaN), 0);
  assert.equal(snap(58.2), 60);
  assert.equal(snap(43.4), 45);
  assert.equal(snap(52.3), 52);
  assert.equal(snap(-30), 330);
  assert.equal(snap(358.5), 360);
  assert.equal(initialState().deg, 30); // the first question starts from sin 30° = 1/2
});

// ---------- the rest of the circle ----------
const plain = text => text.replaceAll("\u00a0", " ");
const read = text => Number(text.replace("−", "-").replace(/\./g, "").replace(",", ".").replace("°", ""));

test("cot: exact at the special angles, undefined exactly where sin α = 0", () => {
  assert.equal(exactCot(30), "√3");
  assert.equal(exactCot(150), "−√3");
  assert.equal(exactCot(45), "1");
  assert.equal(exactCot(240), "√3/3");
  assert.equal(exactCot(270), "0");
  assert.equal(exactCot(180), null);
  assert.equal(exactCot(50), null);
  for (let d = -720; d <= 720; d++) {
    const { sin, cos, tan } = trig(d);
    const cot = cotOf(d);
    assert.equal(cot === null, d % 180 === 0, `cot ${d}°`);
    assert.equal(tan === null, mod360(d) % 180 === 90, `tan ${d}°`);
    if (cot === null) continue;
    near(cot, cos === 0 ? 0 : cos / sin);
    if (tan) near(tan * cot, 1, 1e-9);
    if (isSpecial(d)) near(value(exactCot(d)), cot);
  }
});

test("α and α + k·360° are one place: reduction of large and negative angles", () => {
  assert.deepEqual(reduce(750), { base: 30, k: 2 });
  assert.deepEqual(reduce(-60), { base: 300, k: -1 });
  assert.deepEqual(reduce(-405), { base: 315, k: -2 });
  assert.deepEqual(reduce(-360), { base: 0, k: -1 });
  assert.deepEqual(reduce(0), { base: 0, k: 0 });
  for (let d = -4000; d <= 4000; d += 7) {
    const { base, k } = reduce(d);
    assert.ok(base >= 0 && base < 360 && Number.isInteger(k));
    assert.equal(base + 360 * k, d);
    near(trig(d).sin, trig(base).sin);
    near(trig(d).cos, trig(base).cos);
    assert.equal(quadrant(d), quadrant(base));
    near(Math.sin(toRad(d)), trig(d).sin, 1e-9);
    near(Math.cos(toRad(d)), trig(d).cos, 1e-9);
    const t = turns(d);
    assert.equal(t.full * 360 + t.rest, d);
    assert.ok(Math.abs(t.rest) < 360 && (t.rest === 0 || Math.sign(t.rest) === Math.sign(d)));
  }
  assert.deepEqual(turns(-405), { full: -1, rest: -45 });
  // 180 rad is nowhere near 180°
  const far = toDeg(180);
  assert.equal(turns(far).full, 28);
  assert.equal(num(turns(far).rest, 1), "233,2");
});

test("the shortest way round, and snapping that can be left and never loses a turn", () => {
  assert.equal(gap(350, 10), 20);
  assert.equal(gap(10, 350), -20);
  assert.equal(gap(0, 180), 180);
  assert.equal(settle(748.2), 750);
  assert.equal(settle(748.2, false), 748);
  assert.equal(settle(-59), -60);
  assert.equal(settle(-1.4), 0);
  assert.equal(settle(359), 360);
  assert.ok(!Object.is(settle(-0.2), -0));
  for (let x = -1080; x <= 1080; x += 0.7) {
    assert.ok(Math.abs(settle(x) - x) <= 3.5, `${x}`);
    assert.ok(Math.abs(settle(x, false) - x) <= 0.5);
    assert.ok(Number.isInteger(settle(x)));
  }
  const reached = new Set(); // between two special angles there is room to stop anywhere from 4° off
  for (let x = 0; x < 360; x += 0.25) reached.add(settle(x));
  for (let d = 0; d < 360; d++) { const off = Math.min(...Array.from({ length: 25 }, (_, i) => i * 15).filter(isSpecial).map(q => Math.abs(q - d))); assert.equal(reached.has(d), off === 0 || off >= 3, `${d}`); }
});

test("numbers as text: exact values with =, everything else with ≈, never rounded to 0 or ±1", () => {
  assert.equal(valueText(60, "sin"), "= √3/2 ≈ 0,87");
  assert.equal(valueText(150, "sin"), "= 1/2");
  assert.equal(valueText(90, "tan"), "không xác định");
  assert.equal(valueText(-90, "tan"), "không xác định");
  assert.equal(valueText(540, "cot"), "không xác định");
  assert.equal(valueText(1, "cos"), "≈ 0,9998");
  assert.equal(valueText(200, "cos"), "≈ −0,94");
  assert.equal(num(-0.0001, 2), "−0,0001");
  assert.equal(num(-1e-12), "0");
  assert.deepEqual(pair(0.9962, 1), ["0,996", "1"]);
  for (let d = -MAX_DEG; d <= MAX_DEG; d++) for (const fn of ["sin", "cos", "tan", "cot"]) {
    const v = fn === "cot" ? cotOf(d) : trig(d)[fn];
    const text = valueText(d, fn);
    if (v === null) { assert.equal(text, "không xác định"); continue; }
    if (!isSpecial(d)) { assert.ok(text.startsWith("≈ "), text); near(read(text.slice(2)), v, 0.0051); assert.ok(!["≈ 0", "≈ 1", "≈ −1"].includes(text), `${fn} ${d}°`); continue; }
    assert.ok(text.startsWith("= "));
    const [head, tail] = text.slice(2).split(" ≈ ");
    near(value(head), v);
    if (tail) near(read(tail), v, 0.0051);
  }
});

test("degrees and radians side by side", () => {
  assert.equal(degText(1080), "1.080°");
  assert.equal(degText(ONE_RAD), "57,3°");
  assert.equal(radText(30), "= π/6 rad");
  assert.equal(radText(-405), "= −9π/4 rad");
  assert.equal(radText(0), "= 0");
  assert.equal(radText(ONE_RAD), "= 1 rad");
  assert.equal(radText(50), "≈ 0,87 rad");
  for (let d = -1080; d <= 1080; d += 5) {
    const m = piFraction(d).match(/^(−?)(\d*)(π?)(?:\/(\d+))?$/);
    assert.ok(m, piFraction(d));
    const v = d === 0 ? 0 : (m[1] ? -1 : 1) * Number(m[2] || 1) * Math.PI / Number(m[4] ?? 1);
    near(v, toRad(d), 1e-9);
  }
});

test("arc length l = R·α, and one radian is one radius of rim on every wheel", () => {
  near(arcLength(50, 180), 50 * Math.PI);
  near(arcLength(40, -90), 20 * Math.PI);
  for (let R = RADIUS.min; R <= RADIUS.max; R += RADIUS.step) near(arcLength(R, ONE_RAD), R, 1e-12);
  near(toRad(ONE_RAD), 1);
  assert.ok(ONE_RAD < 60 && 60 - ONE_RAD < 3); // the arc at 60° is a little longer than the radius …
  near(Math.hypot(trig(60).cos - 1, trig(60).sin), 1); // … but the straight line from A to 60° is exactly one radius
});

test("related angles: every identity holds at every degree, in numbers and in the words shown", () => {
  const f = { sin: d => trig(d).sin, cos: d => trig(d).cos, tan: d => trig(d).tan, cot: cotOf };
  const mirror = { bu: (x, y) => [-x, y], doi: (x, y) => [x, -y], pi: (x, y) => [-x, -y], phu: (x, y) => [y, x] };
  for (const [id, r] of Object.entries(RELATIONS)) for (let a = -400; a <= 760; a++) {
    const b = r.of(a), p = trig(a), q = trig(b);
    const [x, y] = mirror[id](p.cos, p.sin); // the drawing: β is the mirror image of α
    near(q.cos, x); near(q.sin, y);
    near(q.sin, r.sin[1] * p[r.sin[0]]); near(q.cos, r.cos[1] * p[r.cos[0]]);
    assert.equal(mod360(r.of(b)), mod360(a)); // a mirror used twice changes nothing
    for (const fn of ["sin", "cos", "tan", "cot"]) {
      const m = plain(identity(id, fn)).match(/^(\w+)\((.+)\) = (−?)(\w+) α$/);
      assert.ok(m && m[1] === fn && m[2] === r.deg);
      const left = f[fn](b), right = f[m[4]](a);
      assert.equal(left === null, right === null, `${id} ${fn} ${a}`);
      if (left !== null) near(left, (m[3] ? -1 : 1) * right, Math.abs(left) > 50 ? 1e-9 : 1e-10);
    }
  }
  assert.equal(plain(identity("bu", "sin", "rad")), "sin(π − α) = sin α");
  assert.equal(plain(identity("phu", "tan")), "tan(90° − α) = cot α");
});

test("where the cabin is, in words: quadrants, axes, signs", () => {
  assert.match(placeText(90), /^Cabin nằm trên trục Oy nên không thuộc góc phần tư nào: cos α = 0, sin α > 0\.$/);
  assert.match(placeText(-180), /^Cabin nằm trên trục Ox .*cos α < 0, sin α = 0\.$/);
  for (let d = -720; d <= 720; d++) {
    const t = placeText(d), { sin, cos } = trig(d);
    const op = v => (v > 0 ? "> 0" : v < 0 ? "< 0" : "= 0");
    assert.ok(t.endsWith(`cos α ${op(cos)}, sin α ${op(sin)}.`), t);
    if (d % 90 === 0) { assert.ok(t.includes("không thuộc góc phần tư")); continue; }
    assert.equal(t.includes("bên phải"), cos > 0);
    assert.equal(t.includes("cao hơn tâm O"), sin > 0);
    assert.ok(t.startsWith(`Góc phần tư ${["", "I", "II", "III", "IV"][quadrant(d)]}:`));
  }
});

// ---------- the five jobs ----------
const names = list => list.map(e => e.name);
const at = (job, step = 1, variant = 0) => { const s = initialState(); startJob(s, job); while (s.step < step) forceNext(s); while (s.variant < variant) { failOnce(s); act(s, "again"); } return s; };
/** Finish the current step the right way, then go on. */
function solve(s) {
  const out = [];
  const q = QUESTIONS[`${s.job}-${s.step}`];
  if (q) out.push(...act(s, `guess:${q.ok}`));
  if (s.job === "shadow") for (const d of s.step === 1 ? [60] : ORDERS[s.step].at) { turnTo(s, d); out.push(...letGo(s)); }
  if (s.job === "rope" && s.step < 4) { turnTo(s, 400); out.push(...letGo(s)); }
  if (s.job === "turn" || s.job === "photo") { markAt(s, s.job === "turn" ? spinOf(s) : photoOf(s)); letGo(s); out.push(...act(s, "go")); }
  if (s.job === "mirror") { markAt(s, RELATIONS[relOf(s)].of(s.deg)); letGo(s); out.push(...act(s, `formula:${relOf(s)}`)); }
  out.push(...land(s));
  assert.equal(s.phase, "told", `${s.job} ${s.step}`);
  return out;
}
function forceNext(s) { solve(s); act(s, "next"); }
function failOnce(s) { markAt(s, (s.job === "turn" ? spinOf(s) : photoOf(s)) + 50); letGo(s); act(s, "go"); land(s); assert.equal(s.phase, "told"); }

test("every job can be finished; its goal is reported once, at the last step, and not again", () => {
  const s = initialState();
  assert.equal(s.done, 0);
  for (const id of JOB_IDS.filter(j => j !== "free")) for (let round = 0; round < 2; round++) {
    startJob(s, id);
    const goals = [];
    for (let k = 1; k <= JOBS[id].steps; k++) {
      assert.equal(s.step, k);
      const out = solve(s);
      const won = out.filter(e => e.name === "mission-done");
      assert.equal(won.length, k === JOBS[id].steps && round === 0 ? 1 : 0, `${id} ${k}`);
      goals.push(...won);
      act(s, "next");
    }
    if (round === 0) assert.deepEqual(goals[0].data, { mission: JOBS[id].n });
  }
  assert.equal(s.done, 31);
  assert.equal(s.job, "free"); // after the last job the wheel is free
});

test("job 1: doubling the angle does not double sin; the cabin must really be brought to 60°", () => {
  for (const [id] of QUESTIONS["shadow-1"].options) {
    const s = initialState();
    turnTo(s, 60); assert.deepEqual(letGo(s), []); assert.equal(s.phase, "ask"); // looking first is allowed but settles nothing
    assert.equal(act(s, `guess:${id}`)[0].data.correct, id === "less" ? 1 : 0);
    assert.equal(s.deg, 30);
    for (const d of [30, 54, 66, 120, -60]) { turnTo(s, d); letGo(s); assert.equal(s.phase, "try", `${d}`); }
    turnTo(s, 420 + TOL); letGo(s); // one turn more is the same place
    assert.equal(s.phase, "told"); assert.equal(s.deg, 420);
    assert.ok(card(s).text.startsWith(id === "less" ? "Đúng!" : "Khác với em đoán."));
  }
  assert.ok(trig(60).sin < 2 * trig(30).sin && trig(60).sin > trig(30).sin);
});

test("job 1: all the places, and only those, are accepted", () => {
  for (const step of [2, 3, 4]) {
    const { fn, at: places, v } = ORDERS[step];
    const truth = [];
    for (let d = 0; d < 360; d++) if (Math.abs(trig(d)[fn] - value(v)) < 1e-9) truth.push(d);
    assert.deepEqual(truth, places); // the list is complete
    const word = { one: 1, two: 2, four: 4 }[QUESTIONS[`shadow-${step}`].ok];
    assert.equal(word, places.length);
    for (let d = -360; d < 360; d++) {
      const s = at("shadow", step);
      act(s, "guess:one");
      turnTo(s, d);
      const out = letGo(s);
      const hit = places.some(p => Math.abs(gap(d, p)) <= TOL);
      assert.equal(names(out).includes("place-found"), hit, `${step} ${d}`);
      if (hit) { near(trig(s.deg)[fn], value(v)); assert.deepEqual(letGo(s), []); } // the same place counts once
    }
  }
});

test("job 1: the hint after a miss tells the truth at every angle", () => {
  for (const step of [2, 3, 4]) {
    const { fn, at: places, v } = ORDERS[step], want = value(v);
    for (let d = 0; d < 360; d++) {
      const s = at("shadow", step);
      act(s, "guess:two");
      turnTo(s, d); letGo(s);
      if (s.phase !== "try" || s.found) continue;
      const t = plain(card(s).text), now = trig(d);
      if (t.startsWith("Ở đây")) { near(now[fn === "sin" ? "cos" : "sin"], want); assert.ok(t.includes(fn === "cos" ? "trên tháp" : "trên mặt đất")); continue; }
      if (t.includes("thấp hơn") || t.includes("trái")) assert.ok(now[fn] > want, `${d} ${t}`); else { assert.ok(t.includes("cao hơn") || t.includes("phải")); assert.ok(now[fn] < want, `${d} ${t}`); }
      const shown = t.match(/[=≈] (\S+?), chưa phải (\S+?)(?: ≈ (\S+?))?\. /);
      assert.ok(shown, t);
      const a = /[√/]/.test(shown[1]) || isSpecial(d) ? value(shown[1]) : read(shown[1]);
      near(a, now[fn], 0.0051);
      assert.notEqual(shown[1], shown[2]); assert.notEqual(shown[1], shown[3]);
    }
  }
});

test("job 2: the rope runs out at one radian, whatever the wheel", () => {
  for (let radius = RADIUS.min; radius <= RADIUS.max; radius += RADIUS.step) {
    const s = at("rope", 2);
    s.radius = radius;
    assert.equal(handle(s), null); // guess first
    assert.equal(turnTo(s, 40), false);
    act(s, "guess:big");
    turnTo(s, 40); assert.deepEqual(letGo(s), []);
    turnTo(s, -30); assert.equal(s.deg, 0);
    turnTo(s, 90); near(s.deg, ONE_RAD);
    const out = letGo(s);
    assert.deepEqual(names(out), ["rope-measured"]);
    near(out[0].data.arc, radius); near(out[0].data.deg, ONE_RAD);
    assert.match(plain(card(s).text), /^Khác với em đoán\. Vẫn ≈ 57,3°/);
    act(s, "size"); assert.ok(s.radius >= 30 && s.radius <= 50); near(s.deg, ONE_RAD);
  }
  const s = at("rope", 3);
  assert.equal(s.radius, 50);
  act(s, "guess:three");
  turnTo(s, 177); assert.deepEqual(letGo(s), []); // not half a turn yet
  turnTo(s, 178.5); near(letGo(s)[0].data.arc / s.radius, Math.PI);
  act(s, "next");
  act(s, "guess:same");
  assert.equal(s.phase, "run"); near(runAngle(s), 180 * ONE_RAD, 1e-9);
  assert.deepEqual(names(land(s)), ["mission-done"]);
  near(s.deg, 233.2403, 1e-3);
  assert.ok(Math.abs(gap(s.deg, 180)) > 50);
  assert.ok(plain(card(s).text).startsWith("Khác với em đoán. 180 rad ≈ 28 vòng và 233,2°"));
});

test("job 3: the flag is right within the tolerance and the words say how the turn is made", () => {
  for (let step = 1; step <= 4; step++) for (let v = 0; v < 3; v++) {
    const d = SPINS[step - 1][v];
    assert.ok(isSpecial(d) && mod360(d) !== 0 && Math.abs(d) <= MAX_DEG);
    for (let flag = 0; flag < 360; flag += 1) {
      const s = { ...at("turn", step, v) };
      assert.equal(spinOf(s), d);
      assert.deepEqual(act(s, "go"), []); assert.equal(s.phase, "place"); // no flag, no run
      markAt(s, flag); letGo(s);
      act(s, "go"); assert.equal(s.phase, "run");
      const out = land(s);
      const right = Math.abs(gap(flag, d)) <= TOL;
      assert.deepEqual(out[0].data, { deg: d, place: mod360(d), guess: flag, correct: right ? 1 : 0 });
      const c = card(s), t = plain(c.text);
      assert.equal(t.startsWith("Đúng chỗ!"), right);
      if (!right) assert.ok(t.startsWith(`Cờ ở ${flag}°, cabin dừng ở ${mod360(d)}°.`), t);
      assert.equal(c.actions[0].id, right ? "next" : "again");
    }
  }
  for (let d = -1080; d <= 1080; d += 15) {
    const m = plain(reduceText(d)).match(/^(.+) = (.+) \+ \(?(.+?)\)? · 360°$/);
    assert.equal(read(m[1]), d); assert.equal(read(m[2]) + 360 * read(m[3]), d);
    const { full, rest } = turns(d), t = turnText(d);
    if (full) assert.ok(t.includes(`${Math.abs(full)} vòng`));
    if (rest) assert.ok(t.includes(`${Math.abs(rest)}°`));
    if (d < 0 && rest) assert.ok(t.includes(`tới chỗ của ${mod360(d)}°`));
    assert.equal(t.includes("cùng chiều kim đồng hồ"), d < 0);
  }
  assert.equal(plain(reduceText(495, "rad")), "11π/4 = 3π/4 + 1 · 2π");
});

test("job 4: the mirror opens only for the right place, and hints are true everywhere", () => {
  for (let step = 1; step <= 4; step++) for (let b = 0; b < 360; b++) {
    const s = at("mirror", step);
    const rel = relOf(s), want = RELATIONS[rel].of(s.deg);
    assert.equal(s.deg, GOLD[step - 1]);
    assert.equal(twinLit(s), false); // the first guess is made without its shadows
    markAt(s, b); letGo(s);
    const right = Math.abs(gap(b, want)) <= TOL;
    assert.equal(s.phase, right ? "ask" : "place", `${rel} ${b}`);
    assert.equal(twinLit(s), true);
    if (right) { assert.equal(s.twin, mod360(want)); continue; }
    const t = plain(mirrorHint(s)), A = trig(s.deg), B = trig(b);
    if (t.startsWith("Đặt trùng")) { assert.ok(Math.abs(gap(b, s.deg)) <= TOL); continue; }
    if (rel === "bu") { assert.equal(t.includes("cao hơn"), B.sin > A.sin); assert.ok(B.sin !== A.sin); }
    if (rel === "doi") { assert.equal(t.includes("bên phải"), B.cos > A.cos); assert.ok(B.cos !== A.cos); }
    if (rel === "pi") { assert.equal(t.startsWith("Trên tháp"), Math.abs(A.sin + B.sin) < 1e-9); assert.equal(t.startsWith("Trên mặt đất"), Math.abs(A.cos + B.cos) < 1e-9 && Math.abs(A.sin + B.sin) > 1e-9); }
    const two = t.match(/β (.+), còn \w+ α (.+)\.$/);
    if (two) assert.notEqual(two[1], two[2], t); // never "0,5 is higher than 0,5"
  }
});

test("job 4: only the right formula, and afterwards both cabins stay mirrored at any angle", () => {
  for (let step = 1; step <= 4; step++) {
    const s = at("mirror", step), rel = relOf(s);
    markAt(s, RELATIONS[rel].of(s.deg) + 3); letGo(s);
    for (const id of Object.keys(RELATIONS)) if (id !== rel) {
      assert.deepEqual(act(s, `formula:${id}`), []);
      assert.equal(s.phase, "ask");
      const m = plain(card(s).text).match(/ = (−?\d+)°.*nhưng cabin xanh ở (\d+)°/);
      assert.equal(read(m[1]), RELATIONS[id].of(s.deg)); assert.equal(read(m[2]), s.twin);
      assert.ok(mod360(read(m[1])) !== s.twin); // the counterexample is a real one
    }
    const out = act(s, `formula:${rel}`);
    assert.deepEqual(out[0].data, { relation: step, alpha: GOLD[step - 1], beta: s.twin });
    for (let a = -1080; a <= 1080; a += 11) { turnTo(s, a); assert.equal(s.twin, mod360(RELATIONS[rel].of(a))); letGo(s); assert.equal(s.phase, "told"); }
  }
});

test("the unit can be changed in every job, step and phase, and nothing else changes with it", () => {
  for (const id of JOB_IDS) for (let step = 1; step <= JOBS[id].steps; step++) {
    const s = at(id, step);
    const flip = () => { const before = { ...s }; assert.deepEqual(act(s, "unit"), []); assert.deepEqual(s, { ...before, unit: before.unit === "deg" ? "rad" : "deg" }); };
    flip(); flip();
    if (id === "free") continue;
    solve(s);
    flip();
  }
});

test("both units: the mirror and photo cards name every angle with the right sign, = or ≈", () => {
  for (const unit of ["deg", "rad"]) {
    for (let step = 1; step <= 4; step++) {
      const s = at("mirror", step), rel = relOf(s), b = RELATIONS[rel].of(s.deg);
      s.unit = unit;
      markAt(s, b); letGo(s);
      const seen = [plain(card(s).text)];
      for (const id of Object.keys(RELATIONS)) if (id !== rel) { act(s, `formula:${id}`); seen.push(plain(card(s).text)); }
      for (const text of seen) {
        assert.ok(!/[=≈]\s*[=≈]/.test(text), text);
        if (!text.startsWith("Khớp rồi!")) continue;
        const exactIn = d => unit === "deg" || isSpecial(d);
        assert.ok(text.includes(`α ${exactIn(s.deg) ? "=" : "≈"} `), text);
        assert.ok(text.includes(`β ${exactIn(b) ? "=" : "≈"} `), text);
      }
    }
    for (let step = 1; step <= 3; step++) for (let b = 0; b < 360; b += 3) {
      const s = at("photo", step);
      s.unit = unit;
      markAt(s, b); letGo(s); act(s, "go");
      const text = plain(card(s).text);
      assert.ok(!/[=≈]\s*[=≈]/.test(text), text);
      assert.equal(/rad/.test(text), unit === "rad", text); // one unit at a time
    }
  }
});

test("job 5: two shadows fix one place; the explanation fits the mistake", () => {
  for (let step = 1; step <= 3; step++) for (let v = 0; v < 3; v++) {
    const t = PHOTOS[step - 1][v];
    assert.ok(quadrant(t) > 0);
    let same = 0;
    for (let d = 0; d < 360; d++) if (Math.abs(trig(d).cos - trig(t).cos) < 1e-9) same++;
    assert.equal(same, 2); // one shadow leaves two places
    for (let b = 0; b < 360; b++) {
      const s = at("photo", step, v);
      assert.ok(hidden(s) && !plain(card(s).text).includes(`${t}°`)); // the answer is not on screen
      assert.deepEqual(act(s, "go"), []);
      markAt(s, b); letGo(s);
      assert.ok(hidden(s) && !twinLit(s));
      const out = act(s, "go"), right = Math.abs(gap(b, t)) <= TOL;
      assert.deepEqual(out[0].data, { deg: t, guess: b, correct: right ? 1 : 0 });
      const words = plain(card(s).text);
      assert.equal(words.startsWith("Đúng!"), right);
      if (right) continue;
      const A = trig(t), B = trig(b), close = (x, y) => Math.abs(x - y) < 0.1;
      if (words.includes("Bóng trên đất của em khớp")) assert.ok(close(A.cos, B.cos) && close(A.sin, -B.sin));
      if (words.includes("Bóng trên tháp của em khớp")) assert.ok(close(A.sin, B.sin) && close(A.cos, -B.cos));
      if (words.includes("Cả hai bóng của em đều ngược dấu")) assert.ok(close(A.sin, -B.sin) && close(A.cos, -B.cos));
      if (words.includes("đổi vai")) assert.ok(close(A.sin, B.cos) && close(A.cos, B.sin));
      if (words.includes("ở bên phải")) assert.ok(A.cos > 0); if (words.includes("ở bên trái")) assert.ok(A.cos < 0);
      if (words.includes("cao hơn")) assert.ok(A.sin > 0); if (words.includes("thấp hơn")) assert.ok(A.sin < 0);
      assert.equal(relationOf(t, b, TOL) !== null, /khớp|ngược dấu|đổi vai/.test(words));
    }
  }
});

test("the green marker never starts on an answer or on the golden cabin", () => {
  for (const d of SPINS.flat()) assert.ok(Math.abs(gap(START.turn, d)) > TOL * 2);
  for (const d of PHOTOS.flat()) assert.ok(Math.abs(gap(START.photo, d)) > TOL * 2);
  GOLD.forEach((a, i) => { assert.ok(Math.abs(gap(START.mirror, a)) > 40); assert.ok(Math.abs(gap(START.mirror, Object.values(RELATIONS)[i].of(a))) > TOL * 2); });
});

test("free play: tan and cot are undefined at the right places and the card says so", () => {
  const s = initialState();
  startJob(s, "free");
  for (const extra of ["tan", "cot"]) {
    act(s, extra);
    for (let d = -720; d <= 720; d++) {
      turnTo(s, d); letGo(s);
      const v = extra === "tan" ? trig(d).tan : cotOf(d), t = plain(card(s).text);
      assert.equal(t.includes(`${extra} α không xác định`), v === null, `${extra} ${d}`);
      if (d < 0 || d >= 360) assert.ok(t.includes(`cùng chỗ với ${mod360(d)}°`));
    }
  }
  turnTo(s, 5000); assert.equal(s.deg, MAX_DEG); // three turns at most by hand
  turnTo(s, NaN); assert.equal(s.deg, MAX_DEG);
});

// ---------- anything at all ----------
const rng = seed => () => { seed = (seed * 1664525 + 1013904223) % 4294967296; return seed / 4294967296; };
const sane = (s, note) => {
  assert.ok(JOB_IDS.includes(s.job) && s.step >= 1 && s.step <= JOBS[s.job].steps, note);
  assert.ok(Number.isFinite(s.deg) && Math.abs(s.deg) <= MAX_DEG, `${note} deg ${s.deg}`);
  assert.ok(Number.isFinite(s.twin) && s.twin >= 0 && s.twin < 360, `${note} twin ${s.twin}`);
  const [lo, hi] = limits(s);
  if (s.job === "rope") assert.ok(s.deg >= lo && s.deg <= hi, note);
  const c = card(s);
  for (const text of [c.title, c.text, ...c.actions.map(a => a.label)]) assert.ok(typeof text === "string" && text.length > 1 && text.length < 210 && !/undefined|NaN|null|Infinity|-\d|[=≈]\s*[=≈]/.test(text), `${note}: ${text}`);
  assert.equal(new Set(c.actions.map(a => a.id)).size, c.actions.length);
  assert.ok(c.actions.length || handle(s) || s.phase === "run", `${note}: nothing to do in ${s.job} ${s.step} ${s.phase}`);
};

test("fuzz: thousands of random moves never crash, never leave a dead end, never repeat a goal", () => {
  const r = rng(20261226);
  for (let game = 0; game < 40; game++) {
    let s = initialState();
    const won = [];
    for (let k = 0; k < 250; k++) {
      const q = r();
      const acts = card(s).actions;
      let out = [];
      if (q < 0.03) startJob(s, JOB_IDS[Math.floor(r() * JOB_IDS.length)]);
      else if (q < 0.45 && acts.length) out = act(s, acts[Math.floor(r() * acts.length)].id);
      else if (q < 0.5) out = act(s, ["next", "go", "guess:two", "formula:bu", "again", "size", "", "guess:"][Math.floor(r() * 8)]);
      else if (q < 0.7) { turnTo(s, settle((r() - 0.5) * 2400, r() < 0.6)); out = letGo(s); }
      else if (q < 0.85) { markAt(s, r() < 0.5 ? r() * 360 : s.job === "mirror" ? RELATIONS[relOf(s)].of(s.deg) : s.job === "photo" ? photoOf(s) : spinOf(s)); out = letGo(s); }
      else if (q < 0.93) out = land(s);
      else s = { ...s, ...sanitize(JSON.parse(JSON.stringify(s))) };
      won.push(...out.filter(e => e.name === "mission-done").map(e => e.data.mission));
      for (const e of out) for (const v of Object.values(e.data)) assert.ok(Number.isFinite(v), e.name);
      sane(s, `game ${game} move ${k}`);
    }
    assert.equal(new Set(won).size, won.length, "a mission was reported twice");
  }
});

test("a saved state comes back as it was, and a restored one reports nothing by itself", () => {
  for (const id of JOB_IDS) for (let step = 1; step <= JOBS[id].steps; step++) {
    const s = at(id, step);
    const same = q => { const back = sanitize(JSON.parse(JSON.stringify(q, (k, v) => (k.startsWith("_") ? undefined : v)))); for (const k of Object.keys(initialState())) assert.equal(back[k], q[k], `${id} ${step} ${q.phase} ${k}`); return back; };
    same(s);
    if (id === "free") continue;
    if (QUESTIONS[`${id}-${step}`]) { const t = { ...s }; act(t, "guess:" + QUESTIONS[`${id}-${step}`].options[0][0]); if (t.phase === "try") same(t); }
    solve(s);
    const back = same(s);
    assert.deepEqual(letGo(back), []); assert.deepEqual(land(back), []);
  }
  // saved while the wheel was running: the question is asked again
  const s = at("turn"); markAt(s, 30); letGo(s); act(s, "go");
  const back = sanitize({ ...s });
  assert.equal(back.phase, "place"); assert.equal(back.deg, 0); assert.equal(back.twin, 30);
});

test("forged state: any junk ends in a state that can be played", () => {
  const junk = [undefined, null, NaN, Infinity, -1e9, 1e9, 2.5, -3, "", "bu", "told", "run", "ask", "try", "place", true, false, [], {}, "__proto__", "constructor", 0, 1, 2, 4, 359.999, "rope", "photo", "turn", "mirror", "shadow", "two", "same"];
  const r = rng(7);
  const keys = Object.keys(initialState());
  for (const bad of [null, undefined, 5, "x", [], { job: {} }]) sane({ ...initialState(), ...sanitize(bad) }, "junk");
  for (let i = 0; i < 6000; i++) {
    const s = {};
    for (const k of keys) if (r() < 0.8) s[k] = junk[Math.floor(r() * junk.length)];
    if (r() < 0.6) s.job = JOB_IDS[Math.floor(r() * 6)];
    if (r() < 0.6) s.phase = ["ask", "try", "place", "told", "run"][Math.floor(r() * 5)];
    if (r() < 0.6) s.step = Math.floor(r() * 6);
    s.evil = 1;
    const c = sanitize(s, initialState());
    assert.deepEqual(Object.keys(c).filter(k => !k.startsWith("_")).sort(), [...keys].sort());
    for (const k of keys) assert.equal(typeof c[k], typeof initialState()[k], k);
    assert.ok(c.phase !== "run");
    assert.ok(c.radius % 5 === 0 && c.radius >= 30 && c.radius <= 50 && c.glow in GLOWS);
    sane(c, JSON.stringify(s));
    const t = { ...c };
    if (t.phase === "told" && isRight(t) === false && (t.job === "turn" || t.job === "photo")) act(t, "again");
    else if (t.phase === "told" && t.job !== "free") act(t, "next");
    sane(t, "after " + JSON.stringify(s));
  }
});
