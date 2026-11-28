// 節の本文に出す図解・事例・ツボ・例題(スキーマ v2 のブロック)と「ひとことで」。HTML+CSS(grid/flex)だけで描き、SVGや画像は使わない。
//
// 形の定義は CONTENT_SCHEMA.md。形が違う部分は飛ばして表示する(落ちない)。内容側の検査は tools/content_schema.py。
// 文字列はすべて本文と同じ規則で出す(用語の自動リンク・改行・「・」の箇条書き)。
// スクリーンリーダーには、図は <figure> の見出し(title と caption)→ 中身の順に、事例・例題は見出し → 項目の順に読まれる。
import { h } from './dom.js';
import { rich, bodyNodes } from './richtext.js';

const str = (v) => (typeof v === 'string' ? v : v == null ? '' : String(v));
const text = (v) => str(v).trim();
const arr = (v) => (Array.isArray(v) ? v : []);
const obj = (v) => (v && typeof v === 'object' && !Array.isArray(v) ? v : {});

let seq = 0;
const nextId = (p) => `${p}-${++seq}`;

/** 1行の語句(段階名・見出し・セルなど)。用語の自動リンクつき */
const inline = (t) => rich(text(t));
/** 文章(補足・事例の本文など)。改行・「・」の箇条書き・用語の自動リンク(本文の段落と同じ) */
const prose = (t) => bodyNodes(text(t));

/** 「ひとことで」: 小分類の見出しのすぐ下に目立たせて出す一言 */
export function essenceNode(t) {
  if (!text(t)) return null;
  return h('p', { class: 'essence' }, h('span', { class: 'essence-label' }, 'ひとことで'), h('span', { class: 'essence-text' }, inline(t)));
}

// ---- 図 ----
function figure(b, kind, body) {
  return h('figure', { class: `fig fig-${kind}`, dataset: { kind } },
    h('figcaption', { class: 'fig-head' },
      h('strong', { class: 'fig-title' }, inline(b.title)),
      text(b.caption) ? h('span', { class: 'fig-cap' }, inline(b.caption)) : null),
    body);
}

/** 横に並べるときの1行あたりの段数(3〜4段なら全部を1行、それ以上は折り返す) */
const colsFor = (n) => (n <= 4 ? Math.max(n, 1) : n <= 6 ? 3 : 4);

function stepList(b, kind) {
  const steps = arr(b.steps).map(obj).filter((s) => text(s.label));
  const ol = h('ol', { class: `steps steps-${kind}`, role: 'list', dataset: { n: String(steps.length), cols: String(colsFor(steps.length)) } },
    steps.map((s, i) => h('li', { class: 'step' },
      h('span', { class: 'step-no' }, String(i + 1)),
      h('div', { class: 'step-body' },
        h('strong', { class: 'step-label' }, inline(s.label)),
        text(s.note) ? h('div', { class: 'step-note' }, prose(s.note)) : null))));
  if (kind !== 'cycle' || !steps.length) return ol;
  const first = text(steps[0].label);
  const last = text(steps[steps.length - 1].label);
  return h('div', { class: 'cycle-wrap' }, ol,
    h('p', { class: 'cycle-back' }, h('span', { class: 'cycle-back-mark', 'aria-hidden': 'true' }),
      `「${last}」のあと、もう一度「${first}」に戻ってくり返す`));
}

function layers(b) {
  const ls = arr(b.layers).map(obj).filter((l) => text(l.label));
  return h('ol', { class: 'layers', role: 'list', dataset: { n: String(ls.length) } },
    ls.map((l) => h('li', { class: 'layer' },
      h('strong', { class: 'layer-label' }, inline(l.label)),
      text(l.note) ? h('div', { class: 'layer-note' }, prose(l.note)) : null)));
}

function matrix(b) {
  const x = obj(b.x);
  const y = obj(b.y);
  const cells = arr(b.cells).map((r) => arr(r).map(obj));
  const cell = (r, c) => {
    const d = (cells[r] || [])[c] || {};
    return h('td', { class: `mx-cell mx-${r}${c}` }, h('strong', { class: 'mx-label' }, inline(d.label)),
      text(d.note) ? h('div', { class: 'mx-note' }, prose(d.note)) : null);
  };
  const colHead = (end) => h('th', { scope: 'col', class: 'mx-head' }, h('span', { class: 'mx-axis' }, inline(x.label)), h('span', { class: 'mx-end' }, inline(end)));
  const rowHead = (end) => h('th', { scope: 'row', class: 'mx-head' }, h('span', { class: 'mx-axis' }, inline(y.label)), h('span', { class: 'mx-end' }, inline(end)));
  return h('div', { class: 'mx-wrap' },
    h('table', { class: 'matrix' },
      h('thead', null, h('tr', null, h('td', { class: 'mx-corner' }), colHead(x.low), colHead(x.high))),
      h('tbody', null,
        h('tr', null, rowHead(y.high), cell(0, 0), cell(0, 1)),
        h('tr', null, rowHead(y.low), cell(1, 0), cell(1, 1)))),
    h('p', { class: 'mx-hint' },
      `横軸は「${text(x.label)}」で、左ほど${text(x.low)}・右ほど${text(x.high)}。縦軸は「${text(y.label)}」で、上ほど${text(y.high)}・下ほど${text(y.low)}。`));
}

function treeItem(n, depth) {
  const node = obj(n);
  const kids = arr(node.children).map(obj).filter((k) => text(k.label));
  const li = h('li', { class: `tree-node d${Math.min(depth, 3)}` },
    h('div', { class: 'tree-item' }, h('strong', { class: 'tree-label' }, inline(node.label)),
      text(node.note) ? h('div', { class: 'tree-note' }, prose(node.note)) : null));
  if (kids.length && depth < 6) li.appendChild(h('ul', { class: 'tree-children', role: 'list' }, kids.map((k) => treeItem(k, depth + 1))));
  return li;
}
const tree = (b) => h('ul', { class: 'tree', role: 'list' }, treeItem(b.root, 0));

function compare(b) {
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

function timeline(b) {
  const ev = arr(b.events).map(obj).filter((e) => text(e.label));
  return h('ol', { class: 'timeline', role: 'list' }, ev.map((e) => h('li', { class: 'tl-item' },
    h('div', { class: 'tl-when' }, inline(e.when)),
    h('div', { class: 'tl-body' }, h('strong', { class: 'tl-label' }, inline(e.label)),
      text(e.note) ? h('div', { class: 'tl-note' }, prose(e.note)) : null))));
}

const FIGURES = {
  flow: (b) => stepList(b, 'flow'), cycle: (b) => stepList(b, 'cycle'), layers, matrix, tree, compare, timeline,
};

// ---- 事例・ツボ・例題 ----
function caseCard(b) {
  const id = nextId('case');
  const row = (cls, label, t) => (text(t) ? h('div', { class: `case-row case-${cls}` }, h('dt', null, label), h('dd', null, prose(t))) : null);
  return h('div', { class: 'case', role: 'group', 'aria-labelledby': id },
    h('h3', { class: 'case-title', id }, inline(b.title)),
    h('dl', { class: 'case-list' },
      row('scene', '状況', b.scene), row('problem', '困りごと', b.problem), row('action', 'やったこと', b.action), row('result', '結果', b.result)),
    text(b.point) ? h('div', { class: 'case-point' }, h('strong', { class: 'case-point-label' }, '試験での観点'), h('div', { class: 'case-point-text' }, prose(b.point))) : null);
}

const POINT_CLASS = { '試験のツボ': 'tsubo', 'ひっかけ注意': 'hikkake', '覚え方': 'oboe' };
function pointBox(b) {
  const label = text(b.label);
  return h('div', { class: `point point-${POINT_CLASS[label] || 'other'}`, role: 'note' },
    h('strong', { class: 'point-label' }, label || '試験のツボ'), h('div', { class: 'point-text' }, prose(b.text)));
}

function calcBox(b) {
  const id = nextId('calc');
  const steps = arr(b.steps).map(text).filter(Boolean);
  return h('div', { class: 'calc', role: 'group', 'aria-labelledby': id },
    h('h3', { class: 'calc-title', id }, inline(b.title)),
    h('div', { class: 'calc-problem' }, h('strong', { class: 'calc-lbl' }, '問題'), h('div', { class: 'calc-text' }, prose(b.problem))),
    steps.length ? h('ol', { class: 'calc-steps', role: 'list' }, steps.map((s, i) => h('li', { class: 'calc-step' },
      h('span', { class: 'calc-no' }, String(i + 1)), h('div', { class: 'calc-expr' }, prose(s))))) : null,
    h('div', { class: 'calc-answer' }, h('strong', { class: 'calc-lbl' }, '答え'), h('div', { class: 'calc-text' }, prose(b.answer))));
}

/** ブロック1つ → ノード。形が読めないときは null(画面には出さない) */
export function blockNode(b) {
  try {
    const d = obj(b);
    if (d.type === 'figure') {
      const make = Object.prototype.hasOwnProperty.call(FIGURES, d.kind) ? FIGURES[d.kind] : null;
      return make ? figure(d, d.kind, make(d)) : null;
    }
    if (d.type === 'case') return caseCard(d);
    if (d.type === 'point') return pointBox(d);
    if (d.type === 'calc') return calcBox(d);
  } catch (e) {
    console.warn('ブロックを表示できなかった', e);
  }
  return null;
}

/** 小分類の本文(body)→ ノードの列。文字列は段落、オブジェクトはブロック */
export function lessonBodyNodes(lesson) {
  return arr(lesson && lesson.body).map((item) => (typeof item === 'string' ? bodyNodes(item) : blockNode(item)));
}
