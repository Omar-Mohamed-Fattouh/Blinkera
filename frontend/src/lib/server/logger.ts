export function logServerError(event: string, requestId: string, error: unknown): void {
  console.error(JSON.stringify({
    level: 'error',
    event,
    requestId,
    errorType: error instanceof Error ? error.name : 'UnknownError',
    message: error instanceof Error ? error.message.slice(0, 800) : String(error).slice(0, 800)
  }));
}

/** Expected Nest/API downtime while BFF fallback remains available. */
export function logServerFallback(event: string, requestId: string, error?: unknown): void {
  console.warn(JSON.stringify({
    level: 'warn',
    event,
    requestId,
    errorType: error instanceof Error ? error.name : undefined,
    message: error instanceof Error
      ? error.message.slice(0, 800)
      : error == null
        ? 'Marketplace API unavailable; using BFF fallback.'
        : String(error).slice(0, 800)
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
