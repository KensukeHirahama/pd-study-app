// 四肢択一の練習(節末チェック・章末テスト・復習・科目Bの練習)。回答後に正誤と解説を出す。
import { h, clear, announce } from './dom.js';
import { questionBody, choicesEl, explanationEl, choiceLabel, sourceTag, citation } from './question_view.js';
import { recordAnswer, recordHistory } from './progress.js';
import { rich } from './richtext.js';

/**
 * root に問題を1問ずつ出す。
 * opts: { questions, kind, ref, heading, onFinish({total, correct}), exitLabel, onExit }
 */
export function mountQuiz(root, opts) {
  const { kind, ref, heading = '', onFinish, onExit, exitLabel = '戻る' } = opts;
  let questions = opts.questions.slice();
  let idx = 0;
  let results = [];
  let recorded = false;

  function start(qs) {
    questions = qs; idx = 0; results = []; recorded = false;
    showQuestion();
  }

  function head(extra) {
    return h('div', { class: 'quiz-head' }, h('strong', null, heading), extra);
  }

  function showQuestion() {
    const q = questions[idx];
    let selected = null;
    const name = `qz-${q.id}-${idx}`;
    const submit = h('button', { type: 'submit', class: 'btn primary', disabled: true }, '回答する');
    const holder = h('div', { class: 'choices-holder' });
    const form = h('form', { class: 'quiz-form', novalidate: true });
    const renderChoices = (locked) => {
      clear(holder);
      holder.appendChild(choicesEl(q, name, {
        selected, locked, answer: locked ? q.answer : null,
        onChange: (i) => { selected = i; submit.disabled = false; },
      }));
    };
    renderChoices(false);
    form.append(holder, h('div', { class: 'actions' }, submit));
    const feedback = h('div', { class: 'feedback', role: 'status', tabindex: '-1' });
    const title = h('h3', { class: 'qno', tabindex: '-1' }, `第${idx + 1}問 / ${questions.length}問`);
    clear(root);
    root.append(head(), title, h('div', { class: 'card qcard' }, questionBody(q), form), feedback);

    form.addEventListener('submit', (ev) => {
      ev.preventDefault();
      if (selected === null) return;
      const correct = selected === q.answer;
      results.push({ q, sel: selected, correct });
      recordAnswer(q.id, correct);
      renderChoices(true);
      submit.disabled = true; submit.hidden = true;
      const last = idx + 1 >= questions.length;
      const next = h('button', { type: 'button', class: 'btn primary' }, last ? '結果を見る' : '次の問題へ');
      next.addEventListener('click', () => { if (last) showSummary(); else { idx += 1; showQuestion(); } });
      clear(feedback);
      feedback.append(
        h('p', { class: correct ? 'verdict ok' : 'verdict ng' },
          correct ? '正解です。' : `不正解です。正解は「${choiceLabel(q.answer)}」です。`),
        explanationEl(q), h('div', { class: 'actions' }, next));
      announce(correct ? '正解です' : `不正解です。正解は${choiceLabel(q.answer)}`);
      feedback.focus({ preventScroll: false });
      feedback.scrollIntoView({ block: 'nearest', behavior: 'smooth' });
    });
    title.focus({ preventScroll: true });
  }

  function showSummary() {
    const total = results.length;
    const correct = results.filter((r) => r.correct).length;
    const pct = total ? Math.round((correct / total) * 100) : 0;
    if (!recorded) {
      recorded = true;
      recordHistory({ kind, ref, total, correct });
      if (onFinish) onFinish({ total, correct, pct });
    }
    const wrong = results.filter((r) => !r.correct);
    const again = h('button', { type: 'button', class: 'btn' }, 'もう一度やる');
    again.addEventListener('click', () => start(opts.questions.slice()));
    const retryWrong = wrong.length ? h('button', { type: 'button', class: 'btn' }, `間違えた${wrong.length}問だけやり直す`) : null;
    if (retryWrong) retryWrong.addEventListener('click', () => start(wrong.map((r) => r.q)));
    const exit = onExit ? h('button', { type: 'button', class: 'btn' }, exitLabel) : null;
    if (exit) exit.addEventListener('click', onExit);
    clear(root);
    const title = h('h3', { class: 'qno', tabindex: '-1' }, '結果');
    root.append(head(), title,
      h('div', { class: 'card result-card' },
        h('p', { class: 'score', role: 'status' }, h('b', null, `${correct} / ${total}問 正解`), `(${pct}%)`),
        h('p', { class: 'meta' }, wrong.length ? '間違えた問題は「復習」に入りました。間隔をおいて出し直します。' : 'すべて正解です。')),
      h('ol', { class: 'result-list' }, results.map((r) => h('li', { class: r.correct ? 'ok' : 'ng' },
        h('details', null,
          h('summary', null, h('span', { class: 'mark', 'aria-label': r.correct ? '正解' : '不正解' }, r.correct ? '○' : '×'),
            ' ', r.q.title || shorten(r.q.question)),
          h('div', { class: 'detail' }, sourceTag(r.q), citation(r.q),
            h('p', { class: 'qtext' }, rich(r.q.question)),
            h('p', null, `正解: ${choiceLabel(r.q.answer)}  ${r.q.choices[r.q.answer]}`),
            h('p', null, `あなたの回答: ${choiceLabel(r.sel)}  ${r.q.choices[r.sel]}`),
            explanationEl(r.q)))))),
      h('div', { class: 'actions' }, retryWrong, again, exit));
    title.focus({ preventScroll: true });
  }

  if (!questions.length) { clear(root); root.append(h('p', { class: 'meta' }, '出題できる問題がありません。')); return; }
  start(questions);
}
function shorten(s) { const t = String(s).replace(/\s+/g, ' '); return t.length > 48 ? t.slice(0, 48) + '…' : t; }
