/**
 * Loads every feature's registrations. Features never edit shared files: they add a
 * `src/modules/<module>/register.ts` (or any `register.*.ts`) that calls registerRoute /
 * registerNav / registerSeed / registerWidget / registerApprovalType. Imported by main.tsx
 * and the test setup.
 */
import '@/data/base';
import.meta.glob(['../modules/**/register.ts', '../modules/**/register.tsx', '../modules/**/register.*.ts', '../modules/**/register.*.tsx', '!../modules/**/__tests__/**'], { eager: true });
