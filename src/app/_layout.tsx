import { Baloo2_500Medium } from '@expo-google-fonts/baloo-2/500Medium';
import { Baloo2_700Bold } from '@expo-google-fonts/baloo-2/700Bold';
import { Jersey15_400Regular } from '@expo-google-fonts/jersey-15/400Regular';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { useFonts } from 'expo-font';
import { router, Stack } from 'expo-router';
import * as Notifications from 'expo-notifications';
import * as SplashScreen from 'expo-splash-screen';
import { StatusBar } from 'expo-status-bar';
import { useEffect, useState } from 'react';
import { ActivityIndicator, Platform, useWindowDimensions, View } from 'react-native';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { useT, useWords } from '@/lib/i18n';
import { SessionProvider, useLive, useMe } from '@/lib/session';
import { isConfigured } from '@/lib/supabase';
import { Catch } from '@/ui/Catch';
import { Helper } from '@/ui/Helper';
import { Ringing } from '@/ui/Ringing';
import { ThemeProvider, useTheme } from '@/theme';
import { COMFORT_FONTS } from '@/theme/scripts';
import { Empty, Failed, Loading, Screen, ToastProvider, Txt } from '@/ui';
import { WorldView } from '@/world/WorldView';

SplashScreen.preventAutoHideAsync().catch(() => {});

function usePushTaps(on: boolean) {
  useEffect(() => {
    if (!on || Platform.OS === 'web') return;
    const s = Notifications.addNotificationResponseReceivedListener((r) => {
      const d = r.notification.request.content.data as { type?: string; id?: string };
      if (d.type?.startsWith('quest') && d.id) router.push(`/quest/${d.id}`);
      else router.push('/notifications');
    });
    return () => s.remove();
  }, [on]);
}

/** Something to look at while a demo garden is made. */
function Planting() {
  const t = useTheme(), { t: tr } = useT(), width = Math.min(useWindowDimensions().width, 560);
  return <View accessibilityLiveRegion="polite" style={{ flex: 1, backgroundColor: t.c.bg, alignItems: 'center', justifyContent: 'center', gap: 22 }}>
    <WorldView width={width} warmth={45} people={[]} items={['mailbox', 'lantern']} />
    <Txt display size="xl" center>{tr('Planting your garden...')}</Txt><ActivityIndicator size="large" color={t.c.primary} />
  </View>;
}

function Routes() {
  const { ready, planting, lang, session, profile, error, reload } = useMe(), t = useTheme(), words = useWords(lang), [begun, setBegun] = useState(false);
  useLive();
  const inside = Boolean(session && profile?.onboarded && profile.active_family_id);
  usePushTaps(inside);
  const shown = !isConfigured || planting || (ready && words);
  // The greeting in public/index.html stays up until there is something to show. A language that will not load falls back to English.
  useEffect(() => { const x = setTimeout(() => setBegun(true), shown ? 0 : 6000); return () => clearTimeout(x); }, [shown]);
  useEffect(() => { if (Platform.OS === 'web' && (begun || planting)) document.getElementById('hello')?.remove(); }, [begun, planting]);
  if (!isConfigured) return <Screen><Empty icon="gear" text="Kinfolk needs its Supabase address. Copy .env.example to .env, fill in both values, and restart the app." /></Screen>;
  if (planting) return <Planting />;
  if (!ready || !begun) return <Loading />;
  if (error) return <Screen><Failed retry={reload} /></Screen>;
  return (<Catch>
    <Stack screenOptions={{ headerShown: false, contentStyle: { backgroundColor: t.c.bg } }}>
      <Stack.Protected guard={!session}><Stack.Screen name="sign-in" /></Stack.Protected>
      <Stack.Protected guard={Boolean(session && profile && !profile.onboarded)}><Stack.Screen name="welcome" /></Stack.Protected>
      <Stack.Protected guard={Boolean(session && profile?.onboarded && !profile.active_family_id)}><Stack.Screen name="find-family" /></Stack.Protected>
      <Stack.Protected guard={inside}>
        <Stack.Screen name="(tabs)" />
        <Stack.Screen name="quest/new" /><Stack.Screen name="quest/[id]" /><Stack.Screen name="voice" /><Stack.Screen name="call" /><Stack.Screen name="live/[id]" options={{ gestureEnabled: false }} />
        <Stack.Screen name="warmth" /><Stack.Screen name="garden" /><Stack.Screen name="flowers" /><Stack.Screen name="character" /><Stack.Screen name="history" /><Stack.Screen name="notifications" /><Stack.Screen name="settings" />
        <Stack.Screen name="celebrate" options={{ animation: 'fade', gestureEnabled: false }} />
      </Stack.Protected>
      <Stack.Screen name="join/[code]" /><Stack.Screen name="about/[page]" />
    </Stack>
    {inside ? <><Helper /><Ringing /></> : null}
  </Catch>);
}

const Bar = () => <StatusBar style={useTheme().dark ? 'light' : 'dark'} />;
const Themed = () => {
  const { profile, lang } = useMe();
  return <ThemeProvider lang={lang} mode={profile?.interface_mode ?? 'playful'}><ToastProvider><Bar /><Routes /></ToastProvider></ThemeProvider>;
};

/** `always`: without a connection people are told so, instead of watching a spinner. Lists refresh when it is back. */
export default function Root() {
  const [client] = useState(() => new QueryClient({ defaultOptions: { queries: { staleTime: 20_000, retry: 1, networkMode: 'always', refetchOnReconnect: true }, mutations: { networkMode: 'always' } } }));
  const [loaded, fontError] = useFonts({ Baloo2_500Medium, Baloo2_700Bold, Jersey15_400Regular, ...(Platform.OS === 'web' ? null : COMFORT_FONTS) });
  useEffect(() => { if (loaded || fontError) SplashScreen.hideAsync().catch(() => {}); }, [loaded, fontError]);
  if (!loaded && !fontError) return null;
  return <SafeAreaProvider><QueryClientProvider client={client}><SessionProvider><Themed /></SessionProvider></QueryClientProvider></SafeAreaProvider>;
}
