import { useEffect, useMemo, useRef, useState } from 'react';
import { useNavigate, useParams, useSearchParams } from 'react-router';
import { PhaserGame } from '../games/shared/PhaserGame';
import { Bridge, type Feedback } from '../games/shared/bridge';
import { LaneRunnerScene } from '../games/laneRunner/LaneRunnerScene';
import { FruitSliceScene } from '../games/fruitSlice/FruitSliceScene';
import { EscapeRoom, type LockResult } from '../games/escapeRoom/EscapeRoom';
import { PlainRunner, PlainSlice } from './plain/PlainCards';
import { setSoundEnabled } from '../games/shared/sfx';
import { FeedbackCard } from '../components/FeedbackCard';
import { useApp } from '../store/useApp';
import { answersFor, escapedRooms, scheduleContext, todayPlan, useDeckIndex } from '../lib/hooks';
import { PRACTICE_ITEMS } from '../lib/practice';
import { nextRoom, pickRoomPlan, pickRunnerItems, pickSlicePlan, roomConcepts, type RoomPlan, type RunnerItem, type SlicePlan } from '../engine/scheduler';
import { newSessionId } from '../engine/events';
import { masteryByConcept, type ConceptMastery } from '../engine/mastery';
import { RunnerHud } from './game/RunnerHud';
import { SliceHud } from './game/SliceHud';
import { HowToPlay } from './game/HowToPlay';
import { Results, type RunResult } from './game/Results';
import './game/game.css';

type GameKey = 'lane-runner' | 'fruit-slice' | 'escape-room';
type Mode = 'session' | 'free' | 'practice';

const RUNNER_LENGTH = 8;

interface Setup {
  bridge: Bridge;
  sessionId: string;
  runnerItems: RunnerItem[];
  slicePlan: SlicePlan | null;
  masteryBefore: Map<string, ConceptMastery>;
  startedAt: number;
}

export function GameScreen() {
  const { game: gameParam } = useParams();
  const game: GameKey = gameParam === 'fruit-slice' || gameParam === 'escape-room' ? gameParam : 'lane-runner';
  const [params] = useSearchParams();
  const mode = (params.get('mode') ?? 'free') as Mode;
  const navigate = useNavigate();
  const index = useDeckIndex();
  const settings = useApp((s) => s.settings);
  const recordAnswer = useApp((s) => s.recordAnswer);
  const logSession = useApp((s) => s.logSession);
  const logApp = useApp((s) => s.logApp);
  const markTutorial = useApp((s) => s.markTutorial);
  const tutorialSeen = useApp((s) => s.seenTutorials.includes(game));
  // Plain condition: same questions as cards, no game layer (and so no how-to-play card).
  const plain = useApp((s) => s.condition) === 'plain';

  const setup = useMemo<Setup | null>(() => {
    if (!index && mode !== 'practice') return null;
    setSoundEnabled(settings.sound);
    const s = useApp.getState();
    // In today's break, Fruit Slice mixes the room you just escaped with older concepts.
    const roomToday = mode === 'session' && index ? index.deck.rooms.find((r) => r.id === todayPlan(s.events, s.deckId, s.today()).roomToday) : undefined;
    return {
      bridge: new Bridge({ ...settings }),
      sessionId: newSessionId(),
      runnerItems: mode === 'practice' ? PRACTICE_ITEMS : game === 'lane-runner' && index ? pickRunnerItems(scheduleContext(index), RUNNER_LENGTH) : [],
      slicePlan: game === 'fruit-slice' && index ? pickSlicePlan(scheduleContext(index), 3, roomToday && roomConcepts(index, roomToday)) : null,
      masteryBefore: index ? masteryByConcept(index.deck.concepts.map((c) => c.id), answersFor(s.events, s.deckId)) : new Map(),
      startedAt: Date.now(),
    };
    // A run is fixed once it starts.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Escape Room: today's room, or the learner's pick in free play.
  const [roomId, setRoomId] = useState<string | null>(() => {
    if (game !== 'escape-room' || !index) return null;
    const s = useApp.getState();
    const asked = params.get('room');
    if (asked && index.deck.rooms.some((r) => r.id === asked)) return asked;
    return nextRoom(scheduleContext(index), escapedRooms(s.events, s.deckId))?.id ?? null;
  });
  const roomPlan = useMemo<RoomPlan | null>(() => {
    const room = index?.deck.rooms.find((r) => r.id === roomId);
    return room && index ? pickRoomPlan(scheduleContext(index), room) : null;
  }, [index, roomId]);
  const masteryNow = useMemo(
    () => (index ? masteryByConcept(index.deck.concepts.map((c) => c.id), answersFor(useApp.getState().events, useApp.getState().deckId)) : new Map()),
    // Hints fade by mastery at the start of the room.
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [index, roomId],
  );

  // The room intro (its story) shows every time; the other games only the first time.
  const [started, setStarted] = useState(plain || mode === 'practice' || (tutorialSeen && game !== 'escape-room'));
  const [feedback, setFeedback] = useState<Feedback | null>(null);
  const [results, setResults] = useState<RunResult[]>([]);
  const [ended, setEnded] = useState(false);
  const loggedStart = useRef(false);
  const endedRef = useRef(false);
  const resultsRef = useRef<RunResult[]>([]);
  resultsRef.current = results;

  const gameId = mode === 'practice' ? 'practice' : game;

  // Bridge events -> store + UI
  useEffect(() => {
    if (!setup || !started) return;
    const { bridge, sessionId } = setup;

    const room = roomPlan?.room.id;
    if (!loggedStart.current) {
      loggedStart.current = true;
      logSession({ type: 'session-start', game: gameId, mode, sessionId, room });
    }

    const offs = [
      bridge.on('runner:answer', ({ item, option, rtMs, speed }) => {
        const correctOpt = item.options.find((o) => o.correct)!;
        if (mode !== 'practice') {
          const q = index?.question.get(item.cardId);
          if (q) recordAnswer({ q, game: 'lane-runner', sessionId, correct: option.correct, response: option.text, rtMs, speed, misconception: option.label });
        }
        setResults((r) => [
          ...r,
          { cardId: item.cardId, concept: item.concept, conceptName: item.conceptName, prompt: item.stem, correct: option.correct, chosen: option.text, answer: correctOpt.text, explanation: item.explanation },
        ]);
      }),
      bridge.on('slice:result', ({ item, setId, sliced, correct, rtMs }) => {
        const q = index?.question.get(item.cardId);
        const prompt = index?.sortSet.get(setId)?.prompt ?? setId;
        const misconception = correct ? undefined : sliced ? 'sliced a non-example' : 'missed an example';
        if (q) recordAnswer({ q, game: 'fruit-slice', sessionId, correct, response: sliced ? 'sliced' : 'let-fall', rtMs, misconception });
        setResults((r) => [
          ...r,
          {
            cardId: item.cardId,
            concept: item.concept,
            conceptName: item.conceptName,
            prompt: `${prompt}: "${item.text}"`,
            correct,
            chosen: sliced ? 'Sliced it' : 'Let it fall',
            answer: item.match ? 'Slice it' : 'Let it fall',
            explanation: item.why,
          },
        ]);
      }),
      bridge.on('feedback', (fb) => {
        setFeedback(fb);
        logApp('feedback-viewed', { game: gameId, tone: fb.tone });
      }),
      bridge.on('end', ({ reason }) => {
        if (endedRef.current) return;
        endedRef.current = true;
        const rs = resultsRef.current;
        logSession({
          type: 'session-end',
          game: gameId,
          mode,
          sessionId,
          room,
          reason,
          attempted: rs.length,
          correct: rs.filter((r) => r.correct).length,
          durationMs: Date.now() - setup.startedAt,
        });
        setEnded(true);
      }),
    ];
    return () => offs.forEach((off) => off());
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [setup, started]);

  // Leaving mid-run (back button, quit) still closes the session in the log.
  // Deferred a tick so React's dev-mode remount doesn't count as quitting.
  const alive = useRef(false);
  useEffect(() => {
    alive.current = true;
    return () => {
      alive.current = false;
      setTimeout(() => {
        if (alive.current || !setup) return;
        setup.bridge.clear();
        if (!loggedStart.current || endedRef.current) return;
        endedRef.current = true;
        const rs = resultsRef.current;
        useApp.getState().logSession({
          type: 'session-end',
          game: gameId,
          mode,
          sessionId: setup.sessionId,
          room: roomPlan?.room.id,
          reason: 'quit',
          attempted: rs.length,
          correct: rs.filter((r) => r.correct).length,
          durationMs: Date.now() - setup.startedAt,
        });
      }, 0);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const quit = () => navigate(mode === 'practice' ? '/welcome?step=setup' : '/');

  const onRoomAnswer = (r: LockResult) => {
    if (!setup || !roomPlan) return;
    const q = index?.question.get(r.lock.cardId);
    if (q)
      recordAnswer({
        q,
        game: 'escape-room',
        sessionId: setup.sessionId,
        correct: r.correct,
        response: r.response,
        rtMs: r.rtMs,
        hintsUsed: r.hintsUsed,
        confidence: r.confidence,
        misconception: r.misconception,
        solo: r.solo,
        keyIdeas: r.keyIdeas,
        room: roomPlan.room.id,
      });
    const prompt = r.lock.question.type === 'mcq' ? r.lock.question.stem : r.lock.question.prompt;
    setResults((rs) => [
      ...rs,
      {
        cardId: r.lock.cardId,
        concept: r.lock.concept,
        conceptName: r.lock.conceptName,
        prompt,
        correct: r.correct,
        chosen: r.chosenLabel,
        answer: r.answerLabel,
        explanation: r.lock.question.explanation,
        confidence: r.confidence,
      },
    ]);
  };

  if (!setup) {
    return (
      <div className="game-empty page">
        <p>No deck selected yet.</p>
        <button className="btn" onClick={() => navigate('/welcome')}>
          Set up Brain Break
        </button>
      </div>
    );
  }

  const nothing =
    game === 'lane-runner' ? setup.runnerItems.length === 0 : game === 'fruit-slice' ? !setup.slicePlan : !roomPlan || roomPlan.locks.length === 0;
  if (nothing) {
    return (
      <div className="game-empty page stack">
        <h1 className="display">Nothing to play here yet</h1>
        <p className="muted">This deck doesn't have questions for this game.</p>
        <button className="btn" onClick={() => navigate('/')}>
          Back
        </button>
      </div>
    );
  }

  if (ended && mode === 'practice') {
    return (
      <main className={`game-root game-${game}`}>
        <div className="practice-done pop-in panel">
          <h1 className="display">You've got it!</h1>
          <p>
            {plain
              ? 'That\u2019s all there is to it. Wrong answers stop and explain why.'
              : 'That\u2019s the whole idea: every move you make is an answer. Wrong gates stop and explain why.'}
          </p>
          <button className="btn green big" autoFocus onClick={() => navigate('/welcome?step=setup')}>
            Continue
          </button>
        </div>
      </main>
    );
  }

  if (ended && index) {
    return <Results game={game} mode={mode} results={results} index={index} masteryBefore={setup.masteryBefore} roomTitle={roomPlan?.room.title} />;
  }

  return (
    <main className={`game-root game-${game} ${plain ? 'game-plain' : ''} ${settings.reducedMotion ? 'reduce-motion' : ''}`}>
      {started && game === 'escape-room' && roomPlan && index && (
        <EscapeRoom
          plan={roomPlan}
          mastery={masteryNow}
          soloRubric={index.deck.soloRubric}
          onAnswer={onRoomAnswer}
          onLog={(type, detail) => logApp(type, detail)}
          onEscape={() => setup.bridge.emit('end', { reason: 'complete' })}
          onQuit={quit}
          plain={plain}
        />
      )}
      {started && plain && game === 'lane-runner' && <PlainRunner bridge={setup.bridge} items={setup.runnerItems} onQuit={quit} />}
      {started && plain && game === 'fruit-slice' && setup.slicePlan && <PlainSlice bridge={setup.bridge} plan={setup.slicePlan} onQuit={quit} />}
      {started && !plain && game !== 'escape-room' && (
        <PhaserGame
          scene={game === 'lane-runner' ? LaneRunnerScene : FruitSliceScene}
          data={game === 'lane-runner' ? { bridge: setup.bridge, items: setup.runnerItems, practice: mode === 'practice' } : { bridge: setup.bridge, plan: setup.slicePlan }}
          background={game === 'lane-runner' ? '#05060d' : '#3a2414'}
        />
      )}

      {started && !plain && game === 'lane-runner' && <RunnerHud bridge={setup.bridge} practice={mode === 'practice'} walk={settings.walkMode} onQuit={quit} />}
      {started && !plain && game === 'fruit-slice' && <SliceHud bridge={setup.bridge} plan={setup.slicePlan!} onQuit={quit} />}

      {!started && (
        <HowToPlay
          game={game}
          rooms={game === 'escape-room' && index ? { list: index.deck.rooms, current: roomId, pick: mode === 'free' ? setRoomId : undefined } : undefined}
          onStart={() => {
            markTutorial(game);
            setStarted(true);
          }}
          onBack={() => navigate('/')}
        />
      )}

      {feedback && (
        <FeedbackCard
          fb={feedback}
          onContinue={() => {
            setFeedback(null);
            setup.bridge.emit('resume');
          }}
        />
      )}
    </main>
  );
}
