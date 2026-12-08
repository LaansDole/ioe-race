import type { QuestionType } from '@ioe-race/shared';
import type { Dispatch } from 'react';
import { useTranslation } from 'react-i18next';
import { Button } from '../ui/Button';
import { Field } from '../ui/Field';
import {
  MAX_OPTIONS,
  MAX_PROMPT,
  MIN_OPTIONS,
  questionKey,
  type DraftQuestion,
  type EditorAction,
  type QuestionRef,
} from './editorState';

const TYPES: readonly QuestionType[] = ['mc', 'tf', 'fill', 'order'];

/** A struck tick: the mark that travels with go-green (Mark, Not Hue Rule). */
export function Tick() {
  return (
    <svg className="glyph" viewBox="0 0 16 16" aria-hidden="true">
      <path d="M3 8.5l3.5 3.5L13 4.5" fill="none" stroke="currentColor" strokeWidth="2.5" />
    </svg>
  );
}

function Cross() {
  return (
    <svg className="glyph" viewBox="0 0 16 16" aria-hidden="true">
      <path d="M4 4l8 8M12 4l-8 8" fill="none" stroke="currentColor" strokeWidth="2.5" />
    </svg>
  );
}

export function QuestionFields({
  qref,
  q,
  label,
  dispatch,
  onDelete,
}: {
  qref: QuestionRef;
  q: DraftQuestion;
  label: string;
  dispatch: Dispatch<EditorAction>;
  onDelete?: () => void;
}) {
  const { t } = useTranslation();
  const k = questionKey(qref);
  return (
    <div className="question">
      <h4 className="t-label question-label">{label}</h4>
      <div className="question-row">
        <Field label={t('editor.type')}>
          <select
            data-testid={`q-${k}-type`}
            value={q.type}
            onChange={(e) => dispatch({ type: 'setType', q: qref, qType: e.target.value as QuestionType })}
          >
            {TYPES.map((type) => (
              <option key={type} value={type}>
                {t(`editor.types.${type}`)}
              </option>
            ))}
          </select>
        </Field>
        <Field label={t('editor.timer')}>
          <input
            type="number"
            inputMode="numeric"
            min={5}
            max={300}
            step={1}
            data-testid={`q-${k}-timer`}
            value={q.timer}
            onChange={(e) => dispatch({ type: 'setTimer', q: qref, value: e.target.value })}
          />
        </Field>
        {onDelete && (
          <Button className="question-delete" data-testid={`q-${k}-delete`} onClick={onDelete}>
            {t('editor.deleteBackup')}
          </Button>
        )}
      </div>
      <Field label={t('editor.prompt')}>
        <textarea
          rows={2}
          maxLength={MAX_PROMPT}
          data-testid={`q-${k}-prompt`}
          value={q.prompt}
          onChange={(e) => dispatch({ type: 'setPrompt', q: qref, prompt: e.target.value })}
        />
      </Field>
      {q.type === 'mc' && (
        <div className="field" role="group" aria-label={t('editor.options')}>
          <span className="t-label field-label">{t('editor.options')}</span>
          <ul className="options">
            {q.options.map((option, i) => {
              const key = 'ABCD'[i];
              const correct = q.correctOptionId === option.id;
              return (
                <li key={option.id} className="option" data-correct={correct ? 'true' : undefined}>
                  <span className="option-key t-numeral" aria-hidden="true">
                    {correct ? <Tick /> : key}
                  </span>
                  <input
                    type="radio"
                    name={`correct-${q.id}`}
                    data-testid={`q-${k}-opt-${i}-correct`}
                    checked={correct}
                    aria-label={t('editor.correct', { key })}
                    onChange={() => dispatch({ type: 'markCorrect', q: qref, index: i })}
                  />
                  <input
                    data-testid={`q-${k}-opt-${i}`}
                    aria-label={t('editor.option', { key })}
                    maxLength={300}
                    value={option.text}
                    onChange={(e) => dispatch({ type: 'setOption', q: qref, index: i, text: e.target.value })}
                  />
                  <Button
                    className="option-remove"
                    data-testid={`q-${k}-opt-${i}-remove`}
                    aria-label={t('editor.removeOption', { key })}
                    disabled={q.options.length <= MIN_OPTIONS}
                    onClick={() => dispatch({ type: 'removeOption', q: qref, index: i })}
                  >
                    <Cross />
                  </Button>
                </li>
              );
            })}
          </ul>
          <Button
            className="btn-sm option-add"
            data-testid={`q-${k}-opt-add`}
            disabled={q.options.length >= MAX_OPTIONS}
            onClick={() => dispatch({ type: 'addOption', q: qref })}
          >
            {t('editor.addOption')}
          </Button>
        </div>
      )}
      {q.type === 'tf' && (
        <div className="field" role="group" aria-label={t('editor.tfAnswer')}>
          <span className="t-label field-label">{t('editor.tfAnswer')}</span>
          <div className="toggle">
            {([true, false] as const).map((value) => (
              <Button
                key={String(value)}
                data-testid={`q-${k}-tf-${value}`}
                aria-pressed={q.tfValue === value}
                onClick={() => dispatch({ type: 'setTf', q: qref, value })}
              >
                {t(value ? 'editor.tfTrue' : 'editor.tfFalse')}
              </Button>
            ))}
          </div>
        </div>
      )}
      {q.type === 'fill' && (
        <Field label={t('editor.accepted')} hint={t('editor.acceptedHint')}>
          <textarea
            rows={3}
            spellCheck={false}
            data-testid={`q-${k}-accepted`}
            value={q.accepted}
            onChange={(e) => dispatch({ type: 'setAccepted', q: qref, text: e.target.value })}
          />
        </Field>
      )}
      {q.type === 'order' && (
        <Field label={t('editor.order')} hint={t('editor.orderHint')}>
          <textarea
            rows={3}
            spellCheck={false}
            data-testid={`q-${k}-order`}
            value={q.order}
            onChange={(e) => dispatch({ type: 'setOrder', q: qref, text: e.target.value })}
          />
        </Field>
      )}
    </div>
  );
}
