import { useQueryClient } from '@tanstack/react-query';
import { useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import { Pressable, View } from 'react-native';
import { api, upload } from '@/lib/api';
import { useSound } from '@/lib/audio';
import { useT, when } from '@/lib/i18n';
import { speechLocale } from '@/lib/languages';
import { useFamily, useQuests } from '@/lib/session';
import type { Objective, Quest } from '@/lib/types';
import { useTheme } from '@/theme';
import { Bar, Btn, Chip, Empty, Field, Load, Panel, Screen, Sheet, Txt, useAction, useToast, leave } from '@/ui';
import { CATEGORY, celebrate, DIFFICULTY, Photo, pickPhoto, questState, useOwnWords } from '@/ui/bits';
import { Avatar, Icon } from '@/world/Pixel';

export default function QuestScreen() {
  const { id } = useLocalSearchParams<{ id: string }>(), q = useQuests(), { t } = useT();
  return <Load q={q}>{(all) => { const x = all.find((y) => y.id === id); return x ? <Detail q={x} /> : <Screen title={t('Quest journal')}><Empty icon="scroll" text={t('err.invalid_status')} /></Screen>; }}</Load>;
}

function Detail({ q }: { q: Quest }) {
  const t = useTheme(), { t: tr, lang, locale } = useT(), { me, members, family, nameOf } = useFamily(), qc = useQueryClient(), toast = useToast();
  const { busy, run } = useAction(), sound = useSound(`quest-${q.id}`), c = CATEGORY[q.category];
  const [sheet, setSheet] = useState<'later' | 'done' | null>(null), [note, setNote] = useState(''), [photo, setPhoto] = useState<string | null>(null), [translated, setTranslated] = useState('');
  const mine = q.assigned_to === me.id, by = members.find((m) => m.id === q.created_by), steps = q.quest_objectives.slice().sort((a, b) => a.position - b.position);
  const own = useOwnWords(q, mine);
  const active = ['pending', 'accepted', 'in_progress', 'expired'].includes(q.status), confirm = q.status === 'completed' && q.requires_confirmation;
  const refresh = () => qc.invalidateQueries({ queryKey: ['quests'] });
  const done = Array.isArray(q.quest_completions) ? q.quest_completions[0] : q.quest_completions;
  const spoken = [q.title, q.description, ...steps.map((s) => s.description)].filter(Boolean).join('. ');
  const tick = (o: Objective) => run(`tick-${o.id}`, async () => {
    qc.setQueriesData<Quest[]>({ queryKey: ['quests'] }, (all) => all?.map((x) => x.id === q.id ? { ...x, quest_objectives: x.quest_objectives.map((y) => y.id === o.id ? { ...y, is_completed: !o.is_completed } : y) } : x));
    try { await api.setObjective(o.id, !o.is_completed); } finally { await refresh(); }
  });
  const complete = () => run('done', async () => {
    const proof = photo ? await upload(photo, family!.id, me.id, 'jpg') : null;
    const r = await api.complete(q.id, note, proof);
    setSheet(null); qc.invalidateQueries();
    celebrate(r, q.title, { quest: q.id, icon: c.icon, who: nameOf(q.created_by) });
  });
  const later = (days: number) => run('later', async () => {
    const d = new Date();
    if (days === 0) d.setHours(d.getHours() < 18 ? 18 : d.getHours() + 2, 0, 0, 0); else { d.setDate(d.getDate() + days); d.setHours(10, 0, 0, 0); }
    await api.postpone(q.id, d); setSheet(null); await refresh(); toast(when(d.toISOString(), tr, locale)); leave();
  });
  const footer = mine && active ? (
    q.status === 'pending' || q.status === 'expired' ? <>
      <Btn big label={tr('I will do it')} icon="check" busy={busy === 'accept'} onPress={() => run('accept', async () => { await api.accept(q.id); await refresh(); })} />
      <View style={{ flexDirection: 'row', gap: 8 }}><Btn style={{ flex: 1 }} kind="plain" label={tr('Not now')} onPress={() => setSheet('later')} /><Btn style={{ flex: 1 }} kind="plain" label={tr('Mark as done')} onPress={() => setSheet('done')} /></View>
    </> : <><Btn big label={tr('Mark as done')} icon="check" onPress={() => setSheet('done')} /><Btn kind="quiet" label={tr('Not now')} onPress={() => setSheet('later')} /></>
  ) : !mine && confirm ? <>
    <Btn big icon="heart" label={tr('All good, thank you!')} busy={busy === 'yes'} onPress={() => run('yes', async () => { const r = await api.verify(q.id, true); qc.invalidateQueries(); celebrate({ ...r, xp: 0 }, q.title, { icon: c.icon }); })} />
    <Btn kind="quiet" label={tr('Not quite yet')} busy={busy === 'no'} onPress={() => run('no', async () => { await api.verify(q.id, false); await refresh(); leave(); })} />
  </> : undefined;
  return (
    <Screen title={tr(c.label)} footer={footer}>
      <Panel pad={false}>
        <View style={{ backgroundColor: c.tint, flexDirection: 'row', alignItems: 'flex-end', justifyContent: 'space-between', paddingHorizontal: 18, paddingTop: 14 }}>
          <View style={{ paddingBottom: 14 }}><Icon name={c.icon} size={66} accent={t.c.paper} /></View>
          {by ? <Avatar avatar={by.avatar_key} accessory={by.accessory_key} scale={4.4} /> : null}
        </View>
        <View style={{ padding: t.pad, gap: 10, borderTopWidth: t.border, borderColor: t.c.line }}>
          <Txt size="sm" bold color={t.c.muted}>{mine ? tr('From {name}', { name: nameOf(q.created_by) }) : tr('For {name}', { name: nameOf(q.assigned_to) })}  ·  {tr(questState(q))}</Txt>
          <Txt role="header" bold size="xl" style={{ lineHeight: t.size.xl * 1.25 }}>{own ?? q.title}</Txt>
          {own ? <Txt color={t.c.muted}>{q.title}</Txt> : null}
          {q.description ? <Txt>{q.description}</Txt> : null}
          {translated ? <View style={{ backgroundColor: t.c.sunk, padding: 12 }}><Txt>{translated}</Txt></View> : null}
          <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 6 }}>
            <Chip text={tr(DIFFICULTY[q.difficulty])} /><Chip icon="star" text={`${q.xp_reward} XP`} /><Chip icon="heart" accent="#F0507F" text={`+${q.warmth_reward} ${tr('Warmth')}`} />
            {q.due_date ? <Chip icon="clock" text={when(q.due_date, tr, locale)} /> : null}{q.location ? <Chip icon="pin" text={q.location} /> : null}
          </View>
          <View style={{ flexDirection: 'row', gap: 8, flexWrap: 'wrap' }}>
            <Btn kind="plain" icon={sound.state === 'playing' ? 'stop' : 'speaker'} busy={sound.state === 'loading'} label={tr(sound.state === 'playing' ? 'Stop' : 'Listen')} onPress={() => sound.read('quest', q.id, spoken, speechLocale(spoken, locale))} />
            {!translated && !(own && spoken === q.title) && by && by.preferred_language !== lang ? <Btn kind="plain" label={tr('Translate')} busy={busy === 'tr'} onPress={() => run('tr', async () => setTranslated((await api.translate('quest', q.id)).text))} /> : null}
          </View>
        </View>
      </Panel>
      {q.attachment_url ? <Panel pad={false}><Photo path={q.attachment_url} /></Panel> : null}
      {steps.length ? <Panel>
        <Txt role="header" display size="lg">{tr('Checklist')}</Txt>
        <View style={{ marginVertical: 8 }}><Bar value={steps.filter((s) => s.is_completed).length} max={steps.length} color={t.c.primary} /></View>
        {steps.map((s) => (
          <Pressable key={s.id} disabled={!mine || !active || q.status === 'expired'} accessibilityRole="checkbox" accessibilityLabel={s.description} aria-checked={s.is_completed} onPress={() => tick(s)} style={{ flexDirection: 'row', alignItems: 'center', gap: 12, minHeight: t.touch }}>
            <Panel pad={false} fill={s.is_completed ? t.c.primary : t.c.card}><View style={{ width: t.icon + 6, height: t.icon + 6, alignItems: 'center', justifyContent: 'center' }}>{s.is_completed ? <Icon name="check" color="#FFF" /> : null}</View></Panel>
            <Txt style={{ flex: 1, textDecorationLine: s.is_completed ? 'line-through' : 'none' }} color={s.is_completed ? t.c.muted : t.c.ink}>{s.description}</Txt>
          </Pressable>
        ))}
      </Panel> : null}
      {done?.completion_note ? <Panel fill={t.c.soft}><Txt size="sm" bold color={t.c.muted}>{nameOf(q.assigned_to)}</Txt><Txt>{done.completion_note}</Txt></Panel> : null}
      {done?.proof_url ? <Panel pad={false}><Photo path={done.proof_url} /></Panel> : null}
      {!mine && active ? <Btn kind="danger" label={tr('Cancel this quest')} busy={busy === 'cancel'} onPress={() => run('cancel', async () => { await api.cancel(q.id); await refresh(); leave(); })} /> : null}
      <Sheet open={sheet === 'later'} onClose={() => setSheet(null)} title={tr('When suits you?')}>
        {([['This evening', 0], ['Tomorrow', 1], ['In 3 days', 3], ['Next week', 7]] as const).map(([l, d]) => <Btn key={l} kind="plain" label={tr(l)} onPress={() => later(d)} disabled={busy === 'later'} />)}
      </Sheet>
      <Sheet open={sheet === 'done'} onClose={() => setSheet(null)} title={tr('Finish quest')}>
        <Btn big icon="check" label={tr('Finish quest')} busy={busy === 'done'} onPress={complete} />
        <Field label={tr('Add a note (optional)')} value={note} onChangeText={setNote} multiline maxLength={500} />
        <Btn kind="plain" icon={photo ? 'check' : 'camera'} label={tr(photo ? 'Photo added' : 'Add a photo (optional)')} onPress={() => run('pick', async () => { const p = await pickPhoto('library'); if (p) setPhoto(p); })} />
      </Sheet>
    </Screen>
  );
}
