/**
 * One row per learner, ready to merge across participants for the
 * evaluation in the proposal: practice (sessions, days, time, answers),
 * learning (pretest, Exit Run, SOLO), help-seeking (hints, retries) and
 * calibration (confidence vs accuracy). Every column is described in
 * docs/DATA.md.
 */
import type { Deck } from '../content/schema';
import type { AnswerEvent, LogEvent, SessionEvent } from '../engine/events';
import { masteryByConcept } from '../engine/mastery';

const PLAY = new Set(['lane-runner', 'fruit-slice', 'escape-room']);

export const SUMMARY_COLUMNS = [
  'learnerId', 'condition', 'deckId', 'exportedAt', 'firstDay', 'lastDay', 'daysActive', 'sessionDays', 'gamesCompleted', 'minutesPlayed',
  'answers', 'accuracy', 'accuracyLaneRunner', 'accuracyFruitSlice', 'accuracyEscapeRoom', 'hintsUsed', 'lockRetries', 'roomsEscaped',
  'confidenceRated', 'accuracyWhenConfident', 'accuracyWhenUnsure', 'pretestCorrect', 'pretestTotal',
  'exitCorrect', 'exitTotal', 'exitUnsure', 'exitSolo1', 'exitSolo2', 'conceptsMastered', 'conceptsPracticing', 'conceptsNew',
  'reflections', 'shares', 'examDate', 'textScale', 'walkMode', 'reducedMotion',
] as const;

export type Summary = Record<(typeof SUMMARY_COLUMNS)[number], string | number | boolean | null>;

const acc = (xs: AnswerEvent[]) => (xs.length ? Math.round((xs.filter((a) => a.correct).length / xs.length) * 1000) / 1000 : null);

export function learnerSummary(opts: {
  learnerId: string;
  deck: Deck | undefined;
  deckId: string | null;
  events: LogEvent[];
  examDate: string | null;
  condition?: string;
  settings: { textScale: number; walkMode: boolean; reducedMotion: boolean };
}): Summary {
  const ev = opts.events.filter((e) => e.deckId === opts.deckId || e.sessionId === 'app');
  const answers = ev.filter((e): e is AnswerEvent => e.type === 'answer');
  const play = answers.filter((a) => PLAY.has(a.game));
  const pre = answers.filter((a) => a.game === 'pretest');
  const exit = answers.filter((a) => a.game === 'exit-run');
  const exitMc = exit.filter((a) => a.kind !== 'explain');
  const exitW = exit.filter((a) => a.kind === 'explain');
  const ends = ev.filter((e): e is SessionEvent => e.type === 'session-end');
  const done = ends.filter((e) => e.reason === 'complete' && PLAY.has(e.game));
  const days = [...new Set(play.map((a) => a.day))].sort((a, b) => a - b);
  const rated = play.filter((a) => a.confidence != null);
  const mastery = opts.deck ? [...masteryByConcept(opts.deck.concepts.map((c) => c.id), answers).values()] : [];
  const count = (t: string) => ev.filter((e) => e.type === t).length;

  return {
    learnerId: opts.learnerId,
    condition: opts.condition ?? 'arcade',
    deckId: opts.deckId,
    exportedAt: new Date().toISOString(),
    firstDay: days[0] ?? null,
    lastDay: days.at(-1) ?? null,
    daysActive: days.length,
    sessionDays: new Set(done.filter((e) => e.mode === 'session').map((e) => e.day)).size,
    gamesCompleted: done.length,
    minutesPlayed: Math.round(ends.filter((e) => PLAY.has(e.game)).reduce((n, e) => n + (e.durationMs ?? 0), 0) / 6000) / 10,
    answers: play.length,
    accuracy: acc(play),
    accuracyLaneRunner: acc(play.filter((a) => a.game === 'lane-runner')),
    accuracyFruitSlice: acc(play.filter((a) => a.game === 'fruit-slice')),
    accuracyEscapeRoom: acc(play.filter((a) => a.game === 'escape-room')),
    hintsUsed: ev.filter((e) => e.type === 'hint').length,
    lockRetries: count('lock-attempt'),
    roomsEscaped: new Set(done.filter((e) => e.game === 'escape-room' && e.room).map((e) => e.room)).size,
    confidenceRated: rated.length,
    accuracyWhenConfident: acc(rated.filter((a) => (a.confidence ?? 0) >= 3)),
    accuracyWhenUnsure: acc(rated.filter((a) => (a.confidence ?? 0) <= 2)),
    pretestCorrect: pre.length ? pre.filter((a) => a.correct).length : null,
    pretestTotal: pre.length || null,
    exitCorrect: exitMc.length ? exitMc.filter((a) => a.correct).length : null,
    exitTotal: exitMc.length || null,
    exitUnsure: exitMc.length ? exitMc.filter((a) => a.response === 'Not sure yet').length : null,
    exitSolo1: exitW[0]?.solo ?? null,
    exitSolo2: exitW[1]?.solo ?? null,
    conceptsMastered: mastery.filter((m) => m.state === 'mastered').length,
    conceptsPracticing: mastery.filter((m) => m.state === 'practicing').length,
    conceptsNew: mastery.filter((m) => m.state === 'new').length,
    reflections: count('reflection'),
    shares: count('share'),
    examDate: opts.examDate,
    textScale: opts.settings.textScale,
    walkMode: opts.settings.walkMode,
    reducedMotion: opts.settings.reducedMotion,
  };
}

export function summaryToCsv(s: Summary): string {
  const cell = (v: unknown) => (v == null ? '' : /[",\n]/.test(String(v)) ? `"${String(v).replace(/"/g, '""')}"` : String(v));
  return [SUMMARY_COLUMNS.join(','), SUMMARY_COLUMNS.map((c) => cell(s[c])).join(',')].join('\n');
}
