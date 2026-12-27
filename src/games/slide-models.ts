// Everything you can see in Waterslide Whoosh: the girl and her tube, what's on the slide, and the five places it runs through.
import { add, blend, clamp, cross, ease, Mesh, mix, rgb, unit, type Part, type V3 } from './slide-gl';

const { PI, sin, cos, abs } = Math;

// ------------------------------------------------ pictures: signs, arrows, shadows
export const CELL = { left: 6, up: 7, right: 8, go: 9, no: 10, shadow: 11, slash: 12, glow: 13, chevrons: 14, chequers: 15 };
const BADGES = ['#d9f3ff', '#fff3c4', '#dcd9ff', '#e2f8d8', '#ffe3ec', '#d6f5ee'];

/** Four by four pictures, 256 dots each. The first six are the ones on the signs. */
export function drawPictures() {
  const sheet = document.createElement('canvas');
  sheet.width = sheet.height = 1024;
  const c = sheet.getContext('2d')!;
  c.lineCap = c.lineJoin = 'round';
  const cell = (i: number, draw: () => void) => {
    c.save();
    c.beginPath();
    c.rect((i % 4) * 256, Math.floor(i / 4) * 256, 256, 256);
    c.clip();
    c.translate((i % 4) * 256 + 128, Math.floor(i / 4) * 256 + 128);
    draw();
    c.restore();
  };
  const oval = (x: number, y: number, rx: number, ry: number, fill: string, turn = 0) => {
    c.beginPath();
    c.ellipse(x, y, rx, ry, turn, 0, 7);
    c.fillStyle = fill;
    c.fill();
  };
  const line = (d: string, width: number, stroke: string) => {
    c.lineWidth = width;
    c.strokeStyle = stroke;
    c.stroke(new Path2D(d));
  };
  const fill = (d: string, colour: string) => {
    c.fillStyle = colour;
    c.fill(new Path2D(d));
  };
  const badge = (back: string, edge: string) => {
    oval(0, 0, 122, 122, edge);
    oval(0, 0, 106, 106, back);
  };
  const eye = (x: number, y: number, r = 9) => {
    oval(x, y, r, r, '#1b2447');
    oval(x + r * 0.3, y - r * 0.35, r * 0.35, r * 0.35, '#ffffff');
  };
  const smile = (x: number, y: number, r: number) => {
    c.beginPath();
    c.arc(x, y, r, 0.35, PI - 0.35);
    c.lineWidth = 6;
    c.strokeStyle = '#1b2447';
    c.stroke();
  };
  const icons = [
    () => { // fish
      fill('M34 0 C60 -30 84 -44 82 -36 C72 -10 72 10 82 36 C84 44 60 30 34 0Z', '#f26a1b');
      fill('M-20 -40 Q10 -76 30 -34Z M-14 38 Q6 70 24 34Z', '#f26a1b');
      oval(-14, 0, 64, 44, '#ff8a2b');
      line('M-6 -38 Q10 0 -6 38 M22 -28 Q34 0 22 28', 13, '#ffffff');
      eye(-46, -9, 11);
      smile(-62, 6, 15);
    },
    () => { // turtle
      for (const [x, y, a] of [[-52, -42, 0.8], [52, -42, -0.8], [-50, 48, -0.8], [50, 48, 0.8]]) oval(x, y, 18, 34, '#5cb85c', -a);
      oval(0, -72, 25, 27, '#5cb85c');
      eye(-10, -80, 6);
      eye(10, -80, 6);
      oval(0, 6, 60, 64, '#2f7d3b');
      oval(0, 6, 50, 54, '#4aa14f');
      line('M0 -20 L24 -6 L24 20 L0 34 L-24 20 L-24 -6Z M0 -20 V-48 M24 -6 L46 -20 M24 20 L45 32 M0 34 V60 M-24 20 L-45 32 M-24 -6 L-46 -20', 7, '#2f7d3b');
    },
    () => { // star
      c.beginPath();
      for (let i = 0; i < 10; i++) c.lineTo(sin((i * PI) / 5) * (i % 2 ? 38 : 82), -cos((i * PI) / 5) * (i % 2 ? 38 : 82) + 6);
      c.closePath();
      c.fillStyle = c.strokeStyle = '#ffb703';
      c.lineWidth = 18;
      c.stroke();
      c.fill();
      eye(-15, 0, 8);
      eye(15, 0, 8);
      smile(0, 10, 15);
    },
    () => { // crab
      line('M-46 26 L-82 34 M-42 42 L-70 62 M46 26 L82 34 M42 42 L70 62 M-44 2 Q-76 -8 -68 -34 M44 2 Q76 -8 68 -34', 13, '#c62f2f');
      for (const k of [-1, 1]) {
        oval(66 * k, -52, 24, 24, '#e8443a');
        fill(`M${66 * k} -48 L${52 * k} -84 L${80 * k} -84Z`, BADGES[3]);
        line(`M${18 * k} -20 V-42`, 9, '#c62f2f');
        eye(18 * k, -48, 12);
      }
      oval(0, 18, 58, 42, '#e8443a');
      smile(0, 16, 20);
    },
    () => { // whale
      line('M-24 -50 V-66 M-24 -66 Q-28 -88 -48 -84 M-24 -66 Q-20 -88 0 -84', 9, '#38b6e8');
      fill('M52 8 Q58 -28 34 -44 Q62 -52 70 -32 Q80 -54 98 -36 Q92 -8 74 0 Q78 44 30 56 Z', '#2f6fd0');
      oval(-14, 12, 74, 56, '#3f86e8');
      fill('M-84 26 Q-20 44 40 34 Q24 70 -20 69 Q-70 66 -84 26Z', '#e6f3ff');
      eye(-50, 4, 10);
      smile(-58, 18, 13);
    },
    () => { // octopus
      for (const k of [-1, 1]) line(`M${10 * k} 26 Q${8 * k} 66 ${26 * k} 80 M${28 * k} 24 Q${38 * k} 62 ${62 * k} 62 M${42 * k} 12 Q${66 * k} 36 ${86 * k} 20`, 19, '#8e4ec6');
      oval(0, -22, 58, 60, '#a35fe0');
      eye(-20, -16, 13);
      eye(20, -16, 13);
      smile(0, 2, 17);
      oval(-40, 6, 10, 7, '#f08bc4');
      oval(40, 6, 10, 7, '#f08bc4');
    },
  ];
  icons.forEach((draw, i) => cell(i, () => {
    badge(BADGES[i], '#ffffff');
    c.scale(0.92, 0.92);
    draw();
  }));
  const arrow = (turn: number) => {
    c.rotate(turn);
    line('M0 62 V-58 M-50 -8 L0 -60 L50 -8', 34, '#ffffff');
  };
  for (const [i, turn] of [[CELL.left, -PI / 2], [CELL.up, 0], [CELL.right, PI / 2]]) cell(i, () => (badge('#14964a', '#ffffff'), arrow(turn)));
  cell(CELL.go, () => (badge('#14964a', '#ffffff'), arrow(PI)));
  cell(CELL.no, () => (badge('#d6303a', '#ffffff'), line('M-46 -46 L46 46 M46 -46 L-46 46', 32, '#ffffff')));
  cell(CELL.slash, () => {
    c.beginPath();
    c.arc(0, 0, 108, 0, 7);
    c.lineWidth = 24;
    c.strokeStyle = '#d6303a';
    c.stroke();
    line('M-74 -74 L74 74', 24, '#d6303a');
  });
  const soft = (inner: string, outer: string, from = 0) => {
    const g = c.createRadialGradient(0, 0, from, 0, 0, 126);
    g.addColorStop(0, inner);
    g.addColorStop(1, outer);
    c.fillStyle = g;
    c.fillRect(-128, -128, 256, 256);
  };
  cell(CELL.shadow, () => soft('rgba(8,24,60,0.62)', 'rgba(8,24,60,0)', 40));
  cell(CELL.glow, () => soft('rgba(255,255,255,1)', 'rgba(255,255,255,0)'));
  cell(CELL.chevrons, () => {
    c.fillStyle = '#ffcf33';
    c.fillRect(-128, -128, 256, 256);
    for (const y of [-64, 22, 108]) line(`M-90 ${y + 40} L0 ${y - 36} L90 ${y + 40}`, 34, '#f0562b');
  });
  cell(CELL.chequers, () => {
    for (let i = 0; i < 64; i++) {
      c.fillStyle = (i + (i >> 3)) % 2 ? '#ffffff' : '#1c2a55';
      c.fillRect(-128 + (i % 8) * 32, -128 + (i >> 3) * 32, 32, 32);
    }
  });
  return sheet;
}

// ------------------------------------------------ the five places
export interface Place {
  high: string; low: string; haze: string; above: string; below: string; light: string; sun: V3;
  extras: number[]; // clouds, stars, northern lights
  water: string; slide: string[]; rim: string; post: string; tunnel: string; confetti: string[];
  /** Land at this spot: how high above the bottom, how much is water, and its colour. `d` is how far from the slide. */
  land?: (n: (x: number, z: number, size: number) => number, x: number, z: number, d: number) => { h: number; wet: number; paint: V3 };
  props: { name: string; far: [number, number]; size: [number, number]; sea?: boolean }[];
}
export const PLACES: Place[] = [
  {
    high: '#1f86e0', low: '#c9f0ff', haze: '#bfeaff', above: '#b9deff', below: '#d2cfc4', light: '#fff1cf', sun: [0.5, 0.72, 0.42], extras: [0.95, 0, 0, 0],
    water: '#39d0ec', slide: ['#ffd23c', '#ff9f1c'], rim: '#ffffff', post: '#ffffff', tunnel: '#ff7a59', confetti: ['#ffd23c', '#ff5d5d', '#39d0ec', '#ffffff'],
    land(n, x, z, d) {
      const k = n(x, z, 62) + (n(x, z, 21) - 0.5) * 0.25 + ease(90, 240, d) * 0.1;
      const h = Math.max(0, k - 0.56) * 34;
      return { h: Math.min(h, 7 + h * 0.2) * ease(3, 16, d), wet: clamp(0.5 + (0.565 - k) * 9), paint: k < 0.57 ? blend('#1286bd', '#3fd3d6', (k - 0.2) * 2.9) : h < 1.6 ? rgb('#f7dfa0') : blend('#7ec850', '#3f9d45', h / 9) };
    },
    props: [{ name: 'palm', far: [9, 60], size: [1, 1.7] }, { name: 'palm', far: [8, 34], size: [0.9, 1.4] }, { name: 'parasol', far: [8, 26], size: [1, 1.3] }, { name: 'boat', far: [18, 80], size: [1.2, 2.2], sea: true }],
  },
  {
    high: '#2f97e0', low: '#e9f7df', haze: '#d2efd2', above: '#cdeae0', below: '#b4b98f', light: '#fff2cc', sun: [-0.52, 0.66, 0.42], extras: [0.5, 0, 0, 0],
    water: '#34c3f2', slide: ['#b06a2c', '#d2924a'], rim: '#7ed348', post: '#7a4a22', tunnel: '#4f9a3a', confetti: ['#ffcf33', '#ff6f91', '#6bbf3a', '#ffffff'],
    land(n, x, z, d) {
      const river = abs(n(x * 0.2, z, 90) * 60 - 30) - 6;
      const h = (n(x, z, 34) * 7 + ease(26, 110, d) * 26 * n(x, z, 70)) * ease(4, 22, d);
      const wet = clamp(0.5 + (4 - d - river * 0.12) * 0.12);
      return { h: h * (1 - wet), wet, paint: wet > 0.45 ? rgb('#1d8f86') : blend('#8fcf4a', '#2f7d3b', n(x, z, 17) * 0.8 + h * 0.02) };
    },
    props: [{ name: 'jungle', far: [9, 46], size: [1, 1.9] }, { name: 'jungle', far: [12, 70], size: [1.2, 2.2] }, { name: 'fern', far: [6, 24], size: [1.2, 2.2] }, { name: 'temple', far: [22, 55], size: [1.4, 2.4] }],
  },
  {
    high: '#ff9fce', low: '#fff0da', haze: '#ffdfe9', above: '#ffe3f1', below: '#e8c3d2', light: '#fff0d8', sun: [0.44, 0.74, 0.44], extras: [0.9, 0, 0, 0],
    water: '#ff86bd', slide: ['#6fdcc4', '#ffe071'], rim: '#ffffff', post: '#ffffff', tunnel: '#8a5be0', confetti: ['#ff7fb0', '#8fe3d0', '#ffd84d', '#a98bff'],
    land(n, x, z, d) {
      const h = (n(x, z, 40) * 9 + ease(30, 120, d) * 22 * n(x, z, 80)) * ease(5, 24, d);
      const wet = clamp(0.5 + (0.24 - n(x, z, 55)) * 8);
      return { h: h * (1 - wet), wet, paint: wet > 0.45 ? rgb('#7a4326') : blend(['#ffb3d3', '#fff0c4', '#b6ecda', '#d9c6fa'][Math.floor(h / 2.6) % 4], '#ffffff', 0.15) };
    },
    props: [{ name: 'lolly', far: [8, 44], size: [1, 2] }, { name: 'cane', far: [7, 30], size: [1, 1.8] }, { name: 'cone', far: [14, 60], size: [1.4, 2.8] }, { name: 'cupcake', far: [10, 40], size: [1.3, 2.4] }],
  },
  {
    high: '#1b2f73', low: '#b4dcf5', haze: '#b7d8f0', above: '#b8d6fa', below: '#b3bfdc', light: '#ffe9d6', sun: [-0.5, 0.6, 0.46], extras: [0.25, 0.28, 0.55, 0],
    water: '#7fdcff', slide: ['#d5f1ff', '#8ecbf5'], rim: '#ffffff', post: '#8ea6d8', tunnel: '#5f8df0', confetti: ['#ffffff', '#7fdcff', '#ff8fb0', '#ffe27a'],
    land(n, x, z, d) {
      const h = (n(x, z, 42) * 8 + ease(34, 130, d) * 44 * n(x, z, 60) ** 1.4) * ease(5, 24, d);
      const wet = clamp(0.5 + (0.3 - n(x, z, 48)) * 8);
      return { h: h * (1 - wet), wet, paint: wet > 0.45 ? rgb('#6fb9e6') : blend('#ffffff', '#b9d3f2', n(x, z, 14) * 0.7) };
    },
    props: [{ name: 'pine', far: [8, 50], size: [1, 2] }, { name: 'pine', far: [10, 70], size: [1.2, 2.4] }, { name: 'igloo', far: [10, 34], size: [1.4, 2.2] }, { name: 'spire', far: [12, 50], size: [1.2, 2.6] }],
  },
  {
    high: '#0c0b34', low: '#5a2f9a', haze: '#33206f', above: '#b0a4ff', below: '#a878d8', light: '#ffe6f5', sun: [0.46, 0.68, 0.48], extras: [0, 1, 0, 0],
    water: '#5ff0e6', slide: ['#6b48e0', '#3f63f0'], rim: '#ffd95e', post: '#8c7bf0', tunnel: '#e0459b', confetti: ['#ffd95e', '#5ff0e6', '#ff7fd0', '#ffffff'],
    props: [{ name: 'saturn', far: [22, 80], size: [1.5, 5] }, { name: 'isle', far: [9, 50], size: [1, 2.4] }, { name: 'lamp', far: [6, 26], size: [0.7, 1.3] }, { name: 'isle', far: [12, 70], size: [1.4, 3] }],
  },
];

// ------------------------------------------------ building everything
export type Things = Record<string, Part>;

export function buildAll(): { mesh: Mesh; parts: Things } {
  const m = new Mesh();
  const parts: Things = {};
  const make = (name: string, draw: () => void) => {
    m.at();
    const from = m.index.length;
    draw();
    m.at();
    parts[name] = { from, count: m.index.length - from };
  };
  const stripes = (n: number, a: string, b: string) => (u: number) => (Math.floor(u * n) % 2 ? a : b);
  const eyes = (x: number, y: number, z: number, r: number) => {
    for (const k of [-1, 1]) {
      m.ball(x * k, y, z, r, r * 1.15, r * 0.6, '#1b2447', 0.45, 10);
      m.ball(x * k + r * 0.3, y + r * 0.45, z + r * 0.5, r * 0.3, r * 0.3, r * 0.2, '#ffffff', 0.9, 6);
    }
  };

  // ---- the girl, sitting in her tube and facing forwards (which is -z)
  make('tube', () => {
    m.ring(0, 0.28, 0, 0.63, 0.27, (a) => (Math.floor(a * 10 + 0.5) % 2 ? '#ff4f8b' : '#ffffff'), 0.45, 60, 14);
    m.ring(0, 0.3, 0, 0.62, 0.283, '#ffd23c', 0.45, 40, 3);
  });
  const skin = '#f6c9a8';
  make('body', () => {
    m.ball(0, 0.36, 0.1, 0.25, 0.17, 0.26, '#0f8a9c', 0.15); // shorts
    m.rod([[0, 0.36, 0.13], [0, 0.6, 0.17], [0, 0.82, 0.16]], (t) => mix(0.21, 0.155, t), (_, b) => (b > 0.44 && b < 0.52 ? '#ffd23c' : '#17b3c1'), 0.2, 14);
    m.ball(0, 0.83, 0.15, 0.2, 0.09, 0.12, '#17b3c1', 0.2);
    m.rod([[0, 0.84, 0.15], [0, 0.98, 0.13]], 0.07, skin, 0.1);
  });
  make('head', () => {
    // Its middle is at 0, 0, 0, so it can turn
    m.ball(0, 0, 0, 0.245, 0.255, 0.24, skin, 0.1, 20);
    m.ball(0, -0.1, -0.1, 0.17, 0.13, 0.14, skin, 0.1);
    for (const k of [-1, 1]) {
      m.ball(k * 0.24, -0.02, 0.01, 0.035, 0.055, 0.04, skin, 0.1, 8);
      m.ball(k * 0.092, 0.005, -0.222, 0.043, 0.056, 0.022, '#ffffff', 0.4, 10);
      m.ball(k * 0.088, 0.0, -0.236, 0.03, 0.042, 0.016, '#2f6fae', 0.4, 10);
      m.ball(k * 0.088, 0.0, -0.246, 0.017, 0.026, 0.01, '#14203f', 0.4, 8);
      m.ball(k * 0.088 - 0.01, 0.016, -0.255, 0.009, 0.011, 0.005, '#ffffff', 1, 6);
      m.rod([[k * 0.055, 0.1, -0.226], [k * 0.095, 0.107, -0.217], [k * 0.135, 0.092, -0.2]], 0.0075, '#b98a3a', 0.1, 6);
      m.ball(k * 0.145, -0.07, -0.19, 0.036, 0.024, 0.02, '#f59a92', 0.05, 8);
    }
    m.ball(0, -0.045, -0.247, 0.02, 0.018, 0.02, '#eeb08f', 0.2, 8);
    m.sheet((a, b) => {
      const x = (a - 0.5) * 0.15;
      return [x, -0.095 - (0.03 * b + 0.0) * (1 - (x / 0.075) ** 2) - 0.02 * (1 - (x / 0.075) ** 2), -0.246 + abs(x) * 0.16];
    }, 10, 3, (_, b) => (b < 0.4 ? '#ffffff' : '#c23b45'), 0.3);
    // Hair over the top, with a parting and gentle ridges
    m.sheet((a, b) => {
      const round = (a - 0.5) * 2 * PI; // 0 is the back
      const front = ease(1.7, 3.0, abs(round));
      const down = clamp(b) * mix(2.25, 1.02, front);
      const r = 1.1 + 0.022 * sin(round * 13) * sin(down) - 0.05 * Math.exp(-((round / 0.2) ** 2) - down * 0.7) + 0.02 * front;
      return [0.245 * r * sin(down) * sin(round), 0.252 * r * cos(down) + 0.006, 0.243 * r * sin(down) * cos(round) + 0.004];
    }, 52, 14, (a, b) => blend('#c98f35', '#ffe08c', 0.45 + 0.3 * sin((a - 0.5) * 82) + 0.35 * Math.exp(-(((b - 0.42) / 0.12) ** 2))), 0.3);
    // A flower tucked in at one side
    for (let i = 0; i < 5; i++) m.ball(0.225 + 0.02 * cos(i * 1.257), 0.12 + 0.05 * sin(i * 1.257), -0.075 + 0.05 * cos(i * 1.257), 0.03, 0.036, 0.036, '#ff5d7e', 0.2, 8);
    m.ball(0.25, 0.12, -0.075, 0.022, 0.026, 0.026, '#ffd23c', 0.2, 8);
  });

  // ---- things to dodge. They look back up the slide, at her
  make('0a', () => { // rubber duck
    m.ball(0, 0.42, 0, 0.62, 0.42, 0.7, '#ffd21f', 0.4, 20);
    m.ball(0, 0.55, -0.62, 0.22, 0.26, 0.24, '#ffd21f', 0.4);
    m.ball(0, 1.02, 0.18, 0.37, 0.36, 0.36, '#ffd21f', 0.4, 18);
    m.ball(0, 0.95, 0.56, 0.19, 0.065, 0.17, '#ff7a1a', 0.4);
    for (const k of [-1, 1]) m.ball(0.55 * k, 0.5, -0.1, 0.14, 0.24, 0.42, '#ffbf0f', 0.4);
    eyes(0.16, 1.13, 0.47, 0.065);
  });
  make('0b', () => { // buoy
    m.ring(0, 0.2, 0, 0.55, 0.2, '#ffffff', 0.35);
    m.spin(0, 0.2, 0, [[0.52, 0], [0.42, 0.3], [0.34, 0.55], [0.25, 0.85], [0.16, 1.1], [0, 1.12]], (_, b) => ['#e8323c', '#ffffff', '#e8323c', '#ffffff', '#e8323c', '#e8323c'][Math.round(b * 5)], 0.35, 20);
    m.ball(0, 1.42, 0, 0.15, 0.15, 0.15, '#ffe27a', 0.9);
  });
  make('0c', () => { // sandcastle
    m.brick(0, 0.3, 0, 1.25, 0.62, 0.95, '#eec877', 0.05);
    for (const [x, z, h] of [[-0.48, 0.3, 0.95], [0.48, 0.3, 0.95], [0, -0.1, 1.25]]) {
      m.spin(x, 0, z, [[0.24, 0], [0.22, h - 0.12], [0.27, h - 0.1], [0.27, h], [0, h]], '#f5d48a', 0.05, 12);
      for (let i = 0; i < 5; i++) m.brick(x + 0.2 * sin(i * 1.257), h + 0.04, z + 0.2 * cos(i * 1.257), 0.11, 0.13, 0.11, '#f5d48a', 0.05);
    }
    m.rod([[0, 1.25, -0.1], [0, 1.75, -0.1]], 0.02, '#ffffff');
    m.sheet((a, b) => [0.02 + a * 0.32, 1.72 - b * 0.22 * (1 - a) - a * 0.11, -0.1 + 0.03 * sin(a * 6)], 6, 2, '#ff4f5e');
    m.brick(0, 0.24, 0.47, 0.26, 0.38, 0.06, '#8a5a2b', 0.05, 0.5);
  });
  const roller = (paint: (a: number, b: number) => string | V3, finish: number) => m.ball(0, 0, 0, 0.66, 0.66, 0.66, paint, finish, 30);
  make('0r', () => {
    roller((a, b) => (b < 0.09 || b > 0.91 ? '#ffffff' : ['#ff4f5e', '#ffffff', '#2fa8f0', '#ffffff', '#ffd23c', '#ffffff'][Math.floor(a * 6 + 1e-4) % 6]), 0.4);
  });
  make('1a', () => { // crocodile, just peeping out
    m.ball(0, 0.22, -0.35, 0.5, 0.36, 0.75, '#4f9a3a', 0.25, 18);
    m.ball(0, 0.3, 0.42, 0.36, 0.17, 0.52, '#5fae45', 0.25, 16);
    m.ball(0, 0.12, 0.4, 0.34, 0.1, 0.5, '#c9dd86', 0.2, 14);
    for (const k of [-1, 1]) {
      m.ball(0.22 * k, 0.6, 0.02, 0.16, 0.18, 0.16, '#5fae45', 0.25);
      m.ball(0.22 * k, 0.64, 0.12, 0.1, 0.12, 0.09, '#fff7d1', 0.4, 10);
      m.ball(0.22 * k, 0.64, 0.2, 0.04, 0.09, 0.03, '#1b2447', 0.4, 8);
      m.ball(0.12 * k, 0.45, 0.82, 0.07, 0.06, 0.07, '#4f9a3a', 0.2, 8);
      for (let i = 0; i < 4; i++) m.spin(k * (0.33 - i * 0.02), 0.27, 0.2 + i * 0.17, [[0, -0.12], [0.045, 0]], '#ffffff', 0.3, 6);
    }
    for (let i = 0; i < 4; i++) m.spin(0, 0.5 - i * 0.05, -0.3 - i * 0.2, [[0.12, 0], [0, 0.26]], '#357a2c', 0.2, 6);
  });
  make('1b', () => { // carved stone face
    m.brick(0, 0.62, 0, 1.15, 1.25, 0.8, (_, b) => blend('#9aa58c', '#6f8f56', 1 - b * 1.6), 0.08, 0.3);
    m.brick(0, 0.98, 0.38, 1.0, 0.14, 0.2, '#7d8a72', 0.08);
    m.brick(0, 0.68, 0.42, 0.2, 0.42, 0.24, '#8b9780', 0.08);
    m.brick(0, 0.3, 0.4, 0.6, 0.13, 0.1, '#3b4636', 0.02);
    for (const k of [-1, 1]) m.ball(0.29 * k, 0.8, 0.4, 0.13, 0.09, 0.06, '#ffd84d', 0.85, 10);
    m.ball(0.1, 1.24, 0, 0.56, 0.12, 0.42, '#6bbf3a', 0.05);
  });
  make('1c', () => { // bunch of bananas on a stump
    m.spin(0, 0, 0, [[0.62, 0], [0.5, 0.25], [0.47, 0.55], [0, 0.56]], (a, b) => (b > 0.7 ? '#e8bf7d' : stripes(14, '#7a4a22', '#8f5a2c')(a)), 0.08, 28);
    for (let i = 0; i < 6; i++) {
      const a = (i / 6) * 2 * PI;
      m.rod([[0.1 * sin(a), 0.62, 0.1 * cos(a)], [0.42 * sin(a), 0.78, 0.42 * cos(a)], [0.46 * sin(a), 1.12, 0.46 * cos(a)], [0.18 * sin(a), 1.36, 0.18 * cos(a)]], (t) => 0.11 * sin(0.35 + t * 2.4), '#ffd52e', 0.3);
    }
    m.ball(0, 1.36, 0, 0.13, 0.1, 0.13, '#7a5a1e', 0.1);
  });
  make('1r', () => {
    roller((a, b) => blend('#8a8f86', '#6bbf3a', ease(0.1, 0.5, sin(a * 25 + b * 9) * sin(b * 17 + a * 6))), 0.08);
    for (let i = 0; i < 9; i++) m.ball(0.58 * sin(i * 2.4) * sin(0.4 + i * 0.3), 0.58 * cos(0.4 + i * 0.3), 0.58 * cos(i * 2.4) * sin(0.4 + i * 0.3), 0.18, 0.18, 0.18, i % 3 ? '#787d75' : '#5fae35', 0.05, 8);
  });
  make('2a', () => { // gumdrop with a face
    m.sheet((a, b) => {
      const r = b > 0.999 ? 0 : 0.66 * Math.sqrt(1 - Math.max(0, (b - 0.2) / 0.8) ** 2.4) * (b < 0.2 ? 0.9 + b * 0.5 : 1);
      return [r * sin(a * 2 * PI), b * 1.25, r * cos(a * 2 * PI)];
    }, 24, 14, (a, b) => blend('#a34be0', '#d48bff', sin(a * 97) * sin(b * 71) > 0.55 ? 1 : b * 0.35), 0.35);
    eyes(0.19, 0.68, 0.6, 0.08);
    m.rod([[-0.13, 0.47, 0.63], [0, 0.41, 0.66], [0.13, 0.47, 0.63]], 0.025, '#4a1a70', 0.2, 6);
  });
  make('2b', () => { // doughnut standing up
    m.at(0, 0.7, 0, PI / 2, 0, 0);
    m.ring(0, 0, 0, 0.44, 0.27, '#dfa055', 0.1, 32, 12);
    m.ring(0, 0.035, 0, 0.44, 0.272, (_, b) => (b > 0.02 && b < 0.48 ? '#ff6fae' : '#dfa055'), 0.4, 32, 14);
    for (let i = 0; i < 26; i++) {
      const a = i * 2.4;
      const r = 0.44 + 0.15 * sin(i * 1.9);
      m.ball(r * sin(a), 0.3 - 0.35 * (r - 0.44) ** 2 * 8, r * cos(a), 0.045, 0.022, 0.022, ['#ffffff', '#ffe14d', '#59d0ff', '#8fe36b'][i % 4], 0.3, 6);
    }
  });
  make('2c', () => { // ice cream that landed upside down
    m.ball(0, 0.32, 0, 0.66, 0.4, 0.62, '#ffd9e6', 0.3, 20);
    m.ball(0.2, 0.16, 0.2, 0.62, 0.18, 0.55, '#ffd9e6', 0.3);
    m.ball(0.04, 0.6, 0, 0.5, 0.42, 0.5, '#fff3cf', 0.3, 18);
    m.at(0.05, 0.86, 0, 0, 0, -0.16);
    m.spin(0, 0, 0, [[0.4, 0], [0.42, 0.08], [0.36, 0.14], [0, 0.85]], (a, b) => (Math.floor(a * 14 + b * 5) % 2 !== Math.floor(a * 14 - b * 5 + 20) % 2 ? '#d99343' : '#edb163'), 0.1, 28);
  });
  make('2r', () => {
    roller((a, b) => ['#ff5d8f', '#ffffff', '#59d0ff', '#ffffff', '#ffe14d', '#ffffff', '#8fe36b', '#ffffff'][Math.floor((a + b * 0.8) * 8 + 8) % 8], 0.45);
  });
  make('3a', () => { // ice blocks
    m.at(-0.12, 0.45, 0, 0, 0.25).brick(0, 0, 0, 0.92, 0.9, 0.85, (_, b) => blend('#e2f8ff', '#69bdf0', b), 0.48, 0.2);
    m.at(0.42, 0.3, 0.28, 0, -0.5).brick(0, 0, 0, 0.55, 0.6, 0.55, (_, b) => blend('#e2f8ff', '#69bdf0', b), 0.48, 0.2);
    m.at(-0.05, 1.08, -0.05, 0.1, 0.8, 0.1).brick(0, 0, 0, 0.52, 0.48, 0.5, (_, b) => blend('#ffffff', '#8bd0f7', b), 0.48, 0.2);
  });
  make('3b', () => { // penguin on a float
    m.ring(0, 0.14, 0, 0.5, 0.16, stripes(8, '#ff5d5d', '#ffffff'), 0.35, 32);
    m.ball(0, 0.68, 0, 0.42, 0.6, 0.4, '#26305c', 0.25, 20);
    m.ball(0, 0.62, 0.12, 0.34, 0.5, 0.32, '#ffffff', 0.2, 18);
    m.ball(0, 1.18, 0.02, 0.32, 0.3, 0.3, '#26305c', 0.25, 18);
    for (const k of [-1, 1]) {
      m.ball(0.11 * k, 1.17, 0.18, 0.15, 0.17, 0.14, '#ffffff', 0.2);
      m.at(0.42 * k, 0.75, 0.02, 0, 0, 0.45 * k).ball(0, 0, 0, 0.08, 0.32, 0.17, '#26305c', 0.25).at();
      m.ball(0.16 * k, 0.12, 0.4, 0.14, 0.06, 0.18, '#ff9a2b', 0.2, 8);
    }
    m.ball(0, 1.09, 0.36, 0.08, 0.055, 0.12, '#ff9a2b', 0.3, 10);
    eyes(0.12, 1.2, 0.31, 0.045);
    m.ring(0, 0.94, 0.02, 0.27, 0.07, '#ff5d5d', 0.05, 20, 8);
  });
  make('3c', () => { // snowman
    m.ball(0, 0.4, 0, 0.58, 0.48, 0.56, '#ffffff', 0.05, 20);
    m.ball(0, 0.98, 0, 0.4, 0.37, 0.39, '#ffffff', 0.05, 18);
    m.ring(0, 0.76, 0, 0.3, 0.075, '#25a56a', 0.05, 20, 8);
    m.rod([[0, 0.97, 0.36], [0, 0.95, 0.66]], (t) => 0.06 * (1 - t * 0.8), '#ff8a2b', 0.1, 8);
    eyes(0.14, 1.07, 0.35, 0.05);
    for (const y of [0.42, 0.6]) m.ball(0, y, 0.55 - (y - 0.4) * 0.3, 0.05, 0.05, 0.04, '#26305c', 0.3, 8);
    m.spin(0, 1.28, 0, [[0.34, 0], [0.34, 0.05], [0.22, 0.06], [0.22, 0.32], [0, 0.32]], (_, b) => (b > 0.3 && b < 0.6 ? '#e8323c' : '#26305c'), 0.2, 18);
  });
  make('3r', () => {
    roller((a, b) => blend('#ffffff', '#cfe3fa', 0.5 + 0.5 * sin(a * 31 + b * 12) * sin(b * 23)), 0.05);
  });
  const crystal = (x: number, z: number, h: number, r: number, lean: number, turn: number, a: string, b: string) => m.at(x, 0, z, lean, turn, lean).spin(0, -0.1, 0, [[r * 0.8, 0], [r, h * 0.25], [r * 0.85, h * 0.72], [0, h]], (u, v) => blend(a, b, v * 0.7 + (Math.floor(u * 6) % 2) * 0.35), 0.47, 6).at();
  make('4a', () => { // crystals
    crystal(0, 0, 1.6, 0.34, 0.05, 0.3, '#ff5fc4', '#ffd0f2');
    crystal(-0.4, 0.12, 1.05, 0.25, 0.28, 0.2, '#6a7bff', '#c9e0ff');
    crystal(0.42, 0.1, 1.15, 0.26, -0.26, -0.3, '#3fd9e0', '#d3fff6');
    crystal(0.1, 0.42, 0.7, 0.2, 0.2, 1.2, '#ff9f5f', '#ffe6b0');
  });
  make('4b', () => { // little visitor in a flying saucer
    m.spin(0, 0.32, 0, [[0, -0.22], [0.4, -0.14], [0.74, 0.02], [0.4, 0.2], [0, 0.22]], (_, b) => (b > 0.5 ? '#aab8f5' : '#7384d8'), 0.45, 28);
    for (let i = 0; i < 8; i++) m.ball(0.62 * sin((i * PI) / 4), 0.37, 0.62 * cos((i * PI) / 4), 0.07, 0.06, 0.07, i % 2 ? '#ffe14d' : '#5ff0e6', 0.95, 8);
    m.ball(0, 0.78, 0, 0.36, 0.42, 0.33, '#7fe36b', 0.3, 18);
    for (const k of [-1, 1]) {
      m.rod([[0.14 * k, 1.12, 0], [0.22 * k, 1.34, 0]], 0.025, '#7fe36b', 0.2, 6);
      m.ball(0.23 * k, 1.4, 0, 0.07, 0.07, 0.07, '#ffe14d', 0.9, 8);
    }
    eyes(0.14, 0.88, 0.3, 0.08);
    m.rod([[-0.1, 0.68, 0.3], [0, 0.63, 0.32], [0.1, 0.68, 0.3]], 0.02, '#1b5a2a', 0.2, 6);
  });
  make('4c', () => { // rocket standing on its fins
    m.spin(0, 0.22, 0, [[0.2, 0], [0.34, 0.2], [0.37, 0.55], [0.3, 0.9], [0.16, 1.2], [0, 1.36]], (_, b) => (b > 0.75 || b < 0.15 ? '#ff5d5d' : '#f3f5ff'), 0.4, 22);
    m.at(0, 0.88, 0.32, PI / 2).ring(0, 0, 0, 0.14, 0.04, '#ffd95e', 0.4, 18, 8).at();
    m.ball(0, 0.88, 0.3, 0.13, 0.13, 0.05, '#59d0ff', 0.45, 12);
    for (let i = 0; i < 3; i++) m.at(0, 0, 0, 0, (i * 2 * PI) / 3).brick(0, 0.3, -0.42, 0.09, 0.6, 0.4, '#ff5d5d', 0.4, 0.45).at();
  });
  make('4r', () => {
    roller((a, b) => ['#ffb45f', '#ffd68f', '#f0894f', '#ffc97a', '#ffb45f', '#e97a55', '#ffd68f'][Math.floor(clamp(b + 0.02 * sin(a * 12)) * 6.99)], 0.2);
    m.at(0, 0, 0, 0.35, 0, 0.35).sheet((a, b) => [mix(0.76, 1.02, b) * sin(a * 2 * PI), 0, mix(0.76, 1.02, b) * cos(a * 2 * PI)], 36, 2, '#c9b6ff', 0.3).at();
  });

  // ---- things to collect, and the ramp
  make('shell', () => {
    for (const k of [-1, 1])
      m.sheet((a, b) => {
        const t = (a - 0.5) * 2.5;
        const r = 0.36 * b * (1 + 0.05 * abs(sin(t * 7)));
        return [r * sin(t), -0.16 + r * cos(t), k * (0.02 + 0.09 * sin(b * PI * 0.9) + 0.02 * cos(t * 14) * b)];
      }, 28, 6, (a, b) => blend('#ff9a3c', '#ffe27a', 0.5 + 0.5 * cos((a - 0.5) * 35) - 0.3 + b * 0.35), 0.45);
    m.ball(0, -0.17, 0, 0.12, 0.06, 0.08, '#ff9a3c', 0.4, 8);
  });
  make('ramp', () => {
    m.sheet((a, b) => [(a - 0.5) * 1.35, 0.08 + 0.72 * b * b, 1 - b * 2.1], 1, 10, '#ffcf33', 0.3);
    for (const k of [-1, 1]) m.rod([[0.68 * k, 0.08, 1], [0.68 * k, 0.24, -0.05], [0.68 * k, 0.78, -1.1]], 0.11, '#2fa8f0', 0.4);
    m.sheet((a, b) => [(a - 0.5) * 1.3, b * 0.8, -1.08], 1, 1, '#2583c4', 0.2);
  });
  make('chevrons', () => {
    const [u, v] = [(CELL.chevrons % 4) / 4, Math.floor(CELL.chevrons / 4) / 4];
    m.sheet((a, b) => [(a - 0.5) * 1.12, 0.1 + 0.72 * b * b, 1 - b * 2.1], 1, 10, '#ffffff', 0, (a, b) => [u + (0.02 + a * 0.96) / 4, v + (0.98 - b * 0.96) / 4]);
  });
  make('ball', () => m.ball(0, 0, 0, 1, 1, 1, '#c9f4ff', 0.4, 28));
  make('magnet', () => {
    m.rod([[-0.24, 0.42, 0], [-0.26, 0.05, 0], [0, -0.22, 0], [0.26, 0.05, 0], [0.24, 0.42, 0]], 0.105, (_, b) => (b < 0.24 || b > 0.76 ? '#ffffff' : '#f0323f'), 0.45, 10, 20);
  });

  // ---- signs and tunnels
  make('sign', () => {
    for (const k of [-1, 1]) m.rod([[2.75 * k, 0.6, 0], [2.75 * k, 4.6, 0]], 0.12, '#ffffff', 0.3);
    m.rod([[-2.95, 4.5, 0], [2.95, 4.5, 0]], 0.1, '#ffffff', 0.3);
    m.at(0, 3.9, 0, PI / 2).spin(0, -0.1, 0, [[0, 0], [1.24, 0], [1.24, 0.16], [0, 0.16]], '#ffc83d', 0.3, 32).at();
  });
  make('mouth', () => {
    m.at(0, 0, 0, PI / 2);
    m.ring(0, 0, 0, 1.42, 0.24, '#ffffff', 0.4, 36, 10);
    m.at(0, 2.12, 0.18, PI / 2).spin(0, -0.1, 0, [[0, 0], [0.92, 0], [0.92, 0.16], [0, 0.16]], '#ffc83d', 0.3, 28).at();
  });
  make('falls', () => m.sheet((a, b) => {
    const r = Math.sqrt(b) * 1.36;
    return [r * sin(a * 2 * PI), r * cos(a * 2 * PI), 0.05];
  }, 32, 4, '#ffffff', 0, (a, b) => [0.5 + 0.5 * Math.sqrt(b) * sin(a * 2 * PI), 0.5 - 0.5 * Math.sqrt(b) * cos(a * 2 * PI)]));
  make('bumper', () => {
    m.ball(0, 0.8, 0.1, 1.0, 1.1, 0.7, stripes(8, '#ff5d5d', '#ffffff'), 0.4, 32);
  });
  // The way in and out of a clear tube. The slide is a circle 2.44 across the middle
  PLACES.forEach((p, i) => make('hoop' + i, () => m.at(0, 2.44, 0, PI / 2).ring(0, 0, 0, 2.62, 0.24, stripes(20, p.confetti[0], p.confetti[1]), 0.4, 60, 12)));
  const wall = (n: number, draw: () => void) => make('wall' + n, draw);
  wall(0, () => {
    m.brick(0, 2.2, -0.9, 13, 5.6, 1.4, '#f2cd80', 0.05, 0.1);
    for (const x of [-6.2, 6.2]) {
      m.spin(x, -2, -0.9, [[1.5, 0], [1.25, 6.8], [1.55, 7], [1.55, 7.6], [0, 7.6]], '#f7d995', 0.05, 20);
      m.spin(x, 5.6, -0.9, [[1.3, 0], [0, 2]], '#ff7a59', 0.2, 20);
    }
    for (let i = 0; i < 9; i++) m.brick(-4.8 + i * 1.2, 5.2, -0.9, 0.7, 0.8, 1.4, '#f7d995', 0.05);
  });
  wall(1, () => {
    m.brick(0, 2, -0.9, 13.6, 6, 1.5, (a, b) => blend('#7f8d6c', '#5d7a45', sin(a * 60) * sin(b * 30) * 0.5 + 0.4), 0.05, 0.14);
    m.brick(0, 5.3, -0.9, 9.5, 1, 1.7, '#8b9780', 0.05, 0.14);
    m.brick(0, 6.1, -0.9, 5.5, 0.9, 1.7, '#98a58b', 0.05, 0.14);
    for (let i = 0; i < 12; i++) m.ball(-6 + i * 1.1, 4.8 + sin(i * 2.1) * 0.5, -0.4, 0.8, 0.45, 0.6, i % 2 ? '#5fae35' : '#7cc843', 0.05, 10);
    for (let i = 0; i < 7; i++) m.rod([[-5.7 + i * 1.9, 4.8, 0], [-5.6 + i * 1.9, 3.9, 0.15], [-5.8 + i * 1.9, 3.5 - (i % 3) * 0.5, 0.05]], 0.06, '#4f9a3a', 0.05, 6);
  });
  wall(2, () => {
    m.brick(0, 2, -0.9, 13, 5.6, 1.4, '#c98547', 0.08, 0.12);
    for (let i = 0; i < 13; i++) m.ball(-6 + i, 4.75, -0.5, 0.62, 0.42, 0.7, '#ffffff', 0.25, 12);
    for (let i = 0; i < 9; i++) m.ball(-5.6 + i * 1.4, 5.4, -0.8, 0.36, 0.42, 0.36, ['#ff5d8f', '#59d0ff', '#ffe14d', '#8fe36b', '#a98bff'][i % 5], 0.4, 12);
    for (const k of [-1, 1]) m.rod([[6.7 * k, -2, -0.4], [6.7 * k, 5.6, -0.4], [6 * k, 6.7, -0.4], [5.2 * k, 5.9, -0.4]], 0.34, (_, b) => (Math.floor(b * 26) % 2 ? '#ffffff' : '#f0323f'), 0.4, 10, 26);
  });
  wall(3, () => {
    m.brick(0, 2, -0.9, 13, 5.4, 1.4, (_, b) => blend('#ffffff', '#7fc4f0', b), 0.4, 0.12);
    for (let i = 0; i < 11; i++) m.at(-6 + i * 1.2, 4.3, -0.8, 0, i, sin(i * 5) * 0.2).spin(0, 0, 0, [[0.6, 0], [0.5, 0.6], [0, 1.6 + (i % 3) * 0.8]], (_, b) => blend('#8bd0f7', '#ffffff', b), 0.48, 6).at();
  });
  wall(4, () => {
    m.brick(0, 2, -0.9, 13, 5.6, 1.4, (a, b) => blend('#4b2f9e', '#2f2273', sin(a * 40) * sin(b * 22) * 0.5 + 0.5), 0.2, 0.16);
    for (let i = 0; i < 9; i++) m.at(-5.6 + i * 1.4, 4.4, -0.8, 0, i, (i - 4) * -0.09).spin(0, 0, 0, [[0.36, 0], [0.42, 0.6], [0, 1.9 + (i % 2) * 0.6]], (_, b) => blend(['#ff5fc4', '#5ff0e6', '#ffd95e'][i % 3], '#ffffff', b * 0.8), 0.75, 6).at();
  });

  // ---- the top and the bottom of the slide
  make('deck', () => {
    m.brick(0, -0.35, 3.4, 8, 0.5, 7, '#f6e3bd', 0.1, 0.12);
    for (const k of [-1, 1]) {
      m.rod([[2.7 * k, 0, 0.2], [2.7 * k, 4.4, 0.2]], 0.16, '#ff5d5d', 0.35);
      m.rod([[3.7 * k, -10, 6.4], [3.7 * k, 2.2, 6.4]], 0.16, '#ffffff', 0.3);
      m.rod([[3.7 * k, -10, 0.6], [3.7 * k, 1.2, 0.6]], 0.16, '#ffffff', 0.3);
      m.rod([[3.7 * k, 1, 0.6], [3.7 * k, 1, 6.4]], 0.08, '#2fa8f0', 0.3);
    }
    m.rod([[-3.7, 1, 6.4], [3.7, 1, 6.4]], 0.08, '#2fa8f0', 0.3);
    m.rod([[-2.7, 4.4, 0.2], [2.7, 4.4, 0.2]], 0.16, '#ff5d5d', 0.35);
    for (let i = 0; i < 9; i++) m.sheet((a, b) => [-2.4 + i * 0.6 + (a - 0.5) * 0.5 * (1 - b), 4.25 - b * 0.55, 0.2], 1, 4, ['#ffd23c', '#2fa8f0', '#8fe36b', '#ff7fb0'][i % 4], 0.1);
  });
  make('finish', () => {
    for (const k of [-1, 1]) {
      m.rod([[3.1 * k, -1, 0], [3.1 * k, 4.7, 0]], 0.2, (_, b) => (Math.floor(b * 14) % 2 ? '#ffffff' : '#ff4f8b'), 0.35, 12, 28);
      m.ball(3.1 * k, 5.1, 0, 0.36, 0.36, 0.36, '#ffd23c', 0.45);
    }
  });
  make('banner', () => {
    const [u, v] = [(CELL.chequers % 4) / 4, Math.floor(CELL.chequers / 4) / 4];
    m.sheet((a, b) => [(a - 0.5) * 6.2, 4.9 - b * 1.1 - 0.25 * sin(a * PI), 0], 12, 1, '#ffffff', 0, (a, b) => [u + (0.004 + ((a * 3) % 1.0001) * 0.992) / 4, v + (0.004 + b * 0.496) / 4]);
  });
  make('pool', () => {
    m.ring(0, -0.25, 0, 13, 0.55, stripes(28, '#ffffff', '#ff4f8b'), 0.4, 84, 10);
    m.spin(0, -0.5, 0, [[13.3, 0], [13.6, -6]], '#ffffff', 0.2, 48);
    for (let i = 0; i < 6; i++) {
      const a = 0.7 + i * 0.98;
      m.ring(sin(a) * 9, -0.45, cos(a) * 9, 0.6, 0.22, ['#ffd23c', '#59d0ff', '#8fe36b'][i % 3], 0.4, 20, 8);
    }
  });
  make('pad', () => { // a shadow, curved to hug the slide
    const [u, v] = [(CELL.shadow % 4) / 4, Math.floor(CELL.shadow / 4) / 4];
    m.sheet((a, b) => [a - 0.5, (a - 0.5) ** 2, b - 0.5], 10, 1, '#ffffff', 0, (a, b) => [u + (0.004 + a * 0.992) / 4, v + (0.004 + b * 0.992) / 4]);
  });
  make('halo', () => m.card(0, 0, 0, 1, 1, CELL.glow));
  for (let i = 0; i < 16; i++) make('card' + i, () => m.card(0, 0, 0, 1, 1, i));

  // ---- scenery
  make('palm', () => {
    m.rod([[0, -0.5, 0], [0.25, 2, 0], [0.9, 4.2, 0.1]], (t) => 0.24 - 0.09 * t, (_, b) => (Math.floor(b * 24) % 2 ? '#a9743f' : '#8f5e30'), 0.05, 8, 14);
    for (let i = 0; i < 8; i++) {
      const a = (i / 8) * 2 * PI;
      m.sheet((u, v) => {
        const w = 0.42 * sin(clamp(v * 1.02 + 0.03) * PI) ** 0.6 * (u - 0.5) * 2;
        const r = 2.3 * v;
        return [0.9 + sin(a) * r + cos(a) * w, 4.25 + 0.75 * sin(v * 2.2) - 1.7 * v * v - abs(w) * 0.5, 0.1 + cos(a) * r - sin(a) * w];
      }, 4, 8, (u, v) => blend('#3f9d45', '#8fd14f', v * 0.6 + abs(u - 0.5)), 0.15);
    }
    for (let i = 0; i < 3; i++) m.ball(0.9 + 0.22 * sin(i * 2.1), 4.05, 0.1 + 0.22 * cos(i * 2.1), 0.17, 0.17, 0.17, '#7a4a22', 0.1, 8);
  });
  make('parasol', () => {
    m.rod([[0, -0.3, 0], [0, 2.7, 0]], 0.05, '#ffffff', 0.2, 6);
    m.spin(0, 2.1, 0, [[1.6, 0], [1.25, 0.38], [0.7, 0.62], [0, 0.72]], stripes(12, '#ff5d5d', '#ffffff'), 0.2, 24);
    m.brick(1.7, 0.06, 0.6, 0.9, 0.06, 1.9, '#59d0ff', 0.05, 0.12);
  });
  make('boat', () => {
    m.sheet((a, b) => {
      const w = sin(clamp(b) * PI) ** 0.6 * 0.9;
      const u = (a - 0.5) * 2;
      return [u * w, 0.75 - 0.75 * (1 - u * u) + 0.25 * (2 * b - 1) ** 2, (b - 0.5) * 4.4];
    }, 8, 14, '#ffffff', 0.35);
    m.sheet((a, b) => [(a - 0.5) * 2 * sin(clamp(b) * PI) ** 0.6 * 0.88, 0.62, (b - 0.5) * 4.2], 4, 12, '#d9a066', 0.1);
    m.rod([[0, 0.4, -0.2], [0, 4.6, -0.2]], 0.06, '#c98f52', 0.1, 6);
    m.sheet((a, b) => [0.35 * sin(a * PI) * (1 - b), 0.95 + b * 3.4, -0.1 + a * 1.9 * (1 - b)], 8, 8, (_, b) => (b > 0.3 && b < 0.5 ? '#ff5d5d' : '#ffffff'), 0.1);
    m.sheet((a, b) => [0.25 * sin(a * PI) * (1 - b), 0.95 + b * 2.9, -0.32 - a * 1.4 * (1 - b)], 6, 6, '#ffd23c', 0.1);
  });
  make('jungle', () => {
    m.rod([[0, -1, 0], [0.1, 2.5, 0], [0, 5, 0]], (t) => 0.42 - 0.2 * t, '#7a4a22', 0.05, 9);
    for (const [x, y, z, r, c] of [[0, 5.6, 0, 1.9, 0], [1.3, 4.7, 0.4, 1.3, 1], [-1.3, 4.9, -0.3, 1.4, 1], [0.2, 4.6, 1.2, 1.2, 0], [-0.2, 6.6, -0.2, 1.3, 2]]) m.ball(x, y, z, r, r * 0.72, r, (a, b) => blend(['#3f9d45', '#2f8040', '#6bbf3a'][c], '#a5dc5a', 0.35 * (1 - b) + 0.18 * sin(a * 40) * sin(b * 25)), 0.08, 14);
    for (let i = 0; i < 4; i++) m.rod([[sin(i * 1.7) * 1.6, 4.6, cos(i * 1.7) * 1.6], [sin(i * 1.7) * 1.7, 3.2 - (i % 2), cos(i * 1.7) * 1.7]], 0.04, '#5fae35', 0.05, 5);
  });
  make('fern', () => {
    for (let i = 0; i < 9; i++) {
      const a = i * 0.7;
      m.sheet((u, v) => {
        const w = 0.16 * sin(clamp(v + 0.02) * PI) * (u - 0.5) * 2;
        return [sin(a) * v * 1.2 + cos(a) * w, sin(v * 2.4) * 1.1, cos(a) * v * 1.2 - sin(a) * w];
      }, 2, 7, (_, v) => blend('#2f8040', '#8fd14f', v), 0.12);
    }
    for (let i = 0; i < 3; i++) for (let k = 0; k < 5; k++) m.ball(sin(i * 2.1) * 0.7 + 0.14 * sin(k * 1.257), 0.95 + 0.14 * cos(k * 1.257), cos(i * 2.1) * 0.7 + 0.1, 0.1, 0.1, 0.05, ['#ff6f91', '#ffcf33', '#c77dff'][i], 0.15, 6);
  });
  make('temple', () => {
    for (let i = 0; i < 4; i++) m.brick(0, 0.7 + i * 1.3, 0, 7 - i * 1.6, 1.4, 7 - i * 1.6, ['#8b9780', '#959f88', '#a0aa92', '#abb59d'][i], 0.05, 0.1);
    m.brick(0, 2.6, 2.4, 1.6, 5.4, 2.2, '#7d8a72', 0.05, 0.12);
    m.ball(2, 1.6, 2.6, 1.2, 0.5, 0.9, '#5fae35', 0.05);
    m.ball(-1.6, 4.1, 1.2, 1.1, 0.4, 0.8, '#6bbf3a', 0.05);
  });
  make('lolly', () => {
    m.rod([[0, -0.4, 0], [0, 3.4, 0]], 0.09, '#ffffff', 0.3, 8);
    m.at(0, 4.4, 0, PI / 2).sheet((a, b) => {
      const s = sin(b * PI);
      return [1.25 * s * sin(a * 2 * PI), 0.3 * cos(b * PI), 1.25 * s * cos(a * 2 * PI)];
    }, 40, 14, (a, b) => (Math.floor(a * 6 + abs(b - 0.5) * 5) % 2 ? '#ff5d8f' : '#fff3cf'), 0.45).at();
  });
  make('cane', () => {
    m.rod([[0, -0.4, 0], [0, 2.8, 0], [0.35, 3.6, 0], [1.05, 3.5, 0], [1.25, 2.8, 0]], 0.2, (_, b) => (Math.floor(b * 26) % 2 ? '#ffffff' : '#f0323f'), 0.4, 10, 34);
  });
  make('cone', () => {
    m.at(0, 0, 0, 0, 0, 0.12);
    m.spin(0, -0.3, 0, [[0.2, 0], [1, 2.4], [1.06, 2.6]], (a, b) => (Math.floor(a * 16 + b * 6) % 2 !== Math.floor(a * 16 - b * 6 + 20) % 2 ? '#d99343' : '#edb163'), 0.1, 32);
    m.ball(0, 2.8, 0, 1.15, 0.95, 1.15, '#ff9ec7', 0.25, 18);
    m.ball(0.1, 3.8, 0, 0.92, 0.8, 0.92, '#fff3cf', 0.25, 16);
    m.ball(0, 4.6, 0, 0.64, 0.6, 0.64, '#8fe3d0', 0.25, 14);
    m.ball(0.05, 5.25, 0, 0.22, 0.22, 0.22, '#f0323f', 0.45, 10);
  });
  make('cupcake', () => {
    m.spin(0, -0.2, 0, [[0.85, 0], [1.2, 1.3]], stripes(24, '#59c8e8', '#9fe4f5'), 0.2, 48);
    for (const [y, r] of [[1.4, 1.3], [1.95, 1.0], [2.45, 0.65]]) m.ball(0, y, 0, r, 0.42, r, '#fff0f6', 0.25, 18);
    m.ball(0, 2.95, 0, 0.26, 0.26, 0.26, '#f0323f', 0.45, 10);
    for (let i = 0; i < 14; i++) m.ball(1.05 * sin(i * 2.4), 1.62 + (i % 3) * 0.12, 1.05 * cos(i * 2.4), 0.1, 0.05, 0.05, ['#ff5d8f', '#ffe14d', '#59d0ff'][i % 3], 0.3, 6);
  });
  make('pine', () => {
    m.rod([[0, -0.6, 0], [0, 1.2, 0]], 0.2, '#7a5236', 0.05, 7);
    for (const [y, r, h] of [[0.8, 1.55, 1.7], [1.9, 1.2, 1.5], [2.9, 0.85, 1.4]]) {
      m.spin(0, y, 0, [[r * 0.9, 0], [r, 0.12], [0, h]], '#2b7a63', 0.05, 12);
      m.spin(0, y + 0.3, 0, [[r * 0.86, 0], [r * 0.5, h * 0.42], [0, h * 0.86]], '#ffffff', 0.1, 12);
    }
  });
  make('igloo', () => {
    m.sheet((a, b) => [1.5 * cos(b * PI * 0.5) * sin(a * 2 * PI), 1.4 * sin(b * PI * 0.5), 1.5 * cos(b * PI * 0.5) * cos(a * 2 * PI)], 28, 9, (a, b) => (Math.floor(a * 14 + (Math.floor(b * 5) % 2) * 0.5) % 2 ? '#eef8ff' : '#cfe6f8'), 0.2);
    m.at(0, 0, 1.3, PI / 2).spin(0, 0, 0, [[0.72, -0.4], [0.72, 0.6], [0.55, 0.62]], '#e2f2fd', 0.2, 20).at();
    m.ball(0, 0, 1.86, 0.55, 0.55, 0.05, '#2c4a86', 0.05, 16);
  });
  make('spire', () => {
    for (const [x, z, h, r] of [[0, 0, 4.4, 0.7], [0.8, 0.3, 2.6, 0.5], [-0.7, 0.4, 3.1, 0.5], [0.1, 0.9, 1.7, 0.4]]) m.at(x, -0.3, z, z * 0.12, h, -x * 0.12).spin(0, 0, 0, [[r, 0], [r * 0.85, h * 0.5], [0, h]], (u, b) => blend('#7fc4f0', '#ffffff', b * 0.7 + (Math.floor(u * 6) % 2) * 0.3), 0.48, 6).at();
  });
  make('saturn', () => {
    m.ball(0, 0, 0, 1.6, 1.6, 1.6, (a, b) => blend('#ff8fb8', '#ffd08a', 0.5 + 0.5 * sin(b * 21 + 0.6 * sin(a * 12))), 0.15, 28);
    m.at(0, 0, 0, 0.4, 0, 0.3).sheet((a, b) => [mix(2.1, 3.1, b) * sin(a * 2 * PI), 0, mix(2.1, 3.1, b) * cos(a * 2 * PI)], 48, 5, (_, b) => blend('#ffe9b8', '#b98be8', b * 1.1), 0.2).at();
  });
  make('isle', () => {
    m.sheet((a, b) => {
      const r = b < 0.4 ? 1.7 * Math.sqrt(b / 0.4) : 1.7 * (1 - (b - 0.4) / 0.6) ** 0.7 * (1 + 0.14 * sin(a * 31));
      return [r * sin(a * 2 * PI), b < 0.4 ? 0.2 - 0.2 * (b / 0.4) ** 2 : -((b - 0.4) / 0.6) * 2.3, r * cos(a * 2 * PI)];
    }, 22, 14, (a, b) => (b < 0.42 ? blend('#5fe0c0', '#8ff0a8', sin(a * 30) * 0.5 + 0.5) : blend('#a98bf0', '#6a4ac0', b)), 0.1);
    for (const [x, z, h, r, c] of [[0, 0, 1.9, 0.3, 0], [0.55, 0.2, 1.1, 0.22, 1], [-0.5, 0.35, 1.3, 0.24, 2]]) m.at(x, 0, z, 0, h, -x * 0.3).spin(0, 0, 0, [[r * 0.8, 0], [r, h * 0.3], [0, h]], (_, b) => blend(['#ff5fc4', '#5ff0e6', '#ffd95e'][c], '#ffffff', b * 0.7), 0.7, 6).at();
  });
  make('lamp', () => {
    m.sheet((a, b) => {
      const r = 0.5 + 0.2 * cos(a * 10 * PI) * sin(b * PI);
      return [r * sin(b * PI) * sin(a * 2 * PI), r * sin(b * PI) * cos(a * 2 * PI), 0.24 * cos(b * PI)];
    }, 40, 8, '#ffe27a', 0.85);
  });
  return { mesh: m, parts };
}

// ------------------------------------------------ her hair, arms and legs, which bend as she goes
export interface Pose { time: number; wind: number; sway: number; lift: number; cheer: number; kick: number; wave: number; turn: number; nod: number }
const ALONG = 13;
const LOCKS = 25;
const HAIR_SIDES = 6;
const LIMB = 14;
const LIMB_SIDES = 9;
export const HEAD: V3 = [0, 1.13, 0.13];

/** Works out every bendy part from scratch each frame, straight into the bytes the graphics chip wants. */
export class Bendy {
  private count = LOCKS * ALONG * (HAIR_SIDES + 1) + 4 * LIMB * (LIMB_SIDES + 1);
  bytes = new ArrayBuffer(this.count * 36);
  private f = new Float32Array(this.bytes);
  private b = new Uint8Array(this.bytes);
  private at = 0;
  /** Corner numbers never change, only where the corners are. */
  mesh() {
    const m = new Mesh();
    m.data = new Array(this.count * 12).fill(0);
    let first = 0;
    const sleeve = (rows: number, sides: number) => {
      for (let j = 0; j < rows - 1; j++) for (let i = 0; i < sides; i++) {
        const k = first + j * (sides + 1) + i;
        m.index.push(k, k + 1, k + sides + 1, k + 1, k + sides + 2, k + sides + 1);
      }
      first += rows * (sides + 1);
    };
    for (let i = 0; i < LOCKS; i++) sleeve(ALONG, HAIR_SIDES);
    for (let i = 0; i < 4; i++) sleeve(LIMB, LIMB_SIDES);
    return m;
  }
  private strand(line: V3[], sides: number, side: V3, wide: (t: number) => number, thick: (t: number) => number, paint: (t: number, i: number) => V3, finish: number) {
    const n = line.length;
    for (let j = 0; j < n; j++) {
      const t = j / (n - 1);
      const p = line[j];
      const q = line[Math.min(n - 1, j + 1)];
      const o = line[Math.max(0, j - 1)];
      const along = unit([q[0] - o[0], q[1] - o[1], q[2] - o[2]]);
      const up = unit(cross(along, side));
      const across = cross(up, along);
      const w = Math.max(1e-4, wide(t));
      const h = Math.max(1e-4, thick(t));
      for (let i = 0; i <= sides; i++, this.at++) {
        const a = (i / sides) * 2 * PI;
        const [c, s] = [cos(a), sin(a)];
        const k = this.at * 9;
        const [nx, ny, nz] = unit([across[0] * c * h + up[0] * s * w, across[1] * c * h + up[1] * s * w, across[2] * c * h + up[2] * s * w]);
        this.f[k] = p[0] + across[0] * c * w + up[0] * s * h;
        this.f[k + 1] = p[1] + across[1] * c * w + up[1] * s * h;
        this.f[k + 2] = p[2] + across[2] * c * w + up[2] * s * h;
        this.f[k + 3] = nx;
        this.f[k + 4] = ny;
        this.f[k + 5] = nz;
        const col = paint(t, i);
        const o4 = this.at * 36 + 32;
        for (let d = 0; d < 3; d++) this.b[o4 + d] = clamp(col[d]) * 255;
        this.b[o4 + 3] = finish * 255;
      }
    }
  }
  update(p: Pose) {
    this.at = 0;
    const [dark, gold, light] = [rgb('#c4892f'), rgb('#f3c558'), rgb('#ffeaa6')];
    const [ct, st] = [cos(p.turn), sin(p.turn)];
    for (let i = 0; i < LOCKS; i++) {
      // Two layers round the back, and three locks each side that frame her face
      const front = i >= 19;
      const inner = i >= 11 && !front;
      const k = front ? (i % 2 ? 1 : -1) : 0;
      const a = front ? k * (1.75 + 0.22 * Math.floor((i - 19) / 2)) : inner ? ((i - 11) / 7 - 0.5) * 2.9 : (i / 10 - 0.5) * 3.7;
      const q = front ? 1.12 : inner ? 1.75 : 1.2;
      const phase = i * 0.9 + (inner ? 1.6 : 0);
      const long = (front ? 0.95 : inner ? 1.12 : 1.22) * (1 + 0.07 * sin(i * 7.3));
      const step = long / (ALONG - 1);
      let at: V3 = [0.25 * sin(q) * sin(a), 0.255 * cos(q), 0.25 * sin(q) * cos(a)];
      let dir: V3 = unit([cos(q) * sin(a) * 0.9, -sin(q), cos(q) * cos(a) + 0.12]);
      const out: V3 = [sin(a), 0, cos(a)];
      const side = unit([cos(a), 0, -sin(a)]);
      const line: V3[] = [];
      for (let j = 0; j < ALONG; j++) {
        const t = j / (ALONG - 1);
        const loose = Math.min(1, t * 2.2);
        // Soft waves that stay put, and a flutter that runs down the hair in the wind
        const curl = sin(t * 15 + phase) * 0.042 * loose;
        const puff = cos(t * 15 + phase) * 0.02 * loose;
        const flap = sin(t * 5.5 - p.time * 8 + i * 0.7) * 0.075 * t * p.wind;
        const x = at[0] + side[0] * curl + out[0] * puff + flap;
        const y = at[1] + sin(t * 6 - p.time * 6.5 + i) * 0.05 * t * p.wind;
        const z = at[2] + side[2] * curl + out[2] * puff;
        line.push([HEAD[0] + x * ct + z * st, HEAD[1] + y, HEAD[2] + z * ct - x * st]);
        const blow = p.wind * (0.35 + 0.65 * t);
        const goal = unit([sin(a) * (0.3 - 0.16 * p.wind) + p.sway * (0.35 + t), -(1 - blow * 0.72) + p.lift * (0.15 + t * 0.75), blow * 1.15 + (front ? 0.02 : 0.1) * (1 - blow)]);
        dir = unit(add([dir[0] * 0.6, dir[1] * 0.6, dir[2] * 0.6], goal, 0.4));
        at = add(at, dir, step);
        // Not through her back or shoulders
        if (at[1] < -0.22 && at[1] > -0.8 && abs(at[0]) < 0.24 && at[2] < 0.24 && !front) at[2] = mix(at[2], 0.24, 0.6);
        if (front && at[1] < -0.2 && abs(at[0]) < 0.25) at[0] = k * mix(abs(at[0]), 0.25, 0.5);
      }
      const shade = 0.5 + 0.5 * sin(i * 4.1);
      const wide = front ? 0.052 : 0.092;
      this.strand(line, HAIR_SIDES, [side[0] * ct + side[2] * st, 0, side[2] * ct - side[0] * st], (t) => wide * (0.8 + 0.4 * sin(t * 2.6)) * (1 - t ** 3.5) * (front ? 1 : Math.min(1, 0.55 + t * 3)), (t) => 0.034 * (1 - t ** 4 * 0.9), (t, s) => {
        const crest = 0.5 + 0.5 * sin(t * 15 + phase + 1.2);
        const c = crest * 0.6 + shade * 0.22 + t * 0.2 + (s % 3 ? 0 : -0.2);
        return c < 0.45 ? [mix(dark[0], gold[0], c / 0.45), mix(dark[1], gold[1], c / 0.45), mix(dark[2], gold[2], c / 0.45)] : [mix(gold[0], light[0], (c - 0.45) / 0.55), mix(gold[1], light[1], (c - 0.45) / 0.55), mix(gold[2], light[2], (c - 0.45) / 0.55)];
      }, 0.3);
    }
    const [skin, sleeve, shorts] = [rgb('#f6c9a8'), rgb('#17b3c1'), rgb('#0f8a9c')];
    // Rows bunch up at the end, to make a round hand or foot
    const round = (j: number) => 0.8 + ((j - 5) / (LIMB - 6)) * (PI - 0.8);
    const along = (j: number) => (j < 5 ? (j / 5) * 0.86 : 0.92 - 0.085 * cos(round(j)));
    const limb = (points: V3[], wide: (t: number) => number, cloth: V3, until: number, end: number) => {
      const line = Array.from({ length: LIMB }, (_, j) => {
        // A curve through three points
        const [a, b, c] = points;
        const u = along(j);
        const mid = [0, 1, 2].map((d) => 2 * b[d] - (a[d] + c[d]) / 2);
        return [0, 1, 2].map((d) => (1 - u) ** 2 * a[d] + 2 * u * (1 - u) * mid[d] + u * u * c[d]) as V3;
      });
      const thick = (t: number) => {
        const j = t * (LIMB - 1);
        return j < 5 ? wide(along(j)) : sin(Math.min(round(j), PI - 0.001)) * wide(1) * end;
      };
      this.strand(line, LIMB_SIDES, [1, 0, 0.01], thick, thick, (t) => (along(t * (LIMB - 1)) < until ? cloth : skin), 0.12);
    };
    for (const k of [-1, 1]) {
      // Holding on, or arms in the air. One arm waves hello
      const up = clamp(Math.max(p.cheer, k > 0 ? p.wave : 0));
      const shake = sin(p.time * 9 + k) * 0.09 * up;
      limb([
        [0.17 * k, 0.83, 0.14],
        [k * mix(0.36, 0.36, up), mix(0.62, 1.02, up), mix(0.08, 0.1, up)],
        [k * mix(0.6, 0.44, up) + shake, mix(0.58, 1.46, up), mix(-0.1, 0.02, up)],
      ], (t) => mix(0.07, 0.05, t), sleeve, 0.34, 1.4);
    }
    for (const k of [-1, 1]) {
      const swing = sin(p.time * 7 + (k > 0 ? PI : 0)) * 0.07 * p.kick;
      limb([[0.12 * k, 0.42, -0.02], [0.17 * k, 0.72 + swing * 0.4, -0.42], [0.21 * k, 0.6 + swing, -0.98]], (t) => mix(0.105, 0.068, t), shorts, 0.4, 1.45);
    }
  }
}
