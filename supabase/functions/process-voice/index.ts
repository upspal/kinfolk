// Transcribes a voice message and translates it into the receiver's language.
import { toBcp47 } from '../_shared/languages.ts';
import { createSarvam, LANGUAGES } from '../_shared/sarvam.ts';
import { admin, env, serve, spendQuota, uuid } from '../_shared/http.ts';

serve(async (body, db) => {
  const id = uuid(body.message_id);
  const msg = await db.one(`voice_messages?id=eq.${id}&select=*`); // RLS: sender or receiver only
  if (msg.ai_status === 'done') return { transcription: msg.transcription, translated_text: msg.translated_text };
  const receiver = await db.one(`users?id=eq.${msg.receiver_id}&select=preferred_language`);
  const target = toBcp47(receiver.preferred_language);
  const sarvam = createSarvam(env);
  await spendQuota(db);
  try {
    const heard = await sarvam.transcribe(await db.download(msg.audio_url), msg.audio_url.split('/').pop());
    let translated: string | null = null;
    if (heard.text && heard.language !== target) {
      translated = await sarvam.translate(heard.text, target, LANGUAGES.includes(heard.language ?? '') ? heard.language! : 'auto')
        .catch((e) => { console.error('translate', e.message); return null; }); // the transcript is still useful alone
    }
    const result = { transcription: heard.text || null, translated_text: translated, source_language: heard.language, target_language: target };
    await admin().update(`voice_messages?id=eq.${id}`, { ...result, ai_status: 'done' });
    return result;
  } catch (e) {
    await admin().update(`voice_messages?id=eq.${id}`, { ai_status: 'failed' });
    throw e;
  }
});
