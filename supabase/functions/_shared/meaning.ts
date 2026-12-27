// What did the person mean? Sarvam Prism answers two fixed questions with a probability for each answer.
// It writes no text, and what it says only changes what the app asks next: the person decides, and rewards never depend on it.
type Asks = { decide(state: string, questions: object): Promise<Record<string, any>> };
export type Meaning = { kind: 'task' | 'message' | 'neither'; health: boolean };

export const QUESTIONS = {
  kind: {
    type: 'choice', instructions: 'A person spoke this to their family app, in any language. What is it?',
    criteria: {
      task: 'Asks a family member to do, buy, bring, fix, pay or send something',
      message: 'Shares news, feelings, greetings or a question for a family member, with nothing to be done',
      neither: 'Unclear, a test, or not meant for a family member',
    },
  },
  health: { type: 'noul', instructions: 'Is this about medicine, a medical test, or a doctor or hospital appointment?' },
};
/** Suggesting something else needs a sure answer. Asking someone to check a medicine costs little, so a likely one is enough. */
export const SURE = 0.8, LIKELY = 0.5;

export function readMeaning(answers: Record<string, any>): Meaning {
  const top = answers?.kind?.choice, p = Number(answers?.kind?.probabilities?.[top]), health = Number(answers?.health?.noul);
  return { kind: (top === 'message' || top === 'neither') && p >= SURE ? top : 'task', health: health >= LIKELY };
}
/** Null when Prism cannot be reached: everything then works as it did without it. */
export async function meaningOf(sarvam: Asks, text: string): Promise<Meaning | null> {
  try { return readMeaning(await sarvam.decide(text.slice(0, 2000), QUESTIONS)); } catch (e) { console.error('prism', (e as Error).message); return null; }
}
