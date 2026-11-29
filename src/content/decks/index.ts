/**
 * Deck registry. Any *.json file dropped in this folder is picked up
 * automatically and validated against the deck schema at load time.
 */
import { parseDeck, type Deck } from '../schema';

export interface DeckLoadResult {
  file: string;
  deck?: Deck;
  errors?: string[];
}

const raw = import.meta.glob<{ default: unknown }>('./*.json', { eager: true });

export const deckResults: DeckLoadResult[] = Object.entries(raw)
  .map(([path, mod]): DeckLoadResult => {
    const file = path.replace('./', '');
    return { file, ...parseDeck(mod.default) };
  })
  // Real decks first, the placeholder sample last.
  .sort((a, b) => Number(!!a.deck?.placeholder) - Number(!!b.deck?.placeholder));

/** Decks that ship with the app. */
export const decks: Deck[] = deckResults.flatMap((r) => (r.deck ? [r.deck] : []));

/**
 * Decks the learner made from their own notes (upload mode) or imported.
 * Kept in the store as raw JSON; parsed lazily and cached per version.
 */
let userSource: () => Record<string, unknown> = () => ({});
const parsed = new WeakMap<object, Deck | null>();

export function setUserDeckSource(fn: () => Record<string, unknown>) {
  userSource = fn;
}

function parseUser(raw: unknown): Deck | null {
  if (!raw || typeof raw !== 'object') return null;
  if (!parsed.has(raw)) {
    const r = parseDeck(raw);
    parsed.set(raw, 'deck' in r ? r.deck : null);
  }
  return parsed.get(raw) ?? null;
}

export function userDecks(): Deck[] {
  return Object.values(userSource()).flatMap((raw) => {
    const d = parseUser(raw);
    return d ? [d] : [];
  });
}

export function allDecks(): Deck[] {
  return [...decks, ...userDecks()];
}

export function getDeck(id: string | null | undefined): Deck | undefined {
  if (!id) return undefined;
  return decks.find((d) => d.id === id) ?? (userSource()[id] ? parseUser(userSource()[id]) ?? undefined : undefined);
}
