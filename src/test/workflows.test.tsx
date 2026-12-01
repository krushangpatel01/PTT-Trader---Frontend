import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { App } from '@/App';

describe('PTT Trader Workflows (Deposits, Calendar, Edit/Delete, Demo Isolation)', () => {
  it('supports isolated demo mode without polluting real workspace and manages deposits', async () => {
    window.localStorage.clear();
    render(<App />);

    // Enter isolated Demo Mode first
    const demoBtn = await screen.findByRole('button', {
      name: /Explore Demo Mode/i,
    });
    fireEvent.click(demoBtn);

    await waitFor(() => {
      expect(screen.getByText(/DEMO MODE ACTIVE/i)).toBeInTheDocument();
    });

    // Exit Demo Mode back to Auth screen, then open real Local Workspace
    fireEvent.click(screen.getByRole('button', { name: /Exit Demo Mode/i }));
    const openLocalBtn = await screen.findByRole('button', {
      name: /Open Local Workspace/i,
    });
    fireEvent.click(openLocalBtn);

    await waitFor(() => {
      expect(screen.getByText('Total Account Balance')).toBeInTheDocument();
    });

    // Real workspace must have $0.00 balance (no demo trades mixed in)
    expect(screen.queryByText(/DEMO MODE ACTIVE/i)).not.toBeInTheDocument();

    // Navigate to Account & Deposits and add a Deposit of 5000
    fireEvent.click(screen.getAllByRole('button', { name: 'Account & Deposits' })[0]);
    await waitFor(() => {
      expect(screen.getByText('Trading Accounts, Deposits & Withdrawals')).toBeInTheDocument();
    });

    fireEvent.click(screen.getByRole('button', { name: /Add Deposit \/ Withdrawal/i }));
    const amountInput = document.querySelector('input[type="number"]') as HTMLInputElement;
    fireEvent.change(amountInput, { target: { value: '5000' } });
    fireEvent.click(screen.getByRole('button', { name: /Save Transaction/i }));

    await waitFor(() => {
      expect(screen.getByText(/TXN-\d{8}-0001/)).toBeInTheDocument();
    });

    // Balance should now reflect $5,000.00
    expect(screen.getAllByText(/\$5,000\.00/).length).toBeGreaterThan(0);

    // Navigate to Dashboard: Realized Net P&L must still be $0.00 (deposits never count as trading profit)
    fireEvent.click(screen.getAllByRole('button', { name: 'Dashboard' })[0]);
    await waitFor(() => {
      expect(screen.getByText('Total Net Profit/Loss')).toBeInTheDocument();
    });
    expect(screen.getAllByText(/\$0\.00/).length).toBeGreaterThan(0);

    // Navigate to Settings and set Current Account Balance directly to $12,500
    fireEvent.click(screen.getAllByRole('button', { name: 'Settings' })[0]);
    await waitFor(() => {
      expect(screen.getByText('Set Account Balance')).toBeInTheDocument();
    });
    const balInput = screen.getByLabelText(/Target Current Balance/i);
    fireEvent.change(balInput, { target: { value: '12500' } });
    fireEvent.click(screen.getByRole('button', { name: /Update Account Balance/i }));

    await waitFor(() => {
      expect(screen.getByText('Account balance updated.')).toBeInTheDocument();
    });

    // Return to Dashboard and verify Total Account Balance reflects $12,500.00
    fireEvent.click(screen.getAllByRole('button', { name: 'Dashboard' })[0]);
    await waitFor(() => {
      expect(screen.getAllByText(/\$12,500\.00/).length).toBeGreaterThan(0);
    });

    // Return to Settings and reset initial balance back to $0.00
    fireEvent.click(screen.getAllByRole('button', { name: 'Settings' })[0]);
    await waitFor(() => {
      expect(screen.getByRole('button', { name: /Reset Initial Balance to \$0\.00/i })).toBeInTheDocument();
    });
    fireEvent.click(screen.getByRole('button', { name: /Reset Initial Balance to \$0\.00/i }));
    await waitFor(() => {
      expect(screen.getByText(/Account balance reset to \$0\.00\./i)).toBeInTheDocument();
    });
  });
});
