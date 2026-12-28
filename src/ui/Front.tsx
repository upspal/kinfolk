import { router } from 'expo-router';
import { Children, type ReactNode } from 'react';
import { Platform, Pressable, useWindowDimensions, View } from 'react-native';
import { recording, useSound } from '@/lib/audio';
import { useT } from '@/lib/i18n';
import { useMe } from '@/lib/session';
import { useTheme } from '@/theme';
import { Icon } from '@/world/Pixel';
import { Btn, LookBtn, Txt } from '.';

/** The recordings live with the website (public/tour). They are a computer voice, never a real person's. */
export type Sample = 'hi' | 'en' | 'ask';
export function PlaySample({ id, label, kind }: { id: Sample; label: string; kind?: 'warm' | 'plain' }) {
  const s = useSound(`sample-${id}`), { t } = useT();
  if (Platform.OS !== 'web') return null;
  return <Btn kind={kind ?? 'plain'} style={{ alignSelf: 'flex-start' }} icon={s.state === 'playing' ? 'stop' : id === 'en' ? 'speaker' : 'play'} busy={s.state === 'loading'} label={s.state === 'playing' ? t('Stop') : label} onPress={() => { s.playMade(async () => recording(`maa-${id}`)).catch(() => {}); }} />;
}
export const useWide = () => useWindowDimensions().width >= 900;
/** Side by side on a computer, one above the other on a phone. */
export function Columns({ children, gap = 24, center }: { children: ReactNode; gap?: number; center?: boolean }) {
  const wide = useWide();
  return <View style={{ flexDirection: wide ? 'row' : 'column', alignItems: wide && center ? 'center' : 'stretch', gap }}>{Children.map(children, (c) => <View style={wide ? { flex: 1 } : null}>{c}</View>)}</View>;
}
export function TextLink({ label, onPress }: { label: string; onPress: () => void }) {
  const t = useTheme();
  return <Pressable accessibilityRole="link" onPress={onPress} style={{ minHeight: t.touch, justifyContent: 'center' }}><Txt bold size="sm" style={{ textDecorationLine: 'underline' }}>{label}</Txt></Pressable>;
}
export const Rule = () => { const t = useTheme(); return <View style={{ height: t.border, backgroundColor: t.c.line }} />; };
export function Home() {
  const { session } = useMe();
  return <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}><Pressable accessibilityRole="link" accessibilityLabel="Kinfolk" onPress={() => router.replace(session ? '/' : '/sign-in')} style={{ flexDirection: 'row', alignItems: 'center', gap: 10, minHeight: 48 }}><Icon name="heart" size={28} accent="#F0507F" /><Txt display size="xl">Kinfolk</Txt></Pressable><LookBtn size={33} /></View>;
}
