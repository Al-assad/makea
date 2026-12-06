import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { createDowelGroup, createHexScrewGroup, createStudioMaterialPalette, finalizeBuiltPart, type StudioMaterialPalette } from '../three/materials';
import { createPanelGeometry, rectangularOutline, type PanelBore } from './panelGeometry';
import type { BuildInteractionKind, BuildTask, BuiltPartObject, FurnitureModelDefinition, PartSpec, PrepGuide, StepSpec, Vec3 } from '../types/furniture';

const zero: Vec3 = [0, 0, 0];
const quarter = Math.PI / 2;
const sides = [-1, 1] as const;
type Surface = 'oak' | 'walnut' | 'steel' | 'socket';
type Piece = { geo: THREE.BufferGeometry; surface: Surface };
type Maker = (palette: StudioMaterialPalette, id: string) => BuiltPartObject;
const entries: { spec: PartSpec; make: Maker }[] = [];
const steps: StepSpec[] = [];
const buildTasks: BuildTask[] = [];

function box(w: number, h: number, d: number, pos: Vec3 = zero, surface: Surface = 'oak'): Piece {
  return { geo: new RoundedBoxGeometry(w, h, d, 2, Math.min(.003, w/4, h/4, d/4)).translate(...pos), surface };
}
function surfaceModel(pieces: () => Piece[], piecesAreWood = true): Maker {
  return (palette, id) => {
    const group = new THREE.Group(), meshes: THREE.Mesh[] = [], edges: THREE.LineSegments[] = [];
    for (const {geo, surface} of pieces()) {
      const material = palette[surface].clone();
      if (surface === 'oak') material.color.setHex(0xbb895c);
      if (surface === 'walnut') material.color.setHex(0xa97850);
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
  const id = 'hol-' + suffix;
  const spec: PartSpec = {id, partCode:code, enName:suffix.replace(/-/g, ' '), name, dimensions, specDetail:dimensions,
    category, material: category === 'hardware' ? '镀锌钢' : '油饰相思木', iconKind, stepIndex:steps.length,
    assembledPos, assembledRot:zero, unpackPos, unpackRot, explodeOffset, approachOffset:explodeOffset.map(v => v*.45) as Vec3,
    tip:'', disassembleTip:'', ...extra};
  entries.push({spec, make});
  return spec;
}


function step(title: string, description: string, reverse: string, ps: PartSpec[], extras: Partial<StepSpec> = {}) {
  const index = steps.length, flat = index < 9;
  const codes = [...new Set(ps.map(p => p.partCode!))];
  const anchor = (p: PartSpec): Vec3 => p.assembledPos;
  ps.forEach(p => { p.tip = description; p.disassembleTip = reverse; });
  steps.push({index, title, description, tip:description, disassembleTitle:reverse, disassembleDescription:reverse, disassembleTip:reverse,
    partIds:ps.map(p => p.id), hardwareSummary:codes.map(c => ps.find(p=>p.partCode===c)!.name + ' × ' + ps.filter(p=>p.partCode===c).length).join(' · '),
    stagePose:flat ? {pos:[0,.25,.245], rot:[-quarter,0,0]} : {pos:zero, rot:zero},
    cameraPos:flat ? [1.0,1.15,1.02] : [.98,.85,1.02], cameraTarget:flat ? [0,.23,0] : [0,.24,0],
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

// Both faces of the lattice stay inside the rails. The crossing strips occupy
// adjacent layers so the square apertures remain open through the panel.
function lattice(width: number, height: number, rim: number, lid = false, frame?: 'end' | 'side') {
  const clearW = width - 2 * rim, clearH = height - 2 * rim;
  const pieces: Piece[] = [];
  for (const s of sides) {
    const center = s*(width-rim)/2;
    const bores: PanelBore[] = [];
    for (const y of [-.184,.184]) {
      if (frame === 'end') {
        const x = s*(.237-Math.abs(center));
        bores.push({mouth:[x,y,.011],axis:'z',side:1,profile:[[0,.0068],[.002,.0035],[.022,.0035]]},
          {mouth:[x,y,-.011],axis:'z',side:-1,profile:[[0,.0035]]},
          {mouth:[x,y+.014,-.011],axis:'z',side:-1,profile:[[0,.0043],[.016,.0043]]});
      } else if (frame === 'side') {
        bores.push({mouth:[s*(.207-Math.abs(center)),y,.011],axis:'z',side:1,profile:[[0,.0052],[.016,.0052]]},
          {mouth:[s*rim/2,y,-.002],axis:'x',side:s,profile:[[0,.0035],[.023,.0035]]},
          {mouth:[s*rim/2,y+.014,-.002],axis:'x',side:s,profile:[[0,.0043],[.016,.0043]]});
      }
    }
    const stile: Piece = frame ? {geo:createPanelGeometry(rectangularOutline(rim,.022),height,bores).translate(center,0,0),surface:'oak'}
      : box(rim,height,.022,[center,0,0]);
    pieces.push(stile,
      box(clearW,rim,.022,[0,s*(height-rim)/2,0],'walnut'));
  }
  for (let i = 1; i <= 12; i++) {
    const tone = i % 4 === 0 ? 'walnut' : 'oak';
    pieces.push(box(.015,clearH,.006,[(i/13-.5)*clearW,0,.003],tone),
      box(clearW,.015,.006,[0,(i/13-.5)*clearH,-.003],tone));
  }
  if (lid) for (const s of sides) pieces.push(box(.018,.428,.013,[s*.216,0,-.0175],'walnut'));
  return pieces;
}
function endFrame(s: number) {
  return part('A',s<0?'back':'front','前后格栅框','50 × 47.8 cm','panel','panel-wide',
    [0,.239,s*.239],[s*.31,.012,-.65],[quarter,0,0],[0,0,s*.24],
    surfaceModel(()=>lattice(.50,.478,.042,false,'end')),{assembledRot:[0,s<0?Math.PI:0,0]});
}
const back=endFrame(-1);
step('在纸板上平放后框','把后框外表面朝下，两条横档平贴纸板。','最后提起后框。',[back]);
task([back],'snap','放平后框');

const corners = sides.flatMap(x=>[.055,.423].map(y=>({x,y})));
function dowels(s: number) {
  const pins=corners.map(({x,y},i)=>part('B','pin-'+s+'-'+i,'定位木销','Ø 8 × 32 mm','hardware','dowel',
    [x*.237,y+.014,s*.228],[i*.052-.10,.005,.83+s*.035],[quarter,0,0],[x*.05,.04,s*.13],
    (p,id)=>finalizeBuiltPart(id,createDowelGroup(p.dowel,p.edge),true,true),
    {material:'实木',assembledRot:[quarter,0,0]}));
  step(s<0?'轻敲后框木销':'装入前端木销','将木销插入角部小孔，轻敲至一半露在外面。','垫布夹住木销，沿轴线轻摇拔出。',pins,
    {hardwareBadge:{iconKind:'dowel',count:4},loupe:{kind:'dowel-tap',anchorPos:pins[0].assembledPos,caption:'木销另一半留给相邻框架'}});
  task(pins,'tap-hammer','轻敲四枚定位木销');
}
dowels(-1);
const panels=sides.map(s=>part('C','side-'+s,'侧面格栅框','45.6 × 47.8 cm','panel','panel-tall',
  [s*.239,.239,0],[s*.31,.012,-.11],[quarter,0,0],[s*.24,.04,0],
  surfaceModel(()=>[...lattice(.456,.478,.04,false,'side'), box(.455,.012,.014,[0,-.222,-.018])]),{assembledRot:[0,s*quarter,0]}));
step('接合左右侧框','将侧框的端孔对准后框木销，托着两根竖档推到底。','托住两侧框，沿木销方向分开。',panels);
panels.forEach((p,i)=>task([p],'snap',i?'装右侧框':'装左侧框'));

function nuts(s: number) {
  const items=corners.map(({x,y},i)=>part('D','nut-'+s+'-'+i,'圆柱螺母','Ø 10 × 15 mm','hardware','cam-lock',
    [x*.239,y,s*.207],[i*.05-.10,.006,.99+s*.031],[0,0,quarter],[x*.16,0,s*.06],
    surfaceModel(()=>{
      // Pierce the blank in the bolt direction, then form the two curved barrel faces.
      const face=new THREE.Shape();
      for(let j=0;j<=24;j++){
        const y=.005*Math.sin((j/24-.5)*Math.PI);
        if(j===0) face.moveTo(-.0075,y); else face.lineTo(-.0075,y);
      }
      for(let j=24;j>=0;j--) face.lineTo(.0075,.005*Math.sin((j/24-.5)*Math.PI));
      face.closePath();
      const thread=new THREE.Path();
      thread.absarc(-x*.002,0,.0031,0,2*Math.PI,false);
      face.holes.push(thread);
      const barrel=new THREE.ExtrudeGeometry(face,{depth:2,bevelEnabled:false,curveSegments:16});
      const vertices=barrel.getAttribute('position');
      for(let j=0;j<vertices.count;j++){
        const r=Math.sqrt(Math.max(0,.005**2-vertices.getY(j)**2));
        vertices.setZ(j,(vertices.getZ(j)-1)*r);
      }
      barrel.computeVertexNormals();
      return [{geo:barrel,surface:'steel'},box(.0004,.001,.007,[x*.0075,0,0],'socket')];
    },false)));
  step('嵌入'+(s<0?'后':'前')+'侧圆柱螺母','沿侧框横孔压入螺母，让一字槽指向相邻端框的螺栓孔。','退出长螺栓后，将螺母推出横孔。',items,
    {hardwareBadge:{iconKind:'cam-lock',count:4}});
  task(items,'snap','对齐四颗圆柱螺母');
}
function bolts(s: number) {
  const items=corners.map(({x,y},i)=>part('E','bolt-'+s+'-'+i,'内六角长螺栓','M6 × 45 mm','hardware','screw',
    [x*.237,y,s*.25],[i*.062-.12,.007,1.14+s*.04],[quarter,0,0],[x*.06,0,s*.22],
    (p,id)=>finalizeBuiltPart(id,createHexScrewGroup(.045,p.steel,p.socket,p.edge),false),
    {assembledRot:[-s*quarter,0,0],screwAxis:'z'}));
  step('锁紧'+(s<0?'后':'前')+'框',s<0?'托住四角，将箱体轻翻到前框朝下，从后框外侧交替旋紧四颗长螺栓。':'从端框外侧旋入长螺栓，吃住圆柱螺母的螺纹后，对角收紧。','扶住侧框，交替退出长螺栓。',items,
    {usesAllenKey:true,hardwareBadge:{iconKind:'screw',count:4},loupe:{kind:'cam-bolt',anchorPos:items[0].assembledPos,caption:'螺杆沿端孔穿入圆柱螺母'}});
  task(items,'screw','交替收紧四角螺栓');
}
nuts(-1);
const floor=part('F','floor','格栅底板','45.6 × 45.6 cm','panel','panel-wide',[0,.034,0],[.31,.012,.44],zero,[0,-.14,.14],
  surfaceModel(()=>lattice(.456,.456,.03)),{assembledRot:[-quarter,0,0],unpackRot:[quarter,0,0]});
step('推入格栅底板','将底板沿两侧内沿推入，后边缘贴住后框。','从侧框之间平稳抽出底板。',[floor]);
task([floor],'slide-track','推入底板');
dowels(1);
nuts(1);
const front=endFrame(1);
step('合上前框','将前框四个定位孔同时对准木销，双手压住两端合拢。','抓住两端的实木框，向外提起。',[front]);
task([front],'snap','合上前框');
bolts(1);
// Turn the carcass onto its front to expose the four rear screw seats.
bolts(-1);
steps[9].stagePose={pos:[0,.252,-.239],rot:[quarter,0,0]};
const lid=part('G','lid','带限位条格栅盖','50 × 50 cm','panel','panel-wide',[0,.489,0],[-.31,.025,.44],[-quarter,0,0],[0,.23,.04],
  surfaceModel(()=>lattice(.5,.5,.037,true)),{assembledRot:[-quarter,0,0]});
step('扶正箱体，盖好顶盖','扶正箱体后，握住顶盖两边，让两条限位条落在侧框内侧。','双手将整块顶盖平直提起。',[lid],
  {caution:{icon:'protect',text:'手指握住顶盖外沿，避开盖板和侧框之间的缝隙。'}});
task([lid],'snap','将顶盖平放入框');
const parts=entries.map(e=>e.spec);
const checklist: PrepGuide['checklist']=[...new Set(parts.map(p=>p.partCode!))].map(code=>{
  const family=parts.filter(p=>p.partCode===code), first=family[0];
  return {id:code,code,name:first.name,spec:first.dimensions,qty:family.length,partIds:family.map(p=>p.id),
    iconKind:first.iconKind!,isHardware:first.category==='hardware'};
});
export const holModel: FurnitureModelDefinition={
  meta:{id:'ikea-90353021',series:'HOL',cnName:'霍尔 边桌',articleNumber:'903.530.21',category:'table',categoryLabel:'储物边桌',
    dimensions:'50 × 50 × 50 cm',subtitle:'相思木方格储物边桌',materialSummary:'油饰实木格栅、木销与镀锌连接件',
    difficulty:'适中',estimatedMinutes:30,tagline:'整块格栅盖轻轻提起，四面透光的木格围出方形收纳空间。',
    swatchHex:'#ae8058',floorRingRadius:.58,defaultCameraPos:[.88,.77,1.02],defaultCameraTarget:[0,.24,0],
    heroCameraPos:[.81,.73,.96],heroCameraTarget:[0,.24,0],
    partCount:parts.filter(p=>p.category!=='hardware').length,hardwareCount:parts.filter(p=>p.category==='hardware').length},
  parts,steps,buildTasks,
  prepGuide:{floorSpace:'约 2 × 2.8 米，摊开格栅框',people:'1 人装配，可请人协助翻转箱体',checklist,
    tools:[{id:'key',name:'内六角扳手',iconKind:'allen-key',required:true,workaround:'可换用与螺栓内孔贴合的手动内六角批头。'},
      {id:'mallet',name:'橡胶锤',iconKind:'hammer',required:false,workaround:'在木销顶端垫一块废木料，用小锤轻敲。'},
      {id:'pad',name:'防刮软垫',iconKind:'panel-wide',required:false,workaround:'可将包装纸箱摊平后垫在零件下方。'}],
    unpackCameraPos:[.12,3.8,1.3],unpackCameraTarget:[0,0,.05],
    unpackCallouts:checklist.map(item=>({id:item.id,text:item.code!,pos:parts.find(p=>p.id===item.partIds[0])!.unpackPos!,partIds:item.partIds}))},
  buildParts(){const palette=createStudioMaterialPalette(); return new Map(entries.map(({spec,make})=>[spec.id,make(palette,spec.id)]));}
};
