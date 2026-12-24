import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { requireRole } from "@/lib/auth";
import { db } from "@/lib/db";
import { COMPANY } from "@/lib/company";
import { variantLabel } from "@/lib/variants";
import { BrandLogo } from "@/components/brand-logo";
import { PrintButton } from "@/components/print-button";
import { StatusBadge } from "@/components/ui";
import { ProductionControls } from "./production-controls";

export const metadata: Metadata = { title: "Job card" };

const day = new Intl.DateTimeFormat("en-IN", { dateStyle: "medium", timeZone: "Asia/Kolkata" });

export default async function ProductionOrderPage({ params }: PageProps<"/production/[id]">) {
  await requireRole("PRODUCTION", "MASTER_ADMIN");
  const { id } = await params;
  const o = await db.productionOrder.findUnique({
    where: { id },
    include: {
      product: { select: { customOrder: { select: { photos: { orderBy: [{ kind: "desc" }, { sortOrder: "asc" }], select: { id: true, url: true, kind: true } } } }, name: true, sku: true, material: true, size: true, type: true, images: { where: { isPrimary: true }, take: 1, select: { url: true } } } },
      variant: { select: { sku: true, colorName: true, sizeLabel: true } },
      assignedTo: { select: { name: true } },
      quotation: { select: { serialNo: true, customerName: true, customerMobile: true, branch: { select: { name: true } }, seller: { select: { name: true } } } },
      booking: { select: { bookingNo: true, branch: { select: { name: true } } } },
    },
  });
  if (!o) notFound();

  const branch = o.quotation?.branch.name ?? o.booking?.branch.name ?? "—";
  const overdue = o.status !== "COMPLETED" && o.targetDate < new Date();
  const label = o.variant ? variantLabel(o.variant) : "";
  const rows: [string, string][] = [
    ["Product", o.product.name],
    ["Colour / size", label || "Standard"],
    ["Code", o.variant?.sku ?? o.product.sku],
    ["Material", o.product.material ?? "—"],
    ["Size", o.product.size ?? "—"],
    ["Quantity", `${o.quantity} pc`],
  ];

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3 print:hidden">
        <Link href="/production" className="text-sm text-muted hover:underline">← All production orders</Link>
        <PrintButton />
      </div>

      <ProductionControls id={o.id} status={o.status} progress={o.progress} flagReason={o.flagReason} />

      {/* The job card */}
      <article className="mx-auto max-w-3xl rounded-2xl border border-border bg-white p-5 text-black shadow-sm md:p-8 print:max-w-none print:rounded-none print:border-0 print:p-0 print:shadow-none">
        <header className="flex flex-wrap items-start justify-between gap-4 border-b-2 border-black pb-4">
          <div>
            <BrandLogo className="h-14 w-auto" />
            <p className="mt-1 text-xs">{COMPANY.tagline} · Factory</p>
          </div>
          <div className="text-right">
            <p className="text-lg font-bold tracking-wide">JOB CARD</p>
            <p className="font-mono text-sm">{o.orderNo}</p>
            <p className="text-xs">Raised: {day.format(o.createdAt)}</p>
            <p className={`text-xs ${overdue ? "font-bold" : ""}`}>Target: {day.format(o.targetDate)}{overdue ? " (overdue)" : ""}</p>
            <div className="mt-1 print:hidden"><StatusBadge status={o.status} /></div>
          </div>
        </header>

        <section className="grid gap-4 py-4 sm:grid-cols-[minmax(0,1fr)_160px]">
          <table className="w-full text-sm">
            <tbody>
              {rows.map(([k, v]) => (
                <tr key={k} className="border-b border-gray-200">
                  <th className="w-36 py-2 pr-3 text-left font-medium text-gray-600">{k}</th>
                  <td className="py-2 font-medium">{v}</td>
                </tr>
              ))}
            </tbody>
          </table>
          {o.product.images[0] && (
            // eslint-disable-next-line @next/next/no-img-element -- photos served from /media
            <img src={o.product.images[0].url} alt="" className="h-40 w-40 rounded-lg border border-gray-200 object-cover" />
          )}
        </section>

        <section className="grid gap-3 border-y border-gray-300 py-4 text-sm sm:grid-cols-2">
          <div>
            <p className="text-xs uppercase text-gray-500">For</p>
            <p className="font-medium">{branch} showroom</p>
            {o.quotation && (
              <p>
                Proforma {o.quotation.serialNo} · {o.quotation.customerName ?? "Customer"}
                {o.quotation.customerMobile && ` · ${o.quotation.customerMobile}`}
              </p>
            )}
            {o.booking && <p>Booking {o.booking.bookingNo}</p>}
            {o.quotation?.seller && <p className="text-gray-600">Sales person: {o.quotation.seller.name}</p>}
          </div>
          <div>
            <p className="text-xs uppercase text-gray-500">Workshop</p>
            <p>Assigned to: {o.assignedTo?.name ?? "—"}</p>
            <p>Progress: {o.progress}%</p>
            {o.startedAt && <p>Started: {day.format(o.startedAt)}</p>}
            {o.completedAt && <p>Completed: {day.format(o.completedAt)}</p>}
          </div>
        </section>

        <section className="py-4 text-sm">
          <p className="text-xs uppercase text-gray-500">Instructions</p>
          <p className="mt-1 whitespace-pre-line">{o.specs ?? "As per catalogue."}</p>
          {o.flagReason && <p className="mt-2 font-medium">Problem noted: {o.flagReason}</p>}
        </section>

        {o.product.customOrder && (
          <section className="border-t border-gray-300 py-4 text-sm">
            <p className="text-xs uppercase text-gray-500">Signed measurements and customer&apos;s reference</p>
            <div className="mt-2 grid gap-3 sm:grid-cols-2">
              {o.product.customOrder.photos.map((p) => (
                <a key={p.id} href={p.url} target="_blank" rel="noreferrer" className="block break-inside-avoid">
                  {/* eslint-disable-next-line @next/next/no-img-element -- photos served from /media */}
                  <img src={p.url} alt="" className="max-h-96 w-full rounded-lg border border-gray-200 object-contain" />
                  <span className="mt-1 block text-xs text-gray-600">{p.kind === "MEASUREMENT" ? "Measurement sheet" : "Reference"}</span>
                </a>
              ))}
            </div>
          </section>
        )}

        <section className="py-2 text-sm">
          <p className="text-xs uppercase text-gray-500">Stages</p>
          <table className="mt-1 w-full border border-gray-300 text-left">
            <thead>
              <tr className="bg-gray-50">
                <th className="border border-gray-300 px-2 py-1.5">Stage</th>
                <th className="border border-gray-300 px-2 py-1.5">Done by</th>
                <th className="border border-gray-300 px-2 py-1.5">Date</th>
              </tr>
            </thead>
            <tbody>
              {["Wood cutting", "Frame / carpentry", "Polish / upholstery", "Quality check", "Packed for delivery"].map((s) => (
                <tr key={s}>
                  <td className="border border-gray-300 px-2 py-2">{s}</td>
                  <td className="border border-gray-300 px-2 py-2" />
                  <td className="border border-gray-300 px-2 py-2" />
                </tr>
              ))}
            </tbody>
          </table>
        </section>

        <footer className="mt-10 flex justify-between gap-6 text-xs">
          <div className="w-40 border-t border-black pt-1">Supervisor</div>
          <div className="w-40 border-t border-black pt-1 text-right">Quality check</div>
        </footer>
      </article>
    </div>
  );
}
