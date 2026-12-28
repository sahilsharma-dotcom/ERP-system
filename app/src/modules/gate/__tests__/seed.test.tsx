import { render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { asRole, loadFixture } from '@/test/helpers';
import { getDb } from '@/store/db';
import { getApprovalType } from '@/modules/approvals/approval.registry';
import { approve } from '@/modules/approvals/service';
import * as s from '../service';

describe('gate seeds and GATE_PASS integration', () => {
  it('procurement fixture: PLX returnables incl. one overdue and one partly returned; no pending approvals added', () => {
    loadFixture('procurement');
    const rows = s.listReturnables();
    expect(rows.length).toBe(4);
    expect(rows.filter((r) => r.overdue)).toHaveLength(1);
    expect(rows.some((r) => r.status === 'PARTLY_RETURNED')).toBe(true);
    expect(Object.values(getDb().approvals).filter((a) => a.type === 'GATE_PASS')).toHaveLength(0);
    expect(s.summary().overdueReturnable).toBe(1);
  });

  it('laminators fixture: PLM returnables', () => {
    loadFixture('laminators');
    asRole('PH', 'PLM');
    expect(s.listReturnables()).toHaveLength(2);
  });

  it('demo fixture: a returnable waits in the PH inbox; approving it lets the gate mark it OUT', () => {
    loadFixture('demo');
    asRole('PH', 'PLX');
    const pend = Object.values(getDb().gatePasses).find((g) => g.type === 'RETURNABLE' && g.status === 'PENDING_APPROVAL')!;
    expect(pend).toBeDefined();
    approve(pend.approvalId!);
    asRole('GS', 'PLX');
    expect(s.markOut(pend.id).status).toBe('OUT');
  });

  it('the GATE_PASS approval detail renders a returnable pass', () => {
    asRole('SK');
    const gp = s.createReturnable({ party: 'Shree Engineering Works', items: [{ desc: 'Die 600mm', qty: 1, mark: 'D-17' }], purpose: 'Repair', expectedReturn: '2027-01-05' });
    const def = getApprovalType('GATE_PASS')!;
    const item = getDb().approvals[gp.approvalId!];
    render(<MemoryRouter>{def.renderDetail(item, { setFinalValues: () => {}, readOnly: false })}</MemoryRouter>);
    expect(screen.getByTestId('returnable-approval-detail')).toHaveTextContent('Die 600mm');
    expect(screen.getByText('Shree Engineering Works')).toBeInTheDocument();
  });
});
