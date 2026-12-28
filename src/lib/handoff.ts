/** A recording on its way from one screen to another. Kept in memory, so a link can never bring one along. */
let clip: { uri: string; seconds: number } | null = null;
export const handOver = (c: { uri: string; seconds: number }) => { clip = c; };
/** React may draw the arriving screen more than once before it stays, so the recording is let go a moment later, not on the first look. */
export const takeOver = () => { const c = clip; if (c) setTimeout(() => { if (clip === c) clip = null; }, 1500); return c; };
