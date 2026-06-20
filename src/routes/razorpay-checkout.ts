import { Router } from "express";
import { requireAuth } from "../middleware/auth.js";
import { getAuth } from "../middleware/auth.js";
import { razorpay } from "../services/razorpay.js";

export const razorpayRouter = Router();

/** Create Razorpay order for frontend checkout */
razorpayRouter.post("/create-order", requireAuth(), async (req, res) => {
  try {
    const amountPaise = Number(req.body.amountPaise) || 3000;
    const order = await razorpay.orders.create({
      amount: amountPaise,
      currency: "INR",
      receipt: `afs_${Date.now()}`,
    });

    res.json({
      orderId: order.id,
      amount: order.amount,
      currency: order.currency,
      keyId: process.env.RAZORPAY_KEY_ID,
    });
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: "Failed to create order" });
  }
});
