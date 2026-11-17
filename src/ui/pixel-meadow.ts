/* Pixel sprites for region 1 (小红帽): the meadow monsters, the pets that are not palette swaps, and the village
   people. Same rules as pixel.ts: left 16 columns, mirrored; short sprites are padded at the top so they stand on
   the same ground line. People share one face and one dress, with their own hair / hat / beard on top. */

export interface Sprite { rows: string[]; mirror?: boolean; pal?: Record<string, string | null>; dots?: [number, number, string][] }
type Dot = [number, number, string];
const line = (x: number, ys: number[], ch: string): Dot[] => ys.map(y => [x, y, ch]);

// ---- monsters ----
const SHEEP = [
  '................', '................', '................', '.......kkkk.kkkk', '.....kkwwwwkwwww', '....kwwwwwwwwwww',
  '...kwwwwiwwwwwww', '...kwwwwwwkkkkkk', '..kwwwwwwkAAAAAA', '.kkkkwwwkAAAAAAA', 'kAAAAkwkAAAAAAAA', '.kkkkwkAAwwwAAAA',
  '...kwwkAAwkwAAAA', '...kwwkAAwwwAAAA', '...kwwkAAAAAAAAA', '...kwwkAAAAAppAA', '...kwwwkAAAAAAAk', '...kwwwwkAAAAAAA',
  '..kwwwwwwkkkkkkk', '..kwwwwwwwwwwwww', '.kwwwiwwwwwwwwww', '.kwwwwwwwwwiwwww', '.kwwwwwwwwwwwwww', '..kwwwwiwwwwwwww',
  '..kwwwwwwwwwwwww', '...kkwwwwwwwwwww', '....kkkkkkkkkkkk', '.....kAk...kAk..', '.....kAk...kAk..', '....kAAk..kAAk..',
  '....kkkk..kkkk..', '................',
];
// the fox reuses the wolf's head shape with round eyes and a smile (see FOX_FACE in pixel.ts)
// (the 32-px canvas has no room for a tail beside the body, so the fire sits on its ear tips and cheeks)
export const FOX_TAIL: Dot[] = [
  ...([[3, 0, 'r'], [4, 0, 'y'], [2, 1, 'r'], [5, 1, 'o'], [3, 1, 'o'], [4, 1, 'y'], [2, 2, 'k'], [6, 2, 'r']] as Dot[]).flatMap(([x, y, c]) => [[x, y, c], [31 - x, y, c]] as Dot[]),
  ...line(4, [15, 16], 'r'), ...line(27, [15, 16], 'r'),
];
const FROG = [
  '.....kkkk.......', '....kwwwwk......', '...kwwkkwwk.....', '...kwwkkwwkkkkkk', '..klkkkkkkllllll', '.kllllllllllllll',
  'klllllllllllllll', 'kllpplllllllllll', 'klllllllllllllll', 'kgllkkkkkkkkkkkk', 'kgllllllllllllll', '.kgllllmmmmmmmmm',
  '.kgllmmmmmmmmmmm', '..kgllmmmmmmmmmm', '..kgllmmmmmmmmmm', '.kllgllmmmmmmmmm', 'kllkkgllmmmmmmmm', 'kkk..kgllmmmmmmm',
  '....kggllllmmmmm', '...kllkggggggggg', '..kllllkkkkkkkkk', '..kkkkk.........',
];
const PIG = [
  '...kkk..........', '...kqQk.........', '...kqQQkkkkkkkkk', '..kqqqqqqqqqqqqq', '.kqqqqqqqqqqqqqq', '.kqqqqqqqqqqqqqq',
  '.kqqqqkkqqqqqqqq', '.kqqqqkkqqqqqqqq', 'kqqnnqqqqqkkkkkk', 'kqnnqqqqqkQQQQQQ', 'kqqqqqqqqkQkkQQQ', 'kqqqqqqqqkQQQQQQ',
  '.kqqqqqqqqkkkkkk', '.kqqqqqqqqqqqqqk', '..kqqqqqqqqqqqqq', '..kqqqqqqqnnqqqq', '.kqqqqqqqnnnqqqq', '.kqqqqqqqqqqqqqq',
  '.kQqqqqqqqqqqqqq', '..kQqqqqqqqqqqqq', '..kQQqqqqqqqqqqq', '...kkQkkkkkkQkkk', '....kQk....kQk..', '....kkk....kkk..',
];
const BULL = [
  '................', '.ky.............', '.kyy............', '.kyyk...........', '..kyyk..........', '...kyykkkkkkkkkk',
  'kkkknnnnnnnnnnnn', 'knnNknnnnnnnnnnn', '.kkknnnnnnnnnnyy', '...knnnnnnnnnnyn', '...knnnkknnnnnnn', '...knnnkwnnnnnnn',
  '...knnnnnnnnnnnn', '..knnnnnmmmmmmmm', '..knnnnmmmmmmmmm', '..knnnnmmkkmmmmm', '..knnnnmmmmmmmmm', '...knnnkmmmmmmmm',
  '....kkkkkkkkkkkk', '...kNnnnnnnnnnnn', '..kNnnnnnnnnnnnn', '.kNnnnnnnnnnnnnn', '.kNnnnnnnmmmmmmm', '.kNnnnnnmmmmmmmm',
  '.kNNnnnnmmmmmmmm', '.kNNnnnnnmmmmmmm', '..kNNnnnnnnnnnnn', '..kkNNkkkkkkNNkk', '...kNNk....kNNk.', '...kNNk....kNNk.',
  '..kkkkk...kkkkk.', '................',
];
const MOTH = [
  '..kkkk..........', '.kcccck.......k.', 'kcccwcck......k.', 'kcccccccck...k..', 'kccccccccck..kkk', 'kcccvvcccccckvvv',
  'kcccvvcccccckvkv', 'kccccccccccckvvv', '.kcccccccccckvvv', '..kccccccccckvvv', '...kkcccccckvvvv', '....kkkkkkkkvvvv',
  '.....kcccccckvvv', '....kcccwccckvvv', '....kccccccckvvv', '....kcccvvcckvvv', '.....kccccckkvvv', '......kkkkk.kvvv',
  '.............kvv', '..............kk', '................', '................', '................',
];
const CHICK = [
  '...............k', '..............ky', '.........kkkkkyy', '.......kkyyyyyyy', '......kyyyyyyyyy', '.....kyyyyyyyyyy',
  '.....kyyyykkyyyy', '....kyyyyykwyyyy', '....kyyppyyyyyoo', '....kyyyyyyyyyoo', '...kyyyyyyyyyyyy', '..kYkyyyyyyyyyyy',
  '..kYYkyyyyyyyyyy', '..kYYYkyyyyyyyyy', '...kYkyyyyyyyyyy', '...kyyyyyyyyyyyy', '....kYyyyyyyyyyy', '.....kkYyyyyyyyy',
  '.......kkkkkkkkk', '.........ko..ko.', '........koook...',
];

// ---- people: hair / hat on top (rows 0–11), one face (12–18), one dress (19–31) ----
const FACE = ['....khhhssskksss', '....khhhssskwsss', '....khhhssskksss', '....khhssppsssss', '.....khssssssssk', '......ksssssssss', '.......kkkkkkkkk'];
const GLASSES = ['....khhsAAAAAsss', '....khhAsskkAAAA', '....khhsAAAAAsss'];
const DRESS = [
  '......kbbbbbbwww', '.....kbbbbbbbwww', '....kbbbbbbbbwww', '...ksbbbbbbbbwww', '...kskbbbbbbbwww', '....kbbbbbbbbwww',
  '...kbbbbbbbbbwww', '...kBbbbbbbbbbww', '..kBBbbbbbbbbbbb', '..kkkkkkkkkkkkkk', '..........ksk...', '.........kNNNk..',
  '.........kkkkk..',
];
const MOM = [
  '................', '................', '..........kkkkkk', '........kkhhhhhh', '.......khhhhhhhh', '......khhhHhhhhh',
  '.....khhhHhhhhhh', '.....khhhhhhhhhh', '....khhhhhhhhhhh', '....khhhhhhhhsss', '....khhhhhssssss', '....khhhhsssssss',
  ...FACE.slice(0, 4), '....khhssssssssk', '....khhkssssssss', '....khhhkkkkkkkk',
  '....khhkbbbbbwww', '....khhkbbbbbwww', '....kkkbbbbbbwww', ...DRESS.slice(3),
];
const GROCER = [
  '................', '................', '..........kkkkkk', '........kkyyyyyy', '.......kyyyyyyyy', '......kyyYyyyyyy',
  '.....kyyyyyyyYyy', '.....kyyyyyyyyyy', '....kyyYyyyyyyyy', '....kyyyyhhhhhhh', '....kyyyhhssssss', '....kyyyhsssssss',
  '....kyyyssskksss', '....kyyyssskwsss', '....kyyyssskksss', '....kyyssppsssss', '.....kyssssssssk', '......ksssssssss',
  '.......kkkkkkkkk', ...DRESS,
];
const GRANDMA = [
  '................', '............kkkk', '...........khhhh', '...........khhhh', '..........kkhhhh', '........kkhhhhhh',
  '......kkhhhhhhhh', '.....khhhhhhhhhh', '....khhhHhhhhhhh', '....khhhhhhhhsss', '....khhhhsssssss', '....khhhssssssss',
  ...GLASSES, ...FACE.slice(3), ...DRESS,
];
const CHIEF = [
  '................', '................', '..........kkkkkk', '........kkssssss', '.......kssssssss', '......ksssssssss',
  '.....kssssssssss', '.....kssssssssss', '....kiisssssssss', '....kiiissssssss', '....kiiissssssss', '....kiiisiiiisss',
  '....kiisAAAAAsss', '....kiiAsskkAAAA', '....kiisAAAAAsss', '....kiiiisssssss', '....kiiiiiiiiiii', '....kiiiiiiiiiii',
  '....kiiiaiiiiiii', '...kbkiiiiiiiiii', '..kbbbkiiiiaiiii', '..kbbbbkiiiiiiii', '..kbbbbbkiiiiiii', '..kbbbbbbkkiiiii',
  '..kbbbbbbbbkkkkk', '..kYYYYYYYYYYYYY', '..kbbbbbbbbbbbbb', '..kBbbbbbbbbbbbb', '..kkkkkkkkkkkkkk', '..........ksk...',
  '.........kNNNk..', '.........kkkkk..',
];
const BOOK: Dot[] = [
  ...[24, 25, 26, 27, 28, 29, 30].flatMap(x => [[x, 19, 'k'], [x, 25, 'k']] as Dot[]),
  ...[20, 21, 22, 23, 24].flatMap(y => [[24, y, 'k'], [25, y, 'r'], [26, y, 'r'], [27, y, 'y'], [28, y, 'r'], [29, y, 'r'], [30, y, 'k']] as Dot[]),
];
const SMITH = [
  '................', '................', '..........kkkkkk', '.........kgggggg', '........kggggggg', '........kggggggg',
  '.......kgggggggg', '.......knnnnnnnn', '...kkkgggggggggg', '...kkkkkkkkkkkkk', '....khhhssssssss', '....khhsshhhhsss',
  '....khhhssskksss', '....khhhssskwsss', '....khhhssskksss', '....khhhhhssssss', '....khhhhhhhhhhh', '.....khhhhhhhhhh',
  '......kkhhhhhhhh', '....kgnnkhhhhhhh', '...kggnnnkkhhhhh', '...kggnnnnnggggg', '..ksggnnnnnggggg', '..kskYYYYYYYYYYY',
  '...knnnnnnnggggg', '...knnnnnnnggggg', '...kNNNNNNNNNNNN', '...kNNNNNNNNNNNN', '...kkkkkkkkkkkkk', '..........kNk...',
  '.........kHHHk..', '.........kkkkk..',
];

export const MEADOW: Record<string, Sprite> = {
  dizzy_sheep: { rows: SHEEP, mirror: true },
  puddle_frog: { rows: FROG, mirror: true, pal: { l: '#4fb8c9', g: '#2e7f99', m: '#e8fbff' } },
  mud_pig: { rows: PIG, mirror: true },
  thunder_bull: { rows: BULL, mirror: true },
  // pets
  puddle_pal: { rows: FROG, mirror: true, pal: { l: '#7ccf5a', g: '#3f9c45', m: '#f4ffd6' }, dots: [[3, 8, 'c'], [2, 7, 'k'], [4, 6, 'c'], [29, 9, 'c'], [30, 7, 'c']] },
  mist_moth: { rows: MOTH, mirror: true, pal: { c: '#d7e6ff', v: '#8a6fd6' } },
  // village people
  mom: { rows: MOM, mirror: true, pal: { b: '#e8739a', B: '#b44d73' } },
  grocer: { rows: GROCER, mirror: true, pal: { y: '#5cb85c', Y: '#ffffff', b: '#f0a040', B: '#c07020', h: '#4a2c18' } },
  grandma: { rows: GRANDMA, mirror: true, pal: { h: '#d5d9e0', H: '#a3a9b4', b: '#8a6fd6', B: '#5f47a8' } },
  chief: { rows: CHIEF, mirror: true, pal: { b: '#4f9a62', B: '#2f6b42' }, dots: BOOK },
  smith: { rows: SMITH, mirror: true, pal: { g: '#4c8a3c', h: '#7a4a2a', H: '#4a2c18', n: '#a0673a', N: '#5a3a24' } },
  pipi: { rows: CHICK, mirror: true },
  // 三只小猪 (fairy tale; dots are on the 32-row grid: PIG has 8 blank rows on top)
  pig_hay: { rows: PIG, mirror: true, dots: [[9, 9, 'y'], [10, 9, 'y'], [11, 9, 'y'], [12, 9, 'y'], [13, 9, 'y'], [14, 9, 'y'], [15, 9, 'y'], [16, 9, 'y'], [17, 9, 'y'], [18, 9, 'y'], [19, 9, 'y'], [20, 9, 'y'], [21, 9, 'y'], [22, 9, 'y'], [11, 8, 'Y'], [14, 8, 'Y'], [17, 8, 'Y'], [20, 8, 'Y']] },
  pig_twig: { rows: PIG, mirror: true, pal: { q: '#f7b9a8', Q: '#d68a78' }, dots: [[26, 18, 'h'], [26, 19, 'h'], [26, 20, 'h'], [26, 21, 'h'], [26, 22, 'h'], [26, 23, 'h'], [26, 24, 'h'], [26, 25, 'h'], [27, 17, 'h'], [25, 17, 'l']] },
  pig_brick: { rows: PIG, mirror: true, pal: { q: '#f2a0b4', Q: '#c86a86' }, dots: [[8, 11, 'r'], [9, 11, 'r'], [10, 11, 'r'], [11, 11, 'r'], [12, 11, 'r'], [13, 11, 'r'], [14, 11, 'r'], [15, 11, 'r'], [16, 11, 'r'], [17, 11, 'r'], [18, 11, 'r'], [19, 11, 'r'], [20, 11, 'r'], [21, 11, 'r'], [22, 11, 'r'], [23, 11, 'r'], [8, 12, 'R'], [12, 12, 'R'], [16, 12, 'R'], [20, 12, 'R']] },
  mama_pig: { rows: PIG, mirror: true, pal: { q: '#f09aae', Q: '#bf6680' }, dots: [[14, 10, 'b'], [15, 11, 'B'], [16, 11, 'B'], [17, 10, 'b'], [13, 9, 'b'], [18, 9, 'b']] },
};
