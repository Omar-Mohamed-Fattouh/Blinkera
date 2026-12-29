'use client';

import { useEffect, useRef, useState } from 'react';
import { ArrowDown, RefreshCw } from 'lucide-react';

const THRESHOLD = 72;
export const REFRESH_EVENT = 'blinkera:refresh';

type Phase = 'idle' | 'pulling' | 'refreshing' | 'offline';

function setAttr(element: Element, name: string, value: string) {
  if (element.getAttribute(name) !== value) element.setAttribute(name, value);
}

function enhanceTables() {
  document.querySelectorAll<HTMLTableElement>('table').forEach((table) => {
    if (table.hasAttribute('data-table-native') || table.parentElement?.closest('table')) return;
    const headerRow = table.tHead?.rows[table.tHead.rows.length - 1];
    if (!headerRow || table.tHead!.rows.length !== 1) return;
    const headers: string[] = [];
    for (const cell of Array.from(headerRow.cells)) {
      const label = (cell.textContent ?? '').replace(/\s+/g, ' ').trim();
      for (let i = 0; i < cell.colSpan; i++) headers.push(label);
    }
    if (headers.length < 2) return;

    const rows = Array.from(table.tBodies).flatMap((body) => Array.from(body.rows));
    if (rows.some((row) => Array.from(row.cells).some((cell) => cell.rowSpan > 1))) return;

    setAttr(table, 'data-responsive-table', '');
    if (headerRow.querySelector('input, button, select')) {
      setAttr(table, 'data-responsive-header-controls', '');
    }
    if (!table.hasAttribute('role')) table.setAttribute('role', 'table');
    for (const group of Array.from(table.children)) {
      if (['THEAD', 'TBODY', 'TFOOT'].includes(group.tagName) && !group.hasAttribute('role')) {
        group.setAttribute('role', 'rowgroup');
      }
    }
    for (const row of Array.from(table.rows)) {
      if (!row.hasAttribute('role')) row.setAttribute('role', 'row');
      let index = 0;
      for (const cell of Array.from(row.cells)) {
        if (!cell.hasAttribute('role')) {
          const scope = cell.getAttribute('scope');
          cell.setAttribute('role', cell.tagName === 'TH'
            ? (row.parentElement?.tagName === 'THEAD' || scope === 'col' ? 'columnheader' : 'rowheader')
            : 'cell');
        }
        if (row.parentElement?.tagName !== 'THEAD') {
          setAttr(cell, 'data-label', cell.colSpan > 1 ? '' : (headers[index] ?? ''));
        }
        index += cell.colSpan;
      }
    }
  });
}

export function MobileExperience({ locale }: { locale: string }) {
  const ar = locale === 'ar';
  const [phase, setPhase] = useState<Phase>('idle');
  const [distance, setDistance] = useState(0);
  const [navigating, setNavigating] = useState(false);
  const phaseRef = useRef<Phase>('idle');

  useEffect(() => {
    let frame = 0;
    const schedule = () => {
      if (frame) return;
      frame = window.requestAnimationFrame(() => {
        frame = 0;
        enhanceTables();
      });
    };
    enhanceTables();
    const observer = new MutationObserver((records) => {
      if (records.some((record) => {
        const target = record.target instanceof Element ? record.target : record.target.parentElement;
        if (target?.closest('table')) return true;
        return Array.from(record.addedNodes).some((node) =>
          node instanceof Element && (node.tagName === 'TABLE' || node.querySelector('table') !== null)
        );
      })) schedule();
    });
    observer.observe(document.body, { childList: true, subtree: true, characterData: true });
    return () => {
      observer.disconnect();
      if (frame) window.cancelAnimationFrame(frame);
    };
  }, []);

  useEffect(() => {
    const root = document.documentElement;
    const syncViewport = () => {
      const viewport = window.visualViewport;
      const height = Math.round(viewport?.height ?? window.innerHeight);
      root.style.setProperty('--app-height', `${height}px`);
      const keyboard = viewport
        ? Math.max(0, window.innerHeight - viewport.height - viewport.offsetTop)
        : 0;
      root.classList.toggle('kb-open', keyboard > 80);
    };
    const onFocus = (event: FocusEvent) => {
      const target = event.target;
      if (!(target instanceof HTMLElement)) return;
      if (!target.matches('input, textarea, select, [contenteditable="true"]')) return;
      window.setTimeout(() => {
        target.scrollIntoView({ block: 'nearest', inline: 'nearest' });
      }, 280);
    };
    syncViewport();
    window.visualViewport?.addEventListener('resize', syncViewport);
    window.visualViewport?.addEventListener('scroll', syncViewport);
    window.addEventListener('resize', syncViewport);
    document.addEventListener('focusin', onFocus);
    return () => {
      window.visualViewport?.removeEventListener('resize', syncViewport);
      window.visualViewport?.removeEventListener('scroll', syncViewport);
      window.removeEventListener('resize', syncViewport);
      document.removeEventListener('focusin', onFocus);
      root.classList.remove('kb-open');
      root.style.removeProperty('--app-height');
    };
  }, []);

  useEffect(() => {
    let tracking = false;
    let pulling = false;
    let startX = 0;
    let startY = 0;
    let current = 0;
    let offlineTimer = 0;
    const edited = new Set<HTMLElement>();

    const update = (next: Phase, value = 0) => {
      phaseRef.current = next;
      setPhase(next);
      setDistance(value);
    };

    const refresh = () => {
      if (phaseRef.current === 'refreshing') return;
      if (!navigator.onLine) {
        update('offline', THRESHOLD);
        window.clearTimeout(offlineTimer);
        offlineTimer = window.setTimeout(() => update('idle'), 2600);
        return;
      }
      const hasChanges = Array.from(edited).some((element) => {
        if (!element.isConnected) return false;
        if (element instanceof HTMLInputElement || element instanceof HTMLTextAreaElement) {
          if (element instanceof HTMLInputElement && (element.type === 'checkbox' || element.type === 'radio' || element.type === 'file')) return true;
          return element.value.length > 0;
        }
        return true;
      });
      if (hasChanges && !window.confirm(
        ar
          ? 'لديك تغييرات قد لا تكون محفوظة. هل تريد تحديث الصفحة؟'
          : 'You may have unsaved changes. Refresh this page?'
      )) {
        update('idle');
        return;
      }
      update('refreshing', THRESHOLD);
      window.setTimeout(() => window.location.reload(), 180);
    };

    const blocked = (target: Element | null) => {
      if (!target) return true;
      if (window.visualViewport && window.visualViewport.scale > 1.01) return true;
      if (window.scrollY > 0 || document.documentElement.scrollTop > 0 || document.body.scrollTop > 0) return true;
      if (document.body.style.overflow === 'hidden') return true;
      if (target.closest('input, textarea, select, [contenteditable="true"], [role="dialog"], dialog, .dash-sidebar, .dch-history, .dch-brief-drawer, [data-no-pull-refresh]')) return true;

      for (let element: Element | null = target; element && element !== document.body && element !== document.documentElement; element = element.parentElement) {
        const style = getComputedStyle(element);
        if (['auto', 'scroll'].includes(style.overflowY) && element.scrollHeight > element.clientHeight + 1) {
          if (element.scrollTop > 0) return true;
        }
        if (style.position === 'fixed') return true;
      }
      return false;
    };

    const onStart = (event: TouchEvent) => {
      tracking = false;
      pulling = false;
      current = 0;
      if (phaseRef.current === 'refreshing' || event.touches.length !== 1) {
        if (phaseRef.current === 'pulling') update('idle');
        return;
      }
      const target = event.target instanceof Element ? event.target : null;
      if (blocked(target)) return;
      const touch = event.touches[0]!;
      startX = touch.clientX;
      startY = touch.clientY;
      tracking = true;
    };

    const onMove = (event: TouchEvent) => {
      if (!tracking) return;
      if (event.touches.length !== 1) {
        tracking = false;
        pulling = false;
        update('idle');
        return;
      }
      const touch = event.touches[0]!;
      const dx = touch.clientX - startX;
      const dy = touch.clientY - startY;
      if (!pulling) {
        if (Math.abs(dx) < 8 && Math.abs(dy) < 8) return;
        if (dy <= 0 || Math.abs(dx) > Math.abs(dy) || window.scrollY > 0) {
          tracking = false;
          return;
        }
        pulling = true;
      }
      if (event.cancelable) event.preventDefault();
      current = Math.min(112, Math.max(0, dy) * 0.48);
      update('pulling', current);
    };

    const onEnd = () => {
      if (!tracking) return;
      tracking = false;
      if (!pulling) return;
      pulling = false;
      if (current >= THRESHOLD) refresh();
      else update('idle');
      current = 0;
    };

    const onCancel = () => {
      tracking = false;
      pulling = false;
      current = 0;
      if (phaseRef.current === 'pulling') update('idle');
    };

    const onInput = (event: Event) => {
      const target = event.target;
      if (!event.isTrusted || !(target instanceof HTMLElement)) return;
      if (target.matches('input, textarea, select, [contenteditable="true"]')) edited.add(target);
    };

    const onPageShow = (event: PageTransitionEvent) => {
      if (event.persisted) update('idle');
    };

    let edgeY = 0;
    const scrollParent = (target: Element | null) => {
      for (let element = target; element && element !== document.body && element !== document.documentElement; element = element.parentElement) {
        const style = getComputedStyle(element);
        if (['auto', 'scroll'].includes(style.overflowY) && element.scrollHeight > element.clientHeight + 1) {
          return element;
        }
      }
      return document.scrollingElement ?? document.documentElement;
    };
    const onEdgeStart = (event: TouchEvent) => {
      if (event.touches.length !== 1) return;
      edgeY = event.touches[0]!.clientY;
    };
    const onEdgeMove = (event: TouchEvent) => {
      if (event.touches.length !== 1 || !event.cancelable) return;
      if (window.visualViewport && window.visualViewport.scale > 1.01) return;
      if (document.documentElement.classList.contains('kb-open')) return;
      const touch = event.touches[0]!;
      const dy = touch.clientY - edgeY;
      edgeY = touch.clientY;
      if (Math.abs(dy) < 1) return;
      const target = event.target instanceof Element ? event.target : null;
      if (target?.closest('input, textarea, select, [contenteditable="true"]')) return;
      if (document.activeElement instanceof HTMLElement
        && document.activeElement.matches('input, textarea, select, [contenteditable="true"]')) return;
      const scroller = scrollParent(target);
      const top = scroller.scrollTop <= 0;
      const bottom = scroller.scrollTop + scroller.clientHeight >= scroller.scrollHeight - 1;
      if ((top && dy > 0) || (bottom && dy < 0)) event.preventDefault();
    };

    document.addEventListener('touchstart', onStart, { passive: true });
    document.addEventListener('touchmove', onMove, { passive: false });
    document.addEventListener('touchend', onEnd, { passive: true });
    document.addEventListener('touchcancel', onCancel, { passive: true });
    document.addEventListener('touchstart', onEdgeStart, { passive: true });
    document.addEventListener('touchmove', onEdgeMove, { passive: false });
    document.addEventListener('input', onInput, true);
    document.addEventListener('change', onInput, true);
    window.addEventListener(REFRESH_EVENT, refresh);
    window.addEventListener('pageshow', onPageShow);
    return () => {
      window.clearTimeout(offlineTimer);
      document.removeEventListener('touchstart', onStart);
      document.removeEventListener('touchmove', onMove);
      document.removeEventListener('touchend', onEnd);
      document.removeEventListener('touchcancel', onCancel);
      document.removeEventListener('touchstart', onEdgeStart);
      document.removeEventListener('touchmove', onEdgeMove);
      document.removeEventListener('input', onInput, true);
      document.removeEventListener('change', onInput, true);
      window.removeEventListener(REFRESH_EVENT, refresh);
      window.removeEventListener('pageshow', onPageShow);
    };
  }, [ar]);

  useEffect(() => {
    let timer = 0;
    let delay = 0;
    const stop = () => {
      window.clearInterval(timer);
      window.clearTimeout(delay);
      timer = 0;
      setNavigating(false);
    };
    const onClick = (event: MouseEvent) => {
      if (event.defaultPrevented || event.button !== 0 || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
      const target = event.target instanceof Element ? event.target.closest('a') : null;
      if (!target || target.hasAttribute('download') || (target.target && target.target !== '_self')) return;
      const href = target.getAttribute('href');
      if (!href || href.startsWith('#')) return;
      let url: URL;
      try {
        url = new URL(target.href, window.location.href);
      } catch {
        return;
      }
      if (url.origin !== window.location.origin) return;
      const initial = window.location.href;
      if (url.pathname === window.location.pathname && url.search === window.location.search) return;
      stop();
      const started = Date.now();
      delay = window.setTimeout(() => setNavigating(true), 120);
      timer = window.setInterval(() => {
        if (window.location.href !== initial || Date.now() - started > 20000) stop();
      }, 120);
    };
    document.addEventListener('click', onClick, true);
    window.addEventListener('pageshow', stop);
    return () => {
      document.removeEventListener('click', onClick, true);
      window.removeEventListener('pageshow', stop);
      window.clearInterval(timer);
      window.clearTimeout(delay);
    };
  }, []);

  const ready = distance >= THRESHOLD;
  const message = phase === 'refreshing'
    ? (ar ? 'جارٍ تحديث الصفحة…' : 'Refreshing page…')
    : phase === 'offline'
      ? (ar ? 'لا يوجد اتصال بالإنترنت' : 'You are offline')
      : ready
        ? (ar ? 'اترك الشاشة للتحديث' : 'Release to refresh')
        : (ar ? 'اسحب للتحديث' : 'Pull to refresh');

  return (
    <>
      {navigating ? <div className="bk-nav-progress" role="progressbar" aria-label={ar ? 'جارٍ فتح الصفحة' : 'Opening page'} /> : null}
      <div
        className={`bk-refresh${phase !== 'idle' ? ' is-visible' : ''}${phase === 'pulling' ? ' is-pulling' : ''}`}
        style={{ transform: `translate(-50%, ${phase === 'idle' ? -90 : Math.min(distance, 100) * 0.65}px)` }}
        role="status"
        aria-live="polite"
        aria-hidden={phase === 'idle'}
      >
        <span className="bk-refresh-icon" aria-hidden="true">
          {phase === 'refreshing'
            ? <RefreshCw className="bk-spin" />
            : <ArrowDown style={{ transform: ready ? 'rotate(180deg)' : `rotate(${Math.min(distance, 72)}deg)` }} />}
        </span>
        {phase !== 'idle' ? <span>{message}</span> : null}
      </div>
    </>
  );
}
