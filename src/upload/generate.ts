/**
 * Upload mode: turn a learner's own notes into a Brain Break deck with the
 * model and key they choose.
 *
 * The model writes the deck in the same JSON format as the hand-written
 * Module 1 deck. Then this file does the parts a model can't be trusted
 * with: it cleans up the structure, validates it against the real deck
 * schema (with one repair round), and checks that every quoted passage
 * really appears in the notes. Questions whose passage can't be found are
 * flagged for the learner to review, so nothing invented slips into play.
 */
import { RawDeckSchema, formatDeckErrors, type RawDeck } from '../content/schema';
import { complete, type CallOptions } from './providers';

export const MAX_NOTE_CHARS = 80_000;
export const MIN_NOTE_WORDS = 150;

export interface GenerateInput {
  title: string;
  notes: string;
  call: Omit<CallOptions, 'system' | 'user'>;
  onStage?: (stage: string) => void;
}

export interface GenerateResult {
  deck: RawDeck;
  /** Passage ids that weren't found word for word in the notes. */
  unverified: string[];
  /** Questions dropped because they couldn't be repaired. */
  dropped: number;
}

function wordCount(s: string) {
  return s.trim() ? s.trim().split(/\s+/).length : 0;
}

/** How big a deck the notes can support. */
export function targetSize(notes: string) {
  const w = wordCount(notes);
  return {
    words: w,
    topics: w < 1200 ? 2 : 3,
    conceptsPerTopic: w < 600 ? 2 : w < 2500 ? 3 : 4,
  };
}

export function buildPrompt(title: string, notes: string) {
  const t = targetSize(notes);
  const system = `You write study decks for Brain Break, a set of retrieval-practice games. You turn a student's notes into questions. Use ONLY what the notes say: never add facts from outside them. Every question cites a passage, and every passage must be copied word for word from the notes.

Reply with one JSON object and nothing else, in exactly this shape:

{
  "title": string,
  "topics": [ { "id": "kebab-id", "title": string, "concepts": [ { "id": "kebab-id", "name": string } ] } ],
  "passages": [ { "id": "p-kebab-id", "lesson": topic title, "section": short heading, "text": EXACT quote from the notes, 1-3 sentences } ],
  "questions": [ ... ]
}

Question types (every question has "id", "concept", "type", "bloom", "games", "passage", "prompt", "explanation"):
- "recall": a fact. bloom "Remember". games ["lane-runner","code-lock"]. "answer" and 2 "distractors". Prompt at most 170 characters; answer and distractors at most 80 characters each.
- "scenario": a new situation; which idea does it show / what should happen? bloom "Apply". games ["scenario-lock"]. "answer" and 3 "distractors".
- "sort": a Fruit Slice wave. bloom "Understand". games ["fruit-slice"]. Prompt starts "Slice every ". "items": 5-6 objects { "text" (max 90 chars), "match": true/false, "why" }, at least 2 true and 2 false. The false ones are examples of a look-alike concept.
- "order": steps of a process from the notes, in the correct order. bloom "Understand". games ["ordering-lock"]. "steps": 3-6 strings. Only if the notes describe a real sequence.
- "explain": "In two or three sentences, explain…". bloom "Analyze". games ["final-door"]. "modelAnswer" and 3-4 "keyIdeas".
Each distractor is { "text", "misconception": a short label for the mistaken idea, "feedback": one sentence on why it's wrong }. Write distractors from real misconceptions a student might hold, not silly options. "explanation" is one or two sentences on why the answer is right.

Make ${t.topics} topics with about ${t.conceptsPerTopic} concepts each. For EACH concept: 2 recall and 1 scenario. For EACH topic: 1 sort, 1 explain, and 1 order if the notes have a sequence.
Mark exactly 10 recall or scenario questions with "pretest": true.
Then write a held-out final test: 6 more recall/scenario questions and 1 more explain, each with games ["exit-run"] ONLY, on new situations not used elsewhere.
Ids: lowercase letters, digits and dashes. Keep the whole reply under 25,000 words.`;
  const user = `Deck title: ${title || 'My notes'}\n\nNOTES:\n"""\n${notes}\n"""`;
  return { system, user };
}

/** Pull the JSON object out of a reply that may be wrapped in a code fence or prose. */
export function extractJson(text: string): unknown {
  const fenced = text.match(/```(?:json)?\s*([\s\S]*?)```/);
  const body = fenced ? fenced[1] : text;
  const start = body.indexOf('{');
  const end = body.lastIndexOf('}');
  if (start < 0 || end <= start) throw new Error('The model didn’t return a deck (no JSON found).');
  try {
    return JSON.parse(body.slice(start, end + 1));
  } catch {
    throw new Error('The model’s reply wasn’t valid JSON. Try again, or try another model.');
  }
}

const slug = (s: string) =>
  String(s ?? '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 40) || 'x';

/** Normalize text for "is this quote really in the notes?" */
export function norm(s: string): string {
  return s
    .toLowerCase()
    .replace(/[‘’`´]/g, "'")
    .replace(/[“”]/g, '"')
    .replace(/[–—]/g, '-')
    .replace(/\s+/g, ' ')
    .trim();
}

/** A quote is verified if it (or every piece around an ellipsis) appears in the notes. */
export function quoteInNotes(quote: string, notes: string): boolean {
  const n = norm(notes);
  const pieces = norm(quote)
    .split(/\.\.\.|…/)
    .map((p) => p.trim().replace(/^["']|["']$/g, ''))
    .filter((p) => p.length > 8);
  return pieces.length > 0 && pieces.every((p) => n.includes(p));
}

const GAMES: Record<string, string[]> = {
  recall: ['lane-runner', 'code-lock'],
  scenario: ['scenario-lock'],
  sort: ['fruit-slice'],
  order: ['ordering-lock'],
  explain: ['final-door'],
};
const BLOOM: Record<string, string> = { recall: 'Remember', scenario: 'Apply', sort: 'Understand', order: 'Understand', explain: 'Analyze' };

/**
 * Make a model's draft fit the deck format: ids, games tags, concepts that
 * exist, passages that exist, exactly 10 pretest questions, rooms.
 */
export function tidy(draft: unknown, title: string, deckId: string): Record<string, unknown> {
  const d = (draft ?? {}) as Record<string, any>; // eslint-disable-line @typescript-eslint/no-explicit-any
  const usedIds = new Set<string>();
  const uniq = (raw: string, prefix: string) => {
    let id = slug(raw);
    if (!/^[a-z0-9]/.test(id)) id = `${prefix}-${id}`;
    let k = id;
    for (let i = 2; usedIds.has(k); i++) k = `${id}-${i}`;
    usedIds.add(k);
    return k;
  };

  // Topics and concepts.
  const topicMap = new Map<string, string>();
  const conceptMap = new Map<string, string>();
  const topics = (Array.isArray(d.topics) ? d.topics : []).map((t: any, i: number) => {
    const id = uniq(t?.id ?? t?.title ?? `topic-${i + 1}`, 'topic');
    topicMap.set(String(t?.id ?? ''), id);
    const concepts = (Array.isArray(t?.concepts) ? t.concepts : []).map((c: any) => {
      const raw = typeof c === 'string' ? c : c?.id ?? c?.name;
      const cid = uniq(raw, 'c');
      conceptMap.set(String(raw ?? ''), cid);
      return { id: cid, name: String((typeof c === 'string' ? c : c?.name) ?? cid).slice(0, 80) };
    });
    return { id, title: String(t?.title ?? `Topic ${i + 1}`), concepts };
  });

  // Passages.
  const passageMap = new Map<string, string>();
  const passages = (Array.isArray(d.passages) ? d.passages : [])
    .filter((p: any) => typeof p?.text === 'string' && p.text.trim())
    .map((p: any) => {
      const id = uniq(p.id ?? 'p', 'p');
      passageMap.set(String(p.id ?? ''), id);
      return { id, source: 'Your notes', lesson: String(p.lesson || title || 'Notes'), section: String(p.section || 'Notes'), text: String(p.text).trim() };
    });

  // Questions: keep the ones that point at a real concept and passage.
  let pretest = 0;
  const questions = (Array.isArray(d.questions) ? d.questions : []).flatMap((q: any) => {
    const type = q?.type;
    if (!GAMES[type]) return [];
    const concept = conceptMap.get(String(q.concept ?? ''));
    const passage = passageMap.get(String(q.passage ?? ''));
    if (!concept || !passage) return [];
    const exit = Array.isArray(q.games) && q.games.includes('exit-run') && type !== 'sort' && type !== 'order';
    const isMc = type === 'recall' || type === 'scenario';
    const wantPre = !exit && isMc && q.pretest === true && pretest < 10;
    if (wantPre) pretest++;
    const out: Record<string, unknown> = {
      id: uniq(q.id ?? `${type}`, 'q'),
      concept,
      type,
      bloom: typeof q.bloom === 'string' ? q.bloom : BLOOM[type],
      games: exit ? ['exit-run'] : GAMES[type],
      pretest: wantPre,
      passage,
      prompt: String(q.prompt ?? '').trim(),
      explanation: String(q.explanation ?? q.why ?? '').trim() || 'See the passage from your notes.',
    };
    if (isMc) {
      out.answer = String(q.answer ?? '').trim();
      out.distractors = (Array.isArray(q.distractors) ? q.distractors : []).map((x: any) =>
        typeof x === 'string'
          ? { text: x, misconception: 'Mix-up', feedback: 'That doesn’t match what your notes say.' }
          : { text: String(x?.text ?? ''), misconception: String(x?.misconception || 'Mix-up'), feedback: String(x?.feedback || 'That doesn’t match what your notes say.') },
      );
    }
    if (type === 'sort') out.items = (Array.isArray(q.items) ? q.items : []).map((it: any) => ({ text: String(it?.text ?? '').slice(0, 90), match: !!it?.match, why: String(it?.why || 'See the passage.') }));
    if (type === 'order') out.steps = (Array.isArray(q.steps) ? q.steps : []).map(String);
    if (type === 'explain') {
      out.modelAnswer = String(q.modelAnswer ?? '');
      out.keyIdeas = (Array.isArray(q.keyIdeas) ? q.keyIdeas : []).map(String);
    }
    return [out];
  });
  // Top up the pretest to 10 if the model marked too few.
  for (const q of questions) {
    if (pretest >= 10) break;
    if (!q.pretest && (q.type === 'recall' || q.type === 'scenario') && !(q.games as string[]).includes('exit-run')) {
      q.pretest = true;
      pretest++;
    }
  }

  // Drop concepts nothing points at, then empty topics.
  const usedConcepts = new Set(questions.map((q: any) => q.concept));
  const keptTopics = topics
    .map((t: any) => ({ ...t, concepts: t.concepts.filter((c: any) => usedConcepts.has(c.id)) }))
    .filter((t: any) => t.concepts.length);

  return {
    id: deckId,
    title: title || String(d.title || 'My deck'),
    version: '1',
    source: 'Made from your notes with AI. Every question shows the passage it came from.',
    generated: true,
    soloRubric: [
      { level: 'prestructural', score: 0, description: 'Misses the point or restates the question' },
      { level: 'unistructural', score: 1, description: 'Gets one key idea right' },
      { level: 'multistructural', score: 2, description: 'Lists several key ideas without connecting them' },
      { level: 'relational', score: 3, description: 'Connects the key ideas into a coherent explanation' },
      { level: 'extended-abstract', score: 4, description: 'Connects the ideas and extends them to a new situation or principle' },
    ],
    topics: keptTopics,
    passages,
    questions,
  };
}

/** Drop the questions a validation error points at, so one bad question doesn't sink the deck. */
function dropBroken(deck: Record<string, any>, issues: { path: PropertyKey[] }[]): number {
  const bad = new Set(issues.filter((i) => i.path[0] === 'questions' && typeof i.path[1] === 'number').map((i) => i.path[1] as number));
  deck.questions = deck.questions.filter((_: unknown, i: number) => !bad.has(i));
  return bad.size;
}

export async function generateDeck({ title, notes, call, onStage }: GenerateInput): Promise<GenerateResult> {
  const words = wordCount(notes);
  if (words < MIN_NOTE_WORDS) throw new Error(`That's only ${words} words. Paste at least ${MIN_NOTE_WORDS} words of notes so there's enough to ask about.`);
  if (notes.length > MAX_NOTE_CHARS) throw new Error(`Those notes are ${Math.round(notes.length / 1000)}k characters; the limit is ${MAX_NOTE_CHARS / 1000}k. Split them into two decks (one per lecture or chapter works well).`);

  const deckId = `my-${slug(title || 'deck').slice(0, 24)}-${Date.now().toString(36)}`;
  const { system, user } = buildPrompt(title, notes);

  onStage?.('Writing questions from your notes…');
  let draft = extractJson(await complete({ ...call, system, user }));
  let deck = tidy(draft, title, deckId);
  let parsed = RawDeckSchema.safeParse(deck);

  // One repair round: show the model exactly what's wrong.
  if (!parsed.success) {
    onStage?.('Fixing a few problems…');
    const errs = formatDeckErrors(parsed.error).slice(0, 40).join('\n');
    try {
      const fixed = await complete({
        ...call,
        system,
        user: `${user}\n\nYou already wrote this deck:\n${JSON.stringify(draft)}\n\nIt has these problems:\n${errs}\n\nReply with the whole corrected JSON object.`,
      });
      draft = extractJson(fixed);
      deck = tidy(draft, title, deckId);
      parsed = RawDeckSchema.safeParse(deck);
    } catch {
      // Fall through and salvage what we have.
    }
  }

  let dropped = 0;
  for (let i = 0; i < 3 && !parsed.success; i++) {
    dropped += dropBroken(deck as Record<string, any>, parsed.error.issues);
    deck = tidy(deck, title, deckId);
    parsed = RawDeckSchema.safeParse(deck);
  }
  if (!parsed.success) throw new Error(`The model's deck didn't fit the format:\n${formatDeckErrors(parsed.error).slice(0, 5).join('\n')}`);

  onStage?.('Checking every quote against your notes…');
  const result = parsed.data;
  const unverified = result.passages.filter((p) => !quoteInNotes(p.text, notes)).map((p) => p.id);
  const unv = new Set(unverified);
  // Questions citing a passage that isn't in the notes start flagged; the learner can un-flag them after checking.
  for (const q of result.questions) if (unv.has(q.passage)) q.flagged = true;
  result.unverified = unverified;

  const playable = result.questions.filter((q) => !q.flagged && !q.games.includes('exit-run'));
  if (playable.length < 6) throw new Error('Too few usable questions came back. Try more detailed notes, or a stronger model.');
  return { deck: result, unverified, dropped };
}
