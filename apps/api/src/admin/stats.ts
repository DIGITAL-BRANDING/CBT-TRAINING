import { PrismaClient, Role } from '@prisma/client';

/** Figures for the dashboard. Money and user totals are only worked out for administrators. */
export async function dashboardStats(db: PrismaClient, role: Role) {
  const since = new Date(Date.now() - 30 * 24 * 3600 * 1000);
  const [questions, books, news, newsDrafts, helpOpen, ordersToReview] = await Promise.all([
    db.question.count({ where: { status: 'PUBLISHED' } }),
    db.book.count({ where: { published: true } }),
    db.educationNews.count({ where: { status: 'PUBLISHED', isVerified: true, OR: [{ expiresAt: null }, { expiresAt: { gt: new Date() } }] } }),
    db.educationNews.count({ where: { status: 'DRAFT' } }),
    db.assistRequest.count({ where: { status: { in: ['SUBMITTED', 'IN_PROGRESS'] } } }),
    db.serviceOrder.count({ where: { status: { in: ['REVIEW', 'PENDING'] } } }),
  ]);
  const content = { questions, books, news, newsDrafts, helpOpen, ordersToReview };
  if (role !== Role.ADMIN) return { role, ...content };

  const weekStart = new Date();
  weekStart.setUTCHours(0, 0, 0, 0);
  weekStart.setUTCDate(weekStart.getUTCDate() - 6);
  const [students, sessions, teachersPending, disputes, wallets, paid, earned, funded, recentUsers, recent] = await Promise.all([
    db.user.count({ where: { role: 'STUDENT' } }),
    db.examSession.count({ where: { startedAt: { gte: since } } }),
    db.teacherProfile.count({ where: { status: 'PENDING' } }),
    db.lessonRequest.count({ where: { status: 'DISPUTED' } }),
    db.wallet.aggregate({ _sum: { balanceKobo: true } }),
    db.walletTransaction.aggregate({ _sum: { amountKobo: true }, where: { kind: 'SERVICE_PURCHASE', status: 'COMPLETED', createdAt: { gte: since } } }),
    db.walletTransaction.aggregate({ _sum: { amountKobo: true }, where: { kind: 'EARNING', status: 'COMPLETED', createdAt: { gte: since } } }),
    db.walletTransaction.aggregate({ _sum: { amountKobo: true }, where: { kind: 'FUNDING', status: 'COMPLETED', createdAt: { gte: since } } }),
    db.user.findMany({ where: { createdAt: { gte: weekStart } }, select: { createdAt: true } }),
    db.walletTransaction.findMany({ orderBy: { createdAt: 'desc' }, take: 8, select: { id: true, description: true, amountKobo: true, status: true, kind: true, createdAt: true } }),
  ]);
  const signups = Array.from({ length: 7 }, (_, i) => {
    const day = new Date(weekStart.getTime() + i * 24 * 3600 * 1000).toISOString().slice(0, 10);
    return { day, count: recentUsers.filter(u => u.createdAt.toISOString().slice(0, 10) === day).length };
  });
  return {
    role, ...content, students, sessions, teachersPending, disputes, signups, recent,
    walletsKobo: wallets._sum.balanceKobo || 0,
    paymentsKobo: paid._sum.amountKobo || 0,
    teacherEarningsKobo: earned._sum.amountKobo || 0,
    fundedKobo: funded._sum.amountKobo || 0,
  };
}

/** Detailed operating figures used by the AdminJS reports page. Money is returned in kobo. */
export async function operationalReports(db: PrismaClient, role: Role) {
  if (role !== Role.ADMIN) return { role, error: 'Only administrators can view operational reports.' };
  const since = new Date(Date.now() - 30 * 24 * 3600 * 1000);
  const staleBefore = new Date(Date.now() - 30 * 60 * 1000);
  const [
    students, sessions, submittedSessions, questions, books, news,
    walletBalance, funding, servicePayments, payouts, ledgerGroups, transactionGroups,
    serviceOrders, staleFunding, recent, ledgerAccountIds, ledgerTransactions, ledgerEntries,
  ] = await Promise.all([
    db.user.count({ where: { role: 'STUDENT' } }),
    db.examSession.count({ where: { startedAt: { gte: since } } }),
    db.examSession.count({ where: { status: 'SUBMITTED', submittedAt: { gte: since } } }),
    db.question.count({ where: { status: 'PUBLISHED' } }),
    db.book.count({ where: { published: true } }),
    db.educationNews.count({ where: { status: 'PUBLISHED', isVerified: true, OR: [{ expiresAt: null }, { expiresAt: { gt: new Date() } }] } }),
    db.wallet.aggregate({ _sum: { balanceKobo: true } }),
    db.walletTransaction.aggregate({ _sum: { amountKobo: true }, where: { kind: 'FUNDING', status: 'COMPLETED', createdAt: { gte: since } } }),
    db.walletTransaction.aggregate({ _sum: { amountKobo: true }, where: { kind: 'SERVICE_PURCHASE', status: 'COMPLETED', createdAt: { gte: since } } }),
    db.walletTransaction.aggregate({ _sum: { amountKobo: true }, where: { kind: 'PAYOUT', status: 'COMPLETED', createdAt: { gte: since } } }),
    db.walletTransaction.groupBy({ by: ['kind'], where: { status: 'COMPLETED' }, _sum: { amountKobo: true } }),
    db.walletTransaction.groupBy({ by: ['kind', 'status'], where: { createdAt: { gte: since } }, _count: { _all: true }, _sum: { amountKobo: true } }),
    db.serviceOrder.groupBy({ by: ['kind', 'status'], _count: { _all: true } }),
    db.walletTransaction.count({ where: { kind: 'FUNDING', status: { in: ['PENDING', 'PROCESSING', 'REVIEW'] }, createdAt: { lt: staleBefore } } }),
    db.walletTransaction.findMany({ orderBy: { createdAt: 'desc' }, take: 12,
      select: { id: true, description: true, amountKobo: true, kind: true, status: true, reference: true, providerReference: true, createdAt: true } }),
    db.ledgerAccount.findMany({ where: { walletId: { not: null } }, select: { id: true } }),
    db.ledgerTransaction.count({ where: { status: 'POSTED' } }),
    db.ledgerEntry.count(),
  ]);
  const ledger = Object.fromEntries(ledgerGroups.map(row => [row.kind, row._sum.amountKobo || 0]));
  const ledgerBalanceKobo = (ledger.FUNDING || 0) + (ledger.EARNING || 0) - (ledger.SERVICE_PURCHASE || 0) - (ledger.PAYOUT || 0);
  const walletBalanceKobo = walletBalance._sum.balanceKobo || 0;
  const walletAccountIds = ledgerAccountIds.map(account => account.id);
  const walletLedgerGroups = walletAccountIds.length
    ? await db.ledgerEntry.groupBy({ by: ['side'], where: { accountId: { in: walletAccountIds } }, _sum: { amountKobo: true } })
    : [];
  const walletLedgerBalanceKobo = walletLedgerGroups.reduce((total, row) => total + (row.side === 'CREDIT' ? 1 : -1) * (row._sum.amountKobo || 0), 0);
  return {
    role, generatedAt: new Date().toISOString(), since: since.toISOString(),
    students, sessions, submittedSessions, questions, books, news,
    walletBalanceKobo, ledgerBalanceKobo, balanceDifferenceKobo: walletBalanceKobo - ledgerBalanceKobo,
    walletLedgerBalanceKobo,
    walletLedgerDifferenceKobo: walletBalanceKobo - walletLedgerBalanceKobo,
    ledgerTransactions,
    ledgerEntries,
    fundedKobo: funding._sum.amountKobo || 0,
    servicePaymentsKobo: servicePayments._sum.amountKobo || 0,
    payoutsKobo: payouts._sum.amountKobo || 0,
    transactionGroups, serviceOrders, staleFunding, recent,
  };
}
