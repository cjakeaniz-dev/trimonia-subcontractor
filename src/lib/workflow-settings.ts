import type { Prisma } from "@prisma/client";
import type { Actor } from "./access";

const defaultSettings = { budgetWarningPercent: 80, managerApprovalLimit: null };

export async function workflowSettings(tx: Prisma.TransactionClient) {
  return await tx.systemSettings.findUnique({ where: { id: 1 } }) ?? defaultSettings;
}

export function canReviewExpense(actor: Actor, amount: Prisma.Decimal, settings: { managerApprovalLimit: Prisma.Decimal | null }) {
  return actor.role === "ADMIN" || (actor.role === "MANAGER"
    && (settings.managerApprovalLimit === null || amount.lte(settings.managerApprovalLimit)));
}

export async function notifyUsers(tx: Prisma.TransactionClient, where: Prisma.UserWhereInput, title: string, href: string) {
  const recipients = await tx.user.findMany({ where: { AND: [{ isActive: true }, where] }, select: { id: true } });
  if (recipients.length) await tx.notification.createMany({ data: recipients.map(user => ({ userId: user.id, title, href })) });
}
