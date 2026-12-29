import "dotenv/config";
import { defineConfig } from "prisma/config";

// Only DATABASE_URL (or DATABASE_URL_UNPOOLED) is needed by the Prisma CLI. It is intentionally read straight
// from process.env (not via src/app/config/env.ts) so `prisma generate` works in CI /
// build environments that do not carry every runtime secret.
export default defineConfig({
  schema: "prisma/schema",
  migrations: {
    path: "prisma/migrations",
  },
  datasource: {
    // Migrations need a direct connection; a pooled one (Neon "-pooler") is only for the app.
    url: process.env.DATABASE_URL_UNPOOLED || process.env.DATABASE_URL || "",
  },
});
