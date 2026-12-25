import assert from 'node:assert/strict';
import { after, test } from 'node:test';
import { db, fails, ok, pair, person, quest, rel, sql, upload, xp } from './helpers.ts';
after(() => db.end());

test('leaving keeps the family, hands it over and closes the door', async () => {
  const { mum, kid, family } = await pair();
  const open = await quest(kid, mum, family.id);
  const done = await quest(mum, kid, family.id, { p_requires_confirmation: true, p_recurrence: 'weekly' });
  await ok(kid.c.rpc('accept_quest', { p_quest: done.id })); await ok(kid.c.rpc('complete_quest', { p_quest: done.id }));
  await ok(mum.c.rpc('share_memory', { p_family: family.id, p_media: null, p_caption: 'Rain' }));
  await ok(mum.c.rpc('leave_family', { p_family: family.id }));

  assert.equal(await xp(kid.id), 5, 'finished work is rewarded');
  const quests = await sql('select id, status from quests where family_id=$1', [family.id]);
  assert.equal(quests.find((q) => q.id === open.id)!.status, 'cancelled');
  assert.equal(quests.filter((q) => ['pending', 'accepted'].includes(q.status)).length, 0, 'the weekly repeat stops too');
  assert.equal(await rel(family.id), undefined);
  assert.equal((await ok<any[]>(mum.c.from('families').select('*'))).length, 0);
  assert.equal((await ok<any[]>(mum.c.from('memories').select('*'))).length, 0);
  assert.equal((await ok<any[]>(kid.c.from('memories').select('*'))).length, 1);
  assert.equal((await sql('select role from family_members where user_id=$1', [kid.id]))[0].role, 'owner');
  assert.equal((await ok<any[]>(kid.c.from('notifications').select('*').eq('type', 'family_left')))[0].title, 'Asha has left the family');
  await fails(mum.c.rpc('join_family', { p_code: family.invite_code }), /invite_not_found/);
  await fails(mum.c.rpc('leave_family', { p_family: family.id }), /not_family_member/);
  await ok(kid.c.rpc('refresh_family', { p_family: family.id }).then((r) => ({ ...r, data: true })));

  const code = await ok<string>(kid.c.rpc('rotate_invite_code', { p_family: family.id }));
  await ok(mum.c.rpc('join_family', { p_code: code }));
  assert.equal((await rel(family.id)).warmth_score, 30, 'coming back is a fresh start');
});

test('the last one out takes the family and its files with them', async () => {
  const mum = await person('Asha');
  const f = await ok<any>(mum.c.rpc('create_family', { p_name: 'Solo' }));
  const path = await upload(mum, f.id);
  await ok(mum.c.rpc('leave_family', { p_family: f.id }));
  assert.equal((await sql('select 1 from families where id=$1', [f.id])).length, 0);
  assert.equal((await sql('select 1 from private.media_to_erase where path=$1', [path])).length, 1);
  await fails(mum.c.rpc('media_to_erase'), /permission denied/);
  await fails(mum.c.rpc('media_erased', { p_paths: [path] }), /permission denied/);
});

test('deleting an account removes the person and leaves the garden standing', async () => {
  const { mum, kid, family } = await pair();
  await ok(mum.c.rpc('log_call', { p_family: family.id, p_with: kid.id }));
  await ok(mum.c.rpc('toggle_world_item', { p_family: family.id, p_item: 'marigolds' }));
  const mine = await upload(mum, family.id), theirs = await upload(kid, family.id);
  await ok(mum.c.rpc('share_memory', { p_family: family.id, p_media: mine, p_caption: 'Mine' }));
  await ok(kid.c.rpc('share_memory', { p_family: family.id, p_media: theirs, p_caption: 'Theirs' }));
  await ok(mum.c.rpc('delete_account'));
  assert.equal((await sql('select 1 from auth.users where id=$1', [mum.id])).length, 0);
  assert.deepEqual((await ok<any[]>(kid.c.from('memories').select('caption'))).map((m) => m.caption), ['Theirs']);
  assert.equal((await ok<any[]>(kid.c.from('family_world_items').select('*'))).length, 1);
  assert.equal((await sql('select created_by from families where id=$1', [family.id]))[0].created_by, kid.id);
  assert.deepEqual((await sql('select path from private.media_to_erase where path = any($1)', [[mine, theirs]])).map((r) => r.path), [mine]);
  assert.equal((await ok<any[]>(mum.c.from('families').select('*'))).length, 0, 'an old token opens nothing');
});
