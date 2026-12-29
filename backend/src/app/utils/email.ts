import nodemailer from "nodemailer";
import status from "http-status";
import ejs from "ejs";
import { fileURLToPath } from "node:url";
import path from "node:path";
import { envVars } from "../config/env.js";
import AppError from "../errorHelpers/AppError.js";

/**
 * Templates live in src/app/templates (copied to dist/src/app/templates by scripts/copy-assets.js).
 * Resolved relative to this file, not process.cwd(), so it works in dev, in dist and on Vercel.
 */
export const TEMPLATES_DIR = fileURLToPath(new URL("../templates/", import.meta.url));

const smtpPort = Number(envVars.EMAIL_SENDER_SMTP_PORT);

const transporter = nodemailer.createTransport({
    host: envVars.EMAIL_SENDER_SMTP_HOST,
    port: smtpPort,
    secure: smtpPort === 465,
    auth: {
        user: envVars.EMAIL_SENDER_SMTP_USER,
        pass: envVars.EMAIL_SENDER_SMTP_PASS,
    },
});

interface SendEmailOptions {
    to: string;
    subject: string;
    templateName: string;
    templateData: Record<string, unknown>;
    replyTo?: string;
    attachments?: {
        filename: string;
        content: Buffer | string;
        contentType: string;
    }[];
}

const TEMPLATE_NAME = /^[a-zA-Z0-9_-]+$/;

export const renderTemplate = async (templateName: string, templateData: Record<string, unknown>) => {
    if (!TEMPLATE_NAME.test(templateName)) {
        throw new AppError(status.INTERNAL_SERVER_ERROR, "Invalid email template");
    }
    return ejs.renderFile(path.join(TEMPLATES_DIR, `${templateName}.ejs`), templateData);
};

export const sendEmail = async ({ subject, to, templateName, templateData, attachments, replyTo }: SendEmailOptions) => {
    try {
        const html = await renderTemplate(templateName, templateData);

        await transporter.sendMail({
            from: envVars.EMAIL_SENDER_SMTP_FROM,
            to,
            subject,
            html,
            ...(replyTo ? { replyTo } : {}),
            ...(attachments
                ? {
                      attachments: attachments.map((att) => ({
                          filename: att.filename,
                          content: att.content,
                          contentType: att.contentType,
                      })),
                  }
                : {}),
        });
    } catch (error) {
        console.error("Email sending error:", (error as Error)?.message);
        throw new AppError(status.INTERNAL_SERVER_ERROR, "Failed to send email");
    }
};
