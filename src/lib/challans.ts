import "server-only";
import { db } from "./db";
import { toNumber } from "./format";

export type ChallanView = {
  id: string;
  challanNo: string;
  status: "IN_TRANSIT" | "RECEIVED";
  purpose: "SOLD_AT_BRANCH" | "STOCK_TRANSFER";
  createdAt: string;
  updatedAt: string;
  from: { id: string; name: string; address: string; phone: string | null };
  to: { id: string; name: string; address: string; phone: string | null };
  vehicleNo: string;
  driverName: string;
  driverPhone: string | null;
  driverDetails: string | null;
  notes: string | null;
  createdBy: string;
  receivedBy: string | null;
  receivedAt: string | null;
  items: { id: string; productName: string; colorName: string; sku: string; quantity: number; unitPrice: number }[];
};

export async function getChallan(id: string): Promise<ChallanView | null> {
  const c = await db.deliveryChallan.findUnique({
    where: { id },
    include: {
      fromBranch: true,
      toBranch: true,
      createdBy: { select: { name: true } },
      receivedBy: { select: { name: true } },
      items: { orderBy: { sortOrder: "asc" } },
    },
  });
  if (!c) return null;
  const branch = (b: typeof c.fromBranch) => ({ id: b.id, name: b.name, address: b.address, phone: b.phone });
  return {
    id: c.id,
    challanNo: c.challanNo,
    status: c.status,
    purpose: c.purpose,
    createdAt: c.createdAt.toISOString(),
    updatedAt: c.updatedAt.toISOString(),
    from: branch(c.fromBranch),
    to: branch(c.toBranch),
    vehicleNo: c.vehicleNo,
    driverName: c.driverName,
    driverPhone: c.driverPhone,
    driverDetails: c.driverDetails,
    notes: c.notes,
    createdBy: c.createdBy.name,
    receivedBy: c.receivedBy?.name ?? null,
    receivedAt: c.receivedAt?.toISOString() ?? null,
    items: c.items.map((i) => ({
      id: i.id,
      productName: i.productName,
      colorName: i.colorName,
      sku: i.sku,
      quantity: i.quantity,
      unitPrice: toNumber(i.unitPrice),
    })),
  };
}

/** Challans for a branch (sent or received), or all when branchId is null. */
export async function listChallans(branchId: string | null, direction: "out" | "in" | "all") {
  const where =
    branchId === null
      ? {}
      : direction === "out"
        ? { fromBranchId: branchId }
        : direction === "in"
          ? { toBranchId: branchId }
          : { OR: [{ fromBranchId: branchId }, { toBranchId: branchId }] };
  const rows = await db.deliveryChallan.findMany({
    where,
    include: {
      fromBranch: { select: { name: true } },
      toBranch: { select: { name: true } },
      createdBy: { select: { name: true } },
      items: { select: { quantity: true, unitPrice: true } },
    },
    orderBy: { createdAt: "desc" },
    take: 200,
  });
  return rows.map((c) => ({
    id: c.id,
    challanNo: c.challanNo,
    status: c.status,
    purpose: c.purpose,
    createdAt: c.createdAt,
    receivedAt: c.receivedAt,
    fromBranchId: c.fromBranchId,
    toBranchId: c.toBranchId,
    from: c.fromBranch.name,
    to: c.toBranch.name,
    vehicleNo: c.vehicleNo,
    driverName: c.driverName,
    createdBy: c.createdBy.name,
    pieces: c.items.reduce((a, i) => a + i.quantity, 0),
    amount: c.items.reduce((a, i) => a + i.quantity * toNumber(i.unitPrice), 0),
  }));
}

export async function countIncomingInTransit(branchId: string) {
  return db.deliveryChallan.count({ where: { toBranchId: branchId, status: "IN_TRANSIT" } });
}
