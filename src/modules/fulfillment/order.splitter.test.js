import test from "node:test";
import assert from "node:assert/strict";
import { groupItemsByShippingType } from "./order.splitter.js";

test("mixed AIR, SEA and LOCAL items become independent carrier groups", () => {
  const groups = groupItemsByShippingType([
    { variantId: "a1", variant: { shippingType: "AIR" } },
    { variantId: "s1", variant: { shippingType: "SEA" } },
    { variantId: "l1", variant: { shippingType: "LOCAL" } },
    { variantId: "a2", variant: { shippingType: "AIR" } },
  ]);

  assert.deepEqual(
    groups.map((group) => ({
      method: group.shippingType,
      ids: group.items.map((item) => item.variantId),
    })),
    [
      { method: "AIR", ids: ["a1", "a2"] },
      { method: "SEA", ids: ["s1"] },
      { method: "LOCAL", ids: ["l1"] },
    ],
  );
});

test("shipping method grouping defaults missing values to LOCAL", () => {
  const groups = groupItemsByShippingType([
    { variantId: "l1", variant: {} },
    { variantId: "l2" },
  ]);

  assert.equal(groups.length, 1);
  assert.equal(groups[0].shippingType, "LOCAL");
  assert.equal(groups[0].items.length, 2);
});
