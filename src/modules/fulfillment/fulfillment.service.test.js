import test from "node:test";
import assert from "node:assert/strict";
import { prepareOrderFulfillmentPlan } from "./fulfillment.service.js";

test("payment fulfillment plan preserves independent AIR and SEA carrier selections", async () => {
  const order = {
    items: [
      {
        variantId: "variant-air",
        quantity: 1,
        unitPriceSnapshot: 12000,
        variant: { fulfillmentType: "DIGITAL", shippingType: "AIR" },
      },
      {
        variantId: "variant-sea",
        quantity: 2,
        unitPriceSnapshot: 8000,
        variant: { fulfillmentType: "DIGITAL", shippingType: "SEA" },
      },
    ],
    shippingOptions: [
      {
        id: "order-shipping-air",
        method: "AIR",
        carrierNameSnapshot: "Air Carrier",
      },
      {
        id: "order-shipping-sea",
        method: "SEA",
        carrierNameSnapshot: "Sea Carrier",
      },
    ],
  };

  const plan = await prepareOrderFulfillmentPlan(order);

  assert.equal(plan.length, 2);
  assert.deepEqual(
    plan.map(({ shippingType, orderShippingId, carrier }) => ({
      shippingType,
      orderShippingId,
      carrier,
    })),
    [
      {
        shippingType: "AIR",
        orderShippingId: "order-shipping-air",
        carrier: "Air Carrier",
      },
      {
        shippingType: "SEA",
        orderShippingId: "order-shipping-sea",
        carrier: "Sea Carrier",
      },
    ],
  );
  assert.ok(plan.every((group) => group.type === "DIGITAL"));
});

test("legacy AIR/SEA orders remain fulfillable without carrier snapshots", async () => {
  const order = {
    items: [
      {
        variantId: "legacy-air",
        quantity: 1,
        unitPriceSnapshot: 1000,
        variant: { fulfillmentType: "DIGITAL", shippingType: "AIR" },
      },
    ],
    shippingOptions: [],
  };

  const plan = await prepareOrderFulfillmentPlan(order);

  assert.equal(plan[0].orderShippingId, null);
  assert.equal(plan[0].carrier, null);
});
