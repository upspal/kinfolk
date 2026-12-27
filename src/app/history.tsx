import { View } from 'react-native';
import { dates, useT } from '@/lib/i18n';
import { useActivity } from '@/lib/session';
import { useTheme } from '@/theme';
import { Empty, Load, Screen, Txt } from '@/ui';
import { ActivityRow } from '@/ui/bits';

export default function History() {
  const { t, locale } = useT(), { c } = useTheme(), q = useActivity();
  return (
    <Screen title={t('Family story')} refresh={q.refetch}>
      <Load q={q}>{(all) => {
        if (!all.length) return <Empty icon="book" text={t('Nothing here yet. Your story starts with one small thing.')} />;
        const days = new Map<string, typeof all>();
        for (const a of all) { const d = new Date(a.created_at).toDateString(); days.set(d, [...(days.get(d) ?? []), a]); }
        return <>{[...days].map(([d, list]) => <View key={d} style={{ gap: 14, marginBottom: 14 }}><Txt role="header" bold size="sm" color={c.muted}>{d === new Date().toDateString() ? t('Today') : new Date(d).toLocaleDateString(dates(locale), { weekday: 'long', day: 'numeric', month: 'long' })}</Txt>{list.map((a) => <ActivityRow key={a.id} a={a} />)}</View>)}</>;
      }}</Load>
    </Screen>
  );
}
