import { File } from 'expo-file-system';
import { Platform } from 'react-native';
import { supabase } from './supabase';
import type { CatPlan, ChatPrompt, Meaning, Draft, Family, LiveCall, Quest, Reward } from './types';

/** `code` is a key in the translations, so every failure has a human sentence. */
export class AppError extends Error { code: string; constructor(code: string) { super(code); this.code = code; } }

const KNOWN = ['invite_not_found', 'family_full', 'invalid_status', 'not_allowed', 'due_in_past', 'locked_item', 'ritual_not_current', 'response_required', 'not_family_member', 'invalid_media'];
function fail(e: { message?: string; status?: number }): never {
  const m = e.message ?? '';
  if (/fetch|network/i.test(m)) throw new AppError('offline');
  throw new AppError(KNOWN.find((k) => m.includes(k)) ?? 'generic');
}
async function rpc<T>(name: string, args: object = {}): Promise<T> {
  const { data, error } = await supabase.rpc(name, args);
  if (error) fail(error);
  return data as T;
}
export async function rows<T>(q: PromiseLike<{ data: unknown; error: any }>): Promise<T> {
  const { data, error } = await q;
  if (error) fail(error);
  return data as T;
}
async function fn<T>(name: string, body: object): Promise<T> {
  const { data, error } = await supabase.functions.invoke(name, { body });
  if (!error) return data as T;
  const res = (error as { context?: unknown }).context;
  if (error.name === 'FunctionsFetchError') throw new AppError('offline');
  const code = res instanceof Response ? (await res.json().catch(() => null))?.error : null;
  throw new AppError(['ai_not_configured', 'ai_unavailable', 'ai_busy', 'nothing_heard', 'nothing_read', 'daily_ai_limit', 'call_limit', 'call_ended'].includes(code) ? code : 'ai_unavailable');
}

const MIME: Record<string, string> = { jpg: 'image/jpeg', jpeg: 'image/jpeg', png: 'image/png', webp: 'image/webp', heic: 'image/heic', m4a: 'audio/mp4', mp4: 'audio/mp4', webm: 'audio/webm', wav: 'audio/wav', ogg: 'audio/ogg' };
/** Uploads a local file into the family's private bucket and returns its path. */
export async function upload(uri: string, family: string, user: string, fallbackExt: string): Promise<string> {
  let ext = fallbackExt, body: ArrayBuffer;
  if (Platform.OS === 'web') {
    const blob = await (await fetch(uri)).blob();
    ext = Object.keys(MIME).find((k) => k !== 'mp4' && MIME[k] === blob.type.split(';')[0]) ?? fallbackExt;
    body = await blob.arrayBuffer();
  } else {
    const found = uri.split('?')[0].split('.').pop()?.toLowerCase();
    if (found && MIME[found]) ext = found;
    body = await new File(uri).arrayBuffer();
  }
  if (body.byteLength > 10 * 1024 * 1024) throw new AppError('file_too_big');
  const path = `${family}/${user}/${Date.now()}-${Math.random().toString(36).slice(2, 10)}.${ext}`;
  const { error } = await supabase.storage.from('family-media').upload(path, body, { contentType: MIME[ext] });
  if (error) throw new AppError(/fetch|network/i.test(error.message) ? 'offline' : 'upload_failed');
  return path;
}
/** A recording as text, to send straight to a function without storing it. */
export async function toDataUrl(uri: string): Promise<string> {
  if (Platform.OS !== 'web') return `data:audio/mp4;base64,${await new File(uri).base64()}`;
  const blob = await (await fetch(uri)).blob();
  const url = await new Promise<string>((ok, no) => { const r = new FileReader(); r.onload = () => ok(r.result as string); r.onerror = () => no(new AppError('generic')); r.readAsDataURL(blob); });
  return url.replace(/^data:([^;,]+)[^,]*,/, 'data:$1;base64,');
}
export async function signedUrl(path: string) {
  const { data, error } = await supabase.storage.from('family-media').createSignedUrl(path, 3600);
  if (error) throw new AppError('generic');
  return data.signedUrl;
}

/** The default message for functions is about voice; these two are not. */
const plain = () => { throw new AppError('generic'); };
/** A clearer sentence than the default one, unless the reason is something everyone should hear. */
const instead = (code: string) => (e: unknown) => { throw e instanceof AppError && ['daily_ai_limit', 'nothing_heard'].includes(e.code) ? e : new AppError(code); };

export type NewQuest = {
  family: string; assignedTo: string; title: string; description?: string; category: string; difficulty: string; due?: string | null; location?: string;
  objectives?: string[]; confirm?: boolean; recurrence?: string; attachment?: string | null; source?: 'manual' | 'voice';
};
export const api = {
  createFamily: (name: string) => rpc<Family>('create_family', { p_name: name, p_timezone: Intl.DateTimeFormat().resolvedOptions().timeZone }),
  joinFamily: (code: string) => rpc<Family>('join_family', { p_code: code }),
  switchFamily: (id: string) => rpc('switch_family', { p_family: id }),
  rotateInvite: (id: string) => rpc<string>('rotate_invite_code', { p_family: id }),
  refresh: (family: string) => rpc('refresh_family', { p_family: family }),
  setAvatar: (avatar: string, accessory: string | null) => rpc('update_avatar', { p_avatar: avatar, p_accessory: accessory }),
  toggleItem: (family: string, item: string) => rpc<boolean>('toggle_world_item', { p_family: family, p_item: item }),
  createQuest: (q: NewQuest) => rpc<Quest>('create_quest', {
    p_family: q.family, p_assigned_to: q.assignedTo, p_title: q.title, p_description: q.description ?? null, p_category: q.category, p_difficulty: q.difficulty,
    p_due_date: q.due ?? null, p_location: q.location ?? null, p_objectives: q.objectives ?? [], p_requires_confirmation: q.confirm ?? false,
    p_recurrence: q.recurrence ?? 'none', p_attachment: q.attachment ?? null, p_source: q.source ?? 'manual',
  }),
  accept: (id: string) => rpc<Quest>('accept_quest', { p_quest: id }),
  postpone: (id: string, until: Date) => rpc<Quest>('postpone_quest', { p_quest: id, p_until: until.toISOString() }),
  setObjective: (id: string, done: boolean) => rpc('set_objective', { p_objective: id, p_done: done }),
  complete: (id: string, note?: string, proof?: string | null) => rpc<Reward>('complete_quest', { p_quest: id, p_note: note ?? null, p_proof: proof ?? null }),
  verify: (id: string, approve: boolean) => rpc<Reward>('verify_quest', { p_quest: id, p_approve: approve }),
  cancel: (id: string) => rpc('cancel_quest', { p_quest: id }),
  logCall: (family: string, withId: string) => rpc<Reward>('log_call', { p_family: family, p_with: withId }),
  sendVoice: (family: string, to: string, path: string, seconds: number) => rpc<Reward>('send_voice_message', { p_family: family, p_receiver: to, p_audio: path, p_duration: Math.max(0.1, Math.round(seconds * 10) / 10) }),
  heard: (id: string) => rpc('mark_voice_heard', { p_message: id }),
  shareMemory: (family: string, path: string | null, caption: string) => rpc<Reward>('share_memory', { p_family: family, p_media: path, p_caption: caption }),
  completeRitual: (id: string, a: { text?: string; memory?: string; voice?: string }) => rpc<Reward>('complete_ritual', { p_ritual: id, p_text: a.text ?? null, p_memory: a.memory ?? null, p_voice: a.voice ?? null }),
  markRead: (ids?: string[]) => rpc('mark_notifications_read', { p_ids: ids ?? null }),
  registerPush: (token: string) => rpc('register_push_token', { p_token: token }),
  unregisterPush: (token: string) => rpc('unregister_push_token', { p_token: token }),
  voiceToQuest: (family: string, input: { audio_path?: string; image_path?: string; text?: string }) => fn<{ transcript: string; draft: Draft; understood: boolean; meaning?: Meaning | null }>('voice-to-quest', { family_id: family, ...input }),
  /** What someone just said, tidied up. The recording is not kept. */
  dictate: async (family: string, path: string) => (await fn<{ transcript: string }>('voice-to-quest', { family_id: family, audio_path: path, words_only: true })).transcript,
  ownVoice: (id: string) => fn<{ audio: string; mime: string }>('own-voice', { message_id: id }).catch(instead('own_voice')),
  searchMemories: async (family: string, query: string) => (await fn<{ ids: string[] }>('search-memories', { family_id: family, query }).catch(instead('search'))).ids,
  processVoice: (id: string) => fn('process-voice', { message_id: id }),
  readAloud: (kind: string, id: string) => fn<{ text: string; audio: string; mime: string }>('read-aloud', { kind, id }),
  startCall: (family: string, withId: string) => rpc<string>('start_live_call', { p_family: family, p_with: withId }),
  ringing: async () => (await rpc<LiveCall[]>('ringing_call'))[0] ?? null,
  answerCall: (id: string) => rpc<boolean>('answer_live_call', { p_call: id }),
  endCall: (id: string) => rpc<Reward>('end_live_call', { p_call: id }),
  // Next to the database (Ireland). Each sentence visits it several times, and by default this runs near the caller: in live checks that took twice as long.
  sayOnCall: (id: string, sound: string) => fn<{ heard: boolean }>('live-call?forceFunctionRegion=eu-west-1', { call_id: id, sound }),
  callPrompts: async (id: string) => (await fn<{ prompts: ChatPrompt[] }>('live-call', { call_id: id, prompts: true })).prompts,
  askCat: (family: string, input: { sound?: string; text?: string }) => fn<CatPlan>('helper?forceFunctionRegion=eu-west-1', { family_id: family, ...input }),
  removeMember: (family: string, user: string) => rpc<boolean>('remove_member', { p_family: family, p_user: user }),
  leaveFamily: (family: string) => fn('goodbye', { family_id: family }).catch(plain),
  deleteAccount: () => fn('goodbye', { account: true }).catch(plain),
  swapDemo: () => fn<{ key: string }>('demo', { swap: true }).catch(plain),
  /** Asks nothing and changes nothing; it only gets the function out of bed. */
  wakeDemo: () => { fetch(`${process.env.EXPO_PUBLIC_SUPABASE_URL}/functions/v1/demo`, { method: 'OPTIONS' }).catch(() => {}); },
  startDemo: (lang: string) => fn<{ family?: string }>('demo', { lang }).catch(plain),
  translate: (kind: string, id: string, titleOnly = false) => fn<{ text: string }>('read-aloud', { kind, id, audio: false, translate: true, title_only: titleOnly }),
};
