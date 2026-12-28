import { router } from 'expo-router';
import { Pressable, View } from 'react-native';
import { useT } from '@/lib/i18n';
import { levelOf, useFamily } from '@/lib/session';
import { useTheme } from '@/theme';
import { Bar, Btn, IconBtn, Loading, Panel, Screen, Section, Txt } from '@/ui';
import { Avatar, Icon } from '@/world/Pixel';
import { Invite } from './index';

export default function Me() {
  const { t } = useT(), { c } = useTheme(), { me, family, members, progress, partner } = useFamily();
  if (!family || !me) return <Loading />;
  const xp = progress?.total_xp ?? 0, lv = levelOf(xp), streak = progress?.current_streak ?? 0;
  return (
    <Screen title={me.display_name} back={false} right={<IconBtn icon="gear" label={t('Settings')} onPress={() => router.push('/settings')} />}>
      <Panel>
        <View style={{ flexDirection: 'row', gap: 18, alignItems: 'flex-end' }}>
          <Pressable accessibilityRole="button" accessibilityLabel={t('Change your character')} onPress={() => router.push('/character')}><Avatar avatar={me.avatar_key} accessory={me.accessory_key} scale={6} /></Pressable>
          <View style={{ flex: 1, gap: 8 }}><Txt display size="xl">{t('Level')} {lv.level}</Txt><Bar value={lv.into} max={lv.need} /><Txt size="xs" color={c.muted}>{xp} XP ({lv.into}/{lv.need})</Txt></View>
        </View>
        <Btn kind="plain" icon="person" style={{ marginTop: 14 }} label={t('Change your character')} onPress={() => router.push('/character')} />
      </Panel>
      <Panel><View style={{ flexDirection: 'row', alignItems: 'center', gap: 14 }}><Icon name="sun" size={44} /><View style={{ flex: 1 }}><Txt display size="lg">{streak} {t(streak === 1 ? 'day' : 'days')}</Txt><Txt size="sm" color={c.muted}>{t('Days you kept in touch')}</Txt></View></View></Panel>
      <Btn kind="warm" icon="leaf" label={t('Your garden')} onPress={() => router.push('/garden')} />
      <Btn kind="plain" icon="heart" label={t('Warmth')} onPress={() => router.push('/warmth')} />
      <Btn kind="plain" icon="book" label={t('Family story')} onPress={() => router.push('/history')} />
      <Section title={family.name} />
      <View style={{ flexDirection: 'row', gap: 20, flexWrap: 'wrap' }}>{members.map((m) => <View key={m.id} style={{ alignItems: 'center', maxWidth: 130 }}><Avatar avatar={m.avatar_key} accessory={m.accessory_key} scale={4} /><Txt size="sm" bold center lines={2}>{m.display_name}</Txt></View>)}</View>
      {members.length < family.max_members ? <Invite code={family.invite_code} room={partner ? family.max_members - members.length : 0} /> : null}
    </Screen>
  );
}
