import { useQueryClient } from '@tanstack/react-query';
import { router, usePathname } from 'expo-router';
import { useCallback, useEffect, useRef, useState } from 'react';
import { ScrollView, View } from 'react-native';
import { api, AppError, rows, toDataUrl } from '@/lib/api';
import { stopSound, useSound } from '@/lib/audio';
import { setOpener } from '@/lib/helper';
import { useT } from '@/lib/i18n';
import { LANGUAGES } from '@/lib/languages';
import { useFamily, useMe, useQuests } from '@/lib/session';
import { supabase } from '@/lib/supabase';
import type { CatPlan } from '@/lib/types';
import { useLook, useTheme } from '@/theme';
import { Thing } from '@/world/Pixel';
import { Btn, Field, Panel, Sheet, Txt, useToast } from '.';
import { Recorder } from './Recorder';

const PATHS: Record<string, string> = { home: '/', quests: '/quests', together: '/together', memories: '/memories', garden: '/garden', warmth: '/warmth', notifications: '/notifications', history: '/history', settings: '/settings', me: '/me' };

/** Say what you want and the garden cat does the tapping. She asks before anything is sent or changed. */
export function Helper() {
  const [open, setOpen] = useState(false), { t } = useT(), path = usePathname();
  const busy = path.startsWith('/live/') || path === '/voice' || path === '/quest/new'; // these already have a microphone of their own
  useEffect(() => { setOpener(busy ? null : () => setOpen(true)); return () => setOpener(null); }, [busy]);
  const close = useCallback(() => { stopSound(); setOpen(false); }, []);
  return <Sheet open={open} onClose={close} title={t('What shall I do for you?')}>{open ? <Cat close={close} /> : null}</Sheet>;
}

function Cat({ close }: { close: () => void }) {
  const t = useTheme(), { t: tr } = useT(), { me, family, others } = useFamily(), { reload } = useMe(), { setLook } = useLook(), qc = useQueryClient(), toast = useToast(), sound = useSound('cat');
  const quests = useQuests().data ?? [], [plan, setPlan] = useState<CatPlan | null>(null), [state, setState] = useState<'ask' | 'thinking' | 'doing'>('ask'), [bad, setBad] = useState(''), [typed, setTyped] = useState(''), [turn, setTurn] = useState(0);
  const here = useRef(true); useEffect(() => { here.current = true; return () => { here.current = false; }; }, []);
  const failed = (e: unknown) => { if (here.current) { setBad(tr(`err.${e instanceof AppError ? e.code : 'generic'}`)); setState('ask'); } };
  const go = (to: string) => { close(); router.push(to as never); };

  const ask = async (input: { sound?: string; text?: string }) => {
    setBad(''); setPlan(null); setState('thinking');
    try {
      const p = await api.askCat(family!.id, input);
      if (!here.current) return; // closed while she was thinking: do nothing
      const to = { record_voice: '/voice', ask_favour: `/quest/new?say=${encodeURIComponent(p.text ?? '')}&to=${p.person ?? ''}`, find_memory: `/memories?find=${encodeURIComponent(p.text ?? '')}`, open: PATHS[p.screen ?? 'home'] }[p.action as string];
      if (to) { toast(p.reply); go(p.action === 'record_voice' && others.length > 1 ? `/voice?to=${p.person}` : to); return; }
      setPlan(p); setState('ask'); setTyped('');
      if (p.audio) sound.playMade(async () => `data:audio/mpeg;base64,${p.audio}`).catch(() => {});
    } catch (e) { failed(e); }
  };
  // The button says exactly what will happen, whatever the cat said.
  const quest = quests.find((q) => q.id === plan?.quest), who = others.find((o) => o.id === plan?.person), language = LANGUAGES.find((l) => l.value === plan?.language);
  const change = async (values: object) => { await rows(supabase.from('users').update(values).eq('id', me.id).select('id')); await reload(); close(); };
  const yes: Record<string, [string, () => unknown] | undefined> = {
    call: who && [tr('Call {name}', { name: who.display_name }), async () => {
      if (who.preferred_language === me.preferred_language && who.phone) return go('/call');
      const id = await api.startCall(family!.id, who.id); go(`/live/${id}`);
    }],
    save_memory: plan?.text ? [tr('Add to the wall'), async () => { const r = await api.shareMemory(family!.id, null, plan.text!); qc.invalidateQueries(); close(); router.push({ pathname: '/celebrate', params: { r: JSON.stringify(r), title: plan.text!, icon: 'book' } }); }] : undefined,
    accept_quest: quest && [tr('I will do it'), async () => { await api.accept(quest.id); await qc.invalidateQueries({ queryKey: ['quests'] }); go(`/quest/${quest.id}`); }],
    finish_quest: quest && [tr('Mark as done'), async () => { const r = await api.complete(quest.id); qc.invalidateQueries(); close(); router.push({ pathname: '/celebrate', params: { r: JSON.stringify(r), title: quest.title, icon: 'scroll' } }); }],
    bigger_text: [tr('Comfort Mode'), () => change({ interface_mode: 'comfort' })], playful_look: [tr('Playful Mode'), () => change({ interface_mode: 'playful' })],
    dark: [tr('Dark'), () => { setLook('dark'); close(); }], light: [tr('Light'), () => { setLook('light'); close(); }],
    language: language && [language.label, () => change({ preferred_language: language.value })],
  };
  const offer = plan ? yes[plan.action] : undefined;
  const again = () => { stopSound(); setPlan(null); setBad(''); setTurn(turn + 1); };
  const examples = [others[0] && tr('Call {name}', { name: others[0].display_name }), tr('What do I have to do today?'), tr('Make the text bigger')].filter(Boolean) as string[];
  return (
    <ScrollView keyboardShouldPersistTaps="handled" style={{ maxHeight: 560 }} contentContainerStyle={{ gap: t.gap, paddingVertical: 4 }}>
      <View style={{ flexDirection: 'row', alignItems: 'flex-end', gap: 12 }}>
        <Thing name="cat" scale={6} />
        <View style={{ flex: 1 }} accessibilityLiveRegion="polite"><Panel fill={t.c.card}><Txt bold>{state === 'thinking' ? tr('Let me see...') : bad || (plan ? plan.reply || tr('I did not catch that. Try saying it another way.') : tr('Tell me what you want, in your own words.'))}</Txt></Panel></View>
      </View>
      {plan?.heard ? <Txt size="sm" center color={t.c.muted}>{tr('You said')}: {plan.heard}</Txt> : null}
      {offer ? <>
        {quest ? <Txt center bold>{quest.title}</Txt> : plan!.action === 'save_memory' ? <Txt center bold>“{plan!.text}”</Txt> : null}
        <Btn big icon="check" label={offer[0]} busy={state === 'doing'} onPress={async () => { stopSound(); setState('doing'); try { await offer[1](); } catch (e) { failed(e); } }} />
        <Btn kind="plain" label={tr('No, something else')} onPress={again} />
      </> : plan ? <Btn big icon="mic" kind="warm" label={tr('Ask again')} onPress={again} /> : state === 'thinking' ? null : <>
        <Recorder key={turn} auto idleText={tr('Tap and tell me')} onDone={async (uri) => { setState('thinking'); try { await ask({ sound: await toDataUrl(uri) }); } catch (e) { failed(e); } }} />
        <View style={{ gap: 8 }}>{examples.map((x) => <Btn key={x} kind="plain" label={x} onPress={() => ask({ text: x })} />)}</View>
        <Field label={tr('Type it')} value={typed} onChangeText={setTyped} maxLength={300} returnKeyType="send" onSubmitEditing={() => { if (typed.trim().length > 1) ask({ text: typed }); }} />
      </>}
      <Txt size="xs" center color={t.c.muted}>{tr('Powered by {x}', { x: 'Sarvam Dictate, Token Factory, Bulbul' })}</Txt>
    </ScrollView>
  );
}
