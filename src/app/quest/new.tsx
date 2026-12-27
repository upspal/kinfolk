import { useQueryClient } from '@tanstack/react-query';
import { router, useLocalSearchParams } from 'expo-router';
import { useEffect, useRef, useState } from 'react';
import { View } from 'react-native';
import { api, AppError, upload } from '@/lib/api';
import { useT, when } from '@/lib/i18n';
import { useFamily, useRules } from '@/lib/session';
import type { Category, Difficulty, Draft } from '@/lib/types';
import { useTheme } from '@/theme';
import { Btn, Chip, Choice, Field, IconBtn, Panel, Screen, Txt, useAction, useToast } from '@/ui';
import { CATEGORY, DIFFICULTY, pickPhoto } from '@/ui/bits';
import { Recorder } from '@/ui/Recorder';
import { Icon } from '@/world/Pixel';

const EMPTY: Draft = { title: '', description: '', category: 'errand', difficulty: 'easy', due_date: null, location: null, objectives: [] };
const inDays = (n: number, h: number) => { const d = new Date(); d.setDate(d.getDate() + n); d.setHours(h, 0, 0, 0); return d; };
const evening = () => { const d = inDays(0, 18); return d.getTime() > Date.now() + 1800e3 ? d : new Date(new Date().setHours(23, 59, 0, 0)); };

export default function NewQuest() {
  const t = useTheme(), { t: tr, locale } = useT(), { id: home, me, family, others, partner } = useFamily(), rules = useRules().data, qc = useQueryClient(), toast = useToast(), { busy, run } = useAction();
  const [step, setStep] = useState<'say' | 'thinking' | 'reading' | 'form'>('say'), [d, setD] = useState<Draft>(EMPTY), [heard, setHeard] = useState<{ text: string; understood: boolean; read?: boolean } | null>(null);
  const [to, setTo] = useState(partner?.id ?? ''), [when_, setWhen] = useState('none'), [item, setItem] = useState('');
  const [confirm, setConfirm] = useState(false), [recurrence, setRecurrence] = useState<'none' | 'weekly' | 'monthly'>('none'), [photo, setPhoto] = useState<string | null>(null), [more, setMore] = useState(false);
  const up = (x: Partial<Draft>) => setD((v) => ({ ...v, ...x }));
  const spoke = (uri: string) => run('say', async () => {
    setStep('thinking');
    try {
      const path = await upload(uri, home!, me.id, 'm4a');
      const r = await api.voiceToQuest(home!, { audio_path: path });
      setD(r.draft); setWhen(r.draft.due_date ? 'heard' : 'none'); setHeard({ text: r.transcript, understood: r.understood }); setStep('form');
    } catch (e) { setStep(e instanceof AppError && ['ai_not_configured', 'daily_ai_limit'].includes(e.code) ? 'form' : 'say'); throw e; }
  });
  // The cat may bring the words along.
  const { say, to: whom } = useLocalSearchParams<{ say?: string; to?: string }>(), brought = useRef(false);
  useEffect(() => {
    if (!say || !home || brought.current) return;
    brought.current = true; if (whom) setTo(String(whom));
    run('say', async () => {
      setStep('thinking');
      try {
        const r = await api.voiceToQuest(home, { text: String(say) });
        setD(r.draft); setWhen(r.draft.due_date ? 'heard' : 'none'); setHeard({ text: r.transcript, understood: r.understood });
      } catch (e) { up({ title: String(say).slice(0, 120) }); throw e; } finally { setStep('form'); }
    });
  }, [say, home]); // eslint-disable-line react-hooks/exhaustive-deps
  const snap = (from: 'camera' | 'library') => run(`snap-${from}`, async () => {
    const uri = await pickPhoto(from);
    if (!uri) return;
    setStep('reading');
    try {
      const r = await api.voiceToQuest(home!, { image_path: await upload(uri, home!, me.id, 'jpg') });
      setD(r.draft); setWhen(r.draft.due_date ? 'heard' : 'none'); setHeard({ text: r.transcript, understood: r.understood, read: true }); setPhoto(uri); setStep('form');
    } catch (e) { setStep(e instanceof AppError && ['ai_not_configured', 'daily_ai_limit'].includes(e.code) ? 'form' : 'say'); throw e; }
  });
  const dates: Record<string, Date | null> = { none: null, today: evening(), tomorrow: inDays(1, 18), d3: inDays(3, 18), week: inDays(7, 18), heard: d.due_date ? new Date(d.due_date) : null };
  const rule = rules?.[`quest_${d.difficulty}`];
  const send = () => run('send', async () => {
    const attachment = photo ? await upload(photo, family!.id, me.id, 'jpg') : null;
    const objectives = item.trim() ? [...d.objectives, item.trim()] : d.objectives;
    await api.createQuest({ family: family!.id, assignedTo: to || partner!.id, title: d.title, description: d.description, category: d.category, difficulty: d.difficulty, due: dates[when_]?.toISOString() ?? null, location: d.location ?? undefined, objectives, confirm, recurrence, attachment, source: heard && !heard.read ? 'voice' : 'manual' });
    await qc.invalidateQueries({ queryKey: ['quests'] });
    toast(tr('Quest sent to {name}', { name: others.find((o) => o.id === to)?.display_name ?? partner!.display_name })); router.back();
  });
  const add = () => { if (item.trim()) { up({ objectives: [...d.objectives, item.trim()].slice(0, 20) }); setItem(''); } };

  if (step !== 'form') return (
    <Screen title={tr('What do you need?')}>
      {step !== 'say' ? <View style={{ paddingVertical: 60, gap: 16 }}><Txt center display size="lg">{tr(step === 'reading' ? 'Reading your list...' : 'Making a quest from your words...')}</Txt></View> : <>
        <Recorder onDone={spoke} idleText={tr('Just talk, like you would on the phone.')} />
        <Panel fill={t.c.soft}><Txt center>{tr('"Beta, bring my medicines this evening."')}</Txt></Panel>
        <Panel><View style={{ flexDirection: 'row', alignItems: 'center', gap: 12, marginBottom: 12 }}><Icon name="scroll" size={34} /><View style={{ flex: 1 }}><Txt bold>{tr('Have a written list?')}</Txt><Txt size="sm" color={t.c.muted}>{tr('A shopping list or a prescription works, even by hand.')}</Txt></View></View>
          <View style={{ flexDirection: 'row', gap: 8 }}><Btn style={{ flex: 1 }} kind="plain" icon="camera" label={tr('Take a photo')} onPress={() => snap('camera')} /><Btn style={{ flex: 1 }} kind="plain" icon="book" label={tr('Choose a photo')} onPress={() => snap('library')} /></View></Panel>
        <Btn kind="plain" label={tr('Type it')} onPress={() => setStep('form')} />
      </>}
    </Screen>
  );
  return (
    <Screen title={tr(heard ? 'Is this right?' : 'New quest')} footer={<Btn big icon="letter" label={tr('Send quest')} disabled={!d.title.trim() || !partner} busy={busy === 'send'} onPress={send} />}>
      {heard ? <Panel fill={t.c.soft}><Txt size="xs" bold color={t.c.muted}>{tr(heard.read ? 'On your list' : 'You said')}</Txt><Txt>{heard.text}</Txt>{heard.understood ? null : <Txt size="sm" bold style={{ marginTop: 6 }}>{tr('We kept your words as they are. Please check the details.')}</Txt>}</Panel>
        : <Btn kind="warm" icon="mic" label={tr('Say it')} onPress={() => setStep('say')} />}
      <Field label={tr('Quest title')} value={d.title} onChangeText={(title) => up({ title })} placeholder={tr('Buy vegetables')} maxLength={120} />
      {others.length > 1 ? <Choice label={tr('Who is it for?')} value={to} onChange={setTo} options={others.map((o) => ({ value: o.id, label: o.display_name }))} /> : null}
      <Choice<Category> label={tr('What kind?')} value={d.category} onChange={(category) => up({ category })} options={(Object.keys(CATEGORY) as Category[]).map((k) => ({ value: k, label: tr(CATEGORY[k].label), icon: CATEGORY[k].icon }))} />
      <Choice label={tr('When?')} value={when_} onChange={setWhen} options={[...(d.due_date ? [{ value: 'heard', label: when(d.due_date, tr, locale), icon: 'clock' }] : []), { value: 'none', label: tr('No deadline') }, { value: 'today', label: tr('by tonight') }, { value: 'tomorrow', label: tr('Tomorrow') }, { value: 'd3', label: tr('In 3 days') }, { value: 'week', label: tr('Next week') }]} />
      <Choice<Difficulty> label={tr('How big?')} value={d.difficulty} onChange={(difficulty) => up({ difficulty })} options={(Object.keys(DIFFICULTY) as Difficulty[]).map((k) => ({ value: k, label: tr(DIFFICULTY[k]) }))} />
      {rule ? <View style={{ flexDirection: 'row', gap: 6 }}><Chip icon="star" text={`${rule.xp} XP`} /><Chip icon="heart" accent="#F0507F" text={`+${d.category === 'together' ? Math.max(rule.warmth, Math.min(rules!.family_activity.warmth, rule.xp - 1)) : rule.warmth} ${tr('Warmth')}`} /></View> : null}
      <Txt bold size="sm">{tr('Checklist')}</Txt>
      {d.objectives.map((o, i) => <View key={`${o}-${i}`} style={{ flexDirection: 'row', alignItems: 'center' }}><Txt style={{ flex: 1 }}>{o}</Txt><IconBtn icon="close" label={`${tr('Delete')} ${o}`} onPress={() => up({ objectives: d.objectives.filter((_, j) => j !== i) })} /></View>)}
      <View style={{ flexDirection: 'row', alignItems: 'flex-end', gap: 8 }}><View style={{ flex: 1 }}><Field label={tr('Add an item')} value={item} onChangeText={setItem} onSubmitEditing={add} submitBehavior="submit" maxLength={120} /></View><IconBtn icon="plus" label={tr('Add an item')} onPress={add} /></View>
      {more || heard ? <>
        <Field label={tr('A few more words (optional)')} value={d.description} onChangeText={(description) => up({ description })} multiline maxLength={500} />
        <Field label={tr('Where? (optional)')} value={d.location ?? ''} onChangeText={(location) => up({ location })} maxLength={120} />
      </> : null}
      {more ? <>
        <Choice label={tr('Repeat')} value={recurrence} onChange={setRecurrence} options={[{ value: 'none', label: tr('Once') }, { value: 'weekly', label: tr('Every week') }, { value: 'monthly', label: tr('Every month') }]} />
        <Btn kind={confirm ? 'warm' : 'plain'} icon={confirm ? 'check' : undefined} label={tr('Let me confirm when it is done')} onPress={() => setConfirm(!confirm)} />
        <Btn kind="plain" icon={photo ? 'check' : 'camera'} label={tr(photo ? 'Photo added' : 'Attach a photo')} onPress={() => run('pick', async () => { const p = await pickPhoto('library'); if (p) setPhoto(p); })} />
      </> : <Btn kind="quiet" label={tr('More options')} onPress={() => setMore(true)} />}
    </Screen>
  );
}
