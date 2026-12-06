import type { DiscoveryQuestion } from '@blinkera/domain/business-discovery';
import {
  discoveryOptionLabel,
  discoveryQuestionPrompt,
  discoveryQuestionWhy,
  type TranslateFn
} from '@/lib/i18n/discovery-labels';
import { answerDiscoveryAction } from '@/lib/server/discovery-actions';

export function DiscoveryTurnComposer({
  t,
  sessionId,
  question,
  suggestedChips = []
}: {
  t: TranslateFn;
  sessionId: string;
  question: DiscoveryQuestion;
  suggestedChips?: string[];
}) {
  const options = question.options && question.options.length > 0
    ? question.options
    : suggestedChips;

  return (
    <form action={answerDiscoveryAction} className="discovery-composer">
      <div className="discovery-bubble discovery-bubble-ai">
        <p className="discovery-bubble-text">
          {discoveryQuestionPrompt(t, question.id, question.prompt)}
        </p>
        <p className="discovery-bubble-meta">
          {t('why')}: {discoveryQuestionWhy(t, question.id, question.whyItMatters)}
        </p>
      </div>

      <input type="hidden" name="sessionId" value={sessionId} />
      <input type="hidden" name="questionId" value={question.id} />
      <input type="hidden" name="question" value={question.prompt} />
      <input type="hidden" name="dimension" value={question.dimension} />

      {options.length > 0 ? (
        <div className="discovery-chips" role="group" aria-label={t('answer')}>
          {options.map((option) => (
            <button
              key={option}
              className="discovery-chip"
              type="submit"
              name="answer"
              value={option}
            >
              {discoveryOptionLabel(t, question.id, option)}
            </button>
          ))}
          <button
            className="discovery-chip discovery-chip-muted"
            type="submit"
            name="answer"
            value={t('dontKnowValue')}
          >
            {t('dontKnow')}
          </button>
        </div>
      ) : null}

      <label className="discovery-free-text">
        <span>{t('answer')}</span>
        <textarea
          name="answer"
          rows={3}
          maxLength={2000}
          placeholder={t('freeTextPlaceholder')}
          required={options.length === 0}
        />
      </label>

      <div className="discovery-composer-actions">
        <button className="primary" type="submit">{t('saveAnswer')}</button>
        <button
          className="ghost"
          type="submit"
          name="answer"
          value={t('dontKnowValue')}
        >
          {t('dontKnow')}
        </button>
        {!question.essential ? (
          <button className="ghost" type="submit" name="skipped" value="1">{t('skip')}</button>
        ) : null}
      </div>
    </form>
  );
}
