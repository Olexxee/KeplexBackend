import { createHash } from "node:crypto";
import {
  BadRequestError,
  NotFoundError,
} from "../../classes/errorClasses.js";
import * as cartDb from "../cart/cart.db.js";
import * as addressDb from "../address/address.db.js";
import { ShippingCalculator } from "./shipping.calculator.js";
import * as shippingService from "./shipping.service.js";
import * as quoteDb from "./shipping.quote.db.js";

const QUOTE_TTL_MINUTES = 20;
const roundMoney = (value) => Number(Number(value).toFixed(2));

export const requiresCarrierSelection = (items = []) =>
  items.some((item) => ["AIR", "SEA"].includes(
    String(item.shippingType || "LOCAL").toUpperCase(),
  ));

export const buildShippingItemsFromCart = (cart) =>
  cart.items.map((cartItem) => {
    const variant = cartItem.variant;
    if (!variant) throw new BadRequestError("A cart item has no valid product variant");

    const actualWeight = Number(variant.actualWeight);
    const storedWeight = Number(variant.weight);
    const weight = Number.isFinite(actualWeight) && actualWeight > 0
      ? actualWeight
      : storedWeight;
    const shippingType = String(variant.shippingType || "LOCAL").toUpperCase();
    if (shippingType !== "DIGITAL" && (!Number.isFinite(weight) || weight <= 0)) {
      throw new BadRequestError(`Shipping weight is missing or invalid for SKU ${variant.sku}`);
    }
    if (["AIR", "SEA"].includes(shippingType)) {
      try {
        ShippingCalculator.validateDimensions({
          length: variant.length,
          width: variant.width,
          height: variant.height,
          unit: "cm",
        });
      } catch (error) {
        throw new BadRequestError(
          `Valid dimensions in centimetres are required for ${shippingType} shipping (SKU ${variant.sku}): ${error.message}`,
        );
      }
    }

    return {
      variantId: cartItem.variantId,
      name: variant.product?.name || "Product",
      sku: variant.sku,
      quantity: Number(cartItem.quantity),
      unitPrice: Number(cartItem.unitPriceSnapshot),
      length: variant.length == null ? null : Number(variant.length),
      width: variant.width == null ? null : Number(variant.width),
      height: variant.height == null ? null : Number(variant.height),
      actualWeight: weight,
      shippingType,
      fulfillmentType: variant.fulfillmentType || "LOCAL",
    };
  });

const cartFingerprint = ({ userId, cart, address, items }) => {
  const canonical = {
    userId,
    cartId: cart.id,
    addressId: address.id,
    destination: {
      city: address.city,
      state: address.state || null,
      country: address.country || "NG",
    },
    items: items.map((item) => ({
      variantId: item.variantId,
      quantity: item.quantity,
      unitPrice: item.unitPrice,
      shippingType: item.shippingType,
      fulfillmentType: item.fulfillmentType,
      length: item.length,
      width: item.width,
      height: item.height,
      actualWeight: item.actualWeight,
    })).sort((a, b) => a.variantId.localeCompare(b.variantId)),
  };
  return createHash("sha256").update(JSON.stringify(canonical)).digest("hex");
};

const groupMetrics = (items) => ({
  itemCount: items.length,
  quantity: items.reduce((sum, item) => sum + item.quantity, 0),
  totalCBM: Number(items.reduce((sum, item) => sum + item.cbm, 0).toFixed(4)),
  totalActualWeight: Number(items.reduce((sum, item) => sum + item.actualWeight, 0).toFixed(2)),
  totalChargeableWeight: Number(items.reduce((sum, item) => sum + item.chargeableWeight, 0).toFixed(2)),
  subtotal: roundMoney(items.reduce((sum, item) => sum + item.subtotal, 0)),
  variantIds: items.map((item) => item.variantId),
});

export const calculateCarrierPrice = (rate, metrics) => {
  const variableCost = rate.method === "AIR"
    ? metrics.totalChargeableWeight * Number(rate.ratePerKg)
    : metrics.totalCBM * Number(rate.ratePerCBM);
  const beforeMinimum = variableCost + Number(rate.baseCharge) + Number(rate.handlingFee);
  const shippingCost = roundMoney(Math.max(beforeMinimum, Number(rate.minCharge)));
  return {
    shippingCost,
    minimumApplied: shippingCost > roundMoney(beforeMinimum),
    baseCharge: roundMoney(rate.baseCharge),
    handlingFee: roundMoney(rate.handlingFee),
  };
};

export const createCustomerQuote = async ({ userId, addressId }) => {
  const cart = await cartDb.findActiveCartByUserId(userId);
  if (!cart?.items?.length) throw new BadRequestError("Your cart is empty");

  const address = await addressDb.findAddressById(addressId);
  if (!address || address.userId !== userId) {
    throw new BadRequestError("Select a valid delivery address");
  }
  if ((address.country || "NG").toUpperCase() !== "NG") {
    throw new BadRequestError("Carrier comparison is currently available for Nigeria only");
  }

  const items = buildShippingItemsFromCart(cart);
  const calculated = ShippingCalculator.calculateOrder(items);
  const grouped = {
    AIR: calculated.items.filter((item) => item.shippingType === "AIR"),
    SEA: calculated.items.filter((item) => item.shippingType === "SEA"),
  };
  const legacyItems = calculated.items.filter((item) =>
    !["AIR", "SEA"].includes(item.shippingType),
  );

  let localShippingCost = 0;
  if (legacyItems.length) {
    const legacyQuote = await shippingService.calculateShippingQuote({
      items: legacyItems,
      destination: { city: address.city, state: address.state, country: address.country },
      freeShippingSubtotal: calculated.subtotal,
    });
    localShippingCost = roundMoney(legacyQuote.shippingCost);
  }

  const methods = Object.keys(grouped).filter((method) => grouped[method].length);
  const rates = methods.length ? await quoteDb.findEligibleRates(methods) : [];
  const optionCreates = [];

  for (const method of methods) {
    const metrics = groupMetrics(grouped[method]);
    const methodRates = rates.filter((rate) => rate.method === method);
    for (const rate of methodRates) {
      const price = calculateCarrierPrice(rate, metrics);
      optionCreates.push({
        companyId: rate.companyId,
        rateId: rate.id,
        method,
        ...price,
        currency: "NGN",
        metricsSnapshot: metrics,
        rateSnapshot: {
          method: rate.method,
          ratePerKg: rate.ratePerKg == null ? null : Number(rate.ratePerKg),
          ratePerCBM: rate.ratePerCBM == null ? null : Number(rate.ratePerCBM),
          baseCharge: Number(rate.baseCharge),
          handlingFee: Number(rate.handlingFee),
          minCharge: Number(rate.minCharge),
          currency: rate.currency,
          effectiveFrom: rate.effectiveFrom.toISOString(),
          effectiveUntil: rate.effectiveUntil?.toISOString() || null,
        },
      });
    }
  }

  const subtotal = roundMoney(calculated.subtotal);
  const expiresAt = new Date(Date.now() + QUOTE_TTL_MINUTES * 60 * 1000);
  const quote = await quoteDb.createQuote({
    userId,
    cartId: cart.id,
    addressId: address.id,
    cartFingerprint: cartFingerprint({ userId, cart, address, items }),
    destination: {
      city: address.city,
      state: address.state || null,
      country: address.country || "NG",
    },
    currency: "NGN",
    subtotal,
    localShippingCost,
    totalShippingCost: localShippingCost,
    expiresAt,
    options: { create: optionCreates },
  });

  return {
    id: quote.id,
    currency: quote.currency,
    subtotal: Number(quote.subtotal),
    localShippingCost: Number(quote.localShippingCost),
    expiresAt: quote.expiresAt,
    status: quote.status,
    metrics: {
      totalCBM: calculated.totalCBM,
      totalActualWeight: calculated.totalActualWeight,
      totalChargeableWeight: calculated.totalChargeableWeight,
    },
    items: calculated.items,
    groups: methods.map((method) => ({
      method,
      metrics: groupMetrics(grouped[method]),
      options: quote.options.filter((option) => option.method === method).map((option) => ({
        id: option.id,
        companyId: option.companyId,
        companyName: option.company.name,
        method: option.method,
        shippingCost: Number(option.shippingCost),
        currency: option.currency,
        baseCharge: Number(option.baseCharge),
        handlingFee: Number(option.handlingFee),
        minimumApplied: option.minimumApplied,
      })),
    })),
    unavailableMethods: methods.filter((method) =>
      !quote.options.some((option) => option.method === method),
    ),
    message: "Choose one carrier option for each AIR or SEA group. Local shipping remains priced separately.",
  };
};

export const validateQuoteForCheckout = async ({
  userId,
  quoteId,
  selections = {},
  cart,
  address,
  items,
  tx,
}) => {
  const quote = await quoteDb.findQuoteForCheckout(quoteId, tx);
  if (!quote || quote.userId !== userId) throw new NotFoundError("Shipping quote not found");
  if (quote.status !== "ACTIVE") throw new BadRequestError("This shipping quote is no longer active");
  if (quote.expiresAt <= new Date()) throw new BadRequestError("This shipping quote has expired; request a new quote");
  if (quote.cartId !== cart.id || quote.addressId !== address.id) {
    throw new BadRequestError("The cart or delivery address has changed; request a new shipping quote");
  }
  const fingerprint = cartFingerprint({ userId, cart, address, items });
  if (quote.cartFingerprint !== fingerprint) {
    throw new BadRequestError("Your cart has changed since this quote was created; request a new shipping quote");
  }

  const expectedMethods = [...new Set(items.map((item) => item.shippingType).filter((method) => ["AIR", "SEA"].includes(method)))];
  const selected = [];
  for (const method of expectedMethods) {
    const optionId = selections[method];
    if (!optionId) throw new BadRequestError(`Select a shipping company for the ${method} shipment`);
    const option = quote.options.find((candidate) =>
      candidate.id === optionId && candidate.method === method,
    );
    if (!option) throw new BadRequestError(`The selected ${method} shipping option does not belong to this quote`);
    selected.push(option);
  }

  for (const method of Object.keys(selections)) {
    if (!expectedMethods.includes(method)) {
      throw new BadRequestError(`Unexpected shipping selection: ${method}`);
    }
  }

  const calculated = ShippingCalculator.calculateOrder(items);
  const totalShippingCost = roundMoney(
    Number(quote.localShippingCost) +
    selected.reduce((sum, option) => sum + Number(option.shippingCost), 0),
  );

  return {
    quote,
    quoteId: quote.id,
    selectedOptions: selected,
    shippingCost: totalShippingCost,
    items: calculated.items,
    subtotal: roundMoney(calculated.subtotal),
    totalCBM: calculated.totalCBM,
  };
};
