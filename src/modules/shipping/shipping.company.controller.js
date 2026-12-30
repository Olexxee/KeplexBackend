import * as companyService from "./shipping.company.service.js";

export const createCompany = async (req, res) => {
  const company = await companyService.createCompany(req.body);
  res.status(201).json({ success: true, data: company });
};

export const listCompanies = async (_req, res) => {
  const companies = await companyService.listCompanies();
  res.json({ success: true, data: companies });
};

export const updateCompany = async (req, res) => {
  const company = await companyService.updateCompany(req.params.id, req.body);
  res.json({ success: true, data: company });
};

export const listCompanyRates = async (req, res) => {
  const rates = await companyService.listCompanyRates(req.params.companyId);
  res.json({ success: true, data: rates });
};

export const createCompanyRate = async (req, res) => {
  const rate = await companyService.createCompanyRate(req.params.companyId, req.body);
  res.status(201).json({ success: true, data: rate });
};

export const updateCompanyRate = async (req, res) => {
  const rate = await companyService.updateCompanyRate(req.params.rateId, req.body);
  res.json({ success: true, data: rate });
};
