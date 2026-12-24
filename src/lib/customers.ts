import "server-only";
import type { Prisma } from "@prisma/client";
import { db } from "./db";
import { toNumber } from "./format";

export type CustomerRow = {
  id: string;
  name: string;
  mobile: string;
  email: string;
  address: string;
  city: string;
  area: string; // nearby place given at website sign-up
  /** The customer's website account, if they created one (null: no account). */
  account: { userId: string; hasPassword: boolean } | null;
  quotations: number;
  invoices: number;
  websiteOrders: number;
  enquiries: number;
  billed: number; // invoice totals, cancelled ones left out
  paid: number;
  balance: number;
  firstSeen: Date;
  lastActivity: Date;
};

/** Every customer with what they've bought and owe. q searches name, mobile, city and address. */
export async function listCustomers(q: string, take = 2000): Promise<CustomerRow[]> {
  const s = q.trim();
  const where: Prisma.CustomerWhereInput = s
    ? {
        OR: [
          { name: { contains: s, mode: "insensitive" } },
          { mobile: { contains: s.replace(/\D/g, "") || s } },
          { city: { contains: s, mode: "insensitive" } },
          { address: { contains: s, mode: "insensitive" } },
          { area: { contains: s, mode: "insensitive" } },
        ],
      }
    : {};
  const customers = await db.customer.findMany({
    where,
    orderBy: { createdAt: "desc" },
    take,
    include: {
      _count: { select: { quotations: true, bookings: true, webOrders: true, enquiries: true } },
      user: { select: { id: true, passwordHash: true } },
    },
  });
  const ids = customers.map((c) => c.id);
  if (ids.length === 0) return [];

  const [money, lastQuote, lastWeb] = await Promise.all([
    db.booking.groupBy({
      by: ["customerId"],
      where: { customerId: { in: ids }, status: { not: "CANCELLED" } },
      _sum: { agreedAmount: true, advancePaid: true, balanceDue: true },
      _max: { createdAt: true },
    }),
    db.quotation.groupBy({ by: ["customerId"], where: { customerId: { in: ids } }, _max: { createdAt: true } }),
    db.webOrder.groupBy({ by: ["customerId"], where: { customerId: { in: ids } }, _max: { createdAt: true } }),
  ]);
  const moneyOf = new Map(money.map((m) => [m.customerId, m]));
  const quoteAt = new Map(lastQuote.map((m) => [m.customerId, m._max.createdAt]));
  const webAt = new Map(lastWeb.map((m) => [m.customerId, m._max.createdAt]));

  return customers.map((c) => {
    const m = moneyOf.get(c.id);
    const times = [c.createdAt, m?._max.createdAt, quoteAt.get(c.id), webAt.get(c.id)].filter((d): d is Date => d instanceof Date);
    return {
      id: c.id,
      name: c.name,
      mobile: c.mobile,
      email: c.email ?? "",
      address: c.address ?? "",
      city: c.city ?? "",
      area: c.area ?? "",
      account: c.user ? { userId: c.user.id, hasPassword: Boolean(c.user.passwordHash) } : null,
      quotations: c._count.quotations,
      invoices: c._count.bookings,
      websiteOrders: c._count.webOrders,
      enquiries: c._count.enquiries,
      billed: toNumber(m?._sum.agreedAmount ?? 0),
      paid: toNumber(m?._sum.advancePaid ?? 0),
      balance: toNumber(m?._sum.balanceDue ?? 0),
      firstSeen: c.createdAt,
      lastActivity: new Date(Math.max(...times.map((d) => d.getTime()))),
    };
  });
}
