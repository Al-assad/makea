import * as T from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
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


function rounded(w:number,h:number,d:number,r:number) {
  return new RoundedBoxGeometry(w,h,d,5,r);
}
const silver=finish(0xb9bdbe,.31,.68), recess=finish(0x383b3c,.73);
function screw(code:string,id:string,pos:Vec3,rot:Vec3,explode:Vec3,flat:Vec3,length:number) {
  const p=part(code,id,'hardware','内六角固定螺栓','Socket head bolt','M6 × '+Math.round(length*1000)+' mm','镀锌钢','bolt',
    pos,rot,explode,flat,[pi/2,0,0],draw=>{
      draw(ring(.0064,.0028,.004,32,true),silver,[0,-.002,0]);
      draw(new T.CylinderGeometry(.0032,.0032,.0008,16),recess,[0,-.0006,0]);
      draw(ring(.009,.0032,.0012),silver,[0,.0006,0]);
      threadedShaft(draw,length,.003,silver);
    });
  p.screwAxis='y';
  p.approachOffset=new T.Vector3(0,-.07,0).applyEuler(new T.Euler(...rot)).toArray();
  return p;
}
function tube(points:Vec3[],radius:number,closed=false) {
  return new T.TubeGeometry(new T.CatmullRomCurve3(points.map(point),closed),closed?120:84,radius,12,closed);
}
const allen={id:'key',name:'内六角扳手',iconKind:'allen-key',required:true,workaround:'可用匹配螺栓内孔的手动内六角批头。'};

const target:Vec3=[0,.35,0],overview:Vec3=[1.22,.94,1.57];
const inverted={pos:[0,.43,0] as Vec3,rot:[0,0,pi/2] as Vec3};
const enamel=finish(0x424443,.35,.42),rubber=finish(0x44423d,.89), web=finish(0x6f654e,.97);
const cloth=finish(0xffffff,.96), piping=finish(0xc58e27,.94);
cloth.vertexColors=true;
const frameX=.414, railEnds:Vec3[]=[[0,.211,.262],[0,.184,-.155],[0,.535,-.316]];
const railNames=['前承托横管','后承托横管','靠背横管'];
const sides:PartSpec[]=[], rails:PartSpec[]=[], bolts:PartSpec[][]=[], caps:PartSpec[]=[];
for(const [i,s] of [-1,1].entries()){
  const side=part(i===0?'A':'B',i===0?'left-loop':'right-loop','frame',i===0?'左侧连续管架':'右侧连续管架',
    i===0?'Left tubular loop':'Right tubular loop','约 710 × 550 mm','深灰粉末涂层钢','rail-pair',
    [s*frameX,.25,0],zero,[s*.22,.05,.04],[i===0?-.79:.79,.035,-.17],[0,0,pi/2],draw=>{
      // The tube turns up at the rear to support the low back, then descends into the exposed arm.
      const loop:Vec3[]=[[0,-.232,.276],[0,-.232,-.248],[0,-.216,-.284],[0,.225,-.292],
        [0,.295,-.259],[0,.300,-.203],[0,.196,-.137],[0,.166,.068],[0,.161,.203],
        [0,.140,.244],[0,.112,.259],[0,-.166,.300],[0,-.217,.302],[0,-.232,.276]];
      draw(bentTube(loop.map(([x,y,z])=>[x,y,z-.05*T.MathUtils.smoothstep(y,.12,.28)*T.MathUtils.smoothstep(-z,.10,.24)]),.0135,.046),enamel);
      for(const [,y,z] of railEnds){
        // Short receivers bridge the side loops to each transverse support.
        const nearZ=y>.5?-.314:z>0?.277:-.291;
        draw(bentTube([[0,y-.25,nearZ],[-s*.011,y-.25,(nearZ+z)/2],[-s*.018,y-.25,z]],.011,.008),enamel);
        draw(ring(.015,.0034,.034).rotateZ(pi/2),enamel,[-s*.006,y-.25,z]);
      }
    });
  sides.push(side);
}
for(const [i,[,y,z]] of railEnds.entries()){
  const rail=part(String.fromCharCode(67+i),'crossbar-'+i,'rail',railNames[i],['Front stretcher','Rear stretcher','Back stretcher'][i],
    '786 × Ø25 mm','深灰涂层钢','rail-pair',[0,y,z],zero,[0,.10+i*.06,z*.50],[0,.015,-.62-i*.063],zero,draw=>{
      draw(new T.CylinderGeometry(.0125,.0125,.784,28,1,true).rotateZ(pi/2),enamel);
      for(const s of [-1,1])draw(ring(.0124,.0031,.014).rotateZ(pi/2),silver,[s*.386,0,0]);
    });rails.push(rail);
  bolts.push([-1,1].map((s,j)=>screw('F','rail-bolt-'+i+'-'+j,[s*.425,y,z],[0,0,s*pi/2],[s*.20,.04,z*.35],
    [-.19+(i*2+j)*.052,.009,.95],.041)));
}
const straps:PartSpec[]=[];
for(let i=0;i<6;i++){
  const x=(i-2.5)*.119;
  straps.push(part('G','webbing-'+i,'rail','弹性支撑带','Elastic webbing','约 435 × 70 mm','编织弹性带','rail-pair',
    [x,.20,.0535],zero,[x*.22,.21,.07],[-.42+i*.146,.032,.65],zero,draw=>{
      const distance=Math.hypot(.262+.155,.211-.184);
      const slope=-Math.atan2(.027,.417);
      // Closed belt section wraps around both cylindrical stretchers.
      const belt=new T.Shape();
      belt.moveTo(-distance/2,.015);
      belt.quadraticCurveTo(0,-.004,distance/2,.015);
      belt.absarc(distance/2,0,.015,pi/2,-pi/2,true);
      belt.quadraticCurveTo(0,-.032,-distance/2,-.015);
      belt.absarc(-distance/2,0,.015,-pi/2,pi/2,true);
      const bore=new T.Path();bore.moveTo(-distance/2,.0125);
      bore.absarc(-distance/2,0,.0125,pi/2,3*pi/2,false);
      bore.quadraticCurveTo(0,-.029,distance/2,-.0125);
      bore.absarc(distance/2,0,.0125,-pi/2,pi/2,false);
      bore.quadraticCurveTo(0,-.006,-distance/2,.0125);belt.holes.push(bore);
      const strip=new T.ExtrudeGeometry(belt,{depth:.070,curveSegments:14,bevelEnabled:false});
      strip.translate(0,0,-.035).rotateY(-pi/2).rotateX(slope);
      draw(strip,web,[0,-.0025,0]);
      draw(rounded(.073,.006,.022,.002),rubber,[0,-.018,-.145],[slope,0,0]);
    }));
}
for(const [i,s] of [-1,1].entries())for(const [j,z] of [-.189,.222].entries()){
  caps.push(part('H','glide-'+i+'-'+j,'hardware','防滑管脚套','Tube glide','48 × 32 × 25 mm','耐磨橡胶','panel',
    [s*frameX,.018,z],zero,[s*.09,-.13,z*.45],[.16+(i*2+j)*.07,.018,.95],zero,draw=>{
      const shape=new T.Shape();shape.moveTo(-.016,-.018);shape.lineTo(.016,-.018);
      shape.quadraticCurveTo(.017,-.005,.012,.009);shape.lineTo(.010,.009);
      shape.absarc(0,0,.0134,.72,pi-.72,true);shape.lineTo(-.012,.009);shape.quadraticCurveTo(-.017,-.005,-.016,-.018);
      draw(new T.ExtrudeGeometry(shape,{depth:.048,curveSegments:16,bevelEnabled:false}).translate(0,0,-.024),rubber);
    }));
}

// Cross sections follow the seat into the upright back. A fixed textile coordinate keeps the stripes
// continuous over the bend and aligned with the independently padded side bolsters.
const yellow=new T.Color(0xeebe40), light=new T.Color(0xffdc6d),gold=new T.Color(0xe5ad30);
function stripe(x:number) {
  const phase=((x+.40)/.096%1+1)%1;
  return phase<.46?yellow:phase<.53?gold:light;
}
type Slice=[number,number,number,number]; // height, fore/aft, half-width and loft
function upholstered(slices:Slice[], offsetX:number, stripeOrigin:number) {
  const track=new T.CatmullRomCurve3(slices.map(([y,z])=>new T.Vector3(0,y,z)));
  const widths=new T.CatmullRomCurve3(slices.map(([, ,w,h],i)=>new T.Vector3(i,w,h)));
  const verts:number[]=[],colors:number[]=[],idx:number[]=[];
  const across=200,rows=64;
  for(let j=0;j<=rows;j++){
    const t=j/rows, c=track.getPoint(t),dir=track.getTangent(t),size=widths.getPoint(t);
    for(let i=0;i<=across;i++){
      const a=2*pi*i/across;
      const sc=Math.cos(a),sn=Math.sin(a);
      const x=Math.sign(sc)*Math.abs(sc)**.75*size.y;
      const p=Math.sign(sn)*Math.abs(sn)**.48*size.z;
      verts.push(x+offsetX,c.y-dir.z*p,c.z+dir.y*p);
      const color=stripe(x+stripeOrigin);colors.push(color.r,color.g,color.b);
      if(j&&i){const k=j*(across+1)+i;idx.push(k-across-2,k-1,k,k-across-2,k,k-across-1);}
    }
  }
  const geo=new T.BufferGeometry();geo.setAttribute('position',new T.Float32BufferAttribute(verts,3));
  geo.setAttribute('color',new T.Float32BufferAttribute(colors,3));geo.setIndex(idx);geo.computeVertexNormals();
  return geo;
}
cloth.side=T.DoubleSide;
const cushion=part('I','stripe-upholstery','panel','宽条纹连体软垫','Striped seat and back cushion','约 830 × 810 × 470 mm',
  '织物、弹性泡棉','armchair',[0,.20,0],zero,[0,.32,.16],[0,.031,-.05],zero,draw=>{
    const center:Slice[]=[[.080,.404,.006,.002],[.084,.393,.282,.031],[.083,.343,.347,.070],
      [.071,.25,.356,.085],[.061,.086,.350,.081],[.065,-.065,.334,.077],
      [.084,-.145,.332,.071],[.133,-.194,.345,.079],[.235,-.226,.367,.088],
      [.338,-.257,.378,.090],[.413,-.282,.365,.075],[.459,-.293,.293,.041],
      [.475,-.298,.137,.014],[.477,-.299,.004,.001]];
    for (const row of center) row[1] -= .0504*T.MathUtils.smoothstep(row[0],.09,.325);
    draw(upholstered(center,0,0),cloth);
    for(const s of [-1,1]){
      const flank:Slice[]=[[.121,.322,.003,.003],[.138,.302,.056,.061],[.164,.255,.078,.085],
        [.177,.105,.082,.090],[.191,-.044,.081,.086],[.216,-.155,.075,.073],
        [.235,-.210,.048,.048],[.234,-.226,.002,.002]];
      draw(upholstered(flank,s*.333,s*.333),cloth);
      draw(tube(center.slice(1,-1).map(([y,z,w])=>[s*w,y,z]),.0024),piping);
      draw(rounded(.038,.006,.124,.003),web,[s*.213,.001,-.102]);
    }
  });

const a=stage('侧放左管架','在厚毯上放稳左架，让三个接管口向上。','收起左管架','握住两处弯管翻平，再包住漆面。',[sides[0]],false,
  {caution:{icon:'protect',text:'用软毯垫住外侧钢管，避免漆面擦伤。'}});
task(a,'放好左侧连续管架',[sides[0]],'snap');
const b=stage('插入三根横管','从左架三个接口垂直落入前、后承托管和靠背横管，螺纹嵌件朝外。','取出三根横管','沿接口轴线依次抽出横管。',rails,false,
  {callouts:rails.map(p=>({id:p.id,text:p.partCode!,sub:p.name,pos:p.assembledPos,partIds:[p.id]}))});
rails.forEach(p=>p.approachOffset=[.14,0,0]);
task(b,'插入座下两根承托管',rails.slice(0,2),'snap');task(b,'插入靠背横管',[rails[2]],'snap');
const c=stage('合上右管架','让右架三个接口同时对齐横管，再压到接缝闭合。','抬离右管架','扶稳三根横管，整架平行抬离。',[sides[1]],false);
sides[1].approachOffset=[.13,0,0];task(c,'合上右侧管架',[sides[1]],'snap');
const f=stage('翻正并锁紧六个管端','扶住两侧架翻正。每根横管左右各用一颗螺栓，先带牙再交替拧紧。','释放六个管端','托住横管，依次取下两端螺栓，侧放管架。',bolts.flat(),true,
  {usesAllenKey:true,loupe:{kind:'cam-bolt',anchorPos:bolts[0][0].assembledPos,caption:'螺栓穿过接管，进入横管端部'},
    caution:{icon:'align',text:'翻正时同时握住两侧管架，防止横管脱出。'}});
bolts.forEach((pair,i)=>task(f,'固定'+railNames[i]+'两端',pair,'screw'));
const g=stage('张紧六条支撑带','从中间向两侧布带，将每条带绕过前后横管，在管下扣紧，带面平整朝上。',
  '松开六条支撑带','从承托管下方松开回扣，缓慢释放张力后抽出。',straps,true,
  {loupe:{kind:'shelf-pin',anchorPos:straps[2].assembledPos,caption:'回扣在横管下侧，避免顶到软垫'}});
task(g,'张紧中间两条带',straps.slice(2,4),'click-latch');
task(g,'张紧外侧四条带',[...straps.slice(0,2),...straps.slice(4)],'click-latch');
const h=stage('扣上防滑脚套','微抬一侧底管，把前后脚套的开口向上扣入，再安装另一侧。','卸下防滑脚套','抬起一侧底管，拨开两只脚套。',caps,true);
task(h,'扣好左侧两只脚套',caps.slice(0,2),'click-latch');task(h,'扣好右侧两只脚套',caps.slice(2),'click-latch');
const i=stage('安放连体条纹软垫','先把靠背靠入后横管，再放低座面，把软垫底部的固定袢扣在承托带下。',
  '取出连体软垫','解开底部固定袢，双手托住座背转角，整块抬出。',[cushion],true,
  {caution:{icon:'align',text:'确认软垫两侧对称、固定袢扣合后再落座。'}});
cushion.approachOffset=[0,.16,.055];task(i,'嵌入整块条纹座背',[cushion],'snap');
export const sotenasModel:FurnitureModelDefinition={
  meta:{id:'ikea-90581914',series:'SOTENÄS',cnName:'索特纳斯 扶手椅',articleNumber:'905.819.14',category:'chair',categoryLabel:'扶手椅',
    subtitle:'明黄宽条纹低座扶手椅',dimensions:'86 × 81 × 68 cm',materialSummary:'弯曲涂层钢管、编织承托带、织物软垫',
    difficulty:'适中',estimatedMinutes:20,partCount:12,hardwareCount:10,tagline:'超宽条纹软垫伏在低矮管架上，座背转角延续同一组明黄色织纹。',
    swatchHex:'#EABE40',floorRingRadius:.57,defaultCameraPos:overview,defaultCameraTarget:target,
    heroCameraPos:[1.08,.84,1.39],heroCameraTarget:target},parts,steps,buildTasks,buildParts,
  prepGuide:prep('留出 240 × 190 cm，软垫与横管分开放置。',[allen],[1.85,2.55,2.46],[0,.12,.08]),
};
