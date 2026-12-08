import type { Issue, Quiz } from '@ioe-race/shared';
import { useCallback, useEffect, useId, useReducer, useRef, useState, type RefObject } from 'react';
import { useTranslation } from 'react-i18next';
import { Link, useBlocker, useLocation, useNavigate, useOutletContext, useParams } from 'react-router-dom';
import { api, ApiError } from '../api/client';
import { errorText } from '../i18n';
import { Button } from '../ui/Button';
import { ConfirmDialog } from '../ui/ConfirmDialog';
import { Field } from '../ui/Field';
import { editorReducer, initEditor, MAX_BACKUPS, MAX_BARRIERS, toQuizInput, type EditorDraft } from './editorState';
import { QuestionFields, Tick } from './QuestionFields';
import './QuizEditorPage.css';

export function QuizEditorPage() {
  const { t } = useTranslation();
  const { id } = useParams();
  const location = useLocation();
  const [quiz, setQuiz] = useState<Quiz | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let live = true;
    setQuiz(null);
    setError(null);
    api.get<Quiz>(`/api/quizzes/${id}`).then(
      (loaded) => live && setQuiz(loaded),
      (err) => live && setError(errorText(err instanceof ApiError ? err.code : 'unknown')),
    );
    return () => {
      live = false;
    };
  }, [id]);

  if (error) {
    return (
      <div className="editor-load">
        <p className="form-error" role="alert">
          {error}
        </p>
        <Link to="/teacher">{t('editor.back')}</Link>
      </div>
    );
  }
  if (!quiz) return <p className="editor-load editor-muted">{t('common.loading')}</p>;
  const hostBlocked = (location.state as { hostBlocked?: boolean } | null)?.hostBlocked === true;
  return <QuizEditor key={quiz.id} quiz={quiz} hostBlocked={hostBlocked} />;
}

/**
 * Unsaved edits survive a forced trip to the login page (a 401 while saving, B2): the dirty draft is
 * kept in sessionStorage per quiz and offered back when the editor opens again in this tab.
 */
const stashKey = (quizId: string) => `vedich.draft.${quizId}`;

function readStash(quiz: Quiz): EditorDraft | null {
  const key = stashKey(quiz.id);
  try {
    const stash = JSON.parse(sessionStorage.getItem(key) ?? 'null') as { at: number; draft: EditorDraft } | null;
    if (stash && stash.at > quiz.updatedAt && Array.isArray(stash.draft?.barriers)) return stash.draft;
    sessionStorage.removeItem(key); // older than the server copy, or not a draft
  } catch {
    // Unreadable or storage disabled: nothing to restore.
  }
  return null;
}

type SaveState = 'saved' | 'dirty' | 'saving' | 'error';
interface Issues {
  errors: Issue[];
  warnings: Issue[];
}

function Grip() {
  return (
    <svg className="glyph" viewBox="0 0 16 16" aria-hidden="true" fill="currentColor">
      {[3, 8, 13].flatMap((y) => [5, 11].map((x) => <circle key={`${x}-${y}`} cx={x} cy={y} r="1.5" />))}
    </svg>
  );
}

function QuizEditor({ quiz, hostBlocked }: { quiz: Quiz; hostBlocked: boolean }) {
  const { t, i18n } = useTranslation();
  const navigate = useNavigate();
  const issuesHeadingId = useId();
  const [state, dispatch] = useReducer(editorReducer, quiz, initEditor);
  const [savedRevision, setSavedRevision] = useState(0);
  const [saving, setSaving] = useState(false);
  const [saveFailed, setSaveFailed] = useState(false);
  const [issues, setIssues] = useState<Issues | null>(null);
  const [blocked, setBlocked] = useState(hostBlocked);
  const [actionError, setActionError] = useState<string | null>(null);
  const [stash, setStash] = useState(() => readStash(quiz));
  const [expanded, setExpanded] = useState<ReadonlySet<string>>(() => new Set());
  const [pendingDelete, setPendingDelete] = useState<number | null>(null);
  const [dragFrom, setDragFrom] = useState<number | null>(null);
  const [dragOver, setDragOver] = useState<number | null>(null);

  const dirty = state.revision !== savedRevision;
  const saveState: SaveState = saving ? 'saving' : saveFailed ? 'error' : dirty ? 'dirty' : 'saved';

  const refreshIssues = useCallback(() => {
    api.get<Issues>(`/api/quizzes/${quiz.id}/validate`).then(setIssues, () => setIssues(null));
  }, [quiz.id]);
  useEffect(refreshIssues, [refreshIssues]);

  // In-app navigation asks through the dialog below; hosting saves first and then leaves on purpose.
  const hosting = useRef(false);
  // TeacherLayout reads this before logging out and clears it once the teacher confirms
  // (absent when the editor renders outside the layout).
  const unsaved = useOutletContext<RefObject<boolean> | undefined>();
  const blocker = useBlocker(() => dirty && !hosting.current && unsaved?.current !== false);

  const latest = useRef(state);
  latest.current = state;
  const dirtyRef = useRef(dirty);
  dirtyRef.current = dirty;
  const writeStash = useCallback(() => {
    try {
      sessionStorage.setItem(stashKey(quiz.id), JSON.stringify({ at: Date.now(), draft: latest.current.draft }));
    } catch {
      // Storage full or disabled: the leave prompts still guard the draft.
    }
  }, [quiz.id]);
  const dropStash = useCallback(() => {
    try {
      sessionStorage.removeItem(stashKey(quiz.id));
    } catch {
      // Storage disabled.
    }
  }, [quiz.id]);
  // Debounced while typing; flushed when the editor unmounts dirty (the 401 redirect).
  useEffect(() => {
    if (!dirty) return;
    const timer = setTimeout(writeStash, 300);
    return () => clearTimeout(timer);
  }, [dirty, state.revision, writeStash]);
  useEffect(
    () => () => {
      if (dirtyRef.current) writeStash();
    },
    [writeStash],
  );
  useEffect(() => {
    if (!unsaved) return;
    unsaved.current = dirty;
    return () => {
      unsaved.current = false;
    };
  }, [unsaved, dirty]);

  // A reload or tab close shows the browser's own "leave site?" prompt; no custom text is possible there.
  useEffect(() => {
    if (!dirty) return;
    const warn = (e: BeforeUnloadEvent) => e.preventDefault();
    window.addEventListener('beforeunload', warn);
    return () => window.removeEventListener('beforeunload', warn);
  }, [dirty]);

  async function save(): Promise<boolean> {
    const revision = state.revision; // edits made while saving stay dirty
    setSaving(true);
    setActionError(null);
    try {
      await api.put(`/api/quizzes/${quiz.id}`, toQuizInput(state.draft));
      setSavedRevision((cur) => Math.max(cur, revision));
      if (latest.current.revision === revision) dropStash();
      setSaveFailed(false);
      setBlocked(false);
      refreshIssues();
      return true;
    } catch (err) {
      setSaveFailed(true);
      setActionError(errorText(err instanceof ApiError ? err.code : 'unknown'));
      return false;
    } finally {
      setSaving(false);
    }
  }

  async function host() {
    setActionError(null);
    if (dirty && !(await save())) return;
    try {
      const { sessionId } = await api.post<{ sessionId: string; pin: string }>('/api/sessions', { quizId: quiz.id });
      hosting.current = true;
      navigate(`/teacher/session/${sessionId}`);
    } catch (err) {
      if (err instanceof ApiError && err.code === 'quiz_invalid') {
        setIssues((cur) => ({ errors: (err.issues ?? []) as Issue[], warnings: cur?.warnings ?? [] }));
        setBlocked(true);
      } else {
        setActionError(errorText(err instanceof ApiError ? err.code : 'unknown'));
      }
    }
  }

  const toggleBackups = (key: string, open?: boolean) =>
    setExpanded((cur) => {
      const next = new Set(cur);
      if (open ?? !next.has(key)) next.add(key);
      else next.delete(key);
      return next;
    });

  const issueText = (code: string) => (i18n.exists(`issues.${code}`) ? t(`issues.${code}`) : t('errors.unknown'));

  const issueList = (list: Issue[], kind: 'error' | 'warning') => (
    <ul className="issue-list">
      {list.map((issue, i) => (
        <li key={i} data-testid={`issue-${issue.code}`} data-kind={kind}>
          {issueText(issue.code)}
          {issue.barrierIndex !== undefined && (
            <>
              {' '}
              <a href={`#barrier-${issue.barrierIndex}`}>{t('editor.barrier', { n: issue.barrierIndex + 1 })}</a>
            </>
          )}
        </li>
      ))}
    </ul>
  );

  const { draft } = state;
  const { barriers } = draft;
  const setting = (field: 'raceLimitMin' | 'penaltyS' | 'barrierCount', testId: string, min: number, max: number) => (
    <input
      type="number"
      inputMode="numeric"
      min={min}
      max={max}
      step={1}
      data-testid={testId}
      value={draft.settings[field]}
      onChange={(e) => dispatch({ type: 'setSetting', field, value: e.target.value })}
    />
  );

  return (
    <div className="editor">
      <div className="editor-bar">
        <Link className="editor-back" to="/teacher">
          {t('editor.back')}
        </Link>
        <span className="editor-status" data-testid="editor-save-status" data-state={saveState} role="status">
          {saveState === 'saved' && <Tick />}
          {t(`editor.saveStatus.${saveState}`)}
        </span>
        <Button data-testid="editor-host" disabled={saving} onClick={host}>
          {t('editor.host')}
        </Button>
        <Button variant="primary" className="editor-save" data-testid="editor-save" disabled={saving} onClick={save}>
          {t('editor.save')}
        </Button>
      </div>
      {actionError && (
        <p className="form-error" role="alert">
          {actionError}
        </p>
      )}

      <section className="panel editor-quiz">
        <Field label={t('editor.titleLabel')}>
          <input
            data-testid="editor-title"
            maxLength={200}
            value={draft.title}
            onChange={(e) => dispatch({ type: 'setTitle', title: e.target.value })}
          />
        </Field>
        <fieldset className="editor-rules">
          <legend className="t-label">{t('editor.rules')}</legend>
          <div className="editor-rules-row">
            <Field label={t('editor.raceLimit')} hint={t('editor.raceLimitHint')}>
              {setting('raceLimitMin', 'editor-race-limit', 1, 60)}
            </Field>
            <Field label={t('editor.penalty')} hint={t('editor.penaltyHint')}>
              {setting('penaltyS', 'editor-penalty', 0, 60)}
            </Field>
            <Field label={t('editor.barrierCount')} hint={t('editor.barrierCountHint')}>
              {setting('barrierCount', 'editor-barrier-count', 5, 30)}
            </Field>
          </div>
        </fieldset>
      </section>

      <div className="editor-body">
        <section className="panel editor-issues" data-testid="editor-issues" aria-labelledby={issuesHeadingId}>
          {blocked && (
            <p className="form-error" role="alert">
              {errorText('quiz_invalid')}
            </p>
          )}
          {dirty && <p className="editor-muted">{t('editor.issuesStale')}</p>}
          {issues && issues.errors.length === 0 && issues.warnings.length === 0 ? (
            <p className="editor-ready" id={issuesHeadingId}>
              <Tick />
              <span>{t('editor.noIssues')}</span>
            </p>
          ) : (
            <>
              {(!issues || issues.errors.length > 0) && (
                <h2 className="t-label" id={issuesHeadingId}>
                  {t('editor.issuesTitle')}
                </h2>
              )}
              {issues && issues.errors.length > 0 && issueList(issues.errors, 'error')}
              {issues && issues.warnings.length > 0 && (
                <>
                  <h2 className="t-label" id={issues.errors.length === 0 ? issuesHeadingId : undefined}>
                    {t('editor.warningsTitle')}
                  </h2>
                  {issueList(issues.warnings, 'warning')}
                </>
              )}
            </>
          )}
        </section>

        <div className="editor-barriers">
          <h2 className="t-title">{t('editor.barriers', { n: barriers.length })}</h2>
          {barriers.map((barrier, b) => {
            const open = expanded.has(barrier.key);
            return (
              <section
                key={barrier.key}
                className="panel barrier"
                id={`barrier-${b}`}
                data-testid={`barrier-${b}`}
                data-drag-over={dragFrom !== null && dragOver === b && dragFrom !== b ? 'true' : undefined}
                onDragOver={(e) => {
                  if (dragFrom === null) return;
                  e.preventDefault();
                  if (dragOver !== b) setDragOver(b);
                }}
                onDrop={(e) => {
                  e.preventDefault();
                  if (dragFrom !== null) dispatch({ type: 'moveBarrier', from: dragFrom, to: b });
                  setDragFrom(null);
                  setDragOver(null);
                }}
              >
                <header className="barrier-head">
                  <span
                    className="barrier-grip"
                    draggable
                    aria-hidden="true"
                    title={t('editor.dragHandle')}
                    onDragStart={(e) => {
                      e.dataTransfer.setData('text/plain', String(b));
                      const section = e.currentTarget.closest('section');
                      if (section) e.dataTransfer.setDragImage(section, 0, 0);
                      setDragFrom(b);
                    }}
                    onDragEnd={() => {
                      setDragFrom(null);
                      setDragOver(null);
                    }}
                  >
                    <Grip />
                  </span>
                  <h3 className="t-title barrier-title">{t('editor.barrier', { n: b + 1 })}</h3>
                  <Button
                    className="btn-sm"
                    data-testid={`barrier-${b}-up`}
                    disabled={b === 0}
                    onClick={() => dispatch({ type: 'moveBarrier', from: b, to: b - 1 })}
                  >
                    {t('editor.moveUp')}
                  </Button>
                  <Button
                    className="btn-sm"
                    data-testid={`barrier-${b}-down`}
                    disabled={b === barriers.length - 1}
                    onClick={() => dispatch({ type: 'moveBarrier', from: b, to: b + 1 })}
                  >
                    {t('editor.moveDown')}
                  </Button>
                  <Button
                    variant="danger"
                    className="btn-sm"
                    data-testid={`barrier-${b}-delete`}
                    onClick={() => setPendingDelete(b)}
                  >
                    {t('editor.deleteBarrier')}
                  </Button>
                </header>
                <QuestionFields
                  qref={{ barrier: b, backup: null }}
                  q={barrier.primary}
                  label={t('editor.primary')}
                  dispatch={dispatch}
                />
                <div className="barrier-backups">
                  <button
                    type="button"
                    className="backups-toggle"
                    data-testid={`barrier-${b}-backups-toggle`}
                    aria-expanded={open}
                    onClick={() => toggleBackups(barrier.key)}
                  >
                    <svg className="glyph backups-chevron" viewBox="0 0 16 16" aria-hidden="true">
                      <path d="M6 3l5 5-5 5" fill="none" stroke="currentColor" strokeWidth="2.5" />
                    </svg>
                    {t('editor.backups', { n: barrier.backups.length })}
                  </button>
                  <Button
                    className="btn-sm"
                    data-testid={`barrier-${b}-add-backup`}
                    disabled={barrier.backups.length >= MAX_BACKUPS}
                    onClick={() => {
                      dispatch({ type: 'addBackup', barrier: b });
                      toggleBackups(barrier.key, true);
                    }}
                  >
                    {t('editor.addBackup')}
                  </Button>
                </div>
                {open &&
                  barrier.backups.map((backup, j) => (
                    <QuestionFields
                      key={backup.id}
                      qref={{ barrier: b, backup: j }}
                      q={backup}
                      label={t('editor.backup', { n: j + 1 })}
                      dispatch={dispatch}
                      onDelete={() => dispatch({ type: 'deleteBackup', barrier: b, backup: j })}
                    />
                  ))}
              </section>
            );
          })}
          <Button
            className="editor-add"
            data-testid="editor-add-barrier"
            disabled={barriers.length >= MAX_BARRIERS}
            onClick={() => dispatch({ type: 'addBarrier' })}
          >
            {t('editor.addBarrier')}
          </Button>
        </div>
      </div>

      <ConfirmDialog
        open={pendingDelete !== null}
        danger
        title={t('editor.deleteBarrierTitle', { n: (pendingDelete ?? 0) + 1 })}
        body={t('editor.deleteBarrierBody')}
        confirmLabel={t('editor.deleteBarrier')}
        onConfirm={() => {
          if (pendingDelete !== null) dispatch({ type: 'deleteBarrier', barrier: pendingDelete });
          setPendingDelete(null);
        }}
        onCancel={() => setPendingDelete(null)}
      />
      <ConfirmDialog
        open={blocker.state === 'blocked'}
        danger
        title={t('editor.leaveTitle')}
        body={t('editor.leaveBody')}
        confirmLabel={t('editor.leaveConfirm')}
        onConfirm={() => {
          // The teacher chose to drop the edits: no stash, no restore offer later.
          dirtyRef.current = false;
          dropStash();
          blocker.proceed?.();
        }}
        onCancel={() => blocker.reset?.()}
      />
      <ConfirmDialog
        open={stash !== null}
        title={t('editor.restoreTitle')}
        body={t('editor.restoreBody')}
        confirmLabel={t('editor.restoreConfirm')}
        cancelLabel={t('editor.restoreDiscard')}
        onConfirm={() => {
          if (stash) dispatch({ type: 'restore', draft: stash });
          setStash(null);
        }}
        onCancel={() => {
          dropStash();
          setStash(null);
        }}
      />
    </div>
  );
}
