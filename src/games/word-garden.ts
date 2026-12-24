import levels from './word-levels.json';
import { $, el, hud, levelBook, play, plural, popupOpen, say, shape, store } from './shared';

const PETALS = ['#ff7a9c', '#ffc83d', '#9a6bd0', '#ff9d3f', '#4a90d9', '#e8574e'];

export default function start(root: HTMLElement) {
  const book = levelBook('words', levels.length);
  let index = book.first;
  let letters: string[] = [];
  let used: number[] = [];
  let found: string[] = [];
  let hinted = 0;
  let timer = 0;

  const word = el('p', 'word');
  const bed = el('ul', 'bed');
  bed.setAttribute('aria-label', 'Words you have grown');
  const tiles = el('div', 'letters');
  const main = el('div', 'tools');
  const extra = el('div', 'tools');
  const button = (to: HTMLElement, label: string, run: () => void, big = false) => {
    const b = el('button', big ? 'big' : 'plain', label);
    b.addEventListener('click', run);
    to.append(b);
    return b;
  };
  button(main, 'Rub out', () => {
    used.pop();
    draw();
  });
  const plant = button(main, 'Plant word', check, true);
  button(extra, 'Levels', () => book.pick(index, 'A star means you found the big word that uses every letter.', load));
  button(extra, 'Shuffle', () => {
    mix();
    draw();
  });
  button(extra, 'Hint', hint);
  root.append(bed, word, tiles, main, extra);

  const typed = () => used.map((i) => letters[i]).join('');
  const save = () => store.set('words:found', { index, found });

  function mix() {
    const now = letters.join('');
    do letters = letters.map((l) => [Math.random(), l] as const).sort((a, b) => a[0] - b[0]).map((l) => l[1]);
    while (letters.join('') === now || letters.join('') === levels[index].big);
    used = [];
  }

  function load(i: number) {
    clearTimeout(timer);
    index = i;
    book.open(i);
    letters = [...levels[i].big];
    mix();
    const saved = store.get<{ index: number; found: string[] }>('words:found', { index: -1, found: [] });
    // Carry on with a half-grown garden, unless it was finished.
    found = saved.index === i && !book.done[i] ? saved.found : [];
    hinted = 0;
    message('');
    draw();
    say(`Garden ${i + 1}. Letters: ${letters.join(', ')}. Grow ${levels[i].goal} words.`);
  }

  function message(text: string, kind = '') {
    word.className = `word ${kind}`;
    word.textContent = text;
  }

  function draw() {
    const { goal, big } = levels[index];
    if (used.length) message(typed());
    else if (!word.textContent || !word.classList.contains('told')) message('Tap the letters', 'told');
    tiles.replaceChildren(...letters.map((l, i) => {
      const b = el('button', 'letter', l);
      b.disabled = used.includes(i);
      b.addEventListener('click', () => add(i));
      return b;
    }));
    plant.disabled = used.length < 3;
    const spots = Math.max(goal, found.length);
    bed.replaceChildren(...Array.from({ length: spots }, (_, i) => {
      const spot = el('li', found[i] ? 'grown' : '');
      spot.append(flower(found[i], i, found[i] === big), el('span', '', found[i] ?? ''));
      return spot;
    }));
    bed.lastElementChild?.scrollIntoView({ block: 'nearest' });
    hud(`Garden ${index + 1} of ${levels.length}`, `Words ${found.length} of ${goal}`);
  }

  function flower(text: string | undefined, i: number, gold: boolean) {
    const art = shape('svg', { viewBox: '0 0 60 70', 'aria-hidden': 'true' });
    if (!text) {
      art.append(shape('ellipse', { cx: 30, cy: 62, rx: 20, ry: 6, fill: '#7a5230' }), shape('path', { d: 'M30 60V50M30 52q-8-2-9-9q9 0 9 9', stroke: '#3f9a4d', 'stroke-width': 3, fill: '#7cc65a', 'stroke-linecap': 'round' }));
      return art;
    }
    const size = 9 + text.length * 1.3;
    const petals = 4 + text.length;
    art.append(shape('path', { d: 'M30 68V30M30 56q-14 0-15-12q14 0 15 12M30 60q12-2 14-13q-13 1-14 13', stroke: '#2f7a3c', 'stroke-width': 3.5, fill: '#4fae5c', 'stroke-linecap': 'round' }));
    for (let k = 0; k < petals; k++)
      art.append(shape('ellipse', { cx: 30, cy: 26 - size * 0.72, rx: size * 0.4, ry: size * 0.62, fill: gold ? '#ffd23d' : PETALS[i % PETALS.length], transform: `rotate(${(k * 360) / petals} 30 26)` }));
    art.append(shape('circle', { cx: 30, cy: 26, r: size * 0.42, fill: gold ? '#e8574e' : '#fff3b8' }));
    return art;
  }

  function add(i: number) {
    if (popupOpen() || used.includes(i)) return;
    used.push(i);
    play([380 + used.length * 50], 0.07);
    draw();
  }

  function check() {
    const text = typed();
    if (text.length < 3 || popupOpen()) return;
    const { words, goal, big } = levels[index];
    used = [];
    if (found.includes(text)) message(`You already grew “${text}”`, 'told');
    else if (!words.split(' ').includes(text)) {
      message(`“${text}” isn’t in our word list`, 'told no');
      play([240, 200], 0.12, 'sine');
    } else {
      found.push(text);
      save();
      message(text === big ? `“${text}” uses every letter!` : `“${text}” is in bloom!`, 'told yes');
      play(text === big ? [523, 659, 784, 1047, 1319] : [523, 659, 784], 0.11);
      if (found.includes(big)) book.done[index] && book.solve(index, true);
      if (found.length === goal || (found.length > goal && text === big)) finish();
    }
    say(word.textContent!);
    draw();
  }

  function finish() {
    const { big, goal } = levels[index];
    const star = found.includes(big);
    book.solve(index, star);
    const mine = index;
    timer = window.setTimeout(() => {
      if (mine !== index) return;
      if (star) {
        book.won(index, 'Your garden is in bloom, with a star!', [`You grew ${plural(found.length, 'word')} and found the big one: ${big}.`], load);
      } else {
        // Offer to stay and look for the big word.
        book.won(index, 'Your garden is in bloom!', [`You grew all ${goal} words. There is also one big word that uses every letter.`], (i) => (i === index ? undefined : load(i)));
        const again = document.querySelector<HTMLElement>('#popup .choices .plain');
        if (again) again.textContent = 'Look for the big word';
      }
    }, 1000);
  }

  function hint() {
    const left = levels[index].hints.split(' ').filter((w) => !found.includes(w));
    const next = left.sort((a, b) => a.length - b.length)[0] ?? (found.includes(levels[index].big) ? '' : levels[index].big);
    if (!next) return message('You found all of our hint words!', 'told');
    hinted++;
    used = [];
    const shown = Math.min(next.length - 1, 1 + (hinted % 3));
    message(next.slice(0, shown).toUpperCase() + ' _'.repeat(next.length - shown), 'told');
    say(`Try a word with ${next.length} letters that starts with ${next.slice(0, shown)}`);
    draw();
  }

  addEventListener('keydown', (e) => {
    if (popupOpen() || e.ctrlKey || e.metaKey || e.altKey) return;
    if (e.key === 'Backspace') {
      used.pop();
      draw();
    } else if (e.key === 'Enter' && !(e.target as Element).closest?.('a, .plain')) {
      e.preventDefault();
      check();
    } else if (/^[a-z]$/i.test(e.key)) {
      const i = letters.findIndex((l, k) => l === e.key.toLowerCase() && !used.includes(k));
      if (i >= 0) add(i);
    }
  });
  $('#howto').textContent = 'Tap letters to make a word, then plant it. Words need 3 letters or more. You can type them too.';
  load(index);
}
