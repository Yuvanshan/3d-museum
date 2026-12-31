import crypto from 'node:crypto';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

export interface VercelReq {
  method?: string;
  url?: string;
  query?: Record<string, string | string[] | undefined>;
  body?: unknown;
  headers?: Record<string, string | string[] | undefined>;
  on?: (event: string, listener: (...args: unknown[]) => void) => unknown;
}

export interface VercelRes {
  statusCode?: number;
  setHeader: (name: string, value: string) => void;
  status?: (code: number) => VercelRes;
  json?: (data: unknown) => void;
  end: (chunk?: string | Buffer) => void;
}

export interface StoredPhoto {
  id: string;
  imageUrl: string;
  title: string;
  wish: string;
  dateLabel?: string;
}

export interface StoredMuseum {
  id: string;
  title: string;
  fromName: string;
  toName: string;
  subtitle: string;
  anniversaryDate: string;
  openingLines: [string, string, string];
  finaleQuestion: string;
  finaleSuccessTitle: string;
  finaleSuccessSubtitle: string;
  musicMood: 'musicbox' | 'piano' | 'harp';
  customAudioDataUrl?: string;
  customAudioName?: string;
  avatars: {
    partnerAHair: string;
    partnerAShirt: string;
    partnerAPants: string;
    partnerASkin: string;
    partnerBHair: string;
    partnerBTop: string;
    partnerBPants: string;
    partnerBSkin: string;
  };
  letter: {
    kicker: string;
    heading: string;
    salutation: string;
    body: string;
    closing: string;
    signature: string;
  };
  photos: StoredPhoto[];
  createdAt: string;
  expiresAt: string;
}

export const EXPIRY_SECONDS = 7 * 24 * 60 * 60; // 7 days
export const EXPIRY_MS = EXPIRY_SECONDS * 1000;

export const SAFE_ID_REGEX = /^[a-zA-Z0-9_-]{8,32}$/;
const SAFE_DATA_IMAGE_REGEX = /^data:image\/(jpeg|png|webp);base64,[A-Za-z0-9+/=]+$/;
const SAFE_DATA_AUDIO_REGEX =
  /^data:audio\/(mpeg|mp3|wav|x-wav|ogg|mp4|x-m4a|m4a|aac|webm);base64,[A-Za-z0-9+/=]+$/;
const SAFE_HEX_COLOR_REGEX = /^#[0-9a-fA-F]{6}$/;

const TMP_ROOT = path.join(os.tmpdir(), 'museum-of-us-data');
const TMP_MUSEUMS_DIR = path.join(TMP_ROOT, 'museums');
const TMP_STATS_FILE = path.join(TMP_ROOT, 'stats.json');

const STATS_KEY = 'museum:stats:totalCreated';
const ACTIVE_SET_KEY = 'museum:active:ids';

function getRedisConfig(): { url: string; token: string } | null {
  const url =
    process.env.KV_REST_API_URL ||
    process.env.UPSTASH_REDIS_REST_URL ||
    '';
  const token =
    process.env.KV_REST_API_TOKEN ||
    process.env.UPSTASH_REDIS_REST_TOKEN ||
    '';
  if (url && token) {
    return { url: url.replace(/\/+$/, ''), token };
  }
  return null;
}

export function getStorageMode(): 'redis' | 'tmp' {
  return getRedisConfig() ? 'redis' : 'tmp';
}

async function redisCommand<T = unknown>(command: Array<string | number>): Promise<T> {
  const cfg = getRedisConfig();
  if (!cfg) {
    throw new Error('Redis is not configured');
  }
  const resp = await fetch(cfg.url, {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${cfg.token}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify(command),
  });
  if (!resp.ok) {
    throw new Error(`Redis HTTP ${resp.status}`);
  }
  const data = (await resp.json()) as { result?: T; error?: string };
  if (data.error) {
    throw new Error(data.error);
  }
  return data.result as T;
}

function ensureTmpDirs(): void {
  if (!fs.existsSync(TMP_MUSEUMS_DIR)) {
    fs.mkdirSync(TMP_MUSEUMS_DIR, { recursive: true });
  }
}

function getTmpMuseumPath(id: string): string | null {
  if (!SAFE_ID_REGEX.test(id)) return null;
  const resolved = path.resolve(TMP_MUSEUMS_DIR, `${id}.json`);
  if (!resolved.startsWith(TMP_MUSEUMS_DIR + path.sep)) return null;
  return resolved;
}

export function sendJson(res: VercelRes, statusCode: number, payload: unknown): void {
  res.setHeader('Content-Type', 'application/json; charset=utf-8');
  const statusFn = res.status;
  const jsonFn = res.json;
  if (typeof statusFn === 'function' && typeof jsonFn === 'function') {
    const target = statusFn.call(res, statusCode);
    (target.json ?? jsonFn).call(target, payload);
    return;
  }
  res.statusCode = statusCode;
  res.end(JSON.stringify(payload));
}

export async function readJsonBody(req: VercelReq): Promise<Record<string, unknown> | null> {
  if (req.body && typeof req.body === 'object' && !Buffer.isBuffer(req.body)) {
    return req.body as Record<string, unknown>;
  }
  if (typeof req.body === 'string') {
    try {
      const parsed = JSON.parse(req.body) as unknown;
      return parsed && typeof parsed === 'object' ? (parsed as Record<string, unknown>) : null;
    } catch {
      return null;
    }
  }
  if (typeof req.on !== 'function') {
    return null;
  }
  return new Promise((resolve) => {
    const chunks: Buffer[] = [];
    req.on?.('data', (chunk) => {
      if (Buffer.isBuffer(chunk)) chunks.push(chunk);
      else if (typeof chunk === 'string') chunks.push(Buffer.from(chunk));
    });
    req.on?.('end', () => {
      try {
        const raw = Buffer.concat(chunks).toString('utf-8');
        if (!raw) {
          resolve(null);
          return;
        }
        const parsed = JSON.parse(raw) as unknown;
        resolve(parsed && typeof parsed === 'object' ? (parsed as Record<string, unknown>) : null);
      } catch {
        resolve(null);
      }
    });
    req.on?.('error', () => resolve(null));
  });
}

function cleanStr(val: unknown, maxLen: number, fallback = ''): string {
  if (typeof val !== 'string') return fallback;
  return val.trim().slice(0, maxLen);
}

function cleanColor(val: unknown, fallback: string): string {
  if (typeof val !== 'string') return fallback;
  const trimmed = val.trim();
  return SAFE_HEX_COLOR_REGEX.test(trimmed) ? trimmed : fallback;
}

export function buildValidatedMuseum(
  body: Record<string, unknown>,
): { museum: StoredMuseum } | { error: string; status: number } {
  const rawPhotos = Array.isArray(body.photos) ? body.photos : [];
  if (rawPhotos.length < 1 || rawPhotos.length > 10) {
    return { status: 400, error: 'Please provide between 1 and 10 photos.' };
  }

  const photos: StoredPhoto[] = [];
  for (let i = 0; i < rawPhotos.length; i++) {
    const p = rawPhotos[i] as Record<string, unknown> | undefined;
    if (!p || typeof p !== 'object') {
      return { status: 400, error: `Photo ${i + 1} is invalid.` };
    }
    const imageUrl = typeof p.imageUrl === 'string' ? p.imageUrl.trim() : '';
    if (!SAFE_DATA_IMAGE_REGEX.test(imageUrl) || imageUrl.length > 1_800_000) {
      return {
        status: 400,
        error: `Photo ${i + 1} must be a valid JPEG, PNG, or WebP image.`,
      };
    }
    photos.push({
      id: `photo-${i + 1}`,
      imageUrl,
      title: cleanStr(p.title, 80, `Memory ${i + 1}`),
      wish: cleanStr(p.wish, 260, 'Every moment with you is my favorite.'),
      dateLabel: cleanStr(p.dateLabel, 40, `Chapter ${String(i + 1).padStart(2, '0')}`),
    });
  }

  const rawOpening = Array.isArray(body.openingLines) ? body.openingLines : [];
  const openingLines: [string, string, string] = [
    cleanStr(rawOpening[0], 100, 'I got you something...'),
    cleanStr(rawOpening[1], 100, 'Just for you.'),
    cleanStr(rawOpening[2], 100, 'For you, always. ♡'),
  ];

  const rawAvatars = (
    body.avatars && typeof body.avatars === 'object' ? body.avatars : {}
  ) as Record<string, unknown>;
  const rawLetter = (
    body.letter && typeof body.letter === 'object' ? body.letter : {}
  ) as Record<string, unknown>;

  const rawMood = body.musicMood;
  const musicMood: 'musicbox' | 'piano' | 'harp' =
    rawMood === 'piano' || rawMood === 'harp' ? rawMood : 'musicbox';

  let customAudioDataUrl: string | undefined;
  let customAudioName: string | undefined;
  if (typeof body.customAudioDataUrl === 'string' && body.customAudioDataUrl.trim()) {
    const audioStr = body.customAudioDataUrl.trim();
    if (!SAFE_DATA_AUDIO_REGEX.test(audioStr) || audioStr.length > 14_500_000) {
      return {
        status: 400,
        error: 'Uploaded music must be an MP3, M4A, WAV, OGG, AAC, or WebM file under 10 MB.',
      };
    }
    customAudioDataUrl = audioStr;
    customAudioName = cleanStr(body.customAudioName, 80, 'Custom Soundtrack');
  }

  const id = crypto.randomBytes(7).toString('base64url');
  const createdMs = Date.now();
  const createdAt = new Date(createdMs).toISOString();
  const expiresAt = new Date(createdMs + EXPIRY_MS).toISOString();

  return {
    museum: {
      id,
      title: cleanStr(body.title, 80, 'The Museum of Us'),
      fromName: cleanStr(body.fromName, 50, 'Me'),
      toName: cleanStr(body.toName, 50, 'You'),
      subtitle: cleanStr(body.subtitle, 120, 'Ten moments I never want to forget'),
      anniversaryDate: cleanStr(body.anniversaryDate, 60, 'Forever & Always'),
      openingLines,
      finaleQuestion: cleanStr(body.finaleQuestion, 100, 'Do you love me?'),
      finaleSuccessTitle: cleanStr(body.finaleSuccessTitle, 80, 'I love you more! ♡'),
      finaleSuccessSubtitle: cleanStr(
        body.finaleSuccessSubtitle,
        140,
        'Every little moment, every lifetime.',
      ),
      musicMood,
      ...(customAudioDataUrl ? { customAudioDataUrl, customAudioName } : {}),
      avatars: {
        partnerAHair: cleanColor(rawAvatars.partnerAHair, '#1c181b'),
        partnerAShirt: cleanColor(rawAvatars.partnerAShirt, '#f7f4ef'),
        partnerAPants: cleanColor(rawAvatars.partnerAPants, '#151418'),
        partnerASkin: cleanColor(rawAvatars.partnerASkin, '#f2d3be'),
        partnerBHair: cleanColor(rawAvatars.partnerBHair, '#c97c88'),
        partnerBTop: cleanColor(rawAvatars.partnerBTop, '#f7f4ef'),
        partnerBPants: cleanColor(rawAvatars.partnerBPants, '#52657c'),
        partnerBSkin: cleanColor(rawAvatars.partnerBSkin, '#f4d6c4'),
      },
      letter: {
        kicker: cleanStr(rawLetter.kicker, 80, 'A little piece of forever'),
        heading: cleanStr(rawLetter.heading, 100, 'To my favorite person.'),
        salutation: cleanStr(rawLetter.salutation, 80, 'My love,'),
        body: cleanStr(rawLetter.body, 3200, ''),
        closing: cleanStr(rawLetter.closing, 80, 'Always yours, ♡'),
        signature: cleanStr(rawLetter.signature, 80, 'With all my love'),
      },
      photos,
      createdAt,
      expiresAt,
    },
  };
}

function countTmpActiveMuseums(): number {
  try {
    ensureTmpDirs();
    const now = Date.now();
    let count = 0;
    for (const file of fs.readdirSync(TMP_MUSEUMS_DIR)) {
      if (!file.endsWith('.json')) continue;
      try {
        const parsed = JSON.parse(
          fs.readFileSync(path.join(TMP_MUSEUMS_DIR, file), 'utf-8'),
        ) as Partial<StoredMuseum>;
        const exp = typeof parsed.expiresAt === 'string' ? Date.parse(parsed.expiresAt) : 0;
        if (exp && !Number.isNaN(exp) && now <= exp) count += 1;
      } catch {
        // Ignore malformed files
      }
    }
    return count;
  } catch {
    return 0;
  }
}

export async function getMuseumStats(): Promise<{ totalCreated: number; activeCount: number }> {
  if (getRedisConfig()) {
    try {
      const now = Date.now();
      await redisCommand(['ZREMRANGEBYSCORE', ACTIVE_SET_KEY, '-inf', now]);
      const [rawTotal, rawActive] = await Promise.all([
        redisCommand<string | number | null>(['GET', STATS_KEY]),
        redisCommand<number>(['ZCARD', ACTIVE_SET_KEY]),
      ]);
      const activeCount = Math.max(0, Number(rawActive) || 0);
      const totalCreated = Math.max(activeCount, Number(rawTotal) || 0);
      return { totalCreated, activeCount };
    } catch {
      return { totalCreated: 0, activeCount: 0 };
    }
  }

  const activeCount = countTmpActiveMuseums();
  try {
    if (fs.existsSync(TMP_STATS_FILE)) {
      const parsed = JSON.parse(fs.readFileSync(TMP_STATS_FILE, 'utf-8')) as {
        totalCreated?: unknown;
      };
      const val =
        typeof parsed.totalCreated === 'number' && Number.isFinite(parsed.totalCreated)
          ? Math.max(0, Math.floor(parsed.totalCreated))
          : 0;
      return { totalCreated: Math.max(val, activeCount), activeCount };
    }
  } catch {
    // Non-fatal fallback
  }
  return { totalCreated: activeCount, activeCount };
}

export async function saveMuseum(museum: StoredMuseum): Promise<{ totalCreated: number }> {
  if (getRedisConfig()) {
    const expMs = Date.parse(museum.expiresAt);
    await redisCommand(['SET', `museum:${museum.id}`, JSON.stringify(museum), 'EX', EXPIRY_SECONDS]);
    await redisCommand(['ZADD', ACTIVE_SET_KEY, expMs, museum.id]);
    const totalCreated = Number(await redisCommand<number>(['INCR', STATS_KEY])) || 1;
    return { totalCreated };
  }

  ensureTmpDirs();
  const filePath = getTmpMuseumPath(museum.id);
  if (!filePath) {
    throw new Error('Failed to allocate museum ID.');
  }
  fs.writeFileSync(filePath, JSON.stringify(museum), 'utf-8');
  const stats = await getMuseumStats();
  const totalCreated = Math.max(stats.totalCreated, stats.activeCount);
  try {
    fs.writeFileSync(TMP_STATS_FILE, JSON.stringify({ totalCreated }), 'utf-8');
  } catch {
    // Non-fatal stats write error
  }
  return { totalCreated };
}

export async function loadMuseumById(
  id: string,
): Promise<
  | { status: 'ok'; museum: StoredMuseum }
  | { status: 'expired'; expiresAt?: string }
  | { status: 'not_found' }
> {
  if (!SAFE_ID_REGEX.test(id)) {
    return { status: 'not_found' };
  }

  if (getRedisConfig()) {
    const raw = await redisCommand<string | null>(['GET', `museum:${id}`]);
    if (!raw) return { status: 'not_found' };
    try {
      const museum = JSON.parse(raw) as StoredMuseum;
      const expMs = Date.parse(museum.expiresAt);
      if (!expMs || Number.isNaN(expMs) || Date.now() > expMs) {
        await redisCommand(['DEL', `museum:${id}`]).catch(() => undefined);
        return { status: 'expired', expiresAt: museum.expiresAt };
      }
      return { status: 'ok', museum };
    } catch {
      return { status: 'not_found' };
    }
  }

  const filePath = getTmpMuseumPath(id);
  if (!filePath || !fs.existsSync(filePath)) {
    return { status: 'not_found' };
  }
  try {
    const museum = JSON.parse(fs.readFileSync(filePath, 'utf-8')) as StoredMuseum;
    const expMs = Date.parse(museum.expiresAt);
    if (!expMs || Number.isNaN(expMs) || Date.now() > expMs) {
      try {
        fs.unlinkSync(filePath);
      } catch {
        // Ignore cleanup failure
      }
      return { status: 'expired', expiresAt: museum.expiresAt };
    }
    return { status: 'ok', museum };
  } catch {
    return { status: 'not_found' };
  }
}
