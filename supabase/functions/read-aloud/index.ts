// Reads something from the family space aloud, in the reader's language, and/or
// returns it translated. Text comes from the database, never from the request.
import { createSarvam, toBcp47 } from '../_shared/sarvam.ts';
import { env, HttpError, me, serve, spendQuota, uuid, type Db } from '../_shared/http.ts';

const isHindi = (s: string) => /[\u0900-\u097F]/.test(s);

async function load(db: Db, kind: string, id: string): Promise<{ intro: [string, string]; content: string }> {
  if (kind === 'quest') {
    const q = await db.one(`quests?id=eq.${id}&select=title,description,location,created_by,quest_objectives(description,position)`);
    const by = (await db.one(`users?id=eq.${q.created_by}&select=display_name`)).display_name;
    const steps = q.quest_objectives.sort((a: any, b: any) => a.position - b.position).map((o: any) => o.description).join(', ');
    return { intro: [`A quest from ${by}.`, `${by} की तरफ़ से एक काम।`], content: [q.title, q.description, steps, q.location].filter(Boolean).join('. ') };
  }
  if (kind === 'notification') {
    const n = await db.one(`notifications?id=eq.${id}&select=title,body`);
    return { intro: ['', ''], content: [n.title, n.body].filter(Boolean).join('. ') };
  }
  if (kind === 'voice_message') {
    const v = await db.one(`voice_messages?id=eq.${id}&select=transcription,translated_text`);
    return { intro: ['', ''], content: v.translated_text || v.transcription || '' };
  }
  if (kind === 'memory') return { intro: ['', ''], content: (await db.one(`memories?id=eq.${id}&select=caption`)).caption ?? '' };
  throw new HttpError(400, 'invalid_kind');
}

serve(async (body, db, token) => {
  const user = await me(db, token);
  const { intro, content } = await load(db, body.kind, uuid(body.id));
  if (!content.trim()) throw new HttpError(422, 'nothing_to_read');
  const sarvam = createSarvam(env);
  await spendQuota(db);
  const lang = user.preferred_language as 'en' | 'hi';
  const target = toBcp47(lang);
  // Latin text may be romanised Hindi, so Mayura detects the source itself.
  const needsTranslation = isHindi(content) !== (lang === 'hi') || body.translate === true;
  const text = needsTranslation ? await sarvam.translate(content, target, isHindi(content) ? 'hi-IN' : 'auto') : content;
  if (body.audio === false) return { text };
  const spoken = `${lang === 'hi' ? intro[1] : intro[0]} ${text}`.trim();
  return { text, audio: await sarvam.speak(spoken, target), mime: 'audio/mpeg' };
});
