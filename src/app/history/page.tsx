import { redirect } from "next/navigation";
import { databaseUrl } from "@/lib/storage";
import HistoryView from "./HistoryView";

export const dynamic = "force-dynamic";

export default function HistoryPage() {
  if (!databaseUrl()) redirect("/");
  return <HistoryView />;
}
