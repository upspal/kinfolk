// Reads something from the family space aloud, in the reader's language, and/or
// returns it translated. Text comes from the database, never from the request.
import { FROM, languageOf, toBcp47 } from '../_shared/languages.ts';
import { createSarvam } from '../_shared/sarvam.ts';
import { readerFor } from '../_shared/voices.ts';
import { env, HttpError, me, serve, spendQuota, uuid, type Db } from '../_shared/http.ts';

async function load(db: Db, kind: string, id: string, titleOnly: boolean): Promise<{ from?: string; writer?: string; content: string }> {
  if (kind === 'quest') {
    const q = await db.one(`quests?id=eq.${id}&select=title,description,location,created_by,quest_objectives(description,position)`);
    const by = await db.one(`users?id=eq.${q.created_by}&select=display_name,preferred_language`);
    const steps = q.quest_objectives.sort((a: any, b: any) => a.position - b.position).map((o: any) => o.description).join(', ');
    return { from: by.display_name, writer: by.preferred_language, content: titleOnly ? q.title : [q.title, q.description, steps, q.location].filter(Boolean).join('. ') };
  }
  if (kind === 'notification') {
    const n = await db.one(`notifications?id=eq.${id}&select=title,body`);
    return { content: [n.title, n.body].filter(Boolean).join('. ') };
  }
  if (kind === 'voice_message') {
    const v = await db.one(`voice_messages?id=eq.${id}&select=transcription,translated_text`);
    return { content: v.translated_text || v.transcription || '' };
  }
  if (kind === 'memory') return { content: (await db.one(`memories?id=eq.${id}&select=caption`)).caption ?? '' };
  throw new HttpError(400, 'invalid_kind');
}

serve(async (body, db, token) => {
  const user = await me(db, token);
  const { from, writer, content } = await load(db, body.kind, uuid(body.id), body.title_only === true);
  if (!content.trim()) throw new HttpError(422, 'nothing_to_read');
  const sarvam = createSarvam(env);
  await spendQuota(db);
  const lang = user.preferred_language, target = toBcp47(lang), source = languageOf(content, writer);
  // Latin text may be romanised Hindi, so Mayura detects that source itself.
  const text = source !== lang || (body.translate === true && source === 'en') ? await sarvam.translate(content, target, source === 'en' ? 'auto' : toBcp47(source)) : content;
  if (body.audio === false) return { text };
  const spoken = `${from ? (FROM[lang] ?? FROM.en)(from) : ''} ${text}`.trim();
  return { text, audio: await sarvam.speak(spoken, target, readerFor(lang, user.reading_voice)), mime: 'audio/mpeg' };
});
