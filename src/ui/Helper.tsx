import { useQueryClient } from '@tanstack/react-query';
import { router, usePathname } from 'expo-router';
import { useCallback, useEffect, useRef, useState } from 'react';
import { Pressable, ScrollView, View } from 'react-native';
import { api, AppError, rows, toDataUrl } from '@/lib/api';
import { stopSound, useSound } from '@/lib/audio';
import { setOpener } from '@/lib/helper';
import { useT } from '@/lib/i18n';
import { LANGUAGES } from '@/lib/languages';
import { setEnglishLetters } from '@/lib/letters';
import { useFamily, useMe, useQuests } from '@/lib/session';
import { supabase } from '@/lib/supabase';
import type { CatPlan, CatStep } from '@/lib/types';
import { useLook, useTheme } from '@/theme';
import { Icon, Thing } from '@/world/Pixel';
import { Btn, Field, Panel, Sheet, Txt, useToast } from '.';
import { Recorder } from './Recorder';

const SCREENS: Record<string, [string, string]> = { home: ['/', 'Home'], quests: ['/quests', 'Quests'], together: ['/together', 'Together'], memories: ['/memories', 'Memories'], garden: ['/garden', 'Your garden'], warmth: ['/warmth', 'Warmth'], notifications: ['/notifications', 'Notifications'], history: ['/history', 'Family story'], settings: ['/settings', 'Settings'], me: ['/me', 'Me'] };
/** These open a screen where the person carries on. Only one can happen at a time, so the rest wait. */
const OPENS = ['record_voice', 'ask_favour', 'find_memory', 'open', 'call'];

/** Say what you want, one thing or several, and the garden cat does the tapping. She asks before anything is sent or changed. */
export function Helper() {
  const [open, setOpen] = useState(false), [rest, setRest] = useState<CatStep[]>([]), { t } = useT(), path = usePathname(), left = useRef<string | null>(null);
  const busy = path.startsWith('/live/') || ['/voice', '/quest/new', '/celebrate'].includes(path); // these need the person's attention, or already have a microphone
  useEffect(() => { setOpener(busy ? null : () => setOpen(true)); return () => setOpener(null); }, [busy]);
  // Back from the first thing: carry on with the next.
  useEffect(() => {
    if (!rest.length || busy || path === left.current) return;
    const x = setTimeout(() => setOpen(true), 900);
    return () => clearTimeout(x);
  }, [path, busy, rest]);
  const close = useCallback(() => { stopSound(); setOpen(false); setRest([]); }, []);
  const go = useCallback((to: string, waiting: CatStep[]) => { stopSound(); setOpen(false); setRest(waiting); left.current = to.split('?')[0]; router.push(to as never); }, []);
  return <Sheet open={open} onClose={close} title={t('What shall I do for you?')}>{open ? <Cat rest={rest} close={close} go={go} /> : null}</Sheet>;
}

function Cat({ rest, close, go }: { rest: CatStep[]; close: () => void; go: (to: string, waiting: CatStep[]) => void }) {
  const t = useTheme(), { t: tr } = useT(), { me, family, others } = useFamily(), { reload } = useMe(), { setLook } = useLook(), qc = useQueryClient(), toast = useToast(), sound = useSound('cat');
  const quests = useQuests().data ?? [], [plan, setPlan] = useState<CatPlan | null>(null), [steps, setSteps] = useState<CatStep[]>(rest), [done, setDone] = useState(0);
  const [state, setState] = useState<'ask' | 'thinking' | 'doing'>('ask'), [bad, setBad] = useState(''), [typed, setTyped] = useState(''), [turn, setTurn] = useState(0);
  const here = useRef(true); useEffect(() => { here.current = true; return () => { here.current = false; }; }, []);
  const failed = (e: unknown) => { if (here.current) { if (!(e instanceof AppError)) console.error(e); setBad(tr(`err.${e instanceof AppError ? e.code : 'generic'}`)); setState('ask'); } };

  const who = (s: CatStep) => others.find((o) => o.id === s.person), quest = (s: CatStep) => quests.find((q) => q.id === s.quest), tongue = (s: CatStep) => LANGUAGES.find((l) => l.value === s.language);
  const change = async (values: object) => { await rows(supabase.from('users').update(values).eq('id', me.id).select('id')); await reload(); };
  const route = async (s: CatStep) => {
    if (s.action === 'record_voice') return others.length > 1 ? `/voice?to=${s.person}` : '/voice';
    if (s.action === 'ask_favour') return `/quest/new?say=${encodeURIComponent(s.text!)}&to=${s.person ?? ''}`;
    if (s.action === 'find_memory') return `/memories?find=${encodeURIComponent(s.text!)}`;
    if (s.action === 'open') return SCREENS[s.screen!]?.[0] ?? '/';
    const them = who(s)!;
    return them.preferred_language === me.preferred_language && them.phone ? '/call' : `/live/${await api.startCall(family!.id, them.id)}`;
  };
  // Rewards get their own screen, unless there is more to do.
  const party = (r: unknown, title: string, icon: string, quest?: string) => { if (steps.length === 1) { close(); router.push({ pathname: '/celebrate', params: { r: JSON.stringify(r), title, icon, ...(quest ? { quest } : null) } }); } };
  // What each step is called, and what it does. The words on screen come from here, whatever the cat said.
  const known: Record<string, (s: CatStep) => [string, string, (() => unknown)?] | undefined> = {
    call: (s) => who(s) && ['phone', tr('Call {name}', { name: who(s)!.display_name })],
    record_voice: (s) => who(s) && ['mic', tr('Voice note')],
    ask_favour: (s) => ['scroll', `${tr('New quest')}: ${s.text}`], find_memory: (s) => ['book', `${tr('Find a memory')}: ${s.text}`], open: (s) => ['home', tr(SCREENS[s.screen!]?.[1] ?? 'Home')],
    save_memory: (s) => ['book', `${tr('Add to the wall')}: ${s.text}`, async () => party(await api.shareMemory(family!.id, null, s.text!), s.text!, 'book')],
    accept_quest: (s) => quest(s) && ['check', `${tr('I will do it')}: ${quest(s)!.title}`, () => api.accept(s.quest!)],
    finish_quest: (s) => quest(s) && ['check', `${tr('Mark as done')}: ${quest(s)!.title}`, async () => party(await api.complete(s.quest!), quest(s)!.title, 'scroll', s.quest!)],
    bigger_text: () => ['check', tr('Comfort Mode'), () => change({ interface_mode: 'comfort' })], playful_look: () => ['check', tr('Playful Mode'), () => change({ interface_mode: 'playful' })],
    dark: () => ['moon', tr('Dark'), () => setLook('dark')], light: () => ['sun', tr('Light'), () => setLook('light')],
    english_letters: () => ['check', 'Namaste (ABC)', () => setEnglishLetters(true)], own_letters: () => ['check', LANGUAGES.find((l) => l.value === me.preferred_language)!.hello, () => setEnglishLetters(false)],
    language: (s) => tongue(s) && ['check', tongue(s)!.label, () => change({ preferred_language: s.language })],
  };
  const ask = async (input: { sound?: string; text?: string }) => {
    setBad(''); setPlan(null); setSteps([]); setDone(0); setState('thinking');
    try {
      const p = await api.askCat(family!.id, input), list = (p.steps ?? [p]).filter((s) => known[s.action]?.(s));
      if (!here.current) return; // closed while she was thinking: do nothing
      if (list.length === 1 && OPENS.includes(list[0].action) && list[0].action !== 'call') { toast(list[0].instead ? tr('That sounds like a message. Say it in your own voice.') : p.reply); go(await route(list[0]), []); return; }
      // What changes at once comes first, then the screens to visit. A call goes last: it takes the longest.
      const place = (s: CatStep) => Math.max(0, OPENS.indexOf(s.action) < 0 ? 0 : s.action === 'call' ? 2 : 1);
      setSteps([...list].sort((a, b) => place(a) - place(b))); setPlan(p); setState('ask'); setTyped('');
      if (p.audio) sound.playMade(async () => `data:audio/mpeg;base64,${p.audio}`).catch(() => {});
    } catch (e) { failed(e); }
  };
  const start = async () => {
    stopSound(); setBad(''); setState('doing');
    try {
      let i = done;
      for (; i < steps.length && !OPENS.includes(steps[i].action); i++) { await known[steps[i].action](steps[i])?.[2]?.(); if (here.current) setDone(i + 1); }
      qc.invalidateQueries();
      if (!here.current) return;
      if (i < steps.length) go(await route(steps[i]), steps.slice(i + 1)); else { toast(tr('All done!')); close(); }
    } catch (e) { failed(e); }
  };
  const again = () => { stopSound(); setPlan(null); setSteps([]); setDone(0); setBad(''); setTurn(turn + 1); };
  const them = others[0]?.display_name; // The first one is two things at once: she does the first, then opens the favour for them to check.
  const both = them && tr(t.dark ? 'Turn on light mode, and ask {name} to bring milk tomorrow' : 'Turn on dark mode, and ask {name} to bring milk tomorrow', { name: them });
  const examples = [them && tr('Call {name}', { name: them }), tr('What do I have to do today?'), tr('Make the text bigger')].filter(Boolean) as string[];
  const offers = steps.map((s) => known[s.action]?.(s)).filter((x) => x !== undefined), waiting = !plan && steps.length > 0;
  const line = state === 'thinking' ? tr('Let me see...') : bad || (plan ? (steps.some((s) => s.instead) ? tr('That sounds like a message. Say it in your own voice.') : plan.reply) || tr('I did not catch that. Try saying it another way.') : waiting ? tr('Shall we do the next thing?') : tr('Tell me what you want, in your own words.'));
  return (
    <ScrollView keyboardShouldPersistTaps="handled" style={{ maxHeight: 560 }} contentContainerStyle={{ gap: t.gap, paddingVertical: 4 }}>
      <View style={{ flexDirection: 'row', alignItems: 'flex-end', gap: 12 }}>
        <Thing name="cat" scale={6} />
        <View style={{ flex: 1 }} accessibilityLiveRegion="polite"><Panel fill={t.c.card}><Txt bold>{line}</Txt></Panel></View>
      </View>
      {plan?.heard ? <Txt size="sm" center color={t.c.muted}>{tr('You said')}: {plan.heard}</Txt> : null}
      {offers.length ? <>
        {offers.length > 1 || offers[0][1].length > 28 ? <Panel fill={t.c.soft}><View style={{ gap: 10 }}>{offers.map(([icon, label], i) => (
          <View key={i} style={{ flexDirection: 'row', alignItems: 'center', gap: 10, opacity: i < done ? 0.5 : 1 }}><Icon name={i < done ? 'check' : icon} size={t.icon} /><Txt bold style={{ flex: 1 }}>{label}</Txt></View>))}</View></Panel> : null}
        <Btn big icon="check" label={offers.length > 1 ? tr('Yes, do all of it') : offers[0][1].length > 28 ? tr('Yes, do it') : offers[0][1]} busy={state === 'doing'} onPress={start} />
        <Btn kind="plain" label={tr(waiting ? 'No, that is all' : 'No, something else')} onPress={waiting ? close : again} />
      </> : plan ? <Btn big icon="mic" kind="warm" label={tr('Ask again')} onPress={again} /> : state === 'thinking' ? null : <>
        {both ? <Pressable accessibilityRole="button" accessibilityLabel={both} onPress={() => ask({ text: both })}><Panel fill={t.c.soft}><Txt size="xs" color={t.c.muted}>{tr('Try saying')}</Txt><Txt size="sm" bold>{both}</Txt></Panel></Pressable> : null}
        <Recorder key={turn} auto idleText={tr('Tap and tell me')} onDone={async (uri) => { setState('thinking'); try { await ask({ sound: await toDataUrl(uri) }); } catch (e) { failed(e); } }} />
        <View style={{ gap: 8 }}>{examples.map((x) => <Btn key={x} kind="plain" label={x} onPress={() => ask({ text: x })} />)}</View>
        <Field label={tr('Type it')} value={typed} onChangeText={setTyped} maxLength={300} returnKeyType="send" onSubmitEditing={() => { if (typed.trim().length > 1) ask({ text: typed }); }} />
      </>}
      <Txt size="xs" center color={t.c.muted}>{tr('Powered by {x}', { x: 'Sarvam Dictate, Token Factory, Prism, Bulbul' })}</Txt>
    </ScrollView>
  );
}
