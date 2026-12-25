import { NextRequest, NextResponse } from "next/server";
import { forbidden, newToken, ownerSession, sameOrigin } from "@/lib/access";
import { z } from "zod";
import { getPrisma } from "@/lib/prisma";
import { storageUnavailable } from "@/lib/storage";
import { parsedReceiptSchema } from "@/types/receipt";

export const runtime = "nodejs";

const createBillSchema = parsedReceiptSchema.extend({
  imageUrl: z.string().nullable().optional(),
});

export async function POST(req: NextRequest) {
  const prisma = getPrisma();
  if (!prisma) return storageUnavailable();
  if (!sameOrigin(req)) return forbidden();
  const session = ownerSession(req);
  try {
    const json = await req.json();
    const data = createBillSchema.parse(json);

    const bill = await prisma.bill.create({
      data: {
        access: { create: { shareToken: newToken(), owners: { create: session.grant } } },
        restaurant: data.restaurant,
        currency: data.currency,
        subtotal: data.subtotal,
        tax: data.tax,
        tip: data.tip,
        total: data.total,
        imageUrl: data.imageUrl ?? null,
        items: {
          create: data.items.map((it) => ({
            name: it.name,
            price: it.price,
            quantity: it.quantity ?? 1,
          })),
        },
      },
      select: { id: true },
    });

    return session.respond(bill.id);
  } catch (err) {
    console.error("[/api/bills POST] error", err);
    if (err instanceof z.ZodError) {
      return NextResponse.json(
        { error: "Invalid bill data", details: err.issues },
        { status: 400 },
      );
    }
    return NextResponse.json(
      { error: "Failed to create bill" },
      { status: 500 },
    );
  }
}
