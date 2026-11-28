// 模試の採点(DOMを使わない純粋な計算)
import { PASS_LINE } from './config.js';

/**
 * session: {parts:[{subject,label,from,to}], qids, answers:{qid:選んだ番号}}
 * qmap: 問題ID → 問題。fieldOf(q): 分野名を返す関数
 * 未回答は不正解として数える。
 */
export function grade(session, qmap, fieldOf, passLine = PASS_LINE) {
  const items = session.qids.map((id) => {
    const q = qmap.get(id);
    const sel = Object.prototype.hasOwnProperty.call(session.answers || {}, id) ? session.answers[id] : null;
    return { q, sel, answered: sel !== null && sel !== undefined, correct: !!q && sel === q.answer, flagged: !!(session.flags || {})[id] };
  }).filter((it) => it.q);
  const parts = session.parts.map((p) => {
    const its = items.filter((it) => {
      const i = session.qids.indexOf(it.q.id);
      return i >= p.from && i < p.to;
    });
    const total = its.length;
    const correct = its.filter((x) => x.correct).length;
    const answered = its.filter((x) => x.answered).length;
    const pct = total ? Math.round((correct / total) * 1000) / 10 : 0;
    const need = Math.ceil(total * passLine - 1e-9);
    const fields = new Map();
    for (const it of its) {
      const name = fieldOf(it.q) || '(分野不明)';
      const f = fields.get(name) || { name, total: 0, correct: 0 };
      f.total += 1; if (it.correct) f.correct += 1;
      fields.set(name, f);
    }
    return {
      subject: p.subject, label: p.label, total, correct, answered, pct, need,
      pass: total > 0 && correct >= need,
      diff: correct - need, // 0以上なら仮の合格ライン以上
      requested: p.requested ?? total,
      fields: [...fields.values()].map((f) => ({ ...f, pct: Math.round((f.correct / f.total) * 1000) / 10 }))
        .sort((a, b) => a.pct - b.pct || b.total - a.total),
      items: its,
    };
  });
  const total = items.length;
  const correct = items.filter((x) => x.correct).length;
  return { parts, items, total, correct };
}
