/**
 * Escape Room hints (help-seeking research from Module 1; Wood, Bruner &
 * Ross's scaffolding; Quintana et al. on fading).
 *
 * - Hints only unlock after a miss or 45 s stuck on a lock, so learners try
 *   to retrieve first instead of grabbing every hint at the start.
 * - Three levels: point to the right object in the room, highlight the right
 *   part of the notes, then remove two wrong choices.
 * - They fade: the closer a concept is to mastered, the fewer are offered.
 */
import type { ConceptMastery } from '../../engine/mastery';

export const STUCK_MS = 45_000;
export const MAX_HINTS = 3;

export type HintLevel = 1 | 2 | 3;

/** How many hints a concept gets, from 3 (new) down to 0 (mastered). */
export function hintsAllowed(m: ConceptMastery | undefined): number {
  if (!m || m.state === 'new') return MAX_HINTS;
  if (m.state === 'mastered') return 0;
  if (m.progress >= 0.75) return 1;
  if (m.progress >= 0.5) return 2;
  return MAX_HINTS;
}

const STOP = new Set(
  'a an and are as at be but by can do for from has have how if in into is it its not of on or so than that the their them then there these they this to was what when which who why will with you your'.split(' '),
);

function words(s: string): string[] {
  return s
    .toLowerCase()
    .replace(/[^a-z0-9\s'-]/g, ' ')
    .split(/\s+/)
    .filter((w) => w.length > 2 && !STOP.has(w));
}

/** Split a passage into sentences, keeping the punctuation. */
export function sentences(passage: string): string[] {
  return passage.match(/[^.!?]+(?:[.!?]+["”’)]*|$)/g)?.map((s) => s.trim()).filter(Boolean) ?? [passage];
}

/**
 * Hint 2: which sentence of the passage best matches the answer. Scored by
 * shared content words with the answer (weighted) and the explanation.
 */
export function bestSentence(passage: string, answer: string, explanation = ''): number {
  const ss = sentences(passage);
  const a = new Set(words(answer));
  const e = new Set(words(explanation));
  let best = 0;
  let bestScore = -1;
  ss.forEach((s, i) => {
    const ws = new Set(words(s));
    let score = 0;
    ws.forEach((w) => {
      if (a.has(w)) score += 2;
      if (e.has(w)) score += 1;
    });
    if (score > bestScore) {
      bestScore = score;
      best = i;
    }
  });
  return best;
}

/**
 * Hint 3 for multiple choice: remove wrong options until one wrong option is
 * left next to the answer (two removed from a scenario lock's four choices),
 * so there is still a real choice to make. Options already crossed out after
 * a miss count toward that.
 */
export function optionsToRemove(options: { text: string; correct: boolean }[], alreadyOut: ReadonlySet<string>): string[] {
  const still = options.filter((o) => !o.correct && !alreadyOut.has(o.text));
  return still.slice(0, Math.max(0, still.length - 1)).map((o) => o.text);
}

/** Ordering locks: how many steps are already in the right place. */
export function placedCount(attempt: string[], correct: string[]): number {
  return attempt.filter((s, i) => s === correct[i]).length;
}
