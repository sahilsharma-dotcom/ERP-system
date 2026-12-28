import type { PlantCode } from '@/types';

/**
 * Client branding (S-B1). ONE place for logo, colours and legal identity.
 * Open Question #1: the client's logo and hex colours are pending, so `logo` is null
 * (a neutral monogram renders) and the palette is our proposal.
 * GSTINs are PLACEHOLDERS, not the client's real registrations.
 */
export interface PlantBrand {
  legalName: string;
  shortName: string;
  division: 'Recycling' | 'Packaging';
  tagline: string;
  address: string;
  city: string;
  stateCode: string;
  gstin: string;
  phone: string;
  email: string;
  bank: { name: string; account: string; ifsc: string; branch: string };
}

export interface ThemeConfig {
  groupName: string;
  /** URL/import of the client logo (SVG/PNG). null → neutral placeholder monogram. */
  logo: string | null;
  /** Brand colours as hex; applied as CSS variables on :root. */
  primary: string;
  accent: string;
  plants: Record<PlantCode, PlantBrand>;
}

export const theme: ThemeConfig = {
  groupName: 'Pashupati Group',
  logo: null,
  primary: '#0f766e',
  accent: '#f59e0b',
  plants: {
    PLX: {
      legalName: 'Pashupati Polytex Pvt. Ltd.',
      shortName: 'Pashupati Polytex',
      division: 'Recycling',
      tagline: 'Recycling, Kashipur',
      address: 'Plot 12, Industrial Area, Bazpur Road, Kashipur, Udham Singh Nagar, Uttarakhand 244713',
      city: 'Kashipur',
      stateCode: '05',
      gstin: '05AAACP0000A1Z5',
      phone: '+91 5947 000000',
      email: 'accounts.polytex@example.in',
      bank: { name: 'Demo Bank', account: 'XXXX XXXX 1234', ifsc: 'DEMO0000123', branch: 'Kashipur' },
    },
    PLM: {
      legalName: 'Pashupati Laminators Pvt. Ltd.',
      shortName: 'Pashupati Laminators',
      division: 'Packaging',
      tagline: 'Packaging, Kashipur',
      address: 'Plot 14, Industrial Area, Bazpur Road, Kashipur, Udham Singh Nagar, Uttarakhand 244713',
      city: 'Kashipur',
      stateCode: '05',
      gstin: '05AAACP0000B1Z3',
      phone: '+91 5947 000001',
      email: 'accounts.laminators@example.in',
      bank: { name: 'Demo Bank', account: 'XXXX XXXX 5678', ifsc: 'DEMO0000123', branch: 'Kashipur' },
    },
  },
};

const hexToRgb = (hex: string): string => {
  const h = hex.replace('#', '');
  const n = parseInt(h.length === 3 ? h.split('').map((c) => c + c).join('') : h, 16);
  return `${(n >> 16) & 255} ${(n >> 8) & 255} ${n & 255}`;
};

/** Write brand colours to CSS variables on :root (TC-SB1-03). */
export function applyTheme(t: ThemeConfig = theme, root: HTMLElement = document.documentElement): void {
  root.style.setProperty('--primary', t.primary);
  root.style.setProperty('--primary-rgb', hexToRgb(t.primary));
  root.style.setProperty('--accent', t.accent);
  root.style.setProperty('--accent-rgb', hexToRgb(t.accent));
}
