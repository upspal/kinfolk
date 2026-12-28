import assert from 'node:assert/strict';
import { after, test } from 'node:test';
import { db, fails, ledger, ok, pair, person, quest, rel, sql, upload, xp } from './helpers.ts';
after(() => db.end());
const quiet = async (family: string, days: number) => {
  await sql(`update relationships set last_interaction_at = now() - make_interval(days => $2) where family_id=$1`, [family, days]);
};

test('a voice message reaches only its receiver and warms the pair', async () => {
  const { mum, kid, family } = await pair();
  const dadi = await person('Dadi');
  await ok(dadi.c.rpc('join_family', { p_code: family.invite_code }));
  const path = await upload(mum, family.id, 'm4a', 'audio/mp4');
  const r = await ok<any>(mum.c.rpc('send_voice_message', { p_family: family.id, p_receiver: kid.id, p_audio: path, p_duration: 6 }));
  assert.deepEqual([r.xp, r.warmth], [8, 4]);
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

test('quiet time costs nothing: warmth stays, and a kind word comes at most once a week', async () => {
  const { mum, kid, family } = await pair(), dadi = await person('Dadi');
  await ok(dadi.c.rpc('join_family', { p_code: family.invite_code }));
  await ok(mum.c.rpc('log_call', { p_family: family.id, p_with: kid.id }));
  const run = async () => { await mum.c.rpc('refresh_family', { p_family: family.id }); return (await sql('select warmth_score s from relationships where family_id=$1 order by s', [family.id])).map((r: any) => r.s); };
  const nudges = async () => (await sql("select user_id from notifications where family_id=$1 and type='nudge'", [family.id])).map((n: any) => n.user_id).sort();
  await quiet(family.id, 5); assert.deepEqual([await run(), await nudges()], [[30, 30, 40], []]);
  await quiet(family.id, 200); assert.deepEqual(await run(), [30, 30, 40]);
  assert.deepEqual(await nudges(), [mum.id, kid.id, dadi.id].sort(), 'three quiet pairs, but one word each');
  await run(); assert.equal((await nudges()).length, 3);
});

test('days together only ever count up, however long the gap', async () => {
  const { mum, kid, family } = await pair();
  await ok(mum.c.rpc('log_call', { p_family: family.id, p_with: kid.id }));
  await sql("update relationships set current_streak=6, last_streak_day=last_streak_day-90 where family_id=$1", [family.id]);
  await ok(mum.c.rpc('send_voice_message', { p_family: family.id, p_receiver: kid.id, p_audio: await upload(mum, family.id, 'm4a', 'audio/mp4'), p_duration: 5 }));
  assert.equal((await rel(family.id)).current_streak, 7);
});

test('every relative counts on their own: a second call is worth as much as the first', async () => {
  const { mum, kid, family } = await pair(), dadi = await person('Dadi'), say = async (w: string) => { const r = await ok<any>(mum.c.rpc('log_call', { p_family: family.id, p_with: w })); return [r.xp, r.warmth]; };
  await ok(dadi.c.rpc('join_family', { p_code: family.invite_code }));
  assert.deepEqual([await say(kid.id), await say(dadi.id)], [[25, 10], [25, 10]]);
  await sql("update calls set created_at = created_at - interval '2 hours' where family_id=$1", [family.id]);
  assert.deepEqual(await say(kid.id), [0, 0], 'once a day with the same person');
  const warm = async (a: string, b: string) => (await sql('select warmth_score s from relationships where family_id=$1 and $2 in (user_a,user_b) and $3 in (user_a,user_b)', [family.id, a, b]))[0].s;
  assert.deepEqual([await warm(mum.id, kid.id), await warm(mum.id, dadi.id), await warm(kid.id, dadi.id)], [40, 40, 30]);
});

test('a weekly ritual warms two people as soon as both have answered, without waiting for everyone', async () => {
  const { mum, kid, family } = await pair(), dadi = await person('Dadi');
  await ok(dadi.c.rpc('join_family', { p_code: family.invite_code }));
  const w = (await ok<any[]>(mum.c.rpc('current_rituals', { p_family: family.id }))).find((r) => r.frequency === 'weekly');
  await sql("update rituals set response_kind='text' where id=$1", [w.id]);
  const say = async (p: typeof mum) => { const r = await ok<any>(p.c.rpc('complete_ritual', { p_ritual: w.id, p_text: 'Hot samosas' })); return [r.warmth, r.waiting_for]; };
  assert.deepEqual([await say(mum), await say(kid)], [[0, 2], [10, 1]]);
  assert.deepEqual((await sql('select warmth_score s from relationships where family_id=$1 order by s', [family.id])).map((r: any) => r.s), [30, 30, 40]);
  assert.deepEqual(await say(dadi), [10, 0]);
  assert.deepEqual((await sql('select warmth_score s from relationships where family_id=$1', [family.id])).map((r: any) => r.s), [40, 40, 40]);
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
  const { mum, kid, family } = await pair('Asha', 'Rohan', { preferred_language: 'hi' });
  await quest(mum, kid, family.id);
  const n = await ok<any>(kid.c.from('notifications').select('*').eq('type', 'quest_new').single());
  assert.match(n.title, /आपको एक काम/);
});

test('a talk is worth more than any errand', async () => {
  const rule = Object.fromEntries((await sql('select key, xp, warmth from reward_rules')).map((r: any) => [r.key, r]));
  for (const k of ['quest_easy', 'quest_medium', 'quest_hard']) { assert.ok(rule.call.xp >= 2 * rule[k].xp); assert.ok(rule.call.warmth > rule[k].warmth); }
  assert.ok(rule.voice_message.xp >= rule.quest_medium.xp);
});

test('daily warmth and XP caps hold across different kinds of activity', async () => {
  const { mum, kid, family } = await pair();
  await ok(mum.c.rpc('log_call', { p_family: family.id, p_with: kid.id }));
  for (const [from, to] of [[mum, kid], [kid, mum]] as const) for (let i = 0; i < 3; i++) {
    const p = await upload(from, family.id, 'm4a', 'audio/mp4');
    await ok(from.c.rpc('send_voice_message', { p_family: family.id, p_receiver: to.id, p_audio: p, p_duration: 5 }));
  }
  assert.equal((await rel(family.id)).warmth_score, 60);
  assert.equal(await xp(kid.id), 24);
});

