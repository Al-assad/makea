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

const tableHeight=.70,packWidth=2.25,peopleNeeded='1 人';
const overview:Vec3=[1.48,1.28,1.97],target:Vec3=[0,.39,0];
const steel=mat(0x383b37,.55,.44),timber=[grained(0x9c6340),grained(0xaa7047),grained(0x985c39)];
const top=piece('A','table-top','条板桌面','Slatted tabletop','panel','染色相思木','panel','550 × 540 mm',
  [0,.687,0],zero,[0,.23,0],[.55,.042,.54],zero,draw=>{
    slats(draw,.55,.54,.026,8);
    for(const x of [-.175,.175]){
      draw(slab(.038,.026,.503),timber[0],[x,-.025,0]);
      for(const z of [-.211,.211])draw(new T.TorusGeometry(.011,.002,8,24,pi*1.7).rotateY(pi/2),steel,[x,-.029,z]);
    }
  });
const frames:PartSpec[]=[],pivots:PartSpec[]=[];
for(const [i,s] of [-1,1].entries()){
  const x=.178+i*.018;
  frames.push(piece(i===0?'B':'C','trestle-'+i,i===0?'桌内折架':'桌外折架','Folding table trestle','frame','粉末涂层钢','rail-pair',
    '约 690 × 400 mm',[0,.334,0],zero,[s*.19,-.09,s*.11],[.45,.25,.72],[pi/2,0,0],draw=>{
      for(const side of [-1,1]){
        beam(draw,[side*x,-.326,-s*.211],[side*x,.326,s*.211],.014,.021,steel);
        draw(slab(.023,.015,.028),foot,[side*x,-.326,-s*.211]);
        draw(new T.CylinderGeometry(.014,.014,.016,24).rotateZ(pi/2),steel,[side*x,0,0]);
      }
      beam(draw,[-x,.324,s*.211],[x,.324,s*.211],.019,.019,steel);
      beam(draw,[-x,-.220,-s*.142],[x,-.220,-s*.142],.010,.014,steel);
    }));
  pivots.push(bolt('D','table-pivot-'+i,[s*.205,.334,0],[0,0,s*pi/2],[s*.14,-.04,0],.037));
}
const chairU:PartSpec[]=[],chairV:PartSpec[]=[],seats:PartSpec[]=[],backs:PartSpec[]=[],pins:PartSpec[][]=[];
for(const [i,s] of [-1,1].entries()){
  const z=s*.585,yaw=i===0?0:pi, rot:Vec3=[0,yaw,0];
  chairU.push(piece('E','chair-stay-'+i,'椅背长折架','Long folding side frame','frame','粉末涂层钢','rail-pair',
    '约 820 × 380 mm',[0,.39,z],rot,[s*.13,-.02,s*.14],[.40,.32,.85],[pi/2,0,0],draw=>{
      for(const side of [-1,1]){
        const x=side*.172;
        beam(draw,[x,-.383,.163],[x,.036,-.142],.014,.022,steel);
        beam(draw,[x,.036,-.142],[x,.405,-.221],.014,.022,steel);
        draw(slab(.023,.014,.030),foot,[x,-.383,.163]);
      }
      beam(draw,[-.172,.031,-.14],[.172,.031,-.14],.018,.018,steel);
    }));
  chairV.push(piece('F','chair-brace-'+i,'椅面短折架','Short folding side frame','frame','粉末涂层钢','rail-pair',
    '约 450 × 390 mm',[0,.212,z],rot,[-s*.14,-.08,s*.10],[.41,.19,.47],[pi/2,0,0],draw=>{
      for(const side of [-1,1]){
        const x=side*.187;
        beam(draw,[x,-.205,-.165],[x,.211,.144],.014,.022,steel);
        draw(slab(.024,.014,.030),foot,[x,-.205,-.165]);
      }
      for(const [y,d] of [[.208,.142],[-.130,-.109]])beam(draw,[-.187,y,d],[.187,y,d],.014,.019,steel);
    }));
  // Both scissor arms cross at z=0, about 23 cm above the ground.
  pins.push([-1,1].map((side,j)=>bolt('G','chair-pivot-'+i+'-'+j,[side*.196,.227,z],[0,0,side*pi/2],[side*.14,.02,s*.08],.033)));
  seats.push(piece('H','seat-'+i,'条板椅座','Acacia chair seat','panel','染色相思木','panel','390 × 350 mm',
    [0,.445,z],rot,[0,.19,s*.06],[.39,.034,.35],zero,draw=>{
      slats(draw,.390,.350,.020,5);
      for(const x of [-.156,.156]){
        draw(slab(.022,.014,.325),steel,[x,-.016,0]);
        for(const z of [-.14,.142])draw(new T.TorusGeometry(.010,.002,8,24,pi*1.65).rotateY(pi/2),steel,[x,-.022,z]);
      }
    }));
  backs.push(piece('I','back-'+i,'双条弧形靠背','Twin-slat backrest','panel','染色相思木','panel','390 × 145 mm',
    [0,.722,z+s*.205],rot,[0,.08,s*.17],[.40,.039,.16],[pi/2,0,0],draw=>{
      for(const y of [-.040,.040]){
        const g=slab(.39,.067,.022,.006), v=g.attributes.position;
        for(let j=0;j<v.count;j++)v.setZ(j,v.getZ(j)+.022*(v.getX(j)/.195)**2);
        g.computeVertexNormals();draw(g,timber[y<0?0:1],[0,y,-y*.18]);
      }
      for(const x of [-.172,.172])draw(slab(.018,.15,.012),steel,[x,0,.011]);
    }));
}
guide('倒放桌面','将八条木板面朝下，底面两条托木朝上。','翻起桌面平放。',[top],'snap',top.assembledPos,'先在纸板上清除砂粒。',true);
guide('展开桌子双折架','把窄架套在宽架内，让两个轴孔在交叉点重合。','托住折架，向两侧分离。',frames,'snap',[.18,.334,0],'手指避开交叉处。',true);
guide('固定桌架转轴','从左右外侧各旋入一根轴螺栓，再扶住桌边翻正。','将桌面倒扣后依次退下两个轴栓。',pivots,'screw',pivots[0].assembledPos,'保留转轴活动余量。',true);
guide('竖起两副长椅架','将长端朝后，让底部脚套落地。','握住长边提走椅架。',chairU,'snap',chairU[0].assembledPos,'两把椅子的座前缘都朝桌面。');
guide('嵌合两副短折架','把短架从长架外侧跨入，对准两侧转轴。','扶住长架并向外移开短架。',chairV,'snap',chairV[0].assembledPos,'短架上横杆承托座板前缘。');
for(let i=0;i<2;i++)guide('锁入第'+(i+1)+'把椅子的转轴','左右轴孔各拧入一根螺栓。','托住折架后退下两根轴栓。',pins[i],'screw',pins[i][0].assembledPos,'先用手带入螺纹，再用扳手旋紧。');
guide('扣下两块条板座面','先搭住后横杆，再压入前沿卡座。','托起座面前沿，向前取下。',seats,'click-latch',seats[0].assembledPos,'压紧后轻抬检查座面卡合。');
guide('装上两组靠背','让木条弧面朝向座位，将背后连接片压到长架上。','释放连接片，向上抽出靠背。',backs,'snap',backs[0].assembledPos,'就座前检查三副折架均已撑开。');
export const tarnoSetModel:FurnitureModelDefinition={
  meta:{id:'ikea-89621534',series:'TÄRNÖ',cnName:'塔尔诺 桌子和2个凳子，户外',articleNumber:'896.215.34',category:'table',categoryLabel:'户外桌椅',
    dimensions:'55 × 54 × 70 cm',subtitle:'相思木条板折叠桌椅',materialSummary:'染色相思木、涂层钢与尼龙脚套',
    difficulty:'轻松',estimatedMinutes:25,partCount:11,hardwareCount:6,tagline:'八条窄木板组成小方桌，两把折椅沿交叉钢架开合。',
    swatchHex:'#A36B43',floorRingRadius:1.04,defaultCameraPos:overview,defaultCameraTarget:target,heroCameraPos:[1.38,1.16,1.81],heroCameraTarget:target},
  parts,steps,buildTasks,prepGuide:prep(),buildParts,
};
