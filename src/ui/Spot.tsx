import { useEffect, useState, type ReactNode } from 'react';
import { Animated, Easing, Platform, type LayoutChangeEvent, type StyleProp, type ViewStyle } from 'react-native';

/** Something the garden cat can point at. While she does, it rises above the dimmed screen and bounces like a game item, until she moves on. */
export function Spot({ on, dim, style, place, children }: { on: boolean; dim?: boolean; style?: StyleProp<ViewStyle>; place?: (e: LayoutChangeEvent) => void; children: ReactNode }) {
  const [y] = useState(() => new Animated.Value(0));
  useEffect(() => {
    if (!on) { y.setValue(0); return; }
    const to = (toValue: number, duration: number, easing: (x: number) => number) => Animated.timing(y, { toValue, duration, easing, useNativeDriver: Platform.OS !== 'web' });
    const bounce = Animated.loop(Animated.sequence([to(-9, 260, Easing.out(Easing.quad)), to(0, 240, Easing.in(Easing.quad)), to(-4, 130, Easing.out(Easing.quad)), to(0, 120, Easing.in(Easing.quad)), Animated.delay(380)]));
    bounce.start();
    return () => bounce.stop();
  }, [on, y]);
  return <Animated.View onLayout={place} style={[style, { zIndex: on ? 2 : 0, opacity: dim ? 0.45 : 1, transform: [{ translateY: y }] }]}>{children}</Animated.View>;
}
