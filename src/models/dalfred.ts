import * as THREE from 'three';
import { createRoundedRectShape } from '../three/materials';
import type { FurnitureModelDefinition, PartSpec, Vec3 } from '../types/furniture';
import { annulus, dark, extrude, socketScrew, steel, stoolAssembly, zero, type Surface } from './kyrre';

const pi = Math.PI, height = .604;
const kit = stoolAssembly('dalfred', height);
const point = (r:number,y:number,a:number): Vec3 => [Math.sin(a)*r,y,Math.cos(a)*r];
const radius = (y:number) => .328 - .179*y/.59;
const corner = (i:number) => pi/4 + i*pi/2;
const wood: Surface[1] = [0x332e2b], iron: Surface[1] = [0x434342,true];
const hub = kit.piece('bearing','A','下座螺母盘','frame','跨距 32 cm','发黑钢','frame',
  [0,.592,0],zero,[0,.12,0],[-.56,.025,-.26],zero,()=>{
    const surfaces: Surface[] = [[annulus(.077,.015,.015),iron],[annulus(.027,.015,.033).translate(0,-.007,0),steel]];
    for(let i=0;i<4;i++) {
      const tab=extrude(createRoundedRectShape(.041,.095,.012),.009,.001).rotateX(-pi/2)
        .translate(0,-.002,.109).rotateY(corner(i));
      surfaces.push([tab,iron]);
    }
    return surfaces;
  });
const legs: PartSpec[]=[], collars: PartSpec[]=[], bolts: PartSpec[][]=[[],[]], nuts: PartSpec[][]=[[],[]], rails: PartSpec[][]=[[],[]];
for(let i=0;i<4;i++){
  const a=corner(i), mid=.294;
  legs.push(kit.piece('leg-'+i,'B','外张长腿','leg','约 61 cm','黑漆实木','leg',point(radius(mid),mid,a),[0,a,0],
    point(.16,-.04,a),[-.075,.024,-.51+i*.15],[0,.29,pi/2],()=>{
      // Rounded rectangular leg tapers towards the foot. Shift each cross section
      // radially to keep its cut ends parallel to the floor and bearing plate.
      const shape=createRoundedRectShape(.045,.039,.005);
      const g=extrude(shape,.584,.0015).rotateX(-pi/2);
      const p=g.attributes.position;
      for(let k=0;k<p.count;k++){
        const y=p.getY(k), t=(y+mid)/.588;
        p.setXYZ(k,p.getX(k)*(.73+.27*t),y,p.getZ(k)*(.84+.16*t)+radius(mid+y)-radius(mid));
      }
      g.computeVertexNormals(); return [[g,wood]];
    }));
  const pin=kit.piece('plate-bolt-'+i,'C','螺母盘固定螺栓','hardware','M6 × 26 mm','发黑钢','screw',
    point(.148,.598,a),[pi,0,0],point(.12,.08,a),[-.22+i*.042,.008,.47],[pi/2,0,0],id=>socketScrew(id,.026));
  pin.screwAxis='y'; collars.push(pin);
}
for(const [level,y] of [.264,.510].entries()) {
  const span=Math.SQRT2*radius(y);
  for(let i=0;i<4;i++) {
    const a=corner(i)+pi/4, center=point(radius(y)/Math.SQRT2,y,a);
    const width=span-.043;
    rails[level].push(kit.piece('rail-'+level+'-'+i,level?'E':'D',level?'上层拉档':'下层拉档','rail',
      Math.round(width*1000)+' mm','黑漆实木','rail-hole',center,[0,a,0],point(.12,.03*level,a),
      [.53,.017,-.45+(4*level+i)*.053],zero,()=>[[extrude(createRoundedRectShape(width,.035,.004),.021,.0015),wood]]));
    for(const side of [-1,1]){
      const location=(along:number,dy:number): Vec3=>[center[0]+side*Math.cos(a)*along,y+dy,center[2]-side*Math.sin(a)*along];
      const offset=point(.11,level*.03,a);
      // Stagger adjacent cross-dowels in height where the two rails meet a leg.
      const dy=side*.006, slot=i*2+(side+1)/2;
      const nut=kit.piece('barrel-'+level+'-'+slot,'F','圆柱螺母','hardware','Ø 9 × 18 mm','镀锌钢','cam-lock',
        location(width/2-.014,dy),[pi/2,a,0],offset,[-.63+slot*.035,.006,.39+level*.031],zero,()=>{
          const g=annulus(.0045,.002,.017);
          return [[g,steel],[new THREE.BoxGeometry(.006,.0006,.0011).translate(0,.0087,0),dark]];
        });
      nuts[level].push(nut);
      const dir = new THREE.Vector3(-side*Math.cos(a),0,side*Math.sin(a));
      const q=new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0,1,0),dir);
      const e=new THREE.Euler().setFromQuaternion(q);
      const bolt=kit.piece('joint-bolt-'+level+'-'+slot,'G','拉档内六角螺栓','hardware','M6 × 55 mm','发黑钢','screw',
        location(span/2+(level?.0155:.0135),dy),[e.x,e.y,e.z],point(.18,level*.04,a),[-.63+slot*.041,.007,.48+level*.072],[pi/2,0,0],id=>socketScrew(id,.055));
      bolt.screwAxis=Math.abs(dir.x)>.5?'x':'z'; bolts[level].push(bolt);
    }
  }
}
const ring=kit.piece('foot-ring','H','圆形脚踏环','frame','Ø 55 cm 钢管圈','粉末涂层钢','ring',
  [0,.268,0],zero,[0,-.11,0],[.43,.012,.35],zero,()=>{
    const surfaces: Surface[]=[[new THREE.TorusGeometry(.268,.009,16,96).rotateX(pi/2),iron]];
    for(let i=0;i<4;i++){
      const a=corner(i);
      surfaces.push([new THREE.BoxGeometry(.028,.009,.048).translate(0,-.003,.248).rotateY(a),iron]);
    }
    return surfaces;
  });
const spindle=kit.piece('spindle','I','梯形螺纹升降丝杆','hardware','Ø 29 × 175 mm','钢','cam-bolt',
  [0,.632,0],zero,[0,.22,0],[-.11,.058,.30],[pi/2,0,0],()=>{
    // Four radii per pitch give the helical flank its flat trapezoidal crest.
    const profile=[[.012,-.0027],[.0146,-.0011],[.0146,.0011],[.012,.0027]];
    const points:number[]=[], indices:number[]=[], turns=24, segments=turns*22;
    for(let j=0;j<=segments;j++){
      const angle=2*pi*j/22;
      for(const [r,h] of profile) points.push(r*Math.cos(angle),-.081+j/22*.0068+h,r*Math.sin(angle));
      if(j) for(let flank=0;flank<3;flank++){
        const k=(j-1)*4+flank; indices.push(k,k+1,k+4,k+1,k+5,k+4);
      }
    }
    const thread=new THREE.BufferGeometry();
    thread.setAttribute('position',new THREE.Float32BufferAttribute(points,3)); thread.setIndex(indices); thread.computeVertexNormals();
    return [[new THREE.CylinderGeometry(.0121,.0121,.176,40),steel],[thread,steel],[annulus(.056,.011,.007).translate(0,.084,0),iron]];
  });
spindle.screwAxis='y';
const seat=kit.piece('seat','J','圆形旋转凳面','panel','Ø 30 cm，厚 22 mm','黑漆实木','panel',
  [0,.729,0],zero,[0,.34,0],[-.48,.012,.14],zero,()=>{
    const profile=[[0,-.011],[.142,-.011],[.148,-.009],[.150,-.005],[.150,.006],[.1485,.009],[.145,.011],[0,.011]];
    return [[new THREE.LatheGeometry(profile.map(([r,y])=>new THREE.Vector2(r,y)),96),wood]];
  });

const base=kit.step('倒置螺母盘','在纸箱上倒放螺母盘，四个支耳分别朝向四条长腿。','用软布包好螺母盘。','带长轴套的一面朝上。',[hub],true,
  {caution:{icon:'protect',text:'用折叠纸箱支承盘面，避免金属件划伤地板。'}});
kit.task(base,'放稳螺母盘',[hub],'snap');
const frame=kit.step('组起四条外张腿','将长腿较粗的一端抵在支耳下，各拧入一颗固定螺栓。','扶住长腿，逐一退出盘面螺栓。',
  '先带入螺纹，留出调整两层拉档的位置。',[...legs,...collars],true,
  {usesAllenKey:true,hardwareBadge:{iconKind:'screw',count:4},loupe:{kind:'cam-bolt',anchorPos:collars[0].assembledPos,caption:'螺栓通过钢制支耳固定在腿顶'}});
for(const [i,ps] of [[legs[0],legs[2]],[legs[1],legs[3]]].entries()) kit.task(frame,'对放第'+(i+1)+'组长腿',ps,'snap');
kit.task(frame,'旋入盘面螺栓',collars,'screw');
for(const level of [1,0]){
  const label=level?'上层':'下层';
  const s=kit.step('围合'+label+'拉档','把横档放在相邻凳腿之间，圆柱螺母的横孔对准档端。由腿外侧穿入螺栓。','依次退出横向螺栓，取出圆柱螺母和拉档。',
    '两端先各拧入几圈，再对角收紧。',[...rails[level],...nuts[level],...bolts[level]],true,
    {usesAllenKey:true,hardwareBadge:{iconKind:'screw',count:8,label:'配八枚圆柱螺母'},loupe:{kind:'cam-bolt',anchorPos:nuts[level][0].assembledPos,caption:'横孔朝向螺栓杆'},
      callouts:[
        {id:level?'E':'D',text:level?'E':'D',sub:label+'拉档',pos:rails[level][0].assembledPos,partIds:rails[level].map(p=>p.id)},
        {id:'F',text:'F',sub:'圆柱螺母',pos:nuts[level][2].assembledPos,partIds:nuts[level].map(p=>p.id)},
        {id:'G',text:'G',sub:'拉档内六角螺栓',pos:bolts[level][5].assembledPos,partIds:bolts[level].map(p=>p.id)},
      ]});
  kit.task(s,'排好四根'+label+'拉档',rails[level],'snap');kit.task(s,'对准'+label+'圆柱螺母',nuts[level],'snap');
  for(let i=0;i<2;i++) kit.task(s,'锁紧'+label+(i?'另一对':'第一对')+'拉档',bolts[level].filter((_,j)=>Math.floor(j/2)%2===i),'screw');
}
const ringStep=kit.step('翻正并安放脚踏环','握住两侧凳腿翻正，让钢环从腿顶落至下层拉档的四处支承点。','双手提走脚踏环，然后将凳架倒放。','四个接耳分别贴合支承位。',[ring],false,
  {caution:{icon:'align',text:'翻正前先检查盘面和两层拉档的螺栓均已收紧。'}});
kit.task(ringStep,'翻正凳架，落放脚踏环',[ring],'snap');
const screwStep=kit.step('旋入中央升降丝杆','将丝杆竖直放在螺母盘正中，缓慢旋入至上端托盘达到所需高度。','托住丝杆上端，将其旋出螺母盘。','确认螺纹顺畅咬合后再继续转动。',[spindle],false,
  {hardwareBadge:{iconKind:'cam-bolt',count:1},loupe:{kind:'cam-bolt',anchorPos:hub.assembledPos,caption:'梯形丝牙与盘内螺纹咬合'}});
kit.task(screwStep,'转动升降丝杆',[spindle],'screw');
const last=kit.step('装好圆形座面','将凳面中心的连接座对准丝杆托盘，装到位后空载转动座面。','托住座面并与丝杆托盘分离。','四脚应平稳着地，座面转动时不偏摆。',[seat],false,
  {caution:{icon:'align',text:'调节高度前先离座，确认丝杆有足够的啮合长度。'}});
kit.task(last,'就位黑漆实木座面',[seat],'snap');
export const dalfredModel: FurnitureModelDefinition = kit.finish({id:'dalfred',series:'DALFRED',cnName:'达夫利 高脚凳',articleNumber:'401.615.95',
  category:'stool',categoryLabel:'高脚凳',dimensions:'50 × 50 × 74 cm',subtitle:'黑漆实木 · 旋转升降',materialSummary:'黑漆实木、涂层钢和升降丝杆',
  difficulty:'适中',estimatedMinutes:25,tagline:'圆形脚踏环围住外张长腿，座面沿中央丝杆旋转升降。',swatchHex:'#302C29',floorRingRadius:.40,
  defaultCameraPos:[.90,.79,1.11],defaultCameraTarget:[0,.37,0],heroCameraPos:[.83,.78,1.02],heroCameraTarget:[0,.38,0]});
