import { Request, Response } from "express";
import status from "http-status";
import Stripe from "stripe";
import { envVars } from "../../config/env.js";
import { PaymentService } from "./payment.service.js";
import { stripe } from "../../config/stripe.config.js";

/** Stripe webhook (raw body). 2xx = processed/ignored; 5xx makes Stripe retry later. */
const handleStripeWebhookEvent = async (req: Request, res: Response) => {
    const signature = req.headers["stripe-signature"];

    if (typeof signature !== "string" || !envVars.STRIPE_WEBHOOK_SECRET) {
        return res.status(status.BAD_REQUEST).json({ success: false, message: "Missing Stripe signature" });
    }

    let event: Stripe.Event;
    try {
        event = stripe.webhooks.constructEvent(req.body, signature, envVars.STRIPE_WEBHOOK_SECRET);
    } catch (error) {
        console.error("Invalid Stripe webhook signature:", (error as Error)?.message);
        return res.status(status.BAD_REQUEST).json({ success: false, message: "Invalid Stripe signature" });
    }

    try {
        const result = await PaymentService.handlerStripeWebhookEvent(event);
        return res.status(status.OK).json({ success: true, message: "Webhook processed", data: result });
    } catch (error) {
        console.error(`Error handling Stripe event ${event.id} (${event.type}):`, (error as Error)?.message);
        return res.status(status.INTERNAL_SERVER_ERROR).json({ success: false, message: "Webhook processing failed" });
    }
};

export const PaymentController = {
    handleStripeWebhookEvent,
};
