"use client";

import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { markBillOwned } from "@/lib/ownership";

export default function RecoverPage() {
  const token = useRef("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  useEffect(() => {
    // Keep the one-use secret out of requests, logs and browser history.
    if (location.hash) {
      token.current = location.hash.slice(1);
      history.replaceState(history.state, "", location.pathname);
    }
  }, []);

  async function recover() {
    if (!token.current) {
      setError("Open the full recovery link to continue.");
      return;
    }
    setBusy(true);
    setError("");
    try {
      const res = await fetch("/api/recover", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ token: token.current }),
      });
      if (!res.ok) {
        if (res.status >= 500 || res.status === 429) throw new Error();
        setError("This link is invalid, expired or already used. Request a new recovery link.");
        return;
      }
      const { id } = await res.json();
      token.current = "";
      markBillOwned(id);
      location.replace(`/b/${id}`);
    } catch {
      setError("Couldn’t recover the bill. Check your connection and try again.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <main className="min-h-screen flex items-center justify-center px-5 bg-bg">
      <section className="paper border border-edge rounded-3xl p-6 max-w-md w-full">
        <p className="font-mono text-[10px] uppercase tracking-[0.22em] text-fg-faint">
          Splitr · Private recovery
        </p>
        <h1 className="font-display italic text-3xl text-fg mt-2">Recover your bill</h1>
        <p className="text-fg-dim text-sm mt-3">
          This browser will be able to edit and delete the bill. Continue only
          on a device you trust. Each link works once and expires in 15 minutes.
        </p>
        {error && <p role="alert" className="text-sm text-warn mt-4">{error}</p>}
        <button
          disabled={busy}
          onClick={recover}
          className="block mt-6 w-full py-4 rounded-2xl bg-accent text-white text-base font-medium disabled:opacity-50"
        >
          {busy ? "Recovering…" : "Recover bill"}
        </button>
        <Link className="block mt-4 py-2 text-center text-sm text-fg-dim" href="/">
          Back to Splitr
        </Link>
      </section>
    </main>
  );
}
