import type { Metadata } from "next";
import { requireRole } from "@/lib/auth";
import { PageHeader } from "@/components/ui";
import { getImportContext } from "./context";
import { ImportForm } from "./import-form";

export const metadata: Metadata = { title: "Bulk import" };

export default async function AdminImportPage() {
  await requireRole("MASTER_ADMIN", "CATALOG_ADMIN");
  const ctx = await getImportContext();

  return (
    <>
      <PageHeader
        title="Bulk import products"
        subtitle="Add many products at once from a Google Sheet, with one photo per product or per colour. Imported products go live straight away."
        actions={
          <a
            href="/admin/import/template"
            className="rounded-lg border border-brand px-4 py-2 text-sm font-medium text-brand hover:bg-brand-soft"
          >
            ⬇ Download template
          </a>
        }
      />

      <ol className="mb-6 list-decimal space-y-1.5 rounded-xl border border-border bg-surface p-4 pl-9 text-sm">
        <li>
          Download the template and open it in Google Sheets (<b>File → Import → Upload</b>), or copy its header row into
          your own sheet.
        </li>
        <li>
          Add <b>one row per colour or size</b>. Rows with the same category and product name become one product.
          Leave Colour empty if there is only one. If the rows have different <b>Size</b>s, each size gets its own
          price and stock.
        </li>
        <li>
          <b>Made by us</b>: <code>Yes</code> if we make it in our workshop (customers can order it even when none is in
          stock), <code>No</code> if it&apos;s bought in, e.g. imported (orderable only while in stock). For Yes, put the{" "}
          <b>Days to make</b> one (empty = 15). Fill these on the product&apos;s first row.
        </li>
        <li>
          In the <b>Image</b> column, write the photo&apos;s file name, e.g. <code>sofa-blue.jpg</code>. For more than
          one photo, separate the names with <code>;</code>. Every product needs at least one photo, at least 600 px
          wide; the first one is the main photo.
        </li>
        <li>
          In Google Sheets choose <b>File → Download → Comma-separated values (.csv)</b>, then select that file and all
          the photos below.
        </li>
      </ol>

      <ImportForm
        branches={ctx.branches}
        categories={ctx.categories}
        existing={ctx.existing}
      />
    </>
  );
}
