import { useQuery, useQueryClient } from '@tanstack/react-query';
import { router } from 'expo-router';
import { useEffect, useState } from 'react';
import { Platform, View } from 'react-native';
import { api, AppError, rows } from '@/lib/api';
import { useT } from '@/lib/i18n';
import { disablePush, enablePush, pushEnabled, pushSupported } from '@/lib/push';
import { useFamily } from '@/lib/session';
import { recording, useSound } from '@/lib/audio';
import { againTour } from '@/lib/tour';
import { supabase } from '@/lib/supabase';
import type { Family } from '@/lib/types';
import { Btn, Choice, Field, Screen, Section, Sheet, Txt, useAction, useToast, leave } from '@/ui';
import { useLook, type Look } from '@/theme';
import { READERS, readerFor, voiceName } from '../../supabase/functions/_shared/voices';
import { ProfileForm, saveProfile, useProfileDraft } from '@/ui/ProfileForm';

export default function Settings() {
  const { me, family, others, isOwner } = useFamily(), { t } = useT(), qc = useQueryClient(), { busy, run } = useAction(), [draft, set] = useProfileDraft(me);
  const [out, setOut] = useState(''), [push, setPush] = useState(false), [code, setCode] = useState(''), toast = useToast(), preview = useSound('voice-preview'), { look, setLook } = useLook();
  const [sheet, setSheet] = useState<'password' | 'leave' | 'remove' | 'delete' | null>(null), [old, setOld] = useState(''), [fresh, setFresh] = useState('');
  const open = (s: typeof sheet) => { setOld(''); setFresh(''); setSheet(s); };
  // Phones get passed around at home, so both of these ask for the password again.
  const prove = async () => { if ((await supabase.auth.signInWithPassword({ email: me.email, password: old })).error) throw new AppError('bad_password'); };
  useEffect(() => { pushEnabled().then(setPush); }, []);
  const families = useQuery({ queryKey: ['families'], queryFn: () => rows<Family[]>(supabase.from('families').select('*')) }).data ?? [];
  const reload = () => qc.invalidateQueries();
  return (
    <Screen title={t('Settings')} footer={<Btn big label={t('Save')} disabled={!draft.name.trim()} busy={busy === 'save'} onPress={() => run('save', async () => { await saveProfile(me, draft); await reload(); leave(); })} />}>
      <ProfileForm draft={draft} set={set} character={false} />
      <Section title={t('Light or dark')} />
      <Choice<Look> value={look} onChange={setLook} options={[{ value: 'auto', label: t('Same as this device') }, { value: 'light', label: t('Light'), icon: 'sun' }, { value: 'dark', label: t('Dark'), icon: 'moon' }]} />
      <Section title={t('Your voice in other languages')} />
      <Txt size="sm">{t('When your voice message is translated, your family can hear the translation in a voice like yours, made by AI.')} {t('It is also used when you talk in two languages on a call.')} {t('Kinfolk saves no copy of your voice, and your own recording is always there too.')}</Txt>
      <Btn kind={me.voice_clone ? 'plain' : 'warm'} icon="mic" label={t(me.voice_clone ? 'Turn off' : 'Turn on')} busy={busy === 'voice'} onPress={() => run('voice', async () => { await rows(supabase.from('users').update({ voice_clone: !me.voice_clone }).eq('id', me.id)); await reload(); })} />
      <Section title={t('The voice that reads to you')} />
      <Txt size="sm">{t('It reads quests aloud, and speaks on calls when your family has not turned on their own voice. Tap one to hear it.')}</Txt>
      <Choice value={readerFor(me.preferred_language, me.reading_voice)} options={READERS[me.preferred_language].map((v) => ({ value: v, label: voiceName(v) }))}
        onChange={(v) => { if (Platform.OS === 'web') preview.playMade(async () => recording(`voice-${me.preferred_language}-${voiceName(v).toLowerCase()}`)).catch(() => {}); run('reader', async () => { await rows(supabase.from('users').update({ reading_voice: v }).eq('id', me.id)); await qc.invalidateQueries({ queryKey: ['me'] }); }); }} />
      {pushSupported ? <><Section title={t('Reminders on this phone')} /><Btn kind={push ? 'plain' : 'warm'} icon="bell" label={t(push ? 'On' : 'Turn on')} busy={busy === 'push'} onPress={() => run('push', async () => { if (push) { await disablePush(); setPush(false); } else setPush(await enablePush()); })} /></> : null}
      <Btn kind="quiet" label={t('Show the tutorial again')} onPress={() => { if (family) againTour(family.id).then(() => router.dismissTo('/')); }} />
      <Section title={t('Family')} />
      {families.length > 1 ? <Choice value={family?.id ?? ''} onChange={(id) => run('switch', async () => { await api.switchFamily(id); await reload(); router.dismissTo('/'); })} options={families.map((f) => ({ value: f.id, label: f.name }))} /> : null}
      <Field label={t('Join a second family')} value={code} onChangeText={setCode} autoCapitalize="characters" placeholder="ABCD-2345" maxLength={12} />
      {code.replace(/[^a-z0-9]/gi, '').length >= 8 ? <Btn kind="plain" label={t('Join family')} busy={busy === 'join'} onPress={() => run('join', async () => { await api.joinFamily(code); await reload(); router.dismissTo('/'); })} /> : null}
      <View style={{ height: 8 }} />
      {isOwner && others.length && !family?.is_demo ? <Btn kind="plain" label={t('Take someone out')} onPress={() => { setOut(''); open('remove'); }} /> : null}
      {family ? <Btn kind="plain" label={t('Leave this family')} onPress={() => open('leave')} /> : null}
      <Section title={t('Account')} />
      <Btn kind="plain" label={t('Change password')} onPress={() => open('password')} />
      <Btn kind="danger" label={t('Sign out')} onPress={() => run('out', async () => { await disablePush(); await supabase.auth.signOut(); })} />
      <Btn kind="quiet" label={t('Delete my account')} onPress={() => open('delete')} />
      <Sheet open={sheet === 'password'} onClose={() => open(null)} title={t('Change password')}>
        <Field label={t('Current password')} value={old} onChangeText={setOld} secureTextEntry autoComplete="current-password" />
        <Field label={t('New password')} value={fresh} onChangeText={setFresh} secureTextEntry autoComplete="new-password" placeholder={t('At least 8 characters')} />
        <Btn big label={t('Change password')} disabled={!old || !fresh} busy={busy === 'password'} onPress={() => run('password', async () => {
          if (fresh.length < 8) throw new AppError('weak_password');
          await prove();
          const { error } = await supabase.auth.updateUser({ password: fresh });
          if (error && !/different/i.test(error.message)) throw new AppError('generic');
          open(null); toast(t('Your password is changed.'));
        })} />
      </Sheet>
      <Sheet open={sheet === 'remove'} onClose={() => open(null)} title={t('Take someone out')}>
        <Choice value={out} onChange={setOut} options={others.map((o) => ({ value: o.id, label: o.display_name }))} />
        <Txt>{t('They will no longer see this garden, and the invite code changes. Everyone else keeps their memories.')}</Txt>
        <Btn big kind="danger" disabled={!out} label={t('Take out')} busy={busy === 'remove'} onPress={() => run('remove', async () => { await api.removeMember(family!.id, out); open(null); qc.invalidateQueries(); })} />
      </Sheet>
      <Sheet open={sheet === 'leave'} onClose={() => open(null)} title={t('Leave this family')}>
        <Txt>{t('What you shared stays with the family. Your warmth with them and your open quests end.')}</Txt>
        <Btn big kind="danger" label={t('Leave this family')} busy={busy === 'leave'} onPress={() => run('leave', async () => { await api.leaveFamily(family!.id); open(null); await reload(); if (families.length > 1) router.dismissTo('/'); })} />
        <Btn kind="plain" label={t('Stay')} onPress={() => open(null)} />
      </Sheet>
      <Sheet open={sheet === 'delete'} onClose={() => open(null)} title={t('Delete my account')}>
        <Txt>{t('This deletes your profile, photos, voice messages and quests for everyone. It cannot be undone.')}</Txt>
        <Field label={t('Current password')} value={old} onChangeText={setOld} secureTextEntry autoComplete="current-password" />
        <Btn big kind="danger" label={t('Delete my account')} disabled={!old} busy={busy === 'delete'} onPress={() => run('delete', async () => { await prove(); await disablePush(); await api.deleteAccount(); await supabase.auth.signOut({ scope: 'local' }); })} />
        <Btn kind="plain" label={t('Stay')} onPress={() => open(null)} />
      </Sheet>
    </Screen>
  );
}
