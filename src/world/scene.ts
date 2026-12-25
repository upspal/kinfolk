import { Canvas, type PixelArt } from './canvas';
import { INK, spriteRows } from './sprites';

export const SCENE = { w: 120, h: 104, ground: 58 };
export type DayPart = 'dawn' | 'day' | 'dusk' | 'night';
export type Season = 'spring' | 'monsoon' | 'autumn' | 'winter';
export const dayPart = (h: number): DayPart => (h < 5 || h >= 20 ? 'night' : h < 8 ? 'dawn' : h < 17 ? 'day' : 'dusk');
export const seasonOf = (m: number): Season => (m >= 5 && m <= 8 ? 'monsoon' : m >= 9 && m <= 10 ? 'autumn' : m === 11 || m <= 1 ? 'winter' : 'spring');

const skies: Record<DayPart, string[]> = {
  dawn: ['#8EB8E5', '#B5C5E8', '#F3C9C6', '#FFDDB0'],
  day: ['#6FC3E4', '#8FD3E8', '#AFE2EC', '#D3F0EC'],
  dusk: ['#6B5CA5', '#B56A9E', '#F08A72', '#FFC27A'],
  night: ['#141B3C', '#1D2850', '#2A3A68', '#3B5080'],
};
const mix = (a: string, b: string, t: number) => '#' + [1, 3, 5].map((i) => {
  const x = parseInt(a.slice(i, i + 2), 16), y = parseInt(b.slice(i, i + 2), 16);
  return Math.round(x + (y - x) * t).toString(16).padStart(2, '0');
}).join('');
const random = (seed: number) => () => { seed = (seed * 1664525 + 1013904223) >>> 0; return seed / 4294967296; };

/** Where pets and garden things stand. Front-most items are painted last. */
export const SPOTS: Record<string, [number, number]> = {
  swing: [82, 55], lantern: [50, 54], tulsi: [36, 62], fountain: [97, 72], mailbox: [6, 66], marigolds: [16, 80], cat: [24, 91], dog: [88, 91], parrot: [97, 33],
};

/** Paints the whole shared world. Warmth changes light, grass and how much is in bloom. */
export function paintScene(o: { warmth: number; part: DayPart; season: Season; items: string[] }): PixelArt {
  const { w, h, ground } = SCENE, c = new Canvas(w, h), rnd = random(7);
  const glow = Math.max(0, Math.min(1, (o.warmth - 15) / 75)), night = o.part === 'night';
  const shade = (col: string) => (night ? mix(col, '#16204A', 0.52) : o.part === 'dusk' ? mix(col, '#C8567A', 0.16) : col);
  const has = (k: string) => o.items.includes(k);

  // Sky, dithered between bands.
  const sky = skies[o.part].map((x) => mix(x, night ? '#0E1430' : '#A9B4BE', (1 - glow) * 0.35));
  const band = ground / sky.length;
  for (let y = 0; y < ground; y++) for (let x = 0; x < w; x++) {
    const i = Math.floor(y / band), into = y - i * band;
    c.dot(x, y, into > band - 3 && i < sky.length - 1 && (x + y) % 2 ? sky[i + 1] : sky[i]);
  }
  if (night) {
    for (let i = 0; i < 26; i++) c.dot(rnd() * w, rnd() * 34, i % 4 ? '#C8D4F5' : '#FFF6D0');
    c.disc(98, 13, 6, '#FFF3C9'); c.disc(101, 11, 5, sky[0]);
  } else {
    const y = o.part === 'day' ? 13 : 30;
    c.disc(98, y, 7, o.part === 'dusk' ? '#FFB067' : '#FFE27A'); c.disc(98, y, 5, o.part === 'dusk' ? '#FFD08A' : '#FFF3B0');
  }
  if (has('rainbow')) ['#E4577A', '#F6A03C', '#FFE066', '#63C07A', '#5AA7E0', '#8D6BC4'].forEach((col, i) => {
    const r = 46 - i;
    for (let a = 0; a <= 360; a++) { const t = Math.PI * (a / 360); c.dot(60 + Math.cos(t) * r, ground + 2 - Math.sin(t) * r, night ? mix(col, sky[1], 0.55) : col); }
  });

  // Hills.
  for (let x = 0; x < w; x++) {
    const far = 45 + Math.sin(x / 13) * 4 + Math.sin(x / 5.3) * 1.2, near = 51 + Math.sin(x / 17 + 2) * 4;
    for (let y = Math.round(far); y < ground; y++) c.dot(x, y, shade(o.season === 'winter' ? '#A9CBC4' : '#8CC7A6'));
    for (let y = Math.round(near); y < ground; y++) c.dot(x, y, shade(o.season === 'winter' ? '#86B69B' : '#63AE7C'));
  }

  // Grass: tired olive when quiet, lush when warm.
  const lush = o.season === 'monsoon' ? '#4FB463' : o.season === 'autumn' ? '#93B556' : '#69BC62';
  const grass = shade(mix('#A7AE77', lush, glow)), blade = shade(mix('#8E9862', '#3E9650', glow)), light = shade(mix('#B7BC8A', '#93D67B', glow));
  c.rect(0, ground, w, h - ground, grass);
  for (let i = 0; i < 230; i++) { const x = rnd() * w, y = ground + 2 + rnd() * (h - ground - 3); c.dot(x, y, i % 3 ? blade : light); if (i % 5 === 0) c.dot(x, y - 1, blade); }
  for (let x = 0; x < w; x++) c.dot(x, ground, x % 2 ? blade : grass);

  // Path from the door to the two of you.
  for (let y = ground + 6; y < h; y++) {
    const t = (y - ground) / (h - ground), cx = 27 + t * t * 33, half = 3 + t * 7;
    for (let x = Math.round(cx - half); x <= cx + half; x++) c.dot(x, y, shade((x * 7 + y * 13) % 11 === 0 ? '#CDB07C' : Math.abs(x - cx) > half - 1 ? '#C9AE7E' : '#E6CF9F'));
  }

  // Tree.
  const tree = o.season === 'autumn' ? ['#C46A32', '#E08F3E', '#F2B45A'] : ['#2F7F4C', '#46A05B', '#6CC173'];
  c.rect(103, 42, 5, 24, shade('#7A5238')); c.rect(106, 42, 2, 24, shade('#5E3D2B')); c.rect(101, 64, 9, 2, shade('#6B4631'));
  [[98, 36, 9], [112, 36, 9], [105, 28, 11], [105, 38, 9]].forEach(([x, y, r]) => c.disc(x, y, r, shade(tree[0])));
  [[97, 34, 6], [111, 33, 6], [104, 25, 8]].forEach(([x, y, r]) => c.disc(x, y, r, shade(tree[1])));
  [[95, 31, 3], [102, 21, 4], [110, 30, 3]].forEach(([x, y, r]) => c.disc(x, y, r, shade(tree[2])));
  for (let i = 0; i < glow * 26; i++) {
    const x = 92 + rnd() * 26, y = 18 + rnd() * 25;
    if (tree.some((t) => shade(t) === c.at(Math.round(x), Math.round(y)))) { c.dot(x, y, shade('#FF9FB8')); c.dot(x + 1, y, shade('#FFD0DC')); }
  }

  // House.
  const lit = o.part !== 'day';
  c.rect(9, 40, 36, 25, shade('#FFF1D2')); c.rect(42, 40, 3, 25, shade('#E3CDA2')); c.rect(9, 62, 36, 3, shade('#C98A5A'));
  for (let i = 0; i < 15; i++) c.rect(5 + i, 40 - i, 44 - i * 2, 1, shade(i % 3 === 0 ? '#A83E2C' : i % 3 === 1 ? '#D8603F' : '#C9512F'));
  c.rect(4, 41, 46, 2, shade('#8E3223'));
  c.rect(34, 24, 5, 9, shade('#B0573D')); c.rect(33, 23, 7, 2, shade('#8E3223'));
  c.rect(22, 49, 10, 16, shade('#2F7D86')); c.rect(22, 49, 1, 16, shade('#1F5A62')); c.rect(26, 49, 1, 16, shade('#246771')); c.dot(30, 57, '#FFC93C');
  // A toran of marigolds over the door.
  for (let x = 20; x < 34; x++) { c.dot(x, 47, shade('#2B7A47')); if (x % 2) c.dot(x, 48, shade('#FFB52E')); }
  for (const x of [12, 36]) {
    c.rect(x - 1, 48, 8, 9, shade('#8A5A3C')); c.rect(x, 49, 6, 7, lit ? '#FFD66B' : '#A9E0EA');
    if (lit) c.rect(x + 1, 50, 2, 2, '#FFF3B8'); else c.rect(x + 1, 50, 2, 2, '#E3F8FA');
    c.rect(x + 3, 49, 1, 7, shade('#8A5A3C')); c.rect(x - 1, 57, 8, 1, shade('#6B4631'));
  }

  // Fence at the back.
  for (let x = 54; x < 90; x += 4) { c.rect(x, 55, 2, 7, shade('#F4E6C6')); c.dot(x, 54, shade('#F4E6C6')); }
  c.rect(54, 57, 34, 1, shade('#D9C59B')); c.rect(54, 60, 34, 1, shade('#D9C59B'));

  if (has('fairy_lights')) for (let i = 0; i <= 52; i++) {
    const x = 49 + i, y = 33 + Math.sin((i / 52) * Math.PI) * 9;
    c.dot(x, y, shade('#5A4A55'));
    if (i % 4 === 2) { const col = ['#FFE066', '#FF8FAB', '#8BE0F0', '#B6F09C'][(i >> 2) % 4]; c.dot(x, y + 1, col); c.dot(x, y + 2, col); }
  }

  // Flowers follow warmth directly: more shared moments, more in bloom.
  const petals = ['#FFFFFF', '#FFC93C', '#FF7FA3', '#B388E8', '#FF9A4D'];
  const n = Math.round(4 + glow * 62);
  for (let i = 0; i < n; i++) {
    const x = Math.floor(2 + rnd() * (w - 5)), y = Math.floor(ground + 9 + rnd() * (h - ground - 13));
    const t = (y - ground) / (h - ground);
    if (Math.abs(x - (27 + t * t * 33)) < 6 + t * 8) continue; // keep the path clear
    const col = shade(petals[i % 5]);
    c.dot(x, y + 2, blade); c.dot(x - 1, y, col); c.dot(x + 1, y, col); c.dot(x, y - 1, col); c.dot(x, y + 1, col); c.dot(x, y, shade(i % 5 === 1 ? '#D8701C' : '#FFC93C'));
  }

  // Things the family has placed.
  for (const [key, [x, y]] of Object.entries(SPOTS)) {
    const s = spriteRows(key);
    if (!s || !has(key) || ['cat', 'dog', 'parrot'].includes(key)) continue;
    const t = new Canvas(s.rows[0].length + 2, s.rows.length + 2);
    t.sprite(s.rows, s.pal, 1, 1); t.outline(INK);
    if (key === 'lantern' && lit) for (let j = -6; j <= 9; j++) for (let i = -6; i <= 9; i++) if ((i + j) % 2 === 0 && (i - 2) ** 2 + (j - 3) ** 2 < 34) c.dot(x + i, y + j, '#FFE9A0');
    for (let j = 0; j < t.h; j++) for (let i = 0; i < t.w; i++) { const p = t.at(i, j); if (p) c.dot(x + i, y + j, key === 'lantern' ? p : shade(p)); }
  }
  return c.toArt();
}

export const warmthWord = (w: number): [string, string] =>
  w >= 85 ? ['In full bloom', 'पूरी तरह खिला हुआ'] : w >= 65 ? ['Blossoming', 'खिल रहा है'] : w >= 45 ? ['Growing', 'बढ़ रहा है'] : w >= 30 ? ['Budding', 'कलियाँ आ रही हैं'] : ['Resting', 'आराम कर रहा है'];
