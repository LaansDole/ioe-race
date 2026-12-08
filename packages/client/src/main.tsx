import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { createBrowserRouter, RouterProvider } from 'react-router-dom';
import { AuthProvider } from './api/auth';
import { AppRoutes } from './App';
import { initI18n } from './i18n';
import './styles/fonts';
import './styles/tokens.css';
import './styles/base.css';

initI18n();

// A data router, so the quiz editor can block navigation with unsaved edits (useBlocker).
// ponytail: one catch-all route around the <Routes> tree; move to route objects if loaders are ever needed.
const router = createBrowserRouter([{ path: '*', element: <AppRoutes /> }]);

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <AuthProvider>
      <RouterProvider router={router} />
    </AuthProvider>
  </StrictMode>,
);
