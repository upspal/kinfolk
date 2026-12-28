import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { after, test } from 'node:test';
import { createClient } from '@supabase/supabase-js';
import { db, env, fails, ledger, ok, person, rel, sql, xp } from './helpers.ts';
after(() => db.end());
const admin = createClient(env.API_URL, env.SERVICE_ROLE_KEY, { auth: { persistSession: false } });

async function demo() {
  const c = createClient(env.API_URL, env.ANON_KEY, { auth: { persistSession: false } });
  const { data, error } = await c.auth.signUp({ email: `demo-${randomUUID()}@example.com`, password: randomUUID() });
  if (error) throw error;
  const d = await ok<{ family: string; me: string; maa: string }>(c.rpc('start_demo', { p_lang: 'en' }));
  assert.equal(d.me, data.user!.id);
  return { c, ...d };
}

test('a demo is lived in, adds up, and its waiting quest opens the swing and the letterbox', async () => {
  const d = await demo(), all = await sql('select * from relationships where family_id=$1', [d.family]), r = all.find((x: any) => [x.user_a, x.user_b].includes(d.me) && [x.user_a, x.user_b].includes(d.maa))!;
  assert.equal(all.length, 6); for (const x of all) { assert.equal(await ledger(x.id), x.warmth_score); assert.ok(x.peak_warmth < 65); }
  assert.equal(r.warmth_score, 62);
  assert.equal(await ledger(r.id), 62);
  assert.equal(await xp(d.me), Number((await sql('select sum(points) s from user_xp_events where user_id=$1', [d.me]))[0].s));
  const q = (await ok<any[]>(d.c.from('quests').select('*').eq('status', 'pending').eq('created_by', d.maa)))[0];
  assert.ok(Date.parse(q.due_date) > Date.now());
  await ok(d.c.rpc('accept_quest', { p_quest: q.id }));
  const done = await ok<any>(d.c.rpc('complete_quest', { p_quest: q.id }));
  assert.deepEqual([done.warmth_score, done.unlocked.map((u: any) => u.key)], [65, ['swing', 'mailbox']]);
  assert.equal((await sql('select current_streak from relationships where id=$1', [r.id]))[0].current_streak, 7);
});

test('demos are private, and only demo accounts can start one', async () => {
  const [a, b, real] = [await demo(), await demo(), await person('Asha')];
  assert.deepEqual((await ok<any[]>(a.c.from('families').select('id'))).map((f) => f.id), [a.family]);
  assert.equal((await ok<any[]>(b.c.from('users').select('id').eq('id', a.maa))).length, 0);
  await fails(real.c.rpc('start_demo'), /not_allowed/);
  await fails(a.c.rpc('start_demo'), /not_allowed/);
  const maa = (await sql('select email from users where id=$1', [a.maa]))[0].email;
  for (const password of ['', 'x', 'garden-gate-42']) assert.ok((await createClient(env.API_URL, env.ANON_KEY, { auth: { persistSession: false } }).auth.signInWithPassword({ email: maa, password })).error);
});

test('old demos are swept away and nothing else is', async () => {
  const old = await demo(), kept = await demo(), real = await person('Asha');
  const home = await ok<any>(real.c.rpc('create_family', { p_name: 'Real home' }));
  await ok(kept.c.rpc('join_family', { p_code: home.invite_code })); // a demo visitor who joined a real family
  await sql("update families set created_at = now() - interval '8 days' where id = any($1)", [[old.family, kept.family, home.id]]);
  await demo();
  assert.deepEqual((await sql('select id from families where id = any($1)', [[old.family, kept.family, home.id]])).map((f) => f.id), [home.id]);
  assert.deepEqual((await sql('select id from auth.users where id = any($1)', [[old.me, old.maa, kept.me, kept.maa, real.id]])).map((u) => u.id).sort(), [kept.me, real.id].sort());
});

test('a demo visitor gets 20 AI calls a day, and a real person still gets more', async () => {
  const d = await demo(), real = await person('Asha');
  const spend = async (c: typeof d.c) => { let n = 0; for (let i = 0; i < 21; i++) if (await ok<boolean>(c.rpc('consume_ai_quota'))) n++; return n; };
  assert.deepEqual([await spend(d.c), await spend(real.c)], [20, 21]);
});

test('a visitor can become the other half of their own demo, and nobody else can', async () => {
  const d = await demo(), guest = await demo(), real = await person('Asha');
  const partner = (c: typeof d.c) => ok<string | null>(c.rpc('demo_partner'));
  const swap = async (c: typeof d.c) => {
    const { data, error } = await admin.auth.admin.generateLink({ type: 'magiclink', email: (await partner(c))! });
    if (error) throw error;
    const n = createClient(env.API_URL, env.ANON_KEY, { auth: { persistSession: false } });
    const r = await n.auth.verifyOtp({ token_hash: data.properties.hashed_token, type: 'magiclink' });
    if (r.error) throw r.error;
    return { c: n, id: r.data.user!.id };
  };
  const maa = await swap(d.c);
  assert.equal(maa.id, d.maa);
  assert.equal((await swap(maa.c)).id, d.me);
  // Joining somebody's demo, even with an email like Maa's, opens nothing.
  const code = (await sql('select invite_code from families where id=$1', [d.family]))[0].invite_code;
  await sql('update families set max_members = 6 where id=$1', [d.family]);
  await ok(guest.c.rpc('join_family', { p_code: code })); await ok(real.c.rpc('join_family', { p_code: code }));
  await sql("update auth.users set email = 'maa-' || id || '@example.com' where id=$1", [real.id]);
  assert.equal(await partner(real.c), null);
  assert.equal(await partner(guest.c), `maa-${guest.maa}@example.com`);
  // Two characters, one visitor, one allowance.
  let n = 0; for (let i = 0; i < 24; i++) if (await ok<boolean>((i % 2 ? d.c : maa.c).rpc('consume_ai_quota'))) n++;
  assert.equal(n, 20);
  await sql('delete from family_members where family_id=$1 and user_id=$2', [d.family, d.me]);
  assert.equal(await partner(maa.c), null);
});
