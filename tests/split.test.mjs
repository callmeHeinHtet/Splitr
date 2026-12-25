import assert from "node:assert/strict";
import test from "node:test";
import { computeSplit } from "../src/lib/split.ts";
import { buildPayLink } from "../src/lib/pay-links.ts";

function dinner(names, items, tax = 0, tip = 0, currency = "USD") {
  const subtotal = items.reduce((sum, item) => sum + item.price * item.quantity, 0);
  return computeSplit({
    participants: names.map((id) => ({ id, name: id, paid: false })),
    currency,
    items,
    subtotal,
    tax,
    tip,
    total: subtotal + tax + tip,
  });
}

function dish(name, price, quantity, ...diners) {
  return {
    name,
    price,
    quantity,
    assignments: diners.map((participantId) => ({ participantId })),
  };
}

test("shared quantities and individual dishes determine tax and tip", () => {
  const result = dinner(
    ["May", "Kai"],
    [dish("Noodles", 12, 1, "May"), dish("Tea", 3, 2, "May", "Kai")],
    1.8,
    3.6,
  );
  const [may, kai] = result.participants;
  assert.deepEqual(may.items.map((item) => item.share), [12, 3]);
  assert.deepEqual([may.taxShare, may.tipShare, may.total], [1.5, 3, 19.5]);
  assert.deepEqual([kai.taxShare, kai.tipShare, kai.total], [0.3, 0.6, 3.9]);
  assert.equal(result.grandTotal, 23.4);
});

test("an unassigned dish stays outside the diners' individual totals", () => {
  const result = dinner(["May"], [dish("Tea", 3, 1, "May"), dish("Cake", 4, 2)]);
  assert.deepEqual(result.unassignedItemNames, ["Cake"]);
  assert.equal(result.unassignedItemsTotal, 8);
  assert.equal(result.participants[0].total, 3);
  assert.equal(result.grandTotal, 11);
});

test("a three-way split of ten dollars preserves all 1,000 cents", () => {
  const diners = ["May", "Kai", "Ari"];
  const result = dinner(diners, [dish("Pizza", 10, 1, ...diners)]);
  const cents = result.participants.map((p) => Math.round(p.total * 100));
  assert.deepEqual(cents.sort((a, b) => a - b), [333, 333, 334]);
});

test("reordering diners or adding non-diners never changes who pays the extra cent", () => {
  const diners = ["May", "Kai", "Ari"];
  for (const names of [[...diners, "Sam"], ["Sam", "Ari", "May", "Kai"]]) {
    const result = dinner(names, [dish("Pizza", 10, 1, ...diners)]);
    const totals = Object.fromEntries(result.participants.map(p => [p.participantId, p.total]));
    assert.deepEqual(totals, { May: 3.33, Kai: 3.33, Ari: 3.34, Sam: 0 });
  }
});

test("tax and tip stay pending until a priced item has a diner", () => {
  const result = dinner(["A", "B"], [dish("Pizza", 10, 1), dish("Water", 0, 1, "B")], 1, 2);
  assert.deepEqual(result.participants.map(p => p.total), [0, 0]);
  assert.equal(result.unassignedItemsTotal, 10);
  assert.equal(result.grandTotal, 13);
  assert.deepEqual(dinner([], [dish("Pizza", 10, 1)], 1, 2).participants, []);
});

test("a tiny shared item cannot create a negative balance or charge a bystander", () => {
  const names = ["A", "B", "C", "D", "E"];
  const result = dinner(names, [dish("Candy", 0.02, 1, "D", "C", "B", "A")]);
  assert.deepEqual(result.participants.map(p => p.total), [0.01, 0.01, 0, 0, 0]);
});

test("repeated shared items spread leftover cents across the diners", () => {
  const names = ["C", "A", "B"];
  const items = names.map(name => dish(name, 1, 1, ...names));
  const { participants } = dinner(names, items);
  assert.deepEqual(participants.map(p => p.total), [1, 1, 1]);
  for (const p of participants) {
    assert.deepEqual(p.items.map(i => i.share).sort(), [0.33, 0.33, 0.34]);
  }
});

test("item, tax and tip breakdowns reconcile to the cent across different group sizes", () => {
  const cents = value => Math.round(value * 100);
  for (let n = 1; n <= 12; n++) {
    const names = Array.from({ length: n }, (_, i) => String(i));
    const items = [dish("Pizza", 9.99, 2, ...names), dish("Tea", 1.25, 1, "0"), dish("Cake", 2, 1)];
    const { participants } = dinner([...names, "Guest"], items, 1.07, 2.01);
    for (const p of participants) {
      const lines = p.items.reduce((sum, i) => sum + cents(i.share), 0);
      assert.equal(cents(p.itemsTotal), lines);
      assert.equal(cents(p.total), lines + cents(p.taxShare) + cents(p.tipShare));
    }
    const sum = key => participants.reduce((acc, p) => acc + cents(p[key]), 0);
    assert.deepEqual([sum("itemsTotal"), sum("taxShare"), sum("tipShare"), sum("total")],
      [2123, 107, 201, 2431]);
    assert.equal(participants.at(-1).total, 0);
  }
});

test("a whole-yen bill is split in whole yen", () => {
  const result = dinner(["A", "B", "C"], [dish("Tea", 100, 1, "A", "B", "C")], 0, 0, "JPY");
  assert.deepEqual(result.participants.map(p => p.total), [34, 33, 33]);
});

test("a payment link uses the exact share and skips zero or unrepresentable amounts", () => {
  const link = amount => buildPayLink({ provider: "venmo", handle: "demo", amount });
  const result = dinner(["A", "B", "C", "D"], [dish("Pizza", 10, 1, "C", "A", "B")]);
  const links = result.participants.map(p => link(p.total));
  assert.deepEqual(links.map(url => url && new URL(url).searchParams.get("amount")),
    ["3.34", "3.33", "3.33", null]);
  assert.equal(link(1.234), null);
});

test("summary and personal pages agree even if saved lines return in different orders", () => {
  const items = [
    { ...dish("Coffee", 1, 1, "C", "A", "B"), id: "2" },
    { ...dish("Bun", 1, 1, "A", "B"), id: "1" },
    { ...dish("Cake", 1, 1, "B", "C", "A"), id: "3" },
  ];
  const names = ["A", "B", "C"];
  assert.deepEqual(dinner(names, items, 0.25, 0.3), dinner(names, items.reverse(), 0.25, 0.3));
});
