import { $, circle, drawingLoop, el, goHome, hearts as heartRow, heldKeys, hud, oval, play, plural, popup, popupOpen, say, store } from './shared';

const AREA = 800 * 600; // how much space fits on the screen, whatever its shape
const TOP = 250; // top speed
const PER_SECTOR = 3;
const SKIES = ['#1d2352', '#2a1d52', '#123b52', '#3a1d48', '#1c3f3a'];
const COLOURS = [['#ff9d6b', '#e8724a'], ['#7fd1c7', '#49a89d'], ['#ffd257', '#e0a92e'], ['#c79bf2', '#9a6bd0'], ['#8fb8ff', '#5f8ce0']];
// Where planets can sit, as a share of the space. Spread out so they never overlap.
const SPOTS = [[0.16, 0.2], [0.82, 0.18], [0.5, 0.5], [0.17, 0.8], [0.83, 0.8]];

interface Planet { fx: number; fy: number; r: number; look: number }
interface Rock { x: number; y: number; vx: number; vy: number; r: number; turn: number; bumps: number[] }

export default function start(root: HTMLElement) {
  const canvas = el('canvas');
  canvas.setAttribute('role', 'img');
  canvas.setAttribute('aria-label', 'A small rocket flying between planets');
  root.append(canvas);
  const held = heldKeys();
  const stars = Array.from({ length: 70 }, () => [Math.random(), Math.random(), 0.8 + Math.random() * 1.8]);

  let W = 800;
  let H = 600;
  let scale = 1;
  let time = 0;
  let planets: Planet[] = [];
  let rocks: Rock[] = [];
  const ship = { x: 0, y: 0, vx: 0, vy: 0, angle: -Math.PI / 2 };
  let aim: { x: number; y: number } | null = null;
  let hearts = 3;
  let parcels = 0;
  let from = 0;
  let to = 1;
  let carrying = false;
  let safe = 0; // seconds left of blinking after a bump
  let ready = false;
  let over = false;
  let puffs: { x: number; y: number; age: number; fill: string }[] = [];
  let best = store.get('comet:best', 0);

  const sector = () => Math.floor(parcels / PER_SECTOR);
  const place = (p: Planet) => ({ x: p.fx * W, y: p.fy * H });
  const near = (p: Planet, room = 14) => Math.hypot(ship.x - place(p).x, ship.y - place(p).y) < p.r + room;
  const showScore = () => hud(heartRow(hearts), `Parcels ${parcels}`, `Best ${best}`);

  function newSector() {
    const count = Math.min(5, 3 + Math.floor((sector() + 1) / 2));
    const shuffle = <T>(list: T[]) => list.map((v) => [Math.random(), v] as const).sort((a, b) => a[0] - b[0]).map((v) => v[1]);
    const looks = shuffle([0, 1, 2, 3, 4]);
    planets = shuffle(SPOTS).slice(0, count).map(([x, y], i) => ({
      fx: x + (Math.random() - 0.5) * 0.06, fy: y + (Math.random() - 0.5) * 0.06, r: 40 + Math.random() * 10, look: looks[i],
    }));
    Object.assign(ship, place(planets[0]), { vx: 0, vy: 0, angle: -Math.PI / 2 });
    aim = null;
    from = -1;
    rocks = Array.from({ length: Math.min(12, 2 + sector() * 2) }, () => {
      const angle = Math.random() * 7;
      const speed = 18 + Math.min(85, sector() * 12) + Math.random() * 22;
      let x = 0;
      let y = 0;
      do {
        x = Math.random() * W;
        y = Math.random() * H;
      } while (Math.hypot(x - ship.x, y - ship.y) < 170);
      return { x, y, vx: Math.cos(angle) * speed, vy: Math.sin(angle) * speed, r: 14 + Math.random() * 12, turn: Math.random() * 7, bumps: Array.from({ length: 8 }, () => 0.8 + Math.random() * 0.35) };
    });
    newJob(0);
  }

  function newJob(at: number) {
    carrying = false;
    const others = planets.map((_, i) => i).filter((i) => i !== at);
    from = others[Math.floor(Math.random() * others.length)];
    const next = planets.map((_, i) => i).filter((i) => i !== from);
    to = next[Math.floor(Math.random() * next.length)];
  }

  function reset() {
    hearts = 3;
    parcels = 0;
    over = false;
    safe = 0;
    newSector();
    showScore();
  }

  function arrive() {
    const goal = carrying ? to : from;
    if (!near(planets[goal])) return;
    if (!carrying) {
      carrying = true;
      play([520, 700], 0.1);
      say('Parcel picked up.');
      return;
    }
    parcels++;
    if (parcels > best) store.set('comet:best', (best = parcels));
    burst(ship.x, ship.y, '#ffd257');
    if (parcels % PER_SECTOR === 0) {
      hearts = Math.min(3, hearts + 1);
      play([523, 659, 784, 1047], 0.13);
      say(`Parcel delivered. New part of space! ${parcels} so far.`);
      newSector();
    } else {
      play([600, 800, 1000], 0.1);
      say(`Parcel delivered. ${parcels} so far.`);
      newJob(goal);
    }
    showScore();
  }

  const burst = (x: number, y: number, fill: string) => {
    for (let i = 0; i < 12; i++) puffs.push({ x: x + Math.cos(i * 0.52) * 18, y: y + Math.sin(i * 0.52) * 18, age: 0, fill });
  };

  function bump(rock: Rock) {
    const angle = Math.atan2(ship.y - rock.y, ship.x - rock.x);
    ship.vx = Math.cos(angle) * 190;
    ship.vy = Math.sin(angle) * 190;
    aim = null;
    safe = 2.5;
    hearts--;
    burst(ship.x, ship.y, '#ffb3a7');
    play([220, 160], 0.16, 'sine');
    say(`Bump! ${plural(hearts, 'heart')} left.`);
    showScore();
    if (hearts > 0) return;
    over = true;
    popup(parcels >= best && parcels > 0 ? 'Your best yet!' : 'Back to base!', [
      `You delivered ${plural(parcels, 'parcel')}. Your best is ${best}.`,
      'Tip: rocks can’t bump you while you are at a planet.',
    ], [{ label: 'Play again', run: reset }, goHome]);
  }

  const point = (e: PointerEvent) => (aim = { x: e.offsetX / scale, y: e.offsetY / scale });
  canvas.addEventListener('pointerdown', (e) => {
    canvas.setPointerCapture(e.pointerId);
    point(e);
  });
  canvas.addEventListener('pointermove', (e) => e.buttons && point(e));

  function move(dt: number) {
    let ax = (held.has('right') ? 1 : 0) - (held.has('left') ? 1 : 0);
    let ay = (held.has('down') ? 1 : 0) - (held.has('up') ? 1 : 0);
    let wantX = 0;
    let wantY = 0;
    if (ax || ay) {
      aim = null;
      const n = Math.hypot(ax, ay);
      wantX = (ax / n) * TOP;
      wantY = (ay / n) * TOP;
    } else if (aim) {
      const dx = aim.x - ship.x;
      const dy = aim.y - ship.y;
      const far = Math.hypot(dx, dy);
      if (far < 8) aim = null;
      else {
        const speed = Math.min(TOP, far * 3.2);
        wantX = (dx / far) * speed;
        wantY = (dy / far) * speed;
      }
    }
    const grip = Math.min(1, dt * (wantX || wantY ? 4.5 : 1.8));
    ship.vx += (wantX - ship.vx) * grip;
    ship.vy += (wantY - ship.vy) * grip;
    ship.x = Math.max(18, Math.min(W - 18, ship.x + ship.vx * dt));
    ship.y = Math.max(18, Math.min(H - 18, ship.y + ship.vy * dt));
    if (Math.hypot(ship.vx, ship.vy) > 25) {
      const want = Math.atan2(ship.vy, ship.vx);
      ship.angle += Math.atan2(Math.sin(want - ship.angle), Math.cos(want - ship.angle)) * Math.min(1, dt * 10);
      if ((wantX || wantY) && Math.random() < dt * 40) puffs.push({ x: ship.x - Math.cos(ship.angle) * 20, y: ship.y - Math.sin(ship.angle) * 20, age: 0.25, fill: '#ffb14a' });
    }
    safe = Math.max(0, safe - dt);
    const home = planets.some((p) => near(p, 6));
    for (const r of rocks) {
      r.x = (r.x + r.vx * dt + W + 80) % (W + 80);
      r.y = (r.y + r.vy * dt + H + 80) % (H + 80);
      r.turn += dt * 0.6;
      if (!home && safe <= 0 && !over && Math.hypot(r.x - 40 - ship.x, r.y - 40 - ship.y) < r.r * 0.85 + 9) return bump({ ...r, x: r.x - 40, y: r.y - 40 });
    }
    arrive();
  }

  function drawPlanet(c: CanvasRenderingContext2D, p: Planet, i: number) {
    const { x, y } = place(p);
    const [light, dark] = COLOURS[p.look];
    const goal = i === (carrying ? to : from);
    if (goal) {
      const pulse = (time * 0.8) % 1;
      c.lineWidth = 4;
      for (const k of [pulse, (pulse + 0.5) % 1]) {
        c.strokeStyle = `rgba(255,240,168,${0.9 - k * 0.9})`;
        c.beginPath();
        c.arc(x, y, p.r + 8 + k * 26, 0, 7);
        c.stroke();
      }
    }
    circle(c, x, y, p.r, light);
    c.save();
    c.beginPath();
    c.arc(x, y, p.r, 0, 7);
    c.clip();
    if (p.look === 0) for (const [a, b, r] of [[-14, -12, 9], [16, 6, 12], [-10, 20, 7]]) circle(c, x + a, y + b, r, dark);
    if (p.look === 1) for (const b of [-22, 0, 22]) oval(c, x, y + b, 60, 5, dark, 0.15);
    if (p.look === 2) for (const [a, b] of [[-20, 4], [0, -18], [20, 12], [-4, 24]]) oval(c, x + a, y + b, 11, 6, dark, a);
    if (p.look === 3) oval(c, x + 6, y + 30, 46, 22, dark);
    if (p.look === 4) for (const [a, b] of [[-16, -14], [14, -4], [-8, 18]]) oval(c, x + a, y + b, 16, 9, dark, 0.5);
    circle(c, x - p.r * 0.95, y + p.r * 0.75, p.r, 'rgba(20,20,60,.16)');
    c.restore();
    if (p.look === 3) {
      c.strokeStyle = '#ffe0f5';
      c.lineWidth = 6;
      c.beginPath();
      c.ellipse(x, y, p.r * 1.45, p.r * 0.4, -0.35, 0.25, Math.PI - 0.25);
      c.stroke();
    }
    if (!carrying && i === from) drawParcel(c, x, y - p.r - 6 + Math.sin(time * 4) * 4, 1);
    if (carrying && i === to) {
      c.fillStyle = '#fff0a8';
      const top = y - p.r - 14 + Math.sin(time * 4) * 4;
      c.beginPath();
      c.moveTo(x - 15, top - 16);
      c.lineTo(x + 15, top - 16);
      c.lineTo(x, top + 4);
      c.fill();
    }
  }

  function drawParcel(c: CanvasRenderingContext2D, x: number, y: number, s: number) {
    c.save();
    c.translate(x, y);
    c.scale(s, s);
    c.fillStyle = '#d99a5b';
    c.fillRect(-14, -14, 28, 24);
    c.fillStyle = '#e8413c';
    c.fillRect(-3, -14, 6, 24);
    c.fillRect(-14, -5, 28, 6);
    c.restore();
  }

  drawingLoop(canvas, (c, w, h, dt) => {
    scale = Math.sqrt((w * h) / AREA);
    const oldW = W;
    const oldH = H;
    W = w / scale;
    H = h / scale;
    if (!ready) {
      ready = true;
      reset();
    } else if (W !== oldW || H !== oldH) {
      // The screen turned: keep the rocket in the same part of space.
      ship.x *= W / oldW;
      ship.y *= H / oldH;
      aim = null;
    }
    if (!popupOpen()) {
      time += dt;
      move(dt);
      puffs = puffs.filter((p) => (p.age += dt) < 0.7);
    }
    c.fillStyle = SKIES[sector() % SKIES.length];
    c.fillRect(0, 0, w, h);
    c.scale(scale, scale);
    for (const [x, y, r] of stars) circle(c, x * W, y * H, r, `rgba(255,255,255,${0.45 + 0.35 * Math.sin(time * 1.5 + x * 40)})`);

    // A dotted line shows the way
    const goal = place(planets[carrying ? to : from]);
    c.setLineDash([2, 14]);
    c.lineCap = 'round';
    c.lineWidth = 4;
    c.strokeStyle = 'rgba(255,240,168,.5)';
    c.beginPath();
    c.moveTo(ship.x, ship.y);
    c.lineTo(goal.x, goal.y);
    c.stroke();
    c.setLineDash([]);

    planets.forEach((p, i) => drawPlanet(c, p, i));
    for (const r of rocks) {
      c.save();
      c.translate(r.x - 40, r.y - 40);
      c.rotate(r.turn);
      c.beginPath();
      r.bumps.forEach((b, i) => c.lineTo(Math.cos(i * 0.785) * r.r * b, Math.sin(i * 0.785) * r.r * b));
      c.closePath();
      c.fillStyle = '#a59db8';
      c.fill();
      circle(c, -r.r * 0.25, -r.r * 0.2, r.r * 0.22, '#7e7694');
      circle(c, r.r * 0.3, r.r * 0.25, r.r * 0.16, '#7e7694');
      c.restore();
    }
    for (const p of puffs) circle(c, p.x, p.y, 7 * (1 - p.age / 0.7) + 1, p.fill);
    if (over || (safe > 0 && Math.floor(safe * 9) % 2)) return;
    c.save();
    c.translate(ship.x, ship.y);
    c.rotate(ship.angle + Math.PI / 2);
    c.fillStyle = '#e8413c';
    for (const s of [-1, 1]) {
      c.beginPath();
      c.moveTo(s * 9, 4);
      c.lineTo(s * 21, 20);
      c.lineTo(s * 8, 17);
      c.fill();
    }
    c.fillStyle = '#fff';
    c.beginPath();
    c.moveTo(0, -26);
    c.quadraticCurveTo(17, -8, 10, 18);
    c.lineTo(-10, 18);
    c.quadraticCurveTo(-17, -8, 0, -26);
    c.fill();
    circle(c, 0, -5, 6, '#4aa8d8');
    c.restore();
    if (carrying) drawParcel(c, ship.x, ship.y + 30, 0.75);
  });
  $('#howto').textContent = 'Touch where you want to fly, or hold the arrow keys. Pick up the parcel and follow the dots.';
}
