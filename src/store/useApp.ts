/**
 * App state, saved to localStorage. No accounts: progress lives in the browser.
 */
import { create } from 'zustand';
import { createJSONStorage, persist } from 'zustand/middleware';
import { isoToDay, today as todayFn } from '../engine/clock';
import { kindOf, type AnswerEvent, type AppEvent, type LogEvent, type SessionEvent } from '../engine/events';
import { placeFromPretest, review, type CardState, type GameId } from '../engine/leitner';
import type { ConceptMiss } from '../engine/scheduler';
import type { Question } from '../content/schema';
import { setUserDeckSource } from '../content/decks';

/** Study condition (evaluation plan): the full app, or the same thing as plain cards. */
export type Condition = 'arcade' | 'plain';

export interface Settings {
  /** 1 = default; scales all UI and in-game text. */
  textScale: 1 | 1.15 | 1.3;
  reducedMotion: boolean;
  sound: boolean;
  /** Lane Runner's no-pressure mode. */
  walkMode: boolean;
}

export interface DeckProgress {
  cards: Record<string, CardState>;
  conceptMiss: Record<string, ConceptMiss>;
  pretest?: { day: number; correct: number; total: number; missed: string[] };
}

export interface AppState {
  onboarded: boolean;
  deckId: string | null;
  /** ISO yyyy-mm-dd of the learner's next quiz/exam, if they gave one. */
  examDate: string | null;
  /** Demo setting: days to pretend have passed. */
  dayOffset: number;
  settings: Settings;
  progress: Record<string, DeckProgress>;
  events: LogEvent[];
  seenTutorials: string[];
  /** Day number the learner finished onboarding. The first week runs in a fixed order. */
  startDay: number | null;
  /** Demo setting: open free play before the first week is over. */
  freePlayUnlocked: boolean;
  /** Demo setting: open the Exit Run before 4 sessions or the quiz. */
  exitUnlocked: boolean;
  /** Random id so exports from one learner can be linked in a study. Not tied to any identity. */
  learnerId: string;
  /** Decks made from the learner's notes or imported, as raw deck JSON keyed by id. */
  userDecks: Record<string, unknown>;
  condition: Condition;

  // derived helpers
  today: () => number;
  examDay: () => number | null;
  deckProgress: () => DeckProgress;

  // actions
  completeOnboarding: (deckId: string, examDate: string | null) => void;
  setExamDate: (iso: string | null) => void;
  setDeck: (deckId: string) => void;
  updateSettings: (patch: Partial<Settings>) => void;
  recordAnswer: (a: {
    q: Question;
    game: GameId;
    sessionId: string;
    correct: boolean;
    response: string;
    rtMs?: number;
    hintsUsed?: number;
    confidence?: number;
    speed?: number;
    misconception?: string;
    solo?: number;
    keyIdeas?: number;
    room?: string;
  }) => void;
  recordPretest: (sessionId: string, results: { q: Question; correct: boolean; response: string; rtMs: number; misconception?: string }[]) => void;
  logSession: (e: Omit<SessionEvent, 'ts' | 'day' | 'deckId'>) => void;
  logApp: (type: AppEvent['type'], detail?: AppEvent['detail']) => void;
  markTutorial: (id: string) => void;
  setFreePlayUnlocked: (on: boolean) => void;
  setExitUnlocked: (on: boolean) => void;
  setCondition: (c: Condition) => void;
  saveUserDeck: (raw: { id: string } & Record<string, unknown>) => void;
  deleteUserDeck: (id: string) => void;
  /** Upload mode: flag (or un-flag) a question so it's left out of play. */
  setFlag: (deckId: string, questionId: string, flagged: boolean) => void;
  skipDay: () => void;
  resetDemoClock: () => void;
  resetAll: () => void;
}

const emptyProgress = (): DeckProgress => ({ cards: {}, conceptMiss: {} });
/** Shared fallback, so selectors reading progress for a fresh deck get a stable object (a new one each time re-renders forever). */
const NO_PROGRESS: DeckProgress = Object.freeze({ cards: Object.freeze({}), conceptMiss: Object.freeze({}) }) as DeckProgress;

const defaultSettings = (): Settings => ({
  textScale: 1,
  reducedMotion: typeof window !== 'undefined' && window.matchMedia?.('(prefers-reduced-motion: reduce)').matches,
  sound: true,
  walkMode: false,
});

const initial = () => ({
  onboarded: false,
  deckId: null as string | null,
  examDate: null as string | null,
  dayOffset: 0,
  settings: defaultSettings(),
  progress: {} as Record<string, DeckProgress>,
  events: [] as LogEvent[],
  seenTutorials: [] as string[],
  startDay: null as number | null,
  freePlayUnlocked: false,
  exitUnlocked: false,
  userDecks: {} as Record<string, unknown>,
  condition: 'arcade' as Condition,
  learnerId: 'L-' + Math.random().toString(36).slice(2, 8).toUpperCase(),
});

export const useApp = create<AppState>()(
  persist(
    (set, get) => {
      const base = () => ({ ts: Date.now(), day: get().today(), deckId: get().deckId ?? 'none', condition: get().condition });
      const withProgress = (fn: (p: DeckProgress) => DeckProgress) => {
        const id = get().deckId;
        if (!id) return;
        set((s) => ({ progress: { ...s.progress, [id]: fn(s.progress[id] ?? emptyProgress()) } }));
      };

      return {
        ...initial(),

        today: () => todayFn(get().dayOffset),
        examDay: () => (get().examDate ? isoToDay(get().examDate!) : null),
        deckProgress: () => get().progress[get().deckId ?? ''] ?? NO_PROGRESS,

        completeOnboarding: (deckId, examDate) => {
          set({ onboarded: true, deckId, examDate, startDay: get().today() });
          get().logApp('onboarding-complete', { deckId, examDate, condition: get().condition });
        },
        setExamDate: (examDate) => set({ examDate }),
        setDeck: (deckId) => set({ deckId }),
        updateSettings: (patch) => {
          set((s) => ({ settings: { ...s.settings, ...patch } }));
          for (const [k, v] of Object.entries(patch)) get().logApp('setting-change', { [k]: v as number | boolean });
        },

        recordAnswer: ({ q, game, sessionId, correct, response, rtMs, hintsUsed = 0, confidence, speed, misconception, solo, keyIdeas, room }) => {
          const today = get().today();
          const nowTs = Date.now();
          const event: AnswerEvent = {
            ...base(),
            type: 'answer',
            sessionId,
            game,
            cardId: q.id,
            concept: q.concept,
            kind: kindOf(q),
            bloom: q.bloom,
            correct,
            response,
            rtMs,
            hintsUsed,
            confidence,
            speed,
            misconception,
            solo,
            keyIdeas,
            room,
          };
          set((s) => ({ events: [...s.events, event] }));
          // Practice rounds don't count, and the Exit Run is a one-time summative check: neither touches the schedule.
          if (game === 'practice' || game === 'exit-run') return;

          withProgress((p) => {
            const conceptMiss = { ...p.conceptMiss };
            const miss = conceptMiss[q.concept];
            if (!correct) conceptMiss[q.concept] = { game, day: today, ts: nowTs };
            // Answering it right somewhere else closes the loop.
            else if (miss && miss.game !== game) delete conceptMiss[q.concept];
            return {
              ...p,
              conceptMiss,
              cards: { ...p.cards, [q.id]: review(p.cards[q.id], { correct, today, nowTs, game, examDay: get().examDay() }) },
            };
          });
        },

        recordPretest: (sessionId, results) => {
          const today = get().today();
          const events: AnswerEvent[] = results.map((r) => ({
            ...base(),
            type: 'answer',
            sessionId,
            game: 'pretest',
            cardId: r.q.id,
            concept: r.q.concept,
            kind: kindOf(r.q),
            bloom: r.q.bloom,
            correct: r.correct,
            response: r.response,
            rtMs: r.rtMs,
            hintsUsed: 0,
            misconception: r.misconception,
          }));
          set((s) => ({ events: [...s.events, ...events] }));
          withProgress((p) => {
            const cards = { ...p.cards };
            for (const r of results) cards[r.q.id] = placeFromPretest(r.correct, today);
            return {
              ...p,
              cards,
              pretest: {
                day: today,
                correct: results.filter((r) => r.correct).length,
                total: results.length,
                missed: results.filter((r) => !r.correct).map((r) => r.q.id),
              },
            };
          });
          get().logApp('pretest-complete', { correct: results.filter((r) => r.correct).length, total: results.length });
        },

        logSession: (e) => set((s) => ({ events: [...s.events, { ...base(), ...e } as SessionEvent] })),
        logApp: (type, detail) => set((s) => ({ events: [...s.events, { ...base(), sessionId: 'app', type, detail }] })),
        setFreePlayUnlocked: (freePlayUnlocked) => set({ freePlayUnlocked }),
        setExitUnlocked: (exitUnlocked) => set({ exitUnlocked }),
        setCondition: (condition) => {
          set({ condition });
          get().logApp('setting-change', { condition });
        },
        saveUserDeck: (raw) => set((s) => ({ userDecks: { ...s.userDecks, [raw.id]: raw } })),
        deleteUserDeck: (id) =>
          set((s) => {
            const userDecks = { ...s.userDecks };
            delete userDecks[id];
            const progress = { ...s.progress };
            delete progress[id];
            return { userDecks, progress, deckId: s.deckId === id ? null : s.deckId };
          }),
        setFlag: (deckId, questionId, flagged) =>
          set((s) => {
            const raw = s.userDecks[deckId] as { questions?: { id: string }[] } | undefined;
            if (!raw?.questions) return {};
            // A new object, so the parsed-deck cache and every memo see the change.
            const questions = raw.questions.map((q) => (q.id === questionId ? { ...q, flagged } : q));
            return { userDecks: { ...s.userDecks, [deckId]: { ...raw, questions } } };
          }),
        markTutorial: (id) => set((s) => ({ seenTutorials: s.seenTutorials.includes(id) ? s.seenTutorials : [...s.seenTutorials, id] })),

        skipDay: () => {
          set((s) => ({ dayOffset: s.dayOffset + 1 }));
          get().logApp('day-skip', { dayOffset: get().dayOffset });
        },
        resetDemoClock: () => set({ dayOffset: 0 }),
        resetAll: () => set({ ...initial() }),
      };
    },
    {
      name: 'brain-break',
      version: 1,
      storage: createJSONStorage(() => localStorage),
      partialize: (s) => ({
        onboarded: s.onboarded,
        deckId: s.deckId,
        examDate: s.examDate,
        dayOffset: s.dayOffset,
        settings: s.settings,
        progress: s.progress,
        events: s.events,
        seenTutorials: s.seenTutorials,
        startDay: s.startDay,
        freePlayUnlocked: s.freePlayUnlocked,
        exitUnlocked: s.exitUnlocked,
        learnerId: s.learnerId,
        userDecks: s.userDecks,
        condition: s.condition,
      }),
    },
  ),
);

/** Answer events for the current deck. */
export function useDeckAnswers(): AnswerEvent[] {
  const events = useApp((s) => s.events);
  const deckId = useApp((s) => s.deckId);
  return events.filter((e): e is AnswerEvent => e.type === 'answer' && e.deckId === deckId);
}

// The deck registry reads the learner's own decks straight from the store.
setUserDeckSource(() => useApp.getState().userDecks);
