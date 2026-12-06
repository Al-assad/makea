import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { createHexScrewGroup, createStudioMaterialPalette, finalizeBuiltPart, type StudioMaterialPalette } from '../three/materials';
import { createPanelGeometry, rectangularOutline, type PanelBore } from './panelGeometry';
import type { BuildInteractionKind, BuildTask, BuiltPartObject, FurnitureModelDefinition, PartSpec, PrepGuide, StepSpec, Vec3 } from '../types/furniture';

const zero: Vec3 = [0, 0, 0];
const quarter = Math.PI / 2;
const sides = [-1, 1] as const;
type Surface = 'birch' | 'birchLight' | 'steel' | 'rubber';
type Piece = { geo: THREE.BufferGeometry; surface: Surface };
type Maker = (palette: StudioMaterialPalette, id: string) => BuiltPartObject;
const entries: { spec: PartSpec; make: Maker }[] = [];
const steps: StepSpec[] = [];
const buildTasks: BuildTask[] = [];

function box(w: number, h: number, d: number, pos: Vec3 = zero, surface: Surface = 'birch'): Piece {
  return { geo: new RoundedBoxGeometry(w, h, d, 2, Math.min(.003, w/4, h/4, d/4)).translate(...pos), surface };
}
function surfaceModel(pieces: () => Piece[]): Maker {
  return (palette, id) => {
    const group = new THREE.Group(), meshes: THREE.Mesh[] = [], edges: THREE.LineSegments[] = [];
    for (const {geo, surface} of pieces()) {
      const material = palette[surface].clone();
      if (surface === 'birch') material.color.setHex(0xdcbe94);
      const mesh = new THREE.Mesh(geo, material);
      mesh.castShadow = mesh.receiveShadow = true;
      const outline = new THREE.LineSegments(new THREE.EdgesGeometry(geo, 42), palette.edge.clone());
      group.add(mesh, outline); meshes.push(mesh); edges.push(outline);
    }
    return finalizeBuiltPart(id, { group, meshes, edges }, meshes.some(m=>(m.material as THREE.Material).name.startsWith('birch')));
  };
}
function part(code: string, suffix: string, name: string, dimensions: string, category: PartSpec['category'], iconKind: string,
  assembledPos: Vec3, unpackPos: Vec3, unpackRot: Vec3, explodeOffset: Vec3, make: Maker, extra: Partial<PartSpec> = {}) {
  const id = 'ronninge-' + suffix;
  const spec: PartSpec = {id, partCode:code, enName:suffix.replace(/-/g, ' '), name, dimensions, specDetail:dimensions,
    category, material: '实心桦木', iconKind, stepIndex:steps.length,
    assembledPos, assembledRot:zero, unpackPos, unpackRot, explodeOffset, approachOffset:explodeOffset.map(v => v*.45) as Vec3,
    tip:'', disassembleTip:'', ...extra};
  entries.push({spec, make});
  return spec;
}


// Each workbench task shares its parts and camera pose with the corresponding manual page.
function assemble(parts: PartSpec[], title: string, action: BuildInteractionKind, instruction: string,
  reverse: string, caution: string, closeup: string, anchor = parts[0].assembledPos) {
  const first = parts[0], ids = parts.map(p => p.id), index = steps.length;
  const flat = index < 5;
  for (const p of parts) { p.tip = instruction; p.disassembleTip = reverse; }
  steps.push({
    index, title, description: instruction, tip: closeup, disassembleTitle: reverse,
    disassembleDescription: reverse, disassembleTip: reverse, partIds: ids,
    stagePose: flat ? {pos:[-.394,.232,0],rot:[0,0,-quarter]} : {pos:zero,rot:zero},
    cameraPos: flat ? [.95,1.07,1.12] : [1.00,.91,1.17], cameraTarget: flat ? [0,.17,0] : [0,.40,0],
    hardwareSummary: first.name + ' × ' + parts.length,
    hardwareBadge: {iconKind:first.iconKind!,count:parts.length,label:first.name},
    usesAllenKey: action === 'screw',
    needItems: [{code:first.partCode!,name:first.name,spec:first.dimensions,qty:String(parts.length),
      iconKind:first.iconKind!,highlightPartIds:ids}],
    callouts: [{id:first.id,text:first.partCode!+' × '+parts.length,pos:anchor,partIds:ids}],
    caution: {icon:'align',text:caution},
    loupe: {kind:action==='screw'?'cam-bolt':action==='tap-hammer'?'dowel-tap':'shelf-pin',anchorPos:anchor,caption:closeup}
  });
  buildTasks.push({id:first.id+'-task',label:title,sublabel:instruction,guideStepIndex:index,
    partIds:ids,primaryPartId:first.id,interaction:action,needsAlignment:action==='snap', ...(action==='tap-hammer'?{tapCount:2}:{})});
}
function tube(a: Vec3,b: Vec3,r: number,surface: Surface='birch'): Piece {
  const start=new THREE.Vector3(...a),end=new THREE.Vector3(...b);
  const geo=new THREE.CylinderGeometry(r,r,start.distanceTo(end),32);
  geo.applyQuaternion(new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0,1,0),end.clone().sub(start).normalize()));
  return {geo:geo.translate(...start.lerp(end,.5).toArray()),surface};
}

// Close both faces and the rim of a curved panel. The normal follows the
// local derivatives, so the shell retains its thickness through tight bends.
function shell(rows:number, cols:number, thickness:number, surface:Surface,
  sample:(u:number,v:number)=>THREE.Vector3):Piece {
  const vertices:number[]=[],uv:number[]=[],indices:number[]=[];
  const stride=cols+1,layer=stride*(rows+1);
  for(const side of [1,-1]) for(let j=0;j<=rows;j++) for(let i=0;i<=cols;i++){
    const u=i/cols,v=j/rows;
    const tangent=sample(Math.min(1,u+.001),v).sub(sample(Math.max(0,u-.001),v));
    const second=sample(u,Math.min(1,v+.001)).sub(sample(u,Math.max(0,v-.001)));
    const p=sample(u,v).addScaledVector(tangent.cross(second).normalize(),side*thickness/2);
    vertices.push(p.x,p.y,p.z);uv.push(u,v);
    const k=j*stride+i+(side<0?layer:0);
    if(i&&j){
      const a=k-stride-1,b=k-stride,c=k,d=k-1;
      if(side>0)indices.push(a,b,c,a,c,d);else indices.push(a,c,b,a,d,c);
    }
  }
  function rim(a:number,b:number){indices.push(a,b+layer,b,a,a+layer,b+layer);}
  for(let i=0;i<cols;i++){rim(i,i+1);rim(rows*stride+i+1,rows*stride+i);}
  for(let j=0;j<rows;j++){rim((j+1)*stride,j*stride);rim(j*stride+cols,(j+1)*stride+cols);}
  const geo=new THREE.BufferGeometry();
  geo.setAttribute('position',new THREE.Float32BufferAttribute(vertices,3));
  geo.setAttribute('uv',new THREE.Float32BufferAttribute(uv,2));
  geo.setIndex(indices);geo.computeVertexNormals();return {geo,surface};
}
function turned(start:Vec3,end:Vec3,profile:[number,number][],surface:Surface='birch'):Piece {
  const a=new THREE.Vector3(...start),b=new THREE.Vector3(...end),length=a.distanceTo(b);
  const geo=new THREE.LatheGeometry(profile.map(([t,r])=>new THREE.Vector2(r,t*length)),32);
  geo.applyQuaternion(new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0,1,0),b.clone().sub(a).normalize()));
  return {geo:geo.translate(...a.toArray()),surface};
}
const taper:[number,number][]=[[0,0],[0,.011],[.009,.013],[.36,.015],[.97,.019],[1,.018],[1,0]];
function sideApron(side:-1|1):Piece {
  const holes:PanelBore[]=[];
  for(const z of [-.133,.131]){
    holes.push({mouth:[side*.016,-.013,z],axis:'x',side,profile:[[0,.0068],[.002,.0034],[.032,.0034]]},
      {mouth:[-side*.016,-.013,z],axis:'x',side:side===1?-1:1,profile:[[0,.0034]]},
      {mouth:[-side*.016,.010,z],axis:'x',side:side===1?-1:1,profile:[[0,.0041],[.016,.0041]]});
  }
  return {geo:createPanelGeometry(rectangularOutline(.032,.310),.060,holes).translate(0,.010,-.002),surface:'birch'};
}
for(const s of sides){
  const side=part('A','side-'+s,'圆腿实木侧架','约 76 × 48 cm','frame','frame-left',[s*.174,.405,0],
    [s*.84,.058,-.05],[0,0,quarter],[s*.17,.04,0],surfaceModel(()=>[
      turned([s*.036,-.398,.211],[0,.043,.135],taper),
      turned([s*.039,-.398,-.236],[0,.032,-.139],taper),
      turned([0,.012,-.141],[s*.023,.351,-.153],[[0,.019],[.36,.017],[.99,.014],[1,.013],[1,0]]),
      sideApron(s),...sides.map(end=>box(.023,.008,.024,[s*(end<0?.039:.036),-.401,end<0?-.236:.211],'rubber'))
    ]));
  assemble([side],s<0?'侧放左侧木架':'摆好右侧木架','snap','将带高立柱的一端朝后，两侧座档的连接面相对。','握住座档，移开侧架。',
    '在木架接触地面处铺开纸板。','圆腿从脚端向座档逐渐变粗。',[s*.174,.415,.08]);
}
const dowels=sides.flatMap(s=>[-.135,.129].map((z,i)=>part('B','dowel-'+s+'-'+i,'定位木榫','Ø 8 × 30 mm','hardware','dowel',
  [s*.158,.425,z],[-.18+(s+1)*.095+i*.055,.005,.70],zero,[s*.085,.03,0],surfaceModel(()=>[
    turned([-.015,0,0],[.015,0,0],[[0,0],[0,.003],[.07,.004],[.93,.004],[1,.003],[1,0]],'birchLight')
  ]))));
assemble(dowels,'压入横档定位榫','tap-hammer','将木榫放进侧架内孔，用掌根或垫木轻拍至半截外露。','沿木榫轴线轻摇拔出。',
  '避免直接敲击桦木表面。','外露的半截木榫用于定位横档。');
const rails=[-.135,.129].map((z,i)=>part('C','rail-'+i,'座框横档','32 × 5 cm','rail','rail-pair',
  [0,.410,z],[0,.026,-.78+i*.075],zero,[0,.04,(i?1:-1)*.15],surfaceModel(()=>[
    box(.318,.051,.031),...sides.map(s=>box(.035,.015,.042,[s*.109,.016,.019]))
  ])));
assemble(rails,'接合前后座档','snap','把两根横档的端孔套到木榫上，交替推紧两边。','支撑两片侧架，取出横档。',
  '横档肩面应和左右座档贴合。','四条座档形成方形承托框。');
function bolts(code:string,key:string,positions:Vec3[],axis:'x'|'y'|'z',title:string,row:number){
  const ps=positions.map((p,i)=>part(code,key+'-'+i,'家具内六角螺栓',axis==='x'?'M6 × 45 mm':'M5 × 20 mm','hardware','screw',p,
    [-.19+i*.073,.008,.79+row*.067],[quarter,0,0],
    axis==='x'?[Math.sign(p[0])*.11,0,0]:axis==='z'?[0,.04,-.11]:[0,-.10,0],
    (palette,id)=>finalizeBuiltPart(id,createHexScrewGroup(axis==='x'?.045:.020,palette.steel,palette.socket,palette.edge),false),
    {material:'镀锌钢',assembledRot:axis==='x'?[0,0,Math.sign(p[0])*quarter]:axis==='z'?[quarter,0,0]:zero,screwAxis:axis}));
  assemble(ps,title,'screw','将螺栓旋入预置螺孔，由两端交替拧紧。','托住木件，交替松开螺栓。',
    '先用手指带入螺纹，避免错牙。','螺栓头沉入木件预留的座孔。');
}
bolts('D','frame-screw',sides.flatMap(s=>[-.135,.129].map(z=>[s*.191,.402,z] as Vec3)),'x','锁紧桦木框架',0);
const seat=part('E','seat','曲压桦木座板','43 × 43 cm','panel','panel-wide',[0,.446,.027],
  [0,.014,.25],zero,[0,.19,.09],surfaceModel(()=>[
    shell(30,36,.013,'birchLight',(u,v)=>{
      const x=2*u-1,z=1-2*v;
      return new THREE.Vector3(x*(.211-.026*z**8),.009*x*x+.008*z*z-.004*z**7,z*(.215-.022*x**8));
    }),...sides.flatMap(s=>[-.144,.126].map(z=>box(.034,.010,.034,[s*.109,-.009,z])))
  ]),{material:'桦木饰面成型胶合板'});
assemble([seat],'扶正椅架，放入座板','snap','抓住两侧座档翻正，将座板的四个连接点对准横档耳片。','托住座板两侧向上提起。',
  '翻正时保持四脚同时落地。','座板中心微凹，前缘缓缓向下收。');
bolts('F','seat-screw',sides.flatMap(s=>[-.117,.153].map(z=>[s*.109,.420,z] as Vec3)),'y','固定座板',1);

// A band bent around a vertical former. Following an elliptical arc keeps the
// centre broad and flat while the outer wings return to the two rear posts.
function backPoint(u:number,v:number){
  const a=(u-.5)*2*1.29,t=2*v-1,edge=Math.abs(2*u-1);
  return new THREE.Vector3(.223*Math.sin(a)/Math.sin(1.29),
    t*(.064-.012*edge**7)+.008*(1-edge*edge)-.011*edge*edge,
    .123*(1-Math.cos(a))/(1-Math.cos(1.29))-.009*t);
}
const back=part('G','wrap','U 形弯曲胶合板靠背','45 × 14 cm','panel','panel-tall',[0,.717,-.226],
  [0,.145,-.29],[quarter,0,0],[0,.14,-.16],surfaceModel(()=>{
    const parts:Piece[]=[shell(14,72,.011,'birch',backPoint)];
    // End grain of the alternating veneers at the two exposed ends.
    for(const u of [0,1])for(const layer of [-.003,0,.003]){
      const normal=backPoint(u===0?.001:1,0.5).sub(backPoint(u===0?0:.999,0.5)).cross(new THREE.Vector3(0,1,0)).normalize();
      const line=[0,.5,1].map(v=>backPoint(u,v).addScaledVector(normal,layer));
      parts.push({geo:new THREE.TubeGeometry(new THREE.CatmullRomCurve3(line),12,.00065,6,false),surface:'birchLight'});
    }
    return parts;
  }),{material:'层压弯曲桦木胶合板'});
assemble([back],'套上环抱弯木靠背','snap','将两个前弯的翼端对准后立柱，让弧面朝向座板。','托住整个弯板，向后提离立柱。',
  '双手托住两端，避免拉开胶合板弧度。','连续弯木包过立柱，端面露出胶合层纹。',[.197,.718,-.148]);
bolts('H','back-screw',sides.map(s=>[s*.196,.723,-.168]),'z','固定弯木靠背',2);
const parts=entries.map(e=>e.spec);
const checklist: PrepGuide['checklist']=[...new Set(parts.map(p=>p.partCode!))].map(code=>{
  const family=parts.filter(p=>p.partCode===code), first=family[0];
  return {id:code,code,name:first.name,spec:first.dimensions,qty:family.length,partIds:family.map(p=>p.id),
    iconKind:first.iconKind!,isHardware:first.category==='hardware'};
});
export const ronningeModel: FurnitureModelDefinition={
  meta:{id:'ikea-90430864',series:'RÖNNINGE',cnName:'瑞宁 椅子',articleNumber:'904.308.64',category:'chair',categoryLabel:'餐椅',
    dimensions:'46 × 49 × 79 cm',subtitle:'实心桦木圆腿与环抱弯背',materialSummary:'实心桦木、层压胶合板与钢连接件',
    difficulty:'适中',estimatedMinutes:23,tagline:'桦木圆腿托住微凹座板，宽弯背从后立柱两侧向前环绕。',
    swatchHex:'#dcbe94',floorRingRadius:.58,defaultCameraPos:[1.12,.92,1.25],defaultCameraTarget:[0,.40,0],
    heroCameraPos:[.96,.85,1.20],heroCameraTarget:[0,.41,0],
    partCount:parts.filter(p=>p.category!=='hardware').length,hardwareCount:parts.filter(p=>p.category==='hardware').length},
  parts,steps,buildTasks,
  prepGuide:{floorSpace:'约 2.7 × 2.4 米，分开摆放椅架与板件',people:'1 人，扶正木架后固定座背',checklist,
    tools:[{id:'key',name:'内六角扳手',iconKind:'allen-key',required:true,workaround:'可使用相同尺寸的手动六角批头。'},
      {id:'pad',name:'防刮软垫',iconKind:'panel-wide',required:false,workaround:'可将包装纸箱摊平后垫在零件下方。'}],
    unpackCameraPos:[.08,3.9,1.21],unpackCameraTarget:[0,0,.05],
    unpackCallouts:checklist.map(item=>({id:item.id,text:item.code!,pos:parts.find(p=>p.id===item.partIds[0])!.unpackPos!,partIds:item.partIds}))},
  buildParts(){const palette=createStudioMaterialPalette(); return new Map(entries.map(({spec,make})=>[spec.id,make(palette,spec.id)]));}
};
