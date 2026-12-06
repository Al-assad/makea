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

const kit = stoolAssembly('eldberget-set',.90);
const spokeRadius = .310;
const shellFinish: Finish = [0x525654];
const felt: Finish = [0xc9c8c3];
const seam: Finish = [0xaaa9a5];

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

// One swept shell joins the seat to the back. The two skins share a closed rim.
function mouldedShell() {
  // profile components: half-width, height above seat, fore/aft position
  const profile = new THREE.CatmullRomCurve3([
    [.190,-.006,.231],[.212,.003,.219],[.227,.008,.139],[.229,.002,.019],
    [.218,.002,-.096],[.208,.024,-.163],[.210,.083,-.194],
    [.218,.186,-.205],[.228,.325,-.228],[.220,.411,-.238],[.197,.428,-.238],
  ].map(v=>new THREE.Vector3(...v as Vec3)));
  const rows=40, cols=32, stride=cols+1, layer=(rows+1)*stride;
  const positions: number[]=[], indices: number[]=[];
  for (const sign of [1,-1]) {
    for (let row=0;row<=rows;row++) {
      const t=row/rows, p=profile.getPoint(t), tangent=profile.getTangent(t);
      const normal=new THREE.Vector2(-tangent.z,tangent.y).normalize();
      for (let col=0;col<=cols;col++) {
        const u=2*col/cols-1;
        const wing=.028*u*u + sign*.004;
        const topRound=.015*u**4*Math.max(0,5*t-4);
        const frontRound=.019*u**4*Math.max(0,1-6*t);
        positions.push(p.x*u,p.y+normal.x*wing-topRound,p.z+normal.y*wing-frontRound);
      }
    }
  }
  function quad(a:number,b:number,c:number,d:number) { indices.push(a,b,c,a,c,d); }
  for (let row=0;row<rows;row++) {
    for (let col=0;col<cols;col++) {
      const a=row*stride+col, b=a+1, c=b+stride, d=a+stride;
      quad(a,b,c,d);
      quad(a+layer,d+layer,c+layer,b+layer);
    }
    const left=row*stride, right=left+cols;
    quad(left,left+stride,left+stride+layer,left+layer);
    quad(right,right+layer,right+stride+layer,right+stride);
  }
  for (let col=0;col<cols;col++) {
    const top=rows*stride+col;
    quad(col,col+layer,col+layer+1,col+1);
    quad(top,top+1,top+1+layer,top+layer);
  }
  const geo=new THREE.BufferGeometry();
  geo.setAttribute('position',new THREE.Float32BufferAttribute(positions,3));
  geo.setIndex(indices);
  geo.computeVertexNormals();
  return geo;
}

const shell = kit.piece('shell','F','一体注塑座背壳','panel','46 × 47 × 43 cm','深灰聚丙烯','panel-wide',
  [0,.468,0],zero,[0,.24,-.05],[.43,.045,.05],zero,() => {
    const surfaces: Surface[] = [[mouldedShell(),shellFinish]];
    for (const s of [-1,1]) {
      surfaces.push([box(.033,.036,.203,.007).translate(s*.084,-.020,0),shellFinish]);
    }
    return surfaces;
  });

const pad = kit.piece('pad','G','浅灰包边软椅垫','panel','40 × 37 cm','聚酯织物、泡棉','step-top',
  [0,.492,.036],zero,[0,.19,.13],[-.34,.024,.68],zero,() => {
    const fit = (x:number,y:number,z:number):Vec3 => [
      x*(1+.05*z/.185),y+.026*(x/.228)**2-.004*Math.cos(z*12),z,
    ];
    const rim: Vec3[]=[];
    for (let i=0;i<52;i++) {
      const t=i*Math.PI/26, a=Math.cos(t), b=Math.sin(t);
      rim.push(fit(.198*Math.sign(a)*Math.abs(a)**.52,-.001,.182*Math.sign(b)*Math.abs(b)**.52));
    }
    const underside = bend(box(.386,.004,.356,.002),fit).translate(0,-.012,0);
    return [[bend(box(.40,.025,.37,.012),fit),felt],[tube(rim,.0016,true),seam],[underside,charcoal]];
  });
const clips: PartSpec[] = [];
for (const [i,s] of [-1,1].entries()) {
  clips.push(kit.piece('clip-'+i,'H','坐垫侧扣','hardware','28 mm','弹性塑料','foot',
    [s*.202,.505,.03],zero,[s*.12,.055,.02],[.13+i*.09,.030,.68],zero,() => [
      [tube([[-s*.014,.002,0],[0,.002,0],[s*.023,.001,0],[s*.026,-.013,0],
        [s*.023,-.025,0],[s*.014,-.025,0]],.0038),charcoal],
      [box(.025,.004,.019,.002).translate(-s*.009,.002,0),charcoal],
    ]));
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

install('安放一体座壳',[shell],'snap','让座壳底部两排凸台落在底盘两边。','托起座壳，平移离开底盘。','弧面靠背应位于拨杆的后方。');
install('紧固座壳',fixings,'screw','从底盘下方拧入四颗连接螺钉。','扶住壳体，交替退出螺钉。','使用手动扳手交替收紧。');
install('放入防滑软垫',[pad],'snap','防滑面向下，让软垫后缘顺着座壳弧线。','从前缘托起坐垫。','先铺平底面再扣边。');
install('扣住软垫两侧',clips,'click-latch','两个弯钩分别绕过壳体侧缘。','托住软垫后向外松开侧扣。','确认布边没有卷入扣口。');

export const eldbergetSetModel = kit.finish({
  id:'ikea-09331901',series:'ELDBERGET / MALSKÄR',cnName:'埃尔伯格 / 马尔夏 转椅+椅子垫',
  articleNumber:'093.319.01',category:'chair',categoryLabel:'转椅套装',dimensions:'67 × 67 × 90 cm',
  subtitle:'深灰一体壳与可拆软垫',materialSummary:'聚丙烯、聚酯织物、涂层钢与尼龙',
  difficulty:'轻松',estimatedMinutes:16,swatchHex:'#535755',tagline:'座面向上延伸为弧形靠背，浅灰坐垫贴合壳体内侧。',
  floorRingRadius:.48,defaultCameraPos:[1.05,.95,1.55],defaultCameraTarget:[0,.44,0],
  heroCameraPos:[.98,.89,1.49],heroCameraTarget:[0,.44,0],
});
Object.assign(eldbergetSetModel.prepGuide!,{
  floorSpace:'约 2 × 1.8 m',unpackCameraPos:[0,3.4,1.44],unpackCameraTarget:[0,0,.08],
});
