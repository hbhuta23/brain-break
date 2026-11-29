# Brain Break

Arcade games where every move is a retrieval-practice question, on a shared
spaced-repetition schedule. Built for CS 6460 (Educational Technology),
Fall 2026.

- **Lane Runner**, a Run 3 homage: run through the gate with the right answer.
  Quick recall (Bloom: Remember).
- **Fruit Slice**, a Fruit Ninja homage: slice examples of one concept and let
  the look-alikes fall. Telling concepts apart (Bloom: Understand).
- **Escape Room**, a classic Flash "escape the room" homage: four walls,
  an inventory and padlocks. Code, scenario and ordering locks, a confidence
  rating before each try, hints that unlock after a miss and fade with
  mastery, and a last door where you explain an idea and score yourself on
  SOLO (Bloom: Apply/Analyze). Three rooms: The Archive, The Arcade, The Workshop.

Each day's break runs warm-up → room → mixed practice, then a **recap** with
what's coming back, confidence vs. accuracy, a reflection question, and a
shareable results grid (squares only, no answers).

After about four sessions (or the day before the quiz) the **Exit Run**
opens: 15 questions that never appear in play, plus two written
explanations scored on SOLO. No timer, no games, one try. Results are
compared with the pretest and broken down by topic.

**Upload mode (bring your own AI key).** Paste your own notes, pick a
provider, paste your key, and an AI model writes a deck for all three games,
the pretest and the Exit Run. See [docs/UPLOAD.md](docs/UPLOAD.md). Decks can be shared as a link (the deck
travels inside the link's `#fragment`, so nothing is uploaded) or as a file.

**Study conditions.** The evaluation compares the games with the same
quizzing as plain cards. Both are built: `/welcome?condition=plain`,
`?condition=arcade` or `?condition=random`. See [docs/DATA.md](docs/DATA.md).

All art and sound is original: procedural canvas/SVG art and synthesized
Web Audio. No accounts. Progress is saved in the browser.

## Run it

```bash
npm install
npm run dev            # http://localhost:5173
npm test               # engine + deck tests
npm run validate-deck  # check every deck in src/content/decks
npm run build          # typecheck + production build to dist/
```

Deploys to Vercel as a static site (`vercel.json` handles client-side routes).

## How it works

```
src/
  content/       deck schema (zod), deck registry, decks/*.json
  engine/        pure TypeScript, unit-tested
    leitner.ts     5-box Leitner schedule (0/1/2/4/7 days), squeezed before the exam date
    scheduler.ts   which cards each game gets (from each question's `games`); misses come back in a *different* game;
                   which questions fill each room's locks
    mastery.ts     criterion-referenced mastery: 3 correct, 2 days, 2 kinds, 1 apply-level
    events.ts      everything recorded for evaluation, plus CSV export
  store/         zustand + localStorage persistence
  games/         Phaser 4 scenes + a typed React<->Phaser bridge
    escapeRoom/    React + SVG point-and-click rooms: layouts (rooms are data), art, locks, hints
  screens/       onboarding, pretest, hub, mastery map, settings, game screen + results, recap, Exit Run
  lib/           summary export (one row per learner), share grids
  upload/        upload mode: AI providers, deck generation + quote checking, deck links, key storage
docs/
  DECK_FORMAT.md   how to write a deck
  TIMELINE.md      revised week-by-week plan
  DATA.md          export format and data dictionary for the evaluation
  SOLO_RUBRIC.md   rubric and scoring anchors for written answers
  exit-run-review.csv   the drafted Exit Run questions, for review
  UPLOAD.md        upload mode: providers, privacy, how a deck is generated and checked
```

**Adding a deck:** the Module 1 deck lives at `src/content/decks/module1.json`. Drop another JSON file there and run
`npm run validate-deck`. See [docs/DECK_FORMAT.md](docs/DECK_FORMAT.md).

**Demo tools:** spacing happens over days, so the top bar has *Skip a day*
and Settings can unlock free play early. That lets testers watch missed
questions come back without waiting.
