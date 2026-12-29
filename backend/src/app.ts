import express, { Application, Request, Response } from "express";
import cookieParser from "cookie-parser";
import cors, { CorsOptions } from "cors";
import { fileURLToPath } from "node:url";
import { toNodeHandler } from "better-auth/node";
import { indexRoutes } from "./routes/index.js";
import { requestLogger } from "./app/middleware/requestLogger.js";
import { globalErrorHandler } from "./app/middleware/globalErrorHandler.js";
import { notFoundHandler } from "./app/middleware/notFoundHandler.js";
import { PaymentController } from "./app/module/payment/payment.controller.js";
import { envVars, isProduction } from "./app/config/env.js";
import { auth } from "./app/lib/auth.js";

const app: Application = express();

// Behind Vercel / a reverse proxy: needed for correct client IPs (rate limiting) and secure cookies
if (isProduction) app.set("trust proxy", 1);
app.disable("x-powered-by");

// Stripe webhook needs the raw body — must be registered before express.json()
app.post("/webhook", express.raw({ type: "application/json" }), PaymentController.handleStripeWebhookEvent);

const allowedOrigins = [
    envVars.FRONTEND_URL,
    envVars.BETTER_AUTH_URL,
    envVars.PRODUCTION.APP_URL,
    envVars.PRODUCTION.SERVER_URL,
    ...(isProduction ? [] : ["http://localhost:3000", "http://localhost:5000"]),
]
    .filter(Boolean)
    .map((origin) => origin.replace(/\/+$/, ""));

const corsOptions: CorsOptions = {
    origin: (origin, callback) => {
        // non-browser clients (no Origin header) are allowed; browsers only from the allow-list
        if (!origin || allowedOrigins.includes(origin)) return callback(null, true);
        return callback(null, false);
    },
    credentials: true,
    methods: ["GET", "POST", "PUT", "DELETE", "PATCH"],
    allowedHeaders: ["Content-Type", "Authorization"],
    exposedHeaders: ["X-Session-Refresh", "X-Session-Expires-At", "X-Session-Remaining", "set-auth-token"],
};

// One JSON line per request (see middleware/requestLogger.ts)
app.use(requestLogger);

app.use(cors(corsOptions));

app.set("view engine", "ejs");
// Resolved relative to this file so it works from src/ (tsx) and dist/src/ (node / Vercel)
app.set("views", fileURLToPath(new URL("./app/templates/", import.meta.url)));

app.use(cookieParser());

// Better Auth must receive the unparsed body
app.all("/api/auth/*splat", toNodeHandler(auth));

app.use(express.json({ limit: "1mb" }));
app.use(express.urlencoded({ extended: true, limit: "1mb" }));

app.use("/api/v1", indexRoutes);

app.get("/", (_req: Request, res: Response) => {
    res.status(200).json({ success: true, message: "Welcome to the Eventora API!" });
});

// 404 for unknown routes, then the error handler (must be last)
app.use(notFoundHandler);
app.use(globalErrorHandler);

export default app;
