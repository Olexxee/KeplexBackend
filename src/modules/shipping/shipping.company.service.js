import {
  BadRequestError,
  NotFoundError,
} from "../../classes/errorClasses.js";
import * as companyDb from "./shipping.company.db.js";

const normalizeCode = (value) => value.trim().toUpperCase();

const validateRate = (data) => {
  if (data.method === "AIR") {
    if (data.ratePerKg == null || !Number.isFinite(Number(data.ratePerKg)) || Number(data.ratePerKg) <= 0) {
      throw new BadRequestError("AIR rates require a positive ratePerKg");
    }
    if (data.ratePerCBM != null) {
      throw new BadRequestError("AIR rates must not define ratePerCBM");
    }
  } else if (data.method === "SEA") {
    if (data.ratePerCBM == null || !Number.isFinite(Number(data.ratePerCBM)) || Number(data.ratePerCBM) <= 0) {
      throw new BadRequestError("SEA rates require a positive ratePerCBM");
    }
    if (data.ratePerKg != null) {
      throw new BadRequestError("SEA rates must not define ratePerKg");
    }
  } else {
    throw new BadRequestError("Carrier rates support AIR or SEA only");
  }

  for (const field of ["baseCharge", "handlingFee", "minCharge"]) {
    if (data[field] != null && (!Number.isFinite(Number(data[field])) || Number(data[field]) < 0)) {
      throw new BadRequestError(`${field} must be a non-negative number`);
    }
  }

  if (data.currency && data.currency !== "NGN") {
    throw new BadRequestError("Only NGN carrier rates are supported in this release");
  }

  if (
    data.effectiveUntil &&
    data.effectiveFrom &&
    new Date(data.effectiveUntil) <= new Date(data.effectiveFrom)
  ) {
    throw new BadRequestError("effectiveUntil must be later than effectiveFrom");
  }
  if (data.isActive && data.effectiveFrom && new Date(data.effectiveFrom) > new Date()) {
    throw new BadRequestError("A future-effective rate cannot be active yet");
  }
  if (data.isActive && data.effectiveUntil && new Date(data.effectiveUntil) <= new Date()) {
    throw new BadRequestError("An expired rate cannot be active");
  }
};

export const createCompany = async (data) => {
  const name = data.name.trim();
  const code = normalizeCode(data.code);
  if (await companyDb.findCompanyByCode(code)) {
    throw new BadRequestError("A shipping company with this code already exists");
  }
  return companyDb.createCompany({
    ...data,
    name,
    code,
    email: data.email?.trim() || null,
    phone: data.phone?.trim() || null,
    website: data.website?.trim() || null,
    contactName: data.contactName?.trim() || null,
    notes: data.notes?.trim() || null,
  });
};

export const listCompanies = () => companyDb.listCompanies();

export const updateCompany = async (id, data) => {
  const existing = await companyDb.findCompanyById(id);
  if (!existing) throw new NotFoundError("Shipping company not found");
  const update = { ...data };
  if (data.name !== undefined) update.name = data.name.trim();
  if (data.code !== undefined) {
    update.code = normalizeCode(data.code);
    const duplicate = await companyDb.findCompanyByCode(update.code);
    if (duplicate && duplicate.id !== id) {
      throw new BadRequestError("A shipping company with this code already exists");
    }
  }
  for (const field of ["email", "phone", "website", "contactName", "notes"]) {
    if (field in update) update[field] = update[field]?.trim() || null;
  }
  return companyDb.updateCompany(id, update);
};

export const listCompanyRates = async (companyId) => {
  const company = await companyDb.findCompanyById(companyId);
  if (!company) throw new NotFoundError("Shipping company not found");
  return companyDb.listCompanyRates(companyId);
};

export const createCompanyRate = async (companyId, data) => {
  const company = await companyDb.findCompanyById(companyId);
  if (!company) throw new NotFoundError("Shipping company not found");
  if (!company.isActive && data.isActive !== false) {
    throw new BadRequestError("Activate the shipping company before activating a rate");
  }
  validateRate({ ...data, effectiveFrom: data.effectiveFrom ? new Date(data.effectiveFrom) : new Date() });

  const normalized = {
    companyId,
    method: data.method,
    ratePerKg: data.ratePerKg ?? null,
    ratePerCBM: data.ratePerCBM ?? null,
    baseCharge: data.baseCharge ?? 0,
    handlingFee: data.handlingFee ?? 0,
    minCharge: data.minCharge ?? 0,
    currency: "NGN",
    effectiveFrom: data.effectiveFrom ? new Date(data.effectiveFrom) : new Date(),
    effectiveUntil: data.effectiveUntil ? new Date(data.effectiveUntil) : null,
    isActive: data.isActive ?? true,
  };

  return companyDb.withTransaction(async (tx) => {
    if (normalized.isActive) {
      await companyDb.deactivateOtherActiveRates(
        { companyId, method: normalized.method },
        tx,
      );
    }
    return companyDb.createRate(normalized, tx);
  });
};

export const updateCompanyRate = async (id, data) => {
  const existing = await companyDb.findRateById(id);
  if (!existing) throw new NotFoundError("Shipping rate not found");
  const merged = { ...existing, ...data, method: existing.method };
  validateRate(merged);
  const update = {};
  for (const field of [
    "ratePerKg", "ratePerCBM", "baseCharge", "handlingFee",
    "minCharge", "effectiveFrom", "effectiveUntil", "isActive",
  ]) {
    if (field in data) {
      update[field] =
        field === "effectiveFrom" || field === "effectiveUntil"
          ? (data[field] ? new Date(data[field]) : null)
          : data[field];
    }
  }

  return companyDb.withTransaction(async (tx) => {
    if (update.isActive === true) {
      if (!existing.company.isActive) {
        throw new BadRequestError("Activate the shipping company before activating a rate");
      }
      await companyDb.deactivateOtherActiveRates(
        { companyId: existing.companyId, method: existing.method, exceptId: id },
        tx,
      );
    }
    return companyDb.updateRate(id, update, tx);
  });
};
