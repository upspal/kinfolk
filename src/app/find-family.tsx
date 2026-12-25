import AsyncStorage from '@react-native-async-storage/async-storage';
import { useQueryClient } from '@tanstack/react-query';
import { useEffect, useState } from 'react';
import { api } from '@/lib/api';
import { useT } from '@/lib/i18n';
import { useMe } from '@/lib/session';
import { supabase } from '@/lib/supabase';
import { useTheme } from '@/theme';
import { Btn, Field, Panel, Screen, Txt, useAction } from '@/ui';

export default function FindFamily() {
  const { t } = useT(), { c } = useTheme(), { profile } = useMe(), qc = useQueryClient(), { busy, run } = useAction();
  const [name, setName] = useState(''), [code, setCode] = useState('');
  useEffect(() => { AsyncStorage.getItem('kinfolk.invite').then((v) => { if (v) setCode(v); }); }, []);
  const go = (key: string, task: () => Promise<unknown>) => run(key, async () => { await task(); await AsyncStorage.removeItem('kinfolk.invite'); await qc.invalidateQueries({ queryKey: ['me'] }); });
  return (
    <Screen title={t('Find your family')} back={false}>
      <Panel style={{ marginTop: 4 }}>
        <Txt role="header" display size="lg">{t('I have a code')}</Txt>
        <Field label={t('Invitation code')} value={code} onChangeText={setCode} autoCapitalize="characters" autoCorrect={false} placeholder="ABCD-2345" maxLength={12} style={{ letterSpacing: 3 }} />
        <Btn style={{ marginTop: 12 }} label={t('Join family')} disabled={code.replace(/[^a-z0-9]/gi, '').length < 8} busy={busy === 'join'} onPress={() => go('join', () => api.joinFamily(code))} />
      </Panel>
      <Panel>
        <Txt role="header" display size="lg">{t('Start a new home')}</Txt>
        <Txt size="sm" color={c.muted}>{t('You get a code to share with one family member.')}</Txt>
        <Field label={t('Family name')} value={name} onChangeText={setName} placeholder={t('The Sharma nest')} maxLength={60} />
        <Btn kind="warm" style={{ marginTop: 12 }} label={t('Start a new home')} disabled={!name.trim()} busy={busy === 'new'} onPress={() => go('new', () => api.createFamily(name))} />
      </Panel>
      <Btn kind="quiet" label={t('Sign out')} onPress={() => supabase.auth.signOut()} />
      <Txt size="xs" center color={c.muted}>{profile?.email}</Txt>
    </Screen>
  );
}
