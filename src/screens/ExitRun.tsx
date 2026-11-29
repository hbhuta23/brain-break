import { useEffect, useMemo, useRef, useState } from 'react';
import { Link, Navigate } from 'react-router';
import { MIN_WORDS, SOLO_PASS, SelfScore, soloName, wordCount } from '../components/SelfScore';
import { ShareCard } from '../components/ShareCard';
import type { DeckIndex } from '../content/deckIndex';
import type { ExplainQ, Mcq } from '../content/schema';
import { newSessionId, type AnswerEvent } from '../engine/events';
import { masteryByConcept } from '../engine/mastery';
import { shuffle } from '../engine/scheduler';
import { EXIT_AFTER_SESSIONS, answersFor, exitStatus, useDeckIndex } from '../lib/hooks';
import { exitGrid } from '../lib/share';
import { useApp } from '../store/useApp';
import './pretest.css';
import './game/game.css';
import './recap.css';
import './exit.css';

const UNSURE = 'Not sure yet';
const LETTERS = ['A', 'B', 'C', 'D', 'E'];

export function exitQuestions(index: DeckIndex) {
  const qs = index.deck.questions.filter((q) => q.games.includes('exit-run'));
  return {
    mc: qs.filter((q): q is Mcq => q.type === 'mcq'),
    written: qs.filter((q): q is ExplainQ => q.type === 'explain'),
  };
}

/**
 * The Exit Run: the summative check from the proposal. Questions that never
 * appear during play (intellectual skills have to be tested on problems the
 * learner hasn't seen), no timer, no action games, no feedback until the
 * end, then two short written explanations scored on SOLO. One attempt: a
 * retake on the same questions would measure memory for the test, not the
 * ideas (the biology-teacher story from the assessment lesson).
 */
export function ExitRun() {
  const index = useDeckIndex();
  const events = useApp((s) => s.events);
  const deckId = useApp((s) => s.deckId);
  const today = useApp((s) => s.today());
  const examDay = useApp((s) => s.examDay());
  const demo = useApp((s) => s.exitUnlocked);
  const status = exitStatus(events, deckId, today, examDay, demo);
  // Built once per deck so the shuffled order stays put between renders.
  const qs = useMemo(() => (index ? exitQuestions(index) : null), [index]);

  if (!index || !qs) return <Navigate to="/welcome" replace />;
  const { mc, written } = qs;
  if (!mc.length && !written.length) {
    return (
      <div className="page stack">
        <h1 className="display">No Exit Run in this deck</h1>
        <p className="muted">Tag questions with "exit-run" in the deck file to add one.</p>
      </div>
    );
  }
  if (status.done) return <ExitResults index={index} />;
  if (!status.unlocked) return <ExitLocked sessions={status.sessions} examDay={examDay} today={today} />;
  return <ExitTest index={index} mc={mc} written={written} />;
}

function ExitLocked({ sessions, examDay, today }: { sessions: number; examDay: number | null; today: number }) {
  return (
    <div className="page exit stack">
      <span className="sticker">Exit Run</span>
      <h1 className="display exit-title">Not yet</h1>
      <p>
        The Exit Run is the final check: questions you've never seen, a week after you started. It opens after {EXIT_AFTER_SESSIONS} sessions on different days
        {examDay != null ? ', or the day before your quiz' : ''}, whichever comes first.
      </p>
      <div className="panel exit-progress">
        <div className="pt-bar" role="progressbar" aria-valuemin={0} aria-valuemax={EXIT_AFTER_SESSIONS} aria-valuenow={Math.min(sessions, EXIT_AFTER_SESSIONS)} aria-label="Sessions toward the Exit Run">
          <span style={{ width: `${Math.min(1, sessions / EXIT_AFTER_SESSIONS) * 100}%` }} />
        </div>
        <span className="display">
          {Math.min(sessions, EXIT_AFTER_SESSIONS)}/{EXIT_AFTER_SESSIONS}
        </span>
        <span className="muted">sessions{examDay != null && examDay - 1 > today ? ` · or opens in ${examDay - 1 - today} day${examDay - 1 - today === 1 ? '' : 's'}` : ''}</span>
      </div>
      <p className="muted">
        Trying it out for a class or a review? <Link to="/settings">Settings → Demo tools</Link> can open it now.
      </p>
      <Link to="/" className="btn">
        Back to today
      </Link>
    </div>
  );
}

function ExitTest({ index, mc, written }: { index: DeckIndex; mc: Mcq[]; written: ExplainQ[] }) {
  const recordAnswer = useApp((s) => s.recordAnswer);
  const logApp = useApp((s) => s.logApp);
  const logSession = useApp((s) => s.logSession);
  const events = useApp((s) => s.events);
  const deckId = useApp((s) => s.deckId);

  // Resume where the learner left off if they closed the tab mid-run.
  const answered = useMemo(() => new Set(answersFor(events, deckId).filter((a) => a.game === 'exit-run').map((a) => a.cardId)), [events, deckId]);
  const [sessionId] = useState(newSessionId);
  const [started, setStarted] = useState(answered.size > 0);
  const startedAt = useRef(Date.now());

  const items = useMemo(
    () =>
      shuffle(mc).map((q) => ({
        q,
        choices: shuffle([{ text: q.answer, correct: true }, ...q.distractors.map((d) => ({ text: d.text, correct: false, label: d.label }))]),
      })),
    [mc],
  );
  const remainingMc = items.filter((it) => !answered.has(it.q.id));
  const remainingWritten = written.filter((q) => !answered.has(q.id));
  const cur = remainingMc[0];
  const shownAt = useRef(Date.now());
  useEffect(() => {
    shownAt.current = Date.now();
  }, [cur?.q.id]);

  const [drafts, setDrafts] = useState<Record<string, string>>({});
  const [locked, setLocked] = useState<Record<string, boolean>>({});

  const begin = () => {
    setStarted(true);
    startedAt.current = Date.now();
    logSession({ type: 'session-start', game: 'exit-run', mode: 'session', sessionId });
  };

  const pick = (c: { text: string; correct: boolean; label?: string } | null) => {
    if (!cur) return;
    recordAnswer({
      q: cur.q,
      game: 'exit-run',
      sessionId,
      correct: !!c?.correct,
      response: c?.text ?? UNSURE,
      rtMs: Date.now() - shownAt.current,
      misconception: c && !c.correct ? c.label : undefined,
    });
  };

  useEffect(() => {
    if (!started || !cur) return;
    const onKey = (e: KeyboardEvent) => {
      if ((e.target as HTMLElement)?.tagName === 'TEXTAREA') return;
      const k = LETTERS.indexOf(e.key.toUpperCase());
      if (k >= 0 && k < cur.choices.length) pick(cur.choices[k]);
      if (e.key === '?' || e.key === '0') pick(null);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  });

  const finish = () => {
    const all = answersFor(useApp.getState().events, deckId).filter((a) => a.game === 'exit-run');
    const mcA = all.filter((a) => a.kind !== 'explain');
    const solos = written.map((q) => all.find((a) => a.cardId === q.id)?.solo ?? null);
    logApp('exit-complete', {
      mcCorrect: mcA.filter((a) => a.correct).length,
      mcTotal: mc.length,
      unsure: mcA.filter((a) => a.response === UNSURE).length,
      solo1: solos[0] ?? null,
      solo2: solos[1] ?? null,
    });
    logSession({ type: 'session-end', game: 'exit-run', mode: 'session', sessionId, reason: 'complete', attempted: all.length, correct: all.filter((a) => a.correct).length, durationMs: Date.now() - startedAt.current });
  };

  // Everything answered (including after a resume): close it out once.
  const closed = useRef(false);
  useEffect(() => {
    if (started && !cur && !remainingWritten.length && !closed.current) {
      closed.current = true;
      finish();
    }
  });

  if (!started) {
    return (
      <div className="page exit stack">
        <span className="sticker">Exit Run</span>
        <h1 className="display exit-title">The final check</h1>
        <div className="panel stack">
          <ul className="exit-rules">
            <li>
              <b>{mc.length} questions you've never seen</b>, on the same ideas you've been practicing. Then <b>{written.length} short explanations</b> in your own words.
            </li>
            <li>
              <b>No timer, no games.</b> Take your time. Speed doesn't count.
            </li>
            <li>
              <b>No feedback until the end.</b> "Not sure yet" is better than a wild guess.
            </li>
            <li>
              <b>One try.</b> Taking the same questions again would test whether you remember the test, not the ideas.
            </li>
            <li>It doesn't change your review schedule or mastery. It's a snapshot of what stuck.</li>
          </ul>
          <p className="muted">About 15 minutes. You can close the tab and come back; it picks up where you left off.</p>
          <button className="btn green big" autoFocus onClick={begin}>
            Start the Exit Run
          </button>
        </div>
      </div>
    );
  }

  const done = mc.length - remainingMc.length + (written.length - remainingWritten.length);
  const total = mc.length + written.length;
  const head = (label: string) => (
    <div className="pt-head">
      <span className="sticker">Exit Run · {label}</span>
      <h1 className="sr-only">Exit Run</h1>
      <div className="pt-bar" role="progressbar" aria-valuemin={0} aria-valuemax={total} aria-valuenow={done} aria-label="Exit Run progress">
        <span style={{ width: `${(done / total) * 100}%` }} />
      </div>
      <span className="pt-count display">
        {Math.min(done + 1, total)}/{total}
      </span>
    </div>
  );

  if (cur) {
    return (
      <div className="pt page">
        {head('multiple choice')}
        <div className="panel pt-card pop-in" key={cur.q.id}>
          <p className="pt-stem">{cur.q.stem}</p>
          <div className="pt-choices">
            {cur.choices.map((c, k) => (
              <button key={c.text} className="pt-choice" onClick={() => pick(c)}>
                <span className="pt-letter display">{LETTERS[k]}</span>
                <span>{c.text}</span>
              </button>
            ))}
          </div>
          <button className="pt-unsure linkish" onClick={() => pick(null)}>
            {UNSURE}
          </button>
        </div>
        <p className="muted pt-foot">
          Press <span className="kbd">A</span>–<span className="kbd">D</span> to answer, <span className="kbd">0</span> for not sure.
        </p>
      </div>
    );
  }

  const w = remainingWritten[0];
  if (w) {
    const text = drafts[w.id] ?? '';
    const words = wordCount(text);
    return (
      <div className="pt page">
        {head('explain it')}
        <div className="panel pt-card stack pop-in" key={w.id + (locked[w.id] ? '-score' : '')}>
          <span className="ss-kicker">{index.concept.get(w.concept)?.name}</span>
          <p className="pt-stem">{w.prompt}</p>
          {!locked[w.id] ? (
            <>
              <label className="sr-only" htmlFor={`exit-${w.id}`}>
                Your explanation
              </label>
              <textarea
                id={`exit-${w.id}`}
                className="ss-textarea"
                rows={6}
                autoFocus
                value={text}
                onChange={(e) => setDrafts((d) => ({ ...d, [w.id]: e.target.value }))}
                placeholder="Two or three sentences, in your own words."
              />
              <div className="row">
                <span className="muted">
                  {words} word{words === 1 ? '' : 's'}
                  {words < MIN_WORDS ? ` · at least ${MIN_WORDS}` : ''}
                </span>
                <span className="spacer" />
                <button className="btn green" disabled={words < MIN_WORDS} onClick={() => setLocked((l) => ({ ...l, [w.id]: true }))}>
                  Lock in my answer
                </button>
              </div>
            </>
          ) : (
            <SelfScore
              q={w}
              text={text.trim()}
              rubric={index.deck.soloRubric}
              passNote="This is the same SOLO scale a second scorer would use in the study. Relational or higher counts as a full explanation."
              submitLabel={remainingWritten.length > 1 ? 'Next explanation' : 'See my results'}
              onSubmit={({ solo, ideas }) =>
                recordAnswer({
                  q: w,
                  game: 'exit-run',
                  sessionId,
                  correct: solo >= SOLO_PASS,
                  response: text.trim(),
                  solo,
                  keyIdeas: ideas,
                })
              }
            />
          )}
        </div>
      </div>
    );
  }

  return null;
}

function ExitResults({ index }: { index: DeckIndex }) {
  const events = useApp((s) => s.events);
  const deckId = useApp((s) => s.deckId);
  const pretest = useApp((s) => s.deckProgress().pretest);
  useEffect(() => {
    window.scrollTo(0, 0);
  }, []);

  const all = answersFor(events, deckId);
  const exit = all.filter((a) => a.game === 'exit-run');
  const { mc, written } = exitQuestions(index);
  const mcA = mc.map((q) => exit.find((a) => a.cardId === q.id)).filter((a): a is AnswerEvent => !!a);
  const wA = written.map((q) => exit.find((a) => a.cardId === q.id));
  const right = mcA.filter((a) => a.correct).length;
  const pct = mcA.length ? Math.round((right / mcA.length) * 100) : 0;
  const unsure = mcA.filter((a) => a.response === UNSURE).length;
  const prePct = pretest ? Math.round((pretest.correct / pretest.total) * 100) : null;

  // Mastery from play (before the Exit Run) vs how those concepts did here: does "mastered" hold up on new questions?
  const playAnswers = all.filter((a) => a.game !== 'exit-run');
  const mastery = masteryByConcept(index.deck.concepts.map((c) => c.id), playAnswers);
  const byState = (['mastered', 'practicing', 'new'] as const).map((st) => {
    const xs = mcA.filter((a) => mastery.get(a.concept)?.state === st);
    return { st, n: xs.length, right: xs.filter((a) => a.correct).length };
  });

  const topics = index.deck.topics.map((t) => {
    const xs = mcA.filter((a) => index.concept.get(a.concept)?.topic === t.id);
    return { t, n: xs.length, right: xs.filter((a) => a.correct).length };
  });

  const grid = exitGrid({ mc: mcA, solo: wA.map((a) => a?.solo), deckTitle: index.deck.title });
  const rubric = index.deck.soloRubric;

  return (
    <div className="page exit stack">
      <div className="pop-in">
        <span className="sticker">Exit Run complete</span>
        <h1 className="display exit-title">
          {right}
          <small>/{mcA.length}</small>
        </h1>
        <p className="muted">
          On questions you'd never seen{unsure ? `, with ${unsure} "not sure"` : ''}.{' '}
          {pct >= 80 ? 'That’s what durable learning looks like.' : pct >= 60 ? 'Most of it stuck. The misses below are the ideas to revisit.' : 'The review below shows exactly which ideas to go back to.'}
        </p>
      </div>

      <div className="results-tiles">
        <div className="panel tile">
          <span className="tile-k">Exit Run</span>
          <span className="tile-v display">{pct}%</span>
          <span className="muted">new questions, mostly applying ideas</span>
        </div>
        <div className="panel tile">
          <span className="tile-k">Pretest</span>
          <span className="tile-v display">{prePct != null ? `${prePct}%` : '–'}</span>
          <span className="muted">{pretest ? `${pretest.correct} of ${pretest.total}, before any practice` : 'not taken'}</span>
        </div>
        <div className="panel tile">
          <span className="tile-k">Written</span>
          <span className="tile-v display exit-solo-v">{wA.map((a) => (a?.solo != null ? a.solo : '–')).join(' · ')}</span>
          <span className="muted">SOLO levels (0–4), self-scored</span>
        </div>
      </div>
      {prePct != null && (
        <p className="muted exit-caveat">
          The two tests use different questions, and the Exit Run's are harder (most ask you to apply an idea), so read the change as a rough signal, not a
          precise gain.
        </p>
      )}

      <section className="panel stack">
        <h2 className="display results-h">By topic</h2>
        <div className="conf-chart">
          {topics
            .filter((x) => x.n)
            .map((x) => (
              <div key={x.t.id} className="conf-row exit-row" title={`${x.t.title}: ${x.right} of ${x.n} right`}>
                <span className="conf-label">{x.t.title}</span>
                <span className="conf-track">
                  <span className="conf-bar" style={{ width: `${Math.max((x.right / x.n) * 100, 2)}%` }} />
                </span>
                <span className="conf-val">{Math.round((x.right / x.n) * 100)}%</span>
                <span className="conf-n muted">
                  {x.right}/{x.n}
                </span>
              </div>
            ))}
        </div>
        <p className="muted">
          {byState
            .filter((b) => b.n)
            .map((b) => `Concepts you'd ${b.st === 'new' ? 'not practiced yet' : b.st === 'mastered' ? 'mastered' : 'been practicing'}: ${b.right} of ${b.n} right`)
            .join(' · ')}
          .
        </p>
      </section>

      <section className="stack">
        <h2 className="display results-h">Your explanations</h2>
        {written.map((q, i) => (
          <article key={q.id} className="panel miss">
            <div className="row">
              <span className="chip">{index.concept.get(q.concept)?.name}</span>
              <span className="spacer" />
              {wA[i]?.solo != null && <span className={`chip ${wA[i]!.solo! >= SOLO_PASS ? 'green' : 'yellow'}`}>{soloName(rubric, wA[i]!.solo!)}</span>}
            </div>
            <p className="miss-prompt">{q.prompt}</p>
            <p className="miss-line">
              <span className="miss-k">You</span> <span>{wA[i]?.response}</span>
            </p>
            <p className="miss-line">
              <span className="miss-k">Model</span> <span className="miss-right">{q.modelAnswer}</span>
            </p>
          </article>
        ))}
      </section>

      <details className="panel hits" open={pct < 100}>
        <summary>
          <strong>Every question, with the answer</strong>
        </summary>
        <ol className="exit-review">
          {mc.map((q) => {
            const a = mcA.find((x) => x.cardId === q.id);
            return (
              <li key={q.id} className={a?.correct ? 'ok' : 'no'}>
                <p className="miss-prompt">{q.stem}</p>
                {!a?.correct && (
                  <p className="miss-line">
                    <span className="miss-k">You</span> <span className="miss-you">{a?.response ?? '–'}</span>
                  </p>
                )}
                <p className="miss-line">
                  <span className="miss-k">Answer</span> <span className="miss-right">{q.answer}</span>
                </p>
                <p className="muted">{q.explanation}</p>
              </li>
            );
          })}
        </ol>
      </details>

      <ShareCard text={grid} kind="exit" />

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
