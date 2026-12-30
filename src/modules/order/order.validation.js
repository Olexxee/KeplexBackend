import Joi from "joi";

export const checkoutSchema = Joi.object({
  addressId: Joi.string().trim().optional(),
  deliveryAddress: Joi.string().trim().allow(null, "").optional(),
  shippingQuoteId: Joi.string().trim().optional(),
  shippingSelections: Joi.object({
    AIR: Joi.string().trim().optional(),
    SEA: Joi.string().trim().optional(),
  }).optional(),
  paymentProvider: Joi.string().valid("PAYSTACK").optional(),
  notes: Joi.string().trim().allow(null, "").optional(),
  fulfillmentGroups: Joi.object().optional(),
}).custom((value, helpers) => {
  if (value.shippingQuoteId && !value.addressId && !value.deliveryAddress) {
    return helpers.error("any.invalid", { message: "A delivery address is required with a shipping quote" });
  }
  if (!value.shippingQuoteId && value.shippingSelections) {
    return helpers.error("any.invalid", { message: "Shipping selections require a shippingQuoteId" });
  }
  return value;
});

export const updateOrderStatusSchema = Joi.object({
  status: Joi.string()
    .valid(
      "PENDING",
      "CONFIRMED",
      "PROCESSING",
      "SHIPPED",
      "DELIVERED",
      "COMPLETED",
      "CANCELLED",
    )
    .required(),
});

export const updateCBMSchema = Joi.object({
  totalCBM: Joi.number().min(0).required(),
  totalChargeableWeight: Joi.number().min(0).required(),
  items: Joi.array()
    .items(
      Joi.object({
        variantId: Joi.string().required(),
        cbm: Joi.number().min(0).required(),
        chargeableWeight: Joi.number().min(0).required(),
      }),
    )
    .optional(),
  measurements: Joi.object().optional(),
  notes: Joi.string().allow(null, "").optional(),
});

export const orderIdSchema = Joi.object({
  id: Joi.string().required(),
});

export const orderNumberSchema = Joi.object({
  orderNumber: Joi.string().required(),
});

export const getMyOrdersQuerySchema = Joi.object({
  page: Joi.number().integer().min(1).default(1),
  limit: Joi.number().integer().min(1).max(100).default(20),
  status: Joi.string()
    .valid(
      "PENDING",
      "CONFIRMED",
      "PROCESSING",
      "SHIPPED",
      "DELIVERED",
      "COMPLETED",
      "CANCELLED",
    )
    .optional(),
  search: Joi.string().trim().max(100).optional(),
  startDate: Joi.date().optional(),
  endDate: Joi.date().optional(),
});

export const getAllOrdersQuerySchema = getMyOrdersQuerySchema.keys({
  userId: Joi.string().optional(),
});
