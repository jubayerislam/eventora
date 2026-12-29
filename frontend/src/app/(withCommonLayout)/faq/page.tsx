import type { Metadata } from 'next';
import Link from 'next/link';
import { HelpCircle } from 'lucide-react';
import { Accordion } from '@/components/ui/accordion';

export const metadata: Metadata = {
  title: 'FAQ',
  description: 'Answers to common questions about booking experiences, payments, refunds and becoming an owner on Eventora.',
  alternates: { canonical: '/faq' },
};

const faqs = [
  {
    id: 'book',
    title: 'How do I book an experience?',
    content: (
      <>
        Browse the <Link href="/event" className="font-semibold text-primary underline-offset-2 hover:underline">events page</Link>,
        open an event, choose the number of guests and continue to payment. After paying, you can see your booking and
        its status in your customer dashboard.
      </>
    ),
  },
  {
    id: 'account',
    title: 'Do I need an account to book?',
    content: 'Yes. You need to register and verify your email before booking, so we can link the booking and payment to you.',
  },
  {
    id: 'payment',
    title: 'How do I pay?',
    content:
      'Payments are made online through our secure payment gateway when you confirm a booking. If a payment fails, you will not be charged and can try again from your bookings.',
  },
  {
    id: 'refund',
    title: 'What happens if an event is cancelled because of bad weather?',
    content: (
      <>
        If an event is cancelled by the provider for safety or weather reasons, contact us and we will help with a refund
        or rescheduling. See our <Link href="/refund-policy" className="font-semibold text-primary underline-offset-2 hover:underline">refund policy</Link> for details.
      </>
    ),
  },
  {
    id: 'cancel',
    title: 'Can I cancel my booking?',
    content:
      'You can cancel a booking from your customer dashboard while it is still pending. For paid or confirmed bookings, please contact us.',
  },
  {
    id: 'owner',
    title: 'How do I list my events on Eventora?',
    content: (
      <>
        Send us a request through the <Link href="/contact" className="font-semibold text-primary underline-offset-2 hover:underline">contact page</Link> with
        your business details. After our team verifies your request, we create your owner account and send you the login details.
      </>
    ),
  },
];

const FAQPage = () => {
  return (
    <div className="bg-slate-50 min-h-[100dvh] py-16">
      <section className="mb-12">
        <div className="container-max px-6 text-center space-y-3">
          <div className="flex flex-col items-center">
            <div className="flex items-center gap-2 mb-2">
              <HelpCircle size={18} className="text-secondary" aria-hidden="true" />
              <span className="text-xs font-black uppercase tracking-[0.4em] text-slate-600">Support Center</span>
            </div>
            <h1 className="text-3xl md:text-5xl font-black text-slate-900 tracking-tight">
              Common <span className="italic text-primary font-black">Questions.</span>
            </h1>
          </div>
        </div>
      </section>

      <section className="container-max px-6" aria-label="Frequently asked questions">
        <Accordion items={faqs} headingLevel={2} className="max-w-3xl mx-auto" />
        <p className="max-w-3xl mx-auto mt-10 text-center text-sm text-slate-600">
          Still have a question?{' '}
          <Link href="/contact" className="font-semibold text-primary underline-offset-2 hover:underline">
            Contact us
          </Link>
          .
        </p>
      </section>
    </div>
  );
};

export default FAQPage;
