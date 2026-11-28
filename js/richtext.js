// 文章の表示: 改行、空欄・下線の目印、用語の自動リンク
import { h, frag } from './dom.js';
import { data } from './data.js';
import { findLinks } from './autolink.js';

// 【下線①】…【下線①ここまで】 / 空欄(【 a 】・＿a＿・＿＿a＿＿) / 行頭の見出し(【出題趣旨(IPA)】など)
const MARK = /【下線([①-⑳0-9]+)】([\s\S]*?)【下線\1ここまで】|(【\s*[A-Za-zＡ-Ｚａ-ｚ]\s*】|＿+\s*[A-Za-zＡ-Ｚａ-ｚ]\s*＿+)|(^|\n)(【[^】\n]{2,40}】)/g;

/** 文章を [{t:'text'|'u'|'blank'|'label', s, n}] に分ける(改行はそのまま text の中に残す) */
export function parseMarks(text) {
  const out = [];
  let last = 0;
  const s = String(text ?? '');
  MARK.lastIndex = 0;
  let m;
  while ((m = MARK.exec(s))) {
    if (m[1] !== undefined) {
      if (m.index > last) out.push({ t: 'text', s: s.slice(last, m.index) });
      out.push({ t: 'u', s: m[2], n: m[1] });
    } else if (m[3] !== undefined) {
      if (m.index > last) out.push({ t: 'text', s: s.slice(last, m.index) });
      out.push({ t: 'blank', s: m[3] });
    } else {
      const start = m.index + m[4].length; // 先頭の改行は本文として残す
      if (start > last) out.push({ t: 'text', s: s.slice(last, start) });
      out.push({ t: 'label', s: m[5] });
    }
    last = m.index + m[0].length;
  }
  if (last < s.length) out.push({ t: 'text', s: s.slice(last) });
  return out;
}

function termSpan(entry, text) {
  return h('span', { class: 'term', role: 'button', tabindex: '0', 'aria-haspopup': 'dialog', dataset: { term: entry.term } }, text);
}

/** 1つの文字列(改行を含んでよい)を、用語リンクつきのノード列にする。seen は段落内で共有する */
function textNodes(text, link, seen) {
  const out = [];
  const lines = String(text).split('\n');
  lines.forEach((line, li) => {
    if (li > 0) out.push(h('br'));
    if (!line) return;
    const links = link && data.trie ? findLinks(line, data.trie, seen) : [];
    let pos = 0;
    for (const l of links) {
      if (l.start > pos) out.push(document.createTextNode(line.slice(pos, l.start)));
      const entry = data.dict.get(l.term);
      out.push(entry ? termSpan(entry, line.slice(l.start, l.end)) : document.createTextNode(line.slice(l.start, l.end)));
      pos = l.end;
    }
    if (pos < line.length) out.push(document.createTextNode(line.slice(pos)));
  });
  return out;
}

/** 本文用: 改行・空欄・下線を整え、辞書の語を自動リンクした DocumentFragment を返す */
export function rich(text, { link = true } = {}) {
  const seen = new Set();
  const f = frag();
  for (const seg of parseMarks(text)) {
    if (seg.t === 'text') textNodes(seg.s, link, seen).forEach((n) => f.appendChild(n));
    else if (seg.t === 'blank') f.appendChild(h('span', { class: 'blank' }, seg.s));
    else if (seg.t === 'label') f.appendChild(h('strong', { class: 'lead' }, seg.s));
    else if (seg.t === 'u') {
      f.appendChild(h('span', { class: 'uline' },
        h('span', { class: 'sr-only' }, `下線${seg.n}ここから `),
        textNodes(seg.s, link, seen),
        h('span', { class: 'sr-only' }, ' ここまで'),
        h('sup', { class: 'unum', 'aria-hidden': 'true' }, seg.n)));
    }
  }
  return f;
}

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
