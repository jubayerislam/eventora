import { Request, Response } from "express";
import status from "http-status";
import { catchAsync } from "../../shared/catchAsync.js";
import { sendResponse } from "../../shared/sendResponse.js";
import { sendEmail } from "../../utils/email.js";
import { envVars } from "../../config/env.js";
import { IContactMessage } from "./contact.validation.js";

/** Forwards a contact-form message to the site inbox (EMAIL_SENDER_SMTP_FROM) with reply-to = sender. */
const sendContactMessage = catchAsync(async (req: Request, res: Response) => {
    const message = req.body as IContactMessage;

    await sendEmail({
        to: envVars.EMAIL_SENDER_SMTP_FROM,
        replyTo: message.email,
        subject: `[Eventora Contact] ${message.subject.replace(/[\r\n]+/g, " ")}`,
        templateName: "contact",
        templateData: {
            name: message.name,
            email: message.email,
            phone: message.phone ?? "",
            subject: message.subject,
            message: message.message,
        },
    });

    sendResponse(res, {
        httpStatusCode: status.OK,
        success: true,
        message: "Message sent",
        data: null,
    });
});

export const contactController = {
    sendContactMessage,
};
