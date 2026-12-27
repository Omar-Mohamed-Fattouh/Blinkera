'use client';

import { useMemo, useState, useTransition } from 'react';
import { unstable_rethrow } from 'next/navigation';
import { Elements, PaymentElement, useElements, useStripe } from '@stripe/react-stripe-js';
import { loadStripe, type Stripe } from '@stripe/stripe-js';
import { createProjectServiceFeePaymentIntentAction } from '@/lib/server/platform-billing-actions';
import { ToastMessage } from '@/components/ToastMessage';

type Labels = {
  confirmLabel: string;
  confirmHint: string;
  startPay: string;
  payNow: string;
  processing: string;
  successTitle: string;
  successBody: string;
  submitOps: string;
  failureTitle: string;
  retry: string;
  backToProject: string;
  stripeUnavailable: string;
};

function PaymentForm({
  labels,
  returnUrl,
  onPaid
}: {
  labels: Labels;
  returnUrl: string;
  onPaid: () => void;
}) {
  const stripe = useStripe();
  const elements = useElements();
  const [error, setError] = useState<string | null>(null);
  const [processing, setProcessing] = useState(false);

  async function handlePay() {
    if (!stripe || !elements) {
      return;
    }
    setProcessing(true);
    setError(null);
    const confirmation = stripe.confirmPayment({
      elements,
      confirmParams: {
        return_url: returnUrl
      },
      redirect: 'if_required'
    });
    let result: Awaited<typeof confirmation>;
    try {
      result = await confirmation;
    } catch {
      setError(labels.failureTitle);
      return;
    } finally {
      setProcessing(false);
    }
    if (result.error) {
      setError(result.error.message ?? labels.failureTitle);
      return;
    }
    const status = result.paymentIntent?.status;
    if (status === 'succeeded' || status === 'processing') {
      onPaid();
      return;
    }
    setError(labels.failureTitle);
  }

  return (
    <div className="space-y-5">
      <PaymentElement
        options={{
          layout: 'tabs',
          wallets: { link: 'never', applePay: 'auto', googlePay: 'auto' },
          terms: { card: 'never' }
        }}
      />
      {error ? (
        <ToastMessage kind="error">
          {error}
        </ToastMessage>
      ) : null}
      <button
        className="flex w-full items-center justify-center rounded-xl border-0 bg-[#18442e] px-5 py-3 text-sm font-semibold text-white transition hover:bg-[#123523] disabled:cursor-not-allowed disabled:bg-slate-200 disabled:text-slate-400"
        type="button"
        disabled={!stripe || !elements || processing}
        onClick={() => void handlePay()}
      >
        {processing ? labels.processing : labels.payNow}
      </button>
    </div>
  );
}

export function BuyerServiceFeePayment({
  projectId,
  labels,
  returnUrl,
  submitOpsHref
}: {
  projectId: string;
  labels: Labels;
  returnUrl: string;
  submitOpsHref: string;
}) {
  const [confirmed, setConfirmed] = useState(false);
  const [clientSecret, setClientSecret] = useState<string | null>(null);
  const [publishableKey, setPublishableKey] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [paidUi, setPaidUi] = useState(false);
  const [pending, startTransition] = useTransition();

  const stripePromise = useMemo(() => {
    if (!publishableKey) {
      return null;
    }
    return loadStripe(publishableKey) as Promise<Stripe | null>;
  }, [publishableKey]);

  function startPayment() {
    setError(null);
    startTransition(async () => {
      const formData = new FormData();
      formData.set('projectId', projectId);
      formData.set('confirmed', confirmed ? 'yes' : 'no');
      try {
        const result = await createProjectServiceFeePaymentIntentAction(formData);
        if (result.status === 'error') {
          setError(result.message);
          return;
        }
        if (!result.publishableKey) {
          setError(labels.stripeUnavailable);
          return;
        }
        setPublishableKey(result.publishableKey);
        setClientSecret(result.clientSecret);
      } catch (cause) {
        unstable_rethrow(cause);
        setError(labels.failureTitle);
      }
    });
  }

  if (paidUi) {
    return (
      <section className="rounded-xl border border-[#cfe7d8] bg-[#f7fbf9] p-5 space-y-3" role="status">
        <h3 className="m-0 text-base font-semibold text-[#154d2e]">{labels.successTitle}</h3>
        <p className="m-0 text-sm text-slate-600">{labels.successBody}</p>
        <a
          className="inline-flex items-center justify-center rounded-xl bg-[#18442e] px-5 py-2.5 text-sm font-semibold text-white no-underline transition hover:bg-[#123523]"
          href={submitOpsHref}
        >
          {labels.submitOps}
        </a>
      </section>
    );
  }

  if (clientSecret && stripePromise) {
    return (
      <Elements
        stripe={stripePromise}
        options={{
          clientSecret,
          appearance: {
            theme: 'flat',
            variables: {
              colorPrimary: '#18442e',
              colorBackground: '#f8fafc',
              colorText: '#0f172a',
              colorTextSecondary: '#64748b',
              colorDanger: '#dc2626',
              borderRadius: '12px',
              spacingUnit: '4px',
              fontFamily: 'system-ui, -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif'
            },
            rules: {
              '.Input': {
                border: '1px solid #e2e8f0',
                backgroundColor: '#ffffff',
                boxShadow: 'none',
                padding: '11px 12px'
              },
              '.Input:focus': {
                border: '1px solid #18442e',
                boxShadow: '0 0 0 3px rgba(24, 68, 46, 0.10)'
              },
              '.Tab': {
                border: '1px solid #e2e8f0',
                backgroundColor: '#ffffff',
                boxShadow: 'none'
              },
              '.Tab--selected': {
                border: '1.5px solid #18442e',
                backgroundColor: '#f7fbf9',
                color: '#154d2e',
                boxShadow: 'none'
              },
              '.Label': {
                fontSize: '12px',
                fontWeight: '500',
                color: '#475569',
                marginBottom: '6px'
              }
            }
          }
        }}
      >
        <PaymentForm
          labels={labels}
          returnUrl={returnUrl}
          onPaid={() => setPaidUi(true)}
        />
      </Elements>
    );
  }

  return (
    <section className="space-y-4">
      <label
        className={`flex cursor-pointer items-start gap-3 rounded-xl border p-4 transition ${
          confirmed
            ? 'border-[#cfe7d8] bg-[#f7fbf9]'
            : 'border-slate-200 bg-slate-50/50 hover:border-slate-300'
        }`}
      >
        <input
          type="checkbox"
          checked={confirmed}
          onChange={(event) => setConfirmed(event.target.checked)}
          className="mt-0.5 h-4 w-4 shrink-0 accent-[#18442e]"
        />
        <span className="text-sm leading-relaxed text-slate-700">
          <strong className="font-semibold text-slate-900">{labels.confirmLabel}</strong>
          <span className="text-slate-500"> {labels.confirmHint}</span>
        </span>
      </label>
      {error ? (
        <ToastMessage kind="error">
          {error}
        </ToastMessage>
      ) : null}
      <button
        className="flex w-full items-center justify-center rounded-xl border-0 bg-[#18442e] px-5 py-3 text-sm font-semibold text-white transition hover:bg-[#123523] disabled:cursor-not-allowed disabled:bg-slate-200 disabled:text-slate-400"
        type="button"
        disabled={!confirmed || pending}
        onClick={startPayment}
      >
        {pending ? labels.processing : labels.startPay}
      </button>
    </section>
  );
}
