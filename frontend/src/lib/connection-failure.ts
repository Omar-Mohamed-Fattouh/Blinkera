const PRE_CONNECTION_ERRORS = new Set([
  'ECONNREFUSED',
  'ENOTFOUND',
  'EAI_AGAIN',
  'UND_ERR_CONNECT_TIMEOUT'
]);

/** True only when every underlying error shows that no connection was established. */
export function isConnectionNotEstablished(error: unknown, depth = 0): boolean {
  if (depth > 5 || typeof error !== 'object' || error === null) return false;
  const value = error as { code?: unknown; cause?: unknown; errors?: unknown };
  if (Array.isArray(value.errors) && value.errors.length > 0) {
    return value.errors.every((entry) => isConnectionNotEstablished(entry, depth + 1));
  }
  if (typeof value.code === 'string') {
    return PRE_CONNECTION_ERRORS.has(value.code);
  }
  return value.cause !== undefined && isConnectionNotEstablished(value.cause, depth + 1);
}
