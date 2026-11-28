// 学習記録の保存(端末内だけ。IndexedDB → 使えなければ localStorage → それも無理ならメモリ)。
// 読み書きはすべて try/catch で囲み、保存できなくても画面は動く。サーバーには送らない。
const DB_NAME = 'pd-study-app';
const STORE = 'kv';
const KEY = 'state';
const LS_KEY = 'pd-study-app:state';
export const FORMAT = 1;

export function defaultState() {
  return {
    v: 1,
    settings: { exam: 'PD-M', theme: 'auto' },
    milestones: {}, // { id: {date, target} } 利用者が変えた値だけ
    read: {},       // { 節ID: 読了した時刻(ms) }
    q: {},          // { 問題ID: {b: 箱, d: 次に出す日, r: 正解数, w: 不正解数, t: 最後の時刻} }
    hist: [],       // 解いた記録 {t, kind, ref, total, correct}
    evals: [],      // マイルストーン評価の記録 {t, milestone, mock, exam, scores:[{subject,correct,total,pct}]}
    session: null,  // 受験中の模試
    last: null,     // 直前の模試の結果(答案)
  };
}
export const state = defaultState();
let backend = 'memory';
let db = null;
let saveFailed = false;
export const storageBackend = () => backend;
export const hasSaveFailed = () => saveFailed;

function idbOpen() {
  return new Promise((resolve, reject) => {
    const timer = setTimeout(() => reject(new Error('timeout')), 3000);
    const req = indexedDB.open(DB_NAME, 1); // indexedDB が使えない環境では、ここで例外になって reject される
    req.onupgradeneeded = () => { req.result.createObjectStore(STORE); };
    req.onsuccess = () => { clearTimeout(timer); resolve(req.result); };
    req.onerror = () => { clearTimeout(timer); reject(req.error || new Error('idb error')); };
    req.onblocked = () => { clearTimeout(timer); reject(new Error('idb blocked')); };
  });
}
const idbGet = (d, key) => new Promise((res, rej) => {
  const r = d.transaction(STORE, 'readonly').objectStore(STORE).get(key);
  r.onsuccess = () => res(r.result); r.onerror = () => rej(r.error);
});
const idbPut = (d, key, val) => new Promise((res, rej) => {
  const tx = d.transaction(STORE, 'readwrite');
  tx.objectStore(STORE).put(val, key);
  tx.oncomplete = () => res(); tx.onerror = () => rej(tx.error); tx.onabort = () => rej(tx.error);
});

/** 受け取ったオブジェクトを、知っているキーだけ・型を確かめて取り込む */
export function normalize(obj) {
  const d = defaultState();
  if (!obj || typeof obj !== 'object') return d;
  const isObj = (x) => x && typeof x === 'object' && !Array.isArray(x);
  if (isObj(obj.settings)) {
    if (['PD-M', 'PD-D', 'PD-S'].includes(obj.settings.exam)) d.settings.exam = obj.settings.exam;
    if (['auto', 'light', 'dark'].includes(obj.settings.theme)) d.settings.theme = obj.settings.theme;
  }
  if (isObj(obj.milestones)) d.milestones = obj.milestones;
  if (isObj(obj.read)) d.read = obj.read;
  if (isObj(obj.q)) d.q = obj.q;
  if (Array.isArray(obj.hist)) d.hist = obj.hist.slice(-500);
  if (Array.isArray(obj.evals)) d.evals = obj.evals;
  if (isObj(obj.session)) d.session = obj.session;
  if (isObj(obj.last)) d.last = obj.last;
  return d;
}
export function replaceState(next) {
  const n = normalize(next);
  for (const k of Object.keys(state)) delete state[k];
  Object.assign(state, n);
}

export async function initStore() {
  let loaded = null;
  try {
    db = await idbOpen();
    loaded = await idbGet(db, KEY);
    backend = 'indexeddb';
  } catch (e) {
    db = null;
    try {
      const raw = localStorage.getItem(LS_KEY);
      if (raw !== null) loaded = JSON.parse(raw);
      backend = 'localstorage';
    } catch (e2) {
      backend = 'memory';
    }
  }
  if (loaded) replaceState(loaded);
}

let timer = null;
export function save() {
  clearTimeout(timer);
  timer = setTimeout(flush, 120);
}
export async function flush() {
  clearTimeout(timer); timer = null;
  try {
    if (backend === 'indexeddb') await idbPut(db, KEY, JSON.parse(JSON.stringify(state)));
    else if (backend === 'localstorage') localStorage.setItem(LS_KEY, JSON.stringify(state));
    else { saveFailed = true; return; }
    saveFailed = false;
  } catch (e) {
    saveFailed = true;
    if (backend === 'indexeddb') { // IndexedDBに書けないときは localStorage を試す
      try { localStorage.setItem(LS_KEY, JSON.stringify(state)); backend = 'localstorage'; saveFailed = false; } catch (e2) { /* 保存できない */ }
    }
  }
}
if (typeof window !== 'undefined') {
  window.addEventListener('pagehide', () => { if (timer) flush(); });
  document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'hidden' && timer) flush(); });
}

export async function resetAll() {
  replaceState(defaultState());
  try { if (backend === 'indexeddb') await idbPut(db, KEY, JSON.parse(JSON.stringify(state))); } catch (e) { /* 無視 */ }
  try { localStorage.removeItem(LS_KEY); } catch (e) { /* 無視 */ }
  await flush();
}

// 書き出し・読み込み(JSONファイル)
export function exportObject() {
  return { app: 'pd-study-app', format: FORMAT, exportedAt: new Date().toISOString(), state: JSON.parse(JSON.stringify(state)) };
}
export function parseImport(text) {
  let obj;
  try { obj = JSON.parse(text); } catch (e) { return { ok: false, error: 'JSONとして読めませんでした。このアプリで書き出したファイルを選んでください。' }; }
  if (!obj || obj.app !== 'pd-study-app' || typeof obj.state !== 'object' || obj.state === null) {
    return { ok: false, error: 'このアプリで書き出した記録ファイルではありません。' };
  }
  if (obj.format !== FORMAT) return { ok: false, error: `記録ファイルの形式(${obj.format})に対応していません。` };
  const st = normalize(obj.state);
  return { ok: true, state: st, exportedAt: obj.exportedAt || '', answered: Object.keys(st.q).length, read: Object.keys(st.read).length, evals: st.evals.length };
}
