// Nonsense, floods and long journeys. Nothing here may crash the server, leak its insides or pay out twice.
import assert from 'node:assert/strict';
import { after, before, beforeEach, test } from 'node:test';
import { randomUUID } from 'node:crypto';
import { db, env, ledger, ok, pair, person, quest, rel, sql, xp, type Person } from '../integration/helpers.ts';
import { start, state } from './mock-sarvam.ts';

let stop: () => void;
before(async () => { stop = await start(); });
after(async () => { stop(); await db.end(); });
beforeEach(async () => { state.fail.clear(); state.calls = []; await sql('delete from private.ai_usage'); await sql('delete from private.ai_daily'); });
const token = async (p: Person) => (await p.c.auth.getSession()).data.session!.access_token;
const FUNCTIONS = ['demo', 'goodbye', 'helper', 'live-call', 'own-voice', 'process-voice', 'read-aloud', 'search-memories', 'send-push', 'voice-to-quest'];
const LONG = 'आ'.repeat(200_000), NASTY: unknown[] = [null, '', 0, -1, 1e308, true, [], {}, [[[[]]]], "'; drop table quests; --", '../../../etc/passwd', '\u0000', '\ud800', '💥'.repeat(5000), LONG, '<script>', { $ne: null }, 'data:audio/wav;base64,////', 'and=(id.neq.x)'];
const KEYS = ['id', 'kind', 'family_id', 'message_id', 'call_id', 'text', 'sound', 'audio_path', 'image_path', 'query', 'lang', 'prompts', 'audio', 'path', 'to'];

test('every function answers nonsense with a clear refusal, never a crash', async () => {
  const { mum, family } = await pair(), key = await token(mum), bad: string[] = [];
  const bodies = [...NASTY.map((v) => JSON.stringify(v)), '{', 'not json', ...NASTY.map((v) => JSON.stringify(Object.fromEntries(KEYS.map((k) => [k, v])))), ...NASTY.map((v) => JSON.stringify({ ...Object.fromEntries(KEYS.map((k) => [k, v])), family_id: family.id, id: randomUUID(), kind: 'quest' }))];
  await Promise.all(FUNCTIONS.map(async (f) => {
    for (const body of f === 'goodbye' ? bodies.slice(0, 3) : bodies) {
      const r = await fetch(`${env.FUNCTIONS_URL}/${f}`, { method: 'POST', headers: { Authorization: `Bearer ${f === 'goodbye' ? 'x' : key}`, 'Content-Type': 'application/json' }, body }), t = await r.text();
      if (r.status >= 500 && !/ai_/.test(t) || /at file:|postgres|PGRST|stack|supabase\.co/i.test(t)) bad.push(`${f} ${r.status} ${t.slice(0, 120)} <- ${body.slice(0, 80)}`);
    }
  }));
  assert.deepEqual(bad, []);
});
test('every database action refuses nonsense and changes nothing', async () => {
  const { mum, kid, family } = await pair(), q = await quest(mum, kid, family.id), before = await sql('select count(*) from quests where family_id=$1', [family.id]);
  const act = (n: string, a: object) => kid.c.rpc(n, a), refused: [string, object][] = [
    ['create_quest', { p_family: family.id, p_assigned_to: mum.id, p_title: '   ' }], ['create_quest', { p_family: family.id, p_assigned_to: mum.id, p_title: 'x'.repeat(5000) }], ['create_quest', { p_family: family.id, p_assigned_to: kid.id, p_title: 'to myself' }],
    ['create_quest', { p_family: family.id, p_assigned_to: mum.id, p_title: 'past', p_due_date: '1970-01-01' }], ['create_quest', { p_family: family.id, p_assigned_to: mum.id, p_title: 'many', p_objectives: Array(500).fill('x') }],
    ['accept_quest', { p_quest: randomUUID() }], ['complete_quest', { p_quest: q.id, p_note: 'x'.repeat(9999), p_proof: null }], ['postpone_quest', { p_quest: q.id, p_until: '1999-01-01' }], ['postpone_quest', { p_quest: q.id, p_until: '9999-01-01' }],
    ['send_voice_message', { p_family: family.id, p_receiver: mum.id, p_audio: '../../secret.m4a', p_duration: 5 }], ['send_voice_message', { p_family: family.id, p_receiver: mum.id, p_audio: 'x', p_duration: -5 }],
    ['share_memory', { p_family: family.id, p_media: null, p_caption: '' }], ['share_memory', { p_family: family.id, p_media: null, p_caption: 'x'.repeat(5000) }], ['toggle_world_item', { p_family: family.id, p_item: 'rainbow' }], ['toggle_world_item', { p_family: family.id, p_item: "x'--" }],
    ['update_avatar', { p_avatar: '<svg>', p_accessory: null }], ['join_family', { p_code: '%%%%' }], ['create_family', { p_name: '', p_timezone: 'Mars/Base' }], ['start_live_call', { p_family: family.id, p_with: kid.id }], ['verify_quest', { p_quest: q.id, p_approve: true }],
  ];
  const allowed: string[] = [];
  for (const [n, a] of refused) { const { error } = await act(n, a); if (!error) allowed.push(`${n} ${JSON.stringify(a).slice(0, 110)}`); }
  assert.deepEqual(allowed, []); assert.deepEqual(await sql('select count(*) from quests where family_id=$1', [family.id]), before);
  for (const change of [{ display_name: 'x'.repeat(5000) }, { preferred_language: 'klingon' }, { interface_mode: 'wild' }, { phone: 'x'.repeat(500) }]) assert.ok((await kid.c.from('users').update(change).eq('id', kid.id)).error, JSON.stringify(change).slice(0, 60));
});
test('thirty taps at once count once', async () => {
  const { mum, kid, family } = await pair(), q = await quest(mum, kid, family.id), many = (f: () => PromiseLike<any>) => Promise.all(Array.from({ length: 30 }, f));
  await many(() => kid.c.rpc('accept_quest', { p_quest: q.id })); await many(() => kid.c.rpc('complete_quest', { p_quest: q.id, p_note: null, p_proof: null })); assert.equal(await xp(kid.id), 5);
  await many(() => mum.c.rpc('log_call', { p_family: family.id, p_with: kid.id })); const r = await rel(family.id); assert.equal(await ledger(r.id), r.warmth_score, 'the score is the sum of its events');
  assert.equal((await sql("select count(*)::int n from activity_events where family_id=$1 and type like '%call%'", [family.id]))[0].n, 1);
  const calls = await many(() => mum.c.rpc('start_live_call', { p_family: family.id, p_with: kid.id })); assert.ok(new Set(calls.map((c) => c.data).filter(Boolean)).size <= 1, 'one ringing call');
});
test('forty days together: every level, every unlock, nothing past the top', async () => {
  const { mum, kid, family } = await pair(), got = new Set<string>(); let last = 0;
  for (let day = 0; day < 40; day++) {
    // A day goes by: everything that happened moves one day into the past.
    await sql("update warmth_events set event_day=event_day-1 where relationship_id=(select id from relationships where family_id=$1)", [family.id]); await sql('update user_xp_events set event_day=event_day-1 where user_id=$1', [kid.id]);
    await sql('update relationships set last_streak_day=last_streak_day-1 where family_id=$1', [family.id]); await sql('update user_progress set last_active_day=last_active_day-1 where user_id=$1', [kid.id]);
    for (const difficulty of ['easy', 'medium', 'hard']) {
      const q = await quest(mum, kid, family.id, { p_difficulty: difficulty }); await ok(kid.c.rpc('accept_quest', { p_quest: q.id }));
      const r = await ok<any>(kid.c.rpc('complete_quest', { p_quest: q.id, p_note: null, p_proof: null })); for (const u of r.unlocked ?? []) { assert.ok(!got.has(u.key), `${u.key} is announced once`); got.add(u.key); }
    }
    const now = (await rel(family.id)).warmth_score; assert.ok(now >= last && now <= 100); last = now; if (now === 100 && got.size === 15) break;
  }
  assert.equal(last, 100); assert.equal(got.size, 15, [...got].join());
  for (const { key } of await sql("select key from unlockables where kind='accessory'")) assert.equal((await kid.c.rpc('update_avatar', { p_avatar: 'indigo', p_accessory: key })).error, null);
});
test('a crowd of new demos at once each get their own full garden', async () => {
  const t = Date.now(), made = await Promise.all(Array.from({ length: 12 }, async () => {
    const p = await person('Guest'); await sql('update users set email=$1 where id=$2', [`demo-${randomUUID()}@example.com`, p.id]);
    const r = await fetch(`${env.FUNCTIONS_URL}/demo`, { method: 'POST', headers: { Authorization: `Bearer ${await token(p)}`, 'Content-Type': 'application/json' }, body: '{"lang":"en"}' }); return { s: r.status, b: await r.json() };
  }));
  assert.deepEqual([...new Set(made.map((m) => m.s))], [200], JSON.stringify(made.find((m) => m.s !== 200))); assert.equal(new Set(made.map((m) => m.b.family)).size, 12); console.log('# 12 demos', Date.now() - t, 'ms');
});
