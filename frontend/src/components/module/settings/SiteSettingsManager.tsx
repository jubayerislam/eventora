"use client";

import * as React from "react";
import Link from "next/link";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { ArrowUpRight, Building2, Save, Store } from "lucide-react";

import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { ErrorState, ListPageHeader } from "@/components/DashboardCommonFile/listUI";
import { getAdminSiteSettings, updateSiteSettings } from "@/components/services/settings.service";
import { SOCIAL_KEYS, type IAdminSiteSettings, type IUpdateSiteSettings, type SiteMode, type SocialKey } from "@/types/settings.types";
import { DEFAULT_PRIMARY } from "@/lib/siteSettings.shared";
import { cn } from "@/lib/utils";

const errorMessage = (error: unknown) => (error instanceof Error ? error.message : "Something went wrong");

const TEXT_FIELDS = [
  "site_name",
  "tagline",
  "logo_url",
  "favicon_url",
  "primary_color",
  "banner_title",
  "banner_subtitle",
  "banner_image_url",
  "contact_phone",
  "contact_email",
  "contact_address",
  "footer_text",
  "currency",
  "terms_text",
  "privacy_text",
  "refund_text",
] as const;
type TextField = (typeof TEXT_FIELDS)[number];

type Draft = Record<TextField, string> & {
  commission_percent: string;
  mode: SiteMode;
  single_owner_id: string;
  social: Record<SocialKey, string>;
};

const toDraft = (s: IAdminSiteSettings): Draft => ({
  ...(Object.fromEntries(TEXT_FIELDS.map((k) => [k, (s[k] as string | null) ?? ""])) as Record<TextField, string>),
  commission_percent: String(s.commission_percent),
  mode: s.mode,
  single_owner_id: s.single_owner_id ?? "",
  social: Object.fromEntries(SOCIAL_KEYS.map((k) => [k, s.social_links?.[k] ?? ""])) as Record<SocialKey, string>,
});

const toPayload = (d: Draft): IUpdateSiteSettings => {
  const text = Object.fromEntries(TEXT_FIELDS.map((k) => [k, d[k].trim() || null])) as Record<TextField, string | null>;
  return {
    ...text,
    site_name: d.site_name.trim(),
    primary_color: d.primary_color.trim() || DEFAULT_PRIMARY,
    currency: d.currency.trim().toUpperCase() || "BDT",
    commission_percent: Number(d.commission_percent),
    mode: d.mode,
    single_owner_id: d.single_owner_id || null,
    social_links: Object.fromEntries(Object.entries(d.social).filter(([, v]) => v.trim()).map(([k, v]) => [k, v.trim()])),
  };
};

const Section = ({ title, description, children }: { title: string; description?: string; children: React.ReactNode }) => (
  <section className="rounded-2xl border border-slate-200 bg-white shadow-sm">
    <header className="border-b border-slate-100 px-5 py-4 md:px-6">
      <h2 className="text-base font-semibold text-slate-900">{title}</h2>
      {description && <p className="mt-0.5 text-sm text-slate-500">{description}</p>}
    </header>
    <div className="p-5 md:p-6">{children}</div>
  </section>
);

const Field = ({
  id,
  label,
  hint,
  children,
  className,
}: {
  id: string;
  label: string;
  hint?: string;
  children: React.ReactNode;
  className?: string;
}) => (
  <div className={cn("space-y-1.5", className)}>
    <Label htmlFor={id} className="text-sm font-medium text-slate-800">
      {label}
    </Label>
    {children}
    {hint && <p className="text-xs text-slate-500">{hint}</p>}
  </div>
);

/** Admin: /admin-dashboard/settings/site — C2 white-label settings + C3 site mode. */
export default function SiteSettingsManager() {
  const queryClient = useQueryClient();
  const { data, isLoading, isError, refetch } = useQuery({ queryKey: ["site-settings", "admin"], queryFn: getAdminSiteSettings });
  const settings = data?.data;
  const [draft, setDraft] = React.useState<Draft | null>(null);
  const [syncedAt, setSyncedAt] = React.useState<string | null>(null);

  if (settings && settings.updatedAt !== syncedAt) {
    setSyncedAt(settings.updatedAt);
    setDraft(toDraft(settings));
  }

  const mutation = useMutation({
    mutationFn: (payload: IUpdateSiteSettings) => updateSiteSettings(payload),
    onSuccess: () => {
      toast.success("Site settings saved. Public pages update within a minute.");
      queryClient.invalidateQueries({ queryKey: ["site-settings"] });
    },
    onError: (error) => toast.error(errorMessage(error)),
  });

  const dirty = Boolean(settings && draft && JSON.stringify(toDraft(settings)) !== JSON.stringify(draft));
  const set = <K extends keyof Draft>(key: K, value: Draft[K]) => setDraft((d) => (d ? { ...d, [key]: value } : d));
  const input = (key: TextField) => ({
    id: `site-${key}`,
    value: draft?.[key] ?? "",
    onChange: (e: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement>) => set(key, e.target.value),
  });

  const save = () => {
    if (!draft) return;
    if (draft.site_name.trim().length < 2) return toast.error("Site name is required");
    const commission = Number(draft.commission_percent);
    if (!Number.isFinite(commission) || commission < 0 || commission > 100) return toast.error("Commission must be 0–100 %");
    if (draft.primary_color && !/^#[0-9a-fA-F]{6}$/.test(draft.primary_color.trim())) return toast.error("Use a hex colour such as #0284c7");
    if (draft.mode === "SINGLE_BUSINESS" && !draft.single_owner_id && (settings?.owners.length ?? 0) !== 1) {
      return toast.error("Choose the business whose events the site shows");
    }
    mutation.mutate(toPayload(draft));
  };

  const colorValid = /^#[0-9a-fA-F]{6}$/.test(draft?.primary_color ?? "");

  return (
    <div className="mx-auto w-full space-y-6 pb-24">
      <ListPageHeader
        title="Site settings"
        description="Brand, contact details, commission and site mode. No code changes needed."
        action={
          <Button onClick={save} disabled={!dirty || mutation.isPending} className="h-10 gap-2 rounded-xl">
            <Save size={16} aria-hidden="true" /> {mutation.isPending ? "Saving…" : "Save changes"}
          </Button>
        }
      />

      {isError ? (
        <div className="rounded-2xl border border-slate-200 bg-white">
          <ErrorState message="We couldn't load the site settings." onRetry={() => refetch()} />
        </div>
      ) : isLoading || !draft ? (
        <div className="space-y-4">
          {[0, 1, 2].map((i) => (
            <div key={i} className="h-40 animate-pulse rounded-2xl border border-slate-200 bg-white" />
          ))}
        </div>
      ) : (
        <>
          <Section title="Brand" description="Shown in the header, footer, browser tab and e-mails.">
            <div className="grid gap-4 md:grid-cols-2">
              <Field id="site-site_name" label="Site name">
                <Input {...input("site_name")} maxLength={60} className="h-10 rounded-xl" />
              </Field>
              <Field id="site-tagline" label="Tagline" hint="Used in the page title and the footer.">
                <Input {...input("tagline")} maxLength={160} className="h-10 rounded-xl" />
              </Field>
              <Field id="site-logo_url" label="Logo URL" hint="https://… or a path such as /eventora-icon.png. Square works best.">
                <Input {...input("logo_url")} placeholder="/eventora-icon.png" className="h-10 rounded-xl" />
              </Field>
              <Field id="site-favicon_url" label="Favicon URL" hint="Defaults to the logo.">
                <Input {...input("favicon_url")} className="h-10 rounded-xl" />
              </Field>
              <Field id="site-primary_color" label="Primary colour" hint="Buttons, links and highlights.">
                <div className="flex items-center gap-3">
                  <input
                    type="color"
                    aria-label="Pick the primary colour"
                    value={colorValid ? draft.primary_color : DEFAULT_PRIMARY}
                    onChange={(e) => set("primary_color", e.target.value)}
                    className="h-10 w-14 cursor-pointer rounded-xl border border-slate-200 bg-white p-1"
                  />
                  <Input {...input("primary_color")} maxLength={7} className="h-10 w-32 rounded-xl font-mono" />
                  <span
                    className="inline-flex h-10 items-center rounded-xl px-4 text-sm font-semibold text-white"
                    style={{ backgroundColor: colorValid ? draft.primary_color : DEFAULT_PRIMARY }}
                  >
                    Preview
                  </span>
                </div>
              </Field>
              <Field id="site-banner_image_url" label="Home banner image URL">
                <Input {...input("banner_image_url")} className="h-10 rounded-xl" />
              </Field>
              <Field id="site-banner_title" label="Home banner title">
                <Input {...input("banner_title")} maxLength={120} className="h-10 rounded-xl" />
              </Field>
              <Field id="site-banner_subtitle" label="Home banner subtitle">
                <Input {...input("banner_subtitle")} maxLength={300} className="h-10 rounded-xl" />
              </Field>
            </div>
          </Section>

          <Section title="Contact & social" description="Shown in the footer and on the contact page.">
            <div className="grid gap-4 md:grid-cols-3">
              <Field id="site-contact_phone" label="Phone">
                <Input {...input("contact_phone")} maxLength={30} className="h-10 rounded-xl" />
              </Field>
              <Field id="site-contact_email" label="E-mail">
                <Input {...input("contact_email")} type="email" className="h-10 rounded-xl" />
              </Field>
              <Field id="site-contact_address" label="Address">
                <Input {...input("contact_address")} maxLength={300} className="h-10 rounded-xl" />
              </Field>
              {SOCIAL_KEYS.map((key) => (
                <Field key={key} id={`site-social-${key}`} label={key.charAt(0).toUpperCase() + key.slice(1)}>
                  <Input
                    id={`site-social-${key}`}
                    value={draft.social[key]}
                    onChange={(e) => set("social", { ...draft.social, [key]: e.target.value })}
                    placeholder="https://"
                    className="h-10 rounded-xl"
                  />
                </Field>
              ))}
              <Field id="site-footer_text" label="Footer text" className="md:col-span-3">
                <Textarea {...input("footer_text")} maxLength={500} rows={2} className="rounded-xl" />
              </Field>
            </div>
          </Section>

          <Section title="Business" description="Commission is charged on every confirmed payment and shown in the owners' earnings.">
            <div className="grid gap-4 md:grid-cols-3">
              <Field id="site-currency" label="Currency" hint="3-letter code, e.g. BDT.">
                <Input {...input("currency")} maxLength={3} className="h-10 rounded-xl uppercase" />
              </Field>
              <Field id="site-commission" label="Commission %" hint={draft.mode === "SINGLE_BUSINESS" ? "Not charged in single-business mode." : undefined}>
                <Input
                  id="site-commission"
                  type="number"
                  min={0}
                  max={100}
                  step={0.5}
                  value={draft.commission_percent}
                  onChange={(e) => set("commission_percent", e.target.value)}
                  className="h-10 rounded-xl"
                />
              </Field>
              <div className="flex items-end">
                <Link
                  href="/admin-dashboard/settings/payments"
                  className="inline-flex h-10 items-center gap-1.5 rounded-xl border border-slate-200 px-3 text-sm font-medium text-slate-700 hover:bg-slate-50"
                >
                  Payment options <ArrowUpRight size={14} aria-hidden="true" />
                </Link>
              </div>
            </div>
          </Section>

          <Section title="Site mode" description="Marketplace hosts many businesses. Single business turns the site into one tour company's own booking site.">
            <div className="grid gap-3 md:grid-cols-2" role="radiogroup" aria-label="Site mode">
              {(
                [
                  { value: "MARKETPLACE", icon: Store, title: "Marketplace", text: "Many owners, admin approval, commission and payouts." },
                  {
                    value: "SINGLE_BUSINESS",
                    icon: Building2,
                    title: "Single business",
                    text: "Only one owner's events are shown, no approval or commission, “Become an owner” is hidden.",
                  },
                ] as { value: SiteMode; icon: typeof Store; title: string; text: string }[]
              ).map((option) => {
                const active = draft.mode === option.value;
                return (
                  <button
                    key={option.value}
                    type="button"
                    role="radio"
                    aria-checked={active}
                    onClick={() => set("mode", option.value)}
                    className={cn(
                      "flex gap-3 rounded-xl border p-4 text-left transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary",
                      active ? "border-primary bg-primary/5" : "border-slate-200 hover:bg-slate-50",
                    )}
                  >
                    <option.icon size={20} className={active ? "text-primary" : "text-slate-400"} aria-hidden="true" />
                    <span>
                      <span className="block text-sm font-semibold text-slate-900">{option.title}</span>
                      <span className="mt-0.5 block text-xs leading-relaxed text-slate-500">{option.text}</span>
                    </span>
                  </button>
                );
              })}
            </div>
            {draft.mode === "SINGLE_BUSINESS" && (
              <div className="mt-5 max-w-md space-y-1.5">
                <Label htmlFor="site-single-owner" className="text-sm font-medium text-slate-800">
                  Business shown on the site
                </Label>
                <select
                  id="site-single-owner"
                  value={draft.single_owner_id}
                  onChange={(e) => set("single_owner_id", e.target.value)}
                  className="h-10 w-full rounded-xl border border-slate-200 bg-white px-3 text-sm text-slate-800 focus:border-primary focus:outline-none focus:ring-2 focus:ring-primary/20"
                >
                  <option value="">Choose an owner…</option>
                  {settings?.owners.map((o) => (
                    <option key={o.id} value={o.id}>
                      {o.business_name ?? o.name}
                      {o.isApproved ? "" : " (not approved yet)"}
                    </option>
                  ))}
                </select>
                <p className="text-xs text-slate-500">The owner is approved automatically and new events go live without review.</p>
              </div>
            )}
          </Section>

          <Section title="Legal pages" description="Leave empty to keep the built-in text.">
            <div className="grid gap-4">
              <Field id="site-terms_text" label="Terms & conditions">
                <Textarea {...input("terms_text")} rows={4} className="rounded-xl" />
              </Field>
              <Field id="site-privacy_text" label="Privacy policy">
                <Textarea {...input("privacy_text")} rows={4} className="rounded-xl" />
              </Field>
              <Field id="site-refund_text" label="Refund policy">
                <Textarea {...input("refund_text")} rows={4} className="rounded-xl" />
              </Field>
            </div>
          </Section>
        </>
      )}
    </div>
  );
}
