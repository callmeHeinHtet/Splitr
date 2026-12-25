import { createHash, randomBytes } from "node:crypto";
import { cookies } from "next/headers";
import { NextRequest, NextResponse } from "next/server";
import type { Prisma } from "@/generated/prisma/client";
import { getPrisma } from "./prisma";

export const newToken = () => randomBytes(32).toString("base64url");
export const digest = (token: string) => createHash("sha256").update(token).digest("hex");
export const tokenFormat = /^[A-Za-z0-9_-]{43}$/;
const lifetime = 180 * 24 * 60 * 60;
const secure = Boolean(process.env.VERCEL) || process.env.NODE_ENV === "production";
const cookieName = secure ? "__Host-splitr" : "splitr-dev";

export function ownerSession(request: NextRequest) {
  const value = request.cookies.get(cookieName)?.value;
  const token = value && tokenFormat.test(value) ? value : newToken();
  return {
    grant: {
      sessionHash: digest(token),
      expiresAt: new Date(Date.now() + lifetime * 1000),
    },
    respond(id: string) {
      const response = NextResponse.json({ id }, { headers: { "Cache-Control": "private, no-store" } });
      response.cookies.set(cookieName, token, {
        httpOnly: true, secure, sameSite: "lax", path: "/", maxAge: lifetime,
      });
      return response;
    },
  };
}

export function sameOrigin(req: NextRequest) {
  const origin = req.headers.get("origin");
  const host = req.headers.get("host");
  if (!origin || !host || req.headers.get("sec-fetch-site") === "cross-site") return false;
  const protocol = process.env.VERCEL ? "https:" : req.nextUrl.protocol;
  return origin === protocol + "//" + host;
}

export const forbidden = () => NextResponse.json({ error: "Access denied" }, { status: 403 });
export const missing = () => NextResponse.json({ error: "Bill not found" }, { status: 404 });

export async function ownerFilter(): Promise<Prisma.BillWhereInput> {
  const value = (await cookies()).get(cookieName)?.value;
  if (!value || !tokenFormat.test(value)) return { id: { in: [] } };
  return { access: { owners: { some: {
    sessionHash: digest(value), expiresAt: { gt: new Date() },
  } } } };
}

export const legacyFilter: Prisma.BillWhereInput = {
  OR: [{ access: null }, { access: { legacyLinks: true } }],
};

// The only place guest URLs authorize a read. Never return access records to clients.
export async function readBill(id: string, share?: string) {
  const prisma = getPrisma();
  if (!prisma) return null;
  const owner = await ownerFilter();
  const shared = typeof share === "string" && tokenFormat.test(share) ? [{ access: { shareToken: share } }] : [];
  const result = await prisma.bill.findFirst({
    where: { id, OR: [owner, legacyFilter, ...shared] },
    include: {
      access: { select: { shareToken: true, legacyLinks: true } },
      participants: { include: { assignments: true } },
      items: { include: { assignments: true } },
    },
  });
  if (!result) return null;
  const { access, ...bill } = result;
  const isOwner = !!access && !!(await prisma.bill.findFirst({
    where: { AND: [{ id }, owner] }, select: { id: true },
  }));
  if (!isOwner) {
    bill.imageUrl = null;
    for (const participant of bill.participants) {
      participant.payHandle = null;
      participant.payProvider = null;
    }
  }
  return {
    bill,
    isOwner,
    legacy: !access || access.legacyLinks,
    shareToken: isOwner ? access!.shareToken : null,
  };
}
