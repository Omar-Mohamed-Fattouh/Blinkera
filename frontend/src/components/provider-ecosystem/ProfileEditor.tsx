'use client';

import {
  createContext, useCallback, useContext, useEffect, useId, useRef, useState,
  type ReactNode
} from 'react';
import {
  asList, asText, capacityFieldsFor, EcoValidationError, entityDef, familiesFor,
  fieldVisible, hasValue, offeringFieldsFor, validateEcoConsistency, validateEcoFields,
  type EcoData, type EcoEntityKey, type EcoField, type EcoValue
} from '@blinkera/domain/provider-ecosystem';
import { getProviderType } from '@blinkera/domain/provider-types';
import { EcoClientError, Status, fileUrl, statusLabel, styles as s, useEco, useEcoAction } from './common';
import {
  attributeDefinitions, categoryLabel, currencies, day, displayText, fieldLabel,
  initialData, isSecret, listTypes, normalized, purposeLabel, sameValue,
  setFieldVisibility, typeLabel, visibleField,
  type ProfileFile, type ProfileRecord, type Workspace
} from './profile-utils';
import p from './profile.module.css';

export type EditorHandle = {
  entity: EcoEntityKey;
  isNew: boolean;
  dirty: () => boolean;
  save: () => Promise<boolean>;
};

type ProfileContextValue = {
  workspace: Workspace;
  editable: boolean;
  reload: () => Promise<void>;
  register: (id: string, handle: EditorHandle) => () => void;
};

export const ProfileContext = createContext<ProfileContextValue | null>(null);

export function useProfile() {
  const value = useContext(ProfileContext);
  if (!value) throw new Error('Profile context is missing.');
  return value;
}

export function useProviderContext() {
  const { workspace } = useProfile();
  const identity = workspace.bundle.records.identity[0]?.data ?? {};
  const spec = workspace.bundle.records.specializations[0]?.data ?? {};
  const context = {
    providerType: asText(identity.providerTypeSlug) || null,
    secondaryTypes: asList(identity.secondaryTypes),
    categories: [...new Set([...asList(spec.primaryCategories), ...asList(spec.secondaryCategories)])]
  };
  return { identity, context, families: familiesFor(context), individual: identity.entityKind === 'individual' };
}

export function ConfirmDelete({ onConfirm, disabled, label, message }: {
  onConfirm: () => void | Promise<void>;
  disabled?: boolean;
  label?: string;
  message?: string;
}) {
  const { t } = useEco();
  const [confirming, setConfirming] = useState(false);
  if (!confirming) {
    return <button type="button" className={`${s.button} ${s.danger}`} disabled={disabled} onClick={() => setConfirming(true)}>{label ?? t('Delete', 'حذف')}</button>;
  }
  return (
    <span className={s.actions} role="group" aria-label={t('Confirm deletion', 'تأكيد الحذف')}>
      <span className={s.hint}>{message ?? t('Delete permanently?', 'هل تريد الحذف نهائيًا؟')}</span>
      <button type="button" className={`${s.button} ${s.danger}`} disabled={disabled} onClick={() => { setConfirming(false); void onConfirm(); }}>{t('Confirm delete', 'تأكيد الحذف')}</button>
      <button type="button" className={s.button} disabled={disabled} onClick={() => setConfirming(false)}>{t('Cancel', 'إلغاء')}</button>
    </span>
  );
}

type Snapshot = {
  data: EcoData;
  attributes: EcoData;
  publicFields: string[];
  updatedAt: string | null;
};

function snapshot(entity: EcoEntityKey, record?: ProfileRecord, defaults?: EcoData): Snapshot {
  return {
    data: initialData(entity, record, defaults),
    attributes: { ...(record?.attributes ?? {}) },
    publicFields: [...(record?.publicFields ?? [])],
    updatedAt: record?.updatedAt ?? null
  };
}

export function RecordEditor({
  entity, record, defaults, primaryFields, onSaved, onCancel, description
}: {
  entity: EcoEntityKey;
  record?: ProfileRecord;
  defaults?: EcoData;
  primaryFields?: string[];
  onSaved?: (id: string) => void;
  onCancel?: () => void;
  description?: ReactNode;
}) {
  const { workspace, editable, reload, register } = useProfile();
  const { t, locale, call, upload, href } = useEco();
  const { identity, context } = useProviderContext();
  const def = entityDef(entity);
  const uid = useId();
  const action = useEcoAction();
  const [base, setBase] = useState<Snapshot>(() => snapshot(entity, record, defaults));
  const [draft, setDraft] = useState<Snapshot>(() => snapshot(entity, record, defaults));
  const [resetCount, setResetCount] = useState(0);
  const [advancedOpen, setAdvancedOpen] = useState(false);
  const [pendingFile, setPendingFile] = useState<File | null>(null);
  const [createdId, setCreatedId] = useState<string | null>(null);
  const isNew = !record && !def.singleton;

  const attributeFields = entity === 'capacity'
    ? capacityFieldsFor(context)
    : entity === 'offerings'
      ? offeringFieldsFor({ categories: hasValue(draft.data.category) ? [asText(draft.data.category)] : [] })
      : [];

  const changes: EcoData = {};
  for (const field of def.fields) {
    const value = draft.data[field.key];
    if (!fieldVisible(field, draft.data)) continue;
    if (!sameValue(value, base.data[field.key], field)) {
      changes[field.key] = normalized(value, field);
    } else if (isNew && (field.required || field.default !== undefined) && hasValue(value)) {
      changes[field.key] = normalized(value, field);
    }
  }
  const attributeChanges: EcoData = {};
  for (const field of attributeFields) {
    if (!sameValue(draft.attributes[field.key], base.attributes[field.key], field)) {
      attributeChanges[field.key] = normalized(draft.attributes[field.key], field);
    }
  }

  const visibilityChanged = JSON.stringify([...draft.publicFields].sort()) !== JSON.stringify([...base.publicFields].sort());
  const dirty = isNew
    ? def.fields.some((field) => !sameValue(draft.data[field.key], base.data[field.key], field)) ||
      Object.keys(attributeChanges).length > 0 || visibilityChanged || !!pendingFile
    : Object.keys(changes).length > 0 || Object.keys(attributeChanges).length > 0 || visibilityChanged;

  const latestKey = JSON.stringify(record ? [record.id, record.data, record.attributes, record.publicFields, record.updatedAt] : null);
  const [seen, setSeen] = useState(latestKey);
  if (seen !== latestKey) {
    setSeen(latestKey);
    if (!dirty && record) {
      const next = snapshot(entity, record);
      setBase(next);
      setDraft(next);
      setResetCount((count) => count + 1);
    }
  }

  const setValue = (key: string, value: EcoValue, attribute = false) => {
    setDraft((current) => attribute
      ? { ...current, attributes: { ...current.attributes, [key]: value } }
      : { ...current, data: { ...current.data, [key]: value } });
  };

  const save = async (): Promise<boolean> => {
    if (!editable) return false;
    if (!dirty && !isNew) return true;
    if (createdId) return true;
    const result = await action.run(async () => {
      let data: EcoData;
      try {
        const validated = validateEcoFields(def.fields, changes, { partial: true, existing: base.data });
        // Previously saved organization fields are retained privately when switching to an individual.
        validateEcoConsistency(entity, validated);
        validateEcoFields(attributeFields, attributeChanges, { partial: true, existing: base.attributes });
        data = changes;
      } catch (error) {
        if (error instanceof EcoValidationError) {
          const field = def.fields.find((f) => f.key === error.field) ?? attributeFields.find((f) => f.key === error.field);
          if (field && (field.advanced || (primaryFields && !primaryFields.includes(field.key)))) setAdvancedOpen(true);
          const label = field ? fieldLabel(field, locale) : '';
          const message = locale === 'ar'
            ? `${label ? `${label}: ` : ''}${field && error.message.endsWith('is required.') ? 'هذا الحقل مطلوب.' : `تحقق من القيمة المدخلة. (${error.message})`}`
            : error.message;
          throw new EcoClientError(message, error.field);
        }
        throw error;
      }

      // Persist the displayed identity defaults on the first save if the backend needs them.
      const payloadData = { ...data };
      if (entity === 'identity' && !record?.createdAt) {
        for (const key of ['displayName', 'entityKind']) {
          if (!(key in payloadData) && hasValue(draft.data[key])) payloadData[key] = draft.data[key]!;
        }
      }

      const allowedVisibility = new Set<string>();
      for (const field of def.fields) {
        if (!isSecret(field)) {
          allowedVisibility.add(field.key);
          allowedVisibility.add(`-${field.key}`);
        }
      }
      for (const field of attributeFields) {
        allowedVisibility.add(`attributes.${field.key}`);
        allowedVisibility.add(`-attributes.${field.key}`);
      }

      const saved = await call('saveProviderRecord', entity, {
        ...(record && !def.singleton ? { id: record.id } : {}),
        data: payloadData,
        ...(Object.keys(attributeChanges).length ? { attributes: attributeChanges } : {}),
        ...(visibilityChanged ? { publicFields: draft.publicFields.filter((key) => allowedVisibility.has(key)) } : {}),
        ...(record?.updatedAt ? { expectedUpdatedAt: base.updatedAt } : {})
      });

      let uploadError: unknown = null;
      if (entity === 'documents' && isNew && pendingFile) {
        try {
          await upload(pendingFile, {
            entityType: 'documents', entityId: saved.id, purpose: 'certificate',
            visibility: 'private', sharedOrganizationIds: []
          });
        } catch (error) {
          uploadError = error;
        }
      }
      const next: Snapshot = {
        data: { ...draft.data },
        attributes: { ...draft.attributes },
        publicFields: [...draft.publicFields],
        updatedAt: base.updatedAt
      };
      setBase(next);
      if (isNew) setCreatedId(saved.id);
      await reload();
      onSaved?.(saved.id);
      if (uploadError) {
        throw new EcoClientError(t(
          `The document record was saved, but the file upload failed. Upload the file from the saved document. ${uploadError instanceof Error ? uploadError.message : ''}`,
          `تم حفظ سجل المستند، لكن تعذّر رفع الملف. ارفع الملف من المستند المحفوظ. ${uploadError instanceof Error ? uploadError.message : ''}`
        ));
      }
      return saved;
    }, t('Changes saved.', 'تم حفظ التغييرات.'));
    return result.ok;
  };

  const handleRef = useRef<EditorHandle>({ entity, isNew, dirty: () => dirty, save });
  useEffect(() => {
    handleRef.current = { entity, isNew, dirty: () => dirty, save };
  });
  useEffect(() => register(uid, {
    entity,
    isNew,
    dirty: () => handleRef.current.dirty(),
    save: () => handleRef.current.save()
  }), [register, uid, entity, isNew]);

  const discard = () => {
    const next = snapshot(entity, record, defaults);
    setBase(next);
    setDraft(next);
    setPendingFile(null);
    setResetCount((count) => count + 1);
    action.setError(null);
  };

  if (!editable) {
    return <ReadOnlyRecord entity={entity} record={record} />;
  }

  const applicable = def.fields.filter((field) => fieldVisible(field, draft.data));
  const isAdvanced = (field: EcoField) => {
    if (field.required) return false;
    if (primaryFields) return !primaryFields.includes(field.key);
    return !!field.advanced;
  };
  const basic = applicable.filter((field) => !isAdvanced(field));
  const advanced = applicable.filter(isAdvanced);
  const basicAttributes = attributeFields.filter((field) => !field.advanced);
  const advancedAttributes = attributeFields.filter((field) => field.advanced);

  const renderField = (original: EcoField, attribute = false) => {
    let field = original;
    if (entity === 'identity' && draft.data.entityKind === 'individual') {
      const individualLabels: Record<string, [string, string]> = {
        displayName: ['Professional display name', 'الاسم المهني الظاهر'],
        providerTypeSlug: ['Professional type', 'نوع النشاط المهني'],
        yearEstablished: ['Year started', 'سنة بدء العمل'],
        hqCountry: ['Country', 'الدولة'],
        hqCity: ['City', 'المدينة'],
        websiteUrl: ['Website', 'الموقع الإلكتروني'],
        businessEmail: ['Professional email', 'البريد الإلكتروني المهني'],
        businessPhone: ['Professional phone', 'هاتف العمل']
      };
      const labels = individualLabels[field.key];
      if (labels) field = { ...field, en: labels[0], ar: labels[1] };
    }
    const id = `${uid}-${attribute ? 'attr-' : ''}${field.key}`;
    const label = fieldLabel(field, locale);
    const value = attribute ? draft.attributes[field.key] : draft.data[field.key];
    const change = (next: EcoValue) => setValue(field.key, next, attribute);
    const secret = isSecret(field);
    const isPublic = visibleField(draft, field, attribute);
    const multi = ['categories', 'offerings'].includes(field.type) || (entity === 'identity' && field.key === 'secondaryTypes');
    const wide = multi || field.type === 'long';
    const hint = field.hint ? field.hint[locale === 'ar' ? 1 : 0] : '';
    const describedBy = `${id}-hint`;

    let control: ReactNode;
    if (multi) {
      let options: Array<{ value: string; label: string; disabled?: boolean }> = [];
      const selected = asList(value);
      if (field.type === 'categories') {
        const suggested = new Set(
          [asText(identity.providerTypeSlug), ...context.secondaryTypes]
            .flatMap((type) => getProviderType(type)?.suggestedCategorySlugs ?? [])
        );
        const sorted = [...workspace.categories].sort((a, b) => Number(suggested.has(b.slug)) - Number(suggested.has(a.slug)));
        options = sorted.map((category) => {
          const other = field.key === 'primaryCategories' ? asList(draft.data.secondaryCategories)
            : field.key === 'secondaryCategories' ? asList(draft.data.primaryCategories) : [];
          return {
            value: category.slug,
            label: `${categoryLabel(category.slug, locale, workspace.categories)}${suggested.has(category.slug) ? t(' (suggested)', ' (مقترح)') : ''}`,
            disabled: other.includes(category.slug) && !selected.includes(category.slug)
          };
        });
      } else if (field.type === 'offerings') {
        options = workspace.bundle.records.offerings.filter((o) => entity !== 'offerings' || o.id !== record?.id)
          .map((o) => ({ value: o.id, label: asText(o.data.title) }));
      } else {
        options = workspace.types.filter((type) => type.slug !== draft.data.providerTypeSlug || selected.includes(type.slug))
          .map((type) => ({ value: type.slug, label: typeLabel(type.slug, locale, workspace.types) }));
      }
      for (const item of selected) {
        if (!options.some((o) => o.value === item)) {
          options.push({ value: item, label: field.type === 'categories' ? categoryLabel(item, locale, workspace.categories) : item });
        }
      }
      control = (
        <fieldset id={id} className={p.fieldset} style={{ gap: 5 }} aria-describedby={hint ? describedBy : undefined}>
          <legend className={p.legend}>{label}{field.required ? ' *' : ''}</legend>
          {options.length ? (
            <div className={s.choices}>
              {options.map((option) => (
                <label className={s.check} key={option.value}>
                  <input type="checkbox" checked={selected.includes(option.value)}
                    disabled={option.disabled || (!selected.includes(option.value) && selected.length >= 50)}
                    onChange={(event) => change(event.target.checked ? [...selected, option.value] : selected.filter((item) => item !== option.value))} />
                  <span>{option.label}</span>
                </label>
              ))}
            </div>
          ) : <span className={s.hint}>{t('No options available.', 'لا توجد خيارات متاحة.')}</span>}
        </fieldset>
      );
    } else if (field.type === 'list' || field.type === 'urls') {
      control = <ListInput key={`${id}-${resetCount}`} id={id} value={asList(value)} onChange={change}
        describedBy={describedBy} ltr={field.type === 'urls' || field.key === 'currencies'}
        uppercase={entity === 'commercial' && field.key === 'currencies'} />;
    } else if (field.type === 'select' || field.type === 'category') {
      let options = field.type === 'category'
        ? workspace.categories.map((c) => ({ value: c.slug, label: categoryLabel(c.slug, locale, workspace.categories) }))
        : field.options
          ? field.options.map((o) => ({ value: o.value, label: locale === 'ar' ? o.ar : o.en }))
          : workspace.types.map((type) => ({ value: type.slug, label: typeLabel(type.slug, locale, workspace.types) }));
      if (entity === 'documents' && field.key === 'documentKind' && draft.data.documentKind !== 'business_registration' && identity.entityKind === 'individual') {
        options = options.filter((o) => o.value !== 'business_registration');
      }
      if (field.type === 'category') {
        const preferred = new Set(context.categories);
        options = [...options].sort((a, b) => Number(preferred.has(b.value)) - Number(preferred.has(a.value)));
      }
      if (entity === 'identity' && field.key === 'providerTypeSlug' && draft.data.entityKind === 'individual') {
        const preferred = ['individual-professional', 'freelancer', 'consultant'];
        options = [...options].sort((a, b) => Number(preferred.includes(b.value)) - Number(preferred.includes(a.value)));
      }
      const current = asText(value);
      if (current && !options.some((o) => o.value === current)) options.push({ value: current, label: current });
      control = (
        <select id={id} value={current} required={field.required} onChange={(event) => change(event.target.value || null)} aria-describedby={hint ? describedBy : undefined}>
          <option value="">{t('Select…', 'اختر…')}</option>
          {options.map((option) => <option key={option.value} value={option.value}>{option.label}</option>)}
        </select>
      );
    } else if (field.type === 'bool') {
      control = (
        <select id={id} value={typeof value === 'boolean' ? String(value) : ''} onChange={(event) => change(event.target.value === '' ? null : event.target.value === 'true')}>
          <option value="">{t('Not specified', 'غير محدد')}</option>
          <option value="true">{t('Yes', 'نعم')}</option>
          <option value="false">{t('No', 'لا')}</option>
        </select>
      );
    } else if (field.type === 'long') {
      control = <textarea id={id} dir="auto" rows={3} value={asText(value)} required={field.required}
        maxLength={field.max ?? 4000} onChange={(event) => change(event.target.value)}
        aria-describedby={hint ? describedBy : undefined} />;
    } else {
      const ltr = ['url', 'email', 'number', 'money', 'currency', 'date'].includes(field.type) || field.key === 'businessPhone';
      control = (
        <>
          <input id={id}
            type={field.type === 'date' ? 'date' : field.type === 'email' ? 'email' : field.type === 'url' ? 'url' : 'text'}
            dir={ltr ? 'ltr' : 'auto'}
            inputMode={field.type === 'number' || field.type === 'money' ? 'decimal' : field.key === 'businessPhone' ? 'tel' : undefined}
            value={asText(value)} required={field.required}
            maxLength={field.type === 'currency' ? 3 : field.max ?? (secret ? 500 : 300)}
            autoComplete={secret ? 'off' : undefined}
            list={field.type === 'currency' ? `${id}-currencies` : undefined}
            placeholder={field.type === 'currency' ? 'EGP' : field.type === 'url' ? 'https://' : undefined}
            onChange={(event) => change(field.type === 'currency' ? event.target.value.toUpperCase() : event.target.value)}
            aria-describedby={hint ? describedBy : undefined} />
          {field.type === 'currency' ? <datalist id={`${id}-currencies`}>{currencies.map((c) => <option key={c} value={c} />)}</datalist> : null}
          {secret && hasValue(value) ? (
            <button type="button" className={s.linkButton} onClick={() => change(null)}>{t('Clear saved value', 'مسح القيمة المحفوظة')}</button>
          ) : null}
        </>
      );
    }

    const visibilityControl = secret ? (
      <span className={s.hint}>{t('Secret — never public', 'سري — لا يُنشر مطلقًا')}</span>
    ) : field.key === 'visibility' ? null : entity === 'documents' ? (
      ['title', 'documentKind', 'issuingAuthority', 'expirationDate'].includes(field.key) &&
      draft.data.showCredential === true &&
      !['identity', 'tax_document'].includes(asText(draft.data.documentKind)) ? (
        <label className={p.visibility}>
          <input type="checkbox" checked={!draft.publicFields.includes(`-${field.key}`)}
            aria-label={t(`Show ${label} publicly`, `إظهار ${label} للعامة`)}
            onChange={(event) => {
              const checked = event.target.checked;
              setDraft((current) => ({
                ...current,
                publicFields: [
                  ...current.publicFields.filter((key) => key !== field.key && key !== `-${field.key}`),
                  ...(checked ? [] : [`-${field.key}`])
                ]
              }));
            }} />
          {draft.publicFields.includes(`-${field.key}`) ? t('Private', 'خاص') : t('Public after verification', 'عام بعد التوثيق')}
        </label>
      ) : null
    ) : (
      <label className={p.visibility}>
        <input type="checkbox" checked={isPublic}
          aria-label={t(`Show ${label} publicly`, `إظهار ${label} للعامة`)}
          onChange={(event) => {
            const checked = event.target.checked;
            setDraft((current) => ({ ...current, publicFields: setFieldVisibility(current.publicFields, field, checked, attribute) }));
          }} />
        {isPublic ? t('Public', 'عام') : t('Private', 'خاص')}
      </label>
    );

    const listHint = field.type === 'list' || field.type === 'urls'
      ? entity === 'commercial' && field.key === 'currencies'
        ? t('One three-letter currency code per line, such as EGP or USD.', 'رمز عملة من ثلاثة أحرف في كل سطر، مثل EGP أو USD.')
        : t('Enter one item per line. Up to 50 items.', 'أدخل عنصرًا واحدًا في كل سطر. بحد أقصى 50 عنصرًا.')
      : '';

    return (
      <div className={`${s.field} ${wide ? s.wide : ''}`} key={`${attribute ? 'attributes.' : ''}${field.key}`}>
        <div className={p.fieldHead}>
          {multi ? <span /> : <label htmlFor={id}>{label}{field.required ? ' *' : ''}</label>}
          {visibilityControl}
        </div>
        {control}
        {hint || listHint ? <span id={describedBy} className={s.hint}>{[hint, listHint].filter(Boolean).join(' ')}</span> : null}
      </div>
    );
  };

  const verified = record && ['platform_verified', 'client_confirmed', 'verified', 'requires_renewal'].includes(record.verificationStatus);

  return (
    <div className={s.stack}>
      <form className={s.form} noValidate onSubmit={(event) => { event.preventDefault(); void save(); }}>
        {description}
        {entity === 'identity' && draft.data.entityKind === 'individual' ? (
          <p className={s.muted}>
            {t('As an individual professional, you do not need to provide company registration details.', 'بصفتك محترفًا فرديًا، لا تحتاج إلى تقديم بيانات تسجيل شركة.')}
            {def.fields.some((field) => !fieldVisible(field, draft.data) && hasValue(base.data[field.key]))
              ? ' ' + t('Previously saved company details are retained privately and will reappear if you switch back to an organization.', 'تُحفظ بيانات الشركة السابقة بشكل خاص، وتظهر مجددًا إذا عدت إلى حساب مؤسسة.')
              : null}
          </p>
        ) : null}
        {entity === 'experience' && record?.meta.sourceAgreementId ? (
          <div className={s.notice}>{t(
            'This work history comes from a Blinkera engagement. Until the client confirms it, public publication requires confidential mode and an anonymized summary.',
            'سجل العمل هذا ناتج عن تعاون عبر Blinkera. إلى أن يؤكده العميل، يتطلب النشر اختيار الوضع السري وكتابة ملخص مجهول الهوية.'
          )}</div>
        ) : null}
        <fieldset className={p.fieldset} disabled={action.busy || !!createdId}>
          <div className={s.grid}>
            {basic.map((field) => renderField(field))}
            {basicAttributes.map((field) => renderField(field, true))}
          </div>
          {advanced.length || advancedAttributes.length ? (
            <details className={s.disclosure} open={advancedOpen} onToggle={(event) => setAdvancedOpen(event.currentTarget.open)}>
              <summary>{t('Additional details', 'تفاصيل إضافية')} ({advanced.length + advancedAttributes.length})</summary>
              <div className={s.grid}>
                {advanced.map((field) => renderField(field))}
                {advancedAttributes.map((field) => renderField(field, true))}
              </div>
            </details>
          ) : null}
          {entity === 'documents' && isNew ? (
            <div className={s.field}>
              <label htmlFor={`${uid}-document`}>{t('Document file', 'ملف المستند')}</label>
              <input id={`${uid}-document`} type="file" accept=".png,.jpg,.jpeg,.webp,.pdf,.txt"
                onChange={(event) => setPendingFile(event.target.files?.[0] ?? null)} />
              <span className={s.hint}>{t('Always private. Maximum 4 MB. Uploading a document does not verify it.', 'خاص دائمًا. الحد الأقصى 4 ميجابايت. رفع المستند لا يعني توثيقه.')}</span>
            </div>
          ) : null}
        </fieldset>
        <p className={s.hint}>
          {entity === 'documents'
            ? t('Document files and details remain private. Only the name, issuer, and expiration of a verified credential can appear publicly, according to your credential setting.', 'تظل ملفات المستندات وتفاصيلها خاصة. يمكن أن يظهر للعامة فقط اسم الشهادة الموثقة وجهة إصدارها وتاريخ انتهائها، وفقًا لإعداد إظهار الشهادة.')
            : def.singleton
              ? t('Public fields appear when your profile is published. Private fields are available to Blinkera for matching and Operations.', 'تظهر الحقول العامة عند نشر ملفك. تستخدم Blinkera الحقول الخاصة للمطابقة ولدى فريق العمليات.')
              : t('Field visibility applies only when this entire record is public. Private records remain available to Blinkera for matching and Operations.', 'تُطبّق إعدادات ظهور الحقول فقط عندما يكون هذا السجل عامًا. تظل السجلات الخاصة متاحة لـ Blinkera للمطابقة ولدى فريق العمليات.')}
        </p>
        {verified && dirty ? (
          <p className={s.hint}>{t('Changing verified information may require a new review.', 'قد يتطلب تغيير المعلومات الموثقة مراجعة جديدة.')}</p>
        ) : null}
        {action.error ? (
          <div className={s.error} role="alert">
            <span>{action.error}</span>
            <button type="button" className={s.button} onClick={() => void reload()}>{t('Reload saved data', 'إعادة تحميل البيانات المحفوظة')}</button>
          </div>
        ) : null}
        <div className={s.actions}>
          <button type="submit" className={`${s.button} ${s.primary}`} disabled={action.busy || (!dirty && !isNew) || !!createdId}>
            {action.busy ? t('Saving…', 'جارٍ الحفظ…') : isNew ? t('Add', 'إضافة') : t('Save changes', 'حفظ التغييرات')}
          </button>
          {dirty && !isNew ? <button type="button" className={s.button} disabled={action.busy} onClick={discard}>{t('Discard changes', 'تجاهل التغييرات')}</button> : null}
          {onCancel ? <button type="button" className={s.button} disabled={action.busy} onClick={() => {
            if (!dirty || window.confirm(t('Discard unsaved changes?', 'هل تريد تجاهل التغييرات غير المحفوظة؟'))) onCancel();
          }}>{t('Cancel', 'إلغاء')}</button> : null}
          {dirty ? <span className={s.hint} role="status">{t('Unsaved changes', 'تغييرات غير محفوظة')}</span> : null}
        </div>
      </form>
      {entity === 'capacity' && record && Object.keys(record.meta).some((key) => key.startsWith('legacy_')) ? (
        <details className={s.disclosure}>
          <summary>{t('Previously recorded business details', 'تفاصيل النشاط المسجلة سابقًا')}</summary>
          <p className={s.hint}>{t('Transfer any relevant details into the fields above.', 'انقل التفاصيل ذات الصلة إلى الحقول أعلاه.')} <a href={href('/provider/workspace/capabilities')}>{t('Capabilities', 'القدرات')}</a></p>
          <dl className={s.details}>
            {Object.entries(record.meta).filter(([key]) => key.startsWith('legacy_')).map(([key, value]) => (
              <div key={key}><dt>{legacyLabel(key.slice(7), locale)}</dt><dd dir="auto">{String(value ?? '')}</dd></div>
            ))}
          </dl>
        </details>
      ) : null}
      {record ? <Provenance entity={entity} record={record} /> : null}
    </div>
  );
}

function legacyLabel(key: string, locale: string) {
  const labels: Record<string, [string, string]> = {
    products: ['Primary products', 'المنتجات الرئيسية'], processes: ['Processes', 'العمليات'],
    moq: ['Minimum order', 'الحد الأدنى للطلب'], leadTime: ['Lead time', 'مدة التنفيذ'],
    capacity: ['Capacity', 'الطاقة'], equipment: ['Equipment', 'المعدات'],
    materials: ['Materials', 'المواد'], stack: ['Technology stack', 'التقنيات'],
    specialization: ['Specialization', 'التخصص'], specialty: ['Specialty', 'التخصص']
  };
  return labels[key]?.[locale === 'ar' ? 1 : 0] ?? (locale === 'ar' ? 'تفاصيل سابقة' : key.replace(/([a-z])([A-Z])/g, '$1 $2'));
}

function ListInput({ id, value, onChange, describedBy, ltr, uppercase }: {
  id: string; value: string[]; onChange: (value: string[]) => void;
  describedBy: string; ltr: boolean; uppercase: boolean;
}) {
  const [text, setText] = useState(() => value.join('\n'));
  return (
    <textarea id={id} rows={2} style={{ minHeight: 58 }} dir={ltr ? 'ltr' : 'auto'} value={text}
      aria-describedby={describedBy}
      onChange={(event) => {
        const next = uppercase ? event.target.value.toUpperCase() : event.target.value;
        setText(next);
        onChange(next.split('\n'));
      }} />
  );
}

export function Provenance({ entity, record }: { entity: EcoEntityKey; record: ProfileRecord }) {
  const { workspace } = useProfile();
  const { t, locale } = useEco();
  const entries = workspace.provenance.filter((item) => item.entityType === entity && item.entityId === record.id);
  if (!entries.length) return null;
  return (
    <details className={s.disclosure}>
      <summary>{t('Information sources', 'مصادر المعلومات')} ({entries.length})</summary>
      <ProvenanceTable entries={entries} locale={locale} />
    </details>
  );
}

export function ProvenanceTable({ entries, locale, showEntity = false }: {
  entries: Workspace['provenance'];
  locale: 'en' | 'ar';
  showEntity?: boolean;
}) {
  const { t } = useEco();
  const { workspace } = useProfile();
  return (
    <div className={s.tableWrap}>
      <table>
        <thead><tr>
          {showEntity ? <th>{t('Record', 'السجل')}</th> : null}
          <th>{t('Field', 'الحقل')}</th>
          <th>{t('Source', 'المصدر')}</th>
          <th>{t('Date', 'التاريخ')}</th>
        </tr></thead>
        <tbody>
          {entries.map((entry) => {
            const entity = entry.entityType as EcoEntityKey;
            const def = entity in workspace.bundle.records ? entityDef(entity) : null;
            const attribute = entry.field.startsWith('attributes.');
            const key = attribute ? entry.field.slice(11) : entry.field;
            const field = attribute ? attributeDefinitions.find((f) => f.key === key) : def?.fields.find((f) => f.key === key);
            const record = def ? workspace.bundle.records[entity].find((r) => r.id === entry.entityId) : undefined;
            return (
              <tr key={entry.id}>
                {showEntity ? <td dir="auto">{def ? (locale === 'ar' ? def.ar : def.en) : entry.entityType}{record && def && !def.singleton ? ` — ${asText(record.data.title)}` : ''}</td> : null}
                <td>{field ? fieldLabel(field, locale) : entry.field}</td>
                <td>
                  {statusLabel(entry.source, locale)}
                  {entry.confidence !== null ? <span className={s.hint}> · {t('Confidence', 'درجة الثقة')}: {entry.confidence}%</span> : null}
                </td>
                <td>{day(entry.createdAt, locale)}</td>
              </tr>
            );
          })}
        </tbody>
      </table>
    </div>
  );
}

export function ReadOnlyRecord({ entity, record }: { entity: EcoEntityKey; record?: ProfileRecord }) {
  const { workspace } = useProfile();
  const { t, locale } = useEco();
  const { context } = useProviderContext();
  if (!record) return <p className={s.muted}>{t('No information added.', 'لم تتم إضافة معلومات.')}</p>;
  const attrs = entity === 'capacity' ? capacityFieldsFor(context)
    : entity === 'offerings' ? offeringFieldsFor({ categories: [asText(record.data.category)] }) : [];
  const fields = [
    ...entityDef(entity).fields.filter((field) => fieldVisible(field, record.data)).map((field) => ({ field, value: record.data[field.key], attribute: false })),
    ...attrs.map((field) => ({ field, value: record.attributes[field.key], attribute: true }))
  ].filter(({ value }) => hasValue(value));
  if (!fields.length) return <p className={s.muted}>{t('No information added.', 'لم تتم إضافة معلومات.')}</p>;
  return (
    <dl className={s.details}>
      {fields.map(({ field, value, attribute }, index) => (
        <div key={`${field.key}-${index}`} className={field.type === 'long' ? s.wide : undefined}>
          <dt>{fieldLabel(field, locale)}</dt>
          <dd className={s.prewrap} dir="auto">
            {isSecret(field) ? '••••' : displayText(field, value, locale, {
              categories: workspace.categories, types: workspace.types, offerings: workspace.bundle.records.offerings
            })}
            {!isSecret(field) && field.key !== 'visibility' && entity !== 'documents' ? (
              <span className={s.hint}> · {visibleField(record, field, attribute) ? t('Public', 'عام') : t('Private', 'خاص')}</span>
            ) : null}
          </dd>
        </div>
      ))}
    </dl>
  );
}

type Visibility = 'public' | 'private' | 'shared';
type Recipient = { id: string; label: string };

function useRecipients(enabled: boolean) {
  const { call, locale } = useEco();
  const [recipients, setRecipients] = useState<Recipient[]>([]);
  const [error, setError] = useState(false);
  const [loading, setLoading] = useState(false);
  const load = useCallback(async () => {
    setLoading(true);
    setError(false);
    try {
      const rows = await call('listProviderFileRecipients');
      const grouped = new Map<string, string[]>();
      for (const row of rows) grouped.set(row.id, [...(grouped.get(row.id) ?? []), row.label]);
      setRecipients([...grouped].map(([id, labels]) => ({ id, label: [...new Set(labels)].join(' / ') })));
    } catch {
      setError(true);
    } finally {
      setLoading(false);
    }
  }, [call]);
  useEffect(() => {
    if (!enabled) return;
    const timer = window.setTimeout(() => { void load(); }, 0);
    return () => window.clearTimeout(timer);
  }, [enabled, load, locale]);
  return { recipients, error, loading, load };
}

function SharingFields({ visibility, shared, onVisibility, onShared }: {
  visibility: Visibility;
  shared: string[];
  onVisibility: (value: Visibility) => void;
  onShared: (value: string[]) => void;
}) {
  const { t } = useEco();
  const id = useId();
  const { recipients, error, loading, load } = useRecipients(visibility === 'shared');
  return (
    <>
      <div className={s.field}>
        <label htmlFor={id}>{t('File visibility', 'ظهور الملف')}</label>
        <select id={id} value={visibility} onChange={(event) => onVisibility(event.target.value as Visibility)}>
          <option value="private">{t('Private', 'خاص')}</option>
          <option value="public">{t('Public', 'عام')}</option>
          <option value="shared">{t('Shared with selected buyers', 'مُشارك مع مشترين محددين')}</option>
        </select>
      </div>
      {visibility === 'shared' ? (
        <div className={`${s.field} ${s.wide}`}>
          <span className={s.label}>{t('Permitted buyers', 'المشترون المسموح لهم')}</span>
          {loading ? <span className={s.hint}>{t('Loading…', 'جارٍ التحميل…')}</span> : null}
          {error ? <div className={s.error}>{t('Could not load buyers.', 'تعذّر تحميل المشترين.')}<button type="button" className={s.button} onClick={() => void load()}>{t('Try again', 'إعادة المحاولة')}</button></div> : null}
          {!loading && !error && !recipients.length ? <span className={s.hint}>{t('No eligible buyers. Buyers become available through matched opportunities.', 'لا يوجد مشترين مؤهلين. يصبح المشترون متاحين من خلال الفرص المطابقة.')}</span> : null}
          {recipients.map((recipient) => (
            <label className={s.check} key={recipient.id}>
              <input type="checkbox" checked={shared.includes(recipient.id)}
                disabled={!shared.includes(recipient.id) && shared.length >= 30}
                onChange={(event) => onShared(event.target.checked ? [...shared, recipient.id] : shared.filter((item) => item !== recipient.id))} />
              <span dir="auto">{t('Buyer for', 'المشتري لفرصة')} {recipient.label}</span>
            </label>
          ))}
          {!loading && !error ? shared.filter((item) => !recipients.some((r) => r.id === item)).map((item) => (
            <label className={s.check} key={item}>
              <input type="checkbox" checked onChange={() => onShared(shared.filter((value) => value !== item))} />
              <span>{t('Previously shared buyer — no longer eligible', 'مشتري تمت المشاركة معه سابقًا — لم يعد مؤهلًا')}</span>
            </label>
          )) : null}
        </div>
      ) : null}
    </>
  );
}

export function supportsFiles(entity: EcoEntityKey) {
  return ['identity', 'offerings', 'experience', 'portfolio', 'documents', 'capabilities'].includes(entity);
}

export function FileManager({ entity, entityId }: { entity: EcoEntityKey; entityId: string }) {
  const { workspace, editable, reload } = useProfile();
  const { t, locale, upload } = useEco();
  const id = useId();
  const action = useEcoAction();
  const files = workspace.bundle.files.filter((file) => file.entityType === entity && file.entityId === entityId);
  const parent = workspace.bundle.records[entity].find((r) => r.id === entityId);
  const purposes = entity === 'documents' ? ['certificate', 'document']
    : entity === 'identity' ? ['logo', 'cover', 'image', 'catalog', 'document']
      : entity === 'portfolio' ? ['image', 'before', 'after', 'video', 'document']
        : entity === 'offerings' ? ['image', 'video', 'catalog', 'datasheet', 'document']
          : ['image', 'video', 'document'];
  const [purpose, setPurpose] = useState(purposes[0]!);
  const [visibility, setVisibility] = useState<Visibility>('private');
  const [shared, setShared] = useState<string[]>([]);
  const [selected, setSelected] = useState<File[]>([]);
  const input = useRef<HTMLInputElement>(null);
  const single = purpose === 'logo' || purpose === 'cover';
  const imageOnly = ['logo', 'cover', 'image', 'before', 'after'].includes(purpose);
  const accept = imageOnly ? 'image/png,image/jpeg,image/webp'
    : purpose === 'video' ? 'video/mp4,video/webm'
      : '.png,.jpg,.jpeg,.webp,.pdf,.txt';

  const doUpload = async () => {
    await action.run(async () => {
      if (!selected.length) throw new EcoClientError(t('Choose a file to upload.', 'اختر ملفًا لرفعه.'));
      if (visibility === 'shared' && !shared.length) throw new EcoClientError(t('Select at least one buyer.', 'اختر مشتريًا واحدًا على الأقل.'));
      const remaining = [...selected];
      try {
        for (const file of selected) {
          await upload(file, {
            entityType: entity, entityId, purpose,
            visibility: entity === 'documents' ? 'private' : visibility,
            sharedOrganizationIds: entity !== 'documents' && visibility === 'shared' ? shared : []
          });
          remaining.shift();
        }
      } finally {
        setSelected(remaining);
        if (input.current) input.current.value = '';
        await reload();
      }
    }, t('Files uploaded.', 'تم رفع الملفات.'));
  };

  return (
    <div className={s.stack}>
      {files.length ? (
        <div className={p.files}>
          {files.map((file) => <FileItem key={file.id} file={file} />)}
        </div>
      ) : <p className={s.muted}>{entity === 'documents' ? t('No document file uploaded.', 'لم يتم رفع ملف للمستند.') : t('No files uploaded.', 'لم يتم رفع ملفات.')}</p>}

      {editable ? (
        <fieldset className={p.fieldset} disabled={action.busy}>
          {entity !== 'documents' && !entityDef(entity).singleton && parent?.data.visibility !== 'public' ? (
            <p className={s.hint}>{t('Public files appear on your profile only when this record is also public.', 'تظهر الملفات العامة في ملفك فقط عندما يكون هذا السجل عامًا أيضًا.')}</p>
          ) : null}
          {entity === 'experience' && parent?.data.confidentiality === 'confidential' ? (
            <p className={s.hint}>{t('Files attached to confidential work history are excluded from the public profile.', 'لا تظهر الملفات المرفقة بسجل الأعمال السري في الملف العام.')}</p>
          ) : null}
          <div className={p.upload}>
            <div className={s.field}>
              <label htmlFor={`${id}-purpose`}>{t('File type', 'نوع الملف')}</label>
              <select id={`${id}-purpose`} value={purpose} onChange={(event) => {
                setPurpose(event.target.value);
                setSelected([]);
                if (input.current) input.current.value = '';
              }}>
                {purposes.map((item) => <option key={item} value={item}>{purposeLabel(item, locale)}</option>)}
              </select>
            </div>
            <div className={s.field}>
              <label htmlFor={`${id}-file`}>{t('Choose files', 'اختيار الملفات')}</label>
              <input ref={input} id={`${id}-file`} type="file" accept={accept} multiple={!single}
                onChange={(event) => setSelected(Array.from(event.target.files ?? []))} />
            </div>
            {entity !== 'documents' ? <SharingFields visibility={visibility} shared={shared} onVisibility={setVisibility} onShared={setShared} /> : null}
          </div>
          <div className={s.actions}>
            <button type="button" className={s.button} disabled={!selected.length || action.busy} onClick={() => void doUpload()}>
              {action.busy ? t('Uploading…', 'جارٍ الرفع…') : single && files.some((f) => f.purpose === purpose)
                ? t(`Replace ${purposeLabel(purpose, 'en').toLowerCase()}`, `استبدال ${purposeLabel(purpose, 'ar')}`)
                : t('Upload', 'رفع')}
            </button>
            <span className={s.hint}>{t('Maximum 4 MB per file.', 'الحد الأقصى 4 ميجابايت لكل ملف.')} {entity === 'documents' ? t('Verification documents are always private.', 'مستندات التحقق خاصة دائمًا.') : ''}</span>
          </div>
          {action.error ? <div className={s.error} role="alert">{action.error}</div> : null}
        </fieldset>
      ) : null}
    </div>
  );
}

function FileItem({ file }: { file: ProfileFile }) {
  const { editable, reload } = useProfile();
  const { t, locale, call } = useEco();
  const action = useEcoAction();
  const [editing, setEditing] = useState(false);
  const [visibility, setVisibility] = useState<Visibility>(file.visibility as Visibility);
  const [shared, setShared] = useState<string[]>(file.sharedOrganizationIds);
  const isDocument = file.entityType === 'documents';

  return (
    <div className={p.file}>
      {file.mimeType.startsWith('image/') ? (
        <a href={fileUrl(file.id)} target="_blank" rel="noopener noreferrer"><img src={fileUrl(file.id)} alt={file.fileName} loading="lazy" /></a>
      ) : file.mimeType.startsWith('video/') ? <video src={fileUrl(file.id)} controls preload="metadata" /> : null}
      <a href={fileUrl(file.id)} target="_blank" rel="noopener noreferrer" dir="auto"><strong>{file.fileName}</strong></a>
      <div className={s.meta}>
        <span>{purposeLabel(file.purpose, locale)}</span>
        <span>{Math.max(1, Math.round(file.sizeBytes / 1024))} KB</span>
        <Status value={isDocument ? 'private' : file.visibility} />
      </div>
      {!isDocument && file.visibility === 'shared' ? <span className={s.hint}>{t(`Shared with ${file.sharedOrganizationIds.length} buyers`, `مُشارك مع ${file.sharedOrganizationIds.length} من المشترين`)}</span> : null}
      {editable ? (
        <div className={s.actions}>
          {!isDocument ? <button type="button" className={s.button} disabled={action.busy} onClick={() => {
            setVisibility(file.visibility as Visibility);
            setShared(file.sharedOrganizationIds);
            setEditing(!editing);
          }}>{t('Change visibility', 'تغيير الظهور')}</button> : null}
          <ConfirmDelete disabled={action.busy}
            message={isDocument ? t('Deleting this file will invalidate the document verification. Continue?', 'سيؤدي حذف هذا الملف إلى إلغاء توثيق المستند. هل تريد المتابعة؟') : undefined}
            onConfirm={async () => {
              await action.run(async () => {
                await call('updateProviderFile', file.id, null);
                await reload();
              }, t('File deleted.', 'تم حذف الملف.'));
            }} />
        </div>
      ) : null}
      {editing && editable && !isDocument ? (
        <div className={p.stackSmall}>
          <SharingFields visibility={visibility} shared={shared} onVisibility={setVisibility} onShared={setShared} />
          <div className={s.actions}>
            <button type="button" className={`${s.button} ${s.primary}`} disabled={action.busy || (visibility === 'shared' && !shared.length)}
              onClick={() => void action.run(async () => {
                await call('updateProviderFile', file.id, {
                  visibility, sharedOrganizationIds: visibility === 'shared' ? shared : []
                });
                setEditing(false);
                await reload();
              }, t('File visibility updated.', 'تم تحديث ظهور الملف.'))}>{t('Save', 'حفظ')}</button>
            <button type="button" className={s.button} onClick={() => setEditing(false)}>{t('Cancel', 'إلغاء')}</button>
          </div>
        </div>
      ) : null}
      {action.error ? <div className={s.error} role="alert">{action.error}</div> : null}
    </div>
  );
}

export function isListField(field: EcoField) {
  return listTypes.includes(field.type);
}
