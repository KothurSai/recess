import { useQuery, useQueryClient } from '@tanstack/react-query';
import { api, type AuthUser } from '@/lib/api';
import { disconnectSocket } from '@/lib/socket';

export const meKey = ['me'] as const;

export function useMe() {
  return useQuery({
    queryKey: meKey,
    queryFn: () => api<{ user: AuthUser | null }>('/api/auth/me').then((r) => r.user),
    staleTime: 60_000,
    retry: 1,
  });
}

export function useAuthActions() {
  const qc = useQueryClient();
  const setUser = (u: AuthUser | null) => qc.setQueryData(meKey, u);
  return {
    async guest(displayName: string, avatar?: string) {
      const r = await api<{ user: AuthUser }>('/api/auth/guest', { body: { displayName, avatar, ageConfirmed: true } });
      setUser(r.user);
      return r.user;
    },
    async login(identifier: string, password: string) {
      const r = await api<{ user: AuthUser } | { twoStep: true } | { emailCode: string }>('/api/auth/login', { body: { identifier, password } });
      // The password was right; a code is still needed.
      if ('twoStep' in r) return { need: 'app' as const };
      if ('emailCode' in r) return { need: 'email' as const, to: r.emailCode };
      disconnectSocket(); // re-authenticate the socket with the new cookie
      setUser(r.user);
      return { need: null };
    },
    async emailCode(code: string) {
      const r = await api<{ user: AuthUser }>('/api/auth/email-code', { body: { code } });
      disconnectSocket();
      setUser(r.user);
    },
    async secondStep(code: string) {
      const r = await api<{ user: AuthUser }>('/api/auth/two-step', { body: { code } });
      disconnectSocket();
      setUser(r.user);
      return r.user;
    },
    async register(body: { username: string; email: string; password: string; displayName?: string; avatar?: string }) {
      const r = await api<{ user: AuthUser } | { emailCode: string }>('/api/auth/register', { body: { ...body, ageConfirmed: true } });
      if ('emailCode' in r) return { need: 'email' as const, to: r.emailCode };
      disconnectSocket();
      setUser(r.user);
      return { need: null };
    },
    async logout() {
      await api('/api/auth/logout', { body: {} });
      disconnectSocket();
      qc.clear();
      setUser(null);
    },
    setUser,
  };
}
