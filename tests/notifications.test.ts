import { describe, expect, it } from 'vitest';
import { isNotificationKind, notificationKinds } from '../packages/domain/src/notifications';

describe('notification kinds', () => {
  it('includes opportunity match and publish events', () => {
    expect(notificationKinds).toContain('opportunity_matched');
    expect(notificationKinds).toContain('opportunity_published');
    expect(isNotificationKind('opportunity_matched')).toBe(true);
    expect(isNotificationKind('fabricated_kind')).toBe(false);
  });
});
