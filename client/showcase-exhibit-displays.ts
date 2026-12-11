import * as THREE from 'three';
import { BRAND_ROOMS, type ShowcaseRoomId } from '../shared/showcase.ts';
import { SHOWCASE_EXHIBITS } from '../shared/showcase-exhibits.ts';
import { showcaseDisplayFace, type ExhibitWall } from './showcase-mount.ts';
export { showcaseDisplayFace } from './showcase-mount.ts';

type Room = (typeof BRAND_ROOMS)[number];
type Ctx = CanvasRenderingContext2D;
const W = 768,
  H = 352,
  FONT = '"Segoe UI", Arial, sans-serif',
  SERIF = 'Georgia, "Times New Roman", serif';
const paper = '#f5eedf',
  ink = '#26332f',
  muted = '#47564e';
const two = (n: number) => String(n).padStart(2, '0');
const bounded = (n: number, count: number) => Math.max(0, Math.min(count - 1, Math.trunc(n) || 0));

export interface PublishedWallExhibit {
  title: string;
  description: string;
  /** Already decoded and authorized by the caller; the display never requests outside assets. */
  art?: HTMLImageElement;
}

function rect(c: Ctx, x: number, y: number, w: number, h: number, color: string) {
  c.fillStyle = color;
  c.fillRect(x, y, w, h);
}
function round(c: Ctx, x: number, y: number, w: number, h: number, r: number, color: string) {
  c.beginPath();
  c.roundRect(x, y, w, h, r);
  c.fillStyle = color;
  c.fill();
}
function oval(c: Ctx, x: number, y: number, rx: number, ry: number, color: string, rot = 0) {
  c.beginPath();
  c.ellipse(x, y, rx, ry, rot, 0, Math.PI * 2);
  c.fillStyle = color;
  c.fill();
}
function poly(c: Ctx, points: number[], color: string) {
  c.beginPath();
  c.moveTo(points[0], points[1]);
  for (let i = 2; i < points.length; i += 2) c.lineTo(points[i], points[i + 1]);
  c.closePath();
  c.fillStyle = color;
  c.fill();
}
function line(c: Ctx, points: number[], color: string, w = 2) {
  c.beginPath();
  c.moveTo(points[0], points[1]);
  for (let i = 2; i < points.length; i += 2) c.lineTo(points[i], points[i + 1]);
  c.strokeStyle = color;
  c.lineWidth = w;
  c.lineCap = 'round';
  c.lineJoin = 'round';
  c.stroke();
}
function curve(c: Ctx, d: string, color: string, w = 0) {
  const p = new Path2D(d);
  if (w) {
    c.lineCap = 'round';
    c.lineJoin = 'round';
    c.lineWidth = w;
    c.strokeStyle = color;
    c.stroke(p);
  } else {
    c.fillStyle = color;
    c.fill(p);
  }
}
function type(
  c: Ctx,
  content: string,
  x: number,
  y: number,
  px: number,
  color: string,
  weight = 600,
  family = FONT,
  maxWidth?: number,
) {
  c.font = `${weight} ${px}px ${family}`;
  c.textAlign = 'left';
  c.textBaseline = 'alphabetic';
  c.fillStyle = color;
  if (maxWidth === undefined) c.fillText(content, x, y);
  else c.fillText(content, x, y, maxWidth);
}
function mix(a: string, b: string, t: number) {
  const parse = (v: string) => Number.parseInt(v.replace('#', ''), 16);
  const x = parse(a),
    y = parse(b);
  return `rgb(${[16, 8, 0].map((s) => Math.round(((x >> s) & 255) * (1 - t) + ((y >> s) & 255) * t)).join(',')})`;
}
function wrap(c: Ctx, text: string, width: number): string[] {
  const result: string[] = [];
  for (const para of text.split(/\r?\n/)) {
    let row = '';
    for (const word of para.trim().split(/\s+/).filter(Boolean)) {
      const candidate = row ? row + ' ' + word : word;
      if (c.measureText(candidate).width <= width) {
        row = candidate;
        continue;
      }
      if (row) result.push(row);
      row = '';
      // Studio text can contain an unbroken filename or URL. Keep every character on the wall.
      for (const ch of word) {
        if (row && c.measureText(row + ch).width > width) {
          result.push(row);
          row = '';
        }
        row += ch;
      }
    }
    result.push(row);
  }
  return result;
}
function artWindow(c: Ctx, color: string, accent: string) {
  rect(c, 0, 0, 280, 190, color);
  for (let i = 0; i < 5; i++) line(c, [13 + i * 7, 178, 13 + i * 7, 174 + (i % 2) * 2], accent, 1);
}
function grid(c: Ctx, color: string, spacing: number) {
  c.save();
  c.globalAlpha = 0.27;
  for (let x = 0; x <= 280; x += spacing) line(c, [x, 0, x, 190], color, 0.8);
  for (let y = 0; y <= 190; y += spacing) line(c, [0, y, 280, y], color, 0.8);
  c.restore();
}

function mapArt(c: Ctx, step: number) {
  artWindow(c, '#b4d1ca', '#456b70');
  grid(c, '#578b8e', 18);
  curve(
    c,
    'M12 142 Q5 123 33 105 Q55 94 60 77 Q68 52 103 51 Q123 46 138 30 Q169 16 186 31 Q197 43 222 40 Q253 37 261 58 Q270 74 243 85 Q222 96 213 119 Q203 150 161 154 Q131 157 105 169 Q70 183 58 162 Q51 149 28 151 Z',
    '#e8d8a4',
  );
  curve(
    c,
    'M39 128 Q69 107 75 80 Q89 65 116 67 Q146 65 154 45 Q184 32 194 58 Q215 58 227 60 Q233 72 209 83 Q186 92 187 113 Q176 136 140 136 Q122 131 97 147 Q75 162 64 144 Z',
    '#8fac81',
  );
  const stops = [
    [49, 125],
    [135, 98],
    [220, 62],
  ];
  line(c, [37, 145, 44, 127, 48, 130, 41, 149], '#956e4b', 3);
  for (const x of [151, 160, 171]) poly(c, [x, 75, x + 5, 63, x + 10, 75], '#527d67');
  if (step) {
    c.save();
    c.setLineDash([6, 5]);
    curve(c, 'M49 125 Q80 94 104 112 Q120 127 135 98 Q150 68 170 83 Q196 96 220 62', '#5d4b38', 3.2);
    c.restore();
  }
  for (const [i, [x, y]] of stops.entries()) {
    curve(
      c,
      `M${x} ${y} Q${x - 15} ${y - 17} ${x - 7} ${y - 24} Q${x} ${y - 31} ${x + 7} ${y - 24} Q${x + 15} ${y - 17} ${x} ${y}Z`,
      step === 2 && i === 2 ? '#ac593e' : '#335a60',
    );
    oval(c, x, y - 19, 3.8, 3.8, paper);
  }
  if (step === 2) {
    oval(c, 164, 85, 9, 9, '#e8b960');
    poly(c, [162, 81, 162, 89, 168, 85], ink);
  }
  type(c, 'N', 250, 146, 12, ink, 750);
  line(c, [255, 151, 255, 168], ink, 1.5);
  poly(c, [255, 148, 252, 155, 258, 155], ink);
}
function smallChrome(c: Ctx, x: number, y: number, w: number, h: number, bg: string) {
  round(c, x, y, w, h, 5, '#303b3b');
  rect(c, x + 3, y + 15, w - 6, h - 18, bg);
  for (let j = 0; j < 3; j++) oval(c, x + 9 + j * 7, y + 7, 1.8, 1.8, ['#d69479', '#d5b882', '#9faf99'][j]);
}
function harbour(c: Ctx, x: number, y: number, w: number, h: number, sky: string, land: string, sea: string) {
  c.save();
  c.translate(x, y);
  c.scale(w / 100, h / 62);
  rect(c, 0, 0, 100, 62, sky);
  oval(c, 73, 14, 8, 8, '#eed29c');
  poly(c, [0, 43, 17, 31, 24, 35, 45, 16, 65, 37, 77, 28, 100, 40, 100, 62, 0, 62], land);
  rect(c, 0, 43, 100, 19, sea);
  poly(c, [23, 41, 49, 41, 45, 47, 28, 47], '#e5d8b7');
  poly(c, [36, 38, 36, 23, 43, 38], '#f1e6c9');
  line(c, [35, 24, 35, 42], '#4d655a', 1.2);
  for (const [xx, yy] of [
    [8, 49],
    [61, 48],
    [44, 54],
    [80, 56],
  ])
    line(c, [xx, yy, xx + 11, yy], sky, 0.8);
  c.restore();
}
function launchArt(c: Ctx, step: number) {
  artWindow(c, '#bbd4c4', '#527b6d');
  if (step === 0) {
    smallChrome(c, 20, 20, 240, 150, '#273e40');
    type(c, 'island-guide /', 37, 59, 17, '#c1d3af', 700);
    for (const [i, name] of ['index.html', 'ferry.css', 'island-map.svg'].entries()) {
      const y = 72 + i * 26;
      line(c, [42, y - 10, 42, y + 5, 54, y + 5], '#8cac92', 1.5);
      rect(c, 61, y - 3, 8, 10, ['#e6ba72', '#97c0cb', '#dda391'][i]);
      type(c, name, 77, y + 6, 14, '#e9eddc', 500);
    }
  } else if (step === 1) {
    grid(c, '#628a7d', 20);
    for (const [i, label] of ['PAGE', 'STYLES', 'MAP'].entries()) {
      const y = 31 + i * 40;
      poly(c, [39, y + 5, 58, y - 6, 214, y - 6, 229, y + 5, 210, y + 16, 56, y + 16], '#e4d8b3');
      poly(c, [39, y + 5, 56, y + 16, 56, y + 34, 39, y + 23], '#4d675b');
      poly(c, [56, y + 16, 229, y + 5, 229, y + 23, 56, y + 34], '#385651');
      oval(c, 72, y + 24, 3, 3, '#b9ddb0');
      type(c, label, 91, y + 24, 12, '#d7dfc4', 750);
    }
  } else {
    smallChrome(c, 20, 15, 240, 157, '#f8efd9');
    type(c, 'Island Guide', 34, 60, 22, '#38574c', 750, SERIF);
    harbour(c, 34, 69, 210, 62, '#bed4c5', '#718e72', '#567e79');
    type(c, 'FERRY TIMETABLE', 34, 150, 10, '#496354', 750);
    line(c, [152, 146, 242, 146], '#7d9887');
    line(c, [152, 153, 216, 153], '#abb8a0');
  }
}
function broadcastArt(c: Ctx, step: number) {
  artWindow(c, '#414650', '#a88f85');
  if (!step) {
    rect(c, 16, 18, 248, 138, '#b3736d');
    poly(c, [16, 18, 81, 18, 146, 156, 16, 156], '#d9a58b');
    for (const x of [203, 221, 239]) rect(c, x, 18, 6, 138, '#8f5d62');
    oval(c, 135, 65, 15, 19, '#775442');
    curve(c, 'M119 60 Q120 38 140 45 Q155 50 151 61 Q137 53 119 60Z', '#363c40');
    curve(c, 'M105 128 Q106 84 130 83 L143 83 Q165 86 171 128Z', '#526766');
    rect(c, 67, 115, 137, 11, '#553f3f');
    poly(c, [72, 126, 199, 126, 194, 149, 76, 149], '#ab7c5c');
    line(c, [174, 115, 179, 89, 164, 83], ink, 3);
    oval(c, 163, 83, 6, 4, ink, -0.15);
  } else if (step === 1) {
    smallChrome(c, 24, 19, 232, 141, '#e4d6b4');
    harbour(c, 28, 37, 224, 119, '#b1c9c1', '#728a71', '#729a99');
    rect(c, 130, 159, 20, 9, ink);
    round(c, 100, 166, 80, 6, 3, '#bba78b');
  } else {
    rect(c, 15, 17, 250, 150, '#ac815f');
    c.save();
    c.translate(71, 32);
    c.rotate(-0.07);
    rect(c, 0, 0, 145, 115, '#efe2c7');
    c.translate(8, 9);
    c.scale(0.47, 0.47);
    mapArt(c, 1);
    c.restore();
    line(c, [209, 124, 235, 70], '#d8ac63', 5);
    poly(c, [204, 132, 208, 121, 212, 124], '#35443f');
    oval(c, 42, 91, 13, 12, '#d3c5a1');
    oval(c, 42, 91, 9, 8, '#684e42');
  }
  for (const [x, y, s, t] of [
    [15, 15, 1, 1],
    [265, 15, -1, 1],
    [15, 170, 1, -1],
    [265, 170, -1, -1],
  ])
    line(c, [x, y + t * 10, x, y, x + s * 10, y], '#f3e6cb', 2);
  oval(c, 230, 32, 3, 3, '#e66e61');
  type(c, 'CAM ' + (step + 1), 198, 152, 11, paper, 750);
}
function trainingArt(c: Ctx, step: number) {
  if (!step) {
    artWindow(c, '#d5dfb3', '#648460');
    grid(c, '#6e8f68', 20);
    oval(c, 149, 154, 78, 9, '#aabb96');
    curve(
      c,
      'M91 94 C72 25 107 18 141 18 C185 18 205 35 188 92 L174 87 C186 44 171 34 141 34 C109 34 94 40 107 87Z',
      '#46594e',
    );
    curve(
      c,
      'M90 82 Q111 65 141 72 Q173 65 190 86 Q209 116 182 147 Q173 157 145 157 L125 157 Q91 157 81 139 Q63 108 90 82Z',
      '#4a6257',
    );
    curve(c, 'M98 84 Q126 70 138 80 Q99 84 93 119 Q90 132 97 144 Q84 140 82 121 Q79 101 98 84Z', '#698374');
    oval(c, 143, 115, 27, 24, '#344d44');
    type(c, '×8', 127, 122, 20, '#d3dfb3', 800);
    for (const x of [117, 133, 149]) round(c, x, 168, 12, 4, 2, '#5a765b');
  } else if (step === 1) {
    artWindow(c, '#c9ddd8', '#568384');
    grid(c, '#8caea9', 22);
    for (const [i, x] of [52, 151].entries()) {
      oval(c, x + 34, 147, 37, 7, '#a4c4bf');
      poly(c, [x, 46, x + 75, 46, x + 64, 141, x + 13, 141], '#edf1dd');
      poly(c, [x + 5, 73, x + 69, 73, x + 60, 136, x + 17, 136], '#77b2bb');
      curve(c, `M${x + 5} 74 Q${x + 25} 66 ${x + 43} 73 T${x + 69} 73`, '#4b929d', 2.5);
      line(c, [x, 46, x + 13, 141, x + 64, 141, x + 75, 46], '#527d80', 3);
      for (const y of [81, 93, 106, 118]) line(c, [x + 52, y, x + 60, y], '#ecf0d6', 2);
      type(c, i ? 'AFTER' : 'BEFORE', x + 13, 165, 12, '#43686a', 750);
    }
  } else {
    artWindow(c, '#ddbfa2', '#95765d');
    for (let i = 0; i < 5; i++) line(c, [191 + i * 9, 8, 241 + i * 7, 182], '#e9cfad', 3);
    oval(c, 137, 100, 85, 69, '#af8b73');
    oval(c, 134, 91, 83, 69, '#f3e6cb');
    oval(c, 134, 91, 70, 56, '#83957b');
    curve(c, 'M70 85 Q68 52 107 42 Q132 37 140 60 Q150 81 126 98 Q106 117 79 102Z', '#eadab3');
    for (const [x, y] of [
      [92, 62],
      [111, 55],
      [129, 66],
      [86, 83],
      [105, 86],
      [115, 72],
    ])
      line(c, [x, y, x + 5, y - 1], '#c8ae83', 2);
    for (const [x, y] of [
      [148, 64],
      [163, 57],
      [179, 74],
      [159, 81],
      [144, 92],
      [177, 94],
      [164, 102],
    ])
      oval(c, x, y, 8, 5, '#844e42', -0.4);
    for (const [x, y, a] of [
      [108, 110, -0.3],
      [128, 119, 0],
    ]) {
      c.save();
      c.translate(x, y);
      c.rotate(a);
      curve(c, 'M-17 0 L17 0 A17 17 0 0 1 -17 0Z', '#e6aa5d');
      for (const xx of [-10, 0, 10]) line(c, [0, 0, xx, 11], '#fae0a0', 1.5);
      c.restore();
    }
    line(c, [225, 49, 219, 143], '#59635c', 4);
    for (let i = 0; i < 3; i++) line(c, [222 + i * 4, 34, 221 + i * 3, 53], '#59635c', 2);
  }
}
function clubArt(c: Ctx, step: number) {
  artWindow(c, '#ddc396', '#886b53');
  grid(c, '#b69a70', 24);
  if (step === 2) {
    for (const [i, [x, y, a]] of [
      [39, 61, -0.13],
      [111, 34, 0.05],
      [174, 70, 0.12],
    ].entries()) {
      c.save();
      c.translate(x, y);
      c.rotate(a);
      rect(c, 3, 5, 69, 78, '#ae9474');
      rect(c, 0, 0, 69, 78, ['#eedba6', '#d4dfbd', '#e8c3ad'][i]);
      oval(c, 34, 4, 3, 3, '#90603c');
      type(c, ['+', '?', '+'][i], 11, 36, 25, ink, 700, SERIF);
      for (let j = 0; j < 3; j++) line(c, [11, 48 + j * 7, 55 - j * 5, 48 + j * 7], '#928671', 1.5);
      c.restore();
    }
  } else {
    for (const [x, y, a] of [
      [94, 44, -0.55],
      [177, 44, 0.55],
      [71, 115, -1.2],
      [199, 115, 1.2],
      [136, 151, 0],
    ]) {
      c.save();
      c.translate(x, y);
      c.rotate(a);
      round(c, -16, -10, 32, 20, 5, '#657b70');
      rect(c, -13, 6, 26, 4, '#465c53');
      c.restore();
    }
    oval(c, 137, 100, 76, 47, '#9c795b');
    oval(c, 137, 94, 76, 47, '#c99d73');
    if (!step) {
      poly(c, [111, 90, 138, 75, 165, 90, 138, 107], '#e2d9b9');
      poly(c, [114, 89, 137, 57, 161, 89, 137, 101], '#5e8c80');
      type(c, '01', 121, 123, 12, ink, 750);
    } else {
      for (const x of [88, 151]) {
        poly(c, [x, 90, x + 8, 66, x + 36, 68, x + 30, 91], '#50675f');
        poly(c, [x, 91, x + 31, 92, x + 42, 100, x + 10, 100], '#c2cbac');
        oval(c, x + 43, 106, 4, 4, '#eee5c9');
      }
    }
  }
}
function timeArt(c: Ctx, step: number) {
  const sky = ['#e5be98', '#acd3d3', '#9692b2'][step],
    water = ['#92aca1', '#76b3b6', '#9c9db2'][step];
  artWindow(c, sky, '#7a706b');
  const sunX = [62, 164, 215][step],
    sunY = [86, 42, 88][step];
  oval(c, sunX, sunY, 20, 20, ['#f9dda8', '#f3e7b5', '#f1b591'][step]);
  poly(
    c,
    [0, 87, 30, 66, 66, 89, 106, 55, 138, 77, 179, 52, 222, 84, 256, 62, 280, 74, 280, 121, 0, 121],
    ['#a2ac97', '#83a7a0', '#8c819d'][step],
  );
  poly(
    c,
    [0, 86, 52, 111, 98, 95, 144, 108, 211, 69, 238, 75, 280, 57, 280, 123, 0, 123],
    ['#788f84', '#678e88', '#706f8c'][step],
  );
  rect(c, 0, 114, 280, 76, water);
  for (const [x, y, w] of [
    [25, 139, 43],
    [83, 129, 28],
    [147, 149, 51],
    [177, 120, 20],
    [220, 135, 36],
    [55, 156, 41],
  ])
    line(c, [x, y, x + w, y], sky, 1.5);
  poly(
    c,
    [0, 136, 43, 149, 82, 141, 133, 157, 166, 155, 233, 177, 280, 172, 280, 190, 0, 190],
    ['#516f64', '#5c8172', '#575c72'][step],
  );
  for (const [x, y, s] of [
    [17, 146, 1.1],
    [37, 148, 0.8],
    [57, 148, 0.55],
    [256, 172, 0.66],
    [270, 169, 0.8],
  ]) {
    const dark = ['#435e56', '#416b61', '#4a4a62'][step];
    line(c, [x, y - 17 * s, x, y + 7 * s], dark, 2 * s);
    for (const k of [0, 1, 2])
      poly(
        c,
        [
          x,
          y - (37 - k * 9) * s,
          x - (6 + k * 2) * s,
          y - (21 - k * 9) * s,
          x + (6 + k * 2) * s,
          y - (21 - k * 9) * s,
        ],
        dark,
      );
  }
  if (step === 2)
    for (const [x, y] of [
      [25, 30],
      [82, 23],
      [129, 34],
      [236, 27],
    ])
      oval(c, x, y, 1.4, 1.4, '#f2dfb7');
}
function galleryArt(c: Ctx, step: number) {
  artWindow(c, '#c4c1bb', '#827b85');
  if (step === 0) {
    rect(c, 65, 18, 152, 161, '#969193');
    rect(c, 58, 12, 152, 161, '#f0e1bd');
    type(c, 'TIDE', 71, 41, 26, '#373f50', 800, SERIF);
    type(c, 'STUDIO  /  01', 136, 38, 8, '#373f50', 750);
    rect(c, 72, 51, 123, 93, '#c4b1a3');
    poly(c, [72, 114, 95, 92, 107, 98, 132, 65, 156, 91, 168, 78, 195, 111, 195, 144, 72, 144], '#4c5f71');
    for (const [x, y, w] of [
      [83, 108, 12],
      [99, 103, 6],
      [156, 94, 8],
      [171, 100, 13],
    ])
      rect(c, x, y, w, 32, '#3e485b');
    line(c, [72, 127, 195, 127], '#e6d3b4', 3);
    type(c, 'HARBOUR IN INK', 73, 158, 11, '#3d4857', 750);
  } else if (step === 1) {
    for (const [i, [x, y, a]] of [
      [32, 43, -0.13],
      [99, 25, 0.01],
      [168, 53, 0.12],
    ].entries()) {
      c.save();
      c.translate(x, y);
      c.rotate(a);
      rect(c, 4, 3, 70, 104, '#a29b9c');
      rect(c, 0, 0, 70, 104, '#efe4cd');
      if (!i) {
        line(c, [7, 68, 21, 54, 29, 59, 47, 39, 63, 61], '#8d8b82', 1.5);
        line(c, [7, 78, 60, 78], '#8d8b82', 1);
      } else
        harbour(
          c,
          6,
          22,
          58,
          55,
          i === 1 ? '#c6b2a9' : '#b5c9bf',
          i === 1 ? '#8e7a90' : '#678478',
          i === 1 ? '#a58b98' : '#6c9291',
        );
      type(c, ['Sketch', 'Proof', 'Print'][i], 7, 94, 13, ink, 700);
      c.restore();
    }
  } else {
    rect(c, 52, 23, 185, 147, '#a19999');
    rect(c, 46, 17, 185, 147, '#efe4d0');
    rect(c, 46, 17, 185, 28, '#746a85');
    type(c, 'TIDE STUDIO', 57, 36, 13, paper, 750);
    for (const [i, label] of ['Brief', 'Print size', 'Deadline'].entries()) {
      type(c, label, 60, 67 + i * 31, 13, ink, 650);
      line(c, [127, 68 + i * 31, 214, 68 + i * 31], '#a79c9c', 1.5);
    }
    line(c, [195, 151, 236, 101], '#b17f5a', 4);
    poly(c, [191, 157, 194, 149, 198, 152], '#46544f');
  }
}
function phoneArt(c: Ctx, step: number) {
  artWindow(c, '#b5cdd0', '#65858a');
  if (!step) {
    round(c, 82, 11, 117, 169, 12, '#384a50');
    round(c, 88, 18, 105, 155, 8, '#e5e7d6');
    round(c, 117, 22, 46, 4, 2, '#738b87');
    oval(c, 140, 70, 24, 24, '#a8c7b9');
    curve(
      c,
      'M126 62 Q129 57 133 62 L136 67 Q135 69 133 70 Q136 77 143 79 Q145 76 147 76 L153 79 Q155 83 151 86 Q147 90 137 84 Q126 77 125 68 Q124 64 126 62Z',
      '#47665d',
    );
    type(c, 'Workshop', 103, 114, 17, ink, 700);
    type(c, 'Incoming call', 105, 133, 11, '#586e68', 600);
    oval(c, 126, 150, 7, 7, '#6b997e');
    oval(c, 155, 150, 7, 7, '#bb857b');
    for (const [x, dir] of [
      [74, -1],
      [207, 1],
    ])
      for (let i = 0; i < 2; i++)
        curve(c, `M${x + i * 8 * dir} 51 Q${x + (11 + i * 8) * dir} 67 ${x + i * 8 * dir} 82`, '#74969b', 2);
  } else if (step === 1) {
    round(c, 22, 38, 236, 106, 12, '#476b71');
    round(c, 33, 49, 214, 84, 7, '#dce3cf');
    for (let i = 0; i < 23; i++) {
      const h = (5 + Math.abs(Math.sin(i * 1.23)) * 18) * (i > 12 ? 0.72 : 1);
      line(c, [49 + i * 8.3, 83 - h, 49 + i * 8.3, 83 + h], '#628c88', 3);
    }
    type(c, 'REPAIR REQUEST', 52, 123, 12, '#4a6764', 750);
    oval(c, 226, 116, 4, 4, '#d2a55f');
  } else {
    for (let i = 0; i < 3; i++) {
      round(c, 36 + i * 8, 26 + i * 14, 196, 104, 6, ['#83a1a6', '#a5bcba', '#eee4ce'][i]);
    }
    rect(c, 61, 65, 158, 17, '#547b80');
    type(c, 'TEAM INBOX', 69, 78, 10, paper, 750);
    oval(c, 73, 101, 6, 6, '#b98160');
    type(c, 'Bicycle repair', 87, 105, 16, ink, 700);
    type(c, 'Flat tyre · Afternoon', 66, 132, 12, muted, 500);
  }
}
function bread(c: Ctx, x: number, y: number, s: number) {
  c.save();
  c.translate(x, y);
  c.scale(s, s);
  curve(
    c,
    'M-42 9 Q-44 -13 -27 -22 Q-16 -32 7 -27 Q35 -28 43 -2 Q50 14 28 22 Q-15 31 -35 20 Q-43 17 -42 9Z',
    '#b87743',
  );
  curve(c, 'M-40 6 Q-33 -11 -23 -18 Q-3 -31 17 -22 Q36 -20 40 -2 Q20 -10 -2 -2 Q-21 4 -40 6Z', '#cb9555');
  for (const [x0, y0] of [
    [-21, -11],
    [-5, -15],
    [12, -14],
  ])
    curve(
      c,
      `M${x0 - 6} ${y0 + 10} Q${x0 - 3} ${y0 - 2} ${x0 + 8} ${y0 - 5} Q${x0 + 2} ${y0 + 1} ${x0 - 6} ${y0 + 10}Z`,
      '#efcf8b',
    );
  c.restore();
}
function flowers(c: Ctx, x: number, y: number, s: number) {
  c.save();
  c.translate(x, y);
  c.scale(s, s);
  for (const [i, [xx, yy]] of [
    [-26, -26],
    [-8, -44],
    [9, -30],
    [26, -40],
    [31, -13],
  ].entries()) {
    line(c, [2, 31, xx, yy], '#497559', 2.5);
    oval(c, (xx + 3) / 2 - 5, (yy + 28) / 2, 7, 3, '#6c956e', -0.7);
    for (let j = 0; j < 5; j++) {
      const a = (j * Math.PI * 2) / 5;
      oval(
        c,
        xx + Math.cos(a) * 6,
        yy + Math.sin(a) * 6,
        5.5,
        3.2,
        ['#db9d91', '#ecd5a6', '#bd8994'][i % 3],
        a,
      );
    }
    oval(c, xx, yy, 3, 3, '#d7ad63');
  }
  poly(c, [-17, 6, 21, 6, 7, 35, -3, 35], '#c3aa87');
  c.restore();
}
function cups(c: Ctx, x: number, y: number, s: number) {
  c.save();
  c.translate(x, y);
  c.scale(s, s);
  curve(c, 'M-39 -20 L-12 -20 L-15 7 Q-23 15 -34 8Z', '#a97562');
  curve(c, 'M-16 -17 C0 -25 0 1 -15 1', '#a97562', 5);
  oval(c, -25, -20, 14, 3.5, '#765c51');
  curve(c, 'M-9 -6 L21 -6 L18 18 Q6 28 -5 18Z', '#748e90');
  curve(c, 'M19 -3 C35 -12 35 14 19 11', '#748e90', 5);
  oval(c, 6, -6, 15.5, 3.5, '#505f60');
  c.restore();
}
function workshopArt(c: Ctx, step: number) {
  const motif = [bread, flowers, cups][step],
    background = ['#e5cba1', '#c5d1b7', '#d5c6cb'][step],
    accent = ['#9b5d41', '#426a54', '#745b6b'][step],
    sheet = ['#f5e5c5', '#e7ead8', '#eee5df'][step];
  artWindow(c, background, accent);
  smallChrome(c, 12, 17, 245, 150, sheet);
  const brand = ['Daily Crumb', 'Fern & Stem', 'Kiln No. 3'][step];
  type(c, brand, 26, 51, 13, accent, 750, step === 2 ? FONT : SERIF);
  line(c, [26, 56, 245, 56], accent, 1);
  const titles = [
    ['Today’s', 'sourdough.'],
    ['Seasonal', 'stems.'],
    ['Studio', 'pieces.'],
  ][step];
  type(c, titles[0], 25, 85, 22, ink, 600, SERIF, 104);
  type(c, titles[1], 25, 107, 22, ink, 600, SERIF, 104);
  round(c, 26, 119, 82, 16, 2, accent);
  type(c, ['Bake list', 'Browse stems', 'Collection'][step], 33, 131, 10, paper, 700);
  oval(c, 175, 100, 42, 38, background);
  motif(c, 174, step === 1 ? 108 : 101, 0.85);
  line(c, [26, 144, 183, 144], accent, 1);
  type(c, ['BAKED DAILY', 'CUT FLOWERS', 'CLAY / GLAZE'][step], 26, 156, 8, accent, 750);
  round(c, 211, 73, 58, 105, 6, '#354444');
  round(c, 214, 77, 52, 96, 4, sheet);
  round(c, 232, 79, 15, 2.5, 1, '#9eaa9d');
  type(c, ['CRUMB', 'FERN', 'KILN'][step], 219, 93, 8, accent, 750);
  rect(c, 218, 98, 44, 39, background);
  motif(c, 240, step === 1 ? 123 : 119, 0.41);
  rect(c, 219, 143, 38, 2, accent);
  rect(c, 219, 149, 25, 1.6, accent);
  round(c, 219, 157, 25, 6, 1, accent);
}
function archiveArt(c: Ctx, step: number) {
  artWindow(c, '#dfcba4', '#94795c');
  if (!step) {
    rect(c, 27, 117, 228, 34, '#b6ab87');
    rect(c, 21, 149, 237, 6, '#a58a6d');
    rect(c, 17, 156, 245, 7, '#92745a');
    rect(c, 40, 59, 196, 58, '#bba783');
    rect(c, 52, 66, 172, 47, '#617a78');
    rect(c, 38, 44, 200, 9, '#9c6550');
    rect(c, 34, 53, 207, 8, '#745548');
    for (const x of [57, 103, 149, 195]) {
      poly(c, [x, 70, x + 14, 70, x + 11, 137, x + 4, 137], '#a75544');
      rect(c, x - 2, 63, 18, 7, '#4b5b56');
      rect(c, x, 131, 14, 6, '#c5ae83');
      rect(c, x - 2, 137, 18, 5, '#786852');
    }
    type(c, 'KNOSSOS', 30, 178, 11, '#77624c', 750);
  } else if (step === 1) {
    grid(c, '#af9a76', 18);
    for (const pts of [
      [39, 146, 39, 32, 236, 32, 236, 153, 68, 153],
      [55, 127, 55, 48, 219, 48, 219, 135, 82, 135],
      [74, 112, 74, 64, 201, 64, 201, 117, 98, 117],
      [91, 96, 91, 80, 185, 80, 185, 100, 111, 100],
    ])
      line(c, pts, '#877959', 4);
    curve(
      c,
      'M23 152 C62 160 56 115 66 118 C86 120 65 57 92 56 L205 56 Q213 58 209 87 L209 122 Q207 128 192 127 L100 127 Q82 132 81 115 L81 79 Q81 72 101 72 L183 72',
      '#ad604b',
      2.6,
    );
    oval(c, 24, 152, 9, 12, '#b96a51', 0.4);
    for (let i = 0; i < 3; i++) line(c, [18, 149 + i * 3, 29, 145 + i * 3], '#df9a76', 1);
  } else {
    curve(c, 'M23 49 Q79 24 140 54 Q202 22 253 45 L254 145 Q205 128 141 163 Q85 135 25 154Z', '#927457');
    curve(c, 'M26 43 Q85 22 140 49 L139 153 Q80 125 29 147Z', '#efe0ba');
    curve(c, 'M140 49 Q202 20 250 40 L250 138 Q207 121 140 153Z', '#dfc99e');
    line(c, [140, 52, 140, 150], '#a28a65', 1.5);
    type(c, 'E', 41, 82, 26, '#9a5c47', 750, SERIF);
    for (let i = 0; i < 6; i++) {
      const y = 72 + i * 10;
      curve(c, `M${i < 2 ? 64 : 42} ${y} Q79 ${y - 8} 124 ${y + 7}`, '#ad9875', 1.5);
      curve(c, `M154 ${y + 4} Q198 ${y - 15} 233 ${y - 7}`, '#ad9875', 1.5);
    }
  }
}
const illustrate: Record<ShowcaseRoomId, (c: Ctx, step: number) => void> = {
  colateral: mapArt,
  breezedeploy: launchArt,
  tommyyipxyz: broadcastArt,
  vital: trainingArt,
  dollarvibeclub: clubArt,
  'b2g-pomodoro': timeArt,
  novafront: galleryArt,
  'hey-quad': phoneArt,
  yiplabs: workshopArt,
  vestige: archiveArt,
};

function header(c: Ctx, room: Room, label: string, accent: string, subtitle?: string) {
  rect(c, 0, 0, W, H, paper);
  rect(c, 0, 0, W, 61, mix(room.color, '#1b302d', 0.49));
  rect(c, 0, 0, 8, 61, accent);
  type(c, room.name, 26, subtitle ? 30 : 42, subtitle ? 29 : 33, '#f7f1e3', 740, FONT, 363);
  if (subtitle) type(c, subtitle, 26, 52, 17, '#f5f1df', 500, FONT, W - 52);
  c.font = `650 17px ${FONT}`;
  const width = c.measureText(label).width;
  type(c, label, W - 28 - width, subtitle ? 28 : 37, 17, '#f3e9d5', 650);
}
type SessionDemo = { journal: [number, number, number]; shops: [boolean, boolean, boolean] };
const newDemo = (): SessionDemo => ({ journal: [0, 0, 0], shops: [false, false, false] });
const journalLimit = [3, 2, 2] as const;
const shopSamples = [
  {
    title: 'Today’s bake list',
    action: 'Open bake list',
    unit: 'loaves',
    products: [
      ['Country sourdough', 'Long ferment'],
      ['Seeded rye', 'Caraway + sesame'],
      ['Oat tin loaf', 'Soft crumb'],
    ],
  },
  {
    title: 'Fresh bunches',
    action: 'Browse bouquets',
    unit: 'bunches',
    products: [
      ['Meadow bunch', 'Soft greens'],
      ['Tulip wrap', 'Apricot stems'],
      ['Garden posy', 'Pink + cream'],
    ],
  },
  {
    title: 'The cup collection',
    action: 'View collection',
    unit: 'pieces',
    products: [
      ['Sea-glaze mug', 'Satin blue'],
      ['Sand espresso cup', 'Speckled clay'],
      ['Studio tumbler', 'Rust glaze'],
    ],
  },
] as const;
function sampleVerb(id: ShowcaseRoomId, i: number, demo: SessionDemo) {
  if (id === 'yiplabs') return demo.shops[i] ? 'Back to storefront' : shopSamples[i].action;
  if (id === 'vital') {
    if (demo.journal[i] === journalLimit[i])
      return ['Reset strength log', 'Reset water log', 'Reset meal journal'][i];
    return ['Log a set of 8', 'Log 250 mL', demo.journal[2] ? 'Log dinner' : 'Log a snack'][i];
  }
}
function logReadout(i: number, n: number) {
  if (i === 0) return `${3 + n} sets × 8 · ${(3 + n) * 8} reps`;
  if (i === 1) return `${2 + n} glasses · ${(2 + n) * 250} mL`;
  return n === 1 ? '15:30 · Fruit and yogurt' : '18:30 · Lentil soup';
}
function updatedJournalArt(c: Ctx, i: number, n: number) {
  if (i === 0) {
    trainingArt(c, 0);
    // The row of marks grows with the number of sets in this sample session.
    rect(c, 77, 164, 133, 15, '#d5dfb3');
    const count = 3 + n;
    for (let j = 0; j < count; j++)
      round(c, 141 - count * 8 + j * 16, 168, 12, 5, 2, j < 3 ? '#6c876b' : '#324f42');
    round(c, 198, 20, 68, 24, 4, '#49634f');
    type(c, String((3 + n) * 8) + ' REPS', 205, 36, 12, '#f2edce', 750);
  } else if (i === 1) {
    artWindow(c, '#c9ddd8', '#568384');
    grid(c, '#8caea9', 22);
    const count = 2 + n,
      spacing = 232 / count;
    for (let j = 0; j < count; j++) {
      c.save();
      c.translate(24 + j * spacing, 0);
      const w = spacing - 10;
      oval(c, w / 2 + 1, 137, w * 0.47, 5, '#a4c4bf');
      poly(c, [0, 56, w, 56, w - 7, 130, 7, 130], '#eff0d9');
      poly(c, [4, 76, w - 4, 76, w - 9, 126, 9, 126], j >= 2 ? '#519da9' : '#80b3bb');
      line(c, [0, 56, 7, 130, w - 7, 130, w, 56], '#527d80', 2.3);
      for (const y of [80, 90, 101, 111]) line(c, [w - 17, y, w - 11, y], '#e9ead2', 1.5);
      type(c, '250', w / 2 - 12, 155, 13, '#416669', 700);
      c.restore();
    }
    type(c, 'WATER  /  ' + String(count * 250) + ' mL', 24, 32, 15, '#416669', 700);
  } else {
    artWindow(c, '#ddc4a6', '#9d795b');
    for (let j = 0; j < 4; j++) line(c, [31 + j * 12, 16, 3 + j * 12, 184], '#ebd1b0', 4);
    oval(c, 144, 107, 79, 50, '#aa8971');
    oval(c, 139, 98, 80, 53, '#f2e5ca');
    oval(c, 139, 96, 68, 43, n === 1 ? '#e1cfb1' : '#b48351');
    if (n === 1) {
      for (const [x, y, r] of [
        [107, 77, 8],
        [132, 107, 7],
        [157, 72, 8],
        [173, 96, 6],
      ])
        oval(c, x, y, r, r * 0.77, '#7a758c');
      for (const [x, y] of [
        [104, 99],
        [135, 78],
        [159, 102],
        [145, 114],
      ]) {
        oval(c, x, y, 10, 5, '#cc8e72', -0.4);
        line(c, [x - 2, y - 1, x + 1, y + 1], '#e7c88e', 1);
      }
      for (const [x, y] of [
        [119, 75],
        [148, 86],
        [117, 110],
        [162, 118],
        [172, 84],
      ])
        oval(c, x, y, 4.2, 2.8, '#b39168', 0.3);
    } else {
      for (const [x, y, a] of [
        [107, 78, 0.3],
        [138, 93, 0],
        [155, 112, 0.6],
        [173, 85, -0.4],
        [114, 102, 0.7],
        [147, 71, -0.3],
      ])
        oval(c, x, y, 5, 3, '#d2a469', a);
      for (const [x, y] of [
        [125, 84],
        [157, 91],
        [133, 108],
      ])
        oval(c, x, y, 7, 3, '#71885c', -0.6);
    }
    oval(c, 218, 80, 8, 12, '#787c6e', 0.25);
    line(c, [216, 91, 206, 146], '#787c6e', 4);
  }
}
function catalogArt(c: Ctx, i: number) {
  const bg = ['#e5cba1', '#c5d1b7', '#d5c6cb'][i],
    face = ['#f5e5c5', '#e7ead8', '#eee5df'][i],
    a = ['#9b5d41', '#426a54', '#745b6b'][i],
    motif = [bread, flowers, cups][i],
    shop = shopSamples[i];
  artWindow(c, bg, a);
  smallChrome(c, 9, 12, 261, 167, face);
  type(c, ['Daily Crumb', 'Fern & Stem', 'Kiln No. 3'][i], 21, 44, 12, a, 750, SERIF);
  line(c, [21, 49, 256, 49], a, 1);
  for (const [j, [name]] of shop.products.entries()) {
    const x = 21 + j * 81;
    rect(c, x, 62, 73, 65, bg);
    c.save();
    c.translate(x + 36, 96 + (i === 1 ? 6 : 0));
    c.rotate((j - 1) * 0.1);
    motif(c, 0, 0, [0.56, 0.63, 0.7][j]);
    c.restore();
    type(c, name, x, 144, 10, ink, 650, FONT, 75);
    rect(c, x, 151, 48 - j * 4, 2, a);
    rect(c, x, 157, 31 + j * 4, 1.5, a);
  }
}

function paintSample(c: Ctx, room: Room, index: number, demo: SessionDemo) {
  const exhibit = SHOWCASE_EXHIBITS[room.id],
    sample = exhibit.states[index];
  const catalog = room.id === 'yiplabs' && demo.shops[index] ? shopSamples[index] : undefined;
  const added = room.id === 'vital' ? demo.journal[index] : 0;
  const action = sampleVerb(room.id, index, demo);
  header(c, room, exhibit.eyebrow, sample.accent, room.description);
  type(
    c,
    (catalog ? sample.title : exhibit.title).toUpperCase(),
    26,
    94,
    17,
    mix(room.color, ink, 0.3),
    750,
    FONT,
    402,
  );
  type(
    c,
    catalog?.title ?? sample.title,
    24,
    142,
    38,
    ink,
    720,
    room.id === 'vestige' || room.id === 'yiplabs' ? SERIF : FONT,
    407,
  );
  if (catalog) {
    for (const [row, [name, detail]] of catalog.products.entries()) {
      const y = 177 + row * 28;
      type(c, name, 26, y, 20, ink, 700, FONT, 193);
      type(c, detail, 232, y, 17, muted, 500, FONT, 177);
      if (row < 2) rect(c, 26, y + 6, 384, 1, '#d7d7c6');
    }
  } else {
    c.font = `500 21px ${FONT}`;
    const body = !added
      ? sample.body
      : index === 0
        ? 'Your practice journal now includes the extra sets of eight goblet squats.'
        : index === 1
          ? 'Each recorded glass adds 250 mL to this sample day.'
          : added === 1
            ? 'You added an afternoon bowl of fruit and yogurt to the lunch entry.'
            : 'Dinner joins the sample journal: lentil soup after lunch and a snack.';
    for (const [i, row] of wrap(c, body, 397).entries()) type(c, row, 26, 181 + i * 26, 21, muted, 500);
  }
  rect(c, 26, 261, 4, 21, room.color);
  type(
    c,
    catalog ? `Sample catalogue · 3 ${catalog.unit}` : added ? logReadout(index, added) : sample.readout,
    39,
    277,
    17,
    ink,
    700,
    FONT,
    379,
  );
  const ax = 446,
    ay = 79,
    aw = 299,
    ah = 203;
  rect(c, ax - 2, ay - 2, aw + 4, ah + 4, mix(room.color, paper, 0.6));
  c.save();
  c.translate(ax, ay);
  c.scale(aw / 280, ah / 190);
  c.beginPath();
  c.rect(0, 0, 280, 190);
  c.clip();
  if (action) {
    rect(
      c,
      0,
      0,
      280,
      190,
      room.id === 'vital'
        ? ['#d5dfb3', '#c9ddd8', '#ddc4a6'][index]
        : ['#e5cba1', '#c5d1b7', '#d5c6cb'][index],
    );
    c.save();
    c.translate(12, 0);
    c.scale(0.914, 0.914);
    if (catalog) catalogArt(c, index);
    else if (added) updatedJournalArt(c, index, added);
    else illustrate[room.id](c, index);
    c.restore();
    rect(c, 0, 168, 280, 22, mix(room.color, ink, 0.38));
    type(c, action, 10, 184, 14, paper, 680, FONT, 236);
    line(c, [255, 179, 267, 179, 263, 175], sample.accent, 1.8);
    line(c, [267, 179, 263, 183], sample.accent, 1.8);
  } else illustrate[room.id](c, index);
  c.restore();
  rect(c, 0, 299, W, 1, '#b8bbab');
  for (const [i, state] of exhibit.states.entries()) {
    const x = i * 256,
      selected = i === index;
    rect(c, x, 300, 256, 52, selected ? mix(room.color, '#20312f', 0.38) : '#e6e3d5');
    if (selected) rect(c, x, 300, 256, 4, sample.accent);
    if (i && !selected) rect(c, x, 308, 1, 35, '#c5c6b6');
    type(c, two(i + 1), x + 22, 335, 16, selected ? sample.accent : muted, 700);
    type(c, state.label, x + 58, 336, 22, selected ? '#faf5e8' : ink, selected ? 720 : 550, FONT, 179);
  }
}

type OwnerCopy = {
  lines: string[];
  heading: string[];
  titleSize: number;
  rows: number;
  textPages: number;
  pageCount: number;
};
function ownerCopy(c: Ctx, value: PublishedWallExhibit): OwnerCopy {
  const w = value.art ? 389 : 709;
  let size = 34,
    heading: string[] = [];
  // Approved titles are bounded by Studio. Fit two lines before allocating the space below.
  while (size >= 16) {
    c.font = `700 ${size}px ${FONT}`;
    heading = wrap(c, value.title, w);
    if (heading.length <= 2) break;
    size -= 2;
  }
  size = Math.max(16, size);
  const top = 103 + (heading.length - 1) * (size + 4) + 32;
  const rows = Math.max(1, 1 + Math.floor((277 - top) / 26));
  c.font = `500 21px ${FONT}`;
  const lines = wrap(c, value.description, w);
  const textPages = Math.max(1, Math.ceil(lines.length / rows));
  return { lines, heading, titleSize: size, rows, textPages, pageCount: textPages + (value.art ? 1 : 0) };
}

function mountArt(c: Ctx, art: HTMLImageElement, x: number, y: number, width: number, height: number) {
  const nw = art.naturalWidth,
    nh = art.naturalHeight;
  rect(c, x - 2, y - 2, width + 4, height + 4, '#a7a89b');
  rect(c, x, y, width, height, '#e4e0cf');
  if (!nw || !nh) return;
  const scale = Math.min((width - 8) / nw, (height - 8) / nh),
    w = nw * scale,
    h = nh * scale;
  c.drawImage(art, x + (width - w) / 2, y + (height - h) / 2, w, h);
}
function paintOwner(c: Ctx, room: Room, value: PublishedWallExhibit, copy: OwnerCopy, page: number) {
  header(c, room, 'Curator’s exhibition', '#dcc495');
  if (value.art && page >= copy.textPages) {
    mountArt(c, value.art, 26, 73, 716, 217);
  } else {
    for (const [i, row] of copy.heading.entries())
      type(c, row, 26, 103 + i * (copy.titleSize + 4), copy.titleSize, ink, 700, FONT, value.art ? 389 : 709);
    const top = 103 + (copy.heading.length - 1) * (copy.titleSize + 4) + 32;
    for (const [i, row] of copy.lines.slice(page * copy.rows, (page + 1) * copy.rows).entries())
      type(c, row, 26, top + i * 26, 21, muted, 500);
    if (value.art) mountArt(c, value.art, 437, 80, 306, 199);
  }
  rect(c, 0, 301, W, 51, mix(room.color, '#20312e', 0.37));
  const artwork = value.art && page >= copy.textPages;
  type(c, artwork ? 'Featured artwork' : 'Project notes', 26, 336, 22, '#f5edda', 650);
  type(c, `${two(page + 1)}  /  ${two(copy.pageCount)}`, 644, 335, 18, '#e5d8b7', 700, FONT, 99);
}

type Display = {
  mesh: THREE.Mesh<THREE.PlaneGeometry, THREE.MeshBasicMaterial>;
  texture: THREE.CanvasTexture;
  context: Ctx;
  dirty: boolean;
  native: number;
  selected: 'owner' | 'native';
  page: number;
  owner?: PublishedWallExhibit;
  copy?: OwnerCopy;
  frameIndex: number;
};
export interface ShowcaseExhibitDisplays {
  setWall(id: ShowcaseRoomId, wall: ExhibitWall): void;
  setSample(id: ShowcaseRoomId, index: number): void;
  sampleActionLabel(id: ShowcaseRoomId): string | undefined;
  trySample(id: ShowcaseRoomId): void;
  resetSession(): void;
  setPublished(id: ShowcaseRoomId, value: PublishedWallExhibit | null): number;
  setPublishedPage(id: ShowcaseRoomId, index: number): void;
  setVisible(id: ShowcaseRoomId, visible: boolean): void;
  dispose(): void;
}

/** One small mutable texture per room; visible boards redraw only when their selected piece changes.
 * Static hardware for all ten pavilions is one instanced draw. No network or per-frame animation.
 */
export function addShowcaseExhibitDisplays(scene: THREE.Scene): ShowcaseExhibitDisplays {
  const boards = new Map<ShowcaseRoomId, Display>();
  const walls = new Map<ShowcaseRoomId, ExhibitWall>();
  let demo = newDemo();
  const group = new THREE.Group();
  group.name = 'Showcase / wall exhibitions';
  const metal = new THREE.MeshStandardMaterial({ roughness: 0.66, metalness: 0.28 });
  const frameGeo = new THREE.BoxGeometry(1, 1, 1),
    frameParts = 5;
  const hardware = new THREE.InstancedMesh(frameGeo, metal, BRAND_ROOMS.length * frameParts);
  hardware.name = 'Showcase / wall mounting hardware';
  group.add(hardware);
  const pose = new THREE.Object3D(),
    tint = new THREE.Color();
  function frame(room: Room, index: number, visible: boolean) {
    const f = showcaseDisplayFace(room, walls.get(room.id));
    function part(
      part: number,
      x: number,
      y: number,
      z: number,
      w: number,
      h: number,
      d: number,
      col: string,
    ) {
      pose.position.set(f.x + x * f.front + z * f.nx, f.y + y, f.z - x * f.nx + z * f.front);
      pose.rotation.y = Math.atan2(f.nx, f.front);
      pose.scale.set(visible ? w : 0, visible ? h : 0, visible ? d : 0);
      pose.updateMatrix();
      const k = index * frameParts + part;
      hardware.setMatrixAt(k, pose.matrix);
      hardware.setColorAt(k, tint.set(col));
    }
    part(0, 0, 0, -0.08, f.width + 0.12, f.height + 0.12, 0.13, '#434b48');
    part(1, 0, f.height / 2 + 0.046, -0.035, f.width + 0.16, 0.041, 0.13, '#ad9471');
    part(2, 0, -f.height / 2 - 0.046, -0.035, f.width + 0.16, 0.041, 0.13, '#8c7a61');
    for (const [i, sign] of [-1, 1].entries())
      part(i + 3, sign * f.width * 0.33, 0, -0.17, 0.14, f.height * 0.67, 0.15, '#4d5351');
    hardware.instanceMatrix.needsUpdate = true;
    if (hardware.instanceColor) hardware.instanceColor.needsUpdate = true;
  }
  for (const [i, room] of BRAND_ROOMS.entries()) {
    const f = showcaseDisplayFace(room);
    const canvas = document.createElement('canvas');
    canvas.width = W;
    canvas.height = H;
    const context = canvas.getContext('2d', { alpha: false })!;
    const texture = new THREE.CanvasTexture(canvas);
    texture.colorSpace = THREE.SRGBColorSpace;
    texture.anisotropy = 4;
    const material = new THREE.MeshBasicMaterial({ map: texture, toneMapped: false });
    const mesh = new THREE.Mesh(new THREE.PlaneGeometry(f.width, f.height), material);
    mesh.name = `Showcase / ${room.id} / exhibit face`;
    mesh.userData.showcaseRoom = room.id;
    mesh.position.set(f.x, f.y, f.z);
    mesh.rotation.y = f.front === 1 ? 0 : Math.PI;
    mesh.updateMatrix();
    mesh.matrixAutoUpdate = false;
    const b: Display = {
      mesh,
      texture,
      context,
      dirty: true,
      native: 0,
      selected: 'native',
      page: 0,
      frameIndex: i,
    };
    mesh.onBeforeRender = () => {
      if (!b.dirty) return;
      if (b.selected === 'owner' && b.owner && b.copy) paintOwner(context, room, b.owner, b.copy, b.page);
      else paintSample(context, room, b.native, demo);
      b.dirty = false;
      texture.needsUpdate = true;
    };
    group.add(mesh);
    boards.set(room.id, b);
    frame(room, i, true);
  }
  hardware.computeBoundingSphere();
  scene.add(group);
  return {
    setWall(id, wall) {
      const b = boards.get(id);
      if (!b || (walls.get(id) ?? 'rear') === wall) return;
      walls.set(id, wall);
      const room = BRAND_ROOMS[b.frameIndex], f = showcaseDisplayFace(room, wall);
      b.mesh.position.set(f.x, f.y, f.z);
      b.mesh.rotation.y = Math.atan2(f.nx, f.front);
      b.mesh.updateMatrix();
      frame(room, b.frameIndex, b.mesh.visible);
      hardware.computeBoundingSphere();
    },
    setSample(id, index) {
      const b = boards.get(id);
      if (!b) return;
      const selected = bounded(index, SHOWCASE_EXHIBITS[id].states.length);
      if (b.selected !== 'native' || b.native !== selected) {
        b.native = selected;
        b.selected = 'native';
        b.dirty = true;
      }
    },
    sampleActionLabel(id) {
      const b = boards.get(id);
      return b?.selected === 'native' ? sampleVerb(id, b.native, demo) : undefined;
    },
    trySample(id) {
      const b = boards.get(id);
      if (!b || b.selected !== 'native') return;
      const i = b.native;
      if (id === 'vital') demo.journal[i] = (demo.journal[i] + 1) % (journalLimit[i] + 1);
      else if (id === 'yiplabs') demo.shops[i] = !demo.shops[i];
      else return;
      b.dirty = true;
    },
    resetSession() {
      demo = newDemo();
      for (const id of ['vital', 'yiplabs'] as const) {
        const b = boards.get(id);
        if (b) b.dirty = true;
      }
    },
    setPublished(id, value) {
      const b = boards.get(id);
      if (!b) return 0;
      if (!value) {
        if (b.owner) {
          b.owner = undefined;
          b.copy = undefined;
          b.selected = 'native';
          b.page = 0;
          b.dirty = true;
        }
        return 0;
      }
      const changed = !b.owner || b.owner.title !== value.title || b.owner.description !== value.description;
      if (changed || b.owner?.art !== value.art) {
        b.owner = { ...value };
        b.copy = ownerCopy(b.context, value);
        if (changed) {
          b.selected = 'owner';
          b.page = 0;
        } else b.page = bounded(b.page, b.copy.pageCount);
        b.dirty = true;
      }
      return b.copy!.pageCount;
    },
    setPublishedPage(id, index) {
      const b = boards.get(id);
      if (!b?.copy) return;
      const page = bounded(index, b.copy.pageCount);
      if (b.selected !== 'owner' || b.page !== page) {
        b.page = page;
        b.selected = 'owner';
        b.dirty = true;
      }
    },
    setVisible(id, visible) {
      const b = boards.get(id);
      if (!b || b.mesh.visible === visible) return;
      b.mesh.visible = visible;
      frame(BRAND_ROOMS[b.frameIndex], b.frameIndex, visible);
    },
    dispose() {
      scene.remove(group);
      for (const b of boards.values()) {
        b.mesh.geometry.dispose();
        b.mesh.material.dispose();
        b.texture.dispose();
      }
      hardware.dispose();
      frameGeo.dispose();
      metal.dispose();
      group.clear();
      boards.clear();
    },
  };
}
