import type { Metadata } from "next";
import Link from "next/link";
import { requireRole } from "@/lib/auth";
import { formatBytes } from "@/lib/format";
import { getPhotoStorage, type Amount } from "@/lib/photo-cleanup";
import { PageHeader, Section, Stat, StatGrid, Table, Td } from "@/components/ui";
import { DeleteOldPhotos } from "./delete-button";

export const metadata: Metadata = { title: "Photo storage" };
export const maxDuration = 60; // deleting many photos takes a while

const count = (a: Amount) => `${a.files} photo${a.files === 1 ? "" : "s"}`;

export default async function PhotoStoragePage() {
  await requireRole("MASTER_ADMIN");
  const { total, originals, clearable, clearTotal, kept } = await getPhotoStorage();
  const keptRows: [string, Amount][] = [
    ["Product not approved yet", kept.notPublished],
    ["A catalog photo is missing", kept.incomplete],
    ["Seller's photo is used as the catalog photo", kept.usedAsCatalog],
  ];

  return (
    <>
      <PageHeader
        title="Photo storage"
        subtitle={
          <>
            Sellers&apos; full-size photos are deleted by themselves when the catalog admin publishes the product. Any left over from
            before can be deleted here. This never changes the photos on the website. Back to <Link href="/admin/home" className="text-brand hover:underline">Website settings</Link>.
          </>
        }
      />
      <StatGrid>
        <Stat label="All photos" value={formatBytes(total.bytes)} hint={count(total)} />
        <Stat label="Sellers' full-size photos" value={formatBytes(originals.bytes)} hint={count(originals)} />
        <Stat label="Can be deleted" value={formatBytes(clearTotal.bytes)} hint={count(clearTotal)} />
      </StatGrid>
      <DeleteOldPhotos files={clearTotal.files} bytes={clearTotal.bytes} size={formatBytes(clearTotal.bytes)} />
      <Section title="Approved products with old photos" empty={clearable.length === 0}>
        <Table head={["Product", "SKU", "Old photos", "Size"]}>
          {clearable.map((p) => (
            <tr key={p.productId}>
              <Td className="font-medium">
                <Link href={`/catalog/products/${p.productId}`} className="hover:text-brand">{p.name}</Link>
              </Td>
              <Td>{p.sku}</Td>
              <Td className="tabular-nums">{p.paths.length}</Td>
              <Td className="tabular-nums">{formatBytes(p.bytes)}</Td>
            </tr>
          ))}
        </Table>
      </Section>
      <Section title="Full-size photos that are kept">
        <Table head={["Why", "Photos", "Size"]}>
          {keptRows.map(([why, a]) => (
            <tr key={why}>
              <Td>{why}</Td>
              <Td className="tabular-nums">{a.files}</Td>
              <Td className="tabular-nums">{formatBytes(a.bytes)}</Td>
            </tr>
          ))}
        </Table>
      </Section>
    </>
  );
}
