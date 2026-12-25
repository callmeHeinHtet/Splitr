import { notFound, redirect } from "next/navigation";
import { getPrisma } from "@/lib/prisma";
import SummaryView from "./SummaryView";

export default async function SummaryPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;
  const prisma = getPrisma();
  if (!prisma) redirect("/");
  const bill = await prisma.bill.findUnique({
    where: { id },
    include: {
      items: { include: { assignments: true } },
      participants: { include: { assignments: true } },
    },
  });

  if (!bill) return notFound();

  return <SummaryView initialBill={bill} />;
}
