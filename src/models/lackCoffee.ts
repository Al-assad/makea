import * as THREE from 'three';
import { createDoubleEndedBoltGroup, finalizeBuiltPart } from '../three/materials';
import type { FurnitureModelDefinition, PartSpec, Vec3 } from '../types/furniture';
import { createPanelGeometry, rectangularOutline, type PanelBore } from './panelGeometry';
import { dark, socketScrew, stoolAssembly, zero, type Surface } from './kyrre';

const kit=stoolAssembly('lack-coffee',.45);
const white: Surface[1]=[0xf2efe9], core: Surface[1]=[0xc7ad88];
const legs: PartSpec[]=[], studs: PartSpec[]=[], pads: PartSpec[]=[], shelfBolts: PartSpec[]=[];
const sides=[[-1,1],[1,1],[1,-1],[-1,-1]] as const;
const legMid=.2015, legHalf=.1985, shelfY=.144;
function board(w:number,h:number,d:number,bores:PanelBore[]=[],bevel=.0008) {
  return createPanelGeometry(rectangularOutline(w,d),h,bores,{bevel,faceOutline:rectangularOutline(w-bevel*2,d-bevel*2)});
}
const top=kit.piece('top','A','加厚主桌面','panel','900 × 550 × 50 mm','白色饰面蜂窝夹芯板','panel-wide',
  [0,.425,0],zero,[0,.16,0],[-.37,.025,-.36],zero,()=>[[board(.90,.05,.55,sides.map(([x,z])=>({
    mouth:[x*.425,-.025,z*.250],axis:'y',side:-1,profile:[[0,.0044],[.024,.0041],[.024,0]]
  }))),white]]);
const shelf=kit.piece('shelf','D','下层收纳搁板','panel','800 × 524 × 16 mm','白色饰面纤维板','panel-wide',
  [0,shelfY,0],zero,[0,-.09,.19],[-.37,.008,.31],zero,()=>[[board(.8,.016,.524,sides.map(([x,z])=>({
    mouth:[x*.4,0,z*.25],axis:'x',side:x,profile:[[0,.0033],[.027,.0031],[.027,0]]
  }))),white]]);
shelf.approachOffset=[0,0,.45];
for(const [i,[x,z]] of sides.entries()){
  const px=x*.425,pz=z*.25;
  const bolt=kit.piece('double-stud-'+i,'B','双头牙螺杆','hardware','Ø 8 × 46 mm','镀锌钢','cam-bolt',
    [px,.4,pz],zero,[x*.083,-.057,z*.055],[.19+i*.066,.006,.21],[Math.PI/2,0,0],id=>{
      const built=createDoubleEndedBoltGroup(.046,new THREE.MeshStandardMaterial({color:0xa9a69e,metalness:.78,roughness:.34}),
        new THREE.LineBasicMaterial({color:0x514e49}));
      return finalizeBuiltPart(id,built,false);
    });
  bolt.screwAxis='y'; studs.push(bolt);
  const leg=kit.piece('leg-'+i,'C','空心方桌腿','leg','50 × 50 × 397 mm','白色饰面木质空心腿','leg',
    [px,legMid,pz],zero,[x*.139,-.109,z*.10],[.43,.025,-.40+i*.088],[0,0,Math.PI/2],()=>{
      const pieces:Surface[]=[];
      // Four separate 3 mm walls leave an open cavity around the shelf fastener.
      for(const side of [-1,1] as const){
        const holes:PanelBore[]=[
          {axis:'x',side:x,mouth:[x*.0015,shelfY-legMid,0],profile:side===x
            ? [[0,.0065],[.003,.0065]] : [[0,.0035],[.003,.0035]]},
          {axis:'x',side:x===1?-1:1,mouth:[-x*.0015,shelfY-legMid,0],profile:[[0,side === x ? .0065 : .0035]]}
        ];
        pieces.push([board(.003,2*legHalf,.05,holes,.00023).translate(side*.0235,0,0),white]);
        pieces.push([board(.044,2*legHalf,.003,[],.00023).translate(0,0,side*.0235),white]);
      }
      const plug=board(.044,.030,.044,[{axis:'y',side:1,mouth:[0,.015,0],profile:[[0,.0044],[.025,.0041],[.025,0]]}]);
      pieces.push([plug.translate(0,legHalf-.015,0),core],[board(.044,.007,.044).translate(0,-legHalf+.0035,0),core]);
      return pieces;
    });
  leg.screwAxis='y'; legs.push(leg);
  const screw=kit.piece('shelf-bolt-'+i,'E','搁板固定长螺钉','hardware','内六角，72 mm','镀锌钢','screw',
    [x*.4479,shelfY,pz],[0,0,x*Math.PI/2],[x*.24,-.032,z*.12],[.19+i*.072,.007,.32],[Math.PI/2,0,0],id=>socketScrew(id,.072));
  screw.screwAxis='x'; shelfBolts.push(screw);
  pads.push(kit.piece('pad-'+i,'F','方形保护垫','hardware','44 × 44 × 3 mm','合成毡','foot',
    [px,.0015,pz],zero,[x*.145,-.18,z*.105],[.19+i*.072,.0015,.47],zero,()=>[[board(.044,.003,.044,[],.0005),dark]]));
}
const s0=kit.step('倒放主桌面','将加厚桌面放在铺平的纸箱上，四角的螺孔朝上。','托住桌面两端，包好饰面。',
  '让整块桌面得到支承。',[top],true,{caution:{icon:'protect',text:'纸箱上若有砂粒或订书钉，先清理干净。'}});
kit.task(s0,'将主桌面倒放就位',[top],'snap');
const s1=kit.step('旋入双头牙螺杆','把四根双头螺杆分别旋入桌底孔位，留下上半段螺纹连接桌腿。','逆向旋出双头螺杆。',
  '保持螺杆垂直，旋至中部定位环贴合。',studs,true,
  {hardwareBadge:{iconKind:'cam-bolt',count:4},loupe:{kind:'cam-bolt',anchorPos:studs[0].assembledPos,caption:'中间六角段留在接合面'}});
kit.task(s1,'旋入第一对角的螺杆',[studs[0],studs[2]],'screw');
kit.task(s1,'旋入另一对角的螺杆',[studs[1],studs[3]],'screw');
const s2=kit.step('旋紧四条方腿','将方腿端孔对准外露螺纹，整条腿一起旋转，使上端贴合桌底。','扶住主桌面，逐条反向旋下方腿。',
  '停在方腿与桌边平行的位置，让两端的侧孔面向搁板。',legs,true);
for(const [i,leg] of legs.entries()) kit.task(s2,'旋紧'+['左前','右前','右后','左后'][i]+'腿',[leg],'screw');
const s3=kit.step('压合脚底保护垫','将四个保护垫压在方腿底面中央。','从保护垫的一角慢慢揭起。',
  '垫片边缘应在腿底轮廓内。',pads,true,{hardwareBadge:{iconKind:'foot',count:4}});
kit.task(s3,'压合四个保护垫',pads,'click-latch');
const s4=kit.step('翻正并送入下层搁板','双手托住桌面翻正落地，从长边水平推入搁板，使短边端孔与腿侧孔对齐。','托住搁板，从桌子长边平移抽出；再把桌体倒放。',
  '用包装纸箱垫在搁板下方，保持两端水平。',[shelf],false,
  {caution:{icon:'align',text:'四颗长螺钉全部带入前，持续支托搁板。'}});
kit.task(s4,'翻正桌架，推入搁板',[shelf],'slide-track');
const s5=kit.step('交叉锁紧下层搁板','从外侧穿过方腿，先让四颗长螺钉分别咬合，再交叉拧紧。','托住搁板，先逐颗松开，再取下四颗长螺钉。',
  '螺钉头贴平腿侧后即可移走支托。',shelfBolts,false,{usesAllenKey:true,hardwareBadge:{iconKind:'screw',count:4},
    loupe:{kind:'cam-bolt',anchorPos:shelfBolts[1].assembledPos,caption:'长螺钉穿过空心腿，咬入搁板端面'}});
kit.task(s5,'锁紧第一对角的长螺钉',[shelfBolts[0],shelfBolts[2]],'screw');
kit.task(s5,'锁紧另一对角的长螺钉',[shelfBolts[1],shelfBolts[3]],'screw');
export const lackCoffeeModel: FurnitureModelDefinition=kit.finish({id:'lack-coffee',series:'LACK',cnName:'拉克 茶几',articleNumber:'203.529.87',
  category:'table',categoryLabel:'茶几',dimensions:'90 × 55 × 45 cm',subtitle:'白色双层长方茶几',materialSummary:'白色饰面蜂窝夹芯桌面、空心方腿及镀锌钢件',
  difficulty:'轻松',estimatedMinutes:18,tagline:'四条方腿与加厚桌面齐边，下层薄搁板留出开放的收纳空间。',swatchHex:'#EEECE7',
  floorRingRadius:.64,defaultCameraPos:[1.12,.81,1.35],defaultCameraTarget:[0,.22,0],heroCameraPos:[1.02,.72,1.29],heroCameraTarget:[0,.22,0]});
lackCoffeeModel.prepGuide!.floorSpace='约 2 × 1.6 m 的平整地面';
lackCoffeeModel.prepGuide!.unpackCameraPos=[0,2.35,1.07];
for(const step of lackCoffeeModel.steps) step.cameraPos=[1.06,.83,1.30];
