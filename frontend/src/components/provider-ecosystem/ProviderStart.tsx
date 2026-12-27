'use client';

import { useId, useState } from 'react';
import {
  EcoClientError, Empty, LoadState, Section, Status, formatDate, styles as s,
  useEco, useEcoAction, useEcoData
} from './common';
import p from './profile.module.css';

type Account = {
  userId: string;
  activeOrganizationId: string | null;
  organizations: Array<{ id: string; name: string; slug: string; kind: string; role: string }>;
  invitations: Array<{
    id: string; email: string; role: string | null; organizationId: string;
    organizationName: string; expiresAt: string;
  }>;
};

export function ProviderStart({ invitationId }: { invitationId?: string }) {
  const { t, locale, custom, href } = useEco();
  const account = useEcoData(() => custom<Account>('account'));
  const action = useEcoAction();
  const [kind, setKind] = useState<'individual' | 'organization'>('individual');
  const [name, setName] = useState('');
  const [manualInvitation, setManualInvitation] = useState(invitationId ?? '');
  const id = useId();

  const openWorkspace = (path = '/provider/workspace/onboarding') => {
    window.location.assign(href(path));
  };

  const accept = async (value: string) => {
    await action.run(async () => {
      let invitation = value.trim();
      if (!invitation) throw new EcoClientError(t('Enter an invitation link or reference.', 'أدخل رابط الدعوة أو رقمها المرجعي.'));
      if (invitation.includes('/')) {
        try {
          const url = new URL(invitation, window.location.origin);
          const query = url.searchParams.get('invitation') ?? url.searchParams.get('invitationId');
          const segments = url.pathname.split('/').filter(Boolean);
          const position = segments.indexOf('invitations');
          invitation = query || (position >= 0 ? decodeURIComponent(segments[position + 1] ?? '') : '');
        } catch {
          invitation = '';
        }
      }
      if (!invitation || invitation.length > 128) {
        throw new EcoClientError(t('Enter a valid invitation link or reference.', 'أدخل رابط دعوة أو رقمًا مرجعيًا صحيحًا.'));
      }
      await custom('acceptInvitation', invitation);
      const finance = account.data?.invitations.find((item) => item.id === invitation)?.role === 'finance';
      openWorkspace(finance ? '/provider/workspace/billing' : '/provider/workspace/overview');
    }, t('Invitation accepted.', 'تم قبول الدعوة.'));
  };

  const providers = account.data?.organizations.filter((org) => org.kind === 'provider') ?? [];

  return (
    <div className={s.stack}>
      <LoadState loading={account.loading} error={account.error} retry={account.reload} />
      {action.error ? <div className={s.error} role="alert">{action.error}</div> : null}

      {account.data?.invitations.length ? (
        <Section title={t('Invitations to join a provider', 'دعوات الانضمام إلى مورد')}
          description={t('Accept an invitation sent to your verified email address.', 'اقبل دعوة أُرسلت إلى بريدك الإلكتروني الموثّق.')}>
          <ul className={s.rows}>
            {account.data.invitations.map((invitation) => (
              <li className={s.row} key={invitation.id}>
                <div className={s.rowHead} style={{ marginBottom: 0 }}>
                  <div className={p.stackSmall}>
                    <h3 dir="auto">{invitation.organizationName}</h3>
                    <div className={s.meta}>
                      <Status value={invitation.role ?? 'member'} />
                      <span>{t('Expires', 'تنتهي في')} {formatDate(invitation.expiresAt, locale)}</span>
                    </div>
                  </div>
                  <button type="button" className={`${s.button} ${s.primary}`} disabled={action.busy}
                    onClick={() => void accept(invitation.id)}>{t('Accept invitation', 'قبول الدعوة')}</button>
                </div>
              </li>
            ))}
          </ul>
        </Section>
      ) : null}

      <Section title={t('Register as a provider', 'التسجيل كمورد')}
        description={t('Create a profile, then complete the guided setup. You decide when to publish it.', 'أنشئ ملفًا ثم أكمل الإعداد الموجّه. أنت تقرر متى تنشره.')}>
        <form className={s.form} onSubmit={(event) => {
          event.preventDefault();
          void action.run(async () => {
            const trimmed = name.trim();
            if (trimmed.length < 2 || trimmed.length > 120) {
              throw new EcoClientError(t('Enter a name between 2 and 120 characters.', 'أدخل اسمًا يتكون من 2 إلى 120 حرفًا.'));
            }
            await custom('createProvider', { name: trimmed, entityKind: kind });
            openWorkspace();
          }, t('Provider account created.', 'تم إنشاء حساب المورد.'));
        }}>
          <fieldset className={p.fieldset} disabled={action.busy}>
            <legend className={p.legend}>{t('How do you provide your products or services?', 'كيف تقدم منتجاتك أو خدماتك؟')}</legend>
            <div className={p.choiceList}>
              <label className={`${p.choice} ${kind === 'individual' ? p.choiceSelected : ''}`}>
                <input type="radio" name={`${id}-kind`} value="individual" checked={kind === 'individual'} onChange={() => setKind('individual')} />
                <span className={p.stackSmall}>
                  <strong>{t('Individual professional', 'محترف فردي')}</strong>
                  <span className={s.muted}>{t('Work independently as a consultant, freelancer, or specialist. No company registration is required.', 'اعمل بشكل مستقل كمستشار أو مستقل أو متخصص. لا يلزم تسجيل شركة.')}</span>
                </span>
              </label>
              <label className={`${p.choice} ${kind === 'organization' ? p.choiceSelected : ''}`}>
                <input type="radio" name={`${id}-kind`} value="organization" checked={kind === 'organization'} onChange={() => setKind('organization')} />
                <span className={p.stackSmall}>
                  <strong>{t('Organization', 'مؤسسة')}</strong>
                  <span className={s.muted}>{t('Represent a factory, supplier, company, or team, and invite colleagues to manage the profile.', 'مثّل مصنعًا أو موردًا أو شركة أو فريقًا، وادعُ زملاءك لإدارة الملف.')}</span>
                </span>
              </label>
            </div>
            <div className={s.field}>
              <label htmlFor={`${id}-name`}>{kind === 'individual' ? t('Professional name', 'الاسم المهني') : t('Organization name', 'اسم المؤسسة')}</label>
              <input id={`${id}-name`} required minLength={2} maxLength={120} dir="auto" value={name} onChange={(event) => setName(event.target.value)} />
            </div>
            <div>
              <button type="submit" className={`${s.button} ${s.primary}`} disabled={action.busy || name.trim().length < 2}>
                {action.busy ? t('Please wait…', 'يرجى الانتظار…') : kind === 'individual' ? t('Create professional profile', 'إنشاء الملف المهني') : t('Create organization', 'إنشاء المؤسسة')}
              </button>
            </div>
          </fieldset>
        </form>
      </Section>

      <Section title={t('Join an existing organization', 'الانضمام إلى مؤسسة قائمة')}
        description={t('Use the invitation link shared by an organization administrator. The invitation must match your verified email address.', 'استخدم رابط الدعوة الذي شاركه مسؤول المؤسسة. يجب أن تتطابق الدعوة مع بريدك الإلكتروني الموثّق.')}>
        <form className={s.form} onSubmit={(event) => { event.preventDefault(); void accept(manualInvitation); }}>
          <div className={s.field}>
            <label htmlFor={`${id}-invitation`}>{t('Invitation link or reference', 'رابط الدعوة أو رقمها المرجعي')}</label>
            <input id={`${id}-invitation`} dir="ltr" value={manualInvitation} maxLength={2000}
              onChange={(event) => setManualInvitation(event.target.value)} disabled={action.busy} />
          </div>
          <div><button type="submit" className={s.button} disabled={action.busy || !manualInvitation.trim()}>{t('Accept invitation', 'قبول الدعوة')}</button></div>
        </form>
      </Section>

      {account.data ? (
        <Section title={t('Your provider accounts', 'حسابات المورد الخاصة بك')}>
          {providers.length ? (
            <ul className={s.rows}>
              {providers.map((org) => (
                <li className={s.row} key={org.id}>
                  <div className={s.rowHead} style={{ marginBottom: 0 }}>
                    <div className={s.actions}>
                      <strong dir="auto">{org.name}</strong>
                      <Status value={org.role} />
                      {org.id === account.data?.activeOrganizationId ? <span className={s.hint}>{t('Current account', 'الحساب الحالي')}</span> : null}
                    </div>
                    <button type="button" className={s.button} disabled={action.busy} onClick={() => void action.run(async () => {
                      await custom('switchOrganization', org.id);
                      openWorkspace(org.role === 'finance' ? '/provider/workspace/billing' : '/provider/workspace/overview');
                    })}>{t('Open workspace', 'فتح مساحة العمل')}</button>
                  </div>
                </li>
              ))}
            </ul>
          ) : <Empty>{t('You do not have a provider account yet.', 'ليس لديك حساب مورد بعد.')}</Empty>}
        </Section>
      ) : null}
    </div>
  );
}
