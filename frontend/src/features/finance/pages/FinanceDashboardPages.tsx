import React, { useState } from 'react';
import { IndianRupee, Plus, Receipt, RefreshCw, Scale, Wallet } from 'lucide-react';
import { toast } from 'sonner';
import { PageHeader } from '@/components/common';
import { ChartCard, DataTable, StatCard } from '@/components/dashboard';
import { InvoicePreviewCard } from '@/components/financial';
import { Badge, Button, Card, Input, Modal, Select, StatusBadge } from '@/components/ui';
import { UserProfileSettingsPage } from '@/pages/auth/AuthPages';
import { usePropertyStore } from '@/store/propertyStore';
import type { InvoiceRecord } from '@/types';
import { formatINR } from '@/utils';

export const FinanceOverviewPage: React.FC = () => {
  const { transactions, refunds } = usePropertyStore();
  const completed = transactions.filter((t) => t.status === 'COMPLETED');
  const totalRevenue = completed.filter((t) => t.type !== 'EXPENSE' && t.type !== 'REFUND').reduce((a, b) => a + b.amount, 0);
  const commissions = completed.filter((t) => t.type === 'COMMISSION').reduce((a, b) => a + b.amount, 0);
  const pendingCount = transactions.filter((t) => t.status === 'PENDING').length;

  const monthlyChart = [
    { month: 'Aug', revenueLakh: 28, expenseLakh: 4 },
    { month: 'Sep', revenueLakh: 36, expenseLakh: 5 },
    { month: 'Oct', revenueLakh: 44, expenseLakh: 6 },
    { month: 'Nov', revenueLakh: 49, expenseLakh: 5 },
    { month: 'Dec', revenueLakh: 58, expenseLakh: 7 },
  ];

  return (
    <div className="space-y-6">
      <PageHeader
        title="Finance & INR Treasury (Simulated)"
        subtitle="Fictional transaction ledger, invoices, commissions, and reconciliation. No real payments processed."
      />
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <StatCard title="Total Demo Revenue" value={formatINR(totalRevenue)} trend="+18%" icon={<IndianRupee className="h-5 w-5" />} />
        <StatCard title="Total Transactions" value={transactions.length} subtitle={`${pendingCount} pending`} icon={<Receipt className="h-5 w-5" />} accent="gold" />
        <StatCard title="Agent Commissions" value={formatINR(commissions)} icon={<Wallet className="h-5 w-5" />} accent="navy" />
        <StatCard title="Refund Requests" value={refunds.filter((r) => r.status === 'PENDING').length} subtitle="Awaiting review" icon={<RefreshCw className="h-5 w-5" />} accent="amber" />
      </div>
      <div className="grid gap-6 lg:grid-cols-2">
        <ChartCard
          title="Revenue Growth Trend (Rs. Lakh)"
          type="line"
          data={monthlyChart}
          xKey="month"
          series={[{ key: 'revenueLakh', label: 'Revenue (Lakh)', color: '#059669' }]}
        />
        <ChartCard
          title="Income vs Operating Expenses (Rs. Lakh)"
          data={monthlyChart}
          xKey="month"
          series={[
            { key: 'revenueLakh', label: 'Income', color: '#059669' },
            { key: 'expenseLakh', label: 'Expenses', color: '#F59E0B' },
          ]}
        />
      </div>
    </div>
  );
};

export const FinanceTransactionsPage: React.FC = () => {
  const { transactions, recordSimulatedPayment } = usePropertyStore();
  const [typeFilter, setTypeFilter] = useState('ALL');
  const [statusFilter, setStatusFilter] = useState('ALL');
  const [sandboxAmount, setSandboxAmount] = useState('150000');
  const [sandboxMethod, setSandboxMethod] = useState<'UPI' | 'CARD' | 'NETBANKING'>('UPI');

  const filtered = transactions.filter(
    (t) =>
      (typeFilter === 'ALL' || t.type === typeFilter) &&
      (statusFilter === 'ALL' || t.status === statusFilter),
  );

  return (
    <div className="space-y-6">
      <PageHeader title="Transaction Management & Gateway Sandbox" subtitle="Simulated bookings, rents, deposits, commissions, and sandbox test payments." />
      <Card className="flex flex-col justify-between gap-4 border-amber-200/70 bg-amber-50/40 sm:flex-row sm:items-center dark:border-amber-800/40 dark:bg-amber-950/20">
        <div>
          <Badge variant="gold">Payment Gateway Sandbox (Simulated)</Badge>
          <p className="mt-1 text-xs text-slate-600 dark:text-slate-300">
            Test Razorpay/UPI sandbox recording in INR without processing real funds.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <Input
            type="number"
            value={sandboxAmount}
            onChange={(e) => setSandboxAmount(e.target.value)}
            className="w-36"
            placeholder="INR Amount"
          />
          <Select value={sandboxMethod} onChange={(e) => setSandboxMethod(e.target.value as 'UPI' | 'CARD' | 'NETBANKING')} className="w-32">
            <option value="UPI">UPI Sandbox</option>
            <option value="CARD">Card Sandbox</option>
            <option value="NETBANKING">NetBanking</option>
          </Select>
          <Button
            variant="secondary"
            size="sm"
            onClick={() => {
              const res = recordSimulatedPayment({
                type: 'BOOKING',
                propertyTitle: 'Sandbox Demo Booking',
                payerId: 'buyer-001',
                payerName: 'Sandbox Demo User',
                payeeId: 'seller-001',
                payeeName: 'EstateHub Escrow (Demo)',
                amount: Number(sandboxAmount) || 50000,
                paymentMethod: sandboxMethod,
                description: 'Simulated payment gateway sandbox test',
              });
              if (res.ok) toast.success(res.message);
              else toast.error(res.message);
            }}
          >
            Simulate Gateway Payment
          </Button>
        </div>
      </Card>
      <DataTable
        data={filtered as unknown as Record<string, unknown>[]}
        exportFilename="estatehub-transactions"
        filters={
          <div className="flex gap-2">
            <Select value={typeFilter} onChange={(e) => setTypeFilter(e.target.value)} className="w-36">
              <option value="ALL">All Types</option>
              <option value="BOOKING">Booking</option>
              <option value="RENT">Rent</option>
              <option value="SECURITY_DEPOSIT">Deposit</option>
              <option value="COMMISSION">Commission</option>
              <option value="INSTALLMENT">Installment</option>
            </Select>
            <Select value={statusFilter} onChange={(e) => setStatusFilter(e.target.value)} className="w-36">
              <option value="ALL">All Status</option>
              <option value="COMPLETED">Completed</option>
              <option value="PENDING">Pending</option>
              <option value="FAILED">Failed</option>
            </Select>
          </div>
        }
        columns={[
          { key: 'referenceCode', header: 'Ref Code' },
          { key: 'type', header: 'Type', sortable: true },
          { key: 'payerName', header: 'Payer' },
          { key: 'amount', header: 'Amount', sortable: true, render: (r) => formatINR(Number(r.amount)) },
          { key: 'paymentMethod', header: 'Method' },
          { key: 'date', header: 'Date', sortable: true },
          { key: 'status', header: 'Status', render: (r) => <StatusBadge status={String(r.status)} /> },
        ]}
      />
    </div>
  );
};

export const FinanceInvoicesRefundsPage: React.FC = () => {
  const { invoices, refunds, createDemoInvoice, decideRefund } = usePropertyStore();
  const [previewInv, setPreviewInv] = useState<InvoiceRecord | null>(null);
  const [createOpen, setCreateOpen] = useState(false);
  const [clientName, setClientName] = useState('');
  const [propertyTitle, setPropertyTitle] = useState('Sovereign Sky Residences');
  const [amount, setAmount] = useState('250000');

  return (
    <div className="space-y-6">
      <PageHeader
        title="Invoices & Refund Requests"
        subtitle="Generate simulated GST invoices and process demo refund approvals."
        actions={
          <Button variant="secondary" onClick={() => setCreateOpen(true)}>
            <Plus className="h-4 w-4" /> Create Demo Invoice
          </Button>
        }
      />

      <DataTable
        data={invoices as unknown as Record<string, unknown>[]}
        exportFilename="estatehub-invoices"
        columns={[
          { key: 'invoiceNumber', header: 'Invoice #' },
          { key: 'clientName', header: 'Client', sortable: true },
          { key: 'propertyTitle', header: 'Property' },
          { key: 'totalAmount', header: 'Total (incl. GST)', render: (r) => formatINR(Number(r.totalAmount)) },
          { key: 'status', header: 'Status', render: (r) => <StatusBadge status={String(r.status)} /> },
          {
            key: 'preview',
            header: 'Preview',
            render: (r) => (
              <Button size="sm" variant="outline" onClick={() => setPreviewInv(r as unknown as InvoiceRecord)}>
                Preview
              </Button>
            ),
          },
        ]}
      />

      <Card className="space-y-3">
        <h3 className="font-bold">Refund Requests Queue</h3>
        <div className="space-y-2.5">
          {refunds.map((rf) => (
            <div
              key={rf.id}
              className="flex flex-col justify-between gap-3 rounded-xl border border-slate-100 p-3 text-xs sm:flex-row sm:items-center dark:border-slate-800"
            >
              <div>
                <p className="font-bold">{rf.userName} &bull; {formatINR(rf.amount)}</p>
                <p className="text-slate-500">{rf.propertyTitle} — {rf.reason}</p>
              </div>
              <div className="flex items-center gap-2">
                <StatusBadge status={rf.status} />
                {rf.status === 'PENDING' && (
                  <>
                    <Button
                      size="sm"
                      variant="secondary"
                      onClick={() => {
                        decideRefund(rf.id, 'APPROVED');
                        toast.success('Demo refund approved.');
                      }}
                    >
                      Approve
                    </Button>
                    <Button
                      size="sm"
                      variant="danger"
                      onClick={() => {
                        decideRefund(rf.id, 'REJECTED');
                        toast.success('Demo refund rejected.');
                      }}
                    >
                      Reject
                    </Button>
                  </>
                )}
              </div>
            </div>
          ))}
        </div>
      </Card>

      <Modal open={Boolean(previewInv)} onClose={() => setPreviewInv(null)} title="Invoice Preview">
        {previewInv && <InvoicePreviewCard {...previewInv} />}
      </Modal>

      <Modal open={createOpen} onClose={() => setCreateOpen(false)} title="Create Demo Invoice">
        <form
          onSubmit={(e) => {
            e.preventDefault();
            if (!clientName.trim()) return;
            createDemoInvoice({
              clientName: clientName.trim(),
              propertyTitle,
              amount: Number(amount) || 100000,
              dueDate: '2027-01-30',
            });
            toast.success('Simulated invoice created.');
            setClientName('');
            setCreateOpen(false);
          }}
          className="space-y-3"
        >
          <Input placeholder="Client Name *" value={clientName} onChange={(e) => setClientName(e.target.value)} />
          <Input placeholder="Property Title" value={propertyTitle} onChange={(e) => setPropertyTitle(e.target.value)} />
          <Input type="number" placeholder="Base Amount (INR)" value={amount} onChange={(e) => setAmount(e.target.value)} />
          <Button type="submit" variant="secondary" className="w-full">Generate Invoice</Button>
        </form>
      </Modal>
    </div>
  );
};

export const FinanceCommissionsExpensesPage: React.FC = () => {
  const transactions = usePropertyStore((s) => s.transactions);
  const commissions = transactions.filter((t) => t.type === 'COMMISSION');
  const expenses = transactions.filter((t) => t.type === 'EXPENSE');

  return (
    <div className="space-y-6">
      <PageHeader title="Agent Commissions & Platform Expenses" subtitle="Monitor brokerage payouts and operational cost ledgers." />
      <div className="grid gap-4 sm:grid-cols-2">
        <Card>
          <p className="text-xs text-slate-500">Total Brokerage Commissions</p>
          <p className="mt-1 text-2xl font-bold text-[#059669]">
            {formatINR(commissions.reduce((a, b) => a + b.amount, 0))}
          </p>
        </Card>
        <Card>
          <p className="text-xs text-slate-500">Recorded Platform Expenses</p>
          <p className="mt-1 text-2xl font-bold text-amber-600">
            {formatINR(expenses.reduce((a, b) => a + b.amount, 0))}
          </p>
        </Card>
      </div>
      <DataTable
        data={commissions as unknown as Record<string, unknown>[]}
        exportFilename="commission-payouts"
        columns={[
          { key: 'referenceCode', header: 'Ref' },
          { key: 'payeeName', header: 'Agent' },
          { key: 'propertyTitle', header: 'Property' },
          { key: 'amount', header: 'Amount', render: (r) => formatINR(Number(r.amount)) },
          { key: 'status', header: 'Status', render: (r) => <StatusBadge status={String(r.status)} /> },
        ]}
      />
    </div>
  );
};

export const FinanceReconciliationPage: React.FC = () => {
  const { transactions, toggleReconciled } = usePropertyStore();
  const matched = transactions.filter((t) => t.reconciled).length;
  const unmatched = transactions.length - matched;

  return (
    <div className="space-y-6">
      <PageHeader title="Financial Reconciliation" subtitle={`Matched: ${matched} | Unmatched Discrepancies: ${unmatched}`} />
      <DataTable
        data={transactions as unknown as Record<string, unknown>[]}
        columns={[
          { key: 'referenceCode', header: 'Ref Code' },
          { key: 'type', header: 'Category' },
          { key: 'amount', header: 'Amount', render: (r) => formatINR(Number(r.amount)) },
          {
            key: 'reconciled',
            header: 'Reconciliation Status',
            render: (r) => (
              <Badge variant={r.reconciled ? 'success' : 'warning'}>
                <Scale className="h-3 w-3" /> {r.reconciled ? 'Matched' : 'Unmatched'}
              </Badge>
            ),
          },
          {
            key: 'toggle',
            header: 'Action',
            render: (r) => (
              <Button
                size="sm"
                variant="outline"
                onClick={() => {
                  toggleReconciled(String(r.id));
                  toast.success('Reconciliation state updated.');
                }}
              >
                Toggle Match
              </Button>
            ),
          },
        ]}
      />
    </div>
  );
};

export const FinanceReportsPage: React.FC = () => {
  const transactions = usePropertyStore((s) => s.transactions);
  const byMethod = ['UPI', 'NEFT', 'RTGS', 'CARD', 'NETBANKING'].map((m) => ({
    method: m,
    volumeLakh: Math.round(
      transactions.filter((t) => t.paymentMethod === m).reduce((a, b) => a + b.amount, 0) / 100000,
    ),
  }));
  return (
    <div className="space-y-6">
      <PageHeader title="Financial Reports" subtitle="Payment method distribution, sales vs rental revenue, and CSV exports." />
      <ChartCard
        title="Volume by Payment Method (Rs. Lakh)"
        data={byMethod}
        xKey="method"
        series={[{ key: 'volumeLakh', label: 'Volume (Lakh)', color: '#059669' }]}
      />
    </div>
  );
};

export const FinanceSettingsPage: React.FC = () => <UserProfileSettingsPage />;
