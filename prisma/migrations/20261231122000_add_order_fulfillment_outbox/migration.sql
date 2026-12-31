CREATE TABLE "OrderFulfillmentJob" (
  "id" TEXT NOT NULL,
  "orderId" TEXT NOT NULL,
  "status" TEXT NOT NULL DEFAULT 'PENDING',
  "attempts" INTEGER NOT NULL DEFAULT 0,
  "availableAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "lockedAt" TIMESTAMP(3),
  "completedAt" TIMESTAMP(3),
  "lastError" TEXT,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "OrderFulfillmentJob_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "OrderFulfillmentJob_orderId_fkey"
    FOREIGN KEY ("orderId") REFERENCES "Order"("id")
    ON DELETE CASCADE ON UPDATE CASCADE
);

CREATE UNIQUE INDEX "OrderFulfillmentJob_orderId_key"
  ON "OrderFulfillmentJob"("orderId");

CREATE INDEX "OrderFulfillmentJob_status_availableAt_idx"
  ON "OrderFulfillmentJob"("status", "availableAt");

-- Recover paid orders whose previous Redis queue submission was lost.
INSERT INTO "OrderFulfillmentJob" (
  "id", "orderId", "status", "attempts", "availableAt", "createdAt", "updatedAt"
)
SELECT
  'legacy_' || md5(o."id"),
  o."id",
  'PENDING',
  0,
  CURRENT_TIMESTAMP,
  CURRENT_TIMESTAMP,
  CURRENT_TIMESTAMP
FROM "Order" AS o
WHERE o."status" IN ('CONFIRMED', 'PROCESSING')
  AND EXISTS (
    SELECT 1 FROM "Payment" AS p
    WHERE p."orderId" = o."id"
      AND p."paymentType" = 'ORDER_PAYMENT'
      AND p."status" = 'SUCCESS'
  )
  AND EXISTS (
    SELECT 1 FROM "OrderItem" AS i WHERE i."orderId" = o."id"
  )
  AND NOT EXISTS (
    SELECT 1 FROM "Fulfillment" AS f WHERE f."orderId" = o."id"
  )
ON CONFLICT ("orderId") DO NOTHING;


-- Keep this internal queue table out of Supabase Data API roles.
DO $outbox$
DECLARE
  api_role TEXT;
BEGIN
  FOREACH api_role IN ARRAY ARRAY['anon', 'authenticated', 'service_role'] LOOP
    IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = api_role) THEN
      EXECUTE format(
        'REVOKE ALL ON TABLE public."OrderFulfillmentJob" FROM %I',
        api_role
      );
    END IF;
  END LOOP;
END
$outbox$;
