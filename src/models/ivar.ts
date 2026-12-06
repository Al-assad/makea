import * as THREE from 'three';
import { FurnitureKit, pair, section, sideTravel, solidBox } from './fjallbo';
import type { Vec3 } from '../types/furniture';

const W = 0.890, H = 1.790, D = 0.300;
const LEG = 0.030, LEG_D = 0.032;
const sideX = (W - LEG) / 2, postZ = 0.128;
const span = W - LEG * 2;
const thickness = 0.018, pinR = 0.00265;
const pine = 'pine';
const felt = 'matteCharcoal';
const kit = new FurnitureKit('ivar', '开放式实心松木梯架 · 炭黑毛毡');

const postRows = pair.map((side, i) => pair.map((front, j) =>
  kit.board(`post-${i}-${j}`, `${i ? '右' : '左'}${j ? '前' : '后'}立柱`, [LEG, H, LEG_D],
    [side * sideX, H / 2, front * postZ], pine, {
      ...sideTravel(side), category: 'frame', iconKind: 'leg', material: '实心松木',
      tip: '带孔的立柱面向架内，先辨认两根后柱。',
    })));
const ties = pair.map((side, i) => [0.136, 0.420, 1.087, 1.710].map((y, j) =>
  kit.board(`ladder-tie-${i}-${j}`, `${i ? '右' : '左'}梯架横木档 ${j + 1}`,
    [0.025, 0.034, 2 * postZ - LEG_D], [side * sideX, y, 0], pine,
    { ...sideTravel(side), category: 'rail', iconKind: 'rail-pair' }, 0.0008)));

const pinYs = [1.253, 1.760];
const storageYs = [0.129, 0.539, 0.958];
const rowYs = [
  ...Array.from({ length: 53 }, (_, i) => 0.064 + i * 0.032)
    .filter((y) => pinYs.every((pin) => Math.abs(pin - y) > 0.0075)),
  ...pinYs,
].sort((a, b) => a - b);
const shelfHoles = (radius: number, depth: number): [number, number][] => [[0, radius], [depth, radius], [depth, 0]];
for (const [i, row] of postRows.entries()) {
  const side = pair[i];
  row.forEach((post, j) => {
    const z = pair[j] * postZ;
    for (const y of rowYs) {
      kit.bore(post, [0, y, z], 'x', side === 1 ? -1 : 1, shelfHoles(0.003, 0.011));
      if (j === 0) {
        kit.bore(post, [side * sideX, y, 0], 'z', 1, shelfHoles(0.00235, 0.0065));
      }
    }
  });
}

const pegs = pinYs.map((y, row) => pair.flatMap((side, i) => pair.map((front, j) =>
  kit.shape(`peg-${row}-${i}-${j}`, `第 ${row + 1} 层实物金属托销`, [0.020, pinR * 2, pinR * 2],
    [side * (span / 2 - 0.001), y, front * postZ], 'steel', () => [{
      geometry: new THREE.CylinderGeometry(pinR, pinR, 0.020, 18).rotateZ(Math.PI / 2),
    }], {
      category: 'hardware', material: '镀锌钢', iconKind: 'dowel', trayGroup: 'shelf-pegs',
      explodeOffset: [-side * 0.08, 0, 0.046], approachOffset: [-side * 0.055, 0, 0],
    }))));

const shelves = pinYs.map((y, i) => kit.board(`pine-shelf-${i}`, i ? '顶层松木搁板' : '中上层松木搁板',
  [span - 0.002, thickness, D], [0, y + pinR + thickness / 2, 0], pine, {
    material: '实心松木', explodeOffset: [0, 0.08 + i * 0.06, 0.16], approachOffset: [0, 0.115, 0],
    tip: '让四角同时落在同一高度的四枚托销上。',
  }, 0.0007));

const braceYs = [0.199, 0.911] as const;
const braceMeshT = 0.0011;
const braceRotation = new THREE.Euler(Math.PI / 2, 0, 0);
const braces = pair.map((side, i) => {
  const low = new THREE.Vector2(-side * sideX, braceYs[0]);
  const high = new THREE.Vector2(side * sideX, braceYs[1]);
  const y = (low.y + high.y) / 2;
  const along = high.clone().sub(low).normalize();
  const across = new THREE.Vector2(-along.y, along.x).multiplyScalar(0.0065);
  const lowTip = low.clone().addScaledVector(along, -0.007);
  const highTip = high.clone().addScaledVector(along, 0.007);
  const ring = [
    lowTip.clone().add(across), highTip.clone().add(across),
    highTip.clone().sub(across), lowTip.clone().sub(across),
  ].map((p) => new THREE.Vector2(p.x, y - p.y));
  if (THREE.ShapeUtils.isClockWise(ring)) ring.reverse();
  const z = -postZ - LEG_D / 2 - braceMeshT / 2 - i * 0.00155;
  const strap = kit.board(`diagonal-${i}`, `背部镀锌钢斜拉撑 ${i + 1}`,
    [W - 0.004, braceYs[1] - braceYs[0] + 0.018, braceMeshT], [0, y, z], 'steel', {
      category: 'rail', iconKind: 'rail-pair', material: '镀锌钢', explodeOffset: [0, 0.04 * side, -0.19 - i * 0.055],
      approachOffset: [0, 0, -0.12],
    }, 0, () => i === 0 ? [] : [low, high].map((p) => {
      const ring = new THREE.Shape();
      ring.absarc(0, 0, 0.0044, 0, Math.PI * 2);
      const hole = new THREE.Path();
      hole.absarc(0, 0, 0.0023, 0, Math.PI * 2, true);
      ring.holes.push(hole);
      return {
        geometry: new THREE.ExtrudeGeometry(ring, { depth: 0.00155, bevelEnabled: false, curveSegments: 10 })
          .translate(p.x, p.y - y, braceMeshT / 2),
        surface: 'steel' as const,
      };
    }), {
      outline: ring.map((p) => [p.x, p.y]), rotation: braceRotation, extrusion: braceMeshT,
    });

  const fasteners = [low, high].map((p, j) => {
    const anchor: Vec3 = [p.x, p.y, z];
    const pinHole = 0.00235;
    kit.bore(strap, anchor, 'z', -1, [[0, pinHole], [braceMeshT, pinHole]]);
    kit.bore(strap, anchor, 'z', 1, [[0, pinHole]]);
    kit.bore(postRows[p.x < 0 ? 0 : 1][0], anchor, 'z', -1, shelfHoles(pinHole, 0.011));
    return kit.shape(`brace-screw-${i}-${j}`, '拉撑端头小螺丝', [0.007, 0.007, 0.009],
      [p.x, p.y, z - braceMeshT / 2 - 0.00065], 'steel', () => [
        { geometry: new THREE.CylinderGeometry(0.0033, 0.00305, 0.0013, 20) },
        { geometry: new THREE.CylinderGeometry(0.0017, 0.0017, 0.0085, 16), at: [0, 0.00490, 0], surface: 'metal' },
        { geometry: new THREE.CylinderGeometry(0.00125, 0.00125, 0.00014, 6), at: [0, -0.00064, 0], surface: 'socket' },
      ], {
        category: 'hardware', material: '镀锌钢', iconKind: 'screw', screwAxis: 'z',
        assembledRot: [Math.PI / 2, 0, 0], approachOffset: [0, 0, -0.086], explodeOffset: [0, 0, -0.16],
        trayGroup: 'brace-screws',
      });
  });
  return { strap, fasteners };
});

const storagePegs = storageYs.map((shelfY, row) => pair.flatMap((side, i) => pair.map((front, j) => {
  const y = shelfY - thickness / 2 - pinR;
  const z = front * (postZ - 0.009);
  const at: Vec3 = [side * (span / 2 - 0.001), y, z];
  kit.bore(postRows[i][j], at, 'x', side === 1 ? -1 : 1, shelfHoles(0.003, 0.011));
  return kit.shape(`cabinet-peg-${row}-${i}-${j}`, '下柜金属托销', [0.020, pinR * 2, pinR * 2],
    at, 'steel', () => [{ geometry: new THREE.CylinderGeometry(pinR, pinR, 0.020, 18).rotateZ(Math.PI / 2) }],
    { category: 'hardware', iconKind: 'dowel', material: '镀锌钢', trayGroup: 'cabinet-pegs',
      approachOffset: [-side * 0.055, 0, 0], explodeOffset: [-side * 0.09, 0, 0.045] });
})));
const storageShelves = storageYs.map((y, i) =>
  kit.board(`storage-rail-${i}`, ['门柜下框搁板', '门柜内搁板', '托盘承托板'][i],
    [span - 0.001, thickness, 0.264], [0, y, -0.010], pine, {
      material: '实心松木', explodeOffset: [0, 0.04 + i * 0.025, 0.18], approachOffset: [0, 0, 0.18],
    }, 0.0007));

const doorBottom = 0.138, doorTop = 0.950;
const doorH = doorTop - doorBottom;
const doorW = (span - 0.008) / 2;
const hingeLeaves = pair.flatMap((side, i) => pair.map((end, j) => {
  const outer = span / 2;
  const inner = doorW + 0.002 - 0.024 + 0.011 + 0.0032;
  const size: Vec3 = [outer - inner, 0.025, 0.006];
  return kit.shape(`hinge-receiver-${i}-${j}`, '毡门铰链卡座', size,
    [side * (outer + inner) / 2, (doorTop + doorBottom) / 2 + end * doorH * 0.34, 0.120], 'steel',
    () => [solidBox(size)], {
      category: 'hardware', iconKind: 'rail-hole', material: '镀锌钢', trayGroup: 'door-hinges',
      approachOffset: [-side * 0.038, 0, 0], explodeOffset: [-side * 0.077, 0, 0.08],
    });
}));
const doors = pair.map((side, i) => kit.shape(`felt-door-${i}`, `${i ? '右' : '左'}扇炭黑毛毡门`,
  [doorW, doorH, 0.023], [side * (doorW + 0.004) / 2, (doorTop + doorBottom) / 2, 0.136],
  pine, () => {
    const stile = 0.048, rail = 0.044, doorT = 0.021;
    const hingeX = side * (doorW / 2 - stile / 2);
    return [
      ...pair.map((s) => solidBox([stile, doorH, doorT], [s * (doorW - stile) / 2, 0, 0])),
      ...pair.map((s) => solidBox([doorW - 2 * stile, rail, doorT], [0, s * (doorH - rail) / 2, 0])),
      solidBox([doorW - 2 * stile, doorH - 2 * rail, 0.009], [0, 0, 0.001], felt),
      ...pair.flatMap((end) => [
        solidBox([0.026, 0.029, 0.003], [hingeX, end * doorH * 0.34, -0.012], 'steel'),
        { geometry: new THREE.CylinderGeometry(0.0032, 0.0032, 0.028, 12),
          at: [hingeX + side * 0.011, end * doorH * 0.34, -0.016] as Vec3, surface: 'metal' as const },
      ]),
    ];
  }, {
    iconKind: 'panel', material: '实心松木包边 · 炭黑毛毡 · 暗色铰链',
    explodeOffset: [side * 0.105, 0.025, 0.23], approachOffset: [0, 0, 0.18],
    tip: '托住门板，对好侧边的两只铰链，再扣入。中缝留出均匀间隙。',
  }));

const trayW = span - 0.006, trayD = 0.288, floorT = 0.004, rim = 0.006, trayH = 0.041;
const tray = kit.shape('felt-organizer', '炭黑毛毡多格浅储物盘', [trayW, trayH, trayD],
  [0, 0.958 + thickness / 2, -0.003], felt, () => {
    const innerW = trayW - 2 * rim, innerD = trayD - 2 * rim;
    const wallH = trayH - floorT, wallY = (trayH + floorT) / 2;
    const cell = (innerW - 2 * rim) / 3;
    return [
      solidBox([trayW, floorT, trayD], [0, floorT / 2, 0]),
      ...pair.map((end) => solidBox([trayW, wallH, rim], [0, wallY, end * (trayD - rim) / 2])),
      ...pair.map((side) => solidBox([rim, wallH, innerD], [side * (trayW - rim) / 2, wallY, 0])),
      ...pair.map((side) => solidBox([rim, wallH - 0.003, innerD], [side * (cell + rim) / 2, wallY - 0.0015, 0])),
      solidBox([cell, wallH - 0.003, rim], [cell + rim, wallY - 0.0015, 0.009]),
    ];
  }, {
    iconKind: 'cube', material: '炭黑成型毛毡', approachOffset: [0, 0, 0.24], explodeOffset: [0, 0.03, 0.27],
    tip: '让分隔格开口朝上，从前沿平滑推进承托板。',
  });

kit.stage('合起两片松木梯架', '每侧两根带孔立柱与横木档对齐，孔排朝架内。', '托住两侧梯架，分别平放。', '四根立柱保持垂直且底端贴地。',
  ...postRows.map((row, i) => section([...row, ...ties[i]], 'snap', 'y', i ? '右梯架' : '左梯架')));
kit.stage('装上背部 X 形拉撑', '把两根斜拉撑交叉贴在背柱上，逐个锁紧四个端点。', '先托住两侧梯架，再退螺丝并取下拉撑。', '两条拉撑位于不同平面，交叉处保留间隙。',
  section(braces.map(({ strap }) => strap), 'snap'), section(braces.flatMap(({ fasteners }) => fasteners), 'screw'));
kit.stage('敲入上部搁板托销', '上部每层敲入四枚托销，四角须在同一排孔。', '取下搁板后，沿孔轴拔出托销。', '用木槌轻敲，不要从侧面硬压。',
  ...pegs.map((row, i) => section(row, 'tap-hammer', undefined, i ? '顶层四枚托销' : '中上层四枚托销')));
kit.stage('扣下两块松木搁板', '依次将两块松木搁板放平，前后四角扣在托销上。', '同时托起两端，逐块解除托销。', '顶层木板略低于立柱端面。',
  ...shelves.map((shelf) => section(shelf, 'click-latch')));
kit.stage('安装下部储物框架', '先落下门柜底板与内搁板，再插入上方托盘承托板。', '先取出承托板，再托住下部两板向前抽出。', '先找平下柜，之后再扣门。',
  section(storagePegs.flat(), 'tap-hammer', undefined, '敲入下柜四角托销'),
  ...storageShelves.map((shelf) => section(shelf)));
kit.stage('扣合两扇毛毡门', '从前方挂好左右铰链，按压至扣紧。', '扶好门板，释放铰链后向前取下。', '中央保持均匀窄缝，勿夹住毛毡边缘。',
  section(hingeLeaves, 'click-latch', undefined, '按入四只铰链卡座'),
  ...doors.map((door) => section(door, 'click-latch')));
kit.stage('滑入顶部毛毡分隔盘', '托盘开口朝上，沿着承托板从正面推入。', '取空分格后，从前方水平抽出托盘。', '浅盘落在门柜上方，两块上部搁板保持开放。', section(tray, 'slide-track'));

export const ivarModel = kit.finish({
  id: 'ivar', series: 'IVAR', cnName: '伊娃 搁架单元附储物盒', articleNumber: '394.015.20',
  category: 'shelf', categoryLabel: '书架与搁架', dimensions: '89 × 30 × 179 cm',
  subtitle: '实心松木梯架 · 双扇炭黑毡门 · 多格浅盘',
  materialSummary: '实心松木、镀锌钢十字撑与托销、炭黑毛毡门板及分隔盘',
  difficulty: '适中', estimatedMinutes: 40,
  tagline: '两层开放松木搁板之下设有一对松木框毛毡门，顶部浅盘分格收纳小物。',
  swatchHex: '#D3B687',
  ikeaUrl: 'https://www.ikea.cn/cn/zh/p/ivar-yi-wa-ge-jia-dan-yuan-fu-chu-wu-he-song-mu-s39401520/',
}, [W, H, D]);
