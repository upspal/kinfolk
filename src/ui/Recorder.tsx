import { useEffect, useRef } from 'react';
import { Pressable, View } from 'react-native';
import { MAX_SECONDS, useRecorder } from '@/lib/audio';
import { useT } from '@/lib/i18n';
import { useTheme } from '@/theme';
import { Icon } from '@/world/Pixel';
import { Bar, Panel, Txt, useAction } from '.';

/** One big button: tap to start, tap to finish. */
export function Recorder({ onDone, auto, idleText }: { onDone: (uri: string, seconds: number) => void; auto?: boolean; idleText: string }) {
  const t = useTheme(), { t: tr } = useT(), { run } = useAction(), r = useRecorder(onDone), began = useRef(false);
  const press = () => run('mic', async () => { if (r.recording) { const x = await r.stop(); onDone(x.uri, x.seconds); } else await r.start(); });
  useEffect(() => { if (auto && !began.current) { began.current = true; press(); } }, [auto]); // eslint-disable-line react-hooks/exhaustive-deps
  const size = t.mode === 'comfort' ? 200 : 160;
  return (
    <View style={{ alignItems: 'center', gap: 14, paddingVertical: 12 }}>
      <Txt center color={t.c.muted}>{r.recording ? tr('Listening...') : idleText}</Txt>
      <Pressable accessibilityRole="button" accessibilityLabel={tr(r.recording ? 'Tap to finish' : 'Tap to speak')} onPress={press} style={({ pressed }) => ({ transform: [{ translateY: pressed ? 3 : 0 }] })}>
        <Panel pad={false} fill={r.recording ? t.c.hibiscus : t.c.marigold} edge={t.c.edge}>
          <View style={{ width: size, height: size, alignItems: 'center', justifyContent: 'center' }}><Icon name={r.recording ? 'stop' : 'mic'} size={size * 0.55} color={r.recording ? '#FFF' : t.c.onWarm} accent={r.recording ? '#FFF' : '#FFF6D8'} /></View>
        </Panel>
      </Pressable>
      <Txt bold size="lg" center>{tr(r.recording ? 'Tap to finish' : 'Tap to speak')}</Txt>
      {r.recording ? <View style={{ alignSelf: 'stretch', gap: 4 }}><Bar value={r.seconds} max={MAX_SECONDS} color={t.c.hibiscus} /><Txt size="xs" center color={t.c.muted}>{Math.floor(r.seconds)}s / {MAX_SECONDS}s</Txt></View> : <Txt size="xs" color={t.c.muted}>{tr('Up to 30 seconds')}</Txt>}
    </View>
  );
}
