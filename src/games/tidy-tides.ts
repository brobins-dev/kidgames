import { pour, solve, SPACE, tidy } from './tide-core';
import levels from './tide-levels.json';
import { $, el, hud, levelBook, onKeys, play, popupOpen, puzzleFrame, say, shape } from './shared';

const KINDS: { name: string; art: () => Node[] }[] = [
  { name: 'starfish', art: () => [shape('path', { d: 'M50 6Q58 30 64 34Q82 34 94 40Q80 56 74 62Q80 84 78 92Q58 84 50 78Q42 84 22 92Q20 84 26 62Q20 56 6 40Q18 34 36 34Q42 30 50 6Z', fill: '#ff8a3d', stroke: '#d9641c', 'stroke-width': 4, 'stroke-linejoin': 'round' }), ...[[50, 34], [36, 50], [64, 50], [42, 68], [58, 68]].map(([cx, cy]) => shape('circle', { cx, cy, r: 4, fill: '#ffe0b8' }))] },
  { name: 'shell', art: () => [shape('path', { d: 'M50 90L36 82Q4 62 10 36Q16 10 50 10Q84 10 90 36Q96 62 64 82Z', fill: '#ff9cbf', stroke: '#d9608a', 'stroke-width': 4, 'stroke-linejoin': 'round' }), shape('path', { d: 'M50 84V18M44 82L26 24M56 82L74 24M38 80L13 44M62 80L87 44', stroke: '#d9608a', 'stroke-width': 4, 'stroke-linecap': 'round' })] },
  { name: 'pearl', art: () => [shape('circle', { cx: 50, cy: 50, r: 38, fill: '#fbf7ff', stroke: '#b9aed6', 'stroke-width': 4 }), shape('path', { d: 'M26 48Q28 28 46 24', fill: 'none', stroke: '#ffffff', 'stroke-width': 8, 'stroke-linecap': 'round' }), shape('path', { d: 'M74 56Q70 74 54 78', fill: 'none', stroke: '#dccff2', 'stroke-width': 7, 'stroke-linecap': 'round' })] },
  { name: 'sea glass', art: () => [shape('path', { d: 'M28 14H72L92 42L50 92L8 42Z', fill: '#3fc08f', stroke: '#1f8a62', 'stroke-width': 4, 'stroke-linejoin': 'round' }), shape('path', { d: 'M8 42H92M28 14L38 42L50 92L62 42L72 14', fill: 'none', stroke: '#c9f5e2', 'stroke-width': 4, 'stroke-linejoin': 'round' })] },
  { name: 'crab', art: () => [shape('path', { d: 'M20 34Q2 28 10 8L20 18L30 8Q36 28 24 36M80 34Q98 28 90 8L80 18L70 8Q64 28 76 36M18 66L6 74M22 76L12 88M82 66L94 74M78 76L88 88', fill: '#e8413c', stroke: '#a82623', 'stroke-width': 5, 'stroke-linejoin': 'round', 'stroke-linecap': 'round' }), shape('ellipse', { cx: 50, cy: 60, rx: 34, ry: 26, fill: '#e8413c', stroke: '#a82623', 'stroke-width': 4 }), shape('circle', { cx: 39, cy: 52, r: 7, fill: '#fff' }), shape('circle', { cx: 61, cy: 52, r: 7, fill: '#fff' }), shape('circle', { cx: 40, cy: 53, r: 3.5, fill: '#23202e' }), shape('circle', { cx: 60, cy: 53, r: 3.5, fill: '#23202e' }), shape('path', { d: 'M42 68q8 7 16 0', fill: 'none', stroke: '#6d1412', 'stroke-width': 4, 'stroke-linecap': 'round' })] },
  { name: 'sea snail', art: () => [shape('path', { d: 'M50 10A40 40 0 1 1 12 62Q10 90 36 90H88', fill: '#8a63c9', stroke: '#5d3a9c', 'stroke-width': 4, 'stroke-linejoin': 'round' }), shape('path', { d: 'M52 50Q52 42 60 44Q70 50 62 62Q48 72 36 58Q28 36 48 26Q72 20 80 44', fill: 'none', stroke: '#e6d6ff', 'stroke-width': 6, 'stroke-linecap': 'round' })] },
  { name: 'pebble', art: () => [shape('path', { d: 'M12 60Q8 28 40 20Q78 12 88 44Q96 76 60 82Q18 88 12 60Z', fill: '#5b7fa8', stroke: '#36557a', 'stroke-width': 4 }), shape('path', { d: 'M22 44Q50 58 86 38M18 62Q50 78 88 58', fill: 'none', stroke: '#e6eef8', 'stroke-width': 6, 'stroke-linecap': 'round' })] },
];

export default function start(root: HTMLElement) {
  const book = levelBook('tide', levels.length);
  let index = book.first;
  let jars: string[] = [];
  let past: string[][] = [];
  let moves = 0;
  let picked = -1;
  let done = false;
  let timer = 0;

  const { board, button } = puzzleFrame(root);
  button('Levels', () => book.pick(index, 'A star means you tidied up in just a few moves.', load));
  button('Start again', () => load(index));
  const undo = button('Undo', () => {
    if (done || !past.length) return;
    jars = past.pop()!;
    moves--;
    picked = -1;
    draw();
  });
  const hint = button('Hint', () => {
    if (done) return;
    const plan = solve(jars);
    if (!plan) return note('This one is stuck now. Try Undo a few times.');
    picked = -1;
    draw();
    const [from, to] = plan[0];
    for (const i of [from, to]) jarAt(i).classList.add('hint');
    jarAt(from).focus();
    note(`Try moving the ${KINDS[Number(jars[from].at(-1))].name} between the glowing jars.`);
  });
  const jarAt = (i: number) => board.children[i] as HTMLElement;
  const note = (text: string) => {
    $('#howto').textContent = text;
    say(text);
  };

  function load(i: number) {
    clearTimeout(timer);
    index = i;
    book.open(i);
    jars = [...levels[i].jars];
    past = [];
    moves = 0;
    picked = -1;
    done = false;
    hint.disabled = false;
    draw();
    $('#howto').textContent = 'Tap a jar, then tap where its top treasure should go. It has to match, or the jar has to be empty.';
    say(`Level ${i + 1}. ${jars.length} jars.`);
  }

  function draw(focus?: number, dropped = 0) {
    board.style.setProperty('--n', String(jars.length));
    board.style.setProperty('--half', String(Math.ceil(jars.length / 2)));
    board.replaceChildren(...jars.map((jar, i) => {
      const b = el('button', 'jar');
      if (picked === i) b.classList.add('picked');
      const full = jar.length === SPACE && tidy([jar]);
      if (full) b.classList.add('full');
      b.setAttribute('aria-label', `Jar ${i + 1}: ${jar ? [...jar].reverse().map((k) => KINDS[Number(k)].name).join(', ') : 'empty'}${full ? ', tidy' : ''}`);
      b.setAttribute('aria-pressed', String(picked === i));
      [...jar].forEach((k, at) => {
        const art = shape('svg', { viewBox: '0 0 100 100', 'aria-hidden': 'true' }, ...KINDS[Number(k)].art());
        if (i === focus && at >= jar.length - dropped) art.classList.add('drop');
        b.append(art);
      });
      b.addEventListener('click', () => tap(i));
      return b;
    }));
    if (focus !== undefined) jarAt(focus).focus({ preventScroll: true });
    undo.disabled = done || !past.length;
    hud(`Level ${index + 1} of ${levels.length}`, `Moves ${moves}`, `Star at ${levels[index].par + 2}`);
  }

  function tap(i: number) {
    if (done || popupOpen()) return;
    if (picked < 0) {
      if (!jars[i]) return;
      picked = i;
      play([420], 0.07);
      return draw(i);
    }
    const from = picked;
    picked = -1;
    if (from === i) return draw(i);
    const next = pour(jars, from, i);
    if (!next) {
      // Not allowed: pick up from the new jar instead, if there is something in it.
      play([240], 0.08, 'sine');
      if (jars[i]) picked = i;
      return draw(i);
    }
    past.push(jars);
    const count = next[i].length - jars[i].length;
    jars = next;
    moves++;
    const full = jars[i].length === SPACE && tidy([jars[i]]);
    play(full ? [523, 659, 784] : [520, 390], 0.09);
    done = tidy(jars);
    draw(i, count);
    if (!done) return;
    hint.disabled = true;
    const star = moves <= levels[index].par + 2;
    book.solve(index, star);
    play([523, 659, 784, 1047], 0.16);
    timer = window.setTimeout(() => book.won(index, star ? 'All tidy, and a star!' : 'All tidy!', [
      star ? `You did it in ${moves} moves.` : `You used ${moves} moves. Do it in ${levels[index].par + 2} or fewer for a star.`,
    ], load), 900);
  }

  onKeys((key) => {
    const all = [...board.children] as HTMLElement[];
    const now = all.indexOf(document.activeElement as HTMLElement);
    const across = getComputedStyle(board).gridTemplateColumns.split(' ').length;
    const move = { left: -1, right: 1, up: -across, down: across }[key] ?? 0;
    (now < 0 ? all[0] : all[now + move])?.focus();
  });
  load(index);
}
