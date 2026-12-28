import { parseDatabaseEnvironment } from '@blinkera/config/env';
import { getDatabase } from '@blinkera/database';
import { listUserOrganizations } from '@blinkera/database/access';
import { touchUserPresence } from '@blinkera/database/conversations';
import { getAuth } from '@/lib/server/auth';
import { logServerError } from '@/lib/server/logger';
import { readVerifiedAccount } from '@/lib/server/organization-session';
import {
  listOnlineUserIds,
  markUserConnected,
  markUserDisconnected,
  subscribeRealtimeEvents,
  type RealtimeEvent
} from '@/lib/server/realtime-bus';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

export async function GET(request: Request) {
  const access = await readVerifiedAccount();
  if (access.status !== 'ready') {
    return new Response('Unauthorized', { status: 401 });
  }

  const db = getDatabase(parseDatabaseEnvironment(process.env).DATABASE_URL);
  const orgs = await listUserOrganizations(db, { userId: access.userId });
  const orgIdSet = new Set(orgs.map((o) => o.id));
  const isStaff = orgs.some((o) => o.kind === 'platform');
  const membershipKey = (items: typeof orgs) =>
    items.map((o) => `${o.id}:${o.kind}:${o.role}`).sort().join('|');
  const initialMembership = membershipKey(orgs);

  // Record immediate online presence in DB + real-time memory map
  void touchUserPresence(db, { userId: access.userId }).catch(() => {});
  markUserConnected(access.userId);

  const encoder = new TextEncoder();
  let cleanup: (() => void) | null = null;

  const stream = new ReadableStream<Uint8Array>({
    start(controller) {
      let closed = false;
      let verifiedAt = Date.now();
      let checking = false;
      const send = (eventName: string, payload: unknown) => {
        if (closed) return;
        if (Date.now() - verifiedAt > 30_000) {
          cleanup?.();
          return;
        }
        try {
          controller.enqueue(
            encoder.encode(`event: ${eventName}\ndata: ${JSON.stringify(payload)}\n\n`)
          );
        } catch {
          closed = true;
        }
      };

      send('connected', {
        ok: true,
        ts: Date.now(),
        onlineUserIds: listOnlineUserIds()
      });

      const unsubscribe = subscribeRealtimeEvents((event: RealtimeEvent) => {
        if (event.type === 'notification:created' || event.type === 'notification:updated') {
          if (event.recipientUserIds.includes(access.userId)) {
            send('realtime', event);
          }
          return;
        }

        if (event.type === 'presence:updated') {
          if (event.userId !== access.userId) {
            send('realtime', event);
          }
          return;
        }

        if (event.type === 'typing:updated') {
          if (event.userId === access.userId) return;
          if (isStaff || event.organizationIds.some((id) => orgIdSet.has(id))) {
            send('realtime', event);
          }
          return;
        }

        if (event.type === 'message:read') {
          if (event.readerUserId === access.userId) return;
          if (isStaff || event.organizationIds.some((id) => orgIdSet.has(id))) {
            send('realtime', event);
          }
          return;
        }

        if (
          event.type === 'message:created' ||
          event.type === 'message:updated' ||
          event.type === 'message:deleted' ||
          event.type === 'message:reaction'
        ) {
          if (isStaff || event.organizationIds.some((id) => orgIdSet.has(id))) {
            send('realtime', event);
          }
        }
      });

      const heartbeat = setInterval(() => {
        if (closed || checking) return;
        checking = true;
        void (async () => {
          try {
            const session = await getAuth().api.getSession({ headers: request.headers });
            if (
              !session ||
              !session.user.emailVerified ||
              session.user.id !== access.userId
            ) {
              cleanup?.();
              return;
            }
            const current = await listUserOrganizations(db, { userId: access.userId });
            if (closed) return;
            if (membershipKey(current) !== initialMembership) {
              // EventSource reconnects and establishes a stream with current permissions.
              cleanup?.();
              return;
            }
            verifiedAt = Date.now();
            send('ping', { ts: Date.now() });
            void touchUserPresence(db, { userId: access.userId }).catch(() => {});
          } catch (error) {
            logServerError('realtime.reauthorization_failed', 'realtime', error);
            cleanup?.();
          } finally {
            checking = false;
          }
        })();
      }, 15_000);

      cleanup = () => {
        if (closed) return;
        closed = true;
        clearInterval(heartbeat);
        unsubscribe();
        markUserDisconnected(access.userId);
        void touchUserPresence(db, { userId: access.userId }).catch(() => {});
        try {
          controller.close();
        } catch {
          // already closed
        }
      };

      request.signal.addEventListener('abort', () => {
        cleanup?.();
      }, { once: true });
      if (request.signal.aborted) cleanup?.();
    },
    cancel() {
      cleanup?.();
    }
  });

  return new Response(stream, {
    status: 200,
    headers: {
      'Content-Type': 'text/event-stream; charset=utf-8',
      'Cache-Control': 'no-cache, no-transform',
      Connection: 'keep-alive',
      'X-Accel-Buffering': 'no'
    }
  });
}
