// Every game on the site, in the order of the home page tiles.
// To add one: a file in src/games/, a picture in src/components/Tile.astro, and a line here.
export const games = [
  { slug: 'puddle-hopper', name: 'Puddle Hopper', blurb: 'Hop across the lily pads', description: 'Help an orange frog hop across ponds of drifting lily pads. A free game with no ads.' },
  { slug: 'lantern-path', name: 'Lantern Path', blurb: 'Bounce the light', description: 'Turn mirrors to bounce light to every lantern. 30 free puzzles with no ads.' },
  { slug: 'number-orchard', name: 'Number Orchard', blurb: 'Pick apples that add up', description: 'Pick apples that add up to the number on the sign. A free maths game with no ads.' },
] as const;
