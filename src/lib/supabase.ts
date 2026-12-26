import AsyncStorage from '@react-native-async-storage/async-storage';
import { createClient } from '@supabase/supabase-js';
import { AppState, Platform } from 'react-native';

const url = process.env.EXPO_PUBLIC_SUPABASE_URL ?? '';
const key = process.env.EXPO_PUBLIC_SUPABASE_KEY ?? '';
export const isConfigured = Boolean(url && key);

/**
 * "Open Maa's phone" in the demo gives one tab (or another phone) its own sign-in, so both people can be on one computer.
 * Such a tab forgets who it was when it closes and never shares its session with the others.
 */
export const ownTab = Platform.OS === 'web' && typeof window !== 'undefined' && (() => {
  if (new URLSearchParams(window.location.search).has('as')) window.sessionStorage.setItem('kinfolk.tab', '1');
  return window.sessionStorage.getItem('kinfolk.tab') === '1';
})();

export const supabase = createClient(url || 'http://localhost', key || 'missing', {
  auth: { ...(Platform.OS !== 'web' ? { storage: AsyncStorage } : ownTab ? { storage: window.sessionStorage, storageKey: 'kinfolk-own-tab' } : {}), autoRefreshToken: true, persistSession: true, detectSessionInUrl: false },
});
if (Platform.OS !== 'web') AppState.addEventListener('change', (s) => (s === 'active' ? supabase.auth.startAutoRefresh() : supabase.auth.stopAutoRefresh()));
