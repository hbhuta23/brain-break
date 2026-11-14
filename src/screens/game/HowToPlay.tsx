import { EscapeRoomThumb, FruitSliceThumb, LaneRunnerThumb } from '../../components/Thumbs';
import type { Room } from '../../content/schema';
import { LAYOUTS } from '../../games/escapeRoom/layout';

interface RoomChoice {
  list: Room[];
  current: string | null;
  /** Free play only: let the learner choose the room. */
  pick?: (id: string) => void;
}

const TITLES = { 'lane-runner': 'Lane Runner', 'fruit-slice': 'Fruit Slice', 'escape-room': 'Escape Room' } as const;

/** First-time instructions. Not everyone grew up playing these games. */
export function HowToPlay({
  game,
  rooms,
  onStart,
  onBack,
}: {
  game: 'lane-runner' | 'fruit-slice' | 'escape-room';
  rooms?: RoomChoice;
  onStart: () => void;
  onBack: () => void;
}) {
  const room = rooms?.list.find((r) => r.id === rooms.current);
  return (
    <div className="howto page">
      <div className="panel howto-card pop-in">
        <div className="howto-art">{game === 'lane-runner' ? <LaneRunnerThumb /> : game === 'fruit-slice' ? <FruitSliceThumb /> : <EscapeRoomThumb />}</div>
        <div className="howto-body stack">
          <span className="sticker">{game === 'escape-room' ? 'New room' : 'How to play'}</span>
          <h1 className="display">{game === 'escape-room' && room ? room.title : TITLES[game]}</h1>
          {game === 'lane-runner' && (
            <ol className="howto-steps">
              <li>A question appears at the top. Three gates come down the tunnel, one per lane.</li>
              <li>
                Switch lanes with <span className="kbd">←</span> <span className="kbd">→</span>, the number keys, a swipe, or by tapping an
                answer.
              </li>
              <li>Run through the right gate. Get a streak and the tunnel speeds up. Miss and it slows down and explains why.</li>
            </ol>
          )}
          {game === 'fruit-slice' && (
            <ol className="howto-steps">
              <li>The sign at the top names one concept.</li>
              <li>Fruit fly up carrying examples. Swipe through the ones that are examples of that concept.</li>
              <li>
                Let the others fall: they're examples of look-alike concepts. Slicing one costs a strike, and the game stops to show the
                difference.
              </li>
              <li>
                No mouse? Press the <span className="kbd">number</span> on a fruit's tag to slice it.
              </li>
            </ol>
          )}
          {game === 'escape-room' && room && (
            <>
              <p className="howto-story">{LAYOUTS[room.theme].intro}</p>
              <ol className="howto-steps">
                <li>
                  Look around with the arrows (or <span className="kbd">←</span> <span className="kbd">→</span>). Click anything that looks
                  interesting. <span className="kbd">Tab</span> and <span className="kbd">Enter</span> work too.
                </li>
                <li>Every lock is a question: a fact, a scenario, or steps to put in order. Say how sure you are before you try it.</li>
                <li>Miss and the lock tells you why, then you try again. Hints unlock after a miss or if you're stuck, and fade as you master a concept.</li>
                <li>Notes are hidden around the room. They come into focus after you've tried their lock: recall first, then check.</li>
                <li>The last door asks you to explain one idea in your own words.</li>
              </ol>
              {rooms?.pick && rooms.list.length > 1 && (
                <div className="stack" style={{ gap: '0.4rem' }}>
                  <span className="er-kicker">Pick a room</span>
                  <div className="er-rooms">
                    {rooms.list.map((r) => (
                      <button key={r.id} className={`er-room-pick ${r.id === room.id ? 'on' : ''}`} aria-pressed={r.id === room.id} onClick={() => rooms.pick!(r.id)}>
                        {r.title}
                      </button>
                    ))}
                  </div>
                </div>
              )}
            </>
          )}
          <div className="row">
            <button className="btn green big" autoFocus onClick={onStart}>
              {game === 'escape-room' ? 'Enter the room' : "Let's go"}
            </button>
            <button className="linkish" onClick={onBack}>
              Back
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
