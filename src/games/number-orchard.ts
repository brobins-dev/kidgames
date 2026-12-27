import { $, el, hud, nearestOpen, onKeys, padlock, play, popup, popupOpen, say, store, unlocked } from './shared';

const BASKETS = 6;
const APPLES = 8;
const LEVELS = [
  { name: 'To 10', pick: 2, low: 1, high: 9, min: 5, max: 10 },
  { name: 'To 20', pick: 3, low: 1, high: 12, min: 11, max: 20 },
  { name: 'To 100', pick: 3, low: 5, high: 50, min: 40, max: 100 },
  { name: 'Times tables', pick: 2, low: 2, high: 12, min: 4, max: 144 },
];
const TIMES = 3;
const int = (low: number, high: number) => low + Math.floor(Math.random() * (high - low + 1));

export default function start(root: HTMLElement) {
  const best = store.get<Record<string, number>>('orchard:best', {}); // a level has one once all its baskets are full
  let level = nearestOpen(best, Math.min(LEVELS.length - 1, Math.max(0, store.get('orchard:level', 0))));
  let harvest = store.get('orchard:harvest', 0);
  let basket = 0;
  let clean = 0;
  let slipped = false;
  let busy = false;
  let target = 0;
  let numbers: number[] = [];
  let picked: number[] = [];
  let round = 0;

  const tabs = el('div', 'tabs');
  tabs.setAttribute('role', 'group');
  tabs.setAttribute('aria-label', 'How hard?');
  LEVELS.forEach((l, i) => {
    const b = el('button', '', l.name);
    b.addEventListener('click', () => {
      level = i;
      store.set('orchard:level', i);
      newRound();
    });
    tabs.append(b);
  });
  const sign = el('p', 'sign');
  const tree = el('div', 'tree');
  const crown = el('div', 'crown');
  tree.append(crown, el('div', 'trunk'));
  const tray = el('p', 'basket');
  root.append(tabs, sign, tree, tray);

  function showTabs() {
    LEVELS.forEach((l, i) => {
      const b = tabs.children[i] as HTMLButtonElement;
      const open = unlocked(best, i);
      b.disabled = !open;
      b.replaceChildren(l.name, ...(open ? [] : [padlock()]));
      b.setAttribute('aria-pressed', String(i === level));
      if (open) b.removeAttribute('aria-label');
      else b.setAttribute('aria-label', `${l.name}, locked. Fill all the baskets in ${LEVELS[i - 1].name} first`);
    });
  }
  function newRound() {
    round++;
    basket = 0;
    clean = 0;
    showTabs();
    newBasket();
  }

  function newBasket() {
    const l = LEVELS[level];
    const times = level === TIMES;
    let answer: number[];
    const old = target;
    do {
      const count = level === 0 ? 2 : int(2, l.pick);
      answer = Array.from({ length: count }, () => int(l.low, l.high));
      target = answer.reduce((a, b) => (times ? a * b : a + b));
    } while (target < l.min || target > l.max || target === old);
    numbers = [...answer];
    while (numbers.length < APPLES) numbers.push(int(l.low, times ? l.high : Math.min(l.high, target - 1)));
    for (let i = numbers.length - 1; i > 0; i--) {
      const j = int(0, i);
      [numbers[i], numbers[j]] = [numbers[j], numbers[i]];
    }
    picked = [];
    slipped = false;
    busy = false;
    crown.replaceChildren(...numbers.map((n, i) => {
      const b = el('button', 'apple', String(n));
      b.addEventListener('click', () => pick(i));
      return b;
    }));
    draw();
    say(`${sign.textContent}. ${times ? 'Pick two apples to multiply.' : 'Pick apples that add up.'}`);
  }

  function draw(note = '') {
    const times = level === TIMES;
    sign.textContent = `Make ${target}`;
    [...crown.children].forEach((b, i) => b.setAttribute('aria-pressed', String(picked.includes(i))));
    const join = times ? ' × ' : ' + ';
    const values = picked.map((i) => numbers[i]);
    const total = values.length ? values.reduce((a, b) => (times ? a * b : a + b)) : 0;
    tray.textContent = note || (values.length ? values.join(join) + (values.length > 1 ? ` = ${total}` : join + '?') : times ? 'Pick two apples to multiply' : 'Pick apples that add up');
    hud(`Basket ${Math.min(basket + 1, BASKETS)} of ${BASKETS}`, `Picked ${harvest}`);
    return total;
  }

  function pick(i: number) {
    if (busy || popupOpen()) return;
    const times = level === TIMES;
    picked = picked.includes(i) ? picked.filter((p) => p !== i) : [...picked, i];
    const total = draw();
    play([360 + picked.length * 80], 0.09);
    const enough = times ? picked.length === 2 : picked.length > 1;
    const sum = tray.textContent!;
    const mine = round;
    if (enough && total === target) {
      busy = true;
      harvest += picked.length;
      store.set('orchard:harvest', harvest);
      if (!slipped) clean++;
      picked.forEach((p) => crown.children[p].classList.add('fall'));
      tray.classList.add('yes');
      play([523, 659, 784], 0.13);
      say(`Yes! ${sum}`);
      setTimeout(() => {
        tray.classList.remove('yes');
        if (mine !== round) return;
        if (++basket < BASKETS) newBasket();
        else finish();
      }, 1100);
    } else if (times ? picked.length === 2 : total > target) {
      busy = true;
      slipped = true;
      const word = total > target ? 'too many' : 'not enough';
      draw(`${sum}, ${word}`);
      tray.classList.add('no');
      play([260, 220], 0.14, 'sine');
      say(`${sum}, ${word}. Try again.`);
      setTimeout(() => {
        tray.classList.remove('no');
        if (mine !== round) return;
        picked = [];
        busy = false;
        draw();
      }, 1300);
    }
  }

  function finish() {
    const record = clean > (best[level] ?? -1);
    if (record) store.set('orchard:best', Object.assign(best, { [level]: clean }));
    const last = level === LEVELS.length - 1;
    showTabs();
    const choices = [{ label: 'Pick some more', run: newRound }];
    // Doing well makes the next level the big button
    if (!last) choices[clean >= BASKETS - 1 ? 'unshift' : 'push']({ label: `Try ${LEVELS[level + 1].name}`, run: () => (tabs.children[level + 1] as HTMLElement).click() });
    popup(clean === BASKETS ? 'A perfect harvest!' : 'All baskets full!', [
      `${clean} of ${BASKETS} baskets right first time. Your best on this level is ${best[level]}.`,
      `You have picked ${harvest} apples so far.`,
    ], choices);
  }

  onKeys((key) => {
    const all = [...crown.children] as HTMLElement[];
    const now = all.indexOf(document.activeElement as HTMLElement);
    if (now < 0) return all[0].focus();
    const move = { left: -1, right: 1, up: -4, down: 4 }[key] ?? 0;
    all[now + move]?.focus();
  });
  $('#howto').textContent = 'Tap apples to match the number on the sign. Tap one again to put it back.';
  newRound();
}
