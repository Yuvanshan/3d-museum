import * as THREE from 'three';
import { MemoryPhoto } from '../types/museum';
import {
  createBrushedMetalBump,
  createBurgundyWallPBR,
  createCaptionPlaqueTexture,
  createCarpetPBR,
  createDustMoteTexture,
  createEnvelopeTexture,
  createFittedPhotoTexture,
  createGlowHaloTexture,
  createMarbleFloorPBR,
  createPlaqueTexture,
  createSoftBeamTexture,
  createWalnutWoodPBR,
} from './textures';

export interface FrameAnchor {
  index: number;
  photo: MemoryPhoto;
  wallSide: 'left' | 'right';
  worldZ: number;
  frameCenter: THREE.Vector3;
  cameraPosition: THREE.Vector3;
  cameraTarget: THREE.Vector3;
  coupleStopZ: number;
  hitMesh: THREE.Mesh;
  photoMaterial: THREE.MeshStandardMaterial;
  photoTexture: THREE.Texture;
}

export interface CandleFlame {
  flame: THREE.Mesh;
  core: THREE.Mesh;
  halo: THREE.Sprite;
  baseScale: number;
  phase: number;
}

export interface PetalParticle {
  x: number;
  y: number;
  z: number;
  speedY: number;
  driftX: number;
  driftZ: number;
  rotX: number;
  rotY: number;
  rotZ: number;
  scale: number;
  phase: number;
}

export interface DustMotesRig {
  points: THREE.Points;
  basePositions: Float32Array;
  phases: Float32Array;
}

export interface BuiltMuseum {
  group: THREE.Group;
  frames: FrameAnchor[];
  candleFlames: CandleFlame[];
  petalsMesh: THREE.InstancedMesh;
  petals: PetalParticle[];
  dustMotes: DustMotesRig;
  letterHitMesh: THREE.Mesh;
  letterWorldAnchor: THREE.Vector3;
  screenWorldCenter: THREE.Vector3;
  envelopeGroup: THREE.Group;
  disposables: Array<{ dispose: () => void }>;
}

export const HALL_WIDTH = 10.6;
export const HALL_HEIGHT = 5.6;
export const HALL_START_Z = 9.8;
export const DOOR_Z = -34.0;
export const FINALE_BACK_Z = -51.4;
export const FINALE_WIDTH = 11.4;

export function buildMuseumArchitecture(
  photos: MemoryPhoto[],
  museumTitle: string,
  maxAnisotropy: number,
  isSoftwareGl: boolean,
  onTextureReady?: () => void,
): BuiltMuseum {
  const group = new THREE.Group();
  const disposables: Array<{ dispose: () => void }> = [];

  const track = <T extends { dispose: () => void }>(res: T): T => {
    disposables.push(res);
    return res;
  };

  // Multi-channel PBR textures
  const marblePBR = createMarbleFloorPBR(maxAnisotropy);
  track(marblePBR.map);
  track(marblePBR.roughnessMap);
  track(marblePBR.bumpMap);

  const burgundyPBR = createBurgundyWallPBR(maxAnisotropy);
  track(burgundyPBR.map);
  track(burgundyPBR.bumpMap);
  track(burgundyPBR.roughnessMap);

  const carpetPBR = createCarpetPBR(maxAnisotropy);
  track(carpetPBR.map);
  track(carpetPBR.bumpMap);
  track(carpetPBR.roughnessMap);

  const walnutPBR = createWalnutWoodPBR(maxAnisotropy);
  track(walnutPBR.map);
  track(walnutPBR.bumpMap);
  track(walnutPBR.roughnessMap);

  const brushedBrassBump = track(createBrushedMetalBump(maxAnisotropy));
  const glowTex = track(createGlowHaloTexture('255, 206, 128'));
  const pinkGlowTex = track(createGlowHaloTexture('255, 214, 228'));
  const beamTex = track(createSoftBeamTexture());
  const dustTex = track(createDustMoteTexture());
  const envelopeTex = track(createEnvelopeTexture(maxAnisotropy));
  const plaqueTex = track(createPlaqueTexture(museumTitle || 'THE MUSEUM OF US', maxAnisotropy));
  const finalePlaqueTex = track(createPlaqueTexture('ONE LAST QUESTION', maxAnisotropy));

  // Physically calibrated dark obsidian museum materials
  const floorMat = track(
    new THREE.MeshPhysicalMaterial({
      map: marblePBR.map,
      roughnessMap: marblePBR.roughnessMap,
      bumpMap: marblePBR.bumpMap,
      bumpScale: 0.009,
      roughness: 0.34,
      metalness: 0.12,
      envMapIntensity: 1.75,
      clearcoat: isSoftwareGl ? 0.65 : 1.0,
      clearcoatRoughness: 0.06,
    }),
  );

  const wallMat = track(
    new THREE.MeshStandardMaterial({
      map: burgundyPBR.map,
      bumpMap: burgundyPBR.bumpMap,
      bumpScale: 0.032,
      roughnessMap: burgundyPBR.roughnessMap,
      roughness: 0.86,
      metalness: 0.02,
    }),
  );

  const darkWallMat = track(
    new THREE.MeshStandardMaterial({
      color: '#0e0e13',
      bumpMap: burgundyPBR.bumpMap,
      bumpScale: 0.02,
      roughness: 0.88,
      metalness: 0.04,
    }),
  );

  const walnutMat = track(
    new THREE.MeshPhysicalMaterial({
      map: walnutPBR.map,
      bumpMap: walnutPBR.bumpMap,
      bumpScale: 0.018,
      roughnessMap: walnutPBR.roughnessMap,
      roughness: 0.48,
      metalness: 0.06,
      clearcoat: 0.44,
      clearcoatRoughness: 0.3,
    }),
  );

  const goldMat = track(
    new THREE.MeshStandardMaterial({
      color: '#cfa960',
      bumpMap: brushedBrassBump,
      bumpScale: 0.008,
      roughness: 0.22,
      metalness: 0.92,
    }),
  );

  const brassMat = track(
    new THREE.MeshStandardMaterial({
      color: '#ab843e',
      bumpMap: brushedBrassBump,
      bumpScale: 0.01,
      roughness: 0.3,
      metalness: 0.88,
    }),
  );

  // Smoked obsidian-bronze architectural trim (baseboards, dado, caps, plinths)
  const creamTrimMat = track(
    new THREE.MeshPhysicalMaterial({
      color: '#201c22',
      roughness: 0.56,
      metalness: 0.14,
      clearcoat: 0.22,
    }),
  );

  // Warm museum rag mat board strictly framing each photograph for crisp contrast
  const photoMatBoardMat = track(
    new THREE.MeshStandardMaterial({
      color: '#f2ece2',
      roughness: 0.86,
      metalness: 0.0,
    }),
  );

  const ceilingMat = track(
    new THREE.MeshStandardMaterial({
      color: '#0b0a0f',
      roughness: 0.96,
      metalness: 0.0,
    }),
  );

  const lightStripMat = track(
    new THREE.MeshBasicMaterial({
      color: '#fff2d8',
    }),
  );

  const frostedGlassMat = track(
    new THREE.MeshPhysicalMaterial({
      color: '#fff5e2',
      emissive: '#ffd99c',
      emissiveIntensity: 0.85,
      roughness: 0.22,
      metalness: 0.0,
    }),
  );

  const glazingMat = track(
    new THREE.MeshPhysicalMaterial({
      color: '#ffffff',
      transparent: true,
      opacity: 0.075,
      roughness: 0.06,
      metalness: 0.05,
      clearcoat: 1.0,
      clearcoatRoughness: 0.06,
      depthWrite: false,
    }),
  );

  // 1. GRAND CALACATTA MARBLE FLOOR
  const totalLen = HALL_START_Z - FINALE_BACK_Z + 1.2;
  const floor = new THREE.Mesh(track(new THREE.PlaneGeometry(FINALE_WIDTH + 1.2, totalLen)), floorMat);
  floor.rotation.x = -Math.PI / 2;
  floor.position.set(0, 0, (HALL_START_Z + FINALE_BACK_Z) / 2);
  floor.receiveShadow = true;
  group.add(floor);

  // Subtle inlaid antique-brass gallery runner lines guiding the eye down the hall
  const hallLen = HALL_START_Z - DOOR_Z;
  const hallCenterZ = (HALL_START_Z + DOOR_Z) / 2;
  const floorStripGeo = track(new THREE.PlaneGeometry(0.05, hallLen - 1));
  for (const fx of [-2.4, 2.4]) {
    const fStrip = new THREE.Mesh(floorStripGeo, goldMat);
    fStrip.rotation.x = -Math.PI / 2;
    fStrip.position.set(fx, 0.008, hallCenterZ);
    group.add(fStrip);
  }

  // 2. GALLERY HALLWAY WALLS, WAINSCOTING & DADO RAILS
  const sideWallGeo = track(new THREE.BoxGeometry(0.4, HALL_HEIGHT, hallLen));

  const leftWall = new THREE.Mesh(sideWallGeo, wallMat);
  leftWall.position.set(-HALL_WIDTH / 2 - 0.2, HALL_HEIGHT / 2, hallCenterZ);
  leftWall.receiveShadow = true;
  group.add(leftWall);

  const rightWall = new THREE.Mesh(sideWallGeo, wallMat);
  rightWall.position.set(HALL_WIDTH / 2 + 0.2, HALL_HEIGHT / 2, hallCenterZ);
  rightWall.receiveShadow = true;
  group.add(rightWall);

  // Back wall behind opening scene with subtle decorative paneling
  const backWall = new THREE.Mesh(track(new THREE.BoxGeometry(HALL_WIDTH + 1, HALL_HEIGHT, 0.4)), wallMat);
  backWall.position.set(0, HALL_HEIGHT / 2, HALL_START_Z + 0.2);
  group.add(backWall);

  // Baseboards, Dado Rail (chair rail), and Crown Moldings
  const baseboardGeo = track(new THREE.BoxGeometry(0.22, 0.28, hallLen));
  const dadoGeo = track(new THREE.BoxGeometry(0.14, 0.09, hallLen));
  const crownGeo = track(new THREE.BoxGeometry(0.32, 0.24, hallLen));
  for (const side of [-1, 1]) {
    const wallEdgeX = side * (HALL_WIDTH / 2 - 0.03);
    const bb = new THREE.Mesh(baseboardGeo, creamTrimMat);
    bb.position.set(wallEdgeX, 0.14, hallCenterZ);
    group.add(bb);

    const bbGold = new THREE.Mesh(track(new THREE.BoxGeometry(0.24, 0.04, hallLen)), goldMat);
    bbGold.position.set(wallEdgeX, 0.29, hallCenterZ);
    group.add(bbGold);

    // Lower walnut/burgundy wainscoting dado rail below frames
    const dado = new THREE.Mesh(dadoGeo, creamTrimMat);
    dado.position.set(wallEdgeX, 0.72, hallCenterZ);
    group.add(dado);
    const dadoGold = new THREE.Mesh(track(new THREE.BoxGeometry(0.16, 0.028, hallLen)), goldMat);
    dadoGold.position.set(wallEdgeX, 0.77, hallCenterZ);
    group.add(dadoGold);

    const cr = new THREE.Mesh(crownGeo, creamTrimMat);
    cr.position.set(wallEdgeX, HALL_HEIGHT - 0.14, hallCenterZ);
    group.add(cr);
    const crGold = new THREE.Mesh(track(new THREE.BoxGeometry(0.36, 0.06, hallLen)), goldMat);
    crGold.position.set(wallEdgeX, HALL_HEIGHT - 0.28, hallCenterZ);
    group.add(crGold);
  }

  // Architectural Stepped Pilasters, Warm Wall Sconces & Ceiling Beams
  const pilasterGeo = track(new THREE.BoxGeometry(0.3, HALL_HEIGHT, 0.38));
  const pilasterBaseGeo = track(new THREE.BoxGeometry(0.4, 0.44, 0.5));
  const pilasterCapGeo = track(new THREE.BoxGeometry(0.42, 0.2, 0.52));
  const pilasterZs = [6.4, 0.2, -5.8, -11.8, -17.8, -23.8, -29.8];
  const sconceBackGeo = track(new THREE.CylinderGeometry(0.08, 0.08, 0.04, 14));
  const sconceGlobeGeo = track(new THREE.SphereGeometry(0.095, 14, 12));

  pilasterZs.forEach((pz) => {
    for (const side of [-1, 1]) {
      const px = side * (HALL_WIDTH / 2 - 0.08);
      const p = new THREE.Mesh(pilasterGeo, walnutMat);
      p.position.set(px, HALL_HEIGHT / 2, pz);
      group.add(p);

      const base = new THREE.Mesh(pilasterBaseGeo, creamTrimMat);
      base.position.set(px, 0.22, pz);
      group.add(base);

      const strip = new THREE.Mesh(track(new THREE.BoxGeometry(0.045, HALL_HEIGHT - 0.72, 0.06)), goldMat);
      strip.position.set(side * (HALL_WIDTH / 2 - 0.23), HALL_HEIGHT / 2 + 0.08, pz);
      group.add(strip);

      const cap = new THREE.Mesh(pilasterCapGeo, creamTrimMat);
      cap.position.set(px, HALL_HEIGHT - 0.36, pz);
      group.add(cap);

      // Subtle frosted amber glass wall sconce mounted on pilaster
      const sBack = new THREE.Mesh(sconceBackGeo, brassMat);
      sBack.rotation.z = Math.PI / 2;
      sBack.position.set(side * (HALL_WIDTH / 2 - 0.25), 2.95, pz);
      group.add(sBack);

      const globe = new THREE.Mesh(sconceGlobeGeo, frostedGlassMat);
      globe.scale.set(1, 1.32, 1);
      globe.position.set(side * (HALL_WIDTH / 2 - 0.34), 3.06, pz);
      group.add(globe);

      const sHalo = new THREE.Sprite(
        track(
          new THREE.SpriteMaterial({
            map: glowTex,
            transparent: true,
            opacity: 0.32,
            depthWrite: false,
            blending: THREE.AdditiveBlending,
          }),
        ),
      );
      sHalo.scale.set(1.25, 1.25, 1);
      sHalo.position.set(side * (HALL_WIDTH / 2 - 0.36), 3.06, pz);
      group.add(sHalo);
    }

    // Overhead dark coffered ceiling beam with gold fillet
    const beam = new THREE.Mesh(track(new THREE.BoxGeometry(HALL_WIDTH, 0.28, 0.4)), ceilingMat);
    beam.position.set(0, HALL_HEIGHT - 0.14, pz);
    group.add(beam);
    const beamTrim = new THREE.Mesh(track(new THREE.BoxGeometry(HALL_WIDTH - 0.4, 0.04, 0.44)), goldMat);
    beamTrim.position.set(0, HALL_HEIGHT - 0.29, pz);
    group.add(beamTrim);
  });

  // Gallery ceiling
  const hallCeiling = new THREE.Mesh(
    track(new THREE.BoxGeometry(HALL_WIDTH + 0.8, 0.3, hallLen + 0.6)),
    ceilingMat,
  );
  hallCeiling.position.set(0, HALL_HEIGHT + 0.15, hallCenterZ);
  group.add(hallCeiling);

  // Recessed warm linear architectural coves down the ceiling
  const stripGeo = track(new THREE.BoxGeometry(0.14, 0.05, hallLen - 3));
  for (const offset of [-3.3, 3.3]) {
    const strip = new THREE.Mesh(stripGeo, lightStripMat);
    strip.position.set(offset, HALL_HEIGHT - 0.01, hallCenterZ);
    group.add(strip);
  }

  // Grand Minimalist Brass & Frosted Globe Chandeliers along corridor center
  const chandelierZs = [3.2, -5.8, -14.8, -23.8];
  const ringGeo = track(new THREE.TorusGeometry(0.88, 0.026, 12, 36));
  const rodGeo = track(new THREE.CylinderGeometry(0.018, 0.018, 1.05, 10));
  const bulbGeo = track(new THREE.SphereGeometry(0.095, 12, 10));

  chandelierZs.forEach((cz) => {
    const chan = new THREE.Group();
    chan.position.set(0, HALL_HEIGHT - 0.05, cz);
    group.add(chan);

    const canopy = new THREE.Mesh(track(new THREE.CylinderGeometry(0.16, 0.12, 0.08, 18)), goldMat);
    canopy.position.y = -0.04;
    chan.add(canopy);

    const rod = new THREE.Mesh(rodGeo, brassMat);
    rod.position.y = -0.56;
    chan.add(rod);

    const ring = new THREE.Mesh(ringGeo, goldMat);
    ring.rotation.x = Math.PI / 2;
    ring.position.y = -1.08;
    chan.add(ring);

    for (let i = 0; i < 6; i++) {
      const ang = (i / 6) * Math.PI * 2;
      const gx = Math.cos(ang) * 0.88;
      const gz = Math.sin(ang) * 0.88;
      const bulb = new THREE.Mesh(bulbGeo, frostedGlassMat);
      bulb.position.set(gx, -1.08, gz);
      chan.add(bulb);
    }

    const halo = new THREE.Sprite(
      track(
        new THREE.SpriteMaterial({
          map: glowTex,
          transparent: true,
          opacity: 0.28,
          depthWrite: false,
          blending: THREE.AdditiveBlending,
        }),
      ),
    );
    halo.scale.set(3.8, 2.5, 1);
    halo.position.set(0, -1.12, 0);
    chan.add(halo);

    // Subtle warm specular bounce pool directly on the dark obsidian marble floor beneath each chandelier
    const floorGlow = new THREE.Mesh(
      track(new THREE.PlaneGeometry(4.8, 4.8)),
      track(
        new THREE.MeshBasicMaterial({
          map: glowTex,
          transparent: true,
          opacity: 0.1,
          depthWrite: false,
          blending: THREE.AdditiveBlending,
        }),
      ),
    );
    floorGlow.rotation.x = -Math.PI / 2;
    floorGlow.position.set(0, 0.012, cz);
    group.add(floorGlow);
  });

  // Tufted Smoked Espresso Leather Museum Gallery Benches with brass legs
  const leatherBenchMat = track(
    new THREE.MeshPhysicalMaterial({
      color: '#1c161a',
      roughness: 0.44,
      clearcoat: 0.32,
      sheen: 0.35,
      sheenColor: new THREE.Color('#5a464e'),
    }),
  );
  function addGalleryBench(x: number, z: number) {
    const bench = new THREE.Group();
    bench.position.set(x, 0, z);
    bench.rotation.y = Math.PI / 2;
    group.add(bench);

    const frame = new THREE.Mesh(track(new THREE.BoxGeometry(2.05, 0.07, 0.64)), walnutMat);
    frame.position.y = 0.4;
    frame.castShadow = true;
    bench.add(frame);

    const cushion = new THREE.Mesh(track(new THREE.BoxGeometry(1.98, 0.12, 0.58)), leatherBenchMat);
    cushion.position.y = 0.49;
    cushion.castShadow = true;
    bench.add(cushion);

    // Tufted button indentations & trim piping
    for (let i = -2; i <= 2; i++) {
      const tuft = new THREE.Mesh(track(new THREE.SphereGeometry(0.018, 8, 6)), goldMat);
      tuft.scale.set(1, 0.45, 1);
      tuft.position.set(i * 0.36, 0.552, 0);
      bench.add(tuft);
    }

    for (const lx of [-0.88, 0.88]) {
      for (const lz of [-0.24, 0.24]) {
        const leg = new THREE.Mesh(track(new THREE.CylinderGeometry(0.028, 0.018, 0.4, 12)), brassMat);
        leg.position.set(lx, 0.2, lz);
        leg.castShadow = true;
        bench.add(leg);
      }
    }
  }
  addGalleryBench(-3.6, -5.8);
  addGalleryBench(3.6, -11.8);
  addGalleryBench(-3.6, -17.8);
  addGalleryBench(3.6, -23.8);

  // Classical Fluted Marble Pedestal Urn Planters with botanical stems & cream roses
  const urnProfile = [
    new THREE.Vector2(0.001, 0.0),
    new THREE.Vector2(0.24, 0.0),
    new THREE.Vector2(0.22, 0.06),
    new THREE.Vector2(0.11, 0.13),
    new THREE.Vector2(0.09, 0.24),
    new THREE.Vector2(0.14, 0.3),
    new THREE.Vector2(0.26, 0.42),
    new THREE.Vector2(0.32, 0.56),
    new THREE.Vector2(0.35, 0.61),
    new THREE.Vector2(0.29, 0.62),
    new THREE.Vector2(0.24, 0.54),
    new THREE.Vector2(0.001, 0.52),
  ];
  const urnGeo = track(new THREE.LatheGeometry(urnProfile, 26));
  urnGeo.computeVertexNormals();

  function addUrnPlanter(x: number, z: number) {
    const urn = new THREE.Group();
    urn.position.set(x, 0, z);
    group.add(urn);

    const plinth = new THREE.Mesh(track(new THREE.BoxGeometry(0.66, 0.44, 0.66)), creamTrimMat);
    plinth.position.y = 0.22;
    plinth.castShadow = true;
    urn.add(plinth);

    const plinthBase = new THREE.Mesh(track(new THREE.BoxGeometry(0.74, 0.07, 0.74)), goldMat);
    plinthBase.position.y = 0.035;
    urn.add(plinthBase);

    const plinthTrim = new THREE.Mesh(track(new THREE.BoxGeometry(0.72, 0.05, 0.72)), goldMat);
    plinthTrim.position.y = 0.455;
    urn.add(plinthTrim);

    const bowl = new THREE.Mesh(urnGeo, goldMat);
    bowl.position.y = 0.48;
    bowl.castShadow = true;
    urn.add(bowl);

    const foliageMat = track(
      new THREE.MeshPhysicalMaterial({ color: '#244d33', roughness: 0.56, sheen: 0.22 }),
    );
    const blossomMat = track(
      new THREE.MeshPhysicalMaterial({ color: '#fff5ef', roughness: 0.5, sheen: 0.4 }),
    );

    // Arched cascading leaves
    for (let i = 0; i < 12; i++) {
      const ang = (i / 12) * Math.PI * 2;
      const curve = new THREE.CatmullRomCurve3([
        new THREE.Vector3(Math.cos(ang) * 0.08, 1.06, Math.sin(ang) * 0.08),
        new THREE.Vector3(Math.cos(ang) * 0.24, 1.24 + (i % 3) * 0.05, Math.sin(ang) * 0.24),
        new THREE.Vector3(Math.cos(ang) * 0.36, 1.04 + (i % 2) * 0.06, Math.sin(ang) * 0.36),
      ]);
      const stem = new THREE.Mesh(track(new THREE.TubeGeometry(curve, 10, 0.012, 6, false)), foliageMat);
      urn.add(stem);
      const leaf = new THREE.Mesh(track(new THREE.SphereGeometry(0.085, 8, 6)), foliageMat);
      leaf.scale.set(1.5, 0.16, 0.72);
      leaf.position.set(Math.cos(ang) * 0.28, 1.15 + (i % 2) * 0.06, Math.sin(ang) * 0.28);
      leaf.rotation.y = -ang;
      leaf.rotation.z = -0.35;
      urn.add(leaf);
    }

    // Layered cream rose blossoms
    for (let i = 0; i < 9; i++) {
      const ang = (i / 9) * Math.PI * 2 + 0.2;
      const dist = i === 0 ? 0 : 0.17 + (i % 2) * 0.05;
      const by = i === 0 ? 1.38 : 1.24 + (i % 3) * 0.04;
      const bloom = new THREE.Group();
      bloom.position.set(Math.cos(ang) * dist, by, Math.sin(ang) * dist);
      for (let p = 0; p < 4; p++) {
        const pang = (p / 4) * Math.PI * 2 + i * 0.5;
        const pet = new THREE.Mesh(track(new THREE.SphereGeometry(0.048, 8, 6)), blossomMat);
        pet.scale.set(0.95, 0.65, 0.4);
        pet.position.set(Math.cos(pang) * 0.025, 0, Math.sin(pang) * 0.025);
        pet.rotation.y = -pang + Math.PI / 2;
        bloom.add(pet);
      }
      urn.add(bloom);
    }
  }

  addUrnPlanter(-3.75, 6.2);
  addUrnPlanter(3.75, 6.2);
  addUrnPlanter(-3.15, DOOR_Z + 1.15);
  addUrnPlanter(3.15, DOOR_Z + 1.15);

  // 3. 10 GOLD-BEVELED ILLUMINATED FRAMED PHOTOS (5 left, 5 right)
  const frames: FrameAnchor[] = [];
  const safePhotos = photos.slice(0, 10);
  const frameWidth = 2.68;
  const frameHeight = 3.12;
  const matBorder = 0.24;
  const frameBorder = 0.15;

  const slotZs = [-2.8, -8.8, -14.8, -20.8, -26.8];
  const matGeo = track(new THREE.BoxGeometry(frameWidth + matBorder * 2, frameHeight + matBorder * 2, 0.07));
  const photoGeo = track(new THREE.PlaneGeometry(frameWidth, frameHeight));
  const hitGeo = track(new THREE.PlaneGeometry(frameWidth + 0.95, frameHeight + 0.95));
  const hitMat = track(new THREE.MeshBasicMaterial({ visible: false }));
  const beamGeo = track(new THREE.PlaneGeometry(3.4, 3.8));

  safePhotos.forEach((photo, idx) => {
    const isLeft = idx % 2 === 0;
    const bayIdx = Math.floor(idx / 2);
    const zPos = slotZs[Math.min(bayIdx, slotZs.length - 1)];
    const wallX = isLeft ? -HALL_WIDTH / 2 + 0.04 : HALL_WIDTH / 2 - 0.04;
    const rotY = isLeft ? Math.PI / 2 : -Math.PI / 2;

    const frameGroup = new THREE.Group();
    frameGroup.position.set(wallX, 2.54, zPos);
    frameGroup.rotation.y = rotY;
    group.add(frameGroup);

    // Subtle soft frame drop-shadow backing
    const shadowBack = new THREE.Mesh(
      track(new THREE.PlaneGeometry(frameWidth + 0.92, frameHeight + 0.92)),
      track(new THREE.MeshBasicMaterial({ color: '#14040a', transparent: true, opacity: 0.35 })),
    );
    shadowBack.position.set(0, -0.05, 0.01);
    frameGroup.add(shadowBack);

    // Crisp warm gallery ivory rag mat contrasting cleanly against dark matte walls
    const matMesh = new THREE.Mesh(matGeo, photoMatBoardMat);
    matMesh.position.z = 0.035;
    frameGroup.add(matMesh);

    // Inner thin antique-gold fillet inside mat
    const outerW = frameWidth + matBorder * 2 + frameBorder * 2;
    const outerH = frameHeight + matBorder * 2 + frameBorder * 2;
    const topBar = new THREE.Mesh(track(new THREE.BoxGeometry(outerW, frameBorder, 0.16)), goldMat);
    topBar.position.set(0, outerH / 2 - frameBorder / 2, 0.09);
    frameGroup.add(topBar);

    const botBar = new THREE.Mesh(track(new THREE.BoxGeometry(outerW, frameBorder, 0.16)), goldMat);
    botBar.position.set(0, -outerH / 2 + frameBorder / 2, 0.09);
    frameGroup.add(botBar);

    const lBar = new THREE.Mesh(track(new THREE.BoxGeometry(frameBorder, outerH, 0.16)), goldMat);
    lBar.position.set(-outerW / 2 + frameBorder / 2, 0, 0.09);
    frameGroup.add(lBar);

    const rBar = new THREE.Mesh(track(new THREE.BoxGeometry(frameBorder, outerH, 0.16)), goldMat);
    rBar.position.set(outerW / 2 - frameBorder / 2, 0, 0.09);
    frameGroup.add(rBar);

    // Photo surface with high-res 1024px fitted canvas texture
    const photoTexture = track(
      createFittedPhotoTexture(photo.imageUrl, frameWidth / frameHeight, maxAnisotropy, onTextureReady),
    );
    const photoMaterial = track(
      new THREE.MeshStandardMaterial({
        map: photoTexture,
        emissive: '#ffffff',
        emissiveMap: photoTexture,
        emissiveIntensity: 0.36,
        roughness: 0.42,
        metalness: 0.02,
      }),
    );
    const photoMesh = new THREE.Mesh(photoGeo, photoMaterial);
    photoMesh.position.z = 0.074;
    frameGroup.add(photoMesh);

    // Delicate museum anti-glare glass sheen layer
    const glassLayer = new THREE.Mesh(photoGeo, glazingMat);
    glassLayer.position.z = 0.095;
    frameGroup.add(glassLayer);

    // Brass overhead museum picture light
    const sconceArm = new THREE.Mesh(track(new THREE.BoxGeometry(0.08, 0.06, 0.42)), brassMat);
    sconceArm.position.set(0, outerH / 2 + 0.16, 0.21);
    frameGroup.add(sconceArm);

    const sconceHood = new THREE.Mesh(track(new THREE.CylinderGeometry(0.048, 0.062, 1.05, 14)), brassMat);
    sconceHood.rotation.z = Math.PI / 2;
    sconceHood.position.set(0, outerH / 2 + 0.18, 0.42);
    frameGroup.add(sconceHood);

    const sconceBulb = new THREE.Mesh(
      track(new THREE.BoxGeometry(0.84, 0.032, 0.04)),
      lightStripMat,
    );
    sconceBulb.position.set(0, outerH / 2 + 0.145, 0.42);
    frameGroup.add(sconceBulb);

    // Soft volumetric spotlight wash cone across the artwork
    const beam = new THREE.Mesh(
      beamGeo,
      track(
        new THREE.MeshBasicMaterial({
          map: beamTex,
          transparent: true,
          opacity: 0.32,
          depthWrite: false,
          blending: THREE.AdditiveBlending,
          side: THREE.DoubleSide,
        }),
      ),
    );
    beam.position.set(0, 0.28, 0.14);
    frameGroup.add(beam);

    // Lower wainscoting boiserie panel + engraved brass gallery caption plaque beneath frame
    const wainscot = new THREE.Mesh(
      track(new THREE.BoxGeometry(frameWidth + 0.56, 0.38, 0.045)),
      goldMat,
    );
    wainscot.position.set(0, -outerH / 2 - 0.36, 0.02);
    frameGroup.add(wainscot);
    const wainscotInner = new THREE.Mesh(
      track(new THREE.BoxGeometry(frameWidth + 0.44, 0.28, 0.055)),
      darkWallMat,
    );
    wainscotInner.position.set(0, -outerH / 2 - 0.36, 0.025);
    frameGroup.add(wainscotInner);

    // Outer stepped gilded frame lip + inner fillet for authentic museum relief
    const innerLipW = frameWidth + 0.08;
    const innerLipH = frameHeight + 0.08;
    const lipT = 0.032;
    const lipTop = new THREE.Mesh(track(new THREE.BoxGeometry(innerLipW, lipT, 0.11)), brassMat);
    lipTop.position.set(0, innerLipH / 2 - lipT / 2, 0.065);
    frameGroup.add(lipTop);
    const lipBot = new THREE.Mesh(track(new THREE.BoxGeometry(innerLipW, lipT, 0.11)), brassMat);
    lipBot.position.set(0, -innerLipH / 2 + lipT / 2, 0.065);
    frameGroup.add(lipBot);
    const lipL = new THREE.Mesh(track(new THREE.BoxGeometry(lipT, innerLipH, 0.11)), brassMat);
    lipL.position.set(-innerLipW / 2 + lipT / 2, 0, 0.065);
    frameGroup.add(lipL);
    const lipR = new THREE.Mesh(track(new THREE.BoxGeometry(lipT, innerLipH, 0.11)), brassMat);
    lipR.position.set(innerLipW / 2 - lipT / 2, 0, 0.065);
    frameGroup.add(lipR);

    // Engraved brushed-brass gallery nameplate plaque right under frame
    const captionTex = track(
      createCaptionPlaqueTexture(
        `Exhibit ${String(idx + 1).padStart(2, '0')}`,
        photo.title || `Memory ${idx + 1}`,
        maxAnisotropy,
      ),
    );
    const captionPlaque = new THREE.Mesh(
      track(new THREE.BoxGeometry(0.92, 0.23, 0.025)),
      track(new THREE.MeshStandardMaterial({ map: captionTex, roughness: 0.34, metalness: 0.65 })),
    );
    captionPlaque.position.set(0, -outerH / 2 - 0.18, 0.06);
    frameGroup.add(captionPlaque);

    // Invisible raycast target on layer 1 for effortless tapping/clicking
    const hitMesh = new THREE.Mesh(hitGeo, hitMat);
    hitMesh.position.z = 0.18;
    hitMesh.layers.set(1);
    hitMesh.userData = { type: 'photo', frameIndex: idx };
    frameGroup.add(hitMesh);

    const sideSign = isLeft ? -1 : 1;
    frames.push({
      index: idx,
      photo,
      wallSide: isLeft ? 'left' : 'right',
      worldZ: zPos,
      frameCenter: new THREE.Vector3(wallX + (isLeft ? 0.1 : -0.1), 2.54, zPos),
      cameraPosition: new THREE.Vector3(-sideSign * 1.15, 2.08, zPos + 3.25),
      cameraTarget: new THREE.Vector3(sideSign * (HALL_WIDTH / 2 - 0.55), 2.38, zPos),
      coupleStopZ: zPos + 1.1,
      hitMesh,
      photoMaterial,
      photoTexture,
    });
  });

  // Grand title plaque above the portal into the finale chamber
  const entryPlaque = new THREE.Mesh(
    track(new THREE.BoxGeometry(3.6, 0.78, 0.09)),
    track(new THREE.MeshStandardMaterial({ map: plaqueTex, roughness: 0.42, metalness: 0.38 })),
  );
  entryPlaque.position.set(0, 4.48, DOOR_Z + 0.38);
  group.add(entryPlaque);

  // 4. NEOCLASSICAL ARCHED PORTAL WALL BETWEEN GALLERY & FINALE ROOM
  const doorW = 4.35;
  const doorH = 3.85;
  const pillarW = (HALL_WIDTH - doorW) / 2;

  for (const side of [-1, 1]) {
    const portalSide = new THREE.Mesh(
      track(new THREE.BoxGeometry(pillarW + 0.8, HALL_HEIGHT, 0.54)),
      walnutMat,
    );
    portalSide.position.set(side * (doorW / 2 + (pillarW + 0.8) / 2), HALL_HEIGHT / 2, DOOR_Z);
    group.add(portalSide);

    const jamb = new THREE.Mesh(track(new THREE.BoxGeometry(0.24, doorH + 0.24, 0.68)), goldMat);
    jamb.position.set(side * (doorW / 2 + 0.08), (doorH + 0.24) / 2, DOOR_Z);
    group.add(jamb);
  }

  const lintelH = HALL_HEIGHT - doorH;
  const lintel = new THREE.Mesh(
    track(new THREE.BoxGeometry(doorW + 0.4, lintelH, 0.54)),
    walnutMat,
  );
  lintel.position.set(0, doorH + lintelH / 2, DOOR_Z);
  group.add(lintel);

  const lintelTrim = new THREE.Mesh(track(new THREE.BoxGeometry(doorW + 0.38, 0.18, 0.68)), goldMat);
  lintelTrim.position.set(0, doorH + 0.09, DOOR_Z);
  group.add(lintelTrim);

  // Decorative brass arch keystone crowning the entrance into the finale room
  const keystone = new THREE.Mesh(track(new THREE.BoxGeometry(0.46, 0.38, 0.72)), goldMat);
  keystone.position.set(0, doorH + 0.12, DOOR_Z);
  group.add(keystone);

  // 5. CANDLELIT FINALE CHAMBER
  const finLen = DOOR_Z - FINALE_BACK_Z;
  const finCenterZ = (DOOR_Z + FINALE_BACK_Z) / 2;

  // Rich burgundy velvet plaster walls inside the candlelit finale sanctuary (matching sample video)
  const finaleWallMat = track(
    new THREE.MeshStandardMaterial({
      color: '#4c1428',
      bumpMap: burgundyPBR.bumpMap,
      bumpScale: 0.026,
      roughnessMap: burgundyPBR.roughnessMap,
      roughness: 0.88,
      metalness: 0.02,
    }),
  );

  for (const side of [-1, 1]) {
    const fWall = new THREE.Mesh(
      track(new THREE.BoxGeometry(0.4, HALL_HEIGHT, finLen)),
      finaleWallMat,
    );
    fWall.position.set(side * (FINALE_WIDTH / 2 + 0.2), HALL_HEIGHT / 2, finCenterZ);
    group.add(fWall);

    for (let rz = DOOR_Z - 3.2; rz > FINALE_BACK_Z + 1.5; rz -= 4.2) {
      const rib = new THREE.Mesh(track(new THREE.BoxGeometry(0.16, HALL_HEIGHT, 0.12)), goldMat);
      rib.position.set(side * (FINALE_WIDTH / 2 - 0.02), HALL_HEIGHT / 2, rz);
      group.add(rib);
    }

    const panel = new THREE.Mesh(track(new THREE.BoxGeometry(0.1, 3.0, 3.2)), walnutMat);
    panel.position.set(side * (FINALE_WIDTH / 2 - 0.03), 2.4, -42.5);
    group.add(panel);
    const panelTrim = new THREE.Mesh(track(new THREE.BoxGeometry(0.14, 3.16, 3.36)), goldMat);
    panelTrim.position.set(side * (FINALE_WIDTH / 2 - 0.05), 2.4, -42.5);
    group.add(panelTrim);
  }

  const finBackWall = new THREE.Mesh(
    track(new THREE.BoxGeometry(FINALE_WIDTH + 0.8, HALL_HEIGHT, 0.4)),
    finaleWallMat,
  );
  finBackWall.position.set(0, HALL_HEIGHT / 2, FINALE_BACK_Z - 0.2);
  group.add(finBackWall);

  const finCeiling = new THREE.Mesh(
    track(new THREE.BoxGeometry(FINALE_WIDTH + 0.8, 0.3, finLen + 0.6)),
    ceilingMat,
  );
  finCeiling.position.set(0, HALL_HEIGHT + 0.15, finCenterZ);
  group.add(finCeiling);

  const backCrown = new THREE.Mesh(
    track(new THREE.BoxGeometry(FINALE_WIDTH, 0.18, 0.22)),
    goldMat,
  );
  backCrown.position.set(0, HALL_HEIGHT - 0.09, FINALE_BACK_Z + 0.08);
  group.add(backCrown);

  const fPlaque = new THREE.Mesh(
    track(new THREE.BoxGeometry(3.1, 0.64, 0.09)),
    track(new THREE.MeshStandardMaterial({ map: finalePlaqueTex, roughness: 0.42, metalness: 0.38 })),
  );
  fPlaque.position.set(0, 4.58, FINALE_BACK_Z + 0.12);
  group.add(fPlaque);

  // Plush Rose-Velvet Runner Carpet with scattered rose petals down the aisle
  const carpetLen = 15.2;
  const carpet = new THREE.Mesh(
    track(new THREE.BoxGeometry(3.5, 0.044, carpetLen)),
    track(
      new THREE.MeshPhysicalMaterial({
        color: '#c94c76',
        map: carpetPBR.map,
        bumpMap: carpetPBR.bumpMap,
        bumpScale: 0.022,
        roughnessMap: carpetPBR.roughnessMap,
        roughness: 0.9,
        sheen: 0.92,
        sheenRoughness: 0.58,
        sheenColor: new THREE.Color('#ff96b8'),
      }),
    ),
  );
  carpet.position.set(0, 0.022, DOOR_Z - carpetLen / 2 - 0.4);
  carpet.receiveShadow = true;
  group.add(carpet);

  // Scattered fallen rose petals along the carpet runner (just like the sample video!)
  const aislePetalGeo = track(new THREE.CircleGeometry(0.068, 7));
  aislePetalGeo.scale(1.25, 0.85, 1);
  const aislePetalMat = track(
    new THREE.MeshStandardMaterial({
      color: '#ffccd9',
      roughness: 0.72,
      metalness: 0.0,
      side: THREE.DoubleSide,
    }),
  );
  const aislePetalCount = 140;
  const aislePetals = new THREE.InstancedMesh(aislePetalGeo, aislePetalMat, aislePetalCount);
  const apDummy = new THREE.Object3D();
  const apColor = new THREE.Color();
  const apPalette = ['#ffccd9', '#f79ab7', '#ffe2ea', '#e86f95'];
  for (let i = 0; i < aislePetalCount; i++) {
    const px = ((i * 73) % 100) / 100;
    const pz = ((i * 37) % 100) / 100;
    apDummy.position.set((px - 0.5) * 3.1, 0.052 + (i % 3) * 0.002, DOOR_Z - 1.1 - pz * (carpetLen - 1.6));
    apDummy.rotation.set(-Math.PI / 2, (i * 1.13) % (Math.PI * 2), 0);
    const sc = 0.7 + ((i * 29) % 100) / 150;
    apDummy.scale.set(sc, sc, 1);
    apDummy.updateMatrix();
    aislePetals.setMatrixAt(i, apDummy.matrix);
    apColor.set(apPalette[i % apPalette.length]);
    aislePetals.setColorAt(i, apColor);
  }
  aislePetals.instanceMatrix.needsUpdate = true;
  if (aislePetals.instanceColor) aislePetals.instanceColor.needsUpdate = true;
  aislePetals.computeBoundingSphere();
  group.add(aislePetals);

  // 6. GIANT ILLUMINATED GOLD-FRAMED FINALE SCREEN
  const screenW = 6.2;
  const screenH = 3.05;
  const screenCenter = new THREE.Vector3(0, 2.55, FINALE_BACK_Z + 0.18);

  const screenBack = new THREE.Mesh(
    track(new THREE.BoxGeometry(screenW + 0.38, screenH + 0.38, 0.16)),
    goldMat,
  );
  screenBack.position.copy(screenCenter).setZ(FINALE_BACK_Z + 0.08);
  group.add(screenBack);

  const screenFace = new THREE.Mesh(
    track(new THREE.PlaneGeometry(screenW, screenH)),
    track(new THREE.MeshBasicMaterial({ color: '#fffdfc' })),
  );
  screenFace.position.copy(screenCenter);
  group.add(screenFace);

  const screenGlow = new THREE.Sprite(
    track(
      new THREE.SpriteMaterial({
        map: pinkGlowTex,
        transparent: true,
        opacity: 0.42,
        depthWrite: false,
      }),
    ),
  );
  screenGlow.scale.set(9.4, 5.2, 1);
  screenGlow.position.set(0, 2.55, FINALE_BACK_Z + 0.3);
  group.add(screenGlow);

  // 7. FLICKERING PILLAR CANDLES in antique brass saucer holders
  const candleWaxMat = track(
    new THREE.MeshPhysicalMaterial({
      color: '#fff6e4',
      emissive: '#ffcf87',
      emissiveIntensity: 0.3,
      roughness: 0.52,
      sheen: 0.3,
    }),
  );
  const flameOuterMat = track(new THREE.MeshBasicMaterial({ color: '#ffbd59' }));
  const flameCoreMat = track(new THREE.MeshBasicMaterial({ color: '#fff8db' }));

  const candleFlames: CandleFlame[] = [];
  const candleRowsZ = [-36.2, -38.6, -41.0, -43.4, -45.8, -48.0];
  candleRowsZ.forEach((cz, rowIdx) => {
    for (const side of [-1, 1]) {
      const cx = side * (2.32 + (rowIdx % 2) * 0.24);
      const height = 0.28 + ((rowIdx * 3 + (side > 0 ? 1 : 0)) % 3) * 0.12;

      // Brass saucer base
      const dish = new THREE.Mesh(
        track(new THREE.CylinderGeometry(0.14, 0.12, 0.032, 16)),
        brassMat,
      );
      dish.position.set(cx, 0.016, cz);
      group.add(dish);

      const candle = new THREE.Mesh(
        track(new THREE.CylinderGeometry(0.088, 0.095, height, 16)),
        candleWaxMat,
      );
      candle.position.set(cx, 0.032 + height / 2, cz);
      group.add(candle);

      const flame = new THREE.Mesh(track(new THREE.ConeGeometry(0.038, 0.12, 10)), flameOuterMat);
      flame.position.set(cx, 0.032 + height + 0.068, cz);
      group.add(flame);

      const core = new THREE.Mesh(track(new THREE.SphereGeometry(0.02, 8, 8)), flameCoreMat);
      core.scale.set(0.85, 1.4, 0.85);
      core.position.set(cx, 0.032 + height + 0.048, cz);
      group.add(core);

      const halo = new THREE.Sprite(
        track(
          new THREE.SpriteMaterial({
            map: glowTex,
            transparent: true,
            opacity: 0.7,
            depthWrite: false,
            blending: THREE.AdditiveBlending,
          }),
        ),
      );
      halo.position.set(cx, 0.032 + height + 0.08, cz);
      halo.scale.set(0.82, 0.82, 1);
      group.add(halo);

      candleFlames.push({
        flame,
        core,
        halo,
        baseScale: 0.78 + (rowIdx % 2) * 0.12,
        phase: rowIdx * 1.4 + (side > 0 ? 0.7 : 0),
      });
    }
  });

  // 8. LOVE LETTER PEDESTAL DESK
  const deskX = 3.95;
  const deskZ = -46.8;
  const deskGroup = new THREE.Group();
  deskGroup.position.set(deskX, 0, deskZ);
  deskGroup.rotation.y = -0.35;
  group.add(deskGroup);

  const tableBase = new THREE.Mesh(track(new THREE.BoxGeometry(1.75, 0.92, 0.95)), walnutMat);
  tableBase.position.y = 0.46;
  tableBase.castShadow = true;
  deskGroup.add(tableBase);

  const tableTop = new THREE.Mesh(track(new THREE.BoxGeometry(1.94, 0.08, 1.1)), creamTrimMat);
  tableTop.position.y = 0.96;
  deskGroup.add(tableTop);

  const tableTrim = new THREE.Mesh(track(new THREE.BoxGeometry(1.86, 0.04, 1.04)), goldMat);
  tableTrim.position.y = 0.9;
  deskGroup.add(tableTrim);

  const envelopeGroup = new THREE.Group();
  envelopeGroup.position.set(0, 1.03, 0);
  deskGroup.add(envelopeGroup);

  const envMesh = new THREE.Mesh(
    track(new THREE.BoxGeometry(0.68, 0.032, 0.48)),
    track(new THREE.MeshStandardMaterial({ map: envelopeTex, roughness: 0.56 })),
  );
  envelopeGroup.add(envMesh);

  const envHalo = new THREE.Sprite(
    track(
      new THREE.SpriteMaterial({
        map: pinkGlowTex,
        transparent: true,
        opacity: 0.58,
        depthWrite: false,
        blending: THREE.AdditiveBlending,
      }),
    ),
  );
  envHalo.scale.set(1.2, 1.2, 1);
  envHalo.position.set(0, 0.14, 0);
  envelopeGroup.add(envHalo);

  const letterHitMesh = new THREE.Mesh(track(new THREE.BoxGeometry(1.8, 1.6, 1.2)), hitMat);
  letterHitMesh.position.set(0, 1.2, 0);
  letterHitMesh.layers.set(1);
  letterHitMesh.userData = { type: 'letter' };
  deskGroup.add(letterHitMesh);

  // 9. INSTANCED FALLING CURVED ROSE PETALS (160 petals)
  const petalCount = 160;
  const petalGeo = track(new THREE.CircleGeometry(0.068, 9));
  petalGeo.scale(1.28, 0.85, 1);
  const petalMat = track(
    new THREE.MeshPhysicalMaterial({
      color: '#ff9cb8',
      roughness: 0.66,
      sheen: 0.6,
      sheenColor: new THREE.Color('#ffe0ea'),
      side: THREE.DoubleSide,
    }),
  );
  const petalsMesh = new THREE.InstancedMesh(petalGeo, petalMat, petalCount);
  petalsMesh.frustumCulled = false;

  const petals: PetalParticle[] = [];
  const tempColor = new THREE.Color();
  const petalPalette = ['#ffb3c6', '#ff8fab', '#ffc2d1', '#f76e99', '#ffe0ea'];
  for (let i = 0; i < petalCount; i++) {
    petals.push({
      x: (Math.random() - 0.5) * 8.6,
      y: Math.random() * 5.2 + 0.1,
      z: DOOR_Z - 1.5 - Math.random() * 15.2,
      speedY: 0.34 + Math.random() * 0.44,
      driftX: (Math.random() - 0.5) * 0.38,
      driftZ: (Math.random() - 0.5) * 0.22,
      rotX: Math.random() * Math.PI * 2,
      rotY: Math.random() * Math.PI * 2,
      rotZ: Math.random() * Math.PI * 2,
      scale: 0.72 + Math.random() * 0.68,
      phase: Math.random() * Math.PI * 2,
    });
    tempColor.set(petalPalette[i % petalPalette.length]);
    petalsMesh.setColorAt(i, tempColor);
  }
  if (petalsMesh.instanceColor) petalsMesh.instanceColor.needsUpdate = true;
  group.add(petalsMesh);

  // 10. CINEMATIC FLOATING GOLDEN DUST MOTES throughout gallery & finale
  const dustCount = 240;
  const dustPositions = new Float32Array(dustCount * 3);
  const dustBase = new Float32Array(dustCount * 3);
  const dustPhases = new Float32Array(dustCount);

  for (let i = 0; i < dustCount; i++) {
    const x = (Math.random() - 0.5) * 9.4;
    const y = 0.6 + Math.random() * 4.4;
    const z = HALL_START_Z - Math.random() * (HALL_START_Z - FINALE_BACK_Z - 1);
    dustPositions[i * 3] = x;
    dustPositions[i * 3 + 1] = y;
    dustPositions[i * 3 + 2] = z;
    dustBase[i * 3] = x;
    dustBase[i * 3 + 1] = y;
    dustBase[i * 3 + 2] = z;
    dustPhases[i] = Math.random() * Math.PI * 2;
  }

  const dustGeo = track(new THREE.BufferGeometry());
  dustGeo.setAttribute('position', new THREE.BufferAttribute(dustPositions, 3));
  const dustMat = track(
    new THREE.PointsMaterial({
      map: dustTex,
      size: 0.14,
      transparent: true,
      opacity: 0.55,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
    }),
  );
  const dustPoints = new THREE.Points(dustGeo, dustMat);
  dustPoints.frustumCulled = false;
  group.add(dustPoints);

  return {
    group,
    frames,
    candleFlames,
    petalsMesh,
    petals,
    dustMotes: {
      points: dustPoints,
      basePositions: dustBase,
      phases: dustPhases,
    },
    letterHitMesh,
    letterWorldAnchor: new THREE.Vector3(deskX, 1.55, deskZ),
    screenWorldCenter: screenCenter.clone(),
    envelopeGroup,
    disposables,
  };
}
