import { notFound, redirect } from 'next/navigation';
import { z } from 'zod';
import { parseDatabaseEnvironment } from '@blinkera/config/env';
import { getDatabase } from '@blinkera/database';
import { getProviderProposal } from '@blinkera/database/proposals';
import { AuthShell, FormMessage } from '@/components/AuthShell';
import { WorkspaceNotice } from '@/components/WorkspaceNotice';
import { submitProposalAction, withdrawProposalAction } from '@/lib/server/proposal-actions';
import { readActiveOrganization } from '@/lib/server/organization-session';
import { logServerError } from '@/lib/server/logger';

export const dynamic = 'force-dynamic';
export const runtime = 'nodejs';

export default async function ProposalDetailPage({
  params,
  searchParams
}: {
  params: Promise<{ proposalId: string }>;
  searchParams: Promise<{ error?: string; notice?: string }>;
}) {
  const [{ proposalId }, query] = await Promise.all([params, searchParams]);
  if (!z.uuid().safeParse(proposalId).success) {
    notFound();
  }

  const access = await readActiveOrganization();
  if (access.status === 'anonymous') {
    redirect('/login');
  }
  if (access.status !== 'ready') {
    return <WorkspaceNotice title="Proposal" status={access.status} />;
  }

  let result: Awaited<ReturnType<typeof getProviderProposal>> | { status: 'unavailable' };
  try {
    const database = getDatabase(parseDatabaseEnvironment(process.env).DATABASE_URL);
    result = await getProviderProposal(database, {
      userId: access.userId,
      organizationId: access.organizationId,
      proposalId
    });
  } catch (error) {
    logServerError('proposal.read_failed', 'proposals', error);
    result = { status: 'unavailable' };
  }

  if (result.status === 'unavailable') {
    return (
      <AuthShell area="provider" title="Proposal" lede="The proposal could not be loaded.">
        <p className="error" role="alert">Check the database connection and try again.</p>
      </AuthShell>
    );
  }
  if (result.status === 'forbidden') {
    return (
      <AuthShell area="provider" title="Proposal" lede="You do not have access to this proposal.">
        <p><a href="/account">Open account</a></p>
      </AuthShell>
    );
  }
  if (result.status !== 'ok') {
    notFound();
  }

  const current = result.versions.find((version) => version.versionNumber === result.proposal.currentVersion)
    ?? result.versions.at(-1);

  return (
    <AuthShell area="provider"
      title={current?.title ?? 'Proposal'}
      lede={`Opportunity: ${result.opportunityTitle}. Versions are stored for audit; submission does not award the project.`}
    >
      <FormMessage error={query.error} notice={query.notice} />
      <ul className="summary-list">
        <li><strong>Status:</strong> {result.proposal.status}</li>
        <li><strong>Current version:</strong> v{result.proposal.currentVersion}</li>
        {current ? (
          <>
            <li><strong>Price:</strong> {current.currency} {current.priceAmount}</li>
            <li><strong>Delivery:</strong> {current.deliveryTimeline}</li>
          </>
        ) : null}
      </ul>
      {current ? (
        <>
          <h2>Summary</h2>
          <p className="notice whitespace-pre-wrap">{current.summary}</p>
          {current.commercialTerms ? (
            <>
              <h2>Commercial terms</h2>
              <p className="notice whitespace-pre-wrap">{current.commercialTerms}</p>
            </>
          ) : null}
        </>
      ) : null}

      <div className="actions">
        {result.proposal.status === 'draft' ? (
          <form action={submitProposalAction}>
            <input type="hidden" name="proposalId" value={result.proposal.id} />
            <button className="primary" type="submit">Submit proposal</button>
          </form>
        ) : null}
        {result.proposal.status === 'draft' || result.proposal.status === 'submitted' || result.proposal.status === 'under_review' ? (
          <form action={withdrawProposalAction}>
            <input type="hidden" name="proposalId" value={result.proposal.id} />
            <button className="ghost" type="submit">Withdraw</button>
          </form>
        ) : null}
        <a className="button ghost" href={`/opportunities/${result.opportunityId}`}>Back to opportunity</a>
      </div>

      <h2>Version history</h2>
      <ul className="summary-list">
        {result.versions.map((version) => (
          <li key={version.id}>
            <strong>v{version.versionNumber}</strong>
            <span className="muted"> · {version.currency} {version.priceAmount} · {version.deliveryTimeline}</span>
            <div>{version.title}</div>
          </li>
        ))}
      </ul>
    </AuthShell>
  );
}
