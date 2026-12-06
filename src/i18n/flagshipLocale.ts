import type { FurnitureModelDefinition, PartSpec } from '../types/furniture';
import type { ModelLocalePatch, NonSourceLocale } from './types';

type Row = readonly [string, string, string, string, string];
const languages = ['en', 'ja', 'ko', 'de', 'sv'] as const;
const terms: Record<string, Row> = {
  top: ['Top panel', '天板', '상판', 'Oberplatte', 'Toppskiva'],
  bottom: ['Bottom panel', '底板', '밑판', 'Bodenplatte', 'Bottenskiva'],
  left: ['Left side panel', '左側板', '왼쪽 옆판', 'Linke Seitenwand', 'Vänster sidostycke'],
  right: ['Right side panel', '右側板', '오른쪽 옆판', 'Rechte Seitenwand', 'Höger sidostycke'],
  side: ['Side panel', '側板', '옆판', 'Seitenwand', 'Sidostycke'],
  partition: ['Vertical divider', '縦仕切り板', '세로 칸막이', 'Senkrechte Trennwand', 'Mellansida'],
  back: ['Sliding back panel', '差し込み式背板', '밀어 끼우는 뒤판', 'Einschiebbare Rückwand', 'Inskjutbart bakstycke'],
  cableBack: ['Back panel with cable opening', '配線穴付き背板', '전선 구멍이 있는 뒤판', 'Rückwand mit Kabelöffnung', 'Bakstycke med kabelhål'],
  cableTop: ['Top with cable recess', '配線用切り欠き付き天板', '전선 홈이 있는 상판', 'Oberplatte mit Kabelaussparung', 'Toppskiva med kabelurtag'],
  drawer: ['Drawer', '引き出し', '서랍', 'Schublade', 'Låda'],
  deep: ['Deep drawer', '深型引き出し', '깊은 서랍', 'Tiefe Schublade', 'Djup låda'],
  shallow: ['Shallow drawer', '浅型引き出し', '얕은 서랍', 'Flache Schublade', 'Grund låda'],
  foot: ['Adjustable foot', '調節脚', '높이 조절 발', 'Stellfuß', 'Ställfot'],
  footCap: ['Protective foot cap', '脚キャップ', '다리 보호 캡', 'Fußkappe', 'Fotplugg'],
  pad: ['Non-slip pad', '滑り止めパッド', '미끄럼 방지 패드', 'Rutschhemmendes Fußpolster', 'Halkskydd'],
  cam: ['Cam lock', 'カムロック', '캠락', 'Exzenterverbinder', 'Excenterlås'],
  dowel: ['Wooden dowel', '木ダボ', '목다보', 'Holzdübel', 'Träplugg'],
  hex: ['Hex socket screw', '六角穴付きねじ', '육각 소켓 나사', 'Innensechskantschraube', 'Insexskruv'],
  bolt: ['Frame bolt', 'フレーム用ボルト', '프레임 볼트', 'Rahmenbolzen', 'Rambult'],
  pin: ['Shelf pin', '棚ダボ', '선반 핀', 'Bodenträger', 'Hyllbärare'],
  wedge: ['Wedge pin', 'くさび形ダボ', '쐐기형 핀', 'Keildübel', 'Kilplugg'],
  screw: ['Fixing screw', '固定ねじ', '고정 나사', 'Befestigungsschraube', 'Fästskruv'],
  plinth: ['Plinth', '台輪', '걸레받이', 'Sockelleiste', 'Sockel'],
  upright: ['Upright', '支柱', '기둥', 'Stütze', 'Stolpe'],
  cross: ['Cross rail', '横桟', '가로대', 'Querstrebe', 'Tvärstag'],
  return: ['Side rail', '側桟', '측면 가로대', 'Seitliche Strebe', 'Sidostag'],
  shelf: ['Shelf', '棚板', '선반', 'Regalboden', 'Hyllplan'],
  frame: ['Side frame', '側枠', '옆틀', 'Seitenrahmen', 'Sidogavel'],
  step: ['Lower tread', '下段の踏み板', '아래 발판', 'Untere Stufe', 'Nedre steg'],
  topStep: ['Top tread with handhold', '手掛け穴付き上段踏み板', '손잡이 구멍이 있는 위 발판', 'Obere Stufe mit Griffloch', 'Övre steg med handtagshål'],
  stepBolt: ['Tread fixing bolt', '踏み板固定ボルト', '발판 고정 볼트', 'Stufenbolzen', 'Stegbult'],
  tabletop: ['Square tabletop', '正方形の天板', '정사각 상판', 'Quadratische Tischplatte', 'Kvadratisk bordsskiva'],
  hanger: ['Double-ended leg bolt', '両ねじボルト', '양끝 나사 볼트', 'Doppelgewindebolzen', 'Dubbelgängad skruv'],
  leg: ['Square leg', '角脚', '사각 다리', 'Vierkantbein', 'Fyrkantsben'],
  horizontal: ['Full-width divider', '通し棚板', '가로 칸막이', 'Durchgehender Zwischenboden', 'Genomgående mellanplan'],
  bent: ['Bentwood arm frame', '曲木のアームフレーム', '곡목 팔걸이 프레임', 'Armlehnenrahmen aus Schichtholz', 'Armstödsram i böjträ'],
  seat: ['One-piece seat and back frame', '座面・背もたれ一体フレーム', '좌판·등받이 일체형 프레임', 'Durchgehender Sitz- und Rückenrahmen', 'Sammanhängande sits- och ryggram'],
  cushion: ['Seat and back cushion', '座面・背もたれクッション', '좌판·등받이 쿠션', 'Sitz- und Rückenpolster', 'Sitt- och ryggdyna'],
  headrest: ['Headrest cushion', 'ヘッドレスト', '머리 받침 쿠션', 'Kopfpolster', 'Nackkudde'],
  gusset: ['Curved corner bracket', '湾曲した補強金具', '곡선 모서리 브래킷', 'Geschwungener Eckwinkel', 'Svängt vinkelbeslag'],
  mesh: ['Steel mesh shelf', 'スチールメッシュ棚', '철망 선반', 'Stahlgitterboden', 'Nätplan i stål'],
  glass: ['Frosted glass shelf', 'すりガラス棚板', '반투명 유리 선반', 'Mattierter Glasboden', 'Frostat glashyllplan'],
  glassPad: ['Glass shelf pad', 'ガラス棚用ゴム受け', '유리 선반 받침 패드', 'Glasauflage', 'Glasunderlägg'],
  bentBase: ['Bent wheel frame', 'キャスター台の曲げパイプ', '바퀴 받침 곡관', 'Gebogener Rollenrahmen', 'Böjd hjulram'],
  wheel: ['Swivel castor with fork', 'フォーク付き自在キャスター', '포크형 회전 바퀴', 'Lenkrolle mit Gabel', 'Länkhjul med gaffel'],
  basket: ['Steel basket', 'スチール製バスケット', '강철 바구니', 'Stahlkorb', 'Stålkorg'],
  clamp: ['Basket clamp bolt', 'バスケット固定ボルト', '바구니 고정 볼트', 'Klemmbolzen für Korb', 'Klämbult för korg'],
  cap: ['Top crosspiece', '上端のつなぎ材', '위 연결대', 'Oberer Verbindungssteg', 'Övre tvärslå'],
  inclined: ['Sloping front post', '傾斜した前支柱', '기울어진 앞 기둥', 'Schräge Vorderstütze', 'Lutande framstolpe'],
  straight: ['Vertical rear post', '垂直な後支柱', '수직 뒤 기둥', 'Senkrechte Hinterstütze', 'Lodrät bakstolpe'],
  fascia: ['Front fascia', '前縁材', '앞 마감대', 'Frontblende', 'Framlist'],
  runner: ['Runner', 'ガイドレール', '레일', 'Führungsschiene', 'Glidskena'],
  bin: ['Deep storage box', '深型収納ボックス', '깊은 수납 상자', 'Tiefe Aufbewahrungsbox', 'Djup förvaringsback'],
  tie: ['Ladder rung', '側枠の横桟', '사다리틀 가로대', 'Sprosse im Seitenrahmen', 'Gavelpinne'],
  diagonal: ['Diagonal brace', '背面の筋交い', '뒤쪽 대각 가새', 'Diagonale Rückstrebe', 'Diagonalt ryggstag'],
  hinge: ['Hinge plate', 'ヒンジ受け金具', '경첩 받침', 'Scharnierplatte', 'Gångjärnsplatta'],
  door: ['Felt door', 'フェルト扉', '펠트 문', 'Filztür', 'Filtdörr'],
  organizer: ['Divided felt tray', '仕切り付きフェルトトレー', '칸막이 펠트 트레이', 'Unterteilte Filzschale', 'Fackindelad filtbricka'],
  grip: ['Recessed grip rail', '手掛け用の桟', '손잡이 홈 가로대', 'Griffmuldenleiste', 'List till greppspår'],
  roller: ['Roller runner', 'ローラーレール', '롤러 레일', 'Rollenauszug', 'Rullskena'],
};
function termKey(p: PartSpec, model: string): string {
  const id = p.id.replace(new RegExp('^' + model + '-'), '');
  if (model === 'bekvam') {
    if (id === 'lower-step') return 'step';
    if (id === 'top-step') return 'topStep';
    if (id.startsWith('bolt')) return 'stepBolt';
    if (id.startsWith('side-frame')) return 'frame';
  }
  if (model === 'lack') return id === 'top' ? 'tabletop' : id.startsWith('bolt') ? 'hanger' : 'leg';
  if (model === 'poang') return id === 'left' || id === 'right' ? 'bent' : id === 'seat-frame' ? 'seat' : id === 'cushion' ? 'cushion' : id === 'headrest' ? 'headrest' : id.startsWith('bolt') ? 'bolt' : 'cross';
  if (model === 'raskog') return id.startsWith('frame') ? 'bentBase' : id.startsWith('caster') ? 'wheel' : id.startsWith('basket') ? 'basket' : 'clamp';
  if (model === 'lerberg' && id.startsWith('post')) return id.endsWith('-1') ? 'inclined' : 'straight';
  if (model === 'lerberg' && id.startsWith('foot')) return 'footCap';
  if (model === 'besta' && id.startsWith('wall')) return p.enName === 'Bay partition' ? 'partition' : 'side';
  if (model === 'besta' && id === 'back-1') return 'cableBack';
  if (model === 'besta' && id === 'top') return 'cableTop';
  if (model === 'trofast' && id.startsWith('upright')) return ['upright-0', 'upright-3'].includes(id) ? 'side' : 'partition';
  if (model === 'trofast' && id === 'kick-0') return 'cross';
  if (model === 'alex' && id.startsWith('drawer')) return p.enName.startsWith('Deep') ? 'deep' : 'shallow';
  if (model === 'alex' && id.startsWith('screw')) return 'cam';
  if (id === 'divider-horizontal') return 'horizontal';
  if (id.startsWith('divider')) return 'partition';
  if (id.startsWith('pin-')) return 'wedge';
  if (id.includes('dowel') || model === 'besta' && id.startsWith('peg-')) return 'dowel';
  if (id.startsWith('peg-') || id.startsWith('cabinet-peg')) return 'pin';
  if (id.includes('gusset-screw') || id.includes('frame-screw') || id.startsWith('screw')) return 'hex';
  if (id.includes('screw')) return 'screw';
  if (id === 'mesh-centre-stay') return 'cross';
  if (id === 'bottom-mesh' || id.startsWith('tray-')) return 'mesh';
  if (id.startsWith('glass-pad')) return 'glassPad';
  if (id.startsWith('wood-bottom')) return 'bottom';
  if (id.startsWith('wood-top')) return 'top';
  if (id.startsWith('walnut')) return p.name.includes('顶') ? 'top' : 'shelf';
  if (id.startsWith('pine-shelf') || id.startsWith('storage-rail')) return 'shelf';
  if (id.startsWith('felt-door')) return 'door';
  if (id === 'felt-organizer') return 'organizer';
  if (id.startsWith('ladder-tie')) return 'tie';
  if (id.startsWith('hinge-receiver')) return 'hinge';
  if (id.startsWith('grip-rail')) return 'grip';
  if (model === 'malm' && id.startsWith('rail-')) return 'roller';
  if (id.includes('rail') || id.startsWith('brace')) return 'cross';
  const prefix = id.split('-')[0];
  const aliases: Record<string, string> = { base: 'bottom', post: 'upright', column: 'upright', kick: 'plinth' };
  const key = aliases[prefix] ?? prefix;
  if (!terms[key]) throw new Error('Missing part term: ' + p.id);
  return key;
}

type Profile = { name: Row; finish: Row; materials: Row; tagline: Row };
const profiles: Record<string, Profile> = {
  bekvam: { name: ['Step stool', '踏み台', '스텝스툴', 'Tritthocker', 'Trapppall'], finish: ['Solid birch · two steps', 'バーチ無垢材・2段', '자작나무 원목 · 2단', 'Massive Birke · zwei Stufen', 'Massiv björk · två steg'], materials: ['Solid birch and galvanised bolts', 'バーチ無垢材、亜鉛めっきボルト', '자작나무 원목, 아연 도금 볼트', 'Birkenmassivholz und verzinkte Bolzen', 'Massiv björk och förzinkade bultar'], tagline: ['Lift the stool by the cut-out in the top tread. The fixing bolts sit out of sight underneath.', '上段の手掛け穴で持ち運べます。踏み板の固定ボルトは下面に収まります。', '위 발판의 구멍에 손을 넣어 옮길 수 있고 고정 볼트는 발판 아래에 숨습니다.', 'Das Griffloch in der oberen Stufe erleichtert das Tragen. Die Bolzen sitzen verdeckt unter den Stufen.', 'Lyft pallen i hålet i det övre steget. Fästbultarna sitter dolda på undersidan.'] },
  lack: { name: ['Side table', 'サイドテーブル', '보조 테이블', 'Beistelltisch', 'Sidobord'], finish: ['Matt white · screw-in legs', 'マットホワイト・ねじ込み脚', '무광 흰색 · 돌려 끼우는 다리', 'Mattweiß · einschraubbare Beine', 'Mattvit · inskruvade ben'], materials: ['White finished board and steel hanger bolts', '白い化粧板、鋼製両ねじボルト', '흰색 마감 판재, 강철 양끝 나사 볼트', 'Weiße Dekorplatte und Doppelgewindebolzen aus Stahl', 'Vit skiva och dubbelgängade stålskruvar'], tagline: ['Four square legs twist into the thick top and come off again for moving.', '4本の角脚は天板にねじ込みます。引っ越しの際は脚だけ取り外せます。', '사각 다리 네 개를 두꺼운 상판에 돌려 끼우며 옮길 때도 쉽게 분리할 수 있습니다.', 'Die vier Vierkantbeine werden direkt in die dicke Platte gedreht und lassen sich zum Umzug abschrauben.', 'De fyra fyrkantsbenen skruvas direkt i den tjocka skivan och kan tas av vid flytt.'] },
  eket: { name: ['Cube cabinet', 'キューブキャビネット', '큐브 수납장', 'Würfelschrank', 'Kubskåp'], finish: ['Grey-green · wedge joints', 'グレーグリーン・くさび継ぎ', '회녹색 · 쐐기 이음', 'Graugrün · Keilverbindungen', 'Grågrön · kilförband'], materials: ['Finished board, fibreboard back and plastic wedge pins', '化粧板、繊維板の背板、樹脂製くさびダボ', '마감 판재, 섬유판 뒤판, 플라스틱 쐐기 핀', 'Dekorplatte, Faserplattenrückwand und Kunststoff-Keildübel', 'Dekorskiva, bakstycke av träfiber och kilpluggar av plast'], tagline: ['A white back slides into the grey-green cube. Four low feet lift the frame 8 mm off the floor.', '白い背板が側板の溝に収まり、4個の脚で床から8 mm 浮かせます。', '회녹색 몸체의 홈에 흰 뒤판이 들어가고 낮은 받침 네 개가 바닥에서 8 mm 띄워 줍니다.', 'Eine weiße Rückwand gleitet in den graugrünen Korpus. Vier Füße lassen 8 mm Luft zum Boden.', 'Ett vitt bakstycke skjuts in i den grågröna stommen. Fyra låga fötter lyfter den 8 mm från golvet.'] },
  kallax: { name: ['Four-cube shelving unit', '4マスシェルフ', '4칸 선반유닛', 'Regal mit vier Fächern', 'Hylla med fyra fack'], finish: ['Light oak effect · open back', 'ライトオーク調・背板なし', '밝은 참나무 무늬 · 열린 뒷면', 'Helles Eichendekor · offene Rückseite', 'Ljus ekdekor · öppen rygg'], materials: ['Oak-effect board, wooden dowels and steel screws', 'オーク調化粧板、木ダボ、鋼製ねじ', '참나무 무늬 판재, 목다보, 강철 나사', 'Platten in Eichendekor, Holzdübel und Stahlschrauben', 'Skivor med ekdekor, träpluggar och stålskruvar'], tagline: ['Slim dividers meet at the centre, inside a 38 mm frame.', '中央で交わる薄い仕切り板を厚さ38 mmの外枠が囲みます。', '가운데에서 만나는 얇은 칸막이를 38 mm 두께의 틀이 감쌉니다.', 'Schmale Trennwände treffen sich mittig in einem 38 mm starken Rahmen.', 'Tunna mellanväggar möts i mitten av en 38 mm tjock ram.'] },
  alex: { name: ['Drawer unit', '引き出しユニット', '서랍유닛', 'Schubladenelement', 'Hurts'], finish: ['Warm grey · curved pulls', 'ウォームグレー・曲線の手掛け', '웜그레이 · 곡선 손잡이 홈', 'Warmgrau · geschwungene Griffmulden', 'Varmgrå · svängda grepp'], materials: ['Finished board and steel runners', '化粧板、スチールレール', '마감 판재와 강철 레일', 'Beschichtete Platten und Stahlauszüge', 'Folierade skivor och stålskenor'], tagline: ['Two shallow drawers sit above three deep ones. Each has a curved cut-out grip.', '下段の深型3杯と上段の浅型2杯に、曲線の手掛けが付いています。', '깊은 서랍 세 개 위에 얕은 서랍 두 개가 놓이며 앞판의 곡선 홈이 손잡이가 됩니다.', 'Über drei tiefen Schubladen sitzen zwei flache. Jede Front hat eine geschwungene Griffmulde.', 'Två grunda lådor sitter ovanför tre djupa. Varje front har ett svängt grepp.'] },
  poang: { name: ['Bentwood armchair', '曲木アームチェア', '곡목 암체어', 'Schwingsessel', 'Fåtölj'], finish: ['Bent birch · oat-coloured cushion', 'バーチの曲木・オートミール色のクッション', '곡선 자작나무 · 오트밀색 쿠션', 'Gebogene Birke · haferfarbenes Polster', 'Böjd björk · havrefärgad dyna'], materials: ['Layer-glued birch, canvas, fabric and foam', 'バーチ積層材、帆布、張り地、フォーム', '자작나무 적층목, 캔버스, 패브릭, 폼', 'Birken-Schichtholz, Segeltuch, Stoff und Schaumstoff', 'Skiktlimmad björk, väv, tyg och skum'], tagline: ['The continuous seat and back hang from four bolts between two springy bentwood sides.', '座面から背まで続くフレームを、弾力のある曲木の側枠に4本のボルトで留めます。', '좌판과 등받이가 이어진 틀을 탄력 있는 곡목 옆틀 사이에 볼트 네 개로 고정합니다.', 'Vier Bolzen halten den durchgehenden Sitz- und Rückenrahmen zwischen den federnden Seitenteilen.', 'Fyra bultar håller den sammanhängande sits- och ryggramen mellan de sviktande gavlarna.'] },
  fjallbo: { name: ['Open shelving unit', 'オープンシェルフ', '오픈 선반유닛', 'Offenes Standregal', 'Öppen hylla'], finish: ['Steel frame · walnut-brown shelves', 'スチール枠・ウォールナットブラウンの棚', '강철 틀 · 호두나무색 선반', 'Stahlrahmen · nussbraune Böden', 'Stålram · valnötsbruna hyllplan'], materials: ['Powder-coated steel, steel mesh and stained wood', '粉体塗装スチール、スチールメッシュ、着色木材', '분체도장 강철, 철망, 착색 목재', 'Pulverbeschichteter Stahl, Stahlgitter und gebeiztes Holz', 'Pulverlackerat stål, stålnät och betsat trä'], tagline: ['Six posts divide the frame into two bays. Three timber shelves sit above a full-width mesh base.', '6本の支柱が左右の区画を作り、一枚のメッシュ底棚の上に木製棚板が3枚載ります。', '기둥 여섯 개가 공간을 둘로 나누며 통철망 바닥 위로 나무 선반 세 장이 놓입니다.', 'Sechs Stützen teilen das Regal in zwei Felder. Über dem durchgehenden Gitterboden liegen drei Holzböden.', 'Sex stolpar delar hyllan i två sektioner. Tre träplan vilar ovanför ett genomgående nätplan.'] },
  vittsjo: { name: ['Glass shelving unit', 'ガラスシェルフ', '유리 선반유닛', 'Glasregal', 'Glashylla'], finish: ['Dark steel · frosted glass', '濃色スチール・すりガラス', '짙은 강철 · 반투명 유리', 'Dunkler Stahl · mattiertes Glas', 'Mörkt stål · frostat glas'], materials: ['Powder-coated steel, tempered glass and black-brown board', '粉体塗装スチール、強化ガラス、ブラックブラウンの化粧板', '분체도장 강철, 강화유리, 흑갈색 판재', 'Pulverbeschichteter Stahl, Sicherheitsglas und schwarzbraune Dekorplatten', 'Pulverlackerat stål, härdat glas och svartbruna skivor'], tagline: ['Three glass shelves rest on small pads between the dark top and base.', '濃色の天板と底板の間に、ゴム受けで支えた3枚のガラス棚が並びます。', '짙은색 상판과 밑판 사이에서 작은 받침이 유리 선반 세 장을 지탱합니다.', 'Zwischen dunkler Deck- und Bodenplatte liegen drei Glasböden auf kleinen Polstern.', 'Mellan den mörka toppen och botten vilar tre glasplan på små underlägg.'] },
  raskog: { name: ['Utility trolley', 'ワゴン', '이동식 카트', 'Servierwagen', 'Rullvagn'], finish: ['Warm white · three baskets', 'ウォームホワイト・3段バスケット', '따뜻한 흰색 · 바구니 3단', 'Warmweiß · drei Körbe', 'Varmvit · tre korgar'], materials: ['Coated steel, perforated basket bases and swivel castors', '塗装スチール、穴あき底板、自在キャスター', '도장 강철, 타공 바구니 바닥, 회전 바퀴', 'Beschichteter Stahl, gelochte Korbböden und Lenkrollen', 'Lackerat stål, perforerade korgbottnar och länkhjul'], tagline: ['Rounded baskets clamp to the twin uprights. The bent tubes below carry four swivel castors.', '丸みのあるバスケットを2本組の支柱に固定し、下部の曲げパイプに4輪を取り付けます。', '둥근 바구니는 쌍기둥에 고정되고 아래쪽 곡관에는 회전 바퀴 네 개가 달립니다.', 'Abgerundete Körbe sitzen an Doppelstützen. Die gebogenen Rohre darunter tragen vier Lenkrollen.', 'Rundade korgar kläms fast på de dubbla stolparna. De böjda rören nedtill bär fyra länkhjul.'] },
  lerberg: { name: ['Tapered shelving unit', 'スチールシェルフ', '사다리형 선반', 'Schmales Stahlregal', 'Avsmalnande stålhylla'], finish: ['White steel · four mesh shelves', 'ホワイトスチール・4段メッシュ棚', '흰색 강철 · 4단 철망 선반', 'Weißer Stahl · vier Gitterböden', 'Vitt stål · fyra nätplan'], materials: ['Powder-coated steel mesh and steel uprights', '粉体塗装スチールメッシュ、鋼製支柱', '분체도장 철망과 강철 기둥', 'Pulverbeschichtetes Stahlgitter und Stahlstützen', 'Pulverlackerat stålnät och stålstolpar'], tagline: ['The rear posts stand straight. The fronts lean back, with a shallower shelf at each level.', '後支柱は垂直、前支柱は後ろに傾き、上段ほど棚が浅くなります。', '뒤 기둥은 수직으로 서고 앞 기둥은 뒤로 기울어 위로 갈수록 선반이 얕아집니다.', 'Die hinteren Stützen stehen senkrecht. Vorne neigen sie sich nach hinten, die Böden werden nach oben flacher.', 'Bakstolparna står lodrätt. Framstolparna lutar bakåt och hyllplanen blir grundare uppåt.'] },
  trofast: { name: ['Storage combination', '収納コンビネーション', '수납 콤비네이션', 'Aufbewahrungskombination', 'Förvaringskombination'], finish: ['Warm white · three deep boxes', 'ウォームホワイト・深型ボックス3個', '따뜻한 흰색 · 깊은 상자 3개', 'Warmweiß · drei tiefe Boxen', 'Varmvit · tre djupa backar'], materials: ['Finished board and polypropylene boxes and runners', '化粧板、ポリプロピレン製ボックス・レール', '마감 판재, 폴리프로필렌 상자와 레일', 'Dekorplatten, Boxen und Schienen aus Polypropylen', 'Folierade skivor, backar och skenor av polypropen'], tagline: ['Each deep box hangs from the uppermost pair of runners in its own bay.', '深型ボックスを各区画のいちばん上のレールに掛けます。', '세 칸마다 맨 위 레일 한 쌍에 깊은 상자 하나씩 걸립니다.', 'In jedem der drei Fächer hängt eine tiefe Box am obersten Schienenpaar.', 'I varje fack hänger en djup back i det översta skenparet.'] },
  ivar: { name: ['Pine shelving with doors', '扉付きパイン材シェルフ', '문 달린 소나무 선반', 'Kiefernregal mit Türen', 'Furuhylla med dörrar'], finish: ['Solid pine · charcoal felt', 'パイン無垢材・チャコールのフェルト', '소나무 원목 · 차콜색 펠트', 'Massive Kiefer · anthrazitfarbener Filz', 'Massiv furu · antracitgrå filt'], materials: ['Solid pine, moulded felt and steel fittings', 'パイン無垢材、成形フェルト、鋼製金具', '소나무 원목, 성형 펠트, 강철 철물', 'Kiefernmassivholz, Formfilz und Stahlbeschläge', 'Massiv furu, formpressad filt och stålbeslag'], tagline: ['Two pine shelves sit above felt-fronted doors. A shallow divided tray keeps small things in order.', '2枚のパイン棚の下にフェルト扉を備え、浅い仕切りトレーに小物を分けられます。', '소나무 선반 두 장 아래로 펠트 문이 달리고 얕은 칸막이 트레이에는 작은 물건을 나눠 담을 수 있습니다.', 'Unter zwei Kiefernböden sitzen Filztüren. Eine flache Fächerschale nimmt Kleinteile auf.', 'Två furuhyllor sitter ovanför filtdörrarna. En grund fackbricka håller ordning på småsaker.'] },
  malm: { name: ['Chest of four drawers', 'チェスト（引き出し4段）', '4단 서랍장', 'Kommode mit vier Schubladen', 'Byrå med fyra lådor'], finish: ['White oak effect · recessed grips', 'ホワイトオーク調・手掛け溝', '화이트오크 무늬 · 매립 손잡이', 'Weißes Eichendekor · Griffmulden', 'Vit ekdekor · infällda grepp'], materials: ['Oak-effect board, fibreboard back and steel roller runners', 'オーク調化粧板、繊維板の背板、スチール製ローラーレール', '참나무 무늬 판재, 섬유판 뒤판, 강철 롤러 레일', 'Platten in Eichendekor, Faserplattenrückwand und Rollenauszüge aus Stahl', 'Skivor med ekdekor, bakstycke av träfiber och rullskenor i stål'], tagline: ['Four full-width drawers run on rollers, each with a bevelled edge to pull it open.', '幅いっぱいの4杯の引き出しがローラーで動き、斜めに削られた縁に手を掛けられます。', '폭이 넓은 서랍 네 개가 롤러를 따라 움직이며 비스듬한 앞쪽 모서리에 손을 걸어 엽니다.', 'Vier breite Schubladen laufen auf Rollen. Zum Öffnen greift man an die abgeschrägte Kante.', 'Fyra fullbreda lådor löper på rullar. Den fasade kanten ger grepp när lådan öppnas.'] },
  besta: { name: ['TV bench', 'テレビ台', 'TV장', 'TV-Bank', 'Tv-bänk'], finish: ['Warm white · three open bays', 'ウォームホワイト・オープン3区画', '따뜻한 흰색 · 오픈 수납 3칸', 'Warmweiß · drei offene Fächer', 'Varmvit · tre öppna fack'], materials: ['Matt finished board, fibreboard and steel fittings', 'マット仕上げの化粧板、繊維板、鋼製金具', '무광 마감 판재, 섬유판, 강철 철물', 'Matte Dekorplatten, Faserplatte und Stahlbeschläge', 'Matta dekorskivor, träfiber och stålbeslag'], tagline: ['Cables pass through the middle back panel and the recess in the rear edge of the top.', '中央の背板の穴と天板後端の切り欠きから配線できます。', '가운데 뒤판 구멍과 상판 뒤쪽 홈으로 전선을 정리할 수 있습니다.', 'Kabel laufen durch die mittlere Rückwand und die Aussparung hinten an der Oberplatte.', 'Kablarna dras genom mittfackets bakstycke och urtaget i toppskivans bakkant.'] },
};

// Each operation has its own insertion direction, stopping point and release method.
type JointCopy = { fit: Row; check: Row; undo: Row; pack: Row; remove: Row };
const joints: Record<string, JointCopy> = {
  panel: {
    fit: ['Support the panel at both ends. Line up the joint and bring the edges together evenly.', '板の両端を支え、接合部を合わせて均等に押し込みます。', '판의 양 끝을 받쳐 이음부를 맞춘 뒤 고르게 밀어 넣으세요.', 'Die Platte an beiden Enden halten, die Verbindung ausrichten und gleichmäßig zusammenfügen.', 'Stötta skivan i båda ändar, passa in fogen och tryck ihop jämnt.'],
    check: ['Run a finger along the seam. Both edges should sit flush.', '継ぎ目を指でなぞり、段差がないか確かめます。', '이음새를 손으로 짚어 단차가 없는지 확인하세요.', 'Mit dem Finger über die Fuge fahren. Die Kanten müssen bündig sein.', 'Känn längs skarven. Kanterna ska ligga i nivå.'],
    undo: ['Support the adjoining parts and pull the joint straight apart.', '隣の部材を支え、継ぎ目に沿ってまっすぐ離します。', '옆 부품을 받치고 이음부를 따라 곧게 분리하세요.', 'Die Nachbarteile abstützen und die Verbindung gerade auseinanderziehen.', 'Stötta delarna intill och dra isär fogen rakt.'],
    pack: ['Lay the panel flat with padding under the finished face.', '化粧面に当て布をして平らに置きます。', '마감 면 아래에 보호재를 깔고 눕혀 두세요.', 'Die Platte mit einer weichen Unterlage unter der Dekorseite flach ablegen.', 'Lägg skivan plant med något mjukt under ytan.'],
    remove: ['Separate the panels', '板を取り外す', '판재 분리하기', 'Platten trennen', 'Ta isär skivorna']
  },
  frame: {
    fit: ['Set the posts and rails in position. Keep the frame supported while you line up the fixing holes.', '支柱と横桟を配置し、枠を支えながら取付穴を合わせます。', '기둥과 가로대를 놓고 틀을 받친 채 고정 구멍을 맞추세요.', 'Stützen und Streben auslegen. Den Rahmen abstützen und die Bohrungen zur Deckung bringen.', 'Placera stolpar och stag. Stötta ramen medan du passar in fästhålen.'],
    check: ['Check which side faces forwards before closing the joint.', '手前側を確認してから接合部を閉じます。', '앞뒤 방향을 확인하고 이음부를 맞물리세요.', 'Vor dem Zusammenfügen die Vorderseite prüfen.', 'Kontrollera vad som ska vara framåt innan du sluter fogen.'],
    undo: ['Steady both sides. Release one rail at a time and lay the frame down.', '両側を支え、横桟を1本ずつ外して枠を寝かせます。', '양쪽을 잡고 가로대를 하나씩 분리한 뒤 틀을 눕히세요.', 'Beide Seiten festhalten, die Streben einzeln lösen und den Rahmen ablegen.', 'Håll i båda sidorna, lossa ett stag i taget och lägg ned ramen.'],
    pack: ['Keep matching rails together for reassembly.', '同じ位置に戻せるよう、対になる桟をまとめます。', '다시 조립하기 쉽도록 짝이 맞는 가로대를 함께 두세요.', 'Zusammengehörige Streben paarweise verpacken.', 'Förvara tillhörande stag parvis.'],
    remove: ['Take the frame apart', '枠を分解する', '틀 분리하기', 'Rahmen zerlegen', 'Ta isär ramen']
  },
  screw: {
    fit: ['Start all threads by hand. Tighten opposite fasteners in turn with the hex key.', 'すべてのねじを手で軽く入れ、六角レンチで対角の順に締めます。', '먼저 나사를 손으로 걸친 뒤 육각 렌치로 마주 보는 나사를 번갈아 조이세요.', 'Alle Gewinde von Hand ansetzen. Gegenüberliegende Schrauben abwechselnd mit dem Inbusschlüssel anziehen.', 'Börja gänga alla skruvar för hand. Dra åt motstående skruvar växelvis med insexnyckeln.'],
    check: ['Seat the key fully in the socket before turning.', '六角レンチを穴の奥まで差し込んでから回します。', '렌치를 나사 홈 끝까지 넣은 뒤 돌리세요.', 'Den Schlüssel vor dem Drehen vollständig in den Innensechskant stecken.', 'Sätt nyckeln helt i skruvskallen innan du vrider.'],
    undo: ['Support the joint. Loosen the fasteners in turn, then remove them by hand.', '接合部を支え、少しずつ交互に緩めてから手で抜きます。', '이음부를 받치고 나사를 번갈아 조금씩 푼 뒤 손으로 빼세요.', 'Die Verbindung abstützen. Die Schrauben abwechselnd lösen und von Hand herausdrehen.', 'Stötta fogen. Lossa skruvarna växelvis och skruva sedan ur dem för hand.'],
    pack: ['Keep fasteners of different lengths in separate bags.', '長さの違うねじは別の袋に入れてください。', '길이가 다른 나사는 따로 담아 두세요.', 'Schrauben nach Länge getrennt verpacken.', 'Lägg skruvar med olika längd i olika påsar.'],
    remove: ['Release the fasteners', '固定ねじを外す', '고정 나사 풀기', 'Verschraubungen lösen', 'Lossa skruvförbanden']
  },
  dowel: {
    fit: ['Set each dowel squarely in its hole. Tap lightly until the exposed lengths match.', '木ダボを穴にまっすぐ立て、出ている長さがそろうまで軽くたたきます。', '목다보를 구멍에 곧게 대고 돌출 길이가 같아질 때까지 가볍게 두드리세요.', 'Holzdübel gerade ansetzen und leicht einklopfen, bis alle gleich weit herausstehen.', 'Sätt träpluggarna rakt i hålen och knacka lätt tills lika mycket sticker ut.'],
    check: ['Leave enough dowel showing to engage the next panel.', '次の板に差し込む分を残します。', '다음 판에 들어갈 길이를 남겨 두세요.', 'Genug Dübel für die Gegenbohrung herausstehen lassen.', 'Låt tillräckligt av pluggen sticka ut för nästa skiva.'],
    undo: ['Separate the boards along the dowel axis. Pull loose dowels out with your fingers.', '木ダボの軸方向に板を離し、緩いダボだけ指で抜きます。', '목다보 방향으로 판을 분리하고 헐거운 다보만 손으로 빼세요.', 'Die Platten in Dübelrichtung trennen. Lose Dübel mit den Fingern herausziehen.', 'Dra isär skivorna i pluggarnas riktning. Ta ur lösa pluggar med fingrarna.'],
    pack: ['Wrap any dowel ends that stay in the board.', '残った木ダボの先端を包んで保護します。', '판에 남은 다보는 끝을 감싸 보호하세요.', 'Überstehende Dübelenden für den Transport polstern.', 'Skydda ändarna på pluggar som sitter kvar.'],
    remove: ['Collect the wooden dowels', '木ダボを回収する', '목다보 빼기', 'Holzdübel entnehmen', 'Ta hand om träpluggarna']
  },
  slide: {
    fit: ['Start both edges at the same height. Slide the part in slowly, keeping it level.', '左右を同じ高さに合わせ、水平に保ってゆっくり差し込みます。', '양쪽 끝의 높이를 맞추고 수평을 유지하며 천천히 밀어 넣으세요.', 'Beide Kanten auf gleicher Höhe ansetzen und das Teil waagerecht einschieben.', 'Sätt in båda kanterna på samma höjd och skjut in delen vågrätt.'],
    check: ['If one side catches, pull back slightly and realign it.', '片側が引っ掛かったら少し戻して合わせ直します。', '한쪽이 걸리면 조금 빼서 다시 맞추세요.', 'Klemmt eine Seite, etwas zurückziehen und neu ausrichten.', 'Om ena sidan kärvar, dra tillbaka lite och rikta in igen.'],
    undo: ['Empty the part, support both sides and draw it out along its guides.', '中身を出し、両端を持ってガイドに沿って引き出します。', '내용물을 비우고 양쪽을 받쳐 레일을 따라 빼세요.', 'Das Teil leeren, beidseitig halten und entlang der Führungen herausziehen.', 'Töm delen, håll i båda sidorna och dra ut den längs styrningarna.'],
    pack: ['Keep the sliding edges clear of the floor.', '摺動する縁を床にこすらないでください。', '미끄러지는 모서리가 바닥에 쓸리지 않게 하세요.', 'Die Führungskanten beim Ablegen vor Kratzern schützen.', 'Skydda glidkanterna när du lägger ned delen.'],
    remove: ['Slide out the parts', 'ガイドから引き出す', '레일에서 빼기', 'Teile aus den Führungen ziehen', 'Dra ut delarna']
  },
  back: {
    fit: ['Feed both long edges into their grooves together. Guide the thin panel all the way to the bottom of the slot.', '背板の長辺を左右の溝に同時に入れ、溝の奥まで送ります。', '뒤판의 양쪽 긴 모서리를 홈에 동시에 끼워 끝까지 밀어 넣으세요.', 'Beide Längskanten zugleich in die Nuten führen und die dünne Rückwand bis zum Anschlag einschieben.', 'För in båda långkanterna samtidigt i spåren och skjut bakstycket ända in.'],
    check: ['Run a finger along the groove to check that the edge is captured.', '溝を指でたどり、背板の縁が外れていないか確かめます。', '홈을 따라 짚어 뒤판 모서리가 빠진 곳이 없는지 확인하세요.', 'Entlang der Nut prüfen, ob die Kante vollständig sitzt.', 'Känn längs spåret att hela kanten ligger i.'],
    undo: ['Open the end of the groove first. Hold both edges and slide the back out straight.', '溝の出口を開け、背板の両端を持ってまっすぐ抜きます。', '홈의 끝을 먼저 열고 뒤판 양쪽을 잡아 곧게 빼세요.', 'Das Nutende freilegen. Die Rückwand an beiden Kanten halten und gerade herausziehen.', 'Frilägg spåränden. Håll i båda kanterna och dra bakstycket rakt ut.'],
    pack: ['Carry the thin panel flat or supported along its length.', '薄い背板は長辺を支え、折り曲げずに運びます。', '얇은 뒤판은 긴 쪽을 받쳐 휘지 않게 옮기세요.', 'Die dünne Platte über die ganze Länge abstützen.', 'Stötta det tunna bakstycket längs hela längden.'],
    remove: ['Withdraw the back panel', '背板を抜く', '뒤판 빼기', 'Rückwand herausziehen', 'Dra ut bakstycket']
  },
  cam: {
    fit: ['Close the joint fully. Point the arrow towards the bolt, then turn the cam clockwise to the stop.', '継ぎ目を閉じ、矢印をボルトに向けてカムロックを入れ、時計回りに止まるまで回します。', '이음새를 닫고 화살표를 볼트 쪽에 맞춘 뒤 캠락을 시계 방향으로 걸릴 때까지 돌리세요.', 'Die Fuge schließen. Den Pfeil zum Bolzen richten und den Exzenter im Uhrzeigersinn bis zum Anschlag drehen.', 'Slut fogen. Rikta pilen mot bulten och vrid excenterlåset medurs till stopp.'],
    check: ['Stop when the joint closes; the cam only needs about half a turn.', '継ぎ目が閉じれば十分です。回す量は約半回転です。', '이음새가 닫히면 멈추세요. 약 반 바퀴면 충분합니다.', 'Sobald die Fuge geschlossen ist, aufhören. Etwa eine halbe Umdrehung genügt.', 'Sluta när fogen är tät. Ungefär ett halvt varv räcker.'],
    undo: ['Hold the frame square and turn each cam back until its bolt comes free.', '枠を支えながらカムロックを戻し、ボルトの頭を解放します。', '틀을 받치고 볼트 머리가 풀릴 때까지 캠락을 반대로 돌리세요.', 'Den Rahmen festhalten und jeden Exzenter zurückdrehen, bis der Bolzen frei ist.', 'Håll stommen stadig och vrid tillbaka varje lås tills bulten går fri.'],
    pack: ['Lift loose cams out of their bores before moving the panels.', '運ぶ前に緩んだカムロックを穴から取り出します。', '판을 옮기기 전에 헐거운 캠락을 빼 두세요.', 'Lose Exzenter vor dem Transport aus den Bohrungen nehmen.', 'Plocka ur lösa excenterlås innan skivorna flyttas.'],
    remove: ['Unlock the cams', 'カムロックを解除する', '캠락 풀기', 'Exzenter öffnen', 'Öppna excenterlåsen']
  },
  press: {
    fit: ['Line up the fitting with its socket and press it straight in until the shoulder seats.', '金具を受け穴に合わせ、肩が当たるまでまっすぐ押し込みます。', '부품을 구멍에 맞추고 턱이 닿을 때까지 곧게 눌러 끼우세요.', 'Den Beschlag an der Aufnahme ausrichten und bis zum Bund gerade eindrücken.', 'Passa in beslaget i fästet och tryck det rakt in tills kanten ligger an.'],
    check: ['Check that each matching fitting is seated to the same depth.', '同じ金具がすべて同じ深さに入ったか確認します。', '같은 부품이 모두 같은 깊이로 들어갔는지 확인하세요.', 'Prüfen, ob gleichartige Beschläge gleich tief sitzen.', 'Kontrollera att likadana beslag sitter lika djupt.'],
    undo: ['Take the load off the fitting. Grip the exposed end and pull it straight out.', '荷重を外し、出ている端をつかんでまっすぐ抜きます。', '하중을 덜고 드러난 끝을 잡아 곧게 빼세요.', 'Den Beschlag entlasten, am freien Ende fassen und gerade herausziehen.', 'Avlasta beslaget, ta tag om änden och dra rakt ut.'],
    pack: ['Put the small fittings in a bag as you remove them.', '小さな金具は外すたびに袋に入れます。', '작은 부품은 뺄 때마다 봉투에 넣으세요.', 'Kleinteile gleich beim Ausbau in einen Beutel legen.', 'Lägg småbeslagen i en påse direkt.'],
    remove: ['Release the fittings', '差し込み部品を外す', '끼움 부품 분리하기', 'Steckbeschläge lösen', 'Lossa insticksbeslagen']
  },
  shelf: {
    fit: ['Support the shelf with both hands. Lower it evenly onto its supports.', '棚板の両端を持ち、棚受けに均等に載せます。', '선반을 양손으로 받쳐 받침 위에 고르게 내려놓으세요.', 'Den Boden mit beiden Händen halten und gleichmäßig auf die Träger absenken.', 'Håll hyllplanet med båda händerna och sänk det jämnt på stöden.'],
    check: ['Press lightly at each corner to check for rocking.', '四隅を軽く押し、がたつきがないか確認します。', '네 모서리를 살짝 눌러 흔들리지 않는지 확인하세요.', 'Jede Ecke leicht andrücken und auf Wackeln prüfen.', 'Tryck lätt på varje hörn och känn efter att planet ligger stadigt.'],
    undo: ['Empty the shelf, lift it clear of the supports and bring it forwards.', '棚を空にし、棚受けから持ち上げて手前へ取り出します。', '선반을 비우고 받침에서 들어 올려 앞으로 빼세요.', 'Den Boden leeren, von den Trägern heben und nach vorne herausnehmen.', 'Töm planet, lyft det från stöden och ta ut det framåt.'],
    pack: ['Place a soft sheet between stacked shelves.', '重ねる場合は棚板の間に柔らかい紙を挟みます。', '선반을 포갤 때는 사이에 부드러운 종이를 끼우세요.', 'Beim Stapeln weiche Zwischenlagen verwenden.', 'Lägg mjukt material mellan staplade hyllplan.'],
    remove: ['Lift out the shelves', '棚板を取り出す', '선반 들어내기', 'Böden herausheben', 'Lyft ur hyllplanen']
  },
  twist: {
    fit: ['Start the thread straight. Turn by hand until the shoulder meets the underside of the top.', 'ねじ山をまっすぐ合わせ、天板の裏に当たるまで手で回します。', '나사산을 곧게 맞추고 상판 아래에 닿을 때까지 손으로 돌리세요.', 'Das Gewinde gerade ansetzen und von Hand drehen, bis der Bund an der Plattenunterseite anliegt.', 'Sätt gängan rakt och vrid för hand tills kanten ligger an mot bordsskivans undersida.'],
    check: ['Turn gently at first. If the thread binds, back off and start again.', '初めは軽く回し、固ければ一度戻して合わせ直します。', '처음에는 가볍게 돌리고 뻑뻑하면 풀어서 다시 맞추세요.', 'Zuerst leicht drehen. Verkanten die Gewinde, zurückdrehen und neu ansetzen.', 'Vrid försiktigt först. Om gängan kärvar, backa och börja om.'],
    undo: ['Lay the top face down on padding. Turn the fitting anticlockwise and lift it away.', '天板の表を下にして敷物に置き、反時計回りに回して外します。', '상판을 보호 매트에 엎어 놓고 시계 반대 방향으로 돌려 빼세요.', 'Die Platte mit der Oberseite auf eine weiche Unterlage legen. Gegen den Uhrzeigersinn abschrauben.', 'Lägg skivan med ovansidan på ett mjukt underlag. Skruva loss moturs.'],
    pack: ['Protect exposed threads before packing the legs.', '脚を包む前に、露出したねじ山を保護します。', '다리를 포장하기 전에 드러난 나사산을 감싸세요.', 'Freie Gewinde vor dem Verpacken der Beine abdecken.', 'Skydda fria gängor innan benen packas.'],
    remove: ['Unscrew the leg fittings', '脚のねじ込み部を外す', '다리 나사 풀기', 'Beinverschraubungen lösen', 'Skruva loss benfästena']
  },
};
type Stage = [joint: string, title: Row];
const st = (joint: string, ...title: Row): Stage => [joint, title];
const stageText: Record<string, Stage[]> = {
  bekvam: [
    st('frame', 'Lay out the left frame', '左側枠を置く', '왼쪽 옆틀 놓기', 'Linken Seitenrahmen auslegen', 'Lägg ut vänster gavel'),
    st('screw', 'Fit the four cross rails', '4本の横桟を固定する', '가로대 네 개 고정하기', 'Vier Querstreben befestigen', 'Fäst de fyra tvärstagen'),
    st('dowel', 'Locate the lower tread with dowels', '下段用の木ダボを入れる', '아래 발판용 목다보 끼우기', 'Holzdübel für die untere Stufe setzen', 'Sätt pluggarna för det nedre steget'),
    st('panel', 'Seat the lower tread', '下段の踏み板を合わせる', '아래 발판 끼우기', 'Untere Stufe aufstecken', 'Sätt dit det nedre steget'),
    st('frame', 'Close the right side', '右側枠をかぶせる', '오른쪽 옆틀 덮기', 'Rechten Seitenrahmen aufsetzen', 'Sätt dit höger gavel'),
    st('screw', 'Tighten the four long screws on the right', '右側の長ねじ4本を締める', '오른쪽 긴 나사 네 개 조이기', 'Vier lange Schrauben rechts anziehen', 'Dra åt de fyra långa skruvarna till höger'),
    st('screw', 'Secure the lower tread from below', '下から踏み板を固定する', '아래에서 발판 고정하기', 'Untere Stufe von unten sichern', 'Fäst det nedre steget underifrån'),
    st('screw', 'Fit the top tread and check the feet', '上段を取り付けて接地を確認する', '위 발판을 달고 수평 확인하기', 'Obere Stufe befestigen und Stand prüfen', 'Fäst det övre steget och kontrollera att pallen står stadigt')],
  lack: [
    st('base', 'Turn the tabletop face down', '天板の裏面を上にする', '상판 뒤집어 놓기', 'Tischplatte umdrehen', 'Vänd bordsskivan upp och ned'),
    st('twist', 'Start the four hanger bolts', '両ねじボルト4本を取り付ける', '양끝 나사 볼트 네 개 끼우기', 'Vier Doppelgewindebolzen ansetzen', 'Sätt i de fyra dubbelgängade skruvarna'),
    st('twist', 'Twist on the front left leg', '左手前の脚をねじ込む', '왼쪽 앞다리 돌려 끼우기', 'Vorderes linkes Bein einschrauben', 'Skruva fast vänster framben'),
    st('twist', 'Twist on the front right leg', '右手前の脚をねじ込む', '오른쪽 앞다리 돌려 끼우기', 'Vorderes rechtes Bein einschrauben', 'Skruva fast höger framben'),
    st('twist', 'Fit the rear legs and check the table', '後脚を付けて接地を確認する', '뒷다리 장착 후 수평 확인하기', 'Hinterbeine montieren und Stand prüfen', 'Montera bakbenen och kontrollera att bordet står stadigt')],
  eket: [
    st('base', 'Set the base on its four pads', '4個の脚に底板を載せる', '받침 네 개에 밑판 놓기', 'Unterboden auf vier Füße setzen', 'Lägg botten på de fyra fötterna'),
    st('press', 'Press in the lower wedge pins', '下側のくさび形ダボを入れる', '아래쪽 쐐기 핀 끼우기', 'Untere Keildübel einsetzen', 'Tryck i de nedre kilpluggarna'),
    st('panel', 'Fit both sides', '左右の側板を立てる', '양쪽 옆판 세우기', 'Beide Seitenwände aufsetzen', 'Sätt upp båda sidorna'),
    st('back', 'Slide the back down the grooves', '溝に沿って背板を下ろす', '홈을 따라 뒤판 내리기', 'Rückwand von oben einschieben', 'Skjut ned bakstycket i spåren'),
    st('press', 'Press in the upper wedge pins', '上側のくさび形ダボを入れる', '위쪽 쐐기 핀 끼우기', 'Obere Keildübel einsetzen', 'Tryck i de övre kilpluggarna'),
    st('panel', 'Close with the top panel', '天板をはめる', '상판 덮기', 'Korpus mit dem Oberboden schließen', 'Stäng stommen med toppskivan')],
  kallax: [
    st('dowel', 'Prepare the lower divider and centre dowels', '下側の仕切りと中央の木ダボを準備する', '아래 칸막이와 중앙 목다보 준비하기', 'Untere Trennwand und mittlere Dübel vorbereiten', 'Förbered den nedre mellanväggen och mittpluggarna'),
    st('panel', 'Join the dividers into a cross', '仕切り板を十字に組む', '칸막이 십자로 맞추기', 'Trennwände zum Kreuz zusammenstecken', 'Sätt ihop mellanväggarna till ett kors'),
    st('dowel', 'Fit the six outer dowels', '外周の木ダボ6本を入れる', '바깥쪽 목다보 여섯 개 끼우기', 'Sechs äußere Dübel setzen', 'Sätt i de sex yttre pluggarna'),
    st('panel', 'Fit the bottom and both sides', '底板と左右の側板を組む', '밑판과 양쪽 옆판 끼우기', 'Unterboden und Seitenwände ansetzen', 'Sätt dit botten och båda gavlarna'),
    st('panel', 'Lower the thick top onto the frame', '厚い天板を載せる', '두꺼운 상판 내리기', 'Starken Oberboden auflegen', 'Sänk ned den tjocka toppskivan'),
    st('screw', 'Tighten the four base screws', '底枠のねじ4本を締める', '아래틀 나사 네 개 조이기', 'Vier Schrauben im Bodenrahmen anziehen', 'Dra åt bottenramens fyra skruvar'),
    st('screw', 'Secure the top and check the four openings', '天板を固定して4マスを確認する', '상판 고정 후 네 칸 확인하기', 'Oberboden sichern und vier Fächer prüfen', 'Fäst toppen och kontrollera de fyra facken')],
  alex: [
    st('panel', 'Stand the runner sides on the base', '底板にレール付き側板を立てる', '밑판에 레일 달린 옆판 세우기', 'Seitenwände mit Schienen auf den Boden setzen', 'Ställ sidorna med skenor på botten'),
    st('cam', 'Close the cabinet and lock the cams', '背板と天板をはめてロックする', '뒤판과 상판을 닫고 캠락 잠그기', 'Rückwand und Oberboden einsetzen und verriegeln', 'Sätt dit rygg och topp och lås excentrarna'),
    ...[1, 2, 3, 4, 5].map(n => st('slide', `Slide in drawer ${n} from the bottom`, `下から${n}段目の引き出しを入れる`, `아래에서 ${n}번째 서랍 끼우기`, `Schublade ${n} von unten einschieben`, `Skjut in låda ${n} nedifrån`))],
  poang: [
    st('frame', 'Lay out the left bentwood frame', '左の曲木フレームを置く', '왼쪽 곡목 틀 놓기', 'Linken Schichtholzrahmen auslegen', 'Lägg ut vänster böjträgavel'),
    st('frame', 'Join the base rail and right frame', '後ろの横桟と右枠を合わせる', '뒤 가로대와 오른쪽 틀 연결하기', 'Hintere Strebe und rechten Rahmen verbinden', 'Sätt ihop bakre staget och höger gavel'),
    st('startBolts', 'Start the two base bolts', '台座のボルト2本を仮締めする', '받침 볼트 두 개 가조립하기', 'Beide Sockelbolzen lose eindrehen', 'Skruva i de två basbultarna löst'),
    st('frame', 'Fit the L-shaped seat and back', 'L字形の座面・背もたれを入れる', 'L자형 좌판과 등받이 끼우기', 'L-förmigen Sitz- und Rückenrahmen einsetzen', 'Sätt in den L-formade sits- och ryggramen'),
    st('screw', 'Tighten the four seat-frame bolts', '座枠のボルト4本を締める', '좌판 틀 볼트 네 개 조이기', 'Vier Bolzen am Sitzrahmen anziehen', 'Dra åt sittramens fyra bultar'),
    st('cushion', 'Lay on the cushion and headrest', 'クッションとヘッドレストを載せる', '쿠션과 머리 받침 놓기', 'Polster und Kopfstütze auflegen', 'Lägg på dynan och nackkudden')],
  fjallbo: [
    st('press', 'Fit the six levelling feet', '調節脚6個を取り付ける', '높이 조절 발 여섯 개 끼우기', 'Sechs Stellfüße einsetzen', 'Montera de sex ställfötterna'),
    st('frame', 'Stand up the four corner posts and two centre posts', '四隅と中央の支柱を立てる', '모서리와 가운데 기둥 세우기', 'Vier Eckstützen und zwei Mittelstützen aufstellen', 'Res de fyra hörnstolparna och två mittstolparna'),
    st('frame', 'Join the four steel frames', '4段の鋼製枠を組む', '4단 강철 틀 연결하기', 'Vier Stahlrahmen zusammenfügen', 'Sätt ihop de fyra stålramarna'),
    st('screw', 'Tighten the frame screws', '枠の六角穴付きねじを締める', '틀 육각 나사 조이기', 'Rahmenschrauben anziehen', 'Dra åt ramskruvarna'),
    st('screw', 'Fit and secure eight curved brackets', '湾曲した補強金具8個を固定する', '곡선 브래킷 여덟 개 고정하기', 'Acht geschwungene Eckwinkel befestigen', 'Montera och fäst de åtta vinkelbeslagen'),
    st('shelf', 'Seat the bottom mesh panel', '下段のメッシュ棚をはめる', '맨 아래 철망 선반 끼우기', 'Unteren Gitterboden einsetzen', 'Sätt i det nedre nätplanet'),
    st('shelf', 'Lay in the three timber shelves', '木製棚板3枚を載せる', '나무 선반 세 장 놓기', 'Drei Holzböden einlegen', 'Lägg i de tre träplanen')],
  vittsjo: [
    st('press', 'Fit four adjustable feet', '調節脚4個を取り付ける', '높이 조절 발 네 개 끼우기', 'Vier Stellfüße einsetzen', 'Montera fyra ställfötter'),
    st('frame', 'Align the slender steel frame', '細いスチール枠を合わせる', '얇은 강철 틀 맞추기', 'Schlanken Stahlrahmen ausrichten', 'Rikta in den smala stålramen'),
    st('screw', 'Tighten the steel frame', '鋼製枠のねじを締める', '강철 틀 나사 조이기', 'Stahlrahmen verschrauben', 'Skruva fast stålramen'),
    st('shelf', 'Fit the dark top and base', '濃色の天板と底板を載せる', '짙은색 상판과 밑판 놓기', 'Dunkle Deck- und Bodenplatte einsetzen', 'Lägg i den mörka topp- och bottenskivan'),
    st('press', 'Seat the pads for all three glass shelves', '3段分のガラス棚受けを入れる', '세 단의 유리 받침 끼우기', 'Auflagen für drei Glasböden einsetzen', 'Sätt i underläggen för tre glasplan'),
    st('glass', 'Slide the three glass shelves in level', 'ガラス棚3枚を水平に入れる', '유리 선반 세 장 수평으로 끼우기', 'Drei Glasböden waagerecht einschieben', 'Skjut in de tre glasplanen vågrätt')],
  raskog: [
    st('frame', 'Position the rear wheel frame', '後輪のパイプ枠を合わせる', '뒤쪽 바퀴 틀 맞추기', 'Hinteren Rollenrahmen ausrichten', 'Placera den bakre hjulramen'),
    st('frame', 'Position the front wheel frame', '前輪のパイプ枠を合わせる', '앞쪽 바퀴 틀 맞추기', 'Vorderen Rollenrahmen ausrichten', 'Placera den främre hjulramen'),
    ...[1, 2, 3, 4].map(n => st('wheel', `Click in castor ${n}`, `キャスター${n}を差し込む`, `회전 바퀴 ${n}번 끼우기`, `Lenkrolle ${n} einrasten`, `Tryck fast hjul ${n}`)),
    ...[1, 2, 3].flatMap(n => [st('slide', `Slide in basket ${n}`, `下から${n}段目のバスケットを入れる`, `아래에서 ${n}번째 바구니 끼우기`, `Korb ${n} von unten einschieben`, `Skjut in korg ${n} nedifrån`),
    st('screw', `Secure both clamps on basket ${n}`, `${n}段目の左右の留め具を締める`, `${n}단 바구니의 양쪽 클램프 조이기`, `Beide Klemmen an Korb ${n} festziehen`, `Dra åt båda fästena på korg ${n}`)])],
  lerberg: [
    st('press', 'Fit the four foot caps', '脚キャップ4個を付ける', '다리 캡 네 개 끼우기', 'Vier Fußkappen aufstecken', 'Tryck i de fyra fotpluggarna'),
    st('frame', 'Join both side frames', '左右の側枠を組む', '양쪽 옆틀 연결하기', 'Beide Seitenrahmen zusammenfügen', 'Sätt ihop båda sidogavlarna'),
    ...[1, 2, 3, 4].map(n => st('meshShelf', `Fit mesh shelf ${n} from the bottom`, `下から${n}段目のメッシュ棚を固定する`, `아래에서 ${n}번째 철망 선반 달기`, `Gitterboden ${n} von unten einsetzen`, `Sätt i nätplan ${n} nedifrån`))],
  trofast: [
    st('base', 'Fit the feet and assemble the flush base', '脚パッドを付けて台座を組む', '발 패드를 끼우고 받침 맞추기', 'Fußpolster und bündigen Sockel montieren', 'Montera tassarna och den släta sockeln'),
    st('dowel', 'Tap the dowels into the base', '底板の木ダボを打ち込む', '밑판에 목다보 끼우기', 'Holzdübel in die Bodenplatte schlagen', 'Knacka i bottenpluggarna'),
    st('panel', 'Align the sides and dividers', '側板と仕切り板を合わせる', '옆판과 칸막이 맞추기', 'Seitenwände und Trennwände ausrichten', 'Rikta in sidor och mellanväggar'),
    st('panel', 'Fit the three fascias and the top', '前縁材3本と天板を付ける', '앞 마감대 세 개와 상판 달기', 'Drei Frontblenden und Oberplatte montieren', 'Sätt dit tre framlister och toppskivan'),
    st('screw', 'Secure the cabinet frame', '収納枠のねじを締める', '수납장 틀 고정하기', 'Korpus verschrauben', 'Skruva ihop stommen'),
    st('press', 'Clip in three rows of runners', '3段分のレールをはめる', '세 단의 레일 끼우기', 'Drei Reihen Führungsschienen einrasten', 'Klicka i tre rader glidskenor'),
    st('slide', 'Hang the deep boxes in the top runners', '深型ボックスを最上段に入れる', '맨 위 레일에 깊은 상자 끼우기', 'Tiefe Boxen in die obersten Schienen schieben', 'Skjut in de djupa backarna i de översta skenorna')],
  ivar: [
    st('frame', 'Join the two pine ladder sides', 'パインのはしご形側枠を組む', '소나무 사다리형 옆틀 조립하기', 'Beide Seitenteile aus Kiefer montieren', 'Sätt ihop de två steggavlarna av furu'),
    st('brace', 'Fit the rear cross-brace', '背面の筋交いを交差させる', '뒤쪽 X자 가새 달기', 'Rückseitiges Stützkreuz befestigen', 'Montera krysstaget på baksidan'),
    st('press', 'Seat the upper shelf pins', '上段の棚ダボを入れる', '위 선반 핀 끼우기', 'Obere Bodenträger einsetzen', 'Sätt i de övre hyllbärarna'),
    st('shelf', 'Fit the two pine shelves', 'パイン棚板2枚を載せる', '소나무 선반 두 장 놓기', 'Zwei Kiefernböden einlegen', 'Lägg i de två furuhyllorna'),
    st('shelf', 'Assemble the lower storage section', '下部の収納枠を組む', '아래 수납부 조립하기', 'Unteren Schrankteil aufbauen', 'Montera den nedre skåpdelen'),
    st('door', 'Clip on the two felt doors', 'フェルト扉2枚をはめる', '펠트 문 두 짝 끼우기', 'Beide Filztüren einhängen', 'Klicka fast de två filtdörrarna'),
    st('slide', 'Slide in the divided felt tray', '仕切り付きトレーを差し込む', '칸막이 펠트 트레이 밀어 넣기', 'Unterteilte Filzschale einschieben', 'Skjut in den fackindelade filtbrickan')],
  malm: [
    st('base', 'Set the base and flush plinth', '底板と台輪をそろえる', '밑판과 걸레받이 맞추기', 'Bodenplatte und Sockel bündig ausrichten', 'Rikta in botten och sockel'),
    st('panel', 'Fit the left side', '左側板を合わせる', '왼쪽 옆판 끼우기', 'Linke Seitenwand einsetzen', 'Sätt dit vänster sida'),
    st('panel', 'Fit the right side', '右側板を合わせる', '오른쪽 옆판 끼우기', 'Rechte Seitenwand einsetzen', 'Sätt dit höger sida'),
    st('frame', 'Fit three rear rails', '背面の横桟3本を入れる', '뒤 가로대 세 개 끼우기', 'Drei hintere Querstreben einsetzen', 'Montera de tre bakre tvärstagen'),
    st('frame', 'Fit four grip rails', '手掛け溝の桟4本を入れる', '손잡이 홈 가로대 네 개 끼우기', 'Vier Griffmuldenleisten einsetzen', 'Montera de fyra greppspårslisterna'),
    st('dowel', 'Tap in the top locating dowels', '天板用の木ダボを入れる', '상판용 목다보 끼우기', 'Holzdübel für die Deckplatte setzen', 'Knacka i pluggarna till toppskivan'),
    st('back', 'Slide in the fibreboard back', '繊維板の背板を差し込む', '섬유판 뒤판 끼우기', 'Faserplattenrückwand einschieben', 'Skjut in bakstycket av träfiber'),
    st('panel', 'Lower the top panel', '天板をかぶせる', '상판 내려놓기', 'Deckplatte aufsetzen', 'Lägg på toppskivan'),
    st('cam', 'Lock the cams inside the frame', '内側のカムロックを締める', '몸체 안쪽 캠락 잠그기', 'Exzenter im Korpus schließen', 'Lås excentrarna inuti stommen'),
    ...[1, 2, 3, 4].flatMap(n => [st('runner', `Align the runners at level ${n}`, `${n}段目のレールを合わせる`, `${n}단 레일 맞추기`, `Schienen auf Ebene ${n} ausrichten`, `Rikta in skenorna på nivå ${n}`),
    st('runnerScrew', `Secure the runners at level ${n}`, `${n}段目のレールを固定する`, `${n}단 레일 고정하기`, `Schienen auf Ebene ${n} befestigen`, `Fäst skenorna på nivå ${n}`),
    st('slide', `Slide in drawer ${n}`, `${n}段目の引き出しを入れる`, `${n}단 서랍 끼우기`, `Schublade ${n} einschieben`, `Skjut in låda ${n}`)])],
  besta: [
    st('press', 'Fit the eight non-slip feet', '滑り止め脚8個を付ける', '미끄럼 방지 발 여덟 개 끼우기', 'Acht rutschhemmende Füße montieren', 'Montera de åtta halkskydden'),
    st('base', 'Position the full-length base', '長い底板を置く', '긴 밑판 놓기', 'Durchgehende Bodenplatte ausrichten', 'Placera den genomgående botten'),
    st('dowel', 'Tap in the eight locating dowels', '木ダボ8本を入れる', '목다보 여덟 개 끼우기', 'Acht Holzdübel einsetzen', 'Knacka i åtta träpluggar'),
    st('panel', 'Fit the outer sides', '外側の側板を立てる', '바깥 옆판 세우기', 'Äußere Seitenwände aufsetzen', 'Sätt dit yttergavlarna'),
    st('panel', 'Fit the left divider', '左の仕切り板を立てる', '왼쪽 칸막이 세우기', 'Linke Trennwand einsetzen', 'Sätt dit vänster mellanvägg'),
    st('panel', 'Fit the right divider', '右の仕切り板を立てる', '오른쪽 칸막이 세우기', 'Rechte Trennwand einsetzen', 'Sätt dit höger mellanvägg'),
    ...(['left', 'centre', 'right'] as const).map((v, i) => st('back', `Slide in the ${v} back panel`, `${['左', '中央', '右'][i]}の背板を入れる`, `${['왼쪽', '가운데', '오른쪽'][i]} 뒤판 끼우기`, ['Linke Rückwand einschieben', 'Mittlere Rückwand einschieben', 'Rechte Rückwand einschieben'][i], ['Skjut in vänster bakstycke', 'Skjut in det mittersta bakstycket', 'Skjut in höger bakstycke'][i])),
    st('panel', 'Fit the top with the cable recess at the back', '配線溝を奥にして天板を載せる', '전선 홈을 뒤로 두고 상판 덮기', 'Oberplatte mit Kabelaussparung nach hinten auflegen', 'Lägg på toppen med kabelurtaget bakåt'),
    st('cam', 'Turn the cams half a turn', 'カムロックを半回転させる', '캠락 반 바퀴 돌리기', 'Exzenter um eine halbe Umdrehung drehen', 'Vrid excenterlåsen ett halvt varv')],
};
// Variants share handling notes only when the joint is physically the same.
joints.base = {
  ...joints.panel,
  fit: ['Lay the board on a clean padded surface with its fixing holes accessible.', '清潔な敷物に板を置き、取付穴が見える向きにします。', '깨끗한 보호 매트 위에 판을 놓고 고정 구멍이 보이게 하세요.', 'Die Platte auf eine saubere, weiche Unterlage legen. Die Bohrungen müssen zugänglich bleiben.', 'Lägg skivan på ett rent, mjukt underlag med fästhålen åtkomliga.'],
  check: ['Check the front and back edges before adding the next part.', '前縁と後ろ端を確認してから次の部材を取り付けます。', '다음 부품을 놓기 전에 앞뒤 모서리를 확인하세요.', 'Vor dem nächsten Teil Vorder- und Hinterkante prüfen.', 'Kontrollera fram- och bakkant innan nästa del monteras.'],
  undo: ['Lift the loose board with both hands and place it flat on padding.', '外れた板を両手で持ち、敷物に平らに置きます。', '분리된 판을 양손으로 들어 보호재 위에 눕히세요.', 'Die lose Platte mit beiden Händen anheben und flach gepolstert ablegen.', 'Lyft den lösa skivan med båda händerna och lägg den plant på ett mjukt underlag.']
};
joints.startBolts = { ...joints.screw, fit: ['Start both rear bolts by hand. Leave them loose enough to align the seat frame.', '後ろのボルト2本を手で入れ、座枠の位置を調整できるよう仮締めします。', '뒤쪽 볼트 두 개를 손으로 끼우고 좌판 틀을 맞출 수 있게 살짝만 조이세요.', 'Beide hinteren Bolzen von Hand ansetzen. Zum Ausrichten des Sitzrahmens noch etwas Spiel lassen.', 'Gänga i båda bakre bultarna för hand. Lämna lite spel så att sittramen går att rikta in.'] };
joints.cushion = {
  ...joints.panel, fit: ['Set the cushion on the seat, smooth it up the back and centre the headrest.', '座面から背へクッションを広げ、ヘッドレストを中央に合わせます。', '좌판에서 등받이 방향으로 쿠션을 펴고 머리 받침을 가운데에 맞추세요.', 'Das Polster auf den Sitz legen, an der Rückenlehne glattstreichen und das Kopfpolster mittig ausrichten.', 'Lägg dynan på sitsen, släta ut den mot ryggen och centrera nackkudden.'],
  check: ['Smooth out any folds before sitting down.', '座る前にしわを伸ばします。', '앉기 전에 주름을 펴세요.', 'Falten vor dem Hinsetzen glattstreichen.', 'Släta ut veck innan du sätter dig.'],
  undo: ['Remove the headrest first, then lift the seat and back cushion off together.', 'ヘッドレストを先に外し、座面と背のクッションをまとめて持ち上げます。', '머리 받침부터 빼고 좌판·등받이 쿠션을 함께 들어내세요.', 'Zuerst das Kopfpolster abnehmen, dann das durchgehende Sitz- und Rückenpolster abheben.', 'Ta bort nackkudden först och lyft sedan av hela sitt- och ryggdynan.'],
  pack: ['Keep the covers clean and avoid sharp folds in the foam.', 'カバーを汚さず、フォームに強い折り目を付けないよう包みます。', '커버를 깨끗이 감싸고 폼이 접히지 않도록 보관하세요.', 'Bezüge sauber halten und den Schaumstoff nicht scharf knicken.', 'Håll tyget rent och undvik skarpa veck i skummet.'],
  remove: ['Lift off the cushions', 'クッションを外す', '쿠션 분리하기', 'Polster abnehmen', 'Lyft av dynorna']
};
joints.glass = {
  ...joints.shelf, fit: ['Hold the glass by both sides, slide it in level and lower all four corners onto the pads.', 'ガラスの両端を持ち、水平に差し入れて四隅をゴム受けに載せます。', '유리 양쪽을 잡고 수평으로 밀어 넣은 뒤 네 모서리를 패드에 놓으세요.', 'Das Glas beidseitig halten, waagerecht einschieben und alle vier Ecken auf die Auflagen setzen.', 'Håll glaset i båda sidorna, skjut in det vågrätt och sänk alla fyra hörnen på underläggen.'],
  check: ['Keep the glass clear of bare metal at every corner.', 'どの角もガラスが金属に直接触れていないか確認します。', '유리 모서리가 금속에 직접 닿지 않는지 확인하세요.', 'An keiner Ecke darf Glas direkt auf Metall liegen.', 'Glaset ska inte ligga direkt mot metall i något hörn.']
};
joints.meshShelf = {
  ...joints.shelf, fit: ['Slide the shelf between the sides. Match all four corner holes and tighten the bolts from the outside.', '左右の枠の間に棚を入れ、四隅の穴を合わせて外側からボルトを締めます。', '옆틀 사이에 선반을 넣고 네 모서리 구멍을 맞춘 뒤 바깥에서 볼트를 조이세요.', 'Den Boden zwischen die Seitenteile schieben, alle vier Eckbohrungen ausrichten und die Bolzen von außen anziehen.', 'Skjut in planet mellan gavlarna, passa in de fyra hörnhålen och dra åt bultarna från utsidan.'],
  undo: ['Support the shelf, loosen the four corner bolts in turn and slide it forwards.', '棚を支え、四隅のボルトを交互に緩めて手前へ抜きます。', '선반을 받치고 모서리 볼트 네 개를 번갈아 푼 뒤 앞으로 빼세요.', 'Den Boden abstützen, die vier Eckbolzen abwechselnd lösen und den Boden nach vorne herausziehen.', 'Stötta planet, lossa hörnbultarna växelvis och dra ut planet framåt.']
};
joints.wheel = {
  ...joints.press, fit: ['Hold the fork and press the castor stem into its socket beneath the bent tube.', 'フォークを持ち、キャスターの軸を曲げパイプ下の受け穴に押し込みます。', '포크를 잡고 바퀴 축을 곡관 아래 구멍에 눌러 끼우세요.', 'Die Gabel halten und den Rollenstift in die Aufnahme unter dem gebogenen Rohr drücken.', 'Håll i gaffeln och tryck in hjultappen i fästet under det böjda röret.'],
  check: ['Give the fork a light tug to check that the stem has latched.', 'フォークを軽く引き、軸が抜けないか確認します。', '포크를 살짝 당겨 축이 고정됐는지 확인하세요.', 'Leicht an der Gabel ziehen und den Sitz des Stifts prüfen.', 'Dra lätt i gaffeln för att kontrollera att tappen har låst.']
};
joints.brace = {
  ...joints.frame, fit: ['Cross the two braces behind the frame. Square the bays before tightening the end screws.', '背面で2本の筋交いを交差させ、枠の直角を確かめて端のねじを締めます。', '뒤에서 가새 두 개를 교차시키고 틀의 직각을 맞춘 뒤 끝 나사를 조이세요.', 'Beide Streben hinten über Kreuz legen. Die Felder rechtwinklig ausrichten und die Endschrauben anziehen.', 'Korsa stagen bakom stommen. Rikta upp facken innan ändskruvarna dras åt.'],
  undo: ['Steady both side frames, remove the end screws and lift away the braces.', '左右の側枠を支え、端のねじを外して筋交いを取ります。', '양쪽 옆틀을 받치고 끝 나사를 풀어 가새를 빼세요.', 'Beide Seitenrahmen abstützen, die Endschrauben lösen und die Streben abnehmen.', 'Stötta båda gavlarna, lossa ändskruvarna och lyft bort stagen.']
};
joints.door = {
  ...joints.press, fit: ['Seat the hinge plates first. Support each door and press its hinges into the plates.', '先にヒンジ受けをはめ、扉を支えながらヒンジを押し込みます。', '경첩 받침부터 끼운 뒤 문을 받치고 경첩을 눌러 결합하세요.', 'Zuerst die Scharnierplatten einsetzen. Die Tür abstützen und die Scharniere einrasten.', 'Sätt fast gångjärnsplattorna först. Stötta dörren och tryck fast gångjärnen.'],
  check: ['Swing each door slowly to check the centre gap.', '扉をゆっくり開閉し、中央のすき間を確認します。', '문을 천천히 여닫으며 가운데 간격을 확인하세요.', 'Beide Türen langsam bewegen und die Mittelfuge prüfen.', 'Öppna och stäng dörrarna försiktigt och kontrollera mittspringan.'],
  undo: ['Support the open door and release its hinges one at a time.', '開いた扉を支え、ヒンジを一つずつ解除します。', '열린 문을 받치고 경첩을 하나씩 분리하세요.', 'Die geöffnete Tür abstützen und die Scharniere einzeln ausclipsen.', 'Stötta den öppna dörren och lossa ett gångjärn i taget.']
};
joints.runner = { ...joints.frame, fit: ['Set the left and right runners at the same height. Align the mounting holes before adding screws.', '左右のレールを同じ高さに置き、取付穴が合ってからねじを入れます。', '좌우 레일을 같은 높이에 놓고 고정 구멍을 맞춘 뒤 나사를 끼우세요.', 'Linke und rechte Schiene auf gleicher Höhe ansetzen und die Befestigungsbohrungen ausrichten.', 'Sätt vänster och höger skena på samma höjd och passa in fästhålen innan skruvarna sätts i.'] };
joints.runnerScrew = {
  ...joints.screw, fit: ['Keep the runner against the side panel. Start each screw, then tighten until the heads sit flush.', 'レールを側板に当て、すべてのねじを軽く入れてから頭が浮かないよう締めます。', '레일을 옆판에 밀착시켜 나사를 모두 걸친 후 머리가 튀어나오지 않게 조이세요.', 'Die Schiene an die Seitenwand drücken. Alle Schrauben ansetzen und bündig anziehen.', 'Håll skenan mot sidostycket. Sätt i alla skruvar och dra åt så att skallarna ligger i nivå.'],
  check: ['Run the roller past every screw head. It should travel freely.', 'ローラーを動かし、ねじ頭に当たらないか確認します。', '롤러를 움직여 나사 머리에 걸리지 않는지 확인하세요.', 'Die Rolle an allen Schraubenköpfen vorbeiführen und den freien Lauf prüfen.', 'För rullen förbi alla skruvskallar och kontrollera att den löper fritt.']
};
joints.glass.pack = ['Store each glass shelf upright with spacers between the panes.', '保護材でガラスを隔て、立てた状態で保管します。', '유리 사이에 보호재를 끼워 세워 보관하세요.', 'Glasböden mit schützenden Zwischenlagen hochkant lagern.', 'Förvara glasplanen stående med skydd mellan skivorna.'];
const materialWords: Record<string, Row> = {
  birch: ['Solid birch', 'バーチ無垢材', '자작나무 원목', 'Massive Birke', 'Massiv björk'],
  bent: ['Layer-glued birch', 'バーチ積層曲木', '자작나무 적층 곡목', 'Gebogenes Birken-Schichtholz', 'Skiktlimmad björk'],
  bentCanvas: ['Bent birch and support canvas', 'バーチ曲木、支持用帆布', '자작나무 곡목과 지지용 캔버스', 'Gebogene Birke und tragendes Segeltuch', 'Böjd björk och bärande väv'],
  timber: ['Solid wood', '無垢材', '원목', 'Massivholz', 'Massivt trä'],
  pine: ['Solid pine', 'パイン無垢材', '소나무 원목', 'Massive Kiefer', 'Massiv furu'],
  zinc: ['Galvanised steel', '亜鉛めっき鋼', '아연 도금 강철', 'Verzinkter Stahl', 'Förzinkat stål'],
  white: ['Matt white finish', 'マットホワイトの化粧仕上げ', '무광 흰색 마감', 'Mattweißes Dekor', 'Mattvit yta'],
  warm: ['Warm white finish', '温かみのある白の化粧仕上げ', '따뜻한 흰색 마감', 'Warmweißes Dekor', 'Varmvit yta'],
  grey: ['Warm grey finished board', 'ウォームグレーの化粧板', '웜그레이 마감 판재', 'Warmgraue Dekorplatte', 'Varmgrå dekorskiva'],
  sage: ['Grey-green finished board', 'グレーグリーンの化粧板', '회녹색 마감 판재', 'Graugrüne Dekorplatte', 'Grågrön dekorskiva'],
  oak: ['Light oak effect', 'ライトオーク調仕上げ', '밝은 참나무 무늬', 'Helles Eichendekor', 'Ljus ekdekor'],
  whiteOak: ['White oak effect', 'ホワイトオーク調仕上げ', '화이트오크 무늬', 'Weißes Eichendekor', 'Vit ekdekor'],
  darkOak: ['Dark oak effect', 'ダークオーク調仕上げ', '짙은 참나무 무늬', 'Dunkles Eichendekor', 'Mörk ekdekor'],
  brown: ['Black-brown wood effect', 'ブラックブラウンの木目調', '흑갈색 나뭇결 무늬', 'Schwarzbraunes Holzdekor', 'Svartbrun trädekor'],
  walnut: ['Walnut-brown stained wood', 'ウォールナットブラウン着色の無垢材', '호두나무색으로 착색한 원목', 'Nussbraun gebeiztes Massivholz', 'Valnötsbrunt betsat trä'],
  darkSteel: ['Charcoal powder-coated steel', 'チャコールの粉体塗装スチール', '차콜색 분체도장 강철', 'Anthrazitfarbener pulverbeschichteter Stahl', 'Antracitgrått pulverlackerat stål'],
  whiteSteel: ['White powder-coated steel', 'ホワイトの粉体塗装スチール', '흰색 분체도장 강철', 'Weiß pulverbeschichteter Stahl', 'Vitt pulverlackerat stål'],
  mesh: ['Powder-coated steel mesh', '粉体塗装スチールメッシュ', '분체도장 철망', 'Pulverbeschichtetes Stahlgitter', 'Pulverlackerat stålnät'],
  basket: ['Folded steel with a perforated base', '折り曲げ鋼板、穴あき底板', '절곡 강판과 타공 바닥판', 'Gekantetes Stahlblech mit gelochtem Boden', 'Vikt stålplåt med perforerad botten'],
  wheel: ['Grey wheel with a chrome-plated fork', 'グレーの車輪、クロムめっきフォーク', '회색 바퀴와 크롬 도금 포크', 'Graues Rad mit verchromter Gabel', 'Grått hjul med förkromad gaffel'],
  rubber: ['Non-slip rubber', '滑り止めゴム', '미끄럼 방지 고무', 'Rutschhemmender Gummi', 'Halksäkert gummi'],
  metalFoot: ['Threaded steel stem and rubber pad', '鋼製ねじ軸、ゴムパッド', '강철 나사축과 고무 패드', 'Stahlgewinde und Gummiauflage', 'Gängad ståltapp och gummifot'],
  polymer: ['Engineering plastic', 'エンジニアリングプラスチック', '엔지니어링 플라스틱', 'Technischer Kunststoff', 'Konstruktionsplast'],
  polypropylene: ['White polypropylene', 'ホワイトのポリプロピレン', '흰색 폴리프로필렌', 'Weißes Polypropylen', 'Vit polypropen'],
  fibre: ['Fibreboard', '繊維板', '섬유판', 'Faserplatte', 'Träfiberskiva'],
  whiteFibre: ['White fibreboard', '白い繊維板', '흰색 섬유판', 'Weiße Faserplatte', 'Vit träfiberskiva'],
  felt: ['Moulded charcoal felt', 'チャコールの成形フェルト', '차콜색 성형 펠트', 'Geformter anthrazitfarbener Filz', 'Formpressad antracitgrå filt'],
  feltDoor: ['Pine frame, charcoal felt and hinges', 'パイン枠、チャコールのフェルト、ヒンジ', '소나무 틀, 차콜색 펠트, 경첩', 'Kiefernrahmen, anthrazitfarbener Filz und Scharniere', 'Fururam, antracitgrå filt och gångjärn'],
  glass: ['Frosted tempered glass', 'すりガラス調の強化ガラス', '반투명 강화유리', 'Mattiertes Sicherheitsglas', 'Frostat härdat glas'],
  cushion: ['Oat-coloured fabric and resilient foam', 'オートミール色の布地、高反発フォーム', '오트밀색 패브릭과 고탄성 폼', 'Haferfarbener Stoff und elastischer Schaumstoff', 'Havrefärgat tyg och elastiskt skum'],
  headrest: ['Oat-coloured fabric and soft filling', 'オートミール色の布地、柔らかい中わた', '오트밀색 패브릭과 부드러운 충전재', 'Haferfarbener Stoff und weiche Füllung', 'Havrefärgat tyg och mjuk stoppning'],
  alexDrawer: ['Grey front, white sides and steel runners', 'グレーの前板、白い側板、鋼製レール', '회색 앞판, 흰색 옆판, 강철 레일', 'Graue Front, weiße Seiten und Stahlauszüge', 'Grå front, vita sidor och stålskenor'],
  malmDrawer: ['White oak-effect front, birch base and steel runners', 'ホワイトオーク調前板、バーチ底板、鋼製レール', '화이트오크 무늬 앞판, 자작나무 밑판, 강철 레일', 'Front in weißem Eichendekor, Birkenboden und Stahlauszüge', 'Front i vit ekdekor, björkbotten och stålskenor'],
  roller: ['Galvanised steel with plastic rollers', '亜鉛めっき鋼、樹脂ローラー', '아연 도금 강철과 플라스틱 롤러', 'Verzinkter Stahl mit Kunststoffrollen', 'Förzinkat stål med plastrullar'],
};
function materialKey(p: PartSpec, model: string, key: string) {
  const m = p.material;
  if (key === 'wheel' || key === 'basket' || key === 'cushion' || key === 'headrest' || key === 'glass' || key === 'roller') return key;
  if (key === 'door') return 'feltDoor';
  if (key === 'organizer') return 'felt';
  if (key === 'drawer') return 'malmDrawer';
  if (key === 'deep' || key === 'shallow') return 'alexDrawer';
  if (key === 'bin' || model === 'trofast' && key === 'runner') return 'polypropylene';
  if (key === 'bent') return 'bent';
  if (key === 'seat') return 'bentCanvas';
  if (key === 'dowel') return 'timber';
  if (key === 'wedge') return 'polymer';
  if (key === 'mesh') return 'mesh';
  if (m.includes('钢制螺杆')) return 'metalFoot';
  if (m.includes('橡胶') || m.includes('防滑脚垫')) return 'rubber';
  if (m.includes('镀锌钢') || m.includes('深灰钢')) return 'zinc';
  if (m.includes('纤维板')) return m === '纤维板' ? 'fibre' : 'whiteFibre';
  if (m.includes('实心桦木')) return 'birch';
  if (m.includes('实心松木')) return 'pine';
  if (m.includes('胡桃棕实木')) return 'walnut';
  if (m.includes('炭黑粉末')) return 'darkSteel';
  if (m.includes('粉末涂层钢')) return 'whiteSteel';
  if (m.includes('浅橡木')) return 'oak';
  if (m.includes('白色橡木')) return 'whiteOak';
  if (m.includes('深色橡木')) return 'darkOak';
  if (m.includes('黑褐')) return 'brown';
  if (m.includes('浅灰绿')) return 'sage';
  if (m.includes('暖灰')) return 'grey';
  if (m.includes('暖白') || m.includes('暖哑光白')) return 'warm';
  if (m.includes('哑光白')) return 'white';
  if (m === '实木') return 'timber';
  throw new Error('Missing material term: ' + p.id);
}

const places: Record<string, Row> = {
  left: ['left', '左', '왼쪽', 'links', 'vänster'], right: ['right', '右', '오른쪽', 'rechts', 'höger'],
  front: ['front', '前', '앞', 'vorne', 'fram'], rear: ['rear', '後', '뒤', 'hinten', 'bak'],
  lower: ['lower', '下', '아래', 'unten', 'nedtill'], upper: ['upper', '上', '위', 'oben', 'upptill'],
  centre: ['centre', '中央', '가운데', 'Mitte', 'mitt'],
};
function location(p: PartSpec, model: string, key: string, i: number) {
  const n = p.name;
  const tags: string[] = [];
  if (key !== 'left' && key !== 'right') {
    if (n.includes('左')) tags.push('left');
    if (n.includes('右')) tags.push('right');
  }
  if (key !== 'inclined' && key !== 'straight') {
    if (n.includes('前') && !n.includes('前封沿') && !n.includes('前板')) tags.push('front');
    if (n.includes('后') && !n.includes('后缘') && !n.includes('后轮')) tags.push('rear');
  }
  if (n.includes('中') && !n.includes('中央带') && !n.includes('中心通孔')) tags.push('centre');
  if (n.includes('底层') || n.includes('下层') || n.startsWith('底框') || n.startsWith('下方') || n.includes('左下') || n.includes('右下')) tags.push('lower');
  if (n.includes('顶层') || n.includes('上层') || n.startsWith('顶框') || n.startsWith('上方') || n.includes('左上') || n.includes('右上')) tags.push('upper');
  const level = n.match(/第\s*(\d+)\s*层|\s(\d+)$/);
  const result = tags.map(t => places[t][i]);
  if (level) result.push(level[1] ?? level[2]);
  if (model === 'alex' && p.id.includes('drawer')) result.push(p.id.split('-').pop()!);
  return result.length ? ' (' + result.join(' · ') + ')' : '';
}

// Product-specific instructions retain the geometry, order and fastener codes of the source guide.
const fitting: Record<string, Record<number, Row>> = {
  bekvam: {
    0: ['Lay the left frame flat. Face the sloping leg forwards and the four counterbores outwards.', '左側枠を寝かせ、傾斜した脚を手前、4つのざぐり穴を外側に向けます。', '왼쪽 틀을 눕혀 기울어진 다리는 앞쪽, 넓게 파인 구멍 네 개는 바깥쪽을 향하게 하세요.', 'Linken Rahmen flach hinlegen. Das schräge Bein zeigt nach vorn, die vier Senkungen nach außen.', 'Lägg vänster gavel plant med det lutande benet framåt och de fyra försänkningarna utåt.'],
    1: ['Place the lower rear rail, the front tread support and both top rails. Start four #105251 screws, leaving a little play.', '下段後ろ、踏み板受け、上段前後の横桟を合わせ、#105251を4本仮締めします。', '뒤쪽 아래 가로대, 앞 발판 받침, 위 가로대 두 개를 맞추고 #105251 나사 네 개를 살짝 조이세요.', 'Untere hintere Strebe, vordere Stufenauflage und beide oberen Streben ansetzen. Vier Schrauben #105251 locker eindrehen.', 'Passa in det nedre bakstaget, främre stegbäraren och båda överstagen. Skruva i fyra #105251 löst.'],
    2: ['Press one #101350 dowel into each end of the lower tread by hand. Leave half of each dowel showing.', '下段踏み板の両端に#101350を1本ずつ手で押し込み、半分を出しておきます。', '아래 발판 양 끝에 #101350 목다보를 하나씩 손으로 눌러 절반만 넣으세요.', 'Je einen Holzdübel #101350 von Hand zur Hälfte in beide Enden der unteren Stufe drücken.', 'Tryck för hand in en #101350 till hälften i vardera änden av det nedre steget.'],
    3: ['Face the rounded edge forwards. Guide the left dowel into the side frame and rest the tread on the front support rail.', '丸い縁を手前に向け、左の木ダボを側枠に入れて踏み板を前の横桟に載せます。', '둥근 모서리를 앞으로 두고 왼쪽 목다보를 옆틀에 맞춰 발판을 앞 가로대에 얹으세요.', 'Rundkante nach vorn drehen. Den linken Dübel in den Rahmen führen und die Stufe auf die vordere Strebe legen.', 'Vänd den rundade kanten framåt. För in vänster plugg i gaveln och lägg steget på det främre staget.'],
    4: ['Line up the tread dowel first, then bring the right frame onto the ends of all four rails.', '踏み板の木ダボを先に合わせ、4本の横桟の端に右枠をかぶせます。', '발판 목다보부터 맞추고 네 가로대 끝에 오른쪽 틀을 끼우세요.', 'Zuerst den Stufendübel ausrichten, dann den rechten Rahmen auf die vier Strebenenden schieben.', 'Passa först in stegpluggen och för sedan höger gavel över de fyra stagändarna.'],
    5: ['Use hex key #100092 to tighten the four #105251 screws on the right, alternating between upper and lower joints.', '六角レンチ#100092で右側の#105251を4本、上下交互に締めます。', '육각 렌치 #100092로 오른쪽 #105251 나사 네 개를 위아래 번갈아 조이세요.', 'Mit Inbusschlüssel #100092 die vier rechten Schrauben #105251 abwechselnd oben und unten anziehen.', 'Dra åt de fyra högra skruvarna #105251 med insexnyckel #100092, växelvis uppe och nere.'],
    6: ['Drive one #105111 bolt upwards through the middle front rail into the underside of the lower tread.', '中段前の横桟の下から#105111を1本通し、下段踏み板を固定します。', '앞쪽 중간 가로대 아래에서 #105111 볼트 한 개를 위로 돌려 아래 발판을 고정하세요.', 'Einen Bolzen #105111 von unten durch die mittlere vordere Strebe in die untere Stufe drehen.', 'Skruva en #105111 underifrån genom det främre mellanstaget och in i det nedre steget.'],
    7: ['Seat the top tread and insert two #105111 bolts from below. Stand the stool on level ground and retighten the joints.', '上段踏み板を載せ、下から#105111を2本入れます。平らな床で接地を確認して本締めします。', '위 발판을 얹고 아래에서 #105111 볼트 두 개를 끼우세요. 평평한 바닥에 세워 접지를 확인하고 마저 조이세요.', 'Obere Stufe auflegen und zwei Bolzen #105111 von unten einsetzen. Den Hocker eben aufstellen und die Verbindungen nachziehen.', 'Lägg på det övre steget och skruva i två #105111 underifrån. Ställ pallen plant och efterdra förbanden.']
  },
  lack: {
    0: ['Lay the top face down on a clean blanket. Check the four corner holes and keep grit away from the finish.', '清潔な毛布の上に天板を伏せ、四隅の穴と敷物に異物がないか確認します。', '깨끗한 담요 위에 상판을 엎고 모서리 구멍 네 개와 담요에 이물질이 없는지 확인하세요.', 'Die Platte mit der Oberseite auf eine saubere Decke legen. Vier Eckbohrungen prüfen und harte Krümel entfernen.', 'Lägg skivan med ovansidan på en ren filt. Kontrollera de fyra hörnhålen och borsta bort hårda smulor.'],
    1: ['Fit one double-ended bolt in each corner hole. Leave the same length showing on all four.', '四隅の穴に両ねじボルトを1本ずつ入れ、出ている長さをそろえます。', '모서리 구멍마다 양끝 나사 볼트를 하나씩 넣고 드러나는 길이를 맞추세요.', 'Je einen Doppelgewindebolzen in jede Eckbohrung drehen. Alle vier gleich weit herausstehen lassen.', 'Skruva en dubbelgängad skruv i varje hörnhål. Låt alla fyra sticka ut lika långt.'],
    4: ['Screw on both rear legs. Turn the table upright by the top and press each corner to check that all four feet touch.', '両方の後脚をねじ込み、天板を支えて起こします。四隅を軽く押し、接地を確認します。', '뒷다리 두 개를 돌려 끼우고 상판을 받쳐 세운 뒤 모서리를 눌러 네 다리가 바닥에 닿는지 보세요.', 'Beide Hinterbeine anschrauben. Den Tisch an der Platte aufrichten und an jeder Ecke den Stand prüfen.', 'Skruva fast båda bakbenen. Vänd bordet genom att hålla i skivan och tryck på hörnen för att kontrollera att alla fötter står i golvet.']
  },
  eket: {
    0: ['Place the base on the four pads with its groove at the back, facing up.', '4個の脚を四隅に合わせ、背板溝を後ろ・上向きにして底板を載せます。', '받침 네 개에 밑판 모서리를 맞추고 뒤판 홈이 뒤쪽에서 위를 향하게 하세요.', 'Die Bodenplatte auf vier Füße legen. Die Rückwandnut liegt hinten und zeigt nach oben.', 'Lägg botten på de fyra fötterna med ryggspåret baktill och öppningen uppåt.'],
    2: ['Turn both side grooves inwards and towards the back. Lower the side panels onto the bottom pins.', '両側板の溝を内側の奥に向け、底板のダボに差し込みます。', '양쪽 옆판의 홈을 안쪽 뒤로 향하게 하고 밑판 핀 위에 끼우세요.', 'Die Nuten beider Seitenwände nach innen und hinten drehen. Die Seiten auf die unteren Dübel setzen.', 'Vänd sidornas spår inåt och bakåt. Sänk ned sidorna på bottenpluggarna.'],
    5: ['Lower the top over both wedge pins and the upper edge of the back. Press evenly on both sides.', '背板の上縁と2本のくさび形ダボに天板を合わせ、左右を均等に押します。', '뒤판 위 모서리와 쐐기 핀 두 개에 상판을 맞추고 양쪽을 고르게 누르세요.', 'Die Deckplatte über beide Keildübel und die Rückwandkante absenken. Auf beiden Seiten gleichmäßig andrücken.', 'Sänk toppen över båda kilpluggarna och bakstyckets överkant. Tryck jämnt på båda sidor.']
  },
  kallax: {
    0: ['Support the short lower divider on padding. Press the two longer centre dowels into its narrow edge.', '下側の短い仕切り板を敷物に置き、細い木口に中央用の長い木ダボ2本を入れます。', '짧은 아래 칸막이를 매트에 받치고 좁은 모서리에 긴 중앙 목다보 두 개를 끼우세요.', 'Kurze untere Trennwand auf Polster stützen. Die zwei längeren Mitteldübel in die schmale Kante drücken.', 'Stötta den korta nedre mellanväggen på ett mjukt underlag. Tryck in de två längre mittpluggarna i kortänden.'],
    1: ['Fit the horizontal divider over the centre dowels, then add the upper divider in line with the lower one.', '中央の木ダボに横板を通し、上の仕切り板を下の板と一直線に組みます。', '중앙 목다보에 가로 칸막이를 끼운 뒤 위 칸막이를 아래 칸막이와 일직선으로 맞추세요.', 'Den Zwischenboden auf die Mitteldübel setzen und die obere Trennwand in einer Linie mit der unteren aufstecken.', 'Trä mellanplanet över mittpluggarna och sätt den övre mellanväggen i linje med den nedre.'],
    2: ['Fit two dowels at the top and two at the bottom of the cross, then one at each end of the horizontal divider.', '十字の上下に木ダボを各2本、横板の左右の端に各1本入れます。', '십자 칸막이 위아래에 목다보 두 개씩, 가로 칸막이 양 끝에 하나씩 끼우세요.', 'Oben und unten am Kreuz je zwei Dübel setzen, an den Enden des Zwischenbodens je einen.', 'Sätt två pluggar upptill och två nedtill på korset samt en i vardera änden av mellanplanet.'],
    3: ['Seat the cross on the base, then close both side panels around the centre dowels. Align the screw holes before tightening.', '十字の仕切りを底板に載せ、中央のダボに左右の側板を合わせます。ねじ穴をそろえてから固定します。', '십자 칸막이를 밑판에 놓고 가운데 목다보에 양쪽 옆판을 맞추세요. 조이기 전에 나사 구멍을 맞추세요.', 'Das Kreuz in den Unterboden setzen und beide Seitenwände auf die mittleren Dübel schieben. Schraublöcher vor dem Anziehen ausrichten.', 'Sätt korset på botten och för in båda gavlarna över mittpluggarna. Rikta in skruvhålen före åtdragning.'],
    4: ['Keep the counterbores facing up. Lower the two centre holes over the dowels and check that the four corners sit level.', 'ざぐり穴を上に向け、中央の2穴を木ダボに合わせて四隅をそろえます。', '넓게 파인 구멍을 위로 두고 중앙 구멍 두 개를 목다보에 맞춰 네 모서리가 들뜨지 않게 하세요.', 'Senkungen nach oben drehen. Die mittleren Bohrungen auf die beiden Dübel setzen und alle vier Ecken prüfen.', 'Vänd försänkningarna uppåt. Passa mitthålen över pluggarna och kontrollera alla fyra hörnen.'],
    5: ['With a helper, turn the unit onto padding. Start all four base screws from the outside, then tighten diagonally in two passes.', '2人で敷物に倒し、底板の外側から4本すべてを入れ、対角順に2回に分けて締めます。', '두 사람이 매트 위에 눕혀 밑판 바깥에서 나사 네 개를 모두 걸고 대각선 순서로 두 번에 나눠 조이세요.', 'Das Regal zu zweit gepolstert ablegen. Alle vier Bodenschrauben von außen ansetzen und in zwei Durchgängen über Kreuz anziehen.', 'Lägg hyllan på ett mjukt underlag tillsammans. Sätt i de fyra bottenskruvarna från utsidan och dra åt korsvis i två omgångar.']
  },
  alex: {
    0: ['Stand both sides on the base with the runners facing inwards and their open ends at the front.', '底板に側板を立て、レールを内向き、差し込み口を手前にそろえます。', '밑판에 양쪽 옆판을 세우고 레일은 안쪽으로, 입구는 앞쪽으로 향하게 하세요.', 'Beide Seiten auf den Unterboden stellen. Die Schienen zeigen nach innen, die Einschuböffnungen nach vorn.', 'Ställ sidorna på botten med skenorna inåt och öppningarna framåt.'],
    1: ['Fit the back and top. Check both diagonals, then lock the two upper and two lower cams.', '背板と天板をそろえ、対角線を確認してから上下各2個のカムロックを締めます。', '뒤판과 상판을 맞추고 두 대각선을 확인한 다음 위아래 캠락을 두 개씩 잠그세요.', 'Rückwand und Oberboden einsetzen. Beide Diagonalen prüfen und je zwei Exzenter oben und unten schließen.', 'Sätt dit bakstycke och topp. Kontrollera diagonalerna och lås två excentrar upptill och två nedtill.']
  },
  poang: {
    0: ['Lay the left C-shaped side on padding with the long foot pointing back and the curved post forwards. Face the three counterbores outwards.', '左のC字枠を敷物に置き、長い脚を後ろ、湾曲した支柱を前に向けます。ざぐり穴3つは外向きです。', '왼쪽 C자 틀을 매트에 놓고 긴 발은 뒤로, 곡선 기둥은 앞으로 두세요. 넓은 구멍 세 개는 바깥으로 향합니다.', 'Linkes C-förmiges Seitenteil gepolstert ablegen. Langer Fuß nach hinten, gebogene Stütze nach vorn, drei Senkungen nach außen.', 'Lägg vänster C-formade gavel på ett mjukt underlag. Rikta den långa foten bakåt, den böjda stolpen framåt och de tre försänkningarna utåt.'],
    1: ['Join the rear stretcher to the left base and bring in the right side. Leave some play for the seat frame.', '左脚の後端に横桟を当て、右の曲木枠を合わせます。座枠を入れるため少し遊びを残します。', '왼쪽 받침 뒤에 가로대를 대고 오른쪽 곡목 틀을 맞추세요. 좌판 틀을 넣을 여유를 남기세요.', 'Hintere Strebe am linken Fuß ansetzen und rechtes Seitenteil ausrichten. Spiel für den Sitzrahmen lassen.', 'Passa bakstaget mot vänster fot och sätt dit höger gavel. Lämna spel för sittramen.'],
    3: ['Lower the one-piece seat and back between the arms. Match the front seat holes to the posts and the backrest holes to the arm ends.', '座面と背の一体枠を肘掛けの間に入れ、座面前側の穴を前支柱に、背の穴を肘掛けの端に合わせます。', '좌판·등받이 틀을 팔걸이 사이에 넣고 좌판 앞 구멍은 앞 기둥에, 등받이 구멍은 팔걸이 끝에 맞추세요.', 'Den Sitz- und Rückenrahmen zwischen die Armlehnen setzen. Vordere Sitzbohrungen an den Stützen, Rückenbohrungen an den Armlehnenenden ausrichten.', 'Sätt sits- och ryggramen mellan armstöden. Passa sitsens framhål mot stolparna och rygghålen mot armstödens ändar.'],
    4: ['Fit two #119046 bolts through the front posts and two #122604 bolts at the arm ends. Stand the chair level and retighten all six bolts.', '前支柱に#119046を2本、肘掛け後端に#122604を2本入れます。平らな床に置いて全6本を本締めします。', '앞 기둥에 #119046 두 개, 팔걸이 끝에 #122604 두 개를 끼우세요. 평평한 바닥에 세우고 볼트 여섯 개를 모두 조이세요.', 'Vorn zwei Bolzen #119046 durch die Stützen, hinten zwei #122604 durch die Armlehnenenden einsetzen. Den Sessel eben aufstellen und alle sechs Bolzen nachziehen.', 'Sätt två #119046 genom framstolparna och två #122604 vid armstödens ändar. Ställ fåtöljen plant och efterdra alla sex bultar.']
  },
  fjallbo: {
    0: ['Start with all six feet at the same height, rubber side down. Check both centre posts as well as the four corners.', 'ゴム面を下にして6本の脚の高さをそろえ、四隅と中央の2本の接地を確認します。', '고무 면을 아래로 두고 발 여섯 개의 높이를 맞춘 뒤 네 모서리와 가운데 두 기둥의 접지를 확인하세요.', 'Alle sechs Füße gleich hoch einstellen, Gummiseite nach unten. Auch die Mittelstützen auf festen Stand prüfen.', 'Ställ alla sex fötter lika högt med gummit nedåt. Kontrollera mittstolparna liksom de fyra hörnen.'],
    1: ['Arrange the posts in left, centre and right pairs. Set both centre posts at the join between the two bays.', '支柱を左・中央・右に2本ずつ分け、中央の2本を左右の区画の境に立てます。', '기둥을 왼쪽, 가운데, 오른쪽에 두 개씩 놓고 가운데 두 기둥은 두 칸의 경계에 세우세요.', 'Stützen paarweise links, mittig und rechts aufstellen. Beide Mittelstützen sitzen zwischen den zwei Feldern.', 'Ställ stolparna parvis till vänster, i mitten och till höger. Mittparet står i skarven mellan facken.'],
    2: ['Work from the bottom up. Join the front and rear rails to the outer and centre posts, then close each frame with its side rails.', '下段から順に前後の横桟を外側と中央の支柱につなぎ、側桟を合わせます。', '아래부터 앞뒤 가로대를 바깥 기둥과 가운데 기둥에 연결하고 측면 가로대를 맞추세요.', 'Von unten nach oben arbeiten. Vordere und hintere Streben an Außen- und Mittelstützen ansetzen und die seitlichen Streben ergänzen.', 'Arbeta nedifrån. Anslut fram- och bakstagen till ytter- och mittstolparna och sätt dit sidostagen.'],
    4: ['Face the curved cut-out down and into the bay. Fix each bracket to the front rail and post with one short screw in each.', '湾曲したくぼみを区画の内側下方に向け、各金具を前の横桟と支柱に短ねじ1本ずつで留めます。', '오목한 곡선을 칸 안쪽 아래로 향하게 하고 브래킷마다 앞 가로대와 기둥에 짧은 나사를 하나씩 조이세요.', 'Den Bogenausschnitt nach unten ins Fach richten. Jeden Winkel mit je einer kurzen Schraube an vorderer Strebe und Stütze befestigen.', 'Vänd den böjda urtagningen nedåt och in mot facket. Fäst varje beslag med en kort skruv i framstaget och en i stolpen.'],
    5: ['Lower the single mesh panel into the bottom frame with its centreline resting on the middle rail.', '一枚のメッシュ棚を下枠に下ろし、中央の横桟に棚の中心を載せます。', '한 장으로 된 철망을 아래틀에 놓고 중앙선이 가운데 가로대에 닿게 하세요.', 'Gitterboden in den unteren Rahmen setzen. Seine Mittellinie muss auf der Mittelstrebe aufliegen.', 'Sänk ned nätplanet i bottenramen med mitten vilande på mittstaget.'],
    6: ['Fit the notched middle shelves around the centre posts. Lay the uncut board across the top frame, finish facing up.', '中段2枚の切り欠きを中央の支柱に合わせ、いちばん上に切り欠きのない板を化粧面を上にして載せます。', '중간 선반 두 장의 홈을 가운데 기둥에 맞추고 맨 위에는 홈 없는 판의 마감 면을 위로 놓으세요.', 'Die Aussparungen der mittleren Böden an den Mittelstützen ansetzen. Die durchgehende Deckplatte mit der Dekorseite nach oben auflegen.', 'Passa de två mellanplanens urtag runt mittstolparna. Lägg den hela skivan överst med den behandlade sidan uppåt.']
  },
  vittsjo: {
    1: ['Stand the four posts upright and add front, rear and side rails. All four edges of each frame must be level before the glass goes in.', '4本の支柱に前後と左右の桟を取り付けます。ガラスを入れる前に各段の4辺を同じ高さにそろえます。', '기둥 네 개를 세우고 앞뒤와 양옆 가로대를 연결하세요. 유리를 넣기 전에 각 단의 네 변 높이를 맞추세요.', 'Vier Stützen aufstellen und Quer- sowie Seitenstreben einsetzen. Vor dem Einlegen des Glases alle vier Rahmenkanten auf gleiche Höhe bringen.', 'Res fyra stolpar och sätt dit fram-, bak- och sidostag. Alla fyra kanterna ska vara i nivå innan glaset läggs i.'],
    4: ['Fit two rubber pads on the front rail and two on the rear rail at each glass level. Wipe away hard particles.', '各段の前後の桟にゴム受けを2個ずつ付け、硬い異物を拭き取ります。', '각 단의 앞뒤 가로대에 고무 받침을 두 개씩 달고 단단한 이물질을 닦아 내세요.', 'Je Glasboden zwei Gummiauflagen vorne und zwei hinten einsetzen. Harte Partikel entfernen.', 'Sätt två gummiunderlägg framtill och två baktill på varje glasnivå. Torka bort hårda partiklar.']
  },
  raskog: {
    0: ['Set the wheel cross-tube low, with both upright ends pointing up towards the top basket.', '車輪を支える横管を下に置き、左右の支柱の端を上向きにします。', '바퀴 가로관을 바닥 쪽에 놓고 양쪽 기둥 끝이 위 바구니를 향하게 하세요.', 'Das Querrohr für die Rollen nach unten und die beiden Rohrenden nach oben zum obersten Korb richten.', 'Placera hjulens tvärrör nedtill och rikta båda stolpändarna upp mot den översta korgen.'],
    8: ['Slide the middle basket in through the open side. Align both clamps at the chosen height before tightening.', '開いた側から中段のバスケットを入れ、希望の高さで左右の留め具をそろえてから締めます。', '열린 쪽에서 가운데 바구니를 밀어 넣고 원하는 높이에 양쪽 클램프를 맞춘 뒤 조이세요.', 'Mittleren Korb von der offenen Seite einschieben. Vor dem Festziehen beide Klemmen auf die gewünschte Höhe bringen.', 'Skjut in mittkorgen från den öppna sidan. Rikta in båda klämmorna på önskad höjd innan de dras åt.']
  },
  lerberg: { 1: ['Keep the rear posts vertical and lean the front posts towards them. Join each pair with the short top rail.', '後支柱を垂直にし、前支柱を後ろへ傾け、上端を短い横桟でつなぎます。', '뒤 기둥은 수직으로 세우고 앞 기둥만 뒤로 기울인 다음 꼭대기를 짧은 가로대로 연결하세요.', 'Hintere Stützen senkrecht stellen, vordere nach hinten neigen. Jedes Paar oben mit der kurzen Strebe verbinden.', 'Ställ bakstolparna lodrätt och luta framstolparna bakåt. Förbind varje par upptill med det korta staget.'] },
  trofast: {
    0: ['Press in four foot pads. Align the front plinth with the front of the unit, then lower the base.', '脚パッド4個を付け、台輪と本体の前縁をそろえて底板を下ろします。', '발 패드 네 개를 누르고 앞 걸레받이를 몸체 앞면과 맞춘 뒤 밑판을 내리세요.', 'Vier Fußpolster eindrücken. Die vordere Sockelleiste bündig zur Front ausrichten und die Bodenplatte auflegen.', 'Tryck i fyra tassar. Rikta in sockeln i liv med stommens framkant och lägg på bottenskivan.'],
    2: ['Lower the outer sides and both dividers onto the dowels. Line up their front edges to form three equal bays.', '左右の側板と仕切り2枚をダボに載せ、前縁をそろえて等幅の3区画を作ります。', '바깥 옆판과 칸막이 두 장을 목다보에 놓고 앞 모서리를 맞춰 폭이 같은 세 칸을 만드세요.', 'Seitenwände und beide Trennwände auf die Dübel setzen. Die Vorderkanten bündig zu drei gleich breiten Fächern ausrichten.', 'Sätt gavlar och båda mellanväggarna på pluggarna. Rikta in framkanterna så att tre lika breda fack bildas.'],
    3: ['Tap in the upper dowels. Place one fascia at the front of each bay, then press the top down evenly.', '上端の木ダボを入れ、各区画の手前に前縁材を置いて天板を均等に押し込みます。', '윗목다보를 끼우고 각 칸 앞에 마감대를 놓은 뒤 상판을 고르게 눌러 끼우세요.', 'Obere Dübel einklopfen, pro Fach eine Frontblende anlegen und die Oberplatte gleichmäßig aufdrücken.', 'Knacka i de övre pluggarna, lägg en framlist framför varje fack och tryck ned toppen jämnt.'],
    5: ['Clip in each pair of runners from the bottom up, stops at the back. Leave the lower two levels empty for the deep boxes.', 'ストッパーを奥に向け、下段から左右のレールをはめます。深型ボックスの下の2段は空けておきます。', '멈춤턱을 뒤로 두고 아래부터 좌우 레일을 끼우세요. 깊은 상자를 위해 아래 두 단은 비워 둡니다.', 'Schienenpaare von unten nach oben einklicken, Anschläge nach hinten. Die unteren zwei Ebenen für die tiefen Boxen frei lassen.', 'Klicka i skenparen nedifrån och upp med stoppen bakåt. Lämna de två nedre nivåerna fria för de djupa backarna.']
  },
  ivar: {
    0: ['Join each pair of pine posts with its ladder rungs, keeping the rows of holes on the inside.', '左右それぞれの支柱を横桟でつなぎ、穴列を内側に向けます。', '소나무 기둥을 쌍으로 가로대와 연결하고 구멍 줄이 안쪽을 향하게 하세요.', 'Je zwei Kiefernstützen mit den Sprossen verbinden. Die Lochreihen zeigen nach innen.', 'Förbind varje par furustolpar med sina tvärslåar och vänd hålraderna inåt.'],
    2: ['Tap four metal pins into the same row of holes at each upper shelf level. Strike along the pin axis with a wooden mallet.', '各段の四隅で同じ高さの穴に金属製棚ダボを入れ、木づちで軸に沿って軽くたたきます。', '위 선반의 각 단에 금속 핀 네 개를 같은 높이로 넣고 나무망치로 핀 방향을 따라 가볍게 두드리세요.', 'Je vier Metallträger pro oberem Boden auf gleicher Höhe einsetzen. Mit dem Holzhammer in Stiftrichtung leicht einklopfen.', 'Sätt fyra metallbärare på samma höjd vid varje övre hyllplan. Knacka lätt rakt in med träklubba.'],
    4: ['Fit the cabinet base and inner shelf onto the pins, then slide in the tray support above them.', '下部の底板と内棚を棚ダボに載せ、上にトレーの受け板を差し込みます。', '아래 수납장의 밑판과 안쪽 선반을 핀에 놓고 그 위로 트레이 받침판을 끼우세요.', 'Schrankboden und Innenboden auf die Träger setzen, anschließend die Auflage für die Schale darüber einschieben.', 'Lägg skåpets botten och innerplan på bärarna och skjut sedan in brickstödet ovanför.'],
    6: ['Turn the tray open side up and slide it onto the support above the doors from the front.', 'トレーの開口部を上にして、扉上の受け板へ手前から差し込みます。', '트레이 입구를 위로 두고 문 위 받침판에 앞쪽에서 밀어 넣으세요.', 'Die Schale mit der Öffnung nach oben von vorn auf die Auflage über den Türen schieben.', 'Vänd brickans öppning uppåt och skjut in den framifrån på stödet ovanför dörrarna.']
  },
  malm: {
    0: ['Set the front face of the plinth flush with the drawer fronts, leaving only a narrow seam at the top.', '台輪の前面を引き出しの前板とそろえ、上に細い継ぎ目を残します。', '걸레받이 앞면을 서랍 앞면과 맞추고 위쪽에만 가는 이음새를 남기세요.', 'Die Sockelfront bündig zu den Schubladenfronten ausrichten. Oben bleibt nur eine schmale Fuge.', 'Rikta in sockelns framsida i liv med lådfronterna så att bara en smal fog återstår upptill.'],
    1: ['Face the cam bores and back groove inwards. Bring the side panel up against the edge of the base.', 'カム穴と背板溝を内側に向け、側板を底板の縁に寄せます。', '캠락 구멍과 뒤판 홈을 안쪽으로 향하게 하고 옆판을 밑판 모서리에 맞추세요.', 'Exzenterbohrungen und Rückwandnut nach innen richten und die Seitenwand an die Bodenkante setzen.', 'Vänd excenterhålen och ryggspåret inåt och för sidan mot bottenkanten.'],
    3: ['Seat the three rails against the rear rebates. Keep the groove clear for the back panel.', '3本の桟を後ろの段欠きに当て、背板の溝をふさがないようにします。', '가로대 세 개를 뒤쪽 턱에 맞춰 뒤판 홈을 가리지 않게 하세요.', 'Drei Streben an die hinteren Falze setzen. Die Nut für die Rückwand frei halten.', 'Lägg de tre stagen mot de bakre falsarna och håll spåret för bakstycket fritt.'],
    4: ['Set the grip rails 19 mm behind the drawer fronts to leave a continuous finger recess.', '手掛けの桟を引き出しの前面から19 mm奥に置き、端まで手が掛かる溝を作ります。', '손잡이 홈 가로대를 서랍 앞면보다 19 mm 안쪽에 놓아 가로로 이어지는 홈을 남기세요.', 'Griffleisten 19 mm hinter die Schubladenfronten setzen, damit eine durchgehende Griffmulde entsteht.', 'Sätt grepplisterna 19 mm innanför lådfronterna för att skapa ett genomgående greppspår.'],
    7: ['Hold the top level and engage all four dowels in the holes underneath before pressing down.', '天板を水平に持ち、裏の4つの穴すべてに木ダボが入ってから押し下げます。', '상판을 수평으로 들고 아래 구멍 네 개에 목다보가 모두 들어가면 눌러 주세요.', 'Deckplatte waagerecht halten und alle vier Dübel in die Bohrungen der Unterseite führen. Erst dann andrücken.', 'Håll toppskivan vågrätt och passa in alla fyra pluggarna i undersidans hål innan du trycker ned.']
  },
  besta: {
    0: ['Seat the eight feet in two rows of four along the base. Press every pad flat.', '底板に脚を4個ずつ2列に並べ、すべて平らに押し込みます。', '밑판에 발을 네 개씩 두 줄로 맞추고 패드를 모두 평평하게 누르세요.', 'Acht Füße in zwei Viererreihen an der Bodenplatte einsetzen. Alle Polster flach andrücken.', 'Sätt åtta fötter i två rader om fyra längs botten och tryck fast alla tassar plant.'],
    1: ['Place the long base on the feet with the four rows of dowel holes facing up.', '4列のダボ穴を上に向け、長い底板を脚に載せます。', '네 줄의 목다보 구멍을 위로 향하게 하고 긴 밑판을 받침 위에 놓으세요.', 'Die lange Bodenplatte mit den vier Dübelreihen nach oben auf die Füße setzen.', 'Lägg den långa botten på fötterna med de fyra hålraderna uppåt.'],
    3: ['Lower both sides onto the outer rows of dowels with the shelf-pin holes facing inwards.', '棚受け穴を内側に向け、外側のダボ列に両側板を下ろします。', '선반 핀 구멍을 안쪽으로 두고 양쪽 옆판을 바깥쪽 목다보 줄에 끼우세요.', 'Beide Seiten mit den Lochreihen nach innen auf die äußeren Dübelreihen absenken.', 'Sänk gavlarna över de yttre pluggraderna med hyllbärarhålen inåt.'],
    7: ['Turn the rectangular cable opening towards the bottom. Feed both edges of the centre back into their grooves.', '長方形の配線穴を下側に向け、中央の背板の両端を溝に入れます。', '직사각형 전선 구멍을 아래로 두고 가운데 뒤판 양쪽을 홈에 끼우세요.', 'Die rechteckige Kabelöffnung nach unten richten und beide Kanten der mittleren Rückwand in die Nuten führen.', 'Vänd den rektangulära kabelöppningen nedåt och för in mittbakstyckets båda kanter i spåren.'],
    9: ['Match the top to the front edges of all four uprights. Centre its rear cable recess over the middle bay.', '天板の前縁を4枚の縦板にそろえ、後端の配線溝を中央の区画に合わせます。', '상판 앞면을 네 세로판과 맞추고 뒤쪽 전선 홈을 가운데 칸 위에 놓으세요.', 'Die Oberplatte vorne an allen vier Wänden bündig ausrichten. Der hintere Kabelauslass sitzt über dem mittleren Fach.', 'Rikta in toppens framkant med alla fyra sidorna och placera det bakre kabelurtaget över mittfacket.']
  },
};
fitting.raskog[1] = fitting.raskog[0];
fitting.malm[2] = fitting.malm[1];

const release: Record<string, Record<number, Row>> = {
  bekvam: {
    1: ['Remove the four left #105251 screws, then take off each of the four rails in turn.', '左側の#105251を4本抜き、横桟を1本ずつ取り外します。', '왼쪽 #105251 나사 네 개를 푼 뒤 가로대를 하나씩 분리하세요.', 'Vier linke Schrauben #105251 lösen und die vier Streben einzeln abnehmen.', 'Skruva ur de fyra vänstra #105251 och ta bort stagen ett i taget.'],
    7: ['Remove the two #105111 bolts from below and lift off the top tread before separating the frame.', '下から#105111を2本抜き、枠を分ける前に上段踏み板を持ち上げます。', '아래에서 #105111 볼트 두 개를 풀고 틀을 분리하기 전에 위 발판을 들어내세요.', 'Beide Bolzen #105111 von unten lösen und die obere Stufe abheben, bevor der Rahmen zerlegt wird.', 'Skruva ur båda #105111 underifrån och lyft av det övre steget innan ramen tas isär.']
  },
  lack: { 1: ['Leave firmly seated bolts in place with protective caps. Remove any loose bolts and bag them.', '固いボルトは保護キャップを付けて残し、緩んだボルトは抜いて袋に入れます。', '단단히 박힌 볼트는 보호캡을 씌워 두고 헐거운 볼트만 빼서 봉투에 담으세요.', 'Festsitzende Bolzen mit Schutzkappen versehen. Lose Bolzen herausnehmen und verpacken.', 'Sätt skydd på bultar som sitter fast. Ta ur lösa bultar och lägg dem i en påse.'] },
  alex: {
    1: ['Release the top and bottom cams. Lift off the top, then support the back and draw it away from the cabinet.', '上下のカムロックを緩めます。天板を上げ、背板を支えながら後ろへ抜きます。', '위아래 캠락을 풀고 상판을 들어 낸 뒤 뒤판을 받쳐 뒤로 빼세요.', 'Obere und untere Exzenter öffnen. Oberboden abheben, dann die Rückwand stützen und nach hinten entnehmen.', 'Öppna låsen upptill och nedtill. Lyft av toppen, stötta bakstycket och dra ut det bakåt.'],
    2: ['Empty the drawer and pull it to the stop. Release both catches and support the base as you draw it free.', '引き出しを空にして止まるまで引き、左右の留め具を外しながら底を支えて取り出します。', '서랍을 비우고 멈춤턱까지 당긴 뒤 양쪽 걸쇠를 풀고 밑을 받쳐 빼세요.', 'Schublade leeren und bis zum Anschlag ausziehen. Beide Rastungen lösen und die Lade beim Herausnehmen von unten stützen.', 'Töm lådan och dra ut till stoppet. Lossa spärrarna på båda sidor och stötta botten när du drar ut den.']
  },
  poang: { 2: ['Hold both sides steady and remove the two rear bolts with a 4 mm hex key.', '両側を支え、4 mmの六角レンチで後端のボルト2本を抜きます。', '양쪽 틀을 잡고 4 mm 육각 렌치로 뒤쪽 볼트 두 개를 푸세요.', 'Beide Seiten abstützen und die zwei hinteren Bolzen mit einem 4-mm-Inbusschlüssel entfernen.', 'Stötta gavlarna och skruva ur de två bakre bultarna med en 4 mm insexnyckel.'] },
  fjallbo: { 4: ['Hold each corner bracket, remove its two short screws and lift it off the front of the frame.', '各金具を支え、短ねじ2本を抜いて枠の前面から取り外します。', '브래킷을 받치고 짧은 나사 두 개를 풀어 틀 앞쪽에서 떼세요.', 'Jeden Winkel festhalten, beide kurzen Schrauben entfernen und den Winkel vorne abnehmen.', 'Håll varje beslag, lossa de två korta skruvarna och ta bort det framifrån.'] },
  vittsjo: { 5: ['Work from top to bottom. Support each glass shelf at both ends, draw it out level and store it upright with protective spacers.', '上段から順にガラスの両端を持って水平に抜きます。保護材を挟んで立てて保管します。', '위에서 아래로 유리 양 끝을 잡고 수평으로 꺼낸 뒤 보호재를 사이에 넣어 세워 보관하세요.', 'Von oben nach unten arbeiten. Jeden Glasboden beidseitig halten, waagerecht herausziehen und mit Schutzlagen hochkant lagern.', 'Arbeta uppifrån. Håll glaset i båda ändar, dra ut det vågrätt och förvara det stående med skydd emellan.'] },
  trofast: { 5: ['Remove the boxes, release the clips and draw each runner inwards into its bay.', 'ボックスを外し、爪を押してレールを区画の内側へ引き外します。', '상자를 뺀 뒤 걸쇠를 누르고 레일을 칸 안쪽으로 당겨 분리하세요.', 'Boxen entnehmen, Rastnasen lösen und jede Schiene zur Fachmitte abziehen.', 'Ta ur backarna, lossa spärrarna och dra skenorna in mot mitten av facket.'] },
  ivar: { 4: ['Remove the tray support first. Then hold the inner shelf and cabinet base at both sides and draw them forwards.', 'トレー受けを先に抜き、内棚と底板を両端から支えて手前へ取り出します。', '트레이 받침판을 먼저 빼고 안쪽 선반과 밑판을 양쪽에서 받쳐 앞으로 꺼내세요.', 'Zuerst die Schalenauflage entnehmen. Dann Innenboden und Schrankboden beidseitig halten und nach vorn herausziehen.', 'Ta först ut brickstödet. Håll sedan innerplanet och skåpbotten i båda sidor och dra ut dem framåt.'] },
  malm: { 11: ['Pull the empty drawer to the stop, lift it slightly and bring it clear of both rollers.', '引き出しを空にして止まるまで引き、少し持ち上げて両側のローラーから外します。', '빈 서랍을 멈춤턱까지 당기고 살짝 들어 양쪽 롤러에서 빼세요.', 'Leere Schublade bis zum Anschlag ausziehen, etwas anheben und von beiden Rollen abnehmen.', 'Dra den tomma lådan till stoppet, lyft den lite och ta loss den från båda rullarna.'] },
};
for (const index of [3, 4, 5, 6]) release.alex[index] = release.alex[2];
for (const index of [14, 17, 20]) release.malm[index] = release.malm[11];

const categories: Record<string, Row> = {
  stool: ['Stools', 'スツール', '스툴', 'Hocker', 'Pallar'], table: ['Tables', 'テーブル', '테이블', 'Tische', 'Bord'], storage: ['Storage', '収納家具', '수납', 'Aufbewahrung', 'Förvaring'],
  shelf: ['Shelving', 'シェルフ', '선반', 'Regale', 'Hyllor'], chair: ['Seating', 'チェア', '의자', 'Sitzmöbel', 'Sittmöbler'], desk: ['Desks', 'デスク', '책상', 'Schreibtische', 'Skrivbord'],
};
function makePatch(model: FurnitureModelDefinition, locale: NonSourceLocale): ModelLocalePatch {
  const i = languages.indexOf(locale), id = model.meta.id, profile = profiles[id], guide = stageText[id];
  const specs = new Map(model.parts.map(p => [p.id, p]));
  const keyOf = (partId: string) => termKey(specs.get(partId)!, id);
  const titles = Object.fromEntries(model.parts.map(p => {
    const key = termKey(p, id);
    return [p.id, terms[key][i] + location(p, id, key, i)];
  }));
  function inventory(ids: string[]) {
    const counts = new Map<string, number>();
    for (const partId of ids) {
      const spec = specs.get(partId)!;
      const number = spec.ikeaCode?.match(/#?\d{5,}/)?.[0];
      const label = terms[keyOf(partId)][i] + (number ? ' ' + number : '');
      counts.set(label, (counts.get(label) ?? 0) + 1);
    }
    return [...counts].map(([name, n]) => name + ' × ' + n).join(' · ');
  }
  const parts = Object.fromEntries(model.parts.map(p => {
    const key = termKey(p, id), handling = joints[guide[p.stepIndex][0]];
    const numericDimensions = /\p{Script=Han}/u.test(p.dimensions) ? p.dimensions.match(/^[Ø\d][\d. Ø×]*mm/)?.[0] : undefined;
    return [p.id, { ...(numericDimensions ? { dimensions: numericDimensions } : {}), name: titles[p.id], material: materialWords[materialKey(p, id, key)][i], tip: handling.check[i], disassembleTip: handling.pack[i] }];
  }));
  const steps = Object.fromEntries(model.steps.map(s => {
    const [operation, title] = guide[s.index], copy = joints[operation];
    const subject = inventory(s.partIds);
    return [s.index, {
      title: title[i], disassembleTitle: copy.remove[i] + ' · ' + titles[s.partIds[0]],
      description: fitting[id]?.[s.index]?.[i] ?? copy.fit[i], disassembleDescription: release[id]?.[s.index]?.[i] ?? copy.undo[i], tip: copy.check[i], disassembleTip: copy.pack[i],
      hardwareSummary: subject
    }];
  }));
  const tasks = Object.fromEntries(model.buildTasks.map(task => {
    const p = specs.get(task.primaryPartId)!, key = termKey(p, id);
    const [stageOp, title] = guide[p.stepIndex];
    const action = task.interaction;
    const op = action === 'cam-lock' ? 'cam' : action === 'tap-hammer' ? (key === 'pin' ? 'press' : 'dowel') :
      action === 'screw' ? (stageOp === 'startBolts' || stageOp === 'runnerScrew' || stageOp === 'twist' ? stageOp : 'screw') :
        action === 'click-latch' ? (key === 'mesh' || key === 'shelf' ? 'shelf' : ['wheel', 'door', 'cushion'].includes(stageOp) ? stageOp : 'press') :
          action === 'slide-track' ? (key === 'back' || key === 'cableBack' ? 'back' : key === 'glass' ? 'glass' : 'slide') :
            (['cam', 'screw', 'press', 'dowel'].includes(stageOp) ? 'panel' : stageOp);
    const group = task.partIds.length === 1 ? titles[p.id] : inventory(task.partIds);
    const label = group === inventory(model.steps[p.stepIndex].partIds) || model.steps[p.stepIndex].partIds.length === 1 ? title[i] : group;
    const completeStep = task.partIds.length === model.steps[p.stepIndex].partIds.length;
    const sublabel = completeStep ? (fitting[id]?.[p.stepIndex]?.[i] ?? joints[op].fit[i]) : joints[op].fit[i];
    return [task.id, { label, sublabel, hardwareHint: inventory(task.partIds) }];
  }));
  return {
    meta: {
      ...(id === 'eket' ? { dimensions: '35 × 35 × 35 cm (' + ['cabinet body', '本体', '몸체', 'Korpus', 'stomme'][i] + ')' } : {}), cnName: profile.name[i], subtitle: profile.finish[i], materialSummary: profile.materials[i],
      tagline: profile.tagline[i], categoryLabel: categories[model.meta.category][i]
    }, steps, buildTasks: tasks, parts, resolvePart: key => parts[key]
  };
}
const patchCache = new Map<string, ModelLocalePatch | null>();

export function getFlagshipLocalePatch(
  model: FurnitureModelDefinition,
  locale: NonSourceLocale,
): ModelLocalePatch | undefined {
  const id = model.meta.id;
  if (!profiles[id] || !stageText[id]) return undefined;
  const cacheKey = `${id}:${locale}:${model.parts.length}:${model.parts[0]?.id ?? 'stub'}`;
  if (patchCache.has(cacheKey)) return patchCache.get(cacheKey) ?? undefined;
  if (model.parts.length === 0) {
    const i = languages.indexOf(locale);
    const profile = profiles[id];
    const stubPatch: ModelLocalePatch = {
      meta: {
        ...(id === 'eket' ? { dimensions: '35 × 35 × 35 cm (' + ['cabinet body', '本体', '몸체', 'Korpus', 'stomme'][i] + ')' } : {}),
        cnName: profile.name[i],
        subtitle: profile.finish[i],
        materialSummary: profile.materials[i],
        tagline: profile.tagline[i],
        categoryLabel: categories[model.meta.category][i],
      },
    };
    patchCache.set(cacheKey, stubPatch);
    return stubPatch;
  }
  try {
    const patch = makePatch(model, locale);
    patchCache.set(cacheKey, patch);
    return patch;
  } catch {
    // Parametric fallback for a lazy-loading bespoke ID: let parametricLocale handle it.
    patchCache.set(cacheKey, null);
    return undefined;
  }
}
