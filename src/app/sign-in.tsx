import { router } from 'expo-router';
import { useEffect, useRef, useState } from 'react';
import { KeyboardAvoidingView, Platform, ScrollView, useWindowDimensions, View, type ScrollViewInstance } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { api, AppError } from '@/lib/api';
import { glide } from '@/lib/glide';
import { useT } from '@/lib/i18n';
import { LANGUAGES } from '@/lib/languages';
import { useMe } from '@/lib/session';
import { supabase } from '@/lib/supabase';
import { useTheme } from '@/theme';
import { Bar, Btn, Choice, Field, Letters, Panel, Txt, useAction } from '@/ui';
import { Columns, Home, PlaySample, Rule, TextLink, useWide } from '@/ui/Front';
import { Avatar, Icon } from '@/world/Pixel';
import { WorldView } from '@/world/WorldView';

const FAMILY = [{ id: 'a', display_name: 'Maa', avatar_key: 'dadi', accessory_key: null }, { id: 'b', display_name: 'Rohan', avatar_key: 'indigo', accessory_key: null }, { id: 'c', display_name: 'Papa', avatar_key: 'dada', accessory_key: null }, { id: 'd', display_name: 'Isha', avatar_key: 'rose', accessory_key: null }];
const MOMENTS = [
  { who: 'dadi', said: 'I miss you, beta.', then: 'That is a message, not a chore. It goes to Rohan as her own voice.', by: 'Sarvam Prism' },
  { who: 'dadi', said: 'Bring my BP medicine.', then: 'That becomes a quest. She checks the details first. Rohan does it, earns XP, and the garden warms up.', by: 'Dictate, Prism, Token Factory' },
  { who: 'indigo', said: 'What was that flower photo?', then: 'Kinfolk finds it, though Maa wrote about it in Hindi.', by: 'Sarvam Embeddings' },
];
/** The front door: what Kinfolk does, in one breath, with the demo first. */
export default function SignIn() {
  const { t } = useT(), { lang, setLang, startDemo } = useMe(), theme = useTheme(), { busy, run } = useAction(), wide = useWide(), inset = useSafeAreaInsets();
  const [isNew, setNew] = useState(true), [email, setEmail] = useState(''), [password, setPassword] = useState('');
  const page = useRef<ScrollViewInstance>(null), form = useRef(0), window = useWindowDimensions().width;
  const [card, setCard] = useState(wide ? Math.min((Math.min(window, 1120) - 40 - 48) / 2, 512) : window - 40);
  // Wakes the demo's server while the visitor reads, so the garden is quicker when they ask for it.
  useEffect(() => { api.wakeDemo(); }, []);
  const submit = () => run('go', async () => {
    const e = email.trim().toLowerCase();
    if (!/^\S+@\S+\.\S+$/.test(e)) throw new AppError('bad_email');
    if (isNew && password.length < 8) throw new AppError('weak_password');
    const { data, error } = isNew ? await supabase.auth.signUp({ email: e, password }) : await supabase.auth.signInWithPassword({ email: e, password });
    if (error) throw new AppError(/already/i.test(error.message) ? 'email_taken' : /credentials/i.test(error.message) ? 'bad_login' : /confirm/i.test(error.message) ? 'confirm_email' : /password/i.test(error.message) ? 'weak_password' : /fetch|network/i.test(error.message) ? 'offline' : 'generic');
    if (!data.session) throw new AppError('confirm_email');
  });
  const demo = () => run('demo', startDemo), inside = card - theme.border * 2;
  return (
    <KeyboardAvoidingView style={{ flex: 1, backgroundColor: theme.c.bg }} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
      <ScrollView ref={page} keyboardShouldPersistTaps="handled" contentContainerStyle={{ width: '100%', maxWidth: 1120, alignSelf: 'center', padding: 20, paddingTop: inset.top + (wide ? 20 : 8), paddingBottom: 56 + inset.bottom, gap: wide ? 40 : 28 }}>
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'space-between', alignItems: 'center', columnGap: 20 }}>
          <Home />
          <View style={{ flexDirection: 'row', columnGap: 20, flexWrap: 'wrap' }}><TextLink label={t('How it works')} onPress={() => router.push('/about/kinfolk')} /><TextLink label={t('Sign in')} onPress={() => { setNew(false); glide(page, form.current - 20); }} /></View>
        </View>
        <Columns gap={wide ? 48 : 24} center>
          <View style={{ gap: 14 }}>
            <Txt role="header" display size="hero" style={wide && lang === 'en' ? { fontSize: 68, lineHeight: 66 } : null}>{t('Maa speaks Hindi. You hear English, in her voice.')}</Txt>
            <Txt>{t('A small shared world for families who live apart. Everyone talks in their own language, and every call and voice note makes your garden grow.')}</Txt>
            <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 10, marginTop: 4 }}>
              <Btn big icon="sun" label={t('Try the demo')} busy={busy === 'demo'} onPress={demo} style={wide ? null : { flexGrow: 1 }} />
              <Btn big kind="plain" label={t('See how it works')} onPress={() => router.push('/about/kinfolk')} style={wide ? null : { flexGrow: 1 }} />
            </View>
            <Txt size="sm" color={theme.c.muted}>{t('No sign-up. Ten languages. Built on {x}.', { x: 'Sarvam AI' })}</Txt>
          </View>
          <View onLayout={(e) => setCard(e.nativeEvent.layout.width)}>
            <Panel pad={false}>
              <WorldView width={inside} warmth={82} people={FAMILY} items={['cat', 'swing', 'fountain', 'marigolds', 'lantern', 'mailbox']} crop={wide ? 42 : 30} />
              <View style={{ borderTopWidth: theme.border, borderColor: theme.c.line, padding: 14, gap: 12 }}>
                <View accessible accessibilityLabel={`${t('Warmth')} 62/100. 6 ${t('days together')}`} style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}><Icon name="heart" size={28} accent="#F0507F" /><View style={{ flex: 1 }}><Bar value={62} max={100} color="#F0507F" /></View><Icon name="sun" size={28} accent={theme.c.marigold} /><Txt size="sm" bold>6</Txt></View>
                <Panel fill={theme.c.pink}><Txt size="xs" bold color={theme.c.muted}>{t('Maa says')}</Txt><Txt bold style={{ marginBottom: 8 }}>रोहन, आज तुम्हारी बहुत याद आई। खाना खा लिया?</Txt><PlaySample id="hi" label={t('Play in Hindi')} /></Panel>
                <Panel fill={theme.c.soft}><Txt size="xs" bold color={theme.c.muted}>{t('Rohan hears')}</Txt><Txt bold style={{ marginBottom: 8 }}>Rohan, I missed you a lot today. Did you eat?</Txt><PlaySample id="en" kind="warm" label={t('Hear it in English')} /></Panel>
                <Txt size="xs" color={theme.c.muted}>{t('A sample voice made by AI. A real person has to say yes before their voice is used.')}</Txt>
              </View>
            </Panel>
          </View>
        </Columns>
        <View>
          <Txt role="header" display size="xl" style={{ marginBottom: 14 }}>{t('Just talk. Kinfolk works out the rest.')}</Txt>
          {MOMENTS.map((m) => <View key={m.said}><Rule /><View style={{ paddingVertical: 16 }}><Columns gap={8} center>
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 14 }}><Avatar avatar={m.who} accessory={null} scale={3} /><Txt bold size="lg" style={{ flex: 1 }}>{`“${t(m.said)}”`}</Txt></View>
            <View><Txt>{t(m.then)}</Txt><Txt size="xs" color={theme.c.muted}>{t('Powered by {x}', { x: m.by })}</Txt></View>
          </Columns></View></View>)}
          <Rule />
        </View>
        <View onLayout={(e) => { form.current = e.nativeEvent.layout.y; }} style={{ width: '100%', maxWidth: 520, alignSelf: 'center', gap: theme.gap }}>
          <Txt role="header" display size="xl">{t(isNew ? 'Start your own garden' : 'Welcome back')}</Txt>
          <Choice options={[...LANGUAGES]} value={lang} onChange={setLang} />
          <Letters lang={lang} />
          <Field label={t('Email')} value={email} onChangeText={setEmail} autoCapitalize="none" autoComplete="email" keyboardType="email-address" inputMode="email" />
          <Field label={t('Password')} value={password} onChangeText={setPassword} secureTextEntry autoComplete={isNew ? 'new-password' : 'current-password'} placeholder={isNew ? t('At least 8 characters') : undefined} onSubmitEditing={submit} />
          <Btn big label={t(isNew ? 'Create account' : 'Sign in')} onPress={submit} busy={busy === 'go'} />
          <Btn kind="quiet" label={t(isNew ? 'I already have an account' : 'I am new here')} onPress={() => setNew(!isNew)} />
        </View>
      </ScrollView>
    </KeyboardAvoidingView>
  );
}
