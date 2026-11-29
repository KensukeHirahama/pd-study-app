// 図に使う内蔵アイコン(24×24の線画SVG)。外部から取得しない。色は文字色(currentColor)に従う。
// 名前の一覧は tools/content_schema.py の ICONS と同じ(tests/blocks.test.mjs が突き合わせる)。
import { svg } from './dom.js';

const P = (d) => ['path', { d }];
const C = (cx, cy, r) => ['circle', { cx, cy, r }];
const R = (x, y, width, height, rx = 0) => ['rect', { x, y, width, height, rx }];
const E = (cx, cy, rx, ry) => ['ellipse', { cx, cy, rx, ry }];

export const ICONS = {
  person: [C(12, 8, 3.6), P('M5 20.5c0-4.3 3-7 7-7s7 2.7 7 7')],
  people: [C(9, 8.5, 3.1), P('M3 19.5c0-3.7 2.6-5.8 6-5.8s6 2.1 6 5.8'), C(17, 9.5, 2.5), P('M16.2 13.9c2.9.1 4.8 2 4.8 5.2')],
  org: [P('M5 21V4.5C5 3.7 5.7 3 6.5 3h11c.8 0 1.5.7 1.5 1.5V21'), P('M3 21h18'), P('M9 7h2M13 7h2M9 11h2M13 11h2'), P('M10.5 21v-4.5h3V21')],
  shop: [P('M3.5 9 5.2 4h13.6l1.7 5'), P('M3.5 9a2.75 2.75 0 0 0 5.5 0 2.75 2.75 0 0 0 5.5 0 2.75 2.75 0 0 0 5.5 0'), P('M5 12.5V20h14v-7.5'), P('M10 20v-4.5h4V20')],
  factory: [P('M3 21V11l6 4v-4l6 4V6h4v15z'), P('M7 18h2M12 18h2M17 10h0')],
  customer: [C(9.5, 7.5, 3.3), P('M3 20.5c0-4 2.8-6.3 6.5-6.3'), R(13.5, 13.5, 7.5, 7.5, 1.6), P('M15.7 13.5v-1a1.6 1.6 0 0 1 3.2 0v1')],
  product: [P('M12 3 20 7v10l-8 4-8-4V7z'), P('M4 7l8 4 8-4M12 11v10')],
  money: [C(12, 12, 9), P('M9 8l3 4 3-4M12 12v5M9.4 13.2h5.2M9.4 15.4h5.2')],
  data: [E(12, 6, 7, 3), P('M5 6v12c0 1.7 3.1 3 7 3s7-1.3 7-3V6'), P('M5 12c0 1.7 3.1 3 7 3s7-1.3 7-3')],
  idea: [P('M12 3a6 6 0 0 0-3.6 10.8c.6.5 1.1 1.3 1.1 2.2h5c0-.9.5-1.7 1.1-2.2A6 6 0 0 0 12 3z'), P('M9.6 18.5h4.8M10.5 21h3')],
  ai: [R(6, 6, 12, 12, 2.2), P('M9 3v3M15 3v3M9 18v3M15 18v3M3 9h3M3 15h3M18 9h3M18 15h3'), P('M8.4 15l1.9-5.2L12.2 15M9 13.4h2.5'), P('M14.4 10v5')],
  cloud: [P('M7.5 18.5h10a4 4 0 0 0 .7-7.9A6 6 0 0 0 6.8 9.8a4.4 4.4 0 0 0 .7 8.7z')],
  phone: [R(7, 2.5, 10, 19, 2.4), P('M10.6 18.6h2.8')],
  gear: [C(12, 12, 5.2), C(12, 12, 2.2), P('M12 2.5v2.6M12 18.9v2.6M2.5 12h2.6M18.9 12h2.6M5.3 5.3l1.9 1.9M16.8 16.8l1.9 1.9M5.3 18.7l1.9-1.9M16.8 7.2l1.9-1.9')],
  chart: [P('M3 21h18'), R(5, 13, 3.4, 8), R(10.3, 8, 3.4, 13), R(15.6, 4, 3.4, 17)],
  law: [P('M12 4v16M8 20h8M5 7h14'), C(12, 4, 1), P('M5 7l-2.6 6h5.2zM19 7l-2.6 6h5.2z'), P('M2.4 13a2.6 2.6 0 0 0 5.2 0M16.4 13a2.6 2.6 0 0 0 5.2 0')],
  truck: [P('M2 7a1 1 0 0 1 1-1h9a1 1 0 0 1 1 1v9H2z'), P('M13 9.5h4l3 3.5v3h-7'), C(6.5, 17.5, 2), C(16.5, 17.5, 2)],
  target: [C(12, 12, 9), C(12, 12, 5), C(12, 12, 1.4), P('M13.4 10.6 20 4M16.8 4H20v3.2')],
  ship: [P('M3 14.5h18l-2.2 5H5.2z'), P('M7 14.5V9h10v5.5'), P('M10 9V6h4v3'), P('M2 22c1.5 0 1.5-1 3-1s1.5 1 3 1 1.5-1 3-1 1.5 1 3 1 1.5-1 3-1 1.5 1 3 1 1.5-1 3-1')],
  engine: [P('M6 9h9l2 2h3v6h-3l-2 2H8l-2-2z'), P('M9 9V6.5h5V9'), P('M3 11v5M3 13.5h3'), C(12, 14, 1.8)],
  flag: [P('M5 21V3.5'), P('M5 4h13l-2.6 4.2L18 12.4H5')],
  warning: [P('M12 3.5 21.5 20h-19z'), P('M12 10v4.4M12 17.2h.01')],
  book: [P('M4 5.5C6.6 4.4 9.6 4.5 12 6c2.4-1.5 5.4-1.6 8-.5v13c-2.6-1-5.6-.9-8 .6-2.4-1.5-5.4-1.6-8-.6z'), P('M12 6v13.6')],
  globe: [C(12, 12, 9), P('M3 12h18'), P('M12 3c2.8 2.6 4 5.6 4 9s-1.2 6.4-4 9c-2.8-2.6-4-5.6-4-9s1.2-6.4 4-9z')],
};

export const ICON_NAMES = Object.keys(ICONS);

/** actor の type から、アイコンの既定を決める */
export const ACTOR_ICON = {
  person: 'person', people: 'people', org: 'org', customer: 'customer', product: 'product', money: 'money',
  data: 'data', idea: 'idea', system: 'gear', ai: 'ai', place: 'globe',
};

/** アイコンの SVG 要素(装飾なので読み上げには出さない)。名前が無いときは null */
export function iconNode(name, size = 24, cls = 'icon') {
  const shapes = Object.prototype.hasOwnProperty.call(ICONS, name) ? ICONS[name] : null;
  if (!shapes) return null;
  return svg('svg', {
    class: cls, viewBox: '0 0 24 24', width: size, height: size, fill: 'none', stroke: 'currentColor',
    'stroke-width': '1.7', 'stroke-linecap': 'round', 'stroke-linejoin': 'round', 'aria-hidden': 'true', focusable: 'false',
  }, shapes.map(([tag, attrs]) => svg(tag, attrs)));
}
