import { z } from "zod";
import { isValidLocalDate } from "../../utils/slotSchedule.js";

export const scanTicketSchema = z
    .object({
        token: z.string({ message: "Ticket code is required" }).trim().min(1, "Ticket code is required").max(100, "Not a Eventora ticket"),
    })
    .strict();

export const ATTENDANCE_ACTIONS = ["CHECK_IN", "NO_SHOW", "UNDO"] as const;
export type TAttendanceAction = (typeof ATTENDANCE_ACTIONS)[number];

export const markAttendanceSchema = z
    .object({ action: z.enum(ATTENDANCE_ACTIONS, { message: "Action must be CHECK_IN, NO_SHOW or UNDO" }) })
    .strict();

export const checkInSlotsQuerySchema = z.object({
    /** Local date (Asia/Dhaka), defaults to today */
    date: z
        .string()
        .trim()
        .refine(isValidLocalDate, { message: "Date must be YYYY-MM-DD" })
        .optional(),
});

export type TCheckInSlotsQuery = z.infer<typeof checkInSlotsQuerySchema>;
