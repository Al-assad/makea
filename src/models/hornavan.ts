import * as THREE from 'three';
import type { FurnitureModelDefinition, Vec3 } from '../types/furniture';
import { drum, origin, quarterTurn, type Piece } from './lagkaptenAdils';
import { fastener, guidedKit, rod } from './norberg';
import { bentWire, onSide, sides, swivelCaster } from './nissafors';

const {part,guide,task,finish}=guidedKit('hornavan',.77);
const white='matteWhite', coated='白色粉末涂层钢';
const xPost=.233, zPost=.119;
const tiers=[.112,.377,.642];
const railY=.084;
const pose=onSide(.240,.77);
const standing={
  cameraPos:[.87,.90,1.05] as Vec3,
  cameraTarget:[0,.39,0] as Vec3,
};

// The end portals are each bent from a single narrow tube; the basket rims
// hang from the thinner transverse wires welded between their uprights.
function portal():Piece[]{
  const result:Piece[]=[
    bentWire([
      [0,-.351,-zPost],
      [0,.3605,-zPost],
      [0,.3605,zPost],
      [0,-.351,zPost],
    ],.0065,.023,white),
    ...sides.map(s=>drum(.0068,.010,[0,-.350,s*zPost],'plasticLight')),
  ];
  for(const y of tiers){
    result.push(rod([0,y-.403+.064,-zPost],[0,y-.403+.064,zPost],.0035,white));
  }
  return result;
}
function endFrame(sign:number) {
  return part('A','portal-'+(sign<0?'left':'right'),'细管拱形端架','72 × 26 cm',coated,'frame','panel-tall',
    [sign*xPost,.403,0],[sign*.61,.008,-.17],[0,0,quarterTurn],
    [sign*.21,.025,0],portal);
}
const first=endFrame(-1);
guide(
  '侧放第一片端架',
  '把一片白色端架平放在软垫上，让四周都留有伸手的空间。拱形端为车顶。',
  '托起端架，避免在地面上拖动细管。',
  [first],[-xPost,railY,-zPost],'开口管端用于接入脚轮',
  {icon:'protect',text:'用纸板垫住焊接横丝，避免擦伤白色表面。'},'shelf-pin',false,pose,
);
task('摆放第一片拱形端架',[first],'snap');

const ties=sides.map((end,i)=>part('B','base-rail-'+i,'底部连接管','46 × 1.2 cm',coated,'rail','rail',
  [0,railY,end*zPost],[0,.008,-.72-i*.05],origin,
  [0,-.11,end*.13],()=>[
    rod([-.226,0,0],[.226,0,0],.006,white),
    ...sides.map(s=>rod([s*.223,0,0],[s*.234,0,0],.0037,'metal',16)),
  ]));
guide(
  '接上底部两根连接管',
  '分别将两根连接管端部的定位芯插入端架底部。保持两管平行，另一端暂时托住。',
  '从端架下部沿轴线退出两根连接管。',
  ties,[-xPost,railY,-zPost],'连接管抵住端架内面',
  {icon:'align',text:'连接管两端的肩部应与端架贴合。'},'shelf-pin',false,pose,
);
task('插入前后连接管',ties,'snap');

const second=endFrame(1);
guide(
  '合上另一片端架',
  '将第二片端架的底孔对准两根连接管，同时压合前后两个接头。',
  '扶住连接管，再将第二片端架提离。',
  [second],[xPost,railY,zPost],'两片端架的拱顶朝向同一端',
  {icon:'align',text:'确认两只拱架平行，再收紧底部螺钉。'},'shelf-pin',false,pose,
);
task('合拢第二片拱架',[second],'snap');

const screws=sides.flatMap((s,i)=>sides.map((end,j)=>part('C','base-screw-'+i+'-'+j,'连接管螺钉','M4 × 16 mm','镀锌钢',
  'hardware','screw',[s*.240,railY,end*zPost],[-.27+j*.05,.006,.68+i*.055],[0,0,quarterTurn],
  [s*.25,-.055,end*.10],()=>fastener(.016),{screwAxis:'x',assembledRot:[0,0,s*quarterTurn]})));
guide(
  '锁紧四个底部接头',
  '从端架外侧带入螺钉。等四个接头都已对准，再交替拧紧。',
  '先把车体侧放，再从端架外侧松开螺钉。',
  screws,screws[0].assembledPos,'螺钉穿过端架进入连接管',
  {icon:'protect',text:'手动收紧，避免挤扁细管。'},'cam-bolt',false,pose,
);
task('固定左端两颗螺钉',screws.slice(0,2),'screw');
task('固定右端两颗螺钉',screws.slice(2),'screw');

const wheels=sides.flatMap((s,i)=>sides.map((end,j)=>part('D','bath-caster-'+i+'-'+j,'万向轮','Ø 44 mm','涂层轮叉与橡胶轮',
  'hardware','washer',[s*xPost,.022,end*zPost],[.06+i*.084,.022,.67+j*.093],origin,
  [s*.14,-.16,end*.12],()=>swivelCaster(.022,'plasticLight'),{assembledRot:[0,-s*quarterTurn,0]})));
guide(
  '安装四只脚轮',
  '将轮杆推入四个细管开口，直到轮座靠住管端。检查每只轮叉能自由旋转。',
  '握住轮座，从端架下端将轮杆直线拔出。',
  wheels,wheels[0].assembledPos,'轮座压到白色衬套下沿',
  {icon:'protect',text:'压住轮座操作，避免夹住手指。'},'shelf-pin',false,pose,
);
task('扣入一侧脚轮',wheels.slice(0,2),'click-latch');
task('扣入另一侧脚轮',wheels.slice(2),'click-latch');

function rim(x:number,z:number,y:number,r:number):Piece{
  // Start midway along a straight edge so all four corners have a radius.
  return bentWire([
    [0,y,-z],[x,y,-z],[x,y,z],[-x,y,z],[-x,y,-z],[0,y,-z],
  ],r,.013,white);
}
function wireBasket():Piece[]{
  const x=.224, z=.115, h=.065;
  const mesh:Piece[]=[
    rim(x,z,h,.003),
    rim(x-.010,z-.010,0,.0027),
    rim(x-.005,z-.005,h*.5,.0017),
  ];
  // Each U-shaped crosswire is continuous across the floor and both long sides.
  for(let i=0;i<19;i++){
    const u=(i-9)*.0225;
    mesh.push(bentWire([
      [u,h,-z],[u,.003,-z+.009],[u,0,-z+.014],
      [u,0,z-.014],[u,.003,z-.009],[u,h,z],
    ],.00135,.004,white));
  }
  for(let i=0;i<9;i++){
    const v=(i-4)*.0235;
    mesh.push(bentWire([
      [-x,h,v],[-x+.009,.003,v],[-x+.014,-.0026,v],
      [x-.014,-.0026,v],[x-.009,.003,v],[x,h,v],
    ],.00135,.004,white));
  }
  for(const end of sides)for(const s of sides){
    mesh.push(bentWire([
      [end*(x-.005),h-.020,s*.078],[end*x,h+.006,s*.078],
      [end*(x+.014),h+.006,s*.078],[end*(x+.014),h-.007,s*.078],
    ],.0022,.004,white));
  }
  return mesh;
}
for(const [i,y] of tiers.entries()){
  const name=['底层','中层','顶层'][i];
  const basket=part('E','wire-basket-'+i,'镂空钢丝篮','45 × 23 × 6.5 cm',coated,'panel','panel-wide',
    [0,y,0],[0,.004,-.415+i*.30],origin,
    [0,i*.13+.07,.16+i*.025],wireBasket);
  guide(
    (i===0?'扶正车架，挂好':'挂好')+name+'网篮',
    (i===0?'握住拱架，把车架扶到四轮着地。':'')+'提住网篮两端，将四个弯钩跨过对应高度的焊接横丝，再缓缓放下。',
    '提起'+name+'网篮，让四只弯钩脱离两端横丝。',
    [basket],[-xPost,y+.065,-.078],name+'弯钩向下包住横丝',
    {icon:'align',text:'四个挂点必须处于同一层，篮底应保持水平。'},'shelf-pin',true,standing,
  );
  task('挂入'+name+'钢丝篮',[basket],'click-latch');
}

export const hornavanModel:FurnitureModelDefinition=finish({
  id:'ikea-90613905',series:'HORNAVAN',cnName:'霍纳文 推车',articleNumber:'906.139.05',
  category:'storage',categoryLabel:'浴室推车',dimensions:'48 × 26 × 77 cm',
  subtitle:'细管拱架 · 三层沥水网篮',materialSummary:'白色粉末涂层钢管与焊接钢丝、橡胶轮',
  difficulty:'轻松',estimatedMinutes:20,tagline:'白色细管把三只可提起的丝网篮托离地面，底部和侧壁均可沥水。',
  swatchHex:'#ecece6',floorRingRadius:.51,defaultCameraPos:[.85,.86,1.10],defaultCameraTarget:[0,.38,0],
  heroCameraPos:[.80,.87,1.06],heroCameraTarget:[0,.40,0],
},[
  {id:'driver',name:'十字螺丝刀',iconKind:'screw',required:true,workaround:'可换用手动棘轮柄与匹配十字批头。'},
  {id:'pad',name:'防刮垫',iconKind:'panel-wide',required:false,workaround:'将包装纸箱摊平即可。'},
]);
Object.assign(hornavanModel.prepGuide!,{
  floorSpace:'约 1.6 × 1.8 米，留出平放端架和三个网篮的空间',
  people:'1 人组装',
  unpackCameraPos:[0,3.10,1.10],
  unpackCameraTarget:[0,0,0],
});
