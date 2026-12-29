import { betterAuth } from "better-auth";
import { prismaAdapter } from "better-auth/adapters/prisma";
import { APIError } from "better-auth/api";
import { bearer, emailOTP, oAuthProxy } from "better-auth/plugins";
import { prisma } from "./prisma.js";
import { Role, UserStatus } from "../../generated/prisma/enums.js";
import { sendEmail } from "../utils/email.js";
import { envVars, isProduction } from "../config/env.js";

const ONE_DAY_IN_SECONDS = 60 * 60 * 24;

const sessionCookieAttributes = {
    sameSite: isProduction ? ("none" as const) : ("lax" as const),
    secure: true,
    httpOnly: true,
    path: "/",
};

export const auth = betterAuth({
    baseURL: envVars.BETTER_AUTH_URL,
    secret: envVars.BETTER_AUTH_SECRET,
    database: prismaAdapter(prisma, {
        provider: "postgresql",
    }),

    emailAndPassword: {
        enabled: true,
        requireEmailVerification: true,
        minPasswordLength: 8,
        maxPasswordLength: 64,
    },

    socialProviders: {
        google: {
            clientId: envVars.GOOGLE_CLIENT_ID,
            clientSecret: envVars.GOOGLE_CLIENT_SECRET,
        },
    },

    emailVerification: {
        sendOnSignIn: true,
        sendOnSignUp: true,
        autoSignInAfterVerification: true,
    },

    user: {
        // Users may NEVER set these through /api/auth/* (sign-up, update-user, social profile mapping).
        // They are only changed server-side through Prisma.
        additionalFields: {
            role: {
                type: "string",
                required: true,
                defaultValue: Role.CUSTOMER,
                input: false,
            },
            status: {
                type: "string",
                required: true,
                defaultValue: UserStatus.ACTIVE,
                input: false,
            },
            needPasswordChange: {
                type: "boolean",
                required: true,
                defaultValue: false,
                input: false,
            },
            isDeleted: {
                type: "boolean",
                required: true,
                defaultValue: false,
                input: false,
            },
            deletedAt: {
                type: "date",
                required: false,
                defaultValue: null,
                input: false,
            },
        },
    },

    databaseHooks: {
        session: {
            create: {
                // Blocked / deleted users can never obtain a session, whichever endpoint they use.
                before: async (session) => {
                    const user = await prisma.user.findUnique({
                        where: { id: session.userId },
                        select: { status: true, isDeleted: true },
                    });
                    if (!user || user.isDeleted || user.status !== UserStatus.ACTIVE) {
                        throw new APIError("FORBIDDEN", { message: "Your account is not active" });
                    }
                    return { data: session };
                },
            },
        },
    },

    plugins: [
        bearer(),
        emailOTP({
            overrideDefaultEmailVerification: true,
            async sendVerificationOTP({ email, otp, type }) {
                const user = await prisma.user.findUnique({ where: { email } });
                if (!user || user.isDeleted || user.status === UserStatus.DELETED) return;

                if (type === "email-verification" && !user.emailVerified) {
                    await sendEmail({
                        to: email,
                        subject: "Verify Your Email",
                        templateName: "otp",
                        templateData: { name: user.name, otp },
                    });
                } else if (type === "forget-password" && user.emailVerified) {
                    await sendEmail({
                        to: email,
                        subject: "Password Reset OTP",
                        templateName: "otp",
                        templateData: { name: user.name, otp },
                    });
                }
            },
            expiresIn: 2 * 60,
            otpLength: 6,
        }),
        oAuthProxy(),
    ],

    session: {
        expiresIn: ONE_DAY_IN_SECONDS, // 1 day
        updateAge: 60 * 60 * 6, // extend the session at most every 6 hours of activity
        cookieCache: {
            enabled: true,
            maxAge: 5 * 60, // 5 minutes — status/role changes propagate quickly
        },
    },

    rateLimit: {
        enabled: true,
        window: 60,
        max: 60,
    },

    // Registration / profile changes go through /api/v1 so the Customer/Owner rows stay in sync.
    disabledPaths: ["/sign-up/email", "/update-user", "/change-email", "/delete-user"],

    trustedOrigins: [
        envVars.BETTER_AUTH_URL,
        envVars.FRONTEND_URL,
        envVars.PRODUCTION.SERVER_URL,
        envVars.PRODUCTION.APP_URL,
    ].filter(Boolean),

    advanced: {
        useSecureCookies: false,
        cookies: {
            state: { attributes: sessionCookieAttributes },
            sessionToken: { attributes: sessionCookieAttributes },
        },
    },
});
