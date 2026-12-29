import type { Metadata } from 'next';
import { Gavel } from 'lucide-react';
import LegalPage, { type LegalSection } from '@/components/module/legal/LegalPage';
import { getPublicSiteSettings } from '@/lib/siteSettings';
import { textToSections } from '@/lib/siteSettings.shared';

export const metadata: Metadata = {
    title: 'Terms & Conditions',
  description: "The terms and conditions for using Eventora to book or list experiences in Cox's Bazar.",
  alternates: { canonical: '/terms-and-conditions' },
};

const sections: LegalSection[] = [
  {
    title: "1. Acceptance of Terms",
    content: "By accessing and using Eventora, you acknowledge that you have read, understood, and agree to be bound by these Terms and Conditions. These terms apply to all visitors, users, and others who access the service. If you disagree with any part of the terms, then you may not access the platform."
  },
  {
    title: "2. Eligibility",
    content: "You must be at least 18 years of age to use this platform or book any services. By using Eventora, you represent and warrant that you have the right, authority, and capacity to enter into this agreement and to abide by all of the terms and conditions."
  },
  {
    title: "3. User Accounts",
    content: "When you create an account with us, you must provide accurate, complete, and current information at all times. Failure to do so constitutes a breach of the terms, which may result in immediate termination of your account. You are responsible for safeguarding the password that you use to access the platform and for any activities or actions under your password."
  },
  {
    title: "4. Prohibited Activities",
    content: "You agree not to engage in any of the following prohibited activities: (i) copying, distributing, or disclosing any part of the platform in any medium; (ii) using any automated system, including without limitation 'robots,' 'spiders,' 'offline readers,' etc.; (iii) transmitting spam, chain letters, or other unsolicited email; (iv) attempting to interfere with or compromise the system integrity or security."
  },
  {
    title: "5. Booking and Payments",
    content: "All bookings are subject to availability and the specific terms of the service provider (Owner). Payments are processed securely through our platform. Eventora acts as an intermediary; however, we reserve the right to refuse or cancel any order for reasons including but not limited to: product or service availability, errors in the description or price, or error in your order."
  },
  {
    title: "6. Service Provider (Owner) Terms",
    content: "Owners are responsible for the accuracy of their listings, including prices, availability, and descriptions. All events must go through our internal approval process before being made active. Owners have the right to approve or reject individual booking requests based on their specific capacity and logistics."
  },
  {
    title: "7. Intellectual Property",
    content: "The service and its original content, features, and functionality are and will remain the exclusive property of Eventora and its licensors. Our trademarks and trade dress may not be used in connection with any product or service without the prior written consent of Eventora. You may not modify, publish, transmit, or participate in the transfer or sale of any content on the site."
  },
  {
    title: "8. Termination",
    content: "We may terminate or suspend your account immediately, without prior notice or liability, for any reason whatsoever, including without limitation if you breach the Terms. Upon termination, your right to use the platform will immediately cease. If you wish to terminate your account, you may simply discontinue using the platform."
  },
  {
    title: "9. Governing Law",
    content: "These Terms shall be governed and construed in accordance with the laws of Bangladesh, without regard to its conflict of law provisions. Our failure to enforce any right or provision of these Terms will not be considered a waiver of those rights."
  },
  {
    title: "10. Changes to Terms",
    content: "We reserve the right, at our sole discretion, to modify or replace these Terms at any time. If a revision is material we will try to provide at least 30 days notice prior to any new terms taking effect. What constitutes a material change will be determined at our sole discretion."
  }
  ];

export default async function TermsAndConditions() {
  // C2: the admin can replace the built-in text in Site settings
  const custom = (await getPublicSiteSettings()).terms_text;
  return (
    <LegalPage
      eyebrow="Legal"
      title="Terms &"
      highlight="Conditions."
      intro="The terms that govern your use of Eventora. Please review them carefully before booking or listing an experience."
      icon={Gavel}
      sections={custom ? textToSections(custom) : sections}
      updatedLabel="Last updated: May 1, 2026"
      accent="primary"
    />
  );
}
