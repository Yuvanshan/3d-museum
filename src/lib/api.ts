import { CreateMuseumResponse, MuseumCreatePayload, MuseumData } from '../types/museum';

const LOCAL_HISTORY_KEY = 'museum_of_us_created_links_v1';

export interface SavedMuseumLink {
  id: string;
  title: string;
  toName: string;
  fromName: string;
  createdAt: string;
  expiresAt: string;
  shareUrl: string;
}

export class MuseumApiError extends Error {
  public readonly status: number;
  public readonly code: string;
  public readonly expiresAt?: string;

  constructor(message: string, status: number, code = 'error', expiresAt?: string) {
    super(message);
    this.status = status;
    this.code = code;
    this.expiresAt = expiresAt;
  }
}

export async function createMuseumOnServer(payload: MuseumCreatePayload): Promise<CreateMuseumResponse> {
  const res = await fetch('/api/museums', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(payload),
  });

  const data = (await res.json().catch(() => ({}))) as Partial<CreateMuseumResponse> & { error?: string };
  if (res.status === 413) {
    throw new MuseumApiError(
      'This museum upload is too large for serverless hosting (max ~4 MB). Please use fewer photos or a smaller audio track (under 2.5 MB).',
      413,
    );
  }
  if (!res.ok || !data.id || !data.expiresAt || !data.createdAt) {
    throw new MuseumApiError(data.error || 'Could not create museum.', res.status);
  }

  return {
    id: data.id,
    createdAt: data.createdAt,
    expiresAt: data.expiresAt,
    sharePath: data.sharePath || `/?museum=${data.id}`,
    ...(typeof data.totalCreated === 'number' ? { totalCreated: data.totalCreated } : {}),
  };
}

export async function fetchMuseumStats(): Promise<{ totalCreated: number; activeCount: number }> {
  const res = await fetch('/api/stats');
  if (!res.ok) {
    throw new MuseumApiError('Could not load museum stats.', res.status);
  }
  const data = (await res.json()) as { totalCreated?: unknown; activeCount?: unknown };
  const totalCreated =
    typeof data.totalCreated === 'number' && Number.isFinite(data.totalCreated)
      ? Math.max(0, Math.floor(data.totalCreated))
      : 0;
  const activeCount =
    typeof data.activeCount === 'number' && Number.isFinite(data.activeCount)
      ? Math.max(0, Math.floor(data.activeCount))
      : 0;
  return { totalCreated, activeCount };
}

export async function fetchMuseumById(id: string): Promise<MuseumData> {
  const res = await fetch(`/api/museums/${encodeURIComponent(id)}`);
  const data = (await res.json().catch(() => ({}))) as Partial<MuseumData> & {
    error?: string;
    message?: string;
  };

  if (res.status === 410) {
    throw new MuseumApiError(
      data.message || 'This museum expired after 7 days.',
      410,
      'expired',
      data.expiresAt,
    );
  }

  if (res.status === 404) {
    throw new MuseumApiError(
      data.message || 'This museum link could not be found.',
      404,
      'not_found',
    );
  }

  if (!res.ok || !data.id) {
    throw new MuseumApiError(data.message || data.error || 'Could not load this museum.', res.status);
  }

  return data as MuseumData;
}

export function getSavedLinks(): SavedMuseumLink[] {
  try {
    const raw = window.localStorage.getItem(LOCAL_HISTORY_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw) as SavedMuseumLink[];
    if (!Array.isArray(parsed)) return [];
    return parsed.filter((item) => item && typeof item.id === 'string' && typeof item.expiresAt === 'string');
  } catch {
    return [];
  }
}

export function saveCreatedLink(entry: SavedMuseumLink) {
  try {
    const existing = getSavedLinks().filter((item) => item.id !== entry.id);
    const next = [entry, ...existing].slice(0, 12);
    window.localStorage.setItem(LOCAL_HISTORY_KEY, JSON.stringify(next));
  } catch {
    // Ignore storage quota issues
  }
}

export function formatRemainingTime(expiresAtIso: string): { label: string; expired: boolean } {
  const diff = Date.parse(expiresAtIso) - Date.now();
  if (Number.isNaN(diff) || diff <= 0) {
    return { label: 'Expired', expired: true };
  }
  const totalMinutes = Math.floor(diff / 60000);
  const days = Math.floor(totalMinutes / (60 * 24));
  const hours = Math.floor((totalMinutes % (60 * 24)) / 60);
  const minutes = totalMinutes % 60;
  if (days > 0) {
    return { label: `${days}d ${hours}h left`, expired: false };
  }
  if (hours > 0) {
    return { label: `${hours}h ${minutes}m left`, expired: false };
  }
  return { label: `${Math.max(1, minutes)}m left`, expired: false };
}

export function buildShareUrl(id: string): string {
  const url = new URL(window.location.href);
  url.search = '';
  url.hash = '';
  url.searchParams.set('museum', id);
  return url.toString();
}
