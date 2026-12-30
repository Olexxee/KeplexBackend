import { prisma } from "../../config/prisma.js";

export const createCompany = (data, tx = prisma) =>
  tx.shippingCompany.create({ data });

export const findCompanyById = (id, tx = prisma) =>
  tx.shippingCompany.findUnique({
    where: { id },
    include: { rates: { orderBy: { createdAt: "desc" } } },
  });

export const findCompanyByCode = (code, tx = prisma) =>
  tx.shippingCompany.findUnique({ where: { code } });

export const listCompanies = (tx = prisma) =>
  tx.shippingCompany.findMany({
    include: { rates: { orderBy: { createdAt: "desc" } } },
    orderBy: [{ isActive: "desc" }, { name: "asc" }],
  });

export const updateCompany = (id, data, tx = prisma) =>
  tx.shippingCompany.update({ where: { id }, data });

export const findRateById = (id, tx = prisma) =>
  tx.shippingRate.findUnique({ where: { id }, include: { company: true } });

export const listCompanyRates = (companyId, tx = prisma) =>
  tx.shippingRate.findMany({
    where: { companyId },
    orderBy: [{ method: "asc" }, { effectiveFrom: "desc" }],
  });

export const deactivateOtherActiveRates = async (
  { companyId, method, exceptId = null },
  tx,
) =>
  tx.shippingRate.updateMany({
    where: {
      companyId,
      method,
      isActive: true,
      ...(exceptId ? { id: { not: exceptId } } : {}),
    },
    data: { isActive: false },
  });

export const createRate = (data, tx = prisma) =>
  tx.shippingRate.create({ data });

export const updateRate = (id, data, tx = prisma) =>
  tx.shippingRate.update({ where: { id }, data });

export const withTransaction = (callback) =>
  prisma.$transaction(callback);
