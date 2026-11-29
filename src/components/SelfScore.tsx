import { useId, useState } from 'react';
import type { ExplainQ } from '../content/schema';
import './selfscore.css';

/** Self-scores at or above this SOLO level count as correct. */
export const SOLO_PASS = 3;

export const DEFAULT_RUBRIC = [
  { level: 'prestructural', score: 0, description: 'Misses the point or restates the question' },
  { level: 'unistructural', score: 1, description: 'Gets one key idea right' },
  { level: 'multistructural', score: 2, description: 'Lists several key ideas without connecting them' },
  { level: 'relational', score: 3, description: 'Connects the key ideas into a coherent explanation' },
  { level: 'extended-abstract', score: 4, description: 'Connects the ideas and extends them to a new situation or principle' },
];

export type Rubric = { level: string; score: number; description: string }[];

export function soloName(rubric: Rubric, score: number): string {
  return ((rubric.length ? rubric : DEFAULT_RUBRIC).find((l) => l.score === score)?.level ?? String(score)).replace('-', ' ');
}

/**
 * Compare a written answer with the model answer, tick the key ideas you
 * included, and score yourself on SOLO. Used by the Escape Room's last door
 * and the Exit Run.
 */
export function SelfScore({
  q,
  text,
  rubric,
  passNote,
  submitLabel,
  onSubmit,
}: {
  q: ExplainQ;
  text: string;
  rubric: Rubric;
  passNote: string;
  submitLabel: string;
  onSubmit: (r: { solo: number; ideas: number }) => void;
}) {
  const levels = rubric.length ? rubric : DEFAULT_RUBRIC;
  const [ideas, setIdeas] = useState<Set<number>>(new Set());
  const [solo, setSolo] = useState<number | null>(null);
  const name = useId();

  return (
    <>
      <div className="ss-compare">
        <div>
          <span className="ss-kicker">You wrote</span>
          <p className="ss-yours">{text}</p>
        </div>
        <div>
          <span className="ss-kicker">A model answer</span>
          <p className="ss-model">{q.modelAnswer}</p>
        </div>
      </div>

      <fieldset className="ss-fieldset">
        <legend className="ss-kicker">Which key ideas did you include?</legend>
        {q.keyIdeas.map((k, i) => (
          <label key={k} className="ss-check">
            <input
              type="checkbox"
              checked={ideas.has(i)}
              onChange={() =>
                setIdeas((s) => {
                  const n = new Set(s);
                  if (n.has(i)) n.delete(i);
                  else n.add(i);
                  return n;
                })
              }
            />
            <span>{k}</span>
          </label>
        ))}
      </fieldset>

      <fieldset className="ss-fieldset">
        <legend className="ss-kicker">Score yourself (SOLO). Be honest: this is just for you.</legend>
        <div className="ss-solo">
          {levels.map((l) => (
            <label key={l.level} className={`ss-solo-opt ${solo === l.score ? 'on' : ''}`}>
              <input type="radio" name={name} checked={solo === l.score} onChange={() => setSolo(l.score)} />
              <strong>{l.level.replace('-', ' ')}</strong>
              <span className="muted">{l.description}</span>
            </label>
          ))}
        </div>
        <p className="muted ss-note">{passNote}</p>
      </fieldset>

      <button className="btn green big" disabled={solo == null} onClick={() => solo != null && onSubmit({ solo, ideas: ideas.size })}>
        {submitLabel}
      </button>
    </>
  );
}

export const MIN_WORDS = 12;

export function wordCount(text: string): number {
  return text.trim() ? text.trim().split(/\s+/).length : 0;
}
