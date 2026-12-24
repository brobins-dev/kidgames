// The meadow courses and how a marble rolls. Shared by the game and by scripts/check-marble-courses.ts.
// Courses are 60 wide and 90 long. The marble starts near the bottom.
export const W = 60;
export const H = 90;
export const BALL = 2;
export const HOLE = 3.3;
export const TOP_SPEED = 135;
export const STEP = 1 / 120;

type Box = [x: number, y: number, w: number, h: number];
type Round = [x: number, y: number, r: number];
export interface Course { from: [number, number]; hole: [number, number]; par: number; logs?: Box[]; ponds?: Box[]; long?: Box[]; caps?: Round[] }

export const courses: Course[] = [
  { from: [30, 78], hole: [30, 22], par: 2 },
  { from: [30, 80], hole: [30, 18], par: 3, logs: [[18, 46, 24, 4]] },
  { from: [46, 80], hole: [14, 20], par: 3, logs: [[0, 48, 38, 4]] },
  { from: [30, 80], hole: [30, 14], par: 3, long: [[0, 34, 60, 22]] },
  { from: [12, 80], hole: [48, 12], par: 4, logs: [[0, 60, 36, 4], [24, 34, 36, 4]] },
  { from: [30, 80], hole: [30, 15], par: 3, caps: [[19, 50, 4], [41, 50, 4], [30, 36, 4]] },
  { from: [30, 80], hole: [30, 14], par: 3, ponds: [[14, 36, 32, 14]] },
  { from: [12, 78], hole: [48, 78], par: 4, logs: [[28, 28, 4, 62]] },
  { from: [30, 80], hole: [30, 28], par: 3, ponds: [[14, 12, 32, 6], [14, 18, 6, 22], [40, 18, 6, 22]], caps: [[30, 56, 4]] },
  { from: [10, 82], hole: [10, 11], par: 5, logs: [[0, 66, 42, 4], [18, 44, 42, 4], [0, 22, 42, 4]] },
  { from: [30, 82], hole: [30, 38], par: 4, logs: [[17, 46, 26, 3], [17, 26, 3, 20], [40, 26, 3, 20]] },
  { from: [50, 80], hole: [12, 14], par: 4, ponds: [[0, 40, 26, 10], [36, 22, 24, 10]], caps: [[32, 56, 4], [22, 26, 4]] },
  { from: [30, 82], hole: [48, 14], par: 4, logs: [[0, 60, 22, 4], [38, 60, 22, 4], [0, 34, 10, 4], [26, 34, 34, 4]], long: [[26, 38, 34, 10]] },
  { from: [30, 82], hole: [30, 45], par: 4, ponds: [[16, 58, 28, 5]], caps: [[16, 45, 3.5], [44, 45, 3.5], [22, 30, 3.5], [38, 30, 3.5]] },
  { from: [8, 82], hole: [30, 48], par: 5, logs: [[16, 20, 4, 70], [20, 20, 26, 4], [42, 24, 4, 44]] },
  { from: [30, 82], hole: [30, 10], par: 4, logs: [[8, 62, 16, 4], [36, 62, 16, 4]], ponds: [[24, 40, 12, 10]], caps: [[10, 38, 4], [50, 38, 4]], long: [[14, 18, 32, 8]] },
  { from: [8, 80], hole: [52, 80], par: 5, logs: [[18, 24, 4, 66], [38, 0, 4, 64]], ponds: [[22, 78, 10, 12]], caps: [[9, 12, 3.5]] },
  { from: [30, 84], hole: [30, 12], par: 5, logs: [[0, 68, 24, 3], [36, 68, 24, 3], [14, 48, 32, 3], [18, 20, 3, 14], [39, 20, 3, 14]], ponds: [[0, 30, 12, 8], [48, 30, 12, 8]], caps: [[30, 33, 3.5]], long: [[21, 18, 18, 10]] },
];

export interface Marble { x: number; y: number; vx: number; vy: number }
const inside = (m: Marble, [x, y, w, h]: Box) => m.x > x && m.x < x + w && m.y > y && m.y < y + h;

/** Roll the marble for one small step. Says if something happened. */
export function roll(course: Course, m: Marble): '' | 'bump' | 'boing' | 'splash' | 'in' | 'stop' {
  let event: '' | 'bump' | 'boing' = '';
  m.x += m.vx * STEP;
  m.y += m.vy * STEP;
  const bounce = (nx: number, ny: number, spring: number) => {
    const into = m.vx * nx + m.vy * ny;
    if (into >= 0) return false;
    m.vx -= (1 + spring) * into * nx;
    m.vy -= (1 + spring) * into * ny;
    return into < -8;
  };
  for (const [hit, nx, ny] of [[m.x < BALL, 1, 0], [m.x > W - BALL, -1, 0], [m.y < BALL, 0, 1], [m.y > H - BALL, 0, -1]] as const)
    if (hit && bounce(nx, ny, 0.8)) event = 'bump';
  m.x = Math.max(BALL, Math.min(W - BALL, m.x));
  m.y = Math.max(BALL, Math.min(H - BALL, m.y));
  for (const [x, y, w, h] of course.logs ?? []) {
    const dx = m.x - Math.max(x, Math.min(x + w, m.x));
    const dy = m.y - Math.max(y, Math.min(y + h, m.y));
    const far = Math.hypot(dx, dy);
    if (far >= BALL || !far) continue;
    m.x += (dx / far) * (BALL - far);
    m.y += (dy / far) * (BALL - far);
    if (bounce(dx / far, dy / far, 0.8)) event = 'bump';
  }
  for (const [x, y, r] of course.caps ?? []) {
    const far = Math.hypot(m.x - x, m.y - y);
    if (far >= BALL + r || !far) continue;
    const nx = (m.x - x) / far;
    const ny = (m.y - y) / far;
    m.x = x + nx * (BALL + r);
    m.y = y + ny * (BALL + r);
    if (bounce(nx, ny, 1.15)) event = 'boing';
  }
  const speed = Math.hypot(m.vx, m.vy);
  if (Math.hypot(m.x - course.hole[0], m.y - course.hole[1]) < HOLE && speed < 80) return 'in';
  if (course.ponds?.some((p) => inside(m, p))) return 'splash';
  const drag = (26 + speed * 0.6) * (course.long?.some((p) => inside(m, p)) ? 3.5 : 1);
  const slower = Math.max(0, speed - drag * STEP);
  if (slower < 0.5) return 'stop';
  const cap = Math.min(slower, TOP_SPEED * 1.2);
  m.vx *= cap / speed;
  m.vy *= cap / speed;
  return event;
}
