import assert from 'node:assert/strict';
import { test } from 'node:test';
import { isMixed } from '../../supabase/functions/_shared/mixed.ts';

test('mixed lines are noticed, and plain ones are left to Translate', () => {
  for (const t of ['तेरा favourite राजमा बनाया है', 'Light bill भर दिया?', 'তোর favourite মাছ', 'உன் office முடிஞ்சுதா?', 'ਤੇਰੀ flight late ਹੈ?', 'तेरा राजमा बनाया है।']) assert.ok(isMixed(t), t);
  for (const t of ['राजमा बनाया है।', 'I made rajma.', 'I made rajma।', 'रात ८ बजे', 'तेरह लोग आए', 'B 12 की गोली', '']) assert.equal(isMixed(t), false, t);
});
