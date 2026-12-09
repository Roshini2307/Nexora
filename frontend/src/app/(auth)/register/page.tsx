'use client';

import React, { Suspense, useEffect, useState } from 'react';
import Link from 'next/link';
import { useRouter, useSearchParams } from 'next/navigation';
import { ArrowRight, Building2, Lock, Mail, User } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { useAuth } from '@/hooks/use-auth';
import { useToast } from '@/hooks/use-toast';
import { apiFetch } from '@/lib/api';

function RegisterForm() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const inviteToken = searchParams.get('invite');
  const { registerWorkspace, acceptInvite } = useAuth();
  const { toast } = useToast();

  const [inviteInfo, setInviteInfo] = useState<{
    email: string;
    name: string | null;
    role: string;
    workspaceName: string;
  } | null>(null);
  const [inviteError, setInviteError] = useState<string | null>(null);

  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [workspaceName, setWorkspaceName] = useState('');
  const [jobTitle, setJobTitle] = useState('');
  const [password, setPassword] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!inviteToken) return;
    apiFetch<{
      email: string;
      name: string | null;
      role: string;
      workspaceName: string;
    }>(`/auth/invite/${encodeURIComponent(inviteToken)}`)
      .then((info) => {
        setInviteInfo(info);
        setEmail(info.email);
        if (info.name) setName(info.name);
      })
      .catch((err) => {
        setInviteError(
          err instanceof Error ? err.message : 'Invitation is invalid or expired.',
        );
      });
  }, [inviteToken]);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    setSubmitting(true);
    try {
      if (inviteToken) {
        await acceptInvite({
          token: inviteToken,
          name,
          password,
          jobTitle: jobTitle || undefined,
        });
        toast({
          title: 'Invitation accepted',
          description: `Welcome to ${inviteInfo?.workspaceName ?? 'Nexora'}!`,
          variant: 'success',
        });
      } else {
        await registerWorkspace({ name, email, password, workspaceName });
        toast({
          title: 'Workspace created',
          description: `${workspaceName} is ready.`,
          variant: 'success',
        });
      }
      router.replace('/dashboard');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Registration failed.');
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <div className="w-full max-w-md">
      <div className="nexora-surface p-7 sm:p-8 border-blue-400/30">
        <div className="mb-6 text-center">
          <h1 className="text-2xl font-bold tracking-tight text-white">
            {inviteToken ? 'Accept Workspace Invite' : 'Create Your Workspace'}
          </h1>
          <p className="mt-1.5 text-sm text-nexora-textSecondary">
            {inviteInfo
              ? `Join ${inviteInfo.workspaceName} as ${inviteInfo.role}`
              : 'Launch a new Nexora organization in seconds.'}
          </p>
        </div>

        {(error || inviteError) && (
          <div
            role="alert"
            className="mb-4 rounded-xl border border-rose-400/45 bg-rose-500/15 px-3.5 py-2.5 text-xs text-rose-100"
          >
            {inviteError ?? error}
          </div>
        )}

        <form onSubmit={handleSubmit} className="space-y-4">
          <div>
            <label
              htmlFor="reg-name"
              className="mb-1.5 block text-xs font-medium text-nexora-textSecondary"
            >
              Full Name
            </label>
            <div className="relative">
              <User className="pointer-events-none absolute left-3.5 top-3 h-4 w-4 text-nexora-textMuted" />
              <Input
                id="reg-name"
                required
                placeholder="Jordan Hayes"
                value={name}
                onChange={(e) => setName(e.target.value)}
                className="pl-10"
              />
            </div>
          </div>

          {!inviteToken ? (
            <>
              <div>
                <label
                  htmlFor="reg-email"
                  className="mb-1.5 block text-xs font-medium text-nexora-textSecondary"
                >
                  Work Email
                </label>
                <div className="relative">
                  <Mail className="pointer-events-none absolute left-3.5 top-3 h-4 w-4 text-nexora-textMuted" />
                  <Input
                    id="reg-email"
                    type="email"
                    required
                    placeholder="jordan@company.com"
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    className="pl-10"
                  />
                </div>
              </div>
              <div>
                <label
                  htmlFor="reg-ws"
                  className="mb-1.5 block text-xs font-medium text-nexora-textSecondary"
                >
                  Organization / Workspace Name
                </label>
                <div className="relative">
                  <Building2 className="pointer-events-none absolute left-3.5 top-3 h-4 w-4 text-nexora-textMuted" />
                  <Input
                    id="reg-ws"
                    required
                    placeholder="Acme Operations"
                    value={workspaceName}
                    onChange={(e) => setWorkspaceName(e.target.value)}
                    className="pl-10"
                  />
                </div>
              </div>
            </>
          ) : (
            <div>
              <label
                htmlFor="reg-title"
                className="mb-1.5 block text-xs font-medium text-nexora-textSecondary"
              >
                Job Title (optional)
              </label>
              <Input
                id="reg-title"
                placeholder="Software Engineer"
                value={jobTitle}
                onChange={(e) => setJobTitle(e.target.value)}
              />
            </div>
          )}

          <div>
            <label
              htmlFor="reg-password"
              className="mb-1.5 block text-xs font-medium text-nexora-textSecondary"
            >
              Password (minimum 8 characters)
            </label>
            <div className="relative">
              <Lock className="pointer-events-none absolute left-3.5 top-3 h-4 w-4 text-nexora-textMuted" />
              <Input
                id="reg-password"
                type="password"
                required
                minLength={8}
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
            disabled={submitting || Boolean(inviteError)}
          >
            {submitting
              ? 'Creating account...'
              : inviteToken
                ? 'Join Workspace'
                : 'Create Workspace'}
            <ArrowRight className="h-4 w-4" />
          </Button>
        </form>

        <p className="mt-6 text-center text-xs text-nexora-textSecondary">
          Already have an account?{' '}
          <Link
            href="/login"
            className="font-semibold text-nexora-brightBlue hover:text-white"
          >
            Sign in
          </Link>
        </p>
      </div>
    </div>
  );
}

export default function RegisterPage() {
  return (
    <Suspense fallback={<div className="text-sm text-nexora-textSecondary">Loading...</div>}>
      <RegisterForm />
    </Suspense>
  );
}
