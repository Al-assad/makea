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
    assembledRot: rot, explodeOffset: explode, unpackPos, unpackRot, approachOffset: [explode[0]*.24, explode[1]*.24, explode[2]*.24],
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

function stage(title: string, description: string, reverse: string, caution: string,
  active: PartSpec[], interaction: BuildTask['interaction'], anchor: Vec3 = active[0].assembledPos) {
  const index = steps.length;
  const ids = active.map(p => p.id);
  const needItems = inventory().flatMap(item => {
    const matches = item.partIds.filter(id => ids.includes(id));
    return matches.length ? [{ code: item.code, name: item.name, iconKind: item.iconKind,
      spec: item.spec, qty: String(matches.length), highlightPartIds: matches }] : [];
  });
  const first = active[0];
  const hardware = active.filter(p => p.category === 'hardware');
  const hardwareSummary = hardware.length ? hardware[0].name + ' × ' + hardware.length : '无需另取五金';
  steps.push({ index, title, description, tip: caution, disassembleTitle: reverse, disassembleDescription: reverse,
    disassembleTip: reverse, partIds: ids, hardwareSummary, needItems, stagePose: index < uprightStep ? inverted : { pos: zero, rot: zero },
    cameraPos: overview, cameraTarget: target, caution: { icon: index === uprightStep ? 'two-people' : 'align', text: caution },
    hardwareBadge: { iconKind: first.iconKind!, count: active.length, label: hardware.length ? hardwareSummary : title },
    loupe: { kind: interaction === 'screw' ? 'cam-bolt' : 'shelf-pin', anchorPos: anchor, caption: caution },
    callouts: needItems.map(item => ({ id: item.highlightPartIds[0], text: item.code, sub: item.name,
      pos: parts.find(p => p.id === item.highlightPartIds[0])!.assembledPos, partIds: item.highlightPartIds })) });
  active.forEach(p => Object.assign(p, { stepIndex: index, tip: description, disassembleTip: reverse }));
  buildTasks.push({ id: 'build-' + (index + 1), label: title, sublabel: description, interaction,
    guideStepIndex: index, partIds: ids, primaryPartId: first.id, needsAlignment: interaction !== 'screw', hardwareHint: hardwareSummary });
}

const box = (w:number,h:number,d:number,r:number) => new RoundedBoxGeometry(w,h,d,5,r);
function tube(points:Vec3[],radius:number,closed=false) {
  const curve = new T.CatmullRomCurve3(points.map(v=>new T.Vector3(...v)), closed);
  return new T.TubeGeometry(curve, Math.max(32,points.length*2),radius,8,closed);
}
// A crown on both broad faces keeps the loose cushion reversible; the welt follows the rounded corners.
function pillow(draw:Draw,w:number,h:number,d:number) {
  const r=Math.min(h*.4,.065), geometry=new T.BoxGeometry(w,h,d,40,14,36);
  const a=geometry.attributes.position, half=new T.Vector3(w/2-r,h/2-r,d/2-r);
  const low=half.clone().negate(),v=new T.Vector3(),core=new T.Vector3();
  for(let i=0;i<a.count;i++){
    v.fromBufferAttribute(a,i);
    core.copy(v).clamp(low,half);
    v.sub(core).setLength(r).add(core);
    const nx=2*v.x/w,nz=2*v.z/d, crown=(1-nx*nx)*(1-nz*nz);
    // Short compression folds fade before they reach the crown.
    const folds=Math.exp(-((Math.abs(nx)-.88)**2)/.005)*Math.sin(19*nz+3*nx);
    v.y+=Math.sign(v.y)*crown*(Math.min(.020,h*.11)-.010*folds);
    a.setXYZ(i,v.x,v.y,v.z);
  }
  geometry.computeVertexNormals(); draw(geometry,cloth);
  for(const y of [-1,1]){
    const points:Vec3[]=[];
    for(const [sx,sz,start] of [[1,1,0],[-1,1,pi/2],[-1,-1,pi],[1,-1,3*pi/2]]){
      for(let j=0;j<=8;j++){
        const a=start+j*pi/16;
        points.push([sx*(w/2-r)+r*.97*Math.cos(a), y*(h/2-r*.7), sz*(d/2-r)+r*.97*Math.sin(a)]);
      }
    }
    draw(tube(points,.002,true),welt);
  }
}

function wovenCover(fabric:T.MeshStandardMaterial, seam:T.MeshStandardMaterial) {
  const n=32, pixels=new Uint8Array(n*n*4);
  for(let y=0;y<n;y++) for(let x=0;x<n;x++){
    const value=231+Math.round(9*Math.cos(pi*x/2)+8*Math.cos(pi*y/2+pi*Math.floor(x/2)));
    pixels.set([value,value,value,255],4*(x+y*n));
  }
  const weave=new T.DataTexture(pixels,n,n);
  weave.wrapS=weave.wrapT=T.RepeatWrapping; weave.repeat.set(24,24);
  weave.magFilter=T.LinearFilter; weave.minFilter=T.LinearMipmapLinearFilter;
  weave.generateMipmaps=true; weave.needsUpdate=true; fabric.map=seam.map=weave;
}

const overview:Vec3=[2.75,1.55,2.54], target:Vec3=[0,.40,0];
const uprightStep=2, inverted={pos:[0,.248,0] as Vec3,rot:[pi,0,0] as Vec3};
const cloth=finish(0xc8c1b6,.97),welt=finish(0xb5aea3,.97),oak=finish(0xab805b,.76);
const steel=finish(0x909396,.39,.70),spring=finish(0x474b4b,.56,.58),rubber=finish(0x373534,.91);
wovenCover(cloth,welt);

const frame=part('A','seat-frame','frame','木质弹簧座框','Timber spring frame','1720 × 920 × 186 mm','实木、钢、织物','panel',
  [0,.155,0],zero,[0,.15,0],[0,.094,.04],zero,draw=>{
    for(const z of [-.43,.43]){
      draw(box(1.72,.174,.054,.006),oak,[0,0,z]);
      draw(box(1.72,.186,.018,.008),cloth,[0,0,Math.sign(z)*.466]);
    }
    for(const x of [-.833,0,.833]) draw(box(.051,.155,.806,.004),oak,[x,0,0]);
    // Each sinuous wire terminates in two crimp plates fastened to the inner face of the rails.
    for(let i=0;i<16;i++){
      const x=(i-7.5)*.099;
      const points:Vec3[]=Array.from({length:97},(_,j)=>{
        const t=j/96;
        return [x+.029*Math.sin(24*pi*t),.064+.016*Math.sin(pi*t),-.405+.81*t];
      });
      draw(tube(points,.0027),spring);
      for(const sign of [-1,1]){
        draw(box(.035,.023,.006,.002),steel,[x,.062,sign*.405]);
        for(const shift of [-.011,.011])draw(new T.CylinderGeometry(.0035,.0035,.002,12),spring,
          [x+shift,.062,sign*.401],[pi/2,0,0]);
      }
    }
  });
const feet:PartSpec[]=[];
for(const [i,[x,z]] of [[-.76,.41],[.76,.41],[-.76,-.41],[.76,-.41]].entries()){
  const foot=part('B','foot-'+i,'leg','低脚支座','Low furniture foot','Ø56 × 67 mm','聚合物、钢','leg',
    [x,.035,z],zero,[x*.20,-.15,z*.4],[-.75+i*.13,.035,-.68],zero,draw=>{
      draw(new T.CylinderGeometry(.028,.024,.062,28),rubber,[0,.001,0]);
      draw(new T.CylinderGeometry(.023,.023,.005,28),spring,[0,-.0325,0]);
      draw(new T.CylinderGeometry(.004,.004,.019,16),steel,[0,.041,0]);
    }); foot.screwAxis='y';feet.push(foot);
}
const back=part('C','back-frame','panel','通长软包背框','Upholstered back frame','1720 × 552 × 98 mm','木框、织物','panel',
  [0,.522,-.398],[-.09,0,0],[0,.25,-.37],[0,.05,-1.15],[pi/2,0,0],draw=>{
    draw(box(1.72,.552,.098,.039),cloth);
    for(const x of [-.68,0,.68]) draw(box(.052,.105,.010,.004),steel,[x,-.29,.044]);
  });
const arms:PartSpec[]=[],brackets:PartSpec[]=[],bolts:PartSpec[]=[];
for(const s of [-1,1]){
  arms.push(part(s<0?'D':'E','arm-'+s,'panel',s<0?'左宽扶手':'右宽扶手','Wide low arm',
    '280 × 950 × 467 mm','软包木框','armchair',[s, .292,0],zero,[s*.38,.09,0],
    [s*1.46,.237,.06],zero,draw=>{
      draw(box(.28,.467,.95,.036),cloth);
      for(const z of [-.467,.467]){
        // A level section through the rounded end cap gives the welt its surface path.
        const path=new T.Path();const x=.104,y=.1975,r=.0227;
        path.moveTo(x+r,-y);path.lineTo(x+r,y);path.absarc(x,y,r,0,pi/2,false);
        path.lineTo(-x,y+r);path.absarc(-x,y,r,pi/2,pi,false);
        path.lineTo(-x-r,-y);path.absarc(-x,-y,r,pi,1.5*pi,false);
        path.lineTo(x,-y-r);path.absarc(x,-y,r,1.5*pi,2*pi,false);
        const points=path.getSpacedPoints(160).slice(0,-1).map(v=>[v.x,v.y,z] as Vec3);
        draw(tube(points,.0017,true),welt);
      }
    }));
  for(const end of [-1,1]){
    const z=end*.352;
    brackets.push(part('F','angle-'+s+'-'+end,'hardware','扶手连接角码','Steel angle bracket','60 × 46 mm','折弯钢板','bracket',
      [s*.858,.09,z],zero,[s*.48,-.08,z*.42],[s*(.20+(end+1)*.05),.021,-.68],zero,draw=>{
        draw(box(.004,.049,.060,.002),steel,[s*.002,.022,0]);
        draw(box(.046,.004,.060,.002),steel,[-s*.021,-.001,0]);
      }));
    const bolt=part('G','bolt-'+s+'-'+end,'hardware','角码锁紧螺栓','Bracket bolt','M8 × 42 mm','镀锌钢','bolt',
      [s*.867,.116,z],[0,0,-s*pi/2],[s*.61,-.06,z*.6],[s*(.49+.06*end),.008,-.83],[pi/2,0,0],draw=>{
        draw(new T.CylinderGeometry(.004,.004,.042,16),steel);
        draw(new T.CylinderGeometry(.007,.007,.006,6),steel,[0,-.021,0]);
      });bolt.screwAxis='x';bolts.push(bolt);
  }
}
const seats:PartSpec[]=[],backs:PartSpec[]=[];
for(const i of [-1,0,1]){
  seats.push(part('H','seat-'+i,'panel','记忆海绵座垫','Memory foam cushion','568 × 755 × 170 mm','记忆海绵、织物','panel',
    [i*.573,.323,.089],zero,[i*.11,.34,.32],[i*.69,.099,1.22],zero,draw=>pillow(draw,.568,.170,.755)));
  backs.push(part('J','pillow-'+i,'panel','独立靠垫','Loose back cushion','568 × 422 × 174 mm','纤维填充、织物','panel',
    [i*.573,.6135,-.281],[pi/2-.17,0,0],[i*.14,.53,-.10],[i*.69,.107,-1.84],zero,draw=>pillow(draw,.568,.174,.422)));
}
stage('倒放木座框','铺开厚毯，将座框翻至底面朝上。','两人抬起空座框。','长边均匀受力。',[frame],'snap');
stage('旋入四个低脚','沿座框底部螺纹孔逐一旋入脚座。','翻转座框并旋出脚座。','脚座肩口贴紧底面。',feet,'screw');
stage('翻正并插入背框','两人翻正座框，将背框的钢舌送入后横档。','托住背框沿插槽提起。','两人各扶住背框一端。',[back],'slide-track',[0,.25,-.38]);
stage('对齐左宽扶手','将侧板内面推到座框左端。','托住左扶手向外移。','扶手前缘对齐座框。',[arms[0]],'snap');
stage('对齐右宽扶手','在右端放好扶手，使两侧台面等高。','移开右扶手。','前后方向与左侧一致。',[arms[1]],'snap');
stage('装好四处角码','将短边贴靠扶手内侧，横边托住框架。','松开紧固件后取下角码。','折角贴合底部转角。',brackets,'snap');
stage('锁紧左角码','依次拧紧左扶手前后固定螺栓。','扶住左扶手，卸下螺栓。','两点交替收紧。',bolts.slice(0,2),'screw');
stage('锁紧右角码','将右侧两枚螺栓旋至垫面贴合。','托住右扶手，卸下螺栓。','检查扶手与框架贴合。',bolts.slice(2),'screw');
stage('放入外侧座垫','将左右两块深座垫分别推近扶手。','抬起两侧座垫。','滚边朝前并与扶手平行。',[seats[0],seats[2]],'snap');
stage('落下中央座垫','向下放入中央座垫，调整两侧间隙。','向上提起中央座垫。','三块座垫前沿成线。',[seats[1]],'snap');
stage('排好三只靠垫','将靠垫下沿抵住座垫后边，靠向背框。','从中央开始逐只取下靠垫。','靠垫缝与座垫缝对齐。',backs,'snap');

const prepGuide:PrepGuide={
  people:'2 人配合翻转长座框', floorSpace:'预留 400 × 440 cm 地面，用于分排摆放软包及五金。',
  tools:[{id:'mat',name:'厚铺毯',iconKind:'panel',required:true,workaround:'可将整张纸箱展开垫平。'},
    {id:'wrench',name:'套筒扳手',iconKind:'allen-key',required:true,workaround:'可选用与六角头匹配的扳手。'}],
  checklist:inventory(), unpackCameraPos:[3.25,4.50,4.50],unpackCameraTarget:[0,.09,-.12],
  unpackCallouts:inventory().map(item=>({id:item.code,text:item.code,sub:item.name,
    pos:stock.get(item.code)![0].unpackPos!,partIds:item.partIds})),
};
export function buildKivik(): FurnitureModelDefinition {
  return {meta:{id:'kivik',series:'KIVIK',cnName:'奇维 三人沙发',articleNumber:'594.405.97',category:'sofa',categoryLabel:'沙发',
    dimensions:'228 × 95 × 83 cm',subtitle:'宽扶手深座沙发',materialSummary:'织物、记忆海绵、木框、钢制角码',difficulty:'适中',estimatedMinutes:45,
    partCount:parts.filter(p=>p.category!=='hardware').length,hardwareCount:parts.filter(p=>p.category==='hardware').length,
    swatchHex:'#C8C1B6',floorRingRadius:1.38,tagline:'三个厚座垫架在蛇形弹簧上，低矮的扶手延伸成一小块平坦台面。',defaultCameraPos:overview,defaultCameraTarget:target,
    heroCameraPos:[2.36,1.18,2.22],heroCameraTarget:target},parts,steps,prepGuide,buildTasks,buildParts};
}
