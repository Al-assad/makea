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

const kit = stoolAssembly('gullaberg', .85);
const paint: Finish = [0xe4e1d7];
const trim: Finish = [0xd6d2c6];
const oak: Finish = [0xb28e64];
const iron: Finish = [0x595951,true];

const sides: PartSpec[] = [], doors: PartSpec[] = [], stays: PartSpec[] = [], knobs: PartSpec[] = [];
for (const [i,s] of [-1,1].entries()) {
  sides.push(kit.piece('side-'+i,'A','柜体侧框','panel','82 × 40 cm','涂漆木板','panel-wide',
    [s*.397,.41,-.245],zero,[s*.23,.02,0],[s*.82,.016,-.34],[0,0,quarter],() => {
      const pieces: Surface[] = [[new THREE.BoxGeometry(.019,.752,.381).translate(0,.031,0),paint]];
      for (const z of [-.177,.177]) {
        pieces.push([new THREE.BoxGeometry(.031,.816,.033).translate(0,-.002,z),trim]);
      }
      return pieces;
    }));
  doors.push(kit.piece('door-'+i,'F','框板式下柜门','panel','38 × 51 cm','涂漆木板','panel-wide',
    [s*.191,.326,-.044],zero,[s*.14,-.035,.26],[s*.29,.017,.48],[quarter,0,0],() => {
      const pieces: Surface[] = [[new THREE.BoxGeometry(.31,.438,.012).translate(0,0,-.005),paint]];
      for (const k of [-1,1]) {
        pieces.push([new THREE.BoxGeometry(.041,.506,.024).translate(k*.17,0,0),paint],
          [new THREE.BoxGeometry(.299,.041,.024).translate(0,k*.2325,0),paint],
          [new THREE.BoxGeometry(.012,.424,.017).translate(k*.147,0,.001),trim],
          [new THREE.BoxGeometry(.282,.012,.017).translate(0,k*.208,.001),trim],
          [cylinder(.004,.041).translate(s*.193,k*.177,-.008),iron]);
      }
      return pieces;
    }));
  knobs.push(kit.piece('knob-'+i,'G','圆木拉手','hardware','Ø 29 mm','透明清漆木','foot',
    [s*.045,.516,-.016],zero,[s*.045,.02,.16],[.44+i*.054,.015,.84],zero,() => {
      const profile = [[0,-.015],[.008,-.015],[.006,-.009],[.008,-.006],
        [.013,-.002],[.0145,.004],[.013,.01],[.008,.014],[0,.015]];
      return [[new THREE.LatheGeometry(profile.map(([r,y]) => new THREE.Vector2(r,y)),32).rotateX(quarter),oak]];
    }));
  stays.push(kit.piece('stay-'+i,'I','双臂折板支撑铰链','hardware','展开约 39 cm','镀层钢','cam-lock',
    [s*.368,.718,-.044],zero,[s*.14,.10,.10],[s*.63,.022,.82],[0,0,quarter],() => {
      const points: Vec3[] = [[0,.066,-.128],[0,-.002,.047],[0,-.090,.228]];
      const pieces: Surface[] = [
        [bar(points[0],points[1],new THREE.BoxGeometry(.004,1,.011)),iron],
        [bar(points[1],points[2],new THREE.BoxGeometry(.005,1,.012)),steel],
      ];
      for (const p of points) {
        pieces.push([cylinder(.008,.011).rotateZ(quarter).translate(...p),steel]);
      }
      pieces.push([new THREE.BoxGeometry(.005,.040,.025).translate(s*.011,.066,-.128),iron],
        [new THREE.BoxGeometry(.019,.004,.037).translate(0,-.093,.228),iron]);
      return pieces;
    }));
}

const bottom = kit.piece('base','B','下柜底板与踢脚线','panel','78 × 38 cm','涂漆木板','panel-wide',
  [0,.075,-.245],zero,[0,-.14,0],[0,.052,-1.02],zero,() => [
    [panel(.784,.379,.019,.002),paint],
    [new THREE.BoxGeometry(.782,.043,.015).translate(0,-.030,.173),trim],
  ]);
const back = kit.piece('back','C','整幅柜背','panel','78 × 75 cm','涂漆纤维板','panel-wide',
  [0,.446,-.439],zero,[0,.015,-.20],[0,.005,-.34],[quarter,0,0],() => [
    [new THREE.BoxGeometry(.788,.746,.008),trim],
  ]);
const shelf = kit.piece('shelf','D','写字格底板','panel','78 × 39 cm','涂漆木板','step-top',
  [0,.608,-.245],zero,[0,.10,.12],[0,.012,1.38],zero,() => [[panel(.784,.39,.021,.003),paint]]);
const crown = kit.piece('crown','E','阶梯线脚顶板','panel','84 × 42 cm','涂漆木板','step-top',
  [0,.835,-.245],zero,[0,.23,-.03],[0,.018,1.85],zero,() => [
    [panel(.838,.418,.016,.005).translate(0,.007,0),paint],
    [panel(.827,.409,.008,.004).translate(0,-.005,0),trim],
    [panel(.816,.398,.007,.003).translate(0,-.012,0),paint],
  ]);
const cubbies = kit.piece('sorter','H','信件与文具隔层','frame','73 × 18 × 19 cm','涂漆木板','frame-left',
  [0,.619,-.328],zero,[0,.13,.14],[0,.008,.92],zero,() => {
    const pieces: Surface[] = [];
    for (const x of [-.36,-.14,.08,.36]) {
      pieces.push([new THREE.BoxGeometry(.009,.184,.186).translate(x,.092,0),paint]);
    }
    pieces.push([new THREE.BoxGeometry(.21,.009,.177).translate(-.25,.088,0),trim],
      [new THREE.BoxGeometry(.271,.009,.177).translate(.22,.116,0),trim]);
    return pieces;
  });

const leaf = kit.piece('leaf','J','翻折写字板','panel','80 × 50 cm','涂漆木板','panel-wide',
  [0,.61,.204],zero,[0,.08,.28],[0,.018,-1.54],zero,() => {
    const surfaces: Surface[] = [[panel(.798,.501,.022,.005),paint]];
    for (const x of [-.258,.258]) {
      surfaces.push([cylinder(.0055,.077).rotateZ(quarter).translate(x,0,-.25),iron]);
      for (const z of [-.259,-.239]) {
        surfaces.push([new THREE.BoxGeometry(.062,.003,.019).translate(x,-.010,z),iron]);
      }
    }
    return surfaces;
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

install('定位下柜底板',[bottom], 'snap',
    '踢脚线置于前缘，两端留出侧框位置。',
    '取下底板并保护踢脚线。',
    '让底板两端均匀受托。');
install('接上左右侧框',sides, 'snap',
    '两侧立柱夹住底板，脚端落地。',
    '托住两侧框，向外分离。',
    '支住框体上端。');
install('嵌入整幅柜背',[back], 'snap',
    '背板沿两侧后缘对齐。',
    '从后方平移取出柜背。',
    '保持柜体四角方正。');
install('装写字格底板',[shelf], 'snap',
    '底板前沿对准侧框，形成翻板的接缝。',
    '托住底板向前抽出。',
    '保持两端位于同一高度。');
install('放入文具隔层',[cubbies], 'snap',
    '让信件隔格朝前，两侧横板靠后。',
    '抓住隔格两侧向前取出。',
    '托住竖板，避免扭曲横板。');
install('落放线脚顶板',[crown], 'snap',
    '最宽的线脚朝上，左右挑出等宽。',
    '托住两端抬起顶板。',
    '提起时扶住柜框。');
install('接合两扇下柜门',doors, 'snap',
    '转轴朝外，使门扇中央间隙均匀。',
    '扶住门扇，再从铰接处取下。',
    '避免两扇门在中央相碰。');
install('固定圆木拉手',knobs, 'snap',
    '拉手底座贴合门扇上缘内侧。',
    '扶住木钮，解除背面连接。',
    '用手扶正底座。');
install('对接翻板铰链',[leaf], 'snap',
    '翻板后缘两处铰节对准隔格前沿。',
    '支住书写板，沿铰接边脱开。',
    '安装支撑臂前持续托住前缘。');
install('撑开两侧折臂',stays, 'click-latch',
    '上下销轴分别对准柜侧与写字板支座。',
    '托稳前缘，再合起两侧折臂。',
    '确认左右支撑均已就位再放手。');

export const gullabergModel = kit.finish({
  id:'ikea-30609949',
  series:'GULLABERG',
  cnName:'古拉贝利 折叠办公桌',articleNumber:'306.099.49',
  category:'desk',categoryLabel:'折叠写字台',
  dimensions:'84 × 91 × 85 cm',
  subtitle:'双门下柜与翻折书写板',
  materialSummary:'涂漆木板、圆木拉手与钢制折臂',difficulty:'适中',estimatedMinutes:40,
  tagline:'放下写字板，信件隔格和两侧的折叠支撑臂随即露出。',
  swatchHex:'#DEDACF',
  floorRingRadius:.72,
  defaultCameraPos:[1.26,1.13,1.72],defaultCameraTarget:[0,.45,0],
  heroCameraPos:[1.13,1.03,1.55],heroCameraTarget:[0,.44,0],
});
Object.assign(gullabergModel.prepGuide!,{
  people:'2 人配合托举柜体与翻板',floorSpace:'约 2.5 × 4 m 的平整地面',
  unpackCameraPos:[0,7.2,2.2],unpackCameraTarget:[0,0,.10],
  tools:[{id:'mat',name:'护面软垫',iconKind:'blanket',required:false,workaround:'将干净纸箱铺在柜门下方。'}],
});
