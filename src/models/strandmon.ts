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
  return [...stock].map(([code, group]) => ({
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

const overview: Vec3 = [1.43, 1.2, 1.77], target: Vec3 = [0,.49,0];
const inverted = { pos: [0,1.01,0] as Vec3, rot: [pi,0,0] as Vec3 };
const mustard = finish(0xc39836,.97), cord = finish(0xa98231,.96), button = finish(0xb48a31,.96);
const wood = finish(0x503424,.59), metal = finish(0xaeaba0,.42,.64), glide = finish(0x514b40,.93);
const weave = new Uint8Array(32*32*4);
for(let y=0;y<32;y++) for(let x=0;x<32;x++){
  const shade = 218 + Math.round(14*Math.cos(x*pi/2)+12*Math.cos(y*pi/4 + Math.floor(x/2)*pi));
  weave.set([shade,shade,shade,255],4*(32*y+x));
}
const textile = new T.DataTexture(weave,32,32);
textile.wrapS = textile.wrapT = T.RepeatWrapping;
textile.repeat.set(16,16);
textile.magFilter = T.LinearFilter;
textile.minFilter = T.LinearMipmapLinearFilter;
textile.generateMipmaps = true;
textile.needsUpdate = true;
mustard.map = cord.map = button.map = textile;

type Point = T.Vector3;
function pipe(points: Point[], radius: number, closed = false) {
  return new T.TubeGeometry(new T.CatmullRomCurve3(points,closed), closed ? 96 : 64,radius,8,closed);
}
// Subdivided padding keeps the broad upholstery faces deformable, including the fabric drawn into each button.
function padding(w:number,h:number,d:number,r:number, sculpt?: (v:Point) => void) {
  const g = new T.BoxGeometry(w,h,d,48,48,12), attr = g.attributes.position;
  const extent = new T.Vector3(w/2-r,h/2-r,d/2-r);
  const low = extent.clone().negate(), v = new T.Vector3(), core = new T.Vector3();
  for(let n=0;n<attr.count;n++) {
    v.fromBufferAttribute(attr,n);
    core.copy(v).clamp(low,extent);
    v.sub(core).setLength(r).add(core);
    sculpt?.(v);
    attr.setXYZ(n,v.x,v.y,v.z);
  }
  g.computeVertexNormals();
  return g;
}
type Section = [number, number, number, number, number]; // height, center x/z, x/z radii
function upholsteredLoft(sections:Section[]) {
  const positions:number[]=[], uv:number[]=[], indices:number[]=[];
  const slices=48;
  for(const [i,[y,x,z,rx,rz]] of sections.entries()){
    for(let j=0;j<=slices;j++){
      const a=2*pi*j/slices;
      positions.push(x+rx*Math.cos(a),y,z+rz*Math.sin(a)); uv.push(j/slices,i/(sections.length-1));
      if(i && j){
        const k=i*(slices+1)+j;
        indices.push(k-slices-2,k-1,k,k-slices-2,k,k-slices-1);
      }
    }
  }
  const g=new T.BufferGeometry();
  g.setAttribute('position',new T.Float32BufferAttribute(positions,3));g.setAttribute('uv',new T.Float32BufferAttribute(uv,2));
  g.setIndex(indices);g.computeVertexNormals();return g;
}
const tufts = [[-.152,.75],[0,.75],[.152,.75],[-.083,.876],[.083,.876]];
const backZ = (x:number,y:number) => -.2912-(y-.40)*.22+.065*(x/.30)**2;
function pinch(x:number,y:number) {
  return tufts.reduce((sum,[bx,by])=>sum+.022*Math.exp(-((x-bx)**2/.00038+(y-by)**2/.00053)),0);
}
function shell(draw: Draw) {
  draw(padding(.745,.234,.85,.07),mustard,[0,.285,.002]);
  for (const x of [-.295, .295]) for (const z of [-.306, .306]) {
    draw(new T.CylinderGeometry(.028, .026, .009, 28), wood, [x, .1705, z]);
    draw(new T.TorusGeometry(.006, .0015, 6, 20), metal, [x, .1658, z], [pi/2, 0, 0]);
  }
  draw(padding(.607,.626,.138,.063,v=>{
    const y=v.y+.697;
    const front=T.MathUtils.smoothstep(v.z,-.02,.058);
    v.z+=backZ(v.x,y)-pinch(v.x,y)*front;
    v.y=y-.024*(Math.abs(v.x)/.3035)**3;
  }),mustard);
  for(const [x,y] of tufts) draw(new T.SphereGeometry(1,18,12).scale(.010,.010,.005),button,[x,y,backZ(x,y)+.069-pinch(x,y)+.002]);
  for(const side of [-1,1]){
    const wing: Section[] = [
      [.425,.283,-.194,.002,.01],[.45,.286,-.19,.055,.096],[.60,.302,-.207,.061,.138],
      [.73,.313,-.234,.058,.161],[.83,.318,-.259,.053,.164],[.90,.314,-.295,.048,.148],
      [.951,.30,-.33,.041,.114],[.977,.287,-.359,.031,.079],[.988,.273,-.374,.014,.043],
      [.989,.268,-.38,.001,.002],
    ];
    draw(upholsteredLoft(wing.map(([y,x,z,rx,rz])=>[y,x*side,z,rx,rz])),mustard);
    draw(pipe(wing.slice(1,-1).map(([y,x,z,rx,rz])=>new T.Vector3(side*(x+.33*rx),y,z+.944*rz)),.0022),cord);
    // Each arm grows from the apron into an outward-facing roll, with a welt on the front cap.
    draw(padding(.125,.286,.674,.058,v=>{
      v.x+=side*(.319+.020*(v.y/.143));
      v.y+=.424+.028*((.337-v.z)/.674)**2;
      v.z+=.069;
    }),mustard);
    draw(padding(.15,.144,.69,.068,v=>{
      v.x+=side*(.333+.002*Math.sin(v.z*8));
      v.y+=.551+.039*((.345-v.z)/.69)**2;
      v.z+=.114;
    }),mustard);
    const rollPoints=Array.from({length:28},(_,n)=>{
      const a=n*2*pi/28;
      return new T.Vector3(side*(.333+.058*Math.cos(a)),.550+.054*Math.sin(a),.436);
    });
    draw(pipe(rollPoints,.0027,true),cord);
  }
}
const body=part('A','shell','frame','护翼软包椅身','Wingback shell','820 × 约 870 × 842 mm','芥末黄织物、木框架','armchair',
  [0,.168,0],zero,[0,.07,-.2],[-.36,.003,0],zero,
  draw=>shell((geo,mat,pos=zero,rot=zero)=>draw(geo,mat,[pos[0],pos[1]-.168,pos[2]],rot)));
const cushion=part('B','cushion','panel','滚边可拆座垫','Loose seat cushion','556 × 610 × 120 mm','织物、泡棉','panel',
  [0,.437,.172],zero,[0,.38,.26],[.53,.065,.05],zero,draw=>{
    draw(padding(.556,.120,.61,.052,v=>{
      v.y+=.009*(1-(v.x/.278)**2)*(1-(v.z/.305)**2)*Math.sign(v.y);
    }),mustard);
    for(const y of [-.039,.039]){
      const points:Point[]=[];
      for(const [cx,cz,angle] of [[.22,.247,0],[-.22,.247,pi/2],[-.22,-.247,pi],[.22,-.247,1.5*pi]]){
        for(let j=0;j<=8;j++){
          const a=angle+j*pi/16;
          points.push(new T.Vector3(cx+.055*Math.cos(a),y,cz+.055*Math.sin(a)));
        }
      }
      draw(pipe(points,.0026,true),cord);
    }
  });
cushion.approachOffset=[0,.17,.04];
const legs:PartSpec[]=[], studs:PartSpec[]=[], washers:PartSpec[]=[], pads:PartSpec[]=[];
for(const [i,[sx,sz]] of [[-1,1],[1,1],[-1,-1],[1,-1]].entries()){
  const base=new T.Vector3(sx*.323,.006,sz*.337),mount=new T.Vector3(sx*.295,.166,sz*.306);
  const axis=mount.clone().sub(base).normalize(), length=base.distanceTo(mount);
  const orientation=new T.Euler().setFromQuaternion(new T.Quaternion().setFromUnitVectors(new T.Vector3(0,1,0),axis));
  const rot:Vec3=[orientation.x,orientation.y,orientation.z];
  const mid=base.clone().lerp(mount,.5);
  const leg=part('C','leg-'+i,'leg','车削锥形椅脚','Turned tapered leg','Ø49 × 165 mm','深棕色实木','leg',
    mid.toArray(),rot,[sx*.20,-.16,sz*.14],[.28+i*.105,.029,-.42],[pi/2,0,0],draw=>{
      const profile=[[.001,0],[.0145,0],[.016,.014],[.017,.075],[.022,.76],[.024,.83],[.023,.87],[.021,.89],[.024,.92],[.0245,.98],[.023,1],[.005,1]];
      draw(new T.LatheGeometry(profile.map(([r,t])=>new T.Vector2(r,length*(t-.5))),36),wood);
    });
  legs.push(leg);leg.screwAxis='y';
  const stud=part('D','stud-'+i,'hardware','双头螺杆','Hanger bolt','M8 × 46 mm','镀锌钢','bolt',
    mount.toArray(),rot,[sx*.12,-.084,sz*.085],[.29+i*.07,.006,-.58],[pi/2,0,0],draw=>{
      draw(new T.CylinderGeometry(.0035,.003,.043,18),metal);
      for(const sign of [-1,1]){
        const points=Array.from({length:85},(_,n)=>new T.Vector3(.0035*Math.cos(n*pi/6),sign*(.004+n*.00022),.0035*Math.sin(n*pi/6)));
        draw(new T.TubeGeometry(new T.CatmullRomCurve3(points),84,.00065,5,false),metal);
      }
    });
  studs.push(stud);stud.screwAxis='y';
  washers.push(part('E','washer-'+i,'hardware','钢垫片','Steel washer','Ø28 × 2 mm','钢','cam-lock',
    mount.clone().addScaledVector(axis,.001).toArray(),rot,[sx*.15,-.115,sz*.1],[.29+i*.07,.002,-.66],zero,draw=>{
      const ring=new T.Shape();ring.absarc(0,0,.014,0,2*pi,false);
      const bore=new T.Path();bore.absarc(0,0,.0043,0,2*pi,true);ring.holes.push(bore);
      draw(new T.ExtrudeGeometry(ring,{depth:.002,bevelEnabled:false}).rotateX(-pi/2),metal,[0,-.001,0]);
    }));
  pads.push(part('F','glide-'+i,'hardware','防滑脚垫','Non-slip foot pad','Ø30 × 6 mm','耐磨橡胶','panel',
    [base.x,.003,base.z],zero,[sx*.22,-.24,sz*.2],[.29+i*.07,.003,-.74],zero,draw=>{
      draw(new T.CylinderGeometry(.015,.014,.006,28),glide);
      draw(new T.CylinderGeometry(.0035,.0035,.008,14),glide,[0,.006,0]);
    }));
}

const lay=stage('垫好椅身，露出底座','两人托住木框翻转椅身，在靠背及扶手下垫实折好的厚毯，露出四个椅脚安装位。',
  '包好软包椅身','两人扶稳椅身翻正，用软布包住护翼和扶手。',[body],false,
  {caution:{icon:'two-people',text:'两人始终扶稳椅身，避免护翼顶端单独受力。'}});
task(lay,'放稳椅身',[body],'snap');
const fasten=stage('旋入四根双头螺杆','将螺杆的细牙端拧入底座内的螺纹套，四处保留相同的外露长度。',
  '退出双头螺杆','夹住无螺纹中段慢慢旋出，将四根杆一起收存。',studs,false,
  {loupe:{kind:'cam-bolt',anchorPos:studs[0].assembledPos,caption:'细牙端旋进底座螺纹套'}});
for(const pair of [studs.slice(0,2),studs.slice(2)])task(fasten,'旋入'+(pair[0]===studs[0]?'前':'后')+'侧两根螺杆',pair,'screw');
const washerStep=stage('套上钢垫片','每根外露螺杆套入一片垫片，让垫片贴在底座上。','收起钢垫片','先取下椅脚，再从螺杆上滑出垫片。',washers,false);
task(washerStep,'套入四片垫片',washers,'snap');
const feet=stage('将车削椅脚旋紧','托住椅脚，从粗端的导孔沿螺杆轴线手旋。四条腿的肩口应贴紧垫片。',
  '旋下四条实木脚','扶住底座，沿各腿轴线向反方向转动椅脚。',legs,false,
  {loupe:{kind:'cam-bolt',anchorPos:washers[0].assembledPos,caption:'肩口与钢垫片之间不留缝隙'}});
legs.forEach((leg,i)=>task(feet,'旋紧'+['左前','右前','左后','右后'][i]+'椅脚',[leg],'screw'));
const protect=stage('压入防滑脚垫','将脚垫的定位凸点压进椅脚底孔，沿圆周按平边缘。',
  '取下防滑脚垫','从脚垫边缘轻轻撬起，收好四枚脚垫。',pads,false);
task(protect,'压紧四只防滑脚垫',pads,'click-latch');
const sit=stage('翻正椅身，嵌入座垫','两人抬起底框翻正，让四脚同时落地。把座垫后缘塞到靠背下，再按平前沿。',
  '提起座垫','从前缘托起座垫并向前抽出，给翻转椅身留出空间。',[cushion],true,
  {caution:{icon:'two-people',text:'抬底框翻正，椅脚悬空时避免侧向受力。'}});
task(sit,'嵌入滚边座垫',[cushion],'snap');

const prepGuide:PrepGuide={
  floorSpace:'清出 200 × 180 cm，给椅背翻转留出空间。',people:'2 人翻转椅身',
  tools:[{id:'blanket',name:'厚搬家毯',iconKind:'panel',required:true,workaround:'可折叠旧被褥，用来承托靠背与扶手。'}],
  checklist:inventory(),unpackCameraPos:[1.45,2.15,1.97],unpackCameraTarget:[0,.22,-.12],
  unpackCallouts:inventory().map(item=>({id:item.id,text:item.code,sub:item.name,pos:stock.get(item.code)![0].unpackPos!,partIds:item.partIds})),
};
export const strandmonModel:FurnitureModelDefinition={
  meta:{id:'strandmon',series:'STRANDMON',cnName:'斯佳蒙 靠背椅',articleNumber:'206.131.69',category:'chair',categoryLabel:'扶手椅',
    subtitle:'芥末黄高背翼椅',dimensions:'82 × 96 × 101 cm',materialSummary:'织物软包、泡棉、车削实木椅脚',
    difficulty:'轻松',estimatedMinutes:20,partCount:6,hardwareCount:12,swatchHex:'#C39836',floorRingRadius:.7,
    tagline:'弧形护翼围住高背，五处包布纽扣收出柔软的弧面。',defaultCameraPos:overview,defaultCameraTarget:target,
    heroCameraPos:[1.24,.99,1.65],heroCameraTarget:target},
  parts,steps,buildTasks,prepGuide,buildParts,
};
