import { useQueryClient } from '@tanstack/react-query';
import * as Haptics from 'expo-haptics';
import { router, useLocalSearchParams } from 'expo-router';
import { useEffect, useMemo, useState } from 'react';
import { Animated, Easing, Platform, useWindowDimensions, View } from 'react-native';
import { api } from '@/lib/api';
import { useT } from '@/lib/i18n';
import { useFamily, useMe, useQuests } from '@/lib/session';
import type { Reward, Unlocked } from '@/lib/types';
import { useTheme } from '@/theme';
import { Bar, Btn, Panel, Screen, Txt, useAction } from '@/ui';
import { useOwnWords } from '@/ui/bits';
import { Avatar, Icon, Thing } from '@/world/Pixel';
import { useReducedMotion } from '@/world/WorldView';

const COLORS = ['#FFB52E', '#C92F62', '#2F8F5B', '#8FD3E8', '#B388E8', '#F0507F'];
function Petal({ i, h }: { i: number; h: number }) {
  const [y] = useState(() => new Animated.Value(0));
  useEffect(() => { const a = Animated.timing(y, { toValue: 1, delay: (i * 67) % 900, duration: 1900 + ((i * 131) % 1300), easing: Easing.linear, useNativeDriver: Platform.OS !== 'web' }); a.start(); return () => a.stop(); }, [i, y]);
  const size = 6 + (i % 3) * 4;
  const st = useMemo(() => {
    const at = Array.from({ length: 19 }, (_, n) => n / 18);
    return { transform: [{ translateY: y.interpolate({ inputRange: [0, 1], outputRange: [-40, h] }) }, { translateX: y.interpolate({ inputRange: at, outputRange: at.map((v) => Math.sin(v * 9 + i) * 18) }) }], opacity: y.interpolate({ inputRange: [0, 0.9, 0.92, 1], outputRange: [1, 1, 0, 0] }) };
  }, [y, h, i]);
  return <Animated.View style={[{ position: 'absolute', left: `${(i * 41) % 100}%`, width: size, height: size, backgroundColor: COLORS[i % COLORS.length] }, st]} />;
}

/** A hat goes on, and the character screen opens to show it. A garden thing is placed in the garden. */
function Use({ u }: { u: Unlocked }) {
  const { t } = useT(), { me } = useFamily(), { reload } = useMe(), qc = useQueryClient(), { busy, run } = useAction(), wear = u.kind === 'accessory';
  return <Btn kind="warm" label={t(wear ? 'Wear it' : 'Place it')} busy={busy === 'use'} onPress={() => run('use', async () => {
    if (!wear) return router.replace('/garden');
    if (me.accessory_key !== u.key) { await api.setAvatar(me.avatar_key, u.key); await Promise.all([reload(), qc.invalidateQueries({ queryKey: ['family'] })]); }
    router.push('/character');
  })} />;
}

export default function Celebrate() {
  const p = useLocalSearchParams<{ r: string; title: string; icon?: string; who?: string; quest?: string }>(), t = useTheme(), { t: tr, say } = useT(), { me, members, rel } = useFamily(), { height } = useWindowDimensions(), still = useReducedMotion();
  const r = useMemo<Reward>(() => { try { const x = JSON.parse(p.r); return { ...x, xp: Number(x.xp) || 0, warmth: Number(x.warmth) || 0, unlocked: Array.isArray(x.unlocked) ? x.unlocked : [] }; } catch { return { xp: 0, warmth: 0 }; } }, [p.r]);
  const quests = useQuests().data, own = useOwnWords(p.quest ? quests?.find((q) => q.id === p.quest) : undefined, true);
  useEffect(() => { if (Platform.OS !== 'web') Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success).catch(() => {}); }, []);
  const waiting = r.awaiting_confirmation, score = r.warmth_score ?? rel?.warmth_score ?? 0;
  return (
    <View style={{ flex: 1, backgroundColor: t.c.bg }}>
      <Screen footer={<Btn big icon="home" label={tr('Back to the garden')} onPress={() => router.dismissTo('/')} />}>
        <View style={{ alignItems: 'center', gap: 10, paddingTop: 36 }}>
          <View style={{ flexDirection: 'row', alignItems: 'flex-end', gap: 6 }}>{(p.who ? members.filter((m) => m.id === me.id || m.display_name === p.who) : members).slice(0, 4).map((m) => <Avatar key={m.id} avatar={m.avatar_key} accessory={m.accessory_key} scale={7} />)}</View>
          <Txt role="header" display size="hero" center>{tr(waiting ? 'Sent for a yes' : 'Lovely!')}</Txt>
          <Txt center bold>{own ?? p.title}</Txt>{own ? <Txt center size="sm" color={t.c.muted}>{p.title}</Txt> : null}
          <Txt center color={t.c.muted}>{waiting ? tr('{name} will confirm it, then your rewards arrive.', { name: p.who ?? '' }) : r.limited ? tr("You have already collected today's rewards for this. It still counts to them.") : r.waiting_for && !r.warmth ? tr('When {name} answers too, the garden warms up.', { name: p.who ?? '' }) : r.warmth ? tr('Your garden feels it.') : ''}</Txt>
        </View>
        {!waiting && (r.xp > 0 || r.warmth > 0) ? <Panel>
          <View style={{ flexDirection: 'row', justifyContent: 'space-evenly', marginBottom: r.warmth ? 14 : 0 }}>
            {r.warmth > 0 ? <View style={{ alignItems: 'center' }}><Icon name="heart" size={44} accent="#F0507F" /><Txt display size="xl">+{r.warmth}</Txt><Txt size="xs" color={t.c.muted}>{tr('Warmth')}</Txt></View> : null}
            {r.xp > 0 ? <View style={{ alignItems: 'center' }}><Icon name="star" size={44} /><Txt display size="xl">+{r.xp}</Txt><Txt size="xs" color={t.c.muted}>XP</Txt></View> : null}
          </View>
          {r.warmth > 0 ? <Bar value={score} max={100} color="#F0507F" /> : null}
        </Panel> : null}
        {p.icon === 'phone' || p.icon === 'mic' ? <Panel><View style={{ flexDirection: 'row', alignItems: 'center', gap: 16 }}><Thing name={p.icon === 'phone' ? 'call-0' : 'voice-0'} scale={4} /><Txt bold style={{ flex: 1 }}>{tr('A new flower opened in your garden.')}</Txt><Btn kind="warm" label={tr('See it')} onPress={() => router.replace('/flowers')} /></View></Panel> : null}
        {r.unlocked?.map((u) => <Panel key={u.key} fill={t.c.soft}><View style={{ flexDirection: 'row', alignItems: 'center', gap: 16 }}><Thing name={u.key} scale={4} /><View style={{ flex: 1 }}><Txt size="xs" bold color={t.c.muted}>{tr('Unlocked')}</Txt><Txt display size="lg">{say(u.name)}</Txt></View><Use u={u} /></View></Panel>)}
      </Screen>
      {!still && !waiting ? <View pointerEvents="none" style={{ position: 'absolute', top: 0, left: 0, right: 0, bottom: 0, overflow: 'hidden' }}>{Array.from({ length: t.mode === 'comfort' ? 14 : 40 }, (_, i) => <Petal key={i} i={i} h={height} />)}</View> : null}
    </View>
  );
}
