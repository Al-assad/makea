import * as THREE from 'three';
import type { FurnitureModelDefinition, Vec3 } from '../types/furniture';
import { deskKit, origin, halfTurn, quarterTurn, rounded, drum, type Piece } from './lagkaptenAdils';

const {part,step,task,finish}=deskKit('trotten',1.22);
const sides=[-1,1];
const steel='matteWhite';
function tube(w:number,h:number,d:number,t:number):Piece[] {
  // Four walls leave the sleeve open at both ends in the exploded view.
  return sides.flatMap(s=>[
    rounded(t,h,d,[s*(w-t)/2,0,0],steel),rounded(w-2*t,h,t,[0,0,s*(d-t)/2],steel)]);
}
function shaft(a:Vec3,b:Vec3,r:number,finish:Piece['finish'],n=24):Piece {
  const start=new THREE.Vector3(...a), direction=new THREE.Vector3(...b).sub(start);
  const geo=new THREE.CylinderGeometry(r,r,direction.length(),n);
  const center=start.addScaledVector(direction,.5);
  geo.applyQuaternion(new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0,1,0),direction.normalize())).translate(...center.toArray());
  return {geo,finish};
}
const top=part('A','desktop','倒角桌面','120 × 70 × 2 cm','白色饰面板','panel','panel-wide',
  [0,1.21,0],[0,.01,0],[halfTurn,0,0],[0,.28,0],()=>[rounded(1.2,.02,.70,origin,steel),
    ...sides.flatMap(s=>sides.map(end=>drum(.003,.0004,[s*.465,-.0101,end*.22],'darkHole',16)))]);
step('将桌面反扣','桌面底部朝上，将长边放在留有翻转空间的一侧。','托住长边收起桌面。',[top]);
task('铺平桌面',[top],'snap');

const carriers=sides.map((s,i)=>part('B','top-carrier-'+i,'桌底托臂','52 × 5 cm','白色涂层钢','frame','rail',
  [s*.465,1.181,0],[s*.73,.063,0],origin,[s*.19,-.08,0],()=>[
    rounded(.052,.004,.524,[0,.017,0],steel),
    ...sides.map(side=>rounded(.004,.031,.43,[side*.024,-.0005,0],steel)),
    rounded(.087,.054,.082,[0,-.028,0],steel),drum(.034,.007,[0,-.058,0],'plasticLight')]));
step('定位两侧托臂','将托臂贴在桌面底部，端部安装耳朝向前后预钻孔。','从桌面取下两只托臂。',carriers);
task('定位桌底托臂',carriers,'snap');

function bolt():Piece[]{
  return [drum(.006,.004,origin,'metal'),drum(.003,.018,[0,.011,0],'steel',16),
    drum(.0034,.0006,[0,-.0021,0],'socket',6)];
}
const topBolts=sides.flatMap((s,i)=>sides.map((end,j)=>part('C','top-screw-'+i+'-'+j,'桌底固定螺钉','6 × 18 mm','镀锌钢','hardware','screw',
  [s*.465,1.194,end*.22],[.19+j*.05,.006,.91+i*.045],[0,0,quarterTurn],[s*.19,-.18,end*.11],bolt,{screwAxis:'y'})));
step('锁紧桌底托臂','内六角扳手垂直插入螺钉，两侧交替拧紧。','托住托臂，再逐颗松开螺钉。',topBolts,{
  hardwareBadge:{iconKind:'screw',count:4},usesAllenKey:true,loupe:{kind:'cam-bolt',anchorPos:topBolts[0].assembledPos,caption:'螺钉穿过托臂端部的安装耳'}});
task('锁紧四个安装耳',topBolts,'screw');

const inner=sides.map((s,i)=>part('D','inner-column-'+i,'升降内柱','63 × 5 cm','白色涂层钢','leg','rail',
  [s*.465,.813,0],[0,.026,-.49-i*.075],[0,0,quarterTurn],[s*.27,-.16,0],()=>[
    ...tube(.046,.63,.054,.0024),rounded(.05,.01,.058,[0,.31,0],'plasticLight'),
    rounded(.056,.038,.064,[0,.325,0],steel)]));
step('接入左右升降内柱','让内柱的方形接头嵌入托臂中央的齿轮座。','沿立柱方向拔出内柱。',inner);
task('滑入两根内柱',inner,'slide-track');
const outer=sides.map((s,i)=>part('E','outer-column-'+i,'下部套筒','60 × 6 cm','白色涂层钢','leg','rail',
  [s*.465,.352,0],[0,.034,-.66-i*.084],[0,0,quarterTurn],[s*.31,-.27,0],()=>[
    ...tube(.057,.60,.067,.003),...tube(.059,.012,.069,.004).map(p=>({geo:p.geo.translate(0,.296,0),finish:'plasticLight' as const})),
    rounded(.073,.008,.087,[0,-.296,0],steel)]));
step('套合两节方管','将带导向衬圈的一端套上内柱，两边保持同样的伸出量。','托住外管，从内柱滑出。',outer,{
  caution:{icon:'protect',text:'握住套筒中段，手指避开内外管交界。'}});
task('套入左柱外管',[outer[0]],'slide-track'); task('套入右柱外管',[outer[1]],'slide-track');

// Two different sections telescope along X, leaving a visible shoulder at the overlap.
const beams=sides.map((s,i)=>part(i?'G':'F','beam-'+i,i?'横梁内节':'横梁外节',i?'49 × 4.4 cm':'49 × 5 cm','白色涂层钢','rail','rail',
  [s*.225,1.146,0],[0,.035,.48+i*.086],origin,[s*.22,-.15,.13],()=>[
    ...tube(i?.044:.05,.49,i?.030:.036,.002).map(p=>({geo:p.geo.rotateZ(quarterTurn),finish:p.finish})),
    rounded(.005,.067,.055,[s*.239,0,0],steel)]));
step('滑合伸缩横梁','窄梁插进宽梁，拉开至两端安装片与齿轮座贴合。','先分开安装片，再抽出窄梁。',beams);
task('滑合并定位承重横梁',beams,'slide-track');
const clamps=sides.map((s,i)=>part('M','beam-clamp-'+i,'横梁紧固螺栓','M6 × 18 mm','镀锌钢','hardware','screw',
  [s*.464,1.141,-.041],[.42+i*.06,.006,.93],[0,0,quarterTurn],[s*.28,-.18,-.16],bolt,
  {screwAxis:'z',assembledRot:[quarterTurn,0,0]}));
step('固定横梁端部','对齐横梁端片与齿轮座的螺孔，从后侧带入螺栓后锁紧。','托住横梁，将两侧紧固螺栓退出。',clamps,
  {hardwareBadge:{iconKind:'screw',count:2},usesAllenKey:true});
task('锁紧左右横梁端片',clamps,'screw');
const drive=part('H','hex-drive','六角传动轴','93 cm','镀锌钢','rail','rail',
  [0,1.145,.031],[0,.007,.68],origin,[0,-.12,.21],()=>[
    shaft([-.465,0,0],[.465,0,0],.006,'metal',6),
    ...sides.map(s=>shaft([s*.413,0,0],[s*.434,0,0],.009,'socket',16))]);
step('连通两侧传动轴','对准齿轮座的六角孔，将轴端推到底，让左右齿轮同步。','扶住轴身，从齿轮座退出六角轴。',[drive],{
  loupe:{kind:'cam-bolt',anchorPos:[.45,1.145,.031],caption:'让六个平面与孔壁对齐'}});
task('滑入六角钢轴',[drive],'slide-track');

const feet=sides.map((s,i)=>part('I','t-foot-'+i,'长脚座','65 × 7 cm','白色涂层钢','frame','rail',
  [s*.465,.036,0],[s*.89,.03,0],origin,[s*.35,-.21,.10],()=>[
    rounded(.072,.035,.65,origin,steel),rounded(.078,.006,.09,[0,.016,0],steel),
    ...sides.map(end=>rounded(.068,.024,.007,[0,-.002,end*.323],'plasticLight'))]));
step('安装两侧长脚座','将长脚座中央的底板扣在套筒端面，前后伸出量一致。','从柱底抬起长脚座。',feet);
task('安装两个 T 形脚座',feet,'snap');
const footBolts=sides.flatMap((s,i)=>sides.map((end,j)=>part('J','foot-bolt-'+i+'-'+j,'脚座固定螺栓','M6 × 35 mm','镀锌钢','hardware','screw',
  [s*.465,.018,end*.03],[-.22+j*.06,.007,.91+i*.05],[0,0,quarterTurn],[s*.37,-.32,end*.08],()=>[
    ...bolt(),drum(.003,.018,[0,.028,0],'steel',16)],{screwAxis:'y'})));
step('锁紧脚座','从底面带入两颗螺栓，交替收紧，另一侧重复。','扶住长脚座，逐颗松开螺栓。',footBolts,{
  usesAllenKey:true,hardwareBadge:{iconKind:'screw',count:4}});
task('锁紧两侧脚座',footBolts,'screw');
const glides=sides.flatMap((s,i)=>sides.map((end,j)=>part('K','leveler-'+i+'-'+j,'微调脚','Ø 35 mm','钢螺杆与防滑塑料','hardware','washer',
  [s*.465,.006,end*.275],[.57+i*.065,.006,.69+j*.08],origin,[s*.38,-.36,end*.16],()=>[
    drum(.018,.010,[0,-.001,0],'rubber',32,.016),drum(.004,.018,[0,.013,0],'steel',16)],{screwAxis:'y'})));
step('旋入微调脚','在长脚座前后端旋入调节脚，先让四个垫底露出相同高度。','旋出四只微调脚。',glides,{hardwareBadge:{iconKind:'washer',count:4}});
task('旋入四只微调脚',glides,'screw');

const crank=part('L','folding-crank','折叠手摇曲柄','32 cm 传杆','镀铬钢与塑料握柄','hardware','rail',
  [.465,1.145,.032],[0,.094,.82],[0,quarterTurn,0],[.15,0,.32],()=>[
    shaft([0,0,0],[0,0,.30],.006,'steel',6),shaft([0,0,.295],[0,0,.322],.011,'socket'),
    shaft([0,0,.317],[0,-.081,.317],.007,'metal'),shaft([-.012,-.004,.316],[.012,-.004,.316],.007,'steel'),
    shaft([0,-.081,.311],[0,-.081,.389],.006,'steel'),shaft([0,-.081,.327],[0,-.081,.392],.012,'rubber'),
    {geo:new THREE.SphereGeometry(.012,20,12).translate(0,-.081,.392),finish:'rubber'}]);
step('翻正桌架，扣入曲柄','两人翻正桌架。在右前侧将曲柄传杆推入齿轮座，转动确认两端同步，再折起握柄。','展开握柄，释放定位扣并抽出传杆，再由两人翻桌。',[crank],{
  hardwareBadge:{iconKind:'rail',count:1},caution:{icon:'two-people',text:'两人托住桌面和托臂翻转，抬起前确认手指远离伸缩接缝。'},
  loupe:{kind:'shelf-pin',anchorPos:[.465,1.145,.347],caption:'展开铰接手柄后转动，收纳时将握柄折回桌边'}},true);
task('扣入手摇曲柄',[crank],'click-latch');
export const trottenModel:FurnitureModelDefinition=finish({id:'trotten',series:'TROTTEN',cnName:'特罗滕 手摇升降桌',articleNumber:'794.295.79',
  category:'desk',categoryLabel:'升降桌',dimensions:'120 × 70 × 122 cm',subtitle:'手摇传动 · 双节方管',
  materialSummary:'白色饰面板、粉末涂层钢架与六角钢轴',difficulty:'适中',estimatedMinutes:45,
  tagline:'手摇曲柄通过桌下的六角轴驱动两侧立柱，长脚座支撑升起的桌面。',swatchHex:'#eae8e0',
  floorRingRadius:.98,defaultCameraPos:[1.65,1.60,2.0],defaultCameraTarget:[0,.64,0],heroCameraPos:[1.48,1.55,1.9],heroCameraTarget:[0,.65,0]},
  [{id:'hex',name:'内六角扳手',iconKind:'allen-key',required:true,workaround:'可用对应尺寸的手动六角批头。'},
   {id:'pad',name:'软垫',iconKind:'panel-wide',required:false,workaround:'用摊平的包装纸板保护桌面。'}]);
