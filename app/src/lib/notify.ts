import { toast } from 'sonner';
import { toErrorInfo } from './errors';

/** Toast helpers for screens. */
export const notify = {
  success: (title: string, description?: string) => toast.success(title, { description }),
  info: (title: string, description?: string) => toast(title, { description }),
  error: (e: unknown, title = 'Could not save') => toast.error(title, { description: toErrorInfo(e).message }),
};
