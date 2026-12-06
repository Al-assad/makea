import * as THREE from 'three';
import type { FurnitureModelDefinition } from '../types/furniture';
import { deskKit, drum, origin, quarterTurn, rounded, type Piece } from './lagkaptenAdils';

const {part,step,task,finish}=deskKit('mittback',.612);
const sides=[-1,1], centers=[-.49,.49];
const wood='桦木实木';
function yoke():Piece[] {
  // Mitre the four ends in the horizontal plane so that both feet sit flat.
  const legs=sides.map(sign=>{
    const profile=new THREE.Shape();
    profile.moveTo(sign*.17-.016,-.306); profile.lineTo(sign*.17+.016,-.306);
    profile.lineTo(sign*.046+.016,.272); profile.lineTo(sign*.046-.016,.272);profile.closePath();
    return {geo:new THREE.ExtrudeGeometry(profile,{depth:.037,bevelEnabled:true,bevelSize:.0007,bevelThickness:.0007,bevelSegments:2})
      .translate(0,.0007,-.0185),finish:'birch' as const};
  });
  return [...legs,rounded(.276,.043,.037,[0,-.137,0],'birch'),
    ...sides.flatMap(s=>[
      rounded(.035,.052,.054,[s*.038,.280,0],'birchLight'),
      rounded(.042,.052,.009,[0,.280,s*.0225],'birch')
    ])];
}
const yokes=centers.flatMap((x,i)=>sides.map((end,j)=>part('A','a-frame-'+i+'-'+j,'桦木 A 字端架','61 × 37 cm',wood,'frame','panel-tall',
  [x,.306,end*.205],[x+end*.20,.027,i?-.83:-.84],[quarterTurn,0,0],[Math.sign(x)*.18,0,end*.21],yoke)));
step('倒放两组端架','将每座支架的两个端架倒放在软垫上，让有方孔的导向座接触软垫、横档上的连接面相对。','分开端架，叠放时在木面之间垫纸。',yokes);
task('摆好左侧两个端架',yokes.slice(0,2),'snap');task('摆好右侧两个端架',yokes.slice(2),'snap');

const dowels=centers.flatMap((x,i)=>sides.flatMap((end,j)=>sides.map((s,k)=>part('B','shelf-dowel-'+i+'-'+j+'-'+k,
  '定位木销','Ø 8 × 30 mm','槽纹硬木','hardware','dowel',[x+s*.084,.169,end*.185],
  [-.34+k*.045,.004,.90+i*.09+j*.036],[0,0,quarterTurn],[Math.sign(x)*.18,-.08,end*.25],()=>[
    drum(.004,.028,origin,'dowel',16),drum(.0033,.002,[0,.015,0],'dowel',16,.004)],
  {assembledRot:[quarterTurn,0,0]}))));
step('轻敲木销','在四根下横档的内侧分别敲入两根木销，露出约一半给搁架定位。','拆下搁架后握住木销，沿孔轴拔出。',dowels,{
  hardwareBadge:{iconKind:'dowel',count:8},loupe:{kind:'dowel-tap',anchorPos:dowels[0].assembledPos,caption:'两枚木销露出相同长度'},
  caution:{icon:'protect',text:'用橡胶锤轻拍木销，避免碰伤桦木横档。'}});
task('轻敲左架定位木销',dowels.slice(0,4),'tap-hammer');task('轻敲右架定位木销',dowels.slice(4),'tap-hammer');

const shelves=centers.map((x,i)=>part('C','slatted-shelf-'+i,'下层条板置物架','37 × 25 cm',wood,'panel','panel-wide',
  [x,.169,0],[x,.023,.55],origin,[Math.sign(x)*.28,.08,.04],()=>[
    ...Array.from({length:5},(_,n)=>rounded(.041,.017,.37,[(n-2)*.052,.011,0],'birchLight')),
    ...sides.map(s=>rounded(.247,.020,.030,[0,-.006,s*.17],'birch'))
  ]));
step('合拢端架夹住搁架','从内侧将搁架端部对准木销，合拢两只端架，让条板面朝向桌面。','先分开两只端架，再把搁架从木销上取下。',shelves);
task('合拢左搁架',[shelves[0]],'snap');task('合拢右搁架',[shelves[1]],'snap');

function longBolt():Piece[]{
  const head=new THREE.Shape();head.absarc(0,0,.006,0,2*Math.PI,false);
  const hole=new THREE.Path();
  for(let i=0;i<=6;i++){const a=i*Math.PI/3;if(i===0)hole.moveTo(.003,0);else hole.lineTo(.003*Math.cos(a),.003*Math.sin(a));}
  head.holes.push(hole);
  return [{geo:new THREE.ExtrudeGeometry(head,{depth:.003,bevelEnabled:false}).rotateX(-quarterTurn).translate(0,-.003,0),finish:'metal'},
    drum(.0055,.001,[0,.0004,0],'socket'),drum(.003,.059,[0,.030,0],'steel',20),
    ...Array.from({length:6},(_,i)=>drum(.003,.0015,[0,.043+i*.003,0],'metal',16,.0035))];
}
const bolts=centers.flatMap((x,i)=>sides.flatMap((end,j)=>sides.map((s,k)=>part('D','shelf-bolt-'+i+'-'+j+'-'+k,'长内六角连接螺栓',
  'M6 × 60 mm','镀锌钢','hardware','screw',[x+s*.107,.163,end*.224],[.17+k*.075,.007,.90+i*.09+j*.036],
  [0,0,quarterTurn],[Math.sign(x)*.27,-.06,end*.36],longBolt,{assembledRot:[-end*quarterTurn,0,0],screwAxis:'z'}))));
step('锁紧搁架连接螺栓','从横档外侧带入螺栓。对角轮流拧紧，令端架与搁架组成稳定的底座。','托住搁架，轮流松开两端的螺栓。',bolts,{
  hardwareBadge:{iconKind:'screw',count:8},usesAllenKey:true,loupe:{kind:'cam-bolt',anchorPos:bolts[0].assembledPos,caption:'头部贴平横档，停止加力'}});
task('固定左桦木底座',bolts.slice(0,4),'screw');task('固定右桦木底座',bolts.slice(4),'screw');

function riser():Piece[] {
  const post=new THREE.Shape();
  post.moveTo(-.018,-.097);post.lineTo(.018,-.097);post.lineTo(.018,.092);
  post.lineTo(-.018,.092);post.closePath();
  for(let i=0;i<5;i++){
    const hole=new THREE.Path();hole.absarc(0,-.075+i*.028,.0058,0,Math.PI*2,true);post.holes.push(hole);
  }
  return [{geo:new THREE.ExtrudeGeometry(post,{depth:.033,bevelEnabled:false,curveSegments:12}).translate(0,0,-.0165),finish:'birchLight'},
    rounded(.047,.016,.046,[0,.088,0],'birch'),
    {geo:new THREE.CylinderGeometry(.006,.006,.047,20).rotateZ(quarterTurn).translate(0,.088,0),finish:'metal'}];
}
const posts=centers.flatMap((x,i)=>sides.map((end,j)=>part('E','adjusting-post-'+i+'-'+j,'多孔调节立杆','19 × 3.6 cm',wood,'leg','rail',
  [x,.608,end*.205],[x+end*.12,.025,.22],[0,0,quarterTurn],[Math.sign(x)*.27,.20,end*.12],riser)));
step('扶正底座，插入调节立杆','将底座翻正，从上方把四根立杆穿入导向方孔。对齐所需孔位，扶住立杆等待装销。','托住立杆，拔销后向上抽出木杆。',posts,{
  caution:{icon:'align',text:'平放桌面时，前后立杆应选同一档孔位。'}},true);
task('插入左侧立杆',posts.slice(0,2),'slide-track');task('插入右侧立杆',posts.slice(2),'slide-track');

const pins=centers.flatMap((x,i)=>sides.map((end,j)=>part('F','index-pin-'+i+'-'+j,'实木角度调节插销','Ø 11 × 82 mm',wood,'hardware','dowel',
  [x,.617,end*.205],[-.08+i*.13,.006,.91+j*.038],[0,0,quarterTurn],[Math.sign(x)*.29,.14,end*.30],()=>[
    drum(.0055,.076,origin,'birchLight',24),drum(.009,.007,[0,-.041,0],'birch',24),
    drum(.0042,.003,[0,.0395,0],'birchLight',24,.0055)],{assembledRot:[-end*quarterTurn,0,0]})));
step('横插木销锁定高度','将四枚木销分别推过立杆的通孔，再让木销落在导向座上。前后选不同档位可改变托架倾角。','卸下桌面后稍抬托架，再退出木销。',pins,{
  hardwareBadge:{iconKind:'dowel',count:4},loupe:{kind:'shelf-pin',anchorPos:pins[0].assembledPos,caption:'木销两端都应伸出导向座'},
  caution:{icon:'protect',text:'调整孔位前先移走桌面，避免立杆滑落夹手。'}},true);
task('插入左侧两枚木销',pins.slice(0,2),'click-latch');task('插入右侧两枚木销',pins.slice(2),'click-latch');

const bearers=centers.map((x,i)=>part('G','tilting-bearer-'+i,'可倾斜顶部托梁','57 × 5 cm',wood,'rail','rail',
  [x,.697,0],[x,.025,1.12],[0,quarterTurn,0],[Math.sign(x)*.30,.27,0],()=>[
    rounded(.05,.016,.57,origin,'birchLight'),
    ...sides.flatMap(end=>[rounded(.050,.002,.081,[0,.0085,end*.197],'rubber'),
      ...sides.map(s=>rounded(.004,.027,.036,[s*.024,-.012,end*.205],'metal'))])]));
step('扣合顶部托梁','将托梁下方的金属耳片对准两根立杆顶端的枢轴，两端同时按入。','托住托梁，依次松开枢轴两端的耳片。',bearers,{},true);
task('扣合两根顶部托梁',bearers,'click-latch');

const top=part('H','white-worktop','白色蜂窝芯桌面','140 × 60 × 3.4 cm','白色饰面蜂窝板','panel','panel-wide',
  [0,.723,0],[0,.017,-.19],origin,[0,.35,.09],()=>[
    rounded(1.4,.031,.60,[0,.0015,0],'matteWhite'),rounded(1.398,.003,.598,[0,-.0155,0],'matteWhite')]);
step('放置桌面','两人抬起桌面，居中放在两根托梁的防滑垫上，检查左右悬挑是否一致。','先清空桌面，两人从长边托起。',[top],{
  caution:{icon:'two-people',text:'一人扶一端，缓慢落下桌面，手指避开托梁。'}},true);
task('居中放置白色桌面',[top],'snap');
export const mittbackDeskModel:FurnitureModelDefinition=finish({id:'ikea-99417194',series:'LAGKAPTEN / MITTBACK',
  cnName:'拉格开普 / 米特巴克 书桌',articleNumber:'994.171.94',category:'desk',categoryLabel:'画架式书桌',dimensions:'140 × 60 × 74 cm',
  subtitle:'实木画架 · 可调托梁',materialSummary:'桦木实木、白色蜂窝芯板与镀锌连接件',difficulty:'适中',estimatedMinutes:40,
  tagline:'两座桦木画架托起白色桌面，下层条板架留出图册和绘图工具的位置。',swatchHex:'#e9d5b2',
  floorRingRadius:1,defaultCameraPos:[1.62,1.29,1.89],defaultCameraTarget:[0,.37,0],heroCameraPos:[1.50,1.13,1.79],heroCameraTarget:[0,.38,0]},
  [{id:'mallet',name:'橡胶锤',iconKind:'hammer',required:true,workaround:'可隔着木垫块用小锤轻拍。'},
    {id:'hex',name:'内六角扳手',iconKind:'allen-key',required:true,workaround:'可换用尺寸匹配的六角批头。'}]);
