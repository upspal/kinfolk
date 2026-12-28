// The garden cat: someone says what they want, and the app is told which of its own buttons that means.
// This function changes nothing. The recording is not stored.
import { toBcp47 } from '../_shared/languages.ts';
import { planPrompt, planSchema, SPOKEN, validatePlan, type Home } from '../_shared/helper-plan.ts';
import { meaningOf } from '../_shared/meaning.ts';
import { localParts } from '../_shared/quest-draft.ts';
import { createSarvam } from '../_shared/sarvam.ts';
import { catVoice } from '../_shared/voices.ts';
import { env, HttpError, me, serve, spendQuota, uuid } from '../_shared/http.ts';

const KINDS: Record<string, string> = { 'audio/wav': 'wav', 'audio/mp4': 'm4a', 'audio/webm': 'webm' };
serve(async (body, db, token) => {
  const user = await me(db, token), family = await db.one(`families?id=eq.${uuid(body.family_id)}&select=id,timezone`), f = `family_id=eq.${family.id}`; // RLS: members only
  const m = typeof body.sound === 'string' && body.sound.length < 1_400_000 ? /^data:(audio\/(?:wav|mp4|webm));base64,([A-Za-z0-9+/=]+)$/.exec(body.sound) : null;
  let text = typeof body.text === 'string' ? body.text.trim().slice(0, 500) : '';
  if (!m && text.length < 2) throw new HttpError(400, 'invalid_sound');

  const [members, quests, voices, rels] = await Promise.all([
    db.select(`family_members?${f}&select=users(id,display_name)`),
    db.select(`quests?${f}&assigned_to=eq.${user.id}&status=in.(pending,accepted,in_progress)&select=id,title,status,due_date,created_by&order=created_at.desc&limit=8`),
    db.select(`voice_messages?${f}&receiver_id=eq.${user.id}&heard_at=is.null&select=sender_id&limit=10`),
    db.select(`relationships?${f}&or=(user_a.eq.${user.id},user_b.eq.${user.id})&select=warmth_score,current_streak&order=warmth_score.desc&limit=1`),
  ]);
  const name = (id: string) => members.find((x) => x.users.id === id)?.users.display_name ?? 'family', sarvam = createSarvam(env);
  await spendQuota(db);
  if (m) text = await sarvam.dictate(new Blob([Uint8Array.from(atob(m[2]), (c) => c.charCodeAt(0))], { type: m[1] }), `ask.${KINDS[m[1]]}`, members.map((x) => x.users.display_name));
  if (text.length < 2) throw new HttpError(422, 'nothing_heard');

  const at = (d: Date) => { const p = localParts(d, family.timezone); return `${p.weekday} ${p.local}`; };
  const home: Home = {
    me: user.display_name, language: user.preferred_language, now: at(new Date()), warmth: rels[0]?.warmth_score ?? null, streak: rels[0]?.current_streak ?? null,
    people: members.filter((x) => x.users.id !== user.id).map((x) => ({ id: x.users.id, name: x.users.display_name })), unheard: [...new Set(voices.map((v) => name(v.sender_id)))],
    quests: quests.map((q) => ({ id: q.id, title: q.title, from: name(q.created_by), accepted: q.status !== 'pending', due: q.due_date ? at(new Date(q.due_date)) : null })),
  };
  const plan = validatePlan(await sarvam.structured(planPrompt(home), text, 'plan', planSchema), home);
  // A second look at favours: "tell Rohan I miss him" is better said in their own voice than sent as a task.
  let kept = false;
  plan.steps = await Promise.all(plan.steps.map(async (s) => {
    if (s.action !== 'ask_favour' || !s.person || (await meaningOf(sarvam, s.text!))?.kind !== 'message') return s;
    kept = true; return { action: 'record_voice' as const, person: s.person, instead: true };
  }));
  if (kept) { Object.assign(plan, { text: undefined }, plan.steps[0]); }
  const audio = !kept && (plan.steps.length > 1 || SPOKEN.includes(plan.action)) && plan.reply ? await sarvam.speak(plan.reply, toBcp47(user.preferred_language), ...catVoice(user.preferred_language)).catch(() => null) : null; // the words are on screen either way
  return { ...plan, heard: text, audio };
});
