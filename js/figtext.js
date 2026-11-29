// 図・事例の部品が共有する、文字の扱いの小さな道具(blocks.js・figures.js・flowmap.js が使う)
import { rich, bodyNodes } from './richtext.js';

export const str = (v) => (typeof v === 'string' ? v : v == null ? '' : String(v));
export const text = (v) => str(v).trim();
export const arr = (v) => (Array.isArray(v) ? v : []);
export const obj = (v) => (v && typeof v === 'object' && !Array.isArray(v) ? v : {});
export const num = (v) => (typeof v === 'number' && Number.isFinite(v) ? v : null);

let seq = 0;
export const nextId = (p) => `${p}-${++seq}`;

/** 1行の語句(段階名・見出し・セルなど)。用語の自動リンクつき */
export const inline = (t) => rich(text(t));
/** 文章(補足・事例の本文など)。改行・「・」の箇条書き・用語の自動リンク(本文の段落と同じ) */
export const prose = (t) => bodyNodes(text(t));

/** 要素のスタイル(カスタムプロパティを含む)を CSSOM で付ける。
 *  style 属性の文字列は CSP(style-src 'self')で止められるので、必ずこちらを使う */
export function sty(el, props) {
  for (const [k, v] of Object.entries(props)) {
    if (v == null) continue;
    el.style.setProperty(k, String(v));
  }
  return el;
}
