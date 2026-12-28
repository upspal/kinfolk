import { useQueryClient } from '@tanstack/react-query';
import { router } from 'expo-router';
import { useWindowDimensions, View } from 'react-native';
import { api } from '@/lib/api';
import { useT } from '@/lib/i18n';
import { useCatalog, useFamily, useFlowers, useItems } from '@/lib/session';
import type { Unlockable } from '@/lib/types';
import { useTheme } from '@/theme';
import { Btn, Load, Panel, Screen, Section, Txt, useAction } from '@/ui';
import { Icon, Thing } from '@/world/Pixel';
import { WorldView } from '@/world/WorldView';

export default function Garden() {
  const t = useTheme(), { t: tr, say } = useT(), { me, others, rel, family, progress } = useFamily(), catalog = useCatalog(), flowers = useFlowers(), items = useItems(), qc = useQueryClient(), { busy, run } = useAction();
  const width = Math.min(useWindowDimensions().width, 560), placed = items.data ?? [];
  const row = (u: Unlockable) => {
    const have = u.unlock_by === 'warmth' ? rel?.peak_warmth ?? 0 : progress?.total_xp ?? 0, open = have >= u.threshold, on = placed.includes(u.key);
    return (
      <Panel key={u.key} fill={open ? t.c.card : t.c.sunk}>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 14 }}>
          <View style={{ width: 62, alignItems: 'center', opacity: open ? 1 : 0.35 }}>{u.key === 'fairy_lights' ? <Icon name="sun" size={44} /> : <Thing name={u.key} scale={3.4} />}</View>
          <View style={{ flex: 1 }}><Txt bold>{say(u.name)}</Txt><Txt size="xs" color={t.c.muted}>{on ? tr('Placed') : tr(u.unlock_by === 'warmth' ? 'at {n} warmth' : 'at {n} XP', { n: u.threshold })}</Txt></View>
          {open || on ? <Btn kind={on ? 'plain' : 'warm'} label={tr(on ? 'Put away' : 'Place it')} busy={busy === u.key} onPress={() => run(u.key, async () => { await api.toggleItem(family!.id, u.key); await qc.invalidateQueries({ queryKey: ['items'] }); })} /> : null}
        </View>
      </Panel>
    );
  };
  return (
    <Screen title={tr('Your garden')}>
      <View style={{ marginHorizontal: -t.pad }}><WorldView width={width} warmth={rel?.warmth_score ?? 30} people={[me, ...others]} items={placed} crop={14} onFlower={(at) => router.push(`/flowers?at=${at}`)} flowers={flowers.data?.map((x) => ({ ...x, label: tr('Flowers that remember') }))} /></View>
      {flowers.data?.length ? <Btn kind="warm" icon="leaf" label={tr('Flowers that remember')} onPress={() => router.push('/flowers')} /> : null}
      <Load q={catalog}>{(all) => { const things = all.filter((u) => u.kind !== 'accessory'); return <>
        <Section title={tr('Warmth')} /><Txt size="sm" color={t.c.muted}>{tr('Shared warmth opens these for both of you.')}</Txt>{things.filter((u) => u.unlock_by === 'warmth').map(row)}
        <Section title={tr('My XP')} /><Txt size="sm" color={t.c.muted}>{tr('Your own XP opens these.')}</Txt>{things.filter((u) => u.unlock_by === 'xp').map(row)}
      </>; }}</Load>
    </Screen>
  );
}
