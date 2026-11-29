# Data and export format

Brain Break keeps everything in the learner's browser. Nothing is sent
anywhere. **Settings → Your data** has three exports, all named with the
learner's random id (e.g. `L-7Q2KX9`), so files from one person can be
linked in a study without collecting names or emails.

| Export | What it is | Use it for |
|---|---|---|
| **Every answer (CSV)** | One row per event: every answer, session, hint, retry, reflection, setting change | Item-level analysis, reliability, response times |
| **Summary (CSV)** | One row per learner: the measures from the evaluation plan | Merging participants into one table for the group comparison |
| **JSON** | The raw store: events plus Leitner state | Debugging, re-computing anything |

## Summary CSV (one row per learner)

These columns map onto the evaluation plan in the proposal (practice, learning, help-seeking, calibration).

| Column | Meaning |
|---|---|
| `learnerId` | Random id made on this browser. Not tied to any identity. |
| `condition` | `arcade` (the games) or `plain` (the same questions as plain cards). See "Running the study" below. |
| `deckId`, `exportedAt`, `examDate` | Which deck, when exported, the quiz date they entered |
| `firstDay`, `lastDay` | Day numbers of the first and last day with a game answer |
| `daysActive` | Distinct days with at least one game answer. **The "came back on more days" measure.** |
| `sessionDays` | Distinct days with a completed game in *today's break* (what unlocks the Exit Run) |
| `gamesCompleted` | Completed games (Lane Runner, Fruit Slice, Escape Room), any mode |
| `minutesPlayed` | Time in games, from session start to end, in minutes |
| `answers` | Answers given during play (pretest, practice round and Exit Run excluded) |
| `accuracy`, `accuracyLaneRunner`, `accuracyFruitSlice`, `accuracyEscapeRoom` | Share correct (0–1). Escape Room counts first tries only. |
| `hintsUsed` | Escape Room hints taken |
| `lockRetries` | Escape Room tries after a missed first try |
| `roomsEscaped` | Distinct rooms escaped (of 3) |
| `confidenceRated` | Answers with a confidence rating (Escape Room locks) |
| `accuracyWhenConfident`, `accuracyWhenUnsure` | Accuracy when the learner said Fairly sure/Certain vs Guessing/Unsure. The gap between them is a simple calibration measure. |
| `pretestCorrect`, `pretestTotal` | Diagnostic pretest (10 questions, day 0) |
| `exitCorrect`, `exitTotal`, `exitUnsure` | Exit Run multiple choice (15 held-out questions) |
| `exitSolo1`, `exitSolo2` | Self-scored SOLO level (0–4) on the two written explanations |
| `conceptsMastered`, `conceptsPracticing`, `conceptsNew` | Mastery states at export (3 correct, 2 days, 2 kinds, 1 apply-level) |
| `reflections`, `shares` | Recap reflections written, results grids copied |
| `textScale`, `walkMode`, `reducedMotion` | Access settings in use |

## Event CSV (one row per event)

| Column | Meaning |
|---|---|
| `ts`, `iso`, `day` | Timestamp (ms), ISO time, app day number (includes any demo "Skip a day" offset) |
| `deckId`, `sessionId` | Deck, and the run the event belongs to |
| `condition` | `arcade` or `plain` when the event happened |
| `type` | `answer`, `session-start`, `session-end`, `hint`, `lock-attempt`, `reflection`, `exit-complete`, `share`, `feedback-viewed`, `setting-change`, `day-skip`, `onboarding-complete`, `pretest-complete` |
| `game` | `lane-runner`, `fruit-slice`, `escape-room`, `pretest`, `practice`, `exit-run` |
| `cardId`, `concept`, `kind`, `bloom` | The question, its concept, its kind (`recall`, `scenario`, `slice`, `order`, `explain`) and Bloom level |
| `correct` | For answers: right or wrong. For `session-end`: number correct in the run. |
| `response` | What the learner chose or wrote. Written answers (last door, Exit Run) are stored in full for second scoring. |
| `rtMs` | Time from the question appearing to the answer |
| `hintsUsed` | Hints taken before the first try (Escape Room) |
| `confidence` | 1 Guessing · 2 Unsure · 3 Fairly sure · 4 Certain |
| `speed` | Lane Runner speed at the time of the answer |
| `misconception` | The short label of the mix-up behind a wrong choice |
| `solo`, `keyIdeas` | Written answers: SOLO self-score (0–4) and how many key ideas the learner ticked |
| `room` | Escape Room: which room |
| `attempted`, `durationMs`, `reason`, `mode` | `session-end` only: answers in the run, length, `complete`/`quit`, and `session`/`free`/`practice` |
| `detail` | JSON for app events (e.g. hint level, Exit Run totals, reflection text) |

## Running the study (Arcade vs. Plain)

Both conditions from the evaluation plan are built. **Plain** uses the same deck, schedule, pretest, feedback cards, confidence ratings, hints, written explanations, recap and Exit Run. Only the game layer is gone: review questions are cards, room locks are a sequence of cards (hint 1 shows the notes instead of pointing at an object in a room), and Fruit Slice items become "Is this an example of …? Yes / No". Answers keep the same `game` ids in both conditions (`lane-runner` = review, `escape-room` = new material, `fruit-slice` = mixed practice), so the two groups' logs line up column for column.

- Study links: `https://brain-break-game.vercel.app/welcome?condition=random` (fair coin, assigned once), or `?condition=plain` / `?condition=arcade` to assign from a randomization list.
- The condition is recorded on every event and in the summary row. Changing it later (Settings → Demo tools) is logged as a `setting-change`.

## Notes for the evaluation

- **Primary outcome:** the Exit Run uses only questions that never appear in play or the pretest (the validator enforces this). It doesn't change the schedule or mastery, and it can be taken once.
- **Reliability:** Cronbach's alpha can be computed from the Exit Run rows in the event CSV (`game = exit-run`, `correct` per `cardId`).
- **Inter-rater agreement:** the written answers are in `response`, next to the learner's own SOLO score. A second scorer scores the same text with [SOLO_RUBRIC.md](SOLO_RUBRIC.md), then compare with Cohen's kappa.
- **Demo clock:** `day-skip` events show when a tester used "Skip a day". Filter those learners out of any real spacing analysis.
