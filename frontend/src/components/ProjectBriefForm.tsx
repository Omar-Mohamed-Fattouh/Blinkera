import { getTranslations } from 'next-intl/server';
import { FormField, FormSection } from '@/components/FormField';
import { Link } from '@/i18n/navigation';

export type ProjectBriefDefaults = {
  name?: string;
  idea?: string;
  product?: string;
  quantity?: string;
  location?: string;
  materials?: string;
  quality?: string;
  extras?: string;
  budget?: string;
  deadline?: string;
};

export async function ProjectBriefForm({
  action,
  submitLabel,
  cancelHref,
  cancelLabel,
  projectId,
  discoverySessionId,
  defaults,
  requireCompanyName = false
}: {
  action: (formData: FormData) => void | Promise<void>;
  submitLabel: string;
  cancelHref: string;
  cancelLabel: string;
  projectId?: string;
  discoverySessionId?: string;
  defaults?: ProjectBriefDefaults;
  /** Shown to buyers who do not have a company workspace yet. */
  requireCompanyName?: boolean;
}) {
  const t = await getTranslations('Projects');

  return (
    <form action={action} className="journey-form">
      {projectId ? <input type="hidden" name="projectId" value={projectId} /> : null}
      {discoverySessionId ? <input type="hidden" name="discoverySessionId" value={discoverySessionId} /> : null}

      {requireCompanyName ? (
        <FormSection
          kicker={t('companySectionKicker')}
          title={t('companySectionTitle')}
          copy={t('companySectionCopy')}
        >
          <FormField
            id="company-name"
            label={t('companyNameLabel')}
            required
            hint={t('companyNameHint')}
            inputProps={{
              name: 'companyName',
              minLength: 2,
              maxLength: 120,
              placeholder: t('companyNamePlaceholder'),
              autoComplete: 'organization'
            }}
          />
        </FormSection>
      ) : null}

      <FormSection
        kicker={t('sectionBasicsKicker')}
        title={t('sectionBasicsTitle')}
        copy={t('sectionBasicsCopy')}
      >
        <FormField
          id="project-name"
          label={t('projectName')}
          required
          hint={t('projectNameHint')}
          inputProps={{
            name: 'name',
            minLength: 2,
            maxLength: 120,
            placeholder: t('projectNamePlaceholder'),
            autoComplete: 'off',
            defaultValue: defaults?.name ?? ''
          }}
        />
        <FormField
          id="project-idea"
          as="textarea"
          label={t('ideaLabel')}
          required
          hint={t('ideaHint')}
          inputProps={{
            name: 'idea',
            minLength: 20,
            rows: 8,
            placeholder: t('ideaPlaceholder'),
            defaultValue: defaults?.idea ?? ''
          }}
        />
      </FormSection>

      <FormSection
        kicker={t('sectionScopeKicker')}
        title={t('sectionScopeTitle')}
        copy={t('sectionScopeCopy')}
      >
        <FormField
          id="project-product"
          as="textarea"
          label={t('productLabel')}
          required
          hint={t('productHint')}
          inputProps={{
            name: 'product',
            minLength: 2,
            rows: 4,
            placeholder: t('productPlaceholder'),
            defaultValue: defaults?.product ?? ''
          }}
        />
        <div className="journey-grid">
          <FormField
            id="project-quantity"
            as="textarea"
            label={t('quantityLabel')}
            required
            hint={t('quantityHint')}
            inputProps={{
              name: 'quantity',
              minLength: 1,
              rows: 4,
              placeholder: t('quantityPlaceholder'),
              defaultValue: defaults?.quantity ?? ''
            }}
          />
          <FormField
            id="project-location"
            as="textarea"
            label={t('locationLabel')}
            required
            hint={t('locationHint')}
            inputProps={{
              name: 'location',
              minLength: 2,
              rows: 4,
              placeholder: t('locationPlaceholder'),
              defaultValue: defaults?.location ?? ''
            }}
          />
          <FormField
            id="project-budget"
            as="textarea"
            label={t('budget')}
            optionalLabel={t('optional')}
            hint={t('budgetHint')}
            inputProps={{
              name: 'budget',
              rows: 4,
              maxLength: 1000,
              placeholder: t('budgetPlaceholder'),
              defaultValue: defaults?.budget ?? ''
            }}
          />
          <FormField
            id="project-deadline"
            as="textarea"
            label={t('deadline')}
            optionalLabel={t('optional')}
            hint={t('deadlineHint')}
            inputProps={{
              name: 'deadline',
              rows: 4,
              maxLength: 1000,
              placeholder: t('deadlinePlaceholder'),
              defaultValue: defaults?.deadline ?? ''
            }}
          />
        </div>
      </FormSection>

      <FormSection
        kicker={t('sectionDetailsKicker')}
        title={t('sectionDetailsTitle')}
        copy={t('sectionDetailsCopy')}
      >
        <FormField
          id="project-materials"
          as="textarea"
          label={t('materialsLabel')}
          optionalLabel={t('optional')}
          hint={t('materialsHint')}
          inputProps={{
            name: 'materials',
            rows: 6,
            placeholder: t('materialsPlaceholder'),
            defaultValue: defaults?.materials ?? ''
          }}
        />
        <FormField
          id="project-quality"
          as="textarea"
          label={t('qualityLabel')}
          optionalLabel={t('optional')}
          hint={t('qualityHint')}
          inputProps={{
            name: 'quality',
            rows: 5,
            placeholder: t('qualityPlaceholder'),
            defaultValue: defaults?.quality ?? ''
          }}
        />
        <FormField
          id="project-extras"
          as="textarea"
          label={t('extrasLabel')}
          optionalLabel={t('optional')}
          inputProps={{
            name: 'extras',
            rows: 5,
            placeholder: t('extrasPlaceholder'),
            defaultValue: defaults?.extras ?? ''
          }}
        />
      </FormSection>

      <div className="actions">
        <button className="primary" type="submit">{submitLabel}</button>
        <Link href={cancelHref} className="button ghost">{cancelLabel}</Link>
      </div>
    </form>
  );
}
