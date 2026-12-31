import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';

export interface WomanPoseInput {
  elapsed: number;
  hipsY: number;
  hipsRotY: number;
  hipsRotZ: number;
  torsoYOffset: number;
  torsoRotX: number;
  torsoRotY: number;
  torsoRotZ: number;
  headRotX: number;
  headRotY: number;
  headRotZ: number;
  leftArmX: number; // natural-down frame: negative swings forward (+Z)
  leftArmZ: number; // positive spreads outward (+X)
  leftForearmX: number; // negative bends elbow forward/up
  rightArmX: number;
  rightArmZ: number; // negative spreads outward (-X)
  rightForearmX: number;
  leftLegX: number;
  leftShinX: number;
  rightLegX: number;
  rightShinX: number;
}

export interface RealisticWomanRig {
  root: THREE.Group;
  skinnedMesh: THREE.SkinnedMesh;
  handAnchorLeft: THREE.Group;
  handAnchorRight: THREE.Group;
  shadow: THREE.Mesh;
  applyPose: (pose: WomanPoseInput) => void;
  dispose: () => void;
}

function smoothstep(edge0: number, edge1: number, x: number): number {
  const t = THREE.MathUtils.clamp((x - edge0) / (edge1 - edge0), 0, 1);
  return t * t * (3 - 2 * t);
}

// Reusable scratch math objects (zero per-frame GC)
const _xAxis = new THREE.Vector3(1, 0, 0);
const _zAxis = new THREE.Vector3(0, 0, 1);
const _qDownL = new THREE.Quaternion().setFromAxisAngle(_zAxis, -1.18);
const _qDownR = new THREE.Quaternion().setFromAxisAngle(_zAxis, 1.18);
const _qInvDownL = _qDownL.clone().invert();
const _qInvDownR = _qDownR.clone().invert();
const _qTmp1 = new THREE.Quaternion();
const _qTmp2 = new THREE.Quaternion();

/**
 * Loads the optimized Woman_01 glTF model (built from the user's Woman_01.fbx + Woman_01.fbm.zip)
 * and automatically binds it to a smooth 12-bone humanoid SkinnedMesh skeleton so she stands
 * naturally out of T-pose, holds hands, cradles the rose bouquet, walks, bends her knees,
 * and turns her head smoothly.
 */
export function loadRealisticWoman(
  shadowTexture: THREE.CanvasTexture,
  maxAnisotropy: number,
  onReady?: (rig: RealisticWomanRig) => void,
  onError?: () => void,
  studioEnvMap?: THREE.Texture | null,
): void {
  const loader = new GLTFLoader();
  loader.load(
    '/assets/models/woman_01.glb?v=3',
    (gltf) => {
      let sourceMesh: THREE.Mesh | null = null;
      gltf.scene.traverse((obj) => {
        if (!sourceMesh && (obj as THREE.Mesh).isMesh) {
          sourceMesh = obj as THREE.Mesh;
        }
      });

      if (!sourceMesh) {
        onError?.();
        return;
      }

      const mesh = sourceMesh as THREE.Mesh;
      const geo = mesh.geometry.clone();

      // Safety normalization: guarantee feet sit at Y=0, centered X/Z, height=1.67m
      geo.computeBoundingBox();
      if (geo.boundingBox) {
        const bb = geo.boundingBox;
        const height = bb.max.y - bb.min.y;
        if (Math.abs(bb.min.y) > 0.005 || Math.abs(height - 1.67) > 0.01) {
          const cx = 0.5 * (bb.min.x + bb.max.x);
          const cz = 0.5 * (bb.min.z + bb.max.z);
          const scale = height > 0.01 ? 1.67 / height : 1;
          geo.translate(-cx, -bb.min.y, -cz);
          geo.scale(scale, scale, scale);
          geo.computeBoundingBox();
        }
      }

      // Studio-grade MeshPhysicalMaterial using crisp 4:4:4 2K textures from 8K/4K originals
      const rawMat = (Array.isArray(mesh.material) ? mesh.material[0] : mesh.material) as THREE.MeshStandardMaterial;
      const mat = new THREE.MeshPhysicalMaterial({
        map: rawMat.map || null,
        normalMap: rawMat.normalMap || null,
        normalScale: new THREE.Vector2(0.95, 0.95),
        roughnessMap: rawMat.roughnessMap || null,
        metalnessMap: rawMat.metalnessMap || null,
        roughness: 1.0,
        metalness: 0.92,
        sheen: 0.22,
        sheenRoughness: 0.76,
        sheenColor: new THREE.Color('#3a3742'),
        side: THREE.FrontSide,
        envMap: studioEnvMap || null,
        envMapIntensity: studioEnvMap ? 0.98 : 1.05,
      });
      if (mat.map) {
        mat.map.colorSpace = THREE.SRGBColorSpace;
        mat.map.anisotropy = Math.min(16, Math.max(1, maxAnisotropy));
      }
      if (mat.normalMap) {
        mat.normalMap.anisotropy = Math.min(16, Math.max(1, maxAnisotropy));
      }
      if (mat.roughnessMap) {
        mat.roughnessMap.anisotropy = Math.min(16, Math.max(1, maxAnisotropy));
      }
      if (mat.metalnessMap) {
        mat.metalnessMap.anisotropy = Math.min(16, Math.max(1, maxAnisotropy));
      }

      // Compute smooth automatic humanoid skinning weights (4 influences per vertex)
      const posAttr = geo.attributes.position as THREE.BufferAttribute;
      const vCount = posAttr.count;
      const skinIndices = new Uint16Array(vCount * 4);
      const skinWeights = new Float32Array(vCount * 4);

      // Bone indices:
      // 0: hips, 1: torso, 2: neck, 3: head
      // 4: leftArm (+X), 5: leftForearm
      // 6: rightArm (-X), 7: rightForearm
      // 8: leftLeg (+X), 9: leftShin
      // 10: rightLeg (-X), 11: rightShin
      for (let i = 0; i < vCount; i++) {
        const x = posAttr.getX(i);
        const y = posAttr.getY(i);
        const absX = Math.abs(x);

        const weights: Array<[number, number]> = [];

        if (y > 1.135 && absX > 0.145) {
          // Arm regions strictly above armpit floor (y=1.145) & outside ribcage (|x|=0.145) — zero chest/underarm pinch!
          const isLeft = x >= 0;
          const bUpper = isLeft ? 4 : 6;
          const bFore = isLeft ? 5 : 7;
          const armpitFade = smoothstep(1.135, 1.195, y);
          const armFactor = smoothstep(0.145, 0.23, absX) * armpitFade;
          const foreFactor = smoothstep(0.325, 0.42, absX);
          const wFore = armFactor * foreFactor;
          const wUpper = armFactor * (1 - foreFactor);
          const wTorso = 1 - armFactor;
          if (wTorso > 0.001) weights.push([1, wTorso]);
          if (wUpper > 0.001) weights.push([bUpper, wUpper]);
          if (wFore > 0.001) weights.push([bFore, wFore]);
        } else if (y < 0.84) {
          // Legs & pelvis matched to measured hip (0.835) and knee (0.455)
          const hipBlend = smoothstep(0.71, 0.84, y);
          const legWeight = 1 - hipBlend;
          const leftShare = smoothstep(-0.025, 0.025, x);
          const rightShare = 1 - leftShare;
          const shinBlend = smoothstep(0.51, 0.4, y);

          if (hipBlend > 0.001) weights.push([0, hipBlend]);
          const lwU = legWeight * leftShare * (1 - shinBlend);
          const lwS = legWeight * leftShare * shinBlend;
          const rwU = legWeight * rightShare * (1 - shinBlend);
          const rwS = legWeight * rightShare * shinBlend;
          if (lwU > 0.001) weights.push([8, lwU]);
          if (lwS > 0.001) weights.push([9, lwS]);
          if (rwU > 0.001) weights.push([10, rwU]);
          if (rwS > 0.001) weights.push([11, rwS]);
        } else {
          // Core: hips -> torso -> neck -> head
          const torsoBlend = smoothstep(0.8, 0.96, y);
          const neckBlend = absX < 0.125 ? smoothstep(1.34, 1.4, y) : 0;
          const headBlend = absX < 0.145 ? smoothstep(1.42, 1.49, y) : 0;

          const wHead = headBlend;
          const wNeck = Math.max(0, neckBlend - headBlend);
          const wTorso = Math.max(0, torsoBlend - neckBlend);
          const wHips = Math.max(0, 1 - torsoBlend);
          if (wHips > 0.001) weights.push([0, wHips]);
          if (wTorso > 0.001) weights.push([1, wTorso]);
          if (wNeck > 0.001) weights.push([2, wNeck]);
          if (wHead > 0.001) weights.push([3, wHead]);
        }

        // Normalize top 4 influences strictly to sum = 1.0
        weights.sort((a, b) => b[1] - a[1]);
        const top = weights.slice(0, 4);
        let sum = 0;
        for (let k = 0; k < top.length; k++) sum += top[k][1];
        if (sum <= 0) {
          skinIndices[i * 4] = 0;
          skinWeights[i * 4] = 1;
        } else {
          for (let k = 0; k < top.length; k++) {
            skinIndices[i * 4 + k] = top[k][0];
            skinWeights[i * 4 + k] = top[k][1] / sum;
          }
        }
      }

      geo.setAttribute('skinIndex', new THREE.Uint16BufferAttribute(skinIndices, 4));
      geo.setAttribute('skinWeight', new THREE.Float32BufferAttribute(skinWeights, 4));

      // Create humanoid bone hierarchy matching exact scanned landmark coordinates
      const bones: THREE.Bone[] = [];
      for (let i = 0; i < 12; i++) bones.push(new THREE.Bone());

      const baseHipY = 0.83;
      bones[0].position.set(0, baseHipY, -0.02); // hips (measured y=0.835)
      bones[1].position.set(0, 0.13, 0); // torso (world y=0.96)
      bones[0].add(bones[1]);

      bones[2].position.set(0, 0.42, 0.01); // neck (world y=1.38)
      bones[1].add(bones[2]);

      bones[3].position.set(0, 0.09, 0.01); // head (world y=1.47, exact chin/head pivot)
      bones[2].add(bones[3]);

      bones[4].position.set(0.17, 0.316, -0.01); // leftArm (+X, world (0.17, 1.276, -0.03))
      bones[1].add(bones[4]);
      bones[5].position.set(0.202, -0.04, -0.005); // leftForearm (world (0.372, 1.236, -0.035), exact elbow)
      bones[4].add(bones[5]);

      bones[6].position.set(-0.17, 0.316, -0.01); // rightArm (-X, world (-0.17, 1.276, -0.03))
      bones[1].add(bones[6]);
      bones[7].position.set(-0.202, -0.04, -0.005); // rightForearm (world (-0.372, 1.236, -0.035))
      bones[6].add(bones[7]);

      bones[8].position.set(0.088, -0.035, 0); // leftLeg (+X, world y=0.795)
      bones[0].add(bones[8]);
      bones[9].position.set(0, -0.34, 0); // leftShin (world y=0.455, exact measured knee)
      bones[8].add(bones[9]);

      bones[10].position.set(-0.088, -0.035, 0); // rightLeg (-X, world y=0.795)
      bones[0].add(bones[10]);
      bones[11].position.set(0, -0.34, 0); // rightShin (world y=0.455, exact measured knee)
      bones[10].add(bones[11]);

      const skinnedMesh = new THREE.SkinnedMesh(geo, mat);
      skinnedMesh.castShadow = true;
      skinnedMesh.receiveShadow = true;
      skinnedMesh.frustumCulled = false;

      const root = new THREE.Group();
      root.add(skinnedMesh);
      skinnedMesh.add(bones[0]);

      const skeleton = new THREE.Skeleton(bones);
      skinnedMesh.bind(skeleton);

      // Hand anchors pinned directly to exact measured palm centers ((±0.600, 1.210, -0.032))
      const handAnchorLeft = new THREE.Group();
      handAnchorLeft.position.set(0.228, -0.026, 0.003);
      // Pre-rotate anchor to undo the T-pose arm orientation so bouquet points upward when cradling
      handAnchorLeft.quaternion.copy(_qInvDownL);
      bones[5].add(handAnchorLeft);

      const handAnchorRight = new THREE.Group();
      handAnchorRight.position.set(-0.228, -0.026, 0.003);
      handAnchorRight.quaternion.copy(_qInvDownR);
      bones[7].add(handAnchorRight);

      // Contact shadow disc grounded just above marble floor
      const shadow = new THREE.Mesh(
        new THREE.PlaneGeometry(1.16, 1.16),
        new THREE.MeshBasicMaterial({
          map: shadowTexture,
          transparent: true,
          opacity: 0.78,
          depthWrite: false,
        }),
      );
      shadow.rotation.x = -Math.PI / 2;
      shadow.position.y = 0.015;
      root.add(shadow);

      // Pre-bind pose helper converting natural-down angles into T-pose bone quaternions
      const applyPose = (p: WomanPoseInput) => {
        // Subtle hip & pelvis height relative to procedural avatar baseline (0.841 -> 0.78)
        bones[0].position.y = baseHipY + (p.hipsY - 0.841);
        bones[0].rotation.set(0, p.hipsRotY, p.hipsRotZ);

        bones[1].position.y = 0.13 + (p.torsoYOffset - 0.08);
        bones[1].rotation.set(p.torsoRotX, p.torsoRotY, p.torsoRotZ);

        bones[2].rotation.set(p.headRotX * 0.35, p.headRotY * 0.35, p.headRotZ * 0.35);
        bones[3].rotation.set(p.headRotX * 0.65, p.headRotY * 0.65, p.headRotZ * 0.65);

        // Left arm (+X T-pose -> lower by -1.32 rad around Z -> lift forward around X -> spread around Z)
        _qTmp1.setFromAxisAngle(_xAxis, p.leftArmX);
        _qTmp2.setFromAxisAngle(_zAxis, p.leftArmZ);
        bones[4].quaternion.copy(_qTmp2).multiply(_qTmp1).multiply(_qDownL);

        // Left elbow bend: swing forearm forward/up around local-mapped X axis
        bones[5].quaternion.copy(_qInvDownL).multiply(_qTmp1.setFromAxisAngle(_xAxis, p.leftForearmX)).multiply(_qDownL);

        // Right arm (-X T-pose -> lower by +1.32 rad around Z -> lift forward around X -> spread around Z)
        _qTmp1.setFromAxisAngle(_xAxis, p.rightArmX);
        _qTmp2.setFromAxisAngle(_zAxis, p.rightArmZ);
        bones[6].quaternion.copy(_qTmp2).multiply(_qTmp1).multiply(_qDownR);

        // Right elbow bend
        bones[7].quaternion.copy(_qInvDownR).multiply(_qTmp1.setFromAxisAngle(_xAxis, p.rightForearmX)).multiply(_qDownR);

        // Legs & knees (already point naturally down along -Y in bind pose!)
        bones[8].rotation.set(p.leftLegX, 0, 0);
        bones[9].rotation.set(p.leftShinX, 0, 0);
        bones[10].rotation.set(p.rightLegX, 0, 0);
        bones[11].rotation.set(p.rightShinX, 0, 0);
      };

      const dispose = () => {
        geo.dispose();
        mat.map?.dispose();
        mat.normalMap?.dispose();
        mat.roughnessMap?.dispose();
        mat.metalnessMap?.dispose();
        mat.dispose();
        rawMat.dispose();
        skeleton.dispose();
      };

      // Set comfortable natural initial standing pose immediately
      applyPose({
        elapsed: 0,
        hipsY: 0.841,
        hipsRotY: 0,
        hipsRotZ: 0,
        torsoYOffset: 0.08,
        torsoRotX: 0,
        torsoRotY: 0,
        torsoRotZ: 0,
        headRotX: 0,
        headRotY: 0,
        headRotZ: 0,
        leftArmX: -0.05,
        leftArmZ: 0.08,
        leftForearmX: -0.15,
        rightArmX: -0.05,
        rightArmZ: -0.08,
        rightForearmX: -0.15,
        leftLegX: 0,
        leftShinX: 0,
        rightLegX: 0,
        rightShinX: 0,
      });

      onReady?.({
        root,
        skinnedMesh,
        handAnchorLeft,
        handAnchorRight,
        shadow,
        applyPose,
        dispose,
      });
    },
    undefined,
    () => {
      onError?.();
    },
  );
}
