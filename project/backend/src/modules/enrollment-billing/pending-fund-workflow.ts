import type { Prisma } from '@prisma/client';

export async function lockPendingFund(tx: Prisma.TransactionClient, fundId: string) {
  await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtext(${'pending-fund:' + fundId}))`;
}

export function resolvePendingFundTasks(
  tx: Prisma.TransactionClient,
  receiptCode: string,
  studentId: string,
  result: string,
) {
  return tx.actionTask.updateMany({
    where: {
      taskType: 'PENDING_FUND_FOLLOWUP',
      referenceCode: receiptCode,
      studentId,
      status: { in: ['OPEN', 'IN_PROGRESS'] },
    },
    data: { status: 'RESOLVED', latestContactResult: result },
  });
}
