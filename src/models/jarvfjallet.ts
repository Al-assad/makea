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
const overview:Vec3=[1.49,1.47,2.10], target:Vec3=[0,.70,0];
const alloy=finish(0xaeb6b9,.32,.80), black=finish(0x282b2d,.64);
const leather=finish(0x414244,.68), net=finish(0x424648,.90), rubber=finish(0x212324,.95);
const star=part('A','star','frame','五星铝合金脚架','Cast aluminium star','Ø680 mm','铝合金','panel',
  [0,.12,0],zero,[0,.08,0],[-.46,.08,.48],zero,draw=>{
    draw(new T.CylinderGeometry(.050,.056,.077,40),alloy);
    for(let i=0;i<5;i++){
      const a=2*pi*i/5;
      // Each spoke narrows and descends towards its caster pin.
      const profile=new T.Shape();
      profile.moveTo(.024,.034);profile.lineTo(.13,.003);profile.lineTo(.314,-.034);
      profile.lineTo(.314,-.05);profile.lineTo(.115,-.026);profile.lineTo(.024,-.014);profile.closePath();
      const spoke=new T.ExtrudeGeometry(profile,{depth:.028,bevelEnabled:true,bevelSize:.004,bevelThickness:.003,bevelSegments:3});
      spoke.translate(0,0,-.014); spoke.rotateY(-a); draw(spoke,alloy);
    }
  });
const casters:PartSpec[]=[];
for(let i=0;i<5;i++){
  const a=i*2*pi/5, x=.310*Math.cos(a),z=.310*Math.sin(a);
  casters.push(part('B','caster-'+i,'leg','双轮脚轮','Twin-wheel caster','Ø54 mm','尼龙、钢','leg',
    [x,.027,z],[0,-a,0],[x*.7,-.12,z*.7],[-.72+i*.12,.027,-.04],zero,draw=>{
      for(const s of [-1,1]){
        draw(new T.CylinderGeometry(.027,.027,.014,32),rubber,[0,0,s*.016],[pi/2,0,0]);
        draw(new T.CylinderGeometry(.013,.013,.002,24),black,[0,0,s*.024],[pi/2,0,0]);
      }
      draw(box(.033,.043,.017,.007),black,[0,.020,0]);
      draw(new T.CylinderGeometry(.006,.006,.035,18),alloy,[0,.046,0]);
    }));
}
const lift=part('C','lift','rail','气压升降柱','Gas lift','Ø50 × 315 mm','钢、铝合金','leg',
  [0,.275,0],zero,[0,.24,0],[-.14,.028,-.24],[pi/2,0,0],draw=>{
    draw(new T.CylinderGeometry(.025,.024,.18,40),black,[0,-.069,0]);
    draw(new T.CylinderGeometry(.015,.015,.152,32),alloy,[0,.086,0]);
    draw(new T.CylinderGeometry(.026,.026,.009,32),black,[0,.02,0]);
  });
const seat=part('D','seat','panel','滑轨软包座面','Seat and adjustment mechanism','510 × 485 mm','皮面、钢底盘','panel',
  [0,.485,.037],zero,[0,.36,.15],[.38,.097,.5],zero,draw=>{
    draw(box(.51,.091,.485,.043),leather);
    draw(box(.25,.043,.245,.020),black,[0,-.062,-.028]);
    draw(tube([[0,-.067,0],[.10,-.074,.012],[.186,-.09,.049]],.006),alloy);
    draw(box(.070,.012,.026,.006),black,[.19,-.089,.048]);
  });
// The curved net is made of crossed narrow ribbons. Its openings remain visible in solid and line views.
const surface=(u:number,v:number):Vec3=>[
  u*(.183+.047*Math.sin(pi*v)**.7), .58*v-.29, .048*u*u+.030*Math.sin(pi*v)-.063*v,
];
function meshWeb(){
  const positions:number[]=[],indices:number[]=[];
  function band(u:number,v:number,du:number,dv:number){
    const base=positions.length/3;
    for(const [a,b] of [[u,v],[u+du,v],[u+du,v+dv],[u,v+dv]])
      positions.push(...surface(a,b));
    indices.push(base,base+1,base+2,base,base+2,base+3);
  }
  for(let i=0;i<44;i++) for(let j=0;j<24;j++) band(-1+2*i/44,j/24,.014,1/24);
  for(let j=0;j<60;j++) for(let i=0;i<16;i++) band(-1+2*i/16,j/60,2/16,.0045);
  const geo=new T.BufferGeometry();geo.setAttribute('position',new T.Float32BufferAttribute(positions,3));
  geo.setIndex(indices);geo.computeVertexNormals();return geo;
}
const back=part('E','back','frame','曲面网背与支架','Suspended mesh back','480 × 600 mm','聚酯网、加强框','armchair',
  [0,.839,-.175],zero,[0,.31,-.29],[.38,.132,-.29],[pi/2,0,0],draw=>{
    net.side=T.DoubleSide; draw(meshWeb(),net);
    const rim:Vec3[]=[];
    for(let i=0;i<=24;i++) rim.push(surface(1,i/24));
    for(let i=1;i<=24;i++) rim.push(surface(1-i/12,1));
    for(let i=1;i<=24;i++) rim.push(surface(-1,1-i/24));
    for(let i=1;i<24;i++) rim.push(surface(-1+i/12,0));
    draw(tube(rim,.013,true),black);
    draw(tube([[0,-.40,.136],[0,-.40,.014],[0,-.344,-.055],[0,-.20,-.065],[0,.12,-.069]],.020),alloy);
  });
const lumbar=part('F','lumbar','panel','可调腰托','Sliding lumbar pad','305 × 115 mm','弹性体、尼龙','panel',
  [0,.73,-.188],zero,[0,.18,-.51],[-.46,.06,-.47],zero,draw=>{
    const pad=box(.305,.115,.043,.02),attr=pad.attributes.position;
    for(let i=0;i<attr.count;i++) attr.setZ(i,attr.getZ(i)+.035*(attr.getX(i)/.153)**2);
    pad.computeVertexNormals(); draw(pad,black);
    draw(box(.065,.088,.061,.012),black,[0,0,-.036]);
  });
const arms:PartSpec[]=[];
for(const s of [-1,1]){
  arms.push(part(s<0?'G':'H','arm-'+s,'frame',s<0?'左升降扶手':'右升降扶手','Adjustable arm',
    '220 × 210 mm','铝、聚氨酯','panel',[s*.273,.554,.013],zero,[s*.29,.16,.06],
    [s*.84,.112,-.31],zero,draw=>{
      draw(tube([[-s*.10,-.10,0],[-s*.028,-.095,0],[0,-.071,0],[0,.055,0]],.017),alloy);
      draw(box(.039,.11,.047,.012),black,[0,.058,0]);
      draw(box(.082,.031,.220,.015),leather,[s*.006,.116,.013]);
      draw(box(.008,.025,.023,.004),alloy,[s*.02,.062,.005]);
    }));
}
const head=part('J','headrest','panel','独立弧形头枕','Curved adjustable headrest','295 × 155 mm','软包、铝滑杆','panel',
  [0,1.32,-.220],zero,[0,.54,-.09],[.01,.08,-.79],[pi/2,0,0],draw=>{
    draw(box(.032,.20,.025,.009),alloy,[0,-.119,-.032]);
    const g=box(.295,.155,.069,.033),attr=g.attributes.position;
    for(let i=0;i<attr.count;i++) attr.setZ(i,attr.getZ(i)+.038*(attr.getX(i)/.148)**2);
    g.computeVertexNormals();draw(g,leather);
  });
const screws:PartSpec[]=[];
for(const x of [-.056,.056]){
  screws.push(part('K','screw-'+x,'hardware','背架锁紧螺钉','Back bracket screw','M8 × 28 mm','钢','bolt',
    [x,.432,-.136],zero,[x*2,-.14,-.13],[x,.006,-.52],[pi/2,0,0],draw=>{
      draw(new T.CylinderGeometry(.004,.004,.028,16),alloy);
      draw(new T.CylinderGeometry(.008,.008,.006,6),black,[0,-.014,0]);
    }));
  screws[screws.length-1].screwAxis='y';
}
stage('放稳五星脚架','托住中央轴套，露出五处轮轴孔。','提起轮架收存。','避免脚端压在手指上。',[star],'snap');
stage('压入五只脚轮','逐一将钢销压入脚架末端，轻拉轮体检查。','托住轮架逐一拔出脚轮。','握轮座沿销轴施力。',casters,'click-latch');
stage('插入气杆','将气杆粗端插入中央轴套。','沿轴向分离气杆与脚架。','细端向上。',[lift],'snap');
stage('落下座面','将底盘中央套筒对准气杆，平稳下放。','托住座面向上分离。','调节手柄位于座面侧边。',[seat],'snap');
stage('接入网背','将背架底端推入座底后侧安装座。','扶稳网背后向后滑出支架。','托住网框，不拉网面。',[back],'slide-track',[0,.44,-.15]);
stage('紧固背架','依次将两枚螺钉拧入底盘安装座。','托住背架，松开两枚螺钉。','两侧先入牙再交替旋紧。',screws,'screw');
stage('装入腰托','将腰托滑座扣入网背后方的导轨。','松开滑座并移出腰托。','弧面贴近网布。',[lumbar],'click-latch');
stage('装入升降扶手','将左右扶手底端送入座面侧边插座。','释放定位件，拉出两侧扶手。','调节钮向外。',arms,'snap');
stage('插入头枕','将头枕滑杆插入网背顶部导向座。','释放定位扣，向上抽出头枕。','调至所需高度后确认锁止。',[head],'slide-track',[0,1.13,-.25]);

const prepGuide: PrepGuide = {
  floorSpace: '清出 300 × 320 cm 的平整地面。', people: '2 人配合搬放',
  tools: [{ id:'mat', name:'保护垫', iconKind:'panel', required:true, workaround:'可展开纸箱垫在零件下方。' },
    { id:'key', name:'匹配螺栓的扳手', iconKind:'allen-key', required:true, workaround:'可使用匹配螺栓头的套筒。' }],
  checklist: inventory(), unpackCameraPos:[2.55,3.25,3.34], unpackCameraTarget:[0,.12,-.12],
  unpackCallouts:inventory().map(item=>({ id:item.id, text:item.code, sub:item.name,
    pos:stock.get(item.code)![0].unpackPos!, partIds:item.partIds })),
};
export const jarvfjalletModel:FurnitureModelDefinition={
  meta:{ id:'ikea-80494540', series:'JÄRVFJÄLLET', cnName:'耶勒乌弗亚列特 带扶手办公椅', articleNumber:'804.945.40',
    category:'chair', categoryLabel:'可调网背办公椅', subtitle:'可调网背办公椅', dimensions:'68 × 68 × 140 cm',
    materialSummary:'铝合金、网布、软包', difficulty:'适中', estimatedMinutes:25,
    partCount:parts.filter(p=>p.category!=='hardware').length, hardwareCount:parts.filter(p=>p.category==='hardware').length,
    swatchHex:'#414244', floorRingRadius:.76, tagline:'弯曲的背框张开透孔网面，腰托与头枕沿中轴独立调节。', defaultCameraPos:overview, defaultCameraTarget:target,
    heroCameraPos:[1.24,1.28,1.68], heroCameraTarget:target },
  parts, steps, buildTasks, prepGuide, buildParts,
};
