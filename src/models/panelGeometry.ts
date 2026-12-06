import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import {
  createCamLockGroup,
  createHexScrewGroup,
  finalizeBuiltPart,
  type StudioMaterialPalette,
} from '../three/materials';
import type { Vec3 } from '../types/furniture';

export type Outline = [number, number][];
export type BoreProfile = [depth: number, radius: number][];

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
