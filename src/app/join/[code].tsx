import AsyncStorage from '@react-native-async-storage/async-storage';
import { Redirect, useLocalSearchParams } from 'expo-router';
import { useEffect, useState } from 'react';
import { useMe } from '@/lib/session';
import { Loading } from '@/ui';

/** Invitation links land here; the code waits until the person is ready to join. */
export default function Join() {
  const { code } = useLocalSearchParams<{ code: string }>(), [saved, setSaved] = useState(false), { ready, session, profile } = useMe();
  useEffect(() => { AsyncStorage.setItem('kinfolk.invite', String(code).slice(0, 12)).finally(() => setSaved(true)); }, [code]);
  if (!saved || !ready) return <Loading />;
  // Go straight to the screen this person is allowed to see: a guarded "/" would leave the page blank.
  return <Redirect href={!session ? '/sign-in' : !profile?.onboarded ? '/welcome' : !profile.active_family_id ? '/find-family' : '/'} />;
}
