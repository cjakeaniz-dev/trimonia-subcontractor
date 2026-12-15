import { Prisma } from "@prisma/client";
import { zero } from "./rules";

const lineFinance = {
  quantity: true, unitPrice: true, receipts: { select: { quantity: true } },
} satisfies Prisma.PurchaseLineSelect;
type LineFinance = Prisma.PurchaseLineGetPayload<{ select: typeof lineFinance }>;
function unreceived(line: LineFinance) {
  return line.receipts.reduce((quantity, receipt) => quantity.sub(receipt.quantity), line.quantity);
}
const lineValue = (quantity: Prisma.Decimal, price: Prisma.Decimal) =>
  quantity.mul(price).toDecimalPlaces(2, Prisma.Decimal.ROUND_HALF_UP);

export async function purchaseCommitment(tx: Prisma.TransactionClient, assignmentId: string) {
  const lines = await tx.purchaseLine.findMany({
    where: { order: { assignmentId, status: "APPROVED" } }, select: lineFinance,
  });
  return lines.reduce((sum, line) => sum.add(lineValue(unreceived(line), line.unitPrice)), zero);
}
