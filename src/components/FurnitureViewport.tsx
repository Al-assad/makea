import React, { useEffect, useRef } from 'react';
import * as THREE from 'three';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';
import type {
  AppMode,
  BuildCameraCommand,
  BuildCameraZoomMode,
  BuildInteractionKind,
  BuildTask,
  BuiltPartObject,
  FurnitureModelDefinition,
  GuideDirection,
  PartPose,
  PartSpec,
  ProjectedPoint,
  ProjectedStageOverlay,
  StageCallout,
  StepSpec,
  Vec3,
  VisualStyle,
} from '../types/furniture';
import {
  createAllenKeyObject,
  createScrewdriverObject,
  createWoodenMalletObject,
  stylePartObject,
} from '../three/materials';
import { useLocale } from '../i18n';

export type { AppMode, GuideDirection } from '../types/furniture';

export interface FurnitureViewportProps {
  model: FurnitureModelDefinition;
  /** 'workbench' = full interactive studio; 'showcase' = Home hero turntable with explode/x-ray */
  variant?: 'workbench' | 'showcase';
  mode?: AppMode;
  visualStyle: VisualStyle;
  xray?: boolean;
  explode?: number; // 0..1
  autoBreathExplode?: boolean;
  selectedPartId?: string | null;
  highlightedPartIds?: string[];
  onSelectPart?: (partId: string | null) => void;
  onHoverPart?: (partId: string | null) => void;

  // Guide mode props
  guideStepIndex?: number;
  guideDirection?: GuideDirection;
  guideReplayToken?: number;
  guidePaused?: boolean;
  guideSlowMotion?: boolean;

  // Build mode props
  builtPartIds?: string[];
  activeBuildTaskIndex?: number | null;
  buildCameraZoomMode?: BuildCameraZoomMode;
  buildCameraCommand?: BuildCameraCommand | null;
  enableLiveBuildLoupe?: boolean;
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
  onCameraMoved?: (moved: boolean) => void;
  wobbleTestToken?: number;
  overlayCallbackRef?: React.MutableRefObject<((overlay: ProjectedStageOverlay) => void) | null>;
}

function isMacroInteraction(interaction: BuildInteractionKind | undefined) {
  return interaction === 'cam-lock' || interaction === 'screw'
    || interaction === 'tap-hammer' || interaction === 'click-latch';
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

const zero: Vec3 = [0, 0, 0];
const worldUp = new THREE.Vector3(0, 1, 0);
const flattenDepthAxis = new THREE.Vector3(1, 0, 0);
const flattenWidthAxis = new THREE.Vector3(0, 0, 1);
const noCallouts: StageCallout[] = [];

function getGuideIndex(props: FurnitureViewportProps) {
  const index = props.guideStepIndex ?? 0;
  return props.guideDirection === 'disassemble' ? props.model.steps.length - 1 - index : index;
}

function layOutParts(model: FurnitureModelDefinition, objects: Map<string, BuiltPartObject>) {
  const poses = new Map<string, PartPose>();
  const workArea = new THREE.Box3();
  const pieceBounds = new THREE.Box3();
  const tiles: { part: PartSpec; rot: Vec3; bounds: THREE.Box3 }[] = [];
  const gap = Math.max(0.035, model.meta.floorRingRadius * 0.10);
  for (const part of model.parts) {
    const item = objects.get(part.id);
    if (!item || (!part.unpackPos && part.category === 'hardware')) continue;
    const { group } = item;
    const previousPosition = group.position.clone();
    const previousRotation = group.quaternion.clone();
    const parent = group.parent;
    // Measure in stage-local space even when the outgoing guide step tilted the stage.
    group.removeFromParent();
    group.position.set(...zero);
    group.rotation.set(...(part.unpackRot ?? (part.unpackPos ? zero : part.assembledRot)));
    pieceBounds.setFromObject(group);
    let rot = part.unpackRot ?? (part.unpackPos ? zero : part.assembledRot);
    if (!part.unpackPos && !part.unpackRot) {
      const { min, max } = pieceBounds;
      const width = max.x - min.x;
      const height = max.y - min.y;
      const depth = max.z - min.z;
      if (height > Math.min(width, depth)) {
        group.rotateOnWorldAxis(width < depth ? flattenWidthAxis : flattenDepthAxis, Math.PI / 2);
        rot = [group.rotation.x, group.rotation.y, group.rotation.z];
        pieceBounds.setFromObject(group);
      }
    }
    group.position.copy(previousPosition);
    group.quaternion.copy(previousRotation);
    parent?.add(group);

    if (pieceBounds.isEmpty()) continue;
    if (part.unpackPos) {
      poses.set(part.id, { pos: part.unpackPos, rot });
      workArea.union(pieceBounds.translate(new THREE.Vector3(...part.unpackPos)));
    } else {
      tiles.push({ part, rot, bounds: pieceBounds.clone() });
    }
  }

  const columns = Math.max(1, Math.ceil(Math.sqrt(tiles.length)));
  const columnWidths = Array.from({ length: columns }, () => 0);
  const rowDepths = Array.from({ length: Math.ceil(tiles.length / columns) }, () => 0);
  tiles.forEach(({ bounds }, i) => {
    columnWidths[i % columns] = Math.max(columnWidths[i % columns], bounds.max.x - bounds.min.x);
    const row = Math.floor(i / columns);
    rowDepths[row] = Math.max(rowDepths[row], bounds.max.z - bounds.min.z);
  });
  const offsets = (sizes: number[]) => {
    let run = 0;
    return sizes.map((size) => {
      const offset = run + size / 2;
      run += size + gap;
      return offset;
    });
  };
  const xs = offsets(columnWidths);
  const zs = offsets(rowDepths);
  const width = columnWidths.reduce((sum, size) => sum + size, 0) + (columns - 1) * gap;
  const depth = rowDepths.reduce((sum, size) => sum + size, 0) + Math.max(0, rowDepths.length - 1) * gap;
  const gridX = workArea.isEmpty() ? -width / 2 : workArea.max.x + gap;
  tiles.forEach(({ part, rot, bounds }, i) => {
    const pos: Vec3 = [
      gridX + xs[i % columns] - (bounds.max.x + bounds.min.x) / 2,
      -bounds.min.y,
      zs[Math.floor(i / columns)] - depth / 2 - (bounds.max.z + bounds.min.z) / 2,
    ];
    poses.set(part.id, { pos, rot });
    workArea.union(bounds.translate(new THREE.Vector3(...pos)));
  });

  if (workArea.isEmpty()) {
    const radius = model.meta.floorRingRadius;
    workArea.set(new THREE.Vector3(-radius, 0, -radius), new THREE.Vector3(radius, 0, radius));
  }
  return { poses, workArea };
}

export const FurnitureViewport: React.FC<FurnitureViewportProps> = (props) => {
  const { t } = useLocale();
  const containerRef = useRef<HTMLDivElement | null>(null);
  const loupeCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const propsRef = useRef(props);
  propsRef.current = props;

  const isShowcase = props.variant === 'showcase';
  const defaultCamPos = isShowcase ? props.model.meta.heroCameraPos : props.model.meta.defaultCameraPos;
  const defaultCamTarget = isShowcase ? props.model.meta.heroCameraTarget : props.model.meta.defaultCameraTarget;

  const guideAnimElapsedRef = useRef(0);
  const lastCameraMovedRef = useRef<boolean | undefined>(undefined);
  const animStateRef = useRef({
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
    if (animStateRef.current.hoveredPartId !== null) {
      animStateRef.current.hoveredPartId = null;
      propsRef.current.onHoverPart?.(null);
    }
    animStateRef.current.camLerpActive = false;

    // Keep WebGL canvas transparent so the CSS sunlit studio cyclorama (solid/xray)
    // and crisp white drawing sheet (sketch) render seamlessly behind the 3D model.
    const scene = new THREE.Scene();
    scene.background = null;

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
      alpha: true,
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

    const notifyCameraMoved = (moved: boolean) => {
      const onCameraMoved = propsRef.current.onCameraMoved;
      if (!onCameraMoved || lastCameraMovedRef.current === moved) return;
      lastCameraMovedRef.current = moved;
      onCameraMoved(moved);
    };
    const dragStartCamPos = new THREE.Vector3();
    const dragStartTarget = new THREE.Vector3();
    let userOrbiting = false;
    const onControlStart = () => {
      animStateRef.current.camLerpActive = false;
      userOrbiting = true;
      dragStartCamPos.copy(camera.position);
      dragStartTarget.copy(controls.target);
    };
    const onControlChange = () => {
      if (!userOrbiting) return;
      if (
        camera.position.distanceToSquared(dragStartCamPos) > 1.6e-5 ||
        controls.target.distanceToSquared(dragStartTarget) > 1.6e-5
      ) {
        animStateRef.current.userInteractedShowcase = true;
        notifyCameraMoved(true);
      }
    };
    const onControlEnd = () => {
      userOrbiting = false;
    };
    controls.addEventListener('start', onControlStart);
    controls.addEventListener('change', onControlChange);
    controls.addEventListener('end', onControlEnd);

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
      color: 0xefeae0,
      roughness: 0.92,
      metalness: 0.02,
    });
    const rimMat = new THREE.MeshStandardMaterial({
      color: 0xe7e0d3,
      roughness: 0.88,
      metalness: 0.02,
    });

    const pedestalGeo = new THREE.CylinderGeometry(r * 1.05, r * 1.1, 0.018, 48);
    const pedestal = new THREE.Mesh(pedestalGeo, [rimMat, discMat, rimMat]);
    pedestal.position.y = -0.0095;
    pedestal.receiveShadow = true;
    pedestal.castShadow = true;
    studioMarks.add(pedestal);

    const grooveGeo = new THREE.RingGeometry(r * 0.934, r * 0.943, 72);
    grooveGeo.rotateX(-Math.PI / 2);
    const grooveMat = new THREE.MeshBasicMaterial({
      color: 0xbab0a2,
      transparent: true,
      opacity: 0.25,
      side: THREE.DoubleSide,
    });
    const grooveMesh = new THREE.Mesh(grooveGeo, grooveMat);
    grooveMesh.position.y = 0.0002;
    studioMarks.add(grooveMesh);

    scene.add(studioMarks);

    const prepOutline = new THREE.LineLoop(new THREE.BufferGeometry(), new THREE.LineDashedMaterial({
      color: 0xb3afa5, transparent: true, opacity: 0.24, dashSize: 0.045, gapSize: 0.03,
    }));
    prepOutline.visible = false;
    scene.add(prepOutline);

    const spawnDropStart = showcaseMode ? performance.now() : 0;

    // Build Furniture Parts + Ghost Parts
    const furnitureRoot = new THREE.Group();
    scene.add(furnitureRoot);
    const assemblyPivot = new THREE.Group();
    assemblyPivot.name = 'assemblyPivot';
    furnitureRoot.add(assemblyPivot);

    const partsMap: Map<string, BuiltPartObject> = currentModel.buildParts();
    const ghostMap: Map<string, BuiltPartObject> = showcaseMode
      ? new Map()
      : currentModel.buildParts();

    const ownerGroups = new WeakMap<THREE.Mesh, THREE.Group>();
    const interactiveMeshes: THREE.Mesh[] = [];
    const ghostMeshes: THREE.Mesh[] = [];

    partsMap.forEach((built) => {
      assemblyPivot.add(built.group);
      built.meshes.forEach((m) => { ownerGroups.set(m, built.group); interactiveMeshes.push(m); });
    });

    const ghostRoot = new THREE.Group();
    assemblyPivot.add(ghostRoot);
    ghostMap.forEach((built) => {
      built.group.visible = false;
      ghostRoot.add(built.group);
      built.meshes.forEach((m) => {
        ownerGroups.set(m, built.group);
        m.userData.isGhost = true;
        ghostMeshes.push(m);
      });
    });

    // Exploded-View Subtle Dashed Guide Lines
    const guideLinesGroup = new THREE.Group();
    assemblyPivot.add(guideLinesGroup);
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
      geo.setAttribute('lineDistance', new THREE.Float32BufferAttribute([0, 0], 1));
      const line = new THREE.Line(geo, guideLineMat);
      line.frustumCulled = false;
      line.visible = false;
      guideLinesGroup.add(line);
      guideLineMap.set(spec.id, line);
    });

    // Animated Low-Poly Workshop Tools (Allen Key, Wooden Mallet, IKEA-Blue Screwdriver)
    const allenKey = createAllenKeyObject();
    allenKey.visible = false;
    assemblyPivot.add(allenKey);

    const woodenMallet = createWoodenMalletObject();
    woodenMallet.visible = false;
    assemblyPivot.add(woodenMallet);

    const screwdriver = createScrewdriverObject();
    screwdriver.visible = false;
    assemblyPivot.add(screwdriver);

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
        const visibleGhosts = ghostMeshes.filter((m) => ownerGroups.get(m)?.visible);
        const ghostHits = raycaster.intersectObjects(visibleGhosts, false);
        if (ghostHits.length > 0) {
          return { partId: ghostHits[0].object.userData.partId ?? null, isGhost: true };
        }
      }

      const visibleMeshes = interactiveMeshes.filter((m) => ownerGroups.get(m)?.visible);
      const hits = raycaster.intersectObjects(visibleMeshes, false);
      if (hits.length > 0) {
        return { partId: hits[0].object.userData.partId ?? null, isGhost: false };
      }
      return { partId: null, isGhost: false };
    };

    const onPointerMove = (e: PointerEvent) => {
      if (showcaseMode && !propsRef.current.onHoverPart) {
        onPointerLeave();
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

    const onPointerLeave = () => {
      if (animStateRef.current.hoveredPartId === null) return;
      animStateRef.current.hoveredPartId = null;
      propsRef.current.onHoverPart?.(null);
    };
    renderer.domElement.addEventListener('pointerleave', onPointerLeave);
    renderer.domElement.addEventListener('pointermove', onPointerMove);
    renderer.domElement.addEventListener('pointerdown', onPointerDown);
    renderer.domElement.addEventListener('pointerup', onPointerUp);

    let canvasWidth = container.clientWidth;
    let canvasHeight = container.clientHeight;
    const resizeObserver = new ResizeObserver(() => {
      if (!container) return;
      const w = container.clientWidth;
      const h = container.clientHeight;
      if (w === 0 || h === 0) return;
      canvasWidth = w;
      canvasHeight = h;
      camera.aspect = w / h;
      camera.updateProjectionMatrix();
      renderer.setSize(w, h);
    });
    resizeObserver.observe(container);

    let rafId = 0;
    const smoothRotMap = new Map<string, number>();
    const position = new THREE.Vector3();
    const approachVec = new THREE.Vector3();
    const targetQuaternion = new THREE.Quaternion();
    const toolQuaternion = new THREE.Quaternion();
    const stageEuler = new THREE.Euler();
    const worldPosition = new THREE.Vector3();
    const cameraPosition = new THREE.Vector3();
    const taskBox = new THREE.Box3();
    const meshBox = new THREE.Box3();
    const sphere = new THREE.Sphere();
    const primaryWorldPos = new THREE.Vector3();
    const viewDir = new THREE.Vector3();
    const baseRotation = new THREE.Quaternion();
    const stageMatrix = new THREE.Matrix4();
    const partMatrix = new THREE.Matrix4();
    const inversePart = new THREE.Matrix4();
    const meshMatrix = new THREE.Matrix4();
    const unitScale = new THREE.Vector3(1, 1, 1);
    const loupeCamera = new THREE.PerspectiveCamera(28, 1, 0.02, 12);
    const liveAnchor = new THREE.Vector3();
    const loupeCanvas = loupeCanvasRef.current;
    let loupeContext: CanvasRenderingContext2D | null | undefined;
    const overlay: ProjectedStageOverlay = { loupeAnchor: null, callouts: [] };
    const loupePoint: ProjectedPoint = { x: 0, y: 0, visible: false };
    let lastCallouts: StageCallout[] | undefined;
    let unpackLayout: ReturnType<typeof layOutParts> | undefined;
    let lastFrameTime: number | undefined;
    let lastMode: AppMode | undefined;
    let lastStyle: VisualStyle | undefined;
    let lastFlatStage: boolean | undefined;
    let lastGuideIndex: number | undefined;
    let lastDirection: GuideDirection | undefined;
    let lastTaskIndex: number | null | undefined;
    let lastBuildZoom: BuildCameraZoomMode | undefined;
    let lastCameraCommand: number | undefined;
    let lastReplay: number | undefined;
    let lastCameraReset: number | undefined;
    let lastHighlighted: string[] | undefined;
    let highlightedIds = new Set<string>();
    let lastBuilt: string[] | undefined;
    let builtSet = new Set<string>();
    const warmSky = new THREE.Color(0xfffdf7);
    const warmBounce = new THREE.Color(0xe8dec9);
    const warmKey = new THREE.Color(0xfff9ee);
    const paperSky = new THREE.Color(0xffffff);
    const paperBounce = new THREE.Color(0xfff7ec);

    function aimPart(group: THREE.Group, rot: Vec3, spinAxis: PartSpec['screwAxis'], angle: number) {
      group.rotation.set(...rot);
      if (angle === 0 || !spinAxis) return;
      approachVec.set(spinAxis === 'x' ? 1 : 0, spinAxis === 'y' ? 1 : 0, spinAxis === 'z' ? 1 : 0);
      group.rotateOnWorldAxis(approachVec, angle);
    }

    function updateGuideLine(id: string, start: Vec3, end: THREE.Vector3) {
      const line = guideLineMap.get(id);
      if (!line) return;
      line.visible = true;
      const pos = line.geometry.getAttribute('position');
      pos.setXYZ(0, ...start);
      pos.setXYZ(1, end.x, end.y, end.z);
      pos.needsUpdate = true;
      const distances = line.geometry.getAttribute('lineDistance');
      distances.setX(1, Math.hypot(end.x - start[0], end.y - start[1], end.z - start[2]));
      distances.needsUpdate = true;
    }

    function updateStageStyle(style: VisualStyle, mode: AppMode, isFlatStage: boolean) {
      const manual = style === 'line-manual';
      studioMarks.visible = !manual && !isFlatStage;
      floor.position.y = studioMarks.visible ? -0.019 : -0.0015;
      floorMat.opacity = manual ? 0.055 : 0.10;
      floorMat.color.setHex(manual ? 0x625d54 : 0x3b3123);
      prepOutline.visible = !showcaseMode && manual && mode === 'unpack';
      hemiLight.color.copy(manual ? paperSky : warmSky);
      hemiLight.groundColor.copy(manual ? paperBounce : warmBounce);
      hemiLight.intensity = manual ? 2.15 : 1.32;
      keyLight.color.copy(manual ? paperSky : warmKey);
      keyLight.intensity = manual ? 0.62 : 1.04;
      fillLight.intensity = manual ? 0.35 : 0.5;
      renderer.toneMapping = manual ? THREE.NoToneMapping : THREE.ACESFilmicToneMapping;
    }

    function getUnpackLayout() {
      if (unpackLayout) return unpackLayout;
      unpackLayout = layOutParts(currentModel, partsMap);
      const { min, max } = unpackLayout.workArea;
      const margin = Math.max(0.09, currentModel.meta.floorRingRadius * 0.12);
      prepOutline.geometry.setFromPoints([
        new THREE.Vector3(min.x - margin, -0.0008, min.z - margin),
        new THREE.Vector3(max.x + margin, -0.0008, min.z - margin),
        new THREE.Vector3(max.x + margin, -0.0008, max.z + margin),
        new THREE.Vector3(min.x - margin, -0.0008, max.z + margin),
        new THREE.Vector3(min.x - margin, -0.0008, min.z - margin),
      ]);
      prepOutline.computeLineDistances();
      return unpackLayout;
    }

    function focusCamera(base: Vec3, aim: Vec3) {
      const target = getShowcaseAdjustedTarget(base, aim, showcaseMode);
      const state = animStateRef.current;
      state.camGoalPos.set(...getResponsiveCamPos(base, container, target, showcaseMode));
      state.camGoalTarget.set(...target);
      controls.maxDistance = Math.max(6.5, state.camGoalPos.distanceTo(state.camGoalTarget) * 1.2);
      state.camLerpActive = true;
    }

    function focusBuildCamera(
      task: BuildTask | undefined, stage: StepSpec | undefined, cameraStep: StepSpec | undefined,
      zoom: BuildCameraZoomMode, macro: boolean,
    ) {
      const base = cameraStep?.cameraPos ?? initCamPos;
      const aim = cameraStep?.cameraTarget ?? initCamTarget;
      if (!task || zoom === 'overview') {
        focusCamera(base, aim);
        return;
      }

      furnitureRoot.updateWorldMatrix(true, false);
      baseRotation.setFromEuler(stageEuler.set(...(stage?.stagePose?.rot ?? zero)));
      stageMatrix.compose(position.set(...(stage?.stagePose?.pos ?? zero)), baseRotation, unitScale)
        .premultiply(furnitureRoot.matrixWorld);
      taskBox.makeEmpty();
      let hasPrimary = false;
      for (const id of task.partIds) {
        const spec = partMap[id];
        const obj = partsMap.get(id);
        if (!spec || !obj) continue;
        const override = stage?.partOverrides?.[id];
        baseRotation.setFromEuler(stageEuler.set(...(override?.rot ?? spec.assembledRot)));
        partMatrix.compose(position.set(...(override?.pos ?? spec.assembledPos)), baseRotation, obj.group.scale)
          .premultiply(stageMatrix);
        if (id === task.primaryPartId) {
          primaryWorldPos.setFromMatrixPosition(partMatrix);
          hasPrimary = true;
        }
        obj.group.updateWorldMatrix(true, true);
        inversePart.copy(obj.group.matrixWorld).invert();
        for (const mesh of obj.meshes) {
          const geometry = mesh.geometry;
          if (!geometry.boundingBox) geometry.computeBoundingBox();
          if (!geometry.boundingBox) continue;
          meshMatrix.multiplyMatrices(inversePart, mesh.matrixWorld).premultiply(partMatrix);
          taskBox.union(meshBox.copy(geometry.boundingBox).applyMatrix4(meshMatrix));
        }
      }
      if (taskBox.isEmpty()) {
        focusCamera(base, aim);
        return;
      }

      taskBox.getBoundingSphere(sphere);
      viewDir.set(...base).sub(position.set(...aim));
      const stepDistance = viewDir.length();
      if (stepDistance > 0) viewDir.divideScalar(stepDistance);
      else viewDir.set(0, 0, 1);
      const state = animStateRef.current;
      let distance: number;
      if (zoom === 'macro' || macro) {
        state.camGoalTarget.copy(hasPrimary ? primaryWorldPos : sphere.center).lerp(sphere.center, 0.25);
        viewDir.y = Math.max(viewDir.y, 0.15);
        viewDir.normalize();
        distance = THREE.MathUtils.clamp(sphere.radius * 2.5 + 0.34, 0.48, 1.18);
      } else {
        state.camGoalTarget.copy(sphere.center).lerp(position, 0.35);
        distance = Math.max(0.95, Math.min(stepDistance * 0.92, sphere.radius * 3.1 + 0.45));
      }
      state.camGoalPos.copy(state.camGoalTarget).addScaledVector(viewDir, distance);
      state.camGoalPos.y = Math.max(0.08, state.camGoalPos.y);
      controls.maxDistance = Math.max(6.5, distance * 1.2);
      state.camLerpActive = true;
    }

    function moveBuildCamera(kind: BuildCameraCommand['kind']) {
      const state = animStateRef.current;
      if (state.camLerpActive) viewDir.copy(state.camGoalPos).sub(state.camGoalTarget);
      else {
        state.camGoalTarget.copy(controls.target);
        viewDir.copy(camera.position).sub(controls.target);
      }
      if (kind === 'orbit-left' || kind === 'orbit-right') {
        viewDir.applyAxisAngle(worldUp, THREE.MathUtils.degToRad(kind === 'orbit-left' ? 20 : -20));
      } else {
        viewDir.multiplyScalar(kind === 'zoom-in' ? 0.82 : 1.22)
          .clampLength(controls.minDistance, controls.maxDistance);
      }
      state.camGoalPos.copy(state.camGoalTarget).add(viewDir);
      state.camGoalPos.y = Math.max(0.08, state.camGoalPos.y);
      state.camLerpActive = true;
      notifyCameraMoved(true);
    }

    function renderLiveLoupe(primary: THREE.Group | undefined, manual: boolean) {
      if (!loupeCanvas || !primary?.visible || !canvasWidth || !canvasHeight) {
        if (loupeCanvas && loupeCanvas.style.display !== 'none') loupeCanvas.style.display = 'none';
        return false;
      }
      if (loupeCanvas.style.display === 'none') loupeCanvas.style.display = '';
      const cssSize = Math.min(loupeCanvas.clientWidth, loupeCanvas.clientHeight, canvasWidth, canvasHeight);
      if (cssSize < 1) return false;
      if (loupeContext === undefined) loupeContext = loupeCanvas.getContext('2d');
      if (!loupeContext) return false;
      const pxSize = Math.round(cssSize * renderer.getPixelRatio());
      if (loupeCanvas.width !== pxSize || loupeCanvas.height !== pxSize) {
        loupeCanvas.width = pxSize;
        loupeCanvas.height = pxSize;
      }

      primary.getWorldPosition(liveAnchor);
      viewDir.copy(camera.position).sub(controls.target).normalize();
      viewDir.y = Math.max(0.13, viewDir.y);
      viewDir.normalize();
      loupeCamera.position.copy(liveAnchor).addScaledVector(viewDir, 0.25);
      loupeCamera.position.y = Math.max(0.08, loupeCamera.position.y);
      loupeCamera.lookAt(liveAnchor);

      const updateShadows = renderer.shadowMap.autoUpdate;
      renderer.shadowMap.autoUpdate = false;
      renderer.setScissorTest(true);
      renderer.setScissor(0, 0, cssSize, cssSize);
      renderer.setViewport(0, 0, cssSize, cssSize);
      renderer.setClearColor(manual ? 0xffffff : 0xfaf8f3, 1);
      try {
        renderer.render(scene, loupeCamera);
        loupeContext.drawImage(renderer.domElement, 0, renderer.domElement.height - pxSize, pxSize, pxSize, 0, 0, pxSize, pxSize);
      } finally {
        renderer.shadowMap.autoUpdate = updateShadows;
        renderer.setScissorTest(false);
        renderer.setViewport(0, 0, canvasWidth, canvasHeight);
        renderer.setClearColor(0x000000, 0);
        renderer.clear();
      }
      return true;
    }

    function focusUnpackCamera() {
      const { workArea } = getUnpackLayout();
      const authored = currentModel.prepGuide;
      if (authored) {
        focusCamera(authored.unpackCameraPos, authored.unpackCameraTarget);
        return;
      }

      const target = workArea.getCenter(position);
      const targetX = target.x;
      const targetY = target.y;
      const targetZ = target.z;
      const { min, max } = workArea;
      const direction = new THREE.Vector3(0.12, 0.92, 0.39).normalize();
      const right = new THREE.Vector3().crossVectors(worldUp, direction).normalize();
      const up = new THREE.Vector3().crossVectors(direction, right);
      const halfFov = Math.tan(THREE.MathUtils.degToRad(camera.fov / 2)) * 0.85;
      let distance = 0.65;
      for (const x of [min.x, max.x]) for (const y of [min.y, max.y]) for (const z of [min.z, max.z]) {
        cameraPosition.set(x - targetX, y - targetY, z - targetZ);
        const extent = Math.max(Math.abs(cameraPosition.dot(up)), Math.abs(cameraPosition.dot(right)) / camera.aspect);
        distance = Math.max(distance, cameraPosition.dot(direction) + extent / halfFov);
      }
      const state = animStateRef.current;
      state.camGoalTarget.set(targetX, targetY, targetZ);
      state.camGoalPos.copy(direction).multiplyScalar(distance).add(state.camGoalTarget);
      controls.maxDistance = Math.max(6.5, distance * 1.25);
      state.camLerpActive = true;
    }

    function projectPoint(point: ProjectedPoint, anchor: Vec3, unpack: boolean) {
      worldPosition.set(...anchor);
      if (!unpack) worldPosition.applyMatrix4(assemblyPivot.matrixWorld);
      projectWorldPoint(point, worldPosition);
    }

    function projectWorldPoint(point: ProjectedPoint, anchor: THREE.Vector3) {
      worldPosition.copy(anchor).project(camera);
      point.x = (worldPosition.x + 1) * canvasWidth / 2;
      point.y = (1 - worldPosition.y) * canvasHeight / 2;
      point.visible = worldPosition.z > -1 && worldPosition.z < 1
        && Math.abs(worldPosition.x) <= 1 && Math.abs(worldPosition.y) <= 1;
    }

    const animate = (now: number) => {
      rafId = requestAnimationFrame(animate);
      const p = propsRef.current;
      const st = animStateRef.current;
      const mode: AppMode = showcaseMode ? 'inspect' : (p.mode ?? 'inspect');
      const xray = p.xray ?? false;
      const guideIndex = getGuideIndex(p);
      const taskIndex = p.activeBuildTaskIndex ?? null;
      const activeTask = mode === 'build' && taskIndex !== null ? currentModel.buildTasks[taskIndex] : undefined;
      const primaryPart = activeTask ? partMap[activeTask.primaryPartId] : undefined;
      const macro = isMacroInteraction(activeTask?.interaction ?? (primaryPart?.screwAxis ? 'screw' : undefined));
      const buildZoom = p.buildCameraZoomMode ?? 'auto';
      const buildCommand = p.buildCameraCommand;
      const stageIndex = mode === 'guide' ? guideIndex : activeTask?.guideStepIndex;
      const stage = stageIndex !== undefined ? currentModel.steps[stageIndex] : undefined;
      const overrides = stage?.partOverrides;
      const firstFrame = lastMode === undefined;
      const modeChanged = mode !== lastMode;
      const activeGuideChanged = guideIndex !== lastGuideIndex
        || p.guideDirection !== lastDirection || p.guideReplayToken !== lastReplay;
      const cameraReset = (p.resetCameraToken ?? 0) > 0 && p.resetCameraToken !== lastCameraReset;
      const stageChanged = modeChanged || (mode === 'guide' && activeGuideChanged) || (mode === 'build' && taskIndex !== lastTaskIndex);
      const elapsed = lastFrameTime === undefined ? 0 : Math.min(50, Math.max(0, now - lastFrameTime));
      lastFrameTime = now;

      const isFlatStage = mode === 'unpack' || Boolean(stage?.stagePose || stage?.partOverrides);
      if (modeChanged || p.visualStyle !== lastStyle || isFlatStage !== lastFlatStage) {
        updateStageStyle(p.visualStyle, mode, isFlatStage);
        lastFlatStage = isFlatStage;
      }

      if (mode === 'guide') {
        if (stageChanged) guideAnimElapsedRef.current = 0;
        else if (!p.guidePaused) guideAnimElapsedRef.current += elapsed * (p.guideSlowMotion ? 0.38 : 1);
      }

      if (stageChanged || cameraReset || (mode === 'build' && buildZoom !== lastBuildZoom)) {
        notifyCameraMoved(false);
        if (mode === 'unpack') {
          focusUnpackCamera();
        } else {
          controls.maxDistance = 6.5;
          const taskStep = activeTask && currentModel.steps[partMap[activeTask.primaryPartId]?.stepIndex];
          const cameraStep = stage ?? taskStep;
          if (mode === 'build') focusBuildCamera(activeTask, stage, cameraStep, buildZoom, macro);
          else if (cameraStep) focusCamera(cameraStep.cameraPos, cameraStep.cameraTarget);
          else if (lastMode !== undefined || cameraReset) focusCamera(initCamPos, showcaseMode ? currentModel.meta.heroCameraTarget : initCamTarget);
        }
      }

      if (mode === 'build' && buildCommand && buildCommand.token !== lastCameraCommand) {
        moveBuildCamera(buildCommand.kind);
        lastCameraCommand = buildCommand.token;
      }
      lastBuildZoom = buildZoom;
      lastMode = mode;
      lastGuideIndex = guideIndex;
      lastDirection = p.guideDirection;
      lastTaskIndex = taskIndex;
      lastReplay = p.guideReplayToken;
      lastCameraReset = p.resetCameraToken;
      lastStyle = p.visualStyle;
      if (p.highlightedPartIds !== lastHighlighted) {
        lastHighlighted = p.highlightedPartIds;
        highlightedIds = new Set(lastHighlighted);
      }
      if (p.builtPartIds !== lastBuilt) {
        lastBuilt = p.builtPartIds;
        builtSet = new Set(lastBuilt);
      }

      const pivotBlend = firstFrame ? 1 : 1 - Math.exp(-elapsed / 102);
      position.set(...(stage?.stagePose?.pos ?? zero));
      stageEuler.set(...(stage?.stagePose?.rot ?? zero));
      targetQuaternion.setFromEuler(stageEuler);
      assemblyPivot.position.lerp(position, pivotBlend);
      assemblyPivot.quaternion.slerp(targetQuaternion, pivotBlend);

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
        const effectiveExplode = p.autoBreathExplode && !st.userInteractedShowcase && ex === 0
          ? (1 - Math.cos(now * 0.00075)) * 0.11
          : ex;
        currentModel.parts.forEach((spec) => {
          const obj = partsMap.get(spec.id);
          if (!obj) return;
          obj.group.visible = true;

          const isSelected = !showcaseMode && p.selectedPartId === spec.id;
          const popBoost = isSelected ? 0.14 : 0;
          const effEx = effectiveExplode + popBoost;

          const tx = spec.assembledPos[0] + spec.explodeOffset[0] * effEx;
          const ty =
            spec.assembledPos[1] +
            spec.explodeOffset[1] * effEx +
            (isSelected && Math.hypot(...spec.explodeOffset) < 0.05 ? 0.025 : 0);
          const tz = spec.assembledPos[2] + spec.explodeOffset[2] * effEx;
          obj.group.position.lerp(position.set(tx, ty, tz), 0.18);
          obj.group.rotation.set(...spec.assembledRot);

          stylePartObject(obj, {
            visualStyle: p.visualStyle,
            xray,
            selected: isSelected,
            hovered: st.hoveredPartId === spec.id,
            highlighted: !showcaseMode && highlightedIds.has(spec.id),
            activeStep: false,
          });

          if (ex > 0.04) updateGuideLine(spec.id, spec.assembledPos, obj.group.position);
        });
      } else if (mode === 'unpack') {
        const { poses } = getUnpackLayout();
        for (const [id, obj] of partsMap) {
          const pose = poses.get(id);
          obj.group.visible = Boolean(pose);
          if (!pose) continue;
          obj.group.position.lerp(position.set(...pose.pos), firstFrame ? 1 : 0.20);
          targetQuaternion.setFromEuler(stageEuler.set(...pose.rot));
          obj.group.quaternion.slerp(targetQuaternion, firstFrame ? 1 : 0.21);
          stylePartObject(obj, {
            visualStyle: p.visualStyle,
            xray,
            selected: p.selectedPartId === id,
            hovered: st.hoveredPartId === id,
            highlighted: highlightedIds.has(id),
            activeStep: false,
          });
        }
      } else if (mode === 'guide') {
        const isAssemble = p.guideDirection !== 'disassemble';
        const rawT = Math.min(1, guideAnimElapsedRef.current / 950);
        const eased = easeOutCubic(rawT);

        currentModel.parts.forEach((spec) => {
          const obj = partsMap.get(spec.id);
          if (!obj) return;
          const override = overrides?.[spec.id];
          const isCurrent = overrides ? Boolean(stage?.partIds.includes(spec.id)) : spec.stepIndex === stageIndex;
          const isVisible = overrides ? Boolean(override || isCurrent) : isCurrent || spec.stepIndex < guideIndex;
          obj.group.visible = isVisible;
          if (!isVisible) return;

          const base = override?.pos ?? spec.assembledPos;
          const rot = override?.rot ?? spec.assembledRot;
          const approach = override?.approachOffset ?? spec.approachOffset;
          const factor = isCurrent ? (isAssemble ? 1 - eased : eased) : 0;
          const spin = spec.screwAxis ? factor * Math.PI * 4 : 0;
          obj.group.position.set(
            base[0] + approach[0] * factor,
            base[1] + approach[1] * factor,
            base[2] + approach[2] * factor,
          );
          aimPart(obj.group, rot, spec.screwAxis, spin);

          stylePartObject(obj, {
            visualStyle: p.visualStyle,
            xray,
            selected: p.selectedPartId === spec.id,
            hovered: st.hoveredPartId === spec.id,
            highlighted: highlightedIds.has(spec.id),
            activeStep: isCurrent,
          });
        });

        if (stage?.usesAllenKey && rawT < 0.96) {
          const id = stage.partIds.find((partId) => partMap[partId]?.screwAxis);
          const hwObj = id ? partsMap.get(id) : undefined;
          if (id && hwObj?.group.visible) {
            allenKey.visible = true;
            allenKey.position.copy(hwObj.group.position);
            allenKey.rotation.set(...(overrides?.[id]?.rot ?? partMap[id].assembledRot));
            allenKey.rotateY((isAssemble ? eased : 1 - eased) * Math.PI * 3.5);
          }
        }
      } else if (mode === 'build') {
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

          const override = overrides?.[spec.id];
          const base = override?.pos ?? spec.assembledPos;
          const rot = override?.rot ?? spec.assembledRot;
          const approach = override?.approachOffset ?? spec.approachOffset;
          const inTask = activeTask?.partIds.includes(spec.id) ?? false;
          if (overrides && !override && !stage?.partIds.includes(spec.id)) {
            obj.group.visible = false;
            return;
          }

          if (builtSet.has(spec.id) || (override && !inTask)) {
            obj.group.visible = true;
            obj.group.position.lerp(position.set(...base), 0.24);
            obj.group.rotation.set(...rot);

            stylePartObject(obj, {
              visualStyle: p.visualStyle,
              xray,
              selected: p.selectedPartId === spec.id,
              hovered: st.hoveredPartId === spec.id,
              highlighted: highlightedIds.has(spec.id),
              activeStep:
                snapDt < 0.38 &&
                activeTask !== undefined &&
                spec.stepIndex === (partMap[activeTask.primaryPartId]?.stepIndex ?? 0) - 1,
            });
            return;
          }

          if (inTask && activeTask) {
            if (p.buildShowHints ?? true) {
              const ghost = ghostMap.get(spec.id);
              if (ghost) {
                ghost.group.visible = true;
                ghost.group.position.set(...base);
                ghost.group.rotation.set(...rot);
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
              const floatPos = position.set(
                base[0] + approach[0] * approachScale + shakeOffset,
                base[1] + approach[1] * approachScale + hoverBob,
                base[2] + approach[2] * approachScale,
              );
              obj.group.position.lerp(floatPos, prog > 0 ? 0.35 : 0.2);

              const spin = prog * Math.PI * 5;
              aimPart(obj.group, rot, spec.screwAxis ?? 'y', spin);

              if (spec.id === activeTask.primaryPartId) {
                allenKey.visible = true;
                allenKey.position.copy(obj.group.position);
                allenKey.rotation.set(...rot);
                allenKey.rotateY(spin + Math.sin(now * 0.004) * (prog > 0 ? 0 : 0.14));
              }
            } else if (interaction === 'tap-hammer') {
              // Part sinks step-by-step along approachOffset on each mallet strike
              const approachScale = 0.78 * (1 - prog);
              const floatPos = position.set(
                base[0] + approach[0] * approachScale + shakeOffset,
                base[1] + approach[1] * approachScale,
                base[2] + approach[2] * approachScale,
              );
              obj.group.position.lerp(floatPos, 0.28);
              obj.group.rotation.set(...rot);

              if (spec.id === activeTask.primaryPartId) {
                woodenMallet.visible = true;
                approachVec.set(...approach);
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

                woodenMallet.position.copy(obj.group.position).addScaledVector(approachVec, strikeGap + 0.036);
                woodenMallet.quaternion.copy(toolQuaternion.setFromUnitVectors(worldUp, approachVec));
                woodenMallet.rotateZ(swingAngle);
              }
            } else if (interaction === 'slide-track') {
              // Smooth rail glide along exact approachOffset (no float bob)
              const approachScale = 1 - prog;
              const targetPos = position.set(
                base[0] + approach[0] * approachScale + shakeOffset,
                base[1] + approach[1] * approachScale,
                base[2] + approach[2] * approachScale,
              );
              obj.group.position.lerp(targetPos, 0.34);
              obj.group.rotation.set(...rot);

              updateGuideLine(spec.id, base, obj.group.position);
            } else if (interaction === 'cam-lock') {
              // IKEA cam-lock seated near bore and twisting 180° with IKEA-blue Phillips screwdriver
              const seatScale = 0.22 * (1 - prog);
              const floatPos = position.set(
                base[0] + approach[0] * seatScale + shakeOffset,
                base[1] + approach[1] * seatScale,
                base[2] + approach[2] * seatScale,
              );
              obj.group.position.lerp(floatPos, 0.32);

              const turn = prog * Math.PI; // 0° -> 180° half-turn lock
              aimPart(obj.group, rot, spec.screwAxis ?? 'y', turn);

              if (spec.id === activeTask.primaryPartId) {
                screwdriver.visible = true;
                approachVec.set(...approach);
                if (approachVec.lengthSq() < 1e-6) approachVec.set(0, 1, 0);
                approachVec.normalize();
                screwdriver.position
                  .copy(obj.group.position)
                  .addScaledVector(approachVec, 0.008 * (1 - prog));
                screwdriver.quaternion.copy(toolQuaternion.setFromUnitVectors(worldUp, approachVec));
                screwdriver.rotateY(turn + (prog === 0 ? Math.sin(now * 0.0045) * 0.16 : 0));
              }
            } else if (interaction === 'click-latch') {
              // Crisp spring-hover clip-on close to socket
              const hoverBob = Math.sin(now * 0.0046) * 0.006;
              const floatPos = position.set(
                base[0] + approach[0] * 0.52 + shakeOffset,
                base[1] + approach[1] * 0.52 + 0.016 + hoverBob,
                base[2] + approach[2] * 0.52,
              );
              obj.group.position.lerp(floatPos, 0.24);
              obj.group.rotation.set(...rot);
            } else {
              // Classic wooden board 'snap' with optional 90° rotation alignment
              const hoverBob = Math.sin(now * 0.0032) * 0.007;
              const floatPos = position.set(
                base[0] + approach[0] * 0.76 + shakeOffset,
                base[1] + approach[1] * 0.76 + 0.038 + hoverBob,
                base[2] + approach[2] * 0.76,
              );
              obj.group.position.lerp(floatPos, 0.2);

              const targetAngle = activeTask.needsAlignment ? (rotOffset * Math.PI) / 2 : 0;
              const curAngle = smoothRotMap.get(spec.id) ?? targetAngle;
              const nextAngle = curAngle + (targetAngle - curAngle) * 0.22;
              smoothRotMap.set(spec.id, nextAngle);

              const axis = spec.buildRotateAxis ?? 'y';
              obj.group.rotation.set(
                rot[0] + (axis === 'x' ? nextAngle : 0),
                rot[1] + (axis === 'y' ? nextAngle : 0),
                rot[2] + (axis === 'z' ? nextAngle : 0),
              );
            }

            stylePartObject(obj, {
              visualStyle: p.visualStyle,
              xray: false,
              selected: false,
              hovered: st.hoveredPartId === spec.id,
              highlighted: highlightedIds.has(spec.id),
              activeStep: true,
            });
            return;
          }

          obj.group.visible = false;
        });
      }

      const impactAge = st.malletHitStart > 0 ? now - st.malletHitStart : Infinity;
      const shake = mode === 'build' && impactAge >= 0 && impactAge < 140
        ? 0.0035 * (1 - impactAge / 140) ** 2 * Math.sin(impactAge * 0.11)
        : 0;
      if (shake) {
        camera.position.x += shake;
        camera.position.y += shake * 0.42;
        camera.updateMatrixWorld();
      }
      const loupePrimary = p.enableLiveBuildLoupe && macro && activeTask ? partsMap.get(activeTask.primaryPartId)?.group : undefined;
      const liveLoupe = renderLiveLoupe(loupePrimary, p.visualStyle === 'line-manual');
      renderer.render(scene, camera);

      const onOverlay = p.overlayCallbackRef?.current;
      if (onOverlay) {
        const unpack = mode === 'unpack';
        const callouts = (unpack ? currentModel.prepGuide?.unpackCallouts : stage?.callouts) ?? noCallouts;
        const anchor = stage?.loupe?.anchorPos;
        if (!unpack && (anchor || callouts.length)) furnitureRoot.updateMatrixWorld(true);
        overlay.loupeAnchor = liveLoupe || anchor ? loupePoint : null;
        if (liveLoupe) projectWorldPoint(loupePoint, liveAnchor);
        else if (anchor) projectPoint(loupePoint, anchor, false);
        if (callouts !== lastCallouts) {
          overlay.callouts.length = 0;
          for (const callout of callouts) {
            overlay.callouts.push({
              id: callout.id, text: callout.text, sub: callout.sub, partIds: callout.partIds,
              x: 0, y: 0, visible: false,
            });
          }
          lastCallouts = callouts;
        }
        for (let i = 0; i < callouts.length; i++) {
          projectPoint(overlay.callouts[i], callouts[i].pos, unpack);
        }
        onOverlay(overlay);
      }
      if (shake) {
        camera.position.x -= shake;
        camera.position.y -= shake * 0.42;
        camera.updateMatrixWorld();
      }
    };

    rafId = requestAnimationFrame(animate);

    return () => {
      cancelAnimationFrame(rafId);
      resizeObserver.disconnect();
      controls.removeEventListener('start', onControlStart);
      controls.removeEventListener('change', onControlChange);
      controls.removeEventListener('end', onControlEnd);
      renderer.domElement.removeEventListener('pointerleave', onPointerLeave);
      renderer.domElement.removeEventListener('pointermove', onPointerMove);
      renderer.domElement.removeEventListener('pointerdown', onPointerDown);
      renderer.domElement.removeEventListener('pointerup', onPointerUp);
      if (loupeCanvas) loupeCanvas.style.display = 'none';
      controls.dispose();
      const geometries = new Set<THREE.BufferGeometry>();
      const materials = new Set<THREE.Material>();
      scene.traverse((object) => {
        if (object instanceof THREE.Mesh || object instanceof THREE.Line) {
          geometries.add(object.geometry);
          if (Array.isArray(object.material)) object.material.forEach((material) => materials.add(material));
          else materials.add(object.material);
        }
      });
      geometries.forEach((geometry) => geometry.dispose());
      materials.forEach((material) => material.dispose());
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
      aria-label={`${props.model.meta.series} · ${t('stage')}`}
    >
      <canvas ref={loupeCanvasRef} className="live-loupe-canvas" aria-hidden="true" style={{ display: 'none' }} />
    </div>
  );
};
