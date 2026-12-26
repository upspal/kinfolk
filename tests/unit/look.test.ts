import assert from 'node:assert/strict';
import { test } from 'node:test';
import { palettes, type Colors } from '../../src/theme/palettes.ts';
import { closest } from '../../supabase/functions/_shared/search.ts';

const light = (hex: string) => [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16) / 255).map((v) => (v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4)).reduce((s, v, i) => s + v * [0.2126, 0.7152, 0.0722][i], 0);
const contrast = (a: string, b: string) => { const [x, y] = [light(a), light(b)].sort((p, q) => q - p); return (x + 0.05) / (y + 0.05); };

test('text is readable in every look', () => {
  const grounds: (keyof Colors)[] = ['bg', 'card', 'sunk', 'soft', 'apricot', 'pink', 'mint', 'lilac', 'blue', 'weekly', 'bad', 'soon'];
  for (const [scheme, modes] of Object.entries(palettes)) for (const [mode, c] of Object.entries(modes)) {
    const need = (fg: string, bg: string, min: number, what: string) => assert.ok(contrast(fg, bg) >= min, `${scheme} ${mode} ${what}: ${contrast(fg, bg).toFixed(2)}`);
    for (const g of grounds) need(c.ink, c[g], mode === 'comfort' ? 7 : 4.5, `ink on ${g}`);
    for (const g of ['bg', 'card', 'sunk', 'soft'] as const) need(c.muted, c[g], mode === 'comfort' ? 7 : 4.5, `muted on ${g}`);
    need(c.onPrimary, c.primary, 4.5, 'primary button'); need(c.onWarm, c.marigold, 4.5, 'warm button'); need(c.danger, c.card, 4.5, 'danger'); need('#FFFFFF', c.hibiscus, 4.5, 'badge'); need(c.primary, c.card, 4.5, 'state'); need(c.fresh, c.card, 4.5, 'new');
  }
});

test('memory search keeps near matches, best first, with exact words on top', () => {
  const m = (id: string, caption: string, x: number) => ({ id, caption, vector: [x, 0] });
  const all = [m('far', 'Cricket', 0.7), m('best', 'गुड़हल खिला', 0.9), m('near', 'Garden', 0.88), m('word', 'A Flower pot', 0.6)];
  assert.deepEqual(closest('flower', [1, 0], all), ['word', 'best', 'near']);
});
