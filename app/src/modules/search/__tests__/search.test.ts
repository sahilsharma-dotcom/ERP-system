import { describe, expect, it } from 'vitest';
import { asRole } from '@/test/helpers';
import { transact } from '@/store';
import { search } from '../service';
import { normalize, matchScore } from '../logic';
import { seedSearchData } from './searchData';

describe('S-B3 search logic', () => {
  it('normalises vehicle and document numbers (spaces, slashes, dashes, case)', () => {
    expect(normalize('UK06 AB-1234')).toBe('uk06ab1234');
    expect(normalize('PLX/GRN/26-27/0001')).toBe('plxgrn26270001');
  });

  it('scores document-number matches above vehicle and party matches; every token must match', () => {
    const fields = [{ text: 'PLX/SR/26-27/0007', weight: 'doc' as const }, { text: 'UK06AB1234', weight: 'vehicle' as const }, { text: 'Gupta Traders', weight: 'party' as const }];
    expect(matchScore(['0007'], fields)).toBeGreaterThan(matchScore(['1234'], fields));
    expect(matchScore(['1234'], fields)).toBeGreaterThan(matchScore(['gupta'], fields));
    expect(matchScore(['gupta', '1234'], fields)).toBeGreaterThan(0);
    expect(matchScore(['gupta', '9999'], fields)).toBe(0);
  });
});

describe('S-B3 search service', () => {
  it('TC-SB3-02 search("1234") groups Receipts, Gate Passes, Lots, SOs, Invoices, Parties; matches vehicle no., doc no. and party name', () => {
    seedSearchData();
    const r = search('1234');
    const labels = r.groups.map((g) => g.label);
    for (const g of ['Receipts', 'Gate Passes', 'Lots', 'SOs', 'Invoices', 'Parties']) expect(labels).toContain(g);
    const hit = (label: string) => r.groups.find((g) => g.label === label)!.hits;
    expect(hit('Receipts')[0].title).toBe('PLX/SR/26-27/0001'); // by vehicle UK06AB1234
    expect(hit('Gate Passes')[0].title).toBe('PLX/GPI/26-27/0001');
    expect(hit('Lots')[0].title).toBe('PLX/LOT/26-27/1234'); // by doc no.
    expect(hit('Parties')[0].title).toBe('Gupta Traders'); // by mobile
    // by party name
    const byName = search('himalaya');
    expect(byName.groups.find((g) => g.label === 'SOs')!.hits[0].title).toBe('PLX/SO/26-27/0001');
    expect(byName.groups.find((g) => g.label === 'Parties')!.hits[0].title).toBe('Himalaya Cement Works');
    // every hit carries a navigable path
    for (const g of r.groups) for (const h of g.hits) expect(h.path).toMatch(/^\//);
  });

  it('TC-SB3-04 search in PLX returns no PLM records', () => {
    seedSearchData();
    const r = search('1234');
    const all = r.groups.flatMap((g) => g.hits.map((h) => h.title));
    expect(all.some((t) => t.startsWith('PLM/'))).toBe(false);
    expect(all).not.toContain('Laminator Buyer 1234');
    asRole('PH', 'PLM');
    const m = search('1234');
    expect(m.groups.flatMap((g) => g.hits.map((h) => h.title))).toContain('PLM/SO/26-27/1234');
  });

  it('results respect role access: Gate Security does not see invoices, SOs or bills', () => {
    seedSearchData();
    asRole('GS', 'PLX');
    const r = search('1234');
    const labels = r.groups.map((g) => g.label);
    expect(labels).not.toContain('Invoices');
    expect(labels).not.toContain('SOs');
    expect(labels).not.toContain('GRNs');
  });

  it('GRN detail path and screens from the visible nav', () => {
    seedSearchData();
    const r = search('GRN/26-27/0001');
    const g = r.groups.find((x) => x.label === 'GRNs')!;
    expect(g.hits[0]).toMatchObject({ title: 'PLX/GRN/26-27/0001', path: '/procurement/grn/grn_t1' });
    const s = search('yield');
    expect(s.groups.find((x) => x.label === 'Screens')!.hits.map((h) => h.path)).toContain('/reports/yield');
    asRole('GS', 'PLX');
    expect(search('yield').groups.find((x) => x.label === 'Screens')).toBeUndefined();
  });

  it('empty query lists screens only; nothing matches → no groups', () => {
    seedSearchData();
    const e = search('');
    expect(e.groups.map((g) => g.label)).toEqual(['Screens']);
    transact(() => undefined);
    expect(search('zzzz-nothing').groups).toEqual([]);
  });
});
