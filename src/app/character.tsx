import { useQueryClient } from '@tanstack/react-query';
import { useState } from 'react';
import { Pressable, View } from 'react-native';
import { api } from '@/lib/api';
import { useT } from '@/lib/i18n';
import { useCatalog, useFamily, useMe } from '@/lib/session';
import { useTheme } from '@/theme';
import { Load, Panel, Screen, Section, Txt, useAction } from '@/ui';
import { Avatar } from '@/world/Pixel';
import { AVATARS } from '@/world/sprites';

/** Who you are in the garden, and what you wear. Every tap is kept at once; the server checks that a hat is really unlocked. */
export default function Character() {
  const t = useTheme(), { t: tr, say } = useT(), { me, progress } = useFamily(), { reload } = useMe(), catalog = useCatalog(), qc = useQueryClient(), { run } = useAction();
  const [trying, setTrying] = useState<[string, string | null] | null>(null), [avatar, wearing] = trying ?? [me.avatar_key, me.accessory_key], xp = progress?.total_xp ?? 0;
  const keep = (a: string, w: string | null) => run('keep', async () => {
    setTrying([a, w]);
    try { await api.setAvatar(a, w); await Promise.all([reload(), qc.invalidateQueries({ queryKey: ['family'] })]); } finally { setTrying(null); }
  });
  const tile = (key: string, label: string, on: boolean, person: string, wears: string | null, pick: () => void, needs?: number) => (
    <Pressable key={key} accessibilityRole="radio" accessibilityLabel={needs ? `${label}, ${tr('at {n} XP', { n: needs })}` : label} aria-checked={on} aria-disabled={Boolean(needs)} disabled={Boolean(needs)} onPress={pick} style={{ width: '31%', minWidth: 96, flexGrow: 1 }}>
      <Panel pad={false} fill={needs ? t.c.sunk : on ? t.c.soft : t.c.card} edge={on ? t.c.ink : t.c.idle}>
        <View style={{ alignItems: 'center', justifyContent: 'flex-end', gap: 4, minHeight: 104, paddingVertical: 10, paddingHorizontal: 6 }}>
          <View style={{ opacity: needs ? 0.4 : 1 }}><Avatar avatar={person} accessory={wears} scale={4} /></View>
          {wears === null && key !== 'none' ? null : <Txt size="xs" bold center>{label}</Txt>}
          {needs ? <Txt size="xs" center color={t.c.muted}>{tr('at {n} XP', { n: needs })}</Txt> : null}
        </View>
      </Panel>
    </Pressable>
  );
  const grid = { flexDirection: 'row', flexWrap: 'wrap', gap: 10 } as const;
  return (
    <Screen title={tr('Your character')}>
      <Panel fill={t.c.soft}><View style={{ alignItems: 'center', paddingVertical: 8 }}><Avatar avatar={avatar} accessory={wearing} scale={11} /></View></Panel>
      <Section title={tr('Something to wear')} /><Txt size="sm" color={t.c.muted}>{tr('Your own XP opens these.')}</Txt>
      <Load q={catalog}>{(all) => <View accessibilityRole="radiogroup" accessibilityLabel={tr('Something to wear')} style={grid}>
        {tile('none', tr('None'), !wearing, avatar, null, () => keep(avatar, null))}
        {all.filter((u) => u.kind === 'accessory').map((u) => tile(u.key, say(u.name), wearing === u.key, avatar, u.key, () => keep(avatar, u.key), xp >= u.threshold ? undefined : u.threshold))}
      </View>}</Load>
      <Section title={tr('Pick your character')} />
      <View accessibilityRole="radiogroup" accessibilityLabel={tr('Pick your character')} style={grid}>{AVATARS.map((a) => tile(a, a, avatar === a, a, null, () => keep(a, wearing)))}</View>
    </Screen>
  );
}
