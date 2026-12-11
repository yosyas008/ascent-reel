import type { AnidleState, ClassicState, HealthState, KrillionState, SearchHit } from '../shared/api';

async function request<T>(url: string, init?: RequestInit): Promise<T> {
  const response = await fetch(url, {
    ...init,
    headers: { 'content-type': 'application/json', ...(init?.headers || {}) },
  });
  const body = (await response.json().catch(() => ({}))) as T & { error?: string };
  if (!response.ok) throw new Error(body.error || `Request failed (${response.status})`);
  return body;
}

export const api = {
  health: () => request<HealthState>('/api/health'),
  search: (q: string, kind: 'anime' | 'anidle' | 'character') =>
    request<{ hits: SearchHit[] }>(`/api/search?q=${encodeURIComponent(q)}&kind=${kind}&limit=5`).then((body) => body.hits),
  startAnidle: (mode: string) => request<AnidleState>('/api/anidle/start', { method: 'POST', body: JSON.stringify({ mode }) }),
  guessAnidle: (sessionId: string, animeId: number) =>
    request<AnidleState>('/api/anidle/guess', { method: 'POST', body: JSON.stringify({ sessionId, animeId }) }),
  giveUpAnidle: (sessionId: string) =>
    request<AnidleState>('/api/anidle/giveup', { method: 'POST', body: JSON.stringify({ sessionId }) }),
  startClassic: (mode: string, variant: string) =>
    request<ClassicState>('/api/classic/start', { method: 'POST', body: JSON.stringify({ mode, variant }) }),
  guessClassic: (sessionId: string, pick: { animeId?: number; characterId?: number; skip?: boolean; giveUp?: boolean }) =>
    request<ClassicState>('/api/classic/guess', { method: 'POST', body: JSON.stringify({ sessionId, ...pick }) }),
  skipClassic: (sessionId: string) =>
    request<ClassicState>('/api/classic/guess', { method: 'POST', body: JSON.stringify({ sessionId, skip: true }) }),
  giveUpClassic: (sessionId: string) =>
    request<ClassicState>('/api/classic/guess', { method: 'POST', body: JSON.stringify({ sessionId, giveUp: true }) }),
  startKrillion: (body: { mode: string; category?: string; untimed?: boolean }) =>
    request<KrillionState>('/api/krillion/start', { method: 'POST', body: JSON.stringify(body) }),
  submitKrillion: (sessionId: string, text: string) =>
    request<KrillionState>('/api/krillion/submit', { method: 'POST', body: JSON.stringify({ sessionId, text }) }),
  lockKrillion: (sessionId: string) =>
    request<KrillionState>('/api/krillion/lock', { method: 'POST', body: JSON.stringify({ sessionId }) }),
};

export async function copyText(text: string): Promise<void> {
  try {
    await navigator.clipboard.writeText(text);
  } catch {
    const area = document.createElement('textarea');
    area.value = text;
    document.body.appendChild(area);
    area.select();
    document.execCommand('copy');
    area.remove();
  }
}
