import { AppError } from '@/lib/errors';

export class DuplicateShiftLogError extends AppError {
  constructor(message = 'This machine and shift are already logged for that date', details?: unknown) {
    super('DUPLICATE_SHIFT_LOG', message, details);
  }
}

export class ShiftLogLockedError extends AppError {
  constructor(message = 'QC has already acted on this lot, so the shift log can no longer be edited', details?: unknown) {
    super('SHIFT_LOG_LOCKED', message, details);
  }
}
