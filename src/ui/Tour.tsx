import * as Speech from 'expo-speech';
import { useEffect, useMemo, useRef, useState, type RefObject } from 'react';
import { Animated, Easing, Platform, Pressable, View } from 'react-native';
import { recording, stopSound, useSound } from '@/lib/audio';
import { blip, boing } from '@/lib/blip';
import { translate, useT } from '@/lib/i18n';
import { letters } from '@/lib/letters-of';
import { STOPS } from '@/lib/tour';
import { useTheme } from '@/theme';
import { Thing } from '@/world/Pixel';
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

/** Letters arrive one by one, with her voice. Kept apart so that only the text is redrawn. Timed by the clock, so a slow phone skips letters rather than lag. */
function Typed({ line, wait, quiet, done }: { line: string; wait: number; quiet: RefObject<boolean>; done: () => void }) {
  const t = useTheme(), parts = useMemo(() => letters(line), [line]), [shown, setShown] = useState(0), all = shown >= parts.length;
  useEffect(() => {
    if (all) { done(); return; }
    const from = Date.now() + (shown ? 0 : wait) - shown * 34;
    const x = setInterval(() => {
      const n = Math.min(parts.length, Math.floor((Date.now() - from) / 34));
      if (n < 1) return;
      setShown((was) => { if (n > was && n % 2 && parts[n - 1]?.trim() && !quiet.current) blip(); return Math.max(was, n); });
    }, 17);
    return () => clearInterval(x);
  }, [all]); // eslint-disable-line react-hooks/exhaustive-deps
  // Three lines' room from the start, so the box keeps its size from one line to the next.
  return <Pressable onPress={() => setShown(parts.length)} accessible accessibilityLiveRegion="polite" accessibilityLabel={line} style={{ minHeight: Math.round(t.size.md * 1.45) * 3 }}>
    <Txt bold>{parts.slice(0, shown).join('')}<Txt bold color="transparent">{parts.slice(shown).join('')}</Txt></Txt>
  </Pressable>;
}

/**
 * The garden cat shows a new visitor around. She hops, talks in blips, blocks nothing, and leaves when asked.
 * This plays with "reduce motion" on too: battery savers and office computers switch it on unasked, and the movement here is small and slow.
 */
export function Tour({ stops, step, name, recorded, next: go, end }: { stops: number[]; step: number; name: string; recorded: boolean; next: () => void; end: () => void }) {
  const t = useTheme(), { t: tr, lang, locale } = useT(), sound = useSound('tour');
  const at = stops[step], stop = STOPS[at], line = tr(stop.text, { name }), last = step === stops.length - 1, wait = step ? 380 : 450;
  const [aloud, setAloud] = useState(false), quiet = useRef(aloud), nod = useRef<Animated.CompositeAnimation>(undefined);
  quiet.current = aloud;
  const [box] = useState(() => new Animated.Value(1)), [hop] = useState(() => new Animated.Value(0)), [squash] = useState(() => new Animated.Value(1)), [head] = useState(() => new Animated.Value(0));
  // The box slides up once.
  useEffect(() => { const a = Animated.timing(box, { toValue: 0, duration: 480, easing: Easing.out(Easing.back(1.2)), useNativeDriver }); a.start(); return () => a.stop(); }, [box]);
  // Each line: a hop, then she nods while the letters come in.
  useEffect(() => {
    const jump = Animated.sequence([move(squash, 0.8, 70), Animated.parallel([move(squash, 1.08, 90), move(hop, -30, 170)]), move(hop, 0, 160, Easing.in(Easing.quad)), move(squash, 0.84, 60), move(squash, 1, 90)]);
    nod.current = Animated.loop(Animated.sequence([move(head, -3, 90), move(head, 0, 90)]));
    const x = setTimeout(() => { if (!quiet.current) boing(); jump.start(); nod.current?.start(); }, wait - 80);
    return () => { clearTimeout(x); jump.stop(); nod.current?.stop(); hop.setValue(0); squash.setValue(1); head.setValue(0); };
  }, [line]); // eslint-disable-line react-hooks/exhaustive-deps
  // Recorded once with Bulbul (scripts/tour-voices.mts), so listening costs nothing. The recordings say "Maa", so other families hear the device's voice.
  useEffect(() => {
    if (!aloud) return;
    if (Platform.OS === 'web' && recorded) sound.playMade(async () => recording(`${lang}-${at}`)).catch(() => {});
    else Speech.speak(translate(lang, stop.text, { name }, true), { language: locale, rate: 0.95 });
    return () => { stopSound(); Speech.stop(); };
  }, [at, aloud]); // eslint-disable-line react-hooks/exhaustive-deps
  const leave = () => { move(box, 1, 200, Easing.in(Easing.quad)).start(end); };
  const next = () => (last ? leave() : go());
  return (
    <Animated.View style={{ pointerEvents: 'box-none', position: 'absolute', left: 0, right: 0, bottom: 10, paddingHorizontal: 12, alignItems: 'center', transform: [{ translateY: box.interpolate({ inputRange: [0, 1], outputRange: [0, 420] }) }] }}>
      <View style={{ width: '100%', maxWidth: 536 }}>
        <Animated.View style={{ pointerEvents: 'none', alignSelf: 'flex-start', marginLeft: 18, marginBottom: -3, zIndex: 1, transformOrigin: 'bottom', transform: [{ translateY: hop }, { scaleY: squash }] }}>
          <Animated.View style={{ transform: [{ translateY: head }] }}><Thing name="cat" scale={6} /></Animated.View>
        </Animated.View>
        <Panel fill={t.c.card} edge={t.mode === 'playful' ? t.c.edge : t.c.line}>
          <Typed key={line} line={line} wait={wait} quiet={quiet} done={() => { nod.current?.stop(); head.setValue(0); }} />
          <Txt size="xs" color={t.c.muted}>{tr('Powered by {x}', { x: `Sarvam ${stop.by}` })}</Txt>
          <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 8, marginTop: 6 }}>
            {last ? null : <Pressable accessibilityRole="button" onPress={leave} style={{ minHeight: t.touch, justifyContent: 'center', flexShrink: 1 }}><Txt size="sm" bold color={t.c.muted}>{tr('Skip tutorial')}</Txt></Pressable>}
            <View style={{ flexDirection: 'row', gap: 5 }} aria-hidden>{stops.map((n, i) => <View key={n} style={{ width: 7, height: 7, backgroundColor: i <= step ? t.c.marigold : t.c.muted, opacity: i <= step ? 1 : 0.45 }} />)}</View>
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 4, flexShrink: 1 }}><IconBtn icon={aloud ? 'stop' : 'speaker'} label={tr(aloud ? 'Stop' : 'Listen')} onPress={() => setAloud(!aloud)} /><Btn kind={last ? 'primary' : 'warm'} style={{ flexShrink: 1 }} label={tr(last ? 'Start exploring' : 'Next')} onPress={next} /></View>
          </View>
        </Panel>
      </View>
    </Animated.View>
  );
}
