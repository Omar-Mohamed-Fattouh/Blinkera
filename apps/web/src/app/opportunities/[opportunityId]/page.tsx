import { notFound, redirect } from 'next/navigation';
import { z } from 'zod';
import { parseDatabaseEnvironment } from '@blinkera/config/env';
import { getDatabase } from '@blinkera/database';
import { getMatchedOpportunityForProvider } from '@blinkera/database/opportunities';
import { AuthShell, FormMessage } from '@/components/AuthShell';
import { WorkspaceNotice } from '@/components/WorkspaceNotice';
import { saveProposalDraftAction } from '@/lib/server/proposal-actions';
import { readActiveOrganization } from '@/lib/server/organization-session';
import { logServerError } from '@/lib/server/logger';

export const dynamic = 'force-dynamic';
export const runtime = 'nodejs';

export default async function ProviderOpportunityDetailPage({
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

  const access = await readActiveOrganization();
  if (access.status === 'anonymous') {
    redirect('/login');
  }
  if (access.status !== 'ready') {
    return <WorkspaceNotice title="Opportunity" status={access.status} />;
  }

  let result: Awaited<ReturnType<typeof getMatchedOpportunityForProvider>> | { status: 'unavailable' };
  try {
    const database = getDatabase(parseDatabaseEnvironment(process.env).DATABASE_URL);
    result = await getMatchedOpportunityForProvider(database, {
      userId: access.userId,
      organizationId: access.organizationId,
      opportunityId
    });
  } catch (error) {
    logServerError('opportunity.provider_read_failed', 'opportunities', error);
    result = { status: 'unavailable' };
  }

  if (result.status === 'unavailable') {
    return (
      <AuthShell area="provider" title="Opportunity" lede="The opportunity could not be loaded.">
        <p className="error" role="alert">Check the database connection and try again.</p>
      </AuthShell>
    );
  }
  if (result.status === 'forbidden') {
    return (
      <AuthShell area="provider" title="Opportunity" lede="You do not have access to opportunities for this organization.">
        <p><a href="/account">Open account</a></p>
      </AuthShell>
    );
  }
  if (result.status !== 'ok') {
    notFound();
  }

  const opportunity = result.opportunity;
  const canPropose = opportunity.matchStatus === 'eligible' || opportunity.matchStatus === 'invited';

  return (
    <AuthShell area="provider"
      title={opportunity.title}
      lede="You only see the public brief for opportunities matched to your organization. Save a draft proposal here; submission is a separate step."
    >
      <FormMessage error={query.error} notice={query.notice} />
      <ul className="summary-list">
        <li><strong>Match status:</strong> {opportunity.matchStatus}</li>
        <li><strong>Category:</strong> {opportunity.categorySlug ?? 'Not set'}</li>
        {opportunity.publishedAt ? (
          <li><strong>Published at:</strong> {opportunity.publishedAt.toISOString()}</li>
        ) : null}
        <li><strong>Eligibility:</strong> {opportunity.eligibilityReason}</li>
      </ul>
      <h2>Public brief</h2>
      <p className="notice whitespace-pre-wrap">{opportunity.publicBrief}</p>

      {canPropose ? (
        <>
          <h2>Draft proposal</h2>
          <form action={saveProposalDraftAction} className="stack-form">
            <input type="hidden" name="opportunityId" value={opportunity.id} />
            <label>
              Title
              <input name="title" required maxLength={160} defaultValue={`Proposal for ${opportunity.title}`} />
            </label>
            <label>
              Summary
              <textarea name="summary" required rows={5} placeholder="Scope, capacity, and how you meet the brief." />
            </label>
            <div className="form-grid">
              <label>
                Price amount
                <input name="priceAmount" required inputMode="decimal" placeholder="125000.00" />
              </label>
              <label>
                Currency
                <input name="currency" defaultValue="EGP" maxLength={3} />
              </label>
            </div>
            <label>
              Delivery timeline
              <input name="deliveryTimeline" required maxLength={200} placeholder="6–8 weeks after deposit" />
            </label>
            <label>
              Commercial terms
              <textarea name="commercialTerms" rows={3} placeholder="Payment schedule, MOQ, warranty, exclusions." />
            </label>
            <div className="actions">
              <button className="primary" type="submit">Save draft proposal</button>
              <a className="button ghost" href="/proposals">View my proposals</a>
            </div>
          </form>
        </>
      ) : (
        <p className="notice">This match is not eligible for proposal submission yet.</p>
      )}

      <p className="mt-6"><a href="/opportunities">Back to opportunities</a></p>
    </AuthShell>
  );
}
