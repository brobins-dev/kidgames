// Plays every Marble Meadow course to check it can be finished within par:
//   node scripts/check-marble-courses.ts
import { courses, roll, TOP_SPEED, type Course } from '../src/games/marble-core.ts';

function shoot(course: Course, x: number, y: number, angle: number, power: number) {
  const m = { x, y, vx: Math.cos(angle) * power * TOP_SPEED, vy: Math.sin(angle) * power * TOP_SPEED };
  for (let i = 0; i < 2400; i++) {
    const event = roll(course, m);
    if (event === 'in' || event === 'splash') return { ...m, event };
    if (event === 'stop') break;
  }
  return { ...m, event: 'stop' };
}
let bad = 0;
courses.forEach((course, n) => {
  let places = [{ x: course.from[0], y: course.from[1] }];
  let shots = 0;
  let sinks = 0;
  while (!sinks && ++shots <= 6) {
    const next = new Map<string, { x: number; y: number }>();
    // One way in is enough: stop looking as soon as it is found.
    search: for (const p of places)
      for (let a = 0; a < 90; a++)
        for (const power of [0.3, 0.45, 0.6, 0.8, 1]) {
          const end = shoot(course, p.x, p.y, (a / 90) * Math.PI * 2, power);
          if (end.event === 'in') {
            sinks++;
            break search;
          }
          if (end.event === 'stop') next.set(`${Math.round(end.x / 5)},${Math.round(end.y / 5)}`, end);
        }
    places = [...next.values()];
  }
  const ok = shots < course.par;
  if (!ok) bad++;
  console.log(`Course ${n + 1}: can be done in ${shots}, par ${course.par}${ok ? '' : '  <-- too hard'}`);
});
process.exit(bad ? 1 : 0);
