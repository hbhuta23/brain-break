import { lazy, Suspense, useEffect } from 'react';
import { BrowserRouter, Navigate, Outlet, Route, Routes, useLocation } from 'react-router';
import { Layout } from './components/Layout';
import { DeckErrors } from './components/DeckErrors';
import { allDecks, getDeck } from './content/decks';
import { setSoundEnabled } from './games/shared/sfx';
import { Hub } from './screens/Hub';
import { MasteryMap } from './screens/MasteryMap';
import { Onboarding } from './screens/Onboarding';
import { Pretest } from './screens/Pretest';
import { Recap } from './screens/Recap';
import { ExitRun } from './screens/ExitRun';
import { Settings } from './screens/Settings';
import { useApp } from './store/useApp';

// Phaser is big; only load it when a game starts.
const GameScreen = lazy(() => import('./screens/GameScreen').then((m) => ({ default: m.GameScreen })));
// Deck screens carry the AI provider SDKs; only load them when someone opens one.
const deckScreens = () => import('./screens/Decks');
const Decks = lazy(() => deckScreens().then((m) => ({ default: m.Decks })));
const NewDeck = lazy(() => deckScreens().then((m) => ({ default: m.NewDeck })));
const DeckReview = lazy(() => deckScreens().then((m) => ({ default: m.DeckReview })));
const ImportDeck = lazy(() => deckScreens().then((m) => ({ default: m.ImportDeck })));
const page = (el: React.ReactNode) => <Suspense fallback={<div className="page muted">Loading…</div>}>{el}</Suspense>;

function ScrollToTop() {
  const { pathname } = useLocation();
  useEffect(() => { window.scrollTo(0, 0); }, [pathname]);
  return null;
}

function RequireOnboarded() {
  const onboarded = useApp((s) => s.onboarded);
  return onboarded ? <Outlet /> : <Navigate to="/welcome" replace />;
}

/** Remount the game on every navigation so "Play again" starts a fresh run. */
function KeyedGame() {
  const { key } = useLocation();
  return (
    <Suspense fallback={<div className="game-root" />}>
      <GameScreen key={key} />
    </Suspense>
  );
}

function ApplySettings() {
  const { textScale, reducedMotion, sound } = useApp((s) => s.settings);
  const deckId = useApp((s) => s.deckId);
  const onboarded = useApp((s) => s.onboarded);
  const setDeck = useApp((s) => s.setDeck);

  useEffect(() => {
    document.documentElement.style.setProperty('--text-scale', String(textScale));
    document.body.classList.toggle('reduce-motion', reducedMotion);
    setSoundEnabled(sound);
  }, [textScale, reducedMotion, sound]);

  // If a deck was removed or renamed, fall back to the first one available.
  useEffect(() => {
    if (onboarded && !getDeck(deckId) && allDecks()[0]) setDeck(allDecks()[0].id);
  }, [onboarded, deckId, setDeck]);

  return null;
}

export function App() {
  return (
    <BrowserRouter>
      <ApplySettings />
      <ScrollToTop />
      <DeckErrors />
      <Routes>
        <Route path="/welcome" element={<Onboarding />} />
        <Route path="/import" element={page(<ImportDeck />)} />
        <Route path="/play/:game" element={<KeyedGame />} />
        <Route element={<RequireOnboarded />}>
          <Route element={<Layout />}>
            <Route index element={<Hub />} />
            <Route path="/mastery" element={<MasteryMap />} />
            <Route path="/settings" element={<Settings />} />
            <Route path="/pretest" element={<Pretest />} />
            <Route path="/recap" element={<Recap />} />
            <Route path="/exit" element={<ExitRun />} />
            <Route path="/decks" element={page(<Decks />)} />
            <Route path="/decks/new" element={page(<NewDeck />)} />
            <Route path="/decks/:id" element={page(<DeckReview />)} />
          </Route>
        </Route>
        <Route path="*" element={<Navigate to="/" replace />} />
      </Routes>
    </BrowserRouter>
  );
}
