'use client';

import React, { useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { Bell, LogOut, Menu, Search, User } from 'lucide-react';
import { UserAvatar } from '@/components/ui/feedback';
import { RoleBadge } from '@/components/ui/status-badge';
import { useAuth } from '@/hooks/use-auth';
import type { AuthUser } from '@/types/nexora';

export function Topbar({
  user,
  unreadCount = 0,
  onOpenMobileMenu,
}: {
  user: AuthUser;
  unreadCount?: number;
  onOpenMobileMenu: () => void;
}) {
  const router = useRouter();
  const { logout } = useAuth();
  const [search, setSearch] = useState('');
  const [menuOpen, setMenuOpen] = useState(false);

  const isEmployee = user.role === 'EMPLOYEE';

  function handleSearchSubmit(e: React.FormEvent) {
    e.preventDefault();
    const q = search.trim();
    if (!q) return;
    if (isEmployee) {
      router.push(`/my-tasks?search=${encodeURIComponent(q)}`);
    } else {
      router.push(`/projects?search=${encodeURIComponent(q)}`);
    }
  }

  async function handleSignOut() {
    setMenuOpen(false);
    await logout();
    router.replace('/login');
  }

  return (
    <header className="sticky top-0 z-30 flex h-16 shrink-0 items-center justify-between gap-4 border-b border-blue-400/20 bg-[#030819]/80 px-4 sm:px-6 backdrop-blur-xl">
      <div className="flex items-center gap-3 flex-1 min-w-0">
        <button
          type="button"
          onClick={onOpenMobileMenu}
          aria-label="Open navigation menu"
          className="lg:hidden rounded-full border border-blue-400/25 bg-[#091636] p-2 text-nexora-textSecondary hover:text-white"
        >
          <Menu className="h-5 w-5" />
        </button>

        <form onSubmit={handleSearchSubmit} className="relative hidden sm:block w-full max-w-md">
          <Search className="pointer-events-none absolute left-3.5 top-2.5 h-4 w-4 text-nexora-textMuted" />
          <input
            type="search"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder={
              isEmployee
                ? 'Search my assigned tasks...'
                : 'Search workspace projects...'
            }
            aria-label="Search workspace"
            className="h-9 w-full rounded-full border border-blue-400/25 bg-[#050E26]/90 pl-10 pr-4 text-sm text-white placeholder:text-nexora-textMuted focus:border-nexora-brightBlue focus:outline-none"
          />
        </form>
      </div>

      <div className="flex items-center gap-3">
        <Link
          href="/notifications"
          aria-label={`Notifications (${unreadCount} unread)`}
          className="relative flex h-9 w-9 items-center justify-center rounded-full border border-blue-400/25 bg-[#091636]/90 text-nexora-textSecondary hover:border-blue-300/55 hover:text-white transition"
        >
          <Bell className="h-4 w-4" />
          {unreadCount > 0 && (
            <span className="absolute -right-1 -top-1 flex h-4 min-w-[16px] items-center justify-center rounded-full bg-nexora-blue px-1 text-[10px] font-bold text-white shadow-[0_0_10px_rgba(75,123,245,0.7)]">
              {unreadCount > 9 ? '9+' : unreadCount}
            </span>
          )}
        </Link>

        <div className="relative">
          <button
            type="button"
            onClick={() => setMenuOpen((prev) => !prev)}
            aria-label="Open account menu"
            className="flex items-center gap-2.5 rounded-full border border-blue-400/25 bg-[#091636]/90 px-2.5 py-1.5 hover:border-blue-300/55 transition"
          >
            <UserAvatar name={user.name} avatarUrl={user.avatarUrl} size="sm" />
            <div className="hidden md:block text-left pr-1">
              <p className="text-xs font-semibold text-white leading-tight">
                {user.name}
              </p>
              <p className="text-[11px] text-nexora-textSecondary leading-tight">
                {user.jobTitle ?? user.role}
              </p>
            </div>
          </button>

          {menuOpen && (
            <>
              <div
                className="fixed inset-0 z-30"
                onClick={() => setMenuOpen(false)}
                aria-hidden="true"
              />
              <div className="absolute right-0 z-40 mt-2 w-60 nexora-surface p-2 border border-blue-400/35 shadow-2xl">
                <div className="px-3 py-2 border-b border-blue-400/15 mb-1">
                  <div className="flex items-center justify-between gap-2">
                    <p className="text-sm font-semibold text-white truncate">
                      {user.name}
                    </p>
                    <RoleBadge role={user.role} />
                  </div>
                  <p className="text-xs text-nexora-textMuted truncate mt-0.5">
                    {user.email}
                  </p>
                </div>
                <Link
                  href="/profile"
                  onClick={() => setMenuOpen(false)}
                  className="flex items-center gap-2.5 rounded-xl px-3 py-2 text-xs font-medium text-nexora-textSecondary hover:bg-blue-500/15 hover:text-white transition"
                >
                  <User className="h-3.5 w-3.5" />
                  My Profile
                </Link>
                <button
                  type="button"
                  onClick={handleSignOut}
                  className="mt-1 flex w-full items-center gap-2.5 rounded-xl px-3 py-2 text-xs font-medium text-rose-300 hover:bg-rose-500/15 transition"
                >
                  <LogOut className="h-3.5 w-3.5" />
                  Logout
                </button>
              </div>
            </>
          )}
        </div>
      </div>
    </header>
  );
}
