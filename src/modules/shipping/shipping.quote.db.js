import { prisma } from "../../config/prisma.js";

export const createQuote = (data) =>
  prisma.shippingQuote.create({
    data,
    include: {
      options: {
        include: { company: true },
        orderBy: [{ method: "asc" }, { shippingCost: "asc" }],
      },
    },
  });

export const findQuoteForCheckout = (id, tx = prisma) =>
  tx.shippingQuote.findUnique({
    where: { id },
    include: {
      options: {
        include: { company: true, rate: true },
      },
    },
  });

export const consumeQuote = (id, totalShippingCost, tx) =>
  tx.shippingQuote.updateMany({
    where: { id, status: "ACTIVE", expiresAt: { gt: new Date() } },
    data: { status: "CONSUMED", totalShippingCost },
  });

export const findEligibleRates = (methods, now = new Date()) =>
  prisma.shippingRate.findMany({
    where: {
      method: { in: methods },
      isActive: true,
      effectiveFrom: { lte: now },
      OR: [{ effectiveUntil: null }, { effectiveUntil: { gt: now } }],
      company: { isActive: true },
    },
    include: { company: true },
    orderBy: [{ method: "asc" }, { company: { name: "asc" } }],
  });
