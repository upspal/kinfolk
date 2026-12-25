import { useEffect, useMemo, useState } from 'react';
import { AccessibilityInfo, Pressable, View } from 'react-native';
import Animated, { cancelAnimation, Easing, useAnimatedStyle, useSharedValue, withDelay, withRepeat, withSequence, withTiming } from 'react-native-reanimated';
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

/** Steps between whole pixels, like an old console sprite. */
function Bob({ children, px, delay, still }: { children: React.ReactNode; px: number; delay: number; still: boolean }) {
  const y = useSharedValue(0);
  useEffect(() => {
    if (still) { cancelAnimation(y); y.value = 0; return; }
    y.value = withDelay(delay, withRepeat(withSequence(withTiming(0, { duration: 620 }), withTiming(1, { duration: 1 }), withTiming(1, { duration: 420 }), withTiming(0, { duration: 1 })), -1));
    return () => cancelAnimation(y);
  }, [still, delay, y]);
  const st = useAnimatedStyle(() => ({ transform: [{ translateY: -Math.round(y.value) * px }] }));
  return <Animated.View style={st}>{children}</Animated.View>;
}

function Cloud({ top, px, width, seconds, start }: { top: number; px: number; width: number; seconds: number; start: number }) {
  const x = useSharedValue(start);
  useEffect(() => {
    x.value = withSequence(withTiming(1, { duration: seconds * 1000 * (1 - start), easing: Easing.linear }), withRepeat(withSequence(withTiming(0, { duration: 1 }), withTiming(1, { duration: seconds * 1000, easing: Easing.linear })), -1));
    return () => cancelAnimation(x);
  }, [seconds, start, x]);
  const st = useAnimatedStyle(() => ({ transform: [{ translateX: Math.round((x.value * (width + 26 * px) - 26 * px) / px) * px }] }));
  const block = (l: number, t: number, w: number, h: number) => <View style={{ position: 'absolute', left: l * px, top: t * px, width: w * px, height: h * px, backgroundColor: '#FFFFFF' }} />;
  return <Animated.View pointerEvents="none" style={[{ position: 'absolute', top: top * px, opacity: 0.85 }, st]}>{block(0, 3, 22, 3)}{block(4, 1, 9, 3)}{block(10, 0, 7, 4)}</Animated.View>;
}

function Rain({ px, height }: { px: number; height: number }) {
  const y = useSharedValue(0);
  useEffect(() => { y.value = withRepeat(withTiming(1, { duration: 900, easing: Easing.linear }), -1); return () => cancelAnimation(y); }, [y]);
  const st = useAnimatedStyle(() => ({ transform: [{ translateY: Math.round((y.value * height) / px) * px - height }] }));
  return (
    <Animated.View pointerEvents="none" style={[{ position: 'absolute', left: 0, right: 0, top: 0, height: height * 2 }, st]}>
      {Array.from({ length: 44 }, (_, i) => <View key={i} style={{ position: 'absolute', left: `${(i * 37) % 100}%`, top: ((i * 53) % 100) / 100 * height + (i % 2 ? height : 0), width: px, height: px * 3, backgroundColor: '#EAF7FF', opacity: 0.55 }} />)}
    </Animated.View>
  );
}

function Hearts({ px, run }: { px: number; run: number }) {
  const t = useSharedValue(0);
  useEffect(() => { if (run) { t.value = 0; t.value = withTiming(1, { duration: 1100 }); } }, [run, t]);
  const st = useAnimatedStyle(() => ({ opacity: t.value === 0 || t.value === 1 ? 0 : 1 - t.value * 0.7, transform: [{ translateY: -Math.round(t.value * 12) * px }] }));
  return <Animated.View pointerEvents="none" style={[{ position: 'absolute', top: -8 * px, alignSelf: 'center' }, st]}><Icon name="heart" size={11 * Math.max(1, Math.round(px * 0.7))} color="#8E1F45" accent="#F0507F" /></Animated.View>;
}

export function WorldView({ width, warmth, people, items, crop = 0, still = false, now = new Date() }: {
  width: number; warmth: number; people: Pick<Profile, 'id' | 'display_name' | 'avatar_key' | 'accessory_key'>[];
  items: string[]; crop?: number; still?: boolean; now?: Date;
}) {
  const reduced = useReducedMotion() || still;
  const px = width / SCENE.w, height = SCENE.h * px;
  const part = dayPart(now.getHours()), season = seasonOf(now.getMonth());
  const key = items.slice().sort().join();
  const art = useMemo(() => paintScene({ warmth, part, season, items: key.split(',') }), [warmth, part, season, key]);
  const [hearts, setHearts] = useState<Record<string, number>>({});
  const feet = 98;
  return (
    <View style={{ width, height: height - crop * px, overflow: 'hidden' }} accessible={false}>
      <View style={{ marginTop: -crop * px }}>
        <View accessible accessibilityRole="image" accessibilityLabel={`Your shared garden, warmth ${warmth} of 100`}><Pixels art={art} width={width} /></View>
        {!reduced && part !== 'night' && <><Cloud top={9} px={px} width={width} seconds={95} start={0.25} /><Cloud top={21} px={px} width={width} seconds={130} start={0.62} /></>}
        {['parrot', 'cat', 'dog'].filter((k) => items.includes(k)).map((k, i) => {
          const a = thingArt(k)!;
          return <View key={k} style={{ position: 'absolute', left: SPOTS[k][0] * px, top: (SPOTS[k][1] - (k === 'parrot' ? 0 : 0)) * px, width: a.w * px }}><Bob px={px} delay={400 + i * 350} still={reduced}><Thing name={k} scale={px} /></Bob></View>;
        })}
        {people.slice(0, 5).map((p, i) => {
          const a = personArt(p.avatar_key, p.accessory_key), scale = px * 1.35;
          const x = 60 + (i - (Math.min(people.length, 5) - 1) / 2) * 21;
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
