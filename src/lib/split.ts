import type { FullBill, FullItem, FullParticipant } from "@/types/bill";

type SplitInput = Pick<FullBill, "subtotal" | "tax" | "tip" | "total"> & {
  currency?: string;
  participants: Pick<FullParticipant, "id" | "name" | "payHandle" | "payProvider" | "paid">[];
  items: (Pick<FullItem, "name" | "price" | "quantity"> & {
    id?: string;
    assignments: { participantId: string }[];
  })[];
};

export type ParticipantSplit = {
  participantId: string;
  participantName: string;
  payHandle: string | null;
  payProvider: string | null;
  paid: boolean;
  items: { name: string; share: number; pricePerUnit: number; quantity: number }[];
  itemsTotal: number;
  taxShare: number;
  tipShare: number;
  total: number;
};

export type SplitResult = {
  unassignedItemNames: string[];
  unassignedItemsTotal: number;
  participants: ParticipantSplit[];
  grandTotal: number;
};

// Use the same currency precision as the receipt, including whole yen.
function currencyScale(currency = "USD") {
  try {
    const { maximumFractionDigits } = new Intl.NumberFormat("en", {
      style: "currency",
      currency,
    }).resolvedOptions();
    return 10 ** (maximumFractionDigits ?? 2);
  } catch {
    return 100;
  }
}

/** Allocate whole currency units to eligible diners, keeping each line balanced. */
export function computeSplit(bill: SplitInput): SplitResult {
  const scale = currencyScale(bill.currency);
  const units = (amount: number) => Math.round(amount * scale);
  const participants: ParticipantSplit[] = bill.participants.map((p) => ({
    participantId: p.id,
    participantName: p.name,
    payHandle: p.payHandle,
    payProvider: p.payProvider,
    paid: p.paid,
    items: [],
    itemsTotal: 0,
    taxShare: 0,
    tipShare: 0,
    total: 0,
  }));
  const byId = new Map(participants.map((p) => [p.participantId, p]));
  const unassignedItemNames: string[] = [];
  let unassignedUnits = 0;

  // Carry fractions across lines so the same diner doesn't always pay the extra cent.
  const carry = new Map<ParticipantSplit, number>();
  function allocate(
    amount: number,
    diners: ParticipantSplit[],
    weight: (p: ParticipantSplit) => number,
    apply: (p: ParticipantSplit, share: number) => void,
  ) {
    const sum = diners.reduce((total, p) => total + weight(p), 0);
    if (!sum) return;
    let remaining = amount;
    const shares = diners.map((p) => {
      const exact = (amount * weight(p)) / sum;
      const base = Math.floor(exact);
      remaining -= base;
      const fraction = exact - base;
      return { p, base, fraction, balance: fraction + (carry.get(p) ?? 0) };
    });
    shares.sort((a, b) =>
      b.balance - a.balance || compareIds(a.p.participantId, b.p.participantId)
    );
    for (const { p, base, fraction, balance } of shares) {
      const extra = fraction > 0 && remaining > 0 ? 1 : 0;
      remaining -= extra;
      carry.set(p, balance - extra);
      apply(p, base + extra);
    }
  }

  // Prisma can return lines in different orders on the summary and personal pages.
  const items = [...bill.items].sort((a, b) => compareIds(a.id ?? "", b.id ?? ""));
  for (const item of items) {
    const line = units(item.price * item.quantity);
    const diners = item.assignments.flatMap(({ participantId }) => byId.get(participantId) ?? []);
    if (!diners.length) {
      unassignedItemNames.push(item.name);
      unassignedUnits += line;
      continue;
    }
    allocate(line, diners, () => 1, (p, share) => {
      p.items.push({
        name: item.name,
        share: share / scale,
        pricePerUnit: item.price,
        quantity: item.quantity,
      });
      p.itemsTotal += share;
    });
  }

  // No assigned cost means tax and tip stay pending, even with people on the bill.
  const paying = participants.filter((p) => p.itemsTotal > 0);
  const weight = (p: ParticipantSplit) => p.itemsTotal;
  allocate(units(bill.tax), paying, weight, (p, share) => { p.taxShare = share; });
  allocate(units(bill.tip), paying, weight, (p, share) => { p.tipShare = share; });

  for (const p of participants) {
    p.total = (p.itemsTotal + p.taxShare + p.tipShare) / scale;
    p.itemsTotal /= scale;
    p.taxShare /= scale;
    p.tipShare /= scale;
  }

  return {
    unassignedItemNames,
    unassignedItemsTotal: unassignedUnits / scale,
    participants,
    grandTotal: units(bill.total) / scale,
  };
}

function compareIds(a: string, b: string) {
  return a === b ? 0 : a < b ? -1 : 1;
}
