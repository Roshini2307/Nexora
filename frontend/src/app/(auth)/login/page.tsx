'use client';

import React, { useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { ArrowRight, Lock, Mail, ShieldCheck, UserCheck } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { useAuth, type LoginPortal } from '@/hooks/use-auth';
import { useToast } from '@/hooks/use-toast';
import { cn } from '@/lib/utils';

export default function LoginPage() {
  const router = useRouter();
  const { login } = useAuth();
  const { toast } = useToast();

  const [portal, setPortal] = useState<LoginPortal>('ADMIN');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    setSubmitting(true);
    try {
      const user = await login(email, password, portal);
      toast({
        title: `Welcome back, ${user.name}`,
        description: `Signed in to ${user.workspaceName} (${
          user.role === 'EMPLOYEE' ? 'Employee Portal' : 'Admin Portal'
        }).`,
        variant: 'success',
      });
      router.replace('/dashboard');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to sign in.');
    } finally {
      setSubmitting(false);
    }
  }

  function handlePortalSwitch(nextPortal: LoginPortal) {
    setPortal(nextPortal);
    setError(null);
    setEmail('');
    setPassword('');
  }

  return (
    <div className="w-full max-w-md">
      <div className="nexora-surface p-7 sm:p-8 border-blue-400/30">
        {/* Two-experience segmented toggle: Admin Login vs Employee Login */}
        <div
          role="tablist"
          aria-label="Login portal selection"
          className="mb-6 grid grid-cols-2 gap-1.5 rounded-full border border-blue-400/25 bg-[#040B1F]/90 p-1"
        >
          <button
            type="button"
            role="tab"
            aria-selected={portal === 'ADMIN'}
            onClick={() => handlePortalSwitch('ADMIN')}
            className={cn(
              'flex items-center justify-center gap-2 rounded-full py-2 text-xs font-semibold transition-all',
              portal === 'ADMIN'
                ? 'bg-gradient-to-r from-[#5484FF] to-[#3964F2] text-white shadow-[0_6px_18px_-4px_rgba(59,130,246,0.65)]'
                : 'text-nexora-textSecondary hover:text-white',
            )}
          >
            <ShieldCheck className="h-3.5 w-3.5" />
            Admin Login
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={portal === 'EMPLOYEE'}
            onClick={() => handlePortalSwitch('EMPLOYEE')}
            className={cn(
              'flex items-center justify-center gap-2 rounded-full py-2 text-xs font-semibold transition-all',
              portal === 'EMPLOYEE'
                ? 'bg-gradient-to-r from-[#5484FF] to-[#3964F2] text-white shadow-[0_6px_18px_-4px_rgba(59,130,246,0.65)]'
                : 'text-nexora-textSecondary hover:text-white',
            )}
          >
            <UserCheck className="h-3.5 w-3.5" />
            Employee Login
          </button>
        </div>

        <div className="mb-6 text-center">
          <h1 className="text-2xl font-bold tracking-tight text-white">
            {portal === 'ADMIN'
              ? 'Admin & Management Portal'
              : 'Employee Workspace Login'}
          </h1>
          <p className="mt-1.5 text-xs sm:text-sm text-nexora-textSecondary">
            {portal === 'ADMIN'
              ? 'For organization admins, project managers, department heads, and team leads.'
              : 'Sign in to view your assigned work, deadlines, and log daily progress.'}
          </p>
        </div>

        {error && (
          <div
            role="alert"
            className="mb-4 rounded-xl border border-rose-400/45 bg-rose-500/15 px-3.5 py-2.5 text-xs text-rose-100"
          >
            {error}
          </div>
        )}

        <form onSubmit={handleSubmit} className="space-y-4">
          <div>
            <label
              htmlFor="login-email"
              className="mb-1.5 block text-xs font-medium text-nexora-textSecondary"
            >
              Work Email
            </label>
            <div className="relative">
              <Mail className="pointer-events-none absolute left-3.5 top-3 h-4 w-4 text-nexora-textMuted" />
              <Input
                id="login-email"
                type="email"
                required
                autoComplete="email"
                placeholder={
                  portal === 'ADMIN'
                    ? 'admin@company.com'
                    : 'employee@company.com'
                }
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                className="pl-10"
              />
            </div>
          </div>

          <div>
            <div className="mb-1.5 flex items-center justify-between">
              <label
                htmlFor="login-password"
                className="block text-xs font-medium text-nexora-textSecondary"
              >
                Password
              </label>
              <Link
                href="/forgot-password"
                className="text-xs font-medium text-nexora-brightBlue hover:text-white"
              >
                Forgot password?
              </Link>
            </div>
            <div className="relative">
              <Lock className="pointer-events-none absolute left-3.5 top-3 h-4 w-4 text-nexora-textMuted" />
              <Input
                id="login-password"
                type="password"
                required
                autoComplete="current-password"
                placeholder="••••••••"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                className="pl-10"
              />
            </div>
          </div>

          <Button
            type="submit"
            variant="primary"
            className="w-full"
            disabled={submitting}
          >
            {submitting
              ? 'Signing in...'
              : portal === 'ADMIN'
                ? 'Sign In to Admin Portal'
                : 'Sign In as Employee'}
            <ArrowRight className="h-4 w-4" />
          </Button>
        </form>

        <div className="mt-6 border-t border-blue-400/15 pt-5">
          <p className="mb-2.5 text-[11px] font-medium uppercase tracking-wider text-nexora-textMuted">
            {portal === 'ADMIN'
              ? 'Seeded Admin Portal Accounts'
              : 'Seeded Employee Account'}
          </p>
          {portal === 'ADMIN' ? (
            <div className="grid grid-cols-2 gap-2">
              <button
                type="button"
                onClick={() => {
                  setEmail('admin@nexora.local');
                  setPassword('NexoraAdmin!2026');
                }}
                className="rounded-xl border border-blue-400/20 bg-[#050E26]/90 px-3 py-2 text-xs font-medium text-nexora-textSecondary transition hover:border-blue-400/50 hover:text-white"
              >
                Org Admin
              </button>
              <button
                type="button"
                onClick={() => {
                  setEmail('manager@nexora.local');
                  setPassword('NexoraManager!2026');
                }}
                className="rounded-xl border border-blue-400/20 bg-[#050E26]/90 px-3 py-2 text-xs font-medium text-nexora-textSecondary transition hover:border-blue-400/50 hover:text-white"
              >
                Project Manager
              </button>
            </div>
          ) : (
            <button
              type="button"
              onClick={() => {
                setEmail('elena@nexora.local');
                setPassword('NexoraUser!2026');
              }}
              className="w-full rounded-xl border border-blue-400/20 bg-[#050E26]/90 px-3 py-2 text-xs font-medium text-nexora-textSecondary transition hover:border-blue-400/50 hover:text-white"
            >
              Employee (Elena Rostova)
            </button>
          )}
        </div>

        <p className="mt-6 text-center text-xs text-nexora-textSecondary">
          Creating a new workspace?{' '}
          <Link
            href="/register"
            className="font-semibold text-nexora-brightBlue hover:text-white"
          >
            Register organization
          </Link>
        </p>
      </div>
    </div>
  );
}
