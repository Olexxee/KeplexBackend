-- The historical baseline migration predates ShippingMethod. Production databases
-- already have this enum; clean CI databases need it created before these tables.
DO $body$
BEGIN
  CREATE TYPE "ShippingMethod" AS ENUM ('LOCAL', 'IMPORT', 'SEA', 'AIR', 'DIGITAL');
EXCEPTION
  WHEN duplicate_object THEN NULL;
END
$body$;

-- Carrier-managed AIR and SEA rates and immutable accepted order shipping.
CREATE TYPE "ShippingQuoteStatus" AS ENUM ('ACTIVE', 'CONSUMED', 'EXPIRED', 'INVALIDATED');

CREATE TABLE "ShippingCompany" (
  "id" TEXT NOT NULL,
  "name" TEXT NOT NULL,
  "code" TEXT NOT NULL,
  "contactName" TEXT,
  "email" TEXT,
  "phone" TEXT,
  "website" TEXT,
  "notes" TEXT,
  "isActive" BOOLEAN NOT NULL DEFAULT true,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" TIMESTAMP(3) NOT NULL,
  CONSTRAINT "ShippingCompany_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "ShippingRate" (
  "id" TEXT NOT NULL,
  "companyId" TEXT NOT NULL,
  "method" "ShippingMethod" NOT NULL,
  "ratePerKg" DECIMAL(12,2),
  "ratePerCBM" DECIMAL(12,2),
  "baseCharge" DECIMAL(12,2) NOT NULL DEFAULT 0,
  "handlingFee" DECIMAL(12,2) NOT NULL DEFAULT 0,
  "minCharge" DECIMAL(12,2) NOT NULL DEFAULT 0,
  "currency" TEXT NOT NULL DEFAULT 'NGN',
  "effectiveFrom" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "effectiveUntil" TIMESTAMP(3),
  "isActive" BOOLEAN NOT NULL DEFAULT true,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" TIMESTAMP(3) NOT NULL,
  CONSTRAINT "ShippingRate_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "ShippingQuote" (
  "id" TEXT NOT NULL,
  "userId" TEXT NOT NULL,
  "cartId" TEXT NOT NULL,
  "addressId" TEXT NOT NULL,
  "cartFingerprint" TEXT NOT NULL,
  "destination" JSONB NOT NULL,
  "currency" TEXT NOT NULL DEFAULT 'NGN',
  "subtotal" DECIMAL(12,2) NOT NULL,
  "localShippingCost" DECIMAL(12,2) NOT NULL DEFAULT 0,
  "totalShippingCost" DECIMAL(12,2) NOT NULL DEFAULT 0,
  "status" "ShippingQuoteStatus" NOT NULL DEFAULT 'ACTIVE',
  "expiresAt" TIMESTAMP(3) NOT NULL,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" TIMESTAMP(3) NOT NULL,
  CONSTRAINT "ShippingQuote_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "ShippingQuoteOption" (
  "id" TEXT NOT NULL,
  "quoteId" TEXT NOT NULL,
  "companyId" TEXT NOT NULL,
  "rateId" TEXT NOT NULL,
  "method" "ShippingMethod" NOT NULL,
  "shippingCost" DECIMAL(12,2) NOT NULL,
  "baseCharge" DECIMAL(12,2) NOT NULL DEFAULT 0,
  "handlingFee" DECIMAL(12,2) NOT NULL DEFAULT 0,
  "minimumApplied" BOOLEAN NOT NULL DEFAULT false,
  "currency" TEXT NOT NULL DEFAULT 'NGN',
  "metricsSnapshot" JSONB NOT NULL,
  "rateSnapshot" JSONB NOT NULL,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "ShippingQuoteOption_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "OrderShipping" (
  "id" TEXT NOT NULL,
  "orderId" TEXT NOT NULL,
  "companyId" TEXT NOT NULL,
  "rateId" TEXT NOT NULL,
  "quoteOptionId" TEXT,
  "method" "ShippingMethod" NOT NULL,
  "carrierNameSnapshot" TEXT NOT NULL,
  "shippingCost" DECIMAL(12,2) NOT NULL,
  "currency" TEXT NOT NULL DEFAULT 'NGN',
  "rateSnapshot" JSONB NOT NULL,
  "metricsSnapshot" JSONB NOT NULL,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "OrderShipping_pkey" PRIMARY KEY ("id")
);

ALTER TABLE "Fulfillment" ADD COLUMN "orderShippingId" TEXT;

CREATE UNIQUE INDEX "ShippingCompany_code_key" ON "ShippingCompany"("code");
CREATE INDEX "ShippingCompany_isActive_idx" ON "ShippingCompany"("isActive");
CREATE INDEX "ShippingCompany_name_idx" ON "ShippingCompany"("name");
CREATE INDEX "ShippingRate_companyId_method_isActive_idx" ON "ShippingRate"("companyId", "method", "isActive");
-- Enforce one active rate per carrier and method even under concurrent admin writes.
CREATE UNIQUE INDEX "ShippingRate_one_active_per_company_method_key"
  ON "ShippingRate"("companyId", "method") WHERE "isActive" = true;
ALTER TABLE "ShippingRate" ADD CONSTRAINT "ShippingRate_effective_window_check"
  CHECK ("effectiveUntil" IS NULL OR "effectiveUntil" > "effectiveFrom");
ALTER TABLE "ShippingRate" ADD CONSTRAINT "ShippingRate_method_price_check"
  CHECK (
    ("method" = 'AIR' AND "ratePerKg" IS NOT NULL AND "ratePerKg" > 0 AND "ratePerCBM" IS NULL)
    OR
    ("method" = 'SEA' AND "ratePerCBM" IS NOT NULL AND "ratePerCBM" > 0 AND "ratePerKg" IS NULL)
  );
ALTER TABLE "ShippingRate" ADD CONSTRAINT "ShippingRate_currency_check"
  CHECK ("currency" = 'NGN');
ALTER TABLE "ShippingRate" ADD CONSTRAINT "ShippingRate_fixed_fees_nonnegative_check"
  CHECK ("baseCharge" >= 0 AND "handlingFee" >= 0 AND "minCharge" >= 0);
ALTER TABLE "ShippingQuote" ADD CONSTRAINT "ShippingQuote_amounts_nonnegative_check"
  CHECK ("subtotal" >= 0 AND "localShippingCost" >= 0 AND "totalShippingCost" >= 0);
ALTER TABLE "ShippingQuote" ADD CONSTRAINT "ShippingQuote_currency_check"
  CHECK ("currency" = 'NGN');
ALTER TABLE "ShippingQuoteOption" ADD CONSTRAINT "ShippingQuoteOption_method_check"
  CHECK ("method" IN ('AIR', 'SEA'));
ALTER TABLE "ShippingQuoteOption" ADD CONSTRAINT "ShippingQuoteOption_amounts_check"
  CHECK ("shippingCost" >= 0 AND "baseCharge" >= 0 AND "handlingFee" >= 0);
ALTER TABLE "ShippingQuoteOption" ADD CONSTRAINT "ShippingQuoteOption_currency_check"
  CHECK ("currency" = 'NGN');
ALTER TABLE "OrderShipping" ADD CONSTRAINT "OrderShipping_method_check"
  CHECK ("method" IN ('AIR', 'SEA'));
ALTER TABLE "OrderShipping" ADD CONSTRAINT "OrderShipping_amount_check"
  CHECK ("shippingCost" >= 0);
ALTER TABLE "OrderShipping" ADD CONSTRAINT "OrderShipping_currency_check"
  CHECK ("currency" = 'NGN');
CREATE INDEX "ShippingRate_effectiveFrom_effectiveUntil_idx" ON "ShippingRate"("effectiveFrom", "effectiveUntil");
CREATE INDEX "ShippingQuote_userId_status_expiresAt_idx" ON "ShippingQuote"("userId", "status", "expiresAt");
CREATE INDEX "ShippingQuote_cartId_idx" ON "ShippingQuote"("cartId");
CREATE INDEX "ShippingQuote_expiresAt_idx" ON "ShippingQuote"("expiresAt");
CREATE UNIQUE INDEX "ShippingQuoteOption_quoteId_method_companyId_key" ON "ShippingQuoteOption"("quoteId", "method", "companyId");
CREATE INDEX "ShippingQuoteOption_companyId_method_idx" ON "ShippingQuoteOption"("companyId", "method");
CREATE INDEX "ShippingQuoteOption_rateId_idx" ON "ShippingQuoteOption"("rateId");
CREATE UNIQUE INDEX "OrderShipping_quoteOptionId_key" ON "OrderShipping"("quoteOptionId");
CREATE INDEX "OrderShipping_orderId_idx" ON "OrderShipping"("orderId");
CREATE INDEX "OrderShipping_companyId_idx" ON "OrderShipping"("companyId");
CREATE INDEX "OrderShipping_rateId_idx" ON "OrderShipping"("rateId");
CREATE INDEX "OrderShipping_method_idx" ON "OrderShipping"("method");
CREATE INDEX "Fulfillment_orderShippingId_idx" ON "Fulfillment"("orderShippingId");

ALTER TABLE "ShippingRate" ADD CONSTRAINT "ShippingRate_companyId_fkey"
  FOREIGN KEY ("companyId") REFERENCES "ShippingCompany"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "ShippingQuote" ADD CONSTRAINT "ShippingQuote_userId_fkey"
  FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "ShippingQuoteOption" ADD CONSTRAINT "ShippingQuoteOption_quoteId_fkey"
  FOREIGN KEY ("quoteId") REFERENCES "ShippingQuote"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "ShippingQuoteOption" ADD CONSTRAINT "ShippingQuoteOption_companyId_fkey"
  FOREIGN KEY ("companyId") REFERENCES "ShippingCompany"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "ShippingQuoteOption" ADD CONSTRAINT "ShippingQuoteOption_rateId_fkey"
  FOREIGN KEY ("rateId") REFERENCES "ShippingRate"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "OrderShipping" ADD CONSTRAINT "OrderShipping_orderId_fkey"
  FOREIGN KEY ("orderId") REFERENCES "Order"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "OrderShipping" ADD CONSTRAINT "OrderShipping_companyId_fkey"
  FOREIGN KEY ("companyId") REFERENCES "ShippingCompany"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "OrderShipping" ADD CONSTRAINT "OrderShipping_rateId_fkey"
  FOREIGN KEY ("rateId") REFERENCES "ShippingRate"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "OrderShipping" ADD CONSTRAINT "OrderShipping_quoteOptionId_fkey"
  FOREIGN KEY ("quoteOptionId") REFERENCES "ShippingQuoteOption"("id") ON DELETE SET NULL ON UPDATE CASCADE;
ALTER TABLE "Fulfillment" ADD CONSTRAINT "Fulfillment_orderShippingId_fkey"
  FOREIGN KEY ("orderShippingId") REFERENCES "OrderShipping"("id") ON DELETE SET NULL ON UPDATE CASCADE;
