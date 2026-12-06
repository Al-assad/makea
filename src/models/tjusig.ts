import * as THREE from 'three';
import { annulus, socketScrew, stoolAssembly, zero, type Surface } from './kyrre';
import { createPanelGeometry, rectangularOutline, type PanelBore } from './panelGeometry';
import type { FurnitureModelDefinition, PartSpec, Vec3 } from '../types/furniture';

const kit=stoolAssembly('tjusig',.50);
const paint:Surface[1]=[0xf0ece3], metal:Surface[1]=[0xb5b9b9,true], plug:Surface[1]=[0xe7e3df];
const levels=[.128,.282], lanes=[-.090,0,.090], xLeg=.512, yFrame=.238, halfWidth=.018;
const sideFrames:PartSpec[]=[], tubes:PartSpec[][]=[[],[]], dowels:PartSpec[]=[], bolts:PartSpec[]=[], caps:PartSpec[]=[];
function block(w:number,h:number,d:number,holes:PanelBore[]=[],edge=.0011){
  return createPanelGeometry(rectangularOutline(w,d),h,holes,{bevel:edge,faceOutline:rectangularOutline(w-edge*2,d-edge*2)});
}
function blind(mouth:Vec3,axis:PanelBore['axis'],side:PanelBore['side'],radius:number,depth:number):PanelBore{
  return {mouth,axis,side,profile:[[0,radius],[depth,radius],[depth,0]]};
}
const seatH=.024;
const seatHoles:PanelBore[]=[];
for(const [i,sign] of ([-1,1] as const).entries()){
  const inner=sign===1?-1:1, x=sign*xLeg;
  sideFrames.push(kit.piece('frame-'+(sign<0?'left':'right'),sign<0?'B':'C',(sign<0?'左':'右')+'侧木框架','frame',
    '476 × 332 × 36 mm','白漆实木',sign<0?'frame-left':'frame-right',
    [x,yFrame,0],zero,[sign*.16,-.05,0],[sign*.38,.019,.32],[0,0,Math.PI/2],()=>{
      const surfaces:Surface[]=[];
      for(const z of [-.148,.148]){
        surfaces.push([block(.036,.476,.036).translate(0,0,z),paint]);
      }
      for(const y of levels){
        const holes=lanes.map(z=>blind([inner*halfWidth,0,z],'x',inner,.0092,.012));
        surfaces.push([block(.036,.040,.260,holes).translate(0,y-yFrame,0),paint]);
      }
      const h=.042, bores:PanelBore[]=[];
      for(const end of [-1,1]){
        bores.push(blind([0,h/2,end*.105],'y',1,.0042,.017));
        bores.push({mouth:[0,-h/2,end*.069],axis:'y',side:-1,profile:[[0,.007],[.005,.007],[.005,.0035],[h,.0035]]},
          {mouth:[0,h/2,end*.069],axis:'y',side:1,profile:[[0,.0035]]});
      }
      surfaces.push([block(.036,h,.260,bores).translate(0,.476-h/2-yFrame,0),paint]);
      return surfaces;
    }));
  for(const [j,end] of ([-1,1] as const).entries()){
    const n=i*2+j, zDowel=end*.105, zBolt=end*.069;
    seatHoles.push(blind([x,-seatH/2,zDowel],'y',-1,.0042,.017),blind([x,-seatH/2,zBolt],'y',-1,.0033,.018));
    dowels.push(kit.piece('dowel-'+n,'E','纵槽木销','hardware','Ø 8 × 32 mm','榉木','dowel',
      [x,.476,zDowel],zero,[sign*.09,.062,end*.047],[-.55+n*.055,.005,.565],[Math.PI/2,0,0],()=>{
        const profile=[[0,-.016],[.0031,-.016],[.004,-.014],[.004,.014],[.0031,.016],[0,.016]];
        const g=new THREE.LatheGeometry(profile.map(([r,y])=>new THREE.Vector2(r,y)),48), pos=g.getAttribute('position');
        for(let k=0;k<pos.count;k++){
          const x=pos.getX(k),z=pos.getZ(k);
          const scale=1-.045*(1+Math.cos(12*Math.atan2(x,z)));
          pos.setXYZ(k,x*scale,pos.getY(k),z*scale);
        }
        g.computeVertexNormals();return [[g,[0xc49c72]]];
      }));
    const bolt=kit.piece('bolt-'+n,'F','上框内六角长螺栓','hardware','M6 × 55 mm','镀锌钢','screw',
      [x,.4378,zBolt],zero,[sign*.10,-.10,end*.060],[-.22+n*.062,.007,.565],[Math.PI/2,0,0],id=>socketScrew(id,.055));
    bolt.screwAxis='y'; bolts.push(bolt);
    caps.push(kit.piece('cap-'+n,'G','螺孔塑料堵头','hardware','Ø 14 mm','白色聚乙烯','foot',
      [x,.4339,zBolt],zero,[sign*.11,-.145,end*.066],[.18+n*.047,.004,.565],zero,()=>{
        const profile=[[0,-.0012],[.006,-.0012],[.0072,-.0006],[.0072,0],[.0063,.0008],[.0063,.0018],[.0058,.002],[.0058,.0005],[0,.0005]];
        return [[new THREE.LatheGeometry(profile.map(([r,y])=>new THREE.Vector2(r,y)),40),plug]];
      }));
  }
}
const seat=kit.piece('seat','A','长凳座板','panel','1080 × 340 × 24 mm','白漆实木','panel-wide',
  [0,.488,0],zero,[0,.155,0],[0,.012,-.485],zero,()=>[[block(1.08,seatH,.34,seatHoles,.0021),paint]]);
const span=2*(xLeg-halfWidth+.0115);
for(const [level,y] of levels.entries()){
  for(const [j,z] of lanes.entries()){
    const rail=kit.piece('shoe-tube-'+level+'-'+j,'D','镀锌鞋架圆管','rail','Ø 18 × 1011 mm','镀锌钢管','rail-hole',
      [0,y,z],zero,[0,-.055*(2-level),.105*(j-1)],[0,.009,-.245+(level*3+j)*.044],zero,()=>{
        // One continuous tube with visible wall thickness and open ends.
        return [[annulus(.0088,.0077,span).rotateZ(Math.PI/2),metal]];
      });
    rail.approachOffset=[.16,0,0];tubes[level].push(rail);
  }
}
const sidePose={pos:[yFrame,.530,0] as Vec3,rot:[0,0,Math.PI/2] as Vec3};
const sideCamera={stagePose:sidePose,cameraPos:[1.06,1.27,1.50] as Vec3,cameraTarget:[0,.49,0] as Vec3};
const flat=kit.step('放平左侧框架','把 B 木框外侧垫在纸箱上，带六个盲孔的一面朝上。','托住左框，从纸箱上取下。',
  '上下两根横档各有三个钢管插孔。',[sideFrames[0]],false,{...sideCamera,caution:{icon:'protect',text:'先将包装纸箱铺平，保护框架外侧白漆。'}});
kit.task(flat,'平放左侧木框',[sideFrames[0]],'snap');
for(const [i,group] of tubes.entries()){
  const tier=i?'上':'下';
  const s=kit.step('插入'+tier+'层三根钢管','将三根空心圆管依次对准'+tier+'横档的圆孔，沿管轴压到孔底。','托住管端，沿孔轴逐根拔出。',
    '握住靠近孔口的位置，让管口平直进入木孔。',group,false,{...sideCamera,loupe:i?undefined:{kind:'shelf-pin',anchorPos:[-.494,levels[i],lanes[0]],caption:'管端插入横档盲孔'}});
  kit.task(s,'插入'+tier+'层两侧钢管',[group[0],group[2]],'slide-track');
  kit.task(s,'插入'+tier+'层中间钢管',[group[1]],'slide-track');
}
const close=kit.step('合拢右框','将 C 框的六个孔同时对准管端，双手均匀下压直到两框平行。','水平托起右侧框，均匀退出六根钢管。',
  '沿前后两道边检查两侧木框的间距。',[sideFrames[1]],false,{...sideCamera,caution:{icon:'align',text:'先让六个管端全部进入孔口，再压合右框。'}});
kit.task(close,'套合右侧木框',[sideFrames[1]],'snap');
const pins=kit.step('立起凳架，打入木销','握住两侧木框将架体扶正，把四枚木销轻敲入顶横档的浅孔。','托稳凳架，从顶横档取出四枚木销。',
  '每枚木销留出约一半长度，用来定位座板。',dowels,false,{hardwareBadge:{iconKind:'dowel',count:4},
    loupe:{kind:'dowel-tap',anchorPos:dowels[1].assembledPos,caption:'木销露出部分进入座板底面的盲孔'}});
for(let i=0;i<2;i++)kit.task(pins,'敲入'+(i?'右':'左')+'框两枚木销',dowels.slice(2*i,2*i+2),'tap-hammer');
const top=kit.step('安放宽座板','把座板底面的木销孔对准四个销头，托住两端同时下放。','将座板水平抬离销头。',
  '两端留边应当一致。',[seat],false);
kit.task(top,'落放长凳座板',[seat],'snap');
const tighten=kit.step('从顶横档下方锁紧','从左右顶横档下方分别穿入长螺栓，四颗都带入螺纹以后再交替拧紧。','托住座板，依次松开横档底部的螺栓。',
  '让螺栓头坐进沉孔。',bolts,false,{usesAllenKey:true,hardwareBadge:{iconKind:'screw',count:4},
    loupe:{kind:'cam-bolt',anchorPos:bolts[2].assembledPos,caption:'螺栓从横档下方拧入座板'}});
kit.task(tighten,'锁紧第一对角螺栓',[bolts[0],bolts[3]],'screw');
kit.task(tighten,'锁紧另一对角螺栓',[bolts[1],bolts[2]],'screw');
const finish=kit.step('盖住沉孔','将白色塑料堵头压在四处螺栓头外，手指沿边缘压平。','从堵头边缘轻轻取下。',
  '检查座板贴合、两层鞋架管端都在孔中。',caps,false,{hardwareBadge:{iconKind:'foot',count:4}});
kit.task(finish,'压合四枚白色堵头',caps,'click-latch');
export const tjusigModel:FurnitureModelDefinition=kit.finish({id:'ikea-10160861',series:'TJUSIG',cnName:'图西格 长凳,可放鞋',articleNumber:'101.608.61',
  category:'stool',categoryLabel:'换鞋长凳',dimensions:'108 × 34 × 50 cm',subtitle:'双层镀锌钢管鞋架',materialSummary:'白漆实木、镀锌钢管及塑料堵头',
  difficulty:'适中',estimatedMinutes:20,tagline:'两层圆管鞋架藏在长座板下方，两端白色木框兼作凳腿。',swatchHex:'#EEECE5',floorRingRadius:.65,
  defaultCameraPos:[1.18,.85,1.39],defaultCameraTarget:[0,.25,0],heroCameraPos:[1.02,.72,1.41],heroCameraTarget:[0,.25,0]});
const prep=tjusigModel.prepGuide!;
prep.tools.push({id:'mallet',name:'橡胶锤',iconKind:'hammer',required:false,workaround:'先用手压入；需要轻敲时可在锤面与木销之间垫废木块。'});
prep.floorSpace='约 2 × 1.6 m 的平整地面';prep.unpackCameraPos=[0,2.40,.93];
for(const step of tjusigModel.steps.filter(s=>s.index>=4))step.cameraPos=[1.22,.88,1.43];
