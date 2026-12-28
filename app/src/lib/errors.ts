/** Base error for every business-rule failure. `code` is stable; the UI shows `message`. */
export class AppError extends Error {
  readonly code: string;
  readonly details?: unknown;
  constructor(code: string, message: string, details?: unknown) {
    super(message);
    this.name = new.target.name;
    this.code = code;
    this.details = details;
  }
}

const make = (code: string, fallback: string) =>
  class extends AppError {
    constructor(message = fallback, details?: unknown) {
      super(code, message, details);
    }
  };

export class ValidationError extends make('VALIDATION', 'Invalid input') {}
export class ForbiddenError extends make('FORBIDDEN', 'Not allowed for your role') {}
export class NotFoundError extends make('NOT_FOUND', 'Record not found') {}
export class InvalidTransitionError extends make('INVALID_TRANSITION', 'This step is not allowed from the current status') {}
export class DuplicateRegistrationError extends make('DUPLICATE_REGISTRATION', 'Already registered') {}
export class NoSessionError extends make('NO_SESSION', 'No plant selected') {}

export const isAppError = (e: unknown): e is AppError => e instanceof AppError;

/** Stable `{ code, message }` view of any thrown value. */
export function toErrorInfo(e: unknown): { code: string; message: string } {
  if (isAppError(e)) return { code: e.code, message: e.message };
  if (e instanceof Error) return { code: 'UNKNOWN', message: e.message };
  return { code: 'UNKNOWN', message: String(e) };
}
