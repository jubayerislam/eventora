import status from "http-status";
import AppError from "../../errorHelpers/AppError.js";
import { prisma } from "../../lib/prisma.js";
import { IUpdateCustomer } from "./customer.interface.js";
import { deleteFileFromCloudinary } from "../../config/cloudinary.config.js";

type UploadedFiles = { [fieldname: string]: Express.Multer.File[] } | undefined;

const getCustomerProfile = async (userId: string) => {
    const profile = await prisma.customer.findUnique({
        where: { user_id: userId, isDeleted: false },
    });

    if (!profile) {
        throw new AppError(status.NOT_FOUND, "Customer profile not found");
    }

    return profile;
};

const updateCustomerProfile = async (userId: string, payload: IUpdateCustomer, files?: UploadedFiles) => {
    const profile = await prisma.customer.findUnique({ where: { user_id: userId } });

    if (!profile || profile.isDeleted) {
        throw new AppError(status.NOT_FOUND, "Customer profile not found");
    }

    const newPicture = files?.profile_picture?.[0]?.path;

    const updated = await prisma.$transaction(async (tx) => {
        const result = await tx.customer.update({
            where: { user_id: userId },
            data: {
                ...(payload.name !== undefined ? { name: payload.name } : {}),
                ...(payload.phone_number !== undefined ? { phone_number: payload.phone_number } : {}),
                ...(payload.address !== undefined ? { address: payload.address } : {}),
                ...(newPicture ? { profile_picture: newPicture } : {}),
            },
        });

        // keep the auth user row in sync (name / avatar)
        if (payload.name !== undefined || newPicture) {
            await tx.user.update({
                where: { id: userId },
                data: {
                    ...(payload.name !== undefined ? { name: payload.name } : {}),
                    ...(newPicture ? { image: newPicture } : {}),
                },
            });
        }
        return result;
    });

    if (newPicture && profile.profile_picture && profile.profile_picture !== newPicture) {
        await deleteFileFromCloudinary(profile.profile_picture);
    }

    return updated;
};

export const CustomerService = {
    getCustomerProfile,
    updateCustomerProfile,
};
