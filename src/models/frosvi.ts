import * as THREE from 'three';
import { createRoundedRectShape } from '../three/materials';
import { cylinder, extrude, steel, stoolAssembly, zero, type Surface } from './kyrre';
import type { BuildInteractionKind, PartSpec, Vec3 } from '../types/furniture';

type Finish = Surface[1];
const quarter = Math.PI / 2;

function panel(w: number, d: number, h: number, radius: number) {
  return extrude(createRoundedRectShape(w, d, radius), h - .002, .001).rotateX(-quarter);
}

function bar(a: Vec3, b: Vec3, geometry: THREE.BufferGeometry) {
  const start = new THREE.Vector3(...a);
  const end = new THREE.Vector3(...b);
  const axis = end.clone().sub(start);
  return geometry.scale(1, axis.length(), 1)
    .applyQuaternion(new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), axis.normalize()))
    .translate(...start.lerp(end, .5).toArray());
}

const kit = stoolAssembly('frosvi', .78);
const ivory: Finish = [0xf1eee4];
const cream: Finish = [0xe4e0d5];
const zinc: Finish = [0x969894,true];
const post = (w: number, d: number) => new THREE.BoxGeometry(w,1,d);
const stiles: PartSpec[] = [], legs: PartSpec[] = [], pins: PartSpec[] = [], rails: PartSpec[] = [];
const slides: PartSpec[] = [];
// The outer side profile continues from the front foot to the backrest.
for (const [i,s] of [-1,1].entries()) {
  stiles.push(kit.piece('stile-'+i,'A','靠背长立柱','leg','约 87 cm','白漆实心桦木','leg',
    [s*.197,.387,0],zero,[s*.15,.035,-.08],[-.52+i*.09,.023,-.09],[-Math.atan2(.757,.44),0,0],() => [
      [bar([0,-.378,.215],[0,.379,-.225],post(.031,.027)),ivory],
    ]));
  legs.push(kit.piece('strut-'+i,'B','内侧后撑腿','leg','约 59 cm','白漆实心桦木','leg',
    [s*.166,.221,0],zero,[s*.12,-.05,.12],[-.29+i*.08,.023,-.09],[Math.atan2(.418,.414),0,0],() => [
      [bar([0,-.211,-.222],[0,.207,.192],post(.029,.032)),cream],
    ]));
  pins.push(kit.piece('pin-'+i,'D','交叉腿铰链销','hardware','Ø 8 × 64 mm','镀锌钢','cam-lock',
    [s*.182,.287,.054],zero,[s*.15,.02,.03],[-.5+i*.055,.009,.48],zero,() => [
      [cylinder(.004,.064).rotateZ(quarter),zinc],
      [cylinder(.009,.0035).rotateZ(quarter).translate(s*.032,0,0),steel],
      [cylinder(.007,.0028).rotateZ(quarter).translate(-s*.03,0,0),zinc],
    ]));
  slides.push(kit.piece('runner-'+i,'F','座板滑槽','hardware','94 × 18 mm','镀锌钢','rail',
    [s*.15,.426,.154],zero,[s*.08,-.1,.10],[.02+i*.06,.009,.48],zero,() => {
      const outline = createRoundedRectShape(.094,.018,.007);
      outline.holes.push(new THREE.Path(createRoundedRectShape(.062,.007,.0035).getPoints(16)));
      return [[extrude(outline,.003,.0004).rotateY(quarter),zinc],
        [new THREE.BoxGeometry(.015,.003,.094).translate(-s*.006,.009,0),zinc]];
    }));
}
for (const [i,[label,y,z,width]] of ([
  ['后脚横档',.105,-.128,.313],['座前承重横档',.428,.192,.349],['后缘座轴横档',.428,-.028,.394],
] as const).entries()) {
  rails.push(kit.piece('rail-'+i,['C','G','H'][i],label,'rail','约 '+Math.round(width*100)+' cm',
    '白漆实心桦木','rail',[0,y,z],zero,[0,-.10,Math.sign(z)*.14],
    [.25,.02,-.47+i*.07],zero,() => [[panel(width,.022,.025,.005),ivory]]));
}

const seat = kit.piece('seat','E','四条板折叠座面','panel','39 × 38 cm','白漆实心桦木','step-top',
  [0,.45,.047],zero,[0,.17,.09],[.26,.024,-.05],zero,() => {
    const surfaces: Surface[] = [];
    for (let i=0;i<4;i++) {
      surfaces.push([panel(.384,.089,.018,.006).translate(0,0,(i-1.5)*.095),ivory]);
    }
    for (const s of [-1,1]) {
      surfaces.push([panel(.026,.357,.013,.004).translate(s*.144,-.014,0),cream]);
    }
    return surfaces;
  });

const back = kit.piece('back','I','带握孔的弧面靠背','panel','43 × 12 cm','白漆桦木','step-top',
  [0,.716,-.195],zero,[0,.15,-.10],[.26,.041,.28],[quarter,0,0],() => {
    const outline = new THREE.Shape();
    outline.moveTo(-.211,-.031);
    outline.quadraticCurveTo(-.211,-.055,-.185,-.052);
    outline.quadraticCurveTo(0,-.032,.185,-.052);
    outline.quadraticCurveTo(.211,-.055,.211,-.031);
    outline.lineTo(.211,.037);
    outline.quadraticCurveTo(.211,.053,.19,.055);
    outline.quadraticCurveTo(0,.069,-.19,.055);
    outline.quadraticCurveTo(-.211,.053,-.211,.037);
    outline.closePath();
    const grip = createRoundedRectShape(.101,.025,.012).getPoints(20);
    outline.holes.push(new THREE.Path(grip.map(p => new THREE.Vector2(p.x,p.y+.028))));
    const plank = extrude(outline,.014,.002);
    const p = plank.getAttribute('position');
    for (let i=0;i<p.count;i++) {
      p.setZ(i,p.getZ(i)+.021*(p.getX(i)/.211)**2-.45*p.getY(i));
    }
    plank.computeVertexNormals();
    return [[plank,ivory]];
  });

function install(title: string, members: PartSpec[], action: BuildInteractionKind, detail: string,
  undo: string, caution: string, focus: Vec3 = members[0].assembledPos) {
  const index = kit.step(title, detail, undo, detail, members, false, {
    hardwareBadge: {
        iconKind: members[0].iconKind!, count: members.length,
        label: members[0].name,
    },
    loupe: {kind: action === 'click-latch' ? 'cam-lock' : 'shelf-pin', anchorPos: focus, caption: detail},
    caution: {icon: 'align', text: caution},
    cameraTarget: focus,
    cameraPos: [focus[0] + .85, focus[1] + .66, focus[2] + 1.3],
  });
  kit.task(index, title, members, action);
}

install('并列放置长立柱',stiles, 'snap',
    '两根长立柱的靠背端向后倾。',
    '分开放回两根立柱。',
    '支住立柱上端。');
install('合入内侧撑腿',legs, 'snap',
    '使后脚朝后，轴孔对准长立柱。',
    '扶住端头抽出内腿。',
    '手掌避开两腿交叉处。');
install('穿入铰链销',pins, 'click-latch',
    '从外侧穿过长柱和内腿。',
    '支撑交叉架，沿轴线取出销。',
    '两侧轴肩均须贴平。');
install('接合后脚横档',[rails[0]], 'snap',
    '横档两端接入后脚内面。',
    '沿接合面抽出横档。',
    '先校正两腿间距。');
install('安装座前承重横档',[rails[1]], 'snap',
    '连接内侧撑腿的两个上端。',
    '从撑腿上端释放横档。',
    '保持两侧等高。');
install('装后缘座轴横档',[rails[2]], 'snap',
    '横档连接两根长立柱的中段。',
    '扶住立柱，取下座轴横档。',
    '检查横档与前档平行。');
install('定位两侧滑槽',slides, 'snap',
    '长孔沿座板前后方向排列。',
    '从座板下方移走滑槽。',
    '让前档端部与滑槽对齐。');
install('落下四条板座面',[seat], 'click-latch',
    '座面底部两道短梁落在前后横档上。',
    '空载托起座面前缘。',
    '展开到底再加载。');
install('接合弧形靠背',[back], 'snap',
    '握孔朝上，凹弧朝向座面。',
    '双手托住靠背下沿脱开。',
    '从两端同时压合。');

export const frosviModel = kit.finish({
  id:'ikea-00534333',
  series:'FRÖSVI',
  cnName:'弗洛斯维 折叠椅',articleNumber:'005.343.33',
  category:'chair',categoryLabel:'折叠餐椅',
  dimensions:'43 × 49 × 78 cm',
  subtitle:'白漆桦木与弧形提手靠背',
  materialSummary:'白漆桦木、镀锌钢',difficulty:'轻松',estimatedMinutes:12,
  tagline:'圆角板条组成座面，两侧木撑围绕金属销轴交叉展开。',
  swatchHex:'#E9E6DC',
  floorRingRadius:.43,
  defaultCameraPos:[.87,.82,1.25],defaultCameraTarget:[0,.39,0],
  heroCameraPos:[.79,.76,1.12],heroCameraTarget:[0,.39,0],
});
Object.assign(frosviModel.prepGuide!,{
  tools:[{id:'mat',name:'防刮软垫',iconKind:'blanket',required:false,workaround:'可铺开干净的纸箱。'}],
  notInBoxNote:'分解视图展示椅架结构。日常收折时，抬起座面即可，无需拆卸铰链销。',
  unpackCameraPos:[0,2.65,1.05],
});
