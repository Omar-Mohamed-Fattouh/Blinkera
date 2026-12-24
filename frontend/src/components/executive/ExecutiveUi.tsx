import type { ReactNode } from 'react';
import { ArrowUpRightIcon } from '@heroicons/react/24/outline';
import { Link } from '@/i18n/navigation';

export type PillTone = 'emerald' | 'amber' | 'rose' | 'sky' | 'indigo' | 'slate';

const TONE_STYLES: Record<PillTone, { wrap: string; dot: string }> = {
  emerald: {
    wrap: 'bg-emerald-50 text-emerald-800 border-emerald-200/80',
    dot: 'bg-emerald-500'
  },
  amber: {
    wrap: 'bg-amber-50 text-amber-800 border-amber-200/80',
    dot: 'bg-amber-500'
  },
  rose: {
    wrap: 'bg-rose-50 text-rose-800 border-rose-200/80',
    dot: 'bg-rose-500'
  },
  sky: {
    wrap: 'bg-sky-50 text-sky-800 border-sky-200/80',
    dot: 'bg-sky-500'
  },
  indigo: {
    wrap: 'bg-indigo-50 text-indigo-800 border-indigo-200/80',
    dot: 'bg-indigo-500'
  },
  slate: {
    wrap: 'bg-slate-100 text-slate-700 border-slate-200/80',
    dot: 'bg-slate-400'
  }
};

export function toneForStatus(status: string): PillTone {
  const s = status.toLowerCase();
  if (
    s.includes('paid') ||
    s.includes('approved') ||
    s.includes('verified') ||
    s.includes('active') ||
    s.includes('published') ||
    s.includes('resolved') ||
    s.includes('completed') ||
    s.includes('accepted') ||
    s.includes('settled') ||
    s.includes('open')
  ) {
    return 'emerald';
  }
  if (
    s.includes('pending') ||
    s.includes('awaiting') ||
    s.includes('review') ||
    s.includes('draft') ||
    s.includes('in_progress') ||
    s.includes('assigned') ||
    s.includes('high') ||
    s.includes('shortlisted')
  ) {
    return 'amber';
  }
  if (
    s.includes('escalated') ||
    s.includes('urgent') ||
    s.includes('rejected') ||
    s.includes('failed') ||
    s.includes('dispute') ||
    s.includes('suspended') ||
    s.includes('overdue') ||
    s.includes('withdrawn')
  ) {
    return 'rose';
  }
  if (s.includes('new') || s.includes('submitted')) {
    return 'sky';
  }
  return 'slate';
}

export function StatusPill({
  label,
  tone,
  showDot = true
}: {
  label: string;
  tone?: PillTone;
  showDot?: boolean;
}) {
  const resolved = TONE_STYLES[tone ?? toneForStatus(label)];
  return (
    <span
      className={`inline-flex max-w-full items-center gap-1.5 rounded-full border px-2.5 py-0.5 text-[11px] font-semibold tracking-tight leading-tight ${resolved.wrap}`}
    >
      {showDot ? <span className={`h-1.5 w-1.5 shrink-0 rounded-full ${resolved.dot}`} /> : null}
      <span className="truncate">{label}</span>
    </span>
  );
}

export function ExecutiveHero({
  eyebrow,
  title,
  subtitle,
  actions,
  meta,
  variant = 'forest'
}: {
  eyebrow?: string;
  title: string;
  subtitle?: string;
  actions?: ReactNode;
  meta?: ReactNode;
  variant?: 'forest' | 'light';
}) {
  if (variant === 'light') {
    return (
      <section className="rounded-2xl border border-slate-200/80 bg-white px-6 py-5 shadow-[0_1px_2px_rgba(15,23,42,0.03)] mb-6">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div className="min-w-0 max-w-2xl">
            {eyebrow ? (
              <div className="inline-flex items-center gap-1.5 rounded-full bg-[#e8f5ee] px-2.5 py-0.5 text-[11px] font-bold uppercase tracking-wider text-[#18442e] mb-2">
                {eyebrow}
              </div>
            ) : null}
            <h1 className="m-0 text-xl sm:text-2xl font-bold tracking-tight text-slate-900">
              {title}
            </h1>
            {subtitle ? (
              <p className="mt-1.5 mb-0 text-[13.5px] leading-relaxed text-slate-500">
                {subtitle}
              </p>
            ) : null}
            {meta ? <div className="mt-3 flex flex-wrap items-center gap-2">{meta}</div> : null}
          </div>
          {actions ? <div className="flex flex-wrap items-center gap-2 shrink-0">{actions}</div> : null}
        </div>
      </section>
    );
  }

  return (
    <section className="relative overflow-hidden rounded-2xl bg-gradient-to-br from-[#0e2a1c] via-[#18442e] to-[#1e573b] px-6 py-6 text-white shadow-sm mb-6">
      <div
        className="pointer-events-none absolute inset-0 opacity-20"
        style={{
          backgroundImage:
            'radial-gradient(circle at 88% 18%, rgba(167,243,208,0.45), transparent 45%), radial-gradient(circle at 12% 90%, rgba(52,211,153,0.28), transparent 40%)'
        }}
      />
      <div className="relative flex flex-wrap items-start justify-between gap-4">
        <div className="min-w-0 max-w-2xl">
          {eyebrow ? (
            <div className="inline-flex items-center gap-1.5 rounded-full bg-white/12 border border-white/15 px-3 py-0.5 text-[11px] font-semibold uppercase tracking-wider text-emerald-100 mb-2.5">
              <span className="h-1.5 w-1.5 rounded-full bg-emerald-300" />
              <span>{eyebrow}</span>
            </div>
          ) : null}
          <h1 className="m-0 text-xl sm:text-2xl font-bold tracking-tight text-white">
            {title}
          </h1>
          {subtitle ? (
            <p className="mt-1.5 mb-0 text-[13.5px] leading-relaxed text-emerald-100/85">
              {subtitle}
            </p>
          ) : null}
          {meta ? <div className="mt-3.5 flex flex-wrap items-center gap-2">{meta}</div> : null}
        </div>
        {actions ? <div className="flex flex-wrap items-center gap-2 shrink-0">{actions}</div> : null}
      </div>
    </section>
  );
}

export function ExecutiveKpiCard({
  label,
  value,
  hint,
  icon,
  tone = 'emerald',
  href
}: {
  label: string;
  value: string | number;
  hint?: string;
  icon?: ReactNode;
  tone?: PillTone;
  href?: string;
}) {
  const iconTone: Record<PillTone, string> = {
    emerald: 'bg-[#e8f5ee] text-[#18442e]',
    amber: 'bg-amber-50 text-amber-700',
    rose: 'bg-rose-50 text-rose-700',
    sky: 'bg-sky-50 text-sky-700',
    indigo: 'bg-indigo-50 text-indigo-700',
    slate: 'bg-slate-100 text-slate-600'
  };

  const isTextValue = typeof value === 'string' && value.length > 8;
  const inner = (
    <div className="flex h-full min-w-0 flex-col justify-between rounded-2xl border border-slate-200/80 bg-white p-4 sm:p-5 shadow-[0_1px_2px_rgba(15,23,42,0.03)] transition hover:border-slate-300/90">
      <div className="flex items-center justify-between gap-2">
        <span className="text-[11px] font-semibold uppercase tracking-wider text-slate-500 leading-snug">
          {label}
        </span>
        {icon ? (
          <span
            className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-xl ${iconTone[tone]}`}
          >
            {icon}
          </span>
        ) : null}
      </div>
      <div className="mt-3 min-w-0">
        <div
          className={`font-bold tracking-tight text-slate-900 tabular-nums break-words ${
            isTextValue ? 'text-lg sm:text-[19px] leading-snug' : 'text-2xl sm:text-[26px] leading-none'
          }`}
        >
          {value}
        </div>
        {hint ? (
          <p className="mt-1.5 mb-0 text-[12px] text-slate-500 leading-snug">{hint}</p>
        ) : null}
      </div>
    </div>
  );

  if (href) {
    return (
      <Link href={href} className="block no-underline group">
        {inner}
      </Link>
    );
  }
  return inner;
}

export function ExecutiveCard({
  title,
  subtitle,
  badge,
  icon,
  action,
  children,
  flush = false,
  className = ''
}: {
  title?: string;
  subtitle?: string;
  badge?: string | number;
  icon?: ReactNode;
  action?: ReactNode;
  children: ReactNode;
  flush?: boolean;
  className?: string;
}) {
  const hasHeader = Boolean(title || subtitle || icon || action);
  return (
    <section
      className={`rounded-2xl border border-slate-200/80 bg-white shadow-[0_1px_2px_rgba(15,23,42,0.03)] overflow-hidden ${className}`}
    >
      {hasHeader ? (
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-100 px-5 py-4">
          <div className="flex items-center gap-3 min-w-0">
            {icon ? (
              <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-slate-100/90 text-slate-700">
                {icon}
              </span>
            ) : null}
            <div className="min-w-0">
              {title ? (
                <div className="flex items-center gap-2">
                  <h2 className="m-0 text-[15px] font-bold tracking-tight text-slate-900 truncate">
                    {title}
                  </h2>
                  {badge !== undefined ? (
                    <span className="inline-flex h-5 min-w-[22px] items-center justify-center rounded-full bg-slate-100 px-2 text-[11px] font-bold text-slate-600 tabular-nums">
                      {badge}
                    </span>
                  ) : null}
                </div>
              ) : null}
              {subtitle ? (
                <p className="mt-0.5 mb-0 text-[12.5px] text-slate-500">{subtitle}</p>
              ) : null}
            </div>
          </div>
          {action ? <div className="flex items-center gap-2 shrink-0">{action}</div> : null}
        </div>
      ) : null}
      <div className={flush ? '' : 'p-5'}>{children}</div>
    </section>
  );
}

export function ExecutiveNavTile({
  href,
  title,
  description,
  icon,
  stat
}: {
  href: string;
  title: string;
  description: string;
  icon: ReactNode;
  stat?: string | number;
}) {
  return (
    <Link
      href={href}
      className="group flex flex-col justify-between rounded-2xl border border-slate-200/80 bg-white p-4 sm:p-5 no-underline shadow-[0_1px_2px_rgba(15,23,42,0.02)] transition hover:border-[#18442e]/35 hover:shadow-sm"
    >
      <div className="flex items-start justify-between gap-3">
        <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-[#e8f5ee] text-[#18442e] group-hover:bg-[#18442e] group-hover:text-white transition">
          {icon}
        </span>
        <div className="flex items-center gap-1.5">
          {stat !== undefined ? (
            <span className="rounded-full bg-slate-100 px-2.5 py-0.5 text-[11.5px] font-bold text-slate-700 tabular-nums">
              {stat}
            </span>
          ) : null}
          <ArrowUpRightIcon className="h-4 w-4 text-slate-400 group-hover:text-[#18442e] group-hover:translate-x-0.5 group-hover:-translate-y-0.5 transition" />
        </div>
      </div>
      <div className="mt-4">
        <h3 className="m-0 text-[14.5px] font-bold text-slate-900 group-hover:text-[#18442e] transition">
          {title}
        </h3>
        <p className="mt-1 mb-0 text-[12.5px] leading-relaxed text-slate-500">{description}</p>
      </div>
    </Link>
  );
}

export function ExecutiveEmpty({
  icon,
  title,
  description,
  action
}: {
  icon?: ReactNode;
  title: string;
  description?: string;
  action?: ReactNode;
}) {
  return (
    <div className="py-10 px-6 text-center">
      {icon ? (
        <div className="mx-auto mb-3 flex h-11 w-11 items-center justify-center rounded-2xl bg-slate-100 text-slate-400">
          {icon}
        </div>
      ) : null}
      <p className="m-0 text-sm font-semibold text-slate-700">{title}</p>
      {description ? (
        <p className="mt-1 mb-0 mx-auto max-w-md text-[12.5px] text-slate-500">{description}</p>
      ) : null}
      {action ? <div className="mt-4 flex justify-center">{action}</div> : null}
    </div>
  );
}

export interface ExecutiveTabItem {
  id: string;
  label: string;
  href: string;
  icon?: ReactNode;
  badge?: number | string;
  description?: string;
}

export function ExecutiveTabs({
  tabs,
  activeId,
  className = ''
}: {
  tabs: ExecutiveTabItem[];
  activeId: string;
  className?: string;
}) {
  const activeTab = tabs.find((tab) => tab.id === activeId) ?? tabs[0];
  return (
    <div className={`mb-6 ${className}`}>
      <div className="flex flex-wrap items-center gap-1.5 rounded-2xl border border-slate-200/80 bg-slate-50/80 p-1.5">
        {tabs.map((tab) => {
          const isActive = tab.id === activeTab?.id;
          return (
            <Link
              key={tab.id}
              href={tab.href}
              className={`inline-flex items-center gap-2 rounded-xl px-3.5 py-2 text-[13px] font-semibold no-underline transition ${
                isActive
                  ? 'bg-[#18442e] text-white shadow-xs'
                  : 'text-slate-600 hover:bg-white hover:text-slate-900'
              }`}
            >
              {tab.icon ? (
                <span className={`h-4 w-4 shrink-0 ${isActive ? 'text-emerald-200' : 'text-slate-400'}`}>
                  {tab.icon}
                </span>
              ) : null}
              <span>{tab.label}</span>
              {tab.badge !== undefined ? (
                <span
                  className={`inline-flex h-5 min-w-[20px] items-center justify-center rounded-full px-1.5 text-[11px] font-bold tabular-nums ${
                    isActive
                      ? 'bg-white/20 text-white'
                      : 'bg-slate-200/80 text-slate-700'
                  }`}
                >
                  {tab.badge}
                </span>
              ) : null}
            </Link>
          );
        })}
      </div>
      {activeTab?.description ? (
        <p className="mt-2.5 mb-0 px-1 text-xs text-slate-500">
          {activeTab.description}
        </p>
      ) : null}
    </div>
  );
}
