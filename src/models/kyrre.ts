import * as THREE from 'three';
import { createHexScrewGroup, finalizeBuiltPart } from '../three/materials';
import type { BuildInteractionKind, BuildTask, BuiltPartObject, FurnitureModelDefinition, PartSpec, PrepGuide, StepSpec, Vec3 } from '../types/furniture';

const tau = Math.PI * 2;
export const zero: Vec3 = [0, 0, 0];
type Finish = [color: number, metallic?: boolean];
export type Surface = [THREE.BufferGeometry, Finish];
export const steel: Finish = [0x777875, true];
export const dark: Finish = [0x292827];
export function cylinder(r: number, h: number, segments = 48) {
  return new THREE.CylinderGeometry(r, r, h, segments);
}
export function extrude(shape: THREE.Shape, depth: number, bevel: number) {
  return new THREE.ExtrudeGeometry(shape, { depth, bevelEnabled: true, bevelSize: bevel,
    bevelThickness: bevel, bevelSegments: 3, curveSegments: 24 }).translate(0, 0, -depth / 2);
}
export function annulus(outer: number, inner: number, height: number) {
  const shape = new THREE.Shape();
  shape.absarc(0, 0, outer, 0, tau, false);
  shape.holes.push(new THREE.Path().absarc(0, 0, inner, 0, tau, true));
  return extrude(shape, height, .0003).rotateX(-Math.PI / 2);
}
export function socketScrew(id: string, length: number) {
  const mat = new THREE.MeshStandardMaterial({ color: steel[0], metalness: .74, roughness: .32 });
  return finalizeBuiltPart(id, createHexScrewGroup(length, mat, new THREE.MeshStandardMaterial({color: 0x292929}),
    new THREE.LineBasicMaterial({ color: 0x454340 })), false);
}

// Both stools use the same checklist, tray and task conventions.
export function stoolAssembly(prefix: string, flipHeight: number) {
  const parts: PartSpec[] = [], steps: StepSpec[] = [], buildTasks: BuildTask[] = [];
  const builders = new Map<string, () => BuiltPartObject>();
  const checklist: PrepGuide['checklist'] = [];
  function piece(key: string, code: string, name: string, category: PartSpec['category'], dimensions: string,
    material: string, iconKind: string, assembledPos: Vec3, assembledRot: Vec3, explodeOffset: Vec3,
    unpackPos: Vec3, unpackRot: Vec3, make: (id: string) => Surface[] | BuiltPartObject) {
    const id = prefix + '-' + key;
    const spec: PartSpec = { id, name, enName: key.replace(/-/g, ' '), category, dimensions, material, partCode: code,
      iconKind, assembledPos, assembledRot, explodeOffset, unpackPos, unpackRot, stepIndex: 0,
      approachOffset: explodeOffset.map(n => n * .55) as Vec3, tip: '', disassembleTip: '' };
    parts.push(spec);
    let row = checklist.find(r => r.code === code);
    if (!row) {
      row = { id: code, code, name, spec: dimensions, qty: 0, iconKind, partIds: [], isHardware: category === 'hardware' };
      checklist.push(row);
    }
    row.qty++; row.partIds.push(id);
    builders.set(id, () => {
      const surfaces = make(id);
      if (!Array.isArray(surfaces)) return surfaces;
      const group = new THREE.Group(), meshes: THREE.Mesh[] = [], edges: THREE.LineSegments[] = [];
      for (const [geo, [color, metallic]] of surfaces) {
        const mesh = new THREE.Mesh(geo, new THREE.MeshStandardMaterial({ color, metalness: metallic ? .72 : .02, roughness: metallic ? .32 : .57 }));
        const edge = new THREE.LineSegments(new THREE.EdgesGeometry(geo, 38), new THREE.LineBasicMaterial({color: 0x514940, transparent: true, opacity: .24}));
        mesh.castShadow = mesh.receiveShadow = true;
        group.add(mesh, edge); meshes.push(mesh); edges.push(edge);
      }
      return finalizeBuiltPart(id, {group, meshes, edges}, material.includes('木'));
    });
    return spec;
  }
  function step(title: string, description: string, undo: string, tip: string, active: PartSpec[], down: boolean,
    {calloutPositions = {}, ...extras}: Partial<StepSpec> & {calloutPositions?: Record<string, Vec3>} = {}, existing = false) {
    const index = steps.length;
    if (!existing) for (const p of active) Object.assign(p, {stepIndex: index, tip, disassembleTip: undo});
    const rows = checklist.map(r => ({ ...r, members: active.filter(p => p.partCode === r.code) })).filter(r => r.members.length);
    steps.push({index, title, description, disassembleTitle: undo, disassembleDescription: undo, tip, disassembleTip: undo,
      hardwareSummary: rows.filter(r => r.isHardware).map(r => r.name + ' × ' + r.members.length).join('、'),
      stagePose: {pos: down ? [0, flipHeight, 0] : zero, rot: down ? [Math.PI, 0, 0] : zero},
      cameraPos: [.72, .76, .98], cameraTarget: [0, flipHeight * .43, 0],
      partIds: active.map(p => p.id), needItems: rows.map(r => ({code: r.code, name: r.name, iconKind: r.iconKind,
        spec: r.spec, qty: String(r.members.length), highlightPartIds: r.members.map(p => p.id)})),
      callouts: rows.map(r => ({id: r.code!, text: r.code!, sub: r.name, pos: calloutPositions[r.code!] ?? r.members[0].assembledPos, partIds: r.members.map(p => p.id)})),
      ...extras});
    return index;
  }
  function task(stage: number, label: string, ps: PartSpec[], interaction: BuildInteractionKind) {
    buildTasks.push({id: prefix + '-task-' + buildTasks.length, label, sublabel: steps[stage].tip,
      partIds: ps.map(p => p.id), primaryPartId: ps[0].id, guideStepIndex: stage, interaction, needsAlignment: interaction === 'snap'});
  }
  function finish(meta: Omit<FurnitureModelDefinition['meta'], 'partCount'|'hardwareCount'>): FurnitureModelDefinition {
    const hardwareCount = parts.filter(p => p.category === 'hardware').length;
    return {meta: {...meta, hardwareCount, partCount: parts.length - hardwareCount}, parts, steps, buildTasks,
      prepGuide: {floorSpace: '约 1.6 × 1.4 m 的平整地面', people: '1 人', tools: [
        {id:'key', name:'内六角扳手', iconKind:'allen-key', required:true, workaround:'可用与螺孔吻合的内六角批头手动拧紧。'},
        {id:'cloth', name:'软垫', iconKind:'blanket', required:false, workaround:'将包装纸箱摊平垫在凳面下。'}],
        checklist, unpackCameraPos:[0,1.72,.73], unpackCameraTarget:[0,0,0],
        unpackCallouts: checklist.map(r => ({id:r.id, text:r.code!, sub:r.name, pos:parts.find(p=>p.id===r.partIds[0])!.unpackPos!, partIds:r.partIds}))},
      buildParts: () => new Map([...builders].map(([id, build]) => [id, build()]))};
  }
  return {piece, step, task, finish};
}

const kit = stoolAssembly('kyrre', .45);
const birch: Finish = [0xe6c59a], endGrain: Finish = [0xcba479];
const seat = kit.piece('seat','A','圆角三角凳面','panel','约 40 cm，厚 18 mm','桦木胶合板','step-top',
  [0,.441,0],zero,[0,.12,0],[-.34,.009,0],zero,() => {
    const outline = new THREE.Shape();
    outline.moveTo(-.070,.191);
    outline.bezierCurveTo(-.035,.241,.035,.241,.070,.191);
    outline.lineTo(.195,-.046);
    outline.bezierCurveTo(.230,-.118,.196,-.171,.110,-.175);
    outline.quadraticCurveTo(0,-.183,-.110,-.175);
    outline.bezierCurveTo(-.196,-.171,-.230,-.118,-.195,-.046);
    outline.closePath();
    outline.holes.push(new THREE.Path().absellipse(0,0,.047,.014,0,tau,true,0));
    return [[extrude(outline,.015,.0015).rotateX(Math.PI / 2),birch]];
  });
const legs: PartSpec[] = [], pads: PartSpec[] = [], washers: PartSpec[][] = [], screws: PartSpec[][] = [];
for (let i=0; i<3; i++) {
  const a = i*tau/3, rot: Vec3 = [0,a,0];
  const at = (r:number,y:number,x=0): Vec3 => [Math.sin(a)*r+Math.cos(a)*x,y,Math.cos(a)*r-Math.sin(a)*x];
  const leg = kit.piece('leg-'+i,'B','层压弯腿','leg','43 cm','弯曲桦木胶合板','leg',at(.16,.218),rot,at(.11,-.04),
    [.24,.022,-.21+i*.19],[0,0,Math.PI/2],() => {
      // Side elevation of the bent lamination. Extrusion runs across the leg width.
      const profile = (inset:number) => {
        const s = new THREE.Shape();
        s.moveTo(-.093,.212-inset); s.lineTo(-.013,.212-inset);
        s.quadraticCurveTo(.024-inset,.212-inset,.030-inset,.175);
        s.lineTo(.087-inset,-.214); s.lineTo(.072+inset,-.214);
        s.lineTo(.015+inset,.174); s.quadraticCurveTo(.012+inset,.197+inset,-.014,.197+inset);
        s.lineTo(-.093,.197+inset); s.closePath(); return s;
      };
      const wood = extrude(profile(0),.040,.001).rotateY(-Math.PI/2);
      // Exposed ply stripe along both narrow edges of the bend.
      const stripe = extrude(profile(.0064),.0409,.0002).rotateY(-Math.PI/2);
      return [[wood,birch],[stripe,endGrain]];
    });
  legs.push(leg);
  pads.push(kit.piece('foot-'+i,'E','防滑脚垫','hardware','42 × 17 mm','弹性橡胶','foot',at(.2395,.002),rot,
    at(.12,-.08),[.11+i*.06,.002,-.34],zero,()=>[[cylinder(1,.004).scale(.021,1,.009),dark]]));
  const ws: PartSpec[]=[], ss: PartSpec[]=[];
  for (const [j,[r,x]] of [[.081,0],[.120,-.010],[.128,.010]].entries()) {
    const slot=i*3+j, u=-.36+slot*.043;
    ws.push(kit.piece('washer-'+slot,'C','平垫片','hardware','Ø 13 mm','镀锌钢','washer',at(r,.414,x),zero,at(.06,-.10),
      [u,.002,.32],zero,()=>[[annulus(.0065,.0032,.0014),steel]]));
    const s=kit.piece('screw-'+slot,'D','木螺钉','hardware','4.5 × 28 mm','镀锌钢','screw',at(r,.4118,x),zero,
      at(.06,-.15),[u,.006,.38],[Math.PI/2,0,0],id=>socketScrew(id,.028));
    s.screwAxis='y'; ss.push(s);
  }
  washers.push(ws); screws.push(ss);
}
const first=kit.step('倒置凳面','将 A 面板的光洁座面朝下放在纸箱上。','托起凳面并包好圆角。','让提手槽两侧均匀受托。',[seat],true,
  {caution:{icon:'protect',text:'清除纸箱上的订书钉，以免划伤桦木面。'}});
kit.task(first,'放稳倒置凳面',[seat],'snap');
for(let i=0;i<3;i++){
  const name=['第一','第二','第三'][i]+'条腿';
  // Label the inner rim of the first washer and the tip of the outermost screw.
  const [wx, wy, wz] = washers[i][0].assembledPos;
  const [sx, sy, sz] = screws[i][2].assembledPos;
  const angle = i*tau/3;
  const s=kit.step('安装'+name,'让弯腿短边贴合凳面底部，套好三枚垫片后依次拧入螺钉。','托住弯腿，交替退出三颗螺钉并收起垫片。',
    '先让三颗螺钉分别咬入，再轮流拧至垫片贴平。',[legs[i],...washers[i],...screws[i]],true,
    {calloutPositions:{C:[wx-.0065*Math.sin(angle),wy,wz-.0065*Math.cos(angle)], D:[sx,sy+.0295,sz]},
      usesAllenKey:true,hardwareBadge:{iconKind:'screw',count:3,label:'每颗配一枚垫片'},loupe:{kind:'cam-bolt',anchorPos:screws[i][0].assembledPos,caption:'垫片贴平短臂底面'}});
  kit.task(s,'对齐'+name,[legs[i]],'snap'); kit.task(s,'放好三枚平垫片',washers[i],'snap'); kit.task(s,'紧固'+name,screws[i],'screw');
}
const footStep=kit.step('压入防滑脚垫','让脚垫沿脚底长边贴合，依次按紧。','从脚底边缘取下脚垫。','确认三个底面均已贴平。',pads,true,
  {hardwareBadge:{iconKind:'foot',count:3}});
kit.task(footStep,'扣合三片脚垫',pads,'click-latch');
kit.step('翻正落地','双手握住凳面边缘翻正，轻压三个圆角检查着地。','双手托住凳面，将凳子倒放在软垫上。','三脚同时落在平地上。',[seat,...pads],false,
  {caution:{icon:'align',text:'确认弯腿安装牢固后再坐下。'}},true);
export const kyrreModel: FurnitureModelDefinition = kit.finish({id:'kyrre',series:'KYRRE',cnName:'叙勒 三脚凳',articleNumber:'804.200.40',category:'stool',categoryLabel:'三脚凳',
  dimensions:'42 × 48 × 45 cm',subtitle:'桦木弯腿与圆角三角座面',materialSummary:'桦木胶合板、镀锌钢和橡胶',difficulty:'轻松',
  estimatedMinutes:12,tagline:'握住中央提手，三条层压桦木腿随凳面一同提起。',swatchHex:'#DFC39D',floorRingRadius:.32,
  defaultCameraPos:[.67,.60,.79],defaultCameraTarget:[0,.23,0],heroCameraPos:[.64,.57,.78],heroCameraTarget:[0,.23,0]});
