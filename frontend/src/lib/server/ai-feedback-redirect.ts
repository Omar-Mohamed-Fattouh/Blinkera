const allowedFeedbackPath =
  /^\/(?:recommendations|projects(?:\/[0-9a-f-]{36})?|discover(?:\/[0-9a-f-]{36})?|opportunities(?:\/[0-9a-f-]{36})?)$/i;

export function safeAiFeedbackReturnTo(value: string): string {
  return value.length <= 200 && allowedFeedbackPath.test(value) ? value : '/recommendations';
}
