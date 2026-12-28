import { AppError } from '@/lib/errors';

/** TC-S61-04: a PR can become a PO only once. */
export class AlreadyConvertedError extends AppError {
  constructor(message = 'This purchase request is already converted to a PO', details?: unknown) {
    super('ALREADY_CONVERTED', message, details);
  }
}

/** TC-S62-04: receipts beyond PO qty + 5% are blocked. */
export class OverReceiptError extends AppError {
  constructor(message = 'Received qty is more than 5% above the PO qty', details?: unknown) {
    super('OVER_RECEIPT', message, details);
  }
}

/** TC-S62-07: nothing more can be received against a closed PO. */
export class PoClosedError extends AppError {
  constructor(message = 'This PO is closed — nothing more can be received against it', details?: unknown) {
    super('PO_CLOSED', message, details);
  }
}
