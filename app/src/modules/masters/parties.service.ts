/** Shared party master (dealers, suppliers, customers, scrap buyers). Used by S-10, S-19, S-70, S-76. */
import { ValidationError, NotFoundError } from '@/lib/errors';
import { isValidGSTIN, normaliseGSTIN, stateFromGSTIN } from '@/lib/gstin';
import { isValidMobile } from '@/lib/validators';
import { getDb, newId, transact } from '@/store/db';
import { activePlant } from '@/store/session';
import { nowIso } from '@/lib/time';
import type { Party, PartyKind, PartyType } from '@/types';

export interface PartyFilter {
  type?: PartyType;
  kind?: PartyKind | PartyKind[];
  q?: string;
}

export function listParties(f: PartyFilter = {}): Party[] {
  const plant = activePlant();
  const kinds = f.kind ? ([] as PartyKind[]).concat(f.kind) : undefined;
  const q = f.q?.trim().toLowerCase();
  return Object.values(getDb().parties)
    .filter((p) => p.plant === plant)
    .filter((p) => !f.type || p.type === f.type)
    .filter((p) => !kinds || kinds.includes(p.kind))
    .filter((p) => !q || `${p.name} ${p.town} ${p.gstin ?? ''} ${p.mobile ?? ''}`.toLowerCase().includes(q))
    .sort((a, b) => a.name.localeCompare(b.name));
}

export function getParty(id: string): Party {
  const p = getDb().parties[id];
  if (!p) throw new NotFoundError(`Party ${id} not found`);
  return p;
}

export type PartyInput = Omit<Party, 'id' | 'plant' | 'createdAt' | 'stateCode'> & { id?: string; stateCode?: string };

/** Validate and normalise: GSTIN required & valid only when registered; state derived from GSTIN. */
export function normaliseParty(input: PartyInput): Omit<Party, 'id' | 'plant' | 'createdAt'> {
  const name = input.name?.trim();
  if (!name) throw new ValidationError('Name is required', { field: 'name' });
  if (input.mobile && !isValidMobile(input.mobile)) throw new ValidationError('Mobile must be 10 digits', { field: 'mobile' });
  let stateCode = input.stateCode ?? input.billingAddress?.stateCode ?? '05';
  let gstin: string | undefined;
  if (input.gstRegistered) {
    gstin = normaliseGSTIN(input.gstin ?? '');
    if (!isValidGSTIN(gstin)) throw new ValidationError('Enter a valid 15-character GSTIN', { field: 'gstin' });
    stateCode = stateFromGSTIN(gstin)!.code;
  }
  const { id: _id, ...rest } = input;
  return { ...rest, name, gstin, stateCode, town: input.town?.trim() ?? '' };
}

export function createParty(input: PartyInput): Party {
  const clean = normaliseParty(input);
  return transact((db) => {
    const party: Party = { ...clean, id: input.id ?? newId(clean.type === 'customer' ? 'cus' : 'sup'), plant: activePlant(), createdAt: nowIso() };
    if (db.parties[party.id]) throw new ValidationError(`Party ${party.id} already exists`);
    db.parties[party.id] = party;
    return party;
  });
}

export function updateParty(id: string, patch: Partial<PartyInput>): Party {
  const existing = getParty(id);
  const clean = normaliseParty({ ...existing, ...patch });
  return transact((db) => {
    db.parties[id] = { ...db.parties[id], ...clean };
    return db.parties[id];
  });
}
