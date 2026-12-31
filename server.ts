import 'dotenv/config';
import express from 'express';
import fs from 'fs';
import path from 'path';
import crypto from 'crypto';
import { fileURLToPath } from 'url';
import { createServer as createViteServer } from 'vite';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const PORT = Number(process.env.PORT) || 3000;
const IS_PROD = process.env.NODE_ENV === 'production';
const DATA_DIR = path.resolve(__dirname, 'data', 'museums');
const STATS_FILE = path.resolve(__dirname, 'data', 'stats.json');
const EXPIRY_MS = 7 * 24 * 60 * 60 * 1000; // 7 days

const SAFE_ID_REGEX = /^[a-zA-Z0-9_-]{8,32}$/;
const SAFE_DATA_IMAGE_REGEX = /^data:image\/(jpeg|png|webp);base64,[A-Za-z0-9+/=]+$/;
const SAFE_DATA_AUDIO_REGEX =
  /^data:audio\/(mpeg|mp3|wav|x-wav|ogg|mp4|x-m4a|m4a|aac|webm);base64,[A-Za-z0-9+/=]+$/;
const SAFE_HEX_COLOR_REGEX = /^#[0-9a-fA-F]{6}$/;

if (!fs.existsSync(DATA_DIR)) {
  fs.mkdirSync(DATA_DIR, { recursive: true });
}

interface StoredPhoto {
  id: string;
  imageUrl: string;
  title: string;
  wish: string;
  dateLabel?: string;
}

interface StoredMuseum {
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

function cleanStr(val: unknown, maxLen: number, fallback = ''): string {
  if (typeof val !== 'string') return fallback;
  return val.trim().slice(0, maxLen);
}

function cleanColor(val: unknown, fallback: string): string {
  if (typeof val !== 'string') return fallback;
  const trimmed = val.trim();
  return SAFE_HEX_COLOR_REGEX.test(trimmed) ? trimmed : fallback;
}

function getMuseumFilePath(id: string): string | null {
  if (!SAFE_ID_REGEX.test(id)) return null;
  const resolved = path.resolve(DATA_DIR, `${id}.json`);
  if (!resolved.startsWith(DATA_DIR + path.sep)) return null;
  return resolved;
}

function purgeExpiredMuseums() {
  try {
    if (!fs.existsSync(DATA_DIR)) return;
    const now = Date.now();
    const files = fs.readdirSync(DATA_DIR);
    for (const file of files) {
      if (!file.endsWith('.json')) continue;
      const fullPath = path.join(DATA_DIR, file);
      try {
        const raw = fs.readFileSync(fullPath, 'utf-8');
        const parsed = JSON.parse(raw) as Partial<StoredMuseum>;
        const exp = typeof parsed.expiresAt === 'string' ? Date.parse(parsed.expiresAt) : 0;
        if (!exp || Number.isNaN(exp) || now > exp) {
          fs.unlinkSync(fullPath);
        }
      } catch {
        // Ignore malformed files during sweep
      }
    }
  } catch {
    // Directory read failure is non-fatal
  }
}

function countActiveMuseums(): number {
  try {
    if (!fs.existsSync(DATA_DIR)) return 0;
    const now = Date.now();
    let count = 0;
    for (const file of fs.readdirSync(DATA_DIR)) {
      if (!file.endsWith('.json')) continue;
      try {
        const raw = fs.readFileSync(path.join(DATA_DIR, file), 'utf-8');
        const parsed = JSON.parse(raw) as Partial<StoredMuseum>;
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

function readTotalCreated(): number {
  const active = countActiveMuseums();
  try {
    if (fs.existsSync(STATS_FILE)) {
      const parsed = JSON.parse(fs.readFileSync(STATS_FILE, 'utf-8')) as { totalCreated?: unknown };
      const val = typeof parsed.totalCreated === 'number' && Number.isFinite(parsed.totalCreated)
        ? Math.max(0, Math.floor(parsed.totalCreated))
        : 0;
      return Math.max(val, active);
    }
  } catch {
    // Fall back to active count if stats file is unreadable
  }
  return active;
}

function writeTotalCreated(total: number): void {
  try {
    const dir = path.dirname(STATS_FILE);
    if (!fs.existsSync(dir)) fs.mkdirSync(dir, { recursive: true });
    fs.writeFileSync(STATS_FILE, JSON.stringify({ totalCreated: total }), 'utf-8');
  } catch {
    // Non-fatal stats write error
  }
}

purgeExpiredMuseums();
const sweepTimer = setInterval(purgeExpiredMuseums, 60 * 60 * 1000);
sweepTimer.unref?.();

async function startServer() {
  const app = express();
  app.disable('x-powered-by');
  app.use(express.json({ limit: '45mb' }));

  app.get('/api/health', (_req, res) => {
    res.json({ ok: true });
  });

  app.get('/api/stats', (_req, res) => {
    res.json({
      totalCreated: readTotalCreated(),
      activeCount: countActiveMuseums(),
    });
  });

  app.post('/api/museums', (req, res) => {
    try {
      const body = req.body as Record<string, unknown> | undefined;
      if (!body || typeof body !== 'object') {
        res.status(400).json({ error: 'Invalid museum payload.' });
        return;
      }

      const rawPhotos = Array.isArray(body.photos) ? body.photos : [];
      if (rawPhotos.length < 1 || rawPhotos.length > 10) {
        res.status(400).json({ error: 'Please provide between 1 and 10 photos.' });
        return;
      }

      const photos: StoredPhoto[] = [];
      for (let i = 0; i < rawPhotos.length; i++) {
        const p = rawPhotos[i] as Record<string, unknown> | undefined;
        if (!p || typeof p !== 'object') {
          res.status(400).json({ error: `Photo ${i + 1} is invalid.` });
          return;
        }
        const imageUrl = typeof p.imageUrl === 'string' ? p.imageUrl.trim() : '';
        if (!SAFE_DATA_IMAGE_REGEX.test(imageUrl) || imageUrl.length > 1_800_000) {
          res.status(400).json({ error: `Photo ${i + 1} must be a valid JPEG, PNG, or WebP image.` });
          return;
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

      const rawAvatars = (body.avatars && typeof body.avatars === 'object'
        ? body.avatars
        : {}) as Record<string, unknown>;

      const rawLetter = (body.letter && typeof body.letter === 'object'
        ? body.letter
        : {}) as Record<string, unknown>;

      const rawMood = body.musicMood;
      const musicMood: 'musicbox' | 'piano' | 'harp' =
        rawMood === 'piano' || rawMood === 'harp' ? rawMood : 'musicbox';

      let customAudioDataUrl: string | undefined;
      let customAudioName: string | undefined;
      if (typeof body.customAudioDataUrl === 'string' && body.customAudioDataUrl.trim()) {
        const audioStr = body.customAudioDataUrl.trim();
        if (!SAFE_DATA_AUDIO_REGEX.test(audioStr) || audioStr.length > 14_500_000) {
          res.status(400).json({
            error: 'Uploaded music must be an MP3, M4A, WAV, OGG, AAC, or WebM file under 10 MB.',
          });
          return;
        }
        customAudioDataUrl = audioStr;
        customAudioName = cleanStr(body.customAudioName, 80, 'Custom Soundtrack');
      }

      const id = crypto.randomBytes(7).toString('base64url'); // ~10 URL-safe chars
      const filePath = getMuseumFilePath(id);
      if (!filePath) {
        res.status(500).json({ error: 'Failed to allocate museum ID.' });
        return;
      }

      const createdMs = Date.now();
      const createdAt = new Date(createdMs).toISOString();
      const expiresAt = new Date(createdMs + EXPIRY_MS).toISOString();

      const museum: StoredMuseum = {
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
      };

      fs.writeFileSync(filePath, JSON.stringify(museum), 'utf-8');
      const totalCreated = readTotalCreated() + 1;
      writeTotalCreated(totalCreated);

      res.status(201).json({
        id: museum.id,
        createdAt: museum.createdAt,
        expiresAt: museum.expiresAt,
        sharePath: `/?museum=${museum.id}`,
        totalCreated,
      });
    } catch {
      res.status(500).json({ error: 'Could not save your museum right now. Please try again.' });
    }
  });

  app.get('/api/museums/:id', (req, res) => {
    const filePath = getMuseumFilePath(req.params.id);
    if (!filePath || !fs.existsSync(filePath)) {
      res.status(404).json({ error: 'not_found', message: 'This museum link could not be found.' });
      return;
    }

    try {
      const raw = fs.readFileSync(filePath, 'utf-8');
      const museum = JSON.parse(raw) as StoredMuseum;
      const expMs = Date.parse(museum.expiresAt);
      if (!expMs || Number.isNaN(expMs) || Date.now() > expMs) {
        try {
          fs.unlinkSync(filePath);
        } catch {
          // Ignore delete failure
        }
        res.status(410).json({
          error: 'expired',
          message: 'This museum link has expired after 7 days.',
          expiresAt: museum.expiresAt,
        });
        return;
      }

      res.json(museum);
    } catch {
      res.status(500).json({ error: 'Failed to load museum.' });
    }
  });

  // Serve static 3D models with long-lived caching so reloads never re-download 10+ MB through the preview proxy
  const modelsDir = path.resolve(__dirname, 'public', 'assets', 'models');
  if (fs.existsSync(modelsDir)) {
    app.use(
      '/assets/models',
      express.static(modelsDir, {
        maxAge: '1d',
        immutable: true,
        etag: true,
        setHeaders: (res, filePath) => {
          if (filePath.endsWith('.glb')) {
            res.setHeader('Content-Type', 'model/gltf-binary');
          }
          res.setHeader('Cache-Control', 'public, max-age=86400, immutable');
        },
      }),
    );
  }

  if (!IS_PROD) {
    const vite = await createViteServer({
      server: { middlewareMode: true, hmr: false, ws: false },
      appType: 'spa',
    });
    app.get('/@vite/client', async (_req, res, next) => {
      try {
        const result = await vite.transformRequest('/@vite/client');
        if (!result) {
          next();
          return;
        }
        const patched = result.code.replace(
          /async connect\(handlers\)\s*\{[\s\S]*?wsTransport\.send\(data\);\s*\}/,
          `async connect() { return; },\n\t\tasync disconnect() {},\n\t\tsend() { return Promise.resolve(); }`,
        );
        res.setHeader('Content-Type', 'application/javascript');
        res.setHeader('Cache-Control', 'public, max-age=300');
        res.send(patched);
      } catch (err) {
        next(err);
      }
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(__dirname, 'dist');
    app.use(express.static(distDir));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distDir, 'index.html'));
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`The Museum of Us listening on http://localhost:${PORT}`);
  });
}

void startServer();
