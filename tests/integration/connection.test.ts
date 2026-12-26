import assert from 'node:assert/strict';
import { after, test } from 'node:test';
import { db, fails, ledger, ok, pair, person, quest, rel, sql, upload, xp } from './helpers.ts';
after(() => db.end());
const quiet = async (family: string, days: number) => {
  await sql(`update relationships set last_interaction_at = now() - make_interval(days => $2) where family_id=$1`, [family, days]);
};

test('a voice message reaches only its receiver and warms the pair', async () => {
  const { mum, kid, family } = await pair();
  await sql('update families set max_members=3 where id=$1', [family.id]);
  const dadi = await person('Dadi');
  await ok(dadi.c.rpc('join_family', { p_code: family.invite_code }));
  const path = await upload(mum, family.id, 'm4a', 'audio/mp4');
  const r = await ok<any>(mum.c.rpc('send_voice_message', { p_family: family.id, p_receiver: kid.id, p_audio: path, p_duration: 6 }));
  assert.deepEqual([r.xp, r.warmth], [3, 4]);
  assert.ok((await ok<any>(kid.c.storage.from('family-media').createSignedUrl(path, 60) as any)).signedUrl);
  assert.equal((await ok<any[]>(kid.c.from('voice_messages').select('*'))).length, 1);
  assert.equal((await ok<any[]>(dadi.c.from('voice_messages').select('*'))).length, 0);
  await fails(dadi.c.storage.from('family-media').createSignedUrl(path, 60) as any, /not found|denied/i);
  await kid.c.rpc('mark_voice_heard', { p_message: r.id });
  assert.ok((await ok<any>(mum.c.from('voice_messages').select('*').single())).heard_at);
});

test('one phone call is counted once whoever logs it', async () => {
  const { mum, kid, family } = await pair();
  const rs = await Promise.all([[mum, kid], [kid, mum], [mum, kid]].map(([a, b]) => ok<any>(a.c.rpc('log_call', { p_family: family.id, p_with: b.id }))));
  assert.equal(rs.filter((r) => r.warmth === 10).length, 1);
  const s = await rel(family.id);
  assert.equal(s.warmth_score, 40);
  assert.ok(rs.find((r) => r.warmth === 10)!.unlocked.some((u: any) => u.key === 'marigolds'));
  await ok(kid.c.rpc('toggle_world_item', { p_family: family.id, p_item: 'marigolds' }));
  assert.equal((await ok<any[]>(mum.c.from('family_world_items').select('*'))).length, 1);
});

test('decay waits, is gentle, has a floor, and is never applied twice', async () => {
  const { mum, family } = await pair();
  const run = async () => { await mum.c.rpc('refresh_family', { p_family: family.id }); return (await rel(family.id)).warmth_score; };
  await sql('update relationships set warmth_score=60, peak_warmth=60 where family_id=$1', [family.id]);
  await sql("update warmth_events set points=60 where relationship_id=(select id from relationships where family_id=$1)", [family.id]);
  await quiet(family.id, 3); assert.equal(await run(), 60, 'grace period');
  await quiet(family.id, 5); assert.equal(await run(), 58, 'one point per quiet day');
  assert.equal(await run(), 58, 'second run changes nothing');
  await sql("update warmth_events set created_at = now() - interval '300 days' where event_type<>'x' and relationship_id=(select id from relationships where family_id=$1)", [family.id]);
  await quiet(family.id, 200); assert.equal(await run(), 43, 'capped per quiet spell');
  const r = await rel(family.id);
  assert.equal(r.peak_warmth, 60, 'unlocks survive');
  assert.equal(await ledger(r.id), 43);
  assert.equal((await ok<any[]>(mum.c.from('notifications').select('*').eq('type', 'nudge'))).length, 1);
});

test('warmth never falls below the floor', async () => {
  const { mum, family } = await pair();
  await quiet(family.id, 100);
  await mum.c.rpc('refresh_family', { p_family: family.id });
  const r = await rel(family.id);
  assert.deepEqual([r.warmth_score, await ledger(r.id)], [20, 20]);
});

test('streaks forgive a missed day and ease back after a long pause', async () => {
  const n = async (c: number, gap: number) => (await sql(`select private.next_streak($1, date '2026-01-01', date '2026-01-01' + $2::int, 2) s`, [c, gap]))[0].s;
  assert.deepEqual([await n(6, 0), await n(6, 1), await n(6, 3), await n(6, 4), await n(0, 9)], [6, 7, 7, 4, 1]);
});

test('individual and shared streaks are separate', async () => {
  const { mum, kid, family } = await pair();
  await ok(mum.c.rpc('share_memory', { p_family: family.id, p_media: null, p_caption: 'Rain today' }));
  assert.equal((await rel(family.id)).current_streak, 1);
  const s = await sql('select user_id, current_streak from user_progress where user_id = any($1)', [[mum.id, kid.id]]);
  assert.equal(s.find((x) => x.user_id === mum.id).current_streak, 1);
  assert.equal(s.find((x) => x.user_id === kid.id).current_streak, 0);
});

test('weekly ritual warms the family only when both have answered', async () => {
  const { mum, kid, family } = await pair();
  const current = await ok<any[]>(mum.c.rpc('current_rituals', { p_family: family.id }));
  assert.deepEqual(current.map((r) => r.frequency), ['daily', 'weekly']);
  // Make this week's prompt a written one so the test does not depend on the date.
  const weekly = current[1];
  await sql("update rituals set response_kind='text' where id=$1", [weekly.id]);
  await fails(mum.c.rpc('complete_ritual', { p_ritual: weekly.id }), /response_required/);
  const a = await ok<any>(mum.c.rpc('complete_ritual', { p_ritual: weekly.id, p_text: 'The train to Shimla' }));
  assert.deepEqual([a.xp, a.warmth, a.waiting_for], [8, 0, 1]);
  assert.equal((await ok<any>(mum.c.rpc('complete_ritual', { p_ritual: weekly.id, p_text: 'again' }))).duplicate, true);
  const b = await ok<any>(kid.c.rpc('complete_ritual', { p_ritual: weekly.id, p_text: 'Hot samosas' }));
  assert.deepEqual([b.warmth, b.waiting_for], [10, 0]);
  const old = await ok<any[]>(mum.c.from('rituals').select('id').not('id', 'in', `(${current.map((r) => r.id)})`).limit(1));
  await fails(mum.c.rpc('complete_ritual', { p_ritual: old[0].id, p_text: 'hello' }), /ritual_not_current/);
});

test('notifications arrive in the reader\'s language', async () => {
  const { mum, kid, family } = await pair('Asha', 'Kabir', { preferred_language: 'hi' });
  await quest(mum, kid, family.id);
  const n = await ok<any>(kid.c.from('notifications').select('*').eq('type', 'quest_new').single());
  assert.match(n.title, /आपको एक काम/);
});

test('daily warmth and XP caps hold across different kinds of activity', async () => {
  const { mum, kid, family } = await pair();
  await ok(mum.c.rpc('log_call', { p_family: family.id, p_with: kid.id }));
  for (const [from, to] of [[mum, kid], [kid, mum]] as const) for (let i = 0; i < 3; i++) {
    const p = await upload(from, family.id, 'm4a', 'audio/mp4');
    await ok(from.c.rpc('send_voice_message', { p_family: family.id, p_receiver: to.id, p_audio: p, p_duration: 5 }));
  }
  assert.equal((await rel(family.id)).warmth_score, 60);
  assert.equal(await xp(kid.id), 9);
});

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
  await sql('update game_config set ai_calls_per_day_total = $1', [used]);
  try { assert.equal(await ask(kid), false); } finally { await sql('update game_config set ai_calls_per_day_total = 500'); }
});
