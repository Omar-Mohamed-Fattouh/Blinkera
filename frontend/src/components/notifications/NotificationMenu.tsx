'use client';

import { useEffect, useId, useLayoutEffect, useRef, useState, type ComponentType, type SVGProps } from 'react';
import { createPortal } from 'react-dom';
import { ChevronLeftIcon, ChevronRightIcon, EllipsisHorizontalIcon } from '@heroicons/react/24/outline';

export type NotificationMenuItem = {
  label: string;
  Icon?: ComponentType<SVGProps<SVGSVGElement>>;
  onSelect?: () => void;
  value?: string;
  children?: NotificationMenuItem[];
  danger?: boolean;
  separated?: boolean;
};

export function NotificationMenu({
  label,
  items,
  isAr,
  text,
  onValueChange
}: {
  label: string;
  items: NotificationMenuItem[];
  isAr: boolean;
  text?: string;
  onValueChange?: (value: string) => void;
}) {
  const [open, setOpen] = useState(false);
  const [submenu, setSubmenu] = useState<NotificationMenuItem | null>(null);
  const [position, setPosition] = useState({ top: 0, left: 0 });
  const trigger = useRef<HTMLButtonElement>(null);
  const panel = useRef<HTMLDivElement>(null);
  const id = useId();

  function close(restore = true) {
    setOpen(false);
    setSubmenu(null);
    if (restore) trigger.current?.focus({ preventScroll: true });
  }

  useLayoutEffect(() => {
    if (!open) return;
    const place = () => {
      const button = trigger.current;
      const menu = panel.current;
      if (!button || !menu) return;
      const rect = button.getBoundingClientRect();
      const width = menu.offsetWidth;
      const height = menu.offsetHeight;
      const desiredLeft = isAr ? rect.left : rect.right - width;
      const left = Math.max(8, Math.min(desiredLeft, window.innerWidth - width - 8));
      const below = rect.bottom + 6;
      const top = below + height <= window.innerHeight - 8
        ? below
        : Math.max(8, rect.top - height - 6);
      setPosition({ top, left });
    };
    place();
    panel.current?.querySelector<HTMLButtonElement>('[role="menuitem"]')?.focus({ preventScroll: true });
    window.addEventListener('resize', place);
    window.addEventListener('scroll', place, true);
    return () => {
      window.removeEventListener('resize', place);
      window.removeEventListener('scroll', place, true);
    };
  }, [open, submenu, isAr]);

  useEffect(() => {
    if (!open) return;
    const outside = (event: PointerEvent) => {
      const target = event.target as Node;
      if (!trigger.current?.contains(target) && !panel.current?.contains(target)) {
        setOpen(false);
        setSubmenu(null);
      }
    };
    document.addEventListener('pointerdown', outside);
    return () => document.removeEventListener('pointerdown', outside);
  }, [open]);

  const visible = submenu?.children ?? items;
  const Back = isAr ? ChevronRightIcon : ChevronLeftIcon;
  const Forward = isAr ? ChevronLeftIcon : ChevronRightIcon;

  return (
    <div className="nc-menu" data-notification-menu>
      <button
        ref={trigger}
        type="button"
        className={`nc-icon-button${text ? ' nc-menu-text' : ''}`}
        aria-label={label}
        title={text ? undefined : label}
        aria-haspopup="menu"
        aria-expanded={open}
        aria-controls={open ? id : undefined}
        onClick={() => {
          setSubmenu(null);
          setOpen((value) => !value);
        }}
        onKeyDown={(event) => {
          if (event.key === 'ArrowDown' || event.key === 'ArrowUp') {
            event.preventDefault();
            event.stopPropagation();
            setSubmenu(null);
            setOpen(true);
          }
        }}
      >
        {text ? <span>{text}</span> : null}
        <EllipsisHorizontalIcon aria-hidden="true" className="h-5 w-5" />
      </button>
      {open ? createPortal(
        <div
          ref={panel}
          id={id}
          role="menu"
          aria-label={submenu ? submenu.label : label}
          dir={isAr ? 'rtl' : 'ltr'}
          className="nc-menu-panel"
          data-notification-menu
          data-no-pull-refresh
          style={{ top: position.top, left: position.left }}
          onKeyDown={(event) => {
            event.stopPropagation();
            const buttons = Array.from(panel.current?.querySelectorAll<HTMLButtonElement>('[role="menuitem"]') ?? []);
            const index = buttons.indexOf(document.activeElement as HTMLButtonElement);
            let next = -1;
            if (event.key === 'ArrowDown') next = (index + 1) % buttons.length;
            else if (event.key === 'ArrowUp') next = (index - 1 + buttons.length) % buttons.length;
            else if (event.key === 'Home') next = 0;
            else if (event.key === 'End') next = buttons.length - 1;
            else if (event.key === 'Escape') {
              event.preventDefault();
              if (submenu) setSubmenu(null);
              else close();
            } else if (event.key === 'Tab') {
              // Restore the trigger first so the browser continues tabbing from it.
              close();
            } else if (submenu && event.key === (isAr ? 'ArrowRight' : 'ArrowLeft')) {
              event.preventDefault();
              setSubmenu(null);
            } else if (event.key.length === 1 && !event.ctrlKey && !event.metaKey && !event.altKey && event.key !== ' ') {
              const key = event.key.toLowerCase();
              for (let offset = 1; offset <= buttons.length; offset++) {
                const candidate = (index + offset) % buttons.length;
                if (buttons[candidate]?.textContent?.trim().toLowerCase().startsWith(key)) {
                  next = candidate;
                  break;
                }
              }
            }
            if (next >= 0) {
              event.preventDefault();
              buttons[next]?.focus();
            }
          }}
          onBlur={(event) => {
            const next = event.relatedTarget;
            if (next instanceof Node && !panel.current?.contains(next) && !trigger.current?.contains(next)) {
              setOpen(false);
              setSubmenu(null);
            }
          }}
        >
          {submenu ? (
            <button type="button" role="menuitem" tabIndex={-1} className="nc-menu-item nc-menu-separated-bottom" onClick={() => setSubmenu(null)}>
              <Back aria-hidden="true" />
              <span>{isAr ? 'رجوع' : 'Back'}</span>
            </button>
          ) : null}
          {visible.map((item) => {
            const Icon = item.Icon;
            return (
              <button
                key={item.label}
                type="button"
                role="menuitem"
                tabIndex={-1}
                aria-haspopup={item.children ? 'menu' : undefined}
                className={`nc-menu-item${item.danger ? ' is-danger' : ''}${item.separated ? ' is-separated' : ''}`}
                onClick={() => {
                  if (item.children) {
                    setSubmenu(item);
                  } else {
                    close();
                    item.onSelect?.();
                    if (item.value !== undefined) onValueChange?.(item.value);
                  }
                }}
              >
                {Icon ? <Icon aria-hidden="true" /> : null}
                <span>{item.label}</span>
                {item.children ? <Forward aria-hidden="true" className="nc-menu-forward" /> : null}
              </button>
            );
          })}
        </div>,
        document.body
      ) : null}
    </div>
  );
}
