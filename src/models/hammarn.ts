import * as T from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { finalizeBuiltPart } from '../three/materials';
import type { FurnitureModelDefinition as FurnitureAssembly, PartSpec, BuildTask, StepSpec, Vec3 } from '../types/furniture';

export function buildHammarn():FurnitureAssembly{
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
      partIds:ids,needItems:needs,stagePose:invert?{pos:[0,restHeight,0],rot:[pi,0,0]}:{pos:zero,rot:zero},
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


  function tube(pts:Vec3[],r:number,closed=false){
    return new T.TubeGeometry(new T.CatmullRomCurve3(pts.map(p=>new T.Vector3(...p)),closed),closed?100:48,r,12,closed);
  }
  function welt(w:number,d:number,y:number,r:number) {
    const p:Vec3[]=[];
    for(const [x,z,start] of [[w/2-r,d/2-r,0],[-w/2+r,d/2-r,pi/2],[-w/2+r,-d/2+r,pi],[w/2-r,-d/2+r,3*pi/2]])
      for(let i=0;i<=8;i++)p.push([x+r*Math.cos(start+i*pi/16),y,z+r*Math.sin(start+i*pi/16)]);
    return tube(p,.0018,true);
  }
  function surface(color:number,roughness:number,grain:number) {
    const n=64,bytes=new Uint8Array(n*n*4);
    for(let y=0;y<n;y++)for(let x=0;x<n;x++){
      const value=241+Math.round(grain*(Math.cos(x*pi/2)+Math.sin(y*pi/2+x*pi/4))*.5);
      bytes.set([value,value,value,255],4*(y*n+x));
    }
    const map=new T.DataTexture(bytes,n,n);map.wrapS=map.wrapT=T.RepeatWrapping;map.repeat.set(15,8);
    map.magFilter=T.LinearFilter;map.minFilter=T.LinearMipmapLinearFilter;map.generateMipmaps=true;map.needsUpdate=true;
    const m=mat(color,roughness);m.map=map;m.bumpMap=map;m.bumpScale=.00022;return m;
  }
  function rod(draw:Draw,a:Vec3,b:Vec3,r:number,m:T.MeshStandardMaterial) {
    const delta=new T.Vector3(...b).sub(new T.Vector3(...a));
    const g=new T.CylinderGeometry(r,r,delta.length(),22);
    g.applyQuaternion(new T.Quaternion().setFromUnitVectors(new T.Vector3(0,1,0),delta.normalize()));
    draw(g,m,[(a[0]+b[0])/2,(a[1]+b[1])/2,(a[2]+b[2])/2]);
  }

  const steel=mat(0x292b2b,.41,.54), canvas=surface(0x393d3e,.95,13);
  const grey=surface(0x4c4f54,.94,12),edge=mat(0x414448,.90);
  const packWidth=2.65,peopleNeeded='2 人扶稳折架',restHeight=.349;
  const overview:Vec3=[1.56,1.06,1.91],target:Vec3=[0,.39,0];
  const sideFrames:PartSpec[]=[],rails:PartSpec[]=[],bolts:PartSpec[][]=[],pins:PartSpec[]=[];
  for(const [i,s] of [-1,1].entries()){
    sideFrames.push(piece(i?'B':'A','side-'+i,i?'右侧管架':'左侧管架','Tubular side frame','frame','黑色涂层钢','rail-pair','约 790 × 349 mm',
      [s*.625,.173,0],zero,[s*.22,-.06,.035],[.80,.025,.38],[0,pi/2,pi/2],draw=>{
        const line:Vec3[]=[[0,.160,-.309],[0,.11,-.310],[0,-.106,-.332],[0,-.145,-.328],
          [0,-.156,-.295],[0,-.156,.307],[0,-.141,.340],[0,-.107,.345],[0,.100,.373],[0,.153,.377]];
        draw(tube(line.slice(0,5),.0135),steel);
        rod(draw,line[4],line[5],.0135,steel);
        draw(tube(line.slice(5),.0135),steel);rod(draw,[0,.151,-.323],[0,.158,.387],.0135,steel);
        draw(slab(.016,.049,.078,.008),steel,[-s*.009,.164,-.250]);
        for(const z of [-.255,.265])draw(slab(.030,.008,.071,.003),foot,[0,-.169,z]);
        for(const z of [-.207,.383])draw(new T.CylinderGeometry(.017,.017,.025,28).rotateZ(pi/2),steel,[-s*.004,.158,z]);
      }));
  }
  for(const [i,z] of [-.207,.383].entries()){
    rails.push(piece(i?'D':'C','rail-'+i,i?'前缘承托管':'后缘承托管','Seat cross rail','rail','黑色涂层钢','rail-pair','1225 × Ø28 mm',
      [0,.331,z],zero,[0,-.13,i?.13:-.13],[1.24,.016,.035],zero,draw=>{
        rod(draw,[-.611,0,0],[.611,0,0],.014,steel);
        for(const s of [-1,1])draw(new T.CylinderGeometry(.010,.010,.017,22).rotateZ(pi/2),silver,[s*.613,0,0]);
      }));
    bolts.push([-1,1].map((s,j)=>bolt('E','rail-bolt-'+i+'-'+j,[s*.635,.331,z],[0,0,s*pi/2],[s*.21,-.085,0],.036)));
  }
  const deck=piece('F','canvas-deck','绷紧帆布底网','Laced canvas deck','panel','织物与包边绳','panel','帆布承托面',
    [0,.339,.088],zero,[0,.16,.09],[1.24,.033,.61],zero,draw=>{
      const panel=new T.PlaneGeometry(1.176,.574,46,26).rotateX(-pi/2),v=panel.attributes.position;
      for(let i=0;i<v.count;i++){const x=v.getX(i)/.588,z=v.getZ(i)/.287;v.setY(i,-.010*(1-x*x)*(1-z*z));}
      panel.computeVertexNormals();const cloth=canvas.clone();cloth.side=T.DoubleSide;draw(panel,cloth);
      for(const s of [-1,1]){
        rod(draw,[s*.588,0,-.285],[s*.588,0,.285],.0035,edge);
        for(let i=0;i<12;i++){
          const z=(i-5.5)*.045;
          draw(new T.TorusGeometry(.0048,.0011,6,14).rotateX(pi/2),silver,[s*.580,.001,z]);
          draw(tube([[s*.58,.002,z],[s*.621,.001,z-.008],[s*.627,-.012,z],[s*.62,-.017,z+.010],[s*.58,-.001,z+.018]],.0016),edge);
        }
        rod(draw,[-.587,0,s*.286],[.587,0,s*.286],.004,edge);
      }
    });
  const recline=1.19, hinge:Vec3=[0,.357,-.2565];
  const hoop=piece('G','folding-back','折叠靠背管框','Folding back hoop','frame','黑色涂层钢','rail-pair','约 1220 × 490 mm',
    hinge,[recline,0,0],[0,.16,-.15],[1.24,.022,1.04],zero,draw=>{
      draw(tube([[-.605,0,0],[-.605,0,-.346],[-.601,0,-.395],[-.570,0,-.416],[-.49,0,-.416],
        [.49,0,-.416],[.570,0,-.416],[.601,0,-.395],[.605,0,-.346],[.605,0,0]],.013),steel);
      for(const s of [-1,1])draw(new T.CylinderGeometry(.021,.021,.014,28).rotateZ(pi/2),steel,[s*.608,0,0]);
      for(const x of [-.46,-.23,0,.23,.46])draw(slab(.066,.004,.399,.002),canvas,[x,0,-.208]);
      rod(draw,[-.603,0,-.018],[.603,0,-.018],.01,steel);
    });
  for(const [i,s] of [-1,1].entries())pins.push(bolt('H','pivot-'+i,[s*.635,.357,-.2565],[0,0,s*pi/2],[s*.15,.05,-.09],.041));
  const mattress=piece('I','bifold','两折薄海绵床垫','Bifold foam mattress','panel','深灰织物与泡棉','panel','双段布套连体折垫',
    [0,.379,.104],zero,[0,.25,.16],[1.235,.038,.91],zero,draw=>{
      function padded(depth:number,origin:Vec3,angle:number){
        const orient=new T.Euler(angle,0,0);
        draw(slab(1.218,.066,depth,.030),grey,origin,[angle,0,0]);
        for(const y of [-.020,.020])draw(welt(1.207,depth-.011,y,.036).rotateX(angle),edge,origin);
        for(const x of [-.425,0,.425]){
          const a=new T.Vector3(x,-.029,-depth*.32).applyEuler(orient).add(new T.Vector3(...origin));
          draw(slab(.048,.004,.065,.002),edge,a.toArray(),[angle,0,0]);
        }
      }
      padded(.642,zero,0);
      // Cushion fold is offset forward from the tube hinge by the foam thickness.
      const angledDepth=.421;
      const rear:Vec3=[0,.004+Math.sin(recline)*angledDepth/2,-.312-Math.cos(recline)*angledDepth/2];
      padded(angledDepth,rear,recline);
      rod(draw,[-.598,.003,-.312],[.598,.003,-.312],.006,edge);
    });
  const straps=[-1,1].map((s,i)=>piece('J','strap-'+i,'固定带扣','Mattress retaining buckle','hardware','尼龙与塑料','panel','35 mm 包带',
    [s*.44,.347,-.204],zero,[s*.035,.12,-.09],[.044,.016,.061],zero,draw=>{
      draw(slab(.036,.006,.055,.003),edge);
      draw(slab(.029,.011,.025,.003),foot,[0,-.007,0]);draw(slab(.016,.004,.013,.002),steel,[0,-.013,0]);
    }));
  guide('侧放左管架','在纸板上将左侧管架立稳，横管接头朝内。','握住两端收起左架。',[sideFrames[0]],'snap',sideFrames[0].assembledPos,'请同伴扶稳单侧架。');
  guide('接入前后承托管','将两根横管的左端送入管架内侧的接头。','平移退出两根横管。',rails,'snap',[-.606,.331,.383],'让前后横管保持平行。');
  guide('合上右管架','让两个接头同步套入横管右端。','托住横管并移开右架。',[sideFrames[1]],'snap',sideFrames[1].assembledPos,'确认两端均已落入接头。');
  for(const [i,pair] of bolts.entries())guide('锁紧'+(i?'前':'后')+'横管','从两侧外端拧入螺栓，交替收紧。','分别旋出两端螺栓。',pair,'screw',pair[0].assembledPos,'先带入两端螺纹再拧紧。');
  guide('张紧帆布底网','将布面包边挂住前后承托管，再沿侧架逐段扣合绳圈。','从一侧开始逐段释放绳圈。',[deck],'click-latch',[-.58,.339,.088],'横向绷紧，布面不应扭转。');
  guide('对齐折叠靠背架','托住靠背上横管，把两端铰耳送到后部转轴位。','扶住靠背，平移退出铰耳。',[hoop],'snap',hinge,'另一人需持续托住管框。');
  guide('锁入靠背转轴','从两侧各拧入一根轴栓，检查靠背能顺畅转动。','托住靠背，交替退出轴栓。',pins,'screw',pins[0].assembledPos,'手指避开折架转轴。');
  guide('铺入两折软垫','先铺平前段，再将后段靠到管框，布套折线对正铰接位置。','松开扣带后整块提起折垫。',[mattress],'snap',mattress.assembledPos,'折线处避免夹入布套。');
  guide('扣合固定带','将左右带扣绕住后横管，分别按紧。','打开两侧带扣。',straps,'click-latch',straps[0].assembledPos,'轻提座垫，检查两侧都已扣合。');
    return {meta:{id:'hammarn',series:'HAMMARN',cnName:'哈马恩 沙发床',articleNumber:'603.614.95',category:'sofa',categoryLabel:'折叠沙发床',
      subtitle:'黑钢折架与帆布承托',dimensions:'128 × 85 × 78 cm',materialSummary:'涂层钢管、帆布与织物泡棉垫',difficulty:'适中',
      estimatedMinutes:25,partCount:parts.filter(p=>p.category!=='hardware').length,hardwareCount:parts.filter(p=>p.category==='hardware').length,
      tagline:'薄折垫伏在绷紧的底网上，侧边露出系绳与靠背转轴。',swatchHex:'#4C4F54',floorRingRadius:.87,
      defaultCameraPos:overview,defaultCameraTarget:target,heroCameraPos:[1.43,.99,1.72],heroCameraTarget:target},parts,steps,buildTasks,prepGuide:prep(),buildParts};
}
