'use client';

import React, { useState } from 'react';
import Link from 'next/link';
import { ArrowLeft, Mail } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { apiFetch } from '@/lib/api';

export default function ForgotPasswordPage() {
  const [email, setEmail] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [result, setResult] = useState<{ message: string; resetToken?: string } | null>(null);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setSubmitting(true);
    try {
      const res = await apiFetch<{ message: string; resetToken?: string }>(
        '/auth/forgot-password',
        {
          method: 'POST',
          body: JSON.stringify({ email }),
        },
      );
      setResult(res);
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <div className="w-full max-w-md">
      <div className="nexora-surface p-7 sm:p-8 border-blue-400/30">
        <h1 className="text-2xl font-bold tracking-tight text-white">
          Reset your password
        </h1>
        <p className="mt-1.5 text-sm text-nexora-textSecondary">
          Enter your work email and we will issue a password reset link.
        </p>

        {result ? (
          <div className="mt-5 space-y-4">
            <div className="rounded-xl border border-blue-400/35 bg-[#0D265C]/65 p-4 text-xs text-white">
              <p>{result.message}</p>
              {result.resetToken && (
                <div className="mt-3 border-t border-blue-400/20 pt-3">
                  <p className="text-nexora-textSecondary mb-1">
                    Development reset token:
                  </p>
                  <Link
                    href={`/reset-password?token=${encodeURIComponent(result.resetToken)}`}
                    className="inline-block font-mono text-nexora-brightBlue underline break-all"
                  >
                    Continue to Reset Password
                  </Link>
                </div>
              )}
            </div>
            <Link href="/login" className="block text-center text-xs text-nexora-brightBlue">
              Return to sign in
            </Link>
          </div>
        ) : (
          <form onSubmit={handleSubmit} className="mt-5 space-y-4">
            <div>
              <label
                htmlFor="fp-email"
                className="mb-1.5 block text-xs font-medium text-nexora-textSecondary"
              >
                Work Email
              </label>
              <div className="relative">
                <Mail className="pointer-events-none absolute left-3.5 top-3 h-4 w-4 text-nexora-textMuted" />
                <Input
                  id="fp-email"
                  type="email"
                  required
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="name@company.com"
                  className="pl-10"
                />
              </div>
            </div>
            <Button type="submit" variant="primary" className="w-full" disabled={submitting}>
              {submitting ? 'Issuing reset...' : 'Send Reset Instructions'}
            </Button>
            <Link
              href="/login"
              className="flex items-center justify-center gap-1.5 text-xs text-nexora-textSecondary hover:text-white"
            >
              <ArrowLeft className="h-3.5 w-3.5" />
              Back to sign in
            </Link>
          </form>
        )}
      </div>
    </div>
  );
}
