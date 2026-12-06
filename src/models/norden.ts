import * as THREE from 'three';
import {
  createBeveledBoard,
  createDowelGroup,
  createStudioMaterialPalette,
  finalizeBuiltPart,
  type StudioMaterialPalette,
  type StudioSurfaceKey,
} from '../three/materials';
import { buildPanelPart, createPanelGeometry, rectangularOutline, type PanelBore } from './panelGeometry';
import type {
  BuildInteractionKind, BuildTask, BuiltPartObject, FurnitureModelDefinition, PartPose,
  PartSpec, PrepGuide, StageCallout, StepSpec, Vec3,
} from '../types/furniture';

const width = 1.520;
const depth = 0.800;
const height = 0.740;
const topT = 0.026;
const underside = height - topT;
const centerW = 0.200;
const leafPivot = 0.104;
const leafW = width / 2 - leafPivot;
const wallX = 0.070;
const wallT = 0.020;
const gateX = 0.090;
const gateZ = 0.336;
const cabinetD = 0.714;
const quarter = Math.PI / 2;
const sides = [-1, 1] as const;
const levels = [0.240, 0.414, 0.588];
const zero: Vec3 = [0, 0, 0];

type Side = typeof sides[number];
type Piece = { geometry: THREE.BufferGeometry; position: Vec3; surface: StudioSurfaceKey };
type Builder = (p: StudioMaterialPalette, id: string) => BuiltPartObject;
type PartInput = Pick<PartSpec, 'assembledPos' | 'unpackPos' | 'explodeOffset' | 'approachOffset'> &
  Partial<Pick<PartSpec, 'unpackRot' | 'assembledRot' | 'screwAxis'>>;

const inventory = {
  A: ['中央台面', '20 × 80 × 2.6 cm', 'panel-wide', 'panel'],
  B: ['桦木折翼', '65.6 × 80 × 2.6 cm', 'panel-wide', 'panel'],
  C: ['柜体侧框', '71.4 × 71.4 × 2 cm', 'frame-left', 'frame'],
  D: ['柜体横撑', '12 × 5 × 3 cm', 'rail-pair', 'rail'],
  E: ['硬木抽屉导轨', '67 × 1.4 × 1.6 cm', 'rail-pair', 'rail'],
  F: ['旋转门式支撑腿', '54.4 × 71.4 cm', 'frame-left', 'leg'],
  G: ['双面储物抽屉', '11.7 × 34.9 × 16.4 cm', 'panel', 'panel'],
  H: ['定位木销', 'Ø 8 × 30 mm', 'dowel', 'hardware'],
  I: ['内六角结构螺栓', 'M6 × 35 mm', 'bolt', 'hardware'],
  J: ['折翼合页定片', '轴向 Ø 8 × 44 mm', 'rail-hole', 'hardware'],
  K: ['折翼合页动片', '25 × 44 mm', 'rail-hole', 'hardware'],
  L: ['支撑腿轴座', '轴向 Ø 10 × 30 mm', 'rail-hole', 'hardware'],
  M: ['支撑腿转轴动片', '25 × 30 mm', 'rail-hole', 'hardware'],
  N: ['合页及导轨螺丝', 'Ø 4 × 14–20 mm', 'screw', 'hardware'],
} as const;

type Code = keyof typeof inventory;
const entries: { spec: PartSpec; build: Builder }[] = [];
const groups = new Map<Code, PartSpec[]>();

function register(code: Code, key: string, enName: string, stepIndex: number, input: PartInput, build: Builder) {
  const [name, dimensions, iconKind, category] = inventory[code];
  const id = `norden-${key}`;
  const spec: PartSpec = {
    id, name, enName, category, dimensions, iconKind, stepIndex,
    material: code === 'G' ? '桦木前板与侧板 · 纤维板底板' : category !== 'hardware' || code === 'H' ? '实心桦木' : '镀锌钢',
    partCode: code, specDetail: dimensions, trayGroup: category === 'hardware' ? `norden-${code}` : undefined,
    assembledRot: zero, unpackRot: zero, tip: '', disassembleTip: '', ...input,
  };
  entries.push({ spec, build });
  const members = groups.get(code) ?? [];
  members.push(spec);
  groups.set(code, members);
  return spec;
}

const list = (code: Code) => groups.get(code)!;
const ids = (parts: PartSpec[]) => parts.map((part) => part.id);
const pose = (pos: Vec3, rot: Vec3 = zero): PartPose => ({ pos, rot });

function block(size: Vec3, position: Vec3 = zero, surface: StudioSurfaceKey = 'birchLight', radius = 0.0015): Piece {
  return { geometry: createBeveledBoard(...size, radius, radius / 3), position, surface };
}

function cylinder(radius: number, length: number, position: Vec3, alongZ = false, surface: StudioSurfaceKey = 'metal'): Piece {
  const geometry = new THREE.CylinderGeometry(radius, radius, length, 20);
  if (alongZ) geometry.rotateX(quarter);
  return { geometry, position, surface };
}

function composite(pieces: () => Piece[], wood: boolean): Builder {
  return (p, id) => {
    const group = new THREE.Group();
    const meshes: THREE.Mesh[] = [];
    const edges: THREE.LineSegments[] = [];
    for (const piece of pieces()) {
      const mesh = new THREE.Mesh(piece.geometry, p[piece.surface].clone());
      mesh.position.set(...piece.position);
      mesh.castShadow = mesh.receiveShadow = true;
      const edge = new THREE.LineSegments(new THREE.EdgesGeometry(piece.geometry, 38), p.edge.clone());
      edge.position.copy(mesh.position);
      group.add(mesh, edge);
      meshes.push(mesh);
      edges.push(edge);
    }
    return finalizeBuiltPart(id, { group, meshes, edges }, wood);
  };
}

function bore(bores: PanelBore[], mouth: Vec3, axis: PanelBore['axis'], side: Side, radius: number, length: number) {
  bores.push({ mouth, axis, side, profile: [[0, radius], [length, radius], [length, 0]] });
}

function board(size: Vec3, bores: PanelBore[], surface: StudioSurfaceKey = 'birchLight'): Builder {
  return (p, id) => buildPanelPart(
    id, createPanelGeometry(rectangularOutline(size[0], size[2]), size[1], bores), p[surface], p.edge,
  );
}

// Parallel hinges let one leaf stay down while the other reaches its horizontal stop.
const topBores: PanelBore[] = [];
const center = register('A', 'center-top', 'Fixed center top', 0, {
  assembledPos: [0, height - topT / 2, 0],
  unpackPos: [0, topT / 2, -0.620],
  explodeOffset: [0, 0.18, 0],
  approachOffset: zero,
}, board([centerW, topT, depth], topBores));

const leafHinges = [-0.265, 0.265];
const movingLeaves = new Map<Side, PartSpec[]>();
const fixedHinges: PartSpec[] = [];
const topScrews: PartSpec[] = [];
const topMovingScrews: PartSpec[] = [];
const gateScrews: PartSpec[] = [];
const gateFlapScrews: PartSpec[] = [];
const slideScrews: PartSpec[] = [];

function screw(key: string, step: number, point: Vec3, rot: Vec3, approachOffset: Vec3, axis: 'x' | 'y' | 'z', explodeOffset: Vec3, length = 0.014) {
  const i = groups.get('N')?.length ?? 0;
  return register('N', key, 'Hinge or guide screw', step, {
    assembledPos: point,
    assembledRot: rot,
    unpackPos: [-0.43 + (i % 8) * 0.038, 0.004, 0.79 + Math.floor(i / 8) * 0.047],
    unpackRot: [quarter, 0, 0],
    explodeOffset,
    approachOffset,
    screwAxis: axis,
  }, composite(() => [
    cylinder(0.002, length, [0, length / 2, 0]),
    cylinder(0.0035, 0.002, zero),
    block([0.004, 0.0005, 0.0008], [0, -0.001, 0], 'socket', 0.0001),
    block([0.0008, 0.0005, 0.004], [0, -0.001, 0], 'socket', 0.0001),
  ], false));
}

for (const [i, side] of sides.entries()) {
  const moving: PartSpec[] = [];
  movingLeaves.set(side, moving);
  const leafBores: PanelBore[] = [];
  const pivot: Vec3 = [side * leafPivot, underside, 0];
  const leaf = register('B', `leaf-${side}`, 'Drop leaf', 0, {
    assembledPos: pivot,
    unpackPos: [side * 0.180, 0, -0.620],
    explodeOffset: [side * 0.23, 0.12, 0],
    approachOffset: [side * 0.15, 0, 0],
  }, (p, id) => {
    const geometry = createPanelGeometry(rectangularOutline(leafW, depth), topT, leafBores);
    geometry.translate(side * leafW / 2, topT / 2, 0);
    return buildPanelPart(id, geometry, p.birchLight, p.edge);
  });
  moving.push(leaf);
  for (const [j, z] of leafHinges.entries()) {
    fixedHinges.push(register('J', `leaf-hinge-fixed-${i}-${j}`, 'Fixed leaf hinge and pin', 1, {
      assembledPos: [pivot[0], underside, z],
      unpackPos: [-0.43 + j * 0.055, 0.005, -0.02 + i * 0.08],
      explodeOffset: [side * 0.12, -0.10, z * 0.18],
      approachOffset: [0, -0.075, 0],
    }, composite(() => [
      block([0.027, 0.0024, 0.044], [-side * 0.017, -0.0012, 0], 'metal', 0.0004),
      cylinder(0.0034, 0.046, zero, true),
      ...[-0.015, 0.015].map((end) => cylinder(0.004, 0.012, [0, 0, end], true)),
    ], false)));
    const flap = register('K', `leaf-hinge-flap-${i}-${j}`, 'Moving leaf hinge plate', 1, {
      assembledPos: [pivot[0], underside, z],
      unpackPos: [-0.23 + j * 0.060, 0.005, -0.02 + i * 0.08],
      explodeOffset: [side * 0.21, -0.07, z * 0.18],
      approachOffset: [0, -0.075, 0],
    }, composite(() => [
      block([0.026, 0.0024, 0.044], [side * 0.016, -0.0012, 0], 'metal', 0.0004),
      cylinder(0.004, 0.016, zero, true),
    ], false));
    moving.push(flap);
    for (const dz of [-0.013, 0.013]) {
      const fixedX = side * (leafPivot - 0.021);
      const movingX = side * (leafPivot + 0.018);
      bore(topBores, [fixedX, -topT / 2, z + dz], 'y', -1, 0.0021, 0.014);
      bore(leafBores, [movingX - pivot[0] - side * leafW / 2, -topT / 2, z + dz], 'y', -1, 0.0021, 0.014);
      topScrews.push(screw(`leaf-fixed-screw-${i}-${j}-${dz}`, 1, [fixedX, underside - 0.003, z + dz], zero, [0, -0.055, 0], 'y', [side * 0.12, -0.15, z * 0.18]));
      const movingScrew = screw(`leaf-flap-screw-${i}-${j}-${dz}`, 1, [movingX, underside - 0.003, z + dz], zero, [0, -0.055, 0], 'y', [side * 0.21, -0.13, z * 0.18]);
      moving.push(movingScrew);
      topMovingScrews.push(movingScrew);
    }
  }
}

const structuralBolts: PartSpec[] = [];
function structureBolt(key: string, step: number, point: Vec3, rot: Vec3, approach: Vec3, axis: 'x' | 'y', explodeOffset: Vec3) {
  const i = structuralBolts.length;
  const spec = register('I', key, 'Structural hex socket bolt', step, {
    assembledPos: point, assembledRot: rot,
    unpackPos: [-0.49 + (i % 6) * 0.045, 0.006, 0.55 + Math.floor(i / 6) * 0.057],
    unpackRot: [quarter, 0, 0], explodeOffset, approachOffset: approach, screwAxis: axis,
  }, composite(() => [
    cylinder(0.0058, 0.003, zero),
    cylinder(0.003, 0.035, [0, 0.018, 0]),
    { geometry: new THREE.CylinderGeometry(0.003, 0.003, 0.0008, 6), surface: 'socket', position: [0, -0.0014, 0] },
  ], false));
  structuralBolts.push(spec);
  return spec;
}

const topDowels: PartSpec[] = [];
const wallBolts: PartSpec[] = [];
const braceBolts: PartSpec[] = [];
const caseWalls: PartSpec[] = [];
const guides: PartSpec[] = [];
const gateFixed: PartSpec[] = [];
const movingGates = new Map<Side, PartSpec[]>();
const baseBraces: PartSpec[] = [];

for (const [i, side] of sides.entries()) {
  const x = side * wallX;
  const wallBores: PanelBore[] = [];
  const cleats: { pos: Vec3; bores: PanelBore[] }[] = [];
  const wall = register('C', `cabinet-side-${i}`, 'Cabinet side post and panel frame', 2, {
    assembledPos: [x, underside / 2, 0],
    unpackPos: [side * 0.880, wallT / 2, 0.210],
    unpackRot: [0, 0, -side * quarter],
    explodeOffset: [side * 0.17, -0.035, 0],
    approachOffset: [0, -0.13, 0],
  }, composite(() => [
    {
      geometry: createPanelGeometry(rectangularOutline(wallT, cabinetD), underside, wallBores),
      position: zero, surface: 'birchLight',
    },
    ...cleats.map(({ pos, bores }): Piece => ({
      geometry: createPanelGeometry(rectangularOutline(0.020, 0.044), 0.018, bores),
      position: pos, surface: 'birch',
    })),
  ], true));
  caseWalls.push(wall);
  for (const [j, z] of [-0.255, 0.255].entries()) {
    bore(wallBores, [0, underside / 2, z], 'y', 1, 0.0042, 0.016);
    bore(topBores, [x, -topT / 2, z], 'y', -1, 0.0042, 0.016);
    topDowels.push(register('H', `cabinet-dowel-${i}-${j}`, 'Locating dowel', 2, {
      assembledPos: [x, underside, z],
      unpackPos: [-0.32 + j * 0.045, 0.004, 0.44 + i * 0.05],
      unpackRot: [quarter, 0, 0],
      explodeOffset: [side * 0.10, -0.08, z * 0.18],
      approachOffset: [0, -0.065, 0],
    }, (p, id) => finalizeBuiltPart(id, createDowelGroup(p.dowel, p.edge, 0.030, 0.004), true, true)));
    // Upper cleats below the tabletop leave a straight drive path for the screws.
    const zBolt = z + 0.043;
    bore(topBores, [side * 0.051, -topT / 2, zBolt], 'y', -1, 0.0032, 0.017);
    wallBolts.push(structureBolt(`cabinet-bolt-${i}-${j}`, 2,
      [side * 0.051, underside - 0.020, zBolt], zero, [0, -0.065, 0], 'y', [side * 0.13, -0.09, z * 0.18]));
    cleats.push({
      pos: [-side * 0.019, underside / 2 - 0.009, zBolt],
      bores: [
        { mouth: [0, -0.009, 0], axis: 'y', side: -1, profile: [[0, 0.0032], [0.018, 0.0032]] },
        { mouth: [0, 0.009, 0], axis: 'y', side: 1, profile: [[0, 0.0032]] },
      ],
    });
  }

  for (const z of [-0.310, 0.310]) {
    wallBores.push({
      mouth: [side * wallT / 2, 0.099 - underside / 2, z], axis: 'x', side,
      profile: [[0, 0.0032], [wallT, 0.0032]],
    });
    wallBores.push({
      mouth: [-side * wallT / 2, 0.099 - underside / 2, z], axis: 'x', side: (-side) as Side,
      profile: [[0, 0.0032]],
    });
  }

  // Paired wooden runners cross the cabinet front-to-back. Opposing drawers share
  // the channel on each level, with a central stop and clearance between the boxes.
  for (const [j, y] of levels.entries()) {
    const guideY = y - 0.087;
    const guideX = side * 0.053;
    const guideBores: PanelBore[] = [];
    guides.push(register('E', `drawer-guide-${i}-${j}`, 'Full-depth wooden drawer guide', 3, {
      assembledPos: [guideX, guideY, 0],
      unpackPos: [0.33 + (i * 3 + j) * 0.028, 0.008, 0.24],
      explodeOffset: [-side * 0.08, 0.03 + j * 0.024, 0.11],
      approachOffset: [-side * 0.08, 0, 0],
    }, composite(() => [
      {
        geometry: createPanelGeometry(rectangularOutline(0.014, 0.670), 0.016, guideBores),
        position: zero, surface: 'birchLight',
      },
      block([0.014, 0.010, 0.022], [0, 0.010, 0], 'birch'),
    ], true)));
    for (const [k, z] of [-0.260, 0.260].entries()) {
      bore(wallBores, [-side * wallT / 2, guideY - underside / 2, z], 'x', (-side) as Side, 0.0021, 0.008);
      guideBores.push({ mouth: [-side * 0.007, 0, z], axis: 'x', side: (-side) as Side, profile: [[0, 0.0021], [0.014, 0.0021]] });
      guideBores.push({ mouth: [side * 0.007, 0, z], axis: 'x', side, profile: [[0, 0.0021]] });
      slideScrews.push(screw(`rail-screw-${i}-${j}-${k}`, 3, [side * 0.046, guideY, z], [0, 0, -side * quarter],
        [-side * 0.065, 0, 0], 'x', [-side * 0.12, 0.015 + j * 0.024, 0.14], 0.020));
    }
  }

  const pivot: Vec3 = [side * gateX, 0, side * gateZ];
  const gate = register('F', `gate-${i}`, 'Swing-out gate leg', 4, {
    assembledPos: pivot,
    unpackPos: [side * 0.180, 0.013, -1.830],
    unpackRot: [quarter, 0, 0],
    explodeOffset: [side * 0.18, -0.05, side * 0.13],
    approachOffset: [side * 0.12, 0, 0],
  }, composite(() => [
    block([0.042, 0.680, 0.022], [side * 0.028, 0.360, 0]),
    block([0.040, 0.710, 0.026], [side * 0.522, 0.355, 0], 'birch'),
    block([0.453, 0.048, 0.022], [side * 0.2755, 0.650, 0]),
    block([0.453, 0.048, 0.022], [side * 0.2755, 0.109, 0]),
    block([0.033, 0.004, 0.024], [side * 0.522, underside - 0.002, 0], 'rubber', 0.0004),
  ], true));
  const moving: PartSpec[] = [gate];
  movingGates.set(side, moving);
  for (const [j, y] of [0.168, 0.577].entries()) {
    gateFixed.push(register('L', `gate-hinge-fixed-${i}-${j}`, 'Vertical hinge pin and cabinet plate', 4, {
      assembledPos: [pivot[0], y, pivot[2]],
      unpackPos: [0.13 + j * 0.06, 0.017, 0.04 + i * 0.068],
      explodeOffset: [side * 0.12, -0.06, side * 0.11],
      approachOffset: [side * 0.10, 0, 0],
    }, composite(() => [
      cylinder(0.0038, 0.033, zero),
      ...[-0.010, 0.010].map((end) => cylinder(0.005, 0.009, [0, end, 0])),
      block([0.012, 0.030, 0.009], [-side * 0.006, 0, 0], 'metal', 0.0004),
      block([0.002, 0.030, 0.024], [-side * 0.011, 0, -side * 0.009], 'metal', 0.0004),
    ], false)));
    moving.push(register('M', `gate-hinge-flap-${i}-${j}`, 'Moving gate hinge plate', 4, {
      assembledPos: [pivot[0], y, pivot[2]],
      unpackPos: [0.65 + j * 0.065, 0.008, 0.85 + i * 0.068],
      explodeOffset: [side * 0.17, -0.06, side * 0.14],
      approachOffset: [side * 0.085, 0, 0],
    }, composite(() => [
      cylinder(0.005, 0.010, zero),
      block([0.022, 0.025, 0.002], [side * 0.015, 0, -side * 0.012], 'metal', 0.0004),
    ], false)));
    for (const dy of [-0.007, 0.007]) {
      const screwZ = pivot[2] - side * 0.010;
      bore(wallBores, [side * wallT / 2, y + dy - underside / 2, screwZ], 'x', side, 0.0021, 0.014);
      gateScrews.push(screw(`gate-screw-${i}-${j}-${dy}`, 4, [side * (wallX + wallT / 2 + 0.003), y + dy, screwZ],
        [0, 0, side * quarter], [side * 0.065, 0, 0], 'x', [side * 0.15, -0.01, side * 0.16]));
      const flapScrew = screw(`gate-flap-screw-${i}-${j}-${dy}`, 4,
        [pivot[0] + side * 0.021, y + dy, pivot[2] - side * 0.014],
        [side * quarter, 0, 0], [0, 0, -side * 0.045], 'z', [side * 0.19, -0.01, side * 0.15]);
      gateFlapScrews.push(flapScrew);
      moving.push(flapScrew);
    }
  }
}

for (const [i, z] of [-0.310, 0.310].entries()) {
  const braceY = 0.099;
  const braceBores: PanelBore[] = [];
  baseBraces.push(register('D', `base-brace-${i}`, 'Lower cabinet spreader', 2, {
    assembledPos: [0, braceY, z],
    unpackPos: [0.29 + i * 0.14, 0.025, -0.16],
    explodeOffset: [0, -0.09, z * 0.45],
    approachOffset: [0, -0.10, 0],
  }, board([0.120, 0.050, 0.030], braceBores)));
  for (const [j, side] of sides.entries()) {
    const wallXOuter = side * (wallX + wallT / 2);
    bore(braceBores, [side * 0.060, 0, 0], 'x', side, 0.0031, 0.016);
    braceBolts.push(structureBolt(`base-bolt-${i}-${j}`, 2, [wallXOuter + side * 0.002, braceY, z],
      [0, 0, side * quarter], [side * 0.065, 0, 0], 'x', [side * 0.15, -0.12, z * 0.40]));
  }
}

const drawersByFace = new Map<Side, PartSpec[]>();
for (const [i, face] of sides.entries()) {
  const batch: PartSpec[] = [];
  drawersByFace.set(face, batch);
  const faceRot: Vec3 = [0, face === 1 ? 0 : Math.PI, 0];
  for (const [j, y] of levels.entries()) {
    const boxDepth = 0.337;
    const frontZ = boxDepth / 2;
    const drawer = register('G', `drawer-${i}-${j}`, face === 1 ? 'Front drawer' : 'Rear drawer', 6 + i, {
      assembledPos: [0, y, face * 0.1835],
      assembledRot: faceRot,
      unpackPos: [0.055 + j * 0.165, 0.082, 0.790 + i * 0.410],
      explodeOffset: [0, 0.018 + 0.036 * j, face * (0.22 + 0.04 * j)],
      approachOffset: [0, 0, face * 0.38],
    }, composite(() => {
      // Shape the open finger notch directly into the solid birch front.
      const shape = new THREE.Shape();
      shape.moveTo(-0.0585, -0.082);
      shape.lineTo(0.0585, -0.082);
      shape.lineTo(0.0585, 0.082);
      shape.lineTo(0.025, 0.082);
      shape.quadraticCurveTo(0.020, 0.058, 0, 0.058);
      shape.quadraticCurveTo(-0.020, 0.058, -0.025, 0.082);
      shape.lineTo(-0.0585, 0.082);
      shape.closePath();
      const front = new THREE.ExtrudeGeometry(shape, { depth: 0.012, bevelEnabled: false, curveSegments: 8 });
      return [
        { geometry: front, position: [0, 0, frontZ], surface: 'birchLight' },
        block([0.113, 0.005, boxDepth], [0, -0.0785, 0], 'birch'),
        block([0.096, 0.118, 0.011], [0, -0.017, -frontZ + 0.0055]),
        ...sides.map((s) => block([0.009, 0.122, boxDepth], [s * 0.052, -0.015, 0])),
      ];
    }, true));
    batch.push(drawer);
  }
}

const parts = entries.map(({ spec }) => spec);
const checklist: PrepGuide['checklist'] = (Object.keys(inventory) as Code[]).map((code) => {
  const [name, spec, iconKind, category] = inventory[code];
  const members = list(code);
  return { id: code, code, name, spec, iconKind, qty: members.length, partIds: ids(members), isHardware: category === 'hardware' };
});
const tools: PrepGuide['tools'] = [
  { id: 'allen', name: '4 mm 内六角扳手', iconKind: 'allen-key', required: true, workaround: '可用同规格六角批头配手动柄。' },
  { id: 'screwdriver', name: '十字螺丝刀', iconKind: 'screwdriver', required: true, workaround: '可用与螺槽吻合的十字批头配手动柄。' },
  { id: 'mallet', name: '橡胶槌', iconKind: 'hammer', required: false, workaround: '木销先手压，必要时隔一块废木轻敲。' },
  { id: 'mat', name: '厚垫布', iconKind: 'panel-wide', required: true, workaround: '将两个包装箱摊开垫在桦木桌面下面。' },
];

const prepGuide: PrepGuide = {
  tools,
  checklist,
  floorSpace: '约 2.5 × 3.3 米，桌子两端留出抽屉操作空间',
  people: '两人，抬桌和试放折翼时各托一侧',
  unpackCameraPos: [0.17, 5.52, 1.69],
  unpackCameraTarget: [0, 0, -0.24],
  unpackCallouts: (['A', 'B', 'C', 'D', 'E', 'F', 'G', 'H', 'I', 'J', 'K', 'L', 'M', 'N'] as const).map((code) => {
    const family = list(code);
    const [x, y, z] = family[0].unpackPos!;
    const pos: Vec3 = code === 'B' ? [-0.49, 0.06, z] : code === 'F' ? [x - 0.28, 0.06, z + 0.35] : [x, y + 0.036, z];
    return { id: code, text: `${code} × ${family.length}`, pos, partIds: ids(family) };
  }),
};

const upsideDown = pose([0, height, 0], [Math.PI, 0, 0]);
const upright = pose(zero);

function callout(part: PartSpec, text: string, pos: Vec3 = part.assembledPos): StageCallout {
  return { id: part.id, text, pos, partIds: [part.id] };
}

function rotateFamily(overrides: Record<string, PartPose>, family: PartSpec[], pivot: Vec3, rot: Vec3) {
  const euler = new THREE.Euler(...rot);
  const spin = new THREE.Quaternion().setFromEuler(euler);
  for (const part of family) {
    const pos = new THREE.Vector3(...part.assembledPos).sub(new THREE.Vector3(...pivot)).applyEuler(euler).add(new THREE.Vector3(...pivot));
    const rotation = new THREE.Euler().setFromQuaternion(spin.clone().multiply(new THREE.Quaternion().setFromEuler(new THREE.Euler(...part.assembledRot))));
    const approachOffset = new THREE.Vector3(...part.approachOffset).applyEuler(euler).toArray();
    overrides[part.id] = { pos: pos.toArray(), rot: [rotation.x, rotation.y, rotation.z], approachOffset };
  }
}

function fold(index: number, loweredSides: Side[]) {
  const overrides = Object.fromEntries(parts.filter((part) => part.stepIndex <= index).map((p) => [p.id, pose(p.assembledPos, p.assembledRot)]));
  for (const side of loweredSides) {
    rotateFamily(overrides, movingLeaves.get(side)!, [side * leafPivot, underside, 0], [0, 0, -side * quarter]);
    rotateFamily(overrides, movingGates.get(side)!, [side * gateX, 0, side * gateZ], [0, quarter, 0]);
  }
  return overrides;
}

type Guidance = Pick<StepSpec, 'caution' | 'callouts' | 'hardwareBadge' | 'loupe' | 'usesAllenKey'>;
const steps: StepSpec[] = [];
function step(
  title: string, description: string, disassembleTitle: string, disassembleDescription: string,
  active: PartSpec[], stagePose: PartPose, cameraPos: Vec3, cameraTarget: Vec3, minutes: number,
  detail: Guidance, gear: number[] = [], partOverrides?: StepSpec['partOverrides'],
) {
  const partIds = ids(active);
  const needItems = checklist.flatMap((item) => {
    const matches = item.partIds.filter((id) => partIds.includes(id));
    return matches.length ? [{
      iconKind: item.iconKind, code: item.code, name: item.name, spec: item.spec, qty: String(matches.length), highlightPartIds: matches,
    }] : [];
  });
  steps.push({
    index: steps.length, title, description, disassembleTitle, disassembleDescription,
    tip: detail.caution?.text ?? description,
    disassembleTip: disassembleDescription,
    partIds, needItems: [...needItems, ...gear.map((i) => ({ iconKind: tools[i].iconKind, name: tools[i].name, qty: '1' }))],
    hardwareSummary: needItems.map(({ name, qty }) => `${name} × ${qty}`).join(' · '),
    stagePose, cameraPos, cameraTarget, estimatedMinutesLeft: minutes, partOverrides, ...detail,
  });
}

const leaves = list('B');
const flaps = list('K');
const frames = list('F');
const frontDrawers = drawersByFace.get(1)!;
const backDrawers = drawersByFace.get(-1)!;
const bearings = list('M');
const folded = fold(5, [-1, 1]);
const singleLeaf = fold(6, [-1]);
const overhead: Vec3 = [0.69, 2.17, 2.01];
const undersideView: Vec3 = [1.18, 1.49, 2.18];

step('将三块台面倒扣排齐', '在厚垫布上摊开中央台面与两块折翼，使长边合页孔相对。',
  '收起三块台面', '拆下合页后两人分别抬起折翼，垫纸收存。', [center, ...leaves],
  upsideDown, overhead, [0, 0.03, 0], 55, {
    caution: { icon: 'protect', text: '桦木台面与合页边缘都要垫实，避免拖动长边。' },
    callouts: [callout(center, 'A'), callout(leaves[0], 'B', [-0.44, height, 0]), callout(leaves[1], 'B', [0.44, height, 0])],
  }, [3]);

step('装好左右两条折翼转轴', '每条接缝装两副金属合页，定片贴中央板，动片贴折翼，逐组锁入十字螺丝。',
  '卸下折翼合页', '托住两块折翼，将每副合页的十字螺丝退出后分别收起。', [...fixedHinges, ...flaps, ...topScrews, ...topMovingScrews],
  upsideDown, overhead, [0, 0.03, 0], 49, {
    hardwareBadge: { iconKind: 'screw', count: topScrews.length + topMovingScrews.length },
    caution: { icon: 'align', text: '同一条边的两个销轴须共线，先排齐合页再锁紧螺丝。' },
    callouts: [callout(fixedHinges[1], 'J', [-leafPivot - 0.05, underside, 0.265]), callout(flaps[1], 'K', [-leafPivot + 0.05, underside, 0.265])],
  }, [1]);

step('倒扣组装中央柜体', '将四枚木销轻敲入中央台面，落入两侧柜框，插合底横撑，再均匀拧紧结构螺栓。',
  '拆开中央柜体', '倒扣保护桌面后，支住两侧柜框，卸下底横撑和桌面连接螺栓。', [...topDowels, ...caseWalls, ...baseBraces, ...wallBolts, ...braceBolts],
  upsideDown, undersideView, [0, 0.37, 0], 39, {
    usesAllenKey: true,
    hardwareBadge: { iconKind: 'bolt', count: structuralBolts.length },
    loupe: { kind: 'dowel-tap', anchorPos: topDowels[0].assembledPos, caption: '打入约半截木销，与柜框顶端孔对正。' },
    caution: { icon: 'align', text: '两侧柜框保持平行，底横撑就位后再锁紧。' },
    callouts: [callout(caseWalls[0], 'C'), callout(baseBraces[baseBraces.length - 1], 'D')],
  }, [0, 2]);

step('固定三层贯通式木滑轨', '每层两条硬木滑轨由前贯通至后，中央限位挡分开同层的两只抽屉。',
  '卸下木滑轨', '六只抽屉取出后，拧下木轨固定螺丝，逐对收起。', [...guides, ...slideScrews],
  upsideDown, undersideView, [0, 0.37, 0], 31, {
    hardwareBadge: { iconKind: 'screw', count: slideScrews.length },
    caution: { icon: 'align', text: '每对轨道同高，螺帽须压平以免擦碰抽屉。' },
    callouts: [callout(guides[1], 'E')],
  }, [1]);

step('挂上两副旋转支撑腿', '将轴座固定在柜体对角的立面上，装好对应动片和门式支撑腿，确认两组转轴都能独立转动。',
  '卸下旋转支撑腿', '先用手托住支撑腿框，再卸下轴座并平放。', [...gateFixed, ...gateScrews, ...bearings, ...frames, ...gateFlapScrews],
  upsideDown, undersideView, [0, 0.38, 0], 23, {
    hardwareBadge: { iconKind: 'screw', count: gateScrews.length + gateFlapScrews.length },
    caution: { icon: 'align', text: '上下轴座对齐，手指避开动片和门腿间隙。' },
    callouts: [callout(frames[1], 'F', [0.61, 0.38, gateZ]), callout(gateFixed[0], 'L')],
  }, [1]);

step('翻转立起，收成 26 厘米', '两人扶住柜体与两翼，将桌子翻正。托住翼板，依次把门腿转入柜侧，再缓慢放下翼板。',
  '倒扣桌子', '先取出抽屉。托住折翼并让另一人一起抬柜体，翻到铺垫的地面。', [center, ...leaves, ...frames],
  upright, [1.13, 1.13, 1.66], [0, 0.37, 0], 14, {
    caution: { icon: 'two-people', text: '翻转时两人分侧托持，搬动前握持固定柜体。' },
    callouts: [callout(center, 'A'), callout(leaves[1], 'B · 收拢', [0.13, 0.38, 0.10])],
  }, [3], folded);

step('装入后侧三只抽屉，打开单翼', '从后侧沿三层木轨分别送入抽屉。托起右翼并完全转出右侧支撑腿，形成 89 厘米桌面。',
  '退出后侧抽屉并收起右折翼', '空抽屉可沿木轨平拉。扶稳右翼后将支撑腿收向柜侧，慢慢放下翼板。', backDrawers,
  upright, [1.18, 1.13, -1.79], [0.27, 0.40, 0], 9, {
    caution: { icon: 'align', text: '确认右门腿顶上的承托垫已贴住右翼，再松手。' },
    callouts: [callout(backDrawers[1], 'G × 3', [0, levels[1], -0.361]), callout(leaves[1], 'B · 单翼', [0.48, height, 0])],
  }, [], singleLeaf);

step('装入前侧三只抽屉，展开双翼', '从前侧滑入余下三只抽屉，再托起左翼并完全转出门腿。两块折翼齐平时，桌面展开至 152 厘米。',
  '退出前侧抽屉并收起左折翼', '平拉取出前侧三只抽屉。抬稳左翼后收回门式支撑腿，再把翼板慢慢放下。', frontDrawers,
  upright, [1.35, 1.17, 2.03], [0, 0.39, 0], 4, {
    caution: { icon: 'align', text: '放置物品前先确认两侧门腿独立撑稳，折叠时保持抽屉闭合。' },
    callouts: [callout(frontDrawers[1], 'G × 3', [0, levels[1], 0.361]), callout(leaves[0], 'B · 全开', [-0.48, height, 0])],
  });

for (const part of parts) {
  part.tip = steps[part.stepIndex].tip;
  part.disassembleTip = steps[part.stepIndex].disassembleTip!;
}

const buildTasks: BuildTask[] = [];
function task(guideStepIndex: number, key: string, parts: PartSpec[], interaction: BuildInteractionKind, label: string, sublabel: string) {
  buildTasks.push({
    id: `norden-${key}`, guideStepIndex, label, sublabel,
    partIds: ids(parts), primaryPartId: parts[0].id,
    needsAlignment: interaction === 'snap' || interaction === 'slide-track',
    interaction,
    ...(interaction === 'tap-hammer' ? { tapCount: 3 } : {}),
  });
}

task(0, 'center', [center], 'snap', '倒扣中央台面', '底面朝上，沿长边留出折翼位置。');
task(0, 'leaves', leaves, 'snap', '对齐两侧折翼', '三块台面朝下，保持两条合页缝平行。');
task(1, 'leaf-hinges', [...fixedHinges, ...flaps], 'snap', '对齐四副折翼合页', '每条接缝的两副合页销轴同线。');
task(1, 'leaf-hinge-screws', [...topScrews, ...topMovingScrews], 'screw', '锁紧折翼合页', '沿两条接缝锁紧十字螺丝。');
task(2, 'doweling', topDowels, 'tap-hammer', '轻敲四枚木销', '木销露出一半，便于插合柜侧。');
task(2, 'cabinet', caseWalls, 'snap', '落入中央柜体两侧', '两侧柜框对齐中央台面的木销。');
task(2, 'braces', baseBraces, 'snap', '合上前后底横撑', '底横撑保持两侧净距一致。');
task(2, 'structure-bolts', structuralBolts, 'screw', '拧紧柜体内六角螺栓', '顶端垫块螺栓与底横撑螺栓逐一锁紧。');
task(3, 'guides', guides, 'snap', '对齐三层木滑轨', '每层两根贯穿柜体，中央挡块同线。');
task(3, 'guide-screws', slideScrews, 'screw', '拧牢木滑轨', '每条木轨两端各锁一枚。');
task(4, 'gate-pivots', gateFixed, 'snap', '对正支撑腿轴座', '左右轴座分列柜体对角。');
task(4, 'gate-screws', gateScrews, 'screw', '固定上下轴座', '逐个检查轴座定位。');
task(4, 'gates', [...frames, ...bearings], 'click-latch', '扣合两扇门式支撑腿', '让动片与轴座对正，再转动测试。');
task(4, 'gate-flap-screws', gateFlapScrews, 'screw', '锁紧门腿动片', '固定在门腿内侧，转动时检查螺丝是否擦碰柜侧。');
task(6, 'back-drawers', backDrawers, 'slide-track', '立起桌子，装入后侧三只抽屉', '折翼可先收拢，抽屉底边顺木轨推入。');
task(7, 'front-drawers', frontDrawers, 'slide-track', '装入前侧三只抽屉并展翼', '所有抽屉入位后把两侧门腿摆出承托翼板。');

export const nordenModel: FurnitureModelDefinition = {
  meta: {
    id: 'norden', series: 'NORDEN', cnName: '诺顿 折叠餐桌', articleNumber: '704.223.94',
    category: 'table', categoryLabel: '折叠餐桌', dimensions: '152 × 80 × 74 cm',
    subtitle: '实心桦木 · 双折翼与六只双面抽屉',
    materialSummary: '桦木桌面与支撑架、纤维板抽屉底、镀锌钢合页',
    tagline: '收拢仅宽 26 厘米，双翼展开即成 152 厘米长桌，前后各三只抽屉。',
    difficulty: '进阶', estimatedMinutes: 55, swatchHex: '#DDBD90',
    partCount: parts.filter((part) => part.category !== 'hardware').length,
    hardwareCount: parts.filter((part) => part.category === 'hardware').length,
    floorRingRadius: 0.92,
    defaultCameraPos: [1.38, 1.14, 2.10], defaultCameraTarget: [0, 0.38, 0],
    heroCameraPos: [1.32, 1.01, 1.83], heroCameraTarget: [0, 0.35, 0],
  },
  parts,
  prepGuide,
  steps,
  buildTasks,
  buildParts() {
    const palette = createStudioMaterialPalette();
    return new Map(entries.map(({ spec, build }) => [spec.id, build(palette, spec.id)]));
  },
};
