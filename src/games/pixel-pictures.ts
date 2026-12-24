// The hidden pictures in Pixel Patch. Each letter is a colour (see play.css), a dot is empty.
// After changing one, run: node scripts/check-pixel-pictures.ts
const draw = (name: string, art: string) => ({ name, rows: art.trim().split(/\s+/) });
export const pictures = [
  draw('A heart', '.r.r. rrrrr rrrrr .rrr. ..r..'),
  draw('A mushroom', '.rrr. rrwrr rrrrr ..e.. ..e..'),
  draw('A house', '..r.. .rrr. rrrrr .yyy. .yny.'),
  draw('A boat', '..e.. ..ee. ..n.. nnnnn .nnn.'),
  draw('A tulip', 'r.r.r rrrrr .rrr. ..g.. .gg..'),
  draw('A cat', 'oo....oo ooo..ooo oooooooo o.oooo.o oooooooo oo.pp.oo .oooooo. ..oooo..'),
  draw('An apple', '...n.... ...ngg.. .rrrrrr. rrrrrrrr rrrrrrrr rrrrrrrr .rrrrrr. ..rrrr..'),
  draw('An ice cream', '..pppp.. .pppppp. pppppppp pppppppp .nnnnnn. ..nnnn.. ..nnnn.. ...nn...'),
  draw('An umbrella', '...v.... .vvvvvv. vvvvvvvv vpvvpvvp ...n.... ...n.... .n.n.... .nnn....'),
  draw('A duck', '..yyy... .ykyy... ooyyy... ...yy..y .yyyyyyy yyyyyyyy yyyyyyy. .oo.oo..'),
  draw('A rocket', '...rr... ..eeee.. ..ebbe.. ..eeee.. ..eeee.. .reeeer. rr.ee.rr ...oo...'),
  draw('A key', '..yyyy.. .yy..yy. .yy..yy. ..yyyy.. ...yy... ...yyy.. ...yy... ...yyyy.'),
  draw('A tree', '...dddd... ..dddddd.. .dddrdddd. .dddddddd. ddrddddrdd .dddddddd. ...nnnn... ....nn.... ....nn.... ..gggggg..'),
  draw('A castle', 'e.e.ee.e.e eeeeeeeeee .eeeeeeee. .eebeebee. .eebeebee. .eeeeeeee. .eeennneee .eennnnee. .eennnnee. .eennnnee.'),
  draw('A hot drink', '..e..e.... ...e..e... ..e..e.... bbbbbbbb.. bbbbbbbbbb bbbbbbbb.b bbbbbbbbbb bbbbbbbb.. .bbbbbb... eeeeeeeeee'),
  draw('A butterfly', 'vv......vv vvv.kk.vvv vpvvkkvvpv vvvvkkvvvv .vvvkkvvv. ..vvkkvv.. .vvvkkvvv. .vpvkkvpv. .vvv..vvv. ..v....v..'),
  draw('A snail', '...oooo... ..oonnoo.. .oonoonoo. .oonooonog .oonnnnogg ..oooooogg ..oooooggg gggggggggg gggggggggg .gggggggg.'),
  draw('A turtle', '...dddd... ..dgddgd.. .dddddddd. .dgddgddgg dddddddggg ddddddddgk gggggggggg .gg...gg.. .gg...gg.. .gg...gg..'),
  draw('A whale', '.c.c...... ..c....... ..c.....bb .bbbb...bb bbbbbbb.b. bkbbbbbbb. bbbbbbbbb. bbbbbbbb.. .eeeeee... ..eeeee...'),
  draw('An owl', 'n........n nnn....nnn nnnnnnnnnn nyynnnnyyn nykynnykyn nyynoonyyn nnnnoonnnn .nneeeenn. .nneeeenn. ..oo..oo..'),
  draw('A frog', '.gg....gg. gkkg..gkkg gkkggggkkg gggggggggg gggggggggg ggrrrrrrgg .gggggggg. .gwwwwwwg. gggwwwwggg ggg.gg.ggg'),
  draw('A teddy bear', 'nnn....nnn nonnnnnnon nnnnnnnnnn .nnnnnnnn. .nknnnnkn. .nnnkknnn. .nnnoonnn. ..nnnnnn.. .nnnnnnnn. nnnnoonnnn'),
];

/** The lengths of each run of filled squares. */
export const clue = (line: boolean[]) => line.map((f) => (f ? '1' : '0')).join('').split(/0+/).filter(Boolean).map((run) => run.length);
