import { BALL, courses, H, HOLE, roll, STEP, TOP_SPEED, W, type Marble } from './marble-core';
import { $, circle, drawingLoop, el, heldKeys, hud, levelBook, onKeys, oval, play, plural, popupOpen, say } from './shared';

export default function start(root: HTMLElement) {
  const book = levelBook('marble', courses.length);
  let index = book.first;
  let m: Marble = { x: 0, y: 0, vx: 0, vy: 0 };
  let rest = { x: 0, y: 0 };
  let shots = 0;
  let state: 'aim' | 'roll' | 'splash' | 'in' = 'aim';
  let timer = 0;
  let spare = 0;
  let angle = -Math.PI / 2; // in course directions
  let power = 0.5;
  let pull: { x: number; y: number } | null = null; // where the drag began, on screen
  let usingKeys = false;
  let view = { scale: 1, left: 0, top: 0, wide: false };
  const held = heldKeys();

  root.classList.add('puzzle');
  const area = el('div', 'board-area');
  const canvas = el('canvas');
  canvas.setAttribute('role', 'img');
  canvas.setAttribute('aria-label', 'A meadow with a marble and a hole');
  area.append(canvas);
  const tools = el('div', 'tools');
  for (const [label, run] of [['Levels', () => book.pick(index, 'A star means you matched par or beat it.', load)], ['Start again', () => load(index)]] as const) {
    const b = el('button', 'plain', label);
    b.addEventListener('click', run);
    tools.append(b);
  }
  root.append(area, tools);

  const showScore = () => hud(`Hole ${index + 1} of ${courses.length}`, `Shots ${shots}`, `Par ${courses[index].par}`);

  function load(i: number) {
    index = i;
    book.open(i);
    const [x, y] = courses[i].from;
    m = { x, y, vx: 0, vy: 0 };
    rest = { x, y };
    shots = 0;
    state = 'aim';
    pull = null;
    angle = Math.atan2(courses[i].hole[1] - y, courses[i].hole[0] - x);
    const c = courses[i];
    $('#howto').textContent = c.caps ? 'Pull back and let go. Mushrooms are bouncy!' : c.ponds ? 'Pull back and let go. Keep out of the water!' : c.long ? 'Pull back and let go. Long grass slows the marble down.' : 'Pull back anywhere and let go to roll. Or use the arrow keys and Space.';
    showScore();
    say(`Hole ${i + 1}, par ${c.par}.`);
  }

  function shoot() {
    if (state !== 'aim' || popupOpen() || power < 0.06) return;
    shots++;
    state = 'roll';
    spare = 0;
    m.vx = Math.cos(angle) * power * TOP_SPEED;
    m.vy = Math.sin(angle) * power * TOP_SPEED;
    play([300 + power * 200], 0.08);
    showScore();
  }

  // On a wide screen the course is drawn lying on its side.
  const toCourse = (dx: number, dy: number) => (view.wide ? { dx: -dy, dy: -dx } : { dx, dy });

  canvas.addEventListener('pointerdown', (e) => {
    if (state !== 'aim' || popupOpen()) return;
    canvas.setPointerCapture(e.pointerId);
    pull = { x: e.offsetX, y: e.offsetY };
    power = 0;
    usingKeys = false;
  });
  canvas.addEventListener('pointermove', (e) => {
    if (!pull) return;
    const { dx, dy } = toCourse(pull.x - e.offsetX, pull.y - e.offsetY);
    const far = Math.hypot(dx, dy);
    if (far > 4) angle = Math.atan2(dy, dx);
    power = Math.min(1, far / Math.max(110, Math.min(200, view.scale * 38)));
  });
  canvas.addEventListener('pointerup', () => {
    if (!pull) return;
    pull = null;
    shoot();
    if (state === 'aim') power = 0.5;
  });
  canvas.addEventListener('pointercancel', () => (pull = null));
  onKeys((key) => {
    if (key === 'go') shoot();
    else if (!usingKeys) power = 0.5;
    usingKeys = true;
  });

  function update(dt: number) {
    if (state === 'aim' && held.size) {
      angle += ((held.has('right') ? 1 : 0) - (held.has('left') ? 1 : 0)) * (view.wide ? -1 : 1) * dt * 1.5;
      power = Math.max(0.1, Math.min(1, power + ((held.has('up') ? 1 : 0) - (held.has('down') ? 1 : 0)) * dt * 0.8));
    }
    if (state === 'splash' || state === 'in') {
      timer -= dt;
      if (timer > 0) return;
      if (state === 'splash') {
        m = { ...rest, vx: 0, vy: 0 };
        state = 'aim';
      } else if (timer > -9) {
        timer = -99;
        const { par } = courses[index];
        book.won(index, shots === 1 ? 'A hole in one!' : shots <= par ? 'In the hole, and a star!' : 'In the hole!', [`You took ${plural(shots, 'shot')}. Par is ${par}.`], load);
      }
      return;
    }
    if (state !== 'roll') return;
    spare += dt;
    while (spare >= STEP && state === 'roll') {
      spare -= STEP;
      const event = roll(courses[index], m);
      if (event === 'bump') play([260], 0.05);
      if (event === 'boing') play([420, 640], 0.09);
      if (event === 'stop') {
        state = 'aim';
        rest = { x: m.x, y: m.y };
        power = 0.5;
        const [hx, hy] = courses[index].hole;
        if (usingKeys) angle = Math.atan2(hy - m.y, hx - m.x);
      }
      if (event === 'splash') {
        state = 'splash';
        timer = 0.9;
        play([300, 220, 150], 0.14, 'sine');
        say('Splash! Back to where you were.');
      }
      if (event === 'in') {
        state = 'in';
        timer = 0.8;
        [m.x, m.y] = courses[index].hole;
        book.solve(index, shots <= courses[index].par);
        play([523, 659, 784, 1047], 0.14);
      }
    }
  }

  const box = (c: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, r: number, fill: string) => {
    c.beginPath();
    c.roundRect(x, y, w, h, r);
    c.fillStyle = fill;
    c.fill();
  };

  let time = 0;
  drawingLoop(canvas, (c, w, h, dt) => {
    if (!popupOpen()) {
      time += dt;
      update(dt);
    }
    const course = courses[index];
    const wide = w > h;
    const scale = Math.min((wide ? h : w) / (W + 6), (wide ? w : h) / (H + 6));
    view = { scale, wide, left: (w - (wide ? H : W) * scale) / 2, top: (h - (wide ? W : H) * scale) / 2 };
    c.clearRect(0, 0, w, h);
    c.translate(view.left, view.top);
    c.scale(scale, scale);
    // Turned so the start is on the left and the hole is on the right.
    if (wide) c.transform(0, -1, -1, 0, H, W);

    box(c, -3, -3, W + 6, H + 6, 5, '#2f7a3c');
    box(c, 0, 0, W, H, 3, '#8fd06a');
    c.save();
    c.beginPath();
    c.roundRect(0, 0, W, H, 3);
    c.clip();
    for (let y = 0; y < H; y += 20) {
      c.fillStyle = 'rgba(255,255,255,.1)';
      c.fillRect(0, y, W, 10);
    }
    for (const [x, y, bw, bh] of course.long ?? []) {
      box(c, x, y, bw, bh, 2, '#5fae49');
      c.strokeStyle = '#3f8a3a';
      c.lineWidth = 0.6;
      c.lineCap = 'round';
      for (let gy = y + 2.5; gy < y + bh; gy += 4)
        for (let gx = x + 2 + ((gy * 3) % 3); gx < x + bw - 1; gx += 4.5) {
          c.beginPath();
          c.moveTo(gx - 0.9, gy - 1.4);
          c.lineTo(gx, gy + 0.6);
          c.lineTo(gx + 0.9, gy - 1.4);
          c.stroke();
        }
    }
    for (const [x, y, bw, bh] of course.ponds ?? []) {
      box(c, x, y, bw, bh, 2.5, '#2c9fb0');
      box(c, x + 0.8, y + 0.8, bw - 1.6, bh - 1.6, 2, '#4bb9c8');
    }
    const [hx, hy] = course.hole;
    circle(c, hx, hy, HOLE, '#1e4f2a');
    circle(c, hx, hy, HOLE * 0.78, '#143a1e');
    c.restore();
    for (const [x, y, bw, bh] of course.logs ?? []) {
      box(c, x + 0.5, y + 0.8, bw, bh, 1.4, 'rgba(20,60,20,.3)');
      box(c, x, y, bw, bh, 1.4, '#8a5a34');
      box(c, x + 0.7, y + 0.7, bw - 1.4, bh - 1.4, 1, '#a8713f');
    }
    for (const [x, y, r] of course.caps ?? []) {
      circle(c, x + 0.4, y + 0.7, r, 'rgba(20,60,20,.3)');
      circle(c, x, y, r, '#e8574e');
      for (const [a, b, s] of [[-0.35, -0.3, 0.22], [0.35, -0.15, 0.18], [-0.05, 0.4, 0.2]]) circle(c, x + a * r, y + b * r, s * r, '#fff');
    }

    if (state === 'aim' && (pull ? power > 0.05 : true)) {
      const strength = pull || usingKeys ? power : 0.3 + Math.sin(time * 3) * 0.05;
      const n = 3 + Math.round(strength * 7);
      for (let i = 1; i <= n; i++) circle(c, m.x + Math.cos(angle) * i * 3.6, m.y + Math.sin(angle) * i * 3.6, 0.85 - i * 0.04, strength > 0.75 ? '#e8413c' : strength > 0.4 ? '#ffb02e' : '#fff');
    }
    if (state === 'splash') {
      c.strokeStyle = '#fff';
      c.lineWidth = 0.7;
      const t = 1 - timer / 0.9;
      c.beginPath();
      c.arc(m.x, m.y, 1.5 + t * 6, 0, 7);
      c.globalAlpha = 1 - t;
      c.stroke();
      c.globalAlpha = 1;
    } else {
      const size = state === 'in' ? BALL * Math.max(0.55, timer) : BALL;
      oval(c, m.x + 0.4, m.y + 0.7, size, size, 'rgba(20,60,20,.35)');
      circle(c, m.x, m.y, size, '#5b4bd6');
      oval(c, m.x + 0.3, m.y + 0.3, size * 0.65, size * 0.3, '#ff9cbf', time * 0.4 + (m.x + m.y) * 0.4);
      circle(c, m.x - size * 0.35, m.y - size * 0.4, size * 0.28, '#fff');
    }
    // The flag stands up straight whichever way the course is drawn
    c.save();
    c.translate(hx, hy);
    if (wide) c.transform(0, -1, -1, 0, 0, 0);
    c.globalAlpha = Math.hypot(m.x - hx, m.y - hy) < 9 ? 0.45 : 1;
    c.fillStyle = '#fff';
    c.fillRect(-0.35, -11, 0.7, 11);
    c.fillStyle = '#ffc83d';
    c.beginPath();
    c.moveTo(0.35, -11);
    c.lineTo(7, -8.6);
    c.lineTo(0.35, -6.2);
    c.fill();
    c.restore();
  });
  load(index);
}
