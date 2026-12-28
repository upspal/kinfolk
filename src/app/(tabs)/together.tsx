import { useQueryClient } from '@tanstack/react-query';
import { router } from 'expo-router';
import { useState } from 'react';
import { View } from 'react-native';
import { api, upload } from '@/lib/api';
import { useT } from '@/lib/i18n';
import { useFamily, useRituals, useVoices } from '@/lib/session';
import { useTheme } from '@/theme';
import { Btn, Chip, Empty, Field, Load, Panel, Screen, Section, Sheet, Txt, useAction } from '@/ui';
import { celebrate, pickPhoto, VoiceRow } from '@/ui/bits';
import { Avatar, Icon } from '@/world/Pixel';

type Item = NonNullable<ReturnType<typeof useRituals>['data']>[number];
export default function Together() {
  const { t, say } = useT(), { partner, family, me } = useFamily(), rituals = useRituals(), voices = useVoices(), qc = useQueryClient(), { busy, run } = useAction();
  const [writing, setWriting] = useState<Item | null>(null), [text, setText] = useState('');
  const finish = (r: Awaited<ReturnType<typeof api.completeRitual>>, title: string) => { qc.invalidateQueries(); setWriting(null); setText(''); router.push({ pathname: '/celebrate', params: { r: JSON.stringify(r), title, who: partner?.display_name ?? '' } }); };
  const title = (r: Item) => say(r.title);
  const answer = (r: Item) => {
    if (r.response_kind === 'text') return setWriting(r);
    if (r.response_kind === 'voice') return router.push({ pathname: '/voice', params: { ritual: r.id, title: title(r) } });
    return run(r.id, async () => {
      const uri = await pickPhoto('library');
      if (!uri) return;
      const m = await api.shareMemory(family!.id, await upload(uri, family!.id, me.id, 'jpg'), title(r)), done = await api.completeRitual(r.id, { memory: m.id });
      finish({ ...done, xp: done.xp + m.xp, warmth: done.warmth + m.warmth, unlocked: [...(m.unlocked ?? []), ...(done.unlocked ?? [])] }, title(r));
    });
  };
  return (
    <Screen title={t('Small rituals')} back={false} refresh={async () => { await Promise.all([rituals.refetch(), voices.refetch()]); }}>
      <Txt>{t('Answer whenever it suits you.')}</Txt>
      <Load q={rituals}>{(all) => <>{all.map((r) => <RitualCard key={r.id} r={r} title={title(r)} busy={busy === r.id} onAnswer={partner ? () => answer(r) : undefined} />)}</>}</Load>
      <Section title={t('Voice messages')} />
      {partner ? <Btn icon="mic" kind="warm" label={t('Record a message')} onPress={() => router.push('/voice')} /> : null}
      <Load q={voices}>{(all) => all.length ? <>{all.slice(0, 20).map((v) => <VoiceRow key={v.id} v={v} />)}</> : <Empty icon="mic" text={t('No voice messages yet. A ten-second hello is plenty.')} />}</Load>
      <Sheet open={Boolean(writing)} onClose={() => setWriting(null)} title={writing ? title(writing) : ''}>
        <Field label={t('Your answer')} value={text} onChangeText={setText} multiline maxLength={500} />
        <Btn big label={t('Send')} icon="letter" disabled={text.trim().length < 2} busy={busy === 'text'} onPress={() => run('text', async () => finish(await api.completeRitual(writing!.id, { text }), title(writing!)))} />
      </Sheet>
    </Screen>
  );
}
function RitualCard({ r, title, busy, onAnswer }: { r: Item; title: string; busy: boolean; onAnswer?: () => void }) {
  const t = useTheme(), { t: tr, say } = useT(), { me, others, members } = useFamily(), mine = r.answers.some((a) => a.user_id === me.id);
  const theirs = others.filter((o) => r.answers.some((a) => a.user_id === o.id));
  const list = (who: typeof others) => who.map((o) => o.display_name).join(', ');
  return (
    <Panel fill={r.frequency === 'weekly' ? t.c.weekly : t.c.soft}>
      <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' }}><Txt size="xs" bold color={t.c.muted}>{tr(r.frequency === 'daily' ? 'Today' : 'This week')}</Txt>{mine ? <Chip icon="check" text={tr('Answered')} fill={t.c.veil} /> : null}</View>
      <View style={{ flexDirection: 'row', gap: 12, alignItems: 'center' }}><View style={{ flex: 1 }}><Txt role="header" display size="lg">{title}</Txt><Txt size="sm">{say(r.description)}</Txt></View><Icon name={{ photo: 'camera', voice: 'mic', text: 'letter' }[r.response_kind]} size={44} /></View>
      {/* Written answers open once you have answered too, so both stay spontaneous. */}
      {mine ? r.answers.filter((a) => a.response_text).map((a) => { const m = members.find((x) => x.id === a.user_id); return <View key={a.id} style={{ flexDirection: 'row', gap: 10, alignItems: 'center', marginTop: 10 }}><Avatar avatar={m?.avatar_key ?? 'leaf'} accessory={m?.accessory_key} scale={2} /><View style={{ flex: 1, backgroundColor: t.c.veil, padding: 10 }}><Txt size="sm">{a.response_text}</Txt></View></View>; }) : null}
      <Txt size="sm" color={t.c.muted} style={{ marginTop: 8 }}>{[theirs.length ? tr('{name} answered', { name: list(theirs) }) : '', theirs.length < others.length ? tr('Waiting for {name}, no rush', { name: list(others.filter((o) => !theirs.includes(o))) }) : ''].filter(Boolean).join(' · ')}</Txt>
      {!mine && onAnswer ? <Btn style={{ marginTop: 10 }} label={tr('Answer')} busy={busy} onPress={onAnswer} /> : null}
    </Panel>
  );
}
