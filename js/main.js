// 起動・画面の切り替え(ハッシュルーター)
import { h, clear, $ } from './dom.js';
import { initStore, state, flush } from './store.js';
import { loadAll } from './data.js';
import { initPopup, closePopup } from './popup.js';
import { dueToday } from './progress.js';
import { homeView } from './views_home.js';
import { tocView, sectionView, chapterTestView, bAreaView } from './views_study.js';
import { glossaryView, reviewView, mockTopView, mockRunView, mockResultView, milestonesView, settingsView, aboutView, moreView, applyTheme } from './views_misc.js';
import { notFound } from './ui.js';

const ROUTES = [
  ['/', homeView, 'home'], ['/toc', tocView, 'toc'], ['/s/:id', sectionView, 'toc'], ['/test/:exam/:major', chapterTestView, 'toc'],
  ['/b/:exam/:area', bAreaView, 'toc'], ['/glossary', glossaryView, 'glossary'], ['/review', reviewView, 'review'],
  ['/mock', mockTopView, 'mock'], ['/mock/run', mockRunView, 'mock'], ['/mock/result', mockResultView, 'mock'],
  ['/milestones', milestonesView, 'more'], ['/settings', settingsView, 'more'], ['/about', aboutView, 'more'], ['/more', moreView, 'more'],
].map(([pat, view, nav]) => ({ re: new RegExp('^' + pat.replace(/:[a-zA-Z]+/g, '([^/]+)') + '$'), keys: [...pat.matchAll(/:([a-zA-Z]+)/g)].map((m) => m[1]), view, nav }));

const NAV = [['home', '#/', 'ホーム', false], ['toc', '#/toc', '目次', false], ['glossary', '#/glossary', '用語集', false], ['mock', '#/mock', '模試', false],
  ['review', '#/review', '復習', false], ['more', '#/more', 'その他', false]];

let cleanup = null;
let token = 0;
let mainEl;
let activeNav = '';

function currentPath() { return decodeURIComponent((location.hash || '#/').replace(/^#/, '')) || '/'; }

async function route() {
  const my = ++token;
  if (cleanup) { try { cleanup(); } catch (e) { /* 無視 */ } cleanup = null; }
  closePopup({ restoreFocus: false });
  const path = currentPath();
  let hit = null;
  for (const r of ROUTES) {
    const m = r.re.exec(path);
    if (m) { hit = { r, params: Object.fromEntries(r.keys.map((k, i) => [k, decodeURIComponent(m[i + 1])])) }; break; }
  }
  let view;
  try {
    view = hit ? await hit.r.view(hit.params) : notFound();
  } catch (e) {
    console.error(e);
    view = { title: 'エラー', node: h('div', null, h('h1', { tabindex: '-1' }, '読み込めませんでした'), h('p', null, 'データの読み込みに失敗しました。通信状態を確かめて、再読み込みしてください。'), h('p', { class: 'meta' }, String(e && e.message || e))) };
  }
  if (my !== token) { if (view.cleanup) { try { view.cleanup(); } catch (e) { /* 無視 */ } } return; }
  mainEl.replaceChildren(view.node);
  cleanup = view.cleanup || null;
  document.title = `${view.title} - PD試験 学習アプリ`;
  document.documentElement.dataset.route = path; // いま表示している画面(テストの待ち合わせ用)
  document.getElementById('app').classList.toggle('focus-mode', !!view.focusMode);
  activeNav = hit ? hit.r.nav : '';
  setNav(activeNav);
  const target = mainEl.querySelector('h1, h2[tabindex], [tabindex="-1"]');
  window.scrollTo(0, 0);
  if (target) target.focus({ preventScroll: true });
}

function setNav(active) {
  const due = dueToday().length;
  for (const a of document.querySelectorAll('#nav a[data-nav]')) {
    if (a.dataset.nav === active) a.setAttribute('aria-current', 'page'); else a.removeAttribute('aria-current');
    if (a.dataset.nav === 'review') {
      let b = a.querySelector('.badge');
      if (due > 0) { if (!b) { b = h('span', { class: 'badge' }); a.appendChild(b); } b.textContent = String(due); b.setAttribute('aria-label', `${due}問`); }
      else if (b) b.remove();
    }
  }
}

function buildShell() {
  const nav = $('#nav');
  clear(nav);
  nav.append(h('ul', null, NAV.map(([id, href, label]) => h('li', null, h('a', { href, 'data-nav': id }, h('span', { class: 'nav-label' }, label))))),
    h('ul', { class: 'wide-only' },
      h('li', null, h('a', { href: '#/milestones', 'data-nav': 'ms' }, h('span', { class: 'nav-label' }, 'マイルストーン'))),
      h('li', null, h('a', { href: '#/settings', 'data-nav': 'set' }, h('span', { class: 'nav-label' }, '設定'))),
      h('li', null, h('a', { href: '#/about', 'data-nav': 'about' }, h('span', { class: 'nav-label' }, 'このアプリについて')))));
}

function showUpdateBanner() {
  if ($('#update-banner')) return;
  const b = h('div', { id: 'update-banner', class: 'banner', role: 'status' }, '新しい版に更新されました。',
    h('button', { type: 'button', class: 'linkish', onclick: () => location.reload() }, '再読み込みして反映する'));
  $('#app').insertBefore(b, $('#main'));
}

function registerSW() {
  if (!('serviceWorker' in navigator)) return;
  const had = !!navigator.serviceWorker.controller;
  navigator.serviceWorker.addEventListener('controllerchange', () => { if (had) showUpdateBanner(); });
  const reg = () => navigator.serviceWorker.register('sw.js').catch(() => { /* 登録できなくてもアプリは動く */ });
  if (document.readyState === 'complete') reg(); else window.addEventListener('load', reg);
}

async function boot() {
  mainEl = $('#main');
  try { await initStore(); } catch (e) { /* 保存できなくても動く */ }
  applyTheme();
  try {
    await loadAll();
  } catch (e) {
    console.error(e);
    mainEl.replaceChildren(h('div', null, h('h1', { tabindex: '-1' }, '読み込めませんでした'),
      h('p', null, '学習データを読み込めませんでした。通信状態を確かめて、再読み込みしてください。'), h('p', { class: 'meta' }, String(e && e.message || e))));
    registerSW();
    return;
  }
  buildShell();
  // 「本文へ移動」: 画面の切り替えにハッシュを使っているので、リンク先(#main)へ移動せず、本文にフォーカスだけ移す
  const skip = document.querySelector('.skip');
  if (skip) skip.addEventListener('click', (ev) => { ev.preventDefault(); mainEl.focus(); });
  initPopup();
  window.addEventListener('hashchange', route);
  document.addEventListener('pd-progress', () => setNav(activeNav)); // 復習の数のバッジを更新
  window.addEventListener('pagehide', () => { flush(); });
  registerSW();
  await route();
  document.documentElement.dataset.ready = '1'; // テストの待ち合わせ用
}
boot();
