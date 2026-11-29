# Upload mode: bring your own AI key

**Decks → Make a deck from your notes.** Paste a lecture's notes or a chapter (or load a `.txt` / `.md` file), pick a provider, paste your API key, and an AI model writes a deck in the same format as the hand-written Module 1 deck: questions for Lane Runner, Fruit Slice, the Escape Room locks and last door, 10 pretest questions, and a held-out Exit Run.

As the proposal planned, upload mode is **not part of the evaluation**. The study uses the hand-written Module 1 deck.

## Providers

| Provider | How it's called | Default model (editable; "Load models" lists the live ones) |
|---|---|---|
| Anthropic (Claude) | Official Anthropic SDK in browser mode, streamed; server-side refusal fallbacks on Claude Opus 5 / Fable 5 | `claude-opus-5` |
| OpenAI | Chat Completions, JSON mode | `gpt-5` |
| Google Gemini | Native `generateContent`, JSON output | `gemini-2.5-pro` |
| Mistral, xAI (Grok), DeepSeek, Groq, OpenRouter, Together, Cohere | OpenAI-compatible Chat Completions | provider's flagship |
| Ollama (on your own computer) | OpenAI-compatible at `http://localhost:11434/v1`, no key. Start Ollama with `OLLAMA_ORIGINS=*` so the browser may connect. | `llama3.1` |
| Anything else OpenAI-compatible | Your base URL | – |

All of these accept requests straight from a browser (CORS). This was checked for every hosted provider, both with preflight requests and with real calls from the app using a deliberately invalid key, which each one rejects with a readable message.

## Privacy

- **No server.** Your notes and key go directly from your browser to the provider you pick. Brain Break never sees either.
- **Keys** stay out of the app's saved state and every data export. By default a key is kept only for the open tab; "Remember my key on this device" keeps it in this browser. **Settings → Forget saved AI keys** (and Delete my data) remove them.
- **Cost** is on your own account: usually a few cents per deck.

## How a deck is made and checked

1. **Prompt.** The model gets the deck format, the rules for each question type (gate-length limits, distractors written from misconceptions, "Slice every…" prompts), how many topics and concepts the notes can support, and the instruction to use only what the notes say, with every passage quoted word for word.
2. **Tidy.** Ids are cleaned up, every question gets the right game tags, Exit Run questions are held out of play, exactly 10 questions are marked for the pretest, and questions pointing at a concept or passage that doesn't exist are dropped.
3. **Validate.** The deck is checked against the same schema as the hand-written deck. If anything fails, the model gets one repair round with the exact errors. Questions that still fail are dropped rather than sinking the deck.
4. **Check every quote.** Each passage is matched against the notes, ignoring case, spacing, curly quotes and dashes, and allowing "…" between pieces. **Questions whose passage isn't in the notes start flagged** and are left out of every game until the learner checks them and un-flags them.
5. **Review.** The review page shows every question with its answer, its wrong answers and their misconception labels, and the passage it came from, marked "Found in your notes" or "Not found word for word". Any question can be flagged out of play at any time from **Decks → Review questions**, and the banner on every page links there.

This follows the proposal: "every question it makes would show the part of your notes it came from, and you could flag any that look wrong."

## Sharing

**Share link** puts the whole deck, gzipped, into the link's `#fragment`. Browsers never send the fragment to a server, so a shared deck still never leaves the two browsers. The friend sees a preview and adds it with one click; their progress is their own. **Download file** / **Import a deck file** do the same with a `.json` file.
