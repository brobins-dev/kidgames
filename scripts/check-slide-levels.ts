// Plays all 25 waterslide levels, with quick and slow reactions, to prove each one can be finished with three stars.
// Run: node scripts/check-slide-levels.ts
import { laneOf, makeLevel, NAMES, Ride } from '../src/games/slide-core.ts';

let bad = 0;
for (let n = 0; n < 25; n++) {
  const level = makeLevel(n);
  const line: string[] = [];
  // Seconds late, and frames a second: a sharp player, a slower one, and a slow device
  for (const [late, fps, stars] of [[0, 60, 3], [0.13, 60, 3], [0.08, 30, 3], [0.26, 60, 1]] as const) {
    const ride = new Ride(level);
    let turn = 0;
    let time = 0;
    let ends = '';
    while (!ride.over && time < 200) {
      const s = ride.s - ride.speed * late;
      while (turn < level.route.length && level.route[turn][0] <= s) {
        const to = level.route[turn++][1];
        // After a tunnel she starts in the middle again, which isn't a turn
        while (ride.lane !== to && ride.steer(Math.sign(to - ride.lane)));
      }
      ride.step(1 / fps, (h) => (ends = h.what));
      time += 1 / fps;
    }
    const ok = ends === 'end' && ride.stars >= stars;
    if (!ok) bad++;
    line.push(`${ok ? '' : 'BAD '}${ride.stars}★ ${ride.shells}/${level.shells} ${ride.bumps ? ride.bumps + ' bumps' : ''}`);
    if (!late) line.push(`${time.toFixed(0)}s`);
  }
  // Nothing may sit in the clear stretch before a split, or inside a tunnel
  for (const f of level.forks) for (const x of level.things) if (x.kind === 'block' && x.s > f.s - level.speed * 1.9 && x.s < f.s + level.speed * 2) (bad++, line.push('BAD block near tunnel'));
  // Rows never block every lane unless there's a ramp just before
  const rows = new Map<number, Set<number>>();
  for (const x of level.things) if (x.kind === 'block') rows.set(x.s, (rows.get(x.s) ?? new Set()).add(Math.round(laneOf(x, 0))));
  for (const [s, lanes] of rows) if (lanes.size === 3 && !level.things.some((x) => x.kind === 'ramp' && s - x.s > 0 && s - x.s < level.speed)) (bad++, line.push('BAD wall'));
  console.log(String(n + 1).padStart(2), NAMES[n].padEnd(18), `${level.speed.toFixed(1)}m/s ${level.length.toFixed(0)}m rows ${rows.size} splits ${level.forks.length} |`, line.join(' | '));
}
console.log(bad ? `${bad} PROBLEMS` : 'All 25 levels can be finished with three stars.');
process.exit(bad ? 1 : 0);
