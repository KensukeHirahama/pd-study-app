// figure の kind=flowmap: ヒト・モノ・カネ・情報の動きを、登場者を格子に置き、種類ごとの色・線で結んで描く。
//   - 登場者は HTML のカード(3列まで・4行まで)。矢印は上に重ねた SVG(経路の計算は flowgeo.js)。
//   - 矢印には番号の丸を付け、図の下に「① 体験料(顧客→菓子店): …」の一覧と、使った種類だけの凡例を出す。
//   - 図の絵の部分は読み上げから外し(aria-hidden)、同じ内容を一覧(「顧客から菓子店へ、カネ: 体験料」)で読めるようにする。
import { h, svg } from './dom.js';
import { text, arr, obj, inline, prose, sty } from './figtext.js';
import { iconNode, ACTOR_ICON } from './icons.js';
import { planFlows, placeBadges, pathOf, HEAD_LEN, HEAD_HALF } from './flowgeo.js';

/** 動きの種類(表示の順)。tools/content_schema.py の FLOW_TYPES と同じ */
export const FLOW_TYPES = [
  ['money', 'カネ'], ['goods', 'モノ'], ['info', '情報'], ['service', 'サービス・コト'], ['value', '価値・概念'], ['people', 'ヒト'],
];
export const FLOW_LABEL = Object.fromEntries(FLOW_TYPES);
const flowType = (t) => (Object.prototype.hasOwnProperty.call(FLOW_LABEL, t) ? t : 'info');
const actorType = (t) => (Object.prototype.hasOwnProperty.call(ACTOR_ICON, t) ? t : 'org');
const int = (v, lo, hi, d = 0) => (Number.isInteger(v) ? Math.min(Math.max(v, lo), hi) : d);

/** 動き1つの「番号の丸」。カネは ¥ を付ける */
export function flowBadge(type, no) {
  return h('span', { class: `fl-badge fl-t-${type}`, dataset: { type } }, type === 'money' ? h('span', { class: 'fl-yen', 'aria-hidden': 'true' }, '¥') : null, String(no));
}

/** 凡例の線の見本(本物の矢印と同じ色・線・矢じり) */
function sampleLine(type) {
  const W = 46;
  const H = 14;
  const y = H / 2;
  const end = W - HEAD_LEN * 0.6 - 2;
  return svg('svg', { class: `fl-sample fl-t-${type}`, width: W, height: H, viewBox: `0 0 ${W} ${H}`, 'aria-hidden': 'true', focusable: 'false' },
    svg('path', { class: 'fl-line', d: `M2 ${y}H${end}` }),
    svg('polygon', { class: 'fl-head', points: `${W - 2},${y} ${W - 2 - HEAD_LEN},${y - HEAD_HALF} ${W - 2 - HEAD_LEN},${y + HEAD_HALF}` }));
}

export function parseActors(b) {
  const seen = new Set();
  return arr(b.actors).map(obj).filter((a) => text(a.id) && text(a.label) && !seen.has(text(a.id)) && seen.add(text(a.id))).map((a) => ({
    id: text(a.id), label: text(a.label), note: text(a.note), type: actorType(a.type), icon: text(a.icon),
    col: int(a.col, 0, 2), row: int(a.row, 0, 3),
  }));
}

/** 読み上げ用・一覧用の動きの並び(存在しない登場者を指すものは外す) */
export function parseFlows(b, actors) {
  const by = new Map(actors.map((a) => [a.id, a]));
  return arr(b.flows).map(obj).filter((f) => by.has(text(f.from)) && by.has(text(f.to)) && text(f.from) !== text(f.to)).map((f) => ({
    from: by.get(text(f.from)), to: by.get(text(f.to)), label: text(f.label), note: text(f.note), type: flowType(f.type),
  }));
}

/** 「顧客から菓子店へ、カネ: 体験料」(読み上げ用の文) */
export const flowSentence = (f) => `${f.from.label}から${f.to.label}へ、${FLOW_LABEL[f.type]}: ${f.label}`;

export function flowmap(b) {
  const actors = parseActors(b);
  const flows = parseFlows(b, actors);
  const cols = [...new Set(actors.map((a) => a.col))].sort((x, y) => x - y);
  const rows = [...new Set(actors.map((a) => a.row))].sort((x, y) => x - y);

  const nodes = actors.map((a) => {
    const el = h('div', { class: `fl-node fl-a-${a.type}`, dataset: { id: a.id, type: a.type } },
      h('span', { class: 'fl-ico' }, iconNode(a.icon || ACTOR_ICON[a.type], 26, 'fl-ico-svg')),
      h('strong', { class: 'fl-name' }, a.label),
      a.note ? h('span', { class: 'fl-note' }, a.note) : null);
    sty(el, { 'grid-column': cols.indexOf(a.col) + 1, 'grid-row': rows.indexOf(a.row) + 1 });
    return { a, el };
  });

  const overlay = svg('svg', { class: 'fl-svg', 'aria-hidden': 'true', focusable: 'false' });
  const badges = flows.map((f, i) => flowBadge(f.type, i + 1));
  const stage = h('div', { class: 'fl-stage', 'aria-hidden': 'true', dataset: { cols: String(cols.length), rows: String(rows.length) } },
    nodes.map((n) => n.el), overlay, badges);
  sty(stage, { '--nc': cols.length || 1 });

  // 矢印の描き直し(幅が変わるたびに、登場者の位置を測り直して経路を計算する)
  const draw = () => {
    const W = stage.clientWidth;
    const H = stage.clientHeight;
    if (!W || !H) return;
    const rects = {};
    for (const n of nodes) rects[n.a.id] = { x: n.el.offsetLeft, y: n.el.offsetTop, w: n.el.offsetWidth, h: n.el.offsetHeight };
    const plans = planFlows({ rects, flows: flows.map((f) => ({ from: f.from.id, to: f.to.id })), W, H });
    overlay.replaceChildren();
    overlay.setAttribute('width', String(W));
    overlay.setAttribute('height', String(H));
    overlay.setAttribute('viewBox', `0 0 ${W} ${H}`);
    const spots = placeBadges(plans, rects, 28, { W, H });
    plans.forEach((p, i) => {
      if (!p) { badges[i].hidden = true; return; }
      badges[i].hidden = false;
      overlay.appendChild(svg('g', { class: `fl-edge fl-t-${flows[i].type}`, dataset: { n: String(i + 1) } },
        svg('path', { class: 'fl-line', d: pathOf(p) }),
        svg('polygon', { class: 'fl-head', points: p.head.map((q) => `${q[0].toFixed(1)},${q[1].toFixed(1)}`).join(' ') })));
      sty(badges[i], { left: `${spots[i].x.toFixed(1)}px`, top: `${spots[i].y.toFixed(1)}px` });
    });
    stage.dataset.laid = '1';
  };
  let raf = 0;
  const schedule = () => { if (raf) cancelAnimationFrame(raf); raf = requestAnimationFrame(() => { raf = 0; draw(); }); };
  if (typeof ResizeObserver === 'function') new ResizeObserver(schedule).observe(stage);
  else { setTimeout(draw, 0); window.addEventListener('resize', schedule); }

  const used = FLOW_TYPES.filter(([t]) => flows.some((f) => f.type === t));
  const legend = used.length ? h('ul', { class: 'fl-legend', role: 'list', 'aria-label': '矢印の種類' },
    used.map(([t, name]) => h('li', { class: `fl-leg fl-t-${t}` }, sampleLine(t), h('span', null, name)))) : null;

  const list = h('ol', { class: 'fl-list', role: 'list', 'aria-label': '動きの一覧' },
    flows.map((f, i) => h('li', { class: `fl-item fl-t-${f.type}`, dataset: { type: f.type } },
      flowBadge(f.type, i + 1),
      h('div', { class: 'fl-item-body' },
        h('span', { class: 'sr-only' }, `${f.from.label}から${f.to.label}へ、${FLOW_LABEL[f.type]}: `),
        h('strong', { class: 'fl-item-label' }, f.label ? inline(f.label) : FLOW_LABEL[f.type]),
        h('span', { class: 'fl-item-ends', 'aria-hidden': 'true' }, `(${f.from.label}→${f.to.label})`),
        f.note ? h('div', { class: 'fl-item-note' }, prose(f.note)) : null))));

  const summary = h('p', { class: 'sr-only' },
    `この図に出てくるのは、${actors.map((a) => a.label).join('、')}です。矢印は${flows.length}本で、番号順に下の一覧に書いてあります。`);
  return h('div', { class: 'fl' }, summary, stage, legend, list);
}
