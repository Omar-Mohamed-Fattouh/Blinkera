'use client';

import { useEffect } from 'react';

function clearBusy(button: HTMLButtonElement) {
  button.removeAttribute('data-bk-busy');
  if (button.getAttribute('aria-busy') === 'true' && !button.querySelector('.btn-spinner')) {
    button.removeAttribute('aria-busy');
  }
  if (button.dataset.bkDisabled === '1') {
    button.disabled = false;
    delete button.dataset.bkDisabled;
  }
}

function clearAllBusy() {
  document.querySelectorAll<HTMLButtonElement>('button[data-bk-busy]').forEach(clearBusy);
}

function submitButton(form: HTMLFormElement, submitter: EventTarget | null) {
  if (submitter instanceof HTMLButtonElement) return submitter;
  return form.querySelector<HTMLButtonElement>('button[type="submit"], button:not([type])');
}

export function ButtonBusy() {
  useEffect(() => {
    const timers = new WeakMap<HTMLButtonElement, number>();
    const originalFetch = window.fetch.bind(window);
    let inflight = 0;
    let sawRequest = false;
    let idleTimer = 0;
    let quietTimer = 0;

    const clearIfIdle = () => {
      window.clearTimeout(idleTimer);
      idleTimer = window.setTimeout(() => {
        if (inflight === 0) clearAllBusy();
      }, 280);
    };

    window.fetch = async (...args) => {
      inflight += 1;
      sawRequest = true;
      try {
        return await originalFetch(...args);
      } finally {
        inflight -= 1;
        if (inflight === 0) clearIfIdle();
      }
    };

    const markBusy = (button: HTMLButtonElement) => {
      if (button.dataset.bkBusy === '1') return;
      button.dataset.bkBusy = '1';
      button.setAttribute('aria-busy', 'true');
      if (!button.disabled) {
        button.disabled = true;
        button.dataset.bkDisabled = '1';
      }
      const previous = timers.get(button);
      if (previous) window.clearTimeout(previous);
      timers.set(button, window.setTimeout(() => clearBusy(button), 20000));
    };

    const onSubmit = (event: Event) => {
      const form = event.target;
      if (!(form instanceof HTMLFormElement)) return;
      const button = submitButton(form, (event as SubmitEvent).submitter);
      if (!button || button.disabled || button.classList.contains('bk-submit')) return;
      const href = window.location.href;
      sawRequest = false;
      window.setTimeout(() => {
        if (!form.isConnected || !button.isConnected) return;
        markBusy(button);
        window.clearTimeout(quietTimer);
        quietTimer = window.setTimeout(() => {
          if (!sawRequest && inflight === 0 && window.location.href === href) clearBusy(button);
        }, 700);
      }, 0);
    };

    const onPageShow = () => clearAllBusy();
    let href = window.location.href;
    const watch = window.setInterval(() => {
      if (window.location.href !== href) {
        href = window.location.href;
        clearAllBusy();
      }
    }, 250);

    document.addEventListener('submit', onSubmit, true);
    window.addEventListener('pageshow', onPageShow);
    return () => {
      document.removeEventListener('submit', onSubmit, true);
      window.removeEventListener('pageshow', onPageShow);
      window.clearInterval(watch);
      window.clearTimeout(idleTimer);
      window.clearTimeout(quietTimer);
      window.fetch = originalFetch;
      clearAllBusy();
    };
  }, []);

  return null;
}
