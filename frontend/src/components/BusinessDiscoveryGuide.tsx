'use client';

import { useEffect, useMemo, useState, useSyncExternalStore } from 'react';
import { useTranslations } from 'next-intl';
import { Link } from '@/i18n/navigation';
import {
  composeDiscoveryBrief,
  EMPTY_DISCOVERY_PROFILE,
  getDiscoveryStoreSnapshot,
  writeDiscoveryProfile,
  type DiscoveryProfile
} from '@/lib/discovery-profile';

function subscribeDiscoveryStore(onStoreChange: () => void) {
  if (typeof window === 'undefined') {
    return () => undefined;
  }
  window.addEventListener('storage', onStoreChange);
  window.addEventListener('blinkera-discovery-profile', onStoreChange);
  return () => {
    window.removeEventListener('storage', onStoreChange);
    window.removeEventListener('blinkera-discovery-profile', onStoreChange);
  };
}

function getServerDiscoverySnapshot(): DiscoveryProfile {
  return EMPTY_DISCOVERY_PROFILE;
}

const CAPITAL_OPTIONS = [
  'capital_lt_50k',
  'capital_50_100',
  'capital_100_250',
  'capital_250_500',
  'capital_500_1m',
  'capital_gt_1m',
  'capital_undecided'
] as const;

const INTEREST_OPTIONS = [
  'interest_manufacturing',
  'interest_trading',
  'interest_ecommerce',
  'interest_food',
  'interest_fashion',
  'interest_agriculture',
  'interest_tech',
  'interest_import_export',
  'interest_construction',
  'interest_services',
  'interest_unsure'
] as const;

const TIME_OPTIONS = ['time_full', 'time_part', 'time_invest_hire', 'time_undecided'] as const;
const RISK_OPTIONS = ['risk_low', 'risk_moderate', 'risk_high', 'risk_unsure'] as const;
const GOAL_OPTIONS = [
  'goal_income',
  'goal_fulltime',
  'goal_brand',
  'goal_manufacturing',
  'goal_scalable',
  'goal_invest',
  'goal_family'
] as const;

type StepId =
  | 'welcome'
  | 'capital'
  | 'location'
  | 'interests'
  | 'experience'
  | 'time'
  | 'risk'
  | 'goal'
  | 'summary'
  | 'next';

const STEPS: StepId[] = [
  'welcome',
  'capital',
  'location',
  'interests',
  'experience',
  'time',
  'risk',
  'goal',
  'summary',
  'next'
];

export function BusinessDiscoveryGuide({ signedIn }: { signedIn: boolean }) {
  const t = useTranslations('Discovery');
  const [stepIndex, setStepIndex] = useState(0);
  const storedProfile = useSyncExternalStore(
    subscribeDiscoveryStore,
    getDiscoveryStoreSnapshot,
    getServerDiscoverySnapshot
  );
  const [profileOverride, setProfileOverride] = useState<DiscoveryProfile | null>(null);
  const profile = profileOverride ?? storedProfile;

  const setProfile = (
    update: DiscoveryProfile | ((current: DiscoveryProfile) => DiscoveryProfile)
  ) => {
    setProfileOverride((current) => {
      const base = current ?? storedProfile;
      return typeof update === 'function' ? update(base) : update;
    });
  };

  useEffect(() => {
    if (!profileOverride) {
      return;
    }
    writeDiscoveryProfile(profileOverride);
  }, [profileOverride]);

  const step = STEPS[stepIndex] ?? 'welcome';
  const optionLabels = useMemo(() => {
    const keys = [
      ...CAPITAL_OPTIONS,
      ...INTEREST_OPTIONS,
      ...TIME_OPTIONS,
      ...RISK_OPTIONS,
      ...GOAL_OPTIONS
    ];
    const labels: Record<string, string> = { summaryEmpty: t('summaryEmpty') };
    for (const key of keys) {
      labels[key] = t(`options.${key}`);
    }
    return labels;
  }, [t]);

  function goNext() {
    setStepIndex((value) => Math.min(value + 1, STEPS.length - 1));
  }

  function goBack() {
    setStepIndex((value) => Math.max(value - 1, 0));
  }

  function selectSingle(field: keyof DiscoveryProfile, value: string) {
    setProfile((current) => ({ ...current, [field]: value }));
  }

  function toggleInterest(value: string) {
    setProfile((current) => {
      const exists = current.interests.includes(value);
      return {
        ...current,
        interests: exists
          ? current.interests.filter((item) => item !== value)
          : [...current.interests, value]
      };
    });
  }

  const nextHref = signedIn ? '/organizations/new?kind=customer' : '/join?intent=customer';
  const projectHref = signedIn ? '/projects/new' : '/join?intent=customer';

  return (
    <div className="discovery-shell">
      <p className="discovery-progress">{t('progress', { current: stepIndex + 1, total: STEPS.length })}</p>

      {step === 'welcome' ? (
        <section className="discovery-card">
          <h2>{t('welcomeTitle')}</h2>
          <p>{t('welcomeBody')}</p>
          <button type="button" className="primary" onClick={goNext}>
            {t('welcomeCta')}
          </button>
        </section>
      ) : null}

      {step === 'capital' ? (
        <section className="discovery-card">
          <h2>{t('capitalTitle')}</h2>
          <p className="discovery-hint">{t('capitalHint')}</p>
          <div className="discovery-choices">
            {CAPITAL_OPTIONS.map((option) => (
              <button
                key={option}
                type="button"
                className={`discovery-choice${profile.capital === option ? ' is-active' : ''}`}
                onClick={() => {
                  selectSingle('capital', option);
                  if (option !== 'capital_undecided') {
                    setProfile((current) => ({ ...current, capitalCustom: '' }));
                  }
                }}
              >
                {t(`options.${option}`)}
              </button>
            ))}
          </div>
          <label className="field">
            <span>{t('capitalCustom')}</span>
            <input
              value={profile.capitalCustom ?? ''}
              onChange={(event) =>
                setProfile((current) => ({
                  ...current,
                  capitalCustom: event.target.value,
                  capital: event.target.value.trim() ? 'custom' : current.capital
                }))
              }
              placeholder={t('capitalCustomPlaceholder')}
              inputMode="numeric"
            />
          </label>
        </section>
      ) : null}

      {step === 'location' ? (
        <section className="discovery-card">
          <h2>{t('locationTitle')}</h2>
          <label className="field">
            <span>{t('locationCountry')}</span>
            <input
              value={profile.country ?? ''}
              onChange={(event) => setProfile((current) => ({ ...current, country: event.target.value }))}
              placeholder={t('locationCountryPlaceholder')}
            />
          </label>
          <label className="field">
            <span>{t('locationCity')}</span>
            <input
              value={profile.city ?? ''}
              onChange={(event) => setProfile((current) => ({ ...current, city: event.target.value }))}
              placeholder={t('locationCityPlaceholder')}
            />
          </label>
        </section>
      ) : null}

      {step === 'interests' ? (
        <section className="discovery-card">
          <h2>{t('interestsTitle')}</h2>
          <p className="discovery-hint">{t('interestsHint')}</p>
          <div className="discovery-choices">
            {INTEREST_OPTIONS.map((option) => (
              <button
                key={option}
                type="button"
                className={`discovery-choice${profile.interests.includes(option) ? ' is-active' : ''}`}
                onClick={() => toggleInterest(option)}
              >
                {t(`options.${option}`)}
              </button>
            ))}
          </div>
        </section>
      ) : null}

      {step === 'experience' ? (
        <section className="discovery-card">
          <h2>{t('experienceTitle')}</h2>
          <p className="discovery-hint">{t('experienceHint')}</p>
          <label className="field">
            <span className="sr-only">{t('experienceTitle')}</span>
            <textarea
              rows={5}
              value={profile.experience ?? ''}
              onChange={(event) => setProfile((current) => ({ ...current, experience: event.target.value }))}
              placeholder={t('experiencePlaceholder')}
            />
          </label>
        </section>
      ) : null}

      {step === 'time' ? (
        <section className="discovery-card">
          <h2>{t('timeTitle')}</h2>
          <div className="discovery-choices">
            {TIME_OPTIONS.map((option) => (
              <button
                key={option}
                type="button"
                className={`discovery-choice${profile.time === option ? ' is-active' : ''}`}
                onClick={() => selectSingle('time', option)}
              >
                {t(`options.${option}`)}
              </button>
            ))}
          </div>
        </section>
      ) : null}

      {step === 'risk' ? (
        <section className="discovery-card">
          <h2>{t('riskTitle')}</h2>
          <div className="discovery-choices">
            {RISK_OPTIONS.map((option) => (
              <button
                key={option}
                type="button"
                className={`discovery-choice${profile.risk === option ? ' is-active' : ''}`}
                onClick={() => selectSingle('risk', option)}
              >
                {t(`options.${option}`)}
              </button>
            ))}
          </div>
        </section>
      ) : null}

      {step === 'goal' ? (
        <section className="discovery-card">
          <h2>{t('goalTitle')}</h2>
          <div className="discovery-choices">
            {GOAL_OPTIONS.map((option) => (
              <button
                key={option}
                type="button"
                className={`discovery-choice${profile.goal === option ? ' is-active' : ''}`}
                onClick={() => selectSingle('goal', option)}
              >
                {t(`options.${option}`)}
              </button>
            ))}
          </div>
        </section>
      ) : null}

      {step === 'summary' ? (
        <section className="discovery-card">
          <h2>{t('summaryTitle')}</h2>
          <p className="discovery-hint">{t('summaryHint')}</p>
          <dl className="discovery-summary">
            <div>
              <dt>{t('summaryCapital')}</dt>
              <dd>
                {profile.capitalCustom?.trim() ||
                  (profile.capital ? optionLabels[profile.capital] : t('summaryEmpty'))}
              </dd>
            </div>
            <div>
              <dt>{t('summaryLocation')}</dt>
              <dd>{[profile.country, profile.city].filter(Boolean).join(' / ') || t('summaryEmpty')}</dd>
            </div>
            <div>
              <dt>{t('summaryInterests')}</dt>
              <dd>
                {profile.interests.length
                  ? profile.interests.map((item) => optionLabels[item] ?? item).join(', ')
                  : t('summaryEmpty')}
              </dd>
            </div>
            <div>
              <dt>{t('summaryExperience')}</dt>
              <dd>{profile.experience?.trim() || t('summaryEmpty')}</dd>
            </div>
            <div>
              <dt>{t('summaryTime')}</dt>
              <dd>{profile.time ? optionLabels[profile.time] : t('summaryEmpty')}</dd>
            </div>
            <div>
              <dt>{t('summaryRisk')}</dt>
              <dd>{profile.risk ? optionLabels[profile.risk] : t('summaryEmpty')}</dd>
            </div>
            <div>
              <dt>{t('summaryGoal')}</dt>
              <dd>{profile.goal ? optionLabels[profile.goal] : t('summaryEmpty')}</dd>
            </div>
          </dl>
          <pre className="discovery-brief">{composeDiscoveryBrief(profile, optionLabels)}</pre>
        </section>
      ) : null}

      {step === 'next' ? (
        <section className="discovery-card">
          <h2>{t('nextTitle')}</h2>
          <p>{signedIn ? t('nextSignedIn') : t('nextBody')}</p>
          <p className="discovery-hint">{t('saveLocalNotice')}</p>
          <div className="discovery-actions">
            <Link className="button primary" href={nextHref}>
              {t('createCompanyCta')}
            </Link>
            <Link className="button ghost" href={projectHref}>
              {t('describeNeedCta')}
            </Link>
          </div>
        </section>
      ) : null}

      {step !== 'welcome' && step !== 'next' ? (
        <div className="discovery-actions">
          <button type="button" className="ghost" onClick={goBack}>
            {t('back')}
          </button>
          <button type="button" className="ghost" onClick={goNext}>
            {t('skipUnknown')}
          </button>
          <button type="button" className="primary" onClick={goNext}>
            {t('continue')}
          </button>
        </div>
      ) : null}

      {step === 'next' ? (
        <div className="discovery-actions">
          <button type="button" className="ghost" onClick={goBack}>
            {t('back')}
          </button>
        </div>
      ) : null}
    </div>
  );
}
