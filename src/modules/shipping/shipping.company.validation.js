import Joi from "joi";

const optionalMoney = Joi.number().min(0).precision(2).optional();

export const createCompanySchema = Joi.object({
  name: Joi.string().trim().min(2).max(120).required(),
  code: Joi.string().trim().alphanum().min(2).max(24).required(),
  contactName: Joi.string().trim().max(120).allow("", null).optional(),
  email: Joi.string().email().max(254).allow("", null).optional(),
  phone: Joi.string().trim().max(40).allow("", null).optional(),
  website: Joi.string().uri().max(255).allow("", null).optional(),
  notes: Joi.string().max(2000).allow("", null).optional(),
  isActive: Joi.boolean().optional(),
});

export const updateCompanySchema = Joi.object({
  name: Joi.string().trim().min(2).max(120).optional(),
  code: Joi.string().trim().alphanum().min(2).max(24).optional(),
  contactName: Joi.string().trim().max(120).allow("", null).optional(),
  email: Joi.string().email().max(254).allow("", null).optional(),
  phone: Joi.string().trim().max(40).allow("", null).optional(),
  website: Joi.string().uri().max(255).allow("", null).optional(),
  notes: Joi.string().max(2000).allow("", null).optional(),
  isActive: Joi.boolean().optional(),
}).min(1);

export const createCompanyRateSchema = Joi.object({
  method: Joi.string().valid("AIR", "SEA").required(),
  ratePerKg: optionalMoney,
  ratePerCBM: optionalMoney,
  baseCharge: optionalMoney,
  handlingFee: optionalMoney,
  minCharge: optionalMoney,
  currency: Joi.string().valid("NGN").default("NGN"),
  effectiveFrom: Joi.date().iso().optional(),
  effectiveUntil: Joi.date().iso().greater(Joi.ref("effectiveFrom")).allow(null).optional(),
  isActive: Joi.boolean().default(true),
}).custom((value, helpers) => {
  if (value.method === "AIR" && (value.ratePerKg == null || value.ratePerCBM != null)) {
    return helpers.error("any.invalid", { message: "AIR requires ratePerKg and forbids ratePerCBM" });
  }
  if (value.method === "SEA" && (value.ratePerCBM == null || value.ratePerKg != null)) {
    return helpers.error("any.invalid", { message: "SEA requires ratePerCBM and forbids ratePerKg" });
  }
  return value;
});

export const updateCompanyRateSchema = Joi.object({
  ratePerKg: optionalMoney.allow(null),
  ratePerCBM: optionalMoney.allow(null),
  baseCharge: optionalMoney,
  handlingFee: optionalMoney,
  minCharge: optionalMoney,
  effectiveFrom: Joi.date().iso().optional(),
  effectiveUntil: Joi.date().iso().allow(null).optional(),
  isActive: Joi.boolean().optional(),
}).min(1);
