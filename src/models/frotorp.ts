import * as THREE from 'three';
import { createHexScrewGroup, createStudioMaterialPalette, finalizeBuiltPart, type StudioMaterialPalette, type StudioSurfaceKey } from '../three/materials';
import type { BuildInteractionKind, BuildTask, BuiltPartObject, FurnitureModelDefinition, PartSpec, PrepGuide, StepSpec, Vec3 } from '../types/furniture';

const zero: Vec3 = [0, 0, 0];
const quarter = Math.PI / 2;

type Piece = { geo: THREE.BufferGeometry; surface: StudioSurfaceKey; tint?: number };
type Factory = (p: StudioMaterialPalette, id: string) => BuiltPartObject;
const parts: PartSpec[] = [];
const factories = new Map<string, Factory>();
const steps: StepSpec[] = [];
const buildTasks: BuildTask[] = [];

function shapePart(make: () => Piece[], wood = false): Factory {
  return (p, id) => {
    const group = new THREE.Group(), meshes: THREE.Mesh[] = [], edges: THREE.LineSegments[] = [];
    for (const { geo, surface, tint } of make()) {
      const mat = p[surface].clone();
      if (tint !== undefined) mat.color.setHex(tint);
      if (surface === 'glass') {
        mat.map = null; mat.opacity = .54; mat.roughness = .12; mat.metalness = .12;
      } else if (surface === 'matteCharcoal') {
        mat.roughness = .40; mat.metalness = .48;
      } else if (geo.userData.marble) {
        mat.map = marbleTexture(); mat.roughness = .39;
      }
      const mesh = new THREE.Mesh(geo, mat);
      mesh.castShadow = surface !== 'glass'; mesh.receiveShadow = true;
      const edge = new THREE.LineSegments(new THREE.EdgesGeometry(geo, 42), p.edge.clone());
      group.add(mesh, edge); meshes.push(mesh); edges.push(edge);
    }
    return finalizeBuiltPart(id, {group, meshes, edges}, wood);
  };
}
function add(code: string, key: string, name: string, dim: string, category: PartSpec['category'], material: string,
  icon: string, pos: Vec3, explode: Vec3, unpack: Vec3, flatRot: Vec3, make: Factory, options: Partial<PartSpec> = {}) {
  const id = prefix + '-' + key;
  const spec: PartSpec = { id, name, enName: key.replace(/-/g, ' '), category, dimensions: dim, specDetail: dim,
    material, iconKind: icon, partCode: code, stepIndex: steps.length, assembledPos: pos, assembledRot: zero,
    unpackPos: unpack, unpackRot: flatRot, explodeOffset: explode, approachOffset: explode.map(n => n * .7) as Vec3,
    tip: '', disassembleTip: '', ...options };
  parts.push(spec); factories.set(id, make); return spec;
}
const ids = (ps: PartSpec[]) => ps.map(p => p.id);
function step(title: string, tip: string, reverse: string, ps: PartSpec[], extra: Partial<StepSpec> = {}) {
  const index = steps.length, codes = [...new Set(ps.map(p => p.partCode!))];
  const families = codes.map(c => ps.filter(p => p.partCode === c));
  const hardware = ps.filter(p => p.category === 'hardware');
  const needs = families.map(f => ({code:f[0].partCode, iconKind:f[0].iconKind!, name:f[0].name, spec:f[0].dimensions,
    qty:String(f.length), highlightPartIds:ids(f)}));
  ps.forEach(p => { p.tip = tip; p.disassembleTip = reverse; });
  steps.push({index, title, description:tip, tip, disassembleTitle:reverse, disassembleDescription:reverse, disassembleTip:reverse,
    partIds:ids(ps), cameraPos:cameraPos, cameraTarget:cameraTarget, stagePose:{pos:zero,rot:zero}, needItems:needs,
    hardwareSummary:needs.map(n => n.name + ' × ' + n.qty).join(' · '),
    callouts:families.map(f => ({id:f[0].id, text:f[0].partCode! + ' × ' + f.length, pos:f[0].assembledPos, partIds:ids(f)})),
    ...(hardware.length ? {hardwareBadge:{iconKind:hardware[0].iconKind!, count:hardware.length}} : {}), ...extra});
}
function task(ps: PartSpec[], interaction: BuildInteractionKind, label: string) {
  const primary = ps[0];
  buildTasks.push({id:primary.id+'-task', label, sublabel:primary.tip, interaction, partIds:ids(ps), primaryPartId:primary.id,
    guideStepIndex:primary.stepIndex, needsAlignment:interaction === 'snap', ...(interaction === 'tap-hammer' ? {tapCount:2} : {})});
}
function checklist(): PrepGuide['checklist'] {
  return [...new Set(parts.map(p=>p.partCode!))].map(code => {
    const ps=parts.filter(p=>p.partCode===code), first=ps[0];
    return {id:code, code, name:first.name, spec:first.dimensions, qty:ps.length, iconKind:first.iconKind!, partIds:ids(ps),
      isHardware:first.category==='hardware'};
  });
}
function buildParts() {
  const palette = createStudioMaterialPalette();
  return new Map(parts.map(p => [p.id, factories.get(p.id)!(palette, p.id)]));
}

const prefix = 'frotorp', steel = '黑色粉末涂层钢';
const cameraPos: Vec3 = [.87,.68,1.03], cameraTarget: Vec3 = [0,.22,0];
const inverted = {pos:[0,.445,0] as Vec3,rot:[Math.PI,0,0] as Vec3};
const ringTop=.437, ringLow=.092, angles=[Math.PI/6,5*Math.PI/6,1.5*Math.PI];
const radial=(angle:number,r:number,y:number):Vec3=>[Math.cos(angle)*r,y,Math.sin(angle)*r];

// Planar UVs keep the veins continuous across the face instead of converging at the axis.
let stoneMap: THREE.DataTexture | undefined;
function marbleTexture() {
  if(stoneMap) return stoneMap;
  const n=384, pixels=new Uint8Array(n*n*4);
  for(let j=0;j<n;j++) for(let i=0;i<n;i++){
    const x=i/n,y=j/n, wave=Math.sin(7*x+2*y)+.31*Math.sin(17*y-5*x)+.11*Math.sin(31*x+14*y);
    const band=x*.98+y*.58+wave*.089;
    const vein=(t:number,spacing:number,width:number)=>Math.exp(-Math.pow(Math.sin(t*spacing)/width,2));
    const main=vein(band+.12,11,.051), branch=vein(band+.13+.022*Math.sin(14*y),11,.023);
    const cloud=vein(band-.02,13,.55), dust=Math.sin(i*101.21+j*43.9)*1.3;
    const shade=223+4*Math.sin(8*x-6*y)-13*cloud-49*main-24*branch+dust;
    const k=(j*n+i)*4;
    pixels[k]=shade+1;pixels[k+1]=shade;pixels[k+2]=shade-3;pixels[k+3]=255;
  }
  stoneMap=new THREE.DataTexture(pixels,n,n,THREE.RGBAFormat);
  stoneMap.colorSpace=THREE.SRGBColorSpace; stoneMap.magFilter=THREE.LinearFilter;
  stoneMap.minFilter=THREE.LinearMipmapLinearFilter; stoneMap.generateMipmaps=true; stoneMap.needsUpdate=true;
  return stoneMap;
}
function lathe(profile:number[][],surface:StudioSurfaceKey,tint:number):Piece {
  return {geo:new THREE.LatheGeometry(profile.map(([r,y])=>new THREE.Vector2(r,y)),96),surface,tint};
}
function lug(length:number, centerX:number, holeX:number, y:number):Piece {
  const shape=new THREE.Shape(), w=.009;
  shape.moveTo(centerX-length/2,-w); shape.lineTo(centerX+length/2,-w);
  shape.lineTo(centerX+length/2,w); shape.lineTo(centerX-length/2,w); shape.closePath();
  const hole=new THREE.Path();hole.absarc(holeX,0,.0028,0,2*Math.PI,true);shape.holes.push(hole);
  const geo=new THREE.ExtrudeGeometry(shape,{depth:.003,bevelEnabled:false,curveSegments:10}).rotateX(-quarter).translate(0,y,0);
  return {geo,surface:'matteCharcoal',tint:0x302e30};
}
function hoop(radius:number,lower=false):Piece[]{
  const tube=lower?.005:.006;
  const pieces:Piece[]=[{geo:new THREE.TorusGeometry(radius,tube,16,96).rotateX(quarter),surface:'matteCharcoal',tint:0x302e30}];
  for(const angle of angles){
    const tongue=lug(lower?.038:.026,lower?.208:.22,.22,-.002);
    tongue.geo.rotateY(-angle);
    pieces.push(tongue);
  }
  return pieces;
}
const rim=add('A','upper-hoop','上层玻璃托圈','Ø 46 × 1.2 cm','frame',steel,'washer',[0,ringTop,0],
  [0,.12,0],[-.59,.007,-.42],zero,shapePart(()=>hoop(.224)));
step('倒放上层托圈','在纸板上垫布，将玻璃承托面朝下放好，露出三个连接耳。','收起托圈，沿圈边垫布。',[rim],
  {stagePose:inverted,caution:{icon:'protect',text:'先擦净软垫，避免沙粒划伤金属涂层。'}});
task([rim],'snap','倒放上圈');
function post(): Piece[] {
  const body=lathe([[.0065,-.212],[.0065,.212],[.0054,.212],[.0054,-.212],[.0065,-.212]],'matteCharcoal',0x29292b);
  const collars=[ringTop,ringLow].map(y=>{
    const collar=lathe([[.003,-.005],[.005,-.005],[.005,.005],[.003,.005],[.003,-.005]],'matteCharcoal',0x302e30);
    collar.geo.translate(-.012,y-.224-.010,0);return collar;
  });
  return [body,...collars,lug(.023,-.007,-.012,ringTop-.224-.005),lug(.023,-.007,-.012,ringLow-.224-.005),lathe([[0,.212],[.0064,.212],[.0061,.213],[0,.213]],'matteCharcoal',0x29292b)];
}
const legs=angles.map((a,i)=>add('B','upright-'+i,'圆管立腿','Ø 13 × 424 mm','leg',steel,'leg',radial(a,.232,.224),
  radial(a,.115,-.04),[-.67+i*.08,.0065,.37],[quarter,0,0],shapePart(post),{assembledRot:[0,-a,0]}));
step('贴合三根圆管腿','让腿管端部的侧孔朝向托圈接耳，先找正一根，再扶住另外两根。','托住圆管，沿接耳径向分离。',legs,{stagePose:inverted});
task(legs.slice(0,1),'snap','找正第一根圆管');task(legs.slice(1),'snap','对准其余两根圆管');
function ringBolts(level:string,y:number,row:number) {
  return angles.map((a,i)=>add('C',level+'-bolt-'+i,'黑色内六角螺栓','M5 × 18 mm','hardware','发黑钢','screw',radial(a,.22,y-.0165),
    [0,-.107,0],[.06+i*.068,.006,.67+row*.075],[0,0,quarter],
    (p,id)=>finalizeBuiltPart(id,createHexScrewGroup(.018,p.matteCharcoal,p.socket,p.edge,.0046),false),
    {screwAxis:'y'}));
}
const upperBolts=ringBolts('upper',ringTop,0);
step('锁紧上圈接耳','三颗螺栓先各带入两圈，确认立腿到位，再轮流收紧。','扶稳圆管，再分次松开上圈的螺栓。',upperBolts,
  {stagePose:inverted,usesAllenKey:true,loupe:{kind:'cam-bolt',anchorPos:upperBolts[0].assembledPos,caption:'螺杆应顺着接耳自然旋入'}});
task(upperBolts,'screw','锁紧上圈三点');
const lower=add('D','shelf-hoop','下层托盘支圈','Ø 40 × 1 cm','rail',steel,'washer',[0,ringLow,0],
  [0,-.11,0],[-.05,.007,-.42],zero,shapePart(()=>hoop(.195,true)));
step('装入下层支圈','沿三根腿管平移支圈，使三个外伸接耳同时对上较低的侧孔。','将支圈从三个接耳处平稳移开。',[lower],{stagePose:inverted});
task([lower],'snap','对准下层支圈');
const lowerBolts=ringBolts('lower',ringLow,1);
step('固定支圈','交替拧紧三个低位接头，使支圈保持水平。','托住低位支圈，依次退出螺栓。',lowerBolts,{stagePose:inverted,usesAllenKey:true});
task(lowerBolts,'screw','紧固下圈三点');
const feet=angles.map((a,i)=>add('E','foot-'+i,'防滑脚塞','Ø 14 × 16 mm','hardware','弹性塑料','foot',radial(a,.232,.005),
  radial(a,.031,-.065),[.38+i*.06,.006,.67],zero,shapePart(()=>[
    lathe([[0,-.005],[.0065,-.005],[.007,-.004],[.007,.006],[.0054,.007],[.0054,.018],[0,.018]],'rubber',0x343435)])));
step('压入脚塞','将脚塞细端压进管口，三只平底应贴合管端。','轻转脚塞后沿管口拔出。',feet,{stagePose:inverted});
task(feet,'click-latch','扣上三只脚塞');
const stone=add('F','marbled-shelf','浅灰石纹托盘','Ø 40.8 × 1.2 cm','panel','浅灰大理石纹饰面','round-table',[0,.102,0],
  [0,.17,.13],[.47,.007,-.42],zero,shapePart(()=>{
    const disc=lathe([[0,-.005],[.201,-.005],[.204,-.003],[.204,.004],[.202,.007],[.198,.007],[.194,.005],[0,.005]],'matteWhite',0xffffff);
    const pos=disc.geo.getAttribute('position'),uv=disc.geo.getAttribute('uv');
    for(let i=0;i<pos.count;i++)uv.setXY(i,pos.getX(i)/.408+.5,pos.getZ(i)/.408+.5);
    disc.geo.userData.marble=true;
    return [disc];
  }));
step('翻正框架，落下石纹托盘','扶住两根圆管翻正框架。托盘装饰面朝上，从上圈中央放入下层托圈。','双手平托石纹盘，穿过上圈取出。',[stone],
  {caution:{icon:'align',text:'石纹盘完全坐稳后再放玻璃，避免重物磕碰上圈。'}});
task([stone],'snap','平放石纹托盘');
const pads=angles.map((a,i)=>add('G','silicone-'+i,'硅胶防滑垫','Ø 12 × 4 mm','hardware','半透明硅胶','shelf-pin',radial(a,.224,.4425),
  radial(a,.035,.074),[.38+i*.06,.004,.75],zero,shapePart(()=>[
    lathe([[0,-.003],[.002,-.003],[.002,-.001],[.006,-.001],[.006,.0015],[.005,.002],[0,.002]],'plasticLight',0xadaeab)])));
step('压实三点硅胶垫','沿接耳位置按下硅胶垫，逐个确认垫面贴实。','玻璃移开后，从边缘提起硅胶垫。',pads,
  {loupe:{kind:'shelf-pin',anchorPos:pads[0].assembledPos,caption:'玻璃只接触软垫，不直接压在钢圈上'}});
task(pads,'click-latch','扣入硅胶隔垫');
const glass=add('H','smoked-glass','烟灰色钢化玻璃面','Ø 48 × 0.55 cm','panel','烟灰透明钢化玻璃','round-table',[0,.44725,0],
  [0,.25,0],[.18,.003,.23],zero,shapePart(()=>[
    lathe([[0,-.00275],[.239,-.00275],[.24,-.00165],[.24,.00165],[.239,.00275],[0,.00275]],'glass',0x635e64)]));
step('放下烟灰玻璃','双手托住玻璃两侧，居中落在三只硅胶垫上。透过玻璃检查下层托盘是否水平。','双手水平托起玻璃，放到软垫上。',[glass],
  {caution:{icon:'protect',text:'放下时避免玻璃边缘撞击金属，不要按压单侧试稳。'}});
task([glass],'snap','平放烟灰玻璃');
const items=checklist();
export const frotorpModel: FurnitureModelDefinition={
  meta:{id:'ikea-10497580',series:'FRÖTORP',cnName:'弗瑞托普 边桌',articleNumber:'104.975.80',category:'table',categoryLabel:'边桌',
    dimensions:'48 × 48 × 45 cm',subtitle:'烟灰玻璃 · 浅灰石纹双层托盘',materialSummary:'黑色烤漆钢、烟灰钢化玻璃与大理石纹饰面',
    difficulty:'轻松',estimatedMinutes:18,partCount:parts.filter(p=>p.category!=='hardware').length,hardwareCount:parts.filter(p=>p.category==='hardware').length,
    tagline:'烟灰圆玻璃映出下层浅色石纹，三条细钢腿串起两道托圈。',swatchHex:'#635e64',floorRingRadius:.40,
    defaultCameraPos:cameraPos,defaultCameraTarget:cameraTarget,heroCameraPos:[.77,.61,.90],heroCameraTarget:cameraTarget},
  parts,steps,buildTasks,buildParts,prepGuide:{floorSpace:'约 1.7 × 1.6 米，另留玻璃落放区',people:'1 人，可请同伴托住玻璃',checklist:items,
    tools:[{id:'key',name:'内六角扳手',iconKind:'allen-key',required:true,workaround:'可用同规格手动内六角批头。'},
      {id:'pad',name:'软垫',iconKind:'panel-wide',required:false,workaround:'将包装纸箱铺平，用包装衬纸保护玻璃边缘。'}],
    unpackCameraPos:[.1,3.72,1.40],unpackCameraTarget:[0,0,.04],
    unpackCallouts:items.map(f=>({id:f.id,text:f.code!,pos:parts.find(p=>p.id===f.partIds[0])!.unpackPos!,partIds:f.partIds}))}
};
