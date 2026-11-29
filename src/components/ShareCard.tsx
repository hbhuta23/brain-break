import { useState } from 'react';
import { shareText } from '../lib/share';
import { useApp } from '../store/useApp';
import './share.css';

/** A results grid with a share/copy button. It never includes questions or answers. */
export function ShareCard({ text, kind }: { text: string; kind: 'day' | 'exit' }) {
  const logApp = useApp((s) => s.logApp);
  const [status, setStatus] = useState<string | null>(null);
  return (
    <section className="panel share">
      <div>
        <h2 className="display share-h">Share your grid</h2>
        <p className="muted">Just the squares. No questions or answers, so it won't spoil anything for a friend.</p>
      </div>
      <pre className="share-grid" aria-label="Your results grid">
        {text}
      </pre>
      <div className="row">
        <button
          className="btn blue"
          onClick={async () => {
            const r = await shareText(text);
            setStatus(r === 'failed' ? 'Couldn’t copy. Select the grid and copy it yourself.' : r === 'shared' ? 'Shared!' : 'Copied! Paste it anywhere.');
            if (r !== 'failed') logApp('share', { kind, via: r });
          }}
        >
          Copy grid
        </button>
        {status && (
          <span className="muted" role="status">
            {status}
          </span>
        )}
      </div>
    </section>
  );
}
