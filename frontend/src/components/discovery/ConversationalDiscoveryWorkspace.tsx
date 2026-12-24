'use client';

import { useState } from 'react';
import {
  ArrowLeftIcon,
  CheckIcon,
  DocumentTextIcon,
  ExclamationTriangleIcon,
  LightBulbIcon,
  PencilIcon,
  SparklesIcon,
  XMarkIcon
} from '@heroicons/react/24/outline';
import type {
  BriefField,
  BriefFieldStatus,
  BriefSectionKey,
  DiscoveryProgressMetrics,
  IndustryProfile,
  LiveBusinessBrief
} from '@blinkera/domain/conversational-discovery';
import type {
  BusinessInsight,
  BusinessInsightSeverity,
  DiscoveryQuestionContext
} from '@blinkera/domain/discovery-intelligence';
import { SubmitButton } from '@/components/SubmitButton';
import { Link } from '@/i18n/navigation';
import { BRIEF_SECTION_FIELDS } from '@/lib/discovery/brief-sections';
import {
  confirmBriefAndCreateProjectAction,
  generateBlueprintAction
} from '@/lib/server/discovery-actions';

export type ClientDiscoveryMessage = {
  id: string;
  role: 'user' | 'assistant' | 'system';
  content: string;
  metadata?: Record<string, unknown>;
  attachmentId?: string | null;
  adapter?: string | null;
  createdAt: string;
};

export type ClientDiscoveryDocument = {
  id: string;
  fileName: string;
  mimeType: string;
  reviewStatus: string;
  extractionAdapter: string;
  extractedText: string;
};

export type ConversationalDiscoveryLabels = {
  consultantTitle: string;
  consultantSubtitle: string;
  youLabel: string;
  consultantLabel: string;
  systemLabel: string;
  composerPlaceholder: string;
  send: string;
  sending: string;
  attachFile: string;
  retry: string;
  aiThinking: string;
  adapterLiveOpenAi: string;
  adapterLiveGemini: string;
  adapterGuided: string;
  completenessLabel: string;
  completenessHint: string;
  readinessLabel: string;
  readinessNotReady: string;
  readinessNeedsConfirmation: string;
  readinessReady: string;
  completedSections: string;
  missingMandatory: string;
  optionalMissing: string;
  needsConfirmationLabel: string;
  contradictionsHeading: string;
  briefHeading: string;
  requirementsHeading: string;
  documentsHeading: string;
  edit: string;
  confirm: string;
  reject: string;
  save: string;
  cancel: string;
  emptyField: string;
  previouslyLabel: string;
  statusConfirmed: string;
  statusSuggested: string;
  statusInferred: string;
  statusMissing: string;
  statusNeedsClarification: string;
  statusOptional: string;
  companyNameLabel: string;
  companyNamePlaceholder: string;
  confirmAndCreateProject: string;
  openLinkedProject: string;
  generateBlueprint: string;
  viewBlueprint: string;
  newSession: string;
  feeNote: string;
  modeConversation: string;
  modeBlueprint: string;
  modeInsights: string;
  toggleRailHide: string;
  toggleRailShow: string;
  whyDoesThisMatter: string;
  affectedDecisions: string;
  mandatoryTag: string;
  optionalTag: string;
  actionExplain: string;
  actionAlternatives: string;
  actionCompare: string;
  actionHelpDecide: string;
  editMessage: string;
  saveAndRegenerate: string;
  keepPrevious: string;
  acceptNew: string;
  showAllFields: string;
  hideEmptyFields: string;
  industrySpecsHeading: string;
  dependenciesLabel: string;
  executionSequential: string;
  executionParallel: string;
  fulfillmentSingleOrMulti: string;
  fulfillmentSingle: string;
  fulfillmentMulti: string;
  historyHeading: string;
  historyEmpty: string;
  provenanceConfirmed: string;
  provenanceSuggested: string;
  provenanceInferred: string;
  provenanceDocument: string;
  provenanceNeedsConfirm: string;
  docReadinessLabel: string;
  criticalReqsReady: string;
  criticalReqsPending: string;
  injectionWarning: string;
  insightsHeading: string;
  insightsSubtitle: string;
  insightsEmpty: string;
  aiRecommendationBadge: string;
  whyItMattersLabel: string;
  evidenceLabel: string;
  recommendedActionLabel: string;
  askConsultantAction: string;
  inspectBlueprintAction: string;
  severityCritical: string;
  severityHigh: string;
  severityMedium: string;
  severityLow: string;
  capturedSummaryHeading: string;
  openFullBlueprint: string;
  openAllInsights: string;
  industryLabels: Record<IndustryProfile, string>;
  sections: Record<BriefSectionKey, string>;
  fields: Record<string, string>;
};

type ReviewTab = 'brief' | 'insights' | 'documents';

const SECTION_FIELDS = BRIEF_SECTION_FIELDS;

function statusBadgeStyle(status: BriefFieldStatus): string {
  switch (status) {
    case 'confirmed':
      return 'bg-[#eff7f2] text-[#154d2e] ring-1 ring-[#cfe7d8]';
    case 'suggested':
    case 'inferred':
      return 'bg-amber-50 text-amber-800 ring-1 ring-amber-200/80';
    case 'needs_clarification':
      return 'bg-rose-50 text-rose-700 ring-1 ring-rose-200/80';
    default:
      return 'bg-slate-100 text-slate-500';
  }
}

function statusText(status: BriefFieldStatus, labels: ConversationalDiscoveryLabels): string {
  switch (status) {
    case 'confirmed':
      return labels.statusConfirmed;
    case 'suggested':
      return labels.statusSuggested;
    case 'inferred':
      return labels.statusInferred;
    case 'needs_clarification':
      return labels.statusNeedsClarification;
    case 'optional':
      return labels.statusOptional;
    default:
      return labels.statusMissing;
  }
}

function severityDot(severity: BusinessInsightSeverity): string {
  switch (severity) {
    case 'critical':
      return 'bg-rose-500';
    case 'high':
      return 'bg-amber-500';
    case 'medium':
      return 'bg-sky-500';
    default:
      return 'bg-slate-400';
  }
}

function severityText(severity: BusinessInsightSeverity, labels: ConversationalDiscoveryLabels): string {
  switch (severity) {
    case 'critical':
      return labels.severityCritical;
    case 'high':
      return labels.severityHigh;
    case 'medium':
      return labels.severityMedium;
    default:
      return labels.severityLow;
  }
}

export function ConversationalDiscoveryWorkspace({
  sessionId,
  locale,
  initialBrief,
  initialMetrics,
  initialInsights,
  initialDocuments,
  hasBlueprint,
  linkedProjectId,
  needsCompanyName,
  labels
}: {
  sessionId: string;
  locale: string;
  initialMessages: ClientDiscoveryMessage[];
  initialBrief: LiveBusinessBrief;
  initialMetrics: DiscoveryProgressMetrics;
  initialInsights: BusinessInsight[];
  initialQuestionContext: DiscoveryQuestionContext;
  initialDocuments: ClientDiscoveryDocument[];
  initialAdapter: string;
  initialFallbackReason: string | null;
  hasBlueprint: boolean;
  linkedProjectId: string | null;
  needsCompanyName: boolean;
  labels: ConversationalDiscoveryLabels;
}) {
  const isAr = locale === 'ar';
  const [tab, setTab] = useState<ReviewTab>('brief');
  const [brief, setBrief] = useState<LiveBusinessBrief>(initialBrief);
  const [metrics, setMetrics] = useState<DiscoveryProgressMetrics>(initialMetrics);
  const [insights, setInsights] = useState<BusinessInsight[]>(initialInsights);
  const [showEmptyFields, setShowEmptyFields] = useState(false);
  const [severityFilter, setSeverityFilter] = useState<'all' | BusinessInsightSeverity>('all');
  const [companyName, setCompanyName] = useState('');

  const [mutatingKey, setMutatingKey] = useState<string | null>(null);
  const [editingKey, setEditingKey] = useState<string | null>(null);
  const [editingValue, setEditingValue] = useState('');
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const unresolvedContradictions = brief.contradictions.filter((c) => !c.resolved);
  const readyToProceed = metrics.projectReadiness.readyToProceed;
  const canCreateProject =
    readyToProceed && (!needsCompanyName || companyName.trim().length >= 2);

  const readinessTone =
    metrics.projectReadiness.status === 'ready_for_review'
      ? { dot: 'bg-emerald-500', pill: 'bg-[#eff7f2] text-[#154d2e] ring-1 ring-[#cfe7d8]', label: labels.readinessReady }
      : metrics.projectReadiness.status === 'needs_confirmation'
        ? { dot: 'bg-amber-500', pill: 'bg-amber-50 text-amber-800 ring-1 ring-amber-200/80', label: labels.readinessNeedsConfirmation }
        : { dot: 'bg-slate-400', pill: 'bg-slate-100 text-slate-600', label: labels.readinessNotReady };

  const filteredInsights =
    severityFilter === 'all'
      ? insights
      : insights.filter((i) => i.severity === severityFilter);

  const activeDynamicCriteria = brief.dynamicAttributes.filter((a) => !a.notApplicable);

  async function mutateBrief(keyTag: string, payload: Record<string, unknown>) {
    setMutatingKey(keyTag);
    setErrorMsg(null);
    try {
      const res = await fetch(`/api/discover/${sessionId}/brief`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload)
      });
      const data = await res.json();
      if (!res.ok || !data.ok) {
        setErrorMsg(data.error || (isAr ? 'تعذر حفظ التعديل.' : 'Could not update brief.'));
        return;
      }
      if (data.brief) setBrief(data.brief);
      if (data.metrics) setMetrics(data.metrics);
      if (Array.isArray(data.insights)) setInsights(data.insights);
      setEditingKey(null);
      setEditingValue('');
    } catch {
      setErrorMsg(isAr ? 'تعذر الاتصال بالخادم.' : 'Network error.');
    } finally {
      setMutatingKey(null);
    }
  }

  return (
    <div className="min-h-screen w-full bg-white text-slate-900">
      {/* Top Clean Navigation & View Bar */}
      <header className="sticky top-0 z-20 border-b border-slate-100 bg-white/95 backdrop-blur">
        <div className="mx-auto flex max-w-[1160px] flex-wrap items-center justify-between gap-3 px-6 py-3.5 lg:px-10">
          <div className="flex min-w-0 items-center gap-3">
            <Link
              href={`/discover/${sessionId}`}
              className="inline-flex shrink-0 items-center gap-1.5 rounded-full border border-slate-200 bg-white px-3 py-1.5 text-xs font-medium text-slate-600 transition hover:border-slate-300 hover:bg-slate-50 hover:text-slate-900"
            >
              <ArrowLeftIcon className="h-3.5 w-3.5 rtl:rotate-180" />
              <span>{isAr ? 'العودة للشات' : 'Back to chat'}</span>
            </Link>

            <div className="min-w-0">
              <div className="flex flex-wrap items-center gap-2">
                <h1 className="m-0 truncate text-[1rem] font-semibold tracking-tight text-slate-900" dir="auto">
                  {brief.title || labels.briefHeading}
                </h1>
                <span className={`inline-flex items-center gap-1.5 rounded-full px-2.5 py-0.5 text-[11px] font-medium ${readinessTone.pill}`}>
                  <span className={`h-1.5 w-1.5 rounded-full ${readinessTone.dot}`} />
                  {readinessTone.label}
                </span>
              </div>
              <p className="m-0 mt-0.5 text-xs text-slate-400">
                {labels.industryLabels[brief.industryProfile] || brief.industryProfile}
              </p>
            </div>
          </div>

          {/* Segmented Tab Switcher */}
          <nav className="inline-flex items-center gap-1 rounded-full border border-slate-200/80 bg-slate-50/70 p-1" aria-label="Brief views">
            <button
              type="button"
              onClick={() => setTab('brief')}
              className={`inline-flex items-center gap-1.5 rounded-full border-0 px-3.5 py-1.5 text-xs font-medium transition ${
                tab === 'brief'
                  ? 'bg-white text-slate-900 shadow-xs'
                  : 'bg-transparent text-slate-500 hover:text-slate-800'
              }`}
            >
              <DocumentTextIcon className="h-3.5 w-3.5" />
              <span>{isAr ? 'ملف المشروع' : 'Project Brief'}</span>
            </button>
            <button
              type="button"
              onClick={() => setTab('insights')}
              className={`inline-flex items-center gap-1.5 rounded-full border-0 px-3.5 py-1.5 text-xs font-medium transition ${
                tab === 'insights'
                  ? 'bg-white text-slate-900 shadow-xs'
                  : 'bg-transparent text-slate-500 hover:text-slate-800'
              }`}
            >
              <LightBulbIcon className="h-3.5 w-3.5" />
              <span>{isAr ? 'الملاحظات' : 'Insights'}</span>
              {insights.length > 0 ? (
                <span className="rounded-full bg-slate-200/80 px-1.5 py-0.5 text-[10px] font-semibold text-slate-700">
                  {insights.length}
                </span>
              ) : null}
            </button>
            <button
              type="button"
              onClick={() => setTab('documents')}
              className={`inline-flex items-center gap-1.5 rounded-full border-0 px-3.5 py-1.5 text-xs font-medium transition ${
                tab === 'documents'
                  ? 'bg-white text-slate-900 shadow-xs'
                  : 'bg-transparent text-slate-500 hover:text-slate-800'
              }`}
            >
              <span>{isAr ? 'المستندات' : 'Documents'}</span>
              <span className="rounded-full bg-slate-200/80 px-1.5 py-0.5 text-[10px] font-semibold text-slate-700">
                {initialDocuments.length}
              </span>
            </button>
          </nav>
        </div>
      </header>

      <main className="mx-auto max-w-[1160px] px-6 py-8 lg:px-10">
        {errorMsg ? (
          <div className="mb-6 flex items-center justify-between rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-700">
            <span>{errorMsg}</span>
            <button
              type="button"
              onClick={() => setErrorMsg(null)}
              className="border-0 bg-transparent p-1 text-rose-500 hover:text-rose-800"
            >
              <XMarkIcon className="h-4 w-4" />
            </button>
          </div>
        ) : null}

        {/* Minimalist Metrics Strip */}
        <section className="mb-8 grid grid-cols-2 gap-6 border-b border-slate-100 pb-6 sm:grid-cols-4">
          <div>
            <p className="m-0 text-[11px] font-medium uppercase tracking-wider text-slate-400">
              {isAr ? 'اكتمال التفاصيل' : 'Coverage'}
            </p>
            <div className="mt-1.5 flex items-baseline gap-2">
              <span className="text-2xl font-semibold tracking-tight text-slate-900">
                {metrics.stageReadiness.coveragePercent}%
              </span>
            </div>
            <div className="mt-2 h-1 w-full overflow-hidden rounded-full bg-slate-100">
              <div
                className="h-full rounded-full bg-[#18442e] transition-all"
                style={{ width: `${Math.min(100, metrics.stageReadiness.coveragePercent)}%` }}
              />
            </div>
          </div>

          <div>
            <p className="m-0 text-[11px] font-medium uppercase tracking-wider text-slate-400">
              {isAr ? 'تأكيد العميل' : 'Confirmed'}
            </p>
            <div className="mt-1.5 flex items-baseline gap-2">
              <span className="text-2xl font-semibold tracking-tight text-slate-900">
                {metrics.stageReadiness.confirmationPercent}%
              </span>
            </div>
            <p className="m-0 mt-1 text-xs text-slate-400">
              {metrics.projectReadiness.needsConfirmation.length === 0
                ? (isAr ? 'كل الحقول مؤكدة' : 'All captured fields confirmed')
                : (isAr
                    ? `${metrics.projectReadiness.needsConfirmation.length} بانتظار تأكيدك`
                    : `${metrics.projectReadiness.needsConfirmation.length} awaiting confirmation`)}
            </p>
          </div>

          <div>
            <p className="m-0 text-[11px] font-medium uppercase tracking-wider text-slate-400">
              {isAr ? 'الأقسام المغطاة' : 'Sections'}
            </p>
            <div className="mt-1.5 flex items-baseline gap-1">
              <span className="text-2xl font-semibold tracking-tight text-slate-900">
                {metrics.projectReadiness.completedSections.length}
              </span>
              <span className="text-sm text-slate-400">/ {SECTION_FIELDS.length}</span>
            </div>
            <p className="m-0 mt-1 text-xs text-slate-400">
              {isAr ? `${activeDynamicCriteria.length} معيار مخصص` : `${activeDynamicCriteria.length} project criteria`}
            </p>
          </div>

          <div>
            <p className="m-0 text-[11px] font-medium uppercase tracking-wider text-slate-400">
              {isAr ? 'النواقص الحرجة' : 'Blockers'}
            </p>
            <div className="mt-1.5 flex items-baseline gap-2">
              <span className={`text-2xl font-semibold tracking-tight ${metrics.stageReadiness.blockingReasons.length > 0 ? 'text-amber-700' : 'text-[#154d2e]'}`}>
                {metrics.stageReadiness.blockingReasons.length}
              </span>
            </div>
            <p className="m-0 mt-1 text-xs text-slate-400">
              {metrics.stageReadiness.blockingReasons.length === 0
                ? (isAr ? 'جاهز لإنشاء المشروع' : 'Clear to proceed')
                : (isAr ? 'تحتاج استكمال أو تأكيد' : 'Need review before launch')}
            </p>
          </div>
        </section>

        {/* Two-Column Editorial Studio Grid */}
        <div className="grid grid-cols-1 items-start gap-10 lg:grid-cols-[minmax(0,1fr)_320px]">
          {/* Primary Content Column */}
          <div className="min-w-0 space-y-8">
            {tab === 'brief' ? (
              <>
                {/* Consultant Takeaway */}
                {brief.consultantState?.consultantAdvice ? (
                  <div className="rounded-2xl border border-[#cfe7d8] bg-[#f7fbf9] px-5 py-4">
                    <div className="flex items-center gap-2 text-xs font-semibold text-[#154d2e]">
                      <SparklesIcon className="h-4 w-4" />
                      <span>{isAr ? 'ملخص نصيحة المستشار' : 'Consultant note'}</span>
                    </div>
                    <p className="m-0 mt-1.5 text-sm leading-relaxed text-slate-700" dir="auto">
                      {brief.consultantState.consultantAdvice}
                    </p>
                  </div>
                ) : null}

                {/* Unresolved Contradictions */}
                {unresolvedContradictions.length > 0 ? (
                  <section className="space-y-3 rounded-2xl border border-amber-200 bg-amber-50/50 p-5">
                    <div className="flex items-center gap-2 text-sm font-semibold text-amber-900">
                      <ExclamationTriangleIcon className="h-4 w-4 text-amber-600" />
                      <span>{labels.contradictionsHeading} ({unresolvedContradictions.length})</span>
                    </div>
                    <div className="space-y-3">
                      {unresolvedContradictions.map((c) => {
                        const busy = mutatingKey === `conflict:${c.id}`;
                        return (
                          <div key={c.id} className="rounded-xl border border-amber-200/70 bg-white p-4">
                            <p className="m-0 text-xs font-semibold text-slate-800">
                              {labels.fields[c.field] || `${c.section}.${c.field}`}
                            </p>
                            <p className="m-0 mt-1 text-xs text-slate-600">
                              <span className="text-slate-400">{labels.previouslyLabel}:</span> {c.previousValue}
                              <span className="mx-2 text-slate-300">→</span>
                              <span className="font-medium text-slate-900">{c.incomingValue}</span>
                            </p>
                            <div className="mt-3 flex flex-wrap gap-2">
                              <button
                                type="button"
                                disabled={busy}
                                onClick={() =>
                                  void mutateBrief(`conflict:${c.id}`, {
                                    action: 'resolve_contradiction',
                                    contradictionId: c.id,
                                    resolution: 'keep_previous'
                                  })
                                }
                                className="rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 transition hover:bg-slate-50"
                              >
                                {labels.keepPrevious}
                              </button>
                              <button
                                type="button"
                                disabled={busy}
                                onClick={() =>
                                  void mutateBrief(`conflict:${c.id}`, {
                                    action: 'resolve_contradiction',
                                    contradictionId: c.id,
                                    resolution: 'accept_incoming'
                                  })
                                }
                                className="rounded-lg border-0 bg-[#18442e] px-3 py-1.5 text-xs font-medium text-white transition hover:bg-[#123523]"
                              >
                                {labels.acceptNew}
                              </button>
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  </section>
                ) : null}

                {/* Project-Specific Dynamic Criteria */}
                {activeDynamicCriteria.length > 0 ? (
                  <section>
                    <div className="mb-3 flex items-center justify-between">
                      <h2 className="m-0 text-sm font-semibold text-slate-900">
                        {isAr ? 'المعايير الخاصة بمشروعك' : 'Project-specific criteria'}
                      </h2>
                      <span className="text-xs text-slate-400">
                        {activeDynamicCriteria.length} {isAr ? 'معيار' : 'items'}
                      </span>
                    </div>
                    <div className="divide-y divide-slate-100 border-y border-slate-100">
                      {activeDynamicCriteria.map((attr) => {
                        const dynTag = `dyn:${attr.key}`;
                        const isEditing = editingKey === dynTag;
                        const busy = mutatingKey === dynTag;
                        return (
                          <div key={attr.key} className="py-3.5">
                            <div className="flex flex-wrap items-start justify-between gap-3">
                              <div className="min-w-0 flex-1">
                                <div className="flex flex-wrap items-center gap-2">
                                  <span className="text-sm font-medium text-slate-800" dir="auto">
                                    {attr.label}
                                  </span>
                                  {attr.importance === 'critical' ? (
                                    <span className="rounded-full bg-rose-50 px-2 py-0.5 text-[10px] font-semibold text-rose-700">
                                      {isAr ? 'أساسي' : 'Critical'}
                                    </span>
                                  ) : null}
                                  <span className={`rounded-full px-2 py-0.5 text-[10px] font-medium ${statusBadgeStyle(attr.status)}`}>
                                    {statusText(attr.status, labels)}
                                  </span>
                                </div>
                                {!isEditing ? (
                                  <p className="m-0 mt-1 text-sm text-slate-600" dir="auto">
                                    {attr.value.trim() || (
                                      <span className="italic text-slate-400">{labels.emptyField}</span>
                                    )}
                                  </p>
                                ) : null}
                              </div>

                              {!isEditing ? (
                                <div className="flex shrink-0 items-center gap-1">
                                  {attr.value.trim() && attr.status !== 'confirmed' ? (
                                    <button
                                      type="button"
                                      disabled={busy}
                                      onClick={() =>
                                        void mutateBrief(dynTag, {
                                          action: 'confirm_dynamic',
                                          attributeKey: attr.key
                                        })
                                      }
                                      className="inline-flex items-center gap-1 rounded-lg border-0 bg-[#eff7f2] px-2.5 py-1 text-xs font-medium text-[#154d2e] transition hover:bg-[#dff0e5]"
                                    >
                                      <CheckIcon className="h-3.5 w-3.5" />
                                      <span>{labels.confirm}</span>
                                    </button>
                                  ) : null}
                                  <button
                                    type="button"
                                    disabled={busy}
                                    onClick={() => {
                                      setEditingKey(dynTag);
                                      setEditingValue(attr.value);
                                    }}
                                    className="inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-white px-2.5 py-1 text-xs font-medium text-slate-600 transition hover:bg-slate-50"
                                  >
                                    <PencilIcon className="h-3 w-3" />
                                    <span>{labels.edit}</span>
                                  </button>
                                </div>
                              ) : null}
                            </div>

                            {isEditing ? (
                              <div className="mt-2.5 space-y-2">
                                <textarea
                                  rows={2}
                                  dir="auto"
                                  value={editingValue}
                                  onChange={(e) => setEditingValue(e.target.value)}
                                  className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-sm text-slate-900 focus:border-[#18442e] focus:outline-none"
                                />
                                <div className="flex items-center gap-2">
                                  <button
                                    type="button"
                                    disabled={busy || !editingValue.trim()}
                                    onClick={() =>
                                      void mutateBrief(dynTag, {
                                        action: 'edit_dynamic',
                                        attributeKey: attr.key,
                                        value: editingValue.trim()
                                      })
                                    }
                                    className="rounded-lg border-0 bg-[#18442e] px-3 py-1.5 text-xs font-medium text-white hover:bg-[#123523] disabled:opacity-50"
                                  >
                                    {labels.save}
                                  </button>
                                  <button
                                    type="button"
                                    onClick={() => setEditingKey(null)}
                                    className="rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs font-medium text-slate-600 hover:bg-slate-50"
                                  >
                                    {labels.cancel}
                                  </button>
                                </div>
                              </div>
                            ) : null}
                          </div>
                        );
                      })}
                    </div>
                  </section>
                ) : null}

                {/* Structured Brief Header + Empty-Field Toggle */}
                <div className="flex items-center justify-between">
                  <h2 className="m-0 text-base font-semibold text-slate-900">{labels.briefHeading}</h2>
                  <button
                    type="button"
                    onClick={() => setShowEmptyFields((v) => !v)}
                    className="rounded-full border border-slate-200 bg-white px-3 py-1 text-xs font-medium text-slate-600 transition hover:bg-slate-50"
                  >
                    {showEmptyFields ? labels.hideEmptyFields : labels.showAllFields}
                  </button>
                </div>

                {/* Brief Sections */}
                <div className="space-y-8">
                  {SECTION_FIELDS.map((sec) => {
                    const group = brief[sec.key] as Record<string, BriefField>;
                    const visibleFields = sec.fields.filter((fKey) => {
                      const f = group[fKey];
                      if (!f) return false;
                      return (
                        showEmptyFields ||
                        f.value.trim().length > 0 ||
                        sec.mandatoryFields.includes(fKey)
                      );
                    });
                    if (visibleFields.length === 0) return null;

                    const filledCount = sec.fields.filter(
                      (fKey) => (group[fKey]?.value ?? '').trim().length > 0
                    ).length;

                    return (
                      <section key={sec.key}>
                        <div className="mb-2 flex items-center justify-between">
                          <h3 className="m-0 text-xs font-semibold uppercase tracking-wider text-slate-400">
                            {labels.sections[sec.key]}
                          </h3>
                          <span className="text-xs text-slate-400">
                            {filledCount}/{sec.fields.length}
                          </span>
                        </div>

                        <div className="divide-y divide-slate-100 border-y border-slate-100">
                          {visibleFields.map((fKey) => {
                            const field = group[fKey];
                            if (!field) return null;
                            const fullKey = `${sec.key}.${fKey}`;
                            const isMandatory = sec.mandatoryFields.includes(fKey);
                            const isEditing = editingKey === fullKey;
                            const busy = mutatingKey === fullKey;
                            const needsConfirm =
                              field.value.trim().length > 0 && field.status !== 'confirmed';

                            return (
                              <div key={fullKey} className="py-3.5">
                                <div className="flex flex-wrap items-start justify-between gap-3">
                                  <div className="min-w-0 flex-1">
                                    <div className="flex flex-wrap items-center gap-2">
                                      <span className="text-xs font-medium text-slate-500">
                                        {labels.fields[fKey] || fKey}
                                      </span>
                                      {isMandatory ? (
                                        <span className="h-1.5 w-1.5 rounded-full bg-[#18442e]" title={labels.mandatoryTag} />
                                      ) : null}
                                      <span className={`rounded-full px-2 py-0.5 text-[10px] font-medium ${statusBadgeStyle(field.status)}`}>
                                        {statusText(field.status, labels)}
                                      </span>
                                    </div>

                                    {!isEditing ? (
                                      <p className="m-0 mt-1 text-sm leading-relaxed text-slate-900" dir="auto">
                                        {field.value.trim() || (
                                          <span className="italic text-slate-400">{labels.emptyField}</span>
                                        )}
                                      </p>
                                    ) : null}
                                  </div>

                                  {!isEditing ? (
                                    <div className="flex shrink-0 items-center gap-1">
                                      {needsConfirm ? (
                                        <button
                                          type="button"
                                          disabled={busy}
                                          onClick={() =>
                                            void mutateBrief(fullKey, {
                                              action: 'confirm',
                                              section: sec.key,
                                              field: fKey
                                            })
                                          }
                                          className="inline-flex items-center gap-1 rounded-lg border-0 bg-[#eff7f2] px-2.5 py-1 text-xs font-medium text-[#154d2e] transition hover:bg-[#dff0e5]"
                                        >
                                          <CheckIcon className="h-3.5 w-3.5" />
                                          <span>{labels.confirm}</span>
                                        </button>
                                      ) : null}
                                      <button
                                        type="button"
                                        disabled={busy}
                                        onClick={() => {
                                          setEditingKey(fullKey);
                                          setEditingValue(field.value);
                                        }}
                                        className="inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-white px-2.5 py-1 text-xs font-medium text-slate-600 transition hover:bg-slate-50"
                                      >
                                        <PencilIcon className="h-3 w-3" />
                                        <span>{labels.edit}</span>
                                      </button>
                                      {needsConfirm ? (
                                        <button
                                          type="button"
                                          disabled={busy}
                                          onClick={() =>
                                            void mutateBrief(fullKey, {
                                              action: 'reject',
                                              section: sec.key,
                                              field: fKey
                                            })
                                          }
                                          title={labels.reject}
                                          aria-label={labels.reject}
                                          className="inline-flex h-7 w-7 items-center justify-center rounded-lg border-0 bg-transparent text-slate-400 transition hover:bg-rose-50 hover:text-rose-600"
                                        >
                                          <XMarkIcon className="h-3.5 w-3.5" />
                                        </button>
                                      ) : null}
                                    </div>
                                  ) : null}
                                </div>

                                {isEditing ? (
                                  <div className="mt-2.5 space-y-2">
                                    <textarea
                                      rows={2}
                                      dir="auto"
                                      value={editingValue}
                                      onChange={(e) => setEditingValue(e.target.value)}
                                      className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-sm text-slate-900 focus:border-[#18442e] focus:outline-none"
                                    />
                                    <div className="flex items-center gap-2">
                                      <button
                                        type="button"
                                        disabled={busy || !editingValue.trim()}
                                        onClick={() =>
                                          void mutateBrief(fullKey, {
                                            action: 'edit',
                                            section: sec.key,
                                            field: fKey,
                                            value: editingValue.trim()
                                          })
                                        }
                                        className="rounded-lg border-0 bg-[#18442e] px-3 py-1.5 text-xs font-medium text-white hover:bg-[#123523] disabled:opacity-50"
                                      >
                                        {labels.save}
                                      </button>
                                      <button
                                        type="button"
                                        onClick={() => setEditingKey(null)}
                                        className="rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs font-medium text-slate-600 hover:bg-slate-50"
                                      >
                                        {labels.cancel}
                                      </button>
                                    </div>
                                  </div>
                                ) : null}
                              </div>
                            );
                          })}
                        </div>
                      </section>
                    );
                  })}
                </div>

                {/* Derived Requirements */}
                {brief.requirements.length > 0 ? (
                  <section>
                    <h3 className="mb-3 text-xs font-semibold uppercase tracking-wider text-slate-400">
                      {labels.requirementsHeading} ({brief.requirements.length})
                    </h3>
                    <div className="divide-y divide-slate-100 border-y border-slate-100">
                      {brief.requirements.map((req, idx) => (
                        <div key={req.id} className="flex items-start gap-3 py-3">
                          <span className="mt-0.5 inline-flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-slate-100 text-[11px] font-semibold text-slate-600">
                            {idx + 1}
                          </span>
                          <div className="min-w-0 flex-1">
                            <p className="m-0 text-sm font-medium text-slate-900" dir="auto">{req.title}</p>
                            {req.description ? (
                              <p className="m-0 mt-0.5 text-xs text-slate-500" dir="auto">{req.description}</p>
                            ) : null}
                          </div>
                        </div>
                      ))}
                    </div>
                  </section>
                ) : null}
              </>
            ) : null}

            {/* Insights Tab */}
            {tab === 'insights' ? (
              <section className="space-y-5">
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div>
                    <h2 className="m-0 text-base font-semibold text-slate-900">{labels.insightsHeading}</h2>
                    <p className="m-0 mt-0.5 text-xs text-slate-500">{labels.insightsSubtitle}</p>
                  </div>
                  <div className="flex flex-wrap items-center gap-1.5">
                    {(['all', 'critical', 'high', 'medium', 'low'] as const).map((sev) => (
                      <button
                        key={sev}
                        type="button"
                        onClick={() => setSeverityFilter(sev)}
                        className={`rounded-full border px-3 py-1 text-xs font-medium transition ${
                          severityFilter === sev
                            ? 'border-[#18442e] bg-[#18442e] text-white'
                            : 'border-slate-200 bg-white text-slate-600 hover:bg-slate-50'
                        }`}
                      >
                        {sev === 'all' ? (isAr ? 'الكل' : 'All') : severityText(sev, labels)}
                      </button>
                    ))}
                  </div>
                </div>

                {filteredInsights.length === 0 ? (
                  <p className="rounded-2xl border border-slate-100 py-10 text-center text-sm text-slate-400">
                    {labels.insightsEmpty}
                  </p>
                ) : (
                  <div className="space-y-3">
                    {filteredInsights.map((ins) => (
                      <article
                        key={ins.id}
                        className="rounded-2xl border border-slate-200/80 bg-white p-5 transition hover:border-slate-300"
                      >
                        <div className="flex items-center gap-2">
                          <span className={`h-2 w-2 rounded-full ${severityDot(ins.severity)}`} />
                          <span className="text-[11px] font-semibold uppercase tracking-wider text-slate-500">
                            {severityText(ins.severity, labels)}
                          </span>
                        </div>
                        <h3 className="m-0 mt-1.5 text-sm font-semibold text-slate-900" dir="auto">
                          {ins.title}
                        </h3>
                        <p className="m-0 mt-1 text-sm leading-relaxed text-slate-600" dir="auto">
                          {ins.explanation}
                        </p>
                        {ins.recommendedAction ? (
                          <div className="mt-3 rounded-xl bg-slate-50 px-3.5 py-2.5 text-xs text-slate-700" dir="auto">
                            <span className="font-semibold text-slate-900">{labels.recommendedActionLabel}: </span>
                            {ins.recommendedAction}
                          </div>
                        ) : null}
                      </article>
                    ))}
                  </div>
                )}
              </section>
            ) : null}

            {/* Documents Tab */}
            {tab === 'documents' ? (
              <section className="space-y-4">
                <h2 className="m-0 text-base font-semibold text-slate-900">{labels.documentsHeading}</h2>
                {initialDocuments.length === 0 ? (
                  <div className="rounded-2xl border border-dashed border-slate-200 py-12 text-center">
                    <p className="m-0 text-sm text-slate-500">
                      {isAr ? 'مفيش مستندات مرفوعة في الجلسة دي لسه.' : 'No documents attached to this session yet.'}
                    </p>
                    <Link
                      href={`/discover/${sessionId}`}
                      className="mt-3 inline-flex items-center rounded-full border border-slate-200 px-4 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50"
                    >
                      {isAr ? 'ارفع ملف من الشات' : 'Attach files in chat'}
                    </Link>
                  </div>
                ) : (
                  <div className="space-y-3">
                    {initialDocuments.map((doc) => (
                      <div key={doc.id} className="rounded-2xl border border-slate-200/80 bg-white p-4">
                        <div className="flex items-center justify-between gap-2">
                          <div className="flex min-w-0 items-center gap-2">
                            <DocumentTextIcon className="h-4 w-4 shrink-0 text-slate-400" />
                            <span className="truncate text-sm font-medium text-slate-900">{doc.fileName}</span>
                          </div>
                          <span className="rounded-full bg-slate-100 px-2.5 py-0.5 text-[11px] font-medium text-slate-600">
                            {doc.reviewStatus}
                          </span>
                        </div>
                        {doc.extractedText ? (
                          <p className="m-0 mt-2 line-clamp-4 whitespace-pre-wrap text-xs leading-relaxed text-slate-500" dir="auto">
                            {doc.extractedText}
                          </p>
                        ) : null}
                      </div>
                    ))}
                  </div>
                )}
              </section>
            ) : null}
          </div>

          {/* Sticky Right Action & Summary Column */}
          <aside className="space-y-5 lg:sticky lg:top-24">
            <div className="rounded-2xl border border-slate-200/90 bg-white p-5 shadow-[0_2px_12px_rgba(15,23,42,0.04)]">
              <h2 className="m-0 text-sm font-semibold text-slate-900">
                {isAr ? 'الخطوة التالية' : 'Launch your project'}
              </h2>

              {metrics.stageReadiness.blockingReasons.length > 0 ? (
                <div className="mt-3 rounded-xl bg-amber-50/70 p-3 text-xs text-amber-900">
                  <p className="m-0 font-semibold">
                    {isAr ? 'مطلوب قبل إنشاء المشروع:' : 'Needed before creating project:'}
                  </p>
                  <ul className="m-0 mt-1.5 list-disc space-y-1 ps-4">
                    {metrics.stageReadiness.blockingReasons.slice(0, 4).map((reason) => (
                      <li key={reason}>{reason}</li>
                    ))}
                  </ul>
                </div>
              ) : (
                <p className="m-0 mt-2 text-xs leading-relaxed text-slate-500">
                  {isAr
                    ? 'كل المتطلبات الأساسية مكتملة. راجع التفاصيل على اليمين وبعدين أنشئ المشروع أو ولّد الـ Blueprint.'
                    : 'Core requirements are covered. Confirm any remaining details and launch your project or generate a Blueprint.'}
                </p>
              )}

              <div className="mt-4 space-y-2.5">
                {linkedProjectId ? (
                  <Link
                    href={`/projects/${linkedProjectId}`}
                    className="flex w-full items-center justify-center rounded-xl bg-[#18442e] px-4 py-2.5 text-sm font-semibold text-white transition hover:bg-[#123523]"
                  >
                    {labels.openLinkedProject}
                  </Link>
                ) : (
                  <form action={confirmBriefAndCreateProjectAction} className="space-y-3">
                    <input type="hidden" name="sessionId" value={sessionId} />
                    {needsCompanyName ? (
                      <label className="block space-y-1">
                        <span className="text-xs font-medium text-slate-700">{labels.companyNameLabel}</span>
                        <input
                          type="text"
                          name="companyName"
                          value={companyName}
                          onChange={(e) => setCompanyName(e.target.value)}
                          placeholder={labels.companyNamePlaceholder}
                          required
                          minLength={2}
                          className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-sm text-slate-900 focus:border-[#18442e] focus:outline-none"
                        />
                      </label>
                    ) : null}

                    <SubmitButton
                      className="flex w-full items-center justify-center rounded-xl border-0 bg-[#18442e] px-4 py-2.5 text-sm font-semibold text-white transition hover:bg-[#123523] disabled:cursor-not-allowed disabled:bg-slate-200 disabled:text-slate-400"
                      disabled={!canCreateProject}
                    >
                      {labels.confirmAndCreateProject}
                    </SubmitButton>
                  </form>
                )}

                {hasBlueprint ? (
                  <Link
                    href={`/discover/${sessionId}/blueprint`}
                    className="flex w-full items-center justify-center rounded-xl border border-slate-200 bg-white px-4 py-2 text-xs font-semibold text-slate-700 transition hover:bg-slate-50"
                  >
                    {labels.viewBlueprint}
                  </Link>
                ) : (
                  <form action={generateBlueprintAction}>
                    <input type="hidden" name="sessionId" value={sessionId} />
                    <SubmitButton className="flex w-full items-center justify-center rounded-xl border border-slate-200 bg-white px-4 py-2 text-xs font-semibold text-slate-700 transition hover:bg-slate-50">
                      {labels.generateBlueprint}
                    </SubmitButton>
                  </form>
                )}

                <Link
                  href={`/discover/${sessionId}`}
                  className="flex w-full items-center justify-center rounded-xl px-4 py-1.5 text-xs font-medium text-slate-500 transition hover:text-slate-900"
                >
                  {isAr ? 'استكمال النقاش مع المستشار' : 'Continue refining in chat'}
                </Link>
              </div>

              {labels.feeNote ? (
                <p className="m-0 mt-4 border-t border-slate-100 pt-3 text-[11px] leading-relaxed text-slate-400">
                  {labels.feeNote}
                </p>
              ) : null}
            </div>

            {/* Compact Insights Preview when on Brief tab */}
            {tab === 'brief' && insights.length > 0 ? (
              <div className="rounded-2xl border border-slate-200/80 bg-white p-5">
                <div className="flex items-center justify-between">
                  <h3 className="m-0 text-xs font-semibold uppercase tracking-wider text-slate-400">
                    {labels.insightsHeading}
                  </h3>
                  <button
                    type="button"
                    onClick={() => setTab('insights')}
                    className="border-0 bg-transparent p-0 text-xs font-medium text-[#154d2e] hover:underline"
                  >
                    {isAr ? `الكل (${insights.length})` : `View all (${insights.length})`}
                  </button>
                </div>
                <div className="mt-3 space-y-3">
                  {insights.slice(0, 3).map((ins) => (
                    <div key={ins.id} className="flex items-start gap-2.5">
                      <span className={`mt-1.5 h-2 w-2 shrink-0 rounded-full ${severityDot(ins.severity)}`} />
                      <div className="min-w-0">
                        <p className="m-0 text-xs font-medium text-slate-800" dir="auto">{ins.title}</p>
                        <p className="m-0 mt-0.5 line-clamp-2 text-[11px] text-slate-500" dir="auto">
                          {ins.explanation}
                        </p>
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            ) : null}
          </aside>
        </div>
      </main>
    </div>
  );
}
