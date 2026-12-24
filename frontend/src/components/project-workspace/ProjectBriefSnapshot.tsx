import type { BriefSectionKey, LiveBusinessBrief } from '@blinkera/domain/conversational-discovery';
import { BRIEF_SECTION_FIELDS } from '@/lib/discovery/brief-sections';

export type ProjectBriefSnapshotLabels = {
  title: string;
  readOnlyNote: string;
  emptyField: string;
  filledCount: string;
  sections: Record<BriefSectionKey, string>;
  fields: Record<string, string>;
};

/**
 * Read-only snapshot of the discovery brief captured in the linked chat session.
 * After project creation, requirements are the editable source (edited on the Requirements tab).
 * This block only mirrors the brief so nothing from the discovery review is lost.
 */
export function ProjectBriefSnapshot({
  brief,
  labels
}: {
  brief: LiveBusinessBrief;
  labels: ProjectBriefSnapshotLabels;
}) {
  return (
    <details className="group rounded-2xl border border-slate-200/80 bg-white">
      <summary className="flex cursor-pointer list-none items-center justify-between gap-3 px-5 py-4">
        <span className="text-sm font-semibold text-slate-900">{labels.title}</span>
        <span className="text-xs text-slate-400">{labels.readOnlyNote}</span>
      </summary>

      <div className="space-y-7 border-t border-slate-100 px-5 py-5">
        {BRIEF_SECTION_FIELDS.map((sec) => {
          const group = brief[sec.key] as Record<string, { value: string } | undefined>;
          const filled = sec.fields.filter((fKey) => (group[fKey]?.value ?? '').trim().length > 0).length;

          return (
            <section key={sec.key}>
              <div className="mb-2 flex items-center justify-between">
                <h3 className="m-0 text-xs font-semibold uppercase tracking-wider text-slate-400">
                  {labels.sections[sec.key]}
                </h3>
                <span className="text-xs text-slate-400">
                  {labels.filledCount.replace('{filled}', String(filled)).replace('{total}', String(sec.fields.length))}
                </span>
              </div>

              <dl className="divide-y divide-slate-100 border-y border-slate-100">
                {sec.fields.map((fKey) => {
                  const value = (group[fKey]?.value ?? '').trim();
                  return (
                    <div key={`${sec.key}.${fKey}`} className="grid gap-1 py-3 sm:grid-cols-[180px_minmax(0,1fr)]">
                      <dt className="text-xs font-medium text-slate-500">{labels.fields[fKey] || fKey}</dt>
                      <dd className="m-0 text-sm leading-relaxed text-slate-900" dir="auto">
                        {value || <span className="italic text-slate-400">{labels.emptyField}</span>}
                      </dd>
                    </div>
                  );
                })}
              </dl>
            </section>
          );
        })}
      </div>
    </details>
  );
}
