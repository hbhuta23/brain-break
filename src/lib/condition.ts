/**
 * Study conditions from the evaluation plan. "arcade" is the full app;
 * "plain" is the same deck, schedule, feedback, hints, recap and Exit Run
 * with every question as a plain card. A study link assigns it:
 * /welcome?condition=plain, ?condition=arcade, or ?condition=random.
 */
import { useApp, type Condition } from '../store/useApp';

const NAMES: Record<Condition, Record<string, string>> = {
  arcade: { 'lane-runner': 'Lane Runner', 'escape-room': 'Escape Room', 'fruit-slice': 'Fruit Slice', 'exit-run': 'Exit Run' },
  plain: { 'lane-runner': 'Review', 'escape-room': 'New material', 'fruit-slice': 'Mixed practice', 'exit-run': 'Exit Run' },
};

export function gameName(game: string, condition: Condition): string {
  return NAMES[condition][game] ?? game;
}

export function useCondition(): Condition {
  return useApp((s) => s.condition);
}

/** Read ?condition= from a study link. Random assignment is a fair coin, made once. */
export function conditionFromLink(value: string | null): Condition | null {
  if (value === 'plain' || value === 'arcade') return value;
  if (value === 'random') return Math.random() < 0.5 ? 'plain' : 'arcade';
  return null;
}
