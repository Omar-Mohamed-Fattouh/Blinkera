'use client';

import { useEffect, useState } from 'react';
import { LoadingSkeleton } from '@/components/LoadingSkeleton';
import { useTranslations } from 'next-intl';
import {
  getCategorySlug,
  industryCategories,
  industryCategorySchema
} from '@blinkera/domain/categories';
import {
  requestDraftListResponseSchema,
  savedRequestDraftSchema,
  type SavedRequestDraft
} from '@blinkera/contracts/requests';
import { buildRequirementDraft, type RequirementDraft } from '@blinkera/domain/requirements';
import { categoryLabel } from '@/lib/i18n/marketplace-labels';
import { ToastMessage } from '@/components/ToastMessage';

type FormState = {
  category: (typeof industryCategories)[number];
  customerObjective: string;
  businessContext: string;
  budgetRange: string;
  timeline: string;
  requiredCapabilities: string;
};

export default function RequirementStudio() {
  const t = useTranslations('RequirementStudio');
  const tLabels = useTranslations('MarketplaceLabels');
  const [form, setForm] = useState<FormState>({
    category: 'Other',
    customerObjective: '',
    businessContext: '',
    budgetRange: '',
    timeline: '',
    requiredCapabilities: ''
  });

  const [result, setResult] = useState<RequirementDraft | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [draftScope, setDraftScope] = useState<'browser' | 'organization'>('browser');
  const [savedDrafts, setSavedDrafts] = useState<SavedRequestDraft[]>([]);
  const [draftsLoading, setDraftsLoading] = useState(true);
  const [draftsError, setDraftsError] = useState<string | null>(null);
  const [saveMessage, setSaveMessage] = useState<string | null>(null);

  useEffect(() => {
    let active = true;

    async function loadDrafts() {
      try {
        const response = await fetch('/api/requests/drafts', { cache: 'no-store' });
        const payload: unknown = await response.json();
        if (!response.ok) {
          throw new Error(
            typeof payload === 'object' && payload !== null && 'error' in payload &&
              typeof payload.error === 'string'
              ? payload.error
              : t('loadDraftsFailed')
          );
        }

        const parsed = requestDraftListResponseSchema.safeParse(payload);
        if (!parsed.success) {
          throw new Error(t('invalidDraftsResponse'));
        }
        if (active) {
          setSavedDrafts(parsed.data.drafts);
          setDraftScope(parsed.data.scope);
        }
      } catch (loadError) {
        if (active) {
          setDraftsError(loadError instanceof Error ? loadError.message : t('loadDraftsFailed'));
        }
      } finally {
        if (active) {
          setDraftsLoading(false);
        }
      }
    }

    void loadDrafts();
    return () => {
      active = false;
    };
  }, [t]);

  function updateForm<K extends keyof FormState>(field: K, value: FormState[K]) {
    setForm((current) => ({ ...current, [field]: value }));
    setResult(null);
    setSaveMessage(null);
  }

  function handleSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setLoading(true);
    setError(null);

    try {
      const payload = buildRequirementDraft({
        category: form.category,
        customerObjective: form.customerObjective,
        businessContext: form.businessContext,
        budgetRange: form.budgetRange,
        timeline: form.timeline,
        requiredCapabilities: form.requiredCapabilities
          .split(',')
          .map((item) => item.trim())
          .filter(Boolean)
      });

      setResult(payload);
    } catch (submitError) {
      setError(submitError instanceof Error ? submitError.message : t('unknownError'));
    } finally {
      setLoading(false);
    }
  }

  async function handleSaveDraft() {
    setLoading(true);
    setError(null);
    setSaveMessage(null);

    try {
      const response = await fetch('/api/requests/drafts', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          category: form.category,
          customerObjective: form.customerObjective,
          businessContext: form.businessContext,
          budgetRange: form.budgetRange,
          timeline: form.timeline,
          requiredCapabilities: form.requiredCapabilities
            .split(',')
            .map((item) => item.trim())
            .filter(Boolean)
        })
      });
      const payload: unknown = await response.json();

      if (!response.ok) {
        throw new Error(
          typeof payload === 'object' && payload !== null && 'error' in payload &&
            typeof payload.error === 'string'
            ? payload.error
            : t('saveFailed')
        );
      }

      const responseDraft = typeof payload === 'object' && payload !== null && 'draft' in payload
        ? savedRequestDraftSchema.safeParse(payload.draft)
        : null;
      if (!responseDraft?.success) {
        throw new Error(t('invalidSavedResponse'));
      }

      setSavedDrafts((current) => [responseDraft.data, ...current]);
      setSaveMessage(t('draftSaved'));
    } catch (saveError) {
      setError(saveError instanceof Error ? saveError.message : t('saveFailed'));
    } finally {
      setLoading(false);
    }
  }

  function handleCategoryChange(value: string) {
    const category = industryCategorySchema.safeParse(value);
    if (!category.success) {
      setError(t('chooseCategory'));
      return;
    }
    updateForm('category', category.data);
  }

  return (
    <div className="stack">
      <section className="split-2">
        <div className="panel form-panel">
          <h2>{t('intakeTitle')}</h2>
          <form onSubmit={handleSubmit}>
            <div className="field">
              <label htmlFor="category">{t('category')}</label>
              <select
                id="category"
                value={form.category}
                onChange={(event) => handleCategoryChange(event.target.value)}
              >
                {industryCategories.map((option) => (
                  <option key={option} value={option}>
                    {categoryLabel(tLabels, getCategorySlug(option), option)}
                  </option>
                ))}
              </select>
            </div>

            <div className="field">
              <label htmlFor="customerObjective">{t('customerObjective')}</label>
              <textarea
                id="customerObjective"
                placeholder={t('customerObjectivePlaceholder')}
                value={form.customerObjective}
                onChange={(event) => updateForm('customerObjective', event.target.value)}
                required
                minLength={12}
                maxLength={500}
              />
            </div>

            <div className="field">
              <label htmlFor="businessContext">{t('businessContext')}</label>
              <textarea
                id="businessContext"
                placeholder={t('businessContextPlaceholder')}
                value={form.businessContext}
                onChange={(event) => updateForm('businessContext', event.target.value)}
                maxLength={800}
              />
            </div>

            <div className="row">
              <div className="field">
                <label htmlFor="budgetRange">{t('budgetRange')}</label>
                <input
                  id="budgetRange"
                  placeholder={t('optional')}
                  value={form.budgetRange}
                  onChange={(event) => updateForm('budgetRange', event.target.value)}
                  maxLength={80}
                />
              </div>
              <div className="field">
                <label htmlFor="timeline">{t('timeline')}</label>
                <input
                  id="timeline"
                  placeholder={t('optional')}
                  value={form.timeline}
                  onChange={(event) => updateForm('timeline', event.target.value)}
                  maxLength={80}
                />
              </div>
            </div>

            <div className="field">
              <label htmlFor="requiredCapabilities">{t('requiredCapabilities')}</label>
              <textarea
                id="requiredCapabilities"
                placeholder={t('capabilitiesPlaceholder')}
                value={form.requiredCapabilities}
                onChange={(event) => updateForm('requiredCapabilities', event.target.value)}
                maxLength={500}
              />
            </div>

            <div className="actions">
              <button type="button" className="ghost" onClick={() => {
                setForm({
                  category: 'Other',
                  customerObjective: '',
                  businessContext: '',
                  budgetRange: '',
                  timeline: '',
                  requiredCapabilities: ''
                });
                setResult(null);
                setError(null);
                setSaveMessage(null);
              }}>{t('clearForm')}</button>
              <button className="primary" type="submit" disabled={loading}>
                {loading ? t('checking') : t('reviewDraft')}
              </button>
            </div>
          </form>

          {error ? <ToastMessage kind="error">{error}</ToastMessage> : null}
          {saveMessage ? <ToastMessage kind="success" message={saveMessage} /> : null}
        </div>

        <div className="panel form-panel" aria-live="polite">
          <h2>{t('previewTitle')}</h2>
          <p className="notice">{t('previewNotice')}</p>
          {result ? (
            <>
              <p className="badge">{t('unpublishedBadge')}</p>
              <h3>{categoryLabel(tLabels, getCategorySlug(result.category), result.category)}</h3>
              <p>{result.customerObjective}</p>
              {result.businessContext ? <p className="muted">{result.businessContext}</p> : null}
              {result.budgetRange ? <p><strong>{t('budgetLabel')}</strong> {result.budgetRange}</p> : null}
              {result.timeline ? <p><strong>{t('timelineLabel')}</strong> {result.timeline}</p> : null}
              {result.requiredCapabilities.length > 0 ? (
                <>
                  <h4>{t('capabilitiesHeading')}</h4>
                  <ul className="tag-list">
                    {result.requiredCapabilities.map((item) => <li key={item} className="tag">{item}</li>)}
                  </ul>
                </>
              ) : null}
              {result.openQuestions.length > 0 ? (
                <>
                  <h4>{t('detailsHeading')}</h4>
                  <ul className="summary-list">
                    {result.openQuestions.map((item) => <li key={item}>{item}</li>)}
                  </ul>
                </>
              ) : <p className="muted">{t('noMissingDetails')}</p>}
              <div className="actions">
                <button className="primary" type="button" onClick={handleSaveDraft} disabled={loading}>
                  {loading ? t('saving') : t('saveDraft')}
                </button>
              </div>
            </>
          ) : (
            <p className="muted">{t('completeFormHint')}</p>
          )}
        </div>
      </section>

      <section className="panel form-panel">
        <h2>{t('savedTitle')}</h2>
        <p className="muted">
          {draftScope === 'organization' ? t('savedOrgScope') : t('savedBrowserScope')}
        </p>
        {draftsLoading ? <LoadingSkeleton label={t('loadingDrafts')} variant="compact" /> : null}
        {draftsError ? <ToastMessage kind="error">{draftsError}</ToastMessage> : null}
        {!draftsLoading && !draftsError && savedDrafts.length === 0
          ? <p className="muted">{t('emptyDrafts')}</p>
          : null}
        {savedDrafts.length > 0 ? (
          <ul className="summary-list">
            {savedDrafts.map((draft) => (
              <li key={draft.id}>
                <strong>
                  {industryCategorySchema.safeParse(draft.category).success
                    ? categoryLabel(
                        tLabels,
                        getCategorySlug(draft.category as (typeof industryCategories)[number]),
                        draft.category
                      )
                    : draft.category}
                </strong>
                <span> — {draft.customerObjective}</span>
                <span className="muted"> · {draft.status.replaceAll('_', ' ')}</span>
              </li>
            ))}
          </ul>
        ) : null}
      </section>
    </div>
  );
}
