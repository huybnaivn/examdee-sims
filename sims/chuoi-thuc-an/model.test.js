import test from "node:test";
import assert from "node:assert/strict";
import {
  IDS, HOME, SEASON, E0, UP, DOWN, MISSION_IDS, initialState, check, parseLinks, linksText, parseRemoved, parseField, fieldText,
  web, levelSets, chains, chosenChain, energyAt, pyramid, place, take, addLink, removeLink, removeSpecies, isBackwards, whyNot, about,
  startSeason, stepSeason, wholeSeason, outcomes, story, rescue, guessRight, missionMet, nextMission, signature, sanitize,
} from "./model.js";

// The web of six species most tests use; the rabbit and the bacteria are not in the meadow.
const SIX = "co>chauchau,chauchau>ech,ech>ran,ran>cu,co>chuot,chuot>cu";
const FULL = "co>chauchau,co>tho,co>chuot,chauchau>chuot,chauchau>ech,ech>ran,chuot>ran,chuot>cu,ran>cu,tho>cu";
const field = ids => ids.map(id => `${id}:${HOME[id].join(":")}`).join(",");
const make = (links = SIX, { removed = "", ids = ["co", "chauchau", "chuot", "ech", "ran", "cu"], ...rest } = {}) =>
  ({ ...initialState(), field: field(ids), links, removed, ...rest });
const close = (a, b) => assert.ok(Math.abs(a - b) < 1e-9 * Math.max(1, Math.abs(b)), `${a} vs ${b}`);
const changes = s => Object.fromEntries(outcomes(wholeSeason(s)).map(o => [o.id, o]));

test("valid links follow the diet table", () => {
  for (const [f, t] of [["co", "tho"], ["co", "chauchau"], ["chauchau", "ech"], ["ech", "ran"], ["chuot", "cu"], ["ran", "cu"], ["cu", "vikhuan"], ["co", "vikhuan"]]) {
    assert.deepEqual(check([], f, t), { ok: true, reason: "" }, `${f} → ${t}`);
  }
});

test("invalid links are rejected with a reason", () => {
  assert.equal(check([], "tho", "ech").reason, "diet"); // frogs do not eat rabbits
  assert.equal(check([], "ech", "co").reason, "diet"); // a producer eats nothing
  assert.equal(check([], "vikhuan", "chuot").reason, "diet");
  assert.equal(check([], "co", "co").reason, "self");
  assert.equal(check([["co", "tho"]], "co", "tho").reason, "duplicate");
  assert.equal(check([], "co", "soi").reason, "unknown");
  assert.equal(check([], "constructor", "co").reason, "unknown");
  assert.equal(check([], "co", "tho", new Set(["tho"])).reason, "removed");
});

test("cycles are rejected first, before the diet check", () => {
  assert.equal(check([["co", "tho"]], "tho", "co").reason, "cycle");
  const chain = [["co", "chauchau"], ["chauchau", "ech"], ["ech", "ran"], ["ran", "cu"]];
  assert.equal(check(chain, "cu", "co").reason, "cycle");
  assert.equal(check(chain, "ran", "chauchau").reason, "cycle");
  assert.equal(check([...chain, ["cu", "vikhuan"]], "vikhuan", "co").reason, "cycle");
  // the same arrow without the chain is only a diet error
  assert.equal(check([], "cu", "co").reason, "diet");
});

test("a backwards arrow is recognised and explained from the eaten to the eater", () => {
  assert.equal(isBackwards("ran", "ech"), true);
  assert.equal(isBackwards("ech", "ran"), false);
  assert.equal(isBackwards("tho", "ech"), false); // wrong prey either way
  assert.match(whyNot("cycle", "ran", "ech"), /^Ngược chiều! Rắn ăn ếch, nên năng lượng đi từ ếch sang rắn/);
  assert.match(whyNot("diet", "vikhuan", "cu"), /từ cú xuống vi khuẩn/);
  assert.match(whyNot("cycle", "vikhuan", "co"), /chất khoáng.*không trả năng lượng/);
  assert.match(whyNot("diet", "cu", "co"), /sinh vật sản xuất/);
  assert.match(whyNot("diet", "chauchau", "tho"), /thỏ không ăn châu chấu.*thực vật/);
  for (const reason of ["self", "duplicate", "unknown", "removed", "absent"]) assert.ok(whyNot(reason, "co", "tho").length > 5);
});

test("links stored as a string are validated on read", () => {
  const links = parseLinks("co>tho,tho>co,co>tho,xx>yy,tho>ech,,co>chauchau,chauchau,tho>cu");
  assert.deepEqual(links, [["co", "tho"], ["co", "chauchau"], ["tho", "cu"]]);
  assert.equal(linksText(links), "co>tho,co>chauchau,tho>cu");
  assert.deepEqual([...parseRemoved("ran,foo,ran,co")].sort(), ["co", "ran"]);
  assert.deepEqual(parseLinks(undefined), []);
  assert.deepEqual(parseLinks(42), []);
});

test("trophic level: the longest path from a producer, and every level a species holds", () => {
  const w = web(make());
  assert.deepEqual(
    { co: w.level.co, chauchau: w.level.chauchau, ech: w.level.ech, ran: w.level.ran, chuot: w.level.chuot, cu: w.level.cu },
    { co: 1, chauchau: 2, ech: 3, ran: 4, chuot: 2, cu: 5 }
  );
  assert.equal(w.level.tho, null); // not in this meadow
  assert.equal(w.levels, 5);
  assert.deepEqual(chains(w)[0], ["co", "chauchau", "ech", "ran", "cu"]);
  assert.deepEqual(w.steps.cu, [3, 5]); // level 3 through the mouse, level 5 through the snake
  // the mouse also eats grasshoppers: level 2 in one chain, level 3 in another
  const s = make();
  addLink(s, "chauchau", "chuot");
  assert.equal(web(s).level.chuot, 3);
  assert.deepEqual(web(s).steps.chuot, [2, 3]);
  assert.equal(web(s).level.cu, 5);
  // decomposers are not a trophic level
  place(s, "vikhuan");
  addLink(s, "cu", "vikhuan");
  assert.equal(web(s).level.vikhuan, null);
  assert.equal(web(s).levels, 5);
});

test("food chains: every complete path once, and each species' levels are its places in them", () => {
  const w = web(make(FULL, { ids: IDS }));
  const all = chains(w);
  assert.deepEqual(all.map(c => c.join(" ")).sort(), [
    "co chauchau chuot cu", "co chauchau chuot ran cu", "co chauchau ech ran cu", "co chuot cu", "co chuot ran cu", "co tho cu",
  ]);
  assert.ok(all.every((c, i) => !i || c.length <= all[i - 1].length), "longest first");
  for (const id of IDS.filter(x => x !== "vikhuan")) {
    assert.deepEqual([...new Set(all.filter(c => c.includes(id)).map(c => c.indexOf(id) + 1))].sort(), w.steps[id], id);
  }
  assert.deepEqual(levelSets(w.links).cu, [3, 4, 5]);
  // the learner's choice wraps round and survives a forged index
  assert.deepEqual(chosenChain({ ...make(FULL, { ids: IDS }), chain: 6 })[0], all[0]);
  assert.deepEqual(chosenChain({ ...make(FULL, { ids: IDS }), chain: NaN }).slice(1), [0, 6]);
  assert.deepEqual(chosenChain(make("")), [[], 0, 0]);
});

test("on screen a species is given every level it holds, never only the longest", () => {
  const w = web(make(FULL, { ids: IDS }));
  assert.match(about(w, "chuot"), /ăn: cỏ, châu chấu.*Bị ăn bởi: rắn, cú.*bậc 2 hoặc 3, tùy chuỗi thức ăn/);
  assert.match(about(w, "tho"), /Bậc dinh dưỡng 2\.$/);
  assert.match(about(w, "vikhuan"), /không xếp bậc/);
  assert.match(about(web(initialState()), "ran"), /chưa có thức ăn/);
});

test("energy per level: E₀·eᵏ⁻¹", () => {
  close(energyAt(1, 10), E0);
  close(energyAt(2, 10), 1000);
  close(energyAt(3, 10), 100);
  close(energyAt(5, 10), 1);
  close(energyAt(3, 20), 400);
  close(energyAt(4, 5), 1.25);
  const p = pyramid(4, 10);
  assert.equal(p.length, 4);
  p.slice(1).forEach((e, i) => close(e / p[i], 0.1));
});

test("removing a producer collapses every consumer that depends on it", () => {
  const s = make();
  place(s, "vikhuan");
  addLink(s, "cu", "vikhuan");
  const n = removeSpecies(s, "co");
  const w = web(s);
  assert.equal(n, 6);
  for (const id of ["chauchau", "ech", "ran", "chuot", "cu", "vikhuan"]) assert.ok(w.collapsed.has(id), id);
  assert.equal(w.levels, 0);
  assert.equal(w.collapsed.has("tho"), false); // never placed: not part of this meadow
});

test("removing one prey: a predator with another food survives at a lower level", () => {
  const s = make();
  assert.equal(removeSpecies(s, "ech"), 1); // the snake ate only frogs
  const w = web(s);
  assert.ok(w.collapsed.has("ran"));
  assert.equal(w.alive("cu"), true);
  assert.equal(w.level.cu, 3); // cỏ → chuột → cú
  assert.equal(w.levels, 3);
  assert.equal(addLink(s, "ech", "vikhuan").reason, "removed");
});

test("links can be removed; adding stores a validated string", () => {
  const s = make("", { ids: ["co", "tho"] });
  assert.equal(addLink(s, "co", "tho").ok, true);
  assert.equal(addLink(s, "tho", "co").reason, "cycle");
  assert.equal(addLink(s, "tho", "cu").reason, "absent"); // the owl is still on the shelf
  assert.equal(s.links, "co>tho");
  assert.equal(removeLink(s, "co", "tho"), true);
  assert.equal(s.links, "");
  assert.equal(removeLink(s, "co", "tho"), false);
});

test("placing, moving and taking out: arrows are remembered, and a change starts the season again", () => {
  const s = make(SIX, { done: true, guess: "ran" });
  assert.equal(place(s, "ech", [30, 40]), false); // only moved: the result still stands
  assert.deepEqual([parseField(s.field).get("ech"), s.done], [[30, 40], true]);
  assert.equal(take(s, "ech"), "removed");
  assert.deepEqual([s.done, s.guess, s.removed], [false, "none", "ech"]);
  assert.ok(web(s).links.some(([f, t]) => f === "ech" && t === "ran"), "its arrows stay in memory");
  assert.equal(take(s, "ech"), ""); // already out
  assert.equal(place(s, "ech"), true);
  assert.equal(web(s).collapsed.size, 0);
  // a species without arrows just goes back to the shelf
  place(s, "tho");
  assert.equal(take(s, "tho"), "unplaced");
  assert.equal(parseField(s.field).has("tho"), false);
  assert.equal(s.removed, "");
});

test("decomposers live on the remains of every species, linked or not", () => {
  const s = make("co>tho", { ids: ["co", "tho", "vikhuan"] });
  assert.equal(web(s).collapsed.size, 0);
  removeSpecies(s, "tho");
  assert.equal(web(s).alive("vikhuan"), true); // dead grass is still there to break down
  assert.ok(web(make("", { ids: ["vikhuan"] })).collapsed.has("vikhuan"));
});

test("a complete meadow keeps its amounts; without decomposers the grass thins", () => {
  const full = changes(make(FULL, { ids: IDS }));
  for (const id of IDS) assert.deepEqual([full[id].change, Math.abs(full[id].n - 1) < 1e-9], ["same", true], id);
  const none = changes(make(FULL, { ids: IDS.filter(id => id !== "vikhuan") }));
  assert.deepEqual([none.co.change, none.co.cause], ["down", "soil"]);
  assert.ok(Object.values(none).every(o => o.change !== "lost"));
});

test("without the frog: more grasshoppers, less grass, fewer snakes", () => {
  const got = changes(make(FULL, { ids: IDS, removed: "ech" }));
  assert.deepEqual([got.chauchau.change, got.chauchau.cause], ["up", "hunt"]);
  assert.deepEqual([got.co.change, got.co.cause], ["down", "hunt"]);
  assert.deepEqual([got.ran.change, got.ran.cause], ["down", "food"]);
  // a mouse that eats only grass loses twice: less grass, and a snake with nothing else left to hunt
  assert.equal(changes(make(FULL.replace("chauchau>chuot,", ""), { ids: IDS, removed: "ech" })).chuot.change, "down");
  // when the snake eats nothing but frogs it disappears instead
  assert.deepEqual([changes(make(SIX, { removed: "ech" })).ran.change, changes(make(SIX, { removed: "ech" })).ran.cause], ["lost", "starved"]);
});

test("without the owl its prey grow; without the grass nobody is left", () => {
  const got = changes(make(FULL, { ids: IDS, removed: "cu" }));
  assert.deepEqual([got.tho.change, got.tho.cause], ["up", "hunt"]);
  assert.ok(got.ran.n > 1);
  assert.ok(got.co.n < 1);
  assert.ok(Object.values(changes(make(FULL, { ids: IDS, removed: "co" }))).every(o => o.change === "lost"));
});

test("an animal with no arrow bringing it food starves", () => {
  const got = changes(initialState());
  assert.deepEqual([got.ran.change, got.ran.cause], ["lost", "unlinked"]);
  assert.notEqual(got.ech.change, "lost");
});

test("in every possible meadow of these links, exactly the species the web rule names disappear", () => {
  const links = FULL.split(",");
  for (let mask = 0; mask < 1 << links.length; mask += 3) {
    const s = make(links.filter((_, i) => mask & (1 << i)).join(","), { ids: IDS, removed: IDS[mask % 9] ?? "" });
    const run = startSeason(s);
    while (!stepSeason(run, 1 / 40));
    for (const id of run.w.present) {
      assert.equal(run.n[id] === 0, run.w.collapsed.has(id), `${id} in ${s.links} without ${s.removed}`);
      assert.ok(run.n[id] >= 0 && run.n[id] < 2);
    }
    for (const o of outcomes(run)) if (o.change === "up" || o.change === "down") assert.ok(o.cause && (o.change === "up" ? o.n > UP : o.n < DOWN));
    assert.ok(story(run).length > 10);
  }
});

test("a season ends once, and never runs past its end", () => {
  const run = startSeason(make());
  let ends = 0;
  for (let i = 0; i < SEASON * 120 + 500; i++) ends += stepSeason(run, 1 / 120);
  assert.equal(ends, 1);
});

test("the season is told in words that match the web", () => {
  assert.match(story(wholeSeason(make(SIX, { removed: "ech" }))), /^Vắng ếch: rắn biến mất vì hết thức ăn; châu chấu đông lên vì ít bị ăn hơn/);
  assert.match(story(wholeSeason(make(FULL, { ids: IDS, removed: "co" }))), /Không có cỏ/);
  assert.match(story(wholeSeason(make(FULL, { ids: IDS }))), /^Cả 8 loài đều sống qua mùa! Loài nào/);
  assert.match(story(wholeSeason(make(FULL, { ids: IDS.slice(0, 7) }))), /Nhưng cỏ thưa đi vì thiếu chất khoáng/);
  assert.match(story(wholeSeason(initialState())), /^Rắn biến mất vì không có mũi tên/);
  // and an arrow that would have saved the animal is offered
  assert.deepEqual(rescue(web(make(SIX, { removed: "ech" }))), ["chuot", "ran"]);
  assert.equal(rescue(web(make(FULL, { ids: IDS }))), null);
});

test("the guess is right only for a species that disappears, or for nobody when all live", () => {
  assert.equal(guessRight(make(SIX, { removed: "ech", guess: "ran" })), true);
  assert.equal(guessRight(make(SIX, { removed: "ech", guess: "cu" })), false);
  assert.equal(guessRight(make(SIX, { removed: "ech", guess: "ech" })), false); // taken out, not starved
  assert.equal(guessRight(make(SIX, { removed: "ech", guess: "nobody" })), false);
  assert.equal(guessRight(make(SIX, { guess: "nobody" })), true);
  assert.equal(guessRight(make(SIX, { guess: "none" })), false);
});

test("missions: met and not met", () => {
  for (const id of MISSION_IDS) for (const done of [false, true]) assert.equal(missionMet({ ...initialState(), done }, id), false, id);

  const good = { ids: IDS, done: true };
  assert.equal(missionMet(make(FULL, good), "survive"), true);
  assert.equal(missionMet(make(FULL, { ...good, done: false }), "survive"), false); // not run yet
  assert.equal(missionMet(make(FULL, { ...good, ids: IDS.slice(0, 7) }), "survive"), false); // no decomposers
  assert.equal(missionMet(make("co>tho", { ids: ["co", "tho", "vikhuan"], done: true }), "survive"), false); // too few
  assert.equal(missionMet(make(SIX, good), "survive"), false); // the rabbit has nothing to eat
  assert.equal(missionMet(make(FULL, { ...good, removed: "cu" }), "survive"), false);

  assert.equal(missionMet(make(FULL, { ...good, removed: "ech" }), "resist"), true);
  assert.equal(missionMet(make(SIX, { ...good, removed: "ech" }), "resist"), false); // the snake starves
  assert.equal(missionMet(make(FULL.replace("ech>ran,", ""), { ...good, removed: "ech" }), "resist"), false); // it never ate frogs
  assert.equal(missionMet(make(FULL, good), "resist"), false);

  assert.equal(missionMet(make(SIX, { removed: "co", done: true }), "domino"), true);
  assert.equal(missionMet(make(SIX, { removed: "ech", done: true }), "domino"), false);
  assert.equal(missionMet(make(SIX, { removed: "co,ech", done: true }), "domino"), false); // two taken out
  assert.equal(missionMet(make("co>chauchau", { ids: IDS, removed: "co", done: true }), "domino"), false); // the others starved anyway

  assert.equal(missionMet(make(SIX, { pyr: true }), "tower"), true);
  assert.equal(missionMet(make(SIX, { pyr: false }), "tower"), false);
  assert.equal(missionMet(make(SIX, { pyr: true, chain: 1 }), "tower"), false); // the short chain is on show
  assert.equal(missionMet(make(SIX, { pyr: true, removed: "ran" }), "tower"), false);

  assert.equal(nextMission(new Set()), "survive");
  assert.equal(nextMission(new Set(["survive", "resist"])), "domino");
  assert.equal(nextMission(new Set(MISSION_IDS)), "tower");
});

test("the same meadow is recognised whatever the order of its arrows or places", () => {
  const a = make(SIX), b = make(SIX.split(",").reverse().join(","));
  place(b, "ran", [3, 4]);
  assert.equal(signature(a), signature(b));
  take(b, "ran");
  assert.notEqual(signature(a), signature(b));
});

test("forged state cannot break the meadow", () => {
  assert.deepEqual([...parseField("co:10:20,co:1:1,xx:1:1,tho:-5:900,cu:a:b,ran").entries()], [["co", [10, 20]], ["tho", [0, 100]], ["cu", HOME.cu], ["ran", HOME.ran]]);
  assert.equal(fieldText(parseField("tho:-5:900")), "tho:0:100");
  const base = initialState();
  const junk = sanitize({
    field: "co:1:1,tho:5:5,__proto__:1:1", links: "co>tho,tho>co,ech>ran,constructor>co", removed: "ran,tho,x", efficiency: 1e9, pyr: "yes", chain: -4,
    mission: "toString", won: "survive,evil,survive", guess: 7, done: 1, sp: "x", from: {}, to: "cu", extra: "<b>", __proto__: { a: 1 },
  }, base);
  assert.deepEqual(junk, {
    field: "co:1:1,tho:5:5", links: "co>tho", removed: "tho", efficiency: 20, chain: 0, mission: "survive", won: "survive", sp: "chuot", to: "cu",
  });
  for (const bad of [{ field: 5 }, { field: "x".repeat(1e5) }, { links: [] }, { field: "" }, { chain: NaN, efficiency: "10" }, {}, [], null]) {
    const s = { ...base, ...sanitize(bad, base), done: true, pyr: true };
    assert.equal(chosenChain(s).length, 3);
    assert.equal(typeof story(wholeSeason(s)), "string");
    for (const id of MISSION_IDS) missionMet(s, id);
    signature(s);
  }
  // an honest state comes back unchanged
  const honest = { ...make(FULL, { ids: IDS, removed: "ech" }), pyr: true, chain: 2, won: "domino", mission: "resist", guess: "ran", done: true, efficiency: 15 };
  assert.deepEqual({ ...base, ...sanitize(JSON.parse(JSON.stringify(honest)), base) }, honest);
});
