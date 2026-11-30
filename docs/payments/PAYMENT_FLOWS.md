# Payment and commission architecture

## 1. Business framing

Blinkera earns configurable brokerage commissions and service fees. It does **not** claim escrow or fund custody unless a legally reviewed licensed arrangement exists.

Default illustrative model: **provider success commission** (e.g., 10% of accepted contract value). Rates are configurable; examples are not production rates.

## 2. Fee policy

`CommissionPolicy` fields (target):

- Model: provider commission | customer service fee | fixed facilitation | hybrid  
- Percent and/or fixed minor units  
- Min/max  
- Category / org overrides  
- Currency  
- Version id  

On agreement acceptance, store **policy version id** on the transaction. Accepted fees are immutable; adjustments are new ledger events with reason.

## 3. Money handling rules

- Integer minor units or decimal library — never raw IEEE floats for money  
- Explicit currency codes  
- Reproducible calculation function in domain/commercial package with unit tests  

## 4. Mode A — Direct provider settlement

1. Customer pays provider outside Blinkera (or recorded reference).  
2. Blinkera records commercial transaction + commission obligation.  
3. Invoice provider for commission.  
4. Track due / partial / paid / overdue / disputed.  
5. Reconcile manually or via imports.

## 5. Mode B — Licensed marketplace processing

1. Create payment intent via provider adapter (Paymob Marketplace candidate).  
2. Checkout / redirect / hosted flow.  
3. Webhook with **signature verification** + idempotency.  
4. Allocate platform fee vs provider share per provider rules.  
5. Record payout references; reconcile settlements.  

If credentials missing: implement adapter + explicit mock provider for tests; label mocks clearly; never simulate real success in production.

## 6. Adapter port

```text
PaymentProvider.createIntent(input)
PaymentProvider.parseWebhook(headers, rawBody)
PaymentProvider.refund(input)
PaymentProvider.fetchSettlement(ref)
```

Initial candidate: Paymob. Activation requires account eligibility verification against official docs.

## 7. Ledger entities (target)

CommercialTransaction, PaymentIntent, Payment, PaymentAllocation, Commission, ServiceFee, ProviderPayable, Refund, Adjustment, Invoice, Settlement, ReconciliationRecord

Prefer append-only financial events; no hard deletes.

## 8. Status machines

Payment: CREATED → PENDING → PROCESSING → SUCCEEDED | FAILED | CANCELLED (+ refund states)  
Commission: CALCULATED → PENDING_APPROVAL → DUE → PARTIALLY_PAID → PAID (+ OVERDUE/DISPUTED/WAIVED/CANCELLED)

## 9. Current state

Not implemented. No payment tables, adapters, or UI.
