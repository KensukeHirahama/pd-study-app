// 復習の間隔(Leitner方式)。正解で箱が1つ上がり間隔が延びる。不正解は最初の箱(0)に戻り、その日の復習に入る。
import { addDays } from './dates.js';
export const INTERVALS = [0, 1, 3, 7, 14, 30]; // 箱番号 → 次に出すまでの日数
export const MAX_BOX = INTERVALS.length - 1;

export function applyAnswer(stat, correct, today, nowMs = Date.now()) {
  const s = { b: 0, d: today, r: 0, w: 0, t: 0, ...(stat || {}) };
  if (correct) {
    s.b = Math.min((s.b || 0) + 1, MAX_BOX);
    s.d = addDays(today, INTERVALS[s.b]);
    s.r += 1;
  } else {
    s.b = 0;
    s.d = today;
    s.w += 1;
  }
  s.t = nowMs;
  return s;
}
export function isDue(stat, today) {
  return !!stat && (stat.r + stat.w) > 0 && typeof stat.d === 'string' && stat.d <= today;
}
/** 復習の対象(間違えた問題が先、次に期限の古い順) */
export function dueIds(qstats, today) {
  return Object.keys(qstats)
    .filter((id) => isDue(qstats[id], today))
    .sort((a, b) => (qstats[a].b - qstats[b].b) || (qstats[a].d < qstats[b].d ? -1 : qstats[a].d > qstats[b].d ? 1 : 0) || (a < b ? -1 : 1));
}
