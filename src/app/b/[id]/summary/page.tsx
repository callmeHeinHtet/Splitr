import { notFound, redirect } from "next/navigation";
import { readBill } from "@/lib/access";
import { databaseUrl } from "@/lib/storage";
import SummaryView from "./SummaryView";

export default async function SummaryPage({
  params, searchParams,
}: {
  params: Promise<{ id: string }>;
  searchParams: Promise<{ share?: string }>;
}) {
  if (!databaseUrl()) redirect("/");
  const { id } = await params;
  const result = await readBill(id, (await searchParams).share);
  if (!result) notFound();
  const { bill, isOwner, shareToken, legacy } = result;
  return <SummaryView initialBill={bill} isOwner={isOwner} shareToken={shareToken} legacy={legacy} />;
}
