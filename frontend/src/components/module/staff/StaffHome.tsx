"use client";

import { useQuery } from "@tanstack/react-query";
import { Building2, Phone } from "lucide-react";
import CheckInDashboard from "@/components/module/ticket/CheckInDashboard";
import { getMyStaffProfile } from "@/components/services/staff.service";

/** Staff: /staff-dashboard — who they work for + today's check-in (C5). */
export default function StaffHome() {
  const { data } = useQuery({ queryKey: ["staff", "me"], queryFn: getMyStaffProfile });
  const profile = data?.data;
  return (
    <div className="space-y-4">
      {profile && (
        <section
          aria-label="Your business"
          className="flex flex-wrap items-center gap-x-6 gap-y-2 rounded-2xl border border-slate-200 bg-white px-5 py-3 text-sm text-slate-600 shadow-sm"
        >
          <span className="flex items-center gap-2">
            <Building2 size={16} className="text-primary" aria-hidden="true" />
            Staff at <strong className="text-slate-900">{profile.owner.business_name ?? profile.owner.name}</strong>
          </span>
          {profile.owner.phone_number && (
            <a href={`tel:${profile.owner.phone_number}`} className="flex items-center gap-2 hover:text-slate-900">
              <Phone size={14} aria-hidden="true" /> {profile.owner.phone_number}
            </a>
          )}
        </section>
      )}
      <CheckInDashboard basePath={null} todayOnly />
    </div>
  );
}
