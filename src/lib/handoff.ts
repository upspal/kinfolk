/** A recording on its way from one screen to another. Kept in memory, so a link can never bring one along. */
let clip: { uri: string; seconds: number } | null = null;
export const handOver = (c: { uri: string; seconds: number }) => { clip = c; };
export const takeOver = () => { const c = clip; clip = null; return c; };
