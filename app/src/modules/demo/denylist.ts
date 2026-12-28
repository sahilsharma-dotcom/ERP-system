/**
 * S-B0 data rule: customer / dealer / supplier names are generic. No real brands may appear anywhere in the demo data
 * (Agent brief "Data rules"). Matched case-insensitively on word boundaries.
 */
export const BRAND_DENYLIST: string[] = [
  'Asian Paints', 'IFFCO', 'Reliance', 'PepsiCo', 'Pepsi', 'Coca-Cola', 'UltraTech', 'Ambuja', 'Dalmia', 'Shree Cement', 'JK Cement',
  'Birla', 'Tata', 'Adani', 'Hindustan Unilever', 'Nestle', 'Nestlé', 'Parle', 'Amul', 'Dabur', 'Patanjali', 'Britannia', 'Haldiram',
  'Bisleri', 'Kinley', 'Chambal Fertilisers', 'Coromandel', 'Indorama', 'Welspun', 'Raymond', 'Godrej', 'Mahindra', 'Bajaj',
  'Nirma', 'Ganesha Ecosphere', 'Alok Industries', 'Uflex', 'Jindal', 'Wonder Cement', 'Ramco', 'Prism Johnson', 'Kribhco',
];

const esc = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

/** Every denylisted brand found in a piece of data (any JSON-serialisable value). */
export function findBrands(data: unknown): string[] {
  const text = typeof data === 'string' ? data : JSON.stringify(data);
  return BRAND_DENYLIST.filter((b) => new RegExp(`(^|[^\\p{L}])${esc(b)}($|[^\\p{L}])`, 'iu').test(text));
}
