import { describe, expect, it } from 'vitest';
import { screen, waitFor } from '@testing-library/react';
import { useLocation } from 'react-router-dom';
import { renderWithApp } from '@/test/helpers';
import { SearchLauncher } from '../CommandPalette';
import { seedSearchData } from './searchData';

function Where() {
  return <div data-testid="where">{useLocation().pathname}</div>;
}

describe('S-B3 command palette', () => {
  it('TC-SB3-01 Ctrl+K opens the palette with the input focused; Esc closes it', async () => {
    const { user } = renderWithApp(<SearchLauncher />);
    expect(screen.queryByTestId('command-palette')).not.toBeInTheDocument();
    await user.keyboard('{Control>}k{/Control}');
    const input = await screen.findByPlaceholderText(/search vehicle no/i);
    await waitFor(() => expect(input).toHaveFocus());
    await user.keyboard('{Escape}');
    await waitFor(() => expect(screen.queryByTestId('command-palette')).not.toBeInTheDocument());
    // Cmd+K (Mac) and the top-bar button also open it
    await user.keyboard('{Meta>}k{/Meta}');
    expect(await screen.findByTestId('command-palette')).toBeInTheDocument();
    await user.keyboard('{Escape}');
    await user.click(screen.getByTestId('global-search'));
    expect(await screen.findByTestId('command-palette')).toBeInTheDocument();
  });

  it('TC-SB3-03 selecting "PLX/GRN/26-27/0001" navigates to that GRN', async () => {
    seedSearchData();
    const { user } = renderWithApp(<><SearchLauncher /><Where /></>);
    await user.keyboard('{Control>}k{/Control}');
    await user.type(await screen.findByPlaceholderText(/search vehicle no/i), 'GRN/26-27/0001');
    const opt = await screen.findByRole('option', { name: /PLX\/GRN\/26-27\/0001/ });
    await user.click(opt);
    await waitFor(() => expect(screen.getByTestId('where')).toHaveTextContent('/procurement/grn/grn_t1'));
    expect(screen.queryByTestId('command-palette')).not.toBeInTheDocument();
  });

  it('groups results and supports keyboard selection (Enter opens the first hit)', async () => {
    seedSearchData();
    const { user } = renderWithApp(<><SearchLauncher /><Where /></>);
    await user.keyboard('{Control>}k{/Control}');
    await user.type(await screen.findByPlaceholderText(/search vehicle no/i), '1234');
    expect(await screen.findByText('Gate Passes')).toBeInTheDocument();
    expect(screen.getByText('Receipts')).toBeInTheDocument();
    await waitFor(() => expect(screen.getAllByRole('option')[0]).toHaveAttribute('data-selected', 'true'));
    await user.keyboard('{Enter}');
    await waitFor(() => expect(screen.getByTestId('where')).toHaveTextContent('/procurement/receipts/sr_t1'));
  });

  it('shows an empty state when nothing matches', async () => {
    const { user } = renderWithApp(<SearchLauncher />);
    await user.keyboard('{Control>}k{/Control}');
    await user.type(await screen.findByPlaceholderText(/search vehicle no/i), 'zzqx');
    expect(await screen.findByTestId('search-empty')).toHaveTextContent('No matches');
  });
});
