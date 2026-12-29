import type { Metadata } from 'next';
import { RefreshCcw } from 'lucide-react';
import LegalPage, { type LegalSection } from '@/components/module/legal/LegalPage';
import { getPublicSiteSettings } from '@/lib/siteSettings';
import { textToSections } from '@/lib/siteSettings.shared';

export const metadata: Metadata = {
    title: 'Refund Policy',
  description: 'Cancellation and refund rules for experiences booked on Eventora.',
  alternates: { canonical: '/refund-policy' },
};

const policies: LegalSection[] = [
  {
    title: "Every event shows its policy",
    content: "Each experience uses one of three cancellation policies: Flexible, Moderate or Strict. The policy is shown on the booking page before you pay, and the exact amount you will get back is shown before you confirm a cancellation."
  },
  {
    title: "Flexible",
    content: "Cancel 24 hours or more before the start time for a 100% refund. Cancel less than 24 hours before for a 50% refund."
  },
  {
    title: "Moderate (standard)",
    content: "Cancel 48 hours or more before the start time for a 100% refund. Cancel 24 to 48 hours before for a 50% refund. Cancellations less than 24 hours before are not refunded."
  },
  {
    title: "Strict",
    content: "Cancel 48 hours or more before the start time for a 50% refund. Cancellations less than 48 hours before are not refunded."
  },
  {
    title: "Cancelled by the organiser",
    content: "If the organiser or Eventora cancels your booking or date, for example because of weather or safety, you get a 100% refund whatever the policy. No refund is due once an activity has started."
  },
  {
    title: "How refunds are paid",
    content: "Card payments are refunded to your card automatically; banks usually take 5 to 10 business days. bKash, Nagad and Rocket payments are sent back to the number you paid from, and the refund Transaction ID appears on your booking once it has been sent."
  }
  ];

export default async function RefundPolicy() {
  // C2: the admin can replace the built-in text in Site settings
  const custom = (await getPublicSiteSettings()).refund_text;
  return (
    <LegalPage
      eyebrow="Cancellations & Refunds"
      title="Refund"
      highlight="Policy."
      intro="Our goal is to be fair to both travellers and local providers. Please read our cancellation and refund guidelines below."
      icon={RefreshCcw}
      sections={custom ? textToSections(custom) : policies}
      updatedLabel="Updated: December 2026"
      accent="secondary"
    />
  );
}
