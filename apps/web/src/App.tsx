import { lazy, Suspense, type ReactNode } from 'react';
import { Navigate, Route, Routes, useLocation } from 'react-router-dom';
import { Layout } from './components/Layout';
import { RealtimeBridge } from './components/RealtimeBridge';
import { Toaster } from './components/Toaster';
import { Moments } from './components/Moments';
import { PacketOpener } from './components/PacketOpener';
import { IdleNotice } from './components/OpenRoom';
import { AwayReminder, BusyDialog } from './components/StillPlaying';
import { BotLevelDialog } from './components/BotLevel';
import { BugReport } from './components/Footer';
import { WaterBreak } from './components/WaterBreak';
import { Spinner } from './components/ui';
import { useMe } from './stores/auth';

// Route-level code splitting: each page (and each game board inside Room) loads on demand.
const Landing = lazy(() => import('./pages/Landing'));
const Auth = lazy(() => import('./pages/Auth'));
const Home = lazy(() => import('./pages/Home'));
const Library = lazy(() => import('./pages/Library'));
const GameDetail = lazy(() => import('./pages/GameDetail'));
const Room = lazy(() => import('./pages/Room'));
const Profile = lazy(() => import('./pages/Profile'));
const Leaderboards = lazy(() => import('./pages/Leaderboards'));
const Friends = lazy(() => import('./pages/Friends'));
const Shop = lazy(() => import('./pages/Shop'));
const Settings = lazy(() => import('./pages/Settings'));
const NotFound = lazy(() => import('./pages/NotFound'));
const Moderation = lazy(() => import('./pages/Moderation'));
const Suspended = lazy(() => import('./pages/Suspended'));
const Album = lazy(() => import('./pages/Album'));
const Replay = lazy(() => import('./pages/Replay'));
const About = lazy(() => import('./pages/About'));
const Legal = lazy(() => import('./pages/Legal'));

export function PageLoader() {
  return (
    <div className="grid min-h-[50vh] place-items-center text-ink-3" aria-busy="true">
      <Spinner className="size-7" />
    </div>
  );
}

function RequireUser({ children }: { children: ReactNode }) {
  const { data: user, isLoading } = useMe();
  const loc = useLocation();
  if (isLoading) return <PageLoader />;
  if (!user) return <Navigate to={`/login?next=${encodeURIComponent(loc.pathname + loc.search)}`} replace />;
  return <>{children}</>;
}

export function App() {
  const { data: user, isLoading } = useMe();
  const { pathname } = useLocation();
  if (user?.suspension && pathname !== '/legal')
    return (
      <>
        <Toaster />
        <Suspense fallback={<PageLoader />}><Suspended me={user} /></Suspense>
      </>
    );
  return (
    <>
      <RealtimeBridge />
      <Toaster />
      <Moments />
      <PacketOpener />
      <BusyDialog />
      <BotLevelDialog />
      <AwayReminder />
      <IdleNotice />
      <BugReport />
      <WaterBreak />
      <Suspense fallback={<PageLoader />}>
        <Routes>
          <Route path="/" element={isLoading ? <PageLoader /> : user ? <Navigate to="/home" replace /> : <Landing />} />
          <Route path="/login" element={<Auth mode="login" />} />
          <Route path="/register" element={<Auth mode="register" />} />
          <Route path="/forgot-password" element={<Auth mode="forgot" />} />
          <Route path="/reset-password" element={<Auth mode="reset" />} />
          <Route element={<Layout />}>
            <Route path="/home" element={<RequireUser><Home /></RequireUser>} />
            <Route path="/games" element={<Library />} />
            <Route path="/games/:id" element={<GameDetail />} />
            <Route path="/r/:code" element={<Room />} />
            <Route path="/u/:username" element={<Profile />} />
            <Route path="/leaderboards" element={<Leaderboards />} />
            <Route path="/shop" element={<Shop />} />
            <Route path="/friends" element={<RequireUser><Friends /></RequireUser>} />
            <Route path="/settings" element={<RequireUser><Settings /></RequireUser>} />
            <Route path="/album" element={<Album />} />
            <Route path="/mod" element={<RequireUser>{user?.role === 'player' ? <NotFound /> : <Moderation />}</RequireUser>} />
            <Route path="/replay/:id" element={<RequireUser><Replay /></RequireUser>} />
            <Route path="/shared/:token" element={<Replay />} />
            <Route path="/about" element={<About />} />
            <Route path="/legal" element={<Legal />} />
            <Route path="*" element={<NotFound />} />
          </Route>
        </Routes>
      </Suspense>
    </>
  );
}
