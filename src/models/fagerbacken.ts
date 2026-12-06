import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { cylinder, socketScrew, steel, stoolAssembly, zero, type Surface } from './kyrre';
import type { BuildInteractionKind, PartSpec, Vec3 } from '../types/furniture';

type Finish = Surface[1];
const quarter = Math.PI / 2;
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

const kit = stoolAssembly('fagerbacken',.97);
const textile: Finish = [0xbfb39e];
const binding: Finish = [0xa99c86];
const beech: Finish = [0xb39770];
const underside: Finish = [0x635e54];
const frontLegs: PartSpec[] = [], rearLegs: PartSpec[] = [], feet: PartSpec[] = [];
const brackets: PartSpec[] = [], armScrews: PartSpec[] = [], arms: PartSpec[] = [];

// The mounting block is horizontal; each leg splays towards its own corner.
for (const [i,s] of [-1,1].entries()) {
  for (const [j,end] of [-1,1].entries()) {
    const suffix = i+'-'+j;
    const top: Vec3 = [s*.258,.267,end*.242];
    const foot: Vec3 = [s*.305,.007,end*.30];
    const axis = new THREE.Vector3(...top).sub(new THREE.Vector3(...foot));
    const q = new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0,1,0),axis.clone().normalize());
    const mid = new THREE.Vector3(...foot).lerp(new THREE.Vector3(...top),.5).toArray() as Vec3;
    const legs = end>0 ? frontLegs : rearLegs;
    legs.push(kit.piece('leg-'+suffix,end>0?'B':'C',end>0?'前侧锥脚':'后侧锥脚','leg',
      '约 27 cm','清漆实木','leg',mid,zero,[s*.13,-.16,end*.13],
      [-.64+(2*i+j)*.097,.066,.52],[quarter,0,0],() => {
        const length=axis.length();
        const profile=[
          [0,-length/2],[.014,-length/2],[.015,-length/2+.004],
          [.022,length*.28],[.027,length/2-.008],[.025,length/2],[0,length/2],
        ];
        const wood=new THREE.LatheGeometry(profile.map(([r,y])=>new THREE.Vector2(r,y)),40);
        return [[wood.applyQuaternion(q),beech],
          [cylinder(.005,.019).applyQuaternion(q).translate(...axis.clone().multiplyScalar(.51).toArray()),steel]];
      }));
    feet.push(kit.piece('glide-'+suffix,'D','脚底保护垫','hardware','Ø 28 mm','毛毡','foot',
      [foot[0],.003,foot[2]],zero,[s*.12,-.22,end*.10],
      [-.64+(2*i+j)*.057,.003,.83],zero,()=>[[cylinder(.014,.006),underside]]));
    brackets.push(kit.piece('socket-'+suffix,'E','斜角脚座','hardware','56 × 56 mm','镀层钢','cam-lock',
      top,zero,[s*.07,-.095,end*.07],[.13+(2*i+j)*.08,.013,.53],zero,()=>[
        [box(.056,.006,.056,.002),graph],
        [cylinder(.016,.014).applyQuaternion(q).translate(0,-.004,0),steel],
      ]));
  }
}

const frame = kit.piece('frame','A','软包座框','frame','62 × 63 cm','实木框、织物与弹性织带','frame-left',
  [0,.311,0],zero,[0,-.06,.09],[-.44,.054,-.36],zero,() => {
    const surfaces: Surface[] = [];
    for (const s of [-1,1]) {
      surfaces.push([box(.605,.093,.059,.014).translate(0,0,s*.272),textile],
        [box(.064,.09,.494,.014).translate(s*.273,0,0),textile]);
    }
    for (let i=-2;i<=2;i++) {
      surfaces.push([box(.059,.006,.509,.002).translate(i*.10,.022,0),underside],
        [box(.504,.004,.053,.002).translate(0,.018,i*.10),underside]);
    }
    return surfaces;
  });

const cushion = kit.piece('cushion','F','弧缘厚座垫','panel','56 × 65 cm','织物与弹性泡棉','step-top',
  [0,.403,.091],zero,[0,.22,.16],[.39,.067,-.42],zero,() => {
    const curve=(x:number,y:number,z:number):Vec3=>[
      x*(.97+.045*z/.325),y+.012*(x/.28)**2-.009*(z/.325)**4,z,
    ];
    const seams: Surface[]=[];
    for (const level of [-.033,.031]) {
      const pts: Vec3[]=[];
      for (let i=0;i<64;i++) {
        const t=i*Math.PI/32,c=Math.cos(t),s=Math.sin(t);
        pts.push(curve(.276*Math.sign(c)*Math.abs(c)**.39,level,.322*Math.sign(s)*Math.abs(s)**.4));
      }
      seams.push([tube(pts,.0015,true),binding]);
    }
    return [[bend(box(.56,.111,.65,.046),curve),textile],...seams];
  });

const back = kit.piece('back','G','后倾高靠背','panel','65 × 61 cm','织物、泡棉与木框','panel-wide',
  [0,.667,-.273],zero,[0,.21,-.20],[0,.203,1.33],[quarter,0,0],()=> {
    const contour=(x:number,y:number,z:number):Vec3=>[
      x*(.94+.065*y/.303),y,z-.29*y-.26*Math.max(y,0)+.084*(x/.326)**2+.024*Math.exp(-((y+.16)**2)/.008),
    ];
    const points: Vec3[]=[];
    for (let i=0;i<64;i++) {
      const t=i*Math.PI/32,c=Math.cos(t),s=Math.sin(t);
      points.push(contour(.322*Math.sign(c)*Math.abs(c)**.49,.299*Math.sign(s)*Math.abs(s)**.45,.006));
    }
    const sockets: Surface[]=[];
    for (const side of [-1,1]) {
      sockets.push([box(.038,.092,.013,.005).translate(side*.19,-.304,.104),graph]);
    }
    return [[bend(box(.652,.606,.116,.056),contour),textile],[tube(points,.002,true),binding],...sockets];
  });

for (const [i,s] of [-1,1].entries()) {
  arms.push(kit.piece('arm-'+i,'H','外展软包扶手','panel','宽 10 × 深 60 cm','织物与模塑泡棉','panel-wide',
    [s*.302,.469,0],zero,[s*.21,.05,.07],[s*1.02,.066,.15],[0,0,s*quarter],()=> {
      const shape=(x:number,y:number,z:number):Vec3=>[
        x+s*.12*y,y-.124*z+.015*Math.cos(z*9),z,
      ];
      const pts: Vec3[]=[];
      for (let j=0;j<60;j++) {
        const t=j*Math.PI/30,c=Math.cos(t),v=Math.sin(t);
        pts.push(shape(s*.043,.169*Math.sign(c)*Math.abs(c)**.46,.295*Math.sign(v)*Math.abs(v)**.44));
      }
      return [[bend(box(.099,.345,.60,.048),shape),textile],[tube(pts,.0017,true),binding]];
    }));
  for (const [j,z] of [-.175,.175].entries()) {
    const screw=kit.piece('arm-bolt-'+i+j,'I','扶手连接螺钉','hardware','M6 × 35 mm','镀锌钢','screw',
      [s*.278,.315,z],[0,0,-s*quarter],[s*.16,-.065,0],
      [.15+(2*i+j)*.058,.009,.80],[quarter,0,0],id=>socketScrew(id,.035));
    screw.screwAxis='x';
    armScrews.push(screw);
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

install('摆放座框',[frame],'snap','弹性织带朝上，连接面朝向两侧。','托住前后横框移走。','让四角均匀受托。');
install('对准四角脚座',brackets,'snap','四个斜角套筒朝各自的外侧角点。','沿座框底面取下四个脚座。','确认每块底板贴平。');
install('旋入后脚',rearLegs,'screw','沿斜角脚座轴线接合后侧锥脚。','托住座框，沿轴线旋出后脚。','让脚端向后外侧伸出。');
install('接合前脚',frontLegs,'screw','前脚向前外侧伸出，两边张角对称。','托起前框后旋出前脚。','沿螺纹轴线旋入。');
install('压实保护垫',feet,'click-latch','四片毛毡分别居中贴合脚底。','轻轻揭下脚垫。','清理脚底再按压。');
install('插入后倾靠背',[back],'snap','两只靠背插片对准座框后横档。','托住靠背两侧向上提起。','让两只插片同时入位。');
install('合上外展扶手',arms,'snap','让扶手的上沿向外倾，下缘贴住侧框。','托住两侧软包向外平移。','把外侧缝线朝外。');
install('锁紧扶手连接件',armScrews,'screw','依次固定前后两个横向连接点。','扶住扶手后退回对应螺钉。','两处先定位再紧固。');
install('铺上厚座垫',[cushion],'snap','圆润前缘朝外，让座垫落在弹性织带上。','双手托住前缘取出座垫。','确认两侧布边平顺。');

export const fagerbackenModel = kit.finish({
  id:'ikea-29612679',series:'FAGERBACKEN',cnName:'法格巴肯 扶手椅',
  articleNumber:'296.126.79',category:'chair',categoryLabel:'休闲扶手椅',dimensions:'74 × 84 × 97 cm',
  subtitle:'外展软包扶手与实木锥脚',materialSummary:'织物、泡棉、实木与镀锌钢',
  difficulty:'适中',estimatedMinutes:22,tagline:'略向后仰的高背和外展扶手围成深座，四只实木脚向外舒展。',
  swatchHex:'#BDB19D',floorRingRadius:.57,defaultCameraPos:[1.26,1.10,1.79],defaultCameraTarget:[0,.48,0],
  heroCameraPos:[1.12,1.01,1.65],heroCameraTarget:[0,.48,0],
});
Object.assign(fagerbackenModel.prepGuide!,{
  floorSpace:'约 2.4 × 2.8 m',unpackCameraPos:[0,5.15,2.04],unpackCameraTarget:[0,0,.44],
});
