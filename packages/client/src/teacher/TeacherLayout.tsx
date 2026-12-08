import { Suspense, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { NavLink, Outlet, useNavigate } from 'react-router-dom';
import { useAuth } from '../api/auth';
import { Button } from '../ui/Button';
import { ConfirmDialog } from '../ui/ConfirmDialog';
import { LangSwitch } from './LangSwitch';
import './TeacherLayout.css';

export function TeacherLayout() {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const { logout } = useAuth();
  // The quiz editor sets this while it holds unsaved edits; logout asks first.
  const unsaved = useRef(false);
  const [confirmLogout, setConfirmLogout] = useState(false);
  const doLogout = async () => {
    await logout().catch(() => undefined); // even if the server is gone, leave the console
    navigate('/teacher/login', { replace: true });
  };
  const onLogout = () => (unsaved.current ? setConfirmLogout(true) : void doLogout());
  return (
    <div className="console">
      <header className="console-bar">
        <div className="console-bar-inner">
          <span className="t-headline console-name">{t('common.appName')}</span>
          <nav className="console-nav">
            <NavLink to="/teacher" end data-testid="nav-quizzes">
              {t('common.quizzes')}
            </NavLink>
          </nav>
          <LangSwitch />
          <Button data-testid="nav-logout" onClick={onLogout}>
            {t('auth.logout')}
          </Button>
        </div>
      </header>
      {/* The bar stays put while a console page's chunk loads (route-level split). */}
      <main className="console-main">
        <Suspense fallback={<div className="route-loading" />}>
          <Outlet context={unsaved} />
        </Suspense>
      </main>
      <ConfirmDialog
        open={confirmLogout}
        danger
        title={t('editor.leaveTitle')}
        body={t('editor.leaveBody')}
        confirmLabel={t('editor.leaveConfirm')}
        onConfirm={() => {
          setConfirmLogout(false);
          unsaved.current = false; // confirmed: the editor's navigation guard stands down
          void doLogout();
        }}
        onCancel={() => setConfirmLogout(false)}
      />
    </div>
  );
}
