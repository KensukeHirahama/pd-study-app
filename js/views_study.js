// 目次・節の本文・章末テスト・科目Bの領域
import { h, clear } from './dom.js';
import { state, save } from './store.js';
import { data, examById, sectionInfo, loadSection, loadMockPool, loadB, loadQuizOf } from './data.js';
import { rich } from './richtext.js';
import { mountQuiz } from './quiz.js';
import { markRead, isRead } from './progress.js';
import { pickRandom } from './mock_select.js';
import { CHAPTER_TEST_MAX, EXAM_LABEL } from './config.js';
import { crumbs, notFound, statusTag, examShort } from './ui.js';
import { sourceTag } from './question_view.js';
import { labelOf } from './data.js';

// ---- 目次 ----
export async function tocView() {
  const sel = state.settings.exam;
  const exams = ['A1', 'PD-M', 'PD-D', 'PD-S'].map((id) => examById(id)).filter(Boolean);
  const chapter = (e, m) => {
    const ready = m.sections.filter((s) => s.status === 'ready');
    return h('details', { class: 'chap', open: ready.length > 0 && (e.id === 'A1' || e.id === sel) ? true : null },
      h('summary', null, `第${m.no}章 ${m.name}`, h('span', { class: 'meta' }, ` ${m.sections.length}節${ready.length < m.sections.length ? `(内容あり ${ready.length})` : ''}`)),
      h('ul', { class: 'toc-list' },
        m.sections.map((s) => h('li', null,
          s.status === 'ready'
            ? h('a', { href: `#/s/${s.id}`, class: 'toc-item' }, h('span', { class: 'toc-no' }, String(s.no)), h('span', null, s.title),
              isRead(s.id) ? h('span', { class: 'tag o' }, '学習済み') : null, statusTag(s))
            : h('span', { class: 'toc-item off', 'aria-disabled': 'true' }, h('span', { class: 'toc-no' }, String(s.no)), h('span', null, s.title), statusTag(s)))),
        ready.length ? h('li', null, h('a', { class: 'toc-item test', href: `#/test/${e.id}/${m.no}` }, '章末テスト')) : null));
  };
  const examBlock = (e) => {
    const isA1 = e.id === 'A1';
    const hasA = e.majors.some((m) => m.sections.length);
    return h('details', { class: 'exam', open: isA1 || e.id === sel ? true : null },
      h('summary', null, h('b', null, isA1 ? '3区分共通' : EXAM_LABEL[e.id])),
      hasA ? h('div', { class: 'subject' }, h('h3', null, e.a_name), e.majors.map((m) => chapter(e, m))) : null,
      !isA1 ? h('div', { class: 'subject' }, h('h3', null, '科目B 技能(業務領域)'),
        e.areas.length ? h('ul', { class: 'toc-list' }, e.areas.map((a) => h('li', null,
          a.questions > 0
            ? h('a', { href: `#/b/${e.id}/${a.no}`, class: 'toc-item' }, h('span', { class: 'toc-no' }, String(a.no)), h('span', null, a.name), h('span', { class: 'meta' }, `${a.questions}問`))
            : h('span', { class: 'toc-item off', 'aria-disabled': 'true' }, h('span', { class: 'toc-no' }, String(a.no)), h('span', null, a.name), h('span', { class: 'tag w' }, '準備中')))))
          : h('p', { class: 'meta' }, '準備中')) : null);
  };
  return { title: '目次', node: h('div', null, h('h1', { tabindex: '-1' }, '目次'),
    h('p', { class: 'meta' }, '試験 › 科目 › 章 › 節の順に並んでいます。「準備中」の節は、まだ内容がありません。'), exams.map(examBlock)) };
}

// ---- 節の本文 ----
/** 本文の1段落 → ノード。「・」の箇条書き(行頭、または「。・」「:・」の後)は箇条書きにする */
export function bodyNodes(text) {
  const out = [];
  const lines = String(text).replace(/([。：:])・/g, '$1\u0000・').split(/\n|\u0000/);
  let list = null;
  for (const raw of lines) {
    const line = raw.trim();
    if (!line) continue;
    if (line.startsWith('・')) {
      if (!list) { list = h('ul', { class: 'bullets' }); out.push(list); }
      list.appendChild(h('li', null, rich(line.replace(/^・\s*/, ''))));
    } else {
      list = null;
      out.push(h('p', null, rich(line)));
    }
  }
  return out;
}

export async function sectionView({ id }) {
  const info = sectionInfo(id);
  if (!info) return notFound('この節は見つかりません。');
  const ex = examById(info.exam);
  const trail = [{ text: '目次', href: '#/toc' }, { text: `第${info.major_no}章 ${info.major}` }, { text: `${info.no} ${info.title}` }];
  if (info.status !== 'ready') {
    return { title: `${info.title}(準備中)`, node: h('article', { class: 'textbook' }, crumbs(trail),
      h('h1', { tabindex: '-1' }, `${info.no} ${info.title}`), h('p', { class: 'banner warn' }, 'この節は準備中です。内容ができたら表示されます。'),
      h('p', null, h('a', { class: 'btn', href: '#/toc' }, '目次へ'))) };
  }
  const sec = await loadSection(id);
  const terms = (sec.terms || []).map((t) => data.dict.get(t)).filter(Boolean);
  const all = ex.majors.flatMap((m) => m.sections);
  const k = all.findIndex((s) => s.id === id);
  const prev = all[k - 1];
  const nextS = all[k + 1];
  const quizBox = h('div', { class: 'quiz-box' });
  const startQuiz = () => {
    mountQuiz(quizBox, {
      questions: sec.quiz, kind: 'section', ref: id, heading: `節末チェック: ${sec.title}`,
      onFinish: () => { markRead(id); syncRead(); },
      onExit: showStartCard, exitLabel: '節の最初へ戻る',
    });
  };
  function showStartCard() {
    clear(quizBox);
    if (!sec.quiz.length) { quizBox.append(h('p', { class: 'meta' }, '節末チェックは準備中です。')); return; }
    const b = h('button', { type: 'button', class: 'btn primary' }, `節末チェックを始める(${sec.quiz.length}問)`);
    b.addEventListener('click', () => { startQuiz(); quizBox.scrollIntoView({ block: 'start' }); });
    quizBox.append(h('p', null, '5問程度の四肢択一です。間違えた問題は「復習」に入ります。'), b);
  }
  showStartCard();
  const readBtn = h('button', { type: 'button', class: 'btn', 'aria-pressed': isRead(id) ? 'true' : 'false' });
  function syncRead() { const on = isRead(id); readBtn.setAttribute('aria-pressed', on ? 'true' : 'false'); readBtn.textContent = on ? '学習済み(押すと外す)' : 'この節を学習済みにする'; }
  readBtn.addEventListener('click', () => { markRead(id, !isRead(id)); syncRead(); });
  syncRead();

  const lessonEls = sec.lessons.map((l, i) => h('section', { class: 'lesson', 'aria-labelledby': `les-${i}` },
    h('h2', { id: `les-${i}` }, l.heading), (l.body || []).map(bodyNodes)));
  const jump = (el) => () => el.scrollIntoView({ block: 'start', behavior: 'smooth' });
  const termsSec = h('section', { class: 'terms-sec', 'aria-labelledby': 'terms-h' },
    h('h2', { id: 'terms-h' }, `この節の用語(${terms.length}語)`),
    h('p', { class: 'meta' }, '用語をタップすると解説が開きます。'),
    h('ul', { class: 'term-grid' }, terms.map((e) => h('li', null,
      h('button', { type: 'button', class: 'gl-item', dataset: { term: e.term } }, h('span', { class: 'gl-name' }, labelOf(e)), h('span', { class: 'gl-short' }, e.short))))));
  const quizSec = h('section', { class: 'quiz-sec', 'aria-labelledby': 'quiz-h' }, h('h2', { id: 'quiz-h' }, '節末チェック'), quizBox);
  const outline = h('nav', { class: 'outline', 'aria-label': 'この節の内容' }, h('b', null, 'この節の内容'),
    h('ul', null, sec.lessons.map((l, i) => h('li', null, h('button', { type: 'button', class: 'linkish', onclick: jump(lessonEls[i]) }, l.heading))),
      h('li', null, h('button', { type: 'button', class: 'linkish', onclick: jump(termsSec) }, `用語一覧(${terms.length}語)`)),
      h('li', null, h('button', { type: 'button', class: 'linkish', onclick: jump(quizSec) }, '節末チェック'))));
  return {
    title: `${info.no} ${sec.title}`,
    node: h('article', { class: 'textbook' }, crumbs(trail),
      h('h1', { tabindex: '-1' }, `${info.no} ${sec.title}`),
      h('p', { class: 'meta' }, `${examShort(info.exam)} 第${info.major_no}章 ${info.major}`, statusTag(info) ? [' ', statusTag(info)] : null),
      h('div', { class: 'overview' }, h('p', null, rich(sec.overview))),
      outline, lessonEls, termsSec, quizSec,
      h('div', { class: 'actions' }, readBtn),
      h('nav', { class: 'pager', 'aria-label': '前後の節' },
        prev ? h('a', { class: 'btn', href: `#/s/${prev.id}` }, `‹ ${prev.no} ${prev.title}`) : h('span'),
        nextS ? h('a', { class: 'btn', href: `#/s/${nextS.id}` }, `${nextS.no} ${nextS.title} ›`) : h('span'))),
  };
}

// ---- 章末テスト(科目Aの章) ----
export async function chapterTestView({ exam, major }) {
  const e = examById(exam);
  const m = e && e.majors.find((x) => String(x.no) === String(major));
  if (!m) return notFound('この章は見つかりません。');
  const ready = m.sections.filter((s) => s.status === 'ready');
  const quiz = await loadQuizOf(ready.map((s) => s.id));
  const mockPool = (await loadMockPool(exam)).filter((q) => q.major_no === m.no);
  const seen = new Set();
  const pool = [...quiz, ...mockPool].filter((q) => (seen.has(q.id) ? false : (seen.add(q.id), true)));
  const box = h('div', { class: 'quiz-box' });
  const intro = () => {
    clear(box);
    const n = Math.min(CHAPTER_TEST_MAX, pool.length);
    if (!n) { box.append(h('p', { class: 'meta' }, 'この章の問題は準備中です。')); return; }
    const b = h('button', { type: 'button', class: 'btn primary' }, `章末テストを始める(${n}問)`);
    b.addEventListener('click', () => mountQuiz(box, { questions: pickRandom(pool, CHAPTER_TEST_MAX), kind: 'chapter', ref: `${exam}-${m.no}`,
      heading: `章末テスト: 第${m.no}章 ${m.name}`, onExit: intro, exitLabel: 'この章へ戻る' }));
    box.append(h('p', null, `この章の節末チェックと模試用の問題(全${pool.length}問)から、最大${CHAPTER_TEST_MAX}問をランダムに出します。`), b);
  };
  intro();
  return { title: `章末テスト 第${m.no}章 ${m.name}`, node: h('div', null,
    crumbs([{ text: '目次', href: '#/toc' }, { text: `${examShort(exam)} 第${m.no}章 ${m.name}` }, { text: '章末テスト' }]),
    h('h1', { tabindex: '-1' }, `章末テスト 第${m.no}章 ${m.name}`),
    h('div', { class: 'card' }, box),
    h('ul', { class: 'toc-list' }, ready.map((s) => h('li', null, h('a', { class: 'toc-item', href: `#/s/${s.id}` }, h('span', { class: 'toc-no' }, String(s.no)), h('span', null, s.title)))))) };
}

// ---- 科目Bの領域 ----
export async function bAreaView({ exam, area }) {
  const e = examById(exam);
  const a = e && e.areas.find((x) => String(x.no) === String(area));
  if (!a) return notFound('この領域は見つかりません。');
  const qs = (await loadB(exam)).filter((q) => q.area_no === a.no);
  const box = h('div', { class: 'quiz-box' });
  const intro = () => {
    clear(box);
    if (!qs.length) { box.append(h('p', { class: 'meta' }, 'この領域の問題は準備中です。')); return; }
    const b = h('button', { type: 'button', class: 'btn primary' }, `事例問題を解く(${qs.length}問)`);
    b.addEventListener('click', () => mountQuiz(box, { questions: pickRandom(qs, CHAPTER_TEST_MAX), kind: 'b', ref: `${exam}-B${a.no}`,
      heading: `科目B ${a.name}`, onExit: intro, exitLabel: 'この領域へ戻る' }));
    box.append(h('p', null, '長めの事例文を読み、解答群から最も適切な組合せを選びます(本番の科目Bと同じ形式)。'), b);
  };
  intro();
  return { title: `科目B ${a.name}`, node: h('div', null,
    crumbs([{ text: '目次', href: '#/toc' }, { text: `${exam} 科目B` }, { text: `領域${a.no}` }]),
    h('h1', { tabindex: '-1' }, `科目B 領域${a.no} ${a.name}`),
    h('div', { class: 'card' }, box),
    h('h2', null, `収録している問題(${qs.length}問)`),
    h('ul', { class: 'toc-list' }, qs.map((q) => h('li', null, h('span', { class: 'toc-item off' }, sourceTag(q), h('span', null, q.title || q.id))))),
    a.skills.length ? h('details', { class: 'chap' }, h('summary', null, `この領域の技能(小項目 ${a.skills.length}件)`),
      h('ul', { class: 'bullets' }, a.skills.map((s) => h('li', null, s)))) : null) };
}
