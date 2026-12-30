import test from "node:test";
import assert from "node:assert/strict";
import {
  calculateCarrierPrice,
  requiresCarrierSelection,
} from "./shipping.quote.service.js";

test("AIR carrier pricing uses chargeable kilograms plus fees", () => {
  const result = calculateCarrierPrice(
    {
      method: "AIR",
      ratePerKg: 2200,
      ratePerCBM: null,
      baseCharge: 1000,
      handlingFee: 500,
      minCharge: 0,
    },
    { totalChargeableWeight: 5.5, totalCBM: 0.2 },
  );

  assert.deepEqual(result, {
    shippingCost: 13600,
    minimumApplied: false,
    baseCharge: 1000,
    handlingFee: 500,
  });
});

test("SEA carrier pricing uses CBM, not chargeable kilograms", () => {
  const result = calculateCarrierPrice(
    {
      method: "SEA",
      ratePerKg: null,
      ratePerCBM: 80000,
      baseCharge: 2000,
      handlingFee: 1000,
      minCharge: 0,
    },
    { totalChargeableWeight: 900, totalCBM: 2.5 },
  );

  assert.equal(result.shippingCost, 203000);
});

test("carrier pricing applies the per-shipment minimum", () => {
  const result = calculateCarrierPrice(
    {
      method: "AIR",
      ratePerKg: 100,
      baseCharge: 0,
      handlingFee: 0,
      minCharge: 5000,
    },
    { totalChargeableWeight: 3, totalCBM: 0.1 },
  );

  assert.equal(result.shippingCost, 5000);
  assert.equal(result.minimumApplied, true);
});

test("AIR and SEA shipments require carrier selection", () => {
  assert.equal(requiresCarrierSelection([{ shippingType: "AIR" }]), true);
  assert.equal(requiresCarrierSelection([{ shippingType: "SEA" }]), true);
  assert.equal(requiresCarrierSelection([{ shippingType: "LOCAL" }]), false);
  assert.equal(requiresCarrierSelection([{ shippingType: "DIGITAL" }]), false);
});

test("mixed AIR/SEA/LOCAL shipments require carrier selection", () => {
  assert.equal(
    requiresCarrierSelection([
      { shippingType: "AIR" },
      { shippingType: "SEA" },
      { shippingType: "LOCAL" },
    ]),
    true,
  );
});
