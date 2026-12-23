import { PrismaClient, Role } from '@prisma/client';

/** Figures for the dashboard. Money and user totals are only worked out for administrators. */
export async function dashboardStats(db: PrismaClient, role: Role) {
  const since = new Date(Date.now() - 30 * 24 * 3600 * 1000);
  const [questions, books, news, helpOpen, ordersToReview] = await Promise.all([
    db.question.count({ where: { status: 'PUBLISHED' } }),
    db.book.count({ where: { published: true } }),
    db.newsPost.count({ where: { published: true } }),
    db.assistRequest.count({ where: { status: { in: ['SUBMITTED', 'IN_PROGRESS'] } } }),
    db.serviceOrder.count({ where: { status: { in: ['REVIEW', 'PENDING'] } } }),
  ]);
  const content = { questions, books, news, helpOpen, ordersToReview };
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
