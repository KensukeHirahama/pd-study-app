// 画面部品
import { h } from './dom.js';

export function meter(pct, label) {
  const i = h('i');
  i.style.width = `${Math.max(0, Math.min(100, pct || 0))}%`;
  return h('div', { class: 'meter', role: 'progressbar', 'aria-valuemin': '0', 'aria-valuemax': '100', 'aria-valuenow': String(Math.round(pct || 0)), 'aria-label': label }, i);
}
export function crumbs(items) {
  return h('nav', { class: 'crumbs', 'aria-label': '現在位置' }, h('ol', null, items.map((it, k) => h('li', it.href ? null : { 'aria-current': 'page' },
    it.href ? h('a', { href: it.href }, it.text) : it.text))));
}
export const examShort = (id) => (id === 'A1' ? 'A-1' : id);
export function notFound(msg = 'ページが見つかりません。') {
  return { title: '見つかりません', node: h('div', null, h('h1', { tabindex: '-1' }, '見つかりません'), h('p', null, msg), h('p', null, h('a', { class: 'btn', href: '#/' }, 'ホームへ'))) };
}
export function statusTag(s) {
  if (s.status !== 'ready') return h('span', { class: 'tag w' }, '準備中');
  if (s.partial) return h('span', { class: 'tag w' }, '作成中');
  return null;
}
