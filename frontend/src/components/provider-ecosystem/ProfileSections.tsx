'use client';

import { useCallback, useEffect, useId, useMemo, useRef, useState, type ReactNode } from 'react';
import {
  asList, asText, defaultCategoryCapabilities, ecoOnboardingSteps, entityDef, freshness, hasValue,
  type EcoData, type EcoEntityKey
} from '@blinkera/domain/provider-ecosystem';
import {
  EcoClientError, Empty, LoadState, Section, Status, fileUrl, styles as s,
  useEco, useEcoAction, useEcoData
} from './common';
import {
  ConfirmDelete, FileManager, ProfileContext, Provenance, ProvenanceTable, ReadOnlyRecord,
  RecordEditor, supportsFiles, useProfile, useProviderContext, type EditorHandle
} from './ProfileEditor';
import { PublicProfileView } from './PublicProfile';
import {
  categoryLabel, day, displayText, durationText, entitySection, entityStep, familyInfo,
  type PublicProfile
} from './profile-utils';
import p from './profile.module.css';

export function ProfileSections({ section }: { section: string }) {
  const { organizationId } = useEco();
  return <ProfileWorkspace key={`${organizationId ?? ''}:${section}`} section={section} />;
}

function ProfileWorkspace({ section }: { section: string }) {
  const { call, t, organizationId, href } = useEco();
  const state = useEcoData(() => call('getProviderEcoWorkspace'), [organizationId]);
  const [editors] = useState(() => new Map<string, EditorHandle>());
  const { reload: reloadData } = state;
  const reload = useCallback(async () => { await reloadData(); }, [reloadData]);
  const register = useCallback((id: string, handle: EditorHandle) => {
    editors.set(id, handle);
    return () => { editors.delete(id); };
  }, [editors]);

  useEffect(() => {
    const warn = (event: BeforeUnloadEvent) => {
      if ([...editors.values()].some((editor) => editor.dirty())) {
        event.preventDefault();
        event.returnValue = '';
      }
    };
    window.addEventListener('beforeunload', warn);
    return () =>     window.removeEventListener('beforeunload', warn);
  }, [editors]);

  const workspace = state.data;
  const context = useMemo(() => workspace ? {
    workspace,
    editable: workspace.manager && workspace.bundle.state.accountStatus !== 'suspended',
    reload,
    register
  } : null, [workspace, reload, register]);

  if (!workspace || !context) {
    return (
      <div className={s.stack}>
        <LoadState loading={state.loading} error={state.error} retry={state.reload} />
        {state.error ? <a href={href('/provider-start')}>{t('Choose or register a provider account', 'اختيار حساب مورد أو تسجيله')}</a> : null}
      </div>
    );
  }

  let content: ReactNode;
  switch (section) {
    case 'onboarding': content = <Onboarding editors={editors} />; break;
    case 'profile':
      content = (
        <>
          <Singleton entity="identity" />
          <IdentityFiles />
          <Singleton entity="overview" />
          <Singleton entity="specializations" />
          <Collection entity="locations" />
        </>
      );
      break;
    case 'catalog': content = <Collection entity="offerings" />; break;
    case 'capabilities':
      content = (
        <>
          <QuickAvailability />
          <CapabilitySuggestions />
          <Collection entity="capabilities" />
          <Singleton entity="capacity" />
          <Singleton entity="availability" />
        </>
      );
      break;
    case 'experience':
      content = (
        <>
          <Collection entity="experience" />
          <p className={s.muted}>{t('Work completed through Blinkera can be added from', 'يمكن إضافة الأعمال المكتملة عبر Blinkera من')} <a href={href('/provider/workspace/deals')}>{t('Proposals and agreements', 'العروض والاتفاقيات')}</a>.</p>
        </>
      );
      break;
    case 'portfolio':
      content = <><Collection entity="portfolio" /><Collection entity="testimonials" /></>;
      break;
    case 'verification':
      content = <><Verification /><Collection entity="documents" /></>;
      break;
    case 'commercial':
      content = <><CommercialNotice /><Singleton entity="commercial" /></>;
      break;
    default:
      content = <Empty>{t('This profile section does not exist.', 'قسم الملف هذا غير موجود.')}</Empty>;
  }

  return (
    <ProfileContext.Provider value={context}>
      <div className={s.stack}>
        {state.error ? <LoadState error={state.error} retry={state.reload} /> : null}
        {!context.editable ? (
          <div className={s.notice}>
            {workspace.bundle.state.accountStatus === 'suspended'
              ? t('This provider account is suspended. The profile is read-only.', 'حساب المورد هذا موقوف. الملف متاح للقراءة فقط.')
              : t('You have read-only access. Only organization owners and administrators can edit this profile.', 'لديك صلاحية القراءة فقط. يمكن لمالكي المؤسسة ومسؤوليها فقط تعديل هذا الملف.')}
          </div>
        ) : null}
        {workspace.bundle.state.accountStatus !== 'active' && workspace.bundle.state.accountReason ? (
          <div className={s.notice} dir="auto">{workspace.bundle.state.accountReason}</div>
        ) : null}
        {section !== 'onboarding' ? (
          <div className={s.actions} style={{ justifyContent: 'space-between' }}>
            <div className={s.meta}>
              <span>{t('Listing', 'الظهور في الدليل')}</span>
              <Status value={workspace.bundle.listingStatus} />
              <span>{t('Data quality', 'جودة البيانات')}: <strong>{workspace.quality.score}/100</strong></span>
            </div>
            <a className={s.button} href={href('/provider/workspace/onboarding')} onClick={(event) => {
              if ([...editors.values()].some((e) => e.dirty()) &&
                !window.confirm(t('Leave this page and discard unsaved changes?', 'هل تريد مغادرة الصفحة وتجاهل التغييرات غير المحفوظة؟'))) {
                event.preventDefault();
              }
            }}>{t('Review and publish', 'المراجعة والنشر')}</a>
          </div>
        ) : null}
        <Clarifications onlyOpen={section !== 'verification' && section !== 'onboarding'} />
        {content}
        {section !== 'onboarding' ? <Quality /> : null}
      </div>
    </ProfileContext.Provider>
  );
}

function Freshness({ entity }: { entity: 'capacity' | 'availability' }) {
  const { workspace, editable, reload } = useProfile();
  const { t, locale, call } = useEco();
  const action = useEcoAction();
  const record = workspace.bundle.records[entity][0];
  const filled = entity === 'capacity' ? hasValue(record?.data.capacityAmount) : hasValue(record?.data.status);
  return (
    <div className={p.stackSmall}>
      <div className={s.meta}>
        <span>{t('Last updated', 'آخر تحديث')}: {record?.updatedAt ? day(record.updatedAt, locale) : t('Never', 'لم يتم التحديث')}</span>
        <Status value={filled ? freshness(record?.updatedAt) : 'unknown'} />
        {editable && filled && record ? (
          <button type="button" className={s.linkButton} disabled={action.busy} onClick={() => void action.run(async () => {
            await call('saveProviderRecord', entity, { data: {}, expectedUpdatedAt: record.updatedAt });
            await reload();
          }, t('Information confirmed as current.', 'تم تأكيد حداثة المعلومات.'))}>
            {t('Confirm still current', 'تأكيد أن المعلومات حديثة')}
          </button>
        ) : null}
      </div>
      {action.error ? <div className={s.error} role="alert">{action.error}</div> : null}
    </div>
  );
}

const onboardingPrimary: Partial<Record<EcoEntityKey, string[]>> = {
  identity: ['entityKind', 'displayName', 'providerTypeSlug', 'customBusinessType', 'valueProposition', 'yearsExperience', 'hqCountry', 'hqCity', 'serviceArea', 'legalName'],
  specializations: ['primaryCategories', 'secondaryCategories'],
  overview: ['summary', 'specializations', 'industries'],
  offerings: ['kind', 'title', 'category', 'description', 'specifications', 'materials', 'moq', 'unit', 'minimumEngagement', 'serviceDeliverables', 'leadTimeDays', 'pricingModel', 'visibility'],
  capacity: ['capacityAmount', 'capacityPeriod', 'capacityUnit', 'leadTimeDays'],
  availability: ['status', 'nextAvailable', 'currentCapacity'],
  commercial: ['pricingMethod', 'currencies', 'paymentTerms', 'minimumValue', 'preferredProjectSize'],
  experience: ['title', 'projectType', 'category', 'description', 'startDate', 'completionDate', 'confidentiality', 'publicSummary', 'visibility'],
  portfolio: ['title', 'kind', 'category', 'description', 'outcomes', 'visibility'],
  documents: ['title', 'documentKind', 'issuingAuthority', 'expirationDate', 'showCredential'],
  locations: ['title', 'kind', 'country', 'city', 'address', 'visibility']
};

function Singleton({ entity, guided = false }: { entity: EcoEntityKey; guided?: boolean }) {
  const { workspace } = useProfile();
  const { t, locale } = useEco();
  const { individual, families } = useProviderContext();
  const def = entityDef(entity);
  const record = workspace.bundle.records[entity][0];
  const title = entity === 'identity' && individual ? t('Professional identity', 'الهوية المهنية') : locale === 'ar' ? def.ar : def.en;
  const description = entity === 'capacity'
    ? families.map((family) => locale === 'ar' ? familyInfo[family].ar : familyInfo[family].en).join(' ')
    : entity === 'specializations'
      ? t('Select the categories that describe your work. These determine relevant opportunities and capability suggestions.', 'اختر التصنيفات التي تصف عملك. تحدد هذه التصنيفات الفرص المناسبة والقدرات المقترحة.')
      : undefined;
  return (
    <Section id={`profile-${entity}`} title={title} description={description}>
      <div className={s.stack}>
        {entity === 'capacity' || entity === 'availability' ? <Freshness entity={entity} /> : null}
        <RecordEditor entity={entity} record={record} primaryFields={guided ? onboardingPrimary[entity] : undefined} />
      </div>
    </Section>
  );
}

function IdentityFiles() {
  const { workspace } = useProfile();
  const { t } = useEco();
  return (
    <Section title={t('Logo, cover image, and business files', 'الشعار وصورة الغلاف وملفات النشاط')}
      description={t('Choose which files buyers can see. Public files appear on your published profile.', 'اختر الملفات التي يمكن للمشترين رؤيتها. تظهر الملفات العامة في ملفك المنشور.')}>
      <FileManager entity="identity" entityId={workspace.bundle.organizationId} />
    </Section>
  );
}

function Collection({ entity, guided = false }: { entity: EcoEntityKey; guided?: boolean }) {
  const { workspace, editable, reload } = useProfile();
  const { t, locale, call } = useEco();
  const { families, individual, identity } = useProviderContext();
  const [editing, setEditing] = useState<string | null>(null);
  const [filter, setFilter] = useState('all');
  const [query, setQuery] = useState('');
  const action = useEcoAction();
  const def = entityDef(entity);
  const records = workspace.bundle.records[entity];
  const primaryFamily = families[0] ?? 'services';

  const defaults: EcoData = {};
  if (entity === 'offerings') {
    defaults.kind = ['manufacturing', 'supply'].includes(primaryFamily) ? 'product' : 'service';
    const spec = workspace.bundle.records.specializations[0]?.data ?? {};
    const first = asList(spec.primaryCategories)[0];
    if (first) defaults.category = first;
  }
  if (entity === 'portfolio') {
    defaults.kind = identity.providerTypeSlug === 'consultant' ? 'consulting' : familyInfo[primaryFamily].portfolio;
  }
  if (entity === 'experience') {
    defaults.projectType = identity.providerTypeSlug === 'consultant' ? 'consulting' : familyInfo[primaryFamily].experience;
  }
  if (entity === 'locations') {
    defaults.kind = primaryFamily === 'manufacturing' ? 'factory' : primaryFamily === 'logistics' ? 'warehouse' : primaryFamily === 'services' || primaryFamily === 'software' ? 'office' : 'branch';
  }

  const descriptions: Partial<Record<EcoEntityKey, string>> = {
    offerings: locale === 'ar' ? familyInfo[primaryFamily].offeringAr : familyInfo[primaryFamily].offering,
    locations: t('Add branches, factories, warehouses, or offices. Street addresses are private by default.', 'أضف الفروع أو المصانع أو المخازن أو المكاتب. العناوين التفصيلية خاصة افتراضيًا.'),
    experience: t('Record completed and ongoing work. Editing verified or client-confirmed work returns it to provider-reported status.', 'سجّل الأعمال المكتملة والجارية. يؤدي تعديل عمل موثّق أو مؤكّد من العميل إلى إعادته إلى حالة التصريح من المورد.'),
    portfolio: t('Present samples, completed work, and case studies with images and measurable outcomes.', 'اعرض العينات والأعمال المكتملة ودراسات الحالة مع الصور والنتائج القابلة للقياس.'),
    documents: individual
      ? t('Add your professional qualifications or other relevant documents. Company registration is not required for individual professionals.', 'أضف مؤهلاتك المهنية أو المستندات الأخرى ذات الصلة. لا يُطلب تسجيل شركة من المحترفين الأفراد.')
      : t('Add business, licensing, or quality documents for review by Blinkera Operations.', 'أضف مستندات النشاط أو التراخيص أو الجودة لمراجعتها من فريق عمليات Blinkera.'),
    testimonials: t('Add achievements and testimonials that you have permission to publish.', 'أضف الإنجازات وشهادات العملاء التي لديك إذن بنشرها.'),
    capabilities: t('Add and describe the capabilities your business provides.', 'أضف القدرات التي يقدمها نشاطك وصفها.')
  };

  if (entity === 'documents' && !workspace.manager) {
    return <Section title={locale === 'ar' ? def.ar : def.en}><p className={s.muted}>{t('Verification documents are available only to organization owners and administrators.', 'مستندات التحقق متاحة فقط لمالكي المؤسسة ومسؤوليها.')}</p></Section>;
  }

  const filtered = records.filter((record) => {
    if (entity === 'offerings' && filter !== 'all' && record.data.kind !== filter) return false;
    if (query.trim()) {
      const haystack = [asText(record.data.title), asText(record.data.description), asText(record.data.category)].join(' ').toLowerCase();
      return haystack.includes(query.trim().toLowerCase());
    }
    return true;
  });

  const remove = async (id: string) => {
    await action.run(async () => {
      await call('deleteProviderRecord', entity, id);
      if (editing === id) setEditing(null);
      await reload();
    }, t('Record deleted.', 'تم حذف السجل.'));
  };

  return (
    <Section id={`profile-${entity}`} title={locale === 'ar' ? def.ar : def.en} description={descriptions[entity]}
      actions={editable && editing !== 'new' ? (
        <button type="button" className={`${s.button} ${s.primary}`} onClick={() => {
          if (editing && !window.confirm(t('Close the current editor and discard any unsaved changes?', 'هل تريد إغلاق المحرر الحالي وتجاهل أي تغييرات غير محفوظة؟'))) return;
          setEditing('new');
        }}>{t('Add', 'إضافة')}</button>
      ) : null}>
      {action.error ? <div className={s.error} role="alert">{action.error}</div> : null}
      {editing === 'new' && editable ? (
        <div className={s.editor}>
          <h3 className={p.subhead} style={{ marginTop: 0 }}>{t('New entry', 'إضافة جديدة')}</h3>
          <RecordEditor entity={entity} defaults={defaults} primaryFields={guided ? onboardingPrimary[entity] : undefined}
            onSaved={() => setEditing(null)} onCancel={() => setEditing(null)} />
        </div>
      ) : null}

      {(entity === 'offerings' || entity === 'portfolio' || entity === 'experience') && records.length > 3 ? (
        <div className={s.toolbar}>
          <label className={s.field}>
            <span>{t('Search', 'بحث')}</span>
            <input type="search" value={query} onChange={(event) => setQuery(event.target.value)} />
          </label>
          {entity === 'offerings' ? (
            <label className={s.field}>
              <span>{t('Offering type', 'نوع العرض')}</span>
              <select value={filter} onChange={(event) => setFilter(event.target.value)}>
                <option value="all">{t('All', 'الكل')}</option>
                <option value="product">{t('Products', 'المنتجات')}</option>
                <option value="service">{t('Services', 'الخدمات')}</option>
              </select>
            </label>
          ) : null}
        </div>
      ) : null}

      {!records.length && editing !== 'new' ? <Empty>{t('Nothing has been added yet.', 'لم تتم إضافة أي بيانات بعد.')}</Empty> : null}
      {records.length > 0 && !filtered.length ? <Empty>{t('No entries match your search.', 'لا توجد نتائج مطابقة لبحثك.')}</Empty> : null}

      <ul className={entity === 'portfolio' && !editing ? p.portfolioGrid : s.rows} style={entity === 'portfolio' && !editing ? { listStyle: 'none', padding: 0, margin: 0 } : undefined}>
        {filtered.map((record) => {
          const files = workspace.bundle.files.filter((f) => f.entityType === entity && f.entityId === record.id);
          const image = files.find((f) => f.mimeType.startsWith('image/'));
          const kindKey = entity === 'experience' ? 'projectType' : entity === 'documents' ? 'documentKind' : 'kind';
          const kindField = def.fields.find((f) => f.key === kindKey);
          const duration = entity === 'experience' ? durationText(record.data, locale) : '';
          const isEditing = editing === record.id;
          return (
            <li key={record.id} className={entity === 'portfolio' && !editing ? p.portfolioItem : s.row}>
              {entity === 'portfolio' && !editing && image ? <img className={p.portfolioImage} src={fileUrl(image.id)} alt={asText(record.data.title)} loading="lazy" /> : null}
              <div className={s.rowHead}>
                <div className={p.stackSmall}>
                  <h3 dir="auto">{asText(record.data.title) || t('Untitled', 'بدون عنوان')}</h3>
                  <div className={s.meta}>
                    {kindField && hasValue(record.data[kindKey]) ? <span>{displayText(kindField, record.data[kindKey], locale)}</span> : null}
                    {hasValue(record.data.category) ? <span>{categoryLabel(asText(record.data.category), locale, workspace.categories)}</span> : null}
                    {entity === 'locations' ? <span dir="auto">{[asText(record.data.city), asText(record.data.country)].filter(Boolean).join(', ')}</span> : null}
                    {duration ? <span>{duration}</span> : null}
                    {entity === 'documents' && hasValue(record.data.expirationDate) ? <span>{t('Expires', 'ينتهي في')} {day(asText(record.data.expirationDate), locale)}</span> : null}
                  </div>
                </div>
                <div className={s.actions}>
                  <Status value={record.verificationStatus} />
                  {entity === 'documents' ? <Status value="private" /> : <Status value={record.data.visibility === 'public' ? 'public' : 'private'} />}
                  {entity === 'experience' && record.data.confidentiality === 'confidential' ? <span className={s.status}>{t('Confidential', 'سري')}</span> : null}
                  {record.flagged ? <span className={`${s.status} ${s.warning}`}>{t('Flagged by Operations', 'محل ملاحظة من فريق العمليات')}</span> : null}
                </div>
              </div>

              {isEditing && editable ? (
                <div className={s.editor}>
                  <RecordEditor entity={entity} record={record} onSaved={() => setEditing(null)} onCancel={() => setEditing(null)} />
                </div>
              ) : (
                <>
                  {hasValue(record.data.description) ? <p className={p.clamp} dir="auto">{asText(record.data.description)}</p> : null}
                  {entity === 'experience' && record.data.confidentiality === 'confidential' ? (
                    <p className={s.hint}>{t('Public summary', 'الملخص العام')}: <bdi>{asText(record.data.publicSummary) || t('Not added', 'لم تتم إضافته')}</bdi></p>
                  ) : null}
                </>
              )}

              {record.verificationNote ? <p className={s.quote} dir="auto"><strong>{t('Operations note', 'ملاحظة فريق العمليات')}:</strong> {record.verificationNote}</p> : null}
              {entity === 'documents' && !files.length ? <p className={s.hint}>{t('Upload a file to include this document in verification.', 'ارفع ملفًا لتضمين هذا المستند في طلب التحقق.')}</p> : null}

              {!isEditing ? (
                <div className={s.actions} style={{ marginTop: 10 }}>
                  {editable ? (
                    <button type="button" className={s.button} onClick={() => {
                      if (editing && !window.confirm(t('Close the current editor and discard any unsaved changes?', 'هل تريد إغلاق المحرر الحالي وتجاهل أي تغييرات غير محفوظة؟'))) return;
                      setEditing(record.id);
                    }}>{t('Edit', 'تعديل')}</button>
                  ) : null}
                  {editable ? <ConfirmDelete disabled={action.busy} onConfirm={() => remove(record.id)}
                    message={files.length ? t('Delete this record and its attached files permanently?', 'هل تريد حذف هذا السجل وملفاته المرفقة نهائيًا؟') : undefined} /> : null}
                </div>
              ) : null}

              {!editable || !isEditing ? (
                <details className={s.disclosure} style={{ marginTop: 10 }}>
                  <summary>{t('Details and sources', 'التفاصيل والمصادر')}</summary>
                  <div className={s.stack}>
                    <ReadOnlyRecord entity={entity} record={record} />
                    <Provenance entity={entity} record={record} />
                  </div>
                </details>
              ) : null}

              {supportsFiles(entity) ? (
                entity === 'documents' ? (
                  <div style={{ marginTop: 12 }}><FileManager entity={entity} entityId={record.id} /></div>
                ) : (
                  <details className={s.disclosure} style={{ marginTop: 10 }}>
                    <summary>{t('Files and gallery', 'الملفات ومعرض الصور')} ({files.length})</summary>
                    <FileManager entity={entity} entityId={record.id} />
                  </details>
                )
              ) : null}
            </li>
          );
        })}
      </ul>
    </Section>
  );
}

const capabilityArabic: Record<string, string> = {
  'Contract manufacturing': 'التصنيع التعاقدي', Assembly: 'التجميع', 'Private labeling': 'التصنيع بالعلامة التجارية للعميل',
  Prototyping: 'إعداد النماذج الأولية', 'Apparel manufacturing': 'تصنيع الملابس', 'Cut and sew': 'القص والخياطة',
  'Garment printing': 'طباعة الملابس', 'Food processing': 'تصنيع الأغذية', 'Food packaging': 'تغليف الأغذية',
  'Material sourcing': 'توريد المواد', 'Bulk supply': 'التوريد بالجملة', 'Fabric sourcing': 'توريد الأقمشة',
  Wholesale: 'البيع بالجملة', Distribution: 'التوزيع', 'Import and export': 'الاستيراد والتصدير',
  'Freight transport': 'نقل البضائع', Warehousing: 'التخزين', 'Customs clearance': 'التخليص الجمركي',
  'Last-mile delivery': 'توصيل الميل الأخير', 'Refrigerated transport': 'النقل المبرد', 'Cold storage': 'التخزين المبرد',
  'Systems integration': 'تكامل الأنظمة', IoT: 'إنترنت الأشياء', 'IT infrastructure': 'البنية التحتية لتقنية المعلومات',
  'Web development': 'تطوير الويب', 'Mobile development': 'تطوير تطبيقات الهاتف', 'API integration': 'تكامل واجهات البرمجة',
  'Software maintenance': 'صيانة البرمجيات', 'UI design': 'تصميم واجهات المستخدم', 'UX research': 'أبحاث تجربة المستخدم',
  'Brand design': 'تصميم العلامات التجارية', 'Brand strategy': 'استراتيجية العلامة التجارية', 'Content production': 'إنتاج المحتوى',
  'Performance marketing': 'التسويق بالأداء', 'Custom packaging': 'التغليف المخصص', Printing: 'الطباعة',
  'Civil works': 'الأعمال المدنية', 'Fit-out': 'التشطيبات', MEP: 'الأعمال الميكانيكية والكهربائية والصحية',
  'Hospitality fit-out': 'تجهيز المنشآت الفندقية', 'Interior installation': 'التركيبات الداخلية',
  'Engineering design': 'التصميم الهندسي', 'Technical consulting': 'الاستشارات التقنية', Bookkeeping: 'مسك الدفاتر',
  'Tax advisory': 'الاستشارات الضريبية', Audit: 'المراجعة والتدقيق', 'Legal advisory': 'الاستشارات القانونية',
  'Contract drafting': 'صياغة العقود', 'Business strategy': 'استراتيجية الأعمال', 'Operations consulting': 'استشارات العمليات',
  'Market research': 'أبحاث السوق', Recruitment: 'التوظيف', Staffing: 'توفير العمالة',
  'Industrial equipment supply': 'توريد المعدات الصناعية', 'Equipment installation': 'تركيب المعدات',
  'Equipment rental': 'تأجير المعدات', 'Kitchen equipment supply': 'توريد معدات المطابخ',
  'Kitchen installation': 'تركيب المطابخ', 'Medical equipment supply': 'توريد المعدات الطبية',
  'Biomedical maintenance': 'صيانة الأجهزة الطبية', 'Preventive maintenance': 'الصيانة الوقائية', Repair: 'الإصلاح',
  'Business process outsourcing': 'الاستعانة بمصادر خارجية للأعمال', Training: 'التدريب',
  'Agricultural inputs': 'المستلزمات الزراعية', 'Agricultural equipment': 'المعدات الزراعية',
  'Solar installation': 'تركيب أنظمة الطاقة الشمسية', 'Energy consulting': 'استشارات الطاقة',
  'Waste collection': 'جمع المخلفات', Recycling: 'إعادة التدوير', 'Event planning': 'تخطيط الفعاليات',
  'Audio-visual production': 'الإنتاج السمعي والبصري', 'Pattern making': 'إعداد النماذج', 'Fashion sampling': 'إعداد عينات الأزياء'
};

function CapabilitySuggestions() {
  const { workspace, editable, reload } = useProfile();
  const { context } = useProviderContext();
  const { t, locale, call, href } = useEco();
  const action = useEcoAction();
  const [custom, setCustom] = useState('');
  const id = useId();
  const existing = new Set(workspace.bundle.records.capabilities.map((r) => asText(r.data.title).toLowerCase()));
  const categories = [...new Set([
    ...context.categories,
    ...workspace.bundle.records.offerings.map((o) => asText(o.data.category)).filter(Boolean)
  ])];
  const suggestions: Array<{ title: string; category: string }> = [];
  const seen = new Set(existing);
  for (const category of categories) {
    const mapped = workspace.mappings.filter((m) => m.category === category).map((m) => m.capability);
    const values = mapped.length ? mapped : defaultCategoryCapabilities[category] ?? [];
    for (const title of values) {
      if (!seen.has(title.toLowerCase())) {
        seen.add(title.toLowerCase());
        suggestions.push({ title, category });
      }
    }
  }

  if (!editable) return null;

  const add = async (title: string, category: string | null, kind: 'technical' | 'custom') => {
    const result = await action.run(async () => {
      await call('saveProviderRecord', 'capabilities', {
        data: { title: title.trim(), category, kind, visibility: 'public' }
      });
      await reload();
    }, t('Capability added.', 'تمت إضافة القدرة.'));
    if (result.ok && kind === 'custom') setCustom('');
  };

  return (
    <Section title={t('Add capabilities', 'إضافة القدرات')}
      description={t('Suggestions are based on your categories. Added capabilities are public; you can change their visibility by editing them.', 'تستند الاقتراحات إلى تصنيفاتك. القدرات المضافة عامة، ويمكنك تغيير ظهورها من خلال تعديلها.')}>
      <div className={s.stack}>
        {!categories.length ? (
          <p className={s.muted}>{t('Select your business categories to see suggested capabilities.', 'اختر تصنيفات نشاطك لعرض القدرات المقترحة.')} <a href={href('/provider/workspace/profile#profile-specializations')}>{t('Choose categories', 'اختيار التصنيفات')}</a></p>
        ) : suggestions.length ? (
          <div className={p.suggestion}>
            {suggestions.map((suggestion) => (
              <button type="button" key={suggestion.title} className={s.button} disabled={action.busy}
                title={categoryLabel(suggestion.category, locale, workspace.categories)}
                onClick={() => void add(suggestion.title, suggestion.category, 'technical')}>
                + {locale === 'ar' ? capabilityArabic[suggestion.title] ?? suggestion.title : suggestion.title}
              </button>
            ))}
          </div>
        ) : <p className={s.muted}>{t('No additional suggestions for your selected categories.', 'لا توجد اقتراحات إضافية للتصنيفات المختارة.')}</p>}
        <form className={s.actions} onSubmit={(event) => {
          event.preventDefault();
          if (custom.trim()) void add(custom, context.categories[0] ?? null, 'custom');
        }}>
          <label htmlFor={id} className={s.label}>{t('Custom capability', 'قدرة مخصصة')}</label>
          <input id={id} style={{ flex: '1 1 220px', width: 'auto' }} maxLength={80} value={custom} dir="auto"
            onChange={(event) => setCustom(event.target.value)} disabled={action.busy} />
          <button type="submit" className={s.button} disabled={action.busy || !custom.trim()}>{t('Add custom capability', 'إضافة قدرة مخصصة')}</button>
        </form>
        {action.error ? <div className={s.error} role="alert">{action.error}</div> : null}
      </div>
    </Section>
  );
}

function QuickAvailability() {
  const { workspace, editable, reload } = useProfile();
  const { t, locale, call } = useEco();
  const record = workspace.bundle.records.availability[0];
  const [status, setStatus] = useState(asText(record?.data.status));
  const [nextAvailable, setNextAvailable] = useState(asText(record?.data.nextAvailable));
  const [currentCapacity, setCurrentCapacity] = useState(asText(record?.data.currentCapacity));
  const [version, setVersion] = useState(record?.updatedAt ?? null);
  const action = useEcoAction();
  const id = useId();
  const updatedAt = record?.updatedAt ?? null;

  if (version !== updatedAt) {
    setStatus(asText(record?.data.status));
    setNextAvailable(asText(record?.data.nextAvailable));
    setCurrentCapacity(asText(record?.data.currentCapacity));
    setVersion(updatedAt);
  }

  const field = entityDef('availability').fields.find((f) => f.key === 'status')!;
  return (
    <Section title={t('Quick availability update', 'تحديث سريع للتوفر')}>
      <div className={s.stack}>
        <div className={s.meta}>
          <Status value={asText(record?.data.status) || 'unknown'} />
          <span>{t('Last updated', 'آخر تحديث')}: {record?.updatedAt ? day(record.updatedAt, locale) : t('Never', 'لم يتم التحديث')}</span>
          <Status value={hasValue(record?.data.status) ? freshness(record?.updatedAt) : 'unknown'} />
        </div>
        {editable ? (
          <form className={s.form} onSubmit={(event) => {
            event.preventDefault();
            void action.run(async () => {
              if (!status) throw new EcoClientError(t('Select your current availability.', 'اختر حالة توفرك الحالية.'));
              if (currentCapacity && !/^\d{1,12}(\.\d{1,3})?$/.test(currentCapacity)) {
                throw new EcoClientError(t('Enter a valid non-negative capacity.', 'أدخل قيمة صحيحة وغير سالبة للطاقة.'));
              }
              const data: EcoData = {};
              if (status !== asText(record?.data.status)) data.status = status;
              if (nextAvailable !== asText(record?.data.nextAvailable)) data.nextAvailable = nextAvailable || null;
              if (currentCapacity !== asText(record?.data.currentCapacity)) data.currentCapacity = currentCapacity || null;
              await call('saveProviderRecord', 'availability', { data, expectedUpdatedAt: version });
              await reload();
            }, t('Availability updated.', 'تم تحديث التوفر.'));
          }}>
            <div className={s.grid3}>
              <div className={s.field}>
                <label htmlFor={`${id}-status`}>{t('Current availability', 'التوفر الحالي')}</label>
                <select id={`${id}-status`} value={status} onChange={(event) => setStatus(event.target.value)} required>
                  <option value="">{t('Select…', 'اختر…')}</option>
                  {field.options?.map((option) => <option key={option.value} value={option.value}>{locale === 'ar' ? option.ar : option.en}</option>)}
                </select>
              </div>
              <div className={s.field}>
                <label htmlFor={`${id}-next`}>{t('Expected next availability', 'موعد التوفر المتوقع')}</label>
                <input id={`${id}-next`} type="date" value={nextAvailable} onChange={(event) => setNextAvailable(event.target.value)} />
              </div>
              <div className={s.field}>
                <label htmlFor={`${id}-capacity`}>{t('Current available capacity', 'الطاقة المتاحة حاليًا')}</label>
                <input id={`${id}-capacity`} inputMode="decimal" dir="ltr" value={currentCapacity} onChange={(event) => setCurrentCapacity(event.target.value)} />
              </div>
            </div>
            {action.error ? <div className={s.error} role="alert">{action.error}</div> : null}
            <div><button type="submit" className={`${s.button} ${s.primary}`} disabled={action.busy || !status}>{action.busy ? t('Saving…', 'جارٍ الحفظ…') : t('Update availability', 'تحديث التوفر')}</button></div>
          </form>
        ) : null}
      </div>
    </Section>
  );
}

function CommercialNotice() {
  const { t } = useEco();
  return (
    <div className={s.notice}>
      {t('Commercial preferences are nonbinding and help Blinkera match you with suitable opportunities. Project payments are made directly between the buyer and the provider.',
        'التفضيلات التجارية غير ملزمة وتساعد Blinkera على مطابقتك مع الفرص المناسبة. تتم مدفوعات المشروعات مباشرة بين المشتري والمورد.')}
    </div>
  );
}

function Verification() {
  const { workspace, editable, reload } = useProfile();
  const { t, locale, call } = useEco();
  const action = useEcoAction();
  const state = workspace.bundle.state;
  const documents = workspace.bundle.records.documents;
  const hasEvidence = documents.some((doc) =>
    !['expired', 'rejected'].includes(doc.verificationStatus) &&
    workspace.bundle.files.some((f) => f.entityType === 'documents' && f.entityId === doc.id)
  );
  const pending = ['submitted', 'under_review'].includes(state.verificationStatus);
  return (
    <Section title={t('Verification', 'التحقق والتوثيق')} actions={<Status value={state.verificationStatus} />}>
      <div className={s.stack}>
        <p>{t('Uploading documents or submitting a request does not verify your profile. Blinkera Operations reviews the evidence before marking anything as verified.', 'رفع المستندات أو تقديم طلب لا يعني توثيق ملفك. يراجع فريق عمليات Blinkera الأدلة قبل توثيق أي معلومات.')}</p>
        <p className={s.muted}>{t('Verification documents are always private. Publishing your listing and requesting verification are separate actions.', 'مستندات التحقق خاصة دائمًا. نشر ملفك وطلب التحقق إجراءان منفصلان.')}</p>
        {state.verificationReason ? <div className={s.notice} dir="auto"><strong>{t('Operations feedback', 'ملاحظات فريق العمليات')}:</strong> {state.verificationReason}</div> : null}
        {documents.length ? (
          <div className={s.meta}>
            <span>{t('Documents', 'المستندات')}: {documents.length}</span>
            <span>{t('Verified', 'موثّق')}: {documents.filter((d) => d.verificationStatus === 'verified').length}</span>
          </div>
        ) : null}
        {editable && state.verificationStatus !== 'verified' ? (
          <div className={s.actions}>
            <button type="button" className={`${s.button} ${s.primary}`} disabled={action.busy || pending || !hasEvidence}
              onClick={() => void action.run(async () => {
                await call('submitEcoVerification');
                await reload();
              }, t('Verification request submitted for review.', 'تم تقديم طلب التحقق للمراجعة.'))}>
              {pending ? t('Awaiting Operations review', 'بانتظار مراجعة فريق العمليات')
                : ['rejected', 'expired', 'requires_renewal'].includes(state.verificationStatus)
                  ? t('Resubmit for verification', 'إعادة التقديم للتحقق')
                  : t('Submit for verification', 'التقديم للتحقق')}
            </button>
            {!hasEvidence ? <span className={s.hint}>{t('Add at least one supporting document with a file.', 'أضف مستندًا داعمًا واحدًا على الأقل مع ملف.')}</span> : null}
          </div>
        ) : null}
        {action.error ? <div className={s.error} role="alert">{action.error}</div> : null}
        {workspace.manager ? null : <span className={s.hint}>{locale === 'ar' ? 'يمكن لمسؤول المؤسسة تقديم طلب التحقق.' : 'An organization administrator can submit a verification request.'}</span>}
      </div>
    </Section>
  );
}

function Clarifications({ onlyOpen = false }: { onlyOpen?: boolean }) {
  const { workspace } = useProfile();
  const { t } = useEco();
  const items = workspace.clarifications.filter((item) => !onlyOpen || item.status === 'open');
  if (!items.length) return null;
  return (
    <Section id="profile-clarifications" title={t('Clarification requests from Operations', 'طلبات التوضيح من فريق العمليات')}>
      <ul className={s.rows}>
        {items.map((item) => <Clarification key={item.id} item={item} />)}
      </ul>
    </Section>
  );
}

function Clarification({ item }: { item: ReturnType<typeof useProfile>['workspace']['clarifications'][number] }) {
  const { editable, reload } = useProfile();
  const { t, locale, call } = useEco();
  const [response, setResponse] = useState('');
  const action = useEcoAction();
  const id = useId();
  return (
    <li className={s.row}>
      <div className={p.stackSmall}>
        <div className={s.rowHead}>
          <p className={s.prewrap} dir="auto"><strong>{item.question}</strong></p>
          <Status value={item.status} />
        </div>
        <span className={s.hint}>{day(item.createdAt, locale)}</span>
        {item.response ? (
          <div className={s.quote} dir="auto">
            <strong>{t('Your response', 'ردك')}</strong>{item.respondedAt ? ` · ${day(item.respondedAt, locale)}` : ''}{'\n'}{item.response}
          </div>
        ) : null}
        {item.status === 'open' && editable ? (
          <form className={s.form} onSubmit={(event) => {
            event.preventDefault();
            void action.run(async () => {
              if (response.trim().length < 2) throw new EcoClientError(t('Enter a response.', 'أدخل ردًا.'));
              await call('respondEcoClarification', item.id, response.trim());
              setResponse('');
              await reload();
            }, t('Response sent.', 'تم إرسال الرد.'));
          }}>
            <div className={s.field}>
              <label htmlFor={id}>{t('Your response', 'ردك')}</label>
              <textarea id={id} dir="auto" required minLength={2} maxLength={2000} value={response} onChange={(event) => setResponse(event.target.value)} />
            </div>
            {action.error ? <div className={s.error} role="alert">{action.error}</div> : null}
            <div><button type="submit" className={`${s.button} ${s.primary}`} disabled={action.busy || response.trim().length < 2}>{t('Send response', 'إرسال الرد')}</button></div>
          </form>
        ) : null}
      </div>
    </li>
  );
}

function Quality({ onNavigate }: { onNavigate?: (step: string) => void }) {
  const { workspace } = useProfile();
  const { t, locale, href } = useEco();
  const quality = workspace.quality;
  return (
    <Section title={t('Data quality', 'جودة البيانات')}
      description={t('This score measures how complete and current your information is. It is separate from verification.', 'تقيس هذه النتيجة مدى اكتمال معلوماتك وحداثتها، وهي منفصلة عن التحقق.')}>
      <div className={s.stack}>
        <div>
          <div className={p.score}><bdi>{quality.score}</bdi><small> / 100</small></div>
          <div className={s.progress} role="progressbar" aria-label={t('Data quality', 'جودة البيانات')} aria-valuemin={0} aria-valuemax={100} aria-valuenow={quality.score}>
            <span style={{ width: `${quality.score}%` }} />
          </div>
        </div>
        {quality.recommendations.length ? (
          <ul className={s.rows}>
            {quality.recommendations.map((recommendation) => {
              const target = entitySection[recommendation.section] ?? 'profile';
              return (
                <li key={recommendation.key} className={s.row}>
                  <div className={s.rowHead} style={{ marginBottom: 0 }}>
                    <span><span dir="auto">{locale === 'ar' ? recommendation.ar : recommendation.en}</span>{recommendation.severity === 'warning' ? <> <span className={`${s.status} ${s.warning}`}>{t('Needs attention', 'يحتاج إلى مراجعة')}</span></> : null}</span>
                    {onNavigate ? (
                      <button type="button" className={s.button} onClick={() => onNavigate(entityStep[recommendation.section] ?? 'identity')}>{t('Update', 'تحديث')}</button>
                    ) : (
                      <a className={s.button} href={href(`/provider/workspace/${target}${recommendation.section === 'quality' ? '#profile-clarifications' : `#profile-${recommendation.section}`}`)}>{t('Update', 'تحديث')}</a>
                    )}
                  </div>
                </li>
              );
            })}
          </ul>
        ) : <p className={s.muted}>{t('No outstanding recommendations.', 'لا توجد توصيات متبقية.')}</p>}
        <details className={s.disclosure}>
          <summary>{t('Score breakdown', 'تفاصيل النتيجة')}</summary>
          <div className={s.tableWrap}>
            <table>
              <thead><tr><th>{t('Area', 'المجال')}</th><th>{t('Score', 'النتيجة')}</th><th>{t('Weight', 'الوزن')}</th></tr></thead>
              <tbody>{quality.dimensions.map((dimension) => (
                <tr key={dimension.key}><td>{locale === 'ar' ? dimension.ar : dimension.en}</td><td>{Math.round(dimension.score)}/100</td><td>{dimension.weight}</td></tr>
              ))}</tbody>
            </table>
          </div>
        </details>
        {workspace.manager ? (
          <details className={s.disclosure}>
            <summary>{t('Information sources and change history', 'مصادر المعلومات وسجل التغييرات')} ({workspace.provenance.length})</summary>
            {workspace.provenance.length
              ? <ProvenanceTable entries={workspace.provenance} locale={locale} showEntity />
              : <p className={s.muted}>{t('Sources will appear here after you save profile information.', 'ستظهر المصادر هنا بعد حفظ معلومات الملف.')}</p>}
          </details>
        ) : null}
      </div>
    </Section>
  );
}

function Review({ saveAll }: { saveAll: () => Promise<boolean> }) {
  const { workspace, editable, reload } = useProfile();
  const { t, locale, call, custom, href } = useEco();
  const action = useEcoAction();
  const [preview, setPreview] = useState<PublicProfile | null>(null);
  const [confirmUnpublish, setConfirmUnpublish] = useState(false);
  const bundle = workspace.bundle;
  const identity = bundle.records.identity[0]?.data ?? {};
  const overview = bundle.records.overview[0]?.data ?? {};
  const spec = bundle.records.specializations[0]?.data ?? {};
  const listed = bundle.listingStatus === 'listed';

  const checks = [
    { ok: hasValue(identity.displayName) && hasValue(identity.providerTypeSlug), label: t('Display name and provider type', 'الاسم الظاهر ونوع النشاط'), path: '/provider/workspace/profile#profile-identity' },
    { ok: asList(spec.primaryCategories).length + asList(spec.secondaryCategories).length > 0, label: t('At least one business category', 'تصنيف واحد على الأقل للنشاط'), path: '/provider/workspace/profile#profile-specializations' },
    { ok: hasValue(overview.summary), label: t('Business summary', 'ملخص النشاط'), path: '/provider/workspace/profile#profile-overview' },
    { ok: hasValue(identity.serviceArea), label: t('Service coverage (required to publish)', 'نطاق الخدمة (مطلوب للنشر)'), path: '/provider/workspace/profile#profile-identity' }
  ];

  const loadPreview = async () => {
    if (!(await saveAll())) return;
    await action.run(async () => {
      const result = await custom<PublicProfile>('preview');
      setPreview(result);
    });
  };

  const setListing = async (next: boolean) => {
    if (next && !(await saveAll())) return;
    const result = await action.run(async () => {
      await call('setEcoListing', next);
      await reload();
      setConfirmUnpublish(false);
    }, next ? t('Listing published.', 'تم نشر الملف.') : t('Listing unpublished.', 'تم إلغاء نشر الملف.'));
    if (result.ok && preview) {
      await action.run(async () => { setPreview(await custom<PublicProfile>('preview')); });
    }
  };

  return (
    <div className={s.stack}>
      <Section title={t('Review and publish', 'المراجعة والنشر')} actions={<Status value={bundle.listingStatus} />}>
        <div className={s.stack}>
          <ul className={s.rows}>
            {checks.map((check) => (
              <li className={s.row} key={check.label}>
                <div className={s.rowHead} style={{ marginBottom: 0 }}>
                  <span>{check.label}</span>
                  {check.ok ? <Status value="completed" /> : <a href={href(check.path)}>{t('Add information', 'إضافة المعلومات')}</a>}
                </div>
              </li>
            ))}
          </ul>
          <p className={s.muted}>{t('Publishing makes your profile visible in the provider directory. Only information marked public is shown. Publishing does not verify your profile.', 'يجعل النشر ملفك ظاهرًا في دليل الموردين. تظهر المعلومات المحددة كعامة فقط. نشر الملف لا يعني توثيقه.')}</p>
          <div className={s.actions}>
            <button type="button" className={s.button} disabled={action.busy} onClick={() => void loadPreview()}>
              {preview ? t('Refresh preview', 'تحديث المعاينة') : t('Preview public profile', 'معاينة الملف العام')}
            </button>
            {preview ? <button type="button" className={s.button} onClick={() => setPreview(null)}>{t('Close preview', 'إغلاق المعاينة')}</button> : null}
            {editable && !listed ? (
              <button type="button" className={`${s.button} ${s.primary}`} disabled={action.busy} onClick={() => void setListing(true)}>{t('Publish listing', 'نشر الملف')}</button>
            ) : null}
            {editable && listed && !confirmUnpublish ? (
              <button type="button" className={s.button} disabled={action.busy} onClick={() => setConfirmUnpublish(true)}>{t('Unpublish listing', 'إلغاء نشر الملف')}</button>
            ) : null}
            {listed ? <a className={s.button} href={href(`/providers/${encodeURIComponent(bundle.slug)}`)} target="_blank" rel="noopener noreferrer">{t('Open public page', 'فتح الصفحة العامة')}</a> : null}
          </div>
          {confirmUnpublish && editable ? (
            <div className={s.notice}>
              <p>{t('Unpublishing removes your profile from the directory and withdraws open proposals and opportunity matches.', 'يؤدي إلغاء النشر إلى إزالة ملفك من الدليل وسحب العروض المفتوحة ومطابقات الفرص.')}</p>
              <div className={s.actions} style={{ marginTop: 10 }}>
                <button type="button" className={`${s.button} ${s.danger}`} disabled={action.busy} onClick={() => void setListing(false)}>{t('Confirm unpublish', 'تأكيد إلغاء النشر')}</button>
                <button type="button" className={s.button} onClick={() => setConfirmUnpublish(false)}>{t('Cancel', 'إلغاء')}</button>
              </div>
            </div>
          ) : null}
          {action.error ? <div className={s.error} role="alert">{action.error}</div> : null}
          <div className={s.footerActions}>
            <span>{bundle.state.onboardingCompletedAt
              ? t(`Onboarding completed on ${day(bundle.state.onboardingCompletedAt, locale)}.`, `اكتمل الإعداد في ${day(bundle.state.onboardingCompletedAt, locale)}.`)
              : t('You can complete onboarding without publishing or requesting verification.', 'يمكنك إكمال الإعداد دون النشر أو طلب التحقق.')}</span>
            {editable && !bundle.state.onboardingCompletedAt ? (
              <button type="button" className={`${s.button} ${s.primary}`} disabled={action.busy} onClick={() => void (async () => {
                if (!(await saveAll())) return;
                await action.run(async () => {
                  await call('saveEcoOnboarding', 'review', true);
                  await reload();
                }, t('Onboarding completed.', 'اكتمل الإعداد.'));
              })()}>{t('Complete onboarding', 'إكمال الإعداد')}</button>
            ) : null}
          </div>
        </div>
      </Section>
      {preview ? <PublicProfileView profile={preview} locale={locale} categories={workspace.categories} types={workspace.types} preview /> : null}
      <Verification />
    </div>
  );
}

type StepKey = (typeof ecoOnboardingSteps)[number]['key'];

function Onboarding({ editors }: { editors: Map<string, EditorHandle> }) {
  const { workspace, editable, reload } = useProfile();
  const { t, locale, call, href, userId } = useEco();
  const { individual, families } = useProviderContext();
  const state = workspace.bundle.state;
  const storageKey = `blinkera-onboarding:${userId}:${workspace.bundle.organizationId}`;

  const [current, setCurrent] = useState<StepKey>(() => {
    if (state.onboardingStep.startsWith('current:')) {
      const key = state.onboardingStep.slice('current:'.length);
      const saved = ecoOnboardingSteps.find((step) => step.key === key);
      if (saved) return saved.key;
    }
    // This component mounts only after the workspace has loaded in the browser.
    if (typeof window !== 'undefined') {
      try {
        const raw = window.localStorage.getItem(storageKey);
        if (raw) {
          const local = JSON.parse(raw) as { current?: string; serverStep?: string };
          if (local.serverStep === state.onboardingStep && ecoOnboardingSteps.some((step) => step.key === local.current)) {
            return local.current as StepKey;
          }
        }
      } catch {
        // Browser storage is optional; the server retains onboarding progress.
      }
    }
    const savedIndex = ecoOnboardingSteps.findIndex((step) => step.key === state.onboardingStep);
    if (savedIndex < 0) return 'identity';
    const saved = ecoOnboardingSteps[savedIndex]!;
    // The server records the last finished step. Resume at the following step.
    if (state.completedSteps.includes(saved.key) && savedIndex < ecoOnboardingSteps.length - 1) {
      return ecoOnboardingSteps[savedIndex + 1]!.key;
    }
    return saved.key;
  });
  const action = useEcoAction();
  const top = useRef<HTMLDivElement>(null);

  const index = Math.max(0, ecoOnboardingSteps.findIndex((step) => step.key === current));
  const step = ecoOnboardingSteps[index]!;

  const saveAll = useCallback(async () => {
    // Save identity and categories first because they determine adaptive fields.
    const priority = (entity: EcoEntityKey) => entity === 'identity' ? 0 : entity === 'specializations' ? 1 : 2;
    const list = [...editors.values()].sort((a, b) => priority(a.entity) - priority(b.entity));
    for (const editor of list) {
      if (editor.dirty()) {
        if (!(await editor.save())) return false;
      }
    }
    return true;
  }, [editors]);

  const remember = (next: StepKey, serverStep: string) => {
    try {
      window.localStorage.setItem(storageKey, JSON.stringify({ current: next, serverStep }));
    } catch {
      // Ignore unavailable browser storage.
    }
  };

  const go = async (next: StepKey, mode: 'next' | 'skip' | 'jump' = 'jump') => {
    if (action.busy) return;
    if (mode === 'skip') {
      const dirty = [...editors.values()].some((editor) => editor.dirty());
      if (dirty && !window.confirm(t('Skip this step and discard its unsaved changes?', 'هل تريد تخطي هذه الخطوة وتجاهل تغييراتها غير المحفوظة؟'))) return;
    } else if (editable && !(await saveAll())) {
      return;
    }

    const result = await action.run(async () => {
      let serverStep = state.onboardingStep;
      if (editable && mode === 'jump') {
        const saved = await call('saveEcoOnboarding', current, false, { action: 'position', current: next });
        serverStep = saved.step;
      }
      if (editable && (mode === 'next' || mode === 'skip')) {
        if (mode === 'next') {
          const fresh = await call('getProviderEcoWorkspace');
          const identity = fresh.bundle.records.identity[0]?.data ?? {};
          const overview = fresh.bundle.records.overview[0]?.data ?? {};
          const spec = fresh.bundle.records.specializations[0]?.data ?? {};
          if (current === 'identity' && (!hasValue(identity.displayName) || !hasValue(identity.providerTypeSlug))) {
            throw new EcoClientError(t('Add your display name and provider type to continue.', 'أضف الاسم الظاهر ونوع النشاط للمتابعة.'));
          }
          if (current === 'categories') {
            if (!asList(spec.primaryCategories).length && !asList(spec.secondaryCategories).length) {
              throw new EcoClientError(t('Select at least one business category to continue.', 'اختر تصنيفًا واحدًا على الأقل للمتابعة.'));
            }
            if (!hasValue(overview.summary)) {
              throw new EcoClientError(t('Add a business summary to continue.', 'أضف ملخصًا للنشاط للمتابعة.'));
            }
          }
        }
        const saved = await call('saveEcoOnboarding', current, false, {
          action: mode === 'skip' ? 'skip' : 'complete',
          current: next
        });
        serverStep = saved.step;
      }
      return serverStep;
    });
    if (!result.ok) return;
    remember(next, result.data);
    setCurrent(next);
    await reload();
    top.current?.scrollIntoView({ behavior: window.matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth', block: 'start' });
  };

  const later = async () => {
    if (editable && !(await saveAll())) return;
    const result = await action.run(async () => {
      let serverStep = state.onboardingStep;
      if (editable) {
        const saved = await call('saveEcoOnboarding', current, false, { action: 'position', current });
        serverStep = saved.step;
      }
      return serverStep;
    }, t('Progress saved. You can continue later.', 'تم حفظ التقدم. يمكنك المتابعة لاحقًا.'));
    if (!result.ok) return;
    remember(current, result.data);
    window.location.assign(href('/provider/workspace/overview'));
  };

  const completedCount = ecoOnboardingSteps.filter((item) => state.completedSteps.includes(item.key)).length;
  const skippedCount = ecoOnboardingSteps.filter((item) => state.completedSteps.includes(`skipped:${item.key}`)).length;

  return (
    <div className={s.stack} ref={top}>
      <Section title={t('Guided setup', 'الإعداد الموجّه')}
        description={individual
          ? t('Set up your professional profile at your own pace. You do not need a registered company.', 'أعدّ ملفك المهني بالسرعة التي تناسبك. لا تحتاج إلى شركة مسجلة.')
          : t('Set up your business profile one step at a time. Save your progress and continue whenever you are ready.', 'أعدّ ملف نشاطك خطوة بخطوة. احفظ تقدمك وتابع عندما تكون مستعدًا.')}
        actions={state.onboardingCompletedAt ? <Status value="completed" /> : null}>
        <div className={s.meta}>
          <span>{t(`Step ${index + 1} of ${ecoOnboardingSteps.length}`, `الخطوة ${index + 1} من ${ecoOnboardingSteps.length}`)}</span>
          <span>{t(`${completedCount} steps completed`, `${completedCount} خطوات مكتملة`)}</span>
          {skippedCount > 0 ? <span>{t(`${skippedCount} steps skipped`, `${skippedCount} خطوات تم تخطيها`)}</span> : null}
        </div>
        <div className={s.progress} role="progressbar" aria-label={t('Onboarding progress', 'تقدم الإعداد')} aria-valuemin={0} aria-valuemax={ecoOnboardingSteps.length} aria-valuenow={completedCount}>
          <span style={{ width: `${completedCount / ecoOnboardingSteps.length * 100}%` }} />
        </div>
      </Section>

      <div className={s.onboarding}>
        <nav aria-label={t('Onboarding steps', 'خطوات الإعداد')}>
          <ol>
            {ecoOnboardingSteps.map((item, i) => (
              <li key={item.key}>
                <button type="button" className={`${s.step} ${item.key === current ? s.stepActive : ''}`}
                  aria-current={item.key === current ? 'step' : undefined} disabled={action.busy}
                  onClick={() => { if (item.key !== current) void go(item.key); }}>
                  {i + 1}. {locale === 'ar' ? item.ar : item.en}
                  <span className={p.stepMeta}>
                    {state.completedSteps.includes(item.key) ? t('Completed', 'مكتملة') : state.completedSteps.includes(`skipped:${item.key}`) ? t('Skipped', 'تم التخطي') : item.optional ? t('Optional', 'اختياري') : t('Required', 'مطلوب')}
                  </span>
                </button>
              </li>
            ))}
          </ol>
        </nav>
        <div className={s.stack}>
          <div className={s.stack} key={current}>
            {current === 'identity' ? (
              <>
                <Singleton entity="identity" guided />
                <details className={`${s.section}`}>
                  <summary>{t('Logo and cover image (optional)', 'الشعار وصورة الغلاف (اختياري)')}</summary>
                  <FileManager entity="identity" entityId={workspace.bundle.organizationId} />
                </details>
              </>
            ) : null}
            {current === 'categories' ? <><Singleton entity="specializations" guided /><Singleton entity="overview" guided /></> : null}
            {current === 'offerings' ? <Collection entity="offerings" guided /> : null}
            {current === 'capabilities' ? (
              <>
                <div className={s.notice}>{families.map((family) => locale === 'ar' ? familyInfo[family].ar : familyInfo[family].en).join(' ')}</div>
                <CapabilitySuggestions />
                <Collection entity="capabilities" guided />
                <Singleton entity="capacity" guided />
                <Singleton entity="availability" guided />
              </>
            ) : null}
            {current === 'experience' ? (
              <>
                <Collection entity="experience" guided />
                <Collection entity="portfolio" guided />
                <Collection entity="testimonials" guided />
              </>
            ) : null}
            {current === 'commercial' ? (
              <>
                <Collection entity="locations" guided />
                <CommercialNotice />
                <Singleton entity="commercial" guided />
              </>
            ) : null}
            {current === 'documents' ? <Collection entity="documents" guided /> : null}
            {current === 'review' ? <><Review saveAll={saveAll} /><Quality onNavigate={(next) => void go(next as StepKey)} /></> : null}
          </div>

          {action.error ? <div className={s.error} role="alert">{action.error}</div> : null}
          <div className={`${s.section} ${s.footerActions}`} style={{ paddingTop: 16 }}>
            <div className={s.actions}>
              {index > 0 ? <button type="button" className={s.button} disabled={action.busy} onClick={() => void go(ecoOnboardingSteps[index - 1]!.key)}>{t('Back', 'السابق')}</button> : null}
              <button type="button" className={s.button} disabled={action.busy} onClick={() => void later()}>
                {editable ? t('Save and continue later', 'حفظ والمتابعة لاحقًا') : t('Leave setup', 'مغادرة الإعداد')}
              </button>
            </div>
            <div className={s.actions}>
              {step.optional && index < ecoOnboardingSteps.length - 1 ? (
                <button type="button" className={s.button} disabled={action.busy} onClick={() => void go(ecoOnboardingSteps[index + 1]!.key, 'skip')}>{t('Skip this step', 'تخطي هذه الخطوة')}</button>
              ) : null}
              {index < ecoOnboardingSteps.length - 1 ? (
                <button type="button" className={`${s.button} ${s.primary}`} disabled={action.busy}
                  onClick={() => void go(ecoOnboardingSteps[index + 1]!.key, editable ? 'next' : 'jump')}>
                  {editable ? t('Save and continue', 'حفظ ومتابعة') : t('Next', 'التالي')}
                </button>
              ) : null}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
