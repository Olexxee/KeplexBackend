import Joi from "joi";

export const createCustomerQuoteSchema = Joi.object({
  addressId: Joi.string().trim().required(),
});
