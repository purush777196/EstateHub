import { listAgentDeals } from './agentDeals.service.js';

const COMMISSION_RATE = 0.02;

export async function getAgentAnalytics(agentId: string) {
  const deals = await listAgentDeals(agentId);

  const totalDeals = deals.length;
  const completedDeals = deals.filter(d => d.stage === 'CLOSED').length;
  const activeDeals = deals.filter(d => d.stage !== 'CLOSED').length;

  const monthlyMap = new Map<string, { month: string; commission: number; deals: number }>();
  let totalEarnedCommission = 0;

  for (const deal of deals) {
    if (deal.stage !== 'CLOSED') continue;
    const commission = Math.round(Number(deal.proposedPrice) * COMMISSION_RATE * 100) / 100;
    totalEarnedCommission += commission;

    const month = new Date(deal.updatedAt).toISOString().slice(0, 7);
    const current = monthlyMap.get(month) ?? { month, commission: 0, deals: 0 };
    current.commission += commission;
    current.deals += 1;
    monthlyMap.set(month, current);
  }

  const monthlyCommissions = Array.from(monthlyMap.values()).sort((a, b) =>
    a.month.localeCompare(b.month),
  );

  return {
    summary: {
      totalDeals,
      completedDeals,
      activeDeals,
      totalEarnedCommission: Math.round(totalEarnedCommission * 100) / 100,
      commissionRatePercent: COMMISSION_RATE * 100,
    },
    monthlyCommissions,
  };
}
