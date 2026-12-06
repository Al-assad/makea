import * as THREE from 'three';
import { createRoundedRectShape } from '../three/materials';
import type { FurnitureModelDefinition, Vec3 } from '../types/furniture';
import { drum, origin, quarterTurn, rounded, type Piece } from './lagkaptenAdils';
import { fastener, guidedKit } from './norberg';
import { onSide, sides, swivelCaster } from './nissafors';

const {part,guide,task,finish}=guidedKit('loshult',.49);
const pine='松木实木';
const post=.176;
const apronCenters=[.120,.456];
const frameMid=.274;
const pose=onSide(.190,.49);
const standing={cameraPos:[.71,.68,.87] as Vec3,cameraTarget:[0,.25,0] as Vec3};

function endBoard(upper:boolean):Piece{
  const h=upper?.067:.058;
  const panel=createRoundedRectShape(.328,h,.004);
  if(upper){
    // A rounded through-slot forms a finger grip at either end of the trolley.
    const cut=new THREE.Path();
    const x=.044, r=.011;
    cut.moveTo(-x,.005+r);cut.lineTo(x,.005+r);
    cut.absarc(x,.005,r,Math.PI/2,-Math.PI/2,true);cut.lineTo(-x,.005-r);
    cut.absarc(-x,.005,r,-Math.PI/2,Math.PI/2,true);
    panel.holes.push(cut);
  }
  const geo=new THREE.ExtrudeGeometry(panel,{
    depth:.012,bevelEnabled:true,bevelSize:.0008,bevelThickness:.0008,
    bevelSegments:2,curveSegments:12,
  });
  geo.translate(0,0,-.006).rotateY(quarterTurn);
  return {geo,finish:'pine'};
}
function sideLadder(s:number):Piece[]{
  const pieces:Piece[]=[];
  for(const end of sides){
    pieces.push(
      rounded(.028,.428,.028,[0,0,end*post],'pine'),
      drum(.006,.004,[0,-.214,end*post],'socket'),
    );
  }
  for(const [i,height] of apronCenters.entries()){
    const board=endBoard(i===1);
    board.geo.translate(0,height-frameMid,0);
    pieces.push(
      board,
      rounded(.017,.010,.324,[-s*.011,height-frameMid-.023,0],'birchLight'),
    );
  }
  return pieces;
}
function sideFrame(s:number){
  return part('A','wooden-end-'+(s<0?'left':'right'),'松木端框','43 × 38 cm',pine,'frame','panel-tall',
    [s*post,frameMid,0],[s*.55,.015,-.06],[0,0,quarterTurn],
    [s*.18,.012,0],()=>sideLadder(s));
}
const left=sideFrame(-1);
guide(
  '侧放第一片松木端框',
  '选一片端框平放，让托条朝上，带椭圆提手孔的边框朝向车顶。',
  '握住两根立柱将端框抬起。',
  [left],[-post,.456,0],'椭圆孔贯穿顶层端板',
  {icon:'protect',text:'在天然松木下垫干净纸板，避免压出凹痕。'},'shelf-pin',false,pose,
);
task('摆放第一片松木端框',[left],'snap');

const pinY=apronCenters.map(y=>y+.012);
function peg():Piece[]{
  return [
    drum(.0037,.025,origin,'dowel',18),
    drum(.0030,.002,[0,.0134,0],'dowel',18,.0037),
    drum(.0037,.002,[0,-.0134,0],'dowel',18,.0030),
  ];
}
function pinsForSide(s:number){
  return pinY.flatMap((y,i)=>sides.map((end,j)=>part('B','tenon-'+(s<0?'left':'right')+'-'+i+'-'+j,'定位木销','Ø 8 × 28 mm',
    '槽纹硬木','hardware','dowel',[s*.163,y,end*post],[-.30+i*.063,.004,.56+j*.046+(s>0?.12:0)],
    [0,0,quarterTurn],[s*.20,.04,end*.07],peg,{assembledRot:[0,0,quarterTurn]})));
}
const leftPins=pinsForSide(-1);
guide(
  '在端框内侧敲入木销',
  '对准上下边框接头处的小圆孔，把四枚木销各轻敲入一半，露出的部分用于定位前后围板。',
  '取下围板后，沿孔轴将木销旋转拔出。',
  leftPins,leftPins[0].assembledPos,'留出半截木销给围板端孔',
  {icon:'protect',text:'只轻敲木销端面，不要直接敲击松木边角。'},'dowel-tap',false,pose,
);
task('轻敲第一侧定位木销',leftPins,'tap-hammer');

const rails=apronCenters.flatMap((y,i)=>sides.map((end,j)=>part(i?'D':'C','pine-rail-'+i+'-'+j,
  i?'上层松木围板':'下层松木围板',i?'32.4 × 6.7 cm':'32.4 × 5.8 cm',pine,'rail','rail',
  [0,y,end*post],[0,.008,-.64-i*.17-j*.074],[end*quarterTurn,0,0],
  [0,i?.13:-.08,end*.16],()=>[
    rounded(.324,i?.067:.058,.014,origin,'pine'),
    rounded(.318,.010,.013,[0,-.023,-end*.011],'pine'),
    ...sides.map(s=>drum(.004,.001,origin,'darkHole',16).geo.rotateZ(quarterTurn).translate(s*.162,.012,0))
      .map(geo=>({geo,finish:'darkHole' as const})),
  ])));
for(const [i,level] of ['下层','上层'].entries()){
  const pair=rails.slice(i*2,i*2+2);
  guide(
    '装入'+level+'前后围板',
    '令托条朝车体内侧，将两块围板的端孔套入端框木销。围板端面应贴紧立柱。',
    '托住围板自由端，从木销上直线退出。',
    pair,[-.163,pinY[i],-post],level+'围板两侧托条朝内',
    {icon:'align',text:'确认两根托条在同一高度，再接另一片端框。'},'shelf-pin',false,pose,
  );
  task('接上'+level+'围板',pair,'snap');
}
const rightPins=pinsForSide(1);
guide(
  '装入围板自由端木销',
  '扶住围板，将余下的四枚木销分别轻敲入围板外端，保持露出量一致。',
  '分开端框后，再取出自由端的木销。',
  rightPins,rightPins[0].assembledPos,'木销与第二片端框的孔位对应',
  {icon:'protect',text:'敲击时托住围板末端，避免接头歪斜。'},'dowel-tap',false,pose,
);
task('轻敲第二侧定位木销',rightPins,'tap-hammer');

const right=sideFrame(1);
guide(
  '合拢第二片端框',
  '对准四个木销孔，双手均匀按下端框。通过提手孔确认左右端框方向相同。',
  '稳住下方围板，托起上方端框。',
  [right],[post,.456,0],'两片端框的提手孔相对',
  {icon:'align',text:'若端面没有贴平，退回检查木销，避免强压。'},'shelf-pin',false,pose,
);
task('扣合第二片端框',[right],'snap');

const bolts=sides.flatMap((s,i)=>apronCenters.flatMap((y,j)=>sides.map((end,k)=>part('E','frame-bolt-'+i+'-'+j+'-'+k,
  '内六角连接螺栓','M6 × 40 mm','镀锌钢','hardware','screw',[s*.188,y-.009,end*post],
  [.04+j*.068,.006,.56+i*.12+k*.046],[0,0,quarterTurn],
  [s*.24,-.035,end*.09],()=>fastener(.040,true),{screwAxis:'x',assembledRot:[0,0,s*quarterTurn]}))));
guide(
  '锁紧上下两圈围框',
  '把螺栓从立柱外侧带入围板端面，先锁下层，再依对角顺序收紧上层。',
  '放倒车架，托住端框后依次松开两层的螺栓。',
  bolts,bolts[0].assembledPos,'螺栓在定位木销下方穿入接头',
  {icon:'protect',text:'螺栓头贴合木面后停手，以免压伤松木。'},'cam-bolt',false,{...pose,usesAllenKey:true},
);
for(const [i,level] of ['下层','上层'].entries()){
  task('锁紧'+level+'围框',bolts.filter((_,n)=>Math.floor(n%4/2)===i),'screw');
}

const wheels=sides.flatMap((s,i)=>sides.map((end,j)=>part('F','caster-'+i+'-'+j,'迷你万向轮','Ø 44 mm','镀锌钢叉与橡胶轮',
  'hardware','washer',[s*post,.022,end*post],[.27+i*.08,.022,.54+j*.085],origin,
  [s*.12,-.14,end*.105],()=>swivelCaster(.022,'steel'),{assembledRot:[0,-s*quarterTurn,0]})));
guide(
  '接入四只脚轮',
  '将轮杆插入立柱底端的衬套，按住轮叉直到卡稳。转动车轮检查有无遮挡。',
  '从轮叉上方握稳，沿立柱方向退出脚轮。',
  wheels,wheels[0].assembledPos,'轮杆进入立柱底部的衬套',
  {icon:'protect',text:'不要将指尖放在轮面和轮叉之间。'},'shelf-pin',false,pose,
);
task('压入四只万向轮',wheels,'click-latch');

function shelf():Piece[]{
  return [
    ...Array.from({length:5},(_,i)=>rounded(.333,.011,.063,[0,0,(i-2)*.067],'pine')),
    ...sides.map(s=>rounded(.021,.007,.315,[s*.099,-.008,0],'pine')),
  ];
}
for(const [i,y] of apronCenters.entries()){
  const level=i?'上层':'下层';
  const panel=part('G','slatted-shelf-'+i,'松木条板层板','33 × 33 cm',pine,'panel','panel-wide',
    [0,y-.014,0],[0,.012,-.21+i*.39],origin,[0,i?.22:.11,.075],shelf);
  guide(
    (i?'放入':'扶正车架，放入')+level+'条板',
    (i?'':'扶住两侧提手，将车架立在四轮上。')+'让两根底筋朝下，稍倾层板穿过围框，再落在四周托条上。',
    '抬起层板一侧，倾斜抽出。',
    [panel],[.158,y-.020,0],level+'板边坐在内侧托条上',
    {icon:'align',text:'轻按四角，确认层板平放，四轮同时着地。'},'shelf-pin',true,standing,
  );
  task('落稳'+level+'层板',[panel],'snap');
}

export const loshultModel:FurnitureModelDefinition=finish({
  id:'ikea-60595743',series:'LOSHULT',cnName:'劳胡特 手推车',articleNumber:'605.957.43',
  category:'storage',categoryLabel:'迷你手推车',dimensions:'38 × 38 × 49 cm',
  subtitle:'方形松木围框 · 双层条板',materialSummary:'天然松木、镀锌钢连接件与橡胶脚轮',
  difficulty:'轻松',estimatedMinutes:25,tagline:'两层松木条板嵌在矮方框内，握住端板上的提手孔即可推动车身。',
  swatchHex:'#dbb68a',floorRingRadius:.45,defaultCameraPos:[.77,.69,.87],defaultCameraTarget:[0,.245,0],
  heroCameraPos:[.72,.68,.82],heroCameraTarget:[0,.25,0],
},[
  {id:'mallet',name:'橡胶锤',iconKind:'hammer',required:true,workaround:'可隔着木垫块用小锤轻拍木销。'},
  {id:'hex',name:'内六角扳手',iconKind:'allen-key',required:true,workaround:'可使用同尺寸的手动六角批头。'},
]);
Object.assign(loshultModel.prepGuide!,{
  floorSpace:'约 1.6 × 1.7 米，空出一侧平放端框',people:'1 人组装',
  unpackCameraPos:[0,3.05,1.05],unpackCameraTarget:[0,0,-.05],
});
