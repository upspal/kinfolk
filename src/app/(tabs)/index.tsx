import { useQueryClient } from '@tanstack/react-query';
import { router, useFocusEffect } from 'expo-router';
import { useCallback, useEffect, useRef, useState } from 'react';
import * as Clipboard from 'expo-clipboard';
import { Platform, Pressable, Share, useWindowDimensions, View, type ScrollViewInstance } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { api } from '@/lib/api';
import { useSound } from '@/lib/audio';
import { glide } from '@/lib/glide';
import { useT } from '@/lib/i18n';
import { speechLocale } from '@/lib/languages';
import { useActivity, useFamily, useItems, useNotices, useQuests, useRituals, useVoices, useMe } from '@/lib/session';
import { ownTab, supabase } from '@/lib/supabase';
import { endTour, STOPS, tourSeen } from '@/lib/tour';
import type { Quest, Relationship } from '@/lib/types';
import { useTheme } from '@/theme';
import { Bar, Btn, CatBtn, Failed, IconBtn, Loading, Panel, Screen, Section, Txt, useAction, useToast } from '@/ui';
import { ActivityRow, QuestCard, VoiceRow } from '@/ui/bits';
import { Dim, Tour } from '@/ui/Tour';
import { Icon } from '@/world/Pixel';
import { warmthWord } from '@/world/scene';
import { WorldView } from '@/world/WorldView';

// On the web, invitations point at whatever address the app is running on.
const webAddress = process.env.EXPO_PUBLIC_WEB_URL || (Platform.OS === 'web' && typeof location !== 'undefined' ? location.origin : 'kinfolk:/');

export function Invite({ code }: { code: string }) {
  const { t } = useT(), { c, mode } = useTheme(), toast = useToast(), pretty = `${code.slice(0, 4)}-${code.slice(4)}`;
  return (
    <Panel fill={c.soft}>
      <Txt role="header" display size="lg">{t('One more pair of footprints')}</Txt>
      <Txt size="sm">{t('Share this code. Your garden starts growing when they arrive.')}</Txt>
      <Txt display size="hero" center style={{ letterSpacing: 3, marginVertical: 8 }}>{pretty}</Txt>
      <View style={{ flexDirection: mode === 'comfort' ? 'column' : 'row', gap: 8 }}>
        <Btn style={mode === 'comfort' ? null : { flex: 1 }} icon="letter" label={t('Share invitation')} onPress={() => Share.share({ message: `Join our little world on Kinfolk. Our code: ${pretty}\n${webAddress}/join/${code}` }).catch(() => Clipboard.setStringAsync(pretty).then(() => toast(t('Copied'))))} />
        <Btn style={mode === 'comfort' ? null : { flex: 1 }} kind="plain" label={t('Copy code')} onPress={() => Clipboard.setStringAsync(pretty).then(() => toast(t('Copied')))} />
      </View>
    </Panel>
  );
}

function WarmthStrip({ rel }: { rel: Relationship }) {
  const t = useTheme(), { t: tr, say } = useT();
  return (
    <Pressable accessibilityRole="button" accessibilityLabel={`${tr('Warmth')} ${rel.warmth_score}, ${say(warmthWord(rel.warmth_score)[0])}. ${rel.current_streak} ${tr('days together')}`} onPress={() => router.push('/warmth')}>
      <Panel>
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: 10, marginBottom: 8 }}>
          <Icon name="heart" size={t.icon * 1.5} accent="#F0507F" />
          <View style={{ flexGrow: 1, minWidth: t.mode === 'comfort' ? '75%' : undefined }}><Txt display size="lg">{say(warmthWord(rel.warmth_score)[0])}</Txt><Txt size="xs" color={t.c.muted}>{tr('Warmth')} {rel.warmth_score}/100</Txt></View>
          <Icon name="flame" size={t.icon * 1.5} accent={t.c.marigold} />
          <View><Txt display size="lg">{rel.current_streak}</Txt><Txt size="xs" color={t.c.muted}>{tr('days together')}</Txt></View>
        </View>
        <Bar value={rel.warmth_score} max={100} color="#F0507F" />
      </Panel>
    </Pressable>
  );
}

export default function Home() {
  const t = useTheme(), { t: tr, say } = useT(), f = useFamily(), inset = useSafeAreaInsets();
  const quests = useQuests(), notices = useNotices(), activity = useActivity(), items = useItems(), voices = useVoices(), rituals = useRituals();
  const width = Math.min(useWindowDimensions().width, 560), comfort = t.mode === 'comfort';
  // A message stays here while you listen to it, and moves on once you leave Home.
  const [opened, setOpened] = useState(() => new Set<string>());
  useFocusEffect(useCallback(() => () => setOpened(new Set()), []));
  // The cat greets each family once. In a demo it greets only the visitor, not the second phone.
  const family = f.family?.id, guest = Boolean(f.partner && !ownTab && (!f.family?.is_demo || f.family.created_by === f.me.id)), [step, setStep] = useState<number>();
  useFocusEffect(useCallback(() => {
    let here = true;
    if (family && guest) tourSeen(family).then((seen) => { if (here) setStep((s) => (seen ? undefined : s ?? 0)); });
    return () => { here = false; };
  }, [family, guest]));
  const touring = guest && step !== undefined, spot = touring ? STOPS[step].to : undefined;
  const tour = (n: number) => { if (n < STOPS.length) setStep(n); else { setStep(undefined); endTour(family!); } };
  // Bring the button she is talking about clear of her.
  const scroller = useRef<ScrollViewInstance>(null), row = useRef(0), spots = useRef<Record<string, number>>({});
  useEffect(() => touring ? glide(scroller, spot ? Math.max(0, row.current + (spots.current[spot] ?? 0) - 150) : 0) : undefined, [touring, spot]);
  if (f.isError && !f.family) return <Screen><Failed retry={f.refetch} /></Screen>;
  if (!f.family) return <Loading />;
  const { me, partner, rel } = f, name = partner?.display_name ?? '';
  const mine = (quests.data ?? []).filter((q) => (q.assigned_to === me.id && ['pending', 'accepted', 'in_progress'].includes(q.status) && !(q.postponed_until && Date.parse(q.postponed_until) > Date.now())) || (q.created_by === me.id && q.status === 'completed' && q.requires_confirmation));
  const fresh = (voices.data ?? []).filter((v) => v.receiver_id === me.id && (!v.heard_at || opened.has(v.id)));
  for (const v of fresh.slice(0, 2)) opened.add(v.id);
  const ritual = (rituals.data ?? []).find((r) => !r.answers.some((a) => a.user_id === me.id));
  const unread = (notices.data ?? []).filter((n) => !n.is_read).length;
  const actions = [
    { icon: 'phone', label: comfort ? tr('Call {name}', { name }) : tr('Call'), to: '/call', tint: t.c.mint }, { icon: 'mic', label: comfort ? tr('Talk to {name}', { name }) : tr('Voice'), to: '/voice?auto=1', tint: t.c.pink },
    { icon: 'scroll', label: comfort ? tr('Ask for something') : tr('New quest'), to: '/quest/new', tint: t.c.apricot }, { icon: 'camera', label: comfort ? tr('Share a memory') : tr('Memory'), to: '/memories?add=1', tint: t.c.blue },
  ];
  const quick = partner ? (
        <View onLayout={(e) => { row.current = e.nativeEvent.layout.y; }} style={{ zIndex: spot ? 2 : 0, flexDirection: comfort ? 'column' : 'row', gap: comfort ? 12 : 8 }}>
          {actions.map((a) => (
            <Pressable key={a.to} onLayout={(e) => { spots.current[a.to] = e.nativeEvent.layout.y; }} accessibilityRole="button" accessibilityLabel={a.label} onPress={() => { if (a.to === spot) tour(step! + 1); router.push(a.to as never); }} style={({ pressed }) => ({ flex: comfort ? undefined : 1, transform: [{ translateY: pressed ? 2 : a.to === spot ? -6 : 0 }], opacity: spot && a.to !== spot ? 0.45 : 1 })}>
              <Panel pad={false} fill={a.tint} edge={a.to === spot ? t.c.hibiscus : undefined} style={{ flexGrow: 1 }}>
                <View style={comfort ? { flexDirection: 'row', alignItems: 'center', gap: 18, minHeight: 84, paddingHorizontal: 20 } : { alignItems: 'center', paddingVertical: 12, gap: 5 }}>
                  <Icon name={a.icon} size={comfort ? 44 : 33} accent={t.c.paper} /><Txt bold size={comfort ? 'lg' : 'xs'} center={!comfort} style={comfort ? { flex: 1 } : null} lines={2}>{a.label}</Txt>
                </View>
              </Panel>
            </Pressable>
          ))}
        </View>
      ) : null;
  const waiting = <>
      {fresh.slice(0, 2).map((v) => <VoiceRow key={v.id} v={v} />)}
      {partner ? <Section title={tr('Waiting for you')} /> : null}
      {partner && !mine.length ? <Txt color={t.c.muted}>{tr('All clear. Enjoy the garden.')}</Txt> : null}
      {mine.slice(0, 3).map((q) => comfort && q.assigned_to === me.id ? <EasyQuest key={q.id} q={q} /> : <QuestCard key={q.id} q={q} />)}
  </>;
  return (<View style={{ flex: 1 }}>
    <Screen edges={[]} scroller={scroller} refresh={async () => { await Promise.all([f.refetch(), quests.refetch(), activity.refetch(), voices.refetch(), notices.refetch(), rituals.refetch()]); }}>
      <View style={{ marginHorizontal: -t.pad, marginTop: -t.pad }}>
        <WorldView width={width} warmth={rel?.warmth_score ?? 30} people={[me, ...f.others]} items={items.data ?? []} still={comfort} crop={comfort ? 22 : 0} />
        <View style={{ position: 'absolute', top: inset.top + 8, left: 12, right: 8, flexDirection: 'row', justifyContent: 'space-between', alignItems: 'flex-start' }}>
          <View style={{ backgroundColor: t.c.glass, paddingHorizontal: 10, paddingVertical: 3, flexShrink: 1, borderRadius: t.radius / 2 }}><Txt role="header" display size="md" lines={1}>{f.family.name}</Txt></View>
          <View style={{ backgroundColor: t.c.glass, borderRadius: t.radius, flexDirection: 'row' }}><CatBtn /><IconBtn icon="bell" label={tr('Notifications')} badge={unread} onPress={() => router.push('/notifications')} /></View>
        </View>
      </View>
      {f.family.is_demo && !touring ? <DemoNote /> : null}
      {rel ? <WarmthStrip rel={rel} /> : <Invite code={f.family.invite_code} />}
      {comfort && !touring ? <>{waiting}{quick}</> : <>{quick}{waiting}</>}
      {partner && ritual ? <RitualTeaser title={say(ritual.title)} freq={ritual.frequency} /> : null}
      {activity.data?.length ? <>
        <Section title={tr('Lately')} right={<Btn kind="quiet" label={tr('See all')} onPress={() => router.push('/history')} />} />
        <View style={{ gap: 12 }}>{activity.data.slice(0, 3).map((a) => <ActivityRow key={a.id} a={a} />)}</View>
      </> : null}
      {touring ? <View style={{ height: 240 }} /> : null}
      <Dim on={touring} />
    </Screen>
    {touring ? <Tour step={step} name={name} recorded={f.family.is_demo} go={tour} end={() => tour(STOPS.length)} /> : null}
  </View>);
}
/** Comfort Mode: hear it, accept it, finish it, without leaving the home screen. */
function EasyQuest({ q }: { q: Quest }) {
  const { t, locale } = useT(), { nameOf } = useFamily(), qc = useQueryClient(), { busy, run } = useAction(), s = useSound(`easy-${q.id}`), isNew = q.status === 'pending';
  return (
    <View style={{ gap: 8 }}>
      <QuestCard q={q} />
      <View style={{ flexDirection: 'row', gap: 8 }}>
        <Btn style={{ flex: 1 }} kind="plain" icon={s.state === 'playing' ? 'stop' : 'speaker'} busy={s.state === 'loading'} label={t(s.state === 'playing' ? 'Stop' : 'Listen')} onPress={() => s.read('quest', q.id, [q.title, q.description].filter(Boolean).join('. '), speechLocale(q.title, locale))} />
        <Btn style={{ flex: 1.4 }} icon="check" busy={busy === 'go'} label={t(isNew ? 'I will do it' : 'Mark as done')} onPress={() => run('go', async () => {
          if (isNew) { await api.accept(q.id); await qc.invalidateQueries({ queryKey: ['quests'] }); return; }
          const r = await api.complete(q.id); qc.invalidateQueries();
          router.push({ pathname: '/celebrate', params: { r: JSON.stringify(r), title: q.title, icon: 'scroll', who: nameOf(q.created_by) } });
        })} />
      </View>
    </View>
  );
}
function DemoNote() {
  const t = useTheme(), { t: tr } = useT(), { me, family } = useFamily(), { lang, swapDemo } = useMe(), { busy, run } = useAction(), kabir = family?.created_by === me.id;
  // A visitor may not read Maa's language, so the way back is in English too.
  const both = (s: string) => lang === 'en' ? s : `${tr(s)} (${s})`;
  return (
    <Panel fill={t.c.soft}>
      <Txt size="sm">{tr(kabir ? 'You are Kabir, in a demo garden. Send Maa something, then switch to see it on her side.' : 'You are Maa now. Whatever you do here, Kabir will see.')}</Txt>
      <Btn kind="plain" style={{ marginTop: 10 }} label={both(kabir ? 'Switch to Maa' : 'Switch to Kabir')} busy={busy === 'view'} onPress={() => run('view', swapDemo)} />
      <Btn kind="quiet" label={both('Leave the demo and sign in')} busy={busy === 'exit'} onPress={() => run('exit', async () => { await supabase.auth.signOut(); })} />
    </Panel>
  );
}
function RitualTeaser({ title, freq }: { title: string; freq: 'daily' | 'weekly' }) {
  const t = useTheme(), { t: tr } = useT();
  return (
    <Pressable accessibilityRole="button" onPress={() => router.push('/together')}>
      <Panel fill={t.c.soft}><View style={{ flexDirection: 'row', alignItems: 'center', gap: 12 }}><Icon name="sun" size={33} /><View style={{ flex: 1 }}><Txt size="xs" bold color={t.c.muted}>{tr(freq === 'daily' ? 'Today' : 'This week')}</Txt><Txt bold>{title}</Txt></View></View></Panel>
    </Pressable>
  );
}
