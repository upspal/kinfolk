import { useQuery, useQueryClient } from '@tanstack/react-query';
import { router } from 'expo-router';
import { useEffect, useState } from 'react';
import { View } from 'react-native';
import { api, rows } from '@/lib/api';
import { useT } from '@/lib/i18n';
import { disablePush, enablePush, pushEnabled, pushSupported } from '@/lib/push';
import { useCatalog, useFamily } from '@/lib/session';
import { supabase } from '@/lib/supabase';
import type { Family } from '@/lib/types';
import { Btn, Choice, Field, Screen, Section, useAction } from '@/ui';
import { ProfileForm, saveProfile, useProfileDraft } from '@/ui/ProfileForm';

export default function Settings() {
  const { me, progress, family } = useFamily(), { t, lang } = useT(), qc = useQueryClient(), { busy, run } = useAction(), [draft, set] = useProfileDraft(me);
  const [push, setPush] = useState(false), [code, setCode] = useState('');
  useEffect(() => { pushEnabled().then(setPush); }, []);
  const owned = useCatalog().data?.filter((u) => u.kind === 'accessory' && u.threshold <= (progress?.total_xp ?? 0)) ?? [];
  const families = useQuery({ queryKey: ['families'], queryFn: () => rows<Family[]>(supabase.from('families').select('*')) }).data ?? [];
  const reload = () => qc.invalidateQueries();
  return (
    <Screen title={t('Settings')} footer={<Btn big label={t('Save')} disabled={!draft.name.trim()} busy={busy === 'save'} onPress={() => run('save', async () => { await saveProfile(me, draft); await reload(); router.back(); })} />}>
      <ProfileForm draft={draft} set={set} />
      {owned.length ? <Choice label={t('Accessory')} value={draft.accessory ?? ''} onChange={(v) => set({ ...draft, accessory: v || null })} options={[{ value: '', label: t('None') }, ...owned.map((u) => ({ value: u.key, label: lang === 'hi' ? u.name_hi : u.name }))]} /> : null}
      {pushSupported ? <><Section title={t('Reminders on this phone')} /><Btn kind={push ? 'plain' : 'warm'} icon="bell" label={t(push ? 'On' : 'Turn on')} busy={busy === 'push'} onPress={() => run('push', async () => { if (push) { await disablePush(); setPush(false); } else setPush(await enablePush()); })} /></> : null}
      <Section title={t('Family')} />
      {families.length > 1 ? <Choice value={family?.id ?? ''} onChange={(id) => run('switch', async () => { await api.switchFamily(id); await reload(); router.dismissTo('/'); })} options={families.map((f) => ({ value: f.id, label: f.name }))} /> : null}
      <Field label={t('Join a second family')} value={code} onChangeText={setCode} autoCapitalize="characters" placeholder="ABCD-2345" maxLength={12} />
      {code.replace(/[^a-z0-9]/gi, '').length >= 8 ? <Btn kind="plain" label={t('Join family')} busy={busy === 'join'} onPress={() => run('join', async () => { await api.joinFamily(code); await reload(); router.dismissTo('/'); })} /> : null}
      <View style={{ height: 8 }} />
      <Btn kind="danger" label={t('Sign out')} onPress={() => run('out', async () => { await disablePush(); await supabase.auth.signOut(); })} />
    </Screen>
  );
}
