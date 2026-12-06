import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { createStudioMaterialPalette, finalizeBuiltPart, type StudioMaterialPalette } from '../three/materials';
import type { BuildInteractionKind, BuildTask, BuiltPartObject, FurnitureModelDefinition, PartSpec, PrepGuide, StepSpec, Vec3 } from '../types/furniture';

const zero: Vec3 = [0, 0, 0];
const quarter = Math.PI / 2;
const sides = [-1, 1] as const;
type Surface = 'terracotta' | 'matteCharcoal' | 'rubber';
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
      if (surface === 'terracotta') { material.color.setHex(0xaa7860); material.map = fibreTexture(); material.roughness = .78; }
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
  const id = 'odger-' + suffix;
  const spec: PartSpec = {id, partCode:code, enName:suffix.replace(/-/g, ' '), name, dimensions, specDetail:dimensions,
    category, material: '木纤维复合材料', iconKind, stepIndex:steps.length,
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
let grain:THREE.DataTexture | undefined;
function fibreTexture(){
  if(grain)return grain;
  const n=192,bytes=new Uint8Array(n*n*4);
  let seed=423997;
  const random=()=>{seed=(Math.imul(1664525,seed)+1013904223)>>>0;return seed/4294967296;};
  for(let i=0;i<n*n;i++){
    const shade=Math.round(235+random()*19);
    bytes.set([shade,shade-2,shade-4,255],i*4);
  }
  for(let i=0;i<1800;i++){
    const x=Math.floor(random()*n),y=Math.floor(random()*n),len=1+Math.floor(random()*4);
    const dx=random()-.5,dy=random()-.5,tone=Math.round(139+random()*72);
    for(let j=0;j<len;j++){
      const k=4*(((y+Math.round(dy*j)+n)%n)*n+(x+Math.round(dx*j)+n)%n);
      bytes.set([tone,tone-9,tone-15,255],k);
    }
  }
  grain=new THREE.DataTexture(bytes,n,n);
  grain.wrapS=grain.wrapT=THREE.RepeatWrapping;grain.repeat.set(3,4);
  grain.colorSpace=THREE.SRGBColorSpace;grain.generateMipmaps=true;
  grain.minFilter=THREE.LinearMipmapLinearFilter;grain.magFilter=THREE.LinearFilter;grain.needsUpdate=true;
  return grain;
}
function leg(a:Vec3,b:Vec3){
  const start=new THREE.Vector3(...a),end=new THREE.Vector3(...b);
  const geo=new THREE.CylinderGeometry(.018,.011,start.distanceTo(end),20).scale(1,1,.88);
  geo.applyQuaternion(new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0,1,0),end.clone().sub(start).normalize()));
  return {geo:geo.translate(...start.lerp(end,.5).toArray()),surface:'terracotta' as const};
}
for(const s of sides){
  const rail=part('A','trestle-'+s,'一体成型侧腿架','约 44 × 43 cm','leg','frame-left',[s*.162,.212,0],
    [s*.64,s<0?.060:.023,-.19],[0,0,quarter],[s*.21,.02,0],surfaceModel(()=>[
      leg([s*.044,-.205,.202],[0,.192,.115]),leg([s*.048,-.205,-.209],[0,.187,-.129]),
      box(.037,.039,.295,[0,.192,-.005]),tube([0,.202,-.146],[0,.202,.136],.017)
    ]));
  assemble([rail],s<0?'侧放左腿架':'对齐右腿架','snap','让两条椅腿的连接脊朝向座面，两端宽脚距朝地面。','提开这一侧腿架。',
    '握住连接脊移动，避免磕碰脚端。','两支外撇的锥形椅腿在座下连为一体。',[s*.162,.404,.09]);
}
const crossbars=[-.106,.111].map((z,i)=>part('B','bridge-'+i,'底架横桥','34 cm','rail','rail-pair',[0,.407,z],
  [0,.022,-.76+i*.07],zero,[0,-.08,(i?1:-1)*.13],surfaceModel(()=>[
    box(.319,.028,.034),...sides.map(s=>box(.032,.032,.049,[s*.150,0,0]))
  ])));
assemble(crossbars,'接合两道横桥','snap','将横桥的宽端嵌入侧腿架内面，压至两侧齐平。','托住两道横桥，将腿架分开。',
  '横桥贴平后再压另一端。','两道横桥围出座壳底下的承托面。');
for(const s of sides){
  const pads=[-.209,.202].map((z,i)=>part('C','glide-'+s+'-'+i,'防滑脚垫','Ø 23 mm','hardware','foot',
    [s*(i?.206:.210),.004,z],[s*.10+i*.043,.008,.18],zero,[s*.055,-.048,Math.sign(z)*.05],surfaceModel(()=>[
      tube([0,-.004,0],[0,.003,0],.0115,'rubber'),tube([0,.003,0],[0,.014,0],.006,'rubber')
    ]),{material:'热塑性橡胶'}));
  assemble(pads,s<0?'装左侧脚垫':'装右侧脚垫','click-latch','把窄柄插入脚端定位孔，再沿边缘压紧。','从脚端拔下脚垫。',
    '轻压边缘，确认垫片未翻卷。','脚垫底面平行于地面。');
}
const bucket=part('D','bucket','木塑一体曲壳','45 × 51 × 38 cm','panel','panel-tall',[0,.432,0],
  [0,.034,.53],zero,[0,.22,-.075],surfaceModel(()=>{
    // The spine turns from the waterfall lip up the back; its normal rotates
    // from upward-facing to forward-facing without a join at the seat crease.
    const spine=new THREE.CatmullRomCurve3([[.016,.249],[.028,.202],[.015,.084],[.006,-.074],
      [.029,-.155],[.110,-.186],[.254,-.207],[.374,-.255]].map(([y,z])=>new THREE.Vector3(0,y,z)));
    const skin=shell(62,44,.009,'terracotta',(u,v)=>{
      const h=2*u-1,edge=h*h,point=spine.getPoint(v);
      const width=.223-.030*Math.exp(-v*18)-.024*Math.exp(-(1-v)*14);
      const shoulder=Math.exp(-((v-.56)**2)/.045);
      return new THREE.Vector3(h*width,point.y+edge*(.011+.059*shoulder)-.026*edge**3*v**7,
        point.z+edge*.064*v-.023*edge**3*(1-v)**8);
    });
    return [skin,...sides.flatMap(s=>[
      box(.064,.026,.205,[s*.146,-.006,.004]),
      // An interrupted retaining lip lets the wedge enter and rotate underneath.
      ...sides.map(end=>({geo:new THREE.TorusGeometry(.030,.0036,8,32,Math.PI*.69)
        .rotateZ(end<0?Math.PI:0).rotateX(quarter).translate(s*.144,-.030,.005),surface:'matteCharcoal' as const})),
      ...sides.map(end=>box(.009,.015,.013,[s*.144+end*.030,-.025,.005],'matteCharcoal'))
    ])];
  }));
assemble([bucket],'扶正底架，落下曲壳','snap','扶正底架，把一体座壳下方的定位块放进横桥之间。','抓住座面两侧向上提离底架。',
  '一手扶住底架，另一手按住座面中心。','曲壳从座前沿连续弯入椅背。',[.14,.427,.025]);
for(const s of sides){
  const lock=part('E','wedge-'+s,'手旋楔形锁扣','约 8 cm','hardware','cam-lock',[s*.144,.394,.005],
    [s*.12,.017,-.47],[0,s*quarter,0],[s*.07,-.11,.02],surfaceModel(()=>{
      const sector=new THREE.Shape();
      sector.absarc(0,0,.033,-.6,1.5,false);sector.absarc(0,0,.013,1.5,-.6,true);sector.closePath();
      const ramp=new THREE.ExtrudeGeometry(sector,{depth:.008,bevelEnabled:false}).rotateX(-quarter);
      const points=ramp.getAttribute('position');
      for(let i=0;i<points.count;i++) if(points.getY(i)>.004){
        points.setY(i,.007+.004*(Math.atan2(-points.getZ(i),points.getX(i))+.6));
      }
      ramp.computeVertexNormals();
      return [{geo:ramp,surface:'matteCharcoal'},tube([0,-.006,0],[0,.032,0],.012,'matteCharcoal'),
        box(.073,.012,.023,[s*.020,-.010,0],'matteCharcoal'),
        ...[-1,0,1].map(n=>box(.002,.0015,.015,[s*(.036+n*.006),-.0162,0],'rubber'))];
    }),{material:'增强塑料',buildRotateAxis:'y'} );
  assemble([lock],s<0?'旋合左楔扣':'旋合右楔扣','click-latch','从底部握住短柄，沿槽旋到底，使斜楔压紧座壳。','反向转动短柄，从楔槽中退出。',
    '用手旋紧即可，确认短柄落入终点凹位。','楔面随短柄转动逐渐抬升，扣住座底。');
}
const parts=entries.map(e=>e.spec);
const checklist: PrepGuide['checklist']=[...new Set(parts.map(p=>p.partCode!))].map(code=>{
  const family=parts.filter(p=>p.partCode===code), first=family[0];
  return {id:code,code,name:first.name,spec:first.dimensions,qty:family.length,partIds:family.map(p=>p.id),
    iconKind:first.iconKind!,isHardware:first.category==='hardware'};
});
export const odgerModel: FurnitureModelDefinition={
  meta:{id:'ikea-40359997',series:'ODGER',cnName:'奥德格 椅子',articleNumber:'403.599.97',category:'chair',categoryLabel:'餐椅',
    dimensions:'45 × 51 × 81 cm',subtitle:'木纤维复合曲壳与手旋楔扣',materialSummary:'木纤维复合材料、增强塑料与橡胶',
    difficulty:'适中',estimatedMinutes:14,tagline:'含木纤维的曲壳从座面延伸至肩部，座底两枚手旋楔扣连接四腿。',
    swatchHex:'#aa7860',floorRingRadius:.58,defaultCameraPos:[1.12,.92,1.25],defaultCameraTarget:[0,.40,0],
    heroCameraPos:[.96,.85,1.20],heroCameraTarget:[0,.41,0],
    partCount:parts.filter(p=>p.category!=='hardware').length,hardwareCount:parts.filter(p=>p.category==='hardware').length},
  parts,steps,buildTasks,
  prepGuide:{floorSpace:'约 2.7 × 2.4 米，分开摆放椅架与板件',people:'1 人，免工具扣合底架',checklist,
    tools:[{id:'pad',name:'防刮软垫',iconKind:'panel-wide',required:false,workaround:'可将包装纸箱摊平后垫在零件下方。'}],
    unpackCameraPos:[.08,3.9,1.21],unpackCameraTarget:[0,0,.05],
    unpackCallouts:checklist.map(item=>({id:item.id,text:item.code!,pos:parts.find(p=>p.id===item.partIds[0])!.unpackPos!,partIds:item.partIds}))},
  buildParts(){const palette=createStudioMaterialPalette(); return new Map(entries.map(({spec,make})=>[spec.id,make(palette,spec.id)]));}
};
