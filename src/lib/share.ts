/**
 * Shareable results grids, Wordle-style. Squares only: no questions, no
 * answers, nothing that would spoil the deck for a friend.
 */
import type { AnswerEvent } from '../engine/events';

export const SITE = 'brain-break-game.vercel.app';
const MAX_ROW = 20;

function squares(xs: AnswerEvent[]): string {
  const row = xs.slice(0, MAX_ROW).map((a) => (a.correct ? '🟩' : a.response === 'Not sure yet' ? '⬜' : '🟥')).join('');
  return xs.length > MAX_ROW ? `${row}…` : row;
}

const GAME_ROWS = [
  ['lane-runner', '🏃'],
  ['escape-room', '🔐'],
  ['fruit-slice', '🍉'],
] as const;

/** Today's break: one row per game, plus mastery. */
export function dayGrid(opts: { day: number; todays: AnswerEvent[]; mastered: number; concepts: number }): string {
  const rows = GAME_ROWS.flatMap(([g, icon]) => {
    const xs = opts.todays.filter((a) => a.game === g);
    return xs.length ? [`${icon} ${squares(xs)}`] : [];
  });
  return [`Brain Break · day ${opts.day}`, ...rows, `⭐ ${opts.mastered}/${opts.concepts} concepts mastered`, SITE].join('\n');
}

/** The Exit Run: multiple choice in five-square rows, then the written answers' SOLO levels. */
export function exitGrid(opts: { mc: AnswerEvent[]; solo: (number | undefined)[]; deckTitle: string }): string {
  const rows: string[] = [];
  for (let i = 0; i < opts.mc.length; i += 5) rows.push(squares(opts.mc.slice(i, i + 5)));
  const right = opts.mc.filter((a) => a.correct).length;
  const writes = opts.solo.map((s) => (s == null ? '' : '✍️' + '★'.repeat(s) + '☆'.repeat(4 - s))).filter(Boolean);
  return [`Brain Break · Exit Run ${right}/${opts.mc.length}`, opts.deckTitle, ...rows, ...writes, SITE].join('\n');
}

/** Share on phones, copy everywhere else. */
export async function shareText(text: string): Promise<'shared' | 'copied' | 'failed'> {
  try {
    if (navigator.share && matchMedia('(pointer: coarse)').matches) {
      await navigator.share({ text });
      return 'shared';
    }
    await navigator.clipboard.writeText(text);
    return 'copied';
  } catch {
    return 'failed';
  }
}
