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

const target:Vec3=[0,.23,0], overview:Vec3=[.66,.58,.79];
const inverted={pos:[0,.45,0] as Vec3,rot:[pi,0,0] as Vec3};
const polypropylene=finish(0xe9e6dd,.65), enamel=finish(0xe0ded7,.39,.27);
const steel=finish(0xb9bab5,.32,.65), socket=finish(0x65655f,.56,.30), black=finish(0x33322f,.88);
const seatRadius=.16, seatY=.445;
const mountR=.115, feetR=Math.hypot(.191,.181);
const orientation=Math.atan2(.190-.009,.200-.009);
const angles=[orientation,-orientation];
const node=(r:number,y:number,angle:number):Vec3=>[r*Math.cos(angle),y,-r*Math.sin(angle)];
const anchors=angles.flatMap(a=>[-1,1].map(s=>node(s*mountR,.426,a)));
const seat=part('A','seat','panel','五孔圆凳面','Five-hole stool seat','Ø320 × 24 mm','聚丙烯','panel',
  [0,seatY,0],zero,[0,.18,0],[-.30,.026,-.04],zero,draw=>{
    // Mold the seat as a perforated sheet with a rolled skirt and five beveled openings.
    const disk=new T.Shape();
    disk.absarc(0,0,seatRadius-.002,0,2*pi,false);
    for(let i=0;i<5;i++){
      const a=(i+.25)*2*pi/5, hole=new T.Path();
      hole.absarc(.070*Math.cos(a),.070*Math.sin(a),.020,0,2*pi,true);disk.holes.push(hole);
    }
    const top=new T.ExtrudeGeometry(disk,{depth:.005,curveSegments:32,bevelEnabled:true,
      bevelThickness:.0016,bevelSize:.0016,bevelSegments:4}).rotateX(-pi/2).translate(0,-.0016,0);
    draw(top,polypropylene);
    const profile=[[.152,.001],[.153,-.007],[.154,-.015],[.155,-.018],[.158,-.018],[.159,-.016],[.1595,-.008],[.1596,.0005],[.158,.002]];
    draw(new T.LatheGeometry(profile.map(([r,y])=>new T.Vector2(r,y)),96),polypropylene);
    for(const [x,,z] of anchors){
      draw(ring(.012,.002,.018),polypropylene,[x,-.010,z]);
      const a=Math.atan2(-z,x);
      for(const shift of [-.25,.25]){
        const reach=.033, direction=a+shift;
        draw(new T.BoxGeometry(reach,.011,.0024),polypropylene,
          [x+Math.cos(direction)*reach/2,-.005,z-Math.sin(direction)*reach/2],[0,direction,0]);
      }
    }
  });
const frames:PartSpec[]=[], caps:PartSpec[]=[], screws:PartSpec[]=[];
const footWidth=.0088;
for(const [i,a] of angles.entries()){
  // The bridge levels differ by one tube diameter so the two bent frames nest at their crossing.
  const bridge=i===0?.416:.398, originY=.214;
  const frame=part(i===0?'B':'C','frame-'+i,'frame',i===0?'上层弯管架':'下层弯管架',
    i===0?'Upper bent frame':'Lower bent frame','Ø17 × 约 430 mm','白色粉末涂层钢','rail-pair',
    [0,originY,0],[0,a,0],[0,-.10-i*.12,(i===0?-1:1)*.12],
    [.145,.013,-.28+i*.48],[pi/2,0,0],draw=>{
      for(const sign of [-1,1]){
        // The inner ends are welded to the eye through which the center bolt passes.
        const coords:Vec3[]=[[sign*.007,bridge-originY,0],[sign*.045,bridge-originY,.016],[sign*.137,bridge-originY,.016],
          [sign*.155,bridge-.019-originY,0],[sign*feetR,.006-originY,0]];
        draw(bentTube(coords,.0085,.027),enamel);
        const x=sign*mountR;
        // A pressed ear beside each tube carries a real through-hole, aligned with the molded boss.
        draw(ring(.013,.0032,.004),enamel,[x,.424-originY,0]);
        for(const side of [-1,1])draw(new T.BoxGeometry(.018,.424-bridge,.0035),enamel,
          [x,(bridge+.424)/2-originY,side*.0088]);
      }
      draw(ring(.012,.0035,.016),enamel,[0,bridge-originY,0]);
    });
  frames.push(frame);
  for(const [j,s] of [-1,1].entries()){
    const k=2*i+j, [x,,z]=anchors[k];
    const screw=part('E','screw-'+k,'hardware','沉头自攻螺钉','Self-tapping screw','Ø5 × 18 mm','镀锌钢','screw',
      [x,.422,z],zero,[s*.055,-.26,(i===0?-1:1)*.11],[-.19+k*.041,.005,.53],[pi/2,0,0],draw=>{
        draw(new T.CylinderGeometry(.0026,.005,.0026,24),steel,[0,-.0013,0]);
        for(const turn of [0,pi/2])draw(new T.BoxGeometry(.006,.0004,.0012),socket,[0,-.00262,0],[0,turn,0]);
        threadedShaft(draw,.014,.00245,steel);
        draw(new T.ConeGeometry(.002,.004,16),steel,[0,.016,0]);
      });
    screw.screwAxis='y';screws.push(screw);
    const foot=node(s*feetR,.0036,a);
    caps.push(part('F','cap-'+k,'hardware','黑色防滑脚套','Black end cap','Ø19 × 24 mm','耐磨塑料','panel',
      foot,[0,a,0],node(s*.07,-.13,a),[.09+k*.047,.005,.53],zero,draw=>{
        const tilt=s*.25;
        // Peg and ribs enter the open tube; the flared sole stays level against the floor.
        draw(new T.CylinderGeometry(.00915,footWidth,.0072,32),black);
        const peg=new T.CylinderGeometry(.0068,.0073,.020,24).rotateZ(tilt);
        draw(peg,black,[-.010*Math.sin(tilt),.011,0]);
        for(const h of [.008,.013,.018])draw(new T.CylinderGeometry(.0079,.0072,.0023,24).rotateZ(tilt),
          black,[-h*Math.sin(tilt),h,0]);
      }));
  }
}

const center=part('D','cross-bolt','hardware','中央连接螺栓','Cross-frame connector','M6 × 34 mm','镀锌钢','bolt',
  [0,.389,0],zero,[0,-.35,0],[.27,.006,.53],[pi/2,0,0],draw=>{
    draw(ring(.007,.0026,.004,32,true),steel,[0,-.002,0]);
    draw(new T.CylinderGeometry(.003,.003,.001,12),socket,[0,-.0005,0]);
    threadedShaft(draw,.034,.003,steel);
  });
center.screwAxis='y';
const set=stage('将凳面倒扣','把光滑面放在纸板上，辨认背面的四个圆柱螺孔。',
  '收起凳面','握住两侧边缘，翻正后单独包好。',[seat],false,{caution:{icon:'protect',text:'先清理纸板，避免硬物压伤凳面。'}});
task(set,'放稳五孔凳面',[seat],'snap');
for(const [i,frame] of frames.entries()){
  const step=stage(i===0?'放入上层弯管架':'交叉叠入下层架',
    i===0?'把 B 架两端支耳搭在一对相对的螺孔上。':'使 C 与 B 交叉，两架的中央孔重合，两端支耳与余下螺孔相对。',
    i===0?'移开上层架':'提走下层架','从两侧同时提起弯管，垂直移开支耳。',[frame],false,
    {callouts:[{id:frame.id,text:frame.partCode!,sub:'中央通孔',pos:[0,i===0?.416:.398,0],partIds:[frame.id]}]});
  task(step,i===0?'对齐第一组弯管':'叠放第二组弯管',[frame],'snap');
}
const cross=stage('连接中央交叉点','让中央螺栓穿过下层架，旋入上层架的螺纹孔。',
  '拆下中央螺栓','一手压住交叉点，另一手逆时针退出螺栓。',[center],false,
  {usesAllenKey:true,loupe:{kind:'cam-bolt',anchorPos:center.assembledPos,caption:'两层中央孔共用一根螺栓'}});
task(cross,'锁合中央交叉点',[center],'screw');
const fix=stage('从支耳固定凳面','四枚自攻螺钉从支耳进入凳面底柱。先全部带上螺纹，再对角拧紧。',
  '松开四个支耳','托住交叉架，逐个退出固定螺钉。',screws,false,
  {loupe:{kind:'cam-bolt',anchorPos:screws[0].assembledPos,caption:'让螺钉沿塑料底柱的轴线进入'},
    caution:{icon:'align',text:'螺钉头贴合支耳后停手，避免塑料孔滑牙。'}});
screws.forEach((s,i)=>task(fix,'固定'+['左前','右后','左后','右前'][i]+'支耳',[s],'screw'));
const plug=stage('压入四只脚套','将带肋的插芯压入空心管口，检查黑色肩缘是否全部贴住钢管。',
  '拔出四只脚套','捏住脚套肩缘，沿管口方向轻轻拔出。',caps,false,
  {loupe:{kind:'shelf-pin',anchorPos:caps[0].assembledPos,caption:'肩缘贴紧管口，平底朝外'}});
for(const i of [0,1])task(plug,'压入'+(i===0?'B':'C')+' 架两端脚套',caps.slice(2*i,2*i+2),'click-latch');
stage('翻正并检查四脚','托住凳面两侧翻正，轻压对角位置，确认四个脚套都与地面接触。',
  '倒扣圆凳','双手握住凳面边缘翻转，轻放在纸板上。',[seat],true);
export const mariusModel:FurnitureModelDefinition={
  meta:{id:'ikea-30184050',series:'MARIUS',cnName:'玛留斯 凳',articleNumber:'301.840.50',category:'stool',categoryLabel:'凳子',
    dimensions:'40 × 38 × 45 cm',subtitle:'白色五孔叠放圆凳',materialSummary:'聚丙烯、粉末涂层钢、塑料脚套',difficulty:'轻松',
    estimatedMinutes:25,partCount:3,hardwareCount:9,tagline:'五个透孔绕成一圈，两副白色弯管在凳面下交叉。',swatchHex:'#E7E2D8',
    floorRingRadius:.33,defaultCameraPos:overview,defaultCameraTarget:target,heroCameraPos:[.62,.54,.76],heroCameraTarget:target},
  parts,steps,buildTasks,buildParts,prepGuide:prep('留出 120 × 110 cm，将两副弯管分开放。',
    [{id:'driver',name:'十字螺丝刀',iconKind:'screwdriver',required:true,workaround:'可换用配十字批头的手动棘轮柄。'},
     {id:'hex',name:'内六角扳手',iconKind:'allen-key',required:true,workaround:'可使用尺寸匹配的内六角批头。'}],
     [.60,1.5,1.35],[0,0,.06]),
};
