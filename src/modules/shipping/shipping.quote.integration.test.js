import test from "node:test";
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { prisma } from "../../config/prisma.js";
import {
  buildShippingItemsFromCart,
  createCustomerQuote,
  validateQuoteForCheckout,
} from "./shipping.quote.service.js";
import { findActiveCartByUserId } from "../cart/cart.db.js";
import { findAddressById } from "../address/address.db.js";
import { consumeQuote } from "./shipping.quote.db.js";

test(
  "shipping quote lifecycle persists independent AIR/SEA options and enforces ownership, cart and expiry",
  { skip: !process.env.DATABASE_URL },
  async () => {
    const suffix = randomUUID().replaceAll("-", "").slice(0, 12);
    let user;
    let category;
    let product;
    const companyIds = [];
    let quoteIds = [];

    try {
      user = await prisma.user.create({
        data: {
          fullName: "Shipping Integration Test",
          email: `shipping-${suffix}@example.test`,
          password: "integration-test-only",
        },
      });

      category = await prisma.category.create({
        data: {
          name: `Shipping Test ${suffix}`,
          slug: `shipping-test-${suffix}`,
        },
      });

      product = await prisma.product.create({
        data: {
          name: `Shipping Test Product ${suffix}`,
          slug: `shipping-test-product-${suffix}`,
          categoryId: category.id,
        },
      });

      const airVariant = await prisma.productVariant.create({
        data: {
          productId: product.id,
          sku: `AIR-${suffix}`,
          weight: 2,
          actualWeight: 2,
          price: 10000,
          stock: 10,
          length: 10,
          width: 10,
          height: 10,
          shippingType: "AIR",
        },
      });

      const seaVariant = await prisma.productVariant.create({
        data: {
          productId: product.id,
          sku: `SEA-${suffix}`,
          weight: 3,
          actualWeight: 3,
          price: 20000,
          stock: 10,
          length: 20,
          width: 20,
          height: 20,
          shippingType: "SEA",
        },
      });

      const cart = await prisma.cart.create({
        data: { userId: user.id, status: "ACTIVE" },
      });

      const airCartItem = await prisma.cartItem.create({
        data: {
          cartId: cart.id,
          variantId: airVariant.id,
          quantity: 2,
          unitPriceSnapshot: 10000,
        },
      });

      await prisma.cartItem.create({
        data: {
          cartId: cart.id,
          variantId: seaVariant.id,
          quantity: 1,
          unitPriceSnapshot: 20000,
        },
      });

      const address = await prisma.address.create({
        data: {
          userId: user.id,
          fullName: "Shipping Integration Test",
          phone: "08000000000",
          addressLine: "1 Test Street",
          city: "Lagos",
          state: "Lagos",
          country: "NG",
        },
      });

      const companyA = await prisma.shippingCompany.create({
        data: { name: `Carrier A ${suffix}`, code: `CA${suffix}` },
      });
      const companyB = await prisma.shippingCompany.create({
        data: { name: `Carrier B ${suffix}`, code: `CB${suffix}` },
      });
      companyIds.push(companyA.id, companyB.id);

      const effectiveFrom = new Date(Date.now() - 60_000);
      const airRateA = await prisma.shippingRate.create({
        data: {
          companyId: companyA.id,
          method: "AIR",
          ratePerKg: 1000,
          baseCharge: 100,
          handlingFee: 50,
          minCharge: 0,
          currency: "NGN",
          effectiveFrom,
        },
      });
      await prisma.shippingRate.create({
        data: {
          companyId: companyB.id,
          method: "AIR",
          ratePerKg: 1200,
          baseCharge: 100,
          handlingFee: 50,
          minCharge: 0,
          currency: "NGN",
          effectiveFrom,
        },
      });
      await prisma.shippingRate.create({
        data: {
          companyId: companyA.id,
          method: "SEA",
          ratePerCBM: 50000,
          baseCharge: 200,
          handlingFee: 100,
          minCharge: 0,
          currency: "NGN",
          effectiveFrom,
        },
      });
      await prisma.shippingRate.create({
        data: {
          companyId: companyB.id,
          method: "SEA",
          ratePerCBM: 45000,
          baseCharge: 200,
          handlingFee: 100,
          minCharge: 0,
          currency: "NGN",
          effectiveFrom,
        },
      });

      const quote = await createCustomerQuote({
        userId: user.id,
        addressId: address.id,
      });
      quoteIds.push(quote.id);

      assert.deepEqual(
        quote.groups.map((group) => group.method).sort(),
        ["AIR", "SEA"],
      );
      assert.ok(quote.groups.every((group) => group.options.length === 2));

      const selections = Object.fromEntries(
        quote.groups.map((group) => [group.method, group.options[0].id]),
      );
      const activeCart = await findActiveCartByUserId(user.id);
      const shippingItems = buildShippingItemsFromCart(activeCart);

      await assert.rejects(
        validateQuoteForCheckout({
          userId: "another-user",
          quoteId: quote.id,
          selections,
          cart: activeCart,
          address,
          items: shippingItems,
        }),
        /Shipping quote not found/,
      );

      const secondQuote = await createCustomerQuote({
        userId: user.id,
        addressId: address.id,
      });
      quoteIds.push(secondQuote.id);
      const secondSelections = Object.fromEntries(
        secondQuote.groups.map((group) => [group.method, group.options[0].id]),
      );

      await prisma.cartItem.update({
        where: { id: airCartItem.id },
        data: { quantity: 3 },
      });
      const changedCart = await findActiveCartByUserId(user.id);
      await assert.rejects(
        validateQuoteForCheckout({
          userId: user.id,
          quoteId: quote.id,
          selections,
          cart: changedCart,
          address,
          items: buildShippingItemsFromCart(changedCart),
        }),
        /cart has changed/,
      );

      await prisma.cartItem.update({
        where: { id: airCartItem.id },
        data: { quantity: 2 },
      });
      await prisma.shippingCompany.update({
        where: { id: companyA.id },
        data: { isActive: false },
      });
      await prisma.shippingRate.update({
        where: { id: airRateA.id },
        data: { ratePerKg: 9000 },
      });

      const restoredCart = await findActiveCartByUserId(user.id);
      const accepted = await validateQuoteForCheckout({
        userId: user.id,
        quoteId: quote.id,
        selections,
        cart: restoredCart,
        address,
        items: buildShippingItemsFromCart(restoredCart),
      });
      const acceptedAirOption = accepted.selectedOptions.find(
        (option) => option.method === "AIR",
      );
      const originalAirOption = quote.groups
        .find((group) => group.method === "AIR")
        .options.find((option) => option.id === selections.AIR);

      assert.equal(
        Number(acceptedAirOption.shippingCost),
        Number(originalAirOption.shippingCost),
        "an existing quote must retain its calculated amount after a rate update",
      );
      assert.equal(
        Number(acceptedAirOption.rateSnapshot.ratePerKg),
        1000,
        "an existing quote must retain its original rate snapshot after company deactivation",
      );

      const consumed = await prisma.$transaction((tx) =>
        consumeQuote(quote.id, accepted.shippingCost, tx),
      );
      const consumedAgain = await prisma.$transaction((tx) =>
        consumeQuote(quote.id, accepted.shippingCost, tx),
      );
      assert.equal(consumed.count, 1);
      assert.equal(consumedAgain.count, 0, "a quote must only be consumed once");

      await prisma.shippingQuote.update({
        where: { id: secondQuote.id },
        data: { expiresAt: new Date(Date.now() - 1_000) },
      });
      await assert.rejects(
        validateQuoteForCheckout({
          userId: user.id,
          quoteId: secondQuote.id,
          selections: secondSelections,
          cart: restoredCart,
          address,
          items: buildShippingItemsFromCart(restoredCart),
        }),
        /quote has expired/,
      );

      await prisma.shippingCompany.update({
        where: { id: companyB.id },
        data: { isActive: false },
      });
      const unavailableQuote = await createCustomerQuote({
        userId: user.id,
        addressId: address.id,
      });
      quoteIds.push(unavailableQuote.id);
      assert.deepEqual(unavailableQuote.unavailableMethods.sort(), ["AIR", "SEA"]);
    } finally {
      if (quoteIds.length) {
        await prisma.shippingQuote.deleteMany({
          where: { id: { in: quoteIds } },
        });
      }
      if (companyIds.length) {
        await prisma.shippingRate.deleteMany({
          where: { companyId: { in: companyIds } },
        });
        await prisma.shippingCompany.deleteMany({
          where: { id: { in: companyIds } },
        });
      }
      if (user?.id) {
        await prisma.cart.deleteMany({ where: { userId: user.id } });
        await prisma.address.deleteMany({ where: { userId: user.id } });
      }
      if (product?.id) {
        await prisma.product.delete({ where: { id: product.id } });
      }
      if (category?.id) {
        await prisma.category.delete({ where: { id: category.id } });
      }
      if (user?.id) {
        await prisma.user.delete({ where: { id: user.id } });
      }
      await prisma.$disconnect();
    }
  },
);
