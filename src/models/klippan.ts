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

const red:Finish=[0xb63e36], thread:Finish=[0x99342f], foam:Finish=[0xe2cfae];
const chrome:Finish=[0xc3c7cb,true], webbing:Finish=[0x6a6459];

function jacket(w:number,h:number,d:number,r:number,at:Vec3):Surface {
  // Open underside lets the fitted cover pass over the padded timber frame.
  const rounded=new RoundedBoxGeometry(w,h,d,5,r);
  const pos=rounded.getAttribute('position');
  const indices:number[]=[];
  for(let i=0;i<pos.count;i+=3){
    if([i,i+1,i+2].every(k=>pos.getY(k)<-h/2+.0002))continue;
    indices.push(i,i+1,i+2);
  }
  rounded.setIndex(indices);
  return [rounded.translate(...at),red];
}

export function buildKlippan(): FurnitureAssembly {
  const kit=stoolAssembly('klippan',.66);
  const piece=kit.piece;
  const base=piece('seat-frame','A','承重座框','frame','177 × 85 cm','实木与胶合板','frame-left',
    [0,.204,0],zero,[0,-.11,.13],[-.91,.087,-1.55],zero,()=>{
      const out:Surface[]=[];
      for(const s of [-1,1]){
        out.push(block(1.696,.146,.040,wood,[0,0,s*.397]),
          block(.04,.146,.833,wood,[s*.868,0,0]));
        for(const z of [-.322,.322]){
          out.push(block(.138,.028,.136,wood,[s*.79,-.060,z]),
            block(.039,.114,.118,wood,[s*.830,.010,z]));
        }
      }
      for(const x of [-.48,0,.48])out.push(block(.037,.095,.759,wood,[x,-.015,0]));
      return out;
    });
  const suspension=piece('suspension','B','弹性座带与扣片','frame','149 × 70 cm','弹性织带、镀锌钢','rail-pair',
    [0,.277,.022],zero,[0,.16,.12],[.93,.010,-1.55],zero,()=>{
      const out:Surface[]=[];
      for(let i=0;i<13;i++){
        const x=-.702+i*.117;
        out.push(block(.059,.005,.782,webbing,[x,0,-.01]));
        for(const s of [-1,1])out.push(block(.063,.009,.024,steel,[x,0,-.012+s*.381]));
      }
      for(const z of [-.235,-.07,.095,.26])out.push(block(1.717,.003,.044,webbing,[0,-.004,z]));
      return out;
    });
  const backFrame=piece('back-frame','C','胶合板靠背骨架','frame','150 × 50 cm','实木与胶合板','back-panel',
    [0,.400,-.349],zero,[0,.13,-.24],[-.90,.041,-.57],[quarter,0,0],()=>{
      const out:Surface[]=[];
      for(const s of [-1,1]){
        out.push(block(1.49,.043,.055,wood,[0,s*.219,0]));
      }
      for(let i=0;i<8;i++)out.push(block(.043,.403,.048,wood,[-.721+i*.206,0,0]));
      out.push(block(1.488,.47,.008,wood,[0,0,-.032]));
      return out;
    });
  const sideFrames:PartSpec[]=[], armPads:PartSpec[]=[], bolts:PartSpec[]=[], legs:PartSpec[]=[], plates:PartSpec[]=[];
  for(const [i,s] of [-1,1].entries()){
    sideFrames.push(piece('arm-frame-'+i,'D','扶手内框','frame','83 × 49 cm','实木与胶合板','frame-left',
      [s*.817,.395,0],zero,[s*.21,.03,0],[.56+i*.68,.049,-.55],[0,0,quarter],()=>{
        const out:Surface[]=[];
        for(const z of [-.37,0,.37])out.push(block(.060,.383,.037,wood,[0,0,z]));
        for(const y of [-.215,.215])out.push(block(.060,.048,.808,wood,[0,y,0]));
        out.push(block(.008,.471,.797,wood,[s*.035,0,0]));
        return out;
      }));
    armPads.push(piece('arm-pad-'+i,'G','扶手泡棉衬层','panel','14 × 53 × 87 cm','泡棉','panel-tall',
      [s*.82,.389,0],zero,[s*.25,.14,.05],[-1.28+i*.66,.078,.27],[0,0,quarter],()=>{
        const out:Surface[]=[
          block(.146,.022,.868,foam,[0,.255,0],.009),
          block(.021,.50,.860,foam,[-s*.060,-.003,0],.008),
          block(.024,.50,.860,foam,[s*.059,-.003,0],.008),
        ];
        for(const z of [-.418,.418])out.push(block(.099,.494,.025,foam,[0,-.003,z],.01));
        return out;
      }));
    for(const [j,z] of [-.327,.328].entries()){
      const bolt=piece('side-bolt-'+i+j,'E','框体内六角连接栓','hardware','M8 × 70 mm','镀锌钢','screw',
        [s*.785,.232,z],[0,0,-s*quarter],[s*.19,-.04,0],
        [.52+(2*i+j)*.105,.010,.25],[quarter,0,0],id=>socketScrew(id,.070));
      bolt.screwAxis='x';bolts.push(bolt);
      plates.push(piece('leg-socket-'+i+j,'I','腿座与螺母','hardware','68 × 64 mm','钢','cam-lock',
        [s*.796,.125,z],zero,[s*.09,-.13,Math.sign(z)*.10],
        [.46+(2*i+j)*.104,.011,.47],zero,()=>{
          const out:Surface[]=[block(.068,.008,.064,steel),[cylinder(.012,.012,6).translate(0,.006,0),steel]];
          for(const k of [-1,1])for(const m of [-1,1]){
            out.push([cylinder(.0045,.002).translate(k*.023,-.004,m*.021),iron]);
          }
          return out;
        }));
      const end=Math.sign(z);
      legs.push(piece('chrome-leg-'+i+j,'J','斜切镀铬圆脚','leg','Ø 37 × 125 mm','镀铬钢','leg',
        [s*.796,0,z],zero,[s*.13,-.22,end*.09],[-.25+(2*i+j)*.12,.024,.60],[quarter,0,0],()=>{
          // Shear the tube rather than tilt it, keeping the cut faces parallel to the floor.
          const shell=new THREE.CylinderGeometry(.0185,.0185,.117,40).translate(0,.0625,0);
          const pos=shell.getAttribute('position');
          for(let n=0;n<pos.count;n++){
            const t=1-pos.getY(n)/.121;
            pos.setXYZ(n,pos.getX(n)+s*.016*t,pos.getY(n),pos.getZ(n)+end*.009*t);
          }
          shell.computeVertexNormals();
          return [[shell,chrome],[cylinder(.0175,.004).translate(s*.016,.002,end*.009),rubber],
            [cylinder(.005,.020).translate(0,.130,0),steel]];
        }));
    }
  }
  const backPad=piece('back-pad','F','靠背泡棉衬层','panel','149 × 52 cm','泡棉','back-panel',
    [0,.395,-.344],zero,[0,.18,-.16],[.43,.086,1.13],[quarter,0,0],()=>[
      block(1.487,.493,.045,foam,[0,.002,.054],.019),
      block(1.487,.493,.040,foam,[0,.002,-.066],.018),
      block(1.487,.014,.158,foam,[0,.250,-.005],.006),
    ]);
  const seatPad=piece('seat-pad','H','通长座芯','panel','149 × 69 cm','高弹泡棉','step-top',
    [0,.333,.081],zero,[0,.24,.16],[-.95,.055,1.93],zero,()=>[
      block(1.487,.105,.697,foam,zero,.025)]);
  const cover=piece('slipcover','K','一体式可拆洗沙发套','panel','180 × 88 cm','赤陶红织物','panel-wide',
    [0,.387,0],zero,[0,.48,.10],[.93,.265,2.12],zero,()=>{
      const out:Surface[]=[
        jacket(1.496,.117,.711,.032,[0,-.052,.081]),
        jacket(1.503,.532,.169,.028,[0,.007,-.355]),
        block(1.498,.17,.012,red,[0,-.183,.433],.004),
      ];
      for(const s of [-1,1]){
        out.push(jacket(.151,.54,.88,.023,[s*.8245,.003,0]));
        const [g,f]=welt(.146,.875,.021,.261,thread);
        out.push([g.translate(s*.8245,0,0),f]);
        out.push(cord([[s*.751,.248,.422],[s*.751,.105,.435],[s*.751,-.099,.436],[s*.751,-.25,.431]],.0015,thread));
      }
      const [rim,finish]=welt(1.49,.706,.03,-.046,thread);
      out.push([rim.translate(0,0,.081),finish]);
      out.push(cord([[-.74,-.255,.438],[0,-.255,.438],[.74,-.255,.438]],.0015,thread));
      return out;
    });
  const retainers:PartSpec[]=[];
  for(const [i,x] of [-.52,.52].entries()){
    retainers.push(piece('cover-tab-'+i,'L','套底固定带','hardware','宽 32 mm','钩环织带','foot',
      [x,.132,.38],zero,[0,-.10,.12],[.87+i*.13,.006,.66],zero,()=>[
        block(.032,.004,.099,rubber),block(.030,.002,.037,webbing,[0,.003,-.023])]));
  }

  function stage(title:string, members:PartSpec[], action:BuildInteractionKind, detail:string, undo:string,
    caution:string, focus:Vec3=members[0].assembledPos, overrides?:StepSpec['partOverrides']) {
    const first=members[0];
    const index=kit.step(title,detail,undo,detail,members,false,{
      cameraPos:[focus[0]+1.75,focus[1]+1.18,focus[2]+2.45],cameraTarget:focus,
      hardwareBadge:{iconKind:first.iconKind!,count:members.length,label:first.name},
      loupe:{kind:action==='screw'?'cam-bolt':action==='click-latch'?'cam-lock':'shelf-pin',anchorPos:focus,caption:detail},
      caution:{icon:'align',text:caution},usesAllenKey:action==='screw' && members[0].category==='hardware',...(overrides ? {partOverrides:overrides} : {}),
    });
    kit.task(index,title,members,action);
  }

  stage('摆放木质座框',[base],'snap','长横档朝前，预留四角腿座位置。','托住两端抬离座框。','将木框平放在软垫上。');
  stage('铺展弹性座带',[suspension],'snap','两端扣片搭住前后横档。','托起座带两端扣片。','确认每条座带平直。');
  stage('接上靠背骨架',[backFrame],'snap','靠背的薄背板朝后。','托住上沿，向上解除接合。','扶稳靠背再安装侧框。');
  stage('装入两侧扶手骨架',sideFrames,'snap','两侧长方框沿座框外缘就位。','分别向两侧移开扶手内框。','侧框孔位先对齐。');
  stage('锁紧侧框螺栓',bolts,'screw','用内六角扳手交替拧紧前后连接点。','扶住扶手后退回螺栓。','先手动入牙。');
  stage('装入四角腿座',plates,'snap','螺母朝内，底板平贴安装块。','沿安装块底面取下腿座。','保持四只腿座平齐。');
  stage('旋入镀铬钢腿',legs,'screw','四脚的斜切端贴合腿座，脚垫同时着地。','托起座框，逐只旋下钢腿。','握住圆管旋紧。');
  stage('包上靠背衬层',[backPad],'snap','让泡棉两侧夹住靠背木框。','从上沿提起衬层。','保持上下边平直。');
  stage('套上扶手衬层',armPads,'snap','扶手泡棉罩住内框上沿和两侧。','从下沿松开后取出。','填平前角和后角。');
  stage('放下通长座芯',[seatPad],'snap','一块长座芯横跨弹性座带。','从前缘托起座芯。','泡棉前后缘应平顺。');
  stage('套上赤陶红外套',[cover],'snap','先套两侧扶手，再抚平靠背与座面转角。','从底边松开布套，逐角向上翻起。','对齐两端扶手上沿的缝线。');
  stage('收紧底边固定带',retainers,'click-latch','将套底两条固定带翻到座框下方压合。','从末端揭开固定带。','下沿保持平直后再压合。');
  const model=kit.finish({id:'klippan',series:'KLIPPAN',cnName:'克利帕 双人沙发',articleNumber:'090.106.16',
    category:'sofa',categoryLabel:'双人沙发',dimensions:'180 × 88 × 66 cm',subtitle:'方正低背与可拆洗沙发套',
    materialSummary:'实木、胶合板、弹性织带、泡棉、织物与镀铬钢',difficulty:'轻松',estimatedMinutes:25,
    swatchHex:'#B63E36',tagline:'一整幅赤陶红布套包住平齐的靠背与扶手，四只镀铬圆脚托起方正座框。',
    floorRingRadius:1.13,defaultCameraPos:[1.90,1.36,2.57],defaultCameraTarget:[0,.33,0],
    heroCameraPos:[1.71,1.21,2.48],heroCameraTarget:[0,.33,0]});
  Object.assign(model.prepGuide!,{tools:[
    {id:'key',name:'内六角扳手',iconKind:'allen-key',required:true,workaround:'使用与连接栓内孔匹配的手动内六角扳手。'},
    {id:'mat',name:'干净软垫',iconKind:'panel-wide',required:false,workaround:'展开包装纸板，保护软包面和地板。'},
  ],floorSpace:'约 4 × 5 m',people:'2 人配合',unpackCameraPos:[0,8.4,3.33],unpackCameraTarget:[0,0,.20]});
  return model;
}
