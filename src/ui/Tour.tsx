import { router } from 'expo-router';
import * as Speech from 'expo-speech';
import { useEffect, useMemo, useRef, useState } from 'react';
import { Animated, Easing, Platform, Pressable, View } from 'react-native';
import { stopSound, useSound } from '@/lib/audio';
import { blip, boing } from '@/lib/blip';
import { translate, useT } from '@/lib/i18n';
import { letters } from '@/lib/letters-of';
import { STOPS } from '@/lib/tour';
import { useTheme } from '@/theme';
import { Thing } from '@/world/Pixel';
import { useReducedMotion } from '@/world/WorldView';
import { Btn, IconBtn, Panel, Txt } from '.';

const useNativeDriver = Platform.OS !== 'web';
const move = (v: Animated.Value, toValue: number, duration: number, easing = Easing.out(Easing.quad)) => Animated.timing(v, { toValue, duration, easing, useNativeDriver });

/** Lets the rest of Home fall back a little while the cat talks. Everything under it can still be tapped. */
export function Dim({ on }: { on: boolean }) {
  const [v] = useState(() => new Animated.Value(0)), [here, setHere] = useState(on);
  useEffect(() => {
    if (on) setHere(true);
    const a = move(v, on ? 1 : 0, on ? 500 : 250); a.start(({ finished }) => { if (finished && !on) setHere(false); });
    return () => a.stop();
  }, [on, v]);
  return here ? <Animated.View style={{ pointerEvents: 'none', position: 'absolute', top: 0, bottom: 0, left: 0, right: 0, zIndex: 1, backgroundColor: '#0E1430', opacity: v.interpolate({ inputRange: [0, 1], outputRange: [0, 0.55] }) }} /> : null;
}

/** The garden cat shows a new visitor around. She hops, talks in blips, blocks nothing, and leaves when asked. */
export function Tour({ step, name, recorded, go, end }: { step: number; name: string; recorded: boolean; go: (n: number) => void; end: () => void }) {
  const t = useTheme(), { t: tr, lang, locale } = useT(), still = useReducedMotion(), sound = useSound('tour');
  const stop = STOPS[step], line = tr(stop.text, { name }), parts = useMemo(() => letters(line), [line]), last = step === STOPS.length - 1;
  const [shown, setShown] = useState(0), [aloud, setAloud] = useState(false), quiet = useRef(aloud), type = useRef<ReturnType<typeof setInterval>>(undefined);
  quiet.current = aloud;
  const [box] = useState(() => new Animated.Value(1)), [hop] = useState(() => new Animated.Value(0)), [squash] = useState(() => new Animated.Value(1));
  // The box slides up once.
  useEffect(() => { if (still) { box.setValue(0); return; } const a = Animated.timing(box, { toValue: 0, duration: 420, easing: Easing.out(Easing.back(1.3)), useNativeDriver }); a.start(); return () => a.stop(); }, [box, still]);
  // Each line: a hop, then the letters come in one by one with her voice.
  useEffect(() => {
    if (still) { setShown(parts.length); return; }
    setShown(0);
    const jump = Animated.sequence([move(squash, 0.8, 70), Animated.parallel([move(squash, 1.08, 90), move(hop, -30, 170)]), move(hop, 0, 160, Easing.in(Easing.quad)), move(squash, 0.84, 60), move(squash, 1, 90)]);
    const wait = setTimeout(() => {
      if (!quiet.current) boing();
      jump.start();
      let n = 0;
      type.current = setInterval(() => {
        n += 1; setShown(n);
        if (n % 2 && parts[n - 1]?.trim() && !quiet.current) blip();
        if (n >= parts.length) clearInterval(type.current);
      }, 32);
    }, step ? 60 : 380);
    return () => { clearTimeout(wait); clearInterval(type.current); jump.stop(); hop.setValue(0); squash.setValue(1); };
  }, [line, still]); // eslint-disable-line react-hooks/exhaustive-deps
  // Recorded once with Bulbul (scripts/tour-voices.mts), so listening costs nothing. The recordings say "Maa", so other families hear the device's voice.
  useEffect(() => {
    if (!aloud) return;
    if (Platform.OS === 'web' && recorded) sound.playMade(async () => `/tour/${lang}-${step}.mp3`).catch(() => {});
    else Speech.speak(translate(lang, stop.text, { name }, true), { language: locale, rate: 0.95 });
    return () => { stopSound(); Speech.stop(); };
  }, [step, aloud]); // eslint-disable-line react-hooks/exhaustive-deps
  const leave = () => { if (still) return end(); move(box, 1, 200, Easing.in(Easing.quad)).start(end); };
  const next = () => (last ? leave() : go(step + 1)), talking = shown < parts.length;
  return (
    <Animated.View style={{ pointerEvents: 'box-none', position: 'absolute', left: 0, right: 0, bottom: 10, paddingHorizontal: 12, alignItems: 'center', transform: [{ translateY: box.interpolate({ inputRange: [0, 1], outputRange: [0, 420] }) }] }}>
      <View style={{ width: '100%', maxWidth: 536 }}>
        <Animated.View style={{ pointerEvents: 'none', alignSelf: 'flex-start', marginLeft: 18, marginBottom: -3, zIndex: 1, transformOrigin: 'bottom', transform: [{ translateY: hop }, { scaleY: squash }] }}>
          <View style={{ transform: [{ translateY: talking && shown % 6 > 2 ? -3 : 0 }] }}><Thing name="cat" scale={6} /></View>
        </Animated.View>
        <Panel fill={t.c.card} edge={t.mode === 'playful' ? t.c.edge : t.c.line}>
          <Pressable onPress={() => { clearInterval(type.current); setShown(parts.length); }} accessible accessibilityLiveRegion="polite" accessibilityLabel={line}>
            <Txt bold>{parts.slice(0, shown).join('')}<Txt bold color="transparent">{parts.slice(shown).join('')}</Txt></Txt>
            <Txt size="xs" color={t.c.muted}>{tr('Powered by {x}', { x: `Sarvam ${stop.by}` })}</Txt>
          </Pressable>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8, marginTop: 8 }}>
            {stop.open ? <Btn kind="warm" style={{ flex: 1 }} label={tr('Try it')} onPress={() => { if (last) end(); else go(step + 1); router.push(stop.open as never); }} /> : null}
            <Btn style={{ flex: 1 }} kind={stop.open ? 'plain' : 'primary'} label={tr(last ? 'Start exploring' : step ? 'Next' : 'Show me around')} onPress={next} />
          </View>
          <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 8, marginBottom: -8 }}>
            <IconBtn icon={aloud ? 'stop' : 'speaker'} label={tr(aloud ? 'Stop' : 'Listen')} onPress={() => setAloud(!aloud)} />
            <View style={{ flexDirection: 'row', gap: 6 }} aria-hidden>{STOPS.map((_, i) => <View key={i} style={{ width: 8, height: 8, backgroundColor: i <= step ? t.c.marigold : t.c.line }} />)}</View>
            {last ? <View style={{ width: t.touch }} /> : <Pressable accessibilityRole="button" onPress={leave} style={{ minHeight: t.touch, justifyContent: 'center', paddingHorizontal: 6, flexShrink: 1 }}><Txt size="sm" bold color={t.c.muted} style={{ textAlign: 'right' }}>{tr('Skip tutorial')}</Txt></Pressable>}
          </View>
        </Panel>
      </View>
    </Animated.View>
  );
}
