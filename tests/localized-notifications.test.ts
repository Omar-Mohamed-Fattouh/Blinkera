import { describe, expect, it } from 'vitest';
import ar from '../frontend/messages/ar.json';
import en from '../frontend/messages/en.json';
import { localizeNotification } from '../frontend/src/lib/i18n/notification-arabic';
import type { TranslateFn } from '../frontend/src/lib/i18n/notification-copy';

function translator(messages: typeof ar.Notifications | typeof en.Notifications): TranslateFn {
  const get = (key: string): string | undefined => {
    const [group, name] = key.split('.');
    const section = (messages as unknown as Record<string, Record<string, string>>)[group!];
    return section?.[name!];
  };
  const t = ((key: string, values?: Record<string, string | number | Date>) => {
    const value = get(key) ?? key;
    return value.replace(/\{(\w+)\}/g, (_, name: string) => String(values?.[name] ?? ''));
  }) as TranslateFn;
  t.has = (key: string) => get(key) !== undefined;
  return t;
}

describe('localized notifications', () => {
  const arabic = translator(ar.Notifications);
  const english = translator(en.Notifications);

  it('shows the specific event instead of a generic notification category', () => {
    expect(localizeNotification(arabic, 'ar', {
      kind: 'negotiation_message', title: 'New review received', body: 'توريد أقمشة — بني سويف'
    })).toEqual({ title: 'وصل تقييم جديد', body: 'توريد أقمشة — بني سويف' });
    expect(localizeNotification(arabic, 'ar', {
      kind: 'requirement_clarification', title: 'New engagement dispute', body: 'مشروع'
    }).title).toBe('نزاع جديد بشأن تنفيذ عمل');
  });

  it('preserves project names and locations', () => {
    expect(localizeNotification(arabic, 'ar', {
      kind: 'opportunity_matched', title: 'New matched opportunity', body: 'توريد أقمشة — بني سويف'
    }).body).toContain('توريد أقمشة — بني سويف');
    expect(localizeNotification(english, 'en', {
      kind: 'opportunity_matched', title: 'New matched opportunity', body: 'Textiles: Supplier — Factory project'
    }).body).toContain('Factory project');
  });

  it('translates verification, payment, and support details', () => {
    expect(localizeNotification(arabic, 'ar', {
      kind: 'requirement_clarification', title: 'Provider verification update', body: 'documents: rejected — ارفع نسخة أوضح'
    }).body).toBe('المستندات: مرفوض — ارفع نسخة أوضح');
    expect(localizeNotification(arabic, 'ar', {
      kind: 'payment_updated', title: 'Platform payment received',
      body: 'Blinkera received your platform fee (1000.00 EGP). This is not a project budget payment.'
    }).body).toBe('استلمت بلينكيرا رسوم المنصة (1000.00 EGP). هذه الرسوم منفصلة عن ميزانية المشروع.');
    expect(localizeNotification(arabic, 'ar', {
      kind: 'support_ticket_updated', title: 'Support ticket updated', body: 'اختيار مورد → RESOLVED'
    }).body).toBe('اختيار مورد (تم حلها)');
  });

  it('keeps English notifications and unknown content readable', () => {
    expect(localizeNotification(english, 'en', {
      kind: 'negotiation_message', title: 'New review received', body: 'Project'
    }).body).toBe('Project');
    expect(localizeNotification(arabic, 'ar', {
      kind: 'unknown', title: 'Custom title', body: 'Custom body'
    })).toEqual({ title: 'Custom title', body: 'Custom body' });
  });
});
