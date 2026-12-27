import { describe, expect, it } from 'vitest';
import { genericFeedback, httpErrorMessage, userMessage } from '../frontend/src/lib/user-message';

describe('user-facing feedback', () => {
  it('preserves actionable validation and account messages', () => {
    expect(userMessage('The email or password is incorrect.')).toBe('The email or password is incorrect.');
    expect(userMessage('Attachment exceeds the 10 MB limit.')).toBe('Attachment exceeds the 10 MB limit.');
    expect(userMessage('Profile saved.', 'en', 'success')).toBe('Profile saved.');
  });

  it('replaces internal technical details with localized messages', () => {
    const internal = [
      'Check the database connection and try again.',
      'Request failed: POST http://localhost:3001/api/projects',
      'Missing BLINKERA_SECRET configuration',
      'Failed query: select * from users',
      new Error('Unexpected token < in JSON at position 0'),
      'Account access is not configured in this environment.',
      { message: 'ECONNREFUSED 127.0.0.1:5433' }
    ];
    for (const input of internal) {
      for (const locale of ['en', 'ar']) {
        const result = userMessage(input, locale);
        expect(result).not.toMatch(/database|localhost|BLINKERA_SECRET|select \*|JSON|ECONNREFUSED|configured/i);
        expect(result.length).toBeGreaterThan(0);
      }
    }
    expect(userMessage('Internal server error', 'ar')).toBe(genericFeedback('ar'));
  });

  it('localizes network, authentication, and common account errors', () => {
    expect(userMessage(new TypeError('Failed to fetch'), 'ar')).toContain('الإنترنت');
    expect(userMessage('The email or password is incorrect.', 'ar')).toBe('البريد الإلكتروني أو كلمة المرور غير صحيحة.');
    expect(httpErrorMessage(401)).toContain('sign in');
    expect(httpErrorMessage(500)).toBe(genericFeedback('en'));
    expect(userMessage(['unexpected'], 'en')).toBe(genericFeedback('en'));
  });

  it('keeps test payment disclosures', () => {
    const message = 'Test payment confirmed. No real money was charged.';
    expect(userMessage(message, 'en', 'success')).toBe(message);
  });
});
