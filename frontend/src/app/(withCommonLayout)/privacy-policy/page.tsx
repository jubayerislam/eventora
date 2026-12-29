import type { Metadata } from 'next';
import { ShieldCheck } from 'lucide-react';
import LegalPage, { type LegalSection } from '@/components/module/legal/LegalPage';
import { getPublicSiteSettings } from '@/lib/siteSettings';
import { textToSections } from '@/lib/siteSettings.shared';

export const metadata: Metadata = {
    title: 'Privacy Policy',
  description: 'How Eventora collects, uses and protects your personal information.',
  alternates: { canonical: '/privacy-policy' },
};

const points: LegalSection[] = [
  {
    title: "1. Introduction",
    content: "At Eventora, we are committed to protecting your privacy and ensuring a secure experience. This Privacy Policy explains how we collect, use, and share information when you visit or book an experience through our platform."
  },
  {
    title: "2. Information We Collect",
    content: "We collect information you provide directly to us, including: (i) Personal Information: name, email address, phone number, and mailing address. (ii) Booking Information: event selections, date, and time. (iii) Payment Information: payment status and transaction references (card details are handled by our payment processor and are never stored by Eventora). (iv) Usage Data: IP address, browser type, and device information."
  },
  {
    title: "3. How We Use Information",
    content: "We use the collected information for various purposes: (i) To provide and maintain our Service. (ii) To notify you about changes to our Service. (iii) To allow you to participate in interactive features. (iv) To provide customer support. (v) To gather analysis or valuable information so that we can improve our Service. (vi) To monitor the usage of our Service."
  },
  {
    title: "4. Information Sharing",
    content: "We may share your information in the following situations: (i) With Service Providers (Owners): to facilitate your bookings and events. (ii) For Business Transfers: in connection with any merger, sale of company assets, or acquisition. (iii) With Affiliates: who will be required to honor this Privacy Policy. (iv) For Law Enforcement: if required to do so by law or in response to valid requests by public authorities."
  },
  {
    title: "5. Data Security",
    content: "The security of your data is important to us, but remember that no method of transmission over the Internet, or method of electronic storage is 100% secure. While we strive to use commercially acceptable means (SSL encryption, secure servers) to protect your Personal Data, we cannot guarantee its absolute security."
  },
  {
    title: "6. Your Data Rights",
    content: "Depending on your location, you may have the following rights: (i) The right to access, update or delete the information we have on you. (ii) The right of rectification. (iii) The right to object. (iv) The right of restriction. (v) The right to data portability. (vi) The right to withdraw consent."
  },
  {
    title: "7. Cookies Policy",
    content: "We use cookies and similar tracking technologies to track the activity on our Service and hold certain information. Cookies are files with small amount of data which may include an anonymous unique identifier. You can instruct your browser to refuse all cookies or to indicate when a cookie is being sent."
  },
  {
    title: "8. Third-Party Links",
    content: "Our Service may contain links to other sites that are not operated by us. If you click on a third party link, you will be directed to that third party's site. We strongly advise you to review the Privacy Policy of every site you visit. We have no control over and assume no responsibility for the content or privacy practices of any third party sites."
  },
  {
    title: "9. Contact Us",
    content: "If you have any questions about this Privacy Policy, please contact us at info@coxwave.com or through our contact page."
  }
  ];

export default async function PrivacyPolicy() {
  // C2: the admin can replace the built-in text in Site settings
  const custom = (await getPublicSiteSettings()).privacy_text;
  return (
    <LegalPage
      eyebrow="Data Protection"
      title="Privacy"
      highlight="Policy."
      intro="Your privacy matters to us. This page explains how we collect, protect and use your data to provide our service."
      icon={ShieldCheck}
      sections={custom ? textToSections(custom) : points}
      updatedLabel="Last updated: May 2026"
      accent="primary"
    />
  );
}
