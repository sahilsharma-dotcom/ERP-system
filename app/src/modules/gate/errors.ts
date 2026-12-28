import { AppError } from '@/lib/errors';

/** S-81 AC1: Mark OUT refused because the paperwork is incomplete. `missing` lists what is outstanding. */
export class ExitBlockedError extends AppError {
  readonly missing: string[];
  constructor(missing: string[], message = `Cannot mark OUT: ${missing.join(', ')}`) {
    super('EXIT_BLOCKED', message, { missing });
    this.missing = missing;
  }
}
