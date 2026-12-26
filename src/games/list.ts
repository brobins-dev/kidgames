// Every game on the site, in the order of the home page tiles.
// To add one: a file in src/games/, a picture in src/components/Tile.astro, a line in src/games/main.ts, and a line here.
export const games = [
  { slug: 'puddle-hopper', name: 'Puddle Hopper', blurb: 'Hop across the lily pads', description: 'Help an orange frog hop across ponds of drifting lily pads. A free game with no ads.' },
  { slug: 'lantern-path', name: 'Lantern Path', blurb: 'Bounce the light', description: 'Turn mirrors to bounce light to every lantern, through six night gardens. 90 free puzzles with no ads.' },
  { slug: 'number-orchard', name: 'Number Orchard', blurb: 'Pick apples that add up', description: 'Pick apples that add up to the number on the sign. A free maths game with no ads.' },
  { slug: 'comet-courier', name: 'Comet Courier', blurb: 'Fly parcels between planets', description: 'Fly a little rocket between planets, deliver parcels and dodge the space rocks. Free, with no ads.' },
  { slug: 'burrow-builders', name: 'Burrow Builders', blurb: 'Dig the moles a way home', description: 'Dig tunnels to bring a family of moles home in as few digs as you can. 24 free puzzles with no ads.' },
  { slug: 'echo-lights', name: 'Echo Lights', blurb: 'Copy the pattern', description: 'Watch the four lights, then tap them back in the same order. Play solo or pass it round. A free memory game with no ads.' },
  { slug: 'word-garden', name: 'Word Garden', blurb: 'Grow flowers from words', description: 'Make words from a handful of letters and watch your garden bloom. 30 free gardens with no ads.' },
  { slug: 'marble-meadow', name: 'Marble Meadow', blurb: 'Roll into the hole', description: 'Aim a marble past logs, ponds and bouncy mushrooms. 18 free courses with no ads.' },
  { slug: 'tidy-tides', name: 'Tidy Tides', blurb: 'Sort the sea treasure', description: 'Sort shells, starfish and pearls into matching jars. 30 free puzzles with no ads.' },
  { slug: 'pixel-patch', name: 'Pixel Patch', blurb: 'Find the hidden picture', description: 'Use the number clues to uncover hidden pictures. 22 free puzzles with no ads.' },
  { slug: 'castle-chess', name: 'Castle Chess', blurb: 'Play against the computer', description: 'Play real chess against eight computer opponents, from a gentle Duckling to a fierce Dragon. Free, with no ads.' },
  { slug: 'rhythm-road', name: 'Rhythm Road', blurb: 'Tap along to the music', description: 'Tap the bars in time to ten tunes, or play along to a song you own. A free music game with no ads.' },
  { slug: 'painted-planet', name: 'Painted Planet', blurb: 'Color by number', description: 'Zoom in and color by number: 50 real photos of animals, flowers and spacecraft, from easy to expert. Free, with no ads.' },
  { slug: 'waterslide-whoosh', name: 'Waterslide Whoosh', blurb: 'Swipe, dodge and splash', description: 'Swipe to dodge on a twisty 3D waterslide and pick the right tunnel. 25 free levels in five worlds, with no ads.' },
] as const;
