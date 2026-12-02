'use client';

import { useMemo, useState } from 'react';
import { useTranslations } from 'next-intl';
import { Link } from '@/i18n/navigation';
import { FormField, FormSection } from '@/components/FormField';
import { createOrganizationAction } from '@/lib/server/auth-actions';

function toSlug(value: string): string {
  return value
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 48);
}

export function OrganizationCreateForm({
  preferredKind,
  lockedKind = true,
  nextPath
}: {
  preferredKind: 'customer' | 'provider';
  lockedKind?: boolean;
  /** Safe post-create destination (e.g. discovery → project handoff). */
  nextPath?: string | null;
}) {
  const t = useTranslations('Org');
  const tCommon = useTranslations('Common');
  const [name, setName] = useState('');
  const [slug, setSlug] = useState('');
  const [slugTouched, setSlugTouched] = useState(false);
  const [kind, setKind] = useState<'customer' | 'provider'>(preferredKind);

  const suggestedSlug = useMemo(() => toSlug(name), [name]);
  const effectiveSlug = slugTouched ? slug : suggestedSlug;
  const effectiveKind = lockedKind ? preferredKind : kind;

  return (
    <form action={createOrganizationAction} className="journey-form">
      {nextPath ? <input type="hidden" name="next" value={nextPath} /> : null}
      {lockedKind ? (
        <input type="hidden" name="kind" value={preferredKind} />
      ) : (
        <fieldset className="choice-set">
          <legend>{t('typeLegend')}</legend>
          <label className="choice">
            <input
              type="radio"
              name="kind"
              value="customer"
              checked={kind === 'customer'}
              onChange={() => setKind('customer')}
            />
            <span>
              <strong>{t('customerType')}</strong>
              <span className="muted">{t('customerTypeHint')}</span>
            </span>
          </label>
          <label className="choice">
            <input
              type="radio"
              name="kind"
              value="provider"
              checked={kind === 'provider'}
              onChange={() => setKind('provider')}
            />
            <span>
              <strong>{t('providerType')}</strong>
              <span className="muted">{t('providerTypeHint')}</span>
            </span>
          </label>
        </fieldset>
      )}

      {lockedKind ? (
        <p className="auth-notice" role="status">
          {preferredKind === 'customer' ? t('lockedCustomer') : t('lockedProvider')}
        </p>
      ) : null}

      <FormSection
        kicker={t('formKicker')}
        title={preferredKind === 'customer' ? t('buyerFormTitle') : t('providerFormTitle')}
        copy={preferredKind === 'customer' ? t('buyerFormCopy') : t('providerFormCopy')}
      >
        <FormField
          id="org-name"
          label={t('orgName')}
          required
          hint={t('orgNameHint')}
          inputProps={{
            name: 'name',
            minLength: 2,
            maxLength: 80,
            value: name,
            onChange: (event) => setName(event.target.value),
            placeholder: t('orgNamePlaceholder'),
            autoComplete: 'organization'
          }}
        />

        <FormField
          id="org-slug"
          label={t('slug')}
          required
          hint={t('slugHint')}
          inputProps={{
            name: 'slug',
            minLength: 3,
            maxLength: 48,
            pattern: '[a-z0-9]+(?:-[a-z0-9]+)*',
            value: effectiveSlug,
            onChange: (event) => {
              setSlugTouched(true);
              setSlug(toSlug(event.target.value));
            },
            placeholder: t('slugPlaceholder')
          }}
        />
      </FormSection>

      <div className="actions">
        <button className="primary" type="submit" disabled={name.trim().length < 2 || effectiveSlug.length < 3}>
          {effectiveKind === 'customer' ? t('createBuyerCta') : t('createProviderCta')}
        </button>
        <Link className="button ghost" href="/account">{tCommon('cancel')}</Link>
      </div>
    </form>
  );
}
