import { Request, Response } from "express";
import status from "http-status";
import { catchAsync } from "../../shared/catchAsync.js";
import { sendResponse } from "../../shared/sendResponse.js";
import { sendEmail } from "../../utils/email.js";

/** Sends the welcome mail through the configured SMTP transport (validated + rate limited route). */
const subscribeNewsletter = catchAsync(async (req: Request, res: Response) => {
    const { email } = req.body as { email: string };

    await sendEmail({
        to: email,
        subject: "Welcome to Eventora!",
        templateName: "newsletter",
        templateData: { email },
    });

    sendResponse(res, {
        httpStatusCode: status.OK,
        success: true,
        message: "Subscription successful! Check your email.",
        data: null,
    });
});

export const emailController = {
    subscribeNewsletter,
};
