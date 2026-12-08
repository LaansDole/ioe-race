import { useState, type FormEvent } from 'react';
import { useTranslation } from 'react-i18next';
import { NICKNAME_MAX } from '@ioe-race/shared';
import { errorText } from '../i18n';
import { Button } from '../ui/Button';
import { Field } from '../ui/Field';

export function JoinPage({
  initialPin,
  error,
  onJoin,
}: {
  initialPin: string;
  error: string | null;
  onJoin(pin: string, nickname: string): Promise<void>;
}) {
  const { t } = useTranslation();
  const [pin, setPin] = useState(initialPin);
  const [nickname, setNickname] = useState('');
  const [pending, setPending] = useState(false);
  const ready = pin.length === 6 && nickname.trim() !== '';

  async function submit(e: FormEvent) {
    e.preventDefault();
    if (!ready || pending) return;
    setPending(true);
    try {
      await onJoin(pin, nickname.trim());
    } finally {
      setPending(false);
    }
  }

  return (
    <section className="join">
      <form className="join-form" onSubmit={submit}>
        <h1 className="t-headline">{t('join.title')}</h1>
        <Field label={t('join.pin')}>
          <input
            className="join-pin t-display"
            data-testid="join-pin"
            inputMode="numeric"
            autoComplete="off"
            maxLength={6}
            value={pin}
            onChange={(e) => setPin(e.target.value.replace(/\D/g, '').slice(0, 6))}
          />
        </Field>
        <Field label={t('join.nickname')} hint={t('join.nicknameHint')}>
          <input
            className="join-nickname"
            data-testid="join-nickname"
            maxLength={NICKNAME_MAX}
            autoComplete="off"
            autoCapitalize="words"
            value={nickname}
            onChange={(e) => setNickname(e.target.value)}
          />
        </Field>
        <Button type="submit" variant="primary" data-testid="join-submit" disabled={!ready || pending}>
          {t(pending ? 'join.joining' : 'join.submit')}
        </Button>
        {error !== null && (
          <p className="join-error" data-testid="join-error" role="alert">
            {errorText(error)}
          </p>
        )}
      </form>
    </section>
  );
}
