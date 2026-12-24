// Makes the Word Garden levels. Needs a plain list of English words, one per line
// (the free "word-list" package on npm has one):  node scripts/make-word-levels.ts words.txt
import { readFileSync, writeFileSync } from 'node:fs';

// The big word, then some everyday words that hints can use.
const plan = `
water: wet we-at tea eat war raw tear rate wear
bread: bed bad read bead bear dear bar
stone: one toe not ten nest nose tone note
train: rat ran tin rain tan art ant
heart: hat eat ear the hear earth heat her
plant: ant pan tap plan nap tan lap
beach: each ace cab ache
cloud: old could cold loud
tiger: tie tier get rig grit
garden: red dear read garden range danger grade ear
winter: win wet tin tire wire twin write newt
planet: plan plant plane lane pet net ten leap panel
castle: cat seat east late last least scale salt
spider: red ride side dip rip pie pride spied
orange: oar ear rage gear near organ groan
basket: bat ask sea seat beast bake take best
flower: low owl wolf flow lower row for
rocket: rock core cork toe rock
pencil: pen pin nice line pile clip lice
island: sand land sail said nail slid
dolphin: hip pin hold pond hop old
painter: rain paint tear train pet pie near pirate
rainbow: rain bow row brown brain iron bar
blanket: ankle table blank tank lake bean ant
kitchen: thick think kite chin itch nice hen
monster: storm more most stem nest store rose
picture: price cute pet ice true pier rice
weather: wheat heat water where three wet hear
dragons: sand road drag song soar grand organ
lantern: learn rental tear near ran late eat
`.trim().split('\n').map((line) => {
  const [big, rest] = line.split(':');
  return { big, hints: rest.trim().split(/\s+/).filter((w) => /^[a-z]+$/.test(w) && w !== big) };
});
// Words we would rather not see bloom on a children's site.
const NO = new Set(readFileSync(new URL('./words-to-skip.txt', import.meta.url), 'utf8').split(/\s+/).filter(Boolean));

const words = readFileSync(process.argv[2], 'utf8').split('\n').map((w) => w.trim()).filter((w) => /^[a-z]{3,7}$/.test(w) && !NO.has(w));
const known = new Set(words);
const fits = (word: string, big: string) => {
  const left = [...big];
  return [...word].every((c) => left.includes(c) && left.splice(left.indexOf(c), 1));
};
const wrong: string[] = [];
const levels = plan.map(({ big, hints }) => {
  const good = [...new Set(hints)].filter((w) => w.length > 2);
  for (const w of [big, ...good]) if (!known.has(w) || !fits(w, big)) wrong.push(`${w} (${big})`);
  return { big, hints: good, words: words.filter((w) => fits(w, big)), goal: 0 };
}).filter((l) => l.words.length >= 12)
  .sort((a, b) => a.big.length - b.big.length);
if (wrong.length) throw new Error('These do not work: ' + wrong.join(', '));
levels.forEach((l) => (l.goal = Math.min(l.big.length - 1, l.hints.length)));
writeFileSync(new URL('../src/games/word-levels.json', import.meta.url), JSON.stringify(levels.map((l) => ({ ...l, words: l.words.join(' '), hints: l.hints.join(' ') })), null, 1) + '\n');
console.log(levels.map((l) => `${l.big} ${l.words.length}/${l.hints.length}/${l.goal}`).join(', '));
if (process.argv[3] === 'all') console.log([...new Set(levels.flatMap((l) => l.words))].sort().join(' '));
