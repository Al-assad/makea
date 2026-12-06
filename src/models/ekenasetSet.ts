import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { createHexScrewGroup, createRoundedRectShape, createStudioMaterialPalette, finalizeBuiltPart, type StudioMaterialPalette } from '../three/materials';
import type { BuildInteractionKind, BuildTask, BuiltPartObject, FurnitureModelDefinition, PartSpec, PrepGuide, StepSpec, Vec3 } from '../types/furniture';

const zero: Vec3 = [0, 0, 0];
const quarter = Math.PI / 2;
const sides = [-1, 1] as const;
type Surface = 'walnut' | 'linen' | 'steel' | 'rubber';
type Piece = { geo: THREE.BufferGeometry; surface: Surface };
type Maker = (palette: StudioMaterialPalette, id: string) => BuiltPartObject;
const entries: { spec: PartSpec; make: Maker }[] = [];
const steps: StepSpec[] = [];
const buildTasks: BuildTask[] = [];

function box(w: number, h: number, d: number, pos: Vec3 = zero, surface: Surface = 'walnut'): Piece {
  return { geo: new RoundedBoxGeometry(w, h, d, 2, Math.min(.003, w/4, h/4, d/4)).translate(...pos), surface };
}
function surfaceModel(pieces: () => Piece[]): Maker {
  return (palette, id) => {
    const group = new THREE.Group(), meshes: THREE.Mesh[] = [], edges: THREE.LineSegments[] = [];
    for (const {geo, surface} of pieces()) {
      const material = palette[surface].clone();
      if (surface === 'walnut') { material.color.setHex(0xf2f1eb); material.roughness = .55; }
      const mesh = new THREE.Mesh(geo, material);
      mesh.castShadow = mesh.receiveShadow = true;
      const outline = new THREE.LineSegments(new THREE.EdgesGeometry(geo, 42), palette.edge.clone());
      group.add(mesh, outline); meshes.push(mesh); edges.push(outline);
    }
    return finalizeBuiltPart(id, { group, meshes, edges }, meshes.some(m => (m.material as THREE.Material).name === 'walnut'));
  };
}
function part(code: string, suffix: string, name: string, dimensions: string, category: PartSpec['category'], iconKind: string,
  assembledPos: Vec3, unpackPos: Vec3, unpackRot: Vec3, explodeOffset: Vec3, make: Maker, extra: Partial<PartSpec> = {}) {
  const id = 'ekenasetSet-' + suffix;
  const spec: PartSpec = {id, partCode:code, enName:suffix.replace(/-/g, ' '), name, dimensions, specDetail:dimensions,
    category, material: '胡桃木色实木', iconKind, stepIndex:steps.length,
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
    stagePose: flat ? {pos:[0,.325,-.19],rot:[0,0,-quarter]} : {pos:zero,rot:zero},
    cameraPos: flat ? [1.36,1.53,1.56] : [1.62,1.17,1.97], cameraTarget: flat ? [.46,.32,-.35] : [0,.51,.10],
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
// Loft the wooden members between rounded, tapered sections normal to the rail.
function timber(a:Vec3,b:Vec3,w0:number,h0:number,w1=w0,h1=h0): Piece {
  const start=new THREE.Vector3(...a),end=new THREE.Vector3(...b);
  const axis=end.clone().sub(start).normalize();
  const reference=Math.abs(axis.x)>.9?new THREE.Vector3(0,0,1):new THREE.Vector3(1,0,0);
  const across=reference.clone().addScaledVector(axis,-reference.dot(axis)).normalize();
  const deep=axis.clone().cross(across);
  const vertices:number[]=[],uv:number[]=[],indices:number[]=[];
  let count=0;
  for(const t of [0,1]){
    const w=THREE.MathUtils.lerp(w0,w1,t),h=THREE.MathUtils.lerp(h0,h1,t);
    const outline=createRoundedRectShape(w,h,.005).getPoints(4);
    if(outline[0].equals(outline[outline.length-1])) outline.pop();
    count=outline.length;
    outline.forEach(({x,y},i)=>{
      const p=start.clone().lerp(end,t).addScaledVector(across,x).addScaledVector(deep,y);
      vertices.push(p.x,p.y,p.z);uv.push(t,i/count);
      if(t){const j=(i+1)%count;indices.push(i,j,j+count,i,j+count,i+count);}
    });
  }
  for(let i=1;i<count-1;i++)indices.push(0,i+1,i,count,count+i,count+i+1);
  const geo=new THREE.BufferGeometry();
  geo.setAttribute('position',new THREE.Float32BufferAttribute(vertices,3));
  geo.setAttribute('uv',new THREE.Float32BufferAttribute(uv,2));
  geo.setIndex(indices);geo.computeVertexNormals();
  return {geo,surface:'walnut'};
}
function upholstery(w:number,h:number,d:number,back=false): Piece[]{
  const geo=new RoundedBoxGeometry(w,h,d,7,Math.min(.042,h*.43,d*.43));
  const verts=geo.getAttribute('position');
  for(let i=0;i<verts.count;i++){
    const x=verts.getX(i),y=verts.getY(i),z=verts.getZ(i);
    if(back){
      verts.setX(i,x*(1-.082*(y/h+.5)));
      verts.setZ(i,z+.024*(x/(w/2))**2+.010*Math.cos(y/h*Math.PI));
    }else verts.setY(i,y+.004*Math.cos(x/w*Math.PI)*Math.cos(z/d*Math.PI));
  }
  geo.computeVertexNormals();
  const shape=createRoundedRectShape(w-.009,(back?h:d)-.009,.045);
  const loop=shape.getPoints(12);if(loop[0].equals(loop[loop.length-1]))loop.pop();
  const points=loop.map(({x,y})=>back?
    new THREE.Vector3(x*(1-.082*(y/h+.5)),y,.013+.024*(x/(w/2))**2+.010*Math.cos(y/h*Math.PI)):
    new THREE.Vector3(x,-.005,y));
  const path=new THREE.CatmullRomCurve3(points,true);
  return [{geo,surface:'linen'},{geo:new THREE.TubeGeometry(path,140,.0022,8,true),surface:'linen'}];
}
const chairZ=-.22;
const sidesOfChair=sides.map((s,i)=>part('A','chair-side-'+i,'胡桃色扶手侧架','96 × 79 cm','frame','frame-left',
  [s*.300,.40,chairZ],[s*1.29,.031,-.34],[0,0,quarter],[s*.25,.08,0],surfaceModel(()=>[
    timber([0,-.39,.385],[0,.219,.167],.028,.034,.041,.045),
    timber([0,-.39,-.542],[0,.054,-.115],.028,.032,.039,.057),
    timber([0,-.007,.236],[0,-.047,-.24],.036,.061),
    timber([0,.012,-.195],[0,.591,-.435],.035,.049,.031,.043),
    timber([0,.218,.212],[0,.254,-.306],.047,.032,.050,.033),
    ...[.385,-.542].map(z=>box(.029,.009,.034,[0,-.395,z],'rubber'))
  ])));
assemble(sidesOfChair,'侧放一对扶手架','snap','将侧架平行摆放，扶手平滑面朝外，长斜柱指向椅背。','托住扶手，将两片侧架分开。',
  '底层侧架垫纸板，保护木面。','扶手、座档与后腿构成三角支撑。',[.30,.61,chairZ+.15]);
const rails=[-.19,.207].map((z,i)=>part('B','chair-rail-'+i,'椅座横档','57 × 5 cm','rail','rail-pair',
  [0,i ? .392 : .360,chairZ+z],[0,.022,-.79-i*.075],zero,[0,.06,(i?1:-1)*.18],surfaceModel(()=>[
    box(.570,.052,.036),...sides.map(s=>box(.018,.027,.018,[s*.290,0,0]))
  ])));
assemble(rails,'接合椅座横档','snap','让横档两端的短榫同时进入侧架座档。','托起横档，从榫口退出。',
  '两端平行推入，防止榫头斜卡。','横档肩面抵住座档内面。',rails[0].assembledPos);
function bolts(code:string,key:string,positions:Vec3[],row:number,title:string){
  const ps=positions.map((p,i)=>part(code,key+'-'+i,'内六角连接螺栓','M6 × 45 mm','hardware','screw',p,
    [-.23+i*.082,.008,.93+row*.064],[0,0,quarter],[Math.sign(p[0])*.13,0,.02],
    (palette,id)=>finalizeBuiltPart(id,createHexScrewGroup(.045,palette.steel,palette.socket,palette.edge),false),
    {material:'镀锌钢',assembledRot:[0,0,Math.sign(p[0])*quarter],screwAxis:'x'}));
  assemble(ps,title,'screw','从外侧带入螺栓，再交替拧紧左右两端。','扶住横档，交替松开两端螺栓。',
    '先手旋几圈，确认螺纹平顺。','内六角扳手的短端插到底。');
}
bolts('C','chair-bolt',sides.flatMap(s=>rails.map(r=>[s*.319,r.assembledPos[1],r.assembledPos[2]] as Vec3)),0,'锁紧椅架');
const seat=part('D','seat','包边椅座','56 × 54 × 11 cm','panel','panel-wide',[0,.457,chairZ+.01],
  [-.34,.060,.09],zero,[0,.24,.12],surfaceModel(()=>upholstery(.565,.108,.537)),{material:'混纺织物、泡棉',assembledRot:[-.077,0,0]});
assemble([seat],'扶正椅架，放入坐垫','snap','抓住左右座档扶正，再将坐垫后缘推到靠背支撑前方。','握住坐垫底面，向前提起。',
  '翻正时扶住木架，避开横档接合处。','坐垫前高后低，底面贴住两根横档。');
const back=part('E','back','高背软包','56 × 64 × 10 cm','panel','panel-tall',[0,.759,chairZ-.299],
  [.32,.084,-.04],[quarter,0,0],[0,.22,-.19],surfaceModel(()=>[
    ...upholstery(.563,.64,.100,true),box(.575,.055,.025,[0,-.155,-.034])
  ]),{material:'混纺织物、泡棉与木内架',assembledRot:[-.35,0,0]});
assemble([back],'装入高背软包','slide-track','将靠背下沿插在坐垫后方，沿两侧斜柱滑入。','扶住靠背上沿，将软包沿斜柱抽出。',
  '双手分别托住左右侧边，勿拉扯滚边。','靠背弧面朝向坐垫。',[0,.87,chairZ-.33]);
bolts('F','back-bolt',sides.map(s=>[s*.318,.606,chairZ-.258]),1,'固定靠背');
const footZ=.63;
const stools=sides.map((s,i)=>part('G','stool-frame-'+i,'脚凳斜腿侧架','41 × 33 cm','frame','frame-right',
  [s*.231,.18,footZ],[s*.85,.026,.54],[0,0,quarter],[s*.17,0,.13],surfaceModel(()=>[
    ...sides.map(z=>timber([s*.012,-.174,z*.185],[0,.168,z*.117],.024,.029,.032,.038)),
    timber([0,.148,-.142],[0,.148,.142],.034,.052),
    ...sides.map(z=>box(.026,.007,.031,[s*.012,-.176,z*.185],'rubber'))
  ])));
assemble(stools,'摆放脚凳斜腿','snap','在椅前放好两片短侧架，宽脚距的一端朝下。','从脚凳两侧取走斜腿框。',
  '让四个脚端同时接触地面。','斜腿略向四角外撇。');
const stretchers=sides.map((z,i)=>part('H','stool-rail-'+i,'脚凳横档','44 cm','rail','rail-pair',[0,.318,footZ+z*.116],
  [0,.025,.53+i*.075],zero,[0,.054,z*.11],surfaceModel(()=>[box(.433,.047,.031),
    ...sides.map(s=>box(.019,.024,.016,[s*.220,0,0]))])));
assemble(stretchers,'拼合脚凳横档','snap','将两根短横档插入斜腿侧框，让四角成直角。','向两侧平移侧框，取走横档。',
  '两根横档平行入槽。','两端短榫埋入侧框。');
bolts('I','footstool-bolt',sides.flatMap(s=>sides.map(z=>[s*.249,.318,footZ+z*.116] as Vec3)),2,'锁紧脚凳框架');
const cushion=part('J','foot-cushion','脚凳软包','52 × 42 × 10 cm','panel','panel-wide',[0,.390,footZ],
  [-.34,.056,-.39],zero,[0,.19,.13],surfaceModel(()=>upholstery(.52,.100,.42)),{material:'混纺织物、泡棉'});
assemble([cushion],'装上脚凳软包','snap','将短坐垫落在脚凳框架上，沿四角轻压定位。','从两边托起脚凳软包。',
  '按压后确认四角均已坐平。','软包滚边与木框保持平行。');
const parts=entries.map(e=>e.spec);
const checklist: PrepGuide['checklist']=[...new Set(parts.map(p=>p.partCode!))].map(code=>{
  const family=parts.filter(p=>p.partCode===code), first=family[0];
  return {id:code,code,name:first.name,spec:first.dimensions,qty:family.length,partIds:family.map(p=>p.id),
    iconKind:first.iconKind!,isHardware:first.category==='hardware'};
});
export const ekenasetSetModel: FurnitureModelDefinition={
  meta:{id:'ikea-19621453',series:'EKENÄSET',cnName:'伊格塞特 高背扶手椅和脚凳',articleNumber:'196.214.53',category:'chair',categoryLabel:'扶手椅和脚凳',
    dimensions:'65 × 96 × 107 cm',subtitle:'胡桃木斜框与配套软包脚凳',materialSummary:'胡桃木色实木、织物软包与钢连接件',
    difficulty:'适中',estimatedMinutes:40,tagline:'细木扶手顺着椅背向后倾斜，前方脚凳重复了同一组外撇的腿线。',
    swatchHex:'#795c48',floorRingRadius:1.12,defaultCameraPos:[1.63,1.14,2.00],defaultCameraTarget:[0,.48,.08],
    heroCameraPos:[1.54,1.06,1.87],heroCameraTarget:[0,.49,.09],
    partCount:parts.filter(p=>p.category!=='hardware').length,hardwareCount:parts.filter(p=>p.category==='hardware').length},
  parts,steps,buildTasks,
  prepGuide:{floorSpace:'约 4 × 2.8 米，为椅架侧放和脚凳留出空间',people:'1–2 人配合扶正椅架',checklist,
    tools:[{id:'key',name:'内六角扳手',iconKind:'allen-key',required:true,workaround:'可使用相同尺寸的手动六角批头。'},
      {id:'pad',name:'防刮软垫',iconKind:'panel-wide',required:false,workaround:'可将包装纸箱摊平后垫在零件下方。'}],
    unpackCameraPos:[.11,5.2,1.45],unpackCameraTarget:[0,0,.05],
    unpackCallouts:checklist.map(item=>({id:item.id,text:item.code!,pos:parts.find(p=>p.id===item.partIds[0])!.unpackPos!,partIds:item.partIds}))},
  buildParts(){const palette=createStudioMaterialPalette(); return new Map(entries.map(({spec,make})=>[spec.id,make(palette,spec.id)]));}
};
