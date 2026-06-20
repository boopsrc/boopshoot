const API_BASE = import.meta.env.VITE_API_URL || '';

export interface UserProfile {
  id: string;
  username: string;
  displayName: string;
  neonColor: string;
  totalKills: number;
  totalDeaths: number;
}

export interface AuthResponse {
  token: string;
  user: UserProfile;
}

export interface PublicRoom {
  id: string;
  code: string;
  name: string;
  hostName: string;
  status: string;
  playerCount: number;
  maxPlayers: number;
}

export interface RoomMember {
  userId: string;
  displayName: string;
  neonColor: string;
  isReady: boolean;
  kills: number;
  deaths: number;
}

export interface RoomDetail {
  id: string;
  code: string;
  name: string;
  hostId: string;
  status: string;
  isPublic: boolean;
  maxPlayers: number;
  startedAt?: string;
  endsAt?: string;
  winnerId?: string;
  members: RoomMember[];
}

function getToken(): string | null {
  return localStorage.getItem('boop_token');
}

async function request<T>(path: string, options: RequestInit = {}): Promise<T> {
  const headers: Record<string, string> = {
    'Content-Type': 'application/json',
    ...(options.headers as Record<string, string>),
  };
  const token = getToken();
  if (token) headers.Authorization = `Bearer ${token}`;

  const res = await fetch(`${API_BASE}${path}`, { ...options, headers });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(data.error || `HTTP ${res.status}`);
  return data as T;
}

export const api = {
  register: (username: string, password: string, displayName: string) =>
    request<AuthResponse>('/api/auth/register', {
      method: 'POST',
      body: JSON.stringify({ username, password, displayName }),
    }),

  login: (username: string, password: string) =>
    request<AuthResponse>('/api/auth/login', {
      method: 'POST',
      body: JSON.stringify({ username, password }),
    }),

  me: () => request<UserProfile>('/api/auth/me'),

  listRooms: () => request<{ rooms: PublicRoom[] }>('/api/rooms'),

  createRoom: (name: string, isPublic: boolean, maxPlayers: number) =>
    request<RoomDetail>('/api/rooms', {
      method: 'POST',
      body: JSON.stringify({ name, isPublic, maxPlayers }),
    }),

  joinRoom: (code: string) =>
    request<RoomDetail>('/api/rooms/join', {
      method: 'POST',
      body: JSON.stringify({ code }),
    }),

  getRoom: (id: string) => request<RoomDetail>(`/api/rooms/${id}`),

  leaveRoom: (id: string) =>
    request<{ status: string }>(`/api/rooms/${id}/leave`, { method: 'POST' }),

  toggleReady: (id: string) =>
    request<{ isReady: boolean }>(`/api/rooms/${id}/ready`, { method: 'PATCH' }),

  startRoom: (id: string) =>
    request<RoomDetail>(`/api/rooms/${id}/start`, { method: 'POST' }),

  recordKill: (id: string, victimId: string) =>
    request<{ status: string }>(`/api/rooms/${id}/kill`, {
      method: 'POST',
      body: JSON.stringify({ victimId }),
    }),
};

export function saveAuth(token: string, user: UserProfile) {
  localStorage.setItem('boop_token', token);
  localStorage.setItem('boop_user', JSON.stringify(user));
}

export function loadUser(): UserProfile | null {
  const raw = localStorage.getItem('boop_user');
  return raw ? JSON.parse(raw) : null;
}

export function clearAuth() {
  localStorage.removeItem('boop_token');
  localStorage.removeItem('boop_user');
}

export function wsUrl(path: string): string {
  const base = API_BASE || `${window.location.protocol}//${window.location.host}`;
  const url = new URL(path, base.replace(/^http/, 'ws'));
  const token = getToken();
  if (token) url.searchParams.set('token', token);
  return url.toString();
}
