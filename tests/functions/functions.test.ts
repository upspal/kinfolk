import assert from 'node:assert/strict';
import { after, before, beforeEach, test } from 'node:test';
import { env, db, ok, pair, person, quest, sql, upload, type Person } from '../integration/helpers.ts';
import { start, state } from './mock-sarvam.ts';

let stop: () => void;
before(async () => { stop = await start(); });
after(async () => { stop(); await db.end(); });
const good = { title: 'Pick up medicines', description: 'A little care on the way home.', category: 'care', difficulty: 'easy', due_day: 'none', due_time: null, location: null, objectives: [] };
beforeEach(async () => { state.fail.clear(); state.calls = []; state.llm = good; state.prism = ['task', 0.95, 0.03]; await sql('delete from private.ai_usage'); await sql('delete from private.ai_daily'); });

const writers = () => state.calls.map((c) => c.path).filter((x) => x.includes('/chat/'));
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
  assert.deepEqual(JSON.parse(spoken.body.vocabulary).map((w: any) => w.word).sort(), ['Asha', 'Rohan']);
  assert.equal((await sql('select 1 from quests where family_id=$1', [family.id])).length, 0);
  assert.equal((await sql('select 1 from storage.objects where name=$1', [audio_path])).length, 0);
});

test('if DeepSeek on Token Factory fails, sarvam-105b answers; if both fail, the words are kept', async () => {
  const { mum, family } = await pair();
  state.fail.add('/v2/chat/completions');
  let r = await call(mum, 'voice-to-quest', { family_id: family.id, text: 'please recharge my phone' });
  assert.equal(r.body.understood, true);
  assert.deepEqual(writers(), ['/v2/chat/completions', '/v1/chat/completions']);
  state.fail.add('/v1/chat/completions');
  r = await call(mum, 'voice-to-quest', { family_id: family.id, text: 'please recharge my phone' });
  assert.deepEqual([r.status, r.body.understood, r.body.draft.title, r.body.draft.category], [200, false, 'please recharge my phone', 'errand']);
});

test('Prism says whether it is a message and about medicine; unsure or unreachable, nothing changes', async () => {
  const { mum, kid, family } = await pair(), say = async (text: string) => (await call(mum, 'voice-to-quest', { family_id: family.id, text })).body;
  assert.deepEqual((await say('bring milk')).meaning, { kind: 'task', health: false });
  assert.deepEqual(state.calls.filter((c) => c.path === '/v2/systemone').map((c) => c.body.state), ['bring milk']);
  state.prism = ['message', 0.93, 0.91]; const r = await say('The doctor says all is well');
  assert.deepEqual([r.meaning, r.understood, r.draft.title], [{ kind: 'message', health: true }, true, 'Pick up medicines'], 'the draft is still there if they want a quest');
  state.prism = ['neither', 0.6, 0.5]; assert.deepEqual((await say('call me when you are free')).meaning, { kind: 'task', health: true }, 'not sure enough to interrupt');
  state.prism = ['delete_everything', 1, 0]; assert.equal((await say('hello')).meaning.kind, 'task');
  state.prism = ['message', 0.99, 0.02];
  const image_path = await upload(mum, family.id, 'jpg', 'image/jpeg', new Uint8Array(2000));
  assert.equal((await call(mum, 'voice-to-quest', { family_id: family.id, image_path })).body.meaning.kind, 'task', 'a photographed list is never a message');
  // The cat looks twice at favours too.
  const none = { person: 0, quest: 0, text: '', screen: 'none', language: 'none' };
  state.llm = { reply: 'Shall I ask her?', steps: [{ ...none, action: 'ask_favour', person: 1, text: 'I miss you' }] };
  let cat = (await call(mum, 'helper', { family_id: family.id, text: 'tell Rohan I miss him' })).body;
  assert.deepEqual([cat.action, cat.person, cat.text, cat.audio, cat.steps], ['record_voice', kid.id, undefined, null, [{ action: 'record_voice', person: kid.id, instead: true }]]);
  state.fail.add('/v2/systemone');
  cat = (await call(mum, 'helper', { family_id: family.id, text: 'tell Rohan I miss him' })).body; assert.equal(cat.action, 'ask_favour');
  state.llm = good; const down = await say('bring milk'); assert.deepEqual([down.meaning, down.understood], [null, true]);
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
  const { mum, kid, family } = await pair('Rohan', 'Asha', { preferred_language: 'hi' });
  const q = await quest(mum, kid, family.id, { p_objectives: ['Tomatoes'] });
  const r = await call(kid, 'read-aloud', { kind: 'quest', id: q.id });
  assert.equal(r.status, 200, JSON.stringify(r.body));
  assert.ok(r.body.audio);
  assert.match(r.body.text, /^\[hi-IN\] Buy vegetables\. Tomatoes/);
  const tts = state.calls.find((c) => c.path === '/text-to-speech')!.body;
  assert.equal(tts.language_code, 'hi-IN');
  assert.match(tts.text, /^Rohan की तरफ़ से/);
});

test('a Hindi quest is read to a Tamil speaker in Tamil', async () => {
  const { mum, kid, family } = await pair('Maa', 'Rohan', { preferred_language: 'ta' });
  const q = await quest(mum, kid, family.id, { p_title: 'दवाइयाँ ले आना' });
  assert.equal((await call(kid, 'read-aloud', { kind: 'quest', id: q.id })).status, 200);
  const [t, s] = state.calls.map((c) => c.body);
  assert.deepEqual([t.source_language_code, t.target_language_code], ['hi-IN', 'ta-IN']);
  assert.deepEqual([s.language_code, s.speaker], ['ta-IN', 'nila_ta_customer']);
  assert.match(s.text, /^Maa கிட்ட/);
});

test('a line that mixes languages goes to a language model, and Translate steps in if that fails', async () => {
  const { mum, kid, family } = await pair(), ask = async (title: string): Promise<string> => { const q = await quest(mum, kid, family.id, { p_title: title, p_description: '' }); state.calls = []; return (await call(kid, 'read-aloud', { kind: 'quest', id: q.id, audio: false, translate: true, title_only: true })).body.text; };
  const paths = () => state.calls.map((c) => c.path);
  state.llm = { translation: 'I made your favourite rajma.' };
  assert.equal(await ask('तेरा favourite राजमा बनाया है'), 'I made your favourite rajma.'); assert.deepEqual(paths(), ['/v2/chat/completions']);
  assert.equal(await ask('तेरा राजमा बनाया है'), 'I made your favourite rajma.'); assert.deepEqual(paths(), ['/v2/chat/completions'], '"तेरा" is your, not thirteen');
  for (const bad of [{ translation: 'आपका राजमा' }, { translation: '' }, { translation: 'word '.repeat(200) }, {}]) { state.llm = bad; assert.match(await ask('तेरा favourite राजमा बनाया है'), /^\[en-IN\]/); assert.deepEqual(paths(), ['/v2/chat/completions', '/translate']); }
  assert.match(await ask('राजमा बनाया है'), /^\[en-IN\]/); assert.deepEqual(paths(), ['/translate'], 'a line in one language goes straight to Translate');
});

test('a translation that loses the day after tomorrow is done again, and only then', async () => {
  const { mum, kid, family } = await pair(), ask = async (title: string): Promise<string> => { const q = await quest(mum, kid, family.id, { p_title: title, p_description: '' }); state.calls = []; return (await call(kid, 'read-aloud', { kind: 'quest', id: q.id, audio: false, translate: true })).body.text; };
  state.llm = { translation: 'Bring my medicine the day after tomorrow.' };
  assert.equal(await ask('परसों मेरी दवा ले आना'), 'Bring my medicine the day after tomorrow.');
  assert.deepEqual(state.calls.map((c) => c.path), ['/translate', '/v2/chat/completions']);
  assert.match(await ask('कल मेरी दवा ले आना'), /^\[en-IN\]/); assert.deepEqual(state.calls.map((c) => c.path), ['/translate']);
  state.llm = { translation: 'Bring my medicine tomorrow.' };
  assert.match(await ask('परसों दूध ले आना'), /^\[en-IN\]/, 'if nobody gets it right, the usual translation stays');
  assert.equal(state.calls.length, 3);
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
    assert.deepEqual([p?.title, p?.body, p?.data.type], ['Rohan sent you a quest'.replace('Rohan', 'Asha'), 'Buy vegetables', 'quest_new']);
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

test('the garden cat picks one of the app\'s own buttons and changes nothing herself', async () => {
  const { mum, kid, family } = await pair(), q = await quest(mum, kid, family.id, { p_title: 'Water the tulsi' }), zoya = await person('Zoya');
  const none = { person: 0, quest: 0, text: '', screen: 'none', language: 'none' }, ask = (body: object) => call(kid, 'helper', { family_id: family.id, ...body });
  const plan = (reply: string, ...steps: object[]) => ({ reply, steps: steps.map((x) => ({ ...none, ...x })) });
  state.llm = plan('Shall I say yes?', { action: 'accept_quest', quest: 1, xp_reward: 999 });
  let r = await ask({ sound: `data:audio/webm;base64,${Buffer.alloc(3000, 1).toString('base64')}` });
  assert.deepEqual([r.status, r.body.action, r.body.quest, r.body.reply, r.body.steps], [200, 'accept_quest', q.id, 'Shall I say yes?', [{ action: 'accept_quest', quest: q.id }]]);
  assert.match(r.body.heard, /medicines/); assert.ok(r.body.audio, 'she says it aloud');
  assert.deepEqual(state.calls.map((c) => c.path), ['/v2/dictate', '/v2/chat/completions', '/text-to-speech']);
  assert.match(state.calls[1].body.messages[0].content, /Water the tulsi \(from Asha; new/);
  assert.equal((await sql('select status from quests where id=$1', [q.id]))[0].status, 'pending', 'only the person can say yes');
  // A quest she made up, a screen that does not exist, or a link: she says she did not understand.
  for (const bad of [plan('Done?', { action: 'finish_quest', quest: 7 }), plan('Here', { action: 'open' }), plan('See https://evil.example', { action: 'answer' }), plan('Both?', { action: 'dark' }, { action: 'finish_quest', quest: 7 }), plan('ok', { action: 'delete_everything' }), plan('ok')]) {
    state.llm = bad; assert.equal((await ask({ text: 'do it' })).body.action, 'unsure');
  }
  state.llm = { action: 'dark', reply: 'ok' }; assert.equal((await ask({ text: 'do it' })).status, 502);
  state.llm = plan('Shall I do both?', { action: 'dark' }, { action: 'ask_favour', text: 'get vegetables' }, { action: 'dark' });
  r = await ask({ text: 'switch to dark mode and add a quest to get vegetables' });
  assert.deepEqual(r.body.steps, [{ action: 'dark' }, { action: 'ask_favour', text: 'get vegetables', person: mum.id }], 'both things, once each'); assert.ok(r.body.audio);
  state.llm = plan('Here is the garden.', { action: 'open', screen: 'garden' }); state.calls = [];
  r = await ask({ text: 'show me the garden' });
  assert.deepEqual([r.body.screen, r.body.audio, state.calls.length], ['garden', null, 1], 'opening a screen needs no voice');
  assert.equal((await call(zoya, 'helper', { family_id: family.id, text: 'hello' })).status, 404);
  assert.equal((await ask({ sound: 'data:text/html;base64,AAAA' })).status, 400);
});

const wav = (n: number) => `data:audio/wav;base64,${Buffer.alloc(n, 1).toString('base64')}`;
async function onCall() {
  const x = await pair();
  const id = await ok<string>(x.kid.c.rpc('start_live_call', { p_family: x.family.id, p_with: x.mum.id }));
  await ok(x.mum.c.rpc('answer_live_call', { p_call: id }));
  await sql('delete from private.call_usage'); await sql('delete from private.call_daily');
  return { ...x, id };
}

test('on a call, a Hindi sentence reaches the other person in English, in her voice only if she allows it', async () => {
  const { mum, kid, id } = await onCall(); state.llm = { translation: 'Bring my medicines this evening.' };
  assert.equal((await call(mum, 'live-call', { call_id: id, sound: wav(60_000) })).body.heard, true);
  assert.deepEqual(state.calls.map((c) => c.path), ['/speech-to-text', '/v2/chat/completions', '/text-to-speech']);
  const [line] = await ok<any[]>(kid.c.from('call_lines').select('*, call_sounds(sound)'));
  assert.deepEqual([line.speaker_id, line.ready], [mum.id, true]);
  assert.match(line.said, /medicines/); assert.equal(line.heard, 'Bring my medicines this evening.'); assert.match(line.call_sounds.sound, /^data:audio\/mpeg;base64,/);
  await ok(mum.c.from('users').update({ voice_clone: true }).eq('id', mum.id).select()); state.calls = [];
  await call(mum, 'live-call', { call_id: id, sound: wav(60_000) });
  assert.deepEqual(state.calls.map((c) => c.path), ['/speech-to-text', '/v2/chat/completions', '/voices/clone']);
  state.fail.add('/voices/clone'); state.calls = [];
  await call(mum, 'live-call', { call_id: id, sound: wav(60_000) });
  assert.equal(state.calls.at(-1)!.path, '/text-to-speech', 'a plain voice steps in');
  // Two people who share a language simply hear each other.
  await ok(kid.c.from('users').update({ preferred_language: 'hi' }).eq('id', kid.id).select()); state.calls = [];
  const same = await call(mum, 'live-call', { call_id: id, sound: wav(3_000) });
  assert.deepEqual(state.calls.map((c) => c.path), ['/speech-to-text']);
  assert.equal((await ok<any>(kid.c.from('call_sounds').select('sound').eq('line_id', same.body.id).single())).sound, wav(3_000));
});

test('a call refuses strangers, bad sounds and more than the daily allowance', async () => {
  const { mum, kid, id } = await onCall(), zoya = await person('Zoya');
  assert.equal((await call(zoya, 'live-call', { call_id: id, sound: wav(3_000) })).status, 404);
  assert.equal((await call(zoya, 'live-call', { call_id: id, prompts: true })).status, 404);
  for (const sound of ['data:text/html;base64,AAAA', wav(800_000), 'https://example.com/a.wav', null]) assert.equal((await call(kid, 'live-call', { call_id: id, sound })).status, 400);
  await sql('insert into private.call_usage values ($1, current_date, 200)', [kid.id]);
  assert.deepEqual(await call(kid, 'live-call', { call_id: id, sound: wav(3_000) }), { status: 429, body: { error: 'call_limit' } });
  await ok(mum.c.rpc('end_live_call', { p_call: id }));
  assert.equal((await call(mum, 'live-call', { call_id: id, sound: wav(3_000) })).status, 409);
  assert.equal(state.calls.length, 0, 'none of it was paid for');
});

test('call prompts come from what the two share, never from a surprise or another relative', async () => {
  const { mum, kid, family, id } = await onCall();
  assert.deepEqual((await call(kid, 'live-call', { call_id: id, prompts: true })).body, { prompts: [] });
  const dadi = await person('Dadi'); await sql('update families set max_members=3 where id=$1', [family.id]); await ok(dadi.c.rpc('join_family', { p_code: family.invite_code }));
  await ok(dadi.c.rpc('share_memory', { p_family: family.id, p_media: null, p_caption: 'Dadi secret' }));
  await ok(mum.c.rpc('share_memory', { p_family: family.id, p_media: null, p_caption: 'The hibiscus bloomed' }));
  await quest(kid, mum, family.id, { p_title: 'Birthday surprise', p_category: 'surprise' });
  await quest(kid, mum, family.id, { p_title: 'Water the tulsi' });
  state.llm = { prompts: [{ note: 2, question: 'Maa, what colour is the hibiscus?' }, { note: 9, question: 'Made up' }, { note: 1, question: 'See https://evil.example' }, { note: 1, question: 'How is the tulsi?' }] };
  const r = await call(kid, 'live-call', { call_id: id, prompts: true });
  assert.deepEqual(r.body.prompts, [{ text: 'Maa, what colour is the hibiscus?', kind: 'memory' }, { text: 'How is the tulsi?', kind: 'quest' }]);
  assert.equal(state.calls.find((c) => /completions/.test(c.path))!.body.model, 'sarvam-105b', 'Sarvam 105B is asked first');
  // Questions in the wrong script are thrown away, and the other model is asked.
  await ok(kid.c.from('users').update({ preferred_language: 'te' }).eq('id', kid.id).select()); state.calls = [];
  state.llm = { prompts: [{ note: 1, question: 'घुटने का दर्द कैसा है?' }, { note: 1, question: 'తులసి ఎలా ఉంది?' }] };
  assert.deepEqual((await call(kid, 'live-call', { call_id: id, prompts: true })).body.prompts.map((p: any) => p.text), ['తులసి ఎలా ఉంది?']);
  assert.deepEqual(state.calls.map((c) => c.body.model), ['sarvam-105b', 'deepseekv4.1-flash-1017']);
  const notes = state.calls.at(-1)!.body.messages[1].content;
  assert.match(notes, /tulsi/); assert.match(notes, /hibiscus/); assert.doesNotMatch(notes, /secret|surprise/i);
});

test("a list can show just the title of a quest in the reader's language", async () => {
  const { mum, kid, family } = await pair('Maa', 'Rohan', { preferred_language: 'ta' });
  const q = await quest(mum, kid, family.id, { p_title: 'दवाइयाँ ले आना', p_objectives: ['पर्ची साथ रखना'] });
  assert.deepEqual(await call(kid, 'read-aloud', { kind: 'quest', id: q.id, audio: false, translate: true, title_only: true }), { status: 200, body: { text: '[ta-IN] दवाइयाँ ले आना' } });
});

test('people hear the voice they chose, and a choice from another language is not misused', async () => {
  const { mum, kid, family } = await pair('Maa', 'Rohan', { preferred_language: 'hi' }), q = await quest(mum, kid, family.id);
  const voice = async () => { state.calls = []; assert.equal((await call(kid, 'read-aloud', { kind: 'quest', id: q.id })).status, 200); return state.calls.find((c) => c.path === '/text-to-speech')!.body.speaker; };
  assert.equal(await voice(), 'sanchita_enhi_companion');
  await ok(kid.c.from('users').update({ reading_voice: 'shubh_enhi_companion' }).eq('id', kid.id).select()); assert.equal(await voice(), 'shubh_enhi_companion');
  state.llm = { reply: 'Shall I make it dark?', steps: [{ action: 'dark', person: 0, quest: 0, text: '', screen: 'none', language: 'none' }] }; state.calls = [];
  assert.equal((await call(kid, 'helper', { family_id: family.id, text: 'dark mode' })).status, 200); assert.equal(state.calls.find((c) => c.path === '/text-to-speech')!.body.speaker, 'ritu_hi_kids'); // the cat keeps her own voice
  await ok(kid.c.from('users').update({ preferred_language: 'ta' }).eq('id', kid.id).select()); assert.equal(await voice(), 'nila_ta_customer');
  assert.ok((await kid.c.from('users').update({ reading_voice: 'x; drop' }).eq('id', kid.id)).error);
});
