import * as THREE from 'three';
import { createRoundedRectShape } from '../three/materials';
import type { FurnitureModelDefinition, Vec3 } from '../types/furniture';
import { deskKit, drum, halfTurn, origin, quarterTurn, rounded, type Piece } from './lagkaptenAdils';

const {part, step, task, finish} = deskKit('utespelare', .78);
const black = 'matteCharcoal';
const ends = [-1, 1];
const coating = '黑色粉末涂层钢';

function strut(start:Vec3, end:Vec3, w:number, d:number):Piece {
  const a=new THREE.Vector3(...start), delta=new THREE.Vector3(...end).sub(a);
  const piece=rounded(w,delta.length(),d,origin,black);
  piece.geo.applyQuaternion(new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0,1,0),delta.clone().normalize()));
  piece.geo.translate(...a.addScaledVector(delta,.5).toArray());
  return piece;
}
function deck():Piece[] {
  // Shallow inward front arc leaves room to sit closer to the keyboard.
  const profile=new THREE.Shape();
  profile.moveTo(-.78,.30); profile.lineTo(.78,.30);
  profile.quadraticCurveTo(.797,.30,.797,.283); profile.lineTo(.797,-.282);
  profile.quadraticCurveTo(.797,-.300,.779,-.300); profile.lineTo(.49,-.300);
  profile.bezierCurveTo(.32,-.300,.19,-.268,0,-.268);
  profile.bezierCurveTo(-.19,-.268,-.32,-.300,-.49,-.300);
  profile.lineTo(-.779,-.300); profile.quadraticCurveTo(-.797,-.300,-.797,-.282);
  profile.lineTo(-.797,.283); profile.quadraticCurveTo(-.797,.30,-.78,.30);
  const geo=new THREE.ExtrudeGeometry(profile,{depth:.020,bevelEnabled:true,bevelThickness:.002,bevelSize:.002,bevelSegments:3})
    .translate(0,0,-.010).rotateX(-quarterTurn);
  return [{geo,finish:black},...ends.flatMap(s=>ends.map(k=>drum(.0032,.0006,[s*.64,-.012,k*.19],'socket')))];
}
const top=part('A','main-surface','弧边主桌面','160 × 60 × 2.4 cm','深灰饰面板','panel','panel-wide',
  [0,.768,.098],[0,.012,0],[halfTurn,0,0],[0,.25,.12],deck);
step('铺好主桌面','将桌面反扣在包装纸板上。让弧边朝座位，直边一侧留出后网板的位置。','双手托住长边，抬走主桌面。',[top]);
task('铺平主桌面',[top],'snap');

const rails=[-.094,.29].map((z,i)=>part('B','cross-rail-'+i,'承重横档','145 × 4 cm',coating,'rail','rail',
  [0,.734,z],[0,.024,.47+i*.08],origin,[0,-.12,i?.14:-.14],()=>[
    rounded(1.45,.044,.037,origin,black),
    ...ends.flatMap(s=>[rounded(.009,.058,.052,[s*.724,0,0],black),rounded(.082,.004,.057,[s*.64,.020,0],black)])]));
step('放置前后横档','将横档安装耳贴在桌底，让两端的接头位于同一条侧架安装线上。','分别托起前后横档。',rails);
task('对齐前后横档',rails,'snap');

function socketBolt(length:number):Piece[] {
  const shape=new THREE.Shape(); shape.absarc(0,0,.006,0,2*Math.PI,false);
  const socket=new THREE.Path();
  for(let n=0;n<=6;n++){const a=n*Math.PI/3; if(!n)socket.moveTo(.0033,0); else socket.lineTo(.0033*Math.cos(a),.0033*Math.sin(a));}
  shape.holes.push(socket);
  return [{geo:new THREE.ExtrudeGeometry(shape,{depth:.0035,bevelEnabled:false,curveSegments:12}).rotateX(-quarterTurn).translate(0,-.003,0),finish:black},
    drum(.003,length,[0,length/2+.0005,0],'metal',16),drum(.0056,.001,[0,.001,0],'socket',24)];
}
const topBolts=ends.flatMap((s,i)=>rails.map((r,j)=>part('C','rail-bolt-'+i+'-'+j,'横档内六角螺栓','M6 × 55 mm','发黑钢','hardware','screw',
  [s*.64,.712,r.assembledPos[2]],[-.44+j*.065,.007,.71+i*.053],[0,0,quarterTurn],[s*.12,-.2,j?.13:-.13],()=>socketBolt(.055),{screwAxis:'y'})));
step('固定横档','把螺栓穿过横档下壁的通孔，交替拧紧两侧安装耳。','扶住横档，交替退出固定螺栓。',topBolts,{
  usesAllenKey:true,hardwareBadge:{iconKind:'screw',count:4},loupe:{kind:'cam-bolt',anchorPos:topBolts[0].assembledPos,caption:'六角扳手插到底再转动'}});
task('固定左侧安装耳',topBolts.slice(0,2),'screw'); task('固定右侧安装耳',topBolts.slice(2),'screw');

const frames=ends.map((s,i)=>part('D','raked-frame-'+i,'斜撑钢腿侧架','74 × 69 cm',coating,'leg','panel-tall',
  [s*.744,.378,0],[s*1.10,.031,0],[0,0,quarterTurn],[s*.30,-.08,0],()=>[
    strut([0,-.36,.323],[0,.355,.142],.049,.053),strut([0,-.36,-.324],[0,.355,-.146],.049,.053),
    rounded(.045,.043,.722,[0,.356,-.016],black),
    strut([0,.087,-.218],[0,.255,.166],.025,.028),
    ...ends.flatMap(end=>[rounded(.052,.013,.055,[0,-.36,end*.324],'rubber'),
      rounded(.054,.006,.070,[0,.374,end*.285],black)])]));
step('接入左右斜撑侧架','让侧架的长托臂朝向桌底，前后斜管的脚端向外张开。','一人扶稳侧架，另一人将接头拉离横档。',frames);
task('接好左侧钢架',[frames[0]],'snap'); task('接好右侧钢架',[frames[1]],'snap');

const joints=ends.flatMap((s,i)=>rails.map((r,j)=>part('E','side-bolt-'+i+'-'+j,'侧架内六角螺栓','M8 × 45 mm','发黑钢','hardware','screw',
  [s*.768,.734,r.assembledPos[2]],[.28+j*.07,.008,.71+i*.055],[0,0,quarterTurn],[s*.41,-.06,0],()=>socketBolt(.045),
  {assembledRot:[0,0,s*quarterTurn],screwAxis:'x'})));
step('锁紧侧架接头','从侧架外侧带入螺栓，先逐颗对牙，再轮流锁紧。','扶住侧架，从外侧退出螺栓。',joints,{
  usesAllenKey:true,hardwareBadge:{iconKind:'screw',count:4},loupe:{kind:'cam-bolt',anchorPos:joints[0].assembledPos,caption:'螺栓横穿侧架并进入横档端部'}});
task('锁紧左侧接头',joints.slice(0,2),'screw'); task('锁紧右侧接头',joints.slice(2),'screw');

const glides=ends.flatMap((s,i)=>ends.map((end,j)=>part('F','leveler-'+i+'-'+j,'可调脚垫','Ø 42 mm','塑料与镀锌钢','hardware','washer',
  [s*.744,.006,end*.324],[-.12+j*.07,.007,.72+i*.06],origin,[s*.36,-.24,end*.14],()=>[
    drum(.021,.010,[0,-.001,0],'rubber',32,.018), drum(.006,.022,[0,.015,0],'metal',20)],{screwAxis:'y'})));
step('旋入调节脚','将四只脚垫旋入斜管底端，先调到相近的露出高度。','从腿架底部旋出脚垫。',glides,{hardwareBadge:{iconKind:'washer',count:4}});
task('旋入左架调节脚',glides.slice(0,2),'screw'); task('旋入右架调节脚',glides.slice(2),'screw');

function wire(path:Vec3[],radius:number):Piece {
  const curve=new THREE.CurvePath<THREE.Vector3>();
  const points=path.map(p=>new THREE.Vector3(...p));
  for(let i=1;i<points.length;i++) curve.add(new THREE.LineCurve3(points[i-1],points[i]));
  return {geo:new THREE.TubeGeometry(curve,Math.max(4,points.length*5),radius,8,false),finish:black};
}
const basket=part('G','cable-basket','挂钩式钢丝理线篮','112 × 13 × 12 cm',coating,'rail','rail',
  [0,.68,-.183],[0,.064,-.89],origin,[0,-.24,-.17],()=>[
    ...Array.from({length:23},(_,i)=>{const x=(i-11)*.05;
      return wire([[x,.047,-.067],[x,-.047,-.055],[x,-.055,-.047],[x,-.055,.047],[x,-.047,.055],[x,.047,.067]],.002);}),
    ...ends.flatMap(s=>[wire([[-.56,.047,s*.067],[.56,.047,s*.067]],.003),
      wire([[-.56,-.028,s*.058],[.56,-.028,s*.058]],.002),wire([[-.56,-.055,s*.034],[.56,-.055,s*.034]],.002)]),
    ...ends.map(s=>wire([[s*.45,.047,.067],[s*.45,.079,.067],[s*.45,.082,.108],[s*.45,.053,.108]],.003))
  ]);
step('挂入理线篮','让钢丝挂钩越过后横档，一端扣牢后再扣另一端。','清空线缆，托住篮底依次解开两端挂钩。',[basket]);
task('扣住钢丝篮挂钩',[basket],'click-latch');

function vent():Piece[] {
  const outline=createRoundedRectShape(1.595,.19,.012);
  for(let row=0;row<6;row++) for(let col=0;col<48;col++){
    const hole=new THREE.Path();
    hole.absarc((col-23.5)*.032+(row%2-.5)*.012,(row-2.5)*.028,.010,0,Math.PI*2,true);
    outline.holes.push(hole);
  }
  const geo=new THREE.ExtrudeGeometry(outline,{depth:.003,bevelEnabled:false,curveSegments:5}).translate(0,0,-.0015).rotateX(-quarterTurn);
  return [{geo,finish:black},...ends.flatMap(s=>[rounded(1.568,.020,.004,[0,-.01,s*.091],black),
    rounded(.004,.020,.174,[s*.791,-.01,0],black),rounded(.046,.006,.06,[s*.744,-.019,0],'rubber')])];
}
const mesh=part('H','reversible-vent','可翻转冲孔散热网板','160 × 19 cm',coating,'panel','panel-wide',
  [0,.7785,-.305],[0,.021,-.57],origin,[0,.23,-.27],vent);
step('翻正桌架，嵌入后网板','两人翻正桌架。在后沿选好网板的安装朝向，将两端同时放进托臂，按平定位。','先向上托出网板，再由两人将桌架翻扣在软垫上。',[mesh],{
  caution:{icon:'two-people',text:'握住主桌面和钢架抬起翻转，理线篮不能用作提手。'}},true);
task('嵌入可翻转散热网板',[mesh],'snap');

export const utespelareModel:FurnitureModelDefinition=finish({id:'ikea-40500350',series:'UTESPELARE',cnName:'乌斯佩 电竞桌',articleNumber:'405.003.50',
  category:'desk',categoryLabel:'电竞桌',dimensions:'160 × 80 × 78 cm',subtitle:'冲孔钢网 · 斜撑钢架',materialSummary:'深灰饰面板、粉末涂层钢与焊接钢丝',
  difficulty:'适中',estimatedMinutes:40,tagline:'后沿通风网板下悬着钢丝篮，显示器线缆可沿桌后收拢。',swatchHex:'#303234',
  floorRingRadius:1.09,defaultCameraPos:[1.75,1.4,2.10],defaultCameraTarget:[0,.41,0],heroCameraPos:[1.50,1.40,1.94],heroCameraTarget:[0,.42,0]},
  [{id:'allen',name:'内六角扳手',iconKind:'allen-key',required:true,workaround:'可换用尺寸相符的手动六角批头。'},
   {id:'pad',name:'防刮软垫',iconKind:'panel-wide',required:false,workaround:'将运输纸箱摊平，垫在主桌面下方。'}]);
