import * as THREE from 'three';
import { createRoundedRectShape } from '../three/materials';
import { cylinder, extrude, steel, stoolAssembly, zero, type Surface } from './kyrre';
import type { BuildInteractionKind, PartSpec, Vec3 } from '../types/furniture';

type Finish = Surface[1];
const quarter = Math.PI / 2;

function panel(w: number, d: number, h: number, radius: number) {
  return extrude(createRoundedRectShape(w, d, radius), h - .002, .001).rotateX(-quarter);
}

function bar(a: Vec3, b: Vec3, geometry: THREE.BufferGeometry) {
  const start = new THREE.Vector3(...a);
  const end = new THREE.Vector3(...b);
  const axis = end.clone().sub(start);
  return geometry.scale(1, axis.length(), 1)
    .applyQuaternion(new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), axis.normalize()))
    .translate(...start.lerp(end, .5).toArray());
}

const kit = stoolAssembly('gunde-set', .74);
const black: Finish = [0x333536, true];
const plastic: Finish = [0x383939];
const rubber: Finish = [0x252525];

const top = kit.piece('top','A','卷边方桌面','panel','67 × 67 cm','粉末涂层钢','step-top',
  [0,.732,0],zero,[0,.22,0],[0,.009,-.42],zero,() => {
    const skins: Surface[] = [[panel(.668,.668,.007,.011).translate(0,.0045,0), black]];
    for (const s of [-1,1]) {
      skins.push([new THREE.BoxGeometry(.65,.015,.005).translate(0,-.006,s*.33), black],
        [new THREE.BoxGeometry(.005,.015,.65).translate(s*.33,-.006,0), black]);
    }
    return skins;
  });

const legs: PartSpec[] = [], bolts: PartSpec[] = [];
for (const [i,s] of [-1,1].entries()) {
  legs.push(kit.piece('trestle-'+i,'B','焊接门形桌架','frame','58 × 72 cm','黑色涂层钢','leg',
    [s*.285,.36,0],zero,[s*.18,-.06,0],[s*.73,.017,-.45],[0,0,quarter],() => {
      const frame: Surface[] = [];
      for (const z of [-.285,.285]) {
        frame.push([new THREE.BoxGeometry(.022,.708,.022).translate(0,0,z),black],
          [new THREE.BoxGeometry(.023,.008,.023).translate(0,-.356,z),rubber]);
      }
      frame.push([new THREE.BoxGeometry(.024,.026,.59).translate(0,.348,0),black]);
      return frame;
    }));
  for (const [j,z] of [-.23,.23].entries()) {
    bolts.push(kit.piece('bolt-'+i+j,'C','桌架连接螺栓','hardware','M6 × 22 mm','镀锌钢','screw',
      [s*.285,.716,z],zero,[s*.05,-.12,Math.sign(z)*.07],
      [-.16+(2*i+j)*.045,.01,.10],[quarter,0,0],() => [
        [cylinder(.003,.022),steel],[cylinder(.0055,.004,6).translate(0,-.012,0),steel],
      ]));
  }
}

const frames: PartSpec[][] = [[],[]], seats: PartSpec[] = [], pivots: PartSpec[][] = [[],[]];
for (const [side,s] of [-1,1].entries()) {
  const x = s*.60;
  for (const [i,dir] of [-1,1].entries()) {
    const span = i ? .142 : .162;
    frames[side].push(kit.piece('stool-frame-'+side+i,i?'E':'D',i?'内折凳架':'外折凳架','frame',
      i?'29 × 46 cm':'33 × 46 cm','黑色涂层钢','frame-left',[x,.215,0],zero,
      [s*(.12+i*.09),-.05,dir*.13],[s*(.37+.43*i),.014,.48],
      [Math.atan2(.207,.153*dir),0,0],() => {
        const surfaces: Surface[] = [];
        for (const k of [-1,1]) {
          const foot: Vec3 = [k*span,-.207,-dir*.153], shoulder: Vec3 = [k*span,.207,dir*.153];
          surfaces.push([bar(foot,shoulder,cylinder(.008,1)),black],
            [bar(foot,[foot[0],-.188,-dir*.139],cylinder(.0097,1)),rubber]);
        }
        for (const t of [1,-.66]) {
          surfaces.push([cylinder(.008,span*2).rotateZ(quarter).translate(0,t*.207,dir*t*.153),black]);
        }
        return surfaces;
      }));
  }
  for (const [j,k] of [-1,1].entries()) {
    pivots[side].push(kit.piece('stool-pin-'+side+j,'F','折叠轴销','hardware','Ø 7 × 36 mm','镀锌钢','cam-lock',
      [x+k*.152,.215,0],zero,[k*.09,.04,.05],[s*(.45+.08*j),.007,.85],zero,() => [
        [cylinder(.0035,.035).rotateZ(quarter),steel],
        [cylinder(.006,.0028).rotateZ(quarter).translate(k*.017,0,0),steel],
      ]));
  }
  seats.push(kit.piece('seat-'+side,'G','圆角塑料凳面','panel','34 × 34 cm','模压塑料','step-top',
    [x,.44,0],zero,[s*.09,.18,0],[s*.58,.016,1.09],zero,() => {
      const outline = createRoundedRectShape(.338,.338,.033);
      outline.holes.push(new THREE.Path(createRoundedRectShape(.088,.018,.009).getPoints(16)));
      const surfaces: Surface[] = [[extrude(outline,.014,.002).rotateX(-quarter),plastic]];
      for (const z of [-.153,.153]) {
        surfaces.push([panel(.23,.023,.011,.005).translate(0,-.013,z),plastic]);
      }
      return surfaces;
    }));
}

function install(title: string, members: PartSpec[], action: BuildInteractionKind, detail: string,
  undo: string, caution: string, focus: Vec3 = members[0].assembledPos, calloutPositions?: Record<string, Vec3>) {
  const index = kit.step(title, detail, undo, detail, members, false, {
    hardwareBadge: {
        iconKind: members[0].iconKind!, count: members.length,
        label: members[0].name,
    },
    loupe: {kind: action === 'click-latch' ? 'cam-lock' : 'shelf-pin', anchorPos: focus, caption: detail},
    caution: {icon: 'align', text: caution},
    calloutPositions, cameraTarget: focus,
    cameraPos: [focus[0] + .85, focus[1] + .66, focus[2] + 1.3],
  });
  kit.task(index, title, members, action);
}

install('定位左右桌架',legs, 'snap',
    '两道上横梁平行，脚塞朝下。',
    '分别抬走两道桌架。',
    '扶住两架上缘，防止倾倒。');
install('放上方桌面',[top], 'snap',
    '让卷边扣住两道上横梁。',
    '托住对边提起桌面。',
    '手指避开卷边与横梁间隙。');
install('固定桌架螺栓',bolts, 'screw',
    '从横梁下方向上锁紧四个连接点。',
    '托住桌面，逐个退出连接螺栓。',
    '交替收紧两侧螺栓。');
for (const [i,label] of ['左','右'].entries()) {
  install('展开'+label+'凳管架',frames[i], 'snap',
    '窄架收入宽架内，两侧轴孔对齐。',
    '分开内外管架。',
    '握住横管，避开交叉点。', frames[i][0].assembledPos, {
      D: [frames[i][0].assembledPos[0] - .10, .422, -.153],
      E: [frames[i][1].assembledPos[0] + .10, .422, .153],
    });
  install('连接'+label+'凳轴销',pivots[i], 'click-latch',
    '轴销沿侧面穿过两层管壁。',
    '支撑两架后沿轴线抽出销。',
    '日常折叠保留轴销。');
  install('扣上'+label+'凳座面',[seats[i]], 'click-latch',
    '将底部支座落到两根横管上。',
    '托住座面，从横管上抬起。',
    '确认两道横管均已承托座面。');
}

export const gundeSetModel = kit.finish({
  id:'ikea-99564774',
  series:'GUNDE / GUNDE',
  cnName:'冈德尔 / 冈德尔 桌子和2个凳子',
  articleNumber:'995.647.74',category:'table',categoryLabel:'桌凳组合',
  dimensions:'67 × 67 × 74 cm',
  subtitle:'黑钢方桌与一对折叠凳',materialSummary:'粉末涂层钢、模压塑料、橡胶',
  difficulty:'轻松',estimatedMinutes:18,tagline:'窄边方桌两旁，各有一只交叉管架小凳。',
  swatchHex:'#383A3B',
  floorRingRadius:.98,
  defaultCameraPos:[1.26,1.32,2.42],defaultCameraTarget:[0,.36,0],
  heroCameraPos:[1.15,1.2,2.34],heroCameraTarget:[0,.35,0],
});
Object.assign(gundeSetModel.prepGuide!, {
  floorSpace:'约 2.5 × 2.5 m 的平整地面',unpackCameraPos:[0,4.3,1.6],unpackCameraTarget:[0,0,.2],
  tools:[{id:'spanner',name:'小扳手',iconKind:'wrench',required:true,workaround:'选择与六角螺栓头吻合的套筒。'}],
});
