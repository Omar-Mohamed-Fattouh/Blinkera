import { getTranslations, setRequestLocale } from 'next-intl/server';
import { AuthShell, FormMessage } from '@/components/AuthShell';
import { WorkspaceNotice } from '@/components/WorkspaceNotice';
import { Link } from '@/i18n/navigation';
import { redirectLocalized } from '@/lib/server/locale-redirect';
import { readActiveOrganization } from '@/lib/server/organization-session';
import { createProjectAction } from '@/lib/server/workspace-actions';

export const dynamic = 'force-dynamic';
export const runtime = 'nodejs';

export default async function NewProjectPage({
  params,
  searchParams
}: {
  params: Promise<{ locale: string }>;
  searchParams: Promise<{ error?: string }>;
}) {
  const { locale } = await params;
  setRequestLocale(locale);
  const t = await getTranslations('Projects');
  const query = await searchParams;
  const access = await readActiveOrganization();
  if (access.status === 'anonymous') {
    await redirectLocalized('/login');
    throw new Error('Unauthenticated.');
  }
  if (access.status !== 'ready') {
    return <WorkspaceNotice title={t('newTitle')} status={access.status} area="customer" />;
  }

  return (
    <AuthShell area="customer" title={t('newTitle')} lede={t('newLede')}>
      <FormMessage error={query.error} />
      <ol className="mb-6 grid list-decimal gap-2 ps-5 text-[0.92rem] text-muted">
        <li>{t('wizardStep1')}</li>
        <li>{t('wizardStep2')}</li>
        <li>{t('wizardStep3')}</li>
      </ol>
      <form action={createProjectAction} className="stack-form max-w-none">
        <div className="field">
          <label htmlFor="project-name">{t('projectName')}</label>
          <input
            id="project-name"
            name="name"
            required
            minLength={2}
            maxLength={120}
            placeholder={t('projectNamePlaceholder')}
            autoComplete="off"
          />
        </div>
        <div className="field">
          <label htmlFor="project-objective">{t('objective')}</label>
          <textarea
            id="project-objective"
            name="objective"
            required
            minLength={12}
            maxLength={500}
            rows={5}
            placeholder={t('objectivePlaceholder')}
          />
        </div>
        <div className="row">
          <div className="field">
            <label htmlFor="project-budget">
              {t('budget')} <span className="muted">({t('optional')})</span>
            </label>
            <input id="project-budget" name="budget" maxLength={80} placeholder={t('budgetPlaceholder')} />
          </div>
          <div className="field">
            <label htmlFor="project-deadline">
              {t('deadline')} <span className="muted">({t('optional')})</span>
            </label>
            <input id="project-deadline" name="deadline" maxLength={80} placeholder={t('deadlinePlaceholder')} />
          </div>
        </div>
        <div className="actions">
          <button className="primary" type="submit">{t('createDraft')}</button>
          <Link href="/projects" className="button ghost">{t('backToProjects')}</Link>
        </div>
      </form>
      <p className="mt-6 text-[0.9rem] text-muted">
        {t('intakeHint')}{' '}
        <Link href="/intake" className="text-link">{t('openIntake')}</Link>
      </p>
    </AuthShell>
  );
}
