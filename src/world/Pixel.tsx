import { memo } from 'react';
import Svg, { Path } from 'react-native-svg';
import { useTheme } from '@/theme';
import type { PixelArt } from './canvas';
import { iconArt, personArt, thingArt } from './sprites';

export const Pixels = memo(function Pixels({ art, scale, width }: { art: PixelArt; scale?: number; width?: number }) {
  const s = scale ?? (width ?? art.w) / art.w;
  return (
    <Svg width={art.w * s} height={art.h * s} viewBox={`0 0 ${art.w} ${art.h}`} {...({ shapeRendering: 'crispEdges' } as object)}>
      {art.layers.map((l) => <Path key={l.color} d={l.d} fill={l.color} />)}
    </Svg>
  );
});

export function Icon({ name, size, color, accent }: { name: string; size?: number; color?: string; accent?: string }) {
  const t = useTheme();
  // Whole multiples of 11 keep every pixel square.
  const px = Math.max(1, Math.round((size ?? t.icon) / 11)) * 11;
  return <Pixels art={iconArt(name, color ?? t.c.ink, accent ?? t.c.marigold)} width={px} />;
}
export const Avatar = ({ avatar, accessory, scale = 3 }: { avatar: string; accessory?: string | null; scale?: number }) =>
  <Pixels art={personArt(avatar, accessory)} scale={scale} />;
export const Thing = ({ name, scale = 3 }: { name: string; scale?: number }) => {
  const art = thingArt(name);
  return art ? <Pixels art={art} scale={scale} /> : <Icon name={name === 'rainbow' ? 'sun' : 'star'} size={11 * scale} />;
};
