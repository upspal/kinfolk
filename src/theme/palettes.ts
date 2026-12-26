// Colours only, so tests can check that text stays readable in every look.
export type Mode = 'playful' | 'comfort';
export type Scheme = 'light' | 'dark';

const playful = {
  bg: '#D9EFE2', card: '#FFFEF8', sunk: '#EDF6EE', ink: '#22304A', muted: '#53627A', line: '#22304A',
  primary: '#26794B', onPrimary: '#FFFFFF', marigold: '#FFB52E', hibiscus: '#C92F62', fresh: '#C92F62', soft: '#FFF0C9', danger: '#B3261E',
  onWarm: '#22304A', // text on marigold, in any light
  edge: '#22304A', idle: '#9FB3AE', // outlines of buttons, and of choices not taken
  paper: '#FFFEF8', glass: '#FFFEF8E8', veil: '#FFFFFFAA', bad: '#FFE3DE', soon: '#FFD9A0', weekly: '#E9DEF8',
  apricot: '#FFE3AE', pink: '#FFD3DC', mint: '#CDEBC9', lilac: '#E2D5F7', blue: '#CBE8F2',
};
export type Colors = typeof playful;

/** Contrast is at least 7:1 for text in Comfort Mode. */
const comfort: Colors = {
  ...playful,
  bg: '#F6F0E4', card: '#FFFFFF', sunk: '#EFE6D6', ink: '#241B12', muted: '#54483B', line: '#B9A88F',
  primary: '#17513A', marigold: '#E9A21F', hibiscus: '#9C2348', fresh: '#9C2348', soft: '#FBEBC8', danger: '#9B1C14',
  onWarm: '#241B12', edge: '#B9A88F', idle: '#B9A88F',
};

/** The same garden after sunset: indigo air, lamplight for text. */
const playfulDark: Colors = {
  bg: '#131A2E', card: '#1E2843', sunk: '#18213A', ink: '#F5EFDC', muted: '#B0BCD2', line: '#5B6B93',
  primary: '#7ED6A2', onPrimary: '#10241A', marigold: '#FFB52E', hibiscus: '#D23C6E', fresh: '#FF9DBB', soft: '#40361F', danger: '#FF9F95',
  onWarm: '#22304A', edge: '#5B6B93', idle: '#46547A',
  paper: '#2B3757', glass: '#1E2843E8', veil: '#FFFFFF22', bad: '#54242F', soon: '#5E4319', weekly: '#352E55',
  apricot: '#53401F', pink: '#552D3E', mint: '#25493A', lilac: '#3D3462', blue: '#24465A',
};
const comfortDark: Colors = {
  ...playfulDark,
  bg: '#17130E', card: '#241E17', sunk: '#1D1812', ink: '#FBF3E4', muted: '#D3C6B2', line: '#6E604E',
  primary: '#9ADDB6', onPrimary: '#0E2418', marigold: '#F0AE35', hibiscus: '#A92C52', soft: '#40331A', danger: '#FFB4AB',
  onWarm: '#241B12', edge: '#6E604E', idle: '#6E604E', paper: '#3A3126', glass: '#241E17E8',
};
export const palettes: Record<Scheme, Record<Mode, Colors>> = { light: { playful, comfort }, dark: { playful: playfulDark, comfort: comfortDark } };
