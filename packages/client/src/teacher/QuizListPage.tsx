import type { QuizSummary } from '@ioe-race/shared';
import { useCallback, useEffect, useState, type FormEvent } from 'react';
import { useTranslation } from 'react-i18next';
import { Link, useNavigate } from 'react-router-dom';
import { api, ApiError } from '../api/client';
import { errorText, getLang } from '../i18n';
import { Button } from '../ui/Button';
import { ConfirmDialog } from '../ui/ConfirmDialog';
import { Field } from '../ui/Field';
import './QuizListPage.css';

export function QuizListPage() {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const [quizzes, setQuizzes] = useState<QuizSummary[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [newTitle, setNewTitle] = useState('');
  const [pendingDelete, setPendingDelete] = useState<QuizSummary | null>(null);

  const fail = (err: unknown) => setError(errorText(err instanceof ApiError ? err.code : 'unknown'));

  const load = useCallback(() => {
    setError(null);
    api.get<QuizSummary[]>('/api/quizzes').then(setQuizzes, fail);
  }, []);
  useEffect(load, [load]);

  async function create(e: FormEvent) {
    e.preventDefault();
    setError(null);
    try {
      const quiz = await api.post<{ id: string }>('/api/quizzes', { title: newTitle.trim() });
      navigate(`/teacher/quiz/${quiz.id}`);
    } catch (err) {
      fail(err);
    }
  }

  async function duplicate(id: string) {
    setError(null);
    try {
      await api.post(`/api/quizzes/${id}/duplicate`);
      load();
    } catch (err) {
      fail(err);
    }
  }

  async function confirmDelete() {
    const quiz = pendingDelete!;
    setPendingDelete(null);
    setError(null);
    try {
      await api.del(`/api/quizzes/${quiz.id}`);
      setQuizzes((list) => list?.filter((q) => q.id !== quiz.id) ?? null);
    } catch (err) {
      fail(err);
    }
  }

  async function host(id: string) {
    setError(null);
    try {
      const { sessionId } = await api.post<{ sessionId: string; pin: string }>('/api/sessions', { quizId: id });
      navigate(`/teacher/session/${sessionId}`);
    } catch (err) {
      if (err instanceof ApiError && err.code === 'quiz_invalid') {
        navigate(`/teacher/quiz/${id}`, { state: { hostBlocked: true } });
      } else fail(err);
    }
  }

  const dateFormat = new Intl.DateTimeFormat(getLang(), { dateStyle: 'short', timeStyle: 'short' });

  return (
    <>
      <div className="page-head">
        <h1 className="t-headline">{t('quizList.title')}</h1>
      </div>
      <form className="panel quiz-new" onSubmit={create}>
        <Field label={t('quizList.newTitle')} hint={t('quizList.newTitleHint')}>
          <input
            data-testid="quiz-new-title"
            maxLength={200}
            value={newTitle}
            onChange={(e) => setNewTitle(e.target.value)}
          />
        </Field>
        <Button type="submit" variant="primary" className="quiz-new-submit" data-testid="quiz-new-submit">
          {t('quizList.create')}
        </Button>
        <Link className="btn quiz-new-import" data-variant="secondary" to="/teacher/import" data-testid="quiz-import-link">
          {t('quizList.import')}
        </Link>
      </form>
      {error && (
        <p className="form-error quiz-list-error" role="alert">
          {error}
        </p>
      )}
      {quizzes === null ? (
        !error && <p className="quiz-list-note">{t('common.loading')}</p>
      ) : quizzes.length === 0 ? (
        <p className="quiz-list-note" data-testid="quiz-list-empty">
          {t('quizList.empty')}
        </p>
      ) : (
        <div className="panel quiz-table-panel">
          <table className="quiz-table">
            <thead>
              <tr>
                <th className="t-label">{t('quizList.colTitle')}</th>
                <th className="t-label num">{t('quizList.colBarriers')}</th>
                <th className="t-label num">{t('quizList.colQuestions')}</th>
                <th className="t-label">{t('quizList.colUpdated')}</th>
                <th className="t-label">{t('quizList.colActions')}</th>
              </tr>
            </thead>
            <tbody>
              {quizzes.map((quiz) => (
                <tr key={quiz.id} data-testid={`quiz-row-${quiz.id}`}>
                  <td className="quiz-title" data-testid={`quiz-title-${quiz.id}`} title={quiz.title}>
                    {quiz.title}
                  </td>
                  <td className="t-numeral num">{quiz.barrierCount}</td>
                  <td className="t-numeral num">{quiz.questionCount}</td>
                  <td className="quiz-updated">{dateFormat.format(quiz.updatedAt)}</td>
                  <td>
                    <div className="quiz-actions">
                      <Link
                        className="btn btn-sm"
                        data-variant="secondary"
                        data-testid={`quiz-edit-${quiz.id}`}
                        to={`/teacher/quiz/${quiz.id}`}
                      >
                        {t('quizList.edit')}
                      </Link>
                      <Button className="btn-sm" data-testid={`quiz-host-${quiz.id}`} onClick={() => host(quiz.id)}>
                        {t('quizList.host')}
                      </Button>
                      <Button
                        className="btn-sm"
                        data-testid={`quiz-duplicate-${quiz.id}`}
                        onClick={() => duplicate(quiz.id)}
                      >
                        {t('quizList.duplicate')}
                      </Button>
                      <a
                        className="btn btn-sm"
                        data-variant="secondary"
                        data-testid={`quiz-export-${quiz.id}`}
                        href={`/api/quizzes/${quiz.id}/export`}
                        download
                      >
                        {t('quizList.export')}
                      </a>
                      <Button
                        variant="danger"
                        className="btn-sm"
                        data-testid={`quiz-delete-${quiz.id}`}
                        onClick={() => setPendingDelete(quiz)}
                      >
                        {t('quizList.delete')}
                      </Button>
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
      <ConfirmDialog
        open={pendingDelete !== null}
        danger
        title={t('quizList.deleteTitle', { title: pendingDelete?.title })}
        body={t('quizList.deleteBody')}
        confirmLabel={t('quizList.delete')}
        onConfirm={confirmDelete}
        onCancel={() => setPendingDelete(null)}
      />
    </>
  );
}
