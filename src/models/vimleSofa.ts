import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { createHexScrewGroup, createStudioMaterialPalette, finalizeBuiltPart, type StudioMaterialPalette } from '../three/materials';
import type { BuildInteractionKind, BuildTask, BuiltPartObject, FurnitureModelDefinition, PartSpec, PrepGuide, StepSpec, Vec3 } from '../types/furniture';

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
      if (surface === 'linen') { material.color.setHex(0x7a7e82); material.roughness = .97; material.side = THREE.DoubleSide; }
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
  const id = 'vimle-sofa-' + suffix;
  const spec: PartSpec = {id, partCode:code, enName:suffix.replace(/-/g, ' '), name, dimensions, specDetail:dimensions,
    category, material: '织物、泡棉', iconKind, stepIndex:steps.length,
    assembledPos, assembledRot:zero, unpackPos, unpackRot, explodeOffset, approachOffset:explodeOffset.map(v => v*.45) as Vec3,
    tip:'', disassembleTip:'', ...extra};
  entries.push({spec, make});
  return spec;
}


// Each workbench task shares its parts and camera pose with the corresponding manual page.
function assemble(parts: PartSpec[], title: string, action: BuildInteractionKind, instruction: string,
  reverse: string, caution: string, closeup: string, anchor = parts[0].assembledPos) {
  const first = parts[0], ids = parts.map(p => p.id), index = steps.length;
  for (const p of parts) { p.tip = instruction; p.disassembleTip = reverse; }
  steps.push({
    index, title, description: instruction, tip: closeup, disassembleTitle: reverse,
    disassembleDescription: reverse, disassembleTip: reverse, partIds: ids,
    stagePose: {pos:zero,rot:zero},
    cameraPos: [2.32,1.62,3.34], cameraTarget: [0,.42,.20],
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
const mainX=-.355, chaiseX=.705, interior=.704;
const base=part('A','frame','双人座模块','141 × 94 cm','frame','frame-left',[mainX,.191,0],
  [-.80,.20,-1.48],zero,[-.28,-.076,0],surfaceModel(()=>{
    const ps:Piece[]=[];
    for(const s of sides){
      ps.push(box(1.408,.258,.070,[0,0,s*.429]),box(.063,.258,.789,[s*.671,0,0]));
      for(const z of sides)ps.push(box(.061,.062,.061,[s*.642,-.160,z*.395],'rubber'));
    }
    for(let i=0;i<16;i++){
      const x=(i-7.5)*.083,p:Vec3[]=[];
      for(let j=0;j<=40;j++)p.push([x+.014*Math.sin(j*Math.PI/2),.103+.008*Math.sin(Math.PI*j/40),-.40+j*.020]);
      ps.push(seam(p,.0026,'metal'),...sides.map(s=>box(.035,.014,.021,[x,.105,s*.400],'metal')));
    }
    ps.push(box(1.333,.012,.805,[0,.119,0],'matteWarmGrey'));return ps;
  }),{material:'实木框、蛇形弹簧、织物'});
assemble([base],'摆放双人座模块','snap','让短脚贴地，两侧连接孔朝外。','握住框架下沿抬起。',
  '两人从长边两端搬放。','包布座框下藏有独立蛇形弹簧。',[mainX,.31,.390]);

const storage=part('B','chest','贵妃榻储物箱','71 × 163 cm','frame','back-panel',[chaiseX,.183,.350],
  [.91,.184,-1.18],zero,[.32,-.05,.15],surfaceModel(()=>{
    const ps:Piece[]=[box(.647,.023,1.565,[0,-.105,0],'matteWarmGrey'),
      box(.648,.036,.095,[0,.109,-.649],'oak')];
    for(const s of sides){
      ps.push(box(.034,.254,1.629,[s*.337,0,0]),box(.640,.254,.035,[0,0,s*.796]),
        box(.012,.018,1.547,[s*.315,-.088,0],'oak'),box(.606,.021,.016,[0,-.088,s*.771],'oak'),
        ...[-1,1].map(end=>tube([s*.270+end*.043,.138,-.629],[s*.270+end*.054,.138,-.629],.010,'metal')),
        box(.100,.009,.037,[s*.270,.128,-.629],'metal'),
        box(.011,.032,.043,[s*.318,-.023,-.059],'metal'));
      for(const z of sides)ps.push(box(.049,.056,.053,[s*.312,-.155,z*.762],'rubber'));
    }
    return ps;
  }),{material:'带织物外套的箱框、封底板'});
assemble([storage],'将储物箱靠在座框右侧','snap','使储物箱向前伸出，两模块的背沿齐平。','扶稳两端，平移箱体。',
  '移动时托箱底，不要扳长侧壁。','箱体上方敞开，内壁与底板构成储物腔。',[chaiseX,.26,.73]);
const clips=[-.265,.290].map((z,i)=>part('C','link-'+i,'模块联接扣','72 mm','hardware','wall-bracket',[.350,.193,z],
  [-.35+i*.11,.012,2.20],zero,[.13,.075,0],surfaceModel(()=>[
    box(.077,.006,.041,zero,'metal'),...sides.map(s=>box(.007,.038,.040,[s*.035,.022,0],'metal'))
  ]),{material:'镀锌钢'}));
assemble(clips,'扣住模块连接片','click-latch','让接缝两端的扣片跨过相邻框档并压紧。','抬起两枚扣片，释放模块。',
  '连接前让两座框平齐。','扣片横跨两个模块之间的接缝。');
const backs=[mainX,chaiseX].map((x,i)=>part(i?'E':'D','rear-'+i,i?'贵妃榻后围':'双人座后围',i?'71 × 65 cm':'141 × 65 cm','frame','back-panel',
  [x,.472,-.394],[i?.79:-.64,.085,.011],[quarter,0,0],[x*.14,.16,-.25],surfaceModel(()=>[
    {geo:new RoundedBoxGeometry(i?.706:1.405,.655,.152,6,.031),surface:'linen'},
    ...sides.map(s=>box(.046,.141,.014,[s*(i?.292:.638),-.219,.077],'metal'))
  ])));
backs.forEach((p,i)=>assemble([p],i?'安装贵妃榻后围':'安装双人座后围','slide-track','沿座框后部挂点向下推入后围。','握住后围上缘向上提起。',
  '两个挂点同时入槽。','金属挂片贴紧座框内壁。'));
for(const s of sides){
  const arm=part('F','arm-'+s,'方形软包扶手','20 × 93 cm','frame','armchair',[s*1.160,.383,-.001],
    [s*1.67,.244,-.11],zero,[s*.20,.07,0],surfaceModel(()=>[
      {geo:new RoundedBoxGeometry(.200,.486,.934,6,.033),surface:'linen'},
      ...sides.map(z=>box(.007,.090,.051,[-s*.099,-.142,z*.285],'metal'))
    ]));
  assemble([arm],s<0?'安装左扶手':'安装右扶手','snap','将扶手长边对齐正常座深，使其前端与双人座前缘平齐。','托住扶手，从连接面向外移开。',
    '连接孔周围的布套应摊平。','方正扶手留出前方贵妃榻的开敞长边。');
}
const bolts=sides.flatMap(s=>sides.map((z,i)=>part('G','stud-'+s+'-'+i,'扶手螺栓','M8 × 55 mm','hardware','screw',[s*1.049,.242,z*.285],
  [s*.36+i*.10,.008,2.34],[quarter,0,0],[s*.12,0,0],(p,id)=>finalizeBuiltPart(id,createHexScrewGroup(.055,p.metal,p.socket,p.edge),false),
  {assembledRot:[0,0,-s*quarter],screwAxis:'x',material:'钢'})));
assemble(bolts,'锁紧外侧扶手','screw','从座框内侧带入螺栓再对角拧紧。','扶稳扶手，退出螺栓。',
  '锁紧前先确认各处均已入牙。','金属螺栓连接模块与外侧扶手。');

const hinge:Vec3=[chaiseX,.321,-.279],angle=-.60;
const lid=part('H','lid','铰接储物盖','70 × 144 cm','panel','panel-wide',hinge,[.90,.044,1.35],zero,[.08,.22,.12],surfaceModel(()=>[
  box(interior,.028,1.436,[0,0,.718]),...sides.flatMap(s=>[
    tube([s*.27-.042,0,0],[s*.27+.042,0,0],.008,'metal'),box(.083,.005,.064,[s*.27,-.011,.033],'metal'),
    box(.037,.026,1.35,[s*.305,-.025,.715],'oak')
  ]),seam([[-.043,0,1.416],[-.038,-.008,1.438],[0,-.039,1.43],[.038,-.008,1.438],[.043,0,1.416]],.004,'rubber')
]));
assemble([lid],'嵌入储物盖后铰轴','snap','把盖板后缘的两段铰轴压入箱体后部轴座，抬住前缘。','有人托住盖板时，退出后铰轴。',
  '另一人持续托住盖板前缘，直至两侧撑杆就位。','短铰轴位于盖板后缘。',hinge);
const openFrom=steps.length-1;
const openPoses:NonNullable<StepSpec['partOverrides']>={[lid.id]:{pos:hinge,rot:[angle,0,0]}};
// Sockets remain on their respective pivots. Sliding the piston into its
// cylinder changes the eye-to-eye length as the lid rotates around its rear edge.
function strut(side:number,a:number){
  const x=chaiseX+side*.309,from:Vec3=[x,.160,.291];
  const to:Vec3=[x,hinge[1]-.32*Math.sin(a)-.021*Math.cos(a),hinge[2]+.32*Math.cos(a)-.021*Math.sin(a)];
  const rotation:Vec3=[Math.atan2(to[2]-from[2],to[1]-from[1]),0,0];
  return {from,to,rotation};
}
for(const piston of [false,true]){
  const ps=sides.map((s,i)=>{
    const rest=strut(s,0),opened=strut(s,angle);
    const item=part(piston?'J':'I',(piston?'rod-':'barrel-')+s,piston?'阻尼活塞杆':'阻尼缸体',piston?'26 cm':'29 cm','hardware','rail-hole',
      piston?rest.to:rest.from,[-.15+i*.16,.012,piston?2.33:1.67],[quarter,0,0],[s*.12,.065+(piston?.13*Math.cos(rest.rotation[0]):0),.04+(piston?.13*Math.sin(rest.rotation[0]):0)],surfaceModel(()=>[
        tube([0,0,0],[0,piston?-.255:.29,0],piston?.0045:.009,piston?'metal':'rubber'),
        tube([-.014,0,0],[.014,0,0],.010,'metal'),box(.022,.025,.020,[0,piston?-.014:.014,0],'metal')
      ]),{assembledRot:rest.rotation,material:'钢制阻尼组件'});
    openPoses[item.id]={pos:piston?opened.to:opened.from,rot:opened.rotation};return item;
  });
  assemble(ps,piston?'连接盖底活塞杆':'扣住箱侧阻尼缸体','click-latch','两人配合托住打开的盖板，将两端球头套压入支点。','托住盖板，先松开两侧球头座。',
    '双手远离铰链与箱沿之间的夹角。','缸体固定在箱侧，活塞杆随掀盖伸缩。');
}
for(const step of steps.slice(openFrom))step.partOverrides={...openPoses};
const seats=[-.707,-.003].map((x,i)=>part('K','seat-'+i,'标准座垫','70 × 69 cm','panel','panel-wide',[x,.398,.120],
  [-1.05+i*.76,.106,.81],zero,[x*.14,.185,.12],surfaceModel(()=>cushion(.701,.142,.685))));
assemble(seats,'放入双人座垫','snap','并排放好两块方座垫，使前沿齐平。','从前缘托起座垫。',
  '双手握住垫底。','两块方垫共用左侧弹簧模块。');
steps[steps.length-1].partOverrides={...openPoses};
const long=part('L','long-seat','贵妃榻长座垫','70 × 144 cm','panel','panel-wide',[chaiseX,.404,.45],
  [1.74,.102,1.40],zero,[.06,.23,.18],surfaceModel(()=>cushion(.700,.138,1.432)));
assemble([long],'闭合储物盖，放好长座垫','snap','水平放下盖板，再将长座垫沿箱体前后对齐。','取走长垫，握住拉带掀起储物盖。',
  '放下盖板前确认箱沿没有手指或布料。','长垫随整块盖板掀开。');
const pillows=[-.707,-.003,chaiseX].map((x,i)=>part('M','pillow-'+i,'方形靠垫','70 × 41 cm','panel','panel-tall',[x,.622,-.247],
  [-1.44+i*.74,.105,1.39],zero,[x*.15,.24,-.14],surfaceModel(()=>cushion(.700,.149,.406)),{assembledRot:[1.408,0,0]}));
assemble(pillows,'整理三块靠垫','snap','按座位宽度放好靠垫，让背面贴住相应模块的后围。','托住靠垫两侧移开。',
  '请从软垫底部承托，避免牵拉拉链。','三块靠垫横向对齐。');
const parts=entries.map(e=>e.spec);
const checklist: PrepGuide['checklist']=[...new Set(parts.map(p=>p.partCode!))].map(code=>{
  const family=parts.filter(p=>p.partCode===code), first=family[0];
  return {id:code,code,name:first.name,spec:first.dimensions,qty:family.length,partIds:family.map(p=>p.id),
    iconKind:first.iconKind!,isHardware:first.category==='hardware'};
});
export function buildVimleSofa(): FurnitureModelDefinition {
  return {
    meta:{id:'vimle-sofa',series:'VIMLE',cnName:'维姆勒 三人沙发带贵妃榻',articleNumber:'693.990.59',category:'sofa',categoryLabel:'三人沙发',
      dimensions:'252 × 164 × 83 cm',subtitle:'方正模块与掀盖储物贵妃榻',materialSummary:'织物、泡棉、模块木框与阻尼撑杆',difficulty:'进阶',estimatedMinutes:65,
      partCount:parts.filter(p=>p.category!=='hardware').length,hardwareCount:parts.filter(p=>p.category==='hardware').length,
      swatchHex:'#7A7E82',floorRingRadius:1.82,tagline:'长座盖沿后缘抬起，一对撑杆从深灰箱体中伸出。',
      defaultCameraPos:[2.52,1.68,3.60],defaultCameraTarget:[0,.40,.23],heroCameraPos:[2.06,1.53,3.57],heroCameraTarget:[0,.40,.23]},
    parts,steps,buildTasks,
    prepGuide:{floorSpace:'约 5 × 5 米，分开放置框架、扶手、五金与软垫',people:'2 人扶正并搬放框架',checklist,
      tools:[{id:'key',name:'内六角扳手',iconKind:'allen-key',required:true,workaround:'可使用匹配螺栓孔的手动内六角批头。'},
        {id:'pad',name:'防刮软垫',iconKind:'panel-wide',required:false,workaround:'将包装纸箱摊平放在软包与地面之间。'}],
      unpackCameraPos:[.18,7.7,2.1],unpackCameraTarget:[0,0,.33],
      unpackCallouts:checklist.map(item=>({id:item.id,text:item.code!,pos:parts.find(p=>p.id===item.partIds[0])!.unpackPos!,partIds:item.partIds}))},
    buildParts(){const palette=createStudioMaterialPalette();return new Map(entries.map(({spec,make})=>[spec.id,make(palette,spec.id)]));}
  };
}
