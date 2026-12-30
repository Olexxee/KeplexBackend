import test from "node:test";
import assert from "node:assert/strict";
import { prepareFulfillmentPlan } from "./fulfillment.service.js";

test("payment fulfillment plan preserves independent AIR and SEA carrier selections", async () => {
  const groups = {
    DIGITAL: [
      {
        variantId: "variant-air",
        quantity: 1,
        unitPriceSnapshot: 12000,
        variant: { shippingType: "AIR" },
      },
      {
        variantId: "variant-sea",
        quantity: 2,
        unitPriceSnapshot: 8000,
        variant: { shippingType: "SEA" },
      },
    ],
  };

  const shippingOptions = [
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
  ];

  const plan = await prepareFulfillmentPlan(groups, shippingOptions);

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

test("legacy AIR/SEA fulfillment plans remain possible without carrier snapshots", async () => {
  const plan = await prepareFulfillmentPlan(
    {
      DIGITAL: [
        {
          variantId: "legacy-air",
          quantity: 1,
          unitPriceSnapshot: 1000,
          variant: { shippingType: "AIR" },
        },
      ],
    },
    [],
  );

  assert.equal(plan[0].orderShippingId, null);
  assert.equal(plan[0].carrier, null);
});
