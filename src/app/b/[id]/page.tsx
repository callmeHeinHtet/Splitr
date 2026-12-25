import { redirect } from "next/navigation";
import { ownerFilter } from "@/lib/access";
import { getPrisma } from "@/lib/prisma";
import BillEditor from "./BillEditor";

export default async function BillPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;
  const prisma = getPrisma();
  if (!prisma) redirect("/");
  const bill = await prisma.bill.findFirst({
    where: { AND: [{ id }, await ownerFilter()] },
    include: {
      items: { include: { assignments: true }, orderBy: { name: "asc" } },
      participants: {
        include: { assignments: true },
        orderBy: { name: "asc" },
      },
    },
  });

  if (!bill) redirect(`/b/${encodeURIComponent(id)}/summary`);

  return <BillEditor initialBill={bill} />;
}
