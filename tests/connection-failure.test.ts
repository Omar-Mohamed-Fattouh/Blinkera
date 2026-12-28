import { describe, expect, it } from 'vitest';
import { isConnectionNotEstablished } from '../frontend/src/lib/connection-failure';

const coded = (code: string) => Object.assign(new Error(code), { code });
const wrapped = (cause: unknown) => new TypeError('fetch failed', { cause });

describe('project creation fallback safety', () => {
  it('allows a direct write when no connection was established', () => {
    expect(isConnectionNotEstablished(wrapped(coded('ECONNREFUSED')))).toBe(true);
    expect(isConnectionNotEstablished(wrapped(coded('ENOTFOUND')))).toBe(true);
    expect(
      isConnectionNotEstablished(
        wrapped(new AggregateError([coded('ECONNREFUSED'), coded('ECONNREFUSED')]))
      )
    ).toBe(true);
  });

  it('does not repeat a write when the outcome is unknown', () => {
    expect(isConnectionNotEstablished(wrapped(coded('ECONNRESET')))).toBe(false);
    expect(isConnectionNotEstablished(wrapped(coded('UND_ERR_SOCKET')))).toBe(false);
    expect(isConnectionNotEstablished(new DOMException('Timed out', 'TimeoutError'))).toBe(false);
    expect(isConnectionNotEstablished(new SyntaxError('Invalid JSON'))).toBe(false);
    expect(
      isConnectionNotEstablished(
        wrapped(new AggregateError([coded('ECONNREFUSED'), coded('ECONNRESET')]))
      )
    ).toBe(false);
    expect(isConnectionNotEstablished(null)).toBe(false);
  });
});
