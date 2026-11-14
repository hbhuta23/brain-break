import { describe, expect, it } from 'vitest';
import fixture from './__fixtures__/deck.json';
import { RawDeckSchema, normalizeDeck } from '../content/schema';
import { indexDeck } from '../content/deckIndex';
import { review } from './leitner';
import { nextRoom, pickRoomPlan, pickSlicePlan, roomConcepts, type ScheduleContext } from './scheduler';
import { bestSentence, hintsAllowed, optionsToRemove, placedCount } from '../games/escapeRoom/hints';
import type { ConceptMastery } from './mastery';

const deck = normalizeDeck(RawDeckSchema.parse(fixture));
const index = indexDeck(deck);
const T = 20_000;
const NOW = 1_800_000_000_000;
const ctx = (over: Partial<ScheduleContext> = {}): ScheduleContext => ({ index, cards: {}, conceptMiss: {}, today: T, nowTs: NOW, rng: () => 0.42, ...over });

describe('rooms', () => {
  it('defaults to one room per topic when the deck lists none', () => {
    expect(deck.rooms.map((r) => r.topics)).toEqual([['t1'], ['t2']]);
    expect(deck.rooms[0].theme).toBe('archive');
  });

  it('rejects a room with an unknown topic, or a topic left out of every room', () => {
    const bad = RawDeckSchema.safeParse({ ...fixture, rooms: [{ id: 'r1', title: 'R', topics: ['t1', 'nope'] }] });
    expect(bad.success).toBe(false);
    const msgs = bad.success ? [] : bad.error.issues.map((i) => i.message);
    expect(msgs.some((m) => m.includes('unknown topic "nope"'))).toBe(true);
    expect(msgs.some((m) => m.includes('"t2" isn\'t in any room'))).toBe(true);
  });

  it('fills locks only with questions from the room\'s topics', () => {
    const plan = pickRoomPlan(ctx(), deck.rooms[1]);
    const concepts = roomConcepts(index, deck.rooms[1]);
    expect(plan.locks.every((l) => concepts.has(l.concept))).toBe(true);
    expect(plan.locks.map((l) => l.slot)).toEqual(['order', 'door']);
  });

  it('gives each slot the right kind of question and never repeats one', () => {
    const plan = pickRoomPlan(ctx(), deck.rooms[0]);
    const code = plan.locks.find((l) => l.slot === 'code')!;
    expect(code.question.type).toBe('mcq');
    expect(code.question.games).toContain('code-lock');
    expect(plan.locks.find((l) => l.slot === 'scenario-a')?.cardId).toBe('scen-1');
    expect(new Set(plan.locks.map((l) => l.cardId)).size).toBe(plan.locks.length);
    expect(code.options?.filter((o) => o.correct)).toHaveLength(1);
  });

  it('shuffles ordering locks so they never start solved', () => {
    for (let i = 0; i < 20; i++) {
      const plan = pickRoomPlan(ctx({ rng: () => 0 }), deck.rooms[1]);
      const lock = plan.locks.find((l) => l.slot === 'order')!;
      expect(lock.shuffled).not.toEqual(lock.question.type === 'order' ? lock.question.steps : []);
    }
  });

  it('picks the first unescaped room, then the most urgent one', () => {
    expect(nextRoom(ctx(), new Set())?.id).toBe('t1');
    expect(nextRoom(ctx(), new Set(['t1']))?.id).toBe('t2');
    // Everything in t1 reviewed and not due; t2 untouched -> t2 is more urgent.
    const cards = Object.fromEntries(
      deck.questions
        .filter((q) => roomConcepts(index, deck.rooms[0]).has(q.concept))
        .map((q) => [q.id, { ...review(undefined, { correct: true, today: T - 1, nowTs: 0, game: 'escape-room' }), due: T + 5 }]),
    );
    expect(nextRoom(ctx({ cards }), new Set(['t1', 't2']))?.id).toBe('t2');
  });

  it('boosts Fruit Slice sets from the room just played', () => {
    const plan = pickSlicePlan(ctx(), 1, new Set(['gamma']));
    expect(plan?.waves[0].setId).toBe('sort-gamma');
  });
});

describe('escape room hints', () => {
  const m = (state: ConceptMastery['state'], progress: number) => ({ state, progress }) as ConceptMastery;

  it('fade as a concept nears mastery', () => {
    expect(hintsAllowed(undefined)).toBe(3);
    expect(hintsAllowed(m('practicing', 0.3))).toBe(3);
    expect(hintsAllowed(m('practicing', 0.6))).toBe(2);
    expect(hintsAllowed(m('practicing', 0.8))).toBe(1);
    expect(hintsAllowed(m('mastered', 1))).toBe(0);
  });

  it('removes wrong choices until one wrong choice is left', () => {
    const opts = [{ text: 'A', correct: true }, { text: 'B', correct: false }, { text: 'C', correct: false }, { text: 'D', correct: false }];
    expect(optionsToRemove(opts, new Set())).toHaveLength(2);
    expect(optionsToRemove(opts, new Set(['B']))).toEqual(['C']);
    expect(optionsToRemove(opts, new Set(['B', 'C']))).toEqual([]);
  });

  it('finds the sentence in the notes that matches the answer', () => {
    const passage = 'Memory decays fast. The spacing effect says spread out study sessions. Chunking groups items.';
    expect(bestSentence(passage, 'The spacing effect')).toBe(1);
  });

  it('counts steps in place', () => {
    expect(placedCount(['a', 'c', 'b'], ['a', 'b', 'c'])).toBe(1);
  });
});
