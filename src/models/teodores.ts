import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { createHexScrewGroup, createStudioMaterialPalette, finalizeBuiltPart, type StudioMaterialPalette } from '../three/materials';
import type { BuildInteractionKind, BuildTask, BuiltPartObject, FurnitureModelDefinition, PartSpec, PrepGuide, StepSpec, Vec3 } from '../types/furniture';

const zero: Vec3 = [0, 0, 0];
const quarter = Math.PI / 2;
const sides = [-1, 1] as const;
type Surface = 'matteWhite' | 'plasticLight' | 'rubber' | 'metal';
type Piece = { geo: THREE.BufferGeometry; surface: Surface };
type Maker = (palette: StudioMaterialPalette, id: string) => BuiltPartObject;
const entries: { spec: PartSpec; make: Maker }[] = [];
const steps: StepSpec[] = [];
const buildTasks: BuildTask[] = [];

function box(w: number, h: number, d: number, pos: Vec3 = zero, surface: Surface = 'matteWhite'): Piece {
  return { geo: new RoundedBoxGeometry(w, h, d, 2, Math.min(.003, w/4, h/4, d/4)).translate(...pos), surface };
}
function surfaceModel(pieces: () => Piece[]): Maker {
  return (palette, id) => {
    const group = new THREE.Group(), meshes: THREE.Mesh[] = [], edges: THREE.LineSegments[] = [];
    for (const {geo, surface} of pieces()) {
      const material = palette[surface].clone();
      if (surface === 'matteWhite') { material.color.setHex(0xeaece7); material.metalness = .26; }
      if (surface === 'plasticLight') material.color.setHex(0xf5f3e8);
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
  const id = 'teodores-' + suffix;
  const spec: PartSpec = {id, partCode:code, enName:suffix.replace(/-/g, ' '), name, dimensions, specDetail:dimensions,
    category, material: '白色粉末涂层钢', iconKind, stepIndex:steps.length,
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
function tube(a: Vec3,b: Vec3,r: number,surface: Surface='matteWhite'): Piece {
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
function bend(points:Vec3[],radius:number):Piece{
  const curve=new THREE.CurvePath<THREE.Vector3>();
  const path=points.map(p=>new THREE.Vector3(...p));
  let from=path[0];
  for(let i=1;i<path.length-1;i++){
    const p=path[i],a=p.clone().lerp(path[i-1],.10),b=p.clone().lerp(path[i+1],.10);
    curve.add(new THREE.LineCurve3(from,a));
    curve.add(new THREE.QuadraticBezierCurve3(a,p,b));from=b;
  }
  curve.add(new THREE.LineCurve3(from,path[path.length-1]));
  return {geo:new THREE.TubeGeometry(curve,100,radius,16,false),surface:'matteWhite'};
}
const frame=part('A','frame','可叠放焊接钢架','46 × 54 cm','frame','frame-left',[0,.40,0],
  [-.64,.228,0],[0,0,quarter],[0,-.13,0],surfaceModel(()=>{
    const members:Piece[]=[];
    for(const s of sides){
      members.push(bend([[s*.218,-.394,.254],[s*.196,.036,.179],[s*.196,.038,-.149],
        [s*.205,-.391,-.261]],.0095));
      members.push(bend([[s*.196,.022,-.137],[s*.193,.071,-.156],[s*.190,.340,-.209]],.009),
        ...[-.121,.144].map(z=>box(.039,.004,.037,[s*.180,.046,z])));
    }
    for(const z of [-.119,.145])members.push(tube([-.196,.025,z],[.196,.025,z],.0085));
    return members;
  }));
assemble([frame],'侧放焊接钢架','snap','握住座框的前后横档，将钢架侧放在展开的纸箱上。','提起钢架收好。',
  '保护白色涂层，勿在硬地面上拖动。','细管从前腿弯入座下，再折向后腿。',[.196,.435,.11]);
for(const s of sides){
  const feet=[.254,-.261].map((z,i)=>part('B','foot-'+s+'-'+i,'斜面管脚套','Ø 21 mm','hardware','foot',
    [s*(i?.205:.218),.005,z],[s*.16+i*.045,.010,-.42],zero,[s*.055,-.04,Math.sign(z)*.05],surfaceModel(()=>[
      tube([0,-.005,0],[0,.005,0],.0105,'rubber'),
      tube([0,.005,0],[0,.018,0],.0078,'plasticLight')
    ]),{material:'耐磨塑料与弹性脚垫'}));
  assemble(feet,s<0?'装好左侧脚套':'装好右侧脚套','click-latch','将脚套插柄推入钢管，使斜面朝地面。','握住外沿，沿管轴取下脚套。',
    '四角落地面保持同一方向。','外缘刚好包住钢管端面。');
}
const buffers=sides.flatMap(s=>[-.084,.099].map((z,i)=>part('C','buffer-'+s+'-'+i,'叠放缓冲扣','32 mm','hardware','foot',
  [s*.195,.425,z],[s*.13+i*.045,.010,-.51],zero,[s*.055,-.055,.024],surfaceModel(()=>[
    box(.022,.007,.031,[0,-.003,0],'rubber'),
    ...sides.map(x=>box(.004,.014,.027,[x*.009,.006,0],'rubber'))
  ]),{material:'弹性塑料'})));
assemble(buffers,'扶正钢架，扣好缓冲垫','click-latch','把钢架扶正，将四只缓冲扣从下方压在侧管上。','捏住两侧扣脚，从钢管下方取下。',
  '缓冲面朝下，叠椅时由垫面接触下层座板。','开口扣抱住座框两侧的细管。');
const seat=part('D','seat','弧形座板','44 × 41 cm','panel','panel-wide',[0,.452,.022],
  [.12,.012,.42],zero,[0,.18,.09],surfaceModel(()=>{
    const face=shell(34,40,.008,'plasticLight',(u,v)=>{
      const x=2*u-1,f=2*v-1,corner=Math.abs(f)**8;
      return new THREE.Vector3(x*(.218-.025*corner),.009*x*x+.006*f*f-.008*(1-v)**7,
        -.204*f*(1-.09*x**8));
    });
    return [face,...sides.flatMap(s=>[-.143,.122].map(z=>
      tube([s*.172,-.010,z],[s*.172,.003,z],.009,'plasticLight')))];
  }),{material:'白色模塑聚丙烯'});
assemble([seat],'落下弧形座板','snap','将圆润的前沿朝外，让座板底部四处连接柱对准钢架耳板。','双手从两侧托起座板。',
  '座板后沿留出靠背支柱的位置。','座板中央略低，两边圆弧托起。');
function screwSet(code:string,key:string,sites:Vec3[],back:boolean){
  const items=sites.map((p,i)=>part(code,key+'-'+i,'内六角固定螺钉','M5 × 16 mm','hardware','screw',p,
    [-.12+i*.055,.007,back?-.72:-.62],[quarter,0,0],back?[0,.03,-.09]:[0,-.085,0],
    (palette,id)=>finalizeBuiltPart(id,createHexScrewGroup(.016,palette.metal,palette.socket,palette.edge,.005),false),
    {assembledRot:back?[quarter,0,0]:zero,material:'镀锌钢',screwAxis:back?'z':'y'}));
  assemble(items,back?'固定弧形靠背':'固定座板耳片','screw','先用手旋入螺钉，确认入孔顺畅后再交替收紧。','托住板件，依次松开螺钉。',
    '贴合即停，避免压伤塑料连接柱。','螺钉头贴合连接孔周围的平面。');
}
screwSet('E','seat-screw',sides.flatMap(s=>[-.121,.144].map(z=>[s*.172,.443,z] as Vec3)),false);
const back=part('F','back','弧形靠背板','44 × 19 cm','panel','panel-tall',[0,.704,-.248],
  [.28,.067,-.07],[quarter,0,0],[0,.12,-.15],surfaceModel(()=>{
    const face=shell(24,48,.009,'plasticLight',(u,v)=>{
      const x=2*u-1,y=2*v-1;
      return new THREE.Vector3(x*(.218-.009*y**6),y*(.091-.012*x**8)+.003*(1-x*x),
        .050*x*x-.012*y+.005*Math.cos(y*Math.PI/2));
    });
    return [face,...sides.map(s=>tube([s*.190,-.044,.037],[s*.190,.038,.039],.011,'plasticLight'))];
  }),{material:'白色模塑聚丙烯'});
assemble([back],'滑入靠背板','slide-track','让弧面朝前，左右套筒同步滑入后支柱。','扶住左右边缘，将靠背沿支柱提起。',
  '两边同时下压，避免套筒偏斜。','窄靠背悬在座板上方，侧翼微微向前弯。',[.19,.7,-.206]);
screwSet('G','back-screw',sides.map(s=>[s*.19,.710,-.218]),true);
const parts=entries.map(e=>e.spec);
const checklist: PrepGuide['checklist']=[...new Set(parts.map(p=>p.partCode!))].map(code=>{
  const family=parts.filter(p=>p.partCode===code), first=family[0];
  return {id:code,code,name:first.name,spec:first.dimensions,qty:family.length,partIds:family.map(p=>p.id),
    iconKind:first.iconKind!,isHardware:first.category==='hardware'};
});
export const teodoresModel: FurnitureModelDefinition={
  meta:{id:'ikea-70350938',series:'TEODORES',cnName:'帝奥多斯 椅子',articleNumber:'703.509.38',category:'chair',categoryLabel:'餐椅',
    dimensions:'46 × 54 × 80 cm',subtitle:'白色叠放管架餐椅',materialSummary:'粉末涂层钢管、聚丙烯与缓冲垫',
    difficulty:'适中',estimatedMinutes:23,tagline:'白色细管连续弯过座框，悬起的靠背与座板之间留出通透的空隙。',
    swatchHex:'#e9e9e1',floorRingRadius:.58,defaultCameraPos:[1.12,.92,1.25],defaultCameraTarget:[0,.40,0],
    heroCameraPos:[.96,.85,1.20],heroCameraTarget:[0,.41,0],
    partCount:parts.filter(p=>p.category!=='hardware').length,hardwareCount:parts.filter(p=>p.category==='hardware').length},
  parts,steps,buildTasks,
  prepGuide:{floorSpace:'约 2.7 × 2.4 米，分开摆放椅架与板件',people:'1 人，扶正钢架后固定座背',checklist,
    tools:[{id:'key',name:'内六角扳手',iconKind:'allen-key',required:true,workaround:'可使用相同尺寸的手动六角批头。'},
      {id:'pad',name:'防刮软垫',iconKind:'panel-wide',required:false,workaround:'可将包装纸箱摊平后垫在零件下方。'}],
    unpackCameraPos:[.08,3.9,1.21],unpackCameraTarget:[0,0,.05],
    unpackCallouts:checklist.map(item=>({id:item.id,text:item.code!,pos:parts.find(p=>p.id===item.partIds[0])!.unpackPos!,partIds:item.partIds}))},
  buildParts(){const palette=createStudioMaterialPalette(); return new Map(entries.map(({spec,make})=>[spec.id,make(palette,spec.id)]));}
};
