import { useEffect, useRef, useState } from 'react';
import type { ExplainQ } from '../../content/schema';
import { MIN_WORDS, SelfScore, wordCount, type Rubric } from '../../components/SelfScore';

export { SOLO_PASS } from '../../components/SelfScore';

interface Props {
  q: ExplainQ;
  conceptName: string;
  rubric: Rubric;
  onSubmit: (r: { text: string; solo: number; ideas: number; rtMs: number }) => void;
  onClose: () => void;
  /** Plain condition: no door, same task. */
  plain?: boolean;
}

/**
 * The last door: explain one idea in your own words, then compare it with a
 * model answer and score yourself on the SOLO taxonomy. Writing it is the
 * "integration" phase of the Practical Inquiry cycle.
 */
export function DoorPanel({ q, conceptName, rubric, onSubmit, onClose, plain }: Props) {
  const [stage, setStage] = useState<'write' | 'compare'>('write');
  const [text, setText] = useState('');
  const started = useRef(Date.now());
  const area = useRef<HTMLTextAreaElement>(null);
  const words = wordCount(text);

  useEffect(() => {
    area.current?.focus();
  }, []);

  return (
    <div className="er-backdrop" role="dialog" aria-modal="true" aria-labelledby="door-title" onKeyDown={(e) => e.key === 'Escape' && stage === 'write' && onClose()}>
      <div className="er-panel er-door panel pop-in">
        <div className="er-panel-top row">
          {!plain && <span className="er-lockicon door" aria-hidden="true" />}
          <div>
            <span className="er-kicker">{plain ? 'Explain it' : 'Final door · explain it'}</span>
            <h2 id="door-title" className="er-concept">
              {conceptName}
            </h2>
          </div>
          <span className="spacer" />
          {stage === 'write' && !plain && (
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
              className="ss-textarea"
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
            <SelfScore
              q={q}
              text={text}
              rubric={rubric}
              passNote="Relational or higher counts toward mastery. Anything lower comes back for another try."
              submitLabel={plain ? 'Finish' : 'Open the door'}
              onSubmit={({ solo, ideas }) => onSubmit({ text: text.trim(), solo, ideas, rtMs: Date.now() - started.current })}
            />
          </>
        )}
      </div>
    </div>
  );
}
