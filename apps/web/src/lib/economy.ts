import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import type { ItemSlot, LedgerEntry, WalletInfo } from '@recess/shared';
import { useMe } from '@/stores/auth';
import { api } from './api';

/** The signed-in player's wallet (registered accounts only). */
export function useWallet() {
  const { data: user } = useMe();
  return useQuery({
    queryKey: ['wallet'],
    queryFn: () => api<WalletInfo>('/api/wallet'),
    enabled: !!user && !user.isGuest,
    staleTime: 30_000,
  });
}

export function useLedger(enabled: boolean) {
  return useQuery({
    queryKey: ['wallet', 'history'],
    queryFn: () => api<{ entries: LedgerEntry[] }>('/api/wallet/history').then((r) => r.entries),
    enabled,
  });
}

export function useClaimDaily() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: () => api<{ amount: number; day: number; streak: number; packet: boolean; balance: number }>('/api/wallet/daily', { body: {} }),
    onSuccess: () => qc.invalidateQueries({ queryKey: ['wallet'] }),
  });
}

export function useBuy() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (itemId: string) => api<WalletInfo & { achievement: string | null }>('/api/shop/buy', { body: { itemId } }),
    onSuccess: (w) => qc.setQueryData(['wallet'], w),
  });
}

export function useEquip() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (v: { slot: ItemSlot; itemId: string | null; game?: string }) => api<WalletInfo>('/api/shop/equip', { body: v }),
    onSuccess: (w) => {
      qc.setQueryData(['wallet'], w);
      qc.invalidateQueries({ queryKey: ['me'] });
    },
  });
}

/** Update just the balance in the cached wallet (from a socket push). */
export function setCachedBalance(qc: ReturnType<typeof useQueryClient>, balance: number) {
  qc.setQueryData<WalletInfo>(['wallet'], (w) => (w ? { ...w, balance } : w));
}
