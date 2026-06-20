import crypto from "node:crypto";
import Razorpay from "razorpay";
import { eq, isNull } from "drizzle-orm";
import { db } from "../db/index.js";
import { payments } from "../db/schema.js";

export const razorpay = new Razorpay({
  key_id: process.env.RAZORPAY_KEY_ID!,
  key_secret: process.env.RAZORPAY_KEY_SECRET!,
});

export function verifyRazorpaySignature(
  orderId: string,
  paymentId: string,
  signature: string,
): boolean {
  const body = `${orderId}|${paymentId}`;
  const expected = crypto
    .createHmac("sha256", process.env.RAZORPAY_KEY_SECRET!)
    .update(body)
    .digest("hex");
  return expected === signature;
}

export async function storePaymentRecord(input: {
  userId?: string;
  razorpayPaymentId: string;
  razorpayOrderId?: string;
  razorpaySignature?: string;
  amountPaise: number;
  currency?: string;
  status: string;
  rawPayload?: unknown;
}) {
  const [row] = await db
    .insert(payments)
    .values({
      userId: input.userId ?? null,
      razorpayPaymentId: input.razorpayPaymentId,
      razorpayOrderId: input.razorpayOrderId,
      razorpaySignature: input.razorpaySignature,
      amountPaise: input.amountPaise,
      currency: input.currency ?? "INR",
      status: input.status,
      rawPayload: input.rawPayload ?? null,
      processedAt: input.status === "captured" ? new Date() : null,
    })
    .onConflictDoUpdate({
      target: payments.razorpayPaymentId,
      set: {
        status: input.status,
        rawPayload: input.rawPayload ?? null,
        processedAt: input.status === "captured" ? new Date() : null,
      },
    })
    .returning();
  return row;
}

/** Poll Razorpay API for recent payments not yet stored/processed. */
export async function processPendingRazorpayPayments() {
  const pending = await db
    .select()
    .from(payments)
    .where(isNull(payments.processedAt))
    .limit(50);

  const processed = [];

  for (const p of pending) {
    if (!p.razorpayPaymentId) continue;
    try {
      const rpPayment = await razorpay.payments.fetch(p.razorpayPaymentId);
      const status = rpPayment.status === "captured" ? "captured" : rpPayment.status;
      const [updated] = await db
        .update(payments)
        .set({
          status,
          rawPayload: rpPayment,
          processedAt: status === "captured" ? new Date() : null,
        })
        .where(eq(payments.id, p.id))
        .returning();
      processed.push(updated);
    } catch (err) {
      console.error(`Failed to process payment ${p.id}:`, err);
    }
  }

  return processed;
}
