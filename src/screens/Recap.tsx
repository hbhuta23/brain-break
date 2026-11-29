import { useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router';
import type { DeckIndex } from '../content/deckIndex';
import { relativeDay } from '../engine/clock';
import type { AnswerEvent, AppEvent } from '../engine/events';
import { CONFIDENCE } from '../games/escapeRoom/LockPanel';
import { answersFor, useDeckIndex } from '../lib/hooks';
import { useApp } from '../store/useApp';
import { ShareCard } from '../components/ShareCard';
import { masteryByConcept } from '../engine/mastery';
import { dayGrid } from '../lib/share';
import './game/game.css';
import './recap.css';

const PLAY = new Set(['lane-runner', 'fruit-slice', 'escape-room']);
import { gameName } from '../lib/condition';

/** One reflection question per day, rotating. Reflection is the step the constructivism lesson says makes learning stick. */
const REFLECTIONS = [
  'Which concept from today would you explain to a friend, and how would you explain it?',
  'Which mix-up did you make today? What will help you tell the two ideas apart next time?',
  'Pick one idea from today. Where have you seen it happen in your own studying or life?',
  'What felt hardest today, and what would you try differently next session?',
];

function promptOf(index: DeckIndex, cardId: string): string {
  const q = index.question.get(cardId);
  if (!q) return cardId;
  if (q.type === 'mcq') return q.stem;
  if (q.type === 'slice') return `${index.sortSet.get(q.set)?.prompt ?? ''}: "${q.text}"`;
  return q.prompt;
}

function answerOf(index: DeckIndex, cardId: string): string {
  const q = index.question.get(cardId);
  if (!q) return '';
  if (q.type === 'mcq') return q.answer;
  if (q.type === 'slice') return q.match ? 'Slice it' : 'Let it fall';
  if (q.type === 'order') return q.steps.join(' → ');
  return q.modelAnswer;
}

/**
 * The end of today's break: what you got right, what you missed and when it
 * comes back, how well confidence matched accuracy, and one reflection
 * question. Accuracy and mastery lead, never speed.
 */
export function Recap() {
  const index = useDeckIndex();
  const events = useApp((s) => s.events);
  const deckId = useApp((s) => s.deckId);
  const today = useApp((s) => s.today());
  const cards = useApp((s) => s.deckProgress().cards);
  const logApp = useApp((s) => s.logApp);
  const condition = useApp((s) => s.condition);
  const GAME_NAMES: Record<string, string> = { 'lane-runner': gameName('lane-runner', condition), 'fruit-slice': gameName('fruit-slice', condition), 'escape-room': gameName('escape-room', condition) };

  useEffect(() => {
    window.scrollTo(0, 0);
  }, []);

  const all = useMemo(() => answersFor(events, deckId).filter((a) => PLAY.has(a.game)), [events, deckId]);
  const todays = all.filter((a) => a.day === today);
  const prompt = REFLECTIONS[((today % REFLECTIONS.length) + REFLECTIONS.length) % REFLECTIONS.length];
  const saved = events.filter((e): e is AppEvent => e.type === 'reflection' && e.deckId === deckId && e.day === today).at(-1);
  const [text, setText] = useState('');

  if (!index) return null;

  const correct = todays.filter((a) => a.correct).length;
  const pct = todays.length ? Math.round((correct / todays.length) * 100) : 0;
  const concepts = new Set(todays.map((a) => a.concept));
  const games = new Set(todays.map((a) => a.game));

  // Latest answer per card today: a card missed and then got right later isn't "missed".
  const latest = new Map<string, AnswerEvent>();
  for (const a of todays) latest.set(a.cardId, a);
  const misses = [...latest.values()].filter((a) => !a.correct);

  // Confidence vs accuracy. Today if there's enough, otherwise everything so far.
  const rated = (xs: AnswerEvent[]) => xs.filter((a) => a.confidence != null);
  const useToday = rated(todays).length >= 3;
  const conf = useToday ? rated(todays) : rated(all);
  const levels = CONFIDENCE.map((c) => {
    const at = conf.filter((a) => a.confidence === c.v);
    const right = at.filter((a) => a.correct).length;
    return { ...c, n: at.length, right, pct: at.length ? Math.round((right / at.length) * 100) : null };
  });
  const sureWrong = conf.filter((a) => (a.confidence ?? 0) >= 3 && !a.correct);
  const unsureRight = conf.filter((a) => (a.confidence ?? 0) <= 2 && a.correct);

  const due = (cardId: string) => {
    const c = cards[cardId];
    if (!c) return '';
    return c.due <= today ? 'next session' : relativeDay(c.due, today);
  };

  return (
    <div className="recap page stack">
      <div className="pop-in">
        <span className="sticker">Today's recap</span>
        <h1 className="display recap-title">{todays.length ? 'Break complete' : 'Nothing played yet today'}</h1>
        <p className="muted">
          {todays.length
            ? `${[...games].map((g) => GAME_NAMES[g]).join(', ')}. Here's what stuck, what's coming back, and how well you knew what you knew.`
            : 'Start today’s break from the home screen and come back here when it’s done.'}
        </p>
      </div>

      {todays.length > 0 && (
        <div className="results-tiles">
          <div className="panel tile">
            <span className="tile-k">Accuracy</span>
            <span className="tile-v display">{pct}%</span>
            <span className="muted">
              {correct} of {todays.length} right
            </span>
          </div>
          <div className="panel tile">
            <span className="tile-k">Coming back</span>
            <span className="tile-v display">{misses.length}</span>
            <span className="muted">missed, rescheduled</span>
          </div>
          <div className="panel tile">
            <span className="tile-k">Concepts</span>
            <span className="tile-v display">{concepts.size}</span>
            <span className="muted">practiced today</span>
          </div>
        </div>
      )}

      {misses.length > 0 && (
        <section className="stack">
          <h2 className="display results-h">What you missed</h2>
          <p className="muted results-note">Each one is already scheduled to come back, usually in a different game.</p>
          {misses.map((m) => (
            <article key={m.cardId} className="panel miss">
              <div className="row">
                <span className="chip">{index.concept.get(m.concept)?.name ?? m.concept}</span>
                <span className="chip">{GAME_NAMES[m.game]}</span>
                <span className="spacer" />
                {due(m.cardId) && <span className="chip yellow">back {due(m.cardId)}</span>}
              </div>
              <p className="miss-prompt">{promptOf(index, m.cardId)}</p>
              {m.solo == null && (
                <p className="miss-line">
                  <span className="miss-k">Answer</span> <span className="miss-right">{answerOf(index, m.cardId)}</span>
                </p>
              )}
              <p className="muted">{index.question.get(m.cardId)?.explanation}</p>
            </article>
          ))}
        </section>
      )}

      <section className="panel stack recap-conf">
        <div>
          <h2 className="display results-h">Confidence vs. accuracy</h2>
          <p className="muted results-note">
            {condition === 'plain' ? 'In new material you rated how sure you were before each answer.' : 'In the Escape Room you rated how sure you were before each lock.'}{' '}
            {conf.length ? (useToday ? 'Here is today.' : 'Not many ratings today, so this is everything so far.') : 'Play a room to see this.'}
          </p>
        </div>
        {conf.length > 0 && (
          <>
            <div className="conf-chart" role="img" aria-label={`Percent right at each confidence level: ${levels.map((l) => `${l.label} ${l.pct ?? 'no answers'}${l.pct != null ? '%' : ''}`).join(', ')}`}>
              {levels.map((l) => (
                <div key={l.v} className="conf-row" title={l.n ? `${l.label}: ${l.right} of ${l.n} right` : `${l.label}: no answers`}>
                  <span className="conf-label">{l.label}</span>
                  <span className="conf-track">{l.pct != null && <span className="conf-bar" style={{ width: `${Math.max(l.pct, 2)}%` }} />}</span>
                  <span className="conf-val">{l.pct != null ? `${l.pct}%` : '–'}</span>
                  <span className="conf-n muted">
                    {l.n ? `${l.right}/${l.n}` : ''}
                  </span>
                </div>
              ))}
            </div>
            <p className="recap-callout">
              {sureWrong.length
                ? `You felt sure on ${sureWrong.length} you got wrong. Those are the most useful ones to look at: a confident miss means a mistaken idea, not a gap.`
                : unsureRight.length
                  ? `You got ${unsureRight.length} right while feeling unsure. You know more than you think; that confidence should grow as these come back.`
                  : 'Your confidence matched how you did. Nice calibration.'}
            </p>
            {sureWrong.length > 0 && (
              <ul className="recap-surewrong">
                {sureWrong.slice(-4).map((a, i) => (
                  <li key={a.cardId + i}>
                    <span className="chip red">{CONFIDENCE.find((c) => c.v === a.confidence)?.label}</span> {promptOf(index, a.cardId)}
                  </li>
                ))}
              </ul>
            )}
          </>
        )}
      </section>

      <section className="panel stack">
        <h2 className="display results-h">One question before you go</h2>
        <p className="recap-q">{prompt}</p>
        {saved ? (
          <blockquote className="recap-saved">
            {String(saved.detail?.text ?? '')}
            <cite>Saved. Only you see this; it's in your data export.</cite>
          </blockquote>
        ) : (
          <>
            <label className="sr-only" htmlFor="reflect">
              Your reflection
            </label>
            <textarea id="reflect" className="recap-text" rows={4} value={text} onChange={(e) => setText(e.target.value)} placeholder="A few sentences is plenty." />
            <div className="row">
              <button className="btn green" disabled={text.trim().length < 10} onClick={() => logApp('reflection', { prompt, text: text.trim() })}>
                Save reflection
              </button>
              <span className="muted">Optional, but explaining it is how it sticks.</span>
            </div>
          </>
        )}
      </section>

      {todays.length > 0 && (
        <ShareCard
          kind="day"
          text={dayGrid({
            day: new Set(all.filter((a) => a.day <= today).map((a) => a.day)).size,
            todays,
            mastered: [...masteryByConcept(index.deck.concepts.map((c) => c.id), all).values()].filter((m) => m.state === 'mastered').length,
            concepts: index.deck.concepts.length,
          })}
        />
      )}

      <div className="row">
        <Link to="/" className="btn big">
          Back to today
        </Link>
        <Link to="/mastery" className="btn ghost">
          Mastery map
        </Link>
      </div>
    </div>
  );
}
