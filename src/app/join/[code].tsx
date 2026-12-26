import AsyncStorage from '@react-native-async-storage/async-storage';
import { Redirect, useLocalSearchParams } from 'expo-router';
import { useEffect, useState } from 'react';
import { useMe } from '@/lib/session';
import { Loading, useAction } from '@/ui';

// Outside the component: the loading screen replaces every route while a demo garden is planted, so this screen mounts twice.
let begun = false;
/**
 * Invitation links land here; the code waits until the person is ready to join.
 * /join/demo opens a demo garden instead. It is not a route of its own because a signed-out visitor
 * to "/" would fall through to it. /demo redirects here (vercel.json).
 */
export default function Join() {
  const { code, as } = useLocalSearchParams<{ code: string; as?: string }>(), demo = code === 'demo', [saved, setSaved] = useState(demo), { ready, session, profile, startDemo, enterDemo } = useMe(), { run } = useAction();
  const start = demo && ready && !session && !begun;
  // A key made by "Open Maa's phone" signs this tab in as the other person of that demo. It works once.
  useEffect(() => { if (!demo) AsyncStorage.setItem('kinfolk.invite', String(code).slice(0, 12)).finally(() => setSaved(true)); }, [code, demo]);
  useEffect(() => { if (start) { begun = true; run('demo', () => (as ? enterDemo(String(as)) : startDemo())); } }, [start, run, startDemo, enterDemo, as]);
  if (!saved || !ready || start) return <Loading />;
  // Go straight to the screen this person is allowed to see: a guarded "/" would leave the page blank.
  return <Redirect href={!session ? '/sign-in' : !profile?.onboarded ? '/welcome' : !profile.active_family_id ? '/find-family' : '/'} />;
}
