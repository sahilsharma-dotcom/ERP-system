import { render, screen } from '@testing-library/react';
import { theme, applyTheme } from '../theme.config';
import { BrandLogo } from '@/components/BrandLogo';
import { Letterhead } from '@/components/print/Letterhead';
import { renderWithApp } from '@/test/helpers';

describe('S-B1 branding', () => {
  it('TC-SB1-01 config has logo, colours and per-plant identity', () => {
    expect(theme).toHaveProperty('logo');
    expect(theme.primary).toMatch(/^#[0-9a-f]{6}$/i);
    expect(theme.accent).toMatch(/^#[0-9a-f]{6}$/i);
    for (const p of ['PLX', 'PLM'] as const) {
      expect(theme.plants[p].legalName).toMatch(/Pvt\. Ltd\./);
      expect(theme.plants[p].address).toBeTruthy();
      expect(theme.plants[p].gstin).toHaveLength(15);
    }
  });

  it('TC-SB1-03 changing primary updates --primary on :root', () => {
    applyTheme({ ...theme, primary: '#123456' });
    expect(document.documentElement.style.getPropertyValue('--primary')).toBe('#123456');
    applyTheme(theme);
    expect(document.documentElement.style.getPropertyValue('--primary')).toBe(theme.primary);
  });

  it('TC-SB1-04 with no client logo a neutral placeholder renders (no broken image)', () => {
    render(<BrandLogo />);
    expect(screen.getByTestId('brand-logo')).toHaveAttribute('data-placeholder', 'true');
    expect(screen.queryByRole('img', { name: /logo/i })?.tagName).not.toBe('IMG');
  });

  it('TC-SB1-04 a configured logo renders as <img src>', () => {
    render(<BrandLogo src="/client-logo.svg" />);
    expect(screen.getByRole('img', { name: /Pashupati Group logo/ })).toHaveAttribute('src', '/client-logo.svg');
  });

  it('TC-SB1-02 login, top bar and letterhead all render the brand logo and legal name', async () => {
    const { unmount } = renderWithApp('/login', { session: null });
    expect(await screen.findAllByTestId('brand-logo')).not.toHaveLength(0);
    unmount();
    renderWithApp('/dashboard');
    expect(await screen.findByTestId('topbar')).toBeInTheDocument();
    expect(screen.getAllByTestId('brand-logo').length).toBeGreaterThan(0);
    render(<Letterhead plant="PLX" title="Purchase Order" docNo="PLX/PO/26-27/0001" date="2026-12-23" />);
    expect(screen.getByText('Pashupati Polytex Pvt. Ltd.')).toBeInTheDocument();
    expect(screen.getByText(/05AAACP0000A1Z5/)).toBeInTheDocument();
  });
});
