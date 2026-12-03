'use client';

import { Toaster } from 'sonner';

export function AppToaster({ dir }: { dir: 'ltr' | 'rtl' }) {
  return (
    <Toaster
      theme="light"
      dir={dir}
      position="bottom-right"
      offset={18}
      visibleToasts={3}
      gap={10}
      expand={false}
      closeButton
      duration={3800}
      toastOptions={{
        unstyled: true,
        classNames: {
          toast: 'blinkera-toast',
          title: 'blinkera-toast-title',
          description: 'blinkera-toast-description',
          actionButton: 'blinkera-toast-action',
          cancelButton: 'blinkera-toast-cancel',
          closeButton: 'blinkera-toast-close',
          success: 'blinkera-toast-success',
          error: 'blinkera-toast-error',
          warning: 'blinkera-toast-warning',
          info: 'blinkera-toast-info'
        }
      }}
    />
  );
}
