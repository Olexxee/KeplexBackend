import { prisma } from "../config/prisma.js";
import * as fulfillmentService from "../modules/fulfillment/fulfillment.service.js";
import * as auditService from "../modules/audit/audit.service.js";

const MAX_ATTEMPTS = 8;
const POLL_INTERVAL_MS = 1000;

export const getOrderFulfillmentRetryDelayMs = (attempt) =>
  Math.min(5 * 60 * 1000, 5000 * 2 ** Math.max(0, attempt - 1));

export const enqueueOrderFulfillmentJob = async (tx, orderId) => {
  const existingFulfillments = await tx.fulfillment.count({
    where: { orderId },
  });
  const orderItems = await tx.orderItem.count({
    where: { orderId },
  });

  if (existingFulfillments > 0 || orderItems === 0) return null;

  const job = await tx.orderFulfillmentJob.upsert({
    where: { orderId },
    create: { orderId },
    update: {},
  });

  if (job.status === "FAILED") {
    await tx.orderFulfillmentJob.update({
      where: { id: job.id },
      data: {
        status: "PENDING",
        attempts: 0,
        availableAt: new Date(),
        lockedAt: null,
        completedAt: null,
        lastError: null,
      },
    });
  }

  return job;
};

const claimNextJob = async () => {
  const jobs = await prisma.$queryRaw`
    WITH candidate AS (
      SELECT "id"
      FROM "OrderFulfillmentJob"
      WHERE (
        "status" = 'PENDING'
        AND "availableAt" <= NOW()
      ) OR (
        "status" = 'PROCESSING'
        AND "lockedAt" <= NOW() - INTERVAL '5 minutes'
      )
      ORDER BY "availableAt" ASC, "createdAt" ASC
      LIMIT 1
      FOR UPDATE SKIP LOCKED
    )
    UPDATE "OrderFulfillmentJob" AS job
    SET
      "status" = 'PROCESSING',
      "lockedAt" = NOW(),
      "attempts" = job."attempts" + 1,
      "updatedAt" = NOW()
    FROM candidate
    WHERE job."id" = candidate."id"
    RETURNING job."id", job."orderId", job."attempts"
  `;

  return jobs[0] ?? null;
};

const markJobFailedOrRetry = async (job, error) => {
  const terminal = job.attempts >= MAX_ATTEMPTS;
  const delay = getOrderFulfillmentRetryDelayMs(job.attempts);

  await prisma.orderFulfillmentJob.update({
    where: { id: job.id },
    data: {
      status: terminal ? "FAILED" : "PENDING",
      availableAt: new Date(Date.now() + delay),
      lockedAt: null,
      lastError: String(error?.message || error).slice(0, 4000),
    },
  });
};

const processClaimedJob = async (job) => {
  const order = await prisma.order.findUnique({
    where: { id: job.orderId },
    select: {
      id: true,
      orderNumber: true,
      userId: true,
      status: true,
      items: { select: { id: true } },
    },
  });

  if (!order) {
    throw new Error(`Order not found for fulfillment job: ${job.orderId}`);
  }

  const existingFulfillment = await prisma.fulfillment.findFirst({
    where: { orderId: job.orderId },
    select: { id: true },
  });
  const orderIsFulfillable = ["CONFIRMED", "PROCESSING"].includes(order.status);
  const skippedReason = !orderIsFulfillable
    ? `ORDER_STATUS_${order.status}_NOT_FULFILLABLE`
    : null;

  if (!skippedReason && !existingFulfillment && order.items.length > 0) {
    await fulfillmentService.generateFulfillmentsForOrder(job.orderId);
  }

  await auditService.logAudit({
    userId: order.userId || null,
    action: skippedReason ? "ORDER_FULFILLMENT_SKIPPED" : "ORDER_PAYMENT_CONFIRMED",
    entity: "ORDER",
    entityId: order.id,
    metadata: {
      orderId: order.id,
      orderNumber: order.orderNumber,
      source: "POSTGRES_ORDER_FULFILLMENT_OUTBOX",
      skipped: Boolean(existingFulfillment) || Boolean(skippedReason),
      reason: skippedReason,
    },
  });

  await prisma.orderFulfillmentJob.update({
    where: { id: job.id },
    data: {
      status: "COMPLETED",
      completedAt: new Date(),
      lockedAt: null,
      lastError: null,
    },
  });
};

let timer = null;
let stopped = true;
let activeRun = null;

const scheduleNextRun = () => {
  if (stopped) return;
  timer = setTimeout(runWorker, POLL_INTERVAL_MS);
  timer.unref?.();
};

const runWorker = async () => {
  if (stopped || activeRun) return;

  activeRun = (async () => {
    try {
      // Drain a small batch, then yield before polling again.
      for (let count = 0; count < 10 && !stopped; count += 1) {
        const job = await claimNextJob();
        if (!job) break;

        try {
          await processClaimedJob(job);
          console.log("[ORDER OUTBOX] Job completed:", job.id);
        } catch (error) {
          console.error("[ORDER OUTBOX] Job failed:", job.id, error);
          await markJobFailedOrRetry(job, error);
        }
      }
    } catch (error) {
      console.error("[ORDER OUTBOX] Polling failed:", error);
    }
  })();

  try {
    await activeRun;
  } finally {
    activeRun = null;
    scheduleNextRun();
  }
};

export const startOrderFulfillmentWorker = async () => {
  if (!stopped) return;
  stopped = false;
  await prisma.$connect();
  console.log("[ORDER OUTBOX] PostgreSQL worker started");
  void runWorker();
};

export const stopOrderFulfillmentWorker = async () => {
  stopped = true;
  if (timer) clearTimeout(timer);
  timer = null;
  if (activeRun) await activeRun;
};
