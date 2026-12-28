import { useLocalSearchParams } from 'expo-router';
import { useRef, useState } from 'react';
import { Pressable, View, type ScrollViewInstance } from 'react-native';
import { glide } from '@/lib/glide';
import { dates, useT } from '@/lib/i18n';
import { useFlowers } from '@/lib/session';
import { useTheme } from '@/theme';
import { Btn, Empty, Load, Panel, Screen, Txt } from '@/ui';
import { KeptLine, VoiceRow } from '@/ui/bits';
import { Thing } from '@/world/Pixel';

/** Every call and voice note grows a flower. Tapping one goes back to that day. */
export default function Flowers() {
  const { at } = useLocalSearchParams<{ at?: string }>(), t = useTheme(), { t: tr, locale } = useT(), q = useFlowers(true), [picked, pick] = useState<string>(), page = useRef<ScrollViewInstance>(null), comfort = t.mode === 'comfort';
  const day = (d: string, long?: boolean) => new Date(d).toLocaleDateString(dates(locale), long ? { weekday: 'long', day: 'numeric', month: 'long' } : { day: 'numeric', month: 'short' });
  const show = (id: string) => { pick(id); glide(page, 0); };
  return (
    <Screen title={tr('Flowers that remember')} scroller={page} refresh={q.refetch}>
      <Load q={q}>{(all) => {
        if (!all.length) return <Empty icon="leaf" text={tr('Your first call or voice note will grow a flower here.')} />;
        const i = Math.max(0, all.findIndex((f) => f.id === (picked ?? at))), f = all[i];
        return <>
          <Panel fill={t.c.soft}>
            <View style={{ alignItems: 'center', gap: 6 }}>
              <Thing name={f.art} scale={comfort ? 11 : 9} />
              <Txt role="header" display size="xl" center>{day(f.at, true)}</Txt>
              <Txt center bold>{tr(f.kind === 'call' ? '{name} called {x}' : '{name} left {x} a voice message', { name: f.by, x: f.to })}</Txt>
              {f.bud ? <Txt center size="sm">{tr('This bud opens when you listen.')}</Txt> : null}
              {f.kind === 'voice' && !f.voice ? <Txt center size="sm" color={t.c.muted}>{tr('This note is just between {name} and {x}.', { name: f.by, x: f.to })}</Txt> : null}
              {f.kind === 'call' && !f.lines.length ? <Txt center size="sm" color={t.c.muted}>{tr('No words were kept from this call, only that you talked.')}</Txt> : null}
            </View>
          </Panel>
          {f.voice ? <VoiceRow ahead key={f.id} v={f.voice} /> : null}
          {f.lines.map((l) => <Panel key={l.text}><KeptLine l={l} /></Panel>)}
          <View style={{ flexDirection: 'row', gap: 8 }}>
            <Btn kind="plain" style={{ flex: 1 }} label={tr('Older')} disabled={i === all.length - 1} onPress={() => pick(all[i + 1].id)} />
            <Btn kind="plain" style={{ flex: 1 }} label={tr('Newer')} disabled={i === 0} onPress={() => pick(all[i - 1].id)} />
          </View>
          <Txt size="sm" color={t.c.muted}>{tr('Every call and voice note grows a flower here. Tap one to go back to that day.')}</Txt>
          <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
            {all.map((x) => <Pressable key={x.id} accessibilityRole="button" aria-selected={x.id === f.id} accessibilityLabel={`${day(x.at)}. ${tr(x.kind === 'call' ? '{name} called {x}' : '{name} left {x} a voice message', { name: x.by, x: x.to })}`} onPress={() => show(x.id)}
              style={{ width: comfort ? 98 : 78, paddingVertical: 10, alignItems: 'center', gap: 4, backgroundColor: x.id === f.id ? t.c.soft : t.c.card, borderWidth: t.border, borderColor: x.id === f.id ? t.c.ink : t.c.idle, borderRadius: t.radius }}>
              <Thing name={x.art} scale={comfort ? 4 : 3} /><Txt size="xs" bold>{day(x.at)}</Txt>
            </Pressable>)}
          </View>
        </>;
      }}</Load>
    </Screen>
  );
}
