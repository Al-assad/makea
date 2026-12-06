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

function grained(color:number) {
  const pixels=new Uint8Array(128*64*4);
  for(let y=0;y<64;y++)for(let x=0;x<128;x++){
    const drift=.32*Math.sin(2*pi*x/128)+.12*Math.sin(4*pi*x/128);
    const grain=239-13*Math.cos(y*pi/32*9+drift)**10-7*Math.sin(y*pi/32*3+drift);
    pixels.set([grain,grain,grain,255],(y*128+x)*4);
  }
  const map=new T.DataTexture(pixels,128,64);map.wrapS=map.wrapT=T.RepeatWrapping;
  map.magFilter=T.LinearFilter;map.minFilter=T.LinearMipmapLinearFilter;map.generateMipmaps=true;map.needsUpdate=true;
  const m=mat(color,.73);m.map=map;return m;
}
function slats(draw:Draw,w:number,d:number,h:number,count:number,y=0) {
  const gap=.006,pitch=(d+gap)/count;
  for(let i=0;i<count;i++)draw(slab(w,h,pitch-gap),timber[i%timber.length],[0,y,(i-(count-1)/2)*pitch]);
}

const tableHeight=.74,packWidth=2.65,peopleNeeded='1 人';
const overview:Vec3=[1.53,1.29,1.75],target:Vec3=[0,.34,.12];
const timber=[grained(0xb18256),grained(0xb98c61),grained(0xab7c50)];
// The locating pins on the slat assembly enter a blind socket in each trestle.
function legCap(edge:number) {
  const side=edge/2, shape=new T.Shape();
  shape.moveTo(-side+.002,-side);
  shape.lineTo(side-.002,-side);shape.quadraticCurveTo(side,-side,side,-side+.002);
  shape.lineTo(side,side-.002);shape.quadraticCurveTo(side,side,side-.002,side);
  shape.lineTo(-side+.002,side);shape.quadraticCurveTo(-side,side,-side,side-.002);
  shape.lineTo(-side,-side+.002);shape.quadraticCurveTo(-side,-side,-side+.002,-side);
  const socket=new T.Path();socket.absarc(0,0,.0048,0,2*pi,true);
  shape.holes.push(socket);
  return new T.ExtrudeGeometry(shape,{depth:.014,bevelEnabled:false,curveSegments:12})
    .rotateX(-pi/2);
}
interface Unit {top:PartSpec; ends:PartSpec[]; aprons:PartSpec[]; fasteners:PartSpec[];}
function unit(i:number,cx:number,cz:number,w:number,d:number,h:number):Unit{
  const table=i===0, prefix=table?'table':'stool-'+i;
  const noun=table?'桌':'凳', edge=table?.043:.032, thick=table?.028:.023, apronH=table?.069:.055;
  const endX=w/2-edge/2-.014, legZ=d/2-edge/2-.012, legH=h-thick;
  const top=piece(table?'A':'E',prefix+'-top',noun+'面条板组件','Acacia slat panel','panel','浅棕相思木','panel',
    Math.round(w*1000)+' × '+Math.round(d*1000)+' mm',[cx,h-thick/2,cz],zero,[0,table?.25:.19,0],[w,.041,d],zero,draw=>{
      slats(draw,w,d,thick,table?5:4);
      for(const s of [-1,1]){
        draw(slab(.031,.018,d-.075),timber[2],[s*(endX-edge-.013),-thick/2-.009,0]);
        for(const t of [-1,1])draw(new T.CylinderGeometry(.0045,.0045,.016,14),timber[0],
          [s*endX,-thick/2-.006,t*legZ]);
      }
    });
  const ends:PartSpec[]=[], aprons:PartSpec[]=[],fasteners:PartSpec[]=[];
  for(const s of [-1,1]){
    const end=piece(table?'B':'F',prefix+'-end-'+s,noun+'端门形腿架','Acacia end trestle','leg','浅棕相思木','leg',
      Math.round(legH*1000)+' mm 高',[cx+s*endX,legH/2,cz],zero,[s*.15,-.07,0],[d+.01,edge/2+.003,legH+.02],[0,pi/2,pi/2],
      draw=>{
        for(const side of [-1,1]){
          draw(slab(edge,legH-.018,edge,.002),timber[0],[0,-.005,side*legZ]);
          draw(legCap(edge),timber[0],[0,legH/2-.014,side*legZ]);
          draw(slab(edge-.004,.004,edge-.004,.002),foot,[0,-legH/2+.002,side*legZ]);
          draw(new T.CylinderGeometry(.007,.007,.0014,18).rotateZ(pi/2),timber[2],[s*edge/2,legH/2-apronH*.52,side*legZ]);
        }
        for(const [y,height] of [[legH/2-apronH/2,apronH],[-legH*.27,edge*.76]])
          draw(slab(edge-.006,height,2*legZ-edge),timber[1],[0,y,0]);
      });
    ends.push(end);
    const rail=piece(table?'C':'G',prefix+'-apron-'+s,noun+'面纵向围板','Long apron','rail','浅棕相思木','rail-pair',
      Math.round((2*endX-edge)*1000)+' mm',[cx,legH-apronH/2,cz+s*legZ],zero,[0,-.095,s*.14],
      [2*endX,apronH/2,edge],zero,draw=>{
        draw(slab(2*endX-edge,apronH,edge*.69),timber[1]);
        for(const t of [-1,1])draw(slab(.016,apronH*.54,edge*.36,.001),timber[0],
          [t*(endX-edge/2+.008),0,0]);
      });aprons.push(rail);
    for(const t of [-1,1]){
      fasteners.push(bolt(table?'D':'H',prefix+'-bolt-'+s+'-'+t,
        [cx+s*(endX+edge/2),legH-apronH*.52,cz+t*legZ],[0,0,s*pi/2],[s*.22,-.05,t*.07],table?.055:.042));
    }
  }
  return {top,ends,aprons,fasteners};
}
const table=unit(0,0,0,1.08,.37,.74);
const stools=[unit(1,-.275,.436,.379,.35,.445),unit(2,.275,.436,.379,.35,.445)];
guide('倒放窄桌面','将五条长板朝下放好，露出背面的定位销。','扶起桌面后将正面朝上放好。',[table.top],'snap',table.top.assembledPos,'在木面和地板之间铺平纸板。',true);
guide('立起两端门形架','将门架顶端的定位孔套在四个桌面销上。','从桌面销上直提两副腿架。',table.ends,'snap',table.ends[0].assembledPos,'两根低位横档应平行。',true);
guide('装入两根长围板','让围板端部的榫头进入腿架凹位，将两端推到齐平。','轻轻分开腿架，平移抽出围板。',table.aprons,'snap',table.aprons[0].assembledPos,'检查两侧围板的上缘都贴住桌底。',true);
guide('锁住桌架四角','将长螺栓从腿架外侧拧入围板端部，四角轮流收紧，扶住桌框翻正。','桌面倒放时，交替释放四角螺栓。',table.fasteners,'screw',table.fasteners[0].assembledPos,'翻桌时握住框架，避免拖动桌脚。',true);
for(const [i,u] of stools.entries()){
  const name='第'+(i+1)+'只凳';
  guide(name+' · 排好端架','将两副短腿架平行摆好，带孔的一端朝上。','把两副端架分开平放。',u.ends,'snap',u.ends[0].assembledPos,'保持两个端架间距与短围板一致。');
  guide(name+' · 接上围板','把两根短围板的榫头接进门架，扶稳四角。','从腿架凹位退出两个榫头。',u.aprons,'snap',u.aprons[0].assembledPos,'两根围板须处在同一高度。');
  guide(name+' · 锁紧凳架','从腿外侧拧入四枚短螺栓，对角分次收紧。','从对角顺序逐个退下短螺栓。',u.fasteners,'screw',u.fasteners[0].assembledPos,'先带入全部螺纹，再作最后紧固。');
  guide(name+' · 压合条板面','将凳面下侧定位销对准四个角，双手压平。','沿定位销方向提起凳面。',[u.top],'snap',u.top.assembledPos,'轻压四角，确认凳面没有翘动。');
}
export const nammaroSetModel:FurnitureModelDefinition={
  meta:{id:'ikea-99584404',series:'NÄMMARÖ',cnName:'耐玛瑞 桌子和2个凳子，户外',articleNumber:'995.844.04',category:'table',categoryLabel:'户外桌凳',
    dimensions:'108 × 37 × 74 cm',subtitle:'浅棕相思木窄桌与双凳',materialSummary:'浅棕色相思木、钢制连接件与保护脚垫',
    difficulty:'轻松',estimatedMinutes:25,partCount:15,hardwareCount:12,tagline:'浅棕木板之间留着排水缝，两只方凳沿窄桌并排摆放。',
    swatchHex:'#AD8864',floorRingRadius:.86,defaultCameraPos:overview,defaultCameraTarget:target,heroCameraPos:[1.39,1.15,1.68],heroCameraTarget:target},
  parts,steps,buildTasks,prepGuide:prep(),buildParts,
};
