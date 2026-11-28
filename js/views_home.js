// ホーム(ダッシュボード型)
import { h } from './dom.js';
import { state, storageBackend } from './store.js';
import { examById, bIdsOf } from './data.js';
import { progressOf, dueToday, isRead } from './progress.js';
import { effectiveMilestones, nextMilestone, isNear } from './milestones.js';
import { todayISO } from './dates.js';
import { EXAM_LABEL, MOCK_SPEC } from './config.js';
import { meter } from './ui.js';
import { poolSizes } from './mock.js';

export async function homeView() {
  const examId = state.settings.exam;
  const exam = examById(examId);
  const today = todayISO();
  const ms = effectiveMilestones(state.milestones);
  const nx = nextMilestone(ms, examId, today);
  const prog = progressOf({ a1: examById('A1'), cur: exam, bIds: bIdsOf(examId) });
  const due = dueToday().length;
  const sizes = poolSizes(examId);

  const pctOf = (p) => (p.total ? Math.round((p.done / p.total) * 100) : 0);
  const row = (title, p, unit, ready) => {
    const pct = pctOf(p);
    return h('div', { class: 'row' },
      h('div', { class: 'row-top' }, h('b', null, title), h('span', { class: 'pct-text' }, ready ? `${pct}%` : '準備中')),
      meter(ready ? pct : 0, `${title}の進み具合`),
      h('p', { class: 'meta' }, ready ? `${p.total}${unit}中${p.done}${unit}` : 'この科目の内容はまだありません'));
  };
  const a2Ready = anyReady(exam);
  const bReady = prog.b.total > 0;

  // 次のマイルストーン
  let msCard = null;
  let nearBanner = null;
  if (nx) {
    const { m, days, past } = nx;
    const dayText = past ? `${-days}日前に過ぎました` : days === 0 ? '今日です' : `あと${days}日`;
    msCard = h('div', { class: 'row ms-row' },
      h('div', { class: 'row-top' }, h('b', null, '次のマイルストーン'), h('a', { href: '#/milestones', class: 'small-link' }, '日付・目標を変える')),
      h('p', { class: 'ms-name' }, h('span', { class: 'tag w' }, '仮'), ` ${m.name} ${m.date}`, h('br'), h('b', { class: 'days' }, dayText),
        `/ 目標 ${m.target}%`),
      h('p', { class: 'meta' }, m.desc));
    if (!past && isNear(days)) {
      nearBanner = h('div', { class: 'banner warn', role: 'status' }, `評価日が近づいています(${m.name} ${m.date}、${dayText})。`,
        h('a', { href: '#/mock', class: 'small-link' }, '模試を受ける'));
    }
  }
  const next = firstUnread(exam) || firstUnread(examById('A1'));
  const notices = [];
  if (storageBackend() === 'memory') {
    notices.push(h('div', { class: 'banner warn', role: 'status' }, 'この端末のブラウザでは学習記録を保存できません。「設定」から記録を書き出してバックアップしてください。'));
  }
  if (state.session) {
    notices.push(h('div', { class: 'banner', role: 'status' }, '受験中の模試があります。', h('a', { href: '#/mock/run', class: 'small-link' }, '続きから受ける')));
  }
  return {
    title: 'ホーム',
    node: h('div', { class: 'home' },
      h('h1', { tabindex: '-1' }, 'ホーム'),
      h('p', { class: 'meta' }, `受験する区分: ${EXAM_LABEL[examId]}(「設定」で変えられます)`),
      notices, nearBanner, msCard,
      h('h2', { class: 'sr-only' }, '進み具合'),
      row('科目A-1 共通知識', prog.a1, '節', anyReady(examById('A1'))),
      row(`${examId} 科目A-2 専門知識`, prog.a2, '節', a2Ready),
      row(`${examId} 科目B 技能`, prog.b, '問', bReady),
      h('div', { class: 'row review-row' },
        h('div', { class: 'row-top' }, h('b', null, `今日の復習 ${due}問`)),
        h('p', { class: 'meta' }, '間違えた問題・前に正解してから時間がたった問題'),
        due ? h('a', { class: 'btn primary', href: '#/review' }, '復習する') : h('span', { class: 'meta' }, '今日の復習はありません。節末チェックや模試を解くと、ここに入ります。')),
      next ? h('div', { class: 'row' }, h('b', null, '続きから'), h('p', null, h('a', { href: `#/s/${next.id}` }, `${examLabelShort(next.exam)} ${next.no} ${next.title}`), 'を読む')) : null,
      h('div', { class: 'row mock-row' },
        h('b', null, '本番形式の模試を受ける'),
        h('p', { class: 'meta' }, `${MOCK_SPEC.a1.minutes}分・${MOCK_SPEC.a1.parts[0].count}問(科目A-1) / ${MOCK_SPEC.a2b.minutes}分・A-2 ${MOCK_SPEC.a2b.parts[0].count}問+B ${MOCK_SPEC.a2b.parts[1].count}問`),
        h('div', { class: 'actions' },
          h('a', { class: 'btn primary', href: '#/mock' }, '模試へ'),
          sizes.a1 + sizes.exam + sizes.b === 0 ? h('span', { class: 'meta' }, '問題は準備中です') : null))),
  };
}
const anyReady = (e) => !!e && e.majors.some((m) => m.sections.some((s) => s.status === 'ready'));
const examLabelShort = (id) => (id === 'A1' ? 'A-1' : id);
function firstUnread(exam) {
  if (!exam) return null;
  for (const m of exam.majors) for (const s of m.sections) if (s.status === 'ready' && !isRead(s.id)) return { ...s, exam: exam.id };
  return null;
}
