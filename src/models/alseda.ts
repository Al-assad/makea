import * as THREE from 'three';
import { createStudioMaterialPalette, finalizeBuiltPart, type StudioMaterialPalette } from '../three/materials';
import type { BuildInteractionKind, BuildTask, BuiltPartObject, FurnitureModelDefinition, PartSpec, PrepGuide, StepSpec, Vec3 } from '../types/furniture';

const zero: Vec3 = [0, 0, 0];
const sides = [-1, 1] as const;
type Surface = 'bamboo' | 'pine' | 'oak' | 'metal' | 'rubber';
type Piece = { geo: THREE.BufferGeometry; surface: Surface };
type Maker = (palette: StudioMaterialPalette, id: string) => BuiltPartObject;
const entries: { spec: PartSpec; make: Maker }[] = [];
const steps: StepSpec[] = [];
const buildTasks: BuildTask[] = [];

function surfaceModel(pieces: () => Piece[]): Maker {
  return (palette, id) => {
    const group = new THREE.Group(), meshes: THREE.Mesh[] = [], edges: THREE.LineSegments[] = [];
    for (const {geo, surface} of pieces()) {
      const material = palette[surface].clone();
      if (surface === 'bamboo') { material.color.setHex(0xf2f1eb); material.roughness = .55; }
      const mesh = new THREE.Mesh(geo, material);
      mesh.castShadow = mesh.receiveShadow = true;
      const outline = new THREE.LineSegments(new THREE.EdgesGeometry(geo, 42), palette.edge.clone());
      group.add(mesh, outline); meshes.push(mesh); edges.push(outline);
    }
    return finalizeBuiltPart(id, { group, meshes, edges }, meshes.some(m => (m.material as THREE.Material).name === 'bamboo'));
  };
}
function part(code: string, suffix: string, name: string, dimensions: string, category: PartSpec['category'], iconKind: string,
  assembledPos: Vec3, unpackPos: Vec3, unpackRot: Vec3, explodeOffset: Vec3, make: Maker, extra: Partial<PartSpec> = {}) {
  const id = 'alseda-' + suffix;
  const spec: PartSpec = {id, partCode:code, enName:suffix.replace(/-/g, ' '), name, dimensions, specDetail:dimensions,
    category, material: '香蕉纤维编带', iconKind, stepIndex:steps.length,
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
    stagePose: flat ? {pos:[0,.156,0],rot:[Math.PI,0,0]} : {pos:zero,rot:zero},
    cameraPos: [.79,.62,.80], cameraTarget: [0,.09,0],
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
function tube(a: Vec3,b: Vec3,r: number,surface: Surface='bamboo'): Piece {
  const start=new THREE.Vector3(...a),end=new THREE.Vector3(...b);
  const geo=new THREE.CylinderGeometry(r,r,start.distanceTo(end),32);
  geo.applyQuaternion(new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0,1,0),end.clone().sub(start).normalize()));
  return {geo:geo.translate(...start.lerp(end,.5).toArray()),surface};
}
const tau=2*Math.PI;
function ring(radius:number, cord:number, y:number, surface:Surface): Piece {
  const geo=new THREE.TorusGeometry(radius,cord,10,104).rotateX(Math.PI/2).translate(0,y,0);
  return {geo,surface};
}
const crown=part('A','crown','上层承托圈','Ø 53 cm','frame','rail-hole',[0,.147,0],
  [-.67,.008,-.63],zero,[0,.10,0],surfaceModel(()=>[
    ring(.260,.008,0,'metal'),ring(.154,.005,0,'metal'),ring(.032,.005,0,'metal'),
    ...Array.from({length:8},(_,i)=>{
      const x=Math.cos(i*tau/8),z=Math.sin(i*tau/8);
      return tube([x*.029,0,z*.029],[x*.260,0,z*.260],.004,'metal');
    })
  ]),{material:'钢制内骨架'});
assemble([crown],'倒放承托圈','snap','将承托圈倒放在纸板上，八根辐条朝上。','取走上层承托圈。',
  '扶住外圈，使其平贴纸板。','辐条把中央小环连接到外圈。',[.15,.147,0]);

const ribs=sides.map(s=>part('B','rib-'+s,'半圈弓形支撑','半圆 Ø 53 cm','frame','frame-left',[0,.028,0],
  [s*.36,.006,.04],zero,[s*.14,-.03,0],surfaceModel(()=>{
    const pieces:Piece[]=[];
    const hoop=new THREE.TorusGeometry(.251,.006,10,58,Math.PI).rotateX(Math.PI/2).rotateY(s<0?Math.PI:0);
    pieces.push({geo:hoop,surface:'metal'});
    for(let i=0;i<4;i++){
      const a=(i+.5)*Math.PI/4+(s<0?Math.PI:0),x=Math.cos(a),z=Math.sin(a);
      pieces.push(tube([x*.251,0,z*.251],[x*.272,.060,z*.272],.005,'metal'),
        tube([x*.272,.060,z*.272],[x*.26,.119,z*.26],.005,'metal'));
    }
    return pieces;
  }),{material:'钢制内骨架'}));
assemble(ribs,'合拢支撑弓架','snap','把两个半圈的立筋对准上圈，沿直径合拢底环。','将两片弓架从承托圈分开。',
  '让半圆底环的两处接缝对齐。','八处弓形立筋撑开编织侧壁。',[.25,.088,.08]);
const foot=part('C','foot','底部保护环','Ø 51 cm','rail','washer',[0,.010,0],
  [.02,.012,-.63],zero,[0,-.12,0],surfaceModel(()=>[
    ring(.251,.009,0,'rubber'),ring(.251,.006,.011,'metal'),
    ...sides.flatMap(x=>sides.map(z=>tube([x*.178,.006,z*.178],[x*.178,.020,z*.178],.007,'rubber')))
  ]),{material:'耐磨橡胶、钢'});
assemble([foot],'压合底部保护环','click-latch','沿底环一圈压合护边，使橡胶落地面朝外。','从接缝开始松开保护环。',
  '按圆周分段压合，避免单点拉伸。','保护环盖住钢圈下缘。',[.251,.01,0]);

// Each yarn is a swept tube. Two out-of-phase strands twist round the same
// migrating centreline. Arc length controls the lay, including near the centre.
type CoilPoint = {r:number;y:number;a:number};
function strand(turns:number, sample:(t:number)=>CoilPoint, phase:number, size:number,surface:Surface):Piece{
  const points:THREE.Vector3[]=[];
  const segments=Math.ceil(turns*272);
  let distance=0,last=new THREE.Vector3();
  for(let i=0;i<=segments;i++){
    const {r,y,a}=sample(i/segments),c=Math.cos(a),s=Math.sin(a);
    const center=new THREE.Vector3(c*r,y,s*r);
    if(i)distance+=center.distanceTo(last);
    last=center;
    const twist=distance*225+phase;
    const offset=size*.58*Math.cos(twist);
    points.push(new THREE.Vector3(c*(r+offset),y+size*.58*Math.sin(twist),s*(r+offset)));
  }
  const vertices:number[]=[],uv:number[]=[],indices:number[]=[];
  const up=new THREE.Vector3(0,1,0);
  for(let i=0;i<=segments;i++){
    const tangent=points[Math.min(segments,i+1)].clone().sub(points[Math.max(i-1,0)]).normalize();
    const u=up.clone().cross(tangent).normalize(),v=tangent.clone().cross(u);
    for(let j=0;j<=7;j++){
      const a=tau*j/7,p=points[i].clone().addScaledVector(u,size*Math.cos(a)).addScaledVector(v,size*Math.sin(a));
      vertices.push(p.x,p.y,p.z);uv.push(i/16,j/7);
      if(i&&j){const k=i*8+j;indices.push(k-9,k-8,k,k-9,k,k-1);}
    }
  }
  const geo=new THREE.BufferGeometry();
  geo.setAttribute('position',new THREE.Float32BufferAttribute(vertices,3));
  geo.setAttribute('uv',new THREE.Float32BufferAttribute(uv,2));
  geo.setIndex(indices);geo.computeVertexNormals();
  return {geo,surface};
}
function braid(turns:number,sample:(t:number)=>CoilPoint,size:number):Piece[]{
  return [strand(turns,sample,0,size,'bamboo'),strand(turns,sample,Math.PI,size,'pine')];
}
function radiusAt(y:number){return .269+.026*Math.sin(Math.PI*(y-.014)/.153)**.8;}
for(let level=0;level<3;level++){
  const y=.015+level*.050;
  const band=part(String.fromCharCode(68+level),'side-'+level,['下缘编带','侧腰编带','肩部编带'][level],'Ø 56–60 × 5 cm','panel','rail-pair',
    [0,y,0],[-.66+level*.67,.003,.72],zero,[(level-1)*.10,.11+level*.055,0],surfaceModel(()=>{
      const shell=Array.from({length:11},(_,j)=>new THREE.Vector2(radiusAt(y+j*.005)-.0039,j*.005));
      return [{geo:new THREE.LatheGeometry(shell,100),surface:'oak'},
        ...braid(5,t=>({a:t*tau*5,y:.005+t*.05,r:radiusAt(y+t*.05)}),.0036)];
    }));
  assemble([band],['翻正骨架，套好下缘','绕合腰部编带','接上肩部编带'][level],'snap',
    ['将骨架翻正，让第一圈编带包住底部弓架。','沿下圈收尾处接上腰部编带，使扭纹连续。','将肩部带向上收拢到承托圈外沿。'][level],
    '托住整圈编带，沿骨架提起。','握住整段编带，避免单独拉扯细股。','两股叶纤维交捻成连续凸纹。',[radiusAt(y),y+.022,0]);
}
const top=part('G','coil','螺旋编织坐面','Ø 56 cm','panel','panel-wide',[0,.165,0],
  [.67,.014,-.63],zero,[0,.24,0],surfaceModel(()=>[
    {geo:new THREE.CylinderGeometry(.277,.272,.006,100).translate(0,.001,0),surface:'oak'},
    ...braid(23,t=>({a:t*tau*23,r:.025+.253*t,y:.009-.007*t**4}),.00425)
  ]));
assemble([top],'铺上螺旋坐面','snap','沿肩部外圈对齐坐面，轻压一周使外圈贴合。','从外缘托起坐面。',
  '轻托外缘移动，保持盘绕间距。','螺旋从外缘逐渐收向中央。',[.19,.173,0]);
const knot=part('H','knot','中央收口结','Ø 5 cm','panel','washer',[0,.174,0],
  [.82,.009,.12],zero,[0,.32,.04],surfaceModel(()=>[
    ...braid(2.25,t=>({r:.002+t*.023,y:.001-.001*t,a:t*2.25*tau}),.0035)
  ]));
assemble([knot],'嵌好中心收口','click-latch','让收口尾端顺着主编带的旋向嵌入中央。','托起中央收口结。',
  '用指腹压平收口，避免勾起叶纤维。','短股盘绕填满最内一圈。',[0,.177,0]);
const parts=entries.map(e=>e.spec);
const checklist: PrepGuide['checklist']=[...new Set(parts.map(p=>p.partCode!))].map(code=>{
  const family=parts.filter(p=>p.partCode===code), first=family[0];
  return {id:code,code,name:first.name,spec:first.dimensions,qty:family.length,partIds:family.map(p=>p.id),
    iconKind:first.iconKind!,isHardware:first.category==='hardware'};
});
export const alsedaModel: FurnitureModelDefinition={
  meta:{id:'ikea-40158135',series:'ALSEDA',cnName:'阿西达 凳',articleNumber:'401.581.35',category:'stool',categoryLabel:'编织坐墩',
    dimensions:'60 × 60 × 18 cm',subtitle:'香蕉纤维螺旋编织坐墩',materialSummary:'香蕉纤维、钢骨架与护底环',
    difficulty:'轻松',estimatedMinutes:15,tagline:'从中心的小结向外看，一圈叶纤维盘成坐面，再沿圆肩收进侧腰。',
    swatchHex:'#bd9663',floorRingRadius:.50,defaultCameraPos:[.78,.55,.80],defaultCameraTarget:[0,.085,0],
    heroCameraPos:[.68,.51,.75],heroCameraTarget:[0,.09,0],
    partCount:parts.filter(p=>p.category!=='hardware').length,hardwareCount:parts.filter(p=>p.category==='hardware').length},
  parts,steps,buildTasks,
  prepGuide:{floorSpace:'约 2.3 × 2.1 米，分圈平铺编带',people:'1 人，按结构分层体验编织与支撑关系',checklist,
    tools:[{id:'pad',name:'防刮软垫',iconKind:'panel-wide',required:false,workaround:'可将包装纸箱摊平后垫在零件下方。'}],
    unpackCameraPos:[.05,3.4,1.05],unpackCameraTarget:[0,0,.05],
    unpackCallouts:checklist.map(item=>({id:item.id,text:item.code!,pos:parts.find(p=>p.id===item.partIds[0])!.unpackPos!,partIds:item.partIds}))},
  buildParts(){const palette=createStudioMaterialPalette(); return new Map(entries.map(({spec,make})=>[spec.id,make(palette,spec.id)]));}
};
