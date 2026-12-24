// Plays each chess opponent against the next one up, to check they really get harder:
//   node scripts/check-chess-rivals.ts [which pair, 0 to 6] [seconds]
import { Chess } from '../src/games/chess-core.ts';
import { rivals, think } from '../src/games/chess-brain.ts';

const pair = Number(process.argv[2] ?? 0);
const until = performance.now() + Number(process.argv[3] ?? 45) * 1000;
const quick = (r: (typeof rivals)[number]) => ({ ...r, ms: Math.min(r.ms, 160) }); // shorter thinking, to fit more games in
const [low, high] = [quick(rivals[pair]), quick(rivals[pair + 1])];
let points = 0;
let games = 0;
const ends: Record<string, number> = {};
while (performance.now() < until && games < 40) {
  const game = new Chess();
  const highSide = games % 2 ? -1 : 1;
  let end = '';
  while (!(end = game.result()) && game.past.length < 240) {
    const move = think(game, game.side === highSide ? high : low);
    if (!game.play(move)) throw new Error('Tried a move that breaks the rules');
  }
  games++;
  points += end === 'checkmate' ? (game.side === highSide ? 0 : 1) : 0.5;
  ends[end || 'long'] = (ends[end || 'long'] ?? 0) + 1;
}
console.log(`${high.name} scored ${points} out of ${games} against ${low.name}`, JSON.stringify(ends));
process.exit(points / games > 0.55 ? 0 : 1);
