import { Baloo2_500Medium, Baloo2_700Bold } from '@expo-google-fonts/baloo-2';
import { Mukta_500Medium, Mukta_700Bold } from '@expo-google-fonts/mukta';
import { Jersey15_400Regular } from '@expo-google-fonts/jersey-15';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { useFonts } from 'expo-font';
import { router, Stack } from 'expo-router';
import * as Notifications from 'expo-notifications';
import * as SplashScreen from 'expo-splash-screen';
import { StatusBar } from 'expo-status-bar';
import { useEffect, useState } from 'react';
import { Platform } from 'react-native';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { SessionProvider, useLive, useMe } from '@/lib/session';
import { isConfigured } from '@/lib/supabase';
import { HELPER } from '@/lib/helper';
import { Helper } from '@/ui/Helper';
import { Ringing } from '@/ui/Ringing';
import { ThemeProvider, useTheme } from '@/theme';
import { Empty, Failed, Loading, Screen, ToastProvider } from '@/ui';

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

function Routes() {
  const { ready, session, profile, error, reload } = useMe(), t = useTheme();
  useLive();
  const inside = Boolean(session && profile?.onboarded && profile.active_family_id);
  usePushTaps(inside);
  if (!isConfigured) return <Screen><Empty icon="gear" text="Kinfolk needs its Supabase address. Copy .env.example to .env, fill in both values, and restart the app." /></Screen>;
  if (!ready) return <Loading />;
  if (error) return <Screen><Failed retry={reload} /></Screen>;
  return (<>
    <Stack screenOptions={{ headerShown: false, contentStyle: { backgroundColor: t.c.bg } }}>
      <Stack.Protected guard={!session}><Stack.Screen name="sign-in" /></Stack.Protected>
      <Stack.Protected guard={Boolean(session && profile && !profile.onboarded)}><Stack.Screen name="welcome" /></Stack.Protected>
      <Stack.Protected guard={Boolean(session && profile?.onboarded && !profile.active_family_id)}><Stack.Screen name="find-family" /></Stack.Protected>
      <Stack.Protected guard={inside}>
        <Stack.Screen name="(tabs)" />
        <Stack.Screen name="quest/new" /><Stack.Screen name="quest/[id]" /><Stack.Screen name="voice" /><Stack.Screen name="call" /><Stack.Screen name="live/[id]" options={{ gestureEnabled: false }} />
        <Stack.Screen name="warmth" /><Stack.Screen name="garden" /><Stack.Screen name="history" /><Stack.Screen name="notifications" /><Stack.Screen name="settings" />
        <Stack.Screen name="celebrate" options={{ animation: 'fade', gestureEnabled: false }} />
      </Stack.Protected>
      <Stack.Screen name="join/[code]" />
    </Stack>
    {inside ? <>{HELPER ? <Helper /> : null}<Ringing /></> : null}
  </>);
}

const Bar = () => <StatusBar style={useTheme().dark ? 'light' : 'dark'} />;
const Themed = () => {
  const { profile, lang } = useMe();
  return <ThemeProvider lang={lang} mode={profile?.interface_mode ?? 'playful'}><ToastProvider><Bar /><Routes /></ToastProvider></ThemeProvider>;
};

export default function Root() {
  const [client] = useState(() => new QueryClient({ defaultOptions: { queries: { staleTime: 20_000, retry: 1 } } }));
  const [loaded, fontError] = useFonts({ Baloo2_500Medium, Baloo2_700Bold, Mukta_500Medium, Mukta_700Bold, Jersey15_400Regular });
  useEffect(() => { if (loaded || fontError) SplashScreen.hideAsync().catch(() => {}); }, [loaded, fontError]);
  if (!loaded && !fontError) return null;
  return <SafeAreaProvider><QueryClientProvider client={client}><SessionProvider><Themed /></SessionProvider></QueryClientProvider></SafeAreaProvider>;
}
