import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { createHexScrewGroup, createRoundedRectShape, createStudioMaterialPalette, finalizeBuiltPart, type StudioMaterialPalette } from '../three/materials';
import type { BuildInteractionKind, BuildTask, BuiltPartObject, FurnitureModelDefinition, PartSpec, PrepGuide, StepSpec, Vec3 } from '../types/furniture';

const zero: Vec3 = [0, 0, 0];
const quarter = Math.PI / 2;
const sides = [-1, 1] as const;
type Surface = 'matteCharcoal' | 'blackBrown' | 'rubber' | 'steel';
type Piece = { geo: THREE.BufferGeometry; surface: Surface };
type Maker = (palette: StudioMaterialPalette, id: string) => BuiltPartObject;
const entries: { spec: PartSpec; make: Maker }[] = [];
const steps: StepSpec[] = [];
const buildTasks: BuildTask[] = [];

function box(w: number, h: number, d: number, pos: Vec3 = zero, surface: Surface = 'matteCharcoal'): Piece {
  return { geo: new RoundedBoxGeometry(w, h, d, 2, Math.min(.003, w/4, h/4, d/4)).translate(...pos), surface };
}
function beam(a: Vec3, b: Vec3, width: number, depth: number) {
  const start = new THREE.Vector3(...a), end = new THREE.Vector3(...b);
  const member = box(width, start.distanceTo(end), depth);
  member.geo.applyQuaternion(new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), end.clone().sub(start).normalize()));
  member.geo.translate(...start.lerp(end, .5).toArray());
  return member;
}
function folded(shape: THREE.Shape, thickness: number, bevel: number) {
  return new THREE.ExtrudeGeometry(shape, {depth: thickness - 2 * bevel, bevelEnabled: true, bevelSegments: 2,
    bevelSize: bevel, bevelThickness: bevel, curveSegments: 20}).translate(0, 0, bevel - thickness / 2);
}
function surfaceModel(pieces: () => Piece[]): Maker {
  return (palette, id) => {
    const group = new THREE.Group(), meshes: THREE.Mesh[] = [], edges: THREE.LineSegments[] = [];
    for (const {geo, surface} of pieces()) {
      const material = palette[surface].clone();
      if (surface === 'blackBrown') material.color.setHex(0x363437);
      if (surface === 'matteCharcoal') { material.color.setHex(0x292d31); material.metalness = .4; material.roughness = .45; }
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
  const id = 'fredde-' + suffix;
  const spec: PartSpec = {id, partCode:code, enName:suffix.replace(/-/g, ' '), name, dimensions, specDetail:dimensions,
    category, material: category === 'panel' ? '黑色饰面板' : '黑色粉末涂层钢', iconKind, stepIndex:steps.length,
    assembledPos, assembledRot:zero, unpackPos, unpackRot, explodeOffset, approachOffset:explodeOffset.map(v => v*.45) as Vec3,
    tip:'', disassembleTip:'', ...extra};
  entries.push({spec, make});
  return spec;
}

// With the rear uprights on the packing board, the frame joints are accessible from above.
function step(title: string, description: string, reverse: string, ps: PartSpec[], extras: Partial<StepSpec> = {}) {
  const index = steps.length, flat = index < 4;
  const codes = [...new Set(ps.map(p => p.partCode!))];
  const anchor = (p: PartSpec): Vec3 => p.partCode === 'A' ? [p.assembledPos[0], .73, -.32] : p.assembledPos;
  ps.forEach(p => { p.tip = description; p.disassembleTip = reverse; });
  steps.push({index, title, description, tip:description, disassembleTitle:reverse, disassembleDescription:reverse, disassembleTip:reverse,
    partIds:ps.map(p => p.id), hardwareSummary:codes.map(c => ps.find(p=>p.partCode===c)!.name + ' × ' + ps.filter(p=>p.partCode===c).length).join(' · '),
    stagePose:flat ? {pos:[0,.37,.72], rot:[-quarter,0,0]} : {pos:zero, rot:zero},
    cameraPos:flat ? [2.2,2.8,2.6] : [2.35,1.85,2.85], cameraTarget:flat ? [0,.23,0] : [0,.77,0],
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

const frames = sides.map(s => part('A','portal-'+s,'侧框','146 × 71 cm','frame','panel-tall',[s*.695,0,0],[s*1.64,.023,-1.62],[0,quarter,quarter],[s*.34,.08,0],
  surfaceModel(() => [
    beam([0,.018,-.33],[0,1.438,-.33],.04,.05), beam([0,.022,.33],[0,.739,.205],.04,.045),
    beam([0,.728,-.33],[0,.728,.31],.038,.038), beam([0,.12,-.33],[0,.12,.313],.035,.035),
    beam([0,.754,.205],[0,1.08,-.33],.028,.028),
    ...[-.33,.33].map(z=>box(.044,.021,.054,[0,.0105,z],'rubber')),
    box(.041,.012,.051,[0,1.444,-.33],'rubber')
  ])));
step('铺好两片侧框','将后立柱贴在摊开的纸箱上，两片侧框的搁板连接面朝内。','分开侧框，在涂层之间垫纸。',frames);
task(frames,'snap','摆正两片侧框');

const rails = [-.33,.25].map((z,i)=>part('B','rail-'+i,'桌面横梁','135 × 4 cm','rail','rail',[0,.725,z],[0,.029,-1.82-i*.10],zero,[0,.12,(i?1:-1)*.24],
  surfaceModel(()=>[box(1.334,.04,.032), ...sides.map(s=>box(.008,.056,.05,[s*.671,0,0]))])));
step('连接前后横梁','让横梁端面的连接片贴住侧框内面，两端同时落入定位点。','托住横梁，依次从侧框取出。',rails);
task(rails,'snap','对齐前后横梁');

function bolts(group: string, sites: Vec3[], unpackZ: number) {
  return sites.map((pos,i)=>part('C',group+'-bolt-'+i,'内六角螺栓','M6 × 25 mm','hardware','screw',pos,
    [-.28+i*.083,.007,unpackZ],[0,0,quarter],[Math.sign(pos[0])*.14,0,0],
    (p,id)=>finalizeBuiltPart(id,createHexScrewGroup(.025,p.matteCharcoal,p.socket,p.edge),false),
    {assembledRot:[0,0,Math.sign(pos[0])*quarter], screwAxis:'x', trayGroup:'fredde-bolts'}));
}
const railBolts = bolts('crossbar', sides.flatMap(s=>rails.map(r=>[s*.718,.725,r.assembledPos[2]] as Vec3)),1.85);
step('锁紧横梁两端','先用手带入四颗螺栓，再用内六角扳手交替收紧。','托住横梁，交替松开四颗螺栓。',railBolts,{
  hardwareBadge:{iconKind:'screw',count:4},usesAllenKey:true,loupe:{kind:'cam-bolt',anchorPos:railBolts[0].assembledPos,caption:'螺栓从侧框外侧穿入横梁端面'}});
task(railBolts.slice(0,2),'screw','锁紧左端接头'); task(railBolts.slice(2),'screw','锁紧右端接头');

const braces = sides.map((s,i)=>part('D','brace-'+i,'背部斜撑','145 × 2 cm','rail','rail',[0,.453,-.35-i*.006],
  [0,.011,-1.41+i*.57],[quarter,0,0],[0,.02,-.25-i*.06],surfaceModel(()=>[
    beam([- .69,-s*.275,0],[.69,s*.275,0],.018,.005),
    ...sides.map(end=>({geo:new THREE.CylinderGeometry(.011,.011,.008,16).rotateX(quarter).translate(end*.69,end*s*.275,.001),surface:'steel' as const}))
  ])));
step('交叠背部拉撑','将扁钢两端的定位扣压进后立柱，对角相连形成 X 形。','扶稳框架，先解开外侧斜撑的定位扣。',braces);
task(braces,'click-latch','扣好交叉斜撑');

function deskBoard() {
  // XY is the cutting plane. Negative Y becomes the user-facing edge after rotation.
  const s = new THREE.Shape();
  s.moveTo(-.72,.36); s.lineTo(.72,.36); s.quadraticCurveTo(.74,.36,.74,.34); s.lineTo(.74,-.344);
  s.quadraticCurveTo(.74,-.365,.718,-.365); s.lineTo(.50,-.365);
  s.bezierCurveTo(.37,-.365,.35,-.235,0,-.235); s.bezierCurveTo(-.35,-.235,-.37,-.365,-.50,-.365);
  s.lineTo(-.718,-.365); s.quadraticCurveTo(-.74,-.365,-.74,-.344); s.lineTo(-.74,.34); s.quadraticCurveTo(-.74,.36,-.72,.36);
  for(const side of sides) { const hole = new THREE.Path(); hole.absarc(side*.607,-.249,.0465,0,Math.PI*2,true); s.holes.push(hole); }
  return [{geo:folded(s,.028,.0015).rotateX(-quarter),surface:'blackBrown' as const}];
}
const desktop=part('E','worktop','弧形桌面','148 × 73 cm','panel','panel-wide',[0,.76,0],[0,.014,0],zero,[0,.34,.14],surfaceModel(deskBoard));
step('扶正框架，落下弧形桌面','两人扶住侧框翻正。把凹弧朝向座位，将桌面定位槽压上横梁。','两人抬起桌面，再扶住框架放倒。',[desktop],
  {caution:{icon:'two-people',text:'翻正时一人扶一侧立柱，双手避开横梁接头。'}});
task([desktop],'snap','凹弧朝前，落稳桌面');

const cups=sides.map((s,i)=>part('F','cup-'+i,'嵌入式杯架','Ø 10 × 7 cm','hardware','washer',[s*.607,.774,.249],[.65+i*.14,.071,1.79],zero,[0,.16,.11],
  surfaceModel(()=>[{geo:new THREE.LatheGeometry([[0,-.068],[.035,-.068],[.044,-.004],[.05,-.002],[.05,.003],[.043,.003],[.033,-.064],[0,-.064]].map(([r,y])=>new THREE.Vector2(r,y)),48),surface:'rubber'}]),{material:'黑色模压塑料'}));
step('压入左右杯架','绕着翻边轻压一圈，直到两只杯架都贴平桌面。','从桌面下方托出杯架。',cups,{hardwareBadge:{iconKind:'washer',count:2}});
task(cups,'click-latch','压平杯架翻边');

function shelf(w:number,d:number, brackets:number[], reach:number) {
  return surfaceModel(()=>[box(w,.019,d,zero,'blackBrown'),
    ...brackets.flatMap(x=>[box(.024,.019,d*.91,[x,-.019,0]),box(.023,.055,.014,[x,-.037,-reach]),
      beam([x,-.061,-reach],[x,-.021,d*.25],.012,.014)])]);
}
const cpu=sides.map((s,i)=>part('G','tower-shelf-'+i,'主机托板','28 × 51 cm','panel','panel-wide',
  [s*.55,.148,-.025],[s*.92,.07,.85],zero,[s*.2,-.045,.18],shelf(.281,.515,[s*.126],.233)));
step('放置底部主机托板','将两块窄托板从内侧搭在侧框下横档，压实外侧支座。','清空主机托板，托住内沿并向上提起。',cpu);
task(cpu,'snap','装好下层主机托板');

// A punched sheet in the YZ plane with folded front and rear returns.
function wing() {
  const sheet=createRoundedRectShape(.263,.433,.016);
  for(let row=0;row<12;row++) for(let col=0;col<7;col++){
    const hole=new THREE.Path();
    hole.absarc((col-3)*.032+(row%2)*.008,(row-5.5)*.032,.0075,0,2*Math.PI,true);
    sheet.holes.push(hole);
  }
  const geo=new THREE.ExtrudeGeometry(sheet,{depth:.002,curveSegments:6,bevelEnabled:false}).translate(0,0,-.001).rotateY(quarter);
  return [{geo,surface:'matteCharcoal' as const}, ...sides.map(s=>box(.019,.412,.004,[0,0,s*.13]))];
}
const wings=sides.map((s,i)=>part('H','wing-'+i,'冲孔侧翼','43 × 26 cm','frame','panel-tall',
  [s*.695,1.21,-.218],[s*1.15,.012,.03],[0,0,quarter],[s*.29,.09,.06],surfaceModel(wing)));
step('嵌上冲孔侧翼','将侧翼后折边贴住立柱，向下轻拍，使挂耳完全坐入定位槽。','托住折边，向上提离挂点。',wings,
  {caution:{icon:'protect',text:'用掌根或隔着纸板轻拍折边，避免敲击冲孔板面。'}});
task(wings,'tap-hammer','轻拍折边，使挂耳就位');

const monitor=part('I','monitor-shelf','显示器层板','137 × 29 cm','panel','panel-wide',[0,.953,-.195],
  [0,.07,.74],zero,[0,.22,.19],shelf(1.37,.288,[-.676,.676],.134));
step('架设显示器层板','层板后沿靠近立柱，两端托臂同时滑进中层挂点。','抬起层板前缘，将托臂从挂点滑出。',[monitor]);
task([monitor],'slide-track','沿挂点滑入显示器层板');

const canopy=part('J','canopy','顶部通长搁板','144 × 30 cm','panel','panel-wide',[0,1.45,-.206],
  [0,.07,1.21],zero,[0,.35,-.08],shelf(1.44,.303,[-.693,.693],.124));
const speakers=sides.map((s,i)=>part('K','speaker-'+i,'外挑音箱托板','22 × 25 cm','panel','panel-wide',
  [s*.815,1.177,-.199],[s*1.19,.102,1.21],zero,[s*.22,.14,0],
  surfaceModel(()=>[box(.22,.018,.25,zero,'blackBrown'),box(.217,.018,.028,[-s*.014,-.018,-.07]),
    beam([-s*.117,-.092,-.07],[s*.063,-.027,-.07],.016,.022),box(.014,.103,.04,[-s*.115,-.05,-.07])])));
step('安装顶架和外挑音箱托板','先将通长顶板放在两根立柱上，再将音箱支座挂在侧翼外侧。','先摘下音箱托板，再由两端托起顶板。',[canopy,...speakers]);
task([canopy],'snap','落下通长顶板'); task(speakers,'click-latch','扣入左右音箱托板');
const upperBolts=bolts('upper',sides.flatMap(s=>[[s*.718,1.412,-.33],[s*.709,1.129,-.269]]),1.98);
step('固定顶架与音箱支座','从外侧拧入支座螺栓，扶住托板交替紧固。','取走设备，托住搁板并退出支座螺栓。',upperBolts,{
  usesAllenKey:true,hardwareBadge:{iconKind:'screw',count:4},loupe:{kind:'cam-bolt',anchorPos:upperBolts[0].assembledPos,caption:'扳手完全插入内六角孔后再转动'}});
task(upperBolts,'screw','锁紧两侧支座螺栓');

const parts=entries.map(e=>e.spec);
const checklist: PrepGuide['checklist']=[...new Set(parts.map(p=>p.partCode!))].map(code=>{
  const family=parts.filter(p=>p.partCode===code), first=family[0];
  return {id:code,code,name:first.name,spec:first.dimensions,qty:family.length,partIds:family.map(p=>p.id),
    iconKind:first.iconKind!,isHardware:first.category==='hardware'};
});
export const freddeModel: FurnitureModelDefinition={
  meta:{id:'fredde',series:'FREDDE',cnName:'弗雷德 电竞桌',articleNumber:'504.669.54',category:'desk',categoryLabel:'电竞桌',
    dimensions:'185 × 74 × 146 cm',subtitle:'黑钢龙门架 · 双层设备架',materialSummary:'烤漆钢架、冲孔钢板与黑色饰面板',
    difficulty:'进阶',estimatedMinutes:55,partCount:parts.filter(p=>p.category!=='hardware').length,
    hardwareCount:parts.filter(p=>p.category==='hardware').length,tagline:'凹弧桌面让座位靠近屏幕，冲孔侧翼外挑两只独立音箱托板。',
    swatchHex:'#292d31',floorRingRadius:1.24,defaultCameraPos:[2.55,1.92,3.05],defaultCameraTarget:[0,.75,0],heroCameraPos:[1.95,1.64,2.86],heroCameraTarget:[0,.78,0]},
  parts,steps,buildTasks,
  prepGuide:{floorSpace:'约 4.2 × 4.2 米，预留两侧翻身空间',people:'2 人配合扶正框架',checklist,
    tools:[{id:'key',name:'内六角扳手',iconKind:'allen-key',required:true,workaround:'可换用与螺栓内孔贴合的手动内六角批头。'},
      {id:'pad',name:'防刮软垫',iconKind:'panel-wide',required:false,workaround:'可将包装纸箱摊平后垫在后立柱下。'}],
    unpackCameraPos:[.25,8.1,2.45],unpackCameraTarget:[0,0,.05],
    unpackCallouts:checklist.map(item=>({id:item.id,text:item.code!,pos:parts.find(p=>p.id===item.partIds[0])!.unpackPos!,partIds:item.partIds}))},
  buildParts(){const palette=createStudioMaterialPalette(); return new Map(entries.map(({spec,make})=>[spec.id,make(palette,spec.id)]));}
};
