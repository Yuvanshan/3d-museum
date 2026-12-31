import * as THREE from 'three';

function createConfiguredTexture(
  canvas: HTMLCanvasElement,
  maxAnisotropy: number,
  repeatX = 1,
  repeatY = 1,
  isColor = true,
): THREE.CanvasTexture {
  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(repeatX, repeatY);
  tex.anisotropy = Math.min(16, Math.max(1, maxAnisotropy));
  tex.colorSpace = isColor ? THREE.SRGBColorSpace : THREE.NoColorSpace;
  tex.needsUpdate = true;
  return tex;
}

// Deterministic pseudo-random helper for repeatable realistic grain
function hash2(x: number, y: number): number {
  const s = Math.sin(x * 127.1 + y * 311.7) * 43758.5453123;
  return s - Math.floor(s);
}

function drawVeinPath(
  ctx: CanvasRenderingContext2D,
  startX: number,
  startY: number,
  w: number,
  h: number,
  seed: number,
  width: number,
  color: string,
) {
  ctx.save();
  ctx.strokeStyle = color;
  ctx.lineWidth = width;
  ctx.lineCap = 'round';
  ctx.beginPath();
  let x = startX;
  let y = startY;
  ctx.moveTo(x, y);
  const steps = 18;
  for (let i = 1; i <= steps; i++) {
    const t = i / steps;
    x += (Math.sin(seed * 3.1 + t * 9.5) * 38 + Math.cos(seed * 1.7 + t * 21.0) * 14);
    y = startY + t * h;
    ctx.lineTo(x, y);
  }
  ctx.stroke();
  ctx.restore();
}

export interface PBRTextureSet {
  map: THREE.CanvasTexture;
  roughnessMap: THREE.CanvasTexture;
  bumpMap: THREE.CanvasTexture;
}

/**
 * Dark polished Nero Marquina obsidian marble floor with subtle charcoal clouds,
 * antique-gold hairline veins, and crisp specular slab joints.
 */
export function createMarbleFloorPBR(maxAnisotropy: number): PBRTextureSet {
  const size = 1024;
  const albedoCanvas = document.createElement('canvas');
  albedoCanvas.width = size;
  albedoCanvas.height = size;
  const aCtx = albedoCanvas.getContext('2d')!;

  const roughCanvas = document.createElement('canvas');
  roughCanvas.width = size;
  roughCanvas.height = size;
  const rCtx = roughCanvas.getContext('2d')!;

  const bumpCanvas = document.createElement('canvas');
  bumpCanvas.width = size;
  bumpCanvas.height = size;
  const bCtx = bumpCanvas.getContext('2d')!;

  // Base deep Nero Marquina obsidian charcoal marble
  const grad = aCtx.createLinearGradient(0, 0, size, size);
  grad.addColorStop(0, '#121116');
  grad.addColorStop(0.32, '#18171e');
  grad.addColorStop(0.68, '#101014');
  grad.addColorStop(1, '#16151b');
  aCtx.fillStyle = grad;
  aCtx.fillRect(0, 0, size, size);

  // Mirror-glossy dark stone roughness base (~0.14 linear)
  rCtx.fillStyle = '#242424';
  rCtx.fillRect(0, 0, size, size);

  // Smooth flat marble height base
  bCtx.fillStyle = '#e0e0e0';
  bCtx.fillRect(0, 0, size, size);

  // Subtle smoky slate stone clouds for depth
  for (let i = 0; i < 42; i++) {
    const cx = hash2(i, 1.3) * size;
    const cy = hash2(i, 7.1) * size;
    const rad = 80 + hash2(i, 3.7) * 180;
    const pGrad = aCtx.createRadialGradient(cx, cy, 4, cx, cy, rad);
    pGrad.addColorStop(0, i % 2 === 0 ? 'rgba(54, 52, 64, 0.24)' : 'rgba(6, 6, 9, 0.34)');
    pGrad.addColorStop(1, 'transparent');
    aCtx.fillStyle = pGrad;
    aCtx.fillRect(0, 0, size, size);

    const rpGrad = rCtx.createRadialGradient(cx, cy, 4, cx, cy, rad);
    rpGrad.addColorStop(0, i % 2 === 0 ? 'rgba(72,72,72,0.34)' : 'rgba(18,18,18,0.28)');
    rpGrad.addColorStop(1, 'transparent');
    rCtx.fillStyle = rpGrad;
    rCtx.fillRect(0, 0, size, size);
  }

  // Dramatic crisp champagne-silver & fine antique gold veins across obsidian
  for (let i = 0; i < 16; i++) {
    const sx = (i * 107) % size;
    const col = i % 3 === 0 ? 'rgba(202, 168, 102, 0.32)' : 'rgba(130, 128, 138, 0.16)';
    const vw = i % 3 === 0 ? 1.5 : 2.1 + (i % 3) * 0.9;
    drawVeinPath(aCtx, sx, 0, size, size, i * 1.9, vw, col);
    drawVeinPath(rCtx, sx, 0, size, size, i * 1.9, vw * 1.5, 'rgba(110,110,110,0.3)');
    drawVeinPath(bCtx, sx, 0, size, size, i * 1.9, vw * 1.1, 'rgba(185,185,185,0.4)');
  }

  // Fine micro-veining branches
  for (let i = 0; i < 20; i++) {
    const sx = hash2(i, 9.2) * size;
    drawVeinPath(aCtx, sx, 0, size, size, i * 4.3 + 11, 0.85, 'rgba(165, 146, 114, 0.11)');
  }

  // Subtle crystalline mineral micro-speckle
  for (let i = 0; i < 1600; i++) {
    const x = hash2(i, 2.5) * size;
    const y = hash2(i, 5.9) * size;
    aCtx.fillStyle = i % 2 === 0 ? 'rgba(255,246,225,0.035)' : 'rgba(0,0,0,0.16)';
    aCtx.fillRect(x, y, 2, 2);
  }

  // Subtle large dark gallery slab seams (2x2 slabs per tile repeat)
  const drawJoint = (ctx: CanvasRenderingContext2D, color: string, width: number) => {
    ctx.strokeStyle = color;
    ctx.lineWidth = width;
    ctx.strokeRect(width / 2, width / 2, size - width, size - width);
    ctx.beginPath();
    ctx.moveTo(size / 2, 0);
    ctx.lineTo(size / 2, size);
    ctx.moveTo(0, size / 2);
    ctx.lineTo(size, size / 2);
    ctx.stroke();
  };
  drawJoint(aCtx, 'rgba(6, 5, 8, 0.72)', 5);
  drawJoint(rCtx, 'rgba(215, 215, 215, 0.95)', 6);
  drawJoint(bCtx, 'rgba(30, 30, 30, 0.9)', 6);

  // Subtle polished antique-gold diamond inlay at slab intersection
  const drawInlay = (cx: number, cy: number) => {
    aCtx.save();
    aCtx.translate(cx, cy);
    aCtx.rotate(Math.PI / 4);
    aCtx.fillStyle = '#a88442';
    aCtx.fillRect(-9, -9, 18, 18);
    aCtx.restore();

    rCtx.save();
    rCtx.translate(cx, cy);
    rCtx.rotate(Math.PI / 4);
    rCtx.fillStyle = '#404040';
    rCtx.fillRect(-9, -9, 18, 18);
    rCtx.restore();
  };
  drawInlay(size / 2, size / 2);

  return {
    map: createConfiguredTexture(albedoCanvas, maxAnisotropy, 5, 15, true),
    roughnessMap: createConfiguredTexture(roughCanvas, maxAnisotropy, 5, 15, false),
    bumpMap: createConfiguredTexture(bumpCanvas, maxAnisotropy, 5, 15, false),
  };
}

/**
 * Deep matte obsidian-charcoal Venetian museum plaster so artwork & couple pop cleanly.
 */
export function createBurgundyWallPBR(maxAnisotropy: number): PBRTextureSet {
  const size = 512;
  const albedo = document.createElement('canvas');
  albedo.width = size;
  albedo.height = size;
  const aCtx = albedo.getContext('2d')!;

  const bump = document.createElement('canvas');
  bump.width = size;
  bump.height = size;
  const bCtx = bump.getContext('2d')!;

  const rough = document.createElement('canvas');
  rough.width = size;
  rough.height = size;
  const rCtx = rough.getContext('2d')!;

  const grad = aCtx.createLinearGradient(0, 0, 0, size);
  grad.addColorStop(0, '#141319');
  grad.addColorStop(0.28, '#1a1820');
  grad.addColorStop(0.68, '#16141b');
  grad.addColorStop(1, '#100f14');
  aCtx.fillStyle = grad;
  aCtx.fillRect(0, 0, size, size);

  bCtx.fillStyle = '#808080';
  bCtx.fillRect(0, 0, size, size);

  rCtx.fillStyle = '#e4e4e4';
  rCtx.fillRect(0, 0, size, size);

  // Soft matte Venetian plaster trowel clouds
  for (let i = 0; i < 65; i++) {
    const cx = hash2(i, 4.1) * size;
    const cy = hash2(i, 8.7) * size;
    const rx = 45 + hash2(i, 2.2) * 90;
    const g = aCtx.createRadialGradient(cx, cy, 4, cx, cy, rx);
    g.addColorStop(0, i % 2 === 0 ? 'rgba(46, 38, 52, 0.22)' : 'rgba(8, 7, 11, 0.28)');
    g.addColorStop(1, 'transparent');
    aCtx.fillStyle = g;
    aCtx.fillRect(0, 0, size, size);

    const bg = bCtx.createRadialGradient(cx, cy, 4, cx, cy, rx);
    bg.addColorStop(0, i % 2 === 0 ? 'rgba(165,165,165,0.28)' : 'rgba(95,95,95,0.28)');
    bg.addColorStop(1, 'transparent');
    bCtx.fillStyle = bg;
    bCtx.fillRect(0, 0, size, size);
  }

  // Subtle mineral plaster micro-relief
  for (let i = 0; i < 2400; i++) {
    const x = hash2(i, 1.1) * size;
    const y = hash2(i, 6.4) * size;
    const sz = 1 + (i % 2);
    aCtx.fillStyle = i % 2 === 0 ? 'rgba(255,245,235,0.014)' : 'rgba(0,0,0,0.08)';
    aCtx.fillRect(x, y, sz, sz);
    bCtx.fillStyle = i % 2 === 0 ? 'rgba(200,200,200,0.09)' : 'rgba(60,60,60,0.09)';
    bCtx.fillRect(x, y, sz, sz);
  }

  return {
    map: createConfiguredTexture(albedo, maxAnisotropy, 3, 1, true),
    bumpMap: createConfiguredTexture(bump, maxAnisotropy, 3, 1, false),
    roughnessMap: createConfiguredTexture(rough, maxAnisotropy, 3, 1, false),
  };
}

/**
 * Brushed antique brass bump map for picture frames, pilasters & chandeliers.
 */
export function createBrushedMetalBump(maxAnisotropy: number): THREE.CanvasTexture {
  const size = 256;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;
  ctx.fillStyle = '#808080';
  ctx.fillRect(0, 0, size, size);

  for (let y = 0; y < size; y++) {
    const v = 108 + Math.floor(hash2(y, 3.3) * 40);
    ctx.fillStyle = `rgb(${v},${v},${v})`;
    ctx.fillRect(0, y, size, 1);
  }
  return createConfiguredTexture(canvas, maxAnisotropy, 2, 2, false);
}

/**
 * Woven rose-velvet finale runner carpet with antique gold border and resting petals.
 */
export function createCarpetPBR(maxAnisotropy: number): PBRTextureSet {
  const w = 512;
  const h = 1024;
  const albedo = document.createElement('canvas');
  albedo.width = w;
  albedo.height = h;
  const aCtx = albedo.getContext('2d')!;

  const bump = document.createElement('canvas');
  bump.width = w;
  bump.height = h;
  const bCtx = bump.getContext('2d')!;

  const rough = document.createElement('canvas');
  rough.width = w;
  rough.height = h;
  const rCtx = rough.getContext('2d')!;

  const grad = aCtx.createLinearGradient(0, 0, w, 0);
  grad.addColorStop(0, '#1d0d16');
  grad.addColorStop(0.08, '#301422');
  grad.addColorStop(0.5, '#3d192b');
  grad.addColorStop(0.92, '#301422');
  grad.addColorStop(1, '#1d0d16');
  aCtx.fillStyle = grad;
  aCtx.fillRect(0, 0, w, h);

  bCtx.fillStyle = '#808080';
  bCtx.fillRect(0, 0, w, h);

  rCtx.fillStyle = '#e5e5e5';
  rCtx.fillRect(0, 0, w, h);

  // Plush woven micro-texture
  for (let y = 0; y < h; y += 3) {
    aCtx.fillStyle = y % 6 === 0 ? 'rgba(255,220,232,0.045)' : 'rgba(90,15,42,0.045)';
    aCtx.fillRect(0, y, w, 1);
    bCtx.fillStyle = y % 6 === 0 ? 'rgba(200,200,200,0.22)' : 'rgba(70,70,70,0.22)';
    bCtx.fillRect(0, y, w, 1);
  }

  // Subtle baroque diamond motif woven in center
  aCtx.strokeStyle = 'rgba(255, 224, 232, 0.08)';
  aCtx.lineWidth = 2;
  for (let y = -128; y < h + 128; y += 128) {
    aCtx.beginPath();
    aCtx.moveTo(w / 2, y);
    aCtx.lineTo(w / 2 + 110, y + 64);
    aCtx.lineTo(w / 2, y + 128);
    aCtx.lineTo(w / 2 - 110, y + 64);
    aCtx.closePath();
    aCtx.stroke();
  }

  // Ornate double gold runner borders
  aCtx.fillStyle = '#e0bd75';
  aCtx.fillRect(22, 0, 8, h);
  aCtx.fillRect(36, 0, 3, h);
  aCtx.fillRect(w - 30, 0, 8, h);
  aCtx.fillRect(w - 39, 0, 3, h);

  // Resting shadowed pink petals woven along the runner
  for (let i = 0; i < 42; i++) {
    const px = 64 + hash2(i, 2.7) * (w - 128);
    const py = hash2(i, 9.1) * h;
    const rot = hash2(i, 4.4) * Math.PI * 2;
    const sx = 12 + hash2(i, 5.2) * 8;
    const sy = 7 + hash2(i, 8.8) * 5;
    aCtx.save();
    aCtx.translate(px, py);
    aCtx.rotate(rot);
    aCtx.fillStyle = 'rgba(70, 12, 34, 0.22)';
    aCtx.beginPath();
    aCtx.ellipse(2, 3, sx, sy, 0, 0, Math.PI * 2);
    aCtx.fill();
    aCtx.fillStyle = i % 3 === 0 ? '#ffd6e4' : i % 3 === 1 ? '#ffb8d0' : '#f79ab9';
    aCtx.beginPath();
    aCtx.ellipse(0, 0, sx, sy, 0, 0, Math.PI * 2);
    aCtx.fill();
    aCtx.restore();
  }

  return {
    map: createConfiguredTexture(albedo, maxAnisotropy, 1, 3, true),
    bumpMap: createConfiguredTexture(bump, maxAnisotropy, 1, 3, false),
    roughnessMap: createConfiguredTexture(rough, maxAnisotropy, 1, 3, false),
  };
}

export function createPlaqueTexture(text: string, maxAnisotropy: number): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 1024;
  canvas.height = 256;
  const ctx = canvas.getContext('2d')!;
  const grad = ctx.createLinearGradient(0, 0, 0, 256);
  grad.addColorStop(0, '#220f17');
  grad.addColorStop(1, '#12070c');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 1024, 256);
  ctx.strokeStyle = '#d4af64';
  ctx.lineWidth = 6;
  ctx.strokeRect(18, 18, 988, 220);
  ctx.strokeStyle = 'rgba(212,175,100,0.45)';
  ctx.lineWidth = 2;
  ctx.strokeRect(32, 32, 960, 192);

  ctx.fillStyle = '#f5e6c4';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.font = '500 54px Georgia, serif';
  ctx.fillText(text.toUpperCase().slice(0, 28), 512, 130);

  return createConfiguredTexture(canvas, maxAnisotropy, 1, 1, true);
}

export function createContactShadowTexture(): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 256;
  const ctx = canvas.getContext('2d')!;
  const grad = ctx.createRadialGradient(128, 128, 14, 128, 128, 122);
  grad.addColorStop(0, 'rgba(0, 0, 0, 0.72)');
  grad.addColorStop(0.5, 'rgba(0, 0, 0, 0.34)');
  grad.addColorStop(1, 'rgba(0, 0, 0, 0)');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 256, 256);
  const tex = new THREE.CanvasTexture(canvas);
  tex.needsUpdate = true;
  return tex;
}

export function createGlowHaloTexture(color = '255, 210, 130'): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 256;
  const ctx = canvas.getContext('2d')!;
  const grad = ctx.createRadialGradient(128, 128, 2, 128, 128, 124);
  grad.addColorStop(0, `rgba(${color}, 0.92)`);
  grad.addColorStop(0.32, `rgba(${color}, 0.36)`);
  grad.addColorStop(0.7, `rgba(${color}, 0.08)`);
  grad.addColorStop(1, `rgba(${color}, 0)`);
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 256, 256);
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;
  return tex;
}

export function createSoftBeamTexture(): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 256;
  const ctx = canvas.getContext('2d')!;
  const grad = ctx.createLinearGradient(0, 0, 0, 256);
  grad.addColorStop(0, 'rgba(255, 232, 186, 0.55)');
  grad.addColorStop(0.5, 'rgba(255, 224, 172, 0.18)');
  grad.addColorStop(1, 'rgba(255, 224, 172, 0)');
  ctx.fillStyle = grad;
  ctx.beginPath();
  ctx.moveTo(88, 0);
  ctx.lineTo(168, 0);
  ctx.lineTo(256, 256);
  ctx.lineTo(0, 256);
  ctx.closePath();
  ctx.fill();
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;
  return tex;
}

export function createDustMoteTexture(): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 64;
  canvas.height = 64;
  const ctx = canvas.getContext('2d')!;
  const grad = ctx.createRadialGradient(32, 32, 1, 32, 32, 30);
  grad.addColorStop(0, 'rgba(255, 244, 214, 0.95)');
  grad.addColorStop(0.4, 'rgba(255, 226, 170, 0.45)');
  grad.addColorStop(1, 'rgba(255, 226, 170, 0)');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 64, 64);
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;
  return tex;
}

export function createFittedPhotoTexture(
  imageSrc: string,
  aspectRatio: number,
  maxAnisotropy: number,
  onLoaded?: () => void,
): THREE.CanvasTexture {
  const w = 1024;
  const h = Math.round(w / aspectRatio);
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d')!;

  const grad = ctx.createLinearGradient(0, 0, 0, h);
  grad.addColorStop(0, '#eee6da');
  grad.addColorStop(1, '#d8cab6');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, w, h);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = Math.min(16, Math.max(1, maxAnisotropy));
  tex.needsUpdate = true;

  const img = new Image();
  img.crossOrigin = 'anonymous';
  img.onload = () => {
    const imgAspect = img.naturalWidth / Math.max(1, img.naturalHeight);
    let sx = 0;
    let sy = 0;
    let sw = img.naturalWidth;
    let sh = img.naturalHeight;

    if (imgAspect > aspectRatio) {
      sw = sh * aspectRatio;
      sx = (img.naturalWidth - sw) / 2;
    } else {
      sh = sw / aspectRatio;
      sy = (img.naturalHeight - sh) / 2;
    }

    ctx.fillStyle = '#fbf9f5';
    ctx.fillRect(0, 0, w, h);
    ctx.imageSmoothingEnabled = true;
    ctx.imageSmoothingQuality = 'high';
    ctx.drawImage(img, sx, sy, sw, sh, 0, 0, w, h);

    // Subtle photographic vignette matching warm gallery lighting
    const vig = ctx.createRadialGradient(w / 2, h / 2, w * 0.34, w / 2, h / 2, w * 0.72);
    vig.addColorStop(0, 'rgba(0,0,0,0)');
    vig.addColorStop(1, 'rgba(28,12,18,0.16)');
    ctx.fillStyle = vig;
    ctx.fillRect(0, 0, w, h);

    tex.needsUpdate = true;
    onLoaded?.();
  };
  img.src = imageSrc;

  return tex;
}

export function createEnvelopeTexture(maxAnisotropy: number): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 352;
  const ctx = canvas.getContext('2d')!;
  ctx.fillStyle = '#f8f2e6';
  ctx.fillRect(0, 0, 512, 352);

  // Subtle cotton paper grain
  for (let i = 0; i < 600; i++) {
    const x = hash2(i, 3.1) * 512;
    const y = hash2(i, 7.2) * 352;
    ctx.fillStyle = 'rgba(130,105,80,0.03)';
    ctx.fillRect(x, y, 2, 2);
  }

  ctx.strokeStyle = '#d8cbb5';
  ctx.lineWidth = 6;
  ctx.strokeRect(8, 8, 496, 336);

  // Flap triangle
  ctx.beginPath();
  ctx.moveTo(8, 8);
  ctx.lineTo(256, 204);
  ctx.lineTo(504, 8);
  ctx.strokeStyle = '#c9b799';
  ctx.lineWidth = 5;
  ctx.stroke();

  // Embossed crimson wax seal
  ctx.fillStyle = 'rgba(40,10,20,0.22)';
  ctx.beginPath();
  ctx.arc(258, 204, 38, 0, Math.PI * 2);
  ctx.fill();

  const sealGrad = ctx.createRadialGradient(248, 192, 4, 256, 200, 38);
  sealGrad.addColorStop(0, '#a82947');
  sealGrad.addColorStop(1, '#681228');
  ctx.fillStyle = sealGrad;
  ctx.beginPath();
  ctx.arc(256, 200, 36, 0, Math.PI * 2);
  ctx.fill();

  ctx.strokeStyle = '#d89aa7';
  ctx.lineWidth = 2.5;
  ctx.beginPath();
  ctx.arc(256, 200, 26, 0, Math.PI * 2);
  ctx.stroke();

  // Tiny engraved heart inside seal
  ctx.fillStyle = '#f8e6ea';
  ctx.beginPath();
  ctx.moveTo(256, 212);
  ctx.bezierCurveTo(239, 199, 246, 185, 256, 194);
  ctx.bezierCurveTo(266, 185, 273, 199, 256, 212);
  ctx.fill();

  return createConfiguredTexture(canvas, maxAnisotropy, 1, 1, true);
}

/**
 * Rich dark walnut wood grain PBR set for pilasters, portal, benches & pedestal.
 */
export function createWalnutWoodPBR(maxAnisotropy: number): PBRTextureSet {
  const w = 512;
  const h = 512;
  const albedo = document.createElement('canvas');
  albedo.width = w;
  albedo.height = h;
  const aCtx = albedo.getContext('2d')!;

  const bump = document.createElement('canvas');
  bump.width = w;
  bump.height = h;
  const bCtx = bump.getContext('2d')!;

  const rough = document.createElement('canvas');
  rough.width = w;
  rough.height = h;
  const rCtx = rough.getContext('2d')!;

  aCtx.fillStyle = '#1b1618';
  aCtx.fillRect(0, 0, w, h);
  bCtx.fillStyle = '#808080';
  bCtx.fillRect(0, 0, w, h);
  rCtx.fillStyle = '#747474';
  rCtx.fillRect(0, 0, w, h);

  for (let x = 0; x < w; x++) {
    const wave = Math.sin(x * 0.08) * 10 + Math.sin(x * 0.23) * 4;
    const tone = Math.sin((x + wave) * 0.19);
    const r = Math.round(30 + tone * 9 + hash2(x, 1.2) * 5);
    const g = Math.round(23 + tone * 7 + hash2(x, 2.7) * 4);
    const b = Math.round(24 + tone * 7 + hash2(x, 4.1) * 4);
    aCtx.fillStyle = `rgb(${r},${g},${b})`;
    aCtx.fillRect(x, 0, 1, h);

    const bv = Math.round(128 + tone * 34);
    bCtx.fillStyle = `rgb(${bv},${bv},${bv})`;
    bCtx.fillRect(x, 0, 1, h);

    const rv = Math.round(105 - tone * 24);
    rCtx.fillStyle = `rgb(${rv},${rv},${rv})`;
    rCtx.fillRect(x, 0, 1, h);
  }

  // Fine dark wood pores
  for (let i = 0; i < 1600; i++) {
    const x = hash2(i, 3.1) * w;
    const y = hash2(i, 9.7) * h;
    const len = 8 + hash2(i, 5.2) * 26;
    aCtx.fillStyle = 'rgba(18, 8, 9, 0.25)';
    aCtx.fillRect(x, y, 1, len);
    bCtx.fillStyle = 'rgba(55, 55, 55, 0.4)';
    bCtx.fillRect(x, y, 1, len);
  }

  return {
    map: createConfiguredTexture(albedo, maxAnisotropy, 1, 2, true),
    bumpMap: createConfiguredTexture(bump, maxAnisotropy, 1, 2, false),
    roughnessMap: createConfiguredTexture(rough, maxAnisotropy, 1, 2, false),
  };
}

/**
 * Engraved brushed-brass gallery wall label beneath each framed memory.
 */
export function createCaptionPlaqueTexture(
  numberLabel: string,
  title: string,
  maxAnisotropy: number,
): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 128;
  const ctx = canvas.getContext('2d')!;

  const grad = ctx.createLinearGradient(0, 0, 0, 128);
  grad.addColorStop(0, '#c8a35a');
  grad.addColorStop(0.5, '#e2c583');
  grad.addColorStop(1, '#9e7a39');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 512, 128);

  ctx.strokeStyle = '#5c4119';
  ctx.lineWidth = 5;
  ctx.strokeRect(8, 8, 496, 112);

  // Subtle corner screws
  for (const [cx, cy] of [
    [22, 22],
    [490, 22],
    [22, 106],
    [490, 106],
  ]) {
    ctx.fillStyle = '#6c4d20';
    ctx.beginPath();
    ctx.arc(cx, cy, 4.5, 0, Math.PI * 2);
    ctx.fill();
  }

  ctx.fillStyle = '#2d1c0c';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.font = '600 18px Georgia, serif';
  ctx.fillText(numberLabel.toUpperCase(), 256, 40);
  ctx.font = 'italic 500 28px Georgia, serif';
  ctx.fillText((title || 'Memory').slice(0, 26), 256, 80);

  return createConfiguredTexture(canvas, maxAnisotropy, 1, 1, true);
}

/**
 * Fine directional silky hair strand albedo + bump map with glossy anisotropic sheen bands.
 */
export function createHairStrandPBR(baseHex: string): {
  map: THREE.CanvasTexture;
  bumpMap: THREE.CanvasTexture;
} {
  const size = 512;
  const albedo = document.createElement('canvas');
  albedo.width = size;
  albedo.height = size;
  const aCtx = albedo.getContext('2d')!;

  const bump = document.createElement('canvas');
  bump.width = size;
  bump.height = size;
  const bCtx = bump.getContext('2d')!;

  const base = new THREE.Color(baseHex);
  const dark = base.clone().multiplyScalar(0.5);
  const mid = base.clone().lerp(new THREE.Color('#6b4230'), 0.14);
  const light = base.clone().offsetHSL(0.015, -0.02, 0.22);

  aCtx.fillStyle = `#${dark.getHexString()}`;
  aCtx.fillRect(0, 0, size, size);
  bCtx.fillStyle = '#606060';
  bCtx.fillRect(0, 0, size, size);

  // Fine high-density vertical strand bundles
  for (let i = 0; i < 640; i++) {
    const x = (i / 640) * size;
    const w = 1 + (i % 2) * 1.2;
    const mix = hash2(i, 4.2);
    const col = mix < 0.45 ? dark.clone().lerp(mid, mix * 2) : mid.clone().lerp(light, (mix - 0.45) * 1.8);
    aCtx.strokeStyle = `#${col.getHexString()}`;
    aCtx.lineWidth = w;
    aCtx.beginPath();
    const sway = (hash2(i, 7.1) - 0.5) * 10;
    aCtx.moveTo(x, 0);
    aCtx.bezierCurveTo(x + sway, size * 0.34, x - sway * 0.7, size * 0.68, x, size);
    aCtx.stroke();

    const bv = Math.round(58 + mix * 165);
    bCtx.strokeStyle = `rgb(${bv},${bv},${bv})`;
    bCtx.lineWidth = w;
    bCtx.beginPath();
    bCtx.moveTo(x, 0);
    bCtx.bezierCurveTo(x + sway, size * 0.34, x - sway * 0.7, size * 0.68, x, size);
    bCtx.stroke();
  }

  // Natural darker root depth shadow
  const rootShade = aCtx.createLinearGradient(0, 0, 0, size * 0.24);
  rootShade.addColorStop(0, 'rgba(12,6,4,0.42)');
  rootShade.addColorStop(1, 'rgba(12,6,4,0)');
  aCtx.fillStyle = rootShade;
  aCtx.fillRect(0, 0, size, size * 0.24);

  // Glossy youthful halo sheen bands across mid-crown
  const sheen = aCtx.createLinearGradient(0, size * 0.2, 0, size * 0.46);
  sheen.addColorStop(0, 'rgba(255,244,228,0)');
  sheen.addColorStop(0.45, 'rgba(255,242,222,0.28)');
  sheen.addColorStop(0.65, 'rgba(255,248,236,0.12)');
  sheen.addColorStop(1, 'rgba(255,244,228,0)');
  aCtx.fillStyle = sheen;
  aCtx.fillRect(0, size * 0.2, size, size * 0.26);

  const map = new THREE.CanvasTexture(albedo);
  map.wrapS = THREE.RepeatWrapping;
  map.wrapT = THREE.ClampToEdgeWrapping;
  map.colorSpace = THREE.SRGBColorSpace;
  map.needsUpdate = true;

  const bumpMap = new THREE.CanvasTexture(bump);
  bumpMap.wrapS = THREE.RepeatWrapping;
  bumpMap.wrapT = THREE.ClampToEdgeWrapping;
  bumpMap.needsUpdate = true;

  return { map, bumpMap };
}

/**
 * Feathered wispy hair-card alpha mask so curved ribbon locks end in soft delicate strands.
 */
export function createHairCardAlphaMap(): THREE.CanvasTexture {
  const w = 128;
  const h = 256;
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d')!;
  ctx.fillStyle = '#000000';
  ctx.fillRect(0, 0, w, h);

  // Full solid upper/mid strand body fading smoothly into wispy feathered hair tips at bottom
  for (let i = 0; i < 64; i++) {
    const t = i / 63;
    const x = t * w;
    const edgeFade = Math.sin(t * Math.PI); // taper left/right sides softly
    const tipEnd = h * (0.68 + edgeFade * 0.24 + (hash2(i, 9.1) - 0.5) * 0.14);
    const grad = ctx.createLinearGradient(0, 0, 0, tipEnd);
    const peak = Math.min(1, 0.35 + edgeFade * 0.9);
    grad.addColorStop(0, `rgba(255,255,255,${peak})`);
    grad.addColorStop(0.55, `rgba(255,255,255,${peak})`);
    grad.addColorStop(0.84, `rgba(210,210,210,${peak * 0.72})`);
    grad.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.strokeStyle = grad;
    ctx.lineWidth = 2.6 + hash2(i, 2.3) * 2.0;
    ctx.beginPath();
    ctx.moveTo(x, 0);
    ctx.lineTo(x + (t - 0.5) * -8, tipEnd);
    ctx.stroke();
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = THREE.ClampToEdgeWrapping;
  tex.wrapT = THREE.ClampToEdgeWrapping;
  tex.needsUpdate = true;
  return tex;
}

/**
 * Woven cotton/linen/denim fabric PBR texture with realistic yarn variation & micro-folds.
 */
export function createGarmentFabricPBR(baseHex: string, isDenim = false): {
  map: THREE.CanvasTexture;
  bumpMap: THREE.CanvasTexture;
} {
  const size = 512;
  const albedo = document.createElement('canvas');
  albedo.width = size;
  albedo.height = size;
  const aCtx = albedo.getContext('2d')!;

  const bump = document.createElement('canvas');
  bump.width = size;
  bump.height = size;
  const bCtx = bump.getContext('2d')!;

  const base = new THREE.Color(baseHex);
  const dark = base.clone().multiplyScalar(0.82);
  const lite = base.clone().offsetHSL(0, -0.04, 0.08);

  aCtx.fillStyle = `#${base.getHexString()}`;
  aCtx.fillRect(0, 0, size, size);
  bCtx.fillStyle = '#808080';
  bCtx.fillRect(0, 0, size, size);

  const step = isDenim ? 3 : 4;
  for (let y = 0; y < size; y += step) {
    for (let x = 0; x < size; x += step) {
      const diag = isDenim ? (x + y) % 9 < 4 : ((x + y) / step) % 2 === 0;
      const n = hash2(x * 0.3, y * 0.3) * 0.25;
      const col = diag ? lite.clone().lerp(base, n) : dark.clone().lerp(base, n + 0.25);
      aCtx.fillStyle = `#${col.getHexString()}`;
      aCtx.fillRect(x, y, step, step);
      const bv = diag ? 148 : 108;
      bCtx.fillStyle = `rgb(${bv},${bv},${bv})`;
      bCtx.fillRect(x, y, step, step);
    }
  }

  // Soft natural cloth drape gradients
  for (let i = 0; i < 14; i++) {
    const cx = hash2(i, 2.3) * size;
    const rad = 50 + hash2(i, 8.1) * 95;
    const fg = aCtx.createRadialGradient(cx, size * 0.5, 5, cx, size * 0.5, rad);
    fg.addColorStop(0, i % 2 === 0 ? 'rgba(0,0,0,0.08)' : 'rgba(255,255,255,0.05)');
    fg.addColorStop(1, 'transparent');
    aCtx.fillStyle = fg;
    aCtx.fillRect(0, 0, size, size);
  }

  const map = new THREE.CanvasTexture(albedo);
  map.wrapS = THREE.RepeatWrapping;
  map.wrapT = THREE.RepeatWrapping;
  map.repeat.set(2, 2);
  map.colorSpace = THREE.SRGBColorSpace;
  map.needsUpdate = true;

  const bumpMap = new THREE.CanvasTexture(bump);
  bumpMap.wrapS = THREE.RepeatWrapping;
  bumpMap.wrapT = THREE.RepeatWrapping;
  bumpMap.repeat.set(3, 3);
  bumpMap.needsUpdate = true;

  return { map, bumpMap };
}

/**
 * Natural human skin tone micro-grain texture with subtle tonal variation.
 */
export function createSkinMap(baseHex: string): THREE.CanvasTexture {
  const size = 256;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;

  const base = new THREE.Color(baseHex);
  ctx.fillStyle = `#${base.getHexString()}`;
  ctx.fillRect(0, 0, size, size);

  // Subtle warm subsurface tonal clouds (avoiding flat plastic look)
  for (let i = 0; i < 36; i++) {
    const cx = hash2(i, 1.9) * size;
    const cy = hash2(i, 5.7) * size;
    const rad = 24 + hash2(i, 8.2) * 52;
    const grad = ctx.createRadialGradient(cx, cy, 2, cx, cy, rad);
    grad.addColorStop(
      0,
      i % 2 === 0 ? 'rgba(218, 125, 112, 0.08)' : 'rgba(255, 238, 224, 0.08)',
    );
    grad.addColorStop(1, 'transparent');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, size, size);
  }

  // Ultra-fine natural skin pores grain
  for (let i = 0; i < 1200; i++) {
    const x = hash2(i, 2.2) * size;
    const y = hash2(i, 6.8) * size;
    ctx.fillStyle = i % 2 === 0 ? 'rgba(130, 72, 60, 0.035)' : 'rgba(255, 244, 236, 0.03)';
    ctx.fillRect(x, y, 1.5, 1.5);
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;
  return tex;
}

/**
 * Radial painted realistic human iris texture with limbal ring, fiber striations & warm inner ring.
 */
export function createIrisTexture(irisHex = '#4a3120'): THREE.CanvasTexture {
  const size = 256;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;
  const cx = size / 2;
  const cy = size / 2;

  const base = new THREE.Color(irisHex);
  const darkRim = base.clone().multiplyScalar(0.32);
  const amber = base.clone().offsetHSL(0.04, 0.14, 0.18);

  const bg = ctx.createRadialGradient(cx, cy, size * 0.08, cx, cy, size * 0.5);
  bg.addColorStop(0, '#0a0706');
  bg.addColorStop(0.28, '#0b0807');
  bg.addColorStop(0.32, `#${amber.getHexString()}`);
  bg.addColorStop(0.68, `#${base.getHexString()}`);
  bg.addColorStop(0.9, `#${darkRim.getHexString()}`);
  bg.addColorStop(1, '#090707');
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, size, size);

  // Radial iris muscle fiber streaks
  for (let i = 0; i < 160; i++) {
    const a = (i / 160) * Math.PI * 2;
    const len = size * (0.29 + hash2(i, 3.1) * 0.17);
    const col = i % 3 === 0 ? amber : base.clone().lerp(darkRim, hash2(i, 6.2));
    ctx.strokeStyle = `rgba(${Math.round(col.r * 255)},${Math.round(col.g * 255)},${Math.round(col.b * 255)},0.38)`;
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.moveTo(cx + Math.cos(a) * size * 0.16, cy + Math.sin(a) * size * 0.16);
    ctx.lineTo(cx + Math.cos(a) * len, cy + Math.sin(a) * len);
    ctx.stroke();
  }

  // Deep pupil center
  ctx.fillStyle = '#070505';
  ctx.beginPath();
  ctx.arc(cx, cy, size * 0.18, 0, Math.PI * 2);
  ctx.fill();

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;
  return tex;
}
