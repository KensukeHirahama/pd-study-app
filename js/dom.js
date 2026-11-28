// DOMを作る小さな道具(外部ライブラリなし)
export function h(tag, attrs, ...kids) {
  const el = document.createElement(tag);
  setAttrs(el, attrs);
  append(el, kids);
  return el;
}
export function svg(tag, attrs, ...kids) {
  const el = document.createElementNS('http://www.w3.org/2000/svg', tag);
  if (attrs) for (const [k, v] of Object.entries(attrs)) if (v != null) el.setAttribute(k, v);
  append(el, kids);
  return el;
}
function setAttrs(el, attrs) {
  if (!attrs) return;
  for (const [k, v] of Object.entries(attrs)) {
    if (v == null || v === false) continue;
    if (k === 'class') el.className = v;
    else if (k === 'dataset') Object.assign(el.dataset, v);
    else if (k.startsWith('on') && typeof v === 'function') el.addEventListener(k.slice(2).toLowerCase(), v);
    else if (k === 'value') el.value = v;
    else if (k === 'checked') el.checked = !!v;
    else if (v === true) el.setAttribute(k, '');
    else el.setAttribute(k, String(v));
  }
}
export function append(el, kids) {
  for (const k of kids) {
    if (k == null || k === false) continue;
    if (Array.isArray(k)) append(el, k);
    else if (k instanceof Node) el.appendChild(k);
    else el.appendChild(document.createTextNode(String(k)));
  }
  return el;
}
export function clear(el) { el.replaceChildren(); return el; }
/** 再入を防ぐ。入力欄を作り直すとき、消えるフォーカス中の欄が blur で change をもう一度起こすため */
export function once(fn) {
  let busy = false;
  return (...a) => { if (busy) return; busy = true; try { return fn(...a); } finally { busy = false; } };
}
export function frag(...kids) { const f = document.createDocumentFragment(); append(f, kids); return f; }
export const $ = (s, r = document) => r.querySelector(s);
export const $$ = (s, r = document) => Array.from(r.querySelectorAll(s));

let liveEl = null;
/** スクリーンリーダー向けの通知(画面には出ない) */
export function announce(msg) {
  liveEl = liveEl || document.getElementById('live');
  if (!liveEl) return;
  liveEl.textContent = '';
  setTimeout(() => { liveEl.textContent = msg; }, 30);
}
/** 確認ダイアログ(<dialog>)。OKなら true */
export function confirmDialog(message, { okLabel = 'OK', cancelLabel = 'キャンセル', danger = false, title = '確認' } = {}) {
  return new Promise((resolve) => {
    const dlg = h('dialog', { class: 'dlg', 'aria-labelledby': 'dlg-title' });
    const ok = h('button', { type: 'button', class: danger ? 'btn danger' : 'btn primary', 'data-dlg': 'ok' }, okLabel);
    const cancel = h('button', { type: 'button', class: 'btn', 'data-dlg': 'cancel' }, cancelLabel);
    append(dlg, [h('h2', { id: 'dlg-title' }, title), h('p', null, message), h('div', { class: 'dlg-actions' }, cancel, ok)]);
    let result = false;
    ok.addEventListener('click', () => { result = true; dlg.close(); });
    cancel.addEventListener('click', () => dlg.close());
    dlg.addEventListener('close', () => { dlg.remove(); resolve(result); });
    document.body.appendChild(dlg);
    if (typeof dlg.showModal === 'function') dlg.showModal(); else dlg.setAttribute('open', '');
    cancel.focus();
  });
}
