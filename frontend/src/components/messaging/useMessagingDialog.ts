'use client';

import { useEffect, useRef, useSyncExternalStore, type RefObject } from 'react';

const DESKTOP_QUERY = '(min-width: 80rem)';
const FOCUSABLE = [
  'a[href]',
  'button:not([disabled])',
  'input:not([disabled]):not([type="hidden"])',
  'select:not([disabled])',
  'textarea:not([disabled])',
  'audio[controls]',
  'video[controls]',
  '[tabindex]:not([tabindex="-1"])',
  '[contenteditable="true"]'
].join(',');

const dialogStack: HTMLElement[] = [];

function subscribeDesktop(onChange: () => void) {
  const media = window.matchMedia(DESKTOP_QUERY);
  media.addEventListener('change', onChange);
  return () => media.removeEventListener('change', onChange);
}

function desktopSnapshot() {
  return window.matchMedia(DESKTOP_QUERY).matches;
}

function serverDesktopSnapshot() {
  return false;
}

export function useMessagingDesktopDrawer() {
  return useSyncExternalStore(subscribeDesktop, desktopSnapshot, serverDesktopSnapshot);
}

function isVisible(element: HTMLElement) {
  return element.isConnected
    && element !== document.body
    && element !== document.documentElement
    && element.getClientRects().length > 0
    && getComputedStyle(element).visibility !== 'hidden'
    && !element.closest('[inert]');
}

function focusableElements(container: HTMLElement) {
  return Array.from(container.querySelectorAll<HTMLElement>(FOCUSABLE))
    .filter((element) => element.tabIndex >= 0 && isVisible(element));
}

export function useMessagingDialog<T extends HTMLElement>(
  open: boolean,
  onClose: () => void,
  fallbackRef: RefObject<HTMLElement | null>
) {
  const ref = useRef<T | null>(null);
  const closeRef = useRef(onClose);

  useEffect(() => {
    closeRef.current = onClose;
  }, [onClose]);

  useEffect(() => {
    if (!open) return;
    const container = ref.current;
    if (!container) return;

    const previous = document.activeElement instanceof HTMLElement ? document.activeElement : null;
    const fallback = fallbackRef.current;
    dialogStack.push(container);

    const initial = container.querySelector<HTMLElement>('[data-dialog-initial-focus]');
    if (initial && isVisible(initial)) {
      initial.focus({ preventScroll: true });
    } else {
      container.focus({ preventScroll: true });
    }

    const isTop = () => dialogStack[dialogStack.length - 1] === container;

    const onKeyDown = (event: KeyboardEvent) => {
      if (!isTop()) return;
      if (event.key === 'Escape' && !event.isComposing) {
        event.preventDefault();
        event.stopPropagation();
        closeRef.current();
        return;
      }
      if (event.key !== 'Tab') return;

      const elements = focusableElements(container);
      const first = elements[0];
      const last = elements[elements.length - 1];
      const active = document.activeElement;
      if (!first || !last) {
        event.preventDefault();
        container.focus({ preventScroll: true });
      } else if (event.shiftKey && (active === first || active === container || !container.contains(active))) {
        event.preventDefault();
        last.focus();
      } else if (!event.shiftKey && (active === last || !container.contains(active))) {
        event.preventDefault();
        first.focus();
      }
    };

    const onFocusIn = (event: FocusEvent) => {
      if (!isTop()) return;
      if (event.target instanceof Node && !container.contains(event.target)) {
        container.focus({ preventScroll: true });
      }
    };

    document.addEventListener('keydown', onKeyDown);
    document.addEventListener('focusin', onFocusIn);

    return () => {
      document.removeEventListener('keydown', onKeyDown);
      document.removeEventListener('focusin', onFocusIn);
      const index = dialogStack.lastIndexOf(container);
      if (index >= 0) dialogStack.splice(index, 1);

      const top = dialogStack[dialogStack.length - 1];
      if (previous && isVisible(previous) && (!top || top.contains(previous))) {
        previous.focus({ preventScroll: true });
      } else if (top) {
        top.focus({ preventScroll: true });
      } else if (fallback && isVisible(fallback)) {
        fallback.focus({ preventScroll: true });
      }
    };
  }, [open, fallbackRef]);

  return ref;
}
