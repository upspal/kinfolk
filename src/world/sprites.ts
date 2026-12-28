import { fromSprite, type PixelArt } from './canvas';

export const INK = '#22304A';

/* ---------- People ---------- */
const FACE = [
  '...HHHHHH...',
  '..HHHHHHHH..',
  '.HHHHHHHHHH.',
  '.HHSSSSSSHH.',
  '.HSSSSSSSSH.',
  '.HSESSSSESH.',
  '..SESSSSES..',
  '..CSSSSSSC..',
  '...SSMMSS...',
  '....NNNN....',
  '..TTTTTTTT..',
  '.TTTTTTTTTT.',
  '.STTUTTUTTS.',
  '..TTTTTTTT..',
  '..BBBBBBBB..',
  '..BBB..BBB..',
  '..OO....OO..',
];
const replace = (rows: string[], edits: Record<number, string>) => rows.map((r, i) => edits[i] ?? r);
const LONG = replace(FACE, {
  5: 'HHSESSSSESHH', 6: 'HHSESSSSESHH', 7: 'HHCSSSSSSCHH', 8: 'HH.SSMMSS.HH', 9: 'HH..NNNN..HH',
  10: 'HHTTTTTTTTHH', 13: '..TTTTTTTT..', 14: '..TTTTTTTT..', 15: '..BB....BB..',
});
const BOB = replace(FACE, { 5: 'HHSESSSSESHH', 6: 'HHSESSSSESHH', 7: 'HHCSSSSSSCHH', 8: 'HHHSSMMSSHHH', 14: '..TTTTTTTT..', 15: '..BB....BB..' });
const DADI = ['....HHHH....', '....HHHH....', ...replace(FACE, {
  3: '.HHSSDDSSHH.', 4: '.HSSSSSSSSH.', 12: '.SUUTTTTTTS.', 13: '..TUUTTTTT..', 14: '..TTUUTTTT..', 15: '..TTTUUTTT..',
})];
const DADA = replace(FACE, {
  1: '..HHSSSSHH..', 2: '.HHSSSSSSHH.', 3: '.HSSSSSSSSH.', 5: '.HGEGSSGEGH.', 6: '..GGGSSGGG..', 8: '...HHHHHH...', 9: '....SMMS....',
  13: '..TTTTTTTT..', 14: '..TTTTTTTT..',
});
const skin = { S: '#D99A6C', C: '#E07A6B', N: '#C4845A', E: INK, M: '#A3433F' };

export const AVATARS = ['marigold', 'indigo', 'leaf', 'rose', 'dadi', 'dada'] as const;
export type AvatarKey = (typeof AVATARS)[number];
const people: Record<AvatarKey, { rows: string[]; pal: Record<string, string>; top: number }> = {
  marigold: { rows: LONG, top: 0, pal: { ...skin, H: '#3A2434', T: '#FFB52E', U: '#E08912', B: '#C92F62', O: '#7A3B2E' } },
  indigo:   { rows: FACE, top: 0, pal: { ...skin, S: '#C98755', N: '#B0713F', H: '#2A2233', T: '#4A6FD0', U: '#F5F0E0', B: '#39415E', O: '#6B4A3A' } },
  leaf:     { rows: FACE, top: 0, pal: { ...skin, S: '#E9B48C', N: '#D39A70', H: '#5A3A22', T: '#3E9B5F', U: '#2B7A47', B: '#C9A66B', O: '#4B3A35' } },
  rose:     { rows: BOB,  top: 0, pal: { ...skin, S: '#E9B48C', N: '#D39A70', H: '#1F1B2E', T: '#E86A92', U: '#FFFFFF', B: '#6D4C9F', O: '#3B2E4F' } },
  dadi:     { rows: DADI, top: 2, pal: { ...skin, D: '#C92F62', H: '#E4E2EA', T: '#7C4FA3', U: '#FFB52E', B: '#7C4FA3', O: '#8A5A3C' } },
  dada:     { rows: DADA, top: 0, pal: { ...skin, S: '#C98755', N: '#B0713F', G: '#5A4636', H: '#F1EFEA', T: '#F7F2E4', U: '#D8CDB4', B: '#B9AD94', O: '#7A5238' } },
};
const accessories: Record<string, { rows: string[]; pal: Record<string, string>; x: number; y: number }> = {
  flower: { rows: ['.R.', 'RYR', '.R.'], pal: { R: '#E4234F', Y: '#FFD84D' }, x: 9, y: 1 },
  cap: { rows: ['...KKKKKK...', '..KKKKKKKK..', '.KKKKKKKKKK.', 'LLLLLLLLLLLL'], pal: { K: '#F26B3A', L: '#C94C1F' }, x: 0, y: -1 },
  scarf: { rows: ['.RWRWRWRW.', '.WRWRWRWR.', '.......RW.', '.......WR.'], pal: { R: '#C92F62', W: '#FFF3DC' }, x: 1, y: 9 },
  crown: { rows: ['Y..YY..Y', 'YYYRRYYY', 'YYYYYYYY'], pal: { Y: '#FFC93C', R: '#E4234F' }, x: 2, y: -2 },
};
const cache = new Map<string, PixelArt>();
export function personArt(key: string, accessory?: string | null): PixelArt {
  const id = `${key}/${accessory ?? ''}`;
  let art = cache.get(id);
  if (!art) {
    const p = people[key as AvatarKey] ?? people.marigold;
    const rows = p.rows.map((r) => [...r]);
    const pal = { ...p.pal };
    let head = p.top;
    const a = accessory ? accessories[accessory] : undefined;
    if (a) {
      while (head + a.y < 0) { rows.unshift([...'............']); head++; }
      a.rows.forEach((r, j) => [...r].forEach((ch, i) => { if (ch !== '.') rows[head + a.y + j][a.x + i] = String.fromCharCode(ch.charCodeAt(0) + 32); }));
      for (const [k, v] of Object.entries(a.pal)) pal[k.toLowerCase()] = v;
    }
    art = fromSprite(rows.map((r) => r.join('')), pal, INK);
    cache.set(id, art);
  }
  return art;
}

/* ---------- Pets and garden things ---------- */
const CALL = ['..PPP.PPP..', '.PPPPPPPPP.', '.PPPDPDPPP.', '..PPDYDPP..', '.PPDYYYDPP.', '.PPPDYDPPP.', '.PPPPDPPPP.', '..PPP.PPP..', '.....G.....', '.GG..G..GG.', '..GG.G.GG..', '...GGGGG...', '.....G.....'];
const LILY = ['.P..P..P.', '.PP.P.PP.', '.PPPPPPP.', '.PPDYDPP.', '..PDYDP..', '..PPPPP..', '...PPP...', '....G....', '.GG.G....', '..GGG.GG.', '....GGG..', '....G....'];
const BUD = ['.........', '....P....', '...PPP...', '..PPDPP..', '..PPDPP..', '..GPPPG..', '...GGG...', '....G....', '.GG.G....', '..GGG.GG.', '....GGG..', '....G....'];
const things: Record<string, { rows: string[]; pal: Record<string, string> }> = {
  cat: { rows: ['O...O.....', 'OO.OO....O', 'OOOOO....O', 'OEOEO...OO', 'OOPOOOOOO.', '.OOOOWOOO.', '..OWWOOOO.', '..OO..OO..'], pal: { O: '#EE9238', W: '#FFE9CC', E: INK, P: '#C92F62' } },
  dog: { rows: ['BB.BBB.BB..', 'BBWWWWWBB..', 'BBWEWEWBB.W', '.BWWWWWB..W', '..WWEWWWWWW', '...WWWWWWB.', '...WWBWWWW.', '...WW..WW..'], pal: { B: '#8A5A3C', W: '#F3DFC1', E: INK } },
  parrot: { rows: ['..GGG...', '.GGEGG..', '.GGGGRR.', '..GGGR..', '.LGGGG..', '.LLGGG..', '..LLG...', '..LL....', '.LL.....'], pal: { G: '#3FBF5F', L: '#1F8A48', R: '#E4234F', E: INK } },
  // Flowers that remember: a big one for a call, a lily for a voice note, a bud for one not heard yet.
  'call-0': { rows: CALL, pal: { P: '#E4234F', D: '#A3163B', Y: '#FFE066', G: '#2B7A47' } },
  'call-1': { rows: CALL, pal: { P: '#FF8A3D', D: '#D05A14', Y: '#FFE066', G: '#2B7A47' } },
  'call-2': { rows: CALL, pal: { P: '#B06BE0', D: '#7C3FB0', Y: '#FFE066', G: '#2B7A47' } },
  'voice-0': { rows: LILY, pal: { P: '#FFD0DC', D: '#F0709A', Y: '#FFF3B0', G: '#2B7A47' } },
  'voice-1': { rows: LILY, pal: { P: '#FFF6D8', D: '#E9B030', Y: '#FFF3B0', G: '#2B7A47' } },
  'voice-2': { rows: LILY, pal: { P: '#BFE6FF', D: '#4C93DA', Y: '#FFF3B0', G: '#2B7A47' } },
  bud: { rows: BUD, pal: { P: '#FF8FAB', D: '#D23C6E', G: '#2B7A47' } },
  marigolds: { rows: ['.YY..OO..YY.', 'YOOYOYYOYOOY', '.YY..OO..YY.', '.G.YY.G.OO..', '.GYOOYGOYYO.', 'GG.YYGG.OOG.', '.GG.G.GG.GG.'], pal: { Y: '#FFC93C', O: '#F28A1C', G: '#2B7A47' } },
  lantern: { rows: ['..K..', '.KKK.', 'KYYYK', 'KYWYK', 'KYYYK', '.KKK.', '..K..', '..K..', '..K..', '..K..', '.KKK.'], pal: { K: '#4A3A44', Y: '#FFC93C', W: '#FFF6D0' } },
  tulsi: { rows: ['...G.G...', '.GLGGGL..', 'GGGLGGGG.', '.GGGGLGG.', '..LGGGG..', '....S....', 'RRRRRRRRR', '.RWRWRWR.', '.RRRRRRR.', 'RRRRRRRRR'], pal: { G: '#2F8F4E', L: '#5BBF6A', S: '#7A5238', R: '#C2562F', W: '#FFF3DC' } },
  swing: { rows: ['WWWWWWWWWWWWWWWW', '.W..R......R..W.', '.W..R......R..W.', '.W..R......R..W.', '.W..R......R..W.', '.W..R......R..W.', '.W..R......R..W.', '.W..R......R..W.', '.W..R......R..W.', '.W..R......R..W.', '.W..RPPPPPPR..W.', '.W...VVVVVV...W.', '.W............W.', 'WWW..........WWW'], pal: { W: '#8A5A3C', R: '#D9C39A', P: '#C92F62', V: '#8E1F45' } },
  fountain: { rows: ['......A......', '....A.A.A....', '...A..A..A...', '..A...S...A..', '..A.SSSSS.A..', '......S......', 'SSSSSSSSSSSSS', 'SAWAAAWAAAWAS', '.SAAAAAAAAAS.', '..SSSSSSSSS..'], pal: { A: '#6CC7E6', W: '#E8FAFF', S: '#A9AFC0' } },
  mailbox: { rows: ['.RRRRR.', 'RRRRRRR', 'RKKKKKR', 'RRRRRRR', 'RRWWWRR', 'RRRRRRR', '..KKK..', '..KKK..', '..KKK..'], pal: { R: '#D8352F', K: '#3B2E3B', W: '#FFF3DC' } },
};
export const thingArt = (key: string): PixelArt | null => {
  const id = `thing/${key}`;
  const it = things[key] ?? accessories[key];
  if (!cache.has(id) && it) cache.set(id, fromSprite(it.rows, it.pal, INK));
  return cache.get(id) ?? null;
};
export const spriteRows = (key: string) => things[key];

/* ---------- Icons: 11x11, # = main colour, o = accent ---------- */
const I: Record<string, string> = {
  basket: '...#####...|..#.....#..|.#.......#.|###########|#ooooooooo#|#o#o#o#o#o#|#ooooooooo#|.#o#o#o#o#.|.#ooooooo#.|..#######..',
  heart: '..##...##..|.#oo#.#oo#.|#oooo#oooo#|#ooooooooo#|#ooooooooo#|.#ooooooo#.|..#ooooo#..|...#ooo#...|....#o#....|.....#.....',
  together: '..##...##..|.#oo#.#oo#.|.#oo#.#oo#.|..##...##..|.####.####.|#oooo#oooo#|#oooo#oooo#|#oooo#oooo#|###########',
  gift: '..##...##..|.#..#.#..#.|..#######..|###########|#oooo#oooo#|###########|.#ooo#ooo#.|.#ooo#ooo#.|.#ooo#ooo#.|.#########.',
  star: '.....#.....|....#o#....|....#o#....|####ooo####|#ooooooooo#|.#ooooooo#.|..#ooooo#..|..#ooooo#..|.#ooo#ooo#.|.#o##.##o#.|.##.....##.',
  phone: '.###.......|#ooo#......|#ooo#......|#oo#.......|.#oo#......|.#ooo#.....|..#ooo#.##.|...#ooo#oo#|....#ooooo#|.....#ooo#.|......###..',
  mic: '....###....|...#ooo#...|...#ooo#...|...#ooo#...|.#.#ooo#.#.|.#.#ooo#.#.|.#..###..#.|..#.....#..|...#####...|.....#.....|...#####...',
  camera: '...#####...|...#ooo#...|###########|#ooo###ooo#|#oo#...#oo#|#oo#...#oo#|#oo#...#oo#|#ooo###ooo#|###########',
  scroll: '.#########.|#o#oooooo#.|#o#o####o#.|.##oooooo#.|..#o####o#.|..#oooooo#.|..#o###oo#.|..#oooooo##|..#o#######|..#oooooo#o|...#######.',
  home: '.....#.....|....#o#....|...#ooo#...|..#ooooo#..|.#ooooooo#.|###########|.#ooooooo#.|.#oo###oo#.|.#oo#.#oo#.|.#oo#.#oo#.|.####.####.',
  flame: '.....#.....|....##.....|....#o#....|...#oo#.#..|..#ooo##o#.|.#ooooooo#.|.#oo#oooo#.|.#o#.#ooo#.|.#o#..#oo#.|..##..#o#..|...####....',
  bell: '.....#.....|....###....|...#ooo#...|..#ooooo#..|..#ooooo#..|..#ooooo#..|..#ooooo#..|.#ooooooo#.|###########|....#o#....|.....#.....',
  person: '...#####...|..#ooooo#..|..#ooooo#..|..#ooooo#..|...#ooo#...|....###....|..#######..|.#ooooooo#.|#ooooooooo#|#ooooooooo#|###########',
  check: '...........|.........##|........##.|.......##..|#.....##...|##...##....|.##.##.....|..###......|...#.......',
  plus: '....###....|....#o#....|....#o#....|.####o####.|.#ooooooo#.|.####o####.|....#o#....|....#o#....|....###....',
  play: '..##.......|..#o##.....|..#ooo##...|..#ooooo##.|..#ooooooo#|..#ooooo##.|..#ooo##...|..#o##.....|..##.......',
  stop: '.#########.|.#ooooooo#.|.#ooooooo#.|.#ooooooo#.|.#ooooooo#.|.#ooooooo#.|.#ooooooo#.|.#ooooooo#.|.#########.',
  book: '.###...###.|#ooo#.#ooo#|#o##o#o##o#|#oooo#oooo#|#o##o#o##o#|#oooo#oooo#|#o##o#o##o#|#oooo#oooo#|.####o####.|.....#.....',
  clock: '...#####...|..#ooooo#..|.#ooo#ooo#.|#oooo#oooo#|#oooo#oooo#|#oooo###oo#|#ooooooooo#|#ooooooooo#|.#ooooooo#.|..#ooooo#..|...#####...',
  pin: '...#####...|..#ooooo#..|.#oo###oo#.|.#oo#.#oo#.|.#oo###oo#.|.#ooooooo#.|..#ooooo#..|...#ooo#...|...#ooo#...|....#o#....|.....#.....',
  moon: '....###....|..##o#.....|.##o#......|.#oo#......|##oo#......|#ooo##.....|#oooo##...#|##oooo####.|.#ooooooo##|.##ooooo##.|...#####...',
  sun: '.....#.....|.#...#...#.|..#.....#..|....###....|...#ooo#...|##.#ooo#.##|...#ooo#...|....###....|..#.....#..|.#...#...#.|.....#.....',
  back: '....#......|...##......|..#o#......|.#oo#######|#oooooooo##|.#oo#######|..#o#......|...##......|....#......',
  close: '##.......##|.##.....##.|..##...##..|...##.##...|....###....|...##.##...|..##...##..|.##.....##.|##.......##',
  speaker: '....##.....|...#o#..#..|####o#...#.|#ooo#..#..#|#ooo#...#.#|#ooo#...#.#|#ooo#..#..#|####o#...#.|...#o#..#..|....##.....',
  gear: '....###....|.##.#o#.##.|.#o##o##o#.|..#ooooo#..|###oo#oo###|#ooo#.#ooo#|###oo#oo###|..#ooooo#..|.#o##o##o#.|.##.#o#.##.|....###....',
  laugh: '..#######..|.#ooooooo#.|#ooooooooo#|#oo#ooo#oo#|#oo#ooo#oo#|#ooooooooo#|#o#######o#|#oo#...#oo#|#ooo###ooo#|.#ooooooo#.|..#######..',
  hug: '..#######..|.#ooooooo#.|#ooooooooo#|#o##ooo##o#|#ooooooooo#|#oo#ooo#oo#|#ooo###ooo#|##ooooooo##|#o##ooo##o#|.#oo#o#oo#.|..#######..',
  wow: '..#######..|.#ooooooo#.|#ooooooooo#|#oo#ooo#oo#|#oo#ooo#oo#|#ooooooooo#|#oooo##ooo#|#ooo#..#oo#|#oooo##ooo#|.#ooooooo#.|..#######..',
  letter: '...........|###########|##ooooooo##|#o#ooooo#o#|#oo#ooo#oo#|#ooo#o#ooo#|#oooo#oooo#|#ooooooooo#|###########',
  leaf: '.......####|.....##ooo#|...##oooo#.|..#oooo#o#.|.#oooo#oo#.|.#ooo#ooo#.|.#oo#ooo#..|..##oooo#..|..#####....|.#.........|#..........',
  repeat: '...######..|..#......#.|.#........#|.#.........|.#...#...#.|.........##|..........#|#........#.|.#......#..|..######...',
};
export type IconName = keyof typeof I;
export const iconArt = (name: string, main: string, accent: string): PixelArt => {
  const id = `icon/${name}/${main}/${accent}`;
  if (!cache.has(id)) {
    const rows = (I[name] ?? I.star).split('|');
    while (rows.length < 11) rows.length % 2 ? rows.push('...........') : rows.unshift('...........');
    cache.set(id, fromSprite(rows, { '#': main, o: accent }));
  }
  return cache.get(id)!;
};
