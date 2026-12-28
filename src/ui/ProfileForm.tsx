import { useState } from 'react';
import { Pressable, View } from 'react-native';
import { api, AppError, rows } from '@/lib/api';
import { useT } from '@/lib/i18n';
import { supabase } from '@/lib/supabase';
import type { Profile } from '@/lib/types';
import { LANGUAGES, type Lang } from '@/lib/languages';
import { themes, useTheme, type Mode } from '@/theme';
import { Avatar } from '@/world/Pixel';
import { AVATARS } from '@/world/sprites';
import { Choice, Field, Letters, Panel, Txt } from '.';

export type ProfileDraft = { name: string; phone: string; lang: Lang; mode: Mode; avatar: string; accessory: string | null };
export const useProfileDraft = (p: Profile) => {
  const { lang } = useT();
  return useState<ProfileDraft>({ name: p.display_name, phone: p.phone ?? '', lang: p.onboarded ? p.preferred_language : lang, mode: p.interface_mode, avatar: p.avatar_key, accessory: p.accessory_key });
};
export async function saveProfile(p: Profile, d: ProfileDraft) {
  const phone = d.phone.trim();
  if (phone && !/^\+?[0-9 ()-]{6,20}$/.test(phone)) throw new AppError('bad_phone');
  if (d.avatar !== p.avatar_key || d.accessory !== p.accessory_key) await api.setAvatar(d.avatar, d.accessory);
  await rows(supabase.from('users').update({ display_name: d.name.trim(), phone: phone || null, preferred_language: d.lang, interface_mode: d.mode, onboarded: true }).eq('id', p.id));
}

export function ProfileForm({ draft, set, character = true }: { draft: ProfileDraft; set: (d: ProfileDraft) => void; character?: boolean }) {
  const { t, latin } = useT(), theme = useTheme();
  const up = (x: Partial<ProfileDraft>) => set({ ...draft, ...x });
  return (
    <>
      <Choice label={t('Language')} options={[...LANGUAGES]} value={draft.lang} onChange={(lang) => up({ lang })} />
      <Letters lang={draft.lang} />
      <Field label={t('Your name at home')} value={draft.name} onChangeText={(name) => up({ name })} placeholder={t('Amma, Rohan, Dadi...')} maxLength={40} />
      {character ? <><Txt bold size="sm">{t('Pick your character')}</Txt>
      <View accessibilityRole="radiogroup" style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
        {AVATARS.map((a) => (
          <Pressable key={a} accessibilityRole="radio" accessibilityLabel={a} aria-checked={draft.avatar === a} onPress={() => up({ avatar: a })}>
            <Panel pad={false} fill={draft.avatar === a ? theme.c.soft : theme.c.card} edge={draft.avatar === a ? theme.c.ink : theme.c.idle}>
              <View style={{ width: 70, height: 84, alignItems: 'center', justifyContent: 'flex-end', paddingBottom: 6 }}><Avatar avatar={a} accessory={draft.avatar === a ? draft.accessory : null} scale={3.4} /></View>
            </Panel>
          </Pressable>
        ))}
      </View></> : null}
      <Txt bold size="sm">{t('How should Kinfolk look?')}</Txt>
      <View accessibilityRole="radiogroup" style={{ gap: 10 }}>
        {([['playful', 'Playful Mode', 'A pixel garden, characters and quest cards'], ['comfort', 'Comfort Mode', 'Large text, big buttons, voice first']] as const).map(([mode, title, about]) => (
          <Pressable key={mode} accessibilityRole="radio" accessibilityLabel={t(title)} aria-checked={draft.mode === mode} onPress={() => up({ mode })}>
            <Panel fill={draft.mode === mode ? theme.c.soft : theme.c.card} edge={draft.mode === mode ? theme.c.ink : theme.c.idle}>
              <Txt style={{ fontFamily: !latin && draft.lang !== 'en' ? theme.font.displayHi : themes[mode].font.display, fontSize: mode === 'comfort' ? 26 : !latin && draft.lang !== 'en' ? 21 : 27, lineHeight: 34 }}>{t(title)}</Txt>
              <Txt size="sm" color={theme.c.muted}>{t(about)}</Txt>
            </Panel>
          </Pressable>
        ))}
      </View>
      <Field label={t('Phone number (so family can call you)')} value={draft.phone} onChangeText={(phone) => up({ phone })} keyboardType="phone-pad" autoComplete="tel" placeholder="+91 98765 43210" />
    </>
  );
}
