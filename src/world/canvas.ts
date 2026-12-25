// A tiny pixel canvas. Scenes and sprites are painted into a grid, then merged
// into one SVG path per colour, so a whole garden is only a few dozen shapes.
export type Layer = { color: string; d: string };
export type PixelArt = { w: number; h: number; layers: Layer[] };

export class Canvas {
  w: number; h: number; px: (string | null)[];
  constructor(w: number, h: number) { this.w = w; this.h = h; this.px = new Array(w * h).fill(null); }
  dot(x: number, y: number, c: string) { x = Math.round(x); y = Math.round(y); if (x >= 0 && y >= 0 && x < this.w && y < this.h) this.px[y * this.w + x] = c; }
  at(x: number, y: number) { return x >= 0 && y >= 0 && x < this.w && y < this.h ? this.px[y * this.w + x] : null; }
  rect(x: number, y: number, w: number, h: number, c: string) { for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) this.dot(x + i, y + j, c); }
  disc(cx: number, cy: number, r: number, c: string) {
    for (let y = -r; y <= r; y++) for (let x = -r; x <= r; x++) if (x * x + y * y <= r * r + r * 0.6) this.dot(cx + x, cy + y, c);
  }
  sprite(rows: string[], pal: Record<string, string>, x: number, y: number) {
    rows.forEach((row, j) => [...row].forEach((ch, i) => { if (pal[ch]) this.dot(x + i, y + j, pal[ch]); }));
  }
  outline(c: string) {
    const src = this.px.slice();
    const get = (x: number, y: number) => (x >= 0 && y >= 0 && x < this.w && y < this.h ? src[y * this.w + x] : null);
    for (let y = 0; y < this.h; y++) for (let x = 0; x < this.w; x++)
      if (!get(x, y) && (get(x - 1, y) || get(x + 1, y) || get(x, y - 1) || get(x, y + 1))) this.dot(x, y, c);
    return this;
  }
  toArt(): PixelArt {
    const paths = new Map<string, string>();
    for (let y = 0; y < this.h; y++) for (let x = 0; x < this.w;) {
      const c = this.px[y * this.w + x];
      let n = 1;
      while (x + n < this.w && this.px[y * this.w + x + n] === c) n++;
      if (c) paths.set(c, (paths.get(c) ?? '') + `M${x} ${y}h${n}v1h-${n}z`);
      x += n;
    }
    return { w: this.w, h: this.h, layers: [...paths].map(([color, d]) => ({ color, d })) };
  }
}

export function fromSprite(rows: string[], pal: Record<string, string>, outline?: string): PixelArt {
  const pad = outline ? 1 : 0;
  const c = new Canvas(Math.max(...rows.map((r) => r.length)) + pad * 2, rows.length + pad * 2);
  c.sprite(rows, pal, pad, pad);
  if (outline) c.outline(outline);
  return c.toArt();
}
