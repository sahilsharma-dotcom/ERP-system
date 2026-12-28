import type { ReactNode } from 'react';
import { Dialog, DialogContent } from './ui/dialog';
import { Button } from './ui/button';

export function ConfirmDialog({ open, onOpenChange, title, description, confirmLabel = 'Confirm', cancelLabel = 'Cancel', tone = 'primary', onConfirm, children, loading }: {
  open: boolean; onOpenChange: (o: boolean) => void; title: ReactNode; description?: ReactNode; confirmLabel?: string; cancelLabel?: string;
  tone?: 'primary' | 'danger'; onConfirm: () => void | Promise<void>; children?: ReactNode; loading?: boolean;
}) {
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent title={title} description={description} size="sm"
        footer={<>
          <Button variant="secondary" onClick={() => onOpenChange(false)}>{cancelLabel}</Button>
          <Button variant={tone === 'danger' ? 'danger' : 'primary'} loading={loading} onClick={() => void onConfirm()}>{confirmLabel}</Button>
        </>}>
        {children}
      </DialogContent>
    </Dialog>
  );
}
