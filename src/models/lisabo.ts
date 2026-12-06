import * as THREE from 'three';
import { createRoundedRectShape } from '../three/materials';
import { buildPanelPart, createPanelGeometry, rectangularOutline } from './panelGeometry';
import { cylinder, stoolAssembly, zero } from './kyrre';
import type { FurnitureModelDefinition, PartSpec, Vec3 } from '../types/furniture';

const assembly = stoolAssembly('lisabo', .45);
const tilt = .12;
const ash = 0xe8cc9f;
const birch = 0xe3c18e;

// Use object-space grain so it runs down the turned legs and across the veneer.
// The texture is made without a DOM canvas, including in the SSR thumbnail path.
function timber(id: string, geometry: THREE.BufferGeometry, color: number, turned = false) {
  const size = 128;
  const pixels = new Uint8Array(size * size * 4);
  for (let y=0; y<size; y++) for (let x=0; x<size; x++) {
    const u=x/size, v=y/size, t=2*Math.PI;
    const line=Math.cos(t*(17*v+.43*Math.sin(t*u)+.19*Math.sin(t*(u+2*v))));
    const pore=Math.pow(Math.max(0,line),11);
    const tone=251-25*pore-4*Math.sin(t*(5*v+u));
    pixels.set([tone,tone-1,tone-2,255],4*(x+size*y));
  }
  const map=new THREE.DataTexture(pixels,size,size);
  map.wrapS=map.wrapT=THREE.RepeatWrapping;
  map.magFilter=THREE.LinearFilter; map.minFilter=THREE.LinearMipmapLinearFilter;
  map.generateMipmaps=true; map.colorSpace=THREE.SRGBColorSpace; map.needsUpdate=true;
  const pos=geometry.getAttribute('position'), uv=geometry.getAttribute('uv');
  for(let i=0;i<pos.count;i++) {
    const x=pos.getX(i), y=pos.getY(i), z=pos.getZ(i);
    uv.setXY(i,turned ? y*2.2 : x*1.9,turned ? (x+.58*z)*8 : (z+.35*y)*3.6);
  }
  return buildPanelPart(id,geometry,new THREE.MeshStandardMaterial({color,map,roughness:.52}),
    new THREE.LineBasicMaterial({color:0x886e50,transparent:true,opacity:.23}));
}

const top=assembly.piece('top','A','白蜡木贴面桌面','panel','450 × 450 × 22 mm','白蜡木贴面','panel-wide',
  [0,.439,0],zero,[0,.13,0],[-.32,.011,-.08],zero,id=>{
    const shape=createRoundedRectShape(.449,.449,.039);
    const g=new THREE.ExtrudeGeometry(shape,{depth:.021,bevelEnabled:true,bevelThickness:.0005,
      bevelSize:.0005,bevelSegments:2,curveSegments:16,steps:4}).rotateX(-Math.PI/2).translate(0,-.0105,0);
    const p=g.getAttribute('position');
    for(let k=0;k<p.count;k++){
      const scale=1-.066*THREE.MathUtils.clamp((.005-p.getY(k))/.016,0,1);
      p.setXYZ(k,p.getX(k)*scale,p.getY(k),p.getZ(k)*scale);
    }
    g.computeVertexNormals(); return timber(id,g,ash);
  });
const mounts: PartSpec[]=[], legs: PartSpec[]=[], wedges: PartSpec[]=[], feet: PartSpec[]=[];
const corners=['右前','右后','左后','左前'];
const seatY=.410, legY=.211;
function skew(g:THREE.BufferGeometry){
  const p=g.getAttribute('position');
  for(let k=0;k<p.count;k++) p.setZ(k,p.getZ(k)-tilt*p.getY(k));
  g.computeVertexNormals(); return g;
}
for(let i=0;i<4;i++){
  const a=Math.PI/4+i*Math.PI/2;
  const at=(y:number, tangent=0):Vec3=>{
    const r=.229+tilt*(seatY-y);
    return [Math.sin(a)*r+Math.cos(a)*tangent,y,Math.cos(a)*r-Math.sin(a)*tangent];
  };
  const spread=(r:number,y:number):Vec3=>[r*Math.sin(a),y,r*Math.cos(a)];
  const yaw:Vec3=[0,a,0];
  mounts.push(assembly.piece('socket-'+i,'B','斜孔木质安装座','frame','62 × 56 × 36 mm','实木','rail-hole',
    at(seatY),yaw,spread(.095,-.047),[.002+i*.087,.018,.23],zero,id=>{
      const socket=createPanelGeometry(rectangularOutline(.062,.056),.036,[
        {axis:'y',side:-1,mouth:[0,-.018,0],profile:[[0,.0146],[.024,.0144],[.024,0]]},
        {axis:'x',side:1,mouth:[.031,.001,0],profile:[[0,.0046],[.046,.0045],[.046,0]]}
      ],{bevel:.002,faceOutline:rectangularOutline(.058,.052)});
      return timber(id,skew(socket),birch);
    }));
  legs.push(assembly.piece('leg-'+i,'C','车削锥腿','leg','约 414 mm','实心桦木','leg',at(legY),yaw,
    spread(.15,-.12),[.25,.023,-.33+i*.105],[0,0,Math.PI/2],id=>{
      const profile=[[0,.003],[.010,.003],[.012,.005],[.0128,.018],[.017,.19],[.020,.34],
        [.021,.386],[.020,.391],[.014,.393],[.0138,.413],[.0115,.416],[0,.416]];
      const g=new THREE.LatheGeometry(profile.map(([r,y])=>new THREE.Vector2(r,y-legY)),48);
      return timber(id,skew(g),birch,true);
    }));
  const w=assembly.piece('wedge-'+i,'D','单楔形木栓','hardware','Ø 9 × 49 mm','压制硬木','dowel',
    at(.411,.012),yaw,spread(.10,-.085),[-.48+i*.077,.005,.30],[0,0,0],id=>{
      const profile=[[0,-.026],[.0028,-.026],[.0038,-.020],[.0041,-.012],[.0041,.014],
        [.0048,.015],[.0041,.017],[.0048,.018],[.0044,.020],[.006,.021],[.006,.024],[0,.024]];
      const g=new THREE.LatheGeometry(profile.map(([r,y])=>new THREE.Vector2(r,y)),32);
      return timber(id,g.rotateZ(-Math.PI/2),birch);
    });
  w.approachOffset=[Math.cos(a)*.057,0,-Math.sin(a)*.057]; wedges.push(w);
  feet.push(assembly.piece('pad-'+i,'E','圆形防滑脚垫','hardware','Ø 21 × 3 mm','毛毡复合层','foot',
    at(.0015),yaw,spread(.16,-.18),[-.12+i*.046,.002,.34],zero,()=>[[cylinder(.0105,.003),[0x998876]]]));
}
const s0=assembly.step('倒置桌面','将纸箱铺平，桌面光洁的一面朝下。','托起桌面，包好四个圆角。',
  '让斜切边朝上，桌面四角均有支承。',[top],true,{caution:{icon:'protect',text:'先取走纸箱上的订书钉。'}});
assembly.task(s0,'铺好桌面',[top],'snap');
const s1=assembly.step('对准四个斜向安装座','让木座的斜孔朝向各自的桌角，大面贴合桌底。','将安装座与对应桌角一起标记后收好。',
  '四个孔口都应向外倾斜。',mounts,true);
assembly.task(s1,'定位第一对角的安装座',[mounts[0],mounts[2]],'snap');
assembly.task(s1,'定位另一对角的安装座',[mounts[1],mounts[3]],'snap');
for(const pair of [[0,2],[1,3]]){
  const ls=pair.map(i=>legs[i]), ws=pair.map(i=>wedges[i]);
  const stage=assembly.step('装好'+pair.map(i=>corners[i]).join('和')+'桌腿','将粗端插入木座，待腿肩贴合后，从座侧推入楔栓。','沿侧孔退出楔栓，沿斜孔轴线拔出桌腿。',
    '先用手掌抵紧腿肩，再将木栓细端推入。',[...ls,...ws],true,
    {hardwareBadge:{iconKind:'dowel',count:2},loupe:{kind:'dowel-tap',anchorPos:ws[0].assembledPos,caption:'细端先入，栓帽留在木座外侧'}});
  for(const i of pair) assembly.task(stage,'插入'+corners[i]+'锥腿',[legs[i]],'snap');
  assembly.task(stage,'推紧两枚楔形木栓',ws,'click-latch');
}
const pad=assembly.step('贴好四个脚垫','将脚垫居中压在每条锥腿的平底上。','从脚垫边缘缓慢揭起。','手指沿边缘压一圈。',feet,true,
  {hardwareBadge:{iconKind:'foot',count:4}});
assembly.task(pad,'压牢四个脚垫',feet,'click-latch');
assembly.step('翻正边桌','双手托住桌面翻正落地，再按四角检查稳定性。','握住桌面两侧，将边桌倒放在软垫上。',
  '轻推桌角，确认腿肩没有松动。',[top,...legs],false,{caution:{icon:'align',text:'翻正前先确认四枚木栓已到位。'}},true);
export const lisaboModel: FurnitureModelDefinition=assembly.finish({id:'lisabo',series:'LISABO',cnName:'利萨伯 边桌',articleNumber:'603.530.65',
  category:'table',categoryLabel:'边桌',dimensions:'45 × 45 × 45 cm',subtitle:'白蜡木贴面与斜切桌沿',materialSummary:'白蜡木贴面、实心桦木和木质楔栓',
  difficulty:'轻松',estimatedMinutes:12,tagline:'斜切桌沿收进圆角，四条锥腿由桌底木座向外舒展。',swatchHex:'#DFC49C',
  floorRingRadius:.4,defaultCameraPos:[.78,.66,.87],defaultCameraTarget:[0,.22,0],heroCameraPos:[.76,.59,.85],heroCameraTarget:[0,.23,0]});
lisaboModel.prepGuide!.tools=[{id:'mat',name:'软垫',iconKind:'blanket',required:false,workaround:'直接摊平包装纸箱护住桌面。'}];
