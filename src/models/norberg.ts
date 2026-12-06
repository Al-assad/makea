import * as THREE from 'three';
import { createRoundedRectShape } from '../three/materials';
import type { FurnitureModelDefinition, LoupeKind, PartSpec, StepCaution, StepSpec, Vec3 } from '../types/furniture';
import { deskKit, drum, origin, quarterTurn, rounded, type Piece } from './lagkaptenAdils';

export function between(piece:Piece, a:Vec3, b:Vec3):Piece {
  const start=new THREE.Vector3(...a), direction=new THREE.Vector3(...b).sub(start);
  piece.geo.applyQuaternion(new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0,1,0),direction.clone().normalize()));
  piece.geo.translate(...start.addScaledVector(direction,.5).toArray());
  return piece;
}
export function rod(a:Vec3,b:Vec3,r:number,finish:Piece['finish'],segments=24) {
  return between(drum(r,Math.hypot(b[0]-a[0],b[1]-a[1],b[2]-a[2]),origin,finish,segments),a,b);
}
export function member(a:Vec3,b:Vec3,w:number,d:number,finish:Piece['finish']) {
  return between(rounded(w,Math.hypot(b[0]-a[0],b[1]-a[1],b[2]-a[2]),d,origin,finish),a,b);
}
export function fastener(length:number,hex=false):Piece[] {
  const finish=hex?'metal':'steel';
  const head=new THREE.Shape();
  head.absarc(0,0,.005,0,2*Math.PI,false);
  const recess=new THREE.Path();
  const path=hex?Array.from({length:6},(_,i)=>[2.7*Math.cos(i*Math.PI/3),2.7*Math.sin(i*Math.PI/3)]):
    [[-.65,3],[.65,3],[.65,.65],[3,.65],[3,-.65],[.65,-.65],[.65,-3],[-.65,-3],[-.65,-.65],[-3,-.65],[-3,.65],[-.65,.65]];
  path.forEach(([x,y],i)=>{
    if(i===0) recess.moveTo(x/1000,y/1000);
    else recess.lineTo(x/1000,y/1000);
  });
  recess.closePath();head.holes.push(recess);
  return [{geo:new THREE.ExtrudeGeometry(head,{depth:.0028,bevelEnabled:false}).rotateX(-quarterTurn).translate(0,-.002,0),finish},
    drum(.0048,.001,[0,.001,0],'socket'),drum(.0024,length,[0,length/2+.001,0],finish,16),
    ...Array.from({length:5},(_,i)=>drum(.0022,.0015,[0,length*(.5+i*.1),0],finish,16,.003))];
}

// Each instruction focuses the loupe on the particular mating surface used in the step.
export function guidedKit(prefix:string,height:number) {
  const kit=deskKit(prefix,height);
  function guide(title:string,description:string,reverse:string,pieces:PartSpec[],
    focus:Vec3,caption:string,caution:StepCaution,kind:LoupeKind='cam-bolt',upright=false,extra:Partial<StepSpec>={}) {
    kit.step(title,description,reverse,pieces,{
      hardwareBadge:{iconKind:pieces[0].iconKind!,count:pieces.length,label:pieces[0].name},
      loupe:{kind,anchorPos:focus,caption},caution,...extra},upright);
  }
  return {...kit,guide};
}

const {part,guide,task,finish}=guidedKit('norberg',.74);
const white='matteWhite';
const signs=[-1,1];
const bracket='白色涂层钢';
const wallZ=-.30;

function drilledPlate(
  width:number,
  height:number,
  thickness:number,
  holes:readonly (readonly [number,number])[],
  rearFace:number,
):Piece {
  const shape=createRoundedRectShape(width,height,.004);
  for(const [x,y] of holes) {
    const path=new THREE.Path();
    path.absarc(x,y,.0042,0,Math.PI*2,true);
    shape.holes.push(path);
  }
  const geo=new THREE.ExtrudeGeometry(shape,{
    depth:thickness,
    bevelEnabled:false,
    curveSegments:12,
  });
  return {geo:geo.translate(0,0,rearFace),finish:white};
}

// Upright wall plane is z = -.30. The rear rail and pivot spine share that plane.
const rail=part('A','wall-rail','墙面横向背条','74 × 8 cm',bracket,'rail','rail',
  [0,.677,wallZ+.011],[0,.012,-.60],[quarterTurn,0,0],[0,.12,-.15],()=>[
    drilledPlate(.735,.072,.003,[[-.30,0],[.30,0]],-.0105),
    rounded(.735,.004,.022,[0,.038,0],white),
    rounded(.735,.004,.022,[0,-.038,0],white),
  ]);
guide(
  '找平墙面背条','在选定墙面托住背条，校正水平后通过安装孔标记固定位置。','托住背条，从墙面取下。',
  [rail],[-.30,.677,-.295],'通过两端安装孔标记水平线',
  {icon:'wall',text:'确认墙体可承重，并避开暗埋管线。'},'wall-bracket',true);
task('定位墙面背条',[rail],'snap');

const spine=part('B','pivot-spine','支臂竖向底座','41 × 4 cm',bracket,'frame','rail',
  [0,.49,-.282],[.52,.014,-.05],[quarterTurn,0,0],[.12,-.07,-.10],()=>[
    drilledPlate(.041,.407,.004,[[0,.03],[0,-.177]],-.017),
    ...signs.map(s=>rounded(.041,.005,.032,[0,s*.182,0],white)),
    ...signs.map(s=>drum(.009,.028,[0,s*.167,.008],'metal'))]);
guide(
  '定位中央竖座','将竖座上端对准背条中央，使上下两只轴套保持同轴。','扶住竖座，从背条中央分离。',
  [spine],[0,.657,-.274],'两只轴套在同一竖线上',
  {icon:'align',text:'用水平尺检查竖座，避免支臂偏摆。'},'wall-bracket',true);
task('对齐竖向支座',[spine],'snap');

const anchorSites:Vec3[]=[[-.30,.677,-.296],[.30,.677,-.296],[0,.52,-.295],[0,.313,-.295]];
const fixings=anchorSites.map((p,i)=>part('C','wall-fastener-'+i,'墙体紧固件（示意）','按墙材选配','金属','hardware','screw',
  p,[-.20+i*.075,.008,.60],[0,0,quarterTurn],[0,.03,.17],()=>fastener(.045),{screwAxis:'z',assembledRot:[-quarterTurn,0,0]}));
guide(
  '固定背条和竖座','使用与墙材和荷载相适配的固定件，将背条和竖座紧固在墙上。','先卸去活动部件，托住背条和竖座后退出固定件。',
  fixings,anchorSites[0],'紧固件应贴合安装面',
  {icon:'wall',text:'固定件随墙材选择，模型所示形状和长度仅用于定位。'},'wall-bracket',true);
task('固定横向背条',fixings.slice(0,2),'screw');
task('固定下方竖座',fixings.slice(2),'screw');

const ledge=part('D','fixed-ledge','墙边固定窄台','74 × 9 cm','白色饰面板','panel','panel-wide',
  [0,.729,-.254],[0,.036,-.42],origin,[0,.20,-.06],()=>[
    rounded(.74,.022,.092,origin,white),
    ...signs.map(s=>rounded(.038,.026,.027,[s*.28,-.023,-.029],white))]);
guide(
  '装好墙边窄台','将窄台后沿贴墙，使底部固定耳坐入背条。','托住窄台前沿，将固定耳向上退出。',
  [ledge],[.28,.706,-.283],'固定耳落入背条上缘',
  {icon:'align',text:'检查两端都已落座，再安装活动桌面。'},'wall-bracket',true);
task('装入固定窄台',[ledge],'snap');

const brace=part('E','swing-brace','三角折叠支臂','43 × 34 cm',bracket,'frame','panel-tall',
  [0,.493,-.274],[-.58,.019,0],[0,0,quarterTurn],[.20,-.12,.13],()=>[
    member([0,-.164,0],[0,.194,0],.021,.022,white),
    member([0,.194,0],[0,.194,.429],.024,.028,white),
    member([0,-.152,.009],[0,.188,.416],.021,.024,white),
    ...signs.map(s=>drum(.008,.023,[0,s*.16,0],'steel')),
    rounded(.031,.012,.043,[0,.214,.402],'plasticLight')]);
guide(
  '展开三角支臂','把支臂后端接入竖座轴套，向前展开到与墙面垂直。','托住支臂，转向墙面后从轴套中提起。',
  [brace],[0,.653,-.274],'支臂围绕竖轴侧向折叠',
  {icon:'protect',text:'展开时握住外端，手指避开竖座铰接处。'},'shelf-pin',true);
task('接合三角支臂',[brace],'click-latch');

const hinges=signs.map((s,i)=>part('F','hinge-'+i,'桌面折叠合页','68 × 42 mm','镀锌钢','hardware','rail',
  [s*.223,.717,-.207],[.16+i*.10,.005,.61],origin,[s*.12,-.10,.07],()=>[
    ...signs.map(end=>rounded(.066,.002,.019,[0,.001,end*.012],'metal')),
    ...[-1,0,1].map(n=>rod([n*.021-.010,0,0],[n*.021+.010,0,0],.0036,'steel')),
    rod([-.034,0,0],[.034,0,0],.002,'socket')]));
guide(
  '对准桌面铰链','将两只合页展开，轴筒与固定窄台的前边平行。','托住活动页片，从窄台边缘取下合页。',
  hinges,hinges[0].assembledPos,'轴筒对齐桌面分缝',
  {icon:'align',text:'两只合页保持同轴，以免折叠时卡住。'},'cam-bolt',true);
task('定位左右合页',hinges,'snap');

const leaf=part('G','drop-leaf','折叠桌面','74 × 50.6 cm','白色饰面板','panel','panel-wide',
  [0,.729,.046],[0,.011,-.07],origin,[0,.22,.21],()=>[
    rounded(.74,.022,.506,origin,white),
    ...signs.map(s=>rounded(.048,.001,.013,[s*.223,-.011,-.237],'plasticLight'))]);
guide(
  '托住活动桌面','一人扶住活动桌面，另一人将后边与固定窄台对齐，支臂位于桌面中线下。','松开合页后，两人将活动桌面从支臂上抬走。',
  [leaf],[0,.718,.128],'支臂顶垫抵住桌面底部',
  {icon:'two-people',text:'固定合页前保持托举，避免桌面意外翻落。'},'wall-bracket',true);
task('对齐活动桌面',[leaf],'snap');

const screws=hinges.flatMap((hinge,i)=>signs.flatMap((end,j)=>signs.map((s,k)=>part('H','hinge-screw-'+i+'-'+j+'-'+k,
  '合页木螺钉','3.5 × 15 mm','镀锌钢','hardware','screw',
  [hinge.assembledPos[0]+s*.020,.716,-.207+end*.014],[-.20+k*.044+i*.16,.005,.70+j*.04],
  [0,0,quarterTurn],[s*.03,-.15,end*.04],()=>fastener(.015),{screwAxis:'y'}))));
guide(
  '锁紧活动页片','先带入两侧螺钉，确认分缝均匀，再将合页固定在两块板底。','请人托住活动板，从两侧交替退出螺钉。',
  screws,screws[0].assembledPos,'螺钉穿过合页进入桌面底部',
  {icon:'protect',text:'手动拧紧，避免损坏薄桌板。'},'cam-bolt',true);
task('紧固两组合页',screws,'screw');

const latch=part('I','brace-catch','支臂锁定卡扣','45 × 30 mm','弹性塑料与钢','hardware','washer',
  [0,.708,.128],[.41,.013,.61],origin,[.11,-.10,.18],()=>[
    rounded(.046,.004,.030,[0,.007,0],'plasticLight'),
    ...signs.map(s=>rounded(.005,.022,.030,[s*.017,-.003,0],'plasticLight')),
    rounded(.025,.004,.012,[.022,-.013,0],'metal')]);
guide(
  '扣住支臂，检查折叠','让卡扣夹住支臂顶端。试折时托住桌面，先释放卡扣，再将支臂转向墙面。','一手托住桌面，另一手释放卡扣。',
  [latch],latch.assembledPos,'支臂顶端卡在两片夹爪之间',
  {icon:'protect',text:'清空桌面后再解锁，托住前沿缓慢放下。'},'shelf-pin',true);
task('锁定展开位置',[latch],'click-latch');

export const norbergModel:FurnitureModelDefinition=finish({id:'ikea-90365793',series:'NORBERG',cnName:'诺伯格 壁装折叠桌',
  articleNumber:'903.657.93',category:'table',categoryLabel:'壁装折叠桌',dimensions:'74 × 60 × 74 cm',subtitle:'固定窄台 · 侧折三角支臂',
  materialSummary:'白色饰面板、涂层钢与铰链',difficulty:'适中',estimatedMinutes:40,
  tagline:'打开时三角支臂托住桌面，放下后墙边仍留一条窄台。',swatchHex:'#f0eee9',
  floorRingRadius:.75,defaultCameraPos:[1.22,1.10,1.66],defaultCameraTarget:[0,.52,0],heroCameraPos:[1.10,1.05,1.49],heroCameraTarget:[0,.52,0]},
  [{id:'level',name:'水平尺',iconKind:'rail',required:true,workaround:'可用校准过的激光水平仪。'},
    {id:'drill',name:'墙体钻具及匹配固定件',iconKind:'screw',required:true,workaround:'可请熟悉该墙体的安装人员完成固定。'},
    {id:'driver',name:'十字螺丝刀',iconKind:'screw',required:true,workaround:'可使用带匹配十字批头的手动柄。'}]);
Object.assign(norbergModel.prepGuide!,{floorSpace:'墙前留出约 1.6 × 1.4 米，并清空活动桌面的翻折范围',people:'2 人配合定位背条、托住活动桌面',
  unpackCameraPos:[0,3.05,1.2],unpackCameraTarget:[0,0,.04]});
