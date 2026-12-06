import * as THREE from 'three';
import type { FurnitureModelDefinition } from '../types/furniture';
import { drum, halfTurn, origin, quarterTurn, rounded, type Piece } from './lagkaptenAdils';
import { fastener, guidedKit, rod } from './norberg';

const {part,guide,task,finish}=guidedKit('pinntorp',.75);
const signs=[-1,1];
const xLeg=[-.559,.156], zLeg=.315;
const white='matteWhite';

// The end grain of the short leaf continues the grain direction of the fixed top.
function board(w:number):Piece[] {
  const planks=Array.from({length:5},(_,i)=>rounded(w,.023,.1498,[0,0,(i-2)*.150],'pine'));
  return [...planks,...signs.flatMap(s=>signs.map(end=>
    drum(.002,.0004,[s*(w/2-.048),-.0116,end*.311],'darkHole',12)))];
}
const main=part('A','fixed-pine-top','固定松木台面','84 × 75 × 2.3 cm','松木实木','panel','panel-wide',
  [-.20,.7385,0],[-.31,.012,0],[halfTurn,0,0],[-.07,.24,0],()=>board(.839));
guide(
  '反扣固定台面',
  '把较宽的松木台面放在干净纸板上，让带预钻孔的一面朝上。折板将接在右端。',
  '双手托住两条长边，抬起松木台面。',
  [main],[.19,.727,0],'右端直边是活动折板的拼接边',
  {icon:'protect',text:'心材较软，工作面上先清除散落的五金。'});
task('铺好松木台面',[main],'snap');

const aprons=signs.map((s,i)=>part('B','long-apron-'+i,'长边围板','68 × 7 cm','白漆实木','frame','rail',
  [-.2015,.688,s*zLeg],[0,.012,-.53-i*.11],[s*quarterTurn,0,0],[0,-.11,s*.20],()=>[
    rounded(.674,.078,.021,origin,white),
    ...signs.map(end=>rounded(.061,.016,.042,[end*.285,.029,-s*.019],white))]));
guide(
  '摆放长边围板',
  '将两块长围板放在台面底部，安装耳朝内，并让端部留出桌腿的位置。',
  '托住围板，分别向内取出。',
  aprons,[-.49,.717,-.296],'安装耳的平面贴紧台面底部',
  {icon:'align',text:'两块围板应相互平行。'});
task('定位两块长围板',aprons,'snap');

function endRail(open:boolean):Piece[]{
  if(!open)return [rounded(.020,.078,.590,origin,white)];
  // The right apron has two open guide windows for the sliding supports.
  return [rounded(.020,.013,.59,[0,.0325,0],white),
    rounded(.020,.018,.59,[0,-.030,0],white),
    ...signs.map(s=>rounded(.020,.047,.089,[0,.0025,s*.2505],white)),
    rounded(.020,.047,.278,[0,.0025,0],white)];
}
const cross=xLeg.map((x,i)=>part(i?'D':'C','end-apron-'+i,i?'开槽端围板':'封口端围板','59 × 7 cm','白漆实木','frame','rail',
  [x,.688,0],[i?.77:.63,.013,-.50],[0,0,quarterTurn],[i?.17:-.17,-.11,0],()=>endRail(Boolean(i))));
guide(
  '合拢两块端围板',
  '将开有两个窗口的端围板放到折板一侧。另一端用整块围板封口。',
  '从四角接头处取下端围板。',
  cross,[.156,.690,.175],'滑杆由端围板的矩形孔向右抽出',
  {icon:'align',text:'开槽端要朝向折板，否则滑杆无法伸出。'},'shelf-pin');
task('装好封口与开槽围板',cross,'snap');

const screws=signs.flatMap((s,i)=>signs.map((end,j)=>part('E','apron-screw-'+i+'-'+j,'围板固定螺钉','4 × 30 mm','镀锌钢','hardware','screw',
  [-.2015+end*.285,.7085,s*.296],[-.49+j*.062,.006,.67+i*.05],[0,0,quarterTurn],
  [end*.08,-.19,s*.14],()=>fastener(.030),{screwAxis:'y'})));
guide(
  '锁紧围板安装耳',
  '将螺钉从安装耳穿入桌面底部。检查四角方正后，对角拧紧。',
  '扶住围框，从对角逐颗退出螺钉。',
  screws,screws[0].assembledPos,'安装耳贴面后即可停手',
  {icon:'protect',text:'手动收紧，避免螺纹压坏松木。'});
task('紧固四只安装耳',screws,'screw');

function taperedLeg():Piece[] {
  // Separate face normals keep the four tapered sides crisp.
  const corners=[[-1,-1],[1,-1],[1,1],[-1,1]];
  const vertices:number[]=[];
  for(const [y,r] of [[-.360,.015],[.360,.022]]) for(const [x,z] of corners) vertices.push(x*r,y,z*r);
  const indices=[0,1,2,0,2,3,4,6,5,4,7,6];
  for(let i=0;i<4;i++){
    const next=(i+1)%4;
    indices.push(i,i+4,next+4,i,next+4,next);
  }
  const geo=new THREE.BufferGeometry();
  geo.setAttribute('position',new THREE.Float32BufferAttribute(vertices,3));geo.setIndex(indices);
  const flat=geo.toNonIndexed();flat.computeVertexNormals();
  return [{geo:flat,finish:white},rounded(.030,.005,.030,[0,-.3625,0],'plasticLight')];
}
const legs=xLeg.flatMap((x,i)=>signs.map((s,j)=>part('F','tapered-leg-'+i+'-'+j,'收脚方腿','72 × 4.4 cm','白漆实木','leg','rail',
  [x,.365,s*zLeg],[-.38+i*.80,.022,-.83-j*.068],[0,0,quarterTurn],
  [(i?1:-1)*.24,-.22,s*.22],taperedLeg)));
guide(
  '立起四条白色方腿',
  '把桌腿粗端嵌入围板转角处，将细端朝上。让每根腿的接头紧靠两面围板。',
  '托住腿身，逐根从围板接头取出。',
  legs,[xLeg[0],.687,-zLeg],'腿的粗端与围板端部齐平',
  {icon:'align',text:'检查腿与围板之间没有夹住木屑。'});
task('装入左端两腿',legs.slice(0,2),'snap');
task('装入右端两腿',legs.slice(2),'snap');

const bolts=xLeg.flatMap((x,i)=>signs.map((s,j)=>part('G','leg-bolt-'+i+'-'+j,'桌腿连接螺栓','M6 × 55 mm','镀锌钢','hardware','screw',
  [x,.685,s*.337],[-.23+j*.075,.007,.67+i*.052],[0,0,quarterTurn],[(i?1:-1)*.22,-.14,s*.32],
  ()=>fastener(.055,true),{screwAxis:'z',assembledRot:[-s*quarterTurn,0,0]})));
guide(
  '锁紧桌腿',
  '先用手将螺栓带入接头，再交叉收紧四角。',
  '扶住桌腿，交替退出四角螺栓。',
  bolts,bolts[0].assembledPos,'内六角孔正对桌腿外侧',
  {icon:'align',text:'接头贴合后再收紧，避免桌腿拧偏。'},'cam-bolt',false,{usesAllenKey:true});
task('紧固四角桌腿',bolts,'screw');

const guides=signs.map((s,i)=>part('H','guide-saddle-'+i,'滑杆木导座','8 × 7 cm','白漆实木','frame','rail',
  [-.125,.689,s*.174],[.05+i*.13,.033,.65],origin,[0,-.19,s*.12],()=>[
    ...signs.map(end=>rounded(.082,.046,.012,[0,0,end*.035],white)),
    rounded(.082,.008,.082,[0,-.025,0],white),
    ...signs.map(end=>rounded(.082,.017,.025,[0,.030,end*.041],white))]));
guide(
  '装入内侧导座',
  '让两只导座的通道正对端围板上的窗口，将顶部接头压进桌面底部的定位位。',
  '取下滑杆后，从桌面底部卸下导座。',
  guides,guides[0].assembledPos,'导座与端围板构成两点导向',
  {icon:'align',text:'先校对导座通道，避免滑杆斜向受力。'},'shelf-pin');
task('对齐两处滑杆导座',guides,'snap');

const runners=signs.map((s,i)=>part('I','pullout-support-'+i,'抽出式侧撑滑杆','67 × 5.2 cm','白漆实木','rail','rail',
  [.147,.691,s*.174],[0,.017,.84+i*.074],origin,[.32,-.14,s*.10],()=>[
    rounded(.668,.031,.051,origin,white),
    rounded(.026,.038,.059,[-.320,0,0],white),
    rounded(.126,.020,.046,[.270,.025,0],'birchLight'),
    rounded(.046,.006,.040,[.303,-.018,0],'birchLight')]));
guide(
  '插入抽拉侧撑',
  '从开槽端穿入两根滑杆。滑动一遍，确认内端限位块能留在围框内。',
  '解除内端限位，从开槽端抽出滑杆。',
  runners,[.156,.691,.174],'抬高的承托垫朝向折板底部',
  {icon:'align',text:'左右滑杆都应能平顺伸出。'},'shelf-pin');
task('滑入两根抽拉侧撑',runners,'slide-track');

const leaf=part('J','drop-leaf','单翼松木折板','40 × 75 × 2.3 cm','松木实木','panel','panel-wide',
  [.420,.7385,0],[.38,.012,0],[halfTurn,0,0],[.22,.17,0],()=>board(.399));
guide(
  '并齐松木折板',
  '把折板平放在固定台面右侧，调整两端平齐并保留合页转动所需分缝。',
  '托住折板的两个角，将折板移开。',
  [leaf],[.220,.727,0],'拼缝平直，板底同高',
  {icon:'protect',text:'用纸板垫平两块木板，避免边角磕碰。'});
task('对齐活动折板',[leaf],'snap');

const hinges=signs.map((s,i)=>part('K','leaf-hinge-'+i,'折板钢合页','72 × 50 mm','镀锌钢','hardware','rail',
  [.220,.725,s*.241],[.39+i*.10,.006,.59],origin,[.06,-.16,s*.12],()=>[
    ...signs.map(end=>rounded(.034,.002,.050,[end*.018,0,0],'metal')),
    ...[-1,0,1].map(n=>rod([0,-.001,n*.016-.0075],[0,-.001,n*.016+.0075],.0036,'steel')),
    rod([0,-.001,-.026],[0,-.001,.026],.002,'socket')]));
guide(
  '放入钢合页',
  '展开两只合页，把轴筒对准木板拼缝，使两侧叶片贴在板底。',
  '松开螺钉后，从拼缝处取下合页。',
  hinges,hinges[0].assembledPos,'转轴沿桌面前后方向布置',
  {icon:'align',text:'轴筒偏离拼缝会影响折板放下。'});
task('摆好折板合页',hinges,'snap');

const hingeScrews=hinges.flatMap((h,i)=>signs.flatMap((s,j)=>signs.map((end,k)=>part('L','hinge-screw-'+i+'-'+j+'-'+k,
  '合页木螺钉','3.5 × 16 mm','镀锌钢','hardware','screw',[.220+s*.019,.723,h.assembledPos[2]+end*.016],
  [-.56+i*.12+j*.046,.005,1.02+k*.037],[0,0,quarterTurn],[s*.07,-.23,end*.06],()=>fastener(.016),{screwAxis:'y'}))));
guide(
  '固定合页叶片',
  '在两块板底拧入螺钉，分别锁紧固定页与活动页。',
  '托住折板后从两端依次松开螺钉。',
  hingeScrews,hingeScrews[0].assembledPos,'螺钉头贴合页片',
  {icon:'protect',text:'手动拧紧，避免损坏松木中的预钻孔。'});
task('紧固两只合页',hingeScrews,'screw');

// The feet rest on the floor before the pads are pressed onto the extended supports.
const pads=signs.map((s,i)=>part('M','support-pad-'+i,'侧撑防滑垫','45 × 30 mm','防滑橡胶','hardware','washer',
  [.417,.726,s*.174],[.40+i*.075,.005,.69],origin,[.12,.10,s*.15],()=>[
    rounded(.045,.003,.030,origin,'rubber'),drum(.003,.006,[0,-.004,0],'socket')]));
guide(
  '翻正桌子，试开折板',
  '两人托住围框翻正。抬起折板，抽出两根侧撑，装上防滑垫后将折板轻放在垫上。',
  '托住折板并抽去防滑垫，缩回滑杆后缓缓放下折板。',
  pads,pads[0].assembledPos,'两个防滑垫都与折板底部接触',
  {icon:'two-people',text:'翻转时握住固定围框，避免拉扯活动折板。'},'shelf-pin',true);
task('装好两处支撑垫',pads,'click-latch');

export const pinntorpModel:FurnitureModelDefinition=finish({id:'ikea-90529469',series:'PINNTORP',cnName:'平托普 折叠式餐桌',
  articleNumber:'905.294.69',category:'table',categoryLabel:'折叠式餐桌',dimensions:'124 × 75 × 75 cm',
  subtitle:'松木拼板 · 单翼折板',materialSummary:'松木实木、白漆围框与镀锌合页',difficulty:'适中',estimatedMinutes:45,
  tagline:'抽出两根木撑即可展开一侧桌翼，收拢后保留完整的四腿餐桌。',
  swatchHex:'#d4ae7c',floorRingRadius:.92,defaultCameraPos:[1.43,1.26,1.68],defaultCameraTarget:[0,.39,0],
  heroCameraPos:[1.33,1.08,1.65],heroCameraTarget:[0,.40,0]},
  [{id:'hex',name:'内六角扳手',iconKind:'allen-key',required:true,workaround:'可使用尺寸一致的手动内六角批头。'},
   {id:'driver',name:'十字螺丝刀',iconKind:'screw',required:true,workaround:'可换用手动棘轮柄配十字批头。'}]);
