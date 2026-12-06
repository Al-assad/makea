import * as T from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { finalizeBuiltPart } from '../three/materials';
import type { FurnitureModelDefinition as FurnitureAssembly, PartSpec, BuildTask, StepSpec, Vec3 } from '../types/furniture';

export function buildAskeby():FurnitureAssembly{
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
      hardwareSummary:needs.map(n=>n.name+' × '+n.qty).join('、'),usesAllenKey:screw && first.category==='hardware',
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

  const leather=surface(0x2e3033,.46,17),stitch=mat(0x404044,.70),cloth=surface(0x454649,.94,14);
  const wood=mat(0x674932,.67),steel=mat(0x454647,.49,.48),packWidth=2.9,peopleNeeded='2 人配合翻正',restHeight=.168;
  const overview:Vec3=[1.72,1.11,1.86],target:Vec3=[0,.35,0];
  const carcass=piece('A','base','软包底框','Upholstered base','frame','木框与人造革','panel','约 1370 × 680 mm',
    [0,.129,0],zero,[0,-.09,.05],[1.38,.040,.69],zero,draw=>{
      for(const z of [-.315,.315])draw(slab(1.37,.078,.055,.016),leather,[0,0,z]);
      for(const x of [-.657,.657])draw(slab(.055,.078,.582,.015),leather,[x,0,0]);
      for(const x of [-.622,.622])for(const z of [-.278,.278]){
        draw(slab(.096,.040,.110,.006),wood,[x,-.014,z]);
        draw(new T.CylinderGeometry(.014,.014,.006,24),steel,[x,-.036,z]);
      }
      // Elastic strips lie between the front and rear rails, with staple bridges at both ends.
      for(let i=0;i<12;i++){
        const x=(i-5.5)*.104;
        draw(slab(.065,.005,.608,.002),cloth,[x,.029,0]);
        for(const z of [-.295,.295]){
          draw(slab(.071,.005,.017,.002),steel,[x,.032,z]);
          for(const dx of [-.023,.023])draw(slab(.010,.003,.002,.001),silver,[x+dx,.035,z]);
        }
      }
      draw(slab(1.255,.005,.581,.002),cloth,[0,.033,0]);
    });
  const legs:PartSpec[]=[];
  for(const [i,[x,z]] of [[-.622,.278],[.622,.278],[-.622,-.278],[.622,-.278]].entries()){
    const leg=piece('B','foot-'+i,'胡桃色短木脚','Short walnut foot','leg','胡桃色实木、钢螺杆','leg','90 mm 高',
      [x,.045,z],zero,[Math.sign(x)*.10,-.10,Math.sign(z)*.09],[.068,.046,.07],zero,draw=>{
        const profile=[[.001,-.041],[.025,-.041],[.027,-.038],[.031,.029],[.033,.039],[.032,.044],[.001,.044]];
        draw(new T.LatheGeometry(profile.map(([r,y])=>new T.Vector2(r,y)),32),wood);
        draw(new T.CylinderGeometry(.024,.024,.004,24),foot,[0,-.043,0]);
        draw(new T.CylinderGeometry(.004,.0037,.025,18),silver,[0,.056,0]);
        for(let j=0;j<7;j++)draw(new T.TorusGeometry(.004,.0006,6,16).rotateX(pi/2),silver,[0,.048+j*.0028,0]);
      });
    leg.screwAxis='y';
    leg.approachOffset=[0,-.10,0];
    legs.push(leg);
  }
  const arms:PartSpec[]=[],armBolts:PartSpec[][]=[];
  for(const [i,s] of [-1,1].entries()){
    const arm=piece(i?'D':'C','arm-'+i,i?'右侧软包扶手':'左侧软包扶手','Box arm','frame','黑色人造革与泡棉','armchair','154 × 716 × 502 mm',
      [s*.668,.345,0],zero,[s*.24,.04,.02],[.16,.252,.72],zero,draw=>{
        draw(slab(.154,.502,.716,.029),leather);
        draw(welt(.146,.711,.224,.028),stitch);
        for(const z of [-.346,.346]){
          const endcap=slab(.136,.466,.017,.008);draw(endcap,leather,[0,-.002,z]);
          const seam=welt(.133,.461,0,.023).rotateX(pi/2);draw(seam,stitch,[0,-.002,z+Math.sign(z)*.0085]);
        }
        for(const z of [-.226,.226]){
          draw(slab(.019,.084,.059,.004),steel,[-s*.074,-.177,z]);
          draw(new T.CylinderGeometry(.009,.009,.012,24).rotateZ(pi/2),silver,[-s*.078,-.199,z]);
        }
      });arms.push(arm);
    armBolts.push([-.226,.226].map((z,j)=>bolt('E','arm-bolt-'+i+'-'+j,[s*.583,.146,z],[0,0,-s*pi/2],[s*.14,-.085,Math.sign(z)*.07],.047)));
  }
  const back=piece('F','back','整幅软包后围','Upholstered back','frame','人造革、泡棉与木框','panel','1182 × 146 × 626 mm',
    [0,.407,-.287],zero,[0,.12,-.22],[1.19,.102,.65],[pi/2,0,0],draw=>{
      draw(slab(1.182,.626,.146,.039),leather);
      const front=slab(1.158,.542,.030,.015);draw(front,leather,[0,.025,.059]);
      draw(welt(1.145,.526,0,.027).rotateX(pi/2),stitch,[0,.025,.074]);
      draw(welt(1.169,.137,.282,.034),stitch);
      for(const x of [-.49,.49]){
        draw(slab(.046,.112,.024,.004),steel,[x,-.256,.047]);
        draw(slab(.046,.015,.065,.004),steel,[x,-.277,.069]);
      }
    });
  const backBolts=[-.49,.49].map((x,i)=>bolt('G','back-bolt-'+i,[x,.130,-.181],[-pi/2,0,0],[x*.27,-.09,.08],.045));
  const mattress=piece('H','trifold','三折海绵座垫','Tri-fold foam mattress','panel','人造革、织物铰带与泡棉','panel','1180 × 567 mm 折合',
    [0,.289,.073],zero,[0,.25,.15],[1.183,.127,.57],zero,draw=>{
      const h=.081,depth=.567,w=1.180;
      for(let i=0;i<3;i++){
        const y=(i-1)*h;
        const pad=slab(w,h,depth,.024),v=pad.attributes.position;
        for(let j=0;j<v.count;j++){
          const x=v.getX(j)/(w/2),z=v.getZ(j)/(depth/2);
          v.setY(j,v.getY(j)+(i===2 && v.getY(j)>0 ? .0025*(1-x*x)*(1-z*z) : 0));
        }
        pad.computeVertexNormals();draw(pad,leather,[0,y,0]);
        for(const dy of [-.027,.027])draw(welt(w-.011,depth-.010,dy,.031),stitch,[0,y,0]);
        if(i<2){
          const z=(i?1:-1)*(depth/2-.008);
          draw(slab(w-.038,.015,.021,.005),cloth,[0,y+h/2,z]);
          rod(draw,[-w/2+.030,y+h/2,z+.002],[w/2-.030,y+h/2,z+.002],.003,stitch);
        }
      }
      // A flat pull loop is stitched to the leading fold.
      draw(tube([[-.065,-.038,.275],[-.057,-.054,.281],[0,-.060,.281],[.057,-.054,.281],[.065,-.038,.275]],.005),cloth);
    });
  const retainers=[-1,1].map((s,i)=>piece('I','retainer-'+i,'软垫定位袢','Mattress retainer','hardware','织物、塑料扣','panel','38 mm 织带',
    [s*.49,.168,-.179],zero,[s*.10,.09,-.07],[.051,.018,.084],zero,draw=>{
      draw(slab(.038,.005,.076,.002),cloth);
      draw(slab(.042,.010,.024,.004),foot,[0,-.006,.011]);
      draw(slab(.021,.004,.012,.002),steel,[0,-.012,.011]);
    }));
  guide('倒放底框','软布垫住底框上沿，使四个安装座朝上。','握住底框两端移开。',[carcass],'snap',carcass.assembledPos,'把软包边缘放在干净的保护垫上。',true);
  for(const [i,pair] of [legs.slice(0,2),legs.slice(2)].entries())guide('旋入'+(i?'后':'前')+'排两只木脚','将脚顶螺杆对准螺套，握住木脚手旋到肩口贴平。',
    '沿脚轴反向旋出木脚。',pair,'screw',pair[0].assembledPos,'避免倾斜起牙。',true);
  for(const [i,arm] of arms.entries()){
    guide((i?'安放右扶手':'翻正底框并安放左扶手'),'两人扶住框体，把扶手的连接片贴到底框内侧。',
      '退出横向螺栓后平移取走扶手。',[arm],'snap',arm.assembledPos,'扶手前端与座框前沿齐平。');
    guide('紧固'+(i?'右':'左')+'侧连接片','从框内装入前后两枚螺栓，先带牙再收紧。','托稳扶手，分别退出两枚螺栓。',armBolts[i],'screw',armBolts[i][0].assembledPos,'压平连接片后再拧紧。');
  }
  guide('放入整幅后围','将后围垂直落入扶手之间，前侧两片角码落到固定位置。','托住后围两端并向上提出。',[back],'snap',back.assembledPos,'避免两侧人造革夹入后围缝。');
  guide('锁住后围','从座框内侧旋入两枚后围螺栓。','一人托住后围，另一人退出螺栓。',backBolts,'screw',backBolts[0].assembledPos,'两侧交替收紧，保持后围水平。');
  guide('放入三折海绵座垫','让两道折线交替朝前和朝后，将折好的座垫平放在软包底框上。','从前沿布环托起三折座垫。',[mattress],'snap',mattress.assembledPos,'座垫两侧应留出相同余量。');
  guide('扣住座垫定位袢','将座垫后缘的两个布袢扣到底框，抚平座面。','解开定位袢，再展开座垫。',retainers,'click-latch',retainers[0].assembledPos,'展开成床前先释放两个定位扣。');
    return {meta:{id:'askeby',series:'ÅSKEBY',cnName:'奥斯比 双人沙发床',articleNumber:'305.524.06',category:'sofa',categoryLabel:'双人沙发床',
      subtitle:'黑色方盒软包与三折海绵垫',dimensions:'149 × 72 × 72 cm',materialSummary:'黑色人造革、泡棉、木框与胡桃色短木脚',difficulty:'适中',
      estimatedMinutes:25,partCount:parts.filter(p=>p.category!=='hardware').length,hardwareCount:parts.filter(p=>p.category==='hardware').length,
      tagline:'三折座垫收在方正的扶手之间，前缘布环藏在叠层下。',swatchHex:'#2E3033',floorRingRadius:.94,
      defaultCameraPos:overview,defaultCameraTarget:target,heroCameraPos:[1.61,.99,1.78],heroCameraTarget:target},parts,steps,buildTasks,prepGuide:prep(),buildParts};
}
