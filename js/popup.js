// 用語ポップアップ。[data-term] の要素をタップ/クリック/Enterで開く(PCはホバーでも開く)。ESCと外側のタップで閉じる。
import { h, clear, append } from './dom.js';
import { data, findEntry, labelOf, sectionInfo } from './data.js';

let pop = null;
let anchor = null;      // 開いたときの要素(閉じたらフォーカスを戻す)
let pinned = false;     // クリック/タップ/キーボードで開いた(ホバーだけのときは false)
let stack = [];         // 関連用語をたどった履歴
let hoverTimer = null;
let closeTimer = null;
let placeRaf = 0;

function ensure() {
  if (pop) return pop;
  pop = h('div', { id: 'term-popup', class: 'popup', role: 'dialog', 'aria-modal': 'false', tabindex: '-1', hidden: true });
  pop.addEventListener('mouseenter', () => clearTimeout(closeTimer));
  pop.addEventListener('mouseleave', () => { if (!pinned) scheduleClose(); });
  document.body.appendChild(pop);
  return pop;
}

function termButton(name) {
  const e = findEntry(name);
  if (!e) return h('span', { class: 'chip chip-plain' }, name);
  return h('button', { type: 'button', class: 'chip', dataset: { popupTerm: e.term } }, labelOf(e));
}

function render(entry) {
  const p = ensure();
  clear(p);
  const label = labelOf(entry);
  p.setAttribute('aria-label', `用語の解説: ${label}`);
  const secs = (entry.sections || []).map((id) => sectionInfo(id)).filter(Boolean);
  const related = (entry.related || []);
  append(p, [
    h('div', { class: 'pop-head' },
      stack.length > 1 ? h('button', { type: 'button', class: 'pop-back', 'aria-label': '前の用語に戻る', dataset: { popupBack: '1' } }, '‹ 戻る') : null,
      h('strong', { class: 'pop-term' }, label),
      entry.reading ? h('span', { class: 'pop-reading' }, `(${entry.reading})`) : null,
      h('button', { type: 'button', class: 'pop-close', 'aria-label': '閉じる', dataset: { popupClose: '1' } }, '×')),
    h('p', { class: 'pop-short' }, entry.short),
    entry.detail ? h('p', { class: 'pop-detail' }, entry.detail) : null,
    related.length ? h('div', { class: 'pop-rel' }, h('span', { class: 'pop-lbl' }, '関連用語'), related.map(termButton)) : null,
    secs.length ? h('div', { class: 'pop-secs' }, h('span', { class: 'pop-lbl' }, '出てくる節'),
      secs.map((s) => h('a', { href: `#/s/${s.id}`, class: 'pop-sec', dataset: { popupClose: '1' } },
        `${s.exam === 'A1' ? 'A-1' : s.exam} ${s.no} ${s.title}${s.status === 'preparing' ? '(準備中)' : ''}`))) : null,
  ]);
}

function place() {
  if (!pop || pop.hidden) return;
  pop.style.top = ''; pop.style.left = ''; pop.style.bottom = ''; pop.style.maxHeight = '';
  if (window.matchMedia('(max-width: 640px)').matches || !anchor || !anchor.isConnected) {
    pop.classList.add('sheet'); // 狭い画面では下から出るシート
    return;
  }
  pop.classList.remove('sheet');
  const r = anchor.getBoundingClientRect();
  const vw = document.documentElement.clientWidth;
  const vh = window.innerHeight;
  const w = Math.min(420, vw - 16);
  pop.style.width = `${w}px`;
  const ph = pop.offsetHeight;
  let top = r.bottom + 8;
  if (top + ph > vh - 8) top = Math.max(8, r.top - ph - 8);
  if (top + ph > vh - 8) { pop.style.maxHeight = `${vh - 16}px`; top = 8; }
  let left = Math.min(Math.max(8, r.left), vw - w - 8);
  pop.style.top = `${top}px`;
  pop.style.left = `${left}px`;
}
function schedulePlace() { cancelAnimationFrame(placeRaf); placeRaf = requestAnimationFrame(place); }

export function openTerm(term, el, { pin = true, focus = true } = {}) {
  const entry = data.dict.get(term) || findEntry(term);
  if (!entry) return;
  clearTimeout(hoverTimer); clearTimeout(closeTimer);
  if (el) { anchor = el; stack = [entry.term]; } else { stack.push(entry.term); } // 関連用語からは履歴に積む
  if (pin) pinned = true;
  render(entry);
  pop.hidden = false;
  place();
  if (focus && pinned) pop.focus({ preventScroll: true });
}
function back() {
  if (stack.length < 2) return;
  stack.pop();
  const entry = data.dict.get(stack[stack.length - 1]);
  if (!entry) return;
  render(entry);
  place();
  pop.focus({ preventScroll: true });
}

export function closePopup({ restoreFocus = true } = {}) {
  clearTimeout(hoverTimer); clearTimeout(closeTimer);
  if (!pop || pop.hidden) return;
  pop.hidden = true;
  const a = anchor;
  const wasPinned = pinned;
  pinned = false; stack = []; anchor = null;
  if (restoreFocus && wasPinned && a && a.isConnected && typeof a.focus === 'function') a.focus({ preventScroll: true });
}
export const isPopupOpen = () => !!pop && !pop.hidden;
function scheduleClose() { clearTimeout(closeTimer); closeTimer = setTimeout(() => closePopup({ restoreFocus: false }), 300); }

export function initPopup() {
  ensure();
  document.addEventListener('click', (ev) => {
    const t = ev.target instanceof Element ? ev.target : null;
    if (!t) return;
    const termEl = t.closest('[data-term]');
    if (termEl) {
      ev.preventDefault(); // 選択肢のラベルの中でも、選択は変えずに解説だけ開く
      ev.stopPropagation();
      if (isPopupOpen() && pinned && anchor === termEl && stack.length === 1) { closePopup(); return; }
      openTerm(termEl.dataset.term, termEl);
      return;
    }
    const inPop = t.closest('#term-popup');
    if (inPop) {
      const rel = t.closest('[data-popup-term]');
      if (rel) { openTerm(rel.dataset.popupTerm, null); return; }
      if (t.closest('[data-popup-back]')) { back(); return; }
      if (t.closest('[data-popup-close]')) closePopup(t.closest('a') ? { restoreFocus: false } : undefined);
      return;
    }
    if (isPopupOpen()) closePopup({ restoreFocus: false }); // 外側のタップ
  }, true);
  document.addEventListener('keydown', (ev) => {
    if (ev.key === 'Escape' && isPopupOpen()) { ev.preventDefault(); closePopup(); return; }
    if ((ev.key === 'Enter' || ev.key === ' ') && ev.target instanceof Element) {
      const termEl = ev.target.closest('.term[data-term]');
      if (termEl && termEl.getAttribute('role') === 'button') { ev.preventDefault(); openTerm(termEl.dataset.term, termEl); }
    }
  });
  // PCのホバー(マウスのときだけ)
  document.addEventListener('pointerover', (ev) => {
    if (ev.pointerType !== 'mouse' || !(ev.target instanceof Element)) return;
    if (window.matchMedia('(max-width: 640px)').matches) return; // 狭い画面(下から出るシート)ではホバーでは開かない
    const termEl = ev.target.closest('[data-term]');
    if (!termEl) return;
    clearTimeout(closeTimer); clearTimeout(hoverTimer);
    if (isPopupOpen() && pinned) return; // クリックで開いているときは、ホバーで内容を変えない
    hoverTimer = setTimeout(() => openTerm(termEl.dataset.term, termEl, { pin: false, focus: false }), 250);
  });
  document.addEventListener('pointerout', (ev) => {
    if (ev.pointerType !== 'mouse' || !(ev.target instanceof Element)) return;
    const termEl = ev.target.closest('[data-term]');
    if (!termEl) return;
    clearTimeout(hoverTimer);
    if (isPopupOpen() && !pinned) scheduleClose();
  });
  window.addEventListener('scroll', schedulePlace, { passive: true });
  window.addEventListener('resize', schedulePlace);
  window.addEventListener('hashchange', () => closePopup({ restoreFocus: false }));
}
