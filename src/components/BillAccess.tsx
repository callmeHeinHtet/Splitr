"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import toast from "react-hot-toast";

type Action = "rotate" | "recovery";

export default function BillAccess({
  billId,
  shareToken,
  legacy,
  onRotate,
}: {
  billId: string;
  shareToken: string;
  legacy: boolean;
  onRotate: (token: string) => void;
}) {
  const router = useRouter();
  const [busy, setBusy] = useState<Action | null>(null);
  const [manual, setManual] = useState<{ label: string; url: string } | null>(null);

  async function copy(label: string, url: string) {
    try {
      await navigator.clipboard.writeText(url);
      setManual(null);
      toast.success(`${label} copied`);
    } catch {
      // Some mobile browsers deny clipboard access after the network request.
      setManual({ label, url });
    }
  }

  async function update(action: Action) {
    if (action === "rotate" && !window.confirm(
      "Reset guest links? All existing group and personal links will stop working. You’ll need to share new ones."
    )) return;

    setManual(null);
    setBusy(action);
    try {
      const res = await fetch(`/api/bills/${billId}/access`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action }),
      });
      if (!res.ok) throw new Error("Access update failed");
      const data = await res.json();
      if (action === "rotate") {
        onRotate(data.shareToken);
        router.refresh();
        toast.success("Guest links reset. Share the new links now.");
      } else {
        await copy("Private recovery link", `${location.origin}/recover#${data.token}`);
      }
    } catch {
      toast.error("Couldn’t update access. Refresh the bill and try again.");
    } finally {
      setBusy(null);
    }
  }

  return (
    <section className="paper border border-edge rounded-3xl px-5 py-4">
      <h2 className="font-mono text-[10px] uppercase tracking-[0.22em] text-fg-faint">
        Guest access
      </h2>
      <p className="text-sm text-fg-dim mt-1">
        Anyone with this link can view the split. Only you can edit it.
        {legacy && " Older links still work until you reset guest links."}
      </p>
      <div className="flex flex-wrap items-center gap-x-4 mt-2">
        <button
          disabled={!!busy}
          onClick={() => copy("Group link", `${location.origin}/b/${billId}/summary?share=${encodeURIComponent(shareToken)}`)}
          className="text-sm font-medium py-3 text-accent disabled:opacity-50"
        >
          Copy group link
        </button>
        <button
          disabled={!!busy}
          onClick={() => update("rotate")}
          className="text-sm py-3 text-fg-dim disabled:opacity-50"
        >
          {busy === "rotate" ? "Resetting…" : "Reset guest links"}
        </button>
      </div>
      <details className="border-t border-edge pt-3">
        <summary className="cursor-pointer text-sm font-medium text-fg">
          Private owner recovery
        </summary>
        <p className="text-sm text-fg-dim mt-2">
          Use this link on your own device. Anyone who opens it can take control
          of this bill. It works once, expires in 15 minutes and replaces your
          previous recovery link.
        </p>
        <button
          disabled={!!busy}
          onClick={() => update("recovery")}
          className="mt-3 w-full rounded-2xl border border-edge py-3 text-fg text-sm font-medium disabled:opacity-50"
        >
          {busy === "recovery" ? "Creating…" : "Copy recovery link"}
        </button>
      </details>
      {manual && (
        <div className="mt-4 space-y-2">
          <label className="block text-sm text-fg">
            {manual.label} · Select and copy manually
            <input
              readOnly
              value={manual.url}
              onFocus={(event) => event.target.select()}
              className="block mt-2 w-full rounded-lg bg-bg text-xs p-3 font-mono"
            />
          </label>
          <button className="text-sm py-2 text-fg-dim" onClick={() => setManual(null)}>
            Hide link
          </button>
        </div>
      )}
    </section>
  );
}
