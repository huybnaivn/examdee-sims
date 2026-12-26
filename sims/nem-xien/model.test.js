import test from "node:test";
import assert from "node:assert/strict";
import * as m from "./model.js";
import { initialState, fly, ideal, trajectory, launch, step, DT } from "./model.js";

const G = 9.81;
// the throw the original tests were written for; the sim itself now starts with another one
const shot = params => fly({ ...initialState(), speed: 18, angle: 50, height: 0, ...params });
const close = (actual, expected, rel = 1e-6) =>
  assert.ok(Math.abs(actual - expected) <= rel * Math.max(1, Math.abs(expected)), `${actual} ≠ ${expected}`);
const thrown = (speed, angle, height = 0, more = {}) => ({ speed, angle, height, gravity: G, drag: false, mass: 0.3, ...more });
const job = (id, part = 0, more = {}) => Object.assign(m.startMission(initialState(), id, part), more);
/** Throw with this aim, let the clock run out in steps, and judge. */
const play = (s, speed, angle) => {
  m.aim(s, speed, angle);
  m.toss(s);
  for (let i = 0; i < 1e5 && !m.advance(s, DT); i++);
  assert.equal(s.phase, "landed");
  return m.judge(s);
};
const words = s => m.explain(s).join(" ");
const near = (a, b, tol) => Math.abs(a - b) <= tol;
const speeds = Array.from({ length: 33 }, (_, i) => 4 + i / 2);
const angles = Array.from({ length: 91 }, (_, i) => i);

// ---------- the physics, as tested before ----------
test("range, max height and flight time match the formulas without drag", () => {
  for (const params of [
    { speed: 18, angle: 50, height: 0, gravity: 9.81 },
    { speed: 30, angle: 15, height: 20, gravity: 9.81 },
    { speed: 7, angle: 80, height: 3.5, gravity: 1.62 },
    { speed: 12, angle: 0, height: 10, gravity: 24.79 },
    { speed: 25, angle: 90, height: 0, gravity: 3.71 },
  ]) {
    const s = shot(params);
    const expected = ideal(s);
    close(s.x, expected.range);
    close(s.maxHeight, expected.maxHeight);
    close(s.time, expected.flightTime);
    assert.equal(s.y, 0);
  }
});

test("from the ground: L = v²·sin2α/g, H = v²·sin²α/(2g), t = 2v·sinα/g", () => {
  const s = shot({ speed: 20, angle: 30 });
  close(s.x, (400 * Math.sin(Math.PI / 3)) / 9.81);
  close(s.maxHeight, (400 * 0.25) / (2 * 9.81));
  close(s.time, (2 * 20 * 0.5) / 9.81);
});

test("45° gives the longest range from ground level", () => {
  const best = shot({ angle: 45 }).x;
  for (let angle = 0; angle <= 90; angle++) {
    if (angle !== 45) assert.ok(shot({ angle }).x < best, `angle ${angle}`);
  }
});

test("complementary angles give equal range, the steeper one flies higher", () => {
  for (const angle of [10, 20, 30, 40]) {
    const low = shot({ angle });
    const high = shot({ angle: 90 - angle });
    close(low.x, high.x);
    assert.ok(high.maxHeight > low.maxHeight);
  }
});

test("air drag shortens range and height, and slows the projectile", () => {
  const free = shot({});
  const dragged = shot({ drag: true });
  assert.ok(dragged.x < free.x * 0.9);
  assert.ok(dragged.maxHeight < free.maxHeight);
  assert.ok(Math.hypot(dragged.vx, dragged.vy) < Math.hypot(free.vx, free.vy));
});

test("the drawn trajectory ends where the projectile is", () => {
  const s = launch({ ...initialState(), drag: true, height: 5 });
  for (let i = 0; i < 100; i++) step(s, DT);
  const points = trajectory(s, s.time);
  assert.deepEqual(points.at(-1), [s.x, s.y]);
  const landed = fly({ ...s });
  assert.deepEqual(trajectory(landed, landed.time).at(-1), [landed.x, 0]);
});

// ---------- two motions at once ----------
test("x runs evenly, y is a vertical throw with v₀sinα, and the clock is the same", () => {
  for (const p of [thrown(15, 60, 1.5), thrown(20, 12, 10), thrown(6, 85), thrown(9, 0, 4)]) {
    const f = m.flight(p);
    const up = m.flight({ ...p, speed: p.speed * Math.sin((p.angle * Math.PI) / 180), angle: 90, height: p.height });
    for (let i = 0; i <= 40; i++) {
      const t = (f.time * i) / 40;
      const q = m.at(f, t);
      close(q.x, p.speed * Math.cos((p.angle * Math.PI) / 180) * t, 1e-9);
      close(q.y, p.height + p.speed * Math.sin((p.angle * Math.PI) / 180) * t - (G * t * t) / 2, 1e-9);
      close(q.vx, m.at(f, 0).vx);
      if (t < up.time) close(q.y, m.at(up, t).y, 1e-9);
    }
  }
});

test("at the top vᵧ = 0, vₓ is still v₀cosα, and vᵧ loses g every second before and after it", () => {
  for (const angle of [30, 45, 60, 75]) {
    const f = m.flight(thrown(15, angle, 1.5));
    const top = m.at(f, f.apexTime);
    assert.ok(Math.abs(top.vy) < 1e-9);
    close(top.vx, 15 * Math.cos((angle * Math.PI) / 180));
    assert.ok(top.vx > 3);
    close(top.y, f.maxHeight);
    for (const t of [0, f.apexTime - 0.1, f.apexTime, f.time - 0.2]) close((m.at(f, t).vy - m.at(f, t + 0.1).vy) / 0.1, G, 1e-6);
  }
});

test("energy is kept without air and only falls with air", () => {
  const energy = q => (q.vx ** 2 + q.vy ** 2) / 2 + G * q.y;
  for (const drag of [false, true]) {
    const f = m.flight(thrown(19, 52, 3, { drag }));
    let last = energy(m.at(f, 0));
    for (let i = 1; i <= 200; i++) {
      const e = energy(m.at(f, (f.time * i) / 200 - 1e-9));
      if (drag) assert.ok(e < last + 1e-9);
      else close(e, last, 1e-9);
      last = e;
    }
  }
});

test("straight up the ball comes back to the hand and never reaches the field", () => {
  for (const drag of [false, true]) for (const height of [0, 1.5, 10]) {
    const f = m.flight(thrown(12, 90, height, { drag }));
    assert.equal(f.range, 0);
    close(m.at(f, f.time).y, height);
    close(m.at(f, 0).y, height);
    if (!drag) close(f.time, 24 / G);
    assert.equal(m.crossAt(f, 5), null);
  }
});

// ---------- air ----------
test("drag steps are fine enough: against the exact vertical solution and against steps ten times finer", () => {
  const k = m.DRAG_K, vt = Math.sqrt(G / k), v0 = 20;
  const f = m.flight(thrown(v0, 90, 0, { drag: true }));
  close(f.maxHeight, ((vt * vt) / (2 * G)) * Math.log(1 + (v0 / vt) ** 2), 1e-4);
  const up = (vt / G) * Math.atan(v0 / vt), down = (vt / G) * Math.acosh(Math.exp((G * f.maxHeight) / vt ** 2));
  assert.ok(near(f.apexTime, up, 1e-3));
  assert.ok(near(f.time, up + down, 1e-3));
  for (const angle of [20, 45, 70]) {
    const b = launch(thrown(20, angle, 2, { drag: true }));
    for (let i = 0; i < 1e6 && b.phase === "flying"; i++) step(b, DT / 10);
    assert.ok(near(m.flight(thrown(20, angle, 2, { drag: true })).range, b.x, 1e-3));
  }
});

test("the same integrator without air gives the exact answer", () => {
  for (const [v, a, h] of [[20, 45, 0], [13, 70, 1.5], [18, 5, 10]]) {
    const s = fly(thrown(v, a, h)), f = m.flight(thrown(v, a, h));
    close(s.x, f.range, 1e-9);
    close(s.time, f.time, 1e-9);
  }
});

test("mass: no effect without air; with air the heavier ball flies farther, and 45° is no longer best", () => {
  for (const angle of [20, 45, 70]) {
    assert.equal(m.flight(thrown(18, angle, 0, { mass: 0.6 })).range, m.flight(thrown(18, angle, 0)).range);
    const light = m.flight(thrown(18, angle, 0, { drag: true })), heavy = m.flight(thrown(18, angle, 0, { drag: true, mass: 0.6 }));
    assert.ok(heavy.range > light.range + 1);
    assert.ok(light.range < m.flight(thrown(18, angle)).range);
  }
  assert.ok(m.bestAngle(thrown(18, 45, 0, { drag: true })).angle < 45);
  assert.equal(m.bestAngle(thrown(18, 45, 0)).angle, 45);
});

// ---------- the ring ----------
test("the ring is judged from the path: TOL passes, up to R + r is the rim, beyond that a miss", () => {
  const p = thrown(16, 50, 1.5), f = m.flight(p), y = m.heightAt(p, 10);
  const kind = off => m.ringOutcome(f, { x: 10, y: y - off }).kind;
  assert.equal(m.TOL, 0.44);
  assert.equal(kind(0), "pass");
  assert.equal(kind(0.4399), "pass");
  assert.equal(kind(-0.4399), "pass");
  assert.equal(kind(0.4401), "rim");
  assert.equal(kind(-0.559), "rim");
  assert.equal(kind(0.561), "high");
  assert.equal(kind(-0.561), "low");
  assert.equal(m.ringOutcome(m.flight(thrown(6, 45, 1.5)), { x: 10, y: 7 }).kind, "short");
  close(y, 1.5 + 10 * Math.tan((50 * Math.PI) / 180) - (G * 100) / (2 * 256 * Math.cos((50 * Math.PI) / 180) ** 2));
  const c = m.crossAt(f, 10);
  close(c.y, y);
  close(c.x, 10);
  const windy = { ...p, drag: true };
  assert.ok(near(m.crossAt(m.flight(windy), 10).y, m.heightAt(windy, 10), 1e-6));
});

test("every pole of job 1 can be passed on the way up and on the way down; aiming is always above the ring", () => {
  for (const pole of m.POLES) {
    const ways = { up: 0, down: 0 };
    for (const v of speeds) for (const a of angles) {
      const o = m.ringOutcome(m.flight(thrown(v, a, m.HAND)), pole);
      if (o.kind !== "pass") continue;
      ways[o.rising ? "up" : "down"]++;
      assert.ok(m.HAND + pole.x * Math.tan((a * Math.PI) / 180) > pole.y + m.RING.R, `${v} m/s ${a}°`);
    }
    assert.ok(ways.up >= 10 && ways.down >= 10, JSON.stringify([pole, ways]));
  }
});

test("every place the pole can be moved to in free play has a solution", () => {
  for (let x = m.RANGE.poleX.min; x <= m.RANGE.poleX.max; x += 0.5) for (let y = m.RANGE.ringY.min; y <= m.RANGE.ringY.max; y += 0.5) {
    assert.ok(speeds.some(v => angles.some(a => a < 90 && Math.abs(m.heightAt(thrown(v, a, m.HAND), x) - y) <= m.TOL && m.crossAt(m.flight(thrown(v, a, m.HAND)), x))), `${x} ${y}`);
  }
});

test("hints at the ring are true: each tip brings the ball nearer, and the words match the miss", () => {
  for (const [poleNo, pole] of m.POLES.entries()) for (const v of speeds) for (const a of angles) {
    const s = Object.assign(job("ring", 0, { poleNo, poleX: pole.x, ringY: pole.y }), { speed: v, angle: a });
    const o = m.outcome(s);
    if (o.kind === "pass") continue;
    s.phase = "landed";
    s.time = m.lastTime(s);
    const text = words(s);
    if (a === 90) { assert.match(text, /vₓ = 0/); continue; }
    const gap = (vv, aa) => m.heightAt(thrown(vv, aa, m.HAND), pole.x) - pole.y;
    const now = Math.abs(gap(v, a));
    const tips = m.ringTips(s);
    if (!tips.length) { // then the words send the learner to a gentler throw, and there is one that passes
      assert.match(text, /giảm cả góc lẫn sức ném/);
      assert.ok(speeds.some(v2 => v2 < v && angles.some(a2 => a2 < a && m.ringOutcome(m.flight(thrown(v2, a2, m.HAND)), pole).kind === "pass")), `${v} ${a}`);
      assert.ok(a > 70);
    }
    for (const tip of tips) {
      const next = { "nâng góc lên": [v, a + 1], "hạ góc xuống": [v, a - 1], "ném mạnh hơn": [v + 0.5, a], "ném nhẹ hơn": [v - 0.5, a] }[tip];
      assert.ok(next[0] >= 4 && next[0] <= 20 && next[1] >= 0 && next[1] < 90);
      assert.ok(Math.abs(gap(...next)) < now, `${tip} at ${v} ${a}`);
      assert.ok(text.includes(tip));
    }
    assert.match(text, { low: /Thấp quá/, high: /Cao quá/, short: /Chưa tới cột|trước chân cột/, rim: /Chạm vành/ }[o.kind]);
    assert.equal(o.kind === "low", o.off !== null && o.off < -0.56);
  }
});

test("a ball that touches the rim loses its speed and drops beside the pole", () => {
  let seen = 0;
  for (const a of angles) {
    const s = Object.assign(job("ring"), { speed: 14.5, angle: a });
    const [t] = m.tracksOf(s);
    if (t.ring.kind !== "rim") continue;
    seen++;
    const y = m.trackAt(t, t.ring.t).y;
    close(t.time, t.ring.t + Math.sqrt((2 * y) / G));
    close(m.trackAt(t, t.ring.t + 0.2).y, y - G * 0.02);
    assert.equal(m.trackAt(t, t.time).y, 0);
    assert.equal(t.range, s.poleX);
  }
  assert.ok(seen > 0);
});

// ---------- jobs ----------
test("job 1: both ways through the ring finish it, in either order; the same way twice does not", () => {
  const up = [14.5, 46], down = [13, 58];
  const s = job("ring", 0, { guess: "above" });
  assert.deepEqual(play(s, 8, 45), { part: false, guess: null, done: false, ring: false });
  assert.deepEqual(play(s, ...up), { part: true, guess: true, done: false, ring: true });
  assert.deepEqual([s.rose, s.fell, s.finished], [true, false, false]);
  assert.deepEqual(play(s, ...up), { part: false, guess: null, done: false, ring: false });
  assert.equal(play(s, ...down).done, true);
  assert.equal(s.finished, true);
  assert.equal(play(s, ...down).done, false);
  const r = job("ring", 0, { guess: "at" });
  assert.deepEqual(play(r, ...down), { part: true, guess: false, done: false, ring: true });
  assert.equal(play(r, ...up).done, true);
});

test("job 2: 45° is farthest at equal heights, about 35° from 8 m; the flag can be reached but not by any angle", () => {
  close(m.farthest({ speed: 12, height: 0, gravity: G }).angle, 45);
  for (const part of [0, 1]) {
    const s = job("far", part);
    const best = m.farthest(s);
    let top = 0;
    for (let a = 0; a <= 90; a += 0.1) top = Math.max(top, ideal({ ...s, angle: a }).range);
    assert.ok(near(best.range, top, 1e-3));
    close(ideal({ ...s, angle: best.angle }).range, best.range, 1e-9);
    const good = angles.filter(a => m.outcome({ ...s, angle: a }).reached);
    assert.ok(good.length >= 3 && good.length <= 10, String(good));
    assert.equal(good.includes(45), part === 0);
    assert.ok(good.every(a => (part ? a < 45 : near(a, 45, 3))));
    // the words: how much is missing, which way to go
    for (const a of angles) {
      const q = Object.assign(job("far", part), { angle: a, phase: "landed" });
      const o = m.outcome(q), [head, why] = m.explain(q);
      if (o.reached) { assert.match(head, /Tới cờ/); continue; }
      if (a === 90 || o.L === 0) continue;
      const missing = Number(head.match(/thiếu ([\d,]+) m/)[1].replace(",", "."));
      assert.ok(missing > 0, `${a}: ${head}`);
      const next = m.outcome({ ...q, angle: a + (why.includes("lớn hơn") ? 1 : -1) });
      assert.ok(next.L > o.L, `${a}: ${why}`);
    }
  }
  const s = job("far", 0, { guess: "a45" });
  assert.deepEqual(play(s, 20, 30), { part: false, guess: null, done: false, ring: false });
  assert.equal(s.speed, 12); // locked: the strength is not the learner's to change here
  assert.deepEqual(play(s, 20, 45), { part: true, guess: true, done: false, ring: false });
  assert.equal(m.canGoOn(s), true);
  m.startMission(s, "far", 1);
  assert.equal(s.height, 8);
  s.guess = "same";
  assert.equal(play(s, 12, 45).part, false);
  assert.deepEqual(play(s, 12, 35), { part: true, guess: false, done: true, ring: false });
});

test("job 3: 30° and 60° land together in different times; one other whole angle matches each puzzle", () => {
  const s = job("pair", 0, { guess: "same" });
  assert.deepEqual(play(s, 4, 10), { part: true, guess: true, done: false, ring: false });
  const { a, b } = m.outcome(s);
  assert.deepEqual([a.p.angle, b.p.angle], [30, 60]);
  close(a.range, b.range);
  close(a.time, 15 / G);
  close(b.time, (15 * Math.sqrt(3)) / G);
  m.startMission(s, "pair", 1);
  for (let n = 0; n < m.PAIR_A.length; n++) {
    const A = m.PAIR_A[s.pairNo];
    const hits = angles.filter(angle => { const q = { ...s, ok: false, finished: false }; return play(q, 15, angle).done; });
    assert.deepEqual(hits, [90 - A]);
    for (const angle of angles) { // which side it fell on, and where to go next
      const q = Object.assign(m.startMission({ ...s }, "pair", 1), { angle, phase: "landed" });
      const o = m.outcome(q), [head, why] = m.explain(q);
      if (hits.includes(angle) || angle === 90 || Math.abs(angle - A) <= 5) continue;
      assert.equal(head.includes("xa hơn"), o.b.range > o.a.range, head);
      assert.doesNotMatch(head, / 0 m/);
      const goal = 90 - A;
      assert.equal(why.includes("lớn hơn"), angle < goal, `${A}/${angle}: ${why}`);
    }
    m.another(s);
  }
  assert.equal(s.pairNo, 0);
});

test("job 4: straight at the fruit is right for every strength that gets there in time", () => {
  for (const [fruitNo, fruit] of m.FRUITS.entries()) {
    const line = (Math.atan2(fruit.y - m.HAND, fruit.x) * 180) / Math.PI;
    const caught = new Set();
    for (const v of speeds) for (const a of angles) {
      const p = thrown(v, a, m.HAND), o = m.meet(p, fruit);
      // the closed form against the two motions themselves
      const f = m.flight(p), end = Math.min(f.time, Math.sqrt((2 * fruit.y) / G));
      let least = Infinity;
      for (let i = 0; i <= 300; i++) { const t = (end * i) / 300, q = m.at(f, t); least = Math.min(least, Math.hypot(q.x - fruit.x, q.y - (fruit.y - (G * t * t) / 2))); }
      if (o.t < end) assert.ok(near(least, o.off, 0.05), `${v} ${a}`);
      if (Math.abs(least - m.CATCH) > 0.05) assert.equal(o.kind === "catch", least <= m.CATCH, `${v} ${a}`);
      assert.ok(o.t <= o.over + 1e-9 && o.drop <= fruit.y + 1e-9, `${v} ${a}`); // never falls farther than it hangs
      if (o.kind === "catch") { caught.add(v); assert.ok(Math.abs(a - line) < 2.5); }
      if (o.kind === "over") assert.ok(a > line);
      if (o.kind === "under") assert.ok(a < line);
      const s = Object.assign(job("fruit", 0, { fruitNo }), { speed: v, angle: a, phase: "landed", caughtAt: v });
      const text = words(s);
      assert.match(text, { over: /hạ góc/i, under: /nâng góc/, late: /mạnh hơn/, catch: /Hứng được/ }[o.kind]);
      if (o.kind === "over" || o.kind === "under") { // "đi phía trên / dưới" only when both were still in the air at the closest approach
        assert.match(text, a === 90 ? /rơi lại đúng tay/ : o.t < end ? (o.kind === "over" ? /Giỏ đi phía trên quả/ : /Giỏ đi phía dưới quả/) : f.time < Math.sqrt((2 * fruit.y) / G) ? /Giỏ chạm bãi trước/ : /Quả chạm bãi trước/);
      }
      if (o.kind === "late") { // the basket is below the fruit all the way, so it is the one that lands first
        assert.ok(f.time < Math.sqrt((2 * fruit.y) / G), `${v} ${a}`);
        assert.match(text, /giỏ chạm bãi trước/);
      }
      if (o.kind === "late") assert.ok(m.meet({ ...p, speed: 20 }, fruit).kind === "catch", `${v} ${a}`);
      if (o.kind === "over" || o.kind === "under") assert.doesNotMatch(text, /cách 0 m/);
    }
    assert.ok(Math.max(...caught) - Math.min(...caught) >= 6, "several strengths, far enough apart for the second step");
  }
  const s = job("fruit", 0, { guess: "at" });
  assert.equal(play(s, 12, 50).part, false);
  assert.deepEqual(play(s, 12, 33), { part: true, guess: true, done: false, ring: false });
  close(s.time, m.meet(thrown(12, 33, 1.5), m.FRUITS[0]).t); // the clock stops at the catch
  assert.equal(play(s, 13, 33).done, false);
  assert.match(words(s), /ít nhất 2 m\/s/);
  assert.equal(play(s, 16, 33).done, true);
});

test("job 5: the slowest place is the top; only there does the ball count as put down right", () => {
  for (let angle = 30; angle <= 75; angle++) {
    const s = job("top", 0, { guess: "stop" });
    assert.deepEqual(play(s, 15, angle), { part: true, guess: false, done: false, ring: false });
    assert.deepEqual([s.part, s.ok, s.finished], [1, false, false]);
    assert.equal(m.judgeTop(s), false); // at the landing
    const f = m.tracksOf(s)[0].f;
    let slow = { v: Infinity };
    for (let i = 0; i <= 2000; i++) { const t = (f.time * i) / 2000, q = m.at(f, t), v = Math.hypot(q.vx, q.vy); if (v < slow.v) slow = { t, v }; }
    assert.ok(near(slow.t, f.apexTime, 2e-3));
    m.look(s, f.apexTime + 0.3);
    assert.match(words(s), /lùi/);
    assert.equal(m.judgeTop(s), false);
    m.look(s, f.apexTime - 0.3);
    assert.match(words(s), /kéo tới/);
    m.look(s, f.apexTime + 0.05);
    assert.equal(m.judgeTop(s), true);
    close(s.time, f.apexTime);
    assert.match(words(s), /không dừng/);
    assert.equal(m.judgeTop(s), false); // once
    // the marks of the shadow are evenly spaced, as the words say
    const d = m.tickOf(f.time);
    close(m.at(f, 2 * d).x - m.at(f, d).x, m.at(f, d).x);
  }
});

test("job 6: together without air, the heavy ball ahead with air", () => {
  for (let angle = 20; angle <= 70; angle++) {
    const s = job("mass", 0, { guess: "near" });
    assert.deepEqual(play(s, 9, angle), { part: true, guess: false, done: false, ring: false });
    assert.equal(m.outcome(s).gap, 0);
    m.startMission(s, "mass", 1);
    s.guess = "heavy";
    assert.deepEqual(play(s, 9, angle), { part: true, guess: true, done: true, ring: false });
    const [heavy, light] = [...m.explain(s)[0].matchAll(/([\d,]+) m(?=[ .])/g)].map(q => Number(q[1].replace(",", ".")));
    assert.ok(heavy > light, m.explain(s)[0]);
    assert.ok(m.outcome(s).gap > 1);
  }
});

test("each question has its right answer among the options, and the first throw waits for the guess", () => {
  for (const q of Object.values(m.QUESTIONS).flat()) assert.ok(q.options.some(o => o[0] === q.right));
  for (const id of m.MISSION_IDS) for (const part of [0, 1]) {
    const s = job(id, part);
    assert.equal(m.mustGuess(s), !!m.question(s) && id !== "ring");
    if (m.question(s)) { s.guess = m.question(s).right; assert.equal(m.mustGuess(s), false); }
    assert.equal(m.steps(s).length, 2);
  }
  assert.equal(m.mustGuess(job("none")), false);
});

test("free play: what is said about L, H, vₓ, air and the second ball is what the model gives", () => {
  for (const height of [0, 0.5, 1.5, 10]) for (const v of [4, 11.5, 20]) for (const angle of angles) for (const more of [{}, { drag: true }, { partner: "complement" }, { partner: "heavy" }, { gravity: 1.62 }]) {
    const s = Object.assign(job("none"), { height, speed: v, angle, ...more, phase: "landed" });
    s.time = m.lastTime(s);
    m.place(s);
    const text = words(s), [a, b] = m.tracksOf(s);
    if (a.time === 0) { assert.match(text, /ngay khi rời tay/); continue; }
    if (a.ring.kind !== "rim" && a.ring.kind !== "pass" && angle < 90) assert.ok(text.includes(`${m.num(a.range, 2)} m`));
    if (/không còn xa bằng nhau/.test(text)) assert.notEqual(m.num(a.range, 2), m.num(b.range, 2), `${height} ${v} ${angle}`);
    if (/xa bằng nhau\./.test(text) && !/không còn/.test(text)) assert.equal(m.num(a.range, 2), m.num(b.range, 2));
    if (/ngắn đi/.test(text)) assert.ok(ideal(a.p).range >= a.range);
    if (/trùng khít/.test(text)) assert.equal(a.range, b.range);
  }
});

// ---------- state from outside ----------
test("forged state is cleaned: ranges, locks and flags hold, nothing throws", () => {
  const junk = [NaN, Infinity, -1e9, 1e9, "x", null, undefined, {}, [], true, "__proto__", "constructor", 0.37, -0];
  for (const v of junk) for (const id of [...Object.keys(m.MISSIONS), v]) {
    const from = { mission: id };
    for (const key of Object.keys(initialState())) if (key !== "mission") from[key] = v;
    const s = m.sanitize(from);
    assert.deepEqual(Object.keys(s).sort(), Object.keys(initialState()).sort());
    for (const key of ["x", "y", "vx", "vy", "time", "maxHeight"]) assert.ok(Number.isFinite(s[key]), key);
    m.explain(s);
  }
  assert.equal(m.sanitize({ mission: "far", speed: 20 }).speed, 12);
  assert.equal(m.sanitize({ mission: "ring", height: 9, gravity: 1.62, drag: true }).height, 1.5);
  assert.equal(m.sanitize({ mission: "ring", drag: true }).drag, false);
  assert.equal(m.sanitize({ mission: "none", gravity: 1.62, drag: true }).drag, false); // no air on the Moon
  assert.equal(m.sanitize({ mission: "ring", finished: true }).finished, false);
  assert.equal(m.sanitize({ mission: "pair", part: 0, finished: true, ok: true }).finished, false);
  assert.equal(m.sanitize({ mission: "far", guess: "above" }).guess, "none");
  // caught in mid-air: not judged yet, so it goes back into the hand; a finished throw stays finished
  assert.equal(m.sanitize({ phase: "flying", time: 0.3 }).phase, "ready");
  assert.equal(m.sanitize({ phase: "landed" }).phase, "landed");
  for (const v of [null, 3, "a"]) assert.deepEqual(m.sanitize(v), { ...initialState() });
});

test("a saved state comes back as it was", () => {
  const s = job("ring", 0, { guess: "above" });
  play(s, 14.5, 46);
  assert.deepEqual(m.sanitize(JSON.parse(JSON.stringify(s))), s);
  m.look(s, 0.7);
  assert.deepEqual(m.sanitize(JSON.parse(JSON.stringify(s))), s);
  const t = job("top", 0, { guess: "even" });
  play(t, 15, 60);
  assert.deepEqual(m.sanitize(JSON.parse(JSON.stringify(t))), t);
});

test("fuzz: thousands of reachable states give finite numbers, sound flights and clean words", () => {
  let seed = 20261226;
  const r = () => ((seed = (seed * 1103515245 + 12345) % 2147483648) / 2147483648);
  const any = list => list[Math.floor(r() * list.length)];
  for (let i = 0; i < 4000; i++) {
    const s = m.sanitize({
      mission: any(Object.keys(m.MISSIONS)), part: any([0, 1]), speed: 4 + 16 * r(), angle: any([0, 45, 90, 90 * r()]), height: any([0, 10 * r()]), poleX: 6 + 14 * r(), ringY: 6 + 9 * r(),
      gravity: any(m.PLACES), drag: r() < 0.4, mass: any(m.MASSES), partner: any(m.PARTNERS), poleNo: any([0, 1, 2, 3]), fruitNo: any([0, 1, 2]), pairNo: any([0, 1, 2, 3]), guess: any([...m.GUESSES]),
      ok: r() < 0.3, finished: r() < 0.2, rose: r() < 0.3, fell: r() < 0.3, caughtAt: any([0, 12]), phase: any(["ready", "landed"]),
    });
    m.toss(s);
    let last = -1;
    for (let k = 0; k < 40 && s.phase === "flying"; k++) {
      m.advance(s, m.lastTime(s) / 30);
      for (const key of ["x", "y", "vx", "vy", "time", "maxHeight"]) assert.ok(Number.isFinite(s[key]), key);
      assert.ok(s.y >= -1e-9 && s.x >= last - 1e-9 && s.y <= s.maxHeight + 1e-6, JSON.stringify(s));
      last = s.x;
    }
    assert.equal(s.phase, "landed");
    const news = m.judge(s);
    assert.ok(!(news.done && s.mission === "none"));
    for (const text of [...m.explain(s, news), ...m.steps(s).map(c => c.text)]) assert.doesNotMatch(text, /NaN|undefined|null|Infinity|−0(?![,\d])|\s\s/, text);
    m.look(s, m.lastTime(s) * r());
    for (const text of m.explain(s)) assert.doesNotMatch(text, /NaN|undefined|null|Infinity|\s\s/, text);
    m.another(s);
    m.rearm(s);
    assert.equal(s.time, 0);
  }
});
