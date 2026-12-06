import * as T from 'three';
import { finalizeBuiltPart } from '../three/materials';
import type { BuildTask, FurnitureModelDefinition, PartSpec, PrepGuide, StepSpec, Vec3 } from '../types/furniture';

const zero: Vec3 = [0, 0, 0];
const pi = Math.PI;
const parts: PartSpec[] = [];
const steps: StepSpec[] = [];
const buildTasks: BuildTask[] = [];
type Draw = (geometry: T.BufferGeometry, material: T.MeshStandardMaterial, pos?: Vec3, rot?: Vec3) => void;
const builders = new Map<string, (draw: Draw) => void>();
const stock = new Map<string, PartSpec[]>();

function finish(color: number, roughness: number, metalness = 0) {
  return new T.MeshStandardMaterial({ color, roughness, metalness });
}

function part(code: string, id: string, category: PartSpec['category'], name: string, enName: string,
  dimensions: string, material: string, iconKind: string, pos: Vec3, rot: Vec3, explode: Vec3,
  unpackPos: Vec3, unpackRot: Vec3, make: (draw: Draw) => void) {
  const spec: PartSpec = {
    id, name, enName, partCode: code, category, dimensions, material, iconKind, assembledPos: pos,
    assembledRot: rot, explodeOffset: explode, unpackPos, unpackRot, approachOffset: [0, -.09, 0],
    specDetail: dimensions, stepIndex: -1, tip: '', disassembleTip: '',
    trayGroup: category === 'hardware' ? code : undefined,
  };
  parts.push(spec);
  builders.set(id, make);
  stock.set(code, [...stock.get(code) ?? [], spec]);
  return spec;
}

function buildParts() {
  return new Map(parts.map(p => {
    const group = new T.Group();
    const meshes: T.Mesh[] = [];
    const edges: T.LineSegments[] = [];
    builders.get(p.id)!((geo, mat, pos = zero, rot = zero) => {
      const mesh = new T.Mesh(geo, mat.clone());
      mesh.position.set(...pos);
      mesh.rotation.set(...rot);
      mesh.castShadow = mesh.receiveShadow = true;
      const edge = new T.LineSegments(new T.EdgesGeometry(geo, 35),
        new T.LineBasicMaterial({ color: 0x534332, transparent: true, opacity: .29 }));
      edge.position.copy(mesh.position);
      edge.rotation.copy(mesh.rotation);
      group.add(mesh, edge);
      meshes.push(mesh);
      edges.push(edge);
    });
    return [p.id, finalizeBuiltPart(p.id, { group, meshes, edges }, p.category === 'leg' || p.category === 'panel')];
  }));
}

function inventory() {
  return [...stock].sort(([a], [b]) => a.localeCompare(b)).map(([code, group]) => ({
    id: code, code, name: group[0].name, spec: group[0].dimensions, qty: group.length,
    iconKind: group[0].iconKind!, partIds: group.map(p => p.id), isHardware: group[0].category === 'hardware',
  }));
}

function stage(title: string, description: string, reverse: string, reverseTip: string, active: PartSpec[],
  upright: boolean, detail: Partial<StepSpec> = {}) {
  const index = steps.length;
  const ids = active.map(p => p.id);
  const needItems = inventory().flatMap(item => {
    const matches = item.partIds.filter(id => ids.includes(id));
    return matches.length ? [{ code: item.code, name: item.name, iconKind: item.iconKind, spec: item.spec,
      qty: String(matches.length), highlightPartIds: matches }] : [];
  });
  const first = active[0];
  const hardware = active.filter(p => p.category === 'hardware');
  const hardwareSummary = needItems.filter(n => stock.get(n.code)![0].category === 'hardware')
    .map(n => n.name + ' × ' + n.qty).join('、');
  steps.push({ index, title, description, tip: description, disassembleTitle: reverse,
    disassembleDescription: reverseTip, disassembleTip: reverseTip, partIds: ids, needItems, hardwareSummary,
    hardwareBadge: hardware.length ? { iconKind: hardware[0].iconKind!, count: hardware.length, label: hardwareSummary } : undefined,
    callouts: [{ id: first.id, text: first.partCode!, sub: first.name, pos: first.assembledPos, partIds: [first.id] }],
    stagePose: upright ? { pos: zero, rot: zero } : inverted,
    cameraPos: overview, cameraTarget: target, ...detail });
  active.forEach(p => {
    if (p.stepIndex < 0) Object.assign(p, { stepIndex: index, tip: description, disassembleTip: reverseTip });
  });
  return index;
}

function task(index: number, label: string, active: PartSpec[], interaction: BuildTask['interaction']) {
  buildTasks.push({ id: 'build-' + (buildTasks.length + 1), label, sublabel: steps[index].description,
    partIds: active.map(p => p.id), primaryPartId: active[0].id, interaction, guideStepIndex: index,
    needsAlignment: interaction === 'snap', hardwareHint: steps[index].hardwareSummary });
}


type P3 = T.Vector3;
const point = (p: Vec3) => new T.Vector3(...p);

// Straight stock between constant-radius bends; interpolating all control points would bow the rails.
function bentTube(nodes: Vec3[], radius: number, bend: number) {
  const points = nodes.map(point);
  const path = new T.CurvePath<P3>();
  let prev = points[0];
  for (let i = 1; i < points.length - 1; i++) {
    const current = points[i];
    const incoming = points[i-1].clone().sub(current);
    const outgoing = points[i+1].clone().sub(current);
    const inset = Math.min(bend, incoming.length()*.42, outgoing.length()*.42);
    const a = current.clone().add(incoming.setLength(inset));
    const b = current.clone().add(outgoing.setLength(inset));
    path.add(new T.LineCurve3(prev,a));
    path.add(new T.QuadraticBezierCurve3(a,current,b));
    prev = b;
  }
  path.add(new T.LineCurve3(prev,points[points.length-1]));
  return new T.TubeGeometry(path, nodes.length*26, radius, 20, false);
}

function ring(outer: number, inner: number, height: number, sides = 40, socket = false) {
  const shape = new T.Shape();
  shape.absarc(0, 0, outer, 0, 2*pi, false);
  const bore = new T.Path();
  const count = socket ? 6 : sides;
  for (let i=0; i<=count; i++) {
    const angle = -2*pi*i/count;
    const x = inner*Math.cos(angle), y = inner*Math.sin(angle);
    if (i === 0) bore.moveTo(x,y); else bore.lineTo(x,y);
  }
  shape.holes.push(bore);
  return new T.ExtrudeGeometry(shape,{depth:height,bevelEnabled:false,curveSegments:20})
    .rotateX(-pi/2).translate(0,-height/2,0);
}

function threadedShaft(draw: Draw, length: number, radius: number, metal: T.MeshStandardMaterial) {
  draw(new T.CylinderGeometry(radius*.85,radius*.85,length,18),metal,[0,length/2,0]);
  const turns = Math.round(length/.0025);
  const helix = Array.from({length:turns*12+1},(_,i)=>new T.Vector3(
    radius*Math.cos(i*pi/6),length*i/(turns*12),radius*Math.sin(i*pi/6)));
  draw(new T.TubeGeometry(new T.CatmullRomCurve3(helix),turns*12,.00045,6,false),metal);
}

function prep(floorSpace:string, tools:PrepGuide['tools'], camera:Vec3, center:Vec3):PrepGuide {
  const checklist=inventory();
  return {floorSpace,tools,people:'1 人',checklist,unpackCameraPos:camera,unpackCameraTarget:center,
    unpackCallouts:checklist.map(row=>({id:row.code,text:row.code,sub:row.name,
      pos:stock.get(row.code)![0].unpackPos!,partIds:row.partIds}))};
}

const target:Vec3 = [0,.40,0], overview:Vec3 = [.89,.86,1.18];
const inverted = {pos:[0,.82,0] as Vec3,rot:[pi,0,0] as Vec3};
const clear = new T.MeshPhysicalMaterial({color:0xd5e8ea,roughness:.085,metalness:.035,
  clearcoat:1,clearcoatRoughness:.05,ior:1.585,transparent:true,opacity:.28,depthWrite:false});
const polishedEdge = clear.clone();
polishedEdge.opacity=.57;
const chrome=finish(0xc8ced0,.19,.75), liner=finish(0x858c8c,.63);
const spine=new T.CatmullRomCurve3([
  [0,.454,.277],[0,.466,.226],[0,.454,.125],[0,.446,-.025],[0,.450,-.125],
  [0,.478,-.182],[0,.549,-.202],[0,.689,-.232],[0,.793,-.264],[0,.818,-.275],
].map(p=>new T.Vector3(...p)));
const shellOrigin:Vec3=[0,.452,0];
function skinPoint(u:number,t:number) {
  const trim=(1-Math.sqrt(1-Math.min(1,Math.abs(u))**14))*.058;
  const at=trim+(1-2*trim)*t;
  const center=spine.getPoint(at), tangent=spine.getTangent(at);
  const normal=new T.Vector3(0,-tangent.z,tangent.y).normalize();
  const waist=.272-.048*Math.exp(-((at-.56)**2)/.038)-.019*at;
  center.y -= .0117*T.MathUtils.smoothstep(at,.71,.95);
  center.x=u*waist;
  center.addScaledVector(normal,u*u*(.017+.021*at));
  return {center:center.sub(point(shellOrigin)),normal};
}
// Two continuous skins and a polished perimeter give the clear molded sheet a visible edge.
function shellGeometry() {
  const rows=72, cols=52, vertices:number[]=[], indices:number[]=[], uv:number[]=[];
  const skinSize=(rows+1)*(cols+1);
  for (const side of [1,-1]) for(let r=0;r<=rows;r++) for(let c=0;c<=cols;c++) {
    const {center,normal}=skinPoint(2*c/cols-1,r/rows);
    vertices.push(...center.addScaledVector(normal,side*.0025).toArray());uv.push(c/cols,r/rows);
    if(r && c){
      const k=(side===1?0:skinSize)+r*(cols+1)+c;
      const tri=[k-cols-2,k-cols-1,k,k-cols-2,k,k-1];
      indices.push(...(side===1?tri:tri.reverse()));
    }
  }
  const perimeter:number[]=[];
  for(let c=0;c<cols;c++)perimeter.push(c);
  for(let r=0;r<rows;r++)perimeter.push(r*(cols+1)+cols);
  for(let c=cols;c>0;c--)perimeter.push(rows*(cols+1)+c);
  for(let r=rows;r>0;r--)perimeter.push(r*(cols+1));
  perimeter.forEach((a,i)=>{
    const b=perimeter[(i+1)%perimeter.length];
    indices.push(a,a+skinSize,b+skinSize,a,b+skinSize,b);
  });
  const geometry=new T.BufferGeometry();
  geometry.setAttribute('position',new T.Float32BufferAttribute(vertices,3));
  geometry.setAttribute('uv',new T.Float32BufferAttribute(uv,2));
  geometry.setIndex(indices);geometry.computeVertexNormals();
  return {geometry,rim:perimeter.map(i=>new T.Vector3().fromArray(vertices,3*i))};
}
const mounts = [[-.64,.19],[.64,.19],[-.72,.53],[.72,.53]].map(([u,t])=>{
  const {center}=skinPoint(u,t);
  return center.add(point(shellOrigin)).toArray() as Vec3;
});
const shell=part('A','seat-shell','panel','透明一体座背壳','Clear seat shell','约 54 × 56 cm','聚碳酸酯','armchair',
  shellOrigin,zero,[0,.22,.05],[-.36,.024,0],zero,draw=>{
    const {geometry,rim}=shellGeometry();
    draw(geometry,clear);
    draw(new T.TubeGeometry(new T.CatmullRomCurve3(rim,true),240,.0016,8,true),polishedEdge);
    for(const [x,y,z] of mounts){
      draw(ring(.013,.0035,.012),polishedEdge,[x,y-shellOrigin[1]-.007,z]);
      draw(ring(.0058,.003,.009),chrome,[x,y-shellOrigin[1]-.008,z]);
    }
  });
const railX=.242, railY=.0155, tubeRadius=.0115;
const frameOrigin:Vec3=[0,.20,0];
const frame=part('B','cantilever','frame','镀铬悬臂钢管架','Chrome cantilever base','55 × 51 × 44 cm','镀铬钢','rail-pair',
  frameOrigin,zero,[0,-.16,-.10],[.34,.198,0],zero,draw=>{
    const nodes:Vec3[]=[
      [-.202,.417,-.168],[-.218,.439,.193],[-.218,.418,.218],[-railX,railY,.205],[-railX,railY,-.252],
      [railX,railY,-.252],[railX,railY,.205],[.218,.418,.218],[.218,.439,.193],[.202,.417,-.168],
    ];
    draw(bentTube(nodes.map(([x,y,z])=>[x,y-frameOrigin[1],z]),tubeRadius,.046),chrome);
    for(const [x,y,z] of mounts){
      const rail=Math.sign(x)*(.202+.016*(z+.168)/.361);
      const tab=new T.Shape();
      const width=Math.abs(rail-x)+.010, s=Math.sign(x);
      tab.moveTo(-.012,-.013);tab.lineTo(width,-.013);tab.lineTo(width,.013);
      tab.lineTo(-.012,.013);tab.quadraticCurveTo(-.020,0,-.012,-.013);
      const hole=new T.Path();hole.absarc(0,0,.004,0,2*pi,true);tab.holes.push(hole);
      const plate=new T.ExtrudeGeometry(tab,{depth:.004,bevelEnabled:false}).rotateX(-pi/2);
      if(s<0)plate.rotateY(pi);
      draw(plate,chrome,[x,y-frameOrigin[1]-.017,z]);
      draw(new T.CylinderGeometry(.010,.009,.014,24),chrome,[rail,y-frameOrigin[1]-.021,z]);
    }
  });
const washers:PartSpec[]=[],bolts:PartSpec[]=[],pads:PartSpec[]=[];
for(const [i,[x,y,z]] of mounts.entries()){
  washers.push(part('C','washer-'+i,'hardware','镀铬平垫片','Chrome washer','Ø16 × 1.5 mm','镀铬钢','cam-lock',
    [x,y-.01775,z],zero,[Math.sign(x)*.04,-.24,Math.sign(z)*.05],[-.13+i*.05,.001,.53],zero,
    draw=>draw(ring(.008,.0036,.0015),chrome)));
  const bolt=part('D','bolt-'+i,'hardware','内六角固定螺栓','Socket bolt','M6 × 14 mm','镀铬钢','bolt',
    [x,y-.0185,z],zero,[Math.sign(x)*.08,-.30,Math.sign(z)*.09],[-.13+i*.05,.007,.49],[pi/2,0,0],draw=>{
      draw(ring(.006,.0026,.004,32,true),chrome,[0,-.002,0]);
      draw(new T.CylinderGeometry(.003,.003,.0007,16),liner,[0,-.0003,0]);
      threadedShaft(draw,.014,.003,chrome);
    });
  bolt.screwAxis='y';bolts.push(bolt);
  const px=Math.sign(x)*railX,pz=i<2?.137:-.181;
  pads.push(part('E','glide-'+i,'hardware','透明卡扣防滑脚垫','Clear clip-on glide','66 × 40 × 23 mm','透明弹性体','panel',
    [px,railY,pz],zero,[Math.sign(x)*.11,-.12,Math.sign(z)*.06],[.18+i*.084,.017,.53],zero,draw=>{
      const shoe=new T.Shape();
      shoe.moveTo(-.033,-railY);shoe.lineTo(.033,-railY);shoe.quadraticCurveTo(.031,-.006,.017,.004);
      shoe.lineTo(.009,.007);shoe.absarc(0,0,.01145,.66,pi-.66,true);
      shoe.lineTo(-.017,.004);shoe.quadraticCurveTo(-.031,-.006,-.033,-railY);
      draw(new T.ExtrudeGeometry(shoe,{depth:.038,bevelEnabled:true,bevelSegments:2,bevelSize:.0005,bevelThickness:.0007})
        .translate(0,.0005,-.019),polishedEdge);
    }));
}
shell.approachOffset=[0,-.13,0];
const set=stage('倒置透明座壳','用厚毯包住椅背上沿，让座面倒扣在稳固的软垫支撑上，露出四个嵌件。',
  '收好透明座壳','握住座壳两侧翻正，以软布包住边缘。',[shell],false,
  {caution:{icon:'protect',text:'避免让薄椅背独自承重，先支稳座面。'}});
task(set,'放稳透明座壳',[shell],'snap');
const fit=stage('对齐悬臂架','将圆管的回弯朝向座面前缘，四个焊接支耳对准座壳嵌件。',
  '抬走悬臂架','用手托住两侧钢管，将支耳垂直移离嵌件。',[frame],false,
  {callouts:[{id:'tab',text:'B',sub:'支耳圆孔',pos:mounts[0],partIds:[frame.id]}]});
task(fit,'落下整副钢架',[frame],'snap');
const shim=stage('放入四片平垫','每个支耳放一片垫片，中心孔对准内螺纹。',
  '收起垫片','从支耳上逐片取走垫片。',washers,false);
for(const [i,pair] of [washers.slice(0,2),washers.slice(2)].entries())task(shim,['放好前侧垫片','放好后侧垫片'][i],pair,'snap');
const fix=stage('对角旋紧四个连接点','用手将四颗螺栓带入螺纹，再用内六角扳手对角轮流拧紧。',
  '对角退出螺栓','托住钢架，对角分次松开后取下螺栓。',bolts,false,
  {usesAllenKey:true,loupe:{kind:'cam-bolt',anchorPos:bolts[0].assembledPos,caption:'垫片夹在螺栓头与支耳间'},
   caution:{icon:'align',text:'垫片贴平后停手，避免挤压透明座壳。'}});
for(const i of [0,3,1,2])task(fix,'紧固'+['左前','右前','左后','右后'][i]+'螺栓',[bolts[i]],'screw');
const clip=stage('扣合透明脚垫','将开口对准着地管段，两侧卡唇同时压过钢管，平面朝向地板。',
  '卸下透明脚垫','拨开脚垫卡唇，从圆管侧面退出。',pads,false,
  {loupe:{kind:'shelf-pin',anchorPos:pads[0].assembledPos,caption:'卡唇跨过管径最宽处'}});
for(const [i,pair] of [pads.slice(0,2),pads.slice(2)].entries())task(clip,['扣上前侧脚垫','扣上后侧脚垫'][i],pair,'click-latch');
stage('翻正落地','双手托住座壳和钢架翻正，轻压座面，确认四个接地点稳定。','倒置椅身','在座面下垫好软支撑，再缓慢翻转椅身。',[frame],true);
export const tobiasModel:FurnitureModelDefinition={
  meta:{id:'tobias',series:'TOBIAS',cnName:'托亚斯 透明椅',articleNumber:'603.496.72',category:'chair',categoryLabel:'餐椅',
    dimensions:'55 × 56 × 82 cm',subtitle:'透明座壳与镀铬悬臂架',materialSummary:'聚碳酸酯、镀铬钢与透明弹性脚垫',
    difficulty:'轻松',estimatedMinutes:15,partCount:2,hardwareCount:12,tagline:'一片透明座壳沿腰部弯起，流畅的镀铬管架透过座面可见。',
    swatchHex:'#B0B6B7',floorRingRadius:.43,defaultCameraPos:overview,defaultCameraTarget:target,
    heroCameraPos:[.82,.74,1.09],heroCameraTarget:target},parts,steps,buildTasks,buildParts,
  prepGuide:prep('留出 140 × 120 cm，铺厚毯并准备座面支撑。',
    [{id:'hex',name:'内六角扳手',iconKind:'allen-key',required:true,workaround:'可用尺寸匹配的手动内六角批头。'}],[1.0,1.5,1.55],[0,.18,.08]),
};
