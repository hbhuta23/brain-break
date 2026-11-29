import { useMemo } from 'react';
import { getDeck } from '../content/decks';
import { indexDeck, type DeckIndex } from '../content/deckIndex';
import { useApp } from '../store/useApp';
import type { LogEvent, SessionEvent } from '../engine/events';
import type { GameId } from '../engine/leitner';
import { masteryByConcept, type ConceptMastery } from '../engine/mastery';
import type { AnswerEvent } from '../engine/events';
import type { ScheduleContext } from '../engine/scheduler';

export function useDeckIndex(): DeckIndex | null {
  const deckId = useApp((s) => s.deckId);
  // A user deck's JSON changes when a question is flagged; re-index then.
  const userRaw = useApp((s) => (deckId ? s.userDecks[deckId] : undefined));
  return useMemo(() => {
    const deck = getDeck(deckId);
    return deck ? indexDeck(deck) : null;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [deckId, userRaw]);
}

export function answersFor(events: LogEvent[], deckId: string | null): AnswerEvent[] {
  return events.filter((e): e is AnswerEvent => e.type === 'answer' && e.deckId === deckId);
}

export function useMastery(index: DeckIndex | null): Map<string, ConceptMastery> {
  const events = useApp((s) => s.events);
  const deckId = useApp((s) => s.deckId);
  return useMemo(
    () => (index ? masteryByConcept(index.deck.concepts.map((c) => c.id), answersFor(events, deckId)) : new Map()),
    [index, events, deckId],
  );
}

/** Snapshot of everything the scheduler needs, read straight from the store. */
export function scheduleContext(index: DeckIndex): ScheduleContext {
  const s = useApp.getState();
  const p = s.deckProgress();
  return { index, cards: p.cards, conceptMiss: p.conceptMiss, today: s.today(), nowTs: Date.now() };
}

export type SessionGame = 'lane-runner' | 'escape-room' | 'fruit-slice';

export interface TodayPlan {
  runnerDone: boolean;
  roomDone: boolean;
  sliceDone: boolean;
  allDone: boolean;
  next: SessionGame | null;
  /** The room escaped in today's break, if any. */
  roomToday?: string;
}

function completed(events: LogEvent[], deckId: string | null): SessionEvent[] {
  return events.filter((e): e is SessionEvent => e.type === 'session-end' && e.deckId === deckId && e.reason === 'complete');
}

/** Today's break runs in a fixed order: review, new room, mixed practice (Rosenshine). */
export function todayPlan(events: LogEvent[], deckId: string | null, today: number): TodayPlan {
  const todays = completed(events, deckId).filter((e) => e.day === today && e.mode === 'session');
  const done = (game: GameId) => todays.some((e) => e.game === game);
  const runnerDone = done('lane-runner');
  const roomDone = done('escape-room');
  const sliceDone = done('fruit-slice');
  return {
    runnerDone,
    roomDone,
    sliceDone,
    allDone: runnerDone && roomDone && sliceDone,
    next: !runnerDone ? 'lane-runner' : !roomDone ? 'escape-room' : !sliceDone ? 'fruit-slice' : null,
    roomToday: todays.find((e) => e.game === 'escape-room')?.room,
  };
}

/** Days with at least one completed game from today's break: what "a session" means for the Exit Run. */
export function sessionDays(events: LogEvent[], deckId: string | null): number {
  return new Set(completed(events, deckId).filter((e) => e.mode === 'session').map((e) => e.day)).size;
}

export const EXIT_AFTER_SESSIONS = 4;

export interface ExitStatus {
  unlocked: boolean;
  done: boolean;
  sessions: number;
  /** Why it's open: enough sessions, the quiz is near, or the demo switch. */
  reason?: 'sessions' | 'quiz' | 'demo';
}

/**
 * The Exit Run opens after about four sessions (the proposal's week of
 * practice) or from the day before the quiz, whichever comes first.
 */
export function exitStatus(events: LogEvent[], deckId: string | null, today: number, examDay: number | null, demo: boolean): ExitStatus {
  const sessions = sessionDays(events, deckId);
  const done = events.some((e) => e.type === 'exit-complete' && e.deckId === deckId);
  const reason = sessions >= EXIT_AFTER_SESSIONS ? 'sessions' : examDay != null && today >= examDay - 1 ? 'quiz' : demo ? 'demo' : undefined;
  return { unlocked: !!reason, done, sessions, reason };
}

/** Rooms the learner has escaped at least once. */
export function escapedRooms(events: LogEvent[], deckId: string | null): Set<string> {
  return new Set(completed(events, deckId).flatMap((e) => (e.game === 'escape-room' && e.room ? [e.room] : [])));
}

/** Distinct days with at least one completed game, for the "days you came back" stat. */
export function activeDays(events: LogEvent[], deckId: string | null): number {
  return new Set(events.filter((e) => e.type === 'session-end' && e.deckId === deckId && e.reason === 'complete').map((e) => e.day)).size;
}
