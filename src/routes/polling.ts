import { Router } from "express";
import { Webhook } from "svix";
import { pollingSecret } from "../middleware/polling-secret.js";
import { syncAllRecentClerkUsers, syncClerkUserToDb } from "../services/user-sync.js";
import {
  processPendingRazorpayPayments,
  storePaymentRecord,
  verifyRazorpaySignature,
} from "../services/razorpay.js";
import { getDbUserByClerkId } from "../services/user-sync.js";

export const pollingRouter = Router();

/**
 * Web polling: sync recent Clerk users into Postgres.
 * Call on an interval from client or cron (optional x-polling-secret header).
 */
pollingRouter.get("/clerk-fresh-user-store-db", pollingSecret, async (_req, res) => {
  try {
    const users = await syncAllRecentClerkUsers(100);
    const validUsers = users.filter((u): u is NonNullable<typeof u> => u !== null);
    res.json({
      ok: true,
      synced: validUsers.length,
      users: validUsers.map((u) => ({
        id: u.id,
        clerkUserId: u.clerkUserId,
        email: u.email,
        role: u.role,
      })),
    });
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: "Clerk user sync failed" });
  }
});

/**
 * Web polling: process pending Razorpay payments into DB.
 */
pollingRouter.get("/razorpay-payment-process-store", pollingSecret, async (_req, res) => {
  try {
    const processed = await processPendingRazorpayPayments();
    res.json({ ok: true, processed: processed.length, payments: processed });
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: "Razorpay payment processing failed" });
  }
});

/**
 * Store payment after checkout (frontend handler) — verify signature then persist.
 */
pollingRouter.post("/razorpay-payment-process-store", async (req, res) => {
  try {
    const {
      razorpay_payment_id,
      razorpay_order_id,
      razorpay_signature,
      amount_paise,
      clerk_user_id,
    } = req.body as Record<string, string>;

    if (!razorpay_payment_id || !razorpay_order_id || !razorpay_signature) {
      res.status(400).json({ error: "Missing Razorpay payment fields" });
      return;
    }

    const valid = verifyRazorpaySignature(
      razorpay_order_id,
      razorpay_payment_id,
      razorpay_signature,
    );
    if (!valid) {
      res.status(400).json({ error: "Invalid payment signature" });
      return;
    }

    let userId: string | undefined;
    if (clerk_user_id) {
      const dbUser = await getDbUserByClerkId(clerk_user_id);
      userId = dbUser?.id;
    }

    const payment = await storePaymentRecord({
      userId,
      razorpayPaymentId: razorpay_payment_id,
      razorpayOrderId: razorpay_order_id,
      razorpaySignature: razorpay_signature,
      amountPaise: Number(amount_paise) || 0,
      status: "captured",
      rawPayload: req.body,
    });

    res.json({ ok: true, payment });
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: "Failed to store payment" });
  }
});

/** Clerk webhook: user.created / user.updated → sync DB */
pollingRouter.post("/webhooks/clerk", async (req, res) => {
  const secret = process.env.CLERK_WEBHOOK_SECRET;
  if (!secret) {
    res.status(500).json({ error: "CLERK_WEBHOOK_SECRET not configured" });
    return;
  }

  const wh = new Webhook(secret);
  const payload = JSON.stringify(req.body);
  const headers = {
    "svix-id": req.header("svix-id") ?? "",
    "svix-timestamp": req.header("svix-timestamp") ?? "",
    "svix-signature": req.header("svix-signature") ?? "",
  };

  let evt: { type: string; data: { id?: string } };
  try {
    evt = wh.verify(payload, headers) as typeof evt;
  } catch {
    res.status(400).json({ error: "Invalid webhook signature" });
    return;
  }

  if (
    (evt.type === "user.created" || evt.type === "user.updated") &&
    evt.data?.id
  ) {
    await syncClerkUserToDb(evt.data.id);
    if (evt.type === "user.created") {
      const { assignClerkRole } = await import("../services/clerk-metadata.js");
      await assignClerkRole(evt.data.id, "USER");
      await syncClerkUserToDb(evt.data.id);
    }
  }

  res.json({ received: true });
});

/** Razorpay webhook */
pollingRouter.post("/webhooks/razorpay", async (req, res) => {
  const event = req.body as {
    event?: string;
    payload?: {
      payment?: {
        entity?: {
          id: string;
          order_id: string;
          amount: number;
          currency: string;
          status: string;
        };
      };
    };
  };

  const entity = event.payload?.payment?.entity;
  if (!entity?.id) {
    res.status(400).json({ error: "Invalid payload" });
    return;
  }

  await storePaymentRecord({
    razorpayPaymentId: entity.id,
    razorpayOrderId: entity.order_id,
    amountPaise: entity.amount,
    currency: entity.currency,
    status: entity.status,
    rawPayload: event,
  });

  res.json({ received: true });
});
