import assert from "node:assert/strict";
import test from "node:test";
import { computeSplit } from "../src/lib/split.ts";

function dinner(names, items, tax = 0, tip = 0) {
  const subtotal = items.reduce((sum, item) => sum + item.price * item.quantity, 0);
  return computeSplit({
    participants: names.map((id) => ({ id, name: id, paid: false })),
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

test.todo("rounding should never charge a diner who ordered nothing", () => {
  const diners = ["May", "Kai", "Ari"];
  const result = dinner([...diners, "Sam"], [dish("Pizza", 10, 1, ...diners)]);
  assert.equal(result.participants[3].total, 0);
});
