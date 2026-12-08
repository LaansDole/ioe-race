import { useTranslation } from 'react-i18next';
import { getLang, setLang, type Lang } from '../i18n';
import { Button } from '../ui/Button';

export function LangSwitch() {
  const { t } = useTranslation();
  const current = getLang();
  return (
    <div className="lang-switch" role="group" aria-label={t('common.langLabel')}>
      {(['vi', 'en'] as const satisfies readonly Lang[]).map((lang) => (
        <Button
          key={lang}
          className="btn-sm"
          data-testid={`lang-${lang}`}
          aria-pressed={current === lang}
          onClick={() => void setLang(lang)}
        >
          {t(lang === 'vi' ? 'common.langVi' : 'common.langEn')}
        </Button>
      ))}
    </div>
  );
}
