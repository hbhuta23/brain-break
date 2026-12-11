import { useEffect, useMemo, useRef, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router';
import { allDecks, decks as builtIn, getDeck } from '../content/decks';
import { parseDeck, type Deck } from '../content/schema';
import { deckLink, decodeDeck } from '../upload/deckLink';
import { MAX_NOTE_CHARS, MIN_NOTE_WORDS, generateDeck } from '../upload/generate';
import { loadKey, storeKey } from '../upload/keys';
import { PROVIDERS, ProviderError, getProvider, listModels } from '../upload/providers';
import { useApp } from '../store/useApp';
import './decks.css';

function download(name: string, text: string) {
  const url = URL.createObjectURL(new Blob([text], { type: 'application/json' }));
  const a = document.createElement('a');
  a.href = url;
  a.download = name;
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

function counts(d: Deck) {
  const play = d.questions.filter((q) => !q.games.includes('exit-run'));
  const sets = new Set(play.filter((q) => q.type === 'slice').map((q) => (q.type === 'slice' ? q.set : '')));
  return { questions: play.filter((q) => q.type !== 'slice').length + sets.size, concepts: d.concepts.length, topics: d.topics.length };
}

/** Every deck: the built-in one, decks made from notes, and imported ones. */
export function Decks() {
  const navigate = useNavigate();
  const deckId = useApp((s) => s.deckId);
  const userDecks = useApp((s) => s.userDecks);
  const setDeck = useApp((s) => s.setDeck);
  const deleteUserDeck = useApp((s) => s.deleteUserDeck);
  const saveUserDeck = useApp((s) => s.saveUserDeck);
  const [status, setStatus] = useState<Record<string, string>>({});
  const [confirm, setConfirm] = useState<string | null>(null);
  const [importError, setImportError] = useState<string | null>(null);
  const file = useRef<HTMLInputElement>(null);
  const list = useMemo(() => allDecks(), [userDecks]); // eslint-disable-line react-hooks/exhaustive-deps

  const use = (id: string) => {
    setDeck(id);
    navigate(useApp.getState().progress[id]?.pretest ? '/' : '/pretest');
  };

  const importFile = async (f: File) => {
    setImportError(null);
    try {
      const raw = JSON.parse(await f.text());
      const r = parseDeck(raw);
      if ('errors' in r) return setImportError(`That file isn't a valid deck:\n${r.errors.slice(0, 5).join('\n')}`);
      if (builtIn.some((d) => d.id === r.deck.id)) return setImportError('That deck is already built in.');
      saveUserDeck(raw);
      setStatus((s) => ({ ...s, [r.deck.id]: 'Imported.' }));
    } catch {
      setImportError('Couldn’t read that file. It should be a deck .json file.');
    }
  };

  return (
    <div className="page decks stack">
      <div className="row">
        <h1 className="display decks-title">Decks</h1>
        <span className="spacer" />
        <button className="btn ghost small" onClick={() => file.current?.click()}>
          Import a deck file
        </button>
        <input ref={file} type="file" accept=".json,application/json" hidden onChange={(e) => e.target.files?.[0] && importFile(e.target.files[0])} />
        <Link to="/decks/new" className="btn green">
          + Make a deck from your notes
        </Link>
      </div>
      <p className="muted">
        Every game and the schedule work with any deck. Progress is kept separately for each one.
      </p>
      {importError && (
        <p className="decks-error" role="alert">
          {importError}
        </p>
      )}

      <div className="deck-list">
        {list.map((d) => {
          const c = counts(d);
          const mine = !!userDecks[d.id];
          const raw = userDecks[d.id] as { questions?: { flagged?: boolean }[] } | undefined;
          const flagged = raw?.questions?.filter((q) => q.flagged).length ?? 0;
          return (
            <article key={d.id} className={`panel deck-card ${d.id === deckId ? 'current' : ''}`}>
              <div className="row">
                <h2 className="deck-name">{d.title}</h2>
                <span className="spacer" />
                {d.id === deckId && <span className="chip green">In use</span>}
                <span className="chip">{d.generated ? 'Made with AI' : mine ? 'Imported' : 'Built in'}</span>
              </div>
              {d.description && <p className="muted deck-desc">{d.description}</p>}
              <p className="deck-meta">
                {c.questions} questions · {c.concepts} concepts · {c.topics} topics
                {flagged ? ` · ${flagged} flagged (left out)` : ''}
              </p>
              <div className="row">
                {d.id !== deckId && (
                  <button className="btn small" onClick={() => use(d.id)}>
                    Use this deck
                  </button>
                )}
                {mine && (
                  <Link className="btn small ghost" to={`/decks/${encodeURIComponent(d.id)}`}>
                    Review questions
                  </Link>
                )}
                <button
                  className="btn small ghost"
                  onClick={async () => {
                    const raw = userDecks[d.id];
                    if (!raw) {
                      await navigator.clipboard?.writeText(location.origin).catch(() => undefined);
                      return setStatus((s) => ({ ...s, [d.id]: 'This deck is built in: anyone at the site link already has it. Link copied.' }));
                    }
                    const link = await deckLink(raw);
                    const ok = await navigator.clipboard?.writeText(link).then(() => true).catch(() => false);
                    setStatus((s) => ({ ...s, [d.id]: ok ? `Link copied (${Math.round(link.length / 1000)}k characters). The deck travels inside the link; nothing is uploaded.` : 'Couldn’t copy. Use "Download file" instead.' }));
                  }}
                >
                  Share link
                </button>
                {mine && (
                  <button className="btn small ghost" onClick={() => download(`${d.id}.json`, JSON.stringify(userDecks[d.id], null, 2))}>
                    Download file
                  </button>
                )}
                {mine &&
                  (confirm === d.id ? (
                    <>
                      <span className="muted">Delete the deck and its progress?</span>
                      <button
                        className="btn small red"
                        onClick={() => {
                          deleteUserDeck(d.id);
                          setConfirm(null);
                        }}
                      >
                        Delete
                      </button>
                      <button className="linkish" onClick={() => setConfirm(null)}>
                        Cancel
                      </button>
                    </>
                  ) : (
                    <button className="linkish" onClick={() => setConfirm(d.id)}>
                      Delete
                    </button>
                  ))}
              </div>
              {status[d.id] && (
                <p className="muted deck-status" role="status">
                  {status[d.id]}
                </p>
              )}
            </article>
          );
        })}
      </div>
    </div>
  );
}

// ---------------------------------------------------------------- make a deck

/**
 * The deck builder: notes in, deck out. Used on the Decks page and inline in
 * onboarding ("Studying something else?").
 */
export function DeckBuilder({ onCreated }: { onCreated: (deckId: string) => void }) {
  const saveUserDeck = useApp((s) => s.saveUserDeck);
  const [title, setTitle] = useState('');
  const [notes, setNotes] = useState('');
  const [providerId, setProviderId] = useState(() => {
    try {
      return localStorage.getItem('brain-break-provider') ?? 'anthropic';
    } catch {
      return 'anthropic';
    }
  });
  const provider = getProvider(providerId);
  const [key, setKey] = useState(() => loadKey(providerId).key);
  const [remember, setRemember] = useState(() => loadKey(providerId).remembered);
  const [showKey, setShowKey] = useState(false);
  const [model, setModel] = useState(provider.defaultModel);
  const [baseUrl, setBaseUrl] = useState(provider.baseUrl ?? '');
  const [models, setModels] = useState<string[]>([]);
  const [busy, setBusy] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const abort = useRef<AbortController | null>(null);
  const words = notes.trim() ? notes.trim().split(/\s+/).length : 0;

  useEffect(() => () => abort.current?.abort(), []);

  const pickProvider = (id: string) => {
    const p = getProvider(id);
    setProviderId(id);
    const k = loadKey(id);
    setKey(k.key);
    setRemember(k.remembered);
    setModel(p.defaultModel);
    setBaseUrl(p.baseUrl ?? '');
    setModels([]);
    setError(null);
    try {
      localStorage.setItem('brain-break-provider', id);
    } catch {
      /* private mode */
    }
  };

  const call = (signal?: AbortSignal) => ({ provider, apiKey: key.trim(), model: model.trim(), baseUrl: provider.customUrl ? baseUrl.trim() : undefined, signal });

  const loadModels = async () => {
    setError(null);
    setBusy('Loading models…');
    try {
      const ms = await listModels(call());
      setModels(ms);
      if (ms.length && !ms.includes(model)) setModel(ms[0]);
    } catch (e) {
      setError(e instanceof ProviderError ? e.message : `Couldn't load models: ${(e as Error).message}`);
    } finally {
      setBusy(null);
    }
  };

  const go = async () => {
    setError(null);
    if (!provider.noKey && !key.trim()) return setError('Paste your API key first.');
    if (!model.trim()) return setError('Pick a model ("Load models" lists them).');
    storeKey(providerId, key.trim(), remember);
    const ctrl = new AbortController();
    abort.current = ctrl;
    setBusy('Starting…');
    try {
      const { deck } = await generateDeck({ title: title.trim(), notes, call: call(ctrl.signal), onStage: setBusy });
      saveUserDeck(deck as unknown as { id: string } & Record<string, unknown>);
      onCreated(deck.id);
    } catch (e) {
      if ((e as Error).name === 'AbortError' || ctrl.signal.aborted) setError('Stopped.');
      else setError((e as Error).message);
    } finally {
      setBusy(null);
      abort.current = null;
    }
  };

  return (
    <div className="decks stack deck-builder">
      <section className="panel stack">
        <label className="field">
          <span className="field-k">Deck name</span>
          <input className="field-input" value={title} onChange={(e) => setTitle(e.target.value)} placeholder="e.g. Biology 101: Cell respiration" maxLength={80} />
        </label>
        <label className="field">
          <span className="field-k">Your notes</span>
          <textarea className="field-input notes-input" rows={12} value={notes} onChange={(e) => setNotes(e.target.value)} placeholder="Paste your notes here (plain text)." />
        </label>
        <div className="row">
          <span className={`muted ${notes.length > MAX_NOTE_CHARS ? 'warn' : ''}`}>
            {words} words{words < MIN_NOTE_WORDS ? ` · at least ${MIN_NOTE_WORDS}` : ''}
            {notes.length > MAX_NOTE_CHARS ? ` · over the ${MAX_NOTE_CHARS / 1000}k-character limit: split it into two decks` : ''}
          </span>
          <span className="spacer" />
          <label className="btn small ghost">
            Load a .txt or .md file
            <input
              type="file"
              accept=".txt,.md,.markdown,text/plain,text/markdown"
              hidden
              onChange={async (e) => {
                const f = e.target.files?.[0];
                if (!f) return;
                setNotes(await f.text());
                if (!title) setTitle(f.name.replace(/\.[^.]+$/, ''));
              }}
            />
          </label>
        </div>
      </section>

      <section className="panel stack">
        <h2 className="display decks-h">Your AI provider</h2>
        <div className="grid2">
          <label className="field">
            <span className="field-k">Provider</span>
            <select className="field-input" value={providerId} onChange={(e) => pickProvider(e.target.value)}>
              {PROVIDERS.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.name}
                </option>
              ))}
            </select>
          </label>
          <label className="field">
            <span className="field-k">
              API key{' '}
              {provider.keyUrl && (
                <a href={provider.keyUrl} target="_blank" rel="noreferrer">
                  get one
                </a>
              )}
            </span>
            <span className="row key-row">
              <input
                className="field-input"
                type={showKey ? 'text' : 'password'}
                value={key}
                onChange={(e) => setKey(e.target.value)}
                placeholder={provider.keyHint}
                autoComplete="off"
                spellCheck={false}
                disabled={provider.noKey}
              />
              <button className="btn small ghost" type="button" onClick={() => setShowKey((v) => !v)} aria-pressed={showKey}>
                {showKey ? 'Hide' : 'Show'}
              </button>
            </span>
          </label>
          {provider.customUrl && (
            <label className="field">
              <span className="field-k">Server address (OpenAI-compatible)</span>
              <input className="field-input" value={baseUrl} onChange={(e) => setBaseUrl(e.target.value)} placeholder="https://…/v1" />
            </label>
          )}
          <label className="field">
            <span className="field-k">Model</span>
            <span className="row key-row">
              <input className="field-input" list="model-list" value={model} onChange={(e) => setModel(e.target.value)} placeholder="model id" spellCheck={false} />
              <button className="btn small ghost" type="button" onClick={loadModels} disabled={!!busy || (!provider.noKey && !key.trim())}>
                Load models
              </button>
            </span>
            <datalist id="model-list">
              {models.map((m) => (
                <option key={m} value={m} />
              ))}
            </datalist>
          </label>
        </div>
        <label className="check">
          <input type="checkbox" checked={remember} onChange={(e) => setRemember(e.target.checked)} />
          <span>Remember my key on this device (otherwise it's forgotten when you close the tab)</span>
        </label>
        <p className="privacy">
          🔒 Your notes and key go <b>straight from this browser to {provider.name}</b>. Brain Break has no server and never sees either. Your key is never
          included in data exports. Making a deck usually costs a few cents of API credit; bigger, stronger models give better questions.
        </p>
      </section>

      {error && (
        <p className="decks-error" role="alert">
          {error}
        </p>
      )}

      <div className="row">
        <button className="btn green big" onClick={go} disabled={!!busy}>
          {busy && busy !== 'Loading models…' ? busy : 'Make my deck'}
        </button>
        {busy && busy !== 'Loading models…' && (
          <button className="linkish" onClick={() => abort.current?.abort()}>
            Stop
          </button>
        )}
        {busy && <span className="muted">This can take a minute or two for long notes.</span>}
      </div>
    </div>
  );
}

export function NewDeck() {
  const navigate = useNavigate();
  return (
    <div className="page decks stack">
      <Link to="/decks" className="linkish">
        ← Decks
      </Link>
      <h1 className="display decks-title">Make a deck from your notes</h1>
      <p className="muted">
        Paste a lecture's notes or a chapter. An AI model of your choice writes questions for all three games, the pretest and the Exit Run. Every
        question shows the exact passage it came from, and you can flag any that look wrong before you play.
      </p>
      <DeckBuilder onCreated={(id) => navigate(`/decks/${encodeURIComponent(id)}?new=1`)} />
    </div>
  );
}

// ---------------------------------------------------------------- review and flag

type Filter = 'all' | 'flagged' | 'unverified';

export function DeckReview() {
  const { id = '' } = useParams();
  const navigate = useNavigate();
  const isNew = new URLSearchParams(location.search).has('new');
  const raw = useApp((s) => s.userDecks[id]) as
    | { title: string; unverified?: string[]; passages: { id: string; text: string; section: string }[]; topics: { id: string; title: string; concepts: { id: string; name: string }[] }[]; questions: Record<string, any>[] } // eslint-disable-line @typescript-eslint/no-explicit-any
    | undefined;
  const setFlag = useApp((s) => s.setFlag);
  const setDeck = useApp((s) => s.setDeck);
  const [filter, setFilter] = useState<Filter>('all');

  if (!raw) {
    return (
      <div className="page stack">
        <h1 className="display">Deck not found</h1>
        <Link to="/decks" className="btn">
          Back to decks
        </Link>
      </div>
    );
  }
  const unverified = new Set(raw.unverified ?? []);
  const passage = new Map(raw.passages.map((p) => [p.id, p]));
  const flagged = raw.questions.filter((q) => q.flagged).length;
  const shown = raw.questions.filter((q) => (filter === 'flagged' ? q.flagged : filter === 'unverified' ? unverified.has(q.passage) : true));
  const conceptName = new Map(raw.topics.flatMap((t) => t.concepts.map((c) => [c.id, c.name] as const)));

  return (
    <div className="page decks stack">
      <Link to="/decks" className="linkish">
        ← Decks
      </Link>
      {isNew && <span className="sticker">Deck ready</span>}
      <h1 className="display decks-title">{raw.title}</h1>
      <p>
        {raw.questions.length} questions. Check a few against your notes: each one shows the passage it came from.{' '}
        <b>Flag anything wrong</b> and it's left out of every game.
        {unverified.size > 0 && (
          <>
            {' '}
            <span className="warn">
              {unverified.size} passage{unverified.size === 1 ? '' : 's'} couldn't be found word for word in your notes, so their questions start flagged. Un-flag
              them if they're right.
            </span>
          </>
        )}
      </p>
      <div className="row">
        <button
          className="btn green"
          onClick={() => {
            setDeck(id);
            navigate(useApp.getState().progress[id]?.pretest ? '/' : '/pretest');
          }}
        >
          {useApp.getState().deckId === id ? 'Play this deck' : 'Use this deck'}
        </button>
        <span className="spacer" />
        <div className="seg" role="radiogroup" aria-label="Show">
          {(
            [
              ['all', `All (${raw.questions.length})`],
              ['flagged', `Flagged (${flagged})`],
              ['unverified', `Not found in notes (${raw.questions.filter((q) => unverified.has(q.passage)).length})`],
            ] as [Filter, string][]
          ).map(([f, label]) => (
            <button key={f} role="radio" aria-checked={filter === f} className={filter === f ? 'on' : ''} onClick={() => setFilter(f)}>
              {label}
            </button>
          ))}
        </div>
      </div>

      {shown.map((q) => {
        const p = passage.get(q.passage);
        const ok = !unverified.has(q.passage);
        return (
          <article key={q.id} className={`panel rq ${q.flagged ? 'flagged' : ''}`}>
            <div className="row">
              <span className="chip">{conceptName.get(q.concept) ?? q.concept}</span>
              <span className="chip">{q.games.includes('exit-run') ? 'Exit Run' : TYPE_NAME[q.type] ?? q.type}</span>
              {q.pretest && <span className="chip">Pretest</span>}
              <span className="spacer" />
              <button className={`btn small ${q.flagged ? 'yellow-btn' : 'ghost'}`} aria-pressed={!!q.flagged} onClick={() => setFlag(id, q.id, !q.flagged)}>
                {q.flagged ? '⚑ Flagged: left out' : '⚐ Flag as wrong'}
              </button>
            </div>
            <p className="rq-prompt">{q.prompt}</p>
            {(q.type === 'recall' || q.type === 'scenario') && (
              <ul className="rq-opts">
                <li className="right">✓ {q.answer}</li>
                {q.distractors.map((d: { text: string; misconception: string }) => (
                  <li key={d.text}>
                    ✗ {d.text} <span className="muted">({d.misconception})</span>
                  </li>
                ))}
              </ul>
            )}
            {q.type === 'sort' && (
              <ul className="rq-opts">
                {q.items.map((it: { text: string; match: boolean }) => (
                  <li key={it.text} className={it.match ? 'right' : ''}>
                    {it.match ? '🔪 slice' : '⬇ let fall'}: {it.text}
                  </li>
                ))}
              </ul>
            )}
            {q.type === 'order' && (
              <ol className="rq-opts">
                {q.steps.map((s: string) => (
                  <li key={s}>{s}</li>
                ))}
              </ol>
            )}
            {q.type === 'explain' && <p className="muted">Model answer: {q.modelAnswer}</p>}
            {p && (
              <blockquote className={`rq-source ${ok ? '' : 'bad'}`}>
                <span className="rq-badge">{ok ? '✓ Found in your notes' : '⚠ Not found word for word in your notes'}</span>
                {p.text}
              </blockquote>
            )}
          </article>
        );
      })}
    </div>
  );
}

const TYPE_NAME: Record<string, string> = { recall: 'Lane Runner + code lock', scenario: 'Scenario lock', sort: 'Fruit Slice', order: 'Ordering lock', explain: 'Last door' };

// ---------------------------------------------------------------- import from a link

export function ImportDeck() {
  const navigate = useNavigate();
  const saveUserDeck = useApp((s) => s.saveUserDeck);
  const setDeck = useApp((s) => s.setDeck);
  const onboarded = useApp((s) => s.onboarded);
  const [state, setState] = useState<{ raw: Record<string, unknown>; deck: Deck } | { error: string } | null>(null);

  useEffect(() => {
    const code = new URLSearchParams(location.hash.slice(1)).get('d');
    if (!code) setState({ error: 'This link has no deck in it.' });
    else decodeDeck(code).then(setState);
  }, []);

  if (!state) return <div className="page">Opening the deck…</div>;
  if ('error' in state) {
    return (
      <main className="page stack">
        <h1 className="display">Couldn't open that deck</h1>
        <p className="decks-error">{state.error}</p>
        <Link to="/" className="btn">
          Go to Brain Break
        </Link>
      </main>
    );
  }
  const { deck, raw } = state;
  const c = counts(deck);
  const exists = !!getDeck(deck.id);
  return (
    <main className="page decks stack">
      <span className="sticker">A friend shared a deck</span>
      <h1 className="display decks-title">{deck.title}</h1>
      <p className="deck-meta">
        {c.questions} questions · {c.concepts} concepts · {c.topics} topics{deck.generated ? ' · made with AI from their notes' : ''}
      </p>
      <p className="muted">It's added to this browser only. Your progress on it is yours; nothing is shared back.</p>
      <div className="row">
        <button
          className="btn green big"
          onClick={() => {
            if (!builtIn.some((d) => d.id === deck.id)) saveUserDeck(raw as { id: string } & Record<string, unknown>);
            setDeck(deck.id);
            navigate(onboarded ? (useApp.getState().progress[deck.id]?.pretest ? '/' : '/pretest') : '/welcome');
          }}
        >
          {exists ? 'Open it' : 'Add it and play'}
        </button>
        <Link to="/" className="linkish">
          No thanks
        </Link>
      </div>
    </main>
  );
}
