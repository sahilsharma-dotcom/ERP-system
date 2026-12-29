/**
 * Where a posting's source document opens, per source type (JV, PB, INV...): statements, registers and voucher
 * screens link through it. Registered from `register.postings.ts`; screens read it through `api.accounts.sourceLink`.
 */
import { createRegistry } from '@/lib/registry';

interface SourceLinkEntry {
  /** The source type. */
  id: string;
  href: (id: string) => string;
}

const reg = createRegistry<SourceLinkEntry>('source link');

export const registerSourceLink = (type: string, href: (id: string) => string): void => void reg.register({ id: type, href });
/** The screen of a source document, or undefined for a type nobody registered. */
export const sourceLink = (type: string, id: string): string | undefined => reg.get(type)?.href(id);
