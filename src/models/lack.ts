import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import {
  createCamLockGroup,
  createDoubleEndedBoltGroup,
  createHexScrewGroup,
  createRoundedRectShape,
  createStudioMaterialPalette,
  finalizeBuiltPart,
  type StudioMaterialPalette,
  type StudioSurfaceKey,
} from '../three/materials';
import type {
  BuildInteractionKind,
  BuildTask,
  BuiltPartObject,
  FurnitureModelDefinition,
  PartPose,
  PartSpec,
  PrepGuide,
  StepNeedItem,
  StepSpec,
  UnpackChecklistItem,
  Vec3,
} from '../types/furniture';

type Outline = [number, number][];
type BoreProfile = [depth: number, radius: number][];

export interface PanelBore {
  mouth: Vec3;
  axis: 'x' | 'y' | 'z';
  side: -1 | 1;
  profile: BoreProfile;
}

export function rectangularOutline(width: number, depth: number): Outline {
  return [
    [-width / 2, -depth / 2],
    [width / 2, -depth / 2],
    [width / 2, depth / 2],
    [-width / 2, depth / 2],
  ];
}

/** Extrude a counterclockwise XZ outline along Y, with optional machined sockets. */
export function createPanelGeometry(
  outline: Outline,
  thickness: number,
  bores: PanelBore[] = [],
  options: { rotation?: THREE.Euler; bevel?: number; faceOutline?: Outline; throughSlot?: Outline } = {},
): THREE.BufferGeometry {
  const half = thickness / 2;
  const { rotation = new THREE.Euler(), bevel = 0, faceOutline = outline, throughSlot } = options;
  const makeRing = (points: Outline, y: number) =>
    points.map(([x, z]) => new THREE.Vector3(x, y, z).applyEuler(rotation));
  const rings = bevel
    ? [
        makeRing(faceOutline, -half),
        makeRing(outline, -half + bevel),
        makeRing(outline, half - bevel),
        makeRing(faceOutline, half),
      ]
    : [makeRing(outline, -half), makeRing(outline, half)];

  const faces = [rings[0], [...rings[rings.length - 1]].reverse()];
  for (let ring = 1; ring < rings.length; ring++) {
    const low = rings[ring - 1];
    const high = rings[ring];
    for (let i = 0; i < outline.length; i++) {
      const next = (i + 1) % outline.length;
      faces.push([low[i], high[i], high[next], low[next]]);
    }
  }

  const slotBottom = throughSlot && makeRing(throughSlot, -half);
  const slotTop = throughSlot && makeRing(throughSlot, half);
  if (slotBottom && slotTop) {
    for (let i = 0; i < slotBottom.length; i++) {
      const next = (i + 1) % slotBottom.length;
      faces.push([slotBottom[i], slotBottom[next], slotTop[next], slotTop[i]]);
    }
  }

  const segments = 24;
  const geometry: THREE.BufferGeometry[] = [];
  const remainingBores = new Set(bores);
  for (const [faceIndex, face] of faces.entries()) {
    const origin = face[0];
    const firstEdge = face[1].clone().sub(origin);
    const lastEdge = face[face.length - 1].clone().sub(origin);
    const normal = new THREE.Vector3();
    for (let i = 0; i < face.length; i++) {
      normal.add(face[i].clone().sub(origin).cross(face[(i + 1) % face.length].clone().sub(origin)));
    }
    normal.normalize();
    const u = (firstEdge.lengthSq() >= lastEdge.lengthSq() ? firstEdge : lastEdge).normalize();
    const v = normal.clone().cross(u);
    const toPlane = (point: THREE.Vector3) => {
      const relative = point.clone().sub(origin);
      return new THREE.Vector2(relative.dot(u), relative.dot(v));
    };
    const points = face.map(toPlane);
    const bounds = new THREE.Box2().setFromPoints(points);
    const span = bounds.getSize(new THREE.Vector2());
    const shape = new THREE.Shape(points);
    if (faceIndex === 0 && slotBottom) shape.holes.push(new THREE.Path(slotBottom.map(toPlane)));
    if (faceIndex === 1 && slotTop) shape.holes.push(new THREE.Path(slotTop.map(toPlane)));

    for (const bore of remainingBores) {
      const mouth = new THREE.Vector3(...bore.mouth);
      const center = toPlane(mouth);
      if (
        normal[bore.axis] * bore.side < 1 - 1e-7 ||
        Math.abs(mouth.clone().sub(origin).dot(normal)) > 1e-7 ||
        !bounds.containsPoint(center)
      ) continue;

      const mouthRadius = bore.profile[0][1];
      const boreU = bore.axis === 'x' ? new THREE.Vector3(0, 1, 0) : new THREE.Vector3(1, 0, 0);
      const boreV = normal.clone().cross(boreU);
      const circle = Array.from({ length: segments }, (_, i) => {
        const angle = -(i * Math.PI * 2) / segments;
        return toPlane(mouth.clone()
          .addScaledVector(boreU, Math.cos(angle) * mouthRadius)
          .addScaledVector(boreV, Math.sin(angle) * mouthRadius));
      });
      shape.holes.push(new THREE.Path(circle));

      // Matching bases keep the circular wall and both end-face openings on the same facets.
      if (bore.profile.length > 1) {
        const wallProfile = bore.profile.map(([depth, radius]) => new THREE.Vector2(radius, -depth));
        const wall = new THREE.LatheGeometry(wallProfile, segments);
        wall.applyMatrix4(new THREE.Matrix4().makeBasis(boreU, normal, boreV.clone().negate()).setPosition(mouth));
        geometry.push(wall);
      }
      remainingBores.delete(bore);
    }

    const surface = new THREE.ShapeGeometry(shape);
    const uv = surface.getAttribute('uv');
    for (let i = 0; i < uv.count; i++) {
      uv.setXY(i, (uv.getX(i) - bounds.min.x) / span.x, (uv.getY(i) - bounds.min.y) / span.y);
    }
    surface.applyMatrix4(new THREE.Matrix4().makeBasis(u, v, normal).setPosition(origin));
    geometry.push(surface);
  }

  if (remainingBores.size > 0) throw new Error('Panel bore does not meet a matching face');
  const panel = mergeGeometries(geometry);
  geometry.forEach((surface) => surface.dispose());
  return panel;
}

export function buildPanelPart(
  id: string,
  geometry: THREE.BufferGeometry,
  material: THREE.MeshStandardMaterial,
  edgeMaterial: THREE.LineBasicMaterial,
  isWood = true,
) {
  const group = new THREE.Group();
  const mesh = new THREE.Mesh(geometry, material.clone());
  mesh.castShadow = true;
  mesh.receiveShadow = true;
  const edge = new THREE.LineSegments(new THREE.EdgesGeometry(geometry, 32), edgeMaterial.clone());
  group.add(mesh, edge);
  return finalizeBuiltPart(id, { group, meshes: [mesh], edges: [edge] }, isWood);
}

/** Fit the eccentric head and its connecting pin into the model's existing 4.3 mm counterbore. */
export function buildCamFastener(palette: StudioMaterialPalette, shaft: number, radius = 0.006) {
  const cam = createCamLockGroup(palette.metal, palette.socket, palette.edge, radius);
  cam.group.rotation.x = Math.PI;
  cam.group.updateMatrixWorld(true);
  const bounds = new THREE.Box3().setFromObject(cam.group, true);
  const center = bounds.getCenter(new THREE.Vector3());
  const point = new THREE.Vector3();
  let radialExtent = 0;
  for (const mesh of cam.meshes) {
    const positions = mesh.geometry.getAttribute('position');
    for (let i = 0; i < positions.count; i++) {
      point.fromBufferAttribute(positions, i).applyMatrix4(mesh.matrixWorld).sub(center);
      radialExtent = Math.max(radialExtent, Math.hypot(point.x, point.z));
    }
  }
  const radialScale = radius / radialExtent;
  const axialScale = 0.0041 / (bounds.max.y - bounds.min.y);
  const head = new THREE.Group();
  head.scale.set(radialScale, axialScale, radialScale);
  head.position.set(-center.x * radialScale, -center.y * axialScale, -center.z * radialScale);
  head.add(cam.group);

  const connector = createHexScrewGroup(shaft, palette.metal, palette.socket, palette.edge, radius);
  const meshes = connector.meshes.slice(2);
  for (const mesh of connector.meshes.slice(0, 2)) {
    mesh.geometry.dispose();
    (mesh.material as THREE.Material).dispose();
    connector.group.remove(mesh);
  }
  for (const edge of connector.edges) {
    edge.geometry.dispose();
    (edge.material as THREE.Material).dispose();
    connector.group.remove(edge);
  }
  connector.group.add(head);
  return { group: connector.group, meshes: [...cam.meshes, ...meshes], edges: cam.edges };
}

// ---------------------------------------------------------------------------
// LACK Side Table (55 × 55 × 45 cm) — Hollow-core top + 4 screw-in legs + pads
// ---------------------------------------------------------------------------

const signs = [-1, 1] as const;
const zero: Vec3 = [0, 0, 0];
const quarter = Math.PI / 2;
const halfTurn = Math.PI;

const topWidth = 0.55;
const topThickness = 0.05;
const padThickness = 0.003;
const padRadius = 0.021;
const legHeight = 0.397;
const legWidth = 0.05;
const totalHeight = padThickness + legHeight + topThickness; // 0.45 m
const cornerCenter = 0.243;

const topId = 'lack-top';
const boltId = (key: string) => `lack-bolt-${key}`;
const legId = (key: string) => `lack-leg-${key}`;
const padId = (key: string) => `lack-pad-${key}`;

const corners = [
  { key: 'fl', zh: '左前', en: 'Front left', x: -cornerCenter, z: cornerCenter },
  { key: 'fr', zh: '右前', en: 'Front right', x: cornerCenter, z: cornerCenter },
  { key: 'bl', zh: '左后', en: 'Back left', x: -cornerCenter, z: -cornerCenter },
  { key: 'br', zh: '右后', en: 'Back right', x: cornerCenter, z: -cornerCenter },
] as const;

type ItemKey = 'A' | 'B' | 'C' | 'D';
const catalogue: Record<ItemKey, { name: string; spec: string; icon: string }> = {
  A: { name: '中空加厚方形桌板', spec: '550 × 550 × 50 mm', icon: 'panel-wide' },
  B: { name: '双头牙螺杆', spec: 'Ø 9.7 × 54 mm', icon: 'double-bolt' },
  C: { name: '空心方桌腿', spec: '50 × 50 × 397 mm', icon: 'leg' },
  D: { name: '底部防滑保护垫', spec: 'Ø 42 × 3 mm', icon: 'foot' },
};

type Piece = { geometry: THREE.BufferGeometry; surface: StudioSurfaceKey; position?: Vec3 };
type Entry = { spec: PartSpec; build: (p: StudioMaterialPalette) => BuiltPartObject };
const entries: Entry[] = [];
const groups = new Map<ItemKey, PartSpec[]>();

function register(
  code: ItemKey,
  id: string,
  name: string,
  enName: string,
  category: PartSpec['category'],
  dimensions: string,
  material: string,
  stepIndex: number,
  assembledPos: Vec3,
  explodeOffset: Vec3,
  approachOffset: Vec3,
  unpackPos: Vec3,
  unpackRot: Vec3,
  make: (p: StudioMaterialPalette) => Piece[] | Pick<BuiltPartObject, 'group' | 'meshes' | 'edges'>,
  extra: Partial<PartSpec> = {},
): PartSpec {
  const meta = catalogue[code];
  const spec: PartSpec = {
    id, name, enName, category, dimensions, material,
    partCode: code, specDetail: meta.spec, iconKind: meta.icon,
    stepIndex, assembledPos, assembledRot: zero, explodeOffset, approachOffset,
    unpackPos, unpackRot, tip: '', disassembleTip: '', ...extra,
  };
  entries.push({
    spec,
    build(palette) {
      const output = make(palette);
      if (!Array.isArray(output)) return finalizeBuiltPart(id, output, false);
      const group = new THREE.Group();
      const meshes: THREE.Mesh[] = [];
      const edges: THREE.LineSegments[] = [];
      for (const { geometry, surface, position = zero } of output) {
        const mesh = new THREE.Mesh(geometry, palette[surface].clone());
        mesh.position.set(...position);
        mesh.castShadow = mesh.receiveShadow = true;
        const edge = new THREE.LineSegments(new THREE.EdgesGeometry(geometry, 32), palette.edge.clone());
        edge.position.copy(mesh.position);
        group.add(mesh, edge);
        meshes.push(mesh);
        edges.push(edge);
      }
      return finalizeBuiltPart(id, { group, meshes, edges }, category !== 'hardware');
    },
  });
  const list = groups.get(code) ?? [];
  list.push(spec);
  groups.set(code, list);
  return spec;
}

const rounded = (size: number, radius: number): Outline =>
  createRoundedRectShape(size, size, radius).getPoints(6).slice(0, -1).map(({ x, y }) => [x, y]);

const boreProfile: BoreProfile = [
  [0, 0.0062],
  [0.0038, 0.0062],
  [0.0038, 0.0051],
  [0.0275, 0.0051],
  [0.0275, 0],
];

const topPart = register(
  'A', topId, '方形桌板', 'Square tabletop', 'panel',
  '550 × 550 × 50 mm', '哑光白饰面', 0,
  [0, padThickness + legHeight + topThickness / 2, 0],
  [0, 0.25, 0], [0, -0.14, 0],
  [-0.28, topThickness / 2, -0.08], [halfTurn, 0, 0],
  () => {
    const bevel = 0.0018;
    const topBores = corners.map(({ x, z }): PanelBore => ({
      mouth: [x, -topThickness / 2, z], axis: 'y', side: -1, profile: boreProfile,
    }));
    const boardGeo = createPanelGeometry(rounded(topWidth, 0.007), topThickness, topBores, {
      bevel, faceOutline: rounded(topWidth - 2 * bevel, 0.007 - bevel),
    });
    const pieces: Piece[] = [{ geometry: boardGeo, surface: 'matteWhite' }];
    // Pre-bored corner sleeve collars visible inside the four underside anchor sockets
    const collarProfile = [[0.0051, 0], [0.0085, 0], [0.0085, 0.0022], [0.0062, 0.0022], [0.0051, 0.0005]]
      .map(([r, y]) => new THREE.Vector2(r, y));
    for (const { x, z } of corners) {
      const collar = new THREE.LatheGeometry(collarProfile, 18);
      pieces.push({ geometry: collar, surface: 'darkHole', position: [x, -topThickness / 2 - 0.0002, z] });
    }
    return pieces;
  },
);

const boltParts = corners.map(({ key, zh, en, x, z }, i) =>
  register(
    'B', boltId(key), `${zh}双头螺杆`, `${en} hanger bolt`, 'hardware',
    'Ø 9.7 × 54 mm（含螺纹）', '镀锌钢', 1,
    [x, padThickness + legHeight, z],
    [Math.sign(x) * 0.08, 0.14, Math.sign(z) * 0.08],
    [0, -0.075, 0],
    [-0.37 + i * 0.06, 0.005, 0.34], [quarter, 0, 0],
    (p) => createDoubleEndedBoltGroup(0.054, p.metal, p.edge),
    { ikeaCode: '#104321', screwAxis: 'y', trayGroup: 'lack-bolts' },
  ),
);

const legParts = corners.map(({ key, zh, en, x, z }, i) =>
  register(
    'C', legId(key), `${zh}方桌腿`, `${en} square leg`, 'leg',
    '50 × 50 × 397 mm', '哑光白饰面', i < 2 ? i + 2 : 4,
    [x, padThickness + legHeight / 2, z],
    [Math.sign(x) * 0.17, 0.04, Math.sign(z) * 0.17],
    [0, -0.11, 0],
    [0.15 + i * 0.095, legWidth / 2, -0.08], [quarter, 0, 0],
    () => {
      const bevel = 0.001;
      const legGeo = createPanelGeometry(rounded(legWidth, 0.0022), legHeight, [
        { mouth: [0, legHeight / 2, 0], axis: 'y', side: 1, profile: boreProfile },
        { mouth: [0, -legHeight / 2, 0], axis: 'y', side: -1, profile: [[0, 0.0135], [0.0012, 0.0135], [0.0012, 0]] },
      ], { bevel, faceOutline: rounded(legWidth - 2 * bevel, 0.0012) });
      return [{ geometry: legGeo, surface: 'matteWhite' }];
    },
    {
      screwAxis: 'y',
      buildRotationSteps: i % 2 === 0 ? 2 : 1,
      buildRotateAxis: i % 2 === 0 ? 'x' : 'z',
      trayGroup: 'lack-legs',
    },
  ),
);

const padParts = corners.map(({ key, zh, en, x, z }, i) =>
  register(
    'D', padId(key), `${zh}底部防滑保护垫`, `${en} floor protector pad`, 'hardware',
    'Ø 42 × 3 mm', '防滑橡胶保护垫', 4,
    [x, padThickness / 2, z],
    [Math.sign(x) * 0.20, 0.005, Math.sign(z) * 0.20],
    [0, -0.055, 0],
    [0.13 + i * 0.075, padThickness / 2, 0.34], zero,
    () => {
      const padProfile = [
        [0, -padThickness / 2],
        [padRadius - 0.0015, -padThickness / 2],
        [padRadius, -padThickness / 2 + 0.0012],
        [padRadius, padThickness / 2],
        [0.0128, padThickness / 2],
        [0.0125, padThickness / 2 + 0.001],
        [0, padThickness / 2 + 0.001],
      ].map(([r, y]) => new THREE.Vector2(r, y));
      return [{ geometry: new THREE.LatheGeometry(padProfile, 24), surface: 'rubber' }];
    },
    { ikeaCode: '#100854', trayGroup: 'lack-pads' },
  ),
);

// ---------------------------------------------------------------------------
// Camera Framing, Prep Guide & 5-Step Manual (flagshipLocale compatible)
// ---------------------------------------------------------------------------

const parts = entries.map((e) => e.spec);
const list = (key: ItemKey) => groups.get(key)!;
const ids = (ps: PartSpec[]) => ps.map((p) => p.id);

function pose(pos: Vec3, rot: Vec3 = zero): PartPose {
  return { pos, rot };
}

function matrix(p: PartPose) {
  return new THREE.Matrix4().makeRotationFromEuler(new THREE.Euler(...p.rot)).setPosition(...p.pos);
}

function boundsOf(p: PartSpec): Vec3 {
  switch (p.partCode) {
    case 'A': return [topWidth, topThickness, topWidth];
    case 'C': return [legWidth, legHeight, legWidth];
    case 'D': return [padRadius * 2, padThickness, padRadius * 2];
    default: return [0.04, 0.054, 0.04];
  }
}

function frame(ps: PartSpec[], placement: (p: PartSpec) => PartPose, stagePose: PartPose, direction: Vec3) {
  const vertices: THREE.Vector3[] = [];
  for (const p of ps) {
    const dims = boundsOf(p);
    const m = matrix(stagePose).multiply(matrix(placement(p)));
    for (const sx of signs) {
      for (const sy of signs) {
        for (const sz of signs) {
          vertices.push(new THREE.Vector3((sx * dims[0]) / 2, (sy * dims[1]) / 2, (sz * dims[2]) / 2).applyMatrix4(m));
        }
      }
    }
  }
  const center = new THREE.Box3().setFromPoints(vertices).getCenter(new THREE.Vector3());
  const forward = new THREE.Vector3(...direction).normalize();
  const right = new THREE.Vector3(0, 1, 0).cross(forward).normalize();
  const up = forward.clone().cross(right);
  const aperture = Math.tan(THREE.MathUtils.degToRad(17.5)) * 0.80;
  let distance = 0;
  for (const v of vertices) {
    v.sub(center);
    distance = Math.max(distance, v.dot(forward) + Math.max(Math.abs(v.dot(up)), Math.abs(v.dot(right)) / 0.72) / aperture);
  }
  return {
    cameraPos: forward.multiplyScalar(distance).add(center).toArray() as Vec3,
    cameraTarget: center.toArray() as Vec3,
  };
}

const upright = pose(zero);
const faceDown = pose([0, totalHeight, 0], [halfTurn, 0, 0]);

const tools: PrepGuide['tools'] = [
  {
    id: 'blanket',
    name: '干净毛毯 / 瓦楞纸箱垫',
    iconKind: 'panel-wide',
    required: true,
    workaround: '将拆开的宜家包装瓦楞纸板摊平在地面即可，扫净砂粒，保护哑光白中空桌板表面不被压出凹痕。',
  },
  {
    id: 'gloves',
    name: '防滑薄手套（选配）',
    iconKind: 'panel',
    required: false,
    workaround: '徒手即可完成全部拧紧；拧双头牙螺杆时如觉得指尖打滑，可用软布包住螺杆中段助力旋入。',
  },
];

const checklist: UnpackChecklistItem[] = (['A', 'B', 'C', 'D'] as ItemKey[]).map((key) => {
  const members = list(key);
  const first = members[0];
  return {
    id: key,
    code: key,
    name: catalogue[key].name,
    spec: catalogue[key].spec,
    qty: members.length,
    iconKind: first.iconKind!,
    partIds: ids(members),
    isHardware: first.category === 'hardware',
  };
});

const unpackView = frame(parts, (p) => pose(p.unpackPos!, p.unpackRot!), upright, [0.10, 2.55, 1.0]);
const prepGuide: PrepGuide = {
  tools,
  checklist,
  floorSpace: '1.5 × 1.2 米空地',
  people: '1 人即可轻松完成',
  notInBoxNote: '四条方腿均为空心轻质结构，请勿使用电动扳手硬拧，以免拉伤桌板四角预埋螺孔。',
  unpackCameraPos: unpackView.cameraPos,
  unpackCameraTarget: unpackView.cameraTarget,
  unpackCallouts: (['A', 'B', 'C', 'D'] as ItemKey[]).map((code) => {
    const ps = list(code);
    const pos = [...ps[0].unpackPos!] as Vec3;
    pos[1] += 0.038;
    return { id: code, text: ps.length > 1 ? `${code} ${ps.length}×` : code, pos, partIds: ids(ps) };
  }),
};

function need(ps: PartSpec[]): StepNeedItem[] {
  const rows: StepNeedItem[] = [];
  for (const item of checklist) {
    const matches = ps.filter((p) => item.partIds.includes(p.id));
    if (matches.length) {
      rows.push({
        iconKind: item.iconKind,
        code: item.code,
        name: item.name,
        spec: item.spec,
        qty: String(matches.length),
        highlightPartIds: ids(matches),
      });
    }
  }
  return rows;
}

const tool = (idx: number): StepNeedItem => ({
  iconKind: tools[idx].iconKind,
  name: tools[idx].name,
  qty: '1',
});

const callout = (p: PartSpec, text: string, family: PartSpec[] = [p]) => ({
  id: p.id, text, pos: p.assembledPos, partIds: ids(family),
});

const steps: StepSpec[] = [];
type StepText = [string, string, string, string, string, string];
type StepExtra = Pick<StepSpec, 'hardwareBadge' | 'loupe' | 'caution' | 'callouts' | 'partOverrides'>;

function addStep(
  text: StepText,
  active: PartSpec[],
  needs: StepNeedItem[],
  remaining: number,
  stagePose: PartPose,
  cameraDir: Vec3,
  extra: StepExtra = {},
) {
  const index = steps.length;
  const visible = parts.filter((p) => p.stepIndex <= index);
  const cam = frame(visible, (p) => pose(p.assembledPos, p.assembledRot), stagePose, cameraDir);
  steps.push({
    index,
    title: text[0],
    description: text[1],
    tip: text[2],
    disassembleTitle: text[3],
    disassembleDescription: text[4],
    disassembleTip: text[5],
    partIds: ids(active),
    stagePose,
    needItems: needs,
    estimatedMinutesLeft: remaining,
    hardwareSummary: needs.filter((n) => n.qty).map((n) => `${n.name} × ${n.qty}`).join(' · '),
    ...cam,
    ...extra,
  });
}

addStep(
  [
    '倒置平放中空方形桌板',
    '将 A 桌板正面朝下平放在干净毛毯或纸箱上，确认底面四角的预埋螺孔朝上且无碎屑。',
    '空心桌板表层较薄，开箱前先清扫垫布上的硬砂粒，防止压出凹点。',
    '护角打包方形桌板',
    '取下全部桌腿后，将 A 桌板正反面垫软纸，四角套护角装箱。',
    '厚桌板平放搬运，避免竖立磕碰四边圆角。',
  ],
  [topPart],
  [...need([topPart]), tool(0)],
  10,
  faceDown,
  [0.52, 0.72, 1.0],
  {
    caution: { icon: 'protect', text: '在地板铺好干净毛毯或纸箱，桌板正面朝下防刮花' },
    callouts: [callout(topPart, 'A')],
  },
);

addStep(
  [
    '垂直旋入四颗双头牙螺杆',
    '在桌板底面四个预埋螺孔中各旋入一颗 B 双头牙螺杆（#104321），直到中间六角挡肩贴近板面、外露长度一致。',
    '徒手顺螺纹垂直起牙；如刚起牙即发卡，退回半圈重新找正，切勿硬拧偏斜。',
    '退下松动螺杆并保护螺纹',
    '检查四颗螺杆：拧得紧的可原位套保护帽，松动的逆时针旋出后装入五金袋。',
    '裸露钢牙容易刮伤桌板饰面，装箱前务必套帽或单独袋装。',
  ],
  boltParts,
  [...need(boltParts), tool(1)],
  8,
  faceDown,
  [0.48, 0.76, 1.0],
  {
    hardwareBadge: { iconKind: 'double-bolt', count: 4 },
    loupe: { kind: 'cam-bolt', anchorPos: boltParts[0].assembledPos, caption: '垂直对孔旋入，四颗螺杆外露长度保持一致' },
    callouts: [callout(boltParts[0], 'B 4×', boltParts)],
  },
);

addStep(
  [
    '旋转拧紧左前空心方腿',
    '将左前 C 空心方桌腿带螺纹孔的一端套上双头螺杆，顺时针转动方腿直到腿顶紧贴桌板底面，并将腿边与桌边转齐。',
    '转到最后半圈时顺手对齐桌面直角边缘；侧向掰动会撑坏空心腿端头。',
    '旋下左前桌腿',
    '扶稳桌板，握住左前桌腿中段逆时针旋松取下，在腿端贴上左前标签。',
    '沿自身轴线平稳退牙，不要左右摇晃拔出。',
  ],
  [legParts[0]],
  need([legParts[0], boltParts[0]]),
  6,
  faceDown,
  [-0.58, 0.72, 1.0],
  {
    callouts: [callout(legParts[0], 'C')],
  },
);

addStep(
  [
    '旋转拧紧右前空心方腿',
    '以同样手法旋紧右前 C 方桌腿，贴紧桌板后将四方腿外侧与桌角边缘对齐。',
    '前两条腿贴合后轻摸接缝应无缝隙，若歪斜立即退回半圈重对螺纹。',
    '旋下右前桌腿',
    '双手托住右前桌腿沿轴线逆时针旋下，保护端面漆面。',
    '四条方腿可捆扎成组，中间垫软纸防磨。',
  ],
  [legParts[1]],
  need([legParts[1], boltParts[1]]),
  4,
  faceDown,
  [0.58, 0.72, 1.0],
  {
    callouts: [callout(legParts[1], 'C')],
  },
);

// Upright flip step in Guide mode: override rear leg & pad approaches so nothing dips below floor y = 0.
const step4Overrides: Record<string, PartPose> = {
  [legParts[2].id]: { pos: legParts[2].assembledPos, rot: zero, approachOffset: [0, 0.06, -0.09] },
  [legParts[3].id]: { pos: legParts[3].assembledPos, rot: zero, approachOffset: [0, 0.06, -0.09] },
  ...Object.fromEntries(padParts.map((pad) => [
    pad.id,
    {
      pos: pad.assembledPos,
      rot: zero,
      approachOffset: [Math.sign(pad.assembledPos[0]) * 0.04, 0.014, Math.sign(pad.assembledPos[2]) * 0.04],
    },
  ])),
};

addStep(
  [
    '装好两条后腿与底部保护垫，翻正落地',
    '旋紧左右两条后方 C 桌腿，在四条腿底端扣入 D 防滑保护垫；双手托住桌板稳稳翻正落地，逐角轻按确认四脚平齐不晃。',
    '翻正时双手托着厚桌板翻转，切勿单手拎着单条桌腿用力翻身。',
    '倒置取下保护垫与后腿',
    '清空桌面后把边桌倒放在毛毯上，先摘下四片 D 保护垫，再逆时针旋下两条后腿。',
    '保留垫脚与螺杆配件袋，方便下次一分钟快速复装。',
  ],
  [legParts[2], legParts[3], ...padParts],
  need([legParts[2], legParts[3], ...padParts]),
  1,
  upright,
  [0.62, 0.42, 1.0],
  {
    hardwareBadge: { iconKind: 'foot', count: 4 },
    caution: { icon: 'align', text: '翻正时双手托住桌板翻转；落地后轻按四角检查水平' },
    callouts: [callout(padParts[0], 'D 4×', padParts)],
    partOverrides: step4Overrides,
  },
);

for (const p of parts) {
  p.tip = steps[p.stepIndex].tip;
  p.disassembleTip = steps[p.stepIndex].disassembleTip!;
}

// 11 tactile Build Tasks: place inverted top -> 4 bolts (screw) -> 4 legs (screw) -> 2 pad pairs (click-latch) -> auto-flip upright!
const buildTasks: BuildTask[] = [];
function addTask(
  guideStepIndex: number,
  id: string,
  ps: PartSpec[],
  interaction: BuildInteractionKind,
  label: string,
  sublabel: string,
  hardwareHint?: string,
) {
  buildTasks.push({
    id,
    label,
    sublabel,
    partIds: ids(ps),
    primaryPartId: ps[0].id,
    guideStepIndex,
    interaction,
    needsAlignment: false,
    ...(hardwareHint ? { hardwareHint } : {}),
  });
}

addTask(0, 'lack-place-top', [topPart], 'snap', '倒置平放中空方桌板', '底面四角预埋螺孔朝上落在软垫上');
for (const [i, bolt] of boltParts.entries()) {
  addTask(1, `lack-bolt-${corners[i].key}`, [bolt], 'screw', `旋入${corners[i].zh}双头螺杆`, '长按垂直拧紧至六角挡肩贴面', '#104321 × 1');
}
addTask(2, 'lack-leg-fl', [legParts[0]], 'screw', '旋紧左前方桌腿', '长按顺时针拧紧至腿顶紧贴桌板', 'C × 1');
addTask(3, 'lack-leg-fr', [legParts[1]], 'screw', '旋紧右前方桌腿', '长按顺时针拧紧，对齐桌角边线', 'C × 1');
addTask(3, 'lack-leg-bl', [legParts[2]], 'screw', '旋紧左后方桌腿', '长按拧紧后方桌腿至无缝贴合', 'C × 1');
addTask(3, 'lack-leg-br', [legParts[3]], 'screw', '旋紧右后方桌腿', '长按拧紧第四条方腿', 'C × 1');
addTask(3, 'lack-pads-front', [padParts[0], padParts[1]], 'click-latch', '扣合前腿底部保护垫', '将两片防滑橡胶垫扣入前腿底端定位槽', '#100854 × 2');
addTask(3, 'lack-pads-rear', [padParts[2], padParts[3]], 'click-latch', '扣合后腿保护垫并翻正落地', '完成最后两片保护垫，边桌自动翻正落地', '#100854 × 2');

const frontView = frame(parts, (p) => pose(p.assembledPos, p.assembledRot), upright, [0.58, 0.42, 1.0]);

export const lackModel: FurnitureModelDefinition = {
  meta: {
    id: 'lack',
    series: 'LACK',
    cnName: '拉克 边桌',
    subtitle: '哑光白 · 中空厚桌板与旋入式方腿',
    articleNumber: '200.114.08',
    category: 'table',
    categoryLabel: '边桌',
    dimensions: '55 × 55 × 45 cm',
    materialSummary: '哑光白饰面中空板 · 4 颗双头牙螺杆 · 4 片底部防滑垫',
    difficulty: '轻松',
    estimatedMinutes: 10,
    partCount: 5,
    hardwareCount: 8,
    tagline: '标志性 50 mm 中空厚桌板配四条旋入式空心方腿与底部保护垫，倒置拧腿后翻正即用。',
    swatchHex: '#F3F1EB',
    floorRingRadius: 0.48,
    defaultCameraPos: frontView.cameraPos,
    defaultCameraTarget: frontView.cameraTarget,
    heroCameraPos: [0.91, 0.70, 1.15],
    heroCameraTarget: [0, 0.235, 0],
    ikeaUrl: 'https://www.ikea.cn/cn/zh/p/lack-la-ke-bian-zhuo-bai-se-20011408/',
  },
  parts,
  steps,
  buildTasks,
  prepGuide,
  buildParts() {
    const palette = createStudioMaterialPalette();
    return new Map(entries.map(({ spec, build }) => [spec.id, build(palette)]));
  },
};
