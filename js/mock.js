// 本番形式の模試(CBT風): 出題の組み立て・受験画面・採点結果
import { h, clear, append, announce, confirmDialog } from './dom.js';
import { state, save, flush } from './store.js';
import { examById, loadMockPool, loadB, loadQuestionsByIds, sectionInfo } from './data.js';
import { MOCK_SPEC, FOCUS_SECTIONS, PASS_LINE } from './config.js';
import { pickA, pickB } from './mock_select.js';
import { weaknessBySection, recordAnswer, recordHistory } from './progress.js';
import { questionBody, choicesEl, explanationEl, choiceLabel, sourceTag, citation } from './question_view.js';
import { grade } from './grade.js';
import { effectiveMilestones, relevantFor, nextMilestone } from './milestones.js';
import { todayISO, formatJP } from './dates.js';

export const fieldOf = (q) => {
  if (q.area_name || q.area) return q.area_name || q.area; // 科目B: 業務領域
  const s = sectionInfo(q.section);
  return s ? `${s.exam === 'A1' ? 'A-1' : s.exam} ${s.no} ${s.title}` : q.section;
};

/** 模試の問題プールの大きさ(画面の案内用)。index の数字から数える(ファイルは読まない) */
export function poolSizes(examId) {
  const cnt = (e) => (e ? e.majors.flatMap((m) => m.sections).reduce((s, x) => s + x.mock, 0) : 0);
  const ex = examById(examId);
  return { a1: cnt(examById('A1')), exam: cnt(ex), b: ex ? ex.b_questions : 0 };
}

export async function buildSession(kindId, examId) {
  const spec = MOCK_SPEC[kindId];
  const weakness = weaknessBySection();
  const qids = [];
  const parts = [];
  for (const part of spec.parts) {
    let picked = [];
    if (part.pool === 'a1') picked = pickA(await loadMockPool('A1'), part.count, { focus: FOCUS_SECTIONS, weakness });
    else if (part.pool === 'exam') picked = pickA(await loadMockPool(examId), part.count, { weakness });
    else picked = pickB(await loadB(examId), part.count);
    parts.push({ subject: part.subject, label: part.label, from: qids.length, to: qids.length + picked.length, requested: part.count });
    qids.push(...picked.map((q) => q.id));
  }
  const now = Date.now();
  return { kind: kindId, exam: examId, startedAt: now, deadline: now + spec.minutes * 60000, minutes: spec.minutes, qids, parts, answers: {}, flags: {}, cur: 0 };
}

const fmt = (ms) => {
  const s = Math.max(0, Math.ceil(ms / 1000));
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;
};

/** 受験画面。戻り値は後片づけ関数 */
export function runMock(root, session, qmap, { onFinish }) {
  const items = session.qids.map((id) => qmap.get(id));
  let cur = Math.min(Math.max(session.cur || 0, 0), items.length - 1);
  let timer = null;
  let finished = false;
  const partOf = (i) => session.parts.find((p) => i >= p.from && i < p.to) || session.parts[0];

  const timerEl = h('span', { class: 'mock-timer', role: 'timer', 'aria-label': '残り時間' });
  const listBtn = h('button', { type: 'button', class: 'btn sm' }, '問題一覧');
  const endBtn = h('button', { type: 'button', class: 'btn sm danger' }, '終了');
  const bar = h('div', { class: 'mock-bar' }, h('strong', { class: 'mock-title' }, MOCK_SPEC[session.kind].title),
    h('div', { class: 'mock-tools' }, h('span', { class: 'mock-time-wrap' }, '残り ', timerEl), listBtn, h('a', { class: 'btn sm', href: '#/', title: '中断してホームへ(時間は進みます)' }, '中断'), endBtn));
  const stage = h('div', { class: 'mock-stage' });
  const dlg = h('dialog', { class: 'dlg wide', 'aria-labelledby': 'mock-list-title' });
  root.classList.add('mock-root');
  clear(root);
  root.append(bar, stage, dlg);

  let warned = { 10: false, 5: false, 1: false };
  function tick() {
    const left = session.deadline - Date.now();
    timerEl.textContent = fmt(left);
    timerEl.classList.toggle('low', left <= 10 * 60000);
    for (const m of [10, 5, 1]) if (!warned[m] && left <= m * 60000 && left > 0) { warned[m] = true; announce(`残り${m}分です`); }
    if (left <= 0) finish(true);
  }

  async function finish(auto) {
    if (finished) return;
    finished = true;
    clearInterval(timer);
    if (dlg.open) dlg.close();
    const res = grade(session, qmap, fieldOf);
    for (const it of res.items) recordAnswer(it.q.id, it.correct); // 未回答は不正解として復習に入れる
    recordHistory({ kind: 'mock', ref: session.kind, total: res.total, correct: res.correct });
    state.last = {
      kind: session.kind, exam: session.exam, finishedAt: Date.now(), auto: !!auto,
      qids: session.qids, parts: session.parts, answers: session.answers, flags: session.flags,
      minutes: session.minutes, startedAt: session.startedAt, recorded: null,
    };
    state.session = null;
    save();
    onFinish(auto);
  }

  const persist = () => { session.cur = cur; state.session = session; save(); flush(); }; // 受験中の状態はすぐ書き込む(再読み込みしても失わない)

  function render() {
    const q = items[cur];
    const part = partOf(cur);
    const sel = Object.prototype.hasOwnProperty.call(session.answers, q.id) ? session.answers[q.id] : null;
    const flagged = !!session.flags[q.id];
    const flagBtn = h('button', { type: 'button', class: 'btn sm', 'aria-pressed': flagged ? 'true' : 'false' }, flagged ? '見直しフラグを外す' : '見直しフラグを付ける');
    flagBtn.addEventListener('click', () => {
      if (session.flags[q.id]) delete session.flags[q.id]; else session.flags[q.id] = true;
      persist(); render();
    });
    const clearBtn = h('button', { type: 'button', class: 'btn sm', hidden: sel === null }, '回答を取り消す');
    clearBtn.addEventListener('click', () => { delete session.answers[q.id]; persist(); renderListIfOpen(); render(); });
    const prev = h('button', { type: 'button', class: 'btn', disabled: cur === 0 }, '‹ 前の問題');
    const next = h('button', { type: 'button', class: 'btn primary', disabled: cur >= items.length - 1 }, '次の問題 ›');
    prev.addEventListener('click', () => go(cur - 1));
    next.addEventListener('click', () => go(cur + 1));
    const heading = h('h2', { class: 'mock-qno', tabindex: '-1' }, `${part.label} 問${cur - part.from + 1}`,
      h('span', { class: 'meta' }, `(全体 ${cur + 1} / ${items.length})`));
    clear(stage);
    stage.append(
      h('div', { class: 'mock-qhead' }, heading, flagged ? h('span', { class: 'tag w' }, '見直し') : null),
      h('div', { class: 'card qcard' }, questionBody(q), choicesEl(q, `mk-${q.id}`, {
        selected: sel,
        onChange: (i) => { session.answers[q.id] = i; persist(); renderListIfOpen(); updateProgress(); clearBtn.hidden = false; },
      })),
      h('div', { class: 'actions mock-actions' }, prev, next, flagBtn, clearBtn),
      h('p', { class: 'meta', id: 'mock-progress' }, progressText()));
  }
  const progressText = () => `回答済み ${Object.keys(session.answers).length} / ${items.length}問、見直しフラグ ${Object.keys(session.flags).length}問`;
  const updateProgress = () => { const p = document.getElementById('mock-progress'); if (p) p.textContent = progressText(); };
  function go(i) {
    cur = Math.min(Math.max(i, 0), items.length - 1);
    persist(); render();
    const hd = stage.querySelector('.mock-qno'); if (hd) hd.focus({ preventScroll: true });
    window.scrollTo({ top: 0 });
  }

  function listContent() {
    const answered = Object.keys(session.answers).length;
    const flaggedN = Object.keys(session.flags).length;
    const grid = (p) => h('div', { class: 'qgrid', role: 'group', 'aria-label': p.label },
      items.slice(p.from, p.to).map((q, k) => {
        const i = p.from + k;
        const a = Object.prototype.hasOwnProperty.call(session.answers, q.id);
        const f = !!session.flags[q.id];
        const b = h('button', { type: 'button', class: `qn${a ? ' done' : ''}${f ? ' flag' : ''}${i === cur ? ' cur' : ''}`,
          'aria-label': `${p.label} 問${k + 1} ${a ? '回答済み' : '未回答'}${f ? ' 見直し' : ''}`, 'aria-current': i === cur ? 'true' : null }, String(k + 1));
        b.addEventListener('click', () => { dlg.close(); go(i); });
        return b;
      }));
    const close = h('button', { type: 'button', class: 'btn' }, '閉じる');
    close.addEventListener('click', () => dlg.close());
    const end = h('button', { type: 'button', class: 'btn danger' }, '終了して採点する');
    end.addEventListener('click', () => { dlg.close(); askEnd(); });
    return [h('h2', { id: 'mock-list-title' }, '問題一覧'),
      h('p', { class: 'meta' }, `回答済み ${answered}問 / 未回答 ${items.length - answered}問 / 見直し ${flaggedN}問`),
      session.parts.map((p) => h('div', null, h('h3', null, p.label), grid(p))),
      h('p', { class: 'meta legend' }, '■ 回答済み  □ 未回答  ⚑(角の印)見直しフラグ  太枠 いまの問題'),
      h('div', { class: 'dlg-actions' }, close, end)];
  }
  function openList() { clear(dlg); append(dlg, listContent()); if (!dlg.open) dlg.showModal(); }
  function renderListIfOpen() { if (dlg.open) { clear(dlg); append(dlg, listContent()); } }
  async function askEnd() {
    const answered = Object.keys(session.answers).length;
    const ok = await confirmDialog(`未回答 ${items.length - answered}問、見直しフラグ ${Object.keys(session.flags).length}問です。終了して採点しますか?(終了後は答えを変えられません)`, { okLabel: '終了して採点する', danger: true, title: '模試を終了' });
    if (ok) finish(false);
  }
  listBtn.addEventListener('click', openList);
  endBtn.addEventListener('click', askEnd);

  persist();
  render();
  tick();
  timer = setInterval(tick, 1000);
  return () => { clearInterval(timer); root.classList.remove('mock-root'); };
}

/** 採点結果の画面 */
export async function renderResult(root, last) {
  clear(root);
  const qmap = await loadQuestionsByIds(last.qids);
  const session = { qids: last.qids, parts: last.parts, answers: last.answers, flags: last.flags };
  const res = grade(session, qmap, fieldOf);
  const ms = effectiveMilestones(state.milestones);
  const sel = h('select', { id: 'rec-ms', class: 'sel' });
  const rel = relevantFor(ms, last.exam).filter((m) => m.mocks.includes(last.kind));
  const nx = nextMilestone(rel, last.exam, todayISO());
  for (const m of rel) sel.appendChild(h('option', { value: m.id, selected: nx && nx.m.id === m.id }, `${m.name}(仮) ${m.date}`));
  const recMsg = h('p', { class: 'meta', role: 'status', id: 'rec-msg' });
  const recBtn = h('button', { type: 'button', class: 'btn' }, 'この結果を評価の記録にする');
  const showRecorded = () => { recMsg.textContent = last.recorded ? `「${(ms.find((m) => m.id === last.recorded) || {}).name || last.recorded}」の評価として記録しました。` : ''; recBtn.disabled = !!last.recorded; };
  recBtn.addEventListener('click', () => {
    if (last.recorded) return;
    last.recorded = sel.value;
    state.evals.push({ t: Date.now(), milestone: sel.value, mock: last.kind, exam: last.exam,
      scores: res.parts.map((p) => ({ subject: p.subject, correct: p.correct, total: p.total, pct: p.pct })) });
    save(); showRecorded(); announce('評価として記録しました');
  });
  showRecorded();

  const partCard = (p) => {
    const verdict = p.total === 0 ? '出題なし'
      : p.pass ? `仮の合格ライン${PASS_LINE * 100}%に達しています(${p.need}問以上のところ、${p.correct}問正解)`
        : `仮の合格ライン${PASS_LINE * 100}%に届いていません(あと${p.need - p.correct}問で達します)`;
    const meter = h('div', { class: 'meter big', role: 'img', 'aria-label': `正答率${p.pct}%、合格ライン${PASS_LINE * 100}%` }, h('i', null), h('span', { class: 'line', title: '仮の合格ライン' }));
    meter.firstChild.style.width = `${p.pct}%`;
    meter.lastChild.style.left = `${PASS_LINE * 100}%`;
    return h('div', { class: 'card part-card' },
      h('h3', null, p.label),
      h('p', { class: 'score' }, h('b', { class: 'pct' }, `${p.pct}%`), ` ${p.correct} / ${p.total}問正解(回答 ${p.answered}問)`),
      meter,
      h('p', { class: p.pass ? 'verdict ok' : 'verdict ng' }, verdict),
      p.requested !== p.total ? h('p', { class: 'meta' }, `※問題の数が足りなかったため、本番(${p.requested}問)より少ない${p.total}問で採点しました。`) : null,
      h('h4', null, '分野別の正答率(低い順)'),
      h('div', { class: 'tw' }, h('table', { class: 'qtable' },
        h('thead', null, h('tr', null, h('th', { scope: 'col' }, '分野'), h('th', { scope: 'col' }, '正解'), h('th', { scope: 'col' }, '正答率'))),
        h('tbody', null, p.fields.map((f) => h('tr', null, h('th', { scope: 'row' }, f.name), h('td', null, `${f.correct} / ${f.total}`), h('td', null, `${f.pct}%`)))))));
  };
  const detail = (p) => h('div', null, h('h3', null, `${p.label} 全問の解説`),
    h('ol', { class: 'result-list' }, p.items.map((it) => h('li', { class: it.correct ? 'ok' : 'ng' },
      h('details', null,
        h('summary', null, h('span', { class: 'mark', 'aria-label': it.correct ? '正解' : it.answered ? '不正解' : '未回答' }, it.correct ? '○' : '×'),
          ' ', it.q.title || shorten(it.q.question), it.answered ? '' : '(未回答)', it.flagged ? ' ⚑' : ''),
        h('div', { class: 'detail' }, sourceTag(it.q), citation(it.q),
          questionBody(it.q, { showSource: false }),
          h('p', null, `正解: ${choiceLabel(it.q.answer)}  ${it.q.choices[it.q.answer]}`),
          h('p', null, `あなたの回答: ${it.answered ? choiceLabel(it.sel) + '  ' + it.q.choices[it.sel] : '未回答'}`),
          explanationEl(it.q)))))));
  const when = new Date(last.finishedAt);
  append(root, [
    h('h1', { tabindex: '-1' }, '採点結果'),
    h('p', { class: 'meta' }, `${MOCK_SPEC[last.kind].title} / ${formatJP(todayISO(when))}に終了`),
    last.auto ? h('p', { class: 'banner warn', role: 'status' }, '制限時間になったため、自動で終了して採点しました。') : null,
    res.parts.map(partCard),
    h('div', { class: 'card' }, h('h3', null, 'マイルストーン評価として記録する'),
      h('p', { class: 'meta' }, '記録すると、評価日ごとの正答率の推移グラフに載ります(仮の評価日は「マイルストーン」で変えられます)。'),
      h('div', { class: 'row-inline' }, h('label', { for: 'rec-ms' }, '評価日'), sel, recBtn), recMsg),
    h('div', { class: 'actions' }, h('a', { class: 'btn primary', href: '#/mock' }, '模試のトップへ'), h('a', { class: 'btn', href: '#/review' }, '復習する'), h('a', { class: 'btn', href: '#/' }, 'ホームへ')),
    res.parts.map(detail)]);
}
function shorten(s) { const t = String(s).replace(/\s+/g, ' '); return t.length > 48 ? t.slice(0, 48) + '…' : t; }
