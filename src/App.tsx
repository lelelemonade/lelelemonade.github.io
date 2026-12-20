import { lazy, Suspense } from 'react';
import { Routes, Route } from 'react-router-dom';
import { Box, CircularProgress } from '@mui/material';
import { AnalyticsProvider } from './context/AnalyticsContext';
import MainLayout from './layouts/MainLayout';
import HomePage from './pages/HomePage';
import NotFoundPage from './pages/NotFoundPage';

const BlogPage = lazy(() => import('./pages/BlogPage'));
const BlogPostPage = lazy(() => import('./pages/BlogPostPage'));
const NewsPage = lazy(() => import('./pages/NewsPage'));
const NewsPostPage = lazy(() => import('./pages/NewsPostPage'));
const StickersPage = lazy(() => import('./pages/StickersPage'));
const GalleryPage = lazy(() => import('./pages/GalleryPage'));
const FinancePage = lazy(() => import('./pages/FinancePage'));
const LanguagesPage = lazy(() => import('./pages/LanguagesPage'));
const LanguageWordPage = lazy(() => import('./pages/LanguageWordPage'));

const RouteFallback = () => (
  <Box sx={{ display: 'flex', justifyContent: 'center', py: 8 }}>
    <CircularProgress size={28} />
  </Box>
);

const App: React.FC = () => {
  return (
    <AnalyticsProvider>
      <Suspense fallback={<RouteFallback />}>
        <Routes>
          <Route path="/" element={<MainLayout />}>
            <Route index element={<HomePage />} />
            <Route path="blog" element={<BlogPage />} />
            <Route path="blog/:id" element={<BlogPostPage />} />
            <Route path="news" element={<NewsPage />} />
            <Route path="news/:id" element={<NewsPostPage />} />
            <Route path="stickers" element={<StickersPage />} />
            <Route path="gallery" element={<GalleryPage />} />
            <Route path="finance" element={<FinancePage />} />
            <Route path="languages" element={<LanguagesPage />} />
            <Route path="languages/:id" element={<LanguageWordPage />} />
            <Route path="*" element={<NotFoundPage />} />
          </Route>
        </Routes>
      </Suspense>
    </AnalyticsProvider>
  );
};

export default App;
