// 模試の出題の選び方
import { FOCUS_SECTIONS, FOCUS_WEIGHT } from './config.js';

function shuffle(a, rng) {
  const x = a.slice();
  for (let i = x.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1));
    [x[i], x[j]] = [x[j], x[i]];
  }
  return x;
}

/**
 * 科目A用: プール(各問に section がある)から count 問を選ぶ。
 * 節ごとの重み = (重点分野なら FOCUS_WEIGHT) × (1 + 弱さ)。弱さ(0〜1)は weakness[節ID]=過去の誤答率。
 * 重みに比例して節を選び、その節の未選択の問題から1問ずつ取る。
 */
export function pickA(pool, count, { focus = [], weakness = {}, rng = Math.random } = {}) {
  const groups = new Map();
  for (const q of pool) {
    if (!groups.has(q.section)) groups.set(q.section, []);
    groups.get(q.section).push(q);
  }
  for (const [k, v] of groups) groups.set(k, shuffle(v, rng));
  const weight = (sec) => (focus.includes(sec) ? FOCUS_WEIGHT : 1) * (1 + (weakness[sec] || 0));
  const chosen = [];
  while (chosen.length < count) {
    const cand = [...groups.entries()].filter(([, v]) => v.length);
    if (!cand.length) break;
    const total = cand.reduce((s, [k]) => s + weight(k), 0);
    let r = rng() * total;
    let pick = cand[cand.length - 1];
    for (const c of cand) { r -= weight(c[0]); if (r < 0) { pick = c; break; } }
    chosen.push(pick[1].pop());
  }
  return shuffle(chosen, rng);
}
export const FOCUS = FOCUS_SECTIONS;

/** 科目B用: 領域をひとまわりずつ回しながら、各領域からランダムに選ぶ(領域のかたよりを減らす) */
export function pickB(pool, count, { rng = Math.random } = {}) {
  const groups = new Map();
  for (const q of pool) {
    const k = q.area_no ?? 0;
    if (!groups.has(k)) groups.set(k, []);
    groups.get(k).push(q);
  }
  for (const [k, v] of groups) groups.set(k, shuffle(v, rng));
  const order = shuffle([...groups.keys()], rng);
  const chosen = [];
  while (chosen.length < count) {
    let any = false;
    for (const k of order) {
      const arr = groups.get(k);
      if (arr.length && chosen.length < count) { chosen.push(arr.pop()); any = true; }
    }
    if (!any) break;
  }
  return chosen;
}
/** 章末テスト・復習用: 単純にランダムに最大 count 問 */
export function pickRandom(pool, count, rng = Math.random) {
  return shuffle(pool, rng).slice(0, count);
}
