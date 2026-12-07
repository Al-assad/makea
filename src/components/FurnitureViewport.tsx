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
  STUDIO_ENV_INTENSITY,
  createAllenKeyObject,
  createScrewdriverObject,
  createStudioEnvironment,
  createWoodenMalletObject,
  stylePartObject,
  type StudioEnvironmentHandle,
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
  /** True while user directly scrubs the explode slider for 1:1 linear response. */
  explodeImmediate?: boolean;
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

const LOUPE_RING_DIRS: readonly THREE.Vector3[] = (() => {
  const dirs: THREE.Vector3[] = [];
  for (const elev of [0.28, 0.58, 0.04, -0.22]) {
    for (let i = 0; i < 8; i++) {
      const ang = (i * Math.PI) / 4;
      dirs.push(new THREE.Vector3(Math.cos(ang), elev, Math.sin(ang)).normalize());
    }
  }
  return dirs;
})();

function isMacroInteraction(interaction: BuildInteractionKind | undefined) {
  return interaction === 'cam-lock' || interaction === 'screw'
    || interaction === 'tap-hammer' || interaction === 'click-latch';
}

function easeOutCubic(t: number): number {
  return 1 - Math.pow(1 - t, 3);
}

// Instant response (zero perceived latency) with a long, silky nonlinear deceleration tail.
const EXPO_NORM = 1 - Math.pow(2, -9);
function easeOutExpoSoft(t: number): number {
  const c = Math.max(0, Math.min(1, t));
  return c >= 1 ? 1 : (1 - Math.pow(2, -9 * c)) / EXPO_NORM;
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
    if (!item) continue;
    const { group } = item;
    const previousPosition = group.position.clone();
    const previousRotation = group.quaternion.clone();
    const parent = group.parent;
    // Measure in stage-local space even when the outgoing guide step tilted the stage.
    group.removeFromParent();
    group.position.set(...zero);
    group.rotation.set(...(part.unpackRot ?? (part.unpackPos ? zero : part.assembledRot)));
    pieceBounds.setFromObject(group, true);
    let rot = part.unpackRot ?? (part.unpackPos ? zero : part.assembledRot);
    if (!part.unpackPos && !part.unpackRot) {
      const { min, max } = pieceBounds;
      const width = max.x - min.x;
      const height = max.y - min.y;
      const depth = max.z - min.z;
      if (height > Math.min(width, depth)) {
        group.rotateOnWorldAxis(width < depth ? flattenWidthAxis : flattenDepthAxis, Math.PI / 2);
        rot = [group.rotation.x, group.rotation.y, group.rotation.z];
        pieceBounds.setFromObject(group, true);
      }
    }
    group.position.copy(previousPosition);
    group.quaternion.copy(previousRotation);
    parent?.add(group);

    if (pieceBounds.isEmpty()) continue;
    if (part.unpackPos) {
      const [x, y, z] = part.unpackPos;
      const pos: Vec3 = [x, Math.max(y, -pieceBounds.min.y), z];
      poses.set(part.id, { pos, rot });
      workArea.union(pieceBounds.translate(new THREE.Vector3(...pos)));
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
  return { poses, workArea, hasAutoTiles: tiles.length > 0 };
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

  const stageRef = useRef<{
    renderer: THREE.WebGLRenderer; camera: THREE.PerspectiveCamera;
    hemiLight: THREE.HemisphereLight; keyLight: THREE.DirectionalLight;
    fillLight: THREE.DirectionalLight; camFillLight: THREE.DirectionalLight;
    studioEnv: StudioEnvironmentHandle;
  } | null>(null);
  useEffect(() => {
    const container = containerRef.current!;
    const camera = new THREE.PerspectiveCamera(
      35,
      container.clientWidth / Math.max(1, container.clientHeight),
      0.05,
      25,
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

    const hemiLight = new THREE.HemisphereLight(0xfffdf7, 0xe8dec9, 1.12);

    const keyLight = new THREE.DirectionalLight(0xfff9ee, 0.96);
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

    const fillLight = new THREE.DirectionalLight(0xdcebff, 0.5);
    fillLight.position.set(-2.2, 1.6, -1.5);

    // Subtle camera-offset fill light so orbiting to the shadow side of dark models
    // keeps clear face separation between orthogonal surfaces.
    const camFillLight = new THREE.DirectionalLight(0xf6f2ea, 0.48);
    camFillLight.position.set(1.6, 1.8, 2.4);

    const studioEnv = createStudioEnvironment(renderer);

    stageRef.current = { renderer, camera, hemiLight, keyLight, fillLight, camFillLight, studioEnv };
    return () => {
      studioEnv.dispose();
      keyLight.shadow.dispose();
      renderer.dispose();
      renderer.domElement.remove();
      stageRef.current = null;
    };
  }, []);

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

    const stage = stageRef.current!;
    const { camera, renderer, hemiLight, keyLight, fillLight, camFillLight, studioEnv } = stage;
    scene.environment = studioEnv.texture;
    scene.environmentIntensity = STUDIO_ENV_INTENSITY;
    camera.position.set(...getResponsiveCamPos(initCamPos, container, initCamTarget, showcaseMode));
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
    let userMovedCamera = false;
    let explodeVal = propsRef.current.explode ?? 0;
    let explodeVel = 0;
    let lastExplodeProp = explodeVal;
    let explodeTweenActive = false;
    let explodeTweenFrom = explodeVal;
    let explodeTweenTo = explodeVal;
    let explodeTweenElapsed = 0;
    let explodeTweenDuration = 900;
    let explodeFrameActive = lastExplodeProp > 0.001 || Boolean(propsRef.current.autoBreathExplode);
    const partTransition = {
      active: false,
      dir: 'to-unpack' as 'to-unpack' | 'to-inspect',
      elapsed: 0,
      duration: 900,
      starts: new Map<string, { pos: THREE.Vector3; quat: THREE.Quaternion }>(),
    };
    const preExplodeTarget = new THREE.Vector3(...initCamTarget);
    let preExplodeDist = camera.position.distanceTo(controls.target);
    let explodedBox: THREE.Box3 | undefined;
    const onControlStart = () => {
      animStateRef.current.camLerpActive = false;
      userOrbiting = true;
      explodeFrameActive = false;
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
        userMovedCamera = true;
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
    scene.add(hemiLight, keyLight, fillLight, camFillLight);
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

    // Anchor showcase entrance, sway, and breath-explode to this model's first frame
    // so switching tabs always starts fully assembled instead of at a random phase.
    let showcaseStartTime: number | undefined;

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

    // Derive body-vs-hardware classification from PartSpec.category so every
    // model (fabric, steel, plastic, glass, wood) turns its body translucent in
    // X-ray mode while keeping all hardware (including wooden dowels) highlighted.
    currentModel.parts.forEach((spec) => {
      const isBody = spec.category !== 'hardware';
      const built = partsMap.get(spec.id);
      if (built) built.isWood = isBody;
      const ghost = ghostMap.get(spec.id);
      if (ghost) ghost.isWood = isBody;
    });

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

    // Exploded-View Blueprint Tether Lines + Anchor Nodes
    const guideLinesGroup = new THREE.Group();
    assemblyPivot.add(guideLinesGroup);
    const guideLineMap = new Map<string, THREE.Line>();
    const panelLineMat = new THREE.LineDashedMaterial({
      color: 0x2b6da8,
      dashSize: 0.022,
      gapSize: 0.013,
      transparent: true,
      opacity: 0,
    });
    const hardwareLineMat = new THREE.LineDashedMaterial({
      color: 0x6e859c,
      dashSize: 0.014,
      gapSize: 0.012,
      transparent: true,
      opacity: 0,
    });
    const activeLineMat = new THREE.LineDashedMaterial({
      color: 0x0058a3,
      dashSize: 0.024,
      gapSize: 0.010,
      transparent: true,
      opacity: 0.95,
    });
    const buildGuideLineMat = new THREE.LineDashedMaterial({
      color: 0x2b6da8,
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
      const line = new THREE.Line(geo, spec.category === 'hardware' ? hardwareLineMat : panelLineMat);
      line.frustumCulled = false;
      line.visible = false;
      guideLinesGroup.add(line);
      guideLineMap.set(spec.id, line);
    });

    const maxAnchorPins = Math.max(1, currentModel.parts.length);
    const originPinGeo = new THREE.SphereGeometry(0.0055, 12, 8);
    const originPinMat = new THREE.MeshBasicMaterial({ color: 0xf0b90b });
    const originPins = new THREE.InstancedMesh(originPinGeo, originPinMat, maxAnchorPins);
    originPins.frustumCulled = false;
    originPins.visible = false;
    originPins.count = 0;
    guideLinesGroup.add(originPins);

    const partPinGeo = new THREE.SphereGeometry(0.004, 10, 6);
    const partPinMat = new THREE.MeshBasicMaterial({ color: 0x0058a3 });
    const partPins = new THREE.InstancedMesh(partPinGeo, partPinMat, maxAnchorPins);
    partPins.frustumCulled = false;
    partPins.visible = false;
    partPins.count = 0;
    guideLinesGroup.add(partPins);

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
      if (lastMode === 'inspect' && explodeVal > 0.04) {
        explodeFrameActive = true;
      }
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
    const viewDir = new THREE.Vector3();
    const loupeCamera = new THREE.PerspectiveCamera(28, 1, 0.02, 12);
    const liveAnchor = new THREE.Vector3();
    const loupeRayDir = new THREE.Vector3();
    const loupeCandPos = new THREE.Vector3();
    const loupeWorldApproach = new THREE.Vector3();
    const loupeTangent = new THREE.Vector3();
    const loupeBitangent = new THREE.Vector3();
    const loupeCurrentDir = new THREE.Vector3();
    const loupeGoalDir = new THREE.Vector3();
    let loupeCurrentDist = 0.27;
    let loupeGoalDist = 0.27;
    let loupeTaskId: string | undefined;
    const loupeVisibleMeshes: THREE.Mesh[] = [];
    const loupeBlockingGroups: THREE.Group[] = [];
    const loupeCandList: THREE.Vector3[] = Array.from({ length: 40 }, () => new THREE.Vector3());
    const loupeRingSorted: THREE.Vector3[] = [...LOUPE_RING_DIRS];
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
    let lastBuildStageIndex: number | undefined;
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
    const explodedCenter = new THREE.Vector3();
    const baseTargetVec = new THREE.Vector3();
    const targetGoal = new THREE.Vector3();
    const frameRight = new THREE.Vector3();
    const frameUp = new THREE.Vector3();
    const pinMatrix = new THREE.Matrix4();
    const pinQuat = new THREE.Quaternion();
    const pinScale = new THREE.Vector3();
    const pinPos = new THREE.Vector3();

    function aimPart(group: THREE.Group, rot: Vec3, spinAxis: PartSpec['screwAxis'], angle: number) {
      group.rotation.set(...rot);
      if (angle === 0 || !spinAxis) return;
      approachVec.set(spinAxis === 'x' ? 1 : 0, spinAxis === 'y' ? 1 : 0, spinAxis === 'z' ? 1 : 0);
      group.rotateOnWorldAxis(approachVec, angle);
    }

    function updateGuideLine(
      id: string,
      start: Vec3,
      end: THREE.Vector3,
      material: THREE.LineDashedMaterial,
    ) {
      const line = guideLineMap.get(id);
      if (!line) return;
      if (line.material !== material) line.material = material;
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
      hemiLight.intensity = manual ? 2.15 : 1.12;
      keyLight.color.copy(manual ? paperSky : warmKey);
      keyLight.intensity = manual ? 0.62 : 0.96;
      fillLight.intensity = manual ? 0.35 : 0.5;
      camFillLight.intensity = manual ? 0 : 0.48;
      scene.environment = manual ? null : studioEnv.texture;
      scene.environmentIntensity = manual ? 0 : STUDIO_ENV_INTENSITY;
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

    function getExplodedBox(): THREE.Box3 {
      if (explodedBox) return explodedBox;
      const box = new THREE.Box3();
      const partBox = new THREE.Box3();
      const explodeGain = showcaseMode ? 1.85 : 2.25;
      const explodeLiftY = 0.055;
      for (const spec of currentModel.parts) {
        const obj = partsMap.get(spec.id);
        if (!obj) continue;
        const { group } = obj;
        const prevPos = group.position.clone();
        const prevQuat = group.quaternion.clone();
        const prevVis = group.visible;
        const parent = group.parent;
        group.removeFromParent();
        group.visible = true;
        const hardwareBoost = spec.category === 'hardware' ? 1.35 : 1;
        const effEx = explodeGain * hardwareBoost;
        const tx = spec.assembledPos[0] + spec.explodeOffset[0] * effEx;
        const rawTy = spec.assembledPos[1] + spec.explodeOffset[1] * effEx + explodeLiftY;
        const ty = Math.max(Math.min(spec.assembledPos[1], 0.012), rawTy);
        const tz = spec.assembledPos[2] + spec.explodeOffset[2] * effEx;
        group.position.set(tx, ty, tz);
        group.rotation.set(...spec.assembledRot);
        group.updateMatrixWorld(true);
        partBox.setFromObject(group);
        if (!partBox.isEmpty()) {
          box.union(partBox);
        }
        group.position.copy(prevPos);
        group.quaternion.copy(prevQuat);
        group.visible = prevVis;
        parent?.add(group);
      }
      if (box.isEmpty()) {
        const radius = Math.max(0.32, currentModel.meta.floorRingRadius);
        box.set(new THREE.Vector3(-radius, 0, -radius), new THREE.Vector3(radius, radius * 2, radius));
      }
      explodedBox = box;
      return explodedBox;
    }

    function computeNeededExplodedDist(box: THREE.Box3, center: THREE.Vector3, dir: THREE.Vector3): number {
      frameRight.crossVectors(worldUp, dir);
      if (frameRight.lengthSq() < 1e-6) frameRight.set(1, 0, 0);
      else frameRight.normalize();
      frameUp.crossVectors(dir, frameRight).normalize();

      const liveAspect = canvasWidth > 0 && canvasHeight > 0 ? canvasWidth / canvasHeight : camera.aspect;
      const halfTan = Math.tan(THREE.MathUtils.degToRad(camera.fov / 2));
      const halfV = halfTan * (showcaseMode ? 0.68 : 0.72);
      const halfH = halfTan * Math.max(0.45, liveAspect) * 0.80;

      const rotY = furnitureRoot.rotation.y;
      const hasRotY = Math.abs(rotY) > 1e-4;
      const cosY = hasRotY ? Math.cos(rotY) : 1;
      const sinY = hasRotY ? Math.sin(rotY) : 0;

      const { min, max } = box;
      let needed = 0.65;
      for (const x of [min.x, max.x]) {
        for (const y of [min.y, max.y]) {
          for (const z of [min.z, max.z]) {
            const rx = x - center.x;
            const ry = y - center.y;
            const rz = z - center.z;
            const vx = hasRotY ? rx * cosY + rz * sinY : rx;
            const vy = ry;
            const vz = hasRotY ? -rx * sinY + rz * cosY : rz;
            const projDir = vx * dir.x + vy * dir.y + vz * dir.z;
            const projUp = Math.abs(vx * frameUp.x + vy * frameUp.y + vz * frameUp.z);
            const projRight = Math.abs(vx * frameRight.x + vy * frameRight.y + vz * frameRight.z);
            needed = Math.max(needed, projDir + Math.max(projUp / halfV, projRight / halfH));
          }
        }
      }
      return needed;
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
      task: BuildTask | undefined, cameraStep: StepSpec | undefined,
    ) {
      const base = task ? (cameraStep?.cameraPos ?? initCamPos) : initCamPos;
      const aim = task ? (cameraStep?.cameraTarget ?? initCamTarget) : initCamTarget;
      focusCamera(base, aim);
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

    function findLoupeBlockers(
      camPos: THREE.Vector3,
      primaryPartId: string,
      minClearance: number,
      activeTaskIds?: readonly string[],
      outGroups?: THREE.Group[],
    ): boolean {
      if (outGroups) outGroups.length = 0;
      loupeRayDir.copy(liveAnchor).sub(camPos);
      const dist = loupeRayDir.length();
      if (dist < 1e-4) return false;
      loupeRayDir.divideScalar(dist);
      raycaster.set(camPos, loupeRayDir);
      raycaster.near = 0;
      raycaster.far = dist;
      const hits = raycaster.intersectObjects(loupeVisibleMeshes, false);
      raycaster.far = Infinity;
      let blocked = false;
      for (let i = 0; i < hits.length; i++) {
        const hit = hits[i];
        const hitPartId = hit.object.userData.partId as string | undefined;
        if (!hitPartId || hitPartId === primaryPartId) continue;
        if (dist - hit.distance < minClearance) continue;
        if (outGroups) {
          if (activeTaskIds?.includes(hitPartId)) continue;
          const grp = ownerGroups.get(hit.object as THREE.Mesh);
          if (grp && !outGroups.includes(grp)) outGroups.push(grp);
        } else {
          return true;
        }
        blocked = true;
      }
      return blocked;
    }

    function collectLoupeBlockingGroups(
      camPos: THREE.Vector3,
      primaryPartId: string,
      activeTaskIds: readonly string[],
      outGroups: THREE.Group[],
    ) {
      // Only hide foreground parts well in front of the joint; preserve the host panel near the anchor.
      findLoupeBlockers(camPos, primaryPartId, 0.025, activeTaskIds, outGroups);
    }

    function isLoupeRayClear(camPos: THREE.Vector3, primaryPartId: string): boolean {
      if (camPos.y < 0.02) return false;
      return !findLoupeBlockers(camPos, primaryPartId, 0.012);
    }

    function findClearLoupePose(
      baseDir: THREE.Vector3,
      primaryPartId: string,
      approachArr: Vec3,
      outDir: THREE.Vector3,
    ): number | null {
      let count = 0;
      loupeWorldApproach.set(...approachArr).applyQuaternion(assemblyPivot.quaternion);
      if (loupeWorldApproach.lengthSq() > 1e-6) {
        loupeWorldApproach.normalize();
        // Build orthonormal frame around worldApproach to sample 3/4 angles
        loupeTangent.copy(baseDir).addScaledVector(loupeWorldApproach, -baseDir.dot(loupeWorldApproach));
        if (loupeTangent.lengthSq() < 1e-4) {
          loupeTangent.set(0, 1, 0).addScaledVector(loupeWorldApproach, -loupeWorldApproach.y);
          if (loupeTangent.lengthSq() < 1e-4) loupeTangent.set(1, 0, 0);
        }
        loupeTangent.normalize();
        loupeBitangent.crossVectors(loupeWorldApproach, loupeTangent).normalize();

        // Preferred 3/4 view tilted ~32° toward main camera, then side tilts, then axial
        const cos32 = 0.848;
        const sin32 = 0.530;
        loupeCandList[count++].copy(loupeWorldApproach).multiplyScalar(cos32).addScaledVector(loupeTangent, sin32).normalize();
        loupeCandList[count++].copy(loupeWorldApproach).multiplyScalar(cos32).addScaledVector(loupeBitangent, sin32).normalize();
        loupeCandList[count++].copy(loupeWorldApproach).multiplyScalar(cos32).addScaledVector(loupeBitangent, -sin32).normalize();
        loupeCandList[count++].copy(loupeWorldApproach).multiplyScalar(cos32).addScaledVector(loupeTangent, -sin32).normalize();
        loupeCandList[count++].copy(loupeWorldApproach);
      }

      loupeRingSorted.sort((a, b) => {
        const aScore = a.dot(baseDir) + (loupeWorldApproach.lengthSq() > 1e-6 && a.dot(loupeWorldApproach) > 0.15 ? 0.25 : 0);
        const bScore = b.dot(baseDir) + (loupeWorldApproach.lengthSq() > 1e-6 && b.dot(loupeWorldApproach) > 0.15 ? 0.25 : 0);
        return bScore - aScore;
      });
      for (let i = 0; i < loupeRingSorted.length && count < loupeCandList.length; i++) {
        loupeCandList[count++].copy(loupeRingSorted[i]);
      }

      for (const dist of [0.27, 0.18, 0.13]) {
        for (let i = 0; i < count; i++) {
          loupeCandPos.copy(liveAnchor).addScaledVector(loupeCandList[i], dist);
          if (isLoupeRayClear(loupeCandPos, primaryPartId)) {
            outDir.copy(loupeCandList[i]);
            return dist;
          }
        }
      }
      return null;
    }

    function renderLiveLoupe(
      primary: THREE.Group | undefined,
      activeTask: BuildTask | undefined,
      stage: StepSpec | undefined,
      manual: boolean,
      elapsed: number,
    ) {
      if (!loupeCanvas || !primary?.visible || !activeTask || !canvasWidth || !canvasHeight) {
        if (loupeCanvas && loupeCanvas.style.display !== 'none') loupeCanvas.style.display = 'none';
        loupeTaskId = undefined;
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

      furnitureRoot.updateMatrixWorld(true);
      primary.getWorldPosition(liveAnchor);
      viewDir.copy(camera.position).sub(controls.target);
      if (viewDir.lengthSq() < 1e-6) viewDir.set(0.6, 0.6, 0.8);
      viewDir.normalize();

      loupeVisibleMeshes.length = 0;
      for (let i = 0; i < interactiveMeshes.length; i++) {
        const m = interactiveMeshes[i];
        if (ownerGroups.get(m)?.visible) loupeVisibleMeshes.push(m);
      }

      const primarySpec = partMap[activeTask.primaryPartId];
      const approachArr = stage?.partOverrides?.[activeTask.primaryPartId]?.approachOffset
        ?? primarySpec?.approachOffset
        ?? zero;
      const isNewTask = loupeTaskId !== activeTask.id;

      // 1. Prefer main camera direction if unobstructed (and above floor)
      loupeCandPos.copy(liveAnchor).addScaledVector(viewDir, 0.27);
      if (isLoupeRayClear(loupeCandPos, activeTask.primaryPartId)) {
        loupeGoalDir.copy(viewDir);
        loupeGoalDist = 0.27;
      } else {
        // 2. Keep previous clear direction on same task to prevent jitter, unless it also became occluded
        let keepPrev = false;
        if (!isNewTask) {
          loupeCandPos.copy(liveAnchor).addScaledVector(loupeGoalDir, loupeGoalDist);
          keepPrev = isLoupeRayClear(loupeCandPos, activeTask.primaryPartId);
        }
        if (!keepPrev) {
          const foundDist = findClearLoupePose(viewDir, activeTask.primaryPartId, approachArr, loupeGoalDir);
          if (foundDist !== null) {
            loupeGoalDist = foundDist;
          } else {
            loupeGoalDir.copy(viewDir);
            loupeGoalDist = 0.27;
          }
        }
      }

      if (isNewTask) {
        loupeTaskId = activeTask.id;
        loupeCurrentDir.copy(loupeGoalDir);
        loupeCurrentDist = loupeGoalDist;
      } else {
        const blend = 1 - Math.exp(-Math.max(1, elapsed) / 85);
        loupeCurrentDir.lerp(loupeGoalDir, blend).normalize();
        loupeCurrentDist = THREE.MathUtils.lerp(loupeCurrentDist, loupeGoalDist, blend);
      }

      loupeCamera.position.copy(liveAnchor).addScaledVector(loupeCurrentDir, loupeCurrentDist);
      loupeCamera.position.y = Math.max(0.02, loupeCamera.position.y);
      loupeCamera.lookAt(liveAnchor);

      // Last-resort guard: if transient lerp or tight cavity still hits a non-task blocker, hide only that blocker in the loupe pass
      collectLoupeBlockingGroups(loupeCamera.position, activeTask.primaryPartId, activeTask.partIds, loupeBlockingGroups);
      for (let i = 0; i < loupeBlockingGroups.length; i++) {
        loupeBlockingGroups[i].visible = false;
      }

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
        for (let i = 0; i < loupeBlockingGroups.length; i++) {
          loupeBlockingGroups[i].visible = true;
        }
        loupeBlockingGroups.length = 0;
        renderer.shadowMap.autoUpdate = updateShadows;
        renderer.setScissorTest(false);
        renderer.setViewport(0, 0, canvasWidth, canvasHeight);
        renderer.setClearColor(0x000000, 0);
        renderer.clear();
      }
      return true;
    }

    function focusUnpackCamera() {
      const { workArea, hasAutoTiles } = getUnpackLayout();
      const authored = currentModel.prepGuide;
      if (authored && !hasAutoTiles) {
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
      const buildCommand = p.buildCameraCommand;
      const stageIndex = mode === 'guide' ? guideIndex : activeTask?.guideStepIndex;
      const stage = stageIndex !== undefined ? currentModel.steps[stageIndex] : undefined;
      const overrides = stage?.partOverrides;
      const firstFrame = lastMode === undefined;
      const modeChanged = mode !== lastMode;
      const activeGuideChanged = guideIndex !== lastGuideIndex
        || p.guideDirection !== lastDirection;
      const cameraReset = (p.resetCameraToken ?? 0) > 0 && p.resetCameraToken !== lastCameraReset;
      const stageChanged = modeChanged || (mode === 'guide' && activeGuideChanged) || (mode === 'build' && taskIndex !== lastTaskIndex);
      const buildCameraNeedsFocus = mode === 'build' && (
        modeChanged ||
        cameraReset ||
        stageIndex !== lastBuildStageIndex ||
        (taskIndex === null && lastTaskIndex !== null)
      );
      const elapsed = lastFrameTime === undefined ? 0 : Math.min(50, Math.max(0, now - lastFrameTime));
      lastFrameTime = now;
      if (showcaseStartTime === undefined) showcaseStartTime = now;
      const showcaseElapsed = Math.max(0, now - showcaseStartTime);

      const isFlatStage = mode === 'unpack' || Boolean(stage?.stagePose || stage?.isolateParts);
      if (modeChanged || p.visualStyle !== lastStyle || isFlatStage !== lastFlatStage) {
        updateStageStyle(p.visualStyle, mode, isFlatStage);
        lastFlatStage = isFlatStage;
      }

      if (mode === 'guide') {
        if (stageChanged || p.guideReplayToken !== lastReplay) guideAnimElapsedRef.current = 0;
        else if (!p.guidePaused) guideAnimElapsedRef.current += elapsed * (p.guideSlowMotion ? 0.38 : 1);
      }

      if ((mode !== 'build' && (stageChanged || cameraReset)) || buildCameraNeedsFocus) {
        userMovedCamera = false;
        explodeFrameActive = mode === 'inspect' && ((p.explode ?? 0) > 0.001 || Boolean(p.autoBreathExplode));
        notifyCameraMoved(false);
        if (mode === 'unpack') {
          focusUnpackCamera();
        } else {
          controls.maxDistance = 6.5;
          const taskStep = activeTask && currentModel.steps[partMap[activeTask.primaryPartId]?.stepIndex];
          const cameraStep = stage ?? taskStep;
          if (mode === 'build') focusBuildCamera(activeTask, cameraStep);
          else if (cameraStep) focusCamera(cameraStep.cameraPos, cameraStep.cameraTarget);
          else if (lastMode !== undefined || cameraReset) focusCamera(initCamPos, showcaseMode ? currentModel.meta.heroCameraTarget : initCamTarget);
        }
      }

      if (mode === 'build' && buildCommand && buildCommand.token !== lastCameraCommand) {
        moveBuildCamera(buildCommand.kind);
        lastCameraCommand = buildCommand.token;
      }
      const prevModeBeforeUpdate = lastMode;
      lastBuildStageIndex = mode === 'build' ? stageIndex : undefined;
      lastMode = mode;

      if (modeChanged && !firstFrame) {
        if (
          (prevModeBeforeUpdate === 'inspect' && mode === 'unpack') ||
          (prevModeBeforeUpdate === 'unpack' && mode === 'inspect')
        ) {
          partTransition.active = true;
          partTransition.dir = mode === 'unpack' ? 'to-unpack' : 'to-inspect';
          partTransition.elapsed = 0;
          partTransition.duration = mode === 'unpack' ? 1250 : 1100;
          partTransition.starts.clear();
          partsMap.forEach((obj, id) => {
            partTransition.starts.set(id, {
              pos: obj.group.position.clone(),
              quat: obj.group.quaternion.clone(),
            });
          });
        } else {
          partTransition.active = false;
        }
      }
      if (partTransition.active) {
        partTransition.elapsed = Math.min(partTransition.duration, partTransition.elapsed + elapsed);
      }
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

      if (mode === 'inspect') {
        const ex = p.explode ?? 0;
        const immediate = Boolean(p.explodeImmediate);
        if (Math.abs(ex - lastExplodeProp) > 1e-4) {
          const jumpDist = Math.abs(ex - explodeVal);
          lastExplodeProp = ex;
          explodeFrameActive = true;
          if (!firstFrame && !immediate && jumpDist > 0.02) {
            explodeTweenActive = true;
            explodeTweenFrom = explodeVal;
            explodeTweenTo = ex;
            explodeTweenElapsed = 0;
            explodeTweenDuration = ex > explodeVal ? 1200 : 1050;
            explodeVel = 0;
          } else {
            explodeTweenActive = false;
          }
        }
        if (userMovedCamera && explodeVal < 0.01 && ex <= 0.001 && !p.autoBreathExplode) {
          preExplodeDist = camera.position.distanceTo(controls.target);
          preExplodeTarget.copy(controls.target);
        }
        const breathElapsed = Math.max(0, showcaseElapsed - 950);
        const explodeTarget = ex > 0
          ? ex
          : p.autoBreathExplode && !st.userInteractedShowcase
            ? (1 - Math.cos(breathElapsed * 0.00075)) * 0.11
            : 0;
        if (firstFrame || immediate) {
          explodeVal = explodeTarget;
          explodeVel = 0;
          explodeTweenActive = false;
        } else if (explodeTweenActive) {
          explodeTweenElapsed += elapsed;
          const rawP = Math.min(1, explodeTweenElapsed / explodeTweenDuration);
          const easedP = easeOutExpoSoft(rawP);
          explodeVal = Math.max(0, explodeTweenFrom + (explodeTweenTo - explodeTweenFrom) * easedP);
          if (rawP >= 1) {
            explodeVal = explodeTweenTo;
            explodeTweenActive = false;
          }
        } else {
          const dtSec = Math.min(0.033, elapsed / 1000);
          if (dtSec > 0) {
            const expanding = explodeTarget > explodeVal;
            const stiffness = expanding ? 62 : 76;
            const damping = expanding ? 14.5 : 17.5;
            const acc = (explodeTarget - explodeVal) * stiffness - explodeVel * damping;
            explodeVel += acc * dtSec;
            explodeVal += explodeVel * dtSec;
            if (explodeTarget === 0 && explodeVal < 0) {
              explodeVal = 0;
              if (explodeVel < 0) explodeVel = 0;
            }
            if (Math.abs(explodeTarget - explodeVal) < 0.0005 && Math.abs(explodeVel) < 0.0005) {
              explodeVal = explodeTarget;
              explodeVel = 0;
            }
          }
        }
      } else {
        explodeVal = 0;
        explodeVel = 0;
        explodeTweenActive = false;
      }

      if (st.camLerpActive) {
        const camAlpha = firstFrame ? 1 : 1 - Math.exp(-elapsed / 180);
        camera.position.lerp(st.camGoalPos, camAlpha);
        controls.target.lerp(st.camGoalTarget, camAlpha);
        if (
          camera.position.distanceTo(st.camGoalPos) < 0.004 &&
          controls.target.distanceTo(st.camGoalTarget) < 0.004
        ) {
          st.camLerpActive = false;
        }
      } else if (
        mode === 'inspect' &&
        explodeFrameActive &&
        !userOrbiting
      ) {
        const t = Math.min(1, Math.max(0, explodeVal));
        const box = getExplodedBox();
        box.getCenter(explodedCenter);

        viewDir.copy(camera.position).sub(controls.target);
        let currentDist = viewDir.length();
        if (currentDist < 1e-4) {
          viewDir.set(
            initCamPos[0] - initCamTarget[0],
            initCamPos[1] - initCamTarget[1],
            initCamPos[2] - initCamTarget[2],
          );
          currentDist = Math.max(0.45, viewDir.length());
        }
        viewDir.divideScalar(currentDist);

        const neededExplodedDist = computeNeededExplodedDist(box, explodedCenter, viewDir);
        controls.maxDistance = Math.max(6.5, neededExplodedDist * 1.45);

        let baseDist: number;
        if (!userMovedCamera) {
          const respCam = getResponsiveCamPos(initCamPos, container, initCamTarget, showcaseMode);
          baseTargetVec.set(...initCamTarget);
          baseDist = Math.hypot(
            respCam[0] - initCamTarget[0],
            respCam[1] - initCamTarget[1],
            respCam[2] - initCamTarget[2],
          );
        } else {
          baseTargetVec.copy(preExplodeTarget);
          baseDist = preExplodeDist;
        }

        const rotY = furnitureRoot.rotation.y;
        if (Math.abs(rotY) > 1e-4) {
          const cosY = Math.cos(rotY);
          const sinY = Math.sin(rotY);
          const cx = explodedCenter.x;
          const cz = explodedCenter.z;
          explodedCenter.x = cx * cosY + cz * sinY;
          explodedCenter.z = -cx * sinY + cz * cosY;
        }

        targetGoal.copy(baseTargetVec).lerp(explodedCenter, t);
        const distGoal = THREE.MathUtils.lerp(baseDist, Math.max(baseDist, neededExplodedDist), t);

        const lerpAlpha = firstFrame || p.explodeImmediate ? 1 : 1 - Math.exp(-elapsed / 145);
        const distDiff = Math.abs(distGoal - currentDist);
        const targetDiff = controls.target.distanceTo(targetGoal);
        if (distDiff > 0.0008 || targetDiff > 0.0008) {
          controls.target.lerp(targetGoal, lerpAlpha);
          const nextDist = THREE.MathUtils.lerp(currentDist, distGoal, lerpAlpha);
          camera.position.copy(controls.target).addScaledVector(viewDir, nextDist);
          if (camera.position.y < 0.08) {
            camera.position.y = 0.08;
          }
        } else if (t <= 0.0005 && (p.explode ?? 0) <= 0.0005 && !p.autoBreathExplode) {
          controls.target.copy(targetGoal);
          camera.position.copy(controls.target).addScaledVector(viewDir, distGoal);
          if (camera.position.y < 0.08) {
            camera.position.y = 0.08;
          }
          explodeFrameActive = false;
        }
      }

      // Gentle ambient turntable spin in Home showcase or Build celebration until user touches it
      const isBuildCompleteSpin = !showcaseMode && mode === 'build' && taskIndex === null;
      if (showcaseMode && !st.userInteractedShowcase) {
        furnitureRoot.rotation.y = Math.sin(showcaseElapsed * 0.00042) * 0.44;
        studioMarks.rotation.y = furnitureRoot.rotation.y;
      } else if (isBuildCompleteSpin && !userMovedCamera) {
        furnitureRoot.rotation.y += (elapsed / 1000) * 0.36;
        studioMarks.rotation.y = furnitureRoot.rotation.y;
      } else if (!showcaseMode && !isBuildCompleteSpin && Math.abs(furnitureRoot.rotation.y) > 0.0005) {
        furnitureRoot.rotation.y = 0;
        studioMarks.rotation.y = 0;
      }

      controls.update();

      // Juicy toy drop-in spring entrance on Home turntable + Wobble test
      let rootY = 0;
      let sx = 1;
      let sy = 1;
      let sz = 1;
      let rz = 0;

      if (showcaseMode) {
        const dt = showcaseElapsed / 1000;
        if (dt < 0.95) {
          if (dt < 0.22) {
            const u = dt / 0.22;
            rootY = (1 - u * u) * 0.22;
            sy = 1 + u * 0.065;
            sx = 1 / Math.sqrt(sy);
            sz = sx;
          } else {
            const b = dt - 0.22;
            if (b >= 0.05 && b < 0.30) {
              const h = (b - 0.05) / 0.25;
              rootY = 4 * h * (1 - h) * 0.044;
            } else if (b >= 0.30 && b < 0.48) {
              const h = (b - 0.30) / 0.18;
              rootY = 4 * h * (1 - h) * 0.012;
            }
            const fadeT = dt > 0.83 ? Math.max(0, (0.95 - dt) / 0.12) : 1;
            const fade = fadeT * fadeT * (3 - 2 * fadeT);
            const squash = Math.sin(b * 16.5) * Math.exp(-b * 4.8) * 0.095 * fade;
            sy = 1 - squash;
            sx = 1 / Math.sqrt(Math.max(0.75, sy));
            sz = sx;
            rz += Math.sin(b * 12.5) * Math.exp(-b * 5.8) * 0.018 * fade;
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
      originPins.visible = false;
      partPins.visible = false;

      if (mode === 'inspect') {
        const effectiveExplode = explodeVal;
        const explodeGain = showcaseMode ? 1.85 : 2.25;
        const explodeLiftY = effectiveExplode > 0.01 ? effectiveExplode * 0.055 : 0;
        const lineOpacityFactor = Math.min(1, Math.max(0, (effectiveExplode - 0.04) / 0.32));
        panelLineMat.opacity = lineOpacityFactor * 0.66;
        hardwareLineMat.opacity = lineOpacityFactor * 0.34;
        const dotScale = Math.min(1, Math.max(0, (effectiveExplode - 0.04) / 0.2));
        let pinIdx = 0;

        const partCount = Math.max(1, currentModel.parts.length);
        const isExplodeExpanding = explodeTweenTo > explodeTweenFrom;
        currentModel.parts.forEach((spec, idx) => {
          const obj = partsMap.get(spec.id);
          if (!obj) return;
          obj.group.visible = true;

          const isSelected = !showcaseMode && p.selectedPartId === spec.id;
          const isHovered = st.hoveredPartId === spec.id;
          const isHighlighted = !showcaseMode && highlightedIds.has(spec.id);
          const isActive = isSelected || isHovered || isHighlighted;
          const popBoost = isSelected ? 0.18 : 0;
          const hardwareBoost = spec.category === 'hardware' ? 1.35 : 1;

          let partExplode = effectiveExplode;
          if (explodeTweenActive) {
            const normIdx = partCount > 1 ? idx / (partCount - 1) : 0;
            const maxStagger = isExplodeExpanding ? 100 : 90;
            const delay = isExplodeExpanding
              ? normIdx * maxStagger
              : (1 - normIdx) * maxStagger;
            const span = Math.max(320, explodeTweenDuration - maxStagger);
            const localRaw = Math.max(0, Math.min(1, (explodeTweenElapsed - delay) / span));
            const localEased = easeOutExpoSoft(localRaw);
            partExplode = Math.max(0, explodeTweenFrom + (explodeTweenTo - explodeTweenFrom) * localEased);
          }

          const effEx = partExplode * explodeGain * hardwareBoost + popBoost;
          const hoverFloatY = partExplode > 0.08 && !p.explodeImmediate
            ? Math.sin(now * 0.0021 + idx * 1.17) * 0.0065 * Math.min(1, partExplode)
            : 0;

          const tx = spec.assembledPos[0] + spec.explodeOffset[0] * effEx;
          let ty =
            spec.assembledPos[1] +
            spec.explodeOffset[1] * effEx +
            explodeLiftY +
            hoverFloatY +
            (isSelected && Math.hypot(...spec.explodeOffset) < 0.05 ? 0.03 : 0);
          if (partExplode > 0.01) {
            ty = Math.max(Math.min(spec.assembledPos[1], 0.012), ty);
          }
          const tz = spec.assembledPos[2] + spec.explodeOffset[2] * effEx;
          position.set(tx, ty, tz);
          targetQuaternion.setFromEuler(stageEuler.set(...spec.assembledRot));

          const startSnap = partTransition.active && partTransition.dir === 'to-inspect'
            ? partTransition.starts.get(spec.id)
            : undefined;
          if (startSnap) {
            const normIdx = partCount > 1 ? 1 - idx / (partCount - 1) : 0;
            const maxStagger = 110;
            const delay = normIdx * maxStagger;
            const span = Math.max(320, partTransition.duration - maxStagger);
            const localT = Math.max(0, Math.min(1, (partTransition.elapsed - delay) / span));
            const eased = easeOutExpoSoft(localT);
            obj.group.position.lerpVectors(startSnap.pos, position, eased);
            obj.group.position.y += Math.sin(Math.PI * eased) * 0.085;
            obj.group.quaternion.slerpQuaternions(startSnap.quat, targetQuaternion, eased);
          } else if (explodeTweenActive || p.explodeImmediate) {
            obj.group.position.copy(position);
            obj.group.quaternion.slerp(targetQuaternion, p.explodeImmediate ? 1 : 1 - Math.exp(-elapsed / 95));
          } else {
            const posAlpha = firstFrame ? 1 : 1 - Math.exp(-elapsed / 85);
            const rotAlpha = firstFrame ? 1 : 1 - Math.exp(-elapsed / 100);
            obj.group.position.lerp(position, posAlpha);
            obj.group.quaternion.slerp(targetQuaternion, rotAlpha);
          }

          stylePartObject(obj, {
            visualStyle: p.visualStyle,
            xray,
            selected: isSelected,
            hovered: isHovered,
            highlighted: isHighlighted,
            activeStep: false,
          });

          if (effectiveExplode > 0.04) {
            const lineMat = isActive
              ? activeLineMat
              : spec.category === 'hardware'
                ? hardwareLineMat
                : panelLineMat;
            updateGuideLine(spec.id, spec.assembledPos, obj.group.position, lineMat);

            if (effectiveExplode > 0.05 && (spec.category !== 'hardware' || isActive)) {
              const movedDist = Math.hypot(
                obj.group.position.x - spec.assembledPos[0],
                obj.group.position.y - spec.assembledPos[1],
                obj.group.position.z - spec.assembledPos[2],
              );
              if (movedDist > 0.025) {
                const s = isActive ? dotScale * 1.2 : dotScale;
                pinScale.set(s, s, s);
                pinPos.set(...spec.assembledPos);
                pinMatrix.compose(pinPos, pinQuat, pinScale);
                originPins.setMatrixAt(pinIdx, pinMatrix);
                pinMatrix.compose(obj.group.position, pinQuat, pinScale);
                partPins.setMatrixAt(pinIdx, pinMatrix);
                pinIdx++;
              }
            }
          }
        });

        if (pinIdx > 0) {
          originPins.count = pinIdx;
          originPins.instanceMatrix.needsUpdate = true;
          originPins.visible = true;
          partPins.count = pinIdx;
          partPins.instanceMatrix.needsUpdate = true;
          partPins.visible = true;
        }
      } else if (mode === 'unpack') {
        const { poses } = getUnpackLayout();
        const totalParts = Math.max(1, partsMap.size);
        let idx = 0;
        for (const [id, obj] of partsMap) {
          const partIdx = idx++;
          const pose = poses.get(id);
          obj.group.visible = Boolean(pose);
          if (!pose) continue;
          position.set(...pose.pos);
          targetQuaternion.setFromEuler(stageEuler.set(...pose.rot));
          const startSnap = partTransition.active && partTransition.dir === 'to-unpack'
            ? partTransition.starts.get(id)
            : undefined;
          if (startSnap) {
            const normIdx = totalParts > 1 ? partIdx / (totalParts - 1) : 0;
            const maxStagger = 120;
            const delay = normIdx * maxStagger;
            const span = Math.max(360, partTransition.duration - maxStagger);
            const localT = Math.max(0, Math.min(1, (partTransition.elapsed - delay) / span));
            const eased = easeOutExpoSoft(localT);
            obj.group.position.lerpVectors(startSnap.pos, position, eased);
            obj.group.position.y += Math.sin(Math.PI * eased) * 0.095;
            obj.group.quaternion.slerpQuaternions(startSnap.quat, targetQuaternion, eased);
          } else {
            const alpha = firstFrame ? 1 : 1 - Math.exp(-elapsed / 115);
            obj.group.position.lerp(position, alpha);
            obj.group.quaternion.slerp(targetQuaternion, alpha);
          }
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

        const isolate = Boolean(stage?.isolateParts);
        currentModel.parts.forEach((spec) => {
          const obj = partsMap.get(spec.id);
          if (!obj) return;
          const override = overrides?.[spec.id];
          const isCurrent = Boolean(stage?.partIds.includes(spec.id)) || (!isolate && spec.stepIndex === stageIndex);
          const isVisible = isolate ? Boolean(override || isCurrent) : isCurrent || spec.stepIndex < guideIndex;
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

        const isolate = Boolean(stage?.isolateParts);
        currentModel.parts.forEach((spec) => {
          const obj = partsMap.get(spec.id);
          if (!obj) return;

          const override = overrides?.[spec.id];
          const base = override?.pos ?? spec.assembledPos;
          const rot = override?.rot ?? spec.assembledRot;
          const approach = override?.approachOffset ?? spec.approachOffset;
          const inTask = activeTask?.partIds.includes(spec.id) ?? false;
          if (isolate && !override && !stage?.partIds.includes(spec.id)) {
            obj.group.visible = false;
            return;
          }

          if (builtSet.has(spec.id) || (isolate && override && !inTask)) {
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

              if (spec.id === activeTask.primaryPartId && spec.category === 'hardware' && stage?.usesAllenKey !== false) {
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

              updateGuideLine(spec.id, base, obj.group.position, buildGuideLineMat);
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
              xray,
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

      // Render the exact endpoint of every staggered part before returning to idle interpolation.
      if (partTransition.active && partTransition.elapsed >= partTransition.duration) partTransition.active = false;

      const impactAge = st.malletHitStart > 0 ? now - st.malletHitStart : Infinity;
      const shake = mode === 'build' && impactAge >= 0 && impactAge < 140
        ? 0.0035 * (1 - impactAge / 140) ** 2 * Math.sin(impactAge * 0.11)
        : 0;
      if (shake) {
        camera.position.x += shake;
        camera.position.y += shake * 0.42;
        camera.updateMatrixWorld();
      }
      // Keep the soft camera-offset fill light ~34° right and slightly above the viewer
      // so dark models keep readable face contrast even when orbited into back-light.
      viewDir.subVectors(camera.position, controls.target);
      if (viewDir.lengthSq() > 1e-6) {
        viewDir.normalize();
        frameRight.crossVectors(worldUp, viewDir);
        if (frameRight.lengthSq() > 1e-6) frameRight.normalize();
        else frameRight.set(1, 0, 0);
        frameUp.crossVectors(viewDir, frameRight).normalize();
        camFillLight.position
          .copy(viewDir)
          .multiplyScalar(2.4)
          .addScaledVector(frameRight, 1.55)
          .addScaledVector(frameUp, 0.95);
      }

      const loupePrimary = p.enableLiveBuildLoupe && macro && activeTask ? partsMap.get(activeTask.primaryPartId)?.group : undefined;
      const liveLoupe = renderLiveLoupe(loupePrimary, activeTask, stage, p.visualStyle === 'line-manual', elapsed);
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
      materials.add(panelLineMat);
      materials.add(hardwareLineMat);
      materials.add(activeLineMat);
      materials.add(buildGuideLineMat);
      materials.forEach((material) => material.dispose());
      scene.remove(hemiLight, keyLight, fillLight, camFillLight);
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
