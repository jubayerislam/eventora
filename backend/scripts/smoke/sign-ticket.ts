// Smoke-test helper: prints the signed ticket token for a ticket code, with the server's key (.env).
// Usage: npx tsx scripts/smoke/sign-ticket.ts <TICKET_CODE>
import "dotenv/config";
import { deriveTicketSecret, signTicketToken } from "../../src/app/utils/ticket.js";

const code = process.argv[2] ?? "";
console.log(signTicketToken(code, deriveTicketSecret(process.env.TICKET_SECRET || undefined, process.env.BETTER_AUTH_SECRET ?? "")));
