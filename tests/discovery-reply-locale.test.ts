import { describe, expect, it } from 'vitest';
import {
  resolveDiscoveryReplyLocale,
  runConversationalDiscoveryTurn
} from '../ai/src/conversational-discovery';
import { createEmptyLiveBusinessBrief } from '../shared/domain/src/conversational-discovery';

describe('discovery reply language', () => {
  it('answers in Arabic when the customer writes Arabic on an English session', async () => {
    expect(resolveDiscoveryReplyLocale('en', 'عايز أصنع تيشيرتات في القاهرة')).toBe('ar');
    expect(resolveDiscoveryReplyLocale('en', 'تمام', [
      { role: 'user', content: 'عايز أفتح مصنع' }
    ])).toBe('ar');
    expect(resolveDiscoveryReplyLocale('en', 'I need a clothing factory')).toBe('en');

    const turn = await runConversationalDiscoveryTurn(
      {
        locale: 'en',
        currentBrief: createEmptyLiveBusinessBrief(''),
        messages: [],
        latestUserMessage: 'عايز أصنع تيشيرتات قطن في القاهرة بميزانية 200 ألف جنيه.'
      },
      { environment: { BLINKERA_AI_PROVIDER: 'deterministic_dev' } }
    );

    expect(turn.status).toBe('ok');
    expect(turn.reply).toMatch(/[\u0600-\u06FF]/);
  });
});
