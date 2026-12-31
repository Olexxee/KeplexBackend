import { BadRequestError } from "../../classes/errorClasses.js";

// FlexPay shipping is not yet quote-backed. Fail closed unless every
// selected item is explicitly local for both fulfillment and shipping.
export const assertFlexPayLocalOnly = (items = []) => {
  if (!items.length) {
    throw new BadRequestError("At least one item is required");
  }

  const unsupported = items.find((item) =>
    String(item.shippingType || "").toUpperCase() !== "LOCAL" ||
    String(item.fulfillmentType || "").toUpperCase() !== "LOCAL"
  );

  if (unsupported) {
    throw new BadRequestError(
      "FlexPay is temporarily available for LOCAL shipping and fulfillment items only. Choose pay in full for AIR, SEA, import, preorder, or digital items.",
    );
  }
};
