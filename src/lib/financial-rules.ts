import { Prisma } from "@prisma/client";
import { z } from "zod";
import { date, id, money, note, requireRule, short, zero } from "./rules";

export const nonnegative = money.refine(value => value.gte(0), "Enter a nonnegative amount");
export const positive = money.refine(value => value.gt(0), "Enter a positive amount");
export const payrollStatuses = ["PENDING", "PAID", "CANCELLED"] as const;
export const billingStatuses = ["UNPAID", "PARTIALLY_PAID", "PAID", "OVERDUE"] as const;
export const payrollInput = z.object({
  assignmentId: id, worker: short, designation: short, periodStart: date, periodEnd: date,
  basis: z.enum(["DAILY", "FIXED"]), rate: positive, days: nonnegative.refine(value => value.lte(366)),
  overtime: nonnegative, allowances: nonnegative, deductions: nonnegative,
  paidOn: z.union([date, z.literal("")]), reference: z.union([short, z.literal("")]),
  status: z.enum(["PENDING", "PAID"]),
});
export const billingInput = z.object({
  projectId: id, requestId: id, description: short, billedOn: date, dueOn: date, amount: positive,
});
export const collectionInput = z.object({
  requestId: id, paidOn: date, amount: positive, method: short, reference: short, remarks: note,
});

export function payrollAmounts(input: Pick<z.output<typeof payrollInput>, "basis" | "rate" | "days" | "overtime" | "allowances" | "deductions">) {
  requireRule(input.basis !== "DAILY" || input.days.gt(0), "Daily payroll requires working days.");
  const base = (input.basis === "DAILY" ? input.rate.mul(input.days) : input.rate)
    .toDecimalPlaces(2, Prisma.Decimal.ROUND_HALF_UP);
  const gross = base.add(input.overtime).add(input.allowances);
  const net = gross.sub(input.deductions);
  requireRule(net.gte(0) && gross.lte("9999999999999999.99"), "Payroll exceeds the supported range or deductions exceed gross pay.");
  return { gross, net };
}

export function manilaToday(now = new Date()) {
  return new Date(new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Manila" }).format(now) + "T00:00:00Z");
}

export function billingBalance(amount: Prisma.Decimal, payments: { amount: Prisma.Decimal }[], dueOn: Date, today = manilaToday()) {
  const collected = payments.reduce((sum, payment) => sum.add(payment.amount), zero);
  const outstanding = amount.sub(collected);
  const status = outstanding.lte(0) ? "PAID" : dueOn < today ? "OVERDUE" : collected.gt(0) ? "PARTIALLY_PAID" : "UNPAID";
  return { collected, outstanding, status };
}

export function utilizationFor(actual: Prisma.Decimal, budget: Prisma.Decimal) {
  return budget.isZero() ? null : actual.div(budget).mul(100);
}
