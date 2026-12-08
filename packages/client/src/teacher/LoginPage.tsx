import { useState, type FormEvent } from 'react';
import { useTranslation } from 'react-i18next';
import { Navigate, useLocation } from 'react-router-dom';
import { useAuth } from '../api/auth';
import { ApiError } from '../api/client';
import { errorText } from '../i18n';
import { Button } from '../ui/Button';
import { Field } from '../ui/Field';
import { LangSwitch } from './LangSwitch';
import './TeacherLayout.css';
import './LoginPage.css';

export function LoginPage() {
  const { t } = useTranslation();
  const auth = useAuth();
  const location = useLocation();
  const [name, setName] = useState('');
  const [password, setPassword] = useState('');
  const [fieldErrors, setFieldErrors] = useState<{ name?: string; password?: string }>({});
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  async function submit(e: FormEvent) {
    e.preventDefault();
    setError(null);
    if (auth.status === 'setup') {
      const next = {
        name: name.trim() === '' ? t('auth.nameRequired') : undefined,
        password: password.length < 6 ? t('auth.passwordTooShort') : undefined,
      };
      setFieldErrors(next);
      if (next.name || next.password) return;
    }
    setBusy(true);
    try {
      if (auth.status === 'setup') await auth.setup(name.trim(), password);
      else await auth.login(password);
    } catch (err) {
      setError(errorText(err instanceof ApiError ? err.code : 'unknown'));
    } finally {
      setBusy(false);
    }
  }

  if (auth.status === 'authed') {
    const from = (location.state as { from?: string } | null)?.from;
    return <Navigate to={from ?? '/teacher'} replace />;
  }

  const isSetup = auth.status === 'setup';
  return (
    <div className="login">
      <div className="login-column">
        <div className="login-lang">
          <LangSwitch />
        </div>
        <main className="login-card">
          <h1 className="t-headline">{t('common.appName')}</h1>
          {auth.status !== 'loading' && (
            <form className="login-form" onSubmit={submit} noValidate>
              <h2 className="t-title">{t(isSetup ? 'auth.setupTitle' : 'auth.loginTitle')}</h2>
              {isSetup && <p className="t-body login-intro">{t('auth.setupIntro')}</p>}
              {isSetup && (
                <Field label={t('auth.name')} error={fieldErrors.name}>
                  <input
                    data-testid="setup-name"
                    autoComplete="name"
                    value={name}
                    onChange={(e) => setName(e.target.value)}
                  />
                </Field>
              )}
              {isSetup ? (
                <Field label={t('auth.password')} hint={t('auth.passwordHint')} error={fieldErrors.password}>
                  <input
                    type="password"
                    data-testid="setup-password"
                    autoComplete="new-password"
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                  />
                </Field>
              ) : (
                <Field label={t('auth.password')}>
                  <input
                    type="password"
                    data-testid="login-password"
                    autoComplete="current-password"
                    autoFocus
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                  />
                </Field>
              )}
              {error && (
                <p className="form-error" role="alert" data-testid="login-error">
                  {error}
                </p>
              )}
              <Button
                type="submit"
                variant="primary"
                className="login-submit"
                data-testid={isSetup ? 'setup-submit' : 'login-submit'}
                disabled={busy}
              >
                {t(isSetup ? 'auth.setupSubmit' : 'auth.loginSubmit')}
              </Button>
            </form>
          )}
        </main>
      </div>
    </div>
  );
}
