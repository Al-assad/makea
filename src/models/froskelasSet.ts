import * as THREE from 'three';
import type { FurnitureModelDefinition, Vec3 } from '../types/furniture';
import { drum, halfTurn, origin, quarterTurn, rounded, type Piece } from './lagkaptenAdils';
import { fastener, guidedKit, member, rod } from './norberg';

const {part,guide,task,finish}=guidedKit('froskelas-set',.75);
const signs=[-1,1];
const black='matteCharcoal' as const, steel='黑色粉末涂层钢';
const deskZ=-.26;
const chairCenter:Vec3=[.32,0,.61];
const yaw=-.57;

// Local chair axes keep the upholstery, arm pads and caster stems together as a set.
function seatSite(x:number,y:number,z:number):Vec3 {
  return [chairCenter[0]+x*Math.cos(yaw)+z*Math.sin(yaw),y,chairCenter[2]-x*Math.sin(yaw)+z*Math.cos(yaw)];
}
const chairRot:Vec3=[0,yaw,0];
const chairView={cameraPos:[1.55,1.48,2.05] as Vec3,cameraTarget:seatSite(0,.48,0)};
const sites=Array.from({length:5},(_,i)=>{
  const a=i*2*Math.PI/5;
  return [.286*Math.sin(a),.286*Math.cos(a)] as const;
});

function laminate():Piece[] {
  // Clipped corners and a shallow front cut-out define the gaming work surface.
  const s=new THREE.Shape();
  s.moveTo(-.692,.352);s.lineTo(.692,.352);s.lineTo(.717,.329);s.lineTo(.717,-.309);
  s.lineTo(.668,-.351);s.lineTo(.370,-.351);s.bezierCurveTo(.250,-.349,.210,-.322,.08,-.322);
  s.lineTo(-.08,-.322);s.bezierCurveTo(-.210,-.322,-.250,-.349,-.370,-.351);
  s.lineTo(-.668,-.351);s.lineTo(-.717,-.309);s.lineTo(-.717,.329);s.closePath();
  // Rear grommets have open centers and share their bores with the desktop.
  for(const side of signs){const h=new THREE.Path();h.absarc(side*.565,.253,.020,0,2*Math.PI,true);s.holes.push(h);}
  const geo=new THREE.ExtrudeGeometry(s,{depth:.021,bevelEnabled:true,bevelSize:.002,bevelThickness:.002,bevelSegments:2})
    .translate(0,0,-.0105).rotateX(-quarterTurn);
  return [{geo,finish:black},...signs.map(side=>({
    geo:new THREE.LatheGeometry([[.019,-.010],[.021,-.010],[.021,.0125],[.024,.0125],[.024,.014],[.019,.014],[.019,-.010]]
      .map(([r,y])=>new THREE.Vector2(r,y)),32).translate(side*.565,0,-.253),finish:'rubber' as const}))];
}
const top=part('A','gaming-worktop','切角电竞桌面','144 × 71 cm','深灰饰面板','panel','panel-wide',
  [0,.7375,deskZ],[0,.014,-.33],[halfTurn,0,0],[0,.26,-.05],laminate);
guide('倒放切角桌面','将桌面正面朝下垫在纸板上，让两只穿线孔朝向后沿。','托住长边收起桌面。',
  [top],[.565,.75,deskZ-.253],'后角双孔留给显示器线缆',
  {icon:'protect',text:'在饰面和地面之间垫上软垫。'},'shelf-pin');
task('铺好电竞桌面',[top],'snap');

const rails=signs.map((s,i)=>part('B','desk-rail-'+i,'钢制桌底横档','127 × 4 cm',steel,'rail','rail',
  [0,.706,deskZ+s*.214],[0,.021,-.81-i*.078],origin,[0,-.12,s*.15],()=>[
    rounded(1.26,.040,.032,origin,black),
    ...signs.flatMap(end=>[rounded(.056,.004,.056,[end*.52,.017,0],black),
      rounded(.008,.045,.052,[end*.628,0,0],black)])]));
guide('安装桌底横档','将两根横档卡入桌底的定位座。横档两端的安装耳分别朝向桌面短边。','从定位座上取下横档。',
  rails,[-.52,.723,deskZ-.214],'定位耳贴紧桌板',
  {icon:'align',text:'前后横档应平行，端部不能错位。'});
task('定位前后横档',rails,'snap');

const frames=signs.map((side,i)=>part('C','gaming-frame-'+i,'斜梁钢腿架','70 × 61 cm',steel,'leg','panel-tall',
  [side*.637,.366,deskZ],[side*1.10,.024,-.25],[0,0,quarterTurn],[side*.25,-.10,0],()=>[
    member([0,-.331,-.257],[0,.326,-.135],.044,.052,black),
    member([0,-.331,.244],[0,.326,.119],.044,.052,black),
    rounded(.043,.044,.540,[0,.337,0],black),
    rounded(.048,.035,.590,[0,-.337,0],black),
    member([0,-.158,-.224],[0,.177,.144],.019,.024,black),
    ...signs.map(end=>rounded(.047,.014,.063,[0,-.359,end*.253],'rubber'))]));
guide('接上钢腿架','让两端腿架的斜撑面朝内，上横臂与前后横档同时对齐。','扶住钢架，依次将两端接头拉开。',
  frames,[.637,.703,deskZ+.214],'螺孔与横档端面同轴',
  {icon:'align',text:'一人扶住腿架，另一人带入紧固件。'});
task('接上左右钢腿架',frames,'snap');

const screws=signs.flatMap((side,i)=>signs.map((end,j)=>part('D','frame-bolt-'+i+'-'+j,'桌架内六角螺栓','M8 × 45 mm','镀锌钢','hardware','screw',
  [side*.660,.706,deskZ+end*.214],[-.66+j*.073,.007,.72+i*.056],[0,0,quarterTurn],
  [side*.38,-.11,end*.16],()=>fastener(.045,true),{assembledRot:[0,0,side*quarterTurn],screwAxis:'x'})));
guide('锁紧桌架','将六角扳手插到底，交替收紧左右接头。','一人扶住腿架，另一人交替松开螺栓。',
  screws,screws[0].assembledPos,'螺栓从侧框外面穿进横档',
  {icon:'protect',text:'确认桌架稳定后再翻转桌面。'},'cam-bolt',false,{usesAllenKey:true});
task('固定左端螺栓',screws.slice(0,2),'screw');
task('固定右端螺栓',screws.slice(2),'screw');

const trough=part('E','cable-trough','桌后理线槽','82 × 9 cm',steel,'rail','rail',
  [0,.654,deskZ-.255],[0,.046,-1.02],origin,[0,-.18,-.17],()=>[
    rounded(.82,.003,.09,[0,-.024,0],black),
    ...signs.map(s=>rounded(.82,.044,.003,[0,-.003,s*.044],black)),
    ...signs.flatMap(s=>[rounded(.026,.072,.004,[s*.32,.018,.045],black),
      rounded(.026,.004,.037,[s*.32,.055,.03],black)])]);
guide('翻正桌架，挂好理线槽','两人握住横档翻正桌子。将理线槽的两只挂耳扣在后横档上。','托住槽底，向上退出挂耳后再翻桌。',
  [trough],[.32,.709,deskZ-.225],'两只挂耳扣在后横档上',
  {icon:'two-people',text:'抬离地面后翻正，避免让单侧腿架承重。'},'shelf-pin',true);
task('扣入后方理线槽',[trough],'click-latch');

const base=part('F','star-base','椅子五星底架','Ø 62 cm','黑色增强塑料','frame','panel-wide',
  seatSite(0,.104,0),[-.61,.085,.32],origin,[-.18,.10,.20],()=>[
    drum(.062,.067,origin,black,40,.072),
    ...sites.flatMap(([x,z])=>[member([x*.14,.013,z*.14],[x,-.030,z],.043,.034,black),
      drum(.020,.031,[x,-.032,z],black),drum(.009,.002,[x,-.048,z],'socket')])],{assembledRot:chairRot});
guide('摆好五星底架','把椅子的五星底架放到桌前，检查五个分支端面的轮杆插孔。','从中心托起五星底架。',
  [base],seatSite(0,.104,0),'中心锥孔用来接气压杆',
  {icon:'align',text:'桌椅之间留出能绕椅子走动的空间。'},'shelf-pin',true,chairView);
task('摆好椅子底架',[base],'snap');

function twinCaster():Piece[] {
  return [rod([0,.018,0],[0,.048,0],.005,'steel'),
    rounded(.024,.036,.030,[0,.012,-.007],black),rod([-.025,0,-.010],[.025,0,-.010],.005,'metal'),
    ...signs.flatMap(s=>[rod([s*.010,0,-.010],[s*.024,0,-.010],.025,'rubber',32),
      rod([s*.024,0,-.010],[s*.025,0,-.010],.014,black)])];
}
const casters=sites.map(([x,z],i)=>part('G','twin-caster-'+i,'双片万向轮','Ø 50 mm','钢芯与耐磨塑料','hardware','washer',
  seatSite(x,.025,z),[-.72+i*.10,.025,.87],origin,[x*.62,-.13,z*.62],twinCaster,
  {assembledRot:[0,yaw+i*2*Math.PI/5,0]}));
guide('压入五个万向轮','扶住底架，依次将五个轮杆推入脚端插孔，压到定位环卡住。','握住轮座，沿轮杆方向拔出。',
  casters,casters[0].assembledPos,'轮杆定位环应完全进入脚端',
  {icon:'protect',text:'握住轮座压入，手指避开两个轮片。'},'shelf-pin',true,chairView);
task('扣好五个双片脚轮',casters,'click-latch');

const lift=part('H','gas-lift','气压升降柱','29 cm','钢与伸缩护套','leg','rail',
  seatSite(0,.227,0),[.68,.031,.86],[0,0,quarterTurn],[.15,.23,.12],()=>[
    drum(.024,.21,[0,-.017,0],'metal'),drum(.029,.125,[0,-.028,0],black),drum(.025,.099,[0,.044,0],'socket'),
    drum(.020,.085,[0,.094,0],black),drum(.012,.049,[0,.133,0],'steel'),drum(.004,.006,[0,.159,0],'socket')]);
guide('放入气压柱','把较粗一端插入底架中央，上方细杆朝向座盘。','托住底架，将气压柱作为整体分离。',
  [lift],seatSite(0,.128,0),'粗端垂直坐入中心锥孔',
  {icon:'protect',text:'气压柱为密封组件，请整件安装。'},'shelf-pin',true,chairView);
task('插入升降柱',[lift],'slide-track');

const mechanism=part('I','tilt-mechanism','座椅倾仰底盘','28 × 22 cm','冲压钢','frame','panel-wide',
  seatSite(0,.399,0),[.95,.056,.68],origin,[.20,.16,.13],()=>[
    rounded(.28,.023,.218,origin,black),drum(.039,.046,[0,-.025,0],black),
    ...signs.map(s=>rounded(.04,.015,.230,[s*.119,.015,0],black)),
    rod([.06,-.015,0],[.21,-.039,-.072],.006,'metal'),rounded(.064,.017,.025,[.21,-.04,-.072],'rubber'),
    drum(.031,.047,[0,-.029,-.081],'rubber')],{assembledRot:chairRot});
guide('接上倾仰底盘','让底盘套住气压柱顶端，调节柄位于座位右侧。','托起底盘，使锥孔脱离气压柱。',
  [mechanism],seatSite(0,.374,0),'锥孔与气压杆顶端同轴',
  {icon:'align',text:'确认底盘前向，再装座垫。'},'shelf-pin',true,chairView);
task('接合倾仰底盘',[mechanism],'snap');

function seatCushion():Piece[] {
  const pad=new THREE.SphereGeometry(1,40,20).scale(.24,.050,.219).translate(0,.013,0);
  return [{geo:pad,finish:'rubber'},rounded(.440,.026,.376,[0,-.016,0],black),
    ...signs.flatMap(s=>[{geo:new THREE.SphereGeometry(1,32,16).scale(.047,.049,.202).rotateZ(s*.22)
      .translate(s*.207,.034,.009),finish:black},
      rod([s*.204,.071,-.111],[s*.214,.074,.128],.0025,'ikeaBlue')])];
}
const cushion=part('J','bucket-seat','包边赛车座垫','50 × 44 cm','模塑泡棉与耐磨面料','panel','panel-wide',
  seatSite(0,.445,0),[.20,.051,.40],origin,[.13,.22,.18],seatCushion,{assembledRot:chairRot});
guide('放好座垫','将座垫前沿朝向膝盖一侧，底部螺孔与倾仰底盘对齐。','托住座垫，在螺栓退出后抬离。',
  [cushion],seatSite(.119,.423,0),'底盘固定面与座垫底板相贴',
  {icon:'align',text:'安装前确认控制柄能从座垫右侧伸出。'},'cam-bolt',true,chairView);
task('定位赛车座垫',[cushion],'snap');

function backrest():Piece[] {
  // Shoulder wings and twin harness openings are cut into the same shell.
  const shell=new THREE.Shape();
  shell.moveTo(-.145,0);shell.quadraticCurveTo(-.201,.04,-.182,.19);
  shell.lineTo(-.204,.333);shell.quadraticCurveTo(-.244,.418,-.219,.462);
  shell.lineTo(-.149,.539);shell.lineTo(-.124,.65);shell.quadraticCurveTo(-.119,.69,-.075,.695);
  shell.lineTo(.075,.695);shell.quadraticCurveTo(.119,.69,.124,.65);
  shell.lineTo(.149,.539);shell.lineTo(.219,.462);shell.quadraticCurveTo(.244,.418,.204,.333);
  shell.lineTo(.182,.19);shell.quadraticCurveTo(.201,.04,.145,0);shell.closePath();
  for(const s of signs){
    const h=new THREE.Path();h.absellipse(s*.065,.521,.040,.020,0,Math.PI*2,true,s*.16);shell.holes.push(h);
  }
  const body=new THREE.ExtrudeGeometry(shell,{depth:.028,bevelEnabled:true,bevelSize:.009,bevelThickness:.010,bevelSegments:3,curveSegments:18});
  const pieces:Piece[]=[{geo:body.translate(0,0,-.014),finish:black},
    {geo:new THREE.SphereGeometry(1,36,24).scale(.152,.191,.040).translate(0,.235,-.021),finish:'rubber'},
    {geo:new THREE.SphereGeometry(1,32,18).scale(.099,.048,.028).translate(0,.619,-.020),finish:'rubber'}];
  for(const s of signs)pieces.push(
    {geo:new THREE.SphereGeometry(1,28,16).scale(.044,.135,.047).rotateZ(-s*.24).translate(s*.164,.326,-.021),finish:black},
    rod([s*.143,.207,-.052],[s*.193,.415,-.052],.003,'ikeaBlue'),
    rounded(.026,.113,.016,[s*.144,.020,.022],'metal'));
  pieces.forEach(p=>p.geo.rotateX(.12));
  return pieces;
}
const back=part('K','racing-backrest','双孔高背靠背','46 × 70 cm','模塑泡棉与涂层骨架','panel','panel-tall',
  seatSite(0,.448,.172),[1.13,.108,-1.34],[quarterTurn,0,0],[0,.24,.28],backrest,{assembledRot:chairRot});
guide('安装高背靠背','让靠背的双孔位于肩部，底部固定耳插入座垫后端接口。','扶住靠背上端，从座后垂直抽出。',
  [back],seatSite(.144,.477,.195),'两侧固定耳同时就位',
  {icon:'protect',text:'拧紧接头前用手扶住靠背。'},'shelf-pin',true,chairView);
task('接入高背靠背',[back],'snap');

const arms=signs.map((s,i)=>part('L','armrest-'+i,'软垫扶手','24 × 21 cm','钢支架与软质塑料','frame','rail',
  seatSite(s*.267,.540,0),[.70+i*.31,.044,.31],[0,0,-s*quarterTurn],[s*.26,.13,.15],()=>[
    rounded(.104,.015,.081,[-s*.047,-.103,0],black),
    member([-s*.004,-.10,0],[0,.095,.015],.025,.055,black),
    rounded(.076,.024,.222,[0,.105,0],'rubber')],{assembledRot:chairRot}));
guide('对齐左右扶手','扶手支架从座垫两侧向内搭住底板，软垫长边沿座位前后方向。','托住扶手，将支架从座垫两侧取出。',
  arms,seatSite(.218,.437,0),'固定片贴住座垫底板',
  {icon:'align',text:'左右扶手保持同高，避免装反内外方向。'},'cam-bolt',true,chairView);
task('装好两只扶手',arms,'snap');

const seatBolts=signs.flatMap((s,i)=>[[-.08,.119],[.08,.119],[-.024,.215],[.024,.215]].map(([z,x],j)=>
  part('M','seat-bolt-'+i+'-'+j,'座椅固定螺栓','M6 × 22 mm','镀锌钢','hardware','screw',
    seatSite(s*x,j<2?.396:.426,z),[-.16+j*.06,.006,.78+i*.058],[0,0,quarterTurn],[s*.15,-.18,z],()=>fastener(.022,true),{screwAxis:'y'})));
guide('锁紧座盘和扶手','交替拧紧底盘与扶手的连接螺栓，检查靠背固定耳已卡牢，再缓慢试坐。','托住各部件，从扶手开始交替退出座椅螺栓。',
  seatBolts,seatBolts[0].assembledPos,'由下向上锁紧底盘与扶手底板',
  {icon:'protect',text:'螺栓全部收紧、脚轮落稳后再坐下。'},'cam-bolt',true,{...chairView,usesAllenKey:true});
task('紧固座盘与扶手',seatBolts,'screw');

export const froskelasSetModel:FurnitureModelDefinition=finish({id:'ikea-99627842',series:'FRÖSKELÅS / UTKLASSNING',
  cnName:'弗斯凯劳 / 乌拉斯宁 电竞桌和椅子',articleNumber:'996.278.42',category:'desk',categoryLabel:'电竞桌椅组合',
  dimensions:'144 × 71 × 75 cm',subtitle:'钢架电竞桌 · 高背五星椅',materialSummary:'涂层钢、饰面板、模塑泡棉与尼龙脚轮',
  difficulty:'进阶',estimatedMinutes:65,tagline:'切角桌面留出键盘区，五星脚轮让高背椅能从桌前侧向移出。',
  swatchHex:'#292d30',floorRingRadius:1.32,defaultCameraPos:[2.25,1.68,2.65],defaultCameraTarget:[0,.54,.11],
  heroCameraPos:[2.0,1.42,2.33],heroCameraTarget:[.01,.54,.12]},
  [{id:'hex',name:'内六角扳手',iconKind:'allen-key',required:true,workaround:'可用匹配尺寸的手动内六角批头。'},
   {id:'pad',name:'防刮垫',iconKind:'panel-wide',required:false,workaround:'用展开的包装纸板垫住桌面和椅面。'}]);
Object.assign(froskelasSetModel.prepGuide!,{floorSpace:'约 3.5 × 3 米，分开摆放桌架和椅子部件',people:'2 人配合翻桌，1 人可组装椅子',
  unpackCameraPos:[0,5.4,1.95],unpackCameraTarget:[0,0,-.06]});
