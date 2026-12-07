import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { cylinder, socketScrew, steel, stoolAssembly, zero, type Surface } from './kyrre';
import type { BuildInteractionKind, FurnitureModelDefinition as FurnitureAssembly, PartSpec, StepSpec, Vec3 } from '../types/furniture';

type Finish = Surface[1];
const quarter = Math.PI / 2;
const wood: Finish = [0xc5a57d], iron: Finish = [0x373b3b,true], rubber: Finish = [0x343638];

function block(w:number,h:number,d:number, finish:Finish, at:Vec3=zero, r=0): Surface {
  const geometry = r ? new RoundedBoxGeometry(w,h,d,4,r) : new THREE.BoxGeometry(w,h,d);
  return [geometry.translate(...at),finish];
}

function rod(from:Vec3,to:Vec3,r:number,finish:Finish): Surface {
  const a=new THREE.Vector3(...from), b=new THREE.Vector3(...to);
  const axis=b.clone().sub(a);
  return [cylinder(r,axis.length(),16)
    .applyQuaternion(new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0,1,0),axis.normalize()))
    .translate(...a.lerp(b,.5).toArray()),finish];
}

function cord(path:Vec3[],r:number,finish:Finish,closed=false): Surface {
  const curve=new THREE.CatmullRomCurve3(path.map(p=>new THREE.Vector3(...p)),closed);
  return [new THREE.TubeGeometry(curve,path.length*4,r,8,closed),finish];
}

// A welt follows the actual rounded rectangle, including the short corner arcs.
function welt(w:number,d:number,r:number,y:number,finish:Finish): Surface {
  const pts: Vec3[]=[];
  for(let i=0;i<4;i++){
    const cx=i===0||i===3 ? w/2-r : -w/2+r;
    const cz=i<2 ? d/2-r : -d/2+r;
    for(let j=0;j<=8;j++){
      const a=(i+j/8)*quarter;
      pts.push([cx+r*Math.cos(a),y,cz+r*Math.sin(a)]);
    }
  }
  const path=new THREE.CurvePath<THREE.Vector3>();
  pts.forEach((p,i)=>path.add(new THREE.LineCurve3(new THREE.Vector3(...p),new THREE.Vector3(...pts[(i+1)%pts.length]))));
  return [new THREE.TubeGeometry(path,pts.length*5,.0018,6,true),finish];
}

const cloth:Finish=[0x595e63], stitch:Finish=[0x494e53], lining:Finish=[0x8b8580];
const left=-.38, right=.679, hingeZ=-.592, hingeY=.318;
const liftAngle=.56;

export function buildFriheten(): FurnitureAssembly {
  const kit=stoolAssembly('friheten',.66);
  const piece=kit.piece;
  const base=piece('base','A','双座承重框','frame','136 × 86 cm','实木、胶合板与织物','frame-left',
    [left,.19,-.30],zero,[0,-.13,-.20],[-1.02,.19,-2.05],zero,()=>{
      const out:Surface[]=[];
      for(const s of [-1,1]){
        out.push(block(.043,.248,.85,wood,[s*.657,0,0]),block(1.278,.065,.035,wood,[0,.092,s*.405]));
        for(const z of [-.37,.37]){
          out.push(block(.055,.065,.058,rubber,[s*.646,-.1575,z],.007),
            block(.052,.07,.072,wood,[s*.629,.023,z]));
        }
      }
      for(let i=0;i<14;i++)out.push(block(.055,.018,.79,wood,[-.59+i*.091,.117,0],.003));
      out.push(block(1.345,.045,.021,cloth,[0,.096,.421],.006));
      return out;
    });
  const trunk=piece('trunk','B','贵妃榻储物箱','frame','76 × 137 cm','夹板与织物','drawer-unit',
    [right,.18,.067],zero,[.32,-.08,.12],[.83,.18,-2.02],zero,()=>{
      const out:Surface[]=[block(.784,.014,1.46,wood,[0,-.131,0])];
      for(const s of [-1,1]){
        out.push(block(.022,.273,1.5,cloth,[s*.393,0,0],.005),
          block(.765,.273,.020,cloth,[0,0,s*.74],.004));
        for(const z of [-.686,.686]){
          out.push(block(.066,.043,.066,rubber,[s*.36,-.1585,z],.005),
            block(.032,.18,.04,wood,[s*.363,-.028,z]));
        }
      }
      return out.map(([g,f])=>[g.scale(.94,1,.913),f] as Surface);
    });
  const liner=piece('liner','C','箱底与内壁衬布','panel','72 × 132 cm','纤维衬布','panel-wide',
    [right,.058,.067],zero,[.10,.32,.10],[-.90,.006,-.79],zero,()=>{
      const out:Surface[]=[block(.758,.004,1.446,lining)];
      for(const s of [-1,1])out.push(block(.003,.240,1.444,lining,[s*.379,.122,0]),
        block(.755,.240,.003,lining,[0,.122,s*.723]));
      return out.map(([g,f])=>[g.scale(.94,1,.913),f] as Surface);
    });
  const tracks:PartSpec[]=[], pins:PartSpec[]=[], struts:PartSpec[]=[], pistons:PartSpec[]=[];
  const raised:NonNullable<StepSpec['partOverrides']>={};
  for(const [i,s] of [-1,1].entries()){
    tracks.push(piece('track-'+i,'D','床架伸缩滑轨','rail','长 76 cm','镀锌钢','rail-pair',
      [left+s*.621,.111,-.282],zero,[s*.16,-.05,.22],[-.20+i*.12,.021,-.67],zero,()=>{
        const out:Surface[]=[block(.008,.041,.76,steel),block(.024,.005,.754,steel,[-s*.016,-.018,0])];
        for(const z of [-.31,0,.32])out.push(rod([-s*.006,0,z],[s*.006,0,z],.006,iron));
        return out;
      }));
    const x=right+s*.334;
    pins.push(piece('hinge-'+i,'H','后沿铰链','hardware','宽 86 mm','镀锌钢','cam-lock',
      [x,hingeY,hingeZ],zero,[s*.13,.12,-.10],[.20+i*.16,.014,-.67],zero,()=>{
        const out:Surface[]=[rod([-.043,0,0],[.043,0,0],.007,steel)];
        for(const dir of [-1,1]){
          out.push(block(.082,.003,.036,steel,[0,-.004,dir*.022]));
          for(const k of [-1,1])out.push([cylinder(.004,.002).translate(k*.028,-.002,dir*.027),iron]);
        }
        return out;
      }));
    // Coaxial pieces use the same lower clevis and moving upper pin in both poses.
    const lower:Vec3=[x,.115,-.447];
    function actuator(open:number){
      const upper:Vec3=[x,hingeY+.41*Math.sin(open),hingeZ+.41*Math.cos(open)];
      const rotation:Vec3=[-Math.atan2(upper[1]-lower[1],upper[2]-lower[2]),0,0];
      return {upper,rotation};
    }
    const shut=actuator(0), lifted=actuator(liftAngle);
    const barrel=piece('gas-body-'+i,'I','气撑外筒','hardware','长 260 mm','涂层钢','cam-bolt',
      lower,shut.rotation,[s*.14,.13,.08],[.52+i*.14,.012,-.65],zero,()=>[
        rod(zero,[0,0,.260],.010,iron),rod([-.011,0,0],[.011,0,0],.009,steel),
        block(.026,.025,.018,iron,[s*.019,0,0])]);
    const piston=piece('gas-rod-'+i,'J','气撑杆与耳轴','hardware','长 245 mm','镀铬钢','cam-bolt',
      shut.upper,shut.rotation,[s*.17,.18,.13],[.94+i*.14,.014,-.63],zero,()=>[
        rod(zero,[0,0,-.245],.005,steel),rod([-.011,0,0],[.011,0,0],.009,iron)]);
    struts.push(barrel);pistons.push(piston);
    raised[barrel.id]={pos:lower,rot:lifted.rotation};
    raised[piston.id]={pos:lifted.upper,rot:lifted.rotation};
  }
  const carriage=piece('carriage','E','抽拉床架与软包床面','frame','123 × 65 cm','钢、木板与织物','frame-right',
    [left,.128,-.223],zero,[0,-.06,.72],[.78,.125,.18],zero,()=>{
      const out:Surface[]=[block(1.235,.040,.641,cloth,[0,.068,0],.016),
        block(1.263,.157,.032,cloth,[0,-.010,.322],.011)];
      for(const s of [-1,1]){
        out.push(block(.022,.035,.64,iron,[s*.586,0,0]),block(1.15,.028,.022,iron,[0,0,s*.303]));
        for(const z of [-.25,.243]){
          out.push(block(.023,.065,.036,iron,[s*.574,-.045,z]),
            rod([s*.574-.012,-.100,z],[s*.574+.012,-.100,z],.028,rubber),
            rod([s*.574-.014,-.100,z],[s*.574+.014,-.100,z],.007,steel));
        }
        for(const z of [-.21,.21]){
          const x=s*.58;
          out.push(rod([x,.005,z-.067],[x,.049,z+.067],.007,iron),
            rod([x-s*.014,.049,z-.067],[x-s*.014,.005,z+.067],.007,steel),
            rod([x-s*.022,.027,z],[x+s*.009,.027,z],.007,steel));
        }
        out.push(block(.032,.008,.605,steel,[s*.606,-.027,0]));
        const x=s*.39;
        out.push(cord([[x-.03,.05,.338],[x-.022,-.027,.352],[x+.015,-.037,.353],[x+.024,.05,.338]],.006,stitch));
      }
      for(let i=0;i<12;i++)out.push(block(.052,.019,.58,wood,[-.53+i*.096,.028,0]));
      return out;
    });
  const lid=piece('lid','K','软包储物箱盖','panel','76 × 134 cm','织物、泡棉与夹板','panel-wide',
    [right,hingeY,hingeZ],zero,[.19,.42,.13],[1.90,.004,-1.17],zero,()=>{
      const out:Surface[]=[block(.794,.018,1.337,wood,[0,.010,.665]),
        block(.804,.100,1.342,cloth,[0,.068,.675],.025)];
      const [edge,finish]=welt(.797,1.331,.032,.074,stitch);
      out.push([edge.translate(0,0,.675),finish]);
      for(const s of [-1,1])out.push(block(.026,.018,1.22,wood,[s*.32,.009,.66]));
      return out.map(([g,f])=>[g.scale(.94,1,1),f] as Surface);
    });
  raised[lid.id]={pos:lid.assembledPos,rot:[-liftAngle,0,0]};
  const back=piece('back','F','通长软包后围','panel','230 × 62 cm','木框与织物','back-panel',
    [0,.35,-.685],zero,[0,.18,-.28],[0,.075,1.23],[quarter,0,0],()=>[
      block(2.30,.34,.14,cloth,[0,.14,0],.027),block(2.27,.28,.02,wood,[0,-.173,-.057])]);
  const arms:PartSpec[]=[], bolts:PartSpec[]=[];
  for(const [i,s] of [-1,1].entries()){
    arms.push(piece('arm-'+i,'G','软包侧扶手','panel','81 × 57 cm','织物与木框','panel-wide',
      [s*1.104,.345,-.207],zero,[s*.25,.07,0],[-1.45+i*.74,.05,2.15],[0,0,quarter],()=>[
        block(.092,.57,.81,cloth,zero,.023)]));
    for(const [j,z] of [-.548,.055].entries()){
      const bolt=piece('bolt-'+i+j,'L','框体内六角螺栓','hardware','M8 × 45 mm','镀锌钢','screw',
        [s*1.044,.202,z],[0,0,-s*quarter],[s*.17,.03,0],
        [.47+(2*i+j)*.09,.009,2.08],[quarter,0,0],id=>socketScrew(id,.045));
      bolt.screwAxis='x';bolts.push(bolt);
    }
  }
  const seat=piece('seat','M','双座软包座垫','panel','135 × 73 cm','深灰织物与泡棉','step-top',
    [left,.373,-.226],zero,[0,.24,.12],[-1.28,.064,.40],zero,()=>[
      block(1.35,.125,.73,cloth,zero,.03),welt(1.342,.721,.032,.014,stitch)]);
  // Compress the lower filling where the detachable cushions rest on the seat deck.
  const tilt=quarter-.11;
  const restOnSeat=([geometry,finish]:Surface):Surface=>{
    const pos=geometry.getAttribute('position'), c=Math.cos(tilt), s=Math.sin(tilt);
    for(let i=0;i<pos.count;i++){
      const y=pos.getY(i), z=pos.getZ(i), height=.524+c*y-s*z;
      const lift=Math.max(0,.435-height);
      pos.setXYZ(i,pos.getX(i),y+c*lift,z-s*lift);
    }
    geometry.computeVertexNormals();
    return [geometry,finish];
  };
  const pillows:PartSpec[]=[];
  for(let i=0;i<3;i++){
    pillows.push(piece('pillow-'+i,'N','大靠垫','panel','68 × 27 cm','织物与纤维填充','panel-wide',
      [-.71+i*.70,.524,-.536],[tilt,0,0],[0,.37,-.10],[-.82+i*.82,.079,3.06],zero,()=>[
        block(.676,.124,.270,cloth,zero,.058),welt(.667,.262,.057,0,stitch)].map(restOnSeat)));
  }

  function stage(title:string, members:PartSpec[], action:BuildInteractionKind, detail:string, undo:string,
    caution:string, focus:Vec3=members[0].assembledPos, overrides?:StepSpec['partOverrides']) {
    const first=members[0];
    const index=kit.step(title,detail,undo,detail,members,false,{
      cameraPos:[focus[0]+1.75,focus[1]+1.18,focus[2]+2.45],cameraTarget:focus,
      hardwareBadge:{iconKind:first.iconKind!,count:members.length,label:first.name},
      loupe:{kind:action==='screw'?'cam-bolt':action==='click-latch'?'cam-lock':'shelf-pin',anchorPos:focus,caption:detail},
      caution:{icon:'align',text:caution},usesAllenKey:action==='screw',...(overrides ? {partOverrides:overrides} : {}),
    });
    kit.task(index,title,members,action);
  }

  stage('放稳双座框',[base],'snap','横档靠后，抽拉开口朝前。','托起两端收回座框。','留出前方抽拉空间。');
  stage('对接转角箱体',[trunk],'snap','窄箱贴合双座框右侧，长端向前伸出。','扶住箱底与主框分离。','确保两组底脚同时落地。');
  stage('铺平内衬',[liner],'snap','衬布四边贴合箱壁。','从箱底掀起衬布。','理平四角，避开铰链座。');
  stage('定位床架导轨',tracks,'snap','两侧开口朝内，翻边托住床架。','沿座框两侧取下导轨。','两轨高度保持一致。');
  stage('送入抽拉床架',[carriage],'slide-track','拉住双带，将脚轮对准滑轨入口。','拉住双带将床架移出。','脚轮落地后再推入。',
    [left,.15,.44],{[carriage.id]:{pos:[left,.128,.37],rot:zero}});
  stage('嵌入后围',[back],'snap','让后围靠紧两个底座的后缘。','两人托住后围向上提。','抽拉床架收回后再操作。');
  stage('安装两侧扶手',arms,'snap','两端扶手夹住框体外侧。','托起扶手向外取下。','先将两端接合孔对齐。');
  stage('扳手锁紧框体',bolts,'screw','从框内沿横向拧入螺栓。','扶住侧框后交替旋松。','两端轮流收紧。');
  stage('定位后沿铰链',pins,'snap','两根铰链轴共线。','托住铰链叶片后取出轴座。','支承盖板再安装。');
  stage('安装掀盖',[lid],'snap','盖板后沿落在铰链上，前沿保持抬起。','托稳盖板后解除铰链连接。','由另一人托住前缘。',
    [right,hingeY,hingeZ],raised);
  stage('接合气撑筒',struts,'click-latch','气撑缸体扣入箱壁下耳轴。','托住盖板并松开下端扣件。','手指避开铰链折叠区。',
    struts[0].assembledPos,raised);
  stage('扣紧上端活塞杆',pistons,'click-latch','两侧活塞杆连接掀盖底面的上耳轴。','托稳盖板后松开上耳轴。','同时检查两侧接头。',
    raised[pistons[0].id].pos,raised);
  stage('放回双座座垫',[seat],'snap','盖板缓慢合上，双座垫与贵妃榻齐平。','抬起座垫前缘移出。','箱内物品避开撑杆。');
  stage('摆放三个大靠垫',pillows,'snap','靠垫下沿贴住座垫后缘。','逐个抱起靠垫。','抽拉转换前先移开靠垫。');
  const model=kit.finish({id:'friheten',series:'FRIHETEN',cnName:'弗里赫顿 转角沙发床带储物（福瑞顿）',
    articleNumber:'503.411.48',category:'sofa',categoryLabel:'转角沙发床',dimensions:'230 × 151 × 66 cm',
    subtitle:'抽拉床架与掀盖储物贵妃榻',materialSummary:'深灰织物、泡棉、木框与钢制伸缩机构',
    difficulty:'进阶',estimatedMinutes:75,swatchHex:'#595E63',tagline:'右侧掀盖收纳寝具，双座下方的带轮床架沿轨道向前拉出。',
    floorRingRadius:1.54,defaultCameraPos:[2.62,2.03,3.51],defaultCameraTarget:[0,.32,0],
    heroCameraPos:[2.42,1.81,3.20],heroCameraTarget:[0,.32,0]});
  Object.assign(model.prepGuide!,{tools:[
    {id:'key',name:'内六角扳手',iconKind:'allen-key',required:true,workaround:'使用与连接栓内孔匹配的手动内六角扳手。'},
    {id:'mat',name:'干净软垫',iconKind:'panel-wide',required:false,workaround:'展开包装纸板，保护软包面和地板。'},
  ],floorSpace:'约 5 × 7 m',people:'2 人配合',unpackCameraPos:[0,10.2,3.75],unpackCameraTarget:[0,0,.35]});
  return model;
}
