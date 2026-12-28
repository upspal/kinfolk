import assert from 'node:assert/strict';
import { after, test } from 'node:test';
import { db, env, fails, ledger, ok, pair, person, quest, rel, sql, upload } from './helpers.ts';
import { createClient } from '@supabase/supabase-js';
after(() => db.end());

test('two people register, join by code and share one world', async () => {
  const { mum, kid, family } = await pair();
  for (const p of [mum, kid]) {
    const r = await ok<any[]>(p.c.from('relationships').select('*'));
    assert.equal(r.length, 1);
    assert.equal(r[0].warmth_score, 30);
    assert.equal((await ok<any[]>(p.c.from('family_members').select('*'))).length, 2);
  }
  const r = await rel(family.id);
  assert.equal(await ledger(r.id), r.warmth_score);
  const n = await ok<any[]>(mum.c.from('notifications').select('type'));
  assert.deepEqual(n.map((x) => x.type), ['family_joined']);
});

test('codes are forgiving about case and dashes, bad and full ones are refused, rejoining is harmless', async () => {
  const { kid, family } = await pair();
  const stranger = await person('Stranger');
  await fails(stranger.c.rpc('join_family', { p_code: 'NOPE1234' }), /invite_not_found/);
  await sql('update families set max_members=2 where id=$1', [family.id]);
  await fails(stranger.c.rpc('join_family', { p_code: family.invite_code }), /family_full/);
  const c = family.invite_code.toLowerCase();
  await ok(kid.c.rpc('join_family', { p_code: `${c.slice(0, 4)}-${c.slice(4)}` }));
  assert.equal((await rel(family.id)).warmth_score, 30);
});

test('a family has room for six, and a seventh is told it is full', async () => {
  const { family } = await pair(), more = await Promise.all(['Papa', 'Isha', 'Nani', 'Chachu', 'Extra'].map((n) => person(n)));
  for (const p of more.slice(0, 4)) await ok(p.c.rpc('join_family', { p_code: family.invite_code }));
  await fails(more[4].c.rpc('join_family', { p_code: family.invite_code }), /family_full/);
  assert.equal((await sql('select count(*)::int n from relationships where family_id=$1', [family.id]))[0].n, 15);
});

test('only the one who made the family can take someone out, and the code changes', async () => {
  const { mum, kid, family } = await pair(), dadi = await person('Dadi');
  await ok(dadi.c.rpc('join_family', { p_code: family.invite_code }));
  await fails(kid.c.rpc('remove_member', { p_family: family.id, p_user: dadi.id }), /not_allowed/);
  await fails(mum.c.rpc('remove_member', { p_family: family.id, p_user: mum.id }), /not_allowed/);
  await ok(mum.c.rpc('remove_member', { p_family: family.id, p_user: dadi.id }));
  assert.equal((await ok<any[]>(dadi.c.from('memories').select('*'))).length, 0);
  assert.equal((await ok<any[]>(dadi.c.from('families').select('*'))).length, 0);
  await fails(dadi.c.rpc('join_family', { p_code: family.invite_code }), /invite_not_found/);
});

test('a third member shares a bond with each of the others', async () => {
  const { family } = await pair();
  const dadi = await person('Dadi');
  await ok(dadi.c.rpc('join_family', { p_code: family.invite_code }));
  assert.equal((await ok<any[]>(dadi.c.from('relationships').select('*'))).length, 3);
});

test('another family can see and change nothing', async () => {
  const { mum, kid, family } = await pair();
  const other = await pair('Zoya', 'Omar');
  const q = await quest(mum, kid, family.id, { p_objectives: ['Tomatoes'] });
  const photo = await upload(mum, family.id);
  await ok(mum.c.rpc('share_memory', { p_family: family.id, p_media: photo, p_caption: 'private' }));
  const z = other.mum.c;
  for (const t of ['families', 'family_members', 'relationships', 'quests', 'activity_events', 'memories', 'rituals']) {
    const col = t === 'families' ? 'id' : 'family_id';
    assert.deepEqual(await ok(z.from(t).select('*').eq(col, family.id)), [], t);
  }
  assert.deepEqual(await ok(z.from('quest_objectives').select('*').eq('quest_id', q.id)), []);
  assert.deepEqual(await ok(z.from('users').select('*').eq('id', mum.id)), []);
  assert.deepEqual(await ok(z.from('user_progress').select('*').eq('user_id', mum.id)), []);
  await fails(z.storage.from('family-media').createSignedUrl(photo, 60) as any, /not found|denied/i);
  await fails(z.storage.from('family-media').upload(`${family.id}/${other.mum.id}/x.png`, new Uint8Array([1]), { contentType: 'image/png' }) as any, /security|denied|policy/i);
  await fails(z.rpc('complete_quest', { p_quest: q.id }), /quest_not_found/);
  await fails(z.rpc('create_quest', { p_family: family.id, p_assigned_to: mum.id, p_title: 'x' }), /not_family_member/);
  await fails(z.rpc('create_quest', { p_family: other.family.id, p_assigned_to: mum.id, p_title: 'x' }), /not_family_member/);
  await fails(z.rpc('refresh_family', { p_family: family.id }), /not_family_member/);
});

test('members cannot write scores, rewards or quests directly', async () => {
  const { mum, kid, family } = await pair();
  const q = await quest(mum, kid, family.id);
  const r = await rel(family.id);
  await fails(kid.c.from('relationships').update({ warmth_score: 100 }).eq('id', r.id).select(), /42501|permission/);
  await fails(kid.c.from('user_progress').update({ total_xp: 9999 }).eq('user_id', kid.id).select(), /permission/);
  await fails(kid.c.from('warmth_events').insert({ relationship_id: r.id, event_type: 'x', points: 50, event_day: '2026-01-01' }), /permission/);
  await fails(kid.c.from('quests').update({ xp_reward: 100 }).eq('id', q.id).select(), /permission/);
  await fails(kid.c.from('users').update({ accessory_key: 'crown' }).eq('id', kid.id).select(), /permission/);
  await fails(kid.c.from('notifications').insert({ user_id: mum.id, family_id: family.id, type: 'x', title: 'x' }), /permission/);
  await fails(kid.c.rpc('update_avatar', { p_avatar: 'leaf', p_accessory: 'crown' }), /locked_item/);
  await fails(kid.c.rpc('toggle_world_item', { p_family: family.id, p_item: 'rainbow' }), /locked_item/);
});

test('anonymous callers get nothing', async () => {
  const c = createClient(env.API_URL, env.ANON_KEY, { auth: { persistSession: false } });
  await fails(c.from('users').select('*'), /permission/);
  await fails(c.rpc('join_family', { p_code: 'AAAAAAAA' }), /permission/);
});

test('every public table has row-level security', async () => {
  const rows = await sql("select relname from pg_class where relnamespace='public'::regnamespace and relkind='r' and not relrowsecurity");
  assert.deepEqual(rows, []);
});

test('realtime delivers a new quest notification to the recipient', async () => {
  const { mum, kid, family } = await pair();
  const token = (await kid.c.auth.getSession()).data.session!.access_token;
  await kid.c.realtime.setAuth(token);
  let ready!: () => void, got!: (v: any) => void;
  const subscribed = new Promise<void>((r) => (ready = r));
  const event = new Promise<any>((r) => (got = r));
  kid.c.channel('t').on('postgres_changes', { event: 'INSERT', schema: 'public', table: 'notifications' }, (p) => got(p.new))
    .on('system', {}, (p: any) => p.status === 'ok' && ready()).subscribe();
  await subscribed;
  await quest(mum, kid, family.id);
  const n = await Promise.race([event, new Promise<any>((_, j) => setTimeout(() => j(new Error('no realtime event')), 15000).unref())]);
  assert.equal(n.type, 'quest_new');
  await kid.c.removeAllChannels();
});
