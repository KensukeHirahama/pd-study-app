// 用語辞書の語を本文中から見つける(長い語を優先・段落ごとに初出だけ・2文字未満は除く)
const isAscAlnum = (c) => !!c && /[A-Za-z0-9]/.test(c);
export const MIN_LEN = 2;

const lower = (s) => Array.from(s, (c) => { const l = c.toLowerCase(); return l.length === c.length ? l : c; }).join('');

/** entries: [{term, match(文字列または配列), link}] → トライ木 */
export function buildTrie(entries) {
  const root = new Map();
  for (const e of entries) {
    if (e.link === false) continue;
    const keys = Array.isArray(e.match) ? e.match : [e.match || e.term || ''];
    for (const raw of keys) { // 元の文字列と表示名のどちらに一致してもリンクする
      const key = lower(String(raw).trim());
      if (key.length < MIN_LEN) continue;
      let node = root;
      for (const ch of key) {
        let nx = node.get(ch);
        if (!nx) { nx = new Map(); node.set(ch, nx); }
        node = nx;
      }
      if (!node.has('')) node.set('', e.term); // '' キーに用語(辞書のキー)を持たせる
    }
  }
  return root;
}

/**
 * text の中の用語の位置を返す。 seen(Set)に入っている用語は、すでに同じ段落でリンクしたものとして飛ばす。
 * 戻り値: [{start, end, term}] 位置の昇順・重ならない
 */
export function findLinks(text, trie, seen = new Set()) {
  if (!text || !trie) return [];
  const low = lower(text);
  const chars = Array.from(low);
  const orig = Array.from(text);
  // コードポイント位置 → UTF-16位置
  const offs = new Array(orig.length + 1);
  let o = 0;
  for (let i = 0; i < orig.length; i++) { offs[i] = o; o += orig[i].length; }
  offs[orig.length] = o;

  const cands = [];
  for (let i = 0; i < chars.length; i++) {
    let node = trie;
    for (let j = i; j < chars.length; j++) {
      node = node.get(chars[j]);
      if (!node) break;
      const term = node.get('');
      if (term !== undefined) {
        const end = j + 1;
        // 英数字の語は、前後が英数字なら別の単語の一部とみなして除く(例: MAIN の中の AI)
        if (isAscAlnum(chars[i]) && isAscAlnum(chars[i - 1])) continue;
        if (isAscAlnum(chars[end - 1]) && isAscAlnum(chars[end])) continue;
        cands.push({ s: i, e: end, term });
      }
    }
  }
  // 長い語を優先して、重ならないように選ぶ
  cands.sort((a, b) => (b.e - b.s) - (a.e - a.s) || a.s - b.s);
  const taken = new Uint8Array(chars.length);
  const chosen = [];
  for (const c of cands) {
    let free = true;
    for (let k = c.s; k < c.e; k++) if (taken[k]) { free = false; break; }
    if (!free) continue;
    for (let k = c.s; k < c.e; k++) taken[k] = 1;
    chosen.push(c);
  }
  chosen.sort((a, b) => a.s - b.s);
  const out = [];
  const local = new Set(seen);
  for (const c of chosen) {
    if (local.has(c.term)) continue; // 初出だけ(2回目以降は飛ばすが、その範囲は占有したまま)
    local.add(c.term);
    out.push({ start: offs[c.s], end: offs[c.e], term: c.term });
  }
  for (const t of local) seen.add(t);
  return out;
}
