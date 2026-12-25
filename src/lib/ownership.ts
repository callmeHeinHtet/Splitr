// Keep the original key so older bills still appear in this browser's history.
// These IDs are lookup hints only. The server checks the owner session.

const KEY = "splitr.ownedBills";

export function markBillOwned(billId: string) {
  if (typeof window === "undefined") return;
  try {
    const set = new Set(loadList());
    set.add(billId);
    window.localStorage.setItem(KEY, JSON.stringify([...set]));
  } catch {
    /* localStorage unavailable */
  }
}

export function forgetBill(billId: string) {
  if (typeof window === "undefined") return;
  try {
    const next = loadList().filter((id) => id !== billId);
    window.localStorage.setItem(KEY, JSON.stringify(next));
  } catch {
    /* localStorage unavailable */
  }
}

export function listOwnedBills(): string[] {
  if (typeof window === "undefined") return [];
  try {
    return loadList();
  } catch {
    return [];
  }
}

function loadList(): string[] {
  if (typeof window === "undefined") return [];
  const raw = window.localStorage.getItem(KEY);
  if (!raw) return [];
  try {
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed)
      ? parsed.filter((x): x is string => typeof x === "string")
      : [];
  } catch {
    return [];
  }
}
