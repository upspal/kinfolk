// Voice, a photographed list, or a typed message -> quest DRAFT. Never creates the quest: the person
// confirms the draft in the app, which then calls the create_quest RPC.
import { toBcp47 } from '../_shared/languages.ts';
import { createSarvam } from '../_shared/sarvam.ts';
import { basicDraft, localParts, questPrompt, questSchema, validateDraft } from '../_shared/quest-draft.ts';
import { meaningOf } from '../_shared/meaning.ts';
import { env, HttpError, me, serve, spendQuota, uuid } from '../_shared/http.ts';

serve(async (body, db, token) => {
  const sarvam = createSarvam(env);
  const user = await me(db, token);
  const family = await db.one(`families?id=eq.${uuid(body.family_id)}&select=id,timezone`);
  const audioPath = typeof body.audio_path === 'string' ? body.audio_path : null;
  if (audioPath && !new RegExp(`^${family.id}/${user.id}/[\\w.-]+$`).test(audioPath)) throw new HttpError(400, 'invalid_audio');

  const imagePath = typeof body.image_path === 'string' ? body.image_path : null;
  if (imagePath && !new RegExp(`^${family.id}/${user.id}/[\\w-]+\\.(jpe?g|png)$`).test(imagePath)) throw new HttpError(400, 'invalid_image');

  try {
    await spendQuota(db);
    let text = typeof body.text === 'string' ? body.text.trim().slice(0, 1000) : '';
    if (audioPath) {
      const people = await db.select(`family_members?family_id=eq.${family.id}&select=users(display_name)`);
      text = await sarvam.dictate(await db.download(audioPath), audioPath.split('/').pop()!, people.map((p) => p.users.display_name));
    }
    if (imagePath) {
      // The Hindi reader also reads English, so a Hindi list photographed by an English speaker still works.
      const language = user.preferred_language === 'en' ? 'hi-IN' : toBcp47(user.preferred_language);
      text = (await sarvam.readPage(await db.download(imagePath), imagePath.split('/').pop()!, language)).slice(0, 2000);
    }
    if (text.length < 2) throw new HttpError(422, imagePath ? 'nothing_read' : 'nothing_heard');
    if (body.words_only === true) return { transcript: text.slice(0, 500) }; // a spoken memory caption

    // Asked side by side with the draft, so nobody waits longer. A photographed list is never a message.
    const asked = meaningOf(sarvam, text).then((m) => (m && imagePath ? { ...m, kind: 'task' as const } : m));
    const now = new Date();
    const { local, weekday } = localParts(now, family.timezone);
    try {
      const raw = await sarvam.structured(
        questPrompt({ language: user.preferred_language, localNow: local, weekday }), text, 'family_quest', questSchema);
      return { transcript: text, draft: validateDraft(raw, { now, timezone: family.timezone }), understood: true, meaning: await asked, language: toBcp47(user.preferred_language) };
    } catch (e) {
      console.error('extraction failed, returning the plain transcript', (e as Error).message);
      return { transcript: text, draft: basicDraft(text), understood: false, meaning: await asked };
    }
  } finally {
    if (audioPath) await db.remove(audioPath).catch(() => {}); // spoken requests are not kept
    if (imagePath) await db.remove(imagePath).catch(() => {});
  }
});
