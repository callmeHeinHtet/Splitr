import { NextRequest, NextResponse } from "next/server";
import { digest, forbidden, missing, newToken, ownerFilter, sameOrigin } from "@/lib/access";
import { getPrisma } from "@/lib/prisma";
import { storageUnavailable } from "@/lib/storage";

export async function POST(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const prisma = getPrisma();
  if (!prisma) return storageUnavailable();
  if (!sameOrigin(req)) return forbidden();
  const { id } = await params;
  const action = (await req.json().catch(() => null))?.action;
  if (action !== "rotate" && action !== "recovery") {
    return NextResponse.json({ error: "Unknown action" }, { status: 400 });
  }
  const token = newToken();
  const result = await prisma.billAccess.updateMany({
    where: { billId: id, bill: await ownerFilter() },
    data: action === "rotate"
      ? { shareToken: token, legacyLinks: false }
      : { recoveryHash: digest(token), recoveryExpires: new Date(Date.now() + 15 * 60 * 1000) },
  });
  if (!result.count) return missing();
  return NextResponse.json(action === "rotate" ? { shareToken: token } : { token }, {
    headers: { "Cache-Control": "private, no-store" },
  });
}
