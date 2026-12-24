// The songs in Rhythm Road. The first five are old tunes that belong to everyone;
// the other five were written for this site. Nothing here is copied from a recording.
//
// Tunes are written in a small part of "ABC" notation. Each bar adds up to 8:
// C to B is the octave from middle C, c to b the one above, a comma drops a note an
// octave, ^ is sharp, _ is flat, z is a rest, and a number is how long the note lasts.
// Chords have one entry a bar, or two joined with a comma.

export type Beat = 'pop' | 'disco' | 'swing' | 'rock' | 'sneaky' | 'dreamy';
export type Voice = 'bell' | 'synth' | 'pluck' | 'brass' | 'chip';
export interface Section { part: string; up?: number; power: 0 | 1 | 2; bpm?: number }
export interface Song {
  id: string;
  name: string;
  about: string;
  bpm: number;
  up: number;
  beat: Beat;
  voice: Voice;
  sky: [string, string];
  parts: Record<string, { tune: string; chords: string }>;
  order: Section[];
}

const ODE = {
  tune: 'E2 E2 F2 G2|G2 F2 E2 D2|C2 C2 D2 E2|E3 D D4|E2 E2 F2 G2|G2 F2 E2 D2|C2 C2 D2 E2|D3 C C4|D2 D2 E2 C2|D2 E F E2 C2|D2 E F E2 D2|C2 D2 G,4|E2 E2 F2 G2|G2 F2 E2 D2|C2 C2 D2 E2|D3 C C4',
  chords: 'C|G|Am|C,G|C|G|Am|G,C|G|G,C|G,Am|F,G|C|G|Am|G,C',
};

export const songs: Song[] = [
  {
    id: 'jingle-bells', name: 'Jingle Bells', about: 'James Pierpont, 1857', bpm: 160, up: 5, beat: 'pop', voice: 'bell', sky: ['#132a63', '#5f9bd8'],
    parts: {
      A: {
        tune: 'E2 E2 E4|E2 E2 E4|E2 G2 C3 D|E8|F2 F2 F3 F|F2 E2 E2 E E|E2 D2 D2 E2|D4 G4|E2 E2 E4|E2 E2 E4|E2 G2 C3 D|E8|F2 F2 F3 F|F2 E2 E2 E E|G2 G2 F2 D2|C8',
        chords: 'C|C|C|C|F|C|G|G|C|C|C|C|F|C|G|C',
      },
      B: {
        tune: 'G,2 E2 D2 C2|G,6 G, G,|G,2 E2 D2 C2|A,8|A,2 F2 E2 D2|B,8|G2 G2 F2 D2|E8|G,2 E2 D2 C2|G,8|G,2 E2 D2 C2|A,6 A,2|A,2 F2 E2 D2|G2 G2 G2 G2|A2 G2 F2 D2|C4 G4',
        chords: 'C|C|C|F|F|G|G|C|C|C|C|F|F|G|G|C',
      },
    },
    order: [{ part: 'A', power: 1 }, { part: 'B', power: 0 }, { part: 'A', power: 2 }],
  },
  {
    id: 'saints', name: 'When the Saints Go Marching In', about: 'Traditional', bpm: 190, up: 5, beat: 'swing', voice: 'brass', sky: ['#4a1a4f', '#f0a04b'],
    parts: {
      A: {
        tune: 'z2 C2 E2 F2|G8|z2 C2 E2 F2|G8|z2 C2 E2 F2|G4 E4|C4 E4|D8|z2 E2 E2 D2|C6 C2|E4 G4|G2 F6|z4 E2 F2|G4 E4|C4 D4|C8',
        chords: 'C|C|C|C|C|C|C|G|C|C|C|F|F|C|F,G|C',
      },
    },
    order: [{ part: 'A', power: 0 }, { part: 'A', power: 1 }, { part: 'A', power: 2, up: 2 }],
  },
  {
    id: 'ode-to-joy', name: 'Ode to Joy', about: 'Ludwig van Beethoven, 1824', bpm: 126, up: 3, beat: 'disco', voice: 'synth', sky: ['#2b1262', '#e0568f'],
    parts: { A: ODE },
    order: [{ part: 'A', power: 1 }, { part: 'A', power: 2, up: 2 }],
  },
  {
    id: 'can-can', name: 'The Can-Can', about: 'Jacques Offenbach, 1858', bpm: 138, up: 2, beat: 'disco', voice: 'brass', sky: ['#5a1030', '#ff8552'],
    parts: {
      A: {
        tune: 'C4 D F E D|G2 G2 G A E F|D2 D2 D F E D|C c B A G F E D|C4 D F E D|G2 G2 G A E F|D2 D2 D F E D|C G D E C4',
        chords: 'C,G|C|G|C,G|C,G|C|G|C',
      },
    },
    order: [{ part: 'A', power: 0 }, { part: 'A', power: 1 }, { part: 'A', power: 1, up: 5 }, { part: 'A', power: 2, bpm: 146 }],
  },
  {
    id: 'mountain-king', name: 'In the Hall of the Mountain King', about: 'Edvard Grieg, 1875', bpm: 108, up: 2, beat: 'sneaky', voice: 'pluck', sky: ['#0d1f2b', '#3f8f6b'],
    parts: {
      A: { tune: 'A, B, C D E C E2|^D B, ^D2 D _B, D2|A, B, C D E C E A|G E C E G4', chords: 'Am|B,Bb|Am|C' },
      B: { tune: 'E ^F ^G A B ^G B2|c ^G c2 B ^G B2|E ^F ^G A B ^G B2|c ^G c2 B4', chords: 'E|Am,E|E|Am,E' },
      C: { tune: 'A, B, C D E C E2|^D B, ^D2 D _B, D2|A, B, C D E C E A|G E C E A4', chords: 'Am|B,Bb|Am|C,Am' },
    },
    order: [{ part: 'A', power: 0 }, { part: 'A', power: 0, bpm: 114 }, { part: 'B', power: 0, bpm: 120 }, { part: 'A', power: 1, bpm: 128 }, { part: 'B', power: 1, bpm: 138 }, { part: 'A', power: 2, bpm: 148 }, { part: 'C', power: 2, bpm: 160 }],
  },
  {
    id: 'rocket-shoes', name: 'Rocket Shoes', about: 'Fast and bright', bpm: 128, up: -3, beat: 'pop', voice: 'synth', sky: ['#0c1445', '#7a4be0'],
    parts: {
      A: { tune: 'e2 e d c2 A2|c2 c A c4|e2 e d c2 G2|B2 B G B4|e2 e d c2 A2|c2 d2 c2 A2|G2 c2 e2 c2|d6 z2', chords: 'Am|F|C|G|Am|F|C|G' },
      B: { tune: 'g3 g e2 c2|d3 d B2 G2|c3 c e2 a2|a2 g2 f2 c2|g3 g e2 c2|d3 d g2 d2|f2 e2 d2 B2|c6 z2', chords: 'C|G|Am|F|C|G|F,G|C' },
    },
    order: [{ part: 'A', power: 0 }, { part: 'B', power: 1 }, { part: 'A', power: 1 }, { part: 'B', power: 2, up: 2 }],
  },
  {
    id: 'pancake-party', name: 'Pancake Party', about: 'Bouncy and silly', bpm: 118, up: 0, beat: 'swing', voice: 'pluck', sky: ['#8a2f5c', '#ffc25a'],
    parts: {
      A: { tune: 'G2 E G2 E C2|A2 A G E4|F2 A F2 A c2|B2 A2 G4|G2 E G2 E C2|A2 c2 A4|A2 F2 G2 B2|c6 z2', chords: 'C|Am|F|G|C|Am|F,G|C' },
      B: { tune: 'c c c2 A2 F2|B B B2 G4|G G G2 E2 C2|E2 A2 A4|c c c2 A2 F2|d d d2 B2 G2|A2 c2 B2 d2|c2 G2 c4', chords: 'F|G|C|Am|F|G|F,G|C' },
    },
    order: [{ part: 'A', power: 0 }, { part: 'B', power: 1 }, { part: 'A', power: 1 }, { part: 'B', power: 2 }],
  },
  {
    id: 'dinosaur-disco', name: 'Dinosaur Disco', about: 'Stompy and funky', bpm: 122, up: 3, beat: 'disco', voice: 'brass', sky: ['#12392f', '#c9d64a'],
    parts: {
      A: { tune: 'A,2 A,2 C2 D C|B,2 B,2 D4|A,2 A,2 C2 D C|B,2 ^G,2 E4|A,2 A,2 C2 D C|D2 D2 G4|F2 E2 D2 B,2|A,6 z2', chords: 'Am|G|F|E|Am|G|F,G|Am' },
      B: { tune: 'A A c2 A4|B B d2 B4|c2 B2 A2 E2|A6 z2|A A c2 A4|B B d2 B4|c2 d2 e4|e2 d2 B4', chords: 'F|G|Am|Am|F|G|C|E' },
    },
    order: [{ part: 'A', power: 0 }, { part: 'B', power: 1 }, { part: 'A', power: 1 }, { part: 'B', power: 2 }],
  },
  {
    id: 'popcorn-moon', name: 'Popcorn Moon', about: 'Slow and dreamy, good to start with', bpm: 100, up: 2, beat: 'dreamy', voice: 'bell', sky: ['#1b1650', '#c78be0'],
    parts: {
      A: { tune: 'E2 G2 c4|B2 G2 E4|F2 A2 c4|B2 A2 G4|E2 G2 c2 e2|d2 B2 G4|A2 c2 B2 d2|c8', chords: 'C|Em|F|G|C|Em|F,G|C' },
      B: { tune: 'e z e z c2 A2|c z c z A2 F2|G z G z c2 e2|d4 B4|e z e z c2 A2|a2 g2 f2 c2|d2 e2 d2 B2|c8', chords: 'Am|F|C|G|Am|F|G|C' },
    },
    order: [{ part: 'A', power: 0 }, { part: 'B', power: 1 }, { part: 'A', power: 2 }],
  },
  {
    id: 'high-five-friday', name: 'High Five Friday', about: 'Loud and cheerful', bpm: 132, up: 0, beat: 'rock', voice: 'chip', sky: ['#0f3d6e', '#ff7a59'],
    parts: {
      A: { tune: 'C C E2 G2 E2|D D G2 B4|E E A2 c2 A2|A2 G2 F4|C C E2 G2 E2|D D G2 B2 d2|c2 A2 B2 G2|c4 z4', chords: 'C|G|Am|F|C|G|F,G|C' },
      B: { tune: 'e2 e2 e d c2|d2 d2 d4|c2 c2 c B A2|A2 c2 f4|e2 e2 e d c2|d2 g2 d4|f2 e2 d2 B2|c2 g2 c4', chords: 'C|G|Am|F|C|G|F,G|C' },
    },
    order: [{ part: 'A', power: 0 }, { part: 'B', power: 1 }, { part: 'A', power: 1 }, { part: 'B', power: 2 }],
  },
];
