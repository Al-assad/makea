import * as T from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { finalizeBuiltPart } from '../three/materials';
import type { FurnitureModelDefinition, PartSpec, BuildTask, StepSpec, Vec3 } from '../types/furniture';

const zero: Vec3 = [0,0,0], pi = Math.PI;
const parts: PartSpec[] = [], steps: StepSpec[] = [], buildTasks: BuildTask[] = [];
type Draw = (g:T.BufferGeometry, m:T.MeshStandardMaterial, pos?:Vec3, rot?:Vec3)=>void;
const builders = new Map<string,(draw:Draw)=>void>();
const mat = (color:number,roughness=.72,metalness=.02)=>new T.MeshStandardMaterial({color,roughness,metalness});
const silver=mat(0xaeb4b4,.36,.62), foot=mat(0x393a36,.91);
const slab = (w:number,h:number,d:number,r=.003)=>new RoundedBoxGeometry(w,h,d,3,r);

const inventory = new Map<string,PartSpec[]>();
let xCursor=0,zCursor=0,rowDepth=0;
// Pack by each component's unpack footprint, leaving a hand-width between neighboring groups.
function piece(code:string,id:string,name:string,enName:string,category:PartSpec['category'],material:string,
  iconKind:string,dimensions:string,pos:Vec3,rot:Vec3,explode:Vec3,footprint:Vec3,unpackRot:Vec3,make:(draw:Draw)=>void) {
  const [w,h,d]=footprint;
  if(xCursor+w>packWidth && xCursor>0){xCursor=0;zCursor+=rowDepth+.08;rowDepth=0;}
  const unpackPos:Vec3=[xCursor+w/2-packWidth/2,h,zCursor+d/2];
  xCursor+=w+.07;rowDepth=Math.max(rowDepth,d);
  const spec:PartSpec={id,partCode:code,name,enName,category,material,dimensions,iconKind,specDetail:dimensions,
    assembledPos:pos,assembledRot:rot,explodeOffset:explode,unpackPos,unpackRot,approachOffset:[0,.10,0],
    stepIndex:-1,tip:'',disassembleTip:'',trayGroup:category==='hardware'?code:undefined};
  parts.push(spec);builders.set(id,make);inventory.set(code,[...inventory.get(code)??[],spec]);return spec;
}
function buildParts(){
  return new Map(parts.map(p=>{
    const group=new T.Group(),meshes:T.Mesh[]=[],edges:T.LineSegments[]=[];
    builders.get(p.id)!((g,m,pos=zero,rot=zero)=>{
      const mesh=new T.Mesh(g,m.clone());mesh.position.set(...pos);mesh.rotation.set(...rot);
      mesh.castShadow=mesh.receiveShadow=true;
      const line=new T.LineSegments(new T.EdgesGeometry(g,38),new T.LineBasicMaterial({color:0x514d46,transparent:true,opacity:.24}));
      line.position.copy(mesh.position);line.rotation.copy(mesh.rotation);group.add(mesh,line);meshes.push(mesh);edges.push(line);
    });
    return [p.id,finalizeBuiltPart(p.id,{group,meshes,edges},p.category!=='hardware')];
  }));
}

function bolt(code:string,id:string,pos:Vec3,rot:Vec3,explode:Vec3,length=.030) {
  const p=piece(code,id,'内六角连接螺栓','Socket bolt','hardware','镀锌钢','bolt','M6 × '+Math.round(length*1000)+' mm',
    pos,rot,explode,[.017,.008,length+.014],[pi/2,0,0],draw=>{
      const head=new T.Shape();head.absarc(0,0,.0065,0,pi*2,false);
      const socket=new T.Path();
      for(let i=0;i<=6;i++){const a=-i*pi/3;if(i)socket.lineTo(.0028*Math.cos(a),.0028*Math.sin(a));else socket.moveTo(.0028,0);}
      head.holes.push(socket);
      draw(new T.ExtrudeGeometry(head,{depth:.004,bevelEnabled:false}).rotateX(-pi/2),silver,[0,-.004,0]);
      draw(new T.CylinderGeometry(.003,.003,length,14),silver,[0,length/2,0]);
      draw(new T.CylinderGeometry(.0075,.0075,.0012,24),silver,[0,.0006,0]);
      for(let j=.006;j<length;j+=.003)draw(new T.TorusGeometry(.003,.00045,5,12).rotateX(pi/2),silver,[0,j,0]);
    });
  p.screwAxis='y';p.approachOffset=new T.Vector3(0,-.07,0).applyEuler(new T.Euler(...rot)).toArray();return p;
}
function guide(title:string,description:string,reverse:string,ps:PartSpec[],interaction:BuildTask['interaction'],
  anchor:Vec3,caution:string,invert=false) {
  const index=steps.length, ids=ps.map(p=>p.id), first=ps[0];
  const needs=[...new Set(ps.map(p=>p.partCode!))].map(code=>{
    const matches=ps.filter(p=>p.partCode===code);
    return {code,name:matches[0].name,iconKind:matches[0].iconKind!,qty:String(matches.length),highlightPartIds:matches.map(p=>p.id)};
  });
  const screw=interaction==='screw';
  steps.push({index,title,description,tip:caution,disassembleTitle:reverse.replace(/。$/,''),disassembleDescription:reverse,disassembleTip:reverse,
    partIds:ids,needItems:needs,stagePose:invert?{pos:[0,hubTop,0],rot:[pi,0,0]}:{pos:zero,rot:zero},
    hardwareBadge:{iconKind:first.iconKind!,count:ps.length,label:needs.map(n=>n.name+' × '+n.qty).join('、')},
    hardwareSummary:needs.map(n=>n.name+' × '+n.qty).join('、'),usesAllenKey:screw,
    callouts:[{id:first.id,text:first.partCode!,sub:first.name,pos:anchor,partIds:ids}],
    loupe:{kind:screw?'cam-bolt':'shelf-pin',anchorPos:anchor,caption:caution},
    caution:{icon:invert?'protect':'align',text:caution},cameraPos:overview,cameraTarget:target});
  ps.forEach(p=>{p.stepIndex=index;p.tip=caution;p.disassembleTip=reverse;});
  buildTasks.push({id:'task-'+index,label:title,sublabel:description,partIds:ids,primaryPartId:first.id,
    needsAlignment:interaction==='snap',interaction,guideStepIndex:index});
}
function prep() {
  const checklist=[...inventory].sort(([a],[b])=>a.localeCompare(b)).map(([code,group])=>({
    code,id:code,name:group[0].name,spec:group[0].dimensions,qty:group.length,iconKind:group[0].iconKind!,
    partIds:group.map(p=>p.id),isHardware:group[0].category==='hardware'}));
  const middle=(zCursor+rowDepth)/2;
  return {tools:[{id:'hex',name:'内六角扳手',iconKind:'allen-key',required:true,workaround:'可换用匹配的手动内六角批头。'}],
    checklist,people:peopleNeeded,floorSpace:Math.ceil((packWidth+.35)*10)/10+' × '+Math.ceil((middle*2+.35)*10)/10+' m，铺好纸板。',
    unpackCameraPos:[.40,Math.max(packWidth,middle*2)*1.45,middle+1.65] as Vec3,unpackCameraTarget:[0,.05,middle] as Vec3,
    unpackCallouts:checklist.map(row=>({id:row.code,text:row.code,sub:row.name,pos:inventory.get(row.code)![0].unpackPos!,partIds:row.partIds}))};
}


function pathTube(points:Vec3[],r:number,closed=false){
  return new T.TubeGeometry(new T.CatmullRomCurve3(points.map(p=>new T.Vector3(...p)),closed),closed?112:56,r,12,closed);
}
function fabric(color:number) {
  const pixels=new Uint8Array(32*32*4);
  for(let y=0;y<32;y++)for(let x=0;x<32;x++){
    const v=235+Math.round(9*Math.cos(x*pi/2)+8*Math.cos(y*pi/2+Math.floor(x/2)*pi));
    pixels.set([v,v,v,255],4*(y*32+x));
  }
  const map=new T.DataTexture(pixels,32,32);map.wrapS=map.wrapT=T.RepeatWrapping;map.repeat.set(18,18);
  map.magFilter=T.LinearFilter;map.minFilter=T.LinearMipmapLinearFilter;map.generateMipmaps=true;map.needsUpdate=true;
  const material=mat(color,.96);material.map=map;return material;
}
const packWidth=1.85,peopleNeeded='1 人',hubTop=.217;
const overview:Vec3=[1.21,1.04,1.54],target:Vec3=[0,.57,0];
const radius=.323,seatW=.505,baseMaterial='增强复合材料';
const finish=mat(0x4b4b46,.48,.25),trim=mat(0x434440,.69),textile=fabric(0x9d9382);
const armName='弧形圈式扶手',armMaterial='增强复合材料';
function drawArm(draw:Draw,s:number) {
  draw(pathTube([[-s*.054,-.022,-.098],[s*.004,.005,-.076],[s*.021,.105,-.058],[s*.025,.185,-.062],[s*.021,.201,.045],[s*.013,.185,.114],[s*.003,.092,.091],[-s*.024,-.018,.057]],.014),finish);
  draw(slab(.052,.023,.204,.011),trim,[s*.020,.201,.026]);
}

const polar=(r:number,y:number,a:number):Vec3=>[Math.sin(a)*r,y,Math.cos(a)*r];
const angles=Array.from({length:5},(_,i)=>.157+i*2*pi/5);
const base=piece('A','base','五星脚座','Five-star base','frame',baseMaterial,'rail-pair','五星放射脚座',
  [0,.152,0],zero,[0,-.10,.07],[radius*2+.08,.079,radius*2+.08],zero,draw=>{
    const ring=new T.Shape();ring.absarc(0,0,.047,0,2*pi,false);
    const bore=new T.Path();bore.absarc(0,0,.023,0,2*pi,true);ring.holes.push(bore);
    draw(new T.ExtrudeGeometry(ring,{depth:.083,bevelEnabled:false}).rotateX(-pi/2),finish,[0,-.018,0]);
    for(const a of angles){
      // Seven elliptical sections sweep each tapered spoke from the raised hub to the wheel socket.
      const vertices:number[]=[],indices:number[]=[];
      [[.025,.175,.033,.028],[.053,.173,.032,.024],[.112,.153,.027,.018],[.195,.124,.020,.013],
        [radius-.039,.106,.018,.011],[radius,.100,.015,.013],[radius+.010,.100,.008,.009]].forEach(([r,y,w,h],j)=>{
        for(let k=0;k<=18;k++){
          const t=2*pi*k/18;vertices.push(w*Math.cos(t),y-.152+h*Math.sin(t),r);
          if(j&&k){const n=j*19+k;indices.push(n-20,n-19,n,n-20,n,n-1);}
        }
      });
      const g=new T.BufferGeometry();g.setAttribute('position',new T.Float32BufferAttribute(vertices,3));g.setIndex(indices);g.computeVertexNormals();
      draw(g,finish,zero,[0,a,0]);draw(new T.CylinderGeometry(.015,.015,.030,24,1,true),finish,polar(radius,-.054,a));
    }
  });
const wheels=angles.map((a,i)=>piece('B','wheel-'+i,'双轮脚轮','Twin-wheel caster','hardware','尼龙与钢','wheel','Ø60 mm',
  polar(radius,.078,a),[0,a,0],polar(.115,-.14,a),[.064,.078,.074],zero,draw=>{
    draw(new T.CylinderGeometry(.0054,.0054,.030,16),silver,[0,.012,0]);
    draw(new T.TorusGeometry(.0055,.0008,6,20).rotateX(pi/2),silver,[0,.022,0]);
    draw(slab(.028,.043,.040,.008),trim,[0,-.020,.008]);
    for(const x of [-.016,.016]){
      draw(new T.CylinderGeometry(.030,.030,.014,36).rotateZ(pi/2),foot,[x,-.048,.017]);
      draw(new T.CylinderGeometry(.017,.017,.015,28).rotateZ(pi/2),trim,[x,-.048,.017]);
      draw(new T.CylinderGeometry(.006,.006,.016,24).rotateZ(pi/2),finish,[x,-.048,.017]);
    }
  }));
const lift=piece('C','lift','气压升降柱','Gas lift','leg','钢、保护套','leg','Ø49 × 262 mm',
  [0,.295,0],zero,[0,.14,.09],[.057,.028,.31],[pi/2,0,0],draw=>{
    draw(new T.CylinderGeometry(.023,.021,.150,32),trim,[0,-.054,0]);
    draw(new T.CylinderGeometry(.025,.027,.107,32),finish,[0,-.007,0]);
    draw(new T.CylinderGeometry(.017,.018,.096,32),silver,[0,.081,0]);
    draw(new T.CylinderGeometry(.011,.014,.030,24),silver,[0,.130,0]);
  });
const plate=piece('D','tilt','倾仰底盘','Tilt mechanism','frame','涂层钢','panel','300 × 250 mm',
  [0,.449,0],zero,[0,.13,-.12],[.43,.065,.31],zero,draw=>{
    draw(slab(.189,.056,.219,.014),trim);draw(new T.CylinderGeometry(.029,.024,.044,28),trim,[0,-.039,0]);
    for(const x of [-.119,.119]){
      draw(slab(.043,.014,.249,.006),trim,[x,.020,0]);
      draw(slab(.071,.028,.158,.008),trim,[x*.76,.005,0]);
    }
    draw(pathTube([[.06,-.007,.019],[.130,-.017,.030],[.185,-.023,.067],[.205,-.011,.082]],.005),silver);
    draw(slab(.035,.013,.063,.006),trim,[.207,-.010,.094],[0,.36,0]);
  });
const seat=piece('E','seat','软包座垫','Upholstered seat','panel','织物与泡棉','panel','模压软垫座板',
  [0,.522,.012],zero,[0,.22,.14],[seatW,.055,.51],zero,draw=>{
    draw(slab(seatW-.018,.030,.465,.014),trim,[0,-.039,0]);
    const g=slab(seatW,.093,.493,.044),v=g.attributes.position;
    for(let i=0;i<v.count;i++){
      const x=v.getX(i),z=v.getZ(i);v.setY(i,v.getY(i)+.010*(x/(seatW/2))**2-.007*(z/.247)**3);
    }
    g.computeVertexNormals();draw(g,textile);
  });
const bolts:PartSpec[]=[];
for(const x of [-.119,.119])for(const z of [-.098,.098])bolts.push(bolt('F','seat-bolt-'+bolts.length,
  [x,.462,z],zero,[x,-.14,z],.030));
const armMounts:PartSpec[]=[],armBolts:PartSpec[]=[];
for(const [i,s] of [-1,1].entries()){
  const anchor=s*(seatW/2+.012);
  armMounts.push(piece('G','arm-'+i,armName,'Armrest','frame',armMaterial,'rail-pair','配对左右扶手',
    [anchor,.508,0],zero,[s*.21,.05,.06],[.31,.084,.32],[0,0,-pi/2],draw=>{
      draw(slab(.085,.016,.194,.006),finish,[-s*.038,-.026,-.018]);
      drawArm(draw,s);
    }));
  // The upright tilts to the right in the unpack pose; center its projection in the tray.
  armMounts[i].unpackPos![0]-=.095;
  for(const z of [-.084,.06])armBolts.push(bolt('H','arm-bolt-'+armBolts.length,[anchor-s*.047,.473,z],zero,[s*.12,-.14,z],.028));
}

function backPoint(u:number,t:number):Vec3{
  const w=.178+.064*Math.sin(pi*t)**.72;
  return [u*w,.031+.568*t-.035*Math.abs(u)**5*t**4,
    -.072*t+.045*Math.exp(-((t-.31)**2)/.040)+.041*u*u];
}
function yarnPanel(){
  const verts:number[]=[],index:number[]=[];
  const strand=(horizontal:boolean,pos:number,half:number)=>{
    const start=verts.length/3;
    for(let j=0;j<=20;j++){
      const q=j/20;
      for(const k of [-1,1])verts.push(...(horizontal?backPoint(q*2-1,pos+k*half):backPoint(pos+k*half,q)));
      if(j){const n=start+j*2;index.push(n-2,n-1,n,n,n-1,n+1);}
    }
  };
  for(let i=1;i<84;i++)strand(true,i/84,.0018);
  for(let i=1;i<90;i++)strand(false,2*i/90-1,.0034);
  const g=new T.BufferGeometry();g.setAttribute('position',new T.Float32BufferAttribute(verts,3));g.setIndex(index);g.computeVertexNormals();return g;
}
const net=mat(0x514e47,.94);net.side=T.DoubleSide;
const back=piece('I','mesh-back','透气中背网框','Mesh backrest','frame','网布与增强框架','armchair','张紧式中背网框',
  [0,.530,-.203],zero,[0,.09,-.23],[.51,.155,.72],[pi/2,0,0],draw=>{
    draw(yarnPanel(),net);const points:Vec3[]=[];
    for(let j=0;j<24;j++)points.push(backPoint(-1,j/24));
    for(let j=0;j<24;j++)points.push(backPoint(-1+2*j/24,1));
    for(let j=0;j<24;j++)points.push(backPoint(1,1-j/24));
    for(let j=0;j<24;j++)points.push(backPoint(1-2*j/24,0));
    draw(pathTube(points,.011,true),trim);
    for(const s of [-1,1])draw(pathTube([[s*.077,-.047,.124],[s*.077,-.038,.023],[s*.093,.016,-.019],[s*.160,.087,.012]],.012),trim);
  });
const lumbar=piece('K','lumbar','弹性腰靠','Flexible lumbar bow','panel','弹性聚合物','panel','380 mm 弧形腰靠',
  [0,.724,-.186],zero,[0,.045,-.16],[.40,.041,.085],[pi/2,0,0],draw=>{
    const shape=slab(.380,.070,.022,.010),p=shape.attributes.position;
    for(let j=0;j<p.count;j++){const u=p.getX(j)/.19;p.setZ(j,p.getZ(j)+.018*u*u);p.setY(j,p.getY(j)-.015*u*u);}
    shape.computeVertexNormals();draw(shape,trim);
    for(const s of [-1,1])draw(pathTube([[s*.155,0,.010],[s*.216,-.009,.021],[s*.233,-.013,.034]],.007),trim);
  });

const backBolts=[-.077,.077].map((x,i)=>bolt('J','back-bolt-'+i,[x,.472,-.111],zero,[x,-.13,-.12],.032));
guide('倒放五星脚座','使中央轮毂垫在软布上，五个安装孔朝上。','托住轮毂，将底座移到软布上。',[base],'snap',base.assembledPos,'五个脚端都要留出按压空间。',true);
guide('压入五颗脚轮','将每颗脚轮的钢杆对准轮孔压到底，轻拉轮座确认卡簧定位。','握住轮座，沿钢杆轴向拔出脚轮。',wheels,'click-latch',wheels[0].assembledPos,'请按住轮座，不要挤压两片轮面。',true);
guide('翻正底座并装入气压杆','将五轮同时落地，把气压柱粗端插进轮毂中央的锥孔。','扶住轮毂，沿锥面方向分离气压杆。',[lift],'snap',lift.assembledPos,'保持阀针朝上，勿拆开气压柱。');
guide('套入倾仰底盘','把底盘下侧的锥套落在气压杆顶端，让操作手柄位于座位右边。','扶住底盘两边，沿升降杆轴线分离。',[plate],'snap',plate.assembledPos,'托住底盘，避免压到控制杆。');
guide('放置座垫','前缘朝外，让座板的四个嵌件与底盘支耳重合。','确认螺栓已卸下后托起座垫。',[seat],'snap',seat.assembledPos,'先对齐全部孔位。');
guide('从下方紧固座垫','把四枚螺栓穿过底盘支耳，对角轮流拧紧。','一手托住座垫，依次旋出四枚座底螺栓。',bolts,'screw',bolts[0].assembledPos,'螺栓先手动带入几圈，避免斜扣。');
guide('对接两侧扶手','将两侧安装片贴到座板底面，扶手垫朝上。','托住扶手面，向两侧平移取下。',armMounts,'snap',armMounts[0].assembledPos,'左右扶手应位于同一高度。');
guide('锁紧扶手支座','每侧前后各装一颗短螺栓，交替收紧。','托稳扶手，逐侧退出各两枚螺栓。',armBolts,'screw',armBolts[0].assembledPos,'两块底片要完全贴合座板。');
guide('接入靠背','托起靠背，从座后把两根安装片插入底座固定位置。','双手托稳靠背，向后退出安装片。',[back],'snap',back.assembledPos,'坐垫后侧须为靠背支架留出空隙。');
back.approachOffset=[0,.025,-.14];
guide('锁紧靠背支架','从后部下方向安装片拧入两枚螺栓，交替收紧。','扶稳靠背后退出两枚螺栓。',backBolts,'screw',backBolts[0].assembledPos,'螺栓未紧固前请勿倚靠。');
guide('卡入弹性腰靠','将横弓置于网面背侧，先挂住一端，再压入另一端。','托住横弓，从网框一侧释放挂钩。',[lumbar],'click-latch',lumbar.assembledPos,'两个挂钩都要包住边框。');
export const flintanModel:FurnitureModelDefinition={
  meta:{id:'ikea-50492203',series:'FLINTAN',cnName:'福通 办公椅',articleNumber:'504.922.03',category:'chair',categoryLabel:'办公椅',
    dimensions:'71 × 71 × 114 cm',subtitle:'透气网背与弹性腰靠',materialSummary:'增强复合材料五星脚、增强复合材料、织物与钢',
    difficulty:'轻松',estimatedMinutes:25,partCount:8,hardwareCount:15,tagline:'纱带间的透孔穿过中背网框，弹性横弓承托腰部。',
    swatchHex:'#9D9382',floorRingRadius:.46,defaultCameraPos:overview,defaultCameraTarget:target,heroCameraPos:[1.10,.94,1.43],heroCameraTarget:target},
  parts,steps,buildTasks,prepGuide:prep(),buildParts,
};
