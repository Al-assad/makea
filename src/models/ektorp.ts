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
    disassembleTip: reverse, partIds: ids, hardwareSummary, needItems, stagePose: { pos: zero, rot: zero },
    cameraPos: overview, cameraTarget: target, caution: { icon: 'align', text: caution },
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
  const r=Math.min(h*.4,.065), geometry=box(w,h,d,r);
  const attr=geometry.attributes.position;
  for(let i=0;i<attr.count;i++){
    const x=attr.getX(i), y=attr.getY(i), z=attr.getZ(i);
    attr.setY(i,y+Math.sign(y)*.012*(1-(2*x/w)**2)*(1-(2*z/d)**2));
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
const overview:Vec3=[1.6,1.24,1.9], target:Vec3=[0,.43,0];
const cloth=finish(0xe7d9c1,.99), welt=finish(0xc7b89f,.98);
const wood=finish(0x644934,.76), steel=finish(0x938e80,.47,.68);
const frame=part('A','deck','frame','软包座框','Upholstered deck','960 × 800 mm','木框、泡棉','panel',
  [0,.21,0],zero,[0,.10,0],[-.55,.211,.24],zero,draw=>{
    draw(box(.96,.19,.80,.036),cloth);
    for(const x of [-.39,.39]) for(const z of [-.32,.32]) draw(box(.07,.115,.07,.009),wood,[x,-.1525,z]);
  });
const back=part('B','back','panel','软包后围','Back shell','910 × 640 mm','木框、织物','panel',
  [0,.54,-.344],[-.10,0,0],[0,.21,-.36],[.49,.075,.37],[pi/2,0,0],
  draw=>draw(box(.91,.64,.128,.058),cloth));
const arms:PartSpec[]=[], bolts:PartSpec[]=[];
for(const side of [-1,1]){
  arms.push(part(side<0?'C':'D','arm-'+side,'frame',side<0?'左卷边扶手':'右卷边扶手','Rolled arm',
    '215 × 830 mm','泡棉、织物','armchair',[side*.411,.405,.016],zero,[side*.34,.10,0],
    [side*1.08,.22,-.48],zero,draw=>{
      draw(box(.158,.36,.805,.070),cloth,[-side*.012,0,0]);
      // A long scroll with a slightly flared cap at the front.
      const profile=[[.001,-.413],[.055,-.410],[.094,-.392],[.099,-.34],[.099,.30],
        [.106,.351],[.109,.381],[.104,.398],[.084,.409],[.040,.417],[.001,.418]];
      draw(new T.LatheGeometry(profile.map(([r,z])=>new T.Vector2(r,z)),48),cloth,[0,.16,0],[pi/2,0,0]);
      const front:Vec3[]=Array.from({length:48},(_,i)=>{
        const a=i*pi/24; return [.085*Math.cos(a),.16+.085*Math.sin(a),.408];
      });
      draw(tube(front,.0028,true),welt);
    }));
  for(const z of [-.245,.245]){
    const bolt=part('E','bolt-'+side+'-'+z,'hardware','侧框锁紧螺栓','Arm fixing bolt','M8 × 50 mm','钢','bolt',
      [side*.351,.25,z],[0,0,-side*pi/2],[side*.55,.15,z*.5],[side*.19,.009,-.67+z*.24],[0,0,pi/2],draw=>{
        draw(new T.CylinderGeometry(.004,.004,.050,16),steel);
        draw(new T.CylinderGeometry(.008,.008,.005,6),steel,[0,-.024,0]);
      });
    bolt.screwAxis='x'; bolts.push(bolt);
  }
}
// Four hanging cloth panels drape independently; the pleats at their ends overlap the corner returns.
const skirt=part('F','skirt','panel','落地褶裥围裙','Pleated valance','1000 × 850 × 245 mm','棉混纺布套','panel',
  [0,.135,0],zero,[0,-.12,.36],[0,.135,-1.24],zero,draw=>{
    for(const [w,depth,angle] of [[.987,.416,0],[.987,.416,pi],[.838,.492,pi/2],[.838,.492,-pi/2]]){
      const geo=new T.PlaneGeometry(w,.245,100,10), a=geo.attributes.position;
      for(let i=0;i<a.count;i++){
        const x=a.getX(i), y=a.getY(i), hem=.5-y/.245;
        const pleat=Math.exp(-((Math.abs(x)-w*.42)**2)/.00038);
        a.setXYZ(i,x,y+.002*hem*Math.cos(x*52),depth+hem*(.006+.017*pleat*Math.cos(x*134)+.002*Math.sin(x*38)));
      }
      geo.computeVertexNormals(); geo.rotateY(angle);
      const fabric=cloth.clone(); fabric.side=T.DoubleSide; draw(geo,fabric);
    }
  });
const seat=part('G','seat','panel','双面滚边座垫','Reversible cushion','655 × 687 × 155 mm','织物、泡棉','panel',
  [0,.37,.082],zero,[0,.34,.28],[-.50,.09,1.12],zero,draw=>pillow(draw,.655,.155,.687));
const pillowBack=part('H','pillow','panel','蓬松靠枕','Loose back pillow','735 × 477 × 190 mm','织物、纤维填充','panel',
  [0,.624,-.204],[pi/2-.17,0,0],[0,.54,-.12],[.49,.11,1.13],zero,draw=>pillow(draw,.735,.19,.477));
stage('放稳座框','四只短脚同时落地，留出后围安装空间。','抬起座框收回包装。','宽边朝前。',[frame],'snap');
stage('嵌入后围','后围下端滑入座框后侧插槽。','向上提起后围。','两端同时入槽。',[back],'slide-track');
for(const arm of arms) stage('装入'+arm.name,'沿座框侧面推入扶手，使卷边端盖朝前。','托住扶手向外平移。','侧框与座框上沿齐平。',[arm],'snap');
stage('锁紧扶手','从座框内侧依次拧紧两侧前后螺栓。','交替松开两侧螺栓。','四处先入牙再锁紧。',bolts,'screw');
stage('铺开裙摆','将围裙上缘贴合座框，理顺四角褶裥。','从后侧揭开围裙上缘。','下摆均匀垂落。',[skirt],'snap');
stage('嵌入双面座垫','托住座垫两侧向后送入。','从前缘托起座垫。','前缘滚边保持平直。',[seat],'snap');
stage('整理靠枕','轻拍填充物，将靠枕下沿落在座垫后方。','从两侧抱起靠枕。','两侧留出相同余量。',[pillowBack],'snap');

const prepGuide: PrepGuide = {
  floorSpace: '清出 300 × 320 cm 的平整地面。', people: '2 人配合搬放',
  tools: [{ id:'mat', name:'保护垫', iconKind:'panel', required:true, workaround:'可展开纸箱垫在零件下方。' },
    { id:'key', name:'匹配螺栓的扳手', iconKind:'allen-key', required:true, workaround:'可使用匹配螺栓头的套筒。' }],
  checklist: inventory(), unpackCameraPos:[2.55,3.25,3.34], unpackCameraTarget:[0,.12,-.12],
  unpackCallouts:inventory().map(item=>({ id:item.id, text:item.code, sub:item.name,
    pos:stock.get(item.code)![0].unpackPos!, partIds:item.partIds })),
};
export const ektorpModel:FurnitureModelDefinition={
  meta:{ id:'ikea-99628653', series:'EKTORP', cnName:'爱克托 扶手椅', articleNumber:'996.286.53',
    category:'chair', categoryLabel:'卷边裙摆扶手椅', subtitle:'卷边裙摆扶手椅', dimensions:'104 × 88 × 88 cm',
    materialSummary:'织物、泡棉、木框', difficulty:'适中', estimatedMinutes:25,
    partCount:parts.filter(p=>p.category!=='hardware').length, hardwareCount:parts.filter(p=>p.category==='hardware').length,
    swatchHex:'#E7D9C1', floorRingRadius:.76, tagline:'圆卷扶手前端收出一道滚边，落地裙摆用角褶遮住短脚。', defaultCameraPos:overview, defaultCameraTarget:target,
    heroCameraPos:[1.24,0.96,1.68], heroCameraTarget:target },
  parts, steps, buildTasks, prepGuide, buildParts,
};
