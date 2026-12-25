import { computeSplit } from "@/lib/split";

export default function SampleReceipt() {
  const may = { participantId: "may" };
  const kai = { participantId: "kai" };
  const split = computeSplit({
    participants: [
      { id: "may", name: "May", paid: false, payProvider: null, payHandle: null },
      { id: "kai", name: "Kai", paid: false, payProvider: null, payHandle: null },
    ],
    items: [
      { name: "Noodles", price: 12, quantity: 1, assignments: [may] },
      { name: "Tea", price: 3, quantity: 2, assignments: [may, kai] },
    ],
    subtotal: 18, tax: 1.8, tip: 3.6, total: 23.4,
  });

  return (
    <main className="m-auto w-full max-w-md p-6">
      <p className="font-mono text-xs uppercase tracking-widest text-accent">
        Splitr · Read-only preview
      </p>
      <h1 className="mt-5 font-display text-4xl">Dinner for two</h1>
      <p className="mt-3 text-fg-dim">
        May ordered $12 noodles and shared two $3 teas with Kai. Each pays tax
        and tip in proportion to the cost of their food and drinks.
      </p>
      <div className="paper num mt-6 rounded-3xl border border-edge px-5">
        {split.participants.map((person) => (
          <div className="border-b border-dashed border-edge-strong py-4" key={person.participantId}>
            <div className="flex justify-between font-display text-2xl">
              <span>{person.participantName}</span>
              <span>${person.total.toFixed(2)}</span>
            </div>
            <p className="mt-1 text-sm text-fg-dim">
              ${person.itemsTotal.toFixed(2)} food + ${person.taxShare.toFixed(2)} tax + ${person.tipShare.toFixed(2)} tip
            </p>
          </div>
        ))}
        <p className="flex justify-between py-4 font-medium">
          <span>Total</span> <span>${split.grandTotal.toFixed(2)}</span>
        </p>
      </div>
      <p className="mt-5 text-sm text-fg-dim">
        This example uses fictional data. Uploads, editing and sharing are disabled.
      </p>
    </main>
  );
}
