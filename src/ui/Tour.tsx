import { router } from 'expo-router';
import * as Speech from 'expo-speech';
import { useEffect, useState } from 'react';
import { Platform, Pressable, View } from 'react-native';
import { stopSound, useSound } from '@/lib/audio';
import { useT } from '@/lib/i18n';
import { STOPS } from '@/lib/tour';
import { useTheme } from '@/theme';
import { Thing } from '@/world/Pixel';
import { useReducedMotion } from '@/world/WorldView';
import { Btn, IconBtn, Panel, Txt } from '.';

/** The garden cat shows a new visitor around. It sits below the garden, blocks nothing, and leaves when asked. */
export function Tour({ step, name, recorded, go, end }: { step: number; name: string; recorded: boolean; go: (n: number) => void; end: () => void }) {
  const t = useTheme(), { t: tr, lang, locale } = useT(), still = useReducedMotion(), sound = useSound('tour');
  const stop = STOPS[step], line = tr(stop.text, { name }), words = line.split(' '), last = step === STOPS.length - 1;
  const [shown, setShown] = useState(0), [aloud, setAloud] = useState(false);
  // Word by word, so no script is ever cut in the middle of a letter.
  useEffect(() => {
    if (still) { setShown(words.length); return; }
    setShown(0);
    const x = setInterval(() => setShown((n) => { if (n >= words.length) clearInterval(x); return n + 1; }), 70);
    return () => clearInterval(x);
  }, [line, still]); // eslint-disable-line react-hooks/exhaustive-deps
  // Recorded once with Bulbul (scripts/tour-voices.mts), so listening costs nothing. The recordings say "Maa", so other families hear the device's voice.
  useEffect(() => {
    if (!aloud) return;
    if (Platform.OS === 'web' && recorded) sound.playMade(async () => `/tour/${lang}-${step}.mp3`).catch(() => {});
    else Speech.speak(line, { language: locale, rate: 0.95 });
    return () => { stopSound(); Speech.stop(); };
  }, [step, aloud]); // eslint-disable-line react-hooks/exhaustive-deps
  const next = () => (last ? end() : go(step + 1)), talking = shown < words.length;
  return (
    <View pointerEvents="box-none" style={{ position: 'absolute', left: 0, right: 0, bottom: 10, paddingHorizontal: 12, alignItems: 'center' }}>
      <View style={{ width: '100%', maxWidth: 536 }}>
        <View pointerEvents="none" style={{ marginLeft: 18, marginBottom: -3, zIndex: 1, transform: [{ translateY: talking && shown % 4 > 1 ? -4 : 0 }] }}><Thing name="cat" scale={6} /></View>
        <Panel fill={t.c.card} edge={t.mode === 'playful' ? t.c.edge : t.c.line}>
          <View accessible accessibilityLiveRegion="polite" accessibilityLabel={line}>
            <Txt bold>{words.slice(0, shown).join(' ')}<Txt bold color="transparent">{(shown ? ' ' : '') + words.slice(shown).join(' ')}</Txt></Txt>
            <Txt size="xs" color={t.c.muted}>{tr('Powered by {x}', { x: `Sarvam ${stop.by}` })}</Txt>
          </View>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8, marginTop: 8 }}>
            {stop.open ? <Btn kind="warm" style={{ flex: 1 }} label={tr('Try it')} onPress={() => { go(step + 1); router.push(stop.open as never); }} /> : null}
            <Btn style={{ flex: 1 }} kind={stop.open ? 'plain' : 'primary'} label={tr(last ? 'Start exploring' : step ? 'Next' : 'Show me around')} onPress={next} />
          </View>
          <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 8, marginBottom: -8 }}>
            <IconBtn icon={aloud ? 'stop' : 'speaker'} label={tr(aloud ? 'Stop' : 'Listen')} onPress={() => setAloud(!aloud)} />
            <View style={{ flexDirection: 'row', gap: 6 }} aria-hidden>{STOPS.map((_, i) => <View key={i} style={{ width: 8, height: 8, backgroundColor: i <= step ? t.c.marigold : t.c.line }} />)}</View>
            {last ? <View style={{ width: t.touch }} /> : <Pressable accessibilityRole="button" onPress={end} style={{ minHeight: t.touch, justifyContent: 'center', paddingHorizontal: 6, flexShrink: 1 }}><Txt size="sm" bold color={t.c.muted} style={{ textAlign: 'right' }}>{tr('Skip tutorial')}</Txt></Pressable>}
          </View>
        </Panel>
      </View>
    </View>
  );
}
