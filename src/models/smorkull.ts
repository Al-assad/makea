import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { cylinder, socketScrew, steel, stoolAssembly, zero, type Surface } from './kyrre';
import type { BuildInteractionKind, PartSpec, Vec3 } from '../types/furniture';

type Finish = Surface[1];
const quarter = Math.PI / 2;
const charcoal: Finish = [0x323435];
const graph: Finish = [0x434647, true];
const box = (w: number, h: number, d: number, r: number) =>
  new RoundedBoxGeometry(w, h, d, 4, r);

function tube(points: Vec3[], radius: number, closed = false) {
  const curve = new THREE.CatmullRomCurve3(points.map(p => new THREE.Vector3(...p)), closed);
  return new THREE.TubeGeometry(curve, points.length * 8, radius, 12, closed);
}

function bend(geometry: THREE.BufferGeometry, deform: (x: number,y: number,z: number) => Vec3) {
  const pos = geometry.getAttribute('position');
  for (let i=0; i<pos.count; i++) {
    pos.setXYZ(i,...deform(pos.getX(i), pos.getY(i), pos.getZ(i)));
  }
  geometry.computeVertexNormals();
  return geometry;
}

const kit = stoolAssembly('smorkull',1.15);
const spokeRadius = .291;
const cloth: Finish = [0xc4c4c0];
const welt: Finish = [0xa9aaa7];

const star = kit.piece('star','A','五星脚架','frame','五根渐细辐条','粉末涂层钢','frame-left',
  [0,.103,0],zero,[0,.11,0],[-.46,.046,-.36],zero,() => {
    const surfaces: Surface[] = [[new THREE.CylinderGeometry(.042,.049,.081,40),graph]];
    for (let i=0; i<5; i++) {
      const angle = i * 2*Math.PI/5;
      const outline = new THREE.Shape();
      outline.moveTo(.025,.034);
      outline.quadraticCurveTo(.109,.024,spokeRadius,-.025);
      outline.lineTo(spokeRadius,-.044);
      outline.quadraticCurveTo(.126,-.017,.025,-.012);
      outline.closePath();
      const arm = new THREE.ExtrudeGeometry(outline,{depth:.026,bevelSize:.003,bevelThickness:.003,
        bevelSegments:3,curveSegments:16}).translate(0,0,-.013);
      surfaces.push([arm.rotateY(angle),graph],
        [cylinder(.015,.024).translate(spokeRadius,-.033,0).rotateY(angle),graph]);
    }
    return surfaces;
  });

const casters: PartSpec[] = [];
for (let i=0; i<5; i++) {
  const angle = i * 2*Math.PI/5;
  const x = spokeRadius*Math.cos(angle), z = -spokeRadius*Math.sin(angle);
  casters.push(kit.piece('caster-'+i,'B','双轮万向脚轮','hardware','Ø 50 mm','尼龙与钢','foot',
    [x,.025,z],[0,angle,0],[x*.52,-.11,z*.52],[-.72+i*.11,.025,.073],zero,() => {
      const surfaces: Surface[] = [[box(.035,.037,.019,.007).translate(.005,.012,0),charcoal],
        [cylinder(.0055,.041).translate(0,.039,0),steel]];
      for (const s of [-1,1]) {
        surfaces.push([cylinder(.025,.014).rotateX(quarter).translate(.011,0,s*.016),charcoal],
          [cylinder(.012,.002).rotateX(quarter).translate(.011,0,s*.024),graph]);
      }
      return surfaces;
    }));
}
const column = kit.piece('column','C','气压升降柱','rail','Ø 50 mm','钢','leg',
  [0,.25,0],zero,[0,.24,0],[.016,.026,-.40],[quarter,0,0],() => [
    [cylinder(.024,.178).translate(0,-.068,0),charcoal],
    [cylinder(.015,.150).translate(0,.087,0),steel],
    [cylinder(.026,.011).translate(0,.022,0),graph],
  ]);
const carriage = kit.piece('carriage','D','调节底盘与拨杆','frame','22 × 21 cm','涂层钢','rail',
  [0,.420,0],zero,[0,.15,.09],[.29,.046,-.46],zero,() => [
    [box(.221,.024,.209,.009),graph],
    [cylinder(.031,.041).translate(0,-.019,0),graph],
    [tube([[.065,-.001,.023],[.129,-.011,.041],[.163,-.023,.069]],.005),steel],
    [box(.057,.014,.027,.006).rotateY(-.36).translate(.177,-.024,.075),charcoal],
  ]);
const fixings: PartSpec[] = [];
for (const [i,x] of [-.084,.084].entries()) {
  for (const [j,z] of [-.081,.081].entries()) {
    const screw = kit.piece('seat-bolt-'+i+j,'E','底盘内六角螺钉','hardware','M6 × 22 mm','镀锌钢','screw',
      [x,.424,z],zero,[x*.48,-.09,z*.6],[-.63+(2*i+j)*.06,.008,.23],[quarter,0,0],id=>socketScrew(id,.022));
    screw.screwAxis = 'y';
    fixings.push(screw);
  }
}

const seat = kit.piece('seat','F','浅灰软包座面','panel','50 × 47 cm','织物与高弹泡棉','step-top',
  [0,.478,.018],zero,[0,.23,.13],[.39,.053,.005],zero,() => {
    const dish = (x:number,y:number,z:number):Vec3 => [x*(1-.05*z/.235),
      y+.012*(x/.25)**2-.012*Math.max(0,z/.235)**3,z];
    const trim: Vec3[] = [];
    for (let i=0;i<56;i++) {
      const a=i*Math.PI/28, c=Math.cos(a), s=Math.sin(a);
      trim.push(dish(.247*Math.sign(c)*Math.abs(c)**.37,-.001,.232*Math.sign(s)*Math.abs(s)**.37));
    }
    return [[bend(box(.5,.087,.47,.042),dish),cloth],[tube(trim,.0019,true),welt],
      [box(.286,.015,.27,.007).translate(0,-.042,-.012),charcoal]];
  });
const spine = kit.piece('spine','G','弯曲靠背支撑臂','rail','厚 18 mm','涂层钢','rail',
  [0,.427,-.08],zero,[0,.05,-.16],[-.32,.041,.80],[0,0,quarter],() => {
    const outline = new THREE.Shape();
    outline.moveTo(0,0); outline.lineTo(-.132,0);
    outline.quadraticCurveTo(-.165,.001,-.170,.048); outline.lineTo(-.199,.30);
    outline.lineTo(-.183,.303); outline.lineTo(-.153,.054);
    outline.quadraticCurveTo(-.150,.018,-.124,.018); outline.lineTo(0,.018); outline.closePath();
    return [[new THREE.ExtrudeGeometry(outline,{depth:.074,bevelSize:.002,bevelThickness:.002,
      bevelSegments:3}).translate(0,0,-.037).rotateY(-quarter),graph]];
  });
const back = kit.piece('back','H','弧形高靠背','panel','48 × 64 cm','浅灰织物与泡棉','panel-wide',
  [0,.832,-.218],zero,[0,.20,-.19],[.44,.135,.70],[quarter,0,0],() => {
    // Lift the side wings and give the lower cushion a lumbar crown.
    const contour = (x:number,y:number,z:number):Vec3 => [
      x*(.96+.035*Math.cos(y*8)),y,
      z-.17*y-.085*Math.max(y,0)+.055*(x/.239)**2+.032*Math.exp(-((y+.14)**2)/.008),
    ];
    const piping: Vec3[] = [];
    for (let i=0;i<60;i++) {
      const a=i*Math.PI/30, c=Math.cos(a), s=Math.sin(a);
      piping.push(contour(.237*Math.sign(c)*Math.abs(c)**.48,.313*Math.sign(s)*Math.abs(s)**.50,.009));
    }
    return [[bend(box(.478,.636,.084,.042),contour),cloth],[tube(piping,.002,true),welt]];
  });
const arms: PartSpec[] = [], armBolts: PartSpec[] = [];
for (const [i,s] of [-1,1].entries()) {
  arms.push(kit.piece('arm-'+i,'I','环式扶手','frame','约 27 × 23 cm','增强塑料','frame-left',
    [s*.269,.458,0],zero,[s*.19,.06,.025],[s*.35,.057,1.28],[0,0,-s*quarter],() => [
      [tube([[-s*.060,-.017,.075],[s*.008,.006,.085],[s*.022,.094,.10],
        [s*.023,.202,.095],[s*.025,.210,-.118],[s*.018,.164,-.13],
        [s*.007,.025,-.103],[-s*.062,-.017,-.086]],.014),charcoal],
      [box(.059,.026,.274,.012).translate(s*.025,.213,-.012),graph],
      [box(.091,.016,.22,.007).translate(-s*.037,-.021,0),graph],
    ]));
  for (const [j,z] of [-.085,.083].entries()) {
    const screw = kit.piece('arm-screw-'+i+j,'J','扶手固定螺钉','hardware','M6 × 25 mm','镀锌钢','screw',
      [s*.216,.443,z],zero,[s*.11,-.12,0],[.06+(2*i+j)*.062,.007,1.56],[quarter,0,0],id=>socketScrew(id,.025));
    screw.screwAxis = 'y';
    armBolts.push(screw);
  }
}

function install(title: string, active: PartSpec[], action: BuildInteractionKind, description: string,
  reverse: string, caution: string, focus: Vec3 = active[0].assembledPos) {
  const index = kit.step(title, description, reverse, description, active, false, {
    hardwareBadge: {iconKind: active[0].iconKind!, count: active.length, label: active[0].name},
    loupe: {kind: action === 'screw' ? 'cam-bolt' : action === 'click-latch' ? 'cam-lock' : 'shelf-pin',
      anchorPos: focus, caption: description},
    caution: {icon: 'align', text: caution},
    cameraTarget: focus,
    cameraPos: [focus[0]+.92, focus[1]+.68, focus[2]+1.33],
  });
  kit.task(index, title, active, action);
}

install('放稳五星脚架',[star],'snap','五个轮座环绕中央锥孔。','托住中心毂取下脚架。','把五根辐条放在同一平面。');
install('压入五只脚轮',casters,'click-latch','让插杆沿轮座轴向完全入孔。','扶住辐条，沿轴向取下轮组。','握住轮叉，手指避开双轮间隙。');
install('插入升降柱',[column],'snap','粗筒向下落入中心毂，活塞端向上。','提走上部组件后取出整根升降柱。','保持气压柱完整。');
install('定位调节底盘',[carriage],'snap','底盘套筒落在升降柱顶端，拨杆伸向右侧。','扶稳脚架后提起底盘。','让脚轮停稳再对准锥孔。');

install('接合座面',[seat],'snap','座面圆滑前缘与拨杆朝向相同的前半侧。','托住座面并提起。','确认底盘四孔对正。');
install('交替锁紧底盘',fixings,'screw','四颗螺钉从下方进入座底。','托住座面，依次退出四颗螺钉。','先入牙，再对角收紧。');
install('接上靠背支撑臂',[spine],'snap','弯臂短边伸入底盘后侧。','水平退出支撑臂。','保持长端朝上。');
install('落放软包靠背',[back],'snap','靠背中心插座对准弯臂竖端。','托住靠背向上解除连接。','腰部隆起朝向座面。');
install('配对左右扶手',arms,'snap','两侧托板贴住座底，手垫长边朝前。','扶住手垫，向两侧退出托板。','左右扶手应等高。');
install('锁定扶手托板',armBolts,'screw','每侧装入前后两颗螺钉。','托住对应扶手后旋出螺钉。','确认两处托板贴平再使用。');

export const smorkullModel = kit.finish({
  id:'ikea-10503449',series:'SMÖRKULL',cnName:'斯莫库勒 带扶手办公椅',
  articleNumber:'105.034.49',category:'chair',categoryLabel:'办公转椅',dimensions:'65 × 66 × 115 cm',
  subtitle:'浅灰弧背与环式扶手',materialSummary:'灰色织物、模塑泡棉、钢与尼龙',
  difficulty:'适中',estimatedMinutes:25,swatchHex:'#BDBEBB',tagline:'靠背两翼微微前收，承托腰背的曲面延伸至肩部。',
  floorRingRadius:.50,defaultCameraPos:[1.27,1.13,1.96],defaultCameraTarget:[0,.56,0],
  heroCameraPos:[1.14,1.04,1.77],heroCameraTarget:[0,.56,0],
});
Object.assign(smorkullModel.prepGuide!,{
  floorSpace:'约 2 × 2.6 m',unpackCameraPos:[0,4.7,1.92],unpackCameraTarget:[0,0,.48],
});
