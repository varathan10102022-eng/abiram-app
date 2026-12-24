import type { Metadata } from "next";
import Link from "next/link";
import { requireRole } from "@/lib/auth";
import { db } from "@/lib/db";
import { formatDate, formatINR, humanize } from "@/lib/format";
import { PageHeader, Section, StatusBadge, Table, Td } from "@/components/ui";

export const metadata: Metadata = { title: "My account" };

export default async function AccountPage() {
  const user = await requireRole("CUSTOMER");

  const customer = await db.customer.findUnique({
    where: { userId: user.id },
    include: {
      enquiries: { include: { product: true }, orderBy: { createdAt: "desc" } },
      bookings: { include: { branch: true }, orderBy: { createdAt: "desc" } },
      webOrders: { include: { branch: true, _count: { select: { items: true } } }, orderBy: { createdAt: "desc" } },
    },
  });

  return (
    <>
      <PageHeader
        title={`Hello, ${user.name}`}
        subtitle={`Signed in as +91 ${user.mobile}`}
        actions={
          <Link href="/shop" className="rounded-lg bg-brand px-4 py-2 text-sm font-medium text-white hover:bg-brand-strong">
            Browse furniture
          </Link>
        }
      />

      <Section title="My website orders" empty={!customer?.webOrders.length}>
        <Table head={["Order no.", "Date", "Showroom", "Items", "Amount", "Status"]}>
          {customer?.webOrders.map((o) => (
            <tr key={o.id}>
              <Td className="font-mono">
                <Link href={`/order/${o.id}`} className="text-brand hover:underline">{o.orderNo}</Link>
              </Td>
              <Td>{formatDate(o.createdAt)}</Td>
              <Td>{o.branch.name}</Td>
              <Td>{o._count.items}</Td>
              <Td>{formatINR(o.totalAmount)}</Td>
              <Td><StatusBadge status={o.status} /></Td>
            </tr>
          ))}
        </Table>
      </Section>

      <Section title="My enquiries" empty={!customer?.enquiries.length}>
        <Table head={["Date", "Product", "Via", "Status"]}>
          {customer?.enquiries.map((e) => (
            <tr key={e.id}>
              <Td>{formatDate(e.createdAt)}</Td>
              <Td className="font-medium">{e.product?.name ?? "General enquiry"}</Td>
              <Td>{humanize(e.channel)}</Td>
              <Td><StatusBadge status={e.status} /></Td>
            </tr>
          ))}
        </Table>
      </Section>

      <Section title="My orders" empty={!customer?.bookings.length}>
        <Table head={["Booking no.", "Branch", "Amount", "Balance due", "Delivery", "Status"]}>
          {customer?.bookings.map((b) => (
            <tr key={b.id}>
              <Td className="font-mono">{b.bookingNo}</Td>
              <Td>{b.branch.name}</Td>
              <Td>{formatINR(b.agreedAmount)}</Td>
              <Td>{formatINR(b.balanceDue)}</Td>
              <Td>{formatDate(b.deliveryDate)}</Td>
              <Td><StatusBadge status={b.status} /></Td>
            </tr>
          ))}
        </Table>
      </Section>
    </>
  );
}
