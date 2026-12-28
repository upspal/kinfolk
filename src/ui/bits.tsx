import AsyncStorage from '@react-native-async-storage/async-storage';
import { useQuery } from '@tanstack/react-query';
import { Image } from 'expo-image';
import * as ImagePicker from 'expo-image-picker';
import { router } from 'expo-router';
import { useEffect } from 'react';
import { Platform, Pressable, View } from 'react-native';
import { api, AppError, signedUrl } from '@/lib/api';
import { recording, useSound } from '@/lib/audio';
import type { Kept } from '@/lib/flowers';
import { ago, useT, when, type T } from '@/lib/i18n';
import { speechLocale } from '@/lib/languages';
import { useFamily } from '@/lib/session';
import type { Activity, Quest, Reward, VoiceMessage } from '@/lib/types';
import { useTheme } from '@/theme';
import { Avatar, Icon } from '@/world/Pixel';
import { Bar, Btn, Chip, Panel, Txt, useAction } from '.';

export const CATEGORY = {
  errand: { icon: 'basket', label: 'Errand', tint: 'apricot' as const }, care: { icon: 'heart', label: 'Family care', tint: 'pink' as const }, together: { icon: 'together', label: 'Together', tint: 'mint' as const },
  surprise: { icon: 'gift', label: 'Surprise', tint: 'lilac' as const }, custom: { icon: 'star', label: 'Custom', tint: 'blue' as const },
} as const;
export const DIFFICULTY = { easy: 'Easy', medium: 'Medium', hard: 'Hard' } as const;
export const questState = (q: Quest): string =>
  q.status === 'completed' && q.requires_confirmation ? 'Waiting for a yes' : q.status === 'pending' && q.postponed_until && Date.parse(q.postponed_until) > Date.now() ? 'Later'
    : { pending: 'New', accepted: 'Accepted', in_progress: 'In progress', completed: 'Finished', verified: 'Confirmed', cancelled: 'Cancelled', expired: 'Still welcome' }[q.status];
export const isOpen = (q: Quest) => ['pending', 'accepted', 'in_progress', 'expired'].includes(q.status) || (q.status === 'completed' && q.requires_confirmation);

export function celebrate(r: Reward, title: string, extra: { icon?: string; who?: string; quest?: string } = {}) {
  router.replace({ pathname: '/celebrate', params: { r: JSON.stringify(r), title, ...extra } });
}

// The demo's own quest, so opening a demo does not cost a translation.
const KNOWN: Record<string, string> = { 'कल शाम मेरी दवाइयाँ ले आना': 'Bring my medicines tomorrow evening', 'फ़ोन पर वीडियो कॉल करना सिखा देना': 'Teach me to make a video call' };
/** A quest written in another language, in the reader's own. Translated once per phone, then remembered. */
export function useOwnWords(q: Quest | undefined, on: boolean) {
  const { lang } = useT(), { members } = useFamily(), writer = members.find((m) => m.id === q?.created_by)?.preferred_language;
  // The letters give the language away; Hindi and Marathi share theirs, so there the writer decides.
  const seen = speechLocale(q?.title ?? '', 'en-IN').slice(0, 2), from = seen === 'hi' && writer === 'mr' ? 'mr' : seen, known = lang === 'en' && q ? KNOWN[q.title] : undefined, key = `kinfolk.words.${q?.id}.${lang}.${q?.title}`;
  const { data } = useQuery({
    queryKey: ['words', q?.id, lang, q?.title], enabled: on && Boolean(q) && !known && from !== lang, staleTime: Infinity, retry: false,
    queryFn: async () => {
      const had = await AsyncStorage.getItem(key).catch(() => null);
      if (had) return had;
      const { text } = await api.translate('quest', q!.id, true);
      AsyncStorage.setItem(key, text).catch(() => {});
      return text;
    },
  });
  return known ?? data;
}

export function QuestCard({ q }: { q: Quest }) {
  const t = useTheme(), { t: tr, locale } = useT(), { me, nameOf } = useFamily(), c = CATEGORY[q.category], mineToRead = useOwnWords(q, q.assigned_to === me.id && isOpen(q));
  const steps = q.quest_objectives ?? [], done = steps.filter((s) => s.is_completed).length, mine = q.assigned_to === me.id;
  const due = q.due_date && isOpen(q) && q.status !== 'expired' ? when(q.due_date, tr, locale) : null;
  const soon = due && Date.parse(q.due_date!) - Date.now() < 6 * 3600e3;
  return (
    <Pressable accessibilityRole="button" accessibilityLabel={`${q.title}. ${tr(questState(q))}. ${mine ? tr('From {name}', { name: nameOf(q.created_by) }) : tr('For {name}', { name: nameOf(q.assigned_to) })}`} onPress={() => router.push(`/quest/${q.id}`)}
      style={({ pressed }) => ({ transform: [{ translateY: pressed ? 2 : 0 }] })}>
      <Panel pad={false}>
        <View style={{ flexDirection: 'row' }}>
          <View style={{ width: t.mode === 'comfort' ? 76 : 62, backgroundColor: t.c[c.tint], alignItems: 'center', justifyContent: 'center', borderRightWidth: t.border, borderColor: t.c.line }}><Icon name={c.icon} size={t.mode === 'comfort' ? 44 : 33} accent={t.c.paper} /></View>
          <View style={{ flex: 1, padding: t.mode === 'comfort' ? 16 : 11, gap: 5 }}>
            <View style={{ flexDirection: 'row', justifyContent: 'space-between', gap: 8 }}>
              <Txt size="xs" bold color={t.c.muted}>{mine ? tr('From {name}', { name: nameOf(q.created_by) }) : tr('For {name}', { name: nameOf(q.assigned_to) })}</Txt>
              <Txt size="xs" bold color={q.status === 'pending' && mine ? t.c.fresh : t.c.primary}>{tr(questState(q))}</Txt>
            </View>
            <Txt bold size="md" lines={2}>{mineToRead ?? q.title}</Txt>
            {mineToRead ? <Txt size="xs" lines={1} color={t.c.muted}>{q.title}</Txt> : null}
            {steps.length > 0 && isOpen(q) ? <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}><View style={{ flex: 1 }}><Bar value={done} max={steps.length} color={t.c.primary} height={10} /></View><Txt size="xs" bold>{done}/{steps.length}</Txt></View> : null}
            <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 6 }}>
              <Chip icon="star" text={`${q.xp_reward} XP`} /><Chip icon="heart" accent="#F0507F" text={`+${q.warmth_reward}`} />
              {due ? <Chip icon="clock" text={due} fill={soon ? t.c.soon : undefined} /> : null}
              {q.recurrence !== 'none' ? <Chip icon="repeat" text={tr(q.recurrence === 'weekly' ? 'Every week' : 'Every month')} /> : null}
            </View>
          </View>
        </View>
      </Panel>
    </Pressable>
  );
}

const STORY: Record<string, [string, string]> = {
  quest_completed: ['scroll', '{name} finished "{x}"'], call: ['phone', '{name} called {x}'], voice_message: ['mic', '{name} left {x} a voice message'],
  memory: ['camera', '{name} shared a memory'], ritual: ['sun', '{name} answered "{x}"'], family_joined: ['home', '{name} moved in'],
};
export const story = (a: Activity, name: string, t: T, say: (s: string) => string) => t(STORY[a.type]?.[1] ?? '{name}', { name, x: a.type === 'ritual' ? say(a.detail) : a.detail });
export function ActivityRow({ a }: { a: Activity }) {
  const t = useTheme(), { t: tr, locale, say } = useT(), { members } = useFamily(), who = members.find((m) => m.id === a.actor_id);
  return (
    <View style={{ flexDirection: 'row', gap: 12, alignItems: 'center' }}>
      <View style={{ width: 44, alignItems: 'center' }}><Avatar avatar={who?.avatar_key ?? 'leaf'} accessory={who?.accessory_key} scale={2.4} /></View>
      <View style={{ flex: 1 }}>
        <Txt size="sm" bold>{story(a, who?.display_name ?? '', tr, say)}</Txt>
        <Txt size="xs" color={t.c.muted}>{ago(a.created_at, tr, locale)}{a.type === 'memory' && a.detail ? `  "${a.detail}"` : ''}</Txt>
      </View>
      {a.warmth ? <Chip icon="heart" accent="#F0507F" text={`+${a.warmth}`} fill="transparent" /> : null}
    </View>
  );
}

/** A line kept from a call, in both languages when there were two. */
export function KeptLine({ l }: { l: Kept }) {
  const t = useTheme(), { t: tr } = useT();
  return <View style={{ gap: 4 }}>
    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}><Icon name="phone" size={22} /><Txt size="xs" bold color={t.c.muted}>{tr('Kept from a call')}</Txt></View>
    <Txt size="lg" bold>{`“${l.text}”`}</Txt>{l.other ? <Txt size="sm" color={t.c.muted}>{`“${l.other}”`}</Txt> : null}<Txt size="sm">{l.who}</Txt>
    {l.other ? <Txt size="xs" bold color={t.c.primary}>{tr('Heard by {a}, put into both languages by {b}', { a: 'Sarvam Saaras', b: 'Sarvam Translate' })}</Txt> : null}
  </View>;
}

// Made once per visit, so listening again is instant and free. A failed try is forgotten.
const made = new Map<string, Promise<string>>();
/** The demo's note is always the same, so its translation was made once, with Voice Cloning, and ships with the app (scripts/demo-voices.mts). */
const isDemoNote = (v: VoiceMessage) => v.audio_url.endsWith('/hello.mp3') && v.translated_text === 'Rohan, I missed you a lot today. Did you eat?';
/** The demo's older notes are computer voices, recorded once (scripts/demo-voices.mts). Real recordings have random names, so they never match. */
const SHIPPED: Record<string, string> = { isha: 'isha-en', papa: 'papa-hi', sweater: 'maa-sweater-hi' };
const shipped = (v: VoiceMessage) => (Platform.OS === 'web' ? SHIPPED[/\/(\w+)\.mp3$/.exec(v.audio_url)?.[1] ?? ''] : undefined);
function ownVoice(v: VoiceMessage) {
  if (Platform.OS === 'web' && isDemoNote(v)) return Promise.resolve(recording('maa-en'));
  if (shipped(v) === 'maa-sweater-hi') return Promise.resolve(recording('maa-sweater-en'));
  const had = made.get(v.id);
  if (had) return had;
  const sound = api.ownVoice(v.id).then((r) => `data:${r.mime};base64,${r.audio}`);
  sound.catch(() => made.delete(v.id));
  if (made.size >= 20) made.clear();
  made.set(v.id, sound);
  return sound;
}
/** `ahead`: get the translation in their voice ready before it is asked for, for a new note someone is about to hear. */
export function VoiceRow({ v, ahead }: { v: VoiceMessage; ahead?: boolean }) {
  const t = useTheme(), { t: tr, locale } = useT(), { me, nameOf, members } = useFamily(), s = useSound(v.id), own = useSound(`own-${v.id}`), { run } = useAction();
  const mine = v.sender_id === me.id, fresh = !mine && !v.heard_at, inOwnVoice = Boolean(v.translated_text && !mine && members.find((m) => m.id === v.sender_id)?.voice_clone);
  useEffect(() => { if (ahead && fresh && inOwnVoice) ownVoice(v).catch(() => {}); }, [ahead, fresh, inOwnVoice, v.id]); // eslint-disable-line react-hooks/exhaustive-deps
  return (
    <Panel fill={fresh ? t.c.soft : t.c.card}>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12 }}>
        <View style={{ flex: 1 }}>
          <Txt bold>{mine ? tr('For {name}', { name: nameOf(v.receiver_id) }) : nameOf(v.sender_id)}</Txt>
          <Txt size="xs" color={t.c.muted}>{Math.max(1, Math.round(v.duration_seconds))}s, {ago(v.created_at, tr, locale)}{mine && v.heard_at ? `, ${tr('Heard')}` : ''}</Txt>
        </View>
        <Btn kind={fresh ? 'primary' : 'plain'} icon={s.state === 'playing' ? 'stop' : 'play'} busy={s.state === 'loading'} label={tr(s.state === 'playing' ? 'Stop' : 'Listen')}
          onPress={() => run('play', async () => { await (shipped(v) ? s.playMade(async () => recording(shipped(v)!)) : s.playFile(v.audio_url)); if (fresh) await api.heard(v.id); })} />
      </View>
      {v.translated_text && !mine ? <Txt size="sm" style={{ marginTop: 8 }}>{v.translated_text}</Txt> : null}
      {v.transcription ? <Txt size="sm" color={v.translated_text && !mine ? t.c.muted : t.c.ink} style={{ marginTop: 4 }}>{v.transcription}</Txt> : null}
      {inOwnVoice ? <View style={{ marginTop: 10, gap: 4 }}>
        <Btn kind="plain" icon={own.state === 'playing' ? 'stop' : 'speaker'} busy={own.state === 'loading'} label={own.state === 'playing' ? tr('Stop') : tr("Hear it in {name}'s voice", { name: nameOf(v.sender_id) })}
          onPress={() => run('own', async () => { await own.playMade(() => ownVoice(v)); if (fresh) await api.heard(v.id); })} />
        <Txt size="xs" color={t.c.muted}>{tr('A translation spoken by AI. {name} allowed it.', { name: nameOf(v.sender_id) })}</Txt>
      </View> : null}
    </Panel>
  );
}

export function Photo({ path, height = 260, label }: { path: string; height?: number; label?: string }) {
  const t = useTheme();
  const { data } = useQuery({ queryKey: ['file', path], staleTime: 50 * 60e3, queryFn: () => signedUrl(path) });
  return <View style={{ height, backgroundColor: t.c.sunk }}>{data ? <Image source={{ uri: data, cacheKey: path }} accessibilityLabel={label} style={{ flex: 1 }} contentFit="cover" transition={150} /> : null}</View>;
}
export async function pickPhoto(from: 'library' | 'camera'): Promise<string | null> {
  if (from === 'camera' && !(await ImagePicker.requestCameraPermissionsAsync()).granted) throw new AppError('generic');
  const o: ImagePicker.ImagePickerOptions = { mediaTypes: ['images'], quality: 0.6, exif: false };
  const r = from === 'camera' ? await ImagePicker.launchCameraAsync(o) : await ImagePicker.launchImageLibraryAsync(o);
  return r.canceled ? null : r.assets[0].uri;
}
