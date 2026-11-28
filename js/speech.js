// 小分類の「読み上げ」(ブラウザの音声合成 speechSynthesis。日本語 ja-JP)。外部へは何も送らない。
// window.speechSynthesis が無い端末ではボタンを出さない。再生中は「停止」ボタンになり、画面を離れたら止める。
import { h } from './dom.js';
import { parseMarks } from './richtext.js';

const str = (v) => (typeof v === 'string' ? v : v == null ? '' : String(v));
const t = (v) => str(v).trim();
const arr = (v) => (Array.isArray(v) ? v : []);
const obj = (v) => (v && typeof v === 'object' && !Array.isArray(v) ? v : {});

export const speechSupported = () => typeof window !== 'undefined' && !!window.speechSynthesis && typeof window.SpeechSynthesisUtterance === 'function';

// ---- 読み上げる文章を作る(画面の見た目の記号ではなく、耳で聞いて分かる文にする) ----
const STOP = /[。．.!?！？」』)）]$/;

/** 下線・空欄の目印を外し、「・」の箇条書きを1文ずつの行にする → 行の配列(それぞれ句点で終わる) */
export function speechLines(text) {
  const plain = parseMarks(str(text)).map((s) => (s.t === 'blank' ? '空欄' : s.s)).join('');
  return plain.replace(/([。：:])・/g, '$1\u0000・').split(/\n|\u0000/)
    .map((l) => l.trim().replace(/^・\s*/, '')).filter(Boolean)
    .map((l) => (STOP.test(l) ? l : `${l}。`));
}

/** 長い行は、句読点のところで max 字ほどに区切る(長い文は途中で止まる端末があるため) */
export function splitLong(line, max = 110) {
  if (line.length <= max) return [line];
  const out = [];
  let cur = '';
  const parts = line.split(/([。、])/); // 句読点を残して分ける(後ろ向き先読みは古いSafariで使えないので使わない)
  for (let k = 0; k < parts.length; k += 2) {
    const piece = parts[k] + (parts[k + 1] || '');
    if (cur && (cur + piece).length > max) { out.push(cur); cur = ''; }
    cur += piece;
  }
  if (cur) out.push(cur);
  return out;
}

const say = (...parts) => parts.flatMap((p) => speechLines(p));
const label = (name, body) => (t(body) ? [`${name}。`, ...speechLines(body)] : []);

function figureSpeech(b) {
  const out = [...say(`${t(b.title)}`), ...say(b.caption)];
  const note = (n) => (t(n) ? speechLines(n) : []);
  switch (b.kind) {
    case 'flow': case 'cycle': {
      const steps = arr(b.steps).map(obj).filter((s) => t(s.label));
      steps.forEach((s, i) => out.push(`${i + 1}番目。`, ...speechLines(s.label), ...note(s.note)));
      if (b.kind === 'cycle' && steps.length) out.push('最後まで進んだら、最初に戻ってくり返します。');
      break;
    }
    case 'layers':
      out.push('上から順に説明します。');
      arr(b.layers).map(obj).filter((l) => t(l.label)).forEach((l) => out.push(...speechLines(l.label), ...note(l.note)));
      break;
    case 'matrix': {
      const x = obj(b.x), y = obj(b.y), c = arr(b.cells).map((r) => arr(r).map(obj));
      out.push(`横軸は${t(x.label)}で、左が${t(x.low)}、右が${t(x.high)}です。`, `縦軸は${t(y.label)}で、下が${t(y.low)}、上が${t(y.high)}です。`);
      [['左上', 0, 0], ['右上', 0, 1], ['左下', 1, 0], ['右下', 1, 1]].forEach(([pos, r, k]) => {
        const cell = (c[r] || [])[k];
        if (cell && t(cell.label)) out.push(`${pos}。`, ...speechLines(cell.label), ...note(cell.note));
      });
      break;
    }
    case 'tree': {
      const walk = (n) => {
        const node = obj(n);
        const kids = arr(node.children).map(obj).filter((k) => t(k.label));
        out.push(...speechLines(node.label), ...note(node.note));
        if (kids.length) out.push(`${t(node.label)}には、${kids.map((k) => t(k.label)).join('、')}があります。`);
        kids.forEach(walk);
      };
      walk(b.root);
      break;
    }
    case 'compare': {
      const cols = arr(b.columns).map(t);
      out.push(`${cols[0] || '観点'}ごとに比べます。`);
      arr(b.rows).forEach((r) => {
        const row = arr(r);
        out.push(...speechLines(row[0]));
        cols.slice(1).forEach((c, i) => out.push(`${c}は、`, ...speechLines(row[i + 1])));
      });
      break;
    }
    case 'timeline':
      arr(b.events).map(obj).filter((e) => t(e.label)).forEach((e) => out.push(...speechLines(e.when), ...speechLines(e.label), ...note(e.note)));
      break;
    default:
  }
  return out;
}

/** ブロック1つ → 読み上げの行の配列 */
export function blockSpeech(block) {
  const b = obj(block);
  switch (b.type) {
    case 'figure': return figureSpeech(b);
    case 'case': return [...say(b.title), ...label('状況', b.scene), ...label('困りごと', b.problem), ...label('やったこと', b.action),
      ...label('結果', b.result), ...label('試験での観点', b.point)];
    case 'point': return [...label(t(b.label) || '試験のツボ', b.text)];
    case 'calc': {
      const steps = arr(b.steps).map(t).filter(Boolean);
      return [...say(b.title), ...label('問題', b.problem), ...steps.flatMap((s, i) => [`手順${i + 1}。`, ...speechLines(s)]), ...label('答え', b.answer)];
    }
    default: return [];
  }
}

/** 小分類 → 読み上げの行の配列(見出し → ひとことで → 本文・ブロックを画面と同じ順に) */
export function lessonSpeech(lesson) {
  const l = obj(lesson);
  const out = [...say(l.heading)];
  if (t(l.essence)) out.push('ひとことで言うと。', ...speechLines(l.essence));
  for (const item of arr(l.body)) out.push(...(typeof item === 'string' ? speechLines(item) : blockSpeech(item)));
  return out.flatMap((line) => splitLong(line));
}

// ---- 再生 ----
let active = null; // いま読み上げている小分類 { stop() }

/** 読み上げを止める(画面を離れるとき・別の小分類を始めるとき) */
export function stopSpeech() {
  const a = active;
  active = null;
  if (a) a.stop();
  try { if (speechSynthesis_()) speechSynthesis_().cancel(); } catch (e) { /* 無視 */ }
}
const speechSynthesis_ = () => (typeof window !== 'undefined' ? window.speechSynthesis : null);

let hooked = false;
function hookPageHide() {
  if (hooked) return;
  hooked = true;
  window.addEventListener('pagehide', stopSpeech);
}

function pickVoice() {
  try {
    const vs = speechSynthesis_().getVoices() || [];
    return vs.find((v) => /^ja([-_]|$)/i.test(v.lang || '')) || null;
  } catch (e) { return null; }
}

/** 小分類の「読み上げ」ボタン。音声合成が使えない端末では null(ボタンを出さない) */
export function speakButton(lesson) {
  if (!speechSupported()) return null;
  hookPageHide();
  const name = t(lesson && lesson.heading);
  const btn = h('button', { type: 'button', class: 'btn sm speak', dataset: { speak: '1' } });
  const show = (on) => {
    btn.textContent = on ? '停止' : '読み上げ';
    btn.setAttribute('aria-label', on ? `読み上げを停止: ${name}` : `読み上げ: ${name}`);
    btn.classList.toggle('on', on);
    btn.dataset.state = on ? 'playing' : 'idle';
  };
  show(false);
  btn.addEventListener('click', () => {
    if (btn.dataset.state === 'playing') { stopSpeech(); return; }
    const hadOther = !!active;
    stopSpeech();
    const lines = lessonSpeech(lesson);
    if (!lines.length) return;
    let i = 0;
    let stopped = false;
    const me = { stop() { stopped = true; show(false); } };
    active = me;
    show(true);
    const next = () => {
      if (stopped) return;
      if (i >= lines.length) { if (active === me) active = null; show(false); return; }
      const u = new window.SpeechSynthesisUtterance(lines[i++]);
      u.lang = 'ja-JP';
      const v = pickVoice();
      if (v) u.voice = v;
      u.onend = next;
      u.onerror = () => { if (!stopped) { if (active === me) active = null; show(false); stopped = true; } };
      try { speechSynthesis_().speak(u); } catch (e) { me.stop(); }
    };
    // 別の読み上げを止めた直後は、端末によって次の再生が無視されることがあるので少し待つ。最初の1回は操作の流れの中で呼ぶ(iOSの決まり)
    if (hadOther) setTimeout(next, 80); else next();
  });
  return btn;
}
