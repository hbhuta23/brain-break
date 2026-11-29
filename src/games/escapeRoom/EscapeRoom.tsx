/**
 * Escape Room, a homage to the classic Flash "escape the room" games: four
 * walls, arrows to turn, objects to click, an inventory, and padlocks.
 *
 * Opening a lock *is* answering a question (intrinsic integration):
 *   code lock      a fact (recall, Bloom Remember)
 *   scenario lock  which principle a situation shows (Apply)
 *   ordering lock  put the steps of a process in order (Understand)
 *   final door     explain an idea in your own words, SOLO self-scored (Analyze)
 *
 * Only the first try on each lock is scored for the schedule and mastery.
 * After a miss the learner sees why that choice is wrong (not the answer)
 * and tries again, with hints unlocked.
 */
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import type { ConceptMastery } from '../../engine/mastery';
import type { LockSlot, RoomLock, RoomPlan } from '../../engine/scheduler';
import { sfx } from '../shared/sfx';
import { ArtDefs, ItemArt, ObjectArt, WallArt } from './art';
import { DoorPanel, SOLO_PASS } from './DoorPanel';
import { hintsAllowed, optionsToRemove, placedCount } from './hints';
import { LAYOUTS, LOCK_NAMES, findObject, type Item, type RoomObject } from './layout';
import { LockPanel, type LockProgress } from './LockPanel';
import './escape.css';

export interface LockResult {
  lock: RoomLock;
  correct: boolean;
  response: string;
  rtMs: number;
  hintsUsed: number;
  confidence?: number;
  misconception?: string;
  solo?: number;
  keyIdeas?: number;
  /** For the results list. */
  chosenLabel: string;
  answerLabel: string;
}

interface Props {
  plan: RoomPlan;
  mastery: Map<string, ConceptMastery>;
  soloRubric: { level: string; score: number; description: string }[];
  /** First (scored) try on a lock. */
  onAnswer: (r: LockResult) => void;
  onLog: (type: 'hint' | 'lock-attempt', detail: Record<string, string | number | boolean | null>) => void;
  onEscape: () => void;
  onQuit: () => void;
  /** Plain condition (evaluation): the same locks, confidence and hints as cards, one after another, with no room around them. */
  plain?: boolean;
}

type Panel =
  | { kind: 'lock'; slot: Exclude<LockSlot, 'door'> }
  | { kind: 'door' }
  | { kind: 'note'; obj: RoomObject }
  | { kind: 'message'; title: string; text: string };

const DOOR_PARTS = ['scenario-a', 'scenario-b', 'order'] as const;

export function EscapeRoom({ plan, mastery, soloRubric, onAnswer, onLog, onEscape, onQuit, plain }: Props) {
  const layout = LAYOUTS[plan.room.theme];
  const locks = useMemo(() => new Map(plan.locks.map((l) => [l.slot, l])), [plan]);
  const doorLock = locks.get('door');

  const [wall, setWall] = useState(0);
  const [panel, setPanel] = useState<Panel | null>(null);
  const [inventory, setInventory] = useState<Item[]>([]);
  const [fitted, setFitted] = useState<string[]>([]);
  const [usedOn, setUsedOn] = useState<string[]>([]);
  const [escaped, setEscaped] = useState(false);
  const [doorDone, setDoorDone] = useState(false);
  const [pulse, setPulse] = useState<string | null>(null);
  const [toast, setToast] = useState<string | null>(null);
  const [progress, setProgress] = useState<Record<string, LockProgress>>(() =>
    Object.fromEntries(
      plan.locks.map((l) => [l.slot, { attempts: 0, hintsUsed: 0, out: [], missed: false, stuckMs: 0, solved: false, order: l.shuffled, fixed: [] }]),
    ),
  );
  const openedAt = useRef<Record<string, number>>({});
  const startedAt = useRef(Date.now());

  const doorNeeds = DOOR_PARTS.filter((s) => locks.has(s)).map((s) => layout.rewards[s]);
  const lockSlots = plan.locks.filter((l) => l.slot !== 'door');
  const solvedCount = lockSlots.filter((l) => progress[l.slot]?.solved).length;

  const flash = useCallback((msg: string) => {
    setToast(msg);
    window.setTimeout(() => setToast((t) => (t === msg ? null : t)), 3200);
  }, []);

  const patch = (slot: string, fn: (p: LockProgress) => LockProgress) => setProgress((all) => ({ ...all, [slot]: fn(all[slot]) }));

  // "Stuck" clock: time with a lock open and unsolved.
  useEffect(() => {
    if (panel?.kind !== 'lock') return;
    const slot = panel.slot;
    const t = window.setInterval(() => patch(slot, (p) => (p.solved ? p : { ...p, stuckMs: p.stuckMs + 1000 })), 1000);
    return () => window.clearInterval(t);
  }, [panel]);

  // Turn with the arrow keys when nothing is open.
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (panel || escaped) return;
      if (e.key === 'ArrowLeft') turn(-1);
      if (e.key === 'ArrowRight') turn(1);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  });

  const turn = (dir: -1 | 1) => {
    sfx.whoosh();
    setWall((w) => (w + dir + 4) % 4);
  };

  const noteFor = (slot: LockSlot) => findObject(layout, (o) => o.role.kind === 'note' && o.role.forSlot === slot);
  const noteReadable = (slot: LockSlot) => {
    const p = progress[slot];
    return !!p && (p.missed || p.hintsUsed >= 1 || p.solved);
  };

  const clickObject = (obj: RoomObject) => {
    const role = obj.role;
    if (role.kind === 'decor') return setPanel({ kind: 'message', title: obj.label, text: role.text });
    if (role.kind === 'note') return setPanel({ kind: 'note', obj });
    if (role.kind === 'door') return clickDoor();
    const lock = locks.get(role.slot);
    if (!lock) return setPanel({ kind: 'message', title: obj.label, text: 'Nothing to open here.' });
    if (progress[role.slot]?.solved) return setPanel({ kind: 'message', title: obj.label, text: `Already open. You took the ${layout.rewards[role.slot].name.toLowerCase()}.` });
    if (obj.needs && locks.has(obj.needs) && !usedOn.includes(obj.id)) {
      const need = layout.rewards[obj.needs];
      if (!inventory.some((i) => i.id === need.id)) {
        return setPanel({ kind: 'message', title: obj.label, text: `It won't budge. You need something to get it open first. (${LOCK_NAMES[obj.needs]} somewhere in this room.)` });
      }
      setInventory((inv) => inv.filter((i) => i.id !== need.id));
      setUsedOn((u) => [...u, obj.id]);
      flash(layout.useText);
      sfx.launch();
    }
    openedAt.current[role.slot] ??= Date.now();
    setPulse(null);
    setPanel({ kind: 'lock', slot: role.slot });
  };

  // Plain condition: open each lock in turn, then the explanation, then finish.
  useEffect(() => {
    if (!plain || panel || doorDone || escaped) return;
    const next = lockSlots.find((l) => !progress[l.slot]?.solved);
    if (next) {
      openedAt.current[next.slot] ??= Date.now();
      setPanel({ kind: 'lock', slot: next.slot as Exclude<LockSlot, 'door'> });
    } else if (doorLock) {
      openedAt.current.door ??= Date.now();
      setPanel({ kind: 'door' });
    } else finish();
  });

  const clickDoor = () => {
    if (doorDone) return;
    const have = inventory.filter((i) => doorNeeds.some((n) => n.id === i.id) && !fitted.includes(i.id));
    const nowFitted = [...fitted, ...have.map((i) => i.id)];
    if (have.length) {
      setFitted(nowFitted);
      setInventory((inv) => inv.filter((i) => !have.includes(i)));
      sfx.combo(have.length);
    }
    if (nowFitted.length < doorNeeds.length) {
      return setPanel({
        kind: 'message',
        title: 'Locked',
        text: `${have.length ? `You fit the ${have.map((i) => i.name.toLowerCase()).join(' and ')}. ` : ''}${layout.doorLocked} ${nowFitted.length} of ${doorNeeds.length} done.`,
      });
    }
    if (doorLock) {
      openedAt.current.door ??= Date.now();
      return setPanel({ kind: 'door' });
    }
    finish();
  };

  const finish = () => {
    setDoorDone(true);
    setPanel(null);
    sfx.fanfare();
    window.setTimeout(() => setEscaped(true), 900);
  };

  // ---------------------------------------------------------------- answering

  const submitLock = (slot: Exclude<LockSlot, 'door'>, response: string | string[], confidence?: number) => {
    const lock = locks.get(slot)!;
    const p = progress[slot];
    const q = lock.question;
    let correct = false;
    let chosenLabel = '';
    let misconception: string | undefined;
    let miss: LockProgress['lastMiss'];
    let fixed = p.fixed ?? [];

    if (q.type === 'mcq' && typeof response === 'string') {
      const opt = lock.options!.find((o) => o.text === response)!;
      correct = opt.correct;
      chosenLabel = response;
      misconception = opt.label;
      if (!correct) miss = { chosen: response, label: opt.label, misconception: opt.misconception };
    } else if (q.type === 'order' && Array.isArray(response)) {
      const placed = placedCount(response, q.steps);
      correct = placed === q.steps.length;
      chosenLabel = `${placed} of ${q.steps.length} steps in place`;
      if (!correct) {
        miss = { chosen: '', placed };
        fixed = response.flatMap((s, i) => (s === q.steps[i] ? [i] : []));
      }
    }

    if (p.attempts === 0) {
      onAnswer({
        lock,
        correct,
        response: Array.isArray(response) ? response.join(' | ') : response,
        rtMs: Date.now() - (openedAt.current[slot] ?? Date.now()),
        hintsUsed: p.hintsUsed,
        confidence,
        misconception: correct ? undefined : misconception ?? (q.type === 'order' ? 'order' : undefined),
        chosenLabel,
        answerLabel: q.type === 'mcq' ? q.answer : q.type === 'order' ? q.steps.join(' → ') : '',
      });
    } else {
      onLog('lock-attempt', { cardId: lock.cardId, attempt: p.attempts + 1, correct, room: plan.room.id });
    }

    if (correct) {
      sfx.correct();
      const reward = layout.rewards[slot];
      setInventory((inv) => [...inv, reward]);
      patch(slot, (x) => ({ ...x, attempts: x.attempts + 1, solved: true, lastMiss: undefined, order: q.type === 'order' ? q.steps : x.order }));
    } else {
      sfx.wrong();
      patch(slot, (x) => ({
        ...x,
        attempts: x.attempts + 1,
        missed: true,
        lastMiss: miss,
        out: q.type === 'mcq' ? [...x.out, response as string] : x.out,
        fixed,
      }));
    }
  };

  const takeHint = (slot: Exclude<LockSlot, 'door'>) => {
    const lock = locks.get(slot)!;
    const p = progress[slot];
    const level = p.hintsUsed + 1;
    onLog('hint', { game: 'escape-room', cardId: lock.cardId, level, room: plan.room.id });
    sfx.lane();
    if (level === 1) {
      const where = noteFor(slot);
      if (where) setPulse(where.obj.id);
    }
    if (level === 3) {
      const q = lock.question;
      if (q.type === 'mcq') {
        const remove = optionsToRemove(lock.options!, new Set(p.out));
        return patch(slot, (x) => ({ ...x, hintsUsed: level, out: [...x.out, ...remove] }));
      }
      if (q.type === 'order') {
        // Put the first two steps in place and lock them.
        const order = [...(p.order ?? [])];
        const fixed = new Set(p.fixed ?? []);
        for (let i = 0; i < Math.min(2, q.steps.length); i++) {
          const j = order.indexOf(q.steps[i]);
          [order[i], order[j]] = [order[j], order[i]];
          fixed.add(i);
        }
        const stillRight = [...fixed].filter((i) => order[i] === q.steps[i]);
        return patch(slot, (x) => ({ ...x, hintsUsed: level, order, fixed: stillRight }));
      }
    }
    patch(slot, (x) => ({ ...x, hintsUsed: level }));
  };

  const submitDoor = ({ text, solo, ideas, rtMs }: { text: string; solo: number; ideas: number; rtMs: number }) => {
    if (!doorLock || doorLock.question.type !== 'explain') return;
    const level = soloRubric.find((l) => l.score === solo)?.level ?? String(solo);
    onAnswer({
      lock: doorLock,
      correct: solo >= SOLO_PASS,
      response: text,
      rtMs,
      hintsUsed: 0,
      solo,
      keyIdeas: ideas,
      chosenLabel: `Self-scored ${level.replace('-', ' ')} (${ideas} of ${doorLock.question.keyIdeas.length} key ideas)`,
      answerLabel: doorLock.question.modelAnswer,
    });
    finish();
  };

  // ---------------------------------------------------------------- render

  const current = layout.walls[wall];
  const objState = (o: RoomObject) => {
    if (o.role.kind === 'door') return { open: doorDone, fitted: fitted.length, needed: doorNeeds.length };
    if (o.role.kind === 'lock') return { open: !!progress[o.role.slot]?.solved };
    return { open: false };
  };
  const pulseWall = pulse ? findObject(layout, (o) => o.id === pulse)?.wall : undefined;

  if (escaped) {
    const mins = Math.max(1, Math.round((Date.now() - startedAt.current) / 60000));
    const hints = Object.values(progress).reduce((n, p) => n + p.hintsUsed, 0);
    return (
      <div className={`er-root theme-${plan.room.theme}`}>
        <div className="er-escaped pop-in">
          <span className="sticker">{plan.room.title}</span>
          <h1 className="display er-escaped-title">{plain ? 'Done!' : 'Escaped!'}</h1>
          <p>
            {plain
              ? `${solvedCount} question${solvedCount === 1 ? '' : 's'} answered${doorLock ? ' and one idea explained' : ''}`
              : `${solvedCount} lock${solvedCount === 1 ? '' : 's'} opened${doorLock ? ' and the door explained' : ''}`}{' '}
            in about {mins} minute{mins === 1 ? '' : 's'}, with {hints} hint
            {hints === 1 ? '' : 's'}.
          </p>
          <button className="btn green big" autoFocus onClick={onEscape}>
            See how it went
          </button>
        </div>
      </div>
    );
  }

  if (plain) {
    const done = lockSlots.filter((l) => progress[l.slot]?.solved).length;
    return (
      <div className="er-root plain-room">
        <div className="hud er-hud">
          <div className="hud-top">
            <button className="hud-quit" aria-label="Quit" onClick={onQuit}>
              ✕
            </button>
            <div className="hud-stat">
              <span className="hud-k">New material</span>
              <span className="hud-v display er-title">{plan.room.title}</span>
            </div>
            <span className="spacer" />
            <span className="chip yellow">
              {Math.min(done + 1, lockSlots.length + (doorLock ? 1 : 0))}/{lockSlots.length + (doorLock ? 1 : 0)}
            </span>
          </div>
        </div>
        {panel?.kind === 'lock' && (
          <LockPanel
            key={panel.slot}
            plain
            lock={locks.get(panel.slot)!}
            progress={progress[panel.slot]}
            hintsAllowed={hintsAllowed(mastery.get(locks.get(panel.slot)!.concept))}
            noteWhere="the notes"
            onSubmit={(r, c) => submitLock(panel.slot, r, c)}
            onHint={() => takeHint(panel.slot)}
            onReorder={(order) => patch(panel.slot, (x) => ({ ...x, order }))}
            onClose={() => progress[panel.slot]?.solved && setPanel(null)}
          />
        )}
        {panel?.kind === 'door' && doorLock?.question.type === 'explain' && (
          <DoorPanel plain q={doorLock.question} conceptName={doorLock.conceptName} rubric={soloRubric} onSubmit={submitDoor} onClose={() => undefined} />
        )}
      </div>
    );
  }

  return (
    <div className={`er-root theme-${plan.room.theme}`}>
      <div className="hud er-hud">
        <div className="hud-top">
          <button className="hud-quit" aria-label="Quit" onClick={onQuit}>
            ✕
          </button>
          <div className="hud-stat">
            <span className="hud-k">Escape Room</span>
            <span className="hud-v display er-title">{plan.room.title}</span>
          </div>
          <span className="spacer" />
          <div className="er-locks" aria-label={`${solvedCount} of ${lockSlots.length} locks open`}>
            {lockSlots.map((l) => (
              <span key={l.slot} className={`er-lockchip ${progress[l.slot]?.solved ? 'open' : ''}`} title={LOCK_NAMES[l.slot]} />
            ))}
            {doorLock && <span className={`er-lockchip door ${doorDone ? 'open' : ''}`} title="Final door" />}
          </div>
        </div>
      </div>

      <svg className="er-scene" viewBox="0 0 1000 600" preserveAspectRatio="xMidYMid meet" role="group" aria-label={`${plan.room.title}, ${current.name}`}>
        <ArtDefs />
        <g key={wall} className="er-wall" clipPath="url(#er-clip)">
          <WallArt theme={plan.room.theme} wall={wall} />
          {current.objects.map((o) => {
            const hasLock = o.role.kind === 'lock' && locks.has(o.role.slot);
            const solved = o.role.kind === 'lock' && progress[o.role.slot]?.solved;
            return (
              <g
                key={o.id}
                className={`er-obj ${pulse === o.id ? 'pulse' : ''} ${hasLock && !solved ? 'has-lock' : ''}`}
                transform={`translate(${o.x} ${o.y})`}
                role="button"
                tabIndex={0}
                aria-label={`${o.label}${hasLock ? (solved ? ' (open)' : ' (locked)') : ''}`}
                onClick={() => clickObject(o)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter' || e.key === ' ') {
                    e.preventDefault();
                    clickObject(o);
                  }
                }}
              >
                <ObjectArt art={o.art} w={o.w} h={o.h} st={objState(o)} />
                <rect className="er-hit" x="-8" y="-8" width={o.w + 16} height={o.h + 16} rx="10" />
              </g>
            );
          })}
          <rect width="1000" height="600" fill="url(#er-vignette)" pointerEvents="none" />
        </g>
      </svg>

      <button className="er-arrow left" aria-label="Turn left" onClick={() => turn(-1)}>
        <span className={pulseWall != null && pulseWall === (wall + 3) % 4 ? 'er-arrow-pulse' : ''}>◀</span>
      </button>
      <button className="er-arrow right" aria-label="Turn right" onClick={() => turn(1)}>
        <span className={pulseWall != null && pulseWall === (wall + 1) % 4 ? 'er-arrow-pulse' : ''}>▶</span>
      </button>

      <p className="er-rotate" aria-hidden="true">
        Tip: turn your phone sideways for a bigger room.
      </p>

      <div className="er-bottom">
        <span className="er-wallname">
          {wall + 1}/4 · {current.name}
        </span>
        <div className="er-inv" role="group" aria-label="Inventory">
          {Array.from({ length: 4 }, (_, i) => {
            const it = inventory[i];
            return (
              <div key={i} className={`er-slot ${it ? 'full' : ''}`} title={it?.name}>
                {it && (
                  <>
                    <ItemArt icon={it.icon} />
                    <span className="sr-only">{it.name}</span>
                  </>
                )}
              </div>
            );
          })}
        </div>
        <span className="er-tip muted">Click things. ← → to turn.</span>
      </div>

      {toast && (
        <div className="er-toast pop-in" role="status">
          {toast}
        </div>
      )}

      {panel?.kind === 'message' && (
        <div className="er-backdrop" role="dialog" aria-modal="true" aria-labelledby="msg-title" onClick={() => setPanel(null)} onKeyDown={(e) => e.key === 'Escape' && setPanel(null)}>
          <div className="er-panel er-small panel pop-in" onClick={(e) => e.stopPropagation()}>
            <h2 id="msg-title" className="er-concept">
              {panel.title}
            </h2>
            <p>{panel.text}</p>
            <button className="btn" autoFocus onClick={() => setPanel(null)}>
              OK
            </button>
          </div>
        </div>
      )}

      {panel?.kind === 'note' &&
        (() => {
          const role = panel.obj.role;
          if (role.kind !== 'note') return null;
          const lock = locks.get(role.forSlot);
          const readable = lock && noteReadable(role.forSlot);
          return (
            <div className="er-backdrop" role="dialog" aria-modal="true" aria-labelledby="note-title" onClick={() => setPanel(null)} onKeyDown={(e) => e.key === 'Escape' && setPanel(null)}>
              <div className="er-panel er-small er-paper panel pop-in" onClick={(e) => e.stopPropagation()}>
                <span className="er-kicker">{panel.obj.label}</span>
                {!lock ? (
                  <p>Old notes, nothing useful for this room.</p>
                ) : readable ? (
                  <>
                    <h2 id="note-title" className="er-concept">
                      Notes: {lock.question.source.ref}
                    </h2>
                    <blockquote className="er-notes">{lock.question.source.passage}</blockquote>
                    <p className="muted">These notes go with the {LOCK_NAMES[role.forSlot].toLowerCase()} ({lock.conceptName}).</p>
                  </>
                ) : (
                  <>
                    <h2 id="note-title" className="er-concept">
                      The ink is too faded to read
                    </h2>
                    <p>
                      These are notes on <strong>{lock.conceptName}</strong>. They come into focus once you've tried the lock they belong to, or
                      asked for a hint. Pulling it from memory first is what makes it stick.
                    </p>
                  </>
                )}
                <button className="btn" autoFocus onClick={() => setPanel(null)}>
                  Close
                </button>
              </div>
            </div>
          );
        })()}

      {panel?.kind === 'lock' &&
        (() => {
          const lock = locks.get(panel.slot)!;
          const where = noteFor(panel.slot);
          return (
            <LockPanel
              lock={lock}
              progress={progress[panel.slot]}
              hintsAllowed={hintsAllowed(mastery.get(lock.concept))}
              noteWhere={where ? `the ${where.obj.label.toLowerCase()} (${layout.walls[where.wall].name})` : 'a wall nearby'}
              onSubmit={(r, c) => submitLock(panel.slot, r, c)}
              onHint={() => takeHint(panel.slot)}
              onReorder={(order) => patch(panel.slot, (x) => ({ ...x, order }))}
              onClose={() => {
                const p = progress[panel.slot];
                setPanel(null);
                if (p.solved) flash(`Got it: ${layout.rewards[panel.slot].name}. ${solvedCount === lockSlots.length ? 'Now the door.' : ''}`);
              }}
            />
          );
        })()}

      {panel?.kind === 'door' && doorLock?.question.type === 'explain' && (
        <DoorPanel q={doorLock.question} conceptName={doorLock.conceptName} rubric={soloRubric} onSubmit={submitDoor} onClose={() => setPanel(null)} />
      )}
    </div>
  );
}
