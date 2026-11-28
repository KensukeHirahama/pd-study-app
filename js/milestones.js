// マイルストーン(評価日)の計算
import { MILESTONE_DEFAULTS, NEAR_DAYS } from './config.js';
import { daysBetween, isValidISO } from './dates.js';

/** 既定値に利用者の変更(overrides[id] = {date, target})を重ねる */
export function effectiveMilestones(overrides = {}) {
  return MILESTONE_DEFAULTS.map((m) => {
    const o = overrides[m.id] || {};
    const date = isValidISO(o.date) ? o.date : m.date;
    const t = Number(o.target);
    const target = Number.isFinite(t) && t >= 0 && t <= 100 ? Math.round(t) : m.target;
    return { ...m, date, target, changed: date !== m.date || target !== m.target };
  });
}
/** この区分で関係する評価日(中間評価1・2 と、その区分の申込締切) */
export function relevantFor(list, exam) {
  return list.filter((m) => !m.exam || m.exam === exam).sort((a, b) => (a.date < b.date ? -1 : a.date > b.date ? 1 : 0));
}
export function nextMilestone(list, exam, today) {
  const rel = relevantFor(list, exam);
  const upcoming = rel.find((m) => m.date >= today);
  if (upcoming) return { m: upcoming, days: daysBetween(today, upcoming.date), past: false };
  const last = rel[rel.length - 1];
  return last ? { m: last, days: daysBetween(today, last.date), past: true } : null;
}
export const isNear = (days) => days >= 0 && days <= NEAR_DAYS;
