/** C2 white-label settings + C3 site mode (GET /settings, GET /settings/admin, PATCH /settings). */
export type SiteMode = "MARKETPLACE" | "SINGLE_BUSINESS";

export const SOCIAL_KEYS = ["facebook", "instagram", "youtube", "whatsapp", "website"] as const;
export type SocialKey = (typeof SOCIAL_KEYS)[number];

export interface ISingleOwner {
  id: string;
  name: string;
  business_name: string | null;
  profile_picture: string | null;
  phone_number: string | null;
  email: string;
}

export interface IPublicSiteSettings {
  site_name: string;
  tagline: string | null;
  logo_url: string | null;
  favicon_url: string | null;
  primary_color: string;
  banner_title: string | null;
  banner_subtitle: string | null;
  banner_image_url: string | null;
  contact_phone: string | null;
  contact_email: string | null;
  contact_address: string | null;
  social_links: Partial<Record<SocialKey, string>>;
  footer_text: string | null;
  currency: string;
  mode: SiteMode;
  single_owner: ISingleOwner | null;
  terms_text: string | null;
  privacy_text: string | null;
  refund_text: string | null;
  updatedAt?: string;
}

export interface IAdminSiteSettings extends Omit<IPublicSiteSettings, "single_owner" | "social_links"> {
  id: string;
  social_links: Partial<Record<SocialKey, string>> | null;
  commission_percent: number;
  single_owner_id: string | null;
  updated_by: string | null;
  createdAt: string;
  updatedAt: string;
  owners: { id: string; name: string; business_name: string | null; isApproved: boolean }[];
}

export type IUpdateSiteSettings = Partial<
  Omit<IAdminSiteSettings, "id" | "owners" | "updated_by" | "createdAt" | "updatedAt">
>;
