// Friction between two touching surfaces, met on a moving day with a crew of water buffaloes.
// Six jobs share one set of rules:
//   at rest     friction is exactly as large as whatever tries to make the surfaces slide, up to μn·N;
//   sliding     it is μt·N, whatever the contact area and the speed; on round rollers it is μl·N.
// N = P = 10·m on a level floor (g taken as 10 N/kg, as in the grade 6 textbook).
// Forces along the floor are signed: + to the right. The load is only ever pulled to the right.

// Coefficients for a dry wooden chest, typical classroom values (rounded, for illustration):
// μn static, μt sliding, μl rolling (chest on round rollers).
export const SURFACES = {
  kinh: { name: "Mặt kính", mid: "mặt kính", muS: 0.25, muK: 0.2, muR: 0.005 },
  go: { name: "Sàn gỗ", mid: "sàn gỗ", muS: 0.45, muK: 0.35, muR: 0.01 },
  tham: { name: "Thảm", mid: "thảm", muS: 0.6, muK: 0.5, muR: 0.04 },
  giay: { name: "Giấy nhám", mid: "giấy nhám", muS: 0.8, muK: 0.65, muR: 0.03 },
};
export const ROUGHNESS = ["kinh", "go", "tham", "giay"]; // smallest to largest sliding friction
export const SUPPORTS = { wide: "Đặt nằm (mặt rộng)", narrow: "Dựng đứng (mặt hẹp)", rollers: "Kê trên con lăn" };
export const G = 10; // N/kg
export const CHEST = 20; // kg
export const STATUE = 200; // kg
export const TRAU = 600; // N, the most the big buffalo can pull
export const NGHE = 120; // N, the most the calf can pull
export const WALK = { slow: 0.15, fast: 0.45 }; // m/s
export const GENTLE = 80; // N, the most he pulls in the first part, so that the chest stays put
export const START_PULL = 30; // N, what the balance shows when the sim opens
export const FULL = 0.7; // m, how far the spring is stretched at the end of its scale
export const LOGS = 3;
export const MASS = { min: 10, max: 60, step: 10 };
export const LETTERS = ["a", "b", "c"];

const EPS = 1e-6;
export const num = (n, digits = 1) => (Math.abs(n) < 1e-9 ? 0 : n).toLocaleString("vi-VN", { maximumFractionDigits: digits }).replace("-", "−");
export const newton = n => `${num(n)} N`;

export const normal = s => s.mass * G;

/** Largest pull the load can take without moving (N). On rollers it rolls as soon as rolling friction is beaten. */
export const maxStatic = s => (s.support === "rollers" ? SURFACES[s.surface].muR : SURFACES[s.surface].muS) * normal(s);

/** Friction while moving (N): sliding μt·N, or rolling μl·N on rollers. Contact area and speed do not enter. */
export const moving = s => (s.support === "rollers" ? SURFACES[s.surface].muR : SURFACES[s.surface].muK) * normal(s);

/** Friction for a given pull F on a load at rest: static friction matches F up to the limit. */
export function frictionFor(s, F) {
  const limit = maxStatic(s);
  return F <= limit + EPS ? { force: F, kind: "static", slides: false } : { force: moving(s), kind: s.support === "rollers" ? "rolling" : "sliding", slides: true };
}

// ---------- the jobs ----------
const chest = newton(CHEST * G * SURFACES.go.muK);
const chestMax = newton(CHEST * G * SURFACES.go.muS);
export const JOBS = {
  pull: { n: 1, grade: "Lớp 6", name: "Kéo mãi không đi", parts: 2 },
  roll: { n: 2, grade: "Lớp 6", name: "Con nghê đá", parts: 1 },
  friend: { n: 3, grade: "Lớp 6", name: "Bạn hay thù?", parts: 5 },
  tyre: { n: 4, grade: "Lớp 6", name: "Lốp mòn ngày mưa", parts: 2 },
  rumour: { n: 5, grade: "Lớp 10", name: "Ba lời đồn", parts: 4 },
  draw: { n: 6, grade: "Lớp 10", name: "Vẽ lực", parts: 5 },
  free: { n: 0, grade: "Lớp 6, 10", name: "Kho thử", parts: 1 },
};
export const JOB_IDS = Object.keys(JOBS).filter(id => id !== "free");
export const TOKENS = JOB_IDS.flatMap(id => Array.from({ length: JOBS[id].parts }, (_, i) => `${JOBS[id].n}.${i + 1}`));
export const token = s => `${JOBS[s.job].n}.${s.part}`;
export const isDone = (s, t = token(s)) => s.done.split(" ").includes(t);

/** Questions to answer before anything is shown. `win` is what the finished job says to each answer. */
export const QUESTIONS = {
  "1.1": {
    ask: `Trâu kéo ${START_PULL} N, rương vẫn đứng yên. Lúc này lực ma sát bằng bao nhiêu?`,
    options: ["0 N", `Đúng ${START_PULL} N`, `Hơn ${START_PULL} N`], right: "b",
    task: "Kéo vòng dây sang trái, sang phải. Thử 3 lực kéo khác nhau.",
    win: {
      a: "Đứng yên vẫn có ma sát! Kéo bao nhiêu, lực ma sát nghỉ giữ lại đúng bấy nhiêu.",
      b: "Đúng! Kéo bao nhiêu, lực ma sát nghỉ giữ lại đúng bấy nhiêu.",
      c: "Nếu ma sát lớn hơn lực kéo thì rương đã tự chạy lùi. Nó chỉ bằng đúng lực kéo.",
    },
  },
  "1.2": {
    ask: "Kéo mạnh dần cho tới khi rương trượt. Lúc rương trượt, lực ma sát thế nào?",
    options: ["Tăng tiếp", "Giữ nguyên", "Tụt xuống"], right: "c",
    task: "Kéo vòng dây sang phải, mạnh dần, tới khi rương trượt đều.",
    win: {
      a: `Không tăng mãi: ma sát nghỉ chỉ tới ${chestMax}. Rương trượt rồi, ma sát trượt còn ${chest}.`,
      b: `Không giữ được ${chestMax}: rương trượt rồi, ma sát trượt chỉ còn ${chest}.`,
      c: `Đúng! Ma sát nghỉ chỉ tới ${chestMax}. Rương trượt rồi, ma sát trượt còn ${chest}.`,
    },
  },
  "2.1": {
    ask: `Con nghê đá ${STATUE} kg: kéo hết sức ${TRAU} N vẫn nằm lì. Kê lên con lăn, kéo đều cần chừng mấy niutơn?`,
    options: ["20 N", "350 N", "700 N"], right: "a",
    task: `Luồn cả ${LOGS} con lăn xuống dưới bệ rồi kéo thử.`,
    win: {
      a: "Đúng! Lăn đều chỉ cần 20 N. Không có con lăn thì hơn 900 N mới nhúc nhích.",
      b: "Còn nhẹ hơn thế nhiều: 20 N! Không có con lăn thì hơn 900 N mới nhúc nhích.",
      c: "Nặng như cũ mà kéo chỉ 20 N! Vật lăn bị cản ít hơn vật trượt rất nhiều.",
    },
  },
  "3.2": {
    ask: "Trâu đạp chân để bước tới trước. Lực ma sát của mặt đường lên bàn chân hướng về đâu?",
    options: ["Phía trước", "Phía sau", "Không có"], right: "a",
    task: "Cho Trâu bước thử trên đường dính dầu, rồi trên đường khô.",
    win: {
      a: "Đúng! Chân chực trượt ra sau, ma sát chống lại nên hướng tới trước: nó đẩy Trâu đi.",
      b: "Ngược lại! Chân chực trượt ra sau, nên ma sát hướng tới trước. Ma sát đẩy Trâu đi.",
      c: "Có chứ! Mất ma sát thì chạy tại chỗ. Ma sát hướng tới trước và đẩy Trâu đi.",
    },
  },
  "4.1": {
    ask: "Trời khô, xe trượt 7,7 m thì dừng. Nay đường ướt, lốp mòn nhẵn, vẫn 40 km/h. Xe dừng ở đâu?",
    options: ["Vẫn 7,7 m", "Xa hơn, còn kịp", "Quá đàn vịt"], right: "c",
    task: "Bấm chân phanh cho xe chạy và phanh tại vạch.",
    win: {
      a: "Không! Lốp nhẵn không có rãnh thoát nước, ma sát giảm mạnh: xe trượt tới 24,7 m.",
      b: "Không kịp! Nước lót dưới lốp nhẵn, ma sát giảm mạnh: xe trượt tới 24,7 m.",
      c: "Đúng! Lốp nhẵn không thoát được nước, ma sát giảm mạnh: xe trượt tới 24,7 m.",
    },
  },
  "5.1": {
    ask: "Đặt nằm (mặt rộng) hay dựng đứng (mặt hẹp): lực ma sát trượt bên nào lớn hơn?",
    options: ["Mặt rộng", "Bằng nhau", "Mặt hẹp"], right: "b",
    task: "Kéo trượt đều cả hai kiểu. Chạm vào rương để lật.",
    win: {
      a: `Lời đồn sai: cả hai đều ${chest}. Mặt rộng chạm nhiều chỗ hơn, nhưng mỗi chỗ bị ép nhẹ hơn.`,
      b: `Đúng, đều ${chest}! Mặt rộng chạm nhiều chỗ hơn, nhưng mỗi chỗ bị ép nhẹ hơn.`,
      c: `Lời đồn sai: cả hai đều ${chest}. Mặt hẹp bị ép mạnh hơn, nhưng chạm ít chỗ hơn.`,
    },
  },
  "5.2": {
    ask: "Kéo rương trượt đều nhanh gấp 3 thì lực ma sát trượt thế nào?",
    options: ["Lớn gấp 3", "Nhỏ đi", "Không đổi"], right: "c",
    task: "Kéo trượt đều cả hai lần: bước chậm và bước nhanh.",
    win: {
      a: `Lời đồn sai: chậm hay nhanh đều ${chest}. Lúc lấy đà lực kế chỉ nhiều hơn, vì còn phải tăng tốc.`,
      b: `Lời đồn sai: chậm hay nhanh đều ${chest}, miễn là tốc độ không quá lớn.`,
      c: `Đúng, đều ${chest}! Với tốc độ không quá lớn, ma sát trượt gần như không đổi.`,
    },
  },
  "5.3": {
    ask: "Chồng thêm một rương giống hệt, nặng gấp đôi. Lực ma sát trượt thế nào?",
    options: ["Gấp đôi", "Không đổi", "Nhỏ đi"], right: "a",
    task: "Kéo trượt đều cả hai lần: một rương và hai rương.",
    win: {
      a: "Đúng! Áp lực N gấp đôi thì ma sát trượt gấp đôi: 70 : 200 = 140 : 400 = 0,35. Đó là hệ số μt.",
      b: "Có đổi: 70 N thành 140 N. Chia cho áp lực N thì luôn ra 0,35. Đó là hệ số ma sát trượt μt.",
      c: "Nặng hơn thì khó trượt hơn: 70 N thành 140 N. Chia cho áp lực N đều ra 0,35. Đó là hệ số μt.",
    },
  },
};
export const question = s => QUESTIONS[token(s)] ?? null;
export const asking = s => !!question(s) && s.guess === "none";
export const guessRight = s => (question(s) ? s.guess === question(s).right : true);

// ---------- the balance and its load ----------
const rig = (surface, support, mass, scale, more) => ({ surface, support, mass, scale, max: scale, walk: 0.2, ...more });
const SCALES = [120, 300, 600];

/** Loads for "predict the reading": the friction can be worked out from μt and N. */
export const CASES = [
  { surface: "go", mass: 60 },
  { surface: "tham", mass: 40 },
  { surface: "kinh", mass: 60 },
  { surface: "giay", mass: 20 },
];

/** What stands on the floor and what pulls it, from the state; null for jobs without a balance. */
export function rigOf(s) {
  if (s.job === "pull") return rig("go", "wide", CHEST, 120, s.part === 1 ? { max: GENTLE } : {}); // part 1 keeps the slip for part 2
  if (s.job === "roll") return s.logs === LOGS ? rig("go", "rollers", STATUE, 1000, { max: NGHE }) : rig("go", "wide", STATUE, 1000, { max: TRAU });
  if (s.job === "rumour") {
    const b = s.side === "b";
    if (s.part === 1) return rig("go", b ? "narrow" : "wide", CHEST, 300);
    if (s.part === 2) return rig("go", "wide", CHEST, 300, { walk: b ? WALK.fast : WALK.slow });
    if (s.part === 3) return rig("go", "wide", b ? 2 * CHEST : CHEST, 300);
    const c = CASES[s.caseNo - 1];
    return rig(c.surface, "wide", c.mass, 300);
  }
  if (s.job === "free") {
    const r = rig(s.surface, s.support, s.mass, 0, { walk: WALK[s.pace] });
    r.scale = r.max = SCALES.find(x => x >= 1.2 * maxStatic(r));
    return r;
  }
  return null;
}
export const stiffness = r => r.scale / FULL; // N/m
export const pullStep = r => (r.scale > 600 ? 10 : r.scale > 120 ? 5 : 1); // N, how finely the pull can be set

/** The load at rest with the balance already showing `pull` (a pull it can take). */
export const newBody = (r, pull = 0) => {
  const F = pull <= maxStatic(r) ? Math.max(0, pull) : 0;
  return { x: 0, v: 0, a: 0, stretch: F / stiffness(r), F, f: F, sliding: false, steady: 0 };
};

/**
 * One time step. `want` is the pull asked for (N). Between hand and load is a real spring: F = k·stretch.
 * At rest the hand stretches it towards `want`; once the load slides the hand walks on steadily at r.walk, and
 * the spring settles where F = friction. The balance is damped while its spring shortens, so it settles without
 * swinging. Returns "slip", "stop" or "".
 */
export function stepRig(b, r, want, dt) {
  const k = stiffness(r);
  const goal = Math.min(Math.max(want, 0), r.max) / k;
  const limit = maxStatic(r);
  let said = "";
  if (!b.sliding) {
    const gap = goal - b.stretch;
    b.stretch = Math.abs(gap) < 1e-5 ? goal : b.stretch + Math.min(Math.max(gap / 0.07, -1.6), 0.32) * dt;
    b.F = Math.abs(goal - b.stretch) < EPS ? Math.min(Math.max(want, 0), r.max) : k * b.stretch;
    if (b.F <= limit + EPS) {
      Object.assign(b, { f: b.F, v: 0, a: 0, steady: 0 });
      return said;
    }
    b.sliding = true;
    said = "slip";
  }
  const hand = Math.min(r.walk, b.v + Math.min(Math.max((goal - b.stretch) / 0.1, -1.6), 0.03)); // never runs ahead of the load
  const damping = 2 * Math.sqrt(k * r.mass);
  b.F = Math.max(0, k * b.stretch - damping * Math.max(0, b.v - Math.max(0, hand)));
  b.f = moving(r);
  b.a = (b.F - b.f) / r.mass;
  b.v += b.a * dt;
  if (b.v <= 0) {
    b.v = 0;
    if (k * b.stretch <= limit + EPS) {
      b.F = k * b.stretch;
      Object.assign(b, { f: b.F, a: 0, sliding: false, steady: 0 });
      return "stop";
    }
  }
  b.x += b.v * dt;
  b.stretch = Math.max(0, b.stretch + (hand - b.v) * dt);
  // steady: the balance and the friction agree in every digit shown, and stay so
  b.steady = hand > 0 && Math.abs(b.F - b.f) < 0.04 && Math.abs(b.v - hand) < 0.02 * hand ? b.steady + dt : 0;
  return said;
}

export const STEADY = 0.4; // s of steady sliding before the reading counts
/** "slack" | "hold" | "edge" | "faster" | "slower" | "steady" */
export function phase(b, r) {
  if (!b.sliding) return b.F === 0 ? "slack" : b.F > maxStatic(r) - 0.05 ? "edge" : "hold";
  if (b.steady > 0) return "steady";
  return b.F > b.f ? "faster" : "slower";
}

/** Pull and friction as printed, one decimal. While they differ they are never printed as the same number. */
export function reading(b, r) {
  const F = Math.round(b.F * 10) / 10;
  const f = Math.round(b.f * 10) / 10;
  if (!b.sliding || b.steady > 0) return { F: f, f };
  return { F: F === f ? Math.round((f + (b.F > b.f ? 0.1 : -0.1)) * 10) / 10 : F, f };
}

const loadName = s => (s.job === "roll" ? "nghê" : "rương");
const cap = t => t[0].toUpperCase() + t.slice(1);
/** What the load does right now and what that says about friction, in one sentence. */
export function status(s, b) {
  const r = rigOf(s);
  const it = loadName(s);
  const rolls = r.support === "rollers";
  return {
    slack: `Không ai kéo, ${it} không chực trượt: không có lực ma sát.`,
    hold: `${cap(it)} đứng yên: ma sát nghỉ ${newton(b.f)}, bằng đúng lực kéo.`,
    edge: `${cap(it)} sắp ${rolls ? "lăn" : "trượt"}: ma sát đã tới mức lớn nhất.`,
    faster: `${cap(it)} đang nhanh lên: lực kéo lớn hơn ma sát.`,
    slower: `${cap(it)} đang chậm lại: lực kéo nhỏ hơn ma sát.`,
    steady: `${cap(it)} ${rolls ? "lăn" : "trượt"} đều: lực kế chỉ đúng bằng ma sát.`,
  }[phase(b, r)];
}

// ---------- pull harder and harder ----------
const NEED = 3; // different pulls
const APART = 10; // N between two pulls that count as different
export const marksOf = s => s.marks.split(" ").filter(Boolean).map(Number);
/** Note a pull the chest has withstood. True when it is a new one, clearly different from the others. */
export function mark(s, F) {
  const list = marksOf(s);
  const n = Math.round(F);
  if (list.length >= NEED || n < 5 || list.some(m => Math.abs(m - n) < APART)) return false;
  s.marks = [...list, n].join(" ");
  return true;
}
export const marksLeft = s => NEED - marksOf(s).length;

// ---------- friend or enemy ----------
export const TOOLS = { sand: "Làm nhám", oil: "Tra dầu", roller: "Kê con lăn" };
export const PLACES = {
  1: {
    key: "shoe", name: "Bậc đá ướt", ask: "Bậc đá ướt, đế dép mòn nhẵn. Giúp Trâu bước lên khỏi ngã!", friend: true, right: "sand",
    say: {
      sand: "Đế nhám bám vào đá, Trâu bước lên chắc chắn. Ở đây ma sát là bạn.",
      oil: "Dầu làm đế càng trơn: trượt ngã! Ở đây ta cần thêm ma sát.",
      roller: "Đứng lên con lăn thì lăn mất. Ở đây ta cần thêm ma sát.",
    },
  },
  3: {
    key: "hinge", name: "Bản lề tủ", ask: "Cửa tủ kêu cót két, đẩy mãi không mở. Giúp bản lề quay êm!", friend: false, right: "oil",
    say: {
      sand: "Nhám hơn thì bản lề càng kẹt và mau mòn. Ở đây ma sát là kẻ thù.",
      oil: "Dầu lót giữa hai mặt kim loại, bản lề quay êm. Ở đây ma sát là kẻ thù.",
      roller: "Khe bản lề bé tí, con lăn gỗ không lọt. Thử cách khác nhé.",
    },
  },
  4: {
    key: "brake", name: "Phanh xe đẩy", ask: "Xe đang lao tới hàng gốm, má phanh mòn nhẵn. Giúp xe dừng kịp!", friend: true, right: "sand",
    say: {
      sand: "Má phanh nhám ép vào vành, bánh quay chậm dần rồi dừng. Ma sát là bạn.",
      oil: "Vành dính dầu, má phanh trượt đi: xe không dừng kịp! Ở đây cần ma sát.",
      roller: "Con lăn kẹp giữa má phanh và vành chỉ lăn theo: xe không dừng kịp!",
    },
  },
  5: {
    key: "crate", name: "Thùng hàng nặng", ask: "Thùng nặng nằm lì trên sàn gỗ. Giúp Trâu đẩy nó đi!", friend: false, right: "roller",
    say: {
      sand: "Sàn nhám hơn thì thùng càng khó trượt. Ở đây ma sát là kẻ thù.",
      oil: "Thùng trơn hơn thật, nhưng chân Trâu cũng trượt. Sàn dính dầu dễ ngã lắm!",
      roller: "Thùng lăn đi nhẹ tênh: vật lăn bị cản ít hơn vật trượt. Ở đây ma sát là kẻ thù.",
    },
  },
};
export const place = s => (s.job === "friend" ? PLACES[s.part] ?? null : null);
export const toolFits = s => !!place(s) && s.tool === place(s).right;

// ---------- tyres on a wet road ----------
// Friction coefficient between road and tyre with the wheels locked (sliding): typical values, rounded.
export const GRIP = { dry: { good: 0.8, bald: 0.8 }, wet: { good: 0.5, bald: 0.25 } };
export const DUCKS = 20; // m from the line where the brakes bite
export const SPEED = { min: 20, max: 50, step: 5 }; // km/h
/** Sliding distance with locked wheels: v² / (2·μ·g). */
export const slideLength = (kmh, tyre, road) => (kmh / 3.6) ** 2 / (2 * GRIP[road][tyre] * G);
export const slideTime = (kmh, tyre, road) => kmh / 3.6 / (GRIP[road][tyre] * G);
export const brakeRun = s => {
  const distance = slideLength(s.kmh, s.tyre, s.road);
  return { distance, gap: DUCKS - distance, safe: distance < DUCKS };
};
/** The way that made this run safe in the rain: "tyre" (new tyre), "slow" (old tyre, lower speed) or "". */
export function wayOf(s) {
  if (s.road !== "wet" || !brakeRun(s).safe) return "";
  return s.tyre === "good" ? "tyre" : "slow";
}
/** One sentence about a finished run. */
export function brakeWords(s) {
  const { distance, safe } = brakeRun(s);
  const d = `${num(distance)} m`;
  const tyre = s.tyre === "good" ? "Lốp còn rãnh" : "Lốp mòn";
  if (s.road === "dry") return safe ? `${tyre}, đường khô: trượt ${d} thì dừng. Đường khô bám tốt.` : `${tyre}, đường khô: trượt tới ${d}.`;
  if (safe) return s.tyre === "good" ? `Rãnh lốp dẫn nước ra ngoài, lốp bám được mặt đường: dừng sau ${d}. Kịp!` : `Chạy chậm hơn nên trượt ngắn hơn: ${d}. Kịp!`;
  return s.tyre === "good" ? `Lốp tốt mà chạy ${num(s.kmh)} km/h thì vẫn trượt ${d}. Chậm lại nhé!` : `Nước lót dưới lốp nhẵn, xe trượt tới ${d}. Đàn vịt bay tán loạn!`;
}

// ---------- draw the forces ----------
export const BOX = { mass: 10, surface: "tham", support: "wide" }; // P = 100 N, friction at most 60 N, sliding 50 N
export const DRAW = { fMax: 90, nMax: 150, step: 10 }; // N, limits of what can be drawn
// kind: still (nothing pulls), rest (pulled, does not move), slide (friction is sliding friction), ride (carried by a
// cart that speeds up). a is what is really seen, m/s², + to the right.
export const SKETCHES = [
  { kind: "rest", pull: 40, v0: 0, a: 0, ask: "Dây kéo 40 N, rương đứng yên. Vẽ phản lực N và lực ma sát." },
  { kind: "slide", pull: 50, v0: 1.5, a: 0, ask: "Rương trượt đều sang phải, dây kéo 50 N. Vẽ lực ma sát." },
  { kind: "slide", pull: 0, v0: 1.5, a: -5, ask: "Vừa buông dây, rương còn trượt sang phải thêm một chút. Vẽ lực ma sát." },
  { kind: "still", pull: 0, v0: 0, a: 0, ask: "Rương nằm trên sàn, không ai đụng tới. Vẽ lực ma sát (nếu có)." },
  { kind: "ride", pull: 0, v0: 0, a: 3, ask: "Xe chạy nhanh dần sang phải (3 m/s²), rương nằm yên trên xe. Vẽ lực ma sát." },
];
export const sketch = s => SKETCHES[s.part - 1];
/** The friction force really acting on the box in sketch k (N, + to the right). */
export function trueFriction(k) {
  if (k.kind === "slide") return -moving(BOX);
  if (k.kind === "ride") return BOX.mass * k.a; // the only force along the floor, so it gives the acceleration
  return -k.pull + 0;
}
export const drawnRight = s => s.drawF === trueFriction(sketch(s)) && s.drawN === normal(BOX);
/** Accelerations the drawn forces would give, m/s² (right and up). */
export const drawnMotion = s => ({ ax: (sketch(s).pull + s.drawF) / BOX.mass, ay: (s.drawN - normal(BOX)) / BOX.mass });

/** What would happen with the forces as drawn, and why it is not what we see. */
export function drawWords(s) {
  const k = sketch(s);
  const f = s.drawF;
  const N = s.drawN;
  const P = normal(BOX);
  if (N > P) return `Vẽ N dài hơn P thì rương bay khỏi sàn!`;
  if (N < P) return N === 0 ? "Còn thiếu phản lực N của sàn: không có N thì rương lún xuống sàn!" : "Vẽ N ngắn hơn P thì rương lún xuống sàn!";
  const net = k.pull + f;
  if (s.part === 1) {
    if (net > 0) return "Vẽ như em thì rương trượt sang phải, nhanh dần. Nhưng nó đang đứng yên.";
    if (net < 0) return "Vẽ như em thì rương tự chạy lùi sang trái. Nhưng nó đang đứng yên.";
    return "Đúng! Đứng yên thì các lực cân bằng: ma sát nghỉ 40 N, ngược chiều lực kéo.";
  }
  if (s.part === 2) {
    if (net > 0) return "Vẽ như em thì rương trượt nhanh dần. Nhưng nó đang trượt đều.";
    if (net < 0) return "Vẽ như em thì rương chậm dần lại. Nhưng nó đang trượt đều.";
    return "Đúng! Trượt đều thì các lực cũng cân bằng: ma sát trượt 50 N, bằng lực kéo.";
  }
  if (s.part === 3) {
    if (f > 0) return "Vẽ như em thì rương trượt sang phải nhanh dần. Nhưng nó đang chậm lại.";
    if (f === 0) return "Không có ma sát thì rương trượt mãi không chậm lại. Nhưng nó đang chậm lại.";
    if (f > -moving(BOX)) return "Đúng chiều, nhưng ngắn quá. Rương đang trượt thì Fms = μt·N = 0,5·100 N.";
    if (f < -moving(BOX)) return "Đúng chiều, nhưng dài quá. Rương đang trượt thì Fms = μt·N = 0,5·100 N.";
    return "Đúng! Buông dây thì hết lực kéo, chỉ còn ma sát trượt 50 N ngược chiều trượt.";
  }
  if (s.part === 4) return f ? `Vẽ như em thì rương tự chạy sang ${f > 0 ? "phải" : "trái"} dù không ai đụng tới!` : "Đúng! Không gì làm rương chực trượt nên không có lực ma sát.";
  if (f < 0) return "Vẽ như em thì rương chạy lùi, rơi khỏi xe. Nhưng nó đang nhanh lên cùng xe.";
  if (f === 0) return "Không có ma sát thì xe chạy còn rương ở lại. Vậy lực nào kéo rương đi theo xe?";
  if (f < trueFriction(k)) return "Đúng chiều! Nhưng rương nhanh lên chậm hơn xe nên bị tuột lại. Fms = m·a.";
  if (f > trueFriction(k)) return "Đúng chiều! Nhưng dài thế thì rương vượt lên trước xe. Fms = m·a.";
  return "Đúng! Ma sát nghỉ 30 N hướng tới trước, chính nó làm rương nhanh lên cùng xe.";
}

// ---------- predict the reading ----------
export const FLAG = { min: 0, max: 300, step: 5 }; // N
export const flagRight = s => Math.abs(s.flag - moving(rigOf(s))) <= FLAG.step;
export function flagWords(s) {
  const r = rigOf(s);
  const F = moving(r);
  const sum = `μt·N = ${num(SURFACES[r.surface].muK, 2)}·${num(normal(r))} = ${newton(F)}`;
  if (s.flag === F) return `Trúng phóc! Fms = ${sum}.`;
  if (flagRight(s)) return `Gần đúng, cờ chỉ lệch ${newton(Math.abs(s.flag - F))}! Fms = ${sum}.`;
  return `Cờ cắm ở ${newton(s.flag)}, lực kế chỉ ${newton(F)}. Tính bằng Fms = ${sum}. Thử sàn khác nhé!`;
}
export function nextCase(s) {
  s.caseNo = (s.caseNo % CASES.length) + 1;
  s.flag = 0;
  s.pull = 0;
  s.seenA = false;
}

/** Note the floor just measured on the free bench: sliding friction only. True when it was the last of the four. */
export function noteFloor(s) {
  const had = s.floors.split(" ").filter(Boolean);
  if (s.job !== "free" || s.support === "rollers" || had.includes(s.surface)) return false;
  s.floors = ROUGHNESS.filter(f => had.includes(f) || f === s.surface).join(" ");
  return had.length === ROUGHNESS.length - 1;
}

// ---------- state ----------
export function initialState() {
  return {
    job: "pull",
    part: 1,
    guess: "none", // none | a | b | c
    done: "", // finished parts, "1.1 1.2 …"
    won: false, // the current part has been finished
    pull: START_PULL, // N, the pull asked for
    marks: "", // pulls the chest has withstood in job 1, "30 45"
    logs: 0, // rollers under the statue
    tool: "none", // last tool tried in job 3
    side: "a", // which of the two set-ups of job 5 stands on the floor
    seenA: false, // … and which have been measured
    seenB: false,
    caseNo: 1, // load to predict in job 5
    flag: 0, // N, predicted reading
    tyre: "bald",
    road: "wet",
    kmh: 40,
    wayTyre: false,
    waySlow: false,
    drawF: 0, // N, + to the right
    drawN: 0, // N, upwards
    surface: "go", // the free bench
    support: "wide",
    mass: CHEST,
    pace: "slow",
    floors: "", // floors measured on the free bench
  };
}

/** Lay out one part of a job, nothing guessed and nothing measured. What was finished stays finished. */
export function startPart(s, job, part = 1) {
  const id = typeof job === "string" && Object.hasOwn(JOBS, job) ? job : "pull";
  const { done, surface, support, mass, pace, floors, drawN } = s;
  Object.assign(s, initialState(), { done, surface, support, mass, pace, floors, job: id });
  s.part = Number.isInteger(part) ? Math.min(Math.max(part, 1), JOBS[id].parts) : 1;
  if (id !== "pull") s.pull = 0;
  else if (s.part === 2) s.pull = 60;
  if (id === "draw" && s.part > 1) s.drawN = drawN === normal(BOX) ? drawN : 0; // drawn once, kept for the next sketches
}

export function choose(s, letter) {
  if (!asking(s) || !LETTERS.includes(letter)) return false;
  s.guess = letter;
  return true;
}

/** The part after this one: [job, part], the free bench last. */
export function after(s) {
  if (s.job === "free") return null;
  if (s.part < JOBS[s.job].parts) return [s.job, s.part + 1];
  return [JOB_IDS[JOB_IDS.indexOf(s.job) + 1] ?? "free", 1];
}

/** Record that the current part is finished. True only the first time, so its goal is reported once. */
export function finish(s) {
  s.won = true;
  if (s.job === "free" || isDone(s)) return false;
  s.done = TOKENS.filter(t => isDone(s, t) || t === token(s)).join(" ");
  return true;
}

/**
 * Has the current part been achieved? `seen` is what has just happened: { steady } a reading taken while the load
 * moves steadily, { ran } a finished brake test, { shown } a finished film.
 */
export function achieved(s, seen = {}) {
  const t = token(s);
  if (s.job === "free" || asking(s)) return false;
  if (t === "1.1") return marksLeft(s) === 0;
  if (t === "1.2") return !!seen.steady;
  if (t === "2.1") return !!seen.steady && s.logs === LOGS;
  if (t === "3.2") return !!seen.shown;
  if (s.job === "friend") return !!seen.shown && toolFits(s);
  if (t === "4.1") return !!seen.ran;
  if (t === "4.2") return s.wayTyre && s.waySlow;
  if (t === "5.4") return !!seen.steady && flagRight(s);
  if (s.job === "rumour") return s.seenA && s.seenB;
  return !!seen.shown && drawnRight(s);
}

/** The words of a finished part. */
export function verdict(s) {
  const t = token(s);
  if (QUESTIONS[t]) return QUESTIONS[t].win[s.guess] ?? QUESTIONS[t].win[QUESTIONS[t].right];
  if (s.job === "friend") return place(s).say[s.tool] ?? place(s).say[place(s).right];
  if (t === "4.2") return "Hai cách đều kịp: lốp còn rãnh để thoát nước, hoặc chạy chậm lại khi trời mưa.";
  if (t === "5.4") return flagWords(s);
  if (s.job === "draw") return drawWords(s);
  return "";
}

/** What to do now. */
export function task(s) {
  const t = token(s);
  if (QUESTIONS[t]) return QUESTIONS[t].task;
  if (s.job === "friend") return place(s).ask;
  if (t === "4.2") return "Đàn vịt lại sang đường. Tìm 2 cách để xe dừng kịp: đổi lốp, hoặc chạy chậm.";
  if (t === "5.4") {
    const r = rigOf(s);
    return `${SURFACES[r.surface].name}, μt = ${num(SURFACES[r.surface].muK, 2)}, tải ${num(r.mass)} kg. Cắm cờ vào số lực kế sẽ chỉ khi kéo đều.`;
  }
  if (s.job === "draw") return sketch(s).ask;
  return "Đổi sàn, đổi cách đặt, đổi khối lượng rồi kéo. Thử đo ma sát trượt đủ 4 mặt sàn.";
}

// ---------- untrusted state ----------
const within = (v, { min, max, step }, base) => (typeof v === "number" && Number.isFinite(v) ? min + Math.round((Math.min(Math.max(v, min), max) - min) / step) * step : base);
const oneOf = (v, list, base) => (typeof v === "string" && list.includes(v) ? v : base);

/** Keep only known keys with usable values, and never a half-finished part that can no longer be finished. */
export function sanitize(incoming, base = initialState()) {
  const from = incoming && typeof incoming === "object" ? incoming : {};
  const out = { ...base };
  out.job = oneOf(from.job, Object.keys(JOBS), base.job);
  out.part = within(from.part, { min: 1, max: JOBS[out.job].parts, step: 1 }, 1);
  const list = typeof from.done === "string" ? from.done.slice(0, 400).split(" ") : [];
  out.done = TOKENS.filter(t => list.includes(t)).join(" ");
  out.guess = QUESTIONS[token(out)] ? oneOf(from.guess, LETTERS, "none") : "none";
  out.won = from.won === true && isDone(out) && (!QUESTIONS[token(out)] || out.guess !== "none");
  out.logs = within(from.logs, { min: 0, max: LOGS, step: 1 }, 0);
  out.tool = oneOf(from.tool, Object.keys(TOOLS), "none");
  out.side = oneOf(from.side, ["a", "b"], "a");
  out.caseNo = within(from.caseNo, { min: 1, max: CASES.length, step: 1 }, 1);
  out.flag = within(from.flag, FLAG, 0);
  out.tyre = oneOf(from.tyre, ["good", "bald"], base.tyre);
  out.road = oneOf(from.road, ["dry", "wet"], base.road);
  out.kmh = within(from.kmh, SPEED, base.kmh);
  out.drawF = within(from.drawF, { min: -DRAW.fMax, max: DRAW.fMax, step: DRAW.step }, 0);
  out.drawN = within(from.drawN, { min: 0, max: DRAW.nMax, step: DRAW.step }, 0);
  out.surface = oneOf(from.surface, ROUGHNESS, base.surface);
  out.support = oneOf(from.support, Object.keys(SUPPORTS), base.support);
  out.mass = within(from.mass, MASS, base.mass);
  out.pace = oneOf(from.pace, Object.keys(WALK), base.pace);
  const floors = typeof from.floors === "string" ? from.floors.slice(0, 100).split(" ") : [];
  out.floors = ROUGHNESS.filter(f => floors.includes(f)).join(" ");

  const flags = ["seenA", "seenB", "wayTyre", "waySlow"];
  for (const key of flags) out[key] = from[key] === true;
  out.marks = "";
  if (token(out) === "1.1" && out.guess !== "none" && typeof from.marks === "string") {
    for (const m of from.marks.slice(0, 60).split(" ").map(Number)) if (Number.isFinite(m) && m <= maxStatic(rigOf(out))) mark(out, m);
  }
  if (out.won && (out.job === "draw" ? !drawnRight(out) : out.job === "friend" && !question(out) ? !toolFits(out) : token(out) === "5.4" && !flagRight(out))) out.won = false;
  if (!out.won) {
    // everything needed is there but it was never credited: the last step has to be done again
    if (marksLeft(out) <= 0) out.marks = marksOf(out).slice(0, NEED - 1).join(" ");
    if (out.seenA && out.seenB) out.seenB = false;
    if (out.wayTyre && out.waySlow) out.waySlow = false;
    if (token(out) === "4.1") Object.assign(out, { tyre: "bald", road: "wet", kmh: 40 });
    out.tool = "none";
  }
  if (asking(out)) Object.assign(out, { logs: 0, seenA: false, seenB: false, pull: base.pull });
  const r = rigOf(out);
  const pull = asking(out) ? (out.job === "pull" ? (out.part === 1 ? START_PULL : 60) : 0) : typeof from.pull === "number" && Number.isFinite(from.pull) ? Math.round(from.pull) : 0;
  out.pull = r && pull > 0 && pull <= Math.min(maxStatic(r), r.max) ? pull : 0; // a restored load stands still
  return out;
}
