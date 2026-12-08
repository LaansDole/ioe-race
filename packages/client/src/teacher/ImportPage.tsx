import { useState, type ChangeEvent, type FormEvent } from 'react';
import { useTranslation } from 'react-i18next';
import { useNavigate } from 'react-router-dom';
import { api, ApiError } from '../api/client';
import { errorText } from '../i18n';
import { Button } from '../ui/Button';
import { Field } from '../ui/Field';
import './ImportPage.css';

type ImportFormat = 'csv' | 'json';
interface ImportIssue {
  row: number;
  code: string;
}

export function ImportPage() {
  const { t, i18n } = useTranslation();
  const navigate = useNavigate();
  const [format, setFormat] = useState<ImportFormat>('csv');
  const [title, setTitle] = useState('');
  const [text, setText] = useState('');
  const [textError, setTextError] = useState<string | null>(null);
  const [failure, setFailure] = useState<{ message: string; rows: [number, string[]][] } | null>(null);
  const [busy, setBusy] = useState(false);

  async function pickFile(e: ChangeEvent<HTMLInputElement>) {
    const input = e.target;
    const file = input.files?.[0];
    if (!file) return;
    setTextError(null);
    try {
      setText(await file.text());
      setFormat(file.name.toLowerCase().endsWith('.json') ? 'json' : 'csv');
    } catch {
      setTextError(t('import.fileUnreadable'));
    }
    input.value = ''; // picking the same file again must fire change
  }

  async function submit(e: FormEvent) {
    e.preventDefault();
    if (text.trim() === '') {
      setTextError(t('import.textRequired'));
      return;
    }
    setTextError(null);
    setFailure(null);
    setBusy(true);
    try {
      const quiz = await api.post<{ id: string }>('/api/quizzes/import', {
        format,
        text,
        title: title.trim() || undefined,
      });
      navigate(`/teacher/quiz/${quiz.id}`);
    } catch (err) {
      const code = err instanceof ApiError ? err.code : 'unknown';
      const issues = (err instanceof ApiError ? (err.issues ?? []) : []) as ImportIssue[];
      const byRow = new Map<number, string[]>();
      for (const issue of issues) byRow.set(issue.row, [...(byRow.get(issue.row) ?? []), issue.code]);
      setFailure({ message: errorText(code), rows: [...byRow].sort((a, b) => a[0] - b[0]) });
    } finally {
      setBusy(false);
    }
  }

  const issueText = (code: string) =>
    i18n.exists(`importIssues.${code}`) ? t(`importIssues.${code}`) : t('errors.unknown');

  return (
    <>
      <div className="import-head">
        <h1 className="t-headline">{t('import.title')}</h1>
        <p className="prose">{t('import.intro')}</p>
      </div>
      <form className="panel import-form" onSubmit={submit} noValidate>
        <div className="toggle" role="group" aria-label={t('import.format')}>
          {(['csv', 'json'] as const).map((f) => (
            <Button key={f} data-testid={`import-format-${f}`} aria-pressed={format === f} onClick={() => setFormat(f)}>
              {t(`import.${f}`)}
            </Button>
          ))}
        </div>
        <div className="import-row">
          <Field label={t('import.quizTitle')} hint={t('import.quizTitleHint')}>
            <input
              data-testid="import-title"
              maxLength={200}
              value={title}
              onChange={(e) => setTitle(e.target.value)}
            />
          </Field>
          <Field label={t('import.file')}>
            <input type="file" data-testid="import-file" accept=".csv,.tsv,.txt,.json" onChange={pickFile} />
          </Field>
        </div>
        <Field label={t('import.text')} hint={t(format === 'csv' ? 'import.csvHint' : 'import.jsonHint')} error={textError}>
          <textarea
            className="import-text"
            data-testid="import-text"
            rows={14}
            spellCheck={false}
            value={text}
            onChange={(e) => setText(e.target.value)}
          />
        </Field>
        {failure && (
          <div className="import-errors" role="alert" data-testid="import-errors">
            {failure.rows.length === 0 ? (
              <p>{failure.message}</p>
            ) : (
              <>
                <h2 className="t-title">{t('import.errorsTitle')}</h2>
                <ul>
                  {failure.rows.map(([row, codes]) => (
                    <li key={row} data-testid={`import-error-${row}`} data-codes={codes.join(' ')}>
                      <span className="t-label">{row === 0 ? t('import.wholeFile') : t('import.row', { row })}</span>
                      <span>
                        {codes.map((code, i) => (
                          <span className="import-issue" key={i}>
                            {issueText(code)}
                          </span>
                        ))}
                      </span>
                    </li>
                  ))}
                </ul>
              </>
            )}
          </div>
        )}
        <Button type="submit" variant="primary" className="import-submit" data-testid="import-submit" disabled={busy}>
          {t('import.submit')}
        </Button>
      </form>
    </>
  );
}
