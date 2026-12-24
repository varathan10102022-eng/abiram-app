/**
 * Seeds the database with dummy data for local development.
 *
 * Dummy login numbers (OTP is DUMMY_OTP from .env, default 123456):
 *   9000000001  Master Admin
 *   9000000002  Product Catalog Admin
 *   9000000003  Sales Person - Onangudi
 *   9000000004  Sales Person - Aranthangi
 *   9000000005  Production Staff
 *   9000000006  Customer
 *   9000000007  Seller waiting for approval (login is blocked)
 *   9000000008  Suspended seller (login is blocked)
 *   9000000009  Accountant (all showrooms; attendance at Onangudi)
 *
 * Run with: npm run db:seed   (wipes existing data first)
 */
import { PrismaClient, Prisma } from "@prisma/client";

const prisma = new PrismaClient();
const D = (n: number) => new Prisma.Decimal(n);
const daysFromNow = (d: number) => new Date(Date.now() + d * 86_400_000);

async function wipe() {
  // Delete children before parents.
  await prisma.notification.deleteMany();
  await prisma.stockMovement.deleteMany();
  await prisma.deliveryChallanItem.deleteMany();
  await prisma.deliveryChallan.deleteMany();
  await prisma.delivery.deleteMany();
  await prisma.resourceRequest.deleteMany();
  await prisma.productionOrder.deleteMany();
  await prisma.customOrder.deleteMany();
  await prisma.bookingItem.deleteMany();
  await prisma.booking.deleteMany();
  await prisma.quotationItem.deleteMany();
  await prisma.quotation.deleteMany();
  await prisma.enquiry.deleteMany();
  await prisma.stock.deleteMany();
  await prisma.productImage.deleteMany();
  await prisma.mediaUpload.deleteMany();
  await prisma.stock.deleteMany();
  await prisma.productVariant.deleteMany();
  await prisma.product.deleteMany();
  await prisma.category.deleteMany();
  await prisma.offer.deleteMany();
  await prisma.customer.deleteMany();
  await prisma.otpCode.deleteMany();
  await prisma.user.deleteMany();
  await prisma.branch.deleteMany();
}

// SKUs created by this script. Anything else in the Product table is real data.
const SEED_SKUS = [
  "SOF-0001", "SOF-0002", "SOF-0003", "BED-0001", "BED-0002", "BED-0003",
  "DIN-0001", "DIN-0002", "WAR-0001", "WAR-0002", "OFF-0001", "TVU-0001",
];

async function main() {
  // Safety: this script deletes EVERYTHING. Refuse if real products have been added,
  // unless explicitly forced with SEED_FORCE=yes.
  const realProducts = await prisma.product.count({ where: { sku: { notIn: SEED_SKUS } } });
  if (realProducts > 0 && process.env.SEED_FORCE !== "yes") {
    console.error(
      `\nStopped: the database has ${realProducts} product(s) that did not come from the seed (real data).\n` +
        `Seeding would delete them. If you really want to wipe everything, run with SEED_FORCE=yes.\n`,
    );
    process.exit(1);
  }

  await wipe();

  // ── Branches
  const chennai = await prisma.branch.create({
    data: { name: "Onangudi", city: "Onangudi", address: "Onangudi" },
  });
  const coimbatore = await prisma.branch.create({
    data: { name: "Aranthangi", city: "Aranthangi", address: "Aranthangi" },
  });

  // ── Users (dummy mobile numbers)
  const admin = await prisma.user.create({
    data: { name: "Master Admin", mobile: "9000000001", role: "MASTER_ADMIN", status: "ACTIVE" },
  });
  const catalogAdmin = await prisma.user.create({
    data: { name: "Catalog Admin", mobile: "9000000002", role: "CATALOG_ADMIN", status: "ACTIVE" },
  });
  const sellerChennai = await prisma.user.create({
    data: { name: "Sales Person - Onangudi", mobile: "9000000003", role: "SELLER", status: "ACTIVE", branchId: chennai.id },
  });
  const sellerCbe = await prisma.user.create({
    data: { name: "Sales Person - Aranthangi", mobile: "9000000004", role: "SELLER", status: "ACTIVE", branchId: coimbatore.id },
  });
  const production = await prisma.user.create({
    data: { name: "Production Supervisor", mobile: "9000000005", role: "PRODUCTION", status: "ACTIVE" },
  });
  const customerUser = await prisma.user.create({
    data: { name: "Arun Kumar", mobile: "9000000006", role: "CUSTOMER", status: "ACTIVE" },
  });
  await prisma.user.create({
    data: { name: "New Seller (pending)", mobile: "9000000007", role: "SELLER", status: "PENDING", branchId: chennai.id },
  });
  await prisma.user.create({
    data: { name: "Old Seller (suspended)", mobile: "9000000008", role: "SELLER", status: "SUSPENDED", branchId: coimbatore.id },
  });
  await prisma.user.create({
    data: { name: "Accountant", mobile: "9000000009", role: "ACCOUNTANT", status: "ACTIVE", branchId: chennai.id },
  });

  // ── Customers
  const arun = await prisma.customer.create({
    data: { name: "Arun Kumar", mobile: "9000000006", address: "8 Lake View Road, Chennai", city: "Chennai", userId: customerUser.id },
  });
  const meena = await prisma.customer.create({
    data: { name: "Meena S", mobile: "9100000001", address: "22 RS Puram, Coimbatore", city: "Coimbatore" },
  });
  const karthik = await prisma.customer.create({
    data: { name: "Karthik R", mobile: "9100000002", address: "5 T Nagar, Chennai", city: "Chennai" },
  });

  // ── Categories
  const SIZES: Record<string, string[]> = {
    Sofas: ["1 seater", "2 seater", "3 seater", "3+1+1 set", "L shape"],
    Beds: ["Single 3 x 6½ ft", "Single 4 x 6½ ft", "Queen 5 x 6½ ft", "King 6 x 6½ ft", "Bunk"],
    "Dining Sets": ["4 seater", "6 seater", "8 seater"],
    Wardrobes: ["1 door", "2 door", "3 door", "4 door", "Sliding"],
    "Office Furniture": ["3 ft", "4 ft", "5 ft", "6 ft"],
    "TV Units": ["4 ft", "5 ft", "6 ft", "7 ft"],
  };
  const categoryNames = ["Sofas", "Beds", "Dining Sets", "Wardrobes", "Office Furniture", "TV Units"];
  const categories = Object.fromEntries(
    await Promise.all(
      categoryNames.map(async (name, i) => {
        const c = await prisma.category.create({
          data: {
            name, slug: name.toLowerCase().replace(/\s+/g, "-"), sortOrder: i,
            subcategories: { create: (SIZES[name] ?? []).map((s, k) => ({ name: s, sortOrder: k })) },
          },
        });
        return [name, c] as const;
      }),
    ),
  );

  // ── Products
  type P = {
    sku: string; name: string; cat: string; type: string; size: string; material: string;
    mrp: number; sell: number; min: number | null; status: "PUBLISHED" | "PENDING_REVIEW" | "RETURNED";
    by: string; colors: [name: string, hex: string, chennaiQty: number, coimbatoreQty: number][];
  };
  const productRows: P[] = [
    { sku: "SOF-0001", name: "Aria 3-Seater Fabric Sofa", cat: "Sofas", type: "3-seater", size: "210 x 90 x 85 cm", material: "Teak frame, fabric", mrp: 58000, sell: 49999, min: 45000, status: "PUBLISHED", by: sellerChennai.id, colors: [["Beige", "#d8c3a5", 4, 2], ["Slate grey", "#6f7378", 2, 1]] },
    { sku: "SOF-0002", name: "Milan L-Shape Sectional", cat: "Sofas", type: "L-shape", size: "280 x 180 x 85 cm", material: "Sheesham, leatherette", mrp: 92000, sell: 79999, min: 72000, status: "PUBLISHED", by: sellerCbe.id, colors: [["Brown", "#6b4226", 1, 0]] },
    { sku: "BED-0001", name: "Royal King Bed with Storage", cat: "Beds", type: "King", size: "200 x 180 cm", material: "Sheesham wood", mrp: 75000, sell: 64999, min: 60000, status: "PUBLISHED", by: sellerChennai.id, colors: [["Walnut", "#5c3a21", 0, 3]] },
    { sku: "BED-0002", name: "Nova Queen Bed", cat: "Beds", type: "Queen", size: "200 x 150 cm", material: "Engineered wood", mrp: 38000, sell: 31999, min: 29000, status: "PUBLISHED", by: sellerCbe.id, colors: [["White oak", "#e8dcc8", 5, 4], ["Walnut", "#5c3a21", 1, 2]] },
    { sku: "DIN-0001", name: "Heritage 6-Seater Dining Set", cat: "Dining Sets", type: "6-seater", size: "180 x 90 cm table", material: "Teak", mrp: 86000, sell: 74999, min: 70000, status: "PUBLISHED", by: sellerChennai.id, colors: [["Honey", "#c68e3f", 2, 1]] },
    { sku: "DIN-0002", name: "Cafe 4-Seater Dining Set", cat: "Dining Sets", type: "4-seater", size: "120 x 75 cm table", material: "Rubberwood", mrp: 32000, sell: 27499, min: 25000, status: "PUBLISHED", by: sellerCbe.id, colors: [["Natural", "#d9b98b", 6, 3]] },
    { sku: "WAR-0001", name: "Classic 3-Door Wardrobe", cat: "Wardrobes", type: "3-door", size: "150 x 60 x 210 cm", material: "Plywood, laminate", mrp: 54000, sell: 46999, min: 43000, status: "PUBLISHED", by: sellerChennai.id, colors: [["Wenge", "#3e2b20", 3, 2]] },
    { sku: "OFF-0001", name: "Executive Office Desk", cat: "Office Furniture", type: "Desk", size: "160 x 80 x 75 cm", material: "Engineered wood", mrp: 28000, sell: 23999, min: 22000, status: "PUBLISHED", by: sellerCbe.id, colors: [["Dark walnut", "#3f2a1d", 4, 5]] },
    { sku: "TVU-0001", name: "Floating TV Unit 180", cat: "TV Units", type: "Wall-mounted", size: "180 x 40 x 45 cm", material: "MDF, oak veneer", mrp: 22000, sell: 18999, min: 17500, status: "PUBLISHED", by: sellerChennai.id, colors: [["Oak", "#c8a46e", 7, 2]] },
    // Waiting for the catalog admin
    { sku: "SOF-0003", name: "Cozy Recliner (single)", cat: "Sofas", type: "1-seater recliner", size: "95 x 95 x 100 cm", material: "Leatherette", mrp: 36000, sell: 30999, min: null, status: "PENDING_REVIEW", by: sellerChennai.id, colors: [["Tan", "#b07a4a", 0, 0]] },
    { sku: "BED-0003", name: "Kids Bunk Bed", cat: "Beds", type: "Bunk", size: "195 x 95 cm", material: "Pine wood", mrp: 42000, sell: 35999, min: null, status: "PENDING_REVIEW", by: sellerCbe.id, colors: [["Blue / White", "#5b7fa6", 0, 0]] },
    { sku: "WAR-0002", name: "Sliding 2-Door Wardrobe", cat: "Wardrobes", type: "Sliding", size: "120 x 60 x 210 cm", material: "Plywood", mrp: 48000, sell: 41999, min: null, status: "RETURNED", by: sellerChennai.id, colors: [["Grey", "#8d8d8d", 0, 0]] },
  ];

  const products: Record<string, { id: string; variantId: string; mrp: number; sell: number }> = {};
  for (const r of productRows) {
    const p = await prisma.product.create({
      data: {
        sku: r.sku, name: r.name, categoryId: categories[r.cat].id, type: r.type, size: r.size,
        material: r.material, mrp: D(r.mrp), sellingPrice: D(r.sell),
        minSellingPrice: r.min === null ? null : D(r.min), status: r.status, submittedById: r.by,
        reviewedById: r.status === "PENDING_REVIEW" ? null : catalogAdmin.id,
        reviewNote: r.status === "RETURNED" ? "Photos are blurry — please re-upload with the doors open and closed." : null,
        publishedAt: r.status === "PUBLISHED" ? new Date() : null,
        description: `${r.name} in ${r.material.toLowerCase()}.`,
      },
    });
    // One variant per colour, each with its own stock per branch.
    let firstVariantId = "";
    for (const [i, [colorName, colorHex, chennaiQty, cbeQty]] of r.colors.entries()) {
      const v = await prisma.productVariant.create({
        data: {
          productId: p.id,
          sku: `${r.sku}-${colorName.replace(/[^a-z]/gi, "").slice(0, 3).toUpperCase()}`,
          colorName, colorHex, sortOrder: i,
          stock: {
            create: [
              { productId: p.id, branchId: chennai.id, quantity: chennaiQty },
              { productId: p.id, branchId: coimbatore.id, quantity: cbeQty },
            ],
          },
        },
      });
      firstVariantId ||= v.id;
    }
    products[r.sku] = { id: p.id, variantId: firstVariantId, mrp: r.mrp, sell: r.sell };
  }

  // ── Website offers (carousel)
  await prisma.offer.createMany({
    data: [
      { title: "Year-End Sale — up to 20% off", subtitle: "On sofas and dining sets, all branches", sortOrder: 0, endsAt: daysFromNow(30) },
      { title: "Free delivery within city limits", subtitle: "On orders above ₹25,000", sortOrder: 1 },
      { title: "Made to order in our own factory", subtitle: "Custom sizes and finishes available", sortOrder: 2 },
    ],
  });

  // ── Enquiries
  await prisma.enquiry.createMany({
    data: [
      { customerId: arun.id, productId: products["SOF-0001"].id, branchId: chennai.id, channel: "WHATSAPP", message: "Is this available in grey?", status: "QUOTED" },
      { guestName: "Guest visitor", guestMobile: "9100000099", productId: products["BED-0001"].id, channel: "INSTAGRAM", message: "Price for king size?", status: "NEW" },
      { customerId: meena.id, productId: products["DIN-0001"].id, branchId: coimbatore.id, channel: "SHOWROOM", status: "CONVERTED" },
      { customerId: karthik.id, productId: products["WAR-0001"].id, branchId: chennai.id, channel: "WEBSITE", status: "CONTACTED" },
    ],
  });

  // ── Quotation (sent, still valid)
  const q1 = await prisma.quotation.create({
    data: {
      serialNo: "QT-2026-00001", customerId: arun.id, sellerId: sellerChennai.id, branchId: chennai.id,
      validUntil: daysFromNow(5), status: "SENT", totalAmount: D(47000),
      items: { create: [{ productId: products["SOF-0001"].id, variantId: products["SOF-0001"].variantId, quantity: 1, mrp: D(58000), offerPrice: D(47000) }] },
    },
  });
  void q1;

  // ── Quotation accepted → booking that needs production
  const q2 = await prisma.quotation.create({
    data: {
      serialNo: "QT-2026-00002", customerId: meena.id, sellerId: sellerCbe.id, branchId: coimbatore.id,
      validUntil: daysFromNow(2), status: "ACCEPTED", totalAmount: D(72000),
      items: { create: [{ productId: products["DIN-0001"].id, variantId: products["DIN-0001"].variantId, quantity: 1, mrp: D(86000), offerPrice: D(72000) }] },
    },
  });
  const b1 = await prisma.booking.create({
    data: {
      bookingNo: "BK-2026-00001", quotationId: q2.id, customerId: meena.id, sellerId: sellerCbe.id, branchId: coimbatore.id,
      agreedAmount: D(72000), advancePaid: D(20000), balanceDue: D(52000), deliveryDate: daysFromNow(21), status: "IN_PRODUCTION",
      items: { create: [{ productId: products["DIN-0001"].id, variantId: products["DIN-0001"].variantId, quantity: 1, unitPrice: D(72000), fulfilment: "PRODUCTION" }] },
    },
  });
  const po1 = await prisma.productionOrder.create({
    data: {
      orderNo: "PO-2026-00001", bookingId: b1.id, productId: products["DIN-0001"].id, variantId: products["DIN-0001"].variantId, quantity: 1,
      specs: "Honey finish, cushion seats in maroon fabric", targetDate: daysFromNow(18), status: "IN_PROGRESS",
      progress: 40, assignedToId: production.id, startedAt: daysFromNow(-3),
    },
  });
  await prisma.resourceRequest.create({
    data: { productionOrderId: po1.id, requestedById: production.id, type: "WOOD", item: "Teak planks", quantity: "12 cft", status: "OPEN" },
  });

  // ── Booking waiting for production to accept
  const b2 = await prisma.booking.create({
    data: {
      bookingNo: "BK-2026-00002", customerId: karthik.id, sellerId: sellerChennai.id, branchId: chennai.id,
      agreedAmount: D(62000), advancePaid: D(15000), balanceDue: D(47000), deliveryDate: daysFromNow(25), status: "IN_PRODUCTION",
      items: { create: [{ productId: products["BED-0001"].id, variantId: products["BED-0001"].variantId, quantity: 1, unitPrice: D(62000), fulfilment: "PRODUCTION" }] },
    },
  });
  await prisma.productionOrder.create({
    data: {
      orderNo: "PO-2026-00002", bookingId: b2.id, productId: products["BED-0001"].id, variantId: products["BED-0001"].variantId, quantity: 1,
      specs: "Walnut finish, hydraulic storage", targetDate: daysFromNow(20), status: "PENDING_ACCEPTANCE",
    },
  });

  // ── Booking fulfilled from stock → delivery scheduled
  const b3 = await prisma.booking.create({
    data: {
      bookingNo: "BK-2026-00003", customerId: arun.id, sellerId: sellerChennai.id, branchId: chennai.id,
      agreedAmount: D(18000), advancePaid: D(18000), balanceDue: D(0), deliveryDate: daysFromNow(3), status: "READY_FOR_DELIVERY",
      items: { create: [{ productId: products["TVU-0001"].id, variantId: products["TVU-0001"].variantId, quantity: 1, unitPrice: D(18000), fulfilment: "STOCK" }] },
    },
  });
  await prisma.delivery.create({
    data: { bookingId: b3.id, scheduledDate: daysFromNow(3), address: arun.address! },
  });

  // ── Notifications
  await prisma.notification.createMany({
    data: [
      { userId: production.id, title: "New production order PO-2026-00002", body: "Royal King Bed — target in 20 days", link: "/production" },
      { userId: catalogAdmin.id, title: "2 products waiting for review", link: "/catalog" },
      { userId: admin.id, title: "1 seller waiting for approval", link: "/admin" },
      { userId: admin.id, title: "Resource request: Teak planks (12 cft)", link: "/admin" },
    ],
  });

  const counts = {
    branches: await prisma.branch.count(),
    users: await prisma.user.count(),
    products: await prisma.product.count(),
    bookings: await prisma.booking.count(),
  };
  console.log("Seeded:", counts);
}

main()
  .catch((e) => {
    console.error(e);
    process.exit(1);
  })
  .finally(() => prisma.$disconnect());
