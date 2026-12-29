import { z } from "zod";
import {
    CancellationPolicy,
    PaymentAccountStatus,
    PaymentAccountType,
    PaymentMethod,
    PaymentReceiver,
    PaymentSubmissionStatus,
    RefundStatus,
} from "../../../generated/prisma/enums.js";
import { booleanLike } from "../../utils/validation.js";
import { QR_METHODS } from "../../utils/manualPayment.js";

const qrMethod = z.enum(QR_METHODS, { message: "Method must be BKASH, NAGAD or ROCKET" });

/** http(s) image URL or an inline data URL (used when Cloudinary is not configured) */
const imageUrl = z
    .string()
    .trim()
    .max(1_500_000, "Image is too large")
    .refine((value) => /^https?:\/\/\S+$/i.test(value) || /^data:image\/(png|jpe?g|webp|svg\+xml);base64,/i.test(value), {
        message: "Must be an http(s) image URL",
    });

export const updatePaymentSettingsSchema = z
    .object({
        enabled_methods: z.array(z.enum(PaymentMethod)).max(4).optional(),
        allowed_account_types: z.array(z.enum(PaymentAccountType)).min(1, "Allow at least one account type").max(3).optional(),
        receiver_mode: z.enum(PaymentReceiver).optional(),
        hold_minutes: z.coerce.number().int().min(5).max(1440).optional(),
        verify_hours: z.coerce.number().int().min(1).max(168).optional(),
        screenshot_required: booleanLike.optional(),
        instructions: z.string().trim().max(1000).nullable().optional(),
        default_cancellation_policy: z.enum(CancellationPolicy).optional(),
    })
    .strict();

export const createPaymentAccountSchema = z.object({
    method: qrMethod,
    account_type: z.enum(PaymentAccountType),
    number: z.string().trim().min(11).max(20),
    holder_name: z.string().trim().min(2, "Account holder name is required").max(80),
    /** Alternative to uploading `qr_image` */
    qr_image_url: imageUrl.optional(),
});

export const updatePaymentAccountSchema = z
    .object({
        account_type: z.enum(PaymentAccountType).optional(),
        number: z.string().trim().min(11).max(20).optional(),
        holder_name: z.string().trim().min(2).max(80).optional(),
        qr_image_url: imageUrl.nullable().optional(),
        is_active: booleanLike.optional(),
    })
    .strict();

export const reviewPaymentAccountSchema = z
    .object({
        status: z.enum([PaymentAccountStatus.APPROVED, PaymentAccountStatus.REJECTED]),
        reject_reason: z.string().trim().max(300).optional(),
    })
    .refine((v) => v.status !== PaymentAccountStatus.REJECTED || Boolean(v.reject_reason), {
        message: "Please give a reason for the rejection",
        path: ["reject_reason"],
    });

export const listPaymentAccountsQuerySchema = z.object({
    status: z.enum(PaymentAccountStatus).optional(),
    method: qrMethod.optional(),
    scope: z.enum(["owner", "platform", "all"]).optional(),
    searchTerm: z.string().trim().max(100).optional(),
    page: z.coerce.number().int().min(1).optional(),
    limit: z.coerce.number().int().min(1).max(100).optional(),
});

export const submitPaymentSchema = z.object({
    method: qrMethod,
    trx_id: z.string().trim().min(6, "TrxID is too short").max(30, "TrxID is too long"),
    sender_number: z.string().trim().min(11, "Enter the number you paid from").max(20),
    /** Alternative to uploading `screenshot` */
    screenshot_url: imageUrl.optional(),
});

export const verifyPaymentSchema = z
    .object({
        action: z.enum(["CONFIRM", "REJECT"]),
        reason: z.string().trim().max(300).optional(),
        /** REJECT only: cancel the booking and release its seats instead of letting the customer retry */
        cancel_booking: booleanLike.optional(),
    })
    .refine((v) => v.action !== "REJECT" || Boolean(v.reason), {
        message: "Please give a reason for the rejection",
        path: ["reason"],
    });

export const listSubmissionsQuerySchema = z.object({
    status: z.enum(PaymentSubmissionStatus).optional(),
    method: qrMethod.optional(),
    searchTerm: z.string().trim().max(100).optional(),
    page: z.coerce.number().int().min(1).optional(),
    limit: z.coerce.number().int().min(1).max(100).optional(),
});

export const listRefundsQuerySchema = z.object({
    refund_status: z.enum(RefundStatus).optional(),
    searchTerm: z.string().trim().max(100).optional(),
    page: z.coerce.number().int().min(1).optional(),
    limit: z.coerce.number().int().min(1).max(100).optional(),
});

export const markRefundedSchema = z.object({
    refund_trx_id: z.string().trim().min(4, "Refund TrxID is required").max(40),
    refund_note: z.string().trim().max(300).optional(),
});

export type TUpdatePaymentSettings = z.infer<typeof updatePaymentSettingsSchema>;
export type TCreatePaymentAccount = z.infer<typeof createPaymentAccountSchema>;
export type TUpdatePaymentAccount = z.infer<typeof updatePaymentAccountSchema>;
export type TReviewPaymentAccount = z.infer<typeof reviewPaymentAccountSchema>;
export type TListPaymentAccountsQuery = z.infer<typeof listPaymentAccountsQuerySchema>;
export type TSubmitPayment = z.infer<typeof submitPaymentSchema>;
export type TVerifyPayment = z.infer<typeof verifyPaymentSchema>;
export type TListSubmissionsQuery = z.infer<typeof listSubmissionsQuerySchema>;
export type TListRefundsQuery = z.infer<typeof listRefundsQuerySchema>;
export type TMarkRefunded = z.infer<typeof markRefundedSchema>;
