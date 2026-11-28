// 問題の表示(節末チェック・章末テスト・復習・模試・科目Bで共通)
import { h } from './dom.js';
import { rich } from './richtext.js';
import { CHOICE_LABELS } from './config.js';

export function sourceTag(q) {
  if (q.source === 'ipa-sample') return h('span', { class: 'tag o' }, 'IPAサンプル');
  if (q.source === 'ipa-past') return h('span', { class: 'tag w' }, 'IPA過去問');
  return h('span', { class: 'tag' }, 'オリジナル(AI作成)');
}
/** IPAの問題は、問題の近くに出典を必ず表示する */
export function citation(q) {
  if (!q.citation && !(q.source === 'ipa-sample' || q.source === 'ipa-past')) return null;
  return h('p', { class: 'cite' }, q.citation || '出典: IPA(詳細は「このアプリについて」)');
}
export function tableEl(blk) {
  const rows = blk.rows || [];
  const head = rows[0] || [];
  return h('div', { class: 'tw', role: 'region', tabindex: '0', 'aria-label': blk.caption || '表' },
    h('table', { class: 'qtable' },
      blk.caption ? h('caption', null, rich(blk.caption)) : null,
      h('thead', null, h('tr', null, head.map((c) => h('th', { scope: 'col' }, rich(String(c)))))),
      h('tbody', null, rows.slice(1).map((r) => h('tr', null, r.map((c, i) => (i === 0 ? h('th', { scope: 'row' }, rich(String(c))) : h('td', null, rich(String(c))))))))));
}
/** 事例文(科目B)+ 設問文 + 記述(一)(二)… */
export function questionBody(q, { showSource = true } = {}) {
  return h('div', { class: 'qbody' },
    showSource ? h('div', { class: 'qmeta' }, sourceTag(q), q.title ? h('span', { class: 'qtitle' }, q.title) : null) : null,
    showSource ? citation(q) : null,
    q.scenario && q.scenario.length ? h('div', { class: 'scenario' }, q.scenario.map((b) => (b.type === 'table' ? tableEl(b) : h('p', null, rich(b.text || ''))))) : null,
    h('p', { class: 'qtext' }, rich(q.question)),
    q.statements && q.statements.length ? h('ul', { class: 'stmts' }, q.statements.map((s) => h('li', null, rich(s)))) : null);
}
export const choiceLabel = (i) => CHOICE_LABELS[i] || String(i + 1);

/** 選択肢(ラジオ)。onChange(index)。state: {selected, locked, answer} */
export function choicesEl(q, name, { selected = null, locked = false, answer = null, onChange } = {}) {
  const fs = h('fieldset', { class: 'choices' }, h('legend', { class: 'sr-only' }, '選択肢'));
  q.choices.forEach((c, i) => {
    const id = `${name}-${i}`;
    const input = h('input', { type: 'radio', name, id, value: String(i), checked: selected === i, disabled: locked });
    if (onChange) input.addEventListener('change', () => onChange(i));
    let cls = 'choice';
    let note = null;
    if (locked && answer !== null) {
      if (i === answer) { cls += ' correct'; note = h('span', { class: 'cnote' }, '正解'); }
      else if (i === selected) { cls += ' wrong'; note = h('span', { class: 'cnote' }, 'あなたの回答'); }
    }
    fs.appendChild(h('div', { class: cls }, input,
      h('label', { for: id }, h('span', { class: 'clabel', 'aria-hidden': 'true' }, choiceLabel(i)),
        h('span', { class: 'sr-only' }, `${choiceLabel(i)}:`), h('span', { class: 'ctext' }, rich(String(c))), note)));
  });
  return fs;
}
export function explanationEl(q) {
  return h('div', { class: 'explain' }, h('h4', null, '解説'), h('p', null, rich(q.explanation || '')),
    q.source === 'ipa-sample' || q.source === 'ipa-past' ? citation(q) : null);
}
