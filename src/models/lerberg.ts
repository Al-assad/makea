import * as THREE from 'three';
import { rackGuide, rackWallClip } from './vittsjo';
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
    ...sideTravel(side), explodeOffset: [side * .18, 0, end * .08], category: 'frame', iconKind: 'leg',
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
    [side * x, H - POST / 2, centerZ], white, { ...sideTravel(side), explodeOffset: [side * .18, .12, 0], category: 'rail' }, 0, undefined, {
      outline: [[-POST/2, rear + POST/2 - centerZ], [POST/2, rear + POST/2 - centerZ],
        [POST/2, zFront(H) - centerZ], [-POST/2, zFront(H - POST) - centerZ]],
      rotation: new THREE.Euler(0, 0, Math.PI / 2),
    });
});

const ties = [FOOT + .048, H - RAIL / 2].map((y, i) =>
  kit.board(`cross-back-${i}`, i ? '后框顶横梁' : '后框底横梁', [span, RAIL, POST],
    [0, y, rear], white, { category: 'rail', iconKind: 'rail-pair',
      explodeOffset: [0, i ? .12 : -.04, -.17], approachOffset: [0, 0, -.12] }));
const tieBolts = ties.flatMap((tie, i) => pair.map((side, j) =>
  kit.screw(`screw-back-${i}-${j}`, posts[j * 2], tie, tie.spec.assembledPos, 'x', side)));
const clip = rackWallClip(kit, ties[1], .19);

const shelves = shelfYs.map((y, level) => {
  const front = postZ(1, y);
  const zCenter = (front + rear) / 2;
  const separation = front - rear;
  const railDepth = 0.015;
  const clearDepth = separation - railDepth;
  const receivers: PanelBore[][] = [[], []];
  const tray = kit.shape(`tray-${level}`, `第 ${level + 1} 层折边钢板`, [span, RAIL, separation + railDepth],
    [0, y, zCenter], white, () => {
      const cross = pair.map((end, j) => ({
        geometry: createPanelGeometry(rectangularOutline(span, railDepth), RAIL, receivers[j]),
        at: [0, 0, end * separation / 2] as [number, number, number],
      }));
      const gauge = .0012;
      const skin = solidBox([span, gauge, clearDepth], [0, (RAIL - gauge) / 2, 0]);
      const hems = pair.map(side => solidBox([gauge, RAIL - gauge, clearDepth],
        [side * (span - gauge) / 2, -gauge / 2, 0]));
      const returns = pair.map(side => solidBox([.009, gauge, clearDepth],
        [side * (span / 2 - gauge - .0045), (gauge - RAIL) / 2, 0]));
      // Two hat-section stiffeners welded to the underside of the tray.
      const ribs = pair.flatMap(side => {
        const z = side * clearDepth / 4;
        return [
          ...pair.map(edge => solidBox([span - .024, .008, gauge],
            [0, RAIL / 2 - gauge - .004, z + edge * .006])),
          solidBox([span - .024, gauge, .0132], [0, RAIL / 2 - 1.5 * gauge - .008, z]),
        ];
      });
      return [...cross, skin, ...hems, ...returns, ...ribs];
    }, { material: '粉末涂层折边钢板', approachOffset: [0, .03, .19], explodeOffset: [0, .06, .24 + level * .045] });
  const screws = pair.flatMap((end, j) => {
    const anchor: [number, number, number] = [0, y, postZ(end, y)];
    const beam = { ...tray, spec: { ...tray.spec, assembledPos: anchor },
      size: [span, RAIL, railDepth] as [number, number, number], bores: receivers[j] };
    return pair.map((side, k) => kit.screw(`screw-${level}-${j}-${k}`, posts[k * 2 + j], beam, anchor, 'x', side));
  });
  for (const end of receivers) {
    for (const bore of end) bore.profile = [[0, .00615], [.005, .00615], [.005, .004], [.016, .004], [.016, 0]];
  }
  // Hex nuts fit into recesses at the ends of the folded tray.
  const nuts = pair.flatMap((end, j) => pair.map((side, k) =>
    kit.shape(`hex-nut-${level}-${j}-${k}`, '层板端部六角螺母', [.005, .012, .012],
      [side * (span / 2 - .0025), y, postZ(end, y)], 'metal', () => {
        const shape = new THREE.Shape();
        for (let n = 0; n < 6; n++) {
          const a = n * Math.PI / 3;
          const xy = [.006 * Math.cos(a), .006 * Math.sin(a)] as const;
          if (n === 0) shape.moveTo(...xy);
          else shape.lineTo(...xy);
        }
        shape.closePath();
        const hole = new THREE.Path();
        hole.absarc(0, 0, .0034, 0, 2 * Math.PI, true);
        shape.holes.push(hole);
        return [{ geometry: new THREE.ExtrudeGeometry(shape, { depth: .005, bevelEnabled: false })
          .translate(0, 0, -.0025).rotateY(Math.PI / 2) }];
      }, { category: 'hardware', iconKind: 'cam-lock', material: '镀锌钢', trayGroup: 'tray-nuts',
        approachOffset: [side * .08, 0, 0], explodeOffset: [side * .085, 0, 0] })));
  return { tray, screws, nuts };
});

kit.stage('扣好四只脚套', '将脚套压入立柱底端。', '放倒架体后取下脚套。', '脚套应贴合管口。', section(feet, 'click-latch'));
kit.stage('拼合侧架并固定后框', '把短横管装在侧架顶部，两人扶住侧架并对齐后框两根横梁。锁紧横梁螺栓，再把防倾倒角码固定在顶梁下方和墙面。',
  '扶稳架体，先拆墙端紧固件和角码，再拆后框横梁和侧架顶管。', '两个侧架的斜边都朝前。墙端紧固件按墙体材质选配。',
  ...pair.map((_, i) => section([posts[2*i], posts[2*i+1], topRails[i]], 'snap', 'y')),
  ...ties.map(tie => section(tie)), section(tieBolts, 'screw'), section(clip.leaf), section(clip.bolt, 'screw'));
for (const [i, { tray, screws, nuts }] of shelves.entries()) {
  kit.stage(`装入第 ${i + 1} 层折边钢板`, '将螺母嵌入层板两端的定位窝，托住折边朝下的层板对齐立柱孔，从外侧交替拧紧四枚螺栓。',
    '托住层板，松开四角螺栓，向前抽出层板，收好端部螺母。', '最深的搁板放在最下层。',
    section(nuts, 'snap'), section(tray, 'snap'), ...screws.map(screw => section(screw, 'screw')));
}

export const lerbergModel = kit.finish({
  id: 'lerberg', series: 'LERBERG', cnName: '勒伯格 搁板架', articleNumber: '601.685.29',
  category: 'shelf', categoryLabel: '书架与搁架', dimensions: '60 × 35 × 148 cm',
  subtitle: '白色梯形钢架 · 四层折边钢板', materialSummary: '白色烤漆钢管 · 背面双加强筋折边钢板 · 橡胶脚套',
  difficulty: '适中', estimatedMinutes: 25, tagline: '后柱笔直，前柱向顶端收拢，四块折边钢板逐层变浅。',
  swatchHex: '#F3F1EB',
}, [W, H, D]);

rackGuide(lerbergModel, [
  { name: '后直柱', members: [posts[0], posts[2]], origin: [-1.22 - rear,POST/2,0], pitch: [.04,0,0], rotation: [Math.PI/2,Math.PI/2,0] },
  { name: '前斜柱', members: [posts[1], posts[3]], origin: [-1.03,POST/2,0], pitch: [.19,0,0], rotation: [Math.PI/2,Math.PI/2,0] },
  { name: '侧架顶横管', members: topRails, origin: [-.60,.01,-.70], pitch: [.065,0,0] },
  { name: '后框横梁', members: ties, origin: [-.23,.009,-.68], pitch: [0,0,.055] },
  ...shelves.map(({tray}, i) => ({ name: tray.spec.name, members: [tray],
    origin: [-.26,.009,-.38 + i * .35] as [number,number,number], pitch: [0,0,0] as [number,number,number] })),
  { name: '脚套', members: feet, origin: [.24,.006,-.59], pitch: [.055,0,0] },
  { name: '框架连接螺栓', members: [...tieBolts, ...shelves.flatMap(s => s.screws)], origin: [.24,.006,-.38],
    pitch: [.065,0,0], columns: 5, rowPitch: .055 },
  { name: '层板端部螺母', members: shelves.flatMap(s => s.nuts), origin: [.24,.006,.10], pitch: [.055,0,0], columns: 4, rowPitch: .05 },
  { name: '防倾倒角码', members: [clip.leaf], origin: [.24,.003,.50], pitch: [0,0,0] },
  { name: '角码螺栓', members: [clip.bolt], origin: [.33,.006,.50], pitch: [0,0,0], rotation: [0,0,Math.PI/2] },
], [25,23,14,10,7,4], '约 2 × 2 米，给长立柱留出完整的一边。', {
  [posts[0].spec.id]: [-x, centerY, rear],
  [posts[1].spec.id]: [x, centerY, postZ(1, centerY)],
  ...clip.calloutPositions,
  ...Object.fromEntries(shelves.map(({ nuts }) => [nuts[0].spec.id, nuts[3].spec.assembledPos])),
});
