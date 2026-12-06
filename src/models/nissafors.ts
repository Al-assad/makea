import * as THREE from 'three';
import { createRoundedRectShape } from '../three/materials';
import type { FurnitureModelDefinition, StepSpec, Vec3 } from '../types/furniture';
import { drum, origin, quarterTurn, rounded, type Piece } from './lagkaptenAdils';
import { fastener, guidedKit, rod } from './norberg';

export const sides=[-1,1] as const;

// Bend radius is represented by quadratic corner arcs. The straight stretches
// between bends keep the wire frames and pressed handles visibly different.
export function bentWire(points:Vec3[], radius:number, bend:number, finish:Piece['finish']):Piece {
  const vertices=points.map(p=>new THREE.Vector3(...p));
  const path=new THREE.CurvePath<THREE.Vector3>();
  let current=vertices[0];
  for(let i=1;i<vertices.length-1;i++){
    const vertex=vertices[i];
    const before=vertices[i-1].clone().sub(vertex), after=vertices[i+1].clone().sub(vertex);
    const trim=Math.min(bend,before.length()*.45,after.length()*.45);
    const entry=vertex.clone().add(before.normalize().multiplyScalar(trim));
    const exit=vertex.clone().add(after.normalize().multiplyScalar(trim));
    path.add(new THREE.LineCurve3(current,entry));
    path.add(new THREE.QuadraticBezierCurve3(entry,vertex,exit));
    current=exit;
  }
  path.add(new THREE.LineCurve3(current,vertices[vertices.length-1]));
  return {geo:new THREE.TubeGeometry(path,Math.max(32,vertices.length*14),radius,10,false),finish};
}

// A swivel bearing above an offset fork lets the wheel trail as the cart turns.
export function swivelCaster(r:number,finish:Piece['finish']):Piece[] {
  const offset=r*.69, halfWidth=r*.30;
  const rim=new THREE.LatheGeometry([
    [r*.38,-halfWidth],[r*.78,-halfWidth],[r*.94,-halfWidth*.83],[r,-halfWidth*.56],
    [r,halfWidth*.56],[r*.94,halfWidth*.83],[r*.78,halfWidth],[r*.38,halfWidth],[r*.38,-halfWidth],
  ].map(([a,b])=>new THREE.Vector2(a,b)),32);
  return [
    {geo:rim.rotateZ(quarterTurn).translate(0,0,offset),finish:'rubber'},
    rod([-halfWidth,0,offset],[halfWidth,0,offset],r*.53,finish),
    ...sides.flatMap(s=>[
      bentWire([[s*(halfWidth+.001),0,offset],[s*(halfWidth+.002),r*.80,0],[0,r*1.04,0]],.003,.004,finish),
      rod([s*halfWidth,0,offset],[s*(halfWidth+.0035),0,offset],r*.18,'metal',16),
    ]),
    drum(r*.56,.006,[0,r*1.09,0],finish),
    drum(r*.40,.004,[0,r*1.23,0],'metal'),
    drum(.004,.022,[0,r*1.23+.012,0],'steel',16),
  ];
}
export function onSide(halfWidth:number,height:number):Partial<StepSpec>{
  return {
    stagePose:{pos:[0,halfWidth,0],rot:[0,0,quarterTurn]},
    cameraPos:[.92,1.20,1.24],
    cameraTarget:[-height*.5,halfWidth*.8,0],
  };
}

const {part,guide,task,finish}=guidedKit('nissafors',.83);
const black='matteCharcoal', steel='黑色粉末涂层钢';
const sidePose=onSide(.253,.83);
const upright={cameraPos:[.90,.96,1.20] as Vec3,cameraTarget:[0,.43,0] as Vec3};
const xPost=.242, zPost=.138;
const levels=[.114,.393,.681];

function endFrame(hasHandle:boolean):Piece[] {
  return [
    ...sides.flatMap(s=>[
      rounded(.018,.665,.018,[0,0,s*zPost],black),
      rounded(.017,.011,.017,[0,-.335,s*zPost],'socket'),
      ...(hasHandle?[]:[rounded(.018,.006,.018,[0,.334,s*zPost],'plasticLight')]),
    ]),
    ...levels.map(y=>rounded(.017,.022,.279,[0,y-.394,0],black)),
    ...levels.flatMap(y=>sides.map(s=>rounded(.014,.016,.026,[0,y-.379,s*.116],black))),
  ];
}
function frame(end:number) {
  const left=end<0;
  return part(left?'A':'C',left?'handle-end':'plain-end',left?'推手端钢架':'封口端钢架',
    '67 × 30 cm',steel,'frame','panel-tall',[end*xPost,.394,0],
    [end*.66,.012,0],[0,0,quarterTurn],[end*.20,.015,0],()=>endFrame(left));
}
const left=frame(-1);
guide('平放推手端钢架','把顶端留有两个管口的钢架外侧朝下放在纸板上。三道短横档朝内。',
  '从纸板上抬起推手端钢架。',[left],[-xPost,.393,zPost],
  '短横档用于承托各层托盘',{icon:'protect',text:'在钢架外侧垫纸，防止涂层擦伤。'},'shelf-pin',false,sidePose);
task('摆放推手端钢架',[left],'snap');

function pressedTray(vented:boolean):Piece[] {
  const floor=createRoundedRectShape(.475,.277,.009);
  if(vented) {
    for(let row=0;row<6;row++)for(let col=0;col<14;col++){
      const hole=new THREE.Path(),x=(col-6.5)*.032,z=(row-2.5)*.038;
      hole.absellipse(x,z,.010,.0036,0,Math.PI*2,true,0);
      floor.holes.push(hole);
    }
  }
  const geo=new THREE.ExtrudeGeometry(floor,{depth:.0025,bevelEnabled:false,curveSegments:6}).rotateX(-quarterTurn);
  return [
    {geo,finish:black},
    ...sides.flatMap(s=>[
      rounded(.475,.038,.002,[0,.0215,s*.138],black),
      rounded(.002,.038,.274,[s*.237,.0215,0],black),
      rounded(.474,.004,.006,[0,.0385,s*.134],black),
      rounded(.006,.004,.272,[s*.233,.0385,0],black),
    ]),
  ];
}
const trays=levels.map((y,i)=>part(i===2?'D':'B','tray-'+i,i===2?'实底顶层托盘':'冲孔折边托盘','47.5 × 27.7 × 3.8 cm',
  steel,'panel','panel-wide',[0,y+.011,0],[0,.004,-.44+i*.34],origin,
  [0,(i-1)*.18,.13+i*.035],()=>pressedTray(i!==2)));
for(const [i,tray] of trays.entries()){
  const level=['底','中','顶'][i];
  guide('放入'+level+'层托盘','托住托盘自由端，让折边朝向车顶。将短边搭在对应横档上。',
    '扶住托盘，从横档的承托面移开。',[tray],[-.233,levels[i]+.014,0],
    level+'层的短折边落在横档内侧',{icon:'align',text:'短边应贴紧钢架，两侧折边保持平行。'},'shelf-pin',false,sidePose);
  task('定位'+level+'层托盘',[tray],'snap');
}
const right=frame(1);
guide('合上封口端钢架','从上方放上另一片钢架，让三道横档同时托住三个托盘的自由端。',
  '扶住三个托盘后移开封口端钢架。',[right],[xPost,.393,0],
  '三层横档的位置与托盘对应',{icon:'align',text:'确认三个托盘都落座，再装螺栓。'},'shelf-pin',false,sidePose);
task('合拢第二片侧架',[right],'snap');

const bolts=sides.flatMap((s,i)=>levels.flatMap((y,j)=>sides.map((end,k)=>part('E','tray-bolt-'+i+'-'+j+'-'+k,
  '托盘锁紧螺栓','M5 × 18 mm','镀锌钢','hardware','screw',[s*.251,y+.023,end*.131],
  [-.37+j*.056,.005,.66+i*.096+k*.040],[0,0,quarterTurn],[s*.24,.02,end*.08],()=>fastener(.018,true),
  {screwAxis:'x',assembledRot:[0,0,s*quarterTurn]}))));
guide('锁紧各层托盘','先带入每层的螺栓，再按对角顺序锁紧。每个短边固定两处。',
  '侧放车体并托住托盘，由上至下松开螺栓。',bolts,bolts[0].assembledPos,
  '螺栓从立柱外侧进入托盘短边',{icon:'protect',text:'板边平贴后停手，避免压变形。'},'cam-bolt',false,
  {...sidePose,usesAllenKey:true});
for(const [i,name] of ['底层','中层','顶层'].entries()){
  task('紧固'+name+'四角',bolts.filter((_,n)=>Math.floor((n%6)/2)===i),'screw');
}

const wheels=sides.flatMap((s,i)=>sides.map((end,j)=>part('F','swivel-wheel-'+i+'-'+j,'万向轮','Ø 50 mm','钢叉与橡胶轮',
  'hardware','washer',[s*xPost,.025,end*zPost],[.10+i*.09,.026,.65+j*.096],origin,[s*.13,-.17,end*.12],
  ()=>swivelCaster(.025,black),{assembledRot:[0,-s*quarterTurn,0]})));
guide('压入四只万向轮','沿着立柱底部的管口推入轮杆，压到定位环就位，再轻拉轮座确认。',
  '握住轮座，沿管轴将轮杆拔出。',wheels,wheels[0].assembledPos,
  '轮杆进入立柱底端的衬套',{icon:'protect',text:'握轮叉操作，手指避开轮面与钢叉之间。'},'shelf-pin',false,sidePose);
task('装好推手端脚轮',wheels.slice(0,2),'click-latch');
task('装好另一端脚轮',wheels.slice(2),'click-latch');

const handle=part('G','u-handle','高拱 U 形推手','28 × 12 cm',steel,'rail','rail',
  [-xPost,.727,0],[.38,.011,.47],[0,0,quarterTurn],[-.14,.20,0],()=>[
    bentWire([[0,-.015,-zPost],[0,.094,-zPost],[0,.094,zPost],[0,-.015,zPost]],.0085,.046,black),
    ...sides.map(s=>drum(.006,.024,[0,-.020,s*zPost],'metal')),
  ]);
guide('扶正车体，扣入推手','扶住上下横档，将推车立在四轮上。让 U 形推手两端同时进入钢架顶端，压至肩部贴平。',
  '稳住车体，解除连接后将推手向上抽出。',[handle],[-xPost,.727,zPost],
  '推手的两端都要坐入管口',{icon:'align',text:'试推前检查四轮都已落地。'},'shelf-pin',true,upright);
task('扣入 U 形推手',[handle],'click-latch');

export const nissaforsModel:FurnitureModelDefinition=finish({
  id:'ikea-90623725',series:'NISSAFORS',cnName:'耐斯弗思 手推车',articleNumber:'906.237.25',
  category:'storage',categoryLabel:'手推车',dimensions:'50.5 × 30 × 83 cm',
  subtitle:'折边钢托盘 · 高拱推手',materialSummary:'粉末涂层钢、钢制轮叉与橡胶轮',
  difficulty:'轻松',estimatedMinutes:25,tagline:'三层黑钢托盘夹在两片端架之间，单侧高拱推手高出顶盘。',
  swatchHex:'#292b2c',floorRingRadius:.55,defaultCameraPos:[.93,.93,1.14],defaultCameraTarget:[0,.415,0],
  heroCameraPos:[-.88,.93,1.18],heroCameraTarget:[0,.43,0],
},[
  {id:'hex',name:'内六角扳手',iconKind:'allen-key',required:true,workaround:'可用尺寸匹配的手动六角批头。'},
  {id:'pad',name:'防刮软垫',iconKind:'panel-wide',required:false,workaround:'可用摊开的包装纸箱保护涂层。'},
]);
Object.assign(nissaforsModel.prepGuide!,{
  floorSpace:'约 1.8 × 1.8 米，留出侧放钢架的位置',people:'1 人组装',
  unpackCameraPos:[0,3.20,1.12],unpackCameraTarget:[0,0,.10],
});
