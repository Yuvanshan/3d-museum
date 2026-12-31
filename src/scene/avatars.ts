import * as THREE from 'three';
import { AvatarAppearance } from '../types/museum';
import {
  createGarmentFabricPBR,
  createHairCardAlphaMap,
  createHairStrandPBR,
  createIrisTexture,
  createSkinMap,
} from './textures';

export interface CoupleAvatarRig {
  root: THREE.Group;
  hips: THREE.Group;
  torso: THREE.Group;
  neck: THREE.Group;
  head: THREE.Group;
  leftArm: THREE.Group;
  rightArm: THREE.Group;
  leftForearm: THREE.Group;
  rightForearm: THREE.Group;
  leftHand: THREE.Group;
  rightHand: THREE.Group;
  leftLeg: THREE.Group;
  rightLeg: THREE.Group;
  leftShin: THREE.Group;
  rightShin: THREE.Group;
  leftFoot: THREE.Group;
  rightFoot: THREE.Group;
  leftLid: THREE.Mesh;
  rightLid: THREE.Mesh;
  leftBrow: THREE.Mesh;
  rightBrow: THREE.Mesh;
  hairBack: THREE.Group | null;
  handAnchorRight: THREE.Group;
  handAnchorLeft: THREE.Group;
  shadow: THREE.Mesh;
}

// Lightweight leather micro-grain texture shared across avatars
let cachedLeatherBump: THREE.CanvasTexture | null = null;
function getLeatherBumpTexture(): THREE.CanvasTexture {
  if (cachedLeatherBump) return cachedLeatherBump;
  const size = 128;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;
  const img = ctx.createImageData(size, size);
  for (let i = 0; i < size * size; i++) {
    const x = i % size;
    const y = Math.floor(i / size);
    const grain =
      128 +
      Math.sin(x * 0.9 + Math.cos(y * 0.7) * 2) * 22 +
      Math.cos(y * 1.1 + x * 0.5) * 18;
    const v = Math.max(40, Math.min(220, grain));
    img.data[i * 4] = v;
    img.data[i * 4 + 1] = v;
    img.data[i * 4 + 2] = v;
    img.data[i * 4 + 3] = 255;
  }
  ctx.putImageData(img, 0, 0);
  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(2, 2);
  cachedLeatherBump = tex;
  return tex;
}

// Shared wispy feathered hair card alpha mask
let cachedHairAlpha: THREE.CanvasTexture | null = null;
function getHairAlphaTexture(): THREE.CanvasTexture {
  if (!cachedHairAlpha) {
    cachedHairAlpha = createHairCardAlphaMap();
  }
  return cachedHairAlpha;
}

/**
 * True game-engine curved hair-card ribbon strip with proper outward skull orientation,
 * subtle cross-arch curvature (never flat paper!), longitudinal UVs for strand textures,
 * and gentle taper toward wispy feathered tips.
 */
function createHairCardStrip(
  points: Array<[number, number, number]>,
  width: number,
  mat: THREE.Material,
  originCenter: THREE.Vector3,
  widthCurve: (t: number) => number = (t) => 1 - Math.pow(t, 2.2) * 0.45,
  archDepth = 0.008,
): THREE.Mesh {
  const curve = new THREE.CatmullRomCurve3(points.map(([x, y, z]) => new THREE.Vector3(x, y, z)));
  const lenSegs = 14;
  const crossSegs = 4; // cross-arch curvature so hair sheets catch silky specular light!
  const positions: number[] = [];
  const uvs: number[] = [];
  const indices: number[] = [];

  const pt = new THREE.Vector3();
  const tan = new THREE.Vector3();
  const out = new THREE.Vector3();
  const side = new THREE.Vector3();
  const v = new THREE.Vector3();

  for (let i = 0; i <= lenSegs; i++) {
    const t = i / lenSegs;
    curve.getPointAt(t, pt);
    curve.getTangentAt(t, tan).normalize();

    out.copy(pt).sub(originCenter);
    if (out.lengthSq() < 1e-6) out.set(0, 0, 1);
    out.normalize();

    side.crossVectors(tan, out);
    if (side.lengthSq() < 1e-4) side.set(1, 0, 0);
    side.normalize();
    out.crossVectors(side, tan).normalize();

    const wScale = widthCurve(t);
    const halfW = width * 0.5 * wScale;

    for (let j = 0; j <= crossSegs; j++) {
      const s = j / crossSegs; // 0 .. 1 across width
      const sNorm = s * 2 - 1; // -1 .. +1
      const crownLift = (1 - sNorm * sNorm) * archDepth * wScale;
      v.copy(pt).addScaledVector(side, sNorm * halfW).addScaledVector(out, crownLift);
      positions.push(v.x, v.y, v.z);
      // v=1 at root (top of hair canvas texture), v=0 at wispy feathered tips (bottom)
      uvs.push(s, 1 - t);
    }
  }

  const rowLen = crossSegs + 1;
  for (let i = 0; i < lenSegs; i++) {
    for (let j = 0; j < crossSegs; j++) {
      const a = i * rowLen + j;
      const b = a + 1;
      const c = (i + 1) * rowLen + j;
      const d = c + 1;
      indices.push(a, c, b, b, c, d);
    }
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  geo.setIndex(indices);
  geo.computeVertexNormals();

  const mesh = new THREE.Mesh(geo, mat);
  mesh.castShadow = true;
  return mesh;
}

/**
 * Sculpted curved brow/lash arch mesh using TubeGeometry along a natural arc.
 */
function createArchStrand(
  points: Array<[number, number, number]>,
  radius: number,
  mat: THREE.Material,
): THREE.Mesh {
  const curve = new THREE.CatmullRomCurve3(points.map(([x, y, z]) => new THREE.Vector3(x, y, z)));
  const geo = new THREE.TubeGeometry(curve, 14, radius, 6, false);
  return new THREE.Mesh(geo, mat);
}

export function createRoseBouquet(): THREE.Group {
  const bouquet = new THREE.Group();

  const stemMat = new THREE.MeshStandardMaterial({ color: '#1d442a', roughness: 0.72 });
  const leafMat = new THREE.MeshPhysicalMaterial({
    color: '#225030',
    roughness: 0.44,
    sheen: 0.25,
    sheenColor: new THREE.Color('#6db380'),
    clearcoat: 0.24,
  });
  const roseDeepMat = new THREE.MeshPhysicalMaterial({
    color: '#7d0b22',
    roughness: 0.62,
    sheen: 0.9,
    sheenRoughness: 0.5,
    sheenColor: new THREE.Color('#ff5477'),
  });
  const roseMidMat = new THREE.MeshPhysicalMaterial({
    color: '#b01634',
    roughness: 0.54,
    sheen: 0.78,
    sheenColor: new THREE.Color('#ff849f'),
  });
  const roseBrightMat = new THREE.MeshPhysicalMaterial({
    color: '#d4284b',
    roughness: 0.48,
    sheen: 0.68,
    sheenColor: new THREE.Color('#ffb2c3'),
  });
  const babysBreathMat = new THREE.MeshStandardMaterial({ color: '#fffef9', roughness: 0.68 });
  const wrapOuterMat = new THREE.MeshPhysicalMaterial({
    color: '#1f1d22',
    roughness: 0.78,
    sheen: 0.35,
    sheenColor: new THREE.Color('#5a4f52'),
    side: THREE.DoubleSide,
  });
  const wrapInnerMat = new THREE.MeshStandardMaterial({
    color: '#f5efe7',
    roughness: 0.9,
    side: THREE.DoubleSide,
  });
  const ribbonMat = new THREE.MeshPhysicalMaterial({
    color: '#8f1b38',
    roughness: 0.26,
    metalness: 0.16,
    sheen: 0.92,
    sheenColor: new THREE.Color('#e0587a'),
  });

  // Natural stems
  for (let i = 0; i < 11; i++) {
    const angle = (i / 11) * Math.PI * 2;
    const stem = new THREE.Mesh(new THREE.CylinderGeometry(0.007, 0.01, 0.37, 8), stemMat);
    stem.position.set(Math.cos(angle) * 0.022, 0.14, Math.sin(angle) * 0.022);
    stem.rotation.z = Math.cos(angle) * 0.2;
    stem.rotation.x = Math.sin(angle) * 0.2;
    bouquet.add(stem);
  }

  // Chic luxury noir-and-ivory floral wrapping cone
  const wrapOuter = new THREE.Mesh(new THREE.ConeGeometry(0.168, 0.27, 24, 1, true), wrapOuterMat);
  wrapOuter.rotation.x = Math.PI;
  wrapOuter.position.y = 0.172;
  bouquet.add(wrapOuter);

  const wrapInner = new THREE.Mesh(new THREE.ConeGeometry(0.15, 0.26, 24, 1, true), wrapInnerMat);
  wrapInner.rotation.x = Math.PI;
  wrapInner.position.y = 0.19;
  bouquet.add(wrapInner);

  const ruffGeo = new THREE.SphereGeometry(0.044, 8, 6);
  for (let i = 0; i < 10; i++) {
    const ang = (i / 10) * Math.PI * 2;
    const ruff = new THREE.Mesh(ruffGeo, wrapInnerMat);
    ruff.scale.set(1.2, 0.7, 0.22);
    ruff.position.set(Math.cos(ang) * 0.125, 0.278, Math.sin(ang) * 0.125);
    ruff.rotation.y = -ang + Math.PI / 2;
    ruff.rotation.x = -0.35;
    bouquet.add(ruff);
  }

  // Satin ribbon tie & bow
  const ribbon = new THREE.Mesh(new THREE.TorusGeometry(0.042, 0.012, 12, 24), ribbonMat);
  ribbon.rotation.x = Math.PI / 2;
  ribbon.position.y = 0.092;
  bouquet.add(ribbon);

  const knot = new THREE.Mesh(new THREE.SphereGeometry(0.016, 10, 8), ribbonMat);
  knot.position.set(0, 0.092, 0.044);
  bouquet.add(knot);

  for (const side of [-1, 1]) {
    const loop = new THREE.Mesh(new THREE.TorusGeometry(0.03, 0.007, 8, 16), ribbonMat);
    loop.position.set(side * 0.03, 0.096, 0.048);
    loop.rotation.set(0.28, side * 0.55, side * 0.42);
    bouquet.add(loop);

    const tail = new THREE.Mesh(new THREE.BoxGeometry(0.013, 0.105, 0.003), ribbonMat);
    tail.position.set(side * 0.02, 0.042, 0.052);
    tail.rotation.z = side * 0.22;
    bouquet.add(tail);
  }

  // 13 Golden-spiral velvet roses
  const bloomPositions: Array<[number, number, number, number]> = [
    [0, 0.34, 0, 0.052],
    [-0.058, 0.32, 0.03, 0.046],
    [0.058, 0.322, 0.026, 0.046],
    [-0.034, 0.322, -0.052, 0.045],
    [0.038, 0.32, -0.048, 0.045],
    [0, 0.305, 0.068, 0.044],
    [-0.088, 0.285, -0.022, 0.04],
    [0.088, 0.285, -0.02, 0.04],
    [-0.054, 0.296, -0.075, 0.038],
    [0.058, 0.296, -0.072, 0.038],
    [0, 0.31, -0.086, 0.039],
    [-0.064, 0.29, 0.066, 0.037],
    [0.064, 0.292, 0.062, 0.037],
  ];

  const petalGeo = new THREE.SphereGeometry(1, 10, 8);
  bloomPositions.forEach(([x, y, z, r], i) => {
    const rose = new THREE.Group();
    rose.position.set(x, y, z);
    rose.rotation.set(z * 1.4, i * 0.7, -x * 1.4);

    const bud = new THREE.Mesh(petalGeo, roseBrightMat);
    bud.scale.set(r * 0.42, r * 0.62, r * 0.42);
    bud.position.y = r * 0.1;
    rose.add(bud);

    for (let p = 0; p < 3; p++) {
      const ang = (p / 3) * Math.PI * 2 + i * 0.5;
      const petal = new THREE.Mesh(petalGeo, roseMidMat);
      petal.scale.set(r * 0.46, r * 0.56, r * 0.19);
      petal.position.set(Math.cos(ang) * r * 0.32, r * 0.04, Math.sin(ang) * r * 0.32);
      petal.rotation.y = -ang + Math.PI / 2;
      petal.rotation.x = 0.22;
      rose.add(petal);
    }

    for (let p = 0; p < 5; p++) {
      const ang = (p / 5) * Math.PI * 2 + i * 0.9 + 0.35;
      const petal = new THREE.Mesh(petalGeo, p % 2 === 0 ? roseDeepMat : roseMidMat);
      petal.scale.set(r * 0.58, r * 0.56, r * 0.22);
      petal.position.set(Math.cos(ang) * r * 0.54, -r * 0.06, Math.sin(ang) * r * 0.54);
      petal.rotation.y = -ang + Math.PI / 2;
      petal.rotation.x = 0.5;
      rose.add(petal);
    }

    bouquet.add(rose);
  });

  const budGeo = new THREE.SphereGeometry(0.009, 6, 5);
  for (let i = 0; i < 16; i++) {
    const ang = (i / 16) * Math.PI * 2 + 0.12;
    const dist = 0.09 + (i % 3) * 0.02;
    const bud = new THREE.Mesh(budGeo, babysBreathMat);
    bud.position.set(Math.cos(ang) * dist, 0.305 + (i % 2) * 0.024, Math.sin(ang) * dist);
    bouquet.add(bud);
  }

  for (let i = 0; i < 10; i++) {
    const angle = (i / 10) * Math.PI * 2 + 0.18;
    const leaf = new THREE.Mesh(new THREE.SphereGeometry(0.044, 10, 8), leafMat);
    leaf.scale.set(1.55, 0.14, 0.65);
    leaf.position.set(Math.cos(angle) * 0.124, 0.274, Math.sin(angle) * 0.124);
    leaf.rotation.y = -angle;
    leaf.rotation.z = -0.36;
    bouquet.add(leaf);
  }

  return bouquet;
}

/**
 * Youthful, stylish early-20s couple avatars featuring true feathered hair-card
 * ribbon hairstyles, smooth bright skin (no tired dark eye hollows!), expressive eyes
 * with radial painted irises, cute modern outfits (cropped overshirt + jeans /
 * puffed-sleeve top + high-waisted pleated skirt + white sneakers), and contoured limbs.
 */
export function createPartnerAvatar(
  variant: 'A' | 'B',
  colors: AvatarAppearance,
  shadowTexture: THREE.CanvasTexture,
): CoupleAvatarRig {
  const isA = variant === 'A';
  const skinColor = isA ? colors.partnerASkin : colors.partnerBSkin;
  const hairColor = isA ? colors.partnerAHair : colors.partnerBHair;
  const topColor = isA ? colors.partnerAShirt : colors.partnerBTop;
  const pantsColor = isA ? colors.partnerAPants : colors.partnerBPants;

  const skinMap = createSkinMap(skinColor);
  const hairPBR = createHairStrandPBR(hairColor);
  const hairAlpha = getHairAlphaTexture();
  const topPBR = createGarmentFabricPBR(topColor, false);
  const pantsPBR = createGarmentFabricPBR(pantsColor, isA);
  const irisTex = createIrisTexture(isA ? '#4a3120' : '#5e3924');
  const leatherBump = getLeatherBumpTexture();

  const skinMat = new THREE.MeshPhysicalMaterial({
    map: skinMap,
    roughness: 0.48,
    metalness: 0.0,
    sheen: 0.28,
    sheenRoughness: 0.62,
    sheenColor: new THREE.Color('#ffe0cf'),
  });
  const lipColor = isA
    ? new THREE.Color(skinColor).lerp(new THREE.Color('#c26c6c'), 0.42)
    : new THREE.Color(skinColor).lerp(new THREE.Color('#d46172'), 0.54);
  const lipMat = new THREE.MeshPhysicalMaterial({
    color: lipColor,
    roughness: isA ? 0.34 : 0.22,
    clearcoat: isA ? 0.2 : 0.48,
  });

  // Solid inner scalp material matching base hair tone (prevents scalp peeking through)
  const hairBaseMat = new THREE.MeshPhysicalMaterial({
    map: hairPBR.map,
    bumpMap: hairPBR.bumpMap,
    bumpScale: 0.012,
    roughness: 0.36,
    metalness: 0.06,
    sheen: 0.88,
    sheenRoughness: 0.26,
    sheenColor: new THREE.Color(hairColor).offsetHSL(0.01, -0.02, 0.36),
  });

  // Alpha-feathered wispy double-sided hair-card ribbon material
  const hairCardMat = new THREE.MeshPhysicalMaterial({
    map: hairPBR.map,
    bumpMap: hairPBR.bumpMap,
    bumpScale: 0.014,
    alphaMap: hairAlpha,
    alphaTest: 0.2,
    roughness: 0.34,
    metalness: 0.06,
    sheen: 0.92,
    sheenRoughness: 0.24,
    sheenColor: new THREE.Color(hairColor).offsetHSL(0.015, -0.02, 0.4),
    side: THREE.DoubleSide,
  });

  const topMat = new THREE.MeshPhysicalMaterial({
    map: topPBR.map,
    bumpMap: topPBR.bumpMap,
    bumpScale: 0.008,
    roughness: isA ? 0.74 : 0.54,
    sheen: isA ? 0.34 : 0.64,
    sheenRoughness: 0.42,
    sheenColor: new THREE.Color(topColor).offsetHSL(0, -0.02, 0.18),
    side: THREE.DoubleSide,
  });
  const innerTeeMat = new THREE.MeshPhysicalMaterial({
    color: '#20222a',
    roughness: 0.88,
    sheen: 0.24,
    sheenColor: new THREE.Color('#4a4d5c'),
  });
  const pantsMat = new THREE.MeshPhysicalMaterial({
    map: pantsPBR.map,
    bumpMap: pantsPBR.bumpMap,
    bumpScale: 0.008,
    roughness: 0.84,
    sheen: 0.28,
    sheenColor: new THREE.Color(pantsColor).offsetHSL(0, 0, 0.22),
    side: THREE.DoubleSide,
  });
  const shoeMat = new THREE.MeshPhysicalMaterial({
    color: '#faf8f4',
    roughness: 0.24,
    clearcoat: 0.48,
    bumpMap: leatherBump,
    bumpScale: 0.002,
  });
  const sockMat = new THREE.MeshStandardMaterial({ color: '#f7f5f2', roughness: 0.86 });
  const shoeAccentMat = new THREE.MeshStandardMaterial({
    color: isA ? '#20242e' : '#d6b4a6',
    roughness: 0.42,
  });
  const soleMat = new THREE.MeshStandardMaterial({ color: '#ece6dc', roughness: 0.78 });
  const leatherMat = new THREE.MeshPhysicalMaterial({
    color: '#17151a',
    roughness: 0.28,
    clearcoat: 0.4,
    bumpMap: leatherBump,
    bumpScale: 0.006,
  });
  const goldMat = new THREE.MeshStandardMaterial({
    color: '#e0bb70',
    roughness: 0.16,
    metalness: 0.96,
  });
  const silverMat = new THREE.MeshStandardMaterial({
    color: '#dde2e8',
    roughness: 0.16,
    metalness: 0.94,
  });
  const pearlMat = new THREE.MeshPhysicalMaterial({
    color: '#fffaf3',
    roughness: 0.18,
    clearcoat: 0.88,
  });
  const scleraMat = new THREE.MeshPhysicalMaterial({
    color: '#fbf9f6',
    roughness: 0.08,
    clearcoat: 0.96,
  });
  const irisMat = new THREE.MeshPhysicalMaterial({
    map: irisTex,
    roughness: 0.05,
    clearcoat: 1.0,
  });
  const catchlightMat = new THREE.MeshBasicMaterial({ color: '#ffffff' });
  const browMat = new THREE.MeshStandardMaterial({
    color: new THREE.Color(hairColor).multiplyScalar(0.76),
    roughness: 0.7,
  });

  const root = new THREE.Group();

  // Contact shadow disc grounded just above dark marble floor
  const shadow = new THREE.Mesh(
    new THREE.PlaneGeometry(1.16, 1.16),
    new THREE.MeshBasicMaterial({
      map: shadowTexture,
      transparent: true,
      depthWrite: false,
    }),
  );
  shadow.rotation.x = -Math.PI / 2;
  shadow.position.y = 0.015;
  root.add(shadow);

  // Youthful lean adult proportions: Partner A ~1.79m, Partner B ~1.67m
  const scaleHeight = isA ? 1.01 : 0.945;
  const hips = new THREE.Group();
  hips.position.y = 0.89 * scaleHeight;
  root.add(hips);

  // Smooth anatomical pelvis
  const pelvis = new THREE.Mesh(
    new THREE.CapsuleGeometry(isA ? 0.1 : 0.104, isA ? 0.112 : 0.128, 12, 20),
    pantsMat,
  );
  pelvis.rotation.z = Math.PI / 2;
  pelvis.scale.set(1, 0.94, 0.76);
  pelvis.castShadow = true;
  hips.add(pelvis);

  // Sleek minimalist belt & buckle
  const belt = new THREE.Mesh(
    new THREE.CylinderGeometry(isA ? 0.136 : 0.118, isA ? 0.14 : 0.128, 0.025, 28),
    leatherMat,
  );
  belt.scale.set(1.02, 1, 0.73);
  belt.position.y = 0.07;
  hips.add(belt);

  const buckle = new THREE.Mesh(
    new THREE.BoxGeometry(isA ? 0.034 : 0.026, 0.028, 0.014),
    isA ? silverMat : goldMat,
  );
  buckle.position.set(0, 0.07, isA ? 0.1 : 0.088);
  hips.add(buckle);

  // Partner B: Chic youthful high-waisted softly pleated A-line skirt attached at hips!
  if (!isA) {
    const skirtPts = [
      new THREE.Vector2(0.114, 0.072),
      new THREE.Vector2(0.138, 0.01),
      new THREE.Vector2(0.175, -0.11),
      new THREE.Vector2(0.214, -0.25),
      new THREE.Vector2(0.236, -0.355),
    ];
    const skirtGeo = new THREE.LatheGeometry(skirtPts, 42);
    // Subtle crisp vertical accordion pleats around skirt circumference
    const pos = skirtGeo.attributes.position;
    for (let i = 0; i < pos.count; i++) {
      const px = pos.getX(i);
      const py = pos.getY(i);
      const pz = pos.getZ(i);
      const ang = Math.atan2(pz, px);
      const drop = Math.max(0, (0.072 - py) / 0.427);
      const pleat = Math.sin(ang * 16) * 0.011 * drop;
      const r = Math.hypot(px, pz) + pleat;
      pos.setX(i, Math.cos(ang) * r);
      pos.setZ(i, Math.sin(ang) * r * 0.86);
    }
    skirtGeo.computeVertexNormals();
    const skirt = new THREE.Mesh(skirtGeo, pantsMat);
    skirt.castShadow = true;
    hips.add(skirt);
  }

  // Slender anatomical torso
  const torso = new THREE.Group();
  torso.position.y = 0.08;
  hips.add(torso);

  if (isA) {
    // PARTNER A: Youthful cropped open cream overshirt over clean crewneck tee & silver bar pendant
    const innerTeeProfile = [
      new THREE.Vector2(0.001, -0.02),
      new THREE.Vector2(0.126, 0.0),
      new THREE.Vector2(0.124, 0.14),
      new THREE.Vector2(0.144, 0.28),
      new THREE.Vector2(0.166, 0.39),
      new THREE.Vector2(0.168, 0.45),
      new THREE.Vector2(0.09, 0.49),
      new THREE.Vector2(0.052, 0.515),
    ];
    const innerGeo = new THREE.LatheGeometry(innerTeeProfile, 28);
    innerGeo.computeVertexNormals();
    const innerTee = new THREE.Mesh(innerGeo, innerTeeMat);
    innerTee.scale.set(1.0, 1.0, 0.65);
    innerTee.castShadow = true;
    torso.add(innerTee);

    // Clean casual crew neckline trim
    const crewRim = new THREE.Mesh(new THREE.TorusGeometry(0.064, 0.012, 10, 24), innerTeeMat);
    crewRim.rotation.x = Math.PI / 2 + 0.12;
    crewRim.position.set(0, 0.495, 0.014);
    torso.add(crewRim);

    // Minimalist youthful silver chain + subtle vertical pendant bar
    const chainCurve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(-0.052, 0.492, 0.02),
      new THREE.Vector3(-0.03, 0.43, 0.086),
      new THREE.Vector3(0, 0.405, 0.104),
      new THREE.Vector3(0.03, 0.43, 0.086),
      new THREE.Vector3(0.052, 0.492, 0.02),
    ]);
    torso.add(new THREE.Mesh(new THREE.TubeGeometry(chainCurve, 18, 0.0026, 6, false), silverMat));
    const pendantBar = new THREE.Mesh(new THREE.BoxGeometry(0.008, 0.028, 0.004), silverMat);
    pendantBar.position.set(0, 0.394, 0.108);
    torso.add(pendantBar);

    // Open relaxed-fit cropped overshirt jacket (wraps sides & back cleanly, double-sided)
    const jacketBack = new THREE.Mesh(
      new THREE.CylinderGeometry(0.184, 0.156, 0.51, 28, 4, true, Math.PI * 0.25, Math.PI * 1.5),
      topMat,
    );
    jacketBack.position.y = 0.23;
    jacketBack.scale.set(1.0, 1.0, 0.72);
    jacketBack.castShadow = true;
    torso.add(jacketBack);

    // Clean front overshirt flaps + crisp folded collar
    for (const side of [-1, 1]) {
      const panel = new THREE.Mesh(new THREE.BoxGeometry(0.104, 0.49, 0.044), topMat);
      panel.position.set(side * 0.112, 0.228, 0.094);
      panel.rotation.y = side * -0.28;
      panel.castShadow = true;
      torso.add(panel);

      const collarTab = new THREE.Mesh(new THREE.BoxGeometry(0.054, 0.068, 0.018), topMat);
      collarTab.position.set(side * 0.068, 0.468, 0.104);
      collarTab.rotation.set(0.28, side * -0.35, side * -0.45);
      torso.add(collarTab);
    }

    const collarRim = new THREE.Mesh(
      new THREE.TorusGeometry(0.078, 0.018, 10, 22, Math.PI * 1.28),
      topMat,
    );
    collarRim.rotation.x = Math.PI / 2;
    collarRim.rotation.z = -Math.PI * 0.14;
    collarRim.position.set(0, 0.49, -0.012);
    torso.add(collarRim);

    const shoulderBar = new THREE.Mesh(
      new THREE.CapsuleGeometry(0.065, 0.305, 12, 20),
      topMat,
    );
    shoulderBar.rotation.z = Math.PI / 2;
    shoulderBar.position.y = 0.428;
    shoulderBar.scale.set(1, 1, 0.88);
    shoulderBar.castShadow = true;
    torso.add(shoulderBar);
  } else {
    // PARTNER B: Youthful square-neck fitted romantic blouse + pearl pendant + mini crossbody clutch
    const torsoProfile = [
      new THREE.Vector2(0.001, -0.02),
      new THREE.Vector2(0.112, 0.0),
      new THREE.Vector2(0.094, 0.12),
      new THREE.Vector2(0.122, 0.24),
      new THREE.Vector2(0.14, 0.335),
      new THREE.Vector2(0.132, 0.398),
      new THREE.Vector2(0.092, 0.422),
      new THREE.Vector2(0.044, 0.445),
    ];
    const chestGeo = new THREE.LatheGeometry(torsoProfile, 30);
    chestGeo.computeVertexNormals();
    const chest = new THREE.Mesh(chestGeo, topMat);
    chest.scale.set(1.0, 1.0, 0.67);
    chest.castShadow = true;
    torso.add(chest);

    // Smooth youthful collarbones & upper chest above square neckline
    const shoulderSkin = new THREE.Mesh(
      new THREE.CapsuleGeometry(0.046, 0.245, 12, 20),
      skinMat,
    );
    shoulderSkin.rotation.z = Math.PI / 2;
    shoulderSkin.position.y = 0.415;
    shoulderSkin.scale.set(1, 1, 0.8);
    shoulderSkin.castShadow = true;
    torso.add(shoulderSkin);

    // Soft scalloped square neckline trim
    const neckTrim = new THREE.Mesh(new THREE.TorusGeometry(0.118, 0.018, 12, 28), topMat);
    neckTrim.rotation.x = Math.PI / 2 + 0.12;
    neckTrim.scale.set(1.14, 0.72, 1.0);
    neckTrim.position.set(0, 0.372, 0.012);
    torso.add(neckTrim);

    // Dainty gold chain + tiny luminous freshwater pearl drop
    const chain1 = new THREE.CatmullRomCurve3([
      new THREE.Vector3(-0.046, 0.456, 0.022),
      new THREE.Vector3(-0.024, 0.42, 0.072),
      new THREE.Vector3(0, 0.406, 0.084),
      new THREE.Vector3(0.024, 0.42, 0.072),
      new THREE.Vector3(0.046, 0.456, 0.022),
    ]);
    torso.add(new THREE.Mesh(new THREE.TubeGeometry(chain1, 16, 0.0022, 6, false), goldMat));
    const pearlDrop = new THREE.Mesh(new THREE.SphereGeometry(0.0082, 10, 8), pearlMat);
    pearlDrop.position.set(0, 0.4, 0.088);
    torso.add(pearlDrop);

    // Cute mini quilted evening crossbody bag with delicate gold chain
    const clutch = new THREE.Mesh(new THREE.BoxGeometry(0.118, 0.086, 0.042), leatherMat);
    clutch.position.set(-0.168, 0.008, 0.015);
    clutch.rotation.z = 0.16;
    clutch.castShadow = true;
    torso.add(clutch);

    const clasp = new THREE.Mesh(new THREE.BoxGeometry(0.022, 0.012, 0.014), goldMat);
    clasp.position.set(-0.166, 0.016, 0.036);
    clasp.rotation.z = 0.16;
    torso.add(clasp);

    const strapCurve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(-0.17, 0.042, 0.015),
      new THREE.Vector3(-0.14, 0.24, -0.092),
      new THREE.Vector3(0.04, 0.445, -0.068),
      new THREE.Vector3(0.088, 0.435, 0.048),
      new THREE.Vector3(-0.025, 0.23, 0.104),
      new THREE.Vector3(-0.156, 0.042, 0.028),
    ]);
    torso.add(new THREE.Mesh(new THREE.TubeGeometry(strapCurve, 22, 0.003, 6, false), goldMat));
  }

  // Graceful neck
  const neck = new THREE.Group();
  neck.position.y = isA ? 0.5 : 0.455;
  torso.add(neck);

  const neckMesh = new THREE.Mesh(
    new THREE.CylinderGeometry(isA ? 0.037 : 0.032, isA ? 0.046 : 0.04, 0.112, 22),
    skinMat,
  );
  neckMesh.position.y = 0.05;
  neckMesh.castShadow = true;
  neck.add(neckMesh);

  // Youthful fresh oval-heart head proportions
  const head = new THREE.Group();
  head.position.y = 0.168;
  neck.add(head);

  const headScale = isA ? 0.78 : 0.75;
  const headProfile = isA
    ? [
        new THREE.Vector2(0.001, -0.14),
        new THREE.Vector2(0.046, -0.128),
        new THREE.Vector2(0.092, -0.082),
        new THREE.Vector2(0.114, -0.026),
        new THREE.Vector2(0.122, 0.034),
        new THREE.Vector2(0.116, 0.094),
        new THREE.Vector2(0.088, 0.142),
        new THREE.Vector2(0.034, 0.164),
        new THREE.Vector2(0.001, 0.167),
      ]
    : [
        new THREE.Vector2(0.001, -0.136),
        new THREE.Vector2(0.038, -0.126),
        new THREE.Vector2(0.086, -0.082),
        new THREE.Vector2(0.112, -0.024),
        new THREE.Vector2(0.12, 0.036),
        new THREE.Vector2(0.115, 0.096),
        new THREE.Vector2(0.084, 0.142),
        new THREE.Vector2(0.032, 0.162),
        new THREE.Vector2(0.001, 0.165),
      ];
  const craniumGeo = new THREE.LatheGeometry(headProfile, 34);
  craniumGeo.computeVertexNormals();
  const cranium = new THREE.Mesh(craniumGeo, skinMat);
  cranium.scale.set(headScale * 0.98, headScale * 1.01, headScale * 1.02);
  cranium.castShadow = true;
  head.add(cranium);

  // Ears + tiny gold pearl hoop earrings on Partner B
  for (const side of [-1, 1]) {
    const ear = new THREE.Mesh(new THREE.SphereGeometry(0.0185 * headScale, 12, 10), skinMat);
    ear.scale.set(0.42, 1.12, 0.76);
    ear.position.set(side * 0.116 * headScale, -0.006, -0.01 * headScale);
    head.add(ear);

    if (!isA) {
      const hoop = new THREE.Mesh(new THREE.TorusGeometry(0.0105, 0.0018, 8, 16), goldMat);
      hoop.position.set(side * 0.118 * headScale, -0.026, -0.004 * headScale);
      hoop.rotation.y = Math.PI / 2;
      head.add(hoop);
    }
  }

  // Cute refined youthful nose bridge & soft tip
  const noseBridge = new THREE.Mesh(
    new THREE.CapsuleGeometry(0.0074 * headScale, 0.038 * headScale, 6, 8),
    skinMat,
  );
  noseBridge.position.set(0, 0.002 * headScale, 0.12 * headScale);
  noseBridge.rotation.x = -0.2;
  head.add(noseBridge);

  const noseTip = new THREE.Mesh(new THREE.SphereGeometry(0.01 * headScale, 10, 8), skinMat);
  noseTip.scale.set(1.06, 0.78, 0.98);
  noseTip.position.set(0, -0.021 * headScale, 0.129 * headScale);
  head.add(noseTip);

  for (const side of [-1, 1]) {
    const wing = new THREE.Mesh(new THREE.SphereGeometry(0.0056 * headScale, 8, 6), skinMat);
    wing.position.set(side * 0.0096 * headScale, -0.024 * headScale, 0.122 * headScale);
    head.add(wing);
  }

  // Soft youthful Cupid's bow lips with warm upturned smile
  const upperLipPts: Array<[number, number, number]> = [
    [-0.025 * headScale, -0.059 * headScale, 0.106 * headScale],
    [-0.011 * headScale, -0.056 * headScale, 0.117 * headScale],
    [0, -0.059 * headScale, 0.118 * headScale],
    [0.011 * headScale, -0.056 * headScale, 0.117 * headScale],
    [0.025 * headScale, -0.059 * headScale, 0.106 * headScale],
  ];
  head.add(createArchStrand(upperLipPts, 0.004 * headScale, lipMat));

  const lowerLipPts: Array<[number, number, number]> = [
    [-0.021 * headScale, -0.062 * headScale, 0.107 * headScale],
    [0, -0.069 * headScale, 0.118 * headScale],
    [0.021 * headScale, -0.062 * headScale, 0.107 * headScale],
  ];
  head.add(createArchStrand(lowerLipPts, (isA ? 0.0046 : 0.0056) * headScale, lipMat));

  // Bright, clear, expressive youthful eyes (NO aged dark eye sockets!)
  const eyelids: THREE.Mesh[] = [];
  const brows: THREE.Mesh[] = [];
  for (const side of [-1, 1]) {
    const eyeX = side * 0.043 * headScale;
    const eyeY = 0.015 * headScale;
    const eyeZ = 0.108 * headScale;

    const sclera = new THREE.Mesh(new THREE.SphereGeometry(0.0165 * headScale, 14, 12), scleraMat);
    sclera.scale.set(1.18, 0.84, 0.56);
    sclera.position.set(eyeX, eyeY, eyeZ + 0.002 * headScale);
    head.add(sclera);

    // Slightly larger bright youthful radial painted iris
    const iris = new THREE.Mesh(new THREE.CircleGeometry(0.0108 * headScale, 20), irisMat);
    iris.position.set(eyeX, eyeY, eyeZ + 0.0116 * headScale);
    head.add(iris);

    // Twin delicate bright catchlights for lively young eyes
    const glintMain = new THREE.Mesh(new THREE.SphereGeometry(0.0026 * headScale, 8, 6), catchlightMat);
    glintMain.position.set(eyeX + 0.0034 * headScale, eyeY + 0.0034 * headScale, eyeZ + 0.013 * headScale);
    head.add(glintMain);

    const glintSub = new THREE.Mesh(new THREE.SphereGeometry(0.0014 * headScale, 6, 5), catchlightMat);
    glintSub.position.set(eyeX - 0.003 * headScale, eyeY - 0.003 * headScale, eyeZ + 0.0128 * headScale);
    head.add(glintSub);

    // Clean crisp almond upper lash line (+ delicate outer curl on Partner B)
    const lashPts: Array<[number, number, number]> = [
      [eyeX - side * 0.017 * headScale, eyeY + 0.001 * headScale, eyeZ + 0.005 * headScale],
      [eyeX, eyeY + 0.012 * headScale, eyeZ + 0.0118 * headScale],
      [
        eyeX + side * (isA ? 0.017 : 0.022) * headScale,
        eyeY + (isA ? 0.001 : 0.005) * headScale,
        eyeZ + 0.004 * headScale,
      ],
    ];
    head.add(createArchStrand(lashPts, (isA ? 0.002 : 0.0024) * headScale, browMat));

    // Blinking upper eyelid
    const lid = new THREE.Mesh(new THREE.SphereGeometry(0.0185 * headScale, 12, 10), skinMat);
    lid.scale.set(1.2, 0.06, 0.64);
    lid.position.set(eyeX, eyeY + 0.011 * headScale, eyeZ + 0.003 * headScale);
    head.add(lid);
    eyelids.push(lid);

    // Soft straight-gentle youthful eyebrow (exact height matched to MuseumViewport)
    const browY = isA ? 0.0362 : 0.0348;
    const browPts: Array<[number, number, number]> = [
      [side * -0.019 * headScale, -0.001 * headScale, 0],
      [side * 0.002 * headScale, 0.0032 * headScale, 0.004 * headScale],
      [side * 0.022 * headScale, -0.0025 * headScale, -0.004 * headScale],
    ];
    const brow = createArchStrand(browPts, (isA ? 0.0035 : 0.0026) * headScale, browMat);
    brow.position.set(eyeX, browY, eyeZ + 0.008 * headScale);
    head.add(brow);
    brows.push(brow);
  }

  // HIGH-CRAFT FEATHERED HAIR-CARD HAIRSTYLES (tangent to skull, wispy alpha tips!)
  const headOrigin = new THREE.Vector3(0, 0.02 * headScale, -0.01 * headScale);
  let hairBack: THREE.Group | null = null;

  if (isA) {
    // Partner A: Stylish youthful textured fluffy two-block fringe haircut
    const scalpCap = new THREE.Mesh(
      new THREE.SphereGeometry(0.126 * headScale, 28, 22),
      hairBaseMat,
    );
    scalpCap.position.set(0, 0.048 * headScale, -0.02 * headScale);
    scalpCap.scale.set(1.01, 0.94, 1.05);
    scalpCap.castShadow = true;
    head.add(scalpCap);

    // Tapered sleek back fade blending into skull
    const napeFade = new THREE.Mesh(
      new THREE.CapsuleGeometry(0.088 * headScale, 0.056 * headScale, 8, 16),
      hairBaseMat,
    );
    napeFade.position.set(0, -0.02 * headScale, -0.068 * headScale);
    napeFade.scale.set(1.05, 1.0, 0.68);
    head.add(napeFade);

    // Fluffy textured airy middle-part / curtain fringe locks across forehead & crown
    const fringeAngles = [-0.88, -0.66, -0.45, -0.25, -0.08, 0.08, 0.25, 0.45, 0.66, 0.88];
    fringeAngles.forEach((ang, i) => {
      const sideSign = ang < 0 ? -1 : 1;
      const absA = Math.abs(ang);
      const startX = ang * 0.045 * headScale;
      const midX = Math.sin(ang * 1.15) * 0.126 * headScale;
      const tipX = Math.sin(ang * 1.25) * 0.132 * headScale + sideSign * (0.012 + (i % 2) * 0.006) * headScale;
      const tipY = absA < 0.35 ? 0.048 * headScale : (0.01 - absA * 0.045) * headScale;
      const tipZ = Math.cos(ang * 1.2) * 0.126 * headScale;
      head.add(
        createHairCardStrip(
          [
            [startX, 0.168 * headScale, -0.01 * headScale],
            [midX * 0.72, 0.152 * headScale, Math.cos(ang) * 0.106 * headScale],
            [midX, 0.104 * headScale, Math.cos(ang * 1.1) * 0.128 * headScale],
            [tipX, tipY, tipZ],
          ],
          (0.056 + (i % 2) * 0.014) * headScale,
          hairCardMat,
          headOrigin,
          (t) => 0.78 + Math.sin(t * Math.PI) * 0.35 - t * 0.25,
          0.01 * headScale,
        ),
      );
    });

    // Sweeping back & side layered texture cards wrapping cleanly around crown to nape
    for (let i = 0; i < 12; i++) {
      const ang = (i / 11) * Math.PI * 1.38 + Math.PI * 0.31; // wraps left -> back -> right
      const sx = Math.cos(ang) * 0.032 * headScale;
      const sz = -Math.sin(ang) * 0.032 * headScale;
      const mx = Math.cos(ang) * 0.128 * headScale;
      const mz = -Math.sin(ang) * 0.132 * headScale;
      const tx = Math.cos(ang) * 0.118 * headScale;
      const tz = -Math.sin(ang) * 0.118 * headScale;
      head.add(
        createHairCardStrip(
          [
            [sx, 0.164 * headScale, sz],
            [mx * 0.85, 0.124 * headScale, mz * 0.88],
            [mx, 0.038 * headScale, mz],
            [tx, -0.072 * headScale - (i % 2) * 0.018 * headScale, tz],
          ],
          0.074 * headScale,
          hairCardMat,
          headOrigin,
          (t) => 0.82 + Math.sin(t * Math.PI) * 0.34,
          0.01 * headScale,
        ),
      );
    }
  } else {
    // Partner B: Glossy voluminous layered soft-wave hair + airy wispy curtain bangs + pearl hair clip
    const crownCap = new THREE.Mesh(
      new THREE.SphereGeometry(0.128 * headScale, 28, 22),
      hairBaseMat,
    );
    crownCap.position.set(0, 0.048 * headScale, -0.02 * headScale);
    crownCap.scale.set(1.04, 0.98, 1.07);
    crownCap.castShadow = true;
    head.add(crownCap);

    // Cute delicate airy wispy see-through bangs softening forehead
    for (let i = -3; i <= 3; i++) {
      const n = i / 3; // -1 .. +1
      const tipY = (0.046 + Math.abs(n) * 0.012 - (Math.abs(i) % 2) * 0.006) * headScale;
      head.add(
        createHairCardStrip(
          [
            [n * 0.028 * headScale, 0.162 * headScale, 0.03 * headScale],
            [n * 0.048 * headScale, 0.132 * headScale, 0.104 * headScale],
            [n * 0.064 * headScale, 0.088 * headScale, 0.125 * headScale],
            [n * 0.076 * headScale, tipY, 0.122 * headScale],
          ],
          0.038 * headScale,
          hairCardMat,
          headOrigin,
          (t) => 0.9 - t * 0.32,
          0.007 * headScale,
        ),
      );
    }

    // Long face-framing layered cheek/collarbone waves sweeping softly forward over shoulders
    for (const side of [-1, 1]) {
      for (let layer = 0; layer < 3; layer++) {
        const zOff = (0.068 - layer * 0.032) * headScale;
        const w = (0.056 + layer * 0.014) * headScale;
        const len = 0.25 + layer * 0.085;
        head.add(
          createHairCardStrip(
            [
              [side * (0.02 + layer * 0.02) * headScale, 0.16 * headScale, zOff * 0.45],
              [side * (0.112 + layer * 0.01) * headScale, 0.075 * headScale, zOff + 0.025 * headScale],
              [side * (0.136 + layer * 0.008) * headScale, -0.06, zOff * 0.85],
              [side * (0.122 + layer * 0.012) * headScale, -len * 0.72, zOff * 0.72 + 0.016],
              [side * (0.14 + layer * 0.008) * headScale, -len, zOff * 0.55],
            ],
            w,
            hairCardMat,
            headOrigin,
            (t) => 0.84 + Math.sin(t * Math.PI) * 0.34,
            0.011 * headScale,
          ),
        );
      }
    }

    // Chic tiny gold pearl hairpin above left temple
    for (let p = 0; p < 3; p++) {
      const gem = new THREE.Mesh(new THREE.SphereGeometry(0.0052, 8, 6), pearlMat);
      gem.position.set(
        (-0.082 - p * 0.011) * headScale,
        (0.095 - p * 0.009) * headScale,
        (0.088 - p * 0.008) * headScale,
      );
      head.add(gem);
    }

    // Lush multi-layer cascading glossy waves at back (attached to hairBack for lively secondary bounce!)
    hairBack = new THREE.Group();
    hairBack.position.set(0, 0.04 * headScale, -0.036 * headScale);
    head.add(hairBack);

    const backOrigin = new THREE.Vector3(0, -0.08, 0.08);
    // Solid soft inner core mass preventing any see-through bald gap from front/side
    const innerVolume = new THREE.Mesh(
      new THREE.CapsuleGeometry(0.112 * headScale, 0.32, 10, 18),
      hairBaseMat,
    );
    innerVolume.scale.set(1.26, 1.0, 0.44);
    innerVolume.position.set(0, -0.22, -0.068 * headScale);
    innerVolume.castShadow = true;
    hairBack.add(innerVolume);

    // Outer & inner overlapping feathered wave ribbons fanning across full width
    for (let layer = 0; layer < 2; layer++) {
      const count = layer === 0 ? 11 : 10;
      const zBase = layer === 0 ? -0.048 : -0.068;
      for (let i = 0; i < count; i++) {
        const norm = (i / (count - 1)) * 2 - 1;
        const arch = Math.cos(norm * Math.PI * 0.5);
        const len = (layer === 0 ? 0.38 : 0.48) + arch * 0.1 + ((i + layer) % 2) * 0.025;
        const waveSide = ((i + layer) % 2 === 0 ? 1 : -1) * 0.02;
        const x0 = norm * 0.1 * headScale;
        const x1 = norm * 0.15 * headScale + waveSide * 0.35;
        const x2 = norm * 0.178 * headScale - waveSide * 0.4;
        const x3 = norm * 0.19 * headScale + waveSide * 0.3;
        const z = zBase - arch * 0.045;

        hairBack.add(
          createHairCardStrip(
            [
              [x0, 0.08, z * 0.55],
              [x1, -len * 0.32, z - 0.015],
              [x2, -len * 0.68, z + 0.014],
              [x3, -len, z - 0.026],
            ],
            (layer === 0 ? 0.082 : 0.09) * headScale,
            hairCardMat,
            backOrigin,
            (t) => 0.8 + Math.sin(t * Math.PI) * 0.45,
            0.012 * headScale,
          ),
        );
      }
    }
  }

  // Seamless anatomical arms with rolled sleeves / romantic puff sleeves & jewelry
  function buildArm(side: -1 | 1) {
    const shoulder = new THREE.Group();
    shoulder.position.set(side * (isA ? 0.212 : 0.17), isA ? 0.422 : 0.402, 0);
    torso.add(shoulder);

    const sCap = new THREE.Mesh(
      new THREE.SphereGeometry(isA ? 0.052 : 0.038, 14, 12),
      isA ? topMat : skinMat,
    );
    shoulder.add(sCap);

    const upperArm = new THREE.Mesh(
      new THREE.CapsuleGeometry(isA ? 0.045 : 0.032, 0.222, 10, 16),
      isA ? topMat : skinMat,
    );
    upperArm.position.y = -0.126;
    upperArm.castShadow = true;
    shoulder.add(upperArm);

    // Cute soft puff short sleeve on Partner B
    if (!isA) {
      const puff = new THREE.Mesh(new THREE.SphereGeometry(0.056, 16, 12), topMat);
      puff.scale.set(0.95, 1.24, 0.94);
      puff.position.set(side * 0.008, -0.058, 0);
      puff.castShadow = true;
      shoulder.add(puff);
    }

    const elbow = new THREE.Group();
    elbow.position.y = -0.256;
    shoulder.add(elbow);

    const eCap = new THREE.Mesh(
      new THREE.SphereGeometry(isA ? 0.038 : 0.028, 12, 10),
      isA ? topMat : skinMat,
    );
    elbow.add(eCap);

    const forearm = new THREE.Mesh(
      new THREE.CapsuleGeometry(isA ? 0.035 : 0.026, 0.208, 10, 16),
      isA ? topMat : skinMat,
    );
    forearm.position.y = -0.11;
    forearm.castShadow = true;
    elbow.add(forearm);

    if (isA) {
      const cuff = new THREE.Mesh(new THREE.TorusGeometry(0.036, 0.011, 10, 18), topMat);
      cuff.rotation.x = Math.PI / 2;
      cuff.position.y = -0.194;
      elbow.add(cuff);

      const wrist = new THREE.Mesh(new THREE.CylinderGeometry(0.025, 0.027, 0.044, 14), skinMat);
      wrist.position.y = -0.22;
      elbow.add(wrist);

      if (side === -1) {
        const band = new THREE.Mesh(new THREE.TorusGeometry(0.027, 0.0046, 8, 16), leatherMat);
        band.rotation.x = Math.PI / 2;
        band.position.y = -0.222;
        elbow.add(band);
        const dial = new THREE.Mesh(new THREE.CylinderGeometry(0.013, 0.013, 0.006, 14), silverMat);
        dial.rotation.z = Math.PI / 2;
        dial.position.set(-0.03, -0.222, 0.004);
        elbow.add(dial);
      }
    } else if (side === 1) {
      const bracelet = new THREE.Mesh(new THREE.TorusGeometry(0.027, 0.0032, 8, 16), goldMat);
      bracelet.rotation.x = Math.PI / 2;
      bracelet.position.y = -0.212;
      elbow.add(bracelet);
    }

    const hand = new THREE.Group();
    hand.position.y = -0.242;
    elbow.add(hand);

    const palm = new THREE.Mesh(new THREE.CapsuleGeometry(0.023, 0.026, 6, 10), skinMat);
    palm.scale.set(1.02, 1.0, 0.52);
    palm.position.y = -0.022;
    hand.add(palm);

    const fingers = new THREE.Mesh(new THREE.CapsuleGeometry(0.018, 0.028, 6, 10), skinMat);
    fingers.scale.set(1.06, 0.92, 0.5);
    fingers.position.set(0, -0.054, 0.006);
    fingers.rotation.x = 0.22;
    hand.add(fingers);

    const thumb = new THREE.Mesh(new THREE.CapsuleGeometry(0.008, 0.023, 6, 8), skinMat);
    thumb.position.set(side * -0.026, -0.026, 0.012);
    thumb.rotation.z = side * 0.44;
    thumb.rotation.x = -0.18;
    hand.add(thumb);

    const anchor = new THREE.Group();
    anchor.position.y = -0.034;
    hand.add(anchor);

    return { shoulder, elbow, hand, anchor };
  }

  const leftA = buildArm(-1);
  const rightA = buildArm(1);

  // Contoured anatomical legs (Partner A: relaxed-straight jeans | Partner B: slender bare legs + white crew socks!)
  const thighProfile = isA
    ? [
        new THREE.Vector2(0.072, -0.43 * scaleHeight),
        new THREE.Vector2(0.08, -0.31 * scaleHeight),
        new THREE.Vector2(0.088, -0.16 * scaleHeight),
        new THREE.Vector2(0.086, -0.03 * scaleHeight),
        new THREE.Vector2(0.001, 0.0),
      ]
    : [
        new THREE.Vector2(0.052, -0.43 * scaleHeight),
        new THREE.Vector2(0.06, -0.28 * scaleHeight),
        new THREE.Vector2(0.074, -0.12 * scaleHeight),
        new THREE.Vector2(0.076, -0.02 * scaleHeight),
        new THREE.Vector2(0.001, 0.0),
      ];
  const shinProfile = isA
    ? [
        new THREE.Vector2(0.001, -0.37 * scaleHeight),
        new THREE.Vector2(0.07, -0.36 * scaleHeight),
        new THREE.Vector2(0.078, -0.22 * scaleHeight),
        new THREE.Vector2(0.08, -0.1 * scaleHeight),
        new THREE.Vector2(0.072, 0.0),
      ]
    : [
        new THREE.Vector2(0.001, -0.37 * scaleHeight),
        new THREE.Vector2(0.036, -0.36 * scaleHeight),
        new THREE.Vector2(0.044, -0.25 * scaleHeight),
        new THREE.Vector2(0.056, -0.13 * scaleHeight),
        new THREE.Vector2(0.05, 0.0),
      ];
  const thighGeo = new THREE.LatheGeometry(thighProfile, 22);
  thighGeo.computeVertexNormals();
  const shinGeo = new THREE.LatheGeometry(shinProfile, 22);
  shinGeo.computeVertexNormals();

  const legMat = isA ? pantsMat : skinMat;

  function buildLeg(side: -1 | 1) {
    const hipJoint = new THREE.Group();
    hipJoint.position.set(side * (isA ? 0.09 : 0.082), -0.03, 0);
    hips.add(hipJoint);

    const thigh = new THREE.Mesh(thighGeo, legMat);
    thigh.scale.set(1.0, 1.0, 0.94);
    thigh.castShadow = true;
    hipJoint.add(thigh);

    const kneeJoint = new THREE.Group();
    kneeJoint.position.y = -0.425 * scaleHeight;
    hipJoint.add(kneeJoint);

    const kneeCap = new THREE.Mesh(
      new THREE.SphereGeometry(isA ? 0.07 : 0.05, 14, 12),
      legMat,
    );
    kneeJoint.add(kneeCap);

    const shin = new THREE.Mesh(shinGeo, legMat);
    shin.scale.set(1.0, 1.0, 0.96);
    shin.castShadow = true;
    kneeJoint.add(shin);

    if (isA) {
      const hem = new THREE.Mesh(new THREE.TorusGeometry(0.07, 0.008, 8, 18), pantsMat);
      hem.rotation.x = Math.PI / 2;
      hem.position.y = -0.352 * scaleHeight;
      kneeJoint.add(hem);
    } else {
      // Cute crisp white crew ankle socks above sneakers
      const sock = new THREE.Mesh(
        new THREE.CylinderGeometry(0.041, 0.038, 0.095, 16),
        sockMat,
      );
      sock.position.y = -0.312 * scaleHeight;
      kneeJoint.add(sock);
      const sockRim = new THREE.Mesh(new THREE.TorusGeometry(0.041, 0.006, 8, 16), sockMat);
      sockRim.rotation.x = Math.PI / 2;
      sockRim.position.y = -0.268 * scaleHeight;
      kneeJoint.add(sockRim);
    }

    const foot = new THREE.Group();
    foot.position.set(0, -0.365 * scaleHeight, 0);
    kneeJoint.add(foot);

    // Modern clean white platform-minimalist designer sneakers
    const sneaker = new THREE.Mesh(new THREE.CapsuleGeometry(0.048, 0.122, 10, 14), shoeMat);
    sneaker.rotation.x = Math.PI / 2;
    sneaker.scale.set(1.06, 1.0, 0.64);
    sneaker.position.set(0, -0.01, 0.048);
    sneaker.castShadow = true;
    foot.add(sneaker);

    const heelTab = new THREE.Mesh(new THREE.BoxGeometry(0.062, 0.032, 0.018), shoeAccentMat);
    heelTab.position.set(0, 0.006, -0.044);
    foot.add(heelTab);

    const laces = new THREE.Mesh(new THREE.BoxGeometry(0.048, 0.011, 0.072), soleMat);
    laces.position.set(0, 0.022, 0.036);
    laces.rotation.x = 0.24;
    foot.add(laces);

    const sole = new THREE.Mesh(
      new THREE.BoxGeometry(0.116, isA ? 0.026 : 0.032, 0.228),
      soleMat,
    );
    sole.position.set(0, -0.044, 0.044);
    foot.add(sole);

    return { hipJoint, kneeJoint, foot };
  }

  const leftL = buildLeg(-1);
  const rightL = buildLeg(1);

  return {
    root,
    hips,
    torso,
    neck,
    head,
    leftArm: leftA.shoulder,
    rightArm: rightA.shoulder,
    leftForearm: leftA.elbow,
    rightForearm: rightA.elbow,
    leftHand: leftA.hand,
    rightHand: rightA.hand,
    leftLeg: leftL.hipJoint,
    rightLeg: rightL.hipJoint,
    leftShin: leftL.kneeJoint,
    rightShin: rightL.kneeJoint,
    leftFoot: leftL.foot,
    rightFoot: rightL.foot,
    leftLid: eyelids[0],
    rightLid: eyelids[1],
    leftBrow: brows[0],
    rightBrow: brows[1],
    hairBack,
    handAnchorRight: rightA.anchor,
    handAnchorLeft: leftA.anchor,
    shadow,
  };
}
