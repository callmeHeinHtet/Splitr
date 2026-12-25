import { notFound, redirect } from "next/navigation";
import { readBill } from "@/lib/access";
import { computeSplit } from "@/lib/split";
import { databaseUrl } from "@/lib/storage";
import ParticipantView from "./ParticipantView";

export default async function ParticipantPage({
  params, searchParams,
}: {
  params: Promise<{ id: string; pid: string }>;
  searchParams: Promise<{ share?: string }>;
}) {
  if (!databaseUrl()) redirect("/");
  const { id, pid } = await params;
  const result = await readBill(id, (await searchParams).share);
  if (!result) notFound();
  const me = computeSplit(result.bill).participants.find(p => p.participantId === pid);
  if (!me) notFound();
  const { restaurant, currency, payerName, payerProvider, payerHandle } = result.bill;
  return <ParticipantView bill={{ id, restaurant, currency, payerName, payerProvider, payerHandle }} me={me} />;
}
