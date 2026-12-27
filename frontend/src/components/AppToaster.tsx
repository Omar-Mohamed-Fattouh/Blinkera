'use client';

import { useEffect } from 'react';
import { Toaster, toast } from 'sonner';

export function AppToaster({ dir }: { dir: 'ltr' | 'rtl' }) {
  const ar = dir === 'rtl';

  useEffect(() => {
    function offline() {
      toast.warning(
        ar ? 'أنت غير متصل بالإنترنت' : 'You’re offline',
        {
          id: 'blinkera-connectivity',
          description: ar ? 'تحقّق من اتصالك بالإنترنت ثم حاول مرة أخرى.' : 'Check your internet connection and try again.',
          duration: 6000
        }
      );
    }
    function online() {
      toast.success(ar ? 'عاد الاتصال بالإنترنت' : 'You’re back online', {
        id: 'blinkera-connectivity',
        duration: 3000
      });
    }
    function unhandled(event: PromiseRejectionEvent) {
      // Keep diagnostics in the browser console while showing a safe message.
      console.error(event.reason);
      const reason = event.reason;
      if (reason instanceof Error && (reason.name === 'AbortError' || reason.message === 'NEXT_REDIRECT')) {
        return;
      }
      toast.error(
        ar ? 'تعذّر إكمال طلبك. يرجى المحاولة مرة أخرى.' : 'We couldn’t complete your request. Please try again.',
        { id: 'blinkera-unexpected-error', duration: 5500 }
      );
    }
    window.addEventListener('offline', offline);
    window.addEventListener('online', online);
    window.addEventListener('unhandledrejection', unhandled);
    return () => {
      window.removeEventListener('offline', offline);
      window.removeEventListener('online', online);
      window.removeEventListener('unhandledrejection', unhandled);
    };
  }, [ar]);

  return (
    <Toaster
      theme="light"
      dir={dir}
      position={ar ? 'top-left' : 'top-right'}
      offset={{ top: 84, right: 20, left: 20 }}
      mobileOffset={{ top: 76, right: 12, left: 12 }}
      visibleToasts={3}
      gap={10}
      closeButton
      duration={4000}
      containerAriaLabel={ar ? 'التنبيهات' : 'Notifications'}
      toastOptions={{
        classNames: {
          toast: 'blinkera-toast',
          title: 'blinkera-toast-title',
          description: 'blinkera-toast-description',
          actionButton: 'blinkera-toast-action',
          cancelButton: 'blinkera-toast-cancel',
          closeButton: 'blinkera-toast-close'
        },
        closeButtonAriaLabel: ar ? 'إغلاق التنبيه' : 'Dismiss notification'
      }}
    />
  );
}
