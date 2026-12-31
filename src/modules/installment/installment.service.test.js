import test from "node:test";
import assert from "node:assert/strict";
import { assertFlexPayLocalOnly } from "./installment.eligibility.js";

test("FlexPay accepts items that are explicitly LOCAL for shipping and fulfillment", () => {
  assert.doesNotThrow(() => assertFlexPayLocalOnly([
    { shippingType: "LOCAL", fulfillmentType: "LOCAL" },
    { shippingType: "LOCAL", fulfillmentType: "LOCAL" },
  ]));
});

test("FlexPay rejects AIR and SEA shipping methods", () => {
  for (const shippingType of ["AIR", "SEA", "IMPORT", "DIGITAL"]) {
    assert.throws(
      () => assertFlexPayLocalOnly([{ shippingType, fulfillmentType: "LOCAL" }]),
      /FlexPay is temporarily available for LOCAL shipping and fulfillment items only/,
    );
  }
});

test("FlexPay rejects non-local fulfillment even when shipping method is LOCAL", () => {
  for (const fulfillmentType of ["IMPORT", "PREORDER", "DIGITAL"]) {
    assert.throws(
      () => assertFlexPayLocalOnly([{ shippingType: "LOCAL", fulfillmentType }]),
      /FlexPay is temporarily available for LOCAL shipping and fulfillment items only/,
    );
  }
});

test("FlexPay fails closed when item classification is missing or empty", () => {
  assert.throws(() => assertFlexPayLocalOnly([]), /At least one item is required/);

  for (const item of [
    { shippingType: null, fulfillmentType: "LOCAL" },
    { shippingType: "LOCAL", fulfillmentType: null },
    { shippingType: null, fulfillmentType: null },
    {},
  ]) {
    assert.throws(
      () => assertFlexPayLocalOnly([item]),
      /FlexPay is temporarily available for LOCAL shipping and fulfillment items only/,
    );
  }
});
