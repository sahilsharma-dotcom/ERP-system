import { AppError } from '@/lib/errors';

const make = (code: string, fallback: string) =>
  class extends AppError {
    constructor(message = fallback, details?: unknown) {
      super(code, message, details);
    }
  };

export class VehicleAlreadyInsideError extends make('VEHICLE_ALREADY_INSIDE', 'This vehicle is already inside the plant') {}
export class TareNotLessThanGrossError extends make('TARE_NOT_LESS_THAN_GROSS', 'Tare must be less than the gross weight') {}
export class ReceiptLockedError extends make('RECEIPT_LOCKED', 'The rate is approved — this receipt can no longer be edited') {}
export class AlreadyPendingError extends make('ALREADY_PENDING', 'This receipt already has a rate approval pending') {}
export class AlreadyBilledError extends make('ALREADY_BILLED', 'A bill already exists for this receipt') {}
export class OverpaymentError extends make('OVERPAYMENT', 'The payment is more than the balance due') {}
