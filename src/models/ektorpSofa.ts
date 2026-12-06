import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { createHexScrewGroup, createStudioMaterialPalette, finalizeBuiltPart, type StudioMaterialPalette } from '../three/materials';
import type { BuildInteractionKind, BuildTask, BuiltPartObject, FurnitureModelDefinition as FurnitureAssembly, PartSpec, PrepGuide, StepSpec, Vec3 } from '../types/furniture';

const zero: Vec3 = [0, 0, 0];
const quarter = Math.PI / 2;
const sides = [-1, 1] as const;
type Surface = 'linen' | 'oak' | 'metal' | 'rubber' | 'matteWarmGrey';
type Piece = { geo: THREE.BufferGeometry; surface: Surface };
type Maker = (palette: StudioMaterialPalette, id: string) => BuiltPartObject;
const entries: { spec: PartSpec; make: Maker }[] = [];
const steps: StepSpec[] = [];
const buildTasks: BuildTask[] = [];

function box(w: number, h: number, d: number, pos: Vec3 = zero, surface: Surface = 'linen'): Piece {
  return { geo: new RoundedBoxGeometry(w, h, d, 2, Math.min(.003, w/4, h/4, d/4)).translate(...pos), surface };
}
function surfaceModel(pieces: () => Piece[]): Maker {
  return (palette, id) => {
    const group = new THREE.Group(), meshes: THREE.Mesh[] = [], edges: THREE.LineSegments[] = [];
    for (const {geo, surface} of pieces()) {
      const material = palette[surface].clone();
      if (surface === 'linen') { material.color.setHex(0xeae5dc); material.roughness = .97; material.side = THREE.DoubleSide; }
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
  const id = 'ektorp-sofa-' + suffix;
  const spec: PartSpec = {id, partCode:code, enName:suffix.replace(/-/g, ' '), name, dimensions, specDetail:dimensions,
    category, material: '米白棉布、泡棉', iconKind, stepIndex:steps.length,
    assembledPos, assembledRot:zero, unpackPos, unpackRot, explodeOffset, approachOffset:explodeOffset.map(v => v*.45) as Vec3,
    tip:'', disassembleTip:'', ...extra};
  entries.push({spec, make});
  return spec;
}


// Each workbench task shares its parts and camera pose with the corresponding manual page.
function assemble(parts: PartSpec[], title: string, action: BuildInteractionKind, instruction: string,
  reverse: string, caution: string, closeup: string, anchor = parts[0].assembledPos) {
  const first = parts[0], ids = parts.map(p => p.id), index = steps.length;
  const flat = index < 2;
  for (const p of parts) { p.tip = instruction; p.disassembleTip = reverse; }
  steps.push({
    index, title, description: instruction, tip: closeup, disassembleTitle: reverse,
    disassembleDescription: reverse, disassembleTip: reverse, partIds: ids,
    stagePose: flat ? {pos:[0,.295,0],rot:[Math.PI,0,0]} : {pos:zero,rot:zero},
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
function tube(a: Vec3,b: Vec3,r: number,surface: Surface='linen'): Piece {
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
const deck=part('A','deck','软包承托座框','178 × 81 cm','frame','frame-left',[0,.187,0],
  [0,.12,-1.52],zero,[0,.08,0],surfaceModel(()=>{
    const pieces:Piece[]=[box(1.782,.207,.081,[0,0,.367]),box(1.782,.204,.074,[0,0,-.368])];
    for(const s of sides)pieces.push(box(.080,.203,.67,[s*.852,0,0]),
      box(1.700,.029,.036,[0,.073,s*.325],'oak'),box(.054,.092,.66,[s*.302,-.024,0],'oak'));
    // Stretch the transverse straps between the two end rails. The woven
    // carrier lies on the long straps and is hidden under the loose cushions.
    for(let i=0;i<21;i++){
      const x=(i-10)*.080;
      pieces.push(box(.045,.006,.696,[x,.082,0],'matteWarmGrey'),
        ...sides.map(s=>box(.049,.007,.014,[x,.086,s*.329],'metal')));
    }
    for(let i=0;i<7;i++)pieces.push(box(1.72,.005,.042,[0,.089,(i-3)*.087],'linen'));
    pieces.push(box(1.727,.006,.692,[0,.093,0]));
    return pieces;
  }),{material:'实木与纤维板、弹性织带、棉布'});
assemble([deck],'铺垫倒放座框','snap','将纸箱摊平，两人托住座框长边翻转，让底角朝上。','两人从两侧抬起座框。',
  '把包装五金移出软包接触面。','宽幅承托织带交错铺在座框内。',[.41,.280,.313]);
const corners=sides.flatMap(x=>sides.map(z=>[x*.851,z*.353] as const));
const feet=corners.map(([x,z],i)=>part('B','foot-'+i,'隐蔽短木脚','约 8 cm','leg','leg',[x,0,z],
  [-.42+i*.135,.004,1.81],zero,[Math.sign(x)*.08,-.10,Math.sign(z)*.04],surfaceModel(()=>[
    {geo:new RoundedBoxGeometry(.065,.079,.065,3,.007).translate(0,.043,0),surface:'oak'},
    box(.059,.005,.059,[0,.0025,0],'rubber'),tube([0,.080,0],[0,.101,0],.004,'metal'),
    box(.066,.003,.066,[0,.084,0],'metal')
  ]),{material:'实木、钢与护脚垫',screwAxis:'y'}));
assemble(feet,'旋入四只短木脚','screw','从底角带入螺纹，用手旋到木脚肩面贴住框底。','扶住座框，依次旋出短脚。',
  '四只木脚贴平后再翻正。','裙摆落在木脚外侧，坐下时由木脚承重。');
const rear=part('C','back-shell','棉布后围','190 × 69 cm','frame','back-panel',[0,.489,-.365],
  [0,.079,-.62],[quarter,0,0],[0,.15,-.25],surfaceModel(()=>[
    {geo:new RoundedBoxGeometry(1.896,.687,.144,6,.051),surface:'linen'},
    ...sides.flatMap(s=>[box(.058,.131,.012,[s*.879,-.239,.065],'metal'),
      box(.040,.047,.019,[s*.879,-.291,.069],'metal')])
  ]));
assemble([rear],'扶正底座，装入后围','slide-track','两人握住座框翻正，把后围金属挂片落入后沿接口。','扶住后围两端，向上抽离。',
  '翻身时抬起框架，避免拖动短脚。','弧面上端朝上，挂片朝向座内。',[.879,.231,-.30]);
for(const s of sides){
  const arm=part('D','scroll-'+s,'圆卷扶手','23 × 86 cm','frame','armchair',[s*.977,.401,.002],
    [s*1.34,.244,-.36],zero,[s*.24,.09,.02],surfaceModel(()=>{
      const profile=[[.001,-.429],[.071,-.427],[.089,-.409],[.097,-.360],[.099,.275],
        [.105,.354],[.113,.391],[.112,.404],[.103,.418],[.085,.428],[.046,.434],[.001,.436]];
      const roll=new THREE.LatheGeometry(profile.map(([r,z])=>new THREE.Vector2(r,z)),56).rotateX(quarter).translate(0,.153,0);
      const pieces:Piece[]=[{geo:roll,surface:'linen'},
        {geo:new RoundedBoxGeometry(.175,.473,.826,8,.054).translate(-s*.009,-.006,0),surface:'linen'}];
      for(const [r,z] of [[.096,.425],[.087,-.409]]){
        const loop:Vec3[]=Array.from({length:56},(_,i)=>[r*Math.cos(i*Math.PI/28),.153+r*Math.sin(i*Math.PI/28),z]);
        pieces.push(seam(loop,.0023,'linen',true));
      }
      for(const z of [-.244,.235])pieces.push(box(.006,.083,.044,[-s*.092,-.134,z],'metal'));
      return pieces;
    }));
  assemble([arm],s<0?'挂接左卷边扶手':'挂接右卷边扶手','snap','将圆卷端面朝前，沿座框侧边将扶手下移入位。','托住扶手底部向上脱开。',
    '双手托住扶手硬框，避免拉扯布套滚边。','前端饱满外翻，圆形滚边收住端面。',[s*.977,.554,.429]);
}
const bolts=corners.map(([x,z],i)=>part('E','bolt-'+i,'侧框固定螺栓','M8 × 50 mm','hardware','screw',
  [Math.sign(x)*.877,.267,z<0?-.244:.235],[.22+i*.10,.007,1.81],[quarter,0,0],[Math.sign(x)*.12,0,Math.sign(z)*.04],
  (p,id)=>finalizeBuiltPart(id,createHexScrewGroup(.050,p.metal,p.socket,p.edge),false),{
    material:'钢',screwAxis:'x',assembledRot:[0,0,-Math.sign(x)*quarter]}));
assemble(bolts,'交替锁紧侧框','screw','从座框内侧带入螺栓，确认两侧扶手都贴平再收紧。','扶好侧框，逐颗退出螺栓。',
  '避免将布套卷入螺纹。','前后两处连接点隐藏在布套内侧。');

// Each panel has a stitched top, a doubled hem and box pleats whose depth
// increases towards the floor. The corner returns overlap behind the end panels.
function drape(width:number,depth:number,angle:number,front:boolean):Piece[]{
  const centres=front?[-width*.44,-width*.17,width*.17,width*.44]:[-width*.40,width*.40];
  function face(x:number,t:number){
    let ripple=.002*Math.cos(x*29);
    for(const c of centres){
      const dx=x-c;
      ripple+=.010*Math.exp(-((dx-.017)**2)/.00013)+.010*Math.exp(-((dx+.017)**2)/.00013)
        -.008*Math.exp(-dx*dx/.00007);
    }
    return depth+.001+t*(.003+ripple);
  }
  const geometry=new THREE.PlaneGeometry(width,.290,front?240:104,12),v=geometry.getAttribute('position');
  for(let i=0;i<v.count;i++){
    const x=v.getX(i),y=v.getY(i),t=.5-y/.29;
    v.setXYZ(i,x,y+.002*t*Math.cos(x*19),face(x,t));
  }
  geometry.computeVertexNormals();geometry.rotateY(angle);
  const pieces:Piece[]=[{geo:geometry,surface:'linen'}];
  for(const t of [.018,.976]){
    const path:Vec3[]=Array.from({length:85},(_,i)=>{
      const x=width*(i/84-.5),p=new THREE.Vector3(x,.145-t*.29+.002*t*Math.cos(x*19),face(x,t)+.0007);
      return p.applyAxisAngle(new THREE.Vector3(0,1,0),angle).toArray() as Vec3;
    });
    pieces.push(seam(path,.0009,'linen'));
  }
  return pieces;
}
const skirt=part('F','skirt','落地褶裥围裙','215 × 84 × 29 cm','panel','panel-wide',[0,.153,0],
  [0,.149,2.48],zero,[0,.05,.30],surfaceModel(()=>[
    ...drape(2.118,.418,0,true),...drape(2.118,.418,Math.PI,true),
    ...drape(.843,1.054,quarter,false),...drape(.843,1.054,-quarter,false)
  ]));
assemble([skirt],'围好裙边，理顺褶裥','click-latch','沿座框上沿压好围裙，拉平前片并放开转角处压褶。','从后片揭开上沿，整圈取下。',
  '下摆应盖住木脚且轻轻离地。','箱褶从腰线向下逐渐张开。',[.366,.143,.421]);
function cushion(w:number,h:number,d:number):Piece[]{
  const radius=.052,geo=new THREE.BoxGeometry(w,h,d,40,12,36),v=geo.getAttribute('position');
  const hi=new THREE.Vector3(w/2-radius,h/2-radius,d/2-radius),lo=hi.clone().negate();
  for(let i=0;i<v.count;i++){
    const p=new THREE.Vector3().fromBufferAttribute(v,i),core=p.clone().clamp(lo,hi);
    const {x,y,z}=p.sub(core).normalize().multiplyScalar(radius).add(core);
    const crown=.014*(1-(2*x/w)**2)*(1-(2*z/d)**2);
    v.setXYZ(i,x,y+Math.sign(y)*crown,z);
  }
  geo.computeVertexNormals();
  return [{geo,surface:'linen'},...sides.map(s=>welt(w,d,radius,h*s*.33,'linen')),
    box(.265,.003,.006,[0,0,-d/2],'matteWarmGrey'),
    box(.013,.006,.009,[.128,0,-d/2],'metal')];
}
for(const back of [false,true])for(const i of [-1,0,1]){
  const title=(i<0?'左侧':i>0?'右侧':'中央')+(back?'靠垫':'坐垫');
  const item=part(back?'H':'G',(back?'pillow-':'cushion-')+i,back?'滚边靠垫':'双面坐垫',back?'58 × 45 cm':'58 × 61 cm',
    'panel',back?'panel-tall':'panel-wide',[i*.584,back?.659:.362,back?-.225:.110],
    [i*.635,.104,back?1.30:.46],zero,[i*.11,back?.32:.19,back?-.14:.17],
    surfaceModel(()=>cushion(.58,back?.16:.146,back?.427:.61)),{assembledRot:back?[1.40,0,0]:zero});
  assemble([item],'放好'+title,'snap',back?'让靠垫下沿落在座后，与相邻靠垫并排。':'托住坐垫放到承托面，前缘滚边朝外。',
    '从两侧托起整块软垫。','勿抓住滚边提拉。','上下两道滚边包住鼓起的双面垫芯。');
}
const parts=entries.map(e=>e.spec);
const checklist: PrepGuide['checklist']=[...new Set(parts.map(p=>p.partCode!))].map(code=>{
  const family=parts.filter(p=>p.partCode===code), first=family[0];
  return {id:code,code,name:first.name,spec:first.dimensions,qty:family.length,partIds:family.map(p=>p.id),
    iconKind:first.iconKind!,isHardware:first.category==='hardware'};
});
export function buildEktorpSofa(): FurnitureAssembly {
  return {
    meta:{id:'ektorp-sofa',series:'EKTORP',cnName:'爱克托 三人沙发',articleNumber:'093.200.40',category:'sofa',categoryLabel:'三人沙发',
      dimensions:'218 × 88 × 88 cm',subtitle:'米白卷边扶手与落地裙摆',materialSummary:'棉布套、弹性织带、泡棉与木框',difficulty:'适中',estimatedMinutes:40,
      partCount:parts.filter(p=>p.category!=='hardware').length,hardwareCount:parts.filter(p=>p.category==='hardware').length,
      swatchHex:'#EAE5DC',floorRingRadius:1.48,tagline:'卷边扶手托起三个独立坐位，垂落的棉布裙摆用箱褶遮住木脚。',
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
