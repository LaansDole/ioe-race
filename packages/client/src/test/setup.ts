import '@testing-library/jest-dom/vitest';
import { cleanup } from '@testing-library/react';
import { afterEach, beforeEach } from 'vitest';
import { initI18n, setLang } from '../i18n';

initI18n();

beforeEach(async () => {
  await setLang('vi');
  localStorage.clear();
  sessionStorage.clear();
});

afterEach(() => cleanup());
