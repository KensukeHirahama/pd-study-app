// 用語集・復習・模試・マイルストーン・設定・このアプリについて
import { h, clear, announce, confirmDialog, once } from './dom.js';
import { state, save, exportObject, parseImport, replaceState, resetAll, flush, storageBackend, hasSaveFailed } from './store.js';
import { data, examById, loadQuestionsByIds, getJSON, labelOf } from './data.js';
import { sortEntries, groupOf, fold, GROUPS } from './glossary_sort.js';
import { dueToday } from './progress.js';
import { mountQuiz } from './quiz.js';
import { REVIEW_BATCH, EXAM_IDS, EXAM_LABEL, MOCK_SPEC, MILESTONE_DEFAULTS, PASS_LINE } from './config.js';
import { effectiveMilestones, relevantFor } from './milestones.js';
import { todayISO, daysBetween, isValidISO, formatJP } from './dates.js';
import { trendChart } from './chart.js';
import { buildSession, runMock, renderResult, poolSizes } from './mock.js';
import { notFound } from './ui.js';

// ---- 用語集 ----
let glossaryCache = null;
export async function glossaryView() {
  if (!glossaryCache) {
    const list = sortEntries([...data.dict.values()]);
    glossaryCache = list.map((e) => ({ e, g: groupOf(e), f: fold([e.term, e.label, e.reading, e.short].join(' ')) }));
  }
  const all = glossaryCache;
  let query = '';
  let mode = 'all';
  const input = h('input', { type: 'search', id: 'gl-q', class: 'inp', placeholder: '用語・読み・意味で検索(部分一致)', autocomplete: 'off', enterkeyhint: 'search' });
  const status = h('p', { class: 'meta', role: 'status', id: 'gl-status' });
  const nav = h('nav', { class: 'gl-nav', 'aria-label': '頭文字で移動' });
  const list = h('div', { class: 'gl-list' });
  const modes = [['all', 'すべて'], ['kana', '50音'], ['alpha', '英字・数字']];
  const modeBtns = h('div', { class: 'seg', role: 'group', 'aria-label': '並びの切り替え' }, modes.map(([id, label]) => {
    const b = h('button', { type: 'button', class: 'seg-btn', 'aria-pressed': id === mode ? 'true' : 'false', dataset: { mode: id } }, label);
    b.addEventListener('click', () => { mode = id; modeBtns.querySelectorAll('button').forEach((x) => x.setAttribute('aria-pressed', x.dataset.mode === id ? 'true' : 'false')); draw(); });
    return b;
  }));
  const inMode = (g) => mode === 'all' || (mode === 'kana' ? !/^[A-Z]$|^0-9$/.test(g) : /^[A-Z]$|^0-9$/.test(g));
  function draw() {
    const q = fold(query.trim());
    const rows = all.filter((x) => inMode(x.g) && (!q || x.f.includes(q)));
    clear(list); clear(nav);
    const groups = new Map();
    for (const r of rows) { if (!groups.has(r.g)) groups.set(r.g, []); groups.get(r.g).push(r.e); }
    const frag = document.createDocumentFragment();
    for (const g of GROUPS) {
      if (!groups.has(g)) continue;
      const hd = h('h2', { class: 'gl-group', id: `glg-${GROUPS.indexOf(g)}`, tabindex: '-1' }, g);
      const jb = h('button', { type: 'button', class: 'seg-btn', 'aria-label': `${g}へ移動` }, g);
      jb.addEventListener('click', () => hd.scrollIntoView({ block: 'start' }));
      nav.appendChild(jb);
      frag.append(hd, h('ul', { class: 'gl-ul' }, groups.get(g).map((e) => h('li', null,
        h('button', { type: 'button', class: 'gl-item', dataset: { term: e.term } },
          h('span', { class: 'gl-name' }, labelOf(e), e.reading ? h('span', { class: 'gl-read' }, ` (${e.reading})`) : null), h('span', { class: 'gl-short' }, e.short))))));
    }
    list.appendChild(frag);
    status.textContent = rows.length ? `${rows.length}語` : (data.dict.size ? '一致する用語がありません。' : '用語集は準備中です。');
  }
  let t = null;
  input.addEventListener('input', () => { clearTimeout(t); t = setTimeout(() => { query = input.value; draw(); }, 120); });
  draw();
  return { title: '用語集', node: h('div', null, h('h1', { tabindex: '-1' }, '用語集'),
    h('p', { class: 'meta' }, `全${data.dict.size}語。タップすると解説が開きます。`),
    h('div', { class: 'gl-tools' }, h('label', { for: 'gl-q', class: 'sr-only' }, '用語を検索'), input, modeBtns), status, nav, list) };
}

// ---- 復習 ----
export async function reviewView() {
  const root = h('div');
  async function draw() {
    clear(root);
    const ids = dueToday();
    root.append(h('h1', { tabindex: '-1' }, '復習'),
      h('p', { class: 'meta' }, '間違えた問題と、前に正解してから時間がたった問題を出し直します。正解すると次に出るまでの間隔が延び(1日→3日→7日→14日→30日)、間違えると最初に戻ります。'));
    if (!ids.length) {
      root.append(h('div', { class: 'card' }, h('p', null, '今日の復習はありません。'), h('p', { class: 'meta' }, '節末チェックや模試を解くと、間違えた問題がここに入ります。'),
        h('a', { class: 'btn', href: '#/toc' }, '目次へ')));
      return;
    }
    const batch = ids.slice(0, REVIEW_BATCH);
    const map = await loadQuestionsByIds(batch);
    const qs = batch.map((id) => map.get(id)).filter(Boolean);
    const box = h('div', { class: 'quiz-box' });
    const intro = () => {
      clear(box);
      box.append(h('p', null, `今日の復習: ${ids.length}問(1回に${Math.min(REVIEW_BATCH, ids.length)}問まで出します)`));
      if (!qs.length) { box.append(h('p', { class: 'meta' }, '対象の問題を読み込めませんでした(内容が更新された可能性があります)。')); return; }
      const b = h('button', { type: 'button', class: 'btn primary' }, '復習を始める');
      b.addEventListener('click', () => mountQuiz(box, { questions: qs, kind: 'review', ref: 'due', heading: '復習', onExit: draw, exitLabel: '復習の画面へ戻る' }));
      box.append(b);
    };
    intro();
    root.append(h('div', { class: 'card' }, box));
  }
  await draw();
  return { title: '復習', node: root };
}

// ---- 模試 ----
export async function mockTopView() {
  const examId = state.settings.exam;
  const sizes = poolSizes(examId);
  const exam = examById(examId);
  const card = (spec, parts) => {
    const need = spec.parts.map((p) => p.count);
    const have = parts;
    const total = have.reduce((a, b) => a + b, 0);
    const short = spec.parts.some((p, i) => have[i] < p.count);
    const btn = h('button', { type: 'button', class: 'btn primary', disabled: total === 0 }, total === 0 ? '準備中' : '始める');
    btn.addEventListener('click', async () => {
      if (state.session) {
        const ok = await confirmDialog('受験中の模試があります。破棄して新しく始めますか?', { okLabel: '破棄して始める', danger: true });
        if (!ok) return;
      }
      btn.disabled = true;
      const s = await buildSession(spec.id, examId);
      state.session = s; save();
      location.hash = '#/mock/run';
    });
    return h('div', { class: 'card mock-card' },
      h('h2', null, spec.title),
      h('ul', { class: 'facts' },
        h('li', null, `制限時間 ${spec.minutes}分`),
        spec.parts.map((p, i) => h('li', null, `${p.label}: ${p.count}問(収録済みの問題 ${have[i]}問)`))),
      short ? h('p', { class: 'meta' }, `※収録済みの問題が本番の問題数に足りないため、今は少ない問題数で出題します(問題数が増えると、自動で本番と同じ数になります)。`) : null,
      spec.id === 'a1' ? h('p', { class: 'meta' }, '重点分野(セキュリティ4節)を多めに出し、前に間違えた分野も多めに入れます。') : null,
      h('div', { class: 'actions' }, btn));
  };
  const resume = state.session ? h('div', { class: 'banner', role: 'status' }, '受験中の模試があります。', h('a', { class: 'small-link', href: '#/mock/run' }, '続きから受ける'),
    ' ', h('button', { type: 'button', class: 'linkish', onclick: async () => { if (await confirmDialog('受験中の模試を破棄します。よろしいですか?', { okLabel: '破棄する', danger: true })) { state.session = null; save(); window.dispatchEvent(new Event('hashchange')); } } }, '破棄する')) : null;
  const last = state.last ? h('p', null, h('a', { href: '#/mock/result' }, '直前の模試の結果を見る'), h('span', { class: 'meta' }, `(${MOCK_SPEC[state.last.kind].title})`)) : null;
  return { title: '模試', node: h('div', null, h('h1', { tabindex: '-1' }, '本番形式の模試'),
    h('p', { class: 'meta' }, `受験する区分: ${EXAM_LABEL[examId]}。本番(CBT)と同じ問題数・制限時間・画面の作りで受けます。仮の合格ライン(各科目${PASS_LINE * 100}%)と比べて採点します。`),
    resume, last,
    card(MOCK_SPEC.a1, [sizes.a1]),
    card(MOCK_SPEC.a2b, [sizes.exam, sizes.b]),
    exam && exam.id !== 'PD-M' ? h('p', { class: 'meta' }, `${examId} の内容は準備中です(段階2で追加します)。`) : null) };
}
export async function mockRunView() {
  if (!state.session) return { title: '模試', node: h('div', null, h('h1', { tabindex: '-1' }, '模試'), h('p', null, '受験中の模試はありません。'), h('a', { class: 'btn primary', href: '#/mock' }, '模試のトップへ')) };
  const session = state.session;
  const qmap = await loadQuestionsByIds(session.qids);
  if (session.qids.some((id) => !qmap.has(id))) { // 内容が更新されて無くなった問題があれば、残りだけで続ける
    const ids = [];
    session.parts = session.parts.map((p) => {
      const keep = session.qids.slice(p.from, p.to).filter((id) => qmap.has(id));
      const np = { ...p, from: ids.length, to: ids.length + keep.length };
      ids.push(...keep);
      return np;
    });
    session.qids = ids;
  }
  const root = h('div', { class: 'mock-wrap' });
  // 受験中に制限時間が過ぎていた場合は、runMock の最初の tick で自動終了して採点結果へ進む
  const cleanup = runMock(root, session, qmap, { onFinish: () => { location.hash = '#/mock/result'; } });
  return { title: '模試を受験中', node: root, cleanup, focusMode: true };
}
export async function mockResultView() {
  if (!state.last) return { title: '採点結果', node: h('div', null, h('h1', { tabindex: '-1' }, '採点結果'), h('p', null, '採点結果はまだありません。'), h('a', { class: 'btn primary', href: '#/mock' }, '模試のトップへ')) };
  const root = h('div');
  await renderResult(root, state.last);
  return { title: '採点結果', node: root };
}

// ---- マイルストーン ----
export async function milestonesView() {
  const examId = state.settings.exam;
  const root = h('div');
  const draw = once(function draw() {
    clear(root);
    const ms = effectiveMilestones(state.milestones);
    const today = todayISO();
    root.append(h('h1', { tabindex: '-1' }, 'マイルストーン'),
      h('p', { class: 'meta' }, 'IPAは新試験の日程をまだ発表していないため、評価日はすべて仮の値です。IPAが発表したら、ここで日付と目標を変えてください。'));
    for (const m of ms) {
      const days = daysBetween(today, m.date);
      const rel = !m.exam || m.exam === examId;
      const evs = state.evals.filter((e) => e.milestone === m.id && (e.exam === examId || e.scores.every((s) => s.subject === 'A-1')));
      const dateIn = h('input', { type: 'date', id: `ms-d-${m.id}`, class: 'inp', value: m.date, min: '2024-01-01', max: '2035-12-31' });
      const tgtIn = h('input', { type: 'number', id: `ms-t-${m.id}`, class: 'inp num', value: String(m.target), min: '0', max: '100', step: '1', inputmode: 'numeric' });
      const err = h('p', { class: 'err', role: 'alert' });
      const apply = () => {
        const d = dateIn.value; const t = Number(tgtIn.value);
        if (!isValidISO(d)) { err.textContent = '日付を正しく入力してください。'; return; }
        if (!Number.isFinite(t) || t < 0 || t > 100 || tgtIn.value === '') { err.textContent = '目標は0〜100の数で入力してください。'; return; }
        err.textContent = '';
        const def = MILESTONE_DEFAULTS.find((x) => x.id === m.id);
        if (d === def.date && t === def.target) delete state.milestones[m.id]; else state.milestones[m.id] = { date: d, target: Math.round(t) };
        save(); draw(); announce(`${m.name}を更新しました`);
      };
      dateIn.addEventListener('change', apply); tgtIn.addEventListener('change', apply);
      const reset = m.changed ? h('button', { type: 'button', class: 'btn sm', onclick: () => { delete state.milestones[m.id]; save(); draw(); } }, '既定に戻す') : null;
      root.append(h('section', { class: `card ms-card${rel ? '' : ' dim'}`, 'aria-labelledby': `ms-h-${m.id}` },
        h('h2', { id: `ms-h-${m.id}` }, m.name, ' ', h('span', { class: 'tag w' }, '仮'), rel && m.exam ? h('span', { class: 'tag' }, '受験区分') : null),
        h('p', { class: 'meta' }, `${m.desc}。${days >= 0 ? (days === 0 ? '今日です' : `あと${days}日`) : `${-days}日前に過ぎました`}(${formatJP(m.date)})`),
        h('div', { class: 'row-inline' }, h('label', { for: `ms-d-${m.id}` }, '日付'), dateIn, h('label', { for: `ms-t-${m.id}` }, '目標(正答率%)'), tgtIn, reset), err,
        evs.length ? h('ul', { class: 'facts' }, evs.map((e) => h('li', null, `記録 ${todayISO(new Date(e.t))}: `, e.scores.map((s) => `${s.subject} ${s.pct}%(${s.correct}/${s.total})`).join(' / ')))) : h('p', { class: 'meta' }, 'まだ記録がありません。')));
    }
    root.append(h('h2', null, '正答率の推移'), h('p', { class: 'meta' }, `${EXAM_LABEL[examId]}の評価日(中間評価1・2と、この区分の申込締切)を並べています。`),
      h('div', { class: 'card' }, trendChart(relevantFor(ms, examId), state.evals, examId)));
  });
  draw();
  return { title: 'マイルストーン', node: root };
}

// ---- 設定 ----
export async function settingsView() {
  const root = h('div');
  let note = { text: '', cls: 'meta' }; // 画面を作り直しても残す一言(読み込み結果など)
  const draw = once(function draw() {
    clear(root);
    const cur = state.settings.exam;
    const examRadios = EXAM_IDS.map((id) => {
      const e = examById(id);
      const ready = e && e.majors.some((m) => m.sections.some((s) => s.status === 'ready'));
      const inp = h('input', { type: 'radio', name: 'exam', id: `ex-${id}`, value: id, checked: cur === id });
      inp.addEventListener('change', () => { state.settings.exam = id; save(); announce(`受験する区分を${id}にしました`); });
      return h('div', { class: 'opt' }, inp, h('label', { for: `ex-${id}` }, EXAM_LABEL[id], ready ? null : h('span', { class: 'tag w' }, '準備中')));
    });
    const themeRadios = [['auto', '端末の設定に合わせる'], ['light', 'ライト'], ['dark', 'ダーク']].map(([id, label]) => {
      const inp = h('input', { type: 'radio', name: 'theme', id: `th-${id}`, value: id, checked: state.settings.theme === id });
      inp.addEventListener('change', () => { state.settings.theme = id; save(); applyTheme(); });
      return h('div', { class: 'opt' }, inp, h('label', { for: `th-${id}` }, label));
    });
    const msg = h('p', { class: note.cls, role: 'status', id: 'set-msg' }, note.text);
    const say = (text, cls = 'meta') => { note = { text, cls }; msg.className = cls; msg.textContent = text; };
    const fileIn = h('input', { type: 'file', id: 'imp-file', accept: 'application/json,.json', class: 'inp' });
    fileIn.addEventListener('change', async () => {
      const f = fileIn.files && fileIn.files[0];
      if (!f) return;
      let text = '';
      try { text = await f.text(); } catch (e) { say('ファイルを読めませんでした。', 'err'); return; }
      const r = parseImport(text);
      if (!r.ok) { say(r.error, 'err'); return; }
      const ok = await confirmDialog(`このファイルの記録(解いた問題 ${r.answered}問、学習済みの節 ${r.read}、評価の記録 ${r.evals}件${r.exportedAt ? '、書き出し日時 ' + r.exportedAt.slice(0, 16).replace('T', ' ') : ''})で、この端末の今の記録を置き換えます。よろしいですか?`, { okLabel: '読み込む(置き換える)', danger: true, title: '記録の読み込み' });
      if (!ok) { fileIn.value = ''; return; }
      replaceState(r.state); await flush(); applyTheme();
      say('記録を読み込みました。'); announce('記録を読み込みました');
      draw();
    });
    const exportBtn = h('button', { type: 'button', class: 'btn', id: 'exp-btn' }, '学習記録を書き出す');
    exportBtn.addEventListener('click', () => {
      try {
        const blob = new Blob([JSON.stringify(exportObject(), null, 1)], { type: 'application/json' });
        const url = URL.createObjectURL(blob);
        const a = h('a', { href: url, download: `pd-study-record-${todayISO()}.json` });
        document.body.appendChild(a); a.click(); a.remove();
        setTimeout(() => URL.revokeObjectURL(url), 1000);
        say('書き出しました。ダウンロードしたファイルを、もう一方の端末で「読み込む」から選んでください。');
      } catch (e) { say('書き出せませんでした。', 'err'); }
    });
    const resetBtn = h('button', { type: 'button', class: 'btn danger', id: 'reset-btn' }, '学習記録をすべて消す');
    resetBtn.addEventListener('click', async () => {
      const ok = await confirmDialog('この端末に保存した学習記録(進み具合・解いた問題・評価の記録・設定)をすべて消します。元に戻せません。先に「書き出す」でバックアップしておくと安心です。消しますか?', { okLabel: '消す', danger: true, title: '記録の消去' });
      if (!ok) return;
      await resetAll(); applyTheme(); say('学習記録を消しました。'); announce('学習記録を消しました'); draw();
    });
    const be = storageBackend();
    root.append(h('h1', { tabindex: '-1' }, '設定'),
      h('section', { class: 'card', 'aria-labelledby': 'set-exam' }, h('h2', { id: 'set-exam' }, '受験する区分'),
        h('p', { class: 'meta' }, '科目A-2・科目Bの学習と模試は、選んだ区分のものになります。いまはPD-Mだけ内容があり、他は準備中です。'),
        h('fieldset', { class: 'opts' }, h('legend', { class: 'sr-only' }, '受験する区分'), examRadios)),
      h('section', { class: 'card', 'aria-labelledby': 'set-theme' }, h('h2', { id: 'set-theme' }, '表示'), h('fieldset', { class: 'opts' }, h('legend', { class: 'sr-only' }, '配色'), themeRadios)),
      h('section', { class: 'card', 'aria-labelledby': 'set-rec' }, h('h2', { id: 'set-rec' }, '学習記録'),
        h('p', { class: 'meta' }, `学習記録はこの端末の中(${be === 'indexeddb' ? 'IndexedDB' : be === 'localstorage' ? 'localStorage' : 'メモリのみ(保存できません)'})だけに保存され、サーバーには送りません。PCとスマホの記録をそろえたいときは、書き出したファイルをもう一方で読み込みます。`),
        hasSaveFailed() || be === 'memory' ? h('p', { class: 'banner warn' }, 'この端末では記録を保存できていません。書き出して控えを取ってください。') : null,
        h('div', { class: 'actions' }, exportBtn),
        h('div', { class: 'field' }, h('label', { for: 'imp-file' }, '記録ファイルを読み込む'), fileIn),
        msg),
      h('section', { class: 'card danger-zone', 'aria-labelledby': 'set-del' }, h('h2', { id: 'set-del' }, '記録の消去'), h('p', { class: 'meta' }, '確認のあとで、この端末の学習記録をすべて消します。'), h('div', { class: 'actions' }, resetBtn)));
  });
  draw();
  return { title: '設定', node: root };
}
export function applyTheme() {
  const t = state.settings.theme;
  if (t === 'light' || t === 'dark') document.documentElement.setAttribute('data-theme', t); else document.documentElement.removeAttribute('data-theme');
}

// ---- このアプリについて ----
export async function aboutView() {
  let about = {};
  try { about = await getJSON('data/about.json'); } catch (e) { /* 無くても表示できる */ }
  const idx = data.index;
  const link = (s) => h('li', null, h('a', { href: s.url, target: '_blank', rel: 'noopener noreferrer' }, s.label));
  return { title: 'このアプリについて', node: h('div', null, h('h1', { tabindex: '-1' }, 'このアプリについて'),
    h('p', null, about.intro || ''),
    h('div', { class: 'card warn' }, h('h2', null, '必ずお読みください'), h('ul', { class: 'bullets' }, (about.notices || []).map((n) => h('li', null, n)))),
    h('h2', null, '出典'),
    h('p', null, `IPAの公開資料を取得した日: ${about.acquired || '不明'}`),
    h('ul', { class: 'bullets' }, (about.sources || []).map(link)),
    h('h3', null, 'IPAサンプル問題の出典'), h('ul', { class: 'bullets' }, (about.sample_sources || []).map(link)),
    about.citation_note ? h('p', { class: 'meta' }, about.citation_note) : null,
    h('h2', null, 'プライバシー'), h('p', null, about.privacy || ''),
    h('h2', null, 'フォント'),
    h('p', { 'data-about': 'font' }, 'Noto Sans JP(', h('a', { href: 'fonts/OFL.txt', target: '_blank', rel: 'noopener noreferrer' }, 'SIL Open Font License 1.1'), ')。アプリと一緒に配っています'),
    h('h2', null, 'データの版'),
    h('p', { class: 'meta' }, `内容データ ${idx.data_version}(作成日 ${idx.built_at})/ 用語 ${idx.counts.glossary}語・節末チェック ${idx.counts.quiz}問・模試用 ${idx.counts.mock}問`)) };
}

export async function moreView() {
  const item = (href, title, desc) => h('li', null, h('a', { class: 'more-item', href }, h('b', null, title), h('span', { class: 'meta' }, desc)));
  return { title: 'その他', node: h('div', null, h('h1', { tabindex: '-1' }, 'その他'), h('ul', { class: 'more-list' },
    item('#/milestones', 'マイルストーン', '評価日(仮)・目標・正答率の推移'),
    item('#/settings', '設定', '受験する区分・記録の書き出しと読み込み・消去'),
    item('#/about', 'このアプリについて', '注意書き・出典・取得日'))) };
}
