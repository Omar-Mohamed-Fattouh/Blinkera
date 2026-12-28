'use client';

import { useState } from 'react';
import { calculateProposalTotals } from '@blinkera/domain/provider-commercial';
import { disputeCategories } from '@blinkera/domain/disputes';
import { roleAllows } from '@blinkera/domain/authorization';
import {
  EcoClientError, Empty, LoadState, Section, Status, fileUrl, formatDate,
  styles as s, useEco, useEcoAction, useEcoData
} from './common';
import {
  ActionError, AuditDetails, Check, Clarifications, CommercialStatus, Facts, Field,
  Items, Money, ProposalAttachments, ProviderFees, SelectField, Text, authorLabel,
  dateTime, label, list, rec, str, trimDecimal, useAccount, type Deal
} from './commercial-common';
import { ProposalEditor } from './ProposalEditor';

type Refresh = () => Promise<void>;
type Version = Deal['versions'][number];
type Agreement = Deal['agreements'][number];

export function DealDetail({ proposalId }: { proposalId: string }) {
  const { organizationId } = useEco();
  return <DealDetailContent key={`${organizationId ?? ''}:${proposalId}`} proposalId={proposalId} />;
}

function DealDetailContent({ proposalId }: { proposalId: string }) {
  const { t, call, href, locale, organizationId } = useEco();
  const data = useEcoData(() => call('getEcoDeal', proposalId), [proposalId, organizationId]);
  const account = useAccount();
  const [editing, setEditing] = useState(false);
  const [selectedVersion, setSelectedVersion] = useState<number | null>(null);

  const d = data.data;
  if (!d) {
    return (
      <div className={s.stack}>
        <div><a href={href('/provider-deals')}>{t('Back to proposals and deals', 'العودة إلى العروض والصفقات')}</a></div>
        <LoadState loading={data.loading} error={data.error} retry={data.reload} />
      </div>
    );
  }

  const role = account.data?.organizations.find((o) => o.id === organizationId)?.role ?? '';
  const refresh: Refresh = async () => {
    setSelectedVersion(null);
    await data.reload();
  };
  const current = d.versions.find((v) => v.versionNumber === d.proposal.currentVersion) ?? d.versions[0];
  const shown = d.versions.find((v) => v.versionNumber === selectedVersion) ?? current;
  const recorded = d.agreements.some((a) => a.status === 'recorded');
  const completed = d.agreements.some((a) => a.status === 'recorded' && a.lifecycle?.completedAt);
  const canRevise = d.viewer === 'provider' && !recorded &&
    ['draft', 'submitted', 'under_review', 'shortlisted'].includes(d.proposal.status) &&
    (!account.data || roleAllows(role, 'opportunity:respond'));

  if (editing) {
    return (
      <div className={s.stack}>
        <ProposalEditor
          opportunityId={d.proposal.opportunityId}
          onSaved={() => { setEditing(false); void refresh(); }}
          onCancel={() => setEditing(false)}
        />
      </div>
    );
  }

  return (
    <div className={s.stack}>
      <div className={s.actions}>
        <a href={href('/provider-deals')}>{t('Back to proposals and deals', 'العودة إلى العروض والصفقات')}</a>
        {d.viewer === 'provider' ? (
          <a href={href(`/provider/workspace/opportunities?id=${encodeURIComponent(d.proposal.opportunityId)}`)}>
            {t('View opportunity', 'عرض الفرصة')}
          </a>
        ) : null}
      </div>
      <LoadState error={data.error} retry={data.reload} />

      <Section
        title={<span dir="auto">{current?.title || d.proposal.opportunityTitle}</span>}
        description={<span dir="auto">{d.proposal.opportunityTitle} · {d.proposal.providerName}</span>}
        actions={<>
          <CommercialStatus value={d.proposal.status} />
          <button type="button" className={s.button} disabled={data.loading} onClick={() => void refresh()}>
            {data.loading ? t('Refreshing…', 'جارٍ التحديث…') : t('Refresh', 'تحديث')}
          </button>
        </>}
      >
        <div className={s.stack}>
          <p className={s.muted}>
            {t(
              'The project agreement and payment are directly between the buyer and provider. Blinkera reviews proposals and manages the introduction.',
              'تتم اتفاقية المشروع والدفع مباشرة بين المشتري والمورد. يراجع Blinkera العروض ويدير عملية التعارف.'
            )}
          </p>
          <ProposalActions deal={d} canRevise={canRevise} onEdit={() => setEditing(true)} refresh={refresh} />
          {d.viewer === 'provider' && d.versions.some((v) =>
            v.versionNumber > d.proposal.currentVersion && v.detail && !v.detail.submittedAt) ? (
            <p className={s.notice}>
              {t('You have a saved revision draft. Your current submitted proposal remains active until you submit that revision.', 'لديك مسودة تعديل محفوظة. يظل عرضك الحالي المقدم نشطًا إلى أن تقدم هذا التعديل.')}
            </p>
          ) : null}
          {shown ? (
            <>
              {d.versions.length > 1 ? (
                <SelectField label={t('Proposal version', 'إصدار العرض')} value={String(shown.versionNumber)}
                  onChange={(v) => setSelectedVersion(Number(v))}>
                  {d.versions.map((v) => (
                    <option key={v.id} value={v.versionNumber}>
                      {t('Version', 'الإصدار')} {v.versionNumber}
                      {v.versionNumber === d.proposal.currentVersion ? ` — ${t('Current', 'الحالي')}` : ''}
                      {' — '}{formatDate(v.createdAt, locale)}
                    </option>
                  ))}
                </SelectField>
              ) : null}
              {shown.versionNumber > d.proposal.currentVersion ? (
                <p className={s.notice}>{t('You are viewing a private revision draft that has not been submitted.', 'أنت تعرض مسودة تعديل خاصة لم يتم تقديمها.')}</p>
              ) : shown.versionNumber !== d.proposal.currentVersion ? (
                <p className={s.notice}>{t('You are viewing an earlier version of this proposal.', 'أنت تعرض إصدارًا سابقًا من هذا العرض.')}</p>
              ) : null}
              <VersionView version={shown} />
            </>
          ) : <Empty>{t('No proposal version is available.', 'لا يتوفر إصدار من العرض.')}</Empty>}
        </div>
      </Section>

      <Section title={t('Proposal attachments', 'مرفقات العرض')}>
        <ProposalAttachments proposalId={d.proposal.id} opportunityId={d.proposal.opportunityId} />
      </Section>

      {d.viewer === 'provider' ? <DealFees opportunityId={d.proposal.opportunityId} /> : null}

      <Section title={t('Questions and answers', 'الأسئلة والأجوبة')}>
        {d.viewer === 'customer' && !['shortlisted', 'accepted'].includes(d.proposal.status) ? (
          <ReadOnlyQuestions deal={d} />
        ) : (
          <Clarifications
            opportunityId={d.proposal.opportunityId}
            providerOrganizationId={d.viewer === 'provider' ? undefined : d.proposal.providerOrganizationId}
          />
        )}
      </Section>

      <Negotiation deal={d} role={role} refresh={refresh} />
      <Agreements deal={d} refresh={refresh} />
      <Support deal={d} refresh={refresh} />
      {completed || d.work.length ? <WorkHistory deal={d} refresh={refresh} /> : null}
      {completed || d.reviews.length ? <Reviews deal={d} refresh={refresh} /> : null}
      <AuditTrail deal={d} onSelect={(version) => {
        setSelectedVersion(version);
        window.scrollTo({ top: 0, behavior: window.matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth' });
      }} />
    </div>
  );
}

function VersionView({ version }: { version: Version }) {
  const { t, locale } = useEco();
  const detail = version.detail;
  const v = rec(detail?.details);
  const lead = /^(\d+) days$/.exec(version.deliveryTimeline);
  const draftLines = detail && !detail.submittedAt && Array.isArray(v.draftLines)
    ? (v.draftLines as unknown[]).map((line, index) => {
        const item = rec(line);
        return {
          id: `draft-${index}`,
          description: str(item.description),
          quantity: str(item.quantity),
          unit: str(item.unit),
          unitPrice: str(item.unitPrice),
          lineTotal: str(item.quantity) && str(item.unitPrice)
            ? calculateProposalTotals({
                lines: [{ quantity: str(item.quantity), unitPrice: str(item.unitPrice) }],
                deliveryCost: '0', taxAmount: '0'
              }).lines[0]!
            : ''
        };
      })
    : null;
  const displayedLines = draftLines ?? version.lines;
  const displayedCurrency = detail && !detail.submittedAt && typeof v.currency === 'string' ? v.currency : version.currency;
  return (
    <div className={s.stack}>
      <div className={s.meta}>
        <span>{t('Version', 'الإصدار')} {version.versionNumber}</span>
        <span>{dateTime(version.createdAt, locale)}</span>
        {detail ? (
          <span>{detail.submittedAt
            ? `${t('Submitted', 'تم التقديم')} ${dateTime(detail.submittedAt, locale)}`
            : t('Draft version', 'إصدار مسودة')}</span>
        ) : null}
      </div>
      <h3 dir="auto">{version.title}</h3>
      <p className={s.prewrap} dir="auto">{version.summary}</p>
      {detail ? (
        <Facts items={[
          [t('Understanding of requirements', 'فهم المتطلبات'), <Text key="u" value={v.understanding} />],
          [t('Proposed solution', 'الحل المقترح'), <Text key="s" value={v.solution} />],
          [t('Technical specifications', 'المواصفات التقنية'), <Text key="t" value={v.technicalSpecifications} />],
          [t('Delivery schedule', 'جدول التسليم'), <Text key="d" value={v.deliverySchedule} />],
          [t('Lead time', 'مدة التنفيذ'), lead ? `${lead[1]} ${t('days', 'يوم')}` : version.deliveryTimeline],
          [t('Valid until', 'صالح حتى'), formatDate(detail.validUntil?.slice(0, 10), locale)],
          [t('Payment terms', 'شروط الدفع'), <Text key="p" value={v.paymentTerms ?? version.commercialTerms} />],
          [t('Warranty', 'الضمان'), <Text key="w" value={v.warranty} />],
          [t('Assumptions', 'الافتراضات'), <Text key="a" value={v.assumptions} />],
          [t('Exclusions', 'الاستثناءات'), <Text key="e" value={v.exclusions} />],
          [t('Alternatives', 'البدائل'), <Text key="al" value={v.alternatives} />],
          [t('Clarification questions', 'أسئلة استيضاحية'), <Items key="q" value={list(v.questions)} />]
        ]} />
      ) : (
        <Facts items={[
          [t('Lead time', 'مدة التنفيذ'), version.deliveryTimeline],
          [t('Commercial terms', 'الشروط التجارية'), <Text key="c" value={version.commercialTerms} />]
        ]} />
      )}
      {displayedLines.length ? (
        <div className={s.tableWrap}>
          <table>
            <thead>
              <tr>
                <th>{t('Description', 'الوصف')}</th>
                <th>{t('Quantity', 'الكمية')}</th>
                <th>{t('Unit price', 'سعر الوحدة')}</th>
                <th>{t('Line total', 'إجمالي البند')}</th>
              </tr>
            </thead>
            <tbody>
              {displayedLines.map((line) => (
                <tr key={line.id}>
                  <td dir="auto">{line.description || '—'}</td>
                  <td><bdi>{line.quantity ? trimDecimal(line.quantity) : '—'} {line.unit}</bdi></td>
                  <td>{line.unitPrice ? <Money amount={line.unitPrice} currency={displayedCurrency} /> : '—'}</td>
                  <td>{line.lineTotal ? <Money amount={line.lineTotal} currency={displayedCurrency} /> : '—'}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      ) : null}
      <Facts items={detail ? [
        [t('Subtotal', 'المجموع الفرعي'), <Money key="s" amount={detail.subtotal} currency={displayedCurrency} />],
        [t('Delivery cost', 'تكلفة التوصيل'), <Money key="d" amount={detail.deliveryCost} currency={displayedCurrency} />],
        [t('Tax amount', 'قيمة الضريبة'), <Money key="t" amount={detail.taxAmount} currency={displayedCurrency} />],
        [t('Total', 'الإجمالي'), <strong key="total"><Money amount={detail.total} currency={displayedCurrency} /></strong>]
      ] : [
        [t('Total', 'الإجمالي'), <strong key="total"><Money amount={version.priceAmount} currency={version.currency} /></strong>]
      ]} />
      {str(v.revisionReason) ? (
        <div className={s.quote}>{t('Revision reason', 'سبب التعديل')}: <span dir="auto">{str(v.revisionReason)}</span></div>
      ) : null}
    </div>
  );
}

type ProposalAction = 'review' | 'shortlist' | 'reject' | 'withdraw';

function ProposalActions({
  deal, canRevise, onEdit, refresh
}: {
  deal: Deal;
  canRevise: boolean;
  onEdit: () => void;
  refresh: Refresh;
}) {
  const { t, call } = useEco();
  const action = useEcoAction();
  const [pending, setPending] = useState<ProposalAction | null>(null);
  const [reason, setReason] = useState('');
  const [confirmed, setConfirmed] = useState(false);
  const status = deal.proposal.status;
  const recorded = deal.agreements.some((a) => a.status === 'recorded');

  const available: ProposalAction[] = [];
  if (deal.viewer === 'platform') {
    if (status === 'submitted') available.push('review');
    if (['submitted', 'under_review'].includes(status)) available.push('shortlist');
    if (['submitted', 'under_review', 'shortlisted'].includes(status)) available.push('reject');
  }
  if (deal.viewer === 'provider' && !recorded && ['draft', 'submitted', 'under_review', 'shortlisted'].includes(status)) {
    available.push('withdraw');
  }

  const names: Record<ProposalAction, string> = {
    review: t('Start review', 'بدء المراجعة'),
    shortlist: t('Shortlist for buyer', 'إدراج في القائمة المختصرة للمشتري'),
    reject: t('Reject proposal', 'رفض العرض'),
    withdraw: t('Withdraw proposal', 'سحب العرض')
  };
  const minimum = pending === 'shortlist' ? 8 : pending === 'reject' || pending === 'withdraw' ? 3 : 0;

  async function submit() {
    if (!pending || !confirmed) return;
    const result = await action.run(async () => {
      if (reason.trim().length < minimum) {
        throw new EcoClientError(t(`Enter a reason of at least ${minimum} characters.`, `أدخل سببًا لا يقل عن ${minimum} أحرف.`));
      }
      return call('operateEcoProposal', deal.proposal.id, pending, reason.trim());
    }, t('Proposal status updated.', 'تم تحديث حالة العرض.'));
    if (result.ok) {
      setPending(null);
      setReason('');
      setConfirmed(false);
      await refresh();
    }
  }

  if (!available.length && !canRevise) return null;
  return (
    <div className={s.stack}>
      <div className={s.actions}>
        {canRevise ? (
          <button type="button" className={`${s.button} ${s.primary}`} onClick={onEdit}>
            {status === 'draft' ? t('Edit draft', 'تعديل المسودة') : t('Revise proposal', 'تعديل العرض')}
          </button>
        ) : null}
        {available.map((a) => (
          <button key={a} type="button" className={`${s.button} ${a === 'reject' || a === 'withdraw' ? s.danger : ''}`}
            disabled={action.busy}
            onClick={() => { setPending(a); setReason(''); setConfirmed(false); action.setError(null); }}>
            {names[a]}
          </button>
        ))}
      </div>
      {pending ? (
        <form className={`${s.editor} ${s.form}`} onSubmit={(e) => { e.preventDefault(); void submit(); }}>
          <h3>{names[pending]}</h3>
          {pending === 'shortlist' ? <p>{t('Shortlisting makes this proposal visible to the buyer.', 'يؤدي إدراج العرض في القائمة المختصرة إلى إتاحته للمشتري.')}</p> : null}
          {pending === 'withdraw' ? <p>{t('A withdrawn proposal cannot be revised or resubmitted.', 'لا يمكن تعديل العرض المسحوب أو إعادة تقديمه.')}</p> : null}
          <Field label={minimum ? t('Reason', 'السبب') : t('Notes (optional)', 'ملاحظات (اختياري)')}
            type="textarea" value={reason} onChange={setReason} required={minimum > 0}
            maxLength={pending === 'shortlist' ? 500 : 2000}
            hint={minimum ? t(`At least ${minimum} characters.`, `${minimum} أحرف على الأقل.`) : undefined} />
          <Check checked={confirmed} onChange={setConfirmed}>{t('I confirm this action.', 'أؤكد تنفيذ هذا الإجراء.')}</Check>
          <ActionError error={action.error} />
          <div className={s.actions}>
            <button type="submit" className={`${s.button} ${pending === 'reject' || pending === 'withdraw' ? s.danger : s.primary}`}
              disabled={action.busy || !confirmed || reason.trim().length < minimum}>
              {t('Confirm', 'تأكيد')}
            </button>
            <button type="button" className={s.button} disabled={action.busy} onClick={() => setPending(null)}>{t('Cancel', 'إلغاء')}</button>
          </div>
        </form>
      ) : null}
    </div>
  );
}

function DealFees({ opportunityId }: { opportunityId: string }) {
  const { t, call, organizationId } = useEco();
  const [open, setOpen] = useState(false);
  return (
    <details className={s.section} onToggle={(e) => setOpen(e.currentTarget.open)}>
      <summary>{t('Provider fees', 'رسوم المورد')}</summary>
      {open ? <DealFeesContent opportunityId={opportunityId} organizationId={organizationId} call={call} /> : null}
    </details>
  );
}

function DealFeesContent({
  opportunityId, organizationId, call
}: {
  opportunityId: string;
  organizationId: string | null;
  call: ReturnType<typeof useEco>['call'];
}) {
  const { t } = useEco();
  const data = useEcoData(async () => {
    const opportunities = await call('listEcoOpportunities');
    return opportunities.find((o) => o.id === opportunityId) ?? null;
  }, [opportunityId, organizationId]);
  return (
    <div style={{ marginTop: 12 }}>
      <LoadState loading={data.loading && !data.data} error={data.error} retry={data.reload} />
      {data.data ? <ProviderFees opportunity={data.data} onChanged={data.reload} /> : null}
      {!data.loading && !data.error && !data.data ? <Empty>{t('Fee information is unavailable for this opportunity.', 'معلومات الرسوم غير متاحة لهذه الفرصة.')}</Empty> : null}
    </div>
  );
}

function ReadOnlyQuestions({ deal }: { deal: Deal }) {
  const { t, locale } = useEco();
  if (!deal.questions.length) return <Empty>{t('No questions yet.', 'لا توجد أسئلة بعد.')}</Empty>;
  return (
    <div className={s.messages}>
      {deal.questions.map((q) => (
        <div className={s.message} key={q.id}>
          <div className={s.meta}><strong>{authorLabel(q.authorKind, t)}</strong><span>{dateTime(q.createdAt, locale)}</span></div>
          <p className={s.prewrap} dir="auto">{q.body}</p>
          {q.fileIds.map((id, i) => (
            <div key={id}><a href={fileUrl(id)} target="_blank" rel="noreferrer">{t('Attachment', 'مرفق')} {i + 1}</a></div>
          ))}
        </div>
      ))}
    </div>
  );
}

function Negotiation({ deal, role, refresh }: { deal: Deal; role: string; refresh: Refresh }) {
  const { t, call, href, locale } = useEco();
  const action = useEcoAction();
  const [body, setBody] = useState('');
  const [files, setFiles] = useState<string[]>([]);
  const [closing, setClosing] = useState(false);
  const [closeConfirmed, setCloseConfirmed] = useState(false);

  const statusAllowed = ['shortlisted', 'accepted'].includes(deal.proposal.status);
  const closed = Boolean(deal.thread && deal.thread.status !== 'open');
  const canPost = statusAllowed && !closed &&
    (deal.viewer === 'platform' || !role || roleAllows(role, 'negotiation:post'));

  const attachmentText = files.map((id) => {
    const f = deal.files.find((file) => file.id === id);
    return f ? `${f.fileName}: /api/provider-ecosystem/files/${f.id}` : '';
  }).join('\n');
  const length = body.trim().length + (files.length ? 1 + attachmentText.length : 0);

  async function send() {
    const result = await action.run(async () => {
      if (!body.trim()) throw new EcoClientError(t('Enter a message.', 'أدخل رسالة.'));
      if (length > 2000) throw new EcoClientError(t('The message and attachments exceed 2000 characters.', 'تتجاوز الرسالة والمرفقات 2000 حرف.'));
      return call('postEcoNegotiation', deal.proposal.id, body.trim(), files);
    }, t('Message sent.', 'تم إرسال الرسالة.'));
    if (result.ok) {
      setBody('');
      setFiles([]);
      await refresh();
    }
  }

  async function close() {
    if (!closeConfirmed) return;
    const result = await action.run(
      () => call('closeEcoNegotiation', deal.proposal.id),
      t('Negotiation closed.', 'تم إغلاق التفاوض.')
    );
    if (result.ok) {
      setClosing(false);
      setCloseConfirmed(false);
      await refresh();
    }
  }

  function renderBody(text: string) {
    return text.split('\n').map((line, index) => {
      const match = /^(.*): \/api\/provider-ecosystem\/files\/([0-9a-fA-F-]{36})$/.exec(line);
      const file = match ? deal.files.find((f) => f.id === match[2]) : undefined;
      if (file) {
        return <div key={index}><a href={fileUrl(file.id)} target="_blank" rel="noreferrer" dir="auto">{file.fileName}</a></div>;
      }
      return <div key={index} className={s.prewrap} dir="auto">{line || '\u00a0'}</div>;
    });
  }

  return (
    <Section
      title={t('Negotiation', 'التفاوض')}
      actions={<>
        {deal.thread ? <CommercialStatus value={deal.thread.status} /> : <span className={s.status}>{t('Not started', 'لم يبدأ')}</span>}
        {deal.thread && !closed && deal.canManage ? (
          <button type="button" className={s.button} onClick={() => setClosing(true)}>{t('Close negotiation', 'إغلاق التفاوض')}</button>
        ) : null}
      </>}
    >
      <div className={s.stack}>
        {deal.conversations.length ? (
          <div className={s.actions}>
            {deal.conversations.map((c) => (
              <a key={c.id} className={s.button} href={href(`/messages/${encodeURIComponent(c.id)}`)}>
                {t('Messages', 'الرسائل')}: <span dir="auto">{c.subject}</span>
              </a>
            ))}
          </div>
        ) : null}
        {deal.messages.length ? (
          <div className={s.messages}>
            {deal.messages.map((m) => (
              <div key={m.id} className={`${s.message} ${m.mine ? s.messageOwn : ''}`}>
                <div className={s.meta} style={{ marginBottom: 6 }}>
                  <strong>{authorLabel(m.authorKind, t)}{m.mine ? ` (${t('you', 'أنت')})` : ''}</strong>
                  <span>{dateTime(m.createdAt, locale)}</span>
                </div>
                {renderBody(m.body)}
              </div>
            ))}
          </div>
        ) : <Empty>{t('No negotiation messages yet.', 'لا توجد رسائل تفاوض بعد.')}</Empty>}

        {closing ? (
          <div className={`${s.editor} ${s.form}`}>
            <p>{t('Closing the negotiation makes this thread and its conversation read-only.', 'يؤدي إغلاق التفاوض إلى جعل هذه المحادثة للقراءة فقط.')}</p>
            <Check checked={closeConfirmed} onChange={setCloseConfirmed}>{t('I confirm closing this negotiation.', 'أؤكد إغلاق هذا التفاوض.')}</Check>
            <div className={s.actions}>
              <button type="button" className={`${s.button} ${s.danger}`} disabled={!closeConfirmed || action.busy} onClick={() => void close()}>
                {t('Confirm closure', 'تأكيد الإغلاق')}
              </button>
              <button type="button" className={s.button} onClick={() => { setClosing(false); setCloseConfirmed(false); }}>{t('Cancel', 'إلغاء')}</button>
            </div>
          </div>
        ) : null}

        {canPost ? (
          <form className={s.form} onSubmit={(e) => { e.preventDefault(); void send(); }}>
            <Field label={t('Message', 'الرسالة')} type="textarea" value={body} onChange={setBody}
              required maxLength={2000} disabled={action.busy}
              hint={`${length}/2000`} />
            {deal.viewer === 'provider' && deal.files.length ? (
              <div>
                <p className={s.label} style={{ marginBottom: 6 }}>{t('Proposal attachments', 'مرفقات العرض')}</p>
                <div className={s.choices}>
                  {deal.files.filter((f) => f.visibility === 'shared').map((f) => (
                    <Check key={f.id} checked={files.includes(f.id)}
                      disabled={action.busy || (!files.includes(f.id) && files.length >= 10)}
                      onChange={(v) => setFiles((prev) => v ? [...prev, f.id] : prev.filter((id) => id !== f.id))}>
                      <span dir="auto">{f.fileName}</span>
                    </Check>
                  ))}
                </div>
                <p className={s.hint} style={{ marginTop: 4 }}>
                  {t('Only files uploaded to this proposal can be attached. Access follows proposal attachment permissions.', 'يمكن إرفاق الملفات المرفوعة لهذا العرض فقط. يخضع الوصول إلى الملفات لصلاحيات مرفقات العرض.')}
                </p>
              </div>
            ) : null}
            <div><button type="submit" className={`${s.button} ${s.primary}`} disabled={action.busy || !body.trim() || length > 2000}>
              {action.busy ? t('Sending…', 'جارٍ الإرسال…') : t('Send message', 'إرسال الرسالة')}
            </button></div>
          </form>
        ) : (
          <p className={s.muted}>
            {closed
              ? t('This negotiation is closed.', 'هذا التفاوض مغلق.')
              : !statusAllowed
                ? t('Negotiation becomes available when the proposal is shortlisted.', 'يصبح التفاوض متاحًا عندما يُدرج العرض في القائمة المختصرة.')
                : t('Your role does not allow sending negotiation messages.', 'لا يسمح دورك بإرسال رسائل التفاوض.')}
          </p>
        )}
        <ActionError error={action.error} />
      </div>
    </Section>
  );
}

function Agreements({ deal, refresh }: { deal: Deal; refresh: Refresh }) {
  const { t } = useEco();
  const [drafting, setDrafting] = useState(false);
  const completed = deal.agreements.some((a) => Boolean(a.lifecycle?.completedAt));
  const canDraft = deal.canManage && !completed && ['shortlisted', 'accepted'].includes(deal.proposal.status);
  const hasRecorded = deal.agreements.some((a) => a.status === 'recorded');
  const hasPending = deal.agreements.some((a) => ['draft', 'pending_review'].includes(a.status));

  return (
    <Section
      title={t('Agreements', 'الاتفاقيات')}
      description={t(
        'An agreement takes effect only after both the buyer and provider explicitly accept it. Payment for the project is made directly between them.',
        'تصبح الاتفاقية سارية فقط بعد قبول المشتري والمورد لها صراحةً. يتم دفع قيمة المشروع بينهما مباشرة.'
      )}
      actions={canDraft && !drafting ? (
        <button type="button" className={`${s.button} ${s.primary}`} onClick={() => setDrafting(true)}>
          {hasRecorded ? t('Draft amendment', 'إعداد تعديل') : hasPending ? t('Replace agreement draft', 'استبدال مسودة الاتفاقية') : t('Draft agreement', 'إعداد مسودة اتفاقية')}
        </button>
      ) : null}
    >
      <div className={s.stack}>
        {drafting ? <AgreementForm deal={deal} onClose={() => setDrafting(false)} refresh={refresh} /> : null}
        {deal.agreements.length ? (
          <ul className={s.rows}>
            {deal.agreements.map((a) => (
              <li className={s.row} key={a.id}>
                <AgreementView deal={deal} agreement={a} refresh={refresh} />
              </li>
            ))}
          </ul>
        ) : !drafting ? (
          <Empty>
            {['shortlisted', 'accepted'].includes(deal.proposal.status)
              ? t('No agreement has been drafted yet.', 'لم يتم إعداد مسودة اتفاقية بعد.')
              : t('An agreement can be drafted after Blinkera Operations shortlists the proposal.', 'يمكن إعداد اتفاقية بعد إدراج فريق عمليات Blinkera للعرض في القائمة المختصرة.')}
          </Empty>
        ) : null}
      </div>
    </Section>
  );
}

function AgreementForm({ deal, onClose, refresh }: { deal: Deal; onClose: () => void; refresh: Refresh }) {
  const { t, call } = useEco();
  const action = useEcoAction();
  const previous = deal.agreements.find((a) => a.status === 'recorded') ?? deal.agreements[0];
  const version = deal.versions.find((v) => v.versionNumber === deal.proposal.currentVersion) ?? deal.versions[0];
  const details = rec(version?.detail?.details);
  const [title, setTitle] = useState(previous?.title ?? version?.title ?? '');
  const [scope, setScope] = useState(previous?.scopeSummary ?? (str(details.solution) || version?.summary || '').slice(0, 2000));
  const [terms, setTerms] = useState(() => {
    if (previous && previous.lifecycle?.proposalVersion === deal.proposal.currentVersion) return previous.commercialTerms;
    if (!version) return '';
    return [
      `${t('Total', 'الإجمالي')}: ${version.detail?.total ?? version.priceAmount} ${version.currency}`,
      `${t('Payment terms', 'شروط الدفع')}: ${str(details.paymentTerms) || version.commercialTerms}`,
      `${t('Delivery', 'التسليم')}: ${str(details.deliverySchedule) || version.deliveryTimeline}`
    ].join('\n').slice(0, 2000);
  });
  const [completion, setCompletion] = useState(previous?.lifecycle?.expectedCompletion ?? '');
  const [confirmed, setConfirmed] = useState(false);
  const pending = deal.agreements.some((a) => ['draft', 'pending_review'].includes(a.status));
  const recorded = deal.agreements.some((a) => a.status === 'recorded');

  async function save() {
    if (!confirmed) return;
    const result = await action.run(
      () => call('createEcoAgreement', {
        proposalId: deal.proposal.id,
        title: title.trim(),
        scopeSummary: scope.trim(),
        commercialTerms: terms.trim(),
        expectedCompletion: completion || null
      }),
      t('Agreement sent for review.', 'تم إرسال الاتفاقية للمراجعة.')
    );
    if (result.ok) {
      onClose();
      await refresh();
    }
  }

  return (
    <form className={`${s.editor} ${s.form}`} onSubmit={(e) => { e.preventDefault(); void save(); }}>
      <h3>{recorded ? t('Agreement amendment', 'تعديل الاتفاقية') : t('Agreement draft', 'مسودة الاتفاقية')}</h3>
      <p className={s.muted}>{t('Based on proposal version', 'بناءً على إصدار العرض')} {deal.proposal.currentVersion}</p>
      {pending ? <p className={s.notice}>{t('Sending this draft cancels the agreement draft currently awaiting review.', 'يؤدي إرسال هذه المسودة إلى إلغاء مسودة الاتفاقية التي تنتظر المراجعة حاليًا.')}</p> : null}
      {recorded ? <p className={s.notice}>{t('The current agreement remains in force until both parties accept the amendment.', 'تظل الاتفاقية الحالية سارية حتى يقبل الطرفان التعديل.')}</p> : null}
      <fieldset disabled={action.busy} className={s.form} style={{ border: 0, padding: 0, margin: 0, minWidth: 0 }}>
        <Field label={t('Title', 'العنوان')} value={title} onChange={(v) => { setTitle(v); setConfirmed(false); }} required minLength={3} maxLength={160} />
        <Field label={t('Scope of work', 'نطاق العمل')} type="textarea" value={scope} onChange={(v) => { setScope(v); setConfirmed(false); }} required minLength={8} maxLength={2000} rows={5} />
        <Field label={t('Commercial terms', 'الشروط التجارية')} type="textarea" value={terms} onChange={(v) => { setTerms(v); setConfirmed(false); }} required minLength={8} maxLength={2000} rows={5} />
        <Field label={t('Expected completion (optional)', 'تاريخ الإكمال المتوقع (اختياري)')} type="date" value={completion} onChange={(v) => { setCompletion(v); setConfirmed(false); }} />
        <Check checked={confirmed} onChange={setConfirmed}>
          {t('I confirm sending this agreement to both parties for review.', 'أؤكد إرسال هذه الاتفاقية إلى الطرفين للمراجعة.')}
        </Check>
      </fieldset>
      <ActionError error={action.error} />
      <div className={s.actions}>
        <button type="submit" className={`${s.button} ${s.primary}`} disabled={action.busy || !confirmed}>
          {action.busy ? t('Sending…', 'جارٍ الإرسال…') : t('Send for review', 'إرسال للمراجعة')}
        </button>
        <button type="button" className={s.button} disabled={action.busy} onClick={onClose}>{t('Cancel', 'إلغاء')}</button>
      </div>
    </form>
  );
}

type AgreementAction = 'accept' | 'reject' | 'cancel' | 'complete';

function AgreementView({ deal, agreement: a, refresh }: { deal: Deal; agreement: Agreement; refresh: Refresh }) {
  const { t, call, locale } = useEco();
  const action = useEcoAction();
  const [pending, setPending] = useState<AgreementAction | null>(null);
  const [reason, setReason] = useState('');
  const [confirmed, setConfirmed] = useState(false);
  const l = a.lifecycle;
  const party = deal.viewer === 'customer' || deal.viewer === 'provider';
  const stale = Boolean(l && l.proposalVersion !== deal.proposal.currentVersion);
  const myAccepted = deal.viewer === 'customer' ? l?.buyerAcceptedAt : deal.viewer === 'provider' ? l?.providerAcceptedAt : null;
  const myCompleted = deal.viewer === 'customer' ? l?.buyerCompletedAt : deal.viewer === 'provider' ? l?.providerCompletedAt : null;

  const available: AgreementAction[] = [];
  if (party && deal.canManage) {
    if (a.status === 'pending_review' && !stale) {
      if (!myAccepted) available.push('accept');
      available.push('reject');
    }
    if (a.status === 'recorded' && !l?.completedAt && !myCompleted) available.push('complete');
  }
  if (deal.canManage && ['draft', 'pending_review', 'recorded'].includes(a.status) && !l?.completedAt) {
    available.push('cancel');
  }

  const names: Record<AgreementAction, string> = {
    accept: t('Accept agreement', 'قبول الاتفاقية'),
    reject: t('Reject agreement', 'رفض الاتفاقية'),
    cancel: t('Cancel agreement', 'إلغاء الاتفاقية'),
    complete: t('Confirm completion', 'تأكيد الإكمال')
  };
  const needsReason = pending === 'reject' || pending === 'cancel';

  async function submit() {
    if (!pending || !confirmed) return;
    const result = await action.run(async () => {
      if (needsReason && reason.trim().length < 3) {
        throw new EcoClientError(t('Provide a reason of at least 3 characters.', 'أدخل سببًا لا يقل عن 3 أحرف.'));
      }
      return call('actOnEcoAgreement', {
        proposalId: deal.proposal.id,
        agreementId: a.id,
        action: pending,
        confirmed: true,
        reason: reason.trim()
      });
    }, t('Agreement updated.', 'تم تحديث الاتفاقية.'));
    if (result.ok) {
      setPending(null);
      setReason('');
      setConfirmed(false);
      await refresh();
    }
  }

  const content = (
    <div className={s.stack}>
      <Facts items={[
        [t('Buyer', 'المشتري'), a.customerPartyName
          ? <span dir="auto">{a.customerPartyName}</span>
          : <span className={s.muted}>{t('Disclosed after both parties accept', 'يُكشف عنه بعد قبول الطرفين')}</span>],
        [t('Provider', 'المورد'), <span key="p" dir="auto">{a.providerPartyName}</span>],
        [t('Proposal version', 'إصدار العرض'), l ? String(l.proposalVersion) : '—'],
        [t('Expected completion', 'تاريخ الإكمال المتوقع'), formatDate(l?.expectedCompletion, locale)]
      ]} />
      <div><h4>{t('Scope of work', 'نطاق العمل')}</h4><p className={s.prewrap} dir="auto">{a.scopeSummary}</p></div>
      <div><h4>{t('Commercial terms', 'الشروط التجارية')}</h4><p className={s.prewrap} dir="auto">{a.commercialTerms}</p></div>
      {a.intermediaryDisclosure ? <p className={s.notice} dir="auto">{a.intermediaryDisclosure}</p> : null}

      <div className={s.tableWrap}>
        <table>
          <thead>
            <tr>
              <th>{t('Party', 'الطرف')}</th>
              <th>{t('Acceptance', 'القبول')}</th>
              <th>{t('Completion', 'الإكمال')}</th>
            </tr>
          </thead>
          <tbody>
            <tr>
              <td>{t('Buyer', 'المشتري')}</td>
              <td>{l?.buyerAcceptedAt ? dateTime(l.buyerAcceptedAt, locale) : t('Awaiting acceptance', 'بانتظار القبول')}</td>
              <td>{l?.buyerCompletedAt ? dateTime(l.buyerCompletedAt, locale) : '—'}</td>
            </tr>
            <tr>
              <td>{t('Provider', 'المورد')}</td>
              <td>{l?.providerAcceptedAt ? dateTime(l.providerAcceptedAt, locale) : t('Awaiting acceptance', 'بانتظار القبول')}</td>
              <td>{l?.providerCompletedAt ? dateTime(l.providerCompletedAt, locale) : '—'}</td>
            </tr>
          </tbody>
        </table>
      </div>

      {l?.completedAt ? (
        <p className={s.success}>
          {t('Completed by both parties', 'اكتمل بتأكيد الطرفين')}: {dateTime(l.completedAt, locale)}
          {l.onTime === true ? ` · ${t('On time', 'في الموعد')}` : l.onTime === false ? ` · ${t('After the expected date', 'بعد الموعد المتوقع')}` : ''}
        </p>
      ) : null}
      {l?.rejectedAt ? (
        <p className={s.notice}>{t('Rejected', 'مرفوضة')} {dateTime(l.rejectedAt, locale)}: <span dir="auto">{l.rejectionReason}</span></p>
      ) : null}
      {l?.cancellationReason ? (
        <p className={s.notice}>{t('Cancellation reason', 'سبب الإلغاء')}: <span dir="auto">{l.cancellationReason}</span></p>
      ) : null}
      {stale && a.status === 'pending_review' ? (
        <p className={s.notice}>{t('The proposal changed after this agreement was drafted. Create a new agreement draft.', 'تغير العرض بعد إعداد هذه الاتفاقية. أنشئ مسودة اتفاقية جديدة.')}</p>
      ) : null}

      {available.length ? (
        <div className={s.actions}>
          {available.map((kind) => (
            <button key={kind} type="button"
              className={`${s.button} ${kind === 'accept' || kind === 'complete' ? s.primary : s.danger}`}
              disabled={action.busy}
              onClick={() => { setPending(kind); setReason(''); setConfirmed(false); action.setError(null); }}>
              {names[kind]}
            </button>
          ))}
        </div>
      ) : null}
      {party && !deal.canManage && ['pending_review', 'recorded'].includes(a.status) && !l?.completedAt ? (
        <p className={s.hint}>{t('Only an owner or administrator can make commercial commitments.', 'يمكن للمالك أو المسؤول فقط اتخاذ التزامات تجارية.')}</p>
      ) : null}

      {pending ? (
        <form className={`${s.editor} ${s.form}`} onSubmit={(e) => { e.preventDefault(); void submit(); }}>
          <h4>{names[pending]}</h4>
          <Field label={needsReason ? t('Reason', 'السبب') : t('Notes (optional)', 'ملاحظات (اختياري)')}
            type="textarea" value={reason} onChange={setReason} required={needsReason} maxLength={1000} disabled={action.busy} />
          <Check checked={confirmed} onChange={setConfirmed} disabled={action.busy}>
            {pending === 'accept'
              ? t('I have reviewed this agreement and confirm that my organization accepts its terms as a commitment directly between the buyer and provider.', 'راجعت هذه الاتفاقية وأؤكد أن مؤسستي تقبل شروطها باعتبارها التزامًا مباشرًا بين المشتري والمورد.')
              : pending === 'complete'
                ? t('I confirm that the work under this agreement has been completed.', 'أؤكد اكتمال العمل بموجب هذه الاتفاقية.')
                : t('I confirm this action.', 'أؤكد تنفيذ هذا الإجراء.')}
          </Check>
          <div className={s.actions}>
            <button type="submit" className={`${s.button} ${pending === 'accept' || pending === 'complete' ? s.primary : s.danger}`}
              disabled={action.busy || !confirmed || (needsReason && reason.trim().length < 3)}>
              {action.busy ? t('Saving…', 'جارٍ الحفظ…') : t('Confirm', 'تأكيد')}
            </button>
            <button type="button" className={s.button} disabled={action.busy} onClick={() => setPending(null)}>{t('Cancel', 'إلغاء')}</button>
          </div>
        </form>
      ) : null}
      <ActionError error={action.error} />
    </div>
  );

  const heading = (
    <div className={s.rowHead}>
      <h3 dir="auto">{a.title} <span className={s.muted}>· {t('Agreement version', 'إصدار الاتفاقية')} {a.versionNumber}</span></h3>
      <CommercialStatus value={l?.completedAt ? 'completed' : l?.rejectedAt ? 'rejected' : a.status} />
    </div>
  );

  if (a.status === 'cancelled') {
    return (
      <details>
        <summary>{a.title} · {t('Agreement version', 'إصدار الاتفاقية')} {a.versionNumber} · {l?.rejectedAt ? label('rejected', locale) : label('cancelled', locale)}</summary>
        <div style={{ marginTop: 12 }}>{content}</div>
      </details>
    );
  }
  return <>{heading}{content}</>;
}

function Support({ deal, refresh }: { deal: Deal; refresh: Refresh }) {
  const { t, call, href, locale } = useEco();
  const action = useEcoAction();
  const [open, setOpen] = useState(false);
  const [agreementId, setAgreementId] = useState('');
  const [kind, setKind] = useState<'support' | 'dispute'>('support');
  const [category, setCategory] = useState<string>('general_complaint');
  const [description, setDescription] = useState('');
  const [resolution, setResolution] = useState('');

  const categories: Record<string, string> = {
    general_complaint: t('General complaint', 'شكوى عامة'),
    quality_dispute: t('Quality', 'الجودة'),
    delivery_dispute: t('Delivery', 'التسليم'),
    scope_dispute: t('Scope', 'نطاق العمل'),
    payment_dispute: t('Payment', 'الدفع'),
    cancellation_dispute: t('Cancellation', 'الإلغاء'),
    misrepresentation: t('Misrepresentation', 'معلومات مضللة'),
    fraud_concern: t('Fraud concern', 'مخاوف بشأن احتيال')
  };

  async function submit() {
    const result = await action.run(
      () => call('createEcoEngagementSupport', {
        proposalId: deal.proposal.id,
        agreementId: agreementId || deal.agreements[0]?.id,
        kind,
        category,
        description: description.trim(),
        requestedResolution: resolution.trim()
      }),
      t('Support request created.', 'تم إنشاء طلب الدعم.')
    );
    if (result.ok) {
      setOpen(false);
      setDescription('');
      setResolution('');
      await refresh();
    }
  }

  return (
    <Section
      title={t('Support and disputes', 'الدعم والنزاعات')}
      actions={deal.viewer !== 'platform' && deal.agreements.length && !open ? (
        <button type="button" className={s.button} onClick={() => {
          setAgreementId(deal.agreements.find((a) => a.status === 'recorded')?.id ?? deal.agreements[0]!.id);
          setOpen(true);
        }}>{t('Request support or open a dispute', 'طلب دعم أو فتح نزاع')}</button>
      ) : null}
    >
      <div className={s.stack}>
        {deal.support.length ? (
          <ul className={s.rows}>
            {deal.support.map((item) => (
              <li className={s.row} key={item.id}>
                <div className={s.rowHead}>
                  <strong>{item.disputeId ? t('Dispute', 'نزاع') : t('Support request', 'طلب دعم')}</strong>
                  <span className={s.muted}>{dateTime(item.createdAt, locale)}</span>
                </div>
                <div className={s.actions}>
                  {item.ticketId ? (
                    <a href={href(`/support/${encodeURIComponent(item.ticketId)}`)}>
                      {t('Support ticket', 'تذكرة الدعم')} <bdi dir="ltr">{item.ticketId}</bdi>
                    </a>
                  ) : null}
                  {item.disputeId ? (
                    <a href={href(`/disputes/${encodeURIComponent(item.disputeId)}`)}>
                      {t('Dispute', 'النزاع')} <bdi dir="ltr">{item.disputeId}</bdi>
                    </a>
                  ) : null}
                </div>
              </li>
            ))}
          </ul>
        ) : (
          <Empty>
            {deal.agreements.length
              ? t('No support requests or disputes.', 'لا توجد طلبات دعم أو نزاعات.')
              : t('Support and dispute references can be created once an agreement exists.', 'يمكن إنشاء طلبات الدعم والنزاعات عند وجود اتفاقية.')}
          </Empty>
        )}
        {open ? (
          <form className={`${s.editor} ${s.form}`} onSubmit={(e) => { e.preventDefault(); void submit(); }}>
            <fieldset disabled={action.busy} className={s.form} style={{ border: 0, padding: 0, margin: 0, minWidth: 0 }}>
              <div className={s.grid}>
                <SelectField label={t('Agreement', 'الاتفاقية')} value={agreementId} onChange={setAgreementId} required>
                  {deal.agreements.map((a) => <option key={a.id} value={a.id}>{a.title} — {t('Version', 'الإصدار')} {a.versionNumber}</option>)}
                </SelectField>
                <SelectField label={t('Request type', 'نوع الطلب')} value={kind} onChange={(v) => setKind(v === 'dispute' ? 'dispute' : 'support')}>
                  <option value="support">{t('Support request', 'طلب دعم')}</option>
                  <option value="dispute">{t('Dispute', 'نزاع')}</option>
                </SelectField>
                {kind === 'dispute' ? (
                  <SelectField label={t('Dispute category', 'تصنيف النزاع')} value={category} onChange={setCategory}>
                    {disputeCategories.map((c) => <option key={c} value={c}>{categories[c] ?? c}</option>)}
                  </SelectField>
                ) : null}
              </div>
              <Field label={t('Description', 'الوصف')} type="textarea" value={description} onChange={setDescription}
                required minLength={10} maxLength={4000} />
              <Field label={t('Requested resolution (optional)', 'الحل المطلوب (اختياري)')} type="textarea"
                value={resolution} onChange={setResolution} maxLength={2000} />
            </fieldset>
            <ActionError error={action.error} />
            <div className={s.actions}>
              <button type="submit" className={`${s.button} ${s.primary}`} disabled={action.busy}>{t('Submit request', 'إرسال الطلب')}</button>
              <button type="button" className={s.button} disabled={action.busy} onClick={() => setOpen(false)}>{t('Cancel', 'إلغاء')}</button>
            </div>
          </form>
        ) : null}
      </div>
    </Section>
  );
}

function WorkHistory({ deal, refresh }: { deal: Deal; refresh: Refresh }) {
  const { t, call, locale } = useEco();
  const action = useEcoAction();
  const completed = deal.agreements.find((a) => a.status === 'recorded' && a.lifecycle?.completedAt);
  const [open, setOpen] = useState(false);
  const [title, setTitle] = useState(completed?.title ?? '');
  const [description, setDescription] = useState((completed?.scopeSummary ?? '').slice(0, 4000));
  const [publicSummary, setPublicSummary] = useState('');
  const [confirmed, setConfirmed] = useState(false);

  async function add() {
    const result = await action.run(
      () => call('addEcoEngagementToHistory', deal.proposal.id, {
        title: title.trim(), description: description.trim(), publicSummary: publicSummary.trim()
      }),
      t('Engagement added to work history.', 'تمت إضافة التعاون إلى سجل الأعمال.')
    );
    if (result.ok) {
      setOpen(false);
      await refresh();
    }
  }

  async function confirm() {
    if (!confirmed) return;
    const result = await action.run(
      () => call('confirmEcoEngagementHistory', deal.proposal.id),
      t('Project facts confirmed.', 'تم تأكيد معلومات المشروع.')
    );
    if (result.ok) {
      setConfirmed(false);
      await refresh();
    }
  }

  return (
    <Section
      title={t('Work history', 'سجل الأعمال')}
      description={deal.viewer === 'provider'
        ? t('Adding this engagement is optional. The entry is saved as private.', 'إضافة هذا التعاون اختيارية. يُحفظ السجل كخاص.')
        : undefined}
    >
      <div className={s.stack}>
        {deal.work.length ? deal.work.map((w) => (
          <div className={s.stack} key={w.id}>
            <div className={s.rowHead}>
              <h3 dir="auto">{w.title}</h3>
              <Status value={w.verificationStatus} />
            </div>
            <Facts items={[
              [t('Description', 'الوصف'), <Text key="d" value={w.data.description} />],
              [t('Public summary', 'الملخص العام'), <Text key="p" value={w.data.publicSummary} />],
              [t('Completion date', 'تاريخ الإكمال'), formatDate(w.data.completionDate, locale)]
            ]} />
            {deal.viewer === 'customer' && deal.canManage && w.verificationStatus !== 'client_confirmed' ? (
              <>
                <Check checked={confirmed} onChange={setConfirmed} disabled={action.busy}>
                  {t('I confirm that these project facts are accurate.', 'أؤكد أن معلومات المشروع هذه صحيحة.')}
                </Check>
                <div><button type="button" className={`${s.button} ${s.primary}`} disabled={!confirmed || action.busy}
                  onClick={() => void confirm()}>{t('Confirm project facts', 'تأكيد معلومات المشروع')}</button></div>
              </>
            ) : null}
          </div>
        )) : (
          <>
            <Empty>{t('This engagement has not been added to the provider’s work history.', 'لم تتم إضافة هذا التعاون إلى سجل أعمال المورد.')}</Empty>
            {deal.viewer === 'provider' && deal.canManage && completed ? (
              open ? (
                <form className={s.form} onSubmit={(e) => { e.preventDefault(); void add(); }}>
                  <fieldset disabled={action.busy} className={s.form} style={{ border: 0, padding: 0, margin: 0, minWidth: 0 }}>
                    <Field label={t('Title', 'العنوان')} value={title} onChange={setTitle} required minLength={3} maxLength={160} />
                    <Field label={t('Description', 'الوصف')} type="textarea" value={description} onChange={setDescription} required minLength={10} maxLength={4000} />
                    <Field label={t('Public summary (optional)', 'الملخص العام (اختياري)')} type="textarea" value={publicSummary}
                      onChange={setPublicSummary} maxLength={2000}
                      hint={t('Do not include confidential buyer information.', 'لا تُدرج معلومات سرية عن المشتري.')} />
                  </fieldset>
                  <div className={s.actions}>
                    <button type="submit" className={`${s.button} ${s.primary}`} disabled={action.busy}>{t('Add to work history', 'إضافة إلى سجل الأعمال')}</button>
                    <button type="button" className={s.button} disabled={action.busy} onClick={() => setOpen(false)}>{t('Cancel', 'إلغاء')}</button>
                  </div>
                </form>
              ) : (
                <div><button type="button" className={s.button} onClick={() => setOpen(true)}>{t('Add to work history', 'إضافة إلى سجل الأعمال')}</button></div>
              )
            ) : null}
          </>
        )}
        <ActionError error={action.error} />
      </div>
    </Section>
  );
}

const ratingKeys = [
  'rating', 'qualityRating', 'communicationRating', 'responsivenessRating',
  'professionalismRating', 'timelinessRating', 'specificationRating'
] as const;

function Reviews({ deal, refresh }: { deal: Deal; refresh: Refresh }) {
  const { t, call } = useEco();
  const action = useEcoAction();
  const [ratings, setRatings] = useState<Record<string, string>>({});
  const [body, setBody] = useState('');
  const [confirmed, setConfirmed] = useState(false);
  const completed = deal.agreements.some((a) => a.status === 'recorded' && a.lifecycle?.completedAt);

  const names: Record<typeof ratingKeys[number], string> = {
    rating: t('Overall rating', 'التقييم العام'),
    qualityRating: t('Quality', 'الجودة'),
    communicationRating: t('Communication', 'التواصل'),
    responsivenessRating: t('Responsiveness', 'سرعة الاستجابة'),
    professionalismRating: t('Professionalism', 'الاحترافية'),
    timelinessRating: t('Timeliness', 'الالتزام بالمواعيد'),
    specificationRating: t('Adherence to specifications', 'الالتزام بالمواصفات')
  };

  async function submit() {
    if (!confirmed) return;
    const result = await action.run(async () => {
      if (ratingKeys.some((key) => !ratings[key])) {
        throw new EcoClientError(t('Complete all ratings.', 'أكمل جميع التقييمات.'));
      }
      return call('createEcoReview', {
        proposalId: deal.proposal.id,
        ...Object.fromEntries(ratingKeys.map((key) => [key, Number(ratings[key])])),
        body: body.trim()
      });
    }, t('Review published.', 'تم نشر التقييم.'));
    if (result.ok) {
      setBody('');
      setConfirmed(false);
      await refresh();
    }
  }

  return (
    <Section title={t('Reviews', 'التقييمات')}>
      <div className={s.stack}>
        {deal.reviews.map((r) => <ReviewItem key={r.id} deal={deal} review={r} refresh={refresh} />)}
        {!deal.reviews.length && completed && deal.viewer === 'customer' && deal.canManage ? (
          <form className={s.form} onSubmit={(e) => { e.preventDefault(); void submit(); }}>
            <fieldset disabled={action.busy} className={s.form} style={{ border: 0, padding: 0, margin: 0, minWidth: 0 }}>
              <div className={s.grid}>
                {ratingKeys.map((key) => (
                  <SelectField key={key} label={names[key]} value={ratings[key] ?? ''} required
                    onChange={(v) => { setRatings((prev) => ({ ...prev, [key]: v })); setConfirmed(false); }}>
                    <option value="">{t('Select a rating', 'اختر التقييم')}</option>
                    {[1, 2, 3, 4, 5].map((n) => <option key={n} value={n}>{n} / 5</option>)}
                  </SelectField>
                ))}
              </div>
              <Field label={t('Your review', 'تقييمك')} type="textarea" value={body}
                onChange={(v) => { setBody(v); setConfirmed(false); }} required minLength={10} maxLength={1000} />
              <Check checked={confirmed} onChange={setConfirmed}>
                {t('I confirm publishing this review.', 'أؤكد نشر هذا التقييم.')}
              </Check>
            </fieldset>
            <ActionError error={action.error} />
            <div><button type="submit" className={`${s.button} ${s.primary}`} disabled={action.busy || !confirmed}>
              {action.busy ? t('Publishing…', 'جارٍ النشر…') : t('Publish review', 'نشر التقييم')}
            </button></div>
          </form>
        ) : null}
        {!deal.reviews.length && !(completed && deal.viewer === 'customer' && deal.canManage) ? (
          <Empty>{t('No review has been submitted yet.', 'لم يتم تقديم تقييم بعد.')}</Empty>
        ) : null}
      </div>
    </Section>
  );
}

function ReviewItem({ deal, review, refresh }: { deal: Deal; review: Deal['reviews'][number]; refresh: Refresh }) {
  const { t, call } = useEco();
  const action = useEcoAction();
  const [mode, setMode] = useState<'respond' | 'report' | 'moderate' | null>(null);
  const [text, setText] = useState('');
  const [decision, setDecision] = useState<'published' | 'hidden' | 'removed'>('published');
  const [reported, setReported] = useState(false);
  const minimum = mode === 'respond' ? 2 : 5;

  function start(next: 'respond' | 'report' | 'moderate') {
    setMode(next);
    setText(next === 'respond' ? review.providerResponse ?? '' : '');
    action.setError(null);
  }

  async function submit() {
    if (!mode) return;
    const result = await action.run(async () => {
      if (text.trim().length < minimum) {
        throw new EcoClientError(t(`Enter at least ${minimum} characters.`, `أدخل ${minimum} أحرف على الأقل.`));
      }
      if (mode === 'respond') return call('respondEcoReview', review.id, text.trim());
      if (mode === 'report') return call('reportEcoReview', review.id, text.trim());
      return call('moderateEcoReview', review.id, decision, text.trim());
    }, mode === 'report' ? t('Review reported.', 'تم الإبلاغ عن التقييم.') : t('Review updated.', 'تم تحديث التقييم.'));
    if (result.ok) {
      if (mode === 'report') setReported(true);
      setMode(null);
      setText('');
      await refresh();
    }
  }

  return (
    <div className={s.stack}>
      <div className={s.rowHead}>
        <strong>{t('Buyer rating', 'تقييم المشتري')}: <bdi dir="ltr">{review.rating}/5</bdi></strong>
        <Status value={review.moderationStatus} />
      </div>
      <p className={s.prewrap} dir="auto">{review.body}</p>
      {review.providerResponse ? (
        <div className={s.quote}>
          <strong>{t('Provider response', 'رد المورد')}</strong>
          <div dir="auto">{review.providerResponse}</div>
        </div>
      ) : null}
      <div className={s.actions}>
        {deal.viewer === 'provider' && deal.canManage ? (
          <button type="button" className={s.button} onClick={() => start('respond')}>
            {review.providerResponse ? t('Edit response', 'تعديل الرد') : t('Respond to review', 'الرد على التقييم')}
          </button>
        ) : null}
        <button type="button" className={s.button} disabled={reported} onClick={() => start('report')}>
          {reported ? t('Reported', 'تم الإبلاغ') : t('Report review', 'الإبلاغ عن التقييم')}
        </button>
        {deal.viewer === 'platform' ? (
          <button type="button" className={s.button} onClick={() => start('moderate')}>{t('Moderate review', 'إدارة التقييم')}</button>
        ) : null}
      </div>
      {mode ? (
        <form className={`${s.editor} ${s.form}`} onSubmit={(e) => { e.preventDefault(); void submit(); }}>
          {mode === 'moderate' ? (
            <SelectField label={t('Decision', 'القرار')} value={decision}
              onChange={(v) => setDecision(v === 'hidden' ? 'hidden' : v === 'removed' ? 'removed' : 'published')}>
              <option value="published">{t('Publish', 'نشر')}</option>
              <option value="hidden">{t('Hide', 'إخفاء')}</option>
              <option value="removed">{t('Remove', 'حذف')}</option>
            </SelectField>
          ) : null}
          <Field
            label={mode === 'respond' ? t('Your response', 'ردك') : mode === 'report' ? t('What is the issue with this review?', 'ما المشكلة في هذا التقييم؟') : t('Moderation reason', 'سبب القرار')}
            type="textarea" value={text} onChange={setText} required minLength={minimum} maxLength={1000} disabled={action.busy} />
          <ActionError error={action.error} />
          <div className={s.actions}>
            <button type="submit" className={`${s.button} ${s.primary}`} disabled={action.busy || text.trim().length < minimum}>
              {t('Submit', 'إرسال')}
            </button>
            <button type="button" className={s.button} disabled={action.busy} onClick={() => setMode(null)}>{t('Cancel', 'إلغاء')}</button>
          </div>
        </form>
      ) : null}
    </div>
  );
}

function AuditTrail({ deal, onSelect }: { deal: Deal; onSelect: (version: number) => void }) {
  const { t, locale } = useEco();
  return (
    <Section title={t('Versions and audit trail', 'الإصدارات وسجل التدقيق')}>
      <div className={s.stack}>
        {deal.versions.length ? (
          <div className={s.tableWrap}>
            <table>
              <thead>
                <tr>
                  <th>{t('Version', 'الإصدار')}</th>
                  <th>{t('Created', 'تاريخ الإنشاء')}</th>
                  <th>{t('Total', 'الإجمالي')}</th>
                  <th>{t('Submission', 'التقديم')}</th>
                  <th>{t('Revision reason', 'سبب التعديل')}</th>
                </tr>
              </thead>
              <tbody>
                {deal.versions.map((v) => (
                  <tr key={v.id}>
                    <td><button type="button" className={s.linkButton} onClick={() => onSelect(v.versionNumber)}>
                      {t('Version', 'الإصدار')} {v.versionNumber}
                    </button></td>
                    <td>{dateTime(v.createdAt, locale)}</td>
                    <td><Money amount={v.detail?.total ?? v.priceAmount} currency={v.currency} /></td>
                    <td>{v.detail ? (v.detail.submittedAt ? dateTime(v.detail.submittedAt, locale) : t('Draft', 'مسودة')) : '—'}</td>
                    <td dir="auto">{str(rec(v.detail?.details).revisionReason) || '—'}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ) : null}
        {deal.audit.length ? (
          <ul className={s.rows}>
            {deal.audit.map((a) => (
              <li className={s.row} key={a.id}>
                <div className={s.rowHead}>
                  <strong>{label(a.action, locale)}</strong>
                  <span className={s.muted}>{dateTime(a.createdAt, locale)}</span>
                </div>
                {a.reason ? <p className={s.prewrap} dir="auto">{a.reason}</p> : null}
                {a.details && Object.keys(rec(a.details)).length ? (
                  <details>
                    <summary>{t('Details', 'التفاصيل')}</summary>
                    <AuditDetails value={a.details} />
                  </details>
                ) : null}
              </li>
            ))}
          </ul>
        ) : null}
        {deal.events.length ? (
          <details>
            <summary>{t('Proposal events', 'أحداث العرض')} ({deal.events.length})</summary>
            <ul className={s.detailList}>
              {deal.events.map((e) => (
                <li key={e.id}>{label(e.eventType, locale)} — <span className={s.muted}>{dateTime(e.createdAt, locale)}</span></li>
              ))}
            </ul>
          </details>
        ) : null}
        {!deal.audit.length && !deal.events.length ? <Empty>{t('No audit entries yet.', 'لا توجد سجلات تدقيق بعد.')}</Empty> : null}
      </div>
    </Section>
  );
}
