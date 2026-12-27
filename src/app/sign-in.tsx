import { useState } from 'react';
import { useWindowDimensions, View } from 'react-native';
import { AppError } from '@/lib/api';
import { useT } from '@/lib/i18n';
import { LANGUAGES } from '@/lib/languages';
import { useMe } from '@/lib/session';
import { supabase } from '@/lib/supabase';
import { useTheme } from '@/theme';
import { Btn, Choice, Field, Letters, Screen, Txt, useAction } from '@/ui';
import { WorldView } from '@/world/WorldView';

const COUPLE = [
  { id: 'a', display_name: 'Dadi', avatar_key: 'dadi', accessory_key: null },
  { id: 'b', display_name: 'Marigold', avatar_key: 'marigold', accessory_key: null },
];
export default function SignIn() {
  const { t } = useT(), { lang, setLang, startDemo } = useMe(), theme = useTheme(), { busy, run } = useAction();
  const [isNew, setNew] = useState(true), [email, setEmail] = useState(''), [password, setPassword] = useState('');
  const width = Math.min(useWindowDimensions().width, 560);
  const submit = () => run('go', async () => {
    const e = email.trim().toLowerCase();
    if (!/^\S+@\S+\.\S+$/.test(e)) throw new AppError('bad_email');
    if (isNew && password.length < 8) throw new AppError('weak_password');
    const { data, error } = isNew ? await supabase.auth.signUp({ email: e, password }) : await supabase.auth.signInWithPassword({ email: e, password });
    if (error) throw new AppError(/already/i.test(error.message) ? 'email_taken' : /credentials/i.test(error.message) ? 'bad_login' : /confirm/i.test(error.message) ? 'confirm_email' : /password/i.test(error.message) ? 'weak_password' : /fetch|network/i.test(error.message) ? 'offline' : 'generic');
    if (!data.session) throw new AppError('confirm_email');
  });
  return (
    <Screen>
      <View style={{ marginHorizontal: -theme.pad, marginTop: -theme.pad }}><WorldView width={width} warmth={82} people={COUPLE} items={['cat', 'swing', 'fountain', 'marigolds', 'lantern', 'mailbox']} /></View>
      <Txt role="header" display size="hero" style={{ marginTop: 4 }}>Kinfolk</Txt>
      <Txt color={theme.c.muted}>{t('A little world that grows with your family.')}</Txt>
      <Btn big kind="warm" icon="sun" label={t('Try the demo')} busy={busy === 'demo'} onPress={() => run('demo', startDemo)} />
      <Txt size="sm" center color={theme.c.muted}>{t('No sign-up. You get a garden of your own to play in.')}</Txt>
      <Field label={t('Email')} value={email} onChangeText={setEmail} autoCapitalize="none" autoComplete="email" keyboardType="email-address" inputMode="email" />
      <Field label={t('Password')} value={password} onChangeText={setPassword} secureTextEntry autoComplete={isNew ? 'new-password' : 'current-password'} placeholder={isNew ? t('At least 8 characters') : undefined} onSubmitEditing={submit} />
      <Btn big label={t(isNew ? 'Create account' : 'Sign in')} onPress={submit} busy={busy === 'go'} />
      <Btn kind="quiet" label={t(isNew ? 'I already have an account' : 'I am new here')} onPress={() => setNew(!isNew)} />
      <Choice options={[...LANGUAGES]} value={lang} onChange={setLang} />
      <Letters lang={lang} />
    </Screen>
  );
}
