// Graphs of y = ax + b, y = ax² and y = ax² + bx + c, told as a drone light show:
// every drone owns one column x and flies to the height y = f(x), so the graph IS the set of all points (x; f(x)).
// One function object { kind, a, b, c } gives every point, handle and label. Six jobs and a free flight share one flat state.

export const RANGE = 5; // coefficients of the free flight run from -RANGE to RANGE by default

export const initialState = () => ({
  job: "points",
  round: 0,
  vary: 0, // which version of the numbers (only the vertex job has several)
  pick: -1, // the option chosen in this round, -1 = no guess yet
  tries: 0, // wrong attempts in this round
  ys: [null, -1, 1, null], // heights of the drones placed by hand, null = still on the barge
  checked: false, // the learner has asked to check the heights
  steered: false, // the graph has been moved by hand since the guess
  solved: false, // the round's task was met
  px: 0, py: 0, // the lantern: where the learner expects the vertex
  flown: false, // the drones have flown to show the vertex
  kind: "quadratic", // "linear": y = ax + b, "quadratic": y = ax² + bx + c
  a: 1,
  b: -2,
  c: -3, // used only by the quadratic
  stars: 0, // number of the star challenge in the free flight, 0 = none
  starsDone: false,
  won: [0, 0, 0, 0, 0, 0], // one bit per solved round, per job
  marks: true, mono: false, base: false, // what the free flight shows
  light: "gold", sky: "dusk",
});

const z = v => v + 0; // -0 -> 0, so "x = -0" is never shown

/** y = ax + b. One root -b/a; none when a = 0 and b ≠ 0; every x when a = b = 0. */
export function linear(a, b) {
  return {
    type: a === 0 ? "constant" : "linear",
    degenerate: false,
    slope: a,
    yIntercept: b,
    roots: a === 0 ? [] : [z(-b / a)],
    allReal: a === 0 && b === 0,
    delta: null,
    vertex: null,
  };
}

/** y = ax² + bx + c. Roots ascending. With a = 0 it is the line y = bx + c (degenerate: true). */
export function quadratic(a, b, c) {
  if (a === 0) return { ...linear(b, c), degenerate: true };
  const delta = b * b - 4 * a * c;
  const xv = z(-b / (2 * a));
  const root = Math.sqrt(Math.max(delta, 0));
  const roots = delta < 0 ? [] : delta === 0 ? [xv] : [z((-b - root) / (2 * a)), z((-b + root) / (2 * a))].sort((p, q) => p - q);
  return {
    type: "quadratic",
    degenerate: false,
    yIntercept: c,
    roots,
    allReal: false,
    delta,
    vertex: { x: xv, y: z(-delta / (4 * a)) }, // the axis of symmetry is x = vertex.x
  };
}

export const analyze = s => (s.kind === "linear" ? linear(s.a, s.b) : quadratic(s.a, s.b, s.c));

export const evaluate = (s, x) => (s.kind === "linear" ? s.a * x + s.b : s.a * x * x + s.b * x + s.c);

export const L = (a, b) => ({ kind: "linear", a, b, c: 0 });
export const Q = (a, b, c) => ({ kind: "quadratic", a, b, c });
/** y = a(x − h)² + k written out. */
export const fromVertex = (a, h, k) => Q(a, z(-2 * a * h), z(a * h * h + k));
/** Where y = ax² + bx + c rises and falls, as the grade 10 books write it; null when a = 0. */
export function monotonic(fn) {
  const { vertex } = analyze(fn);
  if (fn.kind !== "quadratic" || !vertex) return null;
  const left = `(−∞; ${val(vertex.x)})`, right = `(${val(vertex.x)}; +∞)`;
  return fn.a > 0 ? { down: left, up: right } : { up: left, down: right };
}
/** Common points of the parabola y = x² (or any quadratic) and a line, left to right. */
export function common(par, line) {
  return quadratic(par.a, par.b - line.a, par.c - line.b).roots.map(x => ({ x, y: z(line.a * x + line.b) }));
}

// ---------- numbers and formulas as text ----------
const EPS = 1e-9;
const r6 = v => Math.round(v * 1e6) / 1e6;
const within = (v, lo, hi) => Math.min(hi, Math.max(lo, v));
const snap = (v, step) => z(r6(Math.round(v / step) * step));
export const exact = (v, d = 3) => Math.abs(v * 10 ** d - Math.round(v * 10 ** d)) < 1e-6;
/** Decimal comma, true minus sign, never "−0". */
export const num = (v, d = 3) => {
  const t = (Math.round(v * 10 ** d) / 10 ** d).toFixed(d).replace(/\.0+$|(\.\d*?)0+$/, "$1");
  return (/^-0?(\.0*)?$/.test(t) ? "0" : t).replace("-", "−").replace(".", ",");
};
/** The exact value as text: a short decimal, else a fraction like −1/6; null when it has neither (√2). */
export function precise(v) {
  if (exact(v)) return num(v);
  for (let q = 3; q <= 96; q++) if (Math.abs(v * q - Math.round(v * q)) < 1e-9) return num(Math.round(v * q), 0) + "/" + q;
  return null;
}
export const val = v => precise(v) ?? num(v, 2);
export const eq = v => { const t = precise(v); return t === null ? `≈ ${num(v, 2)}` : `= ${t}`; };
/** "I(2; −3)", or "A ≈ (1,41; 0)" when a coordinate had to be rounded. */
export const pt = (x, y, name = "") => {
  const text = `(${val(x)}; ${val(y)})`;
  return precise(x) !== null && precise(y) !== null ? name + text : `${name ? name + " " : ""}≈ ${text}`;
};
const terms = list => {
  const used = list.filter(([k]) => Math.abs(k) > EPS);
  if (!used.length) return "0";
  return used.map(([k, v], i) => (i ? (k < 0 ? " − " : " + ") : k < 0 ? "−" : "") + (Math.abs(Math.abs(k) - 1) < EPS && v ? "" : num(Math.abs(k))) + v).join("");
};
export const formula = fn => "y = " + terms(fn.kind === "linear" ? [[fn.a, "x"], [fn.b, ""]] : [[fn.a, "x²"], [fn.b, "x"], [fn.c, ""]]);
export const vertexForm = (a, h, k) => "y = " + terms([[a, Math.abs(h) < EPS ? "x²" : `(x ${h < 0 ? "+" : "−"} ${num(Math.abs(h))})²`], [k, ""]]);
const par = v => (v < 0 ? `(${num(v)})` : num(v));
/** The rule with x put in: "2 · (−1) − 1", "(−2)²". */
export function plug(fn, x) {
  const head = Math.abs(fn.a) === 1 ? (fn.a < 0 ? "−" : "") : `${num(fn.a)} · `;
  const p = fn.kind === "linear" ? fn.b : fn.c;
  const tail = p ? ` ${p < 0 ? "−" : "+"} ${num(Math.abs(p))}` : "";
  return `${head}${par(x)}${fn.kind === "linear" ? "" : "²"}${tail}`;
}

// ---------- the jobs ----------
export const JOBS = ["points", "rings", "narrow", "vertex", "read", "meet", "free"];
export const JOB_NAMES = { points: "Xếp điểm thành đồ thị", rings: "Lái đường thẳng: a và b", narrow: "Parabol y = ax²", vertex: "Đỉnh rơi vào đâu?", read: "Nhìn hình đoán công thức", meet: "Đường thẳng gặp parabol", free: "Bay tự do" };
export const JOB_GRADE = { points: "8, 9", rings: "8", narrow: "9", vertex: "10", read: "8, 10", meet: "9, 10", free: "8, 9, 10" };
export const NEED = [2, 2, 2, 2, 3, 2]; // rounds that finish a job
export const LIGHTS = ["gold", "aqua", "pink", "rainbow"];
export const SKIES = ["dusk", "night", "dawn"];
export const STEP = 0.5;
export const BASE = Q(1, 0, 0);

// view: [lowest y, highest y] that must fit on the stage; the origin is always inside.
export const GAME = {
  points: [
    {
      grade: 8, type: "plot", view: [-4.7, 4.7], fn: L(2, -1), cols: [-1, 0, 1, 2], given: [null, -1, 1, null],
      title: "Mỗi drone là một điểm (x; y)",
      body: "Drone ở cột x phải bay tới độ cao y = 2x − 1. Bíp làm mẫu hai chiếc. Em kéo hai chiếc còn lại từ xà lan lên đúng chỗ.",
      ask: ["Thêm drone vào mọi chỗ trống", "Cột x = 0,5, cột x = 1,25... cột nào cũng có drone, đều theo lệnh y = 2x − 1. Cả đội sẽ xếp thành hình gì?"],
      options: [
        { text: "Một đường cong", why: "Cứ sang phải 1 ô là lên 2 ô, lần nào cũng thế, nên các drone thẳng hàng chứ không cong." },
        { text: "Một đường thẳng", ok: true, why: "Đồ thị là tất cả các điểm (x; y) có y = 2x − 1. Với hàm số bậc nhất, chúng xếp thành một đường thẳng." },
        { text: "Rải rác", why: "Drone nào cũng theo cùng một lệnh nên không rải rác: tất cả nằm trên một đường thẳng." },
      ],
    },
    {
      grade: 8, type: "which", view: [-5.6, 5.7], fn: L(2, 1),
      title: "Đèn nào thuộc đồ thị?",
      body: "Lệnh là y = 2x + 1. Trong bốn đèn chỉ một đèn đúng lệnh. Thay x của đèn vào công thức, xem có ra y của nó không.",
      options: [
        { text: "A(−3; −2)", at: [-3, -2], name: "A", why: "Số đứng trước là x, số đứng sau là y. Thay x = −3: 2 · (−3) + 1 không bằng −2. Em đổi chỗ x và y rồi." },
        { text: "B(−2; 5)", at: [-2, 5], name: "B", why: "Mất dấu âm rồi: thay x = −2 thì 2 · (−2) là −4, không phải 4. Drone ở cột này bay thấp hơn nhiều." },
        { text: "C(−2; −3)", at: [-2, -3], name: "C", ok: true, why: "Thay x = −2: 2 · (−2) + 1 = −3, đúng bằng y. Điểm C thuộc đồ thị của hàm số y = 2x + 1." },
        { text: "D(2; 4)", at: [2, 4], name: "D", why: "Còn thiếu + 1: thay x = 2 thì 2 · 2 = 4, phải cộng thêm 1 nữa. Drone bay cao hơn đèn D." },
      ],
    },
    {
      grade: 9, type: "plot", view: [-4.7, 4.9], fn: Q(1, 0, 0), cols: [-2, -1, 0, 1, 2], given: [null, null, null, null, null],
      title: "Lệnh mới: y = x²",
      body: "Drone ở cột x bay tới độ cao y = x², tức là x · x. Kéo cả năm chiếc lên đúng chỗ. Coi chừng các cột x âm!",
      ask: ["Lấp đầy các chỗ trống", "Thêm drone vào mọi cột ở giữa, vẫn theo lệnh y = x². Nét nối các drone sẽ thế nào?"],
      options: [
        { text: "Đường gấp khúc", segments: true, why: "Đoạn thẳng nối (1; 1) với (2; 4) đi qua (1,5; 2,5). Nhưng 1,5² = 2,25: drone bay thấp hơn đoạn thẳng, nên nét phải cong." },
        { text: "Đường thẳng", why: "Drone ở x = −2 và x = 2 cùng cao 4, còn ở x = 0 thì thấp nhất. Chúng không thể thẳng hàng." },
        { text: "Đường cong trơn", ok: true, why: "Đường cong này tên là parabol. Hai cột x và −x luôn cao bằng nhau, nên nó đối xứng qua trục Oy." },
      ],
    },
  ],
  rings: [
    {
      grade: 8, type: "steer", view: [-4.3, 4.3], start: [0.5, 0], demo: [0.5, 2], grips: ["b"], rings: [[-2, -3], [2, -1]],
      title: "Cộng thêm 2 thì đi đâu?",
      body: "Đội hình đang theo lệnh y = 0,5x. Đổi lệnh thành y = 0,5x + 2 thì cả đường thẳng đi đâu?",
      options: [
        { text: "Sang phải 2 ô", ghost: L(0.5, -1), why: "Mỗi drone giữ nguyên cột của mình, chỉ y được cộng 2. Vì thế cả đường đi lên 2 ô, không phải sang phải." },
        { text: "Dốc hơn", ghost: L(2.5, 0), why: "Độ dốc do a quyết định, mà a vẫn là 0,5. Drone nào cũng được cộng 2 như nhau nên cả đường chỉ đi lên 2 ô." },
        { text: "Lên trên 2 ô", ok: true, why: "Drone nào cũng được cộng thêm 2 vào y nên tất cả cùng lên 2 ô. Đường thẳng cắt trục Oy tại b = 2." },
      ],
      doing: "Kéo B đưa đường qua P và Q",
    },
    {
      grade: 8, type: "steer", view: [-3.5, 4.6], start: [0.5, 1], grips: ["b", "a"], rings: [[0, 3], [2, -1]],
      title: "a phải là số thế nào?",
      body: "Muốn một đường thẳng y = ax + b đi qua cả vòng P và vòng Q thì hệ số góc a phải thế nào?",
      options: [
        { text: "a < 0", ok: true, ghost: L(-1, 3), why: "Từ P sang Q (từ trái sang phải) đường phải đi xuống, nên a < 0: hàm số nghịch biến. Giờ tìm xem a âm bao nhiêu." },
        { text: "a = 0", ghost: L(0, 3), why: "a = 0 thì y không đổi, đường nằm ngang và lướt qua phía trên Q. Muốn đi xuống khi sang phải thì cần a < 0." },
        { text: "a > 0", ghost: L(1, 3), why: "a > 0 thì càng sang phải càng lên cao, không tới được Q ở dưới. Cần a < 0: hàm số nghịch biến." },
      ],
      doing: "Kéo B và T để qua P và Q",
    },
    {
      grade: 8, type: "steer", view: [-3.2, 4.6], start: [1, 0], grips: ["b", "a"], rings: [[-2, 3], [2, 1]],
      title: "Đường qua P và Q có b bằng mấy?",
      body: "P(−2; 3) và Q(2; 1) nằm hai bên trục Oy, cách trục đều nhau. Đường thẳng qua P và Q cắt trục Oy ở đâu?",
      options: [
        { text: "b = 3", ghost: L(0, 3), why: "Giữ y = 3 suốt từ P thì đường nằm ngang, không xuống tới Q. Trục Oy ở chính giữa nên lấy số ở giữa 3 và 1." },
        { text: "b = 2", ok: true, ghost: L(0, 2), dot: [0, 2], why: "Trục Oy ở chính giữa P và Q nên đường cắt Oy ở độ cao chính giữa 3 và 1, là 2. Số b đó gọi là tung độ gốc." },
        { text: "b = −0,5", ghost: L(-1.75, -0.5), why: "−0,5 là độ dốc: sang phải 1 ô thì xuống 0,5 ô. Đó là a, không phải b. Còn b là chỗ đường thẳng cắt trục Oy." },
      ],
      doing: "Kéo B và T để qua P và Q",
    },
  ],
  narrow: [
    {
      grade: 9, type: "steer", view: [-3.5, 4.6], start: [1], grips: ["a"], rings: [[-1, 3], [1, 3]],
      title: "Làm parabol hẹp lại",
      body: "Hai vòng đèn P, Q ở sát trục Oy hơn. Muốn parabol y = ax² khép hẹp lại để chui qua, phải đổi a = 1 thành số nào?",
      options: [
        { text: "Lớn hơn 1", ok: true, ghost: Q(2, 0, 0), why: "Ở mỗi cột x, a lớn hơn thì y = a · x² cao hơn. Hai nhánh vươn lên nhanh hơn nên parabol hẹp lại." },
        { text: "Giữa 0 và 1", ghost: Q(0.5, 0, 0), why: "a nhỏ thì y = a · x² thấp hơn ở mọi cột x khác 0, hai nhánh xòe ra: parabol rộng hơn. Muốn hẹp lại phải tăng a." },
        { text: "Số âm", ghost: Q(-1, 0, 0), why: "a âm thì y = a · x² không bao giờ dương: parabol lật xuống dưới trục Ox. Muốn hẹp mà vẫn hướng lên thì a > 1." },
      ],
      doing: "Kéo để parabol qua hai vòng đèn",
    },
    {
      grade: 9, type: "steer", view: [-3.5, 4.6], start: [2], demo: [1], grips: ["a"], rings: [[-2, 2], [2, 2]],
      title: "Điểm nào đứng yên?",
      body: "Đội hình đang theo lệnh y = 2x². Nếu đổi thành y = x² thì điểm nào của parabol vẫn đứng yên?",
      options: [
        { text: "Điểm (1; 2)", dot: [1, 2], why: "Ở x = 1, y chính là a. Đổi a từ 2 thành 1 thì drone này tụt từ 2 xuống 1. Chỉ O đứng yên, vì a · 0² = 0." },
        { text: "Không có điểm nào", why: "Ở x = 0, y = a · 0² = 0 với mọi a. Vậy gốc O luôn đứng yên: đó là đỉnh của parabol y = ax²." },
        { text: "Gốc O(0; 0)", ok: true, dot: [0, 0], why: "Ở x = 0, y = a · 0² = 0 dù a bằng bao nhiêu. Gốc O là đỉnh của mọi parabol y = ax² (a ≠ 0)." },
      ],
      doing: "Kéo để parabol qua hai vòng đèn",
    },
    {
      grade: 9, type: "steer", view: [-4.3, 3.4], start: [1], grips: ["a"], rings: [[2, -2]],
      title: "Qua M thì qua thêm điểm nào?",
      body: "Một parabol y = ax² đi qua vòng đèn M(2; −2). Nó chắc chắn đi qua điểm nào nữa?",
      options: [
        { text: "(−2; 2)", dot: [-2, 2], why: "(−2)² và 2² đều bằng 4, nên hai cột x = −2 và x = 2 cùng độ cao. Điểm đối xứng với M qua trục Oy là (−2; −2)." },
        { text: "(−2; −2)", ok: true, dot: [-2, -2], why: "(−2)² = 2² nên hai cột x = −2 và x = 2 luôn cao bằng nhau. Parabol y = ax² nhận Oy làm trục đối xứng." },
        { text: "(2; 2)", dot: [2, 2], why: "Mỗi cột chỉ có một drone: ở x = 2 đã là y = −2 thì không thể là 2 nữa. Parabol đối xứng qua Oy nên qua (−2; −2)." },
      ],
      doing: "Kéo để parabol đi qua M",
    },
  ],
  vertex: [
    { grade: 10, type: "vertex", view: [-4.6, 4.6], versions: [[1, 3, 0], [1, -2, 0], [1, 4, 0], [1, -3, 0]], shape: "bracket", body: "Kéo lồng đèn tới chỗ em nghĩ là đỉnh, rồi bấm Bay. Nét chấm là y = x², đỉnh ở O." },
    { grade: 10, type: "vertex", view: [-4.6, 4.6], versions: [[-1, -2, 3], [1, 1, -3], [-1, 2, 4], [1, -3, -2]], shape: "bracket", body: "Lần này có cả số trong ngoặc lẫn số ở ngoài. Kéo lồng đèn tới đỉnh, rồi bấm Bay." },
    { grade: 10, type: "vertex", view: [-4.6, 4.6], versions: [[1, 2, -3], [-1, -1, 4], [2, -1, -3], [0.5, 2, -1]], shape: "expanded", body: "Hoành độ đỉnh là x = −b/2a. Thay x đó vào công thức để có y. Kéo lồng đèn tới đỉnh, rồi bấm Bay." },
  ],
  read: [
    {
      grade: 8, type: "read", view: [-4.7, 4.1], fn: L(2, -3), title: "Công thức nào vẽ ra đường này?",
      body: "Xem đường thẳng cắt trục Oy ở đâu, rồi từ đó sang phải 1 ô thì lên hay xuống mấy ô.",
      options: [
        { fn: L(-3, 2), why: "Số đứng một mình là chỗ cắt trục Oy. Đường của em (nét đứt) cắt Oy tại 2, còn trong hình là −3. Em đổi chỗ a và b rồi." },
        { fn: L(1.5, -3), why: "1,5 là chỗ đường thẳng cắt trục Ox, không phải hệ số góc. Đếm lại: sang phải 1 ô thì lên mấy ô?" },
        { fn: L(2, -3), ok: true, why: "Cắt Oy tại −3 nên b = −3. Sang phải 1 ô thì lên 2 ô nên a = 2. a > 0: hàm số đồng biến." },
        { fn: L(-2, -3), why: "Cắt trục Oy đúng chỗ rồi. Nhưng a = −2 < 0 thì đường đi xuống (nét đứt), còn trong hình đường đi lên." },
      ],
    },
    {
      grade: 10, type: "read", view: [-3.4, 4.7], fn: Q(1, 0, -2), title: "Công thức nào vẽ ra parabol này?",
      body: "Nét chấm là y = x². Parabol trong hình đã đi đâu so với nó?",
      options: [
        { fn: Q(1, 0, -2), ok: true, why: "Drone nào cũng bị trừ 2 vào y nên cả parabol hạ xuống 2 ô. Trục đối xứng vẫn là Oy, đỉnh là (0; −2)." },
        { fn: fromVertex(1, 2, 0), text: "y = (x − 2)²", why: "Trừ 2 trong ngoặc thì parabol dời sang phải (nét đứt). Trong hình nó chỉ đi xuống, trục đối xứng vẫn là Oy." },
        { fn: Q(-2, 0, 0), why: "Nhân x² với −2 thì parabol úp xuống và vẫn qua O (nét đứt). Trong hình bề lõm quay lên, đỉnh là (0; −2)." },
      ],
    },
    {
      grade: 10, type: "read", view: [-2.7, 5], fn: Q(-1, 2, 3), title: "Công thức nào vẽ ra parabol này?",
      body: "Đọc ba thứ: bề lõm quay lên hay xuống, trục đối xứng x = −b/2a, và chỗ cắt trục Oy.",
      options: [
        { fn: Q(1, 2, 3), why: "a = 1 > 0 thì bề lõm quay lên (nét đứt). Trong hình bề lõm quay xuống nên a phải âm." },
        { fn: Q(-1, -2, 3), why: "Công thức này có trục đối xứng x = −1, ở bên trái (nét đứt). Trong hình trục là x = 1. Đừng quên dấu trừ trong −b/2a." },
        { fn: Q(-1, 2, 3), ok: true, why: "Bề lõm quay xuống: a < 0. Trục x = −b/2a = 1. Cắt Oy tại c = 3. Đỉnh I(1; 4), cắt Ox tại −1 và 3." },
      ],
    },
    {
      grade: 10, type: "mono", view: [-5, 3.5], fn: Q(1, 2, -3), title: "Hàm số đồng biến trên khoảng nào?",
      body: "Đồng biến nghĩa là đi từ trái sang phải thì đồ thị đi lên. Đây là y = x² + 2x − 3, đỉnh I(−1; −4).",
      options: [
        { text: "(−4; +∞)", span: [-4, Infinity], why: "−4 là tung độ của đỉnh. Khoảng đồng biến viết theo x: từ x = −4 tới x = −1 đồ thị vẫn còn đi xuống." },
        { text: "(−1; +∞)", span: [-1, Infinity], ok: true, why: "Từ x = −1 trở đi, sang phải là đi lên: đồng biến trên (−1; +∞). Còn trên (−∞; −1) thì nghịch biến." },
        { text: "(−∞; −1)", span: [-Infinity, -1], why: "Trên khoảng này, đi từ trái sang phải thì đồ thị đi xuống: đó là khoảng nghịch biến." },
      ],
    },
  ],
  meet: [
    {
      grade: 9, type: "steer", view: [-2.7, 4.8], start: [1, 2], grips: ["b"], want: 0, hidden: true, range: [-2, 2],
      title: "Gặp nhau mấy lần?",
      body: "Bật tia sáng theo đường thẳng y = x + 2. Tia sáng và parabol y = x² có mấy điểm chung?",
      options: [
        { text: "Không điểm nào", why: "Tia sáng cắt Oy tại (0; 2), nằm bên trong parabol, nên phải chui ra ở cả hai bên: hai điểm chung (−1; 1) và (2; 4)." },
        { text: "Một điểm", why: "Tia sáng chui ra ở cả hai bên parabol, không phải một bên: hai điểm chung là (−1; 1) và (2; 4)." },
        { text: "Hai điểm", ok: true, why: "x² = x + 2 khi x = −1 hoặc x = 2. Hai điểm chung là (−1; 1) và (2; 4): tọa độ của chúng đúng cả hai công thức." },
      ],
      doing: "Kéo B tới khi hết điểm chung",
    },
    {
      grade: 10, type: "steer", view: [-4.4, 4.7], start: [2, 0], grips: ["b"], want: 1, range: [-4, 0],
      title: "Hạ tia sáng xuống dần",
      body: "Tia sáng y = 2x đang cắt parabol y = x² tại hai điểm. Giảm b dần để hạ nó xuống mãi. Số điểm chung đổi thế nào?",
      options: [
        { text: "2, rồi 1, rồi 0", ok: true, why: "Hai điểm chung tiến lại gần nhau, nhập làm một, rồi mất hẳn. Lúc nhập làm một, đường thẳng tiếp xúc với parabol." },
        { text: "Luôn là 2", why: "Hạ đủ thấp thì tia sáng nằm hẳn dưới parabol, không gặp nữa. Hai điểm chung tiến lại gần nhau, nhập làm một, rồi mất." },
        { text: "2, rồi 0 luôn", why: "Hai điểm chung tiến lại gần nhau từ từ, nên trước khi mất hẳn có lúc chúng nhập làm một. Kéo thử xem." },
      ],
      doing: "Kéo B để còn đúng một điểm chung",
    },
  ],
  free: [{ grade: 8, type: "free", view: [-5, 5] }],
};

export const roundOf = s => (GAME[s.job] ?? GAME.points)[s.round] ?? (GAME[s.job] ?? GAME.points)[0];
export const jobNo = job => JOBS.indexOf(job);
/** The function of a vertex round with its a, h, k. */
export const target = s => { const v = roundOf(s).versions; const [a, h, k] = v[s.vary % v.length]; return { a, h, k, ...fromVertex(a, h, k), a }; };
export const targetText = s => { const t = target(s); return roundOf(s).shape === "bracket" ? vertexForm(t.a, t.h, t.k) : formula(t); };

/** The rule the drones follow in this round (null while a job has no fixed one). */
export function rule(s) {
  const r = roundOf(s);
  if (r.type === "vertex") return target(s);
  return r.fn ?? null;
}
/** The graph that may be drawn now; null while drawing it would give the answer away. */
export function mainFn(s) {
  const r = roundOf(s);
  if (r.type === "plot") return s.pick >= 0 ? r.fn : null;
  if (r.type === "which") return isRight(s) ? r.fn : null;
  if (r.type === "read" || r.type === "mono") return r.fn;
  if (r.type === "vertex") return s.solved ? Q(s.a, s.b, s.c) : s.flown ? target(s) : null;
  if (s.job === "rings") return L(s.a, s.b);
  if (s.job === "narrow") return Q(s.a, 0, 0);
  if (s.job === "meet") return BASE;
  return { kind: s.kind, a: s.a, b: s.b, c: s.kind === "linear" ? 0 : s.c };
}
/** The beam of light in the last job. */
export const beam = s => (s.job !== "meet" || (roundOf(s).hidden && s.pick < 0) ? null : L(s.a, s.b));
/** A dotted reference curve to compare with. */
export function refFn(s) {
  if (s.job === "rings" && s.round === 0 && s.pick >= 0 && !s.steered) return L(0.5, 0);
  if (s.job === "narrow" && s.round === 1 && s.pick >= 0 && !s.steered) return Q(2, 0, 0);
  if (s.job === "narrow" && Math.abs(s.a - 1) > EPS) return BASE;
  if (s.job === "vertex" || (s.job === "read" && s.round === 1)) return BASE;
  if (s.job === "free" && s.base && s.kind === "quadratic" && !(s.a === 1 && s.b === 0 && s.c === 0)) return BASE;
  return null;
}
export const options = s => roundOf(s).options ?? [];
export const optionText = o => o.text ?? formula(o.fn);
export const picked = s => options(s)[s.pick] ?? null;
export const isRight = s => !!picked(s)?.ok;
/** What the learner's wrong choice would look like, drawn dashed until the graph is moved by hand. */
export function ghost(s) {
  const o = picked(s);
  if (!o || s.steered) return null;
  const r = roundOf(s);
  if (r.type === "read") return o.ok ? null : { fn: o.fn, text: optionText(o) };
  return o.ghost ? { fn: o.ghost, text: s.job === "narrow" ? formula(o.ghost) : r.demo && !o.ok ? "em đoán" : optionText(o) } : null;
}

// ---------- job 1: heights set by hand ----------
export const heightOk = (s, i) => { const r = roundOf(s); return s.ys[i] !== null && Math.abs(s.ys[i] - evaluate(r.fn, r.cols[i])) < EPS; };
export const allPlaced = s => roundOf(s).type === "plot" && s.ys.every(y => y !== null);
export const allRight = s => roundOf(s).type === "plot" && roundOf(s).cols.every((_, i) => heightOk(s, i));
export const canPlace = s => roundOf(s).type === "plot" && !(s.checked && allRight(s));
/** The examples flown by Bíp stay where they are. */
export const isGiven = (s, i) => (roundOf(s).given?.[i] ?? null) !== null;
/** Height range the learner can use, whole numbers. */
export const heights = s => { const [lo, hi] = roundOf(s).view; return [Math.ceil(lo + 0.6), Math.floor(hi)]; };
export function place(s, i, y) {
  if (!canPlace(s) || !(i in s.ys) || isGiven(s, i) || !Number.isFinite(y)) return false;
  const v = within(snap(y, 1), ...heights(s));
  s.checked = false;
  s.ys[i] = v;
  return true;
}
export function check(s) {
  if (!canPlace(s) || !allPlaced(s)) return null;
  s.checked = true;
  const right = s.ys.filter((_, i) => heightOk(s, i)).length;
  if (right < s.ys.length) s.tries++;
  return { right, total: s.ys.length };
}
/** What went wrong in one column, guessed from the number itself, without giving the result. */
export function plotHint(fn, x, y) {
  const at = `Cột x = ${num(x)}`;
  if (fn.kind === "linear") {
    if (x < 0 && y === -fn.a * x + fn.b) return `${at}: giữ dấu âm khi thay x vào. Tính lại ${plug(fn, x)}.`;
    if (y === fn.a * x) return `${at}: em mới nhân, còn ${fn.b < 0 ? "trừ" : "cộng"} ${num(Math.abs(fn.b))} nữa. Tính lại ${plug(fn, x)}.`;
    if (y === fn.a * x - fn.b) return `${at}: nhầm dấu của số cuối. Tính lại ${plug(fn, x)}.`;
  } else {
    if (x < 0 && y === -x * x) return `${at}: ${plug(fn, x)} là ${par(x)} · ${par(x)}. Hai số âm nhân nhau ra số dương.`;
    if (y === 2 * x) return `${at}: x² là x · x, không phải 2 · x. Tính lại ${plug(fn, x)}.`;
  }
  return `${at}: tính lại ${plug(fn, x)}, rồi đưa drone tới đúng độ cao đó.`;
}

// ---------- answering ----------
export const canGuess = s => {
  const r = roundOf(s);
  if (!r.options) return false;
  if (r.type === "plot") return s.checked && allRight(s) && s.pick < 0;
  if (r.type === "steer") return s.pick < 0;
  return !isRight(s); // read and which: try again until it fits
};
export function answer(s, i) {
  if (!canGuess(s) || !options(s)[i] || i === s.pick) return false;
  s.pick = i;
  const r = roundOf(s);
  if (!isRight(s)) s.tries++;
  if (r.type === "steer") {
    s.steered = false;
    if (r.demo) [s.a, s.b] = [r.demo[0], r.demo[1] ?? 0];
  } else s.solved = isRight(s);
  return true;
}
/** Fly the drones: does the vertex land in the lantern? */
export function fly(s) {
  if (roundOf(s).type !== "vertex" || s.flown) return null;
  const t = target(s);
  s.flown = true;
  s.solved = s.px === t.h && s.py === t.k;
  if (!s.solved) s.tries++;
  Object.assign(s, { a: t.a, b: t.b, c: t.c });
  return { h: t.h, k: t.k, ok: s.solved };
}
export function putLantern(s, x, y) {
  if (roundOf(s).type !== "vertex" || s.flown || !Number.isFinite(x) || !Number.isFinite(y)) return false;
  s.px = within(snap(x, 1), -5, 5);
  s.py = within(snap(y, 1), -4, 4);
  return true;
}
/** A miss gives the picture away, so the next try has new numbers. */
export function again(s) {
  if (roundOf(s).type !== "vertex" || !s.flown || s.solved) return false;
  const { tries, vary } = s;
  startRound(s, s.job, s.round, vary + 1);
  s.tries = tries;
  return true;
}
export function vertexWhy(s) {
  const r = roundOf(s), t = target(s), { a, h, k, b, c } = t, { px, py } = s;
  const bracket = r.shape === "bracket";
  const word = a > 0 ? "nhỏ nhất" : "lớn nhất";
  const inside = `x ${h < 0 ? "+" : "−"} ${num(Math.abs(h))}`;
  const side = h > 0 ? "phải" : "trái";
  if (px === h && py === k) {
    if (!bracket) return `x = −b/2a = ${num(h)}. Thay vào được y = ${num(k)}. Trục đối xứng là x = ${num(h)}.`;
    if (!k) return `(${inside})² nhỏ nhất bằng 0, đúng lúc x = ${num(h)}. Vì thế ${inside} trong ngoặc dời parabol sang ${side} ${num(Math.abs(h))} ô.`;
    return `Phần trong ngoặc bằng 0 khi x = ${num(h)}, còn lại y = ${num(k)}: đó là giá trị ${word}. Trục đối xứng là x = ${num(h)}.`;
  }
  if (bracket) {
    if (px === -h && h && py === k) return `Ngược hướng rồi. ${inside} bằng 0 khi x = ${num(h)}, nên đỉnh ở cột x = ${num(h)}: sang ${side}, không phải sang ${h > 0 ? "trái" : "phải"}.`;
    if (px === k && py === h) return `Em đổi chỗ hai số rồi. Số trong ngoặc cho hoành độ x = ${num(h)}, số ở ngoài cho tung độ y = ${num(k)}.`;
    if (!k && px === 0) return `Số ${num(Math.abs(h))} nằm trong ngoặc cùng với x nên dời parabol sang ngang. ${inside} bằng 0 khi x = ${num(h)}, đỉnh ở đó.`;
    if (px === h) return `Cột x = ${num(h)} đúng rồi. Ở đó phần trong ngoặc bằng 0, nên y = ${num(k)}.`;
    return `${inside} bằng 0 khi x = ${num(h)}. Lúc đó y = ${num(k)}, nên đỉnh là I(${num(h)}; ${num(k)}).`;
  }
  if (px === h) return py === c ? `x = ${num(h)} đúng rồi. Nhưng c = ${num(c)} là chỗ cắt trục Oy. Tung độ đỉnh phải thay x = ${num(h)} vào: y = ${num(k)}.` : `x = ${num(h)} đúng rồi. Thay x = ${num(h)} vào công thức thì được y = ${num(k)}.`;
  if (px === -h) return `Quên dấu trừ rồi: x = −b/2a, với a = ${num(a)}, b = ${num(b)} thì x = ${num(h)}. Thay vào được y = ${num(k)}.`;
  if (px === -b / a) return `Mẫu số là 2a, không phải a: x = −b/2a = ${num(h)}. Thay vào được y = ${num(k)}.`;
  return `x = −b/2a, với a = ${num(a)}, b = ${num(b)} thì x = ${num(h)}. Thay vào được y = ${num(k)}: đỉnh I(${num(h)}; ${num(k)}).`;
}

// ---------- steering ----------
export const canSteer = s => {
  const r = roundOf(s);
  return r.type === "free" || (r.type === "steer" && s.pick >= 0) || (r.type === "vertex" && s.solved);
};
/** Which coefficients the learner may change now, with their limits. */
export function knobs(s) {
  if (!canSteer(s)) return [];
  if (s.job === "free") return s.kind === "linear" ? [{ key: "a", min: -3, max: 3 }, { key: "b", min: -4, max: 4 }] : [{ key: "a", min: -3, max: 3 }, { key: "b", min: -20, max: 20 }, { key: "c", min: -40, max: 40 }];
  if (s.job === "vertex") return [{ key: "h", min: -5, max: 5, step: 1 }, { key: "k", min: -4, max: 4, step: 1 }];
  const r = roundOf(s);
  const [lo, hi] = r.range ?? [Math.ceil(r.view[0] + 0.2), Math.floor(r.view[1])];
  return r.grips.map(key => (key === "a" ? { key, min: -3, max: 3 } : { key, min: lo, max: hi }));
}
export const knobValue = (s, key) => (key === "h" ? analyze(mainFn(s)).vertex?.x ?? 0 : key === "k" ? analyze(mainFn(s)).vertex?.y ?? 0 : s[key]);
export function setKnob(s, key, v) {
  const k = knobs(s).find(q => q.key === key);
  if (!k || !Number.isFinite(v)) return false;
  if (key === "h") return setVertex(s, v, knobValue(s, "k"));
  if (key === "k") return setVertex(s, knobValue(s, "h"), v);
  const fine = key === "c" && s.job === "free" ? 0.125 : STEP; // a vertex on a half may leave c on an eighth
  s[key] = within(snap(v, fine), k.min, k.max);
  s.steered = true;
  return true;
}
/** Tilt the line about its point (0; b) so that it points at (x; y). */
export function tilt(s, x, y) {
  if (Math.abs(x) < 0.2) x = x < 0 ? -0.2 : 0.2;
  return setKnob(s, "a", (y - s.b) / x);
}
/** Move the vertex to whole numbers; a stays. */
export function setVertex(s, h, k) {
  if (!canSteer(s) || !Number.isFinite(h) || !Number.isFinite(k)) return false;
  if (!(s.job === "vertex" || (s.job === "free" && s.kind === "quadratic")) || s.a === 0) return false;
  h = within(snap(h, 1), -5, 5);
  k = within(snap(k, 1), -4, 4);
  const fits = v => Math.abs(2 * s.a * v) <= 20 && Math.abs(s.a * v * v + k) <= 40;
  while (h && !fits(h)) h -= Math.sign(h);
  const fn = fromVertex(s.a, h, k);
  [s.b, s.c] = [fn.b, fn.c];
  s.steered = true;
  return true;
}
/** Bend a free parabola about its own vertex. A vertex that is not on a half unit is rounded to one, so b and c stay short numbers. */
export function bend(s, a) {
  if (s.job !== "free" || s.kind !== "quadratic" || !Number.isFinite(a)) return false;
  const { vertex } = analyze(s);
  a = within(snap(a, STEP), -3, 3);
  if (!vertex || a === 0) return setKnob(s, "a", a);
  const fn = fromVertex(a, snap(vertex.x, 0.5), snap(vertex.y, 0.5));
  if (Math.abs(fn.b) > 20 || Math.abs(fn.c) > 40) return false;
  Object.assign(s, { a: fn.a, b: fn.b, c: fn.c, steered: true });
  return true;
}
/** Height of the graph above each ring; 0 = through it. */
export const ringGaps = s => (roundOf(s).rings ?? []).map(([x, y]) => r6(evaluate(mainFn(s), x) - y));
export function met(s) {
  const r = roundOf(s);
  if (r.type !== "steer" || s.pick < 0) return false;
  return r.rings ? ringGaps(s).every(g => g === 0) : common(BASE, L(s.a, s.b)).length === r.want;
}
/** Call when an adjustment is finished. */
export function settle(s) {
  if (!s.solved && s.steered && met(s)) s.solved = true;
  if (s.job === "free" && s.stars && !s.starsDone && starList(s).every(q => q.hit)) s.starsDone = true;
  return s.solved;
}

// ---------- the free flight ----------
const lucky = (seed, i) => { const v = Math.sin(seed * 127.1 + i * 311.7) * 43758.5453; return v - Math.floor(v); };
/** Two stars fix a line, three fix a parabola; they come from a hidden graph, so there is always an answer. */
export function starGraph(seed, kind) {
  const of = (list, i) => list[Math.floor(lucky(seed, i) * list.length)];
  const fn = kind === "linear" ? L(of([-2, -1.5, -1, -0.5, 0.5, 1, 1.5, 2], 1), of([-3, -2, -1, 0, 1, 2, 3], 2)) : fromVertex(of([-2, -1, -0.5, 0.5, 1, 2], 1), of([-3, -2, -1, 0, 1, 2, 3], 2), of([-3, -2, -1, 1, 2, 3], 3));
  const xs = [-4, -3, -2, -1, 0, 1, 2, 3, 4].filter(x => Math.abs(evaluate(fn, x)) <= 4.5);
  const want = kind === "linear" ? 2 : 3;
  const out = [];
  for (let i = 0; out.length < want && xs.length; i++) out.push(xs.splice(Math.floor(lucky(seed, 10 + i) * xs.length), 1)[0]);
  return { fn, stars: out.sort((p, q) => p - q).map(x => [x, evaluate(fn, x)]) };
}
export const starList = s => (s.job === "free" && s.stars ? starGraph(s.stars, s.kind).stars.map(([x, y]) => ({ x, y, hit: Math.abs(evaluate(mainFn(s), x) - y) < EPS })) : []);
export function newStars(s) {
  if (s.job !== "free") return false;
  const enough = s.kind === "linear" ? 2 : 3;
  do s.stars = (s.stars % 9999) + 1;
  while (starGraph(s.stars, s.kind).stars.length < enough || starList(s).every(q => q.hit));
  s.starsDone = false;
  return true;
}
export function setKind(s, kind) {
  s.kind = kind === "linear" ? "linear" : "quadratic";
  if (s.job === "free") { s.stars = 0; s.starsDone = false; for (const k of knobs(s)) s[k.key] = within(s[k.key], k.min, k.max); }
}

// ---------- rounds and progress ----------
export function startRound(s, job = s.job, round = s.round, vary = 0) {
  const j = JOBS.includes(job) ? job : "points";
  const list = GAME[j];
  const n = Number.isInteger(round) && round >= 0 && round < list.length ? round : 0;
  const r = list[n];
  Object.assign(s, { job: j, round: n, vary: r.versions ? vary % r.versions.length : 0, pick: -1, tries: 0, checked: false, steered: false, solved: false, px: 0, py: 0, flown: false, stars: 0, starsDone: false });
  s.ys = r.given ? [...r.given] : [];
  if (r.start) [s.a, s.b, s.c] = [r.start[0], r.start[1] ?? 0, 0];
  if (j === "free") Object.assign(s, { kind: "quadratic", a: 1, b: -2, c: -3 });
  return s;
}
/** The next round of this job, or the next job after the last one. */
export function next(s) {
  if (s.round + 1 < GAME[s.job].length) return startRound(s, s.job, s.round + 1);
  return startRound(s, JOBS[Math.min(JOBS.length - 1, jobNo(s.job) + 1)], 0);
}
export const wonCount = (s, job = s.job) => { let n = 0; for (let v = s.won[jobNo(job)] ?? 0; v; v >>= 1) n += v & 1; return n; };
export const jobDone = (s, job = s.job) => job !== "free" && wonCount(s, job) >= NEED[jobNo(job)];
export const allDone = s => JOBS.every(j => j === "free" || jobDone(s, j));
/** Write a solved round down. Says what is new, so that every goal is reported exactly once. */
export function book(s) {
  const i = jobNo(s.job);
  if (!s.solved || i >= s.won.length || s.won[i] & (1 << s.round)) return { round: false, job: false };
  const before = jobDone(s);
  s.won[i] |= 1 << s.round;
  return { round: true, job: !before && jobDone(s) };
}

// ---------- what is said ----------
const cells = v => `${num(Math.abs(v))} ô`;
const meetNow = s => ["Tia sáng và parabol không có điểm chung nào.", "Tia sáng và parabol có đúng một điểm chung.", "Tia sáng và parabol có hai điểm chung."][common(BASE, L(s.a, s.b)).length];
/** y = ax² in the words of grade 9. */
export const describeSquare = a =>
  a === 0 ? "a = 0 thì ở đâu y cũng bằng 0: chỉ còn trục Ox, không phải parabol nữa." : `${formula(Q(a, 0, 0))}: ${a > 0 ? "a > 0 nên parabol nằm phía trên trục Ox, O là điểm thấp nhất" : "a < 0 nên parabol nằm phía dưới trục Ox, O là điểm cao nhất"}. Ở x = 1, y chính là a.`;
export function steerHint(s) {
  const r = roundOf(s);
  if (met(s)) return "Vừa khớp rồi. Thả tay ra nhé!";
  if (s.job === "meet") {
    const n = common(BASE, L(s.a, s.b)).length;
    const now = meetNow(s);
    if (r.want === 0) return `${now} ${n ? "Kéo B xuống nữa, tới khi tia sáng nằm hẳn dưới parabol." : ""}`.trim();
    return `${now} ${n === 2 ? "Hạ thêm chút nữa cho hai điểm nhập làm một." : n === 0 ? "Hạ quá tay rồi, nâng B lên một chút." : ""}`.trim();
  }
  const g = ringGaps(s);
  if (s.job === "narrow") {
    if (s.a === 0) return describeSquare(0);
    const [x, y] = r.rings[r.rings.length - 1];
    const now = evaluate(mainFn(s), x);
    return `Ở cột x = ${num(x)}: y = ${num(s.a)} · ${num(x)}² = ${num(now)}, còn vòng đèn ở y = ${num(y)}. ${y > 0 && s.a < 0 ? "Muốn hướng lên thì a > 0." : y < 0 && s.a > 0 ? "Muốn úp xuống thì a < 0." : now === y ? "" : Math.abs(s.a) > Math.abs(y / (x * x)) ? "Parabol đang hẹp quá, mở rộng ra." : "Parabol đang rộng quá, khép hẹp lại."}`.trim();
  }
  const [p, q] = g;
  const tell = (name, v) => `${v > 0 ? "cao" : "thấp"} hơn ${name} ${cells(v)}`;
  if (p === q && p) return `Đường thẳng đang ${tell("P", p)} và cũng ${tell("Q", q)}. Lệch đều nhau thì chỉ cần đổi b.`;
  if (!p) return `Qua P rồi! Ở vòng Q đường còn ${tell("Q", q)}. ${r.rings[0][0] === 0 ? "Kéo T để nghiêng: điểm B đứng yên nên không rời P." : "Đổi a thì đường xoay quanh B."}`;
  if (!q) return `Qua Q rồi! Ở vòng P đường còn ${tell("P", p)}.`;
  return `Đường thẳng đang ${tell("P", p)}, ${tell("Q", q)}. Lệch khác nhau nghĩa là độ dốc a chưa đúng.`;
}
/** One true sentence about any graph the learner can make. */
export function describe(fn) {
  const r = analyze(fn);
  if (r.degenerate) return r.type === "linear" ? "a = 0: đây không phải hàm số bậc hai. Đồ thị là một đường thẳng, không phải parabol." : "a = 0: đây không phải hàm số bậc hai. Đồ thị là một đường thẳng nằm ngang.";
  if (r.type === "constant") return r.yIntercept === 0 ? "a = 0: đây không phải hàm số bậc nhất. Đồ thị trùng với trục Ox." : "a = 0: đây không phải hàm số bậc nhất. Đồ thị là đường thẳng song song với trục Ox.";
  if (r.type === "linear") return `a = ${num(fn.a)} ${fn.a > 0 ? "> 0: từ trái sang phải đường đi lên, hàm số đồng biến" : "< 0: từ trái sang phải đường đi xuống, hàm số nghịch biến"}. b = ${num(fn.b)}: cắt trục Oy tại (0; ${num(fn.b)}).`;
  const w = Math.abs(fn.a);
  const shape = w > 1 ? "hẹp hơn y = x²" : w < 1 ? "rộng hơn y = x²" : fn.a > 0 ? "cùng hình với y = x²" : "như y = x² lật ngược";
  return `a = ${num(fn.a)} ${fn.a > 0 ? "> 0: bề lõm quay lên" : "< 0: bề lõm quay xuống"}, ${shape}. Đỉnh ${pt(r.vertex.x, r.vertex.y, "I")}, trục đối xứng x ${eq(r.vertex.x)}.`;
}
/** [title, body] for the card. */
export function words(s) {
  const r = roundOf(s), o = picked(s);
  if (r.type === "free") {
    if (s.stars) {
      const list = starList(s), n = list.filter(q => q.hit).length;
      if (s.starsDone) return ["Đủ sao! Đồ thị đi qua tất cả", `${formula(mainFn(s))}. ${s.kind === "linear" ? "Hai điểm là đủ để có một đường thẳng." : "Chỉ một hàm số bậc hai có đồ thị đi qua ba điểm này."} Bấm Treo sao mới để chơi tiếp.`];
      return [`Lái đồ thị qua ${list.length} ngôi sao`, `Đang chạm ${n} trong ${list.length} sao. ${describe(mainFn(s))}`];
    }
    return [s.kind === "linear" ? "Hàm số y = ax + b" : "Hàm số y = ax² + bx + c", describe(mainFn(s))];
  }
  if (r.type === "plot") {
    if (s.pick >= 0) return [o.ok ? "Đúng! Đó chính là đồ thị" : "Chưa đúng. Nhìn hình nhé", o.why];
    if (s.checked && allRight(s)) return r.ask;
    if (s.checked) { const i = r.cols.findIndex((_, k) => !heightOk(s, k)); return ["Còn drone bay sai độ cao", plotHint(r.fn, r.cols[i], s.ys[i])]; }
    if (allPlaced(s)) return ["Đủ drone rồi", "Bấm Kiểm tra để xem từng chiếc có bay đúng lệnh không."];
    return [r.title, r.body];
  }
  if (r.type === "vertex") {
    const t = target(s), order = `Lệnh mới: ${targetText(s)}`;
    if (!s.flown) return [order, r.body];
    if (!s.solved) return [`Lồng đèn chưa trúng đỉnh I(${num(t.h)}; ${num(t.k)})`, vertexWhy(s)];
    if (s.steered) return ["Kéo đỉnh đi đâu cũng được", describe(mainFn(s))];
    return [`Trúng rồi! Đỉnh I(${num(t.h)}; ${num(t.k)})`, vertexWhy(s)];
  }
  if (r.type === "steer") {
    if (!o) return [r.title, r.body];
    if (!s.steered) return [`${o.ok ? "Đúng!" : "Chưa đúng."} ${r.doing}`, o.why];
    if (s.solved && !met(s)) return ["Xong rồi, cứ kéo thử thoải mái", s.job === "meet" ? meetNow(s) : s.job === "narrow" ? describeSquare(s.a) : describe(mainFn(s))];
    if (s.solved) return winWords(s);
    return [r.doing, steerHint(s)];
  }
  if (!o) return [r.title, r.body];
  return [o.ok ? "Đúng rồi!" : "Chưa khớp. Xem hình rồi chọn lại", o.why];
}
function winWords(s) {
  if (s.job === "meet") return s.round === 0
    ? ["Không còn điểm chung", `x² = ${terms([[s.a, "x"], [s.b, ""]])} không có nghiệm, nên hai đồ thị không gặp nhau.`]
    : ["Tiếp xúc! Đúng một điểm chung", "x² = 2x − 1 có nghiệm kép x = 1. Đường thẳng y = 2x − 1 chạm parabol tại (1; 1) rồi không cắt vào trong."];
  if (s.job === "narrow") return ["Qua hết các vòng đèn!", s.a > 1 ? `${formula(mainFn(s))}: a lớn hơn 1 nên hẹp hơn y = x². Mẹo đọc a trên hình: ở x = 1, y chính là a.` : s.a > 0 ? `${formula(mainFn(s))}: a ở giữa 0 và 1 nên rộng hơn y = x². Đỉnh vẫn là O, trục đối xứng vẫn là Oy.` : `${formula(mainFn(s))}: a < 0 nên parabol nằm dưới trục Ox và O là điểm cao nhất.`];
  return ["Qua cả hai vòng đèn!", describe(mainFn(s))];
}
/** "right" | "wrong" | "" for the colour and face of the card. */
export function tone(s) {
  const r = roundOf(s);
  if (r.type === "free") return s.starsDone ? "right" : "";
  if (r.type === "vertex") return !s.flown ? "" : s.solved ? "right" : "wrong";
  if (r.type === "plot" && s.pick < 0) return s.checked && !allRight(s) ? "wrong" : "";
  if (r.type === "steer" && s.steered) return s.solved ? "right" : "";
  return s.pick < 0 ? "" : isRight(s) ? "right" : "wrong";
}

// ---------- untrusted state ----------
export function sanitize(src, base = initialState()) {
  const s = { ...base, ys: [...base.ys], won: [...base.won] };
  if (!src || typeof src !== "object") return s;
  const flag = k => src[k] === true;
  const real = (v, d) => (typeof v === "number" && Number.isFinite(v) ? v : d);
  const int = (v, lo, hi, d) => (Number.isInteger(v) && v >= lo && v <= hi ? v : d);
  if (LIGHTS.includes(src.light)) s.light = src.light;
  if (SKIES.includes(src.sky)) s.sky = src.sky;
  for (const k of ["marks", "mono", "base"]) if (typeof src[k] === "boolean") s[k] = src[k];
  if (Array.isArray(src.won)) s.won = s.won.map((_, i) => int(src.won[i], 0, 65535, 0) & ((1 << GAME[JOBS[i]].length) - 1));
  if (src.kind === "linear") s.kind = "linear";
  startRound(s, src.job, src.round, int(src.vary, 0, 99, 0));
  const r = roundOf(s);
  s.tries = int(src.tries, 0, 999, 0);
  const pick = int(src.pick, 0, options(s).length - 1, -1);
  if (r.type === "free") {
    s.kind = src.kind === "linear" ? "linear" : "quadratic";
    for (const k of knobs(s)) setKnob(s, k.key, real(src[k.key], s[k.key]));
    if (s.kind === "linear") s.c = 0;
    s.stars = int(src.stars, 0, 9999, 0);
    if (s.stars && starList(s).length < (s.kind === "linear" ? 2 : 3)) s.stars = 0;
    s.steered = false;
    s.starsDone = s.stars > 0 && (flag("starsDone") || starList(s).every(q => q.hit));
  } else if (r.type === "plot") {
    if (Array.isArray(src.ys)) r.cols.forEach((_, i) => { if (typeof src.ys[i] === "number") place(s, i, src.ys[i]); });
    s.checked = flag("checked") && allPlaced(s);
    if (pick >= 0 && s.checked && allRight(s)) { s.pick = pick; s.solved = isRight(s); }
  } else if (r.type === "vertex") {
    putLantern(s, real(src.px, 0), real(src.py, 0));
    if (flag("flown")) {
      const { tries } = s;
      fly(s);
      s.tries = tries;
      if (s.solved && flag("steered")) { const v = analyze(Q(s.a, real(src.b, s.b), 0)).vertex; setVertex(s, v.x, real(src.c, s.c) - s.a * v.x * v.x); }
    }
  } else if (r.type === "steer") {
    if (pick >= 0) {
      s.pick = pick;
      if (r.demo) [s.a, s.b] = [r.demo[0], r.demo[1] ?? 0];
      if (flag("steered")) for (const k of knobs(s)) setKnob(s, k.key, real(src[k.key], s[k.key]));
      s.solved = s.steered && (met(s) || (flag("solved") && (s.won[jobNo(s.job)] & (1 << s.round)) !== 0));
    }
  } else if (pick >= 0) { s.pick = pick; s.solved = isRight(s); }
  return s;
}
