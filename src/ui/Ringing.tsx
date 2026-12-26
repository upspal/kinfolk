import { useQuery, useQueryClient } from '@tanstack/react-query';
import { router, usePathname } from 'expo-router';
import { View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { api } from '@/lib/api';
import { useT } from '@/lib/i18n';
import { useFamily } from '@/lib/session';
import { useTheme } from '@/theme';
import { Avatar } from '@/world/Pixel';
import { Btn, Panel, Txt, useAction } from '.';

/** Somebody is calling: shown over whatever is open. */
export function Ringing() {
  const t = useTheme(), { t: tr } = useT(), { me, members, nameOf } = useFamily(), qc = useQueryClient(), inset = useSafeAreaInsets(), { busy, run } = useAction(), path = usePathname();
  // Live updates bring a call at once. Asking again notices when it has stopped ringing.
  const q = useQuery({ queryKey: ['ringing', me.id], queryFn: api.ringing, staleTime: 0, refetchInterval: (x) => (x.state.data ? 5_000 : 20_000) });
  const call = q.data, from = members.find((m) => m.id === call?.caller_id);
  if (!call || path.startsWith('/live/')) return null;
  const clear = () => qc.setQueryData(['ringing', me.id], null);
  return (
    <View accessibilityRole="alert" style={{ position: 'absolute', left: 0, right: 0, top: 0, bottom: 0, zIndex: 50, backgroundColor: 'rgba(12,16,30,0.6)', justifyContent: 'center', padding: 20, paddingTop: inset.top + 20 }}>
      <View style={{ width: '100%', maxWidth: 440, alignSelf: 'center' }}>
        <Panel fill={t.c.card}>
          <View style={{ alignItems: 'center', gap: 10, paddingVertical: 10 }}>
            {from ? <Avatar avatar={from.avatar_key} accessory={from.accessory_key} scale={8} /> : null}
            <Txt role="header" display size="xl" center>{tr('{name} is calling', { name: nameOf(call.caller_id) })}</Txt>
          </View>
          <Btn big icon="phone" label={tr('Pick up')} busy={busy === 'yes'} onPress={() => run('yes', async () => {
            const there = await api.answerCall(call.id); clear();
            if (there) router.push(`/live/${call.id}`);
          })} />
          <Btn kind="quiet" label={tr('Not now')} busy={busy === 'no'} onPress={() => run('no', async () => { await api.endCall(call.id); clear(); })} />
        </Panel>
      </View>
    </View>
  );
}
