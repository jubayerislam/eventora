/**
 * Single source of truth for public contact details and brand copy.
 * Used by the Header, Footer, Contact page and metadata.
 */
export const siteConfig = {
  name: "Eventora",
  tagline: "Discover. Connect. Participate",
  description:
    "Discover and book tours, water sports and local experiences in Cox's Bazar with Eventora — verified local providers and secure online payment.",
  url: process.env.NEXT_PUBLIC_SITE_URL || "http://localhost:3000",
  contact: {
    phone: "+880 1926287071",
    phoneHref: "tel:+8801926287071",
    email: "info@coxwave.com",
    emailHref: "mailto:info@coxwave.com",
    address: "Cox's Bazar, Bangladesh",
  },
  offices: [
    {
      label: "Cox's Bazar Office",
      address: "Cox's Bazar, Bangladesh",
    },
    {
      label: "Dhaka Office",
      address: "149/A, Farmgate, Tejgaon, Dhaka-1215, Bangladesh",
    },
  ],
} as const;

export const API_BASE_URL = process.env.NEXT_PUBLIC_API_BASE_URL ?? "";
