import * as quoteService from "./shipping.quote.service.js";

export const createCustomerQuote = async (req, res) => {
  const quote = await quoteService.createCustomerQuote({
    userId: req.user.id,
    addressId: req.body.addressId,
  });
  res.status(201).json({ success: true, data: quote });
};
