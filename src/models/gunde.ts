import * as THREE from 'three';
import { createRoundedRectShape } from '../three/materials';
import { annulus, cylinder, dark, extrude, stoolAssembly, zero, type Surface } from './kyrre';
import type { FurnitureModelDefinition, PartSpec, Vec3 } from '../types/furniture';

const kit=stoolAssembly('gunde',.78);
const steel:Surface[1]=[0x343536,true], shell:Surface[1]=[0x414243], rubber:Surface[1]=[0x252525];
const pivot:Vec3=[0,.28,.045];
const quarter=Math.PI/2;
function tube(path:Vec3[],r=.009) {
  const curve=new THREE.CatmullRomCurve3(path.map(p=>new THREE.Vector3(...p)));
  return new THREE.TubeGeometry(curve,Math.max(8,path.length*9),r,16,false).translate(0,-pivot[1],-pivot[2]);
}
function arch(x:number, side:Array<[number,number]>, crownY:number,crownZ:number):Vec3[]{
  const half=side.map(([y,z]):Vec3=>[-x,y,z]);
  return [...half,[-x+.008,crownY-.004,crownZ],[-x+.024,crownY,crownZ],
    [0,crownY,crownZ],[x-.024,crownY,crownZ],[x-.008,crownY-.004,crownZ],
    ...half.reverse().map(([px,y,z]):Vec3=>[-px,y,z])];
}
const main=kit.piece('front-frame','A','主前腿靠背管架','frame','Ø 18 mm 黑钢管','涂层钢','frame-left',
  pivot,zero,[0,.08,-.12],[-.41,.030,-.06],[-1.06,0,0],()=>{
    const path=arch(.193,[[.010,.210],[.14,.131],[.28,.045],[.446,-.064],[.542,-.122],[.751,-.182]],.771,-.188);
    return [[tube(path),steel],[tube([[-.193,.425,-.051],[.193,.425,-.051]],.008),steel]];
  });
const rear=kit.piece('rear-frame','B','后撑折叠管架','frame','Ø 17 mm 黑钢管','涂层钢','frame-right',
  pivot,zero,[0,-.04,.15],[.13,.016,-.14],[.811,0,0],()=>{
    const path=arch(.174,[[.010,-.210],[.145,-.081],[.28,.045],[.409,.167]],.424,.174);
    return [[tube(path,.0085),steel],[tube([[-.174,.09,-.134],[.174,.09,-.134]],.0065),steel]];
  });
const rivets:PartSpec[]=[], shoes:PartSpec[]=[], clips:PartSpec[]=[];
for(const [i,sign] of ([-1,1] as const).entries()){
  const rot:Vec3=[0,0,-sign*quarter];
  rivets.push(kit.piece('pivot-'+i,'C','铰链铆钉轴','hardware','Ø 7 × 37 mm','镀锌钢','cam-lock',
    [sign*.184,.28,.045],rot,[sign*.15,0,0],[-.48+i*.07,.007,.46],[0,0,quarter],()=>{
      const head=new THREE.LatheGeometry([[0,.019],[.007,.019],[.0075,.020],[.006,.021],[0,.0214]].map(([r,y])=>new THREE.Vector2(r,y)),32);
      return [[cylinder(.0035,.039),steel],[head,[0x494a4b,true]],[annulus(.0068,.0035,.0016).translate(0,-.015,0),steel]];
    }));
  for(const front of [true,false]){
    const x=front ? .193 : .174, z=front ? .210 : -.210, angle=front ? -.55 : .75;
    shoes.push(kit.piece('foot-'+(front?'front-':'rear-')+i,'G','防滑管脚套','hardware','Ø 20 × 23 mm','橡胶','foot',
      [sign*x,.010,z],[angle,0,0],[sign*.095,-.10,Math.sign(z)*.12],
      [.05+(i*2+Number(front))*.053,.012,.46],zero,()=>{
        const profile=[[0,-.009],[.009,-.009],[.0105,-.007],[.0105,.011],[.0093,.013],[.0089,.012],[.0089,-.005],[0,-.005]];
        return [[new THREE.LatheGeometry(profile.map(([r,y])=>new THREE.Vector2(r,y)),36),rubber]];
      }));
  }
  clips.push(kit.piece('clip-'+i,'F','座底限位卡扣','hardware','26 × 23 mm','增强聚酰胺','foot',
    [sign*.121,.424,.174],zero,[sign*.09,-.11,.08],[-.28+i*.065,.015,.46],zero,()=>{
      // Open C jaw wraps around the front support tube; the open mouth faces the floor.
      const jaw=new THREE.Shape(), start=-Math.PI*.27,end=Math.PI*1.27;
      jaw.absarc(0,0,.013,start,end,false);
      jaw.absarc(0,0,.009,end,start,true); jaw.closePath();
      return [[extrude(jaw,.025,.00035).rotateY(quarter),dark],[new THREE.BoxGeometry(.032,.004,.028).translate(0,.014,0),dark]];
    }));
}
const back=kit.piece('back','D','带提手孔的弧形靠背','panel','39 × 14 cm','模压聚丙烯','step-top',
  [0,.703,-.161],zero,[0,.14,-.13],[.02,.045,.245],[quarter,0,0],()=>{
    const outline=createRoundedRectShape(.385,.143,.028);
    const grip=createRoundedRectShape(.109,.029,.013).getPoints(18);
    outline.holes.push(new THREE.Path(grip.map(p=>new THREE.Vector2(p.x,p.y+.032))));
    const g=extrude(outline,.007,.002),p=g.getAttribute('position');
    for(let k=0;k<p.count;k++){
      const x=p.getX(k),y=p.getY(k);
      p.setZ(k,p.getZ(k)-.22*y+.021*(x/.193)**2);
    }
    g.computeVertexNormals();
    const surfaces:Surface[]=[[g,shell]];
    for(const side of [-1,1]) surfaces.push([extrude(createRoundedRectShape(.026,.049,.007),.025,.001)
      .translate(side*.181,-.013,.001),shell]);
    return surfaces;
  });
const seat=kit.piece('seat','E','模压折叠座板','panel','37 × 37 cm','模压聚丙烯','step-lower',
  [0,.448,.026],zero,[0,.125,.09],[.52,.023,.18],zero,()=>{
    // Concentric sections give the seat a shallow dish and rolled front lip.
    const boundary=createRoundedRectShape(.370,.372,.038).getPoints(14);
    if(boundary[0].distanceToSquared(boundary[boundary.length-1])<1e-14) boundary.pop();
    const n=boundary.length, coords:number[]=[],triangles:number[]=[];
    const bands=[[.0001,-.007],[.45,-.006],[.78,-.003],[.95,.002],[.995,.003],[1,0],[.993,-.009],[.94,-.011],[.45,-.015],[.0001,-.016]];
    for(const [index,[scale,y]] of bands.entries()){
      for(const p of boundary)coords.push(p.x*scale,y-.011*Math.max(0,p.y/.186)**4*scale**4,p.y*scale);
      if(index===0)continue;
      for(let i=0;i<n;i++){const a=(index-1)*n+i,b=(index-1)*n+(i+1)%n;triangles.push(a,b,a+n,b,b+n,a+n)}
    }
    const g=new THREE.BufferGeometry();g.setAttribute('position',new THREE.Float32BufferAttribute(coords,3));g.setIndex(triangles);g.computeVertexNormals();
    return [[g,shell],[new THREE.BoxGeometry(.28,.01,.016).translate(0,-.016,-.077),dark]];
  });
const sidePose={pos:[.28,.206,0] as Vec3,rot:[0,0,quarter] as Vec3};
const folded={ [rear.id]:{pos:pivot,rot:[-.98,0,0] as Vec3} };
const start=kit.step('侧放主前腿管架','让左侧管壁靠在软垫上，靠背端朝外。','将主框从软垫上抬起收纳。',
  '找到左右两侧相同高度的铰点。',[main],false,{stagePose:sidePose,caution:{icon:'protect',text:'垫平管架，避免它在穿轴时滚动。'}});
kit.task(start,'放稳主前腿管架',[main],'snap');
const nest=kit.step('将后撑框收入主框内','把较窄的后撑放在主框两侧之间，两框近乎合拢。','抽出后撑框。',
  '两侧管架要在同一位置交叉。',[rear],false,{stagePose:sidePose,partOverrides:folded});
kit.task(nest,'对齐内外管架',[rear],'snap');
const hinge=kit.step('扣合两侧铰链轴','沿横向依次穿入铰链轴，让铆头贴住外侧管壁。','支承两框，在分解视图中沿轴线取出铆钉。',
  '观察轴肩与内框之间的转动间隙。',rivets,false,{stagePose:sidePose,partOverrides:folded,hardwareBadge:{iconKind:'cam-lock',count:2},
    loupe:{kind:'cam-lock',anchorPos:rivets[1].assembledPos,caption:'轴肩跨过内外两道管壁'}});
for(const [i,p] of rivets.entries())kit.task(hinge,'扣合'+(i?'右':'左')+'侧铰链轴',[p],'click-latch');
const foot=kit.step('给四条管腿套上脚套','顺着管口把脚套推到底。','沿管轴拔出四只脚套。','两组管径略有不同，分别套在对应脚端。',shoes,false,
  {stagePose:sidePose,hardwareBadge:{iconKind:'foot',count:4}});
for(const end of ['front','rear'])kit.task(foot,'压紧'+(end==='front'?'前':'后')+'腿脚套',shoes.filter(s=>s.id.includes(end)),'click-latch');
const bs=kit.step('立起框架，装上靠背','让四脚着地，把有提手孔的一端朝上，靠背两边贴合主框。','托住靠背并向上取下。',
  '靠背凹面朝向座位。',[back],false,{caution:{icon:'align',text:'展开后撑时，握住横管，手指避开交叉铰点。'}});
kit.task(bs,'嵌入弧形靠背',[back],'snap');
const ss=kit.step('放下模压座板','将座板后部定位在主框横管上，再放下前缘。','托住座板，抬起前缘并取出。',
  '圆滑下弯的一边朝前。',[seat],false);
kit.task(ss,'落放座板',[seat],'snap');
const lock=kit.step('锁住座底限位卡扣','从座板下方检查两个卡扣，让卡爪完整包住后撑顶端横管。','空载托起座面，从两侧松开卡扣。',
  '两个卡口都扣实以后再使用。',clips,false,{hardwareBadge:{iconKind:'foot',count:2},loupe:{kind:'cam-lock',anchorPos:clips[0].assembledPos,caption:'C 形卡爪包住前缘横管'}});
for(const [i,p] of clips.entries())kit.task(lock,'扣紧座底'+(i?'右':'左')+'侧限位件',[p],'click-latch');
export const gundeModel:FurnitureModelDefinition=kit.finish({id:'ikea-80217798',series:'GUNDE',cnName:'冈德尔 折叠椅',articleNumber:'802.177.98',
  category:'chair',categoryLabel:'折叠椅',dimensions:'41 × 45 × 78 cm',subtitle:'交叉钢管框与提手靠背',materialSummary:'涂层钢、模压塑料与橡胶',
  difficulty:'轻松',estimatedMinutes:12,tagline:'收起后撑即可折拢，两侧交叉管架围住轻薄座板。',swatchHex:'#373839',floorRingRadius:.4,
  defaultCameraPos:[.87,.75,1.08],defaultCameraTarget:[0,.39,0],heroCameraPos:[.76,.70,.98],heroCameraTarget:[0,.39,0]});
gundeModel.prepGuide!.tools=[{id:'mat',name:'防刮软垫',iconKind:'blanket',required:false,workaround:'可将包装纸箱铺平。'}];
gundeModel.prepGuide!.notInBoxNote='此分解演示展示铆接结构；日常使用只需展开和折叠，无需拆卸工厂铆钉。';
gundeModel.prepGuide!.unpackCameraPos=[0,2.15,.96];
