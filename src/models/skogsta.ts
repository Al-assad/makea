import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { createDowelGroup, createHexScrewGroup, createStudioMaterialPalette, finalizeBuiltPart, type StudioMaterialPalette, type StudioSurfaceKey } from '../three/materials';
import type { BuildInteractionKind, BuildTask, BuiltPartObject, FurnitureModelDefinition, PartSpec, PrepGuide, StepSpec, Vec3 } from '../types/furniture';

const zero: Vec3 = [0, 0, 0];
const quarter = Math.PI / 2;
const signs = [-1, 1] as const;
type Piece = { geo: THREE.BufferGeometry; surface: StudioSurfaceKey; tint?: number };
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
    for (const { geo, surface, tint } of make()) {
      const mat = p[surface].clone();
      if (tint !== undefined) mat.color.setHex(tint);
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

const prefix = 'skogsta';
const cameraPos: Vec3 = [2.55, 1.72, 2.75], cameraTarget: Vec3 = [0, .34, 0];
const inverted = { pos: [0, .74, 0] as Vec3, rot: [Math.PI, 0, 0] as Vec3 };
const stained = '深棕染色相思木', topHeight = .72, capHeight = .673;
const honey = [0xb58251, 0xa56e44, 0xbe8b59, 0xab7950, 0x99653e, 0xc29365];
const dark = 0x46362d;
function timber(w:number,h:number,d:number,at:Vec3,tint:number,bevel=.002): Piece {
  return {...box(w,h,d,at,'walnut',bevel),tint};
}
// Each transportable half is an edge-glued slab. End joints are staggered between strips.
function slab(half:number):Piece[] {
  const planks:Piece[] = [];
  const cuts = [-.51,.32,-.08,.65,-.67];
  for(let row=0;row<5;row++){
    const z=(row-2)*.1, joint=cuts[(row+half)%cuts.length];
    for(const [i,[left,right]] of [[-1.175,joint],[joint,1.175]].entries()){
      planks.push(timber(right-left,.04,.1,[(left+right)/2,0,z],honey[(row*2+i+half)%honey.length],.0013));
    }
  }
  return planks;
}
const slabs=signs.map((s,i)=>add('A','slab-'+i,'拼接实木台面','235 × 50 × 4 cm','panel','油饰相思木','panel-wide',
  [0,topHeight,s*.25],[0,.27,s*.23],[0,.02,-1.47+i*.57],[Math.PI,0,0],shapePart(()=>slab(i),true)));
step('并排倒放两块台面','两人托住短边，将台面正面朝下平放在纸箱上，对齐长拼缝。','将两块台面分别抬起，边角用纸板隔开。',slabs,
  {stagePose:inverted,caution:{icon:'two-people',text:'长台面由两人同时起落，手指避开拼缝。'}});
task(slabs,'snap','并排放稳两块台面');
const dowels=signs.flatMap((s,i)=>signs.map((z,j)=>add('B','locator-'+i+j,'实木定位销','Ø 10 × 40 mm','hardware','实木','dowel',
  [s*.79,.699,z*.28],[0,-.11,z*.04],[-.85+(i*2+j)*.08,.006,1.07],[0,0,quarter],
  (p,id)=>finalizeBuiltPart(id,createDowelGroup(p.dowel,p.edge,.04,.005),true,true))));
step('敲入定位木销','将四支木销轻敲到两块台面底侧的定位孔里，保留半截供腿架套合。','握住销身，轻转后沿轴线拔出。',dowels,
  {stagePose:inverted,loupe:{kind:'dowel-tap',anchorPos:dowels[0].assembledPos,caption:'木销外露长度约为半支'}});
task(dowels,'tap-hammer','分两次轻敲定位销');

// Extruding the splayed profile gives each leg a level sole and a level shoulder.
function endBent(): Piece[] {
  // The stretcher passes all the way through a mortise in the lower crosspiece.
  const outer=new THREE.Shape(), mortise=new THREE.Path();
  outer.moveTo(-.35,-.064);outer.lineTo(.35,-.064);outer.lineTo(.35,.064);outer.lineTo(-.35,.064);outer.closePath();
  mortise.moveTo(-.039,-.047);mortise.lineTo(-.039,.047);mortise.lineTo(.039,.047);mortise.lineTo(.039,-.047);mortise.closePath();
  outer.holes.push(mortise);
  const crossbar=new THREE.ExtrudeGeometry(outer,{depth:.09,bevelEnabled:true,bevelSize:.001,bevelThickness:.001,bevelSegments:2})
    .translate(0,.245,-.045).rotateY(quarter);
  const result=[timber(.107,.054,.83,[0,capHeight,0],dark,.004),{geo:crossbar,surface:'blackBrown' as const,tint:dark}];
  for(const s of signs) {
    const outline=new THREE.Shape();
    outline.moveTo(s*.41,0); outline.lineTo(s*.322,0); outline.lineTo(s*.175,.65); outline.lineTo(s*.266,.65); outline.closePath();
    const geo=new THREE.ExtrudeGeometry(outline,{depth:.087,bevelEnabled:true,bevelThickness:.002,bevelSize:.0015,bevelSegments:2})
      .translate(0,.002,-.0435).rotateY(quarter);
    result.push({geo,surface:'blackBrown',tint:dark});
  }
  return result;
}
const frames=signs.map((s,i)=>add('C','trestle-'+i,'八字端架','83 × 70 cm','frame',stained,'panel-tall',[s*.79,0,0],
  [s*.26,-.14,0],[-1.12+i*1.26,.055,-.03],[0,0,-quarter],shapePart(endBent,true)));
step('套上两个八字端架','横帽上的孔位对准木销，下压至横帽贴住两块台面。脚掌向外张开。','两人分别扶住端架，垂直提离木销。',frames,
  {stagePose:inverted,callouts:[{id:'trestles',text:'C × 2',pos:[-.79,.39,.31],partIds:ids(frames)}]});
task([frames[0]],'snap','对准左端架');task([frames[1]],'snap','对准右端架');
const stretcher=add('D','stretcher','贯穿长横梁','168 × 9 × 7 cm','rail',stained,'rail',[0,.245,0],
  [0,-.17,.27],[0,.045,.54],zero,shapePart(()=>[timber(1.682,.092,.076,zero,dark,.004)],true));
step('嵌入贯穿长横梁','横梁沿两端架之间的中心线就位，端头伸出量应左右相同。','扶稳横梁，先从一个端架退开。',[stretcher],{stagePose:inverted});
task([stretcher],'snap','找正横梁中心');
function diagonal(s:number) {
  const v=new THREE.Vector3(s*.535,.387,0), rail=timber(.058,v.length(),.059,zero,dark);
  rail.geo.applyQuaternion(new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0,1,0),v.normalize()));
  return [rail];
}
const struts=signs.map((s,i)=>add('E','diagonal-'+i,'斜向加固撑杆','66 × 6 cm','rail',stained,'rail',[s*.519,.468,0],
  [s*.09,-.09,.19],[.03+i*.84,.031,.80],[quarter,0,0],shapePart(()=>diagonal(s),true)));
step('嵌入斜撑','将两根斜撑分别接在横梁与两侧端架内面的肩位，形成两个支承三角。','托住斜撑中段，分别从端架接点脱开。',struts,{stagePose:inverted});
task(struts,'snap','嵌合两侧斜撑');
function barrel():Piece[] {
  const radius=.008, bore=.0041, half=.039;
  const vertices:number[]=[], indices:number[]=[];
  // Cut the barrel skin back to the cross-drill on both sides of the cylinder.
  for(const side of signs){
    const start=vertices.length/3;
    for(let i=0;i<=96;i++){
      const angle=i*Math.PI/48, x=radius*Math.cos(angle), y=radius*Math.sin(angle);
      const lip=Math.sqrt(Math.max(0,bore*bore-y*y));
      vertices.push(x,y,side*lip,x,y,side*half);
      if(i>0){
        const a=start+2*(i-1);
        if(side>0)indices.push(a,a+2,a+1,a+1,a+2,a+3);
        else indices.push(a,a+1,a+2,a+1,a+3,a+2);
      }
    }
  }
  // The bore wall bridges the two elliptical openings along the bolt axis.
  const offset=vertices.length/3;
  for(let i=0;i<=64;i++){
    const angle=i*Math.PI/32, y=bore*Math.cos(angle), z=bore*Math.sin(angle), x=Math.sqrt(radius*radius-y*y);
    vertices.push(-x,y,z,x,y,z);
    if(i>0){const a=offset+2*(i-1);indices.push(a,a+1,a+2,a+2,a+1,a+3);}
  }
  const skin=new THREE.BufferGeometry();
  skin.setAttribute('position',new THREE.Float32BufferAttribute(vertices,3));skin.setIndex(indices);skin.computeVertexNormals();
  const ends=signs.map(s=>({geo:new THREE.CircleGeometry(radius,48).rotateY(s<0?Math.PI:0).translate(0,0,s*half),surface:'metal' as const}));
  return [{geo:skin,surface:'metal'},...ends,box(.011,.0016,.0006,[0,0,half+.0001],'socket')];
}
const nuts=signs.flatMap((s,i)=>[0,1].map((row)=>add('F','cross-nut-'+i+row,'横孔圆柱螺母','Ø 16 × 78 mm','hardware','镀锌钢','cam-lock',
  [s*(row?.765:.755),row?.663:.245,0],[0,-.03,.13],[.08+(i*2+row)*.075,.009,1.07],zero,shapePart(barrel))));
step('装入圆柱螺母','从接头侧面放入圆柱螺母，用一字槽转动螺母，使横孔朝向长螺栓。','先退出长螺栓，再从侧孔取出圆柱螺母。',nuts,
  {stagePose:inverted,loupe:{kind:'cam-lock',anchorPos:nuts[0].assembledPos,caption:'槽线沿螺栓轴线定向'}});
task(nuts,'snap','对齐四枚横孔螺母');
const bolts=signs.flatMap((s,i)=>[0,1].map((row)=>add('G','through-bolt-'+i+row,'长内六角螺栓','M8 × 90 mm','hardware','发黑钢','screw',
  [s*.845,row?.663:.245,0],[s*.21,0,0],[.53+(i*2+row)*.15,.008,1.07],[0,0,quarter],
  (p,id)=>finalizeBuiltPart(id,createHexScrewGroup(.09,p.matteCharcoal,p.socket,p.edge,.008),false),{screwAxis:'x',assembledRot:[0,0,s*quarter]})));
step('锁紧上下连接点','每颗螺栓先用手旋入圆柱螺母，再交替拧紧横梁和端架。','分两轮交替松开长螺栓，扶稳横梁。',bolts,{stagePose:inverted,usesAllenKey:true,
  loupe:{kind:'cam-bolt',anchorPos:bolts[0].assembledPos,caption:'遇到明显阻力时，先回正圆柱螺母'}});
task(bolts.slice(0,2),'screw','锁住左侧接头');task(bolts.slice(2),'screw','锁住右侧接头');
const clips=signs.flatMap((s,i)=>signs.map((z,j)=>add('H','top-fastener-'+i+j,'台面固定螺栓','M6 × 65 mm','hardware','发黑钢','screw',
  [s*.79,.643,z*.35],[0,-.13,z*.04],[-.89+(i*2+j)*.15,.007,1.29],[quarter,0,0],
  (p,id)=>finalizeBuiltPart(id,createHexScrewGroup(.065,p.matteCharcoal,p.socket,p.edge),false),{screwAxis:'y'})));
step('紧固两块台面','从端架下方拧入台面固定螺栓，两边交替收紧。','两人翻倒餐桌并垫好板面，再退出固定螺栓。',clips,
  {stagePose:inverted,usesAllenKey:true,caution:{icon:'two-people',text:'两人同时托起长边，避免用单只斜腿作翻转支点。'}});
task(clips,'screw','紧固台面与端架');
const covers=bolts.map((b,i)=>add('I','bolt-cover-'+i,'螺栓保护帽','Ø 18 × 5 mm','hardware','深棕弹性塑料','foot',
  [b.assembledPos[0]+Math.sign(b.assembledPos[0])*.003,b.assembledPos[1],0],
  [Math.sign(b.assembledPos[0])*.12,.03,0],[.02+i*.07,.006,1.29],zero,shapePart(()=>[
    {geo:new THREE.LatheGeometry([[.0084,-.003],[.009,-.003],[.009,.0006],[.008,.002],[0,.002],[0,.001],[.008,.0001],[.0084,-.003]].map(([r,y])=>new THREE.Vector2(r,y)),28),surface:'rubber'}]),
  {assembledRot:[0,0,-Math.sign(b.assembledPos[0])*quarter]}));
step('翻正餐桌，压上保护帽','两人扶住端架翻正餐桌，再将保护帽压在外侧外露的长螺栓头上。','沿帽边取下保护帽，再由两人翻倒桌架。',covers,
  {caution:{icon:'two-people',text:'请两人共同抬起长边，避免单脚承受翻转重量。'}});
task(covers,'click-latch','扣住四处外露螺栓头');
const items=checklist();
export const skogstaModel: FurnitureModelDefinition={
  meta:{id:'ikea-40419265',series:'SKOGSTA',cnName:'斯古塔 餐桌',articleNumber:'404.192.65',category:'table',categoryLabel:'餐桌',
    dimensions:'235 × 100 × 74 cm',subtitle:'相思木拼板 · 双八字端架',materialSummary:'油饰相思木、深色实木端架与钢制五金',
    difficulty:'进阶',estimatedMinutes:45,partCount:parts.filter(p=>p.category!=='hardware').length,hardwareCount:parts.filter(p=>p.category==='hardware').length,
    tagline:'宽幅拼板保留相思木的深浅色差，两副八字端架和长横梁承托整张长桌。',swatchHex:'#ae794b',floorRingRadius:1.46,
    defaultCameraPos:cameraPos,defaultCameraTarget:cameraTarget,heroCameraPos:[2.18,1.43,2.48],heroCameraTarget:cameraTarget},
  parts,steps,buildTasks,buildParts,prepGuide:{floorSpace:'约 3 × 3.4 米，长边留出翻桌空间',people:'2 人搬运台面与翻桌',checklist:items,
    tools:[{id:'allen',name:'内六角扳手',iconKind:'allen-key',required:true,workaround:'可使用与螺栓内孔贴合的手动内六角批头。'},
      {id:'mallet',name:'橡胶锤',iconKind:'mallet',required:false,workaround:'隔一块软木，用掌根轻敲定位销。'},
      {id:'flat',name:'一字螺丝刀',iconKind:'screwdriver',required:false,workaround:'可用尺寸相合的硬币转动圆柱螺母端槽。'}],
    unpackCameraPos:[.24,7.4,2.55],unpackCameraTarget:[0,0,-.18],
    unpackCallouts:items.map(f=>({id:f.id,text:f.code!,pos:parts.find(p=>p.id===f.partIds[0])!.unpackPos!,partIds:f.partIds}))}
};
