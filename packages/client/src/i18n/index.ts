import i18n from 'i18next';
import { initReactI18next } from 'react-i18next';
import en from './en.json';
import vi from './vi.json';

export type Lang = 'vi' | 'en';

const STORAGE_KEY = 'vedich.lang';

function storedLang(): Lang {
  return localStorage.getItem(STORAGE_KEY) === 'en' ? 'en' : 'vi';
}

/** Synchronous: resources are bundled, so the first render already has strings. */
export function initI18n(): typeof i18n {
  if (!i18n.isInitialized) {
    void i18n.use(initReactI18next).init({
      resources: { vi: { translation: vi }, en: { translation: en } },
      lng: storedLang(),
      fallbackLng: 'vi',
      initAsync: false,
      interpolation: { escapeValue: false },
    });
  }
  document.documentElement.lang = getLang();
  return i18n;
}

export function getLang(): Lang {
  return i18n.language === 'en' ? 'en' : 'vi';
}

export function setLang(lang: Lang): Promise<unknown> {
  try {
    localStorage.setItem(STORAGE_KEY, lang);
  } catch {
    // Storage disabled (some private modes): the choice lasts for this page only.
  }
  document.documentElement.lang = lang;
  return i18n.changeLanguage(lang);
}

/** Message for a REST or ack error code. */
export function errorText(code: string): string {
  const key = `errors.${code}`;
  return i18n.exists(key) ? i18n.t(key) : i18n.t('errors.unknown');
}
