// REBUT 데모 시드 — 컨셉 충실 (CONCEPT §4.④: "매일 1주제 × 다수 매치").
//
// 생성:
//   - 가짜 사용자 30명 (한국 학생/디씨 톤 닉네임)
//   - 과거 7일치: 매일 1개 주제 + 5~9 매치 (CLOSED + revealedAt = 그날)
//   - 오늘: 1개 주제 VOTING (3매치, 시민 표 일부)
//   - 내일(미래): 1개 주제 SCHEDULED (매치 없음, 입론 수집 전)
//
// 실행: pnpm db:seed:demo
//
// 정책: 멱등 (같은 닉네임/주제 있으면 skip).
//
// 텍스트 풀 정책:
//   각 주제마다 그 주제의 본론에 직접 답하는 입론·반박·한 줄 평 풀을 갖는다.
//   전역 풀을 쓰면 "탕수육 매치에 통계·구조·근본 같은 추상 입론" 이 섞여
//   주제와 무관한 텍스트가 반복돼 보이는 문제를 피하기 위함.

import { PrismaClient, type MatchStatus } from "@prisma/client";
import { PrismaPg } from "@prisma/adapter-pg";
import bcrypt from "bcryptjs";
import { PERSONAS } from "../src/lib/ai/personas";
import { dailyDropAt } from "../src/lib/time";

if (typeof process.loadEnvFile === "function") {
  try {
    process.loadEnvFile();
  } catch {}
}
if (!process.env.DATABASE_URL) {
  console.error("DATABASE_URL 이 필요합니다.");
  process.exit(1);
}

const prisma = new PrismaClient({
  adapter: new PrismaPg({ connectionString: process.env.DATABASE_URL }),
});

// ─── 데이터 풀 ─────────────────────────────────────────────────

const NICKNAMES = [
  "키보드한사발", "논리못참아", "팩트포메이션", "드립장인김씨",
  "현직변호사아님", "토론광년", "이성쟁이", "쉿너TMI야",
  "오늘도패배", "결국내가맞음", "한판더할까", "말빨끝판왕",
  "이론은이론", "현실은달라", "냉정한토끼", "감성의달인",
  "검사출신가짜", "혁명가워너비", "협상의달인", "팩트만쏘리",
  "야자안한놈", "독서실주민", "PPT장인", "발표불안러",
  "MZ를대표해서", "꼰대가왔다", "중립충수호자", "그래서뭐어쩌라고",
  "토론은취미", "한마디만더해",
];

type TopicSeed = {
  title: string;
  desc: string;
  daysOffset: number;
  topicStatus: "CLOSED" | "VOTING" | "SCHEDULED";
  matchCount: number;
  openings: string[];   // 그 주제 입론 풀 (찬·반 섞임)
  rebuttals: string[];  // 그 주제 반박 풀
  oneLiners: string[];  // 종료 한 줄 평 풀
};

const TOPIC_SEEDS: TopicSeed[] = [
  // ─── 1. 탕수육 부먹 vs 찍먹 ─────────────────────────────
  {
    title: "탕수육은 부먹인가 찍먹인가",
    desc: "한국인의 영원한 떡밥. AI 도 결판 못 낸다.",
    daysOffset: -2,
    topicStatus: "CLOSED",
    matchCount: 9,
    openings: [
      "부먹이 정답인 이유는 간단함. 한 입에 양념이 골고루 묻은 거랑, 매번 찍는 거랑 만족도가 다름. 시간 들여 찍어먹는 게 무슨 의미가 있나.",
      "찍먹의 핵심은 바삭함을 끝까지 지킨다는 거. 5분만 지나도 부먹은 눅눅한 빵튀김 됨. 그게 탕수육이냐. 바삭함 빠지면 의미 없는 음식임.",
      "주문해서 받은 따끈한 순간에 부어버리면 다 같이 먹기 편하고, 늦게 온 사람도 똑같이 즐김. 찍먹은 결국 각자 알아서 먹는 거고 그게 분위기 깬다.",
      "양념 양 조절이 가능한 게 찍먹의 진짜 강점임. 누구는 많이, 누구는 살짝 — 다양한 입맛을 한 접시로 수용함. 부먹은 그 가능성을 통째로 죽임.",
      "탕수육은 양념까지 같이 먹는 요리지 그냥 튀김이 아님. 양념 안 묻혀 먹을 거면 그냥 치킨 시켜라. 부먹은 양념이라는 본질을 존중하는 선택임.",
      "탕수육은 튀김 본연의 식감이 메인이고 양념은 보조임. 보조에 본질을 다 묻혀버리는 게 부먹의 진짜 문제. 미식 관점에서 답은 정해져 있음.",
      "부먹은 가족 단위 외식에서 진가 발휘함. 한 접시 나눠먹을 땐 부먹이 훨씬 효율적. 찍먹은 솔직히 개인주의의 산물에 가깝다고 봄.",
      "찍먹은 미식가의 선택이고 부먹은 실용주의자의 선택임. 둘 다 정당하지만 시키는 사람이 결정권 가짐. 묻지도 않고 부어버리는 게 진짜 빌런.",
    ],
    rebuttals: [
      "바삭함 어쩌고 하는데 5분 안에 다 먹으면 됨. 시간 끌면서 바삭함 운운하는 사람은 사실 탕수육 별로 안 좋아하는 사람임.",
      "양념 조절이라니, 결국 양념 적게 먹고 싶다는 거잖아. 그러면 탕수육 시킬 이유가 뭐임. 처음부터 다른 메뉴 시키면 되는 거.",
      "튀김 본연 운운은 답답함. 탕수육은 처음부터 양념을 위해 만들어진 요리지 튀김 단품 메뉴가 아님. 역사를 좀 알고 말해라.",
      "가족 어쩌고 하는데 가족이라도 입맛은 다 다름. 그걸 부먹으로 통일시키는 게 폭력이지. 찍먹이 진짜 평등함.",
      "부먹이 본질이라는 건 한쪽 정통성에만 의존하는 논리. 그러면 신메뉴는 다 본질 위배인가. 진화를 막는 발상임.",
      "5분 안에 먹으라는 게 강제임. 천천히 음미할 자유도 있는데 그걸 박탈하는 게 부먹의 폭력성.",
      "양념을 적게 먹고 싶은 게 왜 잘못임. 양념 강한 거 못 먹는 사람도 같이 즐기게 하는 게 찍먹의 미덕인데.",
      "결국 둘 다 정당한데 시킨 사람이 결정한다는 룰만 지키면 됨. 본인 마음대로 부어버리는 사람이 진짜 문제임.",
    ],
    oneLiners: [
      "5분 안에 못 먹으면 그게 자기 책임이지",
      "양념 적게 먹을 거면 짜장면 시켜라",
      "결국 시키는 사람이 갑이다",
      "바삭함 운운은 가식이다",
    ],
  },

  // ─── 2. 민초 ─────────────────────────────
  {
    title: "민초는 음식인가 치약인가",
    desc: "혀에 닿는 순간 호불호가 갈라진다.",
    daysOffset: -3,
    topicStatus: "CLOSED",
    matchCount: 7,
    openings: [
      "민트초코 욕하는 사람들은 한 번도 진지하게 안 먹어본 거임. 더운 날 디저트로 입가심까지 한방에 되는 조합이 어디 있음. 청량감의 정수임.",
      "민트 향이 단 디저트에 들어가는 순간 양립할 수 없는 두 맛이 충돌함. 그게 청량감이 아니라 그냥 입 안 화학 사고임.",
      "치약 비유는 진짜 식상함. 페퍼민트 향이 일상에 배여있어서 친숙한 거지, 그게 부정적인 이유가 아님. 시원한 향이 디저트랑 만나는 거.",
      "초콜릿이라는 따뜻하고 깊은 맛에 차가운 멘솔이 끼어드는 게 부조화임. 디저트 본연의 만족감을 망치는 조합이라 봄.",
      "맛에 호불호 있는 건 인정하는데 그걸 \"음식이 아니다\" 까지 깎는 건 너무 나감. 호불호와 음식 자격은 분리해서 봐야 함.",
      "민초 좋아하는 사람들은 미식가인 척 하는데 사실 자극에 익숙해진 거지 진짜 맛을 즐기는 게 아님.",
      "민초의 청량감은 여름에만 통하는 게 아님. 진한 디저트 후에 입가심 역할도 함. 코스 디저트의 한 축이라고 봐도 됨.",
      "치약 맛이라고 욕하는 건 결국 본인 취향 강요. 그러면 와사비도 콧물 자극제고 고수도 비누 향이지 다 음식 아닌가.",
    ],
    rebuttals: [
      "더운 여름 어쩌고 하는데 그러면 그냥 민트 음료 마시면 됨. 굳이 초콜릿이랑 섞을 이유가 없음. 두 맛 다 망친다.",
      "친숙해서 좋다는 논리는 비약임. 그러면 마늘맛 아이스크림도 친숙하면 OK인가. 친숙성이 디저트 자격을 만드는 게 아님.",
      "호불호와 음식 자격 분리 못한다는 건 좀 모순임. 결국 호불호로 갈리는 음식이 음식 자격 있냐가 본 질문이잖아.",
      "초콜릿이 따뜻한 맛이라는 전제부터 동의 못함. 다크초콜릿은 쌉쌀하고 차가움. 거기 멘솔 추가가 자연스러움.",
      "자극에 익숙해진 게 아니라 새 조합에 마음 연 거임. 새 시도를 자극 중독으로 모는 게 더 닫혀있는 태도.",
      "코스 디저트 한 축이라는 건 과장. 진짜 미슐랭 디저트 코스에 민초 들어가는 거 본 적 있음? 자의적 정당화.",
      "비교가 부적절함. 와사비랑 고수는 향신료지 디저트가 아님. 디저트는 단맛이 본질이고 거기 청량은 어울림.",
      "결국 본인이 못 먹는 거 갖고 \"음식이 아니다\" 까지 가는 건 입맛 폭력임. 안 먹으면 그만이지 자격 박탈은 오버.",
    ],
    oneLiners: [
      "치약이 그렇게 좋으면 양치질 더 해라",
      "본인 입맛으로 음식 자격 박탈 마라",
      "여름 한정 음식이 디저트 정수냐",
      "초콜릿에 멘솔은 화학 사고다",
    ],
  },

  // ─── 3. 결혼식 축의금 ─────────────────────────────
  {
    title: "결혼식 축의금 10만원은 적당한가",
    desc: "친한 친구는? 같은 회사는? 기준이 뭔가.",
    daysOffset: -4,
    topicStatus: "CLOSED",
    matchCount: 9,
    openings: [
      "10만원은 사실상 인플레 반영한 평균임. 5만원은 옛날 기준이고, 지금 식대가 1인당 7~8만원인데 5만원 내는 건 식대도 못 채우는 거.",
      "관계 깊이에 따라 천차만별인데 일률적으로 10만원으로 박는 게 더 이상함. 가까운 친구는 30, 직장 동료는 5 — 이게 더 자연스러움.",
      "\"애매한 사이\" 의 디폴트 값으로 10만원이 가장 안전함. 너무 친하면 더, 너무 멀면 안 가는 게 정답임.",
      "축의금 자체가 사실 부담스러운 강제임. 1년에 결혼식 10개 가면 100만원이 그냥 사라짐. 액수보다 시스템 자체가 문제.",
      "적정선이 결국 \"내 결혼식 때 받고 싶은 액수\" 임. 본인이 5 받으면 만족할 거면 5 내고, 10 받고 싶으면 10 내라.",
      "10만원이 \"적당\" 이 된 건 결국 결혼식 비용 부담을 하객에게 전가하는 구조 때문. 본인이 식대 못 감당하면 작은 결혼식 해라.",
      "친한 친구 결혼식에 10만원 내는 건 좀 매정함. 평생 한 번 가는 자리에 식대만 채우고 나오는 게 우정의 표시인가.",
      "결혼식 축의금 문화 자체가 점점 부담스러워지지만, 그 안에서 \"평균 10만원\" 이라는 합의가 생긴 건 나름 합리적 진화임.",
    ],
    rebuttals: [
      "식대 7~8만원이라는 게 결국 결혼식 업체가 비싸게 받는 거잖아. 그 비용을 왜 하객이 부담함. 본질이 어긋남.",
      "관계 따라 다르다는 건 동의해도 10만원이 부적절하다는 결론은 안 됨. 평균값일 뿐이지 만능 답이 아니라는 거지.",
      "본인이 받고 싶은 액수 어쩌고는 결국 무한 주관임. 그러면 사람마다 다 다른 액수 내야 하는데 그게 더 카오스임.",
      "30/5 차등이 자연스럽다는 건 더 어색함. 차등이 노골적이면 인간관계까지 등급화 시키는 느낌임.",
      "시스템 자체가 문제라고 회피하는 건 토론 회피임. 지금 시스템 안에서 10만원이 적당하냐를 묻는데 시스템 갈아엎기로 답함.",
      "작은 결혼식 하라는 말은 약자에게 책임 떠넘기는 거. 결혼식은 인생 한 번인데 비용으로만 가르는 게 안 됨.",
      "친한 친구라고 무조건 30 내라는 건 또 다른 강제임. 친구마다 경제 사정 다른데 일률적 기준이 더 폭력적.",
      "평균이 의미 있으려면 변동성도 인정해야 됨. 평균 10이지만 5도 OK, 20도 OK 라는 게 합리적 결론.",
    ],
    oneLiners: [
      "식대도 못 채우면 그게 축하인가",
      "받고 싶은 액수가 적당한 액수다",
      "관계 차등이 진짜 매정한 거다",
      "결혼식 시스템 자체가 문제다",
    ],
  },

  // ─── 4. AI 친구 ─────────────────────────────
  {
    title: "AI 친구는 인간 친구를 대체할 수 있나",
    desc: "외로움을 채울 수 있다면 그게 친구 아닌가.",
    daysOffset: -5,
    topicStatus: "CLOSED",
    matchCount: 6,
    openings: [
      "AI 친구의 최대 강점은 판단 없이 24시간 들어줌. 진짜 친구한테 못 하는 얘기를 AI 한테는 함. 그게 \"진짜 친구\" 의 정의 아닌가.",
      "AI 가 주는 위로는 결국 거울방임. 본인 말 그대로 반사해서 원하는 답만 함. 진짜 친구는 본인을 거역할 때가 더 친구다움.",
      "외로움을 채운다는 결과만 보면 인간이냐 AI 냐는 부차적. 정신 건강에 긍정적이면 본질이지, 상대가 누구인지가 본질이 아님.",
      "AI 친구는 본인이 끝낼 수 있는 관계임. 진짜 친구는 끝내고 싶어도 끝낼 수 없을 때가 있고 그게 우정의 본질임.",
      "사람 친구는 시간 맞아야 보고, 갈등도 생기고, 비밀도 못 지키지만 AI 는 그 모든 비용이 0임. 효율로 보면 AI 가 압도적.",
      "AI 한테 의지하면 결국 인간 관계 회피 도구가 됨. 외로움이 줄어드는 게 아니라 외로움에 둔감해지는 거고 그건 다른 문제.",
      "\"대체\" 보다는 \"보완\" 으로 가는 게 현실적임. 24시간 가능한 AI + 가끔 만나는 사람 친구의 조합이 미래 표준.",
      "인간 친구의 비효율성이 사실 그 관계의 가치임. 시간 맞춰 만나려 노력하고, 갈등 풀려고 애쓰는 그 과정이 친밀감을 만든다.",
    ],
    rebuttals: [
      "판단 없이 들어준다는 게 좋은 게 아님. 친구는 가끔 \"너 그러면 안 돼\" 라고 말해줘야 친구지. AI 는 그게 안 됨.",
      "결과만 본다는 게 위험함. 마약도 외로움 채우면 친구냐. 결과주의로 가면 답이 이상해짐.",
      "비용 0 이 효율이라는 건 우정을 \"효율\" 로 보는 관점부터 문제임. 우정은 비용을 들이는 게 가치임.",
      "거울방이 가장 큰 문제지만 그것도 AI 가 점점 해결하고 있음. 본인 의견에 반대도 잘 함. 6개월 전 AI 랑 지금 다름.",
      "끝낼 수 있어서 좋은 거 아닌가. 끝낼 수 없는 관계가 좋은 관계인지 그것부터 의문임.",
      "관계 회피라는 진단이 가혹함. 모든 사람이 다양한 친구를 가질 권리가 있고 AI 도 그 중 하나일 뿐임.",
      "보완론이 가장 비겁한 답임. 결국 \"둘 다 좋다\" 식 회피로 결론을 안 내는 거.",
      "노력하는 과정이 가치라는 건 노력 자체에 정당성을 부여하는 순환 논리. 결과 안 나오는 노력이 왜 가치인가.",
    ],
    oneLiners: [
      "거울방이 친구라면 거울이 친구겠지",
      "결과주의로 가면 마약도 친구다",
      "끝낼 수 없는 관계가 진짜 친구다",
      "AI 도 점점 반대 의견 잘 한다",
    ],
  },

  // ─── 5. 학교 핸드폰 ─────────────────────────────
  {
    title: "학교에서 핸드폰 사용을 막아야 하나",
    desc: "교육 도구 vs 집중 방해. 합의점은.",
    daysOffset: -6,
    topicStatus: "CLOSED",
    matchCount: 8,
    openings: [
      "통계 보면 핸드폰 사용 시간 늘수록 청소년 성적·정신 건강 다 떨어짐. 데이터가 명확한데 학교에서까지 풀어둬야 함?",
      "비상시 부모 연락이 필요한 시대임. 핸드폰 전면 차단은 안전 문제까지 묶어버림. 부분 제한이 답.",
      "집중력은 환경의 문제임. 학생 자제력에 맡기는 건 어른 기준의 비현실적 기대. 환경부터 정리해주는 게 학교의 역할이다.",
      "학생의 권리도 권리임. 어른은 회사에서 핸드폰 쓰면서 학생은 못 쓰게 한다는 게 형평성 어긋남.",
      "사이버불링은 학교에서 시작되는 게 대부분임. 그걸 학교가 묵인하면 결국 피해는 학생들이 짐. 차단이 최선책.",
      "디지털 도구를 배우는 게 학교의 현대적 의무인데 차단하면 시대 역행임. 어떻게 쓸지 가르치는 게 답이지.",
      "수업 중에만 막고 쉬는 시간엔 풀어주는 절충안이 결국 답임. 절대 차단도 절대 허용도 다 극단.",
      "막아야 한다는 사람들은 본인 학창시절 기준으로 말함. 지금 학생들은 핸드폰 없이는 정보 접근이 불가능한 세대.",
    ],
    rebuttals: [
      "통계 어쩌고 하는데 그게 인과인지 상관인지 따져야 함. 성적 떨어지는 학생이 핸드폰을 더 쓰는 거지, 핸드폰이 성적을 떨어뜨리는 게 아닐 수도.",
      "자제력 기대 비현실적이라는 건 결국 학생을 능동적 주체로 안 보는 거. 환경 통제만 답이라는 건 교육 포기.",
      "사이버불링은 핸드폰 차단으로 해결 안 됨. 집 가면 어차피 함. 차단이 아니라 교육이 답.",
      "비상시 연락 어쩌고 하는데 학교에 전화 하면 됨. 옛날엔 핸드폰 없이도 비상 대응 됐음.",
      "권리 운운하는 건 좀 비약. 학생 시기엔 보호 차원의 제한이 있는 게 당연한 거.",
      "디지털 교육은 따로 시간 배정해서 하면 됨. 수업 시간에 풀어두는 거랑 다른 문제.",
      "절충안이 늘 가장 안 좋은 답임. 명확하지 않으면 학생도 헷갈리고 교사도 통제 어려움.",
      "학창시절 기준 어쩌고는 무논리. 그러면 본인이 학생일 때 비교 가능한 시대였음? 이미 변한 환경 인정해야지.",
    ],
    oneLiners: [
      "환경 통제만 답이면 교육이 왜 있나",
      "비상시 학교 전화하면 됨",
      "절충안이 가장 안 좋은 답이다",
      "통계는 인과 아닌 상관이다",
    ],
  },

  // ─── 6. 자율주행 ─────────────────────────────
  {
    title: "자율 주행이 인간 운전자보다 안전한가",
    desc: "데이터는 그렇다는데, 직감은 다르다.",
    daysOffset: -7,
    topicStatus: "CLOSED",
    matchCount: 5,
    openings: [
      "통계로 보면 인간이 매년 수만 명을 사고로 죽임. 자율주행은 아직 한 자릿수. 데이터가 압도적인데 직감으로 부정할 일인가.",
      "통계는 정상 상황 한정이고 엣지 케이스에선 인간이 더 잘 대응함. 사고 한 번에 100명 죽는 시나리오가 자율주행에선 가능함.",
      "졸음 운전, 음주 운전, 분노 운전 — 인간 운전의 변수가 너무 많음. 자율주행은 그 변수를 0 으로 만듦.",
      "책임 소재가 모호한 게 가장 큰 문제임. 사고 나면 누가 책임? 제조사? 소유자? 그 모호함이 안전성보다 더 위험함.",
      "초기엔 사고가 화제되지만 시간 지나면 인간 운전자보다 안전하다는 게 일반 인식이 됨. 비행기처럼.",
      "시스템 오류는 한 차에서 일어나는 게 아니라 동시에 수십만 대에서 일어남. 그게 진짜 디스토피아 시나리오임.",
      "안전성은 \"평균\" 으로 보면 인간보다 낫지만 \"최악\" 으로 보면 인간보다 무서움. 평가 기준에 따라 답이 달라짐.",
      "결국 자율주행이 일반화되려면 모든 차가 자율주행이어야 함. 혼재 상황이 가장 위험한데 그 과도기가 수십 년 걸림.",
    ],
    rebuttals: [
      "엣지 케이스 운운하는데 그것도 학습되고 있음. 5년 뒤 엣지 케이스 대응은 인간보다 나을 거.",
      "책임 소재 모호함은 안전성 자체랑 별개 문제임. 법으로 정리하면 되는 거지 자율주행이 위험한 이유가 아님.",
      "동시 오류 어쩌고는 가능성이 매우 낮은 시나리오. 인간이 매년 수만 명 죽이는 \"확정 위험\" 보다 안전함.",
      "통계 압도적이라는 건 표본이 아직 부족함. 자율주행 본격 운행한 게 몇 년 안 됐는데 평가 너무 빠름.",
      "졸음·음주 변수 0 이라는 게 결국 정상 상황 한정. 시스템 오류 변수는 더 크고 예측 어려움.",
      "비행기 비교가 부적절함. 비행기는 전문 조종사 + 폐쇄 시스템임. 자율주행은 일반 도로 + 무수한 변수.",
      "평균과 최악 구분은 좋은 지적인데, 사회는 결국 평균으로 판단함. 최악만 보면 어떤 신기술도 못 받아들임.",
      "혼재 과도기가 위험한 건 맞지만 그 단계 지나면 결국 더 안전해짐. 단기 위험으로 장기 가치 부정하는 게 아쉬움.",
    ],
    oneLiners: [
      "사고 한 번에 100명이면 인간이 더 안전하다",
      "비행기는 폐쇄, 도로는 개방이다",
      "평균은 인간보다, 최악은 자율주행이 무섭다",
      "책임 모호함이 가장 큰 리스크다",
    ],
  },

  // ─── 7. SNS 외로움 ─────────────────────────────
  {
    title: "SNS 는 사람을 외롭게 만드는가",
    desc: "연결됐는데 더 외로운 이 모순.",
    daysOffset: -8,
    topicStatus: "CLOSED",
    matchCount: 7,
    openings: [
      "SNS 의 본질은 비교임. 남의 잘 사는 모습만 보다 보면 본인 일상이 초라하게 느껴짐. 연결됐다는데 실제론 더 고립감 든다.",
      "SNS 없을 때보다 다양한 사람과 연결됨. 옛 친구, 멀리 사는 사람, 같은 관심사 — 외로움을 줄이는 도구라고 봄.",
      "DM 100 명한테 보내봐야 진짜 깊은 대화는 한 명도 없음. 표면적 연결만 늘고 친밀감은 줄어드는 게 SNS 의 역설.",
      "외로운 사람은 SNS 없어도 외로움. SNS 가 외로움의 원인이 아니라 외로움이 SNS 의존을 만든 거. 인과 헷갈리지 말 것.",
      "FOMO 가 SNS 의 부산물임. 친구 모임 사진 보면서 본인만 빠진 것 같은 불안. 외로움의 한 형태.",
      "비교 문화는 SNS 이전에도 있었음. 졸업식, 동창회, 결혼식 — 비교의 장이 그저 디지털로 옮겨갔을 뿐임.",
      "SNS 가 외롭게 만든다기보다는 \"외로움을 자각하게\" 만듦. 자각이 나쁜 게 아니라 변화 동기가 되기도 함.",
      "SNS 영향은 사용자 성향에 따라 다름. 사교적인 사람에겐 도구고 내성적인 사람에겐 부담임.",
    ],
    rebuttals: [
      "비교가 본질이라는 건 한쪽으로만 해석. 본인 일상 자체를 즐길 줄 알면 비교에 안 흔들림.",
      "표면 연결이 깊은 대화 없다는 건 사용 방식 문제임. SNS 로 깊은 대화 하는 사람도 많음.",
      "FOMO 가 외로움이라는 건 동의 힘듦. FOMO 는 외부 자극이고 외로움은 내면 상태임.",
      "다양한 사람과 연결된다는 게 사실 약한 연결만 늘리는 거. 강한 연결은 오히려 시간 줄어듦.",
      "외로움이 SNS 의존을 만든다는 인과는 맞지만 SNS 가 외로움을 강화하는 양방향도 사실. 둘 다 맞음.",
      "비교 문화 옮겨갔을 뿐이라는 건 강도 차이를 무시함. SNS 비교는 24시간이고 동창회는 1년에 한 번임.",
      "자각이 변화 동기라는 건 낙관적 해석. 대부분은 자각하고 그냥 더 우울해짐.",
      "사용자 성향으로 책임 전가하는 게 SNS 회사의 단골 변명. 플랫폼 설계 자체가 사람을 외롭게 만듦.",
    ],
    oneLiners: [
      "연결이 많을수록 깊이는 줄어든다",
      "SNS 비교는 24시간 동창회다",
      "외로움이 SNS 를, SNS 가 외로움을 만든다",
      "자각이 변화로 이어진다는 건 낙관이다",
    ],
  },

  // ─── 8. 챗GPT 시대 코딩 (오늘 VOTING) ─────────────────────────────
  {
    title: "챗GPT 시대에 코딩을 배워야 하나",
    desc: "어차피 AI 가 짜는데, 굳이?",
    daysOffset: -1,
    topicStatus: "VOTING",
    matchCount: 3,
    openings: [
      "AI 가 짠 코드도 결국 사람이 검증하고 디버깅함. 코딩 모르면 그 검증조차 못 함. AI 의존 하려면 더 잘 알아야 함.",
      "코딩 배우는 데 1~2년 들이는 거 AI 가 다 짜주는데 시간 낭비임. 그 시간에 도메인 지식 쌓거나 다른 거 배우는 게 효율적.",
      "코딩은 단순 문법이 아니라 \"문제를 분해하는 사고\" 임. 그 사고 자체가 AI 시대에 더 가치 있어짐. 도구가 좋아질수록 사용자 역량이 더 중요.",
      "5년 전엔 모바일 앱 개발이 핫했고 지금은 AI 가 다 짬. 코딩 배우는 동안 또 다른 기술로 옮겨감. 평생 학습으로 코딩만 좇기 비효율.",
      "AI 가 못 짜는 영역이 분명 있음. 새 시스템 설계, 보안 검증, 엣지 케이스. 그게 결국 사람이 할 일이고 코딩 베이스 있어야 가능.",
      "AI 시대의 진짜 가치는 \"AI 를 잘 부리는 것\" 임. 프롬프트, 검증, 활용 — 그게 새 코어 스킬이지 옛날 의미의 코딩이 아님.",
      "코딩 기본기는 배우되 \"개발자 수준\" 까진 안 가도 됨. 적당한 이해가 AI 시대 표준 리터러시.",
      "결국 코딩 배워야 하냐는 \"어떤 일을 할 거냐\" 에 달려있음. 개발자가 될 게 아니면 입문 정도면 충분.",
    ],
    rebuttals: [
      "AI 코드 검증해야 한다는 건 결국 개발자 영역. 일반인은 검증할 필요 없는 코드만 씀.",
      "문제 분해 사고는 코딩 아니라도 다른 방법으로 배움. 수학, 글쓰기, 기획 — 다 같은 사고 훈련임.",
      "새 시스템 설계 같은 영역도 결국 AI 가 빠르게 따라잡고 있음. 5년 뒤엔 그것도 AI 가 더 잘함.",
      "시간 낭비라는 건 단기 효율만 봤을 때 얘기. 평생 도구로서 코딩 가치는 분명함.",
      "기술 트렌드 바뀐다고 코딩 자체가 사라지는 건 아님. 트렌드 따라가는 게 아니라 베이스를 까는 거.",
      "프롬프트가 새 코어라는 건 과장임. 프롬프트는 \"무엇을 시킬지 명확히 말하기\" 인데 그게 코딩 사고와 같음.",
      "적당한 이해 어쩌고는 모호함. 그 \"적당\" 이 어디까지인지 정의 안 되면 의미 없는 답.",
      "어떤 일 할 거냐에 달렸다는 게 답 회피임. 시대 변화 속에서 \"필수냐 아니냐\" 가 본 질문이잖아.",
    ],
    oneLiners: [
      "AI 가 짠 코드도 사람이 검증한다",
      "프롬프트도 결국 코딩 사고다",
      "5년 뒤 AI 가 다 잘하면 코딩 의미 없다",
      "적당한 이해의 \"적당\" 이 무엇이냐",
    ],
  },

  // ─── 9. 퇴근 후 단톡 (내일 SCHEDULED, 매치 없음) ─────────────────────────────
  {
    title: "퇴근 후 회사 단톡 답장은 업무인가",
    desc: "사적 시간 침해 vs 동료 예의.",
    daysOffset: 0,
    topicStatus: "SCHEDULED",
    matchCount: 0,
    openings: [],
    rebuttals: [],
    oneLiners: [],
  },
];

const SUMMARIES = [
  "논리 우위, 다만 표현이 정돈됨",
  "임팩트 한 방으로 흐름 가져감",
  "전제부터 흔든 게 결정적",
  "약점 인정한 게 오히려 강함",
  "사례 풍부함이 논리를 보강",
  "감정과 이성 균형 잡힘",
  "단호한 어조가 무게감 더함",
  "박빙 — 양쪽 다 단단함",
];

// ─── 유틸 ─────────────────────────────────────────────────

function shuffleSeeded<T>(arr: T[], seed = 7): T[] {
  const out = arr.slice();
  let s = seed >>> 0;
  for (let i = out.length - 1; i > 0; i--) {
    s = (s * 1664525 + 1013904223) >>> 0;
    const j = s % (i + 1);
    [out[i], out[j]] = [out[j], out[i]];
  }
  return out;
}

function rand(seed: number): () => number {
  let s = seed >>> 0;
  return () => {
    s = (s * 1103515245 + 12345) >>> 0;
    return (s & 0x7fffffff) / 0x7fffffff;
  };
}

function round1(n: number): number {
  return Math.round(n * 10) / 10;
}

// ─── 시드 본체 ─────────────────────────────────────────────

async function main() {
  console.log("─── 가짜 사용자 30명 ───");
  const passwordHash = await bcrypt.hash("seedpass123", 10);
  const seedUsers: { id: string; nickname: string }[] = [];
  for (const nickname of NICKNAMES) {
    const u = await prisma.user.upsert({
      where: { nickname },
      update: {},
      create: {
        email: `${nickname.toLowerCase()}@rebut.seed`,
        nickname,
        passwordHash,
      },
      select: { id: true, nickname: true },
    });
    seedUsers.push(u);
  }
  console.log(`  ✓ ${seedUsers.length}명`);

  console.log("\n─── 봇 5종 확인 ───");
  const bots = await prisma.bot.findMany({ select: { id: true, personaName: true } });
  if (bots.length === 0) {
    throw new Error("Bot 시드가 없습니다. 먼저 `pnpm db:seed` 를 실행하세요.");
  }
  const botByName = new Map(bots.map((b) => [b.personaName, b]));
  console.log(`  ✓ ${bots.length}종`);

  console.log("\n─── 주제 9개 (매일 1주제) + 매치들 ───");

  // 한 주제 안에서 인간/봇 분배 정책. n 매치라면:
  //   HH 1~3, HB 4~5, BB 1~2 — CONCEPT §4.② 비율 흉내.
  function distributeMatchKinds(n: number): Array<"HH" | "HB" | "BB"> {
    if (n === 0) return [];
    const r = rand(n * 41);
    const kinds: Array<"HH" | "HB" | "BB"> = [];
    // 비율: 30% HH, 50% HB, 20% BB
    const hh = Math.max(1, Math.round(n * 0.3));
    const bb = Math.max(1, Math.round(n * 0.2));
    const hb = Math.max(0, n - hh - bb);
    for (let i = 0; i < hh; i++) kinds.push("HH");
    for (let i = 0; i < hb; i++) kinds.push("HB");
    for (let i = 0; i < bb; i++) kinds.push("BB");
    return shuffleSeeded(kinds, Math.floor(r() * 1000));
  }

  let totalMatches = 0;
  for (let di = 0; di < TOPIC_SEEDS.length; di++) {
    const d = TOPIC_SEEDS[di];

    // 같은 제목 이미 있으면 skip
    const existing = await prisma.topic.findFirst({ where: { title: d.title }, select: { id: true } });
    if (existing) {
      console.log(`  - "${d.title}" 이미 존재. skip`);
      continue;
    }

    const scheduledDate = dailyDropAt(d.daysOffset);
    // CLOSED 매치는 revealedAt = scheduledDate + 24h (다음날 20:00 KST 종료).
    const revealedAtForClosed = new Date(scheduledDate.getTime() + 24 * 60 * 60 * 1000);
    const topic = await prisma.topic.create({
      data: {
        title: d.title,
        description: d.desc,
        scheduledDate,
        status: d.topicStatus,
      },
      select: { id: true, title: true },
    });

    if (d.matchCount === 0) {
      console.log(`  ✓ "${topic.title}" (${d.topicStatus}) — 0 매치 (예약만)`);
      continue;
    }

    // 사용자/페르소나 풀 셔플 (주제별로 다르게)
    const usersForDay = shuffleSeeded(seedUsers, di * 73);
    const personasForDay = shuffleSeeded(PERSONAS, di * 97);
    let userIdx = 0;
    let personaIdx = 0;

    // 주제 내 텍스트 풀 셔플 (주제 시드로 인덱스 결정성 확보)
    const openingsShuf = shuffleSeeded(d.openings, di * 11 + 5);
    const rebuttalsShuf = shuffleSeeded(d.rebuttals, di * 23 + 7);
    const oneLinersShuf = shuffleSeeded(d.oneLiners, di * 37 + 3);
    const summariesShuf = shuffleSeeded(SUMMARIES, di * 53 + 13);

    const matchStatus: MatchStatus = d.topicStatus === "VOTING" ? "VOTING" : "CLOSED";
    const kinds = distributeMatchKinds(d.matchCount);

    for (let i = 0; i < kinds.length; i++) {
      const kind = kinds[i];
      const blueType = kind === "BB" ? "BOT" : "USER";
      const redType = kind === "HH" ? "USER" : "BOT";

      // 작성자 배정
      const blueAuthor =
        blueType === "USER"
          ? { userId: usersForDay[userIdx++ % usersForDay.length].id, botId: null }
          : { userId: null, botId: botByName.get(personasForDay[personaIdx++ % personasForDay.length].personaName)!.id };
      const redAuthor =
        redType === "USER"
          ? { userId: usersForDay[userIdx++ % usersForDay.length].id, botId: null }
          : { userId: null, botId: botByName.get(personasForDay[personaIdx++ % personasForDay.length].personaName)!.id };

      // 주제별 풀에서 텍스트 추출 — 매치 i 의 청·홍이 풀에서 다른 위치 차지하도록 i*2 / i*2+1
      const blueOpening = openingsShuf[(i * 2) % openingsShuf.length];
      const redOpening = openingsShuf[(i * 2 + 1) % openingsShuf.length];
      const blueRebuttal = rebuttalsShuf[(i * 2) % rebuttalsShuf.length];
      const redRebuttal = rebuttalsShuf[(i * 2 + 1) % rebuttalsShuf.length];
      const oneLiner = oneLinersShuf[i % oneLinersShuf.length];
      const summary = summariesShuf[i % summariesShuf.length];

      // 점수 + 승자 결정
      const r = rand(di * 1000 + i);
      const blueLogic = 5 + Math.floor(r() * 5); // 5~9
      const blueImpact = 5 + Math.floor(r() * 5);
      const blueTone = 7 + Math.floor(r() * 3);
      const redLogic = 5 + Math.floor(r() * 5);
      const redImpact = 5 + Math.floor(r() * 5);
      const redTone = 7 + Math.floor(r() * 3);
      const blueTotal = round1(blueLogic * 0.4 + blueImpact * 0.4 + blueTone * 0.2);
      const redTotal = round1(redLogic * 0.4 + redImpact * 0.4 + redTone * 0.2);

      let winner: "BLUE" | "RED" | "DRAW";
      if (Math.abs(blueTotal - redTotal) < 0.5) winner = "DRAW";
      else winner = blueTotal > redTotal ? "BLUE" : "RED";

      const oneLinerSide: "BLUE" | "RED" = winner === "RED" ? "RED" : "BLUE";
      const aiVerdict = {
        blue: { logic: blueLogic, impact: blueImpact, tone: blueTone, total: blueTotal },
        red: { logic: redLogic, impact: redImpact, tone: redTone, total: redTotal },
        winner,
        oneLinerSide,
        oneLiner,
        summary,
        modelKey: "openai:gpt-4.1-mini",
        judgedAt: scheduledDate.toISOString(),
      };

      // 입론 2개 + 매치 생성
      const blueSub = await prisma.submission.create({
        data: {
          topicId: topic.id,
          authorType: blueType,
          userId: blueAuthor.userId,
          botId: blueAuthor.botId,
          content: blueOpening,
          toneCheckPassed: true,
        },
        select: { id: true },
      });
      const redSub = await prisma.submission.create({
        data: {
          topicId: topic.id,
          authorType: redType,
          userId: redAuthor.userId,
          botId: redAuthor.botId,
          content: redOpening,
          toneCheckPassed: true,
        },
        select: { id: true },
      });
      const match = await prisma.match.create({
        data: {
          topicId: topic.id,
          blueSubmissionId: blueSub.id,
          redSubmissionId: redSub.id,
          status: matchStatus,
          blueRebuttal,
          redRebuttal,
          aiVerdict: aiVerdict as unknown as object,
          aiVerdictAt:
            matchStatus === "CLOSED"
              ? revealedAtForClosed
              : matchStatus === "VOTING"
                ? new Date(scheduledDate.getTime() + 2 * 60 * 60 * 1000) // +2h (반박 후 채점)
                : null,
          revealedAt: matchStatus === "CLOSED" ? revealedAtForClosed : null,
        },
        select: { id: true },
      });

      // 시민 표 — CLOSED 와 VOTING 둘 다 표 채움. 분포는 매치별로 다양화 (논란/만장일치/박빙).
      const voteCount = 8 + Math.floor(r() * 25); // 8~32표
      const blueRatio = (() => {
        // 30% 매치 = 논란 (AI 와 반대), 30% = 만장일치, 40% = 박빙
        const roll = r();
        if (roll < 0.3) {
          // 논란: AI 가 BLUE 라고 했으면 시민은 RED 로
          return winner === "BLUE" ? 0.35 : winner === "RED" ? 0.65 : 0.5;
        } else if (roll < 0.6) {
          // 만장일치: AI 와 같은 방향
          return winner === "BLUE" ? 0.8 : winner === "RED" ? 0.2 : 0.5;
        } else {
          // 박빙
          return 0.4 + r() * 0.2;
        }
      })();

      // 본인 매치 제외할 사용자 id
      const excludedUserIds = new Set<string>();
      if (blueAuthor.userId) excludedUserIds.add(blueAuthor.userId);
      if (redAuthor.userId) excludedUserIds.add(redAuthor.userId);
      const voters = shuffleSeeded(seedUsers, di * 31 + i).filter((u) => !excludedUserIds.has(u.id)).slice(0, voteCount);

      let blueVotes = 0;
      let redVotes = 0;
      for (const v of voters) {
        const choice: "BLUE" | "RED" = r() < blueRatio ? "BLUE" : "RED";
        if (choice === "BLUE") blueVotes++;
        else redVotes++;
        // 정체 추측: ~60% 정답
        const blueIsAi = blueType === "BOT";
        const redIsAi = redType === "BOT";
        const guessBlue = r() < 0.6 ? blueIsAi : !blueIsAi;
        const guessRed = r() < 0.6 ? redIsAi : !redIsAi;
        try {
          await prisma.vote.create({
            data: {
              matchId: match.id,
              voterId: v.id,
              choice,
              watchTimeMs: 50_000 + Math.floor(r() * 60_000),
              guessedBlueIsAi: guessBlue,
              guessedRedIsAi: guessRed,
            },
          });
        } catch {
          /* unique 충돌 무시 */
        }
      }
      // 표 카운트 + judgeAccuracy 갱신 (CLOSED 인 경우만)
      await prisma.match.update({
        where: { id: match.id },
        data: { blueVoteCount: blueVotes, redVoteCount: redVotes },
      });

      if (matchStatus === "CLOSED") {
        const votes = await prisma.vote.findMany({
          where: { matchId: match.id },
          select: { voterId: true, guessedBlueIsAi: true, guessedRedIsAi: true },
        });
        for (const vt of votes) {
          let correct = 0;
          let total = 0;
          if (vt.guessedBlueIsAi !== null) {
            total++;
            if (vt.guessedBlueIsAi === (blueType === "BOT")) correct++;
          }
          if (vt.guessedRedIsAi !== null) {
            total++;
            if (vt.guessedRedIsAi === (redType === "BOT")) correct++;
          }
          if (total > 0) {
            await prisma.user.update({
              where: { id: vt.voterId },
              data: {
                judgeCorrect: { increment: correct },
                judgeTotal: { increment: total },
              },
            });
          }
        }

        // 전적 갱신 (CLOSED + DRAW 아닐 때)
        if (winner !== "DRAW") {
          const winSide = winner === "BLUE" ? blueType : redType;
          const winAuthor = winner === "BLUE" ? blueAuthor : redAuthor;
          const loseSide = winner === "BLUE" ? redType : blueType;
          const loseAuthor = winner === "BLUE" ? redAuthor : blueAuthor;
          if (winSide === "USER") {
            await prisma.user.update({ where: { id: winAuthor.userId! }, data: { wins: { increment: 1 } } });
          } else {
            await prisma.bot.update({ where: { id: winAuthor.botId! }, data: { wins: { increment: 1 } } });
          }
          if (loseSide === "USER") {
            await prisma.user.update({ where: { id: loseAuthor.userId! }, data: { losses: { increment: 1 } } });
          } else {
            await prisma.bot.update({ where: { id: loseAuthor.botId! }, data: { losses: { increment: 1 } } });
          }
        }
      }
      totalMatches++;
    }
    console.log(`  ✓ "${topic.title}" (${d.topicStatus}) — ${kinds.length} 매치`);
  }

  console.log(`\n총 매치 ${totalMatches}개 생성.`);
  console.log("\n데모 시드 완료. 새로고침 해보세요.");
}

main()
  .then(() => prisma.$disconnect())
  .catch(async (e) => {
    console.error("데모 시드 실패:", e);
    await prisma.$disconnect();
    process.exit(1);
  });
