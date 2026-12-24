import type { Metadata } from "next";
import Link from "next/link";
import { requireRole } from "@/lib/auth";
import { db } from "@/lib/db";
import { groupByRoom } from "@/lib/rooms";
import { SHOP_PRODUCT } from "@/lib/shop";
import { PageHeader } from "@/components/ui";
import { CategoryPhotoCard } from "./category-photo-card";
import { SizeList } from "./size-list";

export const metadata: Metadata = { title: "Category photos & sizes" };

export default async function AdminCategoriesPage() {
  await requireRole("MASTER_ADMIN");
  const categories = await db.category.findMany({
    orderBy: { sortOrder: "asc" },
    select: {
      id: true, name: true, slug: true, room: true, imageUrl: true,
      subcategories: { orderBy: { sortOrder: "asc" }, select: { id: true, name: true } },
      _count: { select: { products: { where: SHOP_PRODUCT } } },
      products: {
        where: SHOP_PRODUCT,
        orderBy: { createdAt: "desc" },
        take: 40,
        select: { name: true, images: { where: { isPrimary: true }, take: 1, select: { url: true } } },
      },
    },
  });
  const rooms = groupByRoom(categories);

  return (
    <>
      <PageHeader
        title="Category photos & sizes"
        subtitle={
          <>
            The pictures on the{" "}
            <Link href="/" target="_blank" className="text-brand hover:underline">home page</Link> “Shop by category” cards. Upload
            your own photo or pick one of the category&apos;s product photos. Square photos look best. The
            sizes are what sellers pick from in a custom order.
          </>
        }
      />
      <div className="space-y-8">
        {rooms.map((r) => (
          <section key={r.slug}>
            <h2 className="mb-3 text-lg font-semibold">{r.name}</h2>
            <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
              {r.categories.map((c) => {
                const options = c.products
                  .filter((p) => p.images[0])
                  .map((p) => ({ url: p.images[0].url, name: p.name }));
                return (
                  <CategoryPhotoCard
                    key={c.id}
                    category={{ id: c.id, name: c.name, count: c._count.products, imageUrl: c.imageUrl }}
                    automatic={options[0]?.url ?? null}
                    options={options}
                  >
                    <SizeList categoryId={c.id} sizes={c.subcategories} />
                  </CategoryPhotoCard>
                );
              })}
            </div>
          </section>
        ))}
      </div>
    </>
  );
}
