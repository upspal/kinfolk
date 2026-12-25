import assert from 'node:assert/strict';
import { after, test } from 'node:test';
import { db, fails, ledger, ok, pair, quest, rel, sql, upload, xp } from './helpers.ts';
after(() => db.end());

test('full journey: create, notify, accept, tick, complete, reward, history', async () => {
  const { mum, kid, family } = await pair();
  const q = await quest(mum, kid, family.id, { p_difficulty: 'medium', p_objectives: ['Tomatoes', ' ', 'Onions'] });
  assert.equal(q.status, 'pending');
  assert.equal((await rel(family.id)).warmth_score, 30, 'creating a quest gives no warmth');
  assert.equal((await ok<any[]>(kid.c.from('notifications').select('*').eq('type', 'quest_new'))).length, 1);

  await ok(kid.c.rpc('accept_quest', { p_quest: q.id }));
  const obj = await ok<any[]>(kid.c.from('quest_objectives').select('*').order('position'));
  assert.deepEqual(obj.map((o) => o.description), ['Tomatoes', 'Onions']);
  const { error } = await kid.c.rpc('set_objective', { p_objective: obj[0].id, p_done: true });
  assert.equal(error, null);
  assert.equal((await ok<any>(mum.c.from('quests').select('*').single())).status, 'in_progress');

  const r = await ok<any>(kid.c.rpc('complete_quest', { p_quest: q.id, p_note: 'Got extra coriander' }));
  assert.deepEqual([r.xp, r.warmth, r.warmth_score], [10, 3, 33]);
  assert.equal(await xp(kid.id), 10);
  for (const p of [mum, kid]) {
    const h = await ok<any[]>(p.c.from('activity_events').select('*').eq('type', 'quest_completed'));
    assert.deepEqual([h.length, h[0].xp, h[0].warmth], [1, 10, 3]);
    assert.equal((await ok<any>(p.c.from('relationships').select('*').single())).warmth_score, 33);
  }
  assert.equal((await ok<any[]>(mum.c.from('notifications').select('*').eq('type', 'quest_done'))).length, 1);
});

test('twelve simultaneous completions pay out exactly once', async () => {
  const { mum, kid, family } = await pair();
  const q = await quest(mum, kid, family.id, { p_difficulty: 'hard' });
  const rs = await Promise.all(Array.from({ length: 12 }, () => ok<any>(kid.c.rpc('complete_quest', { p_quest: q.id }))));
  assert.equal(rs.filter((r) => r.xp === 20).length, 1);
  assert.equal(rs.filter((r) => r.duplicate).length, 11);
  const r = await rel(family.id);
  assert.deepEqual([await xp(kid.id), r.warmth_score, await ledger(r.id)], [20, 35, 35]);
});

test('confirmation quests pay on approval, once, and can be handed back', async () => {
  const { mum, kid, family } = await pair();
  const q = await quest(mum, kid, family.id, { p_requires_confirmation: true });
  const done = await ok<any>(kid.c.rpc('complete_quest', { p_quest: q.id }));
  assert.equal(done.awaiting_confirmation, true);
  assert.equal(await xp(kid.id), 0);
  await fails(kid.c.rpc('verify_quest', { p_quest: q.id }), /not_allowed/);
  await ok(mum.c.rpc('verify_quest', { p_quest: q.id, p_approve: false }));
  await ok(kid.c.rpc('complete_quest', { p_quest: q.id }));
  const v = await Promise.all([1, 2, 3].map(() => ok<any>(mum.c.rpc('verify_quest', { p_quest: q.id }))));
  assert.equal(v.filter((x) => x.xp === 5).length, 1);
  assert.equal(await xp(kid.id), 5);
});

test('unconfirmed quests settle themselves after the waiting time', async () => {
  const { mum, kid, family } = await pair();
  const q = await quest(mum, kid, family.id, { p_requires_confirmation: true });
  await ok(kid.c.rpc('complete_quest', { p_quest: q.id }));
  await sql("update quests set completed_at = now() - interval '80 hours' where id=$1", [q.id]);
  await mum.c.rpc('refresh_family', { p_family: family.id });
  await mum.c.rpc('refresh_family', { p_family: family.id });
  assert.equal(await xp(kid.id), 5);
});

test('only the right person can act, and only in a valid state', async () => {
  const { mum, kid, family } = await pair();
  const q = await quest(mum, kid, family.id);
  await fails(mum.c.rpc('accept_quest', { p_quest: q.id }), /not_allowed/);
  await fails(mum.c.rpc('complete_quest', { p_quest: q.id }), /not_allowed/);
  await fails(kid.c.rpc('cancel_quest', { p_quest: q.id }), /not_allowed/);
  await fails(mum.c.rpc('create_quest', { p_family: family.id, p_assigned_to: mum.id, p_title: 'x' }), /cannot_assign_self/);
  await fails(mum.c.rpc('create_quest', { p_family: family.id, p_assigned_to: kid.id, p_title: '  ' }), /23514|check/);
  await fails(mum.c.rpc('create_quest', { p_family: family.id, p_assigned_to: kid.id, p_title: 'x', p_due_date: '2020-01-01' }), /due_in_past/);
  assert.equal((await mum.c.rpc('cancel_quest', { p_quest: q.id })).error, null);
  await fails(kid.c.rpc('complete_quest', { p_quest: q.id }), /invalid_status/);
});

test('postponing is always fine; an overdue quest expires but can still be done', async () => {
  const { mum, kid, family } = await pair();
  const due = new Date(Date.now() + 3600e3).toISOString(), later = new Date(Date.now() + 2 * 864e5).toISOString();
  const q = await quest(mum, kid, family.id, { p_due_date: due });
  const p = await ok<any>(kid.c.rpc('postpone_quest', { p_quest: q.id, p_until: later }));
  assert.equal(new Date(p.due_date).toISOString(), later);
  await sql("update quests set due_date = now() - interval '30 hours' where id=$1", [q.id]);
  await kid.c.rpc('refresh_family', { p_family: family.id });
  assert.equal((await ok<any>(kid.c.from('quests').select('*').single())).status, 'expired');
  assert.equal((await ok<any>(kid.c.rpc('complete_quest', { p_quest: q.id }))).xp, 5);
});

test('daily limits stop farming but never block the quest itself', async () => {
  const { mum, kid, family } = await pair();
  const results: any[] = [];
  for (let i = 0; i < 8; i++) {
    const q = await quest(mum, kid, family.id);
    results.push(await ok(kid.c.rpc('complete_quest', { p_quest: q.id })));
  }
  assert.deepEqual(results.map((r) => r.xp), [5, 5, 5, 5, 5, 5, 0, 0]);
  assert.equal(results[7].limited, true);
  assert.equal(results[7].status, 'completed');
  const r = await rel(family.id);
  assert.equal(r.warmth_score, 42);
  assert.equal(await ledger(r.id), 42);
});

test('together quests are warmer, but warmth stays below XP', async () => {
  const { mum, kid, family } = await pair();
  const get = async (d: string) => { const q = await quest(mum, kid, family.id, { p_category: 'together', p_difficulty: d }); return [q.xp_reward, q.warmth_reward]; };
  assert.deepEqual([await get('easy'), await get('medium')], [[5, 4], [10, 5]]);
});

test('a weekly quest comes back with its checklist', async () => {
  const { mum, kid, family } = await pair();
  const q = await quest(mum, kid, family.id, { p_recurrence: 'weekly', p_objectives: ['Milk'] });
  await ok(kid.c.rpc('complete_quest', { p_quest: q.id }));
  const next = (await ok<any[]>(kid.c.from('quests').select('*, quest_objectives(*)').eq('status', 'pending')))[0];
  assert.equal(next.quest_objectives[0].is_completed, false);
  const days = (Date.parse(next.due_date) - Date.now()) / 864e5;
  assert.ok(days > 6.9 && days < 7.1);
});

test('proof must be the completer\'s own upload', async () => {
  const { mum, kid, family } = await pair();
  const q = await quest(mum, kid, family.id);
  const hers = await upload(mum, family.id);
  await fails(kid.c.rpc('complete_quest', { p_quest: q.id, p_proof: hers }), /invalid_media/);
  await ok(kid.c.rpc('complete_quest', { p_quest: q.id, p_proof: await upload(kid, family.id) }));
});
