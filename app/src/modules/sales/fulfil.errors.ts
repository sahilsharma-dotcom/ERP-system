import { AppError } from '@/lib/errors';

/** TC-S75-12 */
export class AlreadyInvoicedError extends AppError {
  constructor(message = 'This dispatch has already been invoiced', details?: unknown) {
    super('ALREADY_INVOICED', message, details);
  }
}

/** TC-S74-06: the weighbridge net differs from the picked qty by more than 1% and was not confirmed. */
export class WeightMismatchError extends AppError {
  constructor(message = 'Net weight differs from the picked quantity by more than 1%', details?: unknown) {
    super('WEIGHT_MISMATCH', message, details);
  }
}
