import { useQueryClient } from '@tanstack/react-query';
import { router, useFocusEffect } from 'expo-router';
import { useCallback, useEffect, useRef, useState } from 'react';
import * as Clipboard from 'expo-clipboard';
import { Platform, Pressable, Share, useWindowDimensions, View, type LayoutChangeEvent, type ScrollViewInstance } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { api } from '@/lib/api';
import { useSound } from '@/lib/audio';
import { glide } from '@/lib/glide';
import { useT } from '@/lib/i18n';
import { LANGUAGES, speechLocale } from '@/lib/languages';
import { useActivity, useFamily, useFlowers, useItems, useNotices, useQuests, useRituals, useVoices, useMe } from '@/lib/session';
import { ownTab, supabase } from '@/lib/supabase';
import { setEnglishLetters } from '@/lib/letters';
import { endTour, STOPS, tourSeen } from '@/lib/tour';
import type { Quest, Relationship } from '@/lib/types';
import { useTheme } from '@/theme';
import { Bar, Btn, CatBtn, Failed, IconBtn, Loading, LookBtn, Panel, Screen, Section, Sheet, Txt, useAction, useToast } from '@/ui';
import { ActivityRow, QuestCard, VoiceRow } from '@/ui/bits';
import { Spot, Wave } from '@/ui/Spot';
import { Dim, Tour } from '@/ui/Tour';
import { Avatar, Icon, Thing } from '@/world/Pixel';
import { warmthWord } from '@/world/scene';
import { WorldView } from '@/world/WorldView';

// On the web, invitations point at whatever address the app is running on.
const webAddress = process.env.EXPO_PUBLIC_WEB_URL || (Platform.OS === 'web' && typeof location !== 'undefined' ? location.origin : 'kinfolk:/');

/** `room`: how many more can still come, once somebody has. */
export function Invite({ code, room = 0 }: { code: string; room?: number }) {
  const { t } = useT(), { c, mode } = useTheme(), toast = useToast(), pretty = `${code.slice(0, 4)}-${code.slice(4)}`;
  return (
    <Panel fill={c.soft}>
      <Txt role="header" display size="lg">{t('One more pair of footprints')}</Txt>
      <Txt size="sm">{room ? t('Share this code with your family. There is room for {n} more.', { n: room }) : t('Share this code. Your garden starts growing when they arrive.')}</Txt>
      <Txt display size="hero" center style={{ letterSpacing: 3, marginVertical: 8 }}>{pretty}</Txt>
      <View style={{ flexDirection: mode === 'comfort' ? 'column' : 'row', gap: 8 }}>
        <Btn style={mode === 'comfort' ? null : { flex: 1 }} icon="letter" label={t('Share invitation')} onPress={() => Share.share({ message: `Join our little world on Kinfolk. Our code: ${pretty}\n${webAddress}/join/${code}` }).catch(() => Clipboard.setStringAsync(pretty).then(() => toast(t('Copied'))))} />
        <Btn style={mode === 'comfort' ? null : { flex: 1 }} kind="plain" label={t('Copy code')} onPress={() => Clipboard.setStringAsync(pretty).then(() => toast(t('Copied')))} />
      </View>
    </Panel>
  );
}

/** A language's name as the reader would say it. Phones without the list show its own name. */
function languageName(code: string, reader: string, latin: boolean) {
  try { return new Intl.DisplayNames([latin ? 'en' : reader], { type: 'language' }).of(code)!; } catch { return LANGUAGES.find((l) => l.value === code)?.label ?? code; }
}

function WarmthStrip({ rel }: { rel: Relationship }) {
  const t = useTheme(), { t: tr, say } = useT();
  return (
    <Pressable accessibilityRole="button" accessibilityLabel={`${tr('Warmth')} ${rel.warmth_score}, ${say(warmthWord(rel.warmth_score)[0])}. ${rel.current_streak} ${tr('days together')}`} onPress={() => router.push('/warmth')}>
      <Panel>
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: 10, marginBottom: 8 }}>
          <Icon name="heart" size={t.icon * 1.5} accent="#F0507F" />
          <View style={{ flexGrow: 1, minWidth: t.mode === 'comfort' ? '75%' : undefined }}><Txt display size="lg">{say(warmthWord(rel.warmth_score)[0])}</Txt><Txt size="xs" color={t.c.muted}>{tr('Warmth')} {rel.warmth_score}/100</Txt></View>
          <Icon name="sun" size={t.icon * 1.5} accent={t.c.marigold} />
          <View><Txt display size="lg">{rel.current_streak}</Txt><Txt size="xs" color={t.c.muted}>{tr('days together')}</Txt></View>
        </View>
        <Bar value={rel.warmth_score} max={100} color="#F0507F" />
      </Panel>
    </Pressable>
  );
}

/** Everyone else in the garden. Choosing one shows the warmth you share with them, and makes the big buttons theirs. */
function People({ wave }: { wave: boolean }) {
  const t = useTheme(), { t: tr, say } = useT(), { others, partner, withMe, choose } = useFamily(), comfort = t.mode === 'comfort';
  return (
    <View accessibilityRole="radiogroup" accessibilityLabel={tr('Family')} style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginBottom: 8 }}>
      {others.map((o, i) => { const on = o.id === partner?.id, warmth = withMe(o.id)?.warmth_score ?? 0; return (
        <Wave key={o.id} on={wave} i={i} of={others.length} style={{ flexGrow: 1, flexBasis: '28%' }}><Pressable accessibilityRole="radio" aria-checked={on} accessibilityLabel={`${o.display_name}. ${tr('Warmth')} ${warmth}. ${say(warmthWord(warmth)[0])}`} onPress={() => choose(o.id)}>
          <Panel pad={false} fill={on ? t.c.soft : t.c.card} edge={on ? t.c.ink : t.c.idle}><View style={{ alignItems: 'center', gap: 5, paddingHorizontal: 10, paddingVertical: 8 }}>
            <Avatar avatar={o.avatar_key} accessory={o.accessory_key} scale={comfort ? 3 : 2} /><Txt bold size="sm" lines={1}>{o.display_name}</Txt>
            <View style={{ alignSelf: 'stretch' }}><Bar value={warmth} max={100} color="#F0507F" height={10} /></View>
          </View></Panel>
        </Pressable></Wave>); })}
    </View>
  );
}

function FlowerRow({ n, art, open }: { n: number; art: string; open: () => void }) {
  const t = useTheme(), { t: tr } = useT(), title = tr('Flowers that remember');
  return (
    <Pressable accessibilityRole="button" accessibilityLabel={`${title}. ${n}`} onPress={open} style={({ pressed }) => ({ transform: [{ translateY: pressed ? 2 : 0 }] })}>
      <Panel><View style={{ flexDirection: 'row', alignItems: 'center', gap: 14 }}><Thing name={art} scale={t.mode === 'comfort' ? 4 : 3} /><View style={{ flex: 1 }}><Txt bold>{title}</Txt><Txt size="xs" color={t.c.muted}>{tr('One for every call and voice note.')}</Txt></View><Txt display size="xl">{n}</Txt></View></Panel>
    </Pressable>
  );
}
export default function Home() {
  const t = useTheme(), { t: tr, say, lang, latin } = useT(), f = useFamily(), inset = useSafeAreaInsets();
  const quests = useQuests(), notices = useNotices(), activity = useActivity(), items = useItems(), voices = useVoices(), rituals = useRituals(), flowers = useFlowers(), seeFlower = (at?: string) => router.push(at ? `/flowers?at=${at}` : '/flowers');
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
  const { me, partner, rel } = f, name = partner?.display_name ?? '';
  const mine = (quests.data ?? []).filter((q) => (q.assigned_to === me?.id && ['pending', 'accepted', 'in_progress'].includes(q.status) && !(q.postponed_until && Date.parse(q.postponed_until) > Date.now())) || (q.created_by === me?.id && q.status === 'completed' && q.requires_confirmation));
  const fresh = (voices.data ?? []).filter((v) => v.receiver_id === me?.id && (!v.heard_at || opened.has(v.id)));
  for (const v of fresh.slice(0, 2)) opened.add(v.id);
  const ritual = (rituals.data ?? []).find((r) => !r.answers.some((a) => a.user_id === me?.id));
  const unread = (notices.data ?? []).filter((n) => !n.is_read).length;
  // The cat shows only what is really on this screen.
  const loaded = Boolean(quests.data && voices.data), stops = STOPS.flatMap((s, i) => (s.to === 'quest' && !mine.some((q) => q.assigned_to === me?.id)) || (s.to === 'voice' && !fresh.length) || (s.to === 'people' && f.others.length < 2) ? [] : [i]);
  const touring = guest && step !== undefined && loaded, now = Math.min(step ?? 0, stops.length - 1), spot = touring ? STOPS[stops[now]].to : undefined;
  const endNow = () => { setStep(undefined); endTour(family!); }, onward = () => {
    if (spot === 'people' && f.closest) f.choose(f.closest.id); // trying a face is only a look: the rest is told about the same person
    if (now + 1 < stops.length) setStep(now + 1); else endNow();
  };
  // Bring what she is talking about clear of her.
  const scroller = useRef<ScrollViewInstance>(null), row = useRef(0), spots = useRef<Record<string, number>>({});
  const place = (id: string) => (e: LayoutChangeEvent) => { spots.current[id] = e.nativeEvent.layout.y; };
  useEffect(() => {
    if (!touring || !spot) return;
    const inRow = spot === '/quest/new' || spot === '/memories?add=1', y = spot === 'cat' || spot === 'warmth' ? 0 : inRow ? row.current + (spots.current[spot] ?? 0) : spots.current[spot] ?? 0;
    return glide(scroller, Math.max(0, y - (spot === 'people' ? 90 : spot === 'quest' ? 60 : spot === 'voice' ? 40 : 150)));
  }, [touring, spot]);
  if (f.isError && !f.family) return <Screen><Failed retry={f.refetch} /></Screen>;
  if (!f.family) return <Loading />;
  const theirs = partner && partner.preferred_language !== me.preferred_language ? tr('You speak {a}. {name} hears {b}.', { a: languageName(me.preferred_language, lang, latin), b: languageName(partner.preferred_language, lang, latin), name }) : null;
  // With more than one person to choose from, the buttons say whose they are.
  const whose = f.others.length > 1 ? tr('For {name}', { name }) : undefined;
  const actions = [
    { icon: 'mic', label: tr('Voice note'), whose, to: '/voice?auto=1', tint: t.c.pink }, { icon: 'scroll', label: tr('New quest'), whose, to: '/quest/new', tint: t.c.apricot },
    { icon: 'camera', label: tr(comfort ? 'Share a memory' : 'Memory'), whose: whose && tr('For everyone'), to: '/memories?add=1', tint: t.c.blue },
  ];
  const open = (to: string) => { if (to === spot) onward(); router.push(to as never); };
  const inRow = actions.some((a) => a.to === spot);
  const quick = partner ? <>
    <Spot on={spot === '/call'} place={place('/call')}>
      <Pressable accessibilityRole="button" accessibilityLabel={tr('Talk to {name}', { name })} accessibilityHint={theirs ?? undefined} onPress={() => open('/call')} style={({ pressed }) => ({ transform: [{ translateY: pressed ? 2 : 0 }] })}>
        <Panel fill={t.c.primary} edge={comfort ? undefined : t.c.edge}><View style={{ flexDirection: 'row', alignItems: 'center', gap: 16, minHeight: comfort ? 72 : 54 }}>
          <Icon name="phone" size={44} color={t.c.onPrimary} accent={t.c.marigold} />
          <View style={{ flex: 1 }}><Txt display size="xl" color={t.c.onPrimary} lines={1}>{tr('Talk to {name}', { name })}</Txt>{theirs ? <Txt size="sm" color={t.c.onPrimary}>{theirs}</Txt> : null}</View>
        </View></Panel>
      </Pressable>
    </Spot>
    <View onLayout={(e) => { row.current = e.nativeEvent.layout.y; }} style={{ zIndex: inRow ? 2 : 0, flexDirection: comfort ? 'column' : 'row', gap: comfort ? 12 : 8 }}>
      {actions.map((a) => (
        <Spot key={a.to} on={a.to === spot} dim={inRow && a.to !== spot} place={place(a.to)} style={comfort ? null : { flex: 1 }}>
          <Pressable accessibilityRole="button" accessibilityLabel={a.label} accessibilityHint={a.whose} onPress={() => open(a.to)} style={({ pressed }) => ({ flexGrow: 1, transform: [{ translateY: pressed ? 2 : 0 }] })}>
            <Panel pad={false} fill={a.tint} style={{ flexGrow: 1 }}>
              <View style={comfort ? { flexDirection: 'row', alignItems: 'center', gap: 18, minHeight: 76, paddingHorizontal: 20 } : { alignItems: 'center', paddingVertical: 11, gap: 5 }}>
                <Icon name={a.icon} size={comfort ? 44 : 33} accent={t.c.paper} /><View style={comfort ? { flex: 1 } : null}><Txt bold size={comfort ? 'lg' : 'sm'} center={!comfort} lines={2}>{a.label}</Txt>{a.whose ? <Txt size="xs" center={!comfort} color={t.c.muted} lines={1}>{a.whose}</Txt> : null}</View>
              </View>
            </Panel>
          </Pressable>
        </Spot>
      ))}
    </View>
  </> : null;
  // Never a wall of chores: two at most, and the rest wait in the journal.
  const favours = mine.slice(0, 2).map((q) => q.assigned_to === me.id ? <EasyQuest key={q.id} q={q} /> : <QuestCard key={q.id} q={q} />), notes = fresh.slice(0, 2).map((v) => <VoiceRow ahead key={v.id} v={v} />);
  const waiting = partner ? <>
    <Section title={tr('Waiting for you')} />
    {loaded && !mine.length && !fresh.length ? <Txt color={t.c.muted}>{tr('All clear. Enjoy the garden.')}</Txt> : null}
    {favours.length ? <Spot on={spot === 'quest'} place={place('quest')}>{favours[0]}</Spot> : null}
    {notes.length ? <Spot on={spot === 'voice'} place={place('voice')}>{notes[0]}</Spot> : null}
    {notes.slice(1)}{favours.slice(1)}
  </> : null;
  return (<View style={{ flex: 1 }}>
    <Screen edges={[]} scroller={scroller} refresh={async () => { await Promise.all([f.refetch(), quests.refetch(), activity.refetch(), voices.refetch(), notices.refetch(), rituals.refetch()]); }}>
      <View style={{ marginHorizontal: -t.pad, marginTop: -t.pad }}>
        <WorldView width={width} warmth={f.garden} people={[me, ...f.others]} items={items.data ?? []} still={comfort} crop={comfort ? 40 : 34} onFlower={seeFlower}
          flowers={flowers.data?.map((x) => ({ ...x, label: `${tr('Flowers that remember')}. ${tr(x.kind === 'call' ? '{name} called {x}' : '{name} left {x} a voice message', { name: x.by, x: x.to })}` }))} />
      </View>
      {f.family.is_demo ? <DemoBar /> : null}
      {rel ? <>{f.others.length > 1 ? <Spot calm on={spot === 'people'} place={place('people')}><People wave={spot === 'people'} /></Spot> : null}<Spot calm={spot === 'people'} on={spot === 'warmth' || spot === 'people'}><WarmthStrip rel={rel} /></Spot></> : <Invite code={f.family.invite_code} />}
      {quick}{waiting}
      {flowers.data?.length ? <FlowerRow n={flowers.data.length} art={flowers.data[0].art} open={() => seeFlower()} /> : null}
      {partner && ritual && !mine.length && !fresh.length ? <RitualTeaser title={say(ritual.title)} freq={ritual.frequency} /> : null}
      {activity.data?.length ? <>
        <Section title={tr('Lately')} right={<Btn kind="quiet" label={tr('See all')} onPress={() => router.push('/history')} />} />
        <View style={{ gap: 12 }}>{activity.data.slice(0, 3).map((a) => <ActivityRow key={a.id} a={a} />)}</View>
      </> : null}
      {touring ? <View style={{ height: comfort ? 380 : 250 }} /> : null}
      <View style={{ position: 'absolute', zIndex: spot === 'cat' ? 2 : 0, top: inset.top + 8, left: 12, right: 8, flexDirection: 'row', justifyContent: 'space-between', alignItems: 'flex-start' }}>
        <View style={{ opacity: spot === 'cat' ? 0.45 : 1, backgroundColor: t.c.glass, paddingHorizontal: 10, paddingVertical: 3, flexShrink: 1, borderRadius: t.radius / 2 }}><Txt role="header" display size="md" lines={1}>{f.family.name}</Txt></View>
        <View style={{ backgroundColor: t.c.glass, borderRadius: t.radius, flexDirection: 'row' }}><Spot on={spot === 'cat'}><CatBtn /></Spot><LookBtn /><IconBtn big icon="bell" label={tr('Notifications')} badge={unread} onPress={() => router.push('/notifications')} /></View>
      </View>
      <Dim on={touring} />
    </Screen>
    {touring ? <Tour stops={stops} step={now} name={(spot === 'quest' ? f.members.find((m) => m.id === mine[0]?.created_by) : spot === 'voice' ? f.members.find((m) => m.id === fresh[0]?.sender_id) : partner)?.display_name ?? name} recorded={f.family.is_demo} next={onward} end={endNow} /> : null}
  </View>);
}
/** Hear it, accept it, finish it and be thanked, without leaving Home. */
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
          router.push({ pathname: '/celebrate', params: { r: JSON.stringify(r), title: q.title, quest: q.id, icon: 'scroll', who: nameOf(q.created_by) } });
        })} />
      </View>
    </View>
  );
}
const HINDI = LANGUAGES.find((l) => l.value === 'hi')!;
/** Always at the top of a demo: who you are, and the way to the other side. */
function DemoBar() {
  const t = useTheme(), { t: tr } = useT(), { me, family } = useFamily(), { lang, swapDemo } = useMe(), { busy, run } = useAction(), rohan = family?.created_by === me.id, comfort = t.mode === 'comfort', [asking, setAsking] = useState(false);
  // Maa reads Hindi. Many visitors speak it but would rather read it in English letters, so they are asked before anything loads.
  const asMaa = (english: boolean) => { setAsking(false); setEnglishLetters(english); run('view', swapDemo); };
  // A visitor may not read Maa's language, so the way back is in English too.
  const both = (s: string) => lang === 'en' ? s : `${tr(s)} (${s})`;
  return (
    <Panel fill={t.c.soft}>
      <Txt size="sm" bold>{tr('You are {name}, in a demo garden.', { name: me.display_name })}</Txt>
      <View style={{ flexDirection: comfort ? 'column' : 'row', gap: 8, marginTop: 8 }}>
        <Btn style={comfort ? null : { flex: 1.3 }} kind="warm" label={both(rohan ? 'Switch to Maa' : 'Switch to Rohan')} busy={busy === 'view'} onPress={() => (rohan ? setAsking(true) : run('view', swapDemo))} />
        <Btn style={comfort ? null : { flex: 1 }} kind="plain" label={both('Leave demo')} busy={busy === 'exit'} onPress={() => run('exit', async () => { await supabase.auth.signOut(); })} />
      </View>
      <Sheet open={asking} onClose={() => setAsking(false)} title={tr('Which letters?')}>
        <Txt>{tr("Maa's phone is in Hindi. How would you like to read it?")}</Txt>
        <View style={{ flexDirection: 'row', gap: 10, marginVertical: 14 }}>
          {([[HINDI.hello, 'Hindi letters', 'Devanagari', false], [HINDI.latin, 'English letters', 'Hinglish', true]] as const).map(([sample, label, script, english]) => (
            <Pressable key={script} accessibilityRole="button" accessibilityLabel={`${tr(label)} (${script})`} onPress={() => asMaa(english)} style={({ pressed }) => ({ flex: 1, transform: [{ translateY: pressed ? 2 : 0 }] })}>
              <Panel fill={t.c.soft} edge={t.c.ink} style={{ flexGrow: 1 }}><View style={{ alignItems: 'center', gap: 6, paddingVertical: 10 }}>
                <Txt bold size="xl" center lines={1}>{sample}</Txt><Txt size="sm" bold center>{tr(label)}</Txt><Txt size="xs" center color={t.c.muted}>{script}</Txt>
              </View></Panel>
            </Pressable>
          ))}
        </View>
        <Txt size="xs" center color={t.c.muted}>{tr('You can change this any time in Settings.')}</Txt>
      </Sheet>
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
