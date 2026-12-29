import test from "node:test";
import assert from "node:assert/strict";
import {
  sides, ratios, rad, deg, EXACT, EXACT_VALUES, TASKS, taskAngle, taskMet, num, about, exact, eq, plain, JOBS, WORK, ROUNDS, FN, DEF, SIDE_KEY, A345, LEN, ANGLE, SET, RISE, TILT, RUN, MAST, PARTNER,
  REEL, SLOPE, PAPER, TILES, KITES, COLORS_OF, initialState, inRound, isWon, wonCount, jobDone, maxAngle, setAngle, maxSet, setLen, setRise, setTilt, setNumber, panelNumber, startRound, startTask, nextOf, triangle, SIDES, tagGoal, tagsRight, tagsFull, placeTag,
  reel, hits, slip, fractionRight, placeTile, choices, pickRight, proved, isSolved, canPick, choose, canTry, drop, dropWords, book, card, verdict, footnote, marks, sanitize,
} from "./model.js";

const near = (a, b, eps = 1e-9) => assert.ok(Math.abs(a - b) < eps, `${a} ≉ ${b}`);
const at = (job, round = 0) => { const s = initialState(); startRound(s, job, round); return s; };
const range = ({ min, max, step }) => Array.from({ length: Math.round((max - min) / step) + 1 }, (_, i) => min + i * step);
const vn = text => Number(text.replace(/\./g, "").replace(",", ".").replace("−", "-"));

// ---------- the maths kept from the first version ----------
test("ratios come from the side lengths (3–4–5 triangle)", () => {
  const alpha = deg(Math.atan2(3, 4)); // AC = 3, AB = 4, BC = 5
  const s = sides(alpha, 5);
  near(s.ab, 4);
  near(s.ac, 3);
  near(s.ab ** 2 + s.ac ** 2, s.bc ** 2); // Pythagoras
  const r = ratios(alpha, 5);
  near(r.sin, 3 / 5);
  near(r.cos, 4 / 5);
  near(r.tan, 3 / 4);
  near(r.cot, 4 / 3);
  const c = ratios(alpha, 5, true); // angle C: opposite AB, adjacent AC
  near(c.sin, 4 / 5);
  near(c.tan, 4 / 3);
});

test("ratios do not depend on the size of the triangle", () => {
  for (const alpha of [10, 35, 72]) {
    const a = ratios(alpha, 2);
    const b = ratios(alpha, 7.5);
    for (const k of ["sin", "cos", "tan", "cot"]) near(a[k], b[k]);
  }
});

test("complementary angles, tan·cot = 1, sin² + cos² = 1, sin and cos below 1", () => {
  for (let alpha = 1; alpha < 90; alpha++) {
    const r = ratios(alpha, 4);
    const c = ratios(90 - alpha, 4);
    near(r.sin, c.cos);
    near(r.tan, c.cot);
    near(r.sin, ratios(alpha, 4, true).cos, 1e-12); // angle C is 90° − α in the same triangle
    near(r.tan * r.cot, 1);
    near(r.sin ** 2 + r.cos ** 2, 1);
    near(r.tan, r.sin / r.cos);
    assert.ok(r.sin > 0 && r.sin < 1 && r.cos > 0 && r.cos < 1);
  }
});

test("exact values at 30°, 45°, 60°", () => {
  for (const a of [30, 45, 60]) {
    const r = ratios(a, 3);
    for (const k of ["sin", "cos", "tan", "cot"]) near(r[k], EXACT_VALUES[a][k], 1e-12);
  }
  near(EXACT_VALUES[30].sin, 1 / 2);
  near(EXACT_VALUES[60].tan, Math.sqrt(3));
});

test("the printed exact values say the same as the numbers", () => {
  const value = t => { // "√3/2", "1", "√2"
    const [a, b = "1"] = t.split("/");
    const n = q => (q[0] === "√" ? Math.sqrt(Number(q.slice(1))) : Number(q));
    return n(a) / n(b);
  };
  for (const a of [30, 45, 60]) for (const k of ["sin", "cos", "tan", "cot"]) near(value(EXACT[a][k]), EXACT_VALUES[a][k], 1e-12);
});

test("finding the angle from a ratio", () => {
  near(taskAngle(TASKS[1]), 30);
  near(taskAngle(TASKS[2]), 60);
  near(taskAngle(TASKS[3]), 45);
  assert.equal(Math.round(taskAngle(TASKS[4])), 53);
  assert.equal(Math.round(taskAngle(TASKS[5])), 63);
  assert.equal(Math.round(taskAngle(TASKS[6])), 26);
  assert.equal(Math.round(taskAngle(TASKS[7])), 18);
  assert.ok(taskMet(30, 1) && !taskMet(31, 1) && !taskMet(30, 0));
  for (const t of TASKS.slice(1)) assert.ok(taskAngle(t) >= ANGLE.min && taskAngle(t) <= ANGLE.max, "reachable in the scene");
});

// ---------- number text ----------
test("'=' only where the shown number is exact", () => {
  assert.equal(eq(0.6, 2), "= 0,6");
  assert.equal(eq(ratios(30).sin, 3), "= 0,5");
  assert.equal(eq(ratios(45).tan, 2), "= 1");
  assert.equal(eq(ratios(30).cos, 2), "≈ 0,87");
  assert.equal(eq(ratios(40).cos, 3), "≈ 0,766");
  assert.equal(plain("sin α = {đối|huyền} = {9|15}"), "sin α = đối/huyền = 9/15");
});

// ---------- job 1 ----------
test("job 1a: at the 3-4-5 angle every whole string gives exactly 0,6, 0,8 and 0,75", () => {
  const s = at("size");
  assert.equal(s.len, 15);
  for (const len of range(LEN)) {
    s.len = len;
    const t = triangle(s);
    near(t.sin, 0.6, 1e-12);
    near(t.cos, 0.8, 1e-12);
    near(t.tan, 0.75, 1e-12);
    assert.ok(exact(t.opp, 1) && exact(t.adj, 1), "the lengths shown are not rounded");
    near(vn(num(t.opp)) / len, 0.6);
  }
});

test("job 1a: guess, measure three strings, then the guess is judged", () => {
  const s = at("size");
  assert.equal(canTry(s), false);
  s.len = 30;
  assert.equal(drop(s), false, "no measuring before the guess");
  s.len = 15;
  assert.ok(choose(s, 0));
  assert.equal(choose(s, 1), false, "a guess stands until the test is done");
  s.len = 16;
  assert.equal(drop(s), false, "too close to what was measured");
  s.len = 30;
  assert.ok(drop(s));
  assert.equal(proved(s), false);
  s.len = 5;
  assert.ok(drop(s));
  assert.ok(proved(s) && !isSolved(s));
  assert.equal(verdict(s).tone, "bad");
  assert.equal(book(s), false);
  assert.ok(choose(s, 1));
  assert.ok(isSolved(s) && book(s) && !book(s));
  assert.match(verdict(s).text, /15, 30 và 5 m/);
});

test("job 1b: any three measured angles show sin growing and cos shrinking, also after rounding", () => {
  let last = null;
  for (const a of range(ANGLE)) {
    const row = [vn(num(ratios(a).sin, 2)), vn(num(ratios(a).cos, 2))];
    if (last) assert.ok(row[0] > last[0] && row[1] < last[1], `${a}°`);
    last = row;
  }
});

test("job 1c: only tan can pass 1, exactly when the angle is above 45°", () => {
  for (const a of range({ min: 15, max: 75, step: 1 })) {
    const r = ratios(a);
    assert.ok(r.sin < 1 && r.cos < 1);
    assert.equal(r.tan > 1 + 1e-9, a > 45);
  }
  const s = at("size", 2);
  choose(s, 2);
  setAngle(s, 45);
  assert.equal(drop(s), false);
  setAngle(s, 50);
  assert.ok(drop(s) && isSolved(s));
});

// ---------- job 2 ----------
test("job 2: the names follow the chosen angle, and the picture agrees with the lengths", () => {
  for (const round of [0, 1, 2]) {
    const s = at("sides", round), t = triangle(s);
    const len = [t.ac, t.ab, t.bc]; // sides 0, 1, 2
    near(len[tagGoal(s)[0]], t.opp);
    near(len[tagGoal(s)[1]], t.adj);
    near(len[tagGoal(s)[2]], t.hyp);
    assert.equal(Math.max(...len), t.hyp);
    assert.equal(SIDES(s).length, 3);
  }
  assert.deepEqual(tagGoal(at("sides", 0)).slice(0, 2), tagGoal(at("sides", 1)).slice(0, 2).reverse());
});

test("job 2: every way to lay the tags is judged with a true reason", () => {
  const orders = [[0, 1, 2], [0, 2, 1], [1, 0, 2], [1, 2, 0], [2, 0, 1], [2, 1, 0]];
  for (const round of [0, 1, 2]) for (const o of orders) {
    const s = at("sides", round);
    o.forEach((side, tag) => placeTag(s, tag, side));
    assert.ok(tagsFull(s) && !isSolved(s), "not before the lamp is on");
    s.lit = true;
    const right = o.every((side, tag) => side === tagGoal(s)[tag]);
    assert.equal(isSolved(s), right);
    assert.equal(verdict(s).tone, right ? "good" : "bad");
    if (!right) assert.equal(/Thẻ huyền chưa đúng/.test(verdict(s).text), o[2] !== 2);
  }
});

test("job 2: a side carries one tag; moving a tag turns the lamp off", () => {
  const s = at("sides");
  placeTag(s, 0, 2);
  placeTag(s, 1, 2);
  assert.deepEqual(s.tags, [-1, 2, -1]);
  placeTag(s, 0, 0);
  placeTag(s, 2, 1);
  s.lit = true;
  assert.ok(placeTag(s, 2, 2));
  assert.deepEqual([s.tags, s.lit], [[0, -1, 2], false]);
  for (const bad of [[3, 0], [0, 3], [0, -2]]) assert.equal(placeTag(s, ...bad), false);
});

test("job 2d: among all angles only 90° − 35° has cos equal to sin 35°", () => {
  for (const a of range(ANGLE)) {
    const s = at("sides", 3);
    choose(s, 1);
    setAngle(s, a);
    const text = verdict(s).text;
    if (a !== 55) assert.equal(/lớn hơn 0,574/.test(text), ratios(a).cos > ratios(PARTNER).sin, text);
    assert.equal(drop(s), a === 55);
    assert.equal(isSolved(s), a === 55);
  }
  near(ratios(55).cos, ratios(35).sin, 1e-12);
  assert.equal(num(ratios(35).sin, 3), "0,574");
  near(ratios(55, 20).adj, ratios(35, 20).opp, 1e-12); // the same length in both triangles
});

// ---------- job 3 ----------
test("job 3: angle and one side give the asked side, by the definition of the right ratio", () => {
  near(reel(at("reel", 0)).need, 24); // 12 : sin 30°
  near(reel(at("reel", 1)).need, 25 * Math.cos(rad(40)));
  near(reel(at("reel", 2)).need, 15 * Math.tan(rad(50)));
  for (const round of [0, 1, 2]) {
    const s = at("reel", round), q = reel(s);
    near(q[q.known], q.value);
    near(q[SIDE_KEY[DEF[q.fn][0]]] / q[SIDE_KEY[DEF[q.fn][1]]], ratios(q.angle)[q.fn]);
    assert.ok([q.known, q.ask].every(k => DEF[q.fn].map(n => SIDE_KEY[n]).includes(k)), "the right ratio has both sides");
    assert.equal(choices(s).right, FN.indexOf(q.fn));
  }
});

test("job 3: a hit is the exact length rounded to the metre, one number only, within half a metre", () => {
  for (const [round, want] of [[0, 24], [1, 19], [2, 18]]) {
    const s = at("reel", round);
    assert.equal(canTry(s), false);
    choose(s, choices(s).right);
    const good = range(SET).filter(n => { s.thrown = false; setNumber(s, n); s.thrown = true; return isSolved(s); });
    assert.deepEqual(good, [want]);
    assert.ok(Math.abs(want - reel(s).need) <= 0.5);
    // the calculation printed after a hit really gives that number
    setNumber(s, want);
    s.thrown = true;
    const text = plain(verdict(s).text);
    if (round) { const [, a, b, c] = text.match(/≈ (\d+) · ([\d,]+) = ([\d,]+),/); near(vn(a) * vn(b), vn(c), 0.0051); assert.equal(Math.round(vn(c)), want); }
  }
});

test("job 3: a wrong ratio is named as such and may be changed at once; the right one stands", () => {
  for (const round of [0, 1, 2]) for (const i of [0, 1, 2]) {
    const s = at("reel", round), right = i === choices(s).right;
    choose(s, i);
    assert.equal(verdict(s).tone, right ? "go" : "bad");
    assert.equal(canPick(s), !right);
    assert.equal(canTry(s), right);
  }
});

test("job 3: the usual slips are recognised, and nothing false is said about any number", () => {
  const s = at("reel", 0);
  s.pick = 0;
  setNumber(s, 6);
  assert.deepEqual(slip(s), { fn: "sin", op: "nhân", right: "chia" }); // multiplied instead of divided
  setNumber(s, 14);
  assert.equal(slip(s).fn, "cos");
  for (const round of [0, 1, 2]) for (const n of range({ ...SET, max: maxSet(at("reel", round)) })) {
    const q = at("reel", round);
    q.pick = choices(q).right;
    setNumber(q, n);
    q.thrown = true;
    const text = verdict(q).text, need = reel(q).need;
    if (hits(q)) { assert.equal(slip(q), null); continue; }
    assert.ok(!plain(text).includes(`${Math.round(need)} m`) || round === 0, "the answer is not given away");
    if (round === 0) assert.equal(/chưa tới/.test(text), n < 24, text);
    if (round === 1) assert.equal(/xa cọc hơn/.test(text), n < need, text);
    if (round === 2) assert.equal(/chưa tới/.test(text), n < need, text);
    const e = slip(q);
    if (e) assert.equal(Math.round(e.op === "nhân" ? REEL[round].value * ratios(REEL[round].angle)[e.fn] : REEL[round].value / ratios(REEL[round].angle)[e.fn]), n);
    if (/dây là cạnh huyền, phải dài hơn 12/.test(text)) assert.ok(n < 12);
  }
});

// ---------- job 4 ----------
test("job 4: a slope sign is the tangent: 10% is about 5,7°, 100% is 45°", () => {
  const s = at("slope", 0);
  choose(s, 1);
  for (const r of [0, 9, 11, 40]) { setRise(s, r); assert.equal(drop(s), false); }
  setRise(s, 10);
  near(triangle(s).tan, 0.1, 1e-12);
  assert.equal(num(triangle(s).alpha), "5,7");
  assert.ok(drop(s) && isSolved(s));
  const q = at("slope", 1);
  choose(q, 0);
  setRise(q, 100);
  near(triangle(q).alpha, 45);
  assert.ok(drop(q) && isSolved(q));
  assert.equal(num(10 * 5.7, 0), "57"); // the tempting wrong answer
});

test("job 4c: 3,4 m up on 10 m of road is nearest to the sine of 20°", () => {
  const goal = SLOPE[2].height / SLOPE[2].road;
  const best = range(TILT).sort((a, b) => Math.abs(ratios(a).sin - goal) - Math.abs(ratios(b).sin - goal))[0];
  assert.equal(best, SLOPE[2].tilt);
  assert.equal(num(ratios(20).sin, 3), "0,342");
  const s = at("slope", 2);
  choose(s, 2);
  assert.equal(canTry(s), false); // tan needs the ground distance, which is not known
  choose(s, 0);
  for (const a of range(TILT)) { setTilt(s, a); const q = { ...s }; assert.equal(drop(q), a === 20); }
});

// ---------- job 5 ----------
test("job 5: twice the angle is not twice the ratio, and the printed steps add up", () => {
  const [a, b, c] = [0, 1, 2].map(r => marks(at("double", r)));
  near(a[2].v, 10);
  near(a[4].v, 10 * Math.sqrt(3));
  near(b[4].v / b[2].v, 3); // tan 60° = 3 tan 30°
  assert.deepEqual([num(b[2].v), num(b[4].v)], ["7,5", "22,5"]);
  near(MAST * ratios(60).tan, b[4].v);
  near(c[2].v, 10 * Math.sqrt(3));
  near(c[4].v, 10);
  assert.ok(c[4].v > c[2].v / 2 && num(c[2].v / 2) === "8,7" && num(vn(num(c[2].v)) / 2) === "8,7");
  for (const m of [a, b, c]) {
    let sum = m[0].v;
    for (const q of m.slice(1)) { sum += vn(num(q.step)); near(sum, vn(num(q.v)), 1e-6); }
  }
  assert.deepEqual(a.slice(1).map(q => num(q.step)), ["5,2", "4,8", "4,1", "3,2"]); // quoted in the verdict
  for (let i = 2; i < 5; i++) assert.ok(a[i].step < a[i - 1].step && b[i].step > b[i - 1].step);
});

test("job 5: solved only at 60°, and the pole ends there", () => {
  for (const round of [0, 1, 2]) for (const v of range(ANGLE)) {
    const s = at("double", round);
    choose(s, 1);
    setAngle(s, v);
    if (round === 1) assert.ok(s.alpha <= 60);
    assert.equal(drop(s), s.alpha === 60);
    assert.equal(isSolved(s), s.alpha === 60);
  }
});

// ---------- job 6 ----------
test("job 6: the folded papers are right triangles with the special angles", () => {
  for (const q of PAPER) {
    near(q.opp ** 2 + q.adj ** 2, q.hyp ** 2);
    near(q.opp / q.hyp, Math.sin(rad(q.angle)));
    near(q[SIDE_KEY[DEF[q.fn][0]]] / q[SIDE_KEY[DEF[q.fn][1]]], EXACT_VALUES[q.angle][q.fn]);
  }
  for (const [i, tiles] of TILES.entries()) {
    const seen = Object.fromEntries(tiles.map(t => [t.side, t.v]));
    const q = PAPER[i];
    assert.deepEqual([seen.BC, seen.AC, seen.AB], q.at === "B" ? [q.hyp, q.opp, q.adj] : [q.hyp, q.adj, q.opp]);
    for (const t of tiles) near(t.text[0] === "√" ? Math.sqrt(Number(t.text.slice(1))) : Number(t.text), t.v);
  }
});

test("job 6: every fraction gets the right verdict and a true reason", () => {
  for (const round of [0, 1, 2]) for (let a = 0; a < 3; a++) for (let b = 0; b < 3; b++) if (a !== b) {
    const s = at("paper", round);
    if (round < 2) assert.equal(placeTile(s, a, 0), false, "fold first");
    s.folded = true;
    assert.ok(placeTile(s, a, 0) && placeTile(s, b, 1));
    const v = TILES[round][a].v / TILES[round][b].v, q = PAPER[round];
    assert.equal(isSolved(s), Math.abs(v - EXACT_VALUES[q.angle][q.fn]) < 1e-9);
    const text = verdict(s).text;
    if (/lớn hơn 1\. sin/.test(text)) assert.ok(v > 1);
    if (/bằng 1\. sin/.test(text)) near(v, 1);
    if (/tức cos/.test(text)) near(v, EXACT_VALUES[q.angle].cos);
    if (/tức cot/.test(text)) near(v, EXACT_VALUES[q.angle].cot);
    if (/không dùng cạnh huyền/.test(text)) assert.ok([a, b].includes(2));
  }
  const s = at("paper", 1);
  s.folded = true;
  placeTile(s, 1, 0);
  placeTile(s, 1, 1); // the same tile moves, it is not doubled
  assert.deepEqual(s.slots, [-1, 1]);
  assert.ok(placeTile(s, 1, -1) && !placeTile(s, 1, -1));
});

// ---------- all rounds ----------
/** Play one round to its win, the way a learner would. */
function win(s) {
  const c = choices(s);
  if (c) choose(s, c.right);
  if (inRound(s, "size", 0)) for (const l of [22, 30]) { setLen(s, l); drop(s); }
  else if (inRound(s, "size", 1)) for (const a of [15, 75]) { setAngle(s, a); drop(s); }
  else if (inRound(s, "size", 2)) { setAngle(s, 60); drop(s); }
  else if (inRound(s, "sides", 3)) { setAngle(s, 55); drop(s); }
  else if (s.job === "sides") { tagGoal(s).forEach((side, tag) => placeTag(s, tag, side)); s.lit = true; }
  else if (s.job === "reel") { setNumber(s, Math.round(reel(s).need)); s.thrown = true; }
  else if (inRound(s, "slope", 2)) { setTilt(s, 20); drop(s); }
  else if (s.job === "slope") { setRise(s, SLOPE[s.round].rise); drop(s); }
  else if (s.job === "double") { setAngle(s, 60); drop(s); }
  else if (s.job === "paper") { s.folded = true; [[1, 0], [2, 1]].forEach(([t, k]) => placeTile(s, s.round === 2 ? t - 1 : t, k)); }
  return book(s);
}

test("every round can be won once, in order, and the jobs follow each other", () => {
  const s = initialState();
  for (let i = 0; i < 19; i++) {
    assert.equal(isSolved(s), false);
    assert.equal(verdict(s).tone, "ask");
    assert.ok(win(s), `${s.job} ${s.round}`);
    assert.equal(verdict(s).tone, "good");
    assert.equal(book(s), false);
    assert.equal(jobDone(s), s.round === ROUNDS[s.job] - 1);
    startRound(s, ...nextOf(s));
  }
  assert.equal(s.job, "free");
  assert.ok(WORK.every(j => jobDone(s, j) && wonCount(s, j) === ROUNDS[j]));
  assert.equal(isSolved(s), false);
  assert.deepEqual(nextOf(s), ["size", 0]);
});

test("a wrong guess never wins, and may be mended after the test", () => {
  for (const job of WORK) for (let round = 0; round < ROUNDS[job]; round++) {
    const s = at(job, round), c = choices(s);
    if (!c || c.method) continue;
    for (const [i] of c.labels.entries()) if (i !== c.right) {
      const q = at(job, round);
      choose(q, i);
      win(q); // choose() inside is refused: the guess stands
      assert.equal(q.pick, i);
      assert.equal(isSolved(q), false);
      assert.equal(verdict(q).tone, "bad");
      assert.ok(choose(q, c.right) && isSolved(q));
    }
  }
});

test("nothing is given away before the guess", () => {
  const secret = { size: ["bằng nhau", null, "tan α > 1"], sides: [null, null, null, "55"], reel: ["24", "19", "18"], slope: ["5,7", "45", "sin"], double: ["17,3", "22,5", " 10 m"] };
  for (const [job, words] of Object.entries(secret)) words.forEach((w, round) => {
    if (w) assert.ok(!plain(card(at(job, round))[1]).includes(w), `${job} ${round}: ${w}`);
  });
});

test("free flying: all four ratios for either angle, printed numbers agree with each other", () => {
  let far = 0;
  for (const alpha of range({ min: 15, max: 75, step: 1 })) for (const len of range(LEN)) for (const atC of [false, true]) {
    const s = { ...at("free"), alpha, len, atC }, t = triangle(s);
    near(t.sin, ratios(t.angle).sin, 1e-12);
    near(t.tan, ratios(t.angle).tan, 1e-9);
    for (const fn of ["sin", "cos", "tan", "cot"]) {
      const [a, b] = DEF[fn].map(n => vn(num(t[SIDE_KEY[n]], 2)));
      far = Math.max(far, Math.abs(a / b - t[fn]) / t[fn]);
    }
  }
  assert.ok(far < 0.005, `rounded lengths change a ratio by ${far}`); // at most half a percent
});

test("free flying: a task is met at one whole degree and says so", () => {
  for (let task = 1; task < TASKS.length; task++) {
    const met = range({ min: 15, max: 75, step: 1 }).filter(a => taskMet(a, task));
    assert.equal(met.length, 1);
    const s = { ...at("free"), task, alpha: met[0] };
    assert.equal(verdict(s).tone, "good");
    assert.equal(verdict({ ...s, alpha: met[0] + 1 }).tone, "go");
  }
});

// ---------- robustness ----------
let seed = 7;
const rnd = () => (seed = (seed * 1103515245 + 12345) % 2147483648) / 2147483648;
const int = (a, b) => a + Math.floor(rnd() * (b - a + 1));
const anyOf = a => a[int(0, a.length - 1)];

function check(s) {
  const t = triangle(s);
  for (const k of ["alpha", "ab", "ac", "bc", "sin", "cos"]) assert.ok(Number.isFinite(t[k]), k);
  near(t.ab ** 2 + t.ac ** 2, t.bc ** 2, 1e-6);
  const v = verdict(s);
  assert.ok(["ask", "go", "good", "bad"].includes(v.tone));
  for (const text of [v.text, footnote(s), ...card(s)]) assert.ok(text && !/NaN|undefined|null|Infinity/.test(text), text);
  assert.ok(plain(v.text).length <= 185, `${plain(v.text).length}: ${v.text}`);
  if (isSolved(s)) assert.equal(v.tone, "good");
  assert.ok(s.rows.length <= 3 && s.won.every((m, i) => m >= 0 && m < 1 << ROUNDS[WORK[i]]));
  assert.deepEqual(JSON.parse(JSON.stringify(sanitize(JSON.parse(JSON.stringify(s))))), JSON.parse(JSON.stringify(s)), "a reached state survives saving");
}

test("random play: 6.000 moves never break a rule, and every reached state can be saved and restored", () => {
  const s = initialState();
  for (let i = 0; i < 6000; i++) {
    const move = int(0, 11);
    if (move === 0 && rnd() < 0.4) startRound(s, anyOf(JOBS), int(0, 3));
    if (move === 1) choose(s, int(0, 3));
    if (canTry(s)) {
      if (move === 2 && !inRound(s, "size", 0) && (s.job === "size" || s.job === "double" || s.job === "free" || inRound(s, "sides", 3))) setAngle(s, int(0, 90));
      if (move === 3 && (inRound(s, "size", 0) || s.job === "free")) setLen(s, int(0, 50));
      if (move === 4 && inRound(s, "slope", 0, 1)) setRise(s, anyOf([10, 100, int(-9, 150)]));
      if (move === 5 && inRound(s, "slope", 2)) setTilt(s, anyOf([20, int(0, 60)]));
      if (move === 6 && s.job === "reel") setNumber(s, anyOf([24, 19, 18, int(0, 50)]));
      if (move === 7 && s.job === "reel") s.thrown = true;
      if (move === 8) drop(s);
    }
    if (move === 9) { placeTag(s, int(0, 2), int(-1, 2)); if (s.job === "paper") { s.folded = true; placeTile(s, int(0, 2), int(-1, 1)); } }
    if (move === 10 && inRound(s, "sides", 0, 1, 2) && tagsFull(s)) s.lit = true;
    if (move === 11 && s.job === "free") { s.atC = rnd() < 0.5; s.task = int(0, 7); }
    if (rnd() < 0.05 && !isSolved(s)) win(s);
    book(s);
    check(s);
  }
  assert.ok(WORK.every(j => jobDone(s, j)));
});

test("forged state is brought back to something reachable", () => {
  const junk = [null, undefined, NaN, Infinity, -1, 1e9, 0.5, "x", {}, [], [9, 9, 9], [1, 1, 1], true, "__proto__", "toString"];
  for (let i = 0; i < 3000; i++) {
    const s = {};
    for (const key of Object.keys(initialState())) if (rnd() < 0.7) s[key] = anyOf(junk);
    if (rnd() < 0.6) s.job = anyOf(JOBS);
    if (rnd() < 0.6) s.round = int(0, 4);
    if (rnd() < 0.6) s.pick = int(-1, 3);
    if (rnd() < 0.3) s.rows = Array.from({ length: int(0, 9) }, () => anyOf([5, 15, 20, 30, 75, "a", 1e9]));
    if (rnd() < 0.3) s.slots = [int(-2, 3), int(-2, 3)];
    if (rnd() < 0.3) s.tags = [int(-2, 3), int(-2, 3), int(-2, 3)];
    const out = sanitize(s, initialState());
    assert.deepEqual(Object.keys(out).sort(), Object.keys(initialState()).sort());
    assert.ok(KITES.includes(out.kite) && COLORS_OF.includes(out.color));
    check(out);
  }
  for (const bad of [null, 5, "x", []]) check(sanitize(bad));
});

test("a forged experiment without a guess proves nothing", () => {
  const s = sanitize({ job: "double", round: 0, pick: -1, alpha: 60, found: true });
  assert.deepEqual([s.found, s.alpha], [false, 30]);
  assert.equal(sanitize({ job: "reel", round: 0, pick: 1, set: 24, thrown: true }).thrown, false);
  assert.deepEqual(sanitize({ job: "size", round: 0, pick: -1, len: 30, rows: [15, 20, 30] }).rows, [15]);
});

test("a challenge never starts already solved, and its angle can be reached", () => {
  for (let task = 1; task < TASKS.length; task++) for (let a = ANGLE.min; a <= ANGLE.max; a++) {
    const s = initialState();
    startRound(s, "free");
    setAngle(s, a);
    startTask(s, task);
    assert.equal(s.task, task);
    assert.ok(!taskMet(s.alpha, task), `${task} at ${a}`);
    setAngle(s, taskAngle(TASKS[task]));
    assert.ok(taskMet(s.alpha, task));
  }
  const s = at("free");
  startTask(s, 99);
  assert.ok(TASKS[s.task] !== undefined);
});

test("a rounded length is marked with ≈, an exact one is not", () => {
  assert.equal(about(9), "9");
  assert.equal(about(9.6), "9,6");
  assert.equal(about(20 * Math.sin(rad(60))), "≈ 17,3");
  assert.equal(about(24.0007, 2), "≈ 24");
  assert.equal(about(20 * Math.sin(rad(30))), "10");
});

test("letting go where nothing new is measured always says why, and only then", () => {
  for (const round of [0, 1]) for (const v of range(round ? ANGLE : LEN)) {
    const s = at("size", round);
    assert.equal(dropWords(s), "", "nothing to say before the guess");
    choose(s, 0);
    if (round) setAngle(s, v); else setLen(s, v);
    const words = dropWords(s), rows = s.rows.length;
    assert.equal(drop(s), words === "", `${round} ${v}`);
    assert.equal(s.rows.length, rows + (words === "" ? 1 : 0));
  }
});

test("job 3: a number set in the panel after a miss has to be tried again", () => {
  REEL.forEach((_, round) => {
    const s = at("reel", round);
    choose(s, round);
    setNumber(s, 5);
    s.thrown = true;
    s.set = Math.round(reel(s).need); // the kit writes the slider's value before it calls onChange
    panelNumber(s);
    assert.equal(s.set, Math.round(reel(s).need));
    assert.equal(s.thrown, false);
    assert.equal(isSolved(s), false);
    s.thrown = true;
    assert.equal(isSolved(s), true);
  });
  const far = at("reel", 1);
  far.set = 36;
  panelNumber(far);
  assert.equal(far.set, maxSet(far));
});
