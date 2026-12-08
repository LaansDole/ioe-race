import i18n from 'i18next';
import { describe, expect, it } from 'vitest';
import { errorText, getLang, setLang } from './index';

describe('i18n', () => {
  it('starts in Vietnamese, marks <html lang> and falls back to errors.unknown', () => {
    expect(getLang()).toBe('vi');
    expect(document.documentElement.lang).toBe('vi');
    expect(i18n.t('common.quizzes')).toBe('Bộ câu hỏi');
    expect(errorText('bad_credentials')).toBe('Sai mật khẩu. Thử lại.');
    expect(errorText('no_such_code')).toBe('Có lỗi. Thử lại.');
  });

  it('setLang switches strings, persists vedich.lang and updates <html lang>', async () => {
    await setLang('en');
    expect(getLang()).toBe('en');
    expect(i18n.t('common.quizzes')).toBe('Quizzes');
    expect(localStorage.getItem('vedich.lang')).toBe('en');
    expect(document.documentElement.lang).toBe('en');
  });
});
