import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { App } from '@/App';

describe('PTT Trader Application Integration', () => {
  it('renders auth screen, enters local workspace, navigates all 7 sections, and creates a trade', async () => {
    render(<App />);

    // Should render auth screen in local mode
    const openLocalBtn = await screen.findByRole('button', {
      name: /Open Local Workspace/i,
    });
    fireEvent.click(openLocalBtn);

    // Wait for Dashboard and Live Clock to appear
    await waitFor(() => {
      expect(screen.getByLabelText('Live UTC and India time clock')).toBeInTheDocument();
    });

    expect(screen.getByText('Total Account Balance')).toBeInTheDocument();
    expect(screen.getByText('Total Trading Days')).toBeInTheDocument();

    // Navigate through all 7 sidebar items
    const navNames = [
      'Trade Journal',
      'Import Trades',
      'Trading Calendar',
      'Analytics & Reports',
      'Account & Deposits',
      'Settings',
      'Dashboard',
    ];
    for (const label of navNames) {
      const buttons = screen.getAllByRole('button', { name: label });
      fireEvent.click(buttons[0]);
    }

    // Open Add Trade modal from header
    fireEvent.click(screen.getByRole('button', { name: /Add Trade/i }));
    await waitFor(() => {
      expect(screen.getByText('Add New Trade')).toBeInTheDocument();
    });

    // Fill required fields and save
    fireEvent.change(screen.getByLabelText(/Entry Price/i), { target: { value: '2650.00' } });
    fireEvent.change(screen.getByLabelText(/Exit Price/i), { target: { value: '2662.50' } });
    fireEvent.change(screen.getByLabelText(/Profit or Loss/i), { target: { value: '125.50' } });

    fireEvent.click(screen.getByRole('button', { name: /Save Trade/i }));

    // Verify modal closes and trade updates dashboard net P&L
    await waitFor(() => {
      expect(screen.queryByText('Add New Trade')).not.toBeInTheDocument();
    });
    expect(screen.getAllByText(/\+\s*\$125\.50/).length).toBeGreaterThan(0);

    // Switch to Trade Journal and confirm trade is listed
    fireEvent.click(screen.getAllByRole('button', { name: 'Trade Journal' })[0]);
    await waitFor(() => {
      expect(screen.getByText(/PTT-\d{8}-0001/)).toBeInTheDocument();
    });
  });
});
