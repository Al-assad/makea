import * as THREE from 'three';
import type { BuiltPartObject, FinishTone, VisualStyle } from '../types/furniture';

// Neutral albedo patterns let highlights and custom model tints show through.
const textureCache = new Map<StudioSurfaceKey, THREE.CanvasTexture>();
const tile = 256;
const tau = 2 * Math.PI;

type Pattern = 'grain' | 'pine' | 'bamboo' | 'flutes' | 'eggshell' | 'brush' | 'weave' | 'frost' | 'rubber';
type SurfaceSpec = readonly [color: number, roughness: number, metalness: number, pattern: Pattern];

const surfaces = {
  birch: [0xe9d7b9, .79, .01, 'grain'],
  birchLight: [0xf0dfc3, .76, .01, 'grain'],
  oak: [0xd9bb8c, .77, .01, 'grain'],
  pine: [0xe8c18a, .8, .01, 'pine'],
  walnut: [0x885c46, .75, .01, 'grain'],
  blackBrown: [0x483a34, .77, .01, 'grain'],
  bamboo: [0xdfbc7b, .74, .01, 'bamboo'],
  matteWhite: [0xf4f1e9, .74, .02, 'eggshell'],
  matteWarmGrey: [0xdad5c9, .77, .02, 'eggshell'],
  matteSage: [0xbccdbd, .78, .02, 'eggshell'],
  matteCharcoal: [0x424447, .76, .04, 'eggshell'],
  ikeaBlue: [0x527aa0, .72, .03, 'eggshell'],
  terracotta: [0xc58169, .84, .01, 'eggshell'],
  steel: [0xbac2c6, .49, .52, 'brush'],
  metal: [0x98a4af, .43, .53, 'brush'],
  dowel: [0xd6b182, .86, 0, 'flutes'],
  linen: [0xe5d9c4, .96, 0, 'weave'],
  glass: [0xd7e7e5, .42, .06, 'frost'],
  rubber: [0x49494a, .95, 0, 'rubber'],
  darkHole: [0x655546, .91, 0, 'grain'],
  socket: [0x39414a, .73, .2, 'brush'],
  plasticLight: [0xdedbd3, .65, .02, 'eggshell'],
} as const satisfies Record<string, SurfaceSpec>;

export interface StudioMaterialPalette extends Record<keyof typeof surfaces, THREE.MeshStandardMaterial> {
  edge: THREE.LineBasicMaterial;
}
export type StudioSurfaceKey = Exclude<keyof StudioMaterialPalette, 'edge'>;

const toneKeys: Record<FinishTone, StudioSurfaceKey> = {
  birch: 'birch', pine: 'pine', oak: 'oak', walnut: 'walnut', 'black-brown': 'blackBrown',
  bamboo: 'bamboo', white: 'matteWhite', 'warm-grey': 'matteWarmGrey', sage: 'matteSage',
  'ikea-blue': 'ikeaBlue', terracotta: 'terracotta', charcoal: 'matteCharcoal', steel: 'steel', linen: 'linen',
};

export function finishToneToSurfaceKey(tone: FinishTone): StudioSurfaceKey {
  return toneKeys[tone];
}

function surfaceTexture(key: StudioSurfaceKey) {
  const cached = textureCache.get(key);
  if (cached) return cached;
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = tile;
  const ctx = canvas.getContext('2d')!;
  const [color, , , pattern] = surfaces[key];
  let seed: number = color;
  const random = () => {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
    return seed / 4294967296;
  };

  ctx.fillStyle = '#faf8f4';
  ctx.fillRect(0, 0, tile, tile);
  ctx.strokeStyle = ctx.fillStyle = '#715642';
  if (pattern === 'grain' || pattern === 'pine' || pattern === 'bamboo') {
    const straight = key === 'walnut' || key === 'blackBrown' || pattern === 'bamboo';
    for (let i = 0; i < 58; i++) {
      const row = random() * tile;
      const phase = random() * tau;
      const amplitude = straight ? .8 : 2 + random() * 3;
      ctx.lineWidth = .6 + random() * 2.1;
      ctx.globalAlpha = .045 + random() * .095;
      // Repeat the wandering grain across both edges of the tile.
      for (const offset of [-tile, 0, tile]) {
        ctx.beginPath();
        for (let x = 0; x <= tile; x += 8) {
          const y = row + offset + amplitude * Math.sin(tau * x / tile + phase);
          if (x === 0) ctx.moveTo(x, y);
          else ctx.lineTo(x, y);
        }
        ctx.stroke();
      }
    }
    if (pattern === 'pine') {
      for (const [x, y] of [[70, 80], [182, 190]]) {
        for (let r = 1; r <= 4; r++) {
          ctx.globalAlpha = .16 - .018 * r;
          ctx.beginPath();
          ctx.ellipse(x + r, y, r * 6, r * 1.45, -.08, 0, tau);
          ctx.stroke();
        }
      }
    }
    if (pattern === 'bamboo') {
      for (let row = 0; row < tile; row += 32) {
        ctx.globalAlpha = .035 + random() * .055;
        ctx.fillRect(0, row, tile, 32);
        ctx.globalAlpha = .13;
        ctx.fillRect(0, row, tile, 1.2);
        const joint = 12 + random() * 225;
        ctx.beginPath();
        ctx.moveTo(joint, row);
        ctx.quadraticCurveTo(joint + 4, row + 16, joint, row + 32);
        ctx.stroke();
      }
    }
  } else if (pattern === 'weave') {
    // Alternate which thread passes over the other at each crossing.
    for (let row = 0; row < tile; row += 8) {
      ctx.globalAlpha = .11;
      ctx.fillRect(0, row, tile, 2);
      ctx.fillRect(row, 0, 2, tile);
      ctx.globalAlpha = .48;
      ctx.fillStyle = '#fffcf6';
      for (let x = row % 16; x < tile; x += 16) ctx.fillRect(x, row, 4, 2);
      ctx.fillStyle = '#715642';
    }
  } else if (pattern === 'brush' || pattern === 'flutes') {
    const fluted = pattern === 'flutes';
    for (let i = 0; i < tile; i += fluted ? 16 : 2) {
      ctx.globalAlpha = fluted ? .22 : .03 + random() * .08;
      if (fluted) ctx.fillRect(i, 0, 2.5, tile);
      else ctx.fillRect(0, i, tile, .5 + random());
    }
  } else {
    // Soft pools of light in frosted glass; tiny rounded flecks in baked paint.
    const frosted = pattern === 'frost';
    const count = frosted ? 22 : 1000;
    for (let i = 0; i < count; i++) {
      const x = random() * tile, y = random() * tile;
      const r = frosted ? 12 + random() * 28 : .6 + random() * 1.15;
      ctx.globalAlpha = pattern === 'rubber' ? .14 : frosted ? .045 : .085;
      // Draw wrapped copies only where a mark crosses a seam.
      for (let dx = x + r > tile ? -tile : 0; dx <= (x < r ? tile : 0); dx += tile) {
        for (let dy = y + r > tile ? -tile : 0; dy <= (y < r ? tile : 0); dy += tile) {
          const cx = x + dx, cy = y + dy;
          if (frosted) {
            const glaze = ctx.createRadialGradient(cx, cy, 0, cx, cy, r);
            glaze.addColorStop(0, '#719393');
            glaze.addColorStop(1, 'rgba(113,147,147,0)');
            ctx.fillStyle = glaze;
          }
          ctx.beginPath();
          ctx.ellipse(cx, cy, r, frosted ? r : r * .72, 0, 0, tau);
          ctx.fill();
        }
      }
    }
  }
  const texture = new THREE.CanvasTexture(canvas);
  texture.name = key;
  texture.wrapS = texture.wrapT = THREE.RepeatWrapping;
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.anisotropy = 4;
  textureCache.set(key, texture);
  return texture;
}

export function getBirchTexture() { return surfaceTexture('birch'); }
export function getOakTexture() { return surfaceTexture('oak'); }

function surfaceMaterial(key: StudioSurfaceKey) {
  const [color, roughness, metalness] = surfaces[key];
  const glass = key === 'glass';
  return new THREE.MeshStandardMaterial({
    name: key, color, roughness, metalness, map: surfaceTexture(key),
    transparent: glass, opacity: glass ? .42 : 1, depthWrite: !glass,
  });
}

export function createStudioMaterialPalette(): StudioMaterialPalette {
  const materials = {} as Record<StudioSurfaceKey, THREE.MeshStandardMaterial>;
  for (const key of Object.keys(surfaces) as StudioSurfaceKey[]) materials[key] = surfaceMaterial(key);
  return {
    ...materials,
    edge: new THREE.LineBasicMaterial({ color: 0x4b4237, transparent: true, opacity: .26 }),
  };
}

/** Create a rounded rectangle 2D shape centered at (0, 0) */
export function createRoundedRectShape(w: number, h: number, r: number): THREE.Shape {
  const s = new THREE.Shape();
  const hw = w / 2;
  const hh = h / 2;
  const rr = Math.min(r, hw, hh);
  s.moveTo(-hw + rr, -hh);
  s.lineTo(hw - rr, -hh);
  s.quadraticCurveTo(hw, -hh, hw, -hh + rr);
  s.lineTo(hw, hh - rr);
  s.quadraticCurveTo(hw, hh, hw - rr, hh);
  s.lineTo(-hw + rr, hh);
  s.quadraticCurveTo(-hw, hh, -hw, hh - rr);
  s.lineTo(-hw, -hh + rr);
  s.quadraticCurveTo(-hw, -hh, -hw + rr, -hh);
  return s;
}

/** Create a clean beveled wooden board along X (width), Y (height), Z (depth) */
export function createBeveledBoard(
  w: number,
  h: number,
  d: number,
  cornerRadius = 0.004,
  bevel = 0.002,
): THREE.BufferGeometry {
  const shape = createRoundedRectShape(w - bevel * 2, d - bevel * 2, cornerRadius);
  const innerH = Math.max(0.002, h - bevel * 2);
  const geo = new THREE.ExtrudeGeometry(shape, {
    depth: innerH,
    bevelEnabled: true,
    bevelThickness: bevel,
    bevelSize: bevel,
    bevelSegments: 2,
    curveSegments: 14,
  });
  geo.translate(0, 0, -innerH / 2);
  geo.rotateX(-Math.PI / 2);
  geo.computeVertexNormals();
  return geo;
}

/** Create realistic hex socket screw aligned along +Y (head at Y=0, shaft going +Y) */
export function createHexScrewGroup(
  shaftLength: number,
  metalMat: THREE.MeshStandardMaterial,
  socketMat: THREE.MeshStandardMaterial,
  edgeMat: THREE.LineBasicMaterial,
  headRadius = 0.0062,
) {
  const group = new THREE.Group();
  const meshes: THREE.Mesh[] = [];
  const edges: THREE.LineSegments[] = [];

  const headGeo = new THREE.CylinderGeometry(headRadius, headRadius * 0.9, 0.0036, 18);
  const head = new THREE.Mesh(headGeo, metalMat.clone());
  head.castShadow = true;
  group.add(head);
  meshes.push(head);

  const headEdge = new THREE.LineSegments(new THREE.EdgesGeometry(headGeo, 35), edgeMat.clone());
  group.add(headEdge);
  edges.push(headEdge);

  const hexGeo = new THREE.CylinderGeometry(headRadius * 0.5, headRadius * 0.5, 0.001, 6);
  const hex = new THREE.Mesh(hexGeo, socketMat.clone());
  hex.position.y = -0.0016;
  group.add(hex);
  meshes.push(hex);

  const shaftGeo = new THREE.CylinderGeometry(0.0029, 0.0027, shaftLength, 14);
  const shaft = new THREE.Mesh(shaftGeo, metalMat.clone());
  shaft.position.y = shaftLength / 2 + 0.0015;
  group.add(shaft);
  meshes.push(shaft);

  for (let i = 0; i < 4; i++) {
    const ringGeo = new THREE.TorusGeometry(0.0031, 0.00055, 6, 14);
    ringGeo.rotateX(Math.PI / 2);
    const ring = new THREE.Mesh(ringGeo, metalMat.clone());
    ring.position.y = shaftLength * 0.52 + i * 0.0042;
    group.add(ring);
    meshes.push(ring);
  }

  return { group, meshes, edges };
}

/** Create double-ended hanger bolt (e.g. LACK #104321) centered at origin along Y */
export function createDoubleEndedBoltGroup(
  length: number,
  metalMat: THREE.MeshStandardMaterial,
  edgeMat: THREE.LineBasicMaterial,
) {
  const group = new THREE.Group();
  const meshes: THREE.Mesh[] = [];
  const edges: THREE.LineSegments[] = [];

  const shaftGeo = new THREE.CylinderGeometry(0.0038, 0.0038, length, 14);
  const shaft = new THREE.Mesh(shaftGeo, metalMat.clone());
  shaft.castShadow = true;
  group.add(shaft);
  meshes.push(shaft);

  const line = new THREE.LineSegments(new THREE.EdgesGeometry(shaftGeo, 30), edgeMat.clone());
  group.add(line);
  edges.push(line);

  // Center collar + dual thread rings at both ends
  const collarGeo = new THREE.CylinderGeometry(0.0046, 0.0046, 0.006, 6);
  const collar = new THREE.Mesh(collarGeo, metalMat.clone());
  group.add(collar);
  meshes.push(collar);

  [-1, 1].forEach((dir) => {
    for (let i = 0; i < 4; i++) {
      const ringGeo = new THREE.TorusGeometry(0.0042, 0.00065, 6, 14);
      ringGeo.rotateX(Math.PI / 2);
      const ring = new THREE.Mesh(ringGeo, metalMat.clone());
      ring.position.y = dir * (length * 0.22 + i * 0.005);
      group.add(ring);
      meshes.push(ring);
    }
  });

  return { group, meshes, edges };
}

/** Create wooden dowel (#101350) centered at origin along Y */
export function createDowelGroup(
  dowelMat: THREE.MeshStandardMaterial,
  edgeMat: THREE.LineBasicMaterial,
  length = 0.032,
  radius = 0.0042,
) {
  const group = new THREE.Group();
  const meshes: THREE.Mesh[] = [];
  const edges: THREE.LineSegments[] = [];

  const geo = new THREE.CylinderGeometry(radius, radius, length, 16);
  const mesh = new THREE.Mesh(geo, dowelMat.clone());
  mesh.castShadow = true;
  group.add(mesh);
  meshes.push(mesh);

  const line = new THREE.LineSegments(new THREE.EdgesGeometry(geo, 30), edgeMat.clone());
  group.add(line);
  edges.push(line);

  return { group, meshes, edges };
}

/** Face at Y=0, barrel recessed along -Y, ready to receive the screwdriver. */
export function createCamLockGroup(
  metalMat: THREE.MeshStandardMaterial,
  socketMat: THREE.MeshStandardMaterial,
  edgeMat: THREE.LineBasicMaterial,
  radius = .0075,
) {
  const face = new THREE.Shape();
  face.absarc(0, 0, radius, 0, tau, false);
  // Both cutouts expose the dark socket floor beneath the metal face.
  const cutout = (points: number[][]) => {
    const hole = new THREE.Path();
    points.forEach(([x, y], i) => {
      if (i === 0) hole.moveTo(x * radius, y * radius);
      else hole.lineTo(x * radius, y * radius);
    });
    hole.closePath();
    face.holes.push(hole);
  };
  const a = .11, b = .46;
  cutout([[-a,b],[a,b],[a,a],[b,a],[b,-a],[a,-a],[a,-b],[-a,-b],[-a,-a],[-b,-a],[-b,a],[-a,a]]);
  cutout([[-.22,.56],[0,.88],[.22,.56]]);
  const faceGeo = new THREE.ExtrudeGeometry(face, {
    depth: radius * .12, bevelEnabled: false, curveSegments: 12,
  });
  faceGeo.rotateX(-Math.PI / 2);
  faceGeo.translate(0, -radius * .12, 0);
  const cap = new THREE.Mesh(faceGeo, metalMat.clone());
  const barrel = new THREE.Mesh(new THREE.CylinderGeometry(radius, radius * .91, radius * .9, 24), metalMat.clone());
  barrel.position.y = -radius * .59;
  const floor = new THREE.Mesh(new THREE.CylinderGeometry(radius * .99, radius * .99, radius * .04, 24), socketMat.clone());
  floor.position.y = -radius * .14;
  const outline = new THREE.LineSegments(new THREE.EdgesGeometry(faceGeo, 30), edgeMat.clone());
  const group = new THREE.Group();
  const meshes = [barrel, floor, cap];
  for (const mesh of meshes) mesh.castShadow = true;
  group.add(...meshes, outline);
  return { group, meshes, edges: [outline] };
}

/** Revolve a measured silhouette around Y; shallow facets catch the studio lights. */
function turnedGeometry(profile: [radius: number, height: number][], sides: number) {
  return new THREE.LatheGeometry(profile.map(([r, y]) => new THREE.Vector2(r, y)), sides);
}

function outlinedToolPiece(geometry: THREE.BufferGeometry, material: THREE.MeshStandardMaterial, edge: THREE.LineBasicMaterial) {
  const mesh = new THREE.Mesh(geometry, material);
  mesh.add(new THREE.LineSegments(new THREE.EdgesGeometry(geometry, 37), edge));
  mesh.castShadow = true;
  return mesh;
}

export function createWoodenMalletObject(): THREE.Group {
  const group = new THREE.Group();
  const edge = new THREE.LineBasicMaterial({ color: 0x73563e, transparent: true, opacity: .34 });
  const head = turnedGeometry([[0,-.039],[.024,-.039],[.028,-.035],[.03,-.017],
    [.03,.017],[.028,.035],[.024,.039],[0,.039]], 12);
  const grip = turnedGeometry([[0,.018],[.009,.018],[.007,.043],[.008,.089],
    [.011,.126],[.01,.141],[.007,.144],[0,.144]], 10);
  grip.rotateZ(-Math.PI / 2);
  group.add(outlinedToolPiece(head, surfaceMaterial('birch'), edge), outlinedToolPiece(grip, surfaceMaterial('oak'), edge));
  return group;
}

export function createScrewdriverObject(): THREE.Group {
  const group = new THREE.Group();
  const edge = new THREE.LineBasicMaterial({ color: 0x364650, transparent: true, opacity: .35 });
  const metal = surfaceMaterial('metal');
  const grip = turnedGeometry([[0,.056],[.007,.056],[.009,.059],[.008,.066],
    [.012,.078],[.012,.112],[.009,.12],[.006,.122],[0,.122]], 10);
  const shaft = turnedGeometry([[0,.005],[.0022,.005],[.0028,.012],[.0028,.059],[0,.059]], 10);
  const band = turnedGeometry([[.0086,.059],[.0094,.06],[.0094,.063],[.0085,.064]], 10);
  const yellow = surfaceMaterial('plasticLight');
  yellow.color.setHex(0xe5b744);
  group.add(outlinedToolPiece(grip, surfaceMaterial('ikeaBlue'), edge), outlinedToolPiece(band, yellow, edge),
    outlinedToolPiece(shaft, metal, edge));
  // Two intersecting tapered blades make a Phillips point with its tip at the origin.
  for (const angle of [0, Math.PI / 2]) {
    const blade = new THREE.ConeGeometry(.0032, .008, 4);
    blade.scale(1, 1, .34);
    blade.rotateZ(Math.PI);
    blade.rotateY(angle);
    blade.translate(0, .004, 0);
    group.add(outlinedToolPiece(blade, metal, edge));
  }
  return group;
}

/** Create iconic IKEA #100092 L-shaped Allen key for tightening animations */
export function createAllenKeyObject(): THREE.Group {
  const group = new THREE.Group();
  const mat = new THREE.MeshStandardMaterial({
    color: 0x6f7b8a,
    map: surfaceTexture('metal'),
    roughness: 0.42,
    metalness: 0.55,
  });
  const edgeMat = new THREE.LineBasicMaterial({
    color: 0x2a313a,
    transparent: true,
    opacity: 0.45,
  });

  const shortGeo = new THREE.CylinderGeometry(0.0024, 0.0024, 0.022, 6);
  const shortMesh = new THREE.Mesh(shortGeo, mat);
  shortMesh.position.y = -0.011;
  group.add(shortMesh);
  shortMesh.add(new THREE.LineSegments(new THREE.EdgesGeometry(shortGeo, 25), edgeMat));

  const longGeo = new THREE.CylinderGeometry(0.0024, 0.0024, 0.072, 6);
  longGeo.rotateZ(Math.PI / 2);
  const longMesh = new THREE.Mesh(longGeo, mat);
  longMesh.position.set(0.036, -0.022, 0);
  group.add(longMesh);
  const longEdges = new THREE.LineSegments(new THREE.EdgesGeometry(longGeo, 25), edgeMat);
  longEdges.position.copy(longMesh.position);
  group.add(longEdges);

  const bendGeo = new THREE.SphereGeometry(0.0026, 8, 8);
  const bend = new THREE.Mesh(bendGeo, mat);
  bend.position.set(0, -0.022, 0);
  group.add(bend);

  return group;
}

export const STUDIO_ENV_INTENSITY = 0.34;

export interface StudioEnvironmentHandle {
  texture: THREE.Texture;
  dispose: () => void;
}

/**
 * Lightweight procedural warm Scandinavian softbox environment.
 * Supplies gentle matte fill and grazing sheen so dark/metallic surfaces never reflect pitch-black void.
 */
export function createStudioEnvironment(renderer: THREE.WebGLRenderer): StudioEnvironmentHandle {
  const pmrem = new THREE.PMREMGenerator(renderer);
  const envScene = new THREE.Scene();
  const disposables: (THREE.BufferGeometry | THREE.Material)[] = [];

  const addPanel = (
    colorHex: number,
    intensity: number,
    size: [number, number],
    pos: [number, number, number],
    lookAt: [number, number, number] = [0, 0, 0],
  ) => {
    const geo = new THREE.PlaneGeometry(size[0], size[1]);
    const color = new THREE.Color(colorHex).multiplyScalar(intensity);
    const mat = new THREE.MeshBasicMaterial({ color, side: THREE.DoubleSide });
    const mesh = new THREE.Mesh(geo, mat);
    mesh.position.set(...pos);
    mesh.lookAt(...lookAt);
    envScene.add(mesh);
    disposables.push(geo, mat);
  };

  // Warm paper-toned studio shell so every direction has soft ambient bounce.
  const shellGeo = new THREE.BoxGeometry(12, 9, 12);
  const shellMat = new THREE.MeshBasicMaterial({
    color: new THREE.Color(0xeae4d8).multiplyScalar(0.84),
    side: THREE.BackSide,
  });
  envScene.add(new THREE.Mesh(shellGeo, shellMat));
  disposables.push(shellGeo, shellMat);

  // Broad overhead skylight & tabletop bounce.
  addPanel(0xfffaf0, 1.5, [7.5, 7.5], [0, 4.1, 0]);
  addPanel(0xe5dbc8, 0.92, [9.5, 9.5], [0, -3.9, 0]);
  // Key, fill, and gentle front-left wrap softboxes matching our studio light rig.
  addPanel(0xfff7ea, 1.85, [4.8, 3.8], [3.4, 2.3, 3.2]);
  addPanel(0xeef4fb, 1.25, [5.2, 3.8], [-3.6, 1.6, -2.5]);
  addPanel(0xf7f2e8, 1.08, [4.2, 3.2], [-3.5, 1.2, 2.4]);

  const renderTarget = pmrem.fromScene(envScene, 0.045);
  for (const item of disposables) item.dispose();
  pmrem.dispose();

  return {
    texture: renderTarget.texture,
    dispose: () => renderTarget.dispose(),
  };
}

const baseSurfaceStates = new WeakMap<THREE.Mesh, {
  opacity: number; transparent: boolean; depthWrite: boolean; roughness: number; metalness: number;
  sheen: number | null;
  polygonOffset: boolean; polygonOffsetFactor: number; polygonOffsetUnits: number;
}>();

const baseEdgeStates = new WeakMap<THREE.LineSegments, {
  color: number; opacity: number;
}>();

const rgbScratch = { r: 0, g: 0, b: 0 };
const calibratedMaterials = new WeakSet<THREE.MeshStandardMaterial>();
const darkSheenUniforms = new WeakMap<THREE.MeshStandardMaterial, { value: number; base: number }>();

function srgbLuma(color: THREE.Color): number {
  color.getRGB(rgbScratch, THREE.SRGBColorSpace);
  return 0.2126 * rgbScratch.r + 0.7152 * rgbScratch.g + 0.0722 * rgbScratch.b;
}

function attachDarkBevelSheen(mat: THREE.MeshStandardMaterial, calibratedLuma: number) {
  if (calibratedLuma >= 0.33 || darkSheenUniforms.has(mat)) return;
  const base = THREE.MathUtils.clamp((0.33 - calibratedLuma) / 0.11, 0, 1);
  const uniform = { value: base, base };
  darkSheenUniforms.set(mat, uniform);
  const prevCompile = mat.onBeforeCompile;
  mat.customProgramCacheKey = () => 'makea-dark-bevel-v1';
  mat.onBeforeCompile = (shader, renderer) => {
    prevCompile?.call(mat, shader, renderer);
    shader.uniforms.uDarkSheen = uniform;
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', '#include <common>\nuniform float uDarkSheen;')
      .replace(
        '#include <opaque_fragment>',
        `if (uDarkSheen > 0.001) {
          float makeaNdv = clamp(abs(dot(normalize(geometryNormal), normalize(geometryViewDir))), 0.0, 1.0);
          float makeaRim = pow(1.0 - makeaNdv, 2.6);
          float makeaBevel = smoothstep(0.14, 0.55, length(fwidth(geometryNormal)));
          outgoingLight += vec3(0.95, 0.92, 0.87) * (makeaBevel * 0.085 + makeaRim * 0.075) * uDarkSheen;
        }
        #include <opaque_fragment>`,
      );
  };
  mat.needsUpdate = true;
}

/**
 * Calibrate very dark surfaces into MAKEA's warm matte charcoal range so black
 * furniture keeps crisp form and powder-coated texture instead of crushing to void.
 */
function calibrateDarkSurface(mat: THREE.MeshStandardMaterial): number {
  if (calibratedMaterials.has(mat)) return srgbLuma(mat.color);
  calibratedMaterials.add(mat);

  const origLuma = srgbLuma(mat.color);
  const knee = 0.37;
  if (origLuma < knee) {
    const { r, g, b } = rgbScratch;
    const s = 1 - origLuma / knee;
    const targetLuma = origLuma + 0.17 * s * s;
    const delta = targetLuma - origLuma;
    const scale = origLuma > 1e-4 ? targetLuma / origLuma : 1;
    mat.color.setRGB(
      Math.min(1, 0.55 * (r + delta * 1.01) + 0.45 * (r * scale)),
      Math.min(1, 0.55 * (g + delta * 1.00) + 0.45 * (g * scale)),
      Math.min(1, 0.55 * (b + delta * 0.985) + 0.45 * (b * scale)),
      THREE.SRGBColorSpace,
    );
  }

  // Dark IKEA steel is powder-coated paint over metal; tame excessive metalness so diffuse form reads cleanly.
  if (origLuma < 0.35 && mat.metalness > 0.16) {
    const weight = THREE.MathUtils.clamp((0.35 - origLuma) / 0.07, 0, 1);
    const coatedMetal = 0.14 + (mat.metalness - 0.14) * 0.12;
    mat.metalness = THREE.MathUtils.lerp(mat.metalness, coatedMetal, weight);
    if (mat.roughness < 0.44) {
      mat.roughness = THREE.MathUtils.lerp(mat.roughness, 0.44, weight * 0.85);
    }
  }

  const finalLuma = srgbLuma(mat.color);
  attachDarkBevelSheen(mat, finalLuma);
  return finalLuma;
}

function defaultStudioEdgeStyle(surfaceLuma: number): { color: number; opacity: number } {
  if (surfaceLuma < 0.31) {
    const darkness = THREE.MathUtils.clamp((0.31 - surfaceLuma) / 0.09, 0, 1);
    return {
      color: 0xc2bcb2,
      opacity: 0.15 + 0.10 * darkness,
    };
  }
  const transition = THREE.MathUtils.clamp((surfaceLuma - 0.31) / 0.05, 0, 1);
  return {
    color: 0x4b4237,
    opacity: 0.18 + 0.08 * transition,
  };
}

function baseSurfaceState(mesh: THREE.Mesh, mat: THREE.MeshStandardMaterial) {
  let state = baseSurfaceStates.get(mesh);
  if (!state) {
    const { opacity, transparent, depthWrite, roughness, metalness, polygonOffset, polygonOffsetFactor, polygonOffsetUnits } = mat;
    const sheen = 'sheen' in mat && typeof (mat as THREE.MeshPhysicalMaterial).sheen === 'number'
      ? (mat as THREE.MeshPhysicalMaterial).sheen
      : null;
    state = { opacity, transparent, depthWrite, roughness, metalness, sheen, polygonOffset, polygonOffsetFactor, polygonOffsetUnits };
    baseSurfaceStates.set(mesh, state);
  }
  return state;
}

/** Helper to finalize a BuiltPartObject with metadata & base color/map snapshots */
export function finalizeBuiltPart(
  id: string,
  built: { group: THREE.Group; meshes: THREE.Mesh[]; edges: THREE.LineSegments[] },
  isWood: boolean,
  isDowel = false,
): BuiltPartObject {
  built.group.name = id;
  built.group.userData.partId = id;
  const baseColors = new Map<THREE.Mesh, number>();
  const baseMaps = new Map<THREE.Mesh, THREE.Texture | null>();
  const meshLumas = new Map<THREE.Mesh, number>();
  built.meshes.forEach((m) => {
    m.userData.partId = id;
    const mat = m.material as THREE.MeshStandardMaterial;
    const calibratedLuma = calibrateDarkSurface(mat);
    meshLumas.set(m, calibratedLuma);
    baseSurfaceState(m, mat);
    baseColors.set(m, mat.color.getHex());
    baseMaps.set(m, mat.map ?? null);
  });

  const seenEdgeMats = new Set<THREE.Material>();
  built.edges.forEach((edge, idx) => {
    const pairedMesh = edge.parent instanceof THREE.Mesh
      ? edge.parent
      : built.edges.length === built.meshes.length
        ? built.meshes[idx]
        : built.meshes[0];
    const luma = pairedMesh ? (meshLumas.get(pairedMesh) ?? 0.5) : 0.5;
    // RoundedBoxGeometry (seg=2) bevels fall under high EdgesGeometry thresholds (38-42°),
    // leaving dark steel beams with zero structural lines; recover crisp bevel edges at 20°.
    const posAttr = edge.geometry.getAttribute('position');
    if (luma < 0.33 && pairedMesh && (!posAttr || posAttr.count === 0)) {
      const recovered = new THREE.EdgesGeometry(pairedMesh.geometry, 20);
      const count = recovered.getAttribute('position')?.count ?? 0;
      if (count > 0 && count <= 900) {
        edge.geometry.dispose();
        edge.geometry = recovered;
      } else {
        recovered.dispose();
      }
    }
    const style = defaultStudioEdgeStyle(luma);
    let line = edge.material as THREE.LineBasicMaterial;
    if (seenEdgeMats.has(line)) {
      line = line.clone();
      edge.material = line;
    }
    seenEdgeMats.add(line);
    line.color.setHex(style.color);
    line.transparent = true;
    line.opacity = 0;
    edge.visible = false;
    baseEdgeStates.set(edge, style);
  });

  return {
    id,
    group: built.group,
    meshes: built.meshes,
    edges: built.edges,
    baseColors,
    baseMaps,
    isWood,
    isDowel,
  };
}

/** Apply visual style, x-ray transparency, and selection/hover highlights to any part */
export function stylePartObject(
  part: BuiltPartObject,
  opts: {
    visualStyle: VisualStyle;
    xray: boolean;
    selected: boolean;
    hovered: boolean;
    highlighted?: boolean;
    activeStep: boolean;
    ghost?: boolean;
    ghostAligned?: boolean;
    dimmed?: boolean;
    isHardware?: boolean;
  },
) {
  const { visualStyle, xray, selected, hovered, highlighted, activeStep, ghost, ghostAligned, dimmed, isHardware } = opts;
  const isBody = isHardware !== undefined ? !isHardware : part.isWood;
  const manual = visualStyle === 'line-manual';
  const marked = selected || highlighted;
  const accent = 0x0058a3;
  const ghostInk = ghostAligned ? accent : 0xb77b25;
  const ghostSurface = manual ? (ghostAligned ? 0xbad9f2 : 0xf9dfb6) : (ghostAligned ? accent : 0xd99b26);

  for (const mesh of part.meshes) {
    const mat = mesh.material as THREE.MeshStandardMaterial;
    const base = baseSurfaceState(mesh, mat);
    const map = manual ? null : part.baseMaps.get(mesh) ?? null;
    const xraySurface = xray && isBody;
    const fade = ghost ? (manual ? 0.16 : ghostAligned ? 0.34 : 0.22) : xraySurface ? 0.22 : dimmed ? 0.32 : 1;
    const transparent = base.transparent || fade < 1;
    if (mat.map !== map || mat.transparent !== transparent) {
      mat.map = map;
      mat.transparent = transparent;
      mat.needsUpdate = true;
    }
    mat.opacity = ghost && manual ? 0.16 : base.opacity * fade;
    mat.depthWrite = base.depthWrite && !ghost && !xraySurface;
    mat.polygonOffset = Boolean(ghost) || base.polygonOffset;
    mat.polygonOffsetFactor = ghost ? 2 : base.polygonOffsetFactor;
    mat.polygonOffsetUnits = ghost ? 2 : base.polygonOffsetUnits;
    mat.roughness = manual ? 0.94 : base.roughness;
    mat.metalness = manual ? 0 : base.metalness;
    if (base.sheen !== null) {
      (mat as THREE.MeshPhysicalMaterial).sheen = manual || ghost || xraySurface ? 0 : base.sheen;
    }
    const sheenUniform = darkSheenUniforms.get(mat);
    if (sheenUniform) {
      sheenUniform.value = manual || ghost || xraySurface ? 0 : sheenUniform.base;
    }

    if (ghost) {
      mat.color.setHex(ghostSurface);
      mat.emissive.setHex(ghostSurface);
      mat.emissiveIntensity = manual ? 0.06 : 0.22;
      continue;
    }

    const paperColor = part.isDowel ? 0xd9bc8c : isBody ? 0xfcfbf7 : 0xd6dce3;
    mat.color.setHex(manual ? paperColor : part.baseColors.get(mesh) ?? 0xefe2cc);
    if (marked || hovered) {
      mat.emissive.setHex(manual ? 0x7cbae9 : accent);
      mat.emissiveIntensity = manual ? (marked ? 0.085 : 0.045) : selected ? 0.26 : highlighted ? 0.20 : 0.14;
    } else if (activeStep) {
      mat.emissive.setHex(manual ? 0xf5deb0 : 0xe5b526);
      mat.emissiveIntensity = manual ? 0.06 : isBody ? 0.12 : 0.30;
    } else if (xray && !isBody) {
      mat.emissive.setHex(accent);
      mat.emissiveIntensity = manual ? 0.085 : 0.24;
    } else {
      mat.emissive.setHex(0x000000);
      mat.emissiveIntensity = 0;
    }
  }

  for (const edge of part.edges) {
    const line = edge.material as THREE.LineBasicMaterial;
    if (ghost) {
      edge.visible = true;
      line.color.setHex(ghostInk);
      line.opacity = manual ? 0.78 : 0.65;
    } else if (marked || hovered) {
      edge.visible = true;
      line.color.setHex(accent);
      line.opacity = marked ? 0.96 : manual ? 0.83 : 0.58;
    } else if (manual) {
      edge.visible = true;
      line.color.setHex(0x181816);
      line.opacity = dimmed ? 0.25 : activeStep ? 1 : 0.90;
    } else if (xray && isBody) {
      const baseEdge = baseEdgeStates.get(edge);
      const baseOpacity = baseEdge ? baseEdge.opacity : 0.26;
      edge.visible = true;
      line.color.setHex(baseEdge ? baseEdge.color : 0x4b4237);
      line.opacity = Math.max(0.32, baseOpacity * 1.6);
    } else {
      edge.visible = false;
      line.opacity = 0;
    }
  }
}
