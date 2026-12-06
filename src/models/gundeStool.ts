import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { createStudioMaterialPalette, finalizeBuiltPart, type StudioMaterialPalette } from '../three/materials';
import type { BuildInteractionKind, BuildTask, BuiltPartObject, FurnitureModelDefinition, PartSpec, PrepGuide, StepSpec, Vec3 } from '../types/furniture';

const zero: Vec3 = [0, 0, 0];
const quarter = Math.PI / 2;
const sides = [-1, 1] as const;
type Surface = 'matteCharcoal' | 'rubber' | 'metal' | 'socket';
type Piece = { geo: THREE.BufferGeometry; surface: Surface };
type Maker = (palette: StudioMaterialPalette, id: string) => BuiltPartObject;
const entries: { spec: PartSpec; make: Maker }[] = [];
const steps: StepSpec[] = [];
const buildTasks: BuildTask[] = [];

function box(w: number, h: number, d: number, pos: Vec3 = zero, surface: Surface = 'matteCharcoal'): Piece {
  return { geo: new RoundedBoxGeometry(w, h, d, 2, Math.min(.003, w/4, h/4, d/4)).translate(...pos), surface };
}
function surfaceModel(pieces: () => Piece[]): Maker {
  return (palette, id) => {
    const group = new THREE.Group(), meshes: THREE.Mesh[] = [], edges: THREE.LineSegments[] = [];
    for (const {geo, surface} of pieces()) {
      const material = palette[surface].clone();
      if (surface === 'matteCharcoal') { material.color.setHex(0xf2f1eb); material.roughness = .55; }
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
  const id = 'gundeStool-' + suffix;
  const spec: PartSpec = {id, partCode:code, enName:suffix.replace(/-/g, ' '), name, dimensions, specDetail:dimensions,
    category, material: '黑色粉末涂层钢', iconKind, stepIndex:steps.length,
    assembledPos, assembledRot:zero, unpackPos, unpackRot, explodeOffset, approachOffset:explodeOffset.map(v => v*.45) as Vec3,
    tip:'', disassembleTip:'', ...extra};
  entries.push({spec, make});
  return spec;
}


// Each workbench task shares its parts and camera pose with the corresponding manual page.
function assemble(parts: PartSpec[], title: string, action: BuildInteractionKind, instruction: string,
  reverse: string, caution: string, closeup: string, anchor = parts[0].assembledPos) {
  const first = parts[0], ids = parts.map(p => p.id), index = steps.length;
  const flat = index < 4;
  for (const p of parts) { p.tip = instruction; p.disassembleTip = reverse; }
  steps.push({
    index, title, description: instruction, tip: closeup, disassembleTitle: reverse,
    disassembleDescription: reverse, disassembleTip: reverse, partIds: ids,
    stagePose: flat ? {pos:[-.218,.157,0],rot:[0,0,-quarter]} : {pos:zero,rot:zero},
    cameraPos: [.75,.64,.82], cameraTarget: [0,.22,0],
    hardwareSummary: first.name + ' × ' + parts.length,
    hardwareBadge: {iconKind:first.iconKind!,count:parts.length,label:first.name},
    usesAllenKey: action === 'screw',
    needItems: [{code:first.partCode!,name:first.name,spec:first.dimensions,qty:String(parts.length),
      iconKind:first.iconKind!,highlightPartIds:ids}],
    callouts: [{id:first.id,text:first.partCode!+' × '+parts.length,pos:anchor,partIds:ids}],
    caution: {icon:'align',text:caution},
    loupe: {kind:action==='screw'?'cam-bolt':'shelf-pin',anchorPos:anchor,caption:closeup}
  });
  buildTasks.push({id:first.id+'-task',label:title,sublabel:instruction,guideStepIndex:index,
    partIds:ids,primaryPartId:first.id,interaction:action,needsAlignment:action==='snap'});
}
function tube(a: Vec3,b: Vec3,r: number,surface: Surface='matteCharcoal'): Piece {
  const start=new THREE.Vector3(...a),end=new THREE.Vector3(...b);
  const geo=new THREE.CylinderGeometry(r,r,start.distanceTo(end),32);
  geo.applyQuaternion(new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0,1,0),end.clone().sub(start).normalize()));
  return {geo:geo.translate(...start.lerp(end,.5).toArray()),surface};
}
const pivotHeight=.218;
function bent(points:Vec3[],r:number):Piece{
  const path=new THREE.CurvePath<THREE.Vector3>();
  // Fillet just the knees. The long legs stay straight to their cut ends.
  const corners=points.map(p=>new THREE.Vector3(...p));
  let from=corners[0];
  for(let i=1;i<corners.length-1;i++){
    const p=corners[i],a=corners[i-1].clone().sub(p).normalize(),b=corners[i+1].clone().sub(p).normalize();
    const pre=p.clone().addScaledVector(a,.020),post=p.clone().addScaledVector(b,.020);
    path.add(new THREE.LineCurve3(from,pre));path.add(new THREE.QuadraticBezierCurve3(pre,p,post));from=post;
  }
  path.add(new THREE.LineCurve3(from,corners[corners.length-1]));
  return {geo:new THREE.TubeGeometry(path,100,r,14,false),surface:'matteCharcoal'};
}
function frame(inner:boolean){
  const x=inner?.123:.143,z=inner?1:-1;
  return part(inner?'B':'A',inner?'inner':'outer',inner?'内折架':'外折架','约 47 × 29 cm','frame',inner?'frame-right':'frame-left',
    [0,pivotHeight,0],[inner?.27:-.27,.035,-.16],[inner?1.02:-1.02,0,0],[inner?.16:-.16,.04,0],surfaceModel(()=>[
      bent([[-x,-.21,-z*.138],[-x,.206,z*.118],[x,.206,z*.118],[x,-.21,-z*.138]],.0087),
      tube([-x,-.108,-z*.074],[x,-.108,-z*.074],.006),
      ...sides.map(s=>tube([s*x-.002,0,0],[s*x+.002,0,0],.012,'metal'))
    ]));
}
const outer=frame(false);
assemble([outer],'侧放外折架','snap','将较宽的钢架侧放，上横管朝向座面一端。','从纸板上提起外折架。',
  '保持两根钢腿平行，勿压弯横管。','外折架的枢轴耳朝向框内。',[.143,pivotHeight,0]);
const inner=frame(true);
assemble([inner],'套入内折架','snap','把较窄的钢架插到外架内侧，让两对枢轴孔同心。','沿侧面将内架抽离。',
  '扶住上横管，对齐枢轴时手指远离夹角。','内外耳板贴合在同一转轴线上。',[.123,pivotHeight,0]);
const pins=sides.map((s,i)=>part('C','axle-'+i,'折叠枢轴销','Ø 6 × 40 mm','hardware','cam-bolt',[s*.153,pivotHeight,0],
  [s*.07,.009,.25],zero,[s*.13,0,0],surfaceModel(()=>[
    tube([0,0,0],[-s*.041,0,0],.0033,'metal'),tube([s*.0015,0,0],[-s*.001,0,0],.009,'metal'),
    tube([s*.0014,0,0],[s*.0022,0,0],.004,'matteCharcoal')
  ]),{material:'镀锌钢'}));
assemble(pins,'穿入左右枢轴','snap','把销轴从外耳板穿过内耳板，直到圆头贴住钢管。','托住两副折架，从外侧退出销轴。',
  '两侧轴线都对齐后再推入。','销轴的圆头留在外侧。');
const clips=sides.map((s,i)=>part('D','retainer-'+i,'开口挡圈','Ø 11 mm','hardware','washer',[s*.115,pivotHeight,0],
  [s*.07,.006,.32],[0,0,quarter],[s*.08,.035,0],surfaceModel(()=>[
    {geo:new THREE.TorusGeometry(.0046,.0013,8,25,Math.PI*1.75).rotateY(quarter),surface:'metal'}
  ]),{material:'弹簧钢'}));
assemble(clips,'扣紧轴销挡圈','click-latch','让挡圈开口对准销尾的环槽，按入到位。','托住挡圈边缘，从销尾环槽松开。',
  '按压时用另一手挡住销轴外端。','开口挡圈贴合内侧轴肩。');
// While the pins are fitted the inner U is parallel to the outer U.
for(const page of steps.slice(1,4)){
  page.partOverrides={[inner.id]:{pos:inner.assembledPos,rot:[-1.05,0,0]}};
}
const feet=[false,true].flatMap((innerFlag,frameIndex)=>sides.map((s,i)=>{
  const x=innerFlag?.123:.143,z=innerFlag?-1:1;
  return part('E','shoe-'+frameIndex+i,'防滑管脚帽','Ø 20 mm','hardware','foot',[s*x,.009,z*.139],
    [-.135+(frameIndex*2+i)*.063,.010,.41],zero,[s*.065,-.04,z*.05],surfaceModel(()=>[
      tube([0,-.006,0],[0,.011,0],.0104,'rubber'),tube([0,.010,0],[0,.022,0],.0074,'rubber')
    ]),{material:'防滑橡胶',assembledRot:[-z*.54,0,0]});
}));
assemble(feet,'扶正并压入脚帽','click-latch','扶正折架，将四个脚帽压到圆管切口，展开成 X 形。','收拢折架，逐个拔下脚帽。',
  '抓住横管展开，手指避开两边枢轴。','脚帽包住钢管端部。');
const hinges=sides.map((s,i)=>part('F','bearing-'+i,'座面铰座','约 32 × 24 mm','hardware','wall-bracket',
  [s*.096,.424,-.118],[s*.11,.015,.52],zero,[s*.07,.09,-.06],surfaceModel(()=>[
    {geo:new THREE.TorusGeometry(.0096,.0028,8,27,Math.PI*1.8).rotateY(quarter),surface:'socket'},
    box(.031,.005,.020,[0,.010,0],'socket')
  ]),{material:'模塑聚丙烯'}));
assemble(hinges,'卡上后横管铰座','click-latch','将两个铰座分别卡到后横管两端，安装面朝上。','轻提铰座，从后横管上松开。',
  '留出枢轴转动的间隙。','后横管可在弧形铰座内转动。');

// Sample the central handle and the outer rounded rectangle at matching angles.
// Connecting the concentric contours leaves a genuine, radiused through-slot.
function radial(a:number,w:number,d:number,r:number){
  let low=0,high=Math.hypot(w,d);
  const c=Math.abs(Math.cos(a)),s=Math.abs(Math.sin(a));
  for(let i=0;i<20;i++){
    const m=(low+high)/2,x=m*c-(w/2-r),z=m*s-(d/2-r);
    if(Math.hypot(Math.max(0,x),Math.max(0,z))+Math.min(Math.max(x,z),0)>r)high=m;else low=m;
  }
  return (low+high)/2;
}
function mouldedSeat():Piece{
  const vertices:number[]=[],uv:number[]=[],indices:number[]=[];
  const count=112,rings:[number,number,number][]=[];
  // From underside of the handle, over its rounded lip and across the dished top.
  rings.push([0,-.008,0],[0,-.001,-.002],[0,.002,0]);
  for(let i=1;i<=12;i++)rings.push([i/12,.002,0]);
  rings.push([1,0,.0012],[1,-.009,0],[1,-.011,-.002]);
  for(let i=11;i>=0;i--)rings.push([i/12,-.008,0]);
  for(const [row,[t,h,lip]] of rings.entries())for(let i=0;i<count;i++){
    const a=2*Math.PI*i/count;
    const r=THREE.MathUtils.lerp(radial(a,.092,.028,.013),radial(a,.3376,.3176,.048),t)+lip;
    const x=r*Math.cos(a),z=-r*Math.sin(a);
    const y=h+.010*(x/.17)**2+.005*(z/.16)**2;
    vertices.push(x,y,z);uv.push(x/.34+.5,z/.32+.5);
    if(row){
      const j=(i+1)%count,k=(row-1)*count;
      indices.push(k+i,k+count+i,k+count+j,k+i,k+count+j,k+j);
    }
  }
  const geo=new THREE.BufferGeometry();
  geo.setAttribute('position',new THREE.Float32BufferAttribute(vertices,3));
  geo.setAttribute('uv',new THREE.Float32BufferAttribute(uv,2));
  geo.setIndex(indices);geo.computeVertexNormals();return {geo,surface:'socket'};
}
const seat=part('G','seat','带提手槽弧形凳面','34 × 32 cm','panel','panel-wide',[0,.434,0],
  [0,.013,-.62],zero,[0,.18,.03],surfaceModel(()=>[mouldedSeat(),
    ...sides.flatMap(s=>[box(.012,.014,.197,[s*.091,-.009,.001],'socket'),
      box(.170,.012,.008,[0,-.007,s*.072],'socket')])
  ]),{material:'黑色聚丙烯'});
assemble([seat],'合上带孔凳面','snap','先对准座面后部的铰座，再将凳面前沿放到前横管上。','从提手槽握住凳面，向上掀起。',
  '让前横管进入凳面下方卡槽。','中央长圆槽贯穿凳面，边缘向内圆滑过渡。',[0,.434,0]);
const latch=part('H','latch','折叠限位扣','46 mm','hardware','wall-bracket',[0,.422,.118],
  [0,.009,.62],zero,[0,.095,.085],surfaceModel(()=>[
    box(.046,.006,.026,[0,.009,0],'socket'),...sides.map(s=>box(.042,.017,.004,[0,.001,s*.010],'socket')),
    box(.037,.007,.014,[0,-.006,.015],'rubber')
  ]),{material:'弹性工程塑料'});
assemble([latch],'压紧前横管限位扣','click-latch','按压凳面前缘，让弹片扣住前横管，再轻提凳面确认锁定。','按开限位扣，抬起凳面并拢两副钢架。',
  '确认限位扣完全咬合后再承重。','按片位于凳面下方的前横管外侧。');
const parts=entries.map(e=>e.spec);
const checklist: PrepGuide['checklist']=[...new Set(parts.map(p=>p.partCode!))].map(code=>{
  const family=parts.filter(p=>p.partCode===code), first=family[0];
  return {id:code,code,name:first.name,spec:first.dimensions,qty:family.length,partIds:family.map(p=>p.id),
    iconKind:first.iconKind!,isHardware:first.category==='hardware'};
});
export const gundeStoolModel: FurnitureModelDefinition={
  meta:{id:'ikea-70570407',series:'GUNDE',cnName:'冈德尔 折叠凳',articleNumber:'705.704.07',category:'stool',categoryLabel:'折叠凳',
    dimensions:'34 × 32 × 45 cm',subtitle:'交叉钢管与提手凳面',materialSummary:'粉末涂层钢、聚丙烯、橡胶',
    difficulty:'轻松',estimatedMinutes:12,tagline:'提手藏在弧形凳面的中央，侧面的两副钢架绕一对销轴开合。',
    swatchHex:'#414340',floorRingRadius:.39,defaultCameraPos:[.68,.60,.78],defaultCameraTarget:[0,.23,0],
    heroCameraPos:[.61,.55,.74],heroCameraTarget:[0,.225,0],
    partCount:parts.filter(p=>p.category!=='hardware').length,hardwareCount:parts.filter(p=>p.category==='hardware').length},
  parts,steps,buildTasks,
  prepGuide:{floorSpace:'约 1.5 × 1.6 米，留出折架展开空间',people:'1 人，桌面或地面铺垫操作',checklist,
    tools:[{id:'pad',name:'防刮软垫',iconKind:'panel-wide',required:false,workaround:'可将包装纸箱摊平后垫在零件下方。'}],
    unpackCameraPos:[.08,2.5,.8],unpackCameraTarget:[0,0,.05],
    unpackCallouts:checklist.map(item=>({id:item.id,text:item.code!,pos:parts.find(p=>p.id===item.partIds[0])!.unpackPos!,partIds:item.partIds}))},
  buildParts(){const palette=createStudioMaterialPalette(); return new Map(entries.map(({spec,make})=>[spec.id,make(palette,spec.id)]));}
};
