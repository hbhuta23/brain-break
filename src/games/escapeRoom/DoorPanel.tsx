import { useEffect, useRef, useState } from 'react';
import type { ExplainQ } from '../../content/schema';

const MIN_WORDS = 12;
/** Self-scores at or above this SOLO level count as correct for mastery. */
export const SOLO_PASS = 3;

const DEFAULT_RUBRIC = [
  { level: 'prestructural', score: 0, description: 'Misses the point or restates the question' },
  { level: 'unistructural', score: 1, description: 'Gets one key idea right' },
  { level: 'multistructural', score: 2, description: 'Lists several key ideas without connecting them' },
  { level: 'relational', score: 3, description: 'Connects the key ideas into a coherent explanation' },
  { level: 'extended-abstract', score: 4, description: 'Connects the ideas and extends them to a new situation or principle' },
];

interface Props {
  q: ExplainQ;
  conceptName: string;
  rubric: { level: string; score: number; description: string }[];
  onSubmit: (r: { text: string; solo: number; ideas: number; rtMs: number }) => void;
  onClose: () => void;
}

/**
 * The last door: explain one idea in your own words, then compare it with a
 * model answer and score yourself on the SOLO taxonomy. Writing it is the
 * "integration" phase of the Practical Inquiry cycle.
 */
export function DoorPanel({ q, conceptName, rubric, onSubmit, onClose }: Props) {
  const levels = rubric.length ? rubric : DEFAULT_RUBRIC;
  const [stage, setStage] = useState<'write' | 'compare'>('write');
  const [text, setText] = useState('');
  const [ideas, setIdeas] = useState<Set<number>>(new Set());
  const [solo, setSolo] = useState<number | null>(null);
  const started = useRef(Date.now());
  const area = useRef<HTMLTextAreaElement>(null);
  const words = text.trim() ? text.trim().split(/\s+/).length : 0;

  useEffect(() => {
    area.current?.focus();
  }, []);

  return (
    <div className="er-backdrop" role="dialog" aria-modal="true" aria-labelledby="door-title" onKeyDown={(e) => e.key === 'Escape' && stage === 'write' && onClose()}>
      <div className="er-panel er-door panel pop-in">
        <div className="er-panel-top row">
          <span className="er-lockicon door" aria-hidden="true" />
          <div>
            <span className="er-kicker">Final door · explain it</span>
            <h2 id="door-title" className="er-concept">
              {conceptName}
            </h2>
          </div>
          <span className="spacer" />
          {stage === 'write' && (
            <button className="hud-quit" aria-label="Step back from the door" onClick={onClose}>
              ✕
            </button>
          )}
        </div>

        <p className="er-stem">{q.prompt}</p>

        {stage === 'write' ? (
          <>
            <label className="sr-only" htmlFor="door-answer">
              Your explanation
            </label>
            <textarea
              id="door-answer"
              ref={area}
              className="er-textarea"
              rows={5}
              value={text}
              onChange={(e) => setText(e.target.value)}
              placeholder="In your own words. No peeking at the notes: pulling it from memory is the point."
            />
            <div className="row">
              <span className="muted">
                {words} word{words === 1 ? '' : 's'}
                {words < MIN_WORDS ? ` · at least ${MIN_WORDS} to lock it in` : ''}
              </span>
              <span className="spacer" />
              <button className="btn green" disabled={words < MIN_WORDS} onClick={() => setStage('compare')}>
                Lock in my answer
              </button>
            </div>
          </>
        ) : (
          <>
            <div className="er-compare">
              <div>
                <span className="er-kicker">You wrote</span>
                <p className="er-yours">{text}</p>
              </div>
              <div>
                <span className="er-kicker">A model answer</span>
                <p className="er-model">{q.modelAnswer}</p>
              </div>
            </div>

            <fieldset className="er-fieldset">
              <legend className="er-kicker">Which key ideas did you include?</legend>
              {q.keyIdeas.map((k, i) => (
                <label key={k} className="er-check">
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

            <fieldset className="er-fieldset">
              <legend className="er-kicker">Score yourself (SOLO). Be honest: this is just for you.</legend>
              <div className="er-solo">
                {levels.map((l) => (
                  <label key={l.level} className={`er-solo-opt ${solo === l.score ? 'on' : ''}`}>
                    <input type="radio" name="solo" checked={solo === l.score} onChange={() => setSolo(l.score)} />
                    <strong>{l.level.replace('-', ' ')}</strong>
                    <span className="muted">{l.description}</span>
                  </label>
                ))}
              </div>
              <p className="muted er-solo-note">Relational or higher counts toward mastery. Anything lower comes back for another try.</p>
            </fieldset>

            <button
              className="btn green big"
              disabled={solo == null}
              onClick={() => solo != null && onSubmit({ text: text.trim(), solo, ideas: ideas.size, rtMs: Date.now() - started.current })}
            >
              Open the door
            </button>
          </>
        )}
      </div>
    </div>
  );
}
