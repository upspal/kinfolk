import { useEffect, useMemo, useState } from 'react';
import { AccessibilityInfo, Animated, Easing, Platform, Pressable, View } from 'react-native';
import { BEDS } from '@/lib/flowers';
import type { Profile } from '@/lib/types';
import { Avatar, Icon, Pixels, Thing } from './Pixel';
import { dayPart, paintScene, SCENE, seasonOf, SPOTS } from './scene';
import { personArt, thingArt } from './sprites';

export function useReducedMotion() {
  const [reduced, set] = useState(false);
  useEffect(() => {
    AccessibilityInfo.isReduceMotionEnabled().then(set).catch(() => {});
    const s = AccessibilityInfo.addEventListener('reduceMotionChanged', set);
    return () => s.remove();
  }, []);
  return reduced;
}

const useNativeDriver = Platform.OS !== 'web';
const useValue = (from = 0) => useState(() => new Animated.Value(from))[0];
/** Steps between whole pixels, like an old console sprite. */
const steps = (n: number) => (x: number) => Math.round(x * Math.max(1, Math.round(n))) / Math.max(1, Math.round(n));
const go = (v: Animated.Value, toValue: number, duration: number, easing: (x: number) => number = Easing.linear) => Animated.timing(v, { toValue, duration, easing, useNativeDriver });

function Bob({ children, px, delay, still }: { children: React.ReactNode; px: number; delay: number; still: boolean }) {
  const y = useValue();
  useEffect(() => {
    if (still) { y.setValue(0); return; }
    const loop = Animated.loop(Animated.sequence([Animated.delay(620), go(y, -px, 1), Animated.delay(420), go(y, 0, 1)])), x = setTimeout(() => loop.start(), delay);
    return () => { clearTimeout(x); loop.stop(); };
  }, [still, delay, y, px]);
  return <Animated.View style={{ transform: [{ translateY: y }] }}>{children}</Animated.View>;
}

function Cloud({ top, px, width, seconds, start }: { top: number; px: number; width: number; seconds: number; start: number }) {
  const x = useValue(start), way = width / px + 26;
  useEffect(() => {
    let on = true; x.setValue(start);
    const drift = (from: number) => go(x, 1, seconds * 1000 * (1 - from), steps(way * (1 - from))).start(({ finished }) => { if (finished && on) { x.setValue(0); drift(0); } });
    drift(start);
    return () => { on = false; x.stopAnimation(); };
  }, [seconds, start, x, way]);
  const block = (l: number, t: number, w: number, h: number) => <View style={{ position: 'absolute', left: l * px, top: t * px, width: w * px, height: h * px, backgroundColor: '#FFFFFF' }} />;
  return <Animated.View style={{ pointerEvents: 'none', position: 'absolute', top: top * px, opacity: 0.85, transform: [{ translateX: x.interpolate({ inputRange: [0, 1], outputRange: [-26 * px, width] }) }] }}>{block(0, 3, 22, 3)}{block(4, 1, 9, 3)}{block(10, 0, 7, 4)}</Animated.View>;
}

function Rain({ px, height }: { px: number; height: number }) {
  const y = useValue();
  useEffect(() => { const a = Animated.loop(go(y, 1, 900, steps(height / px))); a.start(); return () => a.stop(); }, [y, height, px]);
  return (
    <Animated.View style={{ pointerEvents: 'none', position: 'absolute', left: 0, right: 0, top: 0, height: height * 2, transform: [{ translateY: y.interpolate({ inputRange: [0, 1], outputRange: [-height, 0] }) }] }}>
      {Array.from({ length: 44 }, (_, i) => <View key={i} style={{ position: 'absolute', left: `${(i * 37) % 100}%`, top: ((i * 53) % 100) / 100 * height + (i % 2 ? height : 0), width: px, height: px * 3, backgroundColor: '#EAF7FF', opacity: 0.55 }} />)}
    </Animated.View>
  );
}

function Hearts({ px, run }: { px: number; run: number }) {
  const t = useValue();
  useEffect(() => { if (!run) return; t.setValue(0); const a = go(t, 1, 1100, steps(12)); a.start(); return () => a.stop(); }, [run, t]);
  return <Animated.View style={{ pointerEvents: 'none', position: 'absolute', top: -8 * px, alignSelf: 'center', opacity: t.interpolate({ inputRange: [0, 0.01, 0.99, 1], outputRange: [0, 1, 0.3, 0] }), transform: [{ translateY: t.interpolate({ inputRange: [0, 1], outputRange: [0, -12 * px] }) }] }}><Icon name="heart" size={11 * Math.max(1, Math.round(px * 0.7))} color="#8E1F45" accent="#F0507F" /></Animated.View>;
}

export function WorldView({ width, warmth, people, items, crop = 0, still = false, now = new Date(), flowers = [], onFlower }: {
  width: number; warmth: number; people: Pick<Profile, 'id' | 'display_name' | 'avatar_key' | 'accessory_key'>[];
  items: string[]; crop?: number; still?: boolean; now?: Date; flowers?: { id: string; art: string; label: string }[]; onFlower?: (id: string) => void;
}) {
  const reduced = useReducedMotion() || still;
  const px = width / SCENE.w, height = SCENE.h * px;
  const part = dayPart(now.getHours()), season = seasonOf(now.getMonth());
  const key = items.slice().sort().join();
  const art = useMemo(() => paintScene({ warmth, part, season, items: key.split(',') }), [warmth, part, season, key]);
  const [hearts, setHearts] = useState<Record<string, number>>({});
  const feet = 98, crowd = Math.min(people.length, 6), many = crowd > 2;
  // From three people on, the outer two stand where the pets and two of the beds were.
  const spot = (k: string) => (many && k === 'cat' ? 12 : many && k === 'dog' ? 105 : SPOTS[k][0]);
  const beds = many ? BEDS.filter(([x]) => x !== 84 && x !== 12 && !(x === 107 && items.includes('dog'))) : BEDS;
  return (
    <View style={{ width, height: height - crop * px, overflow: 'hidden' }} accessible={false}>
      <View style={{ marginTop: -crop * px }}>
        <View accessible accessibilityRole="image" accessibilityLabel={`Your shared garden, warmth ${warmth} of 100`}><Pixels art={art} width={width} /></View>
        {!reduced && part !== 'night' && <><Cloud top={9} px={px} width={width} seconds={95} start={0.25} /><Cloud top={21} px={px} width={width} seconds={130} start={0.62} /></>}
        {['parrot', 'cat', 'dog'].filter((k) => items.includes(k)).map((k, i) => {
          const a = thingArt(k)!;
          return <View key={k} style={{ position: 'absolute', left: spot(k) * px, top: SPOTS[k][1] * px, width: a.w * px }}><Bob px={px} delay={400 + i * 350} still={reduced}><Thing name={k} scale={px} /></Bob></View>;
        })}
        {flowers.slice(0, beds.length).map((f, i) => (
          <Pressable key={f.id} onPress={() => onFlower?.(f.id)} hitSlop={8} accessibilityRole="button" accessibilityLabel={f.label} style={({ pressed }) => ({ position: 'absolute', left: (beds[i][0] - 1) * px, top: (beds[i][1] - 1) * px, transform: [{ translateY: pressed ? px : 0 }] })}>
            <Bob px={i ? 0 : px} delay={900} still={reduced || i > 0}><Thing name={f.art} scale={px} /></Bob>
          </Pressable>
        ))}
        {people.slice(0, 6).map((p, i) => {
          const a = personArt(p.avatar_key, p.accessory_key), scale = px * 1.35;
          const x = (crowd > 3 ? 64 : 60) + (i - (crowd - 1) / 2) * (crowd > 3 ? 88 / (crowd + 1) : 21);
          return (
            <Pressable key={p.id} onPress={() => setHearts((h) => ({ ...h, [p.id]: (h[p.id] ?? 0) + 1 }))} accessibilityRole="button" accessibilityLabel={p.display_name}
              style={{ position: 'absolute', left: x * px - (a.w * scale) / 2, top: feet * px - a.h * scale }}>
              <Hearts px={px} run={hearts[p.id] ?? 0} />
              <Bob px={px} delay={i * 480} still={reduced}><Avatar avatar={p.avatar_key} accessory={p.accessory_key} scale={scale} /></Bob>
            </Pressable>
          );
        })}
        {!reduced && season === 'monsoon' && <Rain px={px} height={height} />}
      </View>
    </View>
  );
}
