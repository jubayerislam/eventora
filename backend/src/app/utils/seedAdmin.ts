import "dotenv/config";
import { auth } from "../lib/auth.js";
import { prisma } from "../lib/prisma.js";
import { Role } from "../../generated/prisma/enums.js";
import { envVars } from "../config/env.js";

const seedAdmin = async () => {
    const { ADMIN_EMAIL: adminEmail, ADMIN_PASSWORD: adminPassword, ADMIN_NAME: adminName } = envVars.seedAdmin;

    try {
        if (adminPassword === "change-me-strong-password") {
            throw new Error("Set a real ADMIN_PASSWORD in .env (the .env.example placeholder is not allowed)");
        }
        if (adminPassword.length < 12) {
            console.warn("Warning: ADMIN_PASSWORD is short — use 12+ characters in production.");
        }

        const existingUser = await prisma.user.findUnique({ where: { email: adminEmail } });
        if (existingUser) {
            console.log(`User with email ${adminEmail} already exists â€” nothing to do.`);
            return;
        }

        console.log("Creating admin user via better-auth...");

        // auth.api hashes the password; role is `input: false`, so it is enforced below via Prisma
        const data = await auth.api.signUpEmail({
            body: { name: adminName, email: adminEmail, password: adminPassword },
        });

        await prisma.$transaction(async (tx) => {
            await tx.user.update({
                where: { id: data.user.id },
                data: { role: Role.ADMIN, emailVerified: true },
            });

            await tx.admin.create({
                data: { user_id: data.user.id, name: adminName, email: adminEmail },
            });
        });

        // Never print the password
        console.log(`Admin seeded successfully: ${adminEmail}`);
    } catch (error) {
        console.error("Failed to seed admin:", (error as Error)?.message ?? error);
        process.exitCode = 1;
    } finally {
        await prisma.$disconnect();
    }
};

void seedAdmin();
