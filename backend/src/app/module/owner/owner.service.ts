import status from "http-status";
import AppError from "../../errorHelpers/AppError.js";
import { IOwnerFilters, IUpdateOwner } from "./owner.interface.js";
import { prisma } from "../../lib/prisma.js";
import { UserStatus } from "../../../generated/prisma/enums.js";
import { IPaginationOptions } from "../../interfaces/pagination.interface.js";
import { calculatePagination } from "../../utils/calculatePagination.js";
import { Prisma } from "../../../generated/prisma/client.js";
import { deleteFilesFromCloudinary } from "../../config/cloudinary.config.js";

export const OWNER_SORT_FIELDS = ["createdAt", "updatedAt", "name", "business_name", "isApproved"] as const;

type UploadedFiles = { [fieldname: string]: Express.Multer.File[] } | undefined;

const getOwnerProfile = async (userId: string) => {
    const owner = await prisma.owner.findUnique({
        where: { user_id: userId, isDeleted: false },
        include: { events: { where: { isDeleted: false } } },
    });

    if (!owner) {
        throw new AppError(status.NOT_FOUND, "Owner profile not found");
    }

    return owner;
};

const getOwnerProfileById = async (ownerId: string) => {
    const owner = await prisma.owner.findUnique({
        where: { id: ownerId, isDeleted: false },
        include: { events: true },
    });

    if (!owner) {
        throw new AppError(status.NOT_FOUND, "Owner profile not found");
    }

    return owner;
};

const updateOwnerProfile = async (userId: string, payload: IUpdateOwner, files?: UploadedFiles) => {
    const owner = await prisma.owner.findUnique({ where: { user_id: userId } });

    if (!owner || owner.isDeleted) {
        throw new AppError(status.NOT_FOUND, "Owner profile not found");
    }

    const updateData: Prisma.OwnerUpdateInput = {};
    if (payload.name !== undefined) updateData.name = payload.name;
    if (payload.phone_number !== undefined) updateData.phone_number = payload.phone_number;
    if (payload.address !== undefined) updateData.address = payload.address;
    if (payload.business_name !== undefined) updateData.business_name = payload.business_name;
    if (payload.description !== undefined) updateData.description = payload.description;
    if (payload.business_address !== undefined) updateData.business_address = payload.business_address;
    if (payload.bank_account !== undefined) updateData.bank_account = payload.bank_account;

    const newPicture = files?.profile_picture?.[0]?.path;
    const newLicense = files?.trade_license?.[0]?.path;
    if (newPicture) updateData.profile_picture = newPicture;
    if (newLicense) updateData.trade_license = newLicense;

    const updatedOwner = await prisma.$transaction(async (tx) => {
        const result = await tx.owner.update({ where: { user_id: userId }, data: updateData });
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

    // Old files are removed only after the new ones are saved
    await deleteFilesFromCloudinary([
        newPicture && owner.profile_picture !== newPicture ? owner.profile_picture : null,
        newLicense && owner.trade_license !== newLicense ? owner.trade_license : null,
    ]);

    return updatedOwner;
};

const getAllOwners = async (filters: IOwnerFilters, options: IPaginationOptions) => {
    const { page, limit, skip, sortBy, sortOrder } = calculatePagination(options, OWNER_SORT_FIELDS);

    const andConditions: Prisma.OwnerWhereInput[] = [{ isDeleted: false }];

    const searchTerm = filters.searchTerm?.trim();
    if (searchTerm) {
        andConditions.push({
            OR: [
                { name: { contains: searchTerm, mode: "insensitive" } },
                { email: { contains: searchTerm, mode: "insensitive" } },
                { business_name: { contains: searchTerm, mode: "insensitive" } },
            ],
        });
    }
    if (filters.isApproved !== undefined) andConditions.push({ isApproved: filters.isApproved });

    const whereCondition: Prisma.OwnerWhereInput = { AND: andConditions };

    const [owners, total] = await Promise.all([
        prisma.owner.findMany({
            where: whereCondition,
            skip,
            take: limit,
            orderBy: { [sortBy]: sortOrder },
        }),
        prisma.owner.count({ where: whereCondition }),
    ]);

    return {
        meta: { page, limit, total },
        data: owners,
    };
};

/** Approve (true) or reject / revoke (false). Revoking hides the owner's events from the public. */
const updateOwnerApproval = async (ownerId: string, isApproved: boolean) => {
    const owner = await prisma.owner.findUnique({ where: { id: ownerId } });

    if (!owner || owner.isDeleted) {
        throw new AppError(status.NOT_FOUND, "Owner not found!");
    }

    return prisma.$transaction(async (tx) => {
        const updated = await tx.owner.update({
            where: { id: ownerId },
            data: { isApproved },
        });
        if (!isApproved) {
            await tx.event.updateMany({ where: { owner_id: ownerId }, data: { isActive: false } });
        }
        return updated;
    });
};

const deleteOwner = async (ownerId: string) => {
    const existOwner = await prisma.owner.findUnique({
        where: { id: ownerId },
        include: { user: true },
    });

    if (!existOwner) {
        throw new AppError(status.NOT_FOUND, "Owner not found!");
    }

    if (existOwner.isDeleted || existOwner.user.isDeleted) {
        throw new AppError(status.BAD_REQUEST, "Owner is already deleted!");
    }

    return prisma.$transaction(async (tx) => {
        const now = new Date();
        const deletedOwner = await tx.owner.update({
            where: { id: ownerId },
            data: { isDeleted: true, deletedAt: now },
        });

        // A deleted owner's events must disappear from the site
        await tx.event.updateMany({
            where: { owner_id: ownerId },
            data: { isActive: false },
        });

        await tx.user.update({
            where: { id: existOwner.user_id },
            data: { isDeleted: true, deletedAt: now, status: UserStatus.DELETED },
        });

        await tx.session.deleteMany({ where: { userId: existOwner.user_id } });

        return deletedOwner;
    });
};

export const ownerService = {
    getOwnerProfile,
    getOwnerProfileById,
    updateOwnerProfile,
    getAllOwners,
    updateOwnerApproval,
    deleteOwner,
};
