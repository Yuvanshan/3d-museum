import { DEFAULT_AVATARS, DEFAULT_LETTER, DEFAULT_OPENING_LINES, DEFAULT_PHOTO_PROMPTS, MuseumData } from '../types/museum';

interface ArtTheme {
  bgTop: string;
  bgBottom: string;
  accent: string;
  glow: string;
  motif:
    | 'sunburst'
    | 'coffee'
    | 'polaroids'
    | 'horizon'
    | 'stars'
    | 'rain'
    | 'bouquet'
    | 'lanterns'
    | 'vinyl'
    | 'arch';
}

const ART_THEMES: ArtTheme[] = [
  { bgTop: '#f5d9c8', bgBottom: '#8c3b4a', accent: '#fff4ea', glow: '#f9c29f', motif: 'sunburst' },
  { bgTop: '#efe4d3', bgBottom: '#6a4b3f', accent: '#fff9f2', glow: '#e2c5a6', motif: 'coffee' },
  { bgTop: '#e7c6c2', bgBottom: '#4e2538', accent: '#f8ece4', glow: '#f1a7b3', motif: 'polaroids' },
  { bgTop: '#f3d4a7', bgBottom: '#6b3e52', accent: '#fff6e4', glow: '#f7c981', motif: 'horizon' },
  { bgTop: '#1d2238', bgBottom: '#4b233d', accent: '#fce7ca', glow: '#d8b47c', motif: 'stars' },
  { bgTop: '#b7c7d6', bgBottom: '#3e4d63', accent: '#f1f5f9', glow: '#d8e4ee', motif: 'rain' },
  { bgTop: '#f2dedd', bgBottom: '#6e2239', accent: '#fff5f2', glow: '#e89ba8', motif: 'bouquet' },
  { bgTop: '#24182b', bgBottom: '#5e2438', accent: '#ffe7b3', glow: '#f6bc66', motif: 'lanterns' },
  { bgTop: '#dfd5c8', bgBottom: '#3c2b35', accent: '#f8f2e8', glow: '#c8a66a', motif: 'vinyl' },
  { bgTop: '#f7e5cf', bgBottom: '#5b1e35', accent: '#fff8f0', glow: '#e6be8a', motif: 'arch' },
];

const artCache = new Map<number, string>();

function safeRoundRect(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  radii: number | number[],
) {
  if (typeof ctx.roundRect === 'function') {
    ctx.roundRect(x, y, w, h, radii);
    return;
  }
  const r = Math.min(Array.isArray(radii) ? radii[0] || 0 : radii, w / 2, h / 2);
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}

export function generateSampleArtwork(index: number): string {
  const safeIdx = ((index % ART_THEMES.length) + ART_THEMES.length) % ART_THEMES.length;
  const cached = artCache.get(safeIdx);
  if (cached) return cached;

  const canvas = document.createElement('canvas');
  const w = 600;
  const h = 750;
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d');
  if (!ctx) return '';

  const theme = ART_THEMES[safeIdx];
  const grad = ctx.createLinearGradient(0, 0, 0, h);
  grad.addColorStop(0, theme.bgTop);
  grad.addColorStop(1, theme.bgBottom);
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, w, h);

  // Soft painterly radial light
  const rad = ctx.createRadialGradient(w * 0.5, h * 0.36, 20, w * 0.5, h * 0.36, w * 0.72);
  rad.addColorStop(0, `${theme.glow}99`);
  rad.addColorStop(0.55, `${theme.glow}22`);
  rad.addColorStop(1, 'transparent');
  ctx.fillStyle = rad;
  ctx.fillRect(0, 0, w, h);

  // Subtle linen grain
  for (let i = 0; i < 650; i++) {
    const gx = Math.random() * w;
    const gy = Math.random() * h;
    ctx.fillStyle = i % 2 === 0 ? 'rgba(255,255,255,0.04)' : 'rgba(20,10,15,0.035)';
    ctx.fillRect(gx, gy, 2, 2);
  }

  ctx.save();
  ctx.strokeStyle = theme.accent;
  ctx.fillStyle = theme.accent;

  switch (theme.motif) {
    case 'sunburst': {
      ctx.globalAlpha = 0.85;
      ctx.beginPath();
      ctx.arc(w / 2, h * 0.43, 108, 0, Math.PI * 2);
      ctx.fill();
      ctx.globalAlpha = 0.25;
      ctx.beginPath();
      ctx.arc(w / 2, h * 0.43, 152, 0, Math.PI * 2);
      ctx.lineWidth = 2;
      ctx.stroke();
      // Distant couple silhouette
      ctx.globalAlpha = 0.88;
      ctx.fillStyle = '#3b1525';
      ctx.fillRect(0, h * 0.7, w, h * 0.3);
      drawCoupleSilhouette(ctx, w / 2, h * 0.7, 1.05, '#2b0d19');
      break;
    }
    case 'coffee': {
      // Two ceramic cups from above/angle
      ctx.globalAlpha = 0.92;
      ctx.fillStyle = '#f8f2e9';
      for (const offset of [-90, 90]) {
        ctx.beginPath();
        ctx.ellipse(w / 2 + offset, h * 0.5, 68, 22, 0, 0, Math.PI * 2);
        ctx.fill();
        ctx.beginPath();
        safeRoundRect(ctx, w / 2 + offset - 52, h * 0.36, 104, 118, [10, 10, 44, 44]);
        ctx.fill();
        ctx.fillStyle = '#7e543e';
        ctx.beginPath();
        ctx.ellipse(w / 2 + offset, h * 0.38, 43, 14, 0, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = '#f8f2e9';
      }
      // Steam swirls
      ctx.strokeStyle = 'rgba(255,250,240,0.55)';
      ctx.lineWidth = 3;
      for (const sx of [w / 2 - 90, w / 2 + 90]) {
        ctx.beginPath();
        ctx.moveTo(sx, h * 0.33);
        ctx.bezierCurveTo(sx - 20, h * 0.25, sx + 22, h * 0.19, sx - 6, h * 0.12);
        ctx.stroke();
      }
      break;
    }
    case 'polaroids': {
      const cards = [
        { x: 165, y: 245, r: -0.18, c: '#782640' },
        { x: 350, y: 295, r: 0.14, c: '#40263b' },
        { x: 255, y: 405, r: -0.05, c: '#9e475c' },
      ];
      cards.forEach((card) => {
        ctx.save();
        ctx.translate(card.x, card.y);
        ctx.rotate(card.r);
        ctx.fillStyle = '#faf5ef';
        ctx.fillRect(-95, -108, 190, 224);
        ctx.fillStyle = card.c;
        ctx.fillRect(-81, -94, 162, 162);
        drawTinyHeart(ctx, 0, -14, 22, '#f9d4db');
        ctx.restore();
      });
      break;
    }
    case 'horizon': {
      // Sunset sea bands
      ctx.globalAlpha = 0.85;
      ctx.fillStyle = '#ffe9c6';
      ctx.beginPath();
      ctx.arc(w / 2, h * 0.48, 86, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#472137';
      ctx.fillRect(0, h * 0.48, w, h * 0.52);
      // Shimmering water lines
      ctx.strokeStyle = 'rgba(255,230,180,0.45)';
      ctx.lineWidth = 3;
      for (let i = 0; i < 9; i++) {
        const y = h * 0.52 + i * 24;
        const span = 120 - i * 8;
        ctx.beginPath();
        ctx.moveTo(w / 2 - span, y);
        ctx.lineTo(w / 2 + span, y);
        ctx.stroke();
      }
      // Hills
      ctx.fillStyle = '#2d1222';
      ctx.beginPath();
      ctx.moveTo(0, h * 0.78);
      ctx.quadraticCurveTo(w * 0.28, h * 0.62, w * 0.55, h * 0.79);
      ctx.quadraticCurveTo(w * 0.8, h * 0.66, w, h * 0.8);
      ctx.lineTo(w, h);
      ctx.lineTo(0, h);
      ctx.closePath();
      ctx.fill();
      break;
    }
    case 'stars': {
      // Crescent moon
      ctx.fillStyle = '#f8e6c8';
      ctx.beginPath();
      ctx.arc(w * 0.62, h * 0.28, 62, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#24223a';
      ctx.beginPath();
      ctx.arc(w * 0.67, h * 0.25, 55, 0, Math.PI * 2);
      ctx.fill();
      // Twinkling stars
      ctx.fillStyle = '#fff5dc';
      for (let i = 0; i < 42; i++) {
        const sx = ((i * 137) % (w - 80)) + 40;
        const sy = ((i * 97) % (h * 0.55)) + 30;
        const sr = i % 5 === 0 ? 3.2 : 1.7;
        ctx.globalAlpha = 0.45 + (i % 4) * 0.14;
        ctx.beginPath();
        ctx.arc(sx, sy, sr, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.globalAlpha = 1;
      ctx.fillStyle = '#181020';
      ctx.beginPath();
      ctx.moveTo(0, h * 0.76);
      ctx.quadraticCurveTo(w * 0.5, h * 0.66, w, h * 0.78);
      ctx.lineTo(w, h);
      ctx.lineTo(0, h);
      ctx.closePath();
      ctx.fill();
      drawCoupleSilhouette(ctx, w / 2, h * 0.71, 0.9, '#0f0a16');
      break;
    }
    case 'rain': {
      // Arched window panes
      ctx.strokeStyle = 'rgba(255,255,255,0.55)';
      ctx.lineWidth = 6;
      ctx.beginPath();
      safeRoundRect(ctx, 110, 120, w - 220, h - 240, [180, 180, 10, 10]);
      ctx.stroke();
      ctx.beginPath();
      ctx.moveTo(w / 2, 120);
      ctx.lineTo(w / 2, h - 120);
      ctx.moveTo(110, h * 0.5);
      ctx.lineTo(w - 110, h * 0.5);
      ctx.stroke();
      // Rain streaks
      ctx.strokeStyle = 'rgba(255,255,255,0.38)';
      ctx.lineWidth = 1.6;
      for (let i = 0; i < 48; i++) {
        const rx = 125 + ((i * 61) % 350);
        const ry = 140 + ((i * 89) % 450);
        ctx.beginPath();
        ctx.moveTo(rx, ry);
        ctx.lineTo(rx - 8, ry + 32);
        ctx.stroke();
      }
      break;
    }
    case 'bouquet': {
      // Ribbon stems
      ctx.strokeStyle = '#3b5d47';
      ctx.lineWidth = 5;
      const stems = [-60, -28, 0, 32, 62];
      stems.forEach((sx) => {
        ctx.beginPath();
        ctx.moveTo(w / 2 + sx * 0.2, h * 0.74);
        ctx.quadraticCurveTo(w / 2 + sx * 0.5, h * 0.56, w / 2 + sx, h * 0.38);
        ctx.stroke();
      });
      // Soft rose blooms
      const blooms = [
        { x: -62, y: 0.36, r: 34, c: '#a62639' },
        { x: 64, y: 0.37, r: 33, c: '#9e233b' },
        { x: -24, y: 0.31, r: 38, c: '#c43b50' },
        { x: 28, y: 0.32, r: 36, c: '#b83247' },
        { x: 0, y: 0.42, r: 40, c: '#8f1d32' },
      ];
      blooms.forEach((b) => {
        ctx.fillStyle = b.c;
        ctx.beginPath();
        ctx.arc(w / 2 + b.x, h * b.y, b.r, 0, Math.PI * 2);
        ctx.fill();
        ctx.strokeStyle = 'rgba(255,230,235,0.45)';
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.arc(w / 2 + b.x, h * b.y, b.r * 0.52, 0.3, Math.PI * 1.6);
        ctx.stroke();
      });
      // Kraft paper wrap
      ctx.fillStyle = '#e7d3be';
      ctx.beginPath();
      ctx.moveTo(w / 2 - 90, h * 0.46);
      ctx.lineTo(w / 2 + 90, h * 0.46);
      ctx.lineTo(w / 2 + 24, h * 0.76);
      ctx.lineTo(w / 2 - 24, h * 0.76);
      ctx.closePath();
      ctx.fill();
      break;
    }
    case 'lanterns': {
      const lanterns = [
        { x: 0.25, y: 0.24, s: 0.7 },
        { x: 0.72, y: 0.2, s: 0.85 },
        { x: 0.48, y: 0.36, s: 1.15 },
        { x: 0.28, y: 0.52, s: 0.65 },
        { x: 0.76, y: 0.54, s: 0.72 },
        { x: 0.56, y: 0.62, s: 0.55 },
      ];
      lanterns.forEach((l) => {
        const lx = w * l.x;
        const ly = h * l.y;
        const halo = ctx.createRadialGradient(lx, ly, 4, lx, ly, 78 * l.s);
        halo.addColorStop(0, 'rgba(255, 224, 150, 0.8)');
        halo.addColorStop(1, 'transparent');
        ctx.fillStyle = halo;
        ctx.beginPath();
        ctx.arc(lx, ly, 78 * l.s, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = '#ffcb77';
        ctx.beginPath();
        safeRoundRect(ctx, lx - 20 * l.s, ly - 26 * l.s, 40 * l.s, 52 * l.s, 10 * l.s);
        ctx.fill();
        ctx.fillStyle = '#fff3cf';
        ctx.beginPath();
        ctx.ellipse(lx, ly + 8 * l.s, 10 * l.s, 14 * l.s, 0, 0, Math.PI * 2);
        ctx.fill();
      });
      break;
    }
    case 'vinyl': {
      ctx.fillStyle = '#20181d';
      ctx.beginPath();
      ctx.arc(w / 2, h * 0.46, 175, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = 'rgba(255,255,255,0.1)';
      ctx.lineWidth = 1.5;
      for (let r = 74; r < 168; r += 10) {
        ctx.beginPath();
        ctx.arc(w / 2, h * 0.46, r, 0, Math.PI * 2);
        ctx.stroke();
      }
      ctx.fillStyle = '#b45a68';
      ctx.beginPath();
      ctx.arc(w / 2, h * 0.46, 62, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#f6efe4';
      ctx.beginPath();
      ctx.arc(w / 2, h * 0.46, 10, 0, Math.PI * 2);
      ctx.fill();
      break;
    }
    case 'arch': {
      ctx.strokeStyle = 'rgba(255,244,228,0.85)';
      ctx.lineWidth = 3;
      ctx.beginPath();
      safeRoundRect(ctx, 120, 120, w - 240, h - 220, [200, 200, 0, 0]);
      ctx.stroke();
      drawTinyHeart(ctx, w / 2, h * 0.36, 46, '#c86f7e');
      drawCoupleSilhouette(ctx, w / 2, h * 0.72, 1.0, '#2c0f1b');
      break;
    }
  }

  ctx.restore();

  // Inner museum mat border
  ctx.strokeStyle = 'rgba(255,248,238,0.35)';
  ctx.lineWidth = 2;
  ctx.strokeRect(24, 24, w - 48, h - 48);

  const dataUrl = canvas.toDataURL('image/jpeg', 0.85);
  artCache.set(safeIdx, dataUrl);
  return dataUrl;
}

function drawCoupleSilhouette(
  ctx: CanvasRenderingContext2D,
  cx: number,
  groundY: number,
  scale: number,
  color: string,
) {
  ctx.save();
  ctx.translate(cx, groundY);
  ctx.scale(scale, scale);
  ctx.fillStyle = color;

  // Partner A (left)
  ctx.beginPath();
  ctx.arc(-28, -118, 17, 0, Math.PI * 2);
  ctx.fill();
  ctx.beginPath();
  safeRoundRect(ctx, -45, -96, 34, 98, 12);
  ctx.fill();

  // Partner B (right)
  ctx.beginPath();
  ctx.arc(26, -108, 16, 0, Math.PI * 2);
  ctx.fill();
  ctx.beginPath();
  safeRoundRect(ctx, 10, -88, 32, 90, 12);
  ctx.fill();

  // Joined hands
  ctx.strokeStyle = color;
  ctx.lineWidth = 6;
  ctx.beginPath();
  ctx.moveTo(-14, -68);
  ctx.quadraticCurveTo(0, -56, 12, -66);
  ctx.stroke();

  ctx.restore();
}

function drawTinyHeart(ctx: CanvasRenderingContext2D, x: number, y: number, size: number, color: string) {
  ctx.save();
  ctx.translate(x, y);
  ctx.fillStyle = color;
  ctx.beginPath();
  ctx.moveTo(0, size * 0.65);
  ctx.bezierCurveTo(-size * 1.15, -size * 0.1, -size * 0.65, -size * 0.95, 0, -size * 0.25);
  ctx.bezierCurveTo(size * 0.65, -size * 0.95, size * 1.15, -size * 0.1, 0, size * 0.65);
  ctx.fill();
  ctx.restore();
}

export function createDemoMuseum(): MuseumData {
  const now = new Date();
  const expires = new Date(now.getTime() + 7 * 24 * 60 * 60 * 1000);
  return {
    id: 'demo',
    title: 'The Museum of Us',
    fromName: 'Liam',
    toName: 'Maya',
    subtitle: 'Ten moments I never want to forget',
    anniversaryDate: 'Forever & Always',
    openingLines: [...DEFAULT_OPENING_LINES] as [string, string, string],
    finaleQuestion: 'Do you love me?',
    finaleSuccessTitle: 'I love you more! ♡',
    finaleSuccessSubtitle: 'Every little moment, every lifetime.',
    musicMood: 'musicbox',
    avatars: { ...DEFAULT_AVATARS },
    letter: { ...DEFAULT_LETTER },
    photos: DEFAULT_PHOTO_PROMPTS.map((item, idx) => ({
      id: `demo-photo-${idx + 1}`,
      imageUrl: generateSampleArtwork(idx),
      title: item.title,
      wish: item.wish,
      dateLabel: item.dateLabel,
    })),
    createdAt: now.toISOString(),
    expiresAt: expires.toISOString(),
    isDemo: true,
  };
}
