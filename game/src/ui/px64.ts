/* 64 × 64 sample (the look of the user's reference picture, technique only): the hero in a three-quarter view
   facing right, drawn with the Px48 shape engine in its 'hard' style — flat lit faces, one clear shadow, a small
   highlight, a dark ink outline — plus hand-placed eyes, hair strands and shines. Not used in the game yet. */
import { Px48, RAMPS } from './px48';

const INK = '#22141c';

export function hero64() {
  const p = new Px48(64, 64, { hard: true, ink: INK });
  const hair = '#9a4e26', skin = 'skin', robe = 'robe', cape = '#c4363a';

  // cape, flowing back to the left
  p.poly([[25, 29], [36, 29], [31, 46], [24, 57], [11, 60], [15, 48], [20, 36]], cape);
  // legs: the far one (left), then the near one
  p.poly([[25.5, 47], [30.5, 47], [30, 57], [26, 57]], '#3a3550');
  p.poly([[32.5, 47], [37.5, 47], [37.5, 57], [33, 57]], '#3a3550');
  p.poly([[25, 56], [30.5, 56], [33, 60], [33, 62], [24.5, 62]], 'boot');
  p.poly([[32.5, 56], [38, 56], [41.5, 60], [41.5, 62], [32, 62]], 'boot');
  p.rect(25, 56, 31, 57.5, 'gold', { sep: 3 }).rect(32.5, 56, 38.5, 57.5, 'gold', { sep: 3 }); // boot cuffs
  // far arm, behind the body
  p.ellipse(23.5, 38, 3, 6, robe, () => true, { bias: -0.4 });
  p.ellipse(23, 44.5, 2.4, 2.2, skin, () => true, { bias: -0.3 });
  // body: tunic, flared hem with a gold band, belt with a buckle
  p.poly([[24, 30], [38, 30], [40, 44], [22.5, 44]], robe);
  p.poly([[22.5, 43], [40, 43], [43, 50], [20.5, 50]], (_x, y) => (y >= 48 ? 'gold' : robe));
  p.rect(22.5, 41, 40, 44, 'leather');
  p.rect(32, 41, 35, 44, 'gold', { sep: 3 });
  p.poly([[28, 30], [34, 30], [31, 36]], 'white');                       // collar
  p.ellipse(36.5, 31.5, 4.6, 3.2, 'gold');                               // shoulder guard
  p.dotsAt(RAMPS.robe[1], [27, 37], [27, 38], [27, 39], [26, 40], [36, 35], [37, 35], [38, 36], [30, 46], [30, 47], [35, 46], [36, 47]); // folds
  // the staff, held out in front, with a star
  p.line(41, 61, 52, 22, 1.2, 'wood');
  p.line(36.5, 32, 44.5, 39, 2.7, robe);                                 // near arm
  p.ellipse(46.2, 40, 2.8, 2.6, skin);                                   // hand round the staff
  const sx = 53, sy = 18;
  p.shape((x, y) => { const dx = Math.abs(x - sx), dy = Math.abs(y - sy); return dx + dy <= 5 && (dx < 1.6 || dy < 1.6 || dx + dy <= 3); }, 'gold', (x, y) => (x - sx < 0 && y - sy < 0 ? 0.95 : x - sx + y - sy > 1 ? -0.5 : 0.5));
  p.ellipse(52, 23.5, 1.8, 1.5, 'gold');

  // head (three-quarter view): hair at the back, face turned to the right, ear on the left
  p.ellipse(31, 16, 13, 11.5, hair);
  p.ellipse(34, 19.5, 10, 9.8, skin, () => true, { bias: 0.35 });
  p.ellipse(24.5, 21, 2.2, 3, skin, () => true, { bias: -0.2 });          // ear
  // spiky locks: along the top sweeping back, and a fringe falling over the forehead to the right
  for (const t of [[[19, 19], [14, 12], [22, 12]], [[21, 11], [18, 3], [27, 6]], [[25, 7], [27, -1], [33, 4]], [[31, 4], [38, -1], [40, 6]],
    [[37, 5], [47, 3], [45, 12]], [[42, 9], [49, 12], [45, 16]]] as [number, number][][]) p.poly(t, hair);
  for (const t of [[[24, 9], [32, 9], [27, 17]], [[29, 8], [38, 9], [34, 17]], [[35, 8], [45, 10], [42, 18]]] as [number, number][][]) p.poly(t, hair, () => true, { sep: 1 });
  p.poly([[20, 16], [24, 15], [23, 25], [20, 27]], hair, () => true, { sep: 1 });
  // hair strands and shine
  p.dotsAt(RAMPS.hair[1], [27, 9], [28, 10], [31, 7], [32, 8], [36, 8], [37, 9], [22, 20], [22, 21]);
  p.dotsAt(RAMPS.hair[4], [26, 7], [27, 7], [28, 6], [29, 6], [24, 10], [25, 9]);

  // eyes: the near one wide, the far one narrow; dark top, coloured iris, two shines
  const eye = (x0: number, w: number) => {
    for (let dy = 0; dy < 6; dy++) for (let dx = 0; dx < w; dx++) p.dot(x0 + dx, 19 + dy, dy < 2 ? INK : dy < 4 ? '#3a4a9a' : '#6a8ae0');
    p.dot(x0, 20, '#ffffff').dot(x0 + 1, 20, '#ffffff').dot(x0 + w - 1, 23, '#cfe0ff');
    for (let dx = -1; dx <= w; dx++) p.dot(x0 + dx, 17, RAMPS.hair[0]);          // brow
  };
  eye(36, 3); eye(30, 2);
  p.dotsAt(RAMPS.skin[1], [41, 22], [41, 23]);                          // nose
  p.dotsAt('#9c3a36', [37, 27], [38, 27], [39, 26]);                    // small smile
  p.dotsAt('#ff9a9a', [29, 25], [30, 25], [41, 25]);                    // blush

  // shines and sparkle
  p.dotsAt('#ffffff', [37, 31], [36, 31], [52, 16], [51, 17]);
  p.dotsAt('#fff6c8', [58, 13], [59, 12], [57, 25], [47, 13]);
  return p;
}

/** 128 × 128 sample: the same hero facing us, with room for real detail (eyes with an iris and two shines, hair in
   locks, shoulder guards, a belt buckle, folds, a gold-trimmed hem). Shown at 1× in battle (128 px tall). */
export function hero128() {
  const p = new Px48(128, 128, { hard: true, ink: INK });
  const hair = '#9a4e26', skin = 'skin', robe = 'robe', cape = '#c4363a', cx = 64;

  // cape behind, wider at the bottom, its hem cut into points
  p.poly([[44, 54], [84, 54], [98, 123], [30, 123]], cape, (x, y) => !(y > 118 && Math.floor(x / 4) % 2 === 0));
  // legs and boots
  p.rect(50, 102, 61, 116, '#3a3550').rect(67, 102, 78, 116, '#3a3550');
  p.poly([[48, 110], [62, 110], [63, 121], [62, 125], [45, 125], [45, 120]], 'boot');
  p.poly([[66, 110], [80, 110], [83, 120], [83, 125], [66, 125], [65, 121]], 'boot');
  p.rect(47, 109, 63, 113, 'gold').rect(65, 109, 81, 113, 'gold');
  // arms (behind the body's edge), cuffs, hands
  p.ellipse(39, 72, 6.5, 15, robe).ellipse(89, 72, 6.5, 15, robe);
  p.rect(32.5, 82, 45.5, 86, 'gold').rect(82.5, 82, 95.5, 86, 'gold');
  p.ellipse(39, 90.5, 5.5, 5, skin).ellipse(89, 90.5, 5.5, 5, skin);
  // tunic, flared hem with a gold band, belt and buckle
  p.poly([[46, 53], [82, 53], [86, 90], [42, 90]], robe);
  p.poly([[42, 86], [86, 86], [93, 104], [35, 104]], (_x, y) => (y >= 98.5 ? 'gold' : robe));
  p.rect(42, 80, 86, 87, 'leather');
  p.rect(58, 78.5, 70, 88.5, 'gold');
  p.rect(61, 81, 67, 86, 'leather', { sep: 3 });
  p.poly([[54, 53], [74, 53], [64, 68]], 'white');                                  // collar
  p.poly([[58, 53], [70, 53], [64, 61]], skin, () => true, { sep: 2 });             // neck
  p.ellipse(45, 58, 10, 6.5, 'gold').ellipse(83, 58, 10, 6.5, 'gold');             // shoulder guards
  // the staff in the right hand, with a star
  p.line(97, 124, 105, 34, 2.2, 'wood');
  p.ellipse(89.5, 90, 5.5, 4.5, skin);
  p.rect(101, 38, 108, 42, 'gold');
  const sx = 106, sy = 24;
  p.shape((x, y) => { const dx = Math.abs(x - sx), dy = Math.abs(y - sy); return dx + dy <= 11 && (dx < 3.4 || dy < 3.4 || dx + dy <= 6.5); }, 'gold',
    (x, y) => (x - sx < 0 && y - sy < 0 ? 0.95 : x - sx + y - sy > 2 ? -0.5 : 0.5));

  // head: hair mass behind, ears, face
  p.ellipse(cx, 27, 28, 25, hair, (_x, y) => y < 58);
  p.ellipse(41, 37, 4, 6, skin, () => true, { bias: -0.2 }).ellipse(87, 37, 4, 6, skin, () => true, { bias: -0.2 });
  p.ellipse(cx, 33, 21, 20, skin, () => true, { flat: 3 });
  p.ellipse(cx, 33, 21, 20, skin, (x, y) => x > 78 || y > 49, { flat: 1, sep: 3 });   // soft shadow down the right cheek and chin
  p.ellipse(cx, 22, 25, 12, hair, (_x, y) => y < 21);                                  // hair cap over the forehead
  // spiky locks on top and a fringe falling over the forehead
  for (const t of [[[37, 30], [28, 16], [42, 18]], [[39, 18], [34, 3], [50, 10]], [[47, 10], [52, -2], [62, 7]], [[60, 7], [70, -3], [74, 7]],
    [[71, 8], [84, 0], [82, 13]], [[80, 13], [94, 12], [88, 24]], [[86, 22], [96, 30], [90, 34]]] as [number, number][][]) p.poly(t, hair);
  for (const t of [[[40, 20], [52, 18], [42, 38]], [[48, 16], [62, 16], [53, 31]], [[57, 15], [70, 15], [64, 28]], [[66, 16], [80, 18], [75, 31]], [[76, 18], [88, 20], [86, 38]]] as [number, number][][])
    p.poly(t, hair, () => true, { sep: 1 });
  p.poly([[40, 30], [45, 28], [44, 50], [39, 52]], hair, () => true, { sep: 1 }).poly([[88, 30], [83, 28], [84, 50], [89, 52]], hair, () => true, { sep: 1 });
  // strands and shine in the hair
  for (const [x, y] of [[46, 12], [47, 13], [56, 8], [57, 9], [66, 7], [67, 8], [76, 9], [77, 10], [50, 22], [51, 23], [60, 21], [70, 22]] as const) p.dot(x, y, RAMPS.hair[1]);
  for (const [x, y] of [[44, 9], [45, 8], [46, 8], [47, 7], [48, 7], [52, 5], [53, 4], [42, 11]] as const) p.dot(x, y, RAMPS.hair[4]);

  // eyes: lash line, dark top, two blues, pupil, two shines; brows
  const eye = (x0: number, flip: boolean) => {
    for (let dy = 0; dy < 11; dy++) for (let dx = 0; dx < 8; dx++) {
      if ((dy === 0 || dy === 10) && (dx === 0 || dx === 7)) continue; // rounded corners
      p.dot(x0 + dx, 31 + dy, dy < 3 ? INK : dy < 7 ? '#33449a' : '#6a90e8');
    }
    for (let dx = -2; dx <= 9; dx++) p.dot(x0 + dx, 30, INK);                       // lash line
    p.dot(flip ? x0 + 9 : x0 - 2, 31, INK);
    for (const [dx, dy] of [[2, 4], [3, 4], [4, 4], [5, 4], [3, 5], [4, 5], [3, 6], [4, 6]]) p.dot(x0 + dx, 31 + dy, '#1a1a3a'); // pupil
    for (const [dx, dy] of [[1, 2], [2, 2], [1, 3], [2, 3], [3, 3]]) p.dot(x0 + dx, 31 + dy, '#ffffff');            // big shine
    p.dot(x0 + 6, 38, '#ffffff').dot(x0 + 5, 39, '#cfe0ff');
    for (let dx = 0; dx < 9; dx++) p.dot(x0 + dx - (flip ? 0 : 1), 25 - (flip ? (dx > 5 ? 1 : 0) : dx < 3 ? 1 : 0), RAMPS.hair[0]); // brow
  };
  eye(47, false); eye(73, true);
  p.dotsAt(RAMPS.skin[1], [64, 43], [65, 44]);                                      // nose
  p.dotsAt('#8c2e34', [60, 48], [61, 49], [62, 49], [63, 49], [64, 49], [65, 49], [66, 49], [67, 48]); // smile
  p.dotsAt('#e86a6a', [62, 50], [63, 50], [64, 50], [65, 50]);
  for (const bx of [46, 77]) for (let i = 0; i < 5; i++) p.dot(bx + i, 45, '#ff9a9a').dot(bx + i + (i % 2), 46, '#ffb0ae');  // blush

  // folds and details on the clothes
  for (const [x, y] of [[52, 66], [52, 67], [53, 68], [53, 69], [76, 66], [76, 67], [75, 68], [75, 69], [48, 92], [49, 93], [80, 92], [79, 93], [56, 94], [72, 94]] as const) p.dot(x, y, RAMPS.robe[1]);
  for (const [x, y] of [[64, 71], [63, 72], [64, 72], [65, 72], [64, 73]] as const) p.dot(x, y, RAMPS.gold[3]);     // star on the chest
  p.dotsAt('#ffffff', [41, 55], [42, 55], [43, 54], [79, 55], [80, 54], [104, 19], [103, 20], [102, 21]);
  p.dotsAt('#fff6c8', [118, 14], [119, 13], [117, 34], [92, 12], [116, 24]);
  return p;
}
