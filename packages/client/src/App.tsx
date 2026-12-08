import { Navigate, Route, Routes } from 'react-router-dom';
import { RequireAuth } from './api/auth';
import { PlayPage } from './play/PlayPage';
import { ScreenPage } from './screen/ScreenPage';
import { ImportPage } from './teacher/ImportPage';
import { LoginPage } from './teacher/LoginPage';
import { SessionPage } from './teacher/SessionPage';
import { QuizEditorPage } from './teacher/QuizEditorPage';
import { QuizListPage } from './teacher/QuizListPage';
import { TeacherLayout } from './teacher/TeacherLayout';

export function AppRoutes() {
  return (
    <Routes>
      <Route path="/" element={<Navigate to="/play" replace />} />
      <Route path="/play" element={<PlayPage />} />
      <Route path="/screen/:sessionId" element={<ScreenPage />} />
      <Route path="/teacher/login" element={<LoginPage />} />
      <Route
        path="/teacher"
        element={
          <RequireAuth>
            <TeacherLayout />
          </RequireAuth>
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
