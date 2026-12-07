import type { DifficultyLevel, FurnitureCategory, IkeaCatalogItem } from '../types/furniture';
import type { Locale, LocalizedCatalogItem, NonSourceLocale } from './types';

export const CATEGORY_LABELS: Record<Locale, Record<FurnitureCategory, string>> = {
  'zh-CN': { stool: '凳子', table: '桌几', storage: '储物', shelf: '书架与搁架', chair: '椅子', sofa: '沙发', desk: '书桌与办公' },
  en: { stool: 'Stools', table: 'Tables', storage: 'Storage', shelf: 'Bookcases & shelving', chair: 'Chairs', sofa: 'Sofas', desk: 'Desks & office' },
  ja: { stool: 'スツール・踏み台', table: 'テーブル', storage: '収納家具', shelf: '本棚・シェルフ', chair: 'チェア', sofa: 'ソファ', desk: 'デスク・オフィス' },
  ko: { stool: '스툴·발판', table: '테이블', storage: '수납가구', shelf: '책장·선반', chair: '의자', sofa: '소파', desk: '책상·사무용 가구' },
  de: { stool: 'Hocker', table: 'Tische', storage: 'Aufbewahrung', shelf: 'Bücherregale & Regale', chair: 'Stühle', sofa: 'Sofas', desk: 'Schreibtische & Büro' },
  sv: { stool: 'Pallar', table: 'Bord', storage: 'Förvaring', shelf: 'Bokhyllor och hyllor', chair: 'Stolar', sofa: 'Soffor', desk: 'Skrivbord och kontor' },
};

const DIFFICULTY: Record<Locale, Record<DifficultyLevel, string>> = {
  'zh-CN': { 轻松: '轻松', 适中: '适中', 进阶: '进阶' },
  en: { 轻松: 'Easy', 适中: 'Moderate', 进阶: 'Advanced' },
  ja: { 轻松: 'かんたん', 适中: 'ふつう', 进阶: '上級' },
  ko: { 轻松: '쉬움', 适中: '보통', 进阶: '어려움' },
  de: { 轻松: 'Einfach', 适中: 'Mittelschwer', 进阶: 'Anspruchsvoll' },
  sv: { 轻松: 'Enkel', 适中: 'Medelsvår', 进阶: 'Avancerad' },
};

export const CATEGORY_SHORT_LABELS: Record<Locale, Record<FurnitureCategory, string>> = {
  'zh-CN': { stool: '凳子', table: '桌几', storage: '储物', shelf: '书架', chair: '椅子', sofa: '沙发', desk: '办公' },
  en: { stool: 'Stools', table: 'Tables', storage: 'Storage', shelf: 'Shelves', chair: 'Chairs', sofa: 'Sofas', desk: 'Desks' },
  ja: { stool: 'スツール', table: 'テーブル', storage: '収納', shelf: '棚', chair: 'チェア', sofa: 'ソファ', desk: 'デスク' },
  ko: { stool: '스툴', table: '테이블', storage: '수납', shelf: '선반', chair: '의자', sofa: '소파', desk: '책상' },
  de: { stool: 'Hocker', table: 'Tische', storage: 'Stauraum', shelf: 'Regale', chair: 'Stühle', sofa: 'Sofas', desk: 'Büro' },
  sv: { stool: 'Pallar', table: 'Bord', storage: 'Förvaring', shelf: 'Hyllor', chair: 'Stolar', sofa: 'Soffor', desk: 'Bänk' },
};

export function localizeCategory(category: FurnitureCategory, locale: Locale): string {
  return CATEGORY_LABELS[locale][category];
}

export function localizeCategoryShort(category: FurnitureCategory, locale: Locale): string {
  return CATEGORY_SHORT_LABELS[locale][category];
}

export function localizeDifficulty(difficulty: DifficultyLevel, locale: Locale): string {
  return DIFFICULTY[locale][difficulty];
}

type LocalizedText = readonly [en: string, ja: string, ko: string, de: string, sv: string];
const localeIndex: Record<NonSourceLocale, number> = { en: 0, ja: 1, ko: 2, de: 3, sv: 4 };

function table(source: string): ReadonlyMap<string, LocalizedText> {
  return new Map(source.trim().split('\n').map((line) => {
    const [key, en, ja, ko, de, sv] = line.split('|');
    return [key, [en, ja, ko, de, sv]];
  }));
}

const PRODUCT_NAMES = table(`
踏脚凳|Step stool|踏み台|스텝스툴|Tritthocker|Trappall
边桌|Side table|サイドテーブル|사이드테이블|Beistelltisch|Sidobord
方格储物柜|Cube storage unit|キューブ収納|큐브 수납장|Würfelregal|Kubhylla
四格书架|Four-cube shelving unit|4マスシェルフ|4칸 선반유닛|Regal mit 4 Fächern|Hylla med 4 fack
书架|Bookcase|本棚|책장|Bücherregal|Bokhylla
五斗抽屉柜|Chest of 5 drawers|チェスト（引き出し5段）|5단 서랍장|Kommode mit 5 Schubladen|Byrå med 5 lådor
扶手椅|Armchair|パーソナルチェア|암체어|Sessel|Fåtölj
松木搁架|Pine shelving unit|パイン材シェルフ|소나무 선반유닛|Kiefernregal|Hylla i furu
搁架单元|Shelving unit|シェルフユニット|선반유닛|Regalelement|Hyllsektion
搁板架|Open shelving unit|オープンシェルフ|오픈 선반유닛|Offenes Regal|Öppen hylla
金属搁架|Metal shelving unit|メタルシェルフ|금속 선반유닛|Metallregal|Metallhylla
单列搁架|Narrow shelving unit|スリムシェルフ|슬림 선반유닛|Schmales Regal|Smal hylla
四斗抽屉柜|Chest of 4 drawers|チェスト（引き出し4段）|4단 서랍장|Kommode mit 4 Schubladen|Byrå med 4 lådor
三斗抽屉柜|Chest of 3 drawers|チェスト（引き出し3段）|3단 서랍장|Kommode mit 3 Schubladen|Byrå med 3 lådor
六斗抽屉柜|Chest of 6 drawers|チェスト（引き出し6個）|6칸 서랍장|Kommode mit 6 Schubladen|Byrå med 6 lådor
八斗抽屉柜|Chest of 8 drawers|チェスト（引き出し8個）|8칸 서랍장|Kommode mit 8 Schubladen|Byrå med 8 lådor
电视柜|TV bench|テレビ台|TV장식장|TV-Bank|Tv-bänk
储物组合|Storage combination|収納コンビネーション|수납 콤비네이션|Aufbewahrungskombination|Förvaringskombination
金属柜|Metal cabinet|メタルキャビネット|금속 수납장|Metallschrank|Metallskåp
衣柜框架|Wardrobe frame|ワードローブフレーム|옷장 프레임|Kleiderschrankkorpus|Garderobsstomme
双门储物柜|Cabinet with 2 doors|キャビネット 扉2枚付き|2도어 수납장|Schrank mit 2 Türen|Skåp med 2 dörrar
手推车|Trolley|ワゴン|트롤리|Rollwagen|Rullvagn
推车|Trolley|ワゴン|트롤리|Rollwagen|Rullvagn
茶几|Coffee table|コーヒーテーブル|커피테이블|Couchtisch|Soffbord
托盘桌|Tray table|トレイテーブル|트레이테이블|Tabletttisch|Brickbord
伸缩餐桌|Extendable dining table|伸長式ダイニングテーブル|확장형 식탁|Ausziehbarer Esstisch|Utdragbart matbord
伸缩型餐桌|Extendable dining table|伸長式ダイニングテーブル|확장형 식탁|Ausziehbarer Esstisch|Utdragbart matbord
折叠餐桌|Drop-leaf dining table|ドロップリーフダイニングテーブル|접이식 식탁|Klapptisch zum Essen|Slagbord för matplats
折叠式餐桌|Foldable dining table|折りたたみダイニングテーブル|접이식 식탁|Klappbarer Esstisch|Hopfällbart matbord
嵌套桌|Nest of tables|ネストテーブル|네스팅 테이블|Satztisch|Satsbord
书桌|Desk|デスク|책상|Schreibtisch|Skrivbord
电竞桌|Gaming desk|ゲーミングデスク|게이밍 책상|Gaming-Schreibtisch|Gamingbord
手摇升降桌|Crank-operated sit/stand desk|手動昇降式デスク|수동 높이조절 책상|Höhenverstellbarer Schreibtisch mit Kurbel|Sitt-/ståbord med vev
办公桌|Office desk|オフィスデスク|사무용 책상|Büroschreibtisch|Kontorsskrivbord
高脚凳|Bar stool|バースツール|바스툴|Barhocker|Barpall
三脚凳|Three-legged stool|三脚スツール|다리 3개 스툴|Dreibeinhocker|Trebent pall
圆凳|Round stool|丸型スツール|원형 스툴|Runder Hocker|Rund pall
靠背椅|Chair with backrest|背もたれ付きチェア|등받이 의자|Stuhl mit Rückenlehne|Stol med ryggstöd
透明椅|Transparent chair|透明チェア|투명 의자|Transparenter Stuhl|Transparent stol
衣架和带鞋柜凳子|Coat rack and shoe-storage bench|コートラック＆シューズ収納ベンチ|코트걸이와 신발수납 벤치|Garderobenständer und Schuhbank|Klädställning och skobänk
凳|Stool|スツール|스툴|Hocker|Pall
踏脚凳带扶手，2阶|Two-step stool with handrail|手すり付き踏み台（2段）|손잡이형 2단 발판|Zweistufiger Tritthocker mit Haltegriff|Tvåstegspall med handtag
儿童防滑凳|Children’s non-slip step stool|子ども用 滑り止め付き踏み台|어린이용 미끄럼 방지 발판|Rutschfester Kindertritt|Halksäker barnpall
长凳|Bench|ベンチ|벤치|Bank|Bänk
踏脚凳带扶手|Step stool with handrail|手すり付き踏み台|손잡이형 발판|Tritthocker mit Haltegriff|Trappall med handtag
长凳,可放鞋|Bench with shoe storage|シューズ収納付きベンチ|신발수납 벤치|Bank mit Schuhablage|Bänk med skoförvaring
折叠凳|Folding stool|折りたたみスツール|접이식 스툴|Klapphocker|Fällpall
储物凳|Storage stool|収納付きスツール|수납 스툴|Hocker mit Stauraum|Förvaringspall
脚凳|Footstool|フットスツール|풋스툴|Fußhocker|Fotpall
餐桌|Dining table|ダイニングテーブル|식탁|Esstisch|Matbord
床头桌|Bedside table|ベッドサイドテーブル|침대협탁|Nachttisch|Sängbord
桌子和2个凳子|Table and 2 stools|テーブル＆スツール2脚|테이블과 스툴 2개|Tisch und 2 Hocker|Bord och 2 pallar
桌子和2个凳子，户外|Outdoor table and 2 stools|屋外用テーブル＆スツール2脚|야외용 테이블과 스툴 2개|Tisch und 2 Hocker für draußen|Bord och 2 pallar, utomhus
桌子和两折叠椅|Table and 2 folding chairs|テーブル＆折りたたみチェア2脚|테이블과 접이식 의자 2개|Tisch und 2 Klappstühle|Bord och 2 klappstolar
一桌二椅|Table and 2 chairs|テーブル＆チェア2脚|테이블과 의자 2개|Tisch und 2 Stühle|Bord och 2 stolar
壁装折叠桌|Wall-mounted drop-leaf table|壁取り付け式ドロップリーフテーブル|벽부착 접이식 테이블|Wandklapptisch|Väggmonterat klaffbord
折叠桌|Folding table|折りたたみテーブル|접이식 테이블|Klapptisch|Fällbord
三门鞋柜|Shoe cabinet with 3 compartments|シューズキャビネット（3段）|3칸 신발장|Schuhschrank mit 3 Fächern|Skoskåp med 3 fack
抽屉柜|Chest of drawers|チェスト|서랍장|Kommode|Byrå
储物柜|Cabinet|キャビネット|수납장|Schrank|Skåp
衣柜|Wardrobe|ワードローブ|옷장|Kleiderschrank|Garderob
四格柜|Four-cube storage unit|4マス収納|4칸 수납장|Aufbewahrungsregal mit 4 Fächern|Förvaringshylla med 4 fack
餐边柜|Sideboard|サイドボード|사이드보드|Sideboard|Sideboard
鞋柜/储藏|Shoe/storage cabinet|シューズ収納キャビネット|신발장·수납장|Schuh-/Aufbewahrungsschrank|Skoskåp/förvaring
带门单柜|Cabinet with door|扉付きキャビネット|도어 수납장|Schrank mit Tür|Skåp med dörr
单门壁柜|Wall cabinet with door|ウォールキャビネット 扉付き|도어 벽수납장|Wandschrank mit Tür|Väggskåp med dörr
壁柜组合|Wall cabinet combination|ウォールキャビネットコンビネーション|벽수납장 콤비네이션|Wandschrankkombination|Väggskåpskombination
壁柜，带1层搁板/1扇柜门|Wall cabinet with 1 shelf and 1 door|ウォールキャビネット 棚板1枚・扉1枚付き|선반 1개·도어 1개 벽수납장|Wandschrank mit 1 Einlegeboden und 1 Tür|Väggskåp med 1 hyllplan och 1 dörr
玻璃门吊柜|Wall cabinet with glass door|ウォールキャビネット ガラス扉付き|유리도어 벽수납장|Wandschrank mit Glastür|Väggskåp med glasdörr
二屉壁柜|Wall cabinet with 2 drawers|ウォールキャビネット 引き出し2個付き|서랍 2개 벽수납장|Wandschrank mit 2 Schubladen|Väggskåp med 2 lådor
壁装搁架单元|Wall-mounted shelving unit|壁掛けシェルフユニット|벽부착 선반유닛|Wandregal|Vägghylla
搁架单元，带4个插件|Shelving unit with 4 inserts|シェルフユニット インサート4個付き|인서트 4개 선반유닛|Regal mit 4 Einsätzen|Hyllsektion med 4 insatser
带门搁架单元|Shelving unit with doors|扉付きシェルフユニット|도어 선반유닛|Regal mit Türen|Hyllsektion med dörrar
储物单元|Storage unit|収納ユニット|수납유닛|Aufbewahrungselement|Förvaringsenhet
带脚轮框架/展示柜|Display cabinet with castors|キャスター付きディスプレイキャビネット|바퀴 달린 진열장|Vitrine auf Rollen|Vitrinskåp på hjul
玻璃门柜|Glass-door cabinet|ガラス扉キャビネット|유리도어 수납장|Vitrine mit Glastür|Skåp med glasdörr
带脚轮搁架单元|Shelving unit with castors|キャスター付きシェルフユニット|바퀴 달린 선반유닛|Regal auf Rollen|Hyllsektion på hjul
床头桌/搁架单元|Bedside table / shelving unit|ベッドサイドテーブル／シェルフ|침대협탁 겸 선반유닛|Nachttisch / Regal|Sängbord / hylla
书柜，带可折叠桌|Bookcase with folding table|折りたたみテーブル付き本棚|접이식 테이블 책장|Bücherregal mit Klapptisch|Bokhylla med fällbord
折叠椅|Folding chair|折りたたみチェア|접이식 의자|Klappstuhl|Klappstol
办公椅|Office chair|オフィスチェア|사무용 의자|Bürostuhl|Kontorsstol
椅子|Chair|チェア|의자|Stuhl|Stol
带扶手办公椅|Office chair with armrests|アームレスト付きオフィスチェア|팔걸이 사무용 의자|Bürostuhl mit Armlehnen|Kontorsstol med armstöd
单人沙发/扶手椅|Armchair|1人掛けアームチェア|1인용 암체어|Sessel|Fåtölj
转椅+椅子垫|Swivel chair with seat pad|チェアパッド付き回転チェア|의자패드 포함 회전의자|Drehstuhl mit Sitzkissen|Snurrstol med sittdyna
会议椅|Conference chair|会議用チェア|회의용 의자|Konferenzstuhl|Konferensstol
高背扶手椅和脚凳|High-back armchair and footstool|ハイバックチェア＆フットスツール|하이백 암체어와 풋스툴|Hochlehnsessel und Fußhocker|Fåtölj med högt ryggstöd och fotpall
转椅|Swivel chair|回転チェア|회전의자|Drehstuhl|Snurrstol
坐/站两用式办公桌|Sit/stand desk|昇降式デスク|높이조절 책상|Sitz-/Stehschreibtisch|Sitt-/ståskrivbord
坐/站两用式电竞桌|Sit/stand gaming desk|昇降式ゲーミングデスク|높이조절 게이밍 책상|Sitz-/Steh-Gaming-Schreibtisch|Höj- och sänkbart gamingbord
电竞站|Gaming station|ゲーミングステーション|게이밍 스테이션|Gaming-Station|Gamingstation
带搁板电竞桌|Gaming desk with shelf|棚付きゲーミングデスク|선반 게이밍 책상|Gaming-Schreibtisch mit Ablage|Gamingbord med hylla
折叠办公桌|Foldable desk|折りたたみデスク|접이식 책상|Klappschreibtisch|Hopfällbart skrivbord
工作台|Work bench|ワークベンチ|작업대|Werkbank|Arbetsbänk
电竞桌和椅子|Gaming desk and chair|ゲーミングデスク＆チェア|게이밍 책상과 의자|Gaming-Schreibtisch und Stuhl|Gamingbord och stol
沙发|Sofa|ソファ|소파|Sofa|Soffa
双人沙发|2-seat sofa|2人掛けソファ|2인용 소파|2er-Sofa|2-sitssoffa
三人沙发|3-seat sofa|3人掛けソファ|3인용 소파|3er-Sofa|3-sitssoffa
沙发床|Sofa-bed|ソファベッド|소파베드|Schlafsofa|Bäddsoffa
`);

const DEFAULT_NAME: Record<FurnitureCategory, string> = {
  stool: '凳', table: '边桌', storage: '储物柜', shelf: '搁架单元', chair: '椅子', sofa: '沙发', desk: '书桌',
};

const PRODUCT_SUFFIXES = [...PRODUCT_NAMES].sort(([a], [b]) => b.length - a.length);

function productName(item: IkeaCatalogItem, language: number): string {
  if (item.id === 'ivar') return ['Shelving unit with cabinet and storage tray', 'シェルフユニット キャビネット＆収納トレイ付き', '수납장·정리 트레이 선반유닛', 'Regal mit Schrank und Ablagebox', 'Hyllsektion med skåp och förvaringsbricka'][language];
  const title = item.cnName.split(/\s+/).slice(1).join(' ').replace(/^(?:PS\s*)?(?:20\d\d\s*)?/i, '');
  const exact = PRODUCT_NAMES.get(title);
  if (exact) return exact[language];
  for (const [source, names] of PRODUCT_SUFFIXES) {
    if (title.endsWith(source)) return names[language];
  }
  return PRODUCT_NAMES.get(DEFAULT_NAME[item.category])![language];
}

const MATERIALS = table(`
实心山毛榉|Solid beech|ビーチ無垢材|너도밤나무 원목|Massive Buche|Massiv bok
实心桦木|Solid birch|バーチ無垢材|자작나무 원목|Massive Birke|Massiv björk
实心松木|Solid pine|パイン無垢材|소나무 원목|Massive Kiefer|Massiv furu
实心木材|Solid wood|無垢材|원목|Massivholz|Massivt trä
实心相思木|Solid acacia|アカシア無垢材|아카시아 원목|Massive Akazie|Massiv akacia
刨花板|Particleboard|パーティクルボード|파티클보드|Spanplatte|Spånskiva
纤维板|Fibreboard|繊維板|섬유판|Hartfaserplatte|Träfiberskiva
蜂窝纸芯|Honeycomb paper filling|ハニカム構造ペーパーパッキング|허니콤 종이 충전재|Papierwabenfüllung|Pappersfyllning med bikakestruktur
贴面|Veneer|突き板|무늬목|Furnier|Faner
纸箔|Paper foil|ペーパーフォイル|페이퍼포일|Papierfolie|Pappersfolie
钢制滑轨|Steel runners|スチール製レール|스틸 레일|Stahlführungen|Stålskenor
弯曲层压木|Bent laminated wood|積層曲げ木|성형 적층목재|Gebogenes Schichtholz|Formpressat skiktlimmat trä
桦木贴面|Birch veneer|バーチ突き板|자작나무 무늬목|Birkenfurnier|Björkfaner
橡木贴面|Oak veneer|オーク突き板|참나무 무늬목|Eichenfurnier|Ekfaner
胡桃木贴面|Walnut veneer|ウォールナット突き板|호두나무 무늬목|Nussbaumfurnier|Valnötsfaner
白蜡木贴面|Ash veneer|アッシュ突き板|물푸레나무 무늬목|Eschenfurnier|Askfaner
聚酯纤维|Polyester|ポリエステル|폴리에스테르|Polyester|Polyester
泡沫填充|Foam filling|フォームの詰め物|폼 충전재|Schaumstofffüllung|Skumfyllning
镀锌钢|Galvanised steel|亜鉛メッキスチール|아연도금 스틸|Verzinkter Stahl|Galvaniserat stål
粉末涂层钢|Powder-coated steel|粉体塗装スチール|파우더코팅 스틸|Pulverbeschichteter Stahl|Pulverlackerat stål
钢化玻璃|Tempered glass|強化ガラス|강화유리|Gehärtetes Glas|Härdat glas
聚丙烯塑料|Polypropylene plastic|ポリプロピレンプラスチック|폴리프로필렌 플라스틱|Polypropylen|Propenplast
聚丙烯储物盒|Polypropylene storage boxes|ポリプロピレン製収納ボックス|폴리프로필렌 수납함|Boxen aus Polypropylen|Förvaringslådor i propenplast
聚丙烯|Polypropylene|ポリプロピレン|폴리프로필렌|Polypropylen|Propenplast
塑料封边|Plastic edging|プラスチックエッジ|플라스틱 테두리|Kunststoffkante|Plastkant
钢制铰链|Steel hinges|スチール製ヒンジ|스틸 경첩|Stahlscharniere|Gångjärn i stål
塑料脚轮|Plastic castors|プラスチック製キャスター|플라스틱 바퀴|Kunststoffrollen|Plasthjul
桦木胶合板|Birch plywood|バーチ合板|자작나무 합판|Birkensperrholz|Björkplywood
三聚氰胺贴面|Melamine foil|メラミン仕上げ|멜라민 마감|Melaminbeschichtung|Melaminfolie
三聚氰胺贴面刨花板|Melamine-faced particleboard|メラミン化粧パーティクルボード|멜라민 마감 파티클보드|Melaminbeschichtete Spanplatte|Melaminbelagd spånskiva
涂层钢|Coated steel|塗装スチール|코팅 스틸|Beschichteter Stahl|Lackerat stål
钢制升降螺杆|Steel height-adjustment spindle|スチール製昇降スピンドル|스틸 높이조절 나사축|Stahlspindel zur Höhenverstellung|Justerspindel i stål
模压桦木层压板|Moulded birch laminate|成形バーチ積層材|성형 자작나무 적층재|Formgepresstes Birkenschichtholz|Formpressat björkskiktträ
木质框架|Wood frame|木製フレーム|목재 프레임|Holzgestell|Trästomme
聚氨酯泡沫|Polyurethane foam|ポリウレタンフォーム|폴리우레탄 폼|Polyurethanschaum|Polyuretanskum
聚酯纤维布|Polyester fabric|ポリエステル生地|폴리에스테르 패브릭|Polyesterstoff|Polyestertyg
实木椅脚|Solid wood legs|無垢材の脚|원목 다리|Massivholzbeine|Ben i massivt trä
聚碳酸酯|Polycarbonate|ポリカーボネート|폴리카보네이트|Polycarbonat|Polykarbonat
镀铬钢|Chrome-plated steel|クロムメッキスチール|크롬도금 스틸|Verchromter Stahl|Förkromat stål
橙色踏板与凳架|Orange tread and frame|オレンジの踏み板とフレーム|주황색 발판과 프레임|Orange Trittfläche und Gestell|Orange steg och stomme
涂层钢架|Coated steel frame|塗装スチールフレーム|코팅 스틸 프레임|Beschichtetes Stahlgestell|Lackerad stålstomme
座板|Seat panel|座板|좌판|Sitzplatte|Sitsplatta
防滑脚垫|Non-slip feet|滑り止め付き脚|미끄럼 방지 발받침|Rutschfeste Füße|Halksäkra fötter
聚丙烯座面|Polypropylene seat|ポリプロピレン製シート|폴리프로필렌 좌판|Sitz aus Polypropylen|Sits i propenplast
涂层钢腿|Coated steel legs|塗装スチール製の脚|코팅 스틸 다리|Beschichtete Stahlbeine|Lackerade stålben
聚丙烯踏板|Polypropylene tread|ポリプロピレン製踏み板|폴리프로필렌 발판|Trittfläche aus Polypropylen|Steg i propenplast
座面与椅架|Seat and chair frame|座面とチェアフレーム|좌판과 의자 프레임|Sitz und Stuhlgestell|Sits och stolsstomme
踏板与凳架|Tread and stool frame|踏み板と台のフレーム|발판과 스툴 프레임|Trittfläche und Hockergestell|Steg och pallstomme
竹材|Bamboo|竹|대나무|Bambus|Bambu
松木|Pine|パイン材|소나무|Kiefer|Furu
桦木|Birch|バーチ材|자작나무|Birke|Björk
相思木|Acacia|アカシア材|아카시아|Akazie|Akacia
蓝色涂层钢调节件|Blue-coated steel adjuster|ブルーの塗装スチール製調節金具|파란색 코팅 스틸 조절장치|Blau beschichteter Stahlversteller|Justerbeslag i blåmålat stål
芭蕉纤维编织座面|Woven banana-fibre seat|バナナ繊維の編み座面|바나나 섬유로 짠 좌판|Geflochtener Sitz aus Bananenfasern|Flätad sits i bananfiber
台面与桌架|Tabletop and frame|天板と下部フレーム|상판과 프레임|Tischplatte und Gestell|Bordsskiva och stativ
涂层金属|Coated metal|塗装金属|코팅 금속|Beschichtetes Metall|Lackerad metall
橡胶木|Rubberwood|ゴムノキ|고무나무|Gummibaumholz|Gummiträ
折叠式桌面与深色支架|Folding tabletop and dark frame|折りたたみ天板とダークカラーのフレーム|접이식 상판과 어두운 프레임|Klappbare Tischplatte und dunkles Gestell|Fällbar bordsskiva och mörkt stativ
玻璃台面|Glass top|ガラス天板|유리 상판|Glasplatte|Glasskiva
金属框架|Metal frame|金属製フレーム|금속 프레임|Metallgestell|Metallstomme
陶瓷面材|Ceramic surface|セラミック仕上げ|세라믹 마감|Keramikoberfläche|Keramisk yta
桌架|Table frame|テーブルフレーム|테이블 프레임|Tischgestell|Bordsstativ
钢架|Steel frame|スチールフレーム|스틸 프레임|Stahlgestell|Stålstomme
仿桦木纹台面|Birch-effect tabletop|バーチ調の天板|자작나무무늬 상판|Tischplatte in Birkenoptik|Bordsskiva med björkmönster
木纹板件|Wood-effect panels|木目調のパネル|나뭇결무늬 패널|Paneele in Holzoptik|Skivor med trämönster
红色涂饰松木胶合板|Red-finished pine plywood|赤い塗装のパイン合板|빨간색 마감 소나무 합판|Rot lackiertes Kiefernsperrholz|Rödlackerad furuplywood
藤编柜身|Woven rattan body|籐編みの本体|라탄 본체|Korpus aus Rattangeflecht|Stomme av flätad rotting
床边台面|Bedside top|ベッドサイドの天板|침대 옆 상판|Nachttischplatte|Sängbordsskiva
深色玻璃|Dark glass|ダークガラス|짙은 색 유리|Dunkles Glas|Mörkt glas
黑色框架|Black frame|ブラックフレーム|검은색 프레임|Schwarzes Gestell|Svart stomme
金色涂饰支架|Gold-coloured frame|ゴールドカラーの脚部|금색 프레임|Goldfarbenes Gestell|Guldfärgat stativ
柜体与门板|Cabinet body and doors|キャビネット本体と扉|수납장 본체와 도어|Schrankkorpus und Türen|Skåpstomme och dörrar
柜体|Cabinet body|キャビネット本体|수납장 본체|Schrankkorpus|Skåpstomme
抽屉与导向件|Drawers and runners|引き出しとレール|서랍과 레일|Schubladen und Führungen|Lådor och skenor
白蜡木贴面板件|Ash-veneered panels|アッシュ突き板のパネル|물푸레나무 무늬목 패널|Eschenfurnierte Paneele|Skivor med askfaner
金属五金|Metal fittings|金属製固定具|금속 부속품|Metallbeschläge|Metallbeslag
车架|Trolley frame|ワゴンフレーム|트롤리 프레임|Rollwagengestell|Vagnsstomme
储物层与脚轮|Storage tiers and castors|収納段とキャスター|수납 선반과 바퀴|Ablagen und Rollen|Förvaringsplan och hjul
板式柜体|Panelled cabinet body|板材のキャビネット本体|패널 수납장 본체|Schrankkorpus aus Plattenmaterial|Skåpstomme av skivmaterial
白色柜体|White cabinet body|ホワイトのキャビネット本体|흰색 수납장 본체|Weißer Schrankkorpus|Vit skåpstomme
镜面门板|Mirrored doors|ミラー扉|거울 도어|Spiegeltüren|Spegeldörrar
贴面板件|Veneered panels|突き板のパネル|무늬목 패널|Furnierte Paneele|Fanerade skivor
树脂柜体|Plastic cabinet body|樹脂製キャビネット本体|플라스틱 수납장 본체|Kunststoffkorpus|Skåpstomme i plast
实心松木台面|Solid pine worktop|パイン無垢材の天板|소나무 원목 상판|Arbeitsplatte aus massiver Kiefer|Bänkskiva i massiv furu
黑色钢架|Black steel frame|ブラックのスチールフレーム|검은색 스틸 프레임|Schwarzes Stahlgestell|Svart stålstomme
松木层板与手推车架|Pine shelves and trolley frame|パイン材の棚板とワゴンフレーム|소나무 선반과 트롤리 프레임|Kiefernablagen und Rollwagengestell|Hyllplan i furu och vagnsstomme
淡紫色板件|Lilac panels|ライラック色のパネル|연보라색 패널|Fliederfarbene Paneele|Syrenlila skivor
玻璃门|Glass door|ガラス扉|유리도어|Glastür|Glasdörr
涂层钢框|Coated steel frame|塗装スチールフレーム|코팅 스틸 프레임|Beschichtetes Stahlgestell|Lackerad stålstomme
网篮|Mesh baskets|メッシュバスケット|메시 바구니|Netzkörbe|Nätkorgar
橡木贴面板件|Oak-veneered panels|オーク突き板のパネル|참나무 무늬목 패널|Eichenfurnierte Paneele|Skivor med ekfaner
框架与搁板|Frame and shelves|フレームと棚板|프레임과 선반|Gestell und Einlegeböden|Stomme och hyllplan
白色板件|White panels|ホワイトのパネル|흰색 패널|Weiße Paneele|Vita skivor
玻璃搁板与门|Glass shelves and doors|ガラス棚板と扉|유리선반과 도어|Glasböden und Türen|Glashyllor och dörrar
煤黑色金属框架|Charcoal metal frame|チャコールのメタルフレーム|차콜색 금속 프레임|Anthrazitfarbenes Metallgestell|Antracitgrå metallstomme
玻璃门与搁板|Glass doors and shelves|ガラス扉と棚板|유리도어와 선반|Glastüren und Einlegeböden|Glasdörrar och hyllplan
漆饰板件|Painted panels|塗装パネル|도장 패널|Lackierte Paneele|Lackerade skivor
白色漆饰松木|White-painted pine|ホワイト塗装のパイン材|흰색 도장 소나무|Weiß lackierte Kiefer|Vitlackerad furu
织物软包|Fabric upholstery|布張り|패브릭 커버|Stoffbezug|Tygklädsel
软包框架|Upholstered frame|布張りフレーム|패브릭 마감 프레임|Gepolstertes Gestell|Stoppad stomme
织物椅套|Fabric chair cover|チェア用布カバー|패브릭 의자커버|Stuhlbezug aus Stoff|Stolsöverdrag i tyg
白色椅架|White chair frame|ホワイトのチェアフレーム|흰색 의자 프레임|Weißes Stuhlgestell|Vit stolsstomme
米色织物椅套|Beige fabric chair cover|ベージュの布カバー|베이지색 패브릭 커버|Beiger Stuhlbezug aus Stoff|Beige stolsöverdrag i tyg
棕色皮革|Brown leather|ブラウンの革|갈색 가죽|Braunes Leder|Brunt läder
金属底座|Metal base|金属製ベース|금속 받침대|Metallfuß|Underrede i metall
软包座面|Upholstered seat|布張りの座面|패브릭 좌판|Gepolsterter Sitz|Stoppad sits
金属底架|Metal underframe|金属製下部フレーム|금속 하부프레임|Metalluntergestell|Underrede i metall
深色座面|Dark seat|ダークカラーの座面|짙은색 좌판|Dunkler Sitz|Mörk sits
网布靠背与金属底座|Mesh backrest and metal base|メッシュの背もたれと金属製ベース|메시 등받이와 금속 받침대|Netzrückenlehne und Metallfuß|Nätrygg och metallunderrede
织物软垫|Fabric cushions|布製クッション|패브릭 쿠션|Stoffkissen|Tygdynor
塑料藤编|Synthetic rattan|人工籐|인조 라탄|Kunststoffgeflecht|Konstrotting
胡桃木纹框架|Walnut-effect frame|ウォールナット調フレーム|호두나무무늬 프레임|Gestell in Nussbaumoptik|Stomme med valnötsmönster
深灰蓝织物软垫|Dark grey-blue fabric cushions|ダークグレーブルーの布製クッション|진한 회청색 패브릭 쿠션|Dunkelgraublaue Stoffkissen|Mörkt gråblå tygdynor
黑色皮革与涂层织物软包|Black leather and coated fabric upholstery|ブラックの革とコーティング布の張り地|검은색 가죽과 코팅 패브릭 커버|Schwarzer Leder- und beschichteter Stoffbezug|Svart läder och belagd tygklädsel
轻质桌面|Lightweight tabletop|軽量天板|경량 상판|Leichte Tischplatte|Lätt bordsskiva
桌面与底架|Tabletop and underframe|天板と下部フレーム|상판과 하부프레임|Tischplatte und Untergestell|Bordsskiva och underrede
金属脚轮桌腿|Metal legs with castors|キャスター付き金属脚|바퀴 달린 금속 다리|Metallbeine mit Rollen|Metallben med hjul
桦木桌架|Birch frame|バーチ材のフレーム|자작나무 테이블 프레임|Birkenholzgestell|Stativ i björk
竹桌面|Bamboo tabletop|竹製天板|대나무 상판|Bambustischplatte|Bordsskiva i bambu
可调节金属腿|Adjustable metal legs|高さ調節可能な金属脚|높이조절 금속 다리|Verstellbare Metallbeine|Justerbara metallben
金属桌腿|Metal table legs|金属製テーブル脚|금속 테이블 다리|Metalltischbeine|Bordsben i metall
亚麻面料|Linen upholstery|麻の張り地|리넨 커버|Leinenbezug|Linneklädsel
毛毡|Felt|フェルト|펠트|Filz|Filt
金属|Metal|金属|금속|Metall|Metall
实木|Solid wood|無垢材|원목|Massivholz|Massivt trä
哑光轮面|Matt wheel tread|マット仕上げの車輪|무광 바퀴 표면|Matte Radlauffläche|Matt hjulyta
暖哑光白饰面|Warm-white matt finish|暖かみのあるマットホワイト仕上げ|따뜻한 무광 화이트 마감|Mattes Warmweiß|Matt varmvit yta
`);

const OTHER_MATERIALS: LocalizedText = ['Furniture materials', '家具用素材', '가구 소재', 'Möbelwerkstoffe', 'Möbelmaterial'];
export function localizeMaterial(source: string, locale: NonSourceLocale): string {
  const index = localeIndex[locale];
  const safe = (v: string) => !/\p{Script=Han}/u.test(v);
  return source.split(/[、，,·；]/).map((value) => {
    const token = value.trim();
    return MATERIALS.get(token)?.[index] ?? (safe(token) ? token : OTHER_MATERIALS[index]);
  }).join(locale === 'ja' ? '、' : ', ');
}

const SUMMARIES = table(`
bekvam|Join the side frames with the rails, then lower the wide tread into place.|左右のフレームを横桟でつなぎ、幅広の踏み板をはめ込みます。|양쪽 프레임을 가로대로 연결한 뒤 넓은 발판을 끼워 넣습니다.|Verbinde die Seitenrahmen mit den Querstreben und setze dann die breite Trittfläche ein.|Sätt ihop sidostommarna med tvärslåarna och lägg sedan det breda steget på plats.
lack|Twist the four legs onto the double-ended screws and line up the square edges.|両ねじボルトに4本の脚をねじ込み、脚の向きを天板に揃えます。|양쪽 나사산이 있는 볼트에 다리 네 개를 돌려 끼우고 모서리를 맞춥니다.|Drehe die vier Beine auf die Doppelgewindeschrauben und richte die Kanten aus.|Vrid fast de fyra benen på dubbelgängade skruvar och rikta in kanterna mot skivan.
billy|Slide the back panel down both grooves. Check that the frame is square before securing it.|背板を左右の溝に沿って差し込み、直角を確認してから固定します。|뒤판을 양쪽 홈에 끼우고, 프레임의 직각을 확인한 뒤 고정하세요.|Schiebe die Rückwand in beide Nuten. Prüfe vor dem Befestigen, ob der Korpus rechtwinklig ist.|Skjut ner bakstycket i båda spåren. Kontrollera att stommen är rätvinklig innan du fäster det.
eket|Slide the back panel into its grooves before snapping the final panel into place.|最後の板をはめる前に、背板を溝に差し込みます。|마지막 패널을 끼우기 전에 뒤판을 홈에 밀어 넣으세요.|Schiebe die Rückwand in die Nuten, bevor du die letzte Platte einrastest.|Skjut in bakstycket i spåren innan du klickar fast den sista skivan.
poang|The curved wooden side frames hold the seat and back. Add the cushion once the frame is tight.|曲げ木の側面フレームが座面と背を支えます。フレームを固定してからクッションを載せます。|곡선 목재 프레임이 좌판과 등받이를 받칩니다. 프레임을 고정한 뒤 쿠션을 올리세요.|Die gebogenen Seitenteile tragen Sitz und Rückenlehne. Lege das Polster auf, sobald das Gestell fest sitzt.|De böjda sidostommarna bär sits och rygg. Lägg på dynan när stommen sitter stadigt.
ivar|Open pine shelves above two felt doors, with a divided tray for small items.|パイン材のオープン棚とフェルト扉の収納。仕切り付きトレイに小物をまとめられます。|소나무 오픈 선반 아래에 펠트 도어 두 개가 있고, 칸막이 트레이에 소품을 정리할 수 있습니다.|Offene Kiefernböden über zwei Filztüren. Eine unterteilte Ablage hält Kleinteile griffbereit.|Öppna furuhyllor ovanför två filtdörrar, med en indelad bricka för småsaker.
trofast|Three deep white boxes hang from the top runners, leaving two open runner positions below.|白い深型ボックス3個を最上段のレールに掛けます。下の2段には空きレールがあります。|흰색 깊은 수납함 세 개를 맨 위 레일에 걸며, 아래쪽 두 줄은 비워 둡니다.|Drei tiefe weiße Boxen hängen in den oberen Schienen. Darunter bleiben zwei Schienenpaare frei.|Tre djupa vita lådor hänger i de översta skenorna. Under dem finns två lediga skenlägen.
fjallbo|An open steel frame supports three warm brown shelves and a mesh shelf at the bottom.|開放感のあるスチールフレームに、温かみのあるブラウンの棚板3枚とメッシュの下段を組み合わせました。|개방형 스틸 프레임에 따뜻한 갈색 선반 세 개와 하단 메시 선반을 배치했습니다.|Das offene Stahlgestell trägt drei warmbraune Böden und unten einen Gitterboden.|Den öppna stålstommen bär tre varmt bruna hyllplan och ett gallerplan längst ner.
lerberg|Four steel shelves get deeper towards the bottom. Lay them in depth order before assembly.|スチール製の棚板4枚は下段ほど奥行きがあります。組み立て前に奥行き順に並べます。|스틸 선반 네 개는 아래로 갈수록 깊습니다. 조립하기 전에 깊이 순으로 늘어놓으세요.|Die vier Stahlböden werden nach unten tiefer. Sortiere sie vor der Montage nach ihrer Tiefe.|De fyra stålhyllorna blir djupare längre ner. Lägg dem i djupordning före monteringen.
vittsjo-shelf|Level the slim steel frame and check all four supports before you fit each glass shelf.|細いスチールフレームを水平に整え、4か所の受けを確認してからガラス棚板を置きます。|가느다란 스틸 프레임의 수평을 맞추고 네 받침점을 확인한 뒤 유리 선반을 얹으세요.|Richte das schlanke Stahlgestell aus und überprüfe alle vier Auflagen vor dem Einsetzen jedes Glasbodens.|Rikta in den smala stålstommen och kontrollera alla fyra stödpunkter innan varje glashylla läggs på plats.
bar-stool|The higher seat fits a bar-height table or counter.|高めの座面で、カウンターやハイテーブルに合わせられます。|높은 좌판이 바 테이블이나 카운터에 어울립니다。|Die höhere Sitzfläche passt an Bartische oder Tresen.|Den högre sitsen passar vid barbord eller köksbänk.
bench|The long seat can be used from either side.|長い座面に両側から腰掛けられます。|긴 좌판은 양쪽에서 앉을 수 있습니다.|Auf der langen Bank kannst du von beiden Seiten Platz nehmen.|Den långa bänken kan användas från båda sidor.
shoe-bench|Sit down to put your shoes on, then tuck them below the bench.|ベンチに腰掛けて靴を履き、下にしまえます。|벤치에 앉아 신발을 신거나 아래에 보관할 수 있습니다.|Auf der Bank kannst du Schuhe anziehen und darunter verstauen.|Sitt på bänken när du tar på dig skorna och förvara dem undertill.
coat-bench|A place to hang coats, sit down and keep shoes below.|衣類を掛け、腰掛けて靴を履き、下に収納できます。|외투를 걸고 앉아서 신발을 신은 뒤 아래에 정리할 수 있습니다.|Hier kannst du Jacken aufhängen, dich hinsetzen und Schuhe darunter abstellen.|Här kan du hänga jackor, sätta dig och förvara skorna undertill.
footstool|Rest your feet while sitting in an armchair or on a sofa.|アームチェアやソファに座って足を休められます。|암체어나 소파에 앉아 발을 올려 쉴 수 있습니다.|Lege im Sessel oder auf dem Sofa bequem die Füße hoch.|Vila fötterna när du sitter i en fåtölj eller soffa.
stool|A compact spare seat that is easy to move around.|コンパクトで移動しやすく、来客用の腰掛けにも使えます。|작아서 옮기기 쉽고 보조 의자로 쓰기 좋습니다.|Ein kompakter Hocker, der sich leicht umstellen lässt.|En nätt extrapall som är lätt att flytta.
storage-stool|Lift the seat to reach the storage inside.|座面を持ち上げると、中に小物を収納できます。|좌판을 들어 올리면 안쪽에 물건을 보관할 수 있습니다.|Unter der anhebbaren Sitzfläche ist Platz zum Verstauen.|Lyft sitsen för att komma åt förvaringen inuti.
table-set|The table comes with seating. The 3D dimensions refer to the table.|テーブルとチェアまたはスツールのセットです。3Dの寸法はテーブルを示します。|테이블과 좌석이 한 세트입니다. 3D 치수는 테이블 기준입니다.|Der Tisch wird mit Sitzmöbeln kombiniert. Die 3D-Maße beziehen sich auf den Tisch.|Bordet ingår i ett set med sittplatser. 3D-måtten gäller bordet.
fold-shelf|Keep books on the shelves and fold down the work surface when you need it.|本は棚に並べ、必要なときだけ折りたたみ天板を開けます。|책은 선반에 두고 필요할 때만 접이식 상판을 펼치세요.|Bücher bleiben im Regal. Die Arbeitsfläche lässt sich bei Bedarf herunterklappen.|Böckerna står kvar på hyllorna medan du fäller ut arbetsytan när den behövs.
glass|Glass keeps the display in view and lets daylight through.|ガラス越しに並べたものが見え、光も通ります。|유리 너머로 진열한 물건이 보이고 빛이 들어옵니다。|Das Glas gibt den Blick auf die ausgestellten Stücke frei und lässt Licht durch.|Glaset släpper in ljus och gör det lätt att se vad som visas.
armchair|A seat with armrests for a living room or a reading corner.|リビングや読書コーナーに置けるアームレスト付きのチェアです。|거실이나 독서 공간에 두기 좋은 팔걸이 의자입니다.|Ein Sessel mit Armlehnen fürs Wohnzimmer oder die Leseecke.|En fåtölj med armstöd för vardagsrummet eller läshörnan.
office-chair|Pull the chair up to a desk or conference table.|デスクや会議用テーブルと組み合わせられます。|책상이나 회의 테이블에 맞춰 사용할 수 있습니다.|Der Stuhl passt an einen Schreib- oder Konferenztisch.|Stolen passar vid ett skrivbord eller konferensbord.
extend|Extend the dining surface when you need room for more people.|人数に合わせてダイニングテーブルの天板を広げられます。|자리가 더 필요할 때 식탁 상판을 펼칠 수 있습니다.|Bei mehr Gästen lässt sich die Tischplatte ausziehen.|Dra ut bordsskivan när fler behöver plats.
fold|Fold it away to free up space between uses.|使わないときは折りたたんで、スペースを有効に使えます。|사용하지 않을 때는 접어서 공간을 넓게 쓸 수 있습니다.|Bei Nichtgebrauch lässt sich das Möbel platzsparend zusammenklappen.|Fäll ihop möbeln mellan användningarna för att frigöra plats.
nest|Slide the smaller table under the larger one when you need the floor space.|スペースを空けたいときは、小さいテーブルを大きいテーブルの下に収められます。|공간이 필요하면 작은 테이블을 큰 테이블 아래로 밀어 넣으세요.|Wenn du Platz brauchst, schiebst du den kleinen Tisch unter den großen.|Skjut in det mindre bordet under det större när du behöver frigöra golvyta.
wall|Wall mounting keeps the floor clear below the unit.|壁に取り付けるので、本体の下に空間を確保できます。|벽에 설치해 가구 아래 공간을 비워 둘 수 있습니다.|Die Wandmontage hält den Boden darunter frei.|Väggmonteringen håller golvet under möbeln fritt.
tv|There is room for a TV on top and media equipment below.|上にテレビを置き、下にAV機器を収納できます。|위에는 TV를 놓고 아래에는 미디어 기기를 수납할 수 있습니다.|Oben steht der Fernseher, darunter finden Mediengeräte Platz.|Tv:n får plats ovanpå, med utrymme för medieutrustning nedanför.
stand|Adjust the tabletop height to switch between sitting and standing.|天板の高さを調整して、座った姿勢と立った姿勢を切り替えられます。|상판 높이를 조절해 앉거나 서서 작업할 수 있습니다.|Stelle die Höhe der Tischplatte zum Sitzen oder Stehen ein.|Justera bordshöjden för att växla mellan sittande och stående.
step-stool|Keep this compact step stool close to a high shelf or worktop.|コンパクトな踏み台を、高い棚や作業台のそばに置けます。|높은 선반이나 작업대 옆에 두기 좋은 작은 발판입니다.|Der kompakte Tritthocker passt neben ein hohes Regal oder eine Arbeitsfläche.|Den nätta trappallen får plats intill en hög hylla eller arbetsbänk.
four-leg-table|A separate tabletop and base leave room around the table.|独立した天板と脚部で、テーブルのまわりをすっきり使えます。|상판과 프레임이 분리된 구조로 테이블 주변에 여유가 있습니다.|Tischplatte und Gestell lassen ringsum Platz.|Bordsskivan och underredet lämnar plats runt bordet.
round-tray-table|The round top is easy to reach from a sofa or chair.|丸い天板は、ソファやチェアに座ったまま手が届きやすい形です。|원형 상판은 소파나 의자에 앉아서도 손이 닿기 쉽습니다.|Die runde Ablage ist vom Sofa oder Sessel aus gut erreichbar.|Den runda skivan är lätt att nå från soffan eller fåtöljen.
cube-grid-shelf|Separate compartments make everyday items easy to sort.|区切られた収納スペースで、普段使いのものを分けてしまえます。|나뉜 칸에 일상용품을 구분해 수납할 수 있습니다.|Getrennte Fächer erleichtern das Sortieren von Alltagsgegenständen.|Separata fack gör det lätt att sortera vardagssaker.
tall-bookcase|Use the vertical space for books, boxes or things you want on display.|縦の空間を活かして、本や収納ボックス、飾りたいものを置けます。|높이를 활용해 책과 수납함을 정리하거나 소품을 진열할 수 있습니다.|Nutze den Platz in der Höhe für Bücher, Boxen und Lieblingsstücke.|Använd höjden för böcker, lådor och saker du vill visa upp.
drawer-chest|Keep smaller items sorted in drawers that glide out on runners.|小物を引き出しごとに整理でき、レールに沿ってスムーズに出し入れできます。|작은 물건을 서랍별로 정리하고 레일을 따라 부드럽게 꺼낼 수 있습니다.|Kleinteile lassen sich in den leicht herausziehbaren Schubladen sortieren.|Sortera småsaker i lådor som löper lätt på skenor.
cabinet-door|Doors keep stored items out of sight and the front looking tidy.|扉の内側にものをしまって、正面をすっきり見せられます。|도어 안쪽에 물건을 넣어 앞면을 깔끔하게 유지할 수 있습니다.|Die Türen sorgen für eine aufgeräumte Front und verdecken den Inhalt.|Dörrarna döljer innehållet och håller fronten prydlig.
utility-cart|Open tiers keep things in view, and castors let you roll the trolley where you need it.|オープンな収納段で中身が見渡せ、キャスターで使いたい場所へ移動できます。|개방형 선반은 내용물이 잘 보이고, 바퀴로 필요한 곳까지 옮길 수 있습니다.|Offene Ablagen lassen den Inhalt im Blick, und auf Rollen kommt der Wagen dorthin, wo du ihn brauchst.|Öppna hyllplan ger överblick och hjulen gör det lätt att rulla vagnen dit den behövs.
office-desk|A clear work surface keeps room for papers and a screen.|すっきりした天板に、書類やモニターを置けます。|깔끔한 상판에 서류와 모니터를 놓을 공간이 있습니다.|Auf der freien Arbeitsfläche ist Platz für Unterlagen und Bildschirm.|På den fria arbetsytan finns plats för papper och skärm.
seating-chair|The separate seat and frame give the chair a clear profile.|座面とフレームの輪郭がすっきり見えるチェアです。|좌판과 프레임의 형태가 뚜렷한 의자입니다.|Sitz und Gestell zeichnen die klare Kontur des Stuhls.|Sitsen och stommen ger stolen en tydlig silhuett.
`);

function productSummary(item: IkeaCatalogItem, index: number): string {
  const special = SUMMARIES.get(item.id);
  if (special) return special[index];
  const name = item.cnName;
  const variant = /伸缩/.test(name) ? 'extend' : /升降|坐\/站/.test(name) ? 'stand'
    : /壁装|壁柜|吊柜/.test(name) ? 'wall' : /折叠/.test(name) ? 'fold'
      : /嵌套/.test(name) ? 'nest' : /电视柜/.test(name) ? 'tv' : undefined;
  const useCase = /书柜，带可折叠桌/.test(name) ? 'fold-shelf'
    : /长凳.*鞋/.test(name) ? 'shoe-bench' : /衣架.*凳/.test(name) ? 'coat-bench'
      : /长凳/.test(name) ? 'bench' : /高脚凳/.test(name) ? 'bar-stool'
        : /脚凳$/.test(name) && !/踏脚|和脚凳/.test(name) ? 'footstool'
          : /储物凳/.test(name) ? 'storage-stool'
            : /桌子和|一桌二椅/.test(name) ? 'table-set'
              : /玻璃门|展示柜/.test(name) && !/壁柜|吊柜/.test(name) ? 'glass'
                : item.category === 'chair' && /扶手椅|单人沙发/.test(name) ? 'armchair'
                  : /办公椅|会议椅/.test(name) ? 'office-chair'
                    : item.category === 'stool' && item.blueprint?.archetype === 'seating-chair' ? 'stool' : undefined;
  if (useCase || variant) return SUMMARIES.get((useCase ?? variant)!)![index];
  const { blueprint } = item;
  if (blueprint?.archetype === 'cube-grid-shelf' && blueprint.cols && blueprint.rows) {
    const a = blueprint.cols, b = blueprint.rows;
    return [
      `A ${a} × ${b} grid keeps books, boxes and everyday items easy to sort.`,
      `${a}列×${b}段の収納で、本やボックス、小物を分けてしまえます。`,
      `${a}열×${b}단의 칸에 책과 수납함, 일상용품을 구분해 보관할 수 있습니다.`,
      `Das Raster aus ${a} × ${b} Fächern bietet Platz für Bücher, Boxen und Kleinteile.`,
      `${a} × ${b} fack gör det lätt att sortera böcker, lådor och småsaker.`,
    ][index];
  }
  if (blueprint?.archetype === 'drawer-chest' && blueprint.drawers && !/壁柜/.test(name)) {
    const n = blueprint.drawers;
    return [
      `Sort clothes or small items in ${n} drawers that glide out on runners.`,
      `${n}個の引き出しに衣類や小物を分けて収納できます。`,
      `옷이나 작은 물건을 서랍 ${n}개에 나누어 수납할 수 있습니다.`,
      `${n} Schubladen bieten Platz für Kleidung und Kleinteile.`,
      `Sortera kläder och småsaker i ${n} lättgående lådor.`,
    ][index];
  }
  const fallback = { stool: 'step-stool', table: 'four-leg-table', storage: 'cabinet-door',
    shelf: 'tall-bookcase', chair: 'seating-chair', sofa: 'seating-chair', desk: 'office-desk' };
  return SUMMARIES.get(blueprint?.archetype ?? fallback[item.category])![index];
}

export function localizeCatalogItem(item: IkeaCatalogItem, locale: Locale): LocalizedCatalogItem {
  const localizedCategory = localizeCategory(item.category, locale);
  const localizedDifficulty = localizeDifficulty(item.difficulty, locale);
  if (locale === 'zh-CN') {
    return { ...item, localizedName: item.cnName, localizedMaterial: item.material, localizedSummary: item.summary,
      localizedCategory, localizedDifficulty };
  }

  const index = localeIndex[locale];
  return {
    ...item,
    localizedName: productName(item, index),
    localizedMaterial: localizeMaterial(item.material, locale),
    localizedSummary: productSummary(item, index),
    localizedCategory, localizedDifficulty,
  };
}
