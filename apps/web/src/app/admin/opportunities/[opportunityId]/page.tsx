import { notFound, redirect } from 'next/navigation';
import { z } from 'zod';
import { parseDatabaseEnvironment } from '@blinkera/config/env';
import { getDatabase } from '@blinkera/database';
import { getOpportunityForOps } from '@blinkera/database/opportunities';
import { listProposalsForOps } from '@blinkera/database/proposals';
import { AuthShell, FormMessage } from '@/components/AuthShell';
import { publishOpportunityAction } from '@/lib/server/admin-actions';
import { readVerifiedAccount } from '@/lib/server/organization-session';
import { logServerError } from '@/lib/server/logger';

export const dynamic = 'force-dynamic';
export const runtime = 'nodejs';

export default async function AdminOpportunityDetailPage({
  params,
  searchParams
}: {
  params: Promise<{ opportunityId: string }>;
  searchParams: Promise<{ error?: string; notice?: string }>;
}) {
  const [{ opportunityId }, query] = await Promise.all([params, searchParams]);
  if (!z.uuid().safeParse(opportunityId).success) {
    notFound();
  }

  const access = await readVerifiedAccount();
  if (access.status === 'anonymous') {
    redirect('/login');
  }
  if (access.status !== 'ready') {
    return (
      <AuthShell area="ops" title="Opportunity" lede="A verified staff account is required.">
        <p className="error" role="alert">Complete email verification first.</p>
      </AuthShell>
    );
  }

  let result: Awaited<ReturnType<typeof getOpportunityForOps>> | { status: 'unavailable' };
  let proposalRows: Array<{
    id: string;
    status: string;
    currentVersion: number;
    providerName: string;
  }> = [];
  try {
    const database = getDatabase(parseDatabaseEnvironment(process.env).DATABASE_URL);
    result = await getOpportunityForOps(database, {
      userId: access.userId,
      opportunityId
    });
    if (result.status === 'ok') {
      const proposalsResult = await listProposalsForOps(database, {
        userId: access.userId,
        opportunityId,
        limit: 50
      });
      if (proposalsResult.status === 'ok') {
        proposalRows = proposalsResult.rows;
      }
    }
  } catch (error) {
    logServerError('admin.opportunity_read_failed', 'admin', error);
    result = { status: 'unavailable' };
  }

  if (result.status === 'unavailable') {
    return (
      <AuthShell area="ops" title="Opportunity" lede="The opportunity could not be loaded.">
        <p className="error" role="alert">Check the database connection and try again.</p>
      </AuthShell>
    );
  }
  if (result.status === 'forbidden') {
    return (
      <AuthShell area="ops" title="Opportunity" lede="Platform membership is required.">
        <p className="notice">You do not have access to this opportunity.</p>
      </AuthShell>
    );
  }
  if (result.status !== 'ok') {
    notFound();
  }

  const { opportunity, matches } = result;

  return (
    <AuthShell area="ops"
      title={opportunity.title}
      lede="Opportunity records are separate from customer projects. Publishing matches listed providers by category only."
    >
      <FormMessage error={query.error} notice={query.notice} />
      <ul className="summary-list">
        <li><strong>Status:</strong> {opportunity.status}</li>
        <li><strong>Customer:</strong> {result.customerOrganizationName}</li>
        <li><strong>Project:</strong> {result.projectName} ({result.projectStatus})</li>
        <li><strong>Category:</strong> {opportunity.categorySlug ?? 'Not set'}</li>
        {opportunity.publishedAt ? (
          <li><strong>Published at:</strong> {opportunity.publishedAt.toISOString()}</li>
        ) : null}
      </ul>

      <h2>Public brief</h2>
      <p className="notice" style={{ whiteSpace: 'pre-wrap' }}>{opportunity.publicBrief}</p>

      {opportunity.status === 'draft' ? (
        <form action={publishOpportunityAction}>
          <input type="hidden" name="opportunityId" value={opportunity.id} />
          <p className="notice">
            Publish stores deterministic eligibility matches for listed providers that share this category.
            Customer private fields beyond the public brief stay hidden from providers.
          </p>
          <div className="actions">
            <button className="primary" type="submit">Publish opportunity</button>
          </div>
        </form>
      ) : null}

      <h2>Provider matches</h2>
      {matches.length === 0 ? (
        <p className="notice">
          {opportunity.status === 'published'
            ? 'No listed providers matched this category.'
            : 'Matches are created when the opportunity is published.'}
        </p>
      ) : (
        <ul className="summary-list">
          {matches.map((match) => (
            <li key={match.id}>
              <strong>{match.providerName}</strong>
              <span className="muted"> · {match.status}</span>
              <div>{match.eligibilityReason}</div>
            </li>
          ))}
        </ul>
      )}

      <h2>Proposals</h2>
      {proposalRows.length === 0 ? (
        <p className="notice">No proposals have been submitted for this opportunity yet.</p>
      ) : (
        <ul className="summary-list">
          {proposalRows.map((proposal) => (
            <li key={proposal.id}>
              <strong>{proposal.providerName}</strong>
              <span className="muted"> · {proposal.status} · v{proposal.currentVersion}</span>
            </li>
          ))}
        </ul>
      )}
      <p className="mt-6"><a href="/admin/opportunities">Back to opportunities</a> · <a href="/admin/proposals">All proposals</a></p>
    </AuthShell>
  );
}
