import { NextResponse } from 'next/server';
import { z } from 'zod';
import { parseDatabaseEnvironment } from '@blinkera/config/env';
import { getDatabase } from '@blinkera/database';
import { listUserOrganizations } from '@blinkera/database/access';
import {
  createScopedOpsConversation,
  ensureWelcomeConversationForOrganization,
  listMessagingInbox,
  listOrganizationsForMessaging,
  listUserDirectInbox,
  repairLegacyProviderWelcomes,
  startOrganizationOpsConversation
} from '@blinkera/database/conversations';
import { readActiveOrganization, readVerifiedAccount } from '@/lib/server/organization-session';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

const createSchema = z.object({
  organizationId: z.string().trim().min(1).max(128).optional(),
  subject: z.string().trim().min(2).max(200),
  body: z.string().trim().min(1).max(4000),
  projectId: z.string().uuid().optional().nullable()
});

export async function GET(request: Request) {
  const access = await readVerifiedAccount();
  if (access.status !== 'ready') {
    return NextResponse.json({ error: 'Authentication required.' }, { status: 401 });
  }
  const active = await readActiveOrganization();
  if (active.status === 'no_organization') {
    const db = getDatabase(parseDatabaseEnvironment(process.env).DATABASE_URL);
    const inbox = await listUserDirectInbox(db, { userId: access.userId });
    return NextResponse.json({ conversations: inbox.rows, organizations: [] });
  }
  if (active.status !== 'ready') {
    return NextResponse.json({ error: 'Organization required.' }, { status: 400 });
  }

  const db = getDatabase(parseDatabaseEnvironment(process.env).DATABASE_URL);
  const memberships = await listUserOrganizations(db, { userId: access.userId });
  const activeMembership = memberships.find((org) => org.id === active.organizationId);
  const isStaff = activeMembership?.kind === 'platform';

  if (!isStaff) {
    const url = new URL(request.url);
    const locale = url.searchParams.get('locale') === 'ar' ? 'ar' : 'en';
    await ensureWelcomeConversationForOrganization(db, {
      userId: access.userId,
      organizationId: active.organizationId,
      locale
    }).catch(() => undefined);
  }

  if (isStaff) await repairLegacyProviderWelcomes(db);

  const inbox = await listMessagingInbox(db, {
    userId: access.userId,
    organizationId: active.organizationId,
    isStaff, limit: null
  });
  if (inbox.status !== 'ok') {
    return NextResponse.json({ error: 'Forbidden.' }, { status: 403 });
  }

  const organizations = isStaff
    ? (await listOrganizationsForMessaging(db, { userId: access.userId })).rows
    : [];

  return NextResponse.json({
    conversations: inbox.rows,
    organizations
  });
}

export async function POST(request: Request) {
  const access = await readVerifiedAccount();
  if (access.status !== 'ready') {
    return NextResponse.json({ error: 'Authentication required.' }, { status: 401 });
  }
  const active = await readActiveOrganization();
  if (active.status !== 'ready') {
    return NextResponse.json({ error: 'Organization required.' }, { status: 400 });
  }

  let json: unknown;
  try {
    json = await request.json();
  } catch {
    return NextResponse.json({ error: 'Invalid JSON body.' }, { status: 400 });
  }
  const parsed = createSchema.safeParse(json);
  if (!parsed.success) {
    return NextResponse.json({ error: 'Please enter a subject and message.' }, { status: 400 });
  }

  const db = getDatabase(parseDatabaseEnvironment(process.env).DATABASE_URL);
  const memberships = await listUserOrganizations(db, { userId: access.userId });
  const activeMembership = memberships.find((org) => org.id === active.organizationId);
  const isStaff = activeMembership?.kind === 'platform';

  if (isStaff) {
    const targetOrgId = parsed.data.organizationId;
    if (!targetOrgId) {
      return NextResponse.json({ error: 'Select a company to message.' }, { status: 400 });
    }
    const created = await createScopedOpsConversation(db, {
      userId: access.userId,
      organizationId: targetOrgId,
      subject: parsed.data.subject,
      initialMessage: parsed.data.body,
      projectId: parsed.data.projectId ?? null
    });
    if (created.status !== 'ok' || !created.conversation) {
      return NextResponse.json({ error: 'Could not start conversation.' }, { status: 400 });
    }
    return NextResponse.json({ conversationId: created.conversation.id }, { status: 201 });
  }

  const created = await startOrganizationOpsConversation(db, {
    userId: access.userId,
    organizationId: active.organizationId,
    subject: parsed.data.subject,
    initialMessage: parsed.data.body,
    projectId: parsed.data.projectId ?? null
  });
  if (created.status !== 'ok' || !created.conversation) {
    return NextResponse.json({ error: 'Could not start conversation.' }, { status: 400 });
  }
  return NextResponse.json({ conversationId: created.conversation.id }, { status: 201 });
}
