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
function beam(draw:Draw,a:Vec3,b:Vec3,w:number,d:number,m:T.MeshStandardMaterial) {
  const delta=new T.Vector3(...b).sub(new T.Vector3(...a));
  const shape=slab(w,delta.length(),d,.002);
  shape.applyQuaternion(new T.Quaternion().setFromUnitVectors(new T.Vector3(0,1,0),delta.normalize()));
  draw(shape,m,[(a[0]+b[0])/2,(a[1]+b[1])/2,(a[2]+b[2])/2]);
}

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
    partIds:ids,needItems:needs,stagePose:invert?{pos:[0,tableHeight,0],rot:[pi,0,0]}:{pos:zero,rot:zero},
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

const tableHeight=.74,packWidth=2.9,peopleNeeded='2 人翻转餐桌';
const overview:Vec3=[1.85,1.55,2.31],target:Vec3=[0,.37,0];
const paint=mat(0xe9e8e3,.55,.32), white=mat(0xf2f0e8,.68), graphite=mat(0x363834,.55,.42), shell=mat(0x343631,.77);
const top=piece('A','dining-top','白色餐桌面','White dining tabletop','panel','白色饰面板','panel','1510 × 900 × 24 mm',
  [0,.728,0],zero,[0,.25,.01],[1.51,.025,.90],zero,draw=>{
    draw(slab(1.51,.024,.900,.005),white);
    for(const x of [-.695,.695])for(const z of [-.387,.387])
      draw(new T.CylinderGeometry(.008,.008,.007,24),silver,[x,-.014,z]);
  });
const endFrames:PartSpec[]=[],rails:PartSpec[]=[],cornerBolts:PartSpec[]=[],topBolts:PartSpec[]=[];
for(const s of [-1,1]){
  endFrames.push(piece('B','table-end-'+s,'白钢端架','White end frame','frame','粉末涂层钢','leg','790 × 716 mm',
    [s*.695,.358,0],zero,[s*.24,-.05,0],[.82,.018,.72],[0,pi/2,pi/2],draw=>{
      for(const t of [-1,1]){
        draw(slab(.034,.711,.034),paint,[0,.0025,t*.387]);draw(slab(.031,.005,.031),foot,[0,-.3555,t*.387]);
      }
      draw(slab(.032,.047,.741),paint,[0,.334,0]);
    }));
  rails.push(piece('C','table-rail-'+s,'长边钢横梁','Steel side rail','rail','粉末涂层钢','rail-pair','1356 × 48 × 30 mm',
    [0,.692,s*.387],zero,[0,-.12,s*.14],[1.38,.024,.037],zero,draw=>{
      draw(slab(1.356,.048,.030),paint);
      for(const t of [-1,1])draw(slab(.026,.031,.022,.001),paint,[t*.686,0,0]);
    }));
  for(const t of [-1,1]){
    cornerBolts.push(bolt('D','corner-'+s+'-'+t,[s*.712,.692,t*.387],[0,0,s*pi/2],[s*.19,-.06,t*.06],.047));
    topBolts.push(bolt('E','top-bolt-'+s+'-'+t,[s*.695,.664,t*.387],zero,[s*.07,-.20,t*.06],.060));
  }
}
// Each side frame sweeps from the front foot, across the seat and up the back.
// A separate rear drop gives the light dining chair four points of contact.
function chairTube(points:Vec3[],r:number){
  const path=new T.CurvePath<T.Vector3>();const nodes=points.map(p=>new T.Vector3(...p));let prev=nodes[0];
  for(let j=1;j<nodes.length-1;j++){
    const n=nodes[j],a=nodes[j-1].clone().sub(n),b=nodes[j+1].clone().sub(n);
    const bend=Math.min(.028,a.length()*.43,b.length()*.43);
    const inP=n.clone().add(a.setLength(bend)),outP=n.clone().add(b.setLength(bend));
    path.add(new T.LineCurve3(prev,inP));path.add(new T.QuadraticBezierCurve3(inP,n,outP));prev=outP;
  }
  path.add(new T.LineCurve3(prev,nodes[nodes.length-1]));return new T.TubeGeometry(path,72,r,16,false);
}
const frames:PartSpec[]=[],seats:PartSpec[]=[],backs:PartSpec[]=[],seatBolts:PartSpec[][]=[];
for(const [i,s] of [-1,1].entries()){
  const cx=s*.235,cz=s*.700, yaw=i===0?0:pi,rot:Vec3=[0,yaw,0];
  frames.push(piece('F','chair-frame-'+i,'黑钢四脚椅架','Tubular dining frame','frame','涂层钢','armchair','390 × 430 × 770 mm',
    [cx,.38,cz],rot,[s*.14,-.07,s*.14],[.44,.258,.83],[pi/2,0,0],draw=>{
      for(const t of [-1,1]){
        const x=t*.170;
        draw(chairTube([[t*.190,-.373,.174],[x,.037,.145],[x,.049,.122],[x,.049,-.132],
          [x,.072,-.160],[x,.380,-.211]],.0095),graphite);
        draw(chairTube([[t*.192,-.373,-.191],[x,.044,-.143]],.0095),graphite);
        for(const z of [.174,-.191])draw(new T.CylinderGeometry(.0105,.010,.014,20),foot,[t*(z>0?.19:.192),-.373,z]);
        draw(new T.CylinderGeometry(.008,.008,.002,18),graphite,[x,.380,-.211]);
      }
      for(const z of [-.104,.106])draw(chairTube([[-.170,.047,z],[.170,.047,z]],.009),graphite);
    }));
  seats.push(piece('G','seat-'+i,'黑色弧面座板','Contoured seat','panel','黑色模压座板','panel','395 × 378 mm',
    [cx,.451,cz],rot,[0,.19,s*.08],[.40,.028,.39],zero,draw=>{
      const geo=slab(.395,.022,.378,.010),v=geo.attributes.position;
      for(let j=0;j<v.count;j++){
        const x=v.getX(j),z=v.getZ(j);
        v.setY(j,v.getY(j)+.009*(x/.198)**2-.012*(z/.189)**3);
      }
      geo.computeVertexNormals();draw(geo,shell);
      for(const x of [-.132,.132])for(const z of [-.104,.106])draw(new T.CylinderGeometry(.008,.008,.010,18),graphite,[x,-.013,z]);
    }));
  seatBolts.push([-.132,.132].flatMap((x,m)=>[-.104,.106].map((z,n)=>bolt('H','seat-bolt-'+i+'-'+m+'-'+n,
    [cx+x,.418,cz-s*z],zero,[Math.sign(x)*.07,-.12,s*.075],[.022,.024][n]))));
  backs.push(piece('I','chair-back-'+i,'横向弧背板','Curved chair back','panel','黑色模压靠背','panel','400 × 145 mm',
    [cx,.720,cz+s*.201],rot,[0,.10,s*.19],[.405,.052,.153],[pi/2,0,0],draw=>{
      const geo=slab(.400,.145,.019,.009),v=geo.attributes.position;
      for(let j=0;j<v.count;j++){
        const x=v.getX(j),y=v.getY(j);
        v.setZ(j,v.getZ(j)+.034*(x/.20)**2-.16*y);
        v.setY(j,y-.011*(x/.20)**4);
      }
      geo.computeVertexNormals();draw(geo,shell);
      for(const x of [-.170,.170])draw(slab(.026,.102,.028,.008),graphite,[x,-.014,.006],[-.16,0,0]);
    }));
}
guide('将白色桌面倒放','两人托住长边，放在干净的纸板上，使四个预埋孔朝上。','翻正桌板并保护边角。',[top],'snap',top.assembledPos,'整块桌面下方都要有软垫支撑。',true);
guide('对齐两副白钢端架','两副端架对齐桌板的四个安装孔，脚端朝上。','托住横档提离桌板。',endFrames,'snap',endFrames[0].assembledPos,'两副框架都应与桌板短边平行。',true);
guide('插入两根长横梁','将梁端套入端架，让四角的连接孔重合。','沿梁轴线分开端架并退出横梁。',rails,'snap',rails[0].assembledPos,'先扶稳端架再推入第二根梁。',true);
guide('收紧白钢桌框','长边两端各装一颗水平螺栓，对角交替拧紧。','分次退出端架外侧的四颗螺栓。',cornerBolts,'screw',cornerBolts[0].assembledPos,'四角接缝要贴平。',true);
guide('固定桌面并翻正','紧固桌底四枚竖向螺栓。两人各握住一端，抬离地面翻正。','先将桌面朝下放稳，再退出四枚桌底螺栓。',topBolts,'screw',topBolts[0].assembledPos,'翻转时勿用一侧桌脚作支点。',true);
guide('摆好两副黑钢椅架','面向桌边放置椅架，靠背立管朝外。','双手握住座框，将椅架移开。',frames,'snap',frames[0].assembledPos,'检查四处脚垫均落地。');
guide('定位两块座板','将座板的下弯边朝向桌子，背面四个孔与座框对齐。','托住两侧取走座板。',seats,'snap',seats[0].assembledPos,'待四个孔都对正再装螺钉。');
for(const [i,group] of seatBolts.entries())guide('紧固第'+(i+1)+'把餐椅的座板','从座下将四枚螺栓穿过横管并带入螺纹，再对角紧固。',
  '托住座板逐个旋出螺栓。',group,'screw',group[0].assembledPos,'靠手腕拧紧，勿使座板变形。');
guide('扣合两块弧背','将靠背套筒对准两根立管，双手均匀向下压到止点。','解开连接套，从立管上方提走靠背。',backs,'click-latch',backs[0].assembledPos,'弧面朝内，检查靠背两端均已卡牢。');
export const vihalsSetModel:FurnitureModelDefinition={
  meta:{id:'ikea-79642103',series:'VIHALS / SANDSBERG',cnName:'维哈斯 / 桑德贝利 一桌二椅',articleNumber:'796.421.03',category:'table',categoryLabel:'餐桌椅组合',
    dimensions:'151 × 90 × 74 cm',subtitle:'白钢餐桌与黑色弧背餐椅',materialSummary:'饰面板、白色涂层钢桌架、黑色钢管椅架',
    difficulty:'轻松',estimatedMinutes:25,partCount:11,hardwareCount:16,tagline:'白色细框承托宽桌面，两把黑色弧背椅沿长边相对而坐。',
    swatchHex:'#E7E2D8',floorRingRadius:1.14,defaultCameraPos:overview,defaultCameraTarget:target,heroCameraPos:[1.67,1.42,2.20],heroCameraTarget:target},
  parts,steps,buildTasks,prepGuide:prep(),buildParts,
};
