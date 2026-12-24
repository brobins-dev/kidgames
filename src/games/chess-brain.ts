// The computer player: looks ahead through possible moves and picks one.
import { Chess, fromOf, promoOf, toOf } from './chess-core.ts';

export interface Rival { name: string; about: string; depth: number; ms: number; wobble: number; slip: number; careful: boolean; book: boolean }
// wobble: how fuzzy its judgement is (100 is one pawn). slip: how often it plays any old move.
// careful: whether it checks for captures at the end of its thinking.
export const rivals: Rival[] = [
  { name: 'Duckling', about: 'Just learning the moves', depth: 1, ms: 300, wobble: 220, slip: 0.3, careful: false, book: false },
  { name: 'Rabbit', about: 'Quick, but forgetful', depth: 1, ms: 300, wobble: 110, slip: 0.1, careful: false, book: false },
  { name: 'Hedgehog', about: 'Guards its pieces, mostly', depth: 1, ms: 300, wobble: 190, slip: 0.2, careful: true, book: false },
  { name: 'Otter', about: 'Plays nicely, misses tricks', depth: 2, ms: 400, wobble: 130, slip: 0.08, careful: true, book: false },
  { name: 'Fox', about: 'Sneaky. Watch your pieces', depth: 2, ms: 400, wobble: 55, slip: 0.02, careful: true, book: true },
  { name: 'Badger', about: 'Tough, and hard to trick', depth: 3, ms: 700, wobble: 25, slip: 0, careful: true, book: true },
  { name: 'Owl', about: 'Thinks well ahead', depth: 5, ms: 1000, wobble: 8, slip: 0, careful: true, book: true },
  { name: 'Dragon', about: 'As strong as we can make it', depth: 40, ms: 2200, wobble: 0, slip: 0, careful: true, book: true },
];

// Well-known ways to start, so games don't all begin the same.
const BOOK = `
e2e4 e7e5 g1f3 b8c6 f1b5 a7a6 b5a4 g8f6 e1g1 f8e7
e2e4 e7e5 g1f3 b8c6 f1c4 f8c5 c2c3 g8f6 d2d3 d7d6
e2e4 e7e5 g1f3 b8c6 f1c4 g8f6 d2d3 f8c5 e1g1 d7d6
e2e4 e7e5 g1f3 b8c6 d2d4 e5d4 f3d4 g8f6 b1c3 f8b4
e2e4 e7e5 b1c3 g8f6 f1c4 b8c6 d2d3 f8b4
e2e4 e7e5 g1f3 g8f6 f3e5 d7d6 e5f3 f6e4 d2d4 d6d5
e2e4 c7c5 g1f3 d7d6 d2d4 c5d4 f3d4 g8f6 b1c3 a7a6
e2e4 c7c5 g1f3 b8c6 d2d4 c5d4 f3d4 g8f6 b1c3 d7d6
e2e4 c7c5 b1c3 b8c6 g2g3 g7g6 f1g2 f8g7
e2e4 e7e6 d2d4 d7d5 b1c3 g8f6 e4e5 f6d7
e2e4 e7e6 d2d4 d7d5 e4e5 c7c5 c2c3 b8c6 g1f3
e2e4 c7c6 d2d4 d7d5 b1c3 d5e4 c3e4 c8f5 e4g3 f5g6
e2e4 c7c6 d2d4 d7d5 e4e5 c8f5 g1f3 e7e6
e2e4 d7d5 e4d5 d8d5 b1c3 d5a5 d2d4 g8f6
d2d4 d7d5 c2c4 e7e6 b1c3 g8f6 c1g5 f8e7 e2e3 e8g8
d2d4 d7d5 c2c4 c7c6 g1f3 g8f6 b1c3 d5c4 a2a4 c8f5
d2d4 d7d5 g1f3 g8f6 c1f4 e7e6 e2e3 c7c5 c2c3 b8c6
d2d4 g8f6 c2c4 g7g6 b1c3 f8g7 e2e4 d7d6 g1f3 e8g8
d2d4 g8f6 c2c4 e7e6 b1c3 f8b4 e2e3 e8g8 f1d3 d7d5
d2d4 g8f6 c2c4 e7e6 g1f3 b7b6 g2g3 c8b7 f1g2 f8e7
c2c4 e7e5 b1c3 g8f6 g1f3 b8c6 g2g3 d7d5
g1f3 d7d5 g2g3 g8f6 f1g2 e7e6 e1g1 f8e7
`.trim().split('\n');

const at = (text: string) => (8 - Number(text[1])) * 16 + 'abcdefgh'.indexOf(text[0]);
const plain = (m: number) => 'abcdefgh'[fromOf(m) & 7] + (8 - (fromOf(m) >> 4)) + 'abcdefgh'[toOf(m) & 7] + (8 - (toOf(m) >> 4));

const MATE = 30000;
const SIZE = 1 << 18;
const keys = new Int32Array(SIZE);
const best = new Int32Array(SIZE);
const info = new Int32Array(SIZE); // score + 32768, depth and kind packed together
const killers = new Int32Array(256);
const history = new Int32Array(13 * 128);
let game = new Chess();
let stopAt = 0;
let nodes = 0;
class OutOfTime extends Error {}

function order(moves: number[], first: number, ply: number) {
  const { board } = game;
  const rank = moves.map((m) => {
    if (m === first) return 1e9;
    const taken = Math.abs(board[toOf(m)]);
    if (taken || promoOf(m)) return 1e8 + (taken + promoOf(m)) * 100 - Math.abs(board[fromOf(m)]);
    if (m === killers[ply * 2] || m === killers[ply * 2 + 1]) return 9e7;
    return history[(board[fromOf(m)] + 6) * 128 + toOf(m)];
  });
  return moves.map((_, i) => i).sort((a, b) => rank[b] - rank[a]).map((i) => moves[i]);
}

const tick = () => {
  if ((++nodes & 1023) === 0 && performance.now() > stopAt) throw new OutOfTime();
};

/** Follow captures until things are quiet. */
function settle(alpha: number, beta: number, ply: number): number {
  tick();
  const check = game.inCheck();
  if (!check) {
    const now = game.score();
    if (now >= beta) return now;
    alpha = Math.max(alpha, now);
    if (now + 1100 < alpha) return now;
  } else if (ply > 60) return game.score();
  let any = false;
  for (const m of order(game.candidates(!check), 0, ply)) {
    if (!game.play(m)) continue;
    any = true;
    const value = -settle(-beta, -alpha, ply + 1);
    game.undo();
    if (value >= beta) return value;
    alpha = Math.max(alpha, value);
  }
  return check && !any ? ply - MATE : alpha;
}

function look(depth: number, alpha: number, beta: number, ply: number, canPass: boolean, careful: boolean): number {
  if (ply && (game.half >= 100 || game.repeats() || game.bare())) return 0;
  const check = game.inCheck();
  if (check && ply < 40) depth++;
  if (depth <= 0) return careful ? settle(alpha, beta, ply) : (tick(), game.score());
  tick();
  const slot = game.a & (SIZE - 1);
  let first = 0;
  if (keys[slot] === game.b) {
    first = best[slot];
    const saved = info[slot];
    const kind = saved & 3;
    if (((saved >> 2) & 127) >= depth && beta - alpha === 1 && ply) {
      let value = (saved >>> 9) - 32768;
      if (value > MATE - 500) value -= ply;
      if (value < 500 - MATE) value += ply;
      if (kind === 1 || (kind === 2 && value >= beta) || (kind === 3 && value <= alpha)) return value;
    }
  }
  if (canPass && !check && depth >= 3 && beta - alpha === 1 && game.phase > 6 && game.score() >= beta) {
    game.pass();
    const value = -look(depth - 3 - (depth > 6 ? 1 : 0), -beta, -beta + 1, ply + 1, false, careful);
    game.unpass();
    if (value >= beta) return value > MATE - 500 ? beta : value;
  }
  const began = alpha;
  let top = -MATE * 2;
  let choice = 0;
  let tried = 0;
  for (const m of order(game.candidates(false), first, ply)) {
    const quiet = !game.board[toOf(m)] && !promoOf(m);
    const piece = game.board[fromOf(m)];
    if (!game.play(m)) continue;
    tried++;
    let value: number;
    if (tried === 1) value = -look(depth - 1, -beta, -alpha, ply + 1, true, careful);
    else {
      const less = quiet && depth >= 3 && tried > 4 && !check ? (tried > 12 ? 2 : 1) : 0;
      value = -look(depth - 1 - less, -alpha - 1, -alpha, ply + 1, true, careful);
      if (value > alpha && less) value = -look(depth - 1, -alpha - 1, -alpha, ply + 1, true, careful);
      if (value > alpha && value < beta) value = -look(depth - 1, -beta, -alpha, ply + 1, true, careful);
    }
    game.undo();
    if (value > top) {
      top = value;
      choice = m;
    }
    alpha = Math.max(alpha, value);
    if (alpha >= beta) {
      if (quiet) {
        if (killers[ply * 2] !== m) {
          killers[ply * 2 + 1] = killers[ply * 2];
          killers[ply * 2] = m;
        }
        history[(piece + 6) * 128 + toOf(m)] += depth * depth;
      }
      break;
    }
  }
  if (!tried) return check ? ply - MATE : 0;
  let keep = top;
  if (keep > MATE - 500) keep += ply;
  if (keep < 500 - MATE) keep -= ply;
  keys[slot] = game.b;
  best[slot] = choice;
  info[slot] = ((keep + 32768) << 9) | (Math.min(127, depth) << 2) | (top >= beta ? 2 : top <= began ? 3 : 1);
  return top;
}

/** Choose a move for the side to play. `random` can be swapped out for testing. */
export function think(position: Chess, rival: Rival, random = Math.random) {
  game = position;
  const legal = game.legal();
  if (legal.length < 2) return legal[0] ?? 0;
  const deep = game.past.length;
  if (rival.book && deep < 10) {
    const sofar = game.past.map((p) => plain(p.move)).join(' ');
    const lines = BOOK.filter((l) => l.startsWith(sofar) && l.length > sofar.length).map((l) => l.slice(sofar.length).trim().slice(0, 4));
    const pick = lines[Math.floor(random() * lines.length)];
    const found = pick && legal.find((m) => fromOf(m) === at(pick) && toOf(m) === at(pick.slice(2)));
    if (found) return found;
  }
  if (random() < rival.slip) return legal[Math.floor(random() * legal.length)];
  keys.fill(0);
  history.fill(0);
  killers.fill(0);
  nodes = 0;
  stopAt = performance.now() + rival.ms;
  let ranked = order(legal, 0, 0).map((move) => ({ move, value: 0 }));
  try {
    for (let depth = 1; depth <= rival.depth; depth++) {
      const next: typeof ranked = [];
      let alpha = -MATE * 2;
      for (const { move } of ranked) {
        game.play(move);
        // With a wobble, every move needs its own true score. Without, only the best one does.
        let value: number;
        if (rival.wobble || !next.length) value = -look(depth - 1, -MATE * 2, MATE * 2, 1, true, rival.careful);
        else {
          value = -look(depth - 1, -alpha - 1, -alpha, 1, true, rival.careful);
          if (value > alpha) value = -look(depth - 1, -MATE * 2, -alpha, 1, true, rival.careful);
        }
        game.undo();
        next.push({ move, value });
        if (value > alpha) {
          alpha = value;
          // Keep the best so far at the front, in case time runs out.
          if (depth > 1) ranked = [{ move, value }, ...ranked.filter((r) => r.move !== move)];
        }
      }
      ranked = next.sort((a, b) => b.value - a.value);
      if (Math.abs(ranked[0].value) > MATE - 500 || performance.now() > stopAt - rival.ms * 0.45) break;
    }
  } catch (e) {
    if (!(e instanceof OutOfTime)) throw e;
    while (game.past.length > deep) game.past.at(-1)!.move ? game.undo() : game.unpass();
  }
  if (!rival.wobble) return ranked[0].move;
  const fuzzy = ranked.map((r) => ({ move: r.move, value: r.value + (random() + random() - 1) * rival.wobble }));
  return fuzzy.sort((a, b) => b.value - a.value)[0].move;
}
export const thoughts = () => nodes;
