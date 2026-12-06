import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { createRoundedRectShape, finalizeBuiltPart } from '../three/materials';
import { cylinder, socketScrew, stoolAssembly, zero, type Surface } from './kyrre';
import { focus } from './basingenStep';
import type { BuildInteractionKind, FurnitureModelDefinition as FurnitureAssembly, PartSpec, Vec3 } from '../types/furniture';

const black: Surface[1] = [0x313235, true], birch: Surface[1] = [0xe4c69d], socket: Surface[1] = [0x414242];
const sides = [-1, 1] as const;
const hingeY = .314, hingeZ = -.124, angle = 1.078, halfDepth = .604;
function section(w: number, h: number, d: number, x = 0, y = 0, z = 0) {
  return new RoundedBoxGeometry(w, h, d, 2, Math.min(.004, w / 4, h / 4, d / 4)).translate(x, y, z);
}
function rod(from: Vec3, to: Vec3, r: number) {
  const a = new THREE.Vector3(...from), b = new THREE.Vector3(...to), v = b.clone().sub(a);
  return cylinder(r, v.length(), 28).applyQuaternion(new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), v.normalize()))
    .translate((a.x + b.x) / 2, (a.y + b.y) / 2, (a.z + b.z) / 2);
}
function deckPos(back: boolean, normal: number, t = halfDepth / 2): Vec3 {
  return back ? [0, hingeY + Math.sin(angle) * t + Math.cos(angle) * normal, hingeZ - Math.cos(angle) * t + Math.sin(angle) * normal]
    : [0, hingeY + normal, hingeZ + t];
}
function fabricPart(id: string, w: number, h: number, d: number, pillow: boolean, back = false) {
  const geometry = pillow ? new THREE.SphereGeometry(1, 56, 32) : new RoundedBoxGeometry(w, h, d, 7, .041);
  const p = geometry.attributes.position, uv = geometry.attributes.uv;
  if (pillow) {
    // A superellipsoid retains the pinched edges of a stuffed rectangular pillow.
    const puff = (v: number, n: number) => Math.sign(v) * Math.abs(v) ** n;
    for (let i = 0; i < p.count; i++) {
      const x = puff(p.getX(i), .40), y = puff(p.getY(i), .44), z = puff(p.getZ(i), .65);
      const tuck = .91 + .09 * Math.cos(9 * x) * Math.abs(y) ** 6;
      p.setXYZ(i, x * w / 2, y * h / 2, z * d / 2 * tuck);
      uv.setXY(i, x * w / 2, y * h / 2);
    }
  } else {
    for (let i = 0; i < p.count; i++) {
      const x = p.getX(i), y = p.getY(i), z = p.getZ(i);
      // Miter the adjoining mattress edges at half the fold angle; the two covers
      // meet along a common plane without occupying each other's volume.
      const near = THREE.MathUtils.clamp(.5 + (back ? 1 : -1) * z / d, 0, 1);
      const trim = (.089 + y) * Math.tan(angle / 2) * near ** 4;
      p.setZ(i, z + (back ? -trim : trim));
      uv.setXY(i, x, z + .45 * y);
    }
  }
  geometry.computeVertexNormals();
  const data = new Uint8Array(64 * 64 * 4);
  for (let y = 0; y < 64; y++)for (let x = 0; x < 64; x++) {
    const weave = (Math.floor(x / 3) + Math.floor(y / 3)) % 2 === 0 ? x : y;
    const stripe = pillow && x % 64 < 12 ? 20 : 0;
    const tone = 248 - stripe - (weave % 3) * 6;
    data.set([tone, tone, tone, 255], 4 * (y * 64 + x));
  }
  const map = new THREE.DataTexture(data, 64, 64); map.wrapS = map.wrapT = THREE.RepeatWrapping;
  map.repeat.set(pillow ? 18 : 35, 35); map.generateMipmaps = true; map.magFilter = THREE.LinearFilter; map.minFilter = THREE.LinearMipmapLinearFilter;
  map.colorSpace = THREE.SRGBColorSpace; map.needsUpdate = true;
  const mat = new THREE.MeshStandardMaterial({ color: 0x84888c, map, roughness: .98 });
  const group = new THREE.Group(), meshes: THREE.Mesh[] = [new THREE.Mesh(geometry, mat)];
  const thread = new THREE.MeshStandardMaterial({ color: 0x73777b, roughness: .99 });
  const outline = createRoundedRectShape(w - .008, (pillow ? h : d) - .008, pillow ? .055 : .043).getPoints(12);
  if (outline[0].distanceToSquared(outline[outline.length - 1]) < 1e-10) outline.pop();
  // The mattress sides have two seams; each loose back cushion has a single edge seam.
  if (!pillow) for (const side of sides) {
    const seamY = side * (h / 2 - .036);
    const pts = outline.map(v => {
      const near = THREE.MathUtils.clamp(.5 + (back ? 1 : -1) * v.y / d, 0, 1);
      return new THREE.Vector3(v.x, seamY, v.y + (back ? -1 : 1) * (.089 + seamY) * Math.tan(angle / 2) * near ** 4);
    });
    const curve = new THREE.CurvePath<THREE.Vector3>();
    pts.forEach((v, i) => curve.add(new THREE.LineCurve3(v, pts[(i + 1) % pts.length])));
    meshes.push(new THREE.Mesh(new THREE.TubeGeometry(curve, 220, .0016, 7, true), thread.clone()));
  }
  if (pillow) {
    const edge = Array.from({ length: 80 }, (_, i) => {
      const a = i * Math.PI / 40, c = Math.cos(a), s = Math.sin(a);
      return new THREE.Vector3(Math.sign(c) * Math.abs(c) ** .40 * w * .5, Math.sign(s) * Math.abs(s) ** .44 * h * .5, 0);
    });
    meshes.push(new THREE.Mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(edge, true), 120, .0015, 7, true), thread.clone()));
  }
  for (const m of meshes) { m.castShadow = m.receiveShadow = true; group.add(m); }
  const edge = new THREE.LineSegments(new THREE.EdgesGeometry(geometry, 42), new THREE.LineBasicMaterial({ color: 0x54575b, transparent: true, opacity: .24 }));
  group.add(edge); return finalizeBuiltPart(id, { group, meshes, edges: [edge] }, false);
}
export function buildNyhamn(): FurnitureAssembly {
  const kit = stoolAssembly('nyhamn', .90), runners: PartSpec[] = [], bridges: PartSpec[] = [], hinges: PartSpec[] = [], pinBolts: PartSpec[] = [];
  const pans: PartSpec[] = [], slats: PartSpec[] = [], mattresses: PartSpec[] = [], pillows: PartSpec[] = [];
  for (const [i, side] of sides.entries()) {
    runners.push(kit.piece('foot-frame-' + i, 'A', '黑钢管侧支架', 'frame', '约 96 × 31 cm', '黑色涂层钢', 'frame-left',
      [side * .934, .154, 0], zero, [side * .28, -.08, 0], [side * 1.45, .026, -.70], [0, 0, Math.PI / 2], () => {
        const s: Surface[] = [];
        for (const end of sides) {
          s.push([rod([0, -.147, end * .458], [0, .125, end * .345], .018), black],
            [section(.041, .011, .048, 0, -.1485, end * .461), socket],
            [section(.051, .027, .067, 0, .122, end * .345), black]);
        }
        s.push([rod([0, .121, -.355], [0, .121, .355], .017), black]);
        return s;
      }));
    const hinge = kit.piece('ratchet-' + i, 'C', '折叠棘轮铰链', 'hardware', '带限位销的双耳铰板', '镀锌钢、涂层钢', 'cam-lock',
      [side * .934, hingeY, hingeZ], zero, [side * .31, .105, -.14], [side * .26, .040, -1.19], zero, () => {
        const s: Surface[] = [];
        for (const wall of sides) {
          const plate = new THREE.Shape(); plate.moveTo(-.067, -.034); plate.lineTo(.059, -.040);
          plate.quadraticCurveTo(.085, -.015, .052, .018); plate.lineTo(-.016, .055); plate.quadraticCurveTo(-.050, .066, -.067, .019); plate.closePath();
          plate.holes.push(new THREE.Path().absarc(0, 0, .006, 0, Math.PI * 2, true));
          const g = new THREE.ExtrudeGeometry(plate, { depth: .004, bevelEnabled: false, curveSegments: 12 }).rotateY(Math.PI / 2).translate(wall * .011, 0, 0);
          s.push([g, black]);
        }
        for (let n = 0; n < 7; n++) {
          const a = .25 + n * .245;
          s.push([section(.013, .006, .009, 0, .035 * Math.sin(a), .035 * Math.cos(a)), black]);
        }
        s.push([rod([-.015, -.015, -.033], [.015, -.015, -.033], .005), socket]); return s;
      });
    hinges.push(hinge);
    const pin = kit.piece('pivot-' + i, 'D', '转轴螺栓', 'hardware', '内六角轴栓', '镀锌钢', 'screw',
      [side * .962, hingeY, hingeZ], [0, 0, side * Math.PI / 2], [side * .40, .08, -.14], [side * .43, .008, -1.19], [Math.PI / 2, 0, 0], id => socketScrew(id, .052));
    pin.screwAxis = 'x'; pinBolts.push(pin);
    bridges.push(kit.piece('tie-' + i, 'B', '底架横管', 'rail', '宽度方向连接管', '涂层钢', 'rail-hole',
      [0, .275, side * .345], zero, [0, -.14, side * .14], [0, .024, -1.75 + i * .12], zero, () => [
        [rod([-.934, 0, 0], [.934, 0, 0], .015), black],
        ...sides.map((k): Surface => [section(.067, .007, .045, k * .900, -.011, 0), black])]));
  }
  for (const [i, back] of [false, true].entries()) {
    const rotation: Vec3 = [back ? angle : 0, 0, 0];
    pans.push(kit.piece('deck-' + i, back ? 'F' : 'E', back ? '靠背折叠管框' : '座面折叠管框', 'frame', '200 × 60 cm', '黑色涂层钢', 'frame',
      deckPos(back, 0), rotation, [0, .10, back ? -.26 : .26], [0, .019, -.71 + i * .77], zero, () => {
        const s: Surface[] = [];
        for (const end of sides) s.push([rod([-.979, 0, end * .284], [.979, 0, end * .284], .015), black],
          [rod([end * .979, 0, -.284], [end * .979, 0, .284], .016), black]);
        return s;
      }));
    slats.push(kit.piece('lath-pack-' + i, 'G', '弯曲桦木排骨条组', 'panel', '每组 18 条，双端卡座', '层压桦木、弹性卡座', 'rail-hole',
      deckPos(back, .016), rotation, [0, .17, back ? -.34 : .34], [0, .025, 1.02 + i * .67], zero, () => {
        const s: Surface[] = [];
        for (let k = 0; k < 18; k++) {
          const x = (k - 8.5) * .107;
          const elev = new THREE.Shape();
          elev.moveTo(-.280, 0); elev.quadraticCurveTo(0, .030, .280, 0); elev.lineTo(.280, -.008);
          elev.quadraticCurveTo(0, .022, -.280, -.008); elev.closePath();
          const lamella = new THREE.ExtrudeGeometry(elev, { depth: .058, bevelEnabled: true, bevelThickness: .0006, bevelSize: .0006, bevelSegments: 2, curveSegments: 14 })
            .translate(0, 0, -.029).rotateY(-Math.PI / 2).translate(x, 0, 0);
          s.push([lamella, birch]);
          for (const end of sides) s.push([section(.063, .013, .030, x, -.003, end * .275), socket]);
        }
        return s;
      }));
    const m = kit.piece('mattress-' + i, back ? 'J' : 'H', back ? '后折床垫' : '前折床垫', 'panel', '200 × 60 × 12 cm', '织物、弹簧芯与泡沫', 'panel-wide',
      deckPos(back, .089), rotation, [0, .26, back ? -.42 : .38], [0, .061, 2.40 + i * .68], zero, id => fabricPart(id, 2, .120, .599, false, back));
    mattresses.push(m);
  }
  for (let i = 0; i < 3; i++) {
    const x = (i - 1) * .651;
    pillows.push(kit.piece('pillow-' + i, 'K', '宽条纹大靠枕', 'panel', '64 × 39 cm', '织物与纤维填充', 'panel',
      [x, .649, -.071], [-.36, 0, 0], [x * .22, .38, .15], [x, .079, 3.78], [Math.PI / 2, 0, 0], id => fabricPart(id, .642, .395, .146, true)));
  }
  function step(title: string, instruction: string, reverse: string, detail: string, parts: PartSpec[], interaction: BuildInteractionKind) {
    const p = parts[0], s = kit.step(title, instruction, reverse, detail, parts, false, {
      ...focus(p, parts.length, detail, instruction,
        interaction === 'screw' ? 'cam-bolt' : interaction === 'click-latch' ? 'cam-lock' : 'shelf-pin'), usesAllenKey: interaction === 'screw',
      cameraPos: [2.67, 1.57, 2.88], cameraTarget: [0, .44, 0]
    }); kit.task(s, title, parts, interaction);
  }
  step('竖起两端底架', '扶稳左右钢架，让四只管脚平稳着地。', '分别收起侧支架。', '支承座朝向中间。', runners, 'snap');
  step('安装前后横管', '从一端开始对齐横管，保持两侧间距一致。', '先托稳两端再退出横管。', '横管沿宽度方向联系两端侧架。', bridges, 'slide-track');
  step('对准两侧折叠关节', '将棘轮铰板放在侧架中部，转轴保持同轴。', '托住钢架再分离铰板。', '两侧限位齿朝向一致。', hinges, 'snap');
  step('接入前半座框', '将座框后边对准转轴，两边对称落稳。', '从轴位取下前框。', '座框平放时前边压在横管上。', [pans[0]], 'snap');
  step('接入后半靠背框', '两人托住靠背框，在铰链旁同步就位。', '双手托稳钢框并从两侧移开。', '后框外露钢管向后倾斜。', [pans[1]], 'snap');
  step('锁紧转轴', '装入轴栓并拧紧，空载检查左右限位能同步咬合。', '支承靠背后旋出轴栓。', '螺栓穿过双耳铰板。', pinBolts, 'screw');
  for (const [i, p] of slats.entries()) step('装上' + (i ? '靠背' : '座面') + '排骨条', '先让两端卡座进入框管，再按顺序检查各木条。',
    '托住排骨条，逐端分离卡座。', '弯木凸面朝向床垫。', [p], 'click-latch');
  // Display the unloaded frame fully open before placing the three loose pillows.
  // The frame, slats and rear mattress rotate together about the same transverse axle.
  const backSet = [pans[1], slats[1]], foldNormals = [0, .016];
  const unfolded = Object.fromEntries(backSet.map((p, i) => [p.id, {
    pos: [0, hingeY + foldNormals[i], hingeZ - halfDepth / 2] as Vec3, rot: zero,
  }]));
  kit.step('查看折平床架', '在空载时观察折平状态，前后两排桦木条共同承托床垫。',
    '两人托住后框，抬起至左右关节同时锁定。', '两侧桦木排骨条展开后处于同一高度。',
    backSet, false, {
      ...focus(hinges[1], 2, '左右转轴保持同轴', '转动时手指远离棘轮关节。', 'cam-lock'),
    partOverrides: unfolded, callouts: [{
      id: 'flat-deck', text: 'F', sub: '展开的靠背床架',
      pos: unfolded[pans[1].id].pos, partIds: backSet.map(p => p.id)
    }],
    cameraPos: [2.38, 1.96, 3.02], cameraTarget: [0, .34, -.11],
  }, true);
  for (const [i, p] of mattresses.entries()) step('铺好' + (i ? '后折' : '前折') + '床垫', '沿着钢框边缘就位，给中间折缝留出活动空间。',
    '从外缘托起床垫。', '滚边顺直，折缝对准框架转轴。', [p], 'snap');
  step('靠齐三只大靠枕', '沿座面后缘并排放置靠枕，保持松软填充自然展开。', '抱起靠枕后再操作折叠机构。',
    '下沿由座面支承，条纹方向一致。', pillows, 'snap');
  const result = kit.finish({
    id: 'nyhamn', series: 'NYHAMN', cnName: '尼哈曼 三人折叠沙发床', articleNumber: '993.063.70', category: 'sofa', categoryLabel: '三人折叠沙发床',
    dimensions: '200 × 97 × 90 cm', subtitle: '折叠钢管床架与弯曲桦木排骨架', materialSummary: '涂层钢、层压桦木、织物与袋装弹簧', difficulty: '适中',
    estimatedMinutes: 40, tagline: '灰色厚床垫沿中央缝折起，两片黑钢框由两侧棘轮共同限位。', swatchHex: '#84888C', floorRingRadius: 1.28,
    defaultCameraPos: [2.58, 1.62, 3.05], defaultCameraTarget: [0, .41, 0], heroCameraPos: [2.34, 1.30, 2.91], heroCameraTarget: [0, .42, 0]
  });
  const prep = result.prepGuide!; prep.people = '2 人'; prep.floorSpace = '约 4 × 6 m 的平整地面'; prep.unpackCameraPos = [0, 7.80, 3.70]; prep.unpackCameraTarget = [0, .10, 1.0];
  prep.tools[1].workaround = '可将包装纸箱摊在钢架与织物下方。'; return result;
}
