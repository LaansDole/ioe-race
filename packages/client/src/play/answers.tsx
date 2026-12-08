import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import type { AnswerInput, PublicQuestion } from '@ioe-race/shared';
import { orderValue, toggleChip } from './answerDraft';

export interface AnswerProps {
  question: PublicQuestion;
  value: AnswerInput | null;
  onChange(value: AnswerInput | null): void;
  disabled: boolean;
}

/** Selecting only changes the draft; `play-submit` is the one submit control. */
function OptionRow({
  testId,
  optionId,
  keyLabel,
  text,
  selected,
  disabled,
  onSelect,
}: {
  testId: string;
  optionId?: string;
  keyLabel: string;
  text: string;
  selected: boolean;
  disabled: boolean;
  onSelect(): void;
}) {
  return (
    <button
      type="button"
      className="answer-option"
      data-testid={testId}
      data-option-id={optionId}
      aria-pressed={selected}
      disabled={disabled}
      onClick={onSelect}
    >
      <span className="answer-key t-numeral" aria-hidden="true">
        {keyLabel}
      </span>
      <span className="t-title">{text}</span>
    </button>
  );
}

export function McAnswer({ question, value, onChange, disabled }: AnswerProps) {
  return (
    <div className="answer-list">
      {question.options.map((option, i) => (
        <OptionRow
          key={option.id}
          testId={`mc-option-${i}`}
          optionId={option.id}
          keyLabel={'ABCD'[i]}
          text={option.text}
          selected={value?.type === 'mc' && value.optionId === option.id}
          disabled={disabled}
          onSelect={() => onChange({ type: 'mc', optionId: option.id })}
        />
      ))}
    </div>
  );
}

export function TfAnswer({ value, onChange, disabled }: AnswerProps) {
  const { t } = useTranslation();
  return (
    <div className="answer-list">
      {([true, false] as const).map((choice) => (
        <OptionRow
          key={String(choice)}
          testId={choice ? 'tf-true' : 'tf-false'}
          keyLabel={t(choice ? 'play.tf.trueKey' : 'play.tf.falseKey')}
          text={t(choice ? 'play.tf.true' : 'play.tf.false')}
          selected={value?.type === 'tf' && value.value === choice}
          disabled={disabled}
          onSelect={() => onChange({ type: 'tf', value: choice })}
        />
      ))}
    </div>
  );
}

export function FillAnswer({ onChange, disabled }: AnswerProps) {
  const { t } = useTranslation();
  const [text, setText] = useState('');
  return (
    <input
      className="fill-input t-title"
      data-testid="fill-input"
      aria-label={t('play.fillLabel')}
      autoCapitalize="off"
      autoComplete="off"
      autoCorrect="off"
      spellCheck={false}
      enterKeyHint="send"
      value={text}
      readOnly={disabled}
      onChange={(e) => {
        const next = e.target.value;
        setText(next);
        onChange(next.trim() === '' ? null : { type: 'fill', text: next });
      }}
    />
  );
}

export function OrderAnswer({ question, onChange, disabled }: AnswerProps) {
  const { t } = useTranslation();
  const [rail, setRail] = useState<number[]>([]);

  function toggle(chip: number) {
    const next = toggleChip(rail, chip);
    setRail(next);
    onChange(orderValue(question.chips, next));
  }

  return (
    <div className="order">
      <div className="order-rail" data-testid="order-rail" role="group" aria-label={t('play.orderRail')}>
        {rail.length === 0 && <span className="order-hint">{t('play.orderHint')}</span>}
        {rail.map((chip, p) => (
          <button
            key={chip}
            type="button"
            className="chip t-title"
            data-testid={`order-rail-chip-${p}`}
            disabled={disabled}
            onClick={() => toggle(chip)}
          >
            {question.chips[chip]}
          </button>
        ))}
      </div>
      <div className="order-tray">
        {question.chips.map((word, i) => {
          const used = rail.includes(i);
          return (
            <button
              key={i}
              type="button"
              className="chip t-title"
              data-testid={`order-chip-${i}`}
              data-used={String(used)}
              disabled={used || disabled}
              onClick={() => toggle(i)}
            >
              <span>{word}</span>
            </button>
          );
        })}
      </div>
    </div>
  );
}
