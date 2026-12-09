'use client';

import React, { createContext, useCallback, useContext } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { apiFetch } from '@/lib/api';
import type { AuthUser } from '@/types/nexora';

export type LoginPortal = 'ADMIN' | 'EMPLOYEE';

interface AuthContextValue {
  user: AuthUser | null;
  isLoading: boolean;
  refetchUser: () => Promise<void>;
  login: (
    email: string,
    password: string,
    portal?: LoginPortal,
  ) => Promise<AuthUser>;
  registerWorkspace: (payload: {
    name: string;
    email: string;
    password: string;
    workspaceName: string;
  }) => Promise<AuthUser>;
  acceptInvite: (payload: {
    token: string;
    name: string;
    password: string;
    jobTitle?: string;
  }) => Promise<AuthUser>;
  logout: () => Promise<void>;
}

const AuthContext = createContext<AuthContextValue | null>(null);

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const queryClient = useQueryClient();

  const { data, isLoading, refetch } = useQuery({
    queryKey: ['auth', 'me'],
    queryFn: async () => {
      try {
        const res = await apiFetch<{ user: AuthUser }>('/auth/me');
        return res.user;
      } catch {
        return null;
      }
    },
    staleTime: 60_000,
    retry: false,
  });

  const refetchUser = useCallback(async () => {
    await refetch();
  }, [refetch]);

  const login = useCallback(
    async (email: string, password: string, portal?: LoginPortal) => {
      const res = await apiFetch<{ user: AuthUser }>('/auth/login', {
        method: 'POST',
        body: JSON.stringify({ email, password, portal }),
      });
      queryClient.setQueryData(['auth', 'me'], res.user);
      return res.user;
    },
    [queryClient],
  );

  const registerWorkspace = useCallback(
    async (payload: {
      name: string;
      email: string;
      password: string;
      workspaceName: string;
    }) => {
      const res = await apiFetch<{ user: AuthUser }>('/auth/register', {
        method: 'POST',
        body: JSON.stringify(payload),
      });
      queryClient.setQueryData(['auth', 'me'], res.user);
      return res.user;
    },
    [queryClient],
  );

  const acceptInvite = useCallback(
    async (payload: {
      token: string;
      name: string;
      password: string;
      jobTitle?: string;
    }) => {
      const res = await apiFetch<{ user: AuthUser }>('/auth/accept-invite', {
        method: 'POST',
        body: JSON.stringify(payload),
      });
      queryClient.setQueryData(['auth', 'me'], res.user);
      return res.user;
    },
    [queryClient],
  );

  const logout = useCallback(async () => {
    try {
      await apiFetch('/auth/logout', { method: 'POST' });
    } finally {
      queryClient.setQueryData(['auth', 'me'], null);
      queryClient.clear();
    }
  }, [queryClient]);

  return (
    <AuthContext.Provider
      value={{
        user: data ?? null,
        isLoading,
        refetchUser,
        login,
        registerWorkspace,
        acceptInvite,
        logout,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth(): AuthContextValue {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error('useAuth must be used within AuthProvider');
  return ctx;
}
