"use client";

import { useState } from "react";
import Link from "next/link";
import {
  User,
  Mail,
  Phone,
  MapPin,
  Calendar,
  ShieldCheck,
  Clock,
  Pencil,
  KeyRound,
  Copy,
  Check,
  Fingerprint,
} from "lucide-react";
import type { IUserProfile } from "@/types/account.types";
import { formatDate } from "@/lib/format";
import { Button } from "@/components/ui/button";

type ProfileRole = "ADMIN" | "CUSTOMER";

const ROLE_META: Record<ProfileRole, { label: string; base: string; badge: string }> = {
  ADMIN: {
    label: "Admin",
    base: "/admin-dashboard",
    badge: "bg-primary/10 text-primary ring-primary/20",
  },
  CUSTOMER: {
    label: "Customer",
    base: "/customer-dashboard",
    badge: "bg-emerald-50 text-emerald-700 ring-emerald-600/20",
  },
};

const getInitials = (name: string) =>
  name
    .split(" ")
    .filter(Boolean)
    .slice(0, 2)
    .map((part) => part[0]?.toUpperCase())
    .join("");

const UserCommonProfile = ({ user, role }: { user: IUserProfile; role: ProfileRole }) => {
  const meta = ROLE_META[role];
  const editHref = `${meta.base}/account/update`;
  const passwordHref = `${meta.base}/change-password`;

  return (
    <div className="w-full space-y-6">
      {/* Header */}
      <section className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm">
        <div
          aria-hidden="true"
          className="h-28 bg-gradient-to-r from-primary-dark via-primary to-sky-400 md:h-32"
        />
        <div className="px-5 pb-6 md:px-8">
          <div className="flex flex-col items-center gap-4 md:flex-row md:items-end md:gap-6">
            <div className="-mt-12 shrink-0 md:-mt-14">
              <div className="flex h-24 w-24 items-center justify-center overflow-hidden rounded-2xl bg-slate-100 ring-4 ring-white shadow-md md:h-28 md:w-28">
                {user.profile_picture ? (
                  // eslint-disable-next-line @next/next/no-img-element -- Cloudinary URL
                  <img src={user.profile_picture} alt={user.name} className="h-full w-full object-cover" />
                ) : (
                  <span className="text-2xl font-bold text-slate-500 md:text-3xl" aria-hidden="true">
                    {getInitials(user.name) || <User size={36} />}
                  </span>
                )}
              </div>
            </div>

            <div className="min-w-0 flex-1 text-center md:pb-1 md:text-left">
              <div className="flex flex-col items-center gap-2 md:flex-row">
                <h1 className="truncate text-xl font-bold text-slate-900 md:text-2xl">{user.name}</h1>
                <span
                  className={`inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-xs font-semibold ring-1 ring-inset ${meta.badge}`}
                >
                  <ShieldCheck size={12} aria-hidden="true" />
                  {meta.label}
                </span>
              </div>
              <p className="mt-1 flex items-center justify-center gap-1.5 text-sm text-slate-500 md:justify-start">
                <Mail size={14} aria-hidden="true" />
                <span className="truncate">{user.email}</span>
              </p>
            </div>

            <div className="flex w-full gap-2 md:w-auto md:pb-1">
              <Button asChild variant="outline" className="h-10 flex-1 gap-2 rounded-xl md:flex-none">
                <Link href={passwordHref}>
                  <KeyRound size={16} aria-hidden="true" /> Change password
                </Link>
              </Button>
              <Button asChild className="h-10 flex-1 gap-2 rounded-xl md:flex-none">
                <Link href={editHref}>
                  <Pencil size={16} aria-hidden="true" /> Edit profile
                </Link>
              </Button>
            </div>
          </div>
        </div>
      </section>

      <div className="grid grid-cols-1 items-start gap-6 lg:grid-cols-3">
        {/* Personal information */}
        <section
          aria-labelledby="personal-info-heading"
          className="rounded-2xl border border-slate-200 bg-white shadow-sm lg:col-span-2"
        >
          <header className="flex items-center justify-between border-b border-slate-100 px-5 py-4 md:px-6">
            <h2 id="personal-info-heading" className="text-base font-semibold text-slate-900">
              Personal information
            </h2>
            <Link
              href={editHref}
              className="rounded-md text-sm font-medium text-primary hover:text-primary-dark focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary focus-visible:ring-offset-2"
            >
              Edit
            </Link>
          </header>

          <dl className="grid grid-cols-1 sm:grid-cols-2">
            <InfoRow icon={<User size={16} />} label="Full name" value={user.name} />
            <InfoRow icon={<Mail size={16} />} label="Email address" value={user.email} />
            <InfoRow
              icon={<Phone size={16} />}
              label="Phone number"
              value={user.phone_number}
              emptyHref={editHref}
            />
            <InfoRow
              icon={<MapPin size={16} />}
              label="Location"
              value={user.address}
              emptyHref={editHref}
            />
          </dl>
        </section>

        {/* Account details */}
        <aside className="space-y-6">
          <section
            aria-labelledby="account-heading"
            className="rounded-2xl border border-slate-200 bg-white shadow-sm"
          >
            <header className="border-b border-slate-100 px-5 py-4 md:px-6">
              <h2 id="account-heading" className="text-base font-semibold text-slate-900">
                Account
              </h2>
            </header>
            <dl className="divide-y divide-slate-100">
              <MetaRow icon={<Calendar size={16} />} label="Member since" value={formatDate(user.createdAt)} />
              <MetaRow icon={<Clock size={16} />} label="Last updated" value={formatDate(user.updatedAt)} />
              <AccountIdRow id={user.user_id} />
            </dl>
          </section>

          <section className="flex gap-3 rounded-2xl border border-primary/15 bg-primary/5 p-5">
            <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-white text-primary shadow-sm">
              <ShieldCheck size={18} aria-hidden="true" />
            </div>
            <div className="space-y-1">
              <h2 className="text-sm font-semibold text-slate-900">Keep your account secure</h2>
              <p className="text-sm leading-relaxed text-slate-600">
                Use a strong, unique password and never share your login details.
              </p>
              <Link
                href={passwordHref}
                className="inline-block rounded-md text-sm font-medium text-primary hover:text-primary-dark focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary focus-visible:ring-offset-2"
              >
                Change password →
              </Link>
            </div>
          </section>
        </aside>
      </div>
    </div>
  );
};

const InfoRow = ({
  icon,
  label,
  value,
  emptyHref,
}: {
  icon: React.ReactNode;
  label: string;
  value?: string | null;
  emptyHref?: string;
}) => (
  <div className="flex gap-3 border-b border-slate-100 px-5 py-4 last:border-b-0 sm:[&:nth-last-child(2)]:border-b-0 md:px-6">
    <span className="mt-0.5 text-slate-400" aria-hidden="true">
      {icon}
    </span>
    <div className="min-w-0">
      <dt className="text-xs font-medium text-slate-500">{label}</dt>
      <dd className="mt-1 break-words text-sm font-medium text-slate-900">
        {value ? (
          value
        ) : emptyHref ? (
          <Link
            href={emptyHref}
            className="rounded-md font-normal text-slate-400 hover:text-primary focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary"
          >
            Not provided · <span className="font-medium text-primary">Add</span>
          </Link>
        ) : (
          <span className="font-normal text-slate-400">Not provided</span>
        )}
      </dd>
    </div>
  </div>
);

const MetaRow = ({ icon, label, value }: { icon: React.ReactNode; label: string; value: string }) => (
  <div className="flex items-center gap-3 px-5 py-4 md:px-6">
    <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-slate-100 text-slate-500" aria-hidden="true">
      {icon}
    </span>
    <div>
      <dt className="text-xs font-medium text-slate-500">{label}</dt>
      <dd className="text-sm font-medium text-slate-900">{value}</dd>
    </div>
  </div>
);

const AccountIdRow = ({ id }: { id: string }) => {
  const [copied, setCopied] = useState(false);

  const copy = async () => {
    try {
      await navigator.clipboard.writeText(id);
      setCopied(true);
      setTimeout(() => setCopied(false), 1500);
    } catch {
      /* clipboard unavailable — ignore */
    }
  };

  return (
    <div className="flex items-center gap-3 px-5 py-4 md:px-6">
      <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-slate-100 text-slate-500" aria-hidden="true">
        <Fingerprint size={16} />
      </span>
      <div className="min-w-0 flex-1">
        <dt className="text-xs font-medium text-slate-500">Account ID</dt>
        <dd className="truncate font-mono text-xs text-slate-600" title={id}>
          {id}
        </dd>
      </div>
      <button
        type="button"
        onClick={copy}
        aria-label={copied ? "Account ID copied" : "Copy account ID"}
        className="rounded-lg p-2 text-slate-400 transition-colors hover:bg-slate-100 hover:text-slate-700 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary"
      >
        {copied ? <Check size={16} className="text-emerald-600" /> : <Copy size={16} />}
      </button>
    </div>
  );
};

export default UserCommonProfile;
