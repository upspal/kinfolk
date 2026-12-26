// Speaks the translation of a voice message in a voice like the sender's, if the sender allows it.
// The words come from the stored translation, never from the request, and nothing is saved.
import { createSarvam } from '../_shared/sarvam.ts';
import { env, HttpError, serve, spendQuota, uuid } from '../_shared/http.ts';

const LONGEST = 14.5; // Sarvam takes samples of up to 15 seconds
serve(async (body, db) => {
  const msg = await db.one(`voice_messages?id=eq.${uuid(body.message_id)}&select=*`); // RLS: sender or receiver only
  const sender = await db.one(`users?id=eq.${msg.sender_id}&select=voice_clone`);
  if (!sender.voice_clone) throw new HttpError(403, 'voice_off');
  if (!msg.translated_text || !msg.target_language) throw new HttpError(422, 'nothing_to_read');

  // A long message borrows the sound of a shorter one between the same two people.
  const sample = msg.duration_seconds <= LONGEST ? msg : (await db.select(
    `voice_messages?sender_id=eq.${msg.sender_id}&receiver_id=eq.${msg.receiver_id}&duration_seconds=gte.3&duration_seconds=lte.${LONGEST}&order=created_at.desc&limit=1`))[0];
  if (!sample) throw new HttpError(422, 'no_sample');

  const file = await db.download(sample.audio_url);
  await spendQuota(db);
  const audio = await createSarvam(env).speakLike(file, sample.audio_url.split('/').pop(), msg.translated_text, msg.target_language);
  return { audio, mime: 'audio/mpeg' };
});
