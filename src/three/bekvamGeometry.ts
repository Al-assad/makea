import * as THREE from 'three';
import {
  PART_MAP,
  PARTS,
  RAIL_COORDS,
  STOOL_METRICS,
  frontLegZ,
  rearLegZ,
} from '../data/bekvamSpec';

export type VisualStyle = 'matte-wood' | 'line-manual';

export interface BuiltPartObject {
  id: string;
  group: THREE.Group;
  meshes: THREE.Mesh[];
  edges: THREE.LineSegments[];
  /** Base materials stored for mode switching (matte / line / xray / highlight) */
  baseColors: Map<THREE.Mesh, number>;
  baseMaps: Map<THREE.Mesh, THREE.Texture | null>;
  isWood: boolean;
  isDowel: boolean;
}

/** Generate a soft, low-contrast Scandinavian birch wood grain texture */
function createBirchTexture(): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 512;
  const ctx = canvas.getContext('2d')!;

  ctx.fillStyle = '#EDE0CB';
  ctx.fillRect(0, 0, 512, 512);

  // Subtle horizontal fine grain streaks
  for (let i = 0; i < 160; i++) {
    const y = Math.random() * 512;
    const h = 1 + Math.random() * 4;
    const alpha = 0.022 + Math.random() * 0.04;
    ctx.fillStyle = i % 3 === 0 ? `rgba(176, 138, 92, ${alpha})` : `rgba(255, 251, 244, ${alpha})`;
    ctx.fillRect(0, y, 512, h);
  }

  // Gentle organic wood wave fibers
  ctx.lineWidth = 1.2;
  for (let i = 0; i < 42; i++) {
    const baseY = (i / 42) * 512;
    ctx.beginPath();
    ctx.strokeStyle = `rgba(168, 130, 86, ${0.04 + (i % 4) * 0.015})`;
    for (let x = 0; x <= 512; x += 16) {
      const wave = Math.sin((x / 512) * Math.PI * 2 + i * 0.6) * 3.5;
      if (x === 0) ctx.moveTo(x, baseY + wave);
      else ctx.lineTo(x, baseY + wave);
    }
    ctx.stroke();
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  return tex;
}

/** Subtle safety label decal for the inner face of the lower rear rail */
function createSafetyLabelTexture(): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 96;
  const ctx = canvas.getContext('2d')!;

  ctx.fillStyle = '#FCFBF7';
  ctx.fillRect(0, 0, 256, 96);
  ctx.strokeStyle = '#D5D0C3';
  ctx.lineWidth = 4;
  ctx.strokeRect(2, 2, 252, 92);

  // Small IKEA-inspired yellow/blue badge block
  ctx.fillStyle = '#0058A3';
  ctx.fillRect(14, 16, 54, 24);
  ctx.fillStyle = '#FFDA1A';
  ctx.font = 'bold 13px sans-serif';
  ctx.fillText('BEKVÄM', 18, 33);

  ctx.fillStyle = '#3A3D42';
  ctx.font = '600 11px sans-serif';
  ctx.fillText('MAX 100 kg / 220 lb', 80, 28);
  ctx.fillStyle = '#7A7F87';
  ctx.font = '10px sans-serif';
  ctx.fillText('601.788.87 · SOLID BIRCH', 80, 44);
  ctx.fillText('Re-tighten screws periodically', 14, 72);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

/** Create a beveled extruded geometry in the YZ plane (shapeX -> Z, shapeY -> Y, extruded along X) */
function extrudeSideProfile(shape: THREE.Shape, thickness: number, bevel = 0.0018): THREE.BufferGeometry {
  const innerDepth = Math.max(0.002, thickness - bevel * 2);
  const geo = new THREE.ExtrudeGeometry(shape, {
    depth: innerDepth,
    bevelEnabled: true,
    bevelThickness: bevel,
    bevelSize: bevel,
    bevelSegments: 2,
    curveSegments: 16,
  });
  geo.translate(0, 0, -innerDepth / 2);
  // Map (x, y, z) -> (-z, y, x) so shapeX becomes +Z and extrusion depth becomes X
  geo.rotateY(-Math.PI / 2);
  geo.computeVertexNormals();
  return geo;
}

/** Create a rounded rectangle 2D shape centered at (0, 0) */
function createRoundedRectShape(w: number, h: number, r: number): THREE.Shape {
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

/** Create a beveled wooden plank along X (width), Y (height), Z (depth) */
function createBeveledBoard(w: number, h: number, d: number, cornerRadius = 0.004, bevel = 0.002): THREE.BufferGeometry {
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

/** Create the iconic BEKVÄM top step with central stadium hand-cutout */
function createTopStepGeometry(): THREE.BufferGeometry {
  const w = STOOL_METRICS.width; // 0.43
  const d = 0.22;
  const h = STOOL_METRICS.topStepThickness; // 0.022
  const bevel = 0.0024;

  const shape = createRoundedRectShape(w - bevel * 2, d - bevel * 2, 0.012);

  // Stadium cutout in center (108mm × 28mm)
  const holeW = 0.108;
  const holeH = 0.028;
  const hr = holeH / 2;
  const hx = holeW / 2 - hr;

  const hole = new THREE.Path();
  hole.absarc(-hx, 0, hr, Math.PI / 2, (Math.PI * 3) / 2, false);
  hole.lineTo(hx, -hr);
  hole.absarc(hx, 0, hr, -Math.PI / 2, Math.PI / 2, false);
  hole.lineTo(-hx, hr);
  shape.holes.push(hole);

  const innerH = h - bevel * 2;
  const geo = new THREE.ExtrudeGeometry(shape, {
    depth: innerH,
    bevelEnabled: true,
    bevelThickness: bevel,
    bevelSize: bevel,
    bevelSegments: 3,
    curveSegments: 24,
  });
  geo.translate(0, 0, -innerH / 2);
  geo.rotateX(-Math.PI / 2);
  geo.computeVertexNormals();
  return geo;
}

/** Create a clean horizontal rail with optional center vertical bore hole visual */
function createRailGroup(
  width: number,
  height: number,
  depth: number,
  woodMat: THREE.MeshStandardMaterial,
  darkHoleMat: THREE.MeshStandardMaterial,
  edgeMat: THREE.LineBasicMaterial,
  options: { hasCenterHole?: boolean; hasSafetyLabel?: boolean; labelTex?: THREE.CanvasTexture } = {},
) {
  const group = new THREE.Group();
  const meshes: THREE.Mesh[] = [];
  const edges: THREE.LineSegments[] = [];

  const boardGeo = createBeveledBoard(width, height, depth, 0.0025, 0.0015);
  const mesh = new THREE.Mesh(boardGeo, woodMat.clone());
  mesh.castShadow = true;
  mesh.receiveShadow = true;
  group.add(mesh);
  meshes.push(mesh);

  const edgeLines = new THREE.LineSegments(new THREE.EdgesGeometry(boardGeo, 28), edgeMat.clone());
  group.add(edgeLines);
  edges.push(edgeLines);

  if (options.hasCenterHole) {
    const holeGeo = new THREE.CylinderGeometry(0.0046, 0.0046, height + 0.001, 16);
    const holeMesh = new THREE.Mesh(holeGeo, darkHoleMat.clone());
    group.add(holeMesh);
    meshes.push(holeMesh);
  }

  if (options.hasSafetyLabel && options.labelTex) {
    const decalGeo = new THREE.PlaneGeometry(0.088, 0.032);
    const decalMat = new THREE.MeshStandardMaterial({
      map: options.labelTex,
      roughness: 0.85,
      metalness: 0.0,
      polygonOffset: true,
      polygonOffsetFactor: -1,
    });
    const decal = new THREE.Mesh(decalGeo, decalMat);
    // Inner face (+Z) of lower rear rail
    decal.position.set(0, 0, depth / 2 + 0.0005);
    group.add(decal);
    meshes.push(decal);
  }

  return { group, meshes, edges };
}

/** Create left or right pre-assembled A-frame wooden side structure with flat-trimmed top/bottom ends */
function createSideFrameGroup(
  side: 'left' | 'right',
  woodMat: THREE.MeshStandardMaterial,
  darkHoleMat: THREE.MeshStandardMaterial,
  edgeMat: THREE.LineBasicMaterial,
) {
  const group = new THREE.Group();
  const meshes: THREE.Mesh[] = [];
  const edges: THREE.LineSegments[] = [];

  const t = STOOL_METRICS.frameThickness; // 0.024
  const legW = 0.036;
  const topY = STOOL_METRICS.legTopY; // 0.478

  const addMember = (shape: THREE.Shape) => {
    const geo = extrudeSideProfile(shape, t, 0.0016);
    const mesh = new THREE.Mesh(geo, woodMat.clone());
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    group.add(mesh);
    meshes.push(mesh);

    const line = new THREE.LineSegments(new THREE.EdgesGeometry(geo, 26), edgeMat.clone());
    group.add(line);
    edges.push(line);
  };

  // 1. Rear upright leg (flat bottom y=0, flat top y=0.478)
  const rearBotZ = rearLegZ(0);
  const rearTopZ = rearLegZ(topY);
  const rearShape = new THREE.Shape();
  rearShape.moveTo(rearBotZ - legW / 2, 0);
  rearShape.lineTo(rearBotZ + legW / 2, 0);
  rearShape.lineTo(rearTopZ + legW / 2, topY);
  rearShape.lineTo(rearTopZ - legW / 2, topY);
  rearShape.closePath();
  addMember(rearShape);

  // 2. Front angled leg (flat bottom y=0, flat top y=0.478)
  const frontBotZ = frontLegZ(0);
  const frontTopZ = frontLegZ(topY);
  const frontShape = new THREE.Shape();
  frontShape.moveTo(frontBotZ - legW / 2, 0);
  frontShape.lineTo(frontBotZ + legW / 2, 0);
  frontShape.lineTo(frontTopZ + legW / 2, topY);
  frontShape.lineTo(frontTopZ - legW / 2, topY);
  frontShape.closePath();
  addMember(frontShape);

  // 3. Upper side stretcher bar connecting rear & front legs under top step
  const upperBarH = 0.034;
  const upperBarY = topY - upperBarH;
  const upperShape = new THREE.Shape();
  upperShape.moveTo(rearLegZ(upperBarY) + legW * 0.25, upperBarY);
  upperShape.lineTo(frontLegZ(upperBarY) - legW * 0.25, upperBarY);
  upperShape.lineTo(frontLegZ(topY) - legW * 0.25, topY);
  upperShape.lineTo(rearLegZ(topY) + legW * 0.25, topY);
  upperShape.closePath();
  addMember(upperShape);

  // 4. Mid side tie bar at lower step height (cleanly flush with front leg)
  const midBarY0 = 0.218;
  const midBarY1 = 0.252;
  const midShape = new THREE.Shape();
  midShape.moveTo(rearLegZ(midBarY0) + legW * 0.25, midBarY0);
  midShape.lineTo(frontLegZ(midBarY0) - legW * 0.22, midBarY0);
  midShape.lineTo(frontLegZ(midBarY1) - legW * 0.22, midBarY1);
  midShape.lineTo(rearLegZ(midBarY1) + legW * 0.25, midBarY1);
  midShape.closePath();
  addMember(midShape);

  // 5. Subtle lower side crossbrace for authentic structural poise
  const lowBarY0 = 0.128;
  const lowBarY1 = 0.156;
  const lowShape = new THREE.Shape();
  lowShape.moveTo(rearLegZ(lowBarY0) + legW * 0.25, lowBarY0);
  lowShape.lineTo(frontLegZ(lowBarY0) - legW * 0.25, lowBarY0);
  lowShape.lineTo(frontLegZ(lowBarY1) - legW * 0.25, lowBarY1);
  lowShape.lineTo(rearLegZ(lowBarY1) + legW * 0.25, lowBarY1);
  lowShape.closePath();
  addMember(lowShape);

  // 6. Precision countersunk screw holes on the outer face
  const outerSign = side === 'left' ? -1 : 1;
  const holePoints = [
    RAIL_COORDS.lowerRear,
    RAIL_COORDS.midFront,
    RAIL_COORDS.topRear,
    RAIL_COORDS.topFront,
  ];
  holePoints.forEach((pt) => {
    const holeGeo = new THREE.CylinderGeometry(0.0052, 0.0052, 0.0018, 16);
    holeGeo.rotateZ(Math.PI / 2);
    const hole = new THREE.Mesh(holeGeo, darkHoleMat.clone());
    hole.position.set(outerSign * (t / 2 + 0.0002), pt.y, pt.z);
    group.add(hole);
    meshes.push(hole);
  });

  // 7. Inner wooden dowel bore hole indicator
  const dowelHoleGeo = new THREE.CylinderGeometry(0.0044, 0.0044, 0.0016, 16);
  dowelHoleGeo.rotateZ(Math.PI / 2);
  const dowelHole = new THREE.Mesh(dowelHoleGeo, darkHoleMat.clone());
  dowelHole.position.set(-outerSign * (t / 2 + 0.0002), RAIL_COORDS.dowel.y, RAIL_COORDS.dowel.z);
  group.add(dowelHole);
  meshes.push(dowelHole);

  return { group, meshes, edges };
}

/** Create realistic hex socket screw (#105251 / #105111) aligned along +Y (head at Y=0, shaft going +Y) */
function createHexScrewGroup(
  shaftLength: number,
  metalMat: THREE.MeshStandardMaterial,
  socketMat: THREE.MeshStandardMaterial,
  edgeMat: THREE.LineBasicMaterial,
) {
  const group = new THREE.Group();
  const meshes: THREE.Mesh[] = [];
  const edges: THREE.LineSegments[] = [];

  // Flat round flange head at y = 0
  const headGeo = new THREE.CylinderGeometry(0.0062, 0.0056, 0.0036, 18);
  const head = new THREE.Mesh(headGeo, metalMat.clone());
  head.position.y = 0;
  head.castShadow = true;
  group.add(head);
  meshes.push(head);

  const headEdge = new THREE.LineSegments(new THREE.EdgesGeometry(headGeo, 35), edgeMat.clone());
  headEdge.position.y = 0;
  group.add(headEdge);
  edges.push(headEdge);

  // Dark hexagonal recess on the outer top of head (y = -0.0019)
  const hexGeo = new THREE.CylinderGeometry(0.0031, 0.0031, 0.001, 6);
  const hex = new THREE.Mesh(hexGeo, socketMat.clone());
  hex.position.y = -0.0016;
  group.add(hex);
  meshes.push(hex);

  // Main shaft extending into +Y
  const shaftGeo = new THREE.CylinderGeometry(0.0029, 0.0027, shaftLength, 14);
  const shaft = new THREE.Mesh(shaftGeo, metalMat.clone());
  shaft.position.y = shaftLength / 2 + 0.0015;
  group.add(shaft);
  meshes.push(shaft);

  // Decorative thread rings near tip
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

/** Create wooden dowel #101350 centered at origin along Y */
function createDowelGroup(dowelMat: THREE.MeshStandardMaterial, edgeMat: THREE.LineBasicMaterial) {
  const group = new THREE.Group();
  const meshes: THREE.Mesh[] = [];
  const edges: THREE.LineSegments[] = [];

  const geo = new THREE.CylinderGeometry(0.0042, 0.0042, 0.032, 16);
  const mesh = new THREE.Mesh(geo, dowelMat.clone());
  mesh.castShadow = true;
  group.add(mesh);
  meshes.push(mesh);

  const line = new THREE.LineSegments(new THREE.EdgesGeometry(geo, 30), edgeMat.clone());
  group.add(line);
  edges.push(line);

  return { group, meshes, edges };
}

/** Create iconic IKEA #100092 L-shaped Allen key for guided tightening animations */
export function createAllenKeyObject(): THREE.Group {
  const group = new THREE.Group();
  const mat = new THREE.MeshStandardMaterial({
    color: 0x6f7b8a,
    roughness: 0.42,
    metalness: 0.55,
  });
  const edgeMat = new THREE.LineBasicMaterial({
    color: 0x2a313a,
    transparent: true,
    opacity: 0.45,
  });

  // Short arm engaging socket (along +Y, tip at origin)
  const shortGeo = new THREE.CylinderGeometry(0.0024, 0.0024, 0.022, 6);
  const shortMesh = new THREE.Mesh(shortGeo, mat);
  shortMesh.position.y = -0.011;
  group.add(shortMesh);
  group.add(new THREE.LineSegments(new THREE.EdgesGeometry(shortGeo, 25), edgeMat));

  // Long handle arm (along +X at y = -0.022)
  const longGeo = new THREE.CylinderGeometry(0.0024, 0.0024, 0.072, 6);
  longGeo.rotateZ(Math.PI / 2);
  const longMesh = new THREE.Mesh(longGeo, mat);
  longMesh.position.set(0.036, -0.022, 0);
  group.add(longMesh);
  const longEdges = new THREE.LineSegments(new THREE.EdgesGeometry(longGeo, 25), edgeMat);
  longEdges.position.copy(longMesh.position);
  group.add(longEdges);

  // Corner bend sphere
  const bendGeo = new THREE.SphereGeometry(0.0026, 8, 8);
  const bend = new THREE.Mesh(bendGeo, mat);
  bend.position.set(0, -0.022, 0);
  group.add(bend);

  return group;
}

/** Build all BEKVÄM parts with clean matte Scandinavian materials and subtle technical outlines */
export function buildBekvamParts(): Map<string, BuiltPartObject> {
  const birchTex = createBirchTexture();
  const labelTex = createSafetyLabelTexture();

  const woodMat = new THREE.MeshStandardMaterial({
    color: 0xefe2cc,
    map: birchTex,
    roughness: 0.78,
    metalness: 0.02,
  });

  const stepWoodMat = new THREE.MeshStandardMaterial({
    color: 0xf4e8d4,
    map: birchTex,
    roughness: 0.74,
    metalness: 0.02,
  });

  const dowelMat = new THREE.MeshStandardMaterial({
    color: 0xc9a06d,
    roughness: 0.82,
    metalness: 0.0,
  });

  const metalMat = new THREE.MeshStandardMaterial({
    color: 0x8e99a6,
    roughness: 0.42,
    metalness: 0.48,
  });

  const darkHoleMat = new THREE.MeshStandardMaterial({
    color: 0x5c4f41,
    roughness: 0.9,
    metalness: 0.0,
  });

  const socketMat = new THREE.MeshStandardMaterial({
    color: 0x39414a,
    roughness: 0.7,
    metalness: 0.2,
  });

  const edgeMat = new THREE.LineBasicMaterial({
    color: 0x4b4237,
    transparent: true,
    opacity: 0.26,
  });

  const map = new Map<string, BuiltPartObject>();

  PARTS.forEach((spec) => {
    let built: { group: THREE.Group; meshes: THREE.Mesh[]; edges: THREE.LineSegments[] };
    let isWood = true;
    let isDowel = false;

    if (spec.id === 'side-frame-left') {
      built = createSideFrameGroup('left', woodMat, darkHoleMat, edgeMat);
    } else if (spec.id === 'side-frame-right') {
      built = createSideFrameGroup('right', woodMat, darkHoleMat, edgeMat);
    } else if (spec.id === 'lower-rear-rail') {
      built = createRailGroup(STOOL_METRICS.innerSpan, 0.042, 0.02, woodMat, darkHoleMat, edgeMat, {
        hasSafetyLabel: true,
        labelTex,
      });
    } else if (spec.id === 'mid-front-rail') {
      built = createRailGroup(STOOL_METRICS.innerSpan, 0.036, 0.022, woodMat, darkHoleMat, edgeMat, {
        hasCenterHole: true,
      });
    } else if (spec.id === 'top-rear-rail' || spec.id === 'top-front-rail') {
      built = createRailGroup(STOOL_METRICS.innerSpan, 0.04, 0.022, woodMat, darkHoleMat, edgeMat, {
        hasCenterHole: true,
      });
    } else if (spec.id === 'lower-step') {
      const group = new THREE.Group();
      const geo = createBeveledBoard(STOOL_METRICS.innerSpan, STOOL_METRICS.lowerStepThickness, 0.148, 0.008, 0.0022);
      const mesh = new THREE.Mesh(geo, stepWoodMat.clone());
      mesh.castShadow = true;
      mesh.receiveShadow = true;
      group.add(mesh);
      const line = new THREE.LineSegments(new THREE.EdgesGeometry(geo, 26), edgeMat.clone());
      group.add(line);
      built = { group, meshes: [mesh], edges: [line] };
    } else if (spec.id === 'top-step') {
      const group = new THREE.Group();
      const geo = createTopStepGeometry();
      const mesh = new THREE.Mesh(geo, stepWoodMat.clone());
      mesh.castShadow = true;
      mesh.receiveShadow = true;
      group.add(mesh);
      const line = new THREE.LineSegments(new THREE.EdgesGeometry(geo, 26), edgeMat.clone());
      group.add(line);
      built = { group, meshes: [mesh], edges: [line] };
    } else if (spec.id === 'dowel-left' || spec.id === 'dowel-right') {
      built = createDowelGroup(dowelMat, edgeMat);
      isWood = false;
      isDowel = true;
    } else if (spec.id.startsWith('screw-')) {
      built = createHexScrewGroup(0.048, metalMat, socketMat, edgeMat);
      isWood = false;
    } else {
      // Lock bolts #105111
      built = createHexScrewGroup(0.038, metalMat, socketMat, edgeMat);
      isWood = false;
    }

    built.group.name = spec.id;
    built.group.userData.partId = spec.id;
    const baseColors = new Map<THREE.Mesh, number>();
    const baseMaps = new Map<THREE.Mesh, THREE.Texture | null>();
    built.meshes.forEach((m) => {
      m.userData.partId = spec.id;
      const mat = m.material as THREE.MeshStandardMaterial;
      baseColors.set(m, mat.color.getHex());
      baseMaps.set(m, mat.map ?? null);
    });

    map.set(spec.id, {
      id: spec.id,
      group: built.group,
      meshes: built.meshes,
      edges: built.edges,
      baseColors,
      baseMaps,
      isWood,
      isDowel,
    });
  });

  // Sanity reference check
  void PART_MAP;
  return map;
}

/** Apply visual style, x-ray transparency, and selection/hover highlights to a part */
export function stylePartObject(
  part: BuiltPartObject,
  opts: {
    visualStyle: VisualStyle;
    xray: boolean;
    selected: boolean;
    hovered: boolean;
    activeStep: boolean;
    ghost?: boolean;
    ghostAligned?: boolean;
    dimmed?: boolean;
  },
) {
  const { visualStyle, xray, selected, hovered, activeStep, ghost, ghostAligned, dimmed } = opts;

  part.meshes.forEach((mesh) => {
    const mat = mesh.material as THREE.MeshStandardMaterial;
    const baseHex = part.baseColors.get(mesh) ?? 0xefe2cc;
    const baseMap = part.baseMaps.get(mesh) ?? null;

    if (ghost) {
      if (mat.map !== null) {
        mat.map = null;
        mat.needsUpdate = true;
      }
      mat.transparent = true;
      mat.opacity = ghostAligned ? 0.34 : 0.22;
      mat.depthWrite = false;
      mat.color.setHex(ghostAligned ? 0x0058a3 : 0xd99b26);
      mat.emissive.setHex(ghostAligned ? 0x0058a3 : 0xd99b26);
      mat.emissiveIntensity = 0.22;
      return;
    }

    mat.depthWrite = true;

    if (visualStyle === 'line-manual') {
      if (mat.map !== null) {
        mat.map = null;
        mat.needsUpdate = true;
      }
      if (part.isWood) {
        mat.color.setHex(0xffffff);
        mat.roughness = 0.96;
      } else if (part.isDowel) {
        mat.color.setHex(0xf0ece3);
      } else {
        mat.color.setHex(0xd8e0ea);
      }
    } else {
      if (mat.map !== baseMap) {
        mat.map = baseMap;
        mat.needsUpdate = true;
      }
      mat.color.setHex(baseHex);
      if (part.isWood) mat.roughness = 0.76;
    }

    // X-Ray makes wooden boards translucent while keeping screws/dowels solid and vivid!
    if (xray && part.isWood) {
      mat.transparent = true;
      mat.opacity = 0.22;
      mat.depthWrite = false;
    } else if (dimmed) {
      mat.transparent = true;
      mat.opacity = 0.32;
      mat.depthWrite = true;
    } else {
      mat.transparent = false;
      mat.opacity = 1;
    }

    // Selection / hover / active highlight
    if (selected) {
      mat.emissive.setHex(0x0058a3);
      mat.emissiveIntensity = 0.26;
    } else if (hovered) {
      mat.emissive.setHex(0x0058a3);
      mat.emissiveIntensity = 0.14;
    } else if (activeStep) {
      mat.emissive.setHex(0xe5b526);
      mat.emissiveIntensity = part.isWood ? 0.12 : 0.3;
    } else if (xray && !part.isWood) {
      mat.emissive.setHex(0x0058a3);
      mat.emissiveIntensity = 0.24;
    } else {
      mat.emissive.setHex(0x000000);
      mat.emissiveIntensity = 0;
    }
  });

  part.edges.forEach((edge) => {
    const lmat = edge.material as THREE.LineBasicMaterial;
    if (ghost) {
      edge.visible = true;
      lmat.color.setHex(ghostAligned ? 0x0058a3 : 0xd99b26);
      lmat.opacity = 0.65;
      return;
    }
    if (selected) {
      edge.visible = true;
      lmat.color.setHex(0x0058a3);
      lmat.opacity = 0.92;
    } else if (hovered) {
      edge.visible = true;
      lmat.color.setHex(0x0058a3);
      lmat.opacity = 0.58;
    } else if (visualStyle === 'line-manual') {
      edge.visible = true;
      lmat.color.setHex(0x1f252c);
      lmat.opacity = dimmed ? 0.24 : 0.82;
    } else if (xray && part.isWood) {
      edge.visible = true;
      lmat.color.setHex(0x4b4237);
      lmat.opacity = 0.42;
    } else {
      edge.visible = false;
      lmat.opacity = 0;
    }
  });
}
