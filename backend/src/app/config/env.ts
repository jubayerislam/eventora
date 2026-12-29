interface EnvConfig {
    NODE_ENV: string;
    PORT: string;
    DATABASE_URL: string;
    FRONTEND_URL: string;
    BETTER_AUTH_SECRET: string;
    BETTER_AUTH_URL: string;
    ACCESS_TOKEN_SECRET: string;
    REFRESH_TOKEN_SECRET: string;
    ACCESS_TOKEN_EXPIRES_IN: string;
    REFRESH_TOKEN_EXPIRES_IN: string;
    EMAIL_SENDER_SMTP_USER: string;
    EMAIL_SENDER_SMTP_PASS: string;
    EMAIL_SENDER_SMTP_HOST: string;
    EMAIL_SENDER_SMTP_PORT: string;
    EMAIL_SENDER_SMTP_FROM: string;
    CLOUDINARY_CLOUD_NAME: string;
    CLOUDINARY_API_KEY: string;
    CLOUDINARY_API_SECRET: string;
    seedAdmin: {
        ADMIN_EMAIL: string;
        ADMIN_PASSWORD: string;
        ADMIN_NAME: string;
    };
    STRIPE_SECRET_KEY: string;
    STRIPE_WEBHOOK_SECRET: string;
    PRODUCTION: {
        SERVER_URL: string;
        APP_URL: string;
    };
    GOOGLE_CLIENT_ID: string;
    GOOGLE_CLIENT_SECRET: string;
    GOOGLE_CALLBACK_URL: string;
    /** Optional. Shared secret for the scheduled "release expired bookings" job (Vercel Cron sends it as a Bearer token). */
    CRON_SECRET: string | undefined;
    /** Minutes a card-checkout booking holds its seats while unpaid (min 30, Stripe's minimum session lifetime). */
    UNPAID_BOOKING_TTL_MINUTES: number;
    /** Hours a "pay later" booking holds its seats while unpaid. */
    PAY_LATER_HOLD_HOURS: number;
    /** Optional. HMAC key for QR e-tickets (A3); derived from BETTER_AUTH_SECRET when not set. */
    TICKET_SECRET: string | undefined;
}

const requiredEnvVars = [
    "NODE_ENV",
    "PORT",
    "FRONTEND_URL",
    "DATABASE_URL",
    "BETTER_AUTH_SECRET",
    "BETTER_AUTH_URL",
    "ACCESS_TOKEN_SECRET",
    "REFRESH_TOKEN_SECRET",
    "ACCESS_TOKEN_EXPIRES_IN",
    "REFRESH_TOKEN_EXPIRES_IN",
    "EMAIL_SENDER_SMTP_USER",
    "EMAIL_SENDER_SMTP_PASS",
    "EMAIL_SENDER_SMTP_HOST",
    "EMAIL_SENDER_SMTP_PORT",
    "EMAIL_SENDER_SMTP_FROM",
    "CLOUDINARY_CLOUD_NAME",
    "CLOUDINARY_API_KEY",
    "CLOUDINARY_API_SECRET",
    "ADMIN_EMAIL",
    "ADMIN_PASSWORD",
    "ADMIN_NAME",
    "STRIPE_SECRET_KEY",
    "STRIPE_WEBHOOK_SECRET",
    "PRODUCTION_SERVER_URL",
    "PRODUCTION_APP_URL",
    "GOOGLE_CLIENT_ID",
    "GOOGLE_CLIENT_SECRET",
    "GOOGLE_CALLBACK_URL",
] as const;

const toPositiveInt = (value: string | undefined, fallback: number, min = 1): number => {
    const parsed = Number.parseInt(value ?? "", 10);
    return Number.isFinite(parsed) && parsed >= min ? parsed : fallback;
};

const loadEnvConfig = (): EnvConfig => {
    const missing = requiredEnvVars.filter((varName) => !process.env[varName]);

    if (missing.length > 0) {
        // Plain Error on purpose: this runs at boot, outside any HTTP request.
        throw new Error(`Missing required environment variable(s): ${missing.join(", ")}`);
    }

    const env = process.env as Record<(typeof requiredEnvVars)[number], string>;

    return {
        NODE_ENV: env.NODE_ENV,
        PORT: env.PORT,
        FRONTEND_URL: env.FRONTEND_URL,
        DATABASE_URL: env.DATABASE_URL,
        BETTER_AUTH_SECRET: env.BETTER_AUTH_SECRET,
        BETTER_AUTH_URL: env.BETTER_AUTH_URL,
        ACCESS_TOKEN_SECRET: env.ACCESS_TOKEN_SECRET,
        REFRESH_TOKEN_SECRET: env.REFRESH_TOKEN_SECRET,
        ACCESS_TOKEN_EXPIRES_IN: env.ACCESS_TOKEN_EXPIRES_IN,
        REFRESH_TOKEN_EXPIRES_IN: env.REFRESH_TOKEN_EXPIRES_IN,
        EMAIL_SENDER_SMTP_USER: env.EMAIL_SENDER_SMTP_USER,
        EMAIL_SENDER_SMTP_PASS: env.EMAIL_SENDER_SMTP_PASS,
        EMAIL_SENDER_SMTP_HOST: env.EMAIL_SENDER_SMTP_HOST,
        EMAIL_SENDER_SMTP_PORT: env.EMAIL_SENDER_SMTP_PORT,
        EMAIL_SENDER_SMTP_FROM: env.EMAIL_SENDER_SMTP_FROM,
        CLOUDINARY_CLOUD_NAME: env.CLOUDINARY_CLOUD_NAME,
        CLOUDINARY_API_KEY: env.CLOUDINARY_API_KEY,
        CLOUDINARY_API_SECRET: env.CLOUDINARY_API_SECRET,
        seedAdmin: {
            ADMIN_EMAIL: env.ADMIN_EMAIL,
            ADMIN_PASSWORD: env.ADMIN_PASSWORD,
            ADMIN_NAME: env.ADMIN_NAME,
        },
        STRIPE_SECRET_KEY: env.STRIPE_SECRET_KEY,
        STRIPE_WEBHOOK_SECRET: env.STRIPE_WEBHOOK_SECRET,
        PRODUCTION: {
            SERVER_URL: env.PRODUCTION_SERVER_URL,
            APP_URL: env.PRODUCTION_APP_URL,
        },
        GOOGLE_CLIENT_ID: env.GOOGLE_CLIENT_ID,
        GOOGLE_CLIENT_SECRET: env.GOOGLE_CLIENT_SECRET,
        GOOGLE_CALLBACK_URL: env.GOOGLE_CALLBACK_URL,
        CRON_SECRET: process.env.CRON_SECRET || undefined,
        UNPAID_BOOKING_TTL_MINUTES: toPositiveInt(process.env.UNPAID_BOOKING_TTL_MINUTES, 30, 30),
        PAY_LATER_HOLD_HOURS: toPositiveInt(process.env.PAY_LATER_HOLD_HOURS, 24),
        TICKET_SECRET: process.env.TICKET_SECRET || undefined,
    };
};

export const envVars = loadEnvConfig();

export const isProduction = envVars.NODE_ENV === "production";

/** Public URL of the web client: FRONTEND_URL in development, PRODUCTION_APP_URL in production. */
export const appUrl = (isProduction ? envVars.PRODUCTION.APP_URL : envVars.FRONTEND_URL).replace(/\/+$/, "");
