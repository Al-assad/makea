import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { createBeveledBoard, createRoundedRectShape, finalizeBuiltPart } from '../three/materials';
import { socketScrew, stoolAssembly, zero, type Surface } from './kyrre';
import { focus } from './basingenStep';
import type { FurnitureModelDefinition, PartSpec, Vec3 } from '../types/furniture';
const kit = stoolAssembly('glostad-ottoman', 0.41);
const lacquer: Surface[1] = [0x343433, true];
const legs: PartSpec[] = [],
  screws: PartSpec[] = [],
  shoes: PartSpec[] = [];
const corners = [
  [-1, 1],
  [1, 1],
  [-1, -1],
  [1, -1],
] as const;
const cushionY = 0.301;
function upholstery(id: string) {
  const geometry = new RoundedBoxGeometry(0.58, 0.212, 0.68, 7, 0.036);
  const p = geometry.getAttribute('position'),
    normals = geometry.getAttribute('normal'),
    uv = geometry.getAttribute('uv');
  for (let i = 0; i < p.count; i++) {
    const x = p.getX(i),
      y = p.getY(i),
      z = p.getZ(i);
    const dome = Math.max(0, 1 - (x / 0.29) ** 2) * Math.max(0, 1 - (z / 0.34) ** 2);
    p.setY(i, y + 0.003 * dome * Math.max(0, y / 0.106));
    // Map the thread in metres so the weave has the same density on all faces.
    if (Math.abs(normals.getY(i)) > 0.64) uv.setXY(i, x, z);
    else if (Math.abs(normals.getX(i)) > 0.64) uv.setXY(i, z, y);
    else uv.setXY(i, x, y);
  }
  geometry.computeVertexNormals();
  const size = 32,
    data = new Uint8Array(size * size * 4);
  for (let y = 0; y < size; y++)
    for (let x = 0; x < size; x++) {
      const warp = Math.floor(x / 4),
        weft = Math.floor(y / 4);
      const top = (warp + weft) % 2 === 0;
      const thread = top ? x % 4 : y % 4;
      const tone = 166 + (thread === 1 || thread === 2 ? 24 : 0) + ((x * 13 + y * 7) % 11);
      data.set([tone, tone, tone + 1, 255], (y * size + x) * 4);
    }
  const map = new THREE.DataTexture(data, size, size);
  map.wrapS = map.wrapT = THREE.RepeatWrapping;
  map.repeat.set(42, 42);
  map.magFilter = THREE.LinearFilter;
  map.generateMipmaps = true;
  map.minFilter = THREE.LinearMipmapLinearFilter;
  map.colorSpace = THREE.SRGBColorSpace;
  map.needsUpdate = true;
  const fabric = new THREE.MeshStandardMaterial({ color: 0x686969, map, roughness: 0.98 });
  const mesh = new THREE.Mesh(geometry, fabric),
    group = new THREE.Group(),
    meshes: THREE.Mesh[] = [mesh];
  // Piping follows the cushion shoulder just below the top rounding.
  for (const [y, w, d] of [
    [0.076, 0.578, 0.678],
    [-0.081, 0.574, 0.674],
  ]) {
    const outline = createRoundedRectShape(w, d, 0.038).getPoints(14);
    if (outline[0].distanceToSquared(outline[outline.length - 1]) < 1e-10) outline.pop();
    const path = new THREE.CurvePath<THREE.Vector3>();
    for (const [i, a] of outline.entries()) {
      const b = outline[(i + 1) % outline.length];
      path.add(new THREE.LineCurve3(new THREE.Vector3(a.x, y, a.y), new THREE.Vector3(b.x, y, b.y)));
    }
    const welt = new THREE.TubeGeometry(path, 200, 0.00165, 8, true);
    meshes.push(new THREE.Mesh(welt, new THREE.MeshStandardMaterial({ color: 0x484948, roughness: 0.97 })));
  }
  for (const m of meshes) {
    m.castShadow = m.receiveShadow = true;
    group.add(m);
  }
  const edge = new THREE.LineSegments(new THREE.EdgesGeometry(geometry, 42), new THREE.LineBasicMaterial({ color: 0x4d4c4c, transparent: true, opacity: 0.22 }));
  group.add(edge);
  return finalizeBuiltPart(id, { group, meshes, edges: [edge] }, false);
}
const pad = kit.piece(
  'upholstered-cushion',
  'A',
  '深灰织物软包',
  'panel',
  '580 × 680 mm',
  '泡沫和深灰织物',
  'panel-wide',
  [0, cushionY, 0],
  zero,
  [0, 0.185, 0],
  [-0.35, 0.109, -0.12],
  [Math.PI, 0, 0],
  upholstery,
);
const base = kit.piece('underframe', 'B', '座底支承框', 'frame', '带四块角接板', '黑色涂层钢', 'frame', [0, 0.195, 0], zero, [0, -0.061, 0], [0.3, 0.012, -0.12], zero, () => {
  const pieces: Surface[] = [];
  for (const sign of [-1, 1]) {
    pieces.push([createBeveledBoard(0.497, 0.019, 0.018, 0.003, 0.0015).translate(0, 0, sign * 0.278), lacquer]);
    pieces.push([createBeveledBoard(0.018, 0.019, 0.539, 0.003, 0.0015).translate(sign * 0.24, 0, 0), lacquer]);
  }
  for (const [sx, sz] of corners) pieces.push([createBeveledBoard(0.053, 0.006, 0.059, 0.008, 0.001).translate(sx * 0.227, -0.007, sz * 0.266), lacquer]);
  return pieces;
});

for (const [i, [sx, sz]] of corners.entries()) {
  const bottom = new THREE.Vector3(sx * 0.26, 0.011, sz * 0.301);
  const top = new THREE.Vector3(sx * 0.227, 0.183, sz * 0.266);
  const axis = top.clone().sub(bottom),
    center = bottom.clone().lerp(top, 0.5);
  const pitch = new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), axis.clone().normalize());
  const rotation = new THREE.Euler().setFromQuaternion(pitch),
    rot: Vec3 = [rotation.x, rotation.y, rotation.z];
  const l = axis.length();
  legs.push(
    kit.piece(
      'tube-leg-' + i,
      'C',
      '外斜圆管腿',
      'leg',
      'Ø 24 mm 黑钢管',
      '涂层钢',
      'leg',
      center.toArray() as Vec3,
      rot,
      [sx * 0.115, -0.103, sz * 0.096],
      [-0.41 + i * 0.149, 0.016, 0.345],
      [Math.PI / 2, 0, 0],
      () => {
        const shape = [
          [0.0096, -l / 2],
          [0.012, -l / 2],
          [0.012, l / 2],
          [0.0096, l / 2],
          [0.0096, -l / 2],
        ];
        const tube = new THREE.LatheGeometry(
          shape.map(([r, y]) => new THREE.Vector2(r, y)),
          40,
        );
        // A horizontal lug is welded to the sloping tube at its upper end.
        const plate = createBeveledBoard(0.046, 0.005, 0.049, 0.006, 0.0009)
          .applyQuaternion(pitch.clone().invert())
          .translate(0, l / 2, 0);
        return [
          [tube, lacquer],
          [plate, lacquer],
        ];
      },
    ),
  );
  const screw = kit.piece(
    'mount-bolt-' + i,
    'D',
    '腿座内六角螺栓',
    'hardware',
    'M6 × 26 mm',
    '镀锌钢',
    'screw',
    [top.x - sx * 0.015, 0.179, top.z - sz * 0.008],
    zero,
    [sx * 0.155, -0.134, sz * 0.12],
    [0.17 + i * 0.057, 0.007, 0.37],
    [Math.PI / 2, 0, 0],
    (id) => socketScrew(id, 0.026),
  );
  screw.screwAxis = 'y';
  screws.push(screw);
  shoes.push(
    kit.piece(
      'tube-glide-' + i,
      'E',
      '圆管脚塞',
      'hardware',
      'Ø 25 mm',
      '热塑弹性体',
      'foot',
      [bottom.x, 0.006, bottom.z],
      rot,
      [sx * 0.12, -0.166, sz * 0.11],
      [0.17 + i * 0.057, 0.008, 0.45],
      zero,
      () => {
        const profile = [
          [0, -0.004],
          [0.01, -0.004],
          [0.0125, -0.002],
          [0.0125, 0.004],
          [0.0094, 0.006],
          [0.0094, 0.014],
          [0, 0.014],
        ];
        return [
          [
            new THREE.LatheGeometry(
              profile.map(([r, y]) => new THREE.Vector2(r, y)),
              32,
            ),
            [0x2c2b2b],
          ],
        ];
      },
    ),
  );
}
const lay = kit.step(
  '倒放软包座体',
  '将织物面放在摊平的包装纸上，露出座底。',
  '双手托起软包，避免接触尖角。',
  '留出四个腿座周围的操作空间。',
  [pad],
  true,
  focus(pad, 1, '座面外沿的包边沿四个圆角连续延伸', '先清除纸箱上的硬物。'),
);
kit.task(lay, '垫好并倒放软包', [pad], 'snap');
const seatFrame = kit.step(
  '定位座底支承框',
  '将四角接板对准座底的腿座位置。',
  '托住支承框并沿座底取下。',
  '长边顺着软包的进深方向。',
  [base],
  true,
  focus(base, 1, '接板与管框连成承托面', '保持四角接板同时贴合。'),
);
kit.task(seatFrame, '就位座底框', [base], 'snap');
for (const [pair, indexes] of [
  [0, [0, 3]],
  [1, [1, 2]],
] as const) {
  const ls = indexes.map((i) => legs[i]),
    bs = indexes.map((i) => screws[i]);
  const st = kit.step('连接第' + (pair + 1) + '对角的斜腿', '把腿顶接板贴到座底框，沿座底法线旋入螺栓。', '托住斜腿，旋出螺栓并收起。', '管脚朝对应的外角张开。', [...ls, ...bs], true, {
    ...focus(bs[0], 2, '螺栓连接腿顶焊片与座底角板', '带入螺纹后再收紧。', 'cam-bolt'),
    usesAllenKey: true,
  });
  for (const [i, leg] of ls.entries()) kit.task(st, '对准第' + (pair * 2 + i + 1) + '条钢管腿', [leg], 'snap');
  kit.task(st, '锁紧这对角上的螺栓', bs, 'screw');
}
const ends = kit.step(
  '压入脚塞',
  '将脚塞压入四个管口，再把脚凳扶正。',
  '沿管轴从脚端取下脚塞。',
  '宽圆面必须完整覆盖管口。',
  shoes,
  true,
  focus(shoes[0], 4, '软脚塞的窄端嵌在中空管内', '翻正前检查四个脚端都已覆盖。'),
);
kit.task(ends, '压好前腿脚塞', shoes.slice(0, 2), 'click-latch');
kit.task(ends, '压好后腿脚塞', shoes.slice(2), 'click-latch');
kit.step(
  '翻正落地',
  '握住框架两侧翻正，让四条外斜圆腿同时着地。',
  '倒放脚凳以便检查底部。',
  '轻压座面四角，检查框架稳定。',
  [pad],
  false,
  focus(pad, 1, '脚凳翻正后的座面与圆角包边', '确认各连接位牢靠再承重。'),
  true,
);
export const glostadOttomanModel: FurnitureModelDefinition = kit.finish({
  id: 'ikea-10595934',
  series: 'GLOSTAD',
  cnName: '鲁斯达 脚凳',
  articleNumber: '105.959.34',
  category: 'stool',
  categoryLabel: '软包脚凳',
  dimensions: '58 × 68 × 41 cm',
  subtitle: '深灰织物与外斜圆管腿',
  materialSummary: '织物、泡沫、涂层钢管和脚塞',
  difficulty: '轻松',
  estimatedMinutes: 15,
  tagline: '大块深灰软包由四条细钢腿托起，圆角包边勾出长方座面的轮廓。',
  swatchHex: '#555555',
  floorRingRadius: 0.5,
  defaultCameraPos: [0.95, 0.65, 1.12],
  defaultCameraTarget: [0, 0.205, 0],
  heroCameraPos: [0.84, 0.59, 1.07],
  heroCameraTarget: [0, 0.205, 0],
});
glostadOttomanModel.prepGuide!.unpackCameraPos = [0, 2.23, 0.96];
