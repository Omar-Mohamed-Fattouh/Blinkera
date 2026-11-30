import { getTranslations } from 'next-intl/server';
import { AuthShell } from './AuthShell';
import { Link } from '@/i18n/navigation';
import type { WorkspaceArea } from '@/components/workspace';

export async function WorkspaceNotice({
  title,
  status,
  area = 'hub'
}: {
  title: string;
  status: 'unconfigured' | 'unavailable' | 'unverified' | 'no_organization' | 'anonymous';
  area?: WorkspaceArea;
}) {
  const t = await getTranslations('Notices');
  const tCommon = await getTranslations('Common');
  const message = {
    unconfigured: t('unconfigured'),
    unavailable: t('unavailable'),
    unverified: t('unverified'),
    no_organization: t('noOrganization'),
    anonymous: t('unverified')
  }[status];

  return (
    <AuthShell title={title} lede={message} area={area}>
      <p><Link className="text-link" href="/account">{tCommon('openHub')}</Link></p>
    </AuthShell>
  );
}
