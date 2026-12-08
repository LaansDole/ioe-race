import { Route, Routes } from 'react-router-dom';
import { RequireAuth } from './api/auth';
import { LoginPage } from './teacher/LoginPage';
import { TeacherLayout } from './teacher/TeacherLayout';

export function AppRoutes() {
  return (
    <Routes>
      <Route path="/teacher/login" element={<LoginPage />} />
      <Route
        path="/teacher"
        element={
          <RequireAuth>
            <TeacherLayout />
          </RequireAuth>
        }
      />
    </Routes>
  );
}
