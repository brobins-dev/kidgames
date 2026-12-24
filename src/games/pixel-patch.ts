import { clue, pictures } from './pixel-pictures';
import { $, el, hud, levelBook, paintCells, play, popupOpen, puzzleFrame, say } from './shared';

type Mark = '' | 'fill' | 'cross';

export default function start(root: HTMLElement) {
  const book = levelBook('pixel', pictures.length);
  let index = book.first;
  let size = 5;
  let marks: Mark[] = [];
  let brush: Mark = 'fill';
  let tool: 'fill' | 'cross' = 'fill';
  let done = false;
  let timer = 0;

  const { board, tools, button } = puzzleFrame(root);
  const swap = el('div', 'swap');
  swap.setAttribute('role', 'group');
  swap.setAttribute('aria-label', 'What a tap does');
  const choose = (['fill', 'cross'] as const).map((t) => {
    const b = el('button', '', t === 'fill' ? '■ Fill' : '✕ Cross');
    // On touch as well as on click: a tap straight after a quick flick may not count as a click.
    for (const type of ['pointerdown', 'click']) b.addEventListener(type, () => setTool(t));
    swap.append(b);
    return b;
  });
  tools.append(swap);
  button('Levels', () => book.pick(index, 'Each level hides a picture.', load));
  const check = button('Check', () => {
    const wrong = marks.flatMap((m, i) => ((m === 'fill' && !filled(i)) || (m === 'cross' && filled(i)) ? [i] : []));
    for (const i of wrong) cellAt(i).classList.add('oops');
    note(wrong.length ? `${wrong.length === 1 ? 'One square needs' : `${wrong.length} squares need`} another look. They are glowing.` : 'Everything is right so far!');
    play(wrong.length ? [300, 250] : [523, 659], 0.1);
  });
  button('Start again', () => load(index));

  function setTool(t: 'fill' | 'cross') {
    tool = t;
    choose.forEach((b, i) => b.setAttribute('aria-pressed', String((i === 0) === (t === 'fill'))));
  }
  const note = (text: string) => {
    $('#howto').textContent = text;
    say(text);
  };
  const filled = (i: number) => pictures[index].rows[Math.floor(i / size)][i % size] !== '.';
  const cellAt = (i: number) => $(`[data-id="${i}"]`, board);
  const row = (y: number) => marks.slice(y * size, y * size + size).map((m) => m === 'fill');
  const column = (x: number) => Array.from({ length: size }, (_, y) => marks[y * size + x] === 'fill');

  function load(i: number) {
    clearTimeout(timer);
    index = i;
    book.open(i);
    const { rows } = pictures[i];
    size = rows.length;
    marks = Array(size * size).fill('');
    done = false;
    check.disabled = false;
    setTool('fill');
    board.style.setProperty('--n', String(size));
    board.className = `board size${size}`;
    const corner = el('div', 'corner');
    const real = rows.map((r) => [...r].map((c) => c !== '.'));
    // Leave only as much room for the numbers as this picture needs.
    const most = Math.max(...real.map((r) => clue(r).length), ...real.map((_, x) => clue(real.map((r) => r[x])).length));
    board.style.setProperty('--clues', String(0.5 + most * (size === 5 ? 0.42 : 0.52)));
    const numbers = (kind: string, k: number, line: boolean[]) => {
      const box = el('div', `clue ${kind}`);
      box.dataset.clue = `${kind}${k}`;
      box.append(...clue(line).map((n) => el('span', '', String(n))));
      if (!box.childElementCount) box.append(el('span', '', '0'));
      return box;
    };
    const parts: Node[] = [corner, ...real.map((_, x) => numbers('down', x, real.map((r) => r[x])))];
    real.forEach((line, y) => {
      parts.push(numbers('across', y, line));
      line.forEach((_, x) => {
        const b = el('button', 'cell');
        b.dataset.id = String(y * size + x);
        if (x % 5 === 4 && x < size - 1 && size === 10) b.classList.add('gap-right');
        if (y % 5 === 4 && y < size - 1 && size === 10) b.classList.add('gap-below');
        parts.push(b);
      });
    });
    board.replaceChildren(...parts);
    for (let k = 0; k < marks.length; k++) show(k);
    $('#howto').textContent = i < 3 ? 'The numbers say how many squares in a row to fill. 2 1 means two together, a gap, then one.' : 'Fill squares to match the numbers. Use Cross to mark squares you know are empty.';
    say(`Picture ${i + 1}, ${size} by ${size}.`);
    showScore();
  }

  const showScore = () => hud(`Picture ${index + 1} of ${pictures.length}`, `${marks.filter((m) => m === 'fill').length} filled`);

  function show(i: number) {
    const cell = cellAt(i);
    cell.className = `cell ${marks[i]} ${[...cell.classList].filter((c) => c.startsWith('gap')).join(' ')}`;
    const x = i % size;
    const y = Math.floor(i / size);
    const real = pictures[index].rows;
    const tell = (l: boolean[]) => clue(l).join(', ') || '0';
    const wantRow = tell([...real[y]].map((c) => c !== '.'));
    const wantColumn = tell(real.map((r) => r[x] !== '.'));
    cell.setAttribute('aria-label', `Row ${y + 1} (${wantRow}), column ${x + 1} (${wantColumn}), ${{ '': 'blank', fill: 'filled', cross: 'crossed' }[marks[i]]}`);
    // Numbers fade once their line matches.
    $(`[data-clue="across${y}"]`, board).classList.toggle('met', tell(row(y)) === wantRow);
    $(`[data-clue="down${x}"]`, board).classList.toggle('met', tell(column(x)) === wantColumn);
  }

  function paint(i: number) {
    if (done || popupOpen() || marks[i] === brush) return;
    // Dragging never wipes the other kind of mark by accident.
    if (brush && marks[i]) return;
    marks[i] = brush;
    play([brush === 'fill' ? 440 : 300], 0.05);
    show(i);
    showScore();
    if (!board.querySelector('.clue:not(.met)')) finish();
  }

  function finish() {
    done = true;
    check.disabled = true;
    const { name, rows } = pictures[index];
    board.classList.add('done');
    marks.forEach((_, i) => {
      const colour = rows[Math.floor(i / size)][i % size];
      const cell = cellAt(i);
      cell.className = colour === '.' ? 'cell' : `cell fill ink-${colour}`;
    });
    book.solve(index, true);
    note(`${name}!`);
    play([523, 659, 784, 1047], 0.16);
    timer = window.setTimeout(() => book.won(index, `${name}!`, ['You found the hidden picture.'], load), 2000);
  }

  paintCells(board, () => size, (i) => {
    // Tapping a square that already has this mark clears it.
    if (marks[i] && !done) {
      const same = marks[i] === tool;
      brush = '';
      if (same) return paint(i);
      marks[i] = '';
    }
    brush = tool;
    paint(i);
  }, paint);
  addEventListener('keydown', (e) => {
    if (e.key.toLowerCase() === 'x' && !popupOpen() && !e.ctrlKey && !e.metaKey) setTool(tool === 'fill' ? 'cross' : 'fill');
  });
  load(index);
}
