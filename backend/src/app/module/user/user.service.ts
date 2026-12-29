import status from "http-status";
import AppError from "../../errorHelpers/AppError.js";
import { prisma } from "../../lib/prisma.js";
import { ICreateOwner } from "./user.interface.js";
import { auth } from "../../lib/auth.js";
import { Role } from "../../../generated/prisma/enums.js";

const createOwner = async (payload: ICreateOwner) => {
    const { password, owner: ownerData } = payload;

    const existUser = await prisma.user.findUnique({
        where: { email: ownerData.email },
    });

    if (existUser) {
        throw new AppError(status.CONFLICT, "User with this email already exists");
    }

    // role / needPasswordChange are `input: false` in Better Auth — they are set below via Prisma.
    const newUser = await auth.api.signUpEmail({
        body: {
            name: ownerData.name,
            email: ownerData.email,
            password,
        },
    });

    if (!newUser.user) {
        throw new AppError(status.INTERNAL_SERVER_ERROR, "Failed to create user");
    }

    try {
        return await prisma.$transaction(async (tx) => {
            await tx.user.update({
                where: { id: newUser.user.id },
                data: {
                    role: Role.OWNER,
                    needPasswordChange: true,
                    // created by an admin, e-mail ownership is vouched for
                    emailVerified: true,
                },
            });

            // signUp creates no session (email verification required), but never leave one behind
            await tx.session.deleteMany({ where: { userId: newUser.user.id } });

            const { isApproved, ...profile } = ownerData;

            return tx.owner.create({
                data: {
                    user_id: newUser.user.id,
                    name: profile.name,
                    email: profile.email,
                    business_name: profile.business_name,
                    bank_account: profile.bank_account,
                    phone_number: profile.phone_number ?? null,
                    address: profile.address ?? null,
                    description: profile.description ?? null,
                    business_address: profile.business_address ?? null,
                    trade_license: profile.trade_license ?? null,
                    profile_picture: profile.profile_picture ?? null,
                    isApproved: isApproved ?? true,
                },
            });
        });
    } catch (error) {
        // Roll back the auth user so the e-mail can be used again; the error handler maps P2002 → 409
        await prisma.user.delete({ where: { id: newUser.user.id } }).catch(() => undefined);
        throw error;
    }
};

export const UserService = {
    createOwner,
};
