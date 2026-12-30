import { Router } from "express";
import * as shippingController from "./shipping.controller.js";
import * as companyController from "./shipping.company.controller.js";
import * as quoteController from "./shipping.quote.controller.js";
import { createCustomerQuoteSchema } from "./shipping.quote.validation.js";
import { createCompanySchema, updateCompanySchema, createCompanyRateSchema, updateCompanyRateSchema } from "./shipping.company.validation.js";
import {
  createShippingConfigSchema,
  updateShippingConfigSchema,
  createShippingRuleSchema,
  updateShippingRuleSchema,
  shippingQuoteSchema,
  variantCBMSchema,
  orderCBMSchema,
} from "./shipping.validation.js";
import {
  validateBody,
  validateParams,
  validateQuery,
} from "../../middlewares/validateMiddleware.js";
import { authMiddleware } from "../../middlewares/authMiddleware.js";
import { roleMiddleware } from "../../middlewares/roleMiddleware.js";

const shippingRouter = Router();


shippingRouter.post(
  "/quotes",
  authMiddleware,
  validateBody(createCustomerQuoteSchema),
  quoteController.createCustomerQuote,
);

/* Carrier administration (Nigeria / NGN initial release). */
shippingRouter.post(
  "/companies",
  authMiddleware,
  roleMiddleware("ADMIN", "SUPER_ADMIN"),
  validateBody(createCompanySchema),
  companyController.createCompany,
);

shippingRouter.get(
  "/companies",
  authMiddleware,
  roleMiddleware("ADMIN", "SUPER_ADMIN"),
  companyController.listCompanies,
);

shippingRouter.patch(
  "/companies/:id",
  authMiddleware,
  roleMiddleware("ADMIN", "SUPER_ADMIN"),
  validateBody(updateCompanySchema),
  companyController.updateCompany,
);

shippingRouter.get(
  "/companies/:companyId/rates",
  authMiddleware,
  roleMiddleware("ADMIN", "SUPER_ADMIN"),
  companyController.listCompanyRates,
);

shippingRouter.post(
  "/companies/:companyId/rates",
  authMiddleware,
  roleMiddleware("ADMIN", "SUPER_ADMIN"),
  validateBody(createCompanyRateSchema),
  companyController.createCompanyRate,
);

shippingRouter.patch(
  "/rates/:rateId",
  authMiddleware,
  roleMiddleware("ADMIN", "SUPER_ADMIN"),
  validateBody(updateCompanyRateSchema),
  companyController.updateCompanyRate,
);



// ============================================================
// STOREFRONT (PUBLIC)
// ============================================================

shippingRouter.get(
  "/storefront",
  shippingController.getStorefrontShipping,
);

// ============================================================
// SHIPPING QUOTE
// ============================================================

shippingRouter.post(
  "/quote",
  validateBody(shippingQuoteSchema),
  shippingController.calculateShippingQuote,
);

// ============================================================
// SHIPPING CONFIGURATION
// ============================================================

shippingRouter.post(
  "/configurations",
  authMiddleware,
  roleMiddleware("ADMIN", "SUPER_ADMIN"),
  validateBody(createShippingConfigSchema),
  shippingController.createShippingConfig,
);

shippingRouter.get(
  "/configurations",
  authMiddleware,
  roleMiddleware("ADMIN", "SUPER_ADMIN"),
  shippingController.getShippingConfigs,
);

shippingRouter.get(
  "/configurations/active",
  authMiddleware,
  roleMiddleware("ADMIN", "SUPER_ADMIN"),
  shippingController.getActiveShippingConfig,
);

shippingRouter.get(
  "/configurations/:id",
  authMiddleware,
  roleMiddleware("ADMIN", "SUPER_ADMIN"),
  shippingController.getShippingConfig,
);

shippingRouter.patch(
  "/configurations/:id",
  authMiddleware,
  roleMiddleware("ADMIN", "SUPER_ADMIN"),
  validateBody(updateShippingConfigSchema),
  shippingController.updateShippingConfig,
);

// ============================================================
// SHIPPING RULES
// ============================================================

shippingRouter.post(
  "/rules",
  authMiddleware,
  roleMiddleware("ADMIN", "SUPER_ADMIN"),
  validateBody(createShippingRuleSchema),
  shippingController.createShippingRule,
);

shippingRouter.get(
  "/rules",
  authMiddleware,
  roleMiddleware("ADMIN", "SUPER_ADMIN"),
  shippingController.getShippingRules,
);

shippingRouter.get(
  "/rules/:id",
  authMiddleware,
  roleMiddleware("ADMIN", "SUPER_ADMIN"),
  shippingController.getShippingRule,
);

shippingRouter.patch(
  "/rules/:id",
  authMiddleware,
  roleMiddleware("ADMIN", "SUPER_ADMIN"),
  validateBody(updateShippingRuleSchema),
  shippingController.updateShippingRule,
);

shippingRouter.delete(
  "/rules/:id",
  authMiddleware,
  roleMiddleware("ADMIN", "SUPER_ADMIN"),
  shippingController.deleteShippingRule,
);

// ============================================================
// SHIPPING CALCULATIONS
// ============================================================

shippingRouter.post(
  "/calculate-cbm",
  authMiddleware,
  roleMiddleware("ADMIN", "SUPER_ADMIN"),
  validateBody(variantCBMSchema),
  shippingController.calculateCBMForVariant,
);

shippingRouter.post(
  "/orders/calculate-cbm",
  authMiddleware,
  roleMiddleware("ADMIN", "SUPER_ADMIN"),
  validateBody(orderCBMSchema),
  shippingController.updateOrderWithCBM,
);

export default shippingRouter;

