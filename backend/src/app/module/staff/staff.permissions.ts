/**
 * C5: what a STAFF user may do. Pure helpers (unit tested) shared by the check-in service and the staff module.
 * Staff act for exactly one owner: check guests in and see today's guest lists of that owner's events.
 * They never see earnings, payouts, payment accounts, settings or other owners' events.
 */
import { Role } from "../../../generated/prisma/enums.js";

export interface IScopedActor {
    id: string;
    role: Role;
    /** STAFF: user id of the owner they work for */
    ownerUserId?: string;
}

/** User id whose events this actor manages (null = all events, i.e. an admin). */
export const managedOwnerUserId = (actor: IScopedActor): string | null => {
    if (actor.role === Role.ADMIN) return null;
    if (actor.role === Role.OWNER) return actor.id;
    if (actor.role === Role.STAFF && actor.ownerUserId) return actor.ownerUserId;
    return "__none__"; // customers / unlinked staff manage nothing
};

/** May this actor check guests in for an event owned by `eventOwnerUserId`? */
export const canManageEventOf = (actor: IScopedActor, eventOwnerUserId: string): boolean => {
    const scope = managedOwnerUserId(actor);
    return scope === null || scope === eventOwnerUserId;
};

export interface IStaffLink {
    is_active: boolean;
    isDeleted: boolean;
    owner: { user_id: string; isDeleted: boolean };
}

/** The owner a staff record works for, or null when the link is paused / removed. */
export const activeStaffOwner = (staff: IStaffLink | null | undefined): string | null => {
    if (!staff || !staff.is_active || staff.isDeleted || staff.owner.isDeleted) return null;
    return staff.owner.user_id;
};
