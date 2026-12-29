'use client';

import { useState } from 'react';
import { Loader2, Send } from 'lucide-react';
import { toast } from 'sonner';
import { z } from 'zod';
import { API_BASE_URL } from '@/config/site';

const emailSchema = z.string().trim().email('Please enter a valid email address.');

export default function NewsletterForm() {
  const [email, setEmail] = useState('');
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const handleSubmit = async (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    if (pending) return;

    const parsed = emailSchema.safeParse(email);
    if (!parsed.success) {
      const message = parsed.error.issues[0]?.message ?? 'Please enter a valid email address.';
      setError(message);
      toast.error(message);
      return;
    }

    setError(null);
    setPending(true);
    try {
      const res = await fetch(`${API_BASE_URL}/email/subscribe`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email: parsed.data }),
      });
      const data = await res.json().catch(() => null);
      if (!res.ok || data?.success === false) {
        throw new Error(data?.message || 'Could not subscribe right now. Please try again.');
      }
      toast.success(data?.message || 'Thanks for subscribing!');
      setEmail('');
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Could not subscribe right now. Please try again.');
    } finally {
      setPending(false);
    }
  };

  return (
    <div className="bg-white/5 p-8 rounded-panel border border-white/5 space-y-4">
      <h2 className="text-lg font-bold">Subscribe to our newsletter</h2>
      <p id="newsletter-help" className="text-sm text-slate-400">
        Get updates on new events and seasonal offers in Cox&apos;s Bazar.
      </p>
      <form onSubmit={handleSubmit} noValidate className="space-y-2">
        <div className="relative flex items-center">
          <label htmlFor="newsletter-email" className="sr-only">
            Email address
          </label>
          <input
            id="newsletter-email"
            name="email"
            type="email"
            autoComplete="email"
            required
            value={email}
            onChange={(e) => {
              setEmail(e.target.value);
              if (error) setError(null);
            }}
            placeholder="Enter your email"
            aria-describedby={error ? 'newsletter-error' : 'newsletter-help'}
            aria-invalid={!!error}
            disabled={pending}
            className="w-full h-12 bg-white/10 border-none rounded-full pl-6 pr-14 text-sm text-white focus-visible:ring-2 focus-visible:ring-primary-light outline-none placeholder:text-slate-400 disabled:opacity-60"
          />
          <button
            type="submit"
            aria-label="Subscribe to newsletter"
            disabled={pending}
            className="absolute right-1 h-10 w-10 flex items-center justify-center bg-primary rounded-full hover:bg-primary-dark transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white disabled:opacity-60"
          >
            {pending ? (
              <Loader2 className="w-4 h-4 text-white animate-spin" aria-hidden="true" />
            ) : (
              <Send className="w-4 h-4 text-white" aria-hidden="true" />
            )}
          </button>
        </div>
        {error && (
          <p id="newsletter-error" role="alert" className="text-xs text-red-300 px-4">
            {error}
          </p>
        )}
      </form>
    </div>
  );
}
