// 用語集の並び(50音・英字)
const KANA_ROWS = [
  ['あ', 'あいうえおぁぃぅぇぉゔ'], ['か', 'かきくけこがぎぐげご'], ['さ', 'さしすせそざじずぜぞ'],
  ['た', 'たちつてとだぢづでどっ'], ['な', 'なにぬねの'], ['は', 'はひふへほばびぶべぼぱぴぷぺぽ'],
  ['ま', 'まみむめも'], ['や', 'やゆよゃゅょ'], ['ら', 'らりるれろ'], ['わ', 'わをんゎ'],
];
export const GROUPS = [...KANA_ROWS.map((r) => r[0]), ...'ABCDEFGHIJKLMNOPQRSTUVWXYZ'.split(''), '0-9', '漢字・他'];

export function toHira(s) {
  return s.replace(/[ァ-ヶ]/g, (c) => String.fromCharCode(c.charCodeAt(0) - 0x60));
}
const isKanaOnly = (s) => /^[ぁ-ゟ゠-ヿー・\s]+$/.test(s);

/** 並び替えに使う文字列。かな始まりの語はその語、漢字語は読み(かなのとき)を使う */
export function sortKey(entry) {
  const t = String(entry.label || (Array.isArray(entry.match) ? entry.match[0] : entry.match) || entry.term || '').trim();
  if (/^[ぁ-ゟ゠-ヿ]/.test(t)) return toHira(t);
  if (entry.reading && isKanaOnly(entry.reading)) return toHira(entry.reading);
  return t;
}
export function groupOf(entry) {
  const k = sortKey(entry);
  const c = (k[0] || '');
  const h = toHira(c);
  for (const [name, chars] of KANA_ROWS) if (chars.includes(h)) return name;
  if (/[A-Za-z]/.test(c)) return c.toUpperCase();
  if (/[Ａ-Ｚａ-ｚ]/.test(c)) return String.fromCharCode(c.charCodeAt(0) - 0xfee0).toUpperCase();
  if (/[0-9０-９]/.test(c)) return '0-9';
  return '漢字・他';
}
export function sortEntries(entries) {
  const idx = (g) => GROUPS.indexOf(g);
  const cmp = new Intl.Collator('ja');
  return entries.map((e) => ({ e, g: groupOf(e), k: sortKey(e).toLowerCase() }))
    .sort((a, b) => idx(a.g) - idx(b.g) || cmp.compare(a.k, b.k))
    .map((x) => x.e);
}
/** 検索用に、かな・全角半角・大文字小文字をそろえる */
export function fold(s) {
  return toHira(String(s || '').normalize('NFKC')).toLowerCase();
}
