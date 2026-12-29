import app from "./app.js";
import { envVars } from "./app/config/env.js";
import { prisma } from "./app/lib/prisma.js";
import { startScheduler } from "./app/utils/scheduler.js";

let server: ReturnType<typeof app.listen> | undefined;
let jobs: ReturnType<typeof startScheduler> = [];

const shutdown = (signal: string, exitCode = 0) => {
    console.log(`${signal} received, shutting down...`);
    for (const job of jobs) void job.stop();
    const finish = () => {
        prisma
            .$disconnect()
            .catch(() => undefined)
            .finally(() => process.exit(exitCode));
    };
    if (server) {
        server.close(finish);
        // force exit if connections do not close in time
        setTimeout(finish, 10_000).unref();
    } else {
        finish();
    }
};

const bootstrap = async () => {
    try {
        await prisma.$connect();
        console.log("Database connected");

        server = app.listen(envVars.PORT, () => {
            console.log(`Server is running on http://localhost:${envVars.PORT}`);
        });
        jobs = startScheduler();
    } catch (error) {
        console.error("Failed to start server:", (error as Error)?.message ?? error);
        process.exit(1);
    }
};

process.on("unhandledRejection", (reason) => {
    console.error("Unhandled promise rejection:", reason);
    shutdown("unhandledRejection", 1);
});

process.on("uncaughtException", (error) => {
    console.error("Uncaught exception:", error);
    shutdown("uncaughtException", 1);
});

process.on("SIGTERM", () => shutdown("SIGTERM"));
process.on("SIGINT", () => shutdown("SIGINT"));

// On Vercel the app is invoked as a serverless handler (default export); only listen elsewhere.
if (!process.env.VERCEL) {
    void bootstrap();
}

export default app;
