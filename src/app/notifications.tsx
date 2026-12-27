import { useQueryClient } from '@tanstack/react-query';
import { router } from 'expo-router';
import { useEffect, useRef } from 'react';
import { Pressable, View } from 'react-native';
import { api } from '@/lib/api';
import { useSound } from '@/lib/audio';
import { ago, useT } from '@/lib/i18n';
import { useNotices } from '@/lib/session';
import type { Notice } from '@/lib/types';
import { useTheme } from '@/theme';
import { Empty, IconBtn, Load, Panel, Screen, Txt } from '@/ui';
import { Icon } from '@/world/Pixel';

const ICONS: Record<string, string> = { voice_message: 'mic', memory: 'camera', ritual: 'sun', family_joined: 'home', family_left: 'home', nudge: 'leaf' };
const target = (n: Notice) => n.type.startsWith('quest') ? `/quest/${n.reference_id}` : n.type === 'live_call' ? '/call' : n.type === 'memory' ? '/memories' : n.type === 'ritual' || n.type === 'voice_message' ? '/together' : '/';
function Row({ n, fresh }: { n: Notice; fresh: boolean }) {
  const t = useTheme(), { t: tr, locale, say } = useT(), s = useSound(`n-${n.id}`);
  return (
    <Panel fill={fresh ? t.c.soft : t.c.card} pad={false}>
      <View style={{ flexDirection: 'row', alignItems: 'center' }}>
        <Pressable accessibilityRole="button" onPress={() => router.push(target(n) as never)} style={{ flex: 1, flexDirection: 'row', alignItems: 'center', gap: 14, padding: t.pad }}>
          <Icon name={ICONS[n.type] ?? 'scroll'} size={t.icon * 1.5} />
          <View style={{ flex: 1 }}><Txt bold>{say(n.title)}</Txt>{n.body ? <Txt size="sm">{say(n.body)}</Txt> : null}<Txt size="xs" color={t.c.muted}>{ago(n.created_at, tr, locale)}</Txt></View>
        </Pressable>
        <IconBtn icon={s.state === 'playing' ? 'stop' : 'speaker'} label={tr(s.state === 'playing' ? 'Stop' : 'Listen')} onPress={() => s.read('notification', n.id, `${say(n.title, true)}. ${say(n.body, true)}`, locale)} />
      </View>
    </Panel>
  );
}
export default function Notifications() {
  const { t } = useT(), q = useNotices(), qc = useQueryClient(), fresh = useRef<Set<string>>(new Set());
  q.data?.forEach((n) => { if (!n.is_read) fresh.current.add(n.id); });
  const unread = q.data?.some((n) => !n.is_read);
  useEffect(() => { if (unread) api.markRead().then(() => qc.invalidateQueries({ queryKey: ['notices'] })).catch(() => {}); }, [unread, qc]);
  return <Screen title={t('Notifications')} refresh={q.refetch}><Load q={q}>{(all) => all.length ? <>{all.map((n) => <Row key={n.id} n={n} fresh={fresh.current.has(n.id)} />)}</> : <Empty icon="bell" text={t('Nothing new. That is a good thing.')} />}</Load></Screen>;
}
