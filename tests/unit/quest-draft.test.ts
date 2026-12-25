import assert from 'node:assert/strict';
import { test } from 'node:test';
import { basicDraft, localParts, validateDraft, zonedToUtc } from '../../supabase/functions/_shared/quest-draft.ts';
import { createSarvam, parseJson, splitText } from '../../supabase/functions/_shared/sarvam.ts';

const ctx = { now: new Date('2026-12-25T06:00:00Z'), timezone: 'Asia/Kolkata' };
const draft = (o: object) => validateDraft({ title: 'T', ...o }, ctx);

test('local times convert through the family timezone, including DST zones', () => {
  assert.equal(zonedToUtc('2026-12-25T18:00', 'Asia/Kolkata')!.toISOString(), '2026-12-25T12:30:00.000Z');
  assert.equal(zonedToUtc('2026-07-01T18:00', 'America/New_York')!.toISOString(), '2026-07-01T22:00:00.000Z');
  assert.equal(localParts(ctx.now, 'Asia/Kolkata').local, '2026-12-25T11:30');
});
test('deadlines that are past, absurd or malformed are dropped, not guessed', () => {
  assert.equal(draft({ due_local: '2026-12-25T18:00' }).due_date, '2026-12-25T12:30:00.000Z');
  for (const due_local of ['2026-12-24T18:00', '2099-01-01T00:00', 'shaam', '2026-13-45T99:99', 5, null]) assert.equal(draft({ due_local }).due_date, null);
});
test('model output is cleaned and unknown fields never survive', () => {
  const d = draft({ title: ' <b>Milk</b>\n ', category: 'hacking', difficulty: 'godlike', objectives: ['a', '', 7, ...Array(20).fill('x')], xp_reward: 500, warmth_reward: 99, assigned_to: 'me' });
  assert.equal(d.title, 'b Milk /b');
  assert.deepEqual([d.category, d.difficulty, d.objectives.length], ['custom', 'easy', 12]);
  assert.deepEqual(Object.keys(d).sort(), ['category', 'description', 'difficulty', 'due_date', 'location', 'objectives', 'title']);
});
test('unusable output is rejected', () => {
  for (const bad of [null, [], 'x', {}, { title: '  ' }]) assert.throws(() => validateDraft(bad, ctx));
  assert.throws(() => parseJson('sorry, no'));
  assert.deepEqual(parseJson('```json\n{"a":1}\n```'), { a: 1 });
});
test('the no-AI draft keeps what the person said', () => {
  const said = 'Beta, shaam ko aate waqt meri medicines le aana aur thoda doodh bhi, dukaan jaldi band hoti hai';
  const d = basicDraft(said);
  assert.equal(d.category, 'care'); assert.equal(d.description, said); assert.ok(d.title.length <= 61);
});
test('long text splits under the limit without losing words', () => {
  const t = 'नमस्ते बेटा। '.repeat(200), parts = splitText(t, 1000);
  assert.ok(parts.every((p) => p.length <= 1000 && p.length > 0));
  assert.equal(parts.join(' '), t.trim());
  assert.equal(splitText('x'.repeat(2500), 1000).join('').length, 2500);
});
test('without a key nothing is sent', async () => {
  const s = createSarvam(() => undefined, async () => { throw new Error('should not fetch'); });
  await assert.rejects(s.speak('hi', 'en-IN'), { code: 'ai_not_configured' });
});
