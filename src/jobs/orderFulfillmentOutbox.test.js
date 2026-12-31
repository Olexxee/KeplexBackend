import test from "node:test";
import assert from "node:assert/strict";
import { getOrderFulfillmentRetryDelayMs } from "./orderFulfillmentOutbox.js";

test("outbox retry delay grows exponentially", () => {
  assert.equal(getOrderFulfillmentRetryDelayMs(1), 5000);
  assert.equal(getOrderFulfillmentRetryDelayMs(2), 10000);
  assert.equal(getOrderFulfillmentRetryDelayMs(3), 20000);
});

test("outbox retry delay is capped at five minutes", () => {
  assert.equal(getOrderFulfillmentRetryDelayMs(8), 300000);
  assert.equal(getOrderFulfillmentRetryDelayMs(20), 300000);
});
