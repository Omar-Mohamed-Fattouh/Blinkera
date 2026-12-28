import { safeErrorLog } from '@blinkera/config/safe-error';

export function logServerError(event: string, requestId: string, error: unknown): void {
  console.error(JSON.stringify({
    level: 'error',
    event,
    requestId,
    ...safeErrorLog(error)
  }));
}

/** Expected Nest/API downtime while BFF fallback remains available. */
export function logServerFallback(event: string, requestId: string, error?: unknown): void {
  console.warn(JSON.stringify({
    level: 'warn',
    event,
    requestId,
    ...(error == null
      ? { errorType: undefined, message: 'Marketplace API unavailable; using BFF fallback.' }
      : { ...safeErrorLog(error), errorType: error instanceof Error ? safeErrorLog(error).errorType : undefined })
  }));
}

export function isNetworkFetchFailure(error: unknown): boolean {
  if (!(error instanceof Error)) {
    return false;
  }
  const message = error.message.toLowerCase();
  return (
    error.name === 'TypeError'
    && (
      message.includes('fetch failed')
      || message.includes('econnrefused')
      || message.includes('enotfound')
      || message.includes('network')
      || message.includes('socket')
    )
  );
}
