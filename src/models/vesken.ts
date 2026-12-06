import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { createRoundedRectShape, createStudioMaterialPalette, finalizeBuiltPart, type StudioMaterialPalette } from '../three/materials';
import type { BuildInteractionKind, BuildTask, BuiltPartObject, FurnitureModelDefinition, PartSpec, PrepGuide, StepSpec, Vec3 } from '../types/furniture';

const zero: Vec3 = [0, 0, 0];
const quarter = Math.PI / 2;
const sides = [-1, 1] as const;
type Surface = 'matteWhite' | 'rubber' | 'steel' | 'plasticLight';
type Piece = { geo: THREE.BufferGeometry; surface: Surface };
type Maker = (palette: StudioMaterialPalette, id: string) => BuiltPartObject;
const entries: { spec: PartSpec; make: Maker }[] = [];
const steps: StepSpec[] = [];
const buildTasks: BuildTask[] = [];

function box(w: number, h: number, d: number, pos: Vec3 = zero, surface: Surface = 'matteWhite'): Piece {
  return { geo: new RoundedBoxGeometry(w, h, d, 2, Math.min(.003, w/4, h/4, d/4)).translate(...pos), surface };
}
function surfaceModel(pieces: () => Piece[]): Maker {
  return (palette, id) => {
    const group = new THREE.Group(), meshes: THREE.Mesh[] = [], edges: THREE.LineSegments[] = [];
    for (const {geo, surface} of pieces()) {
      const material = palette[surface].clone();
      if (surface === 'matteWhite') { material.color.setHex(0xf2f1eb); material.roughness = .55; }
      const mesh = new THREE.Mesh(geo, material);
      mesh.castShadow = mesh.receiveShadow = true;
      const outline = new THREE.LineSegments(new THREE.EdgesGeometry(geo, 42), palette.edge.clone());
      group.add(mesh, outline); meshes.push(mesh); edges.push(outline);
    }
    return finalizeBuiltPart(id, { group, meshes, edges }, false);
  };
}
function part(code: string, suffix: string, name: string, dimensions: string, category: PartSpec['category'], iconKind: string,
  assembledPos: Vec3, unpackPos: Vec3, unpackRot: Vec3, explodeOffset: Vec3, make: Maker, extra: Partial<PartSpec> = {}) {
  const id = 'vesken-' + suffix;
  const spec: PartSpec = {id, partCode:code, enName:suffix.replace(/-/g, ' '), name, dimensions, specDetail:dimensions,
    category, material: '模塑聚丙烯', iconKind, stepIndex:steps.length,
    assembledPos, assembledRot:zero, unpackPos, unpackRot, explodeOffset, approachOffset:explodeOffset.map(v => v*.45) as Vec3,
    tip:'', disassembleTip:'', ...extra};
  entries.push({spec, make});
  return spec;
}


function step(title: string, description: string, reverse: string, ps: PartSpec[], extras: Partial<StepSpec> = {}) {
  const index = steps.length, flat = index < 2;
  const codes = [...new Set(ps.map(p => p.partCode!))];
  const anchor = (p: PartSpec): Vec3 => p.assembledPos;
  ps.forEach(p => { p.tip = description; p.disassembleTip = reverse; });
  steps.push({index, title, description, tip:description, disassembleTitle:reverse, disassembleDescription:reverse, disassembleTip:reverse,
    partIds:ps.map(p => p.id), hardwareSummary:codes.map(c => ps.find(p=>p.partCode===c)!.name + ' × ' + ps.filter(p=>p.partCode===c).length).join(' · '),
    stagePose:flat ? {pos:[0,.136,0], rot:[Math.PI,0,0]} : {pos:zero, rot:zero},
    cameraPos:flat ? [.95,1.04,1.06] : [.84,.83,1.03], cameraTarget:flat ? [0,.09,0] : [0,.35,0],
    needItems:codes.map(code => { const items = ps.filter(p=>p.partCode===code); return {code, name:items[0].name, iconKind:items[0].iconKind!,
      spec:items[0].dimensions, qty:String(items.length), highlightPartIds:items.map(p=>p.id)}; }),
    callouts:codes.map(code => {const items = ps.filter(p=>p.partCode===code); return {id:code, text:code+' × '+items.length, pos:anchor(items[0]), partIds:items.map(p=>p.id)};}),
    ...extras});
}
function task(ps: PartSpec[], interaction: BuildInteractionKind, label: string) {
  const first = ps[0];
  buildTasks.push({id:first.id+'-task', label, sublabel:first.tip, guideStepIndex:first.stepIndex, partIds:ps.map(p=>p.id),
    primaryPartId:first.id, interaction, needsAlignment:interaction==='snap', ...(interaction==='tap-hammer'?{tapCount:2}:{})});
}

function tube(a: Vec3,b: Vec3,r: number,surface: Surface='matteWhite'): Piece {
  const start=new THREE.Vector3(...a),end=new THREE.Vector3(...b);
  const geo=new THREE.CylinderGeometry(r,r,start.distanceTo(end),32);
  geo.applyQuaternion(new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0,1,0),end.clone().sub(start).normalize()));
  return {geo:geo.translate(...start.lerp(end,.5).toArray()),surface};
}
const corners=sides.flatMap(x=>sides.map(z=>[x*.232,z*.058] as const));
const levels=[.048,.335,.622];
// Follow each rounded perimeter up the outside, over the rolled lip and back
// down to the tray floor. The two skins converge at the moulded lower edge.
function trayWalls():Piece {
  const profile=[
    [.493,.139,.002,.018],[.503,.146,.009,.022],[.533,.174,.081,.025],
    [.539,.18,.084,.026],[.54,.18,.087,.026],[.537,.178,.088,.025],
    [.531,.172,.087,.024],[.528,.169,.082,.023],[.498,.141,.010,.019],
    [.49,.135,.006,.017],[.493,.139,.002,.018]
  ];
  const vertices:number[]=[], UV:number[]=[],indices:number[]=[];
  for(const [w,d,y,r] of profile){
    const points=createRoundedRectShape(w,d,r).getPoints(10);
    if(points[0].equals(points[points.length-1])) points.pop();
    const offset=vertices.length/3, n=points.length;
    points.forEach((p,i)=>{
      vertices.push(p.x,y,-p.y);UV.push(i/n,y/.088);
      if(offset){
        const a=offset-n+i,b=offset-n+(i+1)%n;
        indices.push(a,b,b+n,a,b+n,a+n);
      }
    });
  }
  const geo=new THREE.BufferGeometry();
  geo.setAttribute('position',new THREE.Float32BufferAttribute(vertices,3));
  geo.setAttribute('uv',new THREE.Float32BufferAttribute(UV,2));
  geo.setIndex(indices);geo.computeVertexNormals();
  return {geo,surface:'matteWhite'};
}
function roundedSlot(x:number,z:number,w:number,d:number){
  const shape=createRoundedRectShape(w,d,d/2);
  const points=shape.getPoints(6).map(p=>p.add(new THREE.Vector2(x,z)));
  return new THREE.Path(points);
}
function socket(x:number,z:number):Piece {
  const section:[number,number][]=[[.0104,.003],[.014,.005],[.0125,.085],[.013,.087],[.0125,.088],[.0083,.088],[.0083,.003],[.0104,.003]];
  return {geo:new THREE.LatheGeometry(section.map(([r,y])=>new THREE.Vector2(r,y)),28).translate(x,0,z),surface:'matteWhite'};
}
function basket(): Piece[] {
  const floor=createRoundedRectShape(.499,.144,.020);
  for(let i=-3;i<=3;i++) for(const row of [-1,0,1]){
    floor.holes.push(roundedSlot(i*.061,row*.035,.046,.006));
  }
  for(const [x,z] of corners){
    const bore=new THREE.Path();
    bore.absarc(x,-z,.0083,0,2*Math.PI,true);
    floor.holes.push(bore);
  }
  const plate=new THREE.ExtrudeGeometry(floor,{depth:.004,curveSegments:9,bevelEnabled:false}).rotateX(-quarter).translate(0,.002,0);
  return [trayWalls(),{geo:plate,surface:'matteWhite'},...corners.flatMap(([x,z])=>[
      socket(x,z),box(.008,.067,.013,[x,.049,z+Math.sign(z)*.017],'matteWhite')
    ]),
    ...sides.map(s=>box(.432,.004,.005,[0,.002,s*.043],'plasticLight'))];
}
function makeBasket(index:number){
  return part('A','tray-'+index,'圆角排水储物篮','54 × 18 × 8.8 cm','panel','panel-wide',[0,levels[index],0],
    [-.38,.002,-.41+index*.285],zero,[0,.08+index*.11,(index-1)*.10],surfaceModel(basket));
}
const lower=makeBasket(0);
step('倒扣底层篮','将一个储物篮开口朝下放在纸板上，四个角座露在上方。','最后拿起底层篮。',[lower]);
task([lower],'snap','倒放底层篮');
const wheels=corners.map(([x,z],i)=>part('B','wheel-'+i,'万向滚轮','Ø 32 mm','hardware','wheel',[x,.016,z],
  [.16+i*.076,.016,.37],zero,[Math.sign(x)*.08,-.045,Math.sign(z)*.05],surfaceModel(()=>[
    tube([-.007,0,.006],[.007,0,.006],.016,'rubber'),
    tube([-.013,0,.006],[.013,0,.006],.004,'steel'),
    ...sides.map(s=>box(.004,.019,.020,[s*.010,.006,.006],'plasticLight')),
    tube([0,.014,0],[0,.024,0],.012,'plasticLight'),
    tube([0,.024,0],[0,.045,0],.0078,'plasticLight')
  ]),{material:'塑料轮架、弹性轮面与钢轴',assembledRot:[0,i*.73,0]}));
step('按入四个滚轮','握住轮架，把插轴垂直压进底部角座，直到轴肩贴合。','握住轮架，从角座直线拔出。',wheels,
  {hardwareBadge:{iconKind:'wheel',count:4},loupe:{kind:'shelf-pin',anchorPos:wheels[0].assembledPos,caption:'压住轮架，使轴肩贴平底部角座'}});
task(wheels.slice(0,2),'click-latch','压入左端两轮');task(wheels.slice(2),'click-latch','压入右端两轮');
function posts(level:number) {
  const items=corners.map(([x,z],i)=>part('C','post-'+level+'-'+i,'插接立柱','约 24 cm','leg','rail',[x,levels[level]+.088,z],
    [.10+i*.058,.012,-.48+level*.36],[quarter,0,0],[Math.sign(x)*.12,.08+level*.05,Math.sign(z)*.085],
    surfaceModel(()=>{
      const section:[number,number][]=[[0,-.020],[.0071,-.020],[.0082,-.014],[.0078,-.012],[.0078,0],
        [.0109,0],[.0112,.003],[.0108,.194],[.011,.198],[.008,.199],[.008,.214],[.0072,.219],[0,.219]];
      return [{geo:new THREE.LatheGeometry(section.map(([r,y])=>new THREE.Vector2(r,y)),28),surface:'matteWhite'}];
    })));
  const title=level?'插上上层立柱':'翻正底篮，插入第一组立柱';
  step(title,'一手扶住篮角，一手沿轴向压下立柱，直到柱肩贴住角座。','固定下方储物篮，将立柱逐根拔出。',items,
    {loupe:{kind:'shelf-pin',anchorPos:items[0].assembledPos,caption:'柱肩与角座之间没有缝隙'}});
  task(items.slice(0,2),'click-latch','扣入左端两根立柱');task(items.slice(2),'click-latch','扣入右端两根立柱');
}
posts(0);
const middle=makeBasket(1);
step('扣上中层篮','四个角座同时对准柱头，交替按压两端，确认篮体水平。','双手从两端均匀抬起中层篮。',[middle]);
task([middle],'click-latch','压平中层篮');
posts(1);
const upper=makeBasket(2);
step('装上顶层篮','让四个底孔套住上层立柱，按四角将篮体压到位。','清空顶层篮，握牢两端抬起。',[upper],
  {caution:{icon:'protect',text:'用掌根按压篮角，手指避开篮底与柱肩之间的接缝。'}});
task([upper],'click-latch','压紧顶层篮');
const caps=corners.map(([x,z],i)=>part('D','cap-'+i,'端盖塞','Ø 25 mm','hardware','washer',[x,.709,z],
  [.16+i*.068,.013,.53],zero,[Math.sign(x)*.05,.10,Math.sign(z)*.05],surfaceModel(()=>[
    tube([0,-.014,0],[0,-.002,0],.008,'plasticLight'),
    tube([0,-.013,0],[0,-.011,0],.0086,'plasticLight'),
    tube([0,-.001,0],[0,.002,0],.0124,'matteWhite')
  ])));
step('封好顶端四角','把端盖压进顶层角座，绕每只端盖轻按一圈。','从端盖边缘抬起，垂直拔出。',caps,
  {hardwareBadge:{iconKind:'washer',count:4}});
task(caps.slice(0,2),'click-latch','扣上左端盖塞');task(caps.slice(2),'click-latch','扣上右端盖塞');
const parts=entries.map(e=>e.spec);
const checklist: PrepGuide['checklist']=[...new Set(parts.map(p=>p.partCode!))].map(code=>{
  const family=parts.filter(p=>p.partCode===code), first=family[0];
  return {id:code,code,name:first.name,spec:first.dimensions,qty:family.length,partIds:family.map(p=>p.id),
    iconKind:first.iconKind!,isHardware:first.category==='hardware'};
});
export const veskenModel: FurnitureModelDefinition={
  meta:{id:'ikea-10613909',series:'VESKEN',cnName:'维灰恩 推车',articleNumber:'106.139.09',category:'storage',categoryLabel:'浴室推车',
    dimensions:'54 × 18 × 71 cm',subtitle:'三层窄身排水推车',materialSummary:'模塑聚丙烯、弹性轮面与钢轴',
    difficulty:'轻松',estimatedMinutes:12,tagline:'十八厘米的窄篮推进洗手台旁，瓶罐立在三排排水孔上方。',
    swatchHex:'#e9e7de',floorRingRadius:.53,defaultCameraPos:[.85,.83,1.03],defaultCameraTarget:[0,.35,0],
    heroCameraPos:[.81,.81,.96],heroCameraTarget:[0,.36,0],
    partCount:parts.filter(p=>p.category!=='hardware').length,hardwareCount:parts.filter(p=>p.category==='hardware').length},
  parts,steps,buildTasks,
  prepGuide:{floorSpace:'约 1.6 × 1.4 米，留出三只篮子的平铺空间',people:'1 人，徒手按压装配',checklist,
    tools:[{id:'pad',name:'防刮软垫',iconKind:'panel-wide',required:false,workaround:'可将包装纸箱摊平后垫在零件下方。'}],
    unpackCameraPos:[.08,2.55,.82],unpackCameraTarget:[0,0,.05],
    unpackCallouts:checklist.map(item=>({id:item.id,text:item.code!,pos:parts.find(p=>p.id===item.partIds[0])!.unpackPos!,partIds:item.partIds}))},
  buildParts(){const palette=createStudioMaterialPalette(); return new Map(entries.map(({spec,make})=>[spec.id,make(palette,spec.id)]));}
};
