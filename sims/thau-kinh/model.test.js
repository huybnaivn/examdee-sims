import test from "node:test";
import assert from "node:assert/strict";
import {
  BENCH, RANGE, FILM, BLUR_OK, MAGNET, NEAR, PROBE_OK, PICTURES, MISSIONS, MISSION_IDS, MYSTERY_COUNT, RUMOURS, TRY_APART,
  initialState, sanitize, within, focalLength, objectDistance, screenDistance, imageDistance, outgoing, magnification, imageHeight, describe,
  pointHeight, imagePoint, rayAt, principalRays, diameterOf, openTop, isOpen, openShare, openWidth, openSpots, gathered, onScreen, isSharp,
  lightLevel, glow, look, rayGap, isVirtual, probeHits, moveTo, setProbe, len, where, tell, kindText, formula, imageData,
  rumourPhase, allRumours, setRumour, countTry, lensHidden, canAnswer, measuredFocal, focalChoices, answerFocal, answerHint, nextMystery,
  startMission, missionMet,
} from "./model.js";

const close = (a, b, eps = 1e-9) => assert.ok(Math.abs(a - b) < eps, `${a} vs ${b}`);
const steps = ({ min, max, step }) => Array.from({ length: Math.round((max - min) / step) + 1 }, (_, k) => within(min + k * step, { min, max, step }));
/** The free scene with a lens of ±f at 75 cm and the film d in front of it. */
const lens = (lensType, focal, d, more = {}) => ({ ...initialState(), mission: "none", lensType, focal, lens: 75, film: 75 - d, screen: 100, ...more });
const at = (mission, more = {}) => { const s = initialState(); startMission(s, mission); return Object.assign(s, more); };
const rumour = (no, more = {}) => { const s = initialState(); setRumour(s, no); return Object.assign(s, more); };
const mystery = (no, more = {}) => at("mystery", { mysteryNo: no, ...more });

const cases = [];
for (const type of ["converging", "diverging"])
  for (const f of [5, 8, 12, 15, 20, 25]) for (const d of [2, 5, 7.5, 10, 24, 30, 45.5, 60]) if (type === "diverging" || d !== f) cases.push(lens(type, f, d));

// ---------- the lens ----------
test("1/f = 1/d + 1/d'", () => {
  for (const s of cases) {
    close(1 / focalLength(s), 1 / objectDistance(s) + 1 / imageDistance(s));
    close(outgoing(s), 1 / imageDistance(s));
  }
  close(imageDistance(lens("converging", 15, 25)), 37.5);
  close(imageDistance(lens("diverging", 15, 30)), -10);
});

test("k = -d'/d, and the image is k times as high as the film", () => {
  for (const s of cases) {
    close(magnification(s), -imageDistance(s) / objectDistance(s));
    close(imageHeight(s), magnification(s) * FILM.h);
  }
});

test("converging lens, object inside the focal length: virtual, upright, magnified", () => {
  for (const [f, d] of [[15, 5], [15, 14.5], [25, 2], [10, 9]]) {
    const s = lens("converging", f, d);
    assert.ok(imageDistance(s) < 0);
    assert.ok(magnification(s) > 1);
    assert.deepEqual(describe(s), { atInfinity: false, real: false, upright: true, size: "larger" });
  }
});

test("converging lens, object beyond the focal length: real, inverted", () => {
  assert.deepEqual(describe(lens("converging", 15, 25)), { atInfinity: false, real: true, upright: false, size: "larger" });
  assert.deepEqual(describe(lens("converging", 15, 40)), { atInfinity: false, real: true, upright: false, size: "smaller" });
});

test("diverging lens: always virtual, upright, reduced, between F' and the lens, and never sharp on a screen", () => {
  for (const s of cases.filter(c => c.lensType === "diverging")) {
    assert.deepEqual(describe(s), { atInfinity: false, real: false, upright: true, size: "smaller" });
    assert.ok(imageDistance(s) < 0 && imageDistance(s) > focalLength(s));
    for (let x = 5; x <= 25; x += 0.5) {
      const t = { ...s, screen: 75 + x };
      assert.ok(!isSharp(t));
      assert.ok(onScreen(t).blur > diameterOf(t)); // the light only spreads
    }
  }
});

test("object at 2f: image at 2f, same size, inverted", () => {
  for (const f of [5, 10, 15, 25]) {
    const s = lens("converging", f, 2 * f);
    close(imageDistance(s), 2 * f);
    close(magnification(s), -1);
    assert.equal(describe(s).size, "equal");
  }
});

test("object on the focal point: image at infinity, no crash and no absurd number", () => {
  const s = lens("converging", 15, 15);
  assert.equal(imageDistance(s), Infinity);
  assert.equal(outgoing(s), 0);
  assert.equal(describe(s).atInfinity, true);
  assert.equal(imagePoint(s), null);
  assert.equal(principalRays(s).length, 2);
  close(principalRays(s)[0].slope, principalRays(s)[1].slope); // emerging rays are parallel
  close(onScreen(s).blur, diameterOf(s)); // a parallel beam stays as wide as the lens
  assert.equal(where(s), "infinity");
  for (const signs of [false, true]) assert.doesNotMatch(JSON.stringify([tell({ ...s, signs }), kindText(s), formula({ ...s, signs }), Object.values(imageData(s))]), /NaN|Infinity|undefined|null/);
  assert.equal(len(imageDistance(s)), "vô cực");
  // floating-point dust in the positions must not hide the focal point: 45,3 − 30,3 is not exactly 15
  assert.equal(imageDistance({ ...s, lens: 45.3, film: 30.3 }), Infinity);
  // the closest the learner can get is 0,5 cm from F: still a finite, readable distance
  for (const f of steps(RANGE.focal)) for (const d of [f - 0.5, f + 0.5]) assert.ok(Math.abs(imageDistance(lens("converging", f, d))) <= 820);
});

test("a very distant object: image at the focal point, on the far side for a converging lens", () => {
  for (const f of steps(RANGE.focal)) {
    const s = lens("converging", f, 30, { source: "far", screen: 75 + f });
    close(imageDistance(s), f);
    assert.ok(isSharp(s));
    assert.deepEqual([describe(s).real, describe(s).upright, describe(s).size], [true, false, "smaller"]);
    assert.deepEqual([describe({ ...s, lensType: "diverging" }).real, describe({ ...s, lensType: "diverging" }).upright], [false, true]);
    close(imageDistance({ ...s, lensType: "diverging" }), -f);
  }
});

// ---------- rays ----------
test("the special rays all pass through the image point, for random lenses, places and points of the film", () => {
  let seed = 7;
  const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  const random = Array.from({ length: 3000 }, () => lens(rnd() < 0.5 ? "converging" : "diverging", 8 + 12 * rnd(), 5 + 70 * rnd(), { point: 2 * rnd() - 1 }));
  for (const s of [...cases, ...random]) {
    const p = imagePoint(s);
    const rays = principalRays(s);
    assert.deepEqual(rays.map(r => r.n), [1, 2, 3]);
    for (const r of rays) {
      close(r.y + r.slope * p.x, p.y, 1e-6 * Math.max(1, Math.abs(p.x), Math.abs(p.y)));
      close(r.y - r.before * objectDistance(s), pointHeight(s), 1e-7); // and they start at the drawn point
    }
    const [one, two, three] = rays;
    const f = focalLength(s);
    close(one.before, 0);
    close(one.y + one.slope * f, 0, 1e-9); // parallel to the axis, then through F′
    assert.deepEqual([two.y, two.before], [0, two.slope]); // through O, undeviated
    close(three.y - three.before * f, 0, 1e-7); // through F, then parallel
    close(three.slope, 0, 1e-9);
  }
});

test("the special rays of a distant object meet in the focal plane", () => {
  for (const type of ["converging", "diverging"]) {
    const s = lens(type, 12, 30, { source: "far" });
    const p = imagePoint(s);
    assert.deepEqual(principalRays(s).map(r => r.n), [2, 3]);
    for (const r of principalRays(s)) close(r.y + r.slope * p.x, p.y);
    close(principalRays(s)[0].before, principalRays(s)[1].before); // parallel light
  }
});

test("rays that miss the lens or hit the blind are told apart from rays that carry light", () => {
  const s = lens("converging", 10, 12); // k = −5: ray 3 reaches the lens plane at −10 cm, the lens ends at −5
  const [one, two, three] = principalRays(s);
  assert.deepEqual([one.hits, two.hits, three.hits], [true, true, false]);
  close(three.y, magnification(s) * pointHeight(s));
  const half = principalRays({ ...s, film: 75 - 20, cover: 0.45 }); // k = −1, blind down to +0,5 cm
  assert.deepEqual(half.map(r => [r.hits, r.open]), [[true, false], [true, true], [true, true]]);
});

// ---------- the screen ----------
test("blur circle = aperture × |screen − image| / image distance, traced ray by ray", () => {
  for (const f of [8, 12, 20]) for (const d of [f + 3, 2 * f, 3 * f]) for (const x of [5, 12, 20, 25]) {
    const s = lens("converging", f, d, { screen: 75 + x, diameter: 8 });
    const di = imageDistance(s);
    close(onScreen(s).blur, (8 * Math.abs(x - di)) / di);
    const edge = u => { const r = rayAt(s, u); return r.y + r.slope * x; };
    close(Math.abs(edge(4) - edge(-4)), onScreen(s).blur);
    close(edge(0), -onScreen(s).scale * pointHeight(s)); // the middle of the patch: the picture seen through O
  }
});

test("sharp means: a real image and a blur circle of at most 0,25 cm", () => {
  assert.equal(BLUR_OK, 0.25);
  for (const f of [8, 13, 20]) for (let d = 5; d <= 75; d += 2.5) for (let x = 5; x <= 25; x += 0.1) {
    const s = lens("converging", f, d, { screen: within(75 + x, RANGE.screen) });
    const di = imageDistance(s);
    const want = di > 0 && Number.isFinite(di) && (diameterOf(s) * Math.abs(screenDistance(s) - di)) / di <= BLUR_OK + 1e-9;
    assert.equal(isSharp(s), want);
    if (want) assert.ok(Math.abs(screenDistance(s) - di) <= 0.03 * di);
  }
  assert.ok(!isSharp(lens("converging", 12, 24, { screen: 99, screenOn: false }))); // no screen, nothing on it
});

test("wherever the image falls on the bench, the screen has a mark where it is sharp, and a dragged screen finds it", () => {
  for (const f of steps(RANGE.focal)) for (let d = 5; d <= 40; d += 0.5) {
    const s = { ...initialState(), mission: "none", focal: f, lens: 40, film: 40 - d };
    const x = 40 + imageDistance(s);
    if (!(x >= 45 && x <= BENCH.length)) continue;
    for (const off of [-MAGNET + 0.01, 0.3, MAGNET - 0.01]) { moveTo(s, "screen", x + off, true); assert.ok(isSharp(s), `f ${f}, d ${d}`); }
    moveTo(s, "screen", x);
    assert.ok(isSharp(s));
  }
});

test("covering part of the lens keeps the whole picture: every point of the film still sends light through every open spot", () => {
  for (const cover of steps(RANGE.cover)) {
    const s = rumour(1, { cover });
    const spots = openSpots(s, 40);
    if (cover === 1) { assert.equal(spots.length, 0); assert.ok(!isSharp(s)); assert.equal(where(s), "dark"); continue; }
    assert.ok(spots.length >= 10, `${cover}: ${spots.length}`);
    assert.ok(spots.every(p => isOpen(s, p.across, p.up) && p.up <= openTop(s) + 1e-9));
    assert.ok(isSharp(s));
    const di = imageDistance(s);
    for (let y = -FILM.h / 2; y <= FILM.h / 2; y += 0.25) for (const p of spots) {
      const r = rayAt(s, p.up, y);
      close(r.y + r.slope * di, magnification(s) * y); // it lands where the image of that point is
    }
    assert.equal(onScreen(s).scale, 2); // same size as with the lens open
  }
});

test("open share of the lens: a circular segment, less light the more is covered", () => {
  close(openShare(rumour(1)), 1);
  close(openShare(rumour(1, { cover: 0.5 })), 0.5);
  close(openShare(rumour(1, { cover: 0.25 })), 0.804499, 1e-6); // table value of a segment of height R/2: 0,195501
  close(openShare(rumour(1, { cover: 1 })), 0);
  let last = Infinity;
  for (const cover of steps(RANGE.cover)) {
    const s = rumour(1, { cover });
    const spots = openSpots({ ...s, cover }, 4000).length;
    if (cover < 0.95) close(spots / Math.ceil(4000 / Math.max(openShare(s), 0.02)), openShare(s), 0.01); // counted spots agree
    assert.ok(lightLevel(s) < last && glow(s) <= 1 && glow(s) >= 0);
    last = lightLevel(s);
    // widest open extent, measured
    let wide = 0;
    for (let up = -5; up <= openTop(s); up += 0.01) wide = Math.max(wide, 2 * Math.sqrt(Math.max(0, 25 - up * up)));
    close(openWidth(s), wide, 0.02);
  }
});

test("a bigger lens gives a brighter picture of the same size in the same place; a larger picture is dimmer", () => {
  const small = rumour(2);
  const big = { ...small, diameter: 10 };
  assert.equal(small.diameter, 5);
  close(lightLevel(big) / lightLevel(small), 4);
  close(gathered(big) / gathered(small), 4);
  assert.ok(glow(big) > glow(small));
  assert.equal(onScreen(big).scale, onScreen(small).scale);
  assert.equal(imageDistance(big), imageDistance(small));
  const twice = at("double", { film: 25, screen: 70 }), once = at("double", { film: 20, screen: 60 });
  assert.ok(isSharp(twice) && isSharp(once));
  close(lightLevel(once) / lightLevel(twice), (30 / 20) ** 2);
  assert.ok(glow(once) > glow(twice));
});

// ---------- without a screen ----------
test("looking through the lens: apparent size agrees with the image seen from the end of the bench", () => {
  for (const s of cases) {
    const o = look(s), di = imageDistance(s), E = 100 - s.lens;
    if (Math.abs(E - di) > 0.01) close(o.scale, (magnification(s) * E) / (E - di), 1e-6 * Math.max(1, Math.abs(o.scale)));
    assert.equal(o.clear, di < 0 || E - di >= NEAR - 1e-9);
  }
  const s = rumour(3, { screenOn: false }); // the real image hangs in the air, upside down
  assert.ok(look(s).scale < 0 && look(s).clear);
  assert.ok(look(at("ghost")).scale > 1);
  assert.ok(look(lens("converging", 12, 12)).clear); // image at infinity: a relaxed eye sees it
});

test("extending the rays backwards: they meet at the virtual image and nowhere else", () => {
  for (const d of [5, 6.5, 8, 10]) {
    const s = at("ghost", { film: 45 - d, screenOn: false });
    const di = -imageDistance(s);
    close(rayGap(s, di), 0);
    for (const p of steps(RANGE.probe)) {
      if (p > 45) continue;
      s.probe = p;
      assert.equal(probeHits(s), Math.abs(p - di) <= PROBE_OK + 1e-9);
      if (!probeHits(s)) assert.ok(rayGap(s, p) >= 0.05, `gap shown as 0 at ${p}`);
    }
    assert.ok(steps(RANGE.probe).some(p => probeHits({ ...s, probe: p })));
  }
});

// ---------- moving the stands ----------
test("stands stay on the bench and in order", () => {
  const s = initialState();
  moveTo(s, "film", 60); assert.equal(s.film, s.lens - BENCH.gap);
  moveTo(s, "film", -20); assert.equal(s.film, 0);
  moveTo(s, "screen", 5); assert.equal(s.screen, s.lens + BENCH.gap);
  moveTo(s, "screen", 400); assert.equal(s.screen, 100);
  moveTo(s, "lens", 400); assert.equal(s.lens, 80);
  moveTo(s, "film", 70); moveTo(s, "lens", 0); assert.equal(s.lens, 75);
  s.screen = 80.3; moveTo(s, "film", 0); moveTo(s, "lens", 99); assert.equal(s.lens, 75); // 75,3 is not a mark
  s.screenOn = false; moveTo(s, "lens", 79); assert.equal(s.lens, 79); assert.ok(s.screen >= 84);
  assert.equal(setProbe(s, 500), 60);
});

// ---------- missions ----------
test("the first picture is sharp, twice as large and upside down, and nothing is finished yet", () => {
  const s = initialState();
  assert.ok(isSharp(s));
  close(magnification(s), -2);
  assert.equal(rumourPhase(s), "ask");
  for (const id of MISSION_IDS) assert.ok(!missionMet(at(id), id), id);
  RUMOURS.forEach((r, i) => assert.ok(!r.met(rumour(i + 1), 0), `rumour ${i + 1}`));
});

test("equal size: only a sharp picture within 5 % of the film counts", () => {
  assert.ok(missionMet(at("twin", { film: 21, screen: 69 })));
  assert.ok(!missionMet(at("twin", { film: 21, screen: 71 }))); // blurred
  assert.ok(!missionMet(at("twin", { film: 25, screen: 75 }))); // sharp, k = −1,5
  assert.ok(isSharp(at("twin", { film: 25, screen: 75 })));
  assert.match(tell(at("twin", { film: 25, screen: 75 })).text, /to quá/);
  assert.match(tell(at("twin", { film: 9, screen: 63 })).text, /còn nhỏ/);
});

test("twice as large and the right way up: the film has to be turned", () => {
  const s = at("double", { film: 25, screen: 70 });
  assert.ok(isSharp(s) && !missionMet(s));
  assert.match(tell(s).text, /lộn ngược/);
  assert.ok(missionMet({ ...s, turned: true }));
  assert.ok(!missionMet({ ...s, turned: true, screen: 72 }));
});

test("where is the virtual image: the screen has to go and the rays have to be extended to it", () => {
  const s = at("ghost", { probe: 17 });
  assert.ok(isVirtual(s) && !missionMet(s));
  assert.ok(missionMet({ ...s, screenOn: false }));
  assert.ok(!missionMet({ ...s, screenOn: false, probe: 15 }));
  for (const x of steps(RANGE.screen)) if (x >= 50) assert.ok(!isSharp({ ...s, screen: x })); // "kéo màn tới đâu cũng không rõ"
});

test("each rumour is settled by its own test and by nothing less", () => {
  const [half, size, air, focus, spread] = RUMOURS;
  assert.ok(half.met(rumour(1, { cover: 0.5 })) && !half.met(rumour(1, { cover: 0.2 })) && !half.met(rumour(1, { cover: 1 })) && !half.met(rumour(1, { cover: 0.5, screen: 60 })));
  assert.ok(size.met(rumour(2, { diameter: 10 })) && !size.met(rumour(2, { diameter: 7 })));
  assert.ok(air.met(rumour(3, { screenOn: false })) && !air.met(rumour(3)) && !air.met(rumour(3, { screenOn: false, film: 32 })));
  assert.ok(focus.met(rumour(4, { film: 31, screen: 79 })) && !focus.met(rumour(4)) && !focus.met(rumour(4, { film: 31 })));
  assert.ok(isSharp(rumour(4)));
  assert.ok(spread.met(rumour(5), 3) && !spread.met(rumour(5), 2));
  const tries = [];
  assert.equal(countTry(tries, 34), 1);
  assert.equal(countTry(tries, 34 + TRY_APART - 1), 1); // too close to count as another place
  assert.equal(countTry(tries, 34 - TRY_APART), 2);
  assert.equal(countTry(tries, 10), 3);
  assert.equal(countTry(tries, 50), 3);
  // the claim behind rumour 4: closer film, image farther from the lens and from F′
  let last = 0;
  for (let film = 5; film < 43; film += 0.5) { const di = imageDistance(rumour(4, { film })); assert.ok(di > last && di > 12); last = di; }
  for (const r of RUMOURS) assert.ok(r.options.length === 3 && r.truth >= 1 && r.truth <= 3);
});

test("rumours are opened one after the other and can be heard again", () => {
  const s = initialState();
  s.busted = 0b00101;
  startMission(s, "rumour");
  assert.equal(s.rumourNo, 2);
  s.busted = 31;
  assert.ok(missionMet(s, "rumour") && allRumours(s));
  startMission(s, "rumour");
  assert.deepEqual([s.rumourNo, s.busted], [1, 0]);
});

// ---------- the unknown lens ----------
const everyMystery = function* () {
  for (let no = 1; no <= MYSTERY_COUNT; no++) for (const source of ["slide", "far"]) for (let film = 0; film <= (source === "far" ? 0 : 39); film += 1.5) {
    const s = mystery(no, { source, film });
    const di = imageDistance(s); // every mark of the screen around the sharp place, and a few far from it
    for (let k = -15; k <= 15; k++) { const screen = within(45 + di + k * 0.1, RANGE.screen); if (di > 5 && di < 53 && screen >= 50) yield { ...s, screen }; }
    for (const screen of [50, 71.3, 100]) yield { ...s, screen };
  }
};

test("every right method finds f: distant view, equal size, or d and d′", () => {
  const seen = { far: 0, equal: 0, other: 0 };
  const lenses = new Set();
  for (const s of everyMystery()) {
    assert.equal(canAnswer(s), isSharp(s));
    if (!isSharp(s)) { assert.equal(answerFocal(s, focalLength(s)), false); continue; }
    const f = focalLength(s);
    lenses.add(f);
    const read = measuredFocal(s); // from the two distances on the bench
    assert.ok(Math.abs(read - f) <= 0.5, `${read} for ${f}`);
    const half = objectDistance(s) / 2; // equal size: f is half of d
    const equal = Math.abs(screenDistance(s) / objectDistance(s) - 1) <= 0.03;
    if (equal) assert.ok(Math.abs(half - f) <= 0.5);
    seen[s.source === "far" ? "far" : equal ? "equal" : "other"]++;
    for (const v of [read, f]) if (Math.abs(within(v, RANGE.answer) - f) <= 0.5) { const t = { ...s }; assert.ok(answerFocal(t, within(v, RANGE.answer)) && t.solved && missionMet(t)); }
    assert.ok(answerFocal({ ...s }, Math.round(f)));
    for (const wrong of [f + 1, f - 1, NaN, Infinity, screenDistance(s) > f + 0.6 ? screenDistance(s) : f + 2]) { const t = { ...s }; assert.ok(!answerFocal(t, wrong) && !t.solved); }
  }
  assert.equal(lenses.size, MYSTERY_COUNT);
  for (const n of Object.values(seen)) assert.ok(n > 5, JSON.stringify(seen));
});

test("four answers with the right one among them, at no fixed place in the row", () => {
  const places = new Set();
  for (const s of everyMystery()) {
    if (!isSharp(s)) continue;
    const list = focalChoices(s);
    assert.equal(list.length, 4);
    assert.ok(list.includes(focalLength(s)));
    list.forEach((v, i) => assert.ok(v >= RANGE.answer.min && v <= RANGE.answer.max && (!i || v - list[i - 1] >= 2)));
    places.add(list.indexOf(focalLength(s)));
  }
  assert.ok(places.size >= 3);
});

test("nothing gives the unknown lens away before it is found", () => {
  // a blurred picture: every word and number is the same whichever lens is in the ring
  for (const source of ["slide", "far"]) for (const film of [0, 10, 25, 38]) for (const screen of [50, 55.5, 64, 77.7, 100]) {
    const all = Array.from({ length: MYSTERY_COUNT }, (_, i) => mystery(i + 1, { source, film, screen })).filter(s => !isSharp(s)).map(s => JSON.stringify([tell(s), kindText(s), formula(s), imageData(s)]));
    assert.ok(new Set(all).size <= 1, all.join("\n"));
  }
  // a sharp one: only what stands on the ruler, never f or the calculated d′
  for (const s of everyMystery()) {
    if (!isSharp(s)) continue;
    const f = focalLength(s);
    const [d, x] = [objectDistance(s), screenDistance(s)];
    const read = [d, x].filter(Number.isFinite).map(v => v.toLocaleString("vi-VN"));
    const numbers = tell(s).text.match(/\d+(,\d+)?/g) ?? [];
    assert.ok(numbers.every(n => read.includes(n)), tell(s).text);
    assert.deepEqual(Object.keys(imageData(s)).filter(k => ["focalLength", "imageDistance", "magnification"].includes(k)), []);
    assert.equal(formula(s), null);
    for (const wrong of [f + 2, x, d, 30]) if (Number.isFinite(wrong) && Math.abs(wrong - f) > 0.5) {
      const hint = answerHint(s, wrong);
      assert.ok((hint.match(/\d+(,\d+)?/g) ?? []).every(n => read.includes(n) || n === "1" || n === "2"), hint);
    }
  }
  assert.ok(lensHidden(mystery(1)) && !lensHidden(mystery(1, { solved: true })));
  assert.doesNotMatch(JSON.stringify(Object.keys(mystery(2))), /secret/);
  const s = mystery(5, { solved: true });
  nextMystery(s);
  assert.deepEqual([s.mysteryNo, s.solved], [1, false]);
});

// ---------- words agree with the model ----------
const scenes = function* () {
  for (const mission of ["none", "twin", "double", "ghost"]) for (const lensAt of [20, 45, 80]) for (let film = 0; film <= lensAt - 5; film += 2.5) for (const gap of [5, 11.4, 24, 30, 36.5, 55]) for (const screenOn of [true, false]) {
    if (lensAt + gap > 100) continue;
    const base = at(mission, { lens: lensAt, film, screen: lensAt + gap, screenOn });
    if (mission !== "none") yield base;
    else for (const [lensType, focal] of [["converging", 8], ["converging", 15], ["converging", 20], ["diverging", 12]]) for (const signs of [true, false]) for (const source of ["slide", "far"]) yield { ...base, lensType, focal, signs, source };
  }
  // sharp pictures, all sizes
  for (const f of steps(RANGE.focal)) for (let d = 5; d <= 45; d += 0.5) {
    const s = { ...initialState(), mission: "none", focal: f, lens: 45, film: 45 - d };
    moveTo(s, "screen", 45 + imageDistance(s), true);
    yield s; yield { ...s, signs: true };
    if (f === 12) yield { ...s, mission: "twin" };
    if (f === 10) yield { ...s, mission: "double" };
  }
};

test("every sentence is short, free of broken numbers and true", () => {
  let n = 0;
  for (const s of scenes()) {
    n++;
    const { text, tone } = tell(s);
    const all = [text, ...(kindText(s) ?? []), formula(s) ?? ""].join(" | ");
    assert.ok(text.length > 10 && text.length <= 150, `${text.length}: ${text}`);
    assert.ok(["ask", "hint", "good", "bad"].includes(tone));
    assert.doesNotMatch(all, /NaN|undefined|null|Infinity|-0|−0 /);
    const o = describe(s), di = imageDistance(s), k = Math.abs(magnification(s));
    if (/^Rõ nét!/.test(text)) assert.ok(isSharp(s));
    if (/lớn hơn vật/.test(text)) assert.ok(k > 1);
    if (/nhỏ hơn vật/.test(text)) assert.ok(k < 1);
    if (/ảnh ảo:|Ảnh ảo ở đây/.test(text)) assert.ok(di < 0);
    if (/ngược chiều/.test(text) && s.mission === "none") assert.ok(di > 0);
    if (/trước màn rồi/.test(text)) assert.ok(di < screenDistance(s) && di > 0);
    if (/chưa gặp nhau/.test(text)) assert.ok(di > screenDistance(s) && s.lens + di <= 100);
    if (/ngoài đầu ray\. Kéo phim ra xa/.test(text)) assert.ok(s.lens + di > 100);
    if (/d nằm giữa f và 2f/.test(text)) assert.ok(objectDistance(s) > s.focal && objectDistance(s) < 2 * s.focal);
    if (/d lớn hơn 2f/.test(text)) assert.ok(objectDistance(s) > 2 * s.focal);
    const cao = text.match(/ảnh cao ([\d,]+) cm/i);
    if (cao && s.mission === "none") {
      const h = Number(cao[1].replace(",", ".")); // the printed heights must show the difference the words claim
      if (o.size === "larger") assert.ok(h > 4, text);
      if (o.size === "smaller") assert.ok(h < 4, text);
      if (o.size === "equal") assert.equal(h, 4);
    }
    if (cao && /còn nhỏ/.test(text)) assert.ok(Number(cao[1].replace(",", ".")) < (s.mission === "twin" ? 4 : 8), text);
    if (cao && /to quá/.test(text)) assert.ok(Number(cao[1].replace(",", ".")) > (s.mission === "twin" ? 4 : 8), text);
    if (tone === "good" && s.mission !== "none") assert.ok(missionMet(s));
    const kind = kindText(s);
    if (kind?.[2]?.startsWith("cao gấp")) assert.ok(k > 1);
    if (kind?.[2]?.startsWith("cao bằng")) assert.ok(k < 1);
    if (s.source === "slide" && !o.atInfinity && kind[2] === "bằng vật") assert.ok(Math.abs(k - 1) < 0.005);
    const f = formula(s);
    if (f && !o.atInfinity) {
      const v = f.match(/−?[\d,]+/g).map(x => Number(x.replace(",", ".").replace("−", "-")));
      if (s.signs) close(1 / v[1], 1 / v[3] + 1 / v[5], f.includes("≈") ? 0.02 : 1e-9);
      else close(v[0] / v[1], v[2], f.includes("≈") ? 0.02 : 1e-9);
    }
  }
  assert.ok(n > 4000, String(n));
});

test("the words of the rumours and of the unknown lens fit too", () => {
  for (let no = 1; no <= RUMOURS.length; no++) for (const guess of ["none", "a", "b", "c"]) for (const busted of [0, 31]) for (const more of [{}, { screen: 60 }, { film: 33 }, { screenOn: false }]) for (const tries of [0, 1, 2]) {
    const s = rumour(no, { guess, busted, ...more });
    const t = tell(s, { tries });
    assert.ok(t.text.length > 10 && t.text.length <= 160, `${t.text.length}: ${t.text}`);
    if (/Em đoán đúng/.test(t.text)) assert.equal(" abc".indexOf(guess), RUMOURS[no - 1].truth);
    if (/Khác điều em đoán/.test(t.text)) assert.ok(guess !== "none" && " abc".indexOf(guess) !== RUMOURS[no - 1].truth);
  }
  for (const s of everyMystery()) {
    const t = { ...s, solved: true };
    assert.ok(tell(t).text.length <= 150, tell(t).text);
    const made = tell(t).text.match(/≈ ([\d,]+) cm/);
    if (made) assert.ok(Math.abs(Number(made[1].replace(",", ".")) - focalLength(t)) <= 0.5);
    for (const wrong of [6, 25]) assert.ok(tell(s, { wrong }).text.length <= 150);
  }
});

test("event data are flat, finite numbers", () => {
  for (const s of [...scenes()].filter((_, i) => i % 7 === 0)) for (const [key, v] of Object.entries(imageData(s))) assert.ok(typeof v === "number" && Number.isFinite(v), key);
  assert.deepEqual(imageData(initialState()), { screenDistance: 36, sharp: 1, light: 1, objectDistance: 18, focalLength: 12, real: 1, atInfinity: 0, imageDistance: 36, magnification: -2 });
  assert.equal(imageData(lens("converging", 15, 15)).atInfinity, 1);
  assert.ok(!("imageDistance" in imageData(lens("converging", 15, 15))));
});

// ---------- untrusted state ----------
test("a normal state survives saving and restoring", () => {
  for (const s of [initialState(), at("ghost", { screenOn: false, probe: 17 }), at("double", { film: 25, screen: 70, turned: true }), mystery(3, { source: "far", screen: 61 }), lens("diverging", 9, 40, { cover: 0.35, diameter: 7 }), rumour(2, { diameter: 9 }), rumour(5, { guess: "c" })]) {
    assert.deepEqual(sanitize(JSON.parse(JSON.stringify(s))), s);
  }
});

test("forged and random states never break the bench, the words or the numbers", () => {
  let seed = 20260;
  const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  const pick = list => list[Math.floor(rnd() * list.length)];
  const junk = () => pick([NaN, Infinity, -Infinity, -1e9, 1e9, "12", null, undefined, {}, [], true, "__proto__", "constructor", rnd() * 100, rnd() * 100, Math.floor(rnd() * 40), pick(Object.keys(MISSIONS)), pick(["far", "slide", "diverging", "converging", "a", "b", "none", ...Object.keys(PICTURES)])]);
  const keys = [...Object.keys(initialState()), "extra", "_v"];
  for (let i = 0; i < 2500; i++) {
    const raw = {};
    for (const key of keys) if (rnd() < 0.7) raw[key] = junk();
    if (rnd() < 0.8) raw.mission = pick(Object.keys(MISSIONS));
    const s = { ...initialState(), ...sanitize(raw) };
    for (let step = 0; step < 4; step++) {
      assert.deepEqual(Object.keys(s).sort(), Object.keys(initialState()).sort());
      for (const [key, v] of Object.entries(initialState())) assert.equal(typeof s[key], typeof v, key);
      assert.ok(s.lens - s.film >= BENCH.gap - 1e-9 && s.screen - s.lens >= BENCH.gap - 1e-9 && s.film >= 0 && s.screen <= 100, JSON.stringify(s));
      if (s.mission !== "none" && s.mission !== "mystery") assert.equal(s.source, "slide");
      const o = onScreen(s), e = look(s);
      assert.ok([o.scale, o.shift, o.blur, e.scale, e.blur, glow(s), lightLevel(s), openShare(s), rayGap(s, s.probe), ...openSpots(s, 20).flatMap(p => [p.across, p.up]), ...principalRays(s).flatMap(r => [r.y, r.before, r.slope])].every(Number.isFinite), JSON.stringify(s));
      const words = [tell(s, { tries: 1 }).text, tell(s, { wrong: 9 }).text, ...(kindText(s) ?? []), formula(s) ?? "", len(imageDistance(s))].join(" ");
      assert.doesNotMatch(words, /NaN|undefined|Infinity|null/);
      assert.ok(Object.values(imageData(s)).every(Number.isFinite));
      if (canAnswer(s)) assert.equal(focalChoices(s).length, 4);
      // then something a learner could do
      pick([
        () => moveTo(s, pick(["film", "lens", "screen"]), rnd() * 120 - 10, rnd() < 0.5),
        () => startMission(s, pick(Object.keys(MISSIONS))),
        () => setRumour(s, 1 + Math.floor(rnd() * 5)),
        () => { s.screenOn = !s.screenOn; if (s.screenOn) moveTo(s, "screen", s.screen); },
        () => setProbe(s, rnd() * 80),
        () => answerFocal(s, 5 + rnd() * 20),
      ])();
    }
  }
});
