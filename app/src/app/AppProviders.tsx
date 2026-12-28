import type { ReactNode } from 'react';
import { Toaster } from 'sonner';
import { TooltipProvider } from '@/components/ui/misc';

export function AppProviders({ children }: { children: ReactNode }) {
  return (
    <TooltipProvider delayDuration={150}>
      {children}
      <Toaster position="top-right" richColors closeButton toastOptions={{ className: 'font-sans' }} />
    </TooltipProvider>
  );
}
