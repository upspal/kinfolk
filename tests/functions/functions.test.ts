import assert from 'node:assert/strict';
import { after, before, beforeEach, test } from 'node:test';
import { env, db, ok, pair, person, quest, sql, upload, type Person } from '../integration/helpers.ts';
import { start, state } from './mock-sarvam.ts';

let stop: () => void;
before(async () => { stop = await start(); });
after(async () => { stop(); await db.end(); });
const good = { title: 'Pick up medicines', description: 'A little care on the way home.', category: 'care', difficulty: 'easy', due_day: 'none', due_time: null, location: null, objectives: [] };
beforeEach(async () => { state.fail.clear(); state.calls = []; state.llm = good; await sql('delete from private.ai_usage'); await sql('delete from private.ai_daily'); });

async function call(p: Person, fn: string, body: object) {
  const token = (await p.c.auth.getSession()).data.session!.access_token;
  const r = await fetch(`${env.FUNCTIONS_URL}/${fn}`, { method: 'POST', headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' }, body: JSON.stringify(body) });
  return { status: r.status, body: await r.json() };
}
const clip = (p: Person, f: string) => upload(p, f, 'm4a', 'audio/mp4', new Uint8Array(2000));

test('voice request becomes a draft, creates nothing, and the recording is removed', async () => {
  const { mum, kid, family } = await pair();
  const audio_path = await clip(mum, family.id);
  state.llm = { ...good, xp_reward: 999, assigned_to: kid.id };
  const r = await call(mum, 'voice-to-quest', { family_id: family.id, audio_path });
  assert.equal(r.status, 200, JSON.stringify(r.body));
  assert.equal(r.body.understood, true);
  assert.match(r.body.transcript, /medicines/);
  assert.deepEqual([r.body.draft.title, r.body.draft.xp_reward, r.body.draft.assigned_to], ['Pick up medicines', undefined, undefined]);
  const spoken = state.calls[0];
  assert.deepEqual([spoken.path, JSON.parse(spoken.body.style).preset], ['/v2/dictate', 'clean']);
  assert.deepEqual(JSON.parse(spoken.body.vocabulary).map((w: any) => w.word).sort(), ['Asha', 'Kabir']);
  assert.equal((await sql('select 1 from quests where family_id=$1', [family.id])).length, 0);
  assert.equal((await sql('select 1 from storage.objects where name=$1', [audio_path])).length, 0);
});

test('if DeepSeek on Token Factory fails, sarvam-105b answers; if both fail, the words are kept', async () => {
  const { mum, family } = await pair();
  state.fail.add('/v2/chat/completions');
  let r = await call(mum, 'voice-to-quest', { family_id: family.id, text: 'please recharge my phone' });
  assert.equal(r.body.understood, true);
  assert.deepEqual(state.calls.map((c) => c.path), ['/v2/chat/completions', '/v1/chat/completions']);
  state.fail.add('/v1/chat/completions');
  r = await call(mum, 'voice-to-quest', { family_id: family.id, text: 'please recharge my phone' });
  assert.deepEqual([r.status, r.body.understood, r.body.draft.title, r.body.draft.category], [200, false, 'please recharge my phone', 'errand']);
});

test('outsiders and other people\'s recordings are refused', async () => {
  const { mum, kid, family } = await pair();
  const zoya = await person('Zoya');
  assert.equal((await call(zoya, 'voice-to-quest', { family_id: family.id, text: 'hello there' })).status, 404);
  assert.equal((await call(kid, 'voice-to-quest', { family_id: family.id, audio_path: await clip(mum, family.id) })).status, 400);
  const q = await quest(mum, kid, family.id);
  assert.equal((await call(zoya, 'read-aloud', { kind: 'quest', id: q.id })).status, 404);
  assert.equal(state.calls.length, 0, 'no paid call was made');
  const r = await fetch(`${env.FUNCTIONS_URL}/read-aloud`, { method: 'POST', body: '{}' });
  assert.equal(r.status, 401);
});

test('a Hindi voice message is transcribed and translated for an English reader', async () => {
  const { mum, kid, family } = await pair();
  const m = await ok<any>(mum.c.rpc('send_voice_message', { p_family: family.id, p_receiver: kid.id, p_audio: await clip(mum, family.id), p_duration: 5 }));
  assert.equal((await call(mum, 'process-voice', { message_id: m.id })).status, 200);
  const row = await ok<any>(kid.c.from('voice_messages').select('*').single());
  assert.equal(row.ai_status, 'done');
  assert.match(row.transcription, /बेटा/);
  assert.match(row.translated_text, /^\[en-IN\]/);
  state.calls = [];
  await call(kid, 'process-voice', { message_id: m.id });
  assert.equal(state.calls.length, 0, 'work is not repeated');
});

test('a failed transcription leaves the message playable', async () => {
  const { mum, kid, family } = await pair();
  const m = await ok<any>(mum.c.rpc('send_voice_message', { p_family: family.id, p_receiver: kid.id, p_audio: await clip(mum, family.id), p_duration: 5 }));
  state.fail.add('/speech-to-text');
  assert.deepEqual(await call(mum, 'process-voice', { message_id: m.id }), { status: 502, body: { error: 'ai_unavailable' } });
  assert.equal((await ok<any>(kid.c.from('voice_messages').select('*').single())).ai_status, 'failed');
});

test('an English quest is read aloud in Hindi to a Hindi speaker', async () => {
  const { mum, kid, family } = await pair('Kabir', 'Asha', { preferred_language: 'hi' });
  const q = await quest(mum, kid, family.id, { p_objectives: ['Tomatoes'] });
  const r = await call(kid, 'read-aloud', { kind: 'quest', id: q.id });
  assert.equal(r.status, 200, JSON.stringify(r.body));
  assert.ok(r.body.audio);
  assert.match(r.body.text, /^\[hi-IN\] Buy vegetables\. Tomatoes/);
  const tts = state.calls.find((c) => c.path === '/text-to-speech')!.body;
  assert.equal(tts.language_code, 'hi-IN');
  assert.match(tts.text, /^Kabir की तरफ़ से/);
});

test('a Hindi quest is read to a Tamil speaker in Tamil', async () => {
  const { mum, kid, family } = await pair('Maa', 'Kabir', { preferred_language: 'ta' });
  const q = await quest(mum, kid, family.id, { p_title: 'दवाइयाँ ले आना' });
  assert.equal((await call(kid, 'read-aloud', { kind: 'quest', id: q.id })).status, 200);
  const [t, s] = state.calls.map((c) => c.body);
  assert.deepEqual([t.source_language_code, t.target_language_code], ['hi-IN', 'ta-IN']);
  assert.deepEqual([s.language_code, s.speaker], ['ta-IN', 'nila_ta_customer']);
  assert.match(s.text, /^Maa கிட்ட/);
});

test('the daily AI limit holds', async () => {
  const { mum, family } = await pair();
  await sql('insert into private.ai_usage values ($1, current_date, 60)', [mum.id]);
  assert.deepEqual(await call(mum, 'voice-to-quest', { family_id: family.id, text: 'buy milk' }), { status: 429, body: { error: 'daily_ai_limit' } });
});

test('a new notification travels from the database trigger to the push service', async () => {
  const { mum, kid, family } = await pair();
  await sql("insert into private.settings values ('push_url','http://kong:8000/functions/v1/send-push'),('push_secret','test-push-secret') on conflict (key) do update set value=excluded.value");
  try {
    await ok(kid.c.rpc('register_push_token', { p_token: `ExponentPushToken[${kid.id}]` }).then((r) => ({ data: true, error: r.error })));
    await quest(mum, kid, family.id);
    for (let i = 0; i < 80 && !state.pushes.length; i++) await new Promise((r) => setTimeout(r, 100));
    const p = state.pushes.find((x) => x.to.includes(kid.id));
    assert.deepEqual([p?.title, p?.body, p?.data.type], ['Kabir sent you a quest'.replace('Kabir', 'Asha'), 'Buy vegetables', 'quest_new']);
    const r = await fetch(`${env.FUNCTIONS_URL}/send-push`, { method: 'POST', headers: { 'x-push-secret': 'wrong' }, body: '{}' });
    assert.equal(r.status, 403);
  } finally { await sql('delete from private.settings'); }
});

test('a photographed list becomes a checklist draft, and the photo is removed', async () => {
  const { mum, kid, family } = await pair();
  const image_path = await upload(mum, family.id);
  state.llm = { ...good, title: 'Shopping', category: 'errand', objectives: ['Atta 5 kg', 'Milk 2 packets'] };
  const r = await call(mum, 'voice-to-quest', { family_id: family.id, image_path });
  assert.equal(r.status, 200, JSON.stringify(r.body));
  assert.equal(r.body.transcript, 'आटा 5 kg\nदूध 2 packet', 'read in page order');
  assert.deepEqual(r.body.draft.objectives, ['Atta 5 kg', 'Milk 2 packets']);
  assert.equal(state.calls[0].body.language, 'hi-IN');
  assert.equal((await sql('select 1 from storage.objects where name=$1', [image_path])).length, 0);
  const theirs = await upload(kid, family.id);
  assert.equal((await call(mum, 'voice-to-quest', { family_id: family.id, image_path: theirs })).status, 400);
});

test('goodbye erases the files of someone who deletes their account, and nobody else\'s', async () => {
  const { mum, kid, family } = await pair();
  const [mine, theirs] = [await upload(mum, family.id), await upload(kid, family.id)];
  assert.equal((await call(mum, 'goodbye', { account: true })).status, 200);
  assert.deepEqual((await sql('select name from storage.objects where name = any($1)', [[mine, theirs]])).map((x) => x.name), [theirs]);
  assert.equal((await sql('select 1 from auth.users where id=$1', [mum.id])).length, 0);
  assert.equal((await sql('select 1 from private.media_to_erase where path=$1', [mine])).length, 0);
  assert.equal((await call(kid, 'goodbye', { family_id: family.id })).status, 200);
  assert.equal((await sql('select 1 from storage.objects where name=$1', [theirs])).length, 0, 'last one out');
  assert.equal((await call(kid, 'goodbye', { family_id: family.id })).status, 403);
});

test('Saaras takes over if Dictate fails, and a spoken caption comes back as words only', async () => {
  const { mum, family } = await pair();
  state.fail.add('/v2/dictate');
  const r = await call(mum, 'voice-to-quest', { family_id: family.id, audio_path: await clip(mum, family.id), words_only: true });
  assert.equal(r.status, 200, JSON.stringify(r.body));
  assert.match(r.body.transcript, /medicines/);
  assert.equal(r.body.draft, undefined);
  assert.deepEqual(state.calls.map((c) => c.path), ['/v2/dictate', '/speech-to-text']);
});

test('a translation is spoken in the sender\'s voice only while they allow it', async () => {
  const { mum, kid, family } = await pair();
  const zoya = await person('Zoya');
  const say = async (seconds: number) => {
    const m = await ok<any>(mum.c.rpc('send_voice_message', { p_family: family.id, p_receiver: kid.id, p_audio: await clip(mum, family.id), p_duration: seconds }));
    await call(mum, 'process-voice', { message_id: m.id });
    return m.id as string;
  };
  const long = await say(25);
  state.calls = [];
  assert.deepEqual(await call(kid, 'own-voice', { message_id: long }), { status: 403, body: { error: 'voice_off' } });
  await ok(kid.c.from('users').update({ voice_clone: true }).eq('id', mum.id).select()); // someone else cannot allow it
  assert.equal((await call(kid, 'own-voice', { message_id: long })).status, 403);

  await ok(mum.c.from('users').update({ voice_clone: true }).eq('id', mum.id).select());
  assert.deepEqual(await call(kid, 'own-voice', { message_id: long }), { status: 422, body: { error: 'no_sample' } });
  assert.equal(state.calls.length, 0, 'nothing was sent to Sarvam');
  await say(6); state.calls = [];
  const r = await call(kid, 'own-voice', { message_id: long }); // borrows the shorter recording
  assert.deepEqual([r.status, r.body.mime], [200, 'audio/mpeg']);
  assert.deepEqual(state.calls.map((c) => [c.path, c.body.language_code]), [['/voices/clone', 'en-IN']]);
  assert.match(state.calls[0].body.text, /^\[en-IN\]/);
  assert.equal((await call(zoya, 'own-voice', { message_id: long })).status, 404);

  await ok(mum.c.from('users').update({ voice_clone: false }).eq('id', mum.id).select());
  assert.equal((await call(kid, 'own-voice', { message_id: long })).status, 403);
});

test('memories are found by meaning in any language, and each is indexed once', async () => {
  const { mum, kid, family } = await pair();
  const add = async (caption: string) => (await ok<any>(mum.c.rpc('share_memory', { p_family: family.id, p_media: null, p_caption: caption }))).id as string;
  const hibiscus = await add('आज आँगन में गुड़हल खिला'); await add('Paid the electricity bill');
  assert.deepEqual(await call(kid, 'search-memories', { family_id: family.id, query: 'flower' }), { status: 200, body: { ids: [hibiscus] } });
  assert.equal(state.calls[0].body.input.length, 3);
  await call(kid, 'search-memories', { family_id: family.id, query: 'फूल' });
  assert.equal(state.calls[1].body.input.length, 1, 'only the question is sent the second time');
  const zoya = await person('Zoya');
  assert.equal((await call(zoya, 'search-memories', { family_id: family.id, query: 'flower' })).status, 404);
  assert.ok((await kid.c.from('memory_vectors').select('*')).error, 'the index is not readable from the app');
  await ok(mum.c.from('memories').delete().eq('id', hibiscus).select());
  assert.equal((await sql('select 1 from memory_vectors where memory_id=$1', [hibiscus])).length, 0);
});
