// Runs the computer player on its own, so the page never freezes while it thinks.
import { Chess } from './chess-core';
import { rivals, think } from './chess-brain';

addEventListener('message', (e: MessageEvent<{ id: number; moves: number[]; level: number }>) => {
  const { id, moves, level } = e.data;
  const game = new Chess();
  for (const m of moves) game.play(m);
  postMessage({ id, move: think(game, rivals[level]) });
});
