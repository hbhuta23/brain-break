import { useEffect, useRef, useState } from 'react';
import type { RoomLock } from '../../engine/scheduler';
import { bestSentence, sentences, STUCK_MS } from './hints';
import { LOCK_NAMES } from './layout';

export interface LockProgress {
  attempts: number;
  hintsUsed: number;
  /** Wrong options crossed out (by a miss or by hint 3). */
  out: string[];
  missed: boolean;
  /** Time spent with this lock open, for the "stuck for 45 s" hint trigger. */
  stuckMs: number;
  /** Feedback from the last wrong try. Never reveals the answer: the learner tries again. */
  lastMiss?: { chosen: string; label?: string; misconception?: string; placed?: number };
  /** Ordering locks: the current arrangement and which positions are locked in. */
  order?: string[];
  fixed?: number[];
  solved: boolean;
}

export const CONFIDENCE = [
  { v: 1, label: 'Guessing' },
  { v: 2, label: 'Unsure' },
  { v: 3, label: 'Fairly sure' },
  { v: 4, label: 'Certain' },
] as const;

interface Props {
  lock: RoomLock;
  progress: LockProgress;
  hintsAllowed: number;
  /** Where hint 1 points: "the poster on the door wall". */
  noteWhere: string;
  onSubmit: (response: string | string[], confidence?: number) => void;
  onHint: () => void;
  onReorder: (order: string[]) => void;
  onClose: () => void;
  /** Plain condition: no room, so hint 1 shows the notes and hint 2 highlights the key line; cards can't be stepped away from. */
  plain?: boolean;
}

const PLAIN_NAMES: Record<string, string> = { code: 'Recall', 'scenario-a': 'Apply it', 'scenario-b': 'Apply it', order: 'Put in order', door: 'Explain it' };

/** The close-up of a lock: question, choices, confidence, hints. */
export function LockPanel({ lock, progress: p, hintsAllowed, noteWhere, onSubmit, onHint, onReorder, onClose, plain }: Props) {
  const q = lock.question;
  const [picked, setPicked] = useState<string | null>(null);
  const [swapFrom, setSwapFrom] = useState<number | null>(null);
  const first = p.attempts === 0;
  const closeBtn = useRef<HTMLButtonElement>(null);
  const panel = useRef<HTMLDivElement>(null);

  useEffect(() => {
    closeBtn.current?.focus();
  }, []);
  // A wrong try rattles the lock.
  useEffect(() => {
    setPicked(null);
    if (!p.attempts || p.solved || document.body.classList.contains('reduce-motion')) return;
    panel.current?.animate(
      [{ transform: 'translateX(0)' }, { transform: 'translateX(-10px)' }, { transform: 'translateX(8px)' }, { transform: 'translateX(-4px)' }, { transform: 'translateX(0)' }],
      { duration: 320, easing: 'ease-out' },
    );
  }, [p.attempts, p.solved]);

  const stuck = p.missed || p.stuckMs >= STUCK_MS;
  const hintsLeft = hintsAllowed - p.hintsUsed;
  const canHint = !p.solved && stuck && hintsLeft > 0;
  const nextHint = p.hintsUsed + 1;
  const passageSentences = sentences(q.source.passage);
  const answerText = q.type === 'mcq' ? q.answer : q.type === 'order' ? q.steps.join(' ') : '';
  const highlight = bestSentence(q.source.passage, answerText, q.explanation);

  const submit = (response: string | string[], confidence?: number) => {
    onSubmit(response, confidence);
    setSwapFrom(null);
  };

  const move = (i: number, dir: -1 | 1) => {
    const order = [...(p.order ?? [])];
    const fixed = new Set(p.fixed ?? []);
    let j = i + dir;
    while (j >= 0 && j < order.length && fixed.has(j)) j += dir;
    if (j < 0 || j >= order.length || fixed.has(i)) return;
    [order[i], order[j]] = [order[j], order[i]];
    onReorder(order);
  };
  const tapStep = (i: number) => {
    if ((p.fixed ?? []).includes(i)) return;
    if (swapFrom == null) return setSwapFrom(i);
    if (swapFrom !== i) {
      const order = [...(p.order ?? [])];
      [order[swapFrom], order[i]] = [order[i], order[swapFrom]];
      onReorder(order);
    }
    setSwapFrom(null);
  };

  return (
    <div className="er-backdrop" role="dialog" aria-modal="true" aria-labelledby="lock-title" onKeyDown={(e) => e.key === 'Escape' && onClose()}>
      <div ref={panel} className={`er-panel panel pop-in ${p.solved ? 'is-solved' : ''}`}>
        <div className="er-panel-top row">
          {!plain && <span className={`er-lockicon ${p.solved ? 'open' : ''}`} aria-hidden="true" />}
          <div>
            <span className="er-kicker">{plain ? PLAIN_NAMES[lock.slot] : LOCK_NAMES[lock.slot]}</span>
            <h2 id="lock-title" className="er-concept">
              {lock.conceptName}
            </h2>
          </div>
          <span className="spacer" />
          {!plain && (
            <button ref={closeBtn} className="hud-quit" aria-label="Step back from the lock" onClick={onClose}>
              ✕
            </button>
          )}
        </div>

        <p className="er-stem">{q.type === 'mcq' ? q.stem : q.type === 'order' ? q.prompt + '.' : ''}</p>

        {q.type === 'mcq' && lock.options && (
          <div className="er-options" role="radiogroup" aria-label="Choices">
            {lock.options.map((o, i) => {
              const out = p.out.includes(o.text);
              const isRight = p.solved && o.correct;
              return (
                <button
                  key={o.text}
                  role="radio"
                  aria-checked={picked === o.text}
                  className={`er-opt ${picked === o.text ? 'picked' : ''} ${out ? 'out' : ''} ${isRight ? 'right' : ''}`}
                  disabled={out || p.solved}
                  onClick={() => setPicked(o.text)}
                >
                  <span className="er-opt-n">{String.fromCharCode(65 + i)}</span>
                  <span>{o.text}</span>
                </button>
              );
            })}
          </div>
        )}

        {q.type === 'order' && p.order && (
          <ol className="er-order" aria-label="Steps. Use the arrows or tap two steps to swap them.">
            {p.order.map((step, i) => {
              const fixed = (p.fixed ?? []).includes(i) || p.solved;
              return (
                <li key={step} className={`${fixed ? 'fixed' : ''} ${swapFrom === i ? 'swap' : ''}`}>
                  <span className="er-step-n display">{i + 1}</span>
                  <button className="er-step-text" disabled={fixed} onClick={() => tapStep(i)} aria-label={`Step ${i + 1}: ${step}${fixed ? ' (locked in)' : swapFrom === i ? ' (selected, tap another step to swap)' : ''}`}>
                    {step}
                  </button>
                  {!fixed && (
                    <span className="er-step-moves">
                      <button className="er-mv" onClick={() => move(i, -1)} disabled={i === 0} aria-label={`Move "${step}" up`}>
                        ▲
                      </button>
                      <button className="er-mv" onClick={() => move(i, 1)} disabled={i === p.order!.length - 1} aria-label={`Move "${step}" down`}>
                        ▼
                      </button>
                    </span>
                  )}
                  {fixed && !p.solved && <span className="er-step-lock" aria-hidden="true">✓</span>}
                </li>
              );
            })}
          </ol>
        )}

        {p.lastMiss && !p.solved && (
          <div className="er-miss pop-in" role="status">
            {q.type === 'order' ? (
              <p>
                <strong>{plain ? 'Not quite.' : 'The lock clunks.'}</strong> {p.lastMiss.placed} of {q.type === 'order' ? q.steps.length : 0} steps are in the right place.
                Those are locked in now; rearrange the rest.
              </p>
            ) : (
              <p>
                <strong>Not "{p.lastMiss.chosen}".</strong> {p.lastMiss.label && <span className="fb-mixup">Mix-up: {p.lastMiss.label}</span>}
                {p.lastMiss.misconception}
              </p>
            )}
          </div>
        )}

        {p.solved && (
          <div className="er-solved pop-in" role="status">
            <strong className="display">{plain ? 'Right.' : 'Click! It opens.'}</strong>
            <p>{q.explanation}</p>
          </div>
        )}

        {/* Hint 2 and up: the notes, with the key sentence marked. */}
        {(p.hintsUsed >= 2 || (plain && p.hintsUsed >= 1)) && !p.solved && (
          <blockquote className="er-notes">
            {passageSentences.map((s, i) => (i === highlight && p.hintsUsed >= 2 ? <mark key={i}>{s} </mark> : <span key={i}>{s} </span>))}
            <cite>{q.source.ref}</cite>
          </blockquote>
        )}
        {!plain && p.hintsUsed >= 1 && !p.solved && p.hintsUsed < 2 && (
          <p className="er-hint-text">
            Hint: the notes for this lock are on <strong>{noteWhere}</strong>. They're readable now.
          </p>
        )}

        {!p.solved && (
          <div className="er-actions">
            {q.type === 'mcq' && picked && first && (
              <div className="er-confidence pop-in">
                <span className="er-kicker">Before you try it: how sure are you?</span>
                <div className="row">
                  {CONFIDENCE.map((c) => (
                    <button key={c.v} className="btn small" onClick={() => submit(picked, c.v)}>
                      {c.label}
                    </button>
                  ))}
                </div>
              </div>
            )}
            {q.type === 'mcq' && picked && !first && (
              <button className="btn green" onClick={() => submit(picked)}>
                Try it
              </button>
            )}
            {q.type === 'order' && first && (
              <div className="er-confidence">
                <span className="er-kicker">When the order looks right: how sure are you?</span>
                <div className="row">
                  {CONFIDENCE.map((c) => (
                    <button key={c.v} className="btn small" onClick={() => submit(p.order!, c.v)}>
                      {c.label}
                    </button>
                  ))}
                </div>
              </div>
            )}
            {q.type === 'order' && !first && (
              <button className="btn green" onClick={() => submit(p.order!)}>
                Try this order
              </button>
            )}

            <div className="er-hintrow">
              {canHint ? (
                <button className="btn small blue" onClick={onHint}>
                  {nextHint === 1 ? (plain ? 'Hint: show the notes' : 'Hint: where to look') : nextHint === 2 ? (plain ? 'Hint: highlight the key line' : 'Hint: show the notes') : q.type === 'order' ? 'Hint: place two steps' : 'Hint: remove wrong choices'}
                </button>
              ) : null}
              <span className="muted er-hintnote">
                {hintsAllowed === 0
                  ? 'No hints: you’ve mastered this one.'
                  : hintsLeft <= 0
                    ? 'No hints left for this lock.'
                    : !stuck
                      ? 'Hints unlock after a miss or if you’re stuck for a bit. Try to recall it first.'
                      : `${hintsLeft} hint${hintsLeft === 1 ? '' : 's'} left${hintsAllowed < 3 ? ' (fewer as you near mastery)' : ''}.`}
              </span>
            </div>
          </div>
        )}

        {p.solved && (
          <button className="btn green big" autoFocus onClick={onClose}>
            {plain ? 'Next' : 'Take it'}
          </button>
        )}
      </div>
    </div>
  );
}
