import { screen, within, waitFor } from '@testing-library/react';
import { renderWithApp } from '@/test/helpers';
import { api } from '@/api';
import { getStock } from '@/lib/stock';
import { DOWNTIME_REASONS } from '@/types';
import { ShiftLogFormPage } from '../pages/ShiftLogFormPage';
import { seedBales } from './testData';

type User = ReturnType<typeof renderWithApp>['user'];

async function pickMachine(user: User, name = 'Wash Line 2') {
  const sel = await screen.findByLabelText('Machine');
  const opt = within(sel).getByRole('option', { name: new RegExp(`^${name}`) }) as HTMLOptionElement;
  await user.selectOptions(sel, opt.value);
  await screen.findByLabelText('Input material');
}

async function addWaste(user: User, n: number, type: string, kg: string, item?: string) {
  await user.click(screen.getByRole('button', { name: 'Add waste line' }));
  await user.selectOptions(screen.getByLabelText(`Waste type ${n}`), type);
  if (item) await user.selectOptions(screen.getByLabelText(`Waste item ${n}`), item);
  await user.type(screen.getByLabelText(`Waste kg ${n}`), kg);
}

async function enterStandard(user: User, labelsKg = '1100') {
  await pickMachine(user);
  await user.selectOptions(screen.getByLabelText('Input material'), 'PET_BALES|CLEAR');
  await user.type(screen.getByLabelText('Input kg'), '12400');
  await user.selectOptions(screen.getByLabelText('Output material'), 'PET_FLAKES|FLK_NATURAL');
  await user.type(screen.getByLabelText('Output kg'), '10250');
  await addWaste(user, 1, 'SELLABLE', labelsKg, 'SCRAP_LABELS_CAPS');
  await addWaste(user, 2, 'DISPOSAL', '750');
  await addWaste(user, 3, 'REUSABLE', '300', 'REUSABLE_PET');
}

describe('S-21 shift log form', () => {
  beforeEach(() => seedBales());

  it('TC-S21-10 defaults to today and the current shift (A at 10:00)', async () => {
    renderWithApp(<ShiftLogFormPage />, { role: 'SS' });
    expect(await screen.findByLabelText('Shift date')).toHaveValue('2026-12-23');
    expect(screen.getByRole('radio', { name: /Shift A/ })).toHaveAttribute('aria-checked', 'true');
    expect(screen.getByRole('radio', { name: /Shift B/ })).toHaveAttribute('aria-checked', 'false');
  });

  it('TC-S21-11 machine dropdown lists only PLX machines', async () => {
    renderWithApp(<ShiftLogFormPage />, { role: 'SS' });
    const sel = await screen.findByLabelText('Machine');
    await waitFor(() => expect(within(sel).getAllByRole('option').length).toBeGreaterThan(10));
    const texts = within(sel).getAllByRole('option').map((o) => o.textContent ?? '');
    expect(texts.some((t) => t.includes('Wash Line 2'))).toBe(true);
    expect(texts.some((t) => /Tape Line|Circular Loom/.test(t))).toBe(false);
  });

  it('TC-S21-12 Wash Line 2 inputs are Hot Wash inputs with Bale Yard stock', async () => {
    const { user } = renderWithApp(<ShiftLogFormPage />, { role: 'SS' });
    await pickMachine(user);
    const opts = within(screen.getByLabelText('Input material')).getAllByRole('option').map((o) => o.textContent);
    expect(opts).toEqual(expect.arrayContaining(['PET bottle bales — Clear PET', 'PET bottle bales — Green PET']));
    await user.selectOptions(screen.getByLabelText('Input material'), 'PET_BALES|CLEAR');
    expect(screen.getByTestId('available-stock')).toHaveTextContent('Bale Yard: 90,000 kg');
  });

  it('TC-S21-13 output options are flakes', async () => {
    const { user } = renderWithApp(<ShiftLogFormPage />, { role: 'SS' });
    await pickMachine(user);
    const opts = within(screen.getByLabelText('Output material')).getAllByRole('option').map((o) => o.textContent);
    expect(opts).toEqual(['rPET flakes — Natural flakes', 'rPET flakes — Green flakes', 'rPET flakes — Brown flakes']);
  });

  it('TC-S21-14 three waste lines, each with kg and a type selector', async () => {
    const { user } = renderWithApp(<ShiftLogFormPage />, { role: 'SS' });
    await pickMachine(user);
    for (let i = 0; i < 3; i++) await user.click(screen.getByRole('button', { name: 'Add waste line' }));
    for (const n of [1, 2, 3]) {
      expect(screen.getByLabelText(`Waste kg ${n}`)).toBeInTheDocument();
      const types = within(screen.getByLabelText(`Waste type ${n}`)).getAllByRole('option').map((o) => o.textContent);
      expect(types).toEqual(['Sellable scrap', 'Reusable', 'Disposal']);
    }
  });

  it('TC-S21-15 live yield 82.7% amber against 85%, unaccounted 0 kg', async () => {
    const { user } = renderWithApp(<ShiftLogFormPage />, { role: 'SS' });
    await enterStandard(user);
    const y = screen.getByTestId('live-yield');
    expect(y).toHaveTextContent('82.7%');
    expect(y).toHaveAttribute('data-band', 'AMBER');
    expect(screen.getByTestId('live-target')).toHaveTextContent('85%');
    expect(screen.getByTestId('unaccounted')).toHaveTextContent('0 kg');
  });

  it('TC-S21-16 unaccounted 350 kg makes the remark required and blocks submit', async () => {
    const { user } = renderWithApp(<ShiftLogFormPage />, { role: 'SS' });
    await enterStandard(user, '750'); // waste 750 + 750 + 300 = 1,800
    expect(screen.getByTestId('unaccounted')).toHaveTextContent('350 kg (2.8%)');
    const remark = screen.getByLabelText(/Remark/);
    expect(remark).toBeRequired();
    const submit = screen.getByRole('button', { name: 'Submit shift log' });
    expect(submit).toBeDisabled();
    await user.type(remark, 'Wet bales');
    expect(submit).toBeEnabled();
  });

  it('submits the standard log and posts stock', async () => {
    const { user } = renderWithApp(<ShiftLogFormPage />, { role: 'SS' });
    await enterStandard(user);
    await user.click(screen.getByRole('button', { name: 'Submit shift log' }));
    expect(await screen.findByText(/PLX\/LOT\/26-27\/0001/)).toBeInTheDocument();
    expect(getStock({ itemId: 'PET_BALES', gradeId: 'CLEAR', zoneId: 'PLX-BALE_YARD' })).toBe(77600);
    expect(await api.production.list()).toHaveLength(1);
  });

  it('TC-S21-17 numeric inputs use the decimal keypad', async () => {
    const { user } = renderWithApp(<ShiftLogFormPage />, { role: 'SS' });
    await pickMachine(user);
    expect(screen.getByLabelText('Input kg')).toHaveAttribute('inputmode', 'decimal');
    expect(screen.getByLabelText('Output kg')).toHaveAttribute('inputmode', 'decimal');
    expect(screen.getByTestId('sticky-submit').className).toContain('sticky');
  });
});

describe('S-22 downtime in the form', () => {
  beforeEach(() => seedBales());

  it('TC-S22-01 a downtime row has minutes, the 7 seeded reasons and a remark', async () => {
    const { user } = renderWithApp(<ShiftLogFormPage />, { role: 'SS' });
    await pickMachine(user);
    await user.click(screen.getByRole('button', { name: 'Add downtime' }));
    expect(screen.getByLabelText('Downtime minutes 1')).toBeInTheDocument();
    expect(screen.getByLabelText('Downtime remark 1')).toBeInTheDocument();
    const reasons = within(screen.getByLabelText('Downtime reason 1')).getAllByRole('option').map((o) => o.textContent);
    expect(reasons).toEqual([...DOWNTIME_REASONS]);
  });

  it('TC-S22-02 reason Other needs a remark', async () => {
    const { user } = renderWithApp(<ShiftLogFormPage />, { role: 'SS' });
    await enterStandard(user);
    await user.click(screen.getByRole('button', { name: 'Add downtime' }));
    await user.type(screen.getByLabelText('Downtime minutes 1'), '30');
    await user.selectOptions(screen.getByLabelText('Downtime reason 1'), 'Other');
    expect(screen.getByLabelText('Downtime remark 1')).toBeRequired();
    expect(screen.getByRole('button', { name: 'Submit shift log' })).toBeDisabled();
    await user.type(screen.getByLabelText('Downtime remark 1'), 'Belt slipped');
    expect(screen.getByRole('button', { name: 'Submit shift log' })).toBeEnabled();
  });
});
