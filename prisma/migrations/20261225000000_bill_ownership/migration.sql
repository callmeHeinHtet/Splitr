-- CreateTable
CREATE TABLE "BillAccess" (
    "billId" TEXT NOT NULL,
    "shareToken" TEXT NOT NULL,
    "legacyLinks" BOOLEAN NOT NULL DEFAULT false,
    "recoveryHash" TEXT,
    "recoveryExpires" TIMESTAMP(3),

    CONSTRAINT "BillAccess_pkey" PRIMARY KEY ("billId")
);

-- CreateTable
CREATE TABLE "BillOwner" (
    "billId" TEXT NOT NULL,
    "sessionHash" TEXT NOT NULL,
    "expiresAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "BillOwner_pkey" PRIMARY KEY ("billId","sessionHash")
);

-- CreateIndex
CREATE UNIQUE INDEX "BillAccess_recoveryHash_key" ON "BillAccess"("recoveryHash");

-- CreateIndex
CREATE INDEX "BillOwner_sessionHash_expiresAt_idx" ON "BillOwner"("sessionHash", "expiresAt");

-- AddForeignKey
ALTER TABLE "BillAccess" ADD CONSTRAINT "BillAccess_billId_fkey" FOREIGN KEY ("billId") REFERENCES "Bill"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "BillOwner" ADD CONSTRAINT "BillOwner_billId_fkey" FOREIGN KEY ("billId") REFERENCES "BillAccess"("billId") ON DELETE CASCADE ON UPDATE CASCADE;

-- Splitr connects as the database owner. Browser roles must never bypass the
-- app's ownership checks via the public Data API. There are no client policies.
ALTER TABLE public."Bill" ENABLE ROW LEVEL SECURITY;
ALTER TABLE public."BillItem" ENABLE ROW LEVEL SECURITY;
ALTER TABLE public."Participant" ENABLE ROW LEVEL SECURITY;
ALTER TABLE public."ItemAssignment" ENABLE ROW LEVEL SECURITY;
ALTER TABLE public."BillAccess" ENABLE ROW LEVEL SECURITY;
ALTER TABLE public."BillOwner" ENABLE ROW LEVEL SECURITY;
ALTER TABLE public."_prisma_migrations" ENABLE ROW LEVEL SECURITY;
