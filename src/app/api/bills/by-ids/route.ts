import { NextRequest, NextResponse } from "next/server";
import { forbidden, legacyFilter, ownerFilter, sameOrigin } from "@/lib/access";
import { z } from "zod";
import { getPrisma } from "@/lib/prisma";
import { computeSplit } from "@/lib/split";
import { storageUnavailable } from "@/lib/storage";

export const runtime = "nodejs";

const bodySchema = z.object({
  ids: z.array(z.string().min(1).max(64)).max(500),
});

/**
 * Browser IDs are only hints for old read-only bookmarks.
 */
export async function POST(req: NextRequest) {
  const prisma = getPrisma();
  if (!prisma) return storageUnavailable();
  if (!sameOrigin(req)) return forbidden();
  try {
    const { ids } = bodySchema.parse(await req.json());
    const owner = await ownerFilter();
    const owned = await prisma.bill.findMany({ where: owner, select: { id: true } });
    const ownedIds = new Set(owned.map(bill => bill.id));
    const bills = await prisma.bill.findMany({
      where: { OR: [owner, { AND: [legacyFilter, { id: { in: ids } }] }] },
      orderBy: { createdAt: "desc" },
      include: {
        participants: true,
        items: {
          select: {
            id: true, name: true, price: true, quantity: true,
            assignments: { select: { participantId: true } },
          },
        },
      },
    });

    // History must count the same diners as the payment screen. Keep line items server-side.
    const ordered = bills.map((bill) => {
      const split = computeSplit(bill);
      return {
        id: bill.id,
        isOwner: ownedIds.has(bill.id),
        restaurant: bill.restaurant,
        total: bill.total,
        currency: bill.currency,
        createdAt: bill.createdAt,
        hasUnassigned: split.unassignedItemsTotal !== 0,
        participants: split.participants.filter(p => p.total > 0).map(p => ({
          id: p.participantId, name: p.participantName, paid: p.paid,
        })),
      };
    });

    return NextResponse.json({ bills: ordered });
  } catch (err) {
    if (err instanceof z.ZodError) {
      return NextResponse.json(
        { error: "Invalid input", details: err.issues },
        { status: 400 },
      );
    }
    console.error("[/api/bills/by-ids] error", err);
    return NextResponse.json(
      { error: "Failed to fetch bills" },
      { status: 500 },
    );
  }
}
