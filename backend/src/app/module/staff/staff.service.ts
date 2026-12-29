/**
 * C5: owners create / invite staff (guides, gate crew). A staff member is a user with role STAFF linked to one owner.
 */
import { randomBytes } from "node:crypto";
import status from "http-status";
import { Role, UserStatus } from "../../../generated/prisma/enums.js";
import AppError from "../../errorHelpers/AppError.js";
import { auth } from "../../lib/auth.js";
import { prisma } from "../../lib/prisma.js";
import { appUrl } from "../../config/env.js";
import { sendEmail } from "../../utils/email.js";
import { getSiteSettings } from "../siteSettings/siteSettings.service.js";
import { activeStaffOwner, IScopedActor } from "./staff.permissions.js";
import { TCreateStaff, TUpdateStaff } from "./staff.validation.js";

const staffSelect = {
    id: true,
    name: true,
    email: true,
    phone_number: true,
    is_active: true,
    createdAt: true,
    user: { select: { id: true, status: true, needPasswordChange: true } },
} as const;

const ownerOfUser = async (userId: string) => {
    const owner = await prisma.owner.findUnique({
        where: { user_id: userId },
        select: { id: true, name: true, business_name: true, isApproved: true, isDeleted: true },
    });
    if (!owner || owner.isDeleted) throw new AppError(status.NOT_FOUND, "Owner profile not found");
    return owner;
};

/** Readable temporary password: 12 chars from an unambiguous alphabet + a digit and a symbol. */
export const generateTemporaryPassword = () => {
    const alphabet = "ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnpqrstuvwxyz23456789";
    const bytes = randomBytes(12);
    let out = "";
    for (const b of bytes) out += alphabet[b % alphabet.length];
    return `${out}#7`;
};

const sendInvite = async (to: string, name: string, business: string, password: string | null) => {
    const site = await getSiteSettings();
    await sendEmail({
        to,
        subject: `You were added as staff at ${business} (${site.site_name})`,
        templateName: "notification",
        templateData: {
            title: "Your staff account is ready",
            name,
            body:
                `${business} added you as staff on ${site.site_name}. You can check guests in and see today's guest list.\n\n` +
                `Log in with: ${to}\n` +
                (password ? `Temporary password: ${password}\nYou will be asked to change it after logging in.` : "Use the password your manager gave you."),
            url: `${appUrl}/login`,
        },
    });
};

const createStaff = async (ownerUserId: string, payload: TCreateStaff) => {
    const owner = await ownerOfUser(ownerUserId);
    if (!owner.isApproved) throw new AppError(status.FORBIDDEN, "Your owner profile must be approved before adding staff");

    if (await prisma.user.findUnique({ where: { email: payload.email }, select: { id: true } })) {
        throw new AppError(status.CONFLICT, "A user with this e-mail already exists");
    }

    const generated = payload.password ? null : generateTemporaryPassword();
    const password = payload.password ?? generated!;

    // role / needPasswordChange are `input: false` in Better Auth — they are set below via Prisma.
    const created = await auth.api.signUpEmail({ body: { name: payload.name, email: payload.email, password } });
    if (!created.user) throw new AppError(status.INTERNAL_SERVER_ERROR, "Failed to create the staff account");

    let staff;
    try {
        staff = await prisma.$transaction(async (tx) => {
            await tx.user.update({
                where: { id: created.user.id },
                // the owner vouches for the address; the staff member must choose their own password
                data: { role: Role.STAFF, emailVerified: true, needPasswordChange: true },
            });
            await tx.session.deleteMany({ where: { userId: created.user.id } });
            return tx.staff.create({
                data: {
                    user_id: created.user.id,
                    owner_id: owner.id,
                    name: payload.name,
                    email: payload.email,
                    phone_number: payload.phone_number ?? null,
                },
                select: staffSelect,
            });
        });
    } catch (error) {
        await prisma.user.delete({ where: { id: created.user.id } }).catch(() => undefined);
        throw error;
    }

    let inviteSent = true;
    try {
        await sendInvite(payload.email, payload.name, owner.business_name ?? owner.name, generated);
    } catch (error) {
        inviteSent = false;
        console.error("[staff] invite e-mail failed:", (error as Error)?.message ?? error);
    }

    // The generated password is shown once to the owner so they can pass it on if the e-mail does not arrive.
    return { ...staff, invite_sent: inviteSent, temporary_password: generated };
};

const listStaff = async (ownerUserId: string) => {
    const owner = await ownerOfUser(ownerUserId);
    return prisma.staff.findMany({
        where: { owner_id: owner.id, isDeleted: false },
        select: staffSelect,
        orderBy: { createdAt: "desc" },
    });
};

const loadOwnStaff = async (ownerUserId: string, staffId: string) => {
    const owner = await ownerOfUser(ownerUserId);
    const staff = await prisma.staff.findFirst({ where: { id: staffId, owner_id: owner.id, isDeleted: false } });
    if (!staff) throw new AppError(status.NOT_FOUND, "Staff member not found");
    return staff;
};

const updateStaff = async (ownerUserId: string, staffId: string, payload: TUpdateStaff) => {
    const staff = await loadOwnStaff(ownerUserId, staffId);
    return prisma.$transaction(async (tx) => {
        if (payload.is_active !== undefined) {
            await tx.user.update({
                where: { id: staff.user_id },
                data: { status: payload.is_active ? UserStatus.ACTIVE : UserStatus.BLOCKED },
            });
            if (!payload.is_active) await tx.session.deleteMany({ where: { userId: staff.user_id } });
        }
        if (payload.name) await tx.user.update({ where: { id: staff.user_id }, data: { name: payload.name } });
        return tx.staff.update({
            where: { id: staff.id },
            data: {
                ...(payload.is_active !== undefined ? { is_active: payload.is_active } : {}),
                ...(payload.name ? { name: payload.name } : {}),
                ...(payload.phone_number !== undefined ? { phone_number: payload.phone_number } : {}),
            },
            select: staffSelect,
        });
    });
};

const removeStaff = async (ownerUserId: string, staffId: string) => {
    const staff = await loadOwnStaff(ownerUserId, staffId);
    const now = new Date();
    await prisma.$transaction([
        prisma.user.update({ where: { id: staff.user_id }, data: { isDeleted: true, deletedAt: now, status: UserStatus.DELETED } }),
        prisma.session.deleteMany({ where: { userId: staff.user_id } }),
        prisma.staff.update({ where: { id: staff.id }, data: { isDeleted: true, deletedAt: now, is_active: false } }),
    ]);
    return { id: staff.id };
};

/** STAFF: own profile and the business they work for. */
const getMyProfile = async (staffUserId: string) => {
    const staff = await prisma.staff.findUnique({
        where: { user_id: staffUserId },
        select: {
            ...staffSelect,
            isDeleted: true,
            owner: { select: { id: true, user_id: true, name: true, business_name: true, phone_number: true, isDeleted: true } },
        },
    });
    if (!activeStaffOwner(staff)) throw new AppError(status.FORBIDDEN, "Your staff account is not active");
    const { owner, isDeleted: _d, ...rest } = staff!;
    return { ...rest, owner: { id: owner.id, name: owner.name, business_name: owner.business_name, phone_number: owner.phone_number } };
};

/** Turns `req.user` into a check-in actor (STAFF → scoped to their owner's events). */
export const resolveScopedActor = async (user: { id: string; role: Role }): Promise<IScopedActor> => {
    if (user.role !== Role.STAFF) return { id: user.id, role: user.role };
    const staff = await prisma.staff.findUnique({
        where: { user_id: user.id },
        select: { is_active: true, isDeleted: true, owner: { select: { user_id: true, isDeleted: true } } },
    });
    const ownerUserId = activeStaffOwner(staff);
    if (!ownerUserId) throw new AppError(status.FORBIDDEN, "Your staff account is not linked to an active business");
    return { id: user.id, role: user.role, ownerUserId };
};

export const staffService = { createStaff, listStaff, updateStaff, removeStaff, getMyProfile };
