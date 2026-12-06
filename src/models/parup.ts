import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { createHexScrewGroup, createStudioMaterialPalette, finalizeBuiltPart, type StudioMaterialPalette } from '../three/materials';
import type { BuildInteractionKind, BuildTask, BuiltPartObject, FurnitureModelDefinition, PartSpec, PrepGuide, StepSpec, Vec3 } from '../types/furniture';

const zero: Vec3 = [0, 0, 0];
const quarter = Math.PI / 2;
const sides = [-1, 1] as const;
type Surface = 'linen' | 'oak' | 'metal' | 'rubber' | 'matteWarmGrey';
type Piece = { geo: THREE.BufferGeometry; surface: Surface };
type Maker = (palette: StudioMaterialPalette, id: string) => BuiltPartObject;
const entries: { spec: PartSpec; make: Maker }[] = [];
const steps: StepSpec[] = [];
const buildTasks: BuildTask[] = [];

function box(w: number, h: number, d: number, pos: Vec3 = zero, surface: Surface = 'linen'): Piece {
  return { geo: new RoundedBoxGeometry(w, h, d, 2, Math.min(.003, w/4, h/4, d/4)).translate(...pos), surface };
}
function surfaceModel(pieces: () => Piece[]): Maker {
  return (palette, id) => {
    const group = new THREE.Group(), meshes: THREE.Mesh[] = [], edges: THREE.LineSegments[] = [];
    for (const {geo, surface} of pieces()) {
      const material = palette[surface].clone();
      if (surface === 'linen') { material.color.setHex(0x63766b); material.roughness = .97; material.side = THREE.DoubleSide; }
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
  const id = 'parup-' + suffix;
  const spec: PartSpec = {id, partCode:code, enName:suffix.replace(/-/g, ' '), name, dimensions, specDetail:dimensions,
    category, material: '织物、泡棉', iconKind, stepIndex:steps.length,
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
    stagePose: flat ? {pos:[0,.321,0],rot:[Math.PI,0,0]} : {pos:zero,rot:zero},
    cameraPos: flat ? [1.78,1.83,2.13] : [1.76,1.23,2.69], cameraTarget: flat ? [0,.14,0] : [0,.42,0],
    hardwareSummary: first.name + ' × ' + parts.length,
    hardwareBadge: {iconKind:first.iconKind!,count:parts.length,label:first.name},
    usesAllenKey: action === 'screw' && first.category === 'hardware',
    needItems: [{code:first.partCode!,name:first.name,spec:first.dimensions,qty:String(parts.length),
      iconKind:first.iconKind!,highlightPartIds:ids}],
    callouts: [{id:first.id,text:first.partCode!+' × '+parts.length,pos:anchor,partIds:ids}],
    caution: {icon:'align',text:caution},
    loupe: {kind:action==='screw'?'cam-bolt':'shelf-pin',anchorPos:anchor,caption:closeup}
  });
  buildTasks.push({id:first.id+'-task',label:title,sublabel:instruction,guideStepIndex:index,
    partIds:ids,primaryPartId:first.id,interaction:action,needsAlignment:action==='snap', ...(action==='tap-hammer'?{tapCount:2}:{})});
}
function tube(a: Vec3,b: Vec3,r: number,surface: Surface='linen'): Piece {
  const start=new THREE.Vector3(...a),end=new THREE.Vector3(...b);
  const geo=new THREE.CylinderGeometry(r,r,start.distanceTo(end),32);
  geo.applyQuaternion(new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0,1,0),end.clone().sub(start).normalize()));
  return {geo:geo.translate(...start.lerp(end,.5).toArray()),surface};
}


function seam(points:Vec3[],r:number,surface:Surface,closed=false):Piece{
  const curve=new THREE.CatmullRomCurve3(points.map(p=>new THREE.Vector3(...p)),closed);
  return {geo:new THREE.TubeGeometry(curve,Math.max(24,points.length*2),r,7,closed),surface};
}
function welt(w:number,d:number,r:number,y:number,surface:Surface):Piece{
  const points:Vec3[]=[];
  for(const [sx,sz,start] of [[1,1,0],[-1,1,quarter],[-1,-1,Math.PI],[1,-1,3*quarter]]){
    for(let i=0;i<=9;i++){
      const a=start+i*quarter/9;
      points.push([sx*(w/2-r)+r*Math.cos(a),y,sz*(d/2-r)+r*Math.sin(a)]);
    }
  }
  const outline:Vec3[]=[];
  points.forEach((a,i)=>{
    const b=points[(i+1)%points.length];
    const steps=Math.ceil(Math.hypot(b[0]-a[0],b[2]-a[2])/.024);
    for(let k=0;k<steps;k++)outline.push([a[0]+(b[0]-a[0])*k/steps,y,a[2]+(b[2]-a[2])*k/steps]);
  });
  return seam(outline,.002,surface,true);
}
function cushion(w:number,h:number,d:number):Piece[]{
  const radius=.052,geo=new THREE.BoxGeometry(w,h,d,40,12,36),v=geo.getAttribute('position');
  const hi=new THREE.Vector3(w/2-radius,h/2-radius,d/2-radius),lo=hi.clone().negate();
  for(let i=0;i<v.count;i++){
    const p=new THREE.Vector3().fromBufferAttribute(v,i),core=p.clone().clamp(lo,hi);
    const {x,y,z}=p.sub(core).normalize().multiplyScalar(radius).add(core);
    const crown=.014*(1-(2*x/w)**2)*(1-(2*z/d)**2);
    v.setXYZ(i,x,y+Math.sign(y)*crown,z);
  }
  geo.computeVertexNormals();
  return [{geo,surface:'linen'},...sides.map(s=>welt(w,d,radius,h*s*.33,'linen')),
    box(.265,.003,.006,[0,0,-d/2],'matteWarmGrey'),
    box(.013,.006,.009,[.128,0,-d/2],'metal')];
}
const deck=part('A','deck','软包弹簧座框','182 × 77 cm','frame','frame-left',[0,.235,0],
  [0,.092,-1.33],zero,[0,-.08,0],surfaceModel(()=>{
    const ps:Piece[]=[];
    for(const s of sides)ps.push(box(1.818,.164,.061,[0,0,s*.350]),box(.060,.162,.641,[s*.878,0,0]),
      box(1.744,.022,.037,[0,.064,s*.314],'oak'),box(.045,.069,.638,[s*.31,-.010,0],'oak'));
    for(let i=0;i<19;i++){
      const x=(i-9)*.091,points:Vec3[]=[];
      for(let j=0;j<=40;j++)points.push([x+.015*Math.sin(j*Math.PI/2),.064+.010*Math.sin(Math.PI*j/40),-.319+.638*j/40]);
      ps.push(seam(points,.0024,'metal'),...sides.map(z=>box(.034,.009,.015,[x,.070,z*.319],'metal')));
    }
    ps.push(box(1.760,.009,.650,[0,.080,0],'matteWarmGrey'));
    return ps;
  }),{material:'木框、蛇形弹簧、织物'});
assemble([deck],'将座框倒放在纸板上','snap','让座框四角的安装面向上，用纸板保护前围。','双手托住底框搬起。',
  '搬放前先把零散五金移出软包区域。','前围后面是整排弹簧挂点。',[.40,.310,.319]);
const sites=sides.flatMap(x=>sides.map(z=>[x,z] as const));
const plates=sites.map(([s,z],i)=>part('B','plate-'+i,'倾角木脚座','63 × 49 mm','hardware','washer',[s*.877,.155,z*.316],
  [-.46+i*.118,.014,1.34],zero,[s*.07,-.08,z*.04],surfaceModel(()=>[
    box(.063,.005,.049,zero,'metal'),tube([0,-.010,0],[-s*.004,.008,-z*.003],.009,'metal'),
    ...sides.flatMap(x=>sides.map(y=>tube([x*.022,-.004,y*.016],[x*.022,-.002,y*.016],.0038,'metal')))
  ]),{material:'钢制螺纹座'}));
assemble(plates,'定位四角斜脚座','snap','使每个螺纹套朝向相邻外角，再压平钢板。','将脚座从座框底角取出。',
  '注意左右两侧的倾斜方向相反。','套筒稍稍倾斜，决定木腿外撇的方向。');
const legs=sites.map(([s,z],i)=>part('C','leg-'+i,'外撇实木圆腿','16 cm','leg','leg',[s*.925,0,z*.350],
  [.18+i*.165,.057,1.37],[quarter,0,0],[s*.14,-.13,z*.08],surfaceModel(()=>{
    const foot=new THREE.Vector3(0,.009,0),top=new THREE.Vector3(-s*.048,.151,-z*.034);
    const axis=top.clone().sub(foot),length=axis.length();
    const profile=[[0,0],[.018,0],[.019,.003],[.022,length-.004],[.021,length],[0,length]];
    const geo=new THREE.LatheGeometry(profile.map(([r,h])=>new THREE.Vector2(r,h)),32)
      .applyQuaternion(new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0,1,0),axis.normalize())).translate(...foot.toArray());
    return [{geo,surface:'oak'},tube([0,0,0],[0,.008,0],.016,'rubber'),
      tube(top.toArray() as Vec3,top.clone().addScaledVector(axis,.019).toArray() as Vec3,.004,'metal')];
  }),{material:'清漆实木与螺纹钢杆',screwAxis:'y'}));
assemble(legs,'旋紧外八圆腿','screw','握住圆腿顺着斜套旋入，直到木肩抵住安装板。','从底座逐条旋出木腿。',
  '不要把腿掰直，四只脚应自然向外张开。','腿顶嵌入斜座，脚底的小垫片平贴地面。');
const rear=part('D','rear','滚边后围','185 × 57 cm','frame','back-panel',[0,.492,-.340],
  [0,.066,-.52],[quarter,0,0],[0,.16,-.25],surfaceModel(()=>{
    const body:Piece={geo:new RoundedBoxGeometry(1.850,.569,.123,8,.034),surface:'linen'};
    // The welt stands proud of the padded panel and turns around each corner.
    const edging=welt(1.842,.561,.030,.043,'linen');
    edging.geo.rotateX(quarter);
    return [body,edging,...sides.map(s=>box(.048,.120,.011,[s*.856,-.194,.060],'metal'))];
  }));
assemble([rear],'扶正底架，嵌入后围','slide-track','两人抓住底框翻正，把后围下端的挂片插到底。','扶住后围并沿挂点提起。',
  '翻正时抬起四脚，避免在地面拖拽。','滚边沿后围上缘转过圆角。',[.79,.756,-.292]);
function armProfile(s:number):Piece[]{
  const w=.120,h=.429,d=.794,r=.035;
  const geo=new RoundedBoxGeometry(w,h,d,9,r),attr=geo.getAttribute('position');
  function contour(x:number,y:number,z:number):Vec3 {
    const t=THREE.MathUtils.clamp(z/d+.5,0,1),rise=THREE.MathUtils.smoothstep(y,-h*.35,h*.45);
    return [x+s*.006*rise*Math.sin(t*Math.PI),y+rise*(.038*(1-t)-.017*t+.007*Math.sin(t*Math.PI)),z];
  }
  for(let i=0;i<attr.count;i++)attr.setXYZ(i,...contour(attr.getX(i),attr.getY(i),attr.getZ(i)));
  geo.computeVertexNormals();
  const pieces:Piece[]=[{geo,surface:'linen'}];
  for(const sign of sides){
    const edge=welt(d-.0205,h-.0205,.02475,0,'linen'),a=edge.geo.getAttribute('position');
    for(let i=0;i<a.count;i++){
      const z=a.getX(i),y=a.getZ(i),x=sign*(w/2-.01025)+s*a.getY(i);
      a.setXYZ(i,...contour(x,y,z));
    }
    edge.geo.computeVertexNormals();pieces.push(edge);
  }
  for(const z of sides)pieces.push(box(.008,.096,.046,[-s*.059,-.114,z*.232],'metal'));
  return pieces;
}
for(const s of sides){
  const arm=part('E','arm-'+s,'微弧滚边扶手','12 × 79 cm','frame','armchair',[s*.968,.416,0],
    [s*1.22,.220,-.10],zero,[s*.21,.055,0],surfaceModel(()=>armProfile(s)));
  assemble([arm],s<0?'嵌上左扶手':'嵌上右扶手','snap','让略高的一端靠后，沿座框外侧压入连接片。','托起扶手硬框并向外移开。',
    '抓住框架底部，避开包边缝线。','扶手上缘向前缓缓降低，两面都带滚边。');
}
const bolts=sites.map(([s,z],i)=>part('F','bolt-'+i,'侧框螺栓','M8 × 50 mm','hardware','screw',[s*.890,.302,z*.232],
  [-.42+i*.10,.008,1.52],[quarter,0,0],[s*.12,0,0],(p,id)=>finalizeBuiltPart(id,createHexScrewGroup(.050,p.metal,p.socket,p.edge),false),
  {screwAxis:'x',assembledRot:[0,0,-s*quarter],material:'镀锌钢'}));
assemble(bolts,'固定侧框连接件','screw','从座框内侧带入螺栓，再对角拧紧。','先托稳两块扶手，再松开螺栓。',
  '旋紧前确保布套未夹入连接面。','螺栓在座垫下方连接两侧扶手。');
for(const back of [false,true])for(const s of sides){
  const pad=part(back?'H':'G',(back?'back-':'seat-')+s,back?'滚边靠垫':'宽幅座垫',back?'90 × 45 cm':'90 × 58 cm','panel',back?'panel-tall':'panel-wide',
    [s*.451,back?.632:.392,back?-.216:.105],[s*.51,.111,back?.93:.25],zero,[s*.060,back?.30:.18,back?-.14:.17],
    surfaceModel(()=>cushion(.898,back?.145:.147,back?.443:.577)),{assembledRot:back?[1.424,0,0]:zero});
  assemble([pad],(s<0?'放入左侧':'放入右侧')+(back?'靠垫':'座垫'),'snap',back?'将靠垫安置在后围前面，轻扶上缘让两侧齐平。':'沿前围对齐坐垫，将后缘送到靠背前方。',
    '从垫底托起整块软垫。','搬动软垫时避免提拉滚边。','细布嵌条勾勒出独立软垫的边缘。');
}
const parts=entries.map(e=>e.spec);
const checklist: PrepGuide['checklist']=[...new Set(parts.map(p=>p.partCode!))].map(code=>{
  const family=parts.filter(p=>p.partCode===code), first=family[0];
  return {id:code,code,name:first.name,spec:first.dimensions,qty:family.length,partIds:family.map(p=>p.id),
    iconKind:first.iconKind!,isHardware:first.category==='hardware'};
});
export function buildParup(): FurnitureModelDefinition {
  return {
    meta:{id:'parup',series:'PÄRUP',cnName:'帕鲁普 三人沙发',articleNumber:'393.891.51',category:'sofa',categoryLabel:'三人沙发',
      dimensions:'206 × 80 × 86 cm',subtitle:'鼠尾草绿滚边软包与外撇木腿',materialSummary:'织物、泡棉、木框与清漆实木脚',difficulty:'适中',estimatedMinutes:40,
      partCount:parts.filter(p=>p.category!=='hardware').length,hardwareCount:parts.filter(p=>p.category==='hardware').length,
      swatchHex:'#63766B',floorRingRadius:1.48,tagline:'细滚边贴着扶手弧线落向前沿，四只圆腿向外轻轻张开。',
      defaultCameraPos:[2.36,1.38,2.98],defaultCameraTarget:[0,.41,0],heroCameraPos:[1.89,1.20,2.87],heroCameraTarget:[0,.42,0]},
    parts,steps,buildTasks,
    prepGuide:{floorSpace:'约 4 × 5 米，分开放置框架、扶手、五金与软垫',people:'2 人扶正并搬放框架',checklist,
      tools:[{id:'key',name:'内六角扳手',iconKind:'allen-key',required:true,workaround:'可使用匹配螺栓孔的手动内六角批头。'},
        {id:'pad',name:'防刮软垫',iconKind:'panel-wide',required:false,workaround:'将包装纸箱摊平放在软包与地面之间。'}],
      unpackCameraPos:[.18,7.7,2.1],unpackCameraTarget:[0,0,.33],
      unpackCallouts:checklist.map(item=>({id:item.id,text:item.code!,pos:parts.find(p=>p.id===item.partIds[0])!.unpackPos!,partIds:item.partIds}))},
    buildParts(){const palette=createStudioMaterialPalette();return new Map(entries.map(({spec,make})=>[spec.id,make(palette,spec.id)]));}
  };
}
