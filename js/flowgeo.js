// flowmap(ヒト・モノ・カネ・情報の動きの図)の矢印の経路を決める計算。DOMを使わない(tests/unit.test.mjs で確かめる)。
//
// 入力: 各登場者の四角(x, y, w, h。図の左上が原点のpx)と、動き(from, to)の並び。
// 出力: 動きごとに、2次ベジェ曲線(p0・c・p2)・矢じりの三角形・番号の丸を置く点。
//   - 同じ2者のあいだの動きは、平行な「レーン」に分けて重ならないようにする(往復も別のレーンになる)。
//   - 途中に別の登場者がいて線がぶつかるときは、曲げる向きと大きさを試して、ぶつからない曲線を選ぶ。
//   - 線は登場者の四角の縁で止め、矢じりの分だけ手前で終える。

const MARGIN_START = 3;     // 出発側の四角から線までの隙間
const MARGIN_END = 5;       // 到着側(矢じりの先端と四角のあいだ)
const AVOID = 6;            // 他の登場者の四角をよける余白
export const HEAD_LEN = 12;
export const HEAD_HALF = 6.5;
export const LANE_GAP = 26;

const inflate = (r, m) => ({ x: r.x - m, y: r.y - m, w: r.w + 2 * m, h: r.h + 2 * m });
const inside = (p, r) => p.x >= r.x && p.x <= r.x + r.w && p.y >= r.y && p.y <= r.y + r.h;
export const centerOf = (r) => ({ x: r.x + r.w / 2, y: r.y + r.h / 2 });
const lerp = (a, b, t) => ({ x: a.x + (b.x - a.x) * t, y: a.y + (b.y - a.y) * t });

/** 2次ベジェ曲線上の点 */
export function quadPoint(p0, c, p2, t) {
  const a = lerp(p0, c, t);
  const b = lerp(c, p2, t);
  return lerp(a, b, t);
}
/** 2次ベジェ曲線の接線(向き。長さは1に直す) */
export function quadTangent(p0, c, p2, t) {
  const x = 2 * ((1 - t) * (c.x - p0.x) + t * (p2.x - c.x));
  const y = 2 * ((1 - t) * (c.y - p0.y) + t * (p2.y - c.y));
  const L = Math.hypot(x, y) || 1;
  return { x: x / L, y: y / L };
}
/** t0〜t1 の部分だけを取り出した2次ベジェ曲線 */
export function quadSlice(p0, c, p2, t0, t1) {
  const q0 = quadPoint(p0, c, p2, t0);
  const q2 = quadPoint(p0, c, p2, t1);
  const k = t1 - t0;
  const cx = (1 - t0) * (c.x - p0.x) + t0 * (p2.x - c.x);
  const cy = (1 - t0) * (c.y - p0.y) + t0 * (p2.y - c.y);
  return { p0: q0, c: { x: q0.x + k * cx, y: q0.y + k * cy }, p2: q2 };
}

/** 2点を結ぶ曲線。lane=平行移動(px。nref の向きが正)、bend=曲げ(px。曲線の頂点が直線からずれる量) */
function curveBetween(a, b, nref, lane, bend) {
  const p0 = { x: a.x + nref.x * lane, y: a.y + nref.y * lane };
  const p2 = { x: b.x + nref.x * lane, y: b.y + nref.y * lane };
  const mid = lerp(p0, p2, 0.5);
  return { p0, c: { x: mid.x + nref.x * bend * 2, y: mid.y + nref.y * bend * 2 }, p2 };
}

/** 曲線のうち、出発の四角を出たところ〜到着の四角に入る手前までの t の範囲 */
function clipRange(q, ra, rb) {
  const A = inflate(ra, MARGIN_START);
  const B = inflate(rb, MARGIN_END);
  const N = 120;
  let t0 = null;
  for (let i = 0; i <= N; i++) { if (!inside(quadPoint(q.p0, q.c, q.p2, i / N), A)) { t0 = i / N; break; } }
  let t1 = null;
  for (let i = N; i >= 0; i--) { if (!inside(quadPoint(q.p0, q.c, q.p2, i / N), B)) { t1 = i / N; break; } }
  if (t0 == null || t1 == null || t1 - t0 < 0.05) return null;
  // 境目を細かく詰める
  let lo = Math.max(t0 - 1 / N, 0);
  let hi = t0;
  for (let k = 0; k < 14; k++) { const m = (lo + hi) / 2; if (inside(quadPoint(q.p0, q.c, q.p2, m), A)) lo = m; else hi = m; }
  t0 = hi;
  lo = t1; hi = Math.min(t1 + 1 / N, 1);
  for (let k = 0; k < 14; k++) { const m = (lo + hi) / 2; if (inside(quadPoint(q.p0, q.c, q.p2, m), B)) hi = m; else lo = m; }
  t1 = lo;
  return t1 - t0 < 0.05 ? null : [t0, t1];
}

/** 他の登場者の四角にぶつかる点の数(曲線を細かく調べる) */
function collisions(q, t0, t1, others) {
  let n = 0;
  const N = 36;
  for (let i = 1; i < N; i++) {
    const p = quadPoint(q.p0, q.c, q.p2, t0 + ((t1 - t0) * i) / N);
    for (const r of others) if (inside(p, r)) { n++; break; }
  }
  return n;
}

/** 曲線の頂点付近が図の外に出る量(px) */
function overflowOf(q, W, H) {
  let worst = 0;
  for (let i = 0; i <= 20; i++) {
    const p = quadPoint(q.p0, q.c, q.p2, i / 20);
    worst = Math.max(worst, -p.x, p.x - W, -p.y, p.y - H);
  }
  return Math.max(worst, 0);
}

/**
 * 動きの経路を計算する。
 * rects: { 登場者id: {x,y,w,h} }  flows: [{from, to}]  W,H: 図の大きさ(px)
 * 戻り値: flows と同じ長さの配列。経路を引けない(同じ場所など)ときは null
 *   { p0, c, p2, head:[[x,y]×3], mid:{x,y}, lane, bend, hits }
 */
export function planFlows({ rects, flows, W, H }) {
  const ids = Object.keys(rects);
  // 同じ2者のあいだの動きをまとめて、レーン番号を振る(2者の順は rects の並びで決める)
  const order = new Map(ids.map((id, i) => [id, i]));
  const groups = new Map();
  flows.forEach((f, i) => {
    if (!rects[f.from] || !rects[f.to] || f.from === f.to) return;
    const [lo, hi] = order.get(f.from) < order.get(f.to) ? [f.from, f.to] : [f.to, f.from];
    const key = `${lo}\u0000${hi}`;
    if (!groups.has(key)) groups.set(key, { lo, hi, list: [] });
    groups.get(key).list.push(i);
  });
  const out = flows.map(() => null);
  for (const g of groups.values()) {
    const ca = centerOf(rects[g.lo]);
    const cb = centerOf(rects[g.hi]);
    const L = Math.hypot(cb.x - ca.x, cb.y - ca.y);
    if (L < 1) continue;
    const u = { x: (cb.x - ca.x) / L, y: (cb.y - ca.y) / L };
    const nref = { x: -u.y, y: u.x };
    const k = g.list.length;
    const others = ids.filter((id) => id !== g.lo && id !== g.hi).map((id) => inflate(rects[id], AVOID));
    g.list.forEach((fi, idx) => {
      const f = flows[fi];
      const lane = (idx - (k - 1) / 2) * LANE_GAP;
      const a = centerOf(rects[f.from]);
      const b = centerOf(rects[f.to]);
      // 曲げの候補: まっすぐ → 小さい曲げから順に、上下(左右)両側を細かく試す
      const cands = [0];
      for (const m of [22, 34, 46, 58, 70, 84, 100, 120, 145, 175]) cands.push(m, -m);
      let best = null;
      for (const bend of cands) {
        const q = curveBetween(a, b, nref, lane, bend);
        const range = clipRange(q, rects[f.from], rects[f.to]);
        if (!range) continue;
        const hits = collisions(q, range[0], range[1], others);
        const over = overflowOf(q, W, H);
        const score = hits * 1000 + (over > 2 ? 500 + over : 0) + Math.abs(bend) * 0.6;
        if (!best || score < best.score) best = { q, range, hits, bend, score };
        if (hits === 0 && over <= 2 && bend === 0) break; // まっすぐで通れるなら、それが一番
      }
      if (!best) return;
      const { q, range } = best;
      const tip = quadPoint(q.p0, q.c, q.p2, range[1]);
      // 線は矢じりの長さの6割だけ手前で終える(矢じりの先がはみ出さないように)
      let tEnd = range[1];
      for (let i = 0; i < 80 && tEnd > range[0]; i++) {
        const p = quadPoint(q.p0, q.c, q.p2, tEnd);
        if (Math.hypot(p.x - tip.x, p.y - tip.y) >= HEAD_LEN * 0.6) break;
        tEnd -= 0.005;
      }
      const line = quadSlice(q.p0, q.c, q.p2, range[0], tEnd);
      const dir = quadTangent(q.p0, q.c, q.p2, range[1]);
      const nrm = { x: -dir.y, y: dir.x };
      const base = { x: tip.x - dir.x * HEAD_LEN, y: tip.y - dir.y * HEAD_LEN };
      out[fi] = {
        ...line,
        head: [[tip.x, tip.y], [base.x + nrm.x * HEAD_HALF, base.y + nrm.y * HEAD_HALF], [base.x - nrm.x * HEAD_HALF, base.y - nrm.y * HEAD_HALF]],
        mid: quadPoint(q.p0, q.c, q.p2, (range[0] + range[1]) / 2),
        lane, bend: best.bend, hits: best.hits,
        at: (f) => quadPoint(q.p0, q.c, q.p2, range[0] + (range[1] - range[0]) * f), // 矢印の上の位置(0=出発側、1=矢じりの先)
      };
    });
  }
  return out;
}

/**
 * 番号の丸を置く点を決める。既定は矢印の真ん中。ほかの丸や登場者に重なるときは、矢印の上でずらす。
 * plans: planFlows の戻り値  rects: 登場者の四角  戻り値: plans と同じ長さの [{x,y}|null]
 */
export function placeBadges(plans, rects, size = 28, bounds = null) {
  const nodes = Object.values(rects).map((r) => inflate(r, 2));
  // 矢じり(どの矢印の先端も)を丸で隠さない。丸の半径+矢じりの大きさぶん離す
  const heads = plans.filter((p) => p && p.head).map((p) => ({ x: (p.head[0][0] + p.head[1][0] + p.head[2][0]) / 3, y: (p.head[0][1] + p.head[1][1] + p.head[2][1]) / 3 }));
  const nearHead = (pt) => heads.some((h) => Math.hypot(h.x - pt.x, h.y - pt.y) < size * 0.75);
  const placed = [];
  const gapOf = (pt) => placed.reduce((m, q) => Math.min(m, Math.hypot(q.x - pt.x, q.y - pt.y)), Infinity);
  const ALONG = [0.5, 0.4, 0.6, 0.3, 0.7, 0.22, 0.78, 0.15, 0.85];
  const out = plans.map(() => null);
  // 1回目: 線の上で、登場者・矢じり・ほかの丸のどれとも重ならない点に置けるものから置く
  plans.forEach((p, i) => {
    if (!p) return;
    for (const f of ALONG) {
      const pt = p.at(f);
      if (nodes.some((r) => inside(pt, r)) || nearHead(pt)) continue;
      if (gapOf(pt) >= size) { out[i] = pt; placed.push(pt); return; }
    }
  });
  // 2回目: 残り(矢印が短いなど)は、線の横へずらした点も候補にして、いちばんよい所に置く
  plans.forEach((p, i) => {
    if (!p || out[i]) return;
    let top = null;
    const consider = (pt, extra) => {
      const gap = gapOf(pt);
      const outside = bounds && (pt.x < size / 2 || pt.y < size / 2 || pt.x > bounds.W - size / 2 || pt.y > bounds.H - size / 2);
      const score = (nodes.some((r) => inside(pt, r)) ? 1000 : 0) + (outside ? 800 : 0) + (gap < size ? 300 + (size - gap) * 10 : 0)
        + (nearHead(pt) ? 100 : 0) + extra;
      if (!top || score < top.score) top = { pt, score };
    };
    for (const f of [0.5, 0.35, 0.65]) {
      const a = p.at(Math.max(0, f - 0.05)), b = p.at(Math.min(1, f + 0.05));
      const L = Math.hypot(b.x - a.x, b.y - a.y) || 1;
      const n = { x: -(b.y - a.y) / L, y: (b.x - a.x) / L };
      const m = p.at(f);
      for (const k of [0.7, -0.7, 1.05, -1.05]) consider({ x: m.x + n.x * k * size, y: m.y + n.y * k * size }, Math.abs(k) * 5);
    }
    for (const f of ALONG) consider(p.at(f), 0);
    out[i] = top.pt;
    placed.push(top.pt);
  });
  return out;
}

/** 2次ベジェ曲線の SVG パス文字列 */
export const pathOf = (q) => `M${q.p0.x.toFixed(1)} ${q.p0.y.toFixed(1)}Q${q.c.x.toFixed(1)} ${q.c.y.toFixed(1)} ${q.p2.x.toFixed(1)} ${q.p2.y.toFixed(1)}`;

/** 正規分布の分位点(確率 p → z 値)。分布の図の区切り位置に使う。Acklam の近似 */
export function normInv(p) {
  if (p <= 0) return -Infinity;
  if (p >= 1) return Infinity;
  const a = [-3.969683028665376e+01, 2.209460984245205e+02, -2.759285104469687e+02, 1.383577518672690e+02, -3.066479806614716e+01, 2.506628277459239e+00];
  const b = [-5.447609879822406e+01, 1.615858368580409e+02, -1.556989798598866e+02, 6.680131188771972e+01, -1.328068155288572e+01];
  const c = [-7.784894002430293e-03, -3.223964580411365e-01, -2.400758277161838e+00, -2.549732539343734e+00, 4.374664141464968e+00, 2.938163982698783e+00];
  const d = [7.784695709041462e-03, 3.224671290700398e-01, 2.445134137142996e+00, 3.754408661907416e+00];
  const lo = 0.02425;
  if (p < lo) {
    const q = Math.sqrt(-2 * Math.log(p));
    return (((((c[0] * q + c[1]) * q + c[2]) * q + c[3]) * q + c[4]) * q + c[5]) / ((((d[0] * q + d[1]) * q + d[2]) * q + d[3]) * q + 1);
  }
  if (p > 1 - lo) {
    const q = Math.sqrt(-2 * Math.log(1 - p));
    return -(((((c[0] * q + c[1]) * q + c[2]) * q + c[3]) * q + c[4]) * q + c[5]) / ((((d[0] * q + d[1]) * q + d[2]) * q + d[3]) * q + 1);
  }
  const q = p - 0.5;
  const r = q * q;
  return (((((a[0] * r + a[1]) * r + a[2]) * r + a[3]) * r + a[4]) * r + a[5]) * q / (((((b[0] * r + b[1]) * r + b[2]) * r + b[3]) * r + b[4]) * r + 1);
}
