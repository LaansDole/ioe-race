import { lazy, Suspense } from 'react';
import { Navigate, Route, Routes } from 'react-router-dom';
import { RequireAuth } from './api/auth';

// Route-level chunks: a student phone never downloads the teacher editor, and the
// projector never downloads it either. Fallbacks carry each surface's ground colour.
const PlayPage = lazy(() => import('./play/PlayPage').then((m) => ({ default: m.PlayPage })));
const ScreenPage = lazy(() => import('./screen/ScreenPage').then((m) => ({ default: m.ScreenPage })));
const LoginPage = lazy(() => import('./teacher/LoginPage').then((m) => ({ default: m.LoginPage })));
const TeacherLayout = lazy(() => import('./teacher/TeacherLayout').then((m) => ({ default: m.TeacherLayout })));
const QuizListPage = lazy(() => import('./teacher/QuizListPage').then((m) => ({ default: m.QuizListPage })));
const ImportPage = lazy(() => import('./teacher/ImportPage').then((m) => ({ default: m.ImportPage })));
const QuizEditorPage = lazy(() => import('./teacher/QuizEditorPage').then((m) => ({ default: m.QuizEditorPage })));
const SessionPage = lazy(() => import('./teacher/SessionPage').then((m) => ({ default: m.SessionPage })));

const yellowFallback = <div className="route-loading route-loading--yellow" />;
const paperFallback = <div className="route-loading" />;

export function AppRoutes() {
  return (
    <Routes>
      <Route path="/" element={<Navigate to="/play" replace />} />
      <Route
        path="/play"
        element={
          <Suspense fallback={yellowFallback}>
            <PlayPage />
          </Suspense>
        }
      />
      <Route
        path="/screen/:sessionId"
        element={
          <Suspense fallback={yellowFallback}>
            <ScreenPage />
          </Suspense>
        }
      />
      <Route
        path="/teacher/login"
        element={
          <Suspense fallback={yellowFallback}>
            <LoginPage />
          </Suspense>
        }
      />
      <Route
        path="/teacher"
        element={
          <Suspense fallback={paperFallback}>
            <RequireAuth>
              <TeacherLayout />
            </RequireAuth>
          </Suspense>
        }
      >
        <Route index element={<QuizListPage />} />
        <Route path="import" element={<ImportPage />} />
        <Route path="quiz/:id" element={<QuizEditorPage />} />
        <Route path="session/:id" element={<SessionPage />} />
      </Route>
    </Routes>
  );
}
