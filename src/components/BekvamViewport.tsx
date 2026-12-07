import React, { useEffect, useRef } from 'react';
import * as THREE from 'three';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';
import {
  BUILD_TASKS,
  PART_MAP,
  PARTS,
  STEPS,
  type Vec3,
} from '../data/bekvamSpec';
import {
  type BuiltPartObject,
  type VisualStyle,
  buildBekvamParts,
  createAllenKeyObject,
  stylePartObject,
} from '../three/bekvamGeometry';

export type AppMode = 'inspect' | 'guide' | 'build';
export type GuideDirection = 'assemble' | 'disassemble';

export interface BekvamViewportProps {
  mode: AppMode;
  visualStyle: VisualStyle;
  xray: boolean;
  explode: number; // 0..1
  selectedPartId: string | null;
  onSelectPart: (partId: string | null) => void;
  onHoverPart: (partId: string | null) => void;

  // Guide mode props
  guideStepIndex: number; // 0..7 in current direction order
  guideDirection: GuideDirection;
  guideReplayToken: number;

  // Build mode props
  builtPartIds: string[];
  activeBuildTaskIndex: number | null;
  buildRotationOffset: number; // 0..3 quarter turns
  buildShowHints: boolean;
  buildTightenProgress: number; // 0..1 live hold-to-tighten progress for screws/bolts
  buildSnapFeedbackToken: number;
  buildErrorShakeToken: number;
  onClickGhostSlot: () => void;
  onClickActivePart: () => void;

  // Camera & test triggers
  resetCameraToken: number;
  wobbleTestToken: number;
}

function easeOutCubic(t: number): number {
  return 1 - Math.pow(1 - t, 3);
}

function easeOutBack(t: number): number {
  const c1 = 1.35;
  const c3 = c1 + 1;
  return 1 + c3 * Math.pow(t - 1, 3) + c1 * Math.pow(t - 1, 2);
}

const DEFAULT_CAM_POS: Vec3 = [0.96, 0.84, 1.18];
const DEFAULT_CAM_TARGET: Vec3 = [0, 0.21, 0];

function getResponsiveCamPos(base: Vec3, container: HTMLDivElement | null): Vec3 {
  if (!container) return base;
  const aspect = container.clientWidth / Math.max(1, container.clientHeight);
  // On portrait mobile screens, pull camera back slightly so the whole stool breathes cleanly
  if (aspect < 0.85) {
    const scale = Math.min(1.42, 0.96 / Math.max(0.5, aspect));
    return [base[0] * scale, base[1] * scale * 0.98, base[2] * scale];
  }
  return base;
}

export const BekvamViewport: React.FC<BekvamViewportProps> = (props) => {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const propsRef = useRef(props);
  propsRef.current = props;

  // Keep animation triggers in refs so Three loop reads them seamlessly
  const animStateRef = useRef({
    stepAnimStart: performance.now(),
    snapStart: 0,
    shakeStart: 0,
    wobbleStart: 0,
    hoveredPartId: null as string | null,
    camGoalPos: new THREE.Vector3(...DEFAULT_CAM_POS),
    camGoalTarget: new THREE.Vector3(...DEFAULT_CAM_TARGET),
    camLerpActive: false,
  });

  // React to guide step / replay changes -> trigger step anim + camera focus
  useEffect(() => {
    animStateRef.current.stepAnimStart = performance.now();
    if (props.mode === 'guide') {
      const actualStepIdx =
        props.guideDirection === 'assemble'
          ? props.guideStepIndex
          : STEPS.length - 1 - props.guideStepIndex;
      const step = STEPS[actualStepIdx];
      if (step) {
        const pos = getResponsiveCamPos(step.cameraPos, containerRef.current);
        animStateRef.current.camGoalPos.set(...pos);
        animStateRef.current.camGoalTarget.set(...step.cameraTarget);
        animStateRef.current.camLerpActive = true;
      }
    }
  }, [props.mode, props.guideStepIndex, props.guideDirection, props.guideReplayToken]);

  // React to build mode active task -> aim camera comfortably
  useEffect(() => {
    if (props.mode === 'build') {
      if (props.activeBuildTaskIndex === null) {
        const pos = getResponsiveCamPos(DEFAULT_CAM_POS, containerRef.current);
        animStateRef.current.camGoalPos.set(...pos);
        animStateRef.current.camGoalTarget.set(...DEFAULT_CAM_TARGET);
        animStateRef.current.camLerpActive = true;
        return;
      }
      const task = BUILD_TASKS[props.activeBuildTaskIndex];
      if (task) {
        const spec = PART_MAP[task.primaryPartId];
        const step = STEPS[spec.stepIndex];
        if (step) {
          const pos = getResponsiveCamPos(step.cameraPos, containerRef.current);
          animStateRef.current.camGoalPos.set(...pos);
          animStateRef.current.camGoalTarget.set(...step.cameraTarget);
          animStateRef.current.camLerpActive = true;
        }
      }
    }
  }, [props.mode, props.activeBuildTaskIndex]);

  useEffect(() => {
    if (props.buildSnapFeedbackToken > 0) {
      animStateRef.current.snapStart = performance.now();
    }
  }, [props.buildSnapFeedbackToken]);

  useEffect(() => {
    if (props.buildErrorShakeToken > 0) {
      animStateRef.current.shakeStart = performance.now();
    }
  }, [props.buildErrorShakeToken]);

  useEffect(() => {
    if (props.resetCameraToken > 0) {
      const pos = getResponsiveCamPos(DEFAULT_CAM_POS, containerRef.current);
      animStateRef.current.camGoalPos.set(...pos);
      animStateRef.current.camGoalTarget.set(...DEFAULT_CAM_TARGET);
      animStateRef.current.camLerpActive = true;
    }
  }, [props.resetCameraToken]);

  useEffect(() => {
    if (props.wobbleTestToken > 0) {
      animStateRef.current.wobbleStart = performance.now();
    }
  }, [props.wobbleTestToken]);

  useEffect(() => {
    const container = containerRef.current;
    if (!container) return;

    // 1. Scene & Renderer
    const scene = new THREE.Scene();
    scene.background = new THREE.Color('#F7F6F2');

    const camera = new THREE.PerspectiveCamera(
      36,
      container.clientWidth / container.clientHeight,
      0.05,
      20,
    );
    camera.position.set(...getResponsiveCamPos(DEFAULT_CAM_POS, container));

    const renderer = new THREE.WebGLRenderer({
      antialias: true,
      powerPreference: 'high-performance',
    });
    renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
    renderer.setSize(container.clientWidth, container.clientHeight);
    renderer.shadowMap.enabled = true;
    renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.04;
    container.appendChild(renderer.domElement);

    // 2. Orbit Controls (smooth, gentle damping, yields immediately on user drag)
    const controls = new OrbitControls(camera, renderer.domElement);
    controls.enableDamping = true;
    controls.dampingFactor = 0.065;
    controls.minDistance = 0.48;
    controls.maxDistance = 2.4;
    controls.maxPolarAngle = Math.PI * 0.56;
    controls.target.set(...DEFAULT_CAM_TARGET);
    controls.update();

    const onControlStart = () => {
      animStateRef.current.camLerpActive = false;
    };
    controls.addEventListener('start', onControlStart);

    // 3. Soft Scandinavian Studio Lighting (zero harsh glare)
    const hemiLight = new THREE.HemisphereLight(0xfffefb, 0xede9df, 1.28);
    scene.add(hemiLight);

    const keyLight = new THREE.DirectionalLight(0xfffcf6, 0.98);
    keyLight.position.set(1.6, 2.8, 1.9);
    keyLight.castShadow = true;
    keyLight.shadow.mapSize.set(2048, 2048);
    keyLight.shadow.camera.near = 0.5;
    keyLight.shadow.camera.far = 7;
    keyLight.shadow.camera.left = -0.85;
    keyLight.shadow.camera.right = 0.85;
    keyLight.shadow.camera.top = 0.85;
    keyLight.shadow.camera.bottom = -0.85;
    keyLight.shadow.bias = -0.0005;
    keyLight.shadow.radius = 4;
    scene.add(keyLight);

    const fillLight = new THREE.DirectionalLight(0xeaf2fb, 0.45);
    fillLight.position.set(-1.8, 1.4, -1.2);
    scene.add(fillLight);

    // 4. Subtle Studio Floor Shadow Catcher + Minimal Workbench Reference Disc
    const floorGeo = new THREE.PlaneGeometry(6, 6);
    const floorMat = new THREE.ShadowMaterial({ opacity: 0.09, color: 0x3b352c });
    const floor = new THREE.Mesh(floorGeo, floorMat);
    floor.rotation.x = -Math.PI / 2;
    floor.position.y = -0.0005;
    floor.receiveShadow = true;
    scene.add(floor);

    // Whisper-subtle architectural workbench crosshair & ring on floor
    const studioMarks = new THREE.Group();
    const ringGeo = new THREE.RingGeometry(0.36, 0.362, 72);
    ringGeo.rotateX(-Math.PI / 2);
    const markMat = new THREE.MeshBasicMaterial({
      color: 0xd6d2c7,
      transparent: true,
      opacity: 0.55,
      side: THREE.DoubleSide,
    });
    studioMarks.add(new THREE.Mesh(ringGeo, markMat));

    const crossMat = new THREE.LineBasicMaterial({
      color: 0xd6d2c7,
      transparent: true,
      opacity: 0.45,
    });
    const crossPoints = [
      new THREE.Vector3(-0.42, 0.0002, 0),
      new THREE.Vector3(0.42, 0.0002, 0),
      new THREE.Vector3(0, 0.0002, -0.42),
      new THREE.Vector3(0, 0.0002, 0.42),
    ];
    const crossGeo = new THREE.BufferGeometry().setFromPoints(crossPoints);
    studioMarks.add(new THREE.LineSegments(crossGeo, crossMat));
    scene.add(studioMarks);

    // 5. Build Stool Parts + Ghost Parts (for Build mode hints)
    const stoolRoot = new THREE.Group();
    scene.add(stoolRoot);

    const partsMap: Map<string, BuiltPartObject> = buildBekvamParts();
    const ghostMap: Map<string, BuiltPartObject> = buildBekvamParts();

    const interactiveMeshes: THREE.Mesh[] = [];
    const ghostMeshes: THREE.Mesh[] = [];

    partsMap.forEach((built) => {
      stoolRoot.add(built.group);
      built.meshes.forEach((m) => interactiveMeshes.push(m));
    });

    const ghostRoot = new THREE.Group();
    stoolRoot.add(ghostRoot);
    ghostMap.forEach((built) => {
      built.group.visible = false;
      ghostRoot.add(built.group);
      built.meshes.forEach((m) => {
        m.userData.isGhost = true;
        ghostMeshes.push(m);
      });
    });

    // 6. Exploded-View Subtle Dashed Guide Lines
    const guideLinesGroup = new THREE.Group();
    stoolRoot.add(guideLinesGroup);
    const guideLineMap = new Map<string, THREE.Line>();
    const guideLineMat = new THREE.LineDashedMaterial({
      color: 0xa7a196,
      dashSize: 0.012,
      gapSize: 0.009,
      transparent: true,
      opacity: 0.55,
    });

    PARTS.forEach((spec) => {
      const geo = new THREE.BufferGeometry().setFromPoints([
        new THREE.Vector3(...spec.assembledPos),
        new THREE.Vector3(...spec.assembledPos),
      ]);
      const line = new THREE.Line(geo, guideLineMat);
      line.visible = false;
      guideLinesGroup.add(line);
      guideLineMap.set(spec.id, line);
    });

    // 7. Animated Allen Key (#100092)
    const allenKey = createAllenKeyObject();
    allenKey.visible = false;
    stoolRoot.add(allenKey);

    // 8. Raycasting for Hover & Click Selection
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
      updatePointer(e);
      const { partId, isGhost } = pickPart();
      const prev = animStateRef.current.hoveredPartId;
      if (partId !== prev) {
        animStateRef.current.hoveredPartId = partId;
        propsRef.current.onHoverPart(partId);
      }
      renderer.domElement.style.cursor = isGhost
        ? 'pointer'
        : partId
          ? 'pointer'
          : 'grab';
    };

    const onPointerDown = (e: PointerEvent) => {
      pointerDownPos = { x: e.clientX, y: e.clientY };
    };

    const onPointerUp = (e: PointerEvent) => {
      const dist = Math.hypot(e.clientX - pointerDownPos.x, e.clientY - pointerDownPos.y);
      if (dist > 8) return; // Was an orbit drag, not a tap/click
      updatePointer(e);
      const { partId, isGhost } = pickPart();
      if (propsRef.current.mode === 'build') {
        if (isGhost) {
          propsRef.current.onClickGhostSlot();
          return;
        }
        const activeIdx = propsRef.current.activeBuildTaskIndex;
        const activeTask = activeIdx !== null ? BUILD_TASKS[activeIdx] : null;
        if (partId && activeTask && activeTask.partIds.includes(partId)) {
          propsRef.current.onClickActivePart();
          return;
        }
      }
      propsRef.current.onSelectPart(partId);
    };

    renderer.domElement.addEventListener('pointermove', onPointerMove);
    renderer.domElement.addEventListener('pointerdown', onPointerDown);
    renderer.domElement.addEventListener('pointerup', onPointerUp);

    // 9. Resize Observer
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

    // 10. Smooth Animation Loop
    let rafId = 0;
    const smoothRotMap = new Map<string, number>();

    const animate = (now: number) => {
      rafId = requestAnimationFrame(animate);
      const p = propsRef.current;
      const st = animStateRef.current;

      // Smooth camera transition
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
      controls.update();

      // Subtle wobble / load-test animation on the whole stool
      if (st.wobbleStart > 0) {
        const elapsed = (now - st.wobbleStart) / 1000;
        if (elapsed < 1.1) {
          const decay = Math.exp(-elapsed * 4.5);
          // Slight vertical press bounce + tiny micro sway
          const press = Math.sin(elapsed * 16) * 0.012 * decay;
          stoolRoot.scale.set(1 + press * 0.4, 1 - press, 1 + press * 0.4);
          stoolRoot.rotation.z = Math.sin(elapsed * 20) * 0.014 * decay;
        } else {
          stoolRoot.scale.set(1, 1, 1);
          stoolRoot.rotation.z = 0;
          st.wobbleStart = 0;
        }
      }

      // Reset transient helpers
      allenKey.visible = false;
      ghostMap.forEach((g) => {
        g.group.visible = false;
      });
      guideLineMap.forEach((l) => {
        l.visible = false;
      });

      // Compute per-part transforms & styling according to current mode
      if (p.mode === 'inspect') {
        const ex = p.explode;
        PARTS.forEach((spec) => {
          const obj = partsMap.get(spec.id)!;
          obj.group.visible = true;

          const tx = spec.assembledPos[0] + spec.explodeOffset[0] * ex;
          const ty = spec.assembledPos[1] + spec.explodeOffset[1] * ex;
          const tz = spec.assembledPos[2] + spec.explodeOffset[2] * ex;
          obj.group.position.lerp(new THREE.Vector3(tx, ty, tz), 0.16);
          obj.group.rotation.set(...spec.assembledRot);

          stylePartObject(obj, {
            visualStyle: p.visualStyle,
            xray: p.xray,
            selected: p.selectedPartId === spec.id,
            hovered: st.hoveredPartId === spec.id,
            activeStep: false,
          });

          // Show dashed explosion lines when exploded
          if (ex > 0.04) {
            const line = guideLineMap.get(spec.id)!;
            line.visible = true;
            const posAttr = line.geometry.getAttribute('position') as THREE.BufferAttribute;
            posAttr.setXYZ(0, spec.assembledPos[0], spec.assembledPos[1], spec.assembledPos[2]);
            posAttr.setXYZ(1, obj.group.position.x, obj.group.position.y, obj.group.position.z);
            posAttr.needsUpdate = true;
            line.computeLineDistances();
          }
        });
      } else if (p.mode === 'guide') {
        const isAssemble = p.guideDirection === 'assemble';
        const actualStepIdx = isAssemble
          ? p.guideStepIndex
          : STEPS.length - 1 - p.guideStepIndex;
        const currentStep = STEPS[actualStepIdx];

        const rawT = Math.min(1, (now - st.stepAnimStart) / 950);
        const eased = easeOutCubic(rawT);

        PARTS.forEach((spec) => {
          const obj = partsMap.get(spec.id)!;
          const isCurrent = spec.stepIndex === actualStepIdx;
          const isDone = isAssemble
            ? spec.stepIndex < actualStepIdx
            : spec.stepIndex < actualStepIdx; // parts belonging to earlier assembly steps stay mounted during disassembly!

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
            // Assemble: fly from offset -> 0. Disassemble: pull out 0 -> offset
            const factor = isAssemble ? 1 - eased : eased;
            px += spec.approachOffset[0] * factor;
            py += spec.approachOffset[1] * factor;
            pz += spec.approachOffset[2] * factor;

            // Spin screws/bolts along their tightening axis
            if (spec.screwAxis) {
              const spin = (isAssemble ? (1 - eased) : eased) * Math.PI * 4;
              if (spec.screwAxis === 'x') rx += spin;
              if (spec.screwAxis === 'y') ry += spin;
            }
          }

          obj.group.position.set(px, py, pz);
          obj.group.rotation.set(rx, ry, rz);

          stylePartObject(obj, {
            visualStyle: p.visualStyle,
            xray: p.xray,
            selected: p.selectedPartId === spec.id,
            hovered: st.hoveredPartId === spec.id,
            activeStep: isCurrent,
          });
        });

        // Animate Allen key on the first screw/bolt of current step
        if (currentStep?.usesAllenKey && rawT < 0.96) {
          const hwId = currentStep.partIds.find((id) => PART_MAP[id].screwAxis);
          if (hwId) {
            const hwObj = partsMap.get(hwId)!;
            const hwSpec = PART_MAP[hwId];
            allenKey.visible = true;
            allenKey.position.copy(hwObj.group.position);
            allenKey.rotation.set(...hwSpec.assembledRot);
            const turnAngle = (isAssemble ? eased : 1 - eased) * Math.PI * 3.5;
            allenKey.rotateY(turnAngle);
          }
        }
      } else if (p.mode === 'build') {
        const builtSet = new Set(p.builtPartIds);
        const activeTask =
          p.activeBuildTaskIndex !== null ? BUILD_TASKS[p.activeBuildTaskIndex] : null;
        const activeIds = new Set(activeTask ? activeTask.partIds : []);

        // Compute shake offset if user tried placing while misaligned
        let shakeOffset = 0;
        if (st.shakeStart > 0) {
          const dt = (now - st.shakeStart) / 1000;
          if (dt < 0.36) {
            shakeOffset = Math.sin(dt * 42) * 0.014 * (1 - dt / 0.36);
          } else {
            st.shakeStart = 0;
          }
        }

        // Compute recent snap pulse
        const snapDt = st.snapStart > 0 ? (now - st.snapStart) / 1000 : 10;

        PARTS.forEach((spec) => {
          const obj = partsMap.get(spec.id)!;

          if (builtSet.has(spec.id)) {
            obj.group.visible = true;
            obj.group.position.lerp(new THREE.Vector3(...spec.assembledPos), 0.24);
            obj.group.rotation.set(...spec.assembledRot);

            stylePartObject(obj, {
              visualStyle: p.visualStyle,
              xray: p.xray,
              selected: p.selectedPartId === spec.id,
              hovered: st.hoveredPartId === spec.id,
              activeStep: snapDt < 0.38 && spec.stepIndex === (activeTask ? PART_MAP[activeTask.primaryPartId].stepIndex - 1 : -1),
            });
            return;
          }

          if (activeIds.has(spec.id) && activeTask) {
            // Show ghost hint at exact target slot
            if (p.buildShowHints) {
              const ghost = ghostMap.get(spec.id)!;
              ghost.group.visible = true;
              ghost.group.position.set(...spec.assembledPos);
              ghost.group.rotation.set(...spec.assembledRot);
              const isAligned = !activeTask.needsAlignment || p.buildRotationOffset % 4 === 0;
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

            // Show floating staged part ready to align & place (or actively screwing in!)
            obj.group.visible = true;
            const tighten = spec.screwAxis ? p.buildTightenProgress : 0;
            const hoverBob = tighten > 0 ? 0 : Math.sin(now * 0.0032) * 0.007;
            const approachScale = spec.screwAxis ? 0.85 * (1 - tighten) : 0.76;
            const floatLift = spec.screwAxis ? 0 : 0.038;

            const floatPos = new THREE.Vector3(
              spec.assembledPos[0] + spec.approachOffset[0] * approachScale + shakeOffset,
              spec.assembledPos[1] + spec.approachOffset[1] * approachScale + floatLift + hoverBob,
              spec.assembledPos[2] + spec.approachOffset[2] * approachScale,
            );
            obj.group.position.lerp(floatPos, spec.screwAxis && tighten > 0 ? 0.35 : 0.2);

            // Smooth quarter-turn alignment rotation (or live screw spin during hold-to-tighten)
            if (spec.screwAxis) {
              const spin = tighten * Math.PI * 5;
              obj.group.rotation.set(
                spec.assembledRot[0] + (spec.screwAxis === 'x' ? spin : 0),
                spec.assembledRot[1] + (spec.screwAxis === 'y' ? spin : 0),
                spec.assembledRot[2],
              );

              // Show live turning Allen key on the primary screw/bolt while tightening
              if (spec.id === activeTask.primaryPartId) {
                allenKey.visible = true;
                allenKey.position.copy(obj.group.position);
                allenKey.rotation.set(...spec.assembledRot);
                allenKey.rotateY(spin + Math.sin(now * 0.004) * (tighten > 0 ? 0 : 0.14));
              }
            } else {
              const targetAngle = activeTask.needsAlignment
                ? (p.buildRotationOffset * Math.PI) / 2
                : 0;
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
              xray: p.xray,
              selected: false,
              hovered: st.hoveredPartId === spec.id,
              activeStep: true,
            });
            return;
          }

          obj.group.visible = false;
        });

        // Brief snap settle boost
        if (snapDt < 0.28) {
          const bounce = easeOutBack(snapDt / 0.28);
          void bounce;
        }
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
  }, []);

  return (
    <div
      ref={containerRef}
      className="viewport-canvas"
      aria-label="BEKVÄM 贝卡姆 3D 交互工作台"
    />
  );
};
