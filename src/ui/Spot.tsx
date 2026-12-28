import { useEffect, useState, type ReactNode } from 'react';
import { Animated, Easing, Platform, type LayoutChangeEvent, type StyleProp, type ViewStyle } from 'react-native';

const move = (y: Animated.Value) => (toValue: number, duration: number, easing: (x: number) => number) => Animated.timing(y, { toValue, duration, easing, useNativeDriver: Platform.OS !== 'web' });

/** One of a row that hops in turn, first to last, like a wave running down a worm. Every card's loop is equally long, so they stay in step. */
export function Wave({ on, i, of, style, children }: { on: boolean; i: number; of: number; style?: StyleProp<ViewStyle>; children: ReactNode }) {
  const [y] = useState(() => new Animated.Value(0));
  useEffect(() => {
    if (!on) { y.setValue(0); return; }
    const to = move(y), a = Animated.loop(Animated.sequence([Animated.delay(1 + i * 170), to(-14, 190, Easing.out(Easing.quad)), to(0, 190, Easing.in(Easing.quad)), Animated.delay((of - i) * 170 + 420)]));
    a.start();
    return () => a.stop();
  }, [on, i, of, y]);
  return <Animated.View style={[style, { transform: [{ translateY: y }] }]}>{children}</Animated.View>;
}

/** Something the garden cat can point at. While she does, it rises above the dimmed screen and bounces like a game item, until she moves on. */
export function Spot({ on, calm, dim, style, place, children }: { on: boolean; calm?: boolean; dim?: boolean; style?: StyleProp<ViewStyle>; place?: (e: LayoutChangeEvent) => void; children: ReactNode }) {
  const [y] = useState(() => new Animated.Value(0));
  useEffect(() => {
    if (!on || calm) { y.setValue(0); return; }
    const to = move(y);
    const bounce = Animated.loop(Animated.sequence([to(-9, 260, Easing.out(Easing.quad)), to(0, 240, Easing.in(Easing.quad)), to(-4, 130, Easing.out(Easing.quad)), to(0, 120, Easing.in(Easing.quad)), Animated.delay(380)]));
    bounce.start();
    return () => bounce.stop();
  }, [on, calm, y]);
  return <Animated.View onLayout={place} style={[style, { zIndex: on ? 2 : 0, opacity: dim ? 0.45 : 1, transform: [{ translateY: y }] }]}>{children}</Animated.View>;
}
