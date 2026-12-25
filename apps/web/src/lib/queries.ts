import { useQuery } from '@tanstack/react-query';
import { listGameMeta, ROADMAP_GAMES, type Cosmetics, type GameMeta, type RoadmapGame } from '@recess/shared';
import { api, type FriendEntry, type MatchSummary } from './api';

export interface GameInfo extends GameMeta {
  available: true;
  plays30d: number;
  waiting: number;
  defaultConfig: unknown;
}

/** Game catalog with live popularity; falls back to the bundled registry when offline. */
export function useGames() {
  return useQuery({
    queryKey: ['games'],
    queryFn: () => api<{ games: GameInfo[]; roadmap: RoadmapGame[] }>('/api/games'),
    placeholderData: {
      games: listGameMeta().map((m) => ({ ...m, available: true as const, plays30d: 0, waiting: 0, defaultConfig: {} })),
      roadmap: ROADMAP_GAMES,
    },
    staleTime: 60_000,
  });
}

export interface Dashboard {
  progress: { xp: number; level: number; into: number; needed: number; winStreak: number; gamesPlayed: number; wins: number };
  challenges: { id: string; title: string; target: number; progress: number; completed: boolean; xp: number; gameId?: string }[];
  challengesResetInMs: number;
  recent: { gameId: string; last: string; n: number }[];
  activeRoom: { code: string; gameId: string; status: string } | null;
  featured: string;
}

export const useDashboard = () => useQuery({ queryKey: ['dashboard'], queryFn: () => api<Dashboard>('/api/me/dashboard') });

export const useFriends = (enabled = true) =>
  useQuery({ queryKey: ['friends'], queryFn: () => api<{ friends: FriendEntry[] }>('/api/friends').then((r) => r.friends), enabled });

export interface ProfileData {
  user: { id: string; username: string; displayName: string; avatar: string; level: number; isGuest: boolean };
  cosmetics?: Cosmetics;
  isMe: boolean;
  isFriend: boolean;
  online: boolean;
  joinedAt: string;
  bio: string;
  progress: { xp: number; level: number; into: number; needed: number };
  totals: { played: number; wins: number; losses: number; draws: number; winRate: number; winStreak: number; bestWinStreak: number; daysPlayed: number };
  games: { gameId: string; played: number; wins: number; losses: number; draws: number; bestScore: number; bestWinStreak: number; winRate: number; botPlayed: number; botWins: number; mastery: number }[];
  favorites: string[];
  achievements: { id: string; name: string; description: string; icon: string; xp: number; unlockedAt: string | null }[];
  matches: MatchSummary[];
}

export const useProfile = (username: string) =>
  useQuery({ queryKey: ['profile', username.toLowerCase()], queryFn: () => api<ProfileData>(`/api/users/${encodeURIComponent(username)}`) });

export const timeAgo = (iso: string) => {
  const s = Math.round((Date.now() - new Date(iso).getTime()) / 1000);
  if (s < 60) return 'just now';
  if (s < 3600) return `${Math.floor(s / 60)} min ago`;
  if (s < 86400) return `${Math.floor(s / 3600)} h ago`;
  const d = Math.floor(s / 86400);
  return d === 1 ? 'yesterday' : d < 30 ? `${d} days ago` : new Date(iso).toLocaleDateString();
};

export interface Lobby { code: string; gameId: string; players: number; maxPlayers: number; stake: number; host: string | null; hostOnline: boolean }
/** Public tables people can sit down at right now. */
export function useLobbies(enabled = true) {
  const { data } = useQuery({ queryKey: ['lobbies'], queryFn: () => api<{ rooms: Lobby[] }>('/api/rooms/public'), refetchInterval: 10_000, enabled });
  const rooms = (data?.rooms ?? []).filter((r) => r.hostOnline);
  return { rooms, /** People sitting at tables that aren't playing for coins. */ count: (gameId: string) => rooms.filter((r) => r.gameId === gameId && !r.stake).reduce((a, r) => a + r.players, 0) };
}
