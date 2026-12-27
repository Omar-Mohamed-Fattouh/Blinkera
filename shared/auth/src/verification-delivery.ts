import { AsyncLocalStorage } from 'node:async_hooks';

export type VerificationDelivery = 'sent' | 'failed' | 'local';

type Capture = {
  email: string;
  delivery: VerificationDelivery | null;
};

const globalStore = globalThis as typeof globalThis & {
  blinkeraVerificationDelivery?: AsyncLocalStorage<Capture>;
};
const storage = globalStore.blinkeraVerificationDelivery ??= new AsyncLocalStorage<Capture>();

export function recordVerificationDelivery(email: string, delivery: VerificationDelivery): void {
  const capture = storage.getStore();
  if (capture && capture.email === email.trim().toLowerCase()) {
    capture.delivery = delivery;
  }
}

export type CapturedVerification<T> =
  | { ok: true; value: T; delivery: VerificationDelivery | null }
  | { ok: false; error: unknown; delivery: VerificationDelivery | null };

export async function captureVerificationDelivery<T>(
  email: string,
  action: () => Promise<T>
): Promise<CapturedVerification<T>> {
  const capture: Capture = { email: email.trim().toLowerCase(), delivery: null };
  return storage.run(capture, async () => {
    try {
      const value = await action();
      return { ok: true as const, value, delivery: capture.delivery };
    } catch (error) {
      return { ok: false as const, error, delivery: capture.delivery };
    }
  });
}
