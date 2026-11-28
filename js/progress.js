// 学習記録の更新と、進み具合の計算
import { state, save } from './store.js';
import { applyAnswer, dueIds } from './leitner.js';
import { todayISO } from './dates.js';

const notify = () => { if (typeof document !== 'undefined') document.dispatchEvent(new CustomEvent('pd-progress')); };
export function recordAnswer(qid, correct) {
  state.q[qid] = applyAnswer(state.q[qid], correct, todayISO());
  save();
  notify();
}
export function recordHistory(entry) {
  state.hist.push({ t: Date.now(), ...entry });
  if (state.hist.length > 500) state.hist.splice(0, state.hist.length - 500);
  save();
}
export function markRead(sectionId, on = true) {
  if (on) state.read[sectionId] = Date.now(); else delete state.read[sectionId];
  save();
  notify();
}
export const isRead = (sectionId) => !!state.read[sectionId];
export const dueToday = () => dueIds(state.q, todayISO());

/** 問題IDから節IDを取り出す(例 A1-23-q1 → A1-23)。科目Bは null */
export function sectionOfQuestion(qid) {
  const m = /^(.+)-[qm]\d+$/.exec(qid);
  return m ? m[1] : null;
}
/** 節ごとの誤答率(0〜1)。まだ解いていない節は含めない */
export function weaknessBySection() {
  const agg = {};
  for (const [qid, s] of Object.entries(state.q)) {
    const sec = sectionOfQuestion(qid);
    if (!sec) continue;
    const a = agg[sec] || (agg[sec] = { r: 0, w: 0 });
    a.r += s.r || 0; a.w += s.w || 0;
  }
  const out = {};
  for (const [sec, a] of Object.entries(agg)) if (a.r + a.w > 0) out[sec] = a.w / (a.r + a.w);
  return out;
}
/** 科目ごとの進み具合 */
export function progressOf(exam) {
  const secDone = (e) => {
    if (!e) return { done: 0, total: 0 };
    const all = e.majors.flatMap((m) => m.sections);
    return { done: all.filter((s) => isRead(s.id)).length, total: all.length };
  };
  const a1 = secDone(exam.a1);
  const a2 = secDone(exam.cur);
  const bTotal = exam.cur ? exam.cur.b_questions : 0;
  const bAnswered = Object.keys(state.q).filter((id) => state.q[id].r + state.q[id].w > 0 && exam.bIds.has(id)).length;
  return { a1, a2, b: { done: bAnswered, total: bTotal } };
}
