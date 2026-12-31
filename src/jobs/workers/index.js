import { startOrderFulfillmentWorker } from "../orderFulfillmentOutbox.js";

startOrderFulfillmentWorker().catch((error) => {
  console.error("[ORDER OUTBOX] Worker startup failed:", error);
  process.exit(1);
});
