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
      while (turn < level.route.length && level.route[turn].s <= s) {
        const move = level.route[turn++];
        if (move.do === 'hop') ride.jump();
        else if (move.do === 'loop') ride.steer(move.to);
        // After a tunnel she starts in the middle again, which isn't a turn
        else if (move.do === 'lane') while (ride.lane !== move.to && ride.steer(Math.sign(move.to - ride.lane)));
      }
      ride.step(1 / fps, (h) => (ends = h.what));
      time += 1 / fps;
    }
    const ok = ends === 'end' && ride.stars >= stars;
    if (!ok) bad++;
    line.push(`${ok ? '' : 'BAD '}${ride.stars}★ ${ride.shells}/${level.shells}${ride.bumps ? ` ${ride.bumps} bumps` : ''}`);
    if (!late && (ride.loops !== level.loops.length || ride.shells < level.shells * 0.97)) (bad++, line.push(`BAD ${ride.loops} of ${level.loops.length} loops`));
    if (!late) line.push(`${time.toFixed(0)}s`);
  }
  // Nothing may sit in the clear stretch before a split, or inside a tunnel
  for (const f of level.forks) for (const x of level.things) if (x.kind === 'block' && x.s > f.s - level.speed * 1.9 && x.s < f.s + level.speed * 2) (bad++, line.push('BAD block near tunnel'));
  // Someone who never loops can still get every star, except where there's something in the tube to get over
  const round = level.things.filter((x) => x.kind === 'shell' && x.way).length;
  if (n < 5 && round > level.shells * 0.2) (bad++, line.push(`BAD ${round} shells need a loop`));
  // A tube has room before it, and never runs into a split or the finish
  for (const t of level.tubes) {
    if (level.forks.some((f) => t.end > f.s - 36 && t.s < f.s + level.speed * 2.4) || t.end > level.length - level.speed * 1.5) (bad++, line.push('BAD tube in the way'));
    for (const x of level.things) if (x.kind === 'block' && x.s > t.s - level.speed * 0.6 && x.s < t.end + level.speed * 0.5 && !(x.lane === 0 && level.loops.some((l) => x.s > l.s && x.s < l.s + level.speed * 1.3))) (bad++, line.push('BAD block by a tube'));
  }
  // Rows never block every lane unless there's a ramp just before, or room to jump
  const rows = new Map<number, Set<number>>();
  for (const x of level.things) if (x.kind === 'block') rows.set(x.s, (rows.get(x.s) ?? new Set()).add(Math.round(laneOf(x, 0))));
  for (const [s, lanes] of rows) if (lanes.size === 3 && !level.things.some((x) => x.kind === 'ramp' && s - x.s > 0 && s - x.s < level.speed) && !level.route.some((x) => x.do === 'hop' && s - x.s > 0 && s - x.s < level.speed * 0.6)) (bad++, line.push('BAD wall'));
  console.log(String(n + 1).padStart(2), NAMES[n].padEnd(18), `${level.speed.toFixed(1)}m/s ${level.length.toFixed(0)}m rows ${rows.size} splits ${level.forks.length} tubes ${level.tubes.length} jumps ${level.route.filter((x) => x.do === 'hop').length} |`, line.join(' | '));
}
console.log(bad ? `${bad} PROBLEMS` : 'All 25 levels can be finished with three stars.');
process.exit(bad ? 1 : 0);
