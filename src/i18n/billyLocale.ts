import { billyModel } from '../models/billy';
import type { ModelLocalePatch, NonSourceLocale, StepLocaleOverride } from './types';

const languages = ['en', 'ja', 'ko', 'de', 'sv'] as const;
type Row = readonly [string, string, string, string, string];
const names: Record<string, Row> = {
  A: ['Top panel', '天板', '상판', 'Oberboden', 'Toppskiva'],
  B: ['Fixed shelf', '固定棚', '고정 선반', 'Fester Boden', 'Fast hyllplan'],
  C: ['Bottom panel', '底板', '밑판', 'Unterboden', 'Bottenskiva'],
  D: ['Recessed plinth', '台輪', '걸레받이', 'Zurückgesetzte Sockelleiste', 'Indragen sockel'],
  E: ['Side panel', '側板', '옆판', 'Seitenwand', 'Sidostycke'],
  F: ['Folding back panel', '折りたたみ式背板', '접이식 뒤판', 'Faltbare Rückwand', 'Vikbart bakstycke'],
  G: ['Adjustable shelf', '可動棚', '이동식 선반', 'Einlegeboden', 'Flyttbart hyllplan'],
  dowel: ['Wooden dowel', '木ダボ', '목다보', 'Holzdübel', 'Träplugg'],
  'cam-bolt': ['Cam bolt', 'カムボルト', '캠볼트', 'Exzenterbolzen', 'Excenterbult'],
  'cam-lock': ['Cam lock', 'カムロック', '캠락', 'Exzenterverbinder', 'Excenterlås'],
  nail: ['Back panel nail', '背板用くぎ', '뒤판 고정 못', 'Rückwandnagel', 'Bakstyckesspik'],
  'wall-bracket': ['Anti-tip bracket', '転倒防止金具', '전도 방지 브래킷', 'Kippsicherung', 'Tippskydd'],
  washer: ['Washer', 'ワッシャー', '와셔', 'Unterlegscheibe', 'Bricka'],
  screw: ['Bracket screw', '金具固定ねじ', '브래킷 고정 나사', 'Beschlagschraube', 'Beslagsskruv'],
  'shelf-pin': ['Shelf pin', '棚ダボ', '선반 핀', 'Bodenträger', 'Hyllbärare'],
  phillips: ['Phillips screwdriver', 'プラスドライバー', '십자 드라이버', 'Kreuzschlitzschraubendreher', 'Stjärnskruvmejsel'],
  hammer: ['Hammer or rubber mallet', '金づちまたはゴムハンマー', '망치 또는 고무망치', 'Hammer oder Gummihammer', 'Hammare eller gummiklubba'],
  cardboard: ['Cardboard or a soft mat', '段ボールまたは敷物', '골판지 또는 보호 매트', 'Pappe oder weiche Unterlage', 'Kartong eller mjukt underlag'],
};
const workarounds: Record<string, Row> = {
  phillips: ['Use a PH2 hand screwdriver. A power driver can strip the cam locks.', '家庭用の PH2 ドライバーで作業できます。カムロックは電動工具を使わず、手で締めてください。', '가정용 PH2 십자 드라이버면 충분합니다. 캠락이 망가지지 않도록 손으로 조이세요.', 'Ein PH2-Handschraubendreher genügt. Die Exzenter von Hand anziehen, damit sie nicht überdrehen.', 'En vanlig PH2-mejsel räcker. Dra åt excenterlåsen för hand så att de inte skadas.'],
  hammer: ['For dowels, cushion the end with a thick magazine and tap gently with a sturdy handle. Use a small hammer for the nails.', '木ダボは厚い雑誌を当て、丈夫な柄で軽くたたくこともできます。背板のくぎには小さな金づちを用意してください。', '목다보는 두꺼운 잡지를 덧대고 단단한 손잡이로 가볍게 두드려도 됩니다. 뒤판에 못을 박을 때는 작은 망치를 쓰세요.', 'Für Dübel reicht zur Not ein stabiler Griff mit einem dicken Heft als Zwischenlage. Die Nägel mit einem kleinen Hammer einschlagen.', 'Till pluggarna kan du lägga en tjock tidning emellan och knacka med ett stadigt handtag. Använd en liten hammare till spiken.'],
  cardboard: ['Open the shipping box and lay it flat to protect the floor and the finish.', '梱包箱を開いて床に敷くと、床と板の表面を保護できます。', '포장 상자를 펼쳐 깔면 바닥과 가구 표면을 함께 보호할 수 있습니다.', 'Den Versandkarton aufklappen und flach auslegen. Er schützt Boden und Möbeloberfläche.', 'Vik ut förpackningen och lägg den på golvet. Då skyddas både golvet och skivorna.'],
};
// Each line follows the joint in both directions: fit, check, release, pack.
type Guide = [string, string, string, string, string, string];
const guide: Record<NonSourceLocale, Guide[]> = {
  en: [
    ['Tap in the dowels', 'Lay A, B, C and D flat. Fit two dowels at each end of each panel.', 'Leave about 15 mm of each dowel showing.', 'Collect the dowels', 'Pull loose dowels straight out and bag them together.', 'Wrap any dowels that stay in the boards.'],
    ['Fit the cam bolts', 'Lay both E panels inner face up. Fit a pair of bolts at the top, middle and bottom of each.', 'Stop as soon as the shoulder touches the panel.', 'Back out the cam bolts', 'Lay the side panels flat and turn each bolt anticlockwise.', 'Lift out the loose bolts before stacking the panels.'],
    ['Build on the left side', 'Lay the left E panel outer face down. Lower D, C and B onto the matching bolts and dowels.', 'Line up the back rebate on the bottom panel with the side.', 'Lift off the crosspieces', 'Steady the left side and lift off the fixed shelf, base and plinth along the joints.', 'Lay each piece flat before lifting the next.'],
    ['Lock the first four joints', 'Fit two cams in the left end of the base and two in the fixed shelf. Turn clockwise to the stop.', 'Start with each arrow pointing towards its bolt.', 'Release the four cams', 'Support the base and fixed shelf. Turn each left-hand cam back until the bolt is free.', 'Leave loose cams in the bores only if they cannot fall out.'],
    ['Fit the top panel', 'Match the back rebate on A to the side panel. Seat the joint and tighten both cams.', 'Support the free end until both bolts are locked.', 'Lift off the top', 'Release the two left cams, then lift A straight off the bolts.', 'Rest the rebated edge on cardboard.'],
    ['Close the right side', 'Lower the right E panel over eight dowels, lining up its six bolts. Lock the six cams.', 'Close all four seams before tightening front and rear in turn.', 'Remove the right side', 'Lay the cabinet on its left side. Release the six cams and lift the long panel with a helper.', 'Keep the panel level until it clears the dowels.'],
    ['Square the frame and nail the back', 'Turn the frame face down with a helper. Unfold F into the rebate. Fit five nails at the top, five per side and three across the fixed shelf.', 'Measure both diagonals before driving the nails.', 'Remove the back panel', 'Lay the cabinet face down. Rest a nail puller on a scrap of wood and lift out all 18 nails.', 'Count the nails before folding the back along its crease.'],
    ['Stand the bookcase up and fit the brackets', 'Lift together. Fit one bracket beneath each rear corner of the top. Add the washers and tighten the two cabinet screws.', 'Secure the wall side with fixings suited to the wall before adding shelves.', 'Release the wall fixings', 'Have someone steady the empty bookcase while you undo the wall fixings, brackets and washers.', 'Lower the frame together, holding the sides.'],
    ['Set the shelf heights', 'Choose four heights. Insert two pins on each side at each height.', 'Count holes from the same end so all four pins line up.', 'Remove the shelf pins', 'With the shelves out, pull each pin horizontally out of the side panel.', 'Bag the pins in sets of four.'],
    ['Lay in the four shelves', 'Slide each G shelf inside and lower it onto its four pins.', 'Press each corner lightly to check for rocking.', 'Take out the shelves', 'Empty the bookcase. Lift the front edge of each shelf slightly and draw it forwards.', 'Slip paper between the shelves before stacking them.'],
  ],
  ja: [
    ['板の木口に木ダボを入れる', 'A・B・C・D を寝かせ、各板の両端に木ダボを2本ずつ打ち込みます。', '木ダボは約15 mm 出しておきます。', '木ダボを回収する', '緩んだ木ダボを穴に沿ってまっすぐ抜き、袋にまとめます。', '固い木ダボは残し、突き出た部分を包んでください。'],
    ['側板にカムボルトを取り付ける', '2枚の E を内側が上になるように置きます。それぞれ上段・中段・下段に2本ずつねじ込みます。', 'ボルトの肩が板に触れたら止めます。', 'カムボルトを抜く', '側板を寝かせ、ボルトを反時計回りに緩めます。', '外したボルトを片付けてから板を重ねてください。'],
    ['左側板の上で組み始める', '左の E を外側が下になるように置き、D・C・B の木口をボルトと木ダボに合わせて差し込みます。', '底板の背板溝と側板の後ろ端をそろえます。', '固定棚・底板・台輪を外す', '左側板を押さえながら、一枚ずつ木ダボに沿って持ち上げます。', '外した板を寝かせてから次の板に移ります。'],
    ['左側の4か所をロックする', '底板と固定棚の左端にカムロックを2個ずつ入れ、時計回りに止まるまで回します。', '矢印をカムボルトに向けて差し込みます。', '左側のロックを解除する', '板を支え、4個のカムロックを反時計回りに戻してボルトを解放します。', '抜けやすい金具は先に袋へ入れてください。'],
    ['天板を取り付ける', 'A の背板溝を左側板に合わせ、継ぎ目を閉じて2個のカムロックを締めます。', '固定が済むまで天板の先端を支えます。', '天板を外す', '左側の前後のカムロックを緩め、A をボルトに沿って持ち上げます。', '溝の縁を傷めないよう段ボールに置きます。'],
    ['右側板をかぶせる', '2人で右の E を支え、木ダボ8本とカムボルト6本の位置を合わせて下ろし、6か所をロックします。', 'すべての継ぎ目が閉じてから前後を交互に締めます。', '右側板を取り外す', '左側を下に寝かせ、右端の6個のロックを緩めて2人で側板を持ち上げます。', '木ダボが抜けるまで側板を水平に保ちます。'],
    ['直角を確認して背板を留める', '2人で前面を下にして置き、F を広げて溝に収めます。上端に5本、左右に各5本、固定棚の位置に3本のくぎを打ちます。', 'くぎを打つ前に2本の対角線が同じ長さか確認します。', 'くぎを抜いて背板をたたむ', '前面を下にし、薄い当て木の上でくぎ抜きを使い、18本すべてを抜きます。', '本数を確かめてから元の折り目でたたみます。'],
    ['本棚を起こして転倒防止金具を付ける', '2人で起こし、天板裏の後ろ左右に金具を当てます。ワッシャーを組み、家具側のねじ2本を締めます。', '棚を入れる前に、壁材に合った固定具で壁に固定してください。', '壁の固定具を外す', '空にした本棚を1人が支え、もう1人が壁の固定具と金具、ワッシャーを外します。', '両側板を支えて2人でゆっくり寝かせます。'],
    ['棚ダボの高さをそろえる', '4段の高さを決め、各段の左右手前と奥に棚ダボを1本ずつ差し込みます。', '同じ端から穴を数え、四隅の高さを確認します。', '棚ダボを抜く', '可動棚をすべて取り出し、ダボをつまんで水平に抜きます。', '4本ずつまとめると再組み立てが簡単です。'],
    ['4枚の可動棚を載せる', 'G を一枚ずつ奥へ入れ、四隅を棚ダボに静かに載せます。', '四隅を軽く押し、がたつきがないか確かめます。', '可動棚を取り出す', '本を降ろし、棚板の手前を少し持ち上げて引き出します。', '重ねるときは板の間に紙を挟みます。'],
  ],
  ko: [
    ['판재 끝에 목다보 끼우기', 'A, B, C, D를 눕히고 각 판의 양 끝에 목다보를 두 개씩 두드려 넣으세요.', '목다보가 약 15 mm 드러나면 멈추세요.', '목다보 빼기', '헐거운 목다보를 구멍 방향으로 곧게 뽑아 한 봉투에 담으세요.', '단단히 박힌 목다보는 그대로 두고 끝을 감싸세요.'],
    ['옆판에 캠볼트 끼우기', 'E 두 장을 안쪽 면이 위로 오게 놓고 위, 가운데, 아래에 각각 볼트 두 개씩 돌려 넣으세요.', '볼트의 턱이 판에 닿는 순간 멈추세요.', '캠볼트 풀기', '옆판을 눕힌 뒤 캠볼트를 시계 반대 방향으로 돌려 빼세요.', '판을 포개기 전에 볼트를 모두 치우세요.'],
    ['왼쪽 옆판에 가로판 연결하기', '왼쪽 E의 바깥면을 바닥에 대고 D, C, B를 차례로 내려 볼트와 목다보에 맞추세요.', '밑판의 뒤판 홈이 옆판 뒤쪽과 이어져야 합니다.', '가로판 분리하기', '왼쪽 옆판을 받친 채 고정 선반, 밑판, 걸레받이를 목다보 방향으로 들어 올리세요.', '떼어 낸 판을 바닥에 놓은 뒤 다음 판을 빼세요.'],
    ['왼쪽 연결부 네 곳 잠그기', '밑판과 고정 선반 왼쪽 끝에 캠락을 두 개씩 넣고 걸릴 때까지 시계 방향으로 돌리세요.', '화살표가 캠볼트를 향하게 넣으세요.', '왼쪽 캠락 풀기', '판을 받치고 캠락 네 개를 시계 반대 방향으로 돌려 볼트 머리를 풀어 주세요.', '구멍에서 빠지는 캠락은 바로 봉투에 담으세요.'],
    ['상판 연결하기', 'A의 뒤쪽 홈을 왼쪽 옆판에 맞춰 끼운 뒤 캠락 두 개를 조이세요.', '볼트가 모두 잠길 때까지 상판 끝을 받치세요.', '상판 분리하기', '왼쪽 앞뒤 캠락을 풀고 양손으로 A를 볼트 방향을 따라 들어 올리세요.', '뒤쪽 홈의 가장자리가 상하지 않게 골판지 위에 두세요.'],
    ['오른쪽 옆판 덮기', '두 사람이 오른쪽 E를 받쳐 목다보 8개와 캠볼트 6개를 맞춘 뒤 수평으로 내려 캠락 6개를 잠그세요.', '모든 이음새가 닫혔는지 확인한 뒤 앞뒤를 번갈아 조이세요.', '오른쪽 옆판 들어내기', '책장을 왼쪽으로 눕히고 오른쪽 캠락 6개를 푼 뒤 두 사람이 옆판을 들어 올리세요.', '목다보에서 완전히 빠질 때까지 판을 수평으로 유지하세요.'],
    ['직각을 맞추고 뒤판 못 박기', '두 사람이 앞면을 바닥에 대고 F를 펼쳐 홈에 놓으세요. 윗변에 5개, 양옆에 5개씩, 고정 선반 뒤에 3개를 박으세요.', '두 대각선의 길이가 같은지 먼저 재 보세요.', '못을 뽑고 뒤판 접기', '책장을 엎어 놓고 얇은 나무 조각을 받친 뒤 못뽑이로 못 18개를 뽑으세요.', '못이 모두 빠졌는지 세어 본 뒤 원래 접힌 선을 따라 접으세요.'],
    ['책장을 세우고 전도 방지 브래킷 달기', '두 사람이 책장을 세운 뒤 상판 아래 양쪽 뒤 모서리에 브래킷을 대세요. 와셔를 맞추고 가구 쪽 나사 두 개를 조이세요.', '선반을 넣기 전에 벽 재질에 맞는 고정물로 벽에 고정하세요.', '벽 고정물 해체하기', '한 사람이 빈 책장을 잡고 다른 사람이 벽 고정물과 브래킷, 와셔를 분리하세요.', '양쪽 옆판을 잡고 두 사람이 함께 천천히 눕히세요.'],
    ['선반 높이 정하기', '네 단의 높이를 정하고 각 단의 왼쪽과 오른쪽 앞뒤에 선반 핀을 끼우세요.', '같은 쪽 끝에서 구멍을 세어 네 모서리 높이를 맞추세요.', '선반 핀 빼기', '이동식 선반을 모두 꺼낸 뒤 핀 끝을 잡고 수평으로 뽑으세요.', '다시 끼우기 쉽도록 네 개씩 모아 두세요.'],
    ['이동식 선반 네 장 놓기', 'G를 한 장씩 밀어 넣고 네 모서리를 핀 위에 천천히 내리세요.', '모서리를 살짝 눌러 흔들리지 않는지 확인하세요.', '선반 꺼내기', '책장을 비우고 선반 앞쪽을 살짝 들어 앞으로 빼세요.', '선반을 포갤 때는 사이에 종이를 끼우세요.'],
  ],
  de: [
    ['Holzdübel einschlagen', 'A, B, C und D flach hinlegen. In jede Stirnseite zwei Dübel einsetzen.', 'Jeden Dübel etwa 15 mm herausstehen lassen.', 'Holzdübel entnehmen', 'Lockere Dübel gerade herausziehen und zusammen verpacken.', 'Festsitzende Dübel im Brett lassen und die Enden polstern.'],
    ['Bolzen in die Seitenwände drehen', 'Beide Seitenwände E mit der Innenseite nach oben hinlegen. Oben, mittig und unten jeweils zwei Bolzen eindrehen.', 'Aufhören, sobald der Bund anliegt.', 'Exzenterbolzen herausdrehen', 'Die Seitenwände flach ablegen und jeden Bolzen gegen den Uhrzeigersinn lösen.', 'Lose Bolzen vor dem Stapeln beiseitelegen.'],
    ['Auf der linken Seite aufbauen', 'Die linke Seitenwand E mit der Außenseite nach unten legen. D, C und B nacheinander auf Bolzen und Dübel setzen.', 'Der Rückwandfalz des Unterbodens muss hinten an die Seitenwand anschließen.', 'Querböden und Sockel abheben', 'Die linke Seitenwand festhalten. Festen Boden, Unterboden und Sockelleiste gerade von den Dübeln heben.', 'Jedes Teil flach ablegen, bevor das nächste gelöst wird.'],
    ['Vier linke Verbinder schließen', 'Je zwei Exzenter in das linke Ende von Unterboden und festem Boden einsetzen. Im Uhrzeigersinn bis zum Anschlag drehen.', 'Beim Einsetzen zeigt der Pfeil zum Bolzen.', 'Vier linke Verbinder öffnen', 'Die Böden abstützen und die vier Exzenter zurückdrehen, bis die Bolzen frei sind.', 'Lose Verbinder vor dem Transport herausnehmen.'],
    ['Oberboden aufsetzen', 'Den Rückwandfalz von A an der linken Seitenwand ausrichten. Die Fuge schließen und beide Exzenter anziehen.', 'Das freie Ende abstützen, bis beide Verbinder greifen.', 'Oberboden abheben', 'Beide linken Exzenter öffnen und A gerade von den Bolzen ziehen.', 'Die gefälzte Kante auf Pappe ablegen.'],
    ['Rechte Seitenwand auflegen', 'E zu zweit über acht Dübeln und sechs Bolzen ausrichten. Die Platte gleichmäßig absenken und alle sechs Exzenter schließen.', 'Erst alle vier Fugen prüfen, dann vorne und hinten abwechselnd anziehen.', 'Rechte Seitenwand abnehmen', 'Das Regal auf die linke Seite legen, sechs Exzenter öffnen und die Seitenwand zu zweit abheben.', 'Die Platte waagerecht halten, bis die Dübel frei sind.'],
    ['Korpus ausrichten und Rückwand annageln', 'Den Korpus zu zweit auf die Vorderseite legen. F entfalten und in den Falz legen. Oben fünf Nägel, seitlich je fünf und am festen Boden drei einschlagen.', 'Vor dem Nageln beide Diagonalen messen. Sie müssen gleich lang sein.', 'Rückwand lösen', 'Das Regal auf die Vorderseite legen. Ein Holzstück unter den Nagelheber legen und alle 18 Nägel ziehen.', 'Die Nägel zählen, dann die Rückwand an der Falzlinie zusammenklappen.'],
    ['Regal aufrichten und Kippsicherung montieren', 'Das Regal zu zweit aufstellen. Unter den hinteren Ecken des Oberbodens je einen Winkel anlegen. Unterlegscheiben auflegen und beide Möbelschrauben anziehen.', 'Vor dem Einlegen der Böden mit passenden Befestigungsmitteln an der Wand sichern.', 'Wandbefestigung lösen', 'Eine Person hält das leere Regal. Die andere löst Wandbefestigung, Winkel und Unterlegscheiben.', 'Zum Ablegen zu zweit an den Seitenwänden anfassen.'],
    ['Bodenträger einsetzen', 'Vier Höhen wählen. Pro Höhe vorne und hinten je einen Träger in beide Seitenwände stecken.', 'Die Lochreihen von derselben Kante aus abzählen.', 'Bodenträger herausziehen', 'Nach dem Herausnehmen der Einlegeböden die Träger waagerecht aus den Löchern ziehen.', 'Je vier Träger zusammen verpacken.'],
    ['Vier Einlegeböden einlegen', 'Die Böden G einzeln einschieben und auf ihre vier Träger absenken.', 'Leicht auf jede Ecke drücken und auf Wackeln prüfen.', 'Einlegeböden herausnehmen', 'Das Regal leeren. Jeden Boden vorne etwas anheben und nach vorne herausziehen.', 'Beim Stapeln Papier zwischen die Böden legen.'],
  ],
  sv: [
    ['Slå i träpluggarna', 'Lägg A, B, C och D plant. Sätt två pluggar i varje kortände på varje skiva.', 'Låt ungefär 15 mm av varje plugg sticka ut.', 'Ta hand om pluggarna', 'Dra lösa pluggar rakt ut och samla dem i en påse.', 'Låt hårt sittande pluggar vara kvar och skydda ändarna.'],
    ['Skruva i excenterbultarna', 'Lägg båda sidostyckena E med insidan upp. Skruva i två bultar upptill, två i mitten och två nedtill på varje sida.', 'Sluta skruva när bultens krage ligger an mot skivan.', 'Skruva ur bultarna', 'Lägg sidostyckena plant och skruva ur bultarna moturs.', 'Plocka undan bultarna innan du staplar skivorna.'],
    ['Bygg på vänster sidostycke', 'Lägg vänster E med utsidan nedåt. Sänk D, C och B över bultarna och pluggarna.', 'Spåret för bakstycket ska linjera med sidans bakkant.', 'Lyft av sockeln och skivorna', 'Håll vänster sida stadigt. Lyft av det fasta hyllplanet, bottenskivan och sockeln längs pluggarna.', 'Lägg ned varje del innan du lyfter nästa.'],
    ['Lås de fyra vänstra fästena', 'Sätt två excenterlås i vänster ände av bottenskivan och två i det fasta hyllplanet. Vrid medurs till stopp.', 'Rikta pilen mot bulten när du sätter i låset.', 'Öppna de vänstra låsen', 'Stötta skivorna och vrid tillbaka de fyra låsen tills bultarna går fria.', 'Ta ur lås som annars kan falla ut vid flytten.'],
    ['Sätt dit toppskivan', 'Passa spåret på A mot vänster sidostycke. Tryck ihop fogen och dra åt båda excenterlåsen.', 'Stötta den fria änden tills båda bultarna sitter fast.', 'Lyft av toppskivan', 'Öppna båda låsen till vänster och lyft A rakt av bultarna.', 'Lägg kanten med spåret på kartong.'],
    ['Lägg på höger sidostycke', 'Hjälps åt att passa in höger E mot åtta pluggar och sex bultar. Sänk sidan jämnt och vrid åt de sex låsen.', 'Se till att alla fyra fogarna är täta innan ni drar åt växelvis fram och bak.', 'Ta av höger sida', 'Lägg hyllan på vänster sida. Öppna de sex låsen och lyft av sidostycket tillsammans.', 'Håll skivan vågrät tills pluggarna går fria.'],
    ['Räta upp stommen och spika fast bakstycket', 'Vänd stommen med framsidan nedåt tillsammans. Vik ut F i falsen. Slå i fem spikar upptill, fem per sida och tre längs det fasta hyllplanet.', 'Kontrollmät båda diagonalerna innan du spikar.', 'Lossa bakstycket', 'Lägg hyllan med framsidan nedåt. Lägg en träbit under spikutdragaren och dra ur alla 18 spikar.', 'Räkna spikarna och vik sedan ihop bakstycket längs vecket.'],
    ['Res bokhyllan och montera tippskydden', 'Res hyllan tillsammans. Lägg ett beslag under vardera bakre hörnet på toppskivan. Lägg dit brickorna och dra åt de två möbelskruvarna.', 'Fäst hyllan i väggen med fästen som passar väggen innan hyllplanen läggs i.', 'Lossa väggfästena', 'Låt en person hålla den tomma hyllan medan den andra lossar väggfästen, beslag och brickor.', 'Håll i sidostyckena och lägg ned stommen tillsammans.'],
    ['Välj höjd för hyllbärarna', 'Välj fyra höjder. Sätt en bärare fram och en bak på båda sidor för varje hyllplan.', 'Räkna hålen från samma kant så att alla fyra hamnar i nivå.', 'Dra ut hyllbärarna', 'Lyft först ur alla lösa hyllplan. Dra sedan bärarna vågrätt ur sidostyckena.', 'Lägg fyra bärare i varje påse.'],
    ['Lägg i de fyra hyllplanen', 'För in ett G i taget och sänk ned det på de fyra bärarna.', 'Tryck lätt på varje hörn och känn efter att planet ligger stadigt.', 'Lyft ur hyllplanen', 'Töm bokhyllan. Lyft framkanten en aning och dra varje plan framåt.', 'Lägg papper mellan hyllplanen när du staplar dem.'],
  ],
};
const cautions: Record<number, Row> = {
  0: ['Cover the floor with the flattened box.', '床に梱包用の段ボールを敷いてください。', '포장 상자를 펼쳐 바닥에 까세요.', 'Den Boden mit dem aufgeklappten Karton abdecken.', 'Skydda golvet med den utvikta kartongen.'],
  3: ['Point the arrow at the bolt. Turn clockwise to the stop.', '矢印をボルトに向け、時計回りに止まるまで回してください。', '화살표를 볼트 쪽에 맞춘 후 시계 방향으로 잠그세요.', 'Pfeil zum Bolzen richten und im Uhrzeigersinn bis zum Anschlag drehen.', 'Rikta pilen mot bulten och vrid medurs till stopp.'],
  5: ['Use two people to turn and lift the bookcase.', '本棚を裏返すときと起こすときは2人で作業してください。', '책장을 뒤집거나 세울 때는 두 사람이 함께 작업하세요.', 'Das Regal zu zweit wenden und aufrichten.', 'Var två när ni vänder och reser bokhyllan.'],
  6: ['Check that both diagonals match before nailing.', '対角線の長さをそろえてからくぎを打ってください。', '두 대각선의 길이를 맞춘 뒤 못을 박으세요.', 'Erst bei gleichen Diagonalen nageln.', 'Spika först när diagonalerna är lika långa.'],
  7: ['Anchor the bookcase with fixings suited to your wall.', '壁材に合った固定具で本棚の転倒を防いでください。', '벽 재질에 맞는 고정물로 책장을 고정하세요.', 'Das Regal mit für die Wand geeigneten Befestigungen sichern.', 'Förankra bokhyllan med fästen som passar väggen.'],
};
const taskTitles: Row[] = [
  ['Tap in 16 dowels', '木ダボを16本打ち込む', '목다보 16개 끼우기', '16 Holzdübel einschlagen', 'Slå i 16 träpluggar'],
  ['Thread the 12 cam bolts', 'カムボルトを12本取り付ける', '캠볼트 12개 조이기', '12 Exzenterbolzen eindrehen', 'Skruva i 12 excenterbultar'],
  ['Lay down the left side', '左側板を寝かせる', '왼쪽 옆판 눕히기', 'Linke Seitenwand ablegen', 'Lägg ned vänster sidostycke'],
  ['Seat the plinth', '台輪を差し込む', '걸레받이 끼우기', 'Sockelleiste aufstecken', 'Sätt dit sockeln'],
  ['Seat the base', '底板を差し込む', '밑판 끼우기', 'Unterboden aufstecken', 'Sätt dit bottenskivan'],
  ['Seat the fixed shelf', '固定棚を差し込む', '고정 선반 끼우기', 'Festen Boden aufstecken', 'Sätt dit det fasta hyllplanet'],
  ['Lock the base and fixed shelf', '底板と固定棚をロックする', '밑판과 고정 선반 잠그기', 'Unterboden und festen Boden verriegeln', 'Lås botten och det fasta hyllplanet'],
  ['Seat the top', '天板を差し込む', '상판 끼우기', 'Oberboden aufstecken', 'Sätt dit toppskivan'],
  ['Lock the top on the left', '天板の左端をロックする', '상판 왼쪽 잠그기', 'Oberboden links verriegeln', 'Lås toppskivan till vänster'],
  ['Lower the right side', '右側板をかぶせる', '오른쪽 옆판 덮기', 'Rechte Seitenwand auflegen', 'Sänk ned höger sidostycke'],
  ['Lock the six right-hand joints', '右端の6か所をロックする', '오른쪽 연결부 6곳 잠그기', 'Sechs rechte Verbinder schließen', 'Lås de sex högra fästena'],
  ['Lay in the back panel', '背板を敷き込む', '뒤판 펼쳐 놓기', 'Rückwand einlegen', 'Lägg i bakstycket'],
  ['Nail the back in place', '背板をくぎで留める', '뒤판에 못 박기', 'Rückwand festnageln', 'Spika fast bakstycket'],
  ['Position both brackets', '転倒防止金具を合わせる', '브래킷 두 개 맞추기', 'Beide Winkel anlegen', 'Placera båda beslagen'],
  ['Place the four washers', 'ワッシャーを4枚当てる', '와셔 4개 놓기', 'Vier Unterlegscheiben auflegen', 'Lägg dit fyra brickor'],
  ['Tighten the bracket screws', '金具のねじを締める', '브래킷 나사 조이기', 'Beschlagschrauben anziehen', 'Dra åt beslagsskruvarna'],
  ['Insert the shelf pins', '棚ダボを差し込む', '선반 핀 끼우기', 'Bodenträger einstecken', 'Sätt i hyllbärarna'],
];
const taskNotes: Record<string, Row> = {
  'lay-left': ['Place the outer face on the mat and point the fitted bolts upwards.', '外側を敷物に付け、取り付けたボルトを上に向けます。', '바깥면을 매트에 대고 끼워 둔 볼트가 위를 향하게 하세요.', 'Die Außenseite auf die Unterlage legen. Die montierten Bolzen zeigen nach oben.', 'Lägg utsidan mot underlaget med de monterade bultarna uppåt.'],
  'seat-billy-kick': ['Match the two dowels in the end of the plinth to the lower pair of holes in the side.', '台輪の木口のダボ2本を側板下部の穴に合わせます。', '걸레받이 끝 목다보 두 개를 옆판 아래 구멍에 맞추세요.', 'Die beiden Dübel am Sockelende in die unteren Bohrungen der Seitenwand führen.', 'Passa sockelns två ändpluggar i de nedre hålen på sidan.'],
  'seat-billy-bottom': ['Set the base over the dowels and bolts with the back groove in line with the gable.', '底板の背板溝を側板にそろえ、ダボとボルトに差し込みます。', '밑판 뒤쪽 홈을 옆판과 맞추고 목다보와 볼트 위에 끼우세요.', 'Unterboden auf Dübel und Bolzen setzen. Der Rückwandfalz schließt an die Seitenwand an.', 'Sätt botten över pluggar och bultar med ryggspåret i linje med gaveln.'],
  'seat-billy-fixed': ['Use the middle pair of bolts. Keep the shelf square as you lower its end into place.', '中央のボルト2本に固定棚の木口を合わせ、まっすぐ下ろします。', '가운데 볼트 두 개에 고정 선반 끝을 맞춰 곧게 내리세요.', 'Den festen Boden gerade auf das mittlere Bolzenpaar absenken.', 'Sänk det fasta hyllplanet rakt över bultparet i mitten.'],
  'seat-top': ['Line up the rear rebates before lowering the top onto the end bolts.', '背板溝の位置をそろえてから天板を端のボルトに下ろします。', '뒤쪽 홈을 맞춘 다음 상판을 끝 볼트 위로 내리세요.', 'Hintere Falze ausrichten und den Oberboden auf die äußeren Bolzen absenken.', 'Rikta in de bakre falsarna innan toppen sänks på ändbultarna.'],
  'lock-top': ['Turn the front and rear cams to lock both bolts at the left end of the top.', '前後のカムロックを回し、天板左端のボルト2本を固定します。', '앞뒤 캠락을 돌려 상판 왼쪽 볼트 두 개를 고정하세요.', 'Vorderen und hinteren Exzenter schließen, damit beide linken Bolzen greifen.', 'Vrid åt det främre och bakre låset så att båda vänsterbultarna låser.'],
  'close-right': ['Use both hands to align the long side over all the protruding dowels.', '長い側板を両手で支え、突き出た木ダボすべてに合わせます。', '긴 옆판을 양손으로 받치고 튀어나온 목다보에 모두 맞추세요.', 'Die lange Seitenwand mit beiden Händen über allen vorstehenden Dübeln ausrichten.', 'Håll den långa sidan med båda händerna och passa in samtliga pluggar.'],
  'lay-back': ['Unfold the centre crease and seat all four edges inside the rear rebate.', '中央の折り目を広げ、四辺を後ろの段欠きに収めます。', '가운데 접힌 부분을 펴고 네 모서리를 뒤쪽 턱 안에 넣으세요.', 'Die Rückwand am Mittelfalz entfalten und alle vier Kanten in den hinteren Falz legen.', 'Vik ut mittvecket och lägg alla fyra kanterna i den bakre falsen.'],
  'fit-brackets': ['Hold one bracket against the underside of the top at each rear corner.', '左右の後ろ隅で、金具を1個ずつ天板の裏に当てます。', '양쪽 뒤 모서리에서 브래킷을 하나씩 상판 아래에 대세요.', 'Je einen Winkel hinten links und rechts an die Unterseite des Oberbodens halten.', 'Håll ett beslag under toppen i vardera bakre hörnet.'],
  'fit-washers': ['Place one washer at each of the two holes in each bracket.', '各金具の2つの穴にワッシャーを1枚ずつ当てます。', '브래킷마다 두 구멍에 와셔를 하나씩 대세요.', 'An jedem Winkel beide Bohrungen mit je einer Unterlegscheibe versehen.', 'Lägg en bricka vid vardera hålet på varje beslag.'],
  'fasten-brackets': ['Use the Phillips screwdriver on the two screws that secure the brackets to the cabinet.', 'プラスドライバーで家具側の固定ねじ2本を締めます。', '십자 드라이버로 브래킷을 몸체에 고정하는 나사 두 개를 조이세요.', 'Die beiden möbelseitigen Beschlagschrauben mit dem Kreuzschlitzschraubendreher festziehen.', 'Dra åt de två skruvarna på möbelsidan med stjärnskruvmejseln.'],
};

const titleIds = ['tap-board-ends', 'thread-gables', 'lay-left', 'seat-billy-kick', 'seat-billy-bottom', 'seat-billy-fixed', 'lock-left', 'seat-top', 'lock-top', 'close-right', 'lock-right', 'lay-back', 'nail-back', 'fit-brackets', 'fit-washers', 'fasten-brackets', 'insert-pins'];
const titles = new Map(titleIds.map((id, i) => ['billy-' + id, taskTitles[i]]));
const materials: Row[] = [
  ['Warm white foil finish', '温かみのある白の化粧板', '따뜻한 흰색 마감 판재', 'Warmweiß beschichtete Platte', 'Varmvit folierad skiva'],
  ['Warm beige fibreboard', 'ベージュの繊維板', '베이지색 섬유판', 'Beige Faserplatte', 'Beige träfiberskiva'],
  ['Solid wood', '無垢材', '원목', 'Massivholz', 'Massivt trä'],
  ['Galvanised steel', '亜鉛めっき鋼', '아연 도금 강철', 'Verzinkter Stahl', 'Förzinkat stål'],
];
function makeBilly(locale: NonSourceLocale): ModelLocalePatch {
  const i = languages.indexOf(locale);
  const t = (row: Row) => row[i];
  const prep = billyModel.prepGuide!;
  const kind = new Map(prep.checklist.flatMap(c => c.partIds.map(id => [id, c.id] as const)));
  const specs = (s: string) => locale === 'de' || locale === 'sv' ? s.replace(/(\d)\.(\d)/g, '$1,$2') : s;
  const parts = Object.fromEntries(billyModel.parts.map(p => {
    const key = kind.get(p.id)!;
    const row = guide[locale][p.stepIndex];
    const name = key === 'E' ? t(p.id.endsWith('left') ? ['Left side panel', '左側板', '왼쪽 옆판', 'Linke Seitenwand', 'Vänster sidostycke'] : ['Right side panel', '右側板', '오른쪽 옆판', 'Rechte Seitenwand', 'Höger sidostycke']) : t(names[key]);
    return [p.id, { name, material: t(materials[key === 'F' ? 1 : p.partCode ? 0 : key === 'dowel' ? 2 : 3]), tip: row[2], disassembleTip: row[5] }];
  }));
  const steps: Record<number, StepLocaleOverride> = {};
  for (const s of billyModel.steps) {
    const [title, description, tip, disassembleTitle, disassembleDescription, disassembleTip] = guide[locale][s.index];
    const needItems = s.needItems!.map(n => {
      const key = n.highlightPartIds?.length ? kind.get(n.highlightPartIds[0])! : prep.tools.find(v => v.name === n.name)!.id;
      return { name: t(names[key]), spec: specs(n.spec ?? ''), qty: n.qty };
    });
    const badge = s.hardwareBadge;
    steps[s.index] = {
      title, description, tip, disassembleTitle, disassembleDescription, disassembleTip, needItems,
      cautionText: cautions[s.index] ? t(cautions[s.index]) : tip, loupeCaption: tip,
      hardwareBadgeLabel: badge ? t(names[badge.iconKind]) + ' × ' + badge.count : needItems.map(n => n.name + ' × ' + n.qty).join(' · '),
      hardwareSummary: needItems.map(n => n.name + ' × ' + n.qty).join(' · ')
    };
  }
  return {
    meta: {
      cnName: t(['Bookcase', '本棚', '책장', 'Bücherregal', 'Bokhylla']),
      categoryLabel: t(['Shelving', '棚・収納', '책장과 선반', 'Regale', 'Hyllor']),
      subtitle: t(['Warm white · six compartments · nailed back', '温かみのある白・6段・背板くぎ留め仕様', '따뜻한 흰색 · 6칸 · 못으로 고정하는 뒤판', 'Warmweiß · sechs Fächer · genagelte Rückwand', 'Varmvit · sex fack · spikat bakstycke']),
      materialSummary: t(['White foil finish, fibreboard back and steel fittings', '白い化粧板、繊維板の背板、鋼製金具', '흰색 마감 판재, 섬유판 뒤판, 강철 철물', 'Weiße Dekorplatten, Faserplattenrückwand und Stahlbeschläge', 'Vita folierade skivor, bakstycke av träfiber och stålbeslag']),
      tagline: t(['Four shelves move in 32 mm steps. The fixed middle shelf braces the tall frame.', '4枚の可動棚は32 mm間隔で調節でき、中央の固定棚が背の高い本体を支えます。', '가운데 고정 선반이 긴 몸체를 잡아 주고, 이동식 선반 네 장은 32 mm 간격으로 조절할 수 있습니다.', 'Vier Einlegeböden lassen sich im 32-mm-Raster versetzen. Der feste Mittelboden stabilisiert den hohen Korpus.', 'Fyra hyllplan kan flyttas i steg om 32 mm. Det fasta hyllplanet i mitten håller stommen stadig.'])
    },
    prepGuide: {
      floorSpace: t(['3 × 2 m of clear floor', '床に3 × 2 mの作業スペース', '가로 3 × 세로 2 m 작업 공간', '3 × 2 m freie Bodenfläche', '3 × 2 m fri golvyta']),
      people: t(['1–2 people; lift upright together', '1〜2人（起こすときは2人）', '1~2명, 세울 때는 2명 권장', '1–2 Personen; zu zweit aufrichten', '1–2 personer; res bokhyllan tillsammans']),
      notInBoxNote: t(['Wall screws and plugs are sold separately. Choose fixings for your wall: brick, plasterboard or concrete.', '壁用のねじとプラグは別売りです。れんが、石こうボード、コンクリートなど、壁材に合ったものを選んでください。', '벽 고정용 나사와 앵커는 별매입니다. 벽돌, 석고보드, 콘크리트 등 벽 재질에 맞춰 준비하세요.', 'Wandschrauben und Dübel sind separat erhältlich. Passend zu Mauerwerk, Gipskarton oder Beton auswählen.', 'Väggskruv och plugg säljs separat. Välj fästen för tegel, gips eller betong efter väggen hemma.']),
      tools: Object.fromEntries(prep.tools.map(v => [v.id, { name: t(names[v.id]), workaround: t(workarounds[v.id]) }])),
      checklist: Object.fromEntries(prep.checklist.map(v => [v.id, { name: t(names[v.id]), spec: specs(v.spec) }])),
    },
    steps, parts, resolvePart: (id) => parts[id],
    buildTasks: Object.fromEntries(billyModel.buildTasks.map(task => {
      const g = guide[locale][task.guideStepIndex!], n = Number(task.id.match(/insert-shelf-(\d+)$/)?.[1] ?? 0) + 1;
      const label = t(titles.get(task.id) ?? [`Fit shelf ${n}`, `${n}枚目の可動棚を載せる`, `${n}번째 선반 놓기`, `Einlegeboden ${n} auflegen`, `Lägg i hyllplan ${n}`]);
      const key = kind.get(task.primaryPartId)!;
      return [task.id, { label, sublabel: taskNotes[task.id.slice(6)]?.[i] ?? g[2], hardwareHint: t(names[key]) + ' × ' + task.partIds.length }];
    })),
  };
}
export const BILLY_LOCALES: Record<NonSourceLocale, ModelLocalePatch> = {
  en: makeBilly('en'), ja: makeBilly('ja'), ko: makeBilly('ko'), de: makeBilly('de'), sv: makeBilly('sv'),
};
