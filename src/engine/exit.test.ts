import { describe, expect, it } from 'vitest';
import fixture from './__fixtures__/deck.json';
import { RawDeckSchema, normalizeDeck } from '../content/schema';
import type { AnswerEvent, LogEvent, SessionEvent } from './events';
import { exitStatus, sessionDays } from '../lib/hooks';
import { dayGrid, exitGrid } from '../lib/share';
import { learnerSummary, summaryToCsv, SUMMARY_COLUMNS } from '../lib/summary';

const T = 20_000;
const deck = normalizeDeck(RawDeckSchema.parse(fixture));

const end = (day: number, game: SessionEvent['game'] = 'lane-runner', mode: SessionEvent['mode'] = 'session'): SessionEvent => ({
  type: 'session-end', game, mode, reason: 'complete', day, ts: day, deckId: 'd', sessionId: 's' + day,
});
const ans = (over: Partial<AnswerEvent>): AnswerEvent => ({
  type: 'answer', game: 'lane-runner', cardId: 'r-0', concept: 'alpha', kind: 'recall', bloom: 'remember', correct: true,
  response: 'x', hintsUsed: 0, day: T, ts: 1, deckId: 'd', sessionId: 's', ...over,
});

describe('exit run unlock', () => {
  it('counts sessions as days with a completed break game', () => {
    const evs: LogEvent[] = [end(T), end(T, 'fruit-slice'), end(T + 1), end(T + 2, 'lane-runner', 'free')];
    expect(sessionDays(evs, 'd')).toBe(2);
  });

  it('opens after 4 session days, the day before the quiz, or the demo switch', () => {
    const three = [end(T), end(T + 1), end(T + 2)];
    expect(exitStatus(three, 'd', T + 2, null, false).unlocked).toBe(false);
    expect(exitStatus([...three, end(T + 3)], 'd', T + 3, null, false).reason).toBe('sessions');
    expect(exitStatus(three, 'd', T + 2, T + 3, false).reason).toBe('quiz');
    expect(exitStatus(three, 'd', T + 2, T + 9, true).reason).toBe('demo');
  });
});

describe('share grids', () => {
  it('never include question or answer text', () => {
    const mc = [ans({ correct: true, response: 'SECRET ANSWER' }), ans({ correct: false }), ans({ correct: false, response: 'Not sure yet' })];
    const g = exitGrid({ mc, solo: [3, undefined], deckTitle: 'Deck' });
    expect(g).not.toContain('SECRET');
    expect(g).toContain('🟩🟥⬜');
    expect(g).toContain('Exit Run 1/3');
    expect(dayGrid({ day: 2, todays: mc, mastered: 1, concepts: 3 })).toContain('🏃 🟩🟥⬜');
  });
});

describe('learner summary', () => {
  it('splits play, pretest and exit answers and has every column', () => {
    const evs: LogEvent[] = [
      ans({ game: 'pretest', correct: false }),
      ans({ game: 'lane-runner' }),
      ans({ game: 'escape-room', correct: false, confidence: 4 }),
      ans({ game: 'exit-run', correct: true }),
      ans({ game: 'exit-run', kind: 'explain', solo: 3 }),
      end(T),
    ];
    const s = learnerSummary({ learnerId: 'L-1', deck, deckId: 'd', events: evs, examDate: null, settings: { textScale: 1, walkMode: false, reducedMotion: false } });
    expect(s.answers).toBe(2);
    expect(s.pretestCorrect).toBe(0);
    expect(s.exitCorrect).toBe(1);
    expect(s.exitSolo1).toBe(3);
    expect(s.accuracyWhenConfident).toBe(0);
    const csv = summaryToCsv(s).split('\n');
    expect(csv[0].split(',')).toHaveLength(SUMMARY_COLUMNS.length);
  });
});

describe('study condition', () => {
  it('reads study links and assigns random links to one of the two groups', async () => {
    const { conditionFromLink } = await import('../lib/condition');
    expect(conditionFromLink('plain')).toBe('plain');
    expect(conditionFromLink('arcade')).toBe('arcade');
    expect(conditionFromLink(null)).toBeNull();
    expect(conditionFromLink('nonsense')).toBeNull();
    const picks = new Set(Array.from({ length: 200 }, () => conditionFromLink('random')));
    expect(picks).toEqual(new Set(['plain', 'arcade']));
  });

  it('puts the condition in the summary row', () => {
    const s = learnerSummary({ learnerId: 'L', condition: 'plain', deck, deckId: 'd', events: [], examDate: null, settings: { textScale: 1, walkMode: false, reducedMotion: false } });
    expect(s.condition).toBe('plain');
  });
});
