import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { getPrisma } from "@/lib/prisma";
import { computeSplit } from "@/lib/split";
import { storageUnavailable } from "@/lib/storage";

export const runtime = "nodejs";

const bodySchema = z.object({
  ids: z.array(z.string().min(1).max(64)).max(500),
});

/**
 * Returns bills matching the given ids, in the order requested.
 * Used by the history page to fetch only bills the browser claims to own
 * (via localStorage), instead of leaking the full bill list to every visitor.
 */
export async function POST(req: NextRequest) {
  const prisma = getPrisma();
  if (!prisma) return storageUnavailable();
  try {
    const { ids } = bodySchema.parse(await req.json());
    if (ids.length === 0) {
      return NextResponse.json({ bills: [] });
    }

    const bills = await prisma.bill.findMany({
      where: { id: { in: ids } },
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

    // Preserve caller order so the most-recently-saved id stays first.
    // History must count the same diners as the payment screen. Keep line items server-side.
    const byId = new Map(bills.map((bill) => {
      const split = computeSplit(bill);
      return [bill.id, {
        id: bill.id,
        restaurant: bill.restaurant,
        total: bill.total,
        currency: bill.currency,
        createdAt: bill.createdAt,
        hasUnassigned: split.unassignedItemsTotal !== 0,
        participants: split.participants.filter(p => p.total > 0).map(p => ({
          id: p.participantId, name: p.participantName, paid: p.paid,
        })),
      }] as const;
    }));
    const ordered = ids.map((id) => byId.get(id)).filter(Boolean);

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
