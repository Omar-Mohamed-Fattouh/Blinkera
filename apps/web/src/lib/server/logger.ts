export function logServerError(event: string, requestId: string, error: unknown): void {
  console.error(JSON.stringify({
    level: 'error',
    event,
    requestId,
    errorType: error instanceof Error ? error.name : 'UnknownError',
    message: error instanceof Error ? error.message.slice(0, 300) : String(error).slice(0, 300)
  }));
}
