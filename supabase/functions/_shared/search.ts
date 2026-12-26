/** The memories nearest in meaning, best first. Those containing the words themselves always come first. */
export function closest(query: string, wanted: number[], all: { id: string; caption: string; vector: number[] }[]): string[] {
  const words = query.toLocaleLowerCase();
  const ranked = all.map((m) => ({
    id: m.id, literal: m.caption.toLocaleLowerCase().includes(words), score: m.vector.reduce((sum, x, i) => sum + x * wanted[i], 0),
  })).sort((a, b) => Number(b.literal) - Number(a.literal) || b.score - a.score);
  const best = Math.max(...ranked.map((m) => m.score));
  // Every text scores fairly high, so what matters is the distance from the best one.
  return ranked.filter((m) => m.literal || best - m.score <= 0.025).slice(0, 8).map((m) => m.id);
}
