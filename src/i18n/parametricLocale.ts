import { IKEA_CATALOG } from '../data/ikeaCatalog';
import type { BuildInteractionKind, FurnitureModelDefinition, PartSpec, StepSpec } from '../types/furniture';
import { localizeCatalogItem, localizeCategory, localizeMaterial } from './catalogLocale';
import type { NonSourceLocale } from './types';

const language: Record<NonSourceLocale, number> = { en: 0, ja: 1, ko: 2, de: 3, sv: 4 };
const catalog = new Map(IKEA_CATALOG.map((item) => [item.id, item]));

export function hasSourceText(text: string): boolean {
  return /\p{Script=Han}/u.test(text);
}

function readRows(text: string): Map<string, string[]> {
  return new Map(text.trim().split('\n').map((line) => {
    const [key, ...values] = line.split('|');
    return [key, values];
  }));
}

const nouns = readRows(`
构件|Parts|部品|부품|Bauteile|Delar
内六角锁紧螺丝|Hex socket screw|六角穴付きネジ|육각 소켓 나사|Innensechskantschraube|Insexskruv
偏心锁扣|Cam lock|カムロック|캠락|Exzenterverbinder|Excenterlås
定位木销|Wooden dowel|木ダボ|목다보|Holzdübel|Träplugg
厚桌面|Thick tabletop|厚手の天板|두꺼운 상판|Starke Tischplatte|Tjock bordsskiva
方桌腿|Square table leg|角脚|사각 테이블 다리|Vierkant-Tischbein|Fyrkantigt bordsben
双头螺杆|Double-ended screw|両ねじボルト|양단 나사 볼트|Doppelgewindeschraube|Dubbelgängad skruv
下层储物板|Lower shelf|下段の棚板|하단 선반|Unteres Ablagebrett|Nedre hyllplan
右梯形侧框|Right tapered side frame|右側の台形フレーム|오른쪽 사다리꼴 프레임|Rechter trapezförmiger Seitenrahmen|Höger trapetsformad sidostomme
左梯形侧框|Left tapered side frame|左側の台形フレーム|왼쪽 사다리꼴 프레임|Linker trapezförmiger Seitenrahmen|Vänster trapetsformad sidostomme
后侧承重横档|Rear support rail|後ろの補強桟|뒷쪽 지지 가로대|Hintere Stützstrebe|Bakre stödlist
前侧承重横档|Front support rail|前の補強桟|앞쪽 지지 가로대|Vordere Stützstrebe|Främre stödlist
下踏板|Lower tread|下段の踏み板|하단 발판|Untere Trittstufe|Nedre steg
带提手孔的上踏板|Upper tread with handhold|持ち手穴付きの上段踏み板|손잡이 구멍이 있는 상단 발판|Obere Trittstufe mit Grifföffnung|Övre steg med grepphål
厚顶框|Thick top panel|厚手の上部フレーム板|두꺼운 상단 프레임판|Starke obere Rahmenplatte|Tjock övre ramskiva
厚底框|Thick bottom panel|厚手の底部フレーム板|두꺼운 하단 프레임판|Starke untere Rahmenplatte|Tjock nedre ramskiva
右厚框板|Thick right side panel|厚手の右側板|두꺼운 오른쪽 측판|Starke rechte Seitenplatte|Tjock högersida
左厚框板|Thick left side panel|厚手の左側板|두꺼운 왼쪽 측판|Starke linke Seitenplatte|Tjock vänstersida
贯通横隔板|Full-width horizontal divider|全幅の横仕切り板|전체 너비 가로 칸막이|Durchgehender waagerechter Fachboden|Genomgående vågrät avdelare
竖隔板|Vertical divider|縦仕切り板|세로 칸막이|Senkrechte Trennwand|Lodrät avdelare
左高侧板|Tall left side panel|左の長い側板|왼쪽 긴 측판|Hohe linke Seitenplatte|Hög vänstersida
右高侧板|Tall right side panel|右の長い側板|오른쪽 긴 측판|Hohe rechte Seitenplatte|Hög högersida
柜体底板|Cabinet bottom panel|キャビネット底板|수납장 하판|Schrankboden|Skåpets bottenplatta
柜体顶板|Cabinet top panel|キャビネット天板|수납장 상판|Schrankoberplatte|Skåpets toppskiva
内缩前踢脚板|Recessed front plinth|奥まった前側の台輪|안쪽 앞 걸레받이|Zurückgesetzte vordere Sockelblende|Indragen främre sockel
搁板|Shelf|可動棚|선반|Einlegeboden|Hyllplan
金属层板托钉|Metal shelf support|金属製棚受けピン|금속 선반 받침핀|Metallbodenträger|Hyllbärare av metall
滑入式薄背板|Slide-in back panel|差し込み式の薄い背板|끼움식 얇은 뒤판|Dünne Einschubrückwand|Tunt bakstycke för spårmontage
右侧板|Right side panel|右側板|오른쪽 측판|Rechte Seitenplatte|Högersida
左侧板|Left side panel|左側板|왼쪽 측판|Linke Seitenplatte|Vänstersida
柜体背板|Cabinet back panel|キャビネット背板|수납장 뒤판|Schrankrückwand|Skåpets bakstycke
抽屉|Drawer|引き出し|서랍|Schublade|Låda
边柜抽屉|Pedestal drawer|サイドキャビネットの引き出し|보조 수납장 서랍|Schublade des Seitenschranks|Låda i sidoskåpet
短柜脚|Short cabinet leg|短いキャビネット脚|짧은 수납장 다리|Kurzer Schrankfuß|Kort skåpsben
内部分隔层板|Internal shelf divider|内部の仕切り棚板|내부 칸막이 선반|Innerer Fachboden|Invändigt hyllplan
柜门|Door|扉|도어|Tür|Dörr
带翻边圆托盘|Round tray with raised rim|縁付き丸トレイ|테두리 원형 트레이|Rundes Tablett mit Rand|Rund bricka med kant
圆圈承托架|Support ring|トレイ受けリング|트레이 받침 링|Tragring|Stödring
纵向交叉腿架|Longitudinal leg frame|縦方向の交差脚フレーム|세로 교차 다리 프레임|Längsbeinrahmen|Längsgående benstomme
横向交叉腿架|Transverse leg frame|横方向の交差脚フレーム|가로 교차 다리 프레임|Querbeinrahmen|Tvärgående benstomme
中央锁紧螺栓|Centre locking bolt|中央固定ボルト|중앙 고정 볼트|Mittiger Sicherungsbolzen|Centrumskruv
可拆卸下层圆搁盘|Removable lower tray|取り外し可能な下段トレイ|분리형 하단 트레이|Abnehmbares unteres Tablett|Löstagbar nedre bricka
右 U 形管架|Right U-shaped tube frame|右のU字型パイプフレーム|오른쪽 U자형 튜브 프레임|Rechter U-Rohrrahmen|Höger U-formad rörstomme
左 U 形管架|Left U-shaped tube frame|左のU字型パイプフレーム|왼쪽 U자형 튜브 프레임|Linker U-Rohrrahmen|Vänster U-formad rörstomme
底部万向滚轮|Swivel castor|自在キャスター|회전 바퀴|Lenkrolle|Länkhjul
围边托盘|Tray with raised sides|縁付きトレイ|테두리 트레이|Tablett mit erhöhtem Rand|Bricka med upphöjd kant
托盘支撑条|Tray support rail|トレイ受け桟|트레이 지지대|Auflageschiene für Tablett|Stödlist för bricka
长桌面|Long desktop|長いデスク天板|긴 책상 상판|Lange Schreibtischplatte|Lång skrivbordsskiva
左侧桌腿架|Left desk leg frame|左のデスク脚フレーム|왼쪽 책상 다리 프레임|Linkes Schreibtischgestell|Vänster benstomme
右侧抽屉边柜框|Right drawer pedestal frame|右の引き出しキャビネット枠|오른쪽 서랍 수납장 프레임|Rechter Schubladenkorpus|Höger lådstomme
右侧桌腿架|Right desk leg frame|右のデスク脚フレーム|오른쪽 책상 다리 프레임|Rechtes Schreibtischgestell|Höger benstomme
后侧加固横梁|Rear brace|背面の補強桟|뒤쪽 보강대|Hintere Verstrebung|Bakre förstärkningsstag
圆角椅座|Rounded seat|角の丸い座面|모서리가 둥근 좌판|Abgerundeter Sitz|Rundad sits
微外八椅腿|Splayed chair leg|外開きのチェア脚|바깥으로 벌어진 의자 다리|Ausgestelltes Stuhlbein|Utåtvinklat stolsben
圆角亚麻坐垫|Rounded linen seat cushion|角の丸いリネン座クッション|모서리가 둥근 리넨 방석|Abgerundetes Leinensitzkissen|Rundad sittdyna i linne
向后倾斜的靠背|Angled backrest|後ろに傾いた背もたれ|뒤로 기울어진 등받이|Geneigte Rückenlehne|Lutat ryggstöd
亚麻靠背软垫|Linen back cushion|リネン背クッション|리넨 등받이 쿠션|Leinenrückenkissen|Ryggdyna i linne
右扶手|Right armrest|右アームレスト|오른쪽 팔걸이|Rechte Armlehne|Höger armstöd
左扶手|Left armrest|左アームレスト|왼쪽 팔걸이|Linke Armlehne|Vänster armstöd
五星脚架底座|5-star caster base|5本脚キャスターベース|5발 바퀴 베이스|5-Stern-Fußkreuz mit Rollen|5-stjärnigt underrede med hjul
气压升降柱|Gas-lift cylinder|ガスシリンダー|가스 리프트 실린더|Gasdruckfeder|Gascylinder
座下连接板|Under-seat mounting plate|座面下の取付プレート|좌판 하부 고정판|Sitz-Montageplatte|Fästplatta under sits
脚踏支撑环|Footrest ring|フットレストリング|발받침 링|Fußstützenring|Fotstödsring
`);

function displayPartName(source: string, enName: string, i: number) {
  if (!hasSourceText(source)) return source;
  const direct = nouns.get(source);
  if (direct) return direct[i];
  const numbered = /^(.*?)\s*(\d+)$/.exec(source);
  if (numbered) {
    const label = nouns.get(numbered[1].trim());
    if (label) return `${label[i]} ${numbered[2]}`;
  }
  const row = /^第\s*(\d+)\s*层(竖隔板|围边托盘|抽屉)\s*(\d+)?$/.exec(source);
  if (row) {
    const label = nouns.get(row[2])![i];
    const id = row[3] ? ` ${row[3]}` : '';
    return [
      `${label}${id}, tier ${row[1]}`, `${row[1]}段目の${label}${id}`, `${row[1]}단 ${label}${id}`,
      `${label}${id}, Ebene ${row[1]}`, `${label}${id}, plan ${row[1]}`,
    ][i];
  }
  return i === 0 && enName && !hasSourceText(enName) ? enName : nouns.get('构件')![i];
}

const guides = readRows(`
辨认桌面的四个安装孔|Find the four holes;Lay the tabletop on a blanket, underside up.;Lay the tabletop flat and protect its corners.;Brush grit off the blanket.|取付穴を確認する;天板の裏面を上にして毛布に置きます。;天板を平置きし、四隅を保護します。;床の砂やごみを払い落とします。|구멍 네 곳 확인하기;상판 밑면을 위로 하여 담요 위에 놓으세요.;상판을 눕히고 모서리를 보호하세요.;담요에 이물질이 없는지 확인하세요.|Die vier Bohrungen finden;Lege die Tischplatte mit der Unterseite nach oben auf eine Decke.;Lege die Tischplatte flach ab und schütze die Ecken.;Entferne Schmutz von der Decke.|Hitta de fyra hålen;Lägg bordsskivan med undersidan upp på en filt.;Lägg ner skivan plant och skydda hörnen.;Borsta av grus från filten.
拧入四枚双头螺杆|Fit the four double-ended screws;Start each screw straight and leave the same length exposed.;Remove loose screws and cap any that stay in place.;Back off if a screw binds.|両ねじボルトを4本取り付ける;まっすぐねじ込み、出ている長さを揃えます。;緩いボルトを外し、残すボルトには保護キャップを付けます。;引っ掛かるときはいったん戻します。|양단 나사 네 개 끼우기;나사를 똑바로 돌려 끼우고 노출 길이를 맞추세요.;헐거운 나사는 빼고 남은 나사에 보호캡을 씌우세요.;걸리면 조금 풀어 다시 맞추세요.|Vier Doppelgewindeschrauben einsetzen;Setze jede Schraube gerade an und lasse alle gleich weit herausstehen.;Entferne lose Schrauben und schütze die übrigen mit Kappen.;Drehe bei Widerstand etwas zurück.|Sätt i fyra dubbelgängade skruvar;Skruva rakt och låt lika mycket sticka ut.;Ta loss lösa skruvar och skydda de som sitter kvar med hättor.;Backa om skruven kärvar.
旋入两条前腿|Fit the front legs;Twist the drilled ends onto the screws until the joints close.;Unscrew the two front legs along their axes.;Align the square faces with the tabletop.|前脚を取り付ける;穴のある端をボルトに合わせ、すき間がなくなるまで回します。;前脚2本を軸に沿って回して外します。;脚の角を天板の縁に合わせます。|앞다리 끼우기;구멍이 있는 끝을 나사에 맞춰 이음새가 닫힐 때까지 돌리세요.;앞다리 두 개를 축을 따라 풀어 빼세요.;사각 다리 면을 상판에 맞추세요.|Die Vorderbeine einsetzen;Drehe die gebohrten Enden auf die Schrauben, bis die Fugen schließen.;Drehe die beiden Vorderbeine entlang ihrer Achse ab.;Richte die Vierkantseiten an der Platte aus.|Sätt dit frambenen;Vrid de borrade ändarna på skruvarna tills fogarna sluter tätt.;Skruva av båda frambenen längs axeln.;Rikta in de fyrkantiga sidorna mot skivan.
旋入两条后腿|Fit the rear legs;Twist on both rear legs and align all four feet.;Lay the table upside down on a blanket and undo the rear legs.;Lift by the tabletop when turning the table over.|後脚を取り付ける;後脚2本をねじ込み、4本の脚の向きを揃えます。;毛布の上でテーブルを裏返し、後脚を外します。;裏返すときは天板を支えます。|뒷다리 끼우기;뒷다리 두 개를 돌려 끼우고 네 다리를 맞추세요.;담요 위에 테이블을 뒤집어 놓고 뒷다리를 푸세요.;뒤집을 때는 상판을 받치세요.|Die Hinterbeine einsetzen;Drehe die Hinterbeine ein und richte alle vier Füße aus.;Lege den Tisch umgedreht auf eine Decke und löse die Hinterbeine.;Halte den Tisch beim Wenden an der Platte fest.|Sätt dit bakbenen;Skruva fast båda bakbenen och rikta in alla fyra fötter.;Vänd bordet på en filt och skruva av bakbenen.;Håll i bordsskivan när du vänder bordet.
滑入下层储物板|Slide in the lower shelf;Feed the shelf in from the front between the legs.;Empty and support the shelf, then slide it out towards you.;Check that all four corners are level.|下段の棚板を差し込む;棚板を手前から脚の間に滑り込ませます。;棚板を空にして支え、手前に引き出します。;四隅の高さを確認します。|하단 선반 밀어 넣기;선반을 앞에서 다리 사이로 밀어 넣으세요.;선반을 비우고 받친 뒤 앞으로 빼세요.;네 모서리의 높이가 같은지 확인하세요.|Untere Ablage einschieben;Schiebe den Boden von vorne zwischen die Beine.;Leere und stütze den Boden und ziehe ihn nach vorne heraus.;Prüfe, ob alle vier Ecken auf gleicher Höhe liegen.|Skjut in det nedre hyllplanet;För in hyllplanet framifrån mellan benen.;Töm och stötta hyllplanet och dra ut det framåt.;Kontrollera att alla fyra hörn är i nivå.
立起两片梯形侧框|Stand up both side frames;Place the wide ends down and face the frames towards each other.;Support the frames and pull them away from the rails.;Check that the matching holes are level.|左右のフレームを立てる;幅の広い側を下にし、左右を向かい合わせます。;フレームを支え、横桟から外します。;左右の穴の高さを揃えます。|양쪽 측면 프레임 세우기;넓은 쪽을 아래로 두고 양쪽이 마주 보게 하세요.;프레임을 받치고 가로대에서 분리하세요.;맞은편 구멍의 높이를 확인하세요.|Beide Seitenrahmen aufstellen;Stelle die breiten Enden nach unten und richte die Rahmen zueinander aus.;Stütze die Rahmen und ziehe sie von den Streben ab.;Die gegenüberliegenden Bohrungen müssen auf gleicher Höhe sein.|Res båda sidostommarna;Ställ de breda ändarna nedåt och vänd sidorna mot varandra.;Stötta stommarna och dra dem loss från tvärslåarna.;Kontrollera att motsvarande hål ligger i nivå.
装两道承重横档|Fit the two support rails;Fit the front and rear rails. Tap two dowels into the lower tread.;Support the rails and ease them out of the side frames.;The higher rail supports the lower tread.|補強桟を2本取り付ける;前後の桟をはめ、下段の踏み板に木ダボを2本軽く打ち込みます。;桟を支えながら側面フレームから外します。;高い方の桟が下段を支えます。|지지 가로대 두 개 끼우기;앞뒤 가로대를 끼우고 하단 발판에 목다보 두 개를 가볍게 두드려 넣으세요.;가로대를 받치고 측면 프레임에서 빼세요.;높은 가로대가 하단 발판을 받칩니다.|Zwei Stützstreben einsetzen;Setze Vorder- und Hinterstrebe ein. Klopfe zwei Holzdübel in die untere Stufe.;Stütze die Streben und löse sie vorsichtig aus den Seitenrahmen.;Die höhere Strebe trägt die untere Stufe.|Sätt dit två stödslåar;Sätt dit främre och bakre slå. Knacka in två träpluggar i det nedre steget.;Stötta slåarna och lossa dem från sidostommarna.;Den högre slån bär det nedre steget.
对称锁紧四颗螺丝|Tighten the four screws;Start all four by hand, then tighten opposite pairs.;Loosen the four screws in diagonal order and put them aside.;Check that both side frames stay square.|4本のネジを締める;全て仮締めし、向かい合うネジを交互に締めます。;対角の順に4本のネジを外します。;左右のフレームがゆがんでいないことを確認します。|나사 네 개 조이기;나사 네 개를 먼저 손으로 끼운 뒤 맞은편끼리 번갈아 조이세요.;나사 네 개를 대각선 순으로 풀어 모아 두세요.;양쪽 프레임이 뒤틀리지 않았는지 확인하세요.|Vier Schrauben festziehen;Drehe alle von Hand an und ziehe sie paarweise über Kreuz fest.;Löse die vier Schrauben über Kreuz und lege sie beiseite.;Prüfe, ob die Seitenrahmen rechtwinklig bleiben.|Dra åt fyra skruvar;Skruva i alla för hand och dra sedan åt parvis i kors.;Lossa skruvarna diagonalt och lägg dem åt sidan.;Kontrollera att stommarna håller formen.
安放上下踏板|Fit both treads;Seat the lower tread on the front rail, then fit the top tread.;Lift off the top tread, then support and remove the lower one.;Check that all corners have even support.|上下の踏み板を置く;下段を前の桟に載せ、上段の踏み板を取り付けます。;上段を外し、下段を支えながら取り出します。;四隅が均等に支えられていることを確認します。|위아래 발판 놓기;하단 발판을 앞 가로대에 올리고 상단 발판을 끼우세요.;상단을 들어낸 뒤 하단을 받쳐 빼세요.;모서리가 고르게 지지되는지 확인하세요.|Beide Trittstufen einsetzen;Setze die untere Stufe auf die Vorderstrebe und montiere die obere.;Hebe die obere Stufe ab und entferne dann die untere mit beiden Händen.;Prüfe, ob alle Ecken gleichmäßig aufliegen.|Sätt dit båda stegen;Lägg det nedre steget på den främre slån och sätt sedan dit det övre.;Lyft av det övre steget och ta sedan bort det nedre med stöd.;Kontrollera att alla hörn vilar jämnt.
摆好底框|Position the bottom frame;Lay the thick bottom panel flat and locate the countersunk holes.;Lift away the bottom panel and protect its corners.;Use a blanket to protect the finish.|底部フレームを置く;厚手の底板を平らに置き、皿穴を確認します。;底板を持ち上げ、四隅を保護します。;毛布で仕上げ面を保護します。|하단 프레임 놓기;두꺼운 하판을 눕혀 접시머리 구멍을 확인하세요.;하판을 들어내고 모서리를 보호하세요.;담요를 깔아 마감면을 보호하세요.|Den unteren Rahmen vorbereiten;Lege die dicke Bodenplatte flach ab und suche die Senkbohrungen.;Hebe die Bodenplatte weg und schütze ihre Ecken.;Eine Decke schützt die Oberfläche.|Placera den nedre ramen;Lägg den tjocka bottenplattan plant och hitta försänkningarna.;Lyft bort bottenplattan och skydda hörnen.;En filt skyddar ytan.
搭出横竖分格|Assemble the dividers;Fit the horizontal and vertical dividers and align their front edges.;Remove the dividers from the top down while supporting each one.;Check that neighbouring compartments are the same width.|縦横の仕切りを組む;縦横の仕切り板を組み、前縁を揃えます。;上段から順に仕切り板を支えて外します。;隣の区画と幅を揃えます。|가로·세로 칸막이 조립하기;가로와 세로 칸막이를 끼우고 앞쪽 모서리를 맞추세요.;위에서부터 칸막이를 받쳐 하나씩 빼세요.;인접한 칸의 너비가 같은지 확인하세요.|Die Fächer einteilen;Setze die waagerechten und senkrechten Trennwände ein und richte die Vorderkanten aus.;Stütze die Trennwände und entferne sie von oben nach unten.;Prüfe, ob die benachbarten Fächer gleich breit sind.|Montera avdelarna;Sätt dit vågräta och lodräta avdelare och rikta in framkanterna.;Stötta avdelarna och ta loss dem uppifrån och ner.;Kontrollera att facken bredvid varandra är lika breda.
装入定位木销|Insert the wooden dowels;Push each dowel in along its axis and leave half exposed.;Pull the dowels straight out or protect any that stay in place.;If a dowel will not line up, check the panels first.|木ダボを差し込む;木ダボを穴にまっすぐ半分まで押し込みます。;木ダボをまっすぐ抜き、残すものは保護します。;穴が合わないときは板の向きを確認します。|목다보 끼우기;구멍 축을 따라 절반까지 밀어 넣으세요.;목다보를 곧게 빼고 남은 것은 보호하세요.;구멍이 맞지 않으면 패널부터 확인하세요.|Holzdübel einsetzen;Drücke jeden Dübel gerade bis zur Hälfte hinein.;Ziehe die Dübel gerade heraus oder schütze sie am Bauteil.;Prüfe bei Versatz zuerst die Platten.|Sätt i träpluggarna;Tryck varje plugg rakt in till halva längden.;Dra ut pluggarna rakt eller skydda dem som sitter kvar.;Kontrollera skivornas läge om pluggen inte passar.
合上侧框和顶框|Close the side and top frames;Fit the side frames around the dividers, then lower the top panel.;Lift the top panel and ease the side frames outwards.;Align the top and bottom edges before tightening.|左右と上部のフレームを組む;仕切りを左右の側板で挟み、上板を載せます。;上板を持ち上げ、側板を外側に抜きます。;締め付ける前に上下の縁を揃えます。|측면과 상단 프레임 닫기;칸막이 양쪽에 측면 프레임을 끼우고 상판을 내리세요.;상판을 들어내고 측면 프레임을 바깥쪽으로 빼세요.;조이기 전에 상하 모서리를 맞추세요.|Seiten- und Oberrahmen schließen;Fasse die Trennwände mit den Seitenrahmen ein und setze die obere Platte auf.;Hebe die obere Platte ab und ziehe die Seitenrahmen nach außen.;Richte die oberen und unteren Kanten vor dem Festziehen aus.|Stäng sido- och toppramarna;Sätt sidostommarna runt avdelarna och sänk ner toppskivan.;Lyft toppskivan och dra sidostommarna utåt.;Rikta in övre och nedre kanter före åtdragning.
交叉锁紧八颗外框螺丝|Tighten the eight frame screws;Start the top and bottom screws by hand and tighten diagonally.;Lay the unit flat and loosen the top and bottom screws.;Stop when each head is flush in its recess.|外枠のネジ8本を対角に締める;上下のネジを仮締めし、対角の順に締めます。;本体を横に寝かせ、上下のネジを緩めます。;ネジ頭が皿穴と揃ったら止めます。|외부 프레임 나사 여덟 개 조이기;위아래 나사를 손으로 끼운 뒤 대각선 순으로 조이세요.;본체를 눕히고 위아래 나사를 푸세요.;나사 머리가 홈과 평평해지면 멈추세요.|Acht Rahmenschrauben über Kreuz festziehen;Drehe die oberen und unteren Schrauben von Hand an und ziehe sie über Kreuz fest.;Lege das Möbel flach hin und löse die oberen und unteren Schrauben.;Höre auf, sobald die Schraubenköpfe bündig sitzen.|Dra åt åtta ramskruvar korsvis;Börja för hand upptill och nertill och dra åt diagonalt.;Lägg möbeln plant och lossa skruvarna upptill och nertill.;Sluta när skruvskallarna ligger plant i försänkningarna.
合起左右侧板和下部框架|Join the sides and base;Face both rear grooves the same way and fit the plinth below the base.;Lay the cabinet flat and separate the sides, plinth and base.;Keep the grooved edge at the back.|左右の側板と下部を組む;背板用の溝を同じ向きにし、底板の下に台輪を取り付けます。;本体を横に寝かせ、側板と台輪、底板を外します。;溝のある縁は後ろです。|좌우 측판과 하단 조립하기;뒤판 홈 방향을 맞추고 하판 아래에 걸레받이를 끼우세요.;수납장을 눕혀 측판과 하판, 걸레받이를 분리하세요.;홈이 있는 모서리는 뒤로 향하게 하세요.|Seitenwände und Unterbau verbinden;Richte beide Rückwandnuten gleich aus und setze die Sockelblende unter den Boden.;Lege den Schrank flach hin und trenne Seiten, Sockelblende und Boden.;Die genutete Kante gehört nach hinten.|Foga ihop sidor och botten;Vänd spåren bakåt och sätt sockeln under bottenplattan.;Lägg stommen plant och lossa sidor, sockel och botten.;Kanten med spår ska vara baktill.
沿后槽滑入背板|Slide in the back panel;Guide both edges down the grooves to the base.;Lift the top panel and draw the back panel straight out of the grooves.;If it catches, pull back and realign both edges.|溝に沿って背板を差し込む;左右を同時に溝へ差し込み、底板まで滑らせます。;天板を外し、溝に沿って背板をまっすぐ抜きます。;引っ掛かったら少し戻して揃え直します。|뒤판을 홈에 밀어 넣기;양쪽 가장자리를 홈에 동시에 넣고 하판까지 내리세요.;상판을 들어내고 뒤판을 홈에서 곧게 빼세요.;걸리면 조금 빼서 양쪽을 다시 맞추세요.|Rückwand in die Nuten schieben;Führe beide Kanten gleichzeitig bis zur Bodenplatte in den Nuten.;Hebe die obere Platte ab und ziehe die Rückwand gerade heraus.;Bei Widerstand ziehst du die Platte etwas zurück und richtest sie neu aus.|Skjut in bakstycket;För båda kanterna samtidigt ner genom spåren till botten.;Lyft toppskivan och dra ut bakstycket rakt ur spåren.;Dra tillbaka något och rikta om om det tar emot.
合上顶板和中层隔板|Fit the top and fixed shelf;Set the top over the rear groove and slide the middle shelf into position.;Lift off the top and pull the middle shelf out towards the front.;Align the shelf holes with both sides before locking.|天板と中央の固定棚を取り付ける;天板を背板の溝に合わせ、中央の固定棚を差し込みます。;天板を外し、中央の固定棚を手前へ引き出します。;締める前に側板と穴を揃えます。|상판과 중앙 고정 선반 끼우기;상판을 뒤판 홈에 맞춰 놓고 중앙 선반을 밀어 넣으세요.;상판을 들어내고 중앙 선반을 앞으로 빼세요.;잠그기 전에 양쪽 측판과 구멍을 맞추세요.|Obere Platte und festen Mittelboden einsetzen;Setze die obere Platte auf die Rückwandnut und schiebe den Mittelboden ein.;Hebe die obere Platte ab und ziehe den Mittelboden nach vorne heraus.;Richte vor dem Verriegeln die Bohrungen an beiden Seiten aus.|Sätt dit toppskivan och mittplanet;Lägg toppskivan över bakstyckets spår och skjut in det fasta mittplanet.;Lyft toppskivan och dra ut mittplanet framåt.;Rikta in hålen mot båda sidorna innan du låser.
锁紧柜体偏心轮|Lock the cabinet cams;Face each cam arrow towards its pin and turn to the stop.;Empty and lay down the bookcase, then turn all six cams back.;Secure the bookcase to the wall as specified in its instructions.|本体のカムロックを締める;矢印をピンに向け、止まる位置まで回します。;本棚を空にして横に寝かせ、カムロック6個を戻します。;取扱説明書に従って本棚を壁に固定します。|수납장 캠락 잠그기;캠락의 화살표를 연결핀 쪽으로 돌려 맞추고 끝까지 조이세요.;책장을 비워 눕힌 다음 캠락 여섯 개를 반대로 돌려 푸세요.;제품 설명서에 따라 책장을 벽에 고정하세요.|Exzenterverbinder im Korpus verriegeln;Richte den Pfeil am Exzenter zum Bolzen und drehe bis zum Anschlag.;Räume das Regal leer, lege es flach hin und löse alle sechs Exzenter.;Befestige das Regal gemäß Produktanleitung an der Wand.|Lås stommens excenterlås;Vänd varje pil mot tappen och vrid till stopp.;Töm och lägg bokhyllan ner och vrid tillbaka alla sex lås.;Förankra bokhyllan i väggen enligt monteringsanvisningen.
逐层放入搁板|Place the remaining shelves;Fit the remaining shelves from the bottom up and align their front edges.;Lift each shelf and remove it from the front, starting at the top.;Check that all four shelf supports are level.|残りの可動棚を置く;下から順に棚板を載せ、前縁を揃えます。;上から順に棚板を持ち上げ、手前に外します。;4個の棚受けを同じ高さにします。|나머지 선반 놓기;아래부터 차례로 선반을 올리고 앞쪽 모서리를 맞추세요.;위쪽부터 선반을 들어 앞으로 빼세요.;선반 받침 네 개의 높이를 맞추세요.|Die übrigen Einlegeböden einsetzen;Setze die Böden von unten nach oben ein und richte ihre Vorderkanten aus.;Hebe die Einlegeböden von oben nach unten an und ziehe sie nach vorne heraus.;Prüfe die Höhe aller vier Bodenträger.|Lägg i övriga hyllplan;Lägg i hyllplanen nerifrån och upp och rikta in framkanterna.;Lyft upp hyllplanen och dra ut dem framåt, börja uppifrån.;Kontrollera att alla fyra hyllbärare sitter i nivå.
摆好底板|Position the bottom panel;Lay the bottom panel on a blanket with the countersinks facing out.;Support the panel and slide it away.;Check which edge is the front first.|底板を置く;皿穴を外側に向け、底板を毛布に平置きします。;底板を支えながら横に引き出します。;最初に前側の縁を確認します。|하판 놓기;접시머리 구멍이 바깥을 향하도록 담요 위에 놓으세요.;하판을 받쳐 옆으로 빼세요.;먼저 앞쪽 모서리를 확인하세요.|Bodenplatte positionieren;Lege die Bodenplatte mit den Senkbohrungen nach außen auf eine Decke.;Stütze die Platte und schiebe sie seitlich heraus.;Prüfe zuerst, welche Kante vorne liegt.|Placera bottenplattan;Lägg bottenplattan på en filt med försänkningarna utåt.;Stötta skivan och skjut den åt sidan.;Identifiera först framkanten.
合起带轨侧板|Fit the sides with runners;Point both runner openings forward and align the holes with the base.;Ease the side panels away from their joints.;Keep each pair of runners at the same height.|レール付き側板を組む;レールの入口を前に向け、底板の穴に合わせます。;側板を接合部からゆっくり外します。;左右のレールの高さを揃えます。|레일이 달린 측판 끼우기;레일 입구를 앞으로 향하게 하고 하판 구멍에 맞추세요.;측판을 이음새에서 천천히 빼세요.;같은 층의 레일은 높이를 맞추세요.|Seitenteile mit Schienen ansetzen;Richte die Schienen nach vorne aus und fluchte die Bohrungen mit dem Boden.;Löse die Seitenteile behutsam von den Fugen.;Je ein Schienenpaar muss auf gleicher Höhe liegen.|Montera sidorna med skenor;Vänd skenöppningarna framåt och passa in hålen mot botten.;Dra sidorna försiktigt loss från fogarna.;Varje skenpar ska sitta på samma höjd.
安放背板和顶板|Fit the back and top panels;Slide the back panel between the sides, then fit the top.;Lift the top and slide the back panel out from behind.;Keep the back panel flush with the sides.|背板と天板を取り付ける;背板を側板の間に差し込み、天板を載せます。;天板を外し、背板を後ろから引き抜きます。;背板を側板より上に出さないようにします。|뒤판과 상판 끼우기;양쪽 측판 사이에 뒤판을 넣고 상판을 덮으세요.;상판을 들어내고 뒤판을 뒤쪽으로 빼세요.;뒤판과 측판의 위쪽을 맞추세요.|Rückwand und obere Platte einsetzen;Führe die Rückwand zwischen die Seiten und setze die obere Platte auf.;Hebe die obere Platte ab und ziehe die Rückwand nach hinten heraus.;Die Rückwand darf seitlich nicht überstehen.|Sätt dit bakstycke och toppskiva;Skjut in bakstycket mellan sidorna och sätt sedan dit toppskivan.;Lyft toppskivan och dra ut bakstycket bakåt.;Håll bakstycket i nivå med sidorna.
旋紧四枚柜体偏心轮|Lock the four cabinet cams;Align each cam with its connecting pin, then turn each to the stop.;Support the cabinet and turn the upper and lower cams back.;Bring the joints flush before tightening.|4個のカムロックを締める;上下のカムロックを連結ピンに合わせ、止まるまで回します。;本体を支え、上下のカムロックを戻します。;接合面を揃えてから締めます。|수납장 캠락 네 개 조이기;위아래 캠락을 연결핀에 맞춘 뒤 각각 끝까지 돌리세요.;본체를 받치고 위아래 캠락을 반대로 돌리세요.;조이기 전에 이음새를 맞추세요.|Vier Exzenterverbinder verriegeln;Richte jeden Exzenter zum Bolzen aus und drehe bis zum Anschlag.;Stütze den Korpus und drehe die oberen und unteren Exzenter zurück.;Schließe die Fugen vor dem Verriegeln.|Lås fyra excenterlås;Rikta in varje lås mot tappen och vrid till stopp.;Stötta stommen och vrid tillbaka låsen upptill och nertill.;Passa ihop fogarna innan du låser.
从下方滑入深抽屉|Slide in the deep drawers;Support each drawer and engage both lower runners together.;Pull the empty drawer to the stop, release both catches and lift it out.;If one runner catches, pull back and realign it.|深い引き出しを下段から入れる;引き出しの底を支え、左右のレールに同時に入れます。;空にして止まるまで引き、両側のロックを解除して外します。;片側が引っ掛かったらいったん戻します。|아래쪽 깊은 서랍 밀어 넣기;서랍 밑을 받치고 양쪽 아래 레일에 동시에 끼우세요.;빈 서랍을 끝까지 당겨 양쪽 걸쇠를 풀고 들어내세요.;한쪽이 걸리면 빼서 다시 맞추세요.|Tiefe Schubladen einschieben;Stütze jede Schublade und führe sie gleichzeitig in beide unteren Schienen.;Ziehe die leere Schublade bis zum Anschlag und löse beide Sperren.;Ziehe die Schublade bei Widerstand zurück und richte sie neu aus.|Skjut in de djupa lådorna;Stötta lådan och för in den i båda nedre skenorna samtidigt.;Dra ut den tomma lådan till stoppet, lossa spärrarna och lyft ur.;Backa och rikta om om en skena kärvar.
滑入其余抽屉并试拉|Fit and test the remaining drawers;Start at the lowest open position, then test each stop and closing gap.;Remove the empty drawers from the top down, releasing both catches.;Keep each drawer supported as you lift it free.|残りの引き出しを入れて確認する;空いている一番下の段から入れ、止まり方と閉じたときのすき間を確認します。;上から順に、空の引き出しの両側のロックを解除して外します。;外すときは底を支えます。|나머지 서랍 끼우고 확인하기;빈 자리 중 가장 낮은 곳부터 끼우고 걸쇠와 닫힘 간격을 확인하세요.;위에서부터 빈 서랍 양쪽 걸쇠를 풀어 빼세요.;빼낼 때 서랍 밑을 받치세요.|Übrige Schubladen einsetzen und prüfen;Beginne unten und prüfe jeden Anschlag und jede Frontfuge.;Entferne die leeren Schubladen von oben nach unten und löse beide Sperren.;Stütze jede Schublade beim Herausheben.|Sätt i och prova de övriga lådorna;Börja längst ner och kontrollera varje stopp och springa.;Ta ur de tomma lådorna uppifrån och lossa båda spärrarna.;Stötta varje låda när den lyfts ur.
放置四脚和底板|Fit the feet and base;Set the four feet on a blanket and lower the base onto them.;Lift the base and remove the four feet.;Set the feet to the same height.|脚4本と底板を置く;毛布の上に脚を並べ、底板を載せます。;底板を持ち上げ、脚4本を外します。;脚の高さを揃えます。|다리 네 개와 하판 놓기;담요 위에 네 다리를 놓고 하판을 얹으세요.;하판을 들어 올리고 다리 네 개를 빼세요.;다리 높이를 동일하게 맞추세요.|Füße und Bodenplatte montieren;Stelle die vier Füße auf eine Decke und setze die Bodenplatte darauf.;Hebe die Platte ab und nimm die vier Füße ab.;Stelle alle Füße auf dieselbe Höhe ein.|Montera fötter och botten;Placera de fyra fötterna på en filt och sänk ner bottenplattan.;Lyft bottenplattan och lossa de fyra fötterna.;Ställ fötterna på samma höjd.
装侧板和内隔板|Fit the sides and shelf;Face the holes out and position the shelf in the middle.;Support and remove the shelf, then take off the sides.;Keep the shelf clear of the door opening.|側板と仕切り棚を組む;固定穴を外側に向け、棚板を中央に入れます。;棚板を支えて抜き、左右の側板を外します。;扉が閉じる分だけ棚板を奥に入れます。|측판과 내부 선반 끼우기;구멍이 바깥을 향하게 하고 중앙에 선반을 놓으세요.;선반을 받쳐 빼고 양쪽 측판을 분리하세요.;도어가 닫힐 공간을 남기세요.|Seitenwände und Einlegeboden montieren;Richte die Löcher nach außen und setze den Boden mittig ein.;Stütze den Boden beim Entfernen und löse dann die Seiten.;Lasse vor dem Boden Platz für die Tür.|Sätt dit sidor och hyllplan;Vänd hålen utåt och lägg hyllplanet mitt i stommen.;Stötta och ta ur hyllplanet, lossa sedan sidorna.;Lämna plats åt dörren framför hyllplanet.
合上背板和顶板|Close the back and top;Guide the back panel into place and fit the top panel.;Lift the top and support the back panel while withdrawing it.;Adjust the alignment if the edges are uneven.|背板と天板を収める;背板を所定の位置に収め、天板を載せます。;天板を外し、背板を支えながら抜きます。;縁が揃わないときは位置を調整します。|뒤판과 상판 닫기;뒤판을 제자리에 끼운 뒤 상판을 얹으세요.;상판을 들어내고 뒤판을 받치며 빼세요.;모서리가 고르지 않으면 위치를 조절하세요.|Rückwand und Deckplatte schließen;Führe die Rückwand in ihre Position und setze die Deckplatte auf.;Hebe die Deckplatte ab und stütze die Rückwand beim Herausziehen.;Korrigiere den Sitz, falls die Kanten nicht fluchten.|Stäng bakstycket och toppskivan;För bakstycket på plats och lägg på toppskivan.;Lyft toppskivan och stötta bakstycket när du drar ut det.;Justera läget om kanterna inte ligger jämnt.
扣紧柜体外框偏心轮|Lock the cabinet frame;Align the four cam locks and turn each to its stop.;Remove the doors and empty the cabinet before releasing the cams.;Do not force a misaligned joint closed.|本体フレームのカムロックを締める;4個のカムロックを目印に合わせ、止まるまで回します。;扉を外して本体を空にしてから、カムロックを戻します。;ずれた接合部を無理に締めません。|수납장 프레임 캠락 잠그기;캠락 네 개를 표시에 맞추고 끝까지 돌리세요.;도어를 떼고 수납장을 비운 뒤 캠락을 푸세요.;어긋난 이음새를 억지로 조이지 마세요.|Den Korpus mit Exzentern verriegeln;Richte alle vier Exzenter aus und drehe sie bis zum Anschlag.;Nimm die Türen ab und räume den Schrank aus, bevor du die Exzenter löst.;Ziehe eine schiefe Fuge nicht mit Gewalt zusammen.|Lås skåpstommen med excenterlåsen;Rikta in de fyra låsen och vrid till stopp.;Ta av dörrarna och töm skåpet innan du lossar låsen.;Tvinga inte ihop en sned fog.
挂合门板|Hang the doors;Fit each door, then check the gaps and how it opens.;Support each door, release it and protect the finish.;Face the handles out and align the gaps from one side.|扉を取り付ける;扉を1枚ずつ取り付け、すき間と開閉を確認します。;扉を支え、連結部を外して表面を保護します。;取っ手を前にし、片側からすき間を揃えます。|도어 달기;도어를 하나씩 달고 틈과 열림 상태를 확인하세요.;도어를 받쳐 분리하고 마감면을 보호하세요.;손잡이를 앞쪽에 두고 한쪽부터 틈을 맞추세요.|Türen einhängen;Hänge jede Tür ein und prüfe Fugen und Öffnungsweg.;Stütze jede Tür beim Aushängen und schütze die Oberfläche.;Die Griffe zeigen nach vorne. Richte die Fugen von einer Seite aus.|Häng upp dörrarna;Sätt dit varje dörr och kontrollera springor och öppning.;Stötta dörren när du lossar den och skydda ytan.;Vänd handtagen framåt och rikta in springorna från ena sidan.
交叉安放两组腿架|Cross the two leg frames;Overlap the two frames and align the centre hole.;Support both frames and slide the centre joint apart.;Check that all four feet touch the floor.|2組の脚フレームを交差させる;縦横のフレームを重ね、中央の穴を揃えます。;両方を支え、中央の接合部から外します。;4本の脚が床に接していることを確認します。|다리 프레임 두 개 교차하기;두 프레임을 겹쳐 중앙 구멍을 맞추세요.;두 프레임을 받치고 중앙 이음새를 벌리세요.;다리 네 개가 모두 바닥에 닿는지 확인하세요.|Die beiden Beinrahmen kreuzen;Lege die Rahmen übereinander und richte das mittlere Loch aus.;Stütze beide Rahmen und schiebe die Mittelverbindung auseinander.;Alle vier Füße müssen den Boden berühren.|Korsa de två benstommarna;Lägg stommarna över varandra och rikta in mitthålet.;Stötta båda stommarna och skjut isär mittenfogen.;Kontrollera att alla fyra fötter når golvet.
拧紧中心锁紧螺栓|Tighten the centre bolt;Insert and tighten the bolt from beneath the crossed frames.;Lay the frames on a blanket and undo the bolt from below.;Keep the angles between the legs even.|中央の固定ボルトを締める;交差部の下からボルトを差し込んで締めます。;毛布に寝かせ、下側のボルトを外します。;脚の開きが均等になるようにします。|중앙 볼트 조이기;교차된 부분 아래에서 볼트를 끼워 조이세요.;프레임을 담요 위에 눕혀 아래쪽 볼트를 빼세요.;다리 사이 각도를 고르게 유지하세요.|Den mittleren Bolzen festziehen;Setze den Bolzen von unten in die Kreuzung ein und ziehe ihn fest.;Lege die Rahmen auf eine Decke und löse den Bolzen von unten.;Halte die Winkel zwischen den Beinen gleichmäßig.|Dra åt mittskruven;Sätt i och dra åt skruven underifrån vid korsningen.;Lägg stommarna på en filt och lossa skruven underifrån.;Håll vinklarna mellan benen jämna.
搭上金属圆圈|Fit the support ring;Lower the ring evenly onto the four supports.;Lift the ring away with both hands.;Press lightly at each support to check the fit.|金属製の受けリングを載せる;リングを4か所の支持点に均等に載せます。;両手でリングを持ち上げます。;各支持点を軽く押して確認します。|금속 받침 링 끼우기;링이 네 받침점에 고르게 닿도록 올려놓으세요.;두 손으로 링을 들어내세요.;각 받침점을 가볍게 눌러 확인하세요.|Den Tragring aufsetzen;Setze den Ring gleichmäßig auf alle vier Auflagen.;Hebe den Ring mit beiden Händen ab.;Drücke an jedem Auflagepunkt leicht nach.|Sätt dit stödringen;Sänk ringen jämnt på de fyra stöden.;Lyft bort ringen med båda händerna.;Tryck lätt vid varje stöd och kontrollera passformen.
安放带翻边托盘|Set the tray on top;Centre the tray so its raised edge overhangs evenly.;Lift the tray from both sides and wrap it separately.;Empty the tray before moving the table.|縁付きトレイを載せる;トレイを中央に置き、縁の張り出しを揃えます。;両側を支えて持ち上げ、個別に包みます。;移動前にトレイを空にします。|테두리 트레이 올리기;트레이를 가운데에 놓아 테두리가 고르게 나오게 하세요.;양쪽을 들어 분리해 따로 포장하세요.;테이블을 옮기기 전에 트레이를 비우세요.|Das Tablett auflegen;Zentriere das Tablett mit gleichmäßigem Überstand.;Hebe das Tablett an beiden Seiten an und verpacke es separat.;Leere das Tablett vor dem Umstellen.|Lägg brickan på plats;Centrera brickan så att kanten sticker ut lika mycket runtom.;Lyft brickan från båda sidor och packa den separat.;Töm brickan innan bordet flyttas.
摆稳两侧 U 形金属框|Position both U-shaped frames;Face the lower openings down and the supports inwards.;Separate the side frames and wrap them individually.;Keep both handles facing the same way.|左右のU字型フレームを置く;開口部を下に、支持部を内側に向けます。;左右のフレームを分け、別々に包みます。;上の持ち手の向きを揃えます。|양쪽 U자형 프레임 놓기;열린 쪽은 아래로, 받침은 안쪽으로 향하게 두세요.;측면 프레임을 분리해 따로 포장하세요.;양쪽 손잡이 방향을 맞추세요.|Beide U-Rahmen aufstellen;Richte die Öffnungen nach unten und die Auflagen nach innen.;Trenne die Seitenrahmen und verpacke sie einzeln.;Beide Griffe zeigen in dieselbe Richtung.|Placera båda U-stommarna;Vänd öppningarna nedåt och stöden inåt.;Ta isär sidostommarna och packa dem var för sig.;Vänd handtagen åt samma håll.
装上底部滚轮|Fit the castors;Press the four castors into the frame ends.;Tilt the trolley onto a blanket and pull out the castors.;Check that all four wheels reach the floor.|キャスターを取り付ける;4個のキャスターをフレーム下端に押し込みます。;毛布の上にワゴンを倒してキャスターを抜きます。;4輪が床に接することを確認します。|하부 바퀴 달기;바퀴 네 개를 프레임 끝에 눌러 끼우세요.;담요 위에 트롤리를 눕혀 바퀴를 빼세요.;바퀴 네 개가 바닥에 닿는지 확인하세요.|Die Rollen montieren;Drücke alle vier Rollen in die Rahmenenden.;Lege den Wagen auf eine Decke und ziehe die Rollen heraus.;Prüfe, ob alle vier Rollen den Boden berühren.|Sätt dit hjulen;Tryck in de fyra hjulen i stomändarna.;Lägg vagnen på en filt och dra ut hjulen.;Kontrollera att alla fyra hjul når golvet.
安放各层承托条|Fit the tray supports;Fit a left and right support at each tray height.;Support each rail and slide it off the inside of the frame.;Keep both sides of each pair level.|各段のトレイ受けを取り付ける;段ごとに左右の受け桟を取り付けます。;受け桟を支え、フレームの内側に外します。;左右を同じ高さに揃えます。|층별 트레이 지지대 끼우기;각 층에 왼쪽과 오른쪽 지지대를 끼우세요.;지지대를 받쳐 프레임 안쪽으로 빼세요.;같은 층의 좌우 높이를 맞추세요.|Auflageschienen montieren;Setze auf jeder Höhe eine linke und eine rechte Schiene ein.;Stütze jede Schiene und ziehe sie an der Rahmeninnenseite ab.;Beide Schienen eines Paars müssen gleich hoch sitzen.|Sätt dit stödlisterna;Montera ett vänster- och högerstöd på varje nivå.;Stötta listen och dra loss den längs insidan av stommen.;Håll vänster och höger stöd i nivå.
放入围边托盘|Fit the trays;Fit the trays from the bottom up with the raised edges facing up.;Empty the trays and take them out from the top down.;Check that both sides sit on the supports.|縁付きトレイを入れる;縁を上に向け、下段から順にトレイを入れます。;トレイを空にし、上段から取り出します。;左右の受け桟に載っていることを確認します。|테두리 트레이 넣기;테두리가 위를 향하게 두고 아래부터 넣으세요.;트레이를 비우고 위에서부터 빼세요.;양쪽이 지지대에 올랐는지 확인하세요.|Tabletts einsetzen;Setze die Tabletts von unten nach oben mit dem Rand nach oben ein.;Leere die Tabletts und entferne sie von oben nach unten.;Prüfe, ob beide Seiten aufliegen.|Sätt i brickorna;Sätt i brickorna nerifrån med kanten vänd uppåt.;Töm brickorna och ta ur dem uppifrån.;Kontrollera att båda sidorna vilar på stöden.
锁紧四颗固定螺丝|Tighten the four fixing screws;Lock both sides of the top and bottom trays.;Support the trays while loosening the top and bottom screws.;Check that the wheels still turn freely.|固定ネジ4本を締める;最上段と最下段の左右を固定します。;トレイを支え、最上段と最下段のネジを緩めます。;キャスターがスムーズに回ることを確認します。|고정 나사 네 개 조이기;맨 위와 맨 아래 트레이 양쪽을 고정하세요.;트레이를 받친 상태로 위아래 나사를 푸세요.;바퀴가 부드럽게 도는지 확인하세요.|Vier Befestigungsschrauben festziehen;Befestige das obere und untere Tablett auf beiden Seiten.;Stütze die Tabletts, während du die oberen und unteren Schrauben löst.;Prüfe, ob sich die Rollen frei drehen.|Dra åt fyra fästskruvar;Lås båda sidorna på översta och nedersta brickan.;Stötta brickorna medan du lossar skruvarna upptill och nertill.;Kontrollera att hjulen rullar fritt.
立好左右桌腿架|Stand up the desk frames;Set both supports with their tabletop joints facing up.;Separate both supports and wrap them individually.;Identify the front of a drawer pedestal before assembly.|左右の脚フレームを立てる;天板との接合面を上に向けて左右を置きます。;左右を分けて包みます。;引き出しユニットの前後を確認します。|책상 다리 프레임 세우기;상판 결합면이 위를 향하도록 양쪽을 세우세요.;양쪽 프레임을 분리해 따로 포장하세요.;서랍 수납장이 있으면 앞뒤를 먼저 확인하세요.|Die beiden Tischgestelle aufstellen;Stelle beide Gestelle mit der Anschlussfläche nach oben auf.;Trenne die Gestelle und verpacke sie einzeln.;Bestimme vorab die Vorderseite eines Schubladenelements.|Res skrivbordets benstommar;Ställ båda stöden med anslutningsytan uppåt.;Ta isär stöden och packa dem var för sig.;Kontrollera framsidan på en eventuell lådstomme.
接入后部横梁|Fit the rear brace;Join the two supports with the brace at the back.;Support the brace and slide it out from behind.;Leave the space under the front of the desk clear.|背面の補強桟を付ける;後ろの補強桟で左右の脚部をつなぎます。;補強桟を支え、後ろへ抜きます。;前側の足元を空けておきます。|뒤쪽 보강대 끼우기;뒤쪽 보강대로 양쪽 지지대를 연결하세요.;보강대를 받쳐 뒤로 빼세요.;책상 앞쪽 아래 공간을 비워 두세요.|Die hintere Verstrebung einsetzen;Verbinde beide Gestelle hinten mit der Strebe.;Stütze die Strebe und ziehe sie nach hinten heraus.;Lasse den Beinraum vorne frei.|Sätt dit bakstaget;Förbind de båda stöden med staget baktill.;Stötta staget och dra ut det bakåt.;Håll benutrymmet framtill fritt.
安装长桌面|Fit the desktop;With a helper, set the tabletop down onto both supports at once.;Undo the bolts and lift the tabletop away with a helper.;Protect the corners while moving the top.|長い天板を取り付ける;2人で左右の支えの上へ天板を同時に載せます。;ボルトを外し、2人で天板を持ち上げます。;移動時には四隅を保護します。|긴 상판 설치하기;두 사람이 양쪽 지지대에 상판을 동시에 얹으세요.;볼트를 푼 뒤 두 사람이 상판을 들어내세요.;옮길 때 모서리를 보호하세요.|Die lange Tischplatte montieren;Setzt die Platte zu zweit gleichmäßig auf beide Gestelle.;Löse die Schrauben und hebe die Platte zu zweit ab.;Schütze die Ecken beim Tragen.|Montera den långa bordsskivan;Var två och sänk ner skivan jämnt på båda stöden.;Lossa skruvarna och lyft av skivan tillsammans.;Skydda hörnen när ni bär skivan.
拧紧四颗桌面锁紧螺栓|Secure the tabletop|天板を固定する|상판 고정하기|Die Tischplatte befestigen|Fäst bordsskivan
滑入边柜抽屉|Fit the pedestal drawers;Start with the lowest drawer and engage both runners together.;Empty the drawers and lift them out from the top down.;If a runner catches, back out and realign it.|サイドキャビネットの引き出しを入れる;一番下から左右のレールに同時に差し込みます。;引き出しを空にし、上から外します。;引っ掛かったらいったん戻して合わせ直します。|보조 수납장 서랍 끼우기;아래쪽부터 양쪽 레일에 동시에 끼우세요.;서랍을 비운 뒤 위에서부터 들어 빼세요.;걸리면 빼서 다시 맞추세요.|Schubladen in den Seitenschrank einsetzen;Beginne unten und führe jede Schublade gleichzeitig in beide Schienen.;Leere die Schubladen und hebe sie von oben nach unten heraus.;Ziehe bei Widerstand zurück und richte sie neu aus.|Sätt i sidoskåpets lådor;Börja längst ner och för in varje låda i båda skenorna samtidigt.;Töm och lyft ur lådorna uppifrån.;Backa och rikta om om en skena kärvar.
认准圆角椅座底面|Find the seat mounting holes;Lay the seat on a blanket and locate the four holes underneath.;Set the seat upright and protect its finish.;Identify the front before fitting the legs.|座面裏の取付穴を確認する;座面を毛布に置き、裏面の穴4か所を確認します。;座面の表を上にして包みます。;脚を付ける前に前後を確認します。|좌판 밑면 구멍 확인하기;좌판을 담요 위에 놓고 아래쪽 구멍 네 곳을 찾으세요.;좌판을 바로 놓고 마감면을 보호하세요.;다리를 달기 전에 앞뒤를 확인하세요.|Befestigungslöcher am Sitz finden;Lege den Sitz auf eine Decke und suche die vier Löcher auf der Unterseite.;Lege den Sitz richtig herum ab und schütze seine Oberfläche.;Ermittle vor der Beinmontage die Vorderseite.|Hitta sitsens fästhål;Lägg sitsen på en filt och hitta fyra hål på undersidan.;Lägg sitsen rättvänt och skydda ytan.;Kontrollera framkanten innan benen sätts dit.
安装两条前腿|Fit the front legs;Align the front mounting plates so the feet angle outwards.;Support both front legs and detach their mounting plates.;The legs should splay evenly to both sides.|前脚を取り付ける;取付プレートを合わせ、脚先が外に開くようにします。;前脚を支え、取付プレートを外します。;左右の開き具合を揃えます。|앞다리 설치하기;앞쪽 고정판을 맞춰 다리 끝이 바깥쪽을 향하게 하세요.;두 앞다리를 받치면서 고정판을 분리하세요.;양쪽 다리 각도를 맞추세요.|Die Vorderbeine montieren;Richte die Montageplatten so aus, dass sich die Füße nach außen neigen.;Stütze beide Vorderbeine und löse die Montageplatten.;Die Beine sollen gleichmäßig nach außen stehen.|Montera frambenen;Rikta in fästplattorna så att fötterna vinklas utåt.;Stötta båda frambenen och lossa fästplattorna.;Benen ska vinklas jämnt åt båda sidor.
对齐两条后腿|Align the rear legs;Fit the rear mounting plates to the remaining holes.;Support the rear legs from below as you remove them.;Check that all four feet touch the floor.|後脚を合わせる;後脚の取付プレートを残りの穴に合わせます。;後脚を下から支えながら外します。;4本の脚が床に接することを確認します。|뒷다리 맞추기;뒷다리 고정판을 남은 구멍에 맞추세요.;뒷다리를 아래에서 받치며 분리하세요.;다리 네 개가 바닥에 닿는지 확인하세요.|Die Hinterbeine ausrichten;Setze die hinteren Montageplatten an die verbleibenden Löcher.;Stütze die Hinterbeine beim Entfernen von unten.;Prüfe, ob alle vier Füße den Boden berühren.|Rikta in bakbenen;Passa in bakbenens fästplattor mot de återstående hålen.;Stötta bakbenen underifrån när du tar loss dem.;Kontrollera att alla fyra fötter når golvet.
锁紧座面下四颗螺丝|Tighten the seat screws;Start the four screws underneath and tighten them in alternating order.;Lay the seat face down on a blanket and remove the four screws.;Press each corner lightly to check stability.|座面の下のネジ4本を締める;下から4本仮締めし、交互に締めます。;座面を毛布に伏せ、下側のネジを4本外します。;四隅を軽く押してがたつきを確認します。|좌판 아래 나사 네 개 조이기;나사 네 개를 아래에서 끼운 뒤 번갈아 조이세요.;좌판을 담요 위에 뒤집어 놓고 나사 네 개를 빼세요.;모서리를 가볍게 눌러 안정성을 확인하세요.|Die Sitzschrauben festziehen;Drehe alle vier Schrauben von unten an und ziehe sie abwechselnd fest.;Lege den Sitz kopfüber auf eine Decke und entferne die vier Schrauben.;Drücke leicht an jeder Ecke, um die Stabilität zu prüfen.|Dra åt sitsskruvarna;Sätt i de fyra skruvarna underifrån och dra åt växelvis.;Lägg sitsen upp och ner på en filt och ta bort skruvarna.;Tryck lätt i varje hörn för att kontrollera stabiliteten.
安装上部组件|Fit the upper parts;Fit the backrest and armrests before attaching the cushions where supplied.;Release the cushions and support each upper part while removing it.;Check that both armrests sit at the same height.|上部の部品を取り付ける;背もたれとアームレストを固定し、付属のクッションを取り付けます。;クッションを外し、上部の部品を一つずつ支えて外します。;左右のアームレストの高さを揃えます。|상부 부품 달기;등받이와 팔걸이를 설치한 뒤 포함된 쿠션을 부착하세요.;쿠션을 떼고 상부 부품을 하나씩 받쳐 분리하세요.;좌우 팔걸이 높이를 맞추세요.|Die oberen Bauteile montieren;Bringe Rücken- und Armlehnen an, bevor du vorhandene Polster aufsetzt.;Löse die Polster und stütze jedes obere Bauteil beim Abnehmen.;Prüfe, ob beide Armlehnen gleich hoch sitzen.|Montera de övre delarna;Montera rygg- och armstöd innan du sätter dit eventuella dynor.;Lossa dynorna och stötta varje övre del när den tas bort.;Kontrollera att armstöden sitter lika högt.
合上顶板|Fit the top panel|天板を取り付ける|상판 덮기|Die obere Platte aufsetzen|Sätt dit toppskivan
安放中层隔板|Fit the middle shelf|中央の固定棚を取り付ける|중앙 고정 선반 끼우기|Den Mittelboden einsetzen|Sätt i mittplanet
装左侧滑轨板|Fit the left runner panel|左のレール付き側板を取り付ける|왼쪽 레일 측판 끼우기|Die linke Schienenseite einsetzen|Sätt dit vänstersidan med skenor
装右侧滑轨板|Fit the right runner panel|右のレール付き側板を取り付ける|오른쪽 레일 측판 끼우기|Die rechte Schienenseite einsetzen|Sätt dit högersidan med skenor
摆放左侧腿架|Position the left leg frame|左の脚フレームを置く|왼쪽 다리 프레임 놓기|Das linke Beingestell aufstellen|Placera vänster benstomme
对齐右侧腿架|Align the right leg frame|右の脚フレームを合わせる|오른쪽 다리 프레임 맞추기|Das rechte Beingestell ausrichten|Rikta in höger benstomme
摆稳五星脚架底座|Position the 5-star caster base;Place the 5-star base flat on the floor and check all five castors.;Lift the seat clear and pack the 5-star base separately.;Roll the base lightly to confirm every castor turns freely.|5本脚キャスターベースを置く;5本脚ベースを床に平らに置き、5つのキャスターを確認します。;座面を外し、5本脚ベースを単独で包みます。;軽く動かして全てのキャスターが滑らかに回るか確認します。|5발 바퀴 베이스 놓기;5발 베이스를 바닥에 평평하게 놓고 바퀴 다섯 개를 확인하세요.;좌판을 분리한 뒤 5발 베이스를 따로 포장하세요.;가볍게 굴려 바퀴가 부드럽게 도는지 확인하세요.|5-Stern-Fußkreuz aufstellen;Stelle das Fußkreuz eben auf den Boden und prüfe alle fünf Rollen.;Hebe den Sitz ab und verpacke das Fußkreuz separat.;Rolle das Gestell leicht an, um alle Rollen zu prüfen.|Placera det 5-stjärniga underredet;Ställ underredet plant på golvet och kontrollera alla fem hjul.;Lyft av sitsen och packa underredet separat.;Rulla underredet lätt för att kontrollera att hjulen snurrar fritt.
插入气压升降柱|Insert the gas-lift cylinder;Drop the wide end of the gas cylinder straight into the centre hub.;Hold the base steady and separate the gas cylinder straight out.;The taper locks automatically—no lubricant is needed.|ガスシリンダーを差し込む;ガスシリンダーの太い方をベース中央の穴にまっすぐ入れます。;ベースを押さえ、ガスシリンダーをまっすぐ抜きます。;テーパー構造で固定されるため潤滑剤は不要です。|가스 리프트 실린더 끼우기;가스 실린더의 굵은 쪽을 베이스 중앙 구멍에 똑바로 끼우세요.;베이스를 잡고 실린더를 수직으로 분리하세요.;테이퍼 구조로 고정되므로 윤활유가 필요 없습니다.|Gasdruckfeder einsetzen;Stecke das breite Ende der Gasdruckfeder gerade in die Mittelöffnung.;Halte das Fußkreuz fest und ziehe die Feder gerade heraus.;Der Konus klemmt selbsttätig – kein Schmiermittel nötig.|Sätt i gascylindern;För ner gascylinderns breda ände rakt i mitthålet.;Håll i underredet och dra loss gascylindern rakt upp.;Konan låser av sig själv – inget smörjmedel behövs.
`);

const phrases = readRows(`
安装|Align the joints and holes before fitting this part.|接合部と穴を揃えてから取り付けます。|끼우기 전에 이음새와 구멍을 맞추세요.|Richte Fugen und Bohrungen vor der Montage aus.|Rikta in fogar och hål innan delen sätts dit.
拆卸|Support the part and ease it out, protecting the edges.|部品を支えてゆっくり外し、縁を保護します。|부품을 받쳐 천천히 빼고 모서리를 보호하세요.|Stütze das Teil beim Lösen und schütze seine Kanten.|Stötta delen när du lossar den och skydda kanterna.
组装|Fit the parts|部品を取り付ける|부품 끼우기|Bauteile montieren|Montera delarna
紧固|Hold to tighten along the screw axis.|穴の軸を合わせ、長押しで締めます。|구멍 축을 맞추고 길게 눌러 조이세요.|Halte zum Festziehen entlang der Schraubenachse gedrückt.|Håll inne för att dra åt längs skruvens axel.
定位|Rotate until the joints and holes line up.|接合部と穴の位置が合うまで回します。|이음새와 구멍이 맞을 때까지 돌리세요.|Drehe das Teil, bis Fugen und Bohrungen fluchten.|Vrid delen tills fogar och hål ligger i linje.
偏心|Turn the cam lock to its stop with a Phillips screwdriver.|プラスドライバーでカムロックを止まるまで回します。|십자 드라이버로 캠락이 멈출 때까지 돌리세요.|Drehe den Exzenterverbinder mit einem Kreuzschlitzschraubendreher bis zum Anschlag.|Vrid excenterlåset till stopp med en kryssmejsel.
木销|Tap the wooden dowel straight in, leaving the other end exposed.|木ダボをまっすぐ軽く打ち込み、反対側を出しておきます。|목다보를 똑바로 두드려 끼우고 반대쪽 끝을 남기세요.|Klopfe den Holzdübel gerade ein und lasse das andere Ende herausstehen.|Knacka in träpluggen rakt och låt den andra änden sticka ut.
退木销|Pull the dowel straight out. Protect any exposed ends that remain.|木ダボはまっすぐ抜きます。残す場合は出ている先端を保護します。|목다보를 똑바로 빼세요. 남은 것은 노출된 끝을 보호하세요.|Ziehe den Holzdübel gerade heraus. Schütze freiliegende Enden, die am Möbel bleiben.|Dra ut träpluggen rakt. Skydda ändarna på pluggar som sitter kvar.
退螺丝|Support the panel while removing the screws and bag them by type.|板を支えながらネジを外し、種類ごとに袋へ入れます。|패널을 받친 상태에서 나사를 빼고 종류별로 봉투에 넣으세요.|Stütze die Platte beim Lösen der Schrauben und sortiere sie nach Typ.|Stötta skivan när skruvarna lossas och lägg skruvar av samma typ i en påse.
入螺丝|Start the screws by hand, then tighten them alternately.|ネジを手で仮締めし、交互に締めます。|나사를 손으로 먼저 끼우고 번갈아 조이세요.|Drehe die Schrauben von Hand an und ziehe sie abwechselnd fest.|Sätt i skruvarna för hand och dra sedan åt växelvis.
桌面四孔|Find the four leg holes underneath the top. Put down a blanket before turning it over.|天板の裏にある脚用の穴4か所を確認します。裏返す前に毛布を敷きます。|상판 아래 다리 구멍 네 곳을 찾으세요. 뒤집기 전에 담요를 까세요.|Suche die vier Beinbohrungen an der Unterseite. Lege vor dem Wenden eine Decke aus.|Hitta de fyra benhålen på undersidan. Lägg ut en filt innan du vänder skivan.
桌面走线|Check the underside holes on a blanket and leave room for cables at the back.|毛布の上で天板裏の取付穴を確認し、後ろに配線スペースを残します。|담요 위에서 상판 밑면 구멍을 확인하고 뒤쪽에 전선 자리를 남기세요.|Prüfe die Bohrungen auf einer Decke und lasse hinten Platz für Kabel.|Kontrollera hålen på en filt och lämna plats för kablar baktill.
拧紧桌面|Start the four fasteners under the desktop and secure both sides evenly.|天板の下から固定具4個を取り付け、左右を均等に締めます。|상판 아래에서 고정 부품 네 개를 끼우고 좌우를 고르게 조이세요.|Setze die vier Befestigungen von unten an und sichere beide Seiten gleichmäßig.|Sätt i de fyra fästena under skivan och fäst båda sidor jämnt.
松开桌面|Support the tabletop and undo the fasteners from below.|天板を支え、下側から固定具を外します。|상판을 받쳐 아래쪽에서 고정 부품을 푸세요.|Stütze die Tischplatte und löse die Befestigungen von unten.|Stötta bordsskivan och lossa fästena underifrån.
检查桌面|Check that the tabletop sits flush on both supports.|天板が左右の脚部にぴったり載っていることを確認します。|상판이 양쪽 지지대에 빈틈없이 놓였는지 확인하세요.|Prüfe, ob die Platte bündig auf beiden Gestellen aufliegt.|Kontrollera att skivan ligger an mot båda stöden.
配件|Hardware|固定具|부속품|Beschläge|Beslag
零件|Part|部品|부품|Bauteil|Del
工具|Tool|工具|공구|Werkzeug|Verktyg
工具替代|Use the size specified in the product instructions.|製品の説明書に記載されたサイズをお使いください。|제품 설명서에 표시된 규격을 사용하세요.|Verwende die in der Produktanleitung angegebene Größe.|Använd storleken som anges i produktens monteringsanvisning.
空地|Clear the work area.|作業スペースを確保します。|조립 공간을 확보하세요.|Schaffe Platz zum Montieren.|Frigör plats för monteringen.
人数|Get help with large panels.|大きな板は2人で持ちます。|큰 패널은 두 사람이 들어요.|Hebe große Platten zu zweit.|Var två när ni lyfter stora skivor.
十字螺丝刀|Phillips screwdriver|プラスドライバー|십자 드라이버|Kreuzschlitzschraubendreher|Kryssmejsel
内六角扳手（盒内附赠）|Allen key (included)|六角レンチ（付属）|육각 렌치 (동봉)|Innensechskantschlüssel (enthalten)|Insexnyckel (medföljer)
橡胶槌或小铁锤|Rubber mallet or hammer|ゴムハンマーまたは金づち|고무망치 또는 망치|Gummihammer oder Hammer|Gummiklubba eller hammare
徒手旋紧即可|Hand-tighten (no tools needed)|工具不要（手締め）|공구 불필요 (손조임)|Von Hand festziehen|Dra åt för hand
铺地纸箱/软垫|Cardboard or blanket|段ボールまたは毛布|골판지 또는 담요|Karton oder Decke|Kartong eller filt
1 人|1 person|1人|1명|1 Person|1 person
1–2 人（立起或抬面板时建议两人）|1–2 people (2 recommended for lifting)|1〜2人（立てる際は2人推奨）|1~2명 (세울 때 2명 권장)|1–2 Personen (zu zweit aufrichten)|1–2 personer (två rekommenderas vid lyft)
1.5 × 1.5 米空地|1.5 × 1.5 m clear floor|1.5 × 1.5 m のスペース|1.5 × 1.5 m 공간|1,5 × 1,5 m freie Fläche|1,5 × 1,5 m fri golvyta
2 × 1.5 米空地|2 × 1.5 m clear floor|2 × 1.5 m のスペース|2 × 1.5 m 공간|2 × 1,5 m freie Fläche|2 × 1,5 m fri golvyta
3 × 2 米空地|3 × 2 m clear floor|3 × 2 m のスペース|3 × 2 m 공간|3 × 2 m freie Fläche|3 × 2 m fri golvyta
`);

const aliases: Record<string, string> = {
  合上顶板: '合上顶板和中层隔板', 安放中层隔板: '合上顶板和中层隔板',
  装左侧滑轨板: '合起带轨侧板', 装右侧滑轨板: '合起带轨侧板',
  摆放左侧腿架: '立好左右桌腿架', 对齐右侧腿架: '立好左右桌腿架',
};

function phrase(key: string, i: number): string {
  return phrases.get(key)![i];
}

function localizeStep(step: StepSpec, i: number): StepSpec {
  const guide = guides.get(step.title)?.[i]?.split(';');
  const detail = guide && guide.length > 1 ? guide : guides.get(aliases[step.title])?.[i]?.split(';');
  const desktop = step.title === '拧紧四颗桌面锁紧螺栓';
  const title = guide?.[0] ?? (hasSourceText(step.title) ? phrase('组装', i) : step.title);
  const instruction = desktop ? phrase('拧紧桌面', i) : detail?.[1] ?? phrase('安装', i);
  const undo = desktop ? phrase('松开桌面', i) : detail?.[2] ?? phrase('拆卸', i);
  const tip = desktop ? phrase('检查桌面', i) : detail?.[3] ?? instruction;
  return {
    ...step,
    title, description: hasSourceText(step.description) ? instruction : step.description,
    disassembleTitle: hasSourceText(step.disassembleTitle) ? undo.replace(/[。.]$/, '') : step.disassembleTitle,
    disassembleDescription: hasSourceText(step.disassembleDescription) ? undo : step.disassembleDescription,
    tip: hasSourceText(step.tip) ? tip : step.tip,
    disassembleTip: step.disassembleTip && (hasSourceText(step.disassembleTip) ? undo : step.disassembleTip),
    hardwareSummary: step.hardwareSummary.split(' · ').map((group) => {
      const [name, amount] = group.split(/\s*×\s*/);
      const label = hasSourceText(name) ? displayPartName(name, '', i) : name;
      return amount ? `${label} × ${amount}` : label;
    }).join(' · '),
    caution: step.caution && { ...step.caution, text: hasSourceText(step.caution.text) ? tip : step.caution.text },
    loupe: step.loupe && { ...step.loupe, caption: localizedString(step.loupe.caption, tip) },
    hardwareBadge: step.hardwareBadge && {
      ...step.hardwareBadge, label: localizedString(step.hardwareBadge.label, phrase('配件', i)),
    },
    needItems: step.needItems?.map((item) => ({
      ...item, name: displayPartName(item.name, '', i), spec: localizedString(item.spec, item.code),
    })),
    callouts: step.callouts?.map((callout) => ({
      ...callout, text: displayPartName(callout.text, '', i), sub: localizedString(callout.sub, undefined),
    })),
  };
}

function localizedString(value: string | undefined, fallback: string | undefined) {
  if (value === undefined || !hasSourceText(value)) return value;
  return fallback ?? (value.replace(/[^0-9A-Za-z#×./ –-]/gu, '').trim() || undefined);
}

function partHint(part: PartSpec, index: number, undo: boolean) {
  if (part.ikeaCode === '#101350') return phrase(undo ? '退木销' : '木销', index);
  if (part.ikeaCode === '#118331' && !undo) return phrase('偏心', index);
  if (part.screwAxis) return phrase(undo ? '退螺丝' : '入螺丝', index);
  if (!undo && part.tip.startsWith('桌面底部四孔')) return phrase('桌面四孔', index);
  if (!undo && part.tip.startsWith('先在软垫上确认桌下孔位')) return phrase('桌面走线', index);
  return phrase(undo ? '拆卸' : '安装', index);
}

const actionHints: Partial<Record<BuildInteractionKind, string>> = {
  screw: '紧固', 'cam-lock': '偏心', 'tap-hammer': '木销',
};

export function localizeParametricModel(model: FurnitureModelDefinition, locale: NonSourceLocale): FurnitureModelDefinition {
  const i = language[locale];
  const categoryLabel = localizeCategory(model.meta.category, locale);
  const catalogItem = catalog.get(model.meta.id);
  const item = catalogItem && localizeCatalogItem(catalogItem, locale);
  const parts = model.parts.map((part) => ({
    ...part,
    name: displayPartName(part.name, part.enName, i),
    material: localizeMaterial(part.material, locale),
    tip: hasSourceText(part.tip) ? partHint(part, i, false) : part.tip,
    disassembleTip: hasSourceText(part.disassembleTip) ? partHint(part, i, true) : part.disassembleTip,
    specDetail: localizedString(part.specDetail, undefined),
  }));
  const partById = new Map(parts.map((part) => [part.id, part]));
  const steps = model.steps.map((step) => localizeStep(step, i));
  const meta = model.meta;
  const prep = model.prepGuide;
  return {
    ...model,
    meta: {
      ...meta,
      cnName: item?.localizedName ?? (hasSourceText(meta.cnName) ? categoryLabel : meta.cnName),
      subtitle: hasSourceText(meta.subtitle) ? categoryLabel : meta.subtitle,
      categoryLabel,
      materialSummary: item?.localizedMaterial ?? localizeMaterial(meta.materialSummary, locale),
      tagline: item?.localizedSummary ?? (hasSourceText(meta.tagline) ? categoryLabel : meta.tagline),
    },
    parts,
    steps,
    buildTasks: model.buildTasks.map((task) => {
      const part = partById.get(task.primaryPartId);
      const sourceStep = model.steps[task.guideStepIndex ?? part?.stepIndex ?? -1];
      const step = steps[task.guideStepIndex ?? part?.stepIndex ?? -1];
      const hint = task.interaction && actionHints[task.interaction];
      return {
        ...task,
        label: hasSourceText(task.label)
          ? task.label === sourceStep?.title ? step?.title ?? phrase('组装', i) : part?.name ?? phrase('组装', i)
          : task.label,
        sublabel: hasSourceText(task.sublabel)
          ? hint ? phrase(hint, i) : task.needsAlignment ? phrase('定位', i) : step?.description ?? phrase('安装', i)
          : task.sublabel,
        hardwareHint: localizedString(task.hardwareHint, part?.ikeaCode),
      };
    }),
    prepGuide: prep && {
      ...prep,
      floorSpace: phrases.get(prep.floorSpace)?.[i] ?? localizedString(prep.floorSpace, phrase('空地', i))!,
      people: phrases.get(prep.people)?.[i] ?? localizedString(prep.people, phrase('人数', i))!,
      notInBoxNote: localizedString(prep.notInBoxNote, undefined),
      tools: prep.tools.map((tool) => ({
        ...tool,
        name: phrases.get(tool.name)?.[i] ?? localizedString(tool.name, phrase('工具', i))!,
        workaround: localizedString(tool.workaround, phrase('工具替代', i))!,
      })),
      checklist: prep.checklist.map((row) => ({
        ...row,
        name: displayPartName(row.name, partById.get(row.partIds[0])?.enName ?? '', i),
        spec: localizedString(row.spec, '')!,
      })),
      unpackCallouts: prep.unpackCallouts.map((callout) => ({
        ...callout,
        text: localizedString(callout.text, callout.partIds?.[0] && partById.get(callout.partIds[0])?.name) ?? callout.id,
        sub: localizedString(callout.sub, undefined),
      })),
    },
  };
}
