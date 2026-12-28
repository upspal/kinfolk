import { View } from 'react-native';
import { ago, useT } from '@/lib/i18n';
import { useCatalog, useFamily, useRules, useWarmthEvents } from '@/lib/session';
import { useTheme } from '@/theme';
import { Bar, Chip, Choice, Empty, Load, Panel, Screen, Section, Txt } from '@/ui';
import { Icon, Thing } from '@/world/Pixel';
import { warmthWord } from '@/world/scene';

const NAMES: Record<string, [string, string]> = { welcome: ['home', 'You found each other'], decay: ['leaf', 'A quiet day'], call: ['phone', 'A phone call'], voice_message: ['mic', 'A voice message'], photo: ['camera', 'A shared photo'], memory_note: ['book', 'Write a memory'], ritual_daily: ['sun', 'Small rituals'], ritual_weekly: ['sun', 'A weekly ritual, both of you'] };
const nameOf = (type: string) => NAMES[type] ?? ['scroll', 'A finished quest'];
export default function Warmth() {
  const t = useTheme(), { t: tr, say, locale } = useT(), { rel, peak, partner, others, choose, nameOf: who } = useFamily(), events = useWarmthEvents(rel?.id), rules = useRules().data, next = useCatalog().data?.find((u) => u.unlock_by === 'warmth' && u.threshold > peak);
  if (!rel) return <Screen title={tr('Warmth')}><Empty icon="heart" text={tr('Share this code. Your garden starts growing when they arrive.')} /></Screen>;
  const grow: [string, number | undefined][] = [['call', rules?.call.warmth], ['ritual_weekly', rules?.ritual_weekly.warmth], ['voice_message', rules?.voice_message.warmth], ['photo', rules?.photo.warmth]];
  return (
    <Screen title={tr('Warmth')}>
      {others.length > 1 ? <Choice value={partner.id} onChange={choose} options={others.map((o) => ({ value: o.id, label: o.display_name }))} /> : null}
      <Panel>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 16, marginBottom: 12 }}><Icon name="heart" size={66} accent="#F0507F" /><View><Txt display size="hero">{rel.warmth_score}</Txt><Txt>{say(warmthWord(rel.warmth_score)[0])}</Txt></View></View>
        <Bar value={rel.warmth_score} max={100} color="#F0507F" height={20} />
        <View style={{ flexDirection: 'row', gap: 8, marginTop: 12, flexWrap: 'wrap' }}><Chip icon="sun" text={`${rel.current_streak} ${tr('days together')}`} /></View>
      </Panel>
      {next ? <Panel fill={t.c.soft}><View style={{ flexDirection: 'row', alignItems: 'center', gap: 16 }}><Thing name={next.key} scale={4} /><View style={{ flex: 1 }}><Txt bold>{tr('Next: {name}', { name: say(next.name) })}</Txt><Txt size="sm" color={t.c.muted}>{tr('at {n} warmth', { n: next.threshold })}</Txt></View></View></Panel> : null}
      <Section title={tr('How warmth grows')} />
      <Panel>
        {grow.map(([k, w]) => <View key={k} style={{ flexDirection: 'row', alignItems: 'center', gap: 12, minHeight: 40 }}><Icon name={nameOf(k)[0]} /><Txt style={{ flex: 1 }}>{tr(nameOf(k)[1])}</Txt><Txt bold>+{w ?? ''}</Txt></View>)}
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12, minHeight: 40 }}><Icon name="scroll" /><Txt style={{ flex: 1 }}>{tr('A finished quest')}</Txt><Txt bold>+{rules ? `${rules.quest_easy.warmth} - ${rules.quest_hard.warmth}` : ''}</Txt></View>
        <Txt size="sm" color={t.c.muted} style={{ marginTop: 8 }}>{tr('Quiet days are fine. Warmth never drops, and there is nothing to keep up with.')}</Txt>
      </Panel>
      <Section title={tr('Recent warmth')} />
      <Load q={events}>{(list) => <View style={{ gap: 6 }}>{list.map((e) => <View key={e.id} style={{ flexDirection: 'row', alignItems: 'center', gap: 12, minHeight: 42 }}><Icon name={nameOf(e.event_type)[0]} /><View style={{ flex: 1 }}><Txt size="sm" bold>{tr(nameOf(e.event_type)[1])}</Txt><Txt size="xs" color={t.c.muted}>{[e.actor_id && e.event_type !== 'welcome' ? who(e.actor_id) : '', ago(e.created_at, tr, locale)].filter(Boolean).join(', ')}</Txt></View><Txt bold color={e.points > 0 ? t.c.primary : t.c.muted}>{e.points > 0 ? `+${e.points}` : e.points}</Txt></View>)}</View>}</Load>
    </Screen>
  );
}
