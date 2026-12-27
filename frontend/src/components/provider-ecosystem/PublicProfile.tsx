'use client';

import { useEffect, useRef, useState, type ReactNode } from 'react';
import { useLocale } from 'next-intl';
import {
  asList, asText, entityDef, fieldVisible, freshness, hasValue, safeHttpUrl,
  type EcoData, type EcoEntityKey, type EcoField
} from '@blinkera/domain/provider-ecosystem';
import { EcoProvider, Section, Status, fileUrl, styles as s, useEco, type EcoLocale } from './common';
import {
  attributeDefinitions, categoryLabel, day, displayText, durationText, fieldLabel,
  isSecret, purposeLabel, typeLabel, type CategoryOption, type PublicFile,
  type PublicProfile, type TypeOption
} from './profile-utils';
import p from './profile.module.css';

type PublicRecord = PublicProfile['records'][EcoEntityKey][number];

export interface PublicProfileViewProps {
  profile: PublicProfile;
  locale?: string;
  categories?: CategoryOption[];
  types?: TypeOption[];
  preview?: boolean;
}

export function PublicProfileView(props: PublicProfileViewProps) {
  const currentLocale = useLocale();
  const locale: EcoLocale = (props.locale ?? currentLocale) === 'ar' ? 'ar' : 'en';
  return (
    <EcoProvider locale={locale} organizationId={null} userId="">
      <PublicProfileContent {...props} />
    </EcoProvider>
  );
}

const confidentialFields = new Set(['title', 'confidentiality', 'description', 'projectType', 'category', 'clientIndustry', 'startDate', 'completionDate']);

function safeData(entity: EcoEntityKey, record: PublicRecord): EcoData {
  const result: EcoData = {};
  const confidential = entity === 'experience' && record.data.confidentiality === 'confidential';
  for (const field of entityDef(entity).fields) {
    if (isSecret(field)) continue;
    if (confidential && !confidentialFields.has(field.key)) continue;
    if (entity === 'documents' && !['title', 'documentKind', 'issuingAuthority', 'expirationDate'].includes(field.key)) continue;
    if (entity === 'identity' && field.when && hasValue(record.data[field.when.key]) && !fieldVisible(field, record.data)) continue;
    const value = record.data[field.key];
    if (hasValue(value)) result[field.key] = value!;
  }
  return result;
}

function PublicProfileContent({ profile, categories = [], types = [], preview = false }: PublicProfileViewProps) {
  const { t, locale } = useEco();
  const records = (entity: EcoEntityKey): PublicRecord[] => (profile.records[entity] ?? [])
    .filter((record) => entityDef(entity).singleton || entity === 'documents' || record.data.visibility === 'public')
    .filter((record) => entity !== 'documents' || ['verified', 'requires_renewal'].includes(record.verificationStatus))
    .map((record) => ({
      ...record,
      data: safeData(entity, record),
      files: entity === 'documents' || (entity === 'experience' && record.data.confidentiality === 'confidential')
        ? []
        : (record.files ?? []).filter((file) => file.visibility === 'public' || file.visibility === 'shared')
    }));

  const identityRecord = records('identity')[0];
  const identity = identityRecord?.data ?? {};
  const overview = records('overview')[0];
  const specializations = records('specializations')[0];
  const capacity = records('capacity')[0];
  const availability = records('availability')[0];
  const commercial = records('commercial')[0];
  const offerings = records('offerings');
  const capabilities = records('capabilities');
  const experience = records('experience');
  const portfolio = records('portfolio');
  const testimonials = records('testimonials');
  const locations = records('locations');
  const documents = records('documents');
  const lookup = { categories, types, offerings };
  const name = asText(identity.displayName) || t('Provider profile', 'ملف المورد');
  const logo = identityRecord?.files.find((file) => file.purpose === 'logo' && file.mimeType.startsWith('image/'));
  const cover = identityRecord?.files.find((file) => file.purpose === 'cover' && file.mimeType.startsWith('image/'));
  const otherIdentityFiles = identityRecord?.files.filter((file) => file.id !== logo?.id && file.id !== cover?.id) ?? [];
  const [offeringFilter, setOfferingFilter] = useState('all');
  const hasProducts = offerings.some((o) => o.data.kind === 'product');
  const hasServices = offerings.some((o) => o.data.kind === 'service');

  const renderFields = (entity: EcoEntityKey, record: PublicRecord, exclude: string[] = []) => (
    <FieldValues
      fields={[
        ...entityDef(entity).fields.filter((field) =>
          field.key !== 'visibility' && !exclude.includes(field.key) &&
          (entity === 'documents' || (entity === 'experience' && record.data.confidentiality === 'confidential') ||
            (field.when && !hasValue(record.data[field.when.key])) || fieldVisible(field, record.data))
        ).map((field) => ({ field, value: record.data[field.key] })),
        ...(entity === 'capacity' || entity === 'offerings'
          ? attributeDefinitions.map((field) => ({ field, value: record.attributes?.[field.key] }))
          : [])
      ]}
      lookup={lookup}
      data={record.data}
    />
  );

  const nav = [
    (overview || specializations || identityRecord) && ['about', t('About', 'نبذة')],
    offerings.length && ['offerings', t('Products and services', 'المنتجات والخدمات')],
    (capabilities.length || capacity || availability) && ['capabilities', t('Capabilities', 'القدرات')],
    portfolio.length && ['portfolio', t('Portfolio', 'معرض الأعمال')],
    experience.length && ['experience', t('Work history', 'سجل الأعمال')],
    profile.reviews.length && ['reviews', t('Reviews', 'التقييمات')]
  ].filter(Boolean) as Array<[string, string]>;
  const prefix = preview ? 'preview' : 'provider';

  return (
    <article className={s.stack}>
      {preview ? (
        <div className={s.notice}>
          {t('Preview of the information visible to buyers. Private information is excluded.', 'معاينة للمعلومات التي تظهر للمشترين. لا تتضمن المعلومات الخاصة.')}
        </div>
      ) : null}
      <header className={`${s.section} ${p.header}`}>
        {cover ? <img className={s.cover} src={fileUrl(cover.id)} alt={t(`Cover image for ${name}`, `صورة غلاف ${name}`)} /> : null}
        <div className={p.headerBody}>
          <div className={p.identity}>
            {logo ? <img className={`${s.logo} ${p.logo}`} src={fileUrl(logo.id)} alt={t(`Logo of ${name}`, `شعار ${name}`)} />
              : <div className={p.logoFallback} aria-hidden="true">{Array.from(name)[0]}</div>}
            <div className={p.stackSmall}>
              {preview ? <h2 dir="auto">{name}</h2> : <h1 dir="auto">{name}</h1>}
              <div className={s.meta}>
                {hasValue(identity.providerTypeSlug) ? <span>{identity.providerTypeSlug === 'other' && identity.customBusinessType
                  ? asText(identity.customBusinessType) : typeLabel(asText(identity.providerTypeSlug), locale, types)}</span> : null}
                {hasValue(identity.hqCity) || hasValue(identity.hqCountry)
                  ? <span dir="auto">{[asText(identity.hqCity), asText(identity.hqCountry)].filter(Boolean).join(locale === 'ar' ? '، ' : ', ')}</span>
                  : null}
                {profile.verified
                  ? <span className={`${s.status} ${s.positive}`}>{t('Verified by Blinkera', 'موثّق من Blinkera')}</span>
                  : <span className={s.status}>{t('Not verified', 'غير موثّق')}</span>}
                {profile.rating !== null ? <span>{t(`${profile.rating} / 5 from ${profile.reviews.length} reviews`, `${profile.rating} / 5 من ${profile.reviews.length} تقييم`)}</span> : null}
              </div>
            </div>
          </div>
          {hasValue(identity.valueProposition) ? <p className={p.lead} dir="auto">{asText(identity.valueProposition)}</p> : null}
          <div className={s.actions}>
            {typeof identity.websiteUrl === 'string' && safeHttpUrl(identity.websiteUrl)
              ? <a className={s.button} href={identity.websiteUrl} target="_blank" rel="noopener noreferrer">{t('Visit website', 'زيارة الموقع')}</a> : null}
            {typeof identity.businessEmail === 'string' && identity.businessEmail
              ? <a className={s.button} href={`mailto:${identity.businessEmail}`} dir="ltr">{identity.businessEmail}</a> : null}
            {hasValue(identity.businessPhone) ? <span dir="ltr">{asText(identity.businessPhone)}</span> : null}
          </div>
        </div>
      </header>

      {nav.length > 1 ? (
        <nav className={p.anchorNav} aria-label={t('Profile contents', 'محتويات الملف')}>
          {nav.map(([key, label]) => <a key={key} href={`#${prefix}-${key}`}>{label}</a>)}
        </nav>
      ) : null}

      <Section id={`${prefix}-about`} title={t('About', 'نبذة')}>
        <div className={s.stack}>
          {overview ? renderFields('overview', overview) : null}
          {specializations ? (
            <div>
              <h3 className={p.subhead}>{t('Categories and specializations', 'التصنيفات والتخصصات')}</h3>
              {renderFields('specializations', specializations)}
            </div>
          ) : null}
          {identityRecord ? renderFields('identity', identityRecord, ['displayName', 'valueProposition', 'providerTypeSlug', 'customBusinessType']) : null}
          <Media files={otherIdentityFiles} title={name} />
          {!overview && !specializations && !identityRecord
            ? <p className={s.muted}>{t('No public overview has been added.', 'لم تتم إضافة نبذة عامة.')}</p> : null}
        </div>
      </Section>

      {offerings.length ? (
        <Section id={`${prefix}-offerings`} title={t('Products and services', 'المنتجات والخدمات')}>
          {hasProducts && hasServices ? (
            <div className={s.tabs} role="group" aria-label={t('Filter offerings', 'تصفية العروض')}>
              {[['all', t('All', 'الكل')], ['product', t('Products', 'المنتجات')], ['service', t('Services', 'الخدمات')]].map(([key, label]) => (
                <button type="button" key={key} aria-pressed={offeringFilter === key}
                  className={`${s.tab} ${offeringFilter === key ? s.tabActive : ''}`}
                  onClick={() => setOfferingFilter(key!)}>{label}</button>
              ))}
            </div>
          ) : null}
          <ul className={s.rows}>
            {offerings.filter((o) => offeringFilter === 'all' || o.data.kind === offeringFilter).map((record) => (
              <li className={s.row} key={record.id} id={`${prefix}-offering-${record.id}`}>
                <RecordHeading entity="offerings" record={record} categories={categories} />
                {hasValue(record.data.description) ? <p className={s.prewrap} dir="auto">{asText(record.data.description)}</p> : null}
                <Price data={record.data} />
                <Media files={record.files} title={asText(record.data.title)} />
                <More>{renderFields('offerings', record, ['title', 'description', 'kind', 'category'])}</More>
              </li>
            ))}
          </ul>
        </Section>
      ) : null}

      {capabilities.length || capacity || availability ? (
        <Section id={`${prefix}-capabilities`} title={t('Capabilities and capacity', 'القدرات والطاقة التشغيلية')}>
          <div className={s.stack}>
            {availability ? (
              <div className={p.stackSmall}>
                <div className={s.actions}>
                  <h3>{t('Availability', 'التوفر')}</h3>
                  {hasValue(availability.data.status) ? <Status value={asText(availability.data.status)} /> : null}
                </div>
                {renderFields('availability', availability, ['status'])}
                <Freshness updatedAt={availability.updatedAt} />
              </div>
            ) : null}
            {capabilities.length ? (
              <ul className={s.rows}>
                {capabilities.map((record) => (
                  <li className={s.row} key={record.id}>
                    <RecordHeading entity="capabilities" record={record} categories={categories} />
                    {renderFields('capabilities', record, ['title', 'category', 'kind'])}
                    <Media files={record.files} title={asText(record.data.title)} />
                  </li>
                ))}
              </ul>
            ) : null}
            {capacity ? (
              <div className={p.stackSmall}>
                <h3>{t('Operational capacity', 'الطاقة التشغيلية')}</h3>
                {renderFields('capacity', capacity)}
                <Freshness updatedAt={capacity.updatedAt} />
              </div>
            ) : null}
          </div>
        </Section>
      ) : null}

      {portfolio.length ? (
        <Section id={`${prefix}-portfolio`} title={t('Portfolio and case studies', 'معرض الأعمال ودراسات الحالة')}>
          <div className={p.portfolioGrid}>
            {portfolio.map((record) => (
              <article className={p.portfolioItem} key={record.id}>
                <Media files={record.files} title={asText(record.data.title)} portfolio />
                <RecordHeading entity="portfolio" record={record} categories={categories} />
                {hasValue(record.data.industry) ? <span className={s.muted} dir="auto">{asText(record.data.industry)}</span> : null}
                {hasValue(record.data.description) ? <p className={s.prewrap} dir="auto">{asText(record.data.description)}</p> : null}
                {hasValue(record.data.outcomes) ? (
                  <div><h4>{t('Outcomes', 'النتائج')}</h4><p className={s.prewrap} dir="auto">{asText(record.data.outcomes)}</p></div>
                ) : null}
                {asList(record.data.capabilities).length ? (
                  <div className={s.tags}>{asList(record.data.capabilities).map((item) => <span className={s.tag} key={item} dir="auto">{item}</span>)}</div>
                ) : null}
                <More>{renderFields('portfolio', record, ['title', 'description', 'kind', 'category', 'industry', 'outcomes', 'capabilities'])}</More>
              </article>
            ))}
          </div>
        </Section>
      ) : null}

      {experience.length ? (
        <Section id={`${prefix}-experience`} title={t('Work history', 'سجل الأعمال')}>
          <ol className={p.timeline}>
            {experience.map((record) => {
              const confidential = record.data.confidentiality === 'confidential';
              const duration = durationText(record.data, locale);
              return (
                <li key={record.id}>
                  <div className={p.stackSmall}>
                    <RecordHeading entity="experience" record={record} categories={categories} />
                    <div className={s.meta}>
                      {duration ? <span>{duration}</span> : null}
                      {confidential ? <span className={s.status}>{t('Confidential project — anonymized', 'مشروع سري — دون بيانات تعريفية')}</span> : null}
                    </div>
                    {hasValue(record.data.description) ? <p className={s.prewrap} dir="auto">{asText(record.data.description)}</p> : null}
                    {!confidential && hasValue(record.data.outcomes) ? (
                      <div><h4>{t('Outcomes', 'النتائج')}</h4><p className={s.prewrap} dir="auto">{asText(record.data.outcomes)}</p></div>
                    ) : null}
                    <Media files={record.files} title={confidential ? t('Confidential project', 'مشروع سري') : asText(record.data.title)} />
                    <More>{renderFields('experience', record, ['title', 'description', 'projectType', 'category', 'startDate', 'completionDate', 'confidentiality', 'outcomes', 'publicSummary'])}</More>
                  </div>
                </li>
              );
            })}
          </ol>
        </Section>
      ) : null}

      {testimonials.length ? (
        <Section title={t('Testimonials and achievements', 'الشهادات والإنجازات')}>
          <ul className={s.rows}>
            {testimonials.map((record) => (
              <li className={s.row} key={record.id}>
                <RecordHeading entity="testimonials" record={record} categories={categories} />
                {record.data.kind === 'testimonial'
                  ? <blockquote className={p.quote} dir="auto">{asText(record.data.description)}</blockquote>
                  : <p className={s.prewrap} dir="auto">{asText(record.data.description)}</p>}
                {hasValue(record.data.attribution) ? <p className={s.muted} dir="auto">— {asText(record.data.attribution)}</p> : null}
              </li>
            ))}
          </ul>
        </Section>
      ) : null}

      {documents.length ? (
        <Section title={t('Verified credentials', 'الشهادات والتراخيص الموثقة')}>
          <ul className={s.rows}>
            {documents.map((record) => (
              <li className={s.row} key={record.id}>
                <div className={s.rowHead}>
                  <h3 dir="auto">{asText(record.data.title) || t('Verified credential', 'شهادة موثقة')}</h3>
                  <Status value={record.verificationStatus} />
                </div>
                <div className={s.meta}>
                  {hasValue(record.data.issuingAuthority) ? <span dir="auto">{asText(record.data.issuingAuthority)}</span> : null}
                  {hasValue(record.data.expirationDate) ? <span>{t('Expires', 'ينتهي في')} {day(asText(record.data.expirationDate), locale)}</span> : null}
                </div>
              </li>
            ))}
          </ul>
        </Section>
      ) : null}

      {locations.length ? (
        <Section title={t('Locations', 'المواقع')}>
          <ul className={s.rows}>
            {locations.map((record) => (
              <li className={s.row} key={record.id}>
                <RecordHeading entity="locations" record={record} categories={categories} />
                {renderFields('locations', record, ['title', 'kind'])}
              </li>
            ))}
          </ul>
        </Section>
      ) : null}

      {commercial ? (
        <Section title={t('Commercial preferences', 'التفضيلات التجارية')}
          description={t('These preferences are nonbinding. Project payments are made directly between the buyer and the provider.', 'هذه التفضيلات غير ملزمة. تتم مدفوعات المشروعات مباشرة بين المشتري والمورد.')}>
          {renderFields('commercial', commercial)}
        </Section>
      ) : null}

      <Section id={`${prefix}-reviews`} title={t('Buyer reviews', 'تقييمات المشترين')}>
        {profile.reviews.length === 0 ? <p className={s.muted}>{t('No published reviews yet.', 'لا توجد تقييمات منشورة بعد.')}</p> : (
          <ul className={s.rows}>
            {profile.reviews.map((review) => {
              const ratings: Array<[string, number | null]> = [
                [t('Quality', 'الجودة'), review.qualityRating],
                [t('Communication', 'التواصل'), review.communicationRating],
                [t('Professionalism', 'الاحترافية'), review.professionalismRating],
                [t('Timeliness', 'الالتزام بالمواعيد'), review.timelinessRating],
                [t('Responsiveness', 'سرعة الاستجابة'), review.responsivenessRating],
                [t('Specification compliance', 'الالتزام بالمواصفات'), review.specificationRating]
              ];
              return (
                <li className={s.row} key={review.id}>
                  <div className={p.stackSmall}>
                    <div className={s.meta}><strong>{review.rating} / 5</strong><span>{day(review.createdAt, locale)}</span></div>
                    {review.body ? <p className={s.prewrap} dir="auto">{review.body}</p> : null}
                    {ratings.some(([, value]) => value !== null) ? (
                      <div className={s.meta}>{ratings.filter(([, value]) => value !== null).map(([label, value]) => <span key={label}>{label}: {value}/5</span>)}</div>
                    ) : null}
                    {review.providerResponse ? (
                      <div className={s.quote} dir="auto"><strong>{t('Provider response', 'رد المورد')}</strong>{'\n'}{review.providerResponse}</div>
                    ) : null}
                  </div>
                </li>
              );
            })}
          </ul>
        )}
      </Section>
    </article>
  );
}

function Freshness({ updatedAt }: { updatedAt: string | null }) {
  const { t, locale } = useEco();
  if (!updatedAt) return null;
  return <div className={s.meta}><span>{t('Last updated', 'آخر تحديث')}: {day(updatedAt, locale)}</span><Status value={freshness(updatedAt)} /></div>;
}

function RecordHeading({ entity, record, categories }: { entity: EcoEntityKey; record: PublicRecord; categories: CategoryOption[] }) {
  const { t, locale } = useEco();
  const kindKey = entity === 'experience' ? 'projectType' : 'kind';
  const kindField = entityDef(entity).fields.find((f) => f.key === kindKey);
  const confidential = entity === 'experience' && record.data.confidentiality === 'confidential';
  const title = confidential ? t('Confidential project', 'مشروع سري') : asText(record.data.title);
  return (
    <div className={s.rowHead}>
      <div className={p.stackSmall}>
        <h3 dir="auto">{title || (locale === 'ar' ? entityDef(entity).ar : entityDef(entity).en)}</h3>
        <div className={s.meta}>
          {kindField && hasValue(record.data[kindKey]) ? <span>{displayText(kindField, record.data[kindKey], locale)}</span> : null}
          {hasValue(record.data.category) ? <span>{categoryLabel(asText(record.data.category), locale, categories)}</span> : null}
        </div>
      </div>
      {entity !== 'locations' ? <Status value={record.verificationStatus || 'provider_reported'} /> : null}
    </div>
  );
}

function Price({ data }: { data: EcoData }) {
  const { t } = useEco();
  const min = asText(data.priceMin);
  const max = asText(data.priceMax);
  if (!min && !max) return null;
  const currency = asText(data.currency);
  return (
    <p style={{ marginTop: 8, fontWeight: 600 }}>
      {t('Indicative price', 'السعر الاسترشادي')}:{' '}
      <bdi dir="ltr">{min && max && min !== max ? `${min} – ${max}` : min || max} {currency}</bdi>
      {data.kind === 'product' && hasValue(data.unit) ? <> / <bdi>{asText(data.unit)}</bdi></> : null}
    </p>
  );
}

type Lookup = { categories: CategoryOption[]; types: TypeOption[]; offerings: PublicRecord[] };

const publicLabels: Record<string, [string, string]> = {
  specializations: ['Specializations', 'التخصصات'],
  problemsSolved: ['Problems solved', 'المشكلات التي يعالجها'],
  differentiators: ['Differentiators', 'عوامل التميز']
};

function FieldValues({ fields, lookup, data }: {
  fields: Array<{ field: EcoField; value: EcoData[string] | undefined }>;
  lookup: Lookup;
  data: EcoData;
}) {
  const { locale, t } = useEco();
  const filled = fields.filter(({ field, value }) => {
    if (isSecret(field) || !hasValue(value)) return false;
    if (field.type === 'offerings') return asList(value).some((id) => lookup.offerings.some((o) => o.id === id));
    return true;
  });
  if (!filled.length) return null;
  return (
    <dl className={s.details}>
      {filled.map(({ field, value }, index) => {
        let content: ReactNode;
        if (field.type === 'url' && typeof value === 'string') {
          content = safeHttpUrl(value) ? <a href={value} target="_blank" rel="noopener noreferrer" dir="ltr">{value}</a> : value;
        } else if (field.type === 'urls') {
          content = (
            <ul className={s.detailList}>
              {asList(value).filter(safeHttpUrl).map((url, i) => (
                <li key={url}><a href={url} target="_blank" rel="noopener noreferrer">{field.key === 'videoLinks' ? t(`Video ${i + 1}`, `فيديو ${i + 1}`) : <bdi dir="ltr">{url}</bdi>}</a></li>
              ))}
            </ul>
          );
        } else if (field.type === 'offerings') {
          content = asList(value).map((id) => lookup.offerings.find((o) => o.id === id)).filter((o): o is PublicRecord => !!o)
            .map((o) => asText(o.data.title)).join(locale === 'ar' ? '، ' : ', ');
        } else if (Array.isArray(value)) {
          content = <div className={s.tags}>{value.map((item) => (
            <span className={s.tag} key={item} dir="auto">{displayText(field, [item], locale, lookup)}</span>
          ))}</div>;
        } else {
          content = <span className={s.prewrap} dir="auto">{displayText(field, value, locale, lookup)}</span>;
        }
        return (
          <div key={`${field.key}-${index}`} className={field.type === 'long' ? s.wide : undefined}>
            <dt>{publicLabels[field.key] ? publicLabels[field.key]![locale === 'ar' ? 1 : 0] : fieldLabel(field, locale)}</dt>
            <dd>
              {content}
              {field.type === 'money' && hasValue(data.currency) ? <> <bdi>{asText(data.currency)}</bdi></> : null}
            </dd>
          </div>
        );
      })}
    </dl>
  );
}

function More({ children }: { children: ReactNode }) {
  const { t } = useEco();
  return (
    <details className={s.disclosure} style={{ marginTop: 12 }}>
      <summary>{t('View details', 'عرض التفاصيل')}</summary>
      {children}
    </details>
  );
}

export function Media({ files, title, portfolio = false }: { files: PublicFile[]; title: string; portfolio?: boolean }) {
  const { t, locale } = useEco();
  const [selected, setSelected] = useState<PublicFile | null>(null);
  const dialog = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    const element = dialog.current;
    if (selected && element && !element.open) element.showModal();
    if (!selected && element?.open) element.close();
  }, [selected]);
  if (!files.length) return null;
  const order: Record<string, number> = { before: 0, after: 1, image: 2, video: 3 };
  const media = files.filter((f) => f.mimeType.startsWith('image/') || f.mimeType.startsWith('video/'))
    .sort((a, b) => (order[a.purpose] ?? 4) - (order[b.purpose] ?? 4));
  const documents = files.filter((f) => !f.mimeType.startsWith('image/') && !f.mimeType.startsWith('video/'));
  return (
    <div>
      {media.length ? (
        <div className={`${p.publicMedia} ${portfolio ? p.portfolioMedia : ''}`}>
          {media.map((file, index) => (
            <figure key={file.id}>
              {file.mimeType.startsWith('image/') ? (
                <button type="button" onClick={() => setSelected(file)} style={{ display: 'block', width: '100%', padding: 0, border: 0, background: 'none', cursor: 'zoom-in' }}
                  aria-label={t(`Enlarge image ${index + 1} of ${title}`, `تكبير الصورة ${index + 1} من ${title}`)}>
                  <img src={fileUrl(file.id)} loading="lazy" alt={`${title} — ${purposeLabel(file.purpose, locale)} ${index + 1}`} />
                </button>
              ) : <video src={fileUrl(file.id)} controls preload="metadata" aria-label={`${title} — ${purposeLabel(file.purpose, locale)}`} />}
              {['before', 'after'].includes(file.purpose) || file.visibility === 'shared' ? (
                <figcaption>
                  {['before', 'after'].includes(file.purpose) ? purposeLabel(file.purpose, locale) : ''}
                  {file.visibility === 'shared' ? ` ${t('Shared with you', 'مُشارك معك')}` : ''}
                </figcaption>
              ) : null}
            </figure>
          ))}
        </div>
      ) : null}
      {documents.length ? (
        <div className={p.attachments}>
          {documents.map((file) => (
            <a key={file.id} href={fileUrl(file.id)} target="_blank" rel="noopener noreferrer">
              {purposeLabel(file.purpose, locale)}: <bdi>{file.fileName}</bdi>
              {file.visibility === 'shared' ? ` (${t('Shared with you', 'مُشارك معك')})` : ''}
            </a>
          ))}
        </div>
      ) : null}
      <dialog ref={dialog} className={p.lightbox} onClose={() => setSelected(null)} aria-label={title}>
        <div className={s.rowHead}>
          <strong dir="auto">{title}</strong>
          <button type="button" className={s.button} onClick={() => setSelected(null)}>{t('Close', 'إغلاق')}</button>
        </div>
        {selected ? <img src={fileUrl(selected.id)} alt={`${title} — ${purposeLabel(selected.purpose, locale)}`} /> : null}
      </dialog>
    </div>
  );
}
