import * as THREE from 'three';
import type { FurnitureModelDefinition } from '../types/furniture';
import { STUDIO_ENV_INTENSITY, createStudioEnvironment } from './materials';

/**
 * Shared offscreen low-poly 3D thumbnail renderer.
 * Renders every furniture model with unified warm Scandinavian studio lighting,
 * consistent 3/4 isometric framing, and soft tabletop contact shadow —
 * guaranteeing 100% visual consistency between the shelf codex and live 3D turntable.
 */

const THUMB_W = 280;
const THUMB_H = 210;

const thumbCache = new Map<string, string>();

interface QueueItem {
  id: string;
  getModel: () => FurnitureModelDefinition | undefined;
  resolve: (dataUrl: string) => void;
}

const pendingQueue: QueueItem[] = [];
const inflightMap = new Map<string, Promise<string>>();
let rafScheduled = false;

let sharedRenderer: THREE.WebGLRenderer | null = null;
let sharedScene: THREE.Scene | null = null;
let sharedCamera: THREE.PerspectiveCamera | null = null;
let sharedFloor: THREE.Mesh | null = null;
let sharedPedestal: THREE.Mesh | null = null;
let sharedKeyLight: THREE.DirectionalLight | null = null;

function ensureRenderer(): boolean {
  if (typeof window === 'undefined' || typeof document === 'undefined') return false;
  if (sharedRenderer) return true;

  try {
    const renderer = new THREE.WebGLRenderer({
      antialias: true,
      alpha: true,
      preserveDrawingBuffer: true,
      powerPreference: 'high-performance',
    });
    renderer.setPixelRatio(1);
    renderer.setSize(THUMB_W, THUMB_H, false);
    renderer.shadowMap.enabled = true;
    renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.06;

    const scene = new THREE.Scene();
    scene.background = null;
    const studioEnv = createStudioEnvironment(renderer);
    scene.environment = studioEnv.texture;
    scene.environmentIntensity = STUDIO_ENV_INTENSITY;

    const hemi = new THREE.HemisphereLight(0xfffdf7, 0xe8dec9, 1.14);
    scene.add(hemi);

    const key = new THREE.DirectionalLight(0xfff9ee, 0.98);
    key.position.set(2.1, 3.5, 2.4);
    key.castShadow = true;
    key.shadow.mapSize.set(512, 512);
    key.shadow.bias = -0.0006;
    key.shadow.radius = 3;
    scene.add(key);

    const fill = new THREE.DirectionalLight(0xdcebff, 0.54);
    fill.position.set(-2.2, 1.6, -1.6);
    scene.add(fill);

    const camFill = new THREE.DirectionalLight(0xf6f2ea, 0.44);
    camFill.position.set(2.4, 1.8, 1.2);
    scene.add(camFill);

    const floorGeo = new THREE.PlaneGeometry(12, 12);
    const floorMat = new THREE.ShadowMaterial({ opacity: 0.13, color: 0x3b3123 });
    const floor = new THREE.Mesh(floorGeo, floorMat);
    floor.rotation.x = -Math.PI / 2;
    floor.position.y = -0.001;
    floor.receiveShadow = true;
    scene.add(floor);

    // Subtle soft circular coaster shadow-disc matching the main turntable aesthetic
    const discGeo = new THREE.CircleGeometry(1, 36);
    discGeo.rotateX(-Math.PI / 2);
    const discMat = new THREE.MeshBasicMaterial({
      color: 0xe3dac7,
      transparent: true,
      opacity: 0.52,
    });
    const pedestal = new THREE.Mesh(discGeo, discMat);
    pedestal.position.y = -0.002;
    scene.add(pedestal);

    const camera = new THREE.PerspectiveCamera(32, THUMB_W / THUMB_H, 0.05, 30);

    sharedRenderer = renderer;
    sharedScene = scene;
    sharedCamera = camera;
    sharedFloor = floor;
    sharedPedestal = pedestal;
    sharedKeyLight = key;
    return true;
  } catch {
    return false;
  }
}

function disposeObjectTree(root: THREE.Object3D) {
  root.traverse((obj) => {
    const mesh = obj as THREE.Mesh;
    if (mesh.geometry) {
      mesh.geometry.dispose();
    }
    const mat = (mesh as THREE.Mesh).material;
    if (Array.isArray(mat)) {
      mat.forEach((m) => m.dispose());
    } else if (mat) {
      // Note: Do NOT dispose shared CanvasTextures cached in materials.ts
      mat.dispose();
    }
  });
}

function renderModelToDataUrl(model: FurnitureModelDefinition): string {
  if (!ensureRenderer() || !sharedRenderer || !sharedScene || !sharedCamera || !sharedPedestal || !sharedKeyLight) {
    return '';
  }

  const root = new THREE.Group();
  const builtMap = model.buildParts();

  model.parts.forEach((spec) => {
    const built = builtMap.get(spec.id);
    if (!built) return;
    built.group.position.set(...spec.assembledPos);
    built.group.rotation.set(...spec.assembledRot);
    root.add(built.group);
  });

  sharedScene.add(root);
  root.updateMatrixWorld(true);

  const box = new THREE.Box3().setFromObject(root);
  const size = new THREE.Vector3();
  const center = new THREE.Vector3();
  box.getSize(size);
  box.getCenter(center);

  // Guard against empty geometry
  const maxSpan = Math.max(size.x, size.y, size.z, 0.2);
  const footRadius = Math.max(size.x, size.z) * 0.64;

  // Position circular studio coaster cleanly underneath the furniture
  sharedPedestal.scale.set(footRadius, 1, footRadius);
  sharedPedestal.position.set(center.x, box.min.y - 0.002, center.z);
  if (sharedFloor) {
    sharedFloor.position.y = box.min.y - 0.001;
  }

  // Fit shadow frustum tightly around this model
  const shadowExtent = maxSpan * 1.25;
  sharedKeyLight.shadow.camera.left = -shadowExtent;
  sharedKeyLight.shadow.camera.right = shadowExtent;
  sharedKeyLight.shadow.camera.top = shadowExtent;
  sharedKeyLight.shadow.camera.bottom = -shadowExtent;
  sharedKeyLight.shadow.camera.near = 0.2;
  sharedKeyLight.shadow.camera.far = maxSpan * 8;
  sharedKeyLight.position.set(center.x + maxSpan * 1.6, center.y + maxSpan * 2.4, center.z + maxSpan * 1.9);
  sharedKeyLight.target.position.copy(center);
  sharedKeyLight.target.updateMatrixWorld();
  sharedKeyLight.shadow.camera.updateProjectionMatrix();

  // Compute exact camera distance for clean 3/4 isometric cozy framing
  const fovRad = THREE.MathUtils.degToRad(sharedCamera.fov);
  const aspect = THUMB_W / THUMB_H;
  const az = THREE.MathUtils.degToRad(34);
  const el = THREE.MathUtils.degToRad(21);
  const dir = new THREE.Vector3(
    Math.sin(az) * Math.cos(el),
    Math.sin(el),
    Math.cos(az) * Math.cos(el),
  ).normalize();

  // Project bounding-box corners onto camera right/up axes for tight zero-clipping fit
  const right = new THREE.Vector3().crossVectors(new THREE.Vector3(0, 1, 0), dir).normalize();
  const up = new THREE.Vector3().crossVectors(dir, right).normalize();

  let maxH = 0;
  let maxW = 0;
  let maxDepth = 0;
  for (const sx of [-0.5, 0.5]) {
    for (const sy of [-0.5, 0.5]) {
      for (const sz of [-0.5, 0.5]) {
        const corner = new THREE.Vector3(size.x * sx, size.y * sy, size.z * sz);
        maxW = Math.max(maxW, Math.abs(corner.dot(right)));
        maxH = Math.max(maxH, Math.abs(corner.dot(up)));
        maxDepth = Math.max(maxDepth, Math.abs(corner.dot(dir)));
      }
    }
  }

  const padding = 1.22;
  const distV = (maxH * padding) / Math.tan(fovRad / 2);
  const distH = (maxW * padding) / (Math.tan(fovRad / 2) * aspect);
  const distance = Math.max(distV, distH) + maxDepth * 0.65;

  const target = new THREE.Vector3(center.x, center.y - size.y * 0.02, center.z);
  sharedCamera.position.copy(target).addScaledVector(dir, distance);
  sharedCamera.lookAt(target);
  sharedCamera.updateProjectionMatrix();

  sharedRenderer.render(sharedScene, sharedCamera);
  let url = '';
  try {
    url = sharedRenderer.domElement.toDataURL('image/webp', 0.88);
    if (!url.startsWith('data:image/webp')) {
      url = sharedRenderer.domElement.toDataURL('image/png');
    }
  } catch {
    url = '';
  }

  sharedScene.remove(root);
  disposeObjectTree(root);
  return url;
}

function flushBatch() {
  rafScheduled = false;
  // Render up to 2 thumbnails per animation frame to keep UI silky 60fps
  const budget = 2;
  for (let i = 0; i < budget && pendingQueue.length > 0; i++) {
    const job = pendingQueue.shift()!;
    const cached = thumbCache.get(job.id);
    if (cached) {
      job.resolve(cached);
      continue;
    }
    const model = job.getModel();
    const url = model ? renderModelToDataUrl(model) : '';
    if (url) thumbCache.set(job.id, url);
    inflightMap.delete(job.id);
    job.resolve(url);
  }
  if (pendingQueue.length > 0 && !rafScheduled) {
    rafScheduled = true;
    requestAnimationFrame(flushBatch);
  }
}

export function getCachedModelThumbnail(id: string): string | undefined {
  return thumbCache.get(id);
}

export function requestModelThumbnail(
  id: string,
  getModel: () => FurnitureModelDefinition | Promise<FurnitureModelDefinition | undefined> | undefined,
): Promise<string> {
  const existing = thumbCache.get(id);
  if (existing) return Promise.resolve(existing);

  const inflight = inflightMap.get(id);
  if (inflight) return inflight;

  const promise = new Promise<string>((resolve) => {
    const enqueue = (resolvedModel: FurnitureModelDefinition | undefined) => {
      pendingQueue.push({ id, getModel: () => resolvedModel, resolve });
      if (!rafScheduled) {
        rafScheduled = true;
        requestAnimationFrame(flushBatch);
      }
    };
    const maybeModel = getModel();
    if (maybeModel && typeof (maybeModel as Promise<FurnitureModelDefinition | undefined>).then === 'function') {
      (maybeModel as Promise<FurnitureModelDefinition | undefined>)
        .then(enqueue)
        .catch(() => {
          inflightMap.delete(id);
          resolve('');
        });
    } else {
      enqueue(maybeModel as FurnitureModelDefinition | undefined);
    }
  });
  inflightMap.set(id, promise);
  return promise;
}
