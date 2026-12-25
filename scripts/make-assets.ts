// Renders the app icons from the game's own sprites. Run: npx tsx scripts/make-assets.ts
import { writeFileSync } from 'node:fs';
import { crc32, deflateSync } from 'node:zlib';
import { Canvas, type PixelArt } from '../src/world/canvas';
import { paintScene } from '../src/world/scene';
import { personArt } from '../src/world/sprites';

function png(px: (string | null)[], w: number, h: number, scale: number) {
  const W = w * scale, H = h * scale, raw = Buffer.alloc(H * (W * 4 + 1));
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
    const c = px[Math.floor(y / scale) * w + Math.floor(x / scale)];
    if (c) { const n = parseInt(c.slice(1), 16), o = y * (W * 4 + 1) + 1 + x * 4; raw[o] = n >> 16; raw[o + 1] = (n >> 8) & 255; raw[o + 2] = n & 255; raw[o + 3] = 255; }
  }
  const chunk = (t: string, d: Buffer) => { const b = Buffer.concat([Buffer.from(t), d]), l = Buffer.alloc(4), c = Buffer.alloc(4); l.writeUInt32BE(d.length); c.writeUInt32BE(crc32(b)); return Buffer.concat([l, b, c]); };
  const head = Buffer.alloc(13); head.writeUInt32BE(W, 0); head.writeUInt32BE(H, 4); head.set([8, 6, 0, 0, 0], 8);
  return Buffer.concat([Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]), chunk('IHDR', head), chunk('IDAT', deflateSync(raw)), chunk('IEND', Buffer.alloc(0))]);
}
function stamp(c: Canvas, art: PixelArt, x: number, y: number) {
  for (const l of art.layers) for (const m of l.d.matchAll(/M(\d+) (\d+)h(\d+)/g)) for (let i = 0; i < +m[3]; i++) c.dot(x + +m[1] + i, y + +m[2], l.color);
}
const couple = (c: Canvas, y: number) => { stamp(c, personArt('dadi'), c.w / 2 - 15, y - 2); stamp(c, personArt('marigold'), c.w / 2 + 1, y); };
const icon = new Canvas(32, 32);
icon.rect(0, 0, 32, 32, '#8FD3E8'); icon.disc(25, 6, 4, '#FFE27A'); icon.rect(0, 23, 32, 9, '#69BC62');
for (let x = 1; x < 32; x += 3) { icon.dot(x, 25 + (x % 5), '#FFC93C'); icon.dot(x, 30 - (x % 2), '#FF7FA3'); }
couple(icon, 10);
writeFileSync('assets/icon.png', png(icon.px, 32, 32, 32));
writeFileSync('assets/favicon.png', png(icon.px, 32, 32, 2));
const front = new Canvas(48, 48); couple(front, 15);
writeFileSync('assets/adaptive-icon.png', png(front.px, 48, 48, 22));
const card = new Canvas(120, 104);
stamp(card, paintScene({ warmth: 90, part: 'dusk', season: 'spring', items: ['swing', 'fountain', 'fairy_lights', 'lantern', 'marigolds'] }), 0, 0);
writeFileSync('assets/demo-postcard.png', png(card.px, 120, 104, 8));
