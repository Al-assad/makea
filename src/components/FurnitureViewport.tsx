import React, { useEffect, useRef } from 'react';
import * as THREE from 'three';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';
import type {
  BuildInteractionKind,
  BuiltPartObject,
  FurnitureModelDefinition,
  PartSpec,
  Vec3,
  VisualStyle,
} from '../types/furniture';
import {
  createAllenKeyObject,
  createScrewdriverObject,
  createWoodenMalletObject,
  stylePartObject,
} from '../three/materials';

export type AppMode = 'inspect' | 'guide' | 'build';
export type GuideDirection = 'assemble' | 'disassemble';

export interface FurnitureViewportProps {
  model: FurnitureModelDefinition;
  /** 'workbench' = full interactive studio; 'showcase' = Home hero turntable with explode/x-ray */
  variant?: 'workbench' | 'showcase';
  mode?: AppMode;
  visualStyle: VisualStyle;
  xray?: boolean;
  explode?: number; // 0..1
  selectedPartId?: string | null;
  onSelectPart?: (partId: string | null) => void;
  onHoverPart?: (partId: string | null) => void;

  // Guide mode props
  guideStepIndex?: number;
  guideDirection?: GuideDirection;
  guideReplayToken?: number;

  // Build mode props
  builtPartIds?: string[];
  activeBuildTaskIndex?: number | null;
  buildRotationOffset?: number;
  buildShowHints?: boolean;
  buildTightenProgress?: number;
  buildMalletHitToken?: number;
  buildSnapFeedbackToken?: number;
  buildErrorShakeToken?: number;
  onClickGhostSlot?: () => void;
  onClickActivePart?: () => void;

  // Camera & test triggers
  resetCameraToken?: number;
  wobbleTestToken?: number;
}

function easeOutCubic(t: number): number {
  return 1 - Math.pow(1 - t, 3);
}

function getResponsiveCamPos(
  base: Vec3,
  container: HTMLDivElement | null,
  target: Vec3 = [0, 0, 0],
  showcase = false,
): Vec3 {
  if (!container) return base;
  const aspect = container.clientWidth / Math.max(1, container.clientHeight);
  let scale = 1;
  if (showcase) {
    if (aspect < 0.85) {
      scale = Math.min(1.62, 1.18 / Math.max(0.48, aspect));
    } else if (aspect < 1.2) {
      scale = 1.28;
    } else {
      scale = 1.22;
    }
  } else if (aspect < 0.85) {
    scale = Math.min(1.42, 0.96 / Math.max(0.5, aspect));
  }
  if (scale === 1) return base;
  return [
    target[0] + (base[0] - target[0]) * scale,
    target[1] + (base[1] - target[1]) * scale * (aspect < 0.85 ? 0.98 : 1),
    target[2] + (base[2] - target[2]) * scale,
  ];
}

function getShowcaseAdjustedTarget(basePos: Vec3, baseTarget: Vec3, showcase: boolean): Vec3 {
  if (!showcase) return baseTarget;
  const dx = basePos[0] - baseTarget[0];
  const dy = basePos[1] - baseTarget[1];
  const dz = basePos[2] - baseTarget[2];
  const dist = Math.hypot(dx, dy, dz);
  return [baseTarget[0], Math.max(0, baseTarget[1] - dist * 0.042), baseTarget[2]];
}

export const FurnitureViewport: React.FC<FurnitureViewportProps> = (props) => {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const propsRef = useRef(props);
  propsRef.current = props;

  const isShowcase = props.variant === 'showcase';
  const defaultCamPos = isShowcase ? props.model.meta.heroCameraPos : props.model.meta.defaultCameraPos;
  const defaultCamTarget = isShowcase ? props.model.meta.heroCameraTarget : props.model.meta.defaultCameraTarget;

  const animStateRef = useRef({
    stepAnimStart: performance.now(),
    snapStart: 0,
    shakeStart: 0,
    malletHitStart: 0,
    wobbleStart: 0,
    hoveredPartId: null as string | null,
    camGoalPos: new THREE.Vector3(...defaultCamPos),
    camGoalTarget: new THREE.Vector3(...defaultCamTarget),
    camLerpActive: false,
    userInteractedShowcase: false,
  });

  // Update camera on Guide step / direction change
  useEffect(() => {
    animStateRef.current.stepAnimStart = performance.now();
    if (props.mode === 'guide') {
      const steps = props.model.steps;
      const idx = props.guideStepIndex ?? 0;
      const dir = props.guideDirection ?? 'assemble';
      const actualStepIdx = dir === 'assemble' ? idx : steps.length - 1 - idx;
      const step = steps[actualStepIdx];
      if (step) {
        const pos = getResponsiveCamPos(step.cameraPos, containerRef.current);
        animStateRef.current.camGoalPos.set(...pos);
        animStateRef.current.camGoalTarget.set(...step.cameraTarget);
        animStateRef.current.camLerpActive = true;
      }
    }
  }, [props.model, props.mode, props.guideStepIndex, props.guideDirection, props.guideReplayToken]);

  // Update camera on Build active task change
  useEffect(() => {
    if (props.mode === 'build') {
      const taskIdx = props.activeBuildTaskIndex ?? null;
      if (taskIdx === null) {
        const pos = getResponsiveCamPos(props.model.meta.defaultCameraPos, containerRef.current);
        animStateRef.current.camGoalPos.set(...pos);
        animStateRef.current.camGoalTarget.set(...props.model.meta.defaultCameraTarget);
        animStateRef.current.camLerpActive = true;
        return;
      }
      const task = props.model.buildTasks[taskIdx];
      if (task) {
        const part = props.model.parts.find((p) => p.id === task.primaryPartId);
        const step = part ? props.model.steps[part.stepIndex] : undefined;
        if (step) {
          const pos = getResponsiveCamPos(step.cameraPos, containerRef.current);
          animStateRef.current.camGoalPos.set(...pos);
          animStateRef.current.camGoalTarget.set(...step.cameraTarget);
          animStateRef.current.camLerpActive = true;
        }
      }
    }
  }, [props.model, props.mode, props.activeBuildTaskIndex]);

  useEffect(() => {
    if ((props.buildSnapFeedbackToken ?? 0) > 0) {
      animStateRef.current.snapStart = performance.now();
    }
  }, [props.buildSnapFeedbackToken]);

  useEffect(() => {
    if ((props.buildErrorShakeToken ?? 0) > 0) {
      animStateRef.current.shakeStart = performance.now();
    }
  }, [props.buildErrorShakeToken]);

  useEffect(() => {
    if ((props.buildMalletHitToken ?? 0) > 0) {
      animStateRef.current.malletHitStart = performance.now();
    }
  }, [props.buildMalletHitToken]);

  useEffect(() => {
    if ((props.resetCameraToken ?? 0) > 0) {
      const basePos =
        props.variant === 'showcase'
          ? props.model.meta.heroCameraPos
          : props.model.meta.defaultCameraPos;
      const baseTarget =
        props.variant === 'showcase'
          ? props.model.meta.heroCameraTarget
          : props.model.meta.defaultCameraTarget;
      const adjTarget = getShowcaseAdjustedTarget(basePos, baseTarget, props.variant === 'showcase');
      const pos = getResponsiveCamPos(basePos, containerRef.current, adjTarget, props.variant === 'showcase');
      animStateRef.current.camGoalPos.set(...pos);
      animStateRef.current.camGoalTarget.set(...adjTarget);
      animStateRef.current.camLerpActive = true;
    }
  }, [props.resetCameraToken, props.model, props.variant]);

  useEffect(() => {
    if ((props.wobbleTestToken ?? 0) > 0) {
      animStateRef.current.wobbleStart = performance.now();
    }
  }, [props.wobbleTestToken]);

  // Rebuild Three.js scene cleanly whenever `model.meta.id` or `variant` changes
  useEffect(() => {
    const container = containerRef.current;
    if (!container) return;

    const currentModel = propsRef.current.model;
    const partMap: Record<string, PartSpec> = Object.fromEntries(
      currentModel.parts.map((p) => [p.id, p]),
    );
    const showcaseMode = propsRef.current.variant === 'showcase';
    const initCamPos = showcaseMode
      ? currentModel.meta.heroCameraPos
      : currentModel.meta.defaultCameraPos;
    const initCamTarget = getShowcaseAdjustedTarget(
      initCamPos,
      showcaseMode
        ? currentModel.meta.heroCameraTarget
        : currentModel.meta.defaultCameraTarget,
      showcaseMode,
    );

    animStateRef.current.userInteractedShowcase = false;
    animStateRef.current.camLerpActive = false;

    // Background seamlessly matches cozy sunlit studio backdrop
    const scene = new THREE.Scene();
    scene.background = showcaseMode ? null : new THREE.Color('#F3EFE4');

    const camera = new THREE.PerspectiveCamera(
      35,
      container.clientWidth / Math.max(1, container.clientHeight),
      0.05,
      25,
    );
    camera.position.set(
      ...getResponsiveCamPos(initCamPos, container, initCamTarget, showcaseMode),
    );

    const renderer = new THREE.WebGLRenderer({
      antialias: true,
      alpha: showcaseMode,
      powerPreference: 'high-performance',
    });
    renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
    renderer.setSize(container.clientWidth, container.clientHeight);
    renderer.shadowMap.enabled = true;
    renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.05;
    container.appendChild(renderer.domElement);

    const controls = new OrbitControls(camera, renderer.domElement);
    controls.enableDamping = true;
    controls.dampingFactor = 0.068;
    controls.enablePan = !showcaseMode;
    controls.enableZoom = true;
    controls.minDistance = 0.45;
    controls.maxDistance = 6.5;
    controls.maxPolarAngle = Math.PI * 0.52;
    controls.target.set(...initCamTarget);
    controls.update();

    const onControlStart = () => {
      animStateRef.current.camLerpActive = false;
      animStateRef.current.userInteractedShowcase = true;
    };
    controls.addEventListener('start', onControlStart);

    // Warm Cozy Low-Poly Game Lighting
    const hemiLight = new THREE.HemisphereLight(0xfffdf7, 0xe8dec9, 1.32);
    scene.add(hemiLight);

    const keyLight = new THREE.DirectionalLight(0xfff9ee, 1.04);
    keyLight.position.set(2.0, 3.4, 2.3);
    keyLight.castShadow = true;
    keyLight.shadow.mapSize.set(2048, 2048);
    keyLight.shadow.camera.near = 0.4;
    keyLight.shadow.camera.far = 11;
    keyLight.shadow.camera.left = -1.9;
    keyLight.shadow.camera.right = 1.9;
    keyLight.shadow.camera.top = 2.5;
    keyLight.shadow.camera.bottom = -1.5;
    keyLight.shadow.bias = -0.00045;
    keyLight.shadow.radius = 4.2;
    scene.add(keyLight);

    const fillLight = new THREE.DirectionalLight(0xdcebff, 0.5);
    fillLight.position.set(-2.2, 1.6, -1.5);
    scene.add(fillLight);

    // Cozy Low-Poly Circular Wooden Turntable Pedestal + Soft Shadow Catcher
    const floorGeo = new THREE.PlaneGeometry(10, 10);
    const floorMat = new THREE.ShadowMaterial({ opacity: 0.11, color: 0x3b3123 });
    const floor = new THREE.Mesh(floorGeo, floorMat);
    floor.rotation.x = -Math.PI / 2;
    floor.position.y = -0.019;
    floor.receiveShadow = true;
    scene.add(floor);

    const r = Math.max(0.32, currentModel.meta.floorRingRadius);
    const studioMarks = new THREE.Group();

    const discMat = new THREE.MeshStandardMaterial({
      color: 0xece5d4,
      roughness: 0.92,
      metalness: 0.02,
    });
    const rimMat = new THREE.MeshStandardMaterial({
      color: 0xd9ceb8,
      roughness: 0.88,
      metalness: 0.02,
    });

    const pedestalGeo = new THREE.CylinderGeometry(r * 1.05, r * 1.1, 0.018, 48);
    const pedestal = new THREE.Mesh(pedestalGeo, [rimMat, discMat, rimMat]);
    pedestal.position.y = -0.0095;
    pedestal.receiveShadow = true;
    pedestal.castShadow = true;
    studioMarks.add(pedestal);

    // Subtle inset craft groove ring + tiny IKEA blue north notch on turntable
    const grooveGeo = new THREE.RingGeometry(r * 0.92, r * 0.945, 48);
    grooveGeo.rotateX(-Math.PI / 2);
    const grooveMat = new THREE.MeshBasicMaterial({
      color: 0xd0c4ab,
      transparent: true,
      opacity: 0.65,
      side: THREE.DoubleSide,
    });
    const grooveMesh = new THREE.Mesh(grooveGeo, grooveMat);
    grooveMesh.position.y = 0.0002;
    studioMarks.add(grooveMesh);

    const notchGeo = new THREE.BoxGeometry(0.024, 0.002, 0.008);
    const notchMat = new THREE.MeshBasicMaterial({ color: 0x0058a3 });
    const notchMesh = new THREE.Mesh(notchGeo, notchMat);
    notchMesh.position.set(0, 0.0005, r * 0.99);
    studioMarks.add(notchMesh);

    scene.add(studioMarks);

    const spawnDropStart = showcaseMode ? performance.now() : 0;

    // Build Furniture Parts + Ghost Parts
    const furnitureRoot = new THREE.Group();
    scene.add(furnitureRoot);

    const partsMap: Map<string, BuiltPartObject> = currentModel.buildParts();
    const ghostMap: Map<string, BuiltPartObject> = showcaseMode
      ? new Map()
      : currentModel.buildParts();

    const interactiveMeshes: THREE.Mesh[] = [];
    const ghostMeshes: THREE.Mesh[] = [];

    partsMap.forEach((built) => {
      furnitureRoot.add(built.group);
      built.meshes.forEach((m) => interactiveMeshes.push(m));
    });

    const ghostRoot = new THREE.Group();
    furnitureRoot.add(ghostRoot);
    ghostMap.forEach((built) => {
      built.group.visible = false;
      ghostRoot.add(built.group);
      built.meshes.forEach((m) => {
        m.userData.isGhost = true;
        ghostMeshes.push(m);
      });
    });

    // Exploded-View Subtle Dashed Guide Lines
    const guideLinesGroup = new THREE.Group();
    furnitureRoot.add(guideLinesGroup);
    const guideLineMap = new Map<string, THREE.Line>();
    const guideLineMat = new THREE.LineDashedMaterial({
      color: 0xa7a196,
      dashSize: 0.014,
      gapSize: 0.01,
      transparent: true,
      opacity: 0.55,
    });

    currentModel.parts.forEach((spec) => {
      const geo = new THREE.BufferGeometry().setFromPoints([
        new THREE.Vector3(...spec.assembledPos),
        new THREE.Vector3(...spec.assembledPos),
      ]);
      const line = new THREE.Line(geo, guideLineMat);
      line.visible = false;
      guideLinesGroup.add(line);
      guideLineMap.set(spec.id, line);
    });

    // Animated Low-Poly Workshop Tools (Allen Key, Wooden Mallet, IKEA-Blue Screwdriver)
    const allenKey = createAllenKeyObject();
    allenKey.visible = false;
    furnitureRoot.add(allenKey);

    const woodenMallet = createWoodenMalletObject();
    woodenMallet.visible = false;
    furnitureRoot.add(woodenMallet);

    const screwdriver = createScrewdriverObject();
    screwdriver.visible = false;
    furnitureRoot.add(screwdriver);

    // Raycasting
    const raycaster = new THREE.Raycaster();
    const pointer = new THREE.Vector2();
    let pointerDownPos = { x: 0, y: 0 };

    const updatePointer = (e: PointerEvent) => {
      const rect = renderer.domElement.getBoundingClientRect();
      pointer.x = ((e.clientX - rect.left) / rect.width) * 2 - 1;
      pointer.y = -((e.clientY - rect.top) / rect.height) * 2 + 1;
    };

    const pickPart = (): { partId: string | null; isGhost: boolean } => {
      raycaster.setFromCamera(pointer, camera);

      if (propsRef.current.mode === 'build') {
        const visibleGhosts = ghostMeshes.filter((m) => m.parent?.visible);
        const ghostHits = raycaster.intersectObjects(visibleGhosts, false);
        if (ghostHits.length > 0) {
          return { partId: ghostHits[0].object.userData.partId ?? null, isGhost: true };
        }
      }

      const visibleMeshes = interactiveMeshes.filter((m) => m.parent?.visible);
      const hits = raycaster.intersectObjects(visibleMeshes, false);
      if (hits.length > 0) {
        return { partId: hits[0].object.userData.partId ?? null, isGhost: false };
      }
      return { partId: null, isGhost: false };
    };

    const onPointerMove = (e: PointerEvent) => {
      if (showcaseMode) {
        renderer.domElement.style.cursor = 'grab';
        return;
      }
      updatePointer(e);
      const { partId, isGhost } = pickPart();
      const prev = animStateRef.current.hoveredPartId;
      if (partId !== prev) {
        animStateRef.current.hoveredPartId = partId;
        propsRef.current.onHoverPart?.(partId);
      }
      renderer.domElement.style.cursor = isGhost || partId ? 'pointer' : 'grab';
    };

    const onPointerDown = (e: PointerEvent) => {
      pointerDownPos = { x: e.clientX, y: e.clientY };
    };

    const onPointerUp = (e: PointerEvent) => {
      if (showcaseMode) return;
      const dist = Math.hypot(e.clientX - pointerDownPos.x, e.clientY - pointerDownPos.y);
      if (dist > 8) return;
      updatePointer(e);
      const { partId, isGhost } = pickPart();
      if (propsRef.current.mode === 'build') {
        if (isGhost) {
          propsRef.current.onClickGhostSlot?.();
          return;
        }
        const activeIdx = propsRef.current.activeBuildTaskIndex ?? null;
        const activeTask = activeIdx !== null ? currentModel.buildTasks[activeIdx] : null;
        if (partId && activeTask && activeTask.partIds.includes(partId)) {
          propsRef.current.onClickActivePart?.();
          return;
        }
      }
      propsRef.current.onSelectPart?.(partId);
    };

    renderer.domElement.addEventListener('pointermove', onPointerMove);
    renderer.domElement.addEventListener('pointerdown', onPointerDown);
    renderer.domElement.addEventListener('pointerup', onPointerUp);

    const resizeObserver = new ResizeObserver(() => {
      if (!container) return;
      const w = container.clientWidth;
      const h = container.clientHeight;
      if (w === 0 || h === 0) return;
      camera.aspect = w / h;
      camera.updateProjectionMatrix();
      renderer.setSize(w, h);
    });
    resizeObserver.observe(container);

    let rafId = 0;
    const smoothRotMap = new Map<string, number>();

    const animate = (now: number) => {
      rafId = requestAnimationFrame(animate);
      const p = propsRef.current;
      const st = animStateRef.current;
      const mode: AppMode = showcaseMode ? 'inspect' : (p.mode ?? 'inspect');
      const xray = p.xray ?? false;

      if (st.camLerpActive) {
        camera.position.lerp(st.camGoalPos, 0.085);
        controls.target.lerp(st.camGoalTarget, 0.085);
        if (
          camera.position.distanceTo(st.camGoalPos) < 0.004 &&
          controls.target.distanceTo(st.camGoalTarget) < 0.004
        ) {
          st.camLerpActive = false;
        }
      }

      // Gentle ambient turntable spin in Home showcase until user touches it
      if (showcaseMode && !st.userInteractedShowcase) {
        furnitureRoot.rotation.y = Math.sin(now * 0.00042) * 0.44;
        studioMarks.rotation.y = furnitureRoot.rotation.y;
      }

      controls.update();

      // Juicy toy drop-in spring entrance on Home turntable + Wobble test
      let rootY = 0;
      let sx = 1;
      let sy = 1;
      let sz = 1;
      let rz = 0;

      if (spawnDropStart > 0) {
        const dt = (now - spawnDropStart) / 1000;
        if (dt < 0.52) {
          if (dt < 0.16) {
            const u = dt / 0.16;
            rootY = (1 - u * u) * 0.12;
            sy = 1 + (1 - u) * 0.04;
            sx = 1 - (1 - u) * 0.02;
            sz = sx;
          } else {
            const b = dt - 0.16;
            const squash = Math.sin(b * 24) * Math.exp(-b * 9.5) * 0.045;
            sy = 1 - squash;
            sx = 1 + squash * 0.48;
            sz = sx;
          }
        }
      }

      if (st.wobbleStart > 0) {
        const elapsed = (now - st.wobbleStart) / 1000;
        if (elapsed < 1.1) {
          const decay = Math.exp(-elapsed * 4.2);
          const press = Math.sin(elapsed * 17) * 0.022 * decay;
          sx *= 1 + press * 0.45;
          sy *= 1 - press;
          sz *= 1 + press * 0.45;
          rz = Math.sin(elapsed * 21) * 0.028 * decay;
        } else {
          st.wobbleStart = 0;
        }
      }

      furnitureRoot.position.y = rootY;
      furnitureRoot.scale.set(sx, sy, sz);
      furnitureRoot.rotation.z = rz;

      allenKey.visible = false;
      woodenMallet.visible = false;
      screwdriver.visible = false;
      ghostMap.forEach((g) => {
        g.group.visible = false;
      });
      guideLineMap.forEach((l) => {
        l.visible = false;
      });

      if (mode === 'inspect') {
        const ex = p.explode ?? 0;
        currentModel.parts.forEach((spec) => {
          const obj = partsMap.get(spec.id);
          if (!obj) return;
          obj.group.visible = true;

          const isSelected = !showcaseMode && p.selectedPartId === spec.id;
          const popBoost = isSelected ? 0.14 : 0;
          const effEx = ex + popBoost;

          const tx = spec.assembledPos[0] + spec.explodeOffset[0] * effEx;
          const ty =
            spec.assembledPos[1] +
            spec.explodeOffset[1] * effEx +
            (isSelected && Math.hypot(...spec.explodeOffset) < 0.05 ? 0.025 : 0);
          const tz = spec.assembledPos[2] + spec.explodeOffset[2] * effEx;
          obj.group.position.lerp(new THREE.Vector3(tx, ty, tz), 0.18);
          obj.group.rotation.set(...spec.assembledRot);

          stylePartObject(obj, {
            visualStyle: p.visualStyle,
            xray,
            selected: isSelected,
            hovered: !showcaseMode && st.hoveredPartId === spec.id,
            activeStep: false,
          });

          if (ex > 0.04) {
            const line = guideLineMap.get(spec.id);
            if (line) {
              line.visible = true;
              const posAttr = line.geometry.getAttribute('position') as THREE.BufferAttribute;
              posAttr.setXYZ(0, spec.assembledPos[0], spec.assembledPos[1], spec.assembledPos[2]);
              posAttr.setXYZ(1, obj.group.position.x, obj.group.position.y, obj.group.position.z);
              posAttr.needsUpdate = true;
              line.computeLineDistances();
            }
          }
        });
      } else if (mode === 'guide') {
        const isAssemble = (p.guideDirection ?? 'assemble') === 'assemble';
        const stepIdx = p.guideStepIndex ?? 0;
        const actualStepIdx = isAssemble
          ? stepIdx
          : currentModel.steps.length - 1 - stepIdx;
        const currentStep = currentModel.steps[actualStepIdx];

        const rawT = Math.min(1, (now - st.stepAnimStart) / 950);
        const eased = easeOutCubic(rawT);

        currentModel.parts.forEach((spec) => {
          const obj = partsMap.get(spec.id);
          if (!obj) return;
          const isCurrent = spec.stepIndex === actualStepIdx;
          const isDone = spec.stepIndex < actualStepIdx;

          if (!isDone && !isCurrent) {
            obj.group.visible = false;
            return;
          }

          obj.group.visible = true;
          let px = spec.assembledPos[0];
          let py = spec.assembledPos[1];
          let pz = spec.assembledPos[2];
          let rx = spec.assembledRot[0];
          let ry = spec.assembledRot[1];
          let rz = spec.assembledRot[2];

          if (isCurrent) {
            const factor = isAssemble ? 1 - eased : eased;
            px += spec.approachOffset[0] * factor;
            py += spec.approachOffset[1] * factor;
            pz += spec.approachOffset[2] * factor;

            if (spec.screwAxis) {
              const spin = (isAssemble ? 1 - eased : eased) * Math.PI * 4;
              if (spec.screwAxis === 'x') rx += spin;
              if (spec.screwAxis === 'y') ry += spin;
              if (spec.screwAxis === 'z') rz += spin;
            }
          }

          obj.group.position.set(px, py, pz);
          obj.group.rotation.set(rx, ry, rz);

          stylePartObject(obj, {
            visualStyle: p.visualStyle,
            xray,
            selected: p.selectedPartId === spec.id,
            hovered: st.hoveredPartId === spec.id,
            activeStep: isCurrent,
          });
        });

        if (currentStep?.usesAllenKey && rawT < 0.96) {
          const hwId = currentStep.partIds.find((id) => partMap[id]?.screwAxis);
          if (hwId) {
            const hwObj = partsMap.get(hwId);
            const hwSpec = partMap[hwId];
            if (hwObj && hwSpec) {
              allenKey.visible = true;
              allenKey.position.copy(hwObj.group.position);
              allenKey.rotation.set(...hwSpec.assembledRot);
              const turnAngle = (isAssemble ? eased : 1 - eased) * Math.PI * 3.5;
              allenKey.rotateY(turnAngle);
            }
          }
        }
      } else if (mode === 'build') {
        const builtSet = new Set(p.builtPartIds ?? []);
        const activeIdx = p.activeBuildTaskIndex ?? null;
        const activeTask = activeIdx !== null ? currentModel.buildTasks[activeIdx] : null;
        const activeIds = new Set(activeTask ? activeTask.partIds : []);
        const rotOffset = p.buildRotationOffset ?? 0;
        const tightenProg = p.buildTightenProgress ?? 0;

        let shakeOffset = 0;
        if (st.shakeStart > 0) {
          const dt = (now - st.shakeStart) / 1000;
          if (dt < 0.36) {
            shakeOffset = Math.sin(dt * 42) * 0.014 * (1 - dt / 0.36);
          } else {
            st.shakeStart = 0;
          }
        }

        const snapDt = st.snapStart > 0 ? (now - st.snapStart) / 1000 : 10;

        currentModel.parts.forEach((spec) => {
          const obj = partsMap.get(spec.id);
          if (!obj) return;

          if (builtSet.has(spec.id)) {
            obj.group.visible = true;
            obj.group.position.lerp(new THREE.Vector3(...spec.assembledPos), 0.24);
            obj.group.rotation.set(...spec.assembledRot);

            stylePartObject(obj, {
              visualStyle: p.visualStyle,
              xray,
              selected: p.selectedPartId === spec.id,
              hovered: st.hoveredPartId === spec.id,
              activeStep:
                snapDt < 0.38 &&
                activeTask !== null &&
                spec.stepIndex === (partMap[activeTask.primaryPartId]?.stepIndex ?? 0) - 1,
            });
            return;
          }

          if (activeIds.has(spec.id) && activeTask) {
            if (p.buildShowHints ?? true) {
              const ghost = ghostMap.get(spec.id);
              if (ghost) {
                ghost.group.visible = true;
                ghost.group.position.set(...spec.assembledPos);
                ghost.group.rotation.set(...spec.assembledRot);
                const isAligned = !activeTask.needsAlignment || rotOffset % 4 === 0;
                stylePartObject(ghost, {
                  visualStyle: p.visualStyle,
                  xray: false,
                  selected: false,
                  hovered: false,
                  activeStep: false,
                  ghost: true,
                  ghostAligned: isAligned,
                });
              }
            }

            obj.group.visible = true;
            const interaction: BuildInteractionKind =
              activeTask.interaction ?? (spec.screwAxis ? 'screw' : 'snap');
            const prog = Math.min(1, Math.max(0, tightenProg));

            if (interaction === 'screw') {
              const hoverBob = prog > 0 ? 0 : Math.sin(now * 0.0032) * 0.005;
              const approachScale = 0.85 * (1 - prog);
              const floatPos = new THREE.Vector3(
                spec.assembledPos[0] + spec.approachOffset[0] * approachScale + shakeOffset,
                spec.assembledPos[1] + spec.approachOffset[1] * approachScale + hoverBob,
                spec.assembledPos[2] + spec.approachOffset[2] * approachScale,
              );
              obj.group.position.lerp(floatPos, prog > 0 ? 0.35 : 0.2);

              const spin = prog * Math.PI * 5;
              const sAxis = spec.screwAxis ?? 'y';
              obj.group.rotation.set(
                spec.assembledRot[0] + (sAxis === 'x' ? spin : 0),
                spec.assembledRot[1] + (sAxis === 'y' ? spin : 0),
                spec.assembledRot[2] + (sAxis === 'z' ? spin : 0),
              );

              if (spec.id === activeTask.primaryPartId) {
                allenKey.visible = true;
                allenKey.position.copy(obj.group.position);
                allenKey.rotation.set(...spec.assembledRot);
                allenKey.rotateY(spin + Math.sin(now * 0.004) * (prog > 0 ? 0 : 0.14));
              }
            } else if (interaction === 'tap-hammer') {
              // Part sinks step-by-step along approachOffset on each mallet strike
              const approachScale = 0.78 * (1 - prog);
              const floatPos = new THREE.Vector3(
                spec.assembledPos[0] + spec.approachOffset[0] * approachScale + shakeOffset,
                spec.assembledPos[1] + spec.approachOffset[1] * approachScale,
                spec.assembledPos[2] + spec.approachOffset[2] * approachScale,
              );
              obj.group.position.lerp(floatPos, 0.28);
              obj.group.rotation.set(...spec.assembledRot);

              if (spec.id === activeTask.primaryPartId) {
                woodenMallet.visible = true;
                const approachVec = new THREE.Vector3(...spec.approachOffset);
                if (approachVec.lengthSq() < 1e-6) approachVec.set(0, 1, 0);
                approachVec.normalize();

                // Mallet strike swing animation on every hit token
                let strikeGap = 0.055 + Math.sin(now * 0.0055) * 0.009;
                let swingAngle = 0.16;
                if (st.malletHitStart > 0) {
                  const dt = (now - st.malletHitStart) / 1000;
                  if (dt < 0.26) {
                    const hitPhase = dt < 0.08 ? dt / 0.08 : 1 - (dt - 0.08) / 0.18;
                    const curve = Math.sin(Math.min(1, Math.max(0, hitPhase)) * Math.PI * 0.5);
                    strikeGap = 0.055 * (1 - curve) + 0.012;
                    swingAngle = 0.16 * (1 - curve) - 0.14 * curve;
                  } else {
                    st.malletHitStart = 0;
                  }
                }

                const malletPos = obj.group.position
                  .clone()
                  .addScaledVector(approachVec, strikeGap + 0.036);
                woodenMallet.position.copy(malletPos);
                const q = new THREE.Quaternion().setFromUnitVectors(
                  new THREE.Vector3(0, 1, 0),
                  approachVec,
                );
                woodenMallet.quaternion.copy(q);
                woodenMallet.rotateZ(swingAngle);
              }
            } else if (interaction === 'slide-track') {
              // Smooth rail glide along exact approachOffset (no float bob)
              const approachScale = 1 - prog;
              const targetPos = new THREE.Vector3(
                spec.assembledPos[0] + spec.approachOffset[0] * approachScale + shakeOffset,
                spec.assembledPos[1] + spec.approachOffset[1] * approachScale,
                spec.assembledPos[2] + spec.approachOffset[2] * approachScale,
              );
              obj.group.position.lerp(targetPos, 0.34);
              obj.group.rotation.set(...spec.assembledRot);

              // Show subtle rail guide line
              const line = guideLineMap.get(spec.id);
              if (line) {
                line.visible = true;
                const posAttr = line.geometry.getAttribute('position') as THREE.BufferAttribute;
                posAttr.setXYZ(0, spec.assembledPos[0], spec.assembledPos[1], spec.assembledPos[2]);
                posAttr.setXYZ(1, obj.group.position.x, obj.group.position.y, obj.group.position.z);
                posAttr.needsUpdate = true;
                line.computeLineDistances();
              }
            } else if (interaction === 'cam-lock') {
              // IKEA cam-lock seated near bore and twisting 180° with IKEA-blue Phillips screwdriver
              const seatScale = 0.22 * (1 - prog);
              const floatPos = new THREE.Vector3(
                spec.assembledPos[0] + spec.approachOffset[0] * seatScale + shakeOffset,
                spec.assembledPos[1] + spec.approachOffset[1] * seatScale,
                spec.assembledPos[2] + spec.approachOffset[2] * seatScale,
              );
              obj.group.position.lerp(floatPos, 0.32);

              const turn = prog * Math.PI; // 0° -> 180° half-turn lock
              const sAxis = spec.screwAxis ?? 'y';
              obj.group.rotation.set(
                spec.assembledRot[0] + (sAxis === 'x' ? turn : 0),
                spec.assembledRot[1] + (sAxis === 'y' ? turn : 0),
                spec.assembledRot[2] + (sAxis === 'z' ? turn : 0),
              );

              if (spec.id === activeTask.primaryPartId) {
                screwdriver.visible = true;
                const approachVec = new THREE.Vector3(...spec.approachOffset);
                if (approachVec.lengthSq() < 1e-6) approachVec.set(0, 1, 0);
                approachVec.normalize();
                screwdriver.position
                  .copy(obj.group.position)
                  .addScaledVector(approachVec, 0.008 * (1 - prog));
                const q = new THREE.Quaternion().setFromUnitVectors(
                  new THREE.Vector3(0, 1, 0),
                  approachVec,
                );
                screwdriver.quaternion.copy(q);
                screwdriver.rotateY(turn + (prog === 0 ? Math.sin(now * 0.0045) * 0.16 : 0));
              }
            } else if (interaction === 'click-latch') {
              // Crisp spring-hover clip-on close to socket
              const hoverBob = Math.sin(now * 0.0046) * 0.006;
              const floatPos = new THREE.Vector3(
                spec.assembledPos[0] + spec.approachOffset[0] * 0.52 + shakeOffset,
                spec.assembledPos[1] + spec.approachOffset[1] * 0.52 + 0.016 + hoverBob,
                spec.assembledPos[2] + spec.approachOffset[2] * 0.52,
              );
              obj.group.position.lerp(floatPos, 0.24);
              obj.group.rotation.set(...spec.assembledRot);
            } else {
              // Classic wooden board 'snap' with optional 90° rotation alignment
              const hoverBob = Math.sin(now * 0.0032) * 0.007;
              const floatPos = new THREE.Vector3(
                spec.assembledPos[0] + spec.approachOffset[0] * 0.76 + shakeOffset,
                spec.assembledPos[1] + spec.approachOffset[1] * 0.76 + 0.038 + hoverBob,
                spec.assembledPos[2] + spec.approachOffset[2] * 0.76,
              );
              obj.group.position.lerp(floatPos, 0.2);

              const targetAngle = activeTask.needsAlignment ? (rotOffset * Math.PI) / 2 : 0;
              const curAngle = smoothRotMap.get(spec.id) ?? targetAngle;
              const nextAngle = curAngle + (targetAngle - curAngle) * 0.22;
              smoothRotMap.set(spec.id, nextAngle);

              const axis = spec.buildRotateAxis ?? 'y';
              obj.group.rotation.set(
                spec.assembledRot[0] + (axis === 'x' ? nextAngle : 0),
                spec.assembledRot[1] + (axis === 'y' ? nextAngle : 0),
                spec.assembledRot[2] + (axis === 'z' ? nextAngle : 0),
              );
            }

            stylePartObject(obj, {
              visualStyle: p.visualStyle,
              xray: false,
              selected: false,
              hovered: st.hoveredPartId === spec.id,
              activeStep: true,
            });
            return;
          }

          obj.group.visible = false;
        });
      }

      renderer.render(scene, camera);
    };

    rafId = requestAnimationFrame(animate);

    return () => {
      cancelAnimationFrame(rafId);
      resizeObserver.disconnect();
      controls.removeEventListener('start', onControlStart);
      renderer.domElement.removeEventListener('pointermove', onPointerMove);
      renderer.domElement.removeEventListener('pointerdown', onPointerDown);
      renderer.domElement.removeEventListener('pointerup', onPointerUp);
      controls.dispose();
      renderer.dispose();
      if (renderer.domElement.parentNode === container) {
        container.removeChild(renderer.domElement);
      }
    };
  }, [props.model.meta.id, props.variant]);

  return (
    <div
      ref={containerRef}
      className="viewport-canvas"
      aria-label={`${props.model.meta.series} 3D 交互展台`}
    />
  );
};
