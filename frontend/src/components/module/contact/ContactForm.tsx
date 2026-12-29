'use client';

import { useState } from 'react';
import { Loader2, Send } from 'lucide-react';
import { toast } from 'sonner';
import { z } from 'zod';
import { Button } from '@/components/ui/button';
import { API_BASE_URL } from '@/config/site';

// Mirrors the server-side validation for POST /contact.
const contactSchema = z.object({
  name: z.string().trim().min(2, 'Name must be at least 2 characters.').max(100, 'Name must be at most 100 characters.'),
  email: z.string().trim().email('Please enter a valid email address.'),
  phone: z
    .string()
    .trim()
    .max(20, 'Phone number is too long.')
    .regex(/^[+\d\s()-]*$/, 'Please enter a valid phone number.')
    .optional()
    .or(z.literal('')),
  subject: z.string().trim().min(2, 'Subject must be at least 2 characters.').max(150, 'Subject must be at most 150 characters.'),
  message: z
    .string()
    .trim()
    .min(10, 'Message must be at least 10 characters.')
    .max(2000, 'Message must be at most 2000 characters.'),
});

type ContactValues = z.infer<typeof contactSchema>;
type FieldErrors = Partial<Record<keyof ContactValues, string>>;

const initialValues: ContactValues = { name: '', email: '', phone: '', subject: '', message: '' };

const inputClass =
  'w-full bg-slate-50 border border-slate-200 rounded-xl h-11 px-4 text-sm text-slate-900 placeholder:text-slate-400 focus-visible:ring-2 focus-visible:ring-primary/30 focus-visible:border-primary outline-none transition-all aria-[invalid=true]:border-red-500 disabled:opacity-60';
const labelClass = 'text-xs font-bold text-slate-600 uppercase tracking-widest ml-1';

export default function ContactForm() {
  const [values, setValues] = useState<ContactValues>(initialValues);
  const [errors, setErrors] = useState<FieldErrors>({});
  const [pending, setPending] = useState(false);

  const setField = (field: keyof ContactValues) => (e: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement>) => {
    setValues((v) => ({ ...v, [field]: e.target.value }));
    if (errors[field]) setErrors((err) => ({ ...err, [field]: undefined }));
  };

  const handleSubmit = async (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    if (pending) return;

    const parsed = contactSchema.safeParse(values);
    if (!parsed.success) {
      const fieldErrors: FieldErrors = {};
      for (const issue of parsed.error.issues) {
        const key = issue.path[0] as keyof ContactValues;
        if (key && !fieldErrors[key]) fieldErrors[key] = issue.message;
      }
      setErrors(fieldErrors);
      const first = Object.keys(fieldErrors)[0];
      if (first) document.getElementById(`contact-${first}`)?.focus();
      return;
    }

    setPending(true);
    try {
      const { phone, ...rest } = parsed.data;
      const res = await fetch(`${API_BASE_URL}/contact`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(phone ? { ...rest, phone } : rest),
      });
      const data = await res.json().catch(() => null);
      if (!res.ok || data?.success === false) {
        throw new Error(data?.message || 'Could not send your message. Please try again.');
      }
      toast.success(data?.message || "Thanks! Your message has been sent. We'll get back to you soon.");
      setValues(initialValues);
      setErrors({});
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Could not send your message. Please try again.');
    } finally {
      setPending(false);
    }
  };

  const fieldProps = (field: keyof ContactValues) => ({
    id: `contact-${field}`,
    name: field,
    value: values[field] ?? '',
    onChange: setField(field),
    disabled: pending,
    'aria-invalid': !!errors[field],
    'aria-describedby': errors[field] ? `contact-${field}-error` : undefined,
  });

  const errorText = (field: keyof ContactValues) =>
    errors[field] ? (
      <p id={`contact-${field}-error`} className="text-xs text-red-600 ml-1">
        {errors[field]}
      </p>
    ) : null;

  return (
    <form onSubmit={handleSubmit} noValidate className="space-y-4" aria-busy={pending}>
      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        <div className="space-y-1.5">
          <label htmlFor="contact-name" className={labelClass}>
            Full name <span aria-hidden="true">*</span>
          </label>
          <input type="text" autoComplete="name" required placeholder="Your name" className={inputClass} {...fieldProps('name')} />
          {errorText('name')}
        </div>
        <div className="space-y-1.5">
          <label htmlFor="contact-email" className={labelClass}>
            Email <span aria-hidden="true">*</span>
          </label>
          <input type="email" autoComplete="email" required placeholder="email@example.com" className={inputClass} {...fieldProps('email')} />
          {errorText('email')}
        </div>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        <div className="space-y-1.5">
          <label htmlFor="contact-phone" className={labelClass}>
            Phone <span className="normal-case tracking-normal font-medium text-slate-500">(optional)</span>
          </label>
          <input type="tel" inputMode="tel" autoComplete="tel" placeholder="+880..." className={inputClass} {...fieldProps('phone')} />
          {errorText('phone')}
        </div>
        <div className="space-y-1.5">
          <label htmlFor="contact-subject" className={labelClass}>
            Subject <span aria-hidden="true">*</span>
          </label>
          <input type="text" required placeholder="e.g. Become an owner" className={inputClass} {...fieldProps('subject')} />
          {errorText('subject')}
        </div>
      </div>

      <div className="space-y-1.5">
        <label htmlFor="contact-message" className={labelClass}>
          Message <span aria-hidden="true">*</span>
        </label>
        <textarea
          required
          rows={4}
          maxLength={2000}
          placeholder="How can we help? If you want to become an owner, tell us about your business."
          className={`${inputClass} h-auto p-4 resize-none`}
          {...fieldProps('message')}
        />
        {errorText('message')}
      </div>

      <Button
        type="submit"
        disabled={pending}
        className="hover:bg-primary-dark px-10 h-12 rounded-full font-black text-xs uppercase tracking-widest transition-all w-full md:w-auto shadow-lg shadow-primary/20"
      >
        {pending ? (
          <>
            <Loader2 className="animate-spin" aria-hidden="true" /> Sending…
          </>
        ) : (
          <>
            Send Message <Send aria-hidden="true" />
          </>
        )}
      </Button>
    </form>
  );
}
