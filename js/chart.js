// マイルストーン評価ごとの正答率の推移(SVG)
import { h, svg } from './dom.js';

const SUBJECTS = [
  { id: 'A-1', label: '科目A-1', cls: 's-a1', shape: 'circle' },
  { id: 'A-2', label: '科目A-2', cls: 's-a2', shape: 'square' },
  { id: 'B', label: '科目B', cls: 's-b', shape: 'tri' },
];

/** 評価日ごと・科目ごとの最新の記録 → { 評価日ID: { 科目: {pct, correct, total} } } */
export function latestScores(evals, milestoneIds, exam) {
  const out = {};
  for (const id of milestoneIds) out[id] = {};
  for (const ev of [...evals].sort((a, b) => a.t - b.t)) {
    if (!(ev.milestone in out)) continue;
    for (const sc of ev.scores || []) {
      if (sc.subject !== 'A-1' && ev.exam !== exam) continue; // A-2・Bは受験区分のものだけ
      out[ev.milestone][sc.subject] = sc;
    }
  }
  return out;
}

function marker(shape, x, y, cls) {
  if (shape === 'circle') return svg('circle', { cx: x, cy: y, r: 4.5, class: `pt ${cls}` });
  if (shape === 'square') return svg('rect', { x: x - 4, y: y - 4, width: 8, height: 8, class: `pt ${cls}` });
  return svg('polygon', { points: `${x},${y - 5.5} ${x + 5},${y + 4} ${x - 5},${y + 4}`, class: `pt ${cls}` });
}

export function trendChart(milestones, evals, exam) {
  const W = 360, H = 250, L = 38, R = 12, T = 14, B = 58;
  const pw = W - L - R, ph = H - T - B;
  const n = milestones.length;
  const xs = milestones.map((_, i) => L + ((i + 0.5) * pw) / Math.max(n, 1));
  const y = (p) => T + ph - (p / 100) * ph;
  const scores = latestScores(evals, milestones.map((m) => m.id), exam);
  const g = svg('svg', { viewBox: `0 0 ${W} ${H}`, class: 'trend', role: 'img', 'aria-labelledby': 'trend-t trend-d', preserveAspectRatio: 'xMidYMid meet' });
  g.append(svg('title', { id: 'trend-t' }, '評価日ごとの正答率の推移'),
    svg('desc', { id: 'trend-d' }, '横軸は評価日、縦軸は正答率(%)。点は記録した評価の結果、短い横線は目標です。数値は下の表にもあります。'));
  for (const p of [0, 20, 40, 60, 80, 100]) {
    g.append(svg('line', { x1: L, x2: W - R, y1: y(p), y2: y(p), class: 'grid' }),
      svg('text', { x: L - 5, y: y(p) + 4, class: 'axis', 'text-anchor': 'end' }, `${p}`));
  }
  milestones.forEach((m, i) => {
    const [, mo, d] = m.date.split('-');
    g.append(svg('text', { x: xs[i], y: H - B + 16, class: 'axis', 'text-anchor': 'middle' }, m.name.replace(/\(.*\)/, '')),
      svg('text', { x: xs[i], y: H - B + 30, class: 'axis', 'text-anchor': 'middle' }, `${Number(mo)}/${Number(d)}`),
      svg('line', { x1: xs[i] - 14, x2: xs[i] + 14, y1: y(m.target), y2: y(m.target), class: 'tgt' }));
  });
  for (const s of SUBJECTS) {
    const pts = milestones.map((m, i) => (scores[m.id][s.id] ? { x: xs[i] + (SUBJECTS.indexOf(s) - 1) * 7, y: y(scores[m.id][s.id].pct) } : null));
    const run = pts.filter(Boolean);
    if (run.length > 1) g.append(svg('polyline', { points: run.map((p) => `${p.x},${p.y}`).join(' '), class: `ln ${s.cls}` }));
    for (const p of run) g.append(marker(s.shape, p.x, p.y, s.cls));
  }
  const legend = h('ul', { class: 'legend' },
    SUBJECTS.map((s) => h('li', null, h('span', { class: `lg ${s.cls} ${s.shape}`, 'aria-hidden': 'true' }), s.label)),
    h('li', null, h('span', { class: 'lg tgt', 'aria-hidden': 'true' }), '目標(仮)'));
  const rows = milestones.map((m) => h('tr', null, h('th', { scope: 'row' }, `${m.name} ${m.date}`), h('td', null, `${m.target}%`),
    SUBJECTS.map((s) => { const sc = scores[m.id][s.id]; return h('td', null, sc ? `${sc.pct}%(${sc.correct}/${sc.total})` : '—'); })));
  const any = milestones.some((m) => Object.keys(scores[m.id]).length);
  return h('div', { class: 'trend-wrap' }, g, legend,
    any ? null : h('p', { class: 'meta' }, 'まだ評価の記録がありません。模試の結果の画面から「評価の記録にする」を押すと、ここに点が付きます。'),
    h('details', { class: 'numbers' }, h('summary', null, '数値で見る'),
      h('div', { class: 'tw' }, h('table', { class: 'qtable' },
        h('thead', null, h('tr', null, h('th', { scope: 'col' }, '評価日'), h('th', { scope: 'col' }, '目標'), SUBJECTS.map((s) => h('th', { scope: 'col' }, s.label)))),
        h('tbody', null, rows)))));
}
