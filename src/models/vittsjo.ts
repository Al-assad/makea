import { FurnitureKit, section, solidBox, steelRack, pair } from './fjallbo';

const W = 0.510, D = 0.360, H = 1.750, TUBE = 0.016;
const WOOD = 0.012, GLASS = 0.006, PAD = 0.003;
const kit = new FurnitureKit('vittsjo', '炭黑方钢管 · 钢化玻璃 · 黑褐木纹');
const shelvesY = [0.092, 0.491, 0.897, 1.304, H];
const supportY = shelvesY.map((y, index) =>
  y - (index === 0 || index === 4 ? WOOD : GLASS + PAD) - TUBE / 2);
const frame = steelRack(kit, W, D, H, TUBE, 0.021, supportY);

const caps = [0, 4].map((i) => kit.board(i ? 'wood-top' : 'wood-bottom', i ? '黑褐木纹顶板' : '黑褐木纹底板',
  [W - 2 * TUBE - 0.002, WOOD, D - 0.007], [0, shelvesY[i] - WOOD / 2, 0], 'blackBrown', {
    material: '黑褐木纹层板', explodeOffset: [0, i ? 0.21 : -0.09, i ? 0.02 : 0.11],
  }, 0.0011));

const glasses = shelvesY.slice(1, 4).map((y, i) => kit.board(`glass-${i}`, `雾面钢化玻璃 ${i + 1}`,
  [W - 2 * TUBE - 0.004, GLASS, D - 0.008], [0, y - GLASS / 2, 0], 'glass', {
    material: '轻雾面钢化玻璃', explodeOffset: [0, 0.025, 0.24 + i * 0.085],
    approachOffset: [0, 0, 0.27], tip: '双手托住玻璃，从前方水平送入，并轻落在四枚托垫上。',
    disassembleTip: '戴好手套，托住两端水平抽出。用隔片竖放并保护四角。',
  }, 0.0005));

const pads = shelvesY.slice(1, 4).map((y, row) => pair.flatMap((side, i) => pair.map((end, j) => {
  const dims: [number, number, number] = [0.019, PAD, 0.010];
  return kit.shape(`glass-pad-${row}-${i}-${j}`, `第 ${row + 1} 层橡胶托垫`, dims,
    [side * 0.168, y - GLASS - PAD / 2, end * (frame.columnZ - 0.002)], 'rubber',
    () => [solidBox(dims)], {
      category: 'hardware', material: '深灰防滑橡胶', iconKind: 'foot', trayGroup: 'glass-pads',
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
kit.stage('拧紧钢框内六角螺丝', '先起牙定位，按左右两侧、由下至上交替锁紧。', '取净玻璃与木板后，从上至下松开各组螺丝。', '框架在同一平面后再锁到底。',
  ...frame.fasteners.map((screws, i) => section([...screws].reverse(), 'screw', undefined, `锁紧第 ${i + 1} 层钢框`)));
kit.stage('放入黑褐顶板和底板', '让无毛刺的饰面朝上，平放在最上和最下的钢框上。', '托住板件平抬离开，在木纹饰面之间夹软垫。', '区分木纹板和玻璃层板的安装位置。', ...caps.map((board) => section(board)));
kit.stage('按入三层玻璃托垫', '每层前后横梁各装两枚托垫，检查前后左右都齐平。', '玻璃取净后再逐层收好十二枚托垫。', '托垫上不得有硬颗粒。', ...pads.map((row, i) => section(row, 'click-latch', undefined, `扣合第 ${i + 1} 层玻璃托垫`)));
kit.stage('水平滑入三块玻璃', '由下到上托住玻璃双端，沿前方水平送入钢框。', '由上到下托住玻璃水平抽出，用保护隔片竖放。', '玻璃边缘避开金属柱，四角应同时落在橡胶托垫上。', ...glasses.map((glass) => section(glass, 'slide-track')));
 
export const vittsjoModel = kit.finish({
  id: 'vittsjo', series: 'VITTSJÖ', cnName: '维特索 单列搁架', articleNumber: '302.146.79',
  category: 'shelf', categoryLabel: '书架与搁架', dimensions: '51 × 36 × 175 cm',
  subtitle: '炭黑细钢框 · 三层磨砂玻璃', materialSummary: '炭黑钢 · 黑褐木纹上下板 · 三块钢化玻璃 · 防滑托垫',
  difficulty: '适中', estimatedMinutes: 35, tagline: '黑褐色上下板把三层通透雾面玻璃收在纤细钢框之间。',
  swatchHex: '#3B3D40',
}, [W, H, D]);
