'use client';

import { useEffect, useState } from 'react';
import { industryCategories, industryCategorySchema } from '@blinkera/domain/categories';
import {
  requestDraftListResponseSchema,
  savedRequestDraftSchema,
  type SavedRequestDraft
} from '@blinkera/contracts/requests';
import { buildRequirementDraft, type RequirementDraft } from '@blinkera/domain/requirements';

type FormState = {
  category: (typeof industryCategories)[number];
  customerObjective: string;
  businessContext: string;
  budgetRange: string;
  timeline: string;
  requiredCapabilities: string;
};

export default function RequirementStudio() {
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
              : 'Your saved drafts could not be loaded.'
          );
        }

        const parsed = requestDraftListResponseSchema.safeParse(payload);
        if (!parsed.success) {
          throw new Error('The saved drafts response was not valid.');
        }
        if (active) {
          setSavedDrafts(parsed.data.drafts);
          setDraftScope(parsed.data.scope);
        }
      } catch (loadError) {
        if (active) {
          setDraftsError(loadError instanceof Error ? loadError.message : 'Your saved drafts could not be loaded.');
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
  }, []);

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
      setError(submitError instanceof Error ? submitError.message : 'Unknown error');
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
            : 'The request draft could not be saved.'
        );
      }

      const responseDraft = typeof payload === 'object' && payload !== null && 'draft' in payload
        ? savedRequestDraftSchema.safeParse(payload.draft)
        : null;
      if (!responseDraft?.success) {
        throw new Error('The saved draft response was not valid.');
      }

      setSavedDrafts((current) => [responseDraft.data, ...current]);
      setSaveMessage('Draft saved. It has not been shared with providers.');
    } catch (saveError) {
      setError(saveError instanceof Error ? saveError.message : 'The request draft could not be saved.');
    } finally {
      setLoading(false);
    }
  }

  function handleCategoryChange(value: string) {
    const category = industryCategorySchema.safeParse(value);
    if (!category.success) {
      setError('Choose a supported industry category.');
      return;
    }
    updateForm('category', category.data);
  }

  return (
    <div className="stack">
      <section className="split-2">
        <div className="panel form-panel">
          <h2>Request intake</h2>
          <form onSubmit={handleSubmit}>
            <div className="field">
              <label htmlFor="category">Industry category</label>
              <select
                id="category"
                value={form.category}
                onChange={(event) => handleCategoryChange(event.target.value)}
              >
                {industryCategories.map((option) => (
                  <option key={option} value={option}>{option}</option>
                ))}
              </select>
            </div>

            <div className="field">
              <label htmlFor="customerObjective">Customer objective</label>
              <textarea
                id="customerObjective"
                placeholder="For example: source recyclable packaging for a new product line."
                value={form.customerObjective}
                onChange={(event) => updateForm('customerObjective', event.target.value)}
                required
                minLength={12}
                maxLength={500}
              />
            </div>

            <div className="field">
              <label htmlFor="businessContext">Business context</label>
              <textarea
                id="businessContext"
                placeholder="Share relevant constraints, background, or intended users."
                value={form.businessContext}
                onChange={(event) => updateForm('businessContext', event.target.value)}
                maxLength={800}
              />
            </div>

            <div className="row">
              <div className="field">
                <label htmlFor="budgetRange">Budget range</label>
                <input
                  id="budgetRange"
                  placeholder="Optional"
                  value={form.budgetRange}
                  onChange={(event) => updateForm('budgetRange', event.target.value)}
                  maxLength={80}
                />
              </div>
              <div className="field">
                <label htmlFor="timeline">Timeline</label>
                <input
                  id="timeline"
                  placeholder="Optional"
                  value={form.timeline}
                  onChange={(event) => updateForm('timeline', event.target.value)}
                  maxLength={80}
                />
              </div>
            </div>

            <div className="field">
              <label htmlFor="requiredCapabilities">Required capabilities</label>
              <textarea
                id="requiredCapabilities"
                placeholder="Optional; separate capabilities with commas."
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
              }}>Clear form</button>
              <button className="primary" type="submit" disabled={loading}>
                {loading ? 'Checking…' : 'Review draft'}
              </button>
            </div>
          </form>

          {error ? <p className="error" role="alert">{error}</p> : null}
          {saveMessage ? <p role="status">{saveMessage}</p> : null}
        </div>

        <div className="panel form-panel" aria-live="polite">
          <h2>Draft preview</h2>
          <p className="notice">
            This preview uses input validation only. AI generation, provider matching, and offers are not connected. Saving
            stores an unpublished draft. A signed-in organization draft is kept with that organization. Without an
            account, the draft stays in this browser.
          </p>
          {result ? (
            <>
              <p className="badge">Unpublished draft</p>
              <h3>{result.category}</h3>
              <p>{result.customerObjective}</p>
              {result.businessContext ? <p className="muted">{result.businessContext}</p> : null}
              {result.budgetRange ? <p><strong>Budget:</strong> {result.budgetRange}</p> : null}
              {result.timeline ? <p><strong>Timeline:</strong> {result.timeline}</p> : null}
              {result.requiredCapabilities.length > 0 ? (
                <>
                  <h4>Capabilities you entered</h4>
                  <ul className="tag-list">
                    {result.requiredCapabilities.map((item) => <li key={item} className="tag">{item}</li>)}
                  </ul>
                </>
              ) : null}
              {result.openQuestions.length > 0 ? (
                <>
                  <h4>Details to consider</h4>
                  <ul className="summary-list">
                    {result.openQuestions.map((item) => <li key={item}>{item}</li>)}
                  </ul>
                </>
              ) : <p className="muted">No missing details were detected by the current validation rules.</p>}
              <div className="actions">
                <button className="primary" type="button" onClick={handleSaveDraft} disabled={loading}>
                  {loading ? 'Saving…' : 'Save as draft'}
                </button>
              </div>
            </>
          ) : (
            <p className="muted">Complete the form to inspect a draft before anything is shared.</p>
          )}
        </div>
      </section>

      <section className="panel form-panel">
        <h2>Saved request drafts</h2>
        <p className="muted">
          {draftScope === 'organization'
            ? 'Showing unpublished drafts for the active organization. They are not visible to other organizations or providers.'
            : 'Showing temporary drafts for this browser. Sign in and select an organization to save drafts there instead.'}
        </p>
        {draftsLoading ? <p className="muted" role="status">Loading your drafts…</p> : null}
        {draftsError ? <p className="error" role="alert">{draftsError}</p> : null}
        {!draftsLoading && !draftsError && savedDrafts.length === 0
          ? <p className="muted">You have no saved drafts yet.</p>
          : null}
        {savedDrafts.length > 0 ? (
          <ul className="summary-list">
            {savedDrafts.map((draft) => (
              <li key={draft.id}>
                <strong>{draft.category}</strong>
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
