'use client';

import { useState } from 'react';
import { opportunityCriteriaSchema } from '@blinkera/domain/provider-commercial';
import { EcoClientError, styles as s, useEco, useEcoAction } from './common';
import {
  ActionError, Check, Field, linesOf, list, localDateTime, rec, str, trimDecimal, useAccount
} from './commercial-common';

type TextKey =
  | 'buyerIndustry' | 'quantity' | 'quantityUnit' | 'scope' | 'location' | 'country'
  | 'timeline' | 'maxLeadTimeDays' | 'budgetMin' | 'budgetMax' | 'currency'
  | 'proposalDeadline' | 'responseInformation' | 'publicSummary';
type ListKey =
  | 'requiredProducts' | 'requiredCapabilities' | 'specifications' | 'requiredCertifications'
  | 'deliveryRequirements' | 'mandatoryConstraints' | 'constraints';

const textKeys: TextKey[] = [
  'buyerIndustry', 'quantity', 'quantityUnit', 'scope', 'location', 'country',
  'timeline', 'maxLeadTimeDays', 'budgetMin', 'budgetMax', 'currency',
  'proposalDeadline', 'responseInformation', 'publicSummary'
];
const listKeys: ListKey[] = [
  'requiredProducts', 'requiredCapabilities', 'specifications', 'requiredCertifications',
  'deliveryRequirements', 'mandatoryConstraints', 'constraints'
];

type Form = Record<TextKey | ListKey, string> & { remote: boolean; budgetVisible: boolean; urgent: boolean };

function unwrap(initial: unknown) {
  const value = rec(initial);
  if ('requirements' in value) return rec(value.requirements);
  return value;
}

function toForm(initial: unknown): Form {
  const value = unwrap(initial);
  const form = { remote: value.remote === true, budgetVisible: value.budgetVisible === true, urgent: value.urgent === true } as Form;
  for (const key of textKeys) form[key] = str(value[key]);
  for (const key of listKeys) form[key] = list(value[key]).join('\n');
  form.quantity = trimDecimal(value.quantity);
  form.proposalDeadline = value.proposalDeadline instanceof Date
    ? localDateTime(value.proposalDeadline.toISOString())
    : localDateTime(str(value.proposalDeadline));
  return form;
}

type EditorProps = {
  opportunityId: string;
  initial: unknown;
  onSaved?: () => void;
};

export function OpportunityRequirementsEditor(props: EditorProps) {
  return <RequirementsForm key={`${props.opportunityId}:${JSON.stringify(props.initial ?? null)}`} {...props} />;
}

function RequirementsForm({ opportunityId, initial, onSaved }: EditorProps) {
  const { t, call, organizationId } = useEco();
  const [form, setForm] = useState<Form>(() => toForm(initial));
  const [errors, setErrors] = useState<Record<string, string>>({});
  const action = useEcoAction();
  const account = useAccount();
  const current = account.data?.organizations.find((o) => o.id === organizationId);
  const isBuyer = current?.kind === 'customer';
  const original = unwrap(initial);

  const set = (key: TextKey | ListKey, value: string) => {
    setForm((prev) => ({ ...prev, [key]: value }));
    setErrors((prev) => {
      if (!prev[key]) return prev;
      const next = { ...prev };
      delete next[key];
      return next;
    });
  };

  async function save() {
    const result = await action.run(async () => {
      const local: Record<string, string> = {};
      let deadline: string | null = null;
      if (form.proposalDeadline) {
        const originalDeadline = original.proposalDeadline instanceof Date
          ? original.proposalDeadline.toISOString() : str(original.proposalDeadline);
        if (originalDeadline && localDateTime(originalDeadline) === form.proposalDeadline) {
          deadline = new Date(originalDeadline).toISOString();
        } else {
          const parsed = new Date(form.proposalDeadline);
          if (Number.isNaN(parsed.getTime())) local.proposalDeadline = t('Enter a valid deadline.', 'أدخل موعدًا نهائيًا صالحًا.');
          else deadline = parsed.toISOString();
        }
      }
      let maxLeadTimeDays: number | null = null;
      if (form.maxLeadTimeDays.trim()) {
        if (!/^\d+$/.test(form.maxLeadTimeDays.trim())) {
          local.maxLeadTimeDays = t('Enter a whole number of days.', 'أدخل عدد أيام صحيحًا.');
        } else {
          maxLeadTimeDays = Number(form.maxLeadTimeDays);
        }
      }
      const input: Record<string, unknown> = {
        remote: form.remote,
        budgetVisible: form.budgetVisible,
        urgent: form.urgent
      };
      for (const key of textKeys) input[key] = form[key].trim();
      for (const key of listKeys) input[key] = linesOf(form[key]);
      input.quantity = form.quantity.trim() || null;
      input.budgetMin = form.budgetMin.trim() || null;
      input.budgetMax = form.budgetMax.trim() || null;
      input.currency = form.currency.trim().toUpperCase();
      input.maxLeadTimeDays = maxLeadTimeDays;
      input.proposalDeadline = deadline;

      const parsed = opportunityCriteriaSchema.safeParse(input);
      if (!parsed.success) {
        for (const issue of parsed.error.issues) {
          const key = String(issue.path[0] ?? '');
          if (!local[key]) local[key] = t(issue.message, `قيمة غير صالحة: ${issue.message}`);
        }
      }
      setErrors(local);
      if (Object.keys(local).length || !parsed.success) {
        throw new EcoClientError(t('Check the highlighted fields.', 'راجع الحقول المحددة.'));
      }
      return call('saveEcoOpportunityRequirements', opportunityId, parsed.data);
    }, t('Opportunity requirements saved.', 'تم حفظ متطلبات الفرصة.'));
    if (result.ok) onSaved?.();
  }

  const field = (
    key: TextKey,
    label: string,
    options: {
      type?: 'text' | 'textarea' | 'decimal' | 'integer' | 'datetime-local';
      maxLength?: number;
      wide?: boolean;
      hint?: string;
      dir?: 'ltr' | 'rtl' | 'auto';
    } = {}
  ) => (
    <Field key={key} label={label} value={form[key]} onChange={(v) => set(key, v)}
      error={errors[key]} {...options} />
  );

  const listField = (key: ListKey, label: string) => (
    <Field key={key} label={label} type="textarea" value={form[key]} onChange={(v) => set(key, v)}
      hint={t('One item per line, up to 40 items.', 'عنصر واحد في كل سطر، بحد أقصى 40 عنصرًا.')}
      error={errors[key]} />
  );

  const budgetDisclosureLocked = !isBuyer && original.budgetVisible !== true;

  return (
    <form className={s.form} onSubmit={(e) => { e.preventDefault(); void save(); }}>
      <fieldset disabled={action.busy} style={{ border: 0, padding: 0, margin: 0, minWidth: 0 }} className={s.form}>
        <h3>{t('Requirements', 'المتطلبات')}</h3>
        <div className={s.grid}>
          {field('publicSummary', t('Summary for providers', 'ملخص للموردين'), {
            type: 'textarea', maxLength: 2000, wide: true,
            hint: t('Leave empty to use the existing opportunity brief. Do not include contact details.', 'اتركه فارغًا لاستخدام وصف الفرصة الحالي. لا تُدرج بيانات التواصل.')
          })}
          {field('buyerIndustry', t('Buyer industry', 'قطاع المشتري'), { maxLength: 120 })}
          {listField('requiredProducts', t('Required products and services', 'المنتجات والخدمات المطلوبة'))}
          {listField('requiredCapabilities', t('Required capabilities', 'القدرات المطلوبة'))}
          {listField('specifications', t('Specifications', 'المواصفات'))}
          {listField('requiredCertifications', t('Required certifications', 'الشهادات المطلوبة'))}
          {field('quantity', t('Quantity', 'الكمية'), { type: 'decimal', maxLength: 14 })}
          {field('quantityUnit', t('Quantity unit', 'وحدة الكمية'), { maxLength: 60 })}
          {field('scope', t('Scope of work', 'نطاق العمل'), { type: 'textarea', maxLength: 2000, wide: true })}
        </div>

        <h3>{t('Location and delivery', 'الموقع والتسليم')}</h3>
        <div className={s.grid}>
          {field('location', t('Location', 'الموقع'), { maxLength: 160 })}
          {field('country', t('Country', 'الدولة'), { maxLength: 80 })}
          {field('timeline', t('Timeline', 'الجدول الزمني'), { maxLength: 300 })}
          {field('maxLeadTimeDays', t('Maximum lead time (days)', 'الحد الأقصى لمدة التنفيذ (أيام)'), { type: 'integer' })}
          {listField('deliveryRequirements', t('Delivery requirements', 'متطلبات التسليم'))}
          {listField('mandatoryConstraints', t('Mandatory requirements', 'المتطلبات الإلزامية'))}
          {listField('constraints', t('Other constraints', 'قيود أخرى'))}
          {field('proposalDeadline', t('Proposal deadline', 'الموعد النهائي لتقديم العروض'), {
            type: 'datetime-local',
            hint: t('Your local time zone.', 'حسب منطقتك الزمنية المحلية.')
          })}
          {field('responseInformation', t('Response instructions', 'تعليمات الرد'), { type: 'textarea', maxLength: 2000, wide: true })}
        </div>
        <Check checked={form.remote} onChange={(v) => setForm((p) => ({ ...p, remote: v }))}>
          {t('Remote delivery is supported', 'يمكن التنفيذ عن بُعد')}
        </Check>
        <Check checked={form.urgent} onChange={(v) => setForm((p) => ({ ...p, urgent: v }))}>
          {t('Urgent opportunity', 'فرصة عاجلة')}
        </Check>

        <h3>{t('Budget', 'الميزانية')}</h3>
        <div className={s.grid3}>
          {field('budgetMin', t('Minimum budget', 'الحد الأدنى للميزانية'), { type: 'decimal' })}
          {field('budgetMax', t('Maximum budget', 'الحد الأقصى للميزانية'), { type: 'decimal' })}
          {field('currency', t('Currency', 'العملة'), { maxLength: 3, dir: 'ltr', hint: t('Three-letter code, for example EGP or USD.', 'رمز من ثلاثة أحرف، مثل EGP أو USD.') })}
        </div>
        <Check checked={form.budgetVisible} disabled={budgetDisclosureLocked}
          onChange={(v) => setForm((p) => ({ ...p, budgetVisible: v }))}>
          {t('Show the budget to providers', 'إظهار الميزانية للموردين')}
        </Check>
        {!isBuyer ? (
          <p className={s.hint}>{t('Only the buyer can authorize disclosure of the budget. Operations can hide a disclosed budget.', 'المشتري وحده يملك صلاحية السماح بإظهار الميزانية. ويمكن لفريق العمليات إخفاء الميزانية المعلنة.')}</p>
        ) : null}
      </fieldset>
      <ActionError error={action.error} />
      <div className={s.actions}>
        <button type="submit" className={`${s.button} ${s.primary}`} disabled={action.busy}>
          {action.busy ? t('Saving…', 'جارٍ الحفظ…') : t('Save requirements', 'حفظ المتطلبات')}
        </button>
      </div>
    </form>
  );
}
