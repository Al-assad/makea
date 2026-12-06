import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { createPanelGeometry, rectangularOutline, type PanelBore } from './lack';
import { FurnitureKit, pair, section, sideTravel, solidBox } from './fjallbo';

const W = 0.600, D = 0.350, H = 1.480;
const TOP_D = 0.220, POST = 0.018, FOOT = 0.012, RAIL = 0.017;
const x = (W - POST) / 2;
const span = W - POST * 2;
const centerY = (H + FOOT) / 2;
const rear = -(D - POST) / 2;
const postZ = (end: number, y: number) => end < 0 ? rear : -rear - (D - TOP_D) * (y - FOOT) / (H - FOOT);
const white = 'matteWhite';
const kit = new FurnitureKit('lerberg', '白色粉末涂层钢');
const shelfYs = [0.205, 0.628, 0.985, 1.355];

const posts = pair.flatMap((side, i) => pair.map((end, j) => kit.board(
  `post-${i}-${j}`, `${i ? '右' : '左'}${j ? '前斜' : '后直'}立柱`,
  [POST, H - FOOT, POST], [side * x, centerY, 0], white, {
    ...sideTravel(side), category: 'frame', iconKind: 'leg',
    tip: '后柱竖直，前柱向上收窄。',
  }, 0, undefined, {
    outline: [
      [FOOT - centerY, postZ(end, FOOT) - POST / 2],
      [H - centerY, postZ(end, H) - POST / 2],
      [H - centerY, postZ(end, H) + POST / 2],
      [FOOT - centerY, postZ(end, FOOT) + POST / 2],
    ], rotation: new THREE.Euler(0, 0, Math.PI / 2),
  },
)));

const feet = pair.flatMap((side, i) => pair.map((end, j) => kit.shape(
  `foot-${i}-${j}`, '浅色防滑脚套', [POST, FOOT, POST],
  [side * x, FOOT / 2, postZ(end, FOOT)], 'plasticLight',
  () => [solidBox([POST, FOOT, POST])],
  { category: 'hardware', material: '防滑橡胶', iconKind: 'foot', trayGroup: 'feet',
    explodeOffset: [side * 0.065, -0.073, end * 0.057], approachOffset: [0, -0.068, 0] },
)));

const topRails = pair.map((side, i) => {
  const front = postZ(1, H);
  // Miter the front end of the cap to follow the sloping upright.
  const zFront = (y: number) => postZ(1, y) - POST / 2;
  const centerZ = (front + rear) / 2;
  return kit.board(`cap-${i}`, '侧架顶部短横管', [POST, POST, front - rear - POST],
    [side * x, H - POST / 2, centerZ], white, { ...sideTravel(side), category: 'rail' }, 0, undefined, {
      outline: [[-POST/2, rear + POST/2 - centerZ], [POST/2, rear + POST/2 - centerZ],
        [POST/2, zFront(H) - centerZ], [-POST/2, zFront(H - POST) - centerZ]],
      rotation: new THREE.Euler(0, 0, Math.PI / 2),
    });
});

const shelves = shelfYs.map((y, level) => {
  const front = postZ(1, y);
  const zCenter = (front + rear) / 2;
  const separation = front - rear;
  const railDepth = 0.015;
  const clearDepth = separation - railDepth;
  const receivers: PanelBore[][] = [[], []];
  const tray = kit.shape(`tray-${level}`, `第 ${level + 1} 层钢网搁板`, [span, RAIL, separation + railDepth],
    [0, y, zCenter], white, () => {
      const cross = pair.map((end, j) => ({
        geometry: createPanelGeometry(rectangularOutline(span, railDepth), RAIL, receivers[j]),
        at: [0, 0, end * separation / 2] as [number, number, number],
      }));
      const frame = [-1, 0, 1].map(side => solidBox([0.012, RAIL, clearDepth], [side * (span - 0.012) / 2, 0, 0]));
      // Two fine welded meshes rest just below the upper lip, one in each bay.
      const wires: THREE.BufferGeometry[] = [];
      const bay = (span - 0.036) / 2;
      for (const side of pair) {
        const cx = side * (bay + 0.012) / 2;
        for (let n = 1; n <= 25; n++) {
          wires.push(new THREE.BoxGeometry(.001, .001, clearDepth)
            .translate(cx + (n / 26 - .5) * bay, .005, 0));
        }
        const count = Math.ceil(clearDepth / .011);
        for (let n = 1; n < count; n++) wires.push(new THREE.BoxGeometry(bay, .001, .001)
          .translate(cx, .006, (n / count - .5) * clearDepth));
      }
      const geometry = mergeGeometries(wires);
      wires.forEach(wire => wire.dispose());
      return [...cross, ...frame, { geometry }];
    }, { approachOffset: [0, 0, .24], explodeOffset: [0, .035, .24 + level * .035] });
  const screws = pair.flatMap((end, j) => {
    const anchor: [number, number, number] = [0, y, postZ(end, y)];
    const beam = { ...tray, spec: { ...tray.spec, assembledPos: anchor },
      size: [span, RAIL, railDepth] as [number, number, number], bores: receivers[j] };
    return pair.map((side, k) => kit.screw(`screw-${level}-${j}-${k}`, posts[k * 2 + j], beam, anchor, 'x', side));
  });
  return { tray, screws };
});

kit.stage('扣好四只脚套', '将脚套压入立柱底端。', '放倒架体后取下脚套。', '脚套应贴合管口。', section(feet, 'click-latch'));
kit.stage('拼合左右侧架', '后柱垂直，前柱倾斜，短横管封住侧架顶部。', '扶住立柱并拆开顶部短横管。', '两个侧架的斜边都朝前。',
  ...pair.map((_, i) => section([posts[2*i], posts[2*i+1], topRails[i]], 'snap', 'y')));
for (const [i, { tray, screws }] of shelves.entries()) {
  kit.stage(`装入第 ${i + 1} 层钢网搁板`, '从前侧滑入搁板，对齐四个角孔，从立柱外侧拧紧螺栓。',
    '托住搁板，交替松开四角螺栓，向前抽出。', '最深的搁板放在最下层。',
    section(tray, 'slide-track'), section(screws, 'screw'));
}

export const lerbergModel = kit.finish({
  id: 'lerberg', series: 'LERBERG', cnName: '勒伯格 搁板架', articleNumber: '601.685.29',
  category: 'shelf', categoryLabel: '书架与搁架', dimensions: '60 × 35 × 148 cm',
  subtitle: '白色梯形钢架 · 四层钢网搁板', materialSummary: '白色烤漆钢管 · 开放式钢网搁板 · 橡胶脚套',
  difficulty: '适中', estimatedMinutes: 25, tagline: '后柱笔直，前柱向顶端收拢，四块钢网搁板逐层变浅。',
  swatchHex: '#F3F1EB',
}, [W, H, D]);
