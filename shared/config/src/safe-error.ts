export type SafeErrorLog = {
  errorType: string;
  message: string;
  code?: string;
};

function safeIdentifier(value: unknown): string | undefined {
  if (typeof value !== 'string' && typeof value !== 'number') return undefined;
  const text = String(value);
  return /^[A-Za-z0-9_.-]{1,64}$/.test(text) ? text : undefined;
}

export function redactLogMessage(message: string): string {
  let result = message;
  const queryIndex = result.search(/Failed query:/i);
  if (queryIndex >= 0) {
    result = `${result.slice(0, queryIndex)}Database query failed [query and parameters redacted]`;
  }
  result = result.replace(/\bparams\s*:[\s\S]*/gi, 'params: [redacted]');
  result = result.replace(/\b([a-z][a-z0-9+.-]*:\/\/)[^\s/@]+(?::[^\s/@]*)?@/gi, '$1[redacted]@');
  result = result.replace(/\b(Bearer|Basic)\s+[A-Za-z0-9._~+/=-]+/gi, '$1 [redacted]');
  result = result.replace(/\b(?:sk|rk)_(?:live|test)_[A-Za-z0-9]+|\bwhsec_[A-Za-z0-9]+|\bAIza[A-Za-z0-9_-]{20,}/g, '[redacted]');
  result = result.replace(
    /(["']?\b(?:password|passwd|secret|token|access_token|refresh_token|id_token|api[_-]?key|authorization|cookie|set-cookie|otp|key)\b["']?\s*[:=]\s*)(?:"[^"]*"|'[^']*'|[^\s&,;}]+)/gi,
    '$1[redacted]'
  );
  result = result.replace(
    /\bKey\s*\([^)]*\)\s*=\s*\([^)]*\)/gi,
    'Key ([redacted])=([redacted])'
  );
  result = result.replace(/[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}/gi, '[email redacted]');
  return result.slice(0, 800);
}

export function safeErrorLog(error: unknown): SafeErrorLog {
  let errorType = 'UnknownError';
  let message = 'Unknown error';
  let code: string | undefined;

  try {
    if (error instanceof Error) {
      errorType = safeIdentifier(error.name) ?? 'Error';
      message = error.message;
      const record = error as Error & { query?: unknown; params?: unknown };
      if (typeof record.query === 'string' || Array.isArray(record.params)) {
        message = 'Database query failed [query and parameters redacted]';
      }
    } else if (typeof error === 'string' || typeof error === 'number' || typeof error === 'boolean') {
      message = String(error);
    } else if (error == null) {
      message = String(error);
    } else {
      // Avoid serializing arbitrary objects, which may contain credentials or request data.
      message = 'Non-error object [details redacted]';
    }

    const seen = new Set<unknown>();
    let current: unknown = error;
    for (let depth = 0; depth < 5 && current && typeof current === 'object' && !seen.has(current); depth += 1) {
      seen.add(current);
      const record = current as { code?: unknown; cause?: unknown };
      const candidate = safeIdentifier(record.code);
      if (candidate) code = candidate;
      current = record.cause;
    }
    return {
      errorType,
      message: redactLogMessage(message),
      ...(code ? { code } : {})
    };
  } catch {
    return { errorType: 'UnknownError', message: 'Error details unavailable' };
  }
}
