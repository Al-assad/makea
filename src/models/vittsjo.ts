import * as THREE from 'three';
import type { FurnitureModelDefinition, PartSpec, Vec3 } from '../types/furniture';
import { createPanelGeometry, rectangularOutline } from './lack';
import { FurnitureKit, section, solidBox, steelRack, pair } from './fjallbo';

// Both tall racks use a folded clip bolted to the upper rear rail.
export function rackWallClip(kit: FurnitureKit, beam: ReturnType<FurnitureKit['board']>, x: number) {
  const [ , y, z] = beam.spec.assembledPos;
  const thickness = .002;
  const depth = .034;
  const underside = y - beam.size[1] / 2;
  const back = z + .008 - depth;
  const leaf = kit.board('gusset-wall', '后梁防倾倒角码', [.028, thickness, depth],
    [x, underside - thickness / 2, back + depth / 2], 'steel', {
      category: 'hardware', iconKind: 'wall-bracket', material: '折弯镀锌钢',
      approachOffset: [0, -.08, 0], explodeOffset: [0, -.12, -.10],
    }, 0, () => {
      const geometry = createPanelGeometry(rectangularOutline(.028, .034), thickness, [
        { axis: 'y', side: 1, mouth: [0, thickness / 2, 0], profile: [[0, .0035], [thickness, .0035]] },
        { axis: 'y', side: -1, mouth: [0, -thickness / 2, 0], profile: [[0, .0035]] },
      ]).rotateX(Math.PI / 2);
      return [{ geometry, at: [0, .016, -depth / 2 + thickness / 2] }];
    });
  const bolt = kit.screw('screw-wall-clip', leaf, beam, [x, underside, z], 'y', -1);
  // Place one label at the upper folded lip and the other along the screw's insertion axis.
  const calloutPositions: Record<string, Vec3> = {
    [leaf.spec.id]: [x, underside + .032, back],
    [bolt.spec.id]: [x, bolt.spec.assembledPos[1] - .035, z],
  };
  return { leaf, bolt, calloutPositions };
}

type RackGroup = { name: string; members: { spec: PartSpec }[]; origin: Vec3; pitch: Vec3; columns?: number; rowPitch?: number; rotation?: Vec3 };

export function rackGuide(model: FurnitureModelDefinition, groups: RackGroup[], remaining: number[], floorSpace: string,
  calloutPositions: Record<string, Vec3>) {
  const checklist = groups.map(({ name, members, origin, pitch, columns = members.length, rowPitch = 0, rotation }, i) => {
    const code = String.fromCharCode(65 + i);
    members.forEach(({ spec }, j) => {
      spec.partCode = code;
      spec.unpackPos = origin.map((v, axis) => v + (j % columns) * pitch[axis]) as Vec3;
      spec.unpackPos[2] += Math.floor(j / columns) * rowPitch;
      spec.unpackRot = rotation ?? spec.assembledRot;
    });
    const part = members[0].spec;
    return { id: part.id, code, name, spec: part.dimensions, qty: members.length,
      iconKind: part.iconKind!, partIds: members.map(p => p.spec.id), isHardware: part.category === 'hardware' };
  });
  model.prepGuide = {
    floorSpace, people: '建议两人，一人扶框，一人对孔锁紧。',
    tools: [
      { id: 'hex', name: '匹配螺头的内六角扳手', iconKind: 'allen-key', required: true,
        workaround: '可用同规格内六角批头，完全插入螺头再转动。' },
      { id: 'cover', name: '铺地软垫', iconKind: 'panel', required: false, workaround: '展开外箱纸板，先移走订书钉。' },
    ],
    checklist, unpackCameraPos: [0, 5.1, 1.8], unpackCameraTarget: [0, 0, 0],
    notInBoxNote: '请按墙体材质另配墙端紧固件。',
    unpackCallouts: groups.map(({ members, name }, i) => ({
      id: members[0].spec.id, text: checklist[i].code, sub: name,
      pos: members[0].spec.unpackPos!, partIds: checklist[i].partIds,
    })),
  };
  for (const step of model.steps) {
    step.estimatedMinutesLeft = remaining[step.index];
    step.disassembleTip = step.disassembleDescription;
    step.needItems = checklist.flatMap(item => {
      const ids = item.partIds.filter(id => step.partIds.includes(id));
      return ids.length ? [{ code: item.code, name: item.name, iconKind: item.iconKind,
        qty: String(ids.length), highlightPartIds: ids }] : [];
    });
    step.callouts = step.needItems.map(item => {
      const part = model.parts.find(p => p.id === item.highlightPartIds![0])!;
      return { id: part.id, text: item.code!, sub: item.name, pos: calloutPositions[part.id] ?? part.assembledPos, partIds: item.highlightPartIds };
    });
  }
  for (const task of model.buildTasks) {
    task.guideStepIndex = model.parts.find(p => p.id === task.primaryPartId)!.stepIndex;
  }
}

const W = 0.510, D = 0.360, H = 1.750, TUBE = 0.016;
const WOOD = 0.012, GLASS = 0.006, PAD = 0.003;
const kit = new FurnitureKit('vittsjo', '炭黑方钢管 · 钢化玻璃 · 黑褐木纹');
const shelvesY = [0.092, 0.491, 0.897, 1.304, H];
const supportY = shelvesY.map((y, index) =>
  y - (index === 0 || index === 4 ? WOOD : GLASS + PAD) - TUBE / 2);
const frame = steelRack(kit, W, D, H, TUBE, 0.021, supportY);

const clip = rackWallClip(kit, frame.across[4][0], 0.155);

const caps = [0, 4].map((i) => kit.board(i ? 'wood-top' : 'wood-bottom', i ? '黑褐木纹顶板' : '黑褐木纹底板',
  [W - 2 * TUBE - 0.002, WOOD, D - 0.007], [0, shelvesY[i] - WOOD / 2, 0], 'blackBrown', {
    material: '上下双面黑褐木纹饰面', explodeOffset: [0, i ? 0.21 : -0.09, i ? 0.02 : 0.11],
  }, 0.0011));

const glasses = shelvesY.slice(1, 4).map((y, i) => {
  const width = W - 2 * TUBE - .004;
  const depth = D - .008;
  const edge = .0012;
  return kit.shape(`glass-${i}`, `透明钢化玻璃 ${i + 1}`, [width, GLASS, depth],
    [0, y - GLASS / 2, 0], 'glass', () => [
      solidBox([width - 2 * edge, GLASS, depth - 2 * edge]),
      ...pair.map(end => solidBox([width, GLASS, edge], [0, 0, end * (depth - edge) / 2], 'plasticLight')),
      ...pair.map(side => solidBox([edge, GLASS, depth - 2 * edge], [side * (width - edge) / 2, 0, 0], 'plasticLight')),
    ], { material: '抛光磨边透明钢化玻璃', explodeOffset: [0, .045, .24 + i * .075],
      approachOffset: [0, .035, .17], tip: '双手托住两端，避开立柱，把四角轻放在硅胶垫上。',
      disassembleTip: '双手托住玻璃，抬离托垫后向前抽出，四角垫好。' });
});

// Customize the optical surfaces before the kit records their base appearance.
for (const member of kit.parts) {
  const make = member.make;
  if (glasses.includes(member)) {
    member.make = palette => {
      const glass = palette.glass.clone();
      glass.map = null;
      glass.opacity = .19;
      glass.roughness = .09;
      const edge = glass.clone();
      edge.color.setHex(0x8cbfb0);
      edge.opacity = .64;
      const built = make({ ...palette, glass, plasticLight: edge });
      glass.dispose();
      edge.dispose();
      return built;
    };
  } else if (member.spec.category === 'rail' || member.spec.category === 'frame') {
    member.make = palette => {
      const steel = palette.matteCharcoal.clone();
      steel.color.setHex(0x352e2b);
      steel.metalness = .48;
      steel.roughness = .42;
      const built = make({ ...palette, matteCharcoal: steel });
      steel.dispose();
      return built;
    };
  }
}

const pads = shelvesY.slice(1, 4).map((y, row) => pair.flatMap((side, i) => pair.map((end, j) => {
  const dims: [number, number, number] = [0.019, PAD, 0.010];
  return kit.shape(`glass-pad-${row}-${i}-${j}`, `第 ${row + 1} 层硅胶托垫`, dims,
    [side * 0.168, y - GLASS - PAD / 2, end * (frame.columnZ - 0.002)], 'rubber',
    () => [solidBox(dims)], {
      category: 'hardware', material: '防滑硅橡胶', iconKind: 'foot', trayGroup: 'glass-pads',
      explodeOffset: [side * 0.062, 0.046, end * 0.05], approachOffset: [0, 0.036, 0],
      tip: '把四枚橡胶垫按到前后横梁上，玻璃应接触垫面。',
      disassembleTip: '先取下玻璃，再从横梁上揭下托垫。',
    });
})));

kit.stage('扣上四只可调地脚', '找准立柱底孔，将四枚橡胶脚朝下扣入。', '用软布垫住钢框，再拆下四只地脚。', '四只脚调到同一初始高度，再逐一找平。', section(frame.feet, 'click-latch'));
kit.stage('对齐通透细钢框', '竖起四根钢柱，依次装入前后横撑和侧托条。', '托住相邻立柱再拆各层横撑，避免薄钢件扭曲。', '各层四边同高，玻璃才不会受扭。',
  section(frame.columns.slice(0, 2), 'snap', 'y', '左侧钢柱'),
  section(frame.columns.slice(2), 'snap', 'y', '右侧钢柱'),
  ...frame.across.map((bars, index) => section([...bars, ...frame.returns[index]], 'snap', undefined, `第 ${index + 1} 层横撑`)));
kit.stage('拧紧钢框内六角螺丝', '先起牙定位，左右交替锁紧横梁。将角码托在顶部后梁下方并拧紧，墙端用适配墙体的紧固件固定。', '取净层板后，一人扶住架体，另一人先拆墙端紧固件和架端角码，再从上往下松开横梁。', '框架在同一平面后再锁到底。',
  ...frame.fasteners.map((screws, i) => section([...screws].reverse(), 'screw', undefined, `锁紧第 ${i + 1} 层钢框`)),
  section(clip.leaf), section(clip.bolt, 'screw'));
kit.stage('放入黑褐顶板和底板', '让无毛刺的饰面朝上，平放在最上和最下的钢框上。', '托住板件平抬离开，在木纹饰面之间夹软垫。', '区分木纹板和玻璃层板的安装位置。', ...caps.map((board) => section(board)));
kit.stage('按入三层玻璃托垫', '每层前后横梁各装两枚托垫，检查前后左右都齐平。', '玻璃取净后再逐层收好十二枚托垫。', '托垫上不得有硬颗粒。', ...pads.map((row, i) => section(row, 'click-latch', undefined, `扣合第 ${i + 1} 层玻璃托垫`)));
kit.stage('水平滑入三块玻璃', '由下到上托住玻璃双端，沿前方水平送入钢框。', '由上到下托住玻璃水平抽出，用保护隔片竖放。', '玻璃边缘避开金属柱，四角应同时落在硅胶托垫上。', ...glasses.map((glass) => section(glass, 'snap')));

export const vittsjoModel = kit.finish({
  id: 'vittsjo', series: 'VITTSJÖ', cnName: '维特索 单列搁架', articleNumber: '302.146.79',
  category: 'shelf', categoryLabel: '书架与搁架', dimensions: '51 × 36 × 175 cm',
  subtitle: '炭黑细钢框 · 三层透明玻璃', materialSummary: '炭黑钢 · 黑褐木纹上下板 · 三块钢化玻璃 · 防滑托垫',
  difficulty: '适中', estimatedMinutes: 35, tagline: '黑褐色上下板把三层透明钢化玻璃收在纤细钢框之间。',
  swatchHex: '#3B3D40',
}, [W, H, D]);

rackGuide(vittsjoModel, [
  { name: '方管立柱', members: frame.columns, origin: [-.92,.01,0], pitch: [.045,0,0], rotation: [Math.PI/2,0,0] },
  { name: '前后横梁', members: frame.across.flat(), origin: [-.45,.01,-.79], pitch: [0,0,.04] },
  { name: '侧托条', members: frame.returns.flat(), origin: [-.68,.01,-.17], pitch: [.047,0,0] },
  { name: '双面饰面板', members: caps, origin: [-.45,.008,.26], pitch: [0,0,.40] },
  { name: '钢化玻璃', members: glasses, origin: [.15,.004,-.60], pitch: [0,0,.42] },
  { name: '可调脚', members: frame.feet, origin: [.60,.012,-.60], pitch: [.05,0,0] },
  { name: '机牙螺丝', members: frame.fasteners.flat(), origin: [.60,.006,-.40], pitch: [.075,0,0], columns: 5, rowPitch: .05 },
  { name: '硅胶托垫', members: pads.flat(), origin: [.60,.002,.03], pitch: [.05,0,0], columns: 4, rowPitch: .05 },
  { name: '防倾倒角码', members: [clip.leaf], origin: [.60,.003,.40], pitch: [0,0,0] },
  { name: '角码螺栓', members: [clip.bolt], origin: [.70,.018,.40], pitch: [0,0,0], rotation: [0,0,Math.PI/2] },
], [35,32,23,10,7,4], '约 2.4 × 2 米，玻璃与钢框分区平放。', clip.calloutPositions);
