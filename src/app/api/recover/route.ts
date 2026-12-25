import { NextRequest, NextResponse } from "next/server";
import { digest, forbidden, ownerSession, sameOrigin, tokenFormat } from "@/lib/access";
import { getPrisma } from "@/lib/prisma";
import { storageUnavailable } from "@/lib/storage";
import { rateLimit } from "@/lib/rate-limit";

export async function POST(req: NextRequest) {
  const prisma = getPrisma();
  if (!prisma) return storageUnavailable();
  if (!sameOrigin(req)) return forbidden();
  if (!rateLimit(req, { name: "recover", max: 20, windowMs: 60000 }).allowed) {
    return NextResponse.json({ error: "Please try again later" }, { status: 429 });
  }
  const token = (await req.json().catch(() => null))?.token;
  const expired = () => NextResponse.json({ error: "Invalid or expired link" }, { status: 410 });
  if (typeof token !== "string" || !tokenFormat.test(token)) return expired();
  const session = ownerSession(req);
  const id = await prisma.$transaction(async tx => {
    // Consume the grant and save the new device together. Concurrent requests can't reuse it.
    const [used] = await tx.billAccess.updateManyAndReturn({
      where: { recoveryHash: digest(token), recoveryExpires: { gt: new Date() } },
      data: { recoveryHash: null, recoveryExpires: null },
      select: { billId: true },
    });
    if (!used) return null;
    const { billId } = used;
    const { sessionHash, expiresAt } = session.grant;
    await tx.billOwner.upsert({
      where: { billId_sessionHash: { billId, sessionHash } },
      create: { billId, sessionHash, expiresAt }, update: { expiresAt },
    });
    return billId;
  });
  return id ? session.respond(id) : expired();
}
