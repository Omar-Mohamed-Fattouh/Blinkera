import { getTranslations, setRequestLocale } from 'next-intl/server';
import { AuthShell, FormMessage } from '@/components/AuthShell';
import { WorkspaceNotice } from '@/components/WorkspaceNotice';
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
    return <WorkspaceNotice title={t('newTitle')} status={access.status} />;
  }

  return (
    <AuthShell area="customer" title={t('newTitle')} lede={t('newLede')}>
      <FormMessage error={query.error} />
      <form action={createProjectAction}>
        <div className="field">
          <label htmlFor="project-name">{t('projectName')}</label>
          <input id="project-name" name="name" required minLength={2} maxLength={120} />
        </div>
        <div className="field">
          <label htmlFor="project-objective">{t('objective')}</label>
          <textarea id="project-objective" name="objective" required minLength={12} maxLength={500} rows={4} />
        </div>
        <div className="field">
          <label htmlFor="project-budget">{t('budget')} <span className="muted">({t('optional')})</span></label>
          <input id="project-budget" name="budget" maxLength={80} />
        </div>
        <div className="field">
          <label htmlFor="project-deadline">{t('deadline')} <span className="muted">({t('optional')})</span></label>
          <input id="project-deadline" name="deadline" maxLength={80} />
        </div>
        <div className="actions">
          <button className="primary" type="submit">{t('createDraft')}</button>
        </div>
      </form>
    </AuthShell>
  );
}
