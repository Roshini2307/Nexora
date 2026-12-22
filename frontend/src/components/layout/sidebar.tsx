'use client';

import React from 'react';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import {
  BarChart3,
  Bell,
  Bot,
  CalendarDays,
  CheckSquare,
  FolderKanban,
  LayoutDashboard,
  ListTodo,
  Settings,
  Users,
  X,
} from 'lucide-react';
import { cn } from '@/lib/utils';
import { NexoraLogo } from './nexora-logo';
import { RoleBadge } from '@/components/ui/status-badge';
import type { AuthUser } from '@/types/nexora';

interface NavGroup {
  label: string;
  items: Array<{
    label: string;
    href: string;
    icon: React.ComponentType<{ className?: string }>;
    employeeOnly?: boolean;
    adminSideOnly?: boolean;
  }>;
}

const NAV_GROUPS: NavGroup[] = [
  {
    label: 'Overview',
    items: [
      { label: 'Dashboard', href: '/dashboard', icon: LayoutDashboard },
      {
        label: 'My Tasks',
        href: '/my-tasks',
        icon: CheckSquare,
        employeeOnly: true,
      },
    ],
  },
  {
    label: 'Work Execution',
    items: [
      { label: 'Projects', href: '/projects', icon: FolderKanban },
      { label: 'Independent Tasks', href: '/independent-tasks', icon: ListTodo },
      { label: 'Calendar', href: '/calendar', icon: CalendarDays },
    ],
  },
  {
    label: 'Operations',
    items: [
      { label: 'Team', href: '/team', icon: Users },
      { label: 'Reports', href: '/reports', icon: BarChart3 },
      {
        label: 'AI Monitoring',
        href: '/ai-monitoring',
        icon: Bot,
        adminSideOnly: true,
      },
      { label: 'Notifications', href: '/notifications', icon: Bell },
    ],
  },
  {
    label: 'System',
    items: [{ label: 'Settings', href: '/settings', icon: Settings }],
  },
];

export function Sidebar({
  user,
  unreadCount = 0,
  mobileOpen,
  onCloseMobile,
}: {
  user: AuthUser;
  unreadCount?: number;
  mobileOpen: boolean;
  onCloseMobile: () => void;
}) {
  const pathname = usePathname();
  const isEmployee = user.role === 'EMPLOYEE';

  const navContent = (
    <div className="flex h-full flex-col bg-[#040B1D]/95 border-r border-blue-400/20 backdrop-blur-xl">
      <div className="flex items-center justify-between px-5 py-5 border-b border-blue-400/15">
        <Link href="/dashboard" onClick={onCloseMobile}>
          <NexoraLogo />
        </Link>
        <button
          type="button"
          onClick={onCloseMobile}
          aria-label="Close navigation menu"
          className="lg:hidden rounded-full p-1.5 text-nexora-textSecondary hover:bg-blue-500/15 hover:text-white"
        >
          <X className="h-5 w-5" />
        </button>
      </div>

      <div className="px-4 py-3 border-b border-blue-400/10">
        <div className="rounded-2xl bg-gradient-to-br from-[#0F2A68]/75 to-[#07163B]/90 border border-blue-400/25 px-3.5 py-2.5 flex items-center justify-between gap-2 shadow-[inset_0_1px_0_rgba(147,197,253,0.16)]">
          <div className="min-w-0">
            <p className="truncate text-xs font-semibold text-white">
              {user.workspaceName}
            </p>
            <p className="truncate text-[11px] text-nexora-textSecondary">
              {isEmployee ? 'Employee Workspace' : 'Admin Portal'}
            </p>
          </div>
          <RoleBadge role={user.role} />
        </div>
      </div>

      <nav
        aria-label="Workspace navigation"
        className="flex-1 overflow-y-auto px-3 py-4 space-y-6"
      >
        {NAV_GROUPS.map((group) => {
          const visibleItems = group.items.filter(
            (item) =>
              (!item.employeeOnly || isEmployee) &&
              (!item.adminSideOnly || !isEmployee),
          );
          if (visibleItems.length === 0) return null;

          return (
            <div key={group.label}>
              <p className="px-3 mb-2 text-[11px] font-semibold uppercase tracking-wider text-nexora-textMuted">
                {group.label}
              </p>
              <ul className="space-y-1">
                {visibleItems.map((item) => {
                  const active =
                    pathname === item.href ||
                    pathname.startsWith(`${item.href}/`);
                  const Icon = item.icon;
                  return (
                    <li key={item.href}>
                      <Link
                        href={item.href}
                        onClick={onCloseMobile}
                        className={cn(
                          'group flex items-center justify-between gap-3 rounded-xl px-3 py-2.5 text-sm font-medium transition-all',
                          active
                            ? 'bg-gradient-to-r from-[#1A47A8]/85 to-[#0D2866]/75 text-white border border-blue-400/45 shadow-[0_8px_22px_-8px_rgba(59,130,246,0.65),inset_0_1px_0_rgba(191,219,254,0.22)]'
                            : 'text-nexora-textSecondary border border-transparent hover:bg-blue-500/10 hover:text-white',
                        )}
                      >
                        <span className="flex items-center gap-3 min-w-0">
                          <Icon
                            className={cn(
                              'h-4 w-4 shrink-0 transition-colors',
                              active
                                ? 'text-nexora-brightBlue'
                                : 'text-nexora-textMuted group-hover:text-blue-200',
                            )}
                          />
                          <span className="truncate">{item.label}</span>
                        </span>
                        {item.href === '/notifications' && unreadCount > 0 && (
                          <span className="inline-flex h-5 min-w-[20px] items-center justify-center rounded-full bg-nexora-blue/30 border border-blue-400/45 px-1.5 text-[11px] font-semibold text-white tabular-nums">
                            {unreadCount > 99 ? '99+' : unreadCount}
                          </span>
                        )}
                      </Link>
                    </li>
                  );
                })}
              </ul>
            </div>
          );
        })}
      </nav>

      <div className="p-4 border-t border-blue-400/15">
        <p className="text-[11px] text-nexora-textMuted">
          Nexora Workspace v1.0
        </p>
      </div>
    </div>
  );

  return (
    <>
      <aside className="hidden lg:block w-64 shrink-0">{navContent}</aside>

      {mobileOpen && (
        <div className="fixed inset-0 z-50 flex lg:hidden">
          <div
            className="fixed inset-0 bg-[#01030A]/80 backdrop-blur-sm"
            onClick={onCloseMobile}
            aria-hidden="true"
          />
          <aside className="relative z-10 w-72 max-w-[85vw] h-full">
            {navContent}
          </aside>
        </div>
      )}
    </>
  );
}
