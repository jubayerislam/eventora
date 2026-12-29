import type { Metadata } from "next";
import AuditLogList from "@/components/module/audit/AuditLogList";

export const metadata: Metadata = { title: "Audit log", robots: { index: false } };

export default function AdminAuditLogPage() {
  return <AuditLogList />;
}
