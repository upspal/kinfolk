// A call where each person hears the other in their own language.
//   { call_id, sound }   one spoken sentence: written down, translated, and spoken for the other person
//   { call_id, prompts } things worth asking about, taken from what the two of them share
import { readerFor } from '../_shared/voices.ts';
import { NAMES, toBcp47 } from '../_shared/languages.ts';
import { chatPrompt, chatSchema, ENOUGH, validateChat, WRITERS, type ChatPrompt, type Topic } from '../_shared/call-prompts.ts';
import { createSarvam, LANGUAGES } from '../_shared/sarvam.ts';
import { admin, env, HttpError, me, serve, spendQuota, uuid, type Db } from '../_shared/http.ts';

const KINDS: Record<string, string> = { 'audio/wav': 'wav', 'audio/mp4': 'm4a', 'audio/webm': 'webm' };
const LONGEST = 900_000; // characters of base64: about fourteen seconds of plain 24 kHz sound; the app sends twelve at most

serve(async (body, db, token) => {
  const id = uuid(body.call_id), call = await db.one(`live_calls?id=eq.${id}&select=*`); // RLS: only the two of them
  if (call.status !== 'live') throw new HttpError(409, 'call_ended');
  const mine = await me(db, token), other = call.caller_id === mine.id ? call.callee_id : call.caller_id;
  const people = await db.select(`users?id=in.(${mine.id},${other})&select=id,display_name,preferred_language,voice_clone,reading_voice`);
  const self = people.find((p) => p.id === mine.id), them = people.find((p) => p.id === other);
  if (!self || !them) throw new HttpError(404, 'not_found');
  return body.prompts === true ? await prompts(db, call, self, them) : await say(body, db, id, self, them);
});

async function say(body: any, db: Db, call: string, self: any, them: any) {
  const m = typeof body.sound === 'string' && body.sound.length <= LONGEST ? /^data:(audio\/(?:wav|mp4|webm));base64,([A-Za-z0-9+/=]+)$/.exec(body.sound) : null;
  if (!m) throw new HttpError(400, 'invalid_sound');
  const file = new Blob([Uint8Array.from(atob(m[2]), (c) => c.charCodeAt(0))], { type: m[1] }), name = `line.${KINDS[m[1]]}`, target = toBcp47(them.preferred_language);
  if (!(await db.rpc<boolean>('spend_call_line', { p_call: call }))) throw new HttpError(429, 'call_limit');

  const sarvam = createSarvam(env), server = admin();
  const words = await sarvam.transcribe(file, name);
  if (!words.text) return { heard: false };
  const source = LANGUAGES.includes(words.language ?? '') ? words.language! : toBcp47(self.preferred_language), same = source === target;
  const heard = same ? words.text : await sarvam.translate(words.text, target, source);
  const line = crypto.randomUUID();
  await server.insertNew('call_lines', [{ id: line, call_id: call, speaker_id: self.id, said: words.text.slice(0, 2000), heard: heard.slice(0, 2000) }]);

  // The caption is already on the other screen. Now the voice: their own if they share a language, else like theirs if they allow it.
  let sound = same ? body.sound as string : '';
  if (!same) {
    const like = self.voice_clone && file.size > 72_000 // 1.5 s; too short a sample does not sound like anyone
      ? await sarvam.speakLike(file, name, heard, target).catch((e) => { console.error('call voice', e.message); return ''; }) : '';
    const made = like || await sarvam.speak(heard, target, readerFor(them.preferred_language, them.reading_voice)).catch((e) => { console.error('call speak', e.message); return ''; });
    if (made) sound = `data:audio/mpeg;base64,${made}`;
  }
  if (sound) {
    await server.insertNew('call_sounds', [{ line_id: line, sound }]);
    await server.update(`call_lines?id=eq.${line}`, { ready: true });
  }
  return { heard: true, id: line };
}

async function prompts(db: Db, call: any, self: any, them: any) {
  const f = `family_id=eq.${call.family_id}`, two = `(${self.id},${them.id})`;
  const [quests, memories, voices, lines] = await Promise.all([
    // A surprise stays a surprise.
    db.select(`quests?${f}&category=neq.surprise&status=neq.cancelled&created_by=in.${two}&assigned_to=in.${two}&select=title,description,status,assigned_to&order=created_at.desc&limit=6`),
    db.select(`memories?${f}&uploaded_by=in.${two}&caption=not.is.null&select=caption,media_url,uploaded_by&order=created_at.desc&limit=6`),
    db.select(`voice_messages?${f}&sender_id=in.${two}&receiver_id=in.${two}&transcription=not.is.null&select=transcription,sender_id&order=created_at.desc&limit=3`),
    db.select(`call_lines?call_id=eq.${call.id}&select=said,speaker_id&order=created_at.desc&limit=8`),
  ]);
  const who = (id: string) => (id === self.id ? self : them).display_name;
  const topics: Topic[] = [
    ...lines.reverse().map((l) => ({ kind: 'call' as const, text: `${who(l.speaker_id)} just said on this call: ${l.said}` })),
    ...quests.map((q) => ({ kind: 'quest' as const, text: `A favour ${who(q.assigned_to)} ${['completed', 'verified'].includes(q.status) ? 'has done' : 'is going to do'}: ${[q.title, q.description].filter(Boolean).join('. ')}` })),
    ...memories.map((m) => ({ kind: 'memory' as const, text: `${who(m.uploaded_by)} shared: ${m.caption}`, photo: m.media_url ?? undefined })),
    ...voices.map((v) => ({ kind: 'voice' as const, text: `${who(v.sender_id)} said in a voice message: ${v.transcription}` })),
  ];
  if (!topics.length) return { prompts: [] };
  await spendQuota(db);
  const ask = chatPrompt({ me: self.display_name, them: them.display_name, language: NAMES[self.preferred_language] ?? 'English', topics });
  const sarvam = createSarvam(env);
  let best: ChatPrompt[] = [], failed: unknown;
  for (const model of WRITERS) {
    try {
      const list = validateChat(await sarvam.structured(ask.system, ask.user, 'conversation', chatSchema, [model]), topics, self.preferred_language);
      if (list.length > best.length) best = list;
      if (best.length >= ENOUGH) break;
    } catch (e) { failed = e; console.error('prompts', model, (e as Error).message); }
  }
  if (!best.length && failed) throw failed;
  return { prompts: best };
}
