import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { createHexScrewGroup, createStudioMaterialPalette, finalizeBuiltPart, type StudioMaterialPalette, type StudioSurfaceKey } from '../three/materials';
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
      if (surface === 'matteCharcoal') { mat.color.setHex(0x332e2c); mat.metalness = .52; mat.roughness = .38; }
      if (surface === 'glass') { const polishedEdge = geo.userData.polishedEdge; mat.color.setHex(polishedEdge ? 0x6aa995 : 0xd8f2ec); mat.opacity = polishedEdge ? .82 : .22; mat.roughness = .13; mat.map = null; }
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
  ps.filter(p => p.stepIndex === index).forEach(p => { p.tip = tip; p.disassembleTip = reverse; });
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

const prefix='vittsjo-nesting', steel='黑棕色粉末涂层钢';
const cameraPos:Vec3=[1.35,.94,1.48], cameraTarget:Vec3=[0,.24,.075];
const inverted={pos:[0,.494,0] as Vec3,rot:[Math.PI,0,0] as Vec3};
const largeX=.442, largeZ=.241;
function endFrame(depth:number,height:number): Piece[] {
  const members=[box(.016,.018,depth,[0,height-.009,0],'matteCharcoal'),
    box(.016,.014,depth-.024,[0,.033,0],'matteCharcoal')];
  for(const side of signs){
    const z=side*(depth-.016)/2;
    members.push(box(.016,height-.023,.016,[0,(height-.023)/2+.007,z],'matteCharcoal'),
      box(.018,.002,.018,[0,.009,z],'rubber'));
  }
  return members;
}
const sides=signs.map((s,i)=>add('A','end-frame-'+i,'大桌钢制端架','49 × 50 cm','frame',steel,'panel-tall',[s*largeX,0,0],
  [s*.16,0,0],[-1.07+i*.58,.009,-.65],[0,0,-quarter],shapePart(()=>endFrame(.498,.491))));
step('倒放两片端架','将两片焊接端架的长顶边朝下放在软垫上，让连接孔相对。','将端架分开，用纸隔开涂层。',sides,{stagePose:inverted,
  callouts:[{id:'end',text:'A × 2',pos:[-largeX,.47,0],partIds:ids(sides)}],caution:{icon:'protect',text:'先铺开外箱，避免方管烤漆直接接触地板。'}});
task(sides,'snap','倒放钢制端架');
const rails=signs.map((s,i)=>add('B','rim-rail-'+i,'长边连接横杆','87 × 2 cm','rail',steel,'rail',[0,.482,s*largeZ],
  [0,.09,s*.19],[.50,.01,-.89+i*.07],zero,shapePart(()=>[
    box(.868,.018,.016,zero,'matteCharcoal'),
    ...signs.map(end=>box(.025,.013,.012,[end*.434,0,0],'steel'))])));
step('接合两根长横杆','先连接靠身前的一根，再扶住端架对准另一根的接舌。','托稳两端，沿长边抽离横杆。',rails,{stagePose:inverted});
for(const [i,r] of rails.entries()) task([r],'snap',i?'接合前横杆':'接合后横杆');
const bolts=signs.flatMap((s,i)=>signs.map((z,j)=>add('C','corner-bolt-'+i+j,'黑色内六角螺栓','M5 × 22 mm','hardware',steel,'screw',
  [s*.451,.482,z*largeZ],[s*.13,0,z*.03],[-.91+(i*2+j)*.066,.006,.94],[0,0,quarter],
  (p,id)=>finalizeBuiltPart(id,createHexScrewGroup(.022,p.matteCharcoal,p.socket,p.edge,.0048),false),
  {assembledRot:[0,0,s*quarter],screwAxis:'x'})));
step('锁住四个顶角','先把四颗螺栓旋入两圈，确认框架方正后再交替锁紧。','一手扶住端架，分两轮松开角部螺栓。',bolts,{stagePose:inverted,usesAllenKey:true,
  loupe:{kind:'cam-bolt',anchorPos:bolts[0].assembledPos,caption:'让螺纹先在接舌中自然咬合'}});
task(bolts.slice(0,2),'screw','锁紧左侧两角');task(bolts.slice(2),'screw','锁紧右侧两角');
function levelFoot():Piece[]{
  return [{geo:new THREE.CylinderGeometry(.004,.004,.017,16).translate(0,.011,0),surface:'steel'},
    {geo:new THREE.CylinderGeometry(.010,.011,.006,24),surface:'rubber'},
    ...[0,.003,.006].map(h=>({geo:new THREE.TorusGeometry(.004,.0006,5,16).rotateX(quarter).translate(0,.011+h,0),surface:'steel' as const}))];
}
const feet=signs.flatMap((s,i)=>signs.map((z,j)=>add('D','level-foot-'+i+j,'可调螺纹脚垫','Ø 22 × 22 mm','hardware','钢螺杆与橡胶底垫','foot',
  [s*largeX,.003,z*largeZ],[s*.04,-.13,z*.04],[-.52+(i*2+j)*.065,.004,.94],zero,shapePart(levelFoot),{screwAxis:'y'})));
step('旋入四只调平脚垫','让橡胶面朝外，把四只脚垫旋到基本相同的高度。','用手转动脚垫，将螺纹杆从方管内旋出。',feet,{stagePose:inverted});
task(feet.slice(0,2),'screw','旋入左侧脚垫'); task(feet.slice(2),'screw','旋入右侧脚垫');
const pads=signs.flatMap((s,i)=>signs.map((z,j)=>add('E','cushion-'+i+j,'透明硅胶托垫','Ø 12 × 5 mm','hardware','透明硅胶','shelf-pin',
  [s*.405,.492,z*largeZ],[s*.03,.12,z*.04],[.04+(i*2+j)*.055,.004,.94],zero,shapePart(()=>[
    {geo:new THREE.CylinderGeometry(.006,.005,.003,24),surface:'glass'},
    {geo:new THREE.CylinderGeometry(.0022,.0027,.004,16).translate(0,-.003,0),surface:'rubber'}]))));
step('翻正大桌，扣入硅胶垫','翻正钢框，沿长横杆的定位孔压入硅胶细柄，四个托面应平齐。','先取走玻璃，再从垫片边缘提起硅胶托垫。',pads,{
  loupe:{kind:'shelf-pin',anchorPos:pads[0].assembledPos,caption:'托垫边缘完全贴住横杆后才放玻璃'},
  caution:{icon:'align',text:'轻压四角检查脚垫，框架应无晃动。'}});
task(pads,'click-latch','扣入四个硅胶托垫');
// The glass edge has its own polished green facet and the broad faces remain transparent.
const glass=add('F','glass-top','钢化玻璃桌面','89.8 × 49.8 × 0.6 cm','panel','青绿色磨边钢化玻璃','panel-wide',[0,.497,0],[0,.26,0],
  [-.55,.004,.10],zero,shapePart(()=>{
    const faces=box(.898,.006,.498,zero,'glass',.0012);
    const edges: Piece[]=[];
    for(const s of signs){
      edges.push(box(.894,.002,.0007,[0,-.0002,s*.2489],'glass',.0002),
        box(.0007,.002,.494,[s*.4489,-.0002,0],'glass',.0002));
    }
    edges.forEach(piece => { piece.geo.userData.polishedEdge = true; });
    return [faces,...edges];
  }));
step('平放玻璃面板','双手托住玻璃长边，将板面水平落在四点支承上，检查四边居中。','双手同时托起玻璃，边缘垫好软布再放下。',[glass],{
  caution:{icon:'protect',text:'玻璃角避开地面和管口，落放时不要敲击。'}});
task([glass],'snap','将玻璃平放在四片托垫上');

// The smaller table is built beside the large one in the guide. For the nesting
// gesture all its physical parts share one translation so their joints stay seated.
const sx=.045, sz=.035, dx=.318, dz=.193, small:PartSpec[]=[];
const runIn:Vec3=[0,0,.58];
const smallFrames=signs.map((s,i)=>add('G','small-end-'+i,'小桌钢制端架','41 × 40 cm','frame',steel,'panel-tall',
  [sx+s*dx,0,sz],[s*.23,-.03,0],[.10+i*.48,.009,-.44],[0,0,-quarter],shapePart(()=>[
    ...endFrame(.402,.405),...signs.flatMap(z=>levelFoot().map(piece=>({...piece,geo:piece.geo.translate(0,.003,z*dz)})))]),{approachOffset:runIn}));
const smallRails=signs.map((s,i)=>add('H','small-rail-'+i,'小桌连接杆','62 × 2 cm','rail',steel,'rail',[sx,.396,sz+s*dz],
  [0,.08,s*.14],[.42,.01,.71+i*.07],zero,shapePart(()=>[box(.62,.018,.016,zero,'matteCharcoal')]),{approachOffset:runIn}));
small.push(...smallFrames,...smallRails);
const away=(ps:PartSpec[])=>Object.fromEntries(ps.map(p=>[p.id,{pos:[p.assembledPos[0],p.assembledPos[1],p.assembledPos[2]+runIn[2]] as Vec3,rot:p.assembledRot,approachOffset:[0,.10,0] as Vec3}]));
step('在大桌前组好小桌钢框','将小桌两根横杆套入端架，底边调平脚向下。','分开小桌横杆和端架。',small,{partOverrides:away(small),cameraTarget:[sx,.22,sz+.58],cameraPos:[1.3,.9,2.1],callouts:[{id:'small-ends',text:'G × 2',pos:[sx-dx,.39,sz+.58],partIds:ids(smallFrames)},{id:'small-rails',text:'H × 2',pos:[sx,.396,sz+dz+.58],partIds:ids(smallRails)}]});
const smallTop=add('I','wood-top','小桌木饰面板','65 × 40 cm','panel','黑棕色木纹饰面板','panel-wide',[sx,.412,sz],[0,.22,.17],
  [.52,.01,.10],zero,shapePart(()=>[box(.655,.014,.408,zero,'blackBrown',.002)],true),{approachOffset:runIn});
const smallBolts=signs.flatMap((s,i)=>signs.map((z,j)=>add('J','small-bolt-'+i+j,'小桌内六角螺栓','M5 × 18 mm','hardware',steel,'screw',
  [sx+s*.328,.396,sz+z*dz],[s*.13,0,0],[.37+(i*2+j)*.068,.006,.94],[0,0,quarter],
  (p,id)=>finalizeBuiltPart(id,createHexScrewGroup(.018,p.matteCharcoal,p.socket,p.edge,.0045),false),
  {assembledRot:[0,0,s*quarter],screwAxis:'x',approachOffset:runIn})));
small.push(smallTop,...smallBolts);
step('就位木饰面板并紧固角件','将木板四角卡座对正管框，压平桌面，拧紧端架两侧螺栓。','旋出角部螺栓，再将木板从钢框上提起。',[smallTop,...smallBolts],{
  partOverrides:away(small),usesAllenKey:true,cameraTarget:[sx,.26,sz+.58],cameraPos:[1.3,.92,2.1],
  callouts:[{id:'small-top',text:'I',pos:[sx,.412,sz+.58],partIds:[smallTop.id]},{id:'small-bolts',text:'J × 4',pos:[sx-dx,.396,sz+dz+.58],partIds:ids(smallBolts)}]});
step('将小桌平推入大桌','双手扶住小桌框架，保持桌面水平，从大桌正面推入。需要第二个置物面时，再将小桌拉出。','从前方将小桌整体拉出，留足拆装空间。',small,{
  hardwareBadge:undefined,partOverrides:Object.fromEntries(parts.map(p=>[p.id,{pos:p.assembledPos,rot:p.assembledRot}])),
  caution:{icon:'align',text:'先清空两张桌面，移动时扶住钢框。'}});
task(small,'slide-track','将组好的小桌推入玻璃桌下');
buildTasks[buildTasks.length-1].guideStepIndex=steps.length-1;
const items=checklist();
export const vittsjoNestingModel: FurnitureModelDefinition={
  meta:{id:prefix,series:'VITTSJÖ',cnName:'维特索 嵌套桌',articleNumber:'106.043.49',category:'table',categoryLabel:'嵌套茶几',
    dimensions:'90 × 50 × 50 cm',subtitle:'青边玻璃与黑棕木纹 · 双层嵌套',materialSummary:'烤漆方管钢、钢化玻璃和木饰面板',
    difficulty:'轻松',estimatedMinutes:25,partCount:parts.filter(p=>p.category!=='hardware').length,hardwareCount:parts.filter(p=>p.category==='hardware').length,
    tagline:'透过青绿色玻璃看见下方木纹，小桌拉出来便多出一层置物面。',swatchHex:'#37312e',floorRingRadius:.72,
    defaultCameraPos:cameraPos,defaultCameraTarget:cameraTarget,heroCameraPos:[1.08,.87,1.27],heroCameraTarget:cameraTarget},
  parts,steps,buildTasks,buildParts,prepGuide:{floorSpace:'约 2.4 × 2.2 米，留出正面推拉空间',people:'1 人组框，建议 2 人托放玻璃',checklist:items,
    tools:[{id:'key',name:'内六角扳手',iconKind:'allen-key',required:true,workaround:'可用同规格手动内六角批头。'},
      {id:'pad',name:'防刮软垫',iconKind:'panel-wide',required:false,workaround:'可将包装里的护角和纸箱垫在玻璃下方。'}],
    unpackCameraPos:[.15,4.8,1.95],unpackCameraTarget:[0,0,.05],
    unpackCallouts:items.map(f=>({id:f.id,text:f.code!,pos:parts.find(p=>p.id===f.partIds[0])!.unpackPos!,partIds:f.partIds}))}
};
