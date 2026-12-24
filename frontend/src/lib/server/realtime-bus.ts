import { EventEmitter } from 'node:events';

export type RealtimeEvent =
  | {
      type: 'message:created' | 'message:updated' | 'message:deleted' | 'message:reaction';
      conversationId: string;
      actorUserId: string;
      organizationIds: string[];
      messageId?: string;
    }
  | {
      type: 'message:read';
      conversationId: string;
      readerUserId: string;
      organizationIds: string[];
    }
  | {
      type: 'typing:updated';
      conversationId: string;
      userId: string;
      userName: string;
      isTyping: boolean;
      organizationIds: string[];
    }
  | {
      type: 'presence:updated';
      userId: string;
      online: boolean;
      lastSeenAt: string;
    }
  | {
      type: 'notification:created' | 'notification:updated';
      recipientUserIds: string[];
      notification?: {
        id: string;
        kind: string;
        priority: string;
        title: string;
        body: string;
        href: string;
        createdAt: string;
      };
    };

type GlobalWithBus = typeof globalThis & {
  __blinkeraRealtimeBus?: EventEmitter;
  __blinkeraOnlineCounts?: Map<string, number>;
};

const g = globalThis as GlobalWithBus;
const bus: EventEmitter = g.__blinkeraRealtimeBus ?? new EventEmitter();
bus.setMaxListeners(500);
g.__blinkeraRealtimeBus = bus;

const onlineCounts: Map<string, number> = g.__blinkeraOnlineCounts ?? new Map();
g.__blinkeraOnlineCounts = onlineCounts;

export function emitRealtimeEvent(event: RealtimeEvent): void {
  bus.emit('event', event);
}

export function subscribeRealtimeEvents(listener: (event: RealtimeEvent) => void): () => void {
  bus.on('event', listener);
  return () => {
    bus.off('event', listener);
  };
}

export function markUserConnected(userId: string): boolean {
  const prev = onlineCounts.get(userId) ?? 0;
  onlineCounts.set(userId, prev + 1);
  if (prev === 0) {
    emitRealtimeEvent({
      type: 'presence:updated',
      userId,
      online: true,
      lastSeenAt: new Date().toISOString()
    });
    return true;
  }
  return false;
}

export function markUserDisconnected(userId: string): boolean {
  const prev = onlineCounts.get(userId) ?? 0;
  const next = Math.max(0, prev - 1);
  if (next === 0) {
    onlineCounts.delete(userId);
    emitRealtimeEvent({
      type: 'presence:updated',
      userId,
      online: false,
      lastSeenAt: new Date().toISOString()
    });
    return true;
  }
  onlineCounts.set(userId, next);
  return false;
}

export function isUserOnlineRealtime(userId: string): boolean {
  return (onlineCounts.get(userId) ?? 0) > 0;
}

export function listOnlineUserIds(): string[] {
  return Array.from(onlineCounts.keys());
}
