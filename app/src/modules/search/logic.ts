/** S-B3 global search: pure matching helpers. */

/** Lower-case and strip everything but letters/digits, so "UK06 AB-1234" ≈ "uk06ab1234" and "PLX/GRN/26-27/0001" ≈ "plxgrn26270001". */
export const normalize = (s: string | undefined | null): string => (s ?? '').toLowerCase().replace(/[^a-z0-9]/g, '');

export const tokenize = (q: string): string[] => q.trim().split(/\s+/).map(normalize).filter(Boolean);

export type FieldWeight = 'doc' | 'vehicle' | 'party' | 'other';
export interface SearchField { text: string | undefined | null; weight: FieldWeight }

const WEIGHT: Record<FieldWeight, number> = { doc: 60, vehicle: 45, party: 30, other: 15 };

/**
 * 0 when any token is missing from every field; otherwise a score that favours document numbers, then vehicles,
 * then party names, with bonuses for exact / suffix / prefix matches (people type the tail of a doc number).
 */
export function matchScore(tokens: string[], fields: SearchField[]): number {
  if (!tokens.length) return 0;
  const norm = fields.map((f) => ({ t: normalize(f.text), w: WEIGHT[f.weight] }));
  let score = 0;
  for (const tok of tokens) {
    let best = 0;
    for (const f of norm) {
      if (!f.t || !f.t.includes(tok)) continue;
      let s = f.w;
      if (f.t === tok) s += 30;
      else if (f.t.endsWith(tok)) s += 15;
      else if (f.t.startsWith(tok)) s += 10;
      best = Math.max(best, s);
    }
    if (!best) return 0;
    score += best;
  }
  return score;
}

/** Highlight helper: split `text` into [before, match, after] for the first token found (case-insensitive, raw text). */
export function highlight(text: string, query: string): [string, string, string] {
  const tok = query.trim().split(/\s+/).filter(Boolean).sort((a, b) => b.length - a.length)[0];
  if (!tok) return [text, '', ''];
  const i = text.toLowerCase().indexOf(tok.toLowerCase());
  if (i < 0) return [text, '', ''];
  return [text.slice(0, i), text.slice(i, i + tok.length), text.slice(i + tok.length)];
}
