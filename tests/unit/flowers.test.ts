import assert from 'node:assert/strict';
import { test } from 'node:test';
import { BEDS, flowersOf, keepLine, keptLine } from '../../src/lib/flowers.ts';

const at = (h: number) => new Date(Date.UTC(2026, 11, 20, h)).toISOString(), name = (id: string) => ({ m: 'Maa', r: 'Rohan' })[id] ?? '';
const call = (id: string, h: number) => ({ id, actor_id: 'r', type: 'call', detail: 'Maa', xp: 25, warmth: 10, reference_id: null, created_at: at(h) });
const note = (id: string, h: number, heard: string | null) => ({ id, sender_id: 'm', receiver_id: 'r', audio_url: '', duration_seconds: 3, transcription: null, translated_text: null, ai_status: 'done', heard_at: heard, created_at: at(h) });
const kept = (h: number, caption: string) => ({ id: `k${h}`, uploaded_by: 'r', media_url: null, caption, media_type: 'note' as const, created_at: at(h), memory_reactions: [] });

test('every talk is one flower, newest first, and an unheard note is a bud only for the one it is for', () => {
  const talks = [call('c1', 1), { ...call('x', 5), type: 'voice_message', reference_id: 'v1', actor_id: 'm', detail: 'Rohan' }, { ...call('y', 6), type: 'voice_message', reference_id: 'gone' }];
  const f = flowersOf(talks, [note('v1', 5, null)], 'r', name);
  assert.deepEqual(f.map((x) => x.id), ['y', 'v1', 'c1']);
  assert.deepEqual([f[1].bud, f[1].art, f[1].by, f[1].to], [true, 'bud', 'Maa', 'Rohan']);
  assert.equal(flowersOf(talks, [note('v1', 5, null)], 'm', name)[1].bud, false);
  // Somebody else's call is only an event; the ones the reader was on are theirs.
  assert.deepEqual([f[0].ours, f[2].ours, flowersOf(talks, [], 'm', name)[2].ours, flowersOf(talks, [], 'isha', name)[2].ours], [false, true, true, false]);
});
test('a kept line goes to the call it came from, and an ordinary note to none', () => {
  const lines = (m: Parameters<typeof flowersOf>[4]) => Object.fromEntries(flowersOf([call('a', 1), call('b', 3)], [], 'r', name, m).map((x) => [x.id, x.lines.map((l) => `${l.who}|${l.text}`)]));
  assert.deepEqual(lines([kept(2, 'Maa: “Did you eat?”'), kept(4, 'Rohan: “Coming home: Friday”')]), { a: ['Maa|Did you eat?'], b: ['Rohan|Coming home: Friday'] });
  assert.deepEqual(lines([kept(2, 'The hibiscus bloomed today'), kept(9, 'Maa: “hours later”'), kept(0, 'Maa: “before any call”')]), { a: [], b: [] });
});
test('a kept line holds both languages, and each reader sees their own first', () => {
  const c = keepLine('Maa', 'A spoon of “ghee”', 'एक चम्मच\nघी'), hindi = (s: string) => /[ऀ-ॿ]/.test(s);
  assert.deepEqual(keptLine(c, (s) => !hindi(s)), { who: 'Maa', text: 'A spoon of "ghee"', other: 'एक चम्मच घी' });
  assert.equal(keptLine(c, hindi)!.text, 'एक चम्मच घी');
  assert.equal(keepLine('Maa', 'Same', 'Same'), 'Maa: “Same”');
  assert.ok(keepLine('x'.repeat(60), 'a'.repeat(2000), 'b'.repeat(2000)).length <= 500);
  assert.equal(keptLine('Drew our old house'), null);
});
test('the garden never plants a flower on the path or off the page', () => {
  for (const [x, y] of BEDS) { const t = (y + 12 - 58) / 46; assert.ok(x >= 0 && x + 11 < 120 && y + 13 <= 104); assert.ok(Math.abs(x + 5 - (27 + t * t * 33)) > 3 + t * 7, `${x},${y}`); }
});
