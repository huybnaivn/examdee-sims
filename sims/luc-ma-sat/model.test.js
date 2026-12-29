import test from "node:test";
import assert from "node:assert/strict";
import * as M from "./model.js";
import {
  SURFACES, ROUGHNESS, SUPPORTS, G, JOBS, TOKENS, QUESTIONS, PLACES, TOOLS, SKETCHES, CASES, DRAW, FLAG, SPEED, MASS, GRIP, LETTERS, BOX,
  initialState, startPart, choose, finish, after, achieved, verdict, task, sanitize, question, asking, guessRight, token, isDone,
  normal, maxStatic, moving, frictionFor, rigOf, stiffness, pullStep, newBody, stepRig, phase, reading, status, mark, marksOf, marksLeft,
  toolFits, slideLength, slideTime, brakeRun, wayOf, brakeWords, trueFriction, drawnRight, drawnMotion, drawWords, flagRight, flagWords, nextCase, noteFloor, num, newton,
} from "./model.js";

const near = (a, b, tol = 1e-9) => assert.ok(Math.abs(a - b) <= tol, `${a} ≠ ${b}`);
const DT = 1 / 120;
const load = (o = {}) => ({ surface: "go", support: "wide", mass: 20, ...o });
const at = (tk, more = {}) => {
  const [n, part] = tk.split(".").map(Number);
  const s = initialState();
  startPart(s, Object.keys(JOBS).find(id => JOBS[id].n === n), part);
  return Object.assign(s, more);
};
const free = (o = {}) => at("0.1", o);
/** Pull with `want` for t seconds; says what happened. */
function run(b, r, want, t) {
  const said = [];
  for (let i = 0; i < t / DT; i++) { const w = stepRig(b, r, want, DT); if (w) said.push(w); }
  return said;
}
const mulberry32 = a => () => {
  a = (a + 0x6d2b79f5) | 0;
  let t = Math.imul(a ^ (a >>> 15), 1 | a);
  t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
};
/** Every number a sentence prints, with the decimal comma read back. */
const numbers = text => (text.match(/\d+(?:\.\d{3})*(?:,\d+)?/g) ?? []).map(t => Number(t.replace(/\./g, "").replace(",", ".")));

// ---------- the law of friction (kept from the first version) ----------
test("below the limit, static friction equals the pull and the load stays put", () => {
  for (const surface of ROUGHNESS) {
    const s = load({ surface });
    const limit = maxStatic(s);
    near(limit, SURFACES[surface].muS * s.mass * G);
    for (const F of [0, 0.3 * limit, 0.99 * limit, limit]) {
      const f = frictionFor(s, F);
      assert.equal(f.slides, false);
      near(f.force, F);
    }
    const over = frictionFor(s, limit * 1.01);
    assert.equal(over.slides, true);
    near(over.force, moving(s));
    // the same with the balance: it rises with the pull and nothing has moved
    const r = rigOf(free({ surface }));
    const b = newBody(r);
    run(b, r, limit * 0.5, 0.05);
    assert.ok(b.F > 0);
    assert.equal(b.f, b.F);
    run(b, r, limit * 0.5, 4);
    near(b.F, limit * 0.5, 1e-6);
    assert.deepEqual([b.x, b.v, b.sliding], [0, 0, false]);
  }
});

test("sliding friction is μt·N and does not depend on the contact area", () => {
  for (const surface of ROUGHNESS) {
    const wide = load({ surface, support: "wide" });
    const narrow = load({ surface, support: "narrow" });
    near(moving(wide), SURFACES[surface].muK * normal(wide));
    near(moving(wide), moving(narrow));
    near(maxStatic(wide), maxStatic(narrow));
    assert.ok(moving(wide) < maxStatic(wide)); // the balance drops once the load slides
  }
});

test("rolling friction is much smaller than sliding friction", () => {
  for (const surface of ROUGHNESS) {
    const roll = load({ surface, support: "rollers" });
    const slide = load({ surface });
    assert.ok(moving(roll) * 10 <= moving(slide), surface);
    assert.equal(frictionFor(roll, moving(roll) * 1.01).kind, "rolling");
  }
});

test("rougher surfaces give more friction", () => {
  for (let k = 1; k < ROUGHNESS.length; k++) {
    const a = load({ surface: ROUGHNESS[k - 1] });
    const b = load({ surface: ROUGHNESS[k] });
    assert.ok(moving(b) > moving(a));
    assert.ok(maxStatic(b) > maxStatic(a));
  }
});

test("friction is proportional to the weight: twice the mass, twice the friction", () => {
  for (const support of Object.keys(SUPPORTS)) {
    const light = load({ mass: 30, support });
    const heavy = load({ mass: 60, support });
    near(normal(light), 300);
    near(moving(heavy), 2 * moving(light));
    near(maxStatic(heavy), 2 * maxStatic(light));
  }
});

// ---------- the balance and its load ----------
test("a run: static, one slip just above the limit, a drop, then steady at the sliding value, for every load and pace", () => {
  for (const surface of ROUGHNESS) for (const support of Object.keys(SUPPORTS)) for (let mass = MASS.min; mass <= MASS.max; mass += MASS.step) for (const pace of ["slow", "fast"]) {
    const r = rigOf(free({ surface, support, mass, pace }));
    const at = `${surface} ${support} ${mass} ${pace}`;
    assert.ok(r.max >= 1.1 * maxStatic(r), at); // the balance can always beat static friction on the bench
    const b = newBody(r);
    let peak = 0;
    let slips = 0;
    for (let i = 0; i < 25 / DT; i++) {
      const was = b.x;
      const said = stepRig(b, r, r.max, DT);
      if (said === "slip") { slips++; near(b.x, 0, 0.01); }
      assert.notEqual(said, "stop", at);
      peak = Math.max(peak, b.F);
      assert.ok(b.x >= was && b.v >= 0, at); // friction never drives the load backwards
      if (b.sliding) near(b.f, moving(r));
      else { assert.equal(b.f, b.F); assert.ok(b.f <= maxStatic(r) + 1e-6); }
    }
    assert.equal(slips, 1, at);
    assert.ok(peak >= maxStatic(r), at);
    assert.equal(phase(b, r), "steady", at);
    near(b.F, moving(r), 0.05);
    near(b.v, r.walk, 0.03 * r.walk);
  }
});

test("letting go: friction slows the load, it stops, and it does not run back", () => {
  const r = rigOf(at("1.2"));
  const b = newBody(r);
  run(b, r, 120, 5);
  assert.equal(b.sliding, true);
  const x = b.x;
  assert.deepEqual(run(b, r, 0, 2), ["stop"]);
  assert.deepEqual([b.v, b.sliding, b.F, b.f], [0, false, 0, 0]);
  assert.ok(b.x > x && b.x - x < 0.2);
  assert.equal(phase(b, r), "slack");
});

test("the statue: the strongest buffalo cannot move it, on three rollers the calf can", () => {
  const stuck = rigOf(at("2.1", { logs: 2 }));
  assert.equal(stuck.max, M.TRAU);
  const b = newBody(stuck);
  assert.deepEqual(run(b, stuck, 1e9, 10), []);
  near(b.F, M.TRAU);
  assert.equal(b.x, 0);
  near(maxStatic(stuck), 900); // "hơn 900 N mới nhúc nhích"
  const rolls = rigOf(at("2.1", { logs: 3 }));
  assert.ok(rolls.max === M.NGHE && rolls.max < M.TRAU);
  near(moving(rolls), 20);
  const c = newBody(rolls);
  assert.deepEqual(run(c, rolls, 60, 12), ["slip"]);
  assert.equal(phase(c, rolls), "steady");
});

test("printed readings: equal text only while the forces really agree", () => {
  const r = rigOf(at("1.2"));
  const b = newBody(r);
  let hidden = 0;
  for (let i = 0; i < 6 / DT; i++) {
    stepRig(b, r, 95, DT);
    const t = reading(b, r);
    if (["hold", "edge", "slack", "steady"].includes(phase(b, r))) assert.equal(t.F, t.f);
    else {
      assert.notEqual(newton(t.F), newton(t.f));
      assert.equal(Math.sign(t.F - t.f), Math.sign(b.F - b.f) || -1);
      if (Math.round(b.F * 10) === Math.round(b.f * 10)) hidden++;
    }
    near(t.f, b.f, 0.051);
    near(t.F, b.F, 0.151);
  }
  assert.ok(hidden > 0); // the rule was needed
});

test("the sentence about the load agrees with the forces in every phase", () => {
  const seen = new Set();
  for (const s of [at("1.2"), at("2.1", { logs: 3 }), free({ surface: "tham" }), free({ support: "rollers", mass: 40 })]) {
    const r = rigOf(s);
    const b = newBody(r);
    const look = () => {
      const p = phase(b, r), text = status(s, b);
      seen.add(p);
      assert.ok(text && !text.includes("undefined"));
      if (p === "slack") assert.equal(b.f, 0);
      if (p === "hold") { near(b.f, b.F); assert.ok(text.includes(newton(b.f)) && b.v === 0); }
      if (p === "edge") assert.ok(b.v === 0 && maxStatic(r) - b.f < 0.06);
      if (p === "faster") assert.ok(b.F > b.f && b.a > 0);
      if (p === "slower") assert.ok(b.F <= b.f && b.a <= 0);
      if (p === "steady") near(b.F, b.f, 0.04);
      if (p !== "slack" && !["hold", "edge"].includes(p)) assert.ok(b.v >= 0);
    };
    look();
    for (const want of [maxStatic(r) / 2, maxStatic(r), r.max, 0]) for (let i = 0; i < 8 / DT; i++) { stepRig(b, r, want, DT); look(); }
  }
  assert.deepEqual([...seen].sort(), ["edge", "faster", "hold", "slack", "slower", "steady"]);
});

// ---------- the questions ----------
test("every question has one right answer and a reply to each letter; nothing is given away before", () => {
  for (const [tk, q] of Object.entries(QUESTIONS)) {
    assert.ok(TOKENS.includes(tk));
    assert.equal(q.options.length, 3);
    for (const letter of LETTERS) {
      const s = at(tk);
      assert.equal(asking(s), true);
      assert.equal(achieved(s, { steady: true, ran: true, shown: true }), false); // no goal before the guess
      assert.equal(choose(s, "x"), false);
      assert.equal(choose(s, letter), true);
      assert.equal(choose(s, "a"), false); // one guess only
      assert.equal(guessRight(s), letter === q.right);
      assert.equal(verdict(s), q.win[letter]);
      assert.equal(/^Đúng/.test(verdict(s)), letter === q.right, `${tk}${letter}: ${verdict(s)}`);
    }
  }
});

test("the numbers in the questions and replies are the model's numbers", () => {
  const pull = rigOf(at("1.1")), one = rigOf(at("5.3")), two = rigOf(at("5.3", { side: "b" }));
  near(maxStatic(pull), 90); near(moving(pull), 70); near(moving(one), 70); near(moving(two), 140);
  assert.ok(M.START_PULL < maxStatic(pull));
  for (const tk of ["1.2", "5.1", "5.2"]) for (const t of Object.values(QUESTIONS[tk].win)) for (const n of numbers(t)) assert.ok([70, 90].includes(n), t);
  near(moving(one) / normal(one), 0.35); near(moving(two) / normal(two), 0.35);
  assert.deepEqual(numbers(QUESTIONS["5.3"].win.a), [70, 200, 140, 400, 0.35]);
  assert.deepEqual([normal(one), normal(two)], [200, 400]);
  near(M.WALK.fast / M.WALK.slow, 3); // "nhanh gấp 3"
  near(moving(rigOf(at("5.1"))), moving(rigOf(at("5.1", { side: "b" }))));
  near(moving(rigOf(at("5.2"))), moving(rigOf(at("5.2", { side: "b" }))));
  assert.equal(num(slideLength(40, "good", "dry")), "7,7");
  assert.equal(num(slideLength(40, "bald", "wet")), "24,7");
  assert.ok(QUESTIONS["4.1"].ask.includes("7,7 m") && Object.values(QUESTIONS["4.1"].win).every(t => t.includes("24,7 m")));
  assert.ok(slideLength(40, "bald", "wet") > M.DUCKS); // so "Quá đàn vịt" is right
});

// ---------- the missions ----------
test("job 1: three clearly different pulls while the chest stays put", () => {
  const s = at("1.1", { guess: "b" });
  assert.equal(mark(s, 3), false);
  assert.equal(mark(s, 30), true);
  assert.equal(mark(s, 36), false); // too close to the first one
  assert.equal(mark(s, 50), true);
  assert.equal(achieved(s, { steady: true }), false);
  assert.equal(marksLeft(s), 1);
  assert.equal(mark(s, 72.4), true);
  assert.deepEqual(marksOf(s), [30, 50, 72]);
  assert.equal(mark(s, 10), false);
  assert.equal(achieved(s), true);
  const gentle = rigOf(s); // the slip is the question of part 2: part 1 does not show it
  assert.ok(gentle.max < maxStatic(gentle) && maxStatic(gentle) < rigOf(at("1.2")).max);
  assert.deepEqual(run(newBody(gentle), gentle, 1e9, 10), []);
  const t = at("1.2", { guess: "c" });
  assert.equal(achieved(t), false);
  assert.equal(achieved(t, { steady: true }), true);
});

test("job 2: all rollers in and a steady roll", () => {
  assert.equal(achieved(at("2.1", { guess: "b", logs: 2 }), { steady: true }), false);
  assert.equal(achieved(at("2.1", { guess: "b", logs: 3 })), false);
  assert.equal(achieved(at("2.1", { guess: "b", logs: 3 }), { steady: true }), true);
});

test("job 3: one tool fits each place, twice friction is wanted and twice it is not", () => {
  for (const [part, p] of Object.entries(PLACES)) {
    for (const tool of Object.keys(TOOLS)) {
      const s = at(`3.${part}`, { tool });
      assert.equal(toolFits(s), tool === p.right);
      assert.equal(achieved(s), false);
      assert.equal(achieved(s, { shown: true }), tool === p.right);
      assert.ok(verdict(s).length > 20);
    }
    assert.ok(p.say[p.right].includes(p.friend ? "Ở đây ma sát là bạn" : "ma sát là kẻ thù") || p.say[p.right].includes("Ma sát là bạn"));
  }
  assert.equal(Object.values(PLACES).filter(p => p.friend).length, 2);
  assert.equal(achieved(at("3.2", { guess: "b" })), false);
  assert.equal(achieved(at("3.2", { guess: "b" }), { shown: true }), true);
});

test("job 4: sliding distance v²/(2μg), and the sentence about every possible run is true", () => {
  near(slideLength(36, "good", "dry"), 100 / 16);
  near(slideLength(40, "bald", "wet"), 4 * slideLength(20, "bald", "wet"));
  assert.ok(GRIP.wet.bald < GRIP.wet.good && GRIP.wet.good < GRIP.dry.good);
  for (let kmh = SPEED.min; kmh <= SPEED.max; kmh += SPEED.step) for (const tyre of ["good", "bald"]) for (const road of ["dry", "wet"]) {
    const s = at("4.2", { kmh, tyre, road });
    const d = brakeRun(s), text = brakeWords(s);
    near(d.distance, slideLength(kmh, tyre, road));
    near(d.distance, (kmh / 3.6) * slideTime(kmh, tyre, road) / 2);
    assert.equal(d.safe, d.gap > 0);
    assert.ok(text.includes(`${num(d.distance)} m`));
    assert.notEqual(num(d.distance), "20"); // never printed as the ducks' own place
    if (text.includes("Kịp!")) assert.ok(d.safe);
    if (text.includes("Đàn vịt bay") || text.includes("Chậm lại nhé")) assert.ok(!d.safe);
    if (text.includes("Đường khô bám tốt")) assert.ok(d.safe && road === "dry");
    if (text.startsWith("Chạy chậm hơn")) assert.ok(kmh < 40, `${kmh}`); // slower than the run of the question
    assert.equal(wayOf(s), road === "wet" && d.safe ? (tyre === "good" ? "tyre" : "slow") : "");
  }
  assert.ok(brakeRun(at("4.2", { tyre: "good" })).safe && brakeRun(at("4.2", { kmh: 35 })).safe);
  assert.equal(achieved(at("4.1", { guess: "a" })), false);
  assert.equal(achieved(at("4.1", { guess: "a" }), { ran: true }), true);
  assert.equal(achieved(at("4.2", { wayTyre: true }), { ran: true }), false);
  assert.equal(achieved(at("4.2", { wayTyre: true, waySlow: true })), true);
});

test("job 5: both sides measured; then predict a reading from μt·N", () => {
  for (const tk of ["5.1", "5.2", "5.3"]) {
    assert.equal(achieved(at(tk, { guess: "a", seenA: true }), { steady: true }), false);
    assert.equal(achieved(at(tk, { guess: "a", seenA: true, seenB: true })), true);
  }
  const s = at("5.4");
  const loads = new Set();
  for (let i = 0; i < CASES.length; i++) {
    const F = moving(rigOf(s));
    loads.add(`${s.caseNo}`);
    assert.equal(F % FLAG.step, 0); // the flag can stand exactly on it
    assert.ok(maxStatic(rigOf(s)) * 1.05 < rigOf(s).max);
    assert.ok(task(s).includes(num(SURFACES[rigOf(s).surface].muK, 2)) && !task(s).includes(newton(F)));
    for (s.flag = FLAG.min; s.flag <= FLAG.max; s.flag += FLAG.step) {
      const off = Math.abs(s.flag - F), text = flagWords(s);
      assert.equal(flagRight(s), off <= FLAG.step);
      assert.equal(text.startsWith("Trúng phóc"), off === 0);
      assert.equal(text.startsWith("Gần đúng"), off > 0 && off <= FLAG.step);
      assert.equal(text.startsWith("Cờ cắm"), off > FLAG.step);
      assert.ok(text.includes(newton(F)));
      assert.equal(achieved(s), false);
      assert.equal(achieved(s, { steady: true }), off <= FLAG.step);
    }
    s.seenA = true;
    nextCase(s);
    assert.deepEqual([s.flag, s.pull, s.seenA], [0, 0, false]);
  }
  assert.equal(loads.size, CASES.length);
  assert.equal(s.caseNo, 1);
});

test("job 6: the friction force that really acts, with its direction", () => {
  assert.deepEqual(SKETCHES.map(trueFriction), [-40, -50, -50, 0, 30]);
  for (const k of SKETCHES) {
    const f = trueFriction(k);
    near((k.pull + f) / BOX.mass, k.a); // Newton's second law with what is seen
    if (k.kind === "slide") { near(Math.abs(f), moving(BOX)); assert.ok(f * k.v0 < 0); } // against the sliding
    else assert.ok(Math.abs(f) <= maxStatic(BOX)); // at rest on its support: within the limit
    if (k.kind === "ride") assert.ok(f * k.a > 0); // it pushes the box forwards
  }
});

test("job 6: every possible drawing gets a true sentence", () => {
  for (let part = 1; part <= SKETCHES.length; part++) {
    const s = at(`6.${part}`), k = SKETCHES[part - 1];
    let right = 0;
    for (s.drawF = -DRAW.fMax; s.drawF <= DRAW.fMax; s.drawF += DRAW.step) for (s.drawN = 0; s.drawN <= DRAW.nMax; s.drawN += DRAW.step) {
      const text = drawWords(s), m = drawnMotion(s), ok = drawnRight(s);
      if (ok) right++;
      assert.equal(/^Đúng!/.test(text), ok, `${part} ${s.drawF} ${s.drawN} ${text}`);
      assert.equal(verdict(s), text);
      assert.equal(achieved(s), false);
      assert.equal(achieved(s, { shown: true }), ok);
      if (s.drawN !== normal(BOX)) { assert.ok(text.includes(m.ay > 0 ? "bay khỏi sàn" : "lún xuống sàn")); continue; }
      if (ok) { near(m.ax, k.a); for (const n of numbers(text)) near(n, Math.abs(trueFriction(k))); continue; }
      if (/sang phải,? nhanh dần|trượt nhanh dần|tự chạy sang phải/.test(text)) assert.ok(m.ax > 0, text);
      if (/chạy lùi|chậm dần lại|tự chạy sang trái/.test(text)) assert.ok(m.ax < 0, text);
      if (/trượt mãi không chậm/.test(text)) near(m.ax, 0);
      if (/Đúng chiều/.test(text)) assert.ok(s.drawF * trueFriction(k) > 0);
      if (/ngắn quá/.test(text)) assert.ok(Math.abs(s.drawF) < Math.abs(trueFriction(k)));
      if (/dài quá/.test(text)) assert.ok(Math.abs(s.drawF) > Math.abs(trueFriction(k)));
      if (/chậm hơn xe/.test(text)) assert.ok(m.ax > 0 && m.ax < k.a);
      if (/vượt lên trước xe/.test(text)) assert.ok(m.ax > k.a);
    }
    assert.equal(right, 1);
  }
});

test("free bench: four floors measured while sliding, each counted once, rollers do not count", () => {
  const s = free();
  assert.equal(noteFloor(Object.assign(s, { surface: "giay", support: "rollers" })), false);
  assert.equal(s.floors, "");
  s.support = "narrow";
  for (const surface of ["tham", "kinh", "kinh", "giay"]) { s.surface = surface; assert.equal(noteFloor(s), false); }
  assert.equal(s.floors, "kinh tham giay");
  assert.equal(noteFloor(Object.assign(s, { surface: "go" })), true);
  assert.equal(noteFloor(s), false);
  assert.equal(noteFloor(at("5.1")), false);
});

test("parts follow one another, a finished part is reported once", () => {
  const s = initialState();
  assert.equal(token(s), "1.1");
  assert.equal(asking(s), true);
  const seen = [];
  while (s.job !== "free") {
    seen.push(token(s));
    assert.ok(task(s).length > 10);
    assert.ok(finish(s));
    assert.equal(finish(s), false);
    const [job, part] = after(s);
    startPart(s, job, part);
    assert.equal(s.won, false);
  }
  assert.deepEqual(seen, TOKENS);
  assert.equal(s.done, TOKENS.join(" "));
  assert.equal(after(s), null);
  assert.equal(finish(s), false);
  startPart(s, "roll");
  assert.ok(isDone(s) && !s.won && s.guess === "none" && s.logs === 0); // done before, but guessed and played anew
  startPart(s, "nope", 99); // unknown job: the first one; the part is kept inside the job
  assert.equal(token(s), "1.2");
  startPart(s, "nope", 0.5);
  assert.equal(token(s), "1.1");
});

// ---------- state from outside ----------
test("forged state never crashes, never leaves a goal half a step away and keeps honest progress", () => {
  const junk = [null, 7, "x", [], { job: "constructor" }, { job: "__proto__", part: NaN }, { job: "draw", part: 1e9, drawF: "9", drawN: -5 }, { job: "tyre", kmh: Infinity, tyre: {}, road: 3, part: 2 },
    { done: "1.1 9.9 zz 6.5", floors: "giay giay kinh x", marks: "1e9 NaN 40", won: true, guess: "q" }, { surface: "toString", support: null, mass: 33.4, pace: "z", pull: "12" }];
  for (const j of junk) {
    const s = sanitize(j);
    assert.deepEqual(Object.keys(s).sort(), Object.keys(initialState()).sort());
    for (const [key, v] of Object.entries(initialState())) assert.equal(typeof s[key], typeof v, key);
  }
  const f = sanitize(junk[8]);
  assert.deepEqual([f.done, f.floors, f.marks, f.won, f.guess], ["1.1 6.5", "kinh giay", "", false, "none"]);
  assert.equal(sanitize({ mass: 33.4 }).mass, 30);
  // conditions met on paper but never credited: one step is taken back
  assert.equal(achieved(sanitize({ job: "pull", guess: "b", marks: "30 50 70" })), false);
  assert.equal(achieved(sanitize({ job: "tyre", part: 2, wayTyre: true, waySlow: true })), false);
  assert.equal(achieved(sanitize({ job: "rumour", part: 2, guess: "a", seenA: true, seenB: true }), { steady: true }), false);
  assert.equal(sanitize({ job: "draw", part: 2, won: true, done: "6.2", drawF: 50, drawN: 100 }).won, false);
  // a restored load stands still
  assert.equal(sanitize({ job: "pull", part: 2, guess: "c", pull: 110 }).pull, 0);
  assert.equal(sanitize({ job: "pull", part: 2, guess: "c", pull: 80 }).pull, 80);
  // honest states survive
  const s = at("5.1", { guess: "b", seenA: true, side: "b", done: "1.1 1.2" });
  assert.deepEqual(sanitize(s), s);
  assert.deepEqual(sanitize(initialState()), initialState());
});

test("seeded fuzz: random play and random forged states keep the rules", () => {
  const rnd = mulberry32(20441018);
  const pick = list => list[Math.floor(rnd() * list.length)];
  const base = initialState();
  const wild = [NaN, Infinity, -1, 0, 1, 2.5, 1e12, "", "a", "b", "wide", null, undefined, true, false, {}, []];
  for (let n = 0; n < 700; n++) {
    let s;
    if (n % 2) s = sanitize(Object.fromEntries(Object.keys(base).map(k => [k, rnd() < 0.35 ? pick(wild) : k === "job" ? pick(Object.keys(JOBS)) : k === "part" ? 1 + Math.floor(rnd() * 5) : k === "done" ? TOKENS.filter(() => rnd() < 0.5).join(" ") : k === "marks" ? "30 45 60" : typeof base[k] === "boolean" ? rnd() < 0.5 : typeof base[k] === "number" ? Math.round(rnd() * 400 - 100) : k === "guess" ? pick(LETTERS) : base[k]])));
    else {
      s = initialState();
      startPart(s, pick(Object.keys(JOBS)), 1 + Math.floor(rnd() * 5));
      if (rnd() < 0.8) choose(s, pick(LETTERS));
      Object.assign(s, { logs: Math.floor(rnd() * 4), side: pick(["a", "b"]), caseNo: 1 + Math.floor(rnd() * 4), surface: pick(ROUGHNESS), support: pick(Object.keys(SUPPORTS)), mass: 10 * (1 + Math.floor(rnd() * 6)), pace: pick(["slow", "fast"]) });
    }
    for (const t of [task(s), verdict(s)]) assert.ok(typeof t === "string" && !/undefined|NaN|null|Infinity/.test(t), t);
    assert.deepEqual(sanitize(sanitize(s)), sanitize(s));
    const r = rigOf(s);
    if (!r) { assert.ok(["friend", "tyre", "draw"].includes(s.job)); continue; }
    assert.ok(pullStep(r) > 0 && stiffness(r) > 0);
    const b = newBody(r, s.pull);
    assert.equal(b.sliding, false);
    for (let k = 0; k < 5; k++) {
      const want = rnd() < 0.2 ? pick([NaN, -50, 1e9]) : rnd() * r.max;
      const goal = Number.isNaN(want) ? 0 : want;
      for (let i = 0; i < 150; i++) {
        stepRig(b, r, goal, DT);
        assert.ok([b.x, b.v, b.a, b.F, b.f, b.stretch, b.steady].every(Number.isFinite));
        assert.ok(b.v >= 0 && b.F >= 0 && b.f >= 0 && b.stretch >= 0);
        assert.ok(b.F <= Math.max(r.max, maxStatic(r)) + 1e-6);
        if (b.sliding) { near(b.f, moving(r)); near(b.F - b.f, r.mass * b.a, 1e-6); } else { assert.equal(b.f, b.F); assert.equal(b.v, 0); assert.ok(b.f <= maxStatic(r) + 1e-6); }
        const t = reading(b, r);
        if (t.F === t.f) assert.ok(!b.sliding || b.steady > 0);
      }
      assert.ok(!/undefined|NaN/.test(status(s, b)));
    }
  }
});
