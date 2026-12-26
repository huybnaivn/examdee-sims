import test from "node:test";
import assert from "node:assert/strict";
import {
  initialState, solve, isBalanced, massOf, seatLoad, sit, roomNear, swing, restAngle, inertia, explain,
  canWeigh, weighGift, giftChoices, answerGift, nextGift, startMission, missionMet, sanitize,
  weight, distance, moment, G, SEATS, SEAT_STEP, SEAT_ROOM, MAX_TILT, ORDER, GIFTS, RANGE, MISSIONS,
} from "./model.js";

const on = (seats, more = {}) => ({ ...initialState(), child: 0, elephant: 0, held: false, ...seats, ...more });
const settle = (s, body = { angle: 0, omega: 0, rest: false }, seconds = 12) => {
  let hits = 0;
  for (let i = 0; i < 120 * seconds && !body.rest; i++) hits += swing(body, s, 1 / 120) > 0 ? 1 : 0;
  return { ...body, hits };
};
const steps = r => Array.from({ length: Math.round((r.max - r.min) / r.step) + 1 }, (_, i) => r.min + i * r.step);

/** Try every way to seat `free` (each −4…4) around what already sits in `s`; the first that passes. */
function search(s, free, ok) {
  const go = i => {
    if (i === free.length) return ok(s) ? s : null;
    for (let seat = -SEATS; seat <= SEATS; seat++) {
      if (seat && ORDER.filter(o => o !== free[i] && s[o] === seat).length >= SEAT_ROOM) continue;
      s[free[i]] = seat;
      const found = go(i + 1);
      if (found) return found;
    }
    s[free[i]] = 0;
    return null;
  };
  return go(0);
}

test("M = F·d with F = 10·m and d measured from the pivot", () => {
  assert.equal(G, 10);
  assert.equal(weight(30), 300);
  assert.equal(distance(-4), 2);
  assert.equal(distance(1), 0.5);
  assert.equal(moment(300, 2), 600);
  const r = solve(on({ child: 4, elephant: -1 }));
  assert.deepEqual(r.right.items[0], { item: "child", seat: 4, mass: 30, force: 300, d: 2, moment: 600 });
  assert.deepEqual(r.left.items[0], { item: "elephant", seat: -1, mass: 120, force: 1200, d: 0.5, moment: 600 });
});

test("moments of one side add up; the sign of the sum gives the side that goes down", () => {
  const r = solve(on({ dad: -2, cat: -4, child: 3, sand: 1 }));
  assert.equal(r.left.moment, 600 * 1 + 50 * 2);
  assert.equal(r.right.moment, 300 * 1.5 + 100 * 0.5);
  assert.equal(r.net, r.right.moment - r.left.moment);
  assert.equal(r.lean, -1);
  assert.equal(solve(on({ dad: 2, child: -3 })).lean, 1);
});

test("balance if and only if the sums are equal, for every pair of friends and seats", () => {
  for (const a of ORDER) for (const b of ORDER) if (a !== b)
    for (let i = 1; i <= SEATS; i++) for (let j = 1; j <= SEATS; j++) {
      const s = on({ [a]: -i, [b]: j });
      assert.equal(isBalanced(s), massOf(s, a) * i === massOf(s, b) * j, `${a}@${i} vs ${b}@${j}`);
    }
  assert.equal(isBalanced(on({})), false); // an empty plank is level but is no balance
});

test("the opening scene is the surprise: 30 kg far out holds 120 kg close in", () => {
  const s = initialState();
  assert.equal(massOf(s, "elephant"), 4 * massOf(s, "child"));
  assert.ok(isBalanced(s));
  assert.equal(s.held, true); // nothing is given away before the learner lets go
  assert.match(explain(s), /Voi con nặng gấp 4 lần bạn An, nhưng bạn An ở xa trục gấp 4 lần/);
});

test("two friends on one seat press there with the sum of their weights", () => {
  const s = on({ cat: 3, child: 3 });
  const load = seatLoad(s, 3);
  assert.equal(load.force, 350);
  assert.equal(load.moment, 350 * 1.5);
  assert.equal(load.moment, solve(s).right.moment);
  assert.equal(seatLoad(on({ gift: 1 }), 1).hidden, true);
  assert.equal(seatLoad(on({ gift: 1 }, { giftSolved: true }), 1).hidden, false);
});

test("a full seat sends the newcomer to the nearest seat with room", () => {
  const s = on({ cat: 4, sand: 4 });
  assert.equal(sit(s, "child", 4), 3);
  assert.equal(sit(s, "cat", 4), 4); // it already sits there and does not count itself
  assert.equal(sit(s, "dad", 9), 3); // beyond the end: the outermost free seat
  assert.equal(roomNear(s, "elephant", 0.2), 1);
  assert.equal(roomNear(s, "elephant", -0.2), -1);
  assert.equal(sit(s, "child", 0), 0);
  assert.equal(sit(s, "toString", 2), 0);
});

test("the released plank tips to the side with the larger moment and rests on the ground", () => {
  for (const [seats, lean] of [[{ elephant: -1, child: 3 }, -1], [{ elephant: -1, child: 4, cat: 1 }, 1], [{ cat: 1 }, 1]]) {
    const s = on(seats);
    const end = settle(s);
    assert.equal(end.rest, true);
    assert.equal(end.angle, lean * MAX_TILT);
    assert.equal(end.angle, restAngle(s));
    assert.ok(end.hits >= 1);
  }
});

test("from level, the first jolt is net moment / moment of inertia", () => {
  const s = on({ elephant: -4 });
  assert.equal(inertia(s), 32 + 120 * 2 * 2);
  const body = { angle: 0, omega: 0, rest: false };
  swing(body, s, 1e-4);
  assert.ok(Math.abs(body.omega / 1e-4 - -2400 / inertia(s)) < 0.01);
});

test("a balanced plank stays level, or swings back to level and settles", () => {
  const s = on({ elephant: -1, child: 4 });
  assert.equal(settle(s).angle, 0);
  const back = settle(s, { angle: MAX_TILT, omega: 0, rest: false });
  assert.equal(back.rest, true);
  assert.equal(back.angle, 0);
});

test("the props hold any load level", () => {
  const s = on({ elephant: -4 }, { held: true });
  assert.equal(restAngle(s), 0);
  const end = settle(s, { angle: -MAX_TILT, omega: 0, rest: false });
  assert.equal(end.angle, 0);
  assert.equal(end.rest, true);
});

test("every arrangement comes to rest in a few seconds, even a hair out of balance", () => {
  // elephant, father and child against a cat's worth of difference
  const s = on({ elephant: -4, dad: 4, child: 4, sand: 4, cat: -1 }, { elephantMass: 110, sandMass: 20 });
  assert.equal(Math.abs(solve(s).net), 25);
  assert.equal(settle(s, undefined, 5).rest, true);
});

test("explanations name the real reason and never print a hidden mass", () => {
  assert.match(explain(on({})), /trống/);
  assert.match(explain(on({ cat: -2 })), /Chỉ bên trái/);
  assert.match(explain(on({ child: 4, dad: -1 })), /Bên phải nhẹ hơn mà vẫn xuống.*600 > 300/);
  assert.match(explain(on({ child: 4, elephant: -2 })), /Bên phải ở xa trục hơn nhưng chưa đủ bù: bên trái.*1.200 > 600/);
  assert.match(explain(on({ child: 2, dad: -2 })), /cách trục như nhau, bên trái nặng hơn/);
  assert.match(explain(on({ child: 1, dad: -2 })), /vừa nặng hơn vừa ở xa trục hơn/);
  assert.match(explain(on({ child: 1, sand: -2 }, { sandMass: 20, childMass: 20 })), /nặng bằng nhau, nhưng bên trái ở xa/);
  assert.match(explain(on({ child: 2, sand: -2 }, { sandMass: 20, childMass: 20 })), /nặng bằng nhau và ở cách trục như nhau/);
  assert.match(explain(on({ dad: -2, child: 3, sand: 3 })), /Bên trái nặng hơn \(60 kg so với 40 kg\) nhưng ở gần trục hơn/);
  for (const seats of [{ gift: -2 }, { gift: -2, child: 3 }, { gift: -3, child: 4 }, { gift: 3, dad: -1 }]) {
    assert.doesNotMatch(explain(on(seats)), /40|400|800|1\.200/);
  }
});

test("mission 1: the elephant goes up although the other side is lighter", () => {
  assert.equal(missionMet(on({ elephant: -1, child: 4, cat: 1 }), "lift"), true);
  assert.equal(missionMet(on({ elephant: 1, dad: -3 }), "lift"), true);
  assert.equal(missionMet(on({ elephant: -1, child: 4 }), "lift"), false); // only level
  assert.equal(missionMet(on({ elephant: -2, child: 4 }), "lift"), false); // still down
  assert.equal(missionMet(on({ elephant: -1, dad: 4, child: 4, sand: 3 }, { elephantMass: 80 }), "lift"), false); // the other side is heavier
  assert.equal(missionMet(on({ dad: 4 }), "lift"), false); // no elephant
});

test("mission 2: level with three or more, sides of different mass", () => {
  assert.equal(missionMet(on({ dad: -2, child: 3, sand: 3 }), "trio"), true);
  assert.equal(missionMet(on({ dad: -2, child: 4 }), "trio"), false); // only two
  assert.equal(missionMet(on({ dad: -2, child: 3, sand: 2 }), "trio"), false); // not level
  assert.equal(missionMet(on({ child: -1, sand: 1, cat: 1 }, { childMass: 25, sandMass: 20 }), "trio"), false); // equal masses
});

test("mission 3: weigh the box with the rule of moments, then give the right answer", () => {
  const s = on({ gift: -3, child: 4 });
  assert.equal(weighGift(s), 40);
  assert.equal(canWeigh(s), true);
  assert.equal(missionMet(s, "gift"), false);
  assert.equal(answerGift(s, 30), false);
  assert.equal(s.giftSolved, false);
  assert.equal(answerGift(s, 40), true);
  assert.equal(missionMet(s, "gift"), true);
  assert.equal(canWeigh(s), false);
  // the right number on a plank that is not level, or still held, proves nothing
  assert.equal(answerGift(on({ gift: -3, child: 3 }), 40), false);
  assert.equal(answerGift(on({ gift: -3, child: 4 }, { held: true }), 40), false);
  assert.equal(weighGift(on({ gift: -3, child: 3 })), null);
  // others may sit on the box's side
  assert.equal(weighGift(on({ gift: -3, cat: -2, child: 4, sand: 1 })), 40);
});

test("four different answers are offered, the right one among them", () => {
  for (let giftNo = 1; giftNo <= GIFTS.length; giftNo++)
    for (const seats of [{ gift: -2, dad: 1 }, { gift: 4, child: -4, cat: 2 }, { gift: -1, elephant: 3 }]) {
      const c = giftChoices(on(seats, { giftNo }));
      assert.equal(c.length, 4);
      assert.equal(new Set(c).size, 4);
      assert.ok(c.includes(GIFTS[giftNo - 1]));
      assert.deepEqual(c, [...c].sort((a, b) => a - b));
    }
});

test("boxes are handed out in turn, each one closed", () => {
  const s = on({ gift: 2 }, { giftSolved: true });
  const seen = GIFTS.map(() => { const m = massOf(s, "gift"); nextGift(s); return m; });
  assert.deepEqual(seen, GIFTS);
  assert.equal(massOf(s, "gift"), GIFTS[0]);
  assert.equal(s.giftSolved, false);
});

test("no mission is already met when it starts, and a mission always starts held", () => {
  for (const id of Object.keys(MISSIONS)) if (id !== "none") {
    const s = on({ cat: 3, gift: 1, dad: 2 }, { giftSolved: true });
    startMission(s, id);
    assert.equal(s.mission, id);
    assert.equal(s.held, true);
    assert.equal(missionMet(s, id), false, id);
    for (const other of ORDER) assert.ok(Number.isInteger(s[other]));
  }
  const s = on({ cat: 3 });
  startMission(s, "none");
  assert.equal(s.cat, 3); // free play leaves everybody where they are
  startMission(s, "constructor");
  assert.equal(s.mission, "none");
});

test("missions 1 and 2 can be solved with the seats offered, whatever the masses are set to", () => {
  for (const childMass of steps(RANGE.childMass)) for (const elephantMass of steps(RANGE.elephantMass))
    for (const sandMass of steps(RANGE.sandMass)) {
      const say = `child ${childMass}, elephant ${elephantMass}, sand ${sandMass}`;
      const a = { ...initialState(), childMass, elephantMass, sandMass };
      startMission(a, "lift");
      a.held = false;
      assert.ok(search(a, ["dad", "child", "elephant"], s => missionMet(s, "lift")), `lift: ${say}`);
      const b = { ...initialState(), childMass, elephantMass, sandMass };
      startMission(b, "trio");
      b.held = false;
      assert.ok(search(b, ["cat", "sand", "child", "dad"], s => missionMet(s, "trio")), `trio: ${say}`);
    }
});

test("every mystery box can be weighed with the bucket, the cat and the father alone", () => {
  for (let giftNo = 1; giftNo <= GIFTS.length; giftNo++) for (const sandMass of steps(RANGE.sandMass)) {
    const s = { ...initialState(), giftNo, sandMass };
    startMission(s, "gift");
    s.held = false;
    const found = search(s, ["cat", "sand", "dad", "gift"], x => canWeigh(x));
    assert.ok(found, `box ${giftNo}, sand ${sandMass}`);
    assert.equal(weighGift(found), GIFTS[giftNo - 1]);
  }
});

test("forged state is cut down to something playable", () => {
  const s = sanitize({
    cat: "4", sand: 99, child: 2.5, dad: null, elephant: NaN, gift: -4, sandMass: 1e9, childMass: "x", elephantMass: -5,
    giftNo: Infinity, giftAnswer: 13, giftSolved: 1, held: "no", guess: ["left"], mission: "toString", _won: { lift: true }, evil: 1,
  });
  assert.deepEqual(Object.keys(s).sort(), Object.keys(initialState()).sort());
  assert.deepEqual([s.cat, s.sand, s.child, s.dad, s.elephant, s.gift], [0, 0, 0, 0, 0, -4]);
  assert.deepEqual([s.sandMass, s.childMass, s.elephantMass], [20, 30, 80]);
  assert.equal(s.giftNo, 1);
  assert.equal(s.giftAnswer, 15);
  assert.deepEqual([s.giftSolved, s.held, s.guess, s.mission], [false, true, "none", "none"]);
  for (const v of Object.values(s)) assert.ok(typeof v !== "number" || Number.isFinite(v));
  // a crowd on one seat is thinned to what a seat can hold
  const crowd = sanitize({ cat: 1, sand: 1, child: 1, dad: 1, elephant: 1, gift: 1 });
  assert.equal(ORDER.filter(o => crowd[o] === 1).length, SEAT_ROOM);
  assert.deepEqual(sanitize(initialState()), initialState());
  // and the formulas themselves survive values that never went through sanitize
  assert.ok(Number.isFinite(solve({ child: 1e9, childMass: NaN, dad: -4 }).net));
});

test("distances on the plank are the marks 0,5 to 2 m", () => {
  assert.deepEqual([1, 2, 3, 4].map(distance), [0.5, 1, 1.5, 2]);
  assert.equal(SEATS * SEAT_STEP, 2);
});
