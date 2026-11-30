import { AuthShell } from './AuthShell';
import type { WorkspaceArea } from '@/components/workspace';

const copy = {
  unconfigured: 'Account access is not configured in this environment.',
  unavailable: 'The account service could not be reached. Check the database connection and try again.',
  unverified: 'Verify your email before opening a workspace.',
  no_organization: 'Open the workspace hub and choose a customer or provider organization first.'
} as const;

export async function WorkspaceNotice({
  title,
  status,
  area = 'hub'
}: {
  title: string;
  status: keyof typeof copy;
  area?: WorkspaceArea;
}) {
  return (
    <AuthShell title={title} lede={copy[status]} area={area}>
      <p><a className="text-link" href="/account">Open workspace hub</a></p>
    </AuthShell>
  );
}
