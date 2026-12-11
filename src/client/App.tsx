import { Route, Routes } from 'react-router-dom';
import { Shell } from './components/Shell';
import { AnidlePage } from './pages/AnidlePage';
import { ClassicPage } from './pages/ClassicPage';
import { HomePage } from './pages/HomePage';
import { KrillionPage } from './pages/KrillionPage';
import { PlayPage } from './pages/PlayPage';
import { StatsPage } from './pages/StatsPage';

export function App() {
  return (
    <Routes>
      <Route element={<Shell />}>
        <Route path="/" element={<HomePage />} />
        <Route path="/anidle/:mode" element={<AnidlePage />} />
        <Route path="/classic/:mode" element={<ClassicPage />} />
        <Route path="/krillion" element={<KrillionPage />} />
        <Route path="/play/*" element={<PlayPage />} />
        <Route path="/stats" element={<StatsPage />} />
      </Route>
    </Routes>
  );
}
