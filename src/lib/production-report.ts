import "server-only";
import { db } from "./db";
import { istDate } from "./attendance";
import { addDays, weekStartOf } from "./allowance";

export type ProductionPeriod = "day" | "week";

/** Start of today / of this week (Sunday), in Indian time. */
function periodStart(period: ProductionPeriod) {
  const today = istDate();
  return new Date(`${period === "day" ? today : weekStartOf(today)}T00:00:00+05:30`);
}

/**
 * The production day (or week) worked out for the supervisor to send the owner: orders received and made
 * ready, what is pending or late, semi-finished pieces added and converted, labours and staff present.
 */
export async function getProductionReport(period: ProductionPeriod) {
  const from = periodStart(period);
  const since = { gte: from };
  const todayStart = new Date(`${istDate()}T00:00:00+05:30`);

  const [received, made, started, pending, late, flagged, nextDue, semiMoves, semiNow, labours, staff, present] = await Promise.all([
    db.productionOrder.aggregate({ where: { createdAt: since }, _count: true, _sum: { quantity: true } }),
    db.productionOrder.findMany({
      where: { status: "COMPLETED", completedAt: since },
      select: { quantity: true, product: { select: { name: true, category: { select: { name: true } } } } },
      orderBy: { completedAt: "asc" },
    }),
    db.productionOrder.count({ where: { startedAt: since } }),
    db.productionOrder.aggregate({ where: { status: { not: "COMPLETED" } }, _count: true, _sum: { quantity: true } }),
    db.productionOrder.count({ where: { status: { not: "COMPLETED" }, targetDate: { lt: todayStart } } }),
    db.productionOrder.count({ where: { status: "FLAGGED" } }),
    db.productionOrder.findFirst({ where: { status: { not: "COMPLETED" } }, orderBy: { targetDate: "asc" }, select: { targetDate: true, product: { select: { name: true } } } }),
    db.semiFinishedMove.findMany({ where: { createdAt: since }, select: { kind: true, change: true } }),
    db.semiFinishedItem.aggregate({ where: { active: true }, _count: true, _sum: { quantity: true } }),
    db.labour.aggregate({ where: { active: true }, _count: true, _sum: { weeklyAllowance: true } }),
    db.user.count({ where: { role: "PRODUCTION", status: "ACTIVE" } }),
    db.attendance.count({ where: { date: istDate(), user: { role: "PRODUCTION" } } }),
  ]);

  // Made ready, grouped by category: "Cots × 2, Sofas × 1".
  const byCategory = new Map<string, number>();
  for (const m of made) byCategory.set(m.product.category.name, (byCategory.get(m.product.category.name) ?? 0) + m.quantity);

  return {
    from,
    received: { orders: received._count, pieces: received._sum.quantity ?? 0 },
    made: { orders: made.length, pieces: made.reduce((n, m) => n + m.quantity, 0), categories: [...byCategory].map(([name, qty]) => ({ name, qty })) },
    started,
    pending: { orders: pending._count, pieces: pending._sum.quantity ?? 0, late, flagged, next: nextDue ? { date: nextDue.targetDate, name: nextDue.product.name } : null },
    semi: {
      added: semiMoves.filter((m) => m.kind === "ADDED").reduce((n, m) => n + m.change, 0),
      converted: semiMoves.filter((m) => m.kind === "CONVERTED").reduce((n, m) => n - m.change, 0),
      items: semiNow._count,
      pieces: semiNow._sum.quantity ?? 0,
    },
    labours: { count: labours._count, weekly: labours._sum.weeklyAllowance ?? 0 },
    staff: { total: staff, present },
    weekEnd: addDays(weekStartOf(istDate()), 6),
  };
}
export type ProductionReport = Awaited<ReturnType<typeof getProductionReport>>;
