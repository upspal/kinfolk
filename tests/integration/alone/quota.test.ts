// Lowers the shared AI limit for everybody, so it runs after the other files, not beside them.
import assert from 'node:assert/strict';
import { after, test } from 'node:test';
import { db, ok, pair, sql } from '../helpers.ts';
after(() => db.end());

test('AI help has a limit per person and one for everybody, and refused calls are not counted', async () => {
  const { mum, kid } = await pair();
  const ask = (p: typeof mum) => p.c.rpc('consume_ai_quota').then((r) => r.data);
  const calls = async () => Number((await sql('select calls from private.ai_usage where user_id=$1', [mum.id]))[0].calls);
  await sql('insert into private.ai_usage values ($1, current_date, 58)', [mum.id]);
  assert.deepEqual((await Promise.all([1, 2, 3, 4, 5].map(() => ask(mum)))).sort(), [false, false, false, true, true]);
  assert.equal(await calls(), 60);
  assert.equal(await ask(kid), true);
  const today = async () => Number((await sql('select calls from private.ai_daily where day = current_date'))[0].calls);
  const used = await today();
  await ok(mum.c.rpc('delete_account'));
  assert.equal(await today(), used, 'deleting an account gives nothing back');
  const [{ ai_calls_per_day_total: total }] = await sql('select ai_calls_per_day_total from game_config'); assert.equal(total, 500);
  await sql('update game_config set ai_calls_per_day_total = $1', [used]);
  try { assert.equal(await ask(kid), false); } finally { await sql('update game_config set ai_calls_per_day_total = $1', [total]); }
});
