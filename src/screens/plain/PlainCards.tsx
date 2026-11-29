/**
 * The Plain condition from the evaluation plan: the same deck, schedule,
 * feedback, hints and recap as the games, but every question is a plain
 * card. Only the game layer differs, so a comparison isolates the games.
 *
 * These cards talk to GameScreen through the same bridge events the Phaser
 * scenes use, so recording, feedback cards and results are shared code.
 */
import { useEffect, useRef, useState } from 'react';
import type { Bridge } from '../../games/shared/bridge';
import type { RunnerItem, SlicePlan, SliceTarget } from '../../engine/scheduler';
import '../pretest.css';
import '../../components/selfscore.css';
import './plain.css';

function useResume(bridge: Bridge) {
  const waiting = useRef<(() => void) | null>(null);
  useEffect(() => bridge.on('resume', () => waiting.current?.()), [bridge]);
  return () => new Promise<void>((r) => (waiting.current = r));
}

function Shell({ label, i, n, onQuit, children }: { label: string; i: number; n: number; onQuit: () => void; children: React.ReactNode }) {
  return (
    <div className="plain page">
      <div className="pt-head">
        <button className="hud-quit plain-quit" aria-label="Quit" onClick={onQuit}>
          ✕
        </button>
        <span className="sticker">{label}</span>
        <div className="pt-bar" role="progressbar" aria-valuemin={0} aria-valuemax={n} aria-valuenow={i} aria-label="Progress">
          <span style={{ width: `${(i / n) * 100}%` }} />
        </div>
        <span className="pt-count display">
          {Math.min(i + 1, n)}/{n}
        </span>
      </div>
      {children}
    </div>
  );
}

/** Warm-up: the Lane Runner questions as cards. */
export function PlainRunner({ bridge, items, onQuit }: { bridge: Bridge; items: RunnerItem[]; onQuit: () => void }) {
  const [i, setI] = useState(0);
  const [why, setWhy] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const shown = useRef(Date.now());
  const waitResume = useResume(bridge);
  const item = items[i];

  useEffect(() => {
    shown.current = Date.now();
  }, [i]);

  const answer = async (k: number) => {
    if (busy || !item) return;
    const option = item.options[k];
    setBusy(true);
    bridge.emit('runner:answer', { item, option, rtMs: Date.now() - shown.current, speed: 0 });
    if (option.correct) {
      setWhy(item.explanation);
      await new Promise((r) => setTimeout(r, 1400));
      setWhy(null);
    } else {
      const correct = item.options.find((o) => o.correct)!;
      bridge.emit('feedback', { tone: 'wrong', title: 'Not that one', chosen: option.text, correct: correct.text, misconception: option.misconception, label: option.label, explanation: item.explanation, source: item.source });
      await waitResume();
    }
    setBusy(false);
    if (i + 1 >= items.length) bridge.emit('end', { reason: 'complete' });
    else setI(i + 1);
  };

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const k = ['1', '2', '3', '4'].indexOf(e.key);
      if (k >= 0 && k < (item?.options.length ?? 0)) answer(k);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  });

  if (!item) return null;
  return (
    <Shell label="Review" i={i} n={items.length} onQuit={onQuit}>
      <div className="panel pt-card pop-in" key={item.cardId}>
        <span className="ss-kicker">{item.conceptName}</span>
        <p className="pt-stem">{item.stem}</p>
        <div className="pt-choices">
          {item.options.map((o, k) => (
            <button key={o.text} className="pt-choice" disabled={busy} onClick={() => answer(k)}>
              <span className="pt-letter display">{k + 1}</span>
              <span>{o.text}</span>
            </button>
          ))}
        </div>
      </div>
      {why && (
        <p className="plain-why pop-in" role="status">
          <strong>Right.</strong> {why}
        </p>
      )}
    </Shell>
  );
}

/** Mixed practice: each Fruit Slice item becomes "does this belong?" */
export function PlainSlice({ bridge, plan, onQuit }: { bridge: Bridge; plan: SlicePlan; onQuit: () => void }) {
  const flat = plan.waves.flatMap((w) => w.items.map((item) => ({ wave: w, item })));
  const [i, setI] = useState(0);
  const [busy, setBusy] = useState(false);
  const shown = useRef(Date.now());
  const waitResume = useResume(bridge);
  const cur = flat[i];

  useEffect(() => {
    shown.current = Date.now();
    if (cur && (i === 0 || flat[i - 1].wave !== cur.wave)) bridge.emit('slice:wave', { index: plan.waves.indexOf(cur.wave), total: plan.waves.length, wave: cur.wave });
  }, [i]); // eslint-disable-line react-hooks/exhaustive-deps

  const answer = async (yes: boolean) => {
    if (busy || !cur) return;
    setBusy(true);
    const item: SliceTarget = cur.item;
    const correct = yes === item.match;
    bridge.emit('slice:result', { item, setId: cur.wave.setId, sliced: yes, correct, rtMs: Date.now() - shown.current });
    if (!correct) {
      bridge.emit(
        'feedback',
        yes
          ? { tone: 'wrong', title: "That one doesn't belong", chosen: item.text, misconception: item.why, explanation: cur.wave.explanation, source: item.source }
          : { tone: 'missed', title: 'This one belonged', explanation: cur.wave.explanation, items: [{ text: item.text, note: item.why }] },
      );
      await waitResume();
    } else await new Promise((r) => setTimeout(r, 350));
    setBusy(false);
    if (i + 1 >= flat.length) bridge.emit('end', { reason: 'complete' });
    else setI(i + 1);
  };

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'y' || e.key === '1') answer(true);
      if (e.key === 'n' || e.key === '2') answer(false);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  });

  if (!cur) return null;
  const ask = cur.wave.prompt.replace(/^Slice every\s*/i, '');
  return (
    <Shell label="Practice" i={i} n={flat.length} onQuit={onQuit}>
      <div className="panel pt-card pop-in" key={cur.item.cardId}>
        <span className="ss-kicker">Is this an example of {ask}?</span>
        <p className="pt-stem">"{cur.item.text}"</p>
        <div className="row plain-yn">
          <button className="btn green" disabled={busy} onClick={() => answer(true)}>
            Yes, it is <span className="kbd">Y</span>
          </button>
          <button className="btn ghost" disabled={busy} onClick={() => answer(false)}>
            No <span className="kbd">N</span>
          </button>
        </div>
      </div>
    </Shell>
  );
}
