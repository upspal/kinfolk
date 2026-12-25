import AsyncStorage from '@react-native-async-storage/async-storage';
import { Redirect, useLocalSearchParams } from 'expo-router';
import { useEffect, useState } from 'react';
import { Loading } from '@/ui';

/** Invitation links land here; the code waits until the person is ready to join. */
export default function Join() {
  const { code } = useLocalSearchParams<{ code: string }>(), [saved, setSaved] = useState(false);
  useEffect(() => { AsyncStorage.setItem('kinfolk.invite', String(code).slice(0, 12)).finally(() => setSaved(true)); }, [code]);
  return saved ? <Redirect href="/" /> : <Loading />;
}
