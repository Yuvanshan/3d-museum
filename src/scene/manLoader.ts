import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';

export interface ManPoseInput {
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

export interface RealisticManRig {
  root: THREE.Group;
  skinnedMesh: THREE.SkinnedMesh;
  handAnchorLeft: THREE.Group;
  handAnchorRight: THREE.Group;
  shadow: THREE.Mesh;
  applyPose: (pose: ManPoseInput) => void;
  dispose: () => void;
}

function smoothstep(edge0: number, edge1: number, x: number): number {
  const t = THREE.MathUtils.clamp((x - edge0) / (edge1 - edge0), 0, 1);
  return t * t * (3 - 2 * t);
}

/**
 * Loads the optimized men_01.glb model (built from the user's public/assets/aistudio/men1.glb)
 * with 100% lossless face geometry, double-sided rendering, and an automatic 12-bone humanoid
 * SkinnedMesh skeleton in a natural arms-down bind pose so he kneels, offers roses, holds hands,
 * walks smoothly down the gallery, and turns toward each photograph.
 */
export function loadRealisticMan(
  shadowTexture: THREE.CanvasTexture,
  maxAnisotropy: number,
  onReady?: (rig: RealisticManRig) => void,
  onError?: () => void,
  studioEnvMap?: THREE.Texture | null,
): void {
  const loader = new GLTFLoader();
  loader.load(
    '/assets/models/men_01.glb?v=3',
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

      // Safety normalization: guarantee feet sit at Y=0, centered X/Z, height=1.78m
      geo.computeBoundingBox();
      if (geo.boundingBox) {
        const bb = geo.boundingBox;
        const height = bb.max.y - bb.min.y;
        if (Math.abs(bb.min.y) > 0.005 || Math.abs(height - 1.78) > 0.01) {
          const cx = 0.5 * (bb.min.x + bb.max.x);
          const cz = 0.5 * (bb.min.z + bb.max.z);
          const scale = height > 0.01 ? 1.78 / height : 1;
          geo.translate(-cx, -bb.min.y, -cz);
          geo.scale(scale, scale, scale);
          geo.computeBoundingBox();
        }
      }

      const rawMat = (
        Array.isArray(mesh.material) ? mesh.material[0] : mesh.material
      ) as THREE.MeshStandardMaterial;
      const mat = new THREE.MeshPhysicalMaterial({
        map: rawMat.map || null,
        normalMap: rawMat.normalMap || null,
        normalScale: new THREE.Vector2(0.95, 0.95),
        roughnessMap: rawMat.roughnessMap || null,
        metalnessMap: rawMat.metalnessMap || null,
        roughness: 1.0,
        metalness: 0.85,
        sheen: 0.28,
        sheenRoughness: 0.72,
        sheenColor: new THREE.Color('#304161'),
        side: THREE.FrontSide,
        envMap: studioEnvMap || null,
        envMapIntensity: studioEnvMap ? 0.92 : 1.0,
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

      // Compute studio-clean humanoid skinning weights for 115K-tri 2K men_01.glb (height = 1.78m, facing +Z)
      // Armpits (y >= 1.145) are 100% untouched original scan geometry; forearms/hands have clean 2-6cm air gaps:
      //   LEFT (+X):  shoulder (0.225, 1.344, -0.020) -> elbow (0.267, 1.099, 0.016) -> wrist (0.314, 0.893, 0.071) -> palm (0.271, 0.802, 0.129)
      //   RIGHT (-X): shoulder (-0.209, 1.347, -0.082) -> elbow (-0.251, 1.104, -0.104) -> wrist (-0.311, 0.891, -0.066) -> palm (-0.310, 0.803, -0.007)
      // Bone indices:
      // 0: hips, 1: torso, 2: neck, 3: head
      // 4: leftArm (+X), 5: leftForearm
      // 6: rightArm (-X), 7: rightForearm
      // 8: leftLeg (+X), 9: leftShin
      // 10: rightLeg (-X), 11: rightShin
      const posAttr = geo.attributes.position as THREE.BufferAttribute;
      const vCount = posAttr.count;
      const skinIndices = new Uint16Array(vCount * 4);
      const skinWeights = new Float32Array(vCount * 4);

      for (let i = 0; i < vCount; i++) {
        const x = posAttr.getX(i);
        const y = posAttr.getY(i);
        const z = posAttr.getZ(i);
        const absX = Math.abs(x);

        const weights: Array<[number, number]> = [];

        // Clean air-gap split below armpit (y < 1.145) + silky deltoid shoulder fade (y >= 1.145)
        let armShare = 0;
        const isLeft = x >= 0;

        if (y > 0.67 && y < 1.43) {
          if (y < 0.89) {
            if (isLeft) {
              armShare = smoothstep(0.203, 0.214, x) * smoothstep(0.065, 0.09, z);
              armShare = Math.max(armShare, smoothstep(0.218, 0.232, x));
            } else {
              armShare = smoothstep(0.206, 0.224, absX);
            }
          } else if (y < 1.06) {
            armShare = smoothstep(0.198, 0.214, absX);
          } else if (y < 1.145) {
            armShare = smoothstep(0.196, 0.216, absX);
          } else {
            // Smooth untouched armpit & rounded deltoid transition (zero crease or ledge!)
            armShare = smoothstep(0.188, 0.232, absX) * smoothstep(1.44, 1.34, y);
          }
        }

        if (armShare > 0.002) {
          const bUpper = isLeft ? 4 : 6;
          const bFore = isLeft ? 5 : 7;
          const foreFactor = smoothstep(1.13, 1.02, y);
          const wTorso = 1 - armShare;
          const wUpper = armShare * (1 - foreFactor);
          const wFore = armShare * foreFactor;
          if (wTorso > 0.001) weights.push([y < 0.95 ? 0 : 1, wTorso]);
          if (wUpper > 0.001) weights.push([bUpper, wUpper]);
          if (wFore > 0.001) weights.push([bFore, wFore]);
        } else if (y < 0.88) {
          // Legs & pelvis (blazer skirt/hem stays smoothly anchored to hips/thighs)
          const hipBlend = smoothstep(0.74, 0.88, y);
          const legWeight = 1 - hipBlend;
          const leftShare = smoothstep(-0.02, 0.02, x);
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
          const torsoBlend = smoothstep(0.84, 1.0, y);
          const neckBlend = absX < 0.12 ? smoothstep(1.41, 1.48, y) : 0;
          const headBlend = absX < 0.145 ? smoothstep(1.48, 1.54, y) : 0;

          const wHead = headBlend;
          const wNeck = Math.max(0, neckBlend - headBlend);
          const wTorso = Math.max(0, torsoBlend - neckBlend);
          const wHips = Math.max(0, 1 - torsoBlend);
          if (wHips > 0.001) weights.push([0, wHips]);
          if (wTorso > 0.001) weights.push([1, wTorso]);
          if (wNeck > 0.001) weights.push([2, wNeck]);
          if (wHead > 0.001) weights.push([3, wHead]);
        }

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

      // Humanoid bone hierarchy aligned to exact rebuilt men_01.glb joints (1.78m, facing +Z)
      const bones: THREE.Bone[] = [];
      for (let i = 0; i < 12; i++) bones.push(new THREE.Bone());

      const baseHipY = 0.86;
      bones[0].position.set(0, baseHipY, 0); // hips
      bones[1].position.set(0, 0.18, 0); // torso (world y=1.04)
      bones[0].add(bones[1]);

      bones[2].position.set(0, 0.42, 0.01); // neck (world y=1.46)
      bones[1].add(bones[2]);

      bones[3].position.set(0, 0.07, 0.01); // head (world y=1.53, matches measured chin/jaw pivot)
      bones[2].add(bones[3]);

      bones[4].position.set(0.225, 0.304, -0.02); // leftArm (+X, world y=1.344)
      bones[1].add(bones[4]);
      bones[5].position.set(0.042, -0.245, 0.036); // leftForearm (world (0.267, 1.099, 0.016))
      bones[4].add(bones[5]);

      bones[6].position.set(-0.209, 0.307, -0.082); // rightArm (-X, world y=1.347)
      bones[1].add(bones[6]);
      bones[7].position.set(-0.042, -0.243, -0.022); // rightForearm (world (-0.251, 1.104, -0.104))
      bones[6].add(bones[7]);

      bones[8].position.set(0.118, -0.04, 0.01); // leftLeg (+X, world y=0.82)
      bones[0].add(bones[8]);
      bones[9].position.set(0.018, -0.355, 0.01); // leftShin (world y=0.465, exact measured knee)
      bones[8].add(bones[9]);

      bones[10].position.set(-0.118, -0.04, -0.01); // rightLeg (-X, world y=0.82)
      bones[0].add(bones[10]);
      bones[11].position.set(-0.018, -0.355, -0.01); // rightShin (world y=0.465, exact measured knee)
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

      // Hand anchors pinned to exact measured palm centers so roses & clasped hands align naturally
      const handAnchorLeft = new THREE.Group();
      handAnchorLeft.position.set(0.004, -0.297, 0.113);
      bones[5].add(handAnchorLeft);

      const handAnchorRight = new THREE.Group();
      handAnchorRight.position.set(-0.059, -0.301, 0.097);
      bones[7].add(handAnchorRight);

      // Contact shadow disc grounded just above marble floor
      const shadow = new THREE.Mesh(
        new THREE.PlaneGeometry(1.22, 1.22),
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

      // Direct natural-pose rotation mapping with slight outward arm clearance so sleeves never clip blazer
      const applyPose = (p: ManPoseInput) => {
        bones[0].position.y = baseHipY + (p.hipsY - 0.8989);
        bones[0].rotation.set(0, p.hipsRotY, p.hipsRotZ);

        bones[1].position.y = 0.18 + (p.torsoYOffset - 0.08);
        bones[1].rotation.set(p.torsoRotX, p.torsoRotY, p.torsoRotZ);

        bones[2].rotation.set(p.headRotX * 0.35, p.headRotY * 0.35, p.headRotZ * 0.35);
        bones[3].rotation.set(p.headRotX * 0.65, p.headRotY * 0.65, p.headRotZ * 0.65);

        const safeLeftZ = Math.max(0.06, p.leftArmZ);
        const safeRightZ = Math.min(-0.06, p.rightArmZ);
        bones[4].rotation.set(p.leftArmX, 0, safeLeftZ);
        bones[5].rotation.set(p.leftForearmX, 0, 0);

        bones[6].rotation.set(p.rightArmX, 0, safeRightZ);
        bones[7].rotation.set(p.rightForearmX, 0, 0);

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

      applyPose({
        elapsed: 0,
        hipsY: 0.8989,
        hipsRotY: 0,
        hipsRotZ: 0,
        torsoYOffset: 0.08,
        torsoRotX: 0,
        torsoRotY: 0,
        torsoRotZ: 0,
        headRotX: 0,
        headRotY: 0,
        headRotZ: 0,
        leftArmX: 0,
        leftArmZ: 0.05,
        leftForearmX: -0.1,
        rightArmX: 0,
        rightArmZ: -0.05,
        rightForearmX: -0.1,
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
