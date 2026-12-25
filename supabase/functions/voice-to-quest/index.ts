// Voice (or a typed message) -> quest DRAFT. Never creates the quest: the person
// confirms the draft in the app, which then calls the create_quest RPC.
import { toBcp47 } from '../_shared/languages.ts';
import { createSarvam } from '../_shared/sarvam.ts';
import { basicDraft, localParts, questPrompt, questSchema, validateDraft } from '../_shared/quest-draft.ts';
import { env, HttpError, me, serve, spendQuota, uuid } from '../_shared/http.ts';

serve(async (body, db, token) => {
  const sarvam = createSarvam(env);
  const user = await me(db, token);
  const family = await db.one(`families?id=eq.${uuid(body.family_id)}&select=id,timezone`);
  const audioPath = typeof body.audio_path === 'string' ? body.audio_path : null;
  if (audioPath && !new RegExp(`^${family.id}/${user.id}/[\\w.-]+$`).test(audioPath)) throw new HttpError(400, 'invalid_audio');

  try {
    await spendQuota(db);
    let text = typeof body.text === 'string' ? body.text.trim().slice(0, 1000) : '';
    if (audioPath) text = (await sarvam.transcribe(await db.download(audioPath), audioPath.split('/').pop()!)).text;
    if (text.length < 2) throw new HttpError(422, 'nothing_heard');

    const now = new Date();
    const { local, weekday } = localParts(now, family.timezone);
    try {
      const raw = await sarvam.structured(
        questPrompt({ language: user.preferred_language, localNow: local, weekday }), text, 'family_quest', questSchema);
      return { transcript: text, draft: validateDraft(raw, { now, timezone: family.timezone }), understood: true, language: toBcp47(user.preferred_language) };
    } catch (e) {
      console.error('extraction failed, returning the plain transcript', (e as Error).message);
      return { transcript: text, draft: basicDraft(text), understood: false };
    }
  } finally {
    if (audioPath) await db.remove(audioPath).catch(() => {}); // spoken requests are not kept
  }
});
