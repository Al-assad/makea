import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { createDowelGroup, createHexScrewGroup, createStudioMaterialPalette, finalizeBuiltPart, type StudioMaterialPalette, type StudioSurfaceKey } from '../three/materials';
import type { BuildInteractionKind, BuildTask, BuiltPartObject, FurnitureModelDefinition, PartSpec, PrepGuide, StepSpec, Vec3 } from '../types/furniture';

const zero: Vec3 = [0, 0, 0];
const quarter = Math.PI / 2;
const signs = [-1, 1] as const;
type Piece = { geo: THREE.BufferGeometry; surface: StudioSurfaceKey };
type Factory = (p: StudioMaterialPalette, id: string) => BuiltPartObject;
const parts: PartSpec[] = [];
const factories = new Map<string, Factory>();
const steps: StepSpec[] = [];
const buildTasks: BuildTask[] = [];

function box(w: number, h: number, d: number, at: Vec3, surface: StudioSurfaceKey, r = .002): Piece {
  return { geo: new RoundedBoxGeometry(w, h, d, 2, Math.min(r, w / 3, h / 3, d / 3)).translate(...at), surface };
}
function shapePart(make: () => Piece[], wood = false): Factory {
  return (p, id) => {
    const group = new THREE.Group(), meshes: THREE.Mesh[] = [], edges: THREE.LineSegments[] = [];
    for (const { geo, surface } of make()) {
      const mat = p[surface].clone();
      const mesh = new THREE.Mesh(geo, mat);
      mesh.castShadow = surface !== 'glass'; mesh.receiveShadow = true;
      const edge = new THREE.LineSegments(new THREE.EdgesGeometry(geo, 42), p.edge.clone());
      group.add(mesh, edge); meshes.push(mesh); edges.push(edge);
    }
    return finalizeBuiltPart(id, {group, meshes, edges}, wood);
  };
}
function add(code: string, key: string, name: string, dim: string, category: PartSpec['category'], material: string,
  icon: string, pos: Vec3, explode: Vec3, unpack: Vec3, flatRot: Vec3, make: Factory, options: Partial<PartSpec> = {}) {
  const id = prefix + '-' + key;
  const spec: PartSpec = { id, name, enName: key.replace(/-/g, ' '), category, dimensions: dim, specDetail: dim,
    material, iconKind: icon, partCode: code, stepIndex: steps.length, assembledPos: pos, assembledRot: zero,
    unpackPos: unpack, unpackRot: flatRot, explodeOffset: explode, approachOffset: explode.map(n => n * .7) as Vec3,
    tip: '', disassembleTip: '', ...options };
  parts.push(spec); factories.set(id, make); return spec;
}
const ids = (ps: PartSpec[]) => ps.map(p => p.id);
function step(title: string, tip: string, reverse: string, ps: PartSpec[], extra: Partial<StepSpec> = {}) {
  const index = steps.length, codes = [...new Set(ps.map(p => p.partCode!))];
  const families = codes.map(c => ps.filter(p => p.partCode === c));
  const hardware = ps.filter(p => p.category === 'hardware');
  const needs = families.map(f => ({code:f[0].partCode, iconKind:f[0].iconKind!, name:f[0].name, spec:f[0].dimensions,
    qty:String(f.length), highlightPartIds:ids(f)}));
  ps.forEach(p => { p.tip = tip; p.disassembleTip = reverse; });
  steps.push({index, title, description:tip, tip, disassembleTitle:reverse, disassembleDescription:reverse, disassembleTip:reverse,
    partIds:ids(ps), cameraPos:cameraPos, cameraTarget:cameraTarget, stagePose:{pos:zero,rot:zero}, needItems:needs,
    hardwareSummary:needs.map(n => n.name + ' × ' + n.qty).join(' · '),
    callouts:families.map(f => ({id:f[0].id, text:f[0].partCode! + ' × ' + f.length, pos:f[0].assembledPos, partIds:ids(f)})),
    ...(hardware.length ? {hardwareBadge:{iconKind:hardware[0].iconKind!, count:hardware.length}} : {}), ...extra});
}
function task(ps: PartSpec[], interaction: BuildInteractionKind, label: string) {
  const primary = ps[0];
  buildTasks.push({id:primary.id+'-task', label, sublabel:primary.tip, interaction, partIds:ids(ps), primaryPartId:primary.id,
    guideStepIndex:primary.stepIndex, needsAlignment:interaction === 'snap', ...(interaction === 'tap-hammer' ? {tapCount:2} : {})});
}
function checklist(): PrepGuide['checklist'] {
  return [...new Set(parts.map(p=>p.partCode!))].map(code => {
    const ps=parts.filter(p=>p.partCode===code), first=ps[0];
    return {id:code, code, name:first.name, spec:first.dimensions, qty:ps.length, iconKind:first.iconKind!, partIds:ids(ps),
      isHardware:first.category==='hardware'};
  });
}
function buildParts() {
  const palette = createStudioMaterialPalette();
  return new Map(parts.map(p => [p.id, factories.get(p.id)!(palette, p.id)]));
}

const prefix='ingatorp', white='暖白色漆面实木';
const cameraPos: Vec3=[1.65,1.24,1.87], cameraTarget: Vec3=[0,.38,0];
const inverted = {pos:[0,.602,0] as Vec3, rot:[Math.PI,0,0] as Vec3};
function turned(profile: number[][], surface: StudioSurfaceKey): Piece {
  return {geo:new THREE.LatheGeometry(profile.map(([r,y])=>new THREE.Vector2(r,y)),72),surface};
}
// The core is square at its foot so each carved leg seats against a flat face.
const pedestal=add('A','pedestal','车削中央立柱','高 55 cm','frame',white,'leg',[0,.329,0],
  [0,-.16,0],[-.65,.078,-.72],[0,0,quarter],shapePart(()=>[
    box(.137,.137,.137,[0,-.203,0],'matteWhite',.005),
    turned([[.066,-.14],[.082,-.133],[.085,-.125],[.08,-.114],[.07,-.109],[.079,-.10],[.081,-.089],
    [.075,-.082],[.071,-.078],[.086,-.059],[.093,-.031],[.092,-.010],[.083,.017],[.067,.052],
    [.056,.091],[.051,.132],[.053,.154],[.064,.176],[.072,.184],[.073,.192],[.065,.2],
    [.073,.207],[.078,.217],[.078,.225],[.067,.232],[.068,.271],[0,.271]],'matteWhite')],true));
step('倒放中央立柱','在硬纸板上垫布，将立柱宽顶端朝下。四方榫座露在上方。','双手托住车削柱身，单独包好漆面。',[pedestal],{stagePose:inverted,caution:{icon:'protect',text:'用折叠的纸箱护住柱顶，扶住立柱直到四脚连接。'}});
task([pedestal],'snap','倒放中央立柱');
const feet: PartSpec[]=[], dowels:PartSpec[]=[], screws:PartSpec[]=[];
function radial(i:number,r:number,y:number):Vec3 { return [Math.cos(i*quarter)*r,y,-Math.sin(i*quarter)*r]; }
for(let i=0;i<4;i++){
  dowels.push(add('B','dowel-'+i,'定位木销','Ø 8 × 32 mm','hardware','桦木','dowel',radial(i,.073,.136),
    radial(i,.11,0),[-.24+i*.07,.005,1.28],[0,0,quarter],(p,id)=>finalizeBuiltPart(id,createDowelGroup(p.birch,p.edge,.032,.004),true,true),
    {assembledRot:[0,i*quarter,-quarter]}));
}
step('植入四枚定位木销','把木销短端轻敲进方榫座的四个侧面，每枚留出相同长度。','用手轻转木销，再沿孔轴拔出。',dowels,
  {stagePose:inverted,loupe:{kind:'dowel-tap',anchorPos:dowels[0].assembledPos,caption:'外露的半截木销用于定位弧脚'}});
task(dowels,'tap-hammer','轻敲四面定位木销');
function carvedFoot() {
  const s=new THREE.Shape();
  s.moveTo(.067,.167); s.bezierCurveTo(.12,.164,.131,.125,.185,.106);
  s.bezierCurveTo(.246,.085,.324,.09,.369,.053); s.quadraticCurveTo(.392,.035,.385,.006);
  s.lineTo(.339,.006); s.bezierCurveTo(.327,.034,.303,.043,.26,.042);
  s.bezierCurveTo(.17,.037,.15,.062,.067,.067); s.closePath();
  const geo=new THREE.ExtrudeGeometry(s,{depth:.059,bevelSize:.004,bevelThickness:.004,bevelSegments:3,curveSegments:20}).translate(0,0,-.0295);
  return [{geo,surface:'matteWhite' as const},box(.044,.007,.049,[.361,.0035,0],'rubber')];
}
for(let i=0;i<4;i++){
  feet.push(add('C','arched-foot-'+i,'外展弧脚','32 × 16 × 7 cm','leg',white,'leg',zero,radial(i,.24,-.05),
    [-.92+(i%2)*.48,.034,-.39+Math.floor(i/2)*.25],[quarter,0,0],shapePart(carvedFoot,true),{assembledRot:[0,i*quarter,0]}));
}
step('对称套入四只弧脚','弧脚内端套上木销，依次装入相对的两只，推到根部贴齐。','扶稳立柱，沿木销方向拉开相对的两只弧脚。',feet,
  {stagePose:inverted,callouts:[{id:'feet',text:'C × 4',pos:[.23,.08,0],partIds:ids(feet)}]});
task([feet[0],feet[2]],'snap','套入第一对弧脚'); task([feet[1],feet[3]],'snap','套入其余弧脚');
const plate=add('D','cross-plate','十字承重钢板','30 × 30 × 0.4 cm','hardware','镀锌钢','wall-bracket',[0,.064,0],[0,-.13,0],
  [.16,.003,-.74],zero,shapePart(()=>{
    const s=new THREE.Shape(), a=.026,b=.149;
    const points=[[-a,b],[a,b],[a,a],[b,a],[b,-a],[a,-a],[a,-b],[-a,-b],[-a,-a],[-b,-a],[-b,a],[-a,a]];
    points.forEach(([x,z],i)=>i?s.lineTo(x,z):s.moveTo(x,z));s.closePath();
    for(let i=0;i<4;i++){const [x,,z]=radial(i,.118,0), hole=new THREE.Path();hole.absarc(x,-z,.0035,0,Math.PI*2,true);s.holes.push(hole);}
    return [{geo:new THREE.ExtrudeGeometry(s,{depth:.004,bevelEnabled:false}).rotateX(-quarter).translate(0,-.002,0),surface:'steel'}];
  }));
step('盖上十字承重板','将四个通孔分别对正四只脚根的螺纹孔。','取下十字板，保持四脚仍互相靠紧。',[plate],{stagePose:inverted});
task([plate],'snap','对齐承重钢板');
for(let i=0;i<4;i++) screws.push(add('E','foot-bolt-'+i,'柱脚内六角螺栓','M6 × 30 mm','hardware','镀锌钢','screw',radial(i,.118,.060),
  [0,-.18,0],[.17+i*.075,.007,1.28],[quarter,0,0],(p,id)=>finalizeBuiltPart(id,createHexScrewGroup(.03,p.steel,p.socket,p.edge),false),{screwAxis:'y'}));
step('锁紧四脚','每颗螺栓先旋入数圈，再用扳手对角收紧。','扶住脚根，交替退出四颗螺栓。',screws,
  {stagePose:inverted,usesAllenKey:true,loupe:{kind:'cam-bolt',anchorPos:screws[0].assembledPos,caption:'螺栓头贴住十字板底面'}});
task([screws[0],screws[2]],'screw','锁紧一对相对接点');task([screws[1],screws[3]],'screw','锁紧另一对接点');
const carriage=add('F','slide-carriage','双轨承托架','72 × 39 cm','frame','白漆木框与镀锌滑轨','rail',[0,.615,0],[0,.14,0],
  [.65,.024,-.73],zero,shapePart(()=>[
    box(.25,.03,.32,[0,-.002,0],'matteWhite'),
    ...signs.flatMap(s=>[box(.72,.049,.028,[0,.018,s*.18],'matteWhite'),box(.69,.028,.013,[0,.036,s*.16],'steel'),
      box(.034,.059,.35,[s*.285,.022,0],'matteWhite')])],true));
step('翻正桌架并装上双轨托架','两人扶住柱身翻正，让托架中心套口落入柱顶。','两人托起双轨架，再将柱脚倒放。',[carriage],{
  caution:{icon:'two-people',text:'翻正时托住立柱，一人照看外展弧脚。'}});
task([carriage],'snap','放稳双轨承托架');

function halfTop(side:number):Piece[] {
  const s=new THREE.Shape();
  s.absarc(0,0,.545, -quarter,quarter,false); s.closePath();
  const top=new THREE.ExtrudeGeometry(s,{depth:.024,bevelSize:.002,bevelThickness:.002,bevelSegments:3,curveSegments:64})
    .rotateX(-quarter).translate(.003,-.012,0);
  // Curved apron follows the perimeter and travels with its half.
  const apronShape=new THREE.Shape();
  apronShape.absarc(0,0,.504,-quarter,quarter,false);apronShape.absarc(0,0,.491,quarter,-quarter,true);apronShape.closePath();
  const apron=new THREE.ExtrudeGeometry(apronShape,{depth:.059,bevelSize:.001,bevelThickness:.001,bevelSegments:2,curveSegments:48})
    .rotateX(-quarter).translate(.003,-.074,0);
  const result=[{geo:top,surface:'matteWhite' as const},{geo:apron,surface:'matteWhite' as const},
    ...signs.map(z=>box(.46,.065,.019,[.24,-.042,z*.152],'steel'))];
  if(side<0)result.forEach(p=>p.geo.rotateY(Math.PI));
  return result;
}
const tops=signs.map((s,i)=>add('G','top-'+i,'半圆伸缩桌面','55 × 110 cm','panel',white,'panel-wide',[0,.726,0],[s*.36,.18,0],
  [s*.47,.016,.58],[Math.PI,0,0],shapePart(()=>halfTop(s),true),{approachOffset:[s*.39,0,0]}));
const openTops=Object.fromEntries(tops.map((p,i)=>[p.id,{pos:[signs[i]*.23,.726,0] as Vec3,rot:zero}]));
const openParts=()=>Object.fromEntries(parts.map(p=>[p.id,openTops[p.id]??{pos:p.assembledPos,rot:p.assembledRot}]));
step('让两片桌面滑入轨道','两人各托一片，沿横轨推进，先在中间留出一个活叶的宽度。','分别从轨道两端抽出半圆桌面。',tops,{partOverrides:openParts()});
task([tops[0]],'slide-track','推入左半桌面'); task([tops[1]],'slide-track','推入右半桌面');
// Two hinged leaves fold face-to-face in the cradle; each folded panel spans half the table depth.
const leaves=signs.map((s,i)=>add('H','folding-leaf-'+i,'铰接伸缩活叶','46 × 55 cm','panel',white,'panel-wide',[0,.68+i*.022,0],
  [0,.30+i*.10,s*.26],[s*.26,.011,1.65],zero,shapePart(()=>[
    box(.455,.020,.547,zero,'matteWhite'),
    ...signs.map(x=>({geo:new THREE.CylinderGeometry(.003,.003,.048,14).rotateZ(quarter).translate(x*.14,-.006,-.272),surface:'steel' as const}))],true),
  {assembledRot:i?[Math.PI,0,0]:zero,approachOffset:[0,0,.52]}));
step('展开活叶，试合伸缩接缝','将活叶沿托架送入中央，再沿铰接边展开，使两块板面与半圆桌面齐平。','扶住两片活叶，沿铰链折回托架。',leaves,
  {partOverrides:{...openParts(),...Object.fromEntries(leaves.map((p,i)=>[p.id,{pos:[0,.73,signs[i]*.274] as Vec3,rot:[0,i?0:Math.PI,0] as Vec3,approachOffset:[0,0,.49] as Vec3}]))},
   caution:{icon:'align',text:'握住活叶外缘，手指避开合页和桌面接缝。'}});
task(leaves,'slide-track','送入中央伸缩活叶');
const catches=signs.map((s,i)=>add('I','catch-'+i,'桌底锁扣','28 × 12 mm','hardware','镀锌钢','wall-bracket',[0,.707,s*.37],
  [0,-.14,s*.09],[.58+i*.075,.007,1.28],zero,shapePart(()=>[box(.034,.006,.013,zero,'steel'),box(.013,.008,.009,[.011,-.006,0],'matteCharcoal')])));
step('收起活叶并闭合圆桌','沿铰链折叠活叶，放回双轨之间。两侧桌面合拢后，从下方扣紧锁扣。','打开桌底锁扣，沿轨道平稳拉开桌面。',catches);
task(catches,'click-latch','合拢圆桌并扣紧锁扣');
const items=checklist();
export const ingatorpModel: FurnitureModelDefinition={
  meta:{id:prefix,series:'INGATORP',cnName:'英格托 伸缩餐桌',articleNumber:'003.655.23',category:'table',categoryLabel:'餐桌',
    dimensions:'110 × 110 × 74 cm',subtitle:'暖白车削立柱 · 蝶形隐藏活叶',materialSummary:'漆面木材、双钢轨和十字钢板',
    difficulty:'适中',estimatedMinutes:40,partCount:parts.filter(p=>p.category!=='hardware').length,hardwareCount:parts.filter(p=>p.category==='hardware').length,
    tagline:'四只雕弧桌脚托起圆桌，拉开两片桌面，中央活叶便可展开。',swatchHex:'#eeeae2',floorRingRadius:.76,
    defaultCameraPos:cameraPos,defaultCameraTarget:cameraTarget,heroCameraPos:[1.25,1.07,1.60],heroCameraTarget:cameraTarget},
  parts,steps,buildTasks,buildParts,prepGuide:{floorSpace:'约 2.5 × 3.1 米',people:'2 人翻正并托举桌面',checklist:items,
    tools:[{id:'allen',name:'内六角扳手',iconKind:'allen-key',required:true,workaround:'可用与螺栓内孔贴合的手动内六角批头。'},
      {id:'mallet',name:'橡胶锤',iconKind:'mallet',required:false,workaround:'可隔一小块软木，用掌根轻敲木销。'}],
    unpackCameraPos:[.12,6.2,2.5],unpackCameraTarget:[0,0,.44],
    unpackCallouts:items.map(f=>({id:f.id,text:f.code!,pos:parts.find(p=>p.id===f.partIds[0])!.unpackPos!,partIds:f.partIds}))}
};
