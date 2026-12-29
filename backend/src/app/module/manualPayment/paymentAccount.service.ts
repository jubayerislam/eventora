import status from "http-status";
import { Prisma } from "../../../generated/prisma/client.js";
import { PaymentAccountStatus, PaymentAccountType, Role } from "../../../generated/prisma/enums.js";
import { prisma } from "../../lib/prisma.js";
import AppError from "../../errorHelpers/AppError.js";
import { deleteFileFromCloudinary } from "../../config/cloudinary.config.js";
import { uploadedImageUrl } from "../../config/imageUpload.config.js";
import { calculatePagination } from "../../utils/calculatePagination.js";
import { METHOD_LABEL, normalizeBdMobile } from "../../utils/manualPayment.js";
import { getPaymentSettings } from "./paymentSettings.service.js";
import {
    TCreatePaymentAccount,
    TListPaymentAccountsQuery,
    TReviewPaymentAccount,
    TUpdatePaymentAccount,
} from "./manualPayment.validation.js";

export interface IActor {
    id: string;
    role: Role;
}

const accountSelect = {
    id: true,
    owner_id: true,
    method: true,
    account_type: true,
    number: true,
    holder_name: true,
    qr_image_url: true,
    status: true,
    reject_reason: true,
    reviewed_at: true,
    is_active: true,
    createdAt: true,
    updatedAt: true,
    owner: { select: { id: true, name: true, email: true, business_name: true, isApproved: true } },
} satisfies Prisma.PaymentAccountSelect;

const getOwnerOf = async (userId: string) => {
    const owner = await prisma.owner.findUnique({ where: { user_id: userId }, select: { id: true, isDeleted: true } });
    if (!owner || owner.isDeleted) throw new AppError(status.NOT_FOUND, "Owner profile not found");
    return owner;
};

const normalizeNumber = (number: string, method: TCreatePaymentAccount["method"]) => {
    const normalized = normalizeBdMobile(number, method);
    if (!normalized) {
        throw new AppError(status.BAD_REQUEST, `Please enter a valid ${METHOD_LABEL[method]} number (01XXXXXXXXX)`);
    }
    return normalized;
};

const assertAccountTypeAllowed = async (accountType: PaymentAccountType) => {
    const settings = await getPaymentSettings();
    if (!settings.allowed_account_types.includes(accountType)) {
        throw new AppError(status.BAD_REQUEST, `${accountType.toLowerCase()} accounts are not accepted on this platform`);
    }
};

/** OWNER: own account (PENDING until an admin approves it). ADMIN: a platform account (approved right away). */
const createAccount = async (actor: IActor, payload: TCreatePaymentAccount, file?: Express.Multer.File) => {
    await assertAccountTypeAllowed(payload.account_type);
    const number = normalizeNumber(payload.number, payload.method);
    const qr = uploadedImageUrl(file) ?? payload.qr_image_url ?? null;
    if (!qr && payload.account_type !== PaymentAccountType.AGENT) {
        throw new AppError(status.BAD_REQUEST, "Please upload the QR code image (or give its URL)");
    }

    const ownerId = actor.role === Role.OWNER ? (await getOwnerOf(actor.id)).id : null;

    const duplicate = await prisma.paymentAccount.findFirst({
        where: { owner_id: ownerId, method: payload.method, isDeleted: false },
        select: { id: true },
    });
    if (duplicate) {
        await deleteFileFromCloudinary(file?.path);
        throw new AppError(
            status.CONFLICT,
            `${ownerId ? "You already have" : "The platform already has"} a ${METHOD_LABEL[payload.method]} account. Edit it instead.`,
        );
    }

    const isAdmin = actor.role === Role.ADMIN;
    return prisma.paymentAccount.create({
        data: {
            owner_id: ownerId,
            method: payload.method,
            account_type: payload.account_type,
            number,
            holder_name: payload.holder_name,
            qr_image_url: qr,
            status: isAdmin ? PaymentAccountStatus.APPROVED : PaymentAccountStatus.PENDING,
            reviewed_by: isAdmin ? actor.id : null,
            reviewed_at: isAdmin ? new Date() : null,
        },
        select: accountSelect,
    });
};

/** Account the actor may edit: the owner's own, or (admin) a platform account. */
const getEditableAccount = async (actor: IActor, id: string) => {
    const account = await prisma.paymentAccount.findUnique({ where: { id }, include: { owner: { select: { user_id: true } } } });
    if (!account || account.isDeleted) throw new AppError(status.NOT_FOUND, "Payment account not found");
    if (actor.role === Role.OWNER && account.owner?.user_id !== actor.id) {
        throw new AppError(status.FORBIDDEN, "This payment account does not belong to you");
    }
    if (actor.role === Role.ADMIN && account.owner_id !== null) {
        throw new AppError(status.FORBIDDEN, "Owner accounts are approved or rejected, not edited, by admins");
    }
    return account;
};

/** Changing number / type / holder / QR of an owner account sends it back to admin approval. */
const updateAccount = async (actor: IActor, id: string, payload: TUpdatePaymentAccount, file?: Express.Multer.File) => {
    const account = await getEditableAccount(actor, id);
    const data: Prisma.PaymentAccountUpdateInput = {};

    if (payload.account_type !== undefined && payload.account_type !== account.account_type) {
        await assertAccountTypeAllowed(payload.account_type);
        data.account_type = payload.account_type;
    }
    if (payload.number !== undefined) {
        const number = normalizeNumber(payload.number, account.method as TCreatePaymentAccount["method"]);
        if (number !== account.number) data.number = number;
    }
    if (payload.holder_name !== undefined && payload.holder_name !== account.holder_name) data.holder_name = payload.holder_name;

    const uploaded = uploadedImageUrl(file);
    const nextQr = uploaded ?? payload.qr_image_url;
    if (nextQr !== undefined && nextQr !== account.qr_image_url) data.qr_image_url = nextQr;

    const identityChanged = ["account_type", "number", "holder_name", "qr_image_url"].some((key) => key in data);
    if (identityChanged && account.owner_id !== null) {
        data.status = PaymentAccountStatus.PENDING;
        data.reject_reason = null;
        data.reviewed_by = null;
        data.reviewed_at = null;
    }
    if (payload.is_active !== undefined) data.is_active = payload.is_active;

    const updated = await prisma.paymentAccount.update({ where: { id: account.id }, data, select: accountSelect });
    if ("qr_image_url" in data && account.qr_image_url) await deleteFileFromCloudinary(account.qr_image_url);
    return updated;
};

/** Soft delete (submissions keep pointing at the account for history). */
const deleteAccount = async (actor: IActor, id: string) => {
    const account =
        actor.role === Role.ADMIN
            ? await prisma.paymentAccount.findFirst({ where: { id, isDeleted: false } })
            : await getEditableAccount(actor, id);
    if (!account) throw new AppError(status.NOT_FOUND, "Payment account not found");
    await prisma.paymentAccount.update({ where: { id: account.id }, data: { isDeleted: true, is_active: false } });
    return { id: account.id, deleted: true };
};

const reviewAccount = async (actor: IActor, id: string, payload: TReviewPaymentAccount) => {
    const account = await prisma.paymentAccount.findFirst({ where: { id, isDeleted: false } });
    if (!account) throw new AppError(status.NOT_FOUND, "Payment account not found");
    if (account.owner_id === null) throw new AppError(status.BAD_REQUEST, "Platform accounts do not need a review");

    return prisma.paymentAccount.update({
        where: { id: account.id },
        data: {
            status: payload.status,
            reject_reason: payload.status === PaymentAccountStatus.REJECTED ? (payload.reject_reason ?? null) : null,
            reviewed_by: actor.id,
            reviewed_at: new Date(),
        },
        select: accountSelect,
    });
};

const listAccounts = async (actor: IActor, query: TListPaymentAccountsQuery) => {
    const { page, limit, skip } = calculatePagination({ page: query.page, limit: query.limit ?? 50 });
    const and: Prisma.PaymentAccountWhereInput[] = [{ isDeleted: false }];

    if (actor.role === Role.OWNER) {
        and.push({ owner: { user_id: actor.id } });
    } else {
        if (query.scope === "platform") and.push({ owner_id: null });
        else if (query.scope === "owner") and.push({ owner_id: { not: null } });
    }
    if (query.status) and.push({ status: query.status });
    if (query.method) and.push({ method: query.method });
    const term = query.searchTerm?.trim();
    if (term) {
        and.push({
            OR: [
                { number: { contains: term } },
                { holder_name: { contains: term, mode: "insensitive" } },
                { owner: { business_name: { contains: term, mode: "insensitive" } } },
                { owner: { name: { contains: term, mode: "insensitive" } } },
            ],
        });
    }

    const where: Prisma.PaymentAccountWhereInput = { AND: and };
    const [data, total] = await Promise.all([
        prisma.paymentAccount.findMany({
            where,
            select: accountSelect,
            // pending first, then newest
            orderBy: [{ status: "asc" }, { updatedAt: "desc" }],
            skip,
            take: limit,
        }),
        prisma.paymentAccount.count({ where }),
    ]);
    return { meta: { page, limit, total }, data };
};

export const paymentAccountService = {
    createAccount,
    updateAccount,
    deleteAccount,
    reviewAccount,
    listAccounts,
};
