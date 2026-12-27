/** Letters as they are read, so an Indian script is never cut inside a joined letter: "नमस्ते" is न, म, स्ते. */
export const letters = (s: string) => s.match(/(?:\P{M}\p{M}*[\u094D\u09CD\u0A4D\u0ACD\u0BCD\u0C4D\u0CCD\u0D4D][\u200c\u200d]?)*\P{M}\p{M}*/gu) ?? [];
