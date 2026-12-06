import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { createHexScrewGroup, createRoundedRectShape, createStudioMaterialPalette, finalizeBuiltPart, type StudioMaterialPalette } from '../three/materials';
import type { BuildInteractionKind, BuildTask, BuiltPartObject, FurnitureModelDefinition, PartSpec, PrepGuide, StepSpec, Vec3 } from '../types/furniture';

const zero: Vec3 = [0, 0, 0];
const quarter = Math.PI / 2;
const sides = [-1, 1] as const;
type Surface = 'birchLight' | 'matteWhite' | 'rubber' | 'steel' | 'linen';
type Piece = { geo: THREE.BufferGeometry; surface: Surface };
type Maker = (palette: StudioMaterialPalette, id: string) => BuiltPartObject;
const entries: { spec: PartSpec; make: Maker }[] = [];
const steps: StepSpec[] = [];
const buildTasks: BuildTask[] = [];

function box(w: number, h: number, d: number, pos: Vec3 = zero, surface: Surface = 'matteWhite'): Piece {
  return { geo: new RoundedBoxGeometry(w, h, d, 2, Math.min(.003, w/4, h/4, d/4)).translate(...pos), surface };
}
function surfaceModel(pieces: () => Piece[], piecesAreWood = false): Maker {
  return (palette, id) => {
    const group = new THREE.Group(), meshes: THREE.Mesh[] = [], edges: THREE.LineSegments[] = [];
    for (const {geo, surface} of pieces()) {
      const material = palette[surface].clone();
      if (surface === 'linen') material.color.setHex(0x4b4c4d);
      if (surface === 'matteWhite') material.metalness = .28;
      const mesh = new THREE.Mesh(geo, material);
      mesh.castShadow = mesh.receiveShadow = true;
      const outline = new THREE.LineSegments(new THREE.EdgesGeometry(geo, 42), palette.edge.clone());
      group.add(mesh, outline); meshes.push(mesh); edges.push(outline);
    }
    return finalizeBuiltPart(id, { group, meshes, edges }, piecesAreWood);
  };
}
function part(code: string, suffix: string, name: string, dimensions: string, category: PartSpec['category'], iconKind: string,
  assembledPos: Vec3, unpackPos: Vec3, unpackRot: Vec3, explodeOffset: Vec3, make: Maker, extra: Partial<PartSpec> = {}) {
  const id = 'mittzon-' + suffix;
  const spec: PartSpec = {id, partCode:code, enName:suffix.replace(/-/g, ' '), name, dimensions, specDetail:dimensions,
    category, material: category === 'panel' ? '白桦木饰面' : '粉末涂层钢', iconKind, stepIndex:steps.length,
    assembledPos, assembledRot:zero, unpackPos, unpackRot, explodeOffset, approachOffset:explodeOffset.map(v => v*.45) as Vec3,
    tip:'', disassembleTip:'', ...extra};
  entries.push({spec, make});
  return spec;
}


function step(title: string, description: string, reverse: string, ps: PartSpec[], extras: Partial<StepSpec> = {}) {
  const index = steps.length, flat = index < 8;
  const codes = [...new Set(ps.map(p => p.partCode!))];
  const anchor = (p: PartSpec): Vec3 => p.assembledPos;
  ps.forEach(p => { p.tip = description; p.disassembleTip = reverse; });
  steps.push({index, title, description, tip:description, disassembleTitle:reverse, disassembleDescription:reverse, disassembleTip:reverse,
    partIds:ps.map(p => p.id), hardwareSummary:codes.map(c => ps.find(p=>p.partCode===c)!.name + ' × ' + ps.filter(p=>p.partCode===c).length).join(' · '),
    stagePose:flat ? {pos:[0,.85,0], rot:[Math.PI,0,0]} : {pos:zero, rot:zero},
    cameraPos:flat ? [2.2,2.8,2.6] : [2.35,1.85,2.85], cameraTarget:flat ? [0,.23,0] : [0,.42,0],
    needItems:codes.map(code => { const items = ps.filter(p=>p.partCode===code); return {code, name:items[0].name, iconKind:items[0].iconKind!,
      spec:items[0].dimensions, qty:String(items.length), highlightPartIds:items.map(p=>p.id)}; }),
    callouts:codes.map(code => {const items = ps.filter(p=>p.partCode===code); return {id:code, text:code+' × '+items.length, pos:anchor(items[0]), partIds:items.map(p=>p.id)};}),
    ...extras});
}
function task(ps: PartSpec[], interaction: BuildInteractionKind, label: string) {
  const first = ps[0];
  buildTasks.push({id:first.id+'-task', label, sublabel:first.tip, guideStepIndex:first.stepIndex, partIds:ps.map(p=>p.id),
    primaryPartId:first.id, interaction, needsAlignment:interaction==='snap', ...(interaction==='tap-hammer'?{tapCount:2}:{})});
}

function tube(a: Vec3,b: Vec3,r: number,surface: Surface='matteWhite'): Piece {
  const start=new THREE.Vector3(...a),end=new THREE.Vector3(...b);
  const geo=new THREE.CylinderGeometry(r,r,start.distanceTo(end),32);
  geo.applyQuaternion(new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0,1,0),end.clone().sub(start).normalize()));
  return {geo:geo.translate(...start.lerp(end,.5).toArray()),surface};
}
const top=part('A','worktop','白桦饰面桌板','140 × 48 × 2.5 cm','panel','panel-wide',[0,.8375,.06],[0,.013,.05],zero,[0,.30,.14],
  surfaceModel(()=>[box(1.4,.025,.48,zero,'birchLight')],true));
step('反扣桌面','铺平纸箱，将木纹面朝下，长边朝向自己。','抬起桌板，保护木纹面。',[top],
  {caution:{icon:'protect',text:'确认纸板上没有遗落螺栓，以免压伤木饰面。'}});
task([top],'snap','反扣白桦桌面');
const rail=part('B','spine','背部钢横梁','118 × 5 × 4 cm','rail','rail',[0,.779,-.105],[0,.034,-.43],zero,[0,-.13,-.17],
  surfaceModel(()=>[box(1.17,.05,.04),...sides.map(s=>box(.007,.066,.067,[s*.582,0,0]))]));
step('摆放背横梁','将横梁放在桌面后部，保持两端连接板朝向桌腿。','从两侧框中间托出横梁。',[rail]);
task([rail],'snap','摆正横梁');
const legs=sides.map(s=>part('C','trestle-'+s,'圆管侧架','80 × 51 cm','leg','panel-tall',[s*.60,.417,0],
  [s*1.17,.033,.04],[0,0,s*quarter],[s*.27,-.04,0],surfaceModel(()=>[
    tube([0,-.382,0],[0,.377,-.043],.025),
    tube([0,-.38,-.232],[0,-.38,.232],.019),
    box(.088,.031,.49,[s*.015,.392,-.01]),
    tube([0,.215,-.035],[0,.374,-.19],.013),box(.032,.062,.064,[-s*.020,.362,-.105]),
    ...sides.map(z=>tube([0,-.38,z*.232],[0,-.38,z*.24],.017,'rubber'))
  ])));
step('接合两侧钢架','把侧架上端钢板贴紧桌板，侧耳与横梁端板相对。','扶好立管，将侧架移出横梁端部。',legs);
legs.forEach((leg,i)=>task([leg],'snap',i?'安放右侧架':'安放左侧架'));
function boltSet(cross: boolean) {
  const sites: Vec3[]=sides.flatMap(s=>cross?[.762,.795].map(y=>[s*.619,y,-.105] as Vec3):
    [-.14,.16].map(z=>[s*.637,.417+.392-.031/2-.0018,z] as Vec3));
  const items=sites.map((pos,i)=>part(cross?'D':'E',(cross?'rail':'top')+'-bolt-'+i,'内六角螺栓',cross?'M6 × 42 mm':'M6 × 38 mm','hardware','screw',pos,
    [-.17+i*.072,.007,1.1+(cross?0:.10)],[quarter,0,0],cross?[Math.sign(pos[0])*.14,0,0]:[0,-.15,0],
    (p,id)=>finalizeBuiltPart(id,createHexScrewGroup(cross?.042:.038,p.steel,p.socket,p.edge),false),
    {material:'镀锌钢',assembledRot:cross?[0,0,Math.sign(pos[0])*quarter]:zero,screwAxis:cross?'x':'y'}));
  step(cross?'连接横梁两端':'锁紧桌面固定板',cross?'从侧耳外侧旋入螺栓，左右交替收紧。':'从两侧钢板下方旋入螺栓，贴紧木板后停手。',
    '托住连接件，逐一松开螺栓。',items,{usesAllenKey:true,hardwareBadge:{iconKind:'screw',count:4},loupe:{kind:'cam-bolt',anchorPos:items[0].assembledPos,caption:'扳手短端完全插入内六角孔'}});
  task(items,'screw',cross?'锁紧背横梁':'固定桌板');
}
boltSet(true);
boltSet(false);
const pads=sides.flatMap(s=>sides.map((z,i)=>part('F','glide-'+s+'-'+i,'可调脚垫','Ø 35 mm','hardware','washer',
  [s*.60,.006,z*.21],[s*.20,.006,.92+i*.065],zero,[s*.09,-.10,z*.06],surfaceModel(()=>[
    tube([0,-.006,0],[0,.005,0],.0175,'rubber'),tube([0,.005,0],[0,.03,0],.004,'steel')
  ]),{material:'橡胶、镀锌钢',screwAxis:'y'})));
step('旋入四个调平脚','用手将脚垫旋入两条底管，两端留出相同长度。','握住橡胶脚垫旋出。',pads,{hardwareBadge:{iconKind:'washer',count:4}});
task(pads,'screw','调平四角脚垫');
const tray=part('G','channel','嵌入式理线槽框','140 × 12 cm','rail','rail',[0,.835,-.24],[0,.060,-.68],zero,[0,.13,-.20],
  surfaceModel(()=>[
    ...sides.map(z=>box(1.4,.03,.013,[0,0,z*.0535])),
    ...sides.map(s=>box(.276,.03,.094,[s*.562,0,0])),
    ...sides.map(s=>box(.012,.065,.045,[s*.6,-.027,.045])),
    ...sides.flatMap(s=>[
      box(.051,.006,.019,[s*.38,.004,-.045]),
      ...sides.map(end=>tube([s*.38+end*.015,.011,-.038],[s*.38+end*.024,.011,-.038],.005,'steel'))
    ])
  ]));
step('扣上后置槽框','把窄槽对正桌板后沿，让两端支脚扣到侧架尾端。','按住两个弹片，将槽框移离侧架。',[tray]);
task([tray],'click-latch','扣入理线槽框');
// Extrude a thin, open U section along X. Both ends stay open for cable bundles.
function sling(): Piece[] {
  const s=new THREE.Shape();
  s.moveTo(-.066,.046); s.bezierCurveTo(-.064,-.111,.064,-.111,.066,.046);
  s.lineTo(.062,.046); s.bezierCurveTo(.060,-.105,-.060,-.105,-.062,.046); s.closePath();
  const geo=new THREE.ExtrudeGeometry(s,{depth:.96,bevelEnabled:false,curveSegments:24}).translate(0,0,-.48).rotateY(quarter);
  return [{geo,surface:'linen'},...sides.flatMap(z=>[
    tube([-.48,.046,z*.064],[.48,.046,z*.064],.004,'rubber'),
    ...sides.map(x=>box(.032,.052,.005,[x*.40,.069,z*.064],'linen'))
  ])];
}
const bag=part('H','sling','悬挂式毛毡线袋','96 × 13 × 17 cm','frame','back-panel',[0,.731,-.226],[0,.076,-.97],zero,[0,-.21,-.14],
  surfaceModel(sling),{material:'深灰聚酯毛毡'});
step('挂上毛毡线袋','沿槽口下方展开线袋，将四个吊耳挂牢在槽框两边。','托住袋底，依次摘下吊耳。',[bag]);
task([bag],'click-latch','扣好线袋吊耳');
const lid=part('I','hatch','金属理线翻盖','84 × 8 cm','rail','panel-wide',[0,.846,-.278],[0,.008,.68],zero,[0,.20,-.08],
  surfaceModel(()=>{
    const face=createRoundedRectShape(.842,.082,.006);
    const slot=new THREE.Path(); slot.absellipse(0,-.025,.032,.006,0,Math.PI*2,true,0); face.holes.push(slot);
    const geo=new THREE.ExtrudeGeometry(face,{depth:.003,curveSegments:16,bevelEnabled:false}).rotateX(-quarter).translate(0,0,.039);
    return [{geo,surface:'matteWhite'},...sides.map(s=>tube([s*.38-.021,0,0],[s*.38+.021,0,0],.0038,'steel'))];
  }));
step('扶正办公桌，装入理线翻盖','两人抓住侧架把桌子翻正，再将盖板后沿的转轴压入轴座。','提起盖板前沿，从轴座中松开转轴。',[lid],
  {partOverrides:{[lid.id]:{pos:lid.assembledPos,rot:[-1,0,0]}},caution:{icon:'two-people',text:'两人各扶一边钢架翻正，勿提拉毛毡袋或理线槽。'}});
task([lid],'click-latch','将翻盖转轴扣入轴座');
const brush=part('J','brush','软性过线唇条','84 cm','rail','rail',[0,.844,-.193],[0,.006,.78],zero,[0,.12,.06],
  surfaceModel(()=>[box(.842,.006,.012,zero,'rubber'),box(.842,.012,.003,[0,-.005,.004],'rubber')]),{material:'柔性橡胶'});
step('压入过线唇条，合盖','沿槽框前沿压入软唇条，从指槽放下盖板，让电线从软边穿出。','掀开翻盖，沿一端揭起唇条。',[brush]);
task([brush],'click-latch','压紧过线唇条');
const parts=entries.map(e=>e.spec);
const checklist: PrepGuide['checklist']=[...new Set(parts.map(p=>p.partCode!))].map(code=>{
  const family=parts.filter(p=>p.partCode===code), first=family[0];
  return {id:code,code,name:first.name,spec:first.dimensions,qty:family.length,partIds:family.map(p=>p.id),
    iconKind:first.iconKind!,isHardware:first.category==='hardware'};
});
export const mittzonModel: FurnitureModelDefinition={
  meta:{id:'mittzon',series:'MITTZON',cnName:'米特丛 办公桌',articleNumber:'995.280.45',category:'desk',categoryLabel:'办公桌',
    dimensions:'140 × 60 × 85 cm',subtitle:'白桦饰面与嵌入式理线翻盖',materialSummary:'白桦木饰面、粉末涂层钢、聚酯毛毡',
    difficulty:'进阶',estimatedMinutes:45,tagline:'浅色桌面后沿藏着一排线槽，柔软的毛毡袋托起散落的线缆。',
    swatchHex:'#dfc9a4',floorRingRadius:1.02,defaultCameraPos:[1.66,1.34,1.92],defaultCameraTarget:[0,.43,0],
    heroCameraPos:[1.48,1.32,1.79],heroCameraTarget:[0,.46,0],
    partCount:parts.filter(p=>p.category!=='hardware').length,hardwareCount:parts.filter(p=>p.category==='hardware').length},
  parts,steps,buildTasks,
  prepGuide:{floorSpace:'约 3.4 × 2.8 米，留出翻桌空间',people:'2 人配合翻正桌架',checklist,
    tools:[{id:'key',name:'内六角扳手',iconKind:'allen-key',required:true,workaround:'可换用与螺栓内孔贴合的手动内六角批头。'},
      {id:'pad',name:'防刮软垫',iconKind:'panel-wide',required:false,workaround:'可将包装纸箱摊平后垫在零件下方。'}],
    unpackCameraPos:[.18,4.6,1.45],unpackCameraTarget:[0,0,.05],
    unpackCallouts:checklist.map(item=>({id:item.id,text:item.code!,pos:parts.find(p=>p.id===item.partIds[0])!.unpackPos!,partIds:item.partIds}))},
  buildParts(){const palette=createStudioMaterialPalette(); return new Map(entries.map(({spec,make})=>[spec.id,make(palette,spec.id)]));}
};
