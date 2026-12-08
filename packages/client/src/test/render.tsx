import { render, type RenderResult } from '@testing-library/react';
import type { ReactElement } from 'react';
import { createMemoryRouter, RouterProvider } from 'react-router-dom';
import { AuthProvider } from '../api/auth';

export function renderApp(ui: ReactElement, { route = '/' }: { route?: string } = {}): RenderResult {
  // Same shape as main.tsx: a data router with one catch-all route around the tree.
  const router = createMemoryRouter([{ path: '*', element: ui }], { initialEntries: [route] });
  return render(
    <AuthProvider>
      <RouterProvider router={router} />
    </AuthProvider>,
  );
}
