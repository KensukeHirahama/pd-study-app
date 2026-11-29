// 図解(スキーマ v3)の新しい種類: stages・relation・nest・beforeafter・funnel・distribution・spectrum、輪の形の cycle、比較表(compare)。
// 流れ・矢印の位置を測って描く flowmap は flowmap.js。形の定義は CONTENT_SCHEMA.md、内容側の検査は tools/content_schema.py。
//
// 描き方の方針:
//   - 文字は HTML(用語ポップアップが効く)。矢印・輪・山形などの「形」だけ SVG か CSS(clip-path・border)で描く。
//   - style 属性は CSP で止められるので、位置・色の変数は el.style.setProperty(figtext.js の sty)で付ける。
//   - 絵だけで意味を持つ部分は aria-hidden にし、同じ内容を文(sr-only)や一覧で読めるようにする。
import { h, svg } from './dom.js';
import { text, arr, obj, num, inline, prose, sty } from './figtext.js';
import { iconNode } from './icons.js';
import { normInv } from './flowgeo.js';

// ---- 段階で濃くなる色(CSS の --r0〜--r5 と、その上の文字色 --r0i〜--r5i) ----
const RAMP = { 1: [2], 2: [1, 5], 3: [0, 3, 5], 4: [0, 1, 3, 5], 5: [0, 1, 2, 4, 5], 6: [0, 1, 2, 3, 4, 5] };
/** n 個のうち i 番目の色の段(0〜5)。n が6を超えるときは等間隔 */
export function rampIdx(i, n) {
  const t = RAMP[n];
  return t ? t[i] : Math.round((i * 5) / Math.max(n - 1, 1));
}
const toneOf = (el, idx) => sty(el, { '--c': `var(--r${idx})`, '--ci': `var(--r${idx}i)` });

/** 幅が変わるたびに fn を呼ぶ(最初の1回も)。絵の位置を測り直す図(輪・軸)が使う */
function onWidth(el, fn) {
  let raf = 0;
  const run = () => { raf = 0; if (el.clientWidth) fn(el.clientWidth); };
  const schedule = () => { if (raf) cancelAnimationFrame(raf); raf = requestAnimationFrame(run); };
  if (typeof ResizeObserver === 'function') new ResizeObserver(schedule).observe(el);
  else { setTimeout(run, 0); window.addEventListener('resize', schedule); }
}

const srOnly = (t) => h('span', { class: 'sr-only' }, t);

// ---- 比較表(compare。relation の下の表にも使う) ----
export function compare(b) {
  const cols = arr(b.columns).map(text);
  const rows = arr(b.rows).map((r) => arr(r));
  // 狭い画面では行ごとのカードに変える。そのとき表の意味が消えないよう、役割を明示する
  return h('table', { class: 'cmp', role: 'table' },
    h('thead', { role: 'rowgroup' }, h('tr', { role: 'row' }, cols.map((c) => h('th', { scope: 'col', role: 'columnheader' }, inline(c))))),
    h('tbody', { role: 'rowgroup' }, rows.map((r) => h('tr', { role: 'row' },
      cols.map((c, i) => (i === 0
        ? h('th', { scope: 'row', role: 'rowheader', class: 'cmp-key' }, prose(r[i]))
        : h('td', { role: 'cell', dataset: { col: c } }, prose(r[i]))))))));
}

// ---- stages: 段階・発展。左→右(スマホは上→下)で色が濃くなる。下にグラデーションの軸、段の範囲にかぎ括弧 ----
function stages(b) {
  const st = arr(b.stages).map(obj).filter((s) => text(s.label));
  const n = st.length;
  const idx = st.map((_, i) => rampIdx(i, n));
  const brks = arr(b.brackets).map(obj)
    .filter((k) => Number.isInteger(k.from) && Number.isInteger(k.to) && k.from >= 0 && k.to < n && k.from < k.to && text(k.label)).slice(0, 2);
  // 重なる括弧は別の列(スロット)に置く
  const ends = [];
  const placed = brks.map((k) => {
    let s = ends.findIndex((e) => e < k.from);
    if (s < 0) { s = ends.length; ends.push(-1); }
    ends[s] = k.to;
    return { ...k, slot: s };
  });
  const ol = h('ol', { class: 'stg', role: 'list', dataset: { n: String(n), slots: String(ends.length) } });
  sty(ol, { '--n': n });
  st.forEach((s, i) => {
    const li = h('li', { class: 'stg-card' },
      h('div', { class: 'stg-head' }, s.icon ? iconNode(text(s.icon), 22, 'stg-ico') : null, h('strong', { class: 'stg-label' }, inline(s.label))),
      h('div', { class: 'stg-body' },
        text(s.desc) ? h('div', { class: 'stg-desc' }, prose(s.desc)) : null,
        text(s.example) ? h('div', { class: 'stg-ex' }, h('span', { class: 'stg-ex-k' }, '例'), h('div', { class: 'stg-ex-v' }, prose(s.example))) : null));
    toneOf(li, idx[i]);
    sty(li, { '--i': i, '--cn': i + 1 < n ? `var(--r${idx[i + 1]})` : null });
    ol.appendChild(li);
  });
  placed.forEach((k) => {
    const li = h('li', { class: 'stg-brk', 'aria-hidden': 'true' }, h('span', { class: 'stg-brk-label' }, text(k.label)));
    sty(li, { '--from': k.from, '--to': k.to, '--slot': k.slot });
    ol.appendChild(li);
  });
  const axis = obj(b.axis);
  const axisNode = text(axis.from) || text(axis.to)
    ? h('div', { class: 'stg-axis' },
      h('div', { class: 'stg-axis-ends' }, h('span', { class: 'stg-axis-from' }, inline(axis.from)), h('span', { class: 'stg-axis-to' }, inline(axis.to))),
      sty(h('div', { class: 'stg-axis-bar', 'aria-hidden': 'true' }), { '--a0': `var(--r${idx[0] ?? 0})`, '--a1': `var(--r${idx[n - 1] ?? 5})` }))
    : null;
  const sr = [];
  if (text(axis.from) || text(axis.to)) sr.push(`${st.length ? '左から右へ(スマホでは上から下へ)' : ''}${text(axis.from)}から${text(axis.to)}へ進みます。`);
  placed.forEach((k) => sr.push(`「${text(st[k.from].label)}」から「${text(st[k.to].label)}」まで: ${text(k.label)}。`));
  return h('div', { class: 'stg-wrap' }, ol, axisNode, sr.length ? h('p', { class: 'sr-only' }, sr.join('')) : null);
}

// ---- relation: 2〜3つの概念の関係。パネル同士をラベル付きの太い矢印で結ぶ ----
function relation(b) {
  const ents = arr(b.entities).map(obj).filter((e) => text(e.id) && text(e.label)).slice(0, 3);
  const at = new Map(ents.map((e, i) => [text(e.id), i]));
  const links = arr(b.links).map(obj).filter((l) => at.has(text(l.from)) && at.has(text(l.to)) && text(l.from) !== text(l.to) && text(l.label));
  const panel = (e, i) => {
    const lines = arr(e.lines).map(obj).filter((l) => text(l.k) && text(l.v));
    return h('div', { class: 'rel-panel', dataset: { i: String(i) } },
      h('div', { class: 'rel-top' },
        h('div', { class: 'rel-titles' }, h('strong', { class: 'rel-name' }, inline(e.label)), text(e.sub) ? h('span', { class: 'rel-sub' }, inline(e.sub)) : null),
        e.icon ? h('span', { class: 'rel-ico' }, iconNode(text(e.icon), 40, 'rel-ico-svg')) : null),
      h('dl', { class: 'rel-lines' },
        lines.map((l) => h('div', { class: 'rel-line' }, h('dt', null, inline(l.k)), h('dd', null, prose(l.v)))),
        text(e.metaphor) ? h('div', { class: 'rel-line rel-meta' }, h('dt', null, '比喩'), h('dd', null, prose(e.metaphor))) : null));
  };
  const parts = [];
  ents.forEach((e, i) => {
    parts.push(panel(e, i));
    if (i + 1 < ents.length) {
      const here = links.filter((l) => Math.min(at.get(text(l.from)), at.get(text(l.to))) === i);
      parts.push(h('div', { class: 'rel-gap', 'aria-hidden': 'true', dataset: { n: String(here.length) } },
        here.map((l, k) => h('div', { class: 'rel-arrow', dataset: { fwd: at.get(text(l.from)) < at.get(text(l.to)) ? '1' : '0', tone: text(l.tone) === 'soft' || k > 0 ? 'soft' : 'main' } },
          h('span', { class: 'rel-arrow-text' }, text(l.label))))));
    }
  });
  const by = new Map(ents.map((e) => [text(e.id), text(e.label)]));
  const sr = links.map((l) => `${by.get(text(l.from))}から${by.get(text(l.to))}へ: ${text(l.label)}。`).join('');
  const tb = obj(b.table);
  const table = arr(tb.columns).length && arr(tb.rows).length ? h('div', { class: 'rel-table' }, compare(tb)) : null;
  return h('div', { class: 'rel-wrap' },
    h('div', { class: 'rel', dataset: { n: String(ents.length) } }, parts),
    sr ? h('p', { class: 'sr-only' }, sr) : null, table);
}

// ---- nest: 包含(入れ子)。外側が内側を含む ----
function nestBox(n, depth) {
  const node = obj(n);
  const kids = arr(node.children).map(obj).filter((k) => text(k.label));
  const box = h('div', { class: `nest nest-d${depth}` },
    h('div', { class: 'nest-head' }, h('strong', { class: 'nest-label' }, inline(node.label)), text(node.note) ? h('div', { class: 'nest-note' }, prose(node.note)) : null),
    kids.length && depth < 2
      ? [srOnly('この中に含まれるもの: '), h('ul', { class: kids.some((k) => arr(k.children).length) ? 'nest-kids nest-deep' : 'nest-kids', role: 'list', dataset: { n: String(kids.length) } },
        kids.map((k) => h('li', { class: 'nest-item' }, nestBox(k, depth + 1))))]
      : null);
  toneOf(box, [0, 1, 2][Math.min(depth, 2)]);
  return box;
}
const nest = (b) => h('div', { class: 'nest-wrap' }, nestBox(b.root, 0));

// ---- beforeafter: 変化の前後。中央に変化の矢印。指標の前後を棒で比べる ----
/** 「2,400円」→ {pre:'', n:2400, suf:'円'}。数字が読めなければ null */
export function parseQty(s) {
  const m = /^\s*([^\d\-.]*?)(-?\d[\d,]*(?:\.\d+)?)\s*(.*?)\s*$/.exec(text(s));
  if (!m) return null;
  const n = Number(m[2].replace(/,/g, ''));
  return Number.isFinite(n) ? { pre: m[1].trim(), n, suf: m[3] } : null;
}

function baPanel(side, kind) {
  const d = obj(side);
  const items = arr(d.items).map(text).filter(Boolean);
  return h('div', { class: `ba-panel ba-${kind}` },
    h('div', { class: 'ba-top' },
      h('div', { class: 'ba-tag' }, kind === 'before' ? '前' : '後'),
      h('strong', { class: 'ba-name' }, inline(d.label)),
      d.icon ? h('span', { class: 'ba-ico' }, iconNode(text(d.icon), 34, 'ba-ico-svg')) : null),
    items.length ? h('ul', { class: 'ba-items', role: 'list' }, items.map((t) => h('li', null, inline(t)))) : null);
}

function baMetric(m) {
  const d = obj(m);
  const a = parseQty(d.before);
  const z = parseQty(d.after);
  const bars = a && z && a.pre === z.pre && a.suf === z.suf && a.n >= 0 && z.n >= 0 && Math.max(a.n, z.n) > 0;
  const top = bars ? Math.max(a.n, z.n) : 1;
  const row = (k, v, cls, qty) => h('div', { class: `ba-row ba-row-${cls}` },
    h('span', { class: 'ba-row-k' }, k),
    bars ? sty(h('span', { class: 'ba-bar', 'aria-hidden': 'true' }), { '--w': `${Math.max((qty.n / top) * 100, 3).toFixed(1)}%` }) : null,
    h('strong', { class: 'ba-row-v' }, inline(v)));
  return h('div', { class: 'ba-metric' }, h('dt', null, inline(d.label)),
    h('dd', null, row('前', d.before, 'before', a), row('後', d.after, 'after', z)));
}

function beforeafter(b) {
  const metrics = arr(b.metrics).map(obj).filter((m) => text(m.label) && text(m.before) && text(m.after));
  return h('div', { class: 'ba-wrap' },
    h('div', { class: 'ba' },
      baPanel(b.before, 'before'),
      h('div', { class: 'ba-change', 'aria-hidden': 'true' }, h('span', { class: 'ba-change-text' }, text(b.change))),
      baPanel(b.after, 'after')),
    h('p', { class: 'sr-only' }, `「${text(obj(b.before).label)}」から「${text(obj(b.after).label)}」へ変わります。変化: ${text(b.change)}。`),
    metrics.length ? h('dl', { class: 'ba-metrics' }, metrics.map(baMetric)) : null);
}

// ---- funnel: 段階で絞られる・広がる量。棒の幅が量に比例する ----
function funnel(b) {
  const steps = arr(b.steps).map(obj).filter((s) => text(s.label) && num(s.value) != null);
  const top = Math.max(...steps.map((s) => s.value), 0) || 1;
  const n = steps.length;
  const fmt = (v) => (Number.isInteger(v) ? v.toLocaleString('ja-JP') : String(v));
  return h('ol', { class: 'fn', role: 'list', dataset: { n: String(n) } },
    steps.map((s, i) => {
      const li = h('li', { class: 'fn-step' },
        h('div', { class: 'fn-line' },
          h('strong', { class: 'fn-label' }, inline(s.label)),
          h('span', { class: 'fn-val' }, `${fmt(s.value)}${text(s.unit)}`)),
        sty(h('div', { class: 'fn-bar', 'aria-hidden': 'true' }), { '--w': `${Math.max((s.value / top) * 100, 2).toFixed(1)}%` }),
        text(s.note) ? h('div', { class: 'fn-note' }, prose(s.note)) : null,
        i > 0 && steps[i - 1].value > 0 ? h('div', { class: 'fn-rate' }, `前の段の ${Math.round((s.value / steps[i - 1].value) * 100)}%`) : null);
      toneOf(li, rampIdx(i, n));
      return li;
    }));
}

// ---- distribution: 分布・普及(山形)。割合で区切り、間に「溝」を入れられる ----
const DS = { W: 600, H: 150, base: 150, peak: 118, zMax: 3 };
const dens = (z) => Math.exp((-z * z) / 2);
const dsX = (z) => ((z + DS.zMax) / (2 * DS.zMax)) * DS.W;
const dsY = (z) => DS.base - dens(z) * DS.peak;

function distribution(b) {
  const segs = arr(b.segments).map(obj).filter((s) => text(s.label) && num(s.pct) != null && s.pct > 0);
  const n = segs.length;
  const total = segs.reduce((a, s) => a + s.pct, 0) || 1;
  // 区切り: 累積割合 → 正規分布の z 値(面積が割合になる)
  const zs = [-DS.zMax];
  let cum = 0;
  segs.forEach((s, i) => {
    cum += s.pct / total;
    zs.push(i === n - 1 ? DS.zMax : Math.min(Math.max(normInv(Math.min(cum, 1)), -DS.zMax), DS.zMax));
  });
  const root = svg('svg', { class: 'ds-svg', viewBox: `0 0 ${DS.W} ${DS.H}`, preserveAspectRatio: 'none', 'aria-hidden': 'true', focusable: 'false' });
  const plot = h('div', { class: 'ds-plot', 'aria-hidden': 'true' }, root);
  segs.forEach((s, i) => {
    const a = zs[i];
    const z = zs[i + 1];
    if (z <= a) return;
    const pts = [`${dsX(a).toFixed(1)},${DS.base}`];
    const steps = Math.max(Math.ceil((z - a) / 0.05), 2);
    for (let k = 0; k <= steps; k++) { const zz = a + ((z - a) * k) / steps; pts.push(`${dsX(zz).toFixed(1)},${dsY(zz).toFixed(1)}`); }
    pts.push(`${dsX(z).toFixed(1)},${DS.base}`);
    const poly = svg('polygon', { class: 'ds-seg', points: pts.join(' ') });
    sty(poly, { '--c': `var(--r${rampIdx(i, n)})` });
    root.appendChild(poly);
    const mid = (a + z) / 2;
    const badge = h('span', { class: 'ds-no' }, String(i + 1));
    sty(badge, { '--c': `var(--r${rampIdx(i, n)})`, '--ci': `var(--r${rampIdx(i, n)}i)`, left: `${((dsX(mid) / DS.W) * 100).toFixed(2)}%`, top: `${(dsY(mid) - 15).toFixed(1)}px` });
    plot.appendChild(badge);
  });
  root.appendChild(svg('path', { class: 'ds-edge', d: `M${dsX(-DS.zMax)} ${dsY(-DS.zMax).toFixed(1)}` + Array.from({ length: 121 }, (_, k) => { const zz = -DS.zMax + (k * 2 * DS.zMax) / 120; return `L${dsX(zz).toFixed(1)} ${dsY(zz).toFixed(1)}`; }).join('') }));
  root.appendChild(svg('line', { class: 'ds-base', x1: 0, y1: DS.base, x2: DS.W, y2: DS.base }));
  const gap = obj(b.gap);
  const gi = Number.isInteger(gap.after) && gap.after >= 0 && gap.after < n - 1 && text(gap.label) ? gap.after : -1;
  if (gi >= 0) {
    const band = h('div', { class: 'ds-gap' }, h('span', { class: 'ds-gap-label' }, text(gap.label)));
    sty(band, { left: `${((dsX(zs[gi + 1]) / DS.W) * 100).toFixed(2)}%` });
    plot.appendChild(band);
  }
  const legend = h('ol', { class: 'ds-legend', role: 'list' }, segs.map((s, i) => {
    const li = h('li', { class: 'ds-leg' }, h('span', { class: 'ds-leg-no' }, String(i + 1)), h('strong', { class: 'ds-leg-name' }, inline(s.label)),
      h('span', { class: 'ds-leg-pct' }, `${Number.isInteger(s.pct) ? s.pct : s.pct.toFixed(1).replace(/\.0$/, '')}%`));
    toneOf(li, rampIdx(i, n));
    return li;
  }));
  const sr = gi >= 0 ? `「${text(segs[gi].label)}」と「${text(segs[gi + 1].label)}」のあいだに、${text(gap.label)}(溝)があります。` : '';
  return h('div', { class: 'ds' }, plot, legend, sr ? h('p', { class: 'sr-only' }, sr) : null);
}

// ---- spectrum: 1本の軸の上に項目を置く ----
function spectrum(b) {
  const axis = obj(b.axis);
  const items = arr(b.items).map(obj).filter((i) => text(i.label) && num(i.pos) != null).map((i) => ({ ...i, pos: Math.min(Math.max(i.pos, 0), 100) }));
  const order = items.map((it, i) => ({ it, i })).sort((a, z) => a.it.pos - z.it.pos);
  const tags = items.map((it, i) => h('div', { class: 'sp-tag' }, h('span', { class: 'sp-no' }, String(i + 1)), h('span', { class: 'sp-name' }, text(it.label))));
  const stems = items.map(() => h('span', { class: 'sp-stem' }));
  const dots = items.map((it) => sty(h('span', { class: 'sp-dot' }), { left: `${it.pos}%` }));
  const bar = h('div', { class: 'sp-bar' });
  const stage = h('div', { class: 'sp-stage', 'aria-hidden': 'true' }, tags, stems, bar, dots);
  // 札を、軸の上と下に、重ならないように段(レーン)へ分けて置く(幅を測ってから)。
  // 札どうしが重ならず、別の札の下を線(軸への足)が通り抜けないところを、軸に近い段から探す
  onWidth(stage, (W) => {
    const LANE = 36;
    const placed = [];
    for (const { i } of order) {
      const w = tags[i].offsetWidth;
      const sx = (items[i].pos / 100) * W;
      const x = Math.min(Math.max(sx - w / 2, 0), Math.max(W - w, 0));
      let pick = null;
      for (let lane = 0; lane < 8 && !pick; lane++) {
        for (const side of ['up', 'down']) {
          const bad = placed.some((p) => {
            if (p.side !== side) return false;
            if (p.lane === lane) return x < p.x + p.w + 6 && p.x < x + w + 6;
            if (p.lane < lane) return sx > p.x - 4 && sx < p.x + p.w + 4;   // 自分の足が、軸に近い札の下を通る
            return p.sx > x - 4 && p.sx < x + w + 4;                         // 遠い札の足が、自分の下を通る
          });
          if (!bad) { pick = { i, x, w, sx, lane, side }; break; }
        }
      }
      placed.push(pick || { i, x, w, sx, lane: 0, side: 'up' });
    }
    const up = Math.max(1, ...placed.filter((p) => p.side === 'up').map((p) => p.lane + 1));
    const down = Math.max(0, ...placed.filter((p) => p.side === 'down').map((p) => p.lane + 1));
    sty(stage, { '--up': up, '--down': down });
    for (const p of placed) {
      const barTop = up * LANE + 10;
      const top = p.side === 'up' ? (up - 1 - p.lane) * LANE : barTop + 14 + 16 + p.lane * LANE;
      sty(tags[p.i], { left: `${p.x.toFixed(1)}px`, top: `${top}px` });
      sty(stems[p.i], p.side === 'up'
        ? { left: `${p.sx.toFixed(1)}px`, top: `${top + 30}px`, height: `${barTop - top - 30}px` }
        : { left: `${p.sx.toFixed(1)}px`, top: `${barTop + 14}px`, height: `${top - barTop - 14}px` });
    }
    stage.dataset.laid = '1';
  });
  const near = (p) => (p <= 33 ? `${text(axis.from)}に近い` : p >= 67 ? `${text(axis.to)}に近い` : 'ちょうど中間');
  const hasNote = items.some((i) => text(i.note));
  const list = h('ol', { class: `sp-list${hasNote ? '' : ' sr-only'}`, role: 'list' }, items.map((it, i) => h('li', { class: 'sp-item' },
    h('span', { class: 'sp-no', 'aria-hidden': 'true' }, String(i + 1)),
    h('div', { class: 'sp-item-body' }, h('strong', null, inline(it.label)), srOnly(`(${near(it.pos)})`), text(it.note) ? h('span', { class: 'sp-item-note' }, inline(it.note)) : null))));
  return h('div', { class: 'sp' },
    h('div', { class: 'sp-ends' }, h('span', { class: 'sp-from' }, inline(axis.from)), h('span', { class: 'sp-line', 'aria-hidden': 'true' }), h('span', { class: 'sp-to' }, inline(axis.to))),
    stage, list);
}

// ---- cycle: 輪(楕円)の上に段を並べ、弧の矢印で回る ----
const clamp = (v, lo, hi) => Math.min(Math.max(v, lo), hi);
export function cycleRing(steps, center) {
  const n = steps.length;
  const pills = steps.map((s, i) => h('div', { class: 'cy-pill' }, h('span', { class: 'cy-no' }, String(i + 1)), h('strong', { class: 'cy-label' }, text(s.label))));
  const overlay = svg('svg', { class: 'cy-svg', 'aria-hidden': 'true', focusable: 'false' });
  const mid = text(center) ? h('div', { class: 'cy-center' }, text(center)) : null;
  const stage = h('div', { class: 'cy-stage', 'aria-hidden': 'true', dataset: { n: String(n) } }, overlay, mid, pills);
  onWidth(stage, (W) => {
    const pw = clamp(Math.round(W * 0.31), 84, 140);
    pills.forEach((p) => sty(p, { width: `${pw}px` }));
    const ph = Math.max(...pills.map((p) => p.offsetHeight), 40);
    const rx = Math.max((W - pw) / 2 - 8, 40);
    const ry = n <= 4 ? Math.min(rx, 130) : Math.min(rx * 1.22, 170);
    const H = Math.round(2 * ry + ph + 24);
    const cx = W / 2;
    const cy = H / 2;
    sty(stage, { height: `${H}px` });
    overlay.replaceChildren();
    overlay.setAttribute('width', String(W));
    overlay.setAttribute('height', String(H));
    overlay.setAttribute('viewBox', `0 0 ${W} ${H}`);
    overlay.appendChild(svg('ellipse', { class: 'cy-track', cx, cy, rx, ry }));
    const th = (i) => -Math.PI / 2 + (i * 2 * Math.PI) / n;
    const pt = (t) => ({ x: cx + rx * Math.cos(t), y: cy + ry * Math.sin(t) });
    const rect = (i) => { const c = pt(th(i)); return { x: c.x - pw / 2, y: c.y - ph / 2, w: pw, h: ph }; };
    const inR = (p, r, m) => p.x >= r.x - m && p.x <= r.x + r.w + m && p.y >= r.y - m && p.y <= r.y + r.h + m;
    pills.forEach((p, i) => { const r = rect(i); sty(p, { left: `${r.x.toFixed(1)}px`, top: `${r.y.toFixed(1)}px`, height: `${ph}px` }); });
    for (let i = 0; i < n; i++) {
      const t0 = th(i);
      const t1 = t0 + (2 * Math.PI) / n;
      const ra = rect(i);
      const rb = rect((i + 1) % n);
      let a = t0;
      let z = t1;
      const N = 240;
      for (let k = 0; k <= N; k++) { const t = t0 + ((t1 - t0) * k) / N; if (!inR(pt(t), ra, 4)) { a = t; break; } }
      for (let k = N; k >= 0; k--) { const t = t0 + ((t1 - t0) * k) / N; if (!inR(pt(t), rb, 5)) { z = t; break; } }
      if (z - a < 0.08) continue;
      const tip = pt(z);
      const speed = Math.hypot(rx * Math.sin(z), ry * Math.cos(z)) || 1;
      const d = { x: (-rx * Math.sin(z)) / speed, y: (ry * Math.cos(z)) / speed };
      const e = pt(z - 8 / speed); // 線は矢じりの手前で終える
      const s = pt(a);
      const nrm = { x: -d.y, y: d.x };
      const base = { x: tip.x - d.x * 12, y: tip.y - d.y * 12 };
      overlay.appendChild(svg('g', { class: 'cy-arc' },
        svg('path', { class: 'cy-line', d: `M${s.x.toFixed(1)} ${s.y.toFixed(1)}A${rx.toFixed(1)} ${ry.toFixed(1)} 0 0 1 ${e.x.toFixed(1)} ${e.y.toFixed(1)}` }),
        svg('polygon', { class: 'cy-head', points: `${tip.x.toFixed(1)},${tip.y.toFixed(1)} ${(base.x + nrm.x * 6.5).toFixed(1)},${(base.y + nrm.y * 6.5).toFixed(1)} ${(base.x - nrm.x * 6.5).toFixed(1)},${(base.y - nrm.y * 6.5).toFixed(1)}` })));
    }
    stage.dataset.laid = '1';
  });
  return stage;
}

/** 新しい種類の図(kind → 本体を作る関数)。blocks.js が既存の種類と合わせて使う */
export const FIGURES_V3 = { stages, relation, nest, beforeafter, funnel, distribution, spectrum };
