import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { createRoundedRectShape, createStudioMaterialPalette, finalizeBuiltPart, type StudioSurfaceKey } from '../three/materials';
import type { BuildInteractionKind, BuildTask, FurnitureModelDefinition, PartSpec, PrepGuide, StepSpec, Vec3 } from '../types/furniture';

export const origin: Vec3 = [0, 0, 0];
export const halfTurn = Math.PI;
export const quarterTurn = Math.PI / 2;
export type Piece = { geo: THREE.BufferGeometry; finish: StudioSurfaceKey };
export function rounded(w:number,h:number,d:number, pos:Vec3, finish:StudioSurfaceKey): Piece {
  return {geo:new RoundedBoxGeometry(w,h,d,2,Math.min(.0025,w/4,h/4,d/4)).translate(...pos),finish};
}
export function drum(r:number,h:number,pos:Vec3,finish:StudioSurfaceKey,n=32,lower=r): Piece {
  return {geo:new THREE.CylinderGeometry(r,lower,h,n).translate(...pos),finish};
}

export function deskKit(prefix:string, height:number) {
  const parts:PartSpec[] = [], steps:StepSpec[] = [], buildTasks:BuildTask[] = [];
  const makers = new Map<string,()=>Piece[]>();
  function part(code:string, slug:string, name:string, dimensions:string, material:string, category:PartSpec['category'],
    iconKind:string, assembledPos:Vec3, unpackPos:Vec3, unpackRot:Vec3, explodeOffset:Vec3, make:()=>Piece[], extra:Partial<PartSpec>={}) {
    const id=prefix+'-'+slug;
    const spec:PartSpec={id, partCode:code, enName:slug.replace(/-/g,' '), name,dimensions,specDetail:dimensions,material,
      category,iconKind,assembledPos,assembledRot:origin,unpackPos,unpackRot,explodeOffset,
      approachOffset:explodeOffset.map(v=>v*.5) as Vec3,tip:'',disassembleTip:'',stepIndex:steps.length,...extra};
    parts.push(spec); makers.set(id,make); return spec;
  }
  function step(title:string, description:string, reverse:string, pieces:PartSpec[], extras:Partial<StepSpec>={}, upright=false) {
    const index=steps.length;
    const items=[...new Set(pieces.map(p=>p.partCode!))].map(code=>{
      const group=pieces.filter(p=>p.partCode===code), first=group[0];
      return {code,name:first.name,spec:first.dimensions,iconKind:first.iconKind!,qty:String(group.length),highlightPartIds:group.map(p=>p.id)};
    });
    pieces.forEach(p=>{ if(!p.tip){ p.tip=description; p.disassembleTip=reverse; p.stepIndex=index; } });
    steps.push({index,title,description,tip:description,disassembleTitle:reverse,disassembleDescription:reverse,disassembleTip:reverse,
      stagePose:upright?{pos:origin,rot:origin}:{pos:[0,height,0],rot:[halfTurn,0,0]},
      cameraPos:upright?[1.55,1.45,1.9]:[1.35,1.85,1.65], cameraTarget:[0,upright?height*.52:.25,0],
      partIds:pieces.map(p=>p.id),hardwareSummary:items.map(i=>i.name+' × '+i.qty).join(' · '),needItems:items,
      callouts:items.map(i=>({id:i.code,text:i.code+' · '+i.name,pos:pieces.find(p=>p.partCode===i.code)!.assembledPos,partIds:i.highlightPartIds})),
      ...extras});
  }
  function task(label:string, ps:PartSpec[], interaction:BuildInteractionKind) {
    buildTasks.push({id:ps[0].id+'-task',label,sublabel:steps[steps.length-1].description,partIds:ps.map(p=>p.id),
      primaryPartId:ps[0].id, needsAlignment:interaction==='snap',interaction,guideStepIndex:steps.length-1});
  }
  function finish(meta:Omit<FurnitureModelDefinition['meta'],'hardwareCount'|'partCount'>,tools:PrepGuide['tools']):FurnitureModelDefinition {
    const checklist:PrepGuide['checklist']=[...new Set(parts.map(p=>p.partCode!))].map(code=>{
      const group=parts.filter(p=>p.partCode===code), first=group[0];
      return {id:code,code,name:first.name,spec:first.dimensions,qty:group.length,partIds:group.map(p=>p.id),
        iconKind:first.iconKind!,isHardware:first.category==='hardware'};
    });
    const hardwareCount=parts.filter(p=>p.category==='hardware').length;
    return {meta:{...meta,hardwareCount,partCount:parts.length-hardwareCount},parts,steps,buildTasks,
      prepGuide:{tools,checklist,floorSpace:'约 3 × 3 米，长边一侧留出翻桌空间',people:'2 人抬桌翻正',
        unpackCameraPos:[0,4.5,1.65],unpackCameraTarget:[0,0,0],
        unpackCallouts:checklist.map(c=>({id:c.id,text:c.code+' · '+c.name,pos:parts.find(p=>p.id===c.partIds[0])!.unpackPos!,partIds:c.partIds}))},
      buildParts(){
        const palette=createStudioMaterialPalette();
        return new Map(parts.map(p=>{
          const group=new THREE.Group(), meshes:THREE.Mesh[]=[], edges:THREE.LineSegments[]=[];
          for(const {geo,finish} of makers.get(p.id)!()){
            const material=palette[finish].clone();
            if(finish==='matteCharcoal'){ material.color.setHex(0x252627); material.metalness=.38; }
            const mesh=new THREE.Mesh(geo,material), edge=new THREE.LineSegments(new THREE.EdgesGeometry(geo,45),palette.edge.clone());
            mesh.castShadow=mesh.receiveShadow=true;
            meshes.push(mesh); edges.push(edge); group.add(mesh,edge);
          }
          return [p.id,finalizeBuiltPart(p.id,{group,meshes,edges},false)];
        }));
      }};
  }
  return {part,step,task,finish};
}
const {part,step,task,finish}=deskKit('lagkapten-adils',.73);
const corners=[[-.525,-.225],[.525,-.225],[-.525,.225],[.525,.225]];
const pattern=Array.from({length:5},(_,i)=>[.032*Math.sin(i*2*Math.PI/5),.032*Math.cos(i*2*Math.PI/5)]);
const top=part('A','tabletop','蜂窝芯桌面','120 × 60 × 3.4 cm','白色饰面蜂窝板','panel','panel-wide',
  [0,.713,0],[0,.017,0],[halfTurn,0,0],[0,.25,0],()=>{
    // Drill the underside skin only. The intact upper panel forms the back of each blind bore.
    const skin=createRoundedRectShape(1.198,.598,.003);
    for(const [x,z] of corners) for(const [dx,dz] of pattern) {
      const bore=new THREE.Path();
      bore.absarc(x+dx,-z-dz,.0021,0,2*Math.PI,true);
      skin.holes.push(bore);
    }
    const underside=new THREE.ExtrudeGeometry(skin,{depth:.002,bevelEnabled:false,curveSegments:12})
      .rotateX(-quarterTurn).translate(0,-.017,0);
    return [rounded(1.2,.032,.6,[0,.001,0],'matteWhite'),{geo:underside,finish:'matteWhite'},
      ...corners.flatMap(([x,z])=>pattern.map(([dx,dz])=>drum(.0021,.0002,[x+dx,-.0151,z+dz],'darkHole',12)))];
  });
step('桌面翻扣在包装纸板上','把光面向下，让四组五孔预钻位朝上。','托住长边，将桌面抬离纸板。',[top]);
task('铺好桌面',[top],'snap');

function flange():Piece[] {
  const plate=new THREE.Shape();
  plate.absarc(0,0,.043,0,2*Math.PI,false);
  for(const [x,z] of [...pattern,[0,0]]) {
    const hole=new THREE.Path();
    hole.absarc(x,-z,x===0 && z===0?.005:.003,0,2*Math.PI,true); plate.holes.push(hole);
  }
  return [{geo:new THREE.ExtrudeGeometry(plate,{depth:.003,bevelEnabled:false,curveSegments:16}).rotateX(-quarterTurn).translate(0,-.0015,0),finish:'matteCharcoal'},
    {geo:new THREE.LatheGeometry([[.005,0],[.015,0],[.014,-.004],[.009,-.008],[.005,-.008],[.005,0]].map(([r,y])=>new THREE.Vector2(r,y)),32),finish:'matteCharcoal'}];
}
const plates=corners.map(([x,z],i)=>part('B','mount-'+i,'五孔安装法兰','Ø 86 mm','黑色涂层钢','hardware','washer',
  [x,.6945,z],[-.21+i*.14,.009,.52],[halfTurn,0,0],[x*.16,-.08,z*.18],flange));
step('对齐安装法兰','转动每块圆盘，让五个孔都露出桌面上的预钻点。','拿走四角法兰。',plates,{hardwareBadge:{iconKind:'washer',count:4}});
task('对准四块法兰',plates,'snap');

function woodScrew():Piece[] {
  return [drum(.0046,.003,origin,'steel',24,.005),drum(.0019,.016,[0,.009,0],'steel',16),
    drum(0,.004,[0,.019,0],'steel',16,.0019),
    ...Array.from({length:7},(_,i)=>drum(.0018,.0015,[0,.002+i*.002,0],'metal',16,.0025)),
    rounded(.006,.0004,.001,[0,-.00155,0],'socket'),rounded(.001,.0004,.006,[0,-.00155,0],'socket')];
}
for(const [i,[x,z]] of corners.entries()){
  const screws=pattern.map(([dx,dz],j)=>part('C','wood-screw-'+i+'-'+j,'十字木螺钉','4 × 20 mm','镀锌钢','hardware','screw',
    [x+dx,.6915,z+dz],[-.18+j*.06,.006,.68+i*.045],[0,0,quarterTurn],[x*.2+dx,-.16,z*.2+dz],woodScrew,{screwAxis:'y'}));
  const where=['左后','右后','左前','右前'][i];
  step('固定'+where+'法兰','五颗先各带入几圈，隔孔轮流拧紧，直到盘面贴平。','托住法兰，逐颗退出木螺钉。',screws,{
    hardwareBadge:{iconKind:'screw',count:5},loupe:{kind:'cam-bolt',anchorPos:screws[0].assembledPos,caption:'十字批头垂直压入钉头'},
    caution:{icon:'protect',text:'盘面贴合即可停手，继续用力容易拧滑板芯。'}});
  task('拧紧'+where+'五颗螺钉',screws,'screw');
}
const legs=corners.map(([x,z],i)=>part('D','leg-'+i,'圆管桌腿','Ø 40 × 68 cm','黑色粉末涂层钢','leg','rail',
  [x,.351,z],[0,.021,-.42-i*.08],[0,0,quarterTurn],[x*.45,-.25,z*.6],()=>[
    drum(.020,.674,origin,'matteCharcoal',48), drum(.017,.005,[0,.339,0],'socket'),
    drum(.005,.014,[0,.348,0],'steel',24),drum(.018,.004,[0,-.338,0],'rubber')],{screwAxis:'y'}));

step('逐根旋入圆管桌腿','握紧钢管靠近盘面的一端，沿中心螺纹旋入，直到管口贴合法兰。','扶住法兰，逆向旋松各根桌腿。',legs);
legs.forEach((p,i)=>task('旋紧'+['左后','右后','左前','右前'][i]+'桌腿',[p],'screw'));
const pads=corners.map(([x,z],i)=>part('E','glide-'+i,'微调脚垫','Ø 38 mm','防滑塑料与钢芯','hardware','washer',
  [x,.006,z],[.43+i*.07,.006,.53],origin,[x*.5,-.37,z*.7],()=>[
    drum(.019,.009,[0,-.0015,0],'rubber',32,.017), drum(.009,.016,[0,.011,0],'socket'),
    drum(.0193,.002,[0,.003,0],'matteCharcoal')]));
step('扣入脚垫','将脚垫的定位芯推入管口，确认四只脚垫都已就位。','沿管轴拔出脚垫。',pads,{hardwareBadge:{iconKind:'washer',count:4}});
task('压入四个脚垫',pads,'click-latch');
step('翻正并调平','两人托住桌面长边翻正，轻压四角，旋出悬空一角的脚垫。','两人将桌面翻扣回纸板。',pads,
  {caution:{icon:'two-people',text:'抬离地面再翻转，避免让单根桌腿承受桌面重量。'},hardwareBadge:{iconKind:'washer',count:4}},true);
export const lagkaptenAdilsModel:FurnitureModelDefinition=finish({id:'lagkapten-adils',series:'LAGKAPTEN / ADILS',cnName:'拉格开普 / 阿迪斯 书桌',articleNumber:'094.167.59',
  category:'desk',categoryLabel:'书桌',dimensions:'120 × 60 × 73 cm',subtitle:'蜂窝芯桌面 · 独立圆管腿',materialSummary:'白色饰面板、涂层钢和微调脚垫',
  difficulty:'轻松',estimatedMinutes:25,tagline:'四组五孔法兰藏在白色桌面下，黑色圆管腿各自旋入。',
  swatchHex:'#f4f1e9',floorRingRadius:.9,defaultCameraPos:[1.5,1.18,1.7],defaultCameraTarget:[0,.38,0],heroCameraPos:[1.3,1,1.65],heroCameraTarget:[0,.39,0]},
  [{id:'driver',name:'十字螺丝刀',iconKind:'screw',required:true,workaround:'可用带匹配十字批头的手动棘轮柄。'},
   {id:'pad',name:'软垫',iconKind:'panel-wide',required:false,workaround:'摊开原包装纸箱垫住桌面。'}]);
