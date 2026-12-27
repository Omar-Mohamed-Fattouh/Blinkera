import { Link } from '@/i18n/navigation';
import { readProviderEntry } from '@/lib/server/provider-entry';

export async function ProviderEntryCard({ locale }: { locale: string }) {
  const entry = await readProviderEntry();
  if (!entry || entry.platform) return null;
  const ar = locale === 'ar';
  return (
    <section className="mb-6 flex flex-col items-stretch justify-between gap-4 rounded-2xl border border-slate-200 bg-white p-5 sm:flex-row sm:items-center">
      <div className="min-w-0 flex-1">
        <h2 className="m-0 text-base font-semibold text-slate-900">
          {entry.exists
            ? (ar ? 'ملف نشاط المورد' : 'Provider business profile')
            : (ar ? 'قدّم منتجاتك أو خدماتك على بلينكيرا' : 'Offer your products or services on Blinkera')}
        </h2>
        <p className="mt-1 mb-0 text-sm text-slate-600">
          {entry.exists
            ? (ar ? 'أدر بيانات نشاطك ومنتجاتك وخدماتك وقدراتك وسجل أعمالك ومعرض أعمالك ومستندات التحقق.' : 'Manage your business details, products and services, capabilities, work history, portfolio, and verification documents.')
            : (ar ? 'سجّل كمحترف فردي أو كمؤسسة باستخدام حسابك الحالي، ثم أنشئ ملف نشاطك خطوة بخطوة.' : 'Use your current account to register as an individual professional or an organization, then build your business profile step by step.')}
        </p>
      </div>
      <Link href={entry.profileHref} className="button primary shrink-0">
        {entry.exists
          ? (ar ? 'فتح ملف نشاط المورد' : 'Open provider profile')
          : (ar ? 'التسجيل كمورد' : 'Register as a provider')}
      </Link>
    </section>
  );
}
