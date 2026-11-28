// 学習内容データ(app/data/ 以下のJSON)の読み込み。パスはすべて相対(GitHub Pagesのサブパスでも動く)。
import { buildTrie } from './autolink.js';
import { sectionOfQuestion } from './progress.js';

const cache = new Map();
export function getJSON(path) {
  if (!cache.has(path)) {
    const p = fetch(path).then((r) => {
      if (!r.ok) throw new Error(`${path}: HTTP ${r.status}`);
      return r.json();
    });
    p.catch(() => cache.delete(path));
    cache.set(path, p);
  }
  return cache.get(path);
}

export const data = {
  index: null,
  exams: new Map(),     // 試験ID → 試験
  sections: new Map(),  // 節ID → {節の情報 + exam, major_no, major}
  dict: new Map(),      // 用語(キー) → 辞書の項目
  byMatch: new Map(),   // 表記(小文字) → 辞書の項目
  trie: null,
};

export async function loadAll() {
  const [index, gl] = await Promise.all([getJSON('data/index.json'), getJSON('data/glossary.json')]);
  data.index = index;
  for (const e of index.exams) {
    data.exams.set(e.id, e);
    for (const m of e.majors) for (const s of m.sections) {
      data.sections.set(s.id, { ...s, exam: e.id, major_no: m.no, major: m.name });
    }
  }
  for (const g of gl.terms) {
    data.dict.set(g.term, g);
    for (const k of [g.term, g.label, ...(Array.isArray(g.match) ? g.match : [g.match])]) {
      if (k) data.byMatch.set(String(k).trim().toLowerCase(), g);
    }
  }
  data.trie = buildTrie(gl.terms);
}
export const examById = (id) => data.exams.get(id);
export const sectionInfo = (id) => data.sections.get(id);
/** 用語名(関連用語など)から辞書の項目を探す */
export function findEntry(name) {
  if (!name) return null;
  return data.dict.get(name) || data.byMatch.get(String(name).trim().toLowerCase()) || null;
}
export const labelOf = (entry) => (entry && (entry.label || entry.term)) || '';
/** この区分の科目Bの問題ID */
export function bIdsOf(examId) {
  const out = new Set();
  const key = `b/${examId}`;
  for (const [id, f] of Object.entries(data.index.qfile)) if (f === key) out.add(id);
  return out;
}

export const loadSection = (id) => getJSON(`data/sections/${id}.json`);
export async function loadMockPool(examId) {
  try { return (await getJSON(`data/mock/${examId}.json`)).questions || []; } catch (e) { return []; }
}
export async function loadB(examId) {
  try { return (await getJSON(`data/b/${examId}.json`)).questions || []; } catch (e) { return []; }
}
/** 問題IDの一覧から問題を読み込む(復習・途中再開・結果の表示用)。見つからないIDは含めない */
export async function loadQuestionsByIds(ids) {
  const files = new Set();
  for (const id of ids) { const f = data.index.qfile[id]; if (f) files.add(f); }
  const loaded = await Promise.all([...files].map((f) => getJSON(`data/${f}.json`).then((d) => [f, d]).catch(() => [f, null])));
  const byId = new Map();
  for (const [f, d] of loaded) {
    if (!d) continue;
    const list = f.startsWith('b/') ? d.questions : [...(d.quiz || []), ...(d.mock || [])];
    for (const q of list) if (!byId.has(q.id)) byId.set(q.id, q);
  }
  const out = new Map();
  for (const id of ids) {
    const q = byId.get(id);
    if (!q) continue;
    const sec = sectionOfQuestion(id);
    out.set(id, sec && !q.section ? { ...q, section: sec } : q);
  }
  return out;
}
/** 範囲の節の節末チェック問題を読み込む */
export async function loadQuizOf(sectionIds) {
  const secs = await Promise.all(sectionIds.map((id) => loadSection(id).catch(() => null)));
  return secs.filter(Boolean).flatMap((s) => (s.quiz || []).map((q) => ({ ...q, section: s.id })));
}
