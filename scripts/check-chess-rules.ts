// Checks the chess rules by counting every possible position a few moves ahead,
// against the known right answers:  node scripts/check-chess-rules.ts
import { Chess, START } from '../src/games/chess-core.ts';

const count = (game: Chess, depth: number): number => {
  if (!depth) return 1;
  let n = 0;
  for (const m of game.candidates(false))
    if (game.play(m)) {
      n += count(game, depth - 1);
      game.undo();
    }
  return n;
};
const known: [string, number, number][] = [
  [START, 4, 197281],
  ['r3k2r/p1ppqpb1/bn2pnp1/3PN3/1p2P3/2N2Q1p/PPPBBPPP/R3K2R w KQkq - 0 1', 3, 97862],
  ['8/2p5/3p4/KP5r/1R3p1k/8/4P1P1/8 w - - 0 1', 5, 674624],
  ['r3k2r/Pppp1ppp/1b3nbN/nP6/BBP1P3/q4N2/Pp1P2PP/R2Q1RK1 w kq - 0 1', 4, 422333],
  ['rnbq1k1r/pp1Pbppp/2p5/8/2B5/8/PPP1NnPP/RNBQK2R w KQ - 1 8', 3, 62379],
  ['r4rk1/1pp1qppp/p1np1n2/2b1p1B1/2B1P1b1/P1NP1N2/1PP1QPPP/R4RK1 w - - 0 10', 3, 89890],
];
let bad = 0;
for (const [fen, depth, right] of known) {
  const game = new Chess(fen);
  const before = [game.a, game.b, game.middle, game.late, game.phase, game.board.join()].join();
  const n = count(game, depth);
  const same = before === [game.a, game.b, game.middle, game.late, game.phase, game.board.join()].join();
  if (n !== right || !same) bad++;
  console.log(`${n === right && same ? 'ok ' : 'BAD'} ${n} (should be ${right})`);
}
const ends: [string, string][] = [
  ['rnb1kbnr/pppp1ppp/8/4p3/6Pq/5P2/PPPPP2P/RNBQKBNR w KQkq - 1 3', 'checkmate'],
  ['7k/5Q2/6K1/8/8/8/8/8 b - - 0 1', 'stalemate'],
  ['7k/8/6K1/8/8/8/8/5B2 b - - 0 1', 'bare'],
  ['7k/8/6K1/8/8/8/8/5R2 b - - 0 1', ''],
];
for (const [fen, right] of ends) if (new Chess(fen).result() !== right) bad++, console.log(`BAD ending: ${fen} gave ${new Chess(fen).result()}`);
console.log(bad ? `${bad} wrong` : 'All the rules are right');
process.exit(bad ? 1 : 0);
