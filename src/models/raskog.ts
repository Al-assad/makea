import * as THREE from 'three';
import { createPanelGeometry, rectangularOutline } from './panelGeometry';
import {
  createBeveledBoard,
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

const sides = [-1, 1] as const;
type Sign = typeof sides[number];
type Piece = { geometry: THREE.BufferGeometry; position: Vec3; rotation?: Vec3; surface: StudioSurfaceKey };
type Entry = { spec: PartSpec; build: (palette: StudioMaterialPalette) => BuiltPartObject };
type Catalogue = Record<string, [name: string, spec: string, icon: string]>;

const zero: Vec3 = [0, 0, 0];
const quarter = Math.PI / 2;
const halfTurn = Math.PI;

// Core RÅSKOG dimensions (45 × 35 × 78 cm)
const width = 0.45;
const depth = 0.35;
const height = 0.78;
const tube = 0.009;
const frameX = 0.214;
const postZ = 0.024;
const frameZ = 0.146;
const railY = 0.073;
const postStart = railY - tube;
const casterX = frameX - 0.041; // 0.173 m
const wheelR = 0.023;

const basketH = 0.079;
const upperW = 0.410;
const baseW = upperW - 0.005;
const baseD = depth - 0.005;
const rimRadius = 0.047;
const basketLevels = [0.132, 0.416, height - basketH] as const;

type Code = 'A' | 'B' | 'C' | 'D' | 'E' | 'F' | 'G';
type HardwareKey = 'bolt-base' | 'bolt-caster' | 'bolt-basket' | 'bolt-mid';
type ItemKey = Code | HardwareKey;

const componentInfo = {
  A: ['U 形弯管立柱框架', '45 × 78 × 14 cm', 'leg'],
  B: ['底部 H 形连接横梁', '35 × 29 × 2 cm', 'rail-pair'],
  C: ['万向脚轮与转向叉', 'Ø 46 × 64 mm', 'foot'],
  D: ['底层圆角钢篮', '41 × 35 × 8 cm', 'cart'],
  E: ['可调中层圆角钢篮', '41 × 35 × 8 cm', 'cart'],
  F: ['顶层圆角钢篮', '41 × 35 × 8 cm', 'cart'],
  G: ['中层可调高度塑料夹套', '58 × 28 × 68 mm', 'rail-hole'],
} satisfies Catalogue;

const hardwareInfo = {
  'bolt-base': ['底梁内六角固定螺栓', 'M6 × 16 mm', 'screw'],
  'bolt-caster': ['脚轮锁紧法兰螺母', 'M8 六角锁母', 'bolt'],
  'bolt-basket': ['钢篮夹板内六角螺栓', 'M6 × 14 mm', 'screw'],
  'bolt-mid': ['中层加长固定螺栓', 'M6 × 22 mm', 'screw'],
} satisfies Catalogue;

const entries: Entry[] = [];
const groups = new Map<ItemKey, PartSpec[]>();

function piece(
  geometry: THREE.BufferGeometry,
  surface: StudioSurfaceKey,
  position: Vec3 = zero,
  rotation?: Vec3,
): Piece {
  return { geometry, surface, position, rotation };
}

function board(size: Vec3, surface: StudioSurfaceKey, position: Vec3 = zero, bevel = 0.0007): Piece {
  return piece(createBeveledBoard(...size, 0.002, bevel), surface, position);
}

function register(
  key: ItemKey,
  id: string,
  name: string,
  enName: string,
  category: PartSpec['category'],
  size: Vec3,
  material: string,
  position: Vec3,
  approach: Vec3,
  explode: Vec3,
  make: (palette: StudioMaterialPalette) => Piece[] | Pick<BuiltPartObject, 'group' | 'meshes' | 'edges'>,
  options: {
    rotation?: Vec3;
    screwAxis?: PartSpec['screwAxis'];
    buildRotateAxis?: PartSpec['buildRotateAxis'];
    buildRotationSteps?: number;
    ikeaCode?: string;
    stepIndex?: number;
    unpackPos?: Vec3;
    unpackRot?: Vec3;
  } = {},
): PartSpec {
  const isCode = key in componentInfo;
  const [, detail, icon] = isCode ? componentInfo[key as Code] : hardwareInfo[key as HardwareKey];
  const {
    rotation = zero,
    screwAxis,
    buildRotateAxis,
    buildRotationSteps,
    ikeaCode,
    stepIndex = -1,
    unpackPos,
    unpackRot,
  } = options;

  const spec: PartSpec = {
    id,
    name,
    enName,
    ikeaCode,
    category,
    dimensions: size.map((v) => Math.round(v * 1000)).join(' × ') + ' mm',
    specDetail: detail,
    partCode: isCode ? key : undefined,
    iconKind: icon,
    material,
    stepIndex,
    assembledPos: position,
    assembledRot: rotation,
    approachOffset: approach,
    explodeOffset: explode,
    screwAxis,
    buildRotateAxis,
    buildRotationSteps,
    trayGroup: category === 'hardware' ? key : undefined,
    unpackPos,
    unpackRot,
    tip: '',
    disassembleTip: '',
  };

  entries.push({
    spec,
    build(palette) {
      const output = make(palette);
      if (!Array.isArray(output)) {
        return finalizeBuiltPart(id, output, false, false);
      }
      const group = new THREE.Group();
      const meshes: THREE.Mesh[] = [];
      const edges: THREE.LineSegments[] = [];
      for (const { geometry, position: offset, rotation: rot, surface } of output) {
        const mesh = new THREE.Mesh(geometry, palette[surface].clone());
        mesh.position.set(...offset);
        if (rot) mesh.rotation.set(...rot);
        mesh.castShadow = mesh.receiveShadow = true;
        const edge = new THREE.LineSegments(new THREE.EdgesGeometry(geometry, 36), palette.edge.clone());
        edge.position.copy(mesh.position);
        edge.rotation.copy(mesh.rotation);
        group.add(mesh, edge);
        meshes.push(mesh);
        edges.push(edge);
      }
      return finalizeBuiltPart(id, { group, meshes, edges }, category !== 'hardware');
    },
  });

  const list = groups.get(key) ?? [];
  list.push(spec);
  groups.set(key, list);
  return spec;
}

// ---------------------------------------------------------------------------
// 3D Geometry Builders
// ---------------------------------------------------------------------------

/** Continuous U-shaped bent tubular upright + lower wheel-rail frame */
function buildUFrame(end: Sign): Piece[] {
  const path = new THREE.CurvePath<THREE.Vector3>();
  const v = (x: number, y: number, z: number) => new THREE.Vector3(x, y, end * z);
  let point = v(-frameX, height, postZ);
  const line = (next: THREE.Vector3) => { path.add(new THREE.LineCurve3(point, next)); point = next; };
  const bend = (control: THREE.Vector3, next: THREE.Vector3) => {
    path.add(new THREE.QuadraticBezierCurve3(point, control, next));
    point = next;
  };
  const r = 0.039;
  line(v(-frameX, railY + r, postZ));
  bend(v(-frameX, railY, postZ), v(-frameX, railY, postZ + r));
  line(v(-frameX, railY, frameZ - r));
  bend(v(-frameX, railY, frameZ), v(-frameX + r, railY, frameZ));
  line(v(frameX - r, railY, frameZ));
  bend(v(frameX, railY, frameZ), v(frameX, railY, frameZ - r));
  line(v(frameX, railY, postZ + r));
  bend(v(frameX, railY, postZ), v(frameX, railY + r, postZ));
  line(v(frameX, height, postZ));

  const tubeGeo = new THREE.TubeGeometry(path, 224, tube, 16, false);
  const pieces: Piece[] = [piece(tubeGeo, 'matteWhite')];

  // Top protective plastic end-cap plugs + recessed collar
  for (const side of sides) {
    pieces.push(
      piece(new THREE.CylinderGeometry(tube * 0.96, tube, 0.004, 16), 'plasticLight', [side * frameX, height + 0.001, end * postZ]),
      piece(new THREE.CylinderGeometry(tube * 0.6, tube * 0.94, 0.0025, 16), 'plasticLight', [side * frameX, height + 0.004, end * postZ]),
    );
    // Mid-basket adjustable positioning holes (3 stepped height detents on outer post face)
    for (const holeY of [0.365, 0.416 + basketH / 2, 0.545]) {
      pieces.push(
        piece(
          new THREE.CylinderGeometry(0.0026, 0.0026, 0.0018, 12).rotateZ(quarter),
          'socket',
          [side * (frameX + tube - 0.0005), holeY, end * postZ],
        ),
      );
    }
    // Welded threaded bosses for bottom & top fixed baskets
    for (const fixedY of [basketLevels[0] + basketH / 2, basketLevels[2] + basketH / 2]) {
      pieces.push(
        piece(
          new THREE.CylinderGeometry(0.0048, 0.0048, 0.003, 14).rotateZ(quarter),
          'metal',
          [side * (frameX + tube * 0.78), fixedY, end * postZ],
        ),
      );
    }
    // Lower H-beam saddle dimples at casterX
    pieces.push(
      piece(
        new THREE.CylinderGeometry(0.0045, 0.0045, 0.002, 12),
        'socket',
        [side * casterX, railY - tube + 0.0005, end * frameZ],
      ),
    );
  }
  return pieces;
}

/** Bottom H-shaped welded crossbar frame linking rear & front U-frames + 4 caster receiver sockets */
function buildBottomHBeam(): Piece[] {
  const pieces: Piece[] = [];
  const barR = 0.0082;
  const barLen = frameZ * 2;
  const crossW = casterX * 2;

  // Two longitudinal bars at x = ±casterX
  for (const side of sides) {
    pieces.push(
      piece(
        new THREE.CylinderGeometry(barR, barR, barLen, 16).rotateX(quarter),
        'matteWhite',
        [side * casterX, railY, 0],
      ),
    );
    // Welded U-frame saddle collars & caster receiver sockets at front & rear corners
    for (const end of sides) {
      pieces.push(
        piece(
          new THREE.CylinderGeometry(0.0115, 0.0115, 0.022, 16).rotateZ(quarter),
          'matteWhite',
          [side * casterX, railY, end * frameZ],
        ),
        // Vertical caster receiver sleeve pointing downward to y = 0.060
        piece(
          new THREE.CylinderGeometry(0.0092, 0.0092, 0.024, 18),
          'matteWhite',
          [side * casterX, railY - 0.004, end * frameZ],
        ),
        // Dark socket bore inside the bottom of the caster sleeve
        piece(
          new THREE.CylinderGeometry(0.0056, 0.0056, 0.002, 14),
          'socket',
          [side * casterX, railY - 0.0155, end * frameZ],
        ),
      );
    }
    // End cap domes on the longitudinal tubes beyond frameZ
    for (const end of sides) {
      pieces.push(
        piece(
          new THREE.SphereGeometry(barR, 12, 10),
          'matteWhite',
          [side * casterX, railY, end * frameZ],
        ),
      );
    }
  }

  // Central transverse tie-bar completing the H-shape
  pieces.push(
    piece(
      new THREE.CylinderGeometry(barR, barR, crossW, 16).rotateZ(quarter),
      'matteWhite',
      [0, railY, 0],
    ),
  );
  // Subtle reinforcement gusset collars at the H-junctions
  for (const side of sides) {
    pieces.push(
      piece(
        new THREE.CylinderGeometry(0.0102, 0.0102, 0.014, 14).rotateZ(quarter),
        'matteWhite',
        [side * (casterX - 0.006), railY, 0],
      ),
    );
  }
  return pieces;
}

/** Refined swivel caster with twin-tread wheel, hub, axle rivet, stamped fork, bearing collar, and stem */
function buildCaster(end: Sign): Piece[] {
  const trail = end * 0.0065;
  const wheelProfile = [
    [0.004, -0.0085],
    [0.015, -0.0085],
    [0.0215, -0.0072],
    [wheelR, -0.0045],
    [wheelR, 0.0045],
    [0.0215, 0.0072],
    [0.015, 0.0085],
    [0.004, 0.0085],
  ].map(([r, y]) => new THREE.Vector2(r, y));
  const tireGeo = new THREE.LatheGeometry(wheelProfile, 28).rotateZ(quarter);

  // Tapered stamped fork legs angling slightly from the swivel crown down to the wheel axle
  const forkLegShape = new THREE.Shape();
  forkLegShape.moveTo(-0.0085, 0.017);
  forkLegShape.lineTo(0.0085, 0.017);
  forkLegShape.lineTo(0.0068, -0.015);
  forkLegShape.quadraticCurveTo(0, -0.021, -0.0068, -0.015);
  forkLegShape.closePath();
  const forkLegGeo = new THREE.ExtrudeGeometry(forkLegShape, {
    depth: 0.0022,
    bevelEnabled: true,
    bevelThickness: 0.0003,
    bevelSize: 0.0003,
    bevelSegments: 1,
    curveSegments: 10,
  });
  forkLegGeo.translate(0, 0, -0.0011);
  forkLegGeo.rotateY(quarter);

  return [
    // Outer non-marking light grey tire tread
    piece(tireGeo, 'plasticLight', [0, wheelR, trail]),
    // Warm grey wheel core rim
    piece(new THREE.CylinderGeometry(0.014, 0.014, 0.0175, 24).rotateZ(quarter), 'matteWarmGrey', [0, wheelR, trail]),
    // Steel axle & outer rivet heads
    piece(new THREE.CylinderGeometry(0.0042, 0.0042, 0.0235, 14).rotateZ(quarter), 'metal', [0, wheelR, trail]),
    ...sides.map((forkSide) =>
      piece(forkLegGeo, 'steel', [forkSide * 0.0095, 0.036, trail * 0.65], [end * 0.14, 0, 0]),
    ),
    // Fork crown bridge
    board([0.021, 0.0032, 0.018], 'steel', [0, 0.0505, trail * 0.2], 0.0004),
    // Swivel ball-bearing raceway collar
    piece(new THREE.CylinderGeometry(0.0096, 0.0102, 0.0075, 20), 'steel', [0, 0.0555, 0]),
    piece(new THREE.CylinderGeometry(0.0078, 0.0084, 0.0032, 18), 'metal', [0, 0.0605, 0]),
    // Circlip mounting stem inserting into the H-beam socket
    piece(new THREE.CylinderGeometry(0.0049, 0.0049, 0.014, 16), 'metal', [0, 0.068, 0]),
    piece(new THREE.TorusGeometry(0.0052, 0.00065, 8, 16).rotateX(quarter), 'steel', [0, 0.0715, 0]),
  ];
}

/** Smooth perforated steel basket with rolled tubular rim, stiffened base, side ears, and twin-post cuffs */
function basketBand(w: number, d: number, radius: number, wall: number, h: number, y: number): Piece {
  const outside = createRoundedRectShape(w, d, radius);
  const inside = createRoundedRectShape(w - 2 * wall, d - 2 * wall, radius - wall);
  outside.holes.push(new THREE.Path(inside.getPoints(18)));
  const geometry = new THREE.ExtrudeGeometry(outside, { depth: h, bevelEnabled: false, curveSegments: 18 });
  geometry.rotateX(-quarter);
  return piece(geometry, 'matteWhite', [0, y, 0]);
}

function perforatedFloor(): Piece {
  const floor = createRoundedRectShape(baseW, baseD, rimRadius);
  const innerLimitX = baseW / 2 - 0.022;
  const innerLimitZ = baseD / 2 - 0.022;
  for (let x = -8; x <= 8; x++) {
    for (let z = -6; z <= 6; z++) {
      const u = x * 0.021;
      const v = z * 0.021 + (Math.abs(x) % 2 ? 0.009 : 0);
      // Keep holes cleanly within the rounded floor boundary
      const dx = Math.max(0, Math.abs(u) - (innerLimitX - rimRadius + 0.022));
      const dz = Math.max(0, Math.abs(v) - (innerLimitZ - rimRadius + 0.022));
      if (Math.abs(u) > innerLimitX || Math.abs(v) > innerLimitZ) continue;
      if (dx * dx + dz * dz > (rimRadius - 0.018) * (rimRadius - 0.018)) continue;
      const hole = new THREE.Path();
      hole.absarc(u, v, 0.0031, 0, Math.PI * 2, true);
      floor.holes.push(hole);
    }
  }
  const geo = new THREE.ExtrudeGeometry(floor, { depth: 0.0018, bevelEnabled: false, curveSegments: 16 });
  geo.rotateX(-quarter);
  return piece(geo, 'matteWhite');
}

function buildBasket(isMiddle: boolean): Piece[] {
  const rim = 0.0028;
  const curve = createRoundedRectShape(upperW - 2 * rim, depth - 2 * rim, rimRadius);
  const spaced = curve.getSpacedPoints(128).map((p) => new THREE.Vector3(p.x, basketH - rim, -p.y));
  const path = new THREE.CurvePath<THREE.Vector3>();
  for (let i = 1; i < spaced.length; i++) path.add(new THREE.LineCurve3(spaced[i - 1], spaced[i]));
  const lip = new THREE.TubeGeometry(path, 220, rim, 12, true);

  // Subtle embossed floor rim trim around bottom outside edge
  const skirt = basketBand(baseW + 0.0012, baseD + 0.0012, rimRadius, 0.0018, 0.005, 0.0017);

  const clampWidth = isMiddle ? 0.021 : 0.018;
  const clampX = baseW / 2 + clampWidth / 2;
  const clamps = sides.flatMap((side) => {
    const clamp = createPanelGeometry(rectangularOutline(clampWidth, 0.029), basketH - 0.009, [{
      axis: 'x',
      side,
      mouth: [side * (clampWidth / 2), 0, 0],
      profile: [[0, 0.0037], [0.014, 0.0037], [0.014, 0]],
    }]);

    // Twin vertical post sleeves connected by a flat bridge flange
    const sleeveShape = new THREE.Shape();
    sleeveShape.absarc(0, 0, tube + 0.00135, 0, Math.PI * 2, false);
    const opening = new THREE.Path();
    opening.absarc(0, 0, tube + 0.00015, 0, Math.PI * 2, true);
    sleeveShape.holes.push(opening);
    const cuff = new THREE.ExtrudeGeometry(sleeveShape, {
      depth: basketH - 0.011,
      bevelEnabled: false,
      curveSegments: 14,
    }).rotateX(-quarter);

    return [
      piece(clamp, 'matteWhite', [side * clampX, basketH / 2, 0]),
      board([0.004, basketH - 0.011, postZ * 2 + 0.004], 'matteWhite', [side * (frameX - tube * 0.5), basketH / 2, 0], 0.0004),
      ...sides.map((end) => piece(cuff, 'matteWhite', [side * frameX, 0.0055, end * postZ])),
    ];
  });

  return [
    perforatedFloor(),
    skirt,
    basketBand(baseW, baseD, rimRadius, 0.002, basketH - rim - 0.0018, 0.0018),
    piece(lip, 'matteWhite'),
    ...clamps,
  ];
}

/** Adjustable 2-piece plastic clamp sleeve that clips around the twin posts before sliding the middle basket */
function buildPlasticSleeve(): Piece[] {
  const h = basketH - 0.013;
  const wallT = 0.0022;
  const pieces: Piece[] = [];

  // Twin C-shaped snap collars around z = ±postZ
  for (const end of sides) {
    const collar = new THREE.Shape();
    collar.absarc(0, 0, tube + wallT, -Math.PI * 0.78, Math.PI * 0.78, false);
    collar.absarc(0, 0, tube + 0.0002, Math.PI * 0.78, -Math.PI * 0.78, true);
    collar.closePath();
    const collarGeo = new THREE.ExtrudeGeometry(collar, {
      depth: h,
      bevelEnabled: false,
      curveSegments: 14,
    }).rotateX(-quarter);
    pieces.push(piece(collarGeo, 'plasticLight', [0, -h / 2, end * postZ]));
  }
  // Connecting central web with pass-through bolt hole
  const web = createPanelGeometry(rectangularOutline(0.007, postZ * 2 - tube * 1.4), h, [{
    axis: 'x',
    side: 1,
    mouth: [0.0035, 0, 0],
    profile: [[0, 0.0036], [0.007, 0.0036]],
  }]);
  pieces.push(piece(web, 'plasticLight'));
  // Top locating lip ridge
  pieces.push(board([0.011, 0.003, 0.016], 'plasticLight', [0, h / 2 + 0.001, 0], 0.0004));
  return pieces;
}

function buildHexFastener(shaftLen: number, headR = 0.0045) {
  return ({ metal, socket, edge }: StudioMaterialPalette) => {
    const fastener = createHexScrewGroup(shaftLen, metal, socket, edge, headR);
    fastener.meshes.slice(-4).forEach((ring, k) => {
      ring.position.y = shaftLen * 0.42 + k * (shaftLen * 0.14);
    });
    const spacer = new THREE.Shape();
    spacer.absarc(0, 0, headR * 1.32, 0, Math.PI * 2, false);
    const hole = new THREE.Path();
    hole.absarc(0, 0, 0.0035, 0, Math.PI * 2, true);
    spacer.holes.push(hole);
    const washer = new THREE.Mesh(
      new THREE.ExtrudeGeometry(spacer, { depth: 0.0008, bevelEnabled: false }).rotateX(-quarter),
      metal.clone(),
    );
    washer.position.y = 0.0018;
    fastener.group.add(washer);
    fastener.meshes.push(washer);
    return fastener;
  };
}

function buildFlangeLocknut() {
  return ({ metal, socket, edge }: StudioMaterialPalette) => {
    const group = new THREE.Group();
    const meshes: THREE.Mesh[] = [];
    const edges: THREE.LineSegments[] = [];

    const flangeGeo = new THREE.CylinderGeometry(0.0078, 0.0078, 0.0018, 16);
    const flange = new THREE.Mesh(flangeGeo, metal.clone());
    flange.position.y = 0.0009;
    flange.castShadow = true;
    group.add(flange);
    meshes.push(flange);

    const nutGeo = new THREE.CylinderGeometry(0.0062, 0.0062, 0.0055, 6);
    const nut = new THREE.Mesh(nutGeo, metal.clone());
    nut.position.y = 0.0045;
    nut.castShadow = true;
    const nutEdge = new THREE.LineSegments(new THREE.EdgesGeometry(nutGeo, 30), edge.clone());
    nutEdge.position.copy(nut.position);
    group.add(nut, nutEdge);
    meshes.push(nut);
    edges.push(nutEdge);

    const capGeo = new THREE.CylinderGeometry(0.0035, 0.0035, 0.0012, 12);
    const cap = new THREE.Mesh(capGeo, socket.clone());
    cap.position.y = 0.0072;
    group.add(cap);
    meshes.push(cap);

    return { group, meshes, edges };
  };
}

// ---------------------------------------------------------------------------
// Register Parts (with unpackPos / unpackRot & calibrated explodeOffset)
// ---------------------------------------------------------------------------

const frames = sides.map((end, i) =>
  register(
    'A',
    'raskog-frame-' + i,
    end < 0 ? '后 U 形弯管立柱框架' : '前 U 形弯管立柱框架',
    'Continuous bent steel base frame',
    'frame',
    [2 * (frameX + tube), height - postStart, frameZ - postZ + 2 * tube],
    '暖白粉末涂层钢',
    originOrZero(),
    [0, 0, end * 0.14],
    [0, 0.08, end * 0.14],
    () => buildUFrame(end),
    {
      stepIndex: i,
      ikeaCode: '#100488',
      buildRotateAxis: 'y',
      buildRotationSteps: i === 1 ? 2 : 0,
      unpackPos: [i === 0 ? -0.62 : -0.14, tube, -0.16],
      unpackRot: [end * -quarter, 0, 0],
    },
  ),
);

function originOrZero(): Vec3 {
  return zero;
}

const hBeam = register(
  'B',
  'raskog-frame-hbase',
  '底部 H 形连接横梁',
  'Bottom H-shaped welded crossbar frame',
  'rail',
  [casterX * 2 + 0.024, 0.024, frameZ * 2 + 0.02],
  '暖白粉末涂层钢',
  zero,
  [0, -0.12, 0],
  [0, 0.02, 0],
  buildBottomHBeam,
  {
    stepIndex: 1,
    ikeaCode: '#100489',
    buildRotateAxis: 'y',
    buildRotationSteps: 1,
    unpackPos: [0.34, railY, -0.34],
    unpackRot: zero,
  },
);

const baseBolts = sides.map((side, i) =>
  register(
    'bolt-base',
    'raskog-bolt-base-' + i,
    '底梁内六角固定螺栓',
    'Bottom crossbar hex screw',
    'hardware',
    [0.012, 0.016, 0.012],
    '镀锌钢',
    [side * casterX, railY + 0.008, i === 0 ? -frameZ : frameZ],
    [0, 0.06, 0],
    [side * 0.06, -0.04, (i === 0 ? -1 : 1) * 0.04],
    buildHexFastener(0.016, 0.0046),
    {
      rotation: [halfTurn, 0, 0],
      screwAxis: 'y',
      ikeaCode: '#100490',
      stepIndex: 1,
      unpackPos: [-0.36 + i * 0.05, 0.0046, 0.42],
      unpackRot: [quarter, 0, 0],
    },
  ),
);

const casters = sides.flatMap((side, i) =>
  sides.map((end, j) => {
    const idx = i * 2 + j;
    return register(
      'C',
      `raskog-caster-${i}-${j}`,
      ['左后万向脚轮', '左前万向脚轮', '右后万向脚轮', '右前万向脚轮'][idx],
      'Swivelling caster and fork',
      'hardware',
      [0.024, postStart + 0.01, wheelR * 2],
      '浅灰滚轮、镀铬转向叉',
      [side * casterX, 0, end * frameZ],
      [0, -0.09, 0],
      [side * 0.07, 0, end * 0.07],
      () => buildCaster(end),
      {
        ikeaCode: '#100491',
        stepIndex: 2 + idx,
        unpackPos: [-0.08 + idx * 0.085, wheelR, 0.42],
        unpackRot: [0, 0, quarter],
      },
    );
  }),
);

const casterLocknuts = sides.flatMap((side, i) =>
  sides.map((end, j) => {
    const idx = i * 2 + j;
    return register(
      'bolt-caster',
      `raskog-bolt-caster-${idx}`,
      '脚轮锁紧法兰螺母',
      'Castor flange locknut',
      'hardware',
      [0.016, 0.009, 0.016],
      '镀锌钢',
      [side * casterX, railY + 0.008, end * frameZ],
      [0, 0.065, 0],
      [side * 0.07, 0.04, end * 0.07],
      buildFlangeLocknut(),
      {
        screwAxis: 'y',
        ikeaCode: '#100492',
        stepIndex: 5,
        unpackPos: [0.30 + idx * 0.045, 0.004, 0.42],
        unpackRot: zero,
      },
    );
  }),
);

const sleeves = sides.map((side, i) =>
  register(
    'G',
    'raskog-sleeve-' + i,
    i === 0 ? '左侧可调塑料夹套' : '右侧可调塑料夹套',
    'Adjustable height plastic clamp sleeve',
    'rail',
    [0.024, basketH - 0.012, postZ * 2 + 0.022],
    '暖白高强度塑料',
    [side * frameX, basketLevels[1] + basketH / 2, 0],
    [side * 0.055, 0, 0],
    [side * 0.11, 0.21, 0],
    buildPlasticSleeve,
    {
      rotation: [0, side < 0 ? halfTurn : 0, 0],
      stepIndex: 8,
      ikeaCode: '#100495',
      unpackPos: [0.22 + i * 0.09, 0.012, 0.26],
      unpackRot: [0, 0, quarter],
    },
  ),
);

const baskets: PartSpec[] = [];
const basketBolts: PartSpec[][] = [];

for (const [i, y] of basketLevels.entries()) {
  const code = (['D', 'E', 'F'] as const)[i];
  const label = ['底层', '可调中层', '顶层'][i];
  const basket = register(
    code,
    'raskog-basket-' + i,
    label + '圆角钢篮',
    'Rounded perforated steel basket',
    'panel',
    [upperW, basketH, depth],
    '暖白折边钢板、冲孔篮底',
    [0, y, 0],
    [0, i === 1 ? 0.065 : 0.11, 0.20],
    [0, 0.13 + i * 0.11, i === 1 ? 0.12 : 0],
    () => buildBasket(i === 1),
    {
      stepIndex: 6 + i * 2,
      ikeaCode: `#10049${6 + i}`,
      unpackPos: [0.36 + i * 0.46, 0, 0.02],
      unpackRot: zero,
    },
  );
  baskets.push(basket);

  const bolts = sides.map((side, j) =>
    register(
      i === 1 ? 'bolt-mid' : 'bolt-basket',
      `raskog-bolt-${i}-${j}`,
      label + (i === 1 ? '加长夹板螺栓' : '夹板内六角螺栓'),
      'Hex socket basket fastener',
      'hardware',
      [i === 1 ? 0.024 : 0.017, 0.011, 0.011],
      '镀锌钢',
      [side * (0.225 - 0.002), y + basketH / 2, 0],
      [side * 0.085, 0, 0],
      [side * 0.13, 0.13 + i * 0.11, i === 1 ? 0.12 : 0],
      buildHexFastener(i === 1 ? 0.018 : 0.012, 0.0046),
      {
        rotation: [0, 0, side * quarter],
        screwAxis: 'x',
        ikeaCode: i === 1 ? '#100494' : '#100493',
        stepIndex: 7 + i * 2,
        unpackPos: [0.54 + i * 0.11 + j * 0.04, 0.0046, 0.42],
        unpackRot: [quarter, 0, 0],
      },
    ),
  );
  basketBolts.push(bolts);
}

// ---------------------------------------------------------------------------
// Camera Framing & Prep Guide (matching billy.ts quality)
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
    case 'A': return [2 * (frameX + tube), height - postStart, frameZ - postZ + 2 * tube];
    case 'B': return [casterX * 2 + 0.024, 0.026, frameZ * 2 + 0.02];
    case 'C': return [0.024, postStart + 0.01, wheelR * 2];
    case 'D':
    case 'E':
    case 'F': return [upperW + 0.04, basketH, depth];
    case 'G': return [0.024, basketH - 0.012, postZ * 2 + 0.022];
    default: return [0.04, 0.04, 0.04];
  }
}

function frame(
  ps: PartSpec[],
  placement: (p: PartSpec) => PartPose,
  stagePose: PartPose,
  direction: Vec3,
): { cameraPos: Vec3; cameraTarget: Vec3 } {
  const vertices: THREE.Vector3[] = [];
  for (const p of ps) {
    const dims = boundsOf(p);
    const m = matrix(stagePose).multiply(matrix(placement(p)));
    for (const sx of sides) {
      for (const sy of sides) {
        for (const sz of sides) {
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
const inverted = pose([0, height, 0], [halfTurn, 0, 0]);

const tools: PrepGuide['tools'] = [
  {
    id: 'allen-key',
    name: '4 mm 内六角扳手（附带）',
    iconKind: 'allen-key',
    required: true,
    workaround: '包装内自带 L 型六角扳手；也可用带 4 mm H4 六角批头的手动螺丝刀拧紧，操作更省力。',
  },
  {
    id: 'wrench',
    name: '开口扳手 / 十字起子',
    iconKind: 'screwdriver',
    required: false,
    workaround: '拧紧脚轮顶盖法兰螺母可用附带薄片扳手或尖嘴钳固定，勿硬撬涂层。',
  },
  {
    id: 'hammer',
    name: '橡胶槌（可选）',
    iconKind: 'hammer',
    required: false,
    workaround: '脚轮卡轴直接手掌按压即可扣入；若套筒较紧，可垫一块厚毛巾用书脊或木柄轻敲轮叉顶部。',
  },
  {
    id: 'cardboard',
    name: '铺地纸箱/软垫',
    iconKind: 'panel-wide',
    required: false,
    workaround: '把外箱瓦楞纸板摊平垫在地上，倒装车架与扣脚轮时能防刮花烤漆和地板。',
  },
];

const checklist: UnpackChecklistItem[] = (
  Object.keys({ ...componentInfo, ...hardwareInfo }) as ItemKey[]
).map((key) => {
  const members = list(key);
  const first = members[0];
  return {
    id: key,
    code: first.partCode,
    name: first.name,
    spec: first.specDetail!,
    qty: members.length,
    iconKind: first.iconKind!,
    partIds: ids(members),
    isHardware: first.category === 'hardware' && !(key in componentInfo),
  };
});

const unpackView = frame(parts, (p) => pose(p.unpackPos!, p.unpackRot!), upright, [0.10, 2.75, 1.05]);
const prepGuide: PrepGuide = {
  tools,
  checklist,
  floorSpace: '1.8 × 1.2 米空地',
  people: '1 人即可轻松完成',
  notInBoxNote: '如组装时需微调中层篮高度，可随时松开中层螺栓并上下移动塑料夹套，无需拆卸底篮与顶篮。',
  unpackCameraPos: unpackView.cameraPos,
  unpackCameraTarget: unpackView.cameraTarget,
  unpackCallouts: (Object.keys(componentInfo) as Code[]).map((code) => {
    const ps = list(code);
    const p = ps[0];
    const pos = [...p.unpackPos!] as Vec3;
    pos[1] += code === 'A' ? 0.06 : 0.05;
    if (code === 'C') pos[0] += 0.12;
    return {
      id: code,
      text: ps.length > 1 ? `${code} ${ps.length}×` : code,
      pos,
      partIds: ids(ps),
    };
  }),
};

// ---------------------------------------------------------------------------
// Step-by-step Guide (12 steps aligned with flagshipLocale.ts) & Build Tasks
// ---------------------------------------------------------------------------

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

function callout(p: PartSpec, text: string, family: PartSpec[] = [p]) {
  return { id: p.id, text, pos: p.assembledPos, partIds: ids(family) };
}

const steps: StepSpec[] = [];
const buildTasks: BuildTask[] = [];

type StepMeta = [
  title: string,
  description: string,
  tip: string,
  disassembleTitle: string,
  disassembleDescription: string,
  disassembleTip: string,
];

function addStep(
  meta: StepMeta,
  active: PartSpec[],
  needs: StepNeedItem[],
  remaining: number,
  stagePose: PartPose,
  options: {
    usesAllenKey?: boolean;
    hardwareBadge?: StepSpec['hardwareBadge'];
    caution?: StepSpec['caution'];
    callouts?: StepSpec['callouts'];
    cameraDir?: Vec3;
  } = {},
) {
  const index = steps.length;
  const visible = parts.filter((p) => p.stepIndex <= index);
  const camDir: Vec3 = options.cameraDir ?? (index < 6 ? [0.68, 0.56, 1.05] : [0.74, 0.36, 1.0]);
  const cam = frame(visible, (p) => pose(p.assembledPos, p.assembledRot), stagePose, camDir);

  steps.push({
    index,
    title: meta[0],
    description: meta[1],
    tip: meta[2],
    disassembleTitle: meta[3],
    disassembleDescription: meta[4],
    disassembleTip: meta[5],
    partIds: ids(active),
    stagePose,
    needItems: needs,
    estimatedMinutesLeft: remaining,
    hardwareSummary: needs.filter((n) => n.qty).map((n) => `${n.name} × ${n.qty}`).join(' · '),
    usesAllenKey: options.usesAllenKey,
    hardwareBadge: options.hardwareBadge,
    caution: options.caution,
    callouts: options.callouts,
    ...cam,
  });
}

function addTask(
  stepIndex: number,
  key: string,
  ps: PartSpec[],
  interaction: BuildInteractionKind,
  label: string,
  sublabel: string,
) {
  buildTasks.push({
    id: 'build-' + key,
    label,
    sublabel,
    partIds: ids(ps),
    primaryPartId: ps[0].id,
    interaction,
    guideStepIndex: stepIndex,
    needsAlignment: interaction === 'snap' || interaction === 'slide-track',
    ...(interaction === 'tap-hammer' ? { tapCount: 3 } : {}),
  });
}

// Step 0: Rear U-frame upside down on padded floor
addStep(
  [
    '倒置摆好后侧 U 形弯管架',
    '在纸板上铺稳后侧 A 管架，令两侧立管塑料堵头朝下、弯管底横梁朝上。',
    '倒装车架能让脚轮接口朝上，一人也能稳稳压入脚轮。',
    '收起后侧 U 形管架',
    '拆下全部钢篮与底梁后，将后侧弯管架平放打包。',
    '管端塑料堵头保留在位，搬运时避免撞弯立管。',
  ],
  [frames[0]],
  [...need([frames[0]]), tool(3)],
  28,
  inverted,
  {
    caution: { icon: 'protect', text: '先在地面垫上包装纸箱，保护管顶与地板' },
    callouts: [{ id: 'A0', text: 'A', pos: [0, height * 0.52, -postZ], partIds: [frames[0].id] }],
  },
);
addTask(0, 'raskog-frame-0', [frames[0]], 'snap', '摆稳后侧 U 形弯管架', '弯管底横梁朝上，立管顶端落垫');

// Step 1: Front U-frame + Bottom H-beam + 2 fixing bolts
addStep(
  [
    '对正前侧弯管架并锁合 H 形底梁',
    '将前侧 A 管架与后侧对称摆齐，把 B 底部 H 形横梁的四个马鞍口扣在底管上，再拧入两颗内六角螺栓。',
    '两根 U 形管架间距保持平行，H 形横梁四个脚轮套筒须全部垂直朝上。',
    '拆下 H 形底梁与前侧管架',
    '倒置推车，用内六角扳手退出底梁两颗螺栓后分离前后 U 形管架。',
    '螺栓旋出后立即装回五金袋，避免小件滚丢。',
  ],
  [frames[1], hBeam, ...baseBolts],
  [...need([frames[1], hBeam, ...baseBolts]), tool(0)],
  24,
  inverted,
  {
    usesAllenKey: true,
    hardwareBadge: { iconKind: 'screw', count: 2 },
    caution: { icon: 'align', text: '确认两道立柱上的中层定位孔同朝外侧，再锁紧底梁' },
    callouts: [
      { id: 'A1', text: 'A', pos: [0, height * 0.52, postZ], partIds: [frames[1].id] },
      { id: 'B', text: 'B', pos: [0, railY, 0], partIds: [hBeam.id] },
    ],
  },
);
addTask(1, 'raskog-frame-1', [frames[1]], 'snap', '对齐前侧 U 形弯管架', '先旋转 180° 使横管与后架朝向一致');
addTask(1, 'raskog-frame-hbase', [hBeam], 'snap', '扣合底部 H 形横梁', '将四处管鞍跨接在前后底管之间');
addTask(1, 'raskog-bolt-base', baseBolts, 'screw', '拧紧底梁固定螺栓', '长按用内六角扳手将两侧底梁锁稳');

// Steps 2–5: 4 Casters (tap-hammer) + 4 locknuts (screw on Step 5)
const casterLabels = ['左后', '左前', '右后', '右前'];
for (let i = 0; i < 4; i++) {
  const isLast = i === 3;
  const active = isLast ? [casters[i], ...casterLocknuts] : [casters[i]];
  const needs = isLast
    ? [...need([casters[i], ...casterLocknuts]), tool(1), tool(2)]
    : [...need([casters[i]]), tool(2)];
  addStep(
    [
      isLast ? '装入第 4 颗万向脚轮并锁紧螺母' : `压入${casterLabels[i]}万向脚轮`,
      isLast
        ? '将右前 C 脚轮插轴压入套筒至卡环咬合，再用螺母锁紧四只脚轮顶轴。'
        : `将${casterLabels[i]} C 万向脚轮的金属插轴垂直对准底梁套筒，轻敲轮叉底座直至卡环到位。`,
      isLast ? '四只脚轮都锁稳后即可翻正车架试推。' : '听到清脆扣合声后轻拉轮叉确认不松脱。',
      `拔出${casterLabels[i]}万向脚轮`,
      isLast ? '先拧松四颗脚轮法兰螺母，再逐一垂直拔出脚轮。' : `托稳底架，垂直拔出${casterLabels[i]}脚轮插轴。`,
      '切勿斜向硬掰轮叉，以免卡簧变形。',
    ],
    active,
    needs,
    20 - i * 2,
    inverted,
    {
      usesAllenKey: isLast,
      hardwareBadge: isLast ? { iconKind: 'bolt', count: 4 } : { iconKind: 'foot', count: 1 },
      callouts: [callout(casters[i], 'C', casters)],
    },
  );
  addTask(
    2 + i,
    `raskog-caster-${i}`,
    [casters[i]],
    'tap-hammer',
    `轻敲卡入${casterLabels[i]}万向脚轮`,
    '连续轻敲三下，将插轴压入 H 形底梁套筒',
  );
  if (isLast) {
    addTask(
      5,
      'raskog-bolt-caster',
      casterLocknuts,
      'screw',
      '拧紧四颗脚轮法兰螺母',
      '锁牢脚轮顶轴，确保转向顺滑不晃动',
    );
  }
}

// Steps 6–11: Flip upright onto wheels & assemble 3 baskets (bottom, adjustable middle with sleeves, top)
const viewUprightDir: Vec3 = [0.74, 0.36, 1.0];

// Step 6: Bottom basket
addStep(
  [
    '翻正车架，滑入底层圆角钢篮',
    '将推车翻正四轮着地，把 D 底层圆角钢篮的套筒对准两侧立柱滑落到底部定位孔位。',
    '卷边朝上、夹板孔位对准底篮安装高度，左右保持水平。',
    '取出底层圆角钢篮',
    '待上层与中层卸下并退出底层螺栓后，双手托住钢篮沿立柱向上提起。',
    '避免单侧倾斜卡住立柱漆面。',
  ],
  [baskets[0]],
  need([baskets[0], ...frames]),
  12,
  upright,
  {
    callouts: [callout(baskets[0], 'D')],
    cameraDir: viewUprightDir,
  },
);
addTask(6, 'raskog-basket-0', [baskets[0]], 'slide-track', '滑入底层圆角钢篮', '沿双立柱套筒平行推入底层位置');

// Step 7: Bottom basket bolts
addStep(
  [
    '拧紧底层钢篮两侧螺栓',
    '在底层钢篮左右夹板外侧各拧入一颗 M6 内六角螺栓，紧贴立柱固定。',
    '先两侧各拧入几圈找平，再依次锁紧。',
    '退出底层夹板螺栓',
    '托住底层钢篮，用内六角扳手逆时针旋出左右两颗螺栓。',
    '拆下的螺栓按层收好，避免与中层加长螺栓混放。',
  ],
  basketBolts[0],
  [...need(basketBolts[0]), tool(0)],
  10,
  upright,
  {
    usesAllenKey: true,
    hardwareBadge: { iconKind: 'screw', count: 2 },
    cameraDir: viewUprightDir,
  },
);
addTask(7, 'raskog-bolt-0', basketBolts[0], 'screw', '拧紧底层夹板螺栓', '长按用内六角扳手锁紧左右夹板');

// Step 8: Middle adjustable plastic sleeves (click-latch) + middle basket (slide-track)
addStep(
  [
    '卡入塑料夹套并滑入可调中层钢篮',
    '在两侧立柱选定同一排高度孔，扣合两片 G 塑料夹套，再将 E 中层圆角钢篮平稳滑入夹套托槽。',
    '中层有多个高度档位，装入前核对左右夹套在同一刻度上。',
    '滑出可调中层钢篮与夹套',
    '退出加长螺栓后托住中层钢篮水平抽出，再掰开两片塑料夹套取下。',
    '塑料夹套成对保管，复装时仍能快速定位。',
  ],
  [...sleeves, baskets[1]],
  need([...sleeves, baskets[1]]),
  7,
  upright,
  {
    hardwareBadge: { iconKind: 'rail-hole', count: 2 },
    caution: { icon: 'align', text: '两侧塑料夹套卡入同一高度档位，中篮才不会倾斜' },
    callouts: [
      callout(sleeves[0], 'G 2×', sleeves),
      callout(baskets[1], 'E'),
    ],
    cameraDir: viewUprightDir,
  },
);
addTask(8, 'raskog-sleeve-mid', sleeves, 'click-latch', '卡入中层可调高度塑料夹套', '在两侧双立柱选定同一高度，扣紧对开塑料套');
addTask(8, 'raskog-basket-1', [baskets[1]], 'slide-track', '滑入可调中层圆角钢篮', '从侧方滑入中篮并稳稳落进塑料夹套');

// Step 9: Middle basket long bolts
addStep(
  [
    '拧紧中层加长固定螺栓',
    '选用两颗 M6 × 22 mm 加长内六角螺栓穿过中篮夹板与塑料夹套，左右交替拧紧。',
    '加长螺栓需顶紧立柱与塑料夹套，确保装满瓶罐也不会下滑。',
    '退出中层加长螺栓',
    '单手托住中篮底部，用内六角扳手拧出左右两颗加长螺栓。',
    '注意区分 22 mm 加长螺栓与上下两层的 14 mm 螺栓。',
  ],
  basketBolts[1],
  [...need(basketBolts[1]), tool(0)],
  5,
  upright,
  {
    usesAllenKey: true,
    hardwareBadge: { iconKind: 'screw', count: 2 },
    cameraDir: viewUprightDir,
  },
);
addTask(9, 'raskog-bolt-1', basketBolts[1], 'screw', '拧紧中层加长固定螺栓', '穿过塑料夹套锁紧中篮两侧，承重更稳固');

// Step 10: Top basket
addStep(
  [
    '滑入顶层圆角钢篮',
    '将 F 顶层圆角钢篮对准四根立柱顶端套入，缓缓放到最上方的定位孔处。',
    '检查顶篮卷边是否与四根立柱的塑料堵头齐平。',
    '取下顶层圆角钢篮',
    '退出顶层两颗螺栓后，双手托住顶篮两端垂直向上提起。',
    '将三只钢篮按大中小或标签叠放，之间垫软纸防刮。',
  ],
  [baskets[2]],
  need([baskets[2]]),
  3,
  upright,
  {
    callouts: [callout(baskets[2], 'F')],
    cameraDir: viewUprightDir,
  },
);
addTask(10, 'raskog-basket-2', [baskets[2]], 'slide-track', '滑入顶层圆角钢篮', '沿四根立柱顶端平稳推入顶篮位置');

// Step 11: Top basket bolts & final wobble check
addStep(
  [
    '锁紧顶层螺栓并试推确认',
    '拧入顶层最后两颗 M6 内六角螺栓并复紧其余各层，轻推车体确认四轮同时着地、转向顺滑。',
    '若推车轻微摇晃，略微松开顶篮螺栓调平车架后再复紧。',
    '卸下顶层夹板螺栓',
    '用内六角扳手退出顶层左右两颗螺栓，开始自上而下拆解推车。',
    '拆下的螺栓与螺母按步骤分袋存放。',
  ],
  basketBolts[2],
  [...need(basketBolts[2]), tool(0)],
  1,
  upright,
  {
    usesAllenKey: true,
    hardwareBadge: { iconKind: 'screw', count: 2 },
    caution: { icon: 'align', text: '完成后推动试滑一圈，确认四只万向轮平稳贴地' },
    cameraDir: viewUprightDir,
  },
);
addTask(11, 'raskog-bolt-2', basketBolts[2], 'screw', '拧紧顶层固定螺栓', '锁紧顶篮两侧完成整车拼装');

for (const p of parts) {
  p.tip = steps[p.stepIndex].tip;
  p.disassembleTip = steps[p.stepIndex].disassembleTip!;
}

const frontView = frame(parts, (p) => pose(p.assembledPos, p.assembledRot), upright, [0.70, 0.37, 1.0]);

export const raskogModel: FurnitureModelDefinition = {
  meta: {
    id: 'raskog',
    series: 'RÅSKOG',
    cnName: '拉斯克 手推车',
    articleNumber: '904.431.40',
    subtitle: '暖哑光白 · 三层圆角钢篮',
    category: 'storage',
    categoryLabel: '储物',
    dimensions: '45 × 35 × 78 cm',
    materialSummary: '粉末涂层钢弯管、冲孔钢篮、可调塑料夹套与四向脚轮',
    difficulty: '适中',
    estimatedMinutes: 30,
    partCount: parts.filter((p) => p.category !== 'hardware').length,
    hardwareCount: parts.filter((p) => p.category === 'hardware').length,
    tagline: '双立柱弯管与底部 H 形横梁撑起三层冲孔钢篮，中层夹套随时调高，四轮灵巧滑行。',
    swatchHex: '#F3F1EB',
    floorRingRadius: 0.405,
    defaultCameraPos: frontView.cameraPos,
    defaultCameraTarget: frontView.cameraTarget,
    heroCameraPos: [0.98, 0.93, 1.53],
    heroCameraTarget: [0, 0.39, 0],
    ikeaUrl: 'https://www.ikea.cn/cn/zh/p/90443140/',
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
