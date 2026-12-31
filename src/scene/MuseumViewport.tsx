import React, { useEffect, useRef, useState } from 'react';
import * as THREE from 'three';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { MuseumData, SceneChapter } from '../types/museum';
import { createPartnerAvatar, createRoseBouquet } from './avatars';
import { buildMuseumArchitecture, DOOR_Z, FINALE_BACK_Z } from './museumBuilder';
import { createContactShadowTexture } from './textures';
import { loadRealisticWoman, RealisticWomanRig } from './womanLoader';
import { loadRealisticMan, RealisticManRig } from './manLoader';

export interface ProjectedAnchor {
  x: number;
  y: number;
  visible: boolean;
}

export interface FinaleProjection {
  screen: ProjectedAnchor;
  letter: ProjectedAnchor;
  screenWidthPx: number;
  screenHeightPx: number;
}

interface MuseumViewportProps {
  museum: MuseumData;
  chapter: SceneChapter;
  openingStep: number; // 0: "I got you something...", 1: "Just for you.", 2: "For you, always. ♡"
  focusedFrameIndex: number | null;
  autoTour: boolean;
  celebrationTrigger: number;
  replayTrigger?: number;
  onChapterChange: (chapter: SceneChapter) => void;
  onFrameSelect: (index: number | null) => void;
  onAutoTourChange?: (active: boolean) => void;
  onLetterOpen: () => void;
  onFinaleProjection?: (proj: FinaleProjection) => void;
}

// Reusable scratch objects outside render loop (zero per-frame GC)
const _camTargetPos = new THREE.Vector3();
const _camLookTarget = new THREE.Vector3();
const _currentLook = new THREE.Vector3(0, 1.55, 5.1);
const _dummyMatrix = new THREE.Matrix4();
const _dummyPos = new THREE.Vector3();
const _dummyQuat = new THREE.Quaternion();
const _dummyEuler = new THREE.Euler();
const _dummyScale = new THREE.Vector3();
const _projVec = new THREE.Vector3();
const _screenLeftVec = new THREE.Vector3();
const _screenRightVec = new THREE.Vector3();
const _screenTopVec = new THREE.Vector3();
const _screenBotVec = new THREE.Vector3();

function detectSoftwareGl(): boolean {
  try {
    const canvas = document.createElement('canvas');
    const gl = canvas.getContext('webgl2') || canvas.getContext('webgl');
    if (!gl) return true;
    const ext = gl.getExtension('WEBGL_debug_renderer_info');
    const param = ext ? ext.UNMASKED_RENDERER_WEBGL : gl.RENDERER;
    const gpu = String(gl.getParameter(param) || '');
    gl.getExtension('WEBGL_lose_context')?.loseContext();
    return /SwiftShader|llvmpipe|softpipe|Software|Basic Render/i.test(gpu);
  } catch {
    return true;
  }
}

export const MuseumViewport: React.FC<MuseumViewportProps> = ({
  museum,
  chapter,
  openingStep,
  focusedFrameIndex,
  autoTour,
  celebrationTrigger,
  replayTrigger = 0,
  onChapterChange,
  onFrameSelect,
  onAutoTourChange,
  onLetterOpen,
  onFinaleProjection,
}) => {
  const mountRef = useRef<HTMLDivElement | null>(null);
  const [webglError, setWebglError] = useState<string | null>(null);

  // Keep latest React state in refs so WebGL scene never tears down on UI updates
  const chapterRef = useRef<SceneChapter>(chapter);
  const openingStepRef = useRef<number>(openingStep);
  const focusedFrameRef = useRef<number | null>(focusedFrameIndex);
  const autoTourRef = useRef<boolean>(autoTour);
  const celebrationBurstRef = useRef<number>(0);
  const replaySeqRef = useRef<number>(replayTrigger);
  const pendingReplayResetRef = useRef<boolean>(false);
  const walkZRef = useRef<number>(5.0);
  const targetWalkZRef = useRef<number>(5.0);
  const onChapterChangeRef = useRef(onChapterChange);
  const onFrameSelectRef = useRef(onFrameSelect);
  const onAutoTourChangeRef = useRef(onAutoTourChange);
  const onLetterOpenRef = useRef(onLetterOpen);
  const onFinaleProjectionRef = useRef(onFinaleProjection);

  useEffect(() => {
    chapterRef.current = chapter;
    if (chapter === 'finale' || chapter === 'celebration') {
      targetWalkZRef.current = -43.2;
      if (walkZRef.current > -35) walkZRef.current = -35.8;
    } else if (chapter === 'opening') {
      targetWalkZRef.current = 5.0;
      walkZRef.current = 5.0;
    } else if (chapter === 'gallery' && walkZRef.current < -33.2) {
      targetWalkZRef.current = -27.5;
    } else if (chapter === 'gallery' && walkZRef.current > 2.2) {
      targetWalkZRef.current = -1.2;
    }
  }, [chapter]);

  useEffect(() => {
    openingStepRef.current = openingStep;
  }, [openingStep]);

  useEffect(() => {
    focusedFrameRef.current = focusedFrameIndex;
    if (focusedFrameIndex !== null && !autoTourRef.current) {
      const slotZs = [-2.8, -8.8, -14.8, -20.8, -26.8];
      const bayIdx = Math.floor(focusedFrameIndex / 2);
      const z = slotZs[Math.min(bayIdx, slotZs.length - 1)];
      targetWalkZRef.current = z + 1.1;
    }
  }, [focusedFrameIndex]);

  useEffect(() => {
    autoTourRef.current = autoTour;
  }, [autoTour]);

  useEffect(() => {
    if (celebrationTrigger > 0) {
      celebrationBurstRef.current = 2.0;
    }
  }, [celebrationTrigger]);

  useEffect(() => {
    if (replayTrigger > 0 && replayTrigger !== replaySeqRef.current) {
      replaySeqRef.current = replayTrigger;
      walkZRef.current = 5.0;
      targetWalkZRef.current = 5.0;
      celebrationBurstRef.current = 0;
      pendingReplayResetRef.current = true;
    }
  }, [replayTrigger]);

  useEffect(() => {
    onChapterChangeRef.current = onChapterChange;
    onFrameSelectRef.current = onFrameSelect;
    onAutoTourChangeRef.current = onAutoTourChange;
    onLetterOpenRef.current = onLetterOpen;
    onFinaleProjectionRef.current = onFinaleProjection;
  });

  useEffect(() => {
    const container = mountRef.current;
    if (!container) return;

    const isSoftwareGl = detectSoftwareGl();

    const width = Math.max(1, container.clientWidth || window.innerWidth);
    const height = Math.max(1, container.clientHeight || window.innerHeight);

    let renderer: THREE.WebGLRenderer;
    try {
      renderer = new THREE.WebGLRenderer({
        antialias: !isSoftwareGl,
        powerPreference: 'high-performance',
      });
    } catch {
      setWebglError('3D preview is unavailable in this browser.');
      return;
    }
    setWebglError(null);

    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.12;
    renderer.setPixelRatio(isSoftwareGl ? 1 : Math.min(window.devicePixelRatio || 1, 2));
    renderer.setSize(width, height);
    renderer.shadowMap.enabled = !isSoftwareGl;
    renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    container.appendChild(renderer.domElement);

    const scene = new THREE.Scene();
    scene.background = new THREE.Color('#0c0b10');
    scene.fog = new THREE.FogExp2('#0c0b10', 0.0082);

    const camera = new THREE.PerspectiveCamera(48, width / Math.max(1, height), 0.1, 100);
    camera.position.set(2.4, 2.05, 8.2);

    // Balanced dark-gallery cinema lighting rig (lifts dark navy wool & black twill without washing obsidian walls)
    const hemi = new THREE.HemisphereLight('#fff5e8', '#251f2d', 0.72);
    scene.add(hemi);

    const keyLight = new THREE.DirectionalLight('#ffefd6', 1.42);
    keyLight.position.set(6, 10, 12);
    if (!isSoftwareGl) {
      keyLight.castShadow = true;
      keyLight.shadow.mapSize.set(2048, 2048);
      keyLight.shadow.camera.near = 1;
      keyLight.shadow.camera.far = 48;
      keyLight.shadow.camera.left = -12;
      keyLight.shadow.camera.right = 12;
      keyLight.shadow.camera.top = 12;
      keyLight.shadow.camera.bottom = -12;
      keyLight.shadow.bias = -0.0004;
      keyLight.shadow.normalBias = 0.018;
    }
    scene.add(keyLight);

    // Cool architectural rim light carving crisp silhouette separation on hair & shoulders
    const rimLight = new THREE.DirectionalLight('#cfe0ff', 0.92);
    rimLight.position.set(-5, 6.5, -14);
    scene.add(rimLight);

    // Couple-tracking 3-point cinema portrait rig (key + cool fill + rim follow couple's facing direction)
    const coupleKeyLight = new THREE.PointLight('#fff2e0', 16.5, 12.5, 1.38);
    coupleKeyLight.position.set(0.85, 2.6, 7.2);
    scene.add(coupleKeyLight);

    const coupleFillLight = new THREE.PointLight('#e8f0ff', 7.4, 11.0, 1.45);
    coupleFillLight.position.set(-1.3, 2.25, 6.8);
    scene.add(coupleFillLight);

    const coupleRimLight = new THREE.PointLight('#dbe9ff', 10.0, 9.5, 1.45);
    coupleRimLight.position.set(-0.9, 2.95, 3.4);
    scene.add(coupleRimLight);

    // Soft moody gallery corridor chandelier fill lights (keep dark walls dramatic!)
    const hallLights: THREE.PointLight[] = [];
    for (const lz of [4.2, -5.8, -16.8, -27.5]) {
      const pl = new THREE.PointLight('#ffe0b2', 7.2, 22, 1.6);
      pl.position.set(0, 4.35, lz);
      scene.add(pl);
      hallLights.push(pl);
    }

    // Candlelit romantic amber lights in finale chamber
    const finLightLeft = new THREE.PointLight('#ffb866', 14.5, 19, 1.45);
    finLightLeft.position.set(-2.6, 1.35, -41.5);
    scene.add(finLightLeft);

    const finLightRight = new THREE.PointLight('#ffb866', 14.5, 19, 1.45);
    finLightRight.position.set(2.6, 1.35, -41.5);
    scene.add(finLightRight);

    const finScreenLight = new THREE.PointLight('#ffe3ec', 11.5, 20, 1.35);
    finScreenLight.position.set(0, 3.2, -47.2);
    scene.add(finScreenLight);

    // Build museum architecture + framed photos
    const maxAniso = renderer.capabilities.getMaxAnisotropy();
    const built = buildMuseumArchitecture(museum.photos, museum.title, maxAniso, isSoftwareGl);
    scene.add(built.group);

    // Capture in-hall reflections for architecture + dedicated studio softbox PMREM for characters
    // (gives eyes catchlights, sculpted skin sheen, gleaming silver trim & leather shoes while keeping obsidian walls moody!)
    let envTarget: THREE.WebGLRenderTarget | null = null;
    let studioEnvTarget: THREE.WebGLRenderTarget | null = null;
    try {
      const pmremGenerator = new THREE.PMREMGenerator(renderer);
      const roomEnv = new RoomEnvironment();
      studioEnvTarget = pmremGenerator.fromScene(roomEnv, 0.04);
      roomEnv.dispose();

      if (!isSoftwareGl) {
        const cubeTarget = new THREE.WebGLCubeRenderTarget(256, {
          type: THREE.HalfFloatType,
          generateMipmaps: true,
          minFilter: THREE.LinearMipmapLinearFilter,
        });
        const cubeCamera = new THREE.CubeCamera(0.2, 60, cubeTarget);
        cubeCamera.position.set(0, 2.2, -10);
        cubeCamera.update(renderer, scene);
        envTarget = pmremGenerator.fromCubemap(cubeTarget.texture);
        cubeTarget.dispose();
        scene.environment = envTarget.texture;
      } else {
        scene.environment = studioEnvTarget.texture;
      }
      pmremGenerator.dispose();
    } catch {
      // Proceed gracefully with direct lighting if PMREM is unavailable
    }

    // Build articulated couple avatars + bouquet
    const shadowTex = createContactShadowTexture();
    const partnerA = createPartnerAvatar('A', museum.avatars, shadowTex);
    const partnerB = createPartnerAvatar('B', museum.avatars, shadowTex);
    scene.add(partnerA.root);
    scene.add(partnerB.root);

    const bouquet = createRoseBouquet();
    partnerA.handAnchorRight.add(bouquet);
    let bouquetHolder: 'A' | 'B' = 'A';

    // Load user's high-detail Woman_01 3D character (zero-gap lossless face + 12-bone rig)
    let realisticWoman: RealisticWomanRig | null = null;
    loadRealisticWoman(
      shadowTex,
      maxAniso,
      (rig) => {
        if (disposed) {
          rig.dispose();
          return;
        }
        realisticWoman = rig;
        scene.add(rig.root);
        partnerB.root.visible = false;
        if (bouquetHolder === 'B') {
          rig.handAnchorLeft.add(bouquet);
          bouquet.position.set(0.02, 0.04, 0.06);
          bouquet.rotation.set(0.45, 0.25, -0.18);
        }
      },
      () => {
        // Keep procedural Partner B fallback gracefully on load failure
      },
      studioEnvTarget?.texture || null,
    );

    // Load user's high-detail men1.glb 3D character (zero-gap lossless face + natural arms-down 12-bone rig)
    let realisticMan: RealisticManRig | null = null;
    loadRealisticMan(
      shadowTex,
      maxAniso,
      (rig) => {
        if (disposed) {
          rig.dispose();
          return;
        }
        realisticMan = rig;
        scene.add(rig.root);
        partnerA.root.visible = false;
        if (bouquetHolder === 'A') {
          rig.handAnchorRight.add(bouquet);
          bouquet.position.set(0.02, 0.04, 0.06);
          bouquet.rotation.set(0.85, 0, 0);
        }
      },
      () => {
        // Keep procedural Partner A fallback gracefully on load failure
      },
      studioEnvTarget?.texture || null,
    );

    // Pre-warm shaders on real GPUs
    if (!isSoftwareGl) {
      renderer.compile(scene, camera);
    }

    // Keyboard & Wheel strolling controls
    const keys: Record<string, boolean> = {};
    const handleKeyDown = (e: KeyboardEvent) => {
      if (
        document.activeElement?.tagName === 'INPUT' ||
        document.activeElement?.tagName === 'TEXTAREA'
      ) {
        return;
      }
      keys[e.code] = true;
    };
    const handleKeyUp = (e: KeyboardEvent) => {
      keys[e.code] = false;
    };
    const handleWheel = (e: WheelEvent) => {
      if (chapterRef.current === 'gallery') {
        e.preventDefault();
        if (autoTourRef.current) onAutoTourChangeRef.current?.(false);
        const nextZ = targetWalkZRef.current - e.deltaY * 0.008;
        if (nextZ < -32.2) {
          onChapterChangeRef.current('finale');
        } else {
          targetWalkZRef.current = THREE.MathUtils.clamp(nextZ, -32.2, 2.2);
        }
      }
    };

    // Raycaster strictly on layer 1 for clicking frames & love letter
    const raycaster = new THREE.Raycaster();
    raycaster.layers.set(1);
    const pointer = new THREE.Vector2();
    let pointerDownPos = { x: 0, y: 0 };
    let lastHoverCheck = 0;

    let lastTouchY: number | null = null;
    const handlePointerDown = (e: PointerEvent) => {
      pointerDownPos = { x: e.clientX, y: e.clientY };
      if (e.pointerType === 'touch' && chapterRef.current === 'gallery') {
        lastTouchY = e.clientY;
      }
    };

    const handlePointerMove = (e: PointerEvent) => {
      if (e.pointerType === 'touch' && lastTouchY !== null && chapterRef.current === 'gallery') {
        const dy = e.clientY - lastTouchY;
        lastTouchY = e.clientY;
        if (Math.abs(dy) > 1.5 && focusedFrameRef.current === null) {
          if (autoTourRef.current) onAutoTourChangeRef.current?.(false);
          const nextZ = targetWalkZRef.current + dy * 0.042;
          if (nextZ < -32.2) {
            onChapterChangeRef.current('finale');
            lastTouchY = null;
          } else {
            targetWalkZRef.current = THREE.MathUtils.clamp(nextZ, -32.2, 2.2);
          }
        }
        return;
      }

      const now = performance.now();
      if (now - lastHoverCheck < 75) return;
      lastHoverCheck = now;

      const rect = renderer.domElement.getBoundingClientRect();
      pointer.x = ((e.clientX - rect.left) / rect.width) * 2 - 1;
      pointer.y = -((e.clientY - rect.top) / rect.height) * 2 + 1;
      raycaster.setFromCamera(pointer, camera);

      const targets =
        chapterRef.current === 'celebration'
          ? [...built.frames.map((f) => f.hitMesh), built.letterHitMesh]
          : built.frames.map((f) => f.hitMesh);
      const hits = raycaster.intersectObjects(targets, false);
      renderer.domElement.style.cursor = hits.length > 0 ? 'pointer' : 'default';
    };

    const handlePointerUp = (e: PointerEvent) => {
      lastTouchY = null;
      const dist = Math.hypot(e.clientX - pointerDownPos.x, e.clientY - pointerDownPos.y);
      if (dist > 10) return;

      const rect = renderer.domElement.getBoundingClientRect();
      pointer.x = ((e.clientX - rect.left) / rect.width) * 2 - 1;
      pointer.y = -((e.clientY - rect.top) / rect.height) * 2 + 1;
      raycaster.setFromCamera(pointer, camera);

      const targets =
        chapterRef.current === 'celebration'
          ? [...built.frames.map((f) => f.hitMesh), built.letterHitMesh]
          : built.frames.map((f) => f.hitMesh);
      const hits = raycaster.intersectObjects(targets, false);
      if (hits.length > 0) {
        const data = hits[0].object.userData as { type?: string; frameIndex?: number };
        if (data.type === 'photo' && typeof data.frameIndex === 'number') {
          if (autoTourRef.current) onAutoTourChangeRef.current?.(false);
          if (chapterRef.current === 'opening') {
            onChapterChangeRef.current('gallery');
          }
          onFrameSelectRef.current(
            focusedFrameRef.current === data.frameIndex ? null : data.frameIndex,
          );
        } else if (data.type === 'letter' && chapterRef.current === 'celebration') {
          onLetterOpenRef.current();
        }
      }
    };

    window.addEventListener('keydown', handleKeyDown);
    window.addEventListener('keyup', handleKeyUp);
    renderer.domElement.addEventListener('wheel', handleWheel, { passive: false });
    renderer.domElement.addEventListener('pointerdown', handlePointerDown);
    renderer.domElement.addEventListener('pointermove', handlePointerMove);
    renderer.domElement.addEventListener('pointerup', handlePointerUp);

    const handleResize = () => {
      if (!container) return;
      const w = container.clientWidth || window.innerWidth;
      const h = container.clientHeight || window.innerHeight;
      camera.aspect = w / Math.max(1, h);
      camera.updateProjectionMatrix();
      renderer.setSize(w, h);
    };
    window.addEventListener('resize', handleResize);

    // WebGL context loss safety
    const handleContextLost = (e: Event) => {
      e.preventDefault();
    };
    renderer.domElement.addEventListener('webglcontextlost', handleContextLost);

    // Animation loop with software-WebGL pacing
    let frameId = 0;
    let disposed = false;
    let lastTime = performance.now();
    let elapsed = 0;
    let walkPhase = 0;
    let tourPhase: 'walk_to' | 'admire' | 'to_finale' = 'walk_to';
    let tourIdx = 0;
    let tourDwell = 0;
    let wasAutoTour = false;
    let coupleXOffset = 0;
    let coupleTurnYaw = Math.PI;
    let kneelBlend = 0;
    let holdHandsBlend = 0;
    let standRiseBlend = 0;
    let offerBlend = 0;
    let celebrationTime = 0;
    let lastProjPush = 0;
    let hairSway = 0;

    function afterDraw(cb: () => void) {
      if (disposed) return;
      const gl = renderer.getContext() as WebGL2RenderingContext;
      if (typeof gl.fenceSync === 'function') {
        const sync = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0);
        gl.flush();
        const poll = () => {
          if (disposed) {
            if (sync) gl.deleteSync(sync);
            return;
          }
          const state = sync && gl.getSyncParameter(sync, gl.SYNC_STATUS);
          if (state === gl.UNSIGNALED) {
            frameId = window.setTimeout(poll, 5);
          } else {
            if (sync) gl.deleteSync(sync);
            frameId = window.setTimeout(cb, 80);
          }
        };
        frameId = window.setTimeout(poll, 5);
      } else {
        frameId = window.setTimeout(cb, 90);
      }
    }

    function computeBlink(time: number, offset: number): number {
      const cycle = (time + offset) % 4.3;
      if (cycle < 0.14) {
        return Math.sin((cycle / 0.14) * Math.PI);
      }
      // Occasional soft double blink
      if (offset > 1 && cycle > 2.45 && cycle < 2.57) {
        return Math.sin(((cycle - 2.45) / 0.12) * Math.PI);
      }
      return 0;
    }

    function resetPose(rig: ReturnType<typeof createPartnerAvatar>) {
      const baseHipY = 0.89 * (rig === partnerA ? 1.01 : 0.945);
      rig.hips.position.set(0, baseHipY, 0);
      rig.hips.rotation.set(0, 0, 0);
      rig.torso.position.set(0, 0.08, 0);
      rig.torso.rotation.set(0, 0, 0);
      rig.neck.rotation.set(0, 0, 0);
      rig.head.rotation.set(0, 0, 0);
      rig.leftArm.rotation.set(0, 0, 0.08);
      rig.rightArm.rotation.set(0, 0, -0.08);
      rig.leftForearm.rotation.set(-0.1, 0, 0);
      rig.rightForearm.rotation.set(-0.1, 0, 0);
      rig.leftHand.rotation.set(0, 0, 0);
      rig.rightHand.rotation.set(0, 0, 0);
      rig.leftLeg.rotation.set(0, 0, 0);
      rig.rightLeg.rotation.set(0, 0, 0);
      rig.leftShin.rotation.set(0, 0, 0);
      rig.rightShin.rotation.set(0, 0, 0);
      rig.leftFoot.rotation.set(0, 0, 0);
      rig.rightFoot.rotation.set(0, 0, 0);
      const baseBrowY = rig === partnerA ? 0.0362 : 0.0348;
      rig.leftBrow.position.y = baseBrowY;
      rig.rightBrow.position.y = baseBrowY;
      if (rig.hairBack) rig.hairBack.rotation.set(0, 0, 0);
    }

    function updateScene(dt: number) {
      elapsed += dt;

      // Full clean reset when user presses Replay
      if (pendingReplayResetRef.current) {
        pendingReplayResetRef.current = false;
        elapsed = 0;
        walkPhase = 0;
        tourPhase = 'walk_to';
        tourIdx = 0;
        tourDwell = 0;
        wasAutoTour = false;
        coupleXOffset = 0;
        coupleTurnYaw = Math.PI;
        kneelBlend = 1;
        holdHandsBlend = 0;
        standRiseBlend = 0;
        offerBlend = 0;
        celebrationTime = 0;
        hairSway = 0;
        walkZRef.current = 5.0;
        targetWalkZRef.current = 5.0;
        bouquetHolder = 'A';
        const anchorA = realisticMan ? realisticMan.handAnchorRight : partnerA.handAnchorRight;
        anchorA.add(bouquet);
        bouquet.position.set(0.02, realisticMan ? 0.04 : -0.02, realisticMan ? 0.06 : 0.05);
        bouquet.rotation.set(realisticMan ? 0.85 : 1.15, 0, 0);
        const isPortraitReset = camera.aspect < 0.85;
        camera.position.set(0.25, isPortraitReset ? 1.85 : 1.7, isPortraitReset ? 10.6 : 9.4);
        _currentLook.set(0, 1.24, 4.9);
      }

      const ch = chapterRef.current;
      const step = openingStepRef.current;

      // Handle celebration burst decay & timer
      if (celebrationBurstRef.current > 0) {
        celebrationBurstRef.current = Math.max(0, celebrationBurstRef.current - dt * 0.52);
      }
      if (ch === 'celebration') {
        celebrationTime += dt;
      } else {
        celebrationTime = 0;
      }

      // Transfer rose bouquet smoothly between Partner A (offering) & Partner B (cradling)
      const desiredHolder: 'A' | 'B' = ch === 'opening' && step < 2 ? 'A' : 'B';
      if (desiredHolder !== bouquetHolder) {
        bouquetHolder = desiredHolder;
        if (desiredHolder === 'A') {
          const anchorA = realisticMan ? realisticMan.handAnchorRight : partnerA.handAnchorRight;
          anchorA.add(bouquet);
          bouquet.position.set(0.02, realisticMan ? 0.04 : -0.02, realisticMan ? 0.06 : 0.05);
          bouquet.rotation.set(realisticMan ? 0.85 : 1.05, 0, 0);
        } else {
          const anchorB = realisticWoman ? realisticWoman.handAnchorLeft : partnerB.handAnchorLeft;
          anchorB.add(bouquet);
          bouquet.position.set(0.02, 0.04, 0.06);
          bouquet.rotation.set(0.45, 0.25, -0.18);
        }
      }

      // 1. Update walking position in Gallery mode (with guided photo-by-photo stop choreography!)
      let walkSpeed = 0;
      let walkDist = 0;
      let targetCoupleX = 0;
      let targetCoupleYaw = Math.PI;
      if (ch === 'gallery') {
        if (keys['KeyW'] || keys['ArrowUp']) {
          if (autoTourRef.current) onAutoTourChangeRef.current?.(false);
          targetWalkZRef.current -= dt * 4.8;
          if (focusedFrameRef.current !== null) onFrameSelectRef.current(null);
        }
        if (keys['KeyS'] || keys['ArrowDown']) {
          if (autoTourRef.current) onAutoTourChangeRef.current?.(false);
          targetWalkZRef.current += dt * 4.8;
          if (focusedFrameRef.current !== null) onFrameSelectRef.current(null);
        }
        targetWalkZRef.current = THREE.MathUtils.clamp(targetWalkZRef.current, -34.2, 2.5);

        if (autoTourRef.current) {
          if (!wasAutoTour) {
            wasAutoTour = true;
            // Pick the closest upcoming photo ahead of current walkZ so Resume continues seamlessly
            const nextIdx = built.frames.findIndex((f) => f.coupleStopZ <= walkZRef.current + 0.6);
            tourIdx = nextIdx >= 0 ? nextIdx : built.frames.length;
            tourPhase = tourIdx < built.frames.length ? 'walk_to' : 'to_finale';
            tourDwell = 0;
            if (focusedFrameRef.current !== null) onFrameSelectRef.current(null);
          }

          if (tourPhase === 'walk_to' && tourIdx < built.frames.length) {
            const targetFrame = built.frames[tourIdx];
            const stopZ = targetFrame.coupleStopZ;
            targetWalkZRef.current = stopZ;
            targetCoupleX = 0;
            targetCoupleYaw = Math.PI;
            if (Math.abs(walkZRef.current - stopZ) < 0.24) {
              tourPhase = 'admire';
              tourDwell = 0;
              onFrameSelectRef.current(tourIdx);
            }
          } else if (tourPhase === 'admire' && tourIdx < built.frames.length) {
            const frame = built.frames[tourIdx];
            targetWalkZRef.current = frame.coupleStopZ;
            const sideSign = frame.wallSide === 'left' ? -1 : 1;
            targetCoupleX = sideSign * 1.15;
            targetCoupleYaw = Math.PI + (frame.wallSide === 'left' ? 0.66 : -0.66);
            tourDwell += dt;
            if (tourDwell >= 3.0) {
              onFrameSelectRef.current(null);
              tourIdx += 1;
              tourDwell = 0;
              tourPhase = tourIdx < built.frames.length ? 'walk_to' : 'to_finale';
            }
          } else {
            // Walk straight down the center into the glowing finale doorway!
            targetCoupleX = 0;
            targetCoupleYaw = Math.PI;
            targetWalkZRef.current -= dt * 2.45;
            if (targetWalkZRef.current < -32.2) {
              wasAutoTour = false;
              onChapterChangeRef.current('finale');
            }
          }
        } else {
          wasAutoTour = false;
          if (focusedFrameRef.current !== null) {
            const frame = built.frames[focusedFrameRef.current];
            if (frame) {
              const sideSign = frame.wallSide === 'left' ? -1 : 1;
              targetCoupleX = sideSign * 1.15;
              targetCoupleYaw = Math.PI + (frame.wallSide === 'left' ? 0.66 : -0.66);
            }
          }
        }

        if (!autoTourRef.current && targetWalkZRef.current < -32.5) {
          onChapterChangeRef.current('finale');
        }

        const prevZ = walkZRef.current;
        const dampRate = autoTourRef.current && tourPhase === 'walk_to' ? 1.85 : 3.8;
        walkZRef.current = THREE.MathUtils.damp(walkZRef.current, targetWalkZRef.current, dampRate, dt);
        // Clamp natural walking speed during guided tour so footsteps always feel unhurried & romantic
        if (autoTourRef.current && tourPhase === 'walk_to') {
          const maxStep = 2.15 * dt;
          if (Math.abs(walkZRef.current - prevZ) > maxStep) {
            walkZRef.current = prevZ + Math.sign(walkZRef.current - prevZ) * maxStep;
          }
        }
        walkDist = Math.abs(walkZRef.current - prevZ);
        walkSpeed = walkDist / Math.max(dt, 0.001);
      } else if (ch === 'finale' || ch === 'celebration') {
        wasAutoTour = false;
        const prevZ = walkZRef.current;
        walkZRef.current = THREE.MathUtils.damp(walkZRef.current, -43.2, 2.2, dt);
        walkDist = Math.abs(walkZRef.current - prevZ);
        walkSpeed = walkDist / Math.max(dt, 0.001);
      } else {
        wasAutoTour = false;
      }

      coupleXOffset = THREE.MathUtils.damp(coupleXOffset, targetCoupleX, 3.0, dt);
      coupleTurnYaw = THREE.MathUtils.damp(coupleTurnYaw, targetCoupleYaw, 3.4, dt);

      // Blend animation weights smoothly
      const targetKneel = ch === 'opening' && step <= 1 ? 1 : 0;
      kneelBlend = THREE.MathUtils.damp(kneelBlend, targetKneel, 4.8, dt);

      const targetOffer = ch === 'opening' && step === 1 ? 1 : 0;
      offerBlend = THREE.MathUtils.damp(offerBlend, targetOffer, 4.5, dt);

      const targetRise = ch === 'opening' && step === 2 ? 1 : 0;
      standRiseBlend = THREE.MathUtils.damp(standRiseBlend, targetRise, 4.2, dt);

      const targetHoldHands = ch === 'opening' ? 0 : 1;
      holdHandsBlend = THREE.MathUtils.damp(holdHandsBlend, targetHoldHands, 4.0, dt);

      // 2. Position & Animate Avatars
      resetPose(partnerA);
      resetPose(partnerB);

      // Organic blinking across every chapter
      const blinkA = computeBlink(elapsed, 0.6);
      const blinkB = computeBlink(elapsed, 2.1);
      partnerA.leftLid.scale.y = 0.06 + blinkA * 1.1;
      partnerA.rightLid.scale.y = 0.06 + blinkA * 1.1;
      partnerB.leftLid.scale.y = 0.06 + blinkB * 1.1;
      partnerB.rightLid.scale.y = 0.06 + blinkB * 1.1;

      if (ch === 'opening') {
        const closeStep = THREE.MathUtils.lerp(0.78, 0.56, standRiseBlend);
        // Subtle 3/4 cinema angle toward camera so faces, beards, hair, tailored suits & eyes read crisply
        partnerA.root.position.set(-closeStep, 0, 5.0);
        partnerA.root.rotation.y = Math.PI / 2 - 0.24;

        partnerB.root.position.set(closeStep, 0, 5.0);
        partnerB.root.rotation.y = -Math.PI / 2 + 0.24;

        // Calm chest breathing + subtle affectionate sway
        const breathA = Math.sin(elapsed * 1.85) * 0.014;
        const breathB = Math.sin(elapsed * 1.85 + 0.7) * 0.013;
        partnerA.torso.position.y = 0.08 + breathA;
        partnerB.torso.position.y = 0.08 + breathB;
        partnerA.torso.rotation.x = Math.sin(elapsed * 1.85) * 0.025;
        partnerB.torso.rotation.z = Math.sin(elapsed * 1.2) * 0.032;

        // Graceful one-knee kneel with realistic hip drop, knee bend & ankle angle
        partnerA.hips.position.y = THREE.MathUtils.lerp(0.8989, 0.525, kneelBlend);
        partnerA.hips.rotation.y = THREE.MathUtils.lerp(0, 0.14, kneelBlend);
        partnerA.leftLeg.rotation.x = THREE.MathUtils.lerp(0, -1.38, kneelBlend);
        partnerA.leftShin.rotation.x = THREE.MathUtils.lerp(0, 1.44, kneelBlend);
        partnerA.leftFoot.rotation.x = THREE.MathUtils.lerp(0, -0.06, kneelBlend);

        partnerA.rightLeg.rotation.x = THREE.MathUtils.lerp(0, 0.36, kneelBlend);
        partnerA.rightShin.rotation.x = THREE.MathUtils.lerp(0, 1.56, kneelBlend);
        partnerA.rightFoot.rotation.x = THREE.MathUtils.lerp(0, 0.42, kneelBlend);

        partnerA.torso.rotation.x += THREE.MathUtils.lerp(0, 0.16, kneelBlend);
        partnerA.torso.rotation.y = THREE.MathUtils.lerp(0, -0.1, kneelBlend);

        if (step < 2) {
          // Beat 0: Shyly lifting roses | Beat 1: Fully offering upward with warm gaze
          const offerLift = THREE.MathUtils.lerp(0, -0.22, offerBlend);
          const gentlyBob = Math.sin(elapsed * 2.1) * 0.03;

          partnerA.rightArm.rotation.x = THREE.MathUtils.lerp(-0.15, -1.18 + offerLift + gentlyBob, kneelBlend);
          partnerA.rightArm.rotation.z = -0.14 * kneelBlend;
          partnerA.rightForearm.rotation.x = THREE.MathUtils.lerp(-0.1, -0.34 + offerBlend * 0.18, kneelBlend);
          partnerA.rightHand.rotation.x = -0.25 * kneelBlend;

          partnerA.leftArm.rotation.x = THREE.MathUtils.lerp(0, -0.82 - offerBlend * 0.18 + gentlyBob, kneelBlend);
          partnerA.leftArm.rotation.z = 0.16 * kneelBlend;
          partnerA.leftForearm.rotation.x = -0.45 * kneelBlend;

          partnerA.neck.rotation.x = THREE.MathUtils.lerp(0, -0.1, kneelBlend);
          partnerA.head.rotation.x = THREE.MathUtils.lerp(0, -0.22 - offerBlend * 0.06, kneelBlend);
          partnerA.head.rotation.z = Math.sin(elapsed * 1.1) * 0.04;
          partnerA.leftBrow.position.y = 0.0362 + offerBlend * 0.005;
          partnerA.rightBrow.position.y = 0.0362 + offerBlend * 0.005;

          // Partner B reacts: curious head tilt -> happy surprise leaning in to receive!
          partnerB.torso.rotation.x = THREE.MathUtils.lerp(0.03, 0.14, offerBlend);
          partnerB.head.rotation.x = THREE.MathUtils.lerp(0.08, 0.14, offerBlend) + Math.sin(elapsed * 1.7) * 0.03;
          partnerB.head.rotation.z = THREE.MathUtils.lerp(0.09, -0.04, offerBlend);
          partnerB.leftBrow.position.y = 0.0348 + offerBlend * 0.0065;
          partnerB.rightBrow.position.y = 0.0348 + offerBlend * 0.0065;

          partnerB.leftArm.rotation.x = THREE.MathUtils.lerp(-0.34, -0.85, offerBlend);
          partnerB.leftArm.rotation.z = THREE.MathUtils.lerp(0.18, 0.06, offerBlend);
          partnerB.leftForearm.rotation.x = THREE.MathUtils.lerp(-0.78, -0.42, offerBlend);
          partnerB.rightArm.rotation.x = THREE.MathUtils.lerp(-0.34, -0.85, offerBlend);
          partnerB.rightArm.rotation.z = THREE.MathUtils.lerp(-0.18, -0.06, offerBlend);
          partnerB.rightForearm.rotation.x = THREE.MathUtils.lerp(-0.78, -0.42, offerBlend);

          bouquet.position.set(0.02, -0.02, 0.05);
          bouquet.rotation.set(1.12 + Math.sin(elapsed * 1.8) * 0.04, 0, 0);
        } else {
          // Beat 2: Partner A stands & smiles softly; Partner B cradles roses close to heart!
          partnerA.leftArm.rotation.x = -0.22;
          partnerA.leftArm.rotation.z = 0.16;
          partnerA.leftForearm.rotation.x = -0.3;
          partnerA.rightArm.rotation.x = -0.18;
          partnerA.rightArm.rotation.z = -0.16;
          partnerA.rightForearm.rotation.x = -0.28;
          partnerA.head.rotation.x = -0.03 + Math.sin(elapsed * 2.0) * 0.025;
          partnerA.head.rotation.z = Math.sin(elapsed * 1.3) * 0.04;

          partnerB.leftArm.rotation.x = -0.78;
          partnerB.leftArm.rotation.z = 0.12;
          partnerB.leftForearm.rotation.x = -0.62;
          partnerB.rightArm.rotation.x = -0.72;
          partnerB.rightArm.rotation.z = -0.2;
          partnerB.rightForearm.rotation.x = -0.68;
          partnerB.head.rotation.x = 0.05 + Math.sin(elapsed * 2.2) * 0.03;
          partnerB.head.rotation.z = -0.05 + Math.sin(elapsed * 1.4) * 0.03;
          partnerB.leftBrow.position.y = 0.039;
          partnerB.rightBrow.position.y = 0.039;
          if (partnerB.hairBack) {
            partnerB.hairBack.rotation.z = Math.sin(elapsed * 1.4) * 0.05;
          }

          bouquet.position.set(0.02, 0.04, 0.06);
          bouquet.rotation.set(0.48, 0.25, -0.18);
        }

        // Cinematic steadicam opening camera with gentle arc & dolly-in across beats
        const isPortrait = camera.aspect < 0.85;
        const targetFov = isPortrait ? 60 : 48;
        if (Math.abs(camera.fov - targetFov) > 0.1) {
          camera.fov = THREE.MathUtils.damp(camera.fov, targetFov, 4, dt);
          camera.updateProjectionMatrix();
        }
        const arcX = Math.sin(elapsed * 0.36) * 0.38 + (step === 1 ? -0.15 : step === 2 ? 0.1 : 0.12);
        const dollyZ = (isPortrait ? 9.65 : 8.15) - standRiseBlend * 0.45 - offerBlend * 0.25;
        _camTargetPos.set(arcX, (isPortrait ? 1.72 : 1.56) + Math.sin(elapsed * 0.5) * 0.035, dollyZ);
        _camLookTarget.set(0.0, isPortrait ? 1.18 : 1.24, 4.95);
      } else {
        // Lifelike ground-locked hand-in-hand gallery stroll & expressive finale choreography
        const cz = walkZRef.current;
        const moving = THREE.MathUtils.smoothstep(walkSpeed, 0.04, 1.55);
        // Drive stride strictly by actual ground distance traveled so feet never skate on marble!
        if (walkDist > 0.0001) {
          walkPhase += walkDist * 2.55;
        }
        const phaseA = walkPhase;
        const phaseB = walkPhase + 0.42; // warm natural couple sync instead of robotic opposite march
        const sinA = Math.sin(phaseA);
        const cosA = Math.cos(phaseA);
        const sinB = Math.sin(phaseB);
        const cosB = Math.cos(phaseB);
        const ampA = moving;
        const ampB = moving * 0.92;

        // Smooth double-frequency pelvis wave (lowest at heel-strike, highest at mid-stance passing)
        const bobA = (0.5 - 0.5 * Math.cos(phaseA * 2)) * 0.022 * ampA;
        const bobB = (0.5 - 0.5 * Math.cos(phaseB * 2)) * 0.02 * ampB;
        const breathe = Math.sin(elapsed * 1.75) * 0.009;
        const idleShift = Math.sin(elapsed * 0.85) * 0.018 * (1 - moving);

        // Generous shoulder/blazer clearance for full-scale realistic scans holding hands
        const halfSpread = 0.46;
        const cosYaw = Math.cos(coupleTurnYaw - Math.PI);
        const sinYaw = Math.sin(coupleTurnYaw - Math.PI);
        partnerA.root.position.set(coupleXOffset - halfSpread * cosYaw, 0, cz + halfSpread * sinYaw);
        partnerA.root.rotation.y = coupleTurnYaw;
        partnerB.root.position.set(coupleXOffset + halfSpread * cosYaw, 0, cz - halfSpread * sinYaw);
        partnerB.root.rotation.y = coupleTurnYaw;

        // Natural pelvis bob, hip sway & subtle torso counter-rotation
        partnerA.hips.position.y = 0.8989 + bobA;
        partnerB.hips.position.y = 0.841 + bobB;
        partnerA.hips.rotation.y = sinA * 0.068 * ampA;
        partnerB.hips.rotation.y = -sinB * 0.065 * ampB;
        partnerA.hips.rotation.z = cosA * 0.022 * ampA + idleShift;
        partnerB.hips.rotation.z = -cosB * 0.026 * ampB - idleShift * 1.15;

        partnerA.torso.position.y = 0.08 + breathe;
        partnerB.torso.position.y = 0.08 + breathe * 0.9;
        partnerA.torso.rotation.y = -sinA * 0.072 * ampA;
        partnerB.torso.rotation.y = sinB * 0.068 * ampB;
        partnerA.torso.rotation.x = 0.042 * ampA;
        partnerB.torso.rotation.x = 0.036 * ampB;
        partnerA.torso.rotation.z = -idleShift * 0.65;
        partnerB.torso.rotation.z = idleShift * 0.7;

        // Joined inner hands reaching warmly forward/inward with clear sleeve separation
        const handWave = sinA * 0.065 * ampA + Math.sin(elapsed * 1.45) * 0.02;
        partnerA.leftArm.rotation.z = 0.22 * holdHandsBlend;
        partnerA.leftArm.rotation.x = (-0.22 + handWave) * holdHandsBlend;
        partnerA.leftForearm.rotation.x = (-0.34 - Math.abs(handWave) * 0.25) * holdHandsBlend;

        partnerB.rightArm.rotation.z = -0.22 * holdHandsBlend;
        partnerB.rightArm.rotation.x = (-0.22 + handWave) * holdHandsBlend;
        partnerB.rightForearm.rotation.x = (-0.34 - Math.abs(handWave) * 0.25) * holdHandsBlend;

        // Outer arms: man keeps relaxed outward swing well clear of his blazer; woman cradles bouquet
        partnerA.rightArm.rotation.z = -0.095;
        partnerA.rightArm.rotation.x = -sinA * 0.24 * ampA;
        partnerA.rightForearm.rotation.x = -0.18 - Math.max(0, sinA * 0.22 * ampA);

        partnerB.leftArm.rotation.x = -0.78 + Math.sin(phaseB * 2) * 0.02 * ampB;
        partnerB.leftArm.rotation.z = 0.1;
        partnerB.leftForearm.rotation.x = -0.58 + Math.sin(elapsed * 1.8) * 0.02;
        const activeAnchorB = realisticWoman ? realisticWoman.handAnchorLeft : partnerB.handAnchorLeft;
        if (bouquetHolder === 'B' && bouquet.parent !== activeAnchorB) {
          activeAnchorB.add(bouquet);
          bouquet.position.set(0.02, 0.04, 0.06);
          bouquet.rotation.set(0.45, 0.25, -0.18);
        }

        // Biomechanical gait solver: straight loading stance knee vs lifted swing knee + heel-to-toe ankle roll
        const solveLeg = (p: number, amp: number): [number, number, number] => {
          const s = Math.sin(p);
          const c = Math.cos(p);
          const hip = s * 0.34 * amp;
          const swingLift = Math.max(0, c);
          const stanceCushion = Math.max(0, s) * Math.max(0, -c);
          const knee = (swingLift * swingLift * 0.68 + stanceCushion * 0.16) * amp + 0.025 * (1 - amp);
          const ankle = THREE.MathUtils.clamp((c * 0.22 - s * 0.08) * amp, -0.16, 0.26);
          return [hip, knee, ankle];
        };

        const [hipAL, kneeAL, ankleAL] = solveLeg(phaseA, ampA);
        const [hipAR, kneeAR, ankleAR] = solveLeg(phaseA + Math.PI, ampA);
        partnerA.leftLeg.rotation.x = hipAL;
        partnerA.rightLeg.rotation.x = hipAR;
        partnerA.leftShin.rotation.x = kneeAL;
        partnerA.rightShin.rotation.x = kneeAR;
        partnerA.leftFoot.rotation.x = ankleAL;
        partnerA.rightFoot.rotation.x = ankleAR;

        const [hipBL, kneeBL, ankleBL] = solveLeg(phaseB, ampB);
        const [hipBR, kneeBR, ankleBR] = solveLeg(phaseB + Math.PI, ampB);
        partnerB.leftLeg.rotation.x = hipBL;
        partnerB.rightLeg.rotation.x = hipBR;
        partnerB.leftShin.rotation.x = kneeBL;
        partnerB.rightShin.rotation.x = kneeBR;
        partnerB.leftFoot.rotation.x = ankleBL;
        partnerB.rightFoot.rotation.x = ankleBR;

        // Secondary hair physics for Partner B
        const targetHairLag = 0.08 * moving + Math.sin(walkPhase) * 0.07 * moving;
        hairSway = THREE.MathUtils.damp(hairSway, targetHairLag, 6.0, dt);
        if (partnerB.hairBack) {
          partnerB.hairBack.rotation.x = Math.max(0, hairSway) + 0.03;
          partnerB.hairBack.rotation.z = Math.sin(walkPhase * 0.5) * 0.06 * moving + Math.sin(elapsed * 1.3) * 0.02;
        }

        // Natural head glances toward nearest artwork or each other!
        if (ch === 'gallery') {
          if (focusedFrameRef.current !== null) {
            const frame = built.frames[focusedFrameRef.current];
            const lookYaw = frame?.wallSide === 'left' ? 0.42 : -0.42;
            partnerA.head.rotation.y = lookYaw;
            partnerB.head.rotation.y = lookYaw;
            partnerA.head.rotation.x = -0.1;
            partnerB.head.rotation.x = -0.1;
          } else {
            const glance = Math.sin(elapsed * 0.65) * 0.22;
            partnerA.head.rotation.y = glance;
            partnerB.head.rotation.y = glance * 0.8 + (Math.sin(elapsed * 0.35) > 0.6 ? -0.35 : 0);
            partnerA.head.rotation.x = -0.05 + Math.sin(elapsed * 0.9) * 0.03;
            partnerB.head.rotation.x = -0.05;
          }
        } else if (ch === 'finale') {
          // Anticipation sway holding hands admiring the finale screen
          const idleSway = Math.sin(elapsed * 1.35) * 0.045;
          partnerA.root.rotation.y = Math.PI - 0.14 + idleSway;
          partnerB.root.rotation.y = Math.PI + 0.14 - idleSway;
          partnerA.head.rotation.x = -0.12;
          partnerB.head.rotation.x = -0.12;
          partnerA.torso.rotation.z = idleSway * 0.6;
          partnerB.torso.rotation.z = -idleSway * 0.6;
        }

        // Joyful expressive celebration dance/hop when user clicks YES
        if (ch === 'celebration') {
          const sway = Math.sin(celebrationTime * 2.8) * 0.12;
          const slowDance = Math.sin(celebrationTime * 1.9);
          partnerA.root.rotation.y = Math.PI - 0.26 + sway;
          partnerB.root.rotation.y = Math.PI + 0.26 - sway;
          partnerA.torso.rotation.z = -0.08 + slowDance * 0.06;
          partnerB.torso.rotation.z = 0.08 - slowDance * 0.06;
          partnerA.leftBrow.position.y = 0.041;
          partnerA.rightBrow.position.y = 0.041;
          partnerB.leftBrow.position.y = 0.0398;
          partnerB.rightBrow.position.y = 0.0398;

          if (celebrationBurstRef.current > 0) {
            const amp = Math.min(1, celebrationBurstRef.current);
            const hop = Math.abs(Math.sin(celebrationTime * 8.6)) * 0.16 * amp;
            partnerA.root.position.y = hop;
            partnerB.root.position.y = hop * 0.94;
            partnerA.rightArm.rotation.z = -0.85 - Math.sin(celebrationTime * 8.6) * 0.22 * amp;
            partnerA.rightArm.rotation.x = -2.2 * amp;
            partnerB.leftArm.rotation.x = -1.05 - Math.sin(celebrationTime * 8.6) * 0.12 * amp;
            if (partnerB.hairBack) {
              partnerB.hairBack.rotation.x = 0.22 * amp + Math.sin(celebrationTime * 8.6) * 0.08;
            }
          } else {
            partnerA.root.position.y = 0;
            partnerB.root.position.y = 0;
            partnerA.head.rotation.y = -0.35;
            partnerB.head.rotation.y = 0.35;
          }
        } else {
          partnerA.root.position.y = 0;
          partnerB.root.position.y = 0;
        }

        // Dynamic mobile portrait framing
        const isPortrait = camera.aspect < 0.85;
        const targetFov = isPortrait ? 60 : 48;
        if (Math.abs(camera.fov - targetFov) > 0.1) {
          camera.fov = THREE.MathUtils.damp(camera.fov, targetFov, 4, dt);
          camera.updateProjectionMatrix();
        }

        // Smooth camera target depending on chapter & focused frame
        if (ch === 'gallery' && focusedFrameRef.current !== null) {
          const frame = built.frames[focusedFrameRef.current];
          if (frame) {
            _camTargetPos.copy(frame.cameraPosition);
            if (isPortrait) {
              // Step back toward corridor center so tall portrait frame fits cleanly on phone screens
              _camTargetPos.x = frame.wallSide === 'left' ? 2.1 : -2.1;
              _camTargetPos.z = frame.worldZ + 0.65;
            }
            _camLookTarget.copy(frame.cameraTarget);
          }
        } else if (ch === 'finale' || ch === 'celebration') {
          const pushIn = ch === 'celebration' ? Math.min(1.1, celebrationTime * 0.25) : 0;
          _camTargetPos.set(
            Math.sin(elapsed * 0.32) * 0.22,
            isPortrait ? 2.68 : 2.52,
            (isPortrait ? -37.2 : -39.2) - pushIn,
          );
          _camLookTarget.set(isPortrait ? 0 : 0.2, isPortrait ? 2.1 : 2.15, -50.8);
        } else {
          _camTargetPos.set(
            Math.sin(elapsed * 0.45) * 0.08,
            (isPortrait ? 2.65 : 2.42) + Math.sin(elapsed * 0.6) * 0.03,
            cz + (isPortrait ? 6.4 : 5.1),
          );
          _camLookTarget.set(0, 1.85, cz - 5.2);
        }
      }

      // Mirror Partner A's animated pose onto the loaded men_01.glb realistic 3D character
      if (realisticMan) {
        realisticMan.root.position.copy(partnerA.root.position);
        realisticMan.root.rotation.copy(partnerA.root.rotation);
        realisticMan.applyPose({
          elapsed,
          hipsY: partnerA.hips.position.y,
          hipsRotY: partnerA.hips.rotation.y,
          hipsRotZ: partnerA.hips.rotation.z,
          torsoYOffset: partnerA.torso.position.y,
          torsoRotX: partnerA.torso.rotation.x,
          torsoRotY: partnerA.torso.rotation.y,
          torsoRotZ: partnerA.torso.rotation.z,
          headRotX: partnerA.head.rotation.x,
          headRotY: partnerA.head.rotation.y,
          headRotZ: partnerA.head.rotation.z,
          leftArmX: partnerA.leftArm.rotation.x,
          leftArmZ: partnerA.leftArm.rotation.z,
          leftForearmX: partnerA.leftForearm.rotation.x,
          rightArmX: partnerA.rightArm.rotation.x,
          rightArmZ: partnerA.rightArm.rotation.z,
          rightForearmX: partnerA.rightForearm.rotation.x,
          leftLegX: partnerA.leftLeg.rotation.x,
          leftShinX: partnerA.leftShin.rotation.x,
          rightLegX: partnerA.rightLeg.rotation.x,
          rightShinX: partnerA.rightShin.rotation.x,
        });
      }

      // Mirror Partner B's animated pose onto the loaded Woman_01 realistic 3D character
      if (realisticWoman) {
        realisticWoman.root.position.copy(partnerB.root.position);
        realisticWoman.root.rotation.copy(partnerB.root.rotation);
        realisticWoman.applyPose({
          elapsed,
          hipsY: partnerB.hips.position.y,
          hipsRotY: partnerB.hips.rotation.y,
          hipsRotZ: partnerB.hips.rotation.z,
          torsoYOffset: partnerB.torso.position.y,
          torsoRotX: partnerB.torso.rotation.x,
          torsoRotY: partnerB.torso.rotation.y,
          torsoRotZ: partnerB.torso.rotation.z,
          headRotX: partnerB.head.rotation.x,
          headRotY: partnerB.head.rotation.y,
          headRotZ: partnerB.head.rotation.z,
          leftArmX: partnerB.leftArm.rotation.x,
          leftArmZ: partnerB.leftArm.rotation.z,
          leftForearmX: partnerB.leftForearm.rotation.x,
          rightArmX: partnerB.rightArm.rotation.x,
          rightArmZ: partnerB.rightArm.rotation.z,
          rightForearmX: partnerB.rightForearm.rotation.x,
          leftLegX: partnerB.leftLeg.rotation.x,
          leftShinX: partnerB.leftShin.rotation.x,
          rightLegX: partnerB.rightLeg.rotation.x,
          rightShinX: partnerB.rightShin.rotation.x,
        });
      }

      // Exponentially damp camera position & look target
      camera.position.x = THREE.MathUtils.damp(camera.position.x, _camTargetPos.x, 3.6, dt);
      camera.position.y = THREE.MathUtils.damp(camera.position.y, _camTargetPos.y, 3.6, dt);
      camera.position.z = THREE.MathUtils.damp(camera.position.z, _camTargetPos.z, 3.6, dt);

      _currentLook.x = THREE.MathUtils.damp(_currentLook.x, _camLookTarget.x, 4.0, dt);
      _currentLook.y = THREE.MathUtils.damp(_currentLook.y, _camLookTarget.y, 4.0, dt);
      _currentLook.z = THREE.MathUtils.damp(_currentLook.z, _camLookTarget.z, 4.0, dt);
      camera.lookAt(_currentLook);

      // Glide 3-point hero portrait rig dynamically around couple using exact world-space facing vector
      const activeZ = ch === 'opening' ? 5.0 : walkZRef.current;
      const faceFwdX = Math.sin(coupleTurnYaw);
      const faceFwdZ = Math.cos(coupleTurnYaw);
      const faceRightX = -faceFwdZ;
      const faceRightZ = faceFwdX;
      const baseCx = ch === 'opening' ? 0 : coupleXOffset * 0.72;

      if (ch === 'opening') {
        coupleKeyLight.position.set(0.95, 2.55, activeZ + 2.35);
        coupleFillLight.position.set(-1.35, 2.15, activeZ + 2.1);
        coupleRimLight.position.set(-0.35, 2.95, activeZ - 2.35);
      } else {
        // Key & fill illuminate actual faces/outfits when turning to frames; rim carves crisp hair & shoulders from camera side
        coupleKeyLight.position.set(
          baseCx + faceRightX * 1.15 + faceFwdX * 1.85,
          2.75,
          activeZ + faceRightZ * 1.15 + faceFwdZ * 1.85,
        );
        coupleFillLight.position.set(
          baseCx - faceRightX * 1.45 + faceFwdX * 1.15,
          2.25,
          activeZ - faceRightZ * 1.45 + faceFwdZ * 1.15,
        );
        coupleRimLight.position.set(
          baseCx - faceFwdX * 2.2 - faceRightX * 0.55,
          2.9,
          activeZ - faceFwdZ * 2.2 - faceRightZ * 0.55,
        );
      }

      // 3. Flicker double-core candle flames organically
      for (const c of built.candleFlames) {
        const flick =
          Math.sin(elapsed * 7.5 + c.phase) * 0.08 + Math.sin(elapsed * 13.0 + c.phase * 1.7) * 0.04;
        c.flame.scale.set(1 + flick * 0.4, 1 + flick, 1 + flick * 0.4);
        c.core.scale.set(0.85 + flick * 0.2, 1.4 + flick * 0.5, 0.85 + flick * 0.2);
        c.halo.scale.setScalar(c.baseScale + flick * 0.14);
        c.halo.material.opacity = 0.6 + flick * 0.24;
      }

      // Animate floating golden atmospheric dust motes
      const posAttr = built.dustMotes.points.geometry.getAttribute(
        'position',
      ) as THREE.BufferAttribute;
      const arr = posAttr.array as Float32Array;
      const base = built.dustMotes.basePositions;
      const phases = built.dustMotes.phases;
      for (let i = 0; i < phases.length; i++) {
        const ph = phases[i];
        arr[i * 3] = base[i * 3] + Math.sin(elapsed * 0.35 + ph) * 0.24;
        arr[i * 3 + 1] = base[i * 3 + 1] + Math.cos(elapsed * 0.28 + ph * 1.3) * 0.18;
        arr[i * 3 + 2] = base[i * 3 + 2] + Math.sin(elapsed * 0.22 + ph * 0.7) * 0.2;
      }
      posAttr.needsUpdate = true;

      // Gentle float on the sealed love letter envelope
      built.envelopeGroup.position.y = 1.03 + Math.sin(elapsed * 2.2) * 0.018;

      // 4. Update instanced falling rose petals
      const burstBoost = 1 + celebrationBurstRef.current * 1.5;
      for (let i = 0; i < built.petals.length; i++) {
        const p = built.petals[i];
        p.y -= p.speedY * burstBoost * dt;
        p.x += Math.sin(elapsed * 1.4 + p.phase) * p.driftX * dt;
        p.z += Math.cos(elapsed * 1.1 + p.phase) * p.driftZ * dt;
        p.rotX += dt * 0.9;
        p.rotY += dt * 0.65;
        p.rotZ += dt * 0.5;

        if (p.y < 0.06) {
          p.y = 5.0 + Math.random() * 0.6;
          p.x = (Math.random() - 0.5) * 8.0;
          p.z = DOOR_Z - 1.5 - Math.random() * 15.0;
        }

        _dummyPos.set(p.x, p.y, p.z);
        _dummyEuler.set(p.rotX, p.rotY, p.rotZ);
        _dummyQuat.setFromEuler(_dummyEuler);
        _dummyScale.setScalar(p.scale);
        _dummyMatrix.compose(_dummyPos, _dummyQuat, _dummyScale);
        built.petalsMesh.setMatrixAt(i, _dummyMatrix);
      }
      built.petalsMesh.instanceMatrix.needsUpdate = true;

      renderer.render(scene, camera);

      // 5. Project finale screen & love letter pedestal coordinates to crisp DOM overlays
      if (
        (ch === 'finale' || ch === 'celebration') &&
        onFinaleProjectionRef.current &&
        elapsed - lastProjPush > 0.04
      ) {
        lastProjPush = elapsed;
        const cw = renderer.domElement.clientWidth || width;
        const chPx = renderer.domElement.clientHeight || height;

        _projVec.copy(built.screenWorldCenter).project(camera);
        _screenLeftVec.set(built.screenWorldCenter.x - 3.1, built.screenWorldCenter.y, built.screenWorldCenter.z).project(camera);
        _screenRightVec.set(built.screenWorldCenter.x + 3.1, built.screenWorldCenter.y, built.screenWorldCenter.z).project(camera);
        _screenTopVec.set(built.screenWorldCenter.x, built.screenWorldCenter.y + 1.525, built.screenWorldCenter.z).project(camera);
        _screenBotVec.set(built.screenWorldCenter.x, built.screenWorldCenter.y - 1.525, built.screenWorldCenter.z).project(camera);

        const screenWpx = Math.abs(_screenRightVec.x - _screenLeftVec.x) * 0.5 * cw;
        const screenHpx = Math.abs(_screenTopVec.y - _screenBotVec.y) * 0.5 * chPx;

        const screenAnchor: ProjectedAnchor = {
          x: (_projVec.x * 0.5 + 0.5) * cw,
          y: (-_projVec.y * 0.5 + 0.5) * chPx,
          visible: _projVec.z < 1 && _projVec.z > -1,
        };

        _projVec.copy(built.letterWorldAnchor).project(camera);
        const letterAnchor: ProjectedAnchor = {
          x: (_projVec.x * 0.5 + 0.5) * cw,
          y: (-_projVec.y * 0.5 + 0.5) * chPx,
          visible: _projVec.z < 1 && _projVec.z > -1,
        };

        onFinaleProjectionRef.current({
          screen: screenAnchor,
          letter: letterAnchor,
          screenWidthPx: screenWpx,
          screenHeightPx: screenHpx,
        });
      }
    }

    function tick() {
      if (disposed) return;
      const now = performance.now();
      const dt = Math.min(0.05, Math.max(0.001, (now - lastTime) / 1000));
      lastTime = now;

      updateScene(dt);

      if (isSoftwareGl) {
        afterDraw(tick);
      } else {
        frameId = window.requestAnimationFrame(tick);
      }
    }

    // Start animation loop
    if (isSoftwareGl) {
      updateScene(0.016);
      afterDraw(tick);
    } else {
      frameId = window.requestAnimationFrame(tick);
    }

    // Silence unused import warning for FINALE_BACK_Z if needed
    void FINALE_BACK_Z;

    const resizeObserver =
      typeof ResizeObserver !== 'undefined' ? new ResizeObserver(handleResize) : null;
    resizeObserver?.observe(container);

    return () => {
      disposed = true;
      window.cancelAnimationFrame(frameId);
      window.clearTimeout(frameId);
      resizeObserver?.disconnect();
      window.removeEventListener('keydown', handleKeyDown);
      window.removeEventListener('keyup', handleKeyUp);
      window.removeEventListener('resize', handleResize);
      renderer.domElement.removeEventListener('wheel', handleWheel);
      renderer.domElement.removeEventListener('pointerdown', handlePointerDown);
      renderer.domElement.removeEventListener('pointermove', handlePointerMove);
      renderer.domElement.removeEventListener('pointerup', handlePointerUp);
      renderer.domElement.removeEventListener('webglcontextlost', handleContextLost);

      built.disposables.forEach((d) => d.dispose());
      realisticMan?.dispose();
      realisticWoman?.dispose();
      shadowTex.dispose();
      envTarget?.dispose();
      studioEnvTarget?.dispose();
      renderer.dispose();
      if (renderer.domElement.parentElement === container) {
        container.removeChild(renderer.domElement);
      }
    };
  }, [museum]);

  if (webglError) {
    return (
      <div className="flex h-full w-full flex-col overflow-y-auto museum-scroll bg-[#0e0d12] px-6 pt-24 pb-32 text-[#f7f3eb]">
        <div className="mx-auto max-w-5xl w-full">
          <div className="mb-8 text-center">
            <p className="text-xs uppercase tracking-[0.18em] text-[#d6b676]">Gallery View</p>
            <h2 className="mt-1 font-editorial text-4xl font-medium text-[#fbf9f5]">
              {museum.title}
            </h2>
            <p className="mt-1 text-sm text-[#d6c9bc]">{museum.subtitle}</p>
          </div>
          <div className="grid grid-cols-1 gap-5 sm:grid-cols-2 lg:grid-cols-3">
            {museum.photos.map((photo, idx) => (
              <button
                key={photo.id}
                type="button"
                onClick={() => onFrameSelect(idx)}
                className="cursor-pointer overflow-hidden rounded-sm border border-[#c5a059]/45 bg-[#1b0c12] text-left transition-transform hover:-translate-y-0.5"
              >
                <div className="aspect-[4/5] w-full overflow-hidden bg-[#14070c]">
                  <img
                    src={photo.imageUrl}
                    alt={photo.title}
                    referrerPolicy="no-referrer"
                    className="h-full w-full object-cover"
                  />
                </div>
                <div className="p-4">
                  <div className="font-editorial text-xl italic text-[#fbf9f5]">{photo.title}</div>
                  <p className="mt-1 text-xs leading-relaxed text-[#d6c9bc]">{photo.wish}</p>
                </div>
              </button>
            ))}
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="relative h-full w-full overflow-hidden">
      <div
        ref={mountRef}
        className="w-full h-full relative overflow-hidden"
        style={{ touchAction: chapter === 'gallery' ? 'none' : 'pan-y' }}
      />
      {/* Subtle photographic radial vignette (no backdrop-blur over WebGL) */}
      <div
        className="pointer-events-none absolute inset-0"
        style={{
          background:
            'radial-gradient(ellipse at center, rgba(0,0,0,0) 58%, rgba(4,4,8,0.48) 100%)',
        }}
        aria-hidden="true"
      />
    </div>
  );
};
