import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { createHexScrewGroup, createStudioMaterialPalette, finalizeBuiltPart, type StudioMaterialPalette } from '../three/materials';
import type { BuildInteractionKind, BuildTask, BuiltPartObject, FurnitureModelDefinition as FurnitureAssembly, PartSpec, PrepGuide, StepSpec, Vec3 } from '../types/furniture';

const zero: Vec3 = [0, 0, 0];
const quarter = Math.PI / 2;
const sides = [-1, 1] as const;
type Surface = 'terracotta' | 'oak' | 'metal' | 'rubber' | 'linen';
type Piece = { geo: THREE.BufferGeometry; surface: Surface };
type Maker = (palette: StudioMaterialPalette, id: string) => BuiltPartObject;
const entries: { spec: PartSpec; make: Maker }[] = [];
const steps: StepSpec[] = [];
const buildTasks: BuildTask[] = [];

function box(w: number, h: number, d: number, pos: Vec3 = zero, surface: Surface = 'terracotta'): Piece {
  return { geo: new RoundedBoxGeometry(w, h, d, 2, Math.min(.003, w/4, h/4, d/4)).translate(...pos), surface };
}
function surfaceModel(pieces: () => Piece[]): Maker {
  return (palette, id) => {
    const group = new THREE.Group(), meshes: THREE.Mesh[] = [], edges: THREE.LineSegments[] = [];
    for (const {geo, surface} of pieces()) {
      const material = palette[surface].clone();
      if (surface === 'terracotta') { material.color.setHex(0x8e5a35); material.roughness = .54; }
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
  const id = 'landskrona-' + suffix;
  const spec: PartSpec = {id, partCode:code, enName:suffix.replace(/-/g, ' '), name, dimensions, specDetail:dimensions,
    category, material: '头层牛皮、泡棉', iconKind, stepIndex:steps.length,
    assembledPos, assembledRot:zero, unpackPos, unpackRot, explodeOffset, approachOffset:explodeOffset.map(v => v*.45) as Vec3,
    tip:'', disassembleTip:'', ...extra};
  entries.push({spec, make});
  return spec;
}


// Each workbench task shares its parts and camera pose with the corresponding manual page.
function assemble(parts: PartSpec[], title: string, action: BuildInteractionKind, instruction: string,
  reverse: string, caution: string, closeup: string, anchor = parts[0].assembledPos) {
  const first = parts[0], ids = parts.map(p => p.id), index = steps.length;
  const flat = index < 3;
  for (const p of parts) { p.tip = instruction; p.disassembleTip = reverse; }
  steps.push({
    index, title, description: instruction, tip: closeup, disassembleTitle: reverse,
    disassembleDescription: reverse, disassembleTip: reverse, partIds: ids,
    stagePose: flat ? {pos:[0,.337,0],rot:[Math.PI,0,0]} : {pos:zero,rot:zero},
    cameraPos: flat ? [1.78,1.83,2.13] : [1.76,1.23,2.69], cameraTarget: flat ? [0,.14,0] : [0,.42,0],
    hardwareSummary: first.name + ' × ' + parts.length,
    hardwareBadge: {iconKind:first.iconKind!,count:parts.length,label:first.name},
    usesAllenKey: action === 'screw' && first.category === 'hardware',
    needItems: [{code:first.partCode!,name:first.name,spec:first.dimensions,qty:String(parts.length),
      iconKind:first.iconKind!,highlightPartIds:ids}],
    callouts: [{id:first.id,text:first.partCode!+' × '+parts.length,pos:anchor,partIds:ids}],
    caution: {icon:'align',text:caution},
    loupe: {kind:action==='screw'?'cam-bolt':'shelf-pin',anchorPos:anchor,caption:closeup}
  });
  buildTasks.push({id:first.id+'-task',label:title,sublabel:instruction,guideStepIndex:index,
    partIds:ids,primaryPartId:first.id,interaction:action,needsAlignment:action==='snap', ...(action==='tap-hammer'?{tapCount:2}:{})});
}
function tube(a: Vec3,b: Vec3,r: number,surface: Surface='terracotta'): Piece {
  const start=new THREE.Vector3(...a),end=new THREE.Vector3(...b);
  const geo=new THREE.CylinderGeometry(r,r,start.distanceTo(end),32);
  geo.applyQuaternion(new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0,1,0),end.clone().sub(start).normalize()));
  return {geo:geo.translate(...start.lerp(end,.5).toArray()),surface};
}


function seam(points:Vec3[],r:number,surface:Surface,closed=false):Piece{
  const curve=new THREE.CatmullRomCurve3(points.map(p=>new THREE.Vector3(...p)),closed);
  return {geo:new THREE.TubeGeometry(curve,Math.max(24,points.length*2),r,7,closed),surface};
}
function welt(w:number,d:number,r:number,y:number,surface:Surface):Piece{
  const points:Vec3[]=[];
  for(const [sx,sz,start] of [[1,1,0],[-1,1,quarter],[-1,-1,Math.PI],[1,-1,3*quarter]]){
    for(let i=0;i<=9;i++){
      const a=start+i*quarter/9;
      points.push([sx*(w/2-r)+r*Math.cos(a),y,sz*(d/2-r)+r*Math.sin(a)]);
    }
  }
  const outline:Vec3[]=[];
  points.forEach((a,i)=>{
    const b=points[(i+1)%points.length];
    const steps=Math.ceil(Math.hypot(b[0]-a[0],b[2]-a[2])/.024);
    for(let k=0;k<steps;k++)outline.push([a[0]+(b[0]-a[0])*k/steps,y,a[2]+(b[2]-a[2])*k/steps]);
  });
  return seam(outline,.002,surface,true);
}
const base=part('A','deck','弹簧座框','179 × 85 cm','frame','frame-left',[0,.245,0],
  [0,.094,-1.34],zero,[0,-.07,0],surfaceModel(()=>{
    const pieces:Piece[]=[box(1.780,.172,.095,[0,0,.380]),box(1.780,.169,.080,[0,0,-.384]),
      box(.048,.110,.680,[0,-.008,0],'oak')];
    for(const s of sides)pieces.push(box(.080,.170,.6765,[s*.850,0,-.00575]),box(1.761,.025,.032,[0,.073,s*.337],'oak'));
    for(let i=0;i<20;i++){
      const x=(i-9.5)*.084,points:Vec3[]=[];
      for(let j=0;j<=48;j++)points.push([x+.019*Math.sin(j*Math.PI/2),.071+.009*Math.sin(j*Math.PI/48),-.342+j*.684/48]);
      pieces.push(seam(points,.0023,'metal'),...sides.map(s=>box(.038,.012,.019,[x,.076,s*.339],'metal')));
    }
    pieces.push(box(1.767,.008,.699,[0,.086,0],'linen'));
    return pieces;
  }),{material:'软包木框、蛇形弹簧、承托布'});
assemble([base],'倒放弹簧座框','snap','两人把座框翻到软垫上，使底部四个安装面朝上。','抓住木框两端搬起。',
  '先清空纸板上的硬物。','前围包皮，弹簧在承托布下连接前后木档。',[.48,.326,.34]);
const corners=sides.flatMap(x=>sides.map(z=>[x*.851,z*.375] as const));
const plates=corners.map(([x,z],i)=>part('B','plate-'+i,'螺纹安装板','64 × 52 mm','hardware','washer',[x,.157,z],
  [-.42+i*.12,.012,1.68],zero,[Math.sign(x)*.06,-.08,Math.sign(z)*.04],surfaceModel(()=>[
    box(.064,.005,.052,zero,'metal'),tube([0,-.006,0],[0,.011,0],.009,'metal'),
    ...sides.flatMap(a=>sides.map(b=>tube([a*.024,-.004,b*.018],[a*.024,-.002,b*.018],.0035,'metal')))
  ]),{material:'镀锌钢'}));
assemble(plates,'嵌合四角安装板','snap','让螺纹套对准木框角孔，四角安装板贴平框底。','将安装板从角孔中移出。',
  '四处套口均应朝外。','中心螺纹套接收木腿顶端的螺杆。');
const legs=corners.map(([x,z],i)=>part('C','leg-'+i,'锥形高脚','15 cm','leg','leg',[x,0,z],
  [.20+i*.10,.021,1.56],[quarter,0,0],[Math.sign(x)*.10,-.17,Math.sign(z)*.09],surfaceModel(()=>[
    {geo:new THREE.LatheGeometry([[0,.003],[.013,.003],[.015,.006],[.021,.143],[.020,.151],[0,.151]].map(([r,h])=>new THREE.Vector2(r,h)),32),surface:'oak'},
    tube([0,0,0],[0,.004,0],.013,'rubber'),tube([0,.151,0],[0,.170,0],.004,'metal')
  ]),{material:'实心橡木、钢制螺杆',screwAxis:'y'}));
assemble(legs,'旋入橡木高脚','screw','用手逐条旋入木腿，让宽肩抵到金属安装板。','扶住座框，反向旋出木腿。',
  '握住木腿，不要用钳子夹木面。','锥形细端与护脚垫朝地。');
const rear=part('D','rear','软包后围','181 × 59 cm','frame','back-panel',[0,.452,-.395],
  [0,.055,-.60],[quarter,0,0],[0,.13,-.27],surfaceModel(()=>[
    {geo:new RoundedBoxGeometry(1.812,.592,.096,5,.026),surface:'terracotta'},
    ...sides.map(s=>box(.067,.125,.010,[s*.85,-.202,.049],'metal'))
  ]));
assemble([rear],'扶正座框，插入后围','slide-track','两人扶住框架翻正，再将后围两端插入座框后侧。','向上提离软包后围。',
  '不要握住单条木腿翻转整座。','后围的金属插片朝向座框。',[.85,.25,-.345]);
for(const s of sides){
  const arm=part('E','arm-'+s,'直边薄扶手','13 × 88 × 44 cm','frame','armchair',[s*.955,.402,0],
    [s*1.32,.223,-.11],zero,[s*.22,.065,0],surfaceModel(()=>[
      {geo:new RoundedBoxGeometry(.130,.438,.890,6,.025),surface:'terracotta'},
      ...[-.258,.251].map(z=>seam([[s*.063,-.196,z],[s*.0645,-.06,z],[s*.0645,.094,z],[s*.059,.207,z]],.0012,'terracotta')),
      ...sides.map(z=>box(.006,.095,.044,[-s*.064,-.116,z*.285],'metal'))
    ]));
  assemble([arm],s<0?'安放左扶手':'安放右扶手','snap','把内侧连接片压在座框外侧，前沿与软包前围平齐。','托住扶手底边向外移开。',
    '避开皮面侧缝，握住底边。','窄扶手的面料接缝沿侧面竖向排列。');
}
const bolts=corners.map(([x,z],i)=>part('F','bolt-'+i,'扶手连接螺栓','M8 × 50 mm','hardware','screw',[Math.sign(x)*.883,.285,Math.sign(z)*.285],
  [-.42+i*.11,.008,1.82],[quarter,0,0],[Math.sign(x)*.14,0,Math.sign(z)*.04],
  (p,id)=>finalizeBuiltPart(id,createHexScrewGroup(.050,p.metal,p.socket,p.edge),false),
  {material:'镀锌钢',screwAxis:'x',assembledRot:[0,0,-Math.sign(x)*quarter]}));
assemble(bolts,'锁紧两侧扶手','screw','先带入四颗螺栓，从座框内侧交替收紧。','托住扶手，逐颗松开。',
  '四颗均吃进螺纹后再收紧。','螺杆从座框向外连接扶手。');

// Deform a finely sampled rounded block so the pressed wells and the channels
// between buttons exist in the leather itself, including away from its edges.
function tufted(w:number,h:number,d:number,rows:number):Piece[]{
  const sites:Vec3[]=[];
  for(let row=0;row<rows;row++) for(let col=0;col<4;col++)
    sites.push([(col-1.5)*w/4,0,(row-(rows-1)/2)*d/rows]);
  function relief(x:number,z:number){
    const dx=x/(w/4)+1.5,dz=z/(d/rows)+(rows-1)/2;
    const line=(v:number)=>Math.exp(-110*(v-Math.round(v))**2);
    let height=.009*(1-(2*x/w)**2)*(1-(2*z/d)**2)-.003*(line(dx)+line(dz));
    for(const [bx,,bz] of sites)height-=.019*Math.exp(-((x-bx)**2+(z-bz)**2)/.00048);
    return height;
  }
  const geo=new THREE.BoxGeometry(1,1,1,72,10,54),attr=geo.getAttribute('position');
  for(let i=0;i<attr.count;i++){
    const p=new THREE.Vector3().fromBufferAttribute(attr,i),core=p.clone().clampScalar(-.428,.428);
    p.sub(core).normalize().multiplyScalar(.072).add(core);
    const x=p.x*w,z=p.z*d;
    attr.setXYZ(i,x,p.y*h+THREE.MathUtils.smoothstep(p.y,.19,.48)*relief(x,z),z);
  }
  geo.computeVertexNormals();
  const pieces:Piece[]=[{geo,surface:'terracotta'},welt(w,d,.041,-.014,'terracotta')];
  for(const [x,,z] of sites)pieces.push({geo:new THREE.SphereGeometry(.0073,16,9).scale(1,.43,1)
    .translate(x,h/2+relief(x,z)+.0017,z),surface:'terracotta'});
  return pieces;
}
for(const back of [false,true])for(const s of sides){
  const name=back?'拉扣靠垫':'拉扣坐垫';
  const pad=part(back?'H':'G',(back?'back-':'seat-')+s,name,back?'89 × 38 cm':'89 × 63 cm','panel',back?'panel-tall':'panel-wide',
    [s*.444,back?.586:.398,back?-.284:.108],[s*.50,.071,back?.98:.26],zero,[s*.08,back?.32:.18,back?-.12:.20],
    surfaceModel(()=>tufted(.884,back?.116:.122,back?.379:.633,back?2:3)),{assembledRot:back?[1.411,0,0]:zero});
  assemble([pad],(s<0?'放入左':'放入右')+name,'snap',back?'将靠垫下沿落在座垫后方，让有拉扣的一面朝前。':'将宽坐垫放上承托布，前沿与相邻坐垫对齐。',
    '双手从垫底托起。','不要拉住纽扣搬移软垫。','皮面沿缝线收进拉扣凹窝。');
}
const parts=entries.map(e=>e.spec);
const checklist: PrepGuide['checklist']=[...new Set(parts.map(p=>p.partCode!))].map(code=>{
  const family=parts.filter(p=>p.partCode===code), first=family[0];
  return {id:code,code,name:first.name,spec:first.dimensions,qty:family.length,partIds:family.map(p=>p.id),
    iconKind:first.iconKind!,isHardware:first.category==='hardware'};
});
export function buildLandskrona(): FurnitureAssembly {
  return {
    meta:{id:'landskrona',series:'LANDSKRONA',cnName:'兰德克纳 三人沙发',articleNumber:'390.317.02',category:'sofa',categoryLabel:'三人沙发',
      dimensions:'204 × 89 × 78 cm',subtitle:'金棕色拉扣皮面与橡木高腿',materialSummary:'头层牛皮、涂层织物、泡棉与橡木',difficulty:'适中',estimatedMinutes:35,
      partCount:parts.filter(p=>p.category!=='hardware').length,hardwareCount:parts.filter(p=>p.category==='hardware').length,
      swatchHex:'#8E5A35',floorRingRadius:1.48,tagline:'两幅宽皮垫上，缝线与凹陷的拉扣围成细密方格。',
      defaultCameraPos:[2.36,1.38,2.98],defaultCameraTarget:[0,.41,0],heroCameraPos:[1.89,1.20,2.87],heroCameraTarget:[0,.42,0]},
    parts,steps,buildTasks,
    prepGuide:{floorSpace:'约 4 × 5 米，分开放置框架、扶手、五金与软垫',people:'2 人扶正并搬放框架',checklist,
      tools:[{id:'key',name:'内六角扳手',iconKind:'allen-key',required:true,workaround:'可使用匹配螺栓孔的手动内六角批头。'},
        {id:'pad',name:'防刮软垫',iconKind:'panel-wide',required:false,workaround:'将包装纸箱摊平放在软包与地面之间。'}],
      unpackCameraPos:[.18,7.7,2.1],unpackCameraTarget:[0,0,.33],
      unpackCallouts:checklist.map(item=>({id:item.id,text:item.code!,pos:parts.find(p=>p.id===item.partIds[0])!.unpackPos!,partIds:item.partIds}))},
    buildParts(){const palette=createStudioMaterialPalette();return new Map(entries.map(({spec,make})=>[spec.id,make(palette,spec.id)]));}
  };
}
