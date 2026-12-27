import { Chess, fromOf, isCastle, promoOf, squareName, takenAt, toOf, type Side } from './chess-core';
import { rivals } from './chess-brain';
import { $, el, goHome, hud, nearestOpen, onKeys, padlock, play, popup, popupOpen, puzzleFrame, say, shape, store, unlocked } from './shared';

const NAMES = ['', 'pawn', 'knight', 'bishop', 'rook', 'queen', 'king'];
const WORTH = [0, 1, 3, 3, 5, 9, 0];
const FOOT = 'M20 80Q20 76 25 76H75Q80 76 80 80V88Q80 91 77 91H23Q20 91 20 88Z';
// Our own drawings of the six pieces
const ART: string[][] = [[],
  ['M50 20A14 14 0 0 1 58 45.500L64 50V54H57Q58 68 70 76H30Q42 68 43 54H36V50L42 45.500A14 14 0 0 1 50 20Z', FOOT],
  ['M42 24L43 11L54 20Q82 28 76 76H29Q30 60 47 49Q38 50 31 57Q25 62 20 56Q16 51 21 44L36 27Q39 24 42 24Z', FOOT],
  ['M50 8A5.5 5.5 0 0 1 54 17.500Q72 34 62 52H66V58H58Q59 70 70 76H30Q41 70 42 58H34V52H38Q28 34 46 17.500A5.5 5.5 0 0 1 50 8Z', FOOT],
  ['M25 16H37V25H44V16H56V25H63V16H75V38L66 44V68L71 76H29L34 68V44L25 38Z', FOOT],
  ['M50 9A5.5 5.5 0 0 1 53 19L59 43L71 25A5.5 5.5 0 1 1 77 28L70 60Q68 68 74 76H26Q32 68 30 60L23 28A5.5 5.5 0 1 1 29 25L41 43L47 19A5.5 5.5 0 0 1 50 9Z', FOOT],
  ['M46 6H54V13H61V21H54V29Q82 24 80 42Q78 56 68 64L72 76H28L32 64Q22 56 20 42Q18 24 46 29V21H39V13H46Z', FOOT],
];
const EXTRA: string[] = ['', 'M36 52H64', 'M34 45Q50 40 58 28M36 36h.1', 'M50 26V40M43 33H57', 'M34 44H66M34 68H66', 'M31 62Q50 56 69 62', 'M32 64Q50 58 68 64M50 32V50'];

const drawPiece = (piece: number) =>
  shape('svg', { viewBox: '0 0 100 100', 'data-piece': piece, class: `piece ${piece > 0 ? 'white' : 'black'}`, 'aria-hidden': 'true' }, ...ART[Math.abs(piece)].map((d) => shape('path', { d })), shape('path', { d: EXTRA[Math.abs(piece)], class: 'detail' }));

interface Saved { moves: number[]; me: Side; level: number; hints?: number }

const HINTS = 2; // for each game

export default function start(root: HTMLElement) {
  const wins = store.get<Record<string, number>>('chess:wins', {});
  let game = new Chess();
  let me: Side = 1;
  let level = 1;
  let written: string[] = [];
  let legal: number[] = [];
  let picked = -1;
  let last = 0;
  let over = false;
  let hintsLeft = HINTS;
  let hinted: number[] = [];
  let job = 0;
  let asking: 'move' | 'hint' | '' = '';
  let drag: { from: number; x: number; y: number; moved: boolean; was: boolean } | null = null;

  const { board, tools, button } = puzzleFrame(root);
  const theirs = el('div', 'taken');
  const mine = el('div', 'taken');
  const record = el('p', 'record');
  root.querySelector('.board-area')!.before(theirs);
  tools.before(mine, record);
  button('New game', chooseGame);
  const hint = button('Hint', () => {
    if (over || game.side !== me || asking) return;
    if (hinted.length) return showHint(); // still the same turn, so it's free
    if (!hintsLeft) return;
    note('Let me think…');
    ask('hint');
  });

  // ---- the computer player, thinking in the background
  let worker: Worker;
  function hire() {
    worker = new Worker(new URL('./chess-worker.ts', import.meta.url), { type: 'module' });
    worker.onmessage = (e: MessageEvent<{ id: number; move: number }>) => {
      if (e.data.id !== job) return;
      const why = asking;
      asking = '';
      if (over) return;
      if (why === 'hint') {
        hinted = [fromOf(e.data.move), toOf(e.data.move)];
        picked = -1;
        hintsLeft--;
        save();
        draw();
        showHint();
      } else if (why === 'move') {
        const pause = Math.max(0, 450 - (performance.now() - askedAt));
        const id = job;
        setTimeout(() => id === job && glide(e.data.move, () => id === job && makeMove(e.data.move)), pause);
      }
    };
    worker.onerror = () => {
      asking = '';
      note('The computer player could not start. Try opening the game again.');
    };
  }
  let askedAt = 0;
  function ask(why: 'move' | 'hint') {
    asking = why;
    askedAt = performance.now();
    worker.postMessage({ id: ++job, moves: game.past.map((p) => p.move), level: why === 'hint' ? rivals.length - 2 : level });
  }
  /** Forget whatever the computer was thinking about. */
  function interrupt() {
    job++;
    settle();
    if (asking) {
      worker.terminate();
      hire();
    }
    asking = '';
  }

  const note = (text: string) => {
    $('#howto').textContent = text;
    say(text);
  };
  const showHint = () => note(`Try moving the ${NAMES[Math.abs(game.board[hinted[0]])]} from ${squareName(hinted[0])} to ${squareName(hinted[1])}. ${hintsLeft ? `You have ${hintsLeft} hint left.` : 'That was your last hint.'}`);
  const save = () => store.set('chess:game', over ? null : { moves: game.past.map((p) => p.move), me, level, hints: hintsLeft });

  function begin(newLevel: number, side: Side, moves: number[] = [], hints = HINTS) {
    interrupt();
    // Rivals open one at a time, but a game that's already going can be finished
    level = moves.length ? newLevel : nearestOpen(wins, newLevel);
    me = side;
    hintsLeft = hints;
    layBoard();
    game = new Chess();
    written = [];
    last = 0;
    over = false;
    for (const m of moves) {
      // Only trust a saved game if every move in it is allowed.
      if (!game.legal().includes(m)) break;
      written.push(game.write(m));
      game.play(m);
      last = m;
    }
    store.set('chess:setup', { level, me });
    next();
  }

  function next() {
    legal = game.legal();
    picked = -1;
    hinted = [];
    const end = game.result();
    over = !!end;
    save();
    draw();
    if (end) return finish(end);
    const check = game.inCheck();
    if (game.side === me) {
      note(`${theirMove()}${check ? 'Check! Your king is under attack.' : `Your turn.${written.length < 4 ? ' Tap a piece to see where it can go.' : ''}${written.length ? '' : ` You get ${HINTS} hints, and no taking moves back.`}`}`);
    } else {
      note(`${check ? 'Check! ' : ''}${rivals[level].name} is thinking…`);
      ask('move');
    }
  }

  /** The computer's last move, in words. */
  function theirMove() {
    const before = game.past.at(-1);
    if (!before) return '';
    const { move, taken } = before;
    const { name } = rivals[level];
    if (isCastle(move)) return `${name} castled: the king and a rook moved together. `;
    const promo = promoOf(move);
    const piece = NAMES[promo ? 1 : Math.abs(game.board[toOf(move)])];
    const did = taken ? `took your ${NAMES[Math.abs(taken)]} on ${squareName(takenAt(move, -me as Side))}` : `moved from ${squareName(fromOf(move))} to ${squareName(toOf(move))}`;
    return `${name}’s ${piece} ${did}${promo ? ` and became a ${NAMES[promo]}` : ''}. `;
  }

  // ---- showing the computer's move
  const trail = shape('svg', { viewBox: '0 0 8 8', class: 'trail', 'aria-hidden': 'true' });
  let moving: Animation[] = [];
  const still = matchMedia('(prefers-reduced-motion: reduce)');
  /** Column and row of a square as the player sees the board. */
  const spot = (s: number) => {
    const k = (s >> 4) * 8 + (s & 7);
    const seen = me === 1 ? k : 63 - k;
    return [seen % 8, seen >> 3];
  };
  /** An arrow along the move, with a burst where a piece was taken. */
  function mark(move: number, burst: number) {
    const [x, y] = spot(fromOf(move));
    const [toX, toY] = spot(toOf(move));
    const long = Math.hypot(toX - x, toY - y) - 0.4;
    const neck = long - 0.3;
    const turn = (Math.atan2(toY - y, toX - x) * 180) / Math.PI;
    trail.replaceChildren(shape('g', { transform: `translate(${x + 0.5} ${y + 0.5}) rotate(${turn})` },
      shape('path', { d: `M.13 -.08H${neck}V-.23L${long} 0L${neck} .23V.08H.13A.16 .16 0 1 1 .13 -.08Z` })));
    if (burst < 0) return;
    const [atX, atY] = spot(burst);
    const points = Array.from({ length: 24 }, (_, i) => {
      const far = i % 2 ? 0.37 : 0.5;
      return `${(atX + 0.5 + Math.sin(i * Math.PI / 12) * far).toFixed(3)} ${(atY + 0.5 - Math.cos(i * Math.PI / 12) * far).toFixed(3)}`;
    });
    trail.append(shape('path', { d: `M${points.join('L')}Z`, class: 'burst' }));
  }
  /** Stop anything on the move and put it back where the board says. */
  function settle() {
    moving.forEach((a) => a.cancel());
    moving = [];
    board.querySelectorAll('.lifted').forEach((art) => art.classList.remove('lifted'));
  }
  function slide(from: number, to: number, time: number) {
    const art = cellOf(from).querySelector<SVGElement>('.piece');
    if (!art) return;
    const [x, y] = spot(from);
    const [toX, toY] = spot(to);
    const there = `translate(${(toX - x) * 100}%, ${(toY - y) * 100}%)`;
    art.classList.add('lifted');
    moving.push(art.animate([
      { transform: 'none', easing: 'ease-out' },
      { transform: 'scale(1.25)', offset: 0.25, easing: 'ease-in-out' },
      { transform: `${there} scale(1.25)`, offset: 0.88, easing: 'ease-in' },
      { transform: there },
    ], { duration: time, fill: 'forwards' }));
  }
  /** Slide the computer's piece across the board, then carry on. */
  function glide(move: number, done: () => void) {
    if (still.matches) return done();
    const from = fromOf(move);
    const to = toOf(move);
    const [x, y] = spot(from);
    const [toX, toY] = spot(to);
    const time = 760 + Math.min(6, Math.hypot(toX - x, toY - y)) * 70;
    board.querySelectorAll('.last').forEach((cell) => cell.classList.remove('last'));
    cellOf(from).classList.add('last');
    mark(move, -1);
    slide(from, to, time);
    if (isCastle(move)) slide(to > from ? to + 1 : to - 2, to > from ? to - 1 : to + 1, time);
    const taken = cellOf(takenAt(move, game.side)).querySelector('.piece');
    // With no row of taken pieces to fly to (a sideways phone), it tips over instead.
    if (taken && !theirs.offsetWidth) moving.push(taken.animate([{}, { transform: 'none', opacity: 1, offset: 0.6 }, { transform: 'rotate(80deg) scale(.6)', opacity: 0 }], { duration: time, fill: 'forwards' }));
    setTimeout(done, time);
  }
  /** Send a piece the computer took from its square to the row of taken pieces. */
  function carryOff(piece: number, from: number) {
    const slot = [...theirs.querySelectorAll<SVGElement>('.piece')].find((art) => art.dataset.piece === String(piece));
    if (!slot || still.matches) return;
    const here = slot.getBoundingClientRect();
    const there = cellOf(from).getBoundingClientRect();
    if (!here.width) return; // no room for the row on a sideways phone
    const start = `translate(${there.x + there.width / 2 - here.x - here.width / 2}px, ${there.y + there.height / 2 - here.y - here.height / 2}px)`;
    const big = there.width / here.width;
    slot.classList.add('lifted');
    slot.animate([
      { transform: `${start} scale(${big})` },
      { transform: `${start} scale(${big * 1.3}) rotate(-14deg)`, offset: 0.25, easing: 'ease-in-out' },
      { transform: 'none' },
    ], { duration: 850 }).onfinish = () => slot.classList.remove('lifted');
  }

  function makeMove(move: number) {
    const takes = game.board[toOf(move)] !== 0;
    settle();
    written.push(game.write(move));
    game.play(move);
    last = move;
    play(game.inCheck() ? [520, 660] : takes ? [300, 220] : isCastle(move) ? [330, 330, 440] : [360], 0.08);
    next();
    const { taken } = game.past.at(-1)!;
    if (taken && game.side === me) carryOff(taken, takenAt(move, -me as Side));
  }

  function finish(end: string) {
    const rival = rivals[level];
    const won = end === 'checkmate' && game.side !== me;
    const why = { checkmate: '', stalemate: `${game.side === me ? 'You have' : `${rival.name} has`} no moves left, but the king is not in check. That is called stalemate.`, repeat: 'The same position came up three times.', fifty: 'Fifty moves went by with no pawn moves and nothing taken.', bare: 'There aren’t enough pieces left for a checkmate.' }[end] ?? '';
    if (won) store.set('chess:wins', Object.assign(wins, { [level]: (wins[level] ?? 0) + 1 }));
    const title = won ? 'Checkmate. You win!' : end === 'checkmate' ? `Checkmate. ${rival.name} wins` : 'It’s a draw!';
    note(title);
    draw();
    play(won ? [523, 659, 784, 1047] : [440, 392, 349], 0.16);
    const again = unlocked(wins, level) ? { label: 'Play again', run: () => begin(level, me) } : { label: 'New game', run: () => queueMicrotask(chooseGame) };
    const look = { label: 'Look at the board', run: () => {} };
    const mineNow = job;
    setTimeout(() => {
      if (mineNow !== job || !over) return;
      popup(title, [won ? `You beat ${rival.name} in ${Math.ceil(written.length / 2)} moves. Wins against ${rival.name}: ${wins[level]}.` : end === 'checkmate' ? 'Good game. Look at the board to see how it happened.' : why],
        won && level < rivals.length - 1 ? [{ label: `Play ${rivals[level + 1].name}`, run: () => begin(level + 1, me) }, again, look] : [again, look, goHome]);
    }, 1200);
  }

  function chooseGame() {
    if (popupOpen()) return;
    let side: Side = me;
    const sides = el('div', 'swap');
    sides.setAttribute('role', 'group');
    sides.setAttribute('aria-label', 'Which pieces do you want?');
    const options = ([1, -1] as const).map((s) => {
      const b = el('button', '', s === 1 ? 'Play white' : 'Play black');
      b.addEventListener('click', () => {
        side = s;
        show();
      });
      sides.append(b);
      return b;
    });
    const show = () => options.forEach((b, i) => b.setAttribute('aria-pressed', String((i === 0) === (side === 1))));
    show();
    const list = el('div', 'rivals');
    rivals.forEach((r, i) => {
      const b = el('button', '');
      const open = unlocked(wins, i);
      const mark = el('small', '', wins[i] ? `★ ${wins[i]}` : '');
      if (!open) mark.append(padlock());
      b.disabled = !open;
      b.append(el('strong', '', `${i + 1}. ${r.name}`), el('span', '', open ? r.about : `Beat ${rivals[i - 1].name} to unlock`), mark);
      if (wins[i]) b.setAttribute('aria-label', `${r.name}. ${r.about}. ${wins[i]} wins`);
      if (i === level) b.setAttribute('aria-current', 'true');
      b.addEventListener('click', () => {
        $<HTMLDialogElement>('#popup').close();
        begin(i, side);
      });
      list.append(b);
    });
    popup('Who do you want to play?', [sides, list], [{ label: 'Back to my game', run: () => {} }]);
  }

  // ---- drawing
  const squareAt = (i: number) => {
    const k = me === 1 ? i : 63 - i;
    return (k >> 3) * 16 + (k & 7);
  };
  const cellOf = (s: number) => $(`[data-square="${s}"]`, board);

  let cells: HTMLElement[] = [];
  function layBoard() {
    cells = Array.from({ length: 64 }, (_, i) => {
      const cell = el('button', 'square');
      const name = squareName(squareAt(i));
      // Numbers up the side and letters along the bottom, as on a real board
      if (i % 8 === 0) cell.append(el('span', 'rank', name[1]));
      if (i >= 56) cell.append(el('span', 'file', name[0]));
      return cell;
    });
    board.replaceChildren(...cells, trail);
  }
  function draw() {
    const targets = new Set(legal.filter((m) => fromOf(m) === picked).map(toOf));
    const checked = game.inCheck() ? game.king[game.side] : -1;
    cells.forEach((cell, i) => {
      const s = squareAt(i);
      const piece = game.board[s];
      cell.dataset.square = String(s);
      cell.className = `square ${((s >> 4) + s) & 1 ? 'deep' : 'pale'}`;
      if (last && (s === fromOf(last) || s === toOf(last))) cell.classList.add('last');
      if (s === picked) cell.classList.add('picked');
      if (hinted.includes(s)) cell.classList.add('hint');
      if (s === checked) cell.classList.add('check');
      if (targets.has(s)) cell.classList.add(piece ? 'take' : 'go');
      cell.setAttribute('aria-label', `${squareName(s)}, ${piece ? `${piece > 0 ? 'white' : 'black'} ${NAMES[Math.abs(piece)]}` : 'empty'}${targets.has(s) ? ', you can move here' : ''}`);
      const now = cell.querySelector<SVGElement>('.piece');
      if (now?.dataset.piece !== (piece ? String(piece) : undefined)) {
        now?.remove();
        if (piece) {
          cell.append(drawPiece(piece));
        }
      }
    });
    // The computer's move stays marked until the player has moved.
    const before = game.past.at(-1);
    if (before && game.side === me) mark(before.move, before.taken ? takenAt(before.move, -me as Side) : -1);
    else trail.replaceChildren();
    showTaken();
    record.textContent = written.map((w, i) => (i % 2 ? w : `${i / 2 + 1}. ${w}`)).join(' ') || 'Your moves will be written here';
    record.scrollLeft = record.scrollWidth;
    hint.textContent = hintsLeft ? `Hint (${hintsLeft} left)` : 'No hints left';
    hint.disabled = over || game.side !== me || (!hintsLeft && !hinted.length);
    hud(`Playing ${rivals[level].name}`, `Wins ${wins[level] ?? 0}`);
  }

  function showTaken() {
    const missing = (side: Side) => {
      const left = [0, 8, 2, 2, 2, 1, 0];
      for (const p of game.board) if (p * side > 0) left[p * side]--;
      return left.flatMap((n, p) => Array<number>(Math.max(0, n)).fill(p * side)).reverse();
    };
    const value = (side: Side) => [...game.board].reduce((sum, p) => sum + (p * side > 0 ? WORTH[p * side] : 0), 0);
    const ahead = value(me) - value(-me as Side);
    for (const [box, side, lead] of [[mine, -me as Side, ahead], [theirs, me, -ahead]] as const) {
      const gone = missing(side);
      const key = `${gone} ${lead}`;
      if (box.dataset.key === key) continue;
      box.dataset.key = key;
      box.replaceChildren(...gone.map(drawPiece), el('span', '', lead > 0 ? `+${lead}` : ''));
    }
  }

  // ---- choosing and moving pieces
  function tryMove(from: number, to: number) {
    const options = legal.filter((m) => fromOf(m) === from && toOf(m) === to);
    if (!options.length) return false;
    if (options.length === 1) makeMove(options[0]);
    else {
      // A pawn has reached the far side
      picked = -1;
      popup('Your pawn made it across!', ['What should it become?'], [5, 4, 3, 2].map((p) => ({
        label: NAMES[p][0].toUpperCase() + NAMES[p].slice(1), run: () => makeMove(options.find((m) => promoOf(m) === p)!),
      })));
    }
    return true;
  }
  const canPick = (s: number) => !over && game.side === me && game.board[s] * me > 0;

  function press(s: number) {
    if (popupOpen() || over || game.side !== me) return;
    if (picked >= 0 && picked !== s && tryMove(picked, s)) return;
    if (picked === s) picked = -1;
    else if (canPick(s)) {
      picked = s;
      const count = legal.filter((m) => fromOf(m) === s).length;
      if (!count) note(`That ${NAMES[Math.abs(game.board[s])]} can’t move right now.${game.inCheck() ? ' You have to save your king.' : ''}`);
      else say(`${NAMES[Math.abs(game.board[s])]}, ${count} moves`);
      play([420], 0.04);
    } else picked = -1;
    draw();
  }

  const squareUnder = (x: number, y: number) => {
    const cell = document.elementFromPoint(x, y)?.closest<HTMLElement>('[data-square]');
    return cell ? Number(cell.dataset.square) : -1;
  };
  board.addEventListener('pointerdown', (e) => {
    if (e.button || popupOpen()) return;
    const s = squareUnder(e.clientX, e.clientY);
    if (s < 0) return;
    if (!canPick(s)) return press(s);
    drag = { from: s, x: e.clientX, y: e.clientY, moved: false, was: picked === s };
    if (picked !== s) press(s);
  });
  addEventListener('pointermove', (e) => {
    if (!drag) return;
    const dx = e.clientX - drag.x;
    const dy = e.clientY - drag.y;
    if (!drag.moved && Math.hypot(dx, dy) < 8) return;
    drag.moved = true;
    const art = cellOf(drag.from).querySelector<SVGElement>('.piece');
    if (!art) return;
    art.classList.add('lifted');
    art.style.transform = `translate(${dx}px, ${dy}px) scale(1.25)`;
  });
  const drop = (e: PointerEvent) => {
    if (!drag) return;
    const { from, moved, was } = drag;
    drag = null;
    const art = cellOf(from).querySelector<SVGElement>('.piece');
    if (art) {
      art.classList.remove('lifted');
      art.style.transform = '';
    }
    if (!moved) {
      if (was) press(from); // a second tap puts it down again
      return;
    }
    const to = e.type === 'pointerup' ? squareUnder(e.clientX, e.clientY) : -1;
    if (to >= 0 && to !== from && game.side === me && tryMove(from, to)) return;
    draw();
  };
  addEventListener('pointerup', drop);
  addEventListener('pointercancel', drop);
  board.addEventListener('click', (e) => {
    const cell = (e.target as Element).closest<HTMLElement>('[data-square]');
    if (cell && e.detail === 0) press(Number(cell.dataset.square)); // Space or Enter
  });
  onKeys((key) => {
    const now = cells.indexOf(document.activeElement as HTMLElement);
    if (now < 0) return cells[52].focus();
    const x = now % 8;
    const to = key === 'left' && x ? now - 1 : key === 'right' && x < 7 ? now + 1 : key === 'up' ? now - 8 : key === 'down' ? now + 8 : now;
    cells[to]?.focus();
  });

  hire();
  const setup = store.get<{ level: number; me: Side }>('chess:setup', { level: 0, me: 1 });
  const saved = store.get<Saved | null>('chess:game', null);
  const safe = (n: number) => Math.min(rivals.length - 1, Math.max(0, Math.floor(n) || 0));
  if (saved && Array.isArray(saved.moves)) begin(safe(saved.level), saved.me === -1 ? -1 : 1, saved.moves, Math.min(HINTS, safe(saved.hints ?? HINTS)));
  else begin(safe(setup.level), setup.me === -1 ? -1 : 1);
}
