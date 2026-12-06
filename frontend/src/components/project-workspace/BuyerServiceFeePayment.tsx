'use client';

import { useMemo, useState, useTransition } from 'react';
import { Elements, PaymentElement, useElements, useStripe } from '@stripe/react-stripe-js';
import { loadStripe, type Stripe } from '@stripe/stripe-js';
import { createProjectServiceFeePaymentIntentAction } from '@/lib/server/platform-billing-actions';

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
  projectId,
  returnUrl,
  onPaid
}: {
  labels: Labels;
  projectId: string;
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
    const result = await stripe.confirmPayment({
      elements,
      confirmParams: {
        return_url: returnUrl
      },
      redirect: 'if_required'
    });
    setProcessing(false);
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
    <div className="pw-pay-element">
      <PaymentElement options={{ layout: 'tabs' }} />
      {error ? <p className="notice is-error" role="alert">{error}</p> : null}
      <button
        className="primary"
        type="button"
        disabled={!stripe || !elements || processing}
        onClick={() => void handlePay()}
      >
        {processing ? labels.processing : labels.payNow}
      </button>
      <p className="pw-muted">
        <a href={`/projects/${projectId}`}>{labels.backToProject}</a>
      </p>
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
    });
  }

  if (paidUi) {
    return (
      <section className="pw-pay-success" role="status">
        <h2>{labels.successTitle}</h2>
        <p className="pw-muted">{labels.successBody}</p>
        <a className="primary" href={submitOpsHref}>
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
            theme: 'stripe',
            variables: {
              colorPrimary: '#1a8f74',
              borderRadius: '12px'
            }
          }
        }}
      >
        <PaymentForm
          labels={labels}
          projectId={projectId}
          returnUrl={returnUrl}
          onPaid={() => setPaidUi(true)}
        />
      </Elements>
    );
  }

  return (
    <section className="pw-pay-confirm">
      <label className="pw-pay-confirm-row">
        <input
          type="checkbox"
          checked={confirmed}
          onChange={(event) => setConfirmed(event.target.checked)}
        />
        <span>
          <strong>{labels.confirmLabel}</strong>
          <span className="pw-muted"> {labels.confirmHint}</span>
        </span>
      </label>
      {error ? <p className="notice is-error" role="alert">{error}</p> : null}
      <button
        className="primary"
        type="button"
        disabled={!confirmed || pending}
        onClick={startPayment}
      >
        {pending ? labels.processing : labels.startPay}
      </button>
    </section>
  );
}
