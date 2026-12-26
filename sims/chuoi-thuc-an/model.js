// A meadow food web: who eats whom, what one season does to it, and the energy pyramid of one chain.
// A link "a>b" is an arrow a → b: b eats a, energy flows from a to b (textbook convention).
// Field, links and removed species are kept in the state as strings and validated whenever they are
// read, so a forged or stale state can never put an impossible animal or arrow in the meadow.

export const SPECIES = [
  { id: "co", name: "Cỏ", role: "producer" },
  { id: "chauchau", name: "Châu chấu", role: "consumer" },
  { id: "tho", name: "Thỏ", role: "consumer" },
  { id: "chuot", name: "Chuột", role: "consumer" },
  { id: "ech", name: "Ếch", role: "consumer" },
  { id: "ran", name: "Rắn", role: "consumer" },
  { id: "cu", name: "Cú", role: "consumer" },
  { id: "vikhuan", name: "Vi khuẩn phân giải", role: "decomposer" },
];
export const IDS = SPECIES.map(s => s.id);
export const byId = Object.fromEntries(SPECIES.map(s => [s.id, s]));
export const lower = id => byId[id].name.toLowerCase();

/** What each species eats. Decomposers break down the remains of every other organism. */
export const DIET = {
  co: [],
  chauchau: ["co"],
  tho: ["co"],
  chuot: ["co", "chauchau"],
  ech: ["chauchau"],
  ran: ["ech", "chuot"],
  cu: ["chuot", "ran", "tho"],
  vikhuan: IDS.filter(id => id !== "vikhuan"),
};

/** Where a species stands when it is placed without dragging: percent of the field, left → right, far → near. */
export const HOME = {
  co: [47, 100], chauchau: [11, 72], tho: [90, 70], chuot: [50, 50],
  ech: [13, 22], ran: [47, 0], cu: [87, 8], vikhuan: [0, 0],
};

export const E0 = 10000; // kJ stored by the producers (level 1), an assumed round number
export const RANGE = { efficiency: [5, 20] };

export const MISSIONS = {
  survive: "Dựng đồng cỏ từ 6 loài trở lên, có vi khuẩn phân giải, qua mùa không loài nào biến mất",
  resist: "Nối lưới sao cho khi lấy ếch đi, rắn vẫn sống",
  domino: "Lấy ra đúng một loài mà ít nhất 4 loài khác biến mất theo",
  tower: "Nối chuỗi thức ăn dài 5 bậc rồi xếp thành tháp năng lượng",
};
export const MISSION_IDS = Object.keys(MISSIONS);

export const initialState = () => ({
  field: "co:60:100,chauchau:21:72,ech:17:20,ran:61:8",
  links: "co>chauchau,chauchau>ech",
  removed: "",
  efficiency: 10, // ecological efficiency e, % of a level's energy passed to the next level
  pyr: false, // the chosen chain is stacked into its energy pyramid
  chain: 0, // which food chain (see chains())
  mission: "survive",
  won: "",
  guess: "none", // the species the learner expects to disappear; "nobody" = none of them
  done: false, // the season has been run on this meadow
  sp: "chuot",
  from: "ech",
  to: "ran",
});

/** Is there a path a → … → b along the links? */
function reaches(links, a, b) {
  const seen = new Set([a]);
  const todo = [a];
  while (todo.length) {
    const x = todo.pop();
    if (x === b) return true;
    for (const [f, t] of links) if (f === x && !seen.has(t)) seen.add(t), todo.push(t);
  }
  return false;
}

/**
 * Can the arrow from → to be added to `links`? Returns { ok, reason }.
 * Checked in this order: unknown species, self, duplicate, cycle, removed species, diet.
 */
export function check(links, from, to, removed = new Set()) {
  if (!Object.hasOwn(byId, from) || !Object.hasOwn(byId, to)) return { ok: false, reason: "unknown" };
  if (from === to) return { ok: false, reason: "self" };
  if (links.some(([f, t]) => f === from && t === to)) return { ok: false, reason: "duplicate" };
  if (reaches(links, to, from)) return { ok: false, reason: "cycle" };
  if (removed.has(from) || removed.has(to)) return { ok: false, reason: "removed" };
  if (!DIET[to].includes(from)) return { ok: false, reason: "diet" };
  return { ok: true, reason: "" };
}

/** Links from the state string, keeping only those that pass check() in order. */
export function parseLinks(text) {
  const links = [];
  for (const part of String(text ?? "").split(",").slice(0, 64)) {
    const [from, to] = part.split(">");
    if (check(links, from, to).ok) links.push([from, to]);
  }
  return links;
}
export const linksText = links => links.map(([f, t]) => `${f}>${t}`).join(",");

const idSet = (text, known) => new Set(String(text ?? "").split(",").filter(id => known.includes(id)));
/** Removed species from the state string: known ids only, no repeats. */
export const parseRemoved = text => idSet(text, IDS);
export const removedText = set => IDS.filter(id => set.has(id)).join(",");
export const parseWon = text => idSet(text, MISSION_IDS);

const percent = v => Math.min(100, Math.max(0, Math.round(Number(v))));
/** Species standing in the meadow, id → [across, near] in percent. Unknown ids, repeats and bad numbers are dropped. */
export function parseField(text) {
  const field = new Map();
  for (const part of String(text ?? "").split(",").slice(0, 64)) {
    const [id, u, v] = part.split(":");
    if (!Object.hasOwn(byId, id) || field.has(id)) continue;
    const at = [percent(u), percent(v)];
    field.set(id, at.every(Number.isFinite) ? at : [...HOME[id]]);
  }
  return field;
}
export const fieldText = field => [...field].map(([id, [u, v]]) => `${id}:${percent(u)}:${percent(v)}`).join(",");

/** The meadow as it is wired now, and who can live in it. */
export function web(s) {
  const field = parseField(s.field);
  const links = parseLinks(s.links).filter(([f, t]) => field.has(f) && field.has(t));
  const removed = new Set([...parseRemoved(s.removed)].filter(id => field.has(id)));
  const present = new Set(IDS.filter(id => field.has(id) && !removed.has(id)));
  const foods = id => links.filter(([, t]) => t === id).map(([f]) => f);
  // A consumer cannot live when every one of its foods is gone; this repeats until nothing changes.
  // Decomposers break down the remains of any organism, so they last as long as something else lives.
  const dead = new Set(IDS.filter(id => !present.has(id)));
  const collapsed = new Set();
  for (let changed = true; changed; ) {
    changed = false;
    for (const id of present) {
      if (dead.has(id) || byId[id].role === "producer") continue;
      const eats = byId[id].role === "decomposer" ? IDS.filter(x => x !== id) : foods(id);
      if (eats.every(f => dead.has(f))) dead.add(id), collapsed.add(id), (changed = true);
    }
  }
  const alive = id => !dead.has(id);
  const steps = levelSets(links, alive);
  // longest chain that reaches each species, and the longest of all
  const level = Object.fromEntries(IDS.map(id => [id, steps[id].at(-1) ?? null]));
  const levels = Math.max(0, ...IDS.map(id => level[id] ?? 0));
  return { field, links, removed, present, collapsed, dead, alive, foods, steps, level, levels };
}

/**
 * Trophic levels of every species, sorted: its positions in all the food chains that reach it from a
 * producer (level 1). One species can hold different levels in different chains; decomposers hold none.
 */
export function levelSets(links, alive = () => true) {
  const memo = {};
  const of = id => {
    if (memo[id]) return memo[id];
    memo[id] = [];
    const out = new Set();
    if (alive(id) && byId[id].role === "producer") out.add(1);
    else if (alive(id) && byId[id].role === "consumer") {
      for (const [f, t] of links) if (t === id) for (const l of of(f)) out.add(l + 1);
    }
    return (memo[id] = [...out].sort((a, b) => a - b));
  };
  return Object.fromEntries(IDS.map(id => [id, of(id)]));
}

/** Every complete food chain of the living web: producer first, up to an animal nobody here eats. Longest first. */
export function chains(w) {
  const out = [];
  const walk = path => {
    const next = w.links.filter(([f, t]) => f === path.at(-1) && t !== "vikhuan" && w.alive(t)).map(([, t]) => t);
    if (!next.length && path.length > 1) out.push(path);
    for (const t of next) walk([...path, t]);
  };
  for (const id of IDS) if (byId[id].role === "producer" && w.alive(id)) walk([id]);
  return out.sort((a, b) => b.length - a.length || IDS.indexOf(a[1]) - IDS.indexOf(b[1]) || IDS.indexOf(a.at(-2)) - IDS.indexOf(b.at(-2)));
}
/** The chain the learner is looking at: [chain, its index, how many there are]. */
export function chosenChain(s, w = web(s)) {
  const all = chains(w);
  const k = all.length && Number.isInteger(s.chain) ? ((s.chain % all.length) + all.length) % all.length : 0;
  return [all[k] ?? [], k, all.length];
}

/** Energy at trophic level `k` (1 = producers): E₀·eᵏ⁻¹ in kJ, with e in percent. */
export const energyAt = (k, efficiency) => E0 * (efficiency / 100) ** (k - 1);
/** Energy of every level 1 … levels. */
export const pyramid = (levels, efficiency) => Array.from({ length: levels }, (_, i) => energyAt(i + 1, efficiency));

// ---------- building ----------
/** Any change to the meadow takes it back to the start of a season, with everybody there again. */
export function rewind(s) {
  s.done = false;
  s.guess = "none";
}

/** Put a species in the meadow (or back in, with its old arrows), or move it. */
export function place(s, id, at = HOME[id]) {
  if (!Object.hasOwn(byId, id)) return false;
  const field = parseField(s.field);
  const removed = parseRemoved(s.removed);
  const isNew = !field.has(id) || removed.has(id);
  field.set(id, at);
  removed.delete(id);
  s.field = fieldText(field);
  s.removed = removedText(removed);
  if (isNew) rewind(s);
  return isNew;
}

/**
 * Take a species out. With arrows it leaves a gap: the arrows are remembered ("removed").
 * Without arrows it simply goes back to the shelf ("unplaced").
 */
export function take(s, id) {
  const w = web(s);
  if (!w.present.has(id)) return "";
  rewind(s);
  if (w.links.some(l => l.includes(id))) {
    s.removed = removedText(new Set([...w.removed, id]));
    return "removed";
  }
  w.field.delete(id);
  s.field = fieldText(w.field);
  return "unplaced";
}

/** Add an arrow to the state if it is allowed. Returns check()'s verdict, or reason "absent". */
export function addLink(s, from, to) {
  const w = web(s);
  const verdict = check(w.links, from, to, w.removed);
  if (verdict.ok && !(w.field.has(from) && w.field.has(to))) return { ok: false, reason: "absent" };
  if (verdict.ok) {
    s.links = linksText([...w.links, [from, to]]);
    rewind(s);
  }
  return verdict;
}

export function removeLink(s, from, to) {
  const links = parseLinks(s.links);
  const kept = links.filter(([f, t]) => !(f === from && t === to));
  s.links = linksText(kept);
  if (kept.length === links.length) return false;
  rewind(s);
  return true;
}
export const hasLink = (s, from, to) => web(s).links.some(([f, t]) => f === from && t === to);

/** Remove a species; returns how many others collapse because of it. */
export function removeSpecies(s, id) {
  const before = web(s).dead.size;
  if (take(s, id) === "") return 0;
  return Math.max(0, web(s).dead.size - before - 1);
}

/** The arrow is drawn the wrong way round: the learner pointed from the eater to the eaten. */
export const isBackwards = (from, to) => from !== to && !!DIET[from]?.includes(to);

const HABIT = {
  chauchau: "Châu chấu chỉ gặm cỏ và lá.",
  tho: "Thỏ chỉ ăn thực vật.",
  chuot: "Chuột ở đây ăn hạt cỏ và châu chấu.",
  ech: "Ếch ở đây bắt châu chấu.",
  ran: "Rắn ở đây săn ếch và chuột.",
  cu: "Cú ở đây săn chuột, rắn và thỏ.",
};
/** What one species does in this meadow. A species may hold several levels, one per food chain. */
export function about(w, id) {
  const hunters = w.links.filter(([f, t]) => f === id && t !== "vikhuan").map(([, t]) => t);
  const eaten = hunters.length ? ` Bị ăn bởi: ${list(hunters)}.` : "";
  if (id === "co") return `Cỏ là sinh vật sản xuất, bậc dinh dưỡng 1: tự tạo chất hữu cơ nhờ ánh sáng.${eaten}`;
  if (id === "vikhuan") return "Vi khuẩn phân giải xác, chất thải của mọi loài thành chất khoáng cho cỏ. Chúng không xếp bậc trong tháp.";
  const foods = w.foods(id);
  const steps = levelSets(w.links)[id];
  const level = steps.length > 1 ? ` Đứng ở bậc ${steps.join(" hoặc ")}, tùy chuỗi thức ăn.` : steps.length ? ` Bậc dinh dưỡng ${steps[0]}.` : "";
  return `${byId[id].name} ${foods.length ? `ăn: ${list(foods)}.` : "chưa có thức ăn."}${eaten}${level}`;
}

/** Why an arrow was refused, in a pupil's words. */
export function whyNot(reason, from, to) {
  if (reason === "self") return "Không thể nối một loài với chính nó.";
  if (reason === "duplicate") return "Mũi tên này đã có rồi.";
  if (reason === "unknown") return "Loài này không có trong đồng cỏ.";
  if (reason === "removed" || reason === "absent") return "Hãy thả cả hai loài vào đồng cỏ trước khi nối.";
  if (from === "vikhuan" && to === "co") return "Vi khuẩn chỉ trả chất khoáng cho cỏ, không trả năng lượng. Cỏ lấy năng lượng từ ánh sáng mặt trời.";
  if (from === "vikhuan") return `Ngược chiều! Vi khuẩn nhận năng lượng từ xác và chất thải của ${lower(to)}: kéo từ ${lower(to)} xuống vi khuẩn.`;
  if (isBackwards(from, to)) return `Ngược chiều! ${byId[from].name} ăn ${lower(to)}, nên năng lượng đi từ ${lower(to)} sang ${lower(from)}.`;
  if (byId[to].role === "producer") return `Cỏ không ăn ${lower(from)}: cỏ là sinh vật sản xuất, tự tạo chất hữu cơ nhờ ánh sáng.`;
  return `Trong đồng cỏ này, ${lower(to)} không ăn ${lower(from)}. ${HABIT[to]}`;
}

// ---------- one season ----------
// Who disappears follows the web exactly (web().collapsed). How the others change is an illustration:
// every present species starts at amount 1, a full web stays at 1, and only the direction of each
// change (more prey → more hunters, more hunters → less prey) is meant to be right.
export const SEASON = 10; // seconds of animation
const RATE = { food: 3, hunt: 0.9, soil: 0.22, self: 1.4, all: 0.9, starve: 1.6 };
const HALF = 0.3;
const LOW = 0.35, HIGH = 1.8; // a species that can live never leaves this band
export const UP = 1.07, DOWN = 0.93;
const feed = F => (F * (1 + HALF)) / (F + HALF); // hunters eat less when food is scarce, but not in proportion

export function startSeason(s) {
  const w = web(s);
  const eats = Object.fromEntries(IDS.map(id => [id, []]));
  const eatenBy = Object.fromEntries(IDS.map(id => [id, []]));
  for (const [f, t] of w.links) if (t !== "vikhuan") eats[t].push(f), eatenBy[f].push(t);
  return { w, eats, eatenBy, t: 0, n: Object.fromEntries(IDS.map(id => [id, w.present.has(id) ? 1 : 0])) };
}

/** What pushes the amount of `id` up (+) or down (−): its food, its hunters, the soil. */
export function pushes(run, id) {
  const { n, eats, eatenBy, w } = run;
  const mean = eats[id].length ? eats[id].reduce((sum, f) => sum + n[f], 0) / eats[id].length : 0;
  let now = 0, normal = 0;
  for (const hunter of eatenBy[id]) {
    const prey = eats[hunter];
    normal += 1 / prey.length;
    const stock = prey.reduce((sum, f) => sum + n[f], 0);
    // a hunter spreads its meals over the prey that are left, so losing one prey puts more on the others
    if (stock > 1e-6) now += (n[hunter] * feed(stock / prey.length)) / stock;
  }
  return {
    mean,
    food: byId[id].role === "consumer" ? RATE.food * (feed(mean) - 1) : 0,
    hunt: normal ? RATE.hunt * (1 - Math.min(3, now / normal)) : 0,
    soil: byId[id].role === "producer" && !w.present.has("vikhuan") ? -RATE.soil : 0,
  };
}

/** Advance the season. Returns true on the step that ends it. */
export function stepSeason(run, dt) {
  if (run.t >= SEASON) return false;
  const next = {};
  for (const id of IDS) {
    const n = run.n[id];
    if (!n) { next[id] = 0; continue; }
    const p = pushes(run, id);
    if (run.w.collapsed.has(id)) {
      const left = byId[id].role === "decomposer" ? Math.min(1, IDS.reduce((sum, x) => sum + (x === id ? 0 : run.n[x]), 0)) : p.mean;
      next[id] = n * (1 - dt * RATE.starve * (1 - feed(Math.min(1, left))));
      if (next[id] < 0.03) next[id] = 0;
    } else if (byId[id].role === "decomposer") next[id] = n;
    else next[id] = Math.min(HIGH, Math.max(LOW, n + dt * RATE.all * n * (p.food + p.hunt + p.soil + RATE.self * (1 - n))));
  }
  run.n = next;
  run.t += dt;
  return run.t >= SEASON;
}

/** The whole season at once, for a state restored after its season. */
export function wholeSeason(s) {
  const run = startSeason(s);
  while (!stepSeason(run, 1 / 120));
  return run;
}

/**
 * What became of each present species: change = lost | up | down | same, and the main cause:
 * unlinked (no arrow brings it food), starved, remains (nothing left to break down),
 * food, hunt (hunters) or soil (no decomposers).
 */
export function outcomes(run) {
  const { w, n } = run;
  return IDS.filter(id => w.present.has(id)).map(id => {
    if (w.collapsed.has(id)) {
      const cause = byId[id].role === "decomposer" ? "remains" : w.foods(id).length ? "starved" : "unlinked";
      return { id, n: 0, change: "lost", cause };
    }
    const change = n[id] > UP ? "up" : n[id] < DOWN ? "down" : "same";
    const p = pushes(run, id);
    const sign = change === "up" ? 1 : -1;
    const cause = change === "same" ? "" : ["food", "hunt", "soil"].reduce((a, b) => (p[b] * sign > p[a] * sign ? b : a));
    return { id, n: n[id], change, cause };
  });
}

const CAUSE = {
  up: { hunt: "ít bị ăn hơn", food: "có nhiều thức ăn hơn" },
  down: { soil: "thiếu chất khoáng từ xác đã phân giải", food: "thức ăn ít đi", hunt: "bị ăn nhiều hơn" },
  lost: { unlinked: "không có mũi tên thức ăn nào đi tới", starved: "hết thức ăn", remains: "không còn xác để phân giải" },
};
const VERB = { up: "đông lên", down: "ít đi", lost: "biến mất" };
const list = ids => ids.map(lower).join(", ");
const cap = text => text.charAt(0).toUpperCase() + text.slice(1);

/** What happened, as short clauses, the most important first. */
export function clauses(out) {
  const text = [];
  for (const change of ["lost", "up", "down"]) {
    for (const cause of Object.keys(CAUSE[change])) {
      const ids = out.filter(o => o.change === change && o.cause === cause).map(o => o.id);
      const animals = ids.filter(id => id !== "co");
      const who = animals.length > 3 ? `${animals.length} loài` : list(animals);
      if (animals.length) text.push(`${who} ${VERB[change]} vì ${CAUSE[change][cause]}`);
      if (ids.includes("co")) text.push(`cỏ ${change === "up" ? "mọc dày lên" : "thưa đi"} vì ${CAUSE[change][cause]}`);
    }
  }
  return text;
}

/** One sentence for the scene: the result of the season. */
export function story(run) {
  const { w } = run;
  const out = outcomes(run);
  const lost = out.filter(o => o.change === "lost");
  const said = clauses(out);
  if (!w.present.size) return "Đồng cỏ trống trơn, chưa có gì để xem.";
  if (!w.present.has("co")) return lost.length ? "Không có cỏ, tất cả đều biến mất: chuỗi thức ăn nào cũng bắt đầu từ sinh vật sản xuất." : "Đồng cỏ chưa có cỏ.";
  const gone = w.removed.size ? `Vắng ${list([...w.removed])}: ` : "";
  if (!lost.length && !gone) {
    return `Cả ${w.present.size} loài đều sống qua mùa!${said.length ? ` Nhưng ${said[0]}.` : " Loài nào cũng có thức ăn."}`;
  }
  return gone ? gone + (said.slice(0, 2).join("; ") || "các loài khác vẫn gần như cũ") + "." : `${cap(said[0])}.`;
}

/** An arrow that would have saved a lost animal, if its other prey stands in the meadow and lives. */
export function rescue(w) {
  for (const id of w.collapsed) {
    if (byId[id].role !== "consumer") continue;
    const from = DIET[id].find(f => w.alive(f) && !w.links.some(([a, b]) => a === f && b === id));
    if (from) return [from, id];
  }
  return null;
}

// ---------- guess and missions ----------
export const guessRight = (s, w = web(s)) => (s.guess === "nobody" ? w.collapsed.size === 0 : w.collapsed.has(s.guess));

/** Conditions of the missions. The first three also need the season to have been run. */
export function missionMet(s, id) {
  const w = web(s);
  if (id === "survive") return s.done && w.removed.size === 0 && w.present.size >= 6 && w.present.has("vikhuan") && w.collapsed.size === 0;
  if (id === "resist") return s.done && w.removed.has("ech") && w.links.some(([f, t]) => f === "ech" && t === "ran") && w.alive("ran");
  if (id === "domino") {
    if (!s.done || w.removed.size !== 1) return false;
    const whole = web({ ...s, removed: "" });
    return [...w.collapsed].filter(x => whole.alive(x)).length >= 4;
  }
  if (id === "tower") return s.pyr && chosenChain(s, w)[0].length === 5;
  return false;
}
export const nextMission = won => MISSION_IDS.find(id => !won.has(id)) ?? MISSION_IDS.at(-1);

/** Text that identifies a meadow (not where its animals stand): the same meadow gives the same season. */
export function signature(s) {
  const w = web(s);
  return [[...w.present].sort(), [...w.removed].sort(), linksText(w.links).split(",").sort()].join("|");
}

/** State from the host is untrusted: keep only what makes a possible meadow. */
export function sanitize(incoming, base) {
  const out = {};
  const inc = Object(incoming);
  const text = (key, make) => typeof inc[key] === "string" && (out[key] = make(inc[key].slice(0, 2000)));
  text("field", t => fieldText(parseField(t)));
  const field = parseField(out.field ?? base.field);
  const here = ([f, t]) => field.has(f) && field.has(t);
  out.links = linksText(parseLinks(typeof inc.links === "string" ? inc.links.slice(0, 2000) : base.links).filter(here));
  text("removed", t => removedText(new Set([...parseRemoved(t)].filter(id => field.has(id)))));
  text("won", t => [...parseWon(t)].join(","));
  text("mission", t => (MISSION_IDS.includes(t) ? t : base.mission));
  text("guess", t => (t === "nobody" || IDS.includes(t) ? t : "none"));
  for (const key of ["sp", "from", "to"]) text(key, t => (IDS.includes(t) ? t : base[key]));
  for (const key of ["pyr", "done"]) if (typeof inc[key] === "boolean") out[key] = inc[key];
  const [lo, hi] = RANGE.efficiency;
  if (Number.isFinite(inc.efficiency)) out.efficiency = Math.min(hi, Math.max(lo, inc.efficiency));
  if (Number.isInteger(inc.chain)) out.chain = Math.min(99, Math.max(0, inc.chain));
  return out;
}
